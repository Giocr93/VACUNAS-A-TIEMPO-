-- Administrative aggregate overview, no clinical detail or snapshots.
begin;
create function public.vat_national_admin_units() returns table(unit_id uuid,unit_name text,registered_patients bigint)
language plpgsql security definer set search_path='' as $$
begin
 perform vat_national.clinician();
 if not exists(select 1 from public.profiles p where p.id=auth.uid() and p.active and p.role='administrador') then raise exception 'Administrador requerido' using errcode='42501';end if;
 return query select u.id,u.name,(select count(*) from public.patients p where coalesce(p.registered_unit_id,p.unit_id)=u.id and not coalesce(p.deleted,false) and p.merged_into_patient_id is null) from public.units u where u.active order by u.name;
end $$;
revoke all on function public.vat_national_admin_units() from public,anon,authenticated;
grant execute on function public.vat_national_admin_units() to authenticated;
commit;
