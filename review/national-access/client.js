/* Consulta clínica nacional: sin caché persistente, sin escritura de expedientes y sin DEMO. */
(function(root){
'use strict';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const identity=(curp,birth)=>{const c=String(curp||'').trim().toUpperCase(),b=String(birth||'');if(!/^[A-Z0-9]{18}$/.test(c)||!/^\d{4}-\d{2}-\d{2}$/.test(b)||Number.isNaN(Date.parse(b))||new Date(b+'T00:00:00Z').toISOString().slice(0,10)!==b)throw Error('Ingresa CURP completa y fecha de nacimiento válida.');return {p_curp:c,p_birth:b}};
const ONSITE_VERSION='vat-onsite-draft-1';
const ONSITE_NOTICE='Autorizo al profesional y a la unidad que me atienden a consultar mi expediente de vacunación nacional para esta atención. No autorizo el acceso indiscriminado ni la copia del expediente a otro padrón. Puedo revocar esta autorización. Esta autorización no sustituye el consentimiento para procedimientos clínicos.';
function validSignature(strokes){
 if(!Array.isArray(strokes)||strokes.length<1||strokes.length>32||JSON.stringify(strokes).length>65536)return false;
 let n=0,minx=10001,miny=10001,maxx=-1,maxy=-1;
 for(const stroke of strokes){if(!Array.isArray(stroke)||!stroke.length)return false;for(const point of stroke){
  if(!Array.isArray(point)||point.length!==2||point.some(v=>!Number.isInteger(v)||v<0||v>10000)||++n>1800)return false;
  const [x,y]=point;minx=Math.min(minx,x);maxx=Math.max(maxx,x);miny=Math.min(miny,y);maxy=Math.max(maxy,y);
 }}
 return n>=2&&(maxx-minx>=100||maxy-miny>=100);
}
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
// Native clinical preflight is read-only and consumes the national record, never local data.
function clinicalPreflight(record,option,vialId,engine,on){
 if(!engine?.gate||!engine?.family||!record?.patient?.id||!option?.lot)return {ok:false,errors:[{message:'Motor clínico o datos no disponibles.'}]};
 const family=engine.family(option.vaccine);
 if(!family)return {ok:false,errors:[{message:'Biológico sin equivalencia clínica reconocida.'}]};
 const relevant=record.vaccinations.filter(v=>engine.family(v.vaccine_code)===family);
 if(relevant.some(v=>v.warning||!/^\d{4}-\d{2}-\d{2}$/.test(v.application_date||'')||!v.dose_code))return {ok:false,errors:[{message:'Conciliar antecedentes de este biológico antes de registrar.'}]};
 const pt={id:record.patient.id,birth:record.patient.birth_date,sex:record.patient.sex};
 const records=relevant.map(v=>({patientId:pt.id,vaccine:v.vaccine_code,dose:v.dose_code,date:v.application_date}));
 const lot={...option.lot},row={mode:'current',vaccine:option.vaccine,dose:option.dose,route:option.route,site:option.site,date:on};
 const vials=(option.vials||[]).filter(v=>v.inventoryId===lot.id&&v.lot===lot.lot&&v.vaccine===lot.vaccine&&String(v.id)===String(vialId));
 const result=engine.gate({patient:pt,row,lot,batch:[row],records,vials,selectedVialId:vialId});
 if(result.units!==Number(option.stock_units))return {ok:false,errors:[{message:'Presentación o unidades no coinciden con la regla aprobada.'}]};
 return result;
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
 async function authorizeOnsite({requestId,curp,birth,checked,acknowledged,representative,signerName,mode,signature,paperChecked}){
  const id=identity(curp,birth),name=String(signerName||'').trim();
  if(!UUID.test(requestId||'')||checked!==true||acknowledged!==true||!['titular','representante_legal'].includes(representative)||name.length<3||name.length>160||!['pantalla','papel'].includes(mode))throw Error('Completa la identidad, representación y consentimiento.');
  if(mode==='pantalla'&&!validSignature(signature))throw Error('Se requiere una firma manuscrita.');
  if(mode==='papel'&&paperChecked!==true)throw Error('Verifica el original firmado en papel.');
  close();const key=scope(),gen=generation;
  const found=await call('vat_national_authorize_onsite',{p_request_id:requestId,...id,p_identity_checked:true,p_acknowledged:true,p_notice_version:ONSITE_VERSION,p_representative:representative,p_signer_name:name,p_mode:mode,p_signature:mode==='pantalla'?signature:null,p_paper_checked:mode==='papel'},key,gen);
  if(found?.available!==true||!UUID.test(found.encounter_id||'')||found.receipt_id!==requestId||!Number.isFinite(found.ttl_seconds)||found.ttl_seconds<=0)return null;
  active={id:found.encounter_id,scope:key,expires:clock()+Math.min(1200,found.ttl_seconds)*1000,receipt:found.receipt_id};
  return {receipt:found.receipt_id,expires_at:found.expires_at};
 }
 async function revokeOnsite(){
  const a=current();if(!a?.receipt)throw Error('No hay autorización presencial vigente.');
  const gen=generation;
  try{if(await call('vat_national_revoke_onsite',{p_receipt:a.receipt},a.scope,gen)!==true)throw Error('No se confirmó la revocación.');return true}
  finally{if(gen===generation)close()}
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
 async function clinicalOptions(){
  const a=current();if(!a)throw Error('Consulta cerrada.');const gen=generation;
  const r=await call('vat_national_clinical_options',{p_encounter:a.id},a.scope,gen);
  return current()&&r?.enabled===true&&Array.isArray(r.options)?r:{enabled:false,options:[]};
 }
 async function issueOrder(request,option,vial,review,consent,confirmed){
  const a=current();if(!a||!UUID.test(request||'')||!UUID.test(option?.policy_id||'')||confirmed!==true||!/^[-_A-Za-z0-9]{12,160}$/.test(review||'')||!/^[-_A-Za-z0-9]{12,160}$/.test(consent||''))throw Error('Completa la revisión clínica y consentimiento del procedimiento.');
  const gen=generation;
  const id=await call('vat_national_issue_order',{p_encounter:a.id,p_request:request,p_policy:option.policy_id,p_inventory:option.inventory_id,p_version:option.inventory_version,p_vial:vial?.id||null,p_vial_version:vial?.version??null,p_review:review,p_consent:consent,p_confirmed:true},a.scope,gen);
  if(id!==request||!current())throw Error('No se confirmó la orden.');return id;
 }
 async function captureOrders(){
  const a=current();if(!a)throw Error('Consulta cerrada.');
  const gen=generation;
  const r=await call('vat_national_capture_orders',{p_encounter:a.id},a.scope,gen);
  if(!current()||r?.enabled!==true||!Array.isArray(r.orders))return {enabled:false,orders:[]};
  return {enabled:true,orders:r.orders.filter(o=>UUID.test(o?.id||'')&&['vaccine','dose','route','site','product','lot'].every(k=>typeof o[k]==='string'&&o[k].length>0))};
 }
 async function commitOrder(order,applied){
  const a=current();if(!a||!UUID.test(order||'')||applied!==true)throw Error('Confirma la aplicación y la orden vigente.');
  const gen=generation;
  const saved=await call('vat_national_commit_order',{p_encounter:a.id,p_order:order,p_applied:true},a.scope,gen);
  if(saved!==order)throw Error('No se confirmó el registro. No repitas la aplicación; consulta el mismo folio.');
  return saved;
 }
 async function consent(curp,birth,granted,evidence,representative,checked){
  if(checked!==true||typeof granted!=='boolean'||!['titular','representante_legal'].includes(representative)||!/^[A-Za-z0-9_-]{12,100}$/.test(evidence||''))throw Error('Verifica la identidad, representación y referencia de evidencia.');
  close();const key=scope(),gen=generation;
  return await call('vat_national_consent_by_identity',{...identity(curp,birth),p_granted:granted,p_notice:'vat-national-draft-1',p_evidence:evidence,p_representative:representative},key,gen);
 }
 return {find,read,check,consent,authorizeOnsite,revokeOnsite,clinicalOptions,issueOrder,captureOrders,commitOrder,close,active:()=>!!current()};
}
if(typeof module==='object'&&module.exports){module.exports={createClient,identity,reconcileHistory,cartillaEvidence,clinicalPreflight,validSignature,ONSITE_NOTICE,ONSITE_VERSION};return}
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
function signaturePad(){
 const canvas=el('canvas');canvas.width=760;canvas.height=240;canvas.style.cssText='display:block;width:100%;height:150px;border:1px solid #94a3b8;border-radius:8px;background:#fff;touch-action:none';
 canvas.setAttribute('aria-label','Firma manuscrita con dedo, lápiz o ratón');
 const ctx=canvas.getContext('2d');ctx.lineWidth=3;ctx.strokeStyle='#17354c';ctx.lineCap='round';ctx.lineJoin='round';
 let strokes=[],stroke=null,pointer=null,total=0;
 function point(e){const r=canvas.getBoundingClientRect();return [Math.round(Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*10000),Math.round(Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))*10000)]}
 function draw(a,b){ctx.beginPath();ctx.moveTo(a[0]*canvas.width/10000,a[1]*canvas.height/10000);ctx.lineTo(b[0]*canvas.width/10000,b[1]*canvas.height/10000);ctx.stroke()}
 canvas.addEventListener('pointerdown',e=>{if(pointer!==null||strokes.length>=32||total>=1800)return;e.preventDefault();pointer=e.pointerId;canvas.setPointerCapture?.(pointer);stroke=[point(e)];strokes.push(stroke);total++});
 canvas.addEventListener('pointermove',e=>{if(e.pointerId!==pointer||!stroke||total>=1800)return;e.preventDefault();const q=point(e),last=stroke.at(-1);if(q[0]===last[0]&&q[1]===last[1])return;draw(last,q);stroke.push(q);total++});
 function end(e){if(e.pointerId===pointer){pointer=null;stroke=null}}
 for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,end);
 return {canvas,value:()=>JSON.parse(JSON.stringify(strokes)),clear:()=>{strokes=[];stroke=null;pointer=null;total=0;ctx.clearRect(0,0,canvas.width,canvas.height)}};
}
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
 const onsite=el('details');onsite.id='vatNationalOnsite';onsite.style.cssText='border:1px solid #cbd5e1;border-radius:12px;padding:12px;margin:10px 0';
 onsite.append(el('summary','Autorizar en esta unidad · sin cuenta de Familias'),el('h3','Consentimiento presencial'),el('p','Formato candidato, sujeto a validación institucional. La autorización es para una atención individual y caduca en 20 minutos.'),el('p',ONSITE_NOTICE));
 const signerLabel=el('label','Nombre completo de quien firma (titular o representante legal)'),signer=el('input');signer.maxLength=160;signer.autocomplete='off';signer.style.width='100%';signerLabel.append(signer);
 const repLabel=el('label','Firma en calidad de'),onsiteRep=el('select');onsiteRep.append(new Option('Titular','titular'),new Option('Representante legal','representante_legal'));repLabel.append(onsiteRep);
 const modeLabel=el('label','Medio de consentimiento'),mode=el('select');mode.append(new Option('Firma en pantalla','pantalla'),new Option('Documento firmado en papel','papel'));modeLabel.append(mode);
 const ackLabel=el('label'),ack=el('input');ack.type='checkbox';ackLabel.append(ack,doc.createTextNode(' La persona recibió la información, acepta la consulta y el profesional verificó identidad y, cuando procede, representación legal.'));
 const pad=signaturePad(),signbox=el('div'),erase=el('button','Borrar firma');erase.type='button';erase.className='btn secondary';erase.onclick=()=>pad.clear();signbox.append(el('p','Firma aquí con el dedo, lápiz o ratón.'),pad.canvas,erase);
 let requestId=null;const paperbox=el('div');paperbox.hidden=true;const folio=el('p'),print=el('button','Imprimir consentimiento para firma'),paperLabel=el('label'),paperChecked=el('input');print.type='button';print.className='btn secondary';paperChecked.type='checkbox';paperLabel.append(paperChecked,doc.createTextNode(' He verificado y resguardado el original firmado con este folio.'));paperbox.append(folio,print,paperLabel);
 const authorize=el('button','Firmar y consultar expediente');authorize.type='button';authorize.className='btn primary';onsite.append(signerLabel,repLabel,modeLabel,ackLabel,signbox,paperbox,authorize);
 const retract=el('button','Revocar autorización de esta atención');retract.type='button';retract.className='btn secondary';retract.hidden=true;
 p.insertBefore(onsite,status);p.insertBefore(retract,result);
 function ensureFolio(){if(!requestId){requestId=root.crypto.randomUUID();folio.textContent='Folio del documento: '+requestId}return requestId}
 function resetOnsite(){requestId=null;folio.textContent='';signer.value='';ack.checked=false;paperChecked.checked=false;pad.clear();onsiteRep.value='titular';mode.value='pantalla';signbox.hidden=false;paperbox.hidden=true;onsite.open=false;retract.hidden=true;authorize.textContent='Firmar y consultar expediente'}
 mode.onchange=()=>{pad.clear();paperChecked.checked=false;requestId=null;signbox.hidden=mode.value!=='pantalla';paperbox.hidden=mode.value!=='papel';authorize.textContent=mode.value==='papel'?'Registrar documento y consultar expediente':'Firmar y consultar expediente';if(mode.value==='papel')ensureFolio()};
 // Changing identity or signer invalidates the prior form and its folio.
 for(const field of [curp,birth,signer,onsiteRep])field.addEventListener('change',()=>{requestId=null;pad.clear();paperChecked.checked=false;if(mode.value==='papel')ensureFolio()});
 print.onclick=()=>{
  try{const id=identity(curp.value,birth.value);if(!checked.checked||signer.value.trim().length<3)throw Error('Completa la identidad y el nombre de quien firma.');
   const ref=ensureFolio(),w=root.open('','_blank');if(!w)throw Error('Permite ventanas emergentes para imprimir.');w.opener=null;
   const d=w.document;d.title='Consentimiento presencial · VAT';const make=(tag,value)=>{const node=d.createElement(tag);node.textContent=value;return node};
   const st=d.createElement('style');st.textContent='body{font:16px system-ui,sans-serif;max-width:760px;margin:40px auto;padding:24px;line-height:1.6;color:#172c3d}h1{font-size:24px}p{margin:14px 0}@media print{body{margin:0}}';d.head.append(st);
   d.body.replaceChildren(make('h1','Vacunas a Tiempo · Consentimiento presencial'),make('p','Formato candidato sujeto a validación institucional.'),make('p','Folio: '+ref+' · Versión '+ONSITE_VERSION),make('p','CURP proporcionada: '+id.p_curp+' · Nacimiento: '+id.p_birth),make('p','Nombre de quien firma: '+signer.value.trim()+' · '+(onsiteRep.value==='titular'?'Titular':'Representante legal')),make('p','Unidad / profesional: '+(root.VATUnitContext?.currentUnit?.()||'')+' / '+(root.VATIdentity?.current?.()?.name||root.VATIdentity?.current?.()?.id||'')),make('p','Fecha: '+new Date().toLocaleString('es-MX')),make('p',ONSITE_NOTICE),make('p','Firma de la persona titular o representante: __________________________'),make('p','Nombre y firma del profesional que verifica: __________________________'),make('p','Resguardar el original firmado con este folio. No constituye consentimiento para procedimientos clínicos.'));
   w.focus();w.print();
  }catch(e){status.textContent=e.message}
 };
 const consent=el('details');consent.append(el('summary','Registrar o revocar consentimiento · unidad de origen'),el('p','Solo después de verificar el documento de consentimiento y la representación. Usa la referencia interna de evidencia, no nombres, fotografías ni datos de documentos.'));
 const evidence=el('input');evidence.placeholder='Referencia interna de evidencia';evidence.maxLength=100;evidence.autocomplete='off';
 const representative=el('select');representative.append(new Option('Titular','titular'),new Option('Representante legal','representante_legal'));
 const actions=el('div');const grant=el('button','Registrar autorización'),revoke=el('button','Revocar autorización');grant.className='btn primary';revoke.className='btn secondary';actions.append(grant,revoke);consent.append(evidence,representative,actions);p.append(consent);
 function reset(message){client.close();result.replaceChildren();status.textContent=message;curp.value='';birth.value='';evidence.value='';checked.checked=false;resetOnsite();}
 function valid(){return panel===p&&scope===context()}
 async function work(fn,preserve=false){if(busy||!valid())return;busy=true;const controls=[search,grant,revoke,authorize,retract,print,erase,curp,birth,checked,signer,onsiteRep,mode,ack,paperChecked,evidence,representative];for(const c of controls)c.disabled=true;pad.canvas.style.pointerEvents='none';result.replaceChildren();status.textContent='Verificando autorización…';try{await fn()}catch(e){if(valid()){if(preserve)status.textContent=e.message||'No disponible.';else reset(e.message||'No disponible.')}}finally{if(panel===p){busy=false;for(const c of controls)c.disabled=false;pad.canvas.style.pointerEvents=''}}}
 function display(record){
  const pt=record.patient;result.replaceChildren(el('h3',[pt.first_name,pt.paternal_surname,pt.maternal_surname].filter(Boolean).join(' ')),el('p','Nacimiento: '+(pt.birth_date||'No informado')+' · Sexo: '+(pt.sex||'No informado')),el('p','Unidad de origen: '+(pt.origin_unit_name||'No informada')),el('p','Historial documental preliminar. No acredita un esquema completo.'));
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
  // Never fall back to native local capture or invent an order when the service is unavailable.
  const block=el('details');block.append(el('summary','Registrar vacuna en esta unidad'),el('p','Solo órdenes clínicas ya revisadas y con consentimiento del procedimiento. El registro usa el lote y el frasco de esta unidad; no crea otra ficha.'));
  const msg=el('p'),list=el('div'),load=el('button','Consultar órdenes autorizadas');load.type='button';load.className='btn secondary';
  const prepare=el('button','Evaluar y preparar orden clínica');prepare.type='button';prepare.className='btn secondary';
  const preparation=el('div');block.append(prepare,preparation,load,msg,list);result.append(block);
  prepare.onclick=async()=>{
   if(!inView()||loading)return;loading=true;prepare.disabled=true;preparation.replaceChildren(el('p','Consultando reglas y lotes…'));
   try{
    const response=await client.clinicalOptions();if(!inView())return;preparation.replaceChildren();
    if(!response.enabled||!response.options.length){preparation.append(el('p','No hay reglas clínicas habilitadas para esta atención.'));return;}
    for(const opt of response.options){
     const box=el('details');box.append(el('summary',opt.vaccine+' · '+opt.dose+' · Lote '+opt.lot.lot),el('p',opt.route+' · '+opt.site+' · '+opt.stock_units+' unidad(es) de inventario'));
     const vial=el('select');vial.append(new Option('Seleccionar frasco abierto',''));for(const v of opt.vials||[])vial.append(new Option(v.id+' · '+v.remaining+' unidad(es)',v.id));if(Number(opt.lot.dosesPerVial)>1)box.append(vial);
     const review=el('input'),consent=el('input');for(const [input,label] of [[review,'Referencia de revisión clínica'],[consent,'Referencia de consentimiento del procedimiento']]){input.autocomplete='off';input.maxLength=160;const l=el('label',label);l.append(input);box.append(l)}
     const check=el('input');check.type='checkbox';const label=el('label');label.append(check,doc.createTextNode(' Revisé cartilla, antecedentes, contraindicaciones y advertencias; verifiqué consentimiento del procedimiento.'));
     const btn=el('button','Validar y emitir orden'),feedback=el('p');btn.type='button';btn.className='btn primary';box.append(label,btn,feedback);preparation.append(box);
     let request=null,lastKey='';
     btn.onclick=async()=>{
      if(loading||!inView()||!check.checked)return;loading=true;btn.disabled=true;
      try{
       const d=new Date(),on=new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
       const result=clinicalPreflight(record,opt,vial.value,root.VATClinicalSafety,on);
       if(!result.ok){feedback.textContent=(result.errors||[]).map(e=>e.message).join(' · ');return}
       const warnings=(result.warnings||[]).map(e=>e.message).join(' · ');
       if(warnings&&!root.confirm(warnings+' ¿Confirmas la revisión profesional?'))return;
       const key=JSON.stringify([vial.value,review.value,consent.value]);if(key!==lastKey){request=root.crypto.randomUUID();lastKey=key}
       await client.issueOrder(request,opt,(opt.vials||[]).find(v=>v.id===vial.value),review.value,consent.value,true);
       if(inView()){feedback.textContent='Orden registrada. Consulta el folio antes de registrar la aplicación.';btn.disabled=true;}
      }catch(_){if(inView())feedback.textContent='No fue posible emitir la orden. Verifica antecedentes, regla y lote.'}
      finally{loading=false;if(inView())btn.disabled=false}
     };
    }
   }catch(_){if(inView())preparation.replaceChildren(el('p','Evaluación no disponible.'))}finally{loading=false;if(inView())prepare.disabled=false}
  };
  let loading=false;
  const inView=()=>valid()&&client.active()&&block.isConnected;
  load.onclick=async()=>{
   if(loading||!inView())return;loading=true;load.disabled=true;list.replaceChildren();msg.textContent='Consultando…';
   try{
    const data=await client.captureOrders();if(!inView())return;
    msg.textContent=!data.enabled?'Captura interunidad aún no habilitada.':data.orders.length?'Selecciona únicamente la aplicación que ya realizaste.':'No hay órdenes autorizadas vigentes.';
    for(const o of data.orders){
     const item=el('div');item.style.cssText='border:1px solid #cbd5e1;border-radius:10px;padding:10px;margin:8px 0';
     item.append(el('strong',o.vaccine+' · '+o.dose),el('p',o.route+' · '+o.site+' · '+o.product),el('p','Lote: '+o.lot+' · Folio: '+o.id));
     const confirm=el('input');confirm.type='checkbox';const lab=el('label');lab.append(confirm,doc.createTextNode(' Confirmo que ya realicé esta aplicación según la orden clínica. No es una indicación para vacunar.'));
     const save=el('button','Registrar aplicación y descontar inventario');save.type='button';save.className='btn primary';save.disabled=true;confirm.onchange=()=>{save.disabled=!confirm.checked};
     save.onclick=async()=>{
      if(loading||!inView()||!confirm.checked)return;loading=true;load.disabled=true;for(const b of list.querySelectorAll('button,input'))b.disabled=true;
      msg.textContent='Registrando aplicación…';
      try{await client.commitOrder(o.id,true);if(!inView())return;const next=await client.read();if(inView()){display(next);status.textContent='Aplicación registrada. Folio '+o.id+'; inventario actualizado.'}}
      catch(_){if(inView()){msg.textContent='No se confirmó la operación. No repitas la aplicación. Puedes reintentar el mismo folio o verificar el historial.';save.disabled=false;confirm.disabled=false}}
      finally{loading=false;if(inView())load.disabled=false}
     };
     item.append(lab,save);list.append(item);
    }
   }catch(_){if(inView())msg.textContent='Captura no disponible. No registres por una vía alternativa.'}finally{loading=false;if(inView())load.disabled=false}
  };
 }
 form.onsubmit=e=>{e.preventDefault();work(async()=>{if(!await client.find(curp.value,birth.value,checked.checked)){if(valid()){status.textContent='No hay consulta autorizada disponible. Puedes solicitar consentimiento presencial sin cuenta de Familias.';onsite.open=true;retract.hidden=true;}return}const data=await client.read();if(valid()){resetOnsite();display(data);status.textContent='Consulta autorizada temporalmente.';curp.value='';birth.value='';checked.checked=false}})};
 authorize.onclick=()=>work(async()=>{
  const r=await client.authorizeOnsite({requestId:ensureFolio(),curp:curp.value,birth:birth.value,checked:checked.checked,acknowledged:ack.checked,representative:onsiteRep.value,signerName:signer.value,mode:mode.value,signature:pad.value(),paperChecked:paperChecked.checked});
  if(!valid())return;
  if(!r){status.textContent='No se pudo autorizar. Verifica la identidad, la representación y la disponibilidad del expediente.';return}
  const data=await client.read();if(valid()){resetOnsite();display(data);retract.hidden=false;status.textContent='Consentimiento presencial registrado. Folio: '+r.receipt+' · vigente hasta '+new Date(r.expires_at).toLocaleTimeString('es-MX');curp.value='';birth.value='';checked.checked=false}
 },true);
 retract.onclick=()=>work(async()=>{const ok=await client.revokeOnsite();if(valid())reset(ok?'Autorización presencial revocada.':'No se confirmó la revocación.')});
 grant.onclick=()=>work(async()=>{const ok=await client.consent(curp.value,birth.value,true,evidence.value,representative.value,checked.checked);if(valid())reset(ok===true?'Autorización registrada por la unidad de origen.':'No se pudo confirmar la autorización.')});
 revoke.onclick=()=>work(async()=>{const ok=await client.consent(curp.value,birth.value,false,evidence.value,representative.value,checked.checked);if(valid())reset(ok===false?'Autorización revocada.':'No se pudo confirmar la revocación.')});
 p.addEventListener('close',()=>{if(panel===p)clear()},{once:true});doc.body.append(p);p.showModal();
 timer=setInterval(async()=>{if(!valid()){clear();return}if(client.active()&&!busy&&!await client.check()&&valid())reset('La autorización terminó o fue revocada.');else if(!client.active()&&result.childNodes.length&&valid())reset('La autorización terminó.');},10000);
}
function install(){const search=doc.getElementById('pSearch');const parent=search?.parentElement;if(!parent||parent.querySelector('#vatNationalEntry'))return;const b=el('button','Consulta nacional');b.id='vatNationalEntry';b.type='button';b.className='btn secondary';b.onclick=open;parent.append(b)}
let pending=false;new MutationObserver(()=>{if(pending)return;pending=true;queueMicrotask(()=>{pending=false;install();if(panel&&!context())clear()})}).observe(doc.body,{childList:true,subtree:true});
root.addEventListener('offline',clear);root.addEventListener('pagehide',clear);doc.addEventListener('visibilitychange',()=>{if(doc.hidden)clear()});install();
})(typeof window==='undefined'?globalThis:window);
