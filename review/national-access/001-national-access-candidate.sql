-- CANDIDATO ADITIVO. No aplicar a producción sin pruebas y corte coordinado.
begin;
create schema vat_national;
revoke all on schema vat_national from public,anon,authenticated;
create table vat_national.consents (
 patient_id uuid primary key references public.patients(id),
 granted boolean not null, notice_version text not null,
 evidence_ref text not null, representative text not null check(representative in ('titular','representante_legal')),
 recorded_by uuid not null, recorded_unit uuid not null,
 recorded_at timestamptz not null default clock_timestamp()
);
create table vat_national.events (
 id bigint generated always as identity primary key, patient_id uuid,
 actor uuid not null, unit_id uuid not null, action text not null,
 occurred_at timestamptz not null default clock_timestamp(), metadata jsonb not null default '{}'::jsonb
);
create table vat_national.encounters (
 id uuid primary key default gen_random_uuid(), patient_id uuid not null references public.patients(id),
 actor uuid not null, unit_id uuid not null, session_id text not null,
 consent_at timestamptz not null, expires_at timestamptz not null
);
create table vat_national.corrections (
 id uuid primary key default gen_random_uuid(), patient_id uuid not null references public.patients(id),
 actor uuid not null, requesting_unit uuid not null, origin_unit uuid not null,
 field text not null check(field in ('identidad','domicilio','contacto','aplicacion')),
 record_ref text, reason text not null, status text not null default 'pendiente',
 created_at timestamptz not null default clock_timestamp()
);
alter table vat_national.consents enable row level security;
alter table vat_national.events enable row level security;
alter table vat_national.encounters enable row level security;
alter table vat_national.corrections enable row level security;
revoke all on all tables in schema vat_national from public,anon,authenticated;
revoke all on all sequences in schema vat_national from public,anon,authenticated;
create index on vat_national.events(actor,occurred_at);
create index on vat_national.encounters(patient_id);
create index on vat_national.corrections(origin_unit,status);
create function vat_national.clinician() returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid;
begin
 select p.unit_id into u from public.profiles p join public.units n on n.id=p.unit_id and n.active
 join auth.sessions s on s.user_id=p.id and s.id::text=auth.jwt()->>'session_id'
 where p.id=auth.uid() and p.active and p.role in ('enfermeria','administrador','responsable','director','supervisor')
 and (s.not_after is null or s.not_after>now()) and coalesce(auth.jwt()->>'is_anonymous','false')='false';
 if u is null then raise exception 'Profesional no autorizado' using errcode='42501'; end if;
 return u;
end $$;
revoke all on function vat_national.clinician() from public,anon,authenticated;
-- Source unit must have checked signed evidence and representative authority; reference must be opaque.
create function public.vat_national_record_consent(p_patient uuid,p_granted boolean,p_notice text,p_evidence text,p_representative text) returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=vat_national.clinician(); b date;
begin
 select p.birth_date into b from public.patients p where p.id=p_patient and coalesce(p.registered_unit_id,p.unit_id)=u and not coalesce(p.deleted,false) and p.merged_into_patient_id is null for update;
 if not found then raise exception 'Paciente no disponible en unidad de origen' using errcode='42501';end if;
 if p_granted is null or p_notice is distinct from 'vat-national-draft-1' or p_evidence is null or p_evidence !~ '^[A-Za-z0-9_-]{12,100}$' or p_representative is null or p_representative not in ('titular','representante_legal') or (p_granted and (b is null or (b>current_date - interval '18 years' and p_representative<>'representante_legal'))) then raise exception 'Evidencia o representación no válida';end if;
 insert into vat_national.consents(patient_id,granted,notice_version,evidence_ref,representative,recorded_by,recorded_unit,recorded_at) values(p_patient,p_granted,p_notice,p_evidence,p_representative,auth.uid(),u,clock_timestamp()) on conflict(patient_id) do update set granted=excluded.granted,notice_version=excluded.notice_version,evidence_ref=excluded.evidence_ref,representative=excluded.representative,recorded_by=excluded.recorded_by,recorded_unit=excluded.recorded_unit,recorded_at=excluded.recorded_at;
 delete from vat_national.encounters where patient_id=p_patient;
 insert into vat_national.events(patient_id,actor,unit_id,action,metadata) values(p_patient,auth.uid(),u,case when p_granted then 'consent_granted' else 'consent_revoked' end,jsonb_build_object('notice',p_notice,'evidence_ref',p_evidence,'representative',p_representative));
 return p_granted;
end $$;
create function public.vat_national_find(p_curp text,p_birth date,p_identity_checked boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=vat_national.clinician(); pid uuid; n integer; a timestamptz; encounter uuid; c text:=upper(btrim(p_curp));
begin
 if p_identity_checked is distinct from true or c is null or c !~ '^[A-Z0-9]{18}$' or p_birth is null then raise exception 'Verifica CURP completa, nacimiento e identidad';end if;
 -- serialize attempts per professional; failures also count without logging CURP
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 if (select count(*) from vat_national.events where actor=auth.uid() and action='lookup_attempt' and occurred_at>now()-interval '1 minute')>=12 then return jsonb_build_object('available',false,'retry',true);end if;
 insert into vat_national.events(actor,unit_id,action) values(auth.uid(),u,'lookup_attempt');
 select count(*),min(p.id::text)::uuid into n,pid from public.patients p where upper(btrim(p.curp))=c and p.birth_date=p_birth and not coalesce(p.deleted,false) and p.merged_into_patient_id is null;
 if n<>1 then return jsonb_build_object('available',false);end if;
 select recorded_at into a from vat_national.consents where patient_id=pid and granted for share;
 if not found then return jsonb_build_object('available',false);end if;
 insert into vat_national.encounters(patient_id,actor,unit_id,session_id,consent_at,expires_at) values(pid,auth.uid(),u,auth.jwt()->>'session_id',a,now()+interval '20 minutes') returning id into encounter;
 insert into vat_national.events(patient_id,actor,unit_id,action) values(pid,auth.uid(),u,'encounter_started');
 return jsonb_build_object('available',true,'encounter_id',encounter);
end $$;
create function vat_national.require_encounter(p_encounter uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=vat_national.clinician(); pid uuid;
begin
 select e.patient_id into pid from vat_national.encounters e join vat_national.consents c on c.patient_id=e.patient_id and c.granted and c.recorded_at=e.consent_at join public.patients p on p.id=e.patient_id and not coalesce(p.deleted,false) and p.merged_into_patient_id is null where e.id=p_encounter and e.actor=auth.uid() and e.unit_id=u and e.session_id=auth.jwt()->>'session_id' and e.expires_at>now() for share of c;
 if pid is null then raise exception 'Consulta no autorizada o vencida' using errcode='42501';end if;
 return pid;
end $$;
revoke all on function vat_national.require_encounter(uuid) from public,anon,authenticated;
create function public.vat_national_record(p_encounter uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare pid uuid:=vat_national.require_encounter(p_encounter); out_data jsonb;
begin
 select jsonb_build_object('patient',jsonb_build_object('id',p.id,'first_name',p.first_name,'paternal_surname',p.paternal_surname,'maternal_surname',p.maternal_surname,'birth_date',p.birth_date,'sex',p.sex),'vaccinations',coalesce((select jsonb_agg(jsonb_build_object('vaccine_code',v.vaccine_code,'dose_code',v.dose_code,'application_date',v.application_date,'lot_number',v.lot_number,'unit_id',v.unit_id,'source',v.source) order by v.application_date desc) from public.vaccinations v where v.patient_id=pid and not coalesce(v.deleted,false)),'[]'::jsonb),'history_complete',false,'notice','Vista preliminar: fuentes de sincronización pendientes de reconciliar; no utilizar para decisiones clínicas.') into out_data from public.patients p where p.id=pid;
 insert into vat_national.events(patient_id,actor,unit_id,action) values(pid,auth.uid(),vat_national.clinician(),'clinical_view');
 return out_data;
end $$;
create function public.vat_national_request_correction(p_encounter uuid,p_field text,p_record_ref text,p_reason text) returns uuid language plpgsql security definer set search_path='' as $$
declare pid uuid:=vat_national.require_encounter(p_encounter); u uuid:=vat_national.clinician(); origin uuid; rid uuid;
begin
 if p_field is null or p_field not in ('identidad','domicilio','contacto','aplicacion') or p_reason is null or length(btrim(p_reason)) not between 8 and 500 then raise exception 'Solicitud incompleta';end if;
 if p_field='aplicacion' then select v.unit_id into origin from public.vaccinations v where v.patient_id=pid and v.id::text=p_record_ref and not coalesce(v.deleted,false); else select coalesce(p.registered_unit_id,p.unit_id) into origin from public.patients p where p.id=pid; p_record_ref:=null;end if;
 if origin is null then raise exception 'Registro no disponible';end if;
 insert into vat_national.corrections(patient_id,actor,requesting_unit,origin_unit,field,record_ref,reason) values(pid,auth.uid(),u,origin,p_field,p_record_ref,btrim(p_reason)) returning id into rid;
 insert into vat_national.events(patient_id,actor,unit_id,action,metadata) values(pid,auth.uid(),u,'correction_requested',jsonb_build_object('request_id',rid,'field',p_field));return rid;
end $$;
revoke all on function public.vat_national_record_consent(uuid,boolean,text,text,text),public.vat_national_find(text,date,boolean),public.vat_national_record(uuid),public.vat_national_request_correction(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.vat_national_record_consent(uuid,boolean,text,text,text),public.vat_national_find(text,date,boolean),public.vat_national_record(uuid),public.vat_national_request_correction(uuid,text,text,text) to authenticated;
-- Exact identity, origin unit only: no national roster returned to the client.
create function public.vat_national_consent_by_identity(p_curp text,p_birth date,p_granted boolean,p_notice text,p_evidence text,p_representative text) returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=vat_national.clinician(); pid uuid; n integer;
begin
 if p_curp is null or upper(btrim(p_curp)) !~ '^[A-Z0-9]{18}$' or p_birth is null then raise exception 'Identidad incompleta';end if;
 select count(*),min(p.id::text)::uuid into n,pid from public.patients p where upper(btrim(p.curp))=upper(btrim(p_curp)) and p.birth_date=p_birth and not coalesce(p.deleted,false) and p.merged_into_patient_id is null and coalesce(p.registered_unit_id,p.unit_id)=u;
 if n<>1 then raise exception 'Paciente no disponible en unidad de origen' using errcode='42501';end if;
 return public.vat_national_record_consent(pid,p_granted,p_notice,p_evidence,p_representative);
end $$;
create function public.vat_national_check(p_encounter uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform vat_national.require_encounter(p_encounter);return true;
end $$;
revoke all on function public.vat_national_consent_by_identity(text,date,boolean,text,text,text),public.vat_national_check(uuid) from public,anon,authenticated;
grant execute on function public.vat_national_consent_by_identity(text,date,boolean,text,text,text),public.vat_national_check(uuid) to authenticated;
commit;
