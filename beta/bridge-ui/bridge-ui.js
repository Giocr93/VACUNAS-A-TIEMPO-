(function(root){
"use strict";
const el=(tag,text,props={})=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;for(const [k,v] of Object.entries(props)){if(k==="className")n.className=v;else n.setAttribute(k,v)}return n};
const btn=(text,fn,secondary=false)=>{const n=el("button",text,{type:"button",className:secondary?"secondary":"primary"});n.onclick=fn;return n};
const msg=()=>el("p","",{className:"feedback",role:"status","aria-live":"polite"});
const choose=(title,items,format)=>{const l=el("label",title),s=el("select");s.append(el("option","Selecciona…",{value:""}));items.forEach(x=>s.append(el("option",format(x),{value:x.id})));l.append(s);return {l,s}};
const check=(text)=>{let l=el("label",undefined,{className:"check"}),c=el("input",undefined,{type:"checkbox"});l.append(c,el("span",text));return {l,c}};
const states={pending:"Pendiente de revisión",approved:"Vinculada",revoked:"Autorización revocada",rejected:"Solicitud rechazada"};
function mountFamily(host,{api,members,units,initialMember,onChanged=()=>{},inside=()=>true}){
 host.replaceChildren();let epoch=0,historyTimer;
 const clearHistory=()=>{clearTimeout(historyTimer);for(const n of host.querySelectorAll("details[data-history]")){n.open=false;n.querySelector("div")?.replaceChildren()}};
 const onVisibility=()=>{if(document.hidden)clearHistory()};
 window.addEventListener("offline",clearHistory);document.addEventListener("visibilitychange",onVisibility);
 const member=choose("Cartilla",members,x=>x.name),body=el("div"),feedback=msg();
 host.append(el("h2","Vincular cartilla"),member.l,body,feedback);
 const active=token=>host.isConnected&&inside()&&token===epoch;
 const reload=async()=>{
  const token=++epoch;clearHistory();body.replaceChildren();feedback.textContent="";const mid=member.s.value;if(!mid)return;
  try{
   feedback.textContent="Consultando estado…";let status=await api.status(mid);if(!active(token))return;feedback.textContent="";
   if(status?.id){const badge=el("p",states[status.status]||"Estado no disponible",{className:"status"});body.append(badge)}
   const open=["pending","approved"].includes(status?.status);
   if(open){
    if(status.currently_enabled===false)body.append(el("p","La autorización ya no está vigente. Revoca esta solicitud y presenta una nueva cuando corresponda."));
    else body.append(el("p",status.status==="pending"?"La unidad deberá comprobar la identidad antes de conectar el expediente.":"La cartilla está vinculada al expediente existente."));
    if(status.status==="approved"&&status.history_to_family&&status.currently_enabled===true){
     const details=el("details",undefined,{"data-history":""});details.append(el("summary","Consultar aplicaciones profesionales"));const rows=el("div");details.append(rows);body.append(details);
     let loadGeneration=0;
     details.addEventListener("toggle",async()=>{let gen=++loadGeneration;clearTimeout(historyTimer);rows.replaceChildren();if(!details.open)return;rows.append(el("p","Consultando en línea…"));try{const data=await api.history(status.id);if(!active(token)||!details.open||gen!==loadGeneration)return;rows.replaceChildren();if(!Array.isArray(data)||!data.length)rows.append(el("p","Sin aplicaciones disponibles."));else for(const v of data){const item=el("div",undefined,{className:"record"});item.append(el("strong",v.vaccine+" · "+(v.dose||"")),el("span",v.date+" · Lote "+(v.lot||"No registrado")));rows.append(item)}historyTimer=setTimeout(clearHistory,30000)}catch{if(active(token)&&details.open&&gen===loadGeneration)rows.replaceChildren(el("p","No hay acceso vigente o conexión."))}});
    }
    let revoke=btn("Revocar vinculación",async()=>{if(!active(token)||!confirm("¿Revocar la autorización? El expediente profesional se conserva."))return;revoke.disabled=true;try{await api.revoke(status.id);if(active(token)){body.replaceChildren();onChanged();await reload();feedback.textContent="Autorización revocada."}}catch(e){if(active(token)){feedback.textContent=e.message;revoke.disabled=false}}},true);body.append(revoke);return;
   }
   const unit=choose("Unidad de salud",units,x=>x.name);const notice=el("details"),noticeBody=el("p");notice.append(el("summary","Aviso de privacidad y vinculación"),noticeBody);notice.hidden=true;
   const identity=check("Autorizo la verificación de identidad con la unidad seleccionada y soy titular o representante legal.");
   const history=check("Autorizo recibir en mi cartilla el historial profesional de esta unidad.");
   identity.c.disabled=true;history.c.disabled=true;
   const submit=btn("Enviar solicitud",async()=>{if(!active(token))return;const u=units.find(x=>x.id===unit.s.value);if(!u||!identity.c.checked||!u.notice||!u.noticeText)return;let wanted=history.c.checked;submit.disabled=true;unit.s.disabled=true;identity.c.disabled=true;history.c.disabled=true;try{await api.request(mid,u.id,u.notice,true,wanted);if(active(token)){onChanged();await reload();feedback.textContent="Solicitud enviada."}}catch(e){if(active(token)){feedback.textContent=e.message;unit.s.disabled=false;identity.c.disabled=false;history.c.disabled=false;submit.disabled=!identity.c.checked}}});
   submit.disabled=true;unit.s.onchange=()=>{const u=units.find(x=>x.id===unit.s.value);const valid=!!(u?.notice&&u.noticeText);notice.hidden=!valid;noticeBody.textContent=valid?u.noticeText:"";notice.open=valid;identity.c.checked=false;history.c.checked=false;identity.c.disabled=!valid;history.c.disabled=!valid;submit.disabled=true;};identity.c.onchange=()=>submit.disabled=!identity.c.checked;
   body.append(unit.l,notice,identity.l,history.l,submit);
  }catch(e){if(active(token))feedback.textContent=e.message;}
 };
 member.s.value=initialMember||members[0]?.id||"";member.s.onchange=reload;reload();return ()=>{epoch++;clearHistory();window.removeEventListener("offline",clearHistory);document.removeEventListener("visibilitychange",onVisibility);host.replaceChildren()};
}
function mountProfessional(host,{api,unit,patients,inside=()=>true,onChanged=()=>{}}){
 let epoch=0;host.replaceChildren();const list=el("div"),feedback=msg();host.append(el("h2","Solicitudes de vinculación"),el("p",unit.name),btn("Actualizar",()=>reload(),true),list,feedback);
 const active=t=>host.isConnected&&inside()&&t===epoch;
 const reload=async()=>{const token=++epoch;list.replaceChildren();feedback.textContent="Consultando solicitudes…";try{
 const rows=await api.queue(unit.id);if(!active(token))return;feedback.textContent="";if(!Array.isArray(rows)||!rows.length){list.append(el("p","No hay solicitudes pendientes."));return}
 for(const req of rows){const card=el("details",undefined,{className:"request"}),summary=el("summary",req.full_name+" · "+req.birth_date);card.append(summary,el("p",req.sex+" · "+req.relationship_to_account),el("p",req.professional_history_to_family?"Autoriza recibir historial profesional.":"No autoriza recibir historial profesional."));
 const candidates=patients.filter(p=>p.birth===req.birth_date),select=choose("Expediente existente (verifica el documento)",candidates,p=>p.name+" · "+p.birth+" · "+p.sex);
 const method=choose("Tipo de verificación",[{id:"identity_verified_in_person",name:"Identidad del titular verificada presencialmente"},{id:"guardian_verified_in_person",name:"Representación y documentos del tutor verificados"}],p=>p.name);
 const verified=check("Verifiqué personalmente identidad y, si aplica, representación legal. Los datos corresponden al expediente seleccionado.");
 const approve=btn("Aprobar vinculación",()=>decide(true)),reject=btn("Rechazar",()=>decide(false),true);
 approve.disabled=true;function update(){approve.disabled=!(select.s.value&&method.s.value&&verified.c.checked)}select.s.onchange=method.s.onchange=verified.c.onchange=update;
 let busy=false;async function decide(ok){
 if(!active(token)||busy||ok&&approve.disabled)return;if(!ok&&!confirm("¿Rechazar esta solicitud?"))return;
 busy=true;approve.disabled=reject.disabled=true;select.s.disabled=method.s.disabled=verified.c.disabled=true;
 try{await api.decide(req.id,ok?select.s.value:null,ok?method.s.value:null,ok);if(active(token)){onChanged();await reload();feedback.textContent=ok?"Vinculación aprobada.":"Solicitud rechazada."}}catch(e){if(active(token)){feedback.textContent=e.message;reject.disabled=false;select.s.disabled=method.s.disabled=verified.c.disabled=false;update()}}finally{busy=false}
 }
 card.append(select.l,method.l,verified.l,el("p",candidates.length?"Si ningún expediente corresponde, no apruebes la solicitud.":"No hay coincidencias por fecha. Revisa el registro completo sin crear duplicados.",{className:"muted"}),approve,reject);list.append(card);
 }
 }catch(e){if(active(token))feedback.textContent=e.message}};reload();return ()=>{epoch++;host.replaceChildren()};
}
function mountPasskeys(host,{api,canRegister=false,inside=()=>true}){
 host.replaceChildren();let epoch=0;const feedback=msg();host.append(el("h2","Llaves de acceso · VAT Plus"),el("p","En equipos compatibles puedes usar Face ID, Touch ID, huella, PIN o el gestor de llaves. Tu información biométrica permanece en el dispositivo."));
 if(!api?.available()){host.append(el("p","La autenticación con llaves todavía no está habilitada en este entorno de pruebas.",{className:"status"}),el("p","Conserva tu contraseña y el método de recuperación."));return ()=>host.replaceChildren()}
 const list=el("div");const active=t=>inside()&&host.isConnected&&t===epoch;
 const refresh=async()=>{let t=++epoch;list.replaceChildren();try{const keys=await api.list();if(!active(t))return;if(!keys.length)list.append(el("p","Sin llaves registradas."));for(const key of keys){let row=el("div",undefined,{className:"record"});row.append(el("strong",key.name),btn("Eliminar",async()=>{if(!active(t)||!confirm("¿Eliminar esta llave de acceso?"))return;try{await api.remove(key.id);if(active(t))refresh()}catch(e){if(active(t))feedback.textContent=e.message}},true));list.append(row)}}catch(e){if(active(t))feedback.textContent=e.message}};
 const register=btn("Registrar llave de acceso",async()=>{register.disabled=true;try{await api.register();if(inside()&&host.isConnected){feedback.textContent="Llave registrada.";await refresh()}}catch(e){if(inside()&&host.isConnected)feedback.textContent=e.message}finally{register.disabled=false}});
 if(canRegister)host.append(register);else host.append(el("p","Para registrar nuevas llaves necesitas VAT Plus activo."));host.append(list,feedback);refresh();return ()=>{epoch++;host.replaceChildren()};
}
root.VATBridgeUI={mountFamily,mountProfessional,mountPasskeys};
})(window);
