const assert=require('node:assert/strict');
const {createClient}=require('./client.js');
const encounter='11111111-1111-1111-1111-111111111111',order='22222222-2222-2222-2222-222222222222';
let enabled=false,scope='actor|unit',calls=[];
const client=createClient({context:()=>scope,rpc:async(name,args)=>{
 calls.push({name,args});
 if(name==='vat_national_find')return {available:true,encounter_id:encounter};
 if(name==='vat_national_capture_orders')return {enabled,orders:[{id:order,vaccine:'SYN',dose:'1',route:'synthetic',site:'synthetic',product:'SYN',lot:'LOT'}]};
 if(name==='vat_national_commit_order')return order;
 throw Error(name);
}});
(async()=>{
 await assert.rejects(()=>client.captureOrders());
 await client.find('TEST200101HXXABC00','2001-01-01',true);
 assert.deepEqual(await client.captureOrders(),{enabled:false,orders:[]});
 enabled=true;
 assert.equal((await client.captureOrders()).orders[0].id,order);
 const count=calls.length;
 await assert.rejects(()=>client.commitOrder(order,false));
 assert.equal(calls.length,count);
 assert.equal(await client.commitOrder(order,true),order);
 assert.deepEqual(calls.at(-1).args,{p_encounter:encounter,p_order:order,p_applied:true});
 scope='another|unit';await assert.rejects(()=>client.commitOrder(order,true));
 console.log('PASS: capture gate, server order, confirmation, session scope');
})().catch(e=>{console.error(e);process.exitCode=1});
