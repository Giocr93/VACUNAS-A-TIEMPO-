"""Winter campaign report and unlimited RDA page regression, preserving the production snapshot."""
from pathlib import Path
import base64, hashlib
TEMPLATE='assets/templates/rda_invernal_2026_2027.xlsx'
ROOT=Path(__file__).parent

def once(s,a,b):
 if s.count(a)!=1:raise ValueError('Winter report anchor: '+a[:120])
 return s.replace(a,b,1)
def patch(out):
 out=Path(out);mods=out/'js/modules'
 raw=base64.b64decode(''.join(p.read_text().strip() for p in sorted((ROOT/'winter-template').glob('*.b64'))),validate=True)
 if hashlib.sha256(raw).hexdigest()!='d4d50ada3813ebc34052acc4c602cc1d7a7accc7812a1f7ead248c9b0b498943':raise ValueError('Winter template integrity failure')
 (out/TEMPLATE).write_bytes(raw)
 # Route both campaign antigens to a separate nominal report. Keep aggregate 06-P untouched.
 p=mods/'module-111-vat-rda-model.js';s=p.read_text()
 s=once(s,'if(F==="FLU")return {group:g,notInTemplate:true,reason:"Influenza no tiene columna en estos anexos; 06-P y conciliación."};','if(["FLU","COVID"].includes(F))return {group:g,notInTemplate:true,reason:"RDA temporada invernal (formato separado)"};')
 s=once(s,'let bucket=groups[g];if(!bucket.has(String(p.id)))bucket.set(String(p.id),{p,a,apps:[]});','let bucket=groups[g];if(!cm.notInTemplate&&!bucket.has(String(p.id)))bucket.set(String(p.id),{p,a,apps:[]});')
 p.write_text(s)
 p=mods/'module-112-vat-rda-xlsx.js';s=p.read_text();s=once(s,'root.VATRDAxlsx={generate,generateCold};',(ROOT/'winter-formats.js').read_text()+'\nroot.VATRDAxlsx={generate,generateCold,generateWinter,winterPlan};')
 s=s.replace('BETA · CONCILIACIÓN','CONCILIACIÓN').replace('/^1[ABC] /i','/^(?:1[ABC] |Invernal )/i')
 # The button is only present within the protected official formats view; all rows use authenticated ownership filter.
 s=once(s,'setInterval(()=>{inject();injectCold();const b=document.getElementById(\'vatRdaXlsx\');if(b)b.style.display=[\'h\',\'g\'].includes(root.VAT_CURRENT_FORMAT)?\'none\':\'\'},500);', '''function injectWinter(){const actions=document.querySelector('.vat55-actions'),key=root.VAT_CURRENT_FORMAT,old=document.getElementById('vatWinterXlsx');if(old){old.style.display=key==='winter'?'':'none';return}if(!actions||key!=='winter'||!root.VATOfficialFinal?.reportAllowed?.())return;const b=document.createElement('button');b.id='vatWinterXlsx';b.type='button';b.className='btn primary';b.textContent='Descargar RDA invernal Excel';b.onclick=async()=>{if(b.disabled)return;b.disabled=true;try{if(!root.VATOfficialFinal.reportAllowed())throw Error('Unidad o sesión no autorizada');const day=document.getElementById('vatFormatDate')?.value||root.isoToday?.();if(root.VATOfficialFinal.ambiguousRows(day,true).some(winterFamily))throw Error('Existen aplicaciones invernales sin unidad o vacunador confirmado. Revisa atribución.');const model=winterPlan(root.VATOfficialFinal.appRows(day,true),root.data.patients||[],day),u=root.VATIdentity.current(),cfg=(root.data.coldChainConfigs||[]).find(c=>String(c.unitId)===root.VATOfficialFinal.unitId())||{},i=cfg.identity||cfg.unitIdentity||{},user={name:u.name||u.fullName||'',unitName:u.unitName||i.unitName||cfg.unitName||'',institutionName:u.institutionName||i.institutionName||'',stateName:u.stateName||i.stateName||'',jurisdictionName:u.jurisdictionName||i.jurisdictionName||'',municipalityName:u.municipalityName||i.municipalityName||'',localityName:u.localityName||i.localityName||''};if(!model.detail.length){alert('No hay aplicaciones actuales de influenza o COVID para esta fecha y vacunador.');return}const response=await fetch('assets/templates/rda_invernal_2026_2027.xlsx');if(!response.ok)throw Error('Plantilla no disponible');const result=await generateWinter(await response.arrayBuffer(),model,user),issues=model.detail.filter(e=>e.issues.length).length;if(issues)alert('Hay '+issues+' aplicaciones con observaciones. Revisa la hoja Conciliación antes de entregar.');download(result.bytes,'RDA_Invernal_'+day+(issues?'_REVISION':'')+'.xlsx');}catch(e){alert('No fue posible generar el RDA invernal: '+e.message)}finally{b.disabled=false}};actions.append(b)}
setInterval(()=>{inject();injectCold();injectWinter();const b=document.getElementById('vatRdaXlsx');if(b)b.style.display=['h','g','winter'].includes(root.VAT_CURRENT_FORMAT)?'none':''},500);''')
 p.write_text(s)
 p=mods/'module-61-vat-v193155-official-formats-final.js';s=p.read_text();s=once(s,"const rows=appRows(dateSel(),true).map(v=>({p:pFor(v),v})).filter", "const rows=appRows(dateSel(),true).filter(v=>!['FLU','COVID'].includes(window.VATRDAmodel.family(v.vaccine))).map(v=>({p:pFor(v),v})).filter")
 s=once(s,"function render(key){key=",'''function renderWinter(){if(!window.VATRDAxlsx?.winterPlan)return '<div class="notice">Preparando formato invernal.</div>';const model=window.VATRDAxlsx.winterPlan(appRows(dateSel(),true),window.data?.patients||[],dateSel()),issues=model.detail.filter(e=>e.issues.length).length;return '<div class="card"><h3>Censo nominal de temporada invernal 2026-2027</h3><p>'+model.detail.length+' aplicaciones de influenza y COVID-19 · '+model.items.length+' registros nominales · '+(model.detail.length?model.pages:0)+' páginas.</p><p>'+issues+' aplicaciones con observaciones. El Excel se genera en páginas de 10 registros y conserva la hoja de conciliación. Imprime solo las hojas Invernal.</p></div>'}
 function render(key){key=''')
 s=once(s,"key==='h'?renderH():renderG()","key==='h'?renderH():key==='winter'?renderWinter():renderG()")
 s=once(s,'<button data-key="h" class="btn secondary" onclick="vatRenderOfficialFormat(\'h\')">Anexo H</button>','<button data-key="winter" class="btn secondary" onclick="vatRenderOfficialFormat(\'winter\')">RDA invernal · Influenza y COVID</button><button data-key="h" class="btn secondary" onclick="vatRenderOfficialFormat(\'h\')">Anexo H</button>')
 s=s.replace('Anexos H y G: impresión/PDF; Excel fuente sin llenar.','Descarga los Excel llenos. RDA invernal separado; los anexos por edad se paginan automáticamente.')
 p.write_text(s)
