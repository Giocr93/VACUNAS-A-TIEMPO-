const SUPABASE_URL='https://kvnvgevogxivkwoswbqh.supabase.co';
const SUPABASE_KEY='sb_publishable_psg1CQIq1Y9tDJmd2qsfUA_DSY5COw2';
const sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
let currentStatus='';
let items=[];

const qs=s=>document.querySelector(s);
const qsa=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(msg){const t=qs('#toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2200)}
function fmtDate(v){if(!v)return 'No especificada';try{return new Date(v+'T12:00:00').toLocaleDateString('es-MX')}catch{return v}}
function statusMeta(s){
  if(s==='verificado')return ['verified','Verificado'];
  if(s==='requiere_aclaracion')return ['clarify','Requiere aclaración'];
  if(s==='rechazado')return ['rejected','Rechazado'];
  return ['family','Capturado por familia'];
}

async function loadQueue(){
  qs('#btnRefresh').disabled=true;
  try{
    const {data:{session}}=await sb.auth.getSession();
    if(!session){
      qs('#authError').classList.remove('hidden');
      qs('#mainView').classList.add('hidden');
      qs('#btnLogoutProfessional')?.classList.add('hidden');
      return;
    }
    qs('#authError').classList.add('hidden');
    qs('#mainView').classList.remove('hidden');
    qs('#btnLogoutProfessional')?.classList.remove('hidden');
    qs('#sessionLabel').textContent=session.user.email||'Sesión profesional activa';

    const {data,error}=await sb.rpc('family_professional_review_queue',{p_status:currentStatus||null});
    if(error)throw error;
    if(!data?.ok)throw new Error(data?.error||'No autorizado');
    items=data.items||[];
    render();
  }catch(err){
    toast(err.message||'No fue posible cargar la bandeja');
  }finally{
    qs('#btnRefresh').disabled=false;
  }
}

function render(){
  const q=qs('#queue');q.innerHTML='';
  qs('#countLabel').textContent=items.length+' '+(items.length===1?'registro':'registros');
  qs('#empty').classList.toggle('hidden',items.length>0);
  items.forEach(x=>{
    const [cls,label]=statusMeta(x.verification_status);
    const card=document.createElement('article');
    card.className='review-card';
    card.innerHTML=`
      <div class="head">
        <div>
          <h3>${esc(x.family_member_name)}</h3>
          <div class="muted">${x.curp?'CURP '+esc(x.curp):'Sin CURP'} · Capturado por ${esc(x.family_account_name||'familia')}</div>
        </div>
        <span class="status ${cls}">${label}</span>
      </div>
      <div class="meta">
        <div><span>Vacuna</span><strong>${esc(x.vaccine_code||'No especificada')}</strong></div>
        <div><span>Dosis</span><strong>${esc(x.dose_code||'No especificada')}</strong></div>
        <div><span>Fecha</span><strong>${fmtDate(x.application_date)}</strong></div>
        <div><span>Lote</span><strong>${esc(x.lot_number||'No registrado')}</strong></div>
      </div>
      <div class="meta">
        <div><span>Institución</span><strong>${esc(x.institution_name||'No especificada')}</strong></div>
        <div><span>Evidencias</span><strong>${(x.evidence||[]).length}</strong></div>
        <div><span>Registro profesional</span><strong>${x.patient_record_id?'Vinculado':'No vinculado'}</strong></div>
        <div><span>Observación familiar</span><strong>${esc(x.notes||'Sin notas')}</strong></div>
      </div>
      ${(x.evidence||[]).length?'<div class="evidence-actions"><button class="evidence-load" type="button" data-evidence-id="'+esc(x.entry_id)+'">📷 Ver evidencia ('+(x.evidence||[]).length+')</button></div><div class="evidence-gallery hidden" data-gallery="'+esc(x.entry_id)+'"></div>':''}
      <div class="notes">
        <textarea data-notes="${esc(x.entry_id)}" placeholder="Observaciones de la revisión (opcional)"></textarea>
      </div>
      <div class="actions">
        <button class="ok" data-action="verificado" data-id="${esc(x.entry_id)}">✓ Verificar antecedente</button>
        <button class="warn" data-action="requiere_aclaracion" data-id="${esc(x.entry_id)}">? Requiere aclaración</button>
        <button class="bad" data-action="rechazado" data-id="${esc(x.entry_id)}">✕ Rechazar</button>
        ${x.verification_status==='verificado'&&!x.incorporated
          ?'<button class="promote" data-promote-id="'+esc(x.entry_id)+'">＋ Incorporar al expediente</button>'
          :x.incorporated?'<span class="incorporated-badge">✓ Ya incorporado al expediente</span>':''}
      </div>
    `;
    q.appendChild(card);
  });
  qsa('[data-action]').forEach(b=>b.onclick=()=>review(b.dataset.id,b.dataset.action));
  qsa('[data-promote-id]').forEach(b=>b.onclick=()=>promoteToRecord(b.dataset.promoteId,b));
  qsa('[data-evidence-id]').forEach(b=>b.onclick=()=>loadEvidenceImages(b.dataset.evidenceId,b));
}

async function loadEvidenceImages(entryId,trigger){
  const x=items.find(item=>item.entry_id===entryId);
  const gallery=qs('[data-gallery="'+CSS.escape(entryId)+'"]');
  if(!x||!gallery)return;
  if(gallery.dataset.loaded==='1'){
    gallery.classList.toggle('hidden');
    trigger.textContent=gallery.classList.contains('hidden')?'📷 Ver evidencia ('+(x.evidence||[]).length+')':'Ocultar evidencia';
    return;
  }

  trigger.disabled=true;
  trigger.textContent='Cargando evidencia…';
  gallery.classList.remove('hidden');

  for(const ev of (x.evidence||[])){
    const wrap=document.createElement('button');
    wrap.className='evidence-thumb';wrap.type='button';wrap.textContent='Cargando foto…';
    gallery.appendChild(wrap);
    try{
      const {data,error}=await sb.storage.from(ev.bucket||'family-evidence').download(ev.path);
      if(error)throw error;
      const url=URL.createObjectURL(data);
      wrap.innerHTML='<img src="'+url+'" alt="Evidencia de cartilla"><span>Ver foto</span>';
      wrap.onclick=()=>openEvidence(url);
    }catch(err){
      wrap.textContent='No se pudo cargar la foto';
      wrap.disabled=true;
    }
  }

  gallery.dataset.loaded='1';
  trigger.disabled=false;
  trigger.textContent='Ocultar evidencia';
}

function openEvidence(url){
  const modal=qs('#evidenceModal');
  const img=qs('#evidenceModalImg');
  img.src=url;modal.classList.remove('hidden');
}

async function review(entryId,decision){
  const ta=qs('[data-notes="'+CSS.escape(entryId)+'"]');
  const notes=ta?.value.trim()||'';
  const labels={verificado:'verificar',requiere_aclaracion:'marcar para aclaración',rechazado:'rechazar'};
  if(!confirm('¿Confirmas '+labels[decision]+' este antecedente?'))return;

  qsa('[data-id="'+CSS.escape(entryId)+'"]').forEach(b=>b.disabled=true);
  try{
    const {data,error}=await sb.rpc('family_professional_review_entry',{
      p_entry_id:entryId,
      p_decision:decision,
      p_notes:notes||null
    });
    if(error)throw error;
    if(!data?.ok){
      if(data?.error==='application_date_required_for_verification'){
        throw new Error('Para verificarla como aplicación de VAT necesitamos la fecha de aplicación. Marca “Requiere aclaración” si la familia no la indicó.');
      }
      if(data?.error==='linked_patient_missing'){
        throw new Error('La cartilla está vinculada, pero falta enlazarla al paciente profesional antes de verificar.');
      }
      if(data?.error==='verified_record_requires_vat_edit'){
        throw new Error('Este antecedente ya creó una aplicación en VAT. Cualquier cambio debe hacerse desde el expediente profesional.');
      }
      throw new Error(data?.error||'No fue posible revisar');
    }
    toast(decision==='verificado'
      ?'Antecedente verificado. Aún no se incorpora al expediente.'
      :'Revisión guardada');
    await loadQueue();
  }catch(err){
    toast(err.message||'No fue posible guardar la revisión');
    qsa('[data-id="'+CSS.escape(entryId)+'"]').forEach(b=>b.disabled=false);
  }
}


async function promoteToRecord(entryId,button){
  const ta=qs('[data-notes="'+CSS.escape(entryId)+'"]');
  const notes=ta?.value.trim()||'';
  if(!confirm('¿Incorporar este antecedente verificado al expediente profesional? Esta acción creará o enlazará un registro clínico, pero no descontará inventario.'))return;
  button.disabled=true;
  try{
    const {data,error}=await sb.rpc('family_professional_promote_entry',{
      p_entry_id:entryId,
      p_notes:notes||null
    });
    if(error)throw error;
    if(!data?.ok){
      if(data?.error==='entry_must_be_verified_first')throw new Error('Primero verifica el antecedente.');
      if(data?.error==='application_date_required_for_incorporation')throw new Error('Se necesita fecha de aplicación para incorporarlo al expediente.');
      throw new Error(data?.error||'No fue posible incorporar');
    }
    toast(data.vat_record_created||data.canonical_record_created
      ?'Antecedente incorporado al expediente'
      :'El expediente ya contenía este antecedente');
    await loadQueue();
  }catch(err){
    toast(err.message||'No fue posible incorporar al expediente');
    button.disabled=false;
  }
}

qsa('.filter').forEach(b=>b.onclick=()=>{
  qsa('.filter').forEach(x=>x.classList.remove('active'));
  b.classList.add('active');
  currentStatus=b.dataset.status||'';
  loadQueue();
});
qs('#btnRefresh').onclick=loadQueue;
loadQueue();
qs('#closeEvidence').onclick=()=>{qs('#evidenceModal').classList.add('hidden');qs('#evidenceModalImg').removeAttribute('src')};
qs('#evidenceModal').addEventListener('click',e=>{if(e.target===qs('#evidenceModal'))qs('#closeEvidence').click()});


qs('#professionalLogin')?.addEventListener('submit',async e=>{
  e.preventDefault();
  const email=qs('#professionalEmail').value.trim();
  const password=qs('#professionalPassword').value;
  if(!email||!password){toast('Escribe correo y contraseña');return}
  const btn=qs('#btnProfessionalLogin');
  btn.disabled=true;
  try{
    const {error}=await sb.auth.signInWithPassword({email,password});
    if(error)throw error;
    await loadQueue();
  }catch(err){
    toast(err.message||'No fue posible iniciar sesión');
  }finally{
    btn.disabled=false;
  }
});

qs('#btnLogoutProfessional')?.addEventListener('click',async()=>{
  await sb.auth.signOut();
  items=[];
  qs('#queue').innerHTML='';
  qs('#countLabel').textContent='0 registros';
  qs('#sessionLabel').textContent='';
  qs('#mainView').classList.add('hidden');
  qs('#authError').classList.remove('hidden');
  qs('#btnLogoutProfessional').classList.add('hidden');
  toast('Sesión cerrada');
});

/* Intake pilot: explicit refresh, scoped unit, 20 records per request. */
(()=>{
const host=document.querySelector('#intakeQueueHost');if(!host)return;
const open=document.querySelector('#btnOpenIntake');
let unit='',offset=0,busy=false;
const rpc=async(name,args)=>{const {data,error}=await sb.rpc(name,args);if(error)throw error;return data};
function node(tag,text,parent){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(parent)parent.append(e);return e}
function button(text,parent,handler){const b=node('button',text,parent);b.type='button';b.onclick=handler;return b}
async function load(){
 if(busy)return;busy=true;host.replaceChildren();
 try{
 const {data:{session}}=await sb.auth.getSession();if(!session)throw Error('Inicia sesión');
 if(!unit){const {data,error}=await sb.from('profiles').select('unit_id').eq('id',session.user.id).single();if(error)throw error;unit=data.unit_id;if(!unit)throw Error('No tienes una unidad asignada')}
 const result=await rpc('family_intake_queue',{p_unit:unit,p_offset:offset});
 node('h2','Solicitudes de VAT Familias · '+result.pending+' pendientes',host);
 const toolbar=node('div',null,host);button('Actualizar',toolbar,load);
 if(offset>0)button('Anterior',toolbar,()=>{offset=Math.max(0,offset-20);load()});
 if(offset+20<result.pending)button('Siguiente',toolbar,()=>{offset+=20;load()});
 if(!result.items.length)node('p','No hay solicitudes en esta página.',host);
 for(const x of result.items){
 const card=node('article',null,host);card.className='review-card';
 node('h3',x.full_name,card);node('p',[x.curp||'Sin CURP',x.birth_date||'Sin nacimiento',x.relationship_to_account].join(' · '),card);
 const check=button('Revisar identidad y duplicados',card,async()=>{
 check.disabled=true;
 try{
 const d=await rpc('family_intake_duplicate_check',{p_request:x.id});
 const candidates=await rpc('family_intake_candidates',{p_request:x.id});
 const detail=node('div',null,card);
 node('p',d.curp_match||d.name_birth_match?'Posible coincidencia: no crear otro expediente.':'Sin coincidencias exactas detectadas. Verifica documentos de identidad.',detail);
 const verified=node('input',null,detail);verified.type='checkbox';const label=node('label',null,detail);label.append(verified,document.createTextNode(' Verifiqué identidad y autorización del titular o tutor.'));
 const approve=async(first,pat,mat,existing,trigger)=>{
 if(!verified.checked){toast('Confirma la verificación de identidad y autorización');return}
 if(!confirm('¿Confirmas la incorporación o vinculación al padrón?'))return;
 trigger.disabled=true;try{await rpc('family_intake_approve',{p_request:x.id,p_first_name:first,p_paternal:pat,p_maternal:mat,p_existing_patient:existing,p_verified:true});toast('Solicitud aprobada');await load()}catch(e){toast(e.message);trigger.disabled=false}
 };
 for(const p of candidates||[]){const b=button('Vincular: '+[p.first_name,p.paternal_surname,p.maternal_surname].filter(Boolean).join(' '),detail,()=>approve(null,null,null,p.id,b))}
 if(!d.curp_match&&!d.name_birth_match){
 const fields=['Nombre(s)','Apellido paterno','Apellido materno'].map(t=>{const l=node('label',t,detail);const i=node('input',null,l);i.maxLength=150;return i});
 const b=button('Aprobar alta nueva',detail,()=>approve(...fields.map(i=>i.value.trim()),null,b));
 }
 }catch(e){toast(e.message);check.disabled=false}
 });
 const notes=node('textarea',null,card);notes.placeholder='Observaciones para la familia';notes.maxLength=1000;
 for(const [decision,title] of [['correccion','Solicitar corrección'],['rechazado','Rechazar']]){
 const b=button(title,card,async()=>{if(!notes.value.trim()){toast('Escribe una observación');return}if(!confirm('¿Confirmas esta decisión?'))return;b.disabled=true;try{await rpc('family_intake_review',{p_request:x.id,p_decision:decision,p_notes:notes.value.trim()});await load()}catch(e){toast(e.message);b.disabled=false}})
 }
 }
 }catch(e){node('p',e.message||'No se pudo cargar la bandeja',host)}finally{busy=false}
}
open.onclick=()=>{host.hidden=!host.hidden;if(!host.hidden)load()};
document.querySelector('#btnLogoutProfessional')?.addEventListener('click',()=>{unit='';offset=0;host.hidden=true;host.replaceChildren()});
})();
