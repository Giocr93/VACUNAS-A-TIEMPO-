const assert=require('node:assert/strict'),fs=require('fs');
require('./rda-model.js');const M=global.VATRDAmodel,d='2026-12-21';
const p=(birth,more={})=>({id:1,birth,sex:'Femenino',name:'DEMO',healthCoverage:'SSA',healthCoverageCode:'1',...more});
const v=(vaccine,dose,reportGroup='',more={})=>({id:1,patientId:1,vaccine,dose,date:d,lot:'DEMO',expiry:'2027-01-01',recordType:'current',screening:{reportGroup},...more});
const cell=(birth,name,dose,group='',extra={})=>{const a=M.map06(v(name,dose,group,extra),p(birth),M.age(birth,d));return a?a.sheet+'!'+a.col+a.row:null};
const checks=[
 ['2026-12-21','BCG','Única','','4!D10'],
 ['2026-12-15','BCG','Única','','4!E11'],
 ['2026-11-30','BCG','Única','','4!F11'],
 ['2026-10-21','Hexavalente','Primera','','4!G22'],
 ['2026-08-21','Hexavalente','Segunda','','4!H23'],
 ['2026-06-21','Hexavalente','Tercera','','4!H24'],
 ['2025-06-21','Hexavalente','Cuarta','','4!K25'],
 ['2024-12-21','Hexavalente','Primera','','4!M26'],
 ['2022-12-21','DPT','Refuerzo','','4!O30'],
 ['2021-12-21','DPT','Única','','4!P31'],
 ['2026-10-21','Rotavirus RV1','Primera','','4!G32'],
 ['2026-08-21','Rotavirus RV1','Segunda','','4!H33'],
 ['2026-08-21','Rotavirus RV5','Segunda','',null],
 ['2026-10-21','Neumococo 20','Primera','','4!G43'],
 ['2025-12-21','Neumococo 20','Refuerzo','','4!J45'],
 ['1960-12-21','Neumococo 20','Única','','4!D49'],
 ['2025-12-21','SRP','Primera','','4!J50'],
 ['2025-06-21','SRP','Segunda','','4!K51'],
 ['2005-12-21','Hepatitis B','Primera','Sin antecedente vacunal','4!D16'],
 ['2005-12-21','Hepatitis B','Segunda','Personal de salud','4!D21'],
 ['2005-12-21','Hepatitis B','Tercera','Población en riesgo',null],
 ['2000-12-21','SR','Segunda','','4!D57'],
 ['2015-12-21','VPH','Única','Quinto de primaria / 11 años no escolarizado','5!E7'],
 ['2012-12-21','VPH','Única','Rezago 12 a 16 años','5!E8'],
 ['2011-12-21','VPH','Única','Violación sexual','5!E10'],
 ['2000-12-21','VPH','Tercera','VIH','5!E13'],
 ['2000-12-21','Td','Segunda','Embarazada','5!E17'],
 ['2011-12-21','Td','Primera','','5!E22'],
 ['1960-12-21','Td','Refuerzo','','5!E33'],
 ['2000-12-21','Tdpa','Única','Personal en riesgo','5!E35'],
 ['2000-12-21','VSR','Única','Embarazada','5!E36'],
 ['1960-12-21','COVID Moderna','Única','','5!E41'],
 ['1960-12-21','Influenza','Anual','','5!E51']
];for(const [b,n,D,g,expected] of checks)assert.equal(cell(b,n,D,g),expected,[b,n,D,g].join(' '));
const a=M.age('2000-12-21',d);assert.deepEqual(M.mapCenso(v('Td','Primera','Embarazada'),p('2000-12-21'),a).cols,['AI','AJ','AK']);
assert.deepEqual(M.mapCenso(v('Tdpa','Única','Personal en riesgo'),p('2000-12-21'),a).cols,['AF','AG','AH']);
assert.equal(M.coverage(p('2000-12-21',{healthCoverage:'SEDENA',healthCoverageCode:'6'})),'5');
const patient=p('2026-10-21',{afromexican:true,indigenous:'Sí'});
const app=v('Hexavalente','Primera');
const plan=M.plan([app,{...app},{...app,id:2,recordType:'history'},{...app,id:3,date:'2026-12-20'},{...app,id:4,deleted:true}],[patient],d);
assert.equal(plan.detail.length,1);assert.equal(plan.totals['4!G22'],1);assert.deepEqual(plan.detail[0].demographics,{V:true,W:true,X:false});
const hb=(id,vial,antigen,ctx='unit:u')=>v('Hepatitis B','Primera','',{id,antigenMcg:antigen,unitId:'u',thermoContextId:ctx,clinicalSafety:{vialId:vial,productCode:'HB20'}});
const h=M.thermoPlan([hb(1,'a',10),hb(2,'a',10),hb(3,'b',10),hb(4,'c',20),hb(5,'d',20,'brigade-2')],[],[
 {id:'a',openedAt:d+'T12:00:00'},{id:'b',openedAt:'2026-12-20T12:00:00'},{id:'c',openedAt:d+'T12:00:00'}
],[],d,'unit:u','u');
assert.equal(h.groups.find(x=>x.row===14).doses,3);assert.equal(h.groups.find(x=>x.row===14).frascos,'1/A + 1');assert.equal(h.groups.find(x=>x.row===20).doses,1);
assert.equal(M.thermoPlan([hb(1,'missing',10)],[],[],[],d,'unit:u','u').groups[0].frascos,'Verificar');
(async()=>{
 require('./test-dom.cjs');global.JSZip=require('jszip');require('./rda-xlsx.js');
 const rows=[],patients=[];
 checks.filter(x=>x[4]).forEach(([b,n,D,g],i)=>{patients.push(p(b,{id:i+1,afromexican:true,indigenous:'Sí'}));rows.push(v(n,D,g,{id:i+1,patientId:i+1}))});
 const m=M.plan(rows,patients,d);assert.equal(Object.values(m.totals).reduce((x,y)=>x+y,0),rows.length);
 const out=await VATRDAxlsx.generate(fs.readFileSync('beta-dist/assets/templates/RDA_1A_1B_1C_06P_COMBINADO.xlsx'),m,{name:'DEMO',unitName:'UNIDAD DEMO'});
 assert.equal(out.model.detail.filter(x=>x.form06).length,rows.length,JSON.stringify(out.model.detail.filter(x=>!x.form06)));
 fs.writeFileSync('/tmp/vat-test-rda-rules.xlsx',Buffer.from(out.bytes));
 console.log('PASS: '+checks.length+' reglas, edad y categorías, exclusión historial, derechohabiencia, frascos trazables, conciliación XLSX');
})().catch(e=>{console.error(e);process.exitCode=1});
