(function(root){
"use strict";
// Native Supabase Auth, never a local PIN/Face ID simulation. Staging only.
// The native API is experimental; no credential material is written by this module.
function create({client,config,environment,context,plusStatus,allowed}){
 const auth=client?.auth;
 const available=()=>allowed(config,environment.location)===true&&environment.isSecureContext===true&&
 environment.online()===true&&typeof environment.PublicKeyCredential==="function"&&
 typeof auth?.registerPasskey==="function"&&typeof auth?.signInWithPasskey==="function";
 let busy=false;
 const exclusive=async fn=>{if(busy)throw Error("Ya hay una operación de llave de acceso en curso.");if(!available())throw Error("Llaves de acceso no habilitadas en este entorno.");busy=true;try{return await fn()}finally{busy=false}};
 const call=async fn=>{const {data,error}=await fn();if(error){
  if(error.name==="NotAllowedError"||error.code==="webauthn_challenge_expired")throw Error("Operación cancelada o vencida. Inténtalo otra vez.");
  throw Error("No se pudo verificar la llave de acceso. Puedes usar tu contraseña.");
 }return data};
 const actor=()=>context.actor();
 const verified=async uid=>{if(!uid||actor()!==uid)throw Error("La sesión cambió.");const user=(await call(()=>auth.getUser()))?.user;
  if(actor()!==uid||user?.id!==uid||user.is_anonymous||!(user.email_confirmed_at||user.phone_confirmed_at))throw Error("Inicia sesión con una cuenta confirmada.");return user};
 const api={
  available,
  register:()=>exclusive(async()=>{
   const uid=actor();await verified(uid);
   const plus=await plusStatus(uid);
   if(actor()!==uid||plus?.active!==true||!Number.isFinite(Date.parse(plus.valid_until))||Date.parse(plus.valid_until)<=Date.now())throw Error("Necesitas VAT Plus activo para registrar una llave.");
   const data=await call(()=>auth.registerPasskey());if(actor()!==uid||!data?.id)throw Error("No se pudo confirmar el registro en tu sesión.");return {id:data.id,name:data.friendly_name||"Llave de acceso"};
  }),
  signIn:()=>exclusive(async()=>{
   if(actor())throw Error("Cierra la sesión actual antes de iniciar con otra cuenta.");
   const data=await call(()=>auth.signInWithPasskey());
   if(!data?.session||!data?.user?.id)throw Error("No se recibió una sesión válida.");
   // The caller must use the normal session, privacy and account isolation flow before opening any records.
   return data;
  }),
  list:()=>exclusive(async()=>{const uid=actor();await verified(uid);const data=await call(()=>auth.passkey.list());if(actor()!==uid)throw Error("La sesión cambió.");return Array.isArray(data)?data.map(x=>({id:x.id,name:x.friendly_name||"Llave de acceso",created_at:x.created_at,last_used_at:x.last_used_at})):[]}),
  remove:key=>exclusive(async()=>{const uid=actor();await verified(uid);if(!key||typeof key!=="string")throw Error("Selecciona una llave.");await call(()=>auth.passkey.delete({passkeyId:key}));if(actor()!==uid)throw Error("La sesión cambió.");return true})
 };
 return Object.freeze(api);
}
if(typeof module!=="undefined"&&module.exports)module.exports={create};else root.VATPasskeys={create};
})(typeof window!=="undefined"?window:globalThis);
