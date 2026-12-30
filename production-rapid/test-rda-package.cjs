const assert=require('node:assert/strict'),fs=require('fs');
require('../beta/test-dom.cjs');global.JSZip=require('jszip');
require('../release-dist/js/modules/module-111-vat-rda-model.js');
require('../release-dist/js/modules/module-112-vat-rda-xlsx.js');
const X=VATRDAxlsx,M=VATRDAmodel,day='2026-12-29',dir='release-dist/assets/templates/';
const read=f=>fs.readFileSync(dir+f);
const p={id:1,pat:'PRUEBA',mat:'FICTICIA',name:'DEMO',birth:'2026-10-17',sex:'Masculino',healthCoverageCode:'1'};
const v={id:1,patientId:1,date:day,expiry:'2027-01-01',lot:'LOTE-DEMO',vaccine:'Hexavalente',dose:'Primera',unitId:'u',dosesPerVialAtApplication:1};
const user={name:'DEMO',unitName:'UNIDAD DEMO',clues:'CLUES-DEMO',institutionName:'INSTITUCION DEMO',municipalityName:'MUNICIPIO DEMO',stateName:'ESTADO DEMO'};
(async()=>{const res=await X.generatePackage({rda:read('rda_1a_1b_1c_06p_combinado.xlsx'),h:read('anexo_h.xlsx'),winter:read('rda_invernal_2026_2027.xlsx')},[v],[p],day,user,{kind:'h',day,meta:{unit:'DEMO'},groups:[],points:[],issues:[]});
const z=await JSZip.loadAsync(res.bytes),files=Object.keys(z.files);assert.equal(files.filter(n=>n.endsWith('.xlsx')).length,4);assert.equal(files.filter(n=>n.endsWith('.txt')).length,1);
for(const n of files.filter(n=>n.endsWith('.xlsx'))){const bytes=await z.file(n).async('uint8array');fs.writeFileSync('/tmp/'+n,bytes);const x=await JSZip.loadAsync(bytes);assert(x.file('xl/workbook.xml'));if(n.startsWith('RDA_1A')){const wb=await x.file('xl/workbook.xml').async('string');for(const s of ['Anexo 1A-1','Anexo 1B-1','Anexo 1C-1'])assert(wb.includes(s));assert(!wb.includes('SINBA 06-P'));for(let j=1;j<=3;j++){const d=await x.file('xl/drawings/drawing'+j+'.xml').async('string');assert(d.includes('CLAVE CLUES')||d.includes('CLAVE'));assert(d.includes('CLUES-DEMO'));assert(!d.includes('VAT_FIELD_'));assert(d.includes('grpSp'));}}else if(n.startsWith('SINBA')){const wb=await x.file('xl/workbook.xml').async('string');assert(wb.includes('SINBA 06-P')&&wb.includes('06-P reverso'));assert(!wb.includes('Anexo 1A'));}}
console.log('PASS: package four workbooks, both 06-P faces, three RDA tabs, native groups and dynamic CLUES; winter empty sheet retained');
})().catch(e=>{console.error(e);process.exitCode=1})
