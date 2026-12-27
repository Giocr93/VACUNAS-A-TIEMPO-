-- Coordinated candidate only. Preserve old RPC signatures, never expose legacy implementations.
begin;
create function vat_national.sync_patient_match(p_unit uuid,p_payload jsonb,p_key text default null) returns uuid
language sql stable security definer set search_path='' as $$
 select case when count(*)=1 then min(p.id::text)::uuid else null end from public.patients p
 where p.unit_id=p_unit and coalesce(p.registered_unit_id,p.unit_id)=p_unit and p.merged_into_patient_id is null
 and (p_key is null or p.local_id=p_key)
 and (nullif(p_payload->>'registeredUnitId','') is null or p_payload->>'registeredUnitId'=p_unit::text)
 and (nullif(p_payload->>'patientRegisteredUnitId','') is null or p_payload->>'patientRegisteredUnitId'=p_unit::text)
 and (nullif(p_payload->>'canonicalPatientId','') is null or p_payload->>'canonicalPatientId'=p.id::text)
 and (nullif(p_payload->>'patientCanonicalId','') is null or p_payload->>'patientCanonicalId'=p.id::text)
 and (nullif(p_payload->>'globalPatientId','') is null or p_payload->>'globalPatientId' in(p.global_patient_key,p.id::text))
 and (nullif(p_payload->>'global_patient_key','') is null or p_payload->>'global_patient_key' in(p.global_patient_key,p.id::text))
 and (nullif(p_payload->>'patientId','') is null or p_payload->>'patientId' in(p.local_id,p.id::text,p.clinical_data->>'id',p.clinical_data->>'_syncId'))
 and (p_key is not null or nullif(p_payload->>'canonicalPatientId','') is not null or nullif(p_payload->>'patientCanonicalId','') is not null or nullif(p_payload->>'globalPatientId','') is not null or nullif(p_payload->>'global_patient_key','') is not null or nullif(p_payload->>'patientId','') is not null)
$$;
create function vat_national.sync_visible(p_unit uuid,p_entity text,p_key text,p_payload jsonb) returns boolean
language plpgsql stable security definer set search_path='' as $$
begin
 if jsonb_typeof(p_payload) is distinct from 'object' or p_payload->>'_globalReference'='true' or p_payload->>'_globalHistoryReference'='true' then return false;end if;
 if p_entity='patients' then return vat_national.sync_patient_match(p_unit,p_payload,p_key) is not null;end if;
 if p_entity in ('vaccinations','appointments') or (p_entity='openVialAudit' and nullif(p_payload->>'patientId','') is not null) then
  return vat_national.sync_patient_match(p_unit,p_payload) is not null;
 end if;
 return true;
end $$;
-- New patients must not collide with an existing global identity. Existing
-- patients can only be synced through their exact local record key.
create function vat_national.patient_write_allowed(p_unit uuid,p_key text,p_payload jsonb,p_deleted boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare r public.patients%rowtype; n integer; c text:=nullif(upper(trim(p_payload->>'curp')),''); g text:=coalesce(nullif(trim(p_payload->>'globalPatientId'),''),nullif(trim(p_payload->>'global_patient_key'),''),nullif(trim(p_payload->>'_syncId'),''),p_key); matched uuid;
begin
 if jsonb_typeof(p_payload) is distinct from 'object' or p_payload->>'_globalReference'='true' or (nullif(p_payload->>'registeredUnitId','') is not null and p_payload->>'registeredUnitId'<>p_unit::text) then return false;end if;
 -- Shares the family intake lock to avoid simultaneous claim of identity.
 perform pg_advisory_xact_lock(hashtextextended('vat_family_intake',0));
 select count(*),min(p.id::text)::uuid into n,matched from public.patients p where not coalesce(p.deleted,false)
 and (p.local_id=p_key or p.global_patient_key=g or (c is not null and upper(trim(p.curp))=c));
 if n=0 then
  return not p_deleted and nullif(p_payload->>'canonicalPatientId','') is null and nullif(p_payload->>'patientCanonicalId','') is null
  and (nullif(p_payload->>'globalPatientId','') is null or nullif(p_payload->>'global_patient_key','') is null or p_payload->>'globalPatientId'=p_payload->>'global_patient_key');
 end if;
 if n<>1 then return false;end if;
 select * into r from public.patients where id=matched for update;
 return r.local_id=p_key and r.id=vat_national.sync_patient_match(p_unit,p_payload,p_key);
end $$;
revoke all on function vat_national.sync_patient_match(uuid,jsonb,text),vat_national.sync_visible(uuid,text,text,jsonb),vat_national.patient_write_allowed(uuid,text,jsonb,boolean) from public,anon,authenticated;
-- Keep legacy implementation inside a non-exposed schema. The wrapper below
-- checks each item BEFORE invoking it; original output protocol stays intact.
alter function public.sync_push_records(jsonb) set schema vat_national;
revoke all on function vat_national.sync_push_records(jsonb),public.apply_sync_patient(uuid,text,jsonb,boolean,bigint,uuid) from public,anon,authenticated;
create function public.sync_push_records(p_records jsonb)
returns table(op_id text,entity text,record_id text,ok boolean,reason text,new_version bigint,updated_at timestamptz)
language plpgsql security definer set search_path='' as $$
declare u uuid:=vat_national.clinician(); i jsonb; e text; k text; old_row public.sync_records%rowtype;
begin
 if not exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('enfermeria','responsable','director','administrador') and p.active) then raise exception 'Perfil sin permiso de escritura' using errcode='42501';end if;
 if jsonb_typeof(p_records) is distinct from 'array' or jsonb_array_length(p_records)>1000 then raise exception 'Lote inválido';end if;
 for i in select value from jsonb_array_elements(p_records) loop
  e:=i->>'entity';k:=i->>'record_id';
  if e is null or nullif(k,'') is null then return query select i->>'op_id',e,k,false,'Registro no válido',null::bigint,null::timestamptz;continue;end if;
  if e='patients' then perform pg_advisory_xact_lock(hashtextextended('vat_family_intake',0));end if;
  select * into old_row from public.sync_records s where s.unit_id=u and s.entity=e and s.record_id=k for update;
  if found and not vat_national.sync_visible(u,e,k,old_row.payload) then return query select i->>'op_id',e,k,false,'Registro requiere revisión en unidad de origen',null::bigint,null::timestamptz;continue;end if;
  if (e='patients' and vat_national.patient_write_allowed(u,k,i->'payload',coalesce((i->>'deleted')::boolean,false)) is distinct from true)
  or (e<>'patients' and vat_national.sync_visible(u,e,k,i->'payload') is distinct from true)
  or exists(select 1 from vat_national.capture_operations o where o.id::text=k and e='vaccinations') then
   return query select i->>'op_id',e,k,false,'Registro requiere revisión en unidad de origen',null::bigint,null::timestamptz;continue;
  end if;
  return query select * from vat_national.sync_push_records(jsonb_build_array(i));
 end loop;
end $$;
create or replace function public.sync_pull_records(p_since timestamptz default '1970-01-01 00:00:00+00')
returns table(entity text,record_id text,payload jsonb,deleted boolean,version bigint,updated_at timestamptz,device_id text)
language plpgsql security definer set search_path='' as $$
declare u uuid:=vat_national.clinician();
begin
 return query select r.entity,r.record_id,r.payload,r.deleted,r.version,r.updated_at,r.device_id from public.sync_records r
 where r.unit_id=u and r.updated_at>coalesce(p_since,'1970-01-01'::timestamptz)
 and vat_national.sync_visible(u,r.entity,r.record_id,r.payload) order by r.updated_at,r.record_id limit 5000;
end $$;
-- Direct writes must use the validated RPC; direct reads use the same scope.
create function public.vat_national_sync_visible(p_unit uuid,p_entity text,p_key text,p_payload jsonb) returns boolean
language sql stable security definer set search_path='' as $$
 select public.vat_national_operating_unit(p_unit) and vat_national.sync_visible(p_unit,p_entity,p_key,p_payload)
$$;
revoke all on function public.vat_national_sync_visible(uuid,text,text,jsonb),public.sync_push_records(jsonb),public.sync_pull_records(timestamptz) from public,anon,authenticated;
grant execute on function public.vat_national_sync_visible(uuid,text,text,jsonb),public.sync_push_records(jsonb),public.sync_pull_records(timestamptz) to authenticated;
create policy vat_national_sync_read_visible on public.sync_records as restrictive for select to authenticated using(public.vat_national_sync_visible(unit_id,entity,record_id,payload));
revoke insert,update,delete on public.sync_records from anon,authenticated;
-- Full snapshots may contain legacy patient references. Never silently replace
-- the user's data with a filtered snapshot: refuse if its known rows are unsafe.
create function vat_national.snapshot_safe(p_unit uuid,p_payload jsonb) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare e text; row_data jsonb; k text;
begin
 if jsonb_typeof(p_payload->'data') is distinct from 'object' then return false;end if;
 foreach e in array array['patients','vaccinations','appointments','openVialAudit'] loop
  if not (p_payload->'data' ? e) then continue;end if;
  if jsonb_typeof(p_payload->'data'->e) is distinct from 'array' then return false;end if;
  for row_data in select value from jsonb_array_elements(p_payload->'data'->e) loop
   k:=coalesce(nullif(row_data->>'_syncId',''),case when e='patients' and nullif(row_data->>'curp','') is not null then 'curp-'||upper(trim(row_data->>'curp')) end,row_data->>'id');
   if (e='patients' and k is null) or not vat_national.sync_visible(p_unit,e,k,row_data) then return false;end if;
  end loop;
 end loop;
 return true;
end $$;
revoke all on function vat_national.snapshot_safe(uuid,jsonb) from public,anon,authenticated;
alter function public.get_unit_snapshot() set schema vat_national;
alter function public.push_unit_snapshot(bigint,jsonb,text) set schema vat_national;
revoke all on function vat_national.get_unit_snapshot(),vat_national.push_unit_snapshot(bigint,jsonb,text) from public,anon,authenticated;
create function public.get_unit_snapshot() returns table(revision bigint,payload jsonb,updated_at timestamptz,device_id text)
language plpgsql security definer set search_path='' as $$
declare u uuid:=vat_national.clinician(); s record;
begin
 for s in select * from vat_national.get_unit_snapshot() loop
  if not vat_national.snapshot_safe(u,s.payload) then raise exception 'Respaldo requiere revisión; no se reemplazaron datos' using errcode='42501';end if;
  return query select s.revision,s.payload,s.updated_at,s.device_id;
 end loop;
end $$;
create function public.push_unit_snapshot(p_expected_revision bigint,p_payload jsonb,p_device_id text)
returns table(ok boolean,new_revision bigint,current_revision bigint)
language plpgsql security definer set search_path='' as $$
declare u uuid:=vat_national.clinician();
begin
 if not exists(select 1 from public.profiles p where p.id=auth.uid() and p.role in ('enfermeria','responsable','director','administrador') and p.active) or not vat_national.snapshot_safe(u,p_payload) then raise exception 'Respaldo requiere revisión; no se reemplazaron datos' using errcode='42501';end if;
 return query select * from vat_national.push_unit_snapshot(p_expected_revision,p_payload,p_device_id);
end $$;
revoke all on function public.get_unit_snapshot(),public.push_unit_snapshot(bigint,jsonb,text) from public,anon,authenticated;
grant execute on function public.get_unit_snapshot(),public.push_unit_snapshot(bigint,jsonb,text) to authenticated;
revoke all on public.unit_snapshots from anon,authenticated;
commit;
