-- Candidate: replace the full patient roster request used for family confirmation.
-- Requires the existing pending family registration request and active admin.
begin;
create function public.vat_national_family_match(p_member_id uuid) returns table(id uuid,first_name text,paternal_surname text,maternal_surname text,birth_date date,curp text,registered_unit_name text) language plpgsql security definer set search_path='' as $$
declare m public.family_members%rowtype; actor uuid:=auth.uid();
begin
 perform vat_national.clinician();
 if actor is null or not exists(select 1 from public.profiles p join public.units u on u.id=p.unit_id and u.active where p.id=actor and p.active and p.role='administrador') then raise exception 'Acceso no autorizado' using errcode='42501';end if;
 select f.* into m from public.family_members f join public.family_registration_requests r on r.member_id=f.id join public.family_accounts a on a.id=f.family_account_id and a.user_id=r.requested_by where f.id=p_member_id and f.link_status='independiente' and f.linked_patient_id is null;
 if not found or m.birth_date is null then raise exception 'Solicitud familiar no disponible' using errcode='42501';end if;
 return query select p.id,p.first_name,p.paternal_surname,p.maternal_surname,p.birth_date,case when nullif(trim(m.curp),'') is not null then p.curp else null end,u.name from public.patients p left join public.units u on u.id=coalesce(p.registered_unit_id,p.unit_id)
 where not coalesce(p.deleted,false) and p.merged_into_patient_id is null and p.birth_date=m.birth_date
 and lower(regexp_replace(trim(concat_ws(' ',p.first_name,p.paternal_surname,p.maternal_surname)),'[[:space:]]+',' ','g'))=lower(regexp_replace(trim(m.full_name),'[[:space:]]+',' ','g'))
 and (nullif(trim(m.curp),'') is null or upper(trim(p.curp))=upper(trim(m.curp)))
 order by p.id limit 2; -- 2 results already force duplicate review
end $$;
revoke all on function public.vat_national_family_match(uuid) from public,anon,authenticated;
grant execute on function public.vat_national_family_match(uuid) to authenticated;
commit;
