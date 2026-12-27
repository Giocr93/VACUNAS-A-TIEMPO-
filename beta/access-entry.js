(function(root){
"use strict";
// Only installed by the isolated, no-cloud beta build. The local role is a UI hint, not authorization.
function demoAdmin(){try{const u=root.VATIdentity?.current?.()||root.VAT_ACTIVE_USER||root.getCurrentUser?.()||{};return !!document.getElementById("vatBetaWarning")&&root.VATCloud?.configured?.()===false&&!!document.querySelector('#app:not(.hidden)')&&['administrador','superadmin','super_administrador'].includes(String(u.role||'').toLowerCase());}catch{return false}}
function mount(){
 const id="vatAccessBetaBtn",old=document.getElementById(id),top=document.querySelector('.top .row');
 if(!top||!demoAdmin()){old?.remove();return}
 if(old)return;
 const b=document.createElement('button');b.id=id;b.type='button';b.className='btn secondary';b.textContent='Gestión de accesos · BETA';b.title='Demostración sin permisos reales';
 b.onclick=()=>{if(demoAdmin())location.href='./access-control/index.html'};
 const unit=document.getElementById('vatSuperAdminUnitsBtn');if(unit?.parentElement===top)unit.insertAdjacentElement('afterend',b);else top.append(b);
}
document.addEventListener('DOMContentLoaded',mount);root.addEventListener('vat:offline-login',mount);root.addEventListener('hashchange',mount);setInterval(mount,700);
})(window);
