import pathlib,sys,json,shutil
root=pathlib.Path(__file__).resolve().parent
out=pathlib.Path(sys.argv[1])
def once(s,a,b):
 if s.count(a)!=1:raise ValueError('Anchor mismatch '+a[:100])
 return s.replace(a,b,1)
p=out/'js/modules/module-100-vat-v2349-core-recovery.js'
s=p.read_text()
s=once(s,"const VERSION='2.3.4.18';","const VERSION='2.3.4.58';")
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
from patch_cartillas_formats import patch as patch_cartillas_formats,CHANGED as CARTILLA_CHANGED
patch_cartillas_formats(out)
from patch_winter_formats import patch as patch_winter_formats,TEMPLATE as WINTER_TEMPLATE
patch_winter_formats(out)
from patch_census import patch as patch_census,MODULES as CENSUS_MODULES,CHANGED as CENSUS_CHANGED
patch_census(out)
from patch_portal_retirement import patch as patch_portal, MODULES as PORTAL_MODULES
patch_portal(out)
from patch_hepb_review import patch as patch_hepb, MODULES as HEPB_MODULES
patch_hepb(out)
from patch_paloteo import patch as patch_paloteo,MODULE as PALOTEO_MODULE,TEMPLATE as PALOTEO_TEMPLATE
patch_paloteo(out)
from patch_qa_corrections import patch as patch_qa,CHANGED as QA_CHANGED
patch_qa(out)
from patch_rda_layout import patch as patch_rda_layout
patch_rda_layout(out)
from patch_06p_tally import patch as patch_06p_tally
patch_06p_tally(out)
from patch_resguardo import patch as patch_resguardo,TEMPLATE as RESGUARDO_TEMPLATE
patch_resguardo(out)
from patch_stock_winter import patch as patch_stock_winter
patch_stock_winter(out)
from patch_daily_navigation import patch as patch_daily,CHANGED as DAILY_CHANGED,NEW as DAILY_NEW
patch_daily(out)
from patch_printing import patch as patch_print,NEW as PRINT_NEW,UI as PRINT_UI
patch_print(out)
from patch_daily_history import patch as patch_daily_history,CHANGED as DATE_CHANGED
patch_daily_history(out)
from patch_monthly_statistics import patch as patch_monthly_statistics,CHANGED as MONTH_CHANGED
patch_monthly_statistics(out)
NATIONAL="module-118-vat-national-access.js"
shutil.copyfile(root/"national/client.js",out/"js/modules"/NATIONAL)
p=out/'index.html';s=p.read_text();
s=once(s,'<script id="vat-v193-module" src="js/modules/module-11-vat-v193-module.js?v=2.3.4.22"></script>','<!-- Cartilla legacy 1.9.3 sustituida por cartilla nativa vigente. -->')
s=once(s,'</body></html>',''.join('<script src="js/modules/'+m+'?v=2.3.4.58"></script>' for m in (*HISTORY_MODULES,*FORMAT_MODULES,*CENSUS_MODULES,NATIONAL,PALOTEO_MODULE,DAILY_NEW,PRINT_NEW,PRINT_UI))+'</body></html>')
for module in dict.fromkeys((*MONTH_CHANGED,*DATE_CHANGED,*DAILY_CHANGED,*QA_CHANGED,*MODULES,*(m for m in HEPB_MODULES if m not in MODULES),*FORMAT_CHANGED,*CARTILLA_CHANGED,*CENSUS_CHANGED,NAV_MODULE,*(m for m in PORTAL_MODULES if m!='module-28-vat-v1922-family-portal.js'))):s=once(s,module+'?v=2.3.4.22',module+'?v=2.3.4.58')
s=once(s,'module-57-vat-v193151-curp-provisional.js?v=2.3.4.22','module-57-vat-v193151-curp-provisional.js?v=2.3.4.58');s=once(s,'module-100-vat-v2349-core-recovery.js?v=2.3.4.22','module-100-vat-v2349-core-recovery.js?v=2.3.4.58');s=once(s,'</body></html>','<script src="js/modules/module-107-vat-rapid-production.js?v=2.3.4.58"></script></body></html>');s=s.replace("window.VAT_BUILD_MANIFEST_VERSION='2.3.4.22'","window.VAT_BUILD_MANIFEST_VERSION='2.3.4.58'").replace("window.VAT_RELEASE_VERSION='2.3.4.22'","window.VAT_RELEASE_VERSION='2.3.4.58'").replace("window.VAT_APP_VERSION='2.3.4.22'","window.VAT_APP_VERSION='2.3.4.58'");s=once(s,"const VERSION='2.3.4.22';","const VERSION='2.3.4.58';");s=once(s,"const BUILD='2.3.4.22';","const BUILD='2.3.4.58';");s=once(s,"service-worker.js?v=2.3.4.22","service-worker.js?v=2.3.4.58");p.write_text(s)
# Both historic entry URLs must load the same release, including the PWA cache alias.
for alias in ('Vacunas_a_Tiempo.html','vacunas_a_tiempo.html'):(out/alias).write_text(s)
p=out/'service-worker.js';s=p.read_text();s=once(s,"const CACHE_NAME='vat-v2.3.4.37';","const CACHE_NAME='vat-v2.3.4.58';");s=once(s,'  "./index.html",','  "./index.html",\n  "./js/modules/module-57-vat-v193151-curp-provisional.js?v=2.3.4.58",\n  "./js/modules/module-107-vat-rapid-production.js?v=2.3.4.58",\n  "./js/modules/module-100-vat-v2349-core-recovery.js?v=2.3.4.58",');s=once(s,'  "./index.html",','  "./index.html",\n'+''.join('  "./js/modules/'+m+'?v=2.3.4.58",\n' for m in dict.fromkeys((*MONTH_CHANGED,*DATE_CHANGED,*DAILY_CHANGED,*QA_CHANGED,*MODULES,*(m for m in HEPB_MODULES if m not in MODULES),*HISTORY_MODULES,*FORMAT_MODULES,*FORMAT_CHANGED,*CARTILLA_CHANGED,*CENSUS_MODULES,*CENSUS_CHANGED,NAV_MODULE,*PORTAL_MODULES,NATIONAL,PALOTEO_MODULE,DAILY_NEW,PRINT_NEW,PRINT_UI))));s=once(s,'  "./index.html",','  "./index.html",\n  "./'+WINTER_TEMPLATE+'",');s=once(s,'  "./index.html",','  "./index.html",\n  "./'+PALOTEO_TEMPLATE+'",');p.write_text(s)
p=out/"service-worker.js";s=p.read_text();s=once(s,'  "./index.html",','  "./index.html",\n  "./'+RESGUARDO_TEMPLATE+'",');p.write_text(s)
p=out/'version.json';v=json.loads(p.read_text());v.update(version='2.3.4.58',build='2.3.4.58',notes='Interruptores deslizables en control de módulos y claves de residencia RDA por carácter con predeterminado acotado. Corrección de colores de sistema en vista previa RDA y revisión censal por colonia. Anexo G con intervalos semanales de lunes a domingo, encabezados centrados y valores azules; visor de impresión con desplazamiento de documento y salida superior e inferior. Vista previa automática de los formatos oficiales y visor de impresión con salida. Estadística mensual separa aplicaciones efectivas, antecedentes por fecha de captura y pendientes. Consulta diaria histórica sin límite de siete días; fecha sincronizada con formatos y diagnóstico de atribución. Vista previa local de plantillas oficiales e impresión directa (RDA, SINBA, paloteo). Navegación QR directa, búsqueda alfabética de vacunación, vacunados hoy con formatos y control de disponibilidad de módulos. Inventario activo e historial de lotes, vale de resguardo con corte vigente, captura invernal sin duplicar dosis. Vale de resguardo desde stock actual, grupos de riesgo guardados con auditoría, logo original SALUD/CENSIA sin recorte dependiente de Excel. 06-P con palotes vectoriales, conciliación por aplicación y captura COVID clara. RDA agrupado, encabezados originales y estilos 06-P restaurados, paquete ZIP. QA: captura rápida reorganizada, catálogo local, inventario con marca y entradas calculadas, frasco en captura, clasificación invernal simplificada y RDA por formato. Paloteo invernal por unidad y vacunador, grupos de riesgo y marca/volumen registrado. RDA invernal independiente, paginación automática sin límite fijo de páginas y conciliación. Cartillas de hombre y adulto mayor equilibradas y exportación Excel de anexos H/G con lecturas numéricas y conciliación RDA. Captura rápida nativa, CURP provisional separada, colonias configurables por unidad y registro habitual de vacunación y controles técnicos de lotes y frascos, historial y evaluación documental por etapa. Consulta nacional de solo lectura con consentimiento institucional en papel, atención temporal y revocación. Centro de gestión familiar: invitaciones por enlace, QR y WhatsApp, citas, consulta y administración de vínculos autorizados. La captura interunidad no está habilitada. Hepatitis B: controles conservadores de presentación y revisión profesional; casos especiales permanecen bloqueados.');p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
print('VAT release 2.3.4.58 ready')


