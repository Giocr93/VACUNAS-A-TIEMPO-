(function(){
"use strict";
const norm=x=>String(x??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const date=x=>new Date(x+"T12:00:00Z"), iso=d=>d.toISOString().slice(0,10), add=(x,n)=>iso(new Date(date(x).getTime()+n*86400000)), max=(...a)=>a.filter(Boolean).sort().at(-1)||"";
function month(x,n){const d=date(x),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n);const end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,end));return iso(d)}
const fam=x=>/covid|sars[ -]*cov[ -]*2|spikevax|comirnaty/.test(norm(x))?"covid":/hexavalente/.test(norm(x))?"hex":/rotavirus/.test(norm(x))?"rota":/neumoc/.test(norm(x))?"neumo":/influenza/.test(norm(x))?"flu":"";
const dn=x=>/refuerzo/.test(norm(x))?4:/primera|1[ªa]|\b1 dosis/.test(norm(x))?1:/segunda|2[ªa]|\b2 dosis/.test(norm(x))?2:/tercera|3[ªa]|\b3 dosis/.test(norm(x))?3:0;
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
function transform(base,p,on){if(!p?.birth||!base?.age||!base?.items)return base;const apps=valid(p,on);const items=base.items.filter(i=>fam(i.vaccine)!=="flu"&&fam(i.vaccine)!=="covid").map(i=>timing(p,i,on,apps)).concat(influenza(p,on,apps),covid(p,on,apps));const counts={complete:0,due:0,upcoming:0,future:0,special:0,outOfTime:0};for(const i of items){const k=i.status==="out_of_time"?"outOfTime":i.status;if(k in counts)counts[k]++}const progressTotal=items.filter(i=>i.status!=="future").length;return {...base,items,counts,level:counts.due>=4?"Rezago importante":counts.due?"Pendiente":counts.special?"Requiere valoración":counts.upcoming?"Próxima dosis":"Al corriente",className:counts.due>=4?"danger":counts.due||counts.special||counts.upcoming?"warn":"",progressTotal,progressPercent:progressTotal?Math.round(counts.complete/progressTotal*100):0,nextDose:items.filter(i=>["due","special","upcoming"].includes(i.status)).sort((a,b)=>(a.minimumDate||"9999").localeCompare(b.minimumDate||"9999"))[0]||null};}
window.VATBetaTiming={covid,timing,influenza,transform,valid,season,risk,RISK,MOTIVES,month,add,fam,dn};
const original=window.vatEngineEvaluate;
if(typeof original==="function"){window.vatEngineEvaluate=function(p,on=window.isoToday()){const base=original.call(this,p,on);try{return transform(base,p,on)}catch(e){console.warn("BETA: evaluación complementaria no disponible",e);return base}}}
})();
