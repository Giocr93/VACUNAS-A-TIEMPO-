-- PRIVATE transaction prototype; no real policies seeded and no public RPC.
-- Do not enable before legacy sync cut, clinical/stock validation and full reconciliation.
begin;
create table vat_national.capture_settings(singleton boolean primary key check(singleton),enabled boolean not null default false);
insert into vat_national.capture_settings values(true,false);
create table vat_national.capture_policies(
 id uuid primary key, product_code text not null, vaccine_code text not null, dose_code text not null,
 route text not null, site text not null, min_age_days integer not null check(min_age_days>=0),
 max_age_days integer not null check(max_age_days>=min_age_days), enabled boolean not null default false
);
create table vat_national.capture_operations(
 id uuid primary key, patient_id uuid not null, actor uuid not null, unit_id uuid not null,
 encounter_id uuid not null, inventory_id text not null, inventory_version bigint not null, policy_id uuid not null
);
alter table vat_national.capture_settings enable row level security;
alter table vat_national.capture_policies enable row level security;
alter table vat_national.capture_operations enable row level security;
revoke all on vat_national.capture_settings,vat_national.capture_policies,vat_national.capture_operations from public,anon,authenticated;
create function vat_national.apply_candidate(p_encounter uuid,p_operation uuid,p_inventory_id text,p_inventory_version bigint,p_policy_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare pid uuid:=vat_national.require_encounter(p_encounter); u uuid:=vat_national.clinician();
 rule vat_national.capture_policies%rowtype; old_op vat_national.capture_operations%rowtype;
 stock public.sync_records%rowtype; today date:=timezone('America/Mexico_City',now())::date;
 b date; expiry date; qty numeric; lot text; payload jsonb;
begin
 if not exists(select 1 from vat_national.capture_settings where singleton and enabled)
 or not exists(select 1 from public.profiles where id=auth.uid() and role in ('enfermeria','responsable') and active) then
 raise exception 'Captura candidata no habilitada' using errcode='42501';end if;
 if p_operation is null or p_inventory_id is null or p_inventory_version is null or p_policy_id is null then raise exception 'Solicitud incompleta';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_operation::text,1));
 perform pg_advisory_xact_lock(hashtextextended(pid::text,2));
 select * into old_op from vat_national.capture_operations where id=p_operation;
 if found then
  if (old_op.patient_id,old_op.actor,old_op.unit_id,old_op.encounter_id,old_op.inventory_id,old_op.inventory_version,old_op.policy_id)
  is distinct from (pid,auth.uid(),u,p_encounter,p_inventory_id,p_inventory_version,p_policy_id) then raise exception 'Operación ya utilizada';end if;
  return p_operation;
 end if;
 select * into rule from vat_national.capture_policies where id=p_policy_id and enabled for share;
 if not found then raise exception 'Regla no aprobada';end if;
 select birth_date into b from public.patients where id=pid;
 if b is null or today-b not between rule.min_age_days and rule.max_age_days then raise exception 'Edad fuera de regla';end if;
 select * into stock from public.sync_records where unit_id=u and entity='inventory' and record_id=p_inventory_id and not coalesce(deleted,false) for update;
 if not found or stock.version is distinct from p_inventory_version then raise exception 'Inventario no disponible o desactualizado';end if;
 if stock.payload->>'active' is distinct from 'true' or stock.payload->>'productCode' is distinct from rule.product_code or stock.payload->>'dosesPerVial' is distinct from '1' then raise exception 'Presentación no habilitada';end if;
 if coalesce(stock.payload->>'expiry','') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(stock.payload->>'qty','') !~ '^[0-9]{1,9}$' then raise exception 'Inventario inválido';end if;
 expiry:=(stock.payload->>'expiry')::date;qty:=(stock.payload->>'qty')::numeric;lot:=nullif(btrim(stock.payload->>'lot'),'');
 if expiry<today or qty<1 or lot is null then raise exception 'Lote vencido, sin existencia o incompleto';end if;
 -- This is a limited duplicate guard, not a clinical schedule evaluation.
 if exists(select 1 from public.vaccinations where patient_id=pid and vaccine_code=rule.vaccine_code and dose_code=rule.dose_code and application_date=today and not coalesce(deleted,false)) then raise exception 'Aplicación ya registrada hoy';end if;
 insert into public.vaccinations(id,unit_id,patient_id,vaccine_code,dose_code,application_date,lot_number,route,site,vaccinator_id,source,deleted,version,created_at,updated_at)
 values(p_operation,u,pid,rule.vaccine_code,rule.dose_code,today,lot,rule.route,rule.site,auth.uid(),'national_candidate',false,1,now(),now());
 payload:=jsonb_build_object('id',p_operation,'_syncId',p_operation,'_version',1,'canonicalPatientId',pid,'patientCanonicalId',pid,'vaccine',rule.vaccine_code,'dose',rule.dose_code,'date',today,'lot',lot,'route',rule.route,'site',rule.site,'productCode',rule.product_code,'expiry',expiry,'appliedHere',true,'inventoryDiscounted',true,'source','national_candidate');
 insert into public.sync_records(unit_id,entity,record_id,payload,deleted,version,updated_at,updated_by) values(u,'vaccinations',p_operation::text,payload,false,1,now(),auth.uid());
 update public.sync_records set payload=jsonb_set(jsonb_set(stock.payload,'{qty}',to_jsonb(qty-1)),'{_version}',to_jsonb(stock.version+1)),version=stock.version+1,updated_at=now(),updated_by=auth.uid()
 where unit_id=u and entity='inventory' and record_id=p_inventory_id;
 insert into vat_national.capture_operations values(p_operation,pid,auth.uid(),u,p_encounter,p_inventory_id,p_inventory_version,p_policy_id);
 insert into vat_national.events(patient_id,actor,unit_id,action,metadata) values(pid,auth.uid(),u,'application_candidate',jsonb_build_object('application_id',p_operation,'policy_id',p_policy_id));
 return p_operation;
end $$;
revoke all on function vat_national.apply_candidate(uuid,uuid,text,bigint,uuid) from public,anon,authenticated;
commit;
