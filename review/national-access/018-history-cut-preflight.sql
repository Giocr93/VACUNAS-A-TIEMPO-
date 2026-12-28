-- Candidate read-only preflight, must run as migration owner AFTER 009 and before any cut.
-- Fails closed if any active vaccination is neither local nor linked by explicit canonical identity.
-- Never repairs, exposes or deletes a patient or application.
create or replace function vat_national.history_cut_unresolved() returns bigint
language sql stable set search_path='' as $$
 select count(*) from public.sync_records s
 where s.entity='vaccinations' and not coalesce(s.deleted,false)
 and not vat_national.sync_visible(s.unit_id,s.entity,s.record_id,s.payload)
 and not exists (
  select 1 from public.patients p
  where not coalesce(p.deleted,false) and p.merged_into_patient_id is null
    and p.unit_id<>s.unit_id
    and (s.payload->>'canonicalPatientId'=p.id::text or s.payload->>'patientCanonicalId'=p.id::text)
    and coalesce(nullif(s.payload->>'canonicalPatientId',''),p.id::text)=p.id::text
    and coalesce(nullif(s.payload->>'patientCanonicalId',''),p.id::text)=p.id::text
    and coalesce(nullif(s.payload->>'patientRegisteredUnitId',''),p.unit_id::text)=p.unit_id::text
    and coalesce(nullif(s.payload->>'registeredUnitId',''),p.unit_id::text)=p.unit_id::text
    and coalesce(nullif(s.payload->>'globalPatientId',''),p.id::text) in (p.id::text,p.global_patient_key)
    and coalesce(nullif(s.payload->>'global_patient_key',''),p.id::text) in (p.id::text,p.global_patient_key)
    and coalesce(nullif(s.payload->>'patientId',''),p.id::text) in (p.id::text,p.local_id,p.clinical_data->>'id',p.clinical_data->>'_syncId')
    and coalesce(s.payload->>'_globalReference','false')<>'true'
    and coalesce(s.payload->>'_globalHistoryReference','false')<>'true'
 );
$$;
revoke all on function vat_national.history_cut_unresolved() from public,anon,authenticated;
create or replace function vat_national.assert_history_cut_ready() returns void
language plpgsql set search_path='' as $$
declare n bigint:=vat_national.history_cut_unresolved();
begin
 if n<>0 then raise exception 'Corte bloqueado: % aplicaciones históricas requieren conciliación',n; end if;
end $$;
revoke all on function vat_national.assert_history_cut_ready() from public,anon,authenticated;
