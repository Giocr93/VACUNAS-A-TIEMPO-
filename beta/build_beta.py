"""Build only the isolated, synthetic-data VAT preview. Fail closed."""
import hashlib, re, shutil, time
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit, urljoin
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser

BASE="https://6b16ee1cf02d9db2c97aaf5f--vacunasatiempo.netlify.app/"
OUT=Path("beta-dist")
HASHES={
 "index.html":"612238bc5c0d02533ef1829432aa5fff85ea32782594d4a5e61839526430aeca",
 "service-worker.js":"80f4f79f817cdf4e5aa82e495d5e7fb7514f16df3bdacb49bc57d913d5046476",
 "js/modules/module-16-vat-h5s3-supabase-cloud.js":"5f25e5a0265ebcd64c55dde0271fdf00cfa9b388e8cd32c908373d809cf5be57",
 "js/modules/module-18-vat-v19302-offline-auth.js":"f50fa61ab7c2653e96bd3447d5349e7cddc6982bb5db8b980adde1ebfe6e238e",
 "js/modules/module-21-vat-v1915-access-updates.js":"cdcdffafb1dbef24ecd5e24a4592db6f30d0e5606cd8257bc7acbddce1ef9603",
 "js/modules/module-72-vat-v1931651-clinical-safety-gate.js":"5e1a6e88f5ae3b53a43db75a3d143e003cf2f9d66c092d37589f6b6f2ddd1cda"
}
CLOUD="js/modules/module-16-vat-h5s3-supabase-cloud.js"
AUTH="js/modules/module-18-vat-v19302-offline-auth.js"
ACCESS="js/modules/module-21-vat-v1915-access-updates.js"
GATE="js/modules/module-72-vat-v1931651-clinical-safety-gate.js"
def fetch_once(path):
    u=urljoin(BASE,path)
    with urlopen(Request(u,headers={"User-Agent":"VAT-isolated-beta/1","Accept-Encoding":"identity"}),timeout=60) as r:
        if urlsplit(r.geturl()).netloc!=urlsplit(BASE).netloc:
            raise ValueError("Unexpected redirect "+path)
        b=r.read()
        if path.endswith((".js",".css",".json")) and "text/html" in r.headers.get("Content-Type",""):
            raise ValueError("Not a static asset: "+path)
    if path in HASHES and hashlib.sha256(b).hexdigest()!=HASHES[path]:
        raise ValueError("Snapshot integrity mismatch: "+path)
    return b
def fetch(path):
    for attempt in range(3):
        try:
            return fetch_once(path)
        except HTTPError as exc:
            if exc.code not in (408, 429, 500, 502, 503, 504):
                raise
            error=exc
        except (TimeoutError, URLError, ConnectionError) as exc:
            error=exc
        if attempt == 2:
            raise RuntimeError("Snapshot download failed: "+path) from error
        print("Retrying snapshot asset: "+path, flush=True)
        time.sleep(2**attempt)
def safe(path):
    return bool(re.fullmatch(r"(?:js|css|icons|assets|clues)/[A-Za-z0-9_./-]+|clues-picker\.js|version\.json|index\.html",path)) and ".." not in path
def replace_once(s,old,new):
    if s.count(old)!=1: raise ValueError("Patch anchor missing or ambiguous: "+old[:70])
    return s.replace(old,new,1)
class Parser(HTMLParser):
    def __init__(self):
        super().__init__(); self.paths=set()
    def handle_starttag(self,tag,attrs):
        for k,v in attrs:
            if k in ("src","href") and v:
                p=urlsplit(v)
                if not p.netloc and not p.scheme:
                    path=p.path.lstrip("./")
                    if safe(path): self.paths.add(path)
if OUT.exists(): shutil.rmtree(OUT)
OUT.mkdir()
html=fetch("index.html").decode("utf-8")
sw=fetch("service-worker.js").decode("utf-8")
p=Parser();p.feed(html)
paths=p.paths|{x for x in re.findall(r"""['"]\./([^'"]+)['"]""",sw.split("async function precacheFresh",1)[0]) if safe(x)}
paths|=set(HASHES)-{"index.html","service-worker.js"}
paths|={"clues-picker.js","version.json","clues/202610/states.json"}|{"clues/202610/%02d.json"%i for i in range(1,33)}
paths.discard("index.html")
def copy(path):
    try:
        b=fetch(path)
    except Exception:
        if path in HASHES or path==path.lower(): raise
        b=fetch(path.lower())
    dest=OUT/path;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(b)
    if path.lower()!=path:
        alias=OUT/path.lower();alias.parent.mkdir(parents=True,exist_ok=True);alias.write_bytes(b)
with ThreadPoolExecutor(max_workers=6) as pool: list(pool.map(copy,sorted(paths)))
(OUT/CLOUD).write_text("""(function(){'use strict';const blocked=async()=>{throw new Error('BETA local: conexión a nube deshabilitada')};window.VATCloud=Object.freeze({configured:()=>false,getClient:blocked,sessionInfo:async()=>null,profile:async()=>null,currentRevision:()=>0,backupSession:()=>{}});window.cloudSync=()=>{document.getElementById('view').textContent='BETA local: no existe conexión con Supabase.'};})();""","utf-8")
(OUT/ACCESS).write_text("// BETA: no recuperación de cuentas reales.\n","utf-8")
auth=(OUT/AUTH).read_text("utf-8")
auth=replace_once(auth," prepareLoginUI();", """ const form=document.getElementById('loginForm');
 if(form){const fresh=form.cloneNode(false);form.replaceWith(fresh);fresh.innerHTML='<h2>VAT Profesional BETA</h2><p>Solo pruebas con datos ficticios. No uses credenciales reales.</p><button type="button" class="btn primary" id="vatDemoEnter">Entrar a unidad de demostración</button><p id="loginMsg"></p>';document.addEventListener('click',(event)=>{if(!event.target.closest?.('#vatDemoEnter'))return;event.preventDefault();const msg=document.getElementById('loginMsg');try{const id='00000000-0000-4000-8000-000000000001';mirrorCloudUser({user:{id,email:'demo@example.invalid'}},{id,full_name:'Enfermería DEMO',role:'administrador',unit_id:'00000000-0000-4000-8000-000000000002',unit_name:'Unidad ficticia BETA',active:true});sessionStorage.removeItem('vat_cloud_session');sessionStorage.setItem('vat_offline_session','active');openApp();if(document.getElementById('app')?.classList.contains('hidden'))throw new Error('La identidad local no fue reconocida');}catch(e){if(msg)msg.textContent='Error BETA: '+String(e.message||e);console.error('BETA login',e);}});}
 window.signOut=()=>{sessionStorage.clear();location.reload()};
 return;""")
(OUT/AUTH).write_text(auth,"utf-8")
gate=(OUT/GATE).read_text("utf-8")
gate=replace_once(gate," if(row.mode!=='current')return{ok:true,errors,warnings,vial:null};",r""" if(row.mode!=='current'){
  if(/^\d{4}-\d{2}-\d{2}$/.test(row.expiry||'')&&/^\d{4}-\d{2}-\d{2}$/.test(row.date||'')&&row.expiry<row.date)warnings.push({code:'HISTORICAL_EXPIRED_LOT',message:row.vaccine+': la caducidad ('+row.expiry+') es anterior a la aplicación ('+row.date+'). Cancela para corregir o confirma únicamente el antecedente con incidencia.'});
  return{ok:true,errors,warnings,vial:null};
 }""")
gate=replace_once(gate,"status:'AUTHORIZED',checkedAt:","status:plan.result.warnings.some(w=>w.code==='HISTORICAL_EXPIRED_LOT')?'REVIEW_REQUIRED':'AUTHORIZED',checkedAt:")
(OUT/GATE).write_text(gate,"utf-8")
html=re.sub(r'<script\b[^>]*\bsrc=["\x27]https?://[^"\x27]+["\x27][^>]*>.*?</script>','',html,flags=re.I|re.S)
html=re.sub(r'<link\b[^>]*\brel=["\x27]manifest["\x27][^>]*>','',html,flags=re.I)
html=re.sub(r'<title>.*?</title>','<title>VAT Profesional BETA · solo pruebas</title>',html,count=1,flags=re.I|re.S)
html=replace_once(html,"</head>",'<style>#vatBetaWarning{position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#8a3600;color:white;text-align:center;padding:6px;font:700 12px system-ui;pointer-events:none}body{padding-top:28px!important}</style></head>')
html=replace_once(html,"</body>",'<div id="vatBetaWarning">BETA LOCAL · SOLO DATOS FICTICIOS · SIN SINCRONIZACIÓN</div></body>')
# Synthetic fixtures must be installed after unit-context and before module-01 loads its local data.
shutil.copyfile(Path("beta/demo-data.js"),OUT/"beta-demo-data.js")
match=re.search(r'<script\b[^>]*\bsrc=["\x27](?:\./)?js/modules/module-01\.js(?:\?[^"\x27]*)?["\x27][^>]*>',html,flags=re.I)
if not match: raise SystemExit("BETA: no se encontró módulo principal")
if "js/core/unit-context.js" not in html[:match.start()]: raise SystemExit("BETA: falta contexto de unidad previo")
html=html[:match.start()]+'<script src="beta-demo-data.js?v=1"></script>'+html[match.start():]

# BETA 02: clinical and census fixes. Exact anchors prevent silent partial builds.
gate_path=OUT/GATE
g=gate_path.read_text("utf-8")
g=replace_once(g,"try{return api.availableVials(lot,date)||[]}catch(_e){}", """try{return (api.availableVials(lot,date)||[]).filter(v=>{const end=api.state(v).end,opened=new Date(v.openedAt);return Number.isFinite(opened.getTime())&&opened<=new Date()&&end&&new Date()<end})}catch(_e){return []}""")
g=replace_once(g," if(!row.date)errors.push", """ if(f==='bcg'){
  const m=ageMonths(patient,row.date),raw=row.row?.querySelector('.vat-beta-bcg-weight')?.value||'',weight=Number(raw);
  if(raw&&(!Number.isFinite(weight)||weight<2000))errors.push({code:'BCG_WEIGHT_LOW',message:'BCG: posponer hasta alcanzar un peso actual de al menos 2,000 g.'});
  else if(m!=null&&m<12&&!raw)errors.push({code:'BCG_WEIGHT_REQUIRED',message:'BCG: registra el peso actual medido en gramos antes de aplicar a un lactante (mínimo 2,000 g).'});
 }
 if(!row.date)errors.push""")
g=replace_once(g,"if(!vials.length)errors.push({code:'OPEN_VIAL_REQUIRED',message:", """if(!vials.length){
   const expired=(window.data?.openVials||[]).filter(v=>String(v.inventoryId)===String(lot.id)&&v.status==='open'&&window.VATOpenVials?.state(v)?.needsDisposal);
   if(expired.length)errors.push({code:'VIAL_EXPIRED',message:row.vaccine+' · lote '+lot.lot+': frasco vencido por tiempo de apertura. No utilizar. Selecciona un frasco vigente y registra el desecho conforme al procedimiento.'});
   else errors.push({code:'OPEN_VIAL_REQUIRED',message:""")
g=replace_once(g,"debes abrir un frasco vigente con volumen suficiente para esta dosis.\u0060});","debes abrir un frasco vigente con volumen suficiente para esta dosis.\u0060});}")
g=replace_once(g,"function saveAtomic(){","let betaWarningApproval='';\nfunction saveAtomic(){")
g=replace_once(g,"const cautions=plans.flatMap(x=>x.result.warnings||[]);if(cautions.length){const text=cautions.map(x=>'• '+x.message).join('\\n');if(!confirm('⚠️ ADVERTENCIAS CLÍNICAS\\n\\n'+text+'\\n\\nLas advertencias no bloquean porque los mínimos configurados se cumplen. ¿Continuar con la revisión?'))return}","const cautions=plans.flatMap(x=>(x.result.warnings||[]).map(w=>({...w,rowIndex:x.row.index})));if(cautions.length){const key=JSON.stringify([String(p.id),rows.map(x=>[x.mode,x.vaccine,x.dose,x.date,x.lotId,x.manualLot,x.expiry,x.route,x.site,x.volume,x.obs,x.origin,x.row?.querySelector('.vat-safety-vial')?.value||'',x.row?.querySelector('.vat-beta-bcg-weight')?.value||'']),cautions.map(x=>[x.code,x.message])]);if(betaWarningApproval!==key){betaWarningApproval='';window.vatBetaWarningDialog(cautions).then(accepted=>{if(accepted){betaWarningApproval=key;window.vatV165Save();}});return}betaWarningApproval=''}else betaWarningApproval='';")
g=replace_once(g,"const recheck=plans.flatMap(x=>gate({patient:p,row:x.row,lot:x.lot,batch:rows}).errors);","for(const plan of plans)plan.result=gate({patient:p,row:plan.row,lot:plan.lot,batch:rows});const recheck=plans.flatMap(x=>x.result.errors);")
g=replace_once(g,"screening:{reviewed:true,alerts:[]}","screening:{reviewed:true,alerts:plan.result.warnings.map(w=>({code:w.code,message:w.message})),bcgWeightGrams:Number(x.row?.querySelector('.vat-beta-bcg-weight')?.value)||null}")
g=replace_once(g,"const failures=plans.flatMap(x=>x.result.errors);","const failures=plans.flatMap(x=>x.result.errors.map(e=>({...e,rowIndex:x.row.index})));")
g=replace_once(g,"function showErrors(msg,items){","function showErrors(msg,items){window.vatBetaErrorDialog?.(items);")
g=replace_once(g," if(!row.date)errors.push", """ const timing=window.VATBetaTiming;
 if(f==='covid'){
  const group=row.row?.querySelector('.vat-beta-covid-risk')?.value||'';
  const item=timing&&patient?.birth&&row.date&&timing.covid(patient,row.date,undefined,group)[0];
  if(!item||item.status!=='due')errors.push({code:'COVID_ELIGIBILITY',message:!item?'COVID-19 fuera de edad o campaña. Verifica fecha y lineamiento.':item.status==='upcoming'?'COVID-19 disponible desde '+item.minimumDate+'. '+item.minimumReason:item.reason});
  else if(norm(row.dose)!==norm(item.dose)&&!(timing.dn(item.dose)&&timing.dn(item.dose)===timing.dn(row.dose)))errors.push({code:'COVID_DOSE',message:'COVID-19: corresponde '+item.dose+'.'});
  if((batch||[]).some(x=>x!==row&&timing?.fam(x.vaccine)==='covid'&&x.mode!=='current'))errors.push({code:'COVID_HISTORY',message:'Guarda primero el antecedente de COVID-19 y vuelve a evaluar.'});
  const pf=lot?.productCode==='COVID_XFG_PFIZER';
  const target=pf?'Región deltoidea del brazo de menor uso':ageMonths(patient,row.date)<19?'Muslo anterolateral izquierdo':'Región deltoidea izquierda';
  if(!(pf?['Región deltoidea izquierda','Región deltoidea derecha'].some(s=>sameSite(row.site,s)):sameSite(row.site,target)))errors.push({code:'COVID_SITE',message:'COVID-19: '+target});
 }
 if(timing&&patient?.birth&&row.date){
  const f2=timing.fam(row.vaccine),n=timing.dn(row.dose),primary=(f2==='hex'&&n>=1&&n<=3)||(['rota','neumo'].includes(f2)&&n>=1&&n<=2);
  const motive=row.row?.querySelector('.vat-beta-accelerated')?.value||'',risk=row.row?.querySelector('.vat-beta-risk')?.value||timing.risk(patient);
  if(primary){
   const min=timing.add(patient.birth,42+28*(n-1));
   if(row.date<min)errors.push({code:'EXACT_MIN_AGE',message:'No cumple la edad mínima de '+(6+4*(n-1))+' semanas.'});
   if(n>1){const prev=timing.valid(patient,row.date).filter(v=>timing.fam(v.vaccine)===f2&&timing.dn(v.dose)===n-1&&v.date<row.date).sort((a,b)=>a.date.localeCompare(b.date)).at(-1);if(!prev||row.date<timing.add(prev.date,28))errors.push({code:'EXACT_MIN_INTERVAL',message:'Se requiere dosis previa válida y un intervalo mínimo de 28 días.'});}
   if(row.date>=min&&row.date<timing.month(patient.birth,n*2)&&!timing.MOTIVES.includes(motive))errors.push({code:'ACCELERATED_REASON_REQUIRED',message:'Selecciona el motivo de esquema acelerado antes de guardar.'});
  }
  if(f2==='flu'){
   if(row.date<timing.month(patient.birth,6))errors.push({code:'FLU_MIN_AGE',message:'Influenza: edad mínima de seis meses.'});
   if(timing.season(row.date)&&row.date>=timing.month(patient.birth,60)&&row.date<timing.month(patient.birth,720)&&!timing.RISK.includes(risk))errors.push({code:'FLU_RISK_REQUIRED',message:'Documenta el grupo de riesgo para la aplicación durante esta campaña.'});
  }
 }
 if(!row.date)errors.push""")
g=replace_once(g,"screening:{reviewed:true,alerts:plan.result.warnings.map","screening:{covidRisk:x.mode==='current'&&family(x.vaccine)==='covid'?(x.row?.querySelector('.vat-beta-covid-risk')?.value||''):'',acceleratedReason:x.mode==='current'?(x.row?.querySelector('.vat-beta-accelerated')?.value||''):'',influenzaRisk:x.mode==='current'&&family(x.vaccine)==='influenza'?(x.row?.querySelector('.vat-beta-risk')?.value||window.VATBetaTiming?.risk(p)||''):'',reviewed:true,alerts:plan.result.warnings.map")
g=replace_once(g,"   if(typeof window.save==='function')window.save();","""   const documentedRisk=created.map(v=>v.screening?.influenzaRisk).find(v=>window.VATBetaTiming?.RISK.includes(v));
   if(documentedRisk)p.clinicalProfile={...(p.clinicalProfile||{}),influenzaRisk:documentedRisk};
   if(typeof window.save==='function')window.save();""")
gate_path.write_text(g,"utf-8")
# Educational review uses the identical gate for every row, including histories.
edu=OUT/"js/modules/module-06-vat-v180-script.js"
e=edu.read_text("utf-8")
e=replace_once(e," if(items.length&&!f.some", """ if(p&&window.VATClinicalSafety?.gate)items.forEach(x=>{
  const lot=x.mode==='current'?(data.inventory||[]).find(z=>String(z.id)===String(x.lotId)):null;
  const result=window.VATClinicalSafety.gate({patient:p,row:x,lot,batch:items});
  for(const [level,findings] of [['critical',result.errors],['review',result.warnings]])for(const issue of findings||[]){
   f.push(vatV180Finding(level,'Fila '+x.index+': '+x.vaccine,issue.message,level==='critical'?'La aplicación no puede guardarse en estas condiciones.':'El registro requiere revisión expresa.','Verifica el lineamiento vigente y la ficha técnica del biológico.','Corrige el dato o selecciona un frasco vigente antes de guardar.'));
  }
 });
 if(items.length&&!f.some""")
e=replace_once(e,"s:x.site,e:x.expiry","s:x.site,e:x.expiry,vial:x.row?.querySelector('.vat-safety-vial')?.value||'',weight:x.row?.querySelector('.vat-beta-bcg-weight')?.value||''")
edu.write_text(e,"utf-8")
# Propagate visible quick-capture fields into its hidden safety row.
quick=OUT/"js/modules/module-95-vat-v2340-unified-clinical-capture.js"
q=quick.read_text("utf-8")
q=replace_once(q," if(history){\n   const origin=row.querySelector('.m65-origin');", """ const w=item.querySelector('.vat-beta-bcg-weight');if(w){const copy=w.cloneNode();copy.value=w.value;row.append(copy);}
 row.querySelectorAll('.vat-moderna-confirm').forEach(el=>el.remove());
 const storage=item.querySelector('.vat-moderna-confirm');if(storage){const copy=storage.cloneNode();copy.checked=storage.checked;copy.value=storage.value;row.append(copy);}
 const vial=item.querySelector('.vat-safety-vial');if(vial){row.querySelectorAll('.vat-safety-vial').forEach(x=>x.remove());const copy=vial.cloneNode(true);copy.value=vial.value;row.append(copy);}
 if(history){
   const origin=row.querySelector('.m65-origin');""")
q=replace_once(q," window.vatV165ApplyClinicalDefaults?.(row);",""" for(const key of ['accelerated','risk','covid-risk']){
  row.querySelectorAll('.vat-beta-'+key).forEach(el=>el.remove());
  const original=item.querySelector('.vat-beta-'+key);if(original){const copy=original.cloneNode(true);copy.value=original.value;row.append(copy);}
 }
 window.vatV165ApplyClinicalDefaults?.(row);""")
q=replace_once(q," window.vatV165ApplyClinicalDefaults?.(row);", """ window.vatV165ApplyClinicalDefaults?.(row);
 if(!history&&window.VATBetaTiming.fam(item.dataset.vaccine)==='covid'){
  if(site)row.querySelector('.m65-site').value=site;
  if(route)row.querySelector('.m65-route').value=route;
 }""")
quick.write_text(q,"utf-8")
# Opening requires a reason if any eligible vial of the same biological exists.
vpath=OUT/"js/modules/module-38-vat-v19304g-open-vials.js"
v=vpath.read_text("utf-8")
v=replace_once(v,"function open(preselect){", """function sameBiologicalOpen(x){const f=z=>window.VATClinicalSafety?.family(z.vaccine)||family(z.family||z.vaccine);return (data.inventory||[]).filter(z=>f(z)===f(x)&&z.active!==false).flatMap(z=>availableVials(z,localDate()).filter(w=>{const end=effectiveEnd(w,z),start=new Date(w.openedAt);return end&&new Date()<end&&start<=new Date()}).map(w=>({lot:z.lot,vial:w.physicalCode||w.id})))}
function open(preselect){""")
v=replace_once(v,'<div id="vialPolicy" class="notice"></div>','<div id="vialPolicy" class="notice"></div><div id="vatSecondVial" style="display:none" class="notice"><p id="vatSecondVialList"></p><label>Motivo de apertura adicional<select name="secondReason"><option value="">Selecciona un motivo</option><option>Demanda simultánea / varios vacunadores</option><option>Brigada o lugar de uso distinto</option><option>Presentación o dosis diferente requerida</option><option>Otro motivo justificado</option></select></label><label>Detalle de la justificación<input name="secondDetail" placeholder="Describe el motivo"></label><small>Si puedes utilizar un frasco vigente, cancela y selecciona su lote en la captura.</small></div>')
v=replace_once(v,"f.initial.value=Number(x&&x.dosesPerVial||1);", """const existing=sameBiologicalOpen(x);o.querySelector('#vatSecondVial').style.display=existing.length?'block':'none';o.querySelector('#vatSecondVialList').textContent='Hay frascos vigentes de este biológico: '+existing.map(a=>a.lot+' / '+a.vial).join(', ');f.secondReason.required=existing.length>0;f.secondReason.value='';f.secondDetail.value='';f.initial.value=Number(x&&x.dosesPerVial||1);""")
v=replace_once(v,"if(!x)return;if(family(x.family||x.vaccine)==='bcg'", """if(!x)return;const existing=sameBiologicalOpen(x);if(existing.length&&(!f.secondReason.value||!String(f.secondDetail.value||'').trim())){msg.textContent='Selecciona el motivo y detalla por qué necesitas abrir otro frasco vigente.';return}if(family(x.family||x.vaccine)==='bcg'""")
v=replace_once(v,"data.openVials.push(v);data.openVialAudit.push({","v.additionalOpeningReason=existing.length?f.secondReason.value:'';v.additionalOpeningDetail=existing.length?f.secondDetail.value.trim():'';data.openVials.push(v);data.openVialAudit.push({additionalOpeningReason:v.additionalOpeningReason,additionalOpeningDetail:v.additionalOpeningDetail,")
# Influenza multidose: default to the 28-day policy; preserve explicit product-specific overrides.
v=replace_once(v,"if(f==='dpt'||f==='td')return {hours:672,label:'Hasta 28 días'};","if((f==='influenza'||/influenza/.test(norm(x?.vaccine)))&&Number(x?.dosesPerVial||1)>1)return {hours:672,label:'Hasta 28 días · sujeto a ficha técnica'};if(f==='dpt'||f==='td')return {hours:672,label:'Hasta 28 días'};")
v=replace_once(v,"o.querySelector('#vialManual').style.display=p.hours==null?'block':'none';","""o.querySelector('#vialManual').style.display=p.hours==null?'block':'none';f.manual.required=p.hours==null;if(p.hours!=null)f.manual.value='';previewEnd();""")
v=replace_once(v,"f.inventoryId.onchange=sync;","""function previewEnd(){const x=inv(f.inventoryId.value),p=policy(x),box=o.querySelector('#vialPolicy');box.querySelector('#vatAutoUseBy')?.remove();if(p.hours==null||!f.openedAt.value)return;const end=effectiveEnd({openedAt:f.openedAt.value,policyHours:p.hours},x);if(end&&Number.isFinite(end.getTime())){const line=document.createElement('div');line.id='vatAutoUseBy';line.textContent='Utilizar hasta (automático): '+end.toLocaleString('es-MX');box.append(line);}}f.openedAt.addEventListener('input',previewEnd);f.openedAt.addEventListener('change',previewEnd);f.inventoryId.onchange=sync;""")
v=replace_once(v,"manualUseBy:f.manual.value?new Date(f.manual.value).toISOString():''","manualUseBy:p.hours==null&&f.manual.value?new Date(f.manual.value).toISOString():''")
# Demo influenza lot has a legacy manual policy; normalize only that known synthetic presentation.
v=replace_once(v,"custom=x&&x.multidosePolicy;","custom=x&&x.multidosePolicy;if(x&&/^DEMO-FLU-/.test(String(x.lot))&&/influenza/.test(norm(x.vaccine))&&Number(x.dosesPerVial)>1&&!['4h','6h'].includes(custom))return {hours:672,label:'28 días · presentación DEMO'};")
vpath.write_text(v,"utf-8")
# The later safety gate owns validation and consumption; prevent the obsolete module-39
# delayed save wrapper from overriding it or consuming an additional dose.
legacy=OUT/"js/modules/module-39-vat-v19304k-hepb-clinical.js"
lg=legacy.read_text("utf-8")
start=lg.index("function patch(){")
end=lg.index("if(typeof window.vatV192AssistRow",start)
lg=lg[:start]+"function patch(){\n"+lg[end:]
legacy.write_text(lg,"utf-8")

# Census: a separate row for unlinked patients and global deduplicated totals.
cpath=OUT/"js/modules/module-66-vat-v193164-territorial-census.js"
c=cpath.read_text("utf-8")
c=replace_once(c," const rows=census.areas.map(a=>{const ps=areaPatientIds(a).map(patient).filter(Boolean),", """ const active=new Map((window.data?.patients||[]).filter(p=>p&&p.active!==false&&!p.deleted&&!p._deleted).map(p=>[String(p.id),p])),seen=new Set();
 const rows=census.areas.map(a=>{const ps=areaPatientIds(a).filter(id=>active.has(String(id))&&!seen.has(String(id))).map(id=>{seen.add(String(id));return active.get(String(id))}),""")
c=replace_once(c," const total=rows.reduce", """ const linked=seen.size,unlinked=[...active.entries()].filter(([id])=>!seen.has(id)).map(([,p])=>p);
 const pending={a:{ageb:'Sin sectorizar',sector:'—',locality:'Sin vivienda vinculada'},blocks:0,homes:0,total:unlinked.length,under1:0,one4:0,five9:0,ten19:0,twenty59:0,sixty:0,unknown:0,up:0,follow:0};unlinked.forEach(p=>{pending[ageBand(p)]++;const e=clinicalEvaluation(p);if(e){if(Number(e?.counts?.due||0)===0&&Number(e?.counts?.outOfTime||0)===0)pending.up++;else pending.follow++;}});if(unlinked.length)rows.push(pending);
 const total=rows.reduce""")
c=replace_once(c,"${total.total||0} personas censadas","${total.total||0} registrados · ${linked} vinculados · ${unlinked.length} sin sectorizar")
c=replace_once(c,"La población no vinculada a una vivienda todavía no forma parte de esta tabla.","La fila Sin sectorizar incluye pacientes sin vivienda vinculada; no se les asigna una AGEB ficticia.")
# BETA census: calendar age, not approximate years, and mobile review worklist.
c=replace_once(c,"function ageBand(p){const days=ageDays(p);if(days==null)return'unknown';const years=days/365.25;", """function ageBand(p){const raw=String(p?.birth||'');if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(raw))return'unknown';const birth=new Date(raw+'T12:00:00'),now=new Date();if(!Number.isFinite(birth.getTime())||Number(raw.replace(/-/g,''))>now.getFullYear()*10000+(now.getMonth()+1)*100+now.getDate()||birth.getFullYear()!==Number(raw.slice(0,4))||birth.getMonth()+1!==Number(raw.slice(5,7))||birth.getDate()!==Number(raw.slice(8,10)))return'unknown';let years=now.getFullYear()-birth.getFullYear();if(now.getMonth()<birth.getMonth()||(now.getMonth()===birth.getMonth()&&now.getDate()<birth.getDate()))years--;""")
# Align the population table with the worklist; duplicate/orphan links are review, not a sector.
c=replace_once(c," const rows=census.areas.map(a=>{const ps=areaPatientIds(a).filter(id=>active.has(String(id))&&!seen.has(String(id)))", """ const review=window.VATCensusReview?.inspect(census,[...active.values()],window.VATUnitContext?.currentUnit?.()||'');
 const reviewIds=new Set((review?.rows||[]).filter(x=>x.status==='review').map(x=>x.id));if(review){for(const id of active.keys())if(!review.rows.some(x=>x.id===id))active.delete(id);}
 const rows=(review?.areas||census.areas).map(a=>{const ps=areaPatientIds(a).filter(id=>active.has(String(id))&&!seen.has(String(id))&&!reviewIds.has(String(id)))""")
c=replace_once(c,"filter(([id])=>!seen.has(id)).map(([,p])=>p);","filter(([id])=>!seen.has(id)&&!reviewIds.has(id)).map(([,p])=>p);")
c=replace_once(c,"if(unlinked.length)rows.push(pending);","""if(unlinked.length)rows.push(pending);
 const disputed={...pending,a:{ageb:'Revisar vínculos',sector:'—',locality:'Ubicación duplicada o fuera del catálogo'},total:0,under1:0,one4:0,five9:0,ten19:0,twenty59:0,sixty:0,unknown:0,up:0,follow:0};for(const id of reviewIds){const p=active.get(id);if(p){disputed.total++;disputed[ageBand(p)]++;}}if(disputed.total)rows.push(disputed);""")
c=replace_once(c,"${unlinked.length} sin sectorizar","${unlinked.length} sin sectorizar · ${disputed.total} por revisar")
cpath.write_text(c,"utf-8")
# Complementary timing: load after native engines, without modifying login.
shutil.copyfile(Path("beta/clinical-timing.js"),OUT/"beta-clinical-timing.js")
suggest=OUT/"js/modules/module-03-vat-v166-script.js"
st=suggest.read_text("utf-8")
st=replace_once(st,"esc(x.reason||x.action||'Sugerida para valoración hoy')","esc(x.accelerated?'Valorar esquema acelerado':x.reason||x.action||'Sugerida para valoración hoy')")
st=replace_once(st,'  <div class="vat-v166-sub"><div class="vat-v166-grid">','  <div class="vat-v166-sub">${x.minimumReason?`<details class="vat-beta-minimum"><summary>Fecha mínima: ${esc(x.minimumDate||"—")}</summary><small>${esc(x.minimumReason)}</small></details>`:""}<div class="vat-v166-grid">')
suggest.write_text(st,"utf-8")
shutil.copyfile(Path("beta/clinical-ui.js"),OUT/"beta-clinical-ui.js")
html=replace_once(html,"</body>",'<script src="beta-clinical-timing.js?v=2"></script><script src="beta-clinical-ui.js?v=13"></script></body>')
from patch_winter import apply as apply_winter
html=apply_winter(OUT,html,replace_once)
# Rapid capture and daily print pagination on the isolated BETA only.
shutil.copyfile(Path("beta/rapid-capture.js"),OUT/"beta-rapid-capture.js")
html=replace_once(html,"</body>",'<script src="beta-rapid-capture.js?v=8"></script></body>')
g=gate_path.read_text("utf-8")
g=replace_once(g,"screening:{covidRisk:", "screening:{reportGroup:x.mode==='current'?(x.row?.querySelector('.vat-beta-report-group')?.value||''):'',covidRisk:")
g=replace_once(g,"vaccinatorEmail:activeUser.email||'',createdAt:", "vaccinatorEmail:activeUser.email||'',unitId:activeUser.unitId||activeUser.unit||'',createdAt:")
g=replace_once(g," const rows=typeof window.vatV165Collect", """ if(window.VATRapid?.active()&&!window.VATRapid.confirmed()){showErrors(msg,[{message:'Confirma la revisión y las dosis efectivamente aplicadas en Atención rápida (casilla de verificación antes de Guardar).'}]);return}
 const rows=typeof window.vatV165Collect""")

g=replace_once(g,"if(typeof window.patientRecord==='function')window.patientRecord(p.id)","if(window.VATRapid?.afterSave(created))return;if(typeof window.patientRecord==='function')window.patientRecord(p.id)")
g=replace_once(g,"if(!p){msg.textContent='Selecciona al paciente.';return}if(!vaccinator){msg.textContent='Captura el vacunador responsable.';return}if(!reviewed){msg.textContent='Confirma la verificación previa.';return}", """if(!p){showErrors(msg,[{message:'Selecciona al paciente.'}]);return}if(!vaccinator){showErrors(msg,[{message:'Captura el vacunador responsable.'}]);return}if(!reviewed){showErrors(msg,[{message:'Marca la casilla de verificación previa.'}]);return}""")
g=replace_once(g,"if(!rows.length){msg.textContent='Captura por lo menos una vacuna.';return}if(rows.length>20){msg.textContent='El máximo es de 20 vacunas por consulta.';return}","if(!rows.length){showErrors(msg,[{message:'Captura por lo menos una vacuna.'}]);return}if(rows.length>20){showErrors(msg,[{message:'El máximo es de 20 vacunas por consulta.'}]);return}")
g=replace_once(g,"function showErrors(msg,items){window.vatBetaErrorDialog?.(items);","function showErrors(msg,items){if(typeof window.vatBetaErrorDialog==='function')window.vatBetaErrorDialog(items);else msg.scrollIntoView?.({block:'center'});")
# Restore only the touched records on a pre-persistence failure (the old gate
# reported success even when the core save returned false).
g=replace_once(g," try{\n   // Reserva/consume frascos PRIMERO.", """ const beforeTx={vaccinations:window.data.vaccinations.length,audit:window.data.openVialAudit,auditLength:window.data.openVialAudit?.length||0,profile:p.clinicalProfile,lots:new Map(current.filter(x=>x.lot).map(x=>[x.lot,x.lot.qty])),vials:new Map(current.filter(x=>x.result.vial).map(x=>[x.result.vial,{...x.result.vial}]))};
 let committed=false;
 function rollback(){window.data.vaccinations.splice(beforeTx.vaccinations);if(Array.isArray(beforeTx.audit)){beforeTx.audit.splice(beforeTx.auditLength);window.data.openVialAudit=beforeTx.audit}else if(beforeTx.audit===undefined)delete window.data.openVialAudit;else window.data.openVialAudit=beforeTx.audit;if(beforeTx.profile===undefined)delete p.clinicalProfile;else p.clinicalProfile=beforeTx.profile;for(const [lot,qty] of beforeTx.lots)lot.qty=qty;for(const [vial,old] of beforeTx.vials){for(const k of Object.keys(vial))if(!Object.hasOwn(old,k))delete vial[k];Object.assign(vial,old)}}
 function persisted(){try{const stored=JSON.parse(window.localStorage?.getItem('vat_v1_data')||'{}').vaccinations||[];return created.length===plans.length&&created.every(r=>stored.some(x=>String(x.id)===String(r.id)))}catch(_){return false}}
 try{
   // Reserva/consume frascos PRIMERO.""")
g=replace_once(g,"if(typeof window.save==='function')window.save();","if(typeof window.save!=='function'||window.save()===false)throw new Error('No fue posible confirmar el almacenamiento local.');committed=true;")
g=replace_once(g,"}catch(err){console.error('[Clinical Safety Gate] commit cancelado',err);showErrors(msg,[{message:`No se guardó la aplicación: ${err.message||err}`}]);}","""}catch(err){console.error('[Clinical Safety Gate] error de guardado o navegación',err);if(committed||persisted()){msg.textContent='Aplicación guardada. No se pudo completar la navegación; revisa el expediente antes de repetir.';msg.scrollIntoView?.({block:'center'});return}rollback();showErrors(msg,[{message:`No se guardó la aplicación: ${err.message||err}`}]);}""")
gate_path.write_text(g,"utf-8")
# Hepatitis B: only current stock presentation for new entries; preserve the legacy identifiers
# and old lots so that historical records and inventory counts are not rewritten.
hep_inventory=OUT/"js/modules/module-36-vat-v19303-inventory-editor.js"
hi=hep_inventory.read_text("utf-8")
hi=replace_once(hi,"return BIOLOGICS.map(b=>`<option", "return BIOLOGICS.filter(b=>b.code!=='HEPB_PED'||selected==='HEPB_PED').map(b=>`<option")
hi=replace_once(hi,"name:'Hepatitis B pediátrica 10 µg unidosis'","name:'Hepatitis B pediátrica 10 µg unidosis (presentación anterior)'")
hi=replace_once(hi,"name:'Hepatitis B 20 µg multidosis'","name:'Hepatitis B 20 µg/mL multidosis'")
hi=replace_once(hi,"  if(entryDate>today())","  if(productCode==='HEPB_PED'&&(!previous||previous.productCode!=='HEPB_PED')){if(msg)msg.textContent='Presentación anterior: no registrarla como nueva entrada. Selecciona la presentación realmente disponible.';return}\n  if(previous&&['HEPB_PED','HEPB_20'].includes(previous.productCode)&&previous.productCode!==productCode){if(msg)msg.textContent='No conviertas un lote existente a otra presentación. Concilia sus existencias y registra el nuevo lote.';return}\n  if(entryDate>today())")
hep_inventory.write_text(hi,"utf-8")
report=OUT/"js/modules/module-61-vat-v193155-official-formats-final.js"
r=report.read_text("utf-8")
r=replace_once(r,"function appliedHere(v){const s=", "function appliedHere(v){if(v.recordType==='history'||v.deleted||v._deleted||v.clinicalSafety?.status==='REVIEW_REQUIRED')return false;const s=")
r=replace_once(r,"String(v.sex", "String(v.sex") if False else r
r=replace_once(r,"   s+=directText(group,c('curp','B')", "   s+=directText(group,c('coverage','M'),row,p.healthCoverageCode||'',patientColor,10);\n   s+=directText(group,c('curp','B')")
r=replace_once(r,"   s+=directText(group,c('curp','C')", "   s+=directText(group,c('coverage','N'),row,p.healthCoverageCode||'',patientColor,10);\n   s+=directText(group,c('curp','C')")
start=r.index(" rows.slice(0,MAX[group])")
end=r.index("\n}",start)
r=r[:start]+""" const pages=[];
 for(let offset=0;offset<Math.max(1,rows.length);offset+=MAX[group]){
  svg='';rows.slice(offset,offset+MAX[group]).forEach((it,i)=>svg+=patientSvg(group,it,rowStart+i*rowStride));
  pages.push(svgSheet(ASSET[group][0],w,h,svg,`vat55-${group}`,CROP[group][0]));
 }
 return '<div class="vat55-pages">'+pages.join('')+'</div>';"""+r[end:]
# Verify patient address columns against the bundled workbook headers.
r=replace_once(r,"c('street','V'),row,p.addressStreet","c('street','T'),row,p.addressStreet")
r=replace_once(r,"c('ext','W'),row,p.addressExt","c('ext','V'),row,p.addressExt")
r=replace_once(r,"c('street','W'),row,p.addressStreet","c('street','U'),row,p.addressStreet")
r=replace_once(r,"c('ext','X'),row,p.addressExt","c('ext','W'),row,p.addressExt")
r=replace_once(r,"c('neighborhood','S'),row+Number(ds.offsets?.neighborhood||1),p.addressNeighborhood","c('neighborhood','W'),row,p.addressNeighborhood")
r=replace_once(r,"c('neighborhood','T'),row+Number(ds.offsets?.neighborhood||1),p.addressNeighborhood","c('neighborhood','X'),row,p.addressNeighborhood")
# Daily reconciliation: surface omissions instead of silently treating every report as complete.
r=replace_once(r,"function render(key){", """function dailyAudit(d=dateSel()){
 const rows=appRows(d,true),issues=[],seen=new Set();
 for(const v of rows){const p=pFor(v);
  if(!p||age(p,d).y<0){issues.push({id:v.id,reason:'Expediente o edad faltante'});continue}
  const group=groupFor(p,d),V=vaccine(v.vaccine),D=dose(v.dose),cols=designCfg(group)?.vaccines?.[V+'|'+D]||VC[group][V+'|'+D]||VC[group][V+'|'+(D==='U'?'1':'U')];
  if(!cols)issues.push({id:v.id,reason:'Dosis sin columna de Anexo '+group.toUpperCase()+': '+v.vaccine+' '+v.dose});
  else{const key=[p.id,group,cols.join(',')].join('|');if(seen.has(key))issues.push({id:v.id,reason:'Dos aplicaciones comparten columna de Anexo '+group.toUpperCase()});seen.add(key)}
  if(!target06(v,p,d))issues.push({id:v.id,reason:'Dosis sin ubicación en 06-P: '+v.vaccine});
  if(!p.healthCoverageCode)issues.push({id:v.id,reason:'Derechohabiencia sin código'});
 }
 return {count:rows.length,issues};
}
window.VATDailyAudit=dailyAudit;
function render(key){""")
r=replace_once(r,"document.querySelectorAll('.vat55-tabs button').forEach", """if(['1a','1b','1c','06p'].includes(key)){const audit=dailyAudit();const banner=document.createElement('div');banner.className='notice no-print';banner.textContent='Conciliación preliminar del RDA: '+audit.count+' aplicaciones actuales · '+audit.issues.length+' observaciones. '+(audit.issues.length?[...new Set(audit.issues.map(x=>x.reason))].join(' · '):'Sin omisiones detectadas por el control de cobertura. Verifica clasificación y vista previa.');el.prepend(banner);}
 document.querySelectorAll('.vat55-tabs button').forEach""")
r=replace_once(r,"MAX={'1a':12,'1b':12,'1c':14}","MAX={'1a':10,'1b':10,'1c':12}")
r=replace_once(r,"cols=custom||VC[group][key]||VC[group][`${V}|${D==='U'?'1':'U'}`]","cols=window.VATRDAmodel?window.VATRDAmodel.mapCenso(v,p,window.VATRDAmodel.age(p.birth,d)||{years:-1}).cols:custom||VC[group][key]")
r=replace_once(r,"function target06(v,p,d){","function target06(v,p,d){if(window.VATRDAmodel){const a=window.VATRDAmodel.age(p.birth,d),t=a&&window.VATRDAmodel.map06(v,p,a);if(!t||!t.row||t.col==='Y')return null;return {side:t.sheet===4?'front':'back',row:t.row,col:window.VATRDAmodel.colNum(t.col)-4}}")
r=replace_once(r,"function dailyAudit(d=dateSel()){","function dailyAudit(d=dateSel()){if(window.VATRDAmodel){const m=window.VATRDAmodel.plan(appRows(d,true),window.data?.patients||[],d);return {count:m.detail.length,issues:m.detail.flatMap(x=>x.issues.map(reason=>({id:x.id,reason})))}}")
r=replace_once(r,"Vista fiel de las plantillas oficiales. La aplicación solo escribe sobre los espacios correspondientes.","Vista preliminar. Descarga el Excel BETA y verifica la hoja de conciliación antes de imprimir.")
for script in ("rda-model","rda-xlsx"):
 shutil.copyfile(Path("beta/"+script+".js"),OUT/("beta-"+script+".js"))
 html=replace_once(html,"</body>",'<script src="beta-'+script+'.js?v=3"></script></body>')
# RDA: strict identity where IDs exist, unit scoping, shared model and official image coordinates.
r=replace_once(r,"return (k.ids.length&&ids.some(x=>k.ids.includes(x)))||(k.emails.length&&emails.some(x=>k.emails.includes(x)))||(k.names.length&&names.some(x=>k.names.includes(x)))","return ids.length&&k.ids.length?ids.some(x=>k.ids.includes(x)):emails.length&&k.emails.length?emails.some(x=>k.emails.includes(x)):k.names.length&&names.some(x=>k.names.includes(x))")
r=replace_once(r,"&&appliedHere(v)&&(!own||belongs(v))","&&appliedHere(v)&&(!v.unitId||String(v.unitId)===unitId())&&(!own||belongs(v))")
r=replace_once(r,"'06p':[{x:0,y:0,w:2105,h:2200},{x:0,y:0,w:2200,h:1309}]","'06p':[{x:0,y:0,w:2020,h:1444},{x:0,y:0,w:1890,h:1293}]")
# Same validated model for preview and export, including omissions and deduplication.
a=r.index(" for(const v of appRows(d,true)){",r.index("function render06()"))
b=r.index(" let sf=",a)
r=r[:a]+""" const m=window.VATRDAmodel?.plan(appRows(d,true),window.data?.patients||[],d);
 if(m){for(const [k,n] of Object.entries(m.totals)){const [sh,ref]=k.split("!"),mt=ref.match(/^([A-Z]+)([0-9]+)$/);if(!mt)continue;const rr=Number(mt[2]);if(sh==="4")front.set(rr+"|"+(window.VATRDAmodel.colNum(mt[1])-4),n);else if(sh==="5")back.set(rr,n);}}
 """+r[b:]
r=replace_once(r,"""sf+=blueText(1818,42,dp.d,15,'middle','font-weight="700"')+blueText(1897,42,dp.m,15,'middle','font-weight="700"')+blueText(1968,42,dp.y.slice(-2),15,'middle','font-weight="700"');""","sf+=blueText(1850,30,dp.d,13)+blueText(1900,30,dp.m,13)+blueText(1950,30,dp.y,13);")
r=replace_once(r," let sf='',sb='';const dp=dateParts(d);",""" let sf='',sb='';const dp=dateParts(d),u=curUser(),identity=cfg()?.identity||cfg()?.unitIdentity||{},name=u.name||u.fullName||'',unit=u.unitName||identity.unitName||'',clues=u.clues||identity.clues||'',js=u.jurisdictionName||identity.jurisdictionName||'',loc=u.localityName||identity.localityName||'';
 const header=(w,y,h,max)=>'<rect x="0" y="'+y+'" width="'+w+'" height="'+h+'" fill="white"/>'+blackText(10,y+13,'UNIDAD: '+unit+'   CLUES: '+clues+'   JURISDICCIÓN: '+js+'   LOCALIDAD: '+loc+'   RESPONSABLE: '+name,max,'start');
 sf+=header(2020,33,29,13);sb+=header(1890,37,47,13);""")
r=replace_once(r,"sb+=blueText(1948,42,dp.d,15)+blueText(2020,42,dp.m,15)+blueText(2094,42,dp.y.slice(-2),15);","sb+=blueText(1700,30,dp.d,15)+blueText(1750,30,dp.m,15)+blueText(1800,30,dp.y,15);")
r=replace_once(r,"for(const [r,n] of back){const y=22.2*r+5;sb+=tally(n,705,y,.9)}","for(const [r,n] of back){const y=132+(r-7)*23.3;sb+=tally(n,540,y,.9)+blueText(1850,y,n,14)}\n const rt=new Map();for(const [k,n] of front){const rr=Number(k.split('|')[0]);rt.set(rr,(rt.get(rr)||0)+n)}for(const [rr,n] of rt)sf+=blueText(1960,vat06FrontY(rr),n,14);")
r=replace_once(r," const d=dateSel(),m=new Map();\n for(const v of appRows(d,true))"," const d=dateSel(),m=new Map();if(window.VATRDAmodel){const plan=window.VATRDAmodel.plan(appRows(d,true),window.data?.patients||[],d);return [...plan.groups[group].values()].map(x=>({p:x.p,v:x.apps.map(z=>z.v)})).sort((a,b)=>[a.p.pat,a.p.mat,a.p.name].join(' ').localeCompare([b.p.pat,b.p.mat,b.p.name].join(' '),'es'));}\n for(const v of appRows(d,true))")
r=r.replace("p.curp||p.provisionalCurp||''","p.curp||''")
r=replace_once(r,"   s+=directText(group,c('guardian','T'),row,p.guardian||'',patientColor,Math.max(8,patientSize-2));","")
r=replace_once(r,"   s+=directText(group,c('guardian','U'),row,p.guardian||p.caregiver||'',patientColor,Math.max(8,patientSize-3));","")
r=r.replace("p.healthCoverageCode||''","window.VATRDAmodel?.coverage(p)||''")
# Anexo H: group actual recorded vials and never infer opening from dose counts.
a=r.index(" const d=dateSel(),apps=appRows(d,false),groups=new Map();",r.index("function renderH()"))
b=r.index(" let svg='';",a)
r=r[:a]+""" const d=dateSel(),selectedCtx=document.getElementById('vatFormatThermoContext')?.value||'unit:'+unitId(),model=window.VATRDAmodel?.thermoPlan(appRows(d,false),window.data?.inventory||[],window.data?.openVials||[],window.data?.patients||[],d,selectedCtx,unitId())||{groups:[],issues:[]};
 """+r[b:]
a=r.index(" // turno actual / primera hoja",r.index("function renderH()"))
b=r.index(" const dp=dateParts(d);",a)
r=r[:a]+""" for(const g of model.groups){const y=hRowCenter(g.row,0)+5,lotText=g.lots.map(x=>x.lot).join(' / '),cadText=g.lots.map(x=>fmtDate(x.expiry)).filter(Boolean).join(' / ');svg+=blueText(428,y,g.frascos,14)+blueText(565,y,g.doses,16)+blueText(712,y,lotText,13)+blueText(863,y,cadText,12);}
 """+r[b:]
r=replace_once(r," const selectedCtx=document.getElementById('vatFormatThermoContext')?.value||`unit:${unitId()}`;","")
# Pixel positions measured on the exact bundled 1495×1874 Anexo H image.
r=replace_once(r,"'h':[{x:0,y:0,w:2200,h:1921}]","'h':[{x:0,y:0,w:1495,h:1874}]")
r=replace_once(r,"return (copy?1232.5:268.5)+(row-13)*29.4","return (copy?1217:252.5)+(row-13)*29.4")
r=replace_once(r,'<rect x="635" y="${top}" width="154" height="24.4" fill="#fff"/>','<rect x="620" y="${top}" width="154" height="24.4" fill="#fff"/>')
r=replace_once(r,'<rect x="793" y="${top}" width="140" height="24.4" fill="#fff"/>','<rect x="778" y="${top}" width="140" height="24.4" fill="#fff"/>')
r=replace_once(r,"blueText(428,y,g.frascos,14)+blueText(565,y,g.doses,16)+blueText(712,y,lotText,13)+blueText(863,y,cadText,12)","blueText(413,y,g.frascos,14)+blueText(549,y,g.doses,16)+blueText(697,y,lotText,13)+blueText(848,y,cadText,12)")
a=r.index(" const dp=dateParts(d);for(const copy",r.index("function renderH()"))
b=r.index(" const tempCtx=",a)
r=r[:a]+""" const u=curUser(),identity=cfg()?.identity||cfg()?.unitIdentity||{},name=u.name||u.fullName||'',unit=u.unitName||identity.unitName||'',state=u.stateName||identity.stateName||'',js=u.jurisdictionName||identity.jurisdictionName||'',loc=u.localityName||identity.localityName||'';
 for(const copy of [0,1]){const oy=copy?950:0;svg+='<rect x="50" y="'+(125+oy)+'" width="1415" height="50" fill="white"/>'+blackText(50,140+oy,'ENTIDAD: '+state+'    JURISDICCIÓN: '+js+'    LOCALIDAD: '+loc,15,'start')+blackText(50,164+oy,'UNIDAD: '+unit+'     FECHA: '+fmtDate(d),15,'start');}
 svg+='<rect x="50" y="816" width="600" height="40" fill="white"/>'+blackText(50,836,'ELABORÓ: '+name,14,'start')+'<rect x="1000" y="749" width="200" height="20" fill="white"/><rect x="1000" y="1736" width="200" height="20" fill="white"/>';
 const tx={'08:00':1038,'10:00':1116,'12:00':1194.5,'14:00':1273,'16:00':1351,'18:00':1429};
 """+r[b:]
r=replace_once(r,"268.5+(10-val)*29.4","252.5+(10-val)*29.4")
r=replace_once(r,"Math.trunc(Number(o.t.temperature??o.t.value))","Number(o.t.temperature??o.t.value)")
r=replace_once(r,"if(!x||!Number.isFinite(val))return null;","if(!x||!Number.isFinite(val)||val>10||val< -4)return null;")
r=replace_once(r,"return svgSheet(ASSET.h[0],2200,1921,svg,'vat55-h',CROP.h[0]);","""return (model.issues.length||model.groups.some(g=>g.unknown)?'<div class="notice no-print">Anexo H: verificar frascos sin identificación o biológicos sin clasificación. '+esc(model.issues.join(' · '))+'</div>':'')+svgSheet(ASSET.h[0],2200,1921,svg,'vat55-h',CROP.h[0]);""")

report.write_text(r,"utf-8")
# Lifetime vaccination history: read date-partitioned records without copying or deleting them.
html=replace_once(html,"beta-clinical-timing.js?v=4","beta-clinical-timing.js?v=6")
shutil.copyfile(Path("beta/historical-clinical.js"),OUT/"beta-historical-clinical.js")
html=replace_once(html,"</body>",'<script src="beta-historical-clinical.js?v=2"></script></body>')
shutil.copyfile(Path("beta/lifetime-clinical.js"),OUT/"beta-lifetime-clinical.js")
html=replace_once(html,"</body>",'<script src="beta-lifetime-clinical.js?v=2"></script></body>')
shutil.copyfile(Path("beta/history.js"),OUT/"beta-history.js")
html=replace_once(html,"</body>",'<script src="beta-history.js?v=5"></script></body>')
# Keep historical recommendations visible in the clinical review, never as selectable doses.
hq=OUT/"js/modules/module-03-vat-v166-script.js"
hq.write_text(replace_once(hq.read_text("utf-8"),"items=[...basics,...special].filter(x=>!(","items=[...basics,...special].filter(x=>!x.reviewOnly&&!("),"utf-8")
hd=OUT/"js/modules/module-01.js"
hd.write_text(replace_once(hd.read_text("utf-8"),"return `<li><b>${esc(x.vaccine)} · ${esc(x.dose)}</b><br>","return `<li${x.reviewOnly?' data-vat-review-only=\"true\"':''}><b>${esc(x.vaccine)} · ${esc(x.dose)}</b><br>"),"utf-8")
hu=OUT/"beta-clinical-ui.js"
hu.write_text(replace_once(hu.read_text("utf-8"),'for(const li of box.querySelectorAll("li")){','for(const li of box.querySelectorAll("li:not([data-vat-review-only])")){'),"utf-8")
html=replace_once(html,"beta-clinical-ui.js?v=14","beta-clinical-ui.js?v=16")
hist_gate=OUT/"js/modules/module-72-vat-v1931651-clinical-safety-gate.js"
hg=hist_gate.read_text("utf-8")
hg=replace_once(hg," if(row.mode!=='current'){",""" if(row.mode!=='current'){
  if(row.date>today())errors.push({code:'HISTORY_FUTURE_DATE',message:'Un antecedente no puede tener una fecha posterior a hoy.'});
  const meta=row.row?.dataset;if(meta?.vatHistoryStart&&(String(patient.id)!==meta.vatHistoryPatient||row.date<meta.vatHistoryStart||row.date>=meta.vatHistoryEnd))errors.push({code:'HISTORY_STAGE_RANGE',message:'Verifica el paciente y la fecha real dentro de la etapa histórica elegida.'});""")
hg=replace_once(hg," if(row.mode!=='current'){"," if(row.mode==='current'&&row.row?.dataset?.vatHistoryStart)errors.push({code:'HISTORY_MODE',message:'Esta fila se abrió como antecedente; no puede registrarse como aplicación actual.'});\n if(row.mode!=='current'){")
hg=replace_once(hg,"return{ok:true,errors,warnings,vial:null};","return{ok:errors.length===0,errors,warnings,vial:null};")
hist_gate.write_text(hg,"utf-8")
# Standalone synthetic bridge laboratory (no backend, no patient data).
shutil.copytree(Path("beta/bridge-ui"),OUT/"bridge-ui",dirs_exist_ok=True,ignore=shutil.ignore_patterns("*.test.cjs","*.md"))
shutil.copyfile(Path("beta/bridge-entry.js"),OUT/"beta-bridge-entry.js")
html=replace_once(html,"</body>",'<script src="beta-bridge-entry.js?v=1"></script></body>')
# Access management and duplicate-check demonstrations, exclusively offline.
shutil.copytree(Path("beta/access-control"),OUT/"access-control",dirs_exist_ok=True)
shutil.copyfile(Path("beta/access-entry.js"),OUT/"beta-access-entry.js")
shutil.copyfile(Path("beta/identity-check.js"),OUT/"beta-identity-check.js")
html=replace_once(html,"</body>",'<script src="beta-identity-check.js?v=1"></script><script src="beta-access-entry.js?v=1"></script></body>')
# Sectorization review works only on the existing census, no new backend.
shutil.copyfile(Path("beta/census-worklist.js"),OUT/"beta-census-worklist.js")
html=replace_once(html,"</body>",'<script src="beta-census-worklist.js?v=1"></script></body>')
# Do not auto-select a manzana using three streets or prioritize one sector in ambiguous matches.
ip=OUT/"js/modules/module-77-vat-v1931666-census-clinical-hotfix.js"
it=ip.read_text("utf-8")
ia=it.index("function resolveLocal(prefix='p'){")
ib=it.index("function inegi()",ia)
it=it[:ia]+"""function resolveLocal(prefix='p'){const a=addr(prefix),t=territoryPrefix(prefix),core=window.VATCensusReview;if(!core||!t.area||!t.block||t.block.value)return false;const wanted=[a.street,a.between1,a.behind,a.between2],u=window.getCurrentUser?.()||window.currentUser||{},c=core.inspect(localState(),[],u.unitId||u.unit_id||''),found=core.matches(wanted,c.blocks,t.area.value);if(found.length!==1){if(found.length>1)updateStatus(prefix,'Varias manzanas coinciden. Confirma el sector manualmente.');return false}const b=found[0];t.area.value=b.areaId;window.vatPatientTCAreaChanged?.(prefix);t.block.value=b.id;window.vatPatientTCBlockChanged?.(prefix);updateStatus(prefix,'Coincidencia de cuatro calles. Confirma la manzana y el número de vivienda antes de guardar.');return true}
"""+it[ib:]
ip.write_text(it,"utf-8")
# INEGI BETA: individual confirmed association, preserve validated streets and large public geometry cache.
ip=OUT/"js/modules/module-77-vat-v1931666-census-clinical-hotfix.js"
it=ip.read_text("utf-8")
it=replace_once(it,"function inegi(){try{return JSON.parse(localStorage.getItem(INEGI_KEY)||'null')}catch(_){return null}}", """let inegiMemory=null;
function inegi(){if(inegiMemory)return inegiMemory;try{return JSON.parse(localStorage.getItem(INEGI_KEY)||'null')}catch(_){return null}}
async function storeInegi(payload){inegiMemory=payload;try{localStorage.setItem(INEGI_KEY,JSON.stringify(payload));return true}catch(_){}try{if(window.VATStorage?.put){await window.VATStorage.put(INEGI_KEY,payload,{entity:'publicInegiGeometry'});return true}}catch(_){}return false}
async function recoverInegi(){try{const d=await window.VATStorage?.get?.(INEGI_KEY);if(d?.geometries?.length&&(!inegi()?.at||String(d.at)>String(inegi().at))){inegiMemory=d;fillDatalists()}}catch(_){}}
setTimeout(recoverInegi,200);
""")
it=replace_once(it,"localStorage.setItem(INEGI_KEY,JSON.stringify(payload));fillDatalists();updateStatus(prefix,", "const persisted=await storeInegi(payload);fillDatalists();updateStatus(prefix,")
it=replace_once(it,'return payload}catch(e){const old=inegi();', "if(!persisted)updateStatus(prefix,'INEGI disponible en esta sesión; el dispositivo no pudo guardar la copia para uso sin conexión.');return payload}catch(e){const old=inegi();")
# Never guess a full INEGI key or change an existing street boundary from a background refresh.
ia=it.index("function linkManualBlock(b,d=inegi()){")
ib=it.index("function entryForLocalBlock",ia)
it=it[:ia]+"""function linkManualBlock(b,d=inegi()){if(!b?.inegiMapValidated||!b.inegiGeoKey)return null;return (d?.geometries||[]).find(g=>String(g.geoKey)===String(b.inegiGeoKey))||null}
"""+it[ib:]
ia=it.index("function applyInegiToLocal(d={blocks:{}}){")
ib=it.index("function fillDatalists()",ia)
it=it[:ia]+"""function applyInegiToLocal(){const st=localState(),api=window.VATTerritorialCensus,bs=st.blocks||[];return{filled:bs.filter(b=>api?.blockConfigured?.(b)).length,partial:bs.filter(b=>!api?.blockConfigured?.(b)).length,total:bs.length,ambiguous:bs.filter(b=>b.inegiNeedsSectorDisambiguation).length,manual:bs.filter(b=>b.boundarySource==='MANUAL').length}}
"""+it[ib:]
# Legacy sequential assignment is superseded by explicit one-to-one binding.
ia=it.index("function mapSave(){")
ib=it.index("function openMapSelector(",ia)
it=it[:ia]+"""function mapSave(){window.VATInegiMapBETA?.open?.(window.__vatInegiMapState?.areaId);document.getElementById('vatInegiMapModal')?.remove()}
"""+it[ib:]
ia=it.index("function streetsForGeometry(")
it=it[:ia]+"""async function importMunicipalGeoJSON(mz,roads){const mf=featureList(mz),rf=featureList(roads),prefix=ENT+MUN;if(!mf.length||!rf.length)throw Error('Selecciona los dos archivos GeoJSON del municipio.');if(mf.some(f=>!String(prop(f,'cvegeo','cve_geo')).startsWith(prefix)))throw Error('Las manzanas no corresponden a Boca del Río.');if(rf.some(f=>{const k=String(prop(f,'cvegeo','cve_geo')),e=String(prop(f,'cve_ent')),m=String(prop(f,'cve_mun'));return k?!k.startsWith(prefix):!(e.padStart(2,'0')===ENT&&m.padStart(3,'0')===MUN)}))throw Error('Las vialidades no corresponden a Boca del Río.');const d=buildInegiPayload(mz,roads);if(!cacheHealthy(d))throw Error('El catálogo es incompleto; no se reemplazó el anterior.');d.source='GeoJSON municipal importado por personal · verificar procedencia INEGI';await storeInegi(d);fillDatalists();return d}
"""+it[ia:]
it=replace_once(it,"cache:inegi,resolveLocal,","cache:inegi,streetsForGeometry,importMunicipalGeoJSON,resolveLocal,")
ip.write_text(it,"utf-8")
shutil.copyfile(Path("beta/inegi-map.js"),OUT/"beta-inegi-map.js")
html=replace_once(html,"</body>",'<script src="beta-inegi-map.js?v=1"></script></body>')
# Shared unit address catalogue in BETA, with free text kept in both registration flows.
shutil.copyfile(Path("beta/address-catalog.js"),OUT/"beta-address-catalog.js")
html=replace_once(html,"</body>",'<script src="beta-address-catalog.js?v=1"></script></body>')
rp=OUT/"beta-rapid-capture.js"
rt=rp.read_text("utf-8")
rt=replace_once(rt,"const activeNeighborhoodCatalog=()=>{const u=user();return neighborhoodCatalog(u.unitId||u.unit_id,D().rapidNeighborhoodCatalogByUnit)};","const activeNeighborhoodCatalog=()=>{const u=user();return root.VATAddressCatalog?.names('colonies')||neighborhoodCatalog(u.unitId||u.unit_id,D().rapidNeighborhoodCatalogByUnit)};")
rt=replace_once(rt,'suggestions=neighborhoodMatches(all?"":input.value,activeNeighborhoodCatalog());','suggestions=root.VATAddressCatalog?.match("colonies",all?"":input.value)||neighborhoodMatches(all?"":input.value,activeNeighborhoodCatalog());')
rt=replace_once(rt,"p.addressNeighborhood=normalizeNeighborhood(p.addressNeighborhood,activeNeighborhoodCatalog());","p.addressNeighborhood=root.VATAddressCatalog?.canonical('colonies',p.addressNeighborhood)||normalizeNeighborhood(p.addressNeighborhood,activeNeighborhoodCatalog());p.addressStreet=root.VATAddressCatalog?.canonical('streets',p.addressStreet)||p.addressStreet;")
rp.write_text(rt,"utf-8")
html=replace_once(html,"beta-rapid-capture.js?v=8","beta-rapid-capture.js?v=9")
ip=OUT/"js/modules/module-77-vat-v1931666-census-clinical-hotfix.js"
it=ip.read_text("utf-8")
it=replace_once(it,"return{street:g('Street'),ext:g('Number'),neighborhood:g('Neighborhood'),municipality:g('Municipality'),state:g('State'),postal:g('Postal'),between1:g('Between1'),between2:g('Between2'),behind:g('Behind')}","const c=(k,t)=>window.VATAddressCatalog?.canonical(k,t)||t;return{street:c('streets',g('Street')),ext:g('Number'),neighborhood:c('colonies',g('Neighborhood')),municipality:g('Municipality'),state:g('State'),postal:g('Postal'),between1:c('streets',g('Between1')),between2:c('streets',g('Between2')),behind:c('streets',g('Behind'))}")
ip.write_text(it,"utf-8")
# Household record preserves existing census homes and patient identity.
shutil.copyfile(Path("beta/census-households.js"),OUT/"beta-census-households.js")
html=replace_once(html,"</body>",'<script src="beta-census-households.js?v=1"></script></body>')
hp=OUT/"js/modules/module-66-vat-v193164-territorial-census.js"
ht=hp.read_text("utf-8")
# Never prune a saved empty home or family metadata when reducing the expected count.
ht=replace_once(ht,"||h.lot||h.notes||visitsByHome.has(h.id)","||!h.placeholder||h.reportedResidents!=null||(h.families||[]).length||h.lot||h.notes||visitsByHome.has(h.id)")
ht=replace_once(ht,"x.inegiNeedsSectorDisambiguation=false;try{window.VATINEGI", "x.inegiNeedsSectorDisambiguation=false;x.inegiNeedsReview=false;try{window.VATINEGI")
# Existing assignment API is also used from the expediente: reject duplicate or foreign links and retain families on same-home edits.
ha=ht.index("function assignPatient(patientId,")
hb=ht.index("window.vatTCLinkFromCare",ha)
ht=ht[:ha]+"""function assignPatient(patientId,areaId,blockId,homeNumber,streets=[],activity='Vinculación desde expediente'){
 patientId=String(patientId||'');homeNumber=Number(homeNumber);
 if(!patientId||!areaId||!blockId||!Number.isSafeInteger(homeNumber)||homeNumber<1||homeNumber>9999)throw Error('Selecciona AGEB/sector, manzana y consecutivo entero de vivienda.');
 const u=window.VATUnitContext?.currentUnit?.()||'',rows=window.data?.patients||[],review=window.VATCensusReview?.inspect(census,rows,u),r=review?.rows.find(x=>x.id===patientId),pp=rows.find(x=>String(x.id)===patientId);
 if(!u||!r||!pp||r.status==='review')throw Error('Paciente o vínculo requiere revisión en la unidad activa.');
 const b=census.blocks.find(x=>x.id===blockId),a=census.areas.find(x=>x.id===areaId);
 if(!a||!b||b.areaId!==areaId||!review.byBlock.has(String(blockId)))throw Error('La manzana no corresponde al AGEB/sector o unidad.');
 const matches=census.homes.filter(x=>x.blockId===blockId&&Number(x.consecutive)===homeNumber);
 if(matches.length>1)throw Error('Hay viviendas duplicadas en esta manzana.');
 let h=matches[0];if(h&&((h.unitId&&String(h.unitId)!==String(u))||!['0','1','2','6'].includes(String(h.status||'0'))))throw Error('Revisa el tipo de inmueble o la unidad de la vivienda.');
 const previous=assignmentFor(patientId),moving=previous&&previous.home.id!==h?.id;
 if(moving&&!window.confirm('El paciente ya está vinculado a otra vivienda. ¿Confirmas actualizar su domicilio censal y retirarlo del grupo familiar anterior?'))throw Error('No se modificó la ubicación censal.');
 if(b.inegiNeedsReview||b.inegiNeedsSectorDisambiguation)throw Error('Confirma la delimitación de esta manzana desde el Censo.');
 const snapB={...b},oldH=h?{...h}:null,prevH=moving?{...previous.home}:null,snapP={...pp},visLen=census.visits.length,created=!h;
 function restore(obj,snap){for(const k of Object.keys(obj))if(!(k in snap))delete obj[k];Object.assign(obj,snap)}
 if(!blockConfigured(b)){if(streets.length!==4||!streets.every(realStreet)||!window.VATCensusReview.signature(streets))throw Error('Captura y confirma cuatro calles distintas en la manzana.');setBlockStreets(b,streets)}
 if(!h){h={id:uid('home'),unitId:u,blockId,consecutive:homeNumber,lot:'',status:'1',patientIds:[],placeholder:false};census.homes.push(h)}
 if(moving){previous.home.patientIds=(previous.home.patientIds||[]).filter(id=>String(id)!==patientId);previous.home.families=(previous.home.families||[]).map(f=>({...f,patientIds:(f.patientIds||[]).filter(id=>String(id)!==patientId)}))}
 h.patientIds=[...new Set([...(h.patientIds||[]).map(String),patientId])];h.placeholder=false;if(h.status==='0')h.status='1';b.totalHomes=Math.max(Number(b.totalHomes)||0,homeNumber);
 if(!previous||moving)census.visits.push({id:uid('visit'),homeId:h.id,date:today(),activity,kind:'identity_link',notes:'Paciente vinculado a su ubicación censal.',createdAt:new Date().toISOString()});
 function rollback(){restore(b,snapB);if(created)census.homes=census.homes.filter(x=>x!==h);else restore(h,oldH);if(moving)restore(previous.home,prevH);census.visits.length=visLen;restore(pp,snapP)}
 if(!persist()){rollback();throw Error('No se guardó la ubicación censal.')}
 Object.assign(pp,{ageb:a.ageb||'',censusAgeb:a.ageb||'',sector:a.sector||'',censusSector:a.sector||'',manzana:b.code||'',blockCode:b.code||'',casa:homeNumber,homeNumber,censusLocationUpdatedAt:new Date().toISOString()});
 try{if(typeof window.save!=='function'||window.save()===false)throw Error('No se guardó el expediente.')}catch(e){rollback();if(!persist())throw Error('Revisa el almacenamiento: no se pudo revertir el vínculo censal.');throw Error('No se guardó el expediente; vínculo censal revertido.')}
 return assignmentFor(patientId);
}
"""+ht[hb:]
hp.write_text(ht,"utf-8")
# Population dashboard: remove the duplicate legacy analytics with misleading denominators.
shutil.copyfile(Path("beta/census-population.js"),OUT/"beta-census-population.js")
html=replace_once(html,"</body>",'<script src="beta-census-population.js?v=1"></script></body>')
cp=OUT/"js/modules/module-66-vat-v193164-territorial-census.js"
ct=cp.read_text("utf-8")
ca=ct.index("function populationMatrix(){")
cb=ct.index("function summary(){",ca)
ct=ct[:ca]+"""function populationMatrix(){return '<section class="card" id="vatCensusPopulationBETA"><p>Calculando población de la unidad…</p></section>'}
function analytics(){return ''}
"""+ct[cb:]
# The household module already renders the validated block metrics, so avoid duplicate old counters.
ca=ct.index("function summary(){")
cb=ct.index("function rotatedStreets",ca)
# Keep helpers between summary and rotatedStreets, if present.
ce=ct.index("\n",ca)
ct=ct[:ca]+"function summary(){return ''}"+ct[ce:]
cp.write_text(ct,"utf-8")
# POA targets entered by the unit, no guessed official denominators.
shutil.copyfile(Path("beta/poa-targets.js"),OUT/"beta-poa-targets.js")
html=replace_once(html,"</body>",'<script src="beta-poa-targets.js?v=1"></script></body>')
# National demo: native attention against an isolated in-memory state; no core persistence or granular queue.
national_core=OUT/"js/modules/module-01.js"
nc=national_core.read_text("utf-8")
nc=replace_once(nc,"function save(){","window.__vatNationalSafeSandboxCore=true;\nfunction save(){\n  if(window.VATBetaNationalSession?.active())return window.VATBetaNationalSession.save();")
nc=replace_once(nc,"save=function(){\n  const ok=saveV133();","save=function(){\n  if(window.VATBetaNationalSession?.active())return window.VATBetaNationalSession.save();\n  const ok=saveV133();")
nc=replace_once(nc,"function show(id,b,fromRoute){","function show(id,b,fromRoute){if(window.VATBetaNationalSession?.active()&&!window.VATBetaNationalSession.routeAllowed(id))return;")
national_core.write_text(nc,"utf-8")
national_gate=OUT/GATE
ng=national_gate.read_text("utf-8")
ng=replace_once(ng," const prelim=[];rows.forEach", " if(window.VATBetaNationalSession?.active()&&!window.VATBetaNationalSession.allowCapture(p,rows)){showErrors(msg,[{message:'La atención nacional no está autorizada o intenta alterar antecedentes.'}]);return}\n const prelim=[];rows.forEach")
ng=replace_once(ng," const stamp=Date.now(),activeUser=", " if(p.nationalDemoReference&&(!window.VATBetaNationalSession?.active()||!window.VATBetaNationalSession.allowCapture(p,rows))){showErrors(msg,[{message:'La autorización de atención nacional ya no está vigente.'}]);return}\n const stamp=Date.now(),activeUser=")
ng=replace_once(ng,"window.VATClinicalSafety={","window.__vatNationalSafeSandboxGate=true;window.VATClinicalSafety={")
ng=replace_once(ng,"if(typeof window.patientRecord==='function')window.patientRecord(p.id)","if(p.nationalDemoReference&&!window.VATBetaNationalSession?.active())return;if(typeof window.patientRecord==='function')window.patientRecord(p.id)")
national_gate.write_text(ng,"utf-8")
national_sync=OUT/"js/modules/module-17-vat-h5s4-record-sync.js"
ns=national_sync.read_text("utf-8")
ns=replace_once(ns,"function captureChanges(){","function captureChanges(){if(window.VATBetaNationalSession?.active())return [];")
ns=replace_once(ns,"function persistMain(){","function persistMain(){if(window.VATBetaNationalSession?.active())return;")
ns=replace_once(ns,"async function runSync(options={}){","async function runSync(options={}){if(window.VATBetaNationalSession?.active())return {ok:false,reason:'national_demo'};")
national_sync.write_text(ns,"utf-8")
national_wa=OUT/"js/modules/module-27-vat-v1921-whatsapp-auto.js"
nw=national_wa.read_text("utf-8")
nw=replace_once(nw,"function reconcile(){","function reconcile(){if(window.VATBetaNationalSession?.active())return read();")
nw=replace_once(nw,"async function pushPending(){","async function pushPending(){if(window.VATBetaNationalSession?.active())return {ok:false,reason:'national_demo'};")
nw=replace_once(nw,"window.save=function(){const r=oldSave","window.save=function(){if(window.VATBetaNationalSession?.active())return window.VATBetaNationalSession.save();const r=oldSave")
national_wa.write_text(nw,"utf-8")
html=html.replace("module-27-vat-v1921-whatsapp-auto.js?v=2.3.4.22","module-27-vat-v1921-whatsapp-auto.js?v=2.3.4.22-national5")
html=html.replace("module-01.js?v=2.3.4.22","module-01.js?v=2.3.4.22-national5").replace("module-72-vat-v1931651-clinical-safety-gate.js?v=2.3.4.22","module-72-vat-v1931651-clinical-safety-gate.js?v=2.3.4.22-national5")

html=html.replace("module-17-vat-h5s4-record-sync.js?v=2.3.4.22","module-17-vat-h5s4-record-sync.js?v=2.3.4.22-national5")
# Synthetic national-access preview, no cloud connection and no real patient data.
shutil.copyfile(Path("beta/national-access-preview.js"),OUT/"beta-national-access-preview.js")
html=replace_once(html,"</body>",'<script src="beta-national-access-preview.js?v=5.1"></script></body>')
# Avoid legacy script that was already failing during parse: duplicate global const.
html,n=re.subn(r'<script\b[^>]*\bid="vat-v193-module"[^>]*></script>', '', html)
assert n==1, "Expected duplicate legacy cartilla script"
# Offline-only cloud stub remains frozen; do not attempt to wrap its getClient.
admin_module=OUT/"js/modules/module-76-vat-v1931658-admin-offline-excel.js"
admin_text=admin_module.read_text("utf-8")
admin_text=replace_once(admin_text,"patchSignup();patchSupabaseSignUp();ensureVaccinatedTab();","patchSignup();if(window.VATCloud?.configured?.()===true)patchSupabaseSignUp();ensureVaccinatedTab();")
admin_module.write_text(admin_text,"utf-8")
for path in ("index.html","Vacunas_a_Tiempo.html","vacunas_a_tiempo.html"): (OUT/path).write_text(html,"utf-8")
# Do not serve the original service worker, manifest, backend functions or redirect configuration.
assert not (OUT/"service-worker.js").exists()
assert "vatDemoEnter" in (OUT/AUTH).read_text("utf-8")
print("Isolated static BETA assembled; browser functional validation still required.")






