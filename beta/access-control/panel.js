(function(){
 'use strict';
 function node(tag,value,cls){const x=document.createElement(tag);if(value!=null)x.textContent=value;if(cls)x.className=cls;return x;}
 function field(label,control,cls){const l=node('label',null,cls);l.append(node('span',label),control);return l;}
 function option(value,label){const o=node('option',label);o.value=value;return o;}
 function button(label,cls){const b=node('button',label,cls);b.type='button';return b;}
 function pretty(v){if(!v)return '—';const d=new Date(v);return Number.isNaN(d.valueOf())?'—':d.toLocaleString('es-MX');}
 function nameOf(items,id,fallback){return items.find(x=>x.id===id)?.full_name||items.find(x=>x.id===id)?.name||fallback;}
 function rpcAdapter(client){async function rpc(name,args){const {data,error}=await client.rpc(name,args);if(error)throw new Error('Operación no autorizada o no disponible.');return data;}return {load:()=>rpc('vat_access_panel_lab'),change:p=>rpc('vat_access_change_lab',p)};}
 function mount(root,api){
 let state=null,busy=false,generation=0;const message=node('div',null,'msg');message.setAttribute('role','status');root.replaceChildren(message);
 function show(text){message.textContent=text;}
 function runError(){show('No se pudo completar la operación. Verifica tu sesión y permisos.');}
 async function load(notice=''){const t=++generation;state=null;root.replaceChildren(message);show('Consultando permisos…');try{const s=await api.load();if(t!==generation)return; if(!s||!['users','units','grants','audit'].every(k=>Array.isArray(s[k])))throw Error('Invalid');state=s;render();show(notice);}catch{if(t===generation)runError();}}
 async function change(p){if(busy||!state)return;busy=true;for(const b of root.querySelectorAll('button'))b.disabled=true;try{await api.change(p);await load(p.p_enabled?'Permiso otorgado.':'Permiso revocado.');}catch{await load();runError();}finally{busy=false;}}
 function render(){
 const s=state;root.replaceChildren(message);const card=node('section',null,'card');card.append(node('h2','Otorgar acceso de consulta'));
 const form=node('form');form.className='fields';const who=node('select');who.required=true;who.append(option('','Seleccionar profesional'));for(const u of s.users.filter(x=>x.active))who.append(option(u.id,u.full_name+' · '+u.role));
 const scope=node('select');scope.append(option('unit','Una unidad'),option('global','Todas las unidades activas'));
 const unit=node('select');unit.required=true;unit.append(option('','Seleccionar unidad'));for(const u of s.units.filter(x=>x.active))unit.append(option(u.id,u.name));
 const unitField=field('Unidad autorizada',unit);const duration=node('select');for(const d of [1,7,30,90])duration.append(option(String(d),d+' días'));duration.value='7';
 const reason=node('textarea');reason.required=true;reason.maxLength=400;reason.placeholder='Motivo de la autorización (sin datos de pacientes)';
 const confirm=node('input');confirm.type='checkbox';confirm.required=true;const confirmField=node('label',null,'full check');confirmField.append(confirm,node('span','Confirmo que el acceso está justificado y es exclusivamente de consulta.'));
 const submit=node('button','Otorgar permiso','primary');submit.type='submit';const footer=node('div',null,'full actions');footer.append(submit);
 scope.onchange=()=>{unitField.hidden=scope.value==='global';unitField.style.display=unitField.hidden?'none':'grid';unit.required=!unitField.hidden;confirm.checked=false;};
 form.append(field('Profesional',who),field('Alcance',scope),unitField,field('Vigencia',duration),field('Motivo',reason,'full'),confirmField,footer);
 form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity()||!reason.value.trim()||!confirm.checked)return;void change({p_user:who.value,p_scope:scope.value,p_unit:scope.value==='unit'?unit.value:null,p_enabled:true,p_expires:new Date(Date.now()+Number(duration.value)*86400000-1000).toISOString(),p_reason:reason.value.trim()});};
 card.append(form);root.append(card);
 const current=node('section',null,'card');current.append(node('h2','Permisos otorgados'));
 if(!s.grants.length)current.append(node('p','No hay permisos adicionales.'));
 for(const g of s.grants){const row=node('div',null,'record'),info=node('div');info.append(node('strong',nameOf(s.users,g.user_id,'Profesional no listado')),node('small',g.scope==='global'?'Todas las unidades activas':nameOf(s.units,g.unit_id,'Unidad no listada')),node('small','Vence: '+pretty(g.expires_at)),node('small',g.reason),node('span',g.effective?'Vigente':'Sin vigencia',g.effective?'status':'status off'));row.append(info);
 if(g.enabled){const revoke=button('Revocar','danger');revoke.onclick=()=>{const dialog=node('dialog'),f=node('form');f.method='dialog';const input=node('textarea');input.required=true;input.maxLength=400;const cancel=button('Cancelar','secondary');cancel.onclick=()=>dialog.close();const ok=node('button','Confirmar revocación','danger');ok.type='submit';const a=node('div',null,'actions');a.append(cancel,ok);f.append(node('h2','Revocar acceso'),field('Motivo de revocación',input),a);dialog.append(f);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});f.onsubmit=e=>{e.preventDefault();if(!f.reportValidity()||!input.value.trim())return;const p={p_user:g.user_id,p_scope:g.scope,p_unit:g.unit_id,p_enabled:false,p_expires:null,p_reason:input.value.trim()};dialog.close();void change(p);};dialog.showModal();};row.append(revoke);}current.append(row);}
 root.append(current);
 const audit=node('section',null,'card');audit.append(node('h2','Bitácora de autorizaciones'));if(!s.audit.length)audit.append(node('p','No hay movimientos.'));
 for(const a of s.audit){const row=node('div',null,'record audit');const info=node('div');info.append(node('strong',(a.enabled?'Otorgado':'Revocado')+' · '+nameOf(s.users,a.subject,'Profesional')),node('small',a.scope==='global'?'Global':nameOf(s.units,a.unit_id,'Unidad')),node('small',a.reason),node('small',pretty(a.at)));row.append(info);audit.append(row);}root.append(audit);
 }
 return {load,clear(){generation++;state=null;busy=false;root.replaceChildren(message);show('Sesión cerrada.');}};
 }
 window.VATAccessPanel=Object.freeze({mount,rpcAdapter});
})();
