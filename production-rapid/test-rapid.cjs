const { chromium }=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1366,height:768},serviceWorkers:'block'});
 let external=0;await page.route('**/*',r=>{if(new URL(r.request().url()).hostname==='127.0.0.1')return r.continue();external++;return r.abort()});
 page.on('pageerror',e=>console.log('PAGE ERROR',e.message));
 await page.goto('http://127.0.0.1:8891/index.html');await page.waitForTimeout(1800);
 await page.evaluate(()=>{
  const actor={id:'test-actor',unitId:'test-unit',name:'Ficticio',role:'administrador'};
  const ctx=window.VATUnitContext;ctx.activate('test-unit');ctx.markReady();
  window.VATIdentity.current=()=>actor;window.VATIdentity.allowed=()=>true;
  window.VATCloud={configured:()=>false};window.VATRecordSync={captureChanges(){},runSync:async()=>{}};
  window.VATGlobalPatients238.load=async()=>{};window.VATGlobalPatients238.getRows=()=>[];
  window.data.patients=[{id:111,pat:'Control',mat:'Ficticio',name:'Paciente',birth:'2020-01-01',registeredUnitId:'test-unit'},{id:222,pat:'Otro',name:'Paciente',birth:'2020-01-01',registeredUnitId:'other-unit'}];
  window.data.vaccinations=[];window.data.inventory=[];
  document.getElementById('login').classList.add('hidden');document.getElementById('app').classList.remove('hidden');document.getElementById('title').textContent='Pacientes';window.patients();
  window.vatOpenVaccinationFor=async id=>{window.__opened=id;document.getElementById('view').innerHTML='<div>Registro habitual</div>';document.getElementById('title').textContent='Vacunación'};
 });
 await page.waitForTimeout(1100);const reminder=page.locator('#vat53Overlay:not(.hidden)');if(await reminder.isVisible()){await reminder.getByRole('button',{name:'Cancelar',exact:true}).click();await reminder.waitFor({state:'hidden'});}
 await page.locator('#vatRapidEntry').waitFor({timeout:10000});await page.locator('#vatRapidEntry').click({force:true});
 await page.locator('#vatRapidSearch').fill('Otro');assert.match(await page.locator('#vatRapidResults').innerText(),/Sin coincidencias/);
 await page.locator('#vatRapidSearch').fill('Control');await page.locator('#vatRapidResults button').click({force:true});assert.equal(await page.evaluate(()=>window.__opened),111);
 await page.evaluate(()=>{document.getElementById('title').textContent='Pacientes';window.patients()});await page.waitForTimeout(650);
 await page.locator('#vatRapidEntry').click({force:true});await page.getByRole('button',{name:'+ Paciente nuevo',exact:true}).click({force:true});
 await page.locator('#pRapidCoverage').waitFor();await page.locator('#pPat').fill('Prueba');await page.locator('#pMat').fill('Ficticia');await page.locator('#pName').fill('Caso');await page.locator('#pBirth').fill('2020-02-03');await page.locator('#pSex').selectOption('Femenino');await page.locator('#pRapidCoverage').selectOption('SSA');await page.locator('#pAddrStreet').fill('Calle ficticia');await page.locator('#pAddrNumber').fill('S/N');await page.locator('#pAddrNeighborhood').fill('Colonia ficticia');
 await page.evaluate(()=>{const a=window.VATRapidProduction;for(const k of ['captureTicket','fields','afterRegistration']){const f=a[k];a[k]=(...args)=>{const ret=f(...args);console.log('RAPID',k,typeof ret==='object'?JSON.stringify(ret):ret);return ret}}});
 page.on('console',m=>{if(m.text().startsWith('RAPID'))console.log(m.text())});
 await page.locator('#vatSaveNewPatient').click({force:true});await page.waitForFunction(()=>window.__opened!==111,{},{timeout:5000}).catch(()=>{});
 const state=await page.evaluate(()=>({opened:window.__opened,rows:window.data.patients,stored:JSON.parse(localStorage.getItem('vat_v1_data')||'{}').patients}));
 const row=state.rows.find(x=>x.name==='Caso');assert(row,'native save missing');assert.equal(row.healthCoverageCode,'1');assert.equal(row.addressStreet,'Calle ficticia');assert.equal(row.censusPending,true);assert.equal(state.opened,row.id);assert(state.stored.some(x=>x.id===row.id));assert.equal(state.rows.filter(x=>x.name==='Caso').length,1);
 console.log('PASS: native local save, coverage, address, no census reassignment, direct vaccination launch; foreign unit excluded. External calls blocked:',external);
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)})
