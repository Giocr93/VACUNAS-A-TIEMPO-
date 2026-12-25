/* VAT national access v4: offline-only UI. Never contains real clinical data. */
(() => {
  'use strict';
  if (window.VATCloud?.configured?.() !== false) return;
  let granted=false, everGranted=false, events=[];
  const fixture={id:-90001,name:'Paciente de prueba',origin:'Unidad ficticia A',curp:'TEST200101HXXABC00',birth:'2001-01-01',sex:'Masculino'};
  const applications=[
    {id:-90011,vaccine:'Td',dose:'Primera',date:'2020-01-01',lot:'DEMO-TD-001'},
    {id:-90012,vaccine:'Influenza',dose:'Dosis anual',date:'2025-11-10',lot:'DEMO-INF-001'},
    {id:-90013,vaccine:'COVID-19',dose:'Refuerzo',date:'2025-11-10',lot:'DEMO-COV-001'}
  ].map(a=>({...a,patientId:fixture.id,origin:'outside',source:'Antecedente / otra institución',recordType:'history',obs:'Unidad ficticia A · registro simulado'}));
  // The native record components accept an explicit history; no patient or application is added to the app database.
  function nativeRecord(){
    const patient={...fixture,__portalVaccinations:applications.map(a=>({...a}))};
    const root=document.createElement('div');
    root.className='card smart-record';
    root.style.cssText='padding:clamp(10px,2vw,22px);min-width:0;max-width:100%;overflow:hidden';
    const age=vatEngineAge(patient.birth);
    root.innerHTML=`<div class="smart-head section"><div><span class="badge">Expediente inteligente · Consulta nacional</span><h2>${esc(full(patient))}</h2><p class="muted">CURP: ${esc(patient.curp)} · Nacimiento: ${formatDateMX(patient.birth)} · Sexo: ${esc(patient.sex)}</p></div></div>
      <div class="smart-grid section">${vatRecordStatusCard('Edad exacta',age.label,'Fecha de nacimiento ficticia')}${vatRecordStatusCard('Aplicaciones',applications.length,'Registros simulados en cartilla digital')}</div>
      ${vatIntelligentCard(patient)}
      <div class="card inset section"><h3>Línea de tiempo de aplicaciones</h3>${vatApplicationTimeline(patient,applications)}</div>`;
    if(!root.querySelector('.lc-cartilla,.vat-c-shell'))throw new Error('No se pudo cargar la cartilla nativa');
    // Only the existing visual record is reused. Remove operational actions and any inline handlers.
    root.querySelectorAll('button, input, select, textarea, form, a, iframe, script, object, embed, .no-print, .vat-integral-panel, .vat-history-panel details').forEach(el=>el.remove());
    root.querySelectorAll('*').forEach(el=>{for(const a of [...el.attributes])if(/^on/i.test(a.name)||['id','contenteditable','tabindex'].includes(a.name))el.removeAttribute(a.name);});
    return root;
  }
  function open(){
    if(document.getElementById('vatNationalDemo'))return;
    let encounter=false;
    const entry=document.getElementById('vatNationalDemoEntry');
    const panel=document.createElement('div');
    panel.id='vatNationalDemo';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','vatNationalTitle');
    // No native dialog, form, scrolling inside a modal or checkbox required to submit.
    panel.style.cssText='position:fixed!important;inset:0!important;z-index:2147483000!important;display:block!important;box-sizing:border-box;overflow:auto!important;overscroll-behavior:contain;background:#f2f6fa;color:#17354c;padding:12px;line-height:1.45;touch-action:pan-y;';
    const warning=document.getElementById('vatBetaWarning');
    panel.style.setProperty('top',Math.ceil(warning?.getBoundingClientRect().bottom||0)+'px','important');
    panel.innerHTML=`<div style="max-width:1100px;margin:0 auto;padding-bottom:24px">
      <header style="position:sticky;top:0;z-index:2;background:#f2f6fa;padding:8px 0 12px;display:flex;align-items:center;justify-content:space-between;gap:8px">
       <div><h2 id="vatNationalTitle" style="margin:0;font-size:1.25rem">Consulta nacional</h2><small>Prueba v4 · Sin sincronización</small></div>
       <button type="button" class="btn secondary" data-close>Cerrar</button>
      </header>
      <section data-controls style="background:white;border-radius:16px;padding:16px;margin-bottom:12px;border:1px solid #dbe5ed">
        <h3 style="margin-top:0">Consentimiento · Unidad A</h3>
        <p data-consent-status role="status" style="font-weight:700"></p>
        <div style="display:flex;flex-wrap:wrap;gap:8px">
          <button type="button" class="btn primary" data-grant>Autorizar padrón nacional</button>
          <button type="button" class="btn secondary" data-revoke>Revocar autorización</button>
        </div>
        <hr style="border:0;border-top:1px solid #dbe5ed;margin:16px 0">
        <h3 style="margin-top:0">Consulta · Unidad B</h3>
        <p style="margin:0 0 8px">Paciente ficticio: <b>${fixture.curp}</b> · ${formatDateMX(fixture.birth)}</p>
        <p style="font-size:.9rem;margin:0 0 12px">Al consultar, confirmas la identidad y la atención presencial de este paciente ficticio.</p>
        <button type="button" class="btn primary" data-search style="width:100%;min-height:48px;white-space:normal">Consultar expediente</button>
      </section>
      <section id="vatNationalResult" data-result aria-live="polite" tabindex="-1" style="background:white;border-radius:16px;padding:16px;margin-bottom:12px;border:1px solid #dbe5ed;scroll-margin-top:76px"></section>
      <details style="background:white;border-radius:12px;padding:12px"><summary>Bitácora de prueba</summary><ul data-log></ul></details>
      <p style="font-size:.85rem">Solo datos simulados. No se consulta Supabase ni se habilita la vacunación o la decisión clínica.</p>
    </div>`;
    document.body.append(panel);
    const q=s=>panel.querySelector(s);
    const result=q('[data-result]'), log=q('[data-log]'), controls=q('[data-controls]');
    // The existing app remains intact behind this screen. Restore the exact prior state on close.
    const app=document.getElementById('app'), wasInert=app?.inert, previousOverflow=document.body.style.overflow;
    if(app&&!app.contains(panel))app.inert=true;
    document.body.style.overflow='hidden';
    function renderMessage(title,message,kind='neutral',bringIntoView=false){
      controls.style.display='';
      result.replaceChildren();
      const h=document.createElement('h3');h.style.margin='0 0 6px';h.textContent=title;
      const p=document.createElement('p');p.style.margin='0';p.textContent=message;
      result.style.padding='16px';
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
      let record;
      try{record=nativeRecord();}catch(error){console.error('VAT beta: expediente nativo no disponible',error);encounter=false;renderMessage('No se pudo abrir el expediente','Vuelve a intentar la consulta. No se mostró el historial.','blocked',true);return;}
      encounter=true;
      events.push('Unidad B: identidad y atención confirmadas; consulta clínica autorizada');
      renderMessage('Expediente autorizado','Solo lectura · Unidad ficticia A · Datos simulados','ok');
      controls.style.display='none';
      result.style.padding='clamp(8px,2vw,16px)';
      const actions=document.createElement('div');actions.style.cssText='display:flex;gap:8px;flex-wrap:wrap;margin:12px 0';
      const back=document.createElement('button');back.type='button';back.className='btn secondary';back.textContent='Volver a controles';back.onclick=()=>{encounter=false;renderMessage('Autorización vigente','Pulsa Consultar expediente.','ok');panel.scrollTo({top:0,behavior:'auto'});};
      const revoke=document.createElement('button');revoke.type='button';revoke.className='btn secondary';revoke.textContent='Revocar autorización';revoke.onclick=()=>q('[data-revoke]').click();
      actions.append(back,revoke);
      const correction=document.createElement('button');correction.type='button';correction.className='btn secondary';correction.textContent='Solicitar corrección a unidad A';
      correction.onclick=()=>{if(!granted||!encounter)return;events.push('Unidad B: solicitud de corrección a origen (ficticia)');correction.disabled=true;correction.textContent='Solicitud registrada (prueba)';refresh();};
      const notice=document.createElement('p');notice.className='muted';notice.textContent='Historial simulado. Sin decisión clínica, edición, vacunación ni cambios en datos reales.';
      result.append(actions,record,notice,correction);refresh();
      panel.scrollTo({top:0,behavior:'auto'});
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
