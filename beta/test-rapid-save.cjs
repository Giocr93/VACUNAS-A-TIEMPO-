const assert=require('node:assert/strict');
require('./rapid-capture.js');
const {persistRapidPatient}=global.VATRapid;
(async()=>{
 const p={id:100,name:'Paciente ficticio'}, prior={id:99};
 let data={patients:[prior]},calls=0;
 assert.equal((await persistRapidPatient(data,p,()=>{calls++;return true})).ok,true);
 assert.equal(calls,1);assert.deepEqual(data.patients,[prior,p]);
 assert.equal((await persistRapidPatient(data,p,()=>{calls++})).ok,false);assert.equal(calls,1);
 data={patients:[prior]};
 assert.equal((await persistRapidPatient(data,p,()=>false)).ok,false);assert.deepEqual(data.patients,[prior]);
 assert.equal((await persistRapidPatient(data,p,async()=>{throw Error('storage')})).ok,false);assert.deepEqual(data.patients,[prior]);
 assert.equal((await persistRapidPatient(data,p,null)).ok,false);assert.deepEqual(data.patients,[prior]);
 assert.equal((await persistRapidPatient(null,p,()=>true)).ok,false);
 // If another operation adds an unrelated patient, never pop the wrong record.
 data={patients:[prior]};
 const other={id:101};
 const outcome=await persistRapidPatient(data,p,async()=>{data.patients.push(other);return false});
 assert.equal(outcome.ok,false);assert.deepEqual(data.patients,[prior,other]);
 // A wrapper may fail after the core storage commit; do not remove the persisted patient.
 const saved=await persistRapidPatient(data,p,()=>{throw Error('wrapper')},id=>id===100);
 assert.equal(saved.ok,true);assert.equal(saved.warning,true);assert.ok(data.patients.includes(p));
 console.log('PASS: alta, duplicado, error síncrono/asíncrono, almacenamiento ausente, reversión exacta y guardado confirmado.');
})().catch(e=>{console.error(e);process.exitCode=1});
