/* Account-based family center; deprecated bearer portal remains retired. */
(function(root){
'use strict';
const FAMILY_URL='https://vacunasatiempofamilias.netlify.app/';
const SESSION_KEY='vat_family_portal_session_v19284';
const note='El Portal Familiar anterior fue retirado. En VAT Familias inicia sesión o crea una cuenta, agrega al integrante y solicita la vinculación de su cartilla existente. Los antecedentes se conservan.';
function legacyRoute(location){
 const h=String(location.hash||'').replace(/^#/,'');const q=new URLSearchParams(location.search||'');
 return h.startsWith('familia=')||q.has('familia')||(q.has('folio')&&q.has('token'));
}
function scope(){
 const c=root.VATUnitContext,u=root.VATIdentity?.current?.(),unit=String(c?.currentUnit?.()||'');
 return c?.ready?.()&&u?.id&&unit&&String(c.identityUnit?.(u)||'')===unit?unit:'';
}
function checksum(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return(h>>>0).toString(36).toUpperCase()}
function localQR(id){const unit=scope();if(!unit||id==null)return '';const p=root.VAT?.getPatientById?.(id);if(!p||p._globalReference||p._globalHistoryReference)return '';const base=['VAT3',encodeURIComponent(unit),encodeURIComponent(String(p.id))].join('|');return base+'|'+checksum(base)}
const INVITATION='Vacunas a Tiempo Familias: abre '+FAMILY_URL+' , inicia sesión o crea una cuenta, agrega al integrante y solicita vincular su cartilla con la unidad de salud. No compartas contraseñas ni datos personales por este medio.';
let panel=null,selected=null,timer=0;
function key(){const unit=scope(),u=root.VATIdentity?.current?.();return unit&&u?.id?unit+'|'+u.id:''}
function patient(id){const p=root.VAT?.getPatientById?.(id),unit=scope();if(!unit||!p||p._globalReference||p._globalHistoryReference)return null;const owner=String(p.registeredUnitId||p.unitId||p.unit_id||'');return owner&&owner!==unit?null:p}
function localKey(p){return String(p?._syncId??p?.id??'')}
function phoneFor(p){if(p?.whatsappConsent!==true)return '';const n=String(p.phone||'').replace(/\D/g,'');return n.length===10?'52'+n:/^52\d{10}$/.test(n)?n:''}
function whatsAppUrl(message,phone=''){return 'https://wa.me/'+phone+'?text='+encodeURIComponent(message)}
function external(url){root.open?.(url,'_blank','noopener,noreferrer')}
function open(){external(FAMILY_URL)}
function copy(text){if(root.navigator?.clipboard?.writeText)return root.navigator.clipboard.writeText(text).then(()=>true).catch(()=>{root.prompt?.('Copia este texto:',text);return false});root.prompt?.('Copia este texto:',text);return Promise.resolve(false)}
function close(){if(timer){root.clearInterval(timer);timer=0}if(panel){panel.remove();panel=null}selected=null}
function valid(k,id){return !!panel&&key()===k&&String(selected)===String(id)&&!!patient(id)}
async function rpc(name,args,k,id){if(!valid(k,id)||root.navigator?.onLine===false)throw Error('Requiere sesión activa y conexión.');const c=await root.VATCloud?.getClient?.();if(!c)throw Error('Conexión no disponible.');const {data,error}=await c.rpc(name,args);if(!valid(k,id))throw Error('Sesión o expediente cambió.');if(error)throw Error('No se pudo completar la operación. Verifica permisos o sincronización.');return data}
function downloadQR(canvas){if(!canvas?.width)return;const a=root.document.createElement('a');a.href=canvas.toDataURL('image/png');a.download='VAT_Familias_Invitacion.png';a.click()}
function openStaff(id){
 const p=patient(id),k=key();if(!p||!k){root.alert?.('Abre primero un expediente de tu unidad con sesión activa.');return}
 close();selected=id;const d=root.document,dialog=d.createElement('dialog');panel=dialog;
 dialog.style.cssText='width:min(94vw,660px);max-height:88vh;overflow:auto;padding:20px;border:1px solid #cbd5e1;border-radius:16px;background:white;color:#17354c';
 const el=(tag,s)=>{const n=d.createElement(tag);if(s!=null)n.textContent=s;return n};
 const status=el('p');status.setAttribute('role','status');const section=el('section'),controls=el('div');
 controls.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin:12px 0';
 const button=(label,action,parent=controls)=>{const b=el('button',label);b.type='button';b.className='btn secondary';b.onclick=()=>{if(valid(k,id))action();else close()};parent.append(b);return b};
 button('Cerrar',close);
 dialog.append(el('h2','Gestión familiar · VAT Familias'),el('p',[p.name,p.pat,p.mat].filter(Boolean).join(' ')||'Expediente de la unidad'),el('p','Invita a la familia a vincular su cartilla. El QR y el enlace abren la aplicación, no contienen datos del paciente ni conceden acceso automático.'),controls);
 button('Abrir VAT Familias',open);
 button('Copiar invitación',async()=>{const ok=await copy(INVITATION);if(valid(k,id))status.textContent=ok?'Invitación copiada.':'Copia la invitación desde el cuadro.'});
 button('Compartir por WhatsApp',()=>external(whatsAppUrl(INVITATION)));
 const phone=phoneFor(p);
 if(phone)button('Invitar al teléfono autorizado',()=>external(whatsAppUrl(INVITATION,phone)));
 const qrBox=el('details');qrBox.append(el('summary','QR de invitación a VAT Familias'));
 const canvas=el('canvas');canvas.width=256;canvas.height=256;canvas.style.cssText='display:block;max-width:100%;margin:12px auto';qrBox.append(canvas,el('p','Escanea, inicia sesión y solicita vincular la cartilla.'));
 button('Descargar QR',()=>{if(root.VATQR)downloadQR(canvas)},qrBox);dialog.append(qrBox);
 if(root.VATQR)try{root.VATQR.draw(FAMILY_URL,canvas,256)}catch(_){qrBox.append(el('p','QR no disponible. Usa el enlace de invitación.'))}
 else qrBox.append(el('p','QR no disponible. Usa el enlace de invitación.'));
 const reminders=el('details');reminders.append(el('summary','Comunicación y citas'));
 const today=new Date(),ymd=new Date(today-today.getTimezoneOffset()*60000).toISOString().slice(0,10);
 const next=(root.VAT?.getAppointments?.()||[]).filter(x=>String(x.patientId)===String(p.id)&&typeof x.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&x.date>=ymd&&(x.status||'Programada')==='Programada').sort((a,b)=>a.date.localeCompare(b.date))[0];
 reminders.append(el('p',next?'Próxima cita: '+next.date:'Sin cita programada en este dispositivo.'));
 if(phone){button('Preparar recordatorio de seguimiento',()=>external(whatsAppUrl(next?'Vacunas a Tiempo: le recordamos que tiene una cita programada para el '+next.date+'. Puede consultar los datos en VAT Familias.':'Vacunas a Tiempo: le invitamos a comunicarse con su unidad para el seguimiento de vacunación.',phone)),reminders)}
 else reminders.append(el('p','Registra y verifica la autorización de WhatsApp y el teléfono antes de enviar mensajes directos.'));
 button('Agendar cita',()=>{const pid=p.id;close();root.scheduleForPatient?.(pid)},reminders);
 dialog.append(reminders);
 if(p.familyDataChangeRequest?.status==='pending'){const correction=el('details');correction.append(el('summary','Solicitud de corrección pendiente'),el('p','Hay una solicitud familiar en el expediente. Verifica la identidad y los documentos antes de modificar datos.'));button('Revisar expediente',()=>{const pid=p.id;close();root.patientRecord?.(pid)},correction);dialog.append(correction)}
 dialog.append(el('h3','Vinculaciones con el expediente'),status,section);
 let busy=false;
 const load=async()=>{if(busy||!valid(k,id))return;busy=true;section.replaceChildren();status.textContent='Consultando vinculaciones…';
 try{const data=await rpc('vat_family_center',{p_local_id:localKey(p)},k,id);if(!valid(k,id))return;
 if(!data||!Array.isArray(data.links)||!Array.isArray(data.pending))throw Error('Respuesta no válida.');
 status.textContent=data.links.length?'Vínculos activos: '+data.links.length:'Sin vínculos activos con este expediente.';
 if(!data.matched_identity)status.textContent+=' Para confirmar desde aquí se necesita CURP verificada.';
 for(const item of data.links){const row=el('div');row.style.cssText='border:1px solid #cbd5e1;border-radius:10px;padding:10px;margin:8px 0';row.append(el('strong',item.account_name||'Cuenta familiar'),el('p',(item.relationship||'Parentesco no indicado')+' · Vinculada'+(item.approved_at?' el '+String(item.approved_at).slice(0,10):'')));
 if(data.can_manage){const reason=el('select');for(const [value,label] of [['','Motivo de desvinculación'],['solicitud_titular','Solicitud del titular'],['vinculo_incorrecto','Vínculo incorrecto'],['revision_identidad','Revisión de identidad']]){const opt=el('option',label);opt.value=value;reason.append(opt)}row.append(reason);
 button('Revocar vínculo',async()=>{if(busy||!reason.value)return;if(!root.confirm?.('¿Desvincular esta cuenta del expediente? Se conservan los registros y la familia necesitará solicitar de nuevo la vinculación.'))return;busy=true;let changed=false;try{await rpc('vat_family_center_revoke',{p_local_id:localKey(p),p_link_id:item.link_id,p_reason:reason.value},k,id);changed=true;if(valid(k,id))status.textContent='Vínculo revocado.'}catch(e){if(valid(k,id))status.textContent=e.message}finally{busy=false;if(changed&&valid(k,id))await load()}},row)}
 section.append(row)}
 if(data.can_manage){section.append(el('h4','Solicitudes coincidentes'));if(!data.pending.length)section.append(el('p','No hay solicitudes coincidentes pendientes.'));for(const item of data.pending){const row=el('div');row.style.cssText='border:1px solid #cbd5e1;border-radius:10px;padding:10px;margin:8px 0';row.append(el('strong',item.account_name||'Cuenta familiar'),el('p',(item.relationship||'Parentesco no indicado')+' · Solicitud recibida '+String(item.requested_at||'').slice(0,10)));const lab=el('label'),check=el('input');check.type='checkbox';lab.append(check,d.createTextNode(' Verifiqué identidad y representación del titular o tutor.'));row.append(lab);
 const approve=button('Confirmar vínculo',async()=>{if(busy||!check.checked||!root.confirm?.('¿Confirmar esta solicitud de vinculación al expediente actual?'))return;busy=true;let changed=false;try{await rpc('vat_family_center_approve',{p_local_id:localKey(p),p_member_id:item.member_id},k,id);changed=true;if(valid(k,id))status.textContent='Vínculo confirmado.'}catch(e){if(valid(k,id))status.textContent=e.message}finally{busy=false;if(changed&&valid(k,id))await load()}},row);approve.disabled=true;check.onchange=()=>approve.disabled=!check.checked;section.append(row)}}
 else section.append(el('p','La confirmación y revocación corresponden al administrador de la unidad.'));
 }catch(e){if(valid(k,id))status.textContent=e.message}finally{busy=false}};
 button('Actualizar vínculos',load,dialog);
 dialog.addEventListener('close',close);d.body.append(dialog);dialog.showModal();timer=root.setInterval(()=>{if(!valid(k,id))close()},1000);load();
}
function init(){
 try{root.sessionStorage?.removeItem(SESSION_KEY)}catch(_){}
 if(legacyRoute(root.location)){try{root.history.replaceState(null,'',root.location.pathname)}catch(_){}root.location.replace(FAMILY_URL);return}
 const node=root.document.getElementById('vatAccessLinks');
 if(node&&!node.querySelector('[data-vat-familias-retired]')){const a=root.document.createElement('a');a.dataset.vatFamiliasRetired='1';a.href=FAMILY_URL;a.rel='noopener noreferrer';a.target='_blank';a.textContent='Abrir VAT Familias';node.append(a)}
}
if(typeof module==='object'&&module.exports){module.exports={legacyRoute,checksum,FAMILY_URL,INVITATION,phoneFor,whatsAppUrl,localKey};return}
root.VATFamilyPortal={version:'family-center',show:openStaff,openLanding:open,openStaff,generate:openStaff,regenerate:openStaff,invite:openStaff,shareWhatsApp:openStaff,copyLink:openStaff,shareAccess:openStaff,downloadQr:openStaff,retryPublish:openStaff,revoke:openStaff,close,logout:close,refresh:openStaff,getUnifiedQrPayload:localQR};
root.addEventListener?.('pagehide',close);root.addEventListener?.('offline',close);
if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(typeof window==='undefined'?globalThis:window);
