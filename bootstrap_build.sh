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
family_module.write_text("(function(){'use strict';\nconst ID='vatFamilyIntakePanel';\nfunction user(){return window.VATIdentity?.current?.()||window.VAT_ACTIVE_USER||window.getCurrentUser?.()||null;}\nfunction allowed(){return String(user()?.role||'').toLowerCase()==='administrador';}\nfunction el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;}\nfunction button(text,fn){const b=el('button',text);b.type='button';b.className='btn secondary';b.onclick=fn;return b;}\nfunction install(){const anchor=document.getElementById('pList');let panel=document.getElementById(ID);if(!anchor||!allowed()){panel?.remove();return;}if(panel)return;\n panel=el('section');panel.id=ID;panel.className='card section';panel.append(el('h3','Altas desde VAT Familias'),el('p','Solicitudes autorizadas por la familia. No son expedientes clínicos incorporados.'));const results=el('div');const refresh=async()=>{\n results.textContent='Consultando…';try{const c=await window.VATCloud.getClient();const {data,error}=await c.rpc('vat_admin_family_registration_queue');if(error)throw error;if(!panel.isConnected||!allowed())return;results.replaceChildren();const rows=Array.isArray(data)?data:[];results.append(el('p',rows.length+' solicitudes pendientes (máximo 200 por consulta).'));for(const r of rows){const card=el('div');card.className='card section';card.append(el('strong',r.full_name),el('p','CURP: '+(r.curp||'No indicada')+' · Nacimiento: '+(r.birth_date||'No indicado')+' · Sexo: '+(r.sex||'No indicado')),el('p',r.possible_duplicate?'Posible duplicado: buscar expediente existente y vincular mediante el QR autorizado.':'Sin coincidencia exacta detectada. Revisar identidad antes de registrar.'));\n card.append(button('Buscar en el padrón',()=>{const input=document.getElementById('pSearch');if(input){input.value=r.curp||r.full_name;window.renderPatientsV133?.();input.focus();}}));\n if(!r.possible_duplicate)card.append(button('Preparar registro profesional',()=>{if(!confirm('Confirma que revisaste identidad, consentimiento y unidad operativa. Completa nombres y apellidos antes de guardar.'))return;window.vatTogglePatientRegistration?.(true);for(const [id,value] of Object.entries({pCurp:r.curp,pBirth:r.birth_date,pGuardian:r.guardian_name})){const f=document.getElementById(id);if(f)f.value=value||'';}const sx=document.getElementById('pSex');if(sx){const s=String(r.sex||'').toLowerCase();if(['f','femenino','mujer'].includes(s))sx.value='Femenino';else if(['h','m','masculino','hombre'].includes(s))sx.value='Masculino';}const name=document.getElementById('pName');if(name){name.value='';name.placeholder='Separar nombres y apellidos de: '+r.full_name;name.focus();}window.vatPatientDuplicatePreview?.();}));results.append(card);}}\n catch(e){results.textContent='No se pudieron consultar las solicitudes: '+String(e?.message||e);}};panel.append(button('Actualizar solicitudes',refresh),results);anchor.parentNode.insertBefore(panel,anchor);refresh();}\nlet scheduled=false;const observe=()=>{if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;install();});};\nfunction start(){install();new MutationObserver(observe).observe(document.body,{childList:true,subtree:true});window.addEventListener('focus',observe);}\nif(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();\n})();",'utf-8')
for page in ('index.html','Vacunas_a_Tiempo.html'):
    target=OUT/page
    if not target.exists():
        if page=='index.html': raise SystemExit('Falta index.html')
        continue
    h=target.read_text('utf-8')
    h=re.sub(r'<script\\b[^>]*src=["\'][^"\']*module-106-family-registration\\.js[^"\']*["\'][^>]*>\\s*</script>', '', h, flags=re.I)
    if '</body>' not in h.lower(): raise SystemExit('Falta cierre body en '+page)
    h=re.sub(r'</body>', '<script src="js/modules/module-106-family-registration.js?v=2.3.4.28"></script></body>', h, count=1, flags=re.I)
    target.write_text(h,'utf-8')

# Cache/version
if sw.exists():
    t=sw.read_text('utf-8',errors='ignore')
    t=re.sub(r"const CACHE_NAME='[^']+';","const CACHE_NAME='vat-v2.3.4.28';",t,count=1)
    sw.write_text(t,'utf-8')

vp=OUT/'version.json'
if vp.exists():
    t=vp.read_text('utf-8',errors='ignore')
    vp.write_text(re.sub(r'2\.3\.4\.\d+','2.3.4.28',t),'utf-8')

print('OK recursos:',len(seen))
PY

test -f dist/index.html
test -f dist/js/modules/module-28-vat-v19291-family-portal.js

echo "VAT v2.3.4.28 lista"
