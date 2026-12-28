from pathlib import Path
import re
MODULES=('module-01.js','module-28-vat-v1922-family-portal.js','module-28-vat-v19291-family-portal.js','module-55-vat-v193149-stability-ux.js')
def patch(out):
    p=Path(out)/'js/modules'
    retired=Path(__file__).with_name('portal-retired.js').read_text()
    for m in MODULES[1:3]:(p/m).write_text(retired)
    core=p/MODULES[0];s=core.read_text()
    a=s.index('function patientQRPayload(p){');b=s.index('  const parts=value.split',a)
    s=s[:a]+"""function patientQRPayload(p){return window.VATFamilyPortal?.getUnifiedQrPayload?.(p.id)||''}
function parsePatientQR(raw){
 const value=String(raw||'').trim(),c=window.VATUnitContext,u=window.VATIdentity?.current?.(),unit=String(c?.currentUnit?.()||'');
 if(!unit||!u?.id||!c?.ready?.()||String(c.identityUnit?.(u)||'')!==unit)throw Error('Inicia sesión de la unidad para consultar el QR.');
 if(value.startsWith('VAT3|')){
  const parts=value.split('|'),base=parts.slice(0,3).join('|');
  if(parts.length!==4||qrChecksum(base)!==parts[3]||decodeURIComponent(parts[1])!==unit)throw Error('QR de otra unidad o no válido. Usa búsqueda nacional con autorización.');
  const rows=data.patients.filter(p=>String(p.id)===decodeURIComponent(parts[2])&&!p._globalReference&&!p._globalHistoryReference);
  if(rows.length!==1)throw Error('Paciente no disponible en esta unidad.');
  return rows[0];
 }
 if(/^https?:/i.test(value)||value.includes('#familia=')||value.includes('token='))throw Error('El QR del portal anterior fue retirado. Solicita vinculación en VAT Familias.');
"""+s[b:]
    s=s.replace('if(!p)return;const payload=patientQRPayload(p);','if(!p)return;const payload=patientQRPayload(p);if(!payload){alert("QR clínico no disponible sin sesión de unidad.");return;}')
    s=s.replace('📱 Portal familiar','📱 VAT Familias')
    s=s.replace('Un solo QR para dos vistas: con sesión institucional abre el expediente; sin sesión abre únicamente el Portal Familiar.','QR interno: requiere sesión institucional y pertenece a esta unidad.')
    s=s.replace('Madre, padre o tutor:</b> al escanearlo con el teléfono abre solamente el Portal Familiar.','Madre, padre o tutor:</b> usa VAT Familias para solicitar la vinculación de la cartilla.')
    s=s.replace('Este QR permanece estable. Si se pierde o se comparte por error, revoca o regenera el acceso desde Portal Familiar / QR.','Este QR identifica un expediente de la unidad; no concede acceso sin sesión.')
    s=s.replace('Copiar enlace</button>','Copiar código</button>').replace('Enlace seguro</h3>','Código QR interno</h3>')
    s=s.replace('Editar paciente o el Portal Familiar.','Editar paciente.')
    s=s.replace("const p=data.patients.find(x=>String(x.id)===parts[1]&&String(x.curp||'')===parts[2]&&String(x.birth||'')===parts[3]);","const p=data.patients.find(x=>!x._globalReference&&!x._globalHistoryReference&&String(x.id)===parts[1]&&String(x.curp||'')===parts[2]&&String(x.birth||'')===parts[3]);")
    core.write_text(s)
    index=Path(out)/'index.html';s=index.read_text().replace('Portal familiar por edad + acceso estable','Acceso familiar mediante VAT Familias');index.write_text(s)
    ux=p/MODULES[3];s=ux.read_text()
    s,n=re.subn(r'^function portalShareText\(p,url\).*\nif\(window\.VATFamilyPortal\)\{window\.VATFamilyPortal\.shareWhatsApp=.*\n','',s,flags=re.M)
    if n!=1:raise ValueError('Missing portal share legacy')
    ux.write_text(s)
