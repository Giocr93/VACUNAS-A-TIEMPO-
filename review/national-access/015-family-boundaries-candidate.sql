-- Candidate only: verified links for VAT Familias, retire legacy insecure credential paths.
begin;
create function vat_national.family_link_checked(p_member uuid) returns uuid
language plpgsql stable security definer set search_path='' as $$
declare m public.family_members%rowtype; l public.family_links%rowtype;
begin
 if not exists(select 1 from auth.sessions s where s.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now())) or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'Family session invalid' using errcode='42501';end if;
 select fm.* into m from public.family_members fm join public.family_accounts a on a.id=fm.family_account_id and a.user_id=auth.uid() where fm.id=p_member;
 if not found then raise exception 'Family member unavailable' using errcode='42501';end if;
 if (select count(*) from public.family_links where family_member_id=m.id and status='aprobado')=0 then
  if m.linked_patient_id is not null or m.link_status='vinculado' then raise exception 'Family link requires reconciliation' using errcode='42501';end if;
  return null;
 end if;
 if (select count(*) from public.family_links where family_member_id=m.id and status='aprobado')<>1 then raise exception 'Family link ambiguous' using errcode='42501';end if;
 select * into l from public.family_links where family_member_id=m.id and status='aprobado';
 if m.link_status is distinct from 'vinculado' or m.linked_patient_id is distinct from l.patient_id or not exists(select 1 from public.patients p where p.id=l.patient_id and p.unit_id=l.unit_id and coalesce(p.registered_unit_id,p.unit_id)=l.unit_id and p.local_id=l.patient_record_id and not coalesce(p.deleted,false) and p.merged_into_patient_id is null) then raise exception 'Family link requires reconciliation' using errcode='42501';end if;
 return l.patient_id;
end $$;
revoke all on function vat_national.family_link_checked(uuid) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.family_member_portal_bundle(p_family_member_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid();
  fm public.family_members%rowtype;
  fl public.family_links%rowtype;
  pr public.sync_records%rowtype;
  cp public.patients%rowtype;
  fa public.family_portal_access%rowtype;
  base_patient jsonb := '{}'::jsonb;
  patient jsonb := '{}'::jsonb;
  vacc_sync jsonb := '[]'::jsonb;
  vacc_new jsonb := '[]'::jsonb;
  appts jsonb := '[]'::jsonb;
  patient_key text;
  canonical_key text;
  patient_canonical_key text;
begin
  perform vat_national.family_link_checked(p_family_member_id);
  if uid is null then
    return jsonb_build_object('ok',false,'error','not_authenticated');
  end if;

  select m.* into fm
  from public.family_members m
  join public.family_accounts a on a.id=m.family_account_id
  where m.id=p_family_member_id and a.user_id=uid
  limit 1;

  if not found then
    return jsonb_build_object('ok',false,'error','member_not_found');
  end if;

  select l.* into fl
  from public.family_links l
  where l.family_member_id=fm.id and l.status='aprobado'
  order by l.approved_at desc nulls last, l.requested_at desc
  limit 1;

  if not found then
    return jsonb_build_object(
      'ok',true,
      'linked',false,
      'member',jsonb_build_object(
        'id',fm.id,'name',fm.full_name,'birth_date',fm.birth_date,'sex',fm.sex,'curp',fm.curp,
        'relationship',fm.relationship_to_account
      ),
      'patient',null,
      'vaccinations','[]'::jsonb,
      'appointments','[]'::jsonb
    );
  end if;

  select r.* into pr
  from public.sync_records r
  where r.unit_id=fl.unit_id
    and r.entity='patients'
    and r.record_id=fl.patient_record_id
    and r.deleted=false and vat_national.sync_patient_match(fl.unit_id,r.payload,r.record_id)=fl.patient_id
  limit 1;

  if found then
    base_patient := coalesce(pr.payload,'{}'::jsonb);
    patient_key := coalesce(nullif(pr.payload->>'id',''),pr.record_id);
    canonical_key := nullif(pr.payload->>'canonicalPatientId','');
    patient_canonical_key := nullif(pr.payload->>'patientCanonicalId','');
  end if;

  if fl.patient_id is not null then
    select p.* into cp from public.patients p
    where p.id=fl.patient_id and p.deleted=false
    limit 1;
  elsif pr.record_id is not null then
    select p.* into cp from public.patients p
    where p.unit_id=pr.unit_id and p.local_id=pr.record_id and p.deleted=false
    limit 1;
  end if;

  if cp.id is not null then
    base_patient := coalesce(cp.clinical_data,'{}'::jsonb) || base_patient;
  end if;

  select a.* into fa
  from public.family_portal_access a
  where a.unit_id=fl.unit_id and a.patient_record_id=fl.patient_record_id
  order by a.updated_at desc
  limit 1;

  if fa.patient_record_id is not null then
    -- Do not merge old portal profile; the verified sync/canonical record is authoritative.
    null;
  end if;

  patient := jsonb_strip_nulls(base_patient || jsonb_build_object(
    'id',coalesce(base_patient->'id',to_jsonb(fl.patient_record_id)),
    'canonicalPatientId',coalesce(base_patient->'canonicalPatientId',to_jsonb(fl.patient_id)),
    'name',coalesce(base_patient->'name',to_jsonb(cp.first_name),to_jsonb(fm.full_name)),
    'pat',coalesce(base_patient->'pat',to_jsonb(cp.paternal_surname)),
    'mat',coalesce(base_patient->'mat',to_jsonb(cp.maternal_surname)),
    'birth',coalesce(base_patient->'birth',to_jsonb(cp.birth_date),to_jsonb(fm.birth_date)),
    'sex',coalesce(base_patient->'sex',to_jsonb(cp.sex),to_jsonb(fm.sex)),
    'curp',coalesce(base_patient->'curp',to_jsonb(cp.curp),to_jsonb(fm.curp)),
    'guardian',coalesce(base_patient->'guardian',base_patient->'tutor',base_patient->'parentName',to_jsonb(cp.mother_or_guardian_name)),
    'phone',coalesce(base_patient->'phone',to_jsonb(cp.phone)),
    'portalPatientCode',coalesce(to_jsonb(nullif(fa.folio,'')),base_patient->'portalPatientCode'),
    'medicalRecordNumber',coalesce(base_patient->'medicalRecordNumber',base_patient->'expediente'),
    'unitId',to_jsonb(fl.unit_id)
  ));

  -- Explicit safe fields only; identity from canonical row, never an old portal credential.
  select coalesce(jsonb_object_agg(k,patient->k),'{}'::jsonb) into patient from unnest(array['id','canonicalPatientId','name','pat','mat','birth','sex','curp','guardian','phone','medicalRecordNumber','unitId','addressStreet','addressExt','addressNeighborhood','addressMunicipality','addressState','patientPhoto','healthCoverage','healthCoverageCode','bloodType']) k where patient ? k;
  patient:=patient||jsonb_build_object('canonicalPatientId',cp.id,'name',cp.first_name,'pat',cp.paternal_surname,'mat',cp.maternal_surname,'birth',cp.birth_date,'sex',cp.sex,'curp',cp.curp);
  if pr.record_id is not null then
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id',r.record_id,
      'patientId',coalesce(r.payload->>'patientId',patient_key),
      'vaccine',r.payload->>'vaccine',
      'dose',r.payload->>'dose',
      'date',r.payload->>'date',
      'lot',r.payload->>'lot',
      'manufacturer',r.payload->>'laboratory',
      'healthUnit',r.payload->>'healthUnit',
      'institution',r.payload->>'healthUnit',
      'source',coalesce(r.payload->>'source','Unidad de salud'),
      'recordType',r.payload->>'recordType',
      'origin',r.payload->>'origin',
      'appliedHere',r.payload->'appliedHere'
    )) order by coalesce(r.payload->>'date','') asc),'[]'::jsonb)
    into vacc_sync
    from public.sync_records r
    where r.unit_id=fl.unit_id
      and r.entity='vaccinations'
      and r.deleted=false and vat_national.sync_patient_match(fl.unit_id,r.payload)=fl.patient_id
      and (
        coalesce(r.payload->>'patientId','')=patient_key
        or coalesce(r.payload->>'globalPatientId','')=patient_key
        or (canonical_key is not null and r.payload->>'canonicalPatientId'=canonical_key)
        or (patient_canonical_key is not null and r.payload->>'patientCanonicalId'=patient_canonical_key)
      );

    select coalesce(jsonb_agg(jsonb_build_object('id',r.record_id,'date',r.payload->>'date','time',r.payload->>'time','vaccine',r.payload->>'vaccine','status',r.payload->>'status') order by coalesce(r.payload->>'date','') asc),'[]'::jsonb)
    into appts
    from public.sync_records r
    where r.unit_id=fl.unit_id
      and r.entity='appointments'
      and r.deleted=false and vat_national.sync_patient_match(fl.unit_id,r.payload)=fl.patient_id
      and (
        coalesce(r.payload->>'patientId','')=patient_key
        or coalesce(r.payload->>'globalPatientId','')=patient_key
        or (canonical_key is not null and r.payload->>'canonicalPatientId'=canonical_key)
        or (patient_canonical_key is not null and r.payload->>'patientCanonicalId'=patient_canonical_key)
      );
  end if;

  if fl.patient_id is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',v.id,
      'patientId',v.patient_id,
      'vaccine',v.vaccine_code,
      'dose',v.dose_code,
      'date',v.application_date,
      'lot',v.lot_number,
      'manufacturer',v.manufacturer,
      'healthUnit',u.name,
      'institution',u.name,
      'source','Unidad de salud',
      'recordType','current',
      'appliedHere',true
    ) order by v.application_date asc),'[]'::jsonb)
    into vacc_new
    from public.vaccinations v
    left join public.units u on u.id=v.unit_id
    where v.patient_id=fl.patient_id and v.deleted=false;
  end if;

  return jsonb_build_object(
    'ok',true,
    'linked',true,
    'member',jsonb_build_object(
      'id',fm.id,'name',fm.full_name,'birth_date',fm.birth_date,'sex',fm.sex,'curp',fm.curp,
      'relationship',fm.relationship_to_account,'link_status',fm.link_status
    ),
    'patient',patient,
    'vaccinations',vacc_sync || vacc_new,
    'appointments',appts,
    'unit_id',fl.unit_id,
    'patient_record_id',fl.patient_record_id,
    'patient_id',fl.patient_id
  );
end;
$function$;
CREATE OR REPLACE FUNCTION public.family_member_schedule_input(p_family_member_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid();
  fm public.family_members%rowtype;
  fl public.family_links%rowtype;
  pr public.sync_records%rowtype;
  professional_sync jsonb := '[]'::jsonb;
  professional_new jsonb := '[]'::jsonb;
  professional jsonb := '[]'::jsonb;
  verified_family jsonb := '[]'::jsonb;
  unverified_family jsonb := '[]'::jsonb;
  patient_key text;
  canonical_key text;
  patient_canonical_key text;
begin
  perform vat_national.family_link_checked(p_family_member_id);
  if uid is null then
    return jsonb_build_object('ok',false,'error','not_authenticated');
  end if;

  select m.* into fm
  from public.family_members m
  join public.family_accounts a on a.id=m.family_account_id
  where m.id=p_family_member_id and a.user_id=uid
  limit 1;

  if not found then
    return jsonb_build_object('ok',false,'error','member_not_found');
  end if;

  select l.* into fl
  from public.family_links l
  where l.family_member_id=fm.id and l.status='aprobado'
  order by l.approved_at desc nulls last, l.requested_at desc
  limit 1;

  if found then
    select r.* into pr
    from public.sync_records r
    where r.unit_id=fl.unit_id
      and r.entity='patients'
      and r.record_id=fl.patient_record_id
      and r.deleted=false and vat_national.sync_patient_match(fl.unit_id,r.payload,r.record_id)=fl.patient_id
    limit 1;

    if found then
      patient_key := coalesce(nullif(pr.payload->>'id',''),pr.record_id);
      canonical_key := nullif(pr.payload->>'canonicalPatientId','');
      patient_canonical_key := nullif(pr.payload->>'patientCanonicalId','');

      select coalesce(jsonb_agg(jsonb_build_object(
        'id', r.record_id,
        'vaccine', r.payload->>'vaccine',
        'dose', r.payload->>'dose',
        'date', r.payload->>'date',
        'lot', r.payload->>'lot',
        'institution', r.payload->>'healthUnit',
        'source', 'profesional',
        'verification_status', 'profesional'
      ) order by coalesce(r.payload->>'date','') asc),'[]'::jsonb)
      into professional_sync
      from public.sync_records r
      where r.unit_id=fl.unit_id
        and r.entity='vaccinations'
        and r.deleted=false and vat_national.sync_patient_match(fl.unit_id,r.payload)=fl.patient_id
        and (
          coalesce(r.payload->>'patientId','')=patient_key
          or coalesce(r.payload->>'globalPatientId','')=patient_key
          or (canonical_key is not null and r.payload->>'canonicalPatientId'=canonical_key)
          or (patient_canonical_key is not null and r.payload->>'patientCanonicalId'=patient_canonical_key)
        );
    end if;

    if fl.patient_id is not null then
      select coalesce(jsonb_agg(jsonb_build_object(
        'id',v.id,
        'vaccine',v.vaccine_code,
        'dose',v.dose_code,
        'date',v.application_date,
        'lot',v.lot_number,
        'institution',u.name,
        'source','profesional',
        'verification_status','profesional'
      ) order by v.application_date asc),'[]'::jsonb)
      into professional_new
      from public.vaccinations v
      left join public.units u on u.id=v.unit_id
      where v.patient_id=fl.patient_id
        and v.deleted=false;
    end if;

    professional := professional_sync || professional_new;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',e.id,'vaccine',e.vaccine_code,'dose',e.dose_code,'date',e.application_date,
    'lot',e.lot_number,'institution',e.institution_name,
    'source','familia_verificada','verification_status',e.verification_status
  ) order by e.application_date asc nulls last),'[]'::jsonb)
  into verified_family
  from public.family_vaccine_entries e
  where e.family_member_id=fm.id and e.verification_status='verificado';

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',e.id,'vaccine',e.vaccine_code,'dose',e.dose_code,'date',e.application_date,
    'lot',e.lot_number,'institution',e.institution_name,
    'source','familia','verification_status',e.verification_status
  ) order by e.application_date asc nulls last),'[]'::jsonb)
  into unverified_family
  from public.family_vaccine_entries e
  where e.family_member_id=fm.id
    and e.verification_status in ('capturado_familia','pendiente_verificacion','requiere_aclaracion');

  return jsonb_build_object(
    'ok',true,
    'member',jsonb_build_object(
      'id',fm.id,'name',fm.full_name,'birth_date',fm.birth_date,'sex',fm.sex,'link_status',fm.link_status
    ),
    'professional_vaccinations',professional,
    'verified_family_vaccinations',verified_family,
    'unverified_family_vaccinations',unverified_family
  );
end;
$function$;
CREATE OR REPLACE FUNCTION public.family_member_update_portal_profile(p_family_member_id uuid, p_patch jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid();
  fm public.family_members%rowtype;
  fl public.family_links%rowtype;
  fa public.family_portal_access%rowtype;
  pr public.sync_records%rowtype;
  allowed jsonb := '{}'::jsonb;
  merged jsonb;
  k text;
  allowed_keys text[] := array[
    'phone',
    'whatsappConsent','whatsappConsentUpdatedAt','whatsappConsentSource',
    'indigenousRecognition','bloodType','familyDataChangeRequest',
    'patientPhoto','patientPhotoConsent','patientPhotoUpdatedAt'
  ];
begin
  perform vat_national.family_link_checked(p_family_member_id);
  if uid is null then
    return jsonb_build_object('ok',false,'error','not_authenticated');
  end if;

  select m.* into fm
  from public.family_members m
  join public.family_accounts a on a.id=m.family_account_id
  where m.id=p_family_member_id and a.user_id=uid
  limit 1;

  if not found then return jsonb_build_object('ok',false,'error','member_not_found'); end if;
 if not exists(select 1 from vat_private.active_cards(fm.family_account_id) c where c=fm.id) then raise exception 'Cartilla archivada: solo consulta' using errcode='42501'; end if;

  select l.* into fl
  from public.family_links l
  where l.family_member_id=fm.id and l.status='aprobado'
  order by l.approved_at desc nulls last,l.requested_at desc
  limit 1;

  if not found then return jsonb_build_object('ok',false,'error','member_not_linked'); end if;

  foreach k in array allowed_keys loop
    if p_patch ? k then allowed:=allowed||jsonb_build_object(k,p_patch->k); end if;
  end loop;

  select a.* into fa
  from public.family_portal_access a
  where a.unit_id=fl.unit_id and a.patient_record_id=fl.patient_record_id
  order by a.updated_at desc limit 1 for update;

  if found then
    merged:=coalesce(fa.profile,'{}'::jsonb)||allowed;
    update public.family_portal_access
    set profile=merged,updated_at=now()
    where unit_id=fa.unit_id and patient_record_id=fa.patient_record_id;
  end if;

  select r.* into pr
  from public.sync_records r
  where r.unit_id=fl.unit_id
    and r.entity='patients'
    and r.record_id=fl.patient_record_id
    and r.deleted=false and vat_national.sync_patient_match(fl.unit_id,r.payload,r.record_id)=fl.patient_id
  limit 1 for update;

  if found then
    update public.sync_records
    set payload=coalesce(pr.payload,'{}'::jsonb)||allowed,
        version=pr.version+1,
        updated_at=now(),
        updated_by=uid,
        device_id='vat-familias'
    where unit_id=pr.unit_id and entity='patients' and record_id=pr.record_id;
  end if;

  return jsonb_build_object('ok',true,'updated_at',now(),'fields',allowed);
end;
$function$;
CREATE OR REPLACE FUNCTION public.vat_admin_family_registration_queue()
 RETURNS TABLE(member_id uuid, full_name text, curp text, birth_date date, sex text, guardian_name text, consent_at timestamp with time zone, possible_duplicate boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 PERFORM vat_national.clinician();
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.active=true AND p.role='administrador') THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT m.id,m.full_name,m.curp,m.birth_date,m.sex,m.guardian_name,r.consent_at,
 EXISTS(SELECT 1 FROM public.patients p WHERE NOT p.deleted AND ((nullif(btrim(m.curp),'') IS NOT NULL AND upper(btrim(p.curp))=upper(btrim(m.curp))) OR (m.birth_date=p.birth_date AND lower(btrim(concat_ws(' ',p.first_name,p.paternal_surname,p.maternal_surname)))=lower(btrim(m.full_name)))))
 FROM public.family_registration_requests r JOIN public.family_members m ON m.id=r.member_id JOIN public.family_accounts a ON a.id=m.family_account_id AND a.user_id=r.requested_by WHERE m.link_status='independiente' AND m.linked_patient_id IS NULL ORDER BY r.consent_at DESC LIMIT 200;
END; $function$;
CREATE OR REPLACE FUNCTION public.vat_admin_family_review_history(p_member_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE allowed boolean;
BEGIN
 PERFORM vat_national.clinician();
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.active AND p.role='administrador') THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 SELECT EXISTS(SELECT 1 FROM public.family_registration_requests r JOIN public.family_members m ON m.id=r.member_id JOIN public.family_accounts a ON a.id=m.family_account_id AND a.user_id=r.requested_by WHERE m.id=p_member_id AND m.link_status='independiente' AND m.linked_patient_id IS NULL AND r.history_consent_at IS NOT NULL) INTO allowed;
 IF NOT allowed THEN RETURN jsonb_build_object('authorized',false); END IF;
 RETURN jsonb_build_object('authorized',true,'entries',coalesce((SELECT jsonb_agg(to_jsonb(v)) FROM (SELECT vaccine_code,dose_code,application_date,lot_number,institution_name FROM public.family_vaccine_entries WHERE family_member_id=p_member_id ORDER BY application_date DESC NULLS LAST LIMIT 500) v),'[]'::jsonb));
END; $function$;
CREATE OR REPLACE FUNCTION public.vat_review_family_identity_save(p_member_id uuid, p_original jsonb, p_changes jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE m public.family_members%rowtype; actor uuid:=auth.uid(); old_data jsonb; new_data jsonb; nm text; c text; bd date; sx text; g text;
BEGIN
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=actor AND active AND role='administrador') THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 SELECT * INTO m FROM public.family_members WHERE id=p_member_id FOR UPDATE;
 IF NOT FOUND OR m.link_status<>'independiente' OR m.linked_patient_id IS NOT NULL THEN RAISE EXCEPTION 'Integrante no disponible'; END IF;
 PERFORM 1 FROM public.family_registration_requests r JOIN public.family_accounts a ON a.id=m.family_account_id AND a.user_id=r.requested_by WHERE r.member_id=m.id FOR UPDATE OF r;
 IF NOT FOUND THEN RAISE EXCEPTION 'Autorización familiar requerida'; END IF;
 old_data:=jsonb_build_object('full_name',m.full_name,'curp',coalesce(m.curp,''),'birth_date',coalesce(m.birth_date::text,''),'sex',coalesce(m.sex,''),'guardian_name',coalesce(m.guardian_name,''));
 IF p_original IS DISTINCT FROM old_data THEN RAISE EXCEPTION 'Los datos cambiaron; vuelve a abrir el expediente'; END IF;
 IF jsonb_typeof(p_changes) IS DISTINCT FROM 'object' OR (p_changes - ARRAY['full_name','curp','birth_date','sex','guardian_name']) <> '{}'::jsonb THEN RAISE EXCEPTION 'Campos no permitidos'; END IF;
 new_data:=old_data||p_changes;
 nm:=trim(new_data->>'full_name'); c:=nullif(upper(trim(new_data->>'curp')),''); bd:=nullif(new_data->>'birth_date','')::date; sx:=nullif(trim(new_data->>'sex'),''); g:=nullif(trim(new_data->>'guardian_name'),'');
 IF nm IS NULL OR length(nm) NOT BETWEEN 1 AND 250 OR bd IS NULL OR bd>current_date OR (c IS NOT NULL AND c !~ '^[A-Z0-9]{18}$') OR length(coalesce(g,''))>250 OR length(coalesce(sx,''))>30 THEN RAISE EXCEPTION 'Revisa los datos de identidad'; END IF;
 IF EXISTS(SELECT 1 FROM public.family_links WHERE family_member_id=m.id AND status IN ('pendiente','aprobado')) THEN RAISE EXCEPTION 'Existe un vínculo; no se permite esta edición'; END IF;
 UPDATE public.family_members SET full_name=nm,curp=c,birth_date=bd,sex=sx,guardian_name=g,updated_at=now() WHERE id=m.id;
 new_data:=jsonb_build_object('full_name',nm,'curp',coalesce(c,''),'birth_date',bd::text,'sex',coalesce(sx,''),'guardian_name',coalesce(g,''));
 INSERT INTO public.audit_log(user_id,action,entity,entity_id,details) VALUES(actor,'family_identity_review_edit','family_members',m.id::text,jsonb_build_object('previous',old_data,'updated',new_data));
 RETURN new_data;
END; $function$;
create or replace function public.can_read_family_evidence_object(p_storage_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.family_evidence fe join public.family_vaccine_entries e on e.id=fe.vaccine_entry_id join public.family_links l on l.family_member_id=e.family_member_id and l.status='aprobado' where fe.storage_path=p_storage_path and (select count(*) from public.family_links q where q.family_member_id=l.family_member_id and q.status='aprobado')=1 and public.vat_national_local_patient(l.patient_id,l.unit_id))
$$;
revoke all on function public.can_read_family_evidence_object(text),public.family_member_portal_bundle(uuid),public.family_member_schedule_input(uuid),public.family_member_update_portal_profile(uuid,jsonb),public.vat_admin_family_registration_queue(),public.vat_admin_family_review_history(uuid),public.vat_review_family_identity_save(uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.can_read_family_evidence_object(text),public.family_member_portal_bundle(uuid),public.family_member_schedule_input(uuid),public.family_member_update_portal_profile(uuid,jsonb),public.vat_admin_family_registration_queue(),public.vat_admin_family_review_history(uuid),public.vat_review_family_identity_save(uuid,jsonb,jsonb) to authenticated;
-- Retire only on coordinated cut, after old credential transition. No row deletion.
do $$ declare sig text; f regprocedure; begin
 foreach sig in array array['public.vat_superadmin_global_patients()','public.vat_get_global_patient_record(uuid)','public.vat_update_global_patient_record(uuid,jsonb)','public.family_portal_get(text,text)','public.family_portal_update(text,text,jsonb)','public.family_portal_publish_access(text,text,text,text,boolean,timestamptz)','public.family_app_add_from_portal(text,text,text)','public.family_app_link_from_portal(uuid,text,text)'] loop
  f:=to_regprocedure(sig);if f is not null then execute format('revoke execute on function %s from public,anon,authenticated',f);end if;
 end loop;
end $$;
commit;

