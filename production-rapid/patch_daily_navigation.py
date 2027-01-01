from pathlib import Path
CHANGED=('module-01.js','module-02-vat-v165-script.js','module-22-vat-v1916-module-reorganization.js','module-61-vat-v193155-official-formats-final.js')
NEW='module-120-vat-daily-navigation.js'
def patch(out):
 p=Path(out)/'js/modules'
 def edit(name,fn):
  f=p/name;f.write_text(fn(f.read_text()))
 def core(s):
  s=s.replace("if(!unit||!u?.id||!c?.ready?.()", "if(!window.VATIdentity?.allowed?.('patients')||!window.VATIdentity?.allowed?.('qrCenter')||!unit||!u?.id||!c?.ready?.()")
  s=s.replace("if(value.startsWith('VAT3|')){","const eligible=p=>window.VATDailyNavigation?.localPatient(p,unit);\n if(value.startsWith('VAT-PATIENT|')){const folio=value.slice(12);const rows=data.patients.filter(p=>eligible(p)&&folio&&String(p.portalPatientCode||'')===folio);if(rows.length!==1)throw Error('Folio no disponible en esta unidad. Usa búsqueda nacional con autorización.');return rows[0]}\n if(value.startsWith('VAT3|')){")
  s=s.replace("!p._globalReference&&!p._globalHistoryReference);","eligible(p));",1)
  s=s.replace("!x._globalReference&&!x._globalHistoryReference&&String(x.id)===parts[1]","eligible(x)&&String(x.id)===parts[1]")
  start=s.index('function qrCenter(){');end=s.index('\nlet vatStaffQrStream',start)
  s=s[:start]+'''function vatQrReaderHtml(compact=false){
 const alternative=`<div class="field"><label for="qrManual">Código interno (opcional)</label><textarea id="qrManual" rows="2" placeholder="VAT3|… o VAT-PATIENT|…" onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();openManualQR()}"></textarea></div><button class="btn secondary" onclick="openManualQR()">Abrir código</button>`;
 return `<section class="card vat-qr-entry" id="vatQrRead"><h2>Leer QR</h2><p class="muted">Abre directamente el expediente autorizado del paciente.</p><div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn primary vat-qr-camera" type="button" onclick="startStaffQRScanner()"><svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M4 12h16"/><path d="M8 8h2v2H8zM14 14h2v2h-2z"/></svg> Escanear con cámara</button><label class="btn secondary" style="cursor:pointer">Cargar imagen<input id="qrImage" type="file" accept="image/*" onchange="scanQRImage(this)" style="display:none"></label></div>${compact?'<details class="vat-qr-alternative"><summary>Ingresar código manualmente</summary>'+alternative+'</details>':alternative}<p id="qrMsg" role="status"></p><canvas id="qrScanCanvas" class="hidden"></canvas></section>`;
}
function qrCenter(){
 view.innerHTML=vatQrReaderHtml()+`<details class="card" id="vatQrGenerate"><summary><b>Generar QR institucional</b></summary><p class="muted">Identificador local del expediente, no invitación a VAT Familias ni autorización de acceso nacional.</p><div class="field"><label>Paciente</label><select id="qrPatient"><option value="">Seleccione</option></select></div><button class="btn primary" onclick="openSelectedQR()">Generar QR interno</button></details>`;
 window.VATDailyNavigation?.fillQrPatients();
}
''' +s[end:]
  s=s.replace("const id=Number(document.getElementById('qrPatient').value);if(!id)","const id=document.getElementById('qrPatient').value;if(!id)")
  s=s.replace("const p=data.patients.find(x=>x.id===id);if(!p)return;const payload=patientQRPayload(p);","const p=data.patients.find(x=>String(x.id)===String(id));if(!p)return;id=p.id;const payload=patientQRPayload(p);")
  for name in ('downloadPatientQR','printPatientQR','copyQRToken'):
   s=s.replace(name+'(${id})',name+"(${esc(JSON.stringify(id))})")
  s=s.replace("stopStaffQRScanner();vatStaffQrStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});","stopStaffQRScanner();const scope=window.VATDailyNavigation?.qrContext();if(!scope||!msg?.isConnected)throw Error('El lector no está disponible para esta sesión.');const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});if(!scope||scope!==window.VATDailyNavigation?.qrContext()||!msg?.isConnected){stream.getTracks().forEach(t=>t.stop());return}vatStaffQrStream=stream;")
  s=s.replace("if(!vatStaffQrStream)return;try{let raw='';","if(!vatStaffQrStream)return;if(scope!==window.VATDailyNavigation?.qrContext()||!msg?.isConnected){stopStaffQRScanner();return}try{let raw='';")
  s=s.replace("setTimeout(()=>patientRecord(p.id),100);return","if(scope===window.VATDailyNavigation?.qrContext())patientRecord(p.id);return")
  s=s.replace("if(raw){const p=parsePatientQR(raw);","if(raw){if(!msg?.isConnected||scope!==window.VATDailyNavigation?.qrContext()){stopStaffQRScanner();return}const p=parsePatientQR(raw);")
  s=s.replace("const bitmap=await createImageBitmap(file);let raw='';","const bitmap=await (typeof createImageBitmap==='function'?createImageBitmap(file):new Promise((resolve,reject)=>{const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{URL.revokeObjectURL(url);resolve(img)};img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('Imagen no compatible'))};img.src=url}));let raw='';").replace("}finally{bitmap.close()}","}finally{bitmap.close?.()}")
  s=s.replace("const raw=await decodeQRV139(file);","const scope=window.VATDailyNavigation?.qrContext();if(!scope)throw Error('Sesión no autorizada.');const raw=await decodeQRV139(file);if(!msg.isConnected||scope!==window.VATDailyNavigation?.qrContext())return;").replace("setTimeout(()=>patientRecord(p.id),150);","patientRecord(p.id);")
  s=s.replace("const p=data.patients.find(x=>x.id===id);if(!p)return;const c=document.createElement('canvas');VATQR.draw(patientQRPayload(p),c,1200);","const p=data.patients.find(x=>String(x.id)===String(id));if(!p)return;const payload=patientQRPayload(p);if(!payload)return;const c=document.createElement('canvas');VATQR.draw(payload,c,1200);")
  return s
 edit(CHANGED[0],core)
 def vacc(s):
  a='<label>Paciente</label><select id="vatV165Patient"'
  s=s.replace(a,'<label for="vatPatientFilter">Buscar paciente</label><input id="vatPatientFilter" type="search" placeholder="Nombre, apellidos, CURP o folio" oninput="VATDailyNavigation.filterVaccination()"><label>Paciente</label><select id="vatV165Patient"')
  s=s.replace('(data.patients||[]).map(p=>`<option value="${p.id}">${esc(full(p))}</option>`).join(\'\')','(window.VATDailyNavigation?.sortedPatients()||data.patients||[]).map(p=>`<option value="${esc(p.id)}">${esc(full(p))}</option>`).join(\'\')',1)
  return s
 edit(CHANGED[1],vacc)
 def hub(s):
  s=s.replace("'universalSearch','qrCenter',","'universalSearch',").replace("qrCenter:'patients',","")
  s=s.replace("document.getElementById('title').textContent='Pacientes';","document.getElementById('title').textContent=mode==='qr'?'QR inteligente':'Pacientes';")
  s=s.replace("prepend(hubHeader('patients',mode));","if(mode==='qr'){document.getElementById('vatQrRead')?.insertAdjacentHTML('afterend',hubHeader('patients',mode));}else{prepend(hubHeader('patients',mode));if(window.VATDailyNavigation?.qrContext?.()&&typeof vatQrReaderHtml==='function')prepend(vatQrReaderHtml(true));}")
  s=s.replace("window.patients=function(){","window.qrCenter=function(){window.vatOpenPatientHub('qr')};\nwindow.patients=function(){")
  s=s.replace("`vatOpenPatientHub('${id}')`","`VATDailyNavigation.patientHub('${id}')`")
  s=s.replace('class="card vat-module-hub no-print"','class="card vat-module-hub no-print" data-vat-hub="${kind}" data-vat-hub-mode="${active}"')
  s=s.replace('.vat-module-hub{margin-bottom:14px}', '.vat-qr-entry{margin-bottom:14px}.vat-qr-camera{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px}.vat-qr-alternative{margin-top:10px}.vat-qr-entry #qrMsg:empty{display:none}.vat-module-hub{margin-bottom:14px}')
  return s
 edit(CHANGED[2],hub)
 def formats(s):
  s=s.replace("<button data-key=\"06p\"",'<button data-key="1a" class="btn secondary" onclick="vatRenderOfficialFormat(\'1a\')">Anexo 1A</button><button data-key="1b" class="btn secondary" onclick="vatRenderOfficialFormat(\'1b\')">Anexo 1B</button><button data-key="1c" class="btn secondary" onclick="vatRenderOfficialFormat(\'1c\')">Anexo 1C</button><button data-key="06p"',1)
  s=s.replace("window.show?.('dashboard')","window.show?.('vaccinatedToday')")
  a=s.index('function renderCenso(group){');b=s.index('/* ---------- Anexo H',a)
  s=s[:a]+"""function renderCenso(group){if(!reportAllowed())return '<div class="notice">Unidad o sesión no autorizada.</div>';
 const model=window.VATRDAmodel.plan(appRows(dateSel(),true),window.data?.patients||[],dateSel()),items=[...model.groups[group].values()],included=new Set(items.flatMap(it=>it.apps.map(a=>a.entry))),detail=model.detail.filter(e=>e.reportGroup===group&&!/temporada invernal/i.test(e.cn||''));
 return '<div class="notice no-print">Revisión de Anexo '+esc(group.toUpperCase())+' · '+items.length+' pacientes · '+included.size+' aplicaciones asignadas a celdas · '+detail.filter(e=>!included.has(e)).length+' sin asignar. Vista nominal del mismo modelo Excel; no reproduce la hoja impresa.</div><div style="overflow:auto"><table><thead><tr><th>Paciente</th><th>Biológico</th><th>Dosis</th><th>Lote</th><th>Caducidad</th><th>Estado / observaciones</th></tr></thead><tbody>'+detail.map(e=>'<tr>'+[e.patient,e.vaccine,e.dose,e.lot,e.expiry,(included.has(e)?'Incluida':'No incluida')+' · '+e.issues.join(' · ')].map(x=>'<td>'+esc(x||'')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}

"""+s[b:]
  s=s.replace("return '<div class=\"card\"><h3>Censo nominal de temporada invernal 2026-2027</h3>","return '<div class=\"card\"><h3>Censo nominal de temporada invernal 2026-2027</h3>") # detail appended by unified module
  return s
 edit(CHANGED[3],formats)
 (p/NEW).write_text(Path(__file__).with_name('daily-navigation.js').read_text())
