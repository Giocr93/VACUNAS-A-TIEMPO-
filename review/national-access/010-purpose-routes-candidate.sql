-- Candidate: retain purpose-specific family intake; restrict local professional review and AE.
begin;
CREATE OR REPLACE FUNCTION public.ae_search_vat_identity(p_unit uuid, p_query text)
 RETURNS TABLE(vat_patient_id uuid, first_name text, paternal_surname text, maternal_surname text, curp text, birth_date date, sex text, phone text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ BEGIN IF NOT public.vat_national_operating_unit(p_unit) OR NOT coalesce(public.ae_can_write_unit(p_unit),false) THEN RAISE EXCEPTION 'AE access denied' USING ERRCODE='42501'; END IF; IF p_query IS NULL OR length(trim(p_query))<4 OR length(p_query)>100 THEN RAISE EXCEPTION 'Invalid search'; END IF; RETURN QUERY SELECT p.id,p.first_name,p.paternal_surname,p.maternal_surname,p.curp,p.birth_date,p.sex,p.phone FROM public.patients p WHERE p.unit_id=p_unit AND coalesce(p.registered_unit_id,p.unit_id)=p_unit AND NOT p.deleted AND p.merged_into_patient_id IS NULL AND (strpos(lower(concat_ws(' ',p.first_name,p.paternal_surname,p.maternal_surname)),lower(trim(p_query)))>0 OR upper(p.curp)=upper(trim(p_query)) OR p.phone=trim(p_query) OR p.local_id=trim(p_query)) ORDER BY p.first_name,p.id LIMIT 20; END $function$
;

CREATE OR REPLACE FUNCTION public.ae_import_vat_identity(p_unit uuid, p_vat_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ DECLARE v uuid; BEGIN IF NOT public.vat_national_operating_unit(p_unit) OR NOT coalesce(public.ae_can_write_unit(p_unit),false) THEN RAISE EXCEPTION 'AE access denied' USING ERRCODE='42501'; END IF; INSERT INTO public.ae_patients(unit_id,vat_patient_id,first_name,paternal_surname,maternal_surname,curp,birth_date,sex,phone,created_by) SELECT p_unit,p.id,p.first_name,p.paternal_surname,p.maternal_surname,p.curp,p.birth_date,p.sex,p.phone,auth.uid() FROM public.patients p WHERE p.id=p_vat_id AND p.unit_id=p_unit AND coalesce(p.registered_unit_id,p.unit_id)=p_unit AND NOT p.deleted AND p.merged_into_patient_id IS NULL ON CONFLICT(unit_id,vat_patient_id) DO NOTHING RETURNING id INTO v; IF v IS NULL THEN SELECT a.id INTO v FROM public.ae_patients a JOIN public.patients p ON p.id=a.vat_patient_id WHERE a.unit_id=p_unit AND a.vat_patient_id=p_vat_id AND p.unit_id=p_unit AND coalesce(p.registered_unit_id,p.unit_id)=p_unit AND NOT p.deleted AND p.merged_into_patient_id IS NULL; END IF; IF v IS NULL THEN RAISE EXCEPTION 'Patient unavailable'; END IF; RETURN v; END $function$
;

CREATE OR REPLACE FUNCTION public.vat_confirm_family_patient(p_member_id uuid, p_patient_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE m public.family_members%rowtype; p public.patients%rowtype; requester uuid; actor uuid:=auth.uid();
BEGIN
 PERFORM vat_national.clinician();
 IF (select count(*) from public.vat_national_family_match(p_member_id))<>1 OR NOT EXISTS(select 1 from public.vat_national_family_match(p_member_id) z where z.id=p_patient_id) THEN RAISE EXCEPTION 'Identidad familiar requiere revisión' USING ERRCODE='42501'; END IF;
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=actor AND active AND role='administrador') THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 SELECT * INTO m FROM public.family_members WHERE id=p_member_id FOR UPDATE;
 IF NOT FOUND OR m.link_status<>'independiente' OR m.linked_patient_id IS NOT NULL THEN RAISE EXCEPTION 'Integrante no disponible'; END IF;
 SELECT r.requested_by INTO requester FROM public.family_registration_requests r JOIN public.family_accounts a ON a.id=m.family_account_id AND a.user_id=r.requested_by WHERE r.member_id=m.id FOR UPDATE OF r;
 IF NOT FOUND THEN RAISE EXCEPTION 'Autorización familiar requerida'; END IF;
 SELECT * INTO p FROM public.patients WHERE id=p_patient_id AND NOT deleted AND merged_into_patient_id IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Expediente no disponible'; END IF;
 IF m.birth_date IS NULL OR p.birth_date IS DISTINCT FROM m.birth_date OR lower(regexp_replace(trim(m.full_name),'[[:space:]]+',' ','g')) IS DISTINCT FROM lower(regexp_replace(trim(concat_ws(' ',p.first_name,p.paternal_surname,p.maternal_surname)),'[[:space:]]+',' ','g')) THEN RAISE EXCEPTION 'Nombre y nacimiento deben coincidir'; END IF;
 IF nullif(trim(m.curp),'') IS NOT NULL AND upper(trim(m.curp)) IS DISTINCT FROM upper(trim(p.curp)) THEN RAISE EXCEPTION 'CURP no coincide'; END IF;
 IF EXISTS(SELECT 1 FROM public.family_links WHERE family_member_id=m.id AND status IN ('pendiente','aprobado')) THEN RAISE EXCEPTION 'Existe otro vínculo; revisar antes de confirmar'; END IF;
 INSERT INTO public.family_links(family_member_id,patient_id,unit_id,patient_record_id,link_method,status,requested_by,approved_by,approved_at,notes) VALUES(m.id,p.id,p.unit_id,p.local_id,'manual_profesional','aprobado',requester,actor,now(),'Identidad confirmada por administrador');
 UPDATE public.family_members SET linked_patient_id=p.id,link_status='vinculado',updated_at=now() WHERE id=m.id;
 RETURN p.id;
END; $function$
;

CREATE OR REPLACE FUNCTION public.vat_family_create_confirmed_patient(p_member_id uuid, p_unit_id uuid, p_first_name text, p_paternal text, p_maternal text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE m public.family_members%rowtype; actor uuid:=auth.uid(); pid uuid; rid text; payload jsonb; requester uuid; c text; sx text;
BEGIN
 PERFORM vat_national.clinician();
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=actor AND active AND role='administrador') THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 SELECT * INTO m FROM public.family_members WHERE id=p_member_id FOR UPDATE;
 IF NOT FOUND OR m.link_status<>'independiente' OR m.linked_patient_id IS NOT NULL THEN RAISE EXCEPTION 'Integrante no disponible'; END IF;
 SELECT r.requested_by INTO requester FROM public.family_registration_requests r JOIN public.family_accounts a ON a.id=m.family_account_id AND a.user_id=r.requested_by WHERE r.member_id=m.id FOR UPDATE OF r;
 IF NOT FOUND THEN RAISE EXCEPTION 'Autorización familiar requerida'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.units WHERE id=p_unit_id AND active) THEN RAISE EXCEPTION 'Unidad no disponible'; END IF;
 IF m.birth_date IS NULL OR m.birth_date>current_date OR nullif(trim(p_first_name),'') IS NULL OR lower(regexp_replace(trim(concat_ws(' ',nullif(trim(p_first_name),''),nullif(trim(p_paternal),''),nullif(trim(p_maternal),''))),'[[:space:]]+',' ','g')) IS DISTINCT FROM lower(regexp_replace(trim(m.full_name),'[[:space:]]+',' ','g')) THEN RAISE EXCEPTION 'Verifica nombre completo y nacimiento'; END IF;
 c:=nullif(upper(trim(m.curp)),'');
 PERFORM pg_advisory_xact_lock(hashtextextended('vat_family_intake',0));
 IF EXISTS(SELECT 1 FROM public.patients p WHERE NOT p.deleted AND ((c IS NOT NULL AND upper(trim(p.curp))=c) OR (p.birth_date=m.birth_date AND lower(regexp_replace(trim(concat_ws(' ',p.first_name,p.paternal_surname,p.maternal_surname)),'[[:space:]]+',' ','g'))=lower(regexp_replace(trim(m.full_name),'[[:space:]]+',' ','g'))))) THEN RAISE EXCEPTION 'Posible expediente duplicado; vincula el existente'; END IF;
 IF EXISTS(SELECT 1 FROM public.family_links WHERE family_member_id=m.id AND status IN ('pendiente','aprobado')) THEN RAISE EXCEPTION 'Existe otro vínculo'; END IF;
 rid:='family-'||m.id::text;
 sx:=m.sex;
 payload:=jsonb_strip_nulls(jsonb_build_object('id',rid,'_syncId',rid,'globalPatientId',rid,'name',trim(p_first_name),'pat',nullif(trim(p_paternal),''),'mat',nullif(trim(p_maternal),''),'birth',m.birth_date,'sex',sx,'curp',c,'guardian',m.guardian_name,'motherName',m.guardian_name,'registeredUnitId',p_unit_id,'registeredBy',actor,'registeredAt',now(),'registrationOrigin','VAT Familias','identityConfirmed',true,'identityConfirmedBy',actor,'identityConfirmedAt',now()));
 INSERT INTO public.patients(unit_id,local_id,global_patient_key,registered_unit_id,registered_by,registered_at,first_name,paternal_surname,maternal_surname,birth_date,sex,curp,mother_or_guardian_name,clinical_data,created_by,updated_by) VALUES(p_unit_id,rid,rid,p_unit_id,actor,now(),trim(p_first_name),nullif(trim(p_paternal),''),nullif(trim(p_maternal),''),m.birth_date,sx,c,m.guardian_name,payload,actor,actor) RETURNING id INTO pid;
 payload:=payload||jsonb_build_object('canonicalPatientId',pid);
 INSERT INTO public.sync_records(unit_id,entity,record_id,payload,updated_by,device_id) VALUES(p_unit_id,'patients',rid,payload,actor,'family-confirmation');
 PERFORM public.vat_confirm_family_patient(m.id,pid);
 RETURN pid;
END; $function$
;

CREATE OR REPLACE FUNCTION public.vat_admin_get_patient_affiliation(p_patient_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT public.vat_is_admin() THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('clues',p.affiliation_clues,'family_suggestions',coalesce((SELECT jsonb_agg(DISTINCT m.affiliation_clues) FROM public.family_members m JOIN public.family_links l ON l.family_member_id=m.id AND l.patient_id=p.id AND l.status='aprobado' WHERE m.linked_patient_id=p.id AND m.link_status='vinculado' AND m.affiliation_clues IS NOT NULL AND m.affiliation_clues IS DISTINCT FROM p.affiliation_clues),'[]'::jsonb)) INTO result FROM public.patients p WHERE p.id=p_patient_id AND public.vat_national_local_patient(p.id,p.unit_id) AND NOT p.deleted AND p.merged_into_patient_id IS NULL;
 IF result IS NULL THEN RAISE EXCEPTION 'Expediente no disponible'; END IF;
 RETURN result;
END; $function$
;

CREATE OR REPLACE FUNCTION public.vat_admin_set_patient_affiliation(p_patient_id uuid, p_clues text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE k text:=nullif(upper(btrim(p_clues)),'');
BEGIN
 IF auth.uid() IS NULL OR NOT public.vat_is_admin() THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 IF k IS NOT NULL AND k !~ '^[A-Z]{5}[0-9]{6}$' THEN RAISE EXCEPTION 'CLUES inválida'; END IF;
 UPDATE public.patients SET affiliation_clues=k,updated_at=now(),updated_by=auth.uid() WHERE id=p_patient_id AND public.vat_national_local_patient(id,unit_id) AND NOT deleted AND merged_into_patient_id IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Expediente no disponible'; END IF;
 UPDATE public.family_members m SET affiliation_clues=k,updated_at=now() WHERE m.linked_patient_id=p_patient_id AND m.link_status='vinculado' AND EXISTS(SELECT 1 FROM public.family_links l WHERE l.family_member_id=m.id AND l.patient_id=p_patient_id AND l.status='aprobado');
 RETURN k;
END; $function$
;

CREATE OR REPLACE FUNCTION public.family_professional_promote_entry(p_entry_id uuid, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid();
  ent public.family_vaccine_entries%rowtype;
  linkrow public.family_links%rowtype;
  prof public.profiles%rowtype;
  patient_sync public.sync_records%rowtype;
  canonical_vaccination_id uuid;
  legacy_record_id text;
  legacy_patient_key text;
  canonical_key text;
  patient_canonical_key text;
  unit_name text;
  legacy_created boolean := false;
  canonical_created boolean := false;
  legacy_payload jsonb;
begin
  if uid is null then
    return jsonb_build_object('ok',false,'error','not_authenticated');
  end if;

  perform vat_national.clinician();
  if not exists(select 1 from public.profiles p where p.id=uid and p.active and p.role in ('enfermeria','responsable','director','administrador')) then return jsonb_build_object('ok',false,'error','not_authorized');end if;
  if not exists(select 1 from public.family_vaccine_entries e join public.family_links l on l.family_member_id=e.family_member_id and l.status='aprobado' join public.patients p on p.id=l.patient_id and p.local_id=l.patient_record_id where e.id=p_entry_id and public.vat_national_local_patient(p.id,l.unit_id)) then return jsonb_build_object('ok',false,'error','not_authorized');end if;
  select e.* into ent
  from public.family_vaccine_entries e
  where e.id=p_entry_id
  limit 1
  for update;

  if not found then
    return jsonb_build_object('ok',false,'error','entry_not_found');
  end if;

  if ent.verification_status <> 'verificado' then
    return jsonb_build_object('ok',false,'error','entry_must_be_verified_first');
  end if;

  if ent.application_date is null then
    return jsonb_build_object('ok',false,'error','application_date_required_for_incorporation');
  end if;

  select fl.* into linkrow
  from public.family_links fl
  where fl.family_member_id=ent.family_member_id
    and fl.status='aprobado'
  order by fl.approved_at desc nulls last, fl.requested_at desc
  limit 1 for share;

  if not found then
    return jsonb_build_object('ok',false,'error','member_not_linked');
  end if;

  select p.* into prof
  from public.profiles p
  where p.id=uid and p.active=true
    and p.role in ('enfermeria','responsable','director','supervisor','administrador')
  limit 1;

  if not found then
    return jsonb_build_object('ok',false,'error','not_authorized');
  end if;

  if not public.vat_national_operating_unit(linkrow.unit_id) or linkrow.patient_id is null or not public.vat_national_local_patient(linkrow.patient_id,linkrow.unit_id) or not exists(select 1 from public.patients p where p.id=linkrow.patient_id and p.local_id=linkrow.patient_record_id) then
    return jsonb_build_object('ok',false,'error','unit_access_denied');
  end if;

  select u.name into unit_name from public.units u where u.id=linkrow.unit_id;

  if linkrow.patient_id is not null then
    select v.id into canonical_vaccination_id
    from public.vaccinations v
    where v.patient_id=linkrow.patient_id
      and v.deleted=false
      and lower(trim(v.vaccine_code))=lower(trim(ent.vaccine_code))
      and v.application_date=ent.application_date
      and coalesce(trim(v.dose_code),'')=coalesce(trim(ent.dose_code),'')
    order by v.created_at asc
    limit 1;

    if canonical_vaccination_id is null then
      insert into public.vaccinations(
        unit_id, patient_id, vaccine_code, dose_code, application_date,
        lot_number, manufacturer, vaccinator_id, source, notes
      ) values (
        linkrow.unit_id, linkrow.patient_id, ent.vaccine_code, ent.dose_code, ent.application_date,
        ent.lot_number, ent.manufacturer, uid, 'familia_verificada',
        concat_ws(' · ',
          nullif(trim(coalesce(ent.notes,'')),''),
          nullif(trim(coalesce(p_notes,'')),''),
          'Antecedente familiar incorporado al expediente por personal de salud'
        )
      )
      returning id into canonical_vaccination_id;
      canonical_created := true;
    end if;
  else
    canonical_vaccination_id := ent.linked_vaccination_id;
  end if;

  select r.* into patient_sync
  from public.sync_records r
  where r.unit_id=linkrow.unit_id
    and r.entity='patients'
    and r.record_id=linkrow.patient_record_id
    and r.deleted=false and vat_national.sync_patient_match(r.unit_id,r.payload,r.record_id)=linkrow.patient_id
  limit 1;

  if found then
    legacy_patient_key := coalesce(nullif(patient_sync.payload->>'id',''),patient_sync.record_id);
    canonical_key := nullif(patient_sync.payload->>'canonicalPatientId','');
    patient_canonical_key := nullif(patient_sync.payload->>'patientCanonicalId','');

    select r.record_id into legacy_record_id
    from public.sync_records r
    where r.unit_id=linkrow.unit_id
      and r.entity='vaccinations'
      and r.deleted=false and vat_national.sync_patient_match(r.unit_id,r.payload)=linkrow.patient_id
      and (
        r.payload->>'familyEntryId'=p_entry_id::text
        or (
          lower(trim(coalesce(r.payload->>'vaccine','')))=lower(trim(ent.vaccine_code))
          and coalesce(r.payload->>'date','')=ent.application_date::text
          and coalesce(trim(r.payload->>'dose'),'')=coalesce(trim(ent.dose_code),'')
          and (
            coalesce(r.payload->>'patientId','')=legacy_patient_key
            or coalesce(r.payload->>'globalPatientId','')=legacy_patient_key
            or (canonical_key is not null and r.payload->>'canonicalPatientId'=canonical_key)
            or (patient_canonical_key is not null and r.payload->>'patientCanonicalId'=patient_canonical_key)
          )
        )
      )
    order by r.updated_at asc
    limit 1;

    if legacy_record_id is null then
      legacy_record_id := floor(extract(epoch from clock_timestamp())*1000)::bigint::text;
      while exists (
        select 1 from public.sync_records r
        where r.unit_id=linkrow.unit_id and r.entity='vaccinations' and r.record_id=legacy_record_id
      ) loop
        legacy_record_id := (legacy_record_id::bigint + 1)::text;
      end loop;

      legacy_payload := jsonb_strip_nulls(jsonb_build_object(
        'id', legacy_record_id::bigint,
        '_syncId', legacy_record_id,
        '_version', 1,
        '_updatedAt', now(),
        'familyEntryId', p_entry_id::text,
        'patientId', legacy_patient_key,
        'globalPatientId', (select p.global_patient_key from public.patients p where p.id=linkrow.patient_id),
        'canonicalPatientId', linkrow.patient_id,
        'patientCanonicalId', linkrow.patient_id,
        'vaccine', ent.vaccine_code,
        'dose', ent.dose_code,
        'date', ent.application_date::text,
        'lot', ent.lot_number,
        'laboratory', ent.manufacturer,
        'healthUnit', coalesce(nullif(ent.institution_name,''),unit_name),
        'source', 'Antecedente familiar verificado',
        'recordType', 'history',
        'appliedHere',false,
        'recordedAt', now(),
        'vaccinator', prof.full_name,
        'vaccinatorId', uid::text,
        'recordedByRole', prof.role,
        'inventoryDiscounted', false,
        'obs', concat_ws(' · ',
          nullif(trim(coalesce(ent.notes,'')),''),
          nullif(trim(coalesce(p_notes,'')),''),
          'Incorporado desde VAT Familias'
        )
      ));

      insert into public.sync_records(
        unit_id, entity, record_id, payload, deleted, version, updated_at, updated_by, device_id
      ) values (
        linkrow.unit_id, 'vaccinations', legacy_record_id, legacy_payload,
        false, 1, now(), uid, 'vat-familias-review'
      );
      legacy_created := true;

      insert into public.audit_log(unit_id,user_id,action,entity,entity_id,details)
      values(
        linkrow.unit_id,uid,'family_entry_promoted','vaccinations',legacy_record_id,
        jsonb_build_object(
          'family_entry_id',p_entry_id,
          'canonical_vaccination_id',canonical_vaccination_id,
          'inventory_discounted',false
        )
      );
    end if;
  end if;

  update public.family_vaccine_entries
  set linked_vaccination_id=coalesce(canonical_vaccination_id,linked_vaccination_id),
      updated_at=now()
  where id=p_entry_id;

  return jsonb_build_object(
    'ok',true,
    'entry_id',p_entry_id,
    'canonical_vaccination_id',canonical_vaccination_id,
    'legacy_record_id',legacy_record_id,
    'canonical_record_created',canonical_created,
    'vat_record_created',legacy_created,
    'inventory_discounted',false
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.family_professional_review_queue(p_status text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid();
  out_json jsonb;
begin
  if uid is null then
    return jsonb_build_object('ok',false,'error','not_authenticated');
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id=uid and p.active=true
      and p.role in ('enfermeria','responsable','director','supervisor','administrador')
  ) then
    return jsonb_build_object('ok',false,'error','not_authorized');
  end if;

  perform vat_national.clinician();
  select coalesce(jsonb_agg(x order by x->>'application_date' desc nulls last, x->>'created_at' desc),'[]'::jsonb)
  into out_json
  from (
    select jsonb_build_object(
      'entry_id', e.id,
      'family_member_id', fm.id,
      'family_member_name', fm.full_name,
      'curp', fm.curp,
      'birth_date', fm.birth_date,
      'relationship', fm.relationship_to_account,
      'family_account_name', fa.display_name,
      'unit_id', fl.unit_id,
      'patient_record_id', fl.patient_record_id,
      'patient_id', fl.patient_id,
      'vaccine_code', e.vaccine_code,
      'dose_code', e.dose_code,
      'application_date', e.application_date,
      'lot_number', e.lot_number,
      'manufacturer', e.manufacturer,
      'institution_name', e.institution_name,
      'notes', e.notes,
      'source', e.source,
      'verification_status', e.verification_status,
      'verification_notes', e.verification_notes,
      'verified_at', e.verified_at,
      'linked_vaccination_id', e.linked_vaccination_id,
      'incorporated', (
        e.linked_vaccination_id is not null
        or exists (
          select 1 from public.sync_records sr
          where sr.unit_id=fl.unit_id
            and sr.entity='vaccinations'
            and sr.deleted=false
            and sr.payload->>'familyEntryId'=e.id::text
        )
      ),
      'created_at', e.created_at,
      'evidence', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id',ev.id,
          'bucket',ev.storage_bucket,
          'path',ev.storage_path,
          'mime_type',ev.mime_type,
          'file_size_bytes',ev.file_size_bytes
        ) order by ev.created_at asc),'[]'::jsonb)
        from public.family_evidence ev
        where ev.vaccine_entry_id=e.id
      )
    ) as x
    from public.family_vaccine_entries e
    join public.family_members fm on fm.id=e.family_member_id
    join public.family_accounts fa on fa.id=fm.family_account_id
    join public.family_links fl on fl.family_member_id=fm.id and fl.status='aprobado'
    where
      (p_status is null or p_status='' or e.verification_status=p_status)
      and public.vat_national_operating_unit(fl.unit_id)
      and fl.patient_id is not null and public.vat_national_local_patient(fl.patient_id,fl.unit_id)
      and exists(select 1 from public.patients p where p.id=fl.patient_id and p.local_id=fl.patient_record_id)
  ) q;

  return jsonb_build_object('ok',true,'items',out_json);
end;
$function$
;
revoke execute on function public.ae_search_vat_identity(uuid,text),public.ae_import_vat_identity(uuid,uuid),public.vat_confirm_family_patient(uuid,uuid),public.vat_family_create_confirmed_patient(uuid,uuid,text,text,text),public.vat_admin_get_patient_affiliation(uuid),public.vat_admin_set_patient_affiliation(uuid,text),public.family_professional_promote_entry(uuid,text),public.family_professional_review_queue(text) from public,anon;
grant execute on function public.ae_search_vat_identity(uuid,text),public.ae_import_vat_identity(uuid,uuid),public.vat_confirm_family_patient(uuid,uuid),public.vat_family_create_confirmed_patient(uuid,uuid,text,text,text),public.vat_admin_get_patient_affiliation(uuid),public.vat_admin_set_patient_affiliation(uuid,text),public.family_professional_promote_entry(uuid,text),public.family_professional_review_queue(text) to authenticated;
CREATE OR REPLACE FUNCTION public.family_professional_review_entry(p_entry_id uuid, p_decision text, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid();
  ent public.family_vaccine_entries%rowtype;
  linkrow public.family_links%rowtype;
  prof public.profiles%rowtype;
  old_status text;
begin
  if uid is null then
    return jsonb_build_object('ok',false,'error','not_authenticated');
  end if;

  if p_decision not in ('verificado','requiere_aclaracion','rechazado') then
    return jsonb_build_object('ok',false,'error','invalid_decision');
  end if;

  perform vat_national.clinician();
  if not exists(select 1 from public.profiles p where p.id=uid and p.active and p.role in ('enfermeria','responsable','director','administrador'))
  or not exists(select 1 from public.family_vaccine_entries e join public.family_links l on l.family_member_id=e.family_member_id and l.status='aprobado' join public.patients p on p.id=l.patient_id and p.local_id=l.patient_record_id where e.id=p_entry_id and public.vat_national_local_patient(p.id,l.unit_id)) then
    return jsonb_build_object('ok',false,'error','not_authorized');
  end if;
  select e.* into ent
  from public.family_vaccine_entries e
  where e.id=p_entry_id
  limit 1
  for update;

  if not found then
    return jsonb_build_object('ok',false,'error','entry_not_found');
  end if;

  select fl.* into linkrow
  from public.family_links fl
  where fl.family_member_id=ent.family_member_id
    and fl.status='aprobado'
  order by fl.approved_at desc nulls last, fl.requested_at desc
  limit 1 for share;

  if not found then
    return jsonb_build_object('ok',false,'error','member_not_linked');
  end if;

  select p.* into prof
  from public.profiles p
  where p.id=uid and p.active=true
    and p.role in ('enfermeria','responsable','director','supervisor','administrador')
  limit 1;

  if not found then
    return jsonb_build_object('ok',false,'error','not_authorized');
  end if;

  if not public.vat_national_operating_unit(linkrow.unit_id) or not public.vat_national_local_patient(linkrow.patient_id,linkrow.unit_id) or not exists(select 1 from public.patients p where p.id=linkrow.patient_id and p.local_id=linkrow.patient_record_id) then
    return jsonb_build_object('ok',false,'error','unit_access_denied');
  end if;

  old_status := ent.verification_status;

  update public.family_vaccine_entries
  set verification_status=p_decision,
      verified_by=uid,
      verified_at=now(),
      verification_notes=nullif(trim(coalesce(p_notes,'')),''),
      updated_at=now()
  where id=p_entry_id;

  insert into public.family_review_events(
    vaccine_entry_id, unit_id, reviewer_id, previous_status, new_status, notes
  ) values (
    p_entry_id, linkrow.unit_id, uid, old_status, p_decision,
    nullif(trim(coalesce(p_notes,'')),'')
  );

  return jsonb_build_object(
    'ok',true,
    'entry_id',p_entry_id,
    'previous_status',old_status,
    'verification_status',p_decision,
    'reviewed_at',now(),
    'vat_record_created',false,
    'canonical_record_created',false,
    'canonical_vaccination_id',ent.linked_vaccination_id,
    'incorporation_required', (p_decision='verificado')
  );
end;
$function$
;
revoke execute on function public.family_professional_review_entry(uuid,text,text) from public,anon;
grant execute on function public.family_professional_review_entry(uuid,text,text) to authenticated;
commit;

