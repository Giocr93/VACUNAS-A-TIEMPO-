/* Candidate administrative summary: no raw patient rows, snapshots or remote vaccination details. */
(function(root){
'use strict';
const doc=root.document;let panel=null,sequence=0;
function context(){const u=root.VATIdentity?.current?.();const c=root.VATUnitContext;return navigator.onLine&&u?.role==='administrador'&&u.id&&c?.ready?.()&&c.identityUnit?.(u)===c.currentUnit?.()&&root.VATCloud?.configured?.()?String(u.id)+'|'+c.currentUnit():''}
function clear(){sequence++;if(panel){panel.remove();panel=null}}
function el(t,v){const n=doc.createElement(t);if(v!=null)n.textContent=v;return n}
async function open(){
 const scope=context();if(!scope||panel)return;const seq=++sequence,p=el('dialog');panel=p;
 p.style.cssText='width:min(92vw,720px);max-height:85vh;overflow:auto;padding:20px;border:1px solid #dbe5e1;border-radius:14px';
 const close=el('button','Cerrar');close.className='btn secondary';close.onclick=clear;p.append(close,el('h2','Unidades · resumen administrativo'),el('p','Pacientes registrados por unidad. Para consultar un expediente individual utiliza Consulta nacional.'));
 const status=el('p','Consultando…');status.setAttribute('role','status');p.append(status);doc.body.append(p);p.addEventListener('close',clear,{once:true});p.showModal();
 try{const c=await root.VATCloud.getClient();const r=await c.rpc('vat_national_admin_units');if(seq!==sequence||context()!==scope){if(panel===p)clear();return}if(r.error||!Array.isArray(r.data))throw Error('No disponible');status.textContent='';for(const u of r.data){const row=el('p');row.append(el('strong',u.unit_name||'Unidad'),doc.createTextNode(' · '+String(u.registered_patients)+' pacientes registrados'));p.append(row)}if(!r.data.length)status.textContent='No hay unidades disponibles.'}
 catch(_){if(panel===p)status.textContent='No fue posible consultar el resumen autorizado.'}
}
function install(){const parent=doc.querySelector('.top .row');const existing=doc.getElementById('vatSuperAdminUnitsBtn');if(!context()||!parent){existing?.remove();if(panel)clear();return}if(existing)return;const b=el('button','🌐 UNIDADES');b.id='vatSuperAdminUnitsBtn';b.className='btn secondary';b.onclick=open;parent.append(b)}
let pending=false;new MutationObserver(()=>{if(!pending){pending=true;queueMicrotask(()=>{pending=false;install()})}}).observe(doc.body,{childList:true,subtree:true});
root.addEventListener('offline',clear);root.addEventListener('pagehide',clear);doc.addEventListener('visibilitychange',()=>{if(doc.hidden)clear();else install()});
root.VATSuperAdminUnits={open,readonly:true,build:'2.3.4.40'};install();
})(window);
