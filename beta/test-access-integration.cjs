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
await mobile.evaluate(()=>window.patients());await mobile.getByRole('button',{name:'Consulta nacional (simulación)'}).click();
const d=mobile.locator('#vatNationalDemo');await d.getByRole('button',{name:'Consultar expediente'}).click();await d.getByRole('heading',{name:'Consulta bloqueada'}).waitFor();assert.equal(await d.getByText('Paciente de prueba',{exact:false}).count(),0);
await d.getByRole('button',{name:'Autorizar padrón nacional'}).click();await d.getByText('Autorización vigente',{exact:true}).waitFor();
await d.getByRole('button',{name:'Consultar expediente'}).click();await d.getByRole('heading',{name:'Confirma la identidad'}).waitFor();
await d.getByRole('button',{name:'Confirmar identidad y atención'}).click();await d.getByRole('button',{name:'Consultar expediente'}).click();await d.getByRole('heading',{name:'Expediente autorizado'}).waitFor();await d.getByText('Paciente de prueba · Unidad ficticia A',{exact:true}).waitFor();
await d.getByRole('button',{name:'Solicitar corrección a unidad A'}).click();await d.getByRole('button',{name:'Solicitud registrada (prueba)'}).waitFor();
await d.getByRole('button',{name:'Revocar autorización'}).click();await d.getByRole('heading',{name:'Consulta bloqueada'}).waitFor();assert.equal(await d.getByText('Paciente de prueba · Unidad ficticia A',{exact:true}).count(),0);
await d.getByRole('button',{name:'Consultar expediente'}).click();await d.getByText('La autorización fue revocada. El expediente ya no está disponible para la unidad B.',{exact:true}).waitFor();
await d.getByRole('button',{name:'Autorizar padrón nacional'}).click();await d.getByRole('button',{name:'Confirmar identidad y atención'}).click();await d.getByRole('button',{name:'Consultar expediente'}).click();await d.getByRole('heading',{name:'Expediente autorizado'}).waitFor();
await d.getByRole('button',{name:'Cerrar',exact:true}).click();await d.waitFor({state:'detached'});assert.deepEqual(nationalErrors,[]);console.log('PASS: national mobile preview; denied, grant, identity, consultation, correction, revoke, regrant');
}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});

