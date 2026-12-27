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
 strip.id="vatBetaPatientFloat";strip.dataset.signature=signature;strip.style.position="static";
 el?.remove();view.prepend(strip);
}
function validVials(l,d){try{const info=window.VATWinterProducts?.dose(l,patient(),d);if(info&&!info.allowed)return[];return (vapi()?.availableVials(l,d)||[]).filter(v=>(!info||Number(v.remaining)>=info.units)&&new Date(v.openedAt)<=new Date()&&vapi().state(v).end&&new Date()<vapi().state(v).end)}catch(_){return[]}}
function reportCategoryUI(r){
 const M=window.VATRDAmodel, p=patient(),a=M?.age(p?.birth,dateOf(r)), name=vaccine(r), opts=current(r)?M?.reportChoices(name,a)||[]:[];
 let box=r.querySelector(".vat-beta-report-category");
 if(!opts.length){box?.remove();return}
 const sig=JSON.stringify([name,p?.id,opts]);if(box?.dataset.sig===sig)return;
 if(!box){box=node("label");box.className="field vat-beta-report-category";r.append(box)}
 box.dataset.sig=sig;box.replaceChildren(node("span","Grupo de reporte 06-P"));
 const sel=node("select");sel.className="vat-beta-report-group";sel.append(new Option("Sin especificar / revisar",""));
 opts.forEach(x=>sel.append(new Option(x,x)));sel.addEventListener("change",invalidate);box.append(sel);
}
function rowUI(r){
 if(r.dataset.vatSource==="quick")return;
 reportCategoryUI(r);
 const isCurrent=current(r),f=api()?.family(vaccine(r)),select=lotSelect(r);
 // Only propose a compatible lot already offered by the existing capture engine.
 // Do not replace a manually selected lot or choose between multiple physical vials.
 if(isCurrent&&select&&f&&window.VATRapid?.active()){
  const options=[...select.options].filter(o=>o.value),on=options.filter(o=>{const l=D().inventory?.find(x=>str(x.id)===o.value);return l&&eligible(l)&&validVials(l,dateOf(r)).length});
  const sig=JSON.stringify([options.map(o=>o.value).sort(),on.map(o=>o.value).sort()]);
  if(select.dataset.vatUseOrder!==sig){select.dataset.vatUseOrder=sig;const value=select.value;const available=node("optgroup");available.label="Frascos abiertos vigentes";const other=node("optgroup");other.label="Otros lotes disponibles";for(const o of options)(on.includes(o)?available:other).append(o);select.querySelectorAll("optgroup").forEach(g=>g.remove());if(available.children.length)select.append(available);if(other.children.length)select.append(other);select.value=value;}
 }
 if(isCurrent&&select&&!select.value&&f&&dateOf(r)===today()&&(!r.querySelector(".v166-check")||r.querySelector(".v166-check").checked)){
  const candidates=(D().inventory||[]).filter(x=>eligible(x)&&api()?.family(x.vaccine)===f&&api()?.vialRequired(vaccine(r),x)&&[...select.options].some(o=>o.value===str(x.id))).flatMap(x=>validVials(x,dateOf(r)).map(v=>({x,v})));
  let chosen=candidates.length===1?candidates[0]:null;
  if(!chosen&&window.VATRapid?.active()){
   const u=window.getCurrentUser?.()||window.currentUser||{},uid=str(u.id||u.userId||""),name=norm(u.name||u.fullName||"");
   const recent=(D().vaccinations||[]).filter(v=>v.recordType==="current"&&v.date===today()&&api()?.family(v.vaccine)===f&&((uid&&str(v.vaccinatorId||v.appliedById)===uid)||(name&&norm(v.vaccinator)===name))).slice().sort((a,b)=>str(b.createdAt).localeCompare(str(a.createdAt)));
   if(recent.length){const matches=candidates.filter(c=>c.x.lot===recent[0].lot&&c.x.productCode===(recent[0].clinicalSafety?.productCode||c.x.productCode));
    if(matches.length===1)chosen=matches[0];
   }
  }
  if(chosen){select.value=str(chosen.x.id);r.dataset.vatBetaVial=str(chosen.v.id);select.dispatchEvent(new Event("change",{bubbles:true}));invalidate();}
 }
 const l=lotOf(r);
 const t=window.VATBetaTiming,p=patient(),d=dateOf(r),f2=t?.fam(vaccine(r)),dose=r.dataset.dose||r.querySelector(".m65-dose")?.value||"";
 if(t&&p?.birth&&isCurrent&&d){
  const n=t.dn(dose),primary=(f2==="hex"&&n>=1&&n<=3)||(["rota","neumo"].includes(f2)&&n>=1&&n<=2);
  const early=primary&&d<t.month(p.birth,n*2),riskNeeded=f2==="flu"&&t.season(d)&&d>=t.month(p.birth,60)&&d<t.month(p.birth,720);
  const groups=f2==="covid"?t.covid(p,d)[0]?.choices||[]:[];
  const context=JSON.stringify([p.id,d,groups]);
  if(r.dataset.covidContext!==context){r.querySelector(".vat-beta-covid-risk-label")?.remove();r.dataset.covidContext=context}
  for(const [kind,needed,choices,initial] of [["covid-risk",groups.length,groups,""],["accelerated",early,t.MOTIVES,""],["risk",riskNeeded,t.RISK,t.risk(p)]]){
   let label=r.querySelector(".vat-beta-"+kind+"-label");
   if(!needed){label?.remove();continue}
   if(!label){label=node("label",kind==="covid-risk"?"Indicación COVID-19":kind==="risk"?"Grupo de riesgo influenza":"Motivo de esquema acelerado");label.className="vat-beta-"+kind+"-label";label.style.cssText="display:block;margin:6px 0";const sel=node("select");sel.className="vat-beta-"+kind;sel.append(new Option("Seleccionar…",""));choices.forEach(x=>sel.append(new Option(x,x)));sel.value=initial;sel.onchange=invalidate;label.append(sel);r.append(label);}
  }
 }else{r.querySelector(".vat-beta-covid-risk-label")?.remove();r.querySelector(".vat-beta-accelerated-label")?.remove();r.querySelector(".vat-beta-risk-label")?.remove();}

 // Explicit HB regimen at 11+; never imply that adolescence requires a pediatric volume.
 let hbLabel=r.querySelector(".vat-hepb-regimen-label");
 const hbCurrent=f==="hepatitis-b"&&isCurrent&&p?.birth&&d&&t;
 const hbContext=hbCurrent?JSON.stringify([p.id,d]):"";
 if(r.dataset.hbContext!==hbContext){hbLabel?.remove();hbLabel=null;r.dataset.hbContext=hbContext;}
 if(hbCurrent&&!hbLabel){
  hbLabel=node("label",d>=t.month(p.birth,132)?"Hepatitis B · esquema indicado":"Hepatitis B · dosis de 10 µg (0.5 mL). Confirmar indicación neonatal.");
  hbLabel.className="vat-hepb-regimen-label";hbLabel.style.cssText="display:block;padding:8px;background:#fff6e5;color:#503100";
  if(d>=t.month(p.birth,132)){const sel=node("select");sel.className="vat-hepb-regimen";sel.append(new Option("Confirmar esquema…",""),new Option("2 dosis de 20 µg · 1 mL por dosis","20"),new Option("3 dosis de 10 µg · 0.5 mL por dosis","10"));sel.onchange=invalidate;hbLabel.append(sel);}
  else{const check=node("input");check.type="checkbox";check.className="vat-hepb-neonatal-review";check.onchange=invalidate;hbLabel.append(check,document.createTextNode(" Confirmé peso, edad gestacional, exposición materna, antecedentes e indicación clínica."));}
  r.append(hbLabel);
 }
 if(!hbCurrent)hbLabel?.remove();
 let box=r.querySelector(".vat-beta-vial-tools");
 if(!box){box=node("div");box.className="vat-beta-vial-tools";box.style.cssText="margin:8px 0;padding:8px;border-radius:8px;background:#fff6e5;border:1px solid #e0b56b;color:#503100";r.append(box);}
 const weightNeeded=f==="bcg"&&isCurrent;
 let w=r.querySelector(".vat-beta-bcg-weight");
 if(weightNeeded&&!w){const label=node("label","BCG · peso actual medido (gramos): mínimo 2,000 g. ");w=node("input");w.type="number";w.min="1";w.step="1";w.inputMode="numeric";w.className="vat-beta-bcg-weight";w.placeholder="Ej. 2500";w.addEventListener("input",invalidate);label.className="vat-beta-weight-label";label.style.cssText="display:block;padding:8px;background:#fff6e5;color:#503100";label.append(w);r.append(label);}
 if(w)w.closest("label").hidden=!weightNeeded;
 if(!isCurrent||!l||!api()?.vialRequired(vaccine(r),l)){box.hidden=true;box.dataset.sig="";return}
 box.hidden=false;const list=validVials(l,dateOf(r));const expired=(D().openVials||[]).filter(v=>str(v.inventoryId)===str(l.id)&&v.status==="open"&&vapi()?.state(v)?.needsDisposal);
 const all=(D().inventory||[]).filter(x=>eligible(x)&&api()?.family(x.vaccine)===f).flatMap(x=>validVials(x,dateOf(r)).map(v=>({x,v})));
 const old=box.querySelector("select")?.value||r.dataset.vatBetaVial||"";
 const sig=JSON.stringify([p?.id,d,l.id,list.map(v=>[v.id,v.remaining,v.openedAt]),expired.map(v=>v.id),all.map(x=>x.v.id),eligible(l)]);
 if(box.dataset.sig===sig)return;box.dataset.sig=sig;box.replaceChildren();
 const winter=window.VATWinterProducts?.product(l),info=window.VATWinterProducts?.dose(l,p,d);if(winter)box.append(node("div",info?.allowed?"Dosis calculada: "+info.label+" · descuento "+info.units+" equivalente(s) de "+winter.unitMl+" mL":info?.reason||"Verificar indicación"));
 const msg=node("div",list.length?"Frasco vigente disponible.":expired.length?"⛔ Frasco vencido por tiempo de apertura. No utilizar; verifica desecho.":"No existe frasco abierto vigente para este lote.");box.append(msg);
 if(list.length){const sel=node("select");sel.className="vat-safety-vial";sel.append(new Option("Seleccionar frasco físico",""));list.forEach(v=>sel.append(new Option((v.physicalCode||v.id)+" · "+(winter?(v.remaining*winter.unitMl).toFixed(2)+" mL restantes":v.remaining+" dosis"),v.id)));sel.value=list.length===1?str(list[0].id):old; r.dataset.vatBetaVial=sel.value;sel.onchange=()=>{r.dataset.vatBetaVial=sel.value;invalidate()};box.append(sel)}else delete r.dataset.vatBetaVial;
 if(list.length&&l.productCode==="COVID_LP81_MODERNA"){
  const sel=box.querySelector(".vat-safety-vial"),label=node("label"),confirm=node("input");
  confirm.type="checkbox";confirm.className="vat-moderna-confirm";confirm.style.width="auto";
  confirm.onchange=invalidate;
  label.append(confirm,document.createTextNode(" Confirmo +2 a +25 °C y protección de luz solar directa desde la primera punción."));
  box.append(label);
  const reset=()=>{confirm.checked=false;confirm.value=sel.value;confirm.disabled=!sel.value};
  sel.addEventListener("change",reset);reset();
 }
 const others=all.filter(o=>str(o.x.id)!==str(l.id));if(others.length){const label=node("div","Hay frascos vigentes de este biológico en otros lotes:");box.append(label);for(const o of others){const b=node("button","Usar "+o.x.lot+" · "+(o.v.physicalCode||o.v.id));b.type="button";b.className="btn secondary";b.onclick=()=>{const s=lotSelect(r);if(![...s.options].some(x=>x.value===str(o.x.id))){alert("Este lote no está disponible para la captura. Revisa inventario.");return}s.value=str(o.x.id);r.dataset.vatBetaVial=str(o.v.id);s.dispatchEvent(new Event("change",{bubbles:true}));invalidate();box.dataset.sig="";rowUI(r);};box.append(b)}}
 if(eligible(l)&&(!info||info.allowed)){const b=node("button",list.length||others.length?"Abrir otro frasco (justificar)":"Abrir frasco");b.type="button";b.className="btn";b.style.cssText="background:#f4b400;color:#2e2100;font-weight:700;margin:5px";b.onclick=()=>{vapi()?.open(l.id);invalidate()};box.append(b)}
}

// Show only the details of selected vaccines; retain the actual form inputs and all validation.
const compactStyle=document.createElement("style");
compactStyle.textContent="@media(max-width:760px){.vat-v166-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px!important}.vat-v166-grid input,.vat-v166-grid select{min-width:0;max-width:100%;width:100%;box-sizing:border-box;font-size:16px}.vat-v166-stock,.vat-v166-manual,.vat-v170-site-note{grid-column:1/-1}.vat-v166-item{padding:8px!important}} .vat-v166-item:not(.selected)>.vat-beta-vial-tools,.vat-v166-item:not(.selected)>.vat-beta-weight-label{display:none!important} .vat-v166-item .vat-v170-site-note{font-size:.85rem}";
document.head.append(compactStyle);
let pendingDecision=null;
function decisionKey(v,d){
 const dose=norm(d).trim().replace(/[ªº°]/g,"");
 const aliases={"1ra":"1","1a":"1","primera":"1","1":"1","2da":"2","2a":"2","segunda":"2","2":"2","3ra":"3","3a":"3","tercera":"3","3":"3"};
 const raw=dose.replace(/\s+dosis$/,"");
 return norm(v).trim().replace(/\s+/g," ")+"|"+(aliases[raw]||raw);
}
function transferDecision(){
 const p=pendingDecision;if(!p)return;
 const sel=document.getElementById("vatV165Patient"),panel=document.querySelector("#vatV165Suggest .vat-v166-panel:not(.vat-history-panel)");
 if(String(sel?.value)!==p.id||!panel)return;
 const items=[...panel.querySelectorAll(".vat-v166-item")];
 if(!items.length)return;
 const matched=[];
 for(const key of p.keys){
  const item=items.find(i=>decisionKey(i.dataset.vaccine,i.dataset.dose)===key);
  const c=item?.querySelector(".v166-check");if(!c)continue;
  if(!c.checked){c.checked=true;if(typeof window.vatV166Toggle==="function")window.vatV166Toggle(c);else item.classList.add("selected");c.dispatchEvent(new Event("change",{bubbles:true}));}
  matched.push(item);
 }
 if(!panel.querySelector(".vat-beta-transfer-status")){
  const msg=node("div",matched.length+" de "+p.keys.length+" vacunas preparadas desde decisión clínica. "+(matched.length===p.keys.length?"Confirma lotes y datos.":"Las no coincidentes requieren revisión manual."));msg.className="notice vat-beta-transfer-status";panel.prepend(msg);
 }
 if(!p.scrolled&&matched.length){p.scrolled=true;(matched.find(x=>!lotSelect(x)?.value)||matched[0]).scrollIntoView({block:"center",behavior:"smooth"});}
}
// The native renderer replaces the suggestion DOM repeatedly during navigation.
// Apply the selection immediately after each render during the handoff.
const nativeSuggestions=window.vatV166RenderSuggestions;
if(typeof nativeSuggestions==="function")window.vatV166RenderSuggestions=function(p){
 const result=nativeSuggestions.apply(this,arguments);transferDecision();return result;
};
function updateQuickFlow(){
 document.getElementById("vatBetaQuickFloat")?.remove();
 const card=document.querySelector("#view .clinical-decision");
 if(card){
  const patientButton=document.querySelector("#view button[onclick^='vatOpenVaccinationFor(']");
  const id=patientButton?.getAttribute("onclick")?.match(/^vatOpenVaccinationFor\(([^)]+)\)/)?.[1];
  if(id&&!card.querySelector(".vat-beta-decision-action")){
   const boxes=[...card.querySelectorAll(".decision-box")].filter(b=>/^(Aplicar o valorar hoy|Criterio especial)$/.test(b.querySelector("h4")?.textContent.trim()||""));
   for(const box of boxes)for(const li of box.querySelectorAll("li")){
    const parts=li.querySelector("b")?.textContent.split(" · ");if(!parts||parts.length!==2)continue;
    const label=node("label"),c=node("input");c.type="checkbox";c.className="vat-beta-decision-check";c.dataset.key=decisionKey(...parts);
    label.style.cssText="display:flex;gap:8px;align-items:center;margin:8px 0;color:#075c46;font-weight:600";label.append(c,document.createTextNode("Seleccionar para captura"));li.append(label);
   }
   const bar=node("div");bar.className="vat-beta-decision-action";bar.style.cssText="position:sticky;bottom:8px;background:white;padding:10px;border:1px solid #c4d9d4;border-radius:10px;z-index:90";
   const btn=node("button","Preparar vacunas seleccionadas");btn.type="button";btn.className="btn primary";btn.disabled=true;
   const checks=()=>[...card.querySelectorAll(".vat-beta-decision-check:checked")];
   card.addEventListener("change",()=>{const n=checks().length;btn.disabled=!n;btn.textContent=n?"Preparar "+n+" vacuna"+(n===1?"":"s"):"Preparar vacunas seleccionadas"});
   btn.onclick=()=>{const keys=checks().map(c=>c.dataset.key);if(!keys.length)return;const patientId=String(id).replace(/^['"]|['"]$/g,"");const local=(D().patients||[]).find(p=>str(p.id)===patientId);if(!local){alert("No se encontró el paciente seleccionado.");return}
    pendingDecision={id:patientId,keys,until:Date.now()+15000};
    // This isolated BETA has no cloud history; navigate directly rather than
    // invoking a disconnected DOM button or waiting for remote hydration.
    window.__vatPendingVaccinationPatientId=patientId;window.__vatActiveVaccinationPatientId=patientId;
    window.quick("vaccination");
    const select=()=>{if(!pendingDecision||pendingDecision.id!==patientId)return;const sel=document.getElementById("vatV165Patient");if(!sel||![...sel.options].some(o=>o.value===patientId))return;
      if(sel.value!==patientId){sel.value=patientId;sel.dispatchEvent(new Event("change",{bubbles:true}));}
      window.vatV166RenderSuggestions?.(local);transferDecision();
    };select();setTimeout(()=>{if(!document.querySelector("#vatV165Suggest .vat-v166-panel:not(.vat-history-panel)"))select();},150);
   };
   bar.append(btn);card.append(bar);
  }
 }
 if(pendingDecision){
  if(Date.now()>pendingDecision.until){pendingDecision=null;return}
  if(!pendingDecision.lastPanel||pendingDecision.lastPanel!==document.querySelector("#vatV165Suggest .vat-v166-panel:not(.vat-history-panel)")){
   transferDecision();pendingDecision.lastPanel=document.querySelector("#vatV165Suggest .vat-v166-panel:not(.vat-history-panel)");
  }
 }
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

