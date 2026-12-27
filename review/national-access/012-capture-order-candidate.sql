-- CANDIDATE: transactional capture behind independent clinical-order and deployment gates.
begin;
alter table vat_national.capture_settings add column release_approved boolean not null default false;
-- Orders can only be issued by a future validated clinical-order service, never by browser RPC.
-- Each order binds the exact single application, inventory version and (if relevant) vial version.
create table vat_national.capture_orders(
 id uuid primary key, encounter_id uuid not null, patient_id uuid not null references public.patients(id),
 actor uuid not null, unit_id uuid not null, session_id text not null,
 policy_id uuid not null references vat_national.capture_policies(id),
 inventory_id text not null, inventory_version bigint not null,
 vial_id text, vial_version bigint,
 clinical_review_ref text not null check(length(clinical_review_ref) between 12 and 160),
 procedure_consent_ref text not null check(length(procedure_consent_ref) between 12 and 160),
 issued_at timestamptz not null default clock_timestamp(), expires_at timestamptz not null,
 consumed_at timestamptz, check(expires_at>issued_at),
 check((vial_id is null)=(vial_version is null))
);
alter table vat_national.capture_orders enable row level security;
revoke all on vat_national.capture_orders from public,anon,authenticated;
create index on vat_national.capture_orders(encounter_id,expires_at);
create function vat_national.capture_ready() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from vat_national.capture_settings where singleton and enabled and release_approved)
 and exists(select 1 from public.profiles where id=auth.uid() and active and role in ('enfermeria','responsable'))
$$;
revoke all on function vat_national.capture_ready() from public,anon,authenticated;
create function public.vat_national_capture_orders(p_encounter uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare pid uuid:=vat_national.require_encounter(p_encounter); u uuid:=vat_national.clinician(); data jsonb;
begin
 if not vat_national.capture_ready() then return jsonb_build_object('enabled',false,'orders','[]'::jsonb);end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'vaccine',r.vaccine_code,'dose',r.dose_code,'route',r.route,'site',r.site,'product',r.product_code,'lot',s.payload->>'lot','stock_units',r.stock_units,'vial_required',r.doses_per_vial>1,'expires_at',o.expires_at) order by o.issued_at),'[]'::jsonb)
 into data from vat_national.capture_orders o
 join vat_national.capture_policies r on r.id=o.policy_id and r.enabled
 join public.sync_records s on s.unit_id=u and s.entity='inventory' and s.record_id=o.inventory_id and s.version=o.inventory_version and not coalesce(s.deleted,false)
 where o.encounter_id=p_encounter and o.patient_id=pid and o.actor=auth.uid() and o.unit_id=u and o.session_id=auth.jwt()->>'session_id'
 and o.expires_at>clock_timestamp() and o.consumed_at is null;
 return jsonb_build_object('enabled',true,'orders',data);
end $$;
create function public.vat_national_commit_order(p_encounter uuid,p_order uuid,p_applied boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare pid uuid:=vat_national.require_encounter(p_encounter);u uuid:=vat_national.clinician();o vat_national.capture_orders%rowtype; saved uuid;
begin
 if not vat_national.capture_ready() or p_applied is distinct from true then raise exception 'Captura no autorizada' using errcode='42501';end if;
 -- Serialisation and the same id on every retry prevent a second stock discount.
 select * into o from vat_national.capture_orders where id=p_order and encounter_id=p_encounter and patient_id=pid and actor=auth.uid() and unit_id=u and session_id=auth.jwt()->>'session_id' for update;
 if not found then raise exception 'Orden no disponible' using errcode='42501';end if;
 if o.consumed_at is not null then
  if exists(select 1 from vat_national.capture_operations where id=o.id and patient_id=pid and actor=auth.uid() and unit_id=u and encounter_id=p_encounter) then return o.id;end if;
  raise exception 'Orden inconsistente';
 end if;
 if o.expires_at<=clock_timestamp() then raise exception 'Orden vencida' using errcode='42501';end if;
 saved:=vat_national.apply_vial_candidate(p_encounter,o.id,o.inventory_id,o.inventory_version,o.policy_id,o.vial_id,o.vial_version);
 update vat_national.capture_orders set consumed_at=clock_timestamp() where id=o.id;
 insert into vat_national.events(patient_id,actor,unit_id,action,metadata) values(pid,auth.uid(),u,'application_order_committed',jsonb_build_object('application_id',saved,'order_id',o.id));
 return saved;
end $$;
revoke all on function public.vat_national_capture_orders(uuid),public.vat_national_commit_order(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.vat_national_capture_orders(uuid),public.vat_national_commit_order(uuid,uuid,boolean) to authenticated;
commit;
