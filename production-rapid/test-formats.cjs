const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const dist=process.argv[2]||'release-dist',day='2026-12-07';
const actor={id:'a',unitId:'u',email:'a@example.invalid',name:'Profesional ficticio',stateName:'Veracruz',jurisdictionName:'JSVIII',localityName:'Localidad ficticia',unitName:'Unidad ficticia'};
let permitted=true;
const fields={vatFormatDate:{value:day},vatFormatMonth:{value:'2026-12'},vatFormatFridge:{value:'REF-1'},vatFormatThermoContext:{value:'unit:u'},vat55css:{},app:{classList:{contains:()=>false}}};
const base={patientId:1,date:day,vaccine:'BCG',dose:'Única',recordType:'current',unitId:'u',appliedById:'a'};
const data={patients:[{id:1,birth:'2026-12-01',name:'Ficticio',healthCoverageCode:'1'}],vaccinations:[{...base,id:1},{...base,id:2,unitId:'other'},{...base,id:3,recordType:'history'},{...base,id:4,_globalHistoryReference:true},{...base,id:5,appliedById:'b'},{...base,id:6,unitId:''},{...base,id:7,appliedById:'',appliedByName:actor.name}],coldChainTemperatures:[{type:'thermo',unitId:'u',date:day,slot:'08:00',temperature:6.5},{type:'thermo',unitId:'other',date:day,slot:'10:00',temperature:5},{type:'fridge',unitId:'u',equipmentId:'REF-1',date:day,slot:'08:00',temperature:6.5},{type:'fridge',unitId:'other',equipmentId:'REF-1',date:day,slot:'12:00',temperature:3}]};
const window={data,VATIdentity:{current:()=>actor,allowed:k=>permitted&&k==='officialFormats'},VATUnitContext:{currentUnit:()=>'u',ready:()=>true,identityUnit:u=>u.unitId}};
const context=vm.createContext({window,document:{getElementById:k=>fields[k]||null},sessionStorage:{getItem:()=>null},console});context.globalThis=window;
for(const f of ['module-111-vat-rda-model.js','module-61-vat-v193155-official-formats-final.js'])vm.runInContext(fs.readFileSync(dist+'/js/modules/'+f,'utf8'),context);
const api=window.VATOfficialFinal;
assert.equal(api.appRows(day,true).map(x=>x.id).join(','),'1');
assert.equal(api.appRows(day,false).map(x=>x.id).join(','),'1,5,7');
assert.equal(api.ambiguousRows(day,true).length,2);
let h=api.renderH(),g=api.renderG();
assert.match(h,/viewBox="0 0 1495 1874"/);assert.match(h,/cx="1038" cy="355\.4"/);assert.equal((h.match(/<circle /g)||[]).length,1);
assert.match(g,/viewBox="0 0 2375 3080"/);assert.match(g,/cx="447" cy="975/);assert.equal((g.match(/<circle /g)||[]).length,1);
assert.match(api.renderCenso('1a'),/Revisión de Anexo 1A/);assert.match(api.renderCenso('1a'),/Ficticio/);assert(!api.renderCenso('1a').includes('anexo_1a_clean.png'));
// Month spanning six calendar weeks; missing temperatures are never plotted as zero.
fields.vatFormatMonth.value='2026-08';
data.coldChainTemperatures.push(
 {type:'fridge',unitId:'u',equipmentId:'REF-1',date:'2026-08-01',slot:'08:00',temperature:8},
 {type:'fridge',unitId:'u',equipmentId:'REF-1',date:'2026-08-31',slot:'08:00',temperature:2},
 {type:'fridge',unitId:'u',equipmentId:'REF-1',date:'2026-08-31',slot:'12:00',temperature:null},
 {type:'fridge',unitId:'other',equipmentId:'REF-1',date:'2026-08-31',slot:'16:00',temperature:4},
 {type:'fridge',unitId:'u',equipmentId:'REF-1',date:'2026-08-31',slot:'',temperature:4});
const six=api.renderG();assert.equal((six.match(/<circle /g)||[]).length,2);assert(!six.includes('NaN'));
const ranges=html=>{const found=[...html.matchAll(/data-week="(\d)" data-limit="(from|to)"[^>]*>(\d+)<\/text>/g)],result=[];for(const [,w,k,n] of found)(result[Number(w)-1]||=([]))[k==='from'?0:1]=Number(n);return result};
assert.deepEqual(ranges(six),[[1,2],[3,9],[10,16],[17,23],[24,30],[31,31]]);
fields.vatFormatMonth.value='2027-01';const jan=api.renderG();assert.deepEqual(ranges(jan),[[1,3],[4,10],[11,17],[18,24],[25,31]]);
assert.match(jan,/text-anchor="middle" xml:space="preserve"><tspan fill="#111">ENTIDAD: <\/tspan><tspan fill="#0057b8" font-weight="700">Veracruz<\/tspan>/);
for(const [ym,days] of [['2027-02',28],['2028-02',29],['2027-04',30]]){fields.vatFormatMonth.value=ym;const weeks=ranges(api.renderG());assert.equal(weeks[0][0],1);assert.equal(weeks.at(-1)[1],days);assert(weeks.every((w,i)=>i===0||w[0]===weeks[i-1][1]+1));}
fields.vatFormatMonth.value='2027-01';

if(process.env.VAT_FORMAT_RENDER_DIR){const path=require('node:path');fs.mkdirSync(process.env.VAT_FORMAT_RENDER_DIR,{recursive:true});for(const [k,html] of Object.entries({h,g,six,jan,cn:api.renderCenso('1a'),rda:api.render06()}))fs.writeFileSync(path.join(process.env.VAT_FORMAT_RENDER_DIR,k+'.html'),html)}
// Persistent risk edit: authorized own application only, verified storage and audit.
window.VATWinterCapture={risks:['Diabetes mellitus'],general:'Sin factores de riesgo',unknown:'No documentado'};
data.patients.push({id:2,birth:'1990-01-01',name:'Ficticio adulto'});
const risk={...base,id:80,patientId:2,vaccine:'COVID-19',screening:{winterVolumeMl:0.5,winterBrand:'Moderna'}};
data.vaccinations.push(risk,{...risk,id:81,appliedById:'b',screening:{}});
let saved='',sync=0;
context.confirm=()=>true;context.alert=()=>{};context.localStorage={getItem:()=>saved};
window.save=()=>{saved=JSON.stringify(data);return true};window.VATRecordSync={captureChanges:()=>sync++};
window.vat06SetDraft({dataset:{reportKey:'80'},value:'Diabetes mellitus'});
assert.equal(JSON.parse(saved).vaccinations.find(x=>x.id===80).screening.covidRisk,'Diabetes mellitus');assert.equal(risk.screening.winterVolumeMl,0.5);assert.equal(risk.reportClassificationHistory.length,1);assert.equal(sync,1);
window.vat06SetDraft({dataset:{reportKey:'81'},value:'Diabetes mellitus'});assert.equal(data.vaccinations.find(x=>x.id===81).screening.covidRisk,undefined);
permitted=false;assert.equal(api.appRows(day,true).length,0);assert.match(api.renderH(),/no autorizada/);
console.log('PASS: unit and vaccinator scope, history excluded, real H/G geometry, access denied without permission');

