"""Port bounded technical safety fixes to the pinned native modules."""
from pathlib import Path

MODULES=('module-38-vat-v19304g-open-vials.js','module-39-vat-v19304k-hepb-clinical.js','module-72-vat-v1931651-clinical-safety-gate.js')
def once(s,a,b):
    if s.count(a)!=1: raise ValueError('Clinical anchor mismatch: '+a[:100])
    return s.replace(a,b,1)
def patch(out):
    folder=Path(out)/'js/modules'
    p=folder/MODULES[0];s=p.read_text()
    a=s.index('function effectiveEnd(');b=s.index('function overlay(',a)
    s=s[:a]+"""function validDay(s){return /^\\d{4}-\\d{2}-\\d{2}$/.test(String(s||''))&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s}
function effectiveEnd(v,x){
 if(!x||x.active===false||!validDay(x.expiry)||!v.openedAt)return null;
 const opened=Date.parse(v.openedAt);if(!Number.isFinite(opened))return null;
 const limits=[];
 if(v.policyHours!=null){const h=Number(v.policyHours);if(!Number.isFinite(h)||h<=0)return null;limits.push(opened+h*3600000)}
 if(v.manualUseBy){const m=Date.parse(v.manualUseBy);if(!Number.isFinite(m)||m<=opened)return null;limits.push(m)}
 if(!limits.length)return null;
 const day=new Date(x.expiry+'T00:00:00');day.setDate(day.getDate()+1);
 return new Date(Math.min(...limits,day.getTime()));
}
function usable(v,x,now){const end=effectiveEnd(v,x),opened=Date.parse(v.openedAt);return v.status==='open'&&Number.isFinite(Number(v.remaining))&&Number(v.remaining)>0&&!!end&&Number.isFinite(opened)&&opened<=now.getTime()&&now<end;}
function state(v){const x=inv(v.inventoryId),end=effectiveEnd(v,x),now=new Date();if(v.status==='discarded')return {text:'Desechado',cls:'danger',end};if(v.status==='empty'||Number(v.remaining||0)<=0)return {text:'Agotado',cls:'',end};if(end&&now>=end)return {text:'Vencido; desecho pendiente',cls:'danger',end,needsDisposal:Number(v.remaining)>0};if(!usable(v,x,now))return {text:'No disponible; revisar apertura, lote y vigencia',cls:'danger',end};const mins=Math.max(0,Math.round((end-now)/60000));if(mins<=10)return {text:'Vence en '+mins+' min',cls:'danger',end,warning:true};if(mins<=30)return {text:'Vence en '+mins+' min',cls:'warning',end,warning:true};return {text:'Disponible',cls:'',end};}
"""+s[b:]
    a=s.index('function availableVials(');b=s.index('function open(',a)
    s=s[:a]+"""function availableVials(x,date){ensure();if(!x||date!==localDate())return [];const now=new Date();return data.openVials.filter(v=>String(v.inventoryId)===String(x.id)&&usable(v,x,now));}
"""+s[b:]
    s=once(s,"const initial=Number(f.initial.value);const committed=availableVials(x,localDate()).reduce((n,v)=>n+Number(v.remaining||0),0);if(initial<1)", """const initial=Number(f.initial.value),opened=Date.parse(f.openedAt.value),manual=f.manual.value?Date.parse(f.manual.value):null;
if(x.active===false||!validDay(x.expiry)||x.expiry<localDate()||!Number.isFinite(Number(x.qty))){msg.textContent='Lote inactivo, vencido o con existencia inválida.';return}
if(!Number.isFinite(opened)||opened>Date.now()||(p.hours==null&&(!Number.isFinite(manual)||manual<=opened))){msg.textContent='Revisa la fecha de apertura y el límite de utilización.';return}
const trial={openedAt:f.openedAt.value,policyHours:p.hours,manualUseBy:f.manual.value||'',status:'open',remaining:initial};
if(!usable(trial,x,new Date())){msg.textContent='El frasco no tiene vigencia utilizable.';return}
const committed=data.openVials.filter(v=>String(v.inventoryId)===String(x.id)&&v.status==='open').reduce((n,v)=>n+Number(v.remaining),0);
if(!Number.isFinite(committed)||!Number.isInteger(initial)||initial>Number(x.dosesPerVial||1)||initial<1)""")
    s=once(s,"const st=state(v);if(v.status!=='open'||Number(v.remaining||0)<=0||st.text.indexOf('Vencido')===0||st.text==='Desechado'||st.text==='Agotado')","if(!usable(v,inv(v.inventoryId),new Date()))")
    s=once(s,'policy,state,availableVials,consumeVial','policy,state,usable,availableVials,consumeVial')
    p.write_text(s)
    p=folder/MODULES[1];s=p.read_text();a=s.index('function patch(){');b=s.index("if(typeof window.vatV192AssistRow",a)
    s=s[:a]+"function patch(){// El núcleo clínico es el único responsable del guardado y consumo.\n"+s[b:];p.write_text(s)
    p=folder/MODULES[2];s=p.read_text()
    s=once(s,"const VERSION='2.3.3.14';","const VERSION='2.3.4.39';")
    a=s.index('function activeVials(');b=s.index('function vialRequired(',a)
    s=s[:a]+"""function validDay(s){return /^\\d{4}-\\d{2}-\\d{2}$/.test(String(s||''))&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s}
function activeVials(lot,date){
 if(date!==today())return [];
 try{return (window.VATOpenVials?.availableVials?.(lot,date)||[]).filter(v=>Number.isFinite(Number(v.remaining))&&Number(v.remaining)>0)}catch(_e){return []}
}
"""+s[b:]
    s=once(s,"if(!row.date)errors.push({code:'DATE_REQUIRED',message:'Falta la fecha de aplicación.'});","if(!validDay(row.date))errors.push({code:'DATE_REQUIRED',message:'Fecha de aplicación inválida.'});\n if(validDay(row.date)&&row.date<today())errors.push({code:'PAST_APPLICATION',message:'Para fechas anteriores registra un antecedente; la aplicación actual requiere fecha de hoy.'});")
    s=once(s,"if(Number(lot.qty||0)<units)","if(lot.active===false)errors.push({code:'LOT_INACTIVE',message:'El lote está inactivo.'});if(!Number.isFinite(Number(lot.qty))||Number(lot.qty)<units)")
    s=once(s,"if(lot.expiry&&lot.expiry<row.date)","if(!validDay(lot.expiry)||lot.expiry<today()||lot.expiry<row.date)")
    s=once(s,".vat-safety-vial')?.value", ".vat-safety-vial, .vat-open-vial-select')?.value")
    s=once(s,"function saveAtomic(){","let saving=false;\nfunction saveAtomic(){if(saving)return false;saving=true;try{return commitRows()}finally{saving=false}}\nfunction commitRows(){")
    s=once(s,"if(!row.vaccine||!row.date)","if(!row.vaccine||!validDay(row.date)||!['current','history'].includes(row.mode))")
    s=once(s,"const recheck=plans.flatMap(x=>gate({patient:p,row:x.row,lot:x.lot,batch:rows}).errors);", """const recheck=plans.flatMap(x=>{x.lot=x.row.mode==='current'?invById(x.row.lotId):null;x.result=gate({patient:p,row:x.row,lot:x.lot,batch:rows});return x.result.errors});
 const totals=new Map(),vialTotals=new Map();
 for(const plan of current){if(!plan.lot)continue;const u=plan.result.units||1;totals.set(plan.lot,(totals.get(plan.lot)||0)+u);if(plan.result.vial)vialTotals.set(plan.result.vial,(vialTotals.get(plan.result.vial)||0)+u)}
 for(const [lot,n] of totals)if(Number(lot.qty)<n)recheck.push({message:'Existencia insuficiente para el conjunto de aplicaciones.'});
 for(const [v,n] of vialTotals)if(Number(v.remaining)<n)recheck.push({message:'Volumen insuficiente para el conjunto de aplicaciones.'});""")
    s=once(s,"const stamp=Date.now(),activeUser=", "const snapshot={vaccinations:window.data.vaccinations.slice(),audit:(window.data.openVialAudit||[]).slice(),lots:[...totals.keys()].map(x=>[x,{...x}]),vials:[...vialTotals.keys()].map(x=>[x,{...x}])};\n const stamp=Date.now(),activeUser=")
    s=once(s,"antigenMcg:hb?.mcg||null,vaccinator,", "antigenMcg:hb?.mcg||null,productCode:lot?.productCode||'',presentation:lot?.presentation||'',doseClinicalLabel:hb?.label||'',vaccinator,")
    s=once(s,"   if(typeof window.save==='function')window.save();","""   let saveError=null;try{if(typeof window.save!=='function')throw Error('Guardado local no disponible');if(window.save()===false)throw Error('Guardado local rechazado')}catch(e){saveError=e}
   // La escritura principal es síncrona; verificar readback incluso si un wrapper falla después.
   let stored,readable=false;try{stored=JSON.parse(localStorage.getItem('vat_v1_data')||'null');readable=true}catch(e){saveError=e}
   const persisted=stored&&created.every(r=>stored.vaccinations?.some(v=>String(v.id)===String(r.id)&&String(v.patientId)===String(r.patientId)))&&[...totals.keys()].every(l=>stored.inventory?.some(x=>String(x.id)===String(l.id)&&Number(x.qty)===Number(l.qty)))&&[...vialTotals.keys()].every(v=>stored.openVials?.some(x=>String(x.id)===String(v.id)&&Number(x.remaining)===Number(v.remaining)&&x.status===v.status))&&created.filter(r=>r.clinicalSafety.vialId).every(r=>stored.openVialAudit?.some(a=>String(a.vaccinationId)===String(r.id)&&String(a.vialId)===String(r.clinicalSafety.vialId)));
   if(!persisted){
     // Partial/readback-unknown persistence is not a safe retry.
     if(!readable||created.some(r=>stored?.vaccinations?.some(v=>String(v.id)===String(r.id)))){msg.textContent='No se pudo verificar el guardado. Revisa el expediente e inventario antes de repetir.';return false}
     throw saveError||Error('No se confirmó la escritura local');
   }
   if(saveError)console.warn('[VAT] Registro local confirmado; revisar sincronización',saveError);
   // UI failures after a confirmed write must never trigger a rollback.
   snapshot.committed=true;""")
    s=once(s,"}catch(err){console.error('[Clinical Safety Gate] commit cancelado',err);showErrors(msg,[{message:`No se guardó la aplicación: ${err.message||err}`}]);}", """}catch(err){console.error('[Clinical Safety Gate]',err);if(snapshot.committed){msg.textContent='Registro local guardado; revisa el expediente.';return true}for(const [x,prior] of [...snapshot.lots,...snapshot.vials]){for(const k of Object.keys(x))if(!(k in prior))delete x[k];Object.assign(x,prior)}window.data.vaccinations.splice(0,window.data.vaccinations.length,...snapshot.vaccinations);window.data.openVialAudit=snapshot.audit;showErrors(msg,[{message:`No se guardó la aplicación: ${err.message||err}`}]);return false}""")
    # Explicit scope for national preflight; native behavior is unchanged by default.
    s=once(s,'function childTiming(patient,row){','function childTiming(patient,row,records=window.data?.vaccinations||[]){')
    s=once(s,'apps=(window.data?.vaccinations||[]).filter','apps=records.filter')
    s=once(s,'function existingSameDay(patientId,vaccine,date){return (window.data?.vaccinations||[]).filter','function existingSameDay(patientId,vaccine,date,records=window.data?.vaccinations||[]){return records.filter')
    s=once(s,'for(const t of childTiming(patient,row))','for(const t of childTiming(patient,row,ctx.records))')
    s=once(s,'existingSameDay(patient.id,row.vaccine,row.date)','existingSameDay(patient.id,row.vaccine,row.date,ctx.records)')
    s=once(s,'const vials=activeVials(lot,row.date).filter','const vials=(ctx.vials===undefined?activeVials(lot,row.date):ctx.vials.filter(v=>window.VATOpenVials?.usable?.(v,lot,new Date()))).filter')
    s=once(s,"const chosen=row.row?.querySelector?.('.vat-safety-vial, .vat-open-vial-select')?.value||'';","const chosen=ctx.selectedVialId||row.row?.querySelector?.('.vat-safety-vial, .vat-open-vial-select')?.value||'';")
    p.write_text(s)
