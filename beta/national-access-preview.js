/* VAT national access v5.1: offline-only UI. Never contains real clinical data. */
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
  let session=null,demoState=null;
  const pid=String(fixture.id);
  function validSession(){return !!session&&granted&&window.VATCloud?.configured?.()===false&&window.data===session.sandbox&&window.data.patients.length===1&&String(window.data.patients[0].id)===pid;}
  function endAttention(revoke=false){
    if(!session)return;
    const old=session;session=null;
    old.observer?.disconnect();old.banner.remove();old.nav?.removeAttribute('inert');
    old.view.removeEventListener('click',old.guard,true);
    if(revoke){granted=false;demoState=null;events.push('Unidad A: consentimiento revocado durante atención');}
    else{demoState=old.sandbox;events.push('Unidad B: atención simulada cerrada');}
    window.data=old.original;
    window.__vatPendingVaccinationPatientId='';window.__vatActiveVaccinationPatientId='';window.__vatActiveGlobalCanonicalPatientId='';
    window.quick('patients');
    if(revoke)open();
  }
  function startAttention(){
    if(!granted||session||window.VATCloud?.configured?.()!==false||window.__vatNationalSafeSandboxCore!==true||window.__vatNationalSafeSandboxGate!==true)return false;
    const original=window.data,view=document.getElementById('view'),nav=document.getElementById('nav');
    if(!original||!view||typeof window.patientRecord!=='function'||typeof window.vatOpenVaccinationFor!=='function')return false;
    const sandbox=demoState||structuredClone(original);
    if(!demoState){
      sandbox.patients=[{...fixture,nationalDemoCanonicalId:'VAT-DEMO-NACIONAL-001',nationalDemoReference:true}];
      sandbox.vaccinations=applications.map(a=>({...a,nationalDemoCanonicalId:'VAT-DEMO-NACIONAL-001',readOnlyGlobal:true,inventoryDiscounted:false}));
      sandbox.appointments=[];
      sandbox.openVialAudit=[];
    }
    const banner=document.createElement('section');banner.id='vatNationalAttention';banner.className='card';banner.style.cssText='margin:0 0 12px;padding:14px;border-left:5px solid #1595c2';
    banner.innerHTML='<b>Atención nacional · SIMULACIÓN v5.1</b><p style="margin:5px 0">Paciente de otra unidad · autorización vigente · registro de prueba en memoria. No modifica el padrón ni el inventario habitual.</p><div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn primary" data-national-vaccinate>Registrar vacuna</button><button type="button" class="btn secondary" data-national-record>Ver expediente</button><button type="button" class="btn secondary" data-national-correction>Solicitar corrección a unidad A</button><button type="button" class="btn secondary" data-national-close>Cerrar atención</button><button type="button" class="btn secondary" data-national-revoke>Revocar autorización</button></div><p data-national-status role="status" style="margin:6px 0 0"></p>';
    const guard=e=>{
      if(!session)return;
      const button=e.target.closest?.('button,a');if(!button)return;
      const label=(button.textContent||'').trim(),action=button.getAttribute('onclick')||'';
      if(/^(←\s*)?Volver( a pacientes)?$/i.test(label)||/\bpatients\s*\(/.test(action)){e.preventDefault();e.stopImmediatePropagation();endAttention();return;}
      // No changes to foreign identity/history, communication or uncontrolled export in the isolated encounter.
      if(/Editar datos|Eliminar|Correcci[oó]n|Corregir|Carátula|Guardar revisión|Revisar o registrar dictamen|Modificar|Agendar|Portal familiar|WhatsApp|QR del paciente|Imprimir|Exportar|Registrar antecedente|Guardar dictamen|Registrar revisión/i.test(label)||button.matches('[data-vat-history-capture],[data-vat-history-review]')){e.preventDefault();e.stopImmediatePropagation();}
    };
    session={original,sandbox,view,nav,banner,guard};
    window.data=sandbox;
    nav?.setAttribute('inert','');
    view.insertAdjacentElement('beforebegin',banner);
    view.addEventListener('click',guard,true);
    const q=s=>banner.querySelector(s);
    function record(){if(validSession()){window.patientRecord(fixture.id);window.scrollTo(0,0);}}
    function vaccinate(){if(validSession()){window.vatOpenVaccinationFor(fixture.id);window.scrollTo(0,0);}}
    q('[data-national-record]').onclick=record;
    q('[data-national-correction]').onclick=()=>{if(!validSession())return;events.push('Unidad B: solicitud simulada de corrección a la unidad A');q('[data-national-status]').textContent='Solicitud de corrección simulada registrada en la bitácora. No se alteraron antecedentes.';};
    q('[data-national-vaccinate]').onclick=vaccinate;
    q('[data-national-close]').onclick=()=>endAttention();q('[data-national-revoke]').onclick=()=>endAttention(true);
    const decorate=()=>{
      if(!session)return;
      const root=view.querySelector('.smart-record');
      if(root){
        for(const button of root.querySelectorAll('button,a')){
          const label=(button.textContent||'').trim();
          if(/Editar datos|Eliminar|Correcci[oó]n|Corregir|Carátula|Guardar revisión|Revisar o registrar dictamen|Modificar|Agendar|Portal familiar|WhatsApp|QR del paciente|Imprimir|Exportar|Registrar antecedente|Guardar dictamen|Registrar revisión/i.test(label)||button.matches('[data-vat-history-capture],[data-vat-history-review]'))button.hidden=true;
        }
      }
      const sel=view.querySelector('#vatV165Patient');
      if(sel){sel.disabled=true;q('[data-national-vaccinate]').disabled=true;}else{q('[data-national-vaccinate]').disabled=false;}
    };
    session.observer=new MutationObserver(decorate);session.observer.observe(view,{childList:true,subtree:true});
    events.push('Unidad B: expediente canónico ficticio abierto para atención');
    record();decorate();return true;
  }
  // Core save is routed here only during the isolated native care workflow.
  window.VATBetaNationalSession={
    active:()=>!!session,
    routeAllowed:id=>{if(id==='vaccination')return true;endAttention();return false;},
    allowCapture:(patient,rows)=>validSession()&&String(patient?.id)===pid&&rows.every(r=>r.mode==='current'),
    save:()=>{
      if(!validSession())return false;
      for(const v of window.data.vaccinations)if(String(v.patientId)===pid&&v.recordType==='current'){
        v.nationalDemoCanonicalId='VAT-DEMO-NACIONAL-001';v.nationalDemoUnit='Unidad ficticia B';v.nationalDemo=true;
      }
      return true;
    }
  };
  document.addEventListener('click',e=>{if(!session)return;const b=e.target.closest?.('button');if(b&&/^Cerrar sesión$/i.test(b.textContent.trim()))endAttention();},true);
  window.addEventListener('hashchange',()=>{if(session&&!['#/patients','#/vaccination'].includes(location.hash))endAttention();});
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
       <div><h2 id="vatNationalTitle" style="margin:0;font-size:1.25rem">Consulta nacional</h2><small>Prueba v5.1 · Sin sincronización</small></div>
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
      <p style="font-size:.85rem">Solo datos simulados. La atención y la vacunación se prueban en memoria, sin consultar Supabase.</p>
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
      encounter=true;
      events.push('Unidad B: identidad y atención confirmadas; consulta clínica autorizada');
      close();
      try{if(!startAttention())throw Error('No disponible');}
      catch(error){console.error('VAT beta: atención nacional',error);if(session)endAttention();open();}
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
    if(session)return;
    const search=document.getElementById('pSearch');
    if(!search||document.getElementById('vatNationalDemoEntry'))return;
    const b=document.createElement('button');b.id='vatNationalDemoEntry';b.type='button';b.className='btn secondary';b.textContent='Consulta nacional (simulación)';b.onclick=open;
    search.insertAdjacentElement('afterend',b);
  }
  new MutationObserver(mount).observe(document.body,{childList:true,subtree:true});mount();
})();

