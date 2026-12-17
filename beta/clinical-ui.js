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
 const p=patient(),view=document.getElementById("view");let el=document.getElementById("vatBetaPatientFloat");
 if(!p||!view||!document.getElementById("vatV165Patient")){el?.remove();return}
 if(typeof window.vatV170PatientStrip!=="function")return;
 const signature=JSON.stringify([p,today()]);
 if(el&&el.parentElement===view&&el.dataset.signature===signature)return;
 const holder=document.createElement("div");holder.innerHTML=window.vatV170PatientStrip(p);
 const strip=holder.firstElementChild;if(!strip)return;
 strip.id="vatBetaPatientFloat";strip.dataset.signature=signature;strip.style.position="sticky";strip.style.top="28px";strip.style.zIndex="80";
 el?.remove();view.prepend(strip);
}
function validVials(l,d){try{return (vapi()?.availableVials(l,d)||[]).filter(v=>new Date(v.openedAt)<=new Date()&&vapi().state(v).end&&new Date()<vapi().state(v).end)}catch(_){return[]}}
function rowUI(r){
 if(r.dataset.vatSource==="quick")return;
 const isCurrent=current(r),f=api()?.family(vaccine(r)),select=lotSelect(r);
 // Only propose a compatible lot already offered by the existing capture engine.
 // Do not replace a manually selected lot or choose between multiple physical vials.
 if(isCurrent&&select&&!select.value&&f&&dateOf(r)===today()&&(!r.querySelector(".v166-check")||r.querySelector(".v166-check").checked)){
  const candidates=(D().inventory||[]).filter(x=>eligible(x)&&api()?.family(x.vaccine)===f&&api()?.vialRequired(vaccine(r),x)&&[...select.options].some(o=>o.value===str(x.id))).flatMap(x=>validVials(x,dateOf(r)).map(v=>({x,v})));
  if(candidates.length===1){select.value=str(candidates[0].x.id);r.dataset.vatBetaVial=str(candidates[0].v.id);select.dispatchEvent(new Event("change",{bubbles:true}));invalidate();}
 }
 const l=lotOf(r);
 const t=window.VATBetaTiming,p=patient(),d=dateOf(r),f2=t?.fam(vaccine(r)),dose=r.dataset.dose||r.querySelector(".m65-dose")?.value||"";
 if(t&&p?.birth&&isCurrent&&d){
  const n=t.dn(dose),primary=(f2==="hex"&&n>=1&&n<=3)||(["rota","neumo"].includes(f2)&&n>=1&&n<=2);
  const early=primary&&d<t.month(p.birth,n*2),riskNeeded=f2==="flu"&&t.season(d)&&d>=t.month(p.birth,60)&&d<t.month(p.birth,720);
  for(const [kind,needed,choices,initial] of [["accelerated",early,t.MOTIVES,""],["risk",riskNeeded,t.RISK,t.risk(p)]]){
   let label=r.querySelector(".vat-beta-"+kind+"-label");
   if(!needed){label?.remove();continue}
   if(!label){label=node("label",kind==="risk"?"Grupo de riesgo influenza":"Motivo de esquema acelerado");label.className="vat-beta-"+kind+"-label";label.style.cssText="display:block;margin:6px 0";const sel=node("select");sel.className="vat-beta-"+kind;sel.append(new Option("Seleccionar…",""));choices.forEach(x=>sel.append(new Option(x,x)));sel.value=initial;sel.onchange=invalidate;label.append(sel);r.append(label);}
  }
 }else{r.querySelector(".vat-beta-accelerated-label")?.remove();r.querySelector(".vat-beta-risk-label")?.remove();}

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

// Show only the details of selected vaccines; retain the actual form inputs and all validation.
const compactStyle=document.createElement("style");
compactStyle.textContent="@media(max-width:760px){.vat-v166-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px!important}.vat-v166-grid input,.vat-v166-grid select{min-width:0;max-width:100%;width:100%;box-sizing:border-box;font-size:16px}.vat-v166-stock,.vat-v166-manual,.vat-v170-site-note{grid-column:1/-1}.vat-v166-item{padding:8px!important}} .vat-v166-item:not(.selected)>.vat-beta-vial-tools,.vat-v166-item:not(.selected)>.vat-beta-weight-label{display:none!important} .vat-v166-item .vat-v170-site-note{font-size:.85rem}";
document.head.append(compactStyle);
function selectedQuick(){return [...document.querySelectorAll("#view .vat-v166-item .v166-check:checked")].map(c=>c.closest(".vat-v166-item"));}
function goToCapture(item){
 const target=item.querySelector(".v166-lot")||item;
 window.__vatIntentionalScrollUntil=Date.now()+1800;
 item.scrollIntoView({behavior:"smooth",block:"center"});
 if(target!==item){try{target.focus({preventScroll:true})}catch(_){}}
}
function updateQuickFlow(){
 const panel=document.querySelector("#view .vat-v166-panel");
 let bar=document.getElementById("vatBetaQuickFloat");
 if(!panel||!document.getElementById("vatV165Patient")?.value||document.getElementById("app")?.classList.contains("hidden")){bar?.remove();return}
 for(const item of panel.querySelectorAll(".vat-v166-item")){
  const title=item.querySelector(".vat-v166-title"),check=item.querySelector(".v166-check");if(!title||!check)continue;
  let btn=title.querySelector(".vat-beta-direct-capture");
  if(!btn){btn=node("button","Preparar aplicación");btn.type="button";btn.className="btn secondary vat-beta-direct-capture";btn.style.cssText="font-size:12px;white-space:normal";btn.onclick=()=>{if(!check.checked){check.checked=true;check.dispatchEvent(new Event("change",{bubbles:true}));window.vatV166Toggle?.(check)}rowUI(item);updateQuickFlow();goToCapture(item)};title.append(btn)}
  const label=check.checked?"Ir a captura":"Preparar aplicación";if(btn.textContent!==label)btn.textContent=label;
 }
 const selected=selectedQuick();
 if(!selected.length){bar?.remove();return}
 if(!bar){bar=node("button");bar.id="vatBetaQuickFloat";bar.type="button";bar.className="btn primary";bar.style.cssText="position:fixed;bottom:calc(18px + env(safe-area-inset-bottom,0px));left:50%;transform:translateX(-50%);z-index:900;width:max-content;max-width:90vw;box-shadow:0 4px 20px #0004;border-radius:30px;padding:12px 20px";bar.onclick=()=>{
 const rows=selectedQuick();if(!rows.length)return;
 const missing=rows.find(item=>current(item)&&!lotSelect(item)?.value);
 if(missing){goToCapture(missing);return}
 window.vatV166AddSelected?.();
 };document.body.append(bar)}
 const pending=selected.filter(item=>current(item)&&!lotSelect(item)?.value).length;
 const label=pending?"Completar lotes ("+pending+" pendientes)":"Revisar "+selected.length+" vacuna"+(selected.length===1?"":"s");
 if(bar.textContent!==label)bar.textContent=label;
}
function tick(){try{refreshPatient();updateQuickFlow();document.querySelectorAll(".vat-v166-item,#vatV165Rows .vat-v165-row").forEach(rowUI)}catch(e){console.warn("BETA: herramientas de captura",e)}}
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