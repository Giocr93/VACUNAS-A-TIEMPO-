const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
require('../beta/test-dom.cjs');global.JSZip=require('jszip');
const dir=process.argv[2]||'release-dist';const req=n=>require(path.resolve(dir,'js/modules',n));
req('module-111-vat-rda-model.js');req('module-112-vat-rda-xlsx.js');req('module-119-vat-winter-capture.js');
const X=VATRDAxlsx,M=VATRDAmodel,day='2026-12-30',base={id:'a',unitId:'u',vaccine:'Hexavalente',lot:'PRUEBA',expiry:'2027-01-01',qty:5,dosesPerVial:1};
const plan=X.resguardoPlan([base,{...base,id:'b',vaccine:'Influenza',qty:24,dosesPerVial:10},{...base,id:'c',qty:3,dosesPerVial:10},{...base,id:'d',unitId:'otra'},{...base,id:'e',expiry:'2026-12-29'}],[{inventoryId:'b',status:'open',remaining:4}],'u',day);
assert.deepEqual(plan.items.map(x=>x.frascos),[5,2,null,null]);assert.equal(plan.review.length,4);assert.equal(plan.review.filter(x=>x.issue).length,3);assert.equal(base.qty,5);
global.data={inventory:[{...base,id:1,lot:'ANTERIOR',qty:9},{...base,id:2,lot:'AGOTADO',qty:0}],openVials:[]};
let first=X.currentResguardo('u',day);assert.deepEqual(first.items.map(r=>[r.lot,r.frascos]),[['ANTERIOR',9]]);
global.data.inventory[0].qty=0;global.data.inventory.push({...base,id:3,lot:'NUEVO',qty:7});let second=X.currentResguardo('u',day);
assert.deepEqual(second.items.map(r=>[r.lot,r.frascos]),[['NUEVO',7]]);assert.equal(first.items[0].frascos,9);delete global.data;

assert.equal(M.report06Choices({vaccine:'COVID-19',screening:{}},{years:32,months:384}).includes('Diabetes mellitus'),true);
assert.equal(M.map06({vaccine:'Hepatitis A',dose:'Única',screening:{reportGroup:'Población en riesgo'}},{},{years:8,months:96,days:2920}).row,66);
assert.equal(M.report06Choices({vaccine:'Influenza',screening:{}},{years:65,months:780}).length,0);
(async()=>{const template=fs.readFileSync(path.join(dir,'assets/templates/vale_resguardo.xlsx'));const lots=Array.from({length:49},(_,k)=>({...base,id:k,lot:'PRUEBA'+k})),p=X.resguardoPlan(lots,[],'u',day);const bytes=await X.generateResguardo(template,p,{unitName:'UNIDAD FICTICIA',institutionName:'SSA',jurisdictionName:'J1'});fs.writeFileSync('/tmp/vat49-vale-test.xlsx',bytes);const z=await JSZip.loadAsync(bytes);assert(z.file('xl/worksheets/sheet3.xml'));assert(z.file('xl/drawings/drawing2.xml'));assert((await z.file('xl/worksheets/sheet2.xml').async('string')).includes('PRUEBA48'));console.log('PASS resguardo: 49 lotes paginados, logo en ambas hojas, conciliación, cálculo existencias y riesgo sin inventar')})().catch(e=>{console.error(e);process.exit(1)});
