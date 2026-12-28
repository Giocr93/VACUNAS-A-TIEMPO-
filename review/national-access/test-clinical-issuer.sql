-- Synthetic only; no real rule is seeded or enabled.
\ir 013-clinical-order-issuer-candidate.sql
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000002"}',false);
insert into vat_national.capture_policies(id,product_code,vaccine_code,dose_code,route,site,min_age_days,max_age_days,enabled,vaccine_aliases,required_prior_dose,min_interval_days)
 values('80000000-0000-0000-0000-000000000011','SYN-ISSUER','SYN-ISSUER','Second','synthetic','synthetic',0,100000,true,array['SYN alias'],'First',28);
insert into public.sync_records(unit_id,entity,record_id,payload,deleted,version) values
 ('00000000-0000-0000-0000-000000000002','inventory','stock-issuer','{"id":"stock-issuer","vaccine":"SYN-ISSUER","productCode":"SYN-ISSUER","active":true,"dosesPerVial":1,"qty":2,"expiry":"2099-01-01","lot":"SYN-I"}',false,1);
set role authenticated;
do $$ begin
 if public.vat_national_clinical_options(current_setting('vat.test.orderenc')::uuid)->>'enabled'<>'false' then raise exception 'Gate bypass';end if;
end $$;
reset role;
update vat_national.capture_settings set enabled=true,release_approved=true;
set role authenticated;
do $$ declare e uuid:=current_setting('vat.test.orderenc')::uuid;
begin
 if jsonb_array_length(public.vat_national_clinical_options(e)->'options')<>0 then raise exception 'Unreviewed rules visible';end if;
 begin perform public.vat_national_issue_order(e,'c0000000-0000-0000-0000-000000000010','80000000-0000-0000-0000-000000000011','stock-issuer',1,null,null,'test-review-001','test-consent-001',true);raise exception 'Unexpected success';exception when raise_exception then if sqlerrm<>'Regla clínica no aprobada' then raise;end if;end;
end $$;
reset role;
update vat_national.capture_policies set clinical_reviewed=true,schedule_review_ref='synthetic-review-ref' where id='80000000-0000-0000-0000-000000000011';
set role authenticated;
do $$ declare e uuid:=current_setting('vat.test.orderenc')::uuid;
begin
 if jsonb_array_length(public.vat_national_clinical_options(e)->'options')<>1 then raise exception 'Approved option missing';end if;
 begin perform public.vat_national_issue_order(e,'c0000000-0000-0000-0000-000000000010','80000000-0000-0000-0000-000000000011','stock-issuer',1,null,null,'test-review-001','test-consent-001',true);raise exception 'Unexpected success';exception when raise_exception then if sqlerrm<>'Antecedente o intervalo mínimo no comprobado' then raise;end if;end;
end $$;
reset role;
insert into public.vaccinations(id,patient_id,unit_id,vaccine_code,dose_code,application_date,lot_number,source,deleted) values('40000000-0000-0000-0000-000000000021','30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','SYN alias','First',current_date-40,'SYN-P','test',false);
set role authenticated;
do $$ declare e uuid:=current_setting('vat.test.orderenc')::uuid;o uuid:='c0000000-0000-0000-0000-000000000010';p uuid:='80000000-0000-0000-0000-000000000011';
begin
 begin perform public.vat_national_issue_order(e,o,p,'stock-issuer',1,null,null,'test-review-001','test-consent-001',false);raise exception 'Missing confirmation accepted';exception when insufficient_privilege then null;end;
 if public.vat_national_issue_order(e,o,p,'stock-issuer',1,null,null,'test-review-001','test-consent-001',true)<>o or public.vat_national_issue_order(e,o,p,'stock-issuer',1,null,null,'test-review-001','test-consent-001',true)<>o then raise exception 'Issuer retry failed';end if;
end $$;
reset role;
update public.vaccinations set lot_number='SYN-CHANGED' where id='40000000-0000-0000-0000-000000000021';
set role authenticated;
do $$ declare e uuid:=current_setting('vat.test.orderenc')::uuid;
begin
 begin perform public.vat_national_commit_order(e,'c0000000-0000-0000-0000-000000000010',true);raise exception 'Unexpected success';exception when raise_exception then if sqlerrm<>'Cambió la evaluación clínica; requiere nueva revisión' then raise;end if;end;
 if public.vat_national_issue_order(e,'c0000000-0000-0000-0000-000000000011','80000000-0000-0000-0000-000000000011','stock-issuer',1,null,null,'test-review-002','test-consent-002',true)<>'c0000000-0000-0000-0000-000000000011' then raise exception 'New order failed';end if;
 if public.vat_national_commit_order(e,'c0000000-0000-0000-0000-000000000011',true)<>'c0000000-0000-0000-0000-000000000011' or public.vat_national_commit_order(e,'c0000000-0000-0000-0000-000000000011',true)<>'c0000000-0000-0000-0000-000000000011' then raise exception 'Commit retry failed';end if;
 begin perform public.vat_national_issue_order(e,'c0000000-0000-0000-0000-000000000012','80000000-0000-0000-0000-000000000011','stock-issuer',2,null,null,'test-review-003','test-consent-003',true);raise exception 'Unexpected success';exception when raise_exception then if sqlerrm<>'Biológico ya registrado hoy' then raise;end if;end;
end $$;
reset role;
do $$ begin
 if (select payload->>'qty' from public.sync_records where record_id='stock-issuer')<>'1' or (select count(*) from public.vaccinations where id='c0000000-0000-0000-0000-000000000011')<>1 or has_table_privilege('authenticated','vat_national.capture_policies','update') then raise exception 'Inventory, order or privilege regression';end if;
end $$;
update vat_national.capture_settings set enabled=false,release_approved=false;
select 'VAT clinical issuer: synthetic checks passed';
