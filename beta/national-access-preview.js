/* VAT national access: isolated demonstration. No network or real patient data. */
(() => {
  'use strict';
  if (window.VATCloud?.configured?.() !== false) return;
  const fixtures = Object.freeze({curp:'TEST200101HXXABC00',birth:'2001-01-01',name:'Paciente de prueba',origin:'Unidad ficticia A'});
  let granted=false, encounter=false, events=[];
  function open(){
    if(document.getElementById('vatNationalDemo')) return;
    const dialog=document.createElement('dialog');
    dialog.id='vatNationalDemo';
    dialog.style.cssText='border:0;border-radius:20px;padding:22px;width:min(95vw,620px);max-height:88vh;overflow:auto;box-shadow:0 20px 70px #16364655;color:#18354c;background:#fff';
    dialog.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><h2 style="margin:0">Consulta nacional</h2><button type="button" class="btn secondary" data-close>Cerrar</button></div><p class="notice">Simulación aislada: únicamente datos ficticios. No conecta con Supabase ni permite aplicar vacunas.</p><section class="card section"><h3>Consentimiento del paciente</h3><p>Unidad de origen: A. En el sistema real se comprobará identidad, representación y documento firmado.</p><button class="btn secondary" data-consent></button></section><form class="card section" data-search><h3>Consulta desde unidad B</h3><p>Perfil de enfermería autorizado.</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px"><label>CURP ficticia<input name="curp" readonly value="TEST200101HXXABC00"></label><label>Nacimiento<input type="date" name="birth" readonly value="2001-01-01"></label></div><label style="display:flex;gap:8px;margin:12px 0;align-items:center"><input type="checkbox" required name="verified"> Confirmé la identidad del paciente y que está en atención.</label><button class="btn primary" type="submit">Consultar expediente</button></form><section class="card section" aria-live="polite" data-result></section><details><summary>Bitácora de prueba</summary><ul data-log></ul></details>';
    document.body.append(dialog);
    const result=dialog.querySelector('[data-result]'), consent=dialog.querySelector('[data-consent]'), log=dialog.querySelector('[data-log]');
    function refresh(){
      consent.textContent=granted?'Revocar consentimiento ficticio':'Autorizar padrón nacional (prueba)';
      log.replaceChildren(...events.map(t=>{const el=document.createElement('li');el.textContent=t;return el;}));
      if(!encounter)result.textContent='No hay expediente abierto.';
    }
    consent.onclick=()=>{granted=!granted;encounter=false;events.push(granted?'Unidad A: consentimiento registrado':'Unidad A: consentimiento revocado');refresh();};
    dialog.querySelector('[data-search]').onsubmit=e=>{
      e.preventDefault();
      const data=new FormData(e.currentTarget);
      encounter=granted&&data.get('curp')===fixtures.curp&&data.get('birth')===fixtures.birth&&data.has('verified');
      events.push('Unidad B: '+(encounter?'consulta clínica autorizada':'consulta sin resultado autorizado'));refresh();
      if(!encounter){result.textContent='No hay un expediente disponible para esta consulta. Revisa la autorización con el paciente; no implica ausencia de vacunas.';return;}
      const title=document.createElement('h3');title.textContent=fixtures.name;
      const detail=document.createElement('p');detail.textContent='Unidad de origen: A · Historial ilustrativo, no utilizable clínicamente.';
      const vaccine=document.createElement('p');vaccine.textContent='Registro ficticio · Dosis 1 · 01/01/2020';
      const correction=document.createElement('button');correction.type='button';correction.className='btn secondary';correction.textContent='Solicitar corrección a unidad A';
      correction.onclick=()=>{if(!granted||!encounter)return;events.push('Unidad B: solicitud de corrección a origen (ficticia)');correction.disabled=true;correction.textContent='Solicitud registrada (prueba)';refresh();};
      result.replaceChildren(title,detail,vaccine,correction);
    };
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    dialog.addEventListener('close',()=>{encounter=false;dialog.remove();},{once:true});
    refresh();dialog.showModal();
  }
  function mount(){
    const search=document.getElementById('pSearch');
    if(!search||document.getElementById('vatNationalDemoEntry'))return;
    const b=document.createElement('button');b.id='vatNationalDemoEntry';b.type='button';b.className='btn secondary';b.textContent='Consulta nacional (simulación)';b.onclick=open;
    search.insertAdjacentElement('afterend',b);
  }
  new MutationObserver(mount).observe(document.body,{childList:true,subtree:true});
  mount();
})();
