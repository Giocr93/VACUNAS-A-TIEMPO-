-- Private disabled prototype, synthetic fixtures only.
begin;
alter table vat_national.capture_policies add column doses_per_vial integer not null default 1 check(doses_per_vial>0),
 add column stock_units integer not null default 1 check(stock_units>0),
 add column max_open_hours numeric check(max_open_hours>0),
 add check(stock_units<=doses_per_vial),add check(doses_per_vial=1 or max_open_hours is not null);
alter table vat_national.capture_operations add column vial_id text,add column vial_version bigint;
create function vat_national.apply_vial_candidate(p_encounter uuid,p_operation uuid,p_inventory_id text,p_inventory_version bigint,p_policy_id uuid,p_vial_id text,p_vial_version bigint)
returns uuid language plpgsql security definer set search_path='' as $$
declare pid uuid:=vat_national.require_encounter(p_encounter); u uuid:=vat_national.clinician();
 rule vat_national.capture_policies%rowtype; old_op vat_national.capture_operations%rowtype;
 stock public.sync_records%rowtype; vial public.sync_records%rowtype; opened timestamptz; deadline timestamptz; remaining numeric; today date:=timezone('America/Mexico_City',now())::date;
 b date; expiry date; qty numeric; lot text; write_payload jsonb;
begin
 if not exists(select 1 from vat_national.capture_settings where singleton and enabled)
 or not exists(select 1 from public.profiles where id=auth.uid() and role in ('enfermeria','responsable') and active) then
 raise exception 'Captura candidata no habilitada' using errcode='42501';end if;
 if p_operation is null or p_inventory_id is null or p_inventory_version is null or p_policy_id is null then raise exception 'Solicitud incompleta';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_operation::text,1));
 perform pg_advisory_xact_lock(hashtextextended(pid::text,2));
 select * into old_op from vat_national.capture_operations where id=p_operation;
 if found then
  if (old_op.patient_id,old_op.actor,old_op.unit_id,old_op.encounter_id,old_op.inventory_id,old_op.inventory_version,old_op.policy_id,old_op.vial_id,old_op.vial_version)
  is distinct from (pid,auth.uid(),u,p_encounter,p_inventory_id,p_inventory_version,p_policy_id,p_vial_id,p_vial_version) then raise exception 'Operación ya utilizada';end if;
  return p_operation;
 end if;
 select * into rule from vat_national.capture_policies where id=p_policy_id and enabled for share;
 if not found then raise exception 'Regla no aprobada';end if;
 select birth_date into b from public.patients where id=pid;
 if b is null or today-b not between rule.min_age_days and rule.max_age_days then raise exception 'Edad fuera de regla';end if;
 select * into stock from public.sync_records where unit_id=u and entity='inventory' and record_id=p_inventory_id and not coalesce(deleted,false) for update;
 if not found or stock.version is distinct from p_inventory_version then raise exception 'Inventario no disponible o desactualizado';end if;
 if stock.payload->>'active' is distinct from 'true' or stock.payload->>'productCode' is distinct from rule.product_code or stock.payload->>'dosesPerVial' is distinct from rule.doses_per_vial::text then raise exception 'Presentación no habilitada';end if;
 if coalesce(stock.payload->>'expiry','') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(stock.payload->>'qty','') !~ '^[0-9]{1,9}$' then raise exception 'Inventario inválido';end if;
 expiry:=(stock.payload->>'expiry')::date;qty:=(stock.payload->>'qty')::numeric;lot:=nullif(btrim(stock.payload->>'lot'),'');
 if expiry<today or qty<rule.stock_units or lot is null then raise exception 'Lote vencido, sin existencia o incompleto';end if;
 if rule.doses_per_vial>1 then
  if p_vial_id is null or p_vial_version is null or rule.max_open_hours is null then raise exception 'Frasco abierto obligatorio';end if;
  select * into vial from public.sync_records where unit_id=u and entity='openVials' and record_id=p_vial_id and not coalesce(deleted,false) for update;
  if not found or vial.version is distinct from p_vial_version then raise exception 'Frasco no disponible o desactualizado';end if;
  if vial.payload->>'status' is distinct from 'open' or nullif(stock.payload->>'id','') is null or vial.payload->>'inventoryId' is distinct from stock.payload->>'id' or vial.payload->>'lot' is distinct from lot or vial.payload->>'vaccine' is distinct from stock.payload->>'vaccine' then raise exception 'Frasco no corresponde al lote o no está abierto';end if;
  if coalesce(vial.payload->>'remaining','') !~ '^[0-9]{1,9}$' or coalesce(vial.payload->>'openedAt','') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$' or coalesce(vial.payload->>'policyHours','') !~ '^[0-9]{1,6}(\.[0-9]{1,3})?$' then raise exception 'Datos de frasco incompletos';end if;
  remaining:=(vial.payload->>'remaining')::numeric;opened:=(vial.payload->>'openedAt')::timestamptz;
  deadline:=least(opened+make_interval(secs=>(rule.max_open_hours*3600)::double precision),opened+make_interval(secs=>((vial.payload->>'policyHours')::numeric*3600)::double precision));
  if nullif(vial.payload->>'manualUseBy','') is not null then
   if vial.payload->>'manualUseBy' !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$' then raise exception 'Vigencia manual inválida';end if;
   deadline:=least(deadline,(vial.payload->>'manualUseBy')::timestamptz);
  end if;
  if opened>now() or deadline<=now() or remaining<rule.stock_units or remaining>rule.doses_per_vial then raise exception 'Frasco vencido o sin dosis suficientes';end if;
 elsif p_vial_id is not null or p_vial_version is not null then raise exception 'Presentación sin frasco compartido';
 end if;
 -- Both sources, exact documentary labels only: no clinical equivalence claim.
 if exists(select 1 from jsonb_array_elements(public.vat_national_record(p_encounter)->'sync_vaccinations') x where x->>'vaccine_code'=rule.vaccine_code and x->>'dose_code'=rule.dose_code and x->>'application_date'=today::text) then raise exception 'Aplicación sincronizada ya registrada hoy';end if;
 -- This is a limited duplicate guard, not a clinical schedule evaluation.
 if exists(select 1 from public.vaccinations where patient_id=pid and vaccine_code=rule.vaccine_code and dose_code=rule.dose_code and application_date=today and not coalesce(deleted,false)) then raise exception 'Aplicación ya registrada hoy';end if;
 insert into public.vaccinations(id,unit_id,patient_id,vaccine_code,dose_code,application_date,lot_number,route,site,vaccinator_id,source,deleted,version,created_at,updated_at)
 values(p_operation,u,pid,rule.vaccine_code,rule.dose_code,today,lot,rule.route,rule.site,auth.uid(),'national_candidate',false,1,now(),now());
 write_payload:=jsonb_build_object('id',p_operation,'_syncId',p_operation,'_version',1,'canonicalPatientId',pid,'patientCanonicalId',pid,'vaccine',rule.vaccine_code,'dose',rule.dose_code,'date',today,'lot',lot,'route',rule.route,'site',rule.site,'productCode',rule.product_code,'expiry',expiry,'appliedHere',true,'inventoryDiscounted',true,'source','national_candidate','vialId',p_vial_id,'inventoryUnitsConsumed',rule.stock_units);
 insert into public.sync_records(unit_id,entity,record_id,payload,deleted,version,updated_at,updated_by) values(u,'vaccinations',p_operation::text,write_payload,false,1,now(),auth.uid());
 update public.sync_records set payload=jsonb_set(jsonb_set(stock.payload,'{qty}',to_jsonb(qty-rule.stock_units)),'{_version}',to_jsonb(stock.version+1)),version=stock.version+1,updated_at=now(),updated_by=auth.uid()
 where unit_id=u and entity='inventory' and record_id=p_inventory_id;
 if rule.doses_per_vial>1 then
  write_payload:=jsonb_set(jsonb_set(vial.payload,'{remaining}',to_jsonb(remaining-rule.stock_units)),'{_version}',to_jsonb(vial.version+1));
  if remaining=rule.stock_units then write_payload:=write_payload||jsonb_build_object('status','empty','closedAt',now());end if;
  update public.sync_records set payload=write_payload,version=vial.version+1,updated_at=now(),updated_by=auth.uid() where unit_id=u and entity='openVials' and record_id=p_vial_id;
 end if;
 insert into vat_national.capture_operations(id,patient_id,actor,unit_id,encounter_id,inventory_id,inventory_version,policy_id,vial_id,vial_version)
 values(p_operation,pid,auth.uid(),u,p_encounter,p_inventory_id,p_inventory_version,p_policy_id,p_vial_id,p_vial_version);
 insert into vat_national.events(patient_id,actor,unit_id,action,metadata) values(pid,auth.uid(),u,'application_candidate',jsonb_build_object('application_id',p_operation,'policy_id',p_policy_id,'vial_id',p_vial_id));
 return p_operation;
end $$;
drop function vat_national.apply_candidate(uuid,uuid,text,bigint,uuid);
revoke all on function vat_national.apply_vial_candidate(uuid,uuid,text,bigint,uuid,text,bigint) from public,anon,authenticated;
commit;
