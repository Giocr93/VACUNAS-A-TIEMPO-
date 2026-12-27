-- Synthetic only; runs after the purpose-specific route suite.
\ir 011-onsite-consent-candidate.sql
do $$ begin
 if has_table_privilege('authenticated','vat_national.onsite_authorizations','select') or has_table_privilege('authenticated','vat_national.onsite_authorizations','insert') or has_function_privilege('anon','public.vat_national_authorize_onsite(uuid,text,date,boolean,boolean,text,text,text,text,jsonb,boolean)','execute') then raise exception 'Evidence exposed';end if;
end $$;
insert into public.patients(id,unit_id,registered_unit_id,deleted,curp,birth_date,first_name,paternal_surname,maternal_surname,local_id,global_patient_key) values('30000000-0000-0000-0000-000000000009','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001',false,'CHLD170101HXXABC00','2017-01-01','Menor','Ficticio','Prueba','child-test','child-test');
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000001"}',false);
set role authenticated;
select public.vat_national_consent_by_identity('TEST200101HXXABC00','2001-01-01',false,'vat-national-draft-1','synthetic-ref-010','titular');
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000002"}',false);
do $$ declare r jsonb; e uuid; f uuid:='a0000000-0000-0000-0000-000000000001'; sig jsonb:='[[[100,100],[300,400],[800,500]]]';
begin
 if (public.vat_national_find('TEST200101HXXABC00','2001-01-01',true)->>'available')::boolean then raise exception 'Persistent consent bypass';end if;
 begin perform public.vat_national_authorize_onsite(f,'TEST200101HXXABC00','2001-01-01',true,true,'vat-onsite-draft-1','titular','Paciente local Prueba Ficticia','pantalla','[]',false);raise exception 'Blank signature accepted';exception when raise_exception then if sqlerrm<>'Firma obligatoria o evidencia incompatible' then raise;end if;end;
 begin perform public.vat_national_authorize_onsite(f,'TEST200101HXXABC00','2001-01-01',true,false,'vat-onsite-draft-1','titular','Paciente local Prueba Ficticia','pantalla',sig,false);raise exception 'Unsigned acknowledgement';exception when raise_exception then if sqlerrm<>'Consentimiento incompleto' then raise;end if;end;
 r:=public.vat_national_authorize_onsite(f,'TEST200101HXXABC00','2001-01-01',true,true,'vat-onsite-draft-1','titular','Paciente local Prueba Ficticia','pantalla',sig,false);
 if r->>'available'<>'true' or r->>'receipt_id'<>f::text then raise exception 'Cross-unit onsite authorization failed: %',r;end if;
 e:=(r->>'encounter_id')::uuid;perform set_config('vat.test.onsite',e::text,false);
 if (public.vat_national_record(e)->'patient'->>'id')<>'30000000-0000-0000-0000-000000000001' then raise exception 'Wrong patient';end if;
 if not exists(select 1 from jsonb_array_elements(public.vat_national_record(e)->'vaccinations') x where x->>'unit_id'='00000000-0000-0000-0000-000000000002') then raise exception 'Lost legitimate cross-unit history';end if;
 if (public.vat_national_authorize_onsite(f,'TEST200101HXXABC00','2001-01-01',true,true,'vat-onsite-draft-1','titular','Paciente local Prueba Ficticia','pantalla',sig,false)->>'encounter_id')<>e::text then raise exception 'Retry created a second consent';end if;
 if (public.vat_national_authorize_onsite(f,'TEST200101HXXABC00','2001-01-01',true,true,'vat-onsite-draft-1','titular','Paciente local Prueba Ficticia','pantalla','[[[100,100],[950,750]]]',false)->>'available')::boolean then raise exception 'Modified evidence reused';end if;
 if (public.vat_national_find('TEST200101HXXABC00','2001-01-01',true)->>'available')::boolean then raise exception 'Onsite consent became global';end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000001"}',false);
do $$ begin
 begin perform public.vat_national_record(current_setting('vat.test.onsite')::uuid);raise exception 'Onsite encounter shared';exception when insufficient_privilege then null;end;
 begin perform public.vat_national_revoke_onsite('a0000000-0000-0000-0000-000000000001');raise exception 'Foreign revocation';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000002"}',false);
select public.vat_national_revoke_onsite('a0000000-0000-0000-0000-000000000001');
do $$ declare r jsonb; f uuid:='a0000000-0000-0000-0000-000000000002';
begin
 begin perform public.vat_national_check(current_setting('vat.test.onsite')::uuid);raise exception 'Revoked onsite still active';exception when insufficient_privilege then null;end;
 r:=public.vat_national_authorize_onsite(f,'CHLD170101HXXABC00','2017-01-01',true,true,'vat-onsite-draft-1','titular','Menor Ficticio Prueba','papel',null,true);
 if r->>'available'<>'false' then raise exception 'Minor signed without legal representation';end if;
 begin perform public.vat_national_authorize_onsite(f,'CHLD170101HXXABC00','2017-01-01',true,true,'vat-onsite-draft-1','representante_legal','Representante Ficticio','papel',null,false);raise exception 'Unverified paper';exception when raise_exception then if sqlerrm<>'Verifica el documento firmado en papel' then raise;end if;end;
 r:=public.vat_national_authorize_onsite(f,'CHLD170101HXXABC00','2017-01-01',true,true,'vat-onsite-draft-1','representante_legal','Representante Ficticio','papel',null,true);
 if r->>'available'<>'true' then raise exception 'Verified paper denied: %',r;end if;
 perform set_config('vat.test.paper',r->>'encounter_id',false);
end $$;
reset role;
do $$ begin
 if (select count(*) from vat_national.onsite_authorizations)<>2 or (select count(*) from vat_national.onsite_authorizations where length(evidence_hash)=64)<>2 or (select count(*) from vat_national.onsite_authorizations where revoked_at is not null)<>1 or (select count(*) from public.patients)<>3 then raise exception 'Evidence or patient duplicate';end if;
 update vat_national.onsite_authorizations set expires_at=clock_timestamp()-interval '1 second' where mode='papel';
end $$;
set role authenticated;
do $$ begin
 begin perform public.vat_national_record(current_setting('vat.test.paper')::uuid);raise exception 'Expired paper encounter';exception when insufficient_privilege then null;end;
end $$;
reset role;
select 'VAT onsite: synthetic checks passed';
