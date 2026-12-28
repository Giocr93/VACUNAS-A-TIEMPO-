begin;
-- Uses the session-validated clinical unit boundary installed in 2.3.4.40.
create function vat_national.family_center_patient(p_local_id text) returns uuid
language plpgsql security definer set search_path='' as $$
declare u uuid:=vat_national.clinician(); n bigint; pid uuid;
begin
 if nullif(trim(p_local_id),'') is null or length(p_local_id)>160 then raise exception 'Expediente no disponible' using errcode='42501';end if;
 select count(*),min(p.id::text)::uuid into n,pid from public.patients p
 where p.unit_id=u and coalesce(p.registered_unit_id,p.unit_id)=u and p.local_id=p_local_id and not coalesce(p.deleted,false) and p.merged_into_patient_id is null;
 if n<>1 then raise exception 'Expediente no disponible en la unidad operativa' using errcode='42501';end if;
 return pid;
end $$;
revoke all on function vat_national.family_center_patient(text) from public,anon,authenticated;
create function public.vat_family_center(p_local_id text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare pid uuid:=vat_national.family_center_patient(p_local_id); p public.patients%rowtype; can_manage boolean; links jsonb; pending jsonb;
begin
 select * into p from public.patients where id=pid;
 select exists(select 1 from public.profiles where id=auth.uid() and active and role='administrador') into can_manage;
 select coalesce(jsonb_agg(jsonb_build_object('link_id',l.id,'account_name',left(coalesce(a.display_name,'Cuenta familiar'),100),'relationship',left(coalesce(m.relationship_to_account,''),60),'approved_at',l.approved_at) order by l.approved_at desc),'[]'::jsonb) into links
 from public.family_links l join public.family_members m on m.id=l.family_member_id join public.family_accounts a on a.id=m.family_account_id
 where l.patient_id=pid and l.unit_id=p.unit_id and l.patient_record_id=p.local_id and l.status='aprobado' and m.linked_patient_id=pid and m.link_status='vinculado';
 select coalesce(jsonb_agg(jsonb_build_object('member_id',m.id,'account_name',left(coalesce(a.display_name,'Cuenta familiar'),100),'relationship',left(coalesce(m.relationship_to_account,''),60),'requested_at',r.consent_at) order by r.consent_at desc),'[]'::jsonb) into pending
 from public.family_registration_requests r join public.family_members m on m.id=r.member_id join public.family_accounts a on a.id=m.family_account_id and a.user_id=r.requested_by
 where can_manage and a.privacy_accepted_at is not null and m.link_status='independiente' and m.linked_patient_id is null
 and upper(trim(p.curp)) ~ '^[A-Z0-9]{18}$' and upper(trim(m.curp))=upper(trim(p.curp)) and m.birth_date=p.birth_date
 and lower(regexp_replace(trim(m.full_name),'[[:space:]]+',' ','g'))=lower(regexp_replace(trim(concat_ws(' ',p.first_name,p.paternal_surname,p.maternal_surname)),'[[:space:]]+',' ','g'))
 and not exists(select 1 from public.family_links l where l.family_member_id=m.id and l.status in ('pendiente','aprobado'));
 return jsonb_build_object('can_manage',can_manage,'links',links,'pending',pending,'matched_identity',coalesce(upper(trim(p.curp)) ~ '^[A-Z0-9]{18}$',false));
end $$;
create function public.vat_family_center_approve(p_local_id text,p_member_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare pid uuid:=vat_national.family_center_patient(p_local_id); p public.patients%rowtype;
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and active and role='administrador') then raise exception 'Administrador requerido' using errcode='42501';end if;
 select * into p from public.patients where id=pid;
 perform 1 from public.family_members m join public.family_registration_requests r on r.member_id=m.id join public.family_accounts a on a.id=m.family_account_id and a.user_id=r.requested_by
 where m.id=p_member_id and a.privacy_accepted_at is not null and m.link_status='independiente' and m.linked_patient_id is null and m.birth_date=p.birth_date
 and upper(trim(p.curp)) ~ '^[A-Z0-9]{18}$' and upper(trim(m.curp))=upper(trim(p.curp)) for update of m,r;
 if not found then raise exception 'Solicitud o identidad no disponible' using errcode='42501';end if;
 perform public.vat_confirm_family_patient(p_member_id,pid);
 insert into public.audit_log(unit_id,user_id,action,entity,entity_id,details) values(p.unit_id,auth.uid(),'family_center_approved','family_members',p_member_id::text,jsonb_build_object('patient_id',pid));
 return true;
end $$;
create function public.vat_family_center_revoke(p_local_id text,p_link_id uuid,p_reason text) returns boolean
language plpgsql security definer set search_path='' as $$
declare pid uuid:=vat_national.family_center_patient(p_local_id); u uuid:=vat_national.clinician(); l public.family_links%rowtype; m public.family_members%rowtype; r public.family_registration_requests%rowtype;
begin
 if not exists(select 1 from public.profiles where id=auth.uid() and active and role='administrador') or p_reason is null or p_reason not in ('solicitud_titular','vinculo_incorrecto','revision_identidad') then raise exception 'No autorizado' using errcode='42501';end if;
 select * into l from public.family_links where id=p_link_id and patient_id=pid and unit_id=u and patient_record_id=p_local_id and status='aprobado';
 if not found then raise exception 'Vínculo no disponible' using errcode='42501';end if;
 select * into m from public.family_members where id=l.family_member_id and linked_patient_id=pid and link_status='vinculado' for update;
 if not found then raise exception 'Vínculo requiere revisión' using errcode='42501';end if;
 select * into l from public.family_links where id=p_link_id and patient_id=pid and unit_id=u and patient_record_id=p_local_id and status='aprobado' for update;
 if not found or exists(select 1 from public.family_links where family_member_id=m.id and id<>p_link_id and status in ('aprobado','pendiente')) then raise exception 'Vínculo requiere revisión' using errcode='42501';end if;
 select * into r from public.family_registration_requests where member_id=m.id for update;
 insert into public.audit_log(unit_id,user_id,action,entity,entity_id,details) values(u,auth.uid(),'family_center_revoked','family_links',p_link_id::text,jsonb_build_object('patient_id',pid,'member_id',m.id,'reason',p_reason,'prior_request_by',r.requested_by,'prior_consent_at',r.consent_at,'prior_history_consent_at',r.history_consent_at));
 update public.family_links set status='revocado' where id=p_link_id;
 update public.family_members set linked_patient_id=null,link_status='independiente',updated_at=now() where id=m.id;
 -- Invalidate the old request; its evidence is retained in audit and a fresh request is required.
 delete from public.family_registration_requests where member_id=m.id;
 return true;
end $$;
revoke all on function public.vat_family_center(text),public.vat_family_center_approve(text,uuid),public.vat_family_center_revoke(text,uuid,text) from public,anon,authenticated;
grant execute on function public.vat_family_center(text),public.vat_family_center_approve(text,uuid),public.vat_family_center_revoke(text,uuid,text) to authenticated;
commit;
