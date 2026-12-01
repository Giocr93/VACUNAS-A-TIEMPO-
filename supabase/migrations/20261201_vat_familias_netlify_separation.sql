-- VAT Familias · separación final para Netlify · 2026-12-01
-- Agrega bundle familiar autenticado, importación de expedientes existentes y actualización segura de perfil.

create or replace function public.family_member_portal_bundle(p_family_member_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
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
  if uid is null then return jsonb_build_object('ok',false,'error','not_authenticated'); end if;
  select m.* into fm
  from public.family_members m join public.family_accounts a on a.id=m.family_account_id
  where m.id=p_family_member_id and a.user_id=uid limit 1;
  if not found then return jsonb_build_object('ok',false,'error','member_not_found'); end if;

  select l.* into fl from public.family_links l
  where l.family_member_id=fm.id and l.status='aprobado'
  order by l.approved_at desc nulls last,l.requested_at desc limit 1;

  if not found then
    return jsonb_build_object(
      'ok',true,'linked',false,
      'member',jsonb_build_object('id',fm.id,'name',fm.full_name,'birth_date',fm.birth_date,'sex',fm.sex,'curp',fm.curp,'relationship',fm.relationship_to_account),
      'patient',null,'vaccinations','[]'::jsonb,'appointments','[]'::jsonb
    );
  end if;

  select r.* into pr from public.sync_records r
  where r.unit_id=fl.unit_id and r.entity='patients' and r.record_id=fl.patient_record_id and r.deleted=false limit 1;

  if found then
    base_patient:=coalesce(pr.payload,'{}'::jsonb);
    patient_key:=coalesce(nullif(pr.payload->>'id',''),pr.record_id);
    canonical_key:=nullif(pr.payload->>'canonicalPatientId','');
    patient_canonical_key:=nullif(pr.payload->>'patientCanonicalId','');
  end if;

  if fl.patient_id is not null then
    select p.* into cp from public.patients p where p.id=fl.patient_id and p.deleted=false limit 1;
  elsif pr.record_id is not null then
    select p.* into cp from public.patients p where p.unit_id=pr.unit_id and p.local_id=pr.record_id and p.deleted=false limit 1;
  end if;

  if cp.id is not null then base_patient:=coalesce(cp.clinical_data,'{}'::jsonb)||base_patient; end if;

  select a.* into fa from public.family_portal_access a
  where a.unit_id=fl.unit_id and a.patient_record_id=fl.patient_record_id
  order by a.updated_at desc limit 1;
  if fa.patient_record_id is not null then base_patient:=base_patient||coalesce(fa.profile,'{}'::jsonb); end if;

  patient:=jsonb_strip_nulls(base_patient||jsonb_build_object(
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

  if pr.record_id is not null then
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id',r.record_id,'patientId',coalesce(r.payload->>'patientId',patient_key),
      'vaccine',r.payload->>'vaccine','dose',r.payload->>'dose','date',r.payload->>'date',
      'lot',r.payload->>'lot','manufacturer',r.payload->>'laboratory',
      'healthUnit',r.payload->>'healthUnit','institution',r.payload->>'healthUnit',
      'source',coalesce(r.payload->>'source','Unidad de salud'),
      'recordType',r.payload->>'recordType','origin',r.payload->>'origin','appliedHere',r.payload->'appliedHere'
    )) order by coalesce(r.payload->>'date','') asc),'[]'::jsonb)
    into vacc_sync from public.sync_records r
    where r.unit_id=fl.unit_id and r.entity='vaccinations' and r.deleted=false
      and (
        coalesce(r.payload->>'patientId','')=patient_key
        or coalesce(r.payload->>'globalPatientId','')=patient_key
        or (canonical_key is not null and r.payload->>'canonicalPatientId'=canonical_key)
        or (patient_canonical_key is not null and r.payload->>'patientCanonicalId'=patient_canonical_key)
      );

    select coalesce(jsonb_agg(r.payload order by coalesce(r.payload->>'date','') asc),'[]'::jsonb)
    into appts from public.sync_records r
    where r.unit_id=fl.unit_id and r.entity='appointments' and r.deleted=false
      and (
        coalesce(r.payload->>'patientId','')=patient_key
        or coalesce(r.payload->>'globalPatientId','')=patient_key
        or (canonical_key is not null and r.payload->>'canonicalPatientId'=canonical_key)
        or (patient_canonical_key is not null and r.payload->>'patientCanonicalId'=patient_canonical_key)
      );
  end if;

  if fl.patient_id is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',v.id,'patientId',v.patient_id,'vaccine',v.vaccine_code,'dose',v.dose_code,
      'date',v.application_date,'lot',v.lot_number,'manufacturer',v.manufacturer,
      'healthUnit',u.name,'institution',u.name,'source','Unidad de salud','recordType','current','appliedHere',true
    ) order by v.application_date asc),'[]'::jsonb)
    into vacc_new
    from public.vaccinations v left join public.units u on u.id=v.unit_id
    where v.patient_id=fl.patient_id and v.deleted=false;
  end if;

  return jsonb_build_object(
    'ok',true,'linked',true,
    'member',jsonb_build_object('id',fm.id,'name',fm.full_name,'birth_date',fm.birth_date,'sex',fm.sex,'curp',fm.curp,'relationship',fm.relationship_to_account,'link_status',fm.link_status),
    'patient',patient,'vaccinations',vacc_sync||vacc_new,'appointments',appts,
    'unit_id',fl.unit_id,'patient_record_id',fl.patient_record_id,'patient_id',fl.patient_id
  );
end;
$$;

revoke all on function public.family_member_portal_bundle(uuid) from public,anon;
grant execute on function public.family_member_portal_bundle(uuid) to authenticated;

create or replace function public.family_app_add_from_portal(
  p_folio text,
  p_token text,
  p_relationship text default 'familiar'
) returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  uid uuid := auth.uid();
  acct public.family_accounts%rowtype;
  fa public.family_portal_access%rowtype;
  pr public.sync_records%rowtype;
  cp public.patients%rowtype;
  existing_member uuid;
  member_id uuid;
  link_id uuid;
  patient_name text;
  birth_date date;
  sex_value text;
  curp_value text;
  normalized_phone text;
  resolved_unit_id uuid;
  resolved_patient_record_id text;
  resolved_folio text;
begin
  if uid is null then return jsonb_build_object('ok',false,'error','not_authenticated'); end if;
  select a.* into acct from public.family_accounts a where a.user_id=uid limit 1;
  if not found then return jsonb_build_object('ok',false,'error','family_account_not_found'); end if;
  if coalesce(length(trim(p_folio)),0)<4 or coalesce(length(trim(p_token)),0)<4 then
    return jsonb_build_object('ok',false,'error','invalid_credentials');
  end if;
  normalized_phone:=regexp_replace(trim(p_folio),'\\D','','g');

  select a.* into fa
  from public.family_portal_access a
  where a.active=true
    and upper(a.folio)=upper(trim(p_folio))
    and (a.access_token=trim(p_token) or coalesce(a.access_code,'')=trim(p_token))
  order by a.updated_at desc limit 1;

  if found then
    resolved_unit_id:=fa.unit_id;
    resolved_patient_record_id:=fa.patient_record_id;
    resolved_folio:=fa.folio;
    select r.* into pr from public.sync_records r
    where r.unit_id=resolved_unit_id and r.entity='patients'
      and r.record_id=resolved_patient_record_id and r.deleted=false limit 1;
  else
    select r.* into pr
    from public.sync_records r
    where r.entity='patients' and r.deleted=false
      and (
        upper(coalesce(r.payload->>'portalPatientCode',''))=upper(trim(p_folio))
        or upper(coalesce(r.payload->>'curp',''))=upper(trim(p_folio))
        or (
          length(normalized_phone)>=10
          and right(regexp_replace(coalesce(r.payload->>'phone',''),'\\D','','g'),10)=right(normalized_phone,10)
        )
      )
      and (
        coalesce(r.payload->>'portalAccessToken','')=trim(p_token)
        or coalesce(r.payload->>'portalAccessCode','')=trim(p_token)
      )
      and coalesce((r.payload->>'portalAccessActive')::boolean,true)=true
    order by r.updated_at desc limit 1;
    if found then
      resolved_unit_id:=pr.unit_id;
      resolved_patient_record_id:=pr.record_id;
      resolved_folio:=coalesce(nullif(pr.payload->>'portalPatientCode',''),upper(trim(p_folio)));
    end if;
  end if;

  if pr.record_id is null then return jsonb_build_object('ok',false,'error','not_found'); end if;

  select p.* into cp from public.patients p
  where p.unit_id=resolved_unit_id and p.local_id=resolved_patient_record_id and p.deleted=false limit 1;

  select fm.id into existing_member
  from public.family_members fm join public.family_links fl on fl.family_member_id=fm.id
  where fm.family_account_id=acct.id and fl.unit_id=resolved_unit_id
    and fl.patient_record_id=resolved_patient_record_id and fl.status='aprobado' limit 1;

  if existing_member is not null then
    return jsonb_build_object('ok',true,'existing',true,'family_member_id',existing_member,
      'patient_record_id',resolved_patient_record_id,'unit_id',resolved_unit_id,'folio',resolved_folio);
  end if;

  patient_name:=trim(concat_ws(' ',coalesce(pr.payload->>'name',cp.first_name),
    coalesce(pr.payload->>'pat',cp.paternal_surname),coalesce(pr.payload->>'mat',cp.maternal_surname)));
  if patient_name='' then patient_name:='Integrante de la familia'; end if;
  begin birth_date:=coalesce(nullif(pr.payload->>'birth','')::date,cp.birth_date);
  exception when others then birth_date:=cp.birth_date; end;
  sex_value:=coalesce(nullif(pr.payload->>'sex',''),cp.sex);
  curp_value:=upper(coalesce(nullif(pr.payload->>'curp',''),cp.curp,''));

  insert into public.family_members(
    family_account_id,full_name,curp,birth_date,sex,relationship_to_account,
    linked_patient_id,link_status,guardian_name,created_at,updated_at
  ) values (
    acct.id,patient_name,nullif(curp_value,''),birth_date,sex_value,
    coalesce(nullif(trim(p_relationship),''),'familiar'),cp.id,'vinculado',
    coalesce(pr.payload->>'guardian',pr.payload->>'tutor',pr.payload->>'parentName'),now(),now()
  ) returning id into member_id;

  insert into public.family_links(
    family_member_id,patient_id,unit_id,patient_record_id,link_method,status,
    requested_by,approved_by,requested_at,approved_at
  ) values (
    member_id,cp.id,resolved_unit_id,resolved_patient_record_id,'portal_legacy','aprobado',
    uid,uid,now(),now()
  ) returning id into link_id;

  return jsonb_build_object(
    'ok',true,'existing',false,'family_member_id',member_id,'link_id',link_id,
    'patient_record_id',resolved_patient_record_id,'patient_id',cp.id,'unit_id',resolved_unit_id,
    'patient_name',patient_name,'birth_date',birth_date,'sex',sex_value,'curp',curp_value,'folio',resolved_folio
  );
end;
$$;

revoke all on function public.family_app_add_from_portal(text,text,text) from public,anon;
grant execute on function public.family_app_add_from_portal(text,text,text) to authenticated;

create or replace function public.family_member_update_portal_profile(
  p_family_member_id uuid,p_patch jsonb
) returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  uid uuid:=auth.uid();
  fm public.family_members%rowtype;
  fl public.family_links%rowtype;
  fa public.family_portal_access%rowtype;
  pr public.sync_records%rowtype;
  allowed jsonb:='{}'::jsonb;
  merged jsonb;
  k text;
  allowed_keys text[]:=array[
    'addressStreet','addressExt','addressInt','addressNeighborhood','addressPostalCode',
    'addressMunicipality','addressState','phone','whatsappConsent','whatsappConsentUpdatedAt',
    'whatsappConsentSource','indigenousRecognition','bloodType','familyDataChangeRequest',
    'patientPhoto','patientPhotoConsent','patientPhotoUpdatedAt'
  ];
begin
  if uid is null then return jsonb_build_object('ok',false,'error','not_authenticated'); end if;
  select m.* into fm from public.family_members m join public.family_accounts a on a.id=m.family_account_id
  where m.id=p_family_member_id and a.user_id=uid limit 1;
  if not found then return jsonb_build_object('ok',false,'error','member_not_found'); end if;

  select l.* into fl from public.family_links l
  where l.family_member_id=fm.id and l.status='aprobado'
  order by l.approved_at desc nulls last,l.requested_at desc limit 1;
  if not found then return jsonb_build_object('ok',false,'error','member_not_linked'); end if;

  foreach k in array allowed_keys loop
    if p_patch ? k then allowed:=allowed||jsonb_build_object(k,p_patch->k); end if;
  end loop;

  select a.* into fa from public.family_portal_access a
  where a.unit_id=fl.unit_id and a.patient_record_id=fl.patient_record_id
  order by a.updated_at desc limit 1 for update;
  if found then
    merged:=coalesce(fa.profile,'{}'::jsonb)||allowed;
    update public.family_portal_access set profile=merged,updated_at=now()
    where unit_id=fa.unit_id and patient_record_id=fa.patient_record_id;
  end if;

  select r.* into pr from public.sync_records r
  where r.unit_id=fl.unit_id and r.entity='patients' and r.record_id=fl.patient_record_id and r.deleted=false
  limit 1 for update;
  if found then
    update public.sync_records
    set payload=coalesce(pr.payload,'{}'::jsonb)||allowed,version=pr.version+1,
        updated_at=now(),updated_by=uid,device_id='vat-familias'
    where unit_id=pr.unit_id and entity='patients' and record_id=pr.record_id;
  end if;

  return jsonb_build_object('ok',true,'updated_at',now(),'fields',allowed);
end;
$$;

revoke all on function public.family_member_update_portal_profile(uuid,jsonb) from public,anon;
grant execute on function public.family_member_update_portal_profile(uuid,jsonb) to authenticated;
