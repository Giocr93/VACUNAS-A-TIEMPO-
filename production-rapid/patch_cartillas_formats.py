"""Small, isolated patch: booklet layout and native cold-chain workbook export."""
from pathlib import Path
CARTILLA='module-42-vat-v19305e-life-cartillas.js'
REPORT='module-61-vat-v193155-official-formats-final.js'
XLSX='module-112-vat-rda-xlsx.js'
CHANGED=(CARTILLA,)
def once(s,a,b):
 if s.count(a)!=1:raise ValueError('Cartilla/format anchor '+a[:120])
 return s.replace(a,b,1)
def patch(out):
 out=Path(out)/'js/modules'
 p=out/CARTILLA;s=p.read_text()
 # Balance by complete vaccine blocks and dose rows, never change the vaccine definitions.
 s=once(s,'function renderAdult(p,key){const c=B[key];', '''function renderAdult(p,key){const original=B[key];let c=original;if(key==='man'){c={...original,left:original.left.slice(0,3),right:[original.left[3],...original.right]}}else if(key==='older'){c={...original,left:[original.left[0],original.left[1],original.right[1]],right:[original.right[0],original.left[2],original.right[2]]}}''')
 s=once(s,'`;document.head.appendChild(css);','''
.lc-cartilla[data-life-stage="man"] .lc-page,.lc-cartilla[data-life-stage="older"] .lc-page{display:flex;flex-direction:column}
.lc-cartilla[data-life-stage="man"] .lc-page>small,.lc-cartilla[data-life-stage="older"] .lc-page>small{margin-top:auto;padding-top:8px}
@media(min-width:1001px){.lc-cartilla[data-life-stage="man"] .lc-scroll,.lc-cartilla[data-life-stage="older"] .lc-scroll{flex:1;display:flex;align-items:stretch}.lc-cartilla[data-life-stage="man"] .lc-table,.lc-cartilla[data-life-stage="older"] .lc-table{min-width:0;overflow-wrap:anywhere}.lc-cartilla[data-life-stage="man"] .lc-table td,.lc-cartilla[data-life-stage="older"] .lc-table td{overflow-wrap:anywhere}}
`;document.head.appendChild(css);''')
 p.write_text(s)
 p=out/REPORT;s=p.read_text()
 # Require actual equipment attribution. Do not assign unattributed readings to the selected fridge.
 s=s.replace("String(r.equipmentId||refrigerators()[0]?.id)","String(r.equipmentId||'')")
 s=once(s,"if(temperature(r)==null)continue;const slotIndex=[0,240,480,720,960,1200].map((x,i)=>[Math.abs(mins-x),i]).sort((a,b)=>a[0]-b[0])[0][1],stamp=", "if(temperature(r)==null||r.maintenanceRecovery)continue;const slotIndex=[0,240,480,720,960,1200].indexOf(mins);if(slotIndex<0)continue;const stamp=")
 # Calendar weeks start Monday; clip first and last week to the selected month.
 s=once(s,"function gEval(fid,ym){", """function gWeekRanges(dates,offset){const weeks=Array(6).fill(null);dates.forEach((d,i)=>{const w=Math.floor((offset+i)/7),day=Number(d.slice(8));if(!weeks[w])weeks[w]={from:day,to:day};else weeks[w].to=day});return weeks}
function gHeaderLine(y,fields){
 const total=fields.map(([label,value])=>label+' '+value).join('   '),size=Math.min(22,Math.floor(2170/Math.max(1,total.length*.58)));
 return '<text x="1214" y="'+y+'" font-family="Arial, sans-serif" font-size="'+size+'" text-anchor="middle" xml:space="preserve">'+fields.map(([label,val])=>'<tspan fill="#111">'+esc(label)+' </tspan><tspan fill="#0057b8" font-weight="700">'+esc(val)+'</tspan>').join('<tspan fill="#111">   </tspan>')+'</text>'
}
function gEval(fid,ym){""")
 a="""svg+='<rect x="86" y="276" width="2255" height="94" fill="#fff"/>'+blackText(90,306,'ENTIDAD: '+field('stateName')+'   JURISDICCIÓN: '+field('jurisdictionName')+'   LOCALIDAD: '+field('localityName'),19,'start')+blackText(90,340,'UNIDAD: '+field('unitName')+'   REFRIGERADOR: '+(fr?.name||'')+'   MES: '+monthNameEs(mm)+'   AÑO: '+yy,19,'start');"""
 b="""svg+='<rect x="86" y="276" width="2255" height="94" fill="#fff"/>'+gHeaderLine(306,[['ENTIDAD:',field('stateName')],['JURISDICCIÓN:',field('jurisdictionName')],['LOCALIDAD:',field('localityName')]])+gHeaderLine(340,[['UNIDAD:',field('unitName')],['REFRIGERADOR:',fr?.name||''],['MES:',monthNameEs(mm)],['AÑO:',String(yy)]]);
 const ranges=gWeekRanges(dates,offset),lines=[[667,696],[1029,1057],[1405,1434],[1782,1810],[2158,2187],[2535,2563]];
 ranges.forEach((r,w)=>{if(!r)return;svg+=blueText(157,lines[w][0]-4,r.from,23,'middle','font-weight="700" data-week="'+(w+1)+'" data-limit="from"')+blueText(157,lines[w][1]-4,r.to,23,'middle','font-weight="700" data-week="'+(w+1)+'" data-limit="to"')});"""
 s=once(s,a,b)
 # Add shared workbook selection data; source scope matches printed reports.
 s=once(s,'window.VATOfficialFinal={version:VERSION,', '''function coldWorkbookPlan(kind){
 if(!reportAllowed())throw Error('Unidad o sesión no autorizada.');
 const u=curUser(),identity=cfg()?.identity||cfg()?.unitIdentity||{},field=k=>u[k]||identity[k]||'',meta={name:u.name||u.fullName||'',unit:field('unitName'),state:field('stateName'),jurisdiction:field('jurisdictionName'),locality:field('localityName')},issues=[];
 if(kind==='h'){
  const day=dateSel(),selectedCtx=document.getElementById('vatFormatThermoContext')?.value||'unit:'+unitId(),model=window.VATRDAmodel.thermoPlan(appRows(day,false),window.data?.inventory||[],window.data?.openVials||[],window.data?.patients||[],day,selectedCtx,unitId());
  const source=(window.data?.coldChainTemperatures||[]).filter(t=>t.type==='thermo'&&String(t.date||t.recordedAt||'').slice(0,10)===day&&String(t.unitId||'')===unitId()&&String(t.thermoContextId||t.brigadeId||t.thermoId||t.equipmentId||'unit:'+unitId())===selectedCtx),bySlot=new Map();
  source.forEach((t,i)=>{const slot=hSlot(t),val=temperature(t),stamp=Date.parse(t.recordedAt||'')||i;if(!slot||val==null||val>10||val< -4){issues.push('Lectura sin ubicación en rejilla H');return}if(bySlot.has(slot))issues.push('Lecturas duplicadas en '+slot);if(!bySlot.has(slot)||stamp>=bySlot.get(slot).stamp)bySlot.set(slot,{slot,val,stamp})});
  return {kind,day,meta,groups:model.groups,points:[...bySlot.values()],issues:[...issues,...model.issues,...model.groups.filter(g=>g.unknown).map(g=>'Frascos sin identificación en fila '+g.row)]};
 }
 if(kind!=='g')throw Error('Formato no válido');
 const month=monthSel(),fid=fridgeSel(),fr=refrigerators().find(r=>String(r.id)===String(fid)),dates=monthDates(month),[y,m]=month.split('-').map(Number),offset=(new Date(y,m-1,1,12).getDay()+6)%7,points=[];
 if(!fr)throw Error('Selecciona un refrigerador de la unidad.');
 for(const day of dates){const slots=new Map(),week=Math.floor((offset+Number(day.slice(8))-1)/7),dow=(new Date(day+'T12:00:00').getDay()+6)%7;
  for(const r of (window.data?.coldChainTemperatures||[]).filter(r=>r.type==='fridge'&&r.date===day&&String(r.unitId||'')===unitId()&&!r.maintenanceRecovery)){
   if(!r.equipmentId){issues.push('Lectura sin refrigerador: '+day);continue}if(String(r.equipmentId)!==String(fid))continue;
   const slot=['00:00','04:00','08:00','12:00','16:00','20:00'].indexOf(String(r.slot||'').padStart(5,'0')),val=temperature(r),stamp=Date.parse(r.recordedAt||'')||0;
   if(slot<0||val==null){issues.push('Lectura sin horario/temperatura válida: '+day);continue}if(slots.has(slot))issues.push('Lecturas duplicadas: '+day+' '+r.slot);if(!slots.has(slot)||stamp>=slots.get(slot).stamp)slots.set(slot,{week,dow,slot,val,day,stamp});
  }points.push(...slots.values());
 }
 const ev=gEval(fid,month);if(ev.unclassified)issues.push('Días sin categoría exacta: '+ev.unclassified);
 return {kind,month,meta,fridge:fr.name||String(fid),dates,offset,weeks:gWeekRanges(dates,offset),points,ev,issues};
}
window.VATOfficialFinal={version:VERSION,gWeekRanges,coldWorkbookPlan,''')
 s=once(s,"return (ev.unclassified?","const graphIssues=fr?coldWorkbookPlan('g').issues:[];return (graphIssues.length?'<div class=\"notice no-print\">Revisar lecturas: '+esc([...new Set(graphIssues)].slice(0,8).join(' · '))+'</div>':'')+(ev.unclassified?")
 p.write_text(s)
 p=out/XLSX;s=p.read_text().replace('Conciliación BETA','Conciliación').replace('RDA_BETA_','RDA_');extra=Path(__file__).with_name('cold-xlsx.js').read_text()
 s=once(s,'root.VATRDAxlsx={generate};',extra+'\nroot.VATRDAxlsx={generate,generateCold};')
 s=once(s,'setInterval(inject,500);','''function injectCold(){const actions=document.querySelector('.vat55-actions'),kind=root.VAT_CURRENT_FORMAT,old=document.getElementById('vatColdXlsx');if(old){old.style.display=['h','g'].includes(kind)?'':'none';old.textContent='Descargar Anexo '+String(kind||'').toUpperCase()+' Excel lleno';return}if(!actions||!['h','g'].includes(kind)||!root.VATOfficialFinal?.reportAllowed?.())return;const b=document.createElement('button');b.id='vatColdXlsx';b.className='btn primary';b.type='button';b.onclick=async()=>{if(b.disabled)return;b.disabled=true;try{const kind=root.VAT_CURRENT_FORMAT,plan=root.VATOfficialFinal.coldWorkbookPlan(kind),data=await fetch('assets/templates/anexo_'+kind+'.xlsx').then(r=>{if(!r.ok)throw Error('Plantilla no disponible');return r.arrayBuffer()});const result=await generateCold(data,plan);if(plan.issues.length)alert('Revisar antes de entregar: '+[...new Set(plan.issues)].slice(0,10).join(' · '));download(result,'Anexo_'+kind.toUpperCase()+'_'+(plan.day||plan.month)+(plan.issues.length?'_REVISION':'')+'.xlsx')}catch(e){alert('No fue posible generar el Anexo: '+e.message)}finally{b.disabled=false}};actions.append(b)}
setInterval(()=>{inject();injectCold();const b=document.getElementById('vatRdaXlsx');if(b)b.style.display=['h','g'].includes(root.VAT_CURRENT_FORMAT)?'none':''},500);''')
 p.write_text(s)
