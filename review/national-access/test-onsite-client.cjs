const assert=require('node:assert/strict'),fs=require('node:fs'),{createClient,validSignature,ONSITE_NOTICE,ONSITE_VERSION}=require('./client.js');
const receipt='a0000000-0000-0000-0000-000000000001',enc='b0000000-0000-0000-0000-000000000001',id='30000000-0000-0000-0000-000000000001',signature=[[[100,100],[300,400]]];
const args={requestId:receipt,curp:'TEST200101HXXABC00',birth:'2001-01-01',checked:true,acknowledged:true,representative:'titular',signerName:'Paciente Ficticio',mode:'pantalla',signature,paperChecked:false};
const sql=fs.readFileSync(require('node:path').join(__dirname,'011-onsite-consent-candidate.sql'),'utf8');assert(sql.includes(ONSITE_NOTICE));assert(sql.includes(ONSITE_VERSION));
let context='actor|unit',clock=0,recordCalls=0,authorized=false,requests=[];
const client=createClient({context:()=>context,clock:()=>clock,rpc:async(method,p)=>{
 requests.push([method,p]);
 if(method==='vat_national_authorize_onsite'){authorized=true;return {available:true,receipt_id:receipt,encounter_id:enc,ttl_seconds:5,expires_at:'2026-12-27T15:00:05Z'}}
 if(method==='vat_national_record'){recordCalls++;if(!authorized)throw Error('denied');return {patient:{id},vaccinations:[]}}
 if(method==='vat_national_revoke_onsite'){authorized=false;return p.p_receipt===receipt}
 throw Error('unexpected');
}});
(async()=>{
 assert(!validSignature([]));assert(!validSignature([[[1,2],[1,2]]]));assert(!validSignature([[[1,2],[12000,2]]]));assert(validSignature(signature));
 await assert.rejects(client.authorizeOnsite({...args,signature:[]}));await assert.rejects(client.authorizeOnsite({...args,acknowledged:false}));await assert.rejects(client.authorizeOnsite({...args,mode:'papel',paperChecked:false}));assert.equal(requests.length,0);
 assert.equal((await client.authorizeOnsite(args)).receipt,receipt);assert.deepEqual(requests[0][1].p_signature,signature);assert.equal((await client.read()).patient.id,id);assert.equal(recordCalls,1);
 assert.equal(await client.revokeOnsite(),true);assert(!client.active());await assert.rejects(client.read());
 await client.authorizeOnsite({...args,mode:'papel',paperChecked:true});assert.equal(requests.at(-1)[1].p_signature,null);clock=5000;assert(!client.active());
 clock=0;await client.authorizeOnsite(args);context='other|unit';assert(!client.active());await assert.rejects(client.read());console.log('PASS: onsite signature/paper, receipt, expiry, scope and revocation');
})().catch(e=>{console.error(e);process.exitCode=1});
