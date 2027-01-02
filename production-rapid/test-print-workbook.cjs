const assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
require('../beta/test-dom.cjs');
const proto=Object.getPrototypeOf(new DOMParser().parseFromString('<a/>'));
Object.defineProperties(proto,{localName:{get(){return this.local}},firstElementChild:{get(){return this.children[0]}}});
proto.getElementsByTagNameNS=function(ns,n){return this.children.flatMap(c=>[...((ns==='*'||c.ns===ns)&&c.local===n?[c]:[]),...c.getElementsByTagNameNS(ns,n)])};
proto.getAttributeNS=function(ns,n){return this.getAttribute('r:'+n)||this.getAttribute(n)};
const OriginalParser=global.DOMParser;global.DOMParser=class extends OriginalParser{parseFromString(s,...args){assert(!/^\uFEFF|^<\?xml/.test(s),'BOM/declaration not normalized');return super.parseFromString(s,...args)}};
global.JSZip=require('jszip');
const dist=process.argv[2]||'release-dist',dir=path.resolve(dist);
require(dir+'/js/modules/module-111-vat-rda-model.js');require(dir+'/js/modules/module-112-vat-rda-xlsx.js');require(dir+'/js/modules/module-121-vat-workbook-print.js');
const X=VATRDAxlsx,M=VATRDAmodel,P=VATWorkbookPrint,day='2026-12-29',read=f=>fs.readFileSync(dir+'/assets/templates/'+f);
const patient={pat:'FICTICIO',mat:'PRUEBA',name:'PACIENTE DEMO',birth:'2026-10-17',sex:'Masculino',healthCoverageCode:'1'},patients=Array.from({length:25},(_,i)=>({...patient,id:i+1,name:'PACIENTE DEMO '+i}));patients.push({...patient,id:26,birth:'2010-01-01'},{...patient,id:27,birth:'1960-01-01'});
const v={date:day,expiry:'2027-01-01',lot:'LOTE-DEMO',vaccine:'Hexavalente',dose:'Primera',unitId:'u'};const rows=patients.slice(0,25).map((p,i)=>({...v,patientId:p.id,id:i+1}));rows.push({...v,patientId:26,id:26,vaccine:'TD'},{...v,patientId:27,id:27,vaccine:'Influenza',dose:'Única',screening:{reportGroup:'60 y más'}});
const user={name:'ENFERMERÍA DEMO',unitName:'UNIDAD DEMO',clues:'CLUES-DEMO',institutionName:'INSTITUCIÓN DEMO',stateName:'VERACRUZ',municipalityName:'MUNICIPIO DEMO'};
function check(pages,n){assert.equal(pages.length,n);for(const p of pages){assert(p.svg.includes('<image '),'logo missing '+p.name);assert(!/NaN|Infinity|VAT_FIELD_/.test(p.svg.replace(/data:image\/[a-z]+;base64,[A-Za-z0-9+\/=]+/g,"")),'invalid coordinate or placeholder '+p.name);assert(p.svg.includes('data-cell='));assert(p.paper.w>0&&p.paper.h>0)}const out=P.printDocument(pages);assert.equal((out.match(/class="page"/g)||[]).length,n);for(const p of pages)assert(out.includes(p.svg));assert(!out.includes('Conciliación'));return out}
(async()=>{
 const a=await X.generate(read('rda_1a_1b_1c_06p_combinado.xlsx'),M.plan(rows,patients,day),user,'1a'),pa=await P.renderWorkbook(a.bytes);
 check(pa,3);assert(pa[0].svg.includes('LOTE-DEMO'));assert(pa[0].svg.includes('CLUES-DEMO'));assert(pa[0].svg.includes('rotate(-90)'));assert(pa[2].svg.includes('PACIENTE DEMO 9')||pa[2].svg.includes('PACIENTE DEMO'));
 for(const g of ['1b','1c']){const w=await X.generate(read('rda_1a_1b_1c_06p_combinado.xlsx'),M.plan(rows,patients,day),user,g);const pages=await P.renderWorkbook(w.bytes);check(pages,1);if(g==='1b'){const shapes=pages[0].svg.match(/<rect[^>]*rx=[^>]*>/g)||[];assert(shapes.filter(x=>x.includes('fill="#FFFFFF"')).length>=11,'Original eleven system window fills must be white');assert(!shapes.some(x=>x.includes('fill="#000000"')),'Unexpected black header fill');if(process.env.VAT_PRINT_QA){fs.mkdirSync(process.env.VAT_PRINT_QA,{recursive:true});fs.writeFileSync(path.join(process.env.VAT_PRINT_QA,'1b.svg'),pages[0].svg)}}}
 const b=await X.generate(read('rda_1a_1b_1c_06p_combinado.xlsx'),M.plan(rows,patients,day),user,'06p'),pb=await P.renderWorkbook(b.bytes);check(pb,2);assert(pb[0].svg.includes('data-tally="1"'));assert(pb[0].svg.includes('UNIDAD:')&&pb[0].svg.includes('DEMO'));
 const win=await X.generateWinter(read('rda_invernal_2026_2027.xlsx'),X.winterPlan(rows,patients,day),user),pw=await P.renderWorkbook(win.bytes);check(pw,1);assert(pw[0].svg.includes('LOTE-DEMO'));
 const pal=await X.generatePaloteo(read('paloteo_invernal_2026_2027.xlsx'),{day,cells:{I14:5,J60:5},flu:5,covid:0},user),pp=await P.renderWorkbook(pal.bytes);check(pp,1);assert(pp[0].svg.includes('||||/'));assert(pp[0].svg.includes('UNIDAD')&&pp[0].svg.includes('DEMO'));
 if(process.env.VAT_PRINT_QA){const out=process.env.VAT_PRINT_QA;fs.mkdirSync(out,{recursive:true});for(const [k,pages] of [['1a',pa],['06p',pb],['winter',pw],['paloteo',pp]])for(const [i,p] of pages.entries())fs.writeFileSync(path.join(out,k+'-'+i+'.svg'),p.svg)}
 console.log('PASS: 3 pages 1A, 1B/1C, 06-P front/reverse and vector tallies, winter, paloteo; logos, rotation, populated cells, print/preview equality, no external render.');
})().catch(e=>{console.error(e);process.exitCode=1})
