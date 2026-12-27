/* Consulta clínica nacional: sin caché persistente, sin escritura de expedientes y sin DEMO. */
(function(root){
'use strict';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const identity=(curp,birth)=>{const c=String(curp||'').trim().toUpperCase(),b=String(birth||'');if(!/^[A-Z0-9]{18}$/.test(c)||!/^\d{4}-\d{2}-\d{2}$/.test(b)||Number.isNaN(Date.parse(b))||new Date(b+'T00:00:00Z').toISOString().slice(0,10)!==b)throw Error('Ingresa CURP completa y fecha de nacimiento válida.');return {p_curp:c,p_birth:b}};
// Only identical explicit IDs in the same unit can be joined; ambiguous rows remain visible.
function reconcileHistory(structured,synced=[]){
 const rows=[],byID=new Map(),bySignature=new Map();
 const signature=v=>JSON.stringify([v.unit_id,v.vaccine_code,v.dose_code,v.application_date,v.lot_number]);
 for(const [source,records] of [['Registro estructurado',structured],['Registro sincronizado',synced]]){
  for(const v of records){
   const row={id:v.id,unit_id:v.unit_id,unit_name:v.unit_name,vaccine_code:v.vaccine_code,dose_code:v.dose_code,application_date:v.application_date,lot_number:v.lot_number,source};
   const key=row.unit_id&&row.id?JSON.stringify([row.unit_id,row.id]):null;
   const existing=key&&byID.get(key),sig=signature(row);
   if(existing&&signature(existing)===sig){existing.source='Ambas fuentes';continue}
   if(existing){existing.warning='Conflicto de datos';row.warning='Conflicto de datos'}
   const comparable=row.unit_id&&row.vaccine_code&&row.dose_code&&row.application_date&&row.lot_number;
   const similar=comparable&&bySignature.get(sig);
   if(similar){similar.warning=similar.warning||'Posible duplicado';row.warning=row.warning||'Posible duplicado'}
   if(key&&!existing)byID.set(key,row);
   if(comparable&&!similar)bySignature.set(sig,row);
   rows.push(row);
  }
 }
 return rows.sort((a,b)=>String(b.application_date||'').localeCompare(String(a.application_date||'')));
}
// Reuse the existing evidence-only engine without injecting a patient into native data.
function cartillaEvidence(record,on,history,engine){
 if(!history?.stages||!engine?.evaluate)return null;
 const patient={birth:record.patient.birth_date,id:record.patient.id};
 const stages=history.stages(patient.birth,on);
 if(!stages.length)return null;
 const validDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(String(d))&&Number.isFinite(Date.parse(d))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
 const rows=record.vaccinations.filter(v=>!v.warning&&v.vaccine_code&&v.dose_code&&validDate(v.application_date)&&v.application_date>=patient.birth&&v.application_date<=on);
 const evidence=engine.evaluate(patient,rows.map(v=>({id:v.id,vaccine:v.vaccine_code,dose:v.dose_code,date:v.application_date,lot:v.lot_number})),on,stages);
 if(!evidence)return null;
 // Show positive documentary dates only. No complete badge, risk advice or prescription.
 return {excluded:record.vaccinations.length-rows.length,stages:(evidence.stageReports||[]).map(s=>({label:s.label,active:s.active,groups:(s.groups||[]).filter(g=>g.dates?.length).map(g=>({label:g.label,dates:g.dates}))}))};
}
function createClient({rpc,context,clock=()=>Date.now()}){
 let generation=0,active=null;
 function close(){generation++;active=null}
 function scope(){const c=context();if(!c)throw Error('Sesión en línea de unidad autorizada requerida.');return c}
 function current(){if(!active)return null;try{if(scope()!==active.scope||clock()>=active.expires){close();return null}}catch(_){close();return null}return active}
 async function call(name,args,key,gen){const result=await rpc(name,args);if(gen!==generation||scope()!==key)throw Error('Consulta cerrada o sesión cambiada.');return result}
 async function find(curp,birth,checked){
  close();const key=scope(),gen=generation;
  if(checked!==true)throw Error('Confirma identidad y atención presencial.');
  const found=await call('vat_national_find',{...identity(curp,birth),p_identity_checked:true},key,gen);
  if(found?.available!==true||!UUID.test(found.encounter_id||''))return false;
  active={id:found.encounter_id,scope:key,expires:clock()+20*60000};
  return true;
 }
 async function read(){
  const a=current();if(!a)throw Error('Consulta cerrada.');
  const gen=generation;
  try{
   const result=await call('vat_national_record',{p_encounter:a.id},a.scope,gen);
   if(!current()||!UUID.test(result?.patient?.id||'')||!Array.isArray(result.vaccinations))throw Error('Respuesta clínica inválida.');
   const p=result.patient;
   return {patient:{id:p.id,first_name:p.first_name,paternal_surname:p.paternal_surname,maternal_surname:p.maternal_surname,birth_date:p.birth_date,sex:p.sex,origin_unit_name:p.origin_unit_name},vaccinations:reconcileHistory(result.vaccinations,Array.isArray(result.sync_vaccinations)?result.sync_vaccinations:[]),history_complete:false};
  }catch(e){if(gen===generation)close();throw e}
 }
 async function check(){const a=current();if(!a)return false;const gen=generation;try{if(await call('vat_national_check',{p_encounter:a.id},a.scope,gen)!==true)throw Error('Autorización no vigente.');return !!current()}catch(_){if(gen===generation)close();return false}}
 async function consent(curp,birth,granted,evidence,representative,checked){
  if(checked!==true||typeof granted!=='boolean'||!['titular','representante_legal'].includes(representative)||!/^[A-Za-z0-9_-]{12,100}$/.test(evidence||''))throw Error('Verifica la identidad, representación y referencia de evidencia.');
  close();const key=scope(),gen=generation;
  return await call('vat_national_consent_by_identity',{...identity(curp,birth),p_granted:granted,p_notice:'vat-national-draft-1',p_evidence:evidence,p_representative:representative},key,gen);
 }
 return {find,read,check,consent,close,active:()=>!!current()};
}
if(typeof module==='object'&&module.exports){module.exports={createClient,identity,reconcileHistory,cartillaEvidence};return}
if(!root.document)return;
const doc=root.document;
function context(){
 const u=root.VATIdentity?.current?.(),c=root.VATUnitContext;
 if(!navigator.onLine||!u||!c?.ready?.()||!root.VATCloud?.configured?.()||doc.getElementById('app')?.classList.contains('hidden'))return '';
 const unit=String(c.currentUnit?.()||'');if(!unit||String(c.identityUnit?.(u)||'')!==unit||!u.id)return '';
 return String(u.id)+'|'+unit;
}
const client=createClient({context,rpc:async(name,args)=>{const c=await root.VATCloud.getClient();const {data,error}=await c.rpc(name,args);if(error)throw Error('El servidor no autorizó o no pudo completar la operación.');return data}});
let panel=null,timer=0,busy=false;
const el=(tag,text)=>{const n=doc.createElement(tag);if(text!=null)n.textContent=text;return n};
function clear(){client.close();if(timer)clearInterval(timer);timer=0;if(panel){panel.remove();panel=null}busy=false;}
function open(){
 if(panel||!context())return;
 const scope=context(),p=el('dialog');panel=p;
 p.style.cssText='width:min(94vw,760px);max-height:88vh;overflow:auto;border:1px solid #cbd5e1;border-radius:16px;padding:18px;color:#17354c;background:white';
 const close=el('button','Cerrar');close.className='btn secondary';close.type='button';close.onclick=()=>{p.close();clear()};
 p.append(close,el('h2','Consulta nacional de vacunación'),el('p','Busca un expediente individual con autorización vigente. No se copia al padrón de tu unidad.'));
 const form=el('form');form.style.cssText='display:grid;gap:10px';
 function field(label,type){const l=el('label',label),i=el('input');i.type=type;i.required=true;i.autocomplete='off';i.style.width='100%';l.append(i);form.append(l);return i}
 const curp=field('CURP completa','text');curp.maxLength=18;curp.autocapitalize='characters';
 const birth=field('Fecha de nacimiento','date');
 const label=el('label'),checked=el('input');checked.type='checkbox';label.append(checked,doc.createTextNode(' Confirmo la identidad y la atención presencial.'));form.append(label);
 const search=el('button','Consultar expediente');search.className='btn primary';search.type='submit';form.append(search);
 const status=el('p');status.setAttribute('role','status');const result=el('section');
 p.append(form,status,result);
 const consent=el('details');consent.append(el('summary','Registrar o revocar consentimiento · unidad de origen'),el('p','Solo después de verificar el documento de consentimiento y la representación. Usa la referencia interna de evidencia, no nombres, fotografías ni datos de documentos.'));
 const evidence=el('input');evidence.placeholder='Referencia interna de evidencia';evidence.maxLength=100;evidence.autocomplete='off';
 const representative=el('select');representative.append(new Option('Titular','titular'),new Option('Representante legal','representante_legal'));
 const actions=el('div');const grant=el('button','Registrar autorización'),revoke=el('button','Revocar autorización');grant.className='btn primary';revoke.className='btn secondary';actions.append(grant,revoke);consent.append(evidence,representative,actions);p.append(consent);
 function reset(message){client.close();result.replaceChildren();status.textContent=message;curp.value='';birth.value='';evidence.value='';checked.checked=false;}
 function valid(){return panel===p&&scope===context()}
 async function work(fn){if(busy||!valid())return;busy=true;search.disabled=grant.disabled=revoke.disabled=true;result.replaceChildren();status.textContent='Verificando autorización…';try{await fn()}catch(e){if(valid())reset(e.message||'No disponible.')}finally{if(panel===p){busy=false;search.disabled=grant.disabled=revoke.disabled=false}}}
 function display(record){
  const pt=record.patient;result.replaceChildren(el('h3',[pt.first_name,pt.paternal_surname,pt.maternal_surname].filter(Boolean).join(' ')),el('p','Nacimiento: '+(pt.birth_date||'No informado')+' · Sexo: '+(pt.sex||'No informado')),el('p','Unidad de origen: '+(pt.origin_unit_name||'No informada')),el('p','Historial documental preliminar. No acredita un esquema completo ni habilita vacunación interunidad.'));
  try{
   const d=new Date(),on=new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
   const card=cartillaEvidence(record,on,root.VATBetaHistory,root.VATBetaLifetimeClinical);
   if(card){
    const box=el('details');box.open=true;box.append(el('summary','Cartillas por etapa · evidencia documental'),el('p','Fechas reconocidas por el motor de antecedentes. No acredita esquema completo ni recomienda aplicaciones sin revisión profesional.'));
    if(card.excluded)box.append(el('p',card.excluded+' registro(s) excluidos de la evaluación por conflicto, duplicidad o dato incompleto. Se conservan en el historial.'));
    for(const stage of card.stages){const part=el('details');part.open=stage.active;part.style.cssText='border:1px solid #cbd5e1;border-radius:10px;margin:8px 0;padding:10px';part.append(el('summary',stage.label+(stage.active?' · etapa actual':' · antecedente')));if(!stage.groups.length)part.append(el('p','Sin fechas reconocidas; confirmar cartilla original.'));for(const g of stage.groups){part.append(el('strong',g.label),el('p',g.dates.join(' · ')))}box.append(part)}result.append(box);
   }
  }catch(_){result.append(el('p','No fue posible organizar la evidencia por etapa. Consulta el historial documental.'))}
  const groups=new Map();for(const v of record.vaccinations){const k=v.vaccine_code||'Biológico no identificado';if(!groups.has(k))groups.set(k,[]);groups.get(k).push(v)}
  const history=el('details');history.open=true;history.append(el('summary','Historial de vacunación por biológico ('+record.vaccinations.length+' registros)'));
  if(!groups.size)history.append(el('p','Sin registros identificados. No significa que el paciente no esté vacunado.'));
  for(const [vaccine,records] of [...groups].sort(([a],[b])=>a.localeCompare(b))){
   const group=el('details');group.style.cssText='border:1px solid #cbd5e1;border-radius:10px;padding:10px;margin:8px 0';group.append(el('summary',vaccine+' · '+records.length+' registro(s)'));
   for(const v of records){const item=el('div');item.style.cssText='padding:10px 0;border-bottom:1px solid #e2e8f0';item.append(el('strong','Dosis '+(v.dose_code||'—')+' · '+(v.application_date||'Fecha no informada')),el('div','Lote: '+(v.lot_number||'—')+' · '+(v.unit_name||'Unidad no informada')),el('small',v.source));if(v.warning){const warning=el('p',v.warning+' — requiere revisión');warning.style.color='#92400e';item.append(warning)}group.append(item)}
   history.append(group);
  }
  result.append(history);

 }
 form.onsubmit=e=>{e.preventDefault();work(async()=>{if(!await client.find(curp.value,birth.value,checked.checked)){if(valid())reset('No hay una consulta autorizada disponible. Verifica identidad y consentimiento con la unidad de origen.');return}const data=await client.read();if(valid()){display(data);status.textContent='Consulta autorizada temporalmente.';curp.value='';birth.value='';checked.checked=false}})};
 grant.onclick=()=>work(async()=>{const ok=await client.consent(curp.value,birth.value,true,evidence.value,representative.value,checked.checked);if(valid())reset(ok===true?'Autorización registrada por la unidad de origen.':'No se pudo confirmar la autorización.')});
 revoke.onclick=()=>work(async()=>{const ok=await client.consent(curp.value,birth.value,false,evidence.value,representative.value,checked.checked);if(valid())reset(ok===false?'Autorización revocada.':'No se pudo confirmar la revocación.')});
 p.addEventListener('close',()=>{if(panel===p)clear()},{once:true});doc.body.append(p);p.showModal();
 timer=setInterval(async()=>{if(!valid()){clear();return}if(client.active()&&!busy&&!await client.check()&&valid())reset('La autorización terminó o fue revocada.');else if(!client.active()&&result.childNodes.length&&valid())reset('La autorización terminó.');},10000);
}
function install(){const search=doc.getElementById('pSearch');const parent=search?.parentElement;if(!parent||parent.querySelector('#vatNationalEntry'))return;const b=el('button','Consulta nacional');b.id='vatNationalEntry';b.type='button';b.className='btn secondary';b.onclick=open;parent.append(b)}
let pending=false;new MutationObserver(()=>{if(pending)return;pending=true;queueMicrotask(()=>{pending=false;install();if(panel&&!context())clear()})}).observe(doc.body,{childList:true,subtree:true});
root.addEventListener('offline',clear);root.addEventListener('pagehide',clear);doc.addEventListener('visibilitychange',()=>{if(doc.hidden)clear()});install();
})(typeof window==='undefined'?globalThis:window);
