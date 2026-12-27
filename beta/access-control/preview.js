'use strict';
// Local synthetic preview only. No authentication claim, network, or persistent data.
const now=()=>new Date().toISOString();
const sample={users:[{id:'demo-a',full_name:'Enfermería DEMO A',role:'enfermeria',active:true},{id:'demo-b',full_name:'Administración DEMO B',role:'administrador',active:true}],units:[{id:'u-a',name:'Unidad ficticia A',active:true},{id:'u-b',name:'Unidad ficticia B',active:true}],grants:[],audit:[]};
const api={async load(){return structuredClone(sample);},async change(p){const g={user_id:p.p_user,scope:p.p_scope,unit_id:p.p_unit,enabled:p.p_enabled,effective:p.p_enabled,expires_at:p.p_expires,reason:p.p_reason,changed_at:now()};sample.grants=sample.grants.filter(x=>!(x.user_id===g.user_id&&x.scope===g.scope&&x.unit_id===g.unit_id));sample.grants.unshift(g);sample.audit.unshift({subject:g.user_id,scope:g.scope,unit_id:g.unit_id,enabled:g.enabled,reason:g.reason,at:now()});}};
const panel=VATAccessPanel.mount(document.getElementById('panel'),api);document.getElementById('refresh').onclick=()=>panel.load();panel.load();
