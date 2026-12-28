begin;
-- CANDIDATO ADITIVO. No aplicar a producción sin pruebas y corte coordinado.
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
-- Candidate only. Identity must be explicit and unambiguous; never match on name.
create or replace function public.vat_national_record(p_encounter uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare pid uuid:=vat_national.require_encounter(p_encounter); out_data jsonb;
begin
 select jsonb_build_object(
 'patient',jsonb_build_object('id',p.id,'first_name',p.first_name,'paternal_surname',p.paternal_surname,'maternal_surname',p.maternal_surname,'birth_date',p.birth_date,'sex',p.sex,'origin_unit_name',origine.name),
 'vaccinations',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'vaccine_code',v.vaccine_code,'dose_code',v.dose_code,'application_date',v.application_date,'lot_number',v.lot_number,'unit_id',v.unit_id,'unit_name',u.name) order by v.application_date desc) from public.vaccinations v left join public.units u on u.id=v.unit_id where v.patient_id=pid and not coalesce(v.deleted,false)),'[]'::jsonb),
 'sync_vaccinations',coalesce((select jsonb_agg(jsonb_build_object('id',s.record_id,'vaccine_code',left(s.payload->>'vaccine',100),'dose_code',left(s.payload->>'dose',100),'application_date',left(s.payload->>'date',30),'lot_number',left(s.payload->>'lot',100),'unit_id',s.unit_id,'unit_name',u.name))
 from public.sync_records s left join public.units u on u.id=s.unit_id
 where s.entity='vaccinations' and not coalesce(s.deleted,false)
 and coalesce(nullif(s.payload->>'canonicalPatientId',''),pid::text)=pid::text
 and coalesce(nullif(s.payload->>'patientCanonicalId',''),pid::text)=pid::text
 and (nullif(s.payload->>'globalPatientId','') is null or s.payload->>'globalPatientId'=pid::text or
 (s.payload->>'globalPatientId'=p.global_patient_key and (select count(*) from public.patients q where q.global_patient_key=p.global_patient_key and not coalesce(q.deleted,false) and q.merged_into_patient_id is null)=1))
 and coalesce(nullif(s.payload->>'patientRegisteredUnitId',''),coalesce(p.registered_unit_id,p.unit_id)::text)=coalesce(p.registered_unit_id,p.unit_id)::text
 and coalesce(nullif(s.payload->>'global_patient_key',''),pid::text) in (pid::text,p.global_patient_key)
 and (nullif(s.payload->>'patientId','') is null or s.payload->>'patientId' in (pid::text,p.local_id,p.clinical_data->>'id',p.clinical_data->>'_syncId'))
 and (s.payload->>'canonicalPatientId'=pid::text or s.payload->>'patientCanonicalId'=pid::text or s.payload->>'globalPatientId'=pid::text
 or (nullif(p.global_patient_key,'') is not null and s.payload->>'globalPatientId'=p.global_patient_key and (select count(*) from public.patients q where q.global_patient_key=p.global_patient_key and not coalesce(q.deleted,false) and q.merged_into_patient_id is null)=1)
 or (s.unit_id=coalesce(p.registered_unit_id,p.unit_id) and nullif(p.local_id,'') is not null and s.payload->>'patientId'=p.local_id
 and (select count(*) from public.patients q where coalesce(q.registered_unit_id,q.unit_id)=s.unit_id and q.local_id=p.local_id and not coalesce(q.deleted,false) and q.merged_into_patient_id is null)=1))
 ),'[]'::jsonb),
 'history_complete',false,'notice','Historial documental preliminar; no acredita esquema completo.')
 into out_data from public.patients p left join public.units origine on origine.id=coalesce(p.registered_unit_id,p.unit_id) where p.id=pid;
 insert into vat_national.events(patient_id,actor,unit_id,action) values(pid,auth.uid(),vat_national.clinician(),'clinical_view');
 return out_data;
end $$;
revoke all on function public.vat_national_record(uuid) from public,anon,authenticated;
grant execute on function public.vat_national_record(uuid) to authenticated;
-- Candidate only. No production activation before institutional review and coordinated cut.
create table vat_national.onsite_authorizations (
 id uuid primary key, encounter_id uuid unique not null,
 patient_id uuid not null references public.patients(id), actor uuid not null, unit_id uuid not null, session_id text not null,
 patient_curp text not null, patient_birth date not null, patient_name text not null, signer_name text not null,
 representative text not null check(representative in ('titular','representante_legal')),
 mode text not null check(mode in ('pantalla','papel')), signature jsonb, paper_ref uuid unique,
 notice_version text not null, notice_text text not null, recorded_at timestamptz not null, expires_at timestamptz not null,
 evidence_hash text not null, revoked_at timestamptz,
 check((mode='pantalla' and signature is not null and paper_ref is null) or (mode='papel' and signature is null and paper_ref=id))
);
alter table vat_national.onsite_authorizations enable row level security;
revoke all on vat_national.onsite_authorizations from public,anon,authenticated;
create index on vat_national.onsite_authorizations(patient_id,recorded_at);
alter table vat_national.encounters add column onsite_id uuid references vat_national.onsite_authorizations(id);
-- Coordinates are normalized to 0..10000, never used for biometric matching.
create function vat_national.valid_signature(p_signature jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare stroke jsonb; point jsonb; x integer; y integer; n integer:=0; minx integer:=10001; maxx integer:=-1; miny integer:=10001; maxy integer:=-1;
begin
 if jsonb_typeof(p_signature) is distinct from 'array' or octet_length(p_signature::text)>65536 then return false;end if;
 if jsonb_array_length(p_signature) not between 1 and 32 then return false;end if;
 for stroke in select value from jsonb_array_elements(p_signature) loop
  if jsonb_typeof(stroke) is distinct from 'array' then return false;end if;
  if jsonb_array_length(stroke)<1 then return false;end if;
  for point in select value from jsonb_array_elements(stroke) loop
   if jsonb_typeof(point) is distinct from 'array' then return false;end if;
   if jsonb_array_length(point)<>2 or jsonb_typeof(point->0) is distinct from 'number' or jsonb_typeof(point->1) is distinct from 'number' then return false;end if;
   if (point->>0) !~ '^[0-9]{1,5}$' or (point->>1) !~ '^[0-9]{1,5}$' then return false;end if;
   x:=(point->>0)::integer;y:=(point->>1)::integer;n:=n+1;
   if x>10000 or y>10000 or n>1800 then return false;end if;
   minx:=least(minx,x);maxx:=greatest(maxx,x);miny:=least(miny,y);maxy:=greatest(maxy,y);
  end loop;
 end loop;
 return n>=2 and (maxx-minx>=100 or maxy-miny>=100);
end $$;
revoke all on function vat_national.valid_signature(jsonb) from public,anon,authenticated;
create function public.vat_national_authorize_onsite(p_request_id uuid,p_curp text,p_birth date,p_identity_checked boolean,p_acknowledged boolean,p_notice_version text,p_representative text,p_signer_name text,p_mode text,p_signature jsonb,p_paper_checked boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=vat_national.clinician(); c text:=upper(btrim(p_curp)); n integer; pid uuid; a vat_national.onsite_authorizations%rowtype; pt public.patients%rowtype;
 signer text:=btrim(p_signer_name); session_key text:=auth.jwt()->>'session_id'; enc uuid:=gen_random_uuid(); t timestamptz:=clock_timestamp(); expiry timestamptz;
 notice constant text:='Autorizo al profesional y a la unidad que me atienden a consultar mi expediente de vacunación nacional para esta atención. No autorizo el acceso indiscriminado ni la copia del expediente a otro padrón. Puedo revocar esta autorización. Esta autorización no sustituye el consentimiento para procedimientos clínicos.';
 proof_hash text;
begin
 if not exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and p.role in ('enfermeria','responsable','director','administrador')) then raise exception 'Profesional no autorizado' using errcode='42501';end if;
 if p_request_id is null or p_identity_checked is distinct from true or p_acknowledged is distinct from true or p_notice_version is distinct from 'vat-onsite-paper-evidence-v1' or c is null or c !~ '^[A-Z0-9]{18}$' or p_birth is null or p_birth>current_date
 or p_representative is null or p_representative not in ('titular','representante_legal') or signer is null or length(signer) not between 3 and 160 or signer ~ '[[:cntrl:]]'
 or p_mode is null or p_mode<>'papel' then raise exception 'Consentimiento incompleto';end if;
 if p_mode='pantalla' and (not vat_national.valid_signature(p_signature) or p_paper_checked is true) then raise exception 'Firma obligatoria o evidencia incompatible';end if;
 if p_mode='papel' and (p_signature is not null or p_paper_checked is distinct from true) then raise exception 'Verifica el documento firmado en papel';end if;
 -- Share attempt budget with the national lookup, and serialize idempotent requests.
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,83));
 select * into a from vat_national.onsite_authorizations where id=p_request_id;
 if found then
  if a.actor=auth.uid() and a.unit_id=u and a.session_id=session_key and a.patient_curp=c and a.patient_birth=p_birth
   and a.signer_name=signer and a.representative=p_representative and a.mode=p_mode and a.signature is not distinct from p_signature
   and a.revoked_at is null and a.expires_at>clock_timestamp()
   and exists(select 1 from vat_national.encounters e where e.id=a.encounter_id and e.onsite_id=a.id and e.expires_at>clock_timestamp()) then
   return jsonb_build_object('available',true,'encounter_id',a.encounter_id,'receipt_id',a.id,'expires_at',a.expires_at,'ttl_seconds',greatest(0,floor(extract(epoch from a.expires_at-clock_timestamp()))));
  end if;
  return jsonb_build_object('available',false);
 end if;
 if (select count(*) from vat_national.events where actor=auth.uid() and action='lookup_attempt' and occurred_at>clock_timestamp()-interval '1 minute')>=12 then return jsonb_build_object('available',false,'retry',true);end if;
 insert into vat_national.events(actor,unit_id,action) values(auth.uid(),u,'lookup_attempt');
 select count(*),min(p.id::text)::uuid into n,pid from public.patients p where upper(btrim(p.curp))=c and p.birth_date=p_birth and not coalesce(p.deleted,false) and p.merged_into_patient_id is null;
 if n<>1 or (p_birth>current_date-interval '18 years' and p_representative<>'representante_legal') then return jsonb_build_object('available',false);end if;
 select * into pt from public.patients p where p.id=pid and upper(btrim(p.curp))=c and p.birth_date=p_birth and not coalesce(p.deleted,false) and p.merged_into_patient_id is null for share;
 if not found then return jsonb_build_object('available',false);end if;
 if p_representative='titular' and lower(regexp_replace(btrim(signer),'[[:space:]]+',' ','g'))<>lower(regexp_replace(btrim(concat_ws(' ',pt.first_name,pt.paternal_surname,pt.maternal_surname)),'[[:space:]]+',' ','g')) then return jsonb_build_object('available',false);end if;
 t:=clock_timestamp(); expiry:=t+interval '20 minutes';
 proof_hash:=encode(sha256(convert_to(jsonb_build_object('folio',p_request_id,'patient',pid,'curp',c,'birth',p_birth,'patient_name',concat_ws(' ',pt.first_name,pt.paternal_surname,pt.maternal_surname),'actor',auth.uid(),'unit',u,'session',session_key,'recorded_at',t,'expires_at',expiry,'notice_version',p_notice_version,'notice',notice,'mode',p_mode,'representative',p_representative,'signer',signer,'signature',p_signature,'paper_ref',case when p_mode='papel' then p_request_id else null end)::text,'UTF8')),'hex');
 insert into vat_national.onsite_authorizations(id,encounter_id,patient_id,actor,unit_id,session_id,patient_curp,patient_birth,patient_name,signer_name,representative,mode,signature,paper_ref,notice_version,notice_text,recorded_at,expires_at,evidence_hash)
 values(p_request_id,enc,pid,auth.uid(),u,session_key,c,p_birth,concat_ws(' ',pt.first_name,pt.paternal_surname,pt.maternal_surname),signer,p_representative,p_mode,p_signature,case when p_mode='papel' then p_request_id else null end,p_notice_version,notice,t,expiry,proof_hash);
 insert into vat_national.encounters(id,patient_id,actor,unit_id,session_id,consent_at,expires_at,onsite_id) values(enc,pid,auth.uid(),u,session_key,t,expiry,p_request_id);
 insert into vat_national.events(patient_id,actor,unit_id,action,metadata) values(pid,auth.uid(),u,'onsite_consent_granted',jsonb_build_object('receipt_id',p_request_id,'mode',p_mode,'notice',p_notice_version));
 return jsonb_build_object('available',true,'encounter_id',enc,'receipt_id',p_request_id,'expires_at',expiry,'ttl_seconds',1200);
end $$;
-- Persistent consent and a single onsite encounter are independent authorization paths.
create or replace function vat_national.require_encounter(p_encounter uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=vat_national.clinician(); pid uuid;
begin
 select e.patient_id into pid from vat_national.encounters e join vat_national.onsite_authorizations a on a.id=e.onsite_id and a.encounter_id=e.id and a.patient_id=e.patient_id and a.actor=e.actor and a.unit_id=e.unit_id and a.session_id=e.session_id
 join public.patients p on p.id=e.patient_id and not coalesce(p.deleted,false) and p.merged_into_patient_id is null
 where e.id=p_encounter and e.actor=auth.uid() and e.unit_id=u and e.session_id=auth.jwt()->>'session_id' and e.expires_at>clock_timestamp() and a.revoked_at is null and a.expires_at>clock_timestamp() for share of a,e;
 if pid is not null then return pid;end if;
 select e.patient_id into pid from vat_national.encounters e join vat_national.consents c on c.patient_id=e.patient_id and c.granted and c.recorded_at=e.consent_at join public.patients p on p.id=e.patient_id and not coalesce(p.deleted,false) and p.merged_into_patient_id is null where e.id=p_encounter and e.onsite_id is null and e.actor=auth.uid() and e.unit_id=u and e.session_id=auth.jwt()->>'session_id' and e.expires_at>clock_timestamp() for share of c;
 if pid is null then raise exception 'Consulta no autorizada o vencida' using errcode='42501';end if;
 return pid;
end $$;
create function public.vat_national_revoke_onsite(p_receipt uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=vat_national.clinician(); a vat_national.onsite_authorizations%rowtype;
begin
 select * into a from vat_national.onsite_authorizations where id=p_receipt and actor=auth.uid() and unit_id=u and session_id=auth.jwt()->>'session_id' for update;
 if not found then raise exception 'Autorización no disponible' using errcode='42501';end if;
 if a.revoked_at is not null then return true;end if;
 update vat_national.onsite_authorizations set revoked_at=clock_timestamp() where id=a.id;
 delete from vat_national.encounters where id=a.encounter_id;
 insert into vat_national.events(patient_id,actor,unit_id,action,metadata) values(a.patient_id,auth.uid(),u,'onsite_consent_revoked',jsonb_build_object('receipt_id',a.id));
 return true;
end $$;
revoke all on function public.vat_national_authorize_onsite(uuid,text,date,boolean,boolean,text,text,text,text,jsonb,boolean),public.vat_national_revoke_onsite(uuid),vat_national.require_encounter(uuid) from public,anon,authenticated;
grant execute on function public.vat_national_authorize_onsite(uuid,text,date,boolean,boolean,text,text,text,text,jsonb,boolean),public.vat_national_revoke_onsite(uuid) to authenticated;
-- Only paper-authorized consultations. No indefinite grant or clinical capture is exposed.
revoke execute on function public.vat_national_record_consent(uuid,boolean,text,text,text),public.vat_national_consent_by_identity(text,date,boolean,text,text,text),public.vat_national_request_correction(uuid,text,text,text),public.vat_national_find(text,date,boolean) from public,anon,authenticated;

commit;
