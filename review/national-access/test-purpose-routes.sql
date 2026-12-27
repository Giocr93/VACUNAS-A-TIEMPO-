-- Synthetic extensions for the production function signatures and representative workflows.
alter table public.profiles add column full_name text default 'Profesional ficticio';
alter table public.patients add column affiliation_clues text;
alter table public.vaccinations add column manufacturer text,add column notes text;
alter table public.vaccinations alter column id set default gen_random_uuid();
alter table public.vaccinations alter column deleted set default false;
alter table public.family_members add column sex text,add column guardian_name text,add column updated_at timestamptz,add column relationship_to_account text,add column affiliation_clues text;
alter table public.family_accounts add column display_name text;
create table public.family_links(family_member_id uuid,patient_id uuid,unit_id uuid,patient_record_id text,link_method text,status text,requested_by uuid,approved_by uuid,approved_at timestamptz,requested_at timestamptz default now(),notes text);
create table public.family_vaccine_entries(id uuid primary key,family_member_id uuid,vaccine_code text,dose_code text,application_date date,lot_number text,manufacturer text,institution_name text,notes text,source text,verification_status text,verification_notes text,verified_by uuid,verified_at timestamptz,linked_vaccination_id uuid,updated_at timestamptz,created_at timestamptz default now());
create table public.family_review_events(vaccine_entry_id uuid,unit_id uuid,reviewer_id uuid,previous_status text,new_status text,notes text);
create table public.family_evidence(id uuid,vaccine_entry_id uuid,storage_bucket text,storage_path text,mime_type text,file_size_bytes bigint,created_at timestamptz);
create table public.ae_patients(id uuid primary key default gen_random_uuid(),unit_id uuid,vat_patient_id uuid,first_name text,paternal_surname text,maternal_surname text,curp text,birth_date date,sex text,phone text,created_by uuid,unique(unit_id,vat_patient_id));
create function public.ae_can_write_unit(p uuid) returns boolean language sql stable security definer as $$select p=public.current_user_unit_id() and public.current_user_active()$$;
create function public.vat_is_admin() returns boolean language sql stable security definer as $$select exists(select 1 from public.profiles where id=auth.uid() and role='administrador' and active)$$;
update public.family_members set full_name='Paciente local Prueba Ficticia' where id='60000000-0000-0000-0000-000000000001';
\ir 010-purpose-routes-candidate.sql
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000002"}',false);
set role authenticated;
do $$ begin
 -- Requested family confirmation remains possible even for admin of another unit (purpose-bound).
 if public.vat_confirm_family_patient('60000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001')<>'30000000-0000-0000-0000-000000000001'::uuid then raise exception 'Family confirmation broken';end if;
 begin perform public.ae_search_vat_identity('00000000-0000-0000-0000-000000000001','Paciente');raise exception 'AE foreign lookup';exception when insufficient_privilege then null;end;
end $$;
reset role;
insert into public.family_vaccine_entries(id,family_member_id,vaccine_code,dose_code,application_date,lot_number,verification_status) values('90000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000001','SYNTHETIC-FAMILY','1','2020-02-01','FAKE','verificado');
set role authenticated;
do $$ begin
 if jsonb_array_length(public.family_professional_review_queue(null)->'items')<>0 then raise exception 'Foreign family review leaked';end if;
 if public.family_professional_review_entry('90000000-0000-0000-0000-000000000001','rechazado',null)->>'ok'<>'false' then raise exception 'Foreign family review mutation';end if;
 if public.family_professional_promote_entry('90000000-0000-0000-0000-000000000001',null)->>'ok'<>'false' then raise exception 'Foreign family promotion';end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',false);
select set_config('request.jwt.claims','{"session_id":"20000000-0000-0000-0000-000000000001"}',false);
do $$ begin
 if (select count(*) from public.ae_search_vat_identity('00000000-0000-0000-0000-000000000001','Paciente'))<>1 then raise exception 'AE local lookup broken';end if;
 if public.ae_import_vat_identity('00000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001') is null then raise exception 'AE local import broken';end if;
 if jsonb_array_length(public.family_professional_review_queue(null)->'items')<>1 then raise exception 'Local family review missing';end if;
 if public.family_professional_review_entry('90000000-0000-0000-0000-000000000001','verificado',null)->>'ok'<>'true' then raise exception 'Local family review mutation failed';end if;
 if public.family_professional_promote_entry('90000000-0000-0000-0000-000000000001',null)->>'ok'<>'true' then raise exception 'Local family promotion failed';end if;
end $$;
reset role;
do $$ begin
 if (select count(*) from public.sync_records where payload->>'familyEntryId'='90000000-0000-0000-0000-000000000001' and payload->>'recordType'='history' and payload->>'inventoryDiscounted'='false')<>1 then raise exception 'Historical family payload inconsistent';end if;
end $$;
select 'VAT purpose-bound routes: synthetic checks passed';
