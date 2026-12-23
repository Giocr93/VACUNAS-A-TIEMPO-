(function(root){
"use strict";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id=x=>{if(!UUID.test(String(x)))throw Error("Identificador no válido");return x};
const prod="kvnvgevogxivkwoswbqh";
// Explicit isolated staging only. This is an operational guard, not authorization.
// RPCs must independently validate the real JWT and ownership on the server.
function stagingAllowed(config,location){
 try{
 const url=new URL(config.supabaseUrl),origin=new URL(config.origin);
 return config.enabled===true&&config.syntheticOnly===true&&location.origin===origin.origin&&
 origin.protocol==="https:"&&origin.hostname!=="vacunasatiempofamilias.netlify.app"&&url.protocol==="https:"&&
 /^[a-z0-9]+\.supabase\.co$/.test(url.hostname)&&url.hostname!==prod+".supabase.co"&&
 !url.username&&!url.password&&!url.port&&url.pathname==="/"&&!url.search&&!url.hash;
 }catch{return false}
}
function rpcAdapter(client,config,location,context){
 if(!stagingAllowed(config,location)||!client?.rpc||typeof context?.actor!=="function")throw Error("Vinculación de pruebas no habilitada");
 const call=async(name,args)=>{
  const before=context.actor();if(!before||!context.online())throw Error("Inicia sesión y conéctate a internet.");
  const {data,error}=await client.rpc(name,args);if(before!==context.actor()||!context.online())throw Error("La sesión o la conexión cambió.");
  if(error)throw Error("No fue posible completar la operación. Verifica los permisos o inténtalo de nuevo.");
  return data;
 };
 return Object.freeze({
  status:member=>call("vat_bridge_status",{p_member_id:id(member)}),
  request:async(member,unit,notice,identity,history)=>{
   if(identity!==true||typeof history!=="boolean"||!notice)throw Error("Confirma el aviso y las autorizaciones.");
   return call("vat_bridge_request",{p_member_id:id(member),p_unit_id:id(unit),p_notice:notice,p_identity_consent:true,p_family_history:false,p_professional_history:history});
  },
  revoke:rid=>call("vat_bridge_revoke",{p_request_id:id(rid)}),
  history:rid=>call("vat_bridge_history",{p_request_id:id(rid)}),
  queue:unit=>call("vat_bridge_queue",{p_unit_id:id(unit)}),
  decide:async(rid,patient,method,approved)=>{
   if(typeof approved!=="boolean"||approved&&(!UUID.test(String(patient))||!["identity_verified_in_person","guardian_verified_in_person"].includes(method)))throw Error("Verifica la identidad.");
   return call("vat_bridge_decide",{p_request_id:id(rid),p_patient_id:approved?id(patient):null,p_method:approved?method:null,p_approve:approved});
  }
 });
}
const demoId=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
function demo(){
 const unit={id:demoId(1),name:"Unidad ficticia BETA",notice:"demo-v1",noticeText:"Aviso de prueba: únicamente se utilizan pacientes inventados. La autorización de identidad y la consulta del historial profesional son decisiones independientes. Puedes revocar la vinculación en cualquier momento."};
 const members=[{id:demoId(41),name:"Paciente DEMO Uno",birth:"2020-01-01",sex:"Masculino",guardian:true},{id:demoId(42),name:"Paciente DEMO Dos",birth:"1980-02-10",sex:"Femenino",guardian:false}];
 const patients=[{id:demoId(51),name:"Paciente DEMO Uno",birth:"2020-01-01",sex:"Masculino"},{id:demoId(52),name:"Paciente DEMO Dos",birth:"1980-02-10",sex:"Femenino"},{id:demoId(53),name:"Paciente DEMO Similar",birth:"2020-01-01",sex:"Masculino"}];
 let counter=100;const requests=[];
 const get=rid=>{const r=requests.find(x=>x.id===rid);if(!r)throw Error("Solicitud no disponible");return r};
 const member=mid=>{const m=members.find(x=>x.id===mid);if(!m)throw Error("Cartilla no disponible");return m};
 const output=r=>r?{id:r.id,status:r.status,history_to_family:r.history,currently_enabled:["pending","approved"].includes(r.status),unit_id:unit.id}:{};
 const family={
  async status(mid){member(mid);return output(requests.filter(r=>r.member===mid).at(-1))},
  async request(mid,uid,notice,identity,history){member(mid);if(uid!==unit.id||notice!==unit.notice||identity!==true||typeof history!=="boolean")throw Error("Solicitud no autorizada");
   const prior=requests.find(r=>r.member===mid&&["pending","approved"].includes(r.status));if(prior){if(prior.history===history)return prior.id;throw Error("Revoca la solicitud anterior antes de cambiar permisos.")}
   const r={id:demoId(++counter),member:mid,history,status:"pending",created:new Date().toISOString()};requests.push(r);return r.id;
  },
  async revoke(rid){const r=get(rid);if(!["pending","approved","revoked"].includes(r.status))throw Error("Solicitud cerrada");r.status="revoked";return "revoked"},
  async history(rid){const r=get(rid);if(r.status!=="approved"||!r.history)throw Error("Historial no autorizado");return [{id:demoId(61),vaccine:"Vacuna DEMO",dose:"1",date:"2025-01-01",lot:"FICTICIO",source:"profesional"}]}
 };
 const professional={
  async queue(uid){if(uid!==unit.id)throw Error("Unidad no autorizada");return requests.filter(r=>r.status==="pending").map(r=>{const m=member(r.member);return {id:r.id,full_name:m.name,birth_date:m.birth,sex:m.sex,relationship_to_account:m.guardian?"hijo":"titular",professional_history_to_family:r.history,requested_at:r.created}})},
  async decide(rid,pid,method,approved){const r=get(rid);if(r.status!=="pending"||typeof approved!=="boolean")throw Error("Solicitud no disponible");
   if(!approved){r.status="rejected";return r.status}const m=member(r.member),p=patients.find(x=>x.id===pid);
   if(!p||p.birth!==m.birth||p.name!==m.name||p.sex!==m.sex)throw Error("Identidad requiere conciliación");
   if(method!==(m.guardian?"guardian_verified_in_person":"identity_verified_in_person")&&!(method==="guardian_verified_in_person"&&!m.guardian))throw Error("Verificación requerida");
   if(requests.some(x=>x!==r&&x.status==="approved"&&x.patient===pid))throw Error("Ya existe una cartilla vinculada.");
   r.patient=pid;r.status="approved";return r.status
  }
 };
 return {unit,members,patients,family,professional};
}
const api={UUID,stagingAllowed,rpcAdapter,demo};
if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.VATBridgeClient=api;
})(typeof window!=="undefined"?window:globalThis);
