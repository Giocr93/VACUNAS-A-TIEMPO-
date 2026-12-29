from pathlib import Path
import base64,hashlib
ROOT=Path(__file__).parent
MODULE='module-119-vat-winter-capture.js'
TEMPLATE='assets/templates/paloteo_invernal_2026_2027.xlsx'
def once(s,a,b):
 if s.count(a)!=1:raise ValueError('Paloteo anchor '+a[:120])
 return s.replace(a,b,1)
def patch(out):
 mods=out/'js/modules'
 raw=base64.b64decode(''.join(p.read_text().strip() for p in sorted((ROOT/'paloteo-template').glob('*.b64'))),validate=True)
 assert hashlib.sha256(raw).hexdigest()==(ROOT/'paloteo-template.sha256').read_text().strip()
 (out/TEMPLATE).write_bytes(raw)
 (mods/MODULE).write_text((ROOT/'winter-capture.js').read_text())
 p=mods/'module-72-vat-v1931651-clinical-safety-gate.js';s=p.read_text()
 s=once(s,'return{row,lot,result:gate({patient:p,row,lot,batch:rows})}','const winter=window.VATWinterCapture?.read(row,lot,p),result=gate({patient:p,row,lot,batch:rows});if(winter)result.errors.push(...winter.errors.map(message=>({message})));else if(row.mode==="current"&&/COVID|INFLU|SPIKEVAX|COMIRNATY/i.test(row.vaccine))result.errors.push({message:"No se pudo preparar la captura de temporada. Recarga la aplicación."});return{row,lot,result,winter}')
 s=once(s,"volume:hb?.volumeMl?`${hb.volumeMl} mL`:(x.volume||''),volumeMl:hb?.volumeMl||null","volume:plan.winter?.f==='COVID'?`${plan.winter.volume} mL`:hb?.volumeMl?`${hb.volumeMl} mL`:(x.volume||''),volumeMl:plan.winter?.f==='COVID'?plan.winter.volume:hb?.volumeMl||null")
 s=once(s,'screening:{reviewed:true,alerts:[]}}','screening:{reviewed:true,alerts:[],...window.VATWinterCapture?.screening(plan.winter)}}')
 p.write_text(s)
 p=mods/'module-112-vat-rda-xlsx.js';s=p.read_text()
 s=once(s,"return 'A';return ''}","return 'A';return ['1','2','A'].includes(v.screening?.winterDose)?v.screening.winterDose:''}")
 s=once(s,"if(match&&(!['AC','AD','AE'].includes(match[0])||M.family(v.vaccine)==='COVID'))cols.add(match[0]);else unknown.push(val)","if(match&&(!['AC','AD','AE'].includes(match[0])||M.family(v.vaccine)==='COVID'))cols.add(match[0]);else if(n==='OTRO GRUPO')cols.add('AF');else unknown.push(val)")
 s=once(s,'root.VATRDAxlsx={generate,generateCold,generateWinter,winterPlan};',(ROOT/'paloteo.js').read_text()+'\nroot.VATRDAxlsx={generate,generateCold,generateWinter,winterPlan,paloteoPlan,generatePaloteo,renderPaloteo,setPalScope,downloadPaloteo};')
 s=s.replace("['h','g','winter'].includes(root.VAT_CURRENT_FORMAT)","['h','g','winter','paloteo'].includes(root.VAT_CURRENT_FORMAT)")
 p.write_text(s)
 p=mods/'module-61-vat-v193155-official-formats-final.js';s=p.read_text()
 s=once(s,"key==='winter'?renderWinter():renderG()","key==='winter'?renderWinter():key==='paloteo'?window.VATRDAxlsx.renderPaloteo(dateSel()):renderG()")
 s=once(s,'<button data-key="winter"','<button data-key="paloteo" class="btn secondary" onclick="vatRenderOfficialFormat(\'paloteo\')">Paloteo invernal</button><button data-key="winter"')
 p.write_text(s)
