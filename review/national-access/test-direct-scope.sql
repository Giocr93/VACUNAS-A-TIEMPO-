-- Synthetic only; simulate the currently permissive access policy.
create table public.unit_snapshots(unit_id uuid primary key,payload jsonb);
insert into public.unit_snapshots values('00000000-0000-0000-0000-000000000001','{}'),('00000000-0000-0000-0000-000000000002','{}');
grant select,insert,update,delete on public.patients,public.vaccinations,public.sync_records,public.unit_snapshots to authenticated;
create policy synthetic_broad on public.patients for all to authenticated using(true) with check(true);
create policy synthetic_broad on public.vaccinations for all to authenticated using(true) with check(true);
create policy synthetic_broad on public.sync_records for all to authenticated using(true) with check(true);
create policy synthetic_broad on public.unit_snapshots for all to authenticated using(true) with check(true);
\ir 008-direct-scope-PENDING.sql
set role authenticated;
-- Admin B cannot access unit A data or own-unit structured vaccinations of A's patient.
do $$ begin
 if (select count(*) from public.patients)<>0 or (select count(*) from public.vaccinations)<>0 or (select count(*) from public.sync_records where unit_id='00000000-0000-0000-0000-000000000001')<>0 or (select count(*) from public.unit_snapshots)<>1 then raise exception 'Direct remote read bypass';end if;
 begin insert into public.vaccinations(id,patient_id,unit_id) values('99999999-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002');raise exception 'Direct cross-unit application bypass';exception when insufficient_privilege then null;end;
 begin insert into public.patients(id,unit_id,registered_unit_id) values('99999999-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001');raise exception 'Direct origin spoof';exception when insufficient_privilege then null;end;
 if (select count(*) from public.sync_records where record_id='stock-b')<>1 then raise exception 'Local stock lost';end if;
 if (select sum(registered_patients) from public.vat_national_admin_units())<>1 then raise exception 'Aggregate broken';end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000001"}',false);
do $$ begin
 if (select count(*) from public.patients)<>1 or (select count(*) from public.vaccinations)<>1 then raise exception 'Own patient history broken';end if;
 if (select count(*) from public.unit_snapshots)<>1 then raise exception 'Own snapshot scope broken';end if;
end $$;
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000002"}',false);
do $$ begin if (select count(*) from public.patients)<>0 then raise exception 'Invalid session direct read';end if;end $$;
reset role;
select 'VAT direct scope: synthetic checks passed';
