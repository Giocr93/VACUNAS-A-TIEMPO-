\set ON_ERROR_STOP on
-- Disposable postgres17, synthetic fixtures only.
do $$ begin if current_database()<>'vat_national_test' then raise exception 'Synthetic database required';end if;end $$;
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create table public.units(id uuid primary key,active boolean,name text);
create table public.profiles(id uuid primary key,unit_id uuid,active boolean,role text);
create table public.patients(id uuid primary key,unit_id uuid,registered_unit_id uuid,merged_into_patient_id uuid,deleted boolean,curp text,birth_date date,first_name text,paternal_surname text,maternal_surname text,sex text);
create table public.vaccinations(id uuid primary key,patient_id uuid,unit_id uuid,vaccine_code text,dose_code text,application_date date,lot_number text,source text,deleted boolean);
insert into public.units values ('00000000-0000-0000-0000-000000000001',true,'Unidad A ficticia'),('00000000-0000-0000-0000-000000000002',true,'Unidad B ficticia');
insert into public.profiles values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001',true,'enfermeria'),('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002',true,'enfermeria'),('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000002',true,'familiar');
insert into auth.sessions values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',null),('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002',null),('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000003',null);
insert into public.patients values ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001',null,false,'TEST200101HXXABC00','2001-01-01','Paciente','Prueba','Ficticia','M');
insert into public.vaccinations values ('40000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','DEMO','1','2020-01-01','LOTE-FICTICIO','test',false);
create table public.family_accounts(id uuid primary key,user_id uuid);
create table public.family_members(id uuid primary key,family_account_id uuid,link_status text,linked_patient_id uuid,birth_date date,full_name text,curp text);
create table public.family_registration_requests(member_id uuid,requested_by uuid);
insert into public.family_accounts values ('50000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000003');
insert into public.family_members values ('60000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001','independiente',null,'2001-01-01','Paciente Prueba Ficticia','TEST200101HXXABC00'),('60000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000001','independiente',null,'2001-01-01','Paciente Prueba Ficticia','TEST200101HXXABC00');
insert into public.family_registration_requests values ('60000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000003');
alter table public.patients add column local_id text, add column global_patient_key text;
update public.patients set local_id='local-test',global_patient_key='global-test';
alter table public.vaccinations add column route text, add column site text,add column vaccinator_id uuid,add column version bigint,add column created_at timestamptz,add column updated_at timestamptz;
create table public.sync_records(unit_id uuid,entity text,record_id text,payload jsonb,deleted boolean,version bigint,updated_at timestamptz,updated_by uuid,primary key(unit_id,entity,record_id));
insert into public.sync_records(unit_id,entity,record_id,payload,deleted,version) values
('00000000-0000-0000-0000-000000000001','vaccinations','40000000-0000-0000-0000-000000000001','{"canonicalPatientId":"30000000-0000-0000-0000-000000000001","vaccine":"DEMO","dose":"1","date":"2020-01-01","lot":"LOTE-FICTICIO","notes":"PRIVATE"}',false,1),
('00000000-0000-0000-0000-000000000002','vaccinations','canonical','{"canonicalPatientId":"30000000-0000-0000-0000-000000000001","vaccine":"TEST","dose":"2"}',false,1),
('00000000-0000-0000-0000-000000000001','vaccinations','local','{"patientId":"local-test","vaccine":"TEST","dose":"3"}',false,1),
('00000000-0000-0000-0000-000000000002','vaccinations','foreign-local','{"patientId":"local-test"}',false,1),
('00000000-0000-0000-0000-000000000001','vaccinations','conflict','{"patientId":"local-test","canonicalPatientId":"30000000-0000-0000-0000-000000000009"}',false,1),
('00000000-0000-0000-0000-000000000001','vaccinations','deleted','{"patientId":"local-test"}',true,1),
('00000000-0000-0000-0000-000000000002','inventory','stock-b','{"active":true,"productCode":"SYNTHETIC","dosesPerVial":1,"qty":2,"expiry":"2099-01-01","lot":"TEST-B"}',false,1),
('00000000-0000-0000-0000-000000000001','inventory','stock-a','{"active":true,"productCode":"SYNTHETIC","dosesPerVial":1,"qty":2,"expiry":"2099-01-01","lot":"TEST-A"}',false,1);
\ir 001-national-access-candidate.sql
\ir 003-family-match-candidate.sql
\ir 004-history-candidate.sql
\ir 005-application-candidate.sql
do $$ begin
 if has_function_privilege('anon','public.vat_national_find(text,date,boolean)','execute') or has_function_privilege('anon','public.vat_national_check(uuid)','execute') or has_function_privilege('anon','public.vat_national_consent_by_identity(text,date,boolean,text,text,text)','execute') or has_function_privilege('anon','public.vat_national_family_match(uuid)','execute') or has_table_privilege('authenticated','vat_national.consents','select') then raise exception 'Unexpected privilege';end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000002"}',false);
do $$ begin
 if (public.vat_national_find('TEST200101HXXABC00','2001-01-01',true)->>'available')::boolean then raise exception 'Consent bypass';end if;
 begin perform public.vat_national_consent_by_identity('TEST200101HXXABC00','2001-01-01',true,'vat-national-draft-1','synthetic-ref-001','titular');raise exception 'Foreign grant by identity';exception when insufficient_privilege then null;end;
 begin perform public.vat_national_record_consent('30000000-0000-0000-0000-000000000001',true,'vat-national-draft-1','synthetic-ref-001','titular');raise exception 'Foreign grant';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000001"}',false);
select public.vat_national_consent_by_identity('TEST200101HXXABC00','2001-01-01',true,'vat-national-draft-1','synthetic-ref-001','titular');
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000002"}',false);
do $$ declare x jsonb; e uuid; d jsonb; begin
 if (public.vat_national_find('TEST200101HXXABC00','2001-01-02',true)->>'available')::boolean then raise exception 'Incorrect birth matched';end if;
 x:=public.vat_national_find('TEST200101HXXABC00','2001-01-01',true);
 if x->>'available'<>'true' then raise exception 'Cross-unit nurse denied';end if;
 e:=(x->>'encounter_id')::uuid; perform set_config('vat.test.encounter',e::text,false);
 if public.vat_national_check(e) is distinct from true then raise exception 'Missing live authorization';end if;
 d:=public.vat_national_record(e);
 if jsonb_array_length(d->'vaccinations')<>1 or d->>'history_complete'<>'false' or (d->'patient')?'phone' or jsonb_array_length(d->'sync_vaccinations')<>3 or d::text like '%PRIVATE%' then raise exception 'Wrong record';end if;
 perform public.vat_national_request_correction(e,'aplicacion','40000000-0000-0000-0000-000000000001','Corrección de prueba');
end $$;
reset role;
do $$ declare e uuid:=current_setting('vat.test.encounter')::uuid;
 op uuid:='70000000-0000-0000-0000-000000000001';
 policy uuid:='80000000-0000-0000-0000-000000000001';
begin
 begin perform vat_national.apply_candidate(e,op,'stock-b',1,policy);raise exception 'Disabled capture bypass';exception when insufficient_privilege then null;end;
 if has_function_privilege('authenticated','vat_national.apply_candidate(uuid,uuid,text,bigint,uuid)','execute') then raise exception 'Prototype public';end if;
 update vat_national.capture_settings set enabled=true;
 insert into vat_national.capture_policies values(policy,'SYNTHETIC','TEST-ONLY','1','synthetic','synthetic',0,100000,true);
 if vat_national.apply_candidate(e,op,'stock-b',1,policy)<>op then raise exception 'Application missing';end if;
 if vat_national.apply_candidate(e,op,'stock-b',1,policy)<>op then raise exception 'Idempotence failure';end if;
 if (select payload->>'qty' from public.sync_records where record_id='stock-b')<>'1' or (select count(*) from public.vaccinations where id=op)<>1 or (select count(*) from public.sync_records where record_id=op::text)<>1 then raise exception 'Atomic stock failure';end if;
 begin perform vat_national.apply_candidate(e,'70000000-0000-0000-0000-000000000002','stock-b',1,policy);raise exception 'Unexpected success';exception when raise_exception then if sqlerrm<>'Inventario no disponible o desactualizado' then raise;end if;end;
 begin perform vat_national.apply_candidate(e,'70000000-0000-0000-0000-000000000002','stock-a',1,policy);raise exception 'Unexpected success';exception when raise_exception then if sqlerrm<>'Inventario no disponible o desactualizado' then raise;end if;end;
 if (select count(*) from public.patients)<>1 or (select payload->>'qty' from public.sync_records where record_id='stock-a')<>'2' then raise exception 'Foreign unit modified';end if;
 update vat_national.capture_settings set enabled=false;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000003"}',false);
do $$ begin
 begin perform public.vat_national_find('TEST200101HXXABC00','2001-01-01',true);raise exception 'Family role bypass';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000001"}',false);
do $$ begin
 begin perform public.vat_national_record(current_setting('vat.test.encounter')::uuid);raise exception 'Encounter reuse';exception when insufficient_privilege then null;end;
end $$;
select public.vat_national_consent_by_identity('TEST200101HXXABC00','2001-01-01',false,'vat-national-draft-1','synthetic-ref-002','titular');
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000002"}',false);
do $$ begin
 begin perform public.vat_national_record(current_setting('vat.test.encounter')::uuid);raise exception 'Revocation bypass';exception when insufficient_privilege then null;end;
 begin perform public.vat_national_check(current_setting('vat.test.encounter')::uuid);raise exception 'Revocation check bypass';exception when insufficient_privilege then null;end;
end $$;
-- Family lookup is purpose-bound, no roster. Active nurse is denied.
do $$ begin
 begin perform public.vat_national_family_match('60000000-0000-0000-0000-000000000001');raise exception 'Nurse family match bypass';exception when insufficient_privilege then null;end;
end $$;
reset role;
update public.profiles set role='administrador' where id='10000000-0000-0000-0000-000000000002';
set role authenticated;
do $$ begin
 if (select count(*) from public.vat_national_family_match('60000000-0000-0000-0000-000000000001'))<>1 then raise exception 'Pending family match missing';end if;
 begin perform public.vat_national_family_match('60000000-0000-0000-0000-000000000002');raise exception 'Unrequested family match';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$ begin if (select count(*) from vat_national.corrections)<>1 or (select count(*) from vat_national.events where action='clinical_view')<>1 then raise exception 'Audit missing';end if;end $$;
select 'VAT national: synthetic checks passed';

\ir test-vial.sql

\ir 007-admin-overview-candidate.sql
set role authenticated;
do $$ begin
 begin perform public.vat_national_admin_units();raise exception 'Nurse admin bypass';exception when insufficient_privilege then null;end;
end $$;
reset role;
update public.profiles set role='administrador' where id='10000000-0000-0000-0000-000000000002';
set role authenticated;
do $$ begin
 if (select sum(registered_patients) from public.vat_national_admin_units())<>1 then raise exception 'Wrong aggregate';end if;
 if has_function_privilege('anon','public.vat_national_admin_units()','execute') then raise exception 'Public overview';end if;
end $$;
reset role;

\ir test-direct-scope.sql

\ir test-sync-boundary.sql

\ir test-purpose-routes.sql

\ir test-onsite.sql

\ir test-capture-orders.sql

\ir 014-report-projection-candidate.sql
\ir test-clinical-issuer.sql
\ir test-report-projection.sql

\ir test-family-boundaries.sql
\ir test-clinical-policy-review.sql

\ir test-history-cut.sql
