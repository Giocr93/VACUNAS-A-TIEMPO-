-- Candidate only: no clinical policies are approved or seeded by this migration.
begin;
alter table vat_national.capture_policies add column clinical_reviewed boolean not null default false,
 add column schedule_review_ref text,
 add column vaccine_aliases text[] not null default '{}',
 add column required_prior_dose text,
 add column min_interval_days integer not null default 0 check(min_interval_days>=0),
 add column min_age_months integer check(min_age_months>=0),add column max_age_months_exclusive integer check(max_age_months_exclusive>0),
 add column max_age_months_inclusive integer check(max_age_months_inclusive>=0),add column max_age_extra_days integer check(max_age_extra_days>=0);
alter table vat_national.capture_orders add column clinical_snapshot text;
create function vat_national.clinical_key(t text) returns text language sql immutable set search_path='' as $$
 select regexp_replace(lower(translate(coalesce(t,''),'ÁÉÍÓÚÜÑáéíóúüñ','AEIOUUNaeiouun')),'[^a-z0-9]+','','g')
$$;
revoke all on function vat_national.clinical_key(text) from public,anon,authenticated;
create function vat_national.clinical_dose_key(t text) returns text language sql immutable set search_path='' as $$
 select case vat_national.clinical_key(t) when 'primera' then '1' when 'dosis1' then '1' when '1ra' then '1' when 'segunda' then '2' when 'dosis2' then '2' when '2da' then '2' when 'tercera' then '3' when 'dosis3' then '3' when '3ra' then '3' when 'cuarta' then '4' when 'refuerzo' then '4' when 'dosis4' then '4' when 'r' then '4' when 'unica' then 'u' when 'dosisunica' then 'u' else vat_national.clinical_key(t) end
$$;
revoke all on function vat_national.clinical_dose_key(text) from public,anon,authenticated;
-- The same server-side validation runs at issuance and at commit; no client-reported gate result.
create function vat_national.check_order_inputs(p_encounter uuid,p_policy uuid,p_inventory text,p_version bigint,p_vial text,p_vial_version bigint)
returns text language plpgsql security definer set search_path='' as $$
declare pid uuid:=vat_national.require_encounter(p_encounter);u uuid:=vat_national.clinician();
 r vat_national.capture_policies%rowtype;s public.sync_records%rowtype;v public.sync_records%rowtype;
 h jsonb;app jsonb;today date:=timezone('America/Mexico_City',now())::date;b date;d date;prev date;opened timestamptz;deadline timestamptz;aliases text[];
begin
 if not vat_national.capture_ready() then raise exception 'Captura no autorizada' using errcode='42501';end if;
 select * into r from vat_national.capture_policies where id=p_policy and enabled and clinical_reviewed and length(schedule_review_ref)>=12 for share;
 if not found then raise exception 'Regla clínica no aprobada';end if;
 select array_agg(distinct vat_national.clinical_key(a)) into aliases from unnest(array_append(r.vaccine_aliases,r.vaccine_code)) a where vat_national.clinical_key(a)<>'';
 select birth_date into b from public.patients where id=pid;
 if b is null or today-b not between r.min_age_days and r.max_age_days or (r.min_age_months is not null and today<(b+make_interval(months=>r.min_age_months))::date) or (r.max_age_months_exclusive is not null and today>=(b+make_interval(months=>r.max_age_months_exclusive))::date) or (r.max_age_months_inclusive is not null and today>(b+make_interval(months=>r.max_age_months_inclusive,days=>coalesce(r.max_age_extra_days,0)))::date) then raise exception 'Edad fuera de regla';end if;
 select * into s from public.sync_records where unit_id=u and entity='inventory' and record_id=p_inventory and version=p_version and not coalesce(deleted,false) for update;
 if not found or s.payload->>'active' is distinct from 'true' or s.payload->>'productCode' is distinct from r.product_code or s.payload->>'dosesPerVial' is distinct from r.doses_per_vial::text or not coalesce(vat_national.clinical_key(s.payload->>'vaccine')=any(aliases),false) then raise exception 'Lote no corresponde a regla o desactualizado';end if;
 if coalesce(s.payload->>'qty','') !~ '^[0-9]{1,9}$' or coalesce(s.payload->>'expiry','') !~ '^\d{4}-\d{2}-\d{2}$' or nullif(btrim(s.payload->>'lot'),'') is null then raise exception 'Inventario inválido';end if;
 if (s.payload->>'qty')::numeric<r.stock_units or (s.payload->>'expiry')::date<today then raise exception 'Lote vencido o sin saldo';end if;
 if r.doses_per_vial>1 then
  select * into v from public.sync_records where unit_id=u and entity='openVials' and record_id=p_vial and version=p_vial_version and not coalesce(deleted,false) for update;
  if not found or v.payload->>'status' is distinct from 'open' or nullif(s.payload->>'id','') is null or v.payload->>'inventoryId' is distinct from s.payload->>'id' or v.payload->>'lot' is distinct from s.payload->>'lot' or v.payload->>'vaccine' is distinct from s.payload->>'vaccine' then raise exception 'Frasco no corresponde';end if;
  if coalesce(v.payload->>'remaining','') !~ '^[0-9]{1,9}$' or coalesce(v.payload->>'openedAt','') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$' or coalesce(v.payload->>'policyHours','') !~ '^[0-9]{1,6}(\.[0-9]{1,3})?$' then raise exception 'Frasco inválido';end if;
  opened:=(v.payload->>'openedAt')::timestamptz;deadline:=least(opened+make_interval(secs=>(r.max_open_hours*3600)::double precision),opened+make_interval(secs=>((v.payload->>'policyHours')::numeric*3600)::double precision));
  if nullif(v.payload->>'manualUseBy','') is not null then deadline:=least(deadline,(v.payload->>'manualUseBy')::timestamptz);end if;
  if opened>clock_timestamp() or deadline<=clock_timestamp() or (v.payload->>'remaining')::numeric not between r.stock_units and r.doses_per_vial then raise exception 'Frasco vencido o insuficiente';end if;
 elsif p_vial is not null or p_vial_version is not null then raise exception 'Frasco no corresponde';end if;
 h:=public.vat_national_record(p_encounter);
 for app in select value from jsonb_array_elements((h->'vaccinations')||(h->'sync_vaccinations')) loop
  if vat_national.clinical_key(app->>'vaccine_code')=any(aliases) then
   if coalesce(app->>'application_date','') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Antecedente del biológico requiere conciliación';end if;
   d:=(app->>'application_date')::date;
   if d<b or d>today or nullif(app->>'dose_code','') is null then raise exception 'Antecedente del biológico requiere conciliación';end if;
   if d=today then raise exception 'Biológico ya registrado hoy';end if;
   if vat_national.clinical_dose_key(app->>'dose_code')=vat_national.clinical_dose_key(r.dose_code) then raise exception 'Dosis ya documentada; requiere otra regla clínica';end if;
   if r.required_prior_dose is not null and vat_national.clinical_dose_key(app->>'dose_code')=vat_national.clinical_dose_key(r.required_prior_dose) then prev:=greatest(prev,d);end if;
  end if;
 end loop;
 if r.required_prior_dose is not null and (prev is null or today-prev<r.min_interval_days) then raise exception 'Antecedente o intervalo mínimo no comprobado';end if;
 -- Stable digest across both sources, including any changed records and rule revisions.
 return encode(sha256(convert_to(jsonb_build_object('patient',h->'patient','rule',to_jsonb(r),'rows',(select coalesce(jsonb_agg(x order by x::text),'[]'::jsonb) from jsonb_array_elements((h->'vaccinations')||(h->'sync_vaccinations')) x),'day',today)::text,'UTF8')),'hex');
end $$;
revoke all on function vat_national.check_order_inputs(uuid,uuid,text,bigint,text,bigint) from public,anon,authenticated;
-- Narrow list of current unit inventory, not snapshots or patient data.
create function public.vat_national_clinical_options(p_encounter uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare pid uuid:=vat_national.require_encounter(p_encounter);u uuid:=vat_national.clinician();out_data jsonb;
begin
 if not vat_national.capture_ready() then return jsonb_build_object('enabled',false,'options','[]'::jsonb);end if;
 select coalesce(jsonb_agg(jsonb_build_object('policy_id',r.id,'vaccine',r.vaccine_code,'dose',r.dose_code,'route',r.route,'site',r.site,'stock_units',r.stock_units,'inventory_id',s.record_id,'inventory_version',s.version,'lot',jsonb_build_object('id',s.payload->>'id','vaccine',s.payload->>'vaccine','lot',s.payload->>'lot','productCode',s.payload->>'productCode','presentation',s.payload->>'presentation','qty',s.payload->>'qty','expiry',s.payload->>'expiry','active',true,'dosesPerVial',s.payload->>'dosesPerVial','doseUnitMl',s.payload->>'doseUnitMl'),'vials',coalesce((select jsonb_agg(jsonb_build_object('id',v.record_id,'version',v.version,'inventoryId',v.payload->>'inventoryId','lot',v.payload->>'lot','vaccine',v.payload->>'vaccine','status',v.payload->>'status','remaining',v.payload->>'remaining','openedAt',v.payload->>'openedAt','policyHours',v.payload->>'policyHours','manualUseBy',v.payload->>'manualUseBy')) from public.sync_records v where v.unit_id=u and v.entity='openVials' and not coalesce(v.deleted,false) and v.payload->>'inventoryId'=s.payload->>'id' and v.payload->>'status'='open'),'[]'::jsonb)) order by r.vaccine_code,r.dose_code,s.record_id),'[]'::jsonb) into out_data
 from vat_national.capture_policies r join public.sync_records s on s.unit_id=u and s.entity='inventory' and not coalesce(s.deleted,false) and s.payload->>'active'='true' and s.payload->>'productCode'=r.product_code and s.payload->>'dosesPerVial'=r.doses_per_vial::text
 join public.patients p on p.id=pid
 where r.enabled and r.clinical_reviewed and length(r.schedule_review_ref)>=12 and timezone('America/Mexico_City',now())::date-p.birth_date between r.min_age_days and r.max_age_days;
 return jsonb_build_object('enabled',true,'options',out_data);
end $$;
create function public.vat_national_issue_order(p_encounter uuid,p_request uuid,p_policy uuid,p_inventory text,p_version bigint,p_vial text,p_vial_version bigint,p_review text,p_consent text,p_confirmed boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare pid uuid:=vat_national.require_encounter(p_encounter);u uuid:=vat_national.clinician();digest text;old vat_national.capture_orders%rowtype;
begin
 if not vat_national.capture_ready() or p_confirmed is distinct from true or p_request is null or p_review=p_consent or not coalesce(p_review ~ '^[A-Za-z0-9_-]{12,160}$',false) or not coalesce(p_consent ~ '^[A-Za-z0-9_-]{12,160}$',false) then raise exception 'Revisión y consentimiento del procedimiento requeridos' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,21));
 select * into old from vat_national.capture_orders where id=p_request;
 if found then
  if (old.encounter_id,old.patient_id,old.actor,old.unit_id,old.session_id,old.policy_id,old.inventory_id,old.inventory_version,old.vial_id,old.vial_version,old.clinical_review_ref,old.procedure_consent_ref) is not distinct from (p_encounter,pid,auth.uid(),u,auth.jwt()->>'session_id',p_policy,p_inventory,p_version,p_vial,p_vial_version,p_review,p_consent) and old.expires_at>clock_timestamp() then return old.id;end if;
  raise exception 'Folio no disponible' using errcode='42501';
 end if;
 digest:=vat_national.check_order_inputs(p_encounter,p_policy,p_inventory,p_version,p_vial,p_vial_version);
 insert into vat_national.capture_orders(id,encounter_id,patient_id,actor,unit_id,session_id,policy_id,inventory_id,inventory_version,vial_id,vial_version,clinical_review_ref,procedure_consent_ref,expires_at,clinical_snapshot)
 values(p_request,p_encounter,pid,auth.uid(),u,auth.jwt()->>'session_id',p_policy,p_inventory,p_version,p_vial,p_vial_version,p_review,p_consent,clock_timestamp()+interval '5 minutes',digest);
 insert into vat_national.events(patient_id,actor,unit_id,action,metadata) values(pid,auth.uid(),u,'clinical_order_issued',jsonb_build_object('order_id',p_request,'policy_id',p_policy));
 return p_request;
end $$;
-- Prevent a stale order (including pre-013 orders) from committing after clinical history changes.
create or replace function public.vat_national_commit_order(p_encounter uuid,p_order uuid,p_applied boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare pid uuid:=vat_national.require_encounter(p_encounter);u uuid:=vat_national.clinician();o vat_national.capture_orders%rowtype;saved uuid;
begin
 if not vat_national.capture_ready() or p_applied is distinct from true then raise exception 'Captura no autorizada' using errcode='42501';end if;
 select * into o from vat_national.capture_orders where id=p_order and encounter_id=p_encounter and patient_id=pid and actor=auth.uid() and unit_id=u and session_id=auth.jwt()->>'session_id' for update;
 if not found then raise exception 'Orden no disponible' using errcode='42501';end if;
 if o.consumed_at is not null then
  if exists(select 1 from vat_national.capture_operations where id=o.id and patient_id=pid and actor=auth.uid() and unit_id=u and encounter_id=p_encounter) then return o.id;end if;
  raise exception 'Orden inconsistente';
 end if;
 if o.expires_at<=clock_timestamp() or o.clinical_snapshot is null then raise exception 'Orden vencida o sin validación' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(pid::text,2));
 if o.clinical_snapshot is distinct from vat_national.check_order_inputs(p_encounter,o.policy_id,o.inventory_id,o.inventory_version,o.vial_id,o.vial_version) then raise exception 'Cambió la evaluación clínica; requiere nueva revisión';end if;
 saved:=vat_national.apply_vial_candidate(p_encounter,o.id,o.inventory_id,o.inventory_version,o.policy_id,o.vial_id,o.vial_version);
 update vat_national.capture_orders set consumed_at=clock_timestamp() where id=o.id;
 insert into vat_national.events(patient_id,actor,unit_id,action,metadata) values(pid,auth.uid(),u,'application_order_committed',jsonb_build_object('application_id',saved,'order_id',o.id));
 return saved;
end $$;
revoke all on function public.vat_national_clinical_options(uuid),public.vat_national_issue_order(uuid,uuid,uuid,text,bigint,text,bigint,text,text,boolean),public.vat_national_commit_order(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.vat_national_clinical_options(uuid),public.vat_national_issue_order(uuid,uuid,uuid,text,bigint,text,bigint,text,text,boolean),public.vat_national_commit_order(uuid,uuid,boolean) to authenticated;
commit;
