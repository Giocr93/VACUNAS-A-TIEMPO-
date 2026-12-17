"""Build only the isolated, synthetic-data VAT preview. Fail closed."""
import hashlib, re, shutil
from pathlib import Path
from urllib.request import Request, urlopen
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
def fetch(path):
    u=urljoin(BASE,path)
    with urlopen(Request(u,headers={"User-Agent":"VAT-isolated-beta/1","Accept-Encoding":"identity"}),timeout=35) as r:
        if urlsplit(r.geturl()).netloc!=urlsplit(BASE).netloc:
            raise ValueError("Unexpected redirect "+path)
        b=r.read()
        if path.endswith((".js",".css",".json")) and "text/html" in r.headers.get("Content-Type",""):
            raise ValueError("Not a static asset: "+path)
    if path in HASHES and hashlib.sha256(b).hexdigest()!=HASHES[path]:
        raise ValueError("Snapshot integrity mismatch: "+path)
    return b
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
 if(form){const fresh=form.cloneNode(false);form.replaceWith(fresh);fresh.innerHTML='<h2>VAT Profesional BETA</h2><p>Solo pruebas con datos ficticios. No uses credenciales reales.</p><button type="button" class="btn primary" id="vatDemoEnter">Entrar a unidad de demostración</button><p id="loginMsg"></p>';fresh.querySelector('#vatDemoEnter').addEventListener('click',()=>{const id='00000000-0000-4000-8000-000000000001';mirrorCloudUser({user:{id,email:'demo@example.invalid'}},{id,full_name:'Enfermería DEMO',role:'administrador',unit_id:'00000000-0000-4000-8000-000000000002',unit_name:'Unidad ficticia BETA',active:true});sessionStorage.removeItem('vat_cloud_session');sessionStorage.setItem('vat_offline_session','active');openApp();});}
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
for path in ("index.html","Vacunas_a_Tiempo.html","vacunas_a_tiempo.html"): (OUT/path).write_text(html,"utf-8")
# Do not serve the original service worker, manifest, backend functions or redirect configuration.
assert not (OUT/"service-worker.js").exists()
assert "vatDemoEnter" in (OUT/AUTH).read_text("utf-8")
print("Isolated static BETA assembled; browser functional validation still required.")
