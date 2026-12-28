const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {FAMILY_URL,INVITATION,phoneFor,whatsAppUrl,localKey}=require('../portal-retired.js');
assert.equal(phoneFor({phone:'2291234567',whatsappConsent:true}),'522291234567');
assert.equal(phoneFor({phone:'2291234567'}),'');assert.equal(phoneFor({phone:'123',whatsappConsent:true}),'');
assert.equal(localKey({id:1,_syncId:'local-key'}),'local-key');
assert(INVITATION.includes(FAMILY_URL));assert(!INVITATION.includes('token='));
assert.equal(new URL(whatsAppUrl(INVITATION)).hostname,'wa.me');assert.equal(new URL(whatsAppUrl(INVITATION)).searchParams.get('text'),INVITATION);
assert.equal(new URL(whatsAppUrl('recordatorio','522291234567')).pathname,'/522291234567');
class Node {
 constructor(tag){this.tag=tag;this.children=[];this.style={};this.dataset={};this.value='';this.textContent='';this.events={};this.width=256}
 append(...items){this.children.push(...items)} replaceChildren(...items){this.children=items} setAttribute(){} addEventListener(name,fn){this.events[name]=fn} remove(){this.removed=true} showModal(){this.open=true} querySelector(){return null} click(){return this.onclick?.()} toDataURL(){return 'data:image/png;base64,TEST'}
}
const body=new Node('body'),d={body,readyState:'loading',addEventListener(){},getElementById(){return null},createElement:t=>new Node(t),createTextNode:t=>({textContent:t,children:[]})};
let actor='staff',unit='unit-a',calls=[],qr='',opened=[],tick,confirmed=true,alerts=[];
const p={id:1,_syncId:'local-key',name:'Ficticio',registeredUnitId:'unit-a',phone:'2291234567',whatsappConsent:true};
const w={document:d,location:{hash:'',search:'',pathname:'/'},navigator:{onLine:true,clipboard:{writeText:async()=>{}}},VATUnitContext:{ready:()=>true,currentUnit:()=>unit,identityUnit:()=>unit},VATIdentity:{current:()=>({id:actor})},VAT:{getPatientById:id=>String(id)==='1'?p:null,getAppointments:()=>[]},VATQR:{draw:x=>qr=x},VATCloud:{getClient:async()=>({rpc:async(name,args)=>{calls.push([name,args]);if(name==='vat_family_center')return {data:{links:[{link_id:'L',account_name:'Cuenta ficticia',relationship:'Madre'}],pending:[{member_id:'M',account_name:'Solicitud ficticia'}],can_manage:true,matched_identity:true}};return {data:true}}})},setInterval:fn=>{tick=fn;return 1},clearInterval(){},open:url=>opened.push(url),confirm:()=>confirmed,alert:s=>alerts.push(s),addEventListener(){}};
const ctx=vm.createContext({window:w,URLSearchParams,Date,console});vm.runInContext(fs.readFileSync(__dirname+'/../portal-retired.js','utf8'),ctx);
const collect=(node,pred)=>[...(pred(node)?[node]:[]),...(node.children||[]).flatMap(x=>collect(x,pred))],find=(label)=>collect(body,n=>n.tag==='button'&&n.textContent===label).at(-1),flush=()=>new Promise(r=>setImmediate(r));
(async()=>{w.VATFamilyPortal.openStaff(1);await flush();assert.equal(qr,FAMILY_URL);assert.equal(calls[0][0],'vat_family_center');assert.equal(calls[0][1].p_local_id,'local-key');assert(find('Confirmar vínculo').disabled);
await find('Compartir por WhatsApp').click();assert.equal(new URL(opened[0]).searchParams.get('text'),INVITATION);
const selects=collect(body,n=>n.tag==='select');selects.at(-1).value='solicitud_titular';await find('Revocar vínculo').click();await flush();assert(calls.some(x=>x[0]==='vat_family_center_revoke'&&x[1].p_link_id==='L'));
const checks=collect(body,n=>n.tag==='input'&&n.type==='checkbox');checks.at(-1).checked=true;checks.at(-1).onchange();await find('Confirmar vínculo').click();await flush();assert(calls.some(x=>x[0]==='vat_family_center_approve'&&x[1].p_member_id==='M'));
unit='other';tick();assert(body.children.at(-1).removed);w.VATFamilyPortal.openStaff(1);assert(alerts.length);console.log('PASS: generic invitation QR, consent-gated WhatsApp, live linked-account operations, explicit approval, unit scope and stale dialog closure');})().catch(e=>{console.error(e);process.exitCode=1});
