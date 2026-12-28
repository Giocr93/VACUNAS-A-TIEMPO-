import pathlib,sys,json,shutil,re
root=pathlib.Path(__file__).resolve().parent
out=pathlib.Path(sys.argv[1])
def once(s,a,b):
 if s.count(a)!=1:raise ValueError('Anchor mismatch '+a[:100])
 return s.replace(a,b,1)
p=out/'js/modules/module-100-vat-v2349-core-recovery.js'
s=p.read_text()
s=once(s,"const VERSION='2.3.4.18';","const VERSION='2.3.4.40';")
s=once(s,"function stableAddPatient(){\n  if(window.__vat23412PatientBusy)return false;","function stableAddPatient(){\n  if(window.__vat23412PatientBusy)return false;\n  const rapidTicket=window.VATRapidProduction?.captureTicket?.();\n  const rapidError=window.VATRapidProduction?.validate?.();if(rapidError){message(rapidError);return false}")
s=once(s,"censusPending:true};","censusPending:true,...(rapidTicket?window.VATRapidProduction.fields():{})};")
s=once(s,"setTimeout(()=>window.patientRecord?.(p.id),180);return true;","if(rapidTicket && window.VATRapidProduction?.afterRegistration?.(p,rapidTicket))return true;setTimeout(()=>window.patientRecord?.(p.id),180);return true;")
p.write_text(s)
# Legacy auto-generator must not fill the official field in the native rapid flow.
p=out/'js/modules/module-57-vat-v193151-curp-provisional.js'
s=p.read_text()
s=once(s,"function generate(force=false){const curp=","function generate(force=false){if(document.getElementById('view')?.classList.contains('vat-rapid-new'))return '';const curp=")
p.write_text(s)
# The native core owns post-registration navigation; the legacy wrapper otherwise
# schedules a second record opening 140/420 ms later and can replace a different
# patient's record or cancel rapid vaccination.
NAV_MODULE='module-85-vat-v232-flow-audit-fixes.js'
p=out/'js/modules'/NAV_MODULE;s=p.read_text()
s=once(s,"function patchNewPatient(){\n  const base=window.addPatientV133;","function patchNewPatient(){\n  if(typeof window.VATCoreRecovery2349?.addPatient==='function')return;\n  const base=window.addPatientV133;")
p.write_text(s)
shutil.copyfile(root/'rapid-production.js',out/'js/modules/module-107-vat-rapid-production.js')
from patch_clinical_safety import patch,MODULES
patch(out)
from patch_history import patch as patch_history,MODULES as HISTORY_MODULES
patch_history(out)
from patch_formats import patch as patch_formats,MODULES as FORMAT_MODULES,CHANGED as FORMAT_CHANGED
patch_formats(out)
from patch_census import patch as patch_census,MODULES as CENSUS_MODULES,CHANGED as CENSUS_CHANGED
patch_census(out)
import sys
sys.path.insert(0,str(root.parent/'review/national-access'))
from patch_legacy import patch as patch_legacy,CHANGED as LEGACY_CHANGED
patch_legacy(out)
NATIONAL='module-118-vat-national-access.js'
shutil.copyfile(root.parent/'review/national-access/client.js',out/'js/modules'/NATIONAL)
FAMILY_MATCH='module-106-family-registration.js'
family=out/'js/modules'/FAMILY_MATCH
f=family.read_text()
f=once(f,"c.rpc('vat_superadmin_global_patients')","c.rpc('vat_national_family_match',{p_member_id:r.member_id})")
# After confirming family identity, do not open an unrelated unit's legacy global record.
f=once(f,"if(window.VATGlobalClinical2332?.openById)await window.VATGlobalClinical2332.openById(res.data);","window.quick?.('patients');")
f=once(f,"if(window.VATGlobalClinical2332?.openById)await window.VATGlobalClinical2332.openById(result.data);","window.quick?.('patients');")
family.write_text(f)
from patch_portal_retirement import patch as patch_portal, MODULES as PORTAL_MODULES
patch_portal(out)
from patch_hepb_review import patch as patch_hepb, MODULES as HEPB_MODULES
patch_hepb(out)
p=out/'index.html';s=p.read_text();
s=once(s,'<script id="vat-v193-module" src="js/modules/module-11-vat-v193-module.js?v=2.3.4.22"></script>','<!-- Cartilla legacy 1.9.3 sustituida por cartilla nativa vigente. -->')
s=once(s,'</body></html>',''.join('<script src="js/modules/'+m+'?v=2.3.4.40"></script>' for m in (*HISTORY_MODULES,*FORMAT_MODULES,*CENSUS_MODULES,NATIONAL))+'</body></html>')
s,n=re.subn(r'<script src="js/modules/module-106-family-registration\.js\?v=2\.3\.4\.(?:27|28|29|30|31|32|33|34|35|37)"></script>','',s)
assert n==10, 'Unexpected family script anchors'
s=once(s,'</body></html>','<script src="js/modules/'+FAMILY_MATCH+'?v=2.3.4.40"></script></body></html>')
for module in (*MODULES,*(m for m in HEPB_MODULES if m not in MODULES),*FORMAT_CHANGED,*CENSUS_CHANGED,*LEGACY_CHANGED,NAV_MODULE,*(m for m in PORTAL_MODULES if m!='module-28-vat-v1922-family-portal.js')):s=once(s,module+'?v=2.3.4.22',module+'?v=2.3.4.40')
s=once(s,'module-57-vat-v193151-curp-provisional.js?v=2.3.4.22','module-57-vat-v193151-curp-provisional.js?v=2.3.4.40');s=once(s,'module-100-vat-v2349-core-recovery.js?v=2.3.4.22','module-100-vat-v2349-core-recovery.js?v=2.3.4.40');s=once(s,'</body></html>','<script src="js/modules/module-107-vat-rapid-production.js?v=2.3.4.40"></script></body></html>');s=s.replace("window.VAT_BUILD_MANIFEST_VERSION='2.3.4.22'","window.VAT_BUILD_MANIFEST_VERSION='2.3.4.40'").replace("window.VAT_RELEASE_VERSION='2.3.4.22'","window.VAT_RELEASE_VERSION='2.3.4.40'").replace("window.VAT_APP_VERSION='2.3.4.22'","window.VAT_APP_VERSION='2.3.4.40'");s=once(s,"const VERSION='2.3.4.22';","const VERSION='2.3.4.40';");s=once(s,"const BUILD='2.3.4.22';","const BUILD='2.3.4.40';");s=once(s,"service-worker.js?v=2.3.4.22","service-worker.js?v=2.3.4.40");p.write_text(s)
# Both historic entry URLs must load the same release, including the PWA cache alias.
for alias in ('Vacunas_a_Tiempo.html','vacunas_a_tiempo.html'):(out/alias).write_text(s)
p=out/'service-worker.js';s=p.read_text();s=once(s,"const CACHE_NAME='vat-v2.3.4.37';","const CACHE_NAME='vat-v2.3.4.40';");s=once(s,'  "./index.html",','  "./index.html",\n  "./js/modules/module-57-vat-v193151-curp-provisional.js?v=2.3.4.40",\n  "./js/modules/module-107-vat-rapid-production.js?v=2.3.4.40",\n  "./js/modules/module-100-vat-v2349-core-recovery.js?v=2.3.4.40",');s=once(s,'  "./index.html",','  "./index.html",\n'+''.join('  "./js/modules/'+m+'?v=2.3.4.40",\n' for m in (*MODULES,*(m for m in HEPB_MODULES if m not in MODULES),*HISTORY_MODULES,*FORMAT_MODULES,*FORMAT_CHANGED,*CENSUS_MODULES,*CENSUS_CHANGED,NAV_MODULE,NATIONAL,FAMILY_MATCH,*LEGACY_CHANGED,*PORTAL_MODULES)));p.write_text(s)
p=out/'version.json';v=json.loads(p.read_text());v.update(version='2.3.4.40',build='2.3.4.40',notes='Captura rápida nativa, CURP provisional separada, colonias configurables por unidad y registro habitual de vacunación y controles técnicos de lotes y frascos, historial y evaluación documental por etapa.');p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
print('VAT release 2.3.4.40 ready')
