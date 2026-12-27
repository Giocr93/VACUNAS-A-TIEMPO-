-- Candidate only. Identity must be explicit and unambiguous; never match on name.
begin;
create or replace function public.vat_national_record(p_encounter uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare pid uuid:=vat_national.require_encounter(p_encounter); out_data jsonb;
begin
 select jsonb_build_object(
 'patient',jsonb_build_object('id',p.id,'first_name',p.first_name,'paternal_surname',p.paternal_surname,'maternal_surname',p.maternal_surname,'birth_date',p.birth_date,'sex',p.sex,'origin_unit_name',origine.name),
 'vaccinations',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'vaccine_code',v.vaccine_code,'dose_code',v.dose_code,'application_date',v.application_date,'lot_number',v.lot_number,'unit_id',v.unit_id,'unit_name',u.name) order by v.application_date desc) from public.vaccinations v left join public.units u on u.id=v.unit_id where v.patient_id=pid and not coalesce(v.deleted,false)),'[]'::jsonb),
 'sync_vaccinations',coalesce((select jsonb_agg(jsonb_build_object('id',s.record_id,'vaccine_code',left(s.payload->>'vaccine',100),'dose_code',left(s.payload->>'dose',100),'application_date',left(s.payload->>'date',30),'lot_number',left(s.payload->>'lot',100),'unit_id',s.unit_id,'unit_name',u.name))
 from public.sync_records s left join public.units u on u.id=s.unit_id
 where s.entity='vaccinations' and not coalesce(s.deleted,false)
 and coalesce(nullif(s.payload->>'canonicalPatientId',''),pid::text)=pid::text
 and coalesce(nullif(s.payload->>'patientCanonicalId',''),pid::text)=pid::text
 and (nullif(s.payload->>'globalPatientId','') is null or s.payload->>'globalPatientId'=pid::text or
 (s.payload->>'globalPatientId'=p.global_patient_key and (select count(*) from public.patients q where q.global_patient_key=p.global_patient_key and not coalesce(q.deleted,false) and q.merged_into_patient_id is null)=1))
 and (s.payload->>'canonicalPatientId'=pid::text or s.payload->>'patientCanonicalId'=pid::text or s.payload->>'globalPatientId'=pid::text
 or (nullif(p.global_patient_key,'') is not null and s.payload->>'globalPatientId'=p.global_patient_key and (select count(*) from public.patients q where q.global_patient_key=p.global_patient_key and not coalesce(q.deleted,false) and q.merged_into_patient_id is null)=1)
 or (s.unit_id=coalesce(p.registered_unit_id,p.unit_id) and nullif(p.local_id,'') is not null and s.payload->>'patientId'=p.local_id
 and (select count(*) from public.patients q where coalesce(q.registered_unit_id,q.unit_id)=s.unit_id and q.local_id=p.local_id and not coalesce(q.deleted,false) and q.merged_into_patient_id is null)=1))
 ),'[]'::jsonb),
 'history_complete',false,'notice','Historial documental preliminar; no acredita esquema completo.')
 into out_data from public.patients p left join public.units origine on origine.id=coalesce(p.registered_unit_id,p.unit_id) where p.id=pid;
 insert into vat_national.events(patient_id,actor,unit_id,action) values(pid,auth.uid(),vat_national.clinician(),'clinical_view');
 return out_data;
end $$;
revoke all on function public.vat_national_record(uuid) from public,anon,authenticated;
grant execute on function public.vat_national_record(uuid) to authenticated;
commit;
