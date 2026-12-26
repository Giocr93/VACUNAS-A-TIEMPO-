// Test the exact compiled legacy assignment function, using only synthetic data.
const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),C=require('./census-worklist.js');
const text=fs.readFileSync('beta-dist/js/modules/module-66-vat-v193164-territorial-census.js','utf8'),start=text.indexOf('function assignPatient(patientId,'),end=text.indexOf('window.vatTCLinkFromCare',start);
const a={id:'a',ageb:'0286',sector:'1',unitId:'u'},b={id:'b',areaId:'a',code:'7',north:'Calle 1',east:'Calle 2',south:'Calle 3',west:'Calle 4'};
const h1={id:'h1',blockId:'b',consecutive:1,status:'1',patientIds:['1'],families:[{id:'f',patientIds:['1']}]},h2={id:'h2',blockId:'b',consecutive:2,status:'1',patientIds:[]},p={id:1,unitId:'u'};
const census={areas:[a],blocks:[b],homes:[h1,h2],visits:[]};let persistOK=true,saveOK=true,confirm=true,n=0;
const window={VATUnitContext:{currentUnit:()=> 'u'},VATCensusReview:C,data:{patients:[p]},confirm:()=>confirm,save:()=>saveOK};
const c={window,census,uid:x=>x+(++n),today:()=> '2026-12-22',persist:()=>persistOK,blockConfigured:()=>true,realStreet:()=>true,setBlockStreets:()=>{},assignmentFor:(id)=>{const h=census.homes.find(h=>h.patientIds.includes(String(id)));return h?{area:a,block:b,home:h}:null}};
const f=vm.runInNewContext('('+text.slice(start,end).trim()+')',c);
f('1','a','b',1);assert.equal(h1.families[0].patientIds[0],'1');assert.equal(census.visits.length,0);
confirm=false;assert.throws(()=>f('1','a','b',2));assert.equal(h1.patientIds[0],'1');confirm=true;
saveOK=false;assert.throws(()=>f('1','a','b',2));assert.equal(h1.patientIds[0],'1');assert.equal(h1.families[0].patientIds[0],'1');assert.equal(h2.patientIds.length,0);assert.equal(census.visits.length,0);assert.equal(p.homeNumber,1);
saveOK=true;persistOK=false;assert.throws(()=>f('1','a','b',2));assert.equal(h1.patientIds[0],'1');assert.equal(h2.patientIds.length,0);
persistOK=true;f('1','a','b',2);assert.equal(h1.patientIds.length,0);assert.equal(h1.families[0].patientIds.length,0);assert.equal(h2.patientIds[0],'1');assert.equal(census.visits[0].kind,'identity_link');assert.equal(p.homeNumber,2);
assert.throws(()=>f('1','a','b',2.5));assert.throws(()=>f('999','a','b',2));
console.log('PASS: asignación real compilada, cancelación, rollback, pertenencia familiar y traslado');
