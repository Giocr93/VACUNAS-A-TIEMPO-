const assert=require('node:assert/strict'),fs=require('fs');
require('../release-dist/js/modules/module-111-vat-rda-model.js');const M=globalThis.VATRDAmodel,day='2026-12-17';
const p={pat:'PRUEBA',mat:'DEMO',name:'Paciente',birth:'2026-10-17',sex:'Masculino',healthCoverageCode:'2',addressStreet:'Calle Demo',addressExt:'3',addressNeighborhood:'Colonia Demo'};
const v={date:day,expiry:'2027-01-01',lot:'LOTE-DEMO',vaccine:'Hexavalente',dose:'Primera'};
const patients=Array.from({length:25},(_,i)=>({...p,id:i+1,name:'Paciente '+String(i+1).padStart(2,'0')}));
patients.push({...p,id:26,birth:'2012-01-01',name:'Adolescente'},{...p,id:27,birth:'1950-01-01',name:'Adulto'});
const rows=patients.slice(0,25).map((p,i)=>({...v,patientId:p.id,id:i+1}));
rows.push({...v,patientId:1,id:30,vaccine:'Neumococo 20'},{...v,patientId:26,id:31,vaccine:'TD'},{...v,patientId:27,id:32,vaccine:'COVID Moderna',dose:'Única'},{...v,patientId:27,id:33,vaccine:'Influenza',dose:'Única'},{...v,patientId:1,id:34,vaccine:'Desconocida'});
assert.equal(M.mapCenso(v,p,M.age(p.birth,day)).cols[0],'AW');
assert.equal(M.mapCenso(rows[25],p,M.age(p.birth,day)).cols[0],'AN');
assert.equal(M.plan(rows,patients,day).detail.length,30);
(async()=>{
 require('../beta/test-dom.cjs');global.JSZip=require('jszip');require('../release-dist/js/modules/module-112-vat-rda-xlsx.js');
 const input=fs.readFileSync('release-dist/assets/templates/rda_1a_1b_1c_06p_combinado.xlsx');
 const out=await VATRDAxlsx.generate(input,M.plan(rows,patients,day),{name:'Enfermería DEMO',unitName:'Unidad ficticia BETA'});
 const res={bytes:out.bytes,sheets:out.sheets,detail:out.model.detail};
 console.log(res.sheets,res.detail.slice(-5));assert.equal(res.sheets.length,8);assert.equal(res.detail[0].cn,'1A AW19');assert.equal(res.detail.filter(x=>x.cn.startsWith('1A AW')).length,25);
 fs.writeFileSync(process.env.RDA_TEST_OUT||'/tmp/vat-test-rda.xlsx',Buffer.from(res.bytes));console.log('PASS: plantilla XLSX generada y conciliada');

})().catch(e=>{console.error(e);process.exitCode=1});
