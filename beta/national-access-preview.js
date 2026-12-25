/* VAT national access v3: offline-only UI. Never contains real clinical data. */
(() => {
  'use strict';
  if (window.VATCloud?.configured?.() !== false) return;
  let granted=false, everGranted=false, events=[];
  const fixture={name:'Paciente de prueba',origin:'Unidad ficticia A',curp:'TEST200101HXXABC00',birth:'01/01/2001'};
  function open(){
    if(document.getElementById('vatNationalDemo'))return;
    let encounter=false;
    const entry=document.getElementById('vatNationalDemoEntry');
    const panel=document.createElement('div');
    panel.id='vatNationalDemo';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','vatNationalTitle');
    // No native dialog, form, scrolling inside a modal or checkbox required to submit.
    panel.style.cssText='position:fixed!important;inset:0!important;z-index:2147483000!important;display:block!important;box-sizing:border-box;overflow:auto!important;overscroll-behavior:contain;background:#f2f6fa;color:#17354c;padding:12px;line-height:1.45;touch-action:pan-y;';
    panel.innerHTML=`<div style="max-width:760px;margin:0 auto;padding-bottom:24px">
      <header style="position:sticky;top:0;z-index:2;background:#f2f6fa;padding:8px 0 12px;display:flex;align-items:center;justify-content:space-between;gap:8px">
       <div><h2 id="vatNationalTitle" style="margin:0;font-size:1.25rem">Consulta nacional</h2><small>Prueba v3 · Sin sincronización</small></div>
       <button type="button" class="btn secondary" data-close>Cerrar</button>
      </header>
      <section style="background:white;border-radius:16px;padding:16px;margin-bottom:12px;border:1px solid #dbe5ed">
        <h3 style="margin-top:0">Consentimiento · Unidad A</h3>
        <p data-consent-status role="status" style="font-weight:700"></p>
        <div style="display:flex;flex-wrap:wrap;gap:8px">
          <button type="button" class="btn primary" data-grant>Autorizar padrón nacional</button>
          <button type="button" class="btn secondary" data-revoke>Revocar autorización</button>
        </div>
        <hr style="border:0;border-top:1px solid #dbe5ed;margin:16px 0">
        <h3 style="margin-top:0">Consulta · Unidad B</h3>
        <p style="margin:0 0 8px">Paciente ficticio: <b>${fixture.curp}</b> · ${fixture.birth}</p>
        <p style="font-size:.9rem;margin:0 0 12px">Al consultar, confirmas la identidad y la atención presencial de este paciente ficticio.</p>
        <button type="button" class="btn primary" data-search style="width:100%;min-height:48px;white-space:normal">Consultar expediente</button>
      </section>
      <section id="vatNationalResult" data-result aria-live="polite" tabindex="-1" style="background:white;border-radius:16px;padding:16px;margin-bottom:12px;border:1px solid #dbe5ed;scroll-margin-top:76px"></section>
      <details style="background:white;border-radius:12px;padding:12px"><summary>Bitácora de prueba</summary><ul data-log></ul></details>
      <p style="font-size:.85rem">Solo datos simulados. No se consulta Supabase ni se habilita la vacunación o la decisión clínica.</p>
    </div>`;
    document.body.append(panel);
    const q=s=>panel.querySelector(s);
    const result=q('[data-result]'), log=q('[data-log]');
    // The existing app remains intact behind this screen. Restore the exact prior state on close.
    const app=document.getElementById('app'), wasInert=app?.inert, previousOverflow=document.body.style.overflow;
    if(app&&!app.contains(panel))app.inert=true;
    document.body.style.overflow='hidden';
    function renderMessage(title,message,kind='neutral',bringIntoView=false){
      result.replaceChildren();
      const h=document.createElement('h3');h.style.margin='0 0 6px';h.textContent=title;
      const p=document.createElement('p');p.style.margin='0';p.textContent=message;
      result.style.borderLeft='5px solid '+({ok:'#15803d',blocked:'#b91c1c',neutral:'#64748b'}[kind]);
      result.append(h,p);
      if(bringIntoView)requestAnimationFrame(()=>{if(panel.isConnected)result.scrollIntoView({block:'start',behavior:'auto'});});
    }
    function refresh(){
      q('[data-grant]').disabled=granted;
      q('[data-revoke]').disabled=!granted;
      q('[data-consent-status]').textContent=granted?'Autorización vigente':everGranted?'Autorización revocada':'Sin autorización';
      q('[data-consent-status]').style.color=granted?'#15803d':'#b91c1c';
      log.replaceChildren(...events.map(t=>{const li=document.createElement('li');li.textContent=t;return li;}));
    }
    function blocked(scroll=false){
      encounter=false;
      renderMessage('Consulta bloqueada',everGranted?'La autorización fue revocada. El expediente ya no está disponible para la unidad B.':'El paciente no ha autorizado el acceso nacional. No se muestran sus antecedentes.','blocked',scroll);
    }
    function search(){
      if(!granted){events.push('Unidad B: consulta bloqueada por falta de consentimiento');blocked(true);refresh();return;}
      encounter=true;
      events.push('Unidad B: identidad y atención confirmadas; consulta clínica autorizada');
      renderMessage('Expediente autorizado',fixture.name+' · '+fixture.origin,'ok',true);
      const detail=document.createElement('p');detail.textContent='CURP: '+fixture.curp+' · Nacimiento: '+fixture.birth;
      const title=document.createElement('h4');title.textContent='Historial de vacunación (ficticio)';
      const history=document.createElement('div');history.style.cssText='border:1px solid #dbe5ed;border-radius:12px;padding:12px;margin:8px 0 16px';
      history.innerHTML='<strong>Registro ficticio</strong><p style="margin:4px 0">Dosis 1 · 01/01/2020</p><small>Unidad ficticia A · No utilizable para decisiones clínicas.</small>';
      const correction=document.createElement('button');correction.type='button';correction.className='btn secondary';correction.textContent='Solicitar corrección a unidad A';
      correction.onclick=()=>{if(!granted||!encounter)return;events.push('Unidad B: solicitud de corrección a origen (ficticia)');correction.disabled=true;correction.textContent='Solicitud registrada (prueba)';refresh();};
      const back=document.createElement('button');back.type='button';back.className='btn secondary';back.style.margin='8px 0 0';back.textContent='Volver a controles';back.onclick=()=>panel.scrollTo({top:0,behavior:'auto'});
      result.append(detail,title,history,correction,document.createElement('br'),back);refresh();
    }
    q('[data-grant]').onclick=()=>{if(granted)return;granted=true;everGranted=true;encounter=false;events.push('Unidad A: consentimiento registrado');renderMessage('Autorización otorgada','Pulsa Consultar expediente para abrir el historial ficticio.','ok');refresh();};
    q('[data-revoke]').onclick=()=>{if(!granted)return;granted=false;encounter=false;events.push('Unidad A: consentimiento revocado');blocked(true);refresh();};
    q('[data-search]').onclick=search;
    function close(){encounter=false;document.removeEventListener('keydown',escape);if(app&&!app.contains(panel))app.inert=wasInert;document.body.style.overflow=previousOverflow;panel.remove();entry?.focus({preventScroll:true});}
    function escape(e){if(e.key==='Escape'){e.preventDefault();close();}}
    q('[data-close]').onclick=close;document.addEventListener('keydown',escape);
    refresh();if(granted)renderMessage('Autorización vigente','Pulsa Consultar expediente.','ok');else blocked();
    q('[data-close]').focus({preventScroll:true});
  }
  function mount(){
    const search=document.getElementById('pSearch');
    if(!search||document.getElementById('vatNationalDemoEntry'))return;
    const b=document.createElement('button');b.id='vatNationalDemoEntry';b.type='button';b.className='btn secondary';b.textContent='Consulta nacional (simulación)';b.onclick=open;
    search.insertAdjacentElement('afterend',b);
  }
  new MutationObserver(mount).observe(document.body,{childList:true,subtree:true});mount();
})();
