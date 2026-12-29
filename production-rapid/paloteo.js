// Report only recorded facts. No dosing recommendations or reconstruction from age.
const W=()=>root.VATWinterCapture;
const actor=v=>String(v.appliedById||v.vaccinatorId||v.nurseId||v.appliedByEmail||v.vaccinatorEmail||'').trim().toLowerCase();
const actorName=v=>v.appliedByName||v.vaccinator||v.appliedByEmail||'Sin vacunador identificado';
const riskRows={'VIH':31,'Diabetes mellitus':34,'Obesidad mórbida':37,'Cardiopatías':40,'EPOC':43,'Asma':43,'Cáncer':46,'Enfermedades cardiacas congénitas':49,'Consumo prolongado de salicilatos':49,'Insuficiencia renal':51,'Inmunosupresión adquirida':54,'Otro grupo':57};
function paloteoClass(v,p,day){
 const f=M.family(v.vaccine),a=M.age(p?.birth,day),sc=v.screening||{},g=sc.winterPrimary||'',groups=sc.winterRiskGroups||[],d=winterDose(v),b=sc.winterBrand||W().brand(v),raw=sc.winterVolumeMl??v.volumeMl??(String(v.volume||'').match(/^\s*(\d+(?:\.\d+)?)\s*mL\s*$/i)||[])[1],vol=Number(raw),out={f,a,g:g||W().unknown,brand:b,vol,row:0,reason:''};
 const fail=r=>({...out,reason:r});if(!a)return fail('Edad no documentada');if(!g||g===W().unknown)return fail('Grupo principal no documentado');
 const m=a.months,y=a.years,band=y<=9?0:y<=19?1:2;
 let row=0;
 if(f==='FLU'){
  if(m>=6&&m<=59){const bnd=Math.min(4,Math.floor(m/12));if(d==='1')row=14+bnd;if(d==='2'&&m>=7)row=19+bnd;if(d==='A'&&m>=18)row=24+Math.floor(m/12)-1;}
  else if(y>=60&&d==='A')row=28;
  else if(y>=5&&y<=59){if(g==='Embarazo')row=29;else if(g==='Personal de salud')row=30;else if(riskRows[g]&&!(riskRows[g]===49&&y>=20))row=riskRows[g]+band}
  if(!row)return fail('Edad, dosis o grupo sin fila exacta de influenza');
 }else if(f==='COVID'){
  if(!['Pfizer','Moderna'].includes(b))return fail('Marca sin columna oficial / no identificada');
  if(![0.25,0.3,0.5].includes(vol))return fail('Volumen sin equivalencia documentada en el formato');
  if(m>=6&&m<=59&&vol===0.25&&d==='1')row=63;
  else if(m>=6&&m<=59&&vol===0.25&&d==='2')row=64;
  else if(y>=60)row=67;
  else if(g==='Embarazo')row=68;
  else if(g==='Personal de salud')row=69;
  else if(W().risks.includes(g)&&g!=='Otro grupo'&&y>=5&&y<=59)row=y<=11?65:66;
  else if(g==='Otro grupo'||g===W().general&&m<60){if(m>=6&&m<=18)row=70;else if(m>=19&&m<=59)row=71;else if(y>=5&&y<=11)row=72;else if(y>=12&&y<=59)row=73}
  if(!row)return fail('Edad, dosis o grupo sin fila exacta de COVID');
 }
 return {...out,row};
}
function paloteoPlan(rows,patients,day){
 const cells={},issues={},stats={},people={},seen=new Set();let total=0,classified=0,flu=0,covid=0;const add=(k,n=1)=>cells[k]=(cells[k]||0)+n;
 for(const v of rows){if(!winterFamily(v)||String(v.date||'').slice(0,10)!==day||v.deleted||v._deleted||v.recordType==='history'||v._globalHistoryReference||v.readOnlyGlobal||v.clinicalSafety?.status==='REVIEW_REQUIRED')continue;
  const id=v._syncId||v.recordId||v.id;if(id!=null){if(seen.has(String(id)))continue;seen.add(String(id))}
  const f=M.family(v.vaccine),p=patients.find(p=>String(p.id)===String(v.patientId)),c=paloteoClass(v,p,day),uid=actor(v)||'unassigned',name=actorName(v),age=c.a?c.a.months<60?'0–4':c.a.years<=11?'5–11':c.a.years<=19?'12–19':c.a.years<=59?'20–59':'60+':'Sin edad';
  total++;people[uid]??={name,count:0};people[uid].count++;
  const sk=JSON.stringify([uid,name,f,c.f==='COVID'?c.brand:'Influenza',age,c.g]);stats[sk]=(stats[sk]||0)+1;
  if(!c.row||uid==='unassigned'){const reason=uid==='unassigned'?'Vacunador no identificado':c.reason;issues[reason]=(issues[reason]||0)+1;continue}
  classified++;if(c.f==='FLU'){add('I'+c.row);flu++}else{add((c.brand==='Moderna'?'H':'I')+c.row);add('J'+c.row);add(c.vol===0.3?'J75':'J74');covid++}
 }
 cells.J60=flu;return {day,cells,total,classified,issues,stats,people,flu,covid};
}
async function generatePaloteo(template,model,user){
 const z=await root.JSZip.loadAsync(template),path='xl/worksheets/sheet1.xml',doc=parse(await z.file(path).async('string')),{cell}=prepareSheet(doc);
 for(const [r,v] of Object.entries({B9:user.stateName,I9:user.localityName,B10:user.unitName,F10:user.municipalityName,I10:user.institutionName,B11:user.name,F11:user.jurisdictionName,I11:fmt(model.day)}))cell(r,v||'');
 for(let r=14;r<=59;r++){const n=model.cells['I'+r]||0;cell('I'+r,n);if(n)cell('H'+r,n<=15?Array.from({length:Math.floor(n/5)},()=> '||||/').join(' ')+(n%5?' '+'|'.repeat(n%5):''):String(n))}
 cell('J60',model.flu);for(let r=63;r<=73;r++)for(const c of ['H','I','J'])cell(c+r,model.cells[c+r]||0);for(const r of [74,75])cell('J'+r,model.cells['J'+r]||0);
 z.file(path,xml(doc));return {bytes:await z.generateAsync({type:'uint8array'})};
}
const canGlobal=()=>root.VATOfficialFinal?.reportAllowed?.()&&root.VATIdentity?.allowed?.('reports')&&['responsable','director','supervisor','administrador'].includes(root.VATIdentity.current()?.role);
let palScope='unit';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function palData(day){
 const R=root.VATOfficialFinal;if(!R?.reportAllowed())throw Error('Unidad o sesión no autorizada');
 const global=canGlobal(),all=R.appRows(day,!global).filter(winterFamily),users=new Map();for(const v of all)if(actor(v))users.set(actor(v),actorName(v));
 if(!global||palScope!=='unit'&&!users.has(palScope))palScope=global?'unit':'own';
 const selected=global&&palScope!=='unit'?all.filter(v=>actor(v)===palScope):all,model=paloteoPlan(selected,root.data?.patients||[],day);
 return {global,users,model,ambiguous:R.ambiguousRows(day,!global).filter(winterFamily).length};
}
function renderPaloteo(day){const {global,users,model,ambiguous}=palData(day),options=global?'<label>Vacunador <select onchange="VATRDAxlsx.setPalScope(this.value)"><option value="unit">Toda la unidad</option>'+[...users].map(([id,n])=>'<option value="'+esc(id)+'" '+(palScope===id?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label>':'<p>Mis aplicaciones</p>';
 const stats=Object.entries(model.stats).map(([key,n])=>JSON.parse(key).slice(1).concat(n)),issues=Object.entries(model.issues).map(([k,n])=>'<li>'+esc(k)+': '+n+'</li>').join('');
 return '<div class="card"><h3>Paloteo de temporada invernal</h3>'+options+'<p>Registros sincronizados disponibles · '+model.total+' aplicaciones · '+model.classified+' clasificadas · '+(model.total-model.classified)+' pendientes.</p><p>Influenza: '+model.flu+' · COVID: '+model.covid+' dosis clasificadas.</p>'+(ambiguous?'<p class="notice">'+ambiguous+' aplicaciones sin atribución completa; fuera del concentrado.</p>':'')+(issues?'<ul>'+issues+'</ul>':'')+'<button class="btn primary" onclick="VATRDAxlsx.downloadPaloteo()">Descargar Excel de paloteo</button><h4>Detalle por vacunador, vacuna, edad y grupo principal</h4><div style="overflow:auto"><table><thead><tr>'+['Vacunador','Vacuna','Marca','Edad (años)','Grupo principal','Dosis'].map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+stats.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></div>';
}
function setPalScope(v){palScope=v;root.VATOfficialFinal.render('paloteo')}
async function downloadPaloteo(){try{const day=document.getElementById('vatFormatDate')?.value||root.isoToday?.(),{model,global,users,ambiguous}=palData(day);if(!model.total){alert('No hay aplicaciones de temporada en el corte seleccionado.');return}if(model.total!==model.classified||ambiguous){alert('Hay aplicaciones pendientes de clasificación o atribución. Corrige antes de emitir el paloteo oficial.');return}const u=root.VATIdentity.current(),cfg=(root.data.coldChainConfigs||[]).find(c=>String(c.unitId)===root.VATOfficialFinal.unitId())||{},i=cfg.identity||cfg.unitIdentity||{},user={name:global?(palScope==='unit'?'Concentrado de unidad':users.get(palScope)):(u.name||u.fullName||''),unitName:u.unitName||i.unitName||cfg.unitName||'',institutionName:u.institutionName||i.institutionName||'',stateName:u.stateName||i.stateName||'',jurisdictionName:u.jurisdictionName||i.jurisdictionName||'',municipalityName:u.municipalityName||i.municipalityName||'',localityName:u.localityName||i.localityName||''};const r=await fetch('assets/templates/paloteo_invernal_2026_2027.xlsx');if(!r.ok)throw Error('Plantilla no disponible');const result=await generatePaloteo(await r.arrayBuffer(),model,user);download(result.bytes,'Paloteo_Invernal_'+day+'.xlsx')}catch(e){alert('No se generó el paloteo: '+e.message)}}
