-- Pilot: voluntary intake requests; no automatic clinical writes.
create table public.family_intake_requests (
 id uuid primary key default gen_random_uuid(),
 member_id uuid not null references public.family_members(id) on delete cascade,
 unit_id uuid not null references public.units(id),
 requested_by uuid not null references auth.users(id),
 status text not null default 'pendiente' check(status in ('pendiente','correccion','rechazado','aprobado')),
 created_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid references auth.users(id),
 notes text,
 unique(member_id)
);
alter table public.family_intake_requests enable row level security;
revoke all on public.family_intake_requests from public,anon,authenticated;
create index family_intake_queue_idx on public.family_intake_requests(unit_id,status,created_at,id);
create index family_intake_owner_idx on public.family_intake_requests(requested_by,created_at);
create function public.family_intake_units() returns table(id uuid,name text)
language sql stable security definer set search_path='' as $$
select u.id,u.name from public.units u where auth.uid() is not null and u.active and u.level='local' order by u.name limit 200
$$;
create function public.family_intake_submit(p_member uuid,p_unit uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare m public.family_members%rowtype; r public.family_intake_requests%rowtype; uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'Sesión requerida'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,0));
 select fm.* into m from public.family_members fm join public.family_accounts a on a.id=fm.family_account_id where fm.id=p_member and a.user_id=uid and a.privacy_accepted_at is not null for update of fm;
 if not found then raise exception 'Integrante no disponible o aviso de privacidad pendiente'; end if;
 if exists(select 1 from public.family_links l where l.family_member_id=m.id and l.status='aprobado') then raise exception 'Integrante ya vinculado'; end if;
 if not exists(select 1 from public.units u where u.id=p_unit and u.active and u.level='local') then raise exception 'Unidad no disponible'; end if;
 select * into r from public.family_intake_requests where member_id=m.id;
 if found then return jsonb_build_object('ok',true,'status',r.status,'id',r.id); end if;
 if (select count(*) from public.family_intake_requests where requested_by=uid and created_at>now()-interval '1 day')>=20 then raise exception 'Límite diario de solicitudes'; end if;
 insert into public.family_intake_requests(member_id,unit_id,requested_by) values(m.id,p_unit,uid) returning * into r;
 return jsonb_build_object('ok',true,'status',r.status,'id',r.id);
end $$;
create function public.family_intake_queue(p_unit uuid,p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(public.can_write_unit(p_unit),false) then raise exception 'No autorizado'; end if;
 return jsonb_build_object('ok',true,'pending',(select count(*) from public.family_intake_requests r where r.unit_id=p_unit and r.status='pendiente'),'items',coalesce((select jsonb_agg(to_jsonb(q)) from (select r.id,r.status,r.created_at,m.full_name,m.birth_date,m.curp,m.sex,m.relationship_to_account from public.family_intake_requests r join public.family_members m on m.id=r.member_id where r.unit_id=p_unit and r.status='pendiente' order by r.created_at,r.id limit 20 offset greatest(0,least(coalesce(p_offset,0),10000))) q),'[]'::jsonb));
end $$;
revoke all on function public.family_intake_units(),public.family_intake_submit(uuid,uuid),public.family_intake_queue(uuid,integer) from public,anon;
grant execute on function public.family_intake_units(),public.family_intake_submit(uuid,uuid),public.family_intake_queue(uuid,integer) to authenticated;
