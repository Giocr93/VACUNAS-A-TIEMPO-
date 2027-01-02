const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
require('../beta/test-dom.cjs');global.JSZip=require('jszip');
const dir=path.resolve(process.argv[2]||'geo-final');
require(dir+'/js/modules/module-111-vat-rda-model.js');require(dir+'/js/modules/module-112-vat-rda-xlsx.js');
const X=VATRDAxlsx,M=VATRDAmodel,unit={unitName:'Centro de Salud Venustiano Carranza',stateName:'Veracruz',name:'QA',clues:'DEMO'},day='2026-12-29';
assert.deepEqual(X.rdaResidence({},unit).codes,['30','028','0037','']);
assert.deepEqual(X.rdaResidence({},unit).names,['VERACRUZ','BOCA DEL RÍO','VERACRUZ']);
assert.deepEqual(X.rdaResidence({addressState:'Ver.',addressMunicipality:'Boca del Río',censusAgeb:'0708'},unit).codes,['30','028','0037','0708']);
assert.deepEqual(X.rdaResidence({addressState:'Veracruz',addressMunicipality:'Veracruz',addressMunicipalityCode:'193',addressLocalityCode:'0001'},unit).codes,['30','193','0001','']);
assert.deepEqual(X.rdaResidence({addressState:'Puebla'},unit).codes,['','','','']);
assert.deepEqual(X.rdaResidence({}, {unitName:'Centro de Salud Otra unidad'}).codes,['','','','']);
assert.deepEqual(X.rdaResidence({addressLocalityCode:'0001'},unit).codes,['30','028','0001','']);
assert.deepEqual(X.rdaResidence({addressLocality:'Boca del Río'},unit).codes,['30','028','0001','']);
assert.deepEqual(X.rdaResidence({censusAgeb:'084A'},unit).codes,['30','028','0037','084A']);
const p={pat:'ALFA',mat:'PRUEBA',name:'FICTICIO',sex:'Femenino'},patients=[{...p,id:1,birth:'2026-01-01',censusAgeb:'0708'},{...p,id:2,birth:'2012-01-01'},{...p,id:3,birth:'1980-01-01',agebCode:'084A'}];
const rows=[{patientId:1,vaccine:'Hexavalente',dose:'Primera'},{patientId:2,vaccine:'TD',dose:'Primera'},{patientId:3,vaccine:'TD',dose:'Primera'}].map((v,i)=>({...v,id:i+1,date:day,lot:'QA',expiry:'2027-01-01'}));
(async()=>{const result=await X.generate(fs.readFileSync(dir+'/assets/templates/rda_1a_1b_1c_06p_combinado.xlsx'),M.plan(rows,patients,day),unit,'rda');const z=await JSZip.loadAsync(result.bytes);for(const [sheet,row,cols,ageb] of [[1,19,['O','P','Q','R'],'0708'],[2,18,['O','P','Q','R'],''],[3,20,['P','Q','R','S'],'084A']]){const xml=await z.file('xl/worksheets/sheet'+sheet+'.xml').async('string'),doc=new DOMParser().parseFromString(xml,'application/xml'),cells=Array.from(doc.getElementsByTagNameNS('http://schemas.openxmlformats.org/spreadsheetml/2006/main','c'));const cell=ref=>cells.find(c=>c.getAttribute('r')===ref)?.textContent||'';for(const [offset,key] of ['30','028','0037',ageb].entries()){assert.equal(cols.map(c=>cell(c+(row+offset))).join(''),key,'sheet '+sheet+' row '+(row+offset));for(let j=0;j<4;j++)assert.equal(cell(cols[j]+(row+offset)),key[j]||'')}assert.equal(cell((sheet===3?'T':'S')+row),'VERACRUZ');assert.equal(cell((sheet===3?'T':'S')+(row+1)),'BOCA DEL RÍO');assert.equal(cell((sheet===3?'T':'S')+(row+2)),'VERACRUZ');}fs.writeFileSync('/tmp/vat-residence-qa.xlsx',Buffer.from(result.bytes));console.log('PASS: separate digit cells on all three annexes, leading zero, unknown AGEB blank, no cross-unit defaults, explicit geography retained')})().catch(e=>{console.error(e);process.exitCode=1})
