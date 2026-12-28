-- Report projection: application belongs to administering unit, not registering unit.
begin;
alter table vat_national.capture_policies add column volume_ml numeric check(volume_ml>0),
 add column antigen_mcg numeric check(antigen_mcg>0);
create table vat_national.application_reports(
 application_id uuid primary key references public.vaccinations(id),
 unit_id uuid not null, actor uuid not null, application_date date not null,
 patient_id uuid not null, patient_fields jsonb not null, application_fields jsonb not null
);
alter table vat_national.application_reports enable row level security;
revoke all on vat_national.application_reports from public,anon,authenticated;
create index on vat_national.application_reports(unit_id,application_date,actor);
create function vat_national.project_application() returns trigger
language plpgsql security definer set search_path='' as $$
declare p public.patients%rowtype;v public.vaccinations%rowtype;s public.sync_records%rowtype;f public.sync_records%rowtype;rule vat_national.capture_policies%rowtype;patient_fields jsonb;application_fields jsonb;original jsonb;
begin
 select * into v from public.vaccinations where id=new.id and unit_id=new.unit_id and patient_id=new.patient_id and vaccinator_id=new.actor;
 if not found then raise exception 'Application projection mismatch';end if;
 select * into p from public.patients where id=new.patient_id;
 select * into rule from vat_national.capture_policies where id=new.policy_id;
 select * into s from public.sync_records where unit_id=new.unit_id and entity='vaccinations' and record_id=new.id::text;
 if not found then raise exception 'Application projection missing source';end if;
 if new.vial_id is not null then select * into f from public.sync_records where unit_id=new.unit_id and entity='openVials' and record_id=new.vial_id;end if;
 original:=coalesce(p.clinical_data,'{}'::jsonb);
 -- Snapshot only the fields present in the existing official RDA forms. No whole clinical_data, phone, notes or credential.
 select coalesce(jsonb_object_agg(k,original->k),'{}'::jsonb) into patient_fields from unnest(array['healthCoverage','healthCoverageCode','addressStreet','addressExt','addressNeighborhood','addressState','addressMunicipality','addressLocality','addressStateCode','addressMunicipalityCode','addressLocalityCode','ageb','agebCode','afromexican','indigenous','migrant']) k where original ? k and jsonb_typeof(original->k) in ('string','number','boolean');
 patient_fields:=patient_fields||jsonb_build_object('id',p.id,'name',p.first_name,'pat',p.paternal_surname,'mat',p.maternal_surname,'birth',p.birth_date,'sex',p.sex,'curp',p.curp);
 application_fields:=jsonb_strip_nulls(jsonb_build_object('id',v.id,'_syncId',v.id,'patientId',p.id,'unitId',new.unit_id,'vaccinatorId',new.actor,'date',v.application_date,'vaccine',v.vaccine_code,'dose',v.dose_code,'lot',v.lot_number,'expiry',s.payload->>'expiry','productCode',rule.product_code,'volumeMl',rule.volume_ml,'antigenMcg',rule.antigen_mcg,'recordType','current','appliedHere',true,'inventoryDiscounted',true,'nationalReport',true,'nationalDosesPerVial',rule.doses_per_vial,'vialId',coalesce(f.payload->>'id',new.vial_id),'nationalVialOpenedAt',f.payload->>'openedAt'));
 insert into vat_national.application_reports values(new.id,new.unit_id,new.actor,v.application_date,new.patient_id,patient_fields,application_fields);
 return new;
end $$;
revoke all on function vat_national.project_application() from public,anon,authenticated;
create trigger vat_project_application after insert on vat_national.capture_operations for each row execute function vat_national.project_application();
create function public.vat_national_daily_report(p_date date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=vat_national.clinician(); expected integer; actual integer; result jsonb;
begin
 if p_date is null or p_date>timezone('America/Mexico_City',now())::date then raise exception 'Fecha inválida';end if;
 if not exists(select 1 from public.profiles where id=auth.uid() and active and role in ('enfermeria','responsable','director','administrador')) then raise exception 'Reporte no autorizado' using errcode='42501';end if;
 select count(*) into expected from vat_national.capture_operations o join public.vaccinations v on v.id=o.id and v.unit_id=o.unit_id where o.unit_id=u and v.application_date=p_date and not coalesce(v.deleted,false);
 select count(*) into actual from vat_national.application_reports r join public.vaccinations v on v.id=r.application_id and v.unit_id=r.unit_id where r.unit_id=u and r.application_date=p_date and not coalesce(v.deleted,false);
 select jsonb_build_object('complete',expected=actual,'unit_id',u,'date',p_date,
 'own_rows',coalesce(jsonb_agg(r.application_fields order by r.application_id) filter(where r.actor=auth.uid()),'[]'::jsonb),
 'own_patients',coalesce(jsonb_agg(distinct r.patient_fields) filter(where r.actor=auth.uid()),'[]'::jsonb),
 'unit_rows',coalesce(jsonb_agg(r.application_fields- 'patientId' - 'vaccinatorId' order by r.application_id),'[]'::jsonb))
 into result from vat_national.application_reports r join public.vaccinations v on v.id=r.application_id and v.unit_id=r.unit_id
 where r.unit_id=u and r.application_date=p_date and not coalesce(v.deleted,false);
 insert into vat_national.events(actor,unit_id,action,metadata) values(auth.uid(),u,'national_report_view',jsonb_build_object('date',p_date,'count',actual));
 return result;
end $$;
revoke all on function public.vat_national_daily_report(date) from public,anon,authenticated;
grant execute on function public.vat_national_daily_report(date) to authenticated;
commit;
