"""Integrate the frozen historical/evidence panels into the native candidate."""
from pathlib import Path
MODULES=('module-108-vat-historical-clinical.js','module-109-vat-lifetime-clinical.js','module-110-vat-history-production.js')
def once(s,a,b):
 if s.count(a)!=1:raise ValueError('History anchor mismatch '+a[:100])
 return s.replace(a,b,1)
def patch(out):
 out=Path(out)/'js/modules'
 beta=Path(__file__).resolve().parent.parent/'beta'
 for src,dst in zip(('historical-clinical.js','lifetime-clinical.js'),MODULES): (out/dst).write_bytes((beta/src).read_bytes())
 s=(beta/'history.js').read_text()
 s=once(s,'const today=()=>window.isoToday?.()||new Date().toISOString().slice(0,10);','const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};')
 a=s.index(' const portal=');b=s.index(' const seen=',a)
 s=s[:a]+''' const ids=new Set([p.id,p.canonicalPatientId,p.globalPatientId].filter(x=>x!=null&&x!=="").map(String));if(p.canonicalPatientId)ids.add("gref-"+p.canonicalPatientId);
 const all=source??(window.data?.vaccinations||[]);
'''+s[b:]
 a=s.index('  // Patient-scoped');b=s.index('  const id=',a)
 s=s[:a]+'''  // Do not accept name-only or unscoped portal records, or conflicting identity.
  if(!matched)return false;
  const canonical=a.canonicalPatientId||a.patientCanonicalId,global=a.globalPatientId||a.global_patient_key;
  if(canonical&&p.canonicalPatientId&&String(canonical)!==String(p.canonicalPatientId))return false;
  if(global&&p.globalPatientId&&String(global)!==String(p.globalPatientId))return false;
'''+s[b:]
 s=once(s,'(!a.expiry||a.expiry>=a.date)','(!a.expiry||validDate(a.expiry)&&a.expiry>=a.date)')
 s=once(s,'function fingerprint(apps){return JSON.stringify(apps.map(a=>[a._syncId||a.recordId||a.id||null,a.date,a.vaccine||a.vaccine_code,a.dose||a.dose_code,a.lot,a.expiry,a.clinicalSafety?.status]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));}', '''function fingerprint(apps,p){return JSON.stringify([p.birth,apps.map(a=>[a._syncId||a.recordId||a.id||null,a.date,a.vaccine||a.vaccine_code,a.dose||a.dose_code,a.lot,a.expiry,a.clinicalSafety?.status,a.productCode,a.product,a.presentation,a.antigenMcg,a.volumeMl]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))]);}
function authorized(p,write=false){
 const identity=window.VATIdentity,ctx=window.VATUnitContext,u=identity?.current?.(),unit=String(ctx?.currentUnit?.()||''),actor=String(u?.cloudAuthId||u?.userId||u?.id||'');
 if(!p||p.deleted||p._deleted||!u||!actor||!unit||!ctx?.ready?.()||String(ctx.identityUnit?.(u)||'')!==unit||!identity.allowed?.('patients')||!document.getElementById('app')||document.getElementById('app').classList.contains('hidden'))return null;
 if(write&&(!identity.allowed?.('vaccination')||p._globalReference||String(p.registeredUnitId||'')!==unit))return null;
 return {actor,unit,u};
}''')
 s=once(s,'last.fingerprint!==fingerprint(apps)','last.fingerprint!==fingerprint(apps,p)')
 a=s.index('async function saveReview(');b=s.index('const selected=',a)
 s=s[:a]+'''const busy=new Set();
async function saveReview(p,s,apps,status,source,confirmed){
 const ctx=authorized(p,true),live=patientById(p?.id),stage=stages(p?.birth).find(x=>x.key===s?.key&&!x.active);
 if(!ctx||live!==p||!stage||stage.start!==s.start||stage.end!==s.end||!Object.hasOwn(assessmentLabels,status)||!sources.includes(source)||!confirmed)return {ok:false,error:"No autorizado o faltan datos de la revisión."};
 const key=String(p.id);if(busy.has(key))return {ok:false,error:"Ya se está guardando la revisión."};
 const fresh=inStage(records(p),stage);if(fingerprint(fresh,p)!==fingerprint(apps,p))return {ok:false,error:"Cambió el historial. Vuelve a revisar."};
 const before=p.clinicalProfile,log=Array.isArray(before?.historicalReviews)?before.historicalReviews:[];
 const entry={stage:s.key,status,source,reviewer:String(ctx.u.name||ctx.u.fullName||ctx.u.full_name||"Profesional identificado"),userId:ctx.actor,unitId:ctx.unit,reviewedAt:new Date().toISOString(),fingerprint:fingerprint(fresh,p),reviewId:globalThis.crypto?.randomUUID?.()||Date.now()+"-"+Math.random()};
 if(typeof window.save!=="function")return {ok:false,error:"Guardado no disponible."};
 busy.add(key);p.clinicalProfile={...(before||{}),historicalReviews:[...log,entry]};
 try{
  let failure;try{if(window.save()===false)failure=Error("El guardado fue rechazado.")}catch(e){failure=e}
  let stored;try{stored=JSON.parse(localStorage.getItem("vat_v1_data")||"null")}catch(e){return {ok:false,error:"No se confirmó el guardado; revisa el expediente antes de repetir."}}
  if(stored?.patients?.find(x=>String(x.id)===key)?.clinicalProfile?.historicalReviews?.some(x=>x.reviewId===entry.reviewId))return {ok:true};
  if(before===undefined)delete p.clinicalProfile;else p.clinicalProfile=before;
  return {ok:false,error:String(failure?.message||"No se confirmó el guardado local.")};
 }finally{busy.delete(key)}
}
'''+s[b:]
 # Keep the original native clinical/card rendering byte-for-byte semantically intact.
 s=once(s,'function render(p,native,historyOpen=false,integralOpen=false){','function render(p,native,historyOpen=false,integralOpen=false,includeNative=true){')
 s=once(s,'const nativeCard=native({...p,__portalVaccinations:inStage(apps,active)});','const nativeCard=includeNative?native(p):"";')
 s=once(s,"+'</details>'+nativeCard+'</section>'","+'</details></section>'+nativeCard")
 s=s.replace('render(p,nativeRender,true,!!root.querySelector?.(".vat-integral-panel")?.open)','render(p,nativeRender,true,!!root.querySelector?.(".vat-integral-panel")?.open,false)')
 s=once(s,'if(!p)return "";','if(!p)return "";\n if(!authorized(p))return native(p);')
 s=once(s,'assessmentView(p,stage,rows,true)','assessmentView(p,stage,rows,!!authorized(p,true))')
 s=once(s, """</details><button class="btn primary no-print" type="button" data-vat-history-capture="'+stage.key+'">Registrar antecedentes de esta etapa</button>':"")""", """</details>'+(authorized(p,true)?'<button class="btn primary no-print" type="button" data-vat-history-capture="'+stage.key+'">Registrar antecedentes de esta etapa</button>':'<p class="muted">Consulta de antecedentes; la edición requiere autorización de la unidad.</p>'):"")""")
 # Keep stage status on collapsed header: separate professional declaration from calculation.
 s=once(s,'const historyBody=', '''const review=childhood?assessment(p,childhood,inStage(apps,childhood)):null;
 const headline=review&&!review.stale?assessmentLabels[review.status]||"Revisión registrada":auditLabel;
 const historyBody=''')
 s=once(s,'esc(auditLabel)+\'</summary>','esc(headline)+\'</summary>')
 # No medical directives from the history panel until clinical review; keep the exact BETA evaluation and show documentary findings.
 s=once(s,'(e.recommendations.length?','(false&&e.recommendations.length?')
 s=once(s,'<h4>Valoración según edad actual</h4><ul>\'+e.current.map(g=>\'<li><b>\'+esc(g.label)+\':</b> \'+esc(g.detail)+\'</li>\').join("")+\'</ul>', '<h4>Revisión de rezagos</h4><p>Los registros faltantes o inciertos requieren verificar la cartilla y el motor vigente; no constituyen indicación automática de aplicación.</p>')
 # Use native navigation/hydration, not a replacement route.
 s=once(s,'function openCapture(p,s){','async function openCapture(p,s){\n if(!authorized(p,true)||!s||s.active)return;')
 s=once(s,'if(typeof window.quick!=="function")return;window.quick("vaccination");','if(typeof window.vatOpenVaccinationFor!=="function")return;await window.vatOpenVaccinationFor(p.id);')
 s=once(s,'if(done)return;const sel=', 'if(done||!authorized(p,true))return;const sel=')
 s=once(s,'if(sel.value!==id){sel.value=id;sel.dispatchEvent(new Event("change",{bubbles:true}));}','if(sel.value!==id)return;')
 s=once(s,'r.dataset.vatSource!=="quick"&&!r.querySelector(".m65-vaccine")?.value','r.dataset.vatSource!=="quick"&&r.dataset.vatManualPlaceholder!=="1"&&!r.querySelector(".m65-vaccine")?.value')
 s=once(s,'if(!row){window.vatV165AddRow?.();row=[...document.querySelectorAll("#vatV165Rows .vat-v165-row")].filter(r=>r.dataset.vatSource!=="quick").at(-1);}', 'if(!row){row=window.vatV165AddRow?.();}')

 s=once(s,'prepare();setTimeout(prepare,150);setTimeout(prepare,500);','for(let i=0;i<30&&!done;i++){prepare();if(!done)await new Promise(r=>setTimeout(r,100));}if(!done)alert("No se pudo preparar la etapa. Abre el expediente y vuelve a intentar.");')
 s=once(s,'if(!p)return;\n  if(btn.dataset','if(!p||!authorized(p))return;\n  if(btn.dataset')
 s=once(s,'else if(btn.dataset.vatHistoryReview){','else if(btn.dataset.vatHistoryReview){\n   if(!authorized(p,true))return;')
 s=once(s,'if(s)openCapture(p,s);','if(s&&authorized(p,true))openCapture(p,s).catch(()=>alert("No se pudo preparar el antecedente."));')
 # Unique names avoid collisions with older suggestion/history CSS and selectors.
 s=s.replace('vat-history-panel','vat-stage-history-panel').replace('vat-integral-panel','vat-stage-integral-panel')
 s=s.replace('<div class="row no-print" style="flex-wrap:wrap;gap:6px;margin:10px 0">','<div class="vat-stage-controls no-print" style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0">')
 s=once(s,'if(!authorized(p))return native(p);','if(!authorized(p))return includeNative?native(p):"";')
 # Preserve a user-opened accordion during a native redraw, including if the
 # old DOM was removed before vatIntelligentCard() is called. Reset on departure.
 s=once(s,'nativeRender=host;window.vatIntelligentCard=function(p){return render(p,nativeRender)};',"""nativeRender=host;
 let active=null;
 const keyFor=p=>{const a=authorized(p);return a?JSON.stringify([a.unit,a.actor,String(p.id)]):null};
 function stateFor(p){const key=keyFor(p);if(!key){active=null;return null}if(active?.key!==key){active={key,patientId:String(p.id),historyOpen:false,integralOpen:false};selected.delete(String(p.id))}return active}
 window.vatIntelligentCard=function(p){const state=stateFor(p);return render(p,nativeRender,!!state?.historyOpen,!!state?.integralOpen)};
 const previousRecord=window.patientRecord;
 if(typeof previousRecord==="function")window.patientRecord=function(id){const p=patientById(id),key=keyFor(p),old=document.querySelector('#view .vat-history-root');if(!old||old.dataset.patientId!==String(id)||active?.key!==key)active=null;return previousRecord.apply(this,arguments)};
 const view=document.getElementById('view');
 if(view&&typeof MutationObserver==='function')new MutationObserver(()=>{if(active&&!view.querySelector('.smart-record,.vat-history-root'))active=null}).observe(view,{childList:true,subtree:true});
 // Handle summaries directly so the state survives a synchronous redraw; nested
 // professional-review details remain native and independent.
 document.addEventListener('click',e=>{
  const summary=e.target.closest?.('.vat-history-root > details > summary'),panel=summary?.parentElement,root=panel?.parentElement;
  if(!root||!panel.matches('.vat-stage-history-panel,.vat-stage-integral-panel'))return;
  const p=patientById(root.dataset.patientId),state=stateFor(p);if(!state)return;
  e.preventDefault();const open=!panel.open;panel.open=open;
  if(panel.classList.contains('vat-stage-history-panel'))state.historyOpen=open;else state.integralOpen=open;
 },true);
 document.addEventListener('toggle',e=>{
  const panel=e.target;if(!panel?.isConnected||!panel.matches?.('.vat-history-root > details.vat-stage-history-panel,.vat-history-root > details.vat-stage-integral-panel'))return;
  const p=patientById(panel.parentElement.dataset.patientId);if(!p||active?.key!==keyFor(p))return;
  if(panel.classList.contains('vat-stage-history-panel'))active.historyOpen=panel.open;else active.integralOpen=panel.open;
 },true);""")
 s=once(s,'if(btn.dataset.vatHistoryStage){selected.set(String(p.id),btn.dataset.vatHistoryStage);root.outerHTML=render(p,nativeRender,true,!!root.querySelector?.(".vat-stage-integral-panel")?.open,false);window.VATLifeCourseCartillas?.bindVisible?.();window.vatCScheduleFit?.();}',"""if(btn.dataset.vatHistoryStage){if(!stages(p.birth).some(s=>s.key===btn.dataset.vatHistoryStage))return;const state=stateFor(p);if(!state)return;state.historyOpen=true;selected.set(String(p.id),btn.dataset.vatHistoryStage);root.outerHTML=render(p,nativeRender,true,state.integralOpen,false);}""")
 s=once(s,'if(r.ok){root.outerHTML=render(p,nativeRender,true,!!root.querySelector?.(".vat-stage-integral-panel")?.open,false);}',"""if(r.ok){const live=[...document.querySelectorAll('#view .vat-history-root')].find(x=>x.dataset.patientId===String(p.id));if(live&&authorized(p)&&active?.key===keyFor(p)){active.historyOpen=true;live.outerHTML=render(p,nativeRender,true,active.integralOpen,false);}}""")
 s=once(s,'window.VATBetaHistory={records,stages,inStage,childhoodSummary,assessment,saveReview,render,install};','window.VATBetaHistory={records,stages,inStage,childhoodSummary,assessment,saveReview,render,install,authorized};')
 (out/MODULES[2]).write_text(s)
 p=out/'module-72-vat-v1931651-clinical-safety-gate.js';s=p.read_text()
 s=once(s,"if(row.mode!=='current')return{ok:true,errors,warnings,vial:null};",'''const tag=row.row?.dataset||{};
 if(tag.vatHistoryStage||tag.vatHistoryStart){if(row.mode!=='history')errors.push({code:'HISTORY_MODE',message:'Esta fila corresponde a un antecedente, no a una aplicación actual.'});
 if(String(patient.id)!==String(tag.vatHistoryPatient)||!window.VATBetaHistory?.authorized?.(patient,true)||!window.VATBetaHistory.stages(patient.birth,today()).some(s=>!s.active&&s.start===tag.vatHistoryStart&&s.end===tag.vatHistoryEnd&&row.date>=s.start&&row.date<s.end))errors.push({code:'HISTORY_STAGE_RANGE',message:'La fecha o paciente no corresponde a la etapa histórica autorizada.'});}
 if(row.mode==='history'){if(!validDay(row.date)||row.date>today()||row.date<patient.birth)errors.push({code:'HISTORY_FUTURE_DATE',message:'Fecha de antecedente inválida.'});return{ok:!errors.length,errors,warnings,vial:null};}
 if(row.mode!=='current')return{ok:false,errors:[{code:'MODE',message:'Tipo de registro inválido.'}],warnings,vial:null};''')
 s=once(s,"status:'AUTHORIZED',checkedAt:", "status:x.mode==='history'?(x.expiry&&(!validDay(x.expiry)||x.expiry<x.date)?'REVIEW_REQUIRED':'DOCUMENTED'):'AUTHORIZED',checkedAt:")
 s=once(s,"inventoryUnitsConsumed:plan.result.units||1,","inventoryUnitsConsumed:x.mode==='history'?0:(plan.result.units||1),")
 p.write_text(s)
