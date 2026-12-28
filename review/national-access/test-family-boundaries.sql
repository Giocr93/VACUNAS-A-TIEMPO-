-- Representative schema and old RPC signatures; synthetic data only.
create table public.family_portal_access(unit_id uuid,patient_record_id text,folio text,profile jsonb,updated_at timestamptz);
create schema vat_private;
create function vat_private.active_cards(uuid) returns setof uuid language sql as $$ select id from public.family_members where family_account_id=$1 $$;
create function public.vat_superadmin_global_patients() returns jsonb language sql as $$select '{}'::jsonb$$;
create function public.vat_get_global_patient_record(uuid) returns jsonb language sql as $$select '{}'::jsonb$$;
create function public.vat_update_global_patient_record(uuid,jsonb) returns jsonb language sql as $$select '{}'::jsonb$$;
create function public.family_portal_get(text,text) returns jsonb language sql as $$select '{}'::jsonb$$;
create function public.family_portal_update(text,text,jsonb) returns jsonb language sql as $$select '{}'::jsonb$$;
create function public.family_portal_publish_access(text,text,text,text,boolean,timestamptz) returns jsonb language sql as $$select '{}'::jsonb$$;
create function public.family_app_add_from_portal(text,text,text) returns jsonb language sql as $$select '{}'::jsonb$$;
create function public.family_app_link_from_portal(uuid,text,text) returns jsonb language sql as $$select '{}'::jsonb$$;
alter table public.family_registration_requests add column consent_at timestamptz,add column history_consent_at timestamptz;
\ir 015-family-boundaries-candidate.sql
update public.patients set clinical_data=coalesce(clinical_data,'{}'::jsonb)||'{"portalAccessCode":"SYNTHETIC-SECRET","internalNotes":"PRIVATE"}'::jsonb where id='30000000-0000-0000-0000-000000000001';
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000003"}',false);
set role authenticated;
do $$ declare j jsonb;s jsonb;begin
 j:=public.family_member_portal_bundle('60000000-0000-0000-0000-000000000001');
 if j->>'linked'<>'true' or j->'patient'->>'canonicalPatientId'<>'30000000-0000-0000-0000-000000000001' then raise exception 'Verified family denied: %',j;end if;
 if j->'patient' ? 'portalAccessCode' or j->'patient' ? 'internalNotes' then raise exception 'Private data leaked';end if;
 s:=public.family_member_schedule_input('60000000-0000-0000-0000-000000000001');
 if not exists(select 1 from jsonb_array_elements(s->'professional_vaccinations') v where v->>'id'='c0000000-0000-0000-0000-000000000011') then raise exception 'Family lost cross-unit application';end if;
 if public.family_member_portal_bundle('60000000-0000-0000-0000-000000000002')->>'linked'<>'false' then raise exception 'Independent member unexpectedly linked';end if;
 begin perform public.family_portal_get('SYNTHETIC','SYNTHETIC');raise exception 'Legacy route still callable';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000002"}',false);
do $$ begin
 begin perform public.family_member_portal_bundle('60000000-0000-0000-0000-000000000001');raise exception 'Wrong family session accepted';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$ begin
 if has_function_privilege('anon','public.vat_get_global_patient_record(uuid)','execute') or has_function_privilege('authenticated','public.vat_superadmin_global_patients()','execute') or has_function_privilege('authenticated','public.family_app_add_from_portal(text,text,text)','execute') then raise exception 'Old access still granted';end if;
end $$;
select 'VAT family boundaries: synthetic checks passed';
