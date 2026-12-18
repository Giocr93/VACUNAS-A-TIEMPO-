(function(root){
"use strict";
const norm=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().replace(/\s+/g," ").trim();
const identity=p=>[p.pat,p.mat,p.name].map(norm).join("|");
const codes={"SSA":"1","IMSS":"2","ISSSTE":"3","IMSS BIENESTAR":"4","SEDENA":"5","SEMAR":"6","PEMEX":"7","DIF":"8","OTROS":"9"};
const match=(p,rows)=>rows.filter(x=>(p.curp&&norm(x.curp)===norm(p.curp))||(p.birth===x.birth&&identity(p)===identity(x)));
function validate(p,today){if(!p.name||(!p.pat&&!p.mat)||!/^\d{4}-\d{2}-\d{2}$/.test(p.birth)||!Number.isFinite(Date.parse(p.birth))||new Date(p.birth).toISOString().slice(0,10)!==p.birth||p.birth>today)return "Revisa nombre, apellidos y nacimiento.";
 if(!["Masculino","Femenino"].includes(p.sex)||!Object.hasOwn(codes,p.healthCoverage))return "Selecciona sexo y derechohabiencia.";
 if(p.curp&&!/^[A-ZÑ]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/.test(p.curp))return "CURP inválida.";
 if(!p.addressStreet||!p.addressNeighborhood||!p.addressExt)return "Completa calle, número (o S/N) y colonia.";
 return "";
}
const api={norm,match,validate,codes};root.VATRapid=api;
if(typeof document==="undefined")return;
const D=()=>root.data||{},get=id=>document.getElementById(id),node=(tag,text)=>{const x=document.createElement(tag);if(text!=null)x.textContent=text;return x},today=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
let fast=false,lastSaved="",selectedId="",reopen=false;
const user=()=>root.getCurrentUser?.()||root.currentUser||root.VATIdentity?.current?.()||{};
const button=(text,click,cls="btn secondary")=>{const b=node("button",text);b.type="button";b.className=cls;b.onclick=click;return b};
const fields=[["pat","Apellido paterno"],["mat","Apellido materno"],["name","Nombre(s)"],["birth","Fecha de nacimiento","date"],["sex","Sexo",["Masculino","Femenino"]],["healthCoverage","Derechohabiencia",Object.keys(codes)],["curp","CURP (si se conoce)"],["addressStreet","Calle"],["addressExt","Número (o S/N)"],["addressNeighborhood","Colonia"]];
function style(){if(get("vatRapidStyles"))return;const css=node("style");css.id="vatRapidStyles";css.textContent=`
#vatRapidPanel{max-width:900px;width:100%;box-sizing:border-box;margin:12px auto 24px;padding:clamp(14px,2.5vw,26px);border:1px solid #d6e5ed;border-radius:16px;background:#fff;box-shadow:0 5px 24px #113e5510}
#view.vat-rapid-open:has(> #vatRapidPanel)>:not(#vatRapidPanel){display:none!important}
#vatRapidPanel .vr-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px}
#vatRapidPanel h2{margin:0;color:#174b65;font-size:clamp(20px,2.3vw,26px)}
#vatRapidPanel h3{font-size:15px;color:#174b65;margin:16px 0 8px}
#vatRapidPanel .vr-switch{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px}
#vatRapidPanel .vr-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px 14px}
#vatRapidPanel .vr-field{display:flex;flex-direction:column;gap:5px;min-width:0;font-size:13px;font-weight:600;color:#345269}
#vatRapidPanel input,#vatRapidPanel select{font:inherit;font-weight:400;font-size:14px;color:#18394b;width:100%;max-width:100%;min-width:0;box-sizing:border-box;display:block;height:44px;padding:8px 11px;border:1px solid #c9d9e2;border-radius:10px;background:#fff;outline-color:#1685b7}
#vatRapidPanel .vr-search{width:100%;margin:0 0 10px}
#vatRapidPanel .vr-results{display:grid;gap:7px;margin-top:10px}
#vatRapidPanel .vr-result{text-align:left;white-space:normal;min-height:42px;padding:10px 12px;border-radius:10px}
#vatRapidPanel .vr-actions{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:18px}
#vatRapidPanel .vr-status{margin:8px 0;color:#25516a;font-size:14px}
#vatRapidPanel .vr-status:empty{display:none}
#vatRapidPanel [hidden]{display:none!important}
#vatRapidEntry{white-space:nowrap;border-radius:10px}
#vatRapidReview{display:flex;align-items:flex-start;gap:9px;padding:12px;margin:12px 0;border:1px solid #cfe2e9;border-radius:10px;background:#f2f9fc;font-size:14px}
#vatRapidReview input{width:auto!important;min-width:18px;margin-top:2px}
#vatRapidReview[hidden]{display:none!important}
@media(max-width:800px){#vatRapidPanel .vr-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:480px){#vatRapidPanel .vr-grid{grid-template-columns:minmax(0,1fr)}#vatRapidPanel .vr-actions .btn{width:100%}#vatRapidPanel .vr-switch .btn{flex:1}}
`;document.head.append(css)}
function isPatientHome(){const v=get("view");return get("title")?.textContent.trim()==="Pacientes"&&!!v?.querySelector(".vat-module-hub")&&!!get("pSearch")}
function closeScreen(){const v=get("view");get("vatRapidPanel")?.remove();v?.classList.remove("vat-rapid-open");fast=false;selectedId="";lastSaved="";get("vatRapidEntry")?.focus()}
function openScreen(){if(!isPatientHome()||get("vatRapidPanel"))return false;
 const v=get("view"),box=node("section");box.id="vatRapidPanel";box.className="card";box.setAttribute("aria-labelledby","vatRapidTitle");v.prepend(box);v.classList.add("vat-rapid-open");
 const heading=node("div");heading.className="vr-heading";const title=node("h2","Atención rápida");title.id="vatRapidTitle";heading.append(title,button("← Volver a pacientes",closeScreen));box.append(heading);
 const tabs=node("div");tabs.className="vr-switch";const searchPane=node("div"),form=node("form"),msg=node("div");msg.className="vr-status";msg.setAttribute("role","status");msg.textContent=lastSaved;
 const search=node("input");search.type="search";search.className="vr-search";search.placeholder="Nombre, apellidos o CURP";search.setAttribute("aria-label",search.placeholder);search.autocomplete="off";
 const results=node("div");results.className="vr-results";searchPane.append(search,results);
 const searchTab=button("Buscar paciente",()=>changeMode(false)),newTab=button("+ Paciente nuevo",()=>changeMode(true));tabs.append(searchTab,newTab);box.append(tabs,searchPane,form,msg);
 function grid(){const g=node("div");g.className="vr-grid";return g}
 const identityGrid=grid(),addressGrid=grid();form.append(node("h3","Datos del paciente"),identityGrid,node("h3","Domicilio"),addressGrid);
 for(const [id,label,type] of fields){const wrap=node("label");wrap.className="vr-field";const caption=node("span",label),input=node(Array.isArray(type)?"select":"input");input.name=id;input.autocomplete="off"; if(Array.isArray(type)){input.append(new Option("Seleccionar",""));type.forEach(x=>input.append(new Option(x,x)))}else input.type=type||"text";if(id==="birth")input.max=today();wrap.append(caption,input);(id.startsWith("address")?addressGrid:identityGrid).append(wrap)}
 const age=node("small");age.setAttribute("aria-live","polite");form.elements.birth.oninput=()=>{const b=form.elements.birth.value,t=today();if(b&&b<=t){let m=(+t.slice(0,4)-+b.slice(0,4))*12+(+t.slice(5,7)-+b.slice(5,7))-(t.slice(8)<b.slice(8)?1:0);age.textContent="Edad: "+(m<12?m+" meses":Math.floor(m/12)+" años, "+m%12+" meses")}else age.textContent=""};
 const actions=node("div");actions.className="vr-actions";const create=node("button","Guardar y seleccionar vacunas");create.type="submit";create.className="btn primary";actions.append(age,create);form.append(actions);
 function changeMode(isNew){form.hidden=!isNew;searchPane.hidden=isNew;searchTab.className="btn "+(isNew?"secondary":"primary");newTab.className="btn "+(isNew?"primary":"secondary");searchTab.setAttribute("aria-pressed",String(!isNew));newTab.setAttribute("aria-pressed",String(isNew));msg.textContent="";(isNew?form.elements.pat:search).focus()}
 function choose(p){if(typeof root.vatOpenVaccinationFor!=="function"){msg.textContent="No se pudo abrir el registro de vacunas.";return false}fast=true;selectedId=String(p.id);root.vatOpenVaccinationFor(p.id);msg.textContent="Abriendo registro de vacunas…";return true}
 function result(p){const btn=button([p.pat,p.mat,p.name].filter(Boolean).join(" ")+" · "+p.birth+(p.curp?" · "+p.curp:""),()=>choose(p),"btn secondary vr-result");return btn}
 search.oninput=()=>{results.replaceChildren();const q=norm(search.value);if(q.length<2)return;const hits=(D().patients||[]).filter(p=>q.split(" ").every(w=>norm([p.pat,p.mat,p.name,p.curp].join(" ")).includes(w)));hits.slice(0,15).forEach(p=>results.append(result(p)));if(!hits.length)results.append(node("p","Sin coincidencias. Si es nuevo, utiliza + Paciente nuevo."));else if(hits.length>15)results.append(node("small","Escribe más datos para acotar la búsqueda."))};
 form.onsubmit=e=>{e.preventDefault();const p={};for(const [id] of fields)p[id]=String(form.elements[id].value||"").trim();p.curp=norm(p.curp);const problem=validate(p,today());if(problem){msg.textContent=problem;return}
 const found=match(p,D().patients||[]);if(found.length){changeMode(false);msg.textContent="Posible duplicado. Selecciona el expediente existente o revisa los datos.";results.replaceChildren(...found.map(result));return}
 const u=user();Object.assign(p,{id:Date.now(),globalPatientId:root.crypto?.randomUUID?.(),registeredUnitId:u.unitId||"",registeredUnitName:u.unitName||"",registeredById:u.id||u.userId||"",registeredByName:u.name||u.fullName||"",registeredAt:new Date().toISOString(),healthCoverageCode:codes[p.healthCoverage],rapidRegistration:true,whatsappConsent:false,phone:"",guardian:""});
 D().patients.push(p);if(root.save?.()===false){D().patients.pop();msg.textContent="No se guardó el paciente.";return}form.reset();age.textContent="";changeMode(false);choose(p);};
 changeMode(false);msg.textContent=lastSaved;box.scrollIntoView?.({block:"start"});return true;
}
function mount(){style();const v=get("view");if(!v)return;const panel=get("vatRapidPanel");
 if(!panel)v.classList.remove("vat-rapid-open");
 if(isPatientHome()){
  const original=[...v.querySelectorAll("button")].find(x=>x.textContent.includes("Registrar nuevo paciente"));
  if(original&&!get("vatRapidEntry")){const b=button("⚡ Captura rápida",()=>{lastSaved="";openScreen()},"btn secondary");b.id="vatRapidEntry";original.insertAdjacentElement("afterend",b);original.parentElement.style.flexWrap="wrap"}
  if(reopen&&original){reopen=false;openScreen()}
 }
 const sel=get("vatV165Patient");if(!sel)return;
 const active=fast&&String(sel.value)===selectedId;
 let review=get("vatRapidReview");if(active&&!review){review=node("label");review.id="vatRapidReview";const check=node("input");check.type="checkbox";check.id="vatRapidConfirm";review.append(check,document.createTextNode("Verifiqué identidad, cartilla o antecedentes relevantes y que las dosis seleccionadas fueron aplicadas."));const footer=[...sel.closest(".card").querySelectorAll("button")].find(b=>b.getAttribute("onclick")==="vatV165Save()")?.parentElement;if(footer)footer.insertAdjacentElement("beforebegin",review);else sel.closest(".card").append(review)}
 if(review){if(!active)review.querySelector("input").checked=false;review.hidden=!active}
}
api.active=()=>fast&&!!get("vatV165Patient")&&String(get("vatV165Patient").value)===selectedId;
api.confirmed=()=>!!get("vatRapidConfirm")?.checked;
api.afterSave=(created)=>{if(!fast||!created.length||!created.every(x=>String(x.patientId)===selectedId))return false;const n=created.filter(v=>v.recordType==="current").length;if(!n)return false;lastSaved=n+" aplicación(es) guardadas. Busca al siguiente paciente.";fast=false;selectedId="";reopen=true;root.vatV192ClearDraft?.();root.quick?.("patients");setTimeout(mount,150);return true};
document.addEventListener("change",e=>{if(e.target?.closest?.("#vatV165Suggest,#vatV165Rows,#vatV165Patient")&&get("vatRapidConfirm"))get("vatRapidConfirm").checked=false});
setInterval(mount,350);document.addEventListener("DOMContentLoaded",mount);
})(typeof window!=="undefined"?window:globalThis);
