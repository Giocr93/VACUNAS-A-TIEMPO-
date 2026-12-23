/* VAT national access v2: isolated demonstration. No network or real patient data. */
(() => {
  'use strict';
  if (window.VATCloud?.configured?.() !== false) return;
  const fixture = Object.freeze({curp:'TEST200101HXXABC00',birth:'01/01/2001',name:'Paciente de prueba',origin:'Unidad ficticia A'});
  let granted=false, everGranted=false, events=[];
  function open(){
    if(document.getElementById('vatNationalDemo')) return;
    let verified=false, encounter=false;
    const dialog=document.createElement('dialog');
    dialog.id='vatNationalDemo';
    dialog.style.cssText='box-sizing:border-box;border:0;border-radius:18px;padding:18px;width:min(calc(100vw - 24px),620px);max-height:85vh;overflow:auto;box-shadow:0 20px 70px #16364655;color:#18354c;background:#fff';
    dialog.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h2 style="margin:0">Consulta nacional</h2><button type="button" class="btn secondary" data-close>Cerrar</button></div>
    <p class="notice">Prueba v2 · Solo datos ficticios. No conecta con Supabase ni permite aplicar vacunas.</p>
    <section class="card section" style="margin:10px 0"><h3>1. Consentimiento del paciente</h3><p>Unidad de origen: A</p>
    <p data-consent-status role="status" style="font-weight:700"></p><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn primary" data-grant>Autorizar padrón nacional</button><button type="button" class="btn secondary" data-revoke>Revocar autorización</button></div></section>
    <section class="card section" style="margin:10px 0"><h3>2. Consulta desde unidad B</h3><p>Enfermería autorizada · Paciente ficticio</p>
    <p style="overflow-wrap:anywhere"><b>CURP:</b> ${fixture.curp}<br><b>Nacimiento:</b> ${fixture.birth}</p>
    <button type="button" class="btn secondary" data-verify aria-pressed="false" style="white-space:normal;width:100%;margin-bottom:8px">Confirmar identidad y atención</button>
    <button type="button" class="btn primary" data-search style="width:100%">Consultar expediente</button></section>
    <section class="card section" aria-live="polite" data-result style="margin:10px 0;min-height:65px"><p></p></section>
    <details><summary>Bitácora de prueba</summary><ul data-log></ul></details>`;
    document.body.append(dialog);
    const q=s=>dialog.querySelector(s);
    const result=q('[data-result]'), log=q('[data-log]');
    function showMessage(title,message,kind='neutral'){
      result.replaceChildren();
      const heading=document.createElement('h3');heading.style.margin='0 0 6px';heading.textContent=title;
      const p=document.createElement('p');p.style.margin='0';p.textContent=message;
      result.style.borderLeft='4px solid '+({ok:'#15803d',blocked:'#b91c1c',neutral:'#64748b'}[kind]);
      result.append(heading,p);
    }
    function refresh(){
      q('[data-grant]').disabled=granted;
      q('[data-revoke]').disabled=!granted;
      q('[data-consent-status]').textContent=granted?'Autorización vigente':everGranted?'Autorización revocada':'Sin autorización';
      q('[data-consent-status]').style.color=granted?'#15803d':'#b91c1c';
      q('[data-verify]').textContent=verified?'Identidad y atención confirmadas ✓':'Confirmar identidad y atención';
      q('[data-verify]').setAttribute('aria-pressed',String(verified));
      log.replaceChildren(...events.map(t=>{const li=document.createElement('li');li.textContent=t;return li;}));
    }
    function showBlocked(){
      encounter=false;
      showMessage('Consulta bloqueada',everGranted?'La autorización fue revocada. El expediente ya no está disponible para la unidad B.':'El paciente no ha autorizado el acceso nacional. No se muestran sus antecedentes.','blocked');
    }
    function search(){
      if(!granted){events.push('Unidad B: consulta bloqueada por falta de consentimiento');showBlocked();refresh();return;}
      if(!verified){encounter=false;showMessage('Confirma la identidad','Pulsa «Confirmar identidad y atención» y después vuelve a consultar.','neutral');refresh();return;}
      encounter=true;events.push('Unidad B: consulta clínica autorizada');
      showMessage('Expediente autorizado',fixture.name+' · '+fixture.origin,'ok');
      const detail=document.createElement('p');detail.textContent='Historial ilustrativo: no utilizable para decisiones clínicas.';
      const vaccine=document.createElement('p');vaccine.textContent='Registro ficticio · Dosis 1 · 01/01/2020';
      const correction=document.createElement('button');correction.type='button';correction.className='btn secondary';correction.textContent='Solicitar corrección a unidad A';
      correction.onclick=()=>{if(!granted||!encounter)return;events.push('Unidad B: solicitud de corrección a origen (ficticia)');correction.disabled=true;correction.textContent='Solicitud registrada (prueba)';refresh();};
      result.append(detail,vaccine,correction);refresh();
    }
    q('[data-grant]').onclick=()=>{
      if(granted)return;granted=true;everGranted=true;encounter=false;events.push('Unidad A: consentimiento registrado');
      showMessage('Autorización otorgada','Confirma la identidad y consulta desde la unidad B.','ok');refresh();
    };
    q('[data-revoke]').onclick=()=>{
      if(!granted)return;granted=false;encounter=false;verified=false;events.push('Unidad A: consentimiento revocado');showBlocked();refresh();
    };
    q('[data-verify]').onclick=()=>{
      verified=!verified;
      if(!verified){encounter=false;showMessage('Identidad sin confirmar','Confirma nuevamente para abrir el expediente.');}
      else if(!granted)showBlocked();
      else showMessage('Identidad confirmada','Ahora puedes consultar el expediente.','ok');
      refresh();
    };
    q('[data-search]').onclick=search;
    q('[data-close]').onclick=()=>dialog.close();
    dialog.addEventListener('close',()=>{encounter=false;dialog.remove();},{once:true});
    refresh();if(granted)showMessage('Autorización vigente','Confirma la identidad y consulta.','ok');else showBlocked();
    dialog.showModal();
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
