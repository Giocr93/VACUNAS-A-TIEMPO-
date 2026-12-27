-- CANDIDATE: do not deploy without migration of all affected applications.
-- Restrictive policies AND with existing permissive RLS; do not replace broad
-- helpers globally (other operational tables depend on them).
begin;
create function public.vat_national_operating_unit(p_unit uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p join public.units u on u.id=p.unit_id and u.active
 join auth.sessions s on s.user_id=p.id and s.id::text=auth.jwt()->>'session_id'
 where p.id=auth.uid() and p.active and p.unit_id=p_unit and p.role in ('enfermeria','responsable','director','administrador','supervisor')
 and (s.not_after is null or s.not_after>now()) and coalesce(auth.jwt()->>'is_anonymous','false')='false')
$$;
revoke all on function public.vat_national_operating_unit(uuid) from public,anon,authenticated;
grant execute on function public.vat_national_operating_unit(uuid) to authenticated;
alter table public.patients enable row level security;
alter table public.vaccinations enable row level security;
alter table public.sync_records enable row level security;
alter table public.unit_snapshots enable row level security;
create policy vat_national_operating_unit_only on public.patients as restrictive for all to authenticated using (public.vat_national_operating_unit(unit_id) and coalesce(registered_unit_id,unit_id)=unit_id) with check (public.vat_national_operating_unit(unit_id) and coalesce(registered_unit_id,unit_id)=unit_id);
create policy vat_national_operating_unit_only on public.vaccinations as restrictive for all to authenticated using (public.vat_national_operating_unit(unit_id)) with check (public.vat_national_operating_unit(unit_id));
create policy vat_national_operating_unit_only on public.sync_records as restrictive for all to authenticated using (public.vat_national_operating_unit(unit_id)) with check (public.vat_national_operating_unit(unit_id));
create policy vat_national_operating_unit_only on public.unit_snapshots as restrictive for all to authenticated using (public.vat_national_operating_unit(unit_id)) with check (public.vat_national_operating_unit(unit_id));
-- Read/write of structured clinical rows through the direct API is restricted
-- to patients registered in the operating unit; national RPCs mediate others.
create function public.vat_national_local_patient(p_patient uuid,p_unit uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select public.vat_national_operating_unit(p_unit) and exists(
 select 1 from public.patients p where p.id=p_patient and coalesce(p.registered_unit_id,p.unit_id)=p_unit and not coalesce(p.deleted,false) and p.merged_into_patient_id is null)
$$;
revoke all on function public.vat_national_local_patient(uuid,uuid) from public,anon,authenticated;
grant execute on function public.vat_national_local_patient(uuid,uuid) to authenticated;
create policy vat_national_local_patient_only on public.vaccinations as restrictive for all to authenticated using (public.vat_national_local_patient(patient_id,unit_id)) with check (public.vat_national_local_patient(patient_id,unit_id));
-- SECURITY DEFINER sync/snapshot/family/AE endpoints bypass these restrictions.
-- They require separate migration. Do not enable application capture with this file alone.
commit;
