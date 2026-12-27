-- Run after test.sql in the same synthetic database only.
\ir 006-vial-candidate.sql
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000001"}',false);
select public.vat_national_consent_by_identity('TEST200101HXXABC00','2001-01-01',true,'vat-national-draft-1','synthetic-ref-003','titular');
update public.profiles set role='enfermeria' where id='10000000-0000-0000-0000-000000000002';
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000002"}',false);
do $$ declare e uuid; policy uuid:='80000000-0000-0000-0000-000000000002'; op uuid:='70000000-0000-0000-0000-000000000003'; u uuid:='00000000-0000-0000-0000-000000000002'; today date:=timezone('America/Mexico_City',now())::date;
begin
 e:=(public.vat_national_find('TEST200101HXXABC00','2001-01-01',true)->>'encounter_id')::uuid;
 if e is null then raise exception 'Missing encounter';end if;
 if has_function_privilege('authenticated','vat_national.apply_vial_candidate(uuid,uuid,text,bigint,uuid,text,bigint)','execute') then raise exception 'Public prototype';end if;
 insert into vat_national.capture_policies(id,product_code,vaccine_code,dose_code,route,site,min_age_days,max_age_days,enabled,doses_per_vial,stock_units,max_open_hours)
 values(policy,'SYNTHETIC-MULTI','SYNTHETIC-MULTI','1','synthetic','synthetic',0,100000,true,5,1,6);
 insert into public.sync_records(unit_id,entity,record_id,payload,deleted,version) values
 (u,'inventory','stock-multi','{"id":"stock-local","vaccine":"SYNTHETIC-MULTI","productCode":"SYNTHETIC-MULTI","active":true,"dosesPerVial":5,"qty":5,"expiry":"2099-01-01","lot":"TEST-M"}',false,1),
 (u,'openVials','vial-valid',jsonb_build_object('status','open','inventoryId','stock-local','vaccine','SYNTHETIC-MULTI','lot','TEST-M','remaining',1,'openedAt',to_char((now()-interval '1 hour') at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),'policyHours',6),false,1),
 (u,'openVials','vial-expired',jsonb_build_object('status','open','inventoryId','stock-local','vaccine','SYNTHETIC-MULTI','lot','TEST-M','remaining',2,'openedAt',to_char((now()-interval '7 hours') at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),'policyHours',24),false,1),
 (u,'openVials','vial-wrong',jsonb_build_object('status','open','inventoryId','wrong-stock','vaccine','SYNTHETIC-MULTI','lot','TEST-M','remaining',2,'openedAt',to_char((now()-interval '1 hour') at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),'policyHours',6),false,1);
 begin perform vat_national.apply_vial_candidate(e,op,'stock-multi',1,policy,'vial-valid',1);raise exception 'Disabled prototype bypass';exception when insufficient_privilege then null;end;
 update vat_national.capture_settings set enabled=true;
 begin perform vat_national.apply_vial_candidate(e,op,'stock-multi',1,policy,null,null);raise exception 'Unexpected success';exception when raise_exception then if sqlerrm<>'Frasco abierto obligatorio' then raise;end if;end;
 begin perform vat_national.apply_vial_candidate(e,op,'stock-multi',1,policy,'vial-expired',1);raise exception 'Unexpected success';exception when raise_exception then if sqlerrm<>'Frasco vencido o sin dosis suficientes' then raise;end if;end;
 begin perform vat_national.apply_vial_candidate(e,op,'stock-multi',1,policy,'vial-wrong',1);raise exception 'Unexpected success';exception when raise_exception then if sqlerrm<>'Frasco no corresponde al lote o no está abierto' then raise;end if;end;
 if (select payload->>'qty' from public.sync_records where record_id='stock-multi')<>'5' then raise exception 'Stock changed on rejection';end if;
 if vat_national.apply_vial_candidate(e,op,'stock-multi',1,policy,'vial-valid',1)<>op then raise exception 'Capture failure';end if;
 if vat_national.apply_vial_candidate(e,op,'stock-multi',1,policy,'vial-valid',1)<>op then raise exception 'Retry failure';end if;
 if (select payload->>'qty' from public.sync_records where record_id='stock-multi')<>'4' or (select payload->>'remaining' from public.sync_records where record_id='vial-valid')<>'0' or (select payload->>'status' from public.sync_records where record_id='vial-valid')<>'empty' then raise exception 'Vial/stock atomic failure';end if;
 if (select count(*) from public.vaccinations where id=op)<>1 or (select count(*) from vat_national.events where action='application_candidate' and metadata->>'application_id'=op::text)<>1 then raise exception 'Missing application/audit';end if;
 update vat_national.capture_settings set enabled=false;
end $$;
select 'VAT national vial: synthetic checks passed';
