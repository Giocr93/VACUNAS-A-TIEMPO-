from pathlib import Path
CHANGED=('module-01.js','module-61-vat-v193155-official-formats-final.js','module-85-vat-v232-flow-audit-fixes.js','module-84-vat-v231-superadmin-multiunit.js')
def patch(out):
 p=Path(out)/'js/modules'
 def edit(n,fn):
  f=p/n; f.write_text(fn(f.read_text()))
 def official(s):
  a=s.index('function appliedHere(v)');b=s.index('function age(',a)
  s=s[:a]+'''function recordCategory(v){
 if(!v||v._globalHistoryReference||v._globalReference||v.readOnlyGlobal||v.deleted||v._deleted||v.cancelled||v.canceled||v.active===false)return 'excluded';
 const type=norm([v.recordType,v.record_type,v.registrationType,v.registration_type,v.type].filter(Boolean).join(' ')),source=norm(v.source),origin=norm(v.origin),status=norm(v.clinicalSafety?.status||v.status);
 if(/CANCEL|RECHAZ|INVALID|VOID|REJECT/.test(status))return 'excluded';
 if(/HISTOR|ANTECEDENTE|CARTILLA|OTRA INSTITUCION|EXTERNA/.test(type+' '+source)||/^(OUTSIDE|EXTERNAL|FUERA)$/.test(origin))return 'history';
 if(/REVIEW REQUIRED|PENDIENTE/.test(status))return 'review';
 return /APLICADA HOY|APLICADA EN UNIDAD|CURRENT|CONSULTA/.test(type+' '+source)||v.inventoryDiscounted===true||v.appliedHere===true?'application':'review';
}
function appliedHere(v){return recordCategory(v)==='application'}
function captureDay(v){const raw=String(v.capturedAt||v.recordedAt||v.createdAt||v.created_at||'');if(!raw)return '';const x=new Date(raw);if(raw.length===10)return validCut(raw)?raw:'';if(!Number.isFinite(+x))return '';const d=localDate(x);return validCut(d)?d:''}
function registeredActor(v){return String(v.appliedByName||v.vaccinator||v.vaccinatorName||v.createdByName||'No registrado')}
function statsRows(from='',to='',vaccinator='',route='monthlySummary'){
 const empty={allowed:false,applications:[],antecedents:[],pending:[],undatedAntecedents:0};
 if(!['monthlySummary','reports','dashboard'].includes(route)||!unitId()||!window.VATIdentity?.allowed?.(route)||!document.getElementById('app')||document.getElementById('app').classList.contains('hidden'))return empty;
 const unit=unitId(),r={...empty,allowed:true},inRange=d=>validCut(d)&&(!from||d>=from)&&(!to||d<=to);
 for(const v of window.data?.vaccinations||[]){const kind=recordCategory(v);if(kind==='excluded'||vaccinator&&registeredActor(v)!==vaccinator)continue;
 const u=applicationUnit(v),captured=captureDay(v),day=String(v.date||'').slice(0,10),date=kind==='history'?captured:day;
 if(u&&u!==unit)continue;
 if(kind==='history'&&!captured){if(u===unit)r.undatedAntecedents++;continue}
 if(!inRange(date))continue;
 if(!u||kind==='review'){r.pending.push(v);continue}
 if(kind==='history')r.antecedents.push(v);else r.applications.push(v)
 }
 return r
}
'''+s[b:]
  return s.replace('reportAllowed,dailyAllowed,','reportAllowed,statsRows,recordCategory,captureDay,registeredActor,dailyAllowed,')
 edit(CHANGED[1],official)
 def core(s):
  # All dashboard variants count only confirmed applications, not clinical history.
  for k in ('d','today'):
   s=s.replace('data.vaccinations.filter(x=>x.date==='+k+')','window.VATOfficialFinal?.statsRows('+k+','+k+',\'\',\'dashboard\').applications||[]')
  s=s.replace('data.vaccinations.filter(x=>monthKey(x.date)===month)',"vatMonthlyData(month,'','dashboard').applications")
  s=s.replace('data.vaccinations.filter(x=>vatMonthKey(x.date)===month).length',"vatMonthlyData(month,'','dashboard').applications.length")
  a=s.index('function vatMonthlyData(');b=s.index('function monthlySummary()',a)
  s=s[:a]+'''function vatMonthlyData(month,vaccinator='',route='monthlySummary'){
  const [y,m]=String(month).split('-').map(Number),end=month+'-'+String(new Date(y,m,0).getDate()).padStart(2,'0');
  const stats=window.VATOfficialFinal.statsRows(month+'-01',end,vaccinator,route),{applications,antecedents}=stats;
  const appointments=data.appointments.filter(x=>vatMonthKey(x.date)===month),patients=data.patients.filter(x=>vatMonthKey(x.createdAt||'')===month);
  const byVaccine={},byDay={},byVaccinator={},historyByVaccine={},historyByDay={},historyByStaff={};
  const add=(dict,key)=>{dict[key]=(dict[key]||0)+1},key=v=>(v.vaccine||'Sin especificar')+'|||'+(v.dose||'No especificada'),actor=window.VATOfficialFinal.registeredActor;
  for(const v of applications){add(byVaccine,key(v));add(byDay,String(v.date).slice(0,10));add(byVaccinator,actor(v))}
  for(const v of antecedents){add(historyByVaccine,key(v));add(historyByDay,window.VATOfficialFinal.captureDay(v));add(historyByStaff,actor(v))}
  const statuses={};appointments.forEach(x=>add(statuses,x.status||'Programada'));
  return {...stats,appointments,patients,byVaccine,byDay,byVaccinator,historyByVaccine,historyByDay,historyByStaff,statuses};
}
'''+s[b:]
  s=s.replace("const vaccinators=[...new Set(data.vaccinations.map(x=>x.vaccinator).filter(Boolean))]","const stats=window.VATOfficialFinal.statsRows(),vaccinators=[...new Set([...stats.applications,...stats.antecedents].map(window.VATOfficialFinal.registeredActor))]")
  s=s.replace('<span>Dosis registradas</span><b>${totalDoses}</b>','<span>Dosis aplicadas en la unidad</span><b>${totalDoses}</b></div><div class="card stat"><span>Antecedentes capturados</span><b>${m.antecedents.length}</b>')
  s=s.replace('Aplicaciones por biológico y dosis</h3>','Aplicaciones por biológico y dosis</h3>')
  old='Este concentrado se genera con los registros guardados en el sistema. Revisa las aplicaciones importadas desde cartillas y los datos incompletos antes del cierre mensual.'
  new='Solo cuentan las dosis aplicadas en la unidad en su fecha de aplicación. Los antecedentes se cuentan aparte por fecha de captura. Registros pendientes de clasificación o unidad en el periodo: ${m.pending.length}. Antecedentes sin fecha de captura (histórico disponible): ${m.undatedAntecedents}. No se suman a ningún mes.'
  s=s.replace(old,new)
  a=s.index('function renderMonthlySummary()');b=s.index('function exportMonthlySummaryCSV()',a)
  chunk=s[a:b];chunk=chunk.replace('<div class="notice section">','<div class="section"><h3>Antecedentes capturados por biológico y dosis</h3><div class="tablewrap"><table class="table"><tr><th>Biológico</th><th>Dosis</th><th>Capturados</th></tr>${Object.entries(m.historyByVaccine).sort(([a],[b])=>a.localeCompare(b,"es")).map(([k,n])=>{const [v,d]=k.split("|||");return`<tr><td>${esc(v)}</td><td>${esc(d)}</td><td>${n}</td></tr>`}).join("")||\'<tr><td colspan="3">Sin antecedentes capturados.</td></tr>\'}</table></div><h3>Antecedentes por fecha de captura</h3><table class="table"><tr><th>Fecha</th><th>Capturados</th></tr>${Object.entries(m.historyByDay).sort().map(([d,n])=>`<tr><td>${formatDateMX(d)}</td><td>${n}</td></tr>`).join("")}</table><h3>Antecedentes por capturista registrado</h3><table class="table"><tr><th>Responsable</th><th>Capturados</th></tr>${Object.entries(m.historyByStaff).map(([n,c])=>`<tr><td>${esc(n)}</td><td>${c}</td></tr>`).join("")}</table></div><div class="notice section">')
  s=s[:a]+chunk+s[b:]
  s=s.replace("['Dosis registradas',m.applications.length]","['Dosis aplicadas en la unidad',m.applications.length],['Antecedentes capturados (fecha de captura)',m.antecedents.length],['Pendientes excluidos',m.pending.length],['Antecedentes sin fecha de captura (histórico)',m.undatedAntecedents]")
  s=s.replace("[],['APLICACIONES'],","[],['APLICACIONES EN LA UNIDAD'],")
  s=s.replace("  rows.push([],['CITAS']","  rows.push([],['ANTECEDENTES CAPTURADOS (NO SON APLICACIONES)'],['Fecha de captura','Fecha histórica','Paciente','Biológico','Dosis','Capturista']);m.antecedents.forEach(x=>rows.push([window.VATOfficialFinal.captureDay(x),x.date,x.patient,x.vaccine,x.dose,window.VATOfficialFinal.registeredActor(x)]));\n  rows.push([],['CITAS']")
  s=s.replace("version:'1.4.7',month,generatedAt:", "version:'2.3.4.54',statisticsVersion:2,month,generatedAt:")
  s=s.replace('applications:m.applications,appointments:', 'applications:m.applications,antecedents:m.antecedents,pendingCount:m.pending.length,appointments:')
  s=s.replace('m.applications.some(x=>x.patientId===p.id)||m.appointments', '[...m.applications,...m.antecedents].some(x=>x.patientId===p.id)||m.appointments')
  s=s.replace("const month=msMonth.value,m=vatMonthlyData(month,'');if(!confirm","const month=msMonth.value,m=vatMonthlyData(month,'');if(!m.allowed){alert('Unidad o sesión no autorizada.');return}if(!confirm")
  s=s.replace('con ${m.applications.length} aplicaciones registradas?', 'con ${m.applications.length} dosis aplicadas en la unidad y ${m.antecedents.length} antecedentes separados?')
  s=s.replace("const snapshot={id:Date.now(),month,closedAt:","const snapshot={id:Date.now(),month,statisticsVersion:2,antecedents:m.antecedents.length,pending:m.pending.length,closedAt:")
  s=s.replace('<th>Aplicaciones</th><th>Pacientes</th><th>Citas</th><th>Control</th>','<th>Aplicadas</th><th>Antecedentes</th><th>Pacientes</th><th>Citas</th><th>Control</th>')
  s=s.replace('<td>${x.applications}</td><td>${x.patients}</td>', '<td>${x.statisticsVersion===2?x.applications:"Revisar cierre anterior ("+x.applications+")"}</td><td>${x.statisticsVersion===2?x.antecedents:"No separado"}</td><td>${x.statisticsVersion===2?x.patients:"No verificado"}</td>')
  # General report and filtered CSV share the same classification. Clinical record exports still preserve history, labeled.
  a=s.index('function filteredVaccinations()');b=s.index('function filteredAppointments()',a)
  s=s[:a]+'''function filteredStatistics(){const from=document.getElementById('rFrom')?.value||'',to=document.getElementById('rTo')?.value||'';return window.VATOfficialFinal.statsRows(from,to,'','reports')}
function filteredVaccinations(){return filteredStatistics().applications}
'''+s[b:]
  s=s.replace('const vacc=filteredVaccinations(),apps=filteredAppointments(),by={};','const stats=filteredStatistics(),vacc=stats.applications,apps=filteredAppointments(),by={};')
  s=s.replace('<span>Aplicaciones</span><b>${vacc.length}</b>','<span>Dosis aplicadas en la unidad</span><b>${vacc.length}</b></div><div class="card stat"><span>Antecedentes capturados</span><b>${stats.antecedents.length}</b>')
  s=s.replace("...filteredVaccinations().map(x=>['Vacunación',x.date,x.patient,x.vaccine,x.lot])","...filteredVaccinations().map(x=>['Aplicada en unidad',x.date,x.patient,x.vaccine,x.lot]),...filteredStatistics().antecedents.map(x=>['Antecedente capturado',window.VATOfficialFinal.captureDay(x),x.patient,x.vaccine,x.lot])")
  s=s.replace("const stats=filteredStatistics(),vacc=stats.applications,apps=filteredAppointments(),by={};vacc.forEach(x=>by[x.vaccine]=(by[x.vaccine]||0)+1);","const stats=filteredStatistics(),vacc=stats.applications,apps=filteredAppointments(),by={},history={};vacc.forEach(x=>by[x.vaccine]=(by[x.vaccine]||0)+1);stats.antecedents.forEach(x=>history[x.vaccine]=(history[x.vaccine]||0)+1);")
  s=s.replace("No hay aplicaciones en el periodo seleccionado.</p>'}</div>`;", """No hay aplicaciones en el periodo seleccionado.</p>'}</div><div class="section"><h3>Antecedentes por biológico (fecha de captura)</h3><table class="table"><tr><th>Biológico</th><th>Capturados</th></tr>${Object.entries(history).map(([k,n])=>`<tr><td>${esc(k)}</td><td>${n}</td></tr>`).join('')}</table><p class="notice">Pendientes excluidos: ${stats.pending.length}. Antecedentes sin fecha de captura: ${stats.undatedAntecedents}.</p></div>`;""")
  # The legacy all-record export is an inventory of documentation, not a production count.
  s=s.replace("['Fecha','Paciente','Vacuna','Dosis','Lote','Vía','Sitio','Vacunador','Próxima cita','Observaciones'],...data.vaccinations.map(x=>[x.date,x.patient", "['Fecha de la vacuna','Tipo de registro','Fecha de captura','Paciente','Vacuna','Dosis','Lote','Vía','Sitio','Vacunador','Próxima cita','Observaciones'],...data.vaccinations.map(x=>[x.date,window.VATOfficialFinal?.recordCategory(x)||'Sin clasificar',window.VATOfficialFinal?.captureDay(x)||'',x.patient")
  # Dashboard counts are separate, same unit; not used in clinical evaluation.
  s=s.replace('<span>Vacunas aplicadas hoy</span><b>${todayV.length}</b><span class="metric-note">Registrar aplicación</span>','<span>Vacunas aplicadas hoy</span><b>${todayV.length}</b><span class="metric-note">Registrar aplicación</span>')
  s=s.replace('<div class="grid section"><div class="card stat clickable" onclick="quick(\'followUp\')">','<div class="grid section"><div class="card stat"><span>Dosis aplicadas este mes</span><b>${vatMonthlyData(vatCurrentMonth(),\'\',\'dashboard\').applications.length}</b></div><div class="card stat"><span>Antecedentes capturados este mes</span><b>${vatMonthlyData(vatCurrentMonth(),\'\',\'dashboard\').antecedents.length}</b></div><div class="card stat clickable" onclick="quick(\'followUp\')">')
  s=s.replace("function vatCurrentMonth(){return new Date().toISOString().slice(0,7)}","function vatCurrentMonth(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')}")
  return s
 edit(CHANGED[0],core)
 def audit(s):
  a=s.index('  let apps=(window.data?.vaccinations'); b=s.index('  apps.sort(',a)
  s=s[:a]+'''  let apps=vatMonthlyData(month,vaccinator).applications.filter(x=>same(x.vaccine||'Sin especificar',vaccine)&&same(x.dose||'No especificada',dose||''));
'''+s[b:]
  return s
 edit(CHANGED[2],audit)

 def multi(s):
  a=s.index('function historicalVaccination(');b=s.index('async function realVaccinations',a)
  s=s[:a]+"""function remoteCategory(p,unitId){const ids=[p.unitId,p.unit_id,p.appliedAtUnitId,p.applicationUnitId,p.appliedUnitId,p.applied_at_unit_id].filter(Boolean).map(String);if(ids.some(x=>x!==String(unitId)))return 'review';return window.VATOfficialFinal?.recordCategory(p)||'review'}
function remoteCapture(p){return window.VATOfficialFinal?.captureDay(p)||''}
"""+s[b:]
  s=s.replace('historical:historicalVaccination(p)','category:remoteCategory(p,unitId),capture_date:remoteCapture(p)').replace('historical:historicalVaccination(x)','category:remoteCategory(x,unitId),capture_date:remoteCapture(x)')
  s=s.replace("===monthKey&&!v.historical).length;", "===monthKey&&v.category==='application').length;const antecedents=unitVaccinations.filter(v=>v.capture_date?.slice(0,7)===monthKey&&v.category==='history').length;const pending=unitVaccinations.filter(v=>v.application_date?.slice(0,7)===monthKey&&v.category==='review').length;")
  s=s.replace('registeredHere,vaccines,lots,','registeredHere,vaccines,antecedents,pending,lots,').replace("x.historical?'Antecedente / histórica':(x.source||'Aplicada')","x.category==='history'?'Antecedente / histórica':x.category==='application'?'Aplicada en unidad':x.category==='excluded'?'Excluido':'Pendiente de clasificación'")
  s=s.replace('<span>Aplicaciones mes</span><b>${summary.vaccines}</b>','<span>Aplicadas en el mes</span><b>${summary.vaccines}</b>').replace('<div class="sa-stat"><span>Lotes con existencia</span>','<div class="sa-stat"><span>Antecedentes capturados en el mes</span><b>${summary.antecedents??0}</b><small>Registros pendientes del mes: ${summary.pending??0}. Conteo de registros disponibles.</small></div><div class="sa-stat"><span>Lotes con existencia</span>')
  return s
 edit(CHANGED[3],multi)
