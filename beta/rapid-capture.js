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
let fast=false,lastSaved="",mounted=null,fromPatients=false;
const user=()=>root.getCurrentUser?.()||root.currentUser||root.VATIdentity?.current?.()||{};
const button=(text,click,cls="btn secondary")=>{const b=node("button",text);b.type="button";b.className=cls;b.onclick=click;return b};
function selectPatient(id){const sel=get("vatV165Patient");if(!sel)return;
 if(sel.value&&sel.value!==String(id)){
  const pending=document.querySelector(".v166-check:checked")||[...document.querySelectorAll("#vatV165Rows .m65-vaccine")].some(x=>x.value.trim());
  if(pending&&!root.confirm("Cambiar paciente descartará la selección de vacunas sin guardar. ¿Continuar?"))return false;
  document.querySelectorAll("#vatV165Rows .vat-v165-row").forEach(r=>root.vatV165ClearRow?.(r));
  root.vatV192ClearDraft?.();
 }
 if(!Array.from(sel.options).some(o=>o.value===String(id))){const p=D().patients.find(p=>String(p.id)===String(id));sel.append(new Option([p.name,p.pat,p.mat].join(" "),id))}
 sel.value=String(id);sel.dispatchEvent(new Event("change",{bubbles:true}));root.vatV165PatientChanged?.();return true;
}
function mount(){const sel=get("vatV165Patient"),view=get("view"),hub=view?.querySelector(".vat-module-hub"),inPatients=!sel&&get("title")?.textContent.trim()==="Pacientes"&&!!hub;
 const anchor=sel?.closest(".vat-v165-shared")||(inPatients?hub:null);
 if(!anchor){mounted=null;return}if(mounted===anchor&&get("vatRapidPanel"))return;
 mounted=anchor;const box=node("section");box.id="vatRapidPanel";box.className="card section";const top=node("div");top.className="row";const title=node("h3","Atención rápida");top.append(title,button("Activar captura rápida",()=>{fast=!fast;if(inPatients)fromPatients=fast;refresh()},"btn primary"));box.append(top);
 const body=node("div");const search=node("input");search.placeholder="Nombre, apellido o CURP";search.type="search";search.autocomplete="off";search.style.width="100%";
 const results=node("div"),form=node("form"),msg=node("p");form.hidden=true;
 body.append(search,results,button("+ Paciente nuevo",()=>{form.hidden=!form.hidden;if(!form.hidden)form.querySelector("input").focus()}),form,msg);
 const check=node("label"),confirm=node("input");confirm.type="checkbox";confirm.id="vatRapidConfirm";confirm.style.width="auto";check.append(confirm,document.createTextNode(" Verifiqué identidad, cartilla o antecedentes relevantes y que las dosis seleccionadas fueron aplicadas."));check.style.display="block";check.id="vatRapidReview";const footer=sel&&[...sel.closest(".card").querySelectorAll("button")].find(b=>b.getAttribute("onclick")==="vatV165Save()")?.parentElement; if(sel)(footer||body).insertAdjacentElement(footer?"beforebegin":"beforeend",check);
 const fields=[["pat","Apellido paterno"],["mat","Apellido materno"],["name","Nombre(s)"],["birth","Fecha de nacimiento","date"],["sex","Sexo",["Masculino","Femenino"]],["healthCoverage","Derechohabiencia",Object.keys(codes)],["addressStreet","Calle"],["addressExt","Número (o S/N)"],["addressNeighborhood","Colonia"],["curp","CURP, si se conoce"]];
 const grid=node("div");grid.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px";form.append(grid);
 for(const [id,label,type] of fields){const wrap=node("label",label),input=node(Array.isArray(type)?"select":"input");input.name=id;if(Array.isArray(type)){input.append(new Option("Seleccionar",""));type.forEach(x=>input.append(new Option(x,x)))}else input.type=type||"text";if(id==="birth")input.max=today();wrap.append(input);grid.append(wrap)}
 const age=node("small");form.append(age);form.elements.birth.oninput=()=>{const b=form.elements.birth.value;if(b&&b<=today()){const t=today();let years=+t.slice(0,4)-+b.slice(0,4)-(t.slice(5)<b.slice(5)?1:0);age.textContent="Edad: "+years+" años"}else age.textContent=""};
 const create=node("button","Guardar paciente y seleccionar vacunas");create.type="submit";create.className="btn primary";form.append(create);
 function choose(p){if(inPatients){
   fast=true;fromPatients=true;
   if(typeof root.vatOpenVaccinationFor!=="function"){msg.textContent="No se pudo abrir el registro de vacunas.";return false}
   root.vatOpenVaccinationFor(p.id);return true
  }return selectPatient(p.id)}
 function result(p){return button([p.pat,p.mat,p.name].filter(Boolean).join(" ")+" · "+p.birth+(p.curp?" · "+p.curp:""),()=>{if(!choose(p))return;confirm.checked=false;results.replaceChildren();search.value="";form.hidden=true;msg.textContent="Paciente seleccionado."})}
 search.oninput=()=>{results.replaceChildren();const q=norm(search.value);if(q.length<2)return;const hits=(D().patients||[]).filter(p=>q.split(" ").every(w=>norm([p.pat,p.mat,p.name,p.curp].join(" ")).includes(w)));hits.slice(0,15).forEach(p=>results.append(result(p)));if(!hits.length)results.textContent="Sin coincidencias. Revisa los datos antes de crear un paciente.";else if(hits.length>15)results.append(node("small","Escribe más datos para acotar la búsqueda."))};
 form.onsubmit=e=>{e.preventDefault();const p={};for(const [id] of fields)p[id]=String(form.elements[id].value||"").trim();p.curp=norm(p.curp);const problem=validate(p,today());if(problem){msg.textContent=problem;return}
 const found=match(p,D().patients||[]);if(found.length){results.replaceChildren(node("p","Posible duplicado. Selecciona el expediente existente o revisa los datos."));found.forEach(x=>results.append(result(x)));return}
 const u=user();Object.assign(p,{id:Date.now(),globalPatientId:root.crypto?.randomUUID?.(),registeredUnitId:u.unitId||"",registeredUnitName:u.unitName||"",registeredById:u.id||u.userId||"",registeredByName:u.name||u.fullName||"",registeredAt:new Date().toISOString(),healthCoverageCode:codes[p.healthCoverage],rapidRegistration:true,whatsappConsent:false,phone:"",guardian:""});
 D().patients.push(p);if(root.save?.()===false){D().patients.pop();msg.textContent="No se guardó el paciente.";return}
 form.reset();form.hidden=true;confirm.checked=false;msg.textContent="Paciente registrado. Revisa la cartilla antes de seleccionar dosis.";choose(p);};
 sel?.addEventListener("change",()=>{confirm.checked=false});
 box.append(body);anchor.insertAdjacentElement(inPatients?"afterend":"beforebegin",box);
 function refresh(){body.hidden=!fast;check.hidden=!fast;check.style.display=fast?"block":"none";top.querySelector("button").textContent=fast?"Salir de captura rápida":"Activar captura rápida";confirm.checked=false;if(fast){msg.textContent=lastSaved;search.focus()}}
 refresh();
}
api.active=()=>fast&&!!get("vatRapidPanel");
api.confirmed=()=>!!get("vatRapidConfirm")?.checked;
api.afterSave=(created)=>{if(!fast||!created.length)return false;const n=created.filter(v=>v.recordType==="current").length;if(!n)return false;lastSaved=n+" aplicación(es) guardadas. Busca al siguiente paciente.";root.vatV192ClearDraft?.();if(fromPatients){root.quick?.("patients");setTimeout(()=>{mount();get("vatRapidPanel")?.querySelector('input[type=search]')?.focus()},150);return true}root.vaccination?.();const sel=get("vatV165Patient");if(sel){sel.value="";sel.dispatchEvent(new Event("change",{bubbles:true}));}setTimeout(()=>{mount();get("vatRapidPanel")?.querySelector('input[type=search]')?.focus()},150);return true};
document.addEventListener("change",e=>{if(e.target?.closest?.("#vatV165Suggest,#vatV165Rows")&&get("vatRapidConfirm"))get("vatRapidConfirm").checked=false});
setInterval(mount,350);document.addEventListener("DOMContentLoaded",mount);
})(typeof window!=="undefined"?window:globalThis);
