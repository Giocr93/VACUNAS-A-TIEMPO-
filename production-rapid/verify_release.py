"""Fail closed if staging/demo data or unrelated changes enter the deploy output."""
import hashlib, json, re, sys
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit
out=Path(sys.argv[1])
manifest=json.loads(Path(__file__).with_name('snapshot.json').read_text())
changed={'index.html','vacunas_a_tiempo.html','service-worker.js','version.json','js/modules/module-100-vat-v2349-core-recovery.js','js/modules/module-57-vat-v193151-curp-provisional.js','js/modules/module-85-vat-v232-flow-audit-fixes.js'}
from patch_monthly_statistics import CHANGED as MONTH_CHANGED
changed.update("js/modules/"+m for m in MONTH_CHANGED)
from patch_daily_history import CHANGED as DATE_CHANGED
changed.update("js/modules/"+m for m in DATE_CHANGED)
from patch_daily_navigation import CHANGED as DAILY_CHANGED,NEW as DAILY_NEW
changed.update("js/modules/"+m for m in DAILY_CHANGED)
from patch_portal_retirement import MODULES as PORTAL_MODULES
changed.update('js/modules/'+m for m in PORTAL_MODULES)
from patch_hepb_review import MODULES as HEPB_MODULES
changed.update("js/modules/"+m for m in HEPB_MODULES)
from patch_qa_corrections import CHANGED as QA_CHANGED
changed.update("js/modules/"+m for m in QA_CHANGED)
from patch_rda_layout import TEMPLATE as RDA_TEMPLATE
changed.add(RDA_TEMPLATE)
from patch_clinical_safety import MODULES
changed.update('js/modules/'+m for m in MODULES)
from patch_printing import NEW as PRINT_NEW,UI as PRINT_UI
added={'js/modules/'+PRINT_NEW,'js/modules/'+PRINT_UI,'js/modules/'+DAILY_NEW,'Vacunas_a_Tiempo.html','js/modules/module-107-vat-rapid-production.js','js/modules/module-118-vat-national-access.js'}
from patch_history import MODULES as HISTORY_MODULES
added.update("js/modules/"+m for m in HISTORY_MODULES)
from patch_formats import MODULES as FORMAT_MODULES,CHANGED as FORMAT_CHANGED
added.update("js/modules/"+m for m in FORMAT_MODULES)
changed.update("js/modules/"+m for m in FORMAT_CHANGED)
from patch_cartillas_formats import CHANGED as CARTILLA_CHANGED
changed.update('js/modules/'+m for m in CARTILLA_CHANGED)
from patch_census import MODULES as CENSUS_MODULES,CHANGED as CENSUS_CHANGED
added.update('js/modules/'+m for m in CENSUS_MODULES)
changed.update('js/modules/'+m for m in CENSUS_CHANGED)
from patch_winter_formats import TEMPLATE
added.add(TEMPLATE)
from patch_paloteo import MODULE as PALOTEO_MODULE,TEMPLATE as PALOTEO_TEMPLATE
added.update({PALOTEO_TEMPLATE,"js/modules/"+PALOTEO_MODULE})
# Public asset has no source records, macros, shared strings or external relations.
import zipfile,xml.etree.ElementTree as ET
with zipfile.ZipFile(out/TEMPLATE) as z:
    assert set(z.namelist())=={'[Content_Types].xml','_rels/.rels','xl/workbook.xml','xl/_rels/workbook.xml.rels','xl/worksheets/sheet1.xml','xl/worksheets/_rels/sheet1.xml.rels','xl/drawings/drawing1.xml','xl/drawings/_rels/drawing1.xml.rels','xl/media/logo.png','xl/styles.xml','xl/theme/theme1.xml'}
    ns={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
    doc=ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
    assert all(not list(c) for r in doc.findall('s:sheetData/s:row',ns) if 16<=int(r.attrib['r'])<=35 for c in r.findall('s:c',ns))
    assert len(ET.fromstring(z.read('xl/workbook.xml')).findall('s:sheets/s:sheet',ns))==1
with zipfile.ZipFile(out/PALOTEO_TEMPLATE) as z:
    assert set(z.namelist())=={'[Content_Types].xml','_rels/.rels','xl/workbook.xml','xl/_rels/workbook.xml.rels','xl/worksheets/sheet1.xml','xl/worksheets/_rels/sheet1.xml.rels','xl/drawings/drawing1.xml','xl/drawings/_rels/drawing1.xml.rels','xl/media/logo.png','xl/styles.xml','xl/theme/theme1.xml'}
    sheet=ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
    for r in sheet.findall('s:sheetData/s:row',ns):
        rn=int(r.attrib['r'])
        for c in r.findall('s:c',ns):
            col=re.sub(r'\d','',c.attrib['r'])
            if (14<=rn<=60 or 63<=rn<=75) and col in ('H','I','J'): assert not list(c)
            if rn in (9,10,11) and c.attrib['r'] not in ('A9','H9','A10','E10','H10','A11','E11','H11'): assert not list(c)
    assert PALOTEO_TEMPLATE in (out/'service-worker.js').read_text()
from patch_resguardo import TEMPLATE as RESGUARDO_TEMPLATE
added.add(RESGUARDO_TEMPLATE)
actual={p.relative_to(out).as_posix() for p in out.rglob('*') if p.is_file()}
assert actual==set(manifest)|added, (actual-set(manifest)-added,set(manifest)-actual)
for p,h in manifest.items():
    if p not in changed:
        assert hashlib.sha256((out/p).read_bytes()).hexdigest()==h, 'Unexpected change: '+p
html=(out/'index.html').read_text()
for alias in ('Vacunas_a_Tiempo.html','vacunas_a_tiempo.html'):
    assert (out/alias).read_text()==html
assert html.count('module-57-vat-v193151-curp-provisional.js?v=2.3.4.58')==1
assert "classList.contains('vat-rapid-new'))return ''" in (out/'js/modules/module-57-vat-v193151-curp-provisional.js').read_text()
assert html.count('module-107-vat-rapid-production.js?v=2.3.4.58')==1
for m in (*HISTORY_MODULES,*FORMAT_MODULES,*FORMAT_CHANGED,*CARTILLA_CHANGED,*CENSUS_MODULES,*CENSUS_CHANGED,"module-118-vat-national-access.js",PALOTEO_MODULE,DAILY_NEW,PRINT_NEW,PRINT_UI,*DAILY_CHANGED,*DATE_CHANGED,*MONTH_CHANGED):
    assert html.count(m+"?v=2.3.4.58")==1
    assert m+"?v=2.3.4.58" in (out/"service-worker.js").read_text()
assert html.count('module-85-vat-v232-flow-audit-fixes.js?v=2.3.4.58')==1
assert 'module-85-vat-v232-flow-audit-fixes.js?v=2.3.4.58' in (out/'service-worker.js').read_text()
assert "service-worker.js?v=2.3.4.58" in html
assert "vatDemoEnter" not in html and "beta-demo-data.js" not in html
assert "const CACHE_NAME='vat-v2.3.4.58'" in (out/'service-worker.js').read_text()
assert "const VERSION='2.3.4.58'" in (out/'js/modules/module-100-vat-v2349-core-recovery.js').read_text()
assert json.loads((out/'version.json').read_text())['version']=='2.3.4.58'
print('PASS: pinned assets, unchanged auth/cloud/sync; allowlisted clinical modules, consistent version and entry URLs, no demo files.')


