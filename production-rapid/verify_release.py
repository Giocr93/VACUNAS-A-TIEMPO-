"""Fail closed if staging/demo data or unrelated changes enter the deploy output."""
import hashlib, json, re, sys
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit
out=Path(sys.argv[1])
manifest=json.loads(Path(__file__).with_name('snapshot.json').read_text())
changed={'index.html','vacunas_a_tiempo.html','service-worker.js','version.json','js/modules/module-100-vat-v2349-core-recovery.js','js/modules/module-57-vat-v193151-curp-provisional.js','js/modules/module-85-vat-v232-flow-audit-fixes.js'}
from patch_portal_retirement import MODULES as PORTAL_MODULES
changed.update('js/modules/'+m for m in PORTAL_MODULES)
from patch_hepb_review import MODULES as HEPB_MODULES
changed.update("js/modules/"+m for m in HEPB_MODULES)
from patch_clinical_safety import MODULES
changed.update('js/modules/'+m for m in MODULES)
added={'Vacunas_a_Tiempo.html','js/modules/module-107-vat-rapid-production.js','js/modules/module-118-vat-national-access.js'}
from patch_history import MODULES as HISTORY_MODULES
added.update("js/modules/"+m for m in HISTORY_MODULES)
from patch_formats import MODULES as FORMAT_MODULES,CHANGED as FORMAT_CHANGED
added.update("js/modules/"+m for m in FORMAT_MODULES)
changed.update("js/modules/"+m for m in FORMAT_CHANGED)
from patch_census import MODULES as CENSUS_MODULES,CHANGED as CENSUS_CHANGED
added.update('js/modules/'+m for m in CENSUS_MODULES)
changed.update('js/modules/'+m for m in CENSUS_CHANGED)
changed.add('js/modules/module-106-family-registration.js')
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'review/national-access'))
from patch_legacy import CHANGED as LEGACY_CHANGED
changed.update('js/modules/'+m for m in LEGACY_CHANGED)
changed.add('js/modules/module-01.js')
for m in LEGACY_CHANGED:
    v=(out/'js/modules'/m).read_text()
    assert not any(old in v for old in ('vat_superadmin_global_patients','vat_get_global_patient_record','vat_update_global_patient_record','localStorage.setItem'))

actual={p.relative_to(out).as_posix() for p in out.rglob('*') if p.is_file()}
assert actual==set(manifest)|added, (actual-set(manifest)-added,set(manifest)-actual)
for p,h in manifest.items():
    if p not in changed:
        assert hashlib.sha256((out/p).read_bytes()).hexdigest()==h, 'Unexpected change: '+p
html=(out/'index.html').read_text()
for alias in ('Vacunas_a_Tiempo.html','vacunas_a_tiempo.html'):
    assert (out/alias).read_text()==html
assert html.count('module-57-vat-v193151-curp-provisional.js?v=2.3.4.40')==1
assert "classList.contains('vat-rapid-new'))return ''" in (out/'js/modules/module-57-vat-v193151-curp-provisional.js').read_text()
assert html.count('module-107-vat-rapid-production.js?v=2.3.4.40')==1
for m in (*HISTORY_MODULES,*FORMAT_MODULES,*FORMAT_CHANGED,*CENSUS_MODULES,*CENSUS_CHANGED,*LEGACY_CHANGED,"module-118-vat-national-access.js","module-106-family-registration.js"):
    assert html.count(m+"?v=2.3.4.40")==1
    assert m+"?v=2.3.4.40" in (out/"service-worker.js").read_text()
assert html.count('module-85-vat-v232-flow-audit-fixes.js?v=2.3.4.40')==1
assert 'module-85-vat-v232-flow-audit-fixes.js?v=2.3.4.40' in (out/'service-worker.js').read_text()
assert "service-worker.js?v=2.3.4.40" in html
assert 'vat_superadmin_global_patients' not in (out/'js/modules/module-106-family-registration.js').read_text()
assert 'vat_national_family_match' in (out/'js/modules/module-106-family-registration.js').read_text()
assert "vatDemoEnter" not in html and "beta-demo-data.js" not in html
assert "const CACHE_NAME='vat-v2.3.4.40'" in (out/'service-worker.js').read_text()
assert "const VERSION='2.3.4.40'" in (out/'js/modules/module-100-vat-v2349-core-recovery.js').read_text()
assert json.loads((out/'version.json').read_text())['version']=='2.3.4.40'
print('PASS: pinned assets, unchanged auth/cloud/sync; allowlisted clinical modules, consistent version and entry URLs, no demo files.')
