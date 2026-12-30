"""06-P counts actual applications, displays native vector tally marks, and makes missing classifications explicit."""
from pathlib import Path
def patch(out):
 p=out/'js/modules/module-111-vat-rda-model.js';s=p.read_text()
 def once(a,b):
  nonlocal s
  assert s.count(a)==1,(a[:120],s.count(a));s=s.replace(a,b,1)
 once('function covidGroup(v,a){const r=norm(v.screening?.covidRisk);','''function covidGroup(v,a){const r=norm(v.screening?.covidRisk||v.screening?.winterPrimary||v.screening?.reportGroup||v.reportGroup);''')
 once('if(r)return"risk";return""','if(r&&!["SIN FACTORES DE RIESGO","POBLACION GENERAL","NO DOCUMENTADO","NINGUNO","6 A 59 MESES","60 Y MAS"].includes(r))return"risk";return""')
 once('function map06(v,p,a){','''function report06Choices(v,a){
 const f=family(v.vaccine);if(f==="HA"&&a&&a.months!==18&&!(a.years>=2&&a.years<=4)&&!tagged(v,"RIESGO"))return ["Población en riesgo"];
 if(f==="COVID"&&a&&a.years>=5&&a.years<60&&!covidGroup(v,a))return ["Población en riesgo","Embarazada","Personal de salud"];
 return [];
}
function map06(v,p,a){const choice=v.report06Override;if(choice&&report06Choices(v,a).includes(choice))v={...v,screening:{...v.screening,reportGroup:choice,covidRisk:choice}};''')
 once('else if(F==="FLU"&&["U","1","2","R"].includes(D))return back(51);','else if(F==="FLU")return back(51); // aggregated row: dose number is not a classification criterion')
 once('const t=map06(v,p,a);','entry.reportKey=String(rid??"");entry.report06Choices=report06Choices(v,a);entry.report06Choice=v.report06Override||"";const t=map06(v,p,a);')
 once('else entry.issues.push("06-P: clasificación no inequívoca");','''else entry.issues.push(entry.report06Choices.length?"06-P: falta confirmar el grupo documentado de "+v.vaccine:"06-P: clasificación no inequívoca");''')
 once('root.VATRDAmodel={norm,age,family,dose,group,mapCenso,map06,','root.VATRDAmodel={norm,age,family,dose,group,mapCenso,map06,report06Choices,')
 p.write_text(s)
 p=out/'js/modules/module-112-vat-rda-xlsx.js';s=p.read_text()
 once('function form06(doc,n,model,user){const {cell,cells}=prepareSheet(doc),day=model.day,rows=new Map(),allowed=new Set();','''// Native DrawingML paths: four parallel strokes and a diagonal fifth stroke.
// No font glyph dependency and no numerical entry in D:U.
function append06Tally(drawing,doc,ref,total,sheet){
 const X="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing", [col,row]=coords(ref);
 const merged=all(doc,S,"mergeCell").map(x=>x.getAttribute("ref").split(":")).find(x=>x[0]===ref);
 const end=sheet===5?21:col===4&&[16,17,18,19,20,21,42,49,56,57,58,59,60,61,66].includes(row)?(row===66?19:21):merged?coords(merged[1])[0]:col;
 const columns=all(doc,S,"col"),cw=c=>{const x=columns.find(k=>Number(k.getAttribute("min"))<=c&&Number(k.getAttribute("max"))>=c);return Math.max(12,Math.floor(Number(x?.getAttribute("width")||8.43)*7+5))};
 const width=Array.from({length:end-col+1},(_,k)=>cw(col+k)).reduce((a,b)=>a+b,0),rh=all(doc,S,"row").find(x=>Number(x.getAttribute("r"))===row),height=Math.max(12,Number(rh?.getAttribute("ht")||15)*4/3);
 const count=Math.ceil(total/5),maxAcross=Math.max(1,Math.floor((width-4)/20)),across=Math.min(count,maxAcross),down=Math.ceil(count/across),gw=Math.min(20,(width-4)/across),gh=Math.min(14,(height-4)/down);
 const W=Math.round(width*100),H=Math.round(height*100),scale=100,baseX=2,baseY=(height-down*gh)/2;
 const seg=(x1,y1,x2,y2)=>'<a:moveTo><a:pt x="'+Math.round(x1*scale)+'" y="'+Math.round(y1*scale)+'"/></a:moveTo><a:lnTo><a:pt x="'+Math.round(x2*scale)+'" y="'+Math.round(y2*scale)+'"/></a:lnTo>';
 let path="";for(let g=0;g<count;g++){const n=Math.min(5,total-g*5),x=baseX+(g%across)*gw,y=baseY+Math.floor(g/across)*gh,step=gw/5;for(let k=0;k<Math.min(n,4);k++)path+=seg(x+step*(k+.7),y+gh*.15,x+step*(k+.7),y+gh*.85);if(n===5)path+=seg(x+step*.2,y+gh*.85,x+step*4.3,y+gh*.15)}
 const id=Math.max(0,...all(drawing,X,"cNvPr").map(e=>Number(e.getAttribute("id"))||0))+1,stroke=Math.max(1270,Math.min(7620,Math.round(Math.min(gw,gh)*600)));
 const anchor=parse('<xdr:twoCellAnchor xmlns:xdr="'+X+'" xmlns:a="'+A+'" editAs="twoCell"><xdr:from><xdr:col>'+(col-1)+'</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>'+(row-1)+'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>'+end+'</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>'+row+'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:sp><xdr:nvSpPr><xdr:cNvPr id="'+id+'" name="Paloteo '+ref+'" descr="'+total+' aplicaciones"/><xdr:cNvSpPr/></xdr:nvSpPr><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+Math.round(width*9525)+'" cy="'+Math.round(height*9525)+'"/></a:xfrm><a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="'+W+'" h="'+H+'" fill="none" stroke="1">'+path+'</a:path></a:pathLst></a:custGeom><a:noFill/><a:ln w="'+stroke+'" cap="flat"><a:solidFill><a:srgbClr val="111111"/></a:solidFill></a:ln></xdr:spPr></xdr:sp><xdr:clientData fPrintsWithSheet="1"/></xdr:twoCellAnchor>');
 drawing.documentElement.append(anchor.documentElement.cloneNode(true));
}
function form06(doc,n,model,user){const {cell,cells}=prepareSheet(doc),day=model.day,rows=new Map(),allowed=new Set(),marks=[];''')
 once('cell(ref,total)}catch(err)','cell(ref,null);marks.push({ref,total})}catch(err)')
 once('if(!e.form06||n===5&&coords(e.form06.split("!")[1])[1]>=44)continue;','if(!e.form06)continue;')
 once('cell("X4","DÍA "+day.slice(8)+"   MES "+day.slice(5,7)+"   AÑO "+day.slice(0,4));setPrint(doc);','cell("X4","DÍA "+day.slice(8)+"   MES "+day.slice(5,7)+"   AÑO "+day.slice(0,4));setPrint(doc);return marks;')
 once('e.issues.join(" · ")]));','[...e.issues,...(e.report06Choice?["Grupo confirmado para este reporte: "+e.report06Choice]:[])].join(" · ")]));')
 once('function add(name,doc,area,source){','function add(name,doc,area,source,marks=[]){')
 once('if(source<=3)cleanDrawing(d,user);z.file','if(source<=3)cleanDrawing(d,user);else for(const mark of marks)append06Tally(d,doc,mark.ref,mark.total,source);z.file')
 once('form06(doc,n,model,user);add(n===4?"SINBA 06-P":"06-P reverso",doc,"$A$1:$Y$"+(n===4?66:57),n)','const marks=form06(doc,n,model,user);add(n===4?"SINBA 06-P":"06-P reverso",doc,"$A$1:$Y$"+(n===4?66:57),n,marks)')
 p.write_text(s)
 p=out/'js/modules/module-61-vat-v193155-official-formats-final.js';s=p.read_text()
 once(' function appRows(d=dateSel(),own=true){const unit=unitId();if(!reportAllowed())return [];return (window.data?.vaccinations||[]).filter(v=>String(v.date||\'\').slice(0,10)===d&&appliedHere(v)&&applicationUnit(v)===unit&&(!own||belongs(v)))}',''' const report06Draft=new Map(),report06Key=(v,d)=>JSON.stringify([unitId(),userKeys().ids,userKeys().emails,d,String(v._syncId||v.recordId||v.id||"")]);
 function appRows(d=dateSel(),own=true){const unit=unitId();if(!reportAllowed())return [];return (window.data?.vaccinations||[]).filter(v=>String(v.date||'').slice(0,10)===d&&appliedHere(v)&&applicationUnit(v)===unit&&(!own||belongs(v))).map(v=>own&&report06Draft.has(report06Key(v,d))?{...v,report06Override:report06Draft.get(report06Key(v,d))}:v)}
 window.vat06SetDraft=function(select){if(!reportAllowed())return;const d=dateSel(),id=select.dataset.reportKey,rows=appRows(d,true).filter(v=>String(v._syncId||v.recordId||v.id||"")===id);if(rows.length!==1)return;const v=rows[0],p=pFor(v),a=window.VATRDAmodel.age(p?.birth,d),choices=window.VATRDAmodel.report06Choices(v,a);if(select.value&&!choices.includes(select.value))return;const k=report06Key(v,d);if(select.value)report06Draft.set(k,select.value);else report06Draft.delete(k);render("06p")};''')
 once(' return `<div class="vat55-pages">${svgSheet(ASSET[\'06p\'][0],2105,2200,sf,\'vat55-06-front\',CROP[\'06p\'][0])}${svgSheet(ASSET[\'06p\'][1],2200,1309,sb,\'vat55-06-back\',CROP[\'06p\'][1])}</div>`;',''' const pending=m?.detail.filter(e=>!e.form06)||[],review=m?.detail.filter(e=>e.report06Choices?.length)||[],summary=m?'<div class="notice no-print"><b>'+m.detail.length+' aplicaciones registradas · '+(m.detail.length-pending.length)+' ubicadas en 06-P · '+pending.length+' pendientes de clasificación.</b>'+(pending.length?' No se omiten del control: revisa la conciliación.':'')+'</div>':'';
 const panel=review.length?'<div class="card no-print"><h3>Confirmar grupos del 06-P</h3><p>Selecciona únicamente el grupo comprobado. La elección se usa en este reporte durante la sesión y no modifica el expediente ni el inventario.</p>'+review.map(e=>'<label style="display:grid;gap:4px;margin:8px 0">'+esc(e.patient)+' · '+esc(e.vaccine)+'<select data-report-key="'+esc(e.reportKey)+'" onchange="vat06SetDraft(this)"><option value="">Pendiente de confirmar</option>'+e.report06Choices.map(c=>'<option value="'+esc(c)+'" '+(e.report06Choice===c?'selected':'')+'>'+esc(c)+'</option>').join('')+'</select></label>').join('')+'</div>':'';
 return summary+panel+`<div class="vat55-pages">${svgSheet(ASSET['06p'][0],2105,2200,sf,'vat55-06-front',CROP['06p'][0])}${svgSheet(ASSET['06p'][1],2200,1309,sb,'vat55-06-back',CROP['06p'][1])}</div>`;''')
 p.write_text(s)

 p=out/'js/modules/module-36-vat-v19303-inventory-editor.js';s=p.read_text()
 once("let x=id!=null?data.inventory.find(i=>String(i.id)===String(id)):null;if(productCode==='COVID19'&&doseUnitMl===0.25&&x&&Number(x.doseUnitMl)!==0.25){if(msg)msg.textContent='No se puede reinterpretar un lote existente. Reconcilia el inventario antes de registrar unidades de 0.25 mL.';return}","""let x=id!=null?data.inventory.find(i=>String(i.id)===String(id)):null;let verifiedQty=qty,reconciled=false;if(productCode==='COVID19'&&doseUnitMl===0.25&&x&&Number(x.doseUnitMl)!==0.25){
 if((data.openVials||[]).some(v=>String(v.inventoryId)===String(x.id)&&Number(v.remaining)>0&&!['discarded','empty'].includes(v.status))){if(msg)msg.textContent='Hay frascos abiertos con remanente. Antes de cambiar la unidad, concilia esos frascos desde Frascos abiertos.';return}
 if(!/moderna|spikevax/i.test(norm([brand,laboratory].join(' ')))){if(msg)msg.textContent='Identifica la marca Moderna según la etiqueta.';return}
 const physical=prompt('Reconciliación física de stock (sin conversión automática). Según etiqueta y conteo físico, captura las unidades REMANENTES de 0.25 mL del lote; comprueba también las unidades por frasco que capturaste arriba.','');
 if(physical===null||!/^\\d+$/.test(physical.trim())||!Number.isSafeInteger(Number(physical)))return;
 if(!confirm('Confirmar existencia verificada: '+physical+' unidades de 0.25 mL, '+dosesPerVial+' unidades por frasco. La historia de aplicaciones no se modifica.'))return;verifiedQty=Number(physical);reconciled=true;
 }""")
 once("localEntryDate:entryDate,qty,brand,laboratory,presentation,dosesPerVial,vialCount,bcgStrain,multidosePolicy,storageLevel,active,notes,doseUnitMl,updatedAt","localEntryDate:entryDate,qty:verifiedQty,brand,laboratory,presentation,dosesPerVial,vialCount,bcgStrain,multidosePolicy,storageLevel,active,notes,doseUnitMl,updatedAt")
 once("audit('Edición completa',x,before)","audit(reconciled?'Reconciliación física de unidades COVID 0.25 mL':'Edición completa',x,before)")
 p.write_text(s)
