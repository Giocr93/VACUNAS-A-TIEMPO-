-- Draft: transactional approval, requires pilot and review drafts.
-- Existing patient links require the professional to verify identity AND guardian authorization.
create function public.family_intake_approve(p_request uuid,p_first_name text,p_paternal text,p_maternal text,p_existing_patient uuid default null,p_verified boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.family_intake_requests%rowtype; m public.family_members%rowtype; a public.family_accounts%rowtype; p public.patients%rowtype; uid uuid:=auth.uid(); c text; n text; rid text; payload jsonb; pid uuid; check_result jsonb; unit_name text;
begin
 if uid is null or p_verified is distinct from true then raise exception 'Verifique identidad y autorización del titular o tutor'; end if;
 select * into r from public.family_intake_requests where id=p_request for update;
 if not found or not coalesce(public.can_write_unit(r.unit_id),false) then raise exception 'No autorizado'; end if;
 if r.status='aprobado' then return jsonb_build_object('ok',true,'status','aprobado'); end if;
 if r.status<>'pendiente' then raise exception 'Solicitud no pendiente'; end if;
 select * into strict m from public.family_members where id=r.member_id for update;
 select * into strict a from public.family_accounts where id=m.family_account_id;
 if a.user_id<>r.requested_by or a.privacy_accepted_at is null then raise exception 'Consentimiento o titular no válido'; end if;
 if exists(select 1 from public.family_links l where l.family_member_id=m.id and l.status='aprobado') then raise exception 'Integrante ya vinculado; revisar solicitud'; end if;
 select u.name into unit_name from public.units u where u.id=r.unit_id and u.active and u.level='local';
 if not found then raise exception 'Unidad no disponible'; end if;
 c:=nullif(upper(btrim(m.curp)),'');
 if m.birth_date is null or m.birth_date>current_date or nullif(btrim(m.full_name),'') is null then raise exception 'Datos de identidad incompletos'; end if;
 if c is not null and c !~ '^[A-Z0-9]{18}$' then raise exception 'CURP inválida'; end if;
 -- Serialize competing intake approvals; canonical unique indexes protect exact CURP races.
 perform pg_catalog.pg_advisory_xact_lock(84732016);
 if p_existing_patient is not null then
   select * into p from public.patients where id=p_existing_patient and not deleted and unit_id=r.unit_id for update;
   if not found then raise exception 'Expediente no disponible en esta unidad'; end if;
   if c is null or p.curp is distinct from c or p.birth_date is distinct from m.birth_date then raise exception 'Identidad no coincide; requiere revisión presencial'; end if;
   rid:=p.local_id; pid:=p.id;
   if not exists(select 1 from public.sync_records s where s.unit_id=r.unit_id and s.entity='patients' and s.record_id=rid and not s.deleted) then raise exception 'Expediente sin sincronización profesional'; end if;
 else
   if nullif(btrim(p_first_name),'') is null or length(coalesce(p_first_name,''))>150 or length(coalesce(p_paternal,''))>100 or length(coalesce(p_maternal,''))>100 then raise exception 'Nombre profesional inválido'; end if;
   n:=upper(regexp_replace(btrim(concat_ws(' ',nullif(btrim(p_first_name),''),nullif(btrim(p_paternal),''),nullif(btrim(p_maternal),''))),'[[:space:]]+',' ','g'));
   if n is distinct from upper(regexp_replace(btrim(m.full_name),'[[:space:]]+',' ','g')) then raise exception 'Nombre diferente; solicite corrección antes de aprobar'; end if;
   check_result:=public.family_intake_duplicate_check(r.id);
   if coalesce((check_result->>'curp_match')::boolean,false) or coalesce((check_result->>'name_birth_match')::boolean,false) then raise exception 'Posible duplicado; no se crea otro expediente'; end if;
   rid:=gen_random_uuid()::text;
   payload:=jsonb_strip_nulls(jsonb_build_object('id',rid,'_syncId',rid,'globalPatientId',rid,'name',btrim(p_first_name),'pat',nullif(btrim(p_paternal),''),'mat',nullif(btrim(p_maternal),''),'curp',c,'birth',m.birth_date,'sex',m.sex,'guardian',m.guardian_name,'phone',a.phone,'registeredAt',now(),'registeredBy',uid,'registeredById',uid,'registeredUnitId',r.unit_id,'registeredUnitName',unit_name,'censusPending',true,'source','VAT Familias','_version',1,'_updatedAt',now()));
   -- Use canonical identity path and never attach to an unexpected existing record.
   pid:=public.apply_sync_patient(r.unit_id,rid,payload,false,1,uid);
   if not exists(select 1 from public.patients pp where pp.id=pid and pp.local_id=rid and pp.unit_id=r.unit_id and not pp.deleted) then raise exception 'Conflicto de identidad: operación revertida'; end if;
   payload:=payload||jsonb_build_object('canonicalPatientId',pid);
   insert into public.sync_records(unit_id,entity,record_id,payload,deleted,version,updated_at,updated_by) values(r.unit_id,'patients',rid,payload,false,1,now(),uid);
 end if;
 insert into public.family_links(family_member_id,patient_id,unit_id,patient_record_id,link_method,status,requested_by,approved_by,approved_at,notes)
 values(m.id,pid,r.unit_id,rid,'manual_profesional','aprobado',r.requested_by,uid,now(),'Identidad y autorización revisadas por profesional');
 update public.family_members set linked_patient_id=pid,link_status='vinculado',updated_at=now() where id=m.id;
 update public.family_intake_requests set status='aprobado',reviewed_by=uid,reviewed_at=now(),notes='Solicitud aprobada por la unidad' where id=r.id;
 return jsonb_build_object('ok',true,'status','aprobado','created',p_existing_patient is null);
end $$;
revoke all on function public.family_intake_approve(uuid,text,text,text,uuid,boolean) from public,anon;
grant execute on function public.family_intake_approve(uuid,text,text,text,uuid,boolean) to authenticated;
-- Candidate lookup: exact CURP and birth only within authorized requesting unit.
create function public.family_intake_candidates(p_request uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.family_intake_requests%rowtype; m public.family_members%rowtype;
begin
 if auth.uid() is null then raise exception 'Sesión requerida'; end if;
 select * into r from public.family_intake_requests where id=p_request;
 if not found or not coalesce(public.can_write_unit(r.unit_id),false) then raise exception 'No autorizado'; end if;
 if r.status<>'pendiente' then raise exception 'Solicitud no pendiente'; end if;
 select * into strict m from public.family_members where id=r.member_id;
 return coalesce((select jsonb_agg(to_jsonb(q)) from (select p.id,p.first_name,p.paternal_surname,p.maternal_surname,p.birth_date from public.patients p where p.unit_id=r.unit_id and not p.deleted and p.curp=nullif(upper(btrim(m.curp)),'') and p.birth_date=m.birth_date limit 5) q),'[]'::jsonb);
end $$;
revoke all on function public.family_intake_candidates(uuid) from public,anon;
grant execute on function public.family_intake_candidates(uuid) to authenticated;
