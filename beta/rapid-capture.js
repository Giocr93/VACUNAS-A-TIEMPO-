(function(root){
"use strict";
const norm=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().replace(/\s+/g," ").trim();
const identity=p=>[p.pat,p.mat,p.name].map(norm).join("|");
const codes={"SSA":"1","IMSS":"2","ISSSTE":"3","IMSS BIENESTAR":"4","SEDENA":"5","SEMAR":"6","PEMEX":"7","DIF":"8","OTROS":"9"};
const coverageForKey=k=>Object.keys(codes).find(x=>codes[x]===String(k))||"";
const birthEntities={"XX":"No se conoce","AS":"Aguascalientes","BC":"Baja California","BS":"Baja California Sur","CC":"Campeche","CS":"Chiapas","CH":"Chihuahua","CL":"Coahuila","CM":"Colima","DF":"Ciudad de México","DG":"Durango","GT":"Guanajuato","GR":"Guerrero","HG":"Hidalgo","JC":"Jalisco","MC":"Estado de México","MN":"Michoacán","MS":"Morelos","NT":"Nayarit","NL":"Nuevo León","OC":"Oaxaca","PL":"Puebla","QT":"Querétaro","QR":"Quintana Roo","SP":"San Luis Potosí","SL":"Sinaloa","SR":"Sonora","TC":"Tabasco","TS":"Tamaulipas","TL":"Tlaxcala","VZ":"Veracruz","YN":"Yucatán","ZS":"Zacatecas","NE":"Nacido en el extranjero"};
const validBirth=(b,t)=>/^\d{4}-\d{2}-\d{2}$/.test(b||"")&&Number.isFinite(Date.parse(b))&&new Date(b).toISOString().slice(0,10)===b&&b<=t;
const words=s=>String(s||"").toUpperCase().replace(/Ñ/g,"~").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/~/g,"Ñ").split(/[^A-ZÑ]+/).filter(w=>w&&!["DA","DAS","DE","DEL","DER","DI","DIE","DD","EL","LA","LAS","LOS","LE","LES","MAC","MC","VAN","VON","Y"].includes(w));
const initial=s=>s[0]==="Ñ"?"X":s[0]||"X";
const internalVowel=s=>s.slice(1).match(/[AEIOU]/)?.[0]||"X";
const internalConsonant=s=>{const c=s.slice(1).match(/[B-DF-HJ-NP-TV-ZÑ]/)?.[0]||"X";return c==="Ñ"?"X":c};
function provisionalCurp(p,entity,today){
 if(!validBirth(p.birth,today)||!["Masculino","Femenino"].includes(p.sex)||!Object.hasOwn(birthEntities,entity))return "";
 const pat=words(p.pat),mat=words(p.mat),names=words(p.name);
 if(!names.length||(!pat.length&&!mat.length))return "";
 const first=pat[0]||mat[0],second=pat.length?mat[0]||"":"";
 const given=names.length>1&&["JOSE","MARIA","J","MA"].includes(names[0])?names[1]:names[0];
 return initial(first)+internalVowel(first)+initial(second)+initial(given)+p.birth.slice(2).replace(/-/g,"")+(p.sex==="Masculino"?"H":"M")+entity+internalConsonant(first)+internalConsonant(second)+internalConsonant(given)+"??";
}
const officialCurpFormat=s=>/^[A-ZÑ]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/.test(s)&&s.slice(11,13)!=="XX"&&Object.hasOwn(birthEntities,s.slice(11,13));
// Catálogo inicial de la unidad ficticia, según la lista facilitada por Gio.
const demoUnitId="00000000-0000-4000-8000-000000000002";
const carranzaCatalog=["Venustiano Carranza","El Manantial","Miguel Alemán","Ampliación Miguel Alemán","Primero de Mayo","Las Vegas","Carranza Primera Sección","Carranza Segunda Sección","Carranza Tercera Sección","José López Portillo","Ocho de Marzo","Nueve de Marzo","Unidad Habitacional Militar"];
const colonyAliases={"VENUSTIANO CARRANZA":["VC","V CARRANZA","B CARRANZA"],"EL MANANTIAL":["MANANTIAL"],"PRIMERO DE MAYO":["1 DE MAYO","1RO DE MAYO"],"CARRANZA PRIMERA SECCION":["CARRANZA 1","CARRANZA 1A"],"CARRANZA SEGUNDA SECCION":["CARRANZA 2","CARRANZA 2A"],"CARRANZA TERCERA SECCION":["CARRANZA 3","CARRANZA 3A"],"OCHO DE MARZO":["8 DE MARZO","8 MARZO"],"NUEVE DE MARZO":["9 DE MARZO","9 MARZO"],"UNIDAD HABITACIONAL MILITAR":["UNIDAD MILITAR","UHM","HABITACIONAL MILITAR"],"JOSE LOPEZ PORTILLO":["LOPEZ PORTILLO","JLP"]};
function neighborhoodCatalog(unitId,byUnit={}){
 const id=String(unitId||"");
 const source=id&&Object.hasOwn(byUnit||{},id)&&Array.isArray(byUnit[id])?byUnit[id]:id===demoUnitId?carranzaCatalog:[];
 const seen=new Set();return source.filter(x=>typeof x==="string").map(x=>x.trim()).filter(x=>{const k=norm(x);if(!k||seen.has(k))return false;seen.add(k);return true});
}
const colonyWords=x=>norm(x).replace(/[^A-Z0-9 ]/g," ").split(/ +/).filter(Boolean);
function neighborhoodMatches(query,catalog){
 const q=colonyWords(query),compact=q.join("");
 if(!q.length)return catalog.slice();
 return catalog.filter(name=>[name,...(colonyAliases[norm(name)]||[])].some(candidate=>{
  const tokens=colonyWords(candidate),initials=tokens.map(x=>x[0]).join("");
  return tokens.join("").startsWith(compact)||initials.startsWith(compact)||q.every(word=>tokens.some(token=>token.startsWith(word)));
 }));
}
const normalizeNeighborhood=(value,catalog)=>catalog.find(name=>norm(name)===norm(value))||String(value||"").trim();
// A candidate is not a verified identity. Never use a provisional CURP as an identifier.
const official=p=>{const c=norm(p.curp);return officialCurpFormat(c)?c:""};
const candidateReason=(p,x)=>{
 const c=official(p),d=official(x),sameCurp=!!c&&c===d;
 const sameIdentity=!!norm(p.name)&&!!(norm(p.pat)||norm(p.mat))&&identity(p)===identity(x)&&!!p.birth&&p.birth===x.birth;
 if(sameCurp&&!sameIdentity)return "conflict";
 if(sameIdentity&&c&&d&&c!==d)return "conflict";
 if(sameIdentity&&p.sex&&x.sex&&norm(p.sex)!==norm(x.sex))return "conflict";
 return sameCurp?"curp":sameIdentity?"demographic":"";
};
const match=(p,rows)=>rows.filter(x=>candidateReason(p,x));
function validate(p,today){if(!p.name||(!p.pat&&!p.mat)||!/^\d{4}-\d{2}-\d{2}$/.test(p.birth)||!Number.isFinite(Date.parse(p.birth))||new Date(p.birth).toISOString().slice(0,10)!==p.birth||p.birth>today)return "Revisa nombre, apellidos y nacimiento.";
 if(!["Masculino","Femenino"].includes(p.sex)||!Object.hasOwn(codes,p.healthCoverage))return "Selecciona sexo y derechohabiencia.";
 if(p.curp&&!officialCurpFormat(p.curp))return "Revisa el formato del CURP y la entidad de nacimiento.";
 if(!p.addressStreet||!p.addressNeighborhood||!p.addressExt)return "Completa calle, número (o S/N) y colonia.";
 return "";
}
async function persistRapidPatient(data,patient,save,confirmedInStorage=()=>false){
 if(!Array.isArray(data?.patients)||typeof save!=="function")return {ok:false,reason:"El almacenamiento de pacientes no está disponible. Recarga la BETA."};
 if(data.patients.some(x=>String(x.id)===String(patient.id)))return {ok:false,reason:"Identificador ocupado. Intenta nuevamente."};
 data.patients.push(patient);
 try{
  const result=await save();
  if(result===false)throw Error("El guardado devolvió un error.");
  return {ok:true};
 }catch(error){
  if(confirmedInStorage(patient.id))return {ok:true,warning:true};
  const index=data.patients.indexOf(patient);if(index>=0)data.patients.splice(index,1);
  return {ok:false,reason:"No se guardó el paciente. Revisa el almacenamiento del navegador y vuelve a intentarlo."};
 }
}
const api={persistRapidPatient,norm,match,candidateReason,validate,codes,coverageForKey,birthEntities,provisionalCurp,officialCurpFormat,neighborhoodCatalog,neighborhoodMatches,normalizeNeighborhood};root.VATRapid=api;
if(typeof document==="undefined")return;
const D=()=>root.data||{},get=id=>document.getElementById(id),node=(tag,text)=>{const x=document.createElement(tag);if(text!=null)x.textContent=text;return x},today=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
let fast=false,lastSaved="",selectedId="",reopen=false;
const user=()=>root.getCurrentUser?.()||root.currentUser||root.VATIdentity?.current?.()||{};
const button=(text,click,cls="btn secondary")=>{const b=node("button",text);b.type="button";b.className=cls;b.onclick=click;return b};
const activeNeighborhoodCatalog=()=>{const u=user();return neighborhoodCatalog(u.unitId||u.unit_id,D().rapidNeighborhoodCatalogByUnit)};
function neighborhoodField(wrap,caption,input){
 input.id="vatRapidNeighborhood";caption.htmlFor=input.id;input.placeholder="Escribe o elige una colonia";input.setAttribute("role","combobox");input.setAttribute("aria-autocomplete","list");input.setAttribute("aria-expanded","false");input.setAttribute("aria-controls","vatRapidNeighborhoodOptions");
 wrap.classList.add("vr-neighborhood");
 const controls=node("div");controls.className="vr-neighborhood-controls";
 const list=node("div");list.id="vatRapidNeighborhoodOptions";list.className="vr-neighborhood-options";list.setAttribute("role","listbox");list.setAttribute("aria-label","Colonias de la unidad");list.hidden=true;
 let suggestions=[],active=-1;
 const toggle=button("▾",()=>{if(!list.hidden){close();return}input.focus();show(true)},"btn secondary vr-neighborhood-toggle");toggle.setAttribute("aria-label","Mostrar colonias");toggle.setAttribute("aria-controls",list.id);toggle.setAttribute("aria-expanded","false");
 const close=()=>{list.hidden=true;active=-1;input.setAttribute("aria-expanded","false");toggle.setAttribute("aria-expanded","false");input.removeAttribute("aria-activedescendant")};
 const select=(name)=>{input.value=name;close();input.focus();close()};
 function setActive(i){
  active=i;const children=[...list.querySelectorAll('[role="option"]')];children.forEach((opt,j)=>opt.setAttribute("aria-selected",String(j===i)));
  if(children[i]){input.setAttribute("aria-activedescendant",children[i].id);children[i].scrollIntoView?.({block:"nearest"})}else input.removeAttribute("aria-activedescendant");
 }
 function show(all=false){
  suggestions=neighborhoodMatches(all?"":input.value,activeNeighborhoodCatalog());active=-1;
  list.replaceChildren();input.removeAttribute("aria-activedescendant");
  if(!suggestions.length){const note=node("div",activeNeighborhoodCatalog().length?"Sin coincidencias. Puedes escribir cualquier colonia.":"No hay colonias configuradas. Puedes escribir la colonia.");note.className="vr-neighborhood-empty";list.append(note)}
  suggestions.forEach((name,i)=>{const opt=node("div",name);opt.id=list.id+"-"+i;opt.setAttribute("role","option");opt.setAttribute("aria-selected","false");opt.className="vr-neighborhood-option";opt.addEventListener("mousedown",e=>e.preventDefault());opt.addEventListener("click",()=>select(name));list.append(opt)});
  list.hidden=false;input.setAttribute("aria-expanded","true");toggle.setAttribute("aria-expanded","true");
 }
 input.addEventListener("input",()=>show());input.addEventListener("focus",()=>show());
 input.addEventListener("keydown",e=>{
  if(e.key==="Escape"){if(!list.hidden){e.preventDefault();close()}return}
  if(e.key==="Tab"){close();return}
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();if(list.hidden)show();if(suggestions.length)setActive(active<0?(e.key==="ArrowDown"?0:suggestions.length-1):(active+(e.key==="ArrowDown"?1:-1)+suggestions.length)%suggestions.length);return}
  if(e.key==="Enter"&&!list.hidden&&active>=0){e.preventDefault();select(suggestions[active])}
 });
 wrap.addEventListener("focusout",e=>{if(!wrap.contains(e.relatedTarget))close()});
 // The value remains free text. No automatic learning of spelling variants.
 controls.append(input,toggle);wrap.append(caption,controls,list);return close;
}
function rapidHeading(tag,label){const h=node(tag),bolt=node("span","⚡");bolt.className="vat-rapid-lightning";bolt.setAttribute("aria-hidden","true");h.append(bolt,document.createTextNode(label));return h}
const fields=[["pat","Apellido paterno"],["mat","Apellido materno"],["name","Nombre(s)"],["birth","Fecha de nacimiento","date"],["sex","Sexo",["Masculino","Femenino"]],["healthCoverage","Derechohabiencia",Object.keys(codes)],["curp","CURP (si se conoce)"],["addressStreet","Calle"],["addressExt","Número (o S/N)"],["addressNeighborhood","Colonia"]];
function style(){if(get("vatRapidStyles"))return;const css=node("style");css.id="vatRapidStyles";css.textContent=`
#vatRapidPanel{max-width:900px;width:100%;box-sizing:border-box;margin:12px auto 24px;padding:clamp(14px,2.5vw,26px);border:1px solid #d6e5ed;border-radius:16px;background:#fff;box-shadow:0 5px 24px #113e5510}
#view.vat-rapid-open:has(> #vatRapidPanel)>:not(#vatRapidPanel){display:none!important}
#vatRapidPanel .vr-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:16px}
#vatRapidPanel h2{display:flex;align-items:center;gap:8px;margin:0;color:#174b65;font-size:clamp(20px,2.3vw,26px)}
#vatRapidPanel h3{font-size:15px;color:#174b65;margin:16px 0 8px}
#vatRapidPanel .vr-switch{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px}
#vatRapidPanel .vr-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px 14px}
#vatRapidPanel .vr-field{display:flex;flex-direction:column;gap:5px;min-width:0;font-size:13px;font-weight:600;color:#345269}
#vatRapidPanel input,#vatRapidPanel select{font:inherit;font-weight:400;font-size:14px;color:#18394b;width:100%;max-width:100%;min-width:0;box-sizing:border-box;display:block;height:44px;padding:8px 11px;border:1px solid #c9d9e2;border-radius:10px;background:#fff;outline-color:#1685b7}
#vatRapidPanel .vr-label-line{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:5px}
#vatRapidPanel .vr-label-line .btn{font-size:11px;min-height:28px;padding:3px 8px;border-radius:8px;white-space:normal}
#vatRapidPanel .vr-curp-note{font-size:11px;font-weight:400;color:#80621a;line-height:1.35}
#vatRapidPanel .vr-result-row{display:flex;gap:7px;align-items:center;flex-wrap:wrap}
#vatRapidPanel .vr-result-row .vr-result{flex:1;min-width:180px}
#vatRapidPanel .vr-curp-editor{width:100%;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
#vatRapidPanel .vr-curp-editor input{flex:1;min-width:150px}
#vatRapidPanel .vr-neighborhood{position:relative}
#vatRapidPanel .vr-neighborhood-controls{display:flex;gap:4px;min-width:0}
#vatRapidPanel .vr-neighborhood-controls input{flex:1;min-width:0}
#vatRapidPanel .vr-neighborhood-toggle{height:44px;min-width:40px;flex:0 0 40px;border-radius:10px;padding:0;font-size:17px}
#vatRapidPanel .vr-neighborhood-options{position:absolute;left:0;right:0;top:100%;margin-top:4px;background:#fff;border:1px solid #c9d9e2;border-radius:10px;box-shadow:0 6px 20px #12394b22;z-index:20;max-height:210px;overflow-y:auto;overscroll-behavior:contain}
#vatRapidPanel .vr-neighborhood-option{padding:10px 12px;line-height:1.3;color:#18394b;font-weight:400;cursor:pointer}
#vatRapidPanel .vr-neighborhood-option:hover,#vatRapidPanel .vr-neighborhood-option[aria-selected="true"]{background:#e8f4fa;color:#125475}
#vatRapidPanel .vr-neighborhood-empty{padding:10px 12px;color:#536d7c;font-weight:400;font-size:12px}
#vatRapidPanel .vr-search{width:100%;margin:0 0 10px}
#vatRapidPanel .vr-results{display:grid;gap:7px;margin-top:10px}
#vatRapidPanel .vr-result{text-align:left;white-space:normal;min-height:42px;padding:10px 12px;border-radius:10px}
#vatRapidPanel .vr-actions{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:18px}
#vatRapidPanel .vr-status{margin:8px 0;color:#25516a;font-size:14px}
#vatRapidPanel .vr-status:empty{display:none}
#vatRapidPanel [hidden]{display:none!important}
#vatRapidEntry{white-space:nowrap;border-radius:10px}
.vat-rapid-lightning{display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;color:#b66b06;font-size:1.15em;line-height:1}
#vatRapidModeBadge{display:flex;align-items:center;gap:8px;margin:0 0 12px;padding:10px 14px;background:#fff5d6;border:1px solid #e6c16d;border-radius:10px;color:#6b4709;font-size:15px;font-weight:700}
#vatRapidModeBadge[hidden]{display:none!important}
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
 const heading=node("div");heading.className="vr-heading";const title=rapidHeading("h2","Atención rápida");title.id="vatRapidTitle";heading.append(title,button("← Volver a pacientes",closeScreen));box.append(heading);
 const tabs=node("div");tabs.className="vr-switch";const searchPane=node("div"),form=node("form"),msg=node("div");msg.className="vr-status";msg.setAttribute("role","status");msg.textContent=lastSaved;
 const search=node("input");search.type="search";search.className="vr-search";search.placeholder="Nombre, apellidos o CURP";search.setAttribute("aria-label",search.placeholder);search.autocomplete="off";
 const results=node("div");results.className="vr-results";searchPane.append(search,results);
 const searchTab=button("Buscar paciente",()=>changeMode(false)),newTab=button("+ Paciente nuevo",()=>changeMode(true));tabs.append(searchTab,newTab);box.append(tabs,searchPane,form,msg);
 function grid(){const g=node("div");g.className="vr-grid";return g}
 const identityGrid=grid(),addressGrid=grid();form.append(node("h3","Datos del paciente"),identityGrid,node("h3","Domicilio"),addressGrid);
 let entitySelector,curpNote,closeNeighborhood=()=>{};
 function formData(){return Object.fromEntries(fields.map(([id])=>[id,String(form.elements[id].value||"").trim()]))}
 for(const [id,label,type] of fields){
  const wrap=node(["curp","addressNeighborhood"].includes(id)?"div":"label");wrap.className="vr-field";
  const caption=node(["curp","addressNeighborhood"].includes(id)?"label":"span",label),input=node(Array.isArray(type)?"select":"input");input.name=id;input.autocomplete="off";
  if(Array.isArray(type)){input.append(new Option("Seleccionar",""));type.forEach(x=>input.append(new Option(id==="healthCoverage"?codes[x]+" · "+x:x,x)))}
  else input.type=type||"text";
  if(id==="birth")input.max=today();
  if(id==="healthCoverage"){
   input.addEventListener("keydown",e=>{const value=coverageForKey(e.key);if(!value||e.ctrlKey||e.altKey||e.metaKey)return;e.preventDefault();input.value=value;input.dispatchEvent(new Event("change",{bubbles:true}))});
  }
  if(id==="curp"){
   input.id="vatRapidCurp";caption.htmlFor=input.id;input.maxLength=18;input.autocapitalize="characters";input.spellcheck=false;
   const line=node("div");line.className="vr-label-line";
   const generate=(focus=true)=>{
    if(input.value&&!input.value.endsWith("??")){msg.textContent="Para generar un CURP provisional, primero borra la clave capturada.";return}
    const draft=provisionalCurp(formData(),entitySelector.value,today());
    if(!draft){msg.textContent="Completa nombre, apellidos, nacimiento y sexo antes de generar.";return}
    input.value=draft;curpNote.hidden=false;msg.textContent="";
    if(focus){input.focus();input.setSelectionRange?.(16,18)}
   };
   line.append(caption,button("Generar provisional",()=>generate()));wrap.append(line,input);
   entitySelector.onchange=()=>{if(input.value.endsWith("??"))generate(false)};
   curpNote=node("small","Provisional · ?? pendientes de confirmar. Si conoces el estado de nacimiento, selecciónalo; XX no es una entidad oficial.");curpNote.className="vr-curp-note";curpNote.hidden=true;
   wrap.append(curpNote);
   input.addEventListener("input",()=>{input.value=input.value.toUpperCase();curpNote.hidden=!input.value.endsWith("??")});
  }else if(id==="addressNeighborhood")closeNeighborhood=neighborhoodField(wrap,caption,input);else wrap.append(caption,input);
  (id.startsWith("address")?addressGrid:identityGrid).append(wrap);
  if(id==="birth"){
   const birthWrap=node("label");birthWrap.className="vr-field";
   entitySelector=node("select");entitySelector.name="birthEntityCode";entitySelector.setAttribute("aria-label","Estado de nacimiento (opcional)");
   for(const [code,name] of Object.entries(birthEntities))entitySelector.append(new Option(name,code));
   birthWrap.append(node("span","Estado de nacimiento (opcional)"),entitySelector);identityGrid.append(birthWrap);
  }
 }
 const age=node("small");age.setAttribute("aria-live","polite");form.elements.birth.oninput=()=>{const b=form.elements.birth.value,t=today();if(b&&b<=t){let m=(+t.slice(0,4)-+b.slice(0,4))*12+(+t.slice(5,7)-+b.slice(5,7))-(t.slice(8)<b.slice(8)?1:0);age.textContent="Edad: "+(m<12?m+" meses":Math.floor(m/12)+" años, "+m%12+" meses")}else age.textContent=""};
 const actions=node("div");actions.className="vr-actions";const create=node("button","Guardar y seleccionar vacunas");create.id="vatRapidSavePatient";create.type="button";create.className="btn primary";actions.append(age,create);form.append(actions);form.noValidate=true;
 let saving=false;
 function feedback(message){msg.textContent=message;msg.scrollIntoView?.({block:"nearest"});}
 function storedPatient(id){try{return (JSON.parse(root.localStorage?.getItem("vat_v1_data")||"{}").patients||[]).some(x=>String(x.id)===String(id))}catch(_){return false}}
 function changeMode(isNew){closeNeighborhood();form.hidden=!isNew;searchPane.hidden=isNew;searchTab.className="btn "+(isNew?"secondary":"primary");newTab.className="btn "+(isNew?"primary":"secondary");searchTab.setAttribute("aria-pressed",String(!isNew));newTab.setAttribute("aria-pressed",String(isNew));msg.textContent="";(isNew?form.elements.pat:search).focus()}
 function choose(p){
  if(typeof root.vatOpenVaccinationFor!=="function"){feedback("No se pudo abrir el registro de vacunas. Busca el expediente guardado en Pacientes.");return false}
  fast=true;selectedId=String(p.id);
  try{root.vatOpenVaccinationFor(p.id);msg.textContent="Abriendo registro de vacunas…";return true}
  catch(_){fast=false;selectedId="";feedback("El expediente está disponible en Pacientes; no se pudo abrir vacunación. Intenta seleccionarlo de nuevo.");return false}
 }
 function result(p){
  const row=node("div");row.className="vr-result-row";
  const pending=!p.curp&&p.curpProvisional;
  row.append(button([p.pat,p.mat,p.name].filter(Boolean).join(" ")+" · "+p.birth+(p.curp?" · "+p.curp:pending?" · "+pending+" (provisional)":""),()=>choose(p),"btn secondary vr-result"));
  if(pending)row.append(button("Completar CURP",()=>{
   if(row.querySelector(".vr-curp-editor"))return;
   const editor=node("div");editor.className="vr-curp-editor";
   const input=node("input");input.value=pending;input.maxLength=18;input.setAttribute("aria-label","CURP completa según documento");input.autocapitalize="characters";
   const saveCurp=()=>{
    const value=norm(input.value);
    if(!officialCurpFormat(value)){msg.textContent="Captura la CURP completa tal como aparece en el documento.";return}
    if((D().patients||[]).some(x=>String(x.id)!==String(p.id)&&x.curp&&norm(x.curp)===value)){msg.textContent="CURP ya registrada en otro expediente. Revisa posibles duplicados.";return}
    const oldCurp=p.curp,oldDraft=p.curpProvisional;p.curp=value;delete p.curpProvisional;
    if(root.save?.()===false){p.curp=oldCurp;p.curpProvisional=oldDraft;msg.textContent="No se pudo guardar el CURP.";return}
    row.replaceWith(result(p));msg.textContent="CURP actualizada. Verifica el documento oficial.";
   };
   editor.append(input,button("Guardar CURP",saveCurp,"btn primary"),button("Cancelar",()=>editor.remove()));row.append(editor);input.focus();input.setSelectionRange?.(16,18);
  }));
  return row;
 }
 search.oninput=()=>{results.replaceChildren();const q=norm(search.value);if(q.length<2)return;const hits=(D().patients||[]).filter(p=>q.split(" ").every(w=>norm([p.pat,p.mat,p.name,p.curp||p.curpProvisional].join(" ")).includes(w)));hits.slice(0,15).forEach(p=>results.append(result(p)));if(!hits.length)results.append(node("p","Sin coincidencias. Si es nuevo, utiliza + Paciente nuevo."));else if(hits.length>15)results.append(node("small","Escribe más datos para acotar la búsqueda."))};
 async function saveRapid(e){
 e?.preventDefault();if(saving)return;
 saving=true;create.disabled=true;create.textContent="Guardando…";feedback("Revisando datos del paciente…");
 try{
 const p=formData();p.addressNeighborhood=normalizeNeighborhood(p.addressNeighborhood,activeNeighborhoodCatalog());p.curp=norm(p.curp);if(entitySelector.value!=="XX")p.birthEntityCode=entitySelector.value;
 if(p.curp.endsWith("??")){
  if(p.curp!==provisionalCurp(p,entitySelector.value,today())){feedback("Los datos cambiaron. Vuelve a generar el CURP provisional.");return}
  p.curpProvisional=p.curp;p.curp="";
 }
 const problem=validate(p,today());if(problem){feedback(problem);return}
 const found=match(p,D().patients||[]);if(found.length){
  if(found.some(x=>candidateReason(p,x)==="conflict")){
   feedback("Datos de identidad contradictorios. No se guardó ni se vinculó ningún expediente. Verifica el documento oficial y revisa el expediente en Pacientes.");
   return;
  }
  changeMode(false);msg.textContent="Posible duplicado. Confirma la identidad antes de seleccionar el expediente existente.";results.replaceChildren(...found.map(result));return
 }
 // Isolated demonstration: cross-unit match returns a status only, never a foreign record.
 const cross=root.VATBetaIdentityCheck?.check(p);
 if(cross==='review_required'){feedback("Posible coincidencia en otra unidad ficticia. Verifica la identidad y solicita conciliación; no se creó un expediente.");return}
 if(cross==='invalid_identity'){feedback("Revisa la identidad del paciente.");return}
 if(cross!=='no_exact_match'){feedback("No está disponible la comprobación de identidad de la BETA. No se guardó el paciente.");return}
 const u=user();Object.assign(p,{id:Date.now(),globalPatientId:root.crypto?.randomUUID?.(),registeredUnitId:u.unitId||"",registeredUnitName:u.unitName||"",registeredById:u.id||u.userId||"",registeredByName:u.name||u.fullName||"",registeredAt:new Date().toISOString(),healthCoverageCode:codes[p.healthCoverage],rapidRegistration:true,whatsappConsent:false,phone:"",guardian:""});
 const outcome=await persistRapidPatient(D(),p,typeof root.save==="function"?()=>root.save():null,storedPatient);
 if(!outcome.ok){feedback(outcome.reason);return}
 form.reset();closeNeighborhood();curpNote.hidden=true;age.textContent="";changeMode(false);
 results.replaceChildren(result(p));feedback("Paciente guardado correctamente.");
 choose(p);
 }catch(_){feedback("No se pudo completar el registro. Revisa si el paciente ya aparece en Pacientes antes de volver a guardar.")}
 finally{saving=false;create.disabled=false;create.textContent="Guardar y seleccionar vacunas"}
 }
 create.addEventListener("click",saveRapid);form.addEventListener("submit",saveRapid);
 changeMode(false);msg.textContent=lastSaved;box.scrollIntoView?.({block:"start"});return true;
}
function mount(){style();const v=get("view");if(!v)return;const panel=get("vatRapidPanel");
 if(!panel)v.classList.remove("vat-rapid-open");
 if(isPatientHome()){
  const original=[...v.querySelectorAll("button")].find(x=>x.textContent.includes("Registrar nuevo paciente"));
  if(original&&!get("vatRapidEntry")){const b=button("⚡ Captura rápida",()=>{lastSaved="";openScreen()},"btn secondary");b.id="vatRapidEntry";original.insertAdjacentElement("afterend",b);original.parentElement.style.flexWrap="wrap"}
  if(reopen&&original){reopen=false;openScreen()}
 }
 const sel=get("vatV165Patient"),existingBadge=get("vatRapidModeBadge");if(!sel){existingBadge?.remove();return}
 const active=fast&&String(sel.value)===selectedId;
 let badge=existingBadge;
 if(active&&!badge){
  const card=sel.closest(".card");
  if(card){badge=rapidHeading("div","Captura rápida");badge.id="vatRapidModeBadge";badge.setAttribute("role","status");card.prepend(badge)}
 }
 if(badge)badge.hidden=!active;
 let review=get("vatRapidReview");if(active&&!review){review=node("label");review.id="vatRapidReview";const check=node("input");check.type="checkbox";check.id="vatRapidConfirm";review.append(check,document.createTextNode("Verifiqué identidad, cartilla o antecedentes relevantes y que las dosis seleccionadas fueron aplicadas."));const footer=[...sel.closest(".card").querySelectorAll("button")].find(b=>b.getAttribute("onclick")==="vatV165Save()")?.parentElement;if(footer)footer.insertAdjacentElement("beforebegin",review);else sel.closest(".card").append(review)}
 if(review){if(!active)review.querySelector("input").checked=false;review.hidden=!active}
}
api.active=()=>fast&&!!get("vatV165Patient")&&String(get("vatV165Patient").value)===selectedId;
api.confirmed=()=>!!get("vatRapidConfirm")?.checked;
api.afterSave=(created)=>{if(!fast||!created.length||!created.every(x=>String(x.patientId)===selectedId))return false;const n=created.filter(v=>v.recordType==="current").length;if(!n)return false;lastSaved=n+" aplicación(es) guardadas. Busca al siguiente paciente.";fast=false;selectedId="";reopen=true;root.vatV192ClearDraft?.();root.quick?.("patients");setTimeout(mount,150);return true};
document.addEventListener("change",e=>{if(e.target?.closest?.("#vatV165Suggest,#vatV165Rows,#vatV165Patient")&&get("vatRapidConfirm"))get("vatRapidConfirm").checked=false});
setInterval(mount,350);document.addEventListener("DOMContentLoaded",mount);
})(typeof window!=="undefined"?window:globalThis);




