-- Draft, apply only after family_intake_pilot.sql and security review.
-- Review is deliberately separate from clinical record creation.
create function public.family_intake_review(p_request uuid,p_decision text,p_notes text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.family_intake_requests%rowtype; uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'Sesión requerida'; end if;
 select * into r from public.family_intake_requests where id=p_request for update;
 if not found or not coalesce(public.can_write_unit(r.unit_id),false) then raise exception 'No autorizado'; end if;
 if r.status<>'pendiente' then raise exception 'Solicitud ya revisada'; end if;
 if p_decision is null or p_decision not in ('correccion','rechazado') then raise exception 'Decisión no permitida'; end if;
 if nullif(btrim(p_notes),'') is null or length(p_notes)>1000 then raise exception 'Indique una observación de hasta 1000 caracteres'; end if;
 update public.family_intake_requests set status=p_decision,notes=btrim(p_notes),reviewed_at=now(),reviewed_by=uid where id=r.id;
 return jsonb_build_object('ok',true,'status',p_decision);
end $$;
create function public.family_intake_my_status(p_member uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare out_json jsonb;
begin
 if auth.uid() is null then raise exception 'Sesión requerida'; end if;
 select jsonb_build_object('status',r.status,'unit',u.name,'notes',r.notes,'reviewed_at',r.reviewed_at)
 into out_json from public.family_intake_requests r join public.family_members m on m.id=r.member_id
 join public.family_accounts a on a.id=m.family_account_id join public.units u on u.id=r.unit_id
 where r.member_id=p_member and r.requested_by=auth.uid() and a.user_id=auth.uid();
 return coalesce(out_json,jsonb_build_object('status','sin_solicitud'));
end $$;
create function public.family_intake_duplicate_check(p_request uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.family_intake_requests%rowtype; m public.family_members%rowtype; c text; n text; exact_match boolean; name_match boolean;
begin
 if auth.uid() is null then raise exception 'Sesión requerida'; end if;
 select * into r from public.family_intake_requests where id=p_request;
 if not found or not coalesce(public.can_write_unit(r.unit_id),false) then raise exception 'No autorizado'; end if;
 select * into strict m from public.family_members where id=r.member_id;
 c:=nullif(upper(btrim(m.curp)),''); n:=upper(regexp_replace(btrim(m.full_name),'[[:space:]]+',' ','g'));
 select exists(select 1 from public.patients p where not p.deleted and p.curp=c)
 or exists(select 1 from public.sync_records s where s.entity='patients' and not s.deleted and upper(btrim(s.payload->>'curp'))=c) into exact_match;
 select exists(select 1 from public.patients p where not p.deleted and p.birth_date=m.birth_date and upper(regexp_replace(btrim(concat_ws(' ',p.first_name,p.paternal_surname,p.maternal_surname)),'[[:space:]]+',' ','g'))=n)
 or exists(select 1 from public.sync_records s where s.entity='patients' and not s.deleted and s.payload->>'birth'=m.birth_date::text and upper(regexp_replace(btrim(concat_ws(' ',s.payload->>'name',s.payload->>'pat',s.payload->>'mat')),'[[:space:]]+',' ','g'))=n) into name_match;
 -- No identity or records from another unit are returned.
 return jsonb_build_object('ok',true,'curp_match',exact_match,'name_birth_match',name_match,'manual_review_required',true);
end $$;
revoke all on function public.family_intake_review(uuid,text,text),public.family_intake_my_status(uuid),public.family_intake_duplicate_check(uuid) from public,anon;
grant execute on function public.family_intake_review(uuid,text,text),public.family_intake_my_status(uuid),public.family_intake_duplicate_check(uuid) to authenticated;
-- Expression indexes supporting point lookups. Verify plans on staging before production.
create index family_intake_sync_curp_idx on public.sync_records ((upper(btrim(payload->>'curp')))) where entity='patients' and not deleted;
create index family_intake_sync_birth_idx on public.sync_records ((payload->>'birth')) where entity='patients' and not deleted;
create index family_intake_patient_birth_idx on public.patients(birth_date) where not deleted;
