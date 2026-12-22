import pathlib,sys,json,shutil
root=pathlib.Path(__file__).resolve().parent
out=pathlib.Path(sys.argv[1])
def once(s,a,b):
 if s.count(a)!=1:raise ValueError('Anchor mismatch '+a[:100])
 return s.replace(a,b,1)
p=out/'js/modules/module-100-vat-v2349-core-recovery.js'
s=p.read_text()
s=once(s,"function stableAddPatient(){\n  if(window.__vat23412PatientBusy)return false;","function stableAddPatient(){\n  if(window.__vat23412PatientBusy)return false;\n  const rapidTicket=window.VATRapidProduction?.captureTicket?.();\n  const rapidError=window.VATRapidProduction?.validate?.();if(rapidError){message(rapidError);return false}")
s=once(s,"censusPending:true};","censusPending:true,...(rapidTicket?window.VATRapidProduction.fields():{})};")
s=once(s,"setTimeout(()=>window.patientRecord?.(p.id),180);return true;","setTimeout(()=>{if(rapidTicket){if(window.VATRapidProduction?.afterRegistration?.(p,rapidTicket))return;return;}window.patientRecord?.(p.id)},180);return true;")
p.write_text(s)
shutil.copyfile(root/'rapid-production.js',out/'js/modules/module-107-vat-rapid-production.js')
p=out/'index.html';s=p.read_text();s=once(s,'module-100-vat-v2349-core-recovery.js?v=2.3.4.22','module-100-vat-v2349-core-recovery.js?v=2.3.4.38');s=once(s,'</body></html>','<script src="js/modules/module-107-vat-rapid-production.js?v=2.3.4.38"></script></body></html>');p.write_text(s)
p=out/'service-worker.js';s=p.read_text();s=once(s,"const CACHE_NAME='vat-v2.3.4.37';","const CACHE_NAME='vat-v2.3.4.38';");s=once(s,'  "./index.html",','  "./index.html",\n  "./js/modules/module-107-vat-rapid-production.js?v=2.3.4.38",\n  "./js/modules/module-100-vat-v2349-core-recovery.js?v=2.3.4.38",');p.write_text(s)
p=out/'version.json';v=json.loads(p.read_text());v.update(version='2.3.4.38',build='2.3.4.38',notes='Captura rápida de pacientes: formulario compacto y apertura del registro habitual de vacunación.');p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
print('VAT release 2.3.4.38 ready')
