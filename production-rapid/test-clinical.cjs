const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(process.argv[2]||'release-dist','js/modules');
const load=(c,n)=>vm.runInContext(fs.readFileSync(path.join(dir,fs.readdirSync(dir).find(f=>f.startsWith('module-'+n+'-'))),'utf8'),c);
const now=new Date(),today=new Date(now-now.getTimezoneOffset()*60000).toISOString().slice(0,10);
const dayOff=n=>new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10);
const ago=n=>new Date(now.getTime()-n*60000).toISOString();
function setup(){
 const lot={id:'L',vaccine:'Hepatitis B',lot:'TEST',qty:10,expiry:dayOff(2),dosesPerVial:10,productCode:'HEPB_20',active:true};
 const vial={id:'V',inventoryId:'L',openedAt:ago(5),policyHours:1,remaining:5,status:'open'};
 const p={id:'P',birth:'1990-01-01',name:'Ficticio'};
 const row={index:1,mode:'current',lotId:'L',date:today,vaccine:lot.vaccine,route:'Intramuscular',site:'Región deltoidea derecha',dose:'Primera'};
 const data={patients:[p],inventory:[lot],openVials:[vial],vaccinations:[],openVialAudit:[]};
 const nodes={vatV165Msg:{},vatV165Patient:{value:'P'},vatV165Vaccinator:{value:'Prueba'},vatV165Reviewed:{checked:true}};
 let saved=JSON.stringify(data),mode='ok';
 const c=vm.createContext({data,console:{info(){},warn(){},error(){}},document:{readyState:'complete',getElementById:id=>nodes[id]||null,querySelectorAll:()=>[],addEventListener(){}},localStorage:{getItem:()=>saved},sessionStorage:{getItem:()=>null},setTimeout:fn=>{fn();return 0},confirm:()=>true,vatV165Collect:()=>[row],save:()=>{if(mode==='fail')return false;saved=JSON.stringify(data);if(mode==='after')throw Error('postcommit');return true}});
 c.window=c;load(c,'38');load(c,'72');const original=c.vatV165Save;load(c,'39');assert.equal(c.vatV165Save,original,'legacy helper must not wrap save');
 const gate=()=>c.VATClinicalSafety.gate({patient:p,row,lot,batch:[row]});
 return {c,lot,vial,p,row,data,nodes,gate,setMode:m=>mode=m,saved:()=>JSON.parse(saved)};
}
{
 const t=setup();assert(t.gate().ok);
 t.row.route='Oral';assert(!t.gate().ok);t.row.route='Intramuscular';
 t.lot.active=false;assert(!t.gate().ok);t.lot.active=true;
 t.lot.expiry=dayOff(-1);assert(!t.gate().ok);t.lot.expiry='2026-02-30';assert(!t.gate().ok);t.lot.expiry=dayOff(2);
 t.lot.qty='bad';assert(!t.gate().ok);t.lot.qty=10;
 t.vial.openedAt=ago(61);assert(!t.gate().ok);t.vial.openedAt=ago(-5);assert(!t.gate().ok);t.vial.openedAt=ago(5);
 t.vial.policyHours=null;assert(!t.gate().ok);t.vial.policyHours=1;
 t.vial.manualUseBy=ago(1);assert(!t.gate().ok);delete t.vial.manualUseBy;
 t.row.date=dayOff(-1);assert(!t.gate().ok);t.row.date=today;
 t.data.openVials.push({...t.vial,id:'V2'});assert(!t.gate().ok);
 t.row.row={querySelector:()=>({value:'V2'})};assert.equal(t.gate().vial.id,'V2');
}
{
 const t=setup();t.c.vatV165Save();assert.equal(t.data.vaccinations.length,1);assert.equal(t.lot.qty,9);assert.equal(t.vial.remaining,4);assert.equal(t.data.openVialAudit.length,1);assert.equal(t.saved().vaccinations.length,1);t.c.vatV165Save();assert.equal(t.lot.qty,9);assert.equal(t.vial.remaining,4);
}
{
 const t=setup();t.setMode('fail');t.c.vatV165Save();assert.equal(t.data.vaccinations.length,0);assert.equal(t.lot.qty,10);assert.equal(t.vial.remaining,5);assert.equal(t.data.openVialAudit.length,0);
}
{
 const t=setup();t.setMode('after');t.c.vatV165Save();assert.equal(t.data.vaccinations.length,1);assert.equal(t.lot.qty,9);assert.equal(t.vial.remaining,4);assert.equal(t.saved().vaccinations.length,1);
}
console.log('PASS native clinical gate: blocked invalid registrations, single consumption, duplicate guard, rollback and postcommit recovery.');
{
 const t=setup();
 const {clinicalPreflight}=require('../review/national-access/client.js');
 const record={patient:{id:'national-patient',birth_date:'1990-01-01'},vaccinations:[]};
 const opt={vaccine:'Hepatitis B',dose:'Primera',route:'Intramuscular',site:'Región deltoidea derecha',stock_units:1,lot:t.lot,vials:[{...t.vial,lot:t.lot.lot,vaccine:t.lot.vaccine}]};
 const before=JSON.stringify(t.data);
 assert(clinicalPreflight(record,opt,'V',t.c.VATClinicalSafety,today).ok);
 assert(!clinicalPreflight(record,{...opt,route:'Oral'},'V',t.c.VATClinicalSafety,today).ok);
 assert(!clinicalPreflight(record,opt,'',t.c.VATClinicalSafety,today).ok);
 record.vaccinations.push({vaccine_code:'Hepatitis B',dose_code:'Primera',application_date:today});
 assert(!clinicalPreflight(record,opt,'V',t.c.VATClinicalSafety,today).ok);
 assert.equal(JSON.stringify(t.data),before,'national evaluation must not modify native data');
 console.log('PASS: native clinical engine scoped to national history and selected vial, no local writes');
}

{
 const t=setup(), rule=t.c.VATClinicalSafety.hepBDoseInfo;
 const reviewed={dose:'Primera',row:{querySelector:()=>({checked:true,dataset:{reviewKey:['',today,t.lot.id,'Primera'].join('|')}})}};
 const adolescent={birth:dayOff(-12*365-4)},newborn={birth:dayOff(-2)},child={birth:dayOff(-3*365)};
 assert(!rule(t.lot,adolescent,today,t.row).allowed,'minor requires explicit review');
 assert.equal(rule(t.lot,adolescent,today,reviewed).mcg,20,'rescue not inferred as pediatric dose');
 assert(!rule(t.lot,newborn,today,reviewed).allowed,'half dose would miscount 1 mL inventory');
 t.lot.dosesPerVial=20;t.lot.doseUnitMl=.5;
 assert.equal(rule(t.lot,newborn,today,reviewed).mcg,10);
 assert.equal(rule(t.lot,newborn,today,reviewed).units,1);
 assert.equal(rule(t.lot,adolescent,today,reviewed).units,2);
 assert(!rule(t.lot,newborn,today,{...reviewed,dose:'Dosis cero'}).allowed,'special neonatal protocol not auto authorized');
 assert(!rule(t.lot,child,today,reviewed).allowed);
 assert(!rule(t.lot,{birth:'2026-02-30'},today,reviewed).allowed);
 assert(!rule({...t.lot,productCode:''},adolescent,today,reviewed).allowed);
 console.log('PASS: HepB presentation, verified adolescent review, neonatal exception hold and volume inventory.');
}
