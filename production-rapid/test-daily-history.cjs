const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const dist=process.argv[2]||'release-dist',day='2026-12-30';
const user={id:'u1',unitId:'unit1',email:'u1@example.invalid',role:'administrador'};
let permitted=true,format=true,ready=true;const data={patients:[],vaccinations:[]};
const rec={date:day,recordType:'current',unitId:'unit1',appliedById:'u1',vaccine:'Influenza'};
data.vaccinations.push({...rec,id:1},{...rec,id:2,date:day+'T15:05:00Z'},
 {...rec,id:3,date:'2026-12-01'}, {...rec,id:4,date:'2026-12-31'},
 {...rec,id:5,unitId:'unit2'}, {...rec,id:6,recordType:'history'},
 {...rec,id:7,appliedById:'other'}, {...rec,id:8,appliedById:'',vaccinator:'Ficticio'},
 {...rec,id:9,unitId:''}, {...rec,id:10,_globalHistoryReference:true},
 {...rec,id:11,appliedById:'',applied_by_id:'u1',unitId:'',application_unit_id:'unit1'},
 {...rec,id:12,unit_id:'unit2'}, {...rec,id:13,deleted:true});
const fields={vat55css:{},app:{classList:{contains:()=>false}},vatFormatDate:{value:day}};
let storage=new Map();
const window={data,VATIdentity:{current:()=>user,allowed:k=>permitted&&(k==='officialFormats'?format:true)},VATUnitContext:{currentUnit:()=>user.unitId,ready:()=>ready,identityUnit:u=>u.unitId}};
const ctx=vm.createContext({window,document:{getElementById:k=>fields[k]||null},sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},console});
vm.runInContext(fs.readFileSync(dist+'/js/modules/module-61-vat-v193155-official-formats-final.js','utf8'),ctx);
const api=window.VATOfficialFinal,ids=r=>r.map(v=>v.id).join(',');
assert.equal(ids(api.dailyRows(day)),'1,2,11');assert.equal(ids(api.appRows(day,true)),'1,2,11');
assert.equal(ids(api.dailyRows('2026-12-01')),'3');assert.equal(ids(api.dailyRows('2026-12-31')),'4');
assert(!api.validCut('2026-12-32'));assert(!api.validCut('2026-02-29'));assert(!api.validCut('2099-01-01'));assert(!api.validCut(''));
assert.equal(window.vatSetOfficialCutDate('2026-12-01'),true);assert.equal(fields.vatFormatDate.value,'2026-12-01');assert.equal(storage.get('vat_official_cut_date::unit1'),'2026-12-01');assert.equal(window.vatSetOfficialCutDate('2026-12-32'),false);assert.equal(fields.vatFormatDate.value,'2026-12-01');assert.equal(window.vatSetOfficialCutDate(day),true);
let r=api.dailyReview(day);assert.equal(r.own,3);assert.equal(r.pending,2);assert.equal(r.other,2);assert.equal(r.excluded,1);assert.equal(ids(r.review),'7,8');
format=false;assert.equal(ids(api.dailyRows(day)),'1,2,11');assert.equal(api.appRows(day,true).length,0);format=true;
user.role='enfermeria';r=api.dailyReview(day);assert.equal(r.other,0);assert.equal(r.review.length,0);assert.equal(r.excluded,1);
ready=false;assert.equal(api.dailyRows(day).length,0);assert.equal(api.dailyReview(day).allowed,false);ready=true;
permitted=false;assert.equal(api.dailyRows(day).length,0);assert.equal(api.dailyReview(day).allowed,false);
const nav=fs.readFileSync(dist+'/js/modules/module-120-vat-daily-navigation.js','utf8');
assert(nav.includes('root.vatSetOfficialCutDate=function(d)'));assert(nav.includes("field.removeAttribute('min')"));assert(nav.includes("root.addEventListener('vat-sync-state'"));
console.log('PASS: 30-Dec and earlier dates, 1-Jan year rollover, no seven-day restriction, same own RDA rows, legacy field aliases, attribution warnings, permission and unit isolation.');
