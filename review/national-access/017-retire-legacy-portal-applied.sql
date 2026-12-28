-- Applied separately to production. Retains records, retires old bearer credentials.
begin;
revoke execute on function public.family_portal_get(text,text),public.family_portal_update(text,text,jsonb),public.family_portal_publish_access(text,text,text,text,boolean,timestamptz),public.family_app_add_from_portal(text,text,text),public.family_app_link_from_portal(uuid,text,text) from public,anon,authenticated;
revoke all on table public.family_portal_access from public,anon,authenticated;
update public.family_portal_access set active=false where active=true;
commit;
