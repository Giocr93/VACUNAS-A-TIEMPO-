(function(){
"use strict";
const norm=x=>String(x??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const date=x=>new Date(x+"T12:00:00Z"), iso=d=>d.toISOString().slice(0,10), add=(x,n)=>iso(new Date(date(x).getTime()+n*86400000)), max=(...a)=>a.filter(Boolean).sort().at(-1)||"";
function month(x,n){const d=date(x),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n);const end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,end));return iso(d)}
const fam=x=>/covid|sars[ -]*cov[ -]*2|spikevax|comirnaty/.test(norm(x))?"covid":/hexavalente/.test(norm(x))?"hex":/rotavirus/.test(norm(x))?"rota":/neumoc/.test(norm(x))?"neumo":/influenza/.test(norm(x))?"flu":"";
const dn=x=>/refuerzo/.test(norm(x))?4:/primera|1(?:ª|ra|a)|\b1(?: dosis|$)/.test(norm(x))?1:/segunda|2(?:ª|da|a)|\b2(?: dosis|$)/.test(norm(x))?2:/tercera|3(?:ª|ra|a)|\b3(?: dosis|$)/.test(norm(x))?3:0;
const valid=(p,on)=> (Array.isArray(p.__portalVaccinations)?p.__portalVaccinations:(window.data?.vaccinations||[]).filter(v=>String(v.patientId)===String(p.id))).filter(v=>v.date&&v.date>=p.birth&&v.date<=on&&(!v.expiry||v.expiry>=v.date)&&v.clinicalSafety?.status!=="REVIEW_REQUIRED"&&!v.deleted&&!v._deleted);
const RISK=["Diabetes mellitus en descontrol","Enfermedad pulmonar crónica","Cardiopatía","Inmunodeficiencia o inmunosupresión","Enfermedad renal crónica","Obesidad mórbida","Embarazo","Personal de salud","Otro grupo reconocido por lineamientos"];
const MOTIVES=["Contingencia sanitaria","Brote confirmado","Estrategia intensiva autorizada","Indicación clínica conforme a lineamientos"];
const risk=p=>RISK.includes(p?.clinicalProfile?.influenzaRisk)?p.clinicalProfile.influenzaRisk:"";
const season=on=>on>="2026-10-12"&&on<="2027-04-02";
function timing(p,item,on,apps){
 const f=fam(item.vaccine),n=dn(item.dose);if(!["hex","rota","neumo"].includes(f)||!n||!p.birth)return item;
 const primary=f==="hex"?n<=3:n<=2;
 if(!primary)return item;
 if(item.kind!=="basic"||!/^hex_[123]$|^rota_[12]$|^neumo_[12]$/.test(item.id||""))return item;
 const prev=n>1?apps.filter(v=>fam(v.vaccine)===f&&dn(v.dose)===n-1).sort((a,b)=>a.date.localeCompare(b.date)).at(-1):null;
 const min=max(add(p.birth,42+28*(n-1)),prev&&add(prev.date,28));
 const reason=n===1?"Edad mínima: seis semanas de vida (42 días).":"Edad mínima: "+(6+4*(n-1))+" semanas; además, al menos 28 días desde la dosis anterior válida.";
 const x={...item,minimumDate:min,minimumReason:reason+" PVU 2026, Anexo 1.",reason:item.reason||reason};
 if(x.status==="complete"||x.status==="out_of_time")return x;
 if(on>=month(p.birth,f==="rota"?8:60))return {...x,status:"out_of_time",label:"Fuera de tiempo",action:"No aplicar este esquema por límite de edad; revisar indicación específica."};
 if(f==="rota"&&on>=month(p.birth,8))return {...x,status:"out_of_time",label:"Fuera de tiempo",action:"No aplicar por límite de edad."};
 if(n>1&&!prev)return {...x,status:"future",label:"Requiere dosis anterior",action:"Registrar primero la dosis previa válida.",minimumReason:x.minimumReason+" Fecha provisional: depende del antecedente."};
 if(on<min)return {...x,status:"upcoming",label:"Aún no cumple mínimo",action:"Programar desde "+min};
 if(x.targetDate&&on<x.targetDate)return {...x,status:"special",label:"Valorar esquema acelerado",reason:x.minimumReason,action:"Solo anticipar con indicación justificada.",accelerated:true};
 return {...x,status:"due",label:"Aplicar hoy / pendiente",reason:x.minimumReason};
}
function influenza(p,on,apps){
 if(!season(on)||on<month(p.birth,6))return [];
 const young=on<month(p.birth,60),older=on>=month(p.birth,720),group=risk(p),eligible=young||older||!!group;
 const all=apps.filter(v=>fam(v.vaccine)==="flu").sort((a,b)=>a.date.localeCompare(b.date)),thisSeason=all.filter(v=>v.date>="2026-10-12");
 const pediatric=on<month(p.birth,60);
 const campaignKey=d=>{const y=Number(d.slice(0,4));return Number(d.slice(5,7))>=10?y:y-1};
 const primed=all.some((a,i)=>all.slice(i+1).some(b=>campaignKey(a.date)===campaignKey(b.date)&&b.date>=add(a.date,28)));
 const second=pediatric&&!primed&&thisSeason.length>0,prev=second?thisSeason[0]:null;
 const complete=thisSeason.length>0&&!second;
 const minimum=prev?add(prev.date,28):max(month(p.birth,6),"2026-10-12");
 const status=complete?"complete":!eligible?"special":on<minimum?"upcoming":"due";
 return [{id:"vat_flu_2026",aliases:["influenza","anti influenza"],vaccine:"Influenza",dose:second?"2ª dosis":pediatric&&!primed?"1ª dosis":"Dosis anual",kind:"seasonal",group:"Temporada 2026–2027",status,label:complete?"Registrada en temporada":!eligible?"Ofertar · verificar grupo de riesgo":status==="upcoming"?"Esperar intervalo":"Aplicar hoy / pendiente",minimumDate:minimum,targetDate:minimum,minimumReason:second?"Al menos cuatro semanas desde la primera dosis.":"Desde seis meses de edad durante la campaña vigente.",reason:eligible?"Grupo de vacunación: "+(young?"6–59 meses":older?"60 años y más":group):"Confirmar grupo de riesgo según campaña.",action:complete?"Sin acción":eligible?"Verificar contraindicaciones y antecedentes.":"Seleccionar grupo de riesgo antes de aplicar.",application:complete?thisSeason.at(-1):null}];
}
const COVID_RISK=["Enfermedad pulmonar crónica (incluye EPOC, asma o tuberculosis pulmonar)","Cáncer","Discapacidad","Fibrosis quística","Enfermedad cardiovascular o hipertensión arterial","Obesidad según criterio de campaña","Diabetes tipo 1 o 2","Afección cardíaca","Insuficiencia renal","Trasplante de órgano sólido o células madre sanguíneas","Inmunosupresión","VIH/sida"];
function covid(p,on,apps=valid(p,on),group=""){
 if(!season(on)||!p.birth||on<month(p.birth,6))return [];
 const all=apps.filter(v=>fam(v.vaccine)==="covid").sort((a,b)=>a.date.localeCompare(b.date)),last=all.at(-1);
 const child=on<month(p.birth,60),senior=on>=month(p.birth,720),primary=child&&all.length<2;
 const choices=primary||senior?[]:on<month(p.birth,144)?COVID_RISK:[...COVID_RISK,"Embarazo (cualquier trimestre)","Personal de salud"];
 const missing=choices.length&&!choices.includes(group);
 const complete=!primary&&last?.date>="2026-10-12";
 const minimum=max("2026-10-12",month(p.birth,6),last&&(primary?add(last.date,28):month(last.date,3)));
 const status=complete?"complete":on<minimum?"upcoming":missing?"special":"due";
 const why=primary?(last?"Completar sin reiniciar, mínimo 28 días desde la primera.":"Desde los seis meses de edad."):(last?"Mínimo tres meses calendario desde la última dosis.":"Una dosis durante la campaña.");
 const reason=complete?"Ya recibió una dosis esta temporada.":missing?(child?"Esquema completo. Sin refuerzo anual en menores sanos. Valorar solo con comorbilidad.":"Confirmar grupo de riesgo antes de aplicar."):(primary?"Esquema primario de 6 a 59 meses.":senior?"60 años o más.":group);
 return [{id:"vat_covid_2026",aliases:["covid","covid 19","sars cov 2"],vaccine:"COVID-19",dose:primary?(last?"Segunda":"Primera"):last?"Refuerzo":"Única",kind:"seasonal",group:"Temporada 2026–2027",status,choices,label:complete?"Registrada en temporada":status==="upcoming"?"Esperar intervalo":missing?"Valorar riesgo":"Aplicar hoy / pendiente",minimumDate:minimum,targetDate:minimum,minimumReason:why+" Cuadro 5, campaña 2026–2027.",reason,action:complete?"Sin acción":reason+" "+why,application:complete?last:null}];
}
// PVU 2026 pp. 37, 44; PRONAM Vacunación a lo largo de la vida, tabla Hepatitis B.
const hbFamily=x=>/hepatitis[ -]*b|\bhep[ -]*b\b|\bhepb\b|\bhb\b/.test(norm(x))&&!/hexavalente|pentavalente/.test(norm(x));
const zero=x=>/dosis[ -]*(cero|0)\b|^0$/.test(norm(x));
function hepatitis(p,on,apps,old){
 const mono=apps.filter(v=>hbFamily(v.vaccine)&&!zero(v.dose)).sort((a,b)=>a.date.localeCompare(b.date));
 const zeroRecord=apps.some(v=>hbFamily(v.vaccine)&&zero(v.dose));
 const birth=mono.find(v=>v.date<=add(p.birth,7));
 const child=on<month(p.birth,120), first=old.find(i=>i.id==="hb_1");
 if(child){
  if(!first)return [];
  const x={...first,application:null,ageAtApplication:null};
  if(zeroRecord||mono.some(v=>v.date>add(p.birth,7)&&v.date<=add(p.birth,56)))return [{...x,status:"special",label:"Revisar antecedente neonatal",reason:"Existe una dosis cero o una aplicación neonatal fuera de la ventana habitual. Requiere revisión del antecedente.",action:"Verificar peso al nacer, edad gestacional, exposición materna y protocolo neonatal; no programar una dosis adicional automática."}];
  if(birth)return [{...x,status:"complete",label:"Dosis neonatal registrada",application:birth,reason:"Dosis documentada en la ventana neonatal.",action:"Continuar hexavalente según esquema."}];
  if(on<=add(p.birth,7))return [{...x,status:"special",label:"Verificar criterio neonatal",reason:"Dosis al nacimiento: ventana habitual de primeras 24 horas, extemporánea hasta siete días.",action:"Confirmar estabilidad clínica, peso, edad gestacional y antecedente materno antes de aplicar."}];
  if(on<=add(p.birth,56))return [{...x,status:"special",label:"Fuera de ventana habitual · valorar excepción",reason:"No se documentó dosis neonatal. PVU contempla vacunación a las 6–8 semanas para <29 semanas de gestación o <1,500 g.",action:"No aplicar automáticamente; confirmar criterios neonatales. Continuar hexavalente según edad."}];
  return [{...x,status:"out_of_time",label:"Ventana neonatal cerrada",reason:"Sin dosis neonatal documentada; la hexavalente aporta hepatitis B.",action:"Continuar esquema de hexavalente. Revisar antecedentes especiales si corresponde."}];
 }
 const x={id:"vat_hb_review",aliases:["hepatitis b","hep b","hepb"],vaccine:"Hepatitis B",dose:"Revisión de esquema",kind:"special",group:"Hepatitis B",application:null};
 // Only unambiguous numbered primary hexavalent doses, with valid spacing, are
 // used to establish an infant series. No inference from year of birth or dose duplicates.
 const hex=apps.filter(v=>fam(v.vaccine)==="hex"&&v.date<month(p.birth,60)).sort((a,b)=>a.date.localeCompare(b.date));
 const h1=hex.find(v=>dn(v.dose)===1&&v.date>=add(p.birth,42));
 const h2=h1&&hex.find(v=>dn(v.dose)===2&&v.date>=add(h1.date,28));
 const h3=h2&&hex.find(v=>dn(v.dose)===3&&v.date>=add(h2.date,28));
 if(h3)return [{...x,dose:"Esquema primario documentado",status:"complete",label:"Componente HB cubierto por hexavalente",reason:"Tres dosis primarias documentadas de hexavalente antes de los cinco años.",action:"No sugerir hepatitis B monovalente de rutina; valorar indicaciones especiales."}];
 const adult=mono.filter(v=>v.date>=month(p.birth,132));
 const dose20=adult.filter(v=>Number(v.antigenMcg)===20),dose10=adult.filter(v=>Number(v.antigenMcg)===10);
 const two=dose20.some((a,i)=>dose20.slice(i+1).some(b=>b.date>=add(a.date,28)));
 const three=dose10.some((a,i)=>dose10.slice(i+1).some((b,j,rest)=>b.date>=add(a.date,28)&&rest.slice(j+1).some(c=>c.date>=add(b.date,28)&&c.date>=month(a.date,6))));
 if(two||three)return [{...x,dose:"Esquema documentado",status:"complete",label:"Esquema monovalente documentado",reason:two?"Dos dosis documentadas de 20 µg a partir de los 11 años, separadas al menos cuatro semanas.":"Tres dosis documentadas de 10 µg conforme al esquema 0, 1 y 6 meses.",action:"No sugerir dosis de rutina; valorar indicaciones especiales."}];
 if(on<month(p.birth,132))return [{...x,status:"future",label:"Revisión a partir de 11 años",minimumDate:month(p.birth,132),reason:"No asumir esquema por año de nacimiento.",action:"Revisar cartilla y antecedentes."}];
 return [{...x,status:"special",label:"Confirmar esquema y antecedentes",reason:"No se pudo confirmar automáticamente un esquema válido de hepatitis B o hexavalente. No equivale a ausencia de vacunación.",action:"Revisar cartilla y riesgo. Si corresponde iniciar/completar, PVU 2026 contempla 2 dosis de 20 µg (intervalo mínimo 4 semanas) o 3 de 10 µg (0, 1 y 6 meses); confirmar producto y dosis antes de capturar."}];
}
// Reconcile documented childhood components with later life rules; no synthetic applications.
function reconcileHistory(items,p,on,apps){
 const records=window.VATBetaHistory?.records?.(p,on)||apps;
 const audit=window.VATBetaHistoricalClinical?.evaluate(p,records,on);
 const lifetime=window.VATBetaLifetimeClinical?.evidence(p,records,on);
 if(!audit?.supported&&!lifetime)return items;
 const completed=(i,label,reason)=>({...i,status:"complete",label,reason,action:"Antecedente documentado; valorar indicaciones especiales.",application:null});
 const review=(i,reason)=>({...i,status:"special",reviewOnly:true,label:"Revisar antecedente infantil",reason,action:"Confirmar cartilla y esquema vigente antes de capturar; no reiniciar automáticamente.",application:null});
 // For legacy cohorts, only reconcile positive, individually verified
 // evidence; absent evidence remains in the original age/risk motor.
 if(!audit?.supported)return items.map(i=>{
  if(i.status==="complete"||on<month(p.birth,120))return i;
  const key=i.id==="vat_hb_review"?"hb":/^sr_(adol|w|m)_[12]$/.test(i.id||"")?"sr":/^td_[123]$/.test(i.id||"")?"td":null;
  return key&&lifetime.coverage[key]?completed(i,"Serie documentada históricamente","Antecedentes identificados por producto, fecha e intervalo; verificar indicaciones especiales."):i;
 });
 return items.map(i=>{
  // Keep actual current clinical applications; never manufacture a monovalent entry.
  if(i.status==="complete")return i;
  if(i.id==="vat_hb_review"&&(audit.coverage.hb||audit.recovery.hb))return completed(i,audit.recovery.hb?"Hepatitis B · recuperación documentada":"Hepatitis B documentada en infancia","Serie válida documentada; no repetir de rutina.");
  if(/^sr_(adol|w|m)_[12]$/.test(i.id||"")){
   if(audit.coverage.sr||audit.recovery.sr)return completed(i,"Componente sarampión/rubéola documentado",audit.recovery.sr?"Recuperación posterior documentada.":"Dos dosis SRP documentadas en infancia.");
   return review(i,"El antecedente infantil no permite confirmar el esquema completo de SRP. Valorar SR según edad y antecedentes actuales.");
  }
  if(/^td_[123]$/.test(i.id||"")){
   if(audit.coverage.td||audit.recovery.td)return completed(i,"Serie primaria documentada",audit.recovery.td?"Tres dosis de Td de recuperación documentadas.":"Cuatro dosis de pentavalente acelular/hexavalente y DPT documentadas.");
   return review(i,"Confirmar las dosis infantiles y las alternativas Td/Tdpa según edad, antecedentes y riesgo.");
  }
  if(i.id==="td_r"&&audit.coverage.td&&on<month(p.birth,180))return {...i,status:"future",label:"Refuerzo por edad",minimumDate:month(p.birth,180),reason:"Esquema infantil documentado; valorar refuerzo a partir de 15 años.",action:"Programar conforme al lineamiento vigente.",application:null};
  if(["td_r","td_adol_15"].includes(i.id)&&!audit.coverage.td&&!audit.recovery.td&&i.status==="due")return review(i,"Revisar antecedentes de Td/Tdpa antes de indicar refuerzo.");
  return i;
 });
}
function transform(base,p,on){if(!p?.birth||!base?.age||!base?.items)return base;const apps=valid(p,on);let items=base.items.filter(i=>fam(i.vaccine)!=="flu"&&fam(i.vaccine)!=="covid"&&!hbFamily(i.vaccine)).map(i=>timing(p,i,on,apps)).concat(hepatitis(p,on,apps,base.items),influenza(p,on,apps),covid(p,on,apps));items=reconcileHistory(items,p,on,apps);const counts={complete:0,due:0,upcoming:0,future:0,special:0,outOfTime:0};for(const i of items){const k=i.status==="out_of_time"?"outOfTime":i.status;if(k in counts)counts[k]++}const progressTotal=items.filter(i=>i.status!=="future").length;return {...base,items,counts,level:counts.due>=4?"Rezago importante":counts.due?"Pendiente":counts.special?"Requiere valoración":counts.upcoming?"Próxima dosis":"Al corriente",className:counts.due>=4?"danger":counts.due||counts.special||counts.upcoming?"warn":"",progressTotal,progressPercent:progressTotal?Math.round(counts.complete/progressTotal*100):0,nextDose:items.filter(i=>["due","special","upcoming"].includes(i.status)).sort((a,b)=>(a.minimumDate||"9999").localeCompare(b.minimumDate||"9999"))[0]||null};}
window.VATBetaTiming={reconcileHistory,hepatitis,covid,timing,influenza,transform,valid,season,risk,RISK,MOTIVES,month,add,fam,dn};
const original=window.vatEngineEvaluate;
if(typeof original==="function"){window.vatEngineEvaluate=function(p,on=window.isoToday()){const base=original.call(this,p,on);try{return transform(base,p,on)}catch(e){console.warn("BETA: evaluación complementaria no disponible",e);return base}}}
})();

