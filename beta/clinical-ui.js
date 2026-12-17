(function(){
"use strict";
const api=()=>window.VATClinicalSafety, vapi=()=>window.VATOpenVials, D=()=>window.data||{}, str=x=>String(x??""), norm=x=>str(x).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const node=(tag,t)=>{const e=document.createElement(tag);if(t!=null)e.textContent=t;return e};
const today=()=>window.isoToday?.()||new Date().toISOString().slice(0,10);
const patient=()=>D().patients?.find(p=>str(p.id)===str(document.getElementById("vatV165Patient")?.value));
const current=r=>r.querySelector(".m65-mode,.v166-mode")?.value==="current";
const lotSelect=r=>r.querySelector(".m65-lot,.v166-lot");
const lotOf=r=>D().inventory?.find(l=>str(l.id)===str(lotSelect(r)?.value));
const vaccine=r=>r.dataset.vaccine||r.querySelector(".m65-vaccine")?.value;
const dateOf=r=>r.querySelector(".m65-date,.v166-date")?.value||today();
const eligible=l=>l&&l.active!==false&&Number(l.qty)>0&&str(l.expiry)>=today();
const invalidate=()=>window.vatV180Invalidate?.();
function refreshPatient(){
 const p=patient(),sel=document.getElementById("vatV165Patient"),view=document.getElementById("view");let el=document.getElementById("vatBetaPatientFloat");
 if(!sel||!p||!view){el?.remove();view?.classList.remove("vat-beta-capture-view");return}
 if(typeof window.vatV170PatientStrip!=="function"){console.warn("BETA: ficha original no disponible");return}
 view.classList.add("vat-beta-capture-view");
 const signature=JSON.stringify([p.id,p.name,p.pat,p.mat,p.birth,p.sex,p.curp,p.address,p.ageb,p.sector,p.manzana,p.casa,today()]);
 if(el&&el.parentElement===view&&el.dataset.patientSignature===signature)return;
 el?.remove();
 const holder=document.createElement("div");holder.innerHTML=window.vatV170PatientStrip(p);
 el=holder.firstElementChild;if(!el)return;
 el.id="vatBetaPatientFloat";el.dataset.patientSignature=signature;
 const grid=el.querySelector(".vat-v170-clinical-grid");
 if(grid){
  const more=node("details");more.className="vat-beta-patient-more";more.append(node("summary","Más datos del paciente"));
  const detail=node("div");detail.className="vat-beta-patient-more-grid";
  [...grid.children].filter(x=>!x.matches(".name,.dob,.age")&&!/^\s*Sexo:/i.test(x.textContent)).forEach(x=>detail.append(x));
  const source=el.querySelector(".vat-v170-source");if(source)detail.append(source);
  more.append(detail);el.append(more);
 }
 view.prepend(el);
}
function compactCapture(){
 const view=document.getElementById("view");if(!view?.classList.contains("vat-beta-capture-view"))return;
 for(const item of view.querySelectorAll(".vat-v166-item")){
  const selected=item.querySelector(".v166-check")?.checked,head=item.querySelector(".vat-v166-title");
  if(!head)continue;
  let btn=head.querySelector(".vat-beta-fold");
  if(!btn){btn=node("button","");btn.type="button";btn.className="btn secondary vat-beta-fold";btn.onclick=()=>{item.classList.toggle("vat-beta-folded");updateFold(item,btn)};head.append(btn);}
  btn.hidden=!selected;if(!selected)item.classList.remove("vat-beta-folded");updateFold(item,btn);
  for(const note of item.querySelectorAll(".vat-v170-site-note")){
   if(note.querySelector(".vat-beta-tech-details")||!note.querySelector(".vat-v171-source"))continue;
   const details=node("details");details.className="vat-beta-tech-details";details.append(node("summary","Fundamento técnico · consultar"));
   while(note.firstChild)details.append(note.firstChild);note.append(details);
  }
 }
}
function updateFold(item,btn){const folded=item.classList.contains("vat-beta-folded"),label=folded?"Editar detalles":"Plegar detalles";if(btn.textContent!==label)btn.textContent=label;btn.setAttribute("aria-expanded",String(!folded))}
const style=node("style");style.textContent=`
#vatBetaPatientFloat{position:sticky!important;top:28px!important;z-index:80;margin:0 0 10px!important;padding:10px 12px!important;max-width:100%;box-sizing:border-box}
#vatBetaPatientFloat .vat-v170-clinical-grid{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;gap:4px 12px!important;align-items:start}
#vatBetaPatientFloat .name{grid-column:1/-1!important;font-size:1.04rem!important;line-height:1.3;overflow-wrap:anywhere}
#vatBetaPatientFloat .dob{grid-column:auto!important;font-size:.88rem!important}
#vatBetaPatientFloat .age{font-size:.94rem!important}
#vatBetaPatientFloat .vat-beta-patient-more{font-size:.82rem;margin-top:5px}
#vatBetaPatientFloat .vat-beta-patient-more-grid{display:grid;gap:4px;overflow-wrap:anywhere;margin-top:6px}
.vat-beta-capture-view .vat-v170-patient-summary{display:none!important}
.vat-beta-capture-view .vat-v166-title{flex-wrap:wrap;align-items:center;gap:6px}
.vat-beta-capture-view .vat-v166-title label{flex:1 1 180px;min-width:0}
.vat-beta-capture-view .vat-beta-fold{padding:6px 9px;font-size:.8rem;min-height:36px}
.vat-beta-capture-view .vat-beta-fold[hidden]{display:none!important}
.vat-beta-capture-view .vat-v166-item:not(.selected)>.vat-beta-vial-tools,.vat-beta-capture-view .vat-v166-item:not(.selected)>.vat-beta-weight-label{display:none!important}
.vat-beta-capture-view .vat-v166-item.vat-beta-folded>.vat-v166-sub,.vat-beta-capture-view .vat-v166-item.vat-beta-folded>.vat-beta-vial-tools,.vat-beta-capture-view .vat-v166-item.vat-beta-folded>.vat-beta-weight-label{display:none!important}
.vat-beta-capture-view .vat-beta-tech-details summary{cursor:pointer;font-weight:600}
.vat-beta-capture-view .vat-v170-site-note:has(.vat-beta-tech-details){padding:6px 9px}
.vat-beta-capture-view .vat-v166-item,.vat-beta-capture-view .vat-v165-row{scroll-margin-top:180px!important;min-width:0}
@media(max-width:760px){
 .vat-beta-capture-view .vat-v166-grid,.vat-beta-capture-view .vat-v165-fields,.vat-beta-capture-view .vat-v165-shared{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:7px!important}
 .vat-beta-capture-view .vat-v166-grid>.field,.vat-beta-capture-view .vat-v165-fields>.field,.vat-beta-capture-view .vat-v165-shared>.field{min-width:0!important;max-width:100%}
 .vat-beta-capture-view .vat-v166-grid input,.vat-beta-capture-view .vat-v166-grid select,.vat-beta-capture-view .vat-v165-fields input,.vat-beta-capture-view .vat-v165-fields select,.vat-beta-capture-view .vat-v165-shared input,.vat-beta-capture-view .vat-v165-shared select{width:100%!important;min-width:0!important;max-width:100%!important;box-sizing:border-box;font-size:16px!important}
 .vat-beta-capture-view .vat-v166-stock,.vat-beta-capture-view .vat-v166-manual,.vat-beta-capture-view .vat-v170-site-note{grid-column:1/-1!important}
 .vat-beta-capture-view .vat-v166-item{padding:9px!important}
 .vat-beta-capture-view .vat-v166-sub{margin-top:6px!important;padding-top:6px!important}
 .vat-beta-capture-view .vat-v166-grid .field label{font-size:.86rem;margin-bottom:3px}
 .vat-beta-capture-view .vat-beta-weight-label input{max-width:100%;box-sizing:border-box}
 .vat-beta-capture-view .vat-beta-vial-tools select{max-width:100%;min-width:0}
 .vat-beta-capture-view .vat-v166-actions{position:relative!important;top:auto!important}
}
@media(max-width:360px){#vatBetaPatientFloat .vat-v170-clinical-grid{grid-template-columns:minmax(0,1fr)!important}}
`;document.head.append(style);
const reviewTarget=window.vatV2340GoToReviewTarget;
if(typeof reviewTarget==="function")window.vatV2340GoToReviewTarget=function(){
 document.querySelectorAll(".vat-beta-folded").forEach(item=>{item.classList.remove("vat-beta-folded");const btn=item.querySelector(".vat-beta-fold");if(btn)updateFold(item,btn)});
 return reviewTarget.apply(this,arguments);
};
function validVials(l,d){try{return (vapi()?.availableVials(l,d)||[]).filter(v=>new Date(v.openedAt)<=new Date()&&vapi().state(v).end&&new Date()<vapi().state(v).end)}catch(_){return[]}}
function rowUI(r){
 if(r.dataset.vatSource==="quick")return;
 const l=lotOf(r),f=api()?.family(vaccine(r)),isCurrent=current(r);
 let box=r.querySelector(".vat-beta-vial-tools");
 if(!box){box=node("div");box.className="vat-beta-vial-tools";box.style.cssText="margin:8px 0;padding:8px;border-radius:8px;background:#fff6e5;border:1px solid #e0b56b;color:#503100";r.append(box);}
 const weightNeeded=f==="bcg"&&isCurrent;
 let w=r.querySelector(".vat-beta-bcg-weight");
 if(weightNeeded&&!w){const label=node("label","BCG · peso actual medido (gramos): mínimo 2,000 g. ");w=node("input");w.type="number";w.min="1";w.step="1";w.inputMode="numeric";w.className="vat-beta-bcg-weight";w.placeholder="Ej. 2500";w.addEventListener("input",invalidate);label.className="vat-beta-weight-label";label.style.cssText="display:block;padding:8px;background:#fff6e5;color:#503100";label.append(w);r.append(label);}
 if(w)w.closest("label").hidden=!weightNeeded;
 if(!isCurrent||!l||!api()?.vialRequired(vaccine(r),l)){box.hidden=true;return}
 box.hidden=false;const list=validVials(l,dateOf(r));const expired=(D().openVials||[]).filter(v=>str(v.inventoryId)===str(l.id)&&v.status==="open"&&vapi()?.state(v)?.needsDisposal);
 const all=(D().inventory||[]).filter(x=>eligible(x)&&api()?.family(x.vaccine)===f).flatMap(x=>validVials(x,dateOf(r)).map(v=>({x,v})));
 const old=box.querySelector("select")?.value||r.dataset.vatBetaVial||"";
 const sig=JSON.stringify([l.id,list.map(v=>[v.id,v.remaining]),expired.map(v=>v.id),all.map(x=>x.v.id),eligible(l)]);
 if(box.dataset.sig===sig)return;box.dataset.sig=sig;box.replaceChildren();
 const msg=node("div",list.length?"Frasco vigente disponible.":expired.length?"⛔ Frasco vencido por tiempo de apertura. No utilizar; verifica desecho.":"No existe frasco abierto vigente para este lote.");box.append(msg);
 if(list.length){const sel=node("select");sel.className="vat-safety-vial";sel.append(new Option("Seleccionar frasco físico",""));list.forEach(v=>sel.append(new Option((v.physicalCode||v.id)+" · "+v.remaining+" dosis",v.id)));sel.value=list.length===1?str(list[0].id):old; r.dataset.vatBetaVial=sel.value;sel.onchange=()=>{r.dataset.vatBetaVial=sel.value;invalidate()};box.append(sel)}else delete r.dataset.vatBetaVial;
 const others=all.filter(o=>str(o.x.id)!==str(l.id));if(others.length){const label=node("div","Hay frascos vigentes de este biológico en otros lotes:");box.append(label);for(const o of others){const b=node("button","Usar "+o.x.lot+" · "+(o.v.physicalCode||o.v.id));b.type="button";b.className="btn secondary";b.onclick=()=>{const s=lotSelect(r);if(![...s.options].some(x=>x.value===str(o.x.id))){alert("Este lote no está disponible para la captura. Revisa inventario.");return}s.value=str(o.x.id);r.dataset.vatBetaVial=str(o.v.id);s.dispatchEvent(new Event("change",{bubbles:true}));invalidate();box.dataset.sig="";rowUI(r);};box.append(b)}}
 if(eligible(l)){const b=node("button",list.length||others.length?"Abrir otro frasco (justificar)":"Abrir frasco");b.type="button";b.className="btn";b.style.cssText="background:#f4b400;color:#2e2100;font-weight:700;margin:5px";b.onclick=()=>{vapi()?.open(l.id);invalidate()};box.append(b)}
}
function tick(){try{refreshPatient();document.querySelectorAll(".vat-v166-item,#vatV165Rows .vat-v165-row").forEach(rowUI);compactCapture()}catch(e){console.warn("BETA: herramientas de captura",e)}}
document.addEventListener("change",()=>setTimeout(tick,10));document.addEventListener("DOMContentLoaded",tick);setInterval(tick,700);
window.vatBetaWarningDialog=function(items,blocking=false){return new Promise(resolve=>{if(document.getElementById('vatBetaClinicalDialog')){resolve(false);return;}
 const wrap=node("div");wrap.id="vatBetaClinicalDialog";wrap.style.cssText="position:fixed;inset:0;background:#0009;z-index:2147483100;display:grid;place-items:center;padding:16px";
 const panel=node("div");panel.style.cssText="background:white;color:#183247;border-radius:14px;padding:18px;max-width:540px;width:100%;max-height:85vh;overflow:auto";panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.append(node("h3",blocking?"⛔ Aplicación bloqueada":"⚠️ Advertencias clínicas"));
 const ul=node("ul");items.forEach(x=>ul.append(node("li",x.message)));panel.append(ul,node("p",blocking?"Corrige los datos antes de continuar. No se guardó la aplicación.":"Corrige la captura o confirma que revisaste estas advertencias. Un antecedente con incidencia no equivale a una aplicación autorizada."));
 const finish=v=>{wrap.remove();resolve(v)};
 const edit=node("button","Editar captura");edit.type="button";edit.className="btn secondary";edit.onclick=()=>{finish(false);const i=items.find(x=>x.rowIndex)?.rowIndex;if(i)window.vatV2340GoToReviewTarget?.(i);else document.getElementById("vatV165Rows")?.scrollIntoView({block:"center"});};
 const go=node("button","Confirmar advertencia");go.type="button";go.className="btn primary";go.onclick=()=>finish(true);panel.append(edit);if(!blocking)panel.append(go);wrap.append(panel);document.body.append(wrap);edit.focus();
})};
window.vatBetaErrorDialog=items=>window.vatBetaWarningDialog(items,true);
})();