"""Bounded port of the frozen RDA and official preview fixes."""
from pathlib import Path
import shutil
MODULES=('module-111-vat-rda-model.js','module-112-vat-rda-xlsx.js')
CHANGED=('module-61-vat-v193155-official-formats-final.js','module-62-vat-v193159-template-studio.js')
def replace_once(s,a,b):
 if s.count(a)!=1:raise ValueError("Format anchor mismatch "+a[:100])
 return s.replace(a,b,1)
def patch(out):
 out=Path(out)/"js/modules"
 beta=Path(__file__).resolve().parent.parent/"beta"
 report=out/CHANGED[0]
 r=report.read_text()
 r=replace_once(r,"function appliedHere(v){const s=", "function appliedHere(v){if(v.recordType==='history'||v.deleted||v._deleted||v.clinicalSafety?.status==='REVIEW_REQUIRED')return false;const s=")
 r=replace_once(r,"String(v.sex", "String(v.sex") if False else r
 r=replace_once(r,"   s+=directText(group,c('curp','B')", "   s+=directText(group,c('coverage','M'),row,p.healthCoverageCode||'',patientColor,10);\n   s+=directText(group,c('curp','B')")
 r=replace_once(r,"   s+=directText(group,c('curp','C')", "   s+=directText(group,c('coverage','N'),row,p.healthCoverageCode||'',patientColor,10);\n   s+=directText(group,c('curp','C')")
 start=r.index(" rows.slice(0,MAX[group])")
 end=r.index("\n}",start)
 r=r[:start]+""" const pages=[];
  for(let offset=0;offset<Math.max(1,rows.length);offset+=MAX[group]){
   svg='';rows.slice(offset,offset+MAX[group]).forEach((it,i)=>svg+=patientSvg(group,it,rowStart+i*rowStride));
   pages.push(svgSheet(ASSET[group][0],w,h,svg,`vat55-${group}`,CROP[group][0]));
  }
  return '<div class="vat55-pages">'+pages.join('')+'</div>';"""+r[end:]
 # Verify patient address columns against the bundled workbook headers.
 r=replace_once(r,"c('street','V'),row,p.addressStreet","c('street','T'),row,p.addressStreet")
 r=replace_once(r,"c('ext','W'),row,p.addressExt","c('ext','V'),row,p.addressExt")
 r=replace_once(r,"c('street','W'),row,p.addressStreet","c('street','U'),row,p.addressStreet")
 r=replace_once(r,"c('ext','X'),row,p.addressExt","c('ext','W'),row,p.addressExt")
 r=replace_once(r,"c('neighborhood','S'),row+Number(ds.offsets?.neighborhood||1),p.addressNeighborhood","c('neighborhood','W'),row,p.addressNeighborhood")
 r=replace_once(r,"c('neighborhood','T'),row+Number(ds.offsets?.neighborhood||1),p.addressNeighborhood","c('neighborhood','X'),row,p.addressNeighborhood")
 # Daily reconciliation: surface omissions instead of silently treating every report as complete.
 r=replace_once(r,"function render(key){", """function dailyAudit(d=dateSel()){
  const rows=appRows(d,true),issues=[],seen=new Set();
  for(const v of rows){const p=pFor(v);
   if(!p||age(p,d).y<0){issues.push({id:v.id,reason:'Expediente o edad faltante'});continue}
   const group=groupFor(p,d),V=vaccine(v.vaccine),D=dose(v.dose),cols=designCfg(group)?.vaccines?.[V+'|'+D]||VC[group][V+'|'+D]||VC[group][V+'|'+(D==='U'?'1':'U')];
   if(!cols)issues.push({id:v.id,reason:'Dosis sin columna de Anexo '+group.toUpperCase()+': '+v.vaccine+' '+v.dose});
   else{const key=[p.id,group,cols.join(',')].join('|');if(seen.has(key))issues.push({id:v.id,reason:'Dos aplicaciones comparten columna de Anexo '+group.toUpperCase()});seen.add(key)}
   if(!target06(v,p,d))issues.push({id:v.id,reason:'Dosis sin ubicación en 06-P: '+v.vaccine});
   if(!p.healthCoverageCode)issues.push({id:v.id,reason:'Derechohabiencia sin código'});
  }
  return {count:rows.length,issues};
 }
 window.VATDailyAudit=dailyAudit;
 function render(key){""")
 r=replace_once(r,"document.querySelectorAll('.vat55-tabs button').forEach", """if(['1a','1b','1c','06p'].includes(key)){const audit=dailyAudit();const banner=document.createElement('div');banner.className='notice no-print';banner.textContent='Conciliación preliminar del RDA: '+audit.count+' aplicaciones actuales · '+audit.issues.length+' observaciones. '+(audit.issues.length?[...new Set(audit.issues.map(x=>x.reason))].join(' · '):'Sin omisiones detectadas por el control de cobertura. Verifica clasificación y vista previa.');el.prepend(banner);}
  document.querySelectorAll('.vat55-tabs button').forEach""")
 r=replace_once(r,"MAX={'1a':12,'1b':12,'1c':14}","MAX={'1a':10,'1b':10,'1c':12}")
 r=replace_once(r,"cols=custom||VC[group][key]||VC[group][`${V}|${D==='U'?'1':'U'}`]","cols=window.VATRDAmodel?window.VATRDAmodel.mapCenso(v,p,window.VATRDAmodel.age(p.birth,d)||{years:-1}).cols:custom||VC[group][key]")
 r=replace_once(r,"function target06(v,p,d){","function target06(v,p,d){if(window.VATRDAmodel){const a=window.VATRDAmodel.age(p.birth,d),t=a&&window.VATRDAmodel.map06(v,p,a);if(!t||!t.row||t.col==='Y')return null;return {side:t.sheet===4?'front':'back',row:t.row,col:window.VATRDAmodel.colNum(t.col)-4}}")
 r=replace_once(r,"function dailyAudit(d=dateSel()){","function dailyAudit(d=dateSel()){if(window.VATRDAmodel){const m=window.VATRDAmodel.plan(appRows(d,true),window.data?.patients||[],d);return {count:m.detail.length,issues:m.detail.flatMap(x=>x.issues.map(reason=>({id:x.id,reason})))}}")
 r=replace_once(r,"Vista fiel de las plantillas oficiales. La aplicación solo escribe sobre los espacios correspondientes.","Vista preliminar. Para RDA, verifica la hoja de conciliación del Excel. Anexos H y G: impresión/PDF; Excel fuente sin llenar.")
 # RDA: strict identity where IDs exist, unit scoping, shared model and official image coordinates.
 r=replace_once(r,"return (k.ids.length&&ids.some(x=>k.ids.includes(x)))||(k.emails.length&&emails.some(x=>k.emails.includes(x)))||(k.names.length&&names.some(x=>k.names.includes(x)))","return ids.length&&k.ids.length?ids.some(x=>k.ids.includes(x)):emails.length&&k.emails.length?emails.some(x=>k.emails.includes(x)):false")
 r=replace_once(r,"&&appliedHere(v)&&(!own||belongs(v))","&&appliedHere(v)&&(!v.unitId||String(v.unitId)===unitId())&&(!own||belongs(v))")
 r=replace_once(r,"'06p':[{x:0,y:0,w:2105,h:2200},{x:0,y:0,w:2200,h:1309}]","'06p':[{x:0,y:0,w:2020,h:1444},{x:0,y:0,w:1890,h:1293}]")
 # Same validated model for preview and export, including omissions and deduplication.
 a=r.index(" for(const v of appRows(d,true)){",r.index("function render06()"))
 b=r.index(" let sf=",a)
 r=r[:a]+""" const m=window.VATRDAmodel?.plan(appRows(d,true),window.data?.patients||[],d);
  if(m){for(const [k,n] of Object.entries(m.totals)){const [sh,ref]=k.split("!"),mt=ref.match(/^([A-Z]+)([0-9]+)$/);if(!mt)continue;const rr=Number(mt[2]);if(sh==="4"&&mt[1]!=="Y")front.set(rr+"|"+(window.VATRDAmodel.colNum(mt[1])-4),n);else if(sh==="5")back.set(rr,n);}}
  """+r[b:]
 r=replace_once(r,"""sf+=blueText(1818,42,dp.d,15,'middle','font-weight="700"')+blueText(1897,42,dp.m,15,'middle','font-weight="700"')+blueText(1968,42,dp.y.slice(-2),15,'middle','font-weight="700"');""","sf+=blueText(1850,30,dp.d,13)+blueText(1900,30,dp.m,13)+blueText(1950,30,dp.y,13);")
 r=replace_once(r," let sf='',sb='';const dp=dateParts(d);",""" let sf='',sb='';const dp=dateParts(d),u=curUser(),identity=cfg()?.identity||cfg()?.unitIdentity||{},name=u.name||u.fullName||'',unit=u.unitName||identity.unitName||'',clues=u.clues||identity.clues||'',js=u.jurisdictionName||identity.jurisdictionName||'',loc=u.localityName||identity.localityName||'';
  const header=(w,y,h,max)=>'<rect x="0" y="'+y+'" width="'+w+'" height="'+h+'" fill="white"/>'+blackText(10,y+13,'UNIDAD: '+unit+'   CLUES: '+clues+'   JURISDICCIÓN: '+js+'   LOCALIDAD: '+loc+'   RESPONSABLE: '+name,max,'start');
  sf+=header(2020,33,29,13);sb+=header(1890,37,47,13);""")
 r=replace_once(r,"sb+=blueText(1948,42,dp.d,15)+blueText(2020,42,dp.m,15)+blueText(2094,42,dp.y.slice(-2),15);","sb+=blueText(1700,30,dp.d,15)+blueText(1750,30,dp.m,15)+blueText(1800,30,dp.y,15);")
 r=replace_once(r,"for(const [r,n] of back){const y=22.2*r+5;sb+=tally(n,705,y,.9)}","for(const [r,n] of back){const y=132+(r-7)*23.3;sb+=tally(n,540,y,.9)+blueText(1850,y,n,14)}\n const rt=new Map();for(const [k,n] of front){const rr=Number(k.split('|')[0]);rt.set(rr,(rt.get(rr)||0)+n)}for(const [rr,n] of rt)sf+=blueText(1960,vat06FrontY(rr),n,14);")
 r=replace_once(r," const d=dateSel(),m=new Map();\n for(const v of appRows(d,true))"," const d=dateSel(),m=new Map();if(window.VATRDAmodel){const plan=window.VATRDAmodel.plan(appRows(d,true),window.data?.patients||[],d);return [...plan.groups[group].values()].map(x=>({p:x.p,v:x.apps.map(z=>z.v)})).sort((a,b)=>[a.p.pat,a.p.mat,a.p.name].join(' ').localeCompare([b.p.pat,b.p.mat,b.p.name].join(' '),'es'));}\n for(const v of appRows(d,true))")
 r=r.replace("p.curp||p.provisionalCurp||''","p.curp||''")
 r=replace_once(r,"   s+=directText(group,c('guardian','T'),row,p.guardian||'',patientColor,Math.max(8,patientSize-2));","")
 r=replace_once(r,"   s+=directText(group,c('guardian','U'),row,p.guardian||p.caregiver||'',patientColor,Math.max(8,patientSize-3));","")
 r=r.replace("p.healthCoverageCode||''","window.VATRDAmodel?.coverage(p)||''")
 # Anexo H: group actual recorded vials and never infer opening from dose counts.
 a=r.index(" const d=dateSel(),apps=appRows(d,false),groups=new Map();",r.index("function renderH()"))
 b=r.index(" let svg='';",a)
 r=r[:a]+""" const d=dateSel(),selectedCtx=document.getElementById('vatFormatThermoContext')?.value||'unit:'+unitId(),model=window.VATRDAmodel?.thermoPlan(appRows(d,false),window.data?.inventory||[],window.data?.openVials||[],window.data?.patients||[],d,selectedCtx,unitId())||{groups:[],issues:[]};
  """+r[b:]
 a=r.index(" // turno actual / primera hoja",r.index("function renderH()"))
 b=r.index(" const dp=dateParts(d);",a)
 r=r[:a]+""" for(const g of model.groups){const y=hRowCenter(g.row,0)+5,lotText=g.lots.map(x=>x.lot).join(' / '),cadText=g.lots.map(x=>fmtDate(x.expiry)).filter(Boolean).join(' / ');svg+=blueText(428,y,g.frascos,14)+blueText(565,y,g.doses,16)+blueText(712,y,lotText,13)+blueText(863,y,cadText,12);}
  """+r[b:]
 r=replace_once(r," const selectedCtx=document.getElementById('vatFormatThermoContext')?.value||`unit:${unitId()}`;","")
 # Pixel positions measured on the exact bundled 1495×1874 Anexo H image.
 r=replace_once(r,"'h':[{x:0,y:0,w:2200,h:1921}]","'h':[{x:0,y:0,w:1495,h:1874}]")
 r=replace_once(r,"return (copy?1232.5:268.5)+(row-13)*29.4","return (copy?1217:252.5)+(row-13)*29.4")
 r=replace_once(r,'<rect x="635" y="${top}" width="154" height="24.4" fill="#fff"/>','<rect x="620" y="${top}" width="154" height="24.4" fill="#fff"/>')
 r=replace_once(r,'<rect x="793" y="${top}" width="140" height="24.4" fill="#fff"/>','<rect x="778" y="${top}" width="140" height="24.4" fill="#fff"/>')
 r=replace_once(r,"blueText(428,y,g.frascos,14)+blueText(565,y,g.doses,16)+blueText(712,y,lotText,13)+blueText(863,y,cadText,12)","blueText(413,y,g.frascos,14)+blueText(549,y,g.doses,16)+blueText(697,y,lotText,13)+blueText(848,y,cadText,12)")
 a=r.index(" const dp=dateParts(d);for(const copy",r.index("function renderH()"))
 b=r.index(" const tempCtx=",a)
 r=r[:a]+""" const u=curUser(),identity=cfg()?.identity||cfg()?.unitIdentity||{},name=u.name||u.fullName||'',unit=u.unitName||identity.unitName||'',state=u.stateName||identity.stateName||'',js=u.jurisdictionName||identity.jurisdictionName||'',loc=u.localityName||identity.localityName||'';
  for(const copy of [0,1]){const oy=copy?950:0;svg+='<rect x="50" y="'+(125+oy)+'" width="1415" height="50" fill="white"/>'+blackText(50,140+oy,'ENTIDAD: '+state+'    JURISDICCIÓN: '+js+'    LOCALIDAD: '+loc,15,'start')+blackText(50,164+oy,'UNIDAD: '+unit+'     FECHA: '+fmtDate(d),15,'start');}
  svg+='<rect x="50" y="816" width="600" height="40" fill="white"/>'+blackText(50,836,'ELABORÓ: '+name,14,'start')+'<rect x="1000" y="749" width="200" height="20" fill="white"/><rect x="1000" y="1736" width="200" height="20" fill="white"/>';
  const tx={'08:00':1038,'10:00':1116,'12:00':1194.5,'14:00':1273,'16:00':1351,'18:00':1429};
  """+r[b:]
 r=replace_once(r,"268.5+(10-val)*29.4","252.5+(10-val)*29.4")
 r=replace_once(r,"Math.trunc(Number(o.t.temperature??o.t.value))","Number(o.t.temperature??o.t.value)")
 r=replace_once(r,"if(!x||!Number.isFinite(val))return null;","if(!x||!Number.isFinite(val)||val>10||val< -4)return null;")
 r=replace_once(r,"return svgSheet(ASSET.h[0],2200,1921,svg,'vat55-h',CROP.h[0]);","""return (model.issues.length||model.groups.some(g=>g.unknown)?'<div class="notice no-print">Anexo H: verificar frascos sin identificación o biológicos sin clasificación. '+esc(model.issues.join(' · '))+'</div>':'')+svgSheet(ASSET.h[0],2200,1921,svg,'vat55-h',CROP.h[0]);""")
 

 # All asset filenames are lowercase on Netlify; use image's real dimensions.
 paths={'SINBA-SIS-06-P_CLEAN.png':'sinba-sis-06-p_clean.png','SINBA-SIS-06-P_REVERSO_CLEAN.png':'sinba-sis-06-p_reverso_clean.png','Anexo_1A_CLEAN.png':'anexo_1a_clean.png','Anexo_1B_CLEAN.png':'anexo_1b_clean.png','Anexo_1C_CLEAN.png':'anexo_1c_clean.png','ANEXO_H_CLEAN.png':'anexo_h_clean.png','ANEXO_G_CLEAN.png':'anexo_g_clean.png'}
 for a,b in paths.items():r=replace_once(r,a,b)
 # Censo geometry maps from the native calibration coordinate system to the actual
 # PNG via preserveAspectRatio=none, not changing its old field calibration.
 r=replace_once(r,"'g':[{x:0,y:0,w:2914,h:3125}]","'g':[{x:0,y:0,w:2375,h:3080}]")
 r=replace_once(r,"const baseX=377,dayW=(2392-377)/7,slotW=dayW/6,weekY9=[577,938,1315,1691,2068,2444],tempStep=(778-577)/7,weekPts=[[],[],[],[],[],[]];","const baseX=327,dayW=(2343-327)/7,slotW=dayW/6,tempStep=201/7,weekY9=[557,918.5,1295,1671.5,2048,2424.5].map(y=>y-tempStep/2),weekPts=[[],[],[],[],[],[]];")
 # Use exact readings; out-of-range means terminal labelled band on G, not an off-page point.
 r=replace_once(r,"val=Math.trunc(Number(r.temperature));if(!Number.isFinite(val))continue;const y=weekY9[week]+(9-val)*tempStep;", "val=temperature(r);if(val==null)continue;const y=weekY9[week]+(9-Math.max(-1,Math.min(10,val)))*tempStep;")
 r=replace_once(r,"function monthDates(ym){","function temperature(r){const raw=r?.temperature??r?.value;return raw===null||raw===undefined||String(raw).trim()===''||!Number.isFinite(Number(raw))?null:Number(raw)}\nfunction monthDates(ym){")
 r=replace_once(r,"val=Number(o.t.temperature??o.t.value)","val=temperature(o.t)")
 r=replace_once(r,"if(!x||!Number.isFinite(val)||val>10||val< -4)","if(!x||val==null||val>10||val< -4)")
 # Only explicit slot/time, not default 08:00 for missing data; OTRO is explicit.
 a=r.index("function hSlot(t){");b=r.index("function renderH(){",a)
 r=r[:a]+"""function hSlot(t){const slot=String(t?.slot||t?.time||'').trim();if(['08:00','10:00','12:00','14:00','16:00'].includes(slot))return slot;if(slot==='18:00'||/^otro$/i.test(slot))return '18:00';return null;}
"""+r[b:]
 r=replace_once(r,"const slot=hSlot(t),stamp=Date.parse", "const slot=hSlot(t);if(!slot)return;const stamp=Date.parse")
 # SVG preview needs accurate layer/identity even if the original image has sample values.
 a=r.index(" // limpia el cuadro grande superior izquierdo",r.index("function renderG(){"));b=r.index(" for(const pts of weekPts)",a)
 r=r[:a]+""" const u=curUser(),identity=cfg()?.identity||cfg()?.unitIdentity||{};
 const field=(k)=>u[k]||identity[k]||'';
 svg+='<rect x="86" y="276" width="2255" height="94" fill="#fff"/>'+blackText(90,306,'ENTIDAD: '+field('stateName')+'   JURISDICCIÓN: '+field('jurisdictionName')+'   LOCALIDAD: '+field('localityName'),19,'start')+blackText(90,340,'UNIDAD: '+field('unitName')+'   REFRIGERADOR: '+(fr?.name||'')+'   MES: '+monthNameEs(mm)+'   AÑO: '+yy,19,'start');
"""+r[b:]
 r=replace_once(r,'<rect x="55" y="3025" width="610" height="80" fill="#fff"/><rect x="1320" y="3010" width="1030" height="105" fill="#fff"/>','<rect x="1430" y="2958" width="915" height="115" fill="#fff"/>')
 r=replace_once(r,"ys=[2806,2832,2858,2884,2909,2938,2971,3002]","ys=[2789,2815,2840,2866,2892,2918,2944,2970]")
 r=replace_once(r,"blueText(735,ys[i],v,20","blueText(687,ys[i],v,20")
 r=replace_once(r,"blueText(735,3036,","blueText(687,2997,")
 # Do not silently chart absent or malformed clock readings at midnight.
 r=replace_once(r,"let mins=minutes(r.slot);if(!mins&&r.recordedAt){const dt=new Date(r.recordedAt);if(!Number.isNaN(+dt))mins=dt.getHours()*60+dt.getMinutes()}","const match=String(r.slot||'').match(/^([01]?[0-9]|2[0-3]):([0-5][0-9])$/);if(!match)continue;const mins=Number(match[1])*60+Number(match[2]);if(temperature(r)==null)continue;")
 # The H template consists of two copies on one portrait page.
 r=replace_once(r,"['06p','1a','1b','1c','h'].includes(key)?'landscape':'portrait'","['06p','1a','1b','1c'].includes(key)?'landscape':'portrait'")
 # Preserve the emergency contact fields from the G template; do not mask them.
 r=replace_once(r,'svg+=`<rect x="1430" y="2958" width="915" height="115" fill="#fff"/>`;','')
 # Do not mark missing or maintenance-only readings normal; decimal measurements must remain accurate.
 r=replace_once(r,"if(!valid.length){o.normal++;continue}","if(!valid.length){o.no++;continue}")
 r=replace_once(r,"const vals=valid.map(r=>Math.trunc(Number(r.temperature))).filter(Number.isFinite)","const vals=valid.map(temperature).filter(v=>v!=null)")
 # Genuine out-of-range fractional data has no explicit bucket in this edition.
 r=replace_once(r,"if(vals.some(v=>v<=0))o.le0++;else if(vals.some(v=>v===1))o.one++;\n   if(vals.some(v=>v>=9))o.nine++;","if(vals.some(v=>v<=0))o.le0++;else if(vals.some(v=>v===1))o.one++;else if(vals.some(v=>v>=9))o.nine++;else o.unclassified=(o.unclassified||0)+1;")
 r=replace_once(r,"return svgSheet(ASSET.g[0],2914,3125,svg,'vat55-g',CROP.g[0]);","return (ev.unclassified?'<div class=\"notice no-print\">Días con lectura decimal sin categoría exacta: '+ev.unclassified+'. Revisar antes de reportar.</div>':'')+svgSheet(ASSET.g[0],2375,3080,svg,'vat55-g',CROP.g[0]);")
 # Prevent cross-unit/global-reference contamination. Identify ambiguous legacy rows separately.
 r=replace_once(r,"function curUser(){return window.getCurrentUser?.()||window.currentUser||window.VATIdentity?.current?.()||{}}","function curUser(){return window.VATIdentity?.current?.()||{}}")
 r=replace_once(r,"function unitId(){const u=curUser();return String(u.unitId||u.unit||'local')}","function unitId(){const u=curUser(),ctx=window.VATUnitContext,unit=String(ctx?.currentUnit?.()||'');return ctx?.ready?.()&&unit&&String(ctx.identityUnit?.(u)||'')===unit?unit:''}")
 r=replace_once(r,"if(v.recordType==='history'||v.deleted", "if(v._globalHistoryReference||v.readOnlyGlobal||v.recordType==='history'||v.deleted")
 r=replace_once(r,"function appRows(d=dateSel(),own=true){return (window.data?.vaccinations||[]).filter(v=>String(v.date||'').slice(0,10)===d&&appliedHere(v)&&(!v.unitId||String(v.unitId)===unitId())&&(!own||belongs(v)))}","""function applicationUnit(v){return String(v.appliedAtUnitId||v.unitId||v.unit_id||'')}
 function ambiguousRows(d,own){return (window.data?.vaccinations||[]).filter(v=>String(v.date||'').slice(0,10)===d&&appliedHere(v)&&!applicationUnit(v)&&(!own||belongs(v)))}
 function appRows(d=dateSel(),own=true){const unit=unitId();if(!unit||!window.VATIdentity?.allowed?.('officialFormats'))return [];return (window.data?.vaccinations||[]).filter(v=>String(v.date||'').slice(0,10)===d&&appliedHere(v)&&applicationUnit(v)===unit&&(!own||belongs(v)))}""")
 # Existing historical data without unit is not silently counted in an official report.
 r=replace_once(r,"document.querySelectorAll('.vat55-tabs button').forEach","const ambiguous=ambiguousRows(dateSel(),key!=='h').length;if(ambiguous&&key!=='g'){const warning=document.createElement('div');warning.className='notice no-print';warning.textContent=ambiguous+' aplicaciones sin unidad de aplicación confirmada; no incluidas, revisar atribución antes de entregar.';el.prepend(warning)}document.querySelectorAll('.vat55-tabs button').forEach")
 r=r.replace("String(t.unitId||unitId())===unitId()","String(t.unitId||'')===unitId()").replace("String(r.unitId||unitId())===unitId()","String(r.unitId||'')===unitId()")
 r=replace_once(r,"window.VATOfficialFinal={version:VERSION,","window.VATOfficialFinal={version:VERSION,unitId,ambiguousRows,")
 # Fail closed outside the authenticated unit and preserve the natural image aspect ratio.
 r=replace_once(r,"function svgSheet(img,w,h,svg,cls='',crop=null){const c=crop||{x:0,y:0,w,h};","function svgSheet(img,w,h,svg,cls='',crop=null){const c=crop||{x:0,y:0,w,h},sizes={'anexo_1a_clean.png':[1965,1092],'anexo_1b_clean.png':[1495,812],'anexo_1c_clean.png':[1945,1032]},a=sizes[img.split('/').pop()]||[c.w,c.h];")
 r=replace_once(r,"aspect-ratio:${c.w}/${c.h}","aspect-ratio:${a[0]}/${a[1]}")
 r=replace_once(r,"function applicationUnit(v){","function reportAllowed(){return !!(unitId()&&window.VATIdentity?.allowed?.('officialFormats')&&document.getElementById('app')&&!document.getElementById('app').classList.contains('hidden'))}\n function applicationUnit(v){")
 r=replace_once(r,"if(!unit||!window.VATIdentity?.allowed?.('officialFormats'))return [];","if(!reportAllowed())return [];")
 for key in ['render06()','renderCenso(group)','renderH()','renderG()']:
  r=replace_once(r,"function "+key+"{","function "+key+"{if(!reportAllowed())return '<div class=\"notice\">Unidad o sesión no autorizada.</div>';")
 r=replace_once(r,"if(!el)return;el.innerHTML=key","if(!el)return;if(!reportAllowed()){el.textContent='Unidad o sesión no autorizada.';return}el.innerHTML=key")
 r=replace_once(r,"<rect x=\"1000\" y=\"749\"","<rect x=\"50\" y=\"1818\" width=\"600\" height=\"29\" fill=\"white\"/><rect x=\"1000\" y=\"749\"")
 r=replace_once(r,"return (model.issues.length||model.groups.some(g=>g.unknown)?","return (source.length>pts.length?'<div class=\"notice no-print\">Hay lecturas duplicadas, sin horario o fuera de rejilla; verificar registros originales.</div>':'')+(model.issues.length||model.groups.some(g=>g.unknown)?")
 r=replace_once(r,"function printSelected(savePdf=false){","function printSelected(savePdf=false){if(!reportAllowed())return;")
 r=replace_once(r,".vat55-preview{display:grid;gap:16px}",".vat55-preview{display:grid;gap:16px}.vat55-host #vatUnifiedExcel,.vat55-host #vat658OfficialExcel,.vat55-host #vatDailyRdaBtn,.vat55-host #vatRdaRuleNote{display:none!important}")
 r=replace_once(r,"function ambiguousRows(d,own){return (window.data?.vaccinations||[]).filter(v=>String(v.date||'').slice(0,10)===d&&appliedHere(v)&&!applicationUnit(v)&&(!own||belongs(v)))}","function ambiguousRows(d,own){if(!reportAllowed())return [];return (window.data?.vaccinations||[]).filter(v=>String(v.date||'').slice(0,10)===d&&appliedHere(v)&&(!applicationUnit(v)&&(!own||belongs(v))||own&&applicationUnit(v)===unitId()&&![v.appliedById,v.vaccinatorId,v.nurseId,v.userId,v.createdById,v.createdBy,v.appliedByEmail,v.vaccinatorEmail,v.userEmail,v.createdByEmail].some(Boolean)))}")
 r=r.replace("aplicaciones sin unidad de aplicación confirmada;","aplicaciones sin unidad o vacunador confirmado;")
 r=replace_once(r,"return ids.length&&k.ids.length?ids.some(x=>k.ids.includes(x)):emails.length&&k.emails.length?emails.some(x=>k.emails.includes(x)):false","return ids.length&&k.ids.length?ids.some(x=>k.ids.includes(x)):!ids.length&&emails.length&&k.emails.length?emails.some(x=>k.emails.includes(x)):false")
 r=replace_once(r,"ids=[v.userId,v.createdBy,v.createdById,v.appliedById,v.nurseId,v.vaccinatorId].filter(Boolean)","ids=([v.appliedById,v.vaccinatorId,v.nurseId].some(Boolean)?[v.appliedById,v.vaccinatorId,v.nurseId]:[v.userId,v.createdBy,v.createdById]).filter(Boolean)")
 r=replace_once(r,"window.VATOfficialFinal={version:VERSION,unitId,ambiguousRows,","window.VATOfficialFinal={version:VERSION,unitId,reportAllowed,ambiguousRows,")
 # The legacy census raster images embed fixed unit data and do not align
 # with the current workbook. Use a review-only table, never print that overlay.
 a=r.index("function renderCenso(group){")
 b=r.index("\n}",a)+2
 r=r[:a]+'''function renderCenso(group){if(!reportAllowed())return '<div class="notice">Unidad o sesión no autorizada.</div>';
 const rows=appRows(dateSel(),true).map(v=>({p:pFor(v),v})).filter(it=>it.p&&age(it.p,dateSel()).y>=0&&groupFor(it.p,dateSel())===group);
 return '<div class="notice no-print">Revisión de Anexo '+esc(group.toUpperCase())+' · '+new Set(rows.map(it=>String(it.p.id))).size+' pacientes. La vista no es el formato oficial; descarga el RDA Excel para consultar las celdas y la conciliación.</div><div style="overflow:auto"><table><thead><tr><th>Paciente</th><th>CURP</th><th>Biológico</th><th>Dosis</th><th>Fecha</th><th>Lote</th><th>Caducidad</th></tr></thead><tbody>'+rows.map(({p,v})=>'<tr>'+[[p.pat,p.mat,p.name].filter(Boolean).join(' '),p.curp,v.vaccine,v.dose,fmtDate(v.date),v.lot,fmtDate(v.expiry||v.expiration||v.expiryDate||v.caducidad)].map(x=>'<td>'+esc(x||'')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}'''+r[b:]
 r=replace_once(r,"function printSelected(savePdf=false){if(!reportAllowed())return;","function printSelected(savePdf=false){if(!reportAllowed())return;if(!['h','g'].includes(window.VAT_CURRENT_FORMAT)){alert('Para el RDA, descarga el Excel generado y revisa la conciliación; la vista preliminar no está habilitada para impresión oficial.');return}")
 # Scoped national reporting projection kept in memory, never inserted into local patient data.
 r=replace_once(r,' function appRows(d=dateSel(),own=true){', ''' let nationalReport=null,reportGeneration=0;
 function reportScope(){const u=curUser();return reportAllowed()&&u?.id?String(u.id)+'|'+unitId():''}
 function clearNational(){reportGeneration++;nationalReport=null}
 function reportReady(day){return !!nationalReport&&nationalReport.scope===reportScope()&&nationalReport.date===day&&nationalReport.complete===true}
 function reportPatients(day=dateSel()){const p=new Map((window.data?.patients||[]).map(x=>[String(x.id),x]));if(reportReady(day))for(const x of nationalReport.own_patients)p.set(String(x.id),x);return [...p.values()]}
 async function loadNational(day){
  const scope=reportScope();if(!scope||!window.VATCloud?.configured?.()||!navigator.onLine)throw Error('Informe interunidad requiere conexión y sesión.');
  const generation=++reportGeneration;nationalReport=null;
  const cloud=await window.VATCloud.getClient(),res=await cloud.rpc('vat_national_daily_report',{p_date:day});
  if(generation!==reportGeneration||scope!==reportScope()||day!==dateSel())throw Error('Cambió el corte o la sesión.');
  const x=res.data;if(res.error||x?.complete!==true||x.date!==day||String(x.unit_id)!==unitId()||!['own_rows','own_patients','unit_rows'].every(k=>Array.isArray(x[k])))throw Error('Conciliación interunidad no disponible o incompleta.');
  nationalReport={...x,scope};return true;
 }
 window.addEventListener('offline',clearNational);window.addEventListener('pagehide',clearNational);document.addEventListener('visibilitychange',()=>{if(document.hidden)clearNational()});
 function appRows(d=dateSel(),own=true){''')
 r=replace_once(r,"return (window.data?.vaccinations||[]).filter(v=>String(v.date||'').slice(0,10)===d&&appliedHere(v)&&applicationUnit(v)===unit&&(!own||belongs(v)))","const local=(window.data?.vaccinations||[]).filter(v=>String(v.date||'').slice(0,10)===d&&appliedHere(v)&&applicationUnit(v)===unit&&(!own||belongs(v))&&!v.nationalReport&&v.source!=='national_candidate');const combined=new Map(local.map(v=>[String(v._syncId||v.recordId||v.id),v]));if(reportReady(d))for(const v of nationalReport[own?'own_rows':'unit_rows'])combined.set(String(v._syncId||v.id),v);return [...combined.values()]")
 r=replace_once(r,'function pFor(v){return (window.data?.patients||[]).find','function pFor(v){return reportPatients(v.date).find')
 r=r.replace('window.VATRDAmodel.plan(appRows(d,true),window.data?.patients||[],d)','window.VATRDAmodel.plan(appRows(d,true),reportPatients(d),d)').replace('window.VATRDAmodel?.plan(appRows(d,true),window.data?.patients||[],d)','window.VATRDAmodel?.plan(appRows(d,true),reportPatients(d),d)')
 r=replace_once(r,"function render(key){key=String(key||'06p').toLowerCase();","async function render(key){key=String(key||'06p').toLowerCase();")
 r=replace_once(r,"if(!reportAllowed()){el.textContent='Unidad o sesión no autorizada.';return}el.innerHTML=","if(!reportAllowed()){el.textContent='Unidad o sesión no autorizada.';return}if(key!=='g'){const d=dateSel();el.textContent='Conciliando aplicaciones de la unidad…';try{await loadNational(d)}catch(e){if(window.VAT_CURRENT_FORMAT===key&&dateSel()===d)el.textContent='No se puede generar el formato: '+e.message;return}if(window.VAT_CURRENT_FORMAT!==key||dateSel()!==d||!reportReady(d))return;}el.innerHTML=")
 r=replace_once(r,"function printSelected(savePdf=false){if(!reportAllowed())return;","function printSelected(savePdf=false){if(!reportAllowed())return;if(window.VAT_CURRENT_FORMAT==='h'&&!reportReady(dateSel())){alert('Actualiza la conciliación interunidad antes de imprimir.');return}")
 r=replace_once(r,"appRows,target06};","appRows,target06,loadNational,reportReady,reportPatients};")
 report.write_text(r)
 # Correct the legacy static template URL and label. H/G still need separate filled XLSX work.
 p=out/CHANGED[1];s=p.read_text()
 for a,b in [('Censo_Nominal_CENSIA_2023.xlsx','censo_nominal_censia_2023.xlsx'),('SINBA_SIS_06P.xlsx','sinba_sis_06p.xlsx'),('Anexo_H.xlsx','anexo_h.xlsx'),('Anexo_G.xlsx','anexo_g.xlsx')]:s=s.replace(a,b)
 s=s.replace('Descargar Excel fuente','Plantilla Excel con ejemplos (sin llenar)').replace('Descargar Excel original','Plantilla Excel sin llenar').replace('Descargar plantilla Excel','Plantilla Excel sin llenar')
 p.write_text(s)
 shutil.copyfile(beta/'rda-model.js',out/MODULES[0])
 p=out/MODULES[0];model=p.read_text()
 model=replace_once(model,'if(known){const opening=dayLocal(known.openedAt);','if(known||v.nationalReport&&vialId&&v.nationalVialOpenedAt){const opening=dayLocal(known?.openedAt||v.nationalVialOpenedAt);')
 model=replace_once(model,'else if(lot&&inv.length===1&&Number(inv[0].dosesPerVial)===1)','else if(lot&&(v.nationalReport&&Number(v.nationalDosesPerVial)===1||inv.length===1&&Number(inv[0].dosesPerVial)===1))')
 p.write_text(model)
 s=(beta/'rda-xlsx.js').read_text()
 s=s.replace('RDA_1A_1B_1C_06P_COMBINADO.xlsx','rda_1a_1b_1c_06p_combinado.xlsx').replace('Descargar RDA Excel (BETA)','Descargar RDA Excel (revisión)').replace('Descargar Excel de prueba','Descargar RDA Excel (revisión)')
 s=replace_once(s,'const rows=root.VATOfficialFinal.appRows(day,true),u=root.getCurrentUser?.()||root.currentUser||{}','if(!root.VATOfficialFinal.reportAllowed())throw Error("No hay sesión de unidad autorizada.");if(root.VATOfficialFinal.ambiguousRows(day,true).length)throw Error("Existen aplicaciones sin unidad o vacunador confirmado. Revisa la atribución antes de exportar.");const rows=root.VATOfficialFinal.appRows(day,true),u=root.VATIdentity.current()')
 s=s.replace('const actions=document.querySelector(".vat55-actions");if(!actions','const actions=document.querySelector(".vat55-actions");if(!root.VATOfficialFinal?.reportAllowed?.()||!actions')
 s=replace_once(s,'const rows=root.VATOfficialFinal.appRows(day,true),u=root.VATIdentity.current()', 'await root.VATOfficialFinal.loadNational(day);const rows=root.VATOfficialFinal.appRows(day,true),u=root.VATIdentity.current()')
 s=replace_once(s,'M.plan(rows,root.data.patients,day)','M.plan(rows,root.VATOfficialFinal.reportPatients(day),day)')
 s=replace_once(s,'download(result.bytes,','if(!root.VATOfficialFinal.reportReady(day))throw Error("Cambió la sesión o la fecha; no se descargó el informe.");download(result.bytes,')
 (out/MODULES[1]).write_text(s)
 # Link current native application to actual active unit (not patient registration unit).
 p=out/'module-72-vat-v1931651-clinical-safety-gate.js';s=p.read_text()
 s=replace_once(s,"const rec={id:stamp+i,patientId:p.id,","const rec={id:stamp+i,unitId:(()=>{const c=window.VATUnitContext,u=window.VATIdentity?.current?.(),id=String(c?.currentUnit?.()||'');return c?.ready?.()&&id&&String(c.identityUnit?.(u)||'')===id?id:''})(),patientId:p.id,")
 p.write_text(s)
