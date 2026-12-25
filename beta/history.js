(function(){
"use strict";
const esc=v=>String(v??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));
const norm=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(String(s))&&!isNaN(Date.parse(s))&&new Date(s+"T12:00:00Z").toISOString().slice(0,10)===s;
function anniversary(b,y){const d=new Date(b+"T12:00:00Z"),month=d.getUTCMonth();d.setUTCFullYear(d.getUTCFullYear()+y);if(d.getUTCMonth()!==month)d.setUTCDate(0);return d.toISOString().slice(0,10)}
function dayBefore(d){return new Date(Date.parse(d+"T12:00:00Z")-86400000).toISOString().slice(0,10)}
const today=()=>window.isoToday?.()||new Date().toISOString().slice(0,10);
function stages(b,on=today()){
 if(!validDate(b)||!validDate(on)||b>on)return [];
 return [["child","Niñez · 0–9 años",0,10],["adolescent","Adolescencia · 10–19 años",10,20],["adult","Adultez · 20–59 años",20,60],["older","60 años y más",60,null]].map(([key,label,a,z])=>({key,label,start:anniversary(b,a),end:z===null?null:anniversary(b,z)})).filter(s=>s.start<=on).map(s=>({...s,active:!s.end||on<s.end}));
}
function records(p,on=today(),source){
 if(!p||!validDate(p.birth))return [];
 const portal=Array.isArray(p.__portalVaccinations);
 const ids=new Set([p.id,p.canonicalPatientId,p.globalPatientId].filter(x=>x!=null&&x!=="").map(String));if(p.canonicalPatientId)ids.add("gref-"+p.canonicalPatientId);
 const all=source??(portal?p.__portalVaccinations:window.VAT?.getVaccinations?.()||window.data?.vaccinations||[]);
 const seen=new Set();
 return all.filter(a=>{
  if(!a||a.deleted||a._deleted||!validDate(a.date)||a.date<p.birth||a.date>on)return false;
  const matched=ids.has(String(a.patientId??""))||!!(p.canonicalPatientId&&String(a.canonicalPatientId||a.patientCanonicalId||"")===String(p.canonicalPatientId))||!!(p.globalPatientId&&String(a.globalPatientId||a.global_patient_key||"")===String(p.globalPatientId));
  // Patient-scoped server response with no assigned patientId may be accepted; never match by name.
  if(!matched&&!(portal&&!source&&!a.patientId&&!a.canonicalPatientId&&!a.globalPatientId&&!a.patientCanonicalId&&!a.global_patient_key))return false;
  const id=a._syncId||a.recordId||a.id;if(id!=null){if(seen.has(String(id)))return false;seen.add(String(id));}return true;
 }).sort((a,b)=>a.date.localeCompare(b.date));
}
const inStage=(apps,s)=>apps.filter(a=>a.date>=s.start&&(!s.end||a.date<s.end));
const reviewable=a=>a.clinicalSafety?.status!=="REVIEW_REQUIRED"&&(!a.expiry||a.expiry>=a.date);
function group(a){
 const v=norm(a.vaccine||a.vaccine_code||"");
 if(/hexavalente/.test(v))return "combined";
 if(/pentavalente/.test(v)&&!/rotavirus/.test(v))return "combined";
 if(/hepatitis[ -]*b|\bhep[ -]*b\b/.test(v))return "hb";
 if(/\bbcg\b|tuberculosis/.test(v))return "bcg";
 if(/rotavirus/.test(v))return "rota";
 if(/neumoc|\bpcv/.test(v))return "pcv";
 if(/\bsrp\b|triple viral/.test(v))return "srp";
 if(/\bdpt\b|triple bacteriana/.test(v))return "dpt";
 return "";
}
const GROUPS=[["bcg","BCG"],["hb","Hepatitis B"],["combined","Pentavalente / hexavalente"],["rota","Rotavirus"],["pcv","Neumocócica"],["srp","SRP"],["dpt","DPT"]];
function childhoodSummary(apps){
 const good=apps.filter(reviewable);
 const groups=GROUPS.map(([id,label])=>{
  const matches=good.filter(a=>group(a)===id||(id==="hb"&&/hexavalente/.test(norm(a.vaccine||a.vaccine_code))));
  return {id,label,count:new Set(matches.map(a=>a.date)).size};
 });
 const count=groups.filter(g=>g.count>0).length;
 return {groups,count,total:groups.length,percentage:Math.round(count/groups.length*100),needsReview:apps.length-good.length};
}
function ageLabel(b,d){let y=Number(d.slice(0,4))-Number(b.slice(0,4));if(anniversary(b,y)>d)y--;return y===0?"Menos de 1 año":y+" año"+(y===1?"":"s")}
function patientById(id){return (window.data?.patients||[]).find(p=>String(p.id)===String(id))}
function historicalAudit(p,apps,on=today()){return window.VATBetaHistoricalClinical?.evaluate(p,apps,on)||null;}
function auditHtml(e,detail=false){
 if(!e)return "";
 if(!e.supported)return '<div class="notice">'+esc(e.reason)+'</div>';
 const status=e.complete?"✓ Núcleo infantil documentado":e.percentage===null?"Porcentaje pendiente de verificar":"Documentación del núcleo infantil: "+e.percentage+"%";
 const metric=e.percentage===null?e.documented+" de "+e.total+" requisitos evaluables; faltan datos de uno o más esquemas.":e.documented+" de "+e.total+" requisitos documentados.";
 return '<div class="notice" style="margin:10px 0"><b style="color:'+(e.complete?"#137a49":"#8a5800")+'">'+esc(status)+'</b><p>'+esc(metric)+' · '+esc(e.cohort)+'</p><small>'+esc(e.scope)+' Este cálculo no certifica la cartilla completa ni autoriza aplicar dosis.</small>'+(detail?'<div style="overflow:auto"><table style="width:100%;min-width:460px"><thead><tr><th>Biológico</th><th>Documentado</th><th>Revisión</th></tr></thead><tbody>'+e.groups.map(g=>'<tr><td>'+esc(g.label)+'</td><td>'+g.documented+' / '+(g.target??"Por verificar")+'</td><td>'+esc(g.complete?"Documentado":g.uncertain?"Requiere revisión de producto/criterio":"Faltan registros")+(g.note?" · "+esc(g.note):"")+'</td></tr>').join("")+'</tbody></table></div>':'')+(e.recommendations.length?'<h4>Rezagos históricos · valoración según edad actual</h4><ul>'+e.recommendations.map(r=>'<li><b>'+esc(r.label)+':</b> '+esc(r.action)+'</li>').join("")+'</ul>':'')+'</div>';
}
function clinicalSummary(apps,s,p,on,allApps){
 if(s.key!=="child")return "";
 const evaluated=historicalAudit(p,allApps||apps,on);if(evaluated)return auditHtml(evaluated,true);
 const e=childhoodSummary(apps);
 const badge=e.count===0?"Sin antecedentes documentados":e.count===e.total?"Antecedentes en los 7 grupos · validar esquema":"Revisión infantil pendiente";
 return '<div class="notice" style="margin:10px 0"><b>'+esc(badge)+'</b><p>'+e.count+' de '+e.total+' grupos infantiles con al menos un antecedente válido para revisión ('+e.percentage+'% de documentación por grupos).</p><small>No equivale a porcentaje de dosis ni certifica esquema completo. Confirmar cartilla, dosis, intervalos, cohorte y campañas de la época; no aplicar automáticamente dosis históricas.</small><ul style="margin:8px 0">'+e.groups.map(g=>'<li>'+esc(g.label)+': '+(g.count?g.count+' fecha(s) documentada(s)':'Sin antecedente documentado · revisar')+'</li>').join("")+'</ul>'+(e.needsReview?'<small>'+e.needsReview+' registro(s) con advertencia clínica/caducidad, excluidos del conteo.</small>':"")+'</div>';
}
function table(p,apps){
 if(!apps.length)return '<p class="muted">No hay aplicaciones registradas para esta etapa. No significa que el paciente no haya recibido vacunas.</p>';
 return '<div role="region" aria-label="Aplicaciones de la etapa" tabindex="0" style="overflow:auto;max-height:360px;overscroll-behavior:contain"><table style="width:100%;min-width:620px"><thead><tr><th>Vacuna</th><th>Dosis</th><th>Fecha de aplicación</th><th>Edad</th><th>Lote</th><th>Origen / revisión</th></tr></thead><tbody>'+apps.map(a=>'<tr><td>'+esc(a.vaccine||a.vaccine_code||"Sin especificar")+'</td><td>'+esc(a.dose||a.dose_code||"Sin especificar")+'</td><td>'+esc(a.date)+'</td><td>'+esc(ageLabel(p.birth,a.date))+'</td><td>'+esc(a.lot||"No registrado")+'</td><td>'+esc(!reviewable(a)?"Requiere revisión":a.recordType==="history"||a.origin==="outside"?"Antecedente":a.recordType==="current"?"Aplicación registrada":a.source||"No especificado")+'</td></tr>').join("")+'</tbody></table></div>';
}
const assessmentLabels={complete:"Completo según revisión profesional",incomplete:"Incompleto según revisión profesional",unknown:"Información insuficiente"};
const sources=["Cartilla física revisada","Fotografía legible de cartilla","Registro institucional verificable"];
function fingerprint(apps){return JSON.stringify(apps.map(a=>[a._syncId||a.recordId||a.id||null,a.date,a.vaccine||a.vaccine_code,a.dose||a.dose_code,a.lot,a.expiry,a.clinicalSafety?.status]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));}
function assessment(p,s,apps){
 const log=p.clinicalProfile?.historicalReviews;
 const last=Array.isArray(log)?log.filter(x=>x?.stage===s.key).at(-1):null;
 return last?{...last,stale:last.fingerprint!==fingerprint(apps)}:null;
}
function assessmentView(p,s,apps,editable=false){
 const a=assessment(p,s,apps);
 const status=a&&!a.stale?'<div class="notice"><b style="color:'+(a.status==="complete"?"#137a49":"#8a5800")+'">'+(a.status==="complete"?"✓ ":"")+esc(assessmentLabels[a.status]||"Revisión registrada")+'</b><small style="display:block">'+esc(a.source)+' · '+esc(a.reviewer)+' · '+esc(a.reviewedAt?.slice(0,10))+'</small><small>Declaración profesional; no genera aplicaciones ni modifica las indicaciones del motor.</small></div>':a?'<div class="notice">El historial cambió después de la última revisión. Volver a verificar la cartilla.</div>':'<div class="notice">Sin dictamen profesional de esta etapa.</div>';
 if(!editable)return status;
 return status+'<div class="no-print" style="border:1px solid #cbd5e1;padding:12px;border-radius:10px;margin:12px 0"><h4>Registrar revisión profesional de la etapa</h4><label>Resultado <select data-vat-history-review-status><option value="">Seleccionar…</option>'+Object.entries(assessmentLabels).map(([k,v])=>'<option value="'+k+'">'+esc(v)+'</option>').join("")+'</select></label><label>Fuente verificada <select data-vat-history-review-source><option value="">Seleccionar…</option>'+sources.map(v=>'<option>'+esc(v)+'</option>').join("")+'</select></label><label style="display:block;margin:8px 0"><input type="checkbox" data-vat-history-review-confirm> Confirmo que revisé el documento según el esquema aplicable a su época. No estoy registrando dosis nuevas.</label><button type="button" class="btn secondary" data-vat-history-review="'+s.key+'">Guardar revisión</button><p data-vat-history-review-msg role="status"></p></div>';
}
async function saveReview(p,s,apps,status,source,confirmed){
 if(!s||s.active||!Object.hasOwn(assessmentLabels,status)||!sources.includes(source)||!confirmed)return {ok:false,error:"Selecciona resultado, fuente y confirma la revisión."};
 const u=window.getCurrentUser?.()||window.VATIdentity?.current?.()||window.currentUser||{};
 const userId=String(u.id||u.userId||u.cloudAuthId||"");
 if(!userId||typeof window.save!=="function")return {ok:false,error:"No se identificó un profesional activo o el guardado no está disponible."};
 const reviewer=String(u.name||u.fullName||u.full_name||"Profesional identificado"),before=p.clinicalProfile;
 const log=Array.isArray(before?.historicalReviews)?before.historicalReviews:[];
 p.clinicalProfile={...(before||{}),historicalReviews:[...log,{stage:s.key,status,source,reviewer,userId,reviewedAt:new Date().toISOString(),fingerprint:fingerprint(apps)}]};
 try{if(await window.save()!==true)throw Error("No se confirmó el guardado.");return {ok:true};}
 catch(e){if(before===undefined)delete p.clinicalProfile;else p.clinicalProfile=before;return {ok:false,error:String(e.message||e)};}
}
const selected=new Map();
function legacyHtml(e){
 if(!e)return "";
 const label=e.percentage===null?"Revisión histórica por componentes":e.complete?"✓ Núcleo histórico de referencia documentado":"Documentación histórica de referencia: "+e.percentage+"%";
 return '<details><summary style="cursor:pointer;font-weight:600">'+esc(label)+'</summary><p><b>'+esc(e.title)+'</b> · '+esc(e.scope)+'</p>'+(e.groups.length?'<div role="region" aria-label="Esquema histórico de referencia" tabindex="0" style="max-height:280px;overflow:auto"><table style="width:100%"><thead><tr><th>Componente</th><th>Registros / referencia</th></tr></thead><tbody>'+e.groups.map(g=>'<tr><td>'+esc(g.label)+'</td><td>'+g.documented+' / '+g.target+' · '+esc(g.complete?"Documentado":"Verificar antecedente")+'</td></tr>').join("")+'</tbody></table></div>':"")+'<small>Estos datos no autorizan dosis ni certifican la cartilla completa.</small></details>';
}
function integralHtml(e,p,all,apps){
 if(!e)return '<p class="muted">No se pudo calcular la revisión integral; verifica la fecha de nacimiento y los registros.</p>';
 const primary=e.primary.map(g=>'<li><b>'+esc(g.label)+':</b> '+esc(g.status)+(g.dates.length?' · '+g.dates.length+' fecha(s) registradas':'')+'<small style="display:block">'+esc(g.note)+'</small></li>').join("");
 const report=e.stageReports.map(r=>{
  const s=all.find(x=>x.key===r.key),review=s&&!s.active?assessmentView(p,s,inStage(apps,s)):"";
  return '<details style="margin:8px 0"><summary style="cursor:pointer;font-weight:600">'+esc(r.label)+(r.active?" · actual":"")+' · '+r.count+' registros revisables</summary><small>'+esc(r.note)+'</small>'+(r.excluded?'<p>'+r.excluded+' registro(s) excluidos por revisión, fecha o caducidad.</p>':"")+'<div role="region" aria-label="Antecedentes por grupo" tabindex="0" style="max-height:260px;overflow:auto"><table style="width:100%"><thead><tr><th>Grupo</th><th>Fechas registradas en la etapa</th></tr></thead><tbody>'+r.groups.map(g=>'<tr><td>'+esc(g.label)+'</td><td>'+esc(g.dates.length?g.dates.join(", "):"Sin antecedente documentado")+'</td></tr>').join("")+'</tbody></table></div>'+(r.continuity?.length?'<small>Al cierre de la etapa:</small><ul>'+r.continuity.map(g=>'<li>'+esc(g.label)+': '+esc(g.status)+'</li>').join("")+'</ul>':"")+review+'</details>';
 }).join("");
 return '<div style="padding:10px 0"><small>'+esc(e.scope)+'</small><h4>Continuidad de esquemas</h4><ul>'+primary+'</ul><h4>Valoración según edad actual</h4><ul>'+e.current.map(g=>'<li><b>'+esc(g.label)+':</b> '+esc(g.detail)+'</li>').join("")+'</ul>'+(e.legacy?legacyHtml(e.legacy):e.child?'<details><summary style="cursor:pointer;font-weight:600">Evaluación del núcleo infantil</summary>'+auditHtml(e.child,true)+'</details>':"")+'<h4>Revisión por etapa</h4>'+report+'</div>';
}
// Display continuity for documented Td primary series; the underlying history and clinical engine remain unchanged.
function currentDisplayApps(apps,active,all){
 const current=inStage(apps,active);
 if(!["adult","older"].includes(active.key))return {current,carry:[]};
 const key=a=>{
  const family=norm(a.vaccine||a.vaccine_code||"").replace(/[^a-z0-9 ]/g,"").trim();
  if(!/^(td|toxoide tetanico difterico)$/.test(family))return "";
  const d=norm(a.dose||a.dose_code||"").trim();
  return /^(primera|1|1ra|dosis 1|primera dosis)$/.test(d)?"1":/^(segunda|2|2da|dosis 2|segunda dosis)$/.test(d)?"2":/^(tercera|3|3ra|dosis 3|tercera dosis)$/.test(d)?"3":"";
 };
 const occupied=new Set(current.map(key).filter(Boolean)),carry=[];
 for(const a of [...apps].reverse()){
  const k=key(a);if(!k||occupied.has(k)||a.date>=active.start||!reviewable(a))continue;
  const previous=all.find(s=>inStage([a],s).length);
  if(!previous||!["adolescent","adult"].includes(previous.key))continue;
  occupied.add(k);carry.push(a);
 }
 return {current:[...current,...carry],carry};
}
function render(p,native,historyOpen=false,integralOpen=false){
 if(!p)return "";
 const on=today(),all=stages(p.birth,on);if(!all.length)return native(p);
 const active=all.at(-1),stage=all.find(s=>s.key===selected.get(String(p.id)))||all.find(s=>!s.active)||active,apps=records(p,on),rows=inStage(apps,stage);
 const button=(s)=>'<button type="button" class="btn '+(stage.key===s.key?"primary":"secondary")+'" data-vat-history-stage="'+s.key+'" aria-pressed="'+(stage.key===s.key)+'">'+esc(s.label)+(s.active?" · actual":"")+'</button>';
 const childhood=all.find(s=>s.key==="child"&&!s.active),audit=childhood?historicalAudit(p,apps,on):null;
 const lifetime=window.VATBetaLifetimeClinical?.evaluate(p,apps,on,all);
 const legacy=lifetime?.legacy;
 const auditLabel=legacy?.percentage!=null?(legacy.complete?"✓ Núcleo histórico documentado":"Núcleo histórico: "+legacy.percentage+"% documentado"):audit?.supported?(audit.complete?"✓ Núcleo infantil documentado":audit.percentage===null?"Núcleo infantil por verificar":"Núcleo infantil: "+audit.percentage+"% documentado"):childhood?"Antecedentes infantiles por revisar":"Etapa infantil en curso";
 const historyBody='<div class="row no-print" style="flex-wrap:wrap;gap:6px;margin:10px 0">'+all.map(button).join("")+'</div><h4 style="margin:8px 0">'+esc(stage.active?"Aplicaciones de la etapa actual":"Cartilla histórica reconstruida · "+stage.label)+'</h4><small>'+esc(stage.start)+(stage.end?" al "+esc(dayBefore(stage.end)):" en adelante")+'</small>'+table(p,rows)+(!stage.active?'<details style="margin:10px 0"><summary style="cursor:pointer;font-weight:600">Revisar o registrar dictamen profesional</summary>'+assessmentView(p,stage,rows,true)+'</details><button class="btn primary no-print" type="button" data-vat-history-capture="'+stage.key+'">Registrar antecedentes de esta etapa</button>':"");
 const display=currentDisplayApps(apps,active,all);
 const nativeCard=native({...p,__portalVaccinations:display.current})+(display.carry.length?'<p class="notice vat-history-carry"><b>Td · antecedentes de etapas anteriores:</b> '+display.carry.map(a=>esc(a.dose)+' · '+esc(a.date)+' · '+esc(a.lot||"Sin lote")).join(" | ")+'. Se muestran para consultar la continuidad documental; conservan su etapa y fecha original. No constituyen una nueva aplicación.</p>':"");
 const panelStyle='style="border:1px solid #cbd5e1;border-radius:12px;padding:12px;margin:8px 0"';
 return '<section class="vat-history-root" data-patient-id="'+esc(p.id)+'"><details class="vat-history-panel" '+panelStyle+(historyOpen?' open':'')+'><summary style="cursor:pointer;font-weight:700">Historial de vacunación · '+apps.length+' registros</summary>'+historyBody+'</details><details class="vat-integral-panel" '+panelStyle+(integralOpen?' open':'')+'><summary style="cursor:pointer;font-weight:700">Evaluación integral · '+esc(auditLabel)+'</summary>'+integralHtml(lifetime,p,all,apps)+'</details>'+nativeCard+'</section>';
}
let nativeRender;
function openCapture(p,s){
 const id=String(p.id);window.__vatPendingVaccinationPatientId=id;window.__vatActiveVaccinationPatientId=id;
 if(typeof window.quick!=="function")return;window.quick("vaccination");
 let done=false;
 function prepare(){
  if(done)return;const sel=document.getElementById("vatV165Patient");if(!sel||![...sel.options].some(o=>o.value===id))return;
  if(sel.value!==id){sel.value=id;sel.dispatchEvent(new Event("change",{bubbles:true}));}
  let row=[...document.querySelectorAll("#vatV165Rows .vat-v165-row")].find(r=>r.dataset.vatSource!=="quick"&&!r.querySelector(".m65-vaccine")?.value);
  if(!row){window.vatV165AddRow?.();row=[...document.querySelectorAll("#vatV165Rows .vat-v165-row")].filter(r=>r.dataset.vatSource!=="quick").at(-1);}
  if(!row||row.querySelector(".m65-vaccine")?.value)return;
  const mode=row.querySelector(".m65-mode"),date=row.querySelector(".m65-date");if(!mode||!date)return;
  mode.value="history";mode.dispatchEvent(new Event("change",{bubbles:true}));date.value="";date.min=s.start;date.max=dayBefore(s.end);row.dataset.vatHistoryStart=s.start;row.dataset.vatHistoryEnd=s.end;row.dataset.vatHistoryPatient=id;
  // Historical-only catalogue: retain current options without adding obsolete
  // biologics to the current application or inventory catalog.
  const input=row.querySelector(".m65-vaccine"),source=document.getElementById("vatV165Vaccines");
  if(input){
   let list=document.getElementById("vat-history-biologics");
   if(!list){list=document.createElement("datalist");list.id="vat-history-biologics";document.body.appendChild(list);}
   const options=new Set([...(source?.options||[])].map(o=>o.value));
   for(const v of ["Sabin (VOP)","Polio inactivada (VIP)","Antisarampión monovalente","Pentavalente de células completas (DPT+HB+Hib)","Pentavalente acelular","DPT","SRP","Hepatitis B","Rotavirus RV1","Rotavirus RV5"])options.add(v);
   list.replaceChildren(...[...options].filter(Boolean).map(v=>{const o=document.createElement("option");o.value=v;return o;}));
   input.setAttribute("list",list.id);
  }
  const label=document.createElement("p");label.className="notice";label.textContent="Antecedente de "+s.label+" · registra la fecha real de aplicación. No descuenta inventario.";row.prepend(label);row.querySelector(".m65-vaccine")?.focus();done=true;
 }
 prepare();setTimeout(prepare,150);setTimeout(prepare,500);
}
function install(){
 const host=window.vatIntelligentCard;if(typeof host!=="function"||nativeRender)return;
 nativeRender=host;window.vatIntelligentCard=function(p){return render(p,nativeRender)};
 document.addEventListener("click",async e=>{
  const btn=e.target.closest?.("[data-vat-history-stage],[data-vat-history-capture],[data-vat-history-review]"),root=btn?.closest(".vat-history-root");if(!root)return;
  const p=patientById(root.dataset.patientId);if(!p)return;
  if(btn.dataset.vatHistoryStage){selected.set(String(p.id),btn.dataset.vatHistoryStage);root.outerHTML=render(p,nativeRender,true,!!root.querySelector?.(".vat-integral-panel")?.open);window.VATLifeCourseCartillas?.bindVisible?.();window.vatCScheduleFit?.();}
  else if(btn.dataset.vatHistoryReview){
   const s=stages(p.birth).find(x=>x.key===btn.dataset.vatHistoryReview&&!x.active);if(!s)return;
   const val=k=>root.querySelector("[data-vat-history-review-"+k+"]");
   btn.disabled=true;const r=await saveReview(p,s,inStage(records(p),s),val("status")?.value,val("source")?.value,val("confirm")?.checked);btn.disabled=false;
   if(r.ok){root.outerHTML=render(p,nativeRender,true,!!root.querySelector?.(".vat-integral-panel")?.open);}else{const msg=val("msg");if(msg)msg.textContent=r.error;}
  }
  else{const s=stages(p.birth).find(x=>x.key===btn.dataset.vatHistoryCapture&&!x.active);if(s)openCapture(p,s);}
 });
}
window.VATBetaHistory={records,stages,inStage,currentDisplayApps,childhoodSummary,assessment,saveReview,render,install};
install();
})();
