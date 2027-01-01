(function(){
'use strict';
const $=id=>document.getElementById(id), norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim();
const coverage=Object.freeze({'SSA':'1','IMSS':'2','ISSSTE':'3','IMSS Bienestar':'4','SEDENA':'5','SEMAR':'6','PEMEX':'7','DIF':'8','Otros':'9'});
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
const clean=x=>String(x??'').trim().replace(/\s+/g,' ');
const catalogNorm=x=>clean(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();
const colonyTemplate=['Venustiano Carranza','El Manantial','Miguel Alemán','Ampliación Miguel Alemán','Primero de Mayo','Las Vegas','Carranza Primera Sección','Carranza Segunda Sección','Carranza Tercera Sección','José López Portillo','Ocho de Marzo','Nueve de Marzo','Unidad Habitacional Militar'];
const seedAliases={'VENUSTIANO CARRANZA':['VC','V Carranza','B Carranza'],'EL MANANTIAL':['Manantial'],'PRIMERO DE MAYO':['1 de Mayo','1ro de Mayo'],'CARRANZA PRIMERA SECCION':['Carranza 1','Carranza 1a'],'CARRANZA SEGUNDA SECCION':['Carranza 2','Carranza 2a'],'CARRANZA TERCERA SECCION':['Carranza 3','Carranza 3a'],'OCHO DE MARZO':['8 de Marzo','8 Marzo'],'NUEVE DE MARZO':['9 de Marzo','9 Marzo'],'UNIDAD HABITACIONAL MILITAR':['Unidad Militar','UHM'],'JOSE LOPEZ PORTILLO':['López Portillo','JLP']};
function isLabel(s){return clean(s).length>0&&clean(s).length<=120&&!!catalogNorm(s)}
function entries(xs){const out=[],seen=new Set();for(const x of Array.isArray(xs)?xs:[]){const name=clean(typeof x==='string'?x:x?.name);if(!isLabel(name)||seen.has(catalogNorm(name)))continue;seen.add(catalogNorm(name));out.push({name,aliases:[...new Set((Array.isArray(x?.aliases)?x.aliases:[]).map(clean).filter(isLabel))]})}return out}
function defaults(unit,legacy={}){const u=clean(unit);const list=u&&Object.hasOwn(legacy||{},u)&&Array.isArray(legacy[u])?legacy[u]:[];return{colonies:entries(list),streets:[]}}
function queryMatch(name,q){const n=catalogNorm(name),words=n.split(' '),p=catalogNorm(q),qw=p.split(' '),compact=p.replace(/ /g,'');return !p||n.startsWith(p)||n.includes(p)||words.map(w=>w[0]).join('').startsWith(compact)||qw.every(w=>words.some(x=>x.startsWith(w)))}
function suggestions(list,q,kind){return entries(list).filter(x=>[x.name,...x.aliases,...(kind==='colonies'?(seedAliases[catalogNorm(x.name)]||[]):[])].some(v=>queryMatch(v,q))).sort((a,b)=>Number(catalogNorm(b.name)===catalogNorm(q))-Number(catalogNorm(a.name)===catalogNorm(q))||a.name.localeCompare(b.name,'es',{numeric:true})).map(x=>x.name)}
function resolve(value,list){const v=clean(value),k=catalogNorm(v);if(!k)return v;const exact=entries(list).filter(x=>catalogNorm(x.name)===k);if(exact.length===1)return exact[0].name;const hits=entries(list).filter(x=>x.aliases.some(a=>catalogNorm(a)===k));return hits.length===1?hits[0].name:v}
function upsert(list,previous,name,aliases){name=clean(name);if(!isLabel(name))throw Error('Escribe un nombre válido (máximo 120 caracteres).');const old=entries(list),existing=old.filter(x=>catalogNorm(x.name)!==catalogNorm(previous)),a=[...new Map((aliases||[]).map(clean).filter(Boolean).map(x=>[catalogNorm(x),x])).values()];if(a.some(x=>!isLabel(x)))throw Error('Revisa las variantes del nombre.');const keys=new Set([catalogNorm(name),...a.map(catalogNorm)]);if(keys.size!==a.length+1)throw Error('Una variante repite el nombre principal.');for(const x of existing)if([x.name,...x.aliases].some(v=>keys.has(catalogNorm(v))))throw Error('El nombre o variante ya está asociado a '+x.name+'.');return [...existing,{name,aliases:a}].sort((a,b)=>a.name.localeCompare(b.name,'es',{numeric:true}))}


const val=id=>String($(id)?.value||'').trim();
const node=(tag,text)=>{let e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
const button=(label,fn)=>{let b=node('button',label);b.type='button';b.className='btn secondary';b.onclick=fn;return b};
let mode=null, generation=0, pending=null;
const catalogKey=u=>'vat_address_catalog_v1:'+encodeURIComponent(u);
function catalogFor(u,storage=localStorage,legacy=window.data?.rapidNeighborhoodCatalogByUnit){if(!u)return [];try{const x=JSON.parse(storage.getItem(catalogKey(u))||'null');if(x?.version===1&&x.unitId===u)return entries(x.colonies)}catch{}const fallback=defaults(u,legacy).colonies;if(fallback.length)return fallback;const ctx=globalThis.window?.VATUnitContext,identity=globalThis.window?.VATIdentity?.current?.();const name=catalogNorm(ctx?.identityUnitName?.(identity)||identity?.unitName||identity?.unit);return String(ctx?.currentUnit?.()||'')===String(u)&&/^(CENTRO DE SALUD |C S |CS )?VENUSTIANO CARRANZA$/.test(name)?entries(colonyTemplate.map(name=>({name,aliases:seedAliases[catalogNorm(name)]||[]}))):[]}
function writeCatalog(u,items,storage=localStorage){if(!u)throw Error('Unidad no disponible');storage.setItem(catalogKey(u),JSON.stringify({version:1,unitId:u,colonies:entries(items)}))}
function parseCatalog(txt){let items=[];for(const line of String(txt).split(/\r?\n/).filter(x=>x.trim())){const [name,...rest]=line.split('|');items=upsert(items,'',name,rest.join('|').split(',').map(x=>x.trim()).filter(Boolean))};return items}
function entityCode(label){return Object.keys(birthEntities).find(k=>norm(birthEntities[k])===norm(label))||'XX'}
function draftForForm(){return provisionalCurp({pat:val('pPat'),mat:val('pMat'),name:val('pName'),birth:val('pBirth'),sex:val('pSex')},entityCode(val('pBirthState')),new Date().toISOString().slice(0,10))}
function admin(){const u=window.VATIdentity?.current?.();return !!context()&&['ADMINISTRADOR','SUPERADMIN','SUPER ADMINISTRADOR'].includes(norm(u?.role))}

function context(){
 const u=window.VATIdentity?.current?.(),ctx=window.VATUnitContext,unit=String(ctx?.currentUnit?.()||''),actor=String(u?.cloudAuthId||u?.userId||u?.id||'');
 if(!u||!actor||!unit||!ctx?.ready?.()||String(ctx.identityUnit(u))!==unit||!window.VATIdentity.allowed?.('patients')||!window.VATIdentity.allowed?.('vaccination')||!$('app')||$('app').classList.contains('hidden'))return null;
 return {actor,unit};
}
function same(a,b){return !!a&&!!b&&a.actor===b.actor&&a.unit===b.unit}
function localRows(unit){return (window.data?.patients||[]).filter(p=>p&&p.id!=null&&!p._globalReference&&!p.deleted&&!p._deleted&&String(p.registeredUnitId||'')===unit)}
function home(){return $('title')?.textContent.trim()==='Pacientes'&&!!$('pSearch')&&!!$('vatPatientRegistration')}
function field(id){return $(id)?.closest('.field')}
function css(){if($('vatRapidProductionStyle'))return;let s=node('style');s.id='vatRapidProductionStyle';s.textContent=`
#view.vat-rapid-new #vatCurpCalcBox{display:none!important}.vr-curp-actions,.vr-colony-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:5px;align-items:center}.vr-curp-actions output{flex-basis:100%;font-size:13px}.vr-colonies{max-height:200px;overflow:auto;border:1px solid #cbd5e1;border-radius:8px;background:white;color:#18394b}.vr-colonies>div{padding:9px;cursor:pointer}.vr-colonies [aria-selected=true]{background:#e6f2fa}.vr-catalog-dialog{max-width:min(620px,94vw);max-height:90vh;box-sizing:border-box;padding:16px;border:1px solid #cbd5e1;border-radius:14px}.vr-catalog-dialog textarea{width:100%;box-sizing:border-box;display:block;margin-bottom:8px;font-size:16px}.vr-catalog-dialog::backdrop{background:#0f172a99}
#vatRapidEntry{border-radius:10px;white-space:nowrap}
#vatMobileNav{display:none}
@media(max-width:1100px){
#app:not(.hidden) #vatMobileNav{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));position:fixed;bottom:0;left:0;right:0;z-index:900;background:#075f8f;border-top:1px solid #cbd5e1;padding:5px 4px calc(5px + env(safe-area-inset-bottom,0px));gap:3px;min-height:62px}
#vatMobileNav button{font-size:11px;line-height:1.2;white-space:normal;min-width:0;border:0;color:white;background:transparent;padding:7px 2px;border-radius:8px}
#vatMobileNav button[aria-current="page"]{background:#ffffff29;font-weight:700}
#vatMobileNav button span{display:block;font-size:20px;margin-bottom:3px}
#app:has(#vatMobileNav) .main{padding-bottom:calc(92px + env(safe-area-inset-bottom,0px))!important}
#app:has(#vatMobileNav) .side:not(.vat-mobile-menu-open) #nav{display:none!important}
#app .side.vat-mobile-menu-open{display:flex!important}
}
@media print{#vatMobileNav{display:none!important}}
#view.vat-rapid-production> :not(#vatRapidProductionPanel):not(#vatPatientRegistration){display:none!important}
#view.vat-rapid-production:not(.vat-rapid-new)>#vatPatientRegistration{display:none!important}
#view.vat-rapid-production #vatRapidProductionPanel,#view.vat-rapid-production #vatPatientRegistration{max-width:960px;margin:10px auto;width:100%;box-sizing:border-box;border-radius:16px;padding:clamp(14px,2.5vw,24px)}
#vatRapidProductionPanel .vr-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px}
#vatRapidProductionPanel h2{margin:0;color:#174b65}
#vatRapidProductionPanel .vr-search{width:100%;box-sizing:border-box;border-radius:10px;padding:12px;margin:12px 0}
#vatRapidProductionPanel .vr-results{display:grid;gap:7px}
#vatRapidProductionPanel .vr-results button{text-align:left;white-space:normal;padding:11px;border-radius:10px}
#view.vat-rapid-new #vatPatientRegistration>.two{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px 14px}
#view.vat-rapid-new #vatPatientRegistration>.two>div:not(.field){display:contents}
.vr-form-grid{display:grid;gap:10px;margin:10px 0}.vr-curp-line{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:10px;align-items:end}.vr-name-line,.vr-demographic-line{display:grid;gap:10px;grid-template-columns:repeat(3,minmax(0,1fr))}.vr-demographic-line{grid-template-columns:repeat(4,minmax(0,1fr))}.vr-form-grid .field{min-width:0}.vr-curp-line .vr-curp-actions{margin:0}.vr-curp-line .vr-curp-actions button{white-space:normal}.vat-rapid-new #vatPatientAddressSection{max-width:760px;margin-inline:auto}.vat-rapid-new #vatPatientAddressSection .field{min-width:0}@media(max-width:1100px){.vr-curp-line{grid-template-columns:1fr}.vr-demographic-line{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:480px){.vr-name-line{grid-template-columns:1fr}}
#view.vat-rapid-new #vatPatientRegistration .field{min-width:0;margin:0 0 6px}
#view.vat-rapid-new #vatPatientRegistration input:not([type=checkbox]),#view.vat-rapid-new #vatPatientRegistration select{min-width:0;width:100%;box-sizing:border-box;border-radius:10px;min-height:42px}
#view.vat-rapid-new #vatPatientRegistration .vat-address-exact-order{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px 14px}
#view.vat-rapid-new:not(.vat-rapid-expanded) #vatPatientRegistration .vr-optional{display:none!important}
#view.vat-rapid-new #vatPatientRegistration #vatSaveNewPatient{margin-top:12px}
@media(max-width:800px){#view.vat-rapid-new #vatPatientRegistration>.two,#view.vat-rapid-new #vatPatientRegistration .vat-address-exact-order{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:480px){#view.vat-rapid-new #vatPatientRegistration>.two,#view.vat-rapid-new #vatPatientRegistration .vat-address-exact-order{grid-template-columns:minmax(0,1fr)}}
`;document.head.append(s)}
function close(){generation++;mode=null;pending=null;const v=$('view');v?.classList.remove('vat-rapid-production','vat-rapid-new','vat-rapid-expanded');$('vatRapidProductionPanel')?.remove();if(home())window.quick?.('patients')}
function fail(msg){let e=$('vatRapidStatus')||$('pMsg');if(e)e.textContent=msg}
function updateAge(){let e=$('vatRapidAge'),b=val('pBirth');if(!e)return;let t=new Date(),parts=b.split('-').map(Number);if(parts.length!==3||!parts[0]){e.textContent='';return}let m=(t.getFullYear()-parts[0])*12+t.getMonth()+1-parts[1]-(t.getDate()<parts[2]?1:0);e.textContent=m<0?'':m<12?'Edad: '+m+' meses':'Edad: '+Math.floor(m/12)+' años, '+m%12+' meses'}
function prepareCurp(){
 const input=$('pCurp');if(!input||$('vatRapidCurpDraft'))return;
 // Remove only a known, unconfirmed legacy estimate, never a user-entered official value.
 if(input.value&&input.value===input.dataset.vatLastGenerated&&input.dataset.vatCurpConfirmed!=='1'){input.value='';input.dispatchEvent(new Event('input',{bubbles:true}))}
 input.placeholder='CURP del documento (opcional)';
 const draft=node('output');draft.id='vatRapidCurpDraft';draft.className='muted';draft.setAttribute('aria-live','polite');
 const generate=button('Generar CURP provisional',()=>{
  if(!same(mode,context()))return;
  const value=draftForForm();draft.dataset.value=value;
  draft.textContent=value?value+' · Pendiente de verificar con documento oficial.':'Completa nombres, apellidos, nacimiento y sexo.';
  complete.hidden=!value||entityCode(val('pBirthState'))==='XX'||!!val('pCurp');
 });
 const complete=button('Completar con documento',()=>{
  if(!same(mode,context())||!draft.dataset.value||draft.dataset.value!==draftForForm()||val('pCurp'))return;
  input.value=draft.dataset.value.slice(0,16);input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();
 });complete.hidden=true;
 const host=node('div');host.className='vr-curp-actions';const renapo=button('Consultar RENAPO',()=>window.open('https://www.gob.mx/curp/','_blank','noopener,noreferrer'));host.append(generate,renapo,complete,draft);input.insertAdjacentElement('afterend',host);
 const update=()=>{draft.dataset.value='';draft.textContent='';complete.hidden=true};
 for(const id of ['pPat','pMat','pName','pBirth','pSex','pBirthState']){const x=$(id);x?.addEventListener('input',update);x?.addEventListener('change',update)}
 input.addEventListener('input',()=>{complete.hidden=!!val('pCurp')||!draft.dataset.value||entityCode(val('pBirthState'))==='XX'});
}
function configureColonies(token,onSaved){
 if(!same(token,context())||!admin())return;
 const dialog=node('dialog');dialog.className='vr-catalog-dialog';dialog.setAttribute('aria-label','Catálogo de colonias de la unidad');
 const title=node('h3','Catálogo de colonias');const help=node('p','Configuración local de esta unidad y dispositivo. Una colonia por línea; agrega variantes con | y comas. No modifica domicilios existentes.');
 const area=node('textarea');area.rows=9;area.setAttribute('aria-label','Colonias y variantes');area.value=catalogFor(token.unit).map(x=>x.name+(x.aliases.length?' | '+x.aliases.join(', '):'')).join('\n');
 const msg=node('p');msg.setAttribute('role','status');
 const seed=button('Usar lista de Venustiano Carranza',()=>{if(!same(token,context())||!admin())return;if(area.value.trim()&&!confirm('¿Reemplazar el texto del catálogo? No se guardará hasta confirmar.'))return;area.value=colonyTemplate.map(x=>x+(seedAliases[catalogNorm(x)]?' | '+seedAliases[catalogNorm(x)].join(', '):'')).join('\n')});
 const save=button('Guardar catálogo',()=>{if(!same(token,context())||!admin()){msg.textContent='Cambió la unidad o el permiso. Cierra la ventana.';return}try{writeCatalog(token.unit,parseCatalog(area.value));dialog.close();onSaved()}catch(e){msg.textContent=e.message}});
 dialog.append(title,help,area,seed,save,button('Cancelar',()=>dialog.close()),msg);document.body.append(dialog);const onUnit=()=>{if(!same(token,context()))dialog.close()};window.addEventListener('vat:unit-context-changed',onUnit);dialog.addEventListener('close',()=>{window.removeEventListener('vat:unit-context-changed',onUnit);dialog.remove()});dialog.showModal();
}
function prepareNeighborhood(){
 const input=$('pAddrNeighborhood');if(!input||$('vatRapidColonyOptions'))return;
 const list=node('div');list.id='vatRapidColonyOptions';list.className='vr-colonies';list.hidden=true;list.setAttribute('role','listbox');list.setAttribute('aria-label','Colonias de la unidad');
 input.removeAttribute('list');input.placeholder='Escribe o elige una colonia';input.setAttribute('role','combobox');input.setAttribute('aria-label','Colonia');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-controls',list.id);input.setAttribute('aria-expanded','false');
 let items=[],active=-1;
 function closeList(){list.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');active=-1}
 function select(name){if(!same(mode,context()))return;input.value=name;input.dispatchEvent(new Event('change',{bubbles:true}));closeList()}
 function paint(){[...list.children].forEach((e,i)=>e.setAttribute('aria-selected',String(i===active)));if(active>=0){input.setAttribute('aria-activedescendant',list.children[active].id);list.children[active].scrollIntoView?.({block:'nearest'})}}
 function show(all=false){if(!same(mode,context()))return closeList();items=suggestions(catalogFor(mode.unit),all?'':input.value,'colonies').slice(0,80);active=-1;list.replaceChildren();if(!items.length)list.append(node('p','Sin coincidencias. Puedes escribir otra colonia.'));for(const [i,name] of items.entries()){const o=node('div',name);o.id='vatRapidColonyOption'+i;o.setAttribute('role','option');o.setAttribute('aria-selected','false');o.onmousedown=e=>e.preventDefault();o.onclick=()=>select(name);list.append(o)}list.hidden=false;input.setAttribute('aria-expanded','true')}
 const toggle=button('▾',()=>list.hidden?show(true):closeList());toggle.setAttribute('aria-label','Mostrar colonias');
 const controls=node('div');controls.className='vr-colony-actions';controls.append(toggle);if(admin())controls.append(button('Configurar colonias',()=>configureColonies({...mode},()=>show(true))));
 input.insertAdjacentElement('afterend',controls);controls.insertAdjacentElement('afterend',list);
 input.addEventListener('input',()=>show());input.addEventListener('blur',()=>setTimeout(closeList,150));
 input.addEventListener('keydown',e=>{if(e.key==='Escape'||e.key==='Tab')return closeList();if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(list.hidden)show();if(items.length){active=active<0?(e.key==='ArrowDown'?0:items.length-1):(active+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;paint()}}else if(e.key==='Enter'&&!list.hidden&&active>=0){e.preventDefault();e.stopPropagation();select(items[active])}});
}
function prepareNew(){
 const v=$('view'),form=$('vatPatientRegistration');
 if(!form||!same(mode,context()))return;
 window.vatTogglePatientRegistration?.(true);
 // Same form, same controls, same save handler. Moving the element preserves native listeners.
 v.append(form);v.classList.add('vat-rapid-new');
 if(!$('pRapidCoverage')){
  const f=node('div');f.className='field';let label=node('label','Derechohabiencia');label.htmlFor='pRapidCoverage';let sel=node('select');sel.id='pRapidCoverage';sel.append(new Option('Seleccionar',''));for(const [name,code] of Object.entries(coverage))sel.append(new Option(code+' · '+name,name));
  sel.addEventListener('keydown',e=>{const item=Object.keys(coverage).find(k=>coverage[k]===e.key);if(item&&!e.ctrlKey&&!e.altKey&&!e.metaKey){e.preventDefault();sel.value=item}});
  f.append(label,sel);field('pSex')?.insertAdjacentElement('afterend',f);
  const age=node('small');age.id='vatRapidAge';age.setAttribute('aria-live','polite');field('pBirth')?.append(age);$('pBirth')?.addEventListener('input',updateAge);
 }
 // A neutral sex option avoids silently inheriting the old default.
 const sex=$('pSex');if(sex&&!Array.from(sex.options).some(o=>o.value==='')){sex.insertBefore(new Option('Seleccionar',''),sex.firstChild);sex.value=''}
 const optional=['pMedicalRecord','pGuardian','pPhone','pMotherName','pMotherBirth','pAddrBetween1','pAddrBetween2','pAddrBehind','pAddrMunicipality','pAddrState','pAddrPostal'];
 optional.forEach(id=>field(id)?.classList.add('vr-optional'));form.querySelector('[data-vat-patient-territory="p"]')?.classList.add('vr-optional');
 $('pWhatsAppConsent')?.closest('.notice')?.classList.add('vr-optional');
 const address=$('vatPatientAddressSection');address?.querySelectorAll(':scope > .row,:scope > p').forEach(e=>e.classList.add('vr-optional'));
 if(!$('vatRapidMore')){let more=button('Mostrar datos adicionales y censo',()=>{const expanded=v.classList.toggle('vat-rapid-expanded');more.textContent=expanded?'Ocultar datos adicionales':'Mostrar datos adicionales y censo';more.setAttribute('aria-expanded',String(expanded))});more.id='vatRapidMore';more.setAttribute('aria-expanded','false');$('vatSaveNewPatient')?.insertAdjacentElement('beforebegin',more)}
 const save=$('vatSaveNewPatient');if(save&&!save.disabled)save.textContent='Guardar y seleccionar vacunas';
 const h=form.querySelector('h3');if(h)h.textContent='Registrar paciente';
 const closeBtn=Array.from(form.querySelectorAll('button')).find(b=>b.textContent.trim()==='Cerrar');if(closeBtn)closeBtn.onclick=close;
 prepareCurp();prepareNeighborhood();if(!form.querySelector('.vr-form-grid')){const grid=node('div');grid.className='vr-form-grid';const old=form.querySelector(':scope > .two');if(old){old.before(grid);for(const [cls,ids] of [['vr-curp-line',['pCurp']],['vr-name-line',['pPat','pMat','pName']],['vr-demographic-line',['pBirth','pBirthState','pSex','pRapidCoverage']]]){const line=node('div');line.className=cls;for(const id of ids){const item=field(id);if(item)line.append(item)}if(cls==='vr-curp-line'){const actions=form.querySelector('.vr-curp-actions');if(actions)line.append(actions)}grid.append(line)}}}updateAge();$('pCurp')?.focus();
}
async function openVaccination(p,token){
 if(!same(token,context())||!localRows(token.unit).some(x=>String(x.id)===String(p.id)))throw Error('La unidad o el paciente cambió. Vuelve a buscarlo.');
 if(typeof window.vatOpenVaccinationFor!=='function')throw Error('No se encontró el registro de vacunación.');
 await window.vatOpenVaccinationFor(p.id);
}
function showResults(){const query=norm(val('vatRapidSearch')),results=$('vatRapidResults');if(!results)return;results.replaceChildren();if(!same(mode,context())||query.length<2)return;
 const rows=localRows(mode.unit).filter(p=>query.split(/\s+/).every(w=>norm([p.pat,p.mat,p.name,p.curp].join(' ')).includes(w))).slice(0,15);
 for(const p of rows){let b=button([p.pat,p.mat,p.name].filter(Boolean).join(' ')+' · '+String(p.birth||'Sin nacimiento')+(p.curp?' · '+p.curp:''),async()=>{if(pending)return;const t=mode;pending={};b.disabled=true;try{await openVaccination(p,t)}catch(e){fail(e.message);b.disabled=false}finally{pending=null}});results.append(b)}
 if(!rows.length)results.append(node('p','Sin coincidencias en esta unidad. Si existe en otra unidad, usa la búsqueda habitual de Pacientes.'));
}
function open(){const c=context();if(!c||!home()||mode)return;mode=c;generation++;const v=$('view'),panel=node('section');panel.id='vatRapidProductionPanel';panel.className='card';let header=node('div');header.className='vr-head';header.append(node('h2','⚡ Captura rápida'),button('Volver a pacientes',close));let s=node('input');s.id='vatRapidSearch';s.className='vr-search';s.type='search';s.placeholder='Nombre, apellidos o CURP';s.setAttribute('aria-label',s.placeholder);s.oninput=showResults;let results=node('div');results.id='vatRapidResults';results.className='vr-results';let status=node('p');status.id='vatRapidStatus';status.setAttribute('role','status');const next=button('+ Paciente nuevo',()=>{s.hidden=true;results.hidden=true;next.hidden=true;prepareNew()});panel.append(header,s,results,next,status);v.prepend(panel);v.classList.add('vat-rapid-production');s.focus()}
function validate(){if(!mode||!$('view')?.classList.contains('vat-rapid-new'))return null;if(!same(mode,context()))return 'La sesión o la unidad cambió. Regresa a Pacientes.';if(!val('pPat')&&!val('pMat'))return 'Captura al menos un apellido.';if(!['Masculino','Femenino'].includes(val('pSex')))return 'Selecciona sexo.';if(!Object.hasOwn(coverage,val('pRapidCoverage')))return 'Selecciona derechohabiencia.';if(!val('pAddrStreet')||!val('pAddrNumber')||!val('pAddrNeighborhood'))return 'Captura calle, número (o S/N) y colonia.';if(val('pCurp')&&val('pCurp')===$('pCurp')?.dataset.vatLastGenerated&&$('pCurp')?.dataset.vatCurpConfirmed!=='1')return 'El CURP estimado no es oficial. Borra el campo o captura el documento.';if(val('pCurp')&&!officialCurpFormat(val('pCurp').toUpperCase()))return 'Completa la CURP con el documento o deja vacío el campo oficial.';const input=$('pAddrNeighborhood');input.value=resolve(input.value,catalogFor(mode.unit));return null}
function fields(){let v=val('pRapidCoverage');if(!mode||!same(mode,context())||!Object.hasOwn(coverage,v))return {};const d=$('vatRapidCurpDraft')?.dataset.value;return {healthCoverage:v,healthCoverageCode:coverage[v],rapidRegistration:true,...(!val('pCurp')&&d&&d===draftForForm()?{provisionalCurp:d,curpStatus:'provisional'}:{})}}
function captureTicket(){return mode&&same(mode,context())&&$('view')?.classList.contains('vat-rapid-new')?{...mode,generation}:null}
function afterRegistration(p,ticket){if(!ticket||ticket.generation!==generation||!same(ticket,context()))return false;try{const data=JSON.parse(localStorage.getItem('vat_v1_data')||'{}');if(!data.patients?.some(x=>String(x.id)===String(p.id)))return false}catch{return false}openVaccination(p,ticket).catch(()=>{fail('Paciente guardado. Abre su expediente desde Pacientes para registrar vacunas.');if(ticket.generation===generation&&same(ticket,context())&&$('view')?.classList.contains('vat-rapid-new'))window.patientRecord?.(p.id)});return true}
function mobileNav(){
 const app=$('app'),nav=$('nav'),side=app?.querySelector('.side');if(!app||!nav||!side)return;
 const routes=[['patients','Pacientes','♙'],['qrCenter','Leer QR','▦'],['inventory','Inventario','▤'],['vaccinatedToday','Vacunados hoy','✓']];
 const controls=[...nav.querySelectorAll('button')],find=id=>controls.find(b=>b.dataset.route===id||b.getAttribute('onclick')?.includes("'"+id+"'"));
 const allowed=routes.filter(([id])=>find(id)&&window.VATIdentity?.allowed?.(id));if(!allowed.length){$('vatMobileNav')?.remove();return}
 let bar=$('vatMobileNav');const state=allowed.map(([id])=>id+':'+find(id).classList.contains('active')).join('|');if(bar?.dataset.state===state)return;
 if(!bar){bar=node('nav');bar.id='vatMobileNav';bar.setAttribute('aria-label','Accesos rápidos');app.append(bar)}bar.dataset.state=state;bar.replaceChildren();
 for(const [id,label,icon] of allowed){const b=button(label,()=>{side.classList.remove('vat-mobile-menu-open');const target=[...nav.querySelectorAll('button')].find(x=>x.dataset.route===id||x.getAttribute('onclick')?.includes("'"+id+"'"));if(window.VATIdentity?.allowed?.(id))target?.click()});const i=node('span',icon);i.setAttribute('aria-hidden','true');b.prepend(i);if(find(id).classList.contains('active'))b.setAttribute('aria-current','page');bar.append(b)}
 const more=button('Más',()=>{if(side.classList.toggle('vat-mobile-menu-open'))side.scrollIntoView({block:'start'});});const i=node('span','☰');i.setAttribute('aria-hidden','true');more.prepend(i);bar.append(more);
}
function refresh(){css();mobileNav();const v=$('view');if(!v)return;if(mode&&(!$('vatRapidProductionPanel')||!same(mode,context()))){generation++;mode=null;pending=null;v.classList.remove('vat-rapid-production','vat-rapid-new','vat-rapid-expanded');$('vatRapidProductionPanel')?.remove()}
 if(!home()||!context()||$('vatRapidEntry'))return;const b=Array.from(v.querySelectorAll('button')).find(e=>e.textContent.includes('Registrar nuevo paciente'));if(b){const e=button('⚡ Atención rápida',open);e.id='vatRapidEntry';b.insertAdjacentElement('afterend',e);b.parentElement.style.flexWrap='wrap'}}
if(typeof module==='object'&&module.exports){module.exports={provisionalCurp,officialCurpFormat,entityCode,catalogFor,writeCatalog,parseCatalog,suggestions,resolve,colonyTemplate};return;}
window.VATRapidProduction={validate,fields,captureTicket,afterRegistration};
document.addEventListener('DOMContentLoaded',refresh);setInterval(refresh,400);
window.addEventListener('vat:unit-context-changed',()=>{if(mode&&!same(mode,context()))close()});
})();

