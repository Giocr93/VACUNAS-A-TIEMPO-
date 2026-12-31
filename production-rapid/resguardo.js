// Stock snapshot, never a transfer or an adjustment of inventory.
function resguardoPlan(inventory,vials,unit,day){
 const items=[],review=[];
 const int=x=>x!==null&&x!==undefined&&x!==''&&Number.isSafeInteger(Number(x))&&Number(x)>=0;
 const uid=x=>String(x.unitId||x.unit_id||'');
 for(const x of inventory||[]){
  if(!x||x.deleted||x._deleted||uid(x)&&uid(x)!==unit)continue;
  const qty=Number(x.qty);if(!(qty>0))continue;
  const label=[x.vaccine||x.productName||x.name,x.brand].filter(Boolean).join(' · '),d=x.dosesPerVial;
  const open=(vials||[]).filter(v=>String(v.inventoryId)===String(x.id)&&(!uid(v)||uid(v)===unit)&&!['discarded','empty','closed','expired'].includes(String(v.status||'').toLowerCase()));
  const remaining=open.reduce((a,v)=>a+Number(v.remaining||0),0),net=qty-remaining,issues=[];
  if(x.active===false)issues.push('Lote inactivo');
  if(!x.lot||!label)issues.push('Identificación incompleta');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(x.expiry||'')||x.expiry<day)issues.push('Caducidad vencida o no documentada');
  if(!int(x.qty)||!int(d)||Number(d)<1||open.some(v=>!int(v.remaining))||net<0||net%Number(d)!==0)issues.push('Existencia no conciliada en frascos completos');
  if(/moderna|spikevax/i.test(label)&&Number(x.doseUnitMl)!==0.25)issues.push('Unidad de stock Moderna por comprobar');
  const frascos=issues.length?null:net/Number(d);
  items.push({label:label+(issues.length?' · REVISAR':remaining>0?' · '+remaining+' unid. abiertas':''),lot:x.lot||'SIN LOTE',expiry:x.expiry||'',frascos,qty,remaining});
  review.push({label,lot:x.lot||'',expiry:x.expiry||'',qty:Number.isFinite(qty)?qty:'',perVial:d??'',open:remaining,frascos,issue:[...issues,...(remaining>0?['Remanente abierto: no incluido en frascos cerrados']:[])].join(' · ')});
 }
 return {items,review,day,pages:Math.max(1,Math.ceil(items.length/47))};
}
async function generateResguardo(template,plan,user){
 const z=await root.JSZip.loadAsync(template),get=async p=>parse(await z.file(p).async('string')),wb=await get('xl/workbook.xml'),rels=await get('xl/_rels/workbook.xml.rels'),ct=await get('[Content_Types].xml'),sheets=one(wb,S,'sheets'),defs=one(wb,S,'definedNames'),page=await z.file('xl/worksheets/sheet1.xml').async('string'),drawing=await z.file('xl/drawings/drawing1.xml').async('string'),dr=await z.file('xl/drawings/_rels/drawing1.xml.rels').async('string'),sr=await z.file('xl/worksheets/_rels/sheet1.xml.rels').async('string');
 const xsafe=d=>{if(!d.documentElement.getAttribute('xmlns:x'))d.documentElement.setAttribute('xmlns:x',S);return xml(d)};
 function add(n,name){const id='rResguardo'+n,s=make(wb,S,'x:sheet',{name,sheetId:n});s.setAttributeNS(R,'r:id',id);sheets.append(s);rels.documentElement.append(make(rels,REL,'Relationship',{Id:id,Type:R+'/worksheet',Target:'worksheets/sheet'+n+'.xml'}));ct.documentElement.append(make(ct,CT,'Override',{PartName:'/xl/worksheets/sheet'+n+'.xml',ContentType:'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml'}));}
 for(let i=0;i<plan.pages;i++){const n=i+1,name='Resguardo '+n,doc=parse(page),{cell}=prepareSheet(doc);
  cell('A2',user.institutionName||'');cell('A3',user.jurisdictionName||'');cell('B7',user.unitName||'');cell('E7','FECHA: '+plan.day.split('-').reverse().join('/'));
  plan.items.slice(i*47,n*47).forEach((v,j)=>{const r=j+9;cell('A'+r,v.label);cell('C'+r,v.lot);cell('D'+r,v.expiry.split('-').reverse().join('/'));cell('F'+r,v.frascos===null?'REVISAR':v.frascos)});
  z.file('xl/worksheets/sheet'+n+'.xml',xsafe(doc));if(n===1)continue;add(n,name);
  const dn=make(wb,S,'x:definedName',{name:'_xlnm.Print_Area',localSheetId:i});dn.textContent="'"+name+"'!$A$1:$I$82";defs.append(dn);
  ct.documentElement.append(make(ct,CT,'Override',{PartName:'/xl/drawings/drawing'+n+'.xml',ContentType:'application/vnd.openxmlformats-officedocument.drawing+xml'}));
  const rel=parse(sr);one(rel,REL,'Relationship').setAttribute('Target','/xl/drawings/drawing'+n+'.xml');z.file('xl/worksheets/_rels/sheet'+n+'.xml.rels',xml(rel));z.file('xl/drawings/drawing'+n+'.xml',drawing);z.file('xl/drawings/_rels/drawing'+n+'.xml.rels',dr);
 }
 const n=plan.pages+1;add(n,'Conciliación de stock');
 const audit=parse('<x:worksheet xmlns:x="'+S+'"><x:sheetData/></x:worksheet>'),{cell}=prepareSheet(audit);
 cell('A1','Inventario al '+plan.day+' '+(plan.capturedAt||'')+' · comprobar físicamente antes de entregar; no descuenta stock.');
 ['Biológico','Lote','Caducidad','Existencia (unidades)','Unidades por frasco','Remanente abierto','Frascos cerrados incluidos','Observaciones'].forEach((x,i)=>cell(String.fromCharCode(65+i)+'2',x));
 plan.review.forEach((v,j)=>[v.label,v.lot,v.expiry,v.qty,v.perVial,v.open,v.frascos,v.issue].forEach((x,i)=>cell(String.fromCharCode(65+i)+(j+3),x)));
 z.file('xl/worksheets/sheet'+n+'.xml',xml(audit));z.file('xl/workbook.xml',xsafe(wb));z.file('xl/_rels/workbook.xml.rels',xml(rels));z.file('[Content_Types].xml',xml(ct));
 return z.generateAsync({type:'uint8array',compression:'DEFLATE'});
}
function currentResguardo(unit,day){const live=root.data;if(!live||!Array.isArray(live.inventory))throw Error('Inventario no disponible');const plan=resguardoPlan(live.inventory,live.openVials,unit,day);plan.capturedAt=new Date().toLocaleString('es-MX',{timeZone:'America/Mexico_City'});return plan}
function injectResguardo(){
 const host=document.querySelector('.vat55-actions')||document.getElementById('iList')?.parentElement;
 if(!host||!root.VATOfficialFinal?.reportAllowed?.()||!root.VATIdentity?.allowed?.('inventory')||document.getElementById('vatResguardo'))return;
 const b=document.createElement('button');b.type='button';b.id='vatResguardo';b.className='btn secondary';b.textContent='Descargar vale de resguardo (Excel)';
 b.onclick=async()=>{b.disabled=true;try{
  const f=root.VATOfficialFinal,unit=f.unitId(),u=root.VATIdentity.current();if(!f.reportAllowed()||!root.VATIdentity.allowed('inventory'))throw Error('Sesión no autorizada');
  const cfg=(root.data.coldChainConfigs||[]).find(c=>String(c.unitId)===unit)||{},i=cfg.identity||cfg.unitIdentity||{},user={unitName:u.unitName||i.unitName||cfg.unitName||'',institutionName:u.institutionName||i.institutionName||'',jurisdictionName:u.jurisdictionName||i.jurisdictionName||''};
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const r=await fetch('assets/templates/vale_resguardo.xlsx',{cache:'no-store'});if(!r.ok)throw Error('Plantilla no disponible');const template=await r.arrayBuffer();
  if(!f.reportAllowed()||unit!==f.unitId()||!root.VATIdentity.allowed('inventory'))throw Error('Cambió la sesión');
  const plan=currentResguardo(unit,day);
  if(!plan.items.length&&!plan.review.length)throw Error('No hay existencias en el inventario de esta unidad.');
  if(!confirm('Se incluirán '+plan.items.length+' lotes con existencia positiva. '+plan.review.filter(x=>x.issue).length+' lotes requieren revisión. Comprueba las existencias físicamente; descargar no registra traslado. ¿Continuar?'))return;
  const bytes=await generateResguardo(template,plan,user);
  const latest=currentResguardo(unit,day);if(JSON.stringify(latest.items)!==JSON.stringify(plan.items)||JSON.stringify(latest.review)!==JSON.stringify(plan.review))throw Error('El inventario cambió durante la descarga. Vuelve a descargar para obtener el corte vigente.');
  if(!f.reportAllowed()||unit!==f.unitId()||!root.VATIdentity.allowed('inventory'))throw Error('Cambió la sesión');
  download(bytes,'Vale_resguardo_'+day+'_'+new Date().toISOString().slice(11,19).replaceAll(':','')+(plan.review.some(x=>x.issue)?'_REVISION':'')+'.xlsx');
 }catch(e){alert('No se pudo generar el vale: '+e.message)}finally{b.disabled=false}};
 host.prepend(b);
}
