const SUPABASE_URL='https://kvnvgevogxivkwoswbqh.supabase.co';
const SUPABASE_KEY='sb_publishable_psg1CQIq1Y9tDJmd2qsfUA_DSY5COw2';
const sb=window.supabase?.createClient(SUPABASE_URL,SUPABASE_KEY,{
  auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}
});
let session=null;
let familyAccountId=null;
let backendReady=false;
const KEY='vat_familias_mvp_demo_v1';
let state=load();
let currentMemberId=null;
let assistedDraft={cartilla:null,name:'',date:'',dose:'',lot:'',institution:'',notes:''};
let assistedStep=1;
let quickEvidenceFile=null;
let assistEvidenceFile=null;
let activeQrStream=null;
let qrScanTimer=null;

function defaultState(){return {account:null,members:[]}}
function load(){try{return JSON.parse(localStorage.getItem(KEY))||defaultState()}catch{return defaultState()}}
function save(){localStorage.setItem(KEY,JSON.stringify(state))}
function id(){
  if(crypto?.randomUUID)return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,ch=>{
    const r=Math.random()*16|0,v=ch==='x'?r:(r&0x3|0x8);return v.toString(16)
  });
}
function qs(x){return document.querySelector(x)}
function qsa(x){return [...document.querySelectorAll(x)]}
function toast(msg){const t=qs('#toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),1800)}
function isOfflineError(err){
  const msg=String(err?.message||err||'').toLowerCase();
  return !navigator.onLine || msg.includes('fetch') || msg.includes('network') || msg.includes('failed to fetch');
}

function authReturnUrl(){
  const u=new URL(location.href);
  u.hash='';
  u.search='';
  if(!u.pathname.endsWith('index.html')){
    u.pathname=u.pathname.replace(/\/$/,'')+'/index.html';
  }
  return u.href;
}

const EVIDENCE_DB='vat_familias_offline_v1';
const EVIDENCE_STORE='pending_evidence';

function openEvidenceDb(){
  return new Promise((resolve,reject)=>{
    if(!('indexedDB' in window)){reject(new Error('IndexedDB no disponible'));return}
    const req=indexedDB.open(EVIDENCE_DB,1);
    req.onupgradeneeded=()=>{
      const db=req.result;
      if(!db.objectStoreNames.contains(EVIDENCE_STORE)){
        const store=db.createObjectStore(EVIDENCE_STORE,{keyPath:'id'});
        store.createIndex('entryId','entryId',{unique:false});
      }
    };
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error||new Error('No se pudo abrir almacenamiento offline'));
  });
}

async function evidenceStorePut(record){
  const db=await openEvidenceDb();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(EVIDENCE_STORE,'readwrite');
    tx.objectStore(EVIDENCE_STORE).put(record);
    tx.oncomplete=()=>{db.close();resolve(record)};
    tx.onerror=()=>{db.close();reject(tx.error||new Error('No se pudo guardar la evidencia offline'))};
  });
}

async function evidenceStoreAll(){
  const db=await openEvidenceDb();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(EVIDENCE_STORE,'readonly');
    const req=tx.objectStore(EVIDENCE_STORE).getAll();
    req.onsuccess=()=>resolve(req.result||[]);
    req.onerror=()=>reject(req.error||new Error('No se pudo leer la cola de evidencias'));
    tx.oncomplete=()=>db.close();
  });
}

async function evidenceStoreDelete(recordId){
  const db=await openEvidenceDb();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(EVIDENCE_STORE,'readwrite');
    tx.objectStore(EVIDENCE_STORE).delete(recordId);
    tx.oncomplete=()=>{db.close();resolve(true)};
    tx.onerror=()=>{db.close();reject(tx.error||new Error('No se pudo limpiar la evidencia sincronizada'))};
  });
}

async function refreshEvidencePendingCount(){
  try{
    const rows=await evidenceStoreAll();
    state.pendingEvidenceCount=rows.length;
    save();
    updateConnectionBadge();
    return rows.length;
  }catch{
    return Number(state.pendingEvidenceCount||0);
  }
}

function pendingSyncCount(){
  return state.members.reduce((n,m)=>n+(m.syncStatus==='pending'?1:0)+(m.vaccines||[]).filter(v=>v.syncStatus==='pending').length,0)
    + Number(state.pendingEvidenceCount||0);
}

const PRIVATE_VIEWS=new Set(['home','member','card','captureMode','assisted','vaccine','reminders']);

function hasFamilySession(){
  return !!session?.user;
}

function show(name){
  if(PRIVATE_VIEWS.has(name) && !hasFamilySession()){
    name='welcome';
  }
  qsa('.view').forEach(v=>v.classList.remove('active'));
  const target=qs('#view'+name[0].toUpperCase()+name.slice(1));
  if(!target){
    console.warn('Vista no encontrada',name);
    name='welcome';
  }
  qs('#view'+name[0].toUpperCase()+name.slice(1)).classList.add('active');
  if(name==='home') renderHome();
  if(name==='card') renderCard();
  if(name==='reminders') renderReminders();
  if(name==='diagnostics') runDiagnostics();
  scrollTo({top:0,behavior:'smooth'});
}

function years(d){
  if(!d)return '';
  const a=new Date(d),b=new Date();let y=b.getFullYear()-a.getFullYear();
  const m=b.getMonth()-a.getMonth();if(m<0||(m===0&&b.getDate()<a.getDate()))y--;
  return y;
}

function renderHome(){
  const familyLabel=String(state.account?.familyName||'').trim();
  const fallbackName=String(state.account?.name||'').trim().split(' ')[0];
  qs('#helloTitle').textContent=familyLabel
    ? 'Hola, familia '+familyLabel+' 👋'
    : (fallbackName?'Hola, '+fallbackName+' 👋':'Hola, familia 👋');
  const list=qs('#membersList');list.innerHTML='';
  qs('#emptyMembers').classList.toggle('hidden',state.members.length>0);
  state.members.forEach(m=>{
    const el=document.createElement('article');el.className='member-card';
    el.innerHTML=`<div class="member-main"><div class="member-avatar">🧒</div><div><h3>${escapeHtml(m.name)}</h3><p>${m.dob?years(m.dob)+' años · ':''}${escapeHtml(m.relationship||'')}</p></div></div><button class="open-btn" type="button">Abrir</button>`;
    el.querySelector('button').onclick=()=>{currentMemberId=m.id;show('card')};
    list.appendChild(el);
  });
  qs('#btnReset').classList.toggle('hidden',!state.account);
}

function renderVaccineHistory(member,vaccines,sourceLabel){
  const vl=qs('#vaccineList');vl.innerHTML='';
  const list=[...(vaccines||[])].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
  qs('#emptyVaccines').classList.toggle('hidden',list.length>0);
  list.forEach(v=>{
    const el=document.createElement('div');
    const sm=vaccineStatusMeta(v);
    const recordClass=sm.cls==='professional'?'professional-record':sm.cls==='verified'?'verified-record':'family-record';
    el.className='vaccine-row '+recordClass;
    el.innerHTML=`<div class="vaccine-row-top"><strong>${escapeHtml(v.name||'Vacuna')}</strong><span class="status ${sm.cls}">${escapeHtml(sm.label)}</span></div><small>${escapeHtml(v.dose||'Dosis no especificada')} · ${escapeHtml(v.date||'Fecha no especificada')}</small><small>${v.lot?'Lote '+escapeHtml(v.lot)+' · ':''}${escapeHtml(v.institution||'')}</small>`;
    vl.appendChild(el);
  });
  const s=qs('#cardSyncState');
  if(s)s.textContent=sourceLabel||'';
}

function unifiedRecordsFromInput(input,member){
  const all=[];
  for(const v of (input?.professional_vaccinations||[])) all.push({
    id:v.id,name:v.vaccine,dose:v.dose||'',date:v.date||'',lot:v.lot||'',
    institution:v.institution||v.healthUnit||'',source:'profesional',status:'profesional'
  });
  for(const v of (input?.verified_family_vaccinations||[])) all.push({
    id:v.id,name:v.vaccine,dose:v.dose||'',date:v.date||'',lot:v.lot||'',
    institution:v.institution||'',source:'familia_verificada',status:'verificado'
  });
  for(const v of (input?.unverified_family_vaccinations||[])) all.push({
    id:v.id,name:v.vaccine,dose:v.dose||'',date:v.date||'',lot:v.lot||'',
    institution:v.institution||'',source:'familia',status:v.verification_status||'capturado_familia'
  });
  if(!all.length) return member.vaccines||[];
  const seen=new Set();
  return all.filter(v=>{
    const key=[v.name,v.dose,v.date,v.lot].map(x=>String(x||'').trim().toLowerCase()).join('|');
    if(seen.has(key))return false;
    seen.add(key);return true;
  });
}


async function getPortalBundle(member){
  if(!member)return {ok:false,linked:false};
  if(backendReady && sb && session?.user && navigator.onLine){
    const {data,error}=await sb.rpc('family_member_portal_bundle',{p_family_member_id:member.id});
    if(error)throw error;
    if(!data?.ok)throw new Error(data?.error||'No fue posible cargar el portal familiar');
    member.portalBundleCache=data;
    member.portalBundleAt=new Date().toISOString();
    save();
    return data;
  }
  return member.portalBundleCache||{ok:true,linked:false,patient:null,vaccinations:[],appointments:[]};
}

function familyAvatarFor(patient,member){
  const birth=patient?.birth||member?.dob||'';
  const y=birth?years(birth):null;
  const sex=String(patient?.sex||member?.sex||'').toLowerCase();
  const female=/f|femen|mujer/.test(sex);
  if(y===null||y==='')return female?'👩':'👤';
  if(Number(y)<2)return '👶';
  if(Number(y)<10)return female?'👧':'👦';
  if(Number(y)<20)return female?'👧':'👦';
  if(Number(y)<60)return female?'👩':'👨';
  return female?'👵':'👴';
}

function patientFullName(p,member){
  const parts=[p?.name,p?.pat,p?.mat].filter(Boolean).map(x=>String(x).trim()).filter(Boolean);
  return parts.join(' ')||member?.name||'Integrante de la familia';
}
function formatFamilyDate(v){
  if(!v)return 'No registrada';
  try{return new Date(String(v).slice(0,10)+'T12:00:00').toLocaleDateString('es-MX',{day:'2-digit',month:'long',year:'numeric'})}catch{return String(v)}
}
function portalRecords(records){
  return (records||[]).map(v=>({
    id:v.id,
    vaccine:v.name||v.vaccine||'',
    dose:v.dose||'',
    date:v.date||'',
    lot:v.lot||'',
    healthUnit:v.institution||v.healthUnit||'',
    institution:v.institution||v.healthUnit||'',
    source:v.source||'familia',
    verification_status:v.status||v.verification_status||'',
    linkedVaccinationId:v.linkedVaccinationId||null,
    appliedHere:v.source==='profesional'
  }));
}
function nextFamilyAppointment(items){
  const today=new Date().toISOString().slice(0,10);
  return [...(items||[])].filter(a=>String(a.date||'')>=today && !/cancel|atendid/i.test(String(a.status||''))).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')))[0]||null;
}
function renderFamilySummary(member,bundle,records){
  const host=qs('#familySummaryCards');if(!host)return;
  const appts=bundle?.appointments||[],next=nextFamilyAppointment(appts);
  const linked=!!bundle?.linked;
  host.innerHTML=
    '<article><span>Cartilla del centro de salud</span><strong>'+(linked?'Conectada':'Sin conectar')+'</strong><small>'+(linked?'Los registros profesionales se muestran automáticamente.':'Puedes conectarla con QR o folio.')+'</small></article>'+
    '<article><span>Vacunas registradas</span><strong>'+records.length+'</strong><small>Incluye unidad de salud y registros familiares.</small></article>'+
    '<article><span>Próxima cita</span><strong>'+(next?escapeHtml(formatFamilyDate(next.date)):'Sin cita programada')+'</strong><small>'+(next?escapeHtml(next.reason||next.service||'Seguimiento de vacunación'):'Puedes consultar tus próximas vacunas arriba.')+'</small></article>';
}
function renderFamilyAppointments(bundle){
  const host=qs('#familyAppointments');if(!host)return;
  const list=[...(bundle?.appointments||[])].sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
  if(!list.length){host.innerHTML='<div class="empty-inline"><p>No hay citas registradas para este integrante.</p></div>';return}
  host.innerHTML=list.map(a=>'<article><div><strong>'+escapeHtml(formatFamilyDate(a.date))+'</strong><p>'+escapeHtml(a.reason||a.service||a.notes||'Seguimiento de vacunación')+'</p></div><span class="status professional">'+escapeHtml(a.status||'Programada')+'</span></article>').join('');
}
async function resizeFamilyPatientPhoto(file){
  if(!file||!file.type?.startsWith('image/'))throw new Error('Selecciona una fotografía válida');
  if(file.size>12*1024*1024)throw new Error('La fotografía es demasiado grande');
  let source=null,width=0,height=0,cleanup=()=>{};
  if(typeof createImageBitmap==='function'){
    source=await createImageBitmap(file);width=source.width;height=source.height;cleanup=()=>source.close?.();
  }else{
    const url=URL.createObjectURL(file);
    source=await new Promise((resolve,reject)=>{
      const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('No fue posible abrir la fotografía'));img.src=url;
    });
    width=source.naturalWidth||source.width;height=source.naturalHeight||source.height;cleanup=()=>URL.revokeObjectURL(url);
  }
  const max=520,scale=Math.min(1,max/Math.max(width,height));
  const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  canvas.getContext('2d').drawImage(source,0,0,w,h);cleanup();
  return canvas.toDataURL('image/jpeg',0.78);
}
async function saveFamilyPatientPhoto(member,file){
  const photo=await resizeFamilyPatientPhoto(file);
  await saveFamilyProfile(member,{
    patientPhoto:photo,
    patientPhotoConsent:true,
    patientPhotoUpdatedAt:new Date().toISOString()
  });
  toast('Fotografía guardada');
  await refreshUnifiedCard(member);
}
async function removeFamilyPatientPhoto(member){
  if(!confirm('¿Eliminar la fotografía de esta cartilla?'))return;
  await saveFamilyProfile(member,{
    patientPhoto:'',
    patientPhotoConsent:false,
    patientPhotoUpdatedAt:new Date().toISOString()
  });
  toast('Fotografía eliminada');
  await refreshUnifiedCard(member);
}
function drawFamilyCoverQr(host,patient){
  const canvas=host?.querySelector?.('#familyCoverQr');
  const folio=String(patient?.portalPatientCode||'').trim();
  if(!canvas||!folio||!window.VATQR?.draw)return;
  try{window.VATQR.draw('VAT-PATIENT|'+folio,canvas,180)}catch(err){console.warn('QR carátula',err)}
}
function printFamilyPanel(panelName){
  document.body.dataset.familyPrintPanel=panelName;
  window.print();
  setTimeout(()=>delete document.body.dataset.familyPrintPanel,500);
}
function printActiveFamilyPanel(){
  const active=document.querySelector('[data-family-tab].active')?.dataset?.familyTab||'summary';
  printFamilyPanel(active);
}

function renderFamilyCover(member,bundle){
  const host=qs('#familyCoverHost');if(!host)return;
  const p=bundle?.patient||{};
  const name=patientFullName(p,member),birth=p.birth||member.dob,sex=p.sex||member.sex,curp=p.curp||member.curp||'';
  const stage=window.VATFamilyCartillas?.stage?.({birth,sex})||'unknown';
  const stageLabel={child:'Niña/o de 0 a 9 años',adolescent:'Adolescente de 10 a 19 años',woman:'Mujer de 20 a 59 años',man:'Hombre de 20 a 59 años',older:'Persona adulta mayor'}[stage]||'Cartilla familiar';
  const address=[p.addressStreet,p.addressExt,p.addressNeighborhood,p.addressMunicipality,p.addressState,p.addressPostalCode].filter(Boolean).join(', ');
  const avatar=familyAvatarFor(p,member);
  host.innerHTML='<div class="family-cover-actions no-print"><button class="secondary compact" type="button" id="btnPrintFamilyCover">🖨️ Imprimir / PDF</button></div>'+
    '<section class="family-cover '+stage+'">'+
    '<div class="family-cover-head"><div><span>CARTILLA NACIONAL DE SALUD · VACUNAS A TIEMPO</span><strong>'+escapeHtml(stageLabel)+'</strong></div><div class="family-cover-mark">💉</div></div>'+
    '<div class="family-cover-body"><div class="family-cover-photo">'+(p.patientPhoto?'<img src="'+escapeHtml(p.patientPhoto)+'" alt="Foto de '+escapeHtml(name)+'">':avatar)+'</div>'+
    '<div class="family-cover-fields">'+
      '<div class="wide"><label>NOMBRE Y APELLIDOS</label><b>'+escapeHtml(name)+'</b></div>'+
      '<div><label>FECHA DE NACIMIENTO</label><b>'+escapeHtml(formatFamilyDate(birth))+'</b></div>'+
      '<div><label>SEXO</label><b>'+escapeHtml(sex||'No registrado')+'</b></div>'+
      '<div><label>CURP</label><b>'+escapeHtml(curp||'No registrada')+'</b></div>'+
      '<div><label>EXPEDIENTE / FOLIO VAT</label><b>'+escapeHtml(p.medicalRecordNumber||p.expediente||p.portalPatientCode||'No registrado')+'</b></div>'+
      '<div class="wide"><label>PERSONA RESPONSABLE</label><b>'+escapeHtml(p.guardian||p.tutor||p.parentName||state.account?.name||'No registrado')+'</b></div>'+
      '<div class="wide"><label>DOMICILIO</label><b>'+escapeHtml(address||'No registrado')+'</b></div>'+
      '<div><label>TELÉFONO</label><b>'+escapeHtml(p.phone||state.account?.phone||'No registrado')+'</b></div>'+
      '<div><label>UBICACIÓN CENSAL</label><b>'+escapeHtml([p.ageb&&('AGEB '+p.ageb),p.sector&&('Sector '+p.sector),p.manzana&&('Mz '+p.manzana),p.casa&&('Casa '+p.casa)].filter(Boolean).join(' · ')||'Sin asignar')+'</b></div>'+
    '</div>'+
    '<div class="family-cover-qr"><canvas id="familyCoverQr" width="180" height="180"></canvas><small>QR de identificación del paciente</small><strong>'+escapeHtml(p.portalPatientCode||'')+'</strong></div>'+
    '</div><div class="family-cover-note">Carátula creada automáticamente con los datos del expediente de Vacunas a Tiempo.</div></section>';
  drawFamilyCoverQr(host,p);
  qs('#btnPrintFamilyCover')?.addEventListener('click',()=>printFamilyPanel('cover'));
}
async function saveFamilyProfile(member,patch){
  if(!backendReady||!sb||!session?.user)throw new Error('Necesitas conexión para actualizar estos datos');
  const {data,error}=await sb.rpc('family_member_update_portal_profile',{
    p_family_member_id:member.id,
    p_patch:patch
  });
  if(error)throw error;
  if(!data?.ok)throw new Error(data?.error||'No fue posible guardar los datos');
  return data;
}
async function submitFamilyContactForm(member,form){
  const patch={
    phone:form.phone.value.trim(),
    addressStreet:form.addressStreet.value.trim(),
    addressExt:form.addressExt.value.trim(),
    addressNeighborhood:form.addressNeighborhood.value.trim(),
    addressPostalCode:form.addressPostalCode.value.trim(),
    addressMunicipality:form.addressMunicipality.value.trim(),
    addressState:form.addressState.value.trim(),
    bloodType:form.bloodType.value,
    indigenousRecognition:form.indigenousRecognition.value===''?null:form.indigenousRecognition.value==='yes',
    whatsappConsent:!!form.whatsappConsent.checked,
    whatsappConsentUpdatedAt:new Date().toISOString(),
    whatsappConsentSource:'vat_familias'
  };
  await saveFamilyProfile(member,patch);
  toast('Datos de contacto actualizados');
  await refreshUnifiedCard(member);
}
async function submitFamilyCorrectionForm(member,form){
  const changes={};
  for(const k of ['name','pat','mat','curp','birth','sex']){
    const v=String(form.elements[k]?.value||'').trim();
    if(v)changes[k]=v;
  }
  if(!Object.keys(changes).length)throw new Error('Escribe al menos un dato que necesite corrección');
  const request={
    id:'FDR-'+Date.now(),
    status:'pending',
    requestedAt:new Date().toISOString(),
    changes,
    note:String(form.note?.value||'').trim(),
    source:'vat_familias'
  };
  await saveFamilyProfile(member,{familyDataChangeRequest:request});
  toast('Solicitud enviada para revisión de enfermería');
  await refreshUnifiedCard(member);
}
function renderFamilyData(member,bundle){
  const host=qs('#familyDataHost');if(!host)return;
  const p=bundle?.patient||{};
  const rows=[
    ['Nombre completo',patientFullName(p,member)],
    ['CURP',p.curp||member.curp],
    ['Fecha de nacimiento',formatFamilyDate(p.birth||member.dob)],
    ['Sexo',p.sex||member.sex],
    ['Parentesco',member.relationship],
    ['Tutor / responsable',p.guardian||p.tutor||p.parentName||state.account?.name],
    ['Teléfono',p.phone||state.account?.phone],
    ['Folio VAT',p.portalPatientCode],
    ['Expediente / Núcleo',p.medicalRecordNumber||p.expediente],
    ['Calle y número',[p.addressStreet,p.addressExt].filter(Boolean).join(' ')],
    ['Colonia / localidad',p.addressNeighborhood],
    ['Municipio',p.addressMunicipality],
    ['Estado',p.addressState],
    ['Código postal',p.addressPostalCode],
    ['AGEB',p.ageb||p.censusAgeb],
    ['Sector',p.sector||p.censusSector],
    ['Manzana',p.manzana||p.blockCode],
    ['Casa',p.casa||p.homeNumber]
  ];
  const linked=!!bundle?.linked;
  const pendingRequest=p.familyDataChangeRequest?.status==='pending'
    ?'<div class="notice"><b>Solicitud pendiente de revisión.</b> Enfermería debe autorizar el cambio antes de modificar el expediente.</div>':'';
  const edit=linked?'<details class="family-edit-block"><summary><b>Actualizar contacto y domicilio</b></summary>'+
    '<details class="family-edit-block"><summary><b>Fotografía de la cartilla</b></summary>'+
      '<p class="muted">La fotografía es opcional y requiere autorización de la familia o tutor. Se mostrará en la carátula.</p>'+
      (p.patientPhoto?'<div class="family-photo-preview"><img src="'+escapeHtml(p.patientPhoto)+'" alt="Fotografía actual"><button id="btnRemoveFamilyPhoto" class="ghost compact" type="button">Eliminar foto</button></div>':'')+
      '<label>Seleccionar fotografía<input id="familyPatientPhotoInput" type="file" accept="image/*" capture="user"></label>'+
      '<button id="btnSaveFamilyPhoto" class="secondary full" type="button">Guardar fotografía</button>'+
    '</details>'+
    '<form id="familyContactForm" class="form-grid">'+
      '<label>Teléfono<input name="phone" inputmode="tel" value="'+escapeHtml(p.phone||state.account?.phone||'')+'"></label>'+
      '<div class="two"><label>Calle<input name="addressStreet" value="'+escapeHtml(p.addressStreet||'')+'"></label><label>Número exterior<input name="addressExt" value="'+escapeHtml(p.addressExt||'')+'"></label></div>'+
      '<label>Colonia / localidad<input name="addressNeighborhood" value="'+escapeHtml(p.addressNeighborhood||'')+'"></label>'+
      '<div class="two"><label>Municipio<input name="addressMunicipality" value="'+escapeHtml(p.addressMunicipality||'')+'"></label><label>Estado<input name="addressState" value="'+escapeHtml(p.addressState||'')+'"></label></div>'+
      '<label>Código postal<input name="addressPostalCode" maxlength="5" inputmode="numeric" value="'+escapeHtml(p.addressPostalCode||'')+'"></label>'+
      '<div class="two"><label>Tipo de sangre<select name="bloodType"><option value="">Sin especificar</option>'+['O+','O-','A+','A-','B+','B-','AB+','AB-'].map(x=>'<option value="'+x+'" '+(String(p.bloodType||'')===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label>'+
      '<label>¿Se reconoce indígena?<select name="indigenousRecognition"><option value="">Sin especificar</option><option value="yes" '+(p.indigenousRecognition===true?'selected':'')+'>Sí</option><option value="no" '+(p.indigenousRecognition===false?'selected':'')+'>No</option></select></label></div>'+
      '<label class="check"><input name="whatsappConsent" type="checkbox" '+(p.whatsappConsent===true?'checked':'')+'><span>Autorizo recibir recordatorios de vacunación por WhatsApp cuando este servicio esté disponible.</span></label>'+
      '<button class="primary full" type="submit">Guardar datos</button>'+
    '</form></details>'+
    '<details class="family-edit-block"><summary><b>Solicitar corrección de datos del expediente</b></summary>'+
      pendingRequest+
      '<p class="muted">Nombre, CURP, fecha de nacimiento y sexo no se cambian directamente. Envía una solicitud para que enfermería la revise.</p>'+
      '<form id="familyCorrectionForm" class="form-grid">'+
        '<div class="two"><label>Nombre(s)<input name="name"></label><label>Apellido paterno<input name="pat"></label></div>'+
        '<div class="two"><label>Apellido materno<input name="mat"></label><label>CURP<input name="curp" maxlength="18"></label></div>'+
        '<div class="two"><label>Fecha de nacimiento<input name="birth" type="date"></label><label>Sexo<select name="sex"><option value="">Sin cambio</option><option value="Femenino">Femenino</option><option value="Masculino">Masculino</option></select></label></div>'+
        '<label>Motivo o aclaración<textarea name="note" rows="3" placeholder="Ej. El apellido materno está mal escrito."></textarea></label>'+
        '<button class="secondary full" type="submit" '+(p.familyDataChangeRequest?.status==='pending'?'disabled':'')+'>Enviar solicitud a enfermería</button>'+
      '</form></details>'
    :'<div class="notice">Conecta esta cartilla con Vacunas a Tiempo para recuperar y actualizar los datos del expediente de la unidad de salud.</div>';

  host.innerHTML='<div class="family-data-card"><h3>Mis datos</h3><p class="muted">Los datos vinculados provienen del expediente de Vacunas a Tiempo. No tienes que volver a capturarlos.</p><div class="family-data-grid">'+
    rows.map(([k,v])=>'<div><span>'+escapeHtml(k)+'</span><strong>'+escapeHtml(v||'No registrado')+'</strong></div>').join('')+
    '</div>'+edit+'</div>';

  qs('#btnSaveFamilyPhoto')?.addEventListener('click',async ()=>{
    const input=qs('#familyPatientPhotoInput'),file=input?.files?.[0];
    if(!file){toast('Selecciona una fotografía');return}
    const btn=qs('#btnSaveFamilyPhoto');btn.disabled=true;
    try{await saveFamilyPatientPhoto(member,file)}catch(err){toast(err.message||'No fue posible guardar la fotografía')}finally{btn.disabled=false}
  });
  qs('#btnRemoveFamilyPhoto')?.addEventListener('click',async ()=>{
    try{await removeFamilyPatientPhoto(member)}catch(err){toast(err.message||'No fue posible eliminar la fotografía')}
  });
  qs('#familyContactForm')?.addEventListener('submit',async ev=>{
    ev.preventDefault();
    const btn=ev.currentTarget.querySelector('button[type="submit"]');btn.disabled=true;
    try{await submitFamilyContactForm(member,ev.currentTarget)}catch(err){toast(err.message||'No fue posible guardar')}finally{btn.disabled=false}
  });
  qs('#familyCorrectionForm')?.addEventListener('submit',async ev=>{
    ev.preventDefault();
    const btn=ev.currentTarget.querySelector('button[type="submit"]');btn.disabled=true;
    try{await submitFamilyCorrectionForm(member,ev.currentTarget)}catch(err){toast(err.message||'No fue posible enviar la solicitud')}finally{btn.disabled=false}
  });
}
function renderFamilyCartilla(member,bundle,records){
  const host=qs('#familyCartillaHost');if(!host)return;
  const p={...(bundle?.patient||{}),name:(bundle?.patient?.name||member.name),birth:(bundle?.patient?.birth||member.dob),sex:(bundle?.patient?.sex||member.sex),curp:(bundle?.patient?.curp||member.curp),__portalVaccinations:portalRecords(records)};
  if(window.VATFamilyCartillas?.render){
    host.innerHTML=window.VATFamilyCartillas.render(p);
  }else{
    host.innerHTML='<div class="schedule-alert">No fue posible cargar la cartilla visual.</div>';
  }
}
function renderFamilyPortal(member,bundle,records){
  const p=bundle?.patient||{};
  const avatar=qs('#cardMemberAvatar');
  if(avatar)avatar.innerHTML=p.patientPhoto?'<img class="member-avatar-photo" src="'+escapeHtml(p.patientPhoto)+'" alt="">':escapeHtml(familyAvatarFor(p,member));
  renderFamilySummary(member,bundle,records||[]);
  renderFamilyAppointments(bundle);
  renderFamilyCover(member,bundle);
  renderFamilyData(member,bundle);
  renderFamilyCartilla(member,bundle,records||[]);
}
function selectFamilyTab(name){
  qsa('[data-family-tab]').forEach(b=>b.classList.toggle('active',b.dataset.familyTab===name));
  qsa('[data-family-panel]').forEach(p=>p.classList.toggle('active',p.dataset.familyPanel===name));
  if(name==='cartilla')window.VATFamilyCartillas?.bindVisible?.();
}
qsa('[data-family-tab]').forEach(b=>b.addEventListener('click',()=>selectFamilyTab(b.dataset.familyTab)));

async function addExistingMemberFromPortal(folio,token){
  if(!backendReady||!session?.user)throw new Error('Inicia sesión para recuperar una cartilla existente');
  const {data,error}=await sb.rpc('family_app_add_from_portal',{
    p_folio:folio,p_token:token,p_relationship:'familiar'
  });
  if(error)throw error;
  if(!data?.ok)throw new Error(data?.error||'No fue posible recuperar la cartilla');
  await loadMembersFromSupabase();
  currentMemberId=data.family_member_id;
  save();
  return data;
}

async function refreshUnifiedCard(member){
  const memberId=member.id;
  try{
    const [input,bundle]=await Promise.all([getScheduleInput(member),getPortalBundle(member)]);
    if(currentMemberId!==memberId)return;
    const records=unifiedRecordsFromInput(input,member);
    member.cardCache=records;
    member.cardCacheAt=new Date().toISOString();
    member.portalBundleCache=bundle;
    save();
    renderVaccineHistory(member,records,backendReady?'Sincronizada con Vacunas a Tiempo':'Datos de este dispositivo');
    renderFamilyPortal(member,bundle,records);
    await renderMemberSchedule(member,input);
  }catch(err){
    console.warn('VAT portal familiar unificado',err);
    const fallback=member.cardCache?.length?member.cardCache:(member.vaccines||[]);
    const bundle=member.portalBundleCache||{ok:true,linked:false,patient:null,appointments:[]};
    renderVaccineHistory(member,fallback,member.cardCacheAt?'Última copia disponible':'Datos de este dispositivo');
    renderFamilyPortal(member,bundle,fallback);
    await renderMemberSchedule(member).catch(()=>{});
  }
}

function renderCard(){
  const m=state.members.find(x=>x.id===currentMemberId);
  if(!m){show('home');return}
  qs('#cardMemberName').textContent=m.name;
  const bits=[];if(m.dob)bits.push(years(m.dob)+' años');if(m.curp)bits.push(m.curp);
  qs('#cardMemberMeta').textContent=bits.join(' · ');
  const cached=m.cardCache?.length?m.cardCache:(m.vaccines||[]);
  renderVaccineHistory(m,cached,m.cardCacheAt?'Última copia disponible':'Datos de este dispositivo');
  renderFamilyPortal(m,m.portalBundleCache||{ok:true,linked:false,patient:null,appointments:[]},cached);
  selectFamilyTab('summary');
  refreshUnifiedCard(m);
}

function vaccineStatusMeta(v){
  if(v?.source==='profesional' || v?.linkedVaccinationId)return {cls:'professional',label:'Unidad de salud'};
  switch(v?.status){
    case 'verificado': return {cls:'verified',label:'Verificada'};
    case 'pendiente_verificacion': return {cls:'pending',label:'Pendiente'};
    case 'requiere_aclaracion': return {cls:'pending',label:'Requiere aclaración'};
    case 'rechazado': return {cls:'pending',label:'No verificada'};
    default: return {cls:'family',label:'Familia'};
  }
}
function escapeHtml(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}

qs('#btnStart').onclick=()=>show('account');
qs('#btnLogin').onclick=()=>show('login');
qs('#btnForgotPasswordWelcome')?.addEventListener('click',()=>{
  qs('#recoverySent')?.classList.add('hidden');
  show('recovery');
});
qs('#btnForgotPassword')?.addEventListener('click',()=>{
  const loginEmail=qs('#loginEmail')?.value.trim()||'';
  if(loginEmail)qs('#recoveryEmail').value=loginEmail;
  qs('#recoverySent')?.classList.add('hidden');
  show('recovery');
});
qs('#btnDiagnostics')?.addEventListener('click',()=>show('diagnostics'));
qs('#btnPrivacyFromAccount')?.addEventListener('click',()=>show('privacy'));
qs('#btnPrivacyAcceptReturn')?.addEventListener('click',()=>show('account'));
qs('#btnLinkExisting').onclick=()=>{
  if(!hasFamilySession()){
    toast('Primero inicia sesión o crea tu cuenta; después podrás vincular una cartilla con QR.');
    show('login');
    return;
  }
  show('link');
};
qs('#btnAddMemberTop').onclick=qs('#btnAddMemberEmpty').onclick=()=>show('member');
qs('#btnLinkEmpty')?.addEventListener('click',()=>{currentMemberId=null;show('link')});
qs('#btnLinkFromHome').onclick=()=>hasFamilySession()?show('link'):show('welcome');
qsa('.back').forEach(b=>b.onclick=()=>{
  if(b.closest('#viewLink')){
    stopQrScanner();
    show(hasFamilySession()?'home':'welcome');
    return;
  }
  show(b.dataset.back);
});

qs('#accountForm').onsubmit=async e=>{
  e.preventDefault();
  const name=qs('#accountName').value.trim();
  const phone=qs('#accountPhone').value.trim();
  const familyName=qs('#accountFamilyName').value.trim();
  const email=qs('#accountEmail').value.trim();
  const password=qs('#accountPassword').value;
  try{
    const r=await registerFamilyAccount(name,phone,familyName,email,password);
    if(r.confirmed){
      state.account={name,phone,email,familyName};save();show('home');toast('Cuenta familiar creada');
    }else{
      toast('Revisa tu correo para confirmar la cuenta');
    }
  }catch(err){toast(err.message||'No fue posible crear la cuenta')}
};

qs('#loginForm').onsubmit=async e=>{
  e.preventDefault();
  const email=qs('#loginEmail').value.trim();
  const password=qs('#loginPassword').value;
  if(!email||!password){toast('Escribe correo y contraseña');return}
  try{
    await signInFamily(email,password);
    e.target.reset();
    show('home');
    toast('Sesión iniciada');
  }catch(err){
    toast(err.message||'No fue posible iniciar sesión');
  }
};


qs('#recoveryForm')?.addEventListener('submit',async e=>{
  e.preventDefault();
  const email=qs('#recoveryEmail').value.trim();
  if(!email){toast('Escribe el correo de tu cuenta');return}
  if(!sb){toast('No hay conexión con el servicio de cuentas');return}
  const btn=qs('#btnSendRecovery');
  btn.disabled=true;
  try{
    const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:authReturnUrl()});
    if(error)throw error;
    qs('#recoverySent')?.classList.remove('hidden');
    toast('Te enviamos el enlace de recuperación');
  }catch(err){
    console.warn('Recuperación de contraseña',err);
    toast(err?.message||'No fue posible enviar el correo de recuperación');
  }finally{
    btn.disabled=false;
  }
});

qs('#resetPasswordForm')?.addEventListener('submit',async e=>{
  e.preventDefault();
  const password=qs('#newPassword').value;
  const confirmPassword=qs('#confirmNewPassword').value;
  if(password.length<8){toast('Usa una contraseña de al menos 8 caracteres');return}
  if(password!==confirmPassword){toast('Las contraseñas no coinciden');return}
  const btn=qs('#btnUpdatePassword');
  btn.disabled=true;
  try{
    const {data:{session:currentRecoverySession}}=await sb.auth.getSession();
    if(!currentRecoverySession)throw new Error('El enlace de recuperación ya no es válido. Solicita uno nuevo.');
    const {error}=await sb.auth.updateUser({password});
    if(error)throw error;
    await sb.auth.signOut();
    session=null;familyAccountId=null;backendReady=false;
    e.target.reset();
    show('login');
    toast('Contraseña actualizada. Ya puedes iniciar sesión.');
  }catch(err){
    console.warn('Cambio de contraseña',err);
    toast(err?.message||'No fue posible cambiar la contraseña');
  }finally{
    btn.disabled=false;
  }
});

qs('#memberForm').onsubmit=async e=>{
  e.preventDefault();
  const curp=qs('#memberCurp').value.trim().toUpperCase();
  if(curp && state.members.some(x=>x.curp===curp)){toast('Ya existe una cartilla con esa CURP');return}
  let m={id:id(),name:qs('#memberName').value.trim(),dob:qs('#memberDob').value,sex:qs('#memberSex').value,curp,relationship:qs('#memberRelationship').value,vaccines:[],syncStatus:'pending'};
  try{
    if(backendReady && navigator.onLine)m=await saveMemberToSupabase(m);
  }catch(err){
    if(!isOfflineError(err)){toast(err.message||'No se pudo guardar la cartilla');return}
    m.syncStatus='pending';
  }
  state.members.push(m);currentMemberId=m.id;save();updateConnectionBadge();e.target.reset();show('card');
  toast(m.syncStatus==='synced'?'Cartilla guardada en la nube':'Cartilla guardada; se sincronizará al volver la conexión');
};

qs('#btnAddVaccine').onclick=()=>show('captureMode');
qs('#btnAssistedMode').onclick=()=>startAssisted();
qs('#btnQuickMode').onclick=()=>show('vaccine');
qs('#btnLinkMember').onclick=()=>show('link');
qs('#btnReminders')?.addEventListener('click',()=>show('reminders'));

qs('#vaccineForm').onsubmit=async e=>{
  e.preventDefault();
  const m=state.members.find(x=>x.id===currentMemberId);if(!m)return;
  let v={
    id:id(),
    name:qs('#vaccineName').value,
    dose:qs('#vaccineDose').value.trim(),
    date:qs('#vaccineDate').value,
    lot:qs('#vaccineLot').value.trim(),
    institution:qs('#vaccineInstitution').value.trim(),
    notes:qs('#vaccineNotes').value.trim(),
    status:'capturado_familia',
    source:'familia',
    captureMode:'rapido'
  };
  v.syncStatus='pending';
  const hadEvidence=!!quickEvidenceFile;
  let evidenceResult={saved:false,queued:false};

  try{
    if(backendReady && navigator.onLine)v=await saveVaccineToSupabase(m,v);
  }catch(err){
    if(!isOfflineError(err)){toast(err.message||'No se pudo guardar la vacuna');return}
    v.syncStatus='pending';
  }

  if(quickEvidenceFile){
    try{
      evidenceResult=await persistEvidenceForVaccine(
        v.id,
        m.id,
        quickEvidenceFile,
        v.syncStatus==='synced' && navigator.onLine
      );
    }catch(photoErr){
      console.warn(photoErr);
      toast('La vacuna se guardó, pero no pude conservar la foto');
    }
  }

  m.vaccines=m.vaccines||[];
  m.vaccines.push({
    ...v,
    evidenceCount:evidenceResult.saved?1:0,
    evidencePending:evidenceResult.queued
  });
  save();updateConnectionBadge();e.target.reset();clearEvidenceInput('quick');show('card');

  if(v.syncStatus==='pending' || evidenceResult.queued){
    toast(hadEvidence?'Vacuna y foto guardadas en este dispositivo; se sincronizarán al volver internet.':'Vacuna guardada offline; se sincronizará automáticamente.');
  }else if(!hadEvidence)toast('Vacuna guardada en tu cuenta');
  else if(evidenceResult.saved)toast('Vacuna y foto guardadas');
};

function parsePortalCredentials(raw){
  const out={folio:'',token:''};
  const s=String(raw||'').trim();
  if(!s)return out;

  try{
    const u=new URL(s,location.href);
    const qp=u.searchParams;
    out.folio=qp.get('folio')||qp.get('f')||qp.get('patient')||qp.get('code')||'';
    out.token=qp.get('token')||qp.get('t')||qp.get('access_token')||qp.get('accessCode')||qp.get('access_code')||'';
    if(out.folio||out.token)return out;
  }catch{}

  const pairs={};
  s.split(/[\n&;|]/).forEach(part=>{
    const m=part.match(/^\s*([^:=]+)\s*[:=]\s*(.+?)\s*$/);
    if(m)pairs[m[1].toLowerCase().trim()]=m[2].trim();
  });
  out.folio=pairs.folio||pairs.f||pairs.codigo_paciente||pairs.patient||'';
  out.token=pairs.token||pairs.t||pairs.codigo||pairs.access_code||pairs.accesscode||'';

  if(!out.folio||!out.token){
    const bits=s.split(/\s+/).filter(Boolean);
    if(bits.length===2){
      out.folio=out.folio||bits[0];
      out.token=out.token||bits[1];
    }
  }
  return out;
}

function showLinkPreview(folio,token){
  const box=qs('#linkPreview');
  if(!folio && !token){box.classList.add('hidden');box.innerHTML='';return}
  box.classList.remove('hidden');
  box.innerHTML=
    '<div class="summary-row"><span>Folio</span><strong>'+escapeHtml(folio||'No detectado')+'</strong></div>'+
    '<div class="summary-row"><span>Código</span><strong>'+(token?'••••••••':'No detectado')+'</strong></div>'+
    '<div class="summary-row"><span>Acción</span><strong>Vincular sin duplicar</strong></div>';
}

qs('#btnParseQr').onclick=()=>{
  const x=parsePortalCredentials(qs('#linkQrText').value);
  if(x.folio)qs('#linkFolio').value=x.folio;
  if(x.token)qs('#linkToken').value=x.token;
  if(!x.folio && !x.token){toast('No pude identificar folio y código en ese QR');return}
  showLinkPreview(qs('#linkFolio').value.trim(),qs('#linkToken').value.trim());
  toast('Datos del QR detectados');
};

qs('#linkFolio').addEventListener('input',()=>showLinkPreview(qs('#linkFolio').value.trim(),qs('#linkToken').value.trim()));
qs('#linkToken').addEventListener('input',()=>showLinkPreview(qs('#linkFolio').value.trim(),qs('#linkToken').value.trim()));

function stopQrScanner(){
  if(qrScanTimer){clearTimeout(qrScanTimer);qrScanTimer=null}
  if(activeQrStream){
    activeQrStream.getTracks().forEach(t=>t.stop());
    activeQrStream=null;
  }
  const video=qs('#qrVideo');
  if(video){video.pause();video.srcObject=null}
  qs('#qrScanner')?.classList.add('hidden');
}

function applyQrRaw(raw){
  const parsed=parsePortalCredentials(raw);
  qs('#linkQrText').value=raw;
  if(parsed.folio)qs('#linkFolio').value=parsed.folio;
  if(parsed.token)qs('#linkToken').value=parsed.token;
  showLinkPreview(qs('#linkFolio').value.trim(),qs('#linkToken').value.trim());
  stopQrScanner();
  toast(parsed.folio||parsed.token?'QR leído correctamente':'QR leído; revisa los datos detectados');
}

async function startQrScanner(){
  if(!navigator.mediaDevices?.getUserMedia){
    toast('Este navegador no permite usar la cámara. Usa el folio o pega el QR.');
    return;
  }

  let detector=null;
  if('BarcodeDetector' in window){
    try{
      const supported=await BarcodeDetector.getSupportedFormats?.();
      if(!Array.isArray(supported) || supported.includes('qr_code')){
        detector=new BarcodeDetector({formats:['qr_code']});
      }
    }catch(err){console.warn('BarcodeDetector no disponible',err)}
  }

  if(!detector && typeof window.jsQR!=='function'){
    toast('No fue posible cargar el lector QR. Usa el folio o pega el contenido del QR.');
    return;
  }

  try{
    activeQrStream=await navigator.mediaDevices.getUserMedia({
      video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},
      audio:false
    });
    const video=qs('#qrVideo');
    qs('#qrScanner').classList.remove('hidden');
    video.srcObject=activeQrStream;
    await video.play();
    qs('#qrScanStatus').textContent=detector?'Apunta la cámara al código QR.':'Apunta la cámara al QR. Lector compatible activado.';

    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d',{willReadFrequently:true});

    const scan=async()=>{
      if(!activeQrStream)return;
      try{
        let raw='';
        if(detector){
          const codes=await detector.detect(video);
          raw=codes?.[0]?.rawValue||'';
        }else if(video.readyState>=2 && video.videoWidth && video.videoHeight){
          const maxWidth=720;
          const scale=Math.min(1,maxWidth/video.videoWidth);
          canvas.width=Math.max(1,Math.round(video.videoWidth*scale));
          canvas.height=Math.max(1,Math.round(video.videoHeight*scale));
          ctx.drawImage(video,0,0,canvas.width,canvas.height);
          const frame=ctx.getImageData(0,0,canvas.width,canvas.height);
          const result=window.jsQR(frame.data,frame.width,frame.height,{inversionAttempts:'dontInvert'});
          raw=result?.data||'';
        }
        if(raw){applyQrRaw(raw);return}
      }catch(err){console.warn('QR scan',err)}
      qrScanTimer=setTimeout(scan,detector?250:350);
    };
    scan();
  }catch(err){
    stopQrScanner();
    toast(err?.name==='NotAllowedError'?'No se autorizó la cámara':'No fue posible iniciar el lector QR');
  }
}

qs('#btnScanQr')?.addEventListener('click',startQrScanner);
qs('#btnStopQr')?.addEventListener('click',stopQrScanner);


qs('#btnMockLink').onclick=async()=>{
  if(!hasFamilySession()){
    toast('Inicia sesión antes de vincular una cartilla');
    show('login');
    return;
  }
  const folio=qs('#linkFolio').value.trim();
  const token=qs('#linkToken').value.trim();
  if(!folio || !token){toast('Necesito folio y código de acceso');return}
  const m=state.members.find(x=>x.id===currentMemberId);
  try{
    if(backendReady){
      if(m){
        await linkCurrentMemberReal(folio,token);
        await loadMembersFromSupabase();
        currentMemberId=m.id;
        show('card');toast('Cartilla conectada con Vacunas a Tiempo');
      }else{
        const added=await addExistingMemberFromPortal(folio,token);
        show('card');
        toast(added.existing?'Esta cartilla ya estaba en tu familia':'Cartilla recuperada con todos sus registros');
      }
    }else{
      if(!m){toast('Necesitas conexión a internet para recuperar una cartilla existente');return}
      m.link={status:'pendiente_conexion',folio,tokenHint:token.slice(-4),capturedAt:new Date().toISOString()};
      save();show('card');toast('Vínculo guardado localmente');
    }
  }catch(err){toast(err.message||'No fue posible conectar la cartilla')}
};


qs('#btnReset').onclick=()=>{
  if(confirm('¿Borrar solo los datos de prueba de VAT Familias en este dispositivo?')){
    localStorage.removeItem(KEY);state=defaultState();currentMemberId=null;show('welcome');toast('Demo reiniciada')
  }
};

if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{});
show('welcome');
refreshEvidencePendingCount().catch(()=>{});



function diagnosticRow(label,ok,detail){
  return '<div class="diagnostic-row '+(ok?'pass':'warn')+'"><span>'+(ok?'✓':'!')+'</span><div><strong>'+escapeHtml(label)+'</strong><small>'+escapeHtml(detail||'')+'</small></div></div>';
}

async function runDiagnostics(){
  const box=qs('#diagnosticsList');if(!box)return;
  const rows=[];
  rows.push(['Conexión actual',navigator.onLine,navigator.onLine?'En línea':'Sin conexión: la captura local debe seguir disponible']);
  rows.push(['Contexto seguro',window.isSecureContext,'Necesario para cámara y funciones PWA']);
  rows.push(['Cámara disponible',!!navigator.mediaDevices?.getUserMedia,'El permiso se solicita solo al probar o escanear QR']);
  rows.push(['Lector QR',('BarcodeDetector' in window)||typeof window.jsQR==='function',('BarcodeDetector' in window)?'Lector nativo disponible':'Lector jsQR de respaldo']);
  rows.push(['Almacenamiento local',(()=>{try{localStorage.setItem('vat_diag','1');localStorage.removeItem('vat_diag');return true}catch{return false}})(),'Permite conservar capturas cuando no hay internet']);
  rows.push(['IndexedDB',('indexedDB' in window),'Usado para conservar fotos pendientes offline']);
  let swOk=false;
  if('serviceWorker' in navigator){
    try{swOk=!!(await navigator.serviceWorker.getRegistration('./'))}catch{}
  }
  rows.push(['PWA / Service Worker',swOk,'Permite abrir recursos esenciales aunque falle la conexión']);
  const standalone=matchMedia('(display-mode: standalone)').matches || navigator.standalone===true;
  rows.push(['Instalada como app',standalone,standalone?'Abierta en modo app':'En navegador; puedes agregarla a pantalla de inicio']);
  box.innerHTML=rows.map(r=>diagnosticRow(r[0],r[1],r[2])).join('');
}

async function testDiagnosticCamera(){
  if(!navigator.mediaDevices?.getUserMedia){toast('Este navegador no ofrece acceso a cámara');return}
  const video=qs('#diagnosticVideo');
  try{
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
    video.srcObject=stream;video.classList.remove('hidden');await video.play();
    toast('Cámara disponible. La vista se cerrará en unos segundos.');
    setTimeout(()=>{
      stream.getTracks().forEach(t=>t.stop());
      video.pause();video.srcObject=null;video.classList.add('hidden');
      runDiagnostics();
    },5000);
  }catch(err){
    toast(err?.name==='NotAllowedError'?'Permiso de cámara denegado':'No fue posible abrir la cámara');
    runDiagnostics();
  }
}

qs('#btnRunDiagnostics')?.addEventListener('click',runDiagnostics);
qs('#btnTestCamera')?.addEventListener('click',testDiagnosticCamera);

function startAssisted(){
  assistedDraft={cartilla:null,name:'',date:'',dose:'',lot:'',institution:'',notes:''};
  assistedStep=1;
  qs('#assistDate').value='';
  qs('#assistLot').value='';
  clearEvidenceInput('assist');
  renderAssistedStep();
  show('assisted');
}

function renderAssistedStep(){
  qsa('.wizard-step').forEach(x=>x.classList.remove('active'));
  qs('#wizardStep'+assistedStep).classList.add('active');
  qs('#wizardProgress').textContent=assistedStep+' de 6';
  const titles=['Vamos paso a paso','Cartilla','Vacuna','Fecha','Dosis','Lote','Confirmar'];
  qs('#wizardTitle').textContent=titles[assistedStep]||'Captura asistida';
  if(assistedStep===6) renderAssistSummary();
}

function nextAssist(step){
  assistedStep=step;
  renderAssistedStep();
}

qsa('[data-cartilla]').forEach(b=>b.onclick=()=>{
  assistedDraft.cartilla=b.dataset.cartilla;
  nextAssist(2);
});

qsa('[data-vaccine]').forEach(b=>b.onclick=()=>{
  assistedDraft.name=b.dataset.vaccine;
  nextAssist(3);
});

qs('#assistDateNext').onclick=()=>{
  const d=qs('#assistDate').value;
  if(!d){toast('Elige una fecha o toca “No sé la fecha exacta”');return}
  assistedDraft.date=d;
  nextAssist(4);
};
qs('#assistDateUnknown').onclick=()=>{
  assistedDraft.date='';
  nextAssist(4);
};

qsa('[data-dose]').forEach(b=>b.onclick=()=>{
  assistedDraft.dose=b.dataset.dose||'';
  nextAssist(5);
});

qs('#assistLotNext').onclick=()=>{
  assistedDraft.lot=qs('#assistLot').value.trim();
  nextAssist(6);
};
qs('#assistNoLot').onclick=()=>{
  assistedDraft.lot='';
  nextAssist(6);
};

function renderAssistSummary(){
  const m=state.members.find(x=>x.id===currentMemberId);
  const rows=[
    ['Paciente',m?.name||''],
    ['Vacuna',assistedDraft.name||'No especificada'],
    ['Fecha',assistedDraft.date||'No especificada'],
    ['Dosis',assistedDraft.dose||'No especificada'],
    ['Lote',assistedDraft.lot||'No registrado'],
    ['Origen','Capturado por la familia']
  ];
  qs('#assistSummary').innerHTML=rows.map(r=>'<div class="summary-row"><span>'+escapeHtml(r[0])+'</span><strong>'+escapeHtml(r[1])+'</strong></div>').join('');
}

qs('#assistEdit').onclick=()=>nextAssist(2);

qs('#assistSave').onclick=async()=>{
  const m=state.members.find(x=>x.id===currentMemberId);
  if(!m)return;
  let v={
    id:id(),
    name:assistedDraft.name||'No especificada',
    dose:assistedDraft.dose,
    date:assistedDraft.date,
    lot:assistedDraft.lot,
    institution:'',
    notes:assistedDraft.cartilla==='si'?'Capturado con cartilla a la mano':'Capturado de memoria',
    status:'capturado_familia',
    source:'familia',
    captureMode:'asistido'
  };
  v.syncStatus='pending';
  const hadEvidence=!!assistEvidenceFile;
  let evidenceResult={saved:false,queued:false};

  try{
    if(backendReady && navigator.onLine)v=await saveVaccineToSupabase(m,v);
  }catch(err){
    if(!isOfflineError(err)){toast(err.message||'No se pudo guardar el antecedente');return}
    v.syncStatus='pending';
  }

  if(assistEvidenceFile){
    try{
      evidenceResult=await persistEvidenceForVaccine(
        v.id,
        m.id,
        assistEvidenceFile,
        v.syncStatus==='synced' && navigator.onLine
      );
    }catch(photoErr){
      console.warn(photoErr);
      toast('El antecedente se guardó, pero no pude conservar la foto');
    }
  }

  m.vaccines=m.vaccines||[];
  m.vaccines.push({
    ...v,
    evidenceCount:evidenceResult.saved?1:0,
    evidencePending:evidenceResult.queued
  });
  save();updateConnectionBadge();clearEvidenceInput('assist');show('card');

  if(v.syncStatus==='pending' || evidenceResult.queued){
    toast(hadEvidence?'Antecedente y foto guardados en este dispositivo; se sincronizarán al volver internet.':'Antecedente guardado offline; se sincronizará automáticamente.');
  }else if(!hadEvidence)toast('Antecedente guardado en tu cuenta');
  else if(evidenceResult.saved)toast('Antecedente y foto guardados');
};


async function ensureFamilyAccount(profile){
  if(!sb || !session?.user)return null;
  const uid=session.user.id;
  const {data:existing,error:readErr}=await sb.from('family_accounts').select('*').eq('user_id',uid).maybeSingle();
  if(readErr)throw readErr;
  if(existing){familyAccountId=existing.id;return existing}

  const pending=profile||JSON.parse(localStorage.getItem('vat_family_pending_profile')||'null')||{};
  const payload={
    user_id:uid,
    display_name:pending.name||session.user.user_metadata?.display_name||session.user.email?.split('@')[0]||'Familia',
    phone:pending.phone||null,
    terms_accepted_at:new Date().toISOString(),
    privacy_notice_version:'beta-2026-11',
    privacy_accepted_at:new Date().toISOString()
  };
  const {data,error}=await sb.from('family_accounts').insert(payload).select('*').single();
  if(error)throw error;
  localStorage.removeItem('vat_family_pending_profile');
  familyAccountId=data.id;
  return data;
}

async function loadMembersFromSupabase(){
  if(!sb || !familyAccountId)return;
  const localMembers=[...(state.members||[])];
  const {data,error}=await sb.from('family_members')
    .select(`id,full_name,curp,birth_date,sex,relationship_to_account,link_status,linked_patient_id,
      family_vaccine_entries(
        id,vaccine_code,dose_code,application_date,lot_number,manufacturer,institution_name,notes,
        source,verification_status,linked_vaccination_id,verified_at,verification_notes,created_at
      )`)
    .eq('family_account_id',familyAccountId)
    .order('created_at',{ascending:true});
  if(error)throw error;
  const remote=(data||[]).map(x=>({
    id:x.id,name:x.full_name,curp:x.curp||'',dob:x.birth_date||'',sex:x.sex||'',
    relationship:x.relationship_to_account||'hijo',syncStatus:'synced',
    vaccines:(x.family_vaccine_entries||[]).map(v=>({
      id:v.id,
      name:v.vaccine_code,
      dose:v.dose_code||'',
      date:v.application_date||'',
      lot:v.lot_number||'',
      manufacturer:v.manufacturer||'',
      institution:v.institution_name||'',
      notes:v.notes||'',
      source:v.source||'familia',
      status:v.verification_status||'capturado_familia',
      linkedVaccinationId:v.linked_vaccination_id||null,
      verifiedAt:v.verified_at||null,
      verificationNotes:v.verification_notes||'',
      syncStatus:'synced'
    })),
    linkStatus:x.link_status,
    linkedPatientId:x.linked_patient_id||null
  }));

  const byId=new Map(remote.map(m=>[m.id,m]));
  for(const local of localMembers){
    const existing=byId.get(local.id);
    if(existing){
      existing.cardCache=local.cardCache||existing.cardCache;
      existing.cardCacheAt=local.cardCacheAt||existing.cardCacheAt;
      const remoteVax=new Map((existing.vaccines||[]).map(v=>[v.id,v]));
      for(const lv of (local.vaccines||[])){
        if(lv.syncStatus==='pending' && !remoteVax.has(lv.id))existing.vaccines.push(lv);
      }
    }else if(local.syncStatus==='pending'){
      remote.push(local);
      byId.set(local.id,local);
    }
  }
  state.members=remote;
  save();
}

async function syncAccountFromSupabase(){
  if(!sb)return false;
  const {data:{session:s}}=await sb.auth.getSession();
  session=s||null;
  if(!session)return false;

  const acct=await ensureFamilyAccount();
  state.account={
    name:acct.display_name||session.user.email?.split('@')[0]||'Familia',
    phone:acct.phone||'',
    email:session.user.email||'',
    familyName:session.user.user_metadata?.family_name||state.account?.familyName||''
  };
  await loadMembersFromSupabase();
  backendReady=true;
  await syncPendingLocalData();
  save();
  return true;
}

async function registerFamilyAccount(name,phone,familyName,email,password){
  if(!sb)throw new Error('Supabase no disponible');
  localStorage.setItem('vat_family_pending_profile',JSON.stringify({name,phone,familyName,email}));
  const {data,error}=await sb.auth.signUp({
    email,
    password,
    options:{
      data:{display_name:name,family_name:familyName||''},
      emailRedirectTo:authReturnUrl()
    }
  });
  if(error)throw error;
  if(data.session){
    session=data.session;
    const acct=await ensureFamilyAccount({name,phone,familyName,email});
    familyAccountId=acct.id;
    backendReady=true;
    return {confirmed:true};
  }
  return {confirmed:false};
}

async function signInFamily(email,password){
  if(!sb)throw new Error('Supabase no disponible');
  const {data,error}=await sb.auth.signInWithPassword({email,password});
  if(error)throw error;
  session=data.session;
  const acct=await ensureFamilyAccount();
  familyAccountId=acct.id;
  state.account={
    name:acct.display_name||email.split('@')[0],
    phone:acct.phone||'',
    email,
    familyName:session.user.user_metadata?.family_name||''
  };
  await loadMembersFromSupabase();
  backendReady=true;
  await syncPendingLocalData();
  save();
}

async function saveMemberToSupabase(m){
  if(!backendReady || !sb || !familyAccountId)return {...m,syncStatus:'pending'};
  const payload={
    id:m.id,
    family_account_id:familyAccountId,
    full_name:m.name,
    curp:m.curp||null,
    birth_date:m.dob||null,
    sex:m.sex||null,
    relationship_to_account:m.relationship||'hijo',
    guardian_name:state.account?.name||null
  };
  const {data,error}=await sb.from('family_members').upsert(payload,{onConflict:'id'}).select('*').single();
  if(error)throw error;
  return {
    ...m,id:data.id,linkStatus:data.link_status,linkedPatientId:data.linked_patient_id||null,syncStatus:'synced'
  };
}

async function saveVaccineToSupabase(member,v){
  if(!backendReady || !sb || !session?.user)return v;
  const payload={
    id:v.id,
    family_member_id:member.id,
    vaccine_code:v.name||'No especificada',
    dose_code:v.dose||null,
    application_date:v.date||null,
    lot_number:v.lot||null,
    manufacturer:v.manufacturer||null,
    institution_name:v.institution||null,
    notes:v.notes||null,
    source:'familia',
    verification_status:'capturado_familia',
    created_by:session.user.id
  };
  const {data,error}=await sb.from('family_vaccine_entries')
    .upsert(payload,{onConflict:'id'})
    .select('id,vaccine_code,dose_code,application_date,lot_number,manufacturer,institution_name,notes,source,verification_status,linked_vaccination_id,verified_at,verification_notes')
    .single();
  if(error)throw error;
  return {
    ...v,
    id:data.id,
    name:data.vaccine_code,
    dose:data.dose_code||'',
    date:data.application_date||'',
    lot:data.lot_number||'',
    manufacturer:data.manufacturer||'',
    institution:data.institution_name||'',
    notes:data.notes||'',
    source:data.source||'familia',
    status:data.verification_status||'capturado_familia',
    linkedVaccinationId:data.linked_vaccination_id||null,
    verifiedAt:data.verified_at||null,
    verificationNotes:data.verification_notes||'',
    syncStatus:'synced'
  };
}

async function syncPendingLocalData(){
  if(!backendReady || !sb || !session?.user || !familyAccountId || !navigator.onLine)return;
  let changed=false;
  for(let i=0;i<state.members.length;i++){
    let member=state.members[i];
    if(member.syncStatus==='pending'){
      try{
        member=await saveMemberToSupabase(member);
        state.members[i]=member;changed=true;
      }catch(err){
        if(isOfflineError(err))break;
        console.warn('No se pudo sincronizar integrante',err);
        continue;
      }
    }
    member.vaccines=member.vaccines||[];
    for(let j=0;j<member.vaccines.length;j++){
      const vaccine=member.vaccines[j];
      if(vaccine.syncStatus!=='pending')continue;
      try{
        member.vaccines[j]=await saveVaccineToSupabase(member,vaccine);
        changed=true;
      }catch(err){
        if(isOfflineError(err))break;
        console.warn('No se pudo sincronizar vacuna',err);
      }
    }
  }

  if(await syncPendingEvidenceQueue())changed=true;
  if(await syncPendingReminders())changed=true;

  if(changed){
    save();
    updateConnectionBadge();
    const current=state.members.find(x=>x.id===currentMemberId);
    if(current && document.querySelector('#viewCard.active'))refreshUnifiedCard(current);
  }
}

async function linkCurrentMemberReal(folio,token){
  if(!backendReady || !sb || !session)throw new Error('Inicia sesión para vincular');
  const m=state.members.find(x=>x.id===currentMemberId);
  if(!m)throw new Error('Selecciona primero a un integrante');
  const {data,error}=await sb.rpc('family_app_link_from_portal',{
    p_family_member_id:m.id,
    p_folio:folio,
    p_token:token
  });
  if(error)throw error;
  if(!data?.ok)throw new Error(data?.error||'No fue posible vincular');
  m.linkStatus='vinculado';
  m.link={status:'vinculado',folio,patientRecordId:data.patient_record_id,unitId:data.unit_id};
  save();
  return data;
}

async function logoutFamily(){
  if(sb)await sb.auth.signOut();
  session=null;familyAccountId=null;backendReady=false;
  state=defaultState();currentMemberId=null;save();show('welcome');
}


if(sb){
  sb.auth.onAuthStateChange((event,newSession)=>{
    session=newSession||session;
    if(event==='PASSWORD_RECOVERY'){
      session=newSession||session;
      show('resetPassword');
      toast('Enlace válido. Crea una contraseña nueva.');
    }
  });
}

(async function bootBackend(){
  try{
    if(sb){
      const {data:{session:s}}=await sb.auth.getSession();
      session=s||null;
    }

    if(session?.user && state.account){
      show('home');
    }else{
      show('welcome');
    }

    const ok=await syncAccountFromSupabase();
    if(ok)show('home');
  }catch(e){
    console.warn('VAT Familias backend',e);
    if(session?.user && state.account){
      show('home');
      toast('Sin conexión con la nube; usando la copia de este dispositivo');
    }else{
      show('welcome');
    }
  }
})();

qs('#btnLogout').onclick=()=>logoutFamily();

function updateConnectionBadge(){
  const badge=qs('#connectionBadge');if(!badge)return;
  const online=navigator.onLine;
  const pending=pendingSyncCount();
  badge.textContent=!online?'Sin conexión':pending?pending+' pendiente'+(pending===1?'':'s'):'En línea';
  badge.classList.toggle('offline',!online||pending>0);
}
window.addEventListener('online',async()=>{
  updateConnectionBadge();
  await syncPendingLocalData();
  const m=state.members.find(x=>x.id===currentMemberId);
  if(m && document.querySelector('#viewCard.active'))refreshUnifiedCard(m);
});
window.addEventListener('offline',updateConnectionBadge);
updateConnectionBadge();



function bindEvidencePicker(inputSelector,previewSelector,setter){
  const input=qs(inputSelector), preview=qs(previewSelector);
  if(!input||!preview)return;
  input.addEventListener('change',()=>{
    const file=input.files?.[0]||null;
    setter(file);
    if(!file){preview.classList.add('hidden');preview.removeAttribute('src');return}
    if(!file.type.startsWith('image/')){toast('Selecciona una imagen');input.value='';setter(null);return}
    const url=URL.createObjectURL(file);
    preview.src=url;preview.classList.remove('hidden');
    preview.onload=()=>URL.revokeObjectURL(url);
  });
}

bindEvidencePicker('#quickEvidence','#quickEvidencePreview',f=>quickEvidenceFile=f);
bindEvidencePicker('#assistEvidence','#assistEvidencePreview',f=>assistEvidenceFile=f);

async function prepareEvidenceImage(file){
  if(!file)return null;
  if(file.size>15*1024*1024)throw new Error('La foto es demasiado grande. Intenta otra imagen.');
  const bitmap=await createImageBitmap(file);
  const maxSide=2000;
  const scale=Math.min(1,maxSide/Math.max(bitmap.width,bitmap.height));
  const w=Math.max(1,Math.round(bitmap.width*scale));
  const h=Math.max(1,Math.round(bitmap.height*scale));
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0,w,h);
  bitmap.close?.();
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('No se pudo preparar la foto')),'image/jpeg',0.86));
  return blob;
}

async function sha256Hex(blob){
  const buf=await blob.arrayBuffer();
  const hash=await crypto.subtle.digest('SHA-256',buf);
  return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('');
}

async function uploadPreparedEvidenceBlob(entryId,blob){
  if(!blob || !backendReady || !session?.user || !entryId)return null;
  const uid=session.user.id;
  const sha=await sha256Hex(blob);

  const {data:existing,error:existingErr}=await sb.from('family_evidence')
    .select('id,storage_path')
    .eq('vaccine_entry_id',entryId)
    .eq('sha256',sha)
    .maybeSingle();
  if(existingErr)throw existingErr;
  if(existing)return existing;

  const fileId=crypto.randomUUID?.()||id();
  const path=uid+'/'+entryId+'/'+fileId+'.jpg';
  const {error:upErr}=await sb.storage.from('family-evidence').upload(path,blob,{
    contentType:'image/jpeg',
    upsert:false,
    cacheControl:'3600'
  });
  if(upErr)throw upErr;

  const {data,error}=await sb.from('family_evidence').insert({
    vaccine_entry_id:entryId,
    storage_bucket:'family-evidence',
    storage_path:path,
    mime_type:'image/jpeg',
    file_size_bytes:blob.size,
    sha256:sha,
    created_by:uid
  }).select('id,storage_path').single();
  if(error){
    await sb.storage.from('family-evidence').remove([path]).catch(()=>{});
    throw error;
  }
  return data;
}

async function uploadVaccineEvidence(entryId,file){
  if(!file)return null;
  const blob=await prepareEvidenceImage(file);
  return uploadPreparedEvidenceBlob(entryId,blob);
}

async function queueEvidenceOffline(entryId,memberId,file){
  if(!file || !entryId)return null;
  const blob=await prepareEvidenceImage(file);
  const record={
    id:id(),
    entryId,
    memberId:memberId||null,
    ownerUserId:session?.user?.id||null,
    blob,
    size:blob.size,
    createdAt:new Date().toISOString(),
    attempts:0
  };
  await evidenceStorePut(record);
  await refreshEvidencePendingCount();
  return record;
}

function markLocalEvidenceSynced(entryId){
  for(const member of state.members){
    const vaccine=(member.vaccines||[]).find(v=>v.id===entryId);
    if(vaccine){
      vaccine.evidencePending=false;
      vaccine.evidenceCount=Number(vaccine.evidenceCount||0)+1;
      break;
    }
  }
  save();
}

async function syncPendingEvidenceQueue(){
  if(!backendReady || !sb || !session?.user || !navigator.onLine)return false;
  let changed=false;
  const rows=await evidenceStoreAll().catch(()=>[]);
  for(const row of rows){
    if(row.ownerUserId && row.ownerUserId!==session.user.id)continue;
    const member=state.members.find(m=>m.id===row.memberId);
    const vaccine=member?.vaccines?.find(v=>v.id===row.entryId);
    if(!vaccine || vaccine.syncStatus==='pending')continue;
    try{
      await uploadPreparedEvidenceBlob(row.entryId,row.blob);
      await evidenceStoreDelete(row.id);
      markLocalEvidenceSynced(row.entryId);
      changed=true;
    }catch(err){
      if(isOfflineError(err))break;
      console.warn('No se pudo sincronizar evidencia',err);
      try{
        row.attempts=Number(row.attempts||0)+1;
        row.lastError=String(err?.message||err||'error').slice(0,180);
        await evidenceStorePut(row);
      }catch{}
    }
  }
  await refreshEvidencePendingCount();
  return changed;
}

async function persistEvidenceForVaccine(entryId,memberId,file,canUpload){
  if(!file)return {saved:false,queued:false};
  const blob=await prepareEvidenceImage(file);
  if(canUpload){
    try{
      await uploadPreparedEvidenceBlob(entryId,blob);
      return {saved:true,queued:false};
    }catch(err){
      console.warn('Evidencia irá a cola offline',err);
    }
  }
  const record={
    id:id(),
    entryId,
    memberId:memberId||null,
    ownerUserId:session?.user?.id||null,
    blob,
    size:blob.size,
    createdAt:new Date().toISOString(),
    attempts:0
  };
  await evidenceStorePut(record);
  await refreshEvidencePendingCount();
  return {saved:false,queued:true};
}

function clearEvidenceInput(kind){
  const input=qs(kind==='quick'?'#quickEvidence':'#assistEvidence');
  const preview=qs(kind==='quick'?'#quickEvidencePreview':'#assistEvidencePreview');
  if(input)input.value='';
  if(preview){preview.classList.add('hidden');preview.removeAttribute('src')}
  if(kind==='quick')quickEvidenceFile=null;else assistEvidenceFile=null;
}


function scheduleDateLabel(v){
  if(!v)return 'Fecha por definir';
  try{return new Date(v+'T12:00:00').toLocaleDateString('es-MX',{day:'numeric',month:'long',year:'numeric'})}catch{return v}
}

async function getScheduleInput(member){
  if(backendReady && sb && session?.user){
    const {data,error}=await sb.rpc('family_member_schedule_input',{p_family_member_id:member.id});
    if(error)throw error;
    if(!data?.ok)throw new Error(data?.error||'No se pudo calcular el esquema');
    return data;
  }

  const all=(member.vaccines||[]).map(v=>({
    vaccine:v.name,dose:v.dose,date:v.date,lot:v.lot,source:v.source||'familia',
    verification_status:v.status||'capturado_familia'
  }));
  return {
    ok:true,
    member:{id:member.id,name:member.name,birth_date:member.dob,link_status:member.linkStatus||'independiente'},
    professional_vaccinations:all.filter(v=>v.source==='profesional'),
    verified_family_vaccinations:all.filter(v=>v.verification_status==='verificado'),
    unverified_family_vaccinations:all.filter(v=>v.source!=='profesional'&&v.verification_status!=='verificado')
  };
}

async function renderMemberSchedule(member,preloadedInput){
  const panel=qs('#schedulePanel');if(!panel)return;
  const memberId=member.id;
  panel.innerHTML='<div class="schedule-loading">Calculando próximas vacunas…</div>';
  try{
    const engine=window.VATClinicalEngine;
    if(!engine)throw new Error('Motor clínico no disponible');
    const input=preloadedInput||await getScheduleInput(member);
    if(currentMemberId!==memberId)return;
    const birth=input.member?.birth_date||member.dob;
    if(!birth){
      panel.innerHTML='<div class="schedule-alert">Agrega la fecha de nacimiento para calcular las próximas vacunas.</div>';
      return;
    }

    const professional=input.professional_vaccinations||[];
    const verified=input.verified_family_vaccinations||[];
    const unverified=input.unverified_family_vaccinations||[];
    const trusted=[...professional,...verified];
    const reported=[...trusted,...unverified.filter(v=>v.date)];
    const trustedEval=engine.evaluate({birth,vaccinations:trusted});
    const reportedEval=engine.evaluate({birth,vaccinations:reported});
    const independent=trusted.length===0;
    const e=independent?reportedEval:trustedEval;
    const preliminary=unverified.length>0;
    const next=e.nextDose;
    const due=e.items.filter(x=>['due','special','out_of_time'].includes(x.status)).slice(0,4);

    let note='';
    if(independent && preliminary){
      note='<div class="schedule-alert"><b>Orientación preliminar:</b> este cálculo usa antecedentes capturados por la familia que aún no han sido verificados.</div>';
    }else if(preliminary){
      note='<div class="schedule-alert">Hay '+unverified.length+' antecedente(s) familiar(es) por confirmar. Algunos pendientes podrían cambiar cuando sean verificados.</div>';
    }else{
      note='<div class="schedule-ok">Cálculo basado en registros profesionales y/o antecedentes familiares verificados.</div>';
    }

    const nextDate=next?.minimumDate||next?.targetDate||'';
    const reminderButton=next?'<button class="secondary" type="button" id="btnSaveReminder">🔔 Guardar recordatorio</button>':'';
    panel.innerHTML=`
      <div class="schedule-overview">
        <div class="schedule-top">
          <div>
            <p class="eyebrow">PRÓXIMAS VACUNAS</p>
            <h3>${escapeHtml(e.level)}</h3>
            <p class="muted">Motor de Vacunación 2026 · ${escapeHtml(e.age?.label||'')}</p>
          </div>
          <div class="schedule-score"><b>${e.progressPercent}%</b><small>avance evaluable</small></div>
        </div>
        ${next?`<div class="schedule-next">
          <span class="muted">Siguiente orientación</span>
          <strong>${escapeHtml(next.vaccine)} · ${escapeHtml(next.dose)}</strong>
          <div class="date">${next.status==='due'?'Pendiente ahora':next.status==='out_of_time'?'Requiere valoración':scheduleDateLabel(nextDate)}</div>
          <div class="muted">${escapeHtml(next.action||'')}</div>
          <div class="schedule-actions">${reminderButton}</div>
        </div>`:'<div class="schedule-ok">No se detectó una próxima dosis dentro de las reglas evaluadas.</div>'}
        ${note}
        ${due.length?`<div class="schedule-due">${due.map(x=>`<div class="schedule-dose"><div><b>${escapeHtml(x.vaccine)} · ${escapeHtml(x.dose)}</b><br><small>${escapeHtml(x.label)}</small></div><small>${x.targetDate?scheduleDateLabel(x.targetDate):''}</small></div>`).join('')}</div>`:''}
      </div>
    `;

    const btn=qs('#btnSaveReminder');
    if(btn&&next)btn.onclick=()=>saveEngineReminder(member,next,btn);
  }catch(err){
    console.warn('VAT schedule',err);
    if(currentMemberId===memberId)panel.innerHTML='<div class="schedule-alert">No pudimos calcular las próximas vacunas en este momento.</div>';
  }
}

function getLocalReminders(){
  try{return JSON.parse(localStorage.getItem('vat_family_reminders')||'[]')}catch{return []}
}

function putLocalReminder(reminder){
  const reminders=getLocalReminders();
  const key=[reminder.memberId,reminder.ruleId,reminder.targetDate||''].join('|');
  const idx=reminders.findIndex(r=>[r.memberId,r.ruleId,r.targetDate||''].join('|')===key);
  const next={...reminder,pendingSync:reminder.pendingSync!==false};
  if(idx>=0)reminders[idx]={...reminders[idx],...next};
  else reminders.push(next);
  localStorage.setItem('vat_family_reminders',JSON.stringify(reminders));
}

function removeLocalReminder(memberId,ruleId,targetDate){
  const key=[memberId,ruleId,targetDate||''].join('|');
  const reminders=getLocalReminders().filter(r=>[r.memberId,r.ruleId,r.targetDate||''].join('|')!==key);
  localStorage.setItem('vat_family_reminders',JSON.stringify(reminders));
}

async function syncPendingReminders(){
  if(!backendReady || !session?.user || !navigator.onLine)return false;
  const reminders=getLocalReminders();
  let changed=false;
  for(const reminder of reminders.filter(r=>r.pendingSync!==false)){
    const member=state.members.find(m=>m.id===reminder.memberId);
    if(!member || member.syncStatus==='pending')continue;
    const payload={
      family_member_id:reminder.memberId,
      engine_rule_id:reminder.ruleId,
      vaccine_code:reminder.vaccine,
      dose_code:reminder.dose||null,
      target_date:reminder.targetDate||null,
      remind_days_before:7,
      status:reminder.status||'activo',
      created_by:session.user.id,
      updated_at:new Date().toISOString()
    };
    try{
      const {error}=await sb.from('family_reminders').upsert(payload,{
        onConflict:'family_member_id,engine_rule_id,target_date',
        ignoreDuplicates:false
      });
      if(error)throw error;
      removeLocalReminder(reminder.memberId,reminder.ruleId,reminder.targetDate);
      changed=true;
    }catch(err){
      if(isOfflineError(err))break;
      console.warn('No se pudo sincronizar recordatorio',err);
    }
  }
  return changed;
}


async function loadMemberReminders(memberId){
  const local=getLocalReminders()
    .filter(r=>r.memberId===memberId)
    .map(r=>({
      id:null,
      memberId:r.memberId,
      ruleId:r.ruleId,
      vaccine:r.vaccine,
      dose:r.dose||'',
      targetDate:r.targetDate||'',
      status:r.status||'activo',
      pendingSync:r.pendingSync!==false,
      local:true
    }));

  if(!backendReady || !session?.user || !navigator.onLine)return local;

  const {data,error}=await sb.from('family_reminders')
    .select('id,family_member_id,engine_rule_id,vaccine_code,dose_code,target_date,remind_days_before,status,created_at,updated_at')
    .eq('family_member_id',memberId)
    .order('target_date',{ascending:true});
  if(error)throw error;

  const remote=(data||[]).map(r=>({
    id:r.id,
    memberId:r.family_member_id,
    ruleId:r.engine_rule_id,
    vaccine:r.vaccine_code,
    dose:r.dose_code||'',
    targetDate:r.target_date||'',
    status:r.status||'activo',
    pendingSync:false,
    local:false
  }));

  const keys=new Set(remote.map(r=>[r.memberId,r.ruleId,r.targetDate||''].join('|')));
  for(const r of local){
    const key=[r.memberId,r.ruleId,r.targetDate||''].join('|');
    if(!keys.has(key))remote.push(r);
  }
  return remote;
}

function reminderDateLabel(v){
  if(!v)return 'Sin fecha definida';
  try{return new Date(v+'T12:00:00').toLocaleDateString('es-MX',{day:'2-digit',month:'short',year:'numeric'})}catch{return v}
}

async function renderReminders(){
  const member=state.members.find(x=>x.id===currentMemberId);
  if(!member){show('home');return}
  const name=qs('#reminderMemberName');
  if(name)name.textContent=member.name||'esta cartilla';
  const list=qs('#remindersList');
  const empty=qs('#emptyReminders');
  if(!list||!empty)return;
  list.innerHTML='<div class="schedule-loading">Cargando recordatorios…</div>';
  try{
    const reminders=await loadMemberReminders(member.id);
    list.innerHTML='';
    empty.classList.toggle('hidden',reminders.length>0);
    reminders.forEach(r=>{
      const row=document.createElement('article');
      row.className='reminder-row '+(r.status!=='activo'?'inactive':'');
      const statusLabel=r.pendingSync?'Pendiente de sincronizar':r.status==='activo'?'Activo':r.status==='completado'?'Completado':'Desactivado';
      row.innerHTML=`
        <div class="reminder-main">
          <strong>${escapeHtml(r.vaccine||'Vacuna')} · ${escapeHtml(r.dose||'Dosis')}</strong>
          <span>${escapeHtml(reminderDateLabel(r.targetDate))}</span>
          <small>${escapeHtml(statusLabel)}</small>
        </div>
        <div class="reminder-actions">
          ${r.id?'<button class="secondary compact" data-reminder-toggle="'+escapeHtml(r.id)+'" data-reminder-status="'+escapeHtml(r.status)+'">'+(r.status==='activo'?'Desactivar':'Reactivar')+'</button>':''}
          <button class="ghost compact" data-reminder-delete="${escapeHtml(r.id||'local')}" data-rule="${escapeHtml(r.ruleId||'')}" data-date="${escapeHtml(r.targetDate||'')}">Eliminar</button>
        </div>`;
      list.appendChild(row);
    });

    qsa('[data-reminder-toggle]').forEach(btn=>btn.onclick=()=>toggleReminder(btn.dataset.reminderToggle,btn.dataset.reminderStatus));
    qsa('[data-reminder-delete]').forEach(btn=>btn.onclick=()=>deleteReminder(member,btn.dataset.reminderDelete,btn.dataset.rule,btn.dataset.date));
  }catch(err){
    list.innerHTML='<div class="schedule-alert">No pudimos cargar los recordatorios. Puedes volver a intentarlo.</div>';
  }
}

async function toggleReminder(reminderId,currentStatus){
  const next=currentStatus==='activo'?'descartado':'activo';
  try{
    const {error}=await sb.from('family_reminders')
      .update({status:next,updated_at:new Date().toISOString()})
      .eq('id',reminderId);
    if(error)throw error;
    toast(next==='activo'?'Recordatorio reactivado':'Recordatorio desactivado');
    await renderReminders();
  }catch(err){toast(err.message||'No fue posible actualizar el recordatorio')}
}

async function deleteReminder(member,reminderId,ruleId,targetDate){
  if(!confirm('¿Eliminar este recordatorio?'))return;
  try{
    if(reminderId==='local'){
      removeLocalReminder(member.id,ruleId,targetDate);
    }else{
      const {error}=await sb.from('family_reminders').delete().eq('id',reminderId);
      if(error)throw error;
      removeLocalReminder(member.id,ruleId,targetDate);
    }
    toast('Recordatorio eliminado');
    await renderReminders();
  }catch(err){toast(err.message||'No fue posible eliminar el recordatorio')}
}

async function saveEngineReminder(member,item,button){
  const target=item.minimumDate||item.targetDate||'';
  const local={
    memberId:member.id,
    ruleId:item.id,
    vaccine:item.vaccine,
    dose:item.dose||'',
    targetDate:target,
    createdAt:new Date().toISOString(),
    pendingSync:true
  };

  if(!backendReady || !session?.user || !navigator.onLine){
    putLocalReminder(local);
    button.textContent='✓ Recordatorio guardado';
    button.classList.add('reminder-saved');
    button.disabled=true;
    toast('Recordatorio guardado en este dispositivo; se sincronizará al volver internet');
    return;
  }

  const payload={
    family_member_id:member.id,
    engine_rule_id:item.id,
    vaccine_code:item.vaccine,
    dose_code:item.dose||null,
    target_date:target||null,
    remind_days_before:7,
    status:'activo',
    created_by:session.user.id,
    updated_at:new Date().toISOString()
  };

  try{
    const {error}=await sb.from('family_reminders').upsert(payload,{
      onConflict:'family_member_id,engine_rule_id,target_date',
      ignoreDuplicates:false
    });
    if(error)throw error;
    removeLocalReminder(member.id,item.id,target);
    button.textContent='✓ Recordatorio guardado';
    button.classList.add('reminder-saved');
    button.disabled=true;
    toast('Recordatorio guardado en VAT Familias');
  }catch(err){
    if(!isOfflineError(err))throw err;
    putLocalReminder(local);
    button.textContent='✓ Recordatorio guardado';
    button.classList.add('reminder-saved');
    button.disabled=true;
    toast('Recordatorio guardado localmente; se sincronizará al volver internet');
  }
}
