const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const dist=process.argv[2]||'release-dist',day='2026-12-07';
const actor={id:'a',unitId:'u',email:'a@example.invalid',name:'Profesional ficticio'};
let permitted=true;
const fields={vatFormatDate:{value:day},vatFormatMonth:{value:'2026-12'},vatFormatFridge:{value:'REF-1'},vatFormatThermoContext:{value:'unit:u'},vat55css:{},app:{classList:{contains:()=>false}}};
const base={patientId:1,date:day,vaccine:'BCG',dose:'Única',recordType:'current',unitId:'u',appliedById:'a'};
const data={patients:[{id:1,birth:'2026-12-01',name:'Ficticio',healthCoverageCode:'1'}],vaccinations:[{...base,id:1},{...base,id:2,unitId:'other'},{...base,id:3,recordType:'history'},{...base,id:4,_globalHistoryReference:true},{...base,id:5,appliedById:'b'},{...base,id:6,unitId:''},{...base,id:7,appliedById:'',appliedByName:actor.name}],coldChainTemperatures:[{type:'thermo',unitId:'u',date:day,slot:'08:00',temperature:6.5},{type:'thermo',unitId:'other',date:day,slot:'10:00',temperature:5},{type:'fridge',unitId:'u',equipmentId:'REF-1',date:day,slot:'08:00',temperature:6.5},{type:'fridge',unitId:'other',equipmentId:'REF-1',date:day,slot:'12:00',temperature:3}]};
const window={addEventListener(){},data,VATIdentity:{current:()=>actor,allowed:k=>permitted&&k==='officialFormats'},VATUnitContext:{currentUnit:()=>'u',ready:()=>true,identityUnit:u=>u.unitId}};
const context=vm.createContext({window,navigator:{onLine:true},document:{addEventListener(){},getElementById:k=>fields[k]||null},sessionStorage:{getItem:()=>null},console});context.globalThis=window;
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
if(process.env.VAT_FORMAT_RENDER_DIR){const path=require('node:path');fs.mkdirSync(process.env.VAT_FORMAT_RENDER_DIR,{recursive:true});for(const [k,html] of Object.entries({h,g,six,cn:api.renderCenso('1a'),rda:api.render06()}))fs.writeFileSync(path.join(process.env.VAT_FORMAT_RENDER_DIR,k+'.html'),html)}
permitted=false;assert.equal(api.appRows(day,true).length,0);assert.match(api.renderH(),/no autorizada/);
console.log('PASS: unit and vaccinator scope, history excluded, real H/G geometry, access denied without permission');

(async()=>{
 permitted=true;
 const snapshot=JSON.stringify(data);
 const remote={id:'n1',_syncId:'n1',patientId:'foreign-canonical',date:day,vaccine:'BCG',dose:'Única',lot:'N',expiry:'2027-01-01',recordType:'current',unitId:'u',vaccinatorId:'a',nationalReport:true,nationalDosesPerVial:1};
 window.VATCloud={configured:()=>true,getClient:async()=>({rpc:async()=>({data:{complete:true,unit_id:'u',date:day,own_rows:[remote],own_patients:[{id:'foreign-canonical',birth:'2026-12-01',name:'Paciente interunidad ficticio',healthCoverageCode:'1'}],unit_rows:[{...remote,patientId:undefined,vaccinatorId:undefined}]}})})};
 await api.loadNational(day);assert(api.reportReady(day));
 assert.equal(api.appRows(day,true).filter(v=>v.id==='n1').length,1);
 assert.equal(api.reportPatients(day).filter(p=>p.id==='foreign-canonical').length,1);
 assert.match(api.renderCenso('1a'),/Paciente interunidad ficticio/);
 assert.equal(JSON.stringify(data),snapshot);
 permitted=false;assert(!api.reportReady(day));assert.equal(api.appRows(day,true).length,0);
 console.log('PASS: remote application included once in receiving unit reports; no patient import');
})().catch(e=>{console.error(e);process.exitCode=1});
