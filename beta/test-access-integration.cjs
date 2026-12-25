const assert=require('node:assert/strict'),{chromium}=require('playwright'),path=require('node:path'),http=require('node:http'),fs=require('node:fs');
const root=path.resolve('beta-dist');const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname;const file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.statusCode=404;return res.end()}res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(file));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
try{const page=await browser.newPage({viewport:{width:1100,height:820}});await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());await page.goto(origin);await page.getByRole('button',{name:'Entrar a unidad de demostración'}).click();await page.getByRole('button',{name:'Gestión de accesos · BETA'}).waitFor({timeout:15000});
assert.equal(await page.evaluate(()=>VATBetaIdentityCheck.check({pat:'EJEMPLO',mat:'PRUEBA',name:'DEMO EXTERNO',birth:'2020-01-01',curp:''})),'review_required');
// The pre-existing cold-chain reminder can open at startup. Dismiss via its actual control for this non-clinical test, never bypass the safety check.
const reminder=page.locator('#vat53Overlay:not(.hidden)');
if(await reminder.isVisible()){await reminder.getByRole('button',{name:'Cancelar',exact:true}).click();await reminder.waitFor({state:'hidden'});}
await page.getByRole('button',{name:'Gestión de accesos · BETA'}).click();await page.getByRole('heading',{name:'Gestión de accesos'}).waitFor();await page.getByLabel('Profesional').selectOption('demo-a');await page.getByLabel('Unidad autorizada').selectOption('u-b');await page.getByLabel('Motivo',{exact:true}).fill('Prueba integrada');await page.getByLabel(/Confirmo que/).check();await page.getByRole('button',{name:'Otorgar permiso'}).click();await page.getByText('Permiso otorgado.',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>localStorage.getItem('vat_access_grants')),null);console.log('PASS: full Professional beta entry and synthetic grant, offline identity check');
const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const nationalErrors=[];mobile.on('pageerror',e=>nationalErrors.push(e.message));
await mobile.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());await mobile.goto(origin);
await mobile.getByRole('button',{name:'Entrar a unidad de demostración'}).click();
await mobile.getByRole('button',{name:'Gestión de accesos · BETA'}).waitFor({timeout:15000});
const startup=mobile.locator('#vat53Overlay:not(.hidden)');if(await startup.isVisible()){await startup.getByRole('button',{name:'Cancelar',exact:true}).click();await startup.waitFor({state:'hidden'});}
await mobile.evaluate(()=>window.patients());await mobile.getByRole('button',{name:'Consulta nacional (simulación)'}).tap();
const d=mobile.locator('#vatNationalDemo');await d.getByRole('button',{name:'Consultar expediente'}).tap();await d.getByRole('heading',{name:'Consulta bloqueada'}).waitFor();assert.equal(await d.getByText('Paciente de prueba',{exact:false}).count(),0);
await d.getByRole('button',{name:'Autorizar padrón nacional'}).tap();await d.getByText('Autorización vigente',{exact:true}).waitFor();
const before=await mobile.evaluate(()=>JSON.stringify({patients:window.data.patients,vaccinations:window.data.vaccinations,stored:localStorage.getItem('vat_v1_data')}));
await d.getByRole('button',{name:'Consultar expediente'}).tap();await d.waitFor({state:'detached'});
const banner=mobile.locator('#vatNationalAttention');await banner.waitFor();
const record=mobile.locator('#view .smart-record');await record.waitFor();await record.getByRole('heading',{name:'Paciente de prueba',exact:true}).first().waitFor();
assert.equal(await record.locator('.lc-cartilla .lc-table').count(),2);
assert.equal(await record.locator('.lc-table').getByText('DEMO-TD-001',{exact:true}).count(),1);
assert.equal(await record.locator('.lc-table').getByText('2020-01-01',{exact:true}).count(),1);
assert.equal(await record.locator('.vat-history-carry').count(),1);
assert.equal(await mobile.evaluate(()=>window.data.patients.length),1);
assert.equal(await mobile.evaluate(()=>localStorage.getItem('vat_v1_data')),JSON.parse(before).stored);
await banner.getByRole('button',{name:'Registrar vacuna',exact:true}).tap();
const cold=mobile.locator('#vatColdChainOverlay');
await Promise.race([mobile.locator('#vatV165Patient').waitFor(),cold.waitFor()]);
if(await cold.isVisible()){await cold.getByRole('spinbutton').fill('5');await cold.getByRole('button',{name:'Guardar registro'}).tap();}
await mobile.locator('#vatV165Patient').waitFor();
await mobile.waitForFunction(()=>document.getElementById('vatV165Patient')?.value==='-90001');
assert.equal(await mobile.locator('#vatV165Patient').inputValue(),'-90001');
assert.equal(await mobile.evaluate(()=>window.data.vaccinations.length),3);
// Exercise the actual clinical gate and simulated stock transaction with one synthetic current dose.
await mobile.evaluate(()=>{
 const p=window.data.patients[0],lot=window.data.inventory.find(x=>x.lot==='DEMO-TD-ABIERTO');
 const date=window.isoToday(),vaccine='Td',row={mode:'current',date,vaccine,dose:'Segunda',route:VATClinicalSafety.expectedRoute(vaccine),site:VATClinicalSafety.expectedSite(vaccine,p,date),lotId:lot.id,index:1,row:{querySelector:()=>null}};
 const check=VATClinicalSafety.gate({patient:p,row,lot,batch:[row]});if(!check.ok||check.warnings.length)throw Error(JSON.stringify(check));
 const original=window.vatV165Collect;const originalConfirm=window.confirm;
 try{window.vatV165Collect=()=>[row];window.confirm=()=>true;document.getElementById('vatV165Vaccinator').value='Enfermería DEMO';document.getElementById('vatV165Reviewed').checked=true;VATClinicalSafety.save();}
 finally{window.vatV165Collect=original;window.confirm=originalConfirm;}
});
await mobile.waitForFunction(()=>window.data.vaccinations.some(v=>v.nationalDemo&&v.dose==='Segunda'));
await record.waitFor();assert.equal(await mobile.evaluate(()=>window.data.patients.length),1);
assert.equal(await mobile.evaluate(()=>window.data.vaccinations.filter(v=>v.nationalDemo).length),1);
assert.equal(await mobile.evaluate(()=>localStorage.getItem('vat_v1_data')),JSON.parse(before).stored);
await banner.getByRole('button',{name:'Revocar autorización'}).tap();
await d.getByRole('heading',{name:'Consulta bloqueada'}).waitFor();
assert.equal(await mobile.locator('#vatNationalAttention').count(),0);
assert.equal(await mobile.evaluate(()=>JSON.stringify({patients:window.data.patients,vaccinations:window.data.vaccinations,stored:localStorage.getItem('vat_v1_data')})),before);
await d.getByRole('button',{name:'Consultar expediente'}).tap();await d.getByText('La autorización fue revocada. El expediente ya no está disponible para la unidad B.',{exact:true}).waitFor();
await d.getByRole('button',{name:'Autorizar padrón nacional'}).tap();await d.getByRole('button',{name:'Consultar expediente'}).tap();await banner.waitFor();await record.waitFor();
await banner.getByRole('button',{name:'Cerrar atención'}).tap();assert.equal(await mobile.locator('#vatNationalAttention').count(),0);assert.deepEqual(nationalErrors,[]);console.log('PASS: expediente nacional nativo, Td de etapa previa, vacunación simulada, identidad única, stock aislado y revocación');

}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});


