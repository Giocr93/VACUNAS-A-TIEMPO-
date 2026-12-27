const assert=require('node:assert/strict'),{createClient,identity}=require('./client.js');
const id='30000000-0000-0000-0000-000000000001',enc='40000000-0000-0000-0000-000000000001',curp='TEST200101HXXABC00',birth='2001-01-01';
let actor='a|unit',granted=false,now=0,calls=[],gate=null;
const rpc=async(name,args)=>{calls.push([name,args]);switch(name){
case 'vat_national_find':return granted?{available:true,encounter_id:enc}:{available:false};
case 'vat_national_record':if(!granted)throw Error('denied');if(gate)await gate;return {patient:{id,first_name:'Ficticio',phone:'no mostrar',clinical_data:{secret:1}},vaccinations:[{vaccine_code:'Td',dose_code:'1',application_date:birth,source:'test',note:'no mostrar'}],history_complete:true};
case 'vat_national_check':if(!granted)throw Error('denied');return true;
case 'vat_national_consent_by_identity':granted=args.p_granted;return granted;
default:throw Error('unexpected');}};
const c=createClient({rpc,context:()=>actor,clock:()=>now});
(async()=>{
assert.throws(()=>identity('invalid',birth));assert.throws(()=>identity(curp,'2026-02-31'));
await assert.rejects(c.find(curp,birth,false));assert.equal(calls.length,0);
assert.equal(await c.find(curp,birth,true),false);assert.equal(c.active(),false);await assert.rejects(c.read());
await assert.rejects(c.consent(curp,birth,true,'bad','titular',true));
assert.equal(await c.consent(curp,birth,true,'ref-ficticia-001','titular',true),true);
assert.equal(await c.find(curp,birth,true),true);const data=await c.read();assert.equal(data.patient.first_name,'Ficticio');assert.equal(data.history_complete,false);assert(!('phone' in data.patient));assert(!('clinical_data' in data.patient));assert(!('note' in data.vaccinations[0]));
assert.equal(await c.check(),true);granted=false;assert.equal(await c.check(),false);assert(!c.active());await assert.rejects(c.read());
granted=true;await c.find(curp,birth,true);actor='other|unit';assert(!c.active());await assert.rejects(c.read());
actor='a|unit';await c.find(curp,birth,true);now=20*60000;assert(!c.active());now=0;
await c.find(curp,birth,true);let resolve;gate=new Promise(r=>resolve=r);const pending=c.read();c.close();resolve();await assert.rejects(pending);assert(!c.active());
gate=null;await c.find(curp,birth,true);actor='';assert(!c.active());await assert.rejects(c.find(curp,birth,true));
assert(calls.every(([n])=>n.startsWith('vat_national_')));console.log('PASS: no access without consent, exact identity, minimal view, revocation, session change, expiry, late response discarded.');
})().catch(e=>{console.error(e);process.exitCode=1});
