-- Exact legacy RPC fixture + synthetic schema extensions, no real records.
alter table public.patients add column clinical_data jsonb default '{}'::jsonb,add column registered_by uuid,add column registered_at timestamptz,
 add column created_by uuid,add column created_at timestamptz default now(),add column updated_by uuid,add column updated_at timestamptz default now(),add column version bigint default 1,
 add column mother_or_guardian_name text,add column phone text,add column address jsonb;
alter table public.patients alter column id set default gen_random_uuid();
alter table public.sync_records add column device_id text;
alter table public.unit_snapshots add column revision bigint default 1,add column updated_at timestamptz default now(),add column updated_by uuid,add column device_id text;
create table public.audit_log(unit_id uuid,user_id uuid,action text,entity text,entity_id text,details jsonb,device_id text);
create function public.current_user_unit_id() returns uuid language sql stable security definer as $$ select unit_id from public.profiles where id=auth.uid() $$;
create function public.current_user_active() returns boolean language sql stable security definer as $$ select coalesce((select active from public.profiles where id=auth.uid()),false) $$;
create function public.can_write_unit(p_unit uuid) returns boolean language sql stable security definer as $$ select p_unit=public.current_user_unit_id() and public.current_user_active() $$;
update public.sync_records set updated_at=now() where updated_at is null;
update public.patients set clinical_data='{"id":"local-numeric","_syncId":"local-test"}' where local_id='local-test';
update public.unit_snapshots set payload='{"data":{"patients":[],"vaccinations":[],"appointments":[]}}';
\ir test-legacy-sync-fixture.sql
\ir 009-sync-boundary-candidate.sql
do $$ begin
 if has_function_privilege('authenticated','vat_national.sync_push_records(jsonb)','execute') or has_function_privilege('authenticated','public.apply_sync_patient(uuid,text,jsonb,boolean,bigint,uuid)','execute') then raise exception 'Legacy helper exposed';end if;
end $$;
-- Local nurse A: existing local patient and application synchronize normally.
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000001"}',false);
set role authenticated;
do $$ declare s record;
begin
 if has_table_privilege('authenticated','public.sync_records','insert') or has_table_privilege('authenticated','public.unit_snapshots','select') then raise exception 'Direct bypass privilege';end if;
 select * into s from public.sync_push_records('[{"op_id":"local-edit","entity":"patients","record_id":"local-test","base_version":0,"payload":{"id":"local-numeric","globalPatientId":"global-test","name":"Paciente local"}}]');
 if s.ok is distinct from true then raise exception 'Local patient update blocked: %',s.reason;end if;
 select * into s from public.sync_push_records('[{"op_id":"local-vac","entity":"vaccinations","record_id":"local-new-vac","base_version":0,"payload":{"patientId":"local-numeric","vaccine":"FICTICIA","dose":"1"}}]');
 if s.ok is distinct from true then raise exception 'Local vaccination blocked: %',s.reason;end if;
 if not exists(select 1 from public.sync_pull_records() where record_id='local-new-vac') then raise exception 'Local application not synced';end if;
 if exists(select 1 from public.sync_pull_records() where record_id='conflict') then raise exception 'Conflicting row leaked';end if;
 select * into s from public.push_unit_snapshot(1,'{"data":{"patients":[{"_syncId":"local-test","id":"local-numeric","globalPatientId":"global-test"}],"vaccinations":[{"patientId":"local-numeric"}]}}','synthetic');
 if s.ok is distinct from true then raise exception 'Local snapshot push blocked';end if;
 if (select count(*) from public.get_unit_snapshot())<>1 then raise exception 'Local snapshot pull blocked';end if;
end $$;
-- Admin B: cannot learn foreign identities, overwrite them, or sync remote applications.
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000002"}',false);
do $$ declare s record;
begin
 select * into s from public.sync_push_records('[{"op_id":"foreign","entity":"patients","record_id":"local-test","base_version":0,"payload":{"globalPatientId":"global-test","name":"Alteración"}}]');
 if s.ok is distinct from false or s.new_version is not null then raise exception 'Foreign patient write/leak';end if;
 select * into s from public.sync_push_records('[{"op_id":"foreign-vac","entity":"vaccinations","record_id":"foreign-new","base_version":0,"payload":{"canonicalPatientId":"30000000-0000-0000-0000-000000000001","vaccine":"FICTICIA"}}]');
 if s.ok is distinct from false then raise exception 'Foreign application bypass';end if;
 if exists(select 1 from public.sync_pull_records() where entity='vaccinations') or exists(select 1 from public.sync_records where entity='vaccinations') then raise exception 'Foreign application read';end if;
 begin perform public.push_unit_snapshot(1,'{"data":{"patients":[{"_syncId":"local-test","globalPatientId":"global-test"}]}}','synthetic');raise exception 'Foreign snapshot accepted';exception when insufficient_privilege then null;end;
 -- A genuinely new patient in B and subsequent local vaccination both succeed.
 select * into s from public.sync_push_records('[{"op_id":"new-local","entity":"patients","record_id":"new-b","base_version":0,"payload":{"id":"new-b","globalPatientId":"new-global-b","name":"Ficticio","birth":"2001-01-01"}}]');
 if s.ok is distinct from true then raise exception 'Local new registration blocked: %',s.reason;end if;
 select * into s from public.sync_push_records('[{"op_id":"new-vac","entity":"vaccinations","record_id":"new-b-vac","base_version":0,"payload":{"patientId":"new-b","vaccine":"FICTICIA"}}]');
 if s.ok is distinct from true then raise exception 'New local vaccination blocked: %',s.reason;end if;
end $$;
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000001"}',false);
do $$ begin
 begin perform public.sync_pull_records();raise exception 'Invalid session pull';exception when insufficient_privilege then null;end;
 begin perform public.get_unit_snapshot();raise exception 'Invalid session snapshot';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$ begin
 if (select first_name from public.patients where local_id='local-test')<>'Paciente local' or (select count(*) from public.patients)<>2 then raise exception 'Foreign record modified or duplicated';end if;
end $$;
select 'VAT sync boundary: synthetic checks passed';
