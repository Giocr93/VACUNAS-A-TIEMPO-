-- test-clinical-issuer created one interunit application after projection migration.
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000002"}',false);
set role authenticated;
do $$ declare j jsonb; d date:=timezone('America/Mexico_City',now())::date;
begin
 j:=public.vat_national_daily_report(d);
 if j->>'complete'<>'false' then raise exception 'Preprojection records not flagged';end if;
 if jsonb_array_length(j->'own_rows')<>1 or jsonb_array_length(j->'own_patients')<>1 or j->'own_rows'->0->>'id'<>'c0000000-0000-0000-0000-000000000011' then raise exception 'Missing report projection: %',j;end if;
 if j->'unit_rows'->0 ? 'patientId' or j->'own_patients'->0 ? 'phone' or j->'own_patients'->0 ? 'clinical_data' then raise exception 'Unnecessary identifiers';end if;
 if public.vat_national_daily_report(d-1)->>'complete'<>'true' then raise exception 'Empty date not complete';end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000001"}',false);
do $$ declare j jsonb;begin
 j:=public.vat_national_daily_report(timezone('America/Mexico_City',now())::date);
 if jsonb_array_length(j->'own_rows')<>0 or jsonb_array_length(j->'unit_rows')<>0 then raise exception 'Application assigned to origin instead of administering unit';end if;
end $$;
reset role;
select 'VAT report projection: synthetic checks passed';
