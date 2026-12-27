-- Exact existing function definitions, read from schema metadata; synthetic database only.
CREATE OR REPLACE FUNCTION public.apply_sync_patient(p_unit_id uuid, p_record_id text, p_payload jsonb, p_deleted boolean, p_version bigint, p_user_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_patient public.patients%rowtype;
  v_patient_id uuid;
  v_curp text;
  v_birth_date date;
  v_global_key text;
  v_registered_at timestamptz;
  v_origin_unit uuid;
begin
  if p_unit_id is null or nullif(trim(p_record_id),'') is null then
    raise exception 'Paciente sincronizado sin unidad o identificador local';
  end if;

  v_curp:=nullif(upper(trim(coalesce(p_payload->>'curp',''))),'');
  v_global_key:=coalesce(
    nullif(trim(p_payload->>'globalPatientId'),''),
    nullif(trim(p_payload->>'global_patient_key'),''),
    nullif(trim(p_payload->>'_syncId'),''),
    p_record_id
  );

  begin
    v_birth_date:=case
      when coalesce(p_payload->>'birth','') ~ '^\d{4}-\d{2}-\d{2}$' then (p_payload->>'birth')::date
      when coalesce(p_payload->>'birthDate','') ~ '^\d{4}-\d{2}-\d{2}$' then (p_payload->>'birthDate')::date
      else null end;
  exception when others then v_birth_date:=null; end;

  begin
    v_registered_at:=nullif(p_payload->>'registeredAt','')::timestamptz;
  exception when others then v_registered_at:=null; end;

  -- Identidad global: local_id/global key/CURP se buscan sin filtrar por unidad.
  select p.* into v_patient
  from public.patients p
  where coalesce(p.deleted,false)=false
    and (
      p.local_id=p_record_id
      or (v_global_key is not null and p.global_patient_key=v_global_key)
      or (v_curp is not null and upper(coalesce(p.curp,''))=v_curp)
    )
  order by
    case when p.local_id=p_record_id then 0 when p.global_patient_key=v_global_key then 1 else 2 end,
    p.created_at
  limit 1;

  if found then
    v_patient_id:=v_patient.id;
    v_origin_unit:=coalesce(v_patient.registered_unit_id,v_patient.unit_id);

    -- Una unidad distinta puede ATENDER/VACUNAR al paciente, pero no materializar otra copia
    -- ni sobrescribir silenciosamente su identidad demográfica por sincronización técnica.
    if v_origin_unit is distinct from p_unit_id then
      return v_patient_id;
    end if;

    update public.patients p set
      global_patient_key=coalesce(nullif(p.global_patient_key,''),v_global_key,p_record_id),
      registered_unit_id=coalesce(p.registered_unit_id,p.unit_id,p_unit_id),
      registered_by=coalesce(p.registered_by,p.created_by,p_user_id),
      registered_at=coalesce(p.registered_at,p.created_at,v_registered_at,now()),
      curp=coalesce(v_curp,p.curp),
      first_name=coalesce(nullif(trim(p_payload->>'name'),''),nullif(trim(p_payload->>'first_name'),''),p.first_name),
      paternal_surname=coalesce(nullif(trim(coalesce(p_payload->>'pat',p_payload->>'paternal_surname','')),''),p.paternal_surname),
      maternal_surname=coalesce(nullif(trim(coalesce(p_payload->>'mat',p_payload->>'maternal_surname','')),''),p.maternal_surname),
      birth_date=coalesce(v_birth_date,p.birth_date),
      sex=coalesce(nullif(trim(p_payload->>'sex'),''),p.sex),
      mother_or_guardian_name=coalesce(nullif(trim(coalesce(p_payload->>'motherName',p_payload->>'guardian',p_payload->>'mother_or_guardian_name','')),''),p.mother_or_guardian_name),
      phone=coalesce(nullif(trim(p_payload->>'phone'),''),p.phone),
      address=case when jsonb_typeof(p_payload->'address')='object' then p_payload->'address' else p.address end,
      clinical_data=coalesce(p.clinical_data,'{}'::jsonb) || coalesce(p_payload,'{}'::jsonb)
        || jsonb_build_object(
             'globalPatientId',coalesce(nullif(p.global_patient_key,''),v_global_key,p_record_id),
             'registeredUnitId',coalesce(p.registered_unit_id,p.unit_id,p_unit_id)::text,
             'registeredBy',coalesce(p.registered_by,p.created_by,p_user_id)::text,
             'registeredAt',coalesce(p.registered_at,p.created_at,v_registered_at,now())::text
           ),
      deleted=coalesce(p_deleted,false),
      version=greatest(coalesce(p_version,p.version),p.version),
      updated_by=p_user_id,
      updated_at=now()
    where p.id=v_patient_id;

    return v_patient_id;
  end if;

  -- Alta genuinamente nueva: la unidad que está creando el registro es la registradora original.
  insert into public.patients(
    unit_id,local_id,global_patient_key,registered_unit_id,registered_by,registered_at,
    curp,first_name,paternal_surname,maternal_surname,birth_date,sex,mother_or_guardian_name,phone,
    address,clinical_data,deleted,version,created_by,updated_by,updated_at
  ) values (
    p_unit_id,p_record_id,coalesce(v_global_key,p_record_id),p_unit_id,p_user_id,coalesce(v_registered_at,now()),
    v_curp,
    coalesce(nullif(trim(p_payload->>'name'),''),nullif(trim(p_payload->>'first_name'),''),'SIN NOMBRE'),
    nullif(trim(coalesce(p_payload->>'pat',p_payload->>'paternal_surname','')),''),
    nullif(trim(coalesce(p_payload->>'mat',p_payload->>'maternal_surname','')),''),
    v_birth_date,nullif(trim(coalesce(p_payload->>'sex','')),''),
    nullif(trim(coalesce(p_payload->>'motherName',p_payload->>'guardian',p_payload->>'mother_or_guardian_name','')),''),
    nullif(trim(coalesce(p_payload->>'phone','')),''),
    case when jsonb_typeof(p_payload->'address')='object' then p_payload->'address' else '{}'::jsonb end,
    coalesce(p_payload,'{}'::jsonb)
      || jsonb_build_object(
           'globalPatientId',coalesce(v_global_key,p_record_id),
           'registeredUnitId',p_unit_id::text,
           'registeredBy',p_user_id::text,
           'registeredAt',coalesce(v_registered_at,now())::text
         ),
    coalesce(p_deleted,false),greatest(coalesce(p_version,1),1),p_user_id,p_user_id,now()
  ) returning id into v_patient_id;

  return v_patient_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.get_unit_snapshot()
 RETURNS TABLE(revision bigint, payload jsonb, updated_at timestamp with time zone, device_id text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_unit uuid;
begin
  v_unit:=public.current_user_unit_id();
  if v_unit is null then raise exception 'Usuario sin unidad activa'; end if;
  return query select s.revision,s.payload,s.updated_at,s.device_id from public.unit_snapshots s where s.unit_id=v_unit;
end $function$
;

CREATE OR REPLACE FUNCTION public.push_unit_snapshot(p_expected_revision bigint, p_payload jsonb, p_device_id text)
 RETURNS TABLE(ok boolean, new_revision bigint, current_revision bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_unit uuid; v_current bigint;
begin
  v_unit:=public.current_user_unit_id();
  if v_unit is null or not public.can_write_unit(v_unit) then raise exception 'Perfil sin permiso de escritura'; end if;
  perform pg_advisory_xact_lock(hashtext(v_unit::text));
  select revision into v_current from public.unit_snapshots where unit_id=v_unit;
  if not found then
    if coalesce(p_expected_revision,0)<>0 then return query select false,0::bigint,0::bigint; return; end if;
    insert into public.unit_snapshots(unit_id,revision,payload,updated_by,device_id) values(v_unit,1,p_payload,auth.uid(),p_device_id);
    insert into public.audit_log(unit_id,user_id,action,entity,entity_id,details,device_id) values(v_unit,auth.uid(),'snapshot_push','unit_snapshot',v_unit::text,jsonb_build_object('revision',1),p_device_id);
    return query select true,1::bigint,0::bigint; return;
  end if;
  if v_current<>coalesce(p_expected_revision,0) then return query select false,v_current,v_current; return; end if;
  update public.unit_snapshots set revision=v_current+1,payload=p_payload,updated_at=now(),updated_by=auth.uid(),device_id=p_device_id where unit_id=v_unit;
  insert into public.audit_log(unit_id,user_id,action,entity,entity_id,details,device_id) values(v_unit,auth.uid(),'snapshot_push','unit_snapshot',v_unit::text,jsonb_build_object('revision',v_current+1),p_device_id);
  return query select true,v_current+1,v_current;
end $function$
;

CREATE OR REPLACE FUNCTION public.sync_pull_records(p_since timestamp with time zone DEFAULT '1970-01-01 00:00:00+00'::timestamp with time zone)
 RETURNS TABLE(entity text, record_id text, payload jsonb, deleted boolean, version bigint, updated_at timestamp with time zone, device_id text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select
    r.entity,
    r.record_id,
    r.payload,
    r.deleted,
    r.version,
    r.updated_at,
    r.device_id
  from public.sync_records as r
  where r.unit_id = public.current_user_unit_id()
    and public.current_user_active()
    and r.updated_at > coalesce(p_since, '1970-01-01'::timestamptz)
  order by r.updated_at asc
  limit 5000;
$function$
;

CREATE OR REPLACE FUNCTION public.sync_push_records(p_records jsonb)
 RETURNS TABLE(op_id text, entity text, record_id text, ok boolean, reason text, new_version bigint, updated_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  item jsonb;
  u uuid;
  target_unit uuid;
  canonical_patient public.patients%rowtype;
  current_row public.sync_records%rowtype;
  next_version bigint;
  is_deleted boolean;
  entity_name text;
  record_key text;
  global_key text;
  curp_key text;
begin
  u:=public.current_user_unit_id();
  if auth.uid() is null or u is null or not public.current_user_active() then
    raise exception 'Usuario sin unidad activa';
  end if;

  for item in select value from jsonb_array_elements(coalesce(p_records,'[]'::jsonb)) loop
    entity_name:=item->>'entity';
    record_key:=item->>'record_id';

    if not (entity_name in (
      'patients','vaccinations','inventory','appointments','stockAdjustments','monthClosures',
      'coldChainTemperatures','coldChainMaintenance','coldChainConfigs',
      'openVials','vialDisposals','openVialAudit','coldChainIncidents',
      'coldChainShiftAssignments','coldChainNotificationLog','pushSubscriptions'
    )) then
      return query select item->>'op_id',entity_name,record_key,false,'Entidad no permitida',null::bigint,null::timestamptz;
      continue;
    end if;

    target_unit:=u;

    -- PATIENTS: resolver primero la identidad GLOBAL, sin usar unidad como parte de la identidad.
    if entity_name='patients' then
      global_key:=coalesce(
        nullif(trim(item->'payload'->>'globalPatientId'),''),
        nullif(trim(item->'payload'->>'global_patient_key'),''),
        nullif(trim(item->'payload'->>'_syncId'),''),
        record_key
      );
      curp_key:=nullif(upper(trim(coalesce(item->'payload'->>'curp',''))),'');

      select p.* into canonical_patient
      from public.patients p
      where coalesce(p.deleted,false)=false
        and (
          p.local_id=record_key
          or (global_key is not null and p.global_patient_key=global_key)
          or (curp_key is not null and upper(coalesce(p.curp,''))=curp_key)
        )
      order by case when p.local_id=record_key then 0 when p.global_patient_key=global_key then 1 else 2 end,p.created_at
      limit 1;

      if found then
        target_unit:=coalesce(canonical_patient.registered_unit_id,canonical_patient.unit_id);

        -- Otra unidad puede aplicar vacunas al paciente, pero no debe re-subir su ficha como alta propia.
        if target_unit is distinct from u then
          insert into public.audit_log(unit_id,user_id,action,entity,entity_id,details)
          values(u,auth.uid(),'patient_cross_unit_sync_blocked','patients',record_key,
                 jsonb_build_object('canonical_patient_id',canonical_patient.id,'registered_unit_id',target_unit,'attempted_unit_id',u));
          return query select item->>'op_id',entity_name,record_key,false,'patient_global_reference_not_patient_copy',canonical_patient.version,canonical_patient.updated_at;
          continue;
        end if;
      else
        -- Primera alta real: nace en la unidad activa.
        target_unit:=u;
      end if;
    end if;

    select r.* into current_row
    from public.sync_records r
    where r.unit_id=target_unit and r.entity=entity_name and r.record_id=record_key
    for update;

    if found and current_row.version<>coalesce((item->>'base_version')::bigint,0) then
      return query select item->>'op_id',entity_name,record_key,false,'version_conflict',current_row.version,current_row.updated_at;
      continue;
    end if;

    next_version:=case when found then current_row.version+1 else 1 end;
    is_deleted:=coalesce((item->>'deleted')::boolean,false);

    insert into public.sync_records(unit_id,entity,record_id,payload,deleted,version,updated_at,updated_by,device_id)
    values(target_unit,entity_name,record_key,coalesce(item->'payload','{}'::jsonb),is_deleted,next_version,now(),auth.uid(),item->>'device_id')
    on conflict on constraint sync_records_pkey
    do update set payload=excluded.payload,deleted=excluded.deleted,version=excluded.version,updated_at=excluded.updated_at,updated_by=excluded.updated_by,device_id=excluded.device_id;

    if entity_name='patients' then
      perform public.apply_sync_patient(target_unit,record_key,coalesce(item->'payload','{}'::jsonb),is_deleted,next_version,auth.uid());
    end if;

    insert into public.audit_log(unit_id,user_id,action,entity,entity_id,details)
    values(u,auth.uid(),'sync_upsert',entity_name,record_key,
      jsonb_build_object('version',next_version,'deleted',is_deleted,'device_id',item->>'device_id','client_origin',item->>'origin','storage_unit_id',target_unit));

    return query select item->>'op_id',entity_name,record_key,true,null::text,next_version,now();
  end loop;
end;
$function$
;

