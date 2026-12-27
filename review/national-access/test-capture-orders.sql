-- All values are synthetic; the production candidate remains disabled.
\ir 012-capture-order-candidate.sql
update public.profiles set role='enfermeria' where id='10000000-0000-0000-0000-000000000002';
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000002"}',false);
set role authenticated;
do $$ declare r jsonb;e uuid;
begin
 r:=public.vat_national_authorize_onsite('a0000000-0000-0000-0000-000000000003','TEST200101HXXABC00','2001-01-01',true,true,'vat-onsite-draft-1','titular','Paciente local Prueba Ficticia','pantalla','[[[100,100],[300,400]]]',false);
 e:=(r->>'encounter_id')::uuid;if e is null then raise exception 'No onsite encounter: %',r;end if;
 perform set_config('vat.test.orderenc',e::text,false);
 if public.vat_national_capture_orders(e)->>'enabled'<>'false' then raise exception 'Production gate failed';end if;
 begin perform public.vat_national_commit_order(e,'c0000000-0000-0000-0000-000000000001',true);raise exception 'Disabled commit';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$ begin
 if has_table_privilege('authenticated','vat_national.capture_orders','insert') or has_table_privilege('authenticated','vat_national.capture_orders','select') or has_function_privilege('anon','public.vat_national_commit_order(uuid,uuid,boolean)','execute') then raise exception 'Order privileges exposed';end if;
end $$;
insert into vat_national.capture_policies(id,product_code,vaccine_code,dose_code,route,site,min_age_days,max_age_days,enabled)
 values('80000000-0000-0000-0000-000000000010','SYNTHETIC-ORDER','SYNTHETIC-ORDER','1','synthetic','synthetic',0,100000,true);
insert into public.sync_records(unit_id,entity,record_id,payload,deleted,version) values
 ('00000000-0000-0000-0000-000000000002','inventory','stock-order','{"id":"stock-order","vaccine":"SYNTHETIC-ORDER","productCode":"SYNTHETIC-ORDER","active":true,"dosesPerVial":1,"qty":2,"expiry":"2099-01-01","lot":"SYN-ORDER"}',false,1);
insert into vat_national.capture_orders(id,encounter_id,patient_id,actor,unit_id,session_id,policy_id,inventory_id,inventory_version,clinical_review_ref,procedure_consent_ref,expires_at)
 values('c0000000-0000-0000-0000-000000000001',current_setting('vat.test.orderenc')::uuid,'30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002','80000000-0000-0000-0000-000000000010','stock-order',1,'test-clinical-order','test-procedure-consent',clock_timestamp()+interval '5 minutes');
update vat_national.capture_settings set enabled=true;
set role authenticated;
do $$ begin if public.vat_national_capture_orders(current_setting('vat.test.orderenc')::uuid)->>'enabled'<>'false' then raise exception 'Second gate bypass';end if;end $$;
reset role;
update vat_national.capture_settings set release_approved=true;
set role authenticated;
do $$ declare e uuid:=current_setting('vat.test.orderenc')::uuid; o uuid:='c0000000-0000-0000-0000-000000000001';r jsonb;
begin
 r:=public.vat_national_capture_orders(e);
 if r->>'enabled'<>'true' or jsonb_array_length(r->'orders')<>1 or r->'orders'->0->>'lot'<>'SYN-ORDER' then raise exception 'Order list invalid: %',r;end if;
 begin perform public.vat_national_commit_order(e,o,false);raise exception 'No application confirmation';exception when insufficient_privilege then null;end;
 begin perform public.vat_national_commit_order(e,'c0000000-0000-0000-0000-000000000009',true);raise exception 'Invented order accepted';exception when insufficient_privilege then null;end;
 if public.vat_national_commit_order(e,o,true)<>o or public.vat_national_commit_order(e,o,true)<>o then raise exception 'Commit/retry failed';end if;
 if jsonb_array_length(public.vat_national_capture_orders(e)->'orders')<>0 then raise exception 'Consumed order offered again';end if;
 if not exists(select 1 from jsonb_array_elements(public.vat_national_record(e)->'vaccinations') x where x->>'id'=o::text and x->>'unit_id'='00000000-0000-0000-0000-000000000002') then raise exception 'National history missing';end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000001"}',false);
do $$ begin
 begin perform public.vat_national_commit_order(current_setting('vat.test.orderenc')::uuid,'c0000000-0000-0000-0000-000000000001',true);raise exception 'Cross-unit order replay';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$ begin
 if (select payload->>'qty' from public.sync_records where record_id='stock-order')<>'1' or (select count(*) from public.vaccinations where id='c0000000-0000-0000-0000-000000000001')<>1 or (select count(*) from vat_national.events where action='application_order_committed')<>1 or (select count(*) from public.patients)<>3 then raise exception 'Atomicity or identity regression';end if;
end $$;
update vat_national.capture_settings set enabled=false,release_approved=false;
select 'VAT national capture order: synthetic checks passed';
