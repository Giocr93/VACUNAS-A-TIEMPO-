#!/usr/bin/env bash
set -euo pipefail
rm -rf dist
mkdir -p dist

python3 - <<'PY'
from html.parser import HTMLParser
from urllib.parse import urljoin,urlparse,urldefrag
from urllib.request import Request,urlopen
from pathlib import Path
import re,sys

BASE='https://vacunasatiempo.netlify.app/'
OUT=Path('dist')
seen=set()

def fetch(u):
    req=Request(u,headers={'User-Agent':'VAT-Netlify-Bootstrap/2.3.4.26'})
    with urlopen(req,timeout=30) as r:
        return r.read()

def save(u):
    u,_=urldefrag(u)
    p=urlparse(u)
    if p.netloc!=urlparse(BASE).netloc:
        return None
    path=p.path or '/'
    if path.endswith('/'):
        path+='index.html'
    rel=path.lstrip('/') or 'index.html'
    if rel in seen:
        return OUT/rel
    seen.add(rel)
    try:
        data=fetch(u)
    except Exception as e:
        print('WARN',u,e,file=sys.stderr)
        return None
    d=OUT/rel
    d.parent.mkdir(parents=True,exist_ok=True)
    d.write_bytes(data)
    return d

class P(HTMLParser):
    def __init__(self):
        super().__init__(); self.urls=[]
    def handle_starttag(self,t,a):
        d=dict(a)
        for k in ('src','href'):
            if d.get(k):
                self.urls.append(d[k])

# Descargar versión pública actual
idx=save(BASE)
if not idx:
    raise SystemExit('No se pudo descargar producción')

p=P()
p.feed(idx.read_text('utf-8',errors='ignore'))
for u in p.urls:
    save(urljoin(BASE,u))

for u in ('service-worker.js','manifest.webmanifest','version.json','Vacunas_a_Tiempo.html'):
    save(urljoin(BASE,u))

# Expandir assets del service worker
sw=OUT/'service-worker.js'
if sw.exists():
    t=sw.read_text('utf-8',errors='ignore')
    for q in re.findall(r'''["'](\.?\.?/[^"'?#]+|[^"'?#]+\.(?:js|css|html|json|webmanifest|png|jpg|jpeg|svg|ico|webp))["']''',t,re.I):
        save(urljoin(BASE,q))

# Expandir recursos CSS
for css in list(OUT.rglob('*.css')):
    t=css.read_text('utf-8',errors='ignore')
    base_css=urljoin(BASE,css.relative_to(OUT).as_posix())
    for q in re.findall(r'url\(([^)]+)\)',t,re.I):
        q=q.strip(' \\"\'')
        if q and not q.startswith(('data:','#')):
            save(urljoin(base_css,q))

portal=OUT/'js/modules/module-28-vat-v19291-family-portal.js'
if not portal.exists():
    raise SystemExit('Falta módulo Portal Familiar')

s=portal.read_text('utf-8')

# Reemplazar COMPLETA la función peligrosa, sin depender de coincidencia exacta del código viejo
start=s.find('async function directPublishPortalAccess(p){')
end=s.find('async function publishPortalAccess(p){',start)
if start<0 or end<0:
    raise SystemExit('No se encontró directPublishPortalAccess')

safe_direct = r'''async function directPublishPortalAccess(p){
 if(!p||!navigator.onLine||!window.VATCloud?.getClient)return false;
 try{
  const session=await waitForCloudSession(8000);if(!session)return false;
  const c=await window.VATCloud.getClient();

  // v2.3.4.26: consulta estrictamente dirigida al paciente actual.
  // Nunca descargar el padrón completo para publicar un portal.
  const curp=String(p?.curp||'').trim().toUpperCase();
  const ids=[p?._syncId,p?.id,p?.globalPatientId,p?.global_patient_id,p?.canonicalPatientId,p?.patientCanonicalId,curp?('curp-'+curp):'']
   .filter(v=>v!=null&&String(v).trim()!=='').map(String);

  const pullPatientRows=async()=>{
   if(!ids.length)return [];
   const {data:rows,error}=await c.from('sync_records')
    .select('record_id,entity,payload,version,updated_at,deleted,unit_id')
    .eq('entity','patients')
    .eq('deleted',false)
    .in('record_id',[...new Set(ids)])
    .limit(20);
   if(error)throw error;
   return Array.isArray(rows)?rows:[];
  };

  let list=await pullPatientRows();
  let remote=list.find(r=>samePatientRemote(r,p));

  if(!remote){
    const rid=String(p._syncId||p.id);
    const payload={...p};
    delete payload._syncState;delete payload._version;delete payload._updatedAt;
    const op={
      op_id:'portal-patient-'+Date.now(),
      entity:'patients',
      record_id:rid,
      base_version:0,
      payload,
      deleted:false,
      changed_at:new Date().toISOString(),
      device_id:localStorage.getItem('vat_cloud_device_id')||'portal-direct',
      origin:'portal_direct_publish'
    };
    const {data:push,error:pe}=await c.rpc('sync_push_records',{p_records:[op]});
    if(pe)throw pe;
    const rr=Array.isArray(push)?push[0]:null;

    if(rr?.ok){
      p._syncId=rid;
      p._version=Number(rr.new_version||1);
      p._updatedAt=rr.updated_at||new Date().toISOString();
      remote={record_id:rid,version:p._version,payload};
    }else{
      list=await pullPatientRows();
      remote=list.find(r=>samePatientRemote(r,p));
      if(!remote)return false;
    }
  }

  const rid=String(remote.record_id);
  const {data:pub,error:pubErr}=await c.rpc('family_portal_publish_access',{
    p_patient_record_id:rid,
    p_folio:String(p.portalPatientCode||''),
    p_token:String(p.portalAccessToken||''),
    p_code:String(p.portalAccessCode||''),
    p_active:p.portalAccessActive!==false,
    p_issued_at:p.portalAccessIssuedAt||new Date().toISOString()
  });
  if(pubErr)throw pubErr;
  if(!pub?.ok)return false;

  p.portalAccessPublishedAt=new Date().toISOString();
  window.save?.();
  return true;
 }catch(e){
  console.warn('Publicación estable Portal Familiar:',e);
  return false;
 }
}
'''

s=s[:start]+safe_direct+s[end:]

# Desactivar completamente la publicación masiva histórica
start=s.find('async function publishLegacyFamilyAccesses(){')
end=s.find('async function openStaff',start)
if start>=0 and end>start:
    s=s[:start]+"""async function publishLegacyFamilyAccesses(){
 // v2.3.4.26: desactivado deliberadamente para evitar egress masivo.
 return {ok:true,skipped:true,reason:'mass_publish_disabled'};
}
"""+s[end:]

# Eliminar cualquier scheduler antiguo de publicación masiva
start=s.find('let legacyPublishTimer=null;')
if start>=0:
    end=s.find('function init(){',start)
    if end>start:
        s=s[:start]+"// v2.3.4.26: sin publicación masiva al foco/reconexión/sync.\n\n"+s[end:]

# Quitar llamada automática al iniciar si aún existe
s=s.replace(
"if(familyRoute){ document.getElementById('app')?.classList.add('hidden'); document.getElementById('login')?.classList.add('hidden'); hashLogin(); } else { setTimeout(()=>publishLegacyFamilyAccesses(),0); }",
"if(familyRoute){ document.getElementById('app')?.classList.add('hidden'); document.getElementById('login')?.classList.add('hidden'); hashLogin(); } else { /* v2.3.4.26: sin publicación masiva */ }"
)

# Validaciones duras
segment=s[s.find('async function directPublishPortalAccess'):s.find('async function publishPortalAccess')]
if "p_since:'1970-01-01T00:00:00.000Z'" in segment:
    raise SystemExit('Persistió lectura completa dentro de Portal Familiar')
if 'scheduleLegacyPublish' in s:
    raise SystemExit('Persistió scheduler de publicación masiva')

portal.write_text(s,'utf-8')

# v2.3.4.26: normalizar filtros unit_id antes de que lleguen a PostgREST.
# unit_id es UUID en Supabase; versiones previas añadían también el nombre humano
# de la unidad al operador in.(...), provocando HTTP 400 y dejando sync en Error.
idxp=OUT/'index.html'
if idxp.exists():
    html=idxp.read_text('utf-8',errors='ignore')
    shim=r"""<script id="vat-unit-id-uuid-guard">
(function(){
  if(window.__VAT_UNIT_ID_UUID_GUARD__) return;
  window.__VAT_UNIT_ID_UUID_GUARD__=true;
  const nativeFetch=window.fetch;
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  window.fetch=function(input,init){
    try{
      const raw=(typeof input==='string')?input:(input&&input.url);
      if(raw){
        const u=new URL(raw,location.href);
        if(u.pathname.endsWith('/rest/v1/sync_records')){
          const v=u.searchParams.get('unit_id');
          if(v && /^in\.\(/.test(v)){
            const inner=v.slice(3,-1);
            const good=inner.split(',').map(x=>decodeURIComponent(x).trim()).filter(x=>uuid.test(x));
            if(good.length){
              u.searchParams.set('unit_id','in.('+good.join(',')+')');
              if(typeof input==='string') input=u.toString();
              else input=new Request(u.toString(),input);
            } else {
              u.searchParams.delete('unit_id');
              if(typeof input==='string') input=u.toString();
              else input=new Request(u.toString(),input);
            }
          }
        }
      }
    }catch(e){ console.warn('VAT unit_id guard',e); }
    return nativeFetch.call(this,input,init);
  };
})();
</script>"""
    if 'vat-unit-id-uuid-guard' not in html:
        if '<head>' in html:
            html=html.replace('<head>','<head>'+shim,1)
        else:
            html=shim+html
        idxp.write_text(html,'utf-8')

# v2.3.4.26: corregir ReferenceError allRemote en reconciliación de pendientes.
# La rutina optimizada remoteForOps ya existe y debe consultar únicamente
# los registros que fallaron en el segundo intento.
for js in OUT.rglob('*.js'):
    txt=js.read_text('utf-8',errors='ignore')
    if 'await allRemote()' in txt:
        txt=txt.replace('const latest=await allRemote();','const latest=await remoteForOps(retryBad);')
        txt=txt.replace('await allRemote()','await remoteForOps(retryBad)')
        js.write_text(txt,'utf-8')

# Validar que no quede ninguna llamada ejecutable a allRemote
remaining=[]
for js in OUT.rglob('*.js'):
    txt=js.read_text('utf-8',errors='ignore')
    if 'await allRemote()' in txt:
        remaining.append(str(js))
if remaining:
    raise SystemExit('Persistió allRemote en: '+', '.join(remaining))

# Altas familiares: conservar recursos de producción y agregar solo el módulo.
family_module=OUT/'js/modules/module-106-family-registration.js'
family_module.parent.mkdir(parents=True,exist_ok=True)
family_module.write_text("(function(){\n'use strict';\nconst ID='vatFamilyGlobalRows', INFO='vatFamilyGlobalInfo';\nlet rows=[], owner='', loaded=0, busy=false, error='', generation=0, lastList=null, queued=false;\nfunction el(tag,value){const n=document.createElement(tag);if(value!==undefined)n.textContent=value;return n;}\nfunction identity(){const u=window.VATIdentity?.current?.()||window.VAT_ACTIVE_USER||window.getCurrentUser?.();return u&&String(u.role||'').toLowerCase()==='administrador'?String(u.id||u.user_id||u.uid||u.email||u.username||''):'';}\nfunction norm(v){return String(v||'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toUpperCase().trim();}\nfunction clean(){document.getElementById(ID)?.remove();document.getElementById(INFO)?.remove();document.getElementById('vatCluesCatalogLookup')?.remove();}\nfunction reset(next){generation++;rows=[];loaded=0;error='';busy=false;owner=next;clean();}\nfunction render(){\n const key=identity(),list=document.getElementById('pList');\n if(key!==owner)reset(key);\n if(!key||!list){clean();if(lastList){rows=[];loaded=0;generation++;busy=false;}lastList=null;return;}\n if(lastList!==list){lastList=list;loaded=0;}\n const q=norm(document.getElementById('pSearch')?.value);\n const filtered=rows.filter(r=>norm([r.full_name,r.curp,r.birth_date,r.guardian_name,'VAT Familias sin confirmar'].join(' ')).includes(q));\n let info=document.getElementById(INFO);\n if(!info){info=el('div');info.id=INFO;info.className='muted mini';list.parentNode.insertBefore(info,list);const catalog=el('div');const catalogButton=el('button','Consultar catálogo nacional CLUES');catalogButton.type='button';catalogButton.className='btn secondary';catalogButton.onclick=()=>{if(!window.VATClues){alert('Catálogo no disponible');return;}const d=el('dialog');d.style.cssText='width:min(92vw,620px);max-height:85vh;overflow:auto;padding:16px;';const host=el('div');const close=el('button','Cerrar');close.type='button';close.onclick=()=>d.close();d.append(el('h3','Unidades públicas de referencia'),el('p','Consulta de catálogo. No crea unidades operativas ni modifica adscripciones.'),host,close);document.body.append(d);window.VATClues.mount(host);host.querySelector('details')?.setAttribute('open','');d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();};catalog.append(catalogButton);list.parentNode.insertBefore(catalog,list);catalog.id='vatCluesCatalogLookup';const b=el('button','Actualizar registros familiares');b.type='button';b.className='btn secondary';b.onclick=()=>refresh(true);info.append(el('span'),b);}\n const label=busy?' · Consultando registros familiares…':error?' · No se pudo consultar VAT Familias: '+error:' · '+filtered.length+' registros de VAT Familias sin confirmar'+(rows.length===200?' (límite de 200)':'');\n if(info.firstChild.textContent!==label)info.firstChild.textContent=label;\n const table=list.querySelector('table');\n const fingerprint=JSON.stringify([q,filtered.map(r=>[r.member_id,r.full_name,r.curp,r.birth_date,r.guardian_name,r.possible_duplicate])]);\n let block=document.getElementById(ID);\n if(block&&block.dataset.fingerprint===fingerprint&&((table&&block.parentNode===table)||(!table&&block.parentNode===list)))return;\n block?.remove();\n if(!filtered.length)return;\n block=el(table?'tbody':'div');block.id=ID;block.dataset.fingerprint=fingerprint;\n const cols=table?.querySelector('tr')?.cells?.length||5;\n for(const r of filtered){\n   const entry=el(table?'tr':'article');const cell=el(table?'td':'div');if(table)cell.colSpan=cols;else cell.className='card section';\n   const name=el('strong',r.full_name||'Sin nombre');const tag=el('span','Capturado en VAT Familias — Sin confirmar');tag.className='badge';tag.style.marginLeft='8px';tag.style.color='#92400e';tag.style.background='#fef3c7';\n   cell.append(name,tag,el('div','CURP: '+(r.curp||'Sin CURP')+' · Nacimiento: '+(r.birth_date||'Sin fecha')+' · Unidad: Sin asignar'),el('div',r.possible_duplicate?'Posible coincidencia con expediente profesional. Revisar antes de vincular.':'Registro familiar; no es un expediente clínico confirmado.'));\n   const openButton=el('button','Abrir expediente');openButton.type='button';openButton.className='btn primary';\n   openButton.onclick=()=>{\n     const key=identity();if(!key)return;\n     const view=document.getElementById('view');if(!view){alert('No está disponible la vista del expediente.');return;}\n     if(typeof window.patientRecord!=='function'||!Array.isArray(window.data?.patients)){alert('El expediente nativo no está disponible.');return;}\n     // Referencia temporal: nunca es un alta clínica ni se envía a Supabase.\n     const id='family-review-'+r.member_id;\n     const ref={id,_globalReference:true,_familyReview:true,name:r.full_name,pat:'',mat:'',birth:r.birth_date||'',sex:r.sex==='M'?'Masculino':r.sex==='F'?'Femenino':r.sex||'',curp:r.curp||'',guardian:r.guardian_name||'',address:{},registrationOrigin:'VAT Familias',identityConfirmed:false};\n     if(!ref.birth){alert('El registro requiere fecha de nacimiento para abrir la cartilla.');return;}\n     const prior=window.data.patients.findIndex(p=>p.id===id);\n     if(prior>=0)window.data.patients.splice(prior,1);\n     window.data.patients.push(ref);\n     let root;\n     try{window.patientRecord(id);root=view.querySelector('.smart-record');}\n     finally{window.data.patients=window.data.patients.filter(p=>p!==ref);}\n     if(!root){alert('No se pudo abrir el expediente nativo.');return;}\n     const header=el('header');header.id='vatFamilyIdentityHeader';header.style.cssText='position:sticky;top:0;z-index:20;background:var(--card,#fff);padding:10px;border-bottom:1px solid #d1d5db;';\n     const notice=el('div','Pendiente de confirmación por personal de salud');notice.className='notice';notice.style.cssText='background:#fef3c7;color:#92400e;padding:10px;border-radius:8px;';\n     header.append(el('strong','Origen del registro: VAT Familias'),notice,el('p','Historial familiar no compartido todavía. No interpretar la cartilla como ausencia de vacunas. Vacunación y decisiones clínicas bloqueadas.'));\n     const back=el('button','← Volver al padrón');back.type='button';back.className='btn secondary';back.onclick=()=>{if(typeof window.patients==='function')window.patients();else location.reload();};\n     const actions=el('div');actions.className='row';actions.append(back,confirmButton);header.append(actions);\n     const review=el('section');review.className='card section';review.append(el('h3','Datos para revisión'));\n     const original={full_name:r.full_name,curp:r.curp||'',birth_date:r.birth_date||'',sex:r.sex||'',guardian_name:r.guardian_name||''};\n     const fields={};\n     for(const [k,label] of [['full_name','Nombre completo'],['curp','CURP'],['birth_date','Fecha de nacimiento'],['sex','Sexo registrado'],['guardian_name','Tutor o responsable']]){\n       const l=el('label',label);l.style.cssText='display:grid;gap:4px;margin:8px 0;';\n       const input=el('input');input.type=k==='birth_date'?'date':'text';input.value=original[k];input.readOnly=true;l.append(input);review.append(l);fields[k]=input;\n     }\n     const edit=el('button','Editar datos');edit.type='button';edit.className='btn secondary';\n     const discard=el('button','Descartar cambios');discard.type='button';discard.className='btn secondary';discard.hidden=true;\n     const saveButton=el('button','Guardar correcciones');saveButton.type='button';saveButton.className='btn primary';saveButton.disabled=true;\n     const note=el('p','Las correcciones de identidad se guardan sin confirmar al paciente.');review.append(edit,saveButton,discard,note);header.append(review);\n     const dirty=()=>Object.keys(fields).some(k=>fields[k].value!==original[k]);\n     let saving=false;\n     const update=()=>{confirmButton.disabled=dirty()||saving;saveButton.disabled=!dirty()||saving;back.disabled=saving;discard.disabled=saving;edit.disabled=saving;note.textContent=dirty()?'Guarda o descarta los cambios antes de confirmar.':'Datos guardados. Pendiente de confirmación.';};\n     saveButton.onclick=async()=>{if(saving||!dirty()||identity()!==key)return;const changes=Object.fromEntries(Object.entries(fields).map(([k,input])=>[k,input.value]));saving=true;update();try{\n       const c=await window.VATCloud.getClient();const {data,error}=await c.rpc('vat_review_family_identity_save',{p_member_id:r.member_id,p_original:original,p_changes:changes});if(error)throw error;if(identity()!==key||!root.isConnected)return;\n       Object.assign(original,data);Object.assign(r,data);for(const k of Object.keys(fields)){fields[k].value=original[k]||'';fields[k].readOnly=true;}discard.hidden=true;\n       // La siguiente apertura vuelve a generar el expediente con los datos guardados.\n       if(typeof window.patients==='function'){window.patients();}else location.reload();\n       alert('Correcciones guardadas sin confirmar al paciente. Abre nuevamente su expediente para revisar los datos actualizados.');\n     }catch(e){if(identity()===key)alert('No se pudieron guardar las correcciones: '+String(e?.message||e));}finally{saving=false;update();}};\n     edit.onclick=()=>{for(const input of Object.values(fields))input.readOnly=false;discard.hidden=false;};\n     discard.onclick=()=>{for(const k of Object.keys(fields)){fields[k].value=original[k];fields[k].readOnly=true;}discard.hidden=true;update();};\n     review.addEventListener('input',update);\n     const previousBack=back.onclick;back.onclick=()=>{if(!dirty()||confirm('Hay cambios sin guardar. ¿Descartarlos y salir?'))previousBack();};\n     const leave=e=>{if(root.isConnected&&dirty()){e.preventDefault();e.returnValue='';}};window.addEventListener('beforeunload',leave);\n     const tabs=el('div');tabs.className='row';tabs.style.cssText='display:flex;flex-wrap:wrap;gap:6px;';\n     const showSection=(pattern)=>{const heading=[...root.querySelectorAll('h2,h3,h4')].find(n=>!header.contains(n)&&pattern.test(n.textContent)&&!n.closest('[hidden]'));if(heading)heading.scrollIntoView({block:'start',behavior:'smooth'});else alert('Esta sección no está disponible en el registro sin confirmar.');};\n     for(const [title,pattern] of [['Datos personales',/datos|identidad|información/i],['Cartilla',/cartilla/i],['Citas',/citas/i]]){const t=el('button',title);t.type='button';t.className='btn secondary';t.onclick=()=>showSection(pattern);tabs.append(t);}header.append(tabs);\n     const history=el('section');history.className='card section';history.append(el('h3','Historial vacunal de VAT Familias'));\n     const historyStatus=el('p','Consulta el historial autorizado.');const loadHistory=el('button','Consultar historial familiar');loadHistory.type='button';loadHistory.className='btn secondary';const historyRows=el('div');history.append(historyStatus,loadHistory,historyRows);header.append(history);\n     loadHistory.onclick=async()=>{if(identity()!==key||!root.isConnected)return;loadHistory.disabled=true;historyRows.replaceChildren();historyStatus.textContent='Consultando autorización…';try{const c=await window.VATCloud.getClient();const {data,error}=await c.rpc('vat_admin_family_review_history',{p_member_id:r.member_id});if(error)throw error;if(identity()!==key||!root.isConnected)return;\n       if(!data?.authorized){historyStatus.textContent='La familia aún no ha autorizado la consulta del historial. Esto no significa que no tenga vacunas.';return;}\n       const entries=Array.isArray(data.entries)?data.entries:[];historyStatus.textContent=entries.length?'Registros familiares: no equivalen a aplicaciones verificadas.':'No hay aplicaciones capturadas por la familia en el historial compartido.';\n       for(const v of entries){const item=el('div');item.style.cssText='border-bottom:1px solid #ddd;padding:8px 0;';item.append(el('strong',[v.vaccine_code,v.dose_code].filter(Boolean).join(' · ')),el('div',[v.application_date,v.lot_number,v.institution_name].filter(Boolean).join(' · ')),el('small','Capturada por familiar — Pendiente de validación'));historyRows.append(item);}\n     }catch(e){if(identity()===key&&root.isConnected)historyStatus.textContent='No se pudo consultar el historial: '+String(e?.message||e);}finally{loadHistory.disabled=false;}};\n     root.prepend(header);\n     // Sin una autorización de historial, no presentar cálculos derivados de un historial vacío.\n     function guard(){\n       if(!root.isConnected)return;\n       for(const node of root.querySelectorAll('.smart-grid,.smart-state,.progress-box,.clinical-decision,.action-list,.recovery-line,.booklet-secondary-history'))node.hidden=true;\n       for(const node of root.querySelectorAll('h3,h4')){if(/qué hacer hoy|siguiente paso|plan de recuperación|historial|aplicaciones|análisis|pendientes|semáforo/i.test(node.textContent)){const section=node.closest('.card.inset,.section');if(section&&section!==root&&!section.contains(header))section.hidden=true;}}\n       for(const node of root.querySelectorAll('button,a,input,select,textarea,[onclick]')){\n         if(header.contains(node))continue;\n         if(node.tagName==='BUTTON'||node.tagName==='INPUT'||node.tagName==='SELECT'||node.tagName==='TEXTAREA')node.disabled=true;\n         node.setAttribute('aria-disabled','true');node.style.pointerEvents='none';\n       }\n     }\n     root.addEventListener('click',e=>{if(!header.contains(e.target)&&e.target.closest('button,a,[onclick]')){e.preventDefault();e.stopImmediatePropagation();}},true);\n     guard();const observer=new MutationObserver(()=>{if(root.isConnected)guard();else observer.disconnect();});observer.observe(view,{childList:true,subtree:true});\n   };cell.append(openButton);\n   const confirmButton=el('button','Confirmar paciente y vincular cartilla');confirmButton.type='button';confirmButton.className='btn secondary';confirmButton.onclick=async()=>{\n     const key=identity();if(!key)return;confirmButton.disabled=true;\n     try{\n       const c=await window.VATCloud.getClient();\n       const {data,error}=await c.rpc('vat_superadmin_global_patients');if(error)throw error;\n       if(identity()!==key)return;\n       const matches=(Array.isArray(data)?data:[]).filter(p=>norm([p.first_name,p.paternal_surname,p.maternal_surname].filter(Boolean).join(' '))===norm(r.full_name)&&String(p.birth_date||'')===String(r.birth_date||'')&&(!r.curp||norm(p.curp)===norm(r.curp)));\n       if(matches.length>1){alert('Hay varios expedientes coincidentes. Revisar duplicados antes de confirmar.');return;}\n       if(matches.length===0){\n         if(r.possible_duplicate){alert('Hay una posible coincidencia. Corrige o revisa la identidad antes de incorporar.');return;}\n         const {data:units,error:ue}=await c.from('units').select('id,name').eq('active',true).order('name');if(ue)throw ue;\n         if(identity()!==key)return;\n         if(!units?.length){alert('No hay unidades disponibles.');return;}\n         const dialog=document.createElement('dialog');dialog.style.cssText='width:min(92vw,520px);max-height:85vh;overflow:auto;border:1px solid #cbd5e1;border-radius:16px;padding:20px;';\n         const form=el('form');form.style.cssText='display:grid;gap:12px;';form.append(el('h3','Confirmar identidad'),el('p',r.full_name+' · '+(r.birth_date||'Sin nacimiento')));\n         const words=String(r.full_name||'').trim().split(/\\s+/);\n         const parts={first:words.length>2?words.slice(0,-2).join(' '):words[0]||'',pat:words.length>1?words[words.length>2?words.length-2:1]:'',mat:words.length>2?words.at(-1):''};\n         const fields={};for(const [k,title] of [['first','Nombre(s)'],['pat','Apellido paterno'],['mat','Apellido materno']]){const l=el('label',title);l.style.display='grid';const f=el('input');f.type='text';f.required=k==='first';f.value=parts[k];f.style.width='100%';l.append(f);form.append(l);fields[k]=f;}\n         form.append(el('small','Separación sugerida de nombres y apellidos. Corrige la distribución si es necesario; verifica el nombre completo.'));\n         const label=el('label','Unidad médica');label.style.display='grid';const select=el('select');select.required=true;select.append(new Option('Seleccionar unidad',''));for(const u of units)select.append(new Option(u.name,u.id));if(units.length===1)select.value=units[0].id;label.append(select);form.append(label);\n         const check=el('input');check.type='checkbox';check.required=true;const consent=el('label');consent.append(check,document.createTextNode(' He revisado la identidad y la representación familiar. Confirmo que los datos son correctos.'));form.append(consent,el('small','La cartilla se vinculará automáticamente. Las vacunas familiares no se confirman.'));\n         const submit=el('button','Confirmar y vincular');submit.type='submit';submit.className='btn primary';submit.disabled=true;check.onchange=()=>{submit.disabled=!check.checked;};const cancel=el('button','Cancelar');cancel.type='button';cancel.className='btn secondary';cancel.onclick=()=>dialog.close();form.append(submit,cancel);dialog.append(form);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});\n         form.addEventListener('input',e=>{if(e.target!==check){check.checked=false;submit.disabled=true;}});\n         form.onsubmit=async e=>{e.preventDefault();if(!check.checked||identity()!==key)return;submit.disabled=true;cancel.disabled=true;try{const res=await c.rpc('vat_family_create_confirmed_patient',{p_member_id:r.member_id,p_unit_id:select.value,p_first_name:fields.first.value,p_paternal:fields.pat.value,p_maternal:fields.mat.value});if(res.error)throw res.error;dialog.close();if(identity()!==key)return;alert('Expediente incorporado y cartilla vinculada.');if(window.VATGlobalClinical2332?.openById)await window.VATGlobalClinical2332.openById(res.data);}catch(err){alert('No se pudo incorporar: '+String(err?.message||err));}finally{submit.disabled=!check.checked;cancel.disabled=false;}};\n         dialog.showModal();return;\n       }\n       const p=matches[0];if(!confirm('Confirmar identidad y vincular automáticamente la cartilla de '+r.full_name+' con el expediente de '+(p.registered_unit_name||p.unit_name||'la unidad registrada')+'? Verifica la identidad y representación familiar antes de continuar.'))return;\n       const result=await c.rpc('vat_confirm_family_patient',{p_member_id:r.member_id,p_patient_id:p.id});if(result.error)throw result.error;\n       if(identity()!==key)return;alert('Paciente confirmado y cartilla vinculada.');if(window.VATGlobalClinical2332?.openById)await window.VATGlobalClinical2332.openById(result.data);\n     }catch(e){if(identity()===key)alert('No se pudo confirmar: '+String(e?.message||e));}finally{confirmButton.disabled=false;}\n   };\n   entry.append(cell);block.append(entry);\n }\n (table||list).append(block);\n}\nasync function refresh(force=false){\n const key=identity(),list=document.getElementById('pList');if(key!==owner)reset(key);\n if(!key||!list||busy||(!force&&Date.now()-loaded<30000))return;\n const ticket=++generation;busy=true;error='';render();\n try{const c=await window.VATCloud.getClient();const {data,error:e}=await c.rpc('vat_admin_family_registration_queue');if(e)throw e;if(ticket!==generation||identity()!==key)return;rows=Array.isArray(data)?data:[];}\n catch(e){if(ticket===generation){rows=[];error=String(e?.message||e);}}\n finally{if(ticket===generation){busy=false;loaded=Date.now();render();}}\n}\nfunction schedule(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;render();if(!loaded)refresh();});}\nfunction start(){new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});document.addEventListener('input',e=>{if(e.target.id==='pSearch')schedule();});window.addEventListener('focus',()=>refresh());window.addEventListener('online',()=>refresh());setInterval(()=>{if(document.visibilityState==='visible'&&document.getElementById('pList'))refresh();},30000);schedule();}\nif(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();\n})();",'utf-8')
for page in ('index.html','Vacunas_a_Tiempo.html'):
    target=OUT/page
    if not target.exists():
        if page=='index.html': raise SystemExit('Falta index.html')
        continue
    h=target.read_text('utf-8')
    h=re.sub(r'<script\\b[^>]*src=["\'][^"\']*module-106-family-registration\\.js[^"\']*["\'][^>]*>\\s*</script>', '', h, flags=re.I)
    if '</body>' not in h.lower(): raise SystemExit('Falta cierre body en '+page)
    h=re.sub(r'</body>', '<script src="js/modules/module-106-family-registration.js?v=2.3.4.38"></script></body>', h, count=1, flags=re.I)
    target.write_text(h,'utf-8')


# Mostrar origen persistente en el expediente global nativo.
native_record=OUT/'js/modules/module-89-vat-v2332-global-clinical-record.js'
if not native_record.exists():
    raise SystemExit('Falta módulo nativo de expediente global')
nt=native_record.read_text('utf-8')
marker="/* VAT_FAMILY_IDENTITY_BANNER_V1 */"
if marker not in nt:
    needle="function injectGlobalBanner(ref,j){"
    if needle not in nt:
        raise SystemExit('No se encontró encabezado nativo del expediente')
    nt=nt.replace(needle,needle+"""
 /* VAT_FAMILY_IDENTITY_BANNER_V1 */
 const clinical=j?.patient?.clinical_data||{};
 if(clinical.registrationOrigin==='VAT Familias'){
   const mount=document.querySelector('#view .smart-record')||document.querySelector('#view > .card');
   if(mount&&!mount.querySelector('#vatFamilyIdentityHeader')){
     const header=document.createElement('div');header.id='vatFamilyIdentityHeader';
     header.style.cssText='position:sticky;top:0;z-index:5;background:var(--card,#fff);padding:10px;border-bottom:1px solid #d1d5db;';
     const origin=document.createElement('div');origin.textContent='Origen del registro: VAT Familias';
     const state=document.createElement('div');state.textContent=clinical.identityConfirmed===true?'Confirmado por personal de salud':'Pendiente de confirmación';
     state.style.cssText=clinical.identityConfirmed===true?'color:#166534;background:#dcfce7;padding:8px;border-radius:8px;':'color:#92400e;background:#fef3c7;padding:8px;border-radius:8px;';
     header.append(origin,state);
     if(clinical.identityConfirmed===true&&clinical.identityConfirmedAt){const date=document.createElement('small');date.textContent='Fecha de confirmación: '+String(clinical.identityConfirmedAt).slice(0,10);header.append(date);}
     mount.prepend(header);
   }
 }
""",1)
    native_record.write_text(nt,'utf-8')


# Catálogo CLUES compartido: copia estática del mismo catálogo nacional.
clues_dir=OUT/'clues/202610'
clues_dir.mkdir(parents=True,exist_ok=True)
clues_base='https://vacunasatiempofamilias.netlify.app/clues/202610/'
import json
for filename in ['states.json']+[f'{i:02}.json' for i in range(1,33)]:
    blob=fetch(clues_base+filename)
    if not isinstance(json.loads(blob),list):
        raise SystemExit('Catálogo CLUES inválido: '+filename)
    (clues_dir/filename).write_bytes(blob)
(OUT/'clues-picker.js').write_text("/* Static national CLUES, October 2026. No database requests for searching. */\nwindow.VATClues=(()=>{\n const base='./clues/202610/', cache=new Map();\n const normalize=x=>String(x||'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toUpperCase();\n const institutionGroups=new Map([\n ['SECRETARIA DE SALUD','SSA'],['SERVICIOS MEDICOS ESTATALES','SSA'],\n ['SERVICIOS DE SALUD IMSS BIENESTAR','IMSS-Bienestar'],['INSTITUTO MEXICANO DEL SEGURO SOCIAL REGIMEN BIENESTAR','IMSS-Bienestar'],\n ['INSTITUTO MEXICANO DEL SEGURO SOCIAL','IMSS'],['INSTITUTO DE SEGURIDAD Y SERVICIOS SOCIALES DE LOS TRABAJADORES DEL ESTADO','ISSSTE'],\n ['PETROLEOS MEXICANOS','PEMEX'],['SECRETARIA DE LA DEFENSA NACIONAL','SEDENA'],['SECRETARIA DE MARINA','SEMAR']\n ]);\n const institutionOf=r=>institutionGroups.get(normalize(r[3]).trim());\n const publicClinical=r=>!!institutionOf(r)&&!/(ALMACEN|OFICINA|ADMINISTRATIV|JURISDICCION SANITARIA|LABORATORIO DE SALUD PUBLICA|CENTRO DE DISTRIBUCION)/.test(normalize(r[7]));\n async function read(file){if(!cache.has(file)){const p=fetch(base+file).then(r=>{if(!r.ok)throw Error('Catálogo no disponible');return r.json()});cache.set(file,p);p.catch(()=>cache.delete(file));}return cache.get(file)}\n async function lookup(code,stateId){\n  const key=normalize(code).trim();\n  if(!/^[A-Z]{5}[0-9]{6}$/.test(key))return null;\n  const states=await read('states.json');\n  const candidates=stateId?states.filter(s=>s.id===stateId):states;\n  for(const state of candidates){\n   const rows=await read(state.id+'.json');\n   const r=rows.find(r=>r[0]===key&&publicClinical(r)&&r[6]==='EN OPERACION');\n   if(r)return {clues:r[0],name:r[1],officialName:r[2],institution:r[3],institutionGroup:institutionOf(r),state:state.id,stateName:state.name,municipality:r[4],locality:r[5],status:r[6],type:r[7],neighborhood:r[8],street:r[9]};\n  }\n  return null;\n }\n const jurisdictionMap={\"BENITOJUAREZ\":\"I - Pánuco\",\"CHALMA\":\"I - Pánuco\",\"CHICONAMEL\":\"I - Pánuco\",\"CHICONTEPEC\":\"I - Pánuco\",\"ELHIGO\":\"I - Pánuco\",\"OZULUAMADEMASCARENAS\":\"I - Pánuco\",\"PANUCO\":\"I - Pánuco\",\"PLATONSANCHEZ\":\"I - Pánuco\",\"PUEBLOVIEJO\":\"I - Pánuco\",\"TAMPICOALTO\":\"I - Pánuco\",\"TANTOYUCA\":\"I - Pánuco\",\"TEMPOAL\":\"I - Pánuco\",\"ALAMOTEMAPACHE\":\"II - Tuxpan\",\"CERROAZUL\":\"II - Tuxpan\",\"CHINAMPADEGOROSTIZA\":\"II - Tuxpan\",\"CHONTLA\":\"II - Tuxpan\",\"CITLALTEPETL\":\"II - Tuxpan\",\"IXCATEPEC\":\"II - Tuxpan\",\"NARANJOSAMATLAN\":\"II - Tuxpan\",\"TAMALIN\":\"II - Tuxpan\",\"TAMIAHUA\":\"II - Tuxpan\",\"TANCOCO\":\"II - Tuxpan\",\"TANTIMA\":\"II - Tuxpan\",\"TEPETZINTLA\":\"II - Tuxpan\",\"TUXPAN\":\"II - Tuxpan\",\"CASTILLODETEAYO\":\"III - Poza Rica\",\"CAZONESDEHERRERA\":\"III - Poza Rica\",\"CHUMATLAN\":\"III - Poza Rica\",\"COAHUITLAN\":\"III - Poza Rica\",\"COATZINTLA\":\"III - Poza Rica\",\"COXQUIHUI\":\"III - Poza Rica\",\"COYUTLA\":\"III - Poza Rica\",\"ESPINAL\":\"III - Poza Rica\",\"FILOMENOMATA\":\"III - Poza Rica\",\"HUAYACOCOTLA\":\"III - Poza Rica\",\"ILAMATLAN\":\"III - Poza Rica\",\"IXHUATLANDEMADERO\":\"III - Poza Rica\",\"MECATLAN\":\"III - Poza Rica\",\"PAPANTLA\":\"III - Poza Rica\",\"POZARICADEHIDALGO\":\"III - Poza Rica\",\"TEXCATEPEC\":\"III - Poza Rica\",\"TIHUATLAN\":\"III - Poza Rica\",\"TLACHICHILCO\":\"III - Poza Rica\",\"ZACUALPAN\":\"III - Poza Rica\",\"ZONTECOMATLANDELOPEZYFUENTES\":\"III - Poza Rica\",\"ZOZOCOLCODEHIDALGO\":\"III - Poza Rica\",\"ATZALAN\":\"IV - Martínez de la Torre\",\"COLIPA\":\"IV - Martínez de la Torre\",\"GUTIERREZZAMORA\":\"IV - Martínez de la Torre\",\"JALACINGO\":\"IV - Martínez de la Torre\",\"JUCHIQUEDEFERRER\":\"IV - Martínez de la Torre\",\"MARTINEZDELATORRE\":\"IV - Martínez de la Torre\",\"MISANTLA\":\"IV - Martínez de la Torre\",\"NAUTLA\":\"IV - Martínez de la Torre\",\"SANRAFAEL\":\"IV - Martínez de la Torre\",\"TECOLUTLA\":\"IV - Martínez de la Torre\",\"TENOCHTITLAN\":\"IV - Martínez de la Torre\",\"TLAPACOYAN\":\"IV - Martínez de la Torre\",\"VEGADEALATORRE\":\"IV - Martínez de la Torre\",\"YECUATLA\":\"IV - Martínez de la Torre\",\"ACAJETE\":\"V - Xalapa\",\"ACATLAN\":\"V - Xalapa\",\"ACTOPAN\":\"V - Xalapa\",\"ALTOLUCERODEGUTIERREZBARRIOS\":\"V - Xalapa\",\"ALTOTONGA\":\"V - Xalapa\",\"APAZAPAN\":\"V - Xalapa\",\"AYAHUALULCO\":\"V - Xalapa\",\"BANDERILLA\":\"V - Xalapa\",\"CHICONQUIACO\":\"V - Xalapa\",\"COACOATZINTLA\":\"V - Xalapa\",\"COATEPEC\":\"V - Xalapa\",\"COSAUTLANDECARVAJAL\":\"V - Xalapa\",\"EMILIANOZAPATA\":\"V - Xalapa\",\"IXHUACANDELOSREYES\":\"V - Xalapa\",\"JALCOMULCO\":\"V - Xalapa\",\"JILOTEPEC\":\"V - Xalapa\",\"LANDEROYCOSS\":\"V - Xalapa\",\"LASMINAS\":\"V - Xalapa\",\"LASVIGASDERAMIREZ\":\"V - Xalapa\",\"MIAHUATLAN\":\"V - Xalapa\",\"NAOLINCO\":\"V - Xalapa\",\"PEROTE\":\"V - Xalapa\",\"RAFAELLUCIO\":\"V - Xalapa\",\"TATATILA\":\"V - Xalapa\",\"TEOCELO\":\"V - Xalapa\",\"TEPETLAN\":\"V - Xalapa\",\"TLACOLULAN\":\"V - Xalapa\",\"TLALNELHUAYOCAN\":\"V - Xalapa\",\"TLALTETELA\":\"V - Xalapa\",\"TONAYAN\":\"V - Xalapa\",\"VILLAALDAMA\":\"V - Xalapa\",\"XALAPA\":\"V - Xalapa\",\"XICO\":\"V - Xalapa\",\"ALPATLAHUAC\":\"VI - Córdoba\",\"AMATLANDELOSREYES\":\"VI - Córdoba\",\"ATOYAC\":\"VI - Córdoba\",\"CALCAHUALCO\":\"VI - Córdoba\",\"CAMARONDETEJEDA\":\"VI - Córdoba\",\"CARRILLOPUERTO\":\"VI - Córdoba\",\"CHOCAMAN\":\"VI - Córdoba\",\"COETZALA\":\"VI - Córdoba\",\"COMAPA\":\"VI - Córdoba\",\"CORDOBA\":\"VI - Córdoba\",\"COSCOMATEPEC\":\"VI - Córdoba\",\"CUICHAPA\":\"VI - Córdoba\",\"CUITLAHUAC\":\"VI - Córdoba\",\"FORTIN\":\"VI - Córdoba\",\"HUATUSCO\":\"VI - Córdoba\",\"IXHUATLANDELCAFE\":\"VI - Córdoba\",\"NARANJAL\":\"VI - Córdoba\",\"OMEALCA\":\"VI - Córdoba\",\"PASODELMACHO\":\"VI - Córdoba\",\"SOCHIAPA\":\"VI - Córdoba\",\"TENAMPA\":\"VI - Córdoba\",\"TEPATLAXCO\":\"VI - Córdoba\",\"TEZONAPA\":\"VI - Córdoba\",\"TLACOTEPECDEMEJIA\":\"VI - Córdoba\",\"TOMATLAN\":\"VI - Córdoba\",\"TOTUTLA\":\"VI - Córdoba\",\"YANGA\":\"VI - Córdoba\",\"ZENTLA\":\"VI - Córdoba\",\"ACULTZINGO\":\"VII - Orizaba\",\"AQUILA\":\"VII - Orizaba\",\"ASTACINGA\":\"VII - Orizaba\",\"ATLAHUILCO\":\"VII - Orizaba\",\"ATZACAN\":\"VII - Orizaba\",\"CAMERINOZMENDOZA\":\"VII - Orizaba\",\"HUILOAPANDECUAUHTEMOC\":\"VII - Orizaba\",\"IXHUATLANCILLO\":\"VII - Orizaba\",\"IXTACZOQUITLAN\":\"VII - Orizaba\",\"LAPERLA\":\"VII - Orizaba\",\"LOSREYES\":\"VII - Orizaba\",\"MAGDALENA\":\"VII - Orizaba\",\"MALTRATA\":\"VII - Orizaba\",\"MARIANOESCOBEDO\":\"VII - Orizaba\",\"MIXTLADEALTAMIRANO\":\"VII - Orizaba\",\"NOGALES\":\"VII - Orizaba\",\"ORIZABA\":\"VII - Orizaba\",\"RAFAELDELGADO\":\"VII - Orizaba\",\"RIOBLANCO\":\"VII - Orizaba\",\"SANANDRESTENEJAPAN\":\"VII - Orizaba\",\"SOLEDADATZOMPA\":\"VII - Orizaba\",\"TEHUIPANGO\":\"VII - Orizaba\",\"TEQUILA\":\"VII - Orizaba\",\"TEXHUACAN\":\"VII - Orizaba\",\"TLAQUILPA\":\"VII - Orizaba\",\"TLILAPAN\":\"VII - Orizaba\",\"XOXOCOTLA\":\"VII - Orizaba\",\"ZONGOLICA\":\"VII - Orizaba\",\"ALVARADO\":\"VIII - Veracruz\",\"BOCADELRIO\":\"VIII - Veracruz\",\"COTAXTLA\":\"VIII - Veracruz\",\"IGNACIODELALLAVE\":\"VIII - Veracruz\",\"JAMAPA\":\"VIII - Veracruz\",\"LAANTIGUA\":\"VIII - Veracruz\",\"MANLIOFABIOALTAMIRANO\":\"VIII - Veracruz\",\"MEDELLINDEBRAVO\":\"VIII - Veracruz\",\"PASODEOVEJAS\":\"VIII - Veracruz\",\"PUENTENACIONAL\":\"VIII - Veracruz\",\"SOLEDADDEDOBLADO\":\"VIII - Veracruz\",\"TLALIXCOYAN\":\"VIII - Veracruz\",\"URSULOGALVAN\":\"VIII - Veracruz\",\"VERACRUZ\":\"VIII - Veracruz\",\"ACULA\":\"IX - Cosamaloapan\",\"AMATITLAN\":\"IX - Cosamaloapan\",\"CARLOSACARRILLO\":\"IX - Cosamaloapan\",\"CHACALTIANGUIS\":\"IX - Cosamaloapan\",\"COSAMALOAPANDECARPIO\":\"IX - Cosamaloapan\",\"ISLA\":\"IX - Cosamaloapan\",\"IXMATLAHUACAN\":\"IX - Cosamaloapan\",\"JOSEAZUETA\":\"IX - Cosamaloapan\",\"JUANRODRIGUEZCLARA\":\"IX - Cosamaloapan\",\"OTATITLAN\":\"IX - Cosamaloapan\",\"PLAYAVICENTE\":\"IX - Cosamaloapan\",\"SANTIAGOSOCHIAPAN\":\"IX - Cosamaloapan\",\"TIERRABLANCA\":\"IX - Cosamaloapan\",\"TLACOJALPAN\":\"IX - Cosamaloapan\",\"TLACOTALPAN\":\"IX - Cosamaloapan\",\"TRESVALLES\":\"IX - Cosamaloapan\",\"TUXTILLA\":\"IX - Cosamaloapan\",\"ACAYUCAN\":\"X - San Andrés Tuxtla\",\"ANGELRCABADA\":\"X - San Andrés Tuxtla\",\"CATEMACO\":\"X - San Andrés Tuxtla\",\"HUEYAPANDEOCAMPO\":\"X - San Andrés Tuxtla\",\"JESUSCARRANZA\":\"X - San Andrés Tuxtla\",\"LERDODETEJADA\":\"X - San Andrés Tuxtla\",\"OLUTA\":\"X - San Andrés Tuxtla\",\"SALTABARRANCA\":\"X - San Andrés Tuxtla\",\"SANANDRESTUXTLA\":\"X - San Andrés Tuxtla\",\"SANJUANEVANGELISTA\":\"X - San Andrés Tuxtla\",\"SANTIAGOTUXTLA\":\"X - San Andrés Tuxtla\",\"SAYULADEALEMAN\":\"X - San Andrés Tuxtla\",\"SOCONUSCO\":\"X - San Andrés Tuxtla\",\"TEXISTEPEC\":\"X - San Andrés Tuxtla\",\"AGUADULCE\":\"XI - Coatzacoalcos\",\"CHINAMECA\":\"XI - Coatzacoalcos\",\"COATZACOALCOS\":\"XI - Coatzacoalcos\",\"COSOLEACAQUE\":\"XI - Coatzacoalcos\",\"HIDALGOTITLAN\":\"XI - Coatzacoalcos\",\"IXHUATLANDELSURESTE\":\"XI - Coatzacoalcos\",\"JALTIPAN\":\"XI - Coatzacoalcos\",\"LASCHOAPAS\":\"XI - Coatzacoalcos\",\"MECAYAPAN\":\"XI - Coatzacoalcos\",\"MINATITLAN\":\"XI - Coatzacoalcos\",\"MOLOACAN\":\"XI - Coatzacoalcos\",\"NANCHITALDELAZAROCARDENASDELRIO\":\"XI - Coatzacoalcos\",\"OTEAPAN\":\"XI - Coatzacoalcos\",\"PAJAPAN\":\"XI - Coatzacoalcos\",\"SOTEAPAN\":\"XI - Coatzacoalcos\",\"TATAHUICAPANDEJUAREZ\":\"XI - Coatzacoalcos\",\"UXPANAPA\":\"XI - Coatzacoalcos\",\"ZARAGOZA\":\"XI - Coatzacoalcos\"};\n const jurisdictionOf=r=>jurisdictionMap[normalize(r[4]).replace(/[^A-Z0-9]/g,'')]||'';\n function mount(host,initial={}){\n  let selected=initial.clues?{...initial}:null, rows=[], seq=0;\n  host.innerHTML='<details><summary><b>Centro de salud (opcional)</b></summary><p class=\"muted\">Puedes guardar la cartilla sin seleccionar una unidad.</p><label>Estado<select data-state><option value=\"\">Seleccionar estado</option></select></label><label>Jurisdicción sanitaria territorial (Veracruz)<select data-jurisdiction disabled><option value=\"\">Todas / sin clasificación</option></select></label><label>Municipio<select data-municipality disabled><option value=\"\">Seleccionar municipio</option></select></label><label>Institución<select data-institution disabled><option value=\"\">Todas las instituciones públicas</option></select></label><label>Buscar por nombre o CLUES<input data-search placeholder=\"Ej. Carranza\" autocomplete=\"off\"></label><label><input type=\"checkbox\" data-historical> Mostrar unidades históricas</label><div data-results></div><p data-selected role=\"status\"></p><label>Si no aparece, escribe cómo conoces tu unidad<input maxlength=\"160\" data-custom placeholder=\"Nombre de la unidad (opcional)\"></label><button type=\"button\" class=\"secondary\" data-clear>Dejar sin unidad</button></details>';\n  const q=s=>host.querySelector(s), state=q('[data-state]'), search=q('[data-search]'), results=q('[data-results]'), custom=q('[data-custom]'), municipality=q('[data-municipality]'), institution=q('[data-institution]'), jurisdiction=q('[data-jurisdiction]');\n  custom.value=initial.reference||'';\n  function status(){q('[data-selected]').textContent=selected?`${selected.name} · ${selected.clues}`:'Sin unidad oficial seleccionada'}status();\n  function options(select,values,placeholder,preferred=''){select.replaceChildren(new Option(placeholder,''));for(const v of values)select.append(new Option(v,v));if(values.includes(preferred))select.value=preferred;select.disabled=!values.length;}\n  function available(){return rows.filter(r=>(!jurisdiction.value||state.value==='30'&&jurisdictionOf(r)===jurisdiction.value)&&publicClinical(r)&&(q('[data-historical]').checked||r[6]==='EN OPERACION'));}\n  function municipalities(preferred=''){options(municipality,[...new Set(available().map(r=>r[4]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es')),'Seleccionar municipio',preferred);}\n  function institutions(preferred=''){options(institution,[...new Set(available().filter(r=>!municipality.value||r[4]===municipality.value).map(institutionOf))].sort((a,b)=>a.localeCompare(b,'es')),'Todas las instituciones públicas',preferred);}\n  function render(){\n   results.replaceChildren();if(!state.value)return;\n   const terms=normalize(search.value).trim().split(/\\s+/).filter(Boolean);\n   if(!jurisdiction.value&&!municipality.value&&terms.join('').length<2){results.textContent='Selecciona un municipio o escribe al menos dos caracteres.';return;}\n   const matches=available().filter(r=>(!municipality.value||r[4]===municipality.value)&&(!institution.value||institutionOf(r)===institution.value)&&terms.every(t=>normalize([r[0],r[1],r[2],r[4],r[5]].join(' ')).includes(t)));\n   for(const r of matches.slice(0,60)){const btn=document.createElement('button');btn.type='button';btn.className='secondary full';btn.textContent=r[1]+' · '+r[4]+' · '+institutionOf(r)+' · '+r[0];btn.onclick=()=>{selected={clues:r[0],name:r[1],state:state.value,municipality:r[4],institution:r[3]};custom.value='';results.replaceChildren();status();};results.append(btn);}\n   if(matches.length>60)results.append(document.createTextNode('Se muestran 60 de '+matches.length+' unidades. Afina la búsqueda.'));\n   if(!matches.length)results.textContent='No se encontraron unidades públicas con estos filtros.';\n  }\n  async function change(restore=false){const n=++seq;rows=[];jurisdiction.replaceChildren(new Option('Todas / sin clasificación',''));jurisdiction.disabled=true;results.replaceChildren();options(municipality,[],'Seleccionar municipio');options(institution,[],'Todas las instituciones públicas');if(!state.value)return;try{const data=await read(state.value+'.json');if(n!==seq)return;rows=data;if(state.value==='30'){for(const j of [...new Set(Object.values(jurisdictionMap))])jurisdiction.append(new Option(j,j));jurisdiction.disabled=false;}municipalities(restore?initial.municipality:'');institutions(restore?institutionGroups.get(normalize(initial.institution).trim())||'':'');render();}catch{if(n===seq)results.textContent='No se pudo cargar el catálogo. Puedes escribir el nombre.';}}\n  function clearSelection(){selected=null;status();}\n  state.onchange=()=>{clearSelection();change();};\n  jurisdiction.onchange=()=>{clearSelection();municipalities();institutions();render();};\n  municipality.onchange=()=>{clearSelection();institutions(institution.value);render();};\n  institution.onchange=()=>{clearSelection();render();};\n  search.oninput=render;\n  q('[data-historical]').onchange=()=>{const m=municipality.value,i=institution.value;municipalities(m);institutions(i);if(selected&&!available().some(r=>r[0]===selected.clues))clearSelection();render();};\n  custom.oninput=()=>{if(custom.value.trim()){selected=null;status();}};\n  q('[data-clear]').onclick=()=>{selected=null;custom.value='';search.value='';results.replaceChildren();status();};\n  read('states.json').then(list=>{for(const s of list)state.append(new Option(s.name,s.id));if(initial.state){state.value=initial.state;change(true)}}).catch(()=>{results.textContent='Catálogo no disponible. Puedes escribir el nombre.'});\n  return {value:()=>selected?{...selected}:{reference:custom.value.trim(),state:state.value},reset:()=>{selected=null;custom.value='';search.value='';state.value='';jurisdiction.value='';jurisdiction.disabled=true;rows=[];seq++;options(municipality,[],'Seleccionar municipio');options(institution,[],'Todas las instituciones públicas');q('[data-historical]').checked=false;results.replaceChildren();status()}};\n }\n return {mount,lookup};\n})();\n",'utf-8')
for page in ('index.html','Vacunas_a_Tiempo.html'):
    target=OUT/page
    if not target.exists(): continue
    h=target.read_text('utf-8')
    h=re.sub(r'<script[^>]*src=["\'][^"\']*clues-picker\.js[^"\']*["\'][^>]*>\s*</script>', '', h, flags=re.I)
    h=re.sub(r'</body>', '<script src="clues-picker.js?v=202610-municipio"></script></body>',h,count=1,flags=re.I)
    target.write_text(h,'utf-8')



# Integración estricta del formulario administrativo original.
admin=OUT/'js/modules/module-76-vat-v1931658-admin-offline-excel.js'
if not admin.exists():
    raise SystemExit('Falta módulo administrativo de alta de unidades')
a=admin.read_text('utf-8')
if 'VAT_CLUES_ADMIN_V1' not in a:
    helper=r"""/* VAT_CLUES_ADMIN_V1 */
function vatCluesField(prefix){
 return '<div class="field"><label>CLUES de unidad pública</label><input id="'+prefix+'Clues" maxlength="11" autocomplete="off" placeholder="Ej. VZIMB000616"><button type="button" class="btn secondary" onclick="VATAdmin658.lookupClues(\''+prefix+'\')">Buscar CLUES</button><p id="'+prefix+'CluesStatus" role="status" class="muted"></p></div>';
}
async function vatLookupClues(prefix){
 const input=document.getElementById(prefix+'Clues'),name=document.getElementById(prefix+'Name'),status=document.getElementById(prefix+'CluesStatus');
 if(!input||!name||!status)return null;
 const key=input.value.trim().toUpperCase();
 input.value=key;
 status.textContent='Consultando catálogo…';
 try{
  const row=await window.VATClues.lookup(key);
  if(!input.isConnected||input.value.trim().toUpperCase()!==key)return null;
  if(!row){status.textContent='No se encontró una unidad pública en operación con esa CLUES.';return null;}
  name.value=row.name;
  status.textContent=[row.institutionGroup,row.stateName,row.municipality,row.locality,row.status].filter(Boolean).join(' · ');
  return row;
 }catch(e){status.textContent='No se pudo consultar el catálogo: '+String(e.message||e);return null;}
}
async function vatCreateCluesUnit(c,prefix,type,policy){
 const row=await vatLookupClues(prefix);
 if(!row)throw new Error('Introduce y verifica una CLUES válida antes de crear la unidad.');
 const result=await c.rpc('vat_create_unit_with_clues',{p_name:row.name,p_unit_type:type,p_storage_policy:policy,p_clues:row.clues,p_metadata:row});
 return result;
}
"""
    needle='async function createUnit(prefill={}){'
    if needle not in a: raise SystemExit('No se encontró createUnit')
    a=a.replace(needle,helper+'\n'+needle,1)
    for prefix in ('vat658NewUnit','vat658AssignUnit'):
        needle='<input id="'+prefix+'Name"'
        if a.count(needle)!=1: raise SystemExit('Formulario CLUES no identificado: '+prefix)
        start=a.index(needle)
        end=a.index('</div>',start)+len('</div>')
        a=a[:end]+'${vatCluesField("'+prefix+'")}'+a[end:]
    old="c.rpc('vat_create_unit_v1658',{p_name:name,p_unit_type:type,p_storage_policy:policy})"
    if a.count(old)!=2: raise SystemExit('No se identificaron ambas llamadas de alta')
    a=a.replace(old,"vatCreateCluesUnit(c,'vat658NewUnit',type,policy)",1)
    a=a.replace(old,"vatCreateCluesUnit(c,'vat658AssignUnit',type,policy)",1)
    a=a.replace("if(!name)return alert('Escribe el nombre de la unidad.');","",1)
    a=a.replace("if(!name)return alert('Escribe el nombre de la unidad que deseas crear.');","",1)
    needle='window.VATAdmin658={'
    if needle not in a: raise SystemExit('Falta API administrativa')
    a=a.replace(needle,needle+'lookupClues:vatLookupClues,',1)
    admin.write_text(a,'utf-8')


# Vinculación de CLUES de unidades existentes; no modifica la identidad de la unidad.
(OUT/'vat-clues-existing.js').write_text("(function(){\n'use strict';\nconst id='vatCluesExistingAdmin';\nfunction el(t,txt){const n=document.createElement(t);if(txt!==undefined)n.textContent=txt;return n;}\nfunction button(t,fn){const b=el('button',t);b.type='button';b.className='btn secondary';b.onclick=fn;return b;}\nfunction actor(){const u=window.VATIdentity?.current?.()||window.VAT_ACTIVE_USER||window.getCurrentUser?.();return u&&String(u.role||'').toLowerCase()==='administrador'?String(u.id||u.user_id||u.uid||u.email||u.username||''):'';}\nasync function open(){\n const key=actor();if(!key)return;const d=el('dialog');d.style.cssText='width:min(92vw,620px);max-height:85vh;overflow:auto;padding:18px;border-radius:12px;';\n const title=el('h3','Asignar CLUES a una unidad existente'),status=el('p','Cargando unidades…'),select=el('select'),host=el('div');select.style.width='100%';\n const close=button('Cerrar',()=>d.close());d.append(title,status,select,host,close);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();\n try{\n const c=await window.VATCloud.getClient();const {data,error}=await c.from('units').select('id,name,clues,unit_type,jurisdiction_id').eq('active',true).order('name');if(error)throw error;if(!d.isConnected||actor()!==key)return;\n const rows=(data||[]).filter(u=>u.unit_type!=='jurisdiccion');\n const jurisdictions=el('select');jurisdictions.style.width='100%';\n const j=await c.from('jurisdictions').select('id,name').eq('active',true).order('name');if(!d.isConnected||actor()!==key)return;\n jurisdictions.append(new Option('Todas las jurisdicciones operativas VAT',''));if(!j.error)for(const item of j.data||[])jurisdictions.append(new Option(item.name,item.id));\n const jl=el('label','Filtrar unidades registradas por jurisdicción');jl.append(jurisdictions);d.insertBefore(jl,select);\n const fill=()=>{select.replaceChildren(new Option('Selecciona unidad existente',''));for(const u of rows.filter(u=>!jurisdictions.value||u.jurisdiction_id===jurisdictions.value))select.append(new Option(u.name+(u.clues?' · '+u.clues:''),u.id));};\n jurisdictions.onchange=fill;fill();\n const picker=window.VATClues.mount(host);host.querySelector('details')?.setAttribute('open','');\n const save=button('Guardar vinculación',async()=>{\n const unit=rows.find(u=>u.id===select.value),chosen=picker.value();if(!unit||!chosen.clues){status.textContent='Selecciona una unidad existente y una CLUES oficial.';return;}\n if(actor()!==key||!d.isConnected)return;save.disabled=true;\n try{const row=await window.VATClues.lookup(chosen.clues,chosen.state);if(!row)throw Error('CLUES no disponible');if(!d.isConnected||actor()!==key)return;\n if(!confirm('¿Confirmas que '+unit.name+' corresponde a '+row.name+' ('+row.clues+')? No se cambiará la identidad de la unidad.'))return;\n const {error}=await c.rpc('vat_assign_existing_unit_clues',{p_unit_id:unit.id,p_clues:row.clues,p_metadata:row});if(error)throw error;unit.clues=row.clues;fill();select.value=unit.id;status.textContent='CLUES guardada. Se conservó la unidad original.';\n }catch(e){status.textContent=String(e.message||e);}finally{save.disabled=false;}\n });d.insertBefore(save,close);status.textContent='Selecciona la unidad registrada y busca su CLUES oficial.';\n }catch(e){status.textContent=String(e.message||e);}\n}\nasync function openAffiliation(){\n const key=actor();if(!key)return;\n const d=el('dialog');d.style.cssText='width:min(92vw,680px);max-height:85vh;overflow:auto;padding:16px;border-radius:12px;';\n const search=el('input');search.placeholder='Nombre o CURP del paciente';search.autocomplete='off';search.style.width='100%';\n const choices=el('select');choices.style.width='100%';const status=el('p','Cargando padrón autorizado…'),host=el('div');\n const close=button('Cerrar',()=>d.close());d.append(el('h3','Adscripción de referencia CLUES'),el('p','No cambia la unidad que administra el expediente ni crea inventarios.'),status,search,choices,host,close);\n document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();\n try{\n const c=await window.VATCloud.getClient();const {data,error}=await c.rpc('vat_superadmin_global_patients');if(error)throw error;\n if(!d.isConnected||actor()!==key)return;\n const rows=Array.isArray(data)?data:[];const name=r=>[r.first_name,r.paternal_surname,r.maternal_surname].filter(Boolean).join(' ');const norm=v=>String(v||'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toUpperCase();\n let picker=null,ticket=0;\n const save=button('Guardar adscripción',async()=>{const patient=choices.value,chosen=picker?.value();if(!patient||!chosen?.clues||actor()!==key)return;save.disabled=true;try{const row=await window.VATClues.lookup(chosen.clues,chosen.state);if(!row)throw Error('Selecciona una CLUES válida en operación');if(actor()!==key||!d.isConnected||choices.value!==patient)return;if(!confirm('Guardar adscripción a '+row.name+' sin trasladar el expediente clínico?'))return;const {error}=await c.rpc('vat_admin_set_patient_affiliation',{p_patient_id:patient,p_clues:row.clues});if(error)throw error;status.textContent='Adscripción guardada y sincronizada con cartillas autorizadas.';}catch(e){status.textContent=String(e.message||e);}finally{save.disabled=false;}});\n save.disabled=true;d.insertBefore(save,close);\n const fill=()=>{ticket++;picker=null;save.disabled=true;host.replaceChildren();choices.replaceChildren(new Option('Selecciona paciente',''));const q=norm(search.value).trim();if(q.length<3)return;for(const r of rows.filter(r=>norm(name(r)+' '+(r.curp||'')).includes(q)).slice(0,40))choices.append(new Option(name(r)+' · '+(r.birth_date||''),r.id));};\n search.oninput=fill;fill();status.textContent='Busca por al menos tres caracteres.';\n choices.onchange=async()=>{const n=++ticket,patient=choices.value;save.disabled=true;picker=null;host.replaceChildren();if(!patient)return;try{const {data,error}=await c.rpc('vat_admin_get_patient_affiliation',{p_patient_id:patient});if(error)throw error;if(n!==ticket||!d.isConnected||actor()!==key)return;let initial={};if(data?.clues){initial=await window.VATClues.lookup(data.clues)||{clues:data.clues,name:data.clues};}if(n!==ticket||!d.isConnected||actor()!==key)return;status.textContent='Adscripción actual: '+(initial.name||'Sin asignar')+(data?.family_suggestions?.length?' · Propuestas familiares: '+data.family_suggestions.join(', '):'');picker=window.VATClues.mount(host,initial);host.querySelector('details')?.setAttribute('open','');save.disabled=false;}catch(e){status.textContent=String(e.message||e);}};\n }catch(e){status.textContent=String(e.message||e);}\n}\nfunction mount(){\n const old=document.getElementById(id);const list=document.getElementById('pList');const affiliation=document.getElementById('vatCluesAffiliation');if(!actor()){old?.remove();affiliation?.remove();return;}if(list&&!affiliation){const b=button('Asignar adscripción CLUES',openAffiliation);b.id='vatCluesAffiliation';list.parentNode.insertBefore(b,list);}else if(!list)affiliation?.remove();\n const name=document.getElementById('vat658NewUnitName');if(!name){old?.remove();return;}if(old?.isConnected)return;\n const b=button('Asignar CLUES a unidad existente',open);b.id=id;name.closest('.field')?.parentNode?.insertBefore(b,name.closest('.field'));\n}\nlet queued=false;function schedule(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;mount();});}\nfunction start(){new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});schedule();}\nif(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();\n})();",'utf-8')
for page in ('index.html','Vacunas_a_Tiempo.html'):
    target=OUT/page
    if not target.exists(): continue
    h=target.read_text('utf-8')
    h=re.sub(r'<script[^>]*src=["\'][^"\']*vat-clues-existing\.js[^"\']*["\'][^>]*>\s*</script>', '', h, flags=re.I)
    h=re.sub(r'</body>', '<script src="vat-clues-existing.js?v=238"></script></body>', h,count=1,flags=re.I)
    target.write_text(h,'utf-8')

# Cache/version
if sw.exists():
    t=sw.read_text('utf-8',errors='ignore')
    t=re.sub(r"const CACHE_NAME='[^']+';","const CACHE_NAME='vat-v2.3.4.38';",t,count=1)
    sw.write_text(t,'utf-8')

vp=OUT/'version.json'
if vp.exists():
    t=vp.read_text('utf-8',errors='ignore')
    vp.write_text(re.sub(r'2\.3\.4\.\d+','2.3.4.38',t),'utf-8')

print('OK recursos:',len(seen))
PY

test -f dist/index.html
test -f dist/js/modules/module-28-vat-v19291-family-portal.js

echo "VAT v2.3.4.38 lista"
