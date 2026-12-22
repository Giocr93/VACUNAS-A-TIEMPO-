(function(){
'use strict';
const $=id=>document.getElementById(id), norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim();
const coverage=Object.freeze({'SSA':'1','IMSS':'2','ISSSTE':'3','IMSS Bienestar':'4','SEDENA':'5','SEMAR':'6','PEMEX':'7','DIF':'8','Otros':'9'});
const val=id=>String($(id)?.value||'').trim();
const node=(tag,text)=>{let e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
const button=(label,fn)=>{let b=node('button',label);b.type='button';b.className='btn secondary';b.onclick=fn;return b};
let mode=null, generation=0, pending=null;
function context(){
 const u=window.VATIdentity?.current?.(),ctx=window.VATUnitContext,unit=String(ctx?.currentUnit?.()||''),actor=String(u?.cloudAuthId||u?.userId||u?.id||'');
 if(!u||!actor||!unit||!ctx?.ready?.()||String(ctx.identityUnit(u))!==unit||!window.VATIdentity.allowed?.('patients')||!window.VATIdentity.allowed?.('vaccination')||!$('app')||$('app').classList.contains('hidden'))return null;
 return {actor,unit};
}
function same(a,b){return !!a&&!!b&&a.actor===b.actor&&a.unit===b.unit}
function localRows(unit){return (window.data?.patients||[]).filter(p=>p&&p.id!=null&&!p._globalReference&&!p.deleted&&!p._deleted&&(!p.registeredUnitId||String(p.registeredUnitId)===unit))}
function home(){return $('title')?.textContent.trim()==='Pacientes'&&!!$('pSearch')&&!!$('vatPatientRegistration')}
function field(id){return $(id)?.closest('.field')}
function css(){if($('vatRapidProductionStyle'))return;let s=node('style');s.id='vatRapidProductionStyle';s.textContent=`
#vatRapidEntry{border-radius:10px;white-space:nowrap}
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
 updateAge();$('pPat')?.focus();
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
function open(){const c=context();if(!c||!home()||mode)return;mode=c;generation++;const v=$('view'),panel=node('section');panel.id='vatRapidProductionPanel';panel.className='card';let header=node('div');header.className='vr-head';header.append(node('h2','⚡ Atención rápida'),button('Volver a pacientes',close));let s=node('input');s.id='vatRapidSearch';s.className='vr-search';s.type='search';s.placeholder='Nombre, apellidos o CURP';s.setAttribute('aria-label',s.placeholder);s.oninput=showResults;let results=node('div');results.id='vatRapidResults';results.className='vr-results';let status=node('p');status.id='vatRapidStatus';status.setAttribute('role','status');const next=button('+ Paciente nuevo',()=>{s.hidden=true;results.hidden=true;next.hidden=true;prepareNew()});panel.append(header,s,results,next,status);v.prepend(panel);v.classList.add('vat-rapid-production');s.focus()}
function validate(){if(!mode||!$('view')?.classList.contains('vat-rapid-new'))return null;if(!same(mode,context()))return 'La sesión o la unidad cambió. Regresa a Pacientes.';if(!val('pPat')&&!val('pMat'))return 'Captura al menos un apellido.';if(!['Masculino','Femenino'].includes(val('pSex')))return 'Selecciona sexo.';if(!Object.hasOwn(coverage,val('pRapidCoverage')))return 'Selecciona derechohabiencia.';if(!val('pAddrStreet')||!val('pAddrNumber')||!val('pAddrNeighborhood'))return 'Captura calle, número (o S/N) y colonia.';return null}
function fields(){let v=val('pRapidCoverage');return mode&&same(mode,context())&&Object.hasOwn(coverage,v)?{healthCoverage:v,healthCoverageCode:coverage[v],rapidRegistration:true}:{}}
function captureTicket(){return mode&&same(mode,context())&&$('view')?.classList.contains('vat-rapid-new')?{...mode,generation}:null}
function afterRegistration(p,ticket){if(!ticket||ticket.generation!==generation||!same(ticket,context())||!$('vatRapidProductionPanel'))return false;try{const data=JSON.parse(localStorage.getItem('vat_v1_data')||'{}');if(!data.patients?.some(x=>String(x.id)===String(p.id)))return false}catch{return false}openVaccination(p,ticket).catch(()=>{fail('Paciente guardado. Abre su expediente desde Pacientes para registrar vacunas.');if(same(ticket,context()))window.patientRecord?.(p.id)});return true}
function refresh(){css();const v=$('view');if(!v)return;if(mode&&(!$('vatRapidProductionPanel')||!same(mode,context()))){generation++;mode=null;pending=null;v.classList.remove('vat-rapid-production','vat-rapid-new','vat-rapid-expanded');$('vatRapidProductionPanel')?.remove()}
 if(!home()||!context()||$('vatRapidEntry'))return;const b=Array.from(v.querySelectorAll('button')).find(e=>e.textContent.includes('Registrar nuevo paciente'));if(b){const e=button('⚡ Captura rápida',open);e.id='vatRapidEntry';b.insertAdjacentElement('afterend',e);b.parentElement.style.flexWrap='wrap'}}
window.VATRapidProduction={validate,fields,captureTicket,afterRegistration};
document.addEventListener('DOMContentLoaded',refresh);setInterval(refresh,400);
window.addEventListener('vat:unit-context-changed',()=>{if(mode&&!same(mode,context()))close()});
})();
