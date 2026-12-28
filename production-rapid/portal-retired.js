/* Retired bearer portal. Safe account-based replacement; no clinical reads or writes. */
(function(root){
'use strict';
const FAMILY_URL='https://vacunasatiempofamilias.netlify.app/';
const SESSION_KEY='vat_family_portal_session_v19284';
const note='El Portal Familiar anterior fue retirado. En VAT Familias inicia sesión o crea una cuenta, agrega al integrante y solicita la vinculación de su cartilla existente. Los antecedentes se conservan.';
function legacyRoute(location){
 const h=String(location.hash||'').replace(/^#/,'');const q=new URLSearchParams(location.search||'');
 return h.startsWith('familia=')||q.has('familia')||(q.has('folio')&&q.has('token'));
}
function scope(){
 const c=root.VATUnitContext,u=root.VATIdentity?.current?.(),unit=String(c?.currentUnit?.()||'');
 return c?.ready?.()&&u?.id&&unit&&String(c.identityUnit?.(u)||'')===unit?unit:'';
}
function checksum(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return(h>>>0).toString(36).toUpperCase()}
function localQR(id){const unit=scope();if(!unit||id==null)return '';const p=root.VAT?.getPatientById?.(id);if(!p||p._globalReference||p._globalHistoryReference)return '';const base=['VAT3',encodeURIComponent(unit),encodeURIComponent(String(p.id))].join('|');return base+'|'+checksum(base)}
function open(){root.alert?.(note);root.open?.(FAMILY_URL,'_blank','noopener,noreferrer')}
function init(){
 try{root.sessionStorage?.removeItem(SESSION_KEY)}catch(_){}
 if(legacyRoute(root.location)){try{root.history.replaceState(null,'',root.location.pathname)}catch(_){}root.location.replace(FAMILY_URL);return}
 const node=root.document.getElementById('vatAccessLinks');
 if(node&&!node.querySelector('[data-vat-familias-retired]')){const a=root.document.createElement('a');a.dataset.vatFamiliasRetired='1';a.href=FAMILY_URL;a.rel='noopener noreferrer';a.target='_blank';a.textContent='Abrir VAT Familias';node.append(a)}
}
if(typeof module==='object'&&module.exports){module.exports={legacyRoute,checksum,FAMILY_URL};return}
root.VATFamilyPortal={version:'retired',show:open,openLanding:open,openStaff:open,generate:open,regenerate:open,invite:open,shareWhatsApp:open,copyLink:open,shareAccess:open,downloadQr:open,retryPublish:open,revoke:()=>false,close:()=>{},logout:()=>{},refresh:()=>{},getUnifiedQrPayload:localQR};
if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(typeof window==='undefined'?globalThis:window);
