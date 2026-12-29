// Native template export: numerical labels mark the exact temperature on the nearest grid row;
// the unrounded reading stays in the cell. The printable preview retains interpolated line geometry.
async function generateCold(template,plan){
 const z=await root.JSZip.loadAsync(template),read=async p=>parse(await z.file(p).async('string')),write=(p,d)=>{if(!d.documentElement.getAttribute('xmlns:x'))d.documentElement.setAttribute('xmlns:x',S);return z.file(p,xml(d))},meta=plan.meta||{},hdr='ENTIDAD FEDERATIVA: '+(meta.state||'')+'   JURISDICCIÓN: '+(meta.jurisdiction||'')+'   LOCALIDAD: '+(meta.locality||'');
 if(plan.kind==='h'){
  for(const i of [1,2]){const path='xl/worksheets/sheet'+i+'.xml',doc=await read(path),{cell}=prepareSheet(doc);
   for(const row of [...Array.from({length:17},(_,j)=>13+j),...Array.from({length:17},(_,j)=>59+j)])for(const c of ['C','D','E','F'])cell(c+row,null,{skipMerged:true});
   for(const row of [...Array.from({length:15},(_,j)=>13+j),...Array.from({length:16},(_,j)=>59+j)])for(const c of ['H','I','J','K','L','M'])cell(c+row,null,{skipMerged:true});
   cell('B7',hdr);cell('B54',hdr);cell('B8','UNIDAD DE SALUD: '+(meta.unit||''));cell('B55','UNIDAD DE SALUD: '+(meta.unit||''));cell('I8','FECHA: '+fmt(plan.day));cell(i===1?'G55':'H55','FECHA: '+fmt(plan.day));cell('B38','ELABORÓ: '+(meta.name||'')+' __________________');cell('B83','ELABORÓ: __________________');
   cell('H32',null);cell('H77',null); // do not assert the instrument until documented
   if(i===2){for(const g of plan.groups){if(!g.unknown)cell('C'+g.row,g.frascos);cell('D'+g.row,g.doses);cell('E'+g.row,g.lots.map(x=>x.lot).join(' / '));cell('F'+g.row,g.lots.map(x=>fmt(x.expiry)).filter(Boolean).join(' / '))}for(const p of plan.points){const c=['H','I','J','K','L','M'][['08:00','10:00','12:00','14:00','16:00','18:00'].indexOf(p.slot)];if(c)cell(c+(13+10-Math.round(p.val)),p.val)}}
   write(path,doc);
  }
  const wb=await read('xl/workbook.xml'),sheets=all(wb,S,'sheet');sheets[0].setAttribute('state','hidden');sheets[1].setAttribute('state','visible');for(const v of all(wb,S,'workbookView')){v.setAttribute('activeTab','1');v.setAttribute('firstSheet','1')}write('xl/workbook.xml',wb);
 }else if(plan.kind==='g'){
  const path='xl/worksheets/sheet1.xml',doc=await read(path),{cell}=prepareSheet(doc);
  cell('B7',hdr+'   UNIDAD: '+(meta.unit||''));cell('B8','UNIDAD REFRIGERANTE: '+(plan.fridge||'')+'   MES: '+plan.month);
  for(let w=0;w<6;w++){const days=plan.dates.filter((_,i)=>Math.floor((plan.offset+i)/7)===w);cell('B'+(19+13*w),days.length?'del: '+fmt(days[0]):'del:');cell('B'+(20+13*w),days.length?'al: '+fmt(days.at(-1)):'al:')}
  for(const p of plan.points){const row=14+p.week*13+10-Math.max(-1,Math.min(10,Math.round(p.val))),col=M.col(4+p.dow*6+p.slot);cell(col+row,p.val)}
  const e=plan.ev;[e.le0,e.one,e.normal,e.nine,e.lowHigh,e.lowNine,e.no,e.total].forEach((n,i)=>cell('J'+(93+i),n));cell('J101',e.pct+'%');
  if(plan.issues.length)cell('AA93','OBSERVACIONES: REVISAR '+[...new Set(plan.issues)].slice(0,3).join(' / '));
  write(path,doc);
 }else throw Error('Anexo no válido');
 return z.generateAsync({type:'uint8array',compression:'DEFLATE'});
}
