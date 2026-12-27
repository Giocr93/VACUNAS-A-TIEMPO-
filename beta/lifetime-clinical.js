(function(){
"use strict";
// Evidence-only longitudinal review. It never produces orders or writes records.
// Historical references: ASF 2012 chart, PVU 2014, PVU 2015/2019. Current context: PVU 2026 pp. 41–49.
const norm=x=>String(x??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const validDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(String(d))&&Number.isFinite(Date.parse(d))&&new Date(d+"T12:00:00Z").toISOString().slice(0,10)===d;
const add=(d,n)=>new Date(Date.parse(d+"T12:00:00Z")+86400000*n).toISOString().slice(0,10);
const H=()=>window.VATBetaHistoricalClinical;
const month=(b,n)=>H().month(b,n);
function family(a){
 const v=norm([a.vaccine||a.vaccine_code,a.productCode,a.product,a.presentation].filter(Boolean).join(" "));
 if(/pentavalente/.test(v)&&/celulas completas|dpt hb hib/.test(v)&&!/acelular/.test(v))return "penta_whole";
 if(/antisarampion|anti sarampion|sarampion monovalente|vacuna sarampion$/.test(v))return "measles_mono";
 const base=H().family(a);if(base&&base!=="other")return base;
 if(/\bvph\b|papiloma/.test(v))return "vph";
 if(/influenza/.test(v)&&!/haemophilus/.test(v))return "flu";
 if(/covid|sars cov/.test(v))return "covid";
 if(/neumoc|\bppsv|\bpcv/.test(v))return "pneumo_other";
 if(/\bvsr\b|sincitial/.test(v))return "vsr";
 if(/hepatitis a|\bhep a\b|\bhepa\b/.test(v))return "hepa";
 if(/poliomielitis|sabin|\bopv\b|\bipv\b/.test(v))return "polio";
 return "other";
}
const dose=a=>H().dose(a);
function good(p,a,on){return a&&validDate(a.date)&&a.date>=p.birth&&a.date<=on&&!a.deleted&&!a._deleted&&a.clinicalSafety?.status!=="REVIEW_REQUIRED"&&(!a.expiry||validDate(a.expiry)&&a.expiry>=a.date);}
const distinct=xs=>[...new Set(xs.map(a=>a.date))].sort();
function chain(xs,rules){let seq=[];for(const rule of rules){const prev=seq.at(-1);const a=xs.find(a=>(!prev||a.date>prev.date)&&rule(a,prev,seq));if(!a)break;seq.push(a);}return seq;}
const pair=xs=>xs.some((a,i)=>dose(a)===1&&xs.slice(i+1).some(b=>dose(b)===2&&b.date>=add(a.date,28)));
// The 1978 cartilla reference is supported for birth cohorts whose whole 0–9
// stage preceded the 1998 SRP change. Other transition cohorts use reference
// components only, never a universal denominator.
function legacyChild(p,apps,on){
 const b=p.birth,y=+b.slice(0,4);if(y>=2012||on<month(b,120))return null;
 const past=apps.filter(a=>a.date<month(b,120)),by=(...k)=>past.filter(a=>k.includes(family(a))&&dose(a)>0);
 const infant=xs=>xs.filter(a=>a.date>=add(b,42)&&a.date<month(b,60));
 const primary=xs=>chain(infant(xs),[a=>dose(a)===1,(a,x)=>dose(a)===2&&a.date>=add(x.date,28),(a,x)=>dose(a)===3&&a.date>=add(x.date,28)]);
 const dptPrimary=primary(by("dpt")),whole=primary(by("penta_whole")),acellular=primary(by("penta","hex"));
 const ref=xs=>xs.length===3?chain(by("dpt").filter(a=>a.date>=month(b,18)&&a.date<month(b,84)&&a.date>=month(xs[2].date,6)),[a=>[1,4].includes(dose(a)),(a,x)=>[1,2,4].includes(dose(a))&&a.date>=month(b,48)&&a.date>=month(x.date,6)]):[];
 const bcg=by("bcg").filter(a=>dose(a)===1&&a.date<month(b,60)).slice(0,1);
 const polio=primary(by("polio").filter(a=>/sabin|\bopv\b|\bvop\b|polio.*oral/.test(norm([a.vaccine||a.vaccine_code,a.productCode,a.product,a.presentation].filter(Boolean).join(" ")))));
 const measles=by("measles_mono").filter(a=>a.date>=month(b,9)).slice(0,1);
 const srp=chain(by("srp"),[a=>dose(a)===1&&a.date>=month(b,12),(a,x)=>[2,4].includes(dose(a))&&a.date>=add(x.date,28)]);
 const combinedRef=acellular.length===3?by("penta","hex").filter(a=>dose(a)===4&&a.date>=month(b,12)&&a.date>=month(acellular[2].date,6)&&a.date<month(b,60)).slice(0,1):[];
 const hbMono=chain(by("hb").filter(a=>a.date<month(b,60)),[a=>dose(a)===1&&(a.date<=add(b,7)||a.date>=add(b,42)),(a,x)=>dose(a)===2&&a.date>=add(x.date,28),(a,x,seq)=>dose(a)===3&&a.date>=add(x.date,56)&&a.date>=add(seq[0].date,112)&&a.date>=month(b,6)]);
 const hbEvidence=whole.length===3?whole:hbMono;
 const mk=(id,label,seq,target,note="")=>({id,label,dates:distinct(seq),documented:Math.min(distinct(seq).length,target),target,note,complete:distinct(seq).length>=target});
 let groups=[],title,scope,fixed=false;
 if(y>=1978&&y<=1987){
  fixed=true;title="Cartilla histórica 1978–1987";
  groups=[mk("bcg","BCG",bcg,1),mk("polio","Sabin / polio",polio,3),mk("dpt","DPT (primarias y refuerzos)",[...dptPrimary,...ref(dptPrimary)],5),mk("measles_mono","Antisarampión monovalente",measles,1)];
  scope="Referencia de la cartilla original; no certifica inmunidad ni sustituye el dictamen profesional. Campañas adicionales aparte.";
 }else if(y>=1973&&y<1999){
  title="Referencia histórica PNI / transición SRP";
  groups=[mk("bcg","BCG",bcg,1),mk("polio","Polio · referencia primaria",polio,3),mk("dpt","DPT · referencia primaria",dptPrimary,3),mk("measles_mono","Antisarampión monovalente",measles,1),mk("srp","SRP · referencia posterior",srp,2)];
  scope="Etapa con transición de programas; las referencias no son requisitos universales simultáneos. No calcular porcentaje.";
 }else if(y>=1999&&y<2007){
  title="Referencia pentavalente de células completas y transición acelular";
  groups=[mk("bcg","BCG",bcg,1),mk("polio","Polio · referencia primaria",polio,3),mk("penta_whole","Pentavalente DPT+HB+Hib",whole,3),mk("dpt","Refuerzos DPT",ref(whole),2),mk("srp","SRP",srp,2),mk("hb","Componente hepatitis B",hbEvidence,3),mk("penta","Pentavalente acelular (alternativa posterior)",[...acellular,...combinedRef],4)];
  scope="Confirmar composición, fechas y esquema mixto de la época. No exigir ambas presentaciones ni extrapolar porcentaje.";
 }else if(y>=2007&&y<2012){
  title="Referencia transición rotavirus, neumococo y pentavalente";
  groups=[mk("bcg","BCG",bcg,1),mk("penta","Pentavalente acelular",[...acellular,...combinedRef],4),mk("hb","Hepatitis B",hbEvidence,3),mk("srp","SRP",srp,2),mk("dpt","Refuerzo DPT",by("dpt").filter(a=>a.date>=month(b,48)&&a.date<month(b,84)&&[1,4].includes(dose(a))).slice(0,1),1)];
  scope="Introducción escalonada de vacunas y productos; rotavirus y neumococo requieren verificar disponibilidad/criterios locales. Sin porcentaje global.";
 }else {title="Antecedentes previos al programa nacional";scope="Sin esquema nacional uniforme verificable para esta cohorte. Revisar cartilla o documentación original.";}
 const total=groups.reduce((n,g)=>n+g.target,0),documented=groups.reduce((n,g)=>n+g.documented,0);
 // No automatic recognition for ambiguous or mixed products; only positive,
 // explicit evidence is useful for longitudinal review, not an application order.
 const neonatal=p.clinicalProfile?.premature===true||Number(p.birthWeight||p.clinicalProfile?.birthWeight||9999)<2000||past.some(a=>family(a)==="hb"&&dose(a)===0);
 return {title,scope,groups,total,documented,percentage:fixed?Math.floor(documented/total*100):null,complete:fixed&&groups.every(g=>g.complete),coverage:{hb:!neonatal&&hbEvidence.length===3,sr:srp.length===2,td:false}};
}
function evidence(p,records,on){
 if(!H()||!validDate(p?.birth)||!validDate(on)||p.birth>on)return null;
 const b=p.birth,apps=(records||[]).filter(a=>good(p,a,on)).sort((a,b)=>a.date.localeCompare(b.date));
 const asOf=H().evaluate(p,apps,on),legacy=legacyChild(p,apps,on),by=(...keys)=>apps.filter(a=>keys.includes(family(a))&&dose(a)>0);
 const sr=by("srp","sr").filter(a=>family(a)==="srp"?a.date>=month(b,12):a.date>=month(b,120)&&a.date<month(b,600));
 const srComplete=pair(sr);
 const td=by("td").filter(a=>a.date>=month(b,120));
 const tdSeq=chain(td,[a=>dose(a)===1,(a,x)=>dose(a)===2&&a.date>=add(x.date,28),(a,x,seq)=>dose(a)===3&&a.date>=month(seq[0].date,12)]);
 const hb=by("hb").filter(a=>a.date>=month(b,132));
 const h20=hb.filter(a=>Number(a.antigenMcg)===20),h10=hb.filter(a=>Number(a.antigenMcg)===10);
 const hbAdult=pair(h20)||h10.some((a,i)=>dose(a)===1&&h10.slice(i+1).some((z,j,tail)=>dose(z)===2&&z.date>=add(a.date,28)&&tail.slice(j+1).some(c=>dose(c)===3&&c.date>=add(z.date,28)&&c.date>=month(a.date,6))));
 const coverage={sr:srComplete||!!asOf?.coverage?.sr||!!legacy?.coverage.sr,td:tdSeq.length===3||!!asOf?.coverage?.td,hb:hbAdult||!!asOf?.coverage?.hb||!!legacy?.coverage.hb};
 const create=(id,label,verified,dates,note)=>({id,label,verified,dates:distinct(dates),status:verified?"documentado":dates.length?"revisar":"sin antecedente",note});
 const primary=[
  create("sr","Sarampión y rubéola",coverage.sr,sr,"Dos dosis separadas con componente S/R documentado desde la edad aplicable; no equivale a acreditar parotiditis si hubo SR."),
  create("td","Tétanos y difteria · serie primaria",coverage.td,by("td","penta","penta_whole","hex","dpt"),"Serie primaria infantil verificable o tres dosis de Td con intervalos documentados; revisar refuerzo por edad."),
  create("hb","Hepatitis B · serie primaria",coverage.hb,by("hb","hex","penta_whole"),"Requiere serie infantil verificable o esquema monovalente posterior con concentración e intervalos comprobables.")
 ];
 const lastTd=by("td","tdpa","dpt","penta","hex").filter(a=>{const f=family(a);return f==="td"?a.date>=month(b,120):f==="tdpa"?a.date>=month(b,48):f==="dpt"?a.date>=month(b,48)&&a.date<month(b,84):a.date>=add(b,42)&&a.date<month(b,60);}).at(-1);
 const booster=coverage.td&&on>=month(b,180)?{last:lastTd?.date||null,status:lastTd&&on<month(lastTd.date,120)?"Antecedente en los últimos diez años":"Valorar refuerzo según antecedentes y riesgo"}:{last:lastTd?.date||null,status:coverage.td?"Valorar al cumplir 15 años":"Revisar serie primaria antes del refuerzo"};
 return {coverage,primary,booster,apps,child:asOf,legacy};
}
const groupsFor={child:["bcg","penta","penta_whole","measles_mono","hex","penta_unknown","hb","rota","pcv","srp","dpt","polio","flu","covid","hepa"],adolescent:["td","tdpa","sr","srp","hb","vph","flu","covid"],adult:["td","tdpa","sr","srp","hb","vph","flu","covid","pcv","pneumo_other","vsr"],older:["td","tdpa","hb","pcv","pneumo_other","flu","covid"]};
const labels={bcg:"BCG",penta:"Pentavalente acelular",penta_whole:"Pentavalente de células completas",measles_mono:"Antisarampión monovalente",hex:"Hexavalente",penta_unknown:"Pentavalente sin tipo",hb:"Hepatitis B",rota:"Rotavirus",pcv:"Neumocócica conjugada",srp:"SRP",dpt:"DPT",polio:"Poliomielitis",flu:"Influenza",covid:"COVID-19",hepa:"Hepatitis A",td:"Td",tdpa:"Tdpa",sr:"SR",vph:"VPH",pneumo_other:"Neumocócica (otra presentación)",vsr:"VSR",other:"Otros"};
function evaluate(p,records,on,stages){
 const e=evidence(p,records,on);if(!e)return null;
 const b=p.birth,year=+b.slice(0,4);
 const note=year<1998?"Cohorte previa a la incorporación nacional de SRP; no imponer esquema infantil actual.":year<2007?"Cohorte con cambios de pentavalente de células completas, HB y polio; evaluación documental, no porcentual.":year<2012?"Cohorte de transición de rotavirus y neumococo; confirmar producto y lineamiento de la época.":null;
 const stageReports=(stages||[]).map(s=>{
  const rows=e.apps.filter(a=>a.date>=s.start&&(!s.end||a.date<s.end));
  const raw=(records||[]).filter(a=>a?.date>=s.start&&(!s.end||a.date<s.end)&&!a.deleted&&!a._deleted);
  const cats=[...new Set([...(groupsFor[s.key]||[]),...rows.map(family)])];
  const groups=cats.map(id=>({id,label:labels[id]||id,dates:distinct(rows.filter(a=>family(a)===id))}));
  // Evaluate the accumulated evidence at the stage boundary, never borrow a later dose.
  const end=s.active?on:add(s.end,-1),prior=evidence(p,e.apps,end);
  return {key:s.key,label:s.label,active:s.active,count:rows.length,excluded:Math.max(0,raw.length-rows.length),groups,continuity:s.key==="child"?[]:prior?.primary||[],note:s.key==="child"?(note||"Núcleo básico evaluable al concluir la etapa; campañas y condiciones especiales aparte."):"Los requisitos históricos dependen de la época, riesgo y antecedente; sin porcentaje global ni certificación automática."};
 });
 const current=[];
 const currentSeason=on.slice(5)>="10-01"?on.slice(0,4)+"-10-01":String(+on.slice(0,4)-1)+"-10-01";
 const seasonal=(f)=>e.apps.filter(a=>family(a)===f&&a.date>=currentSeason).map(a=>a.date).at(-1);
 const status=(f)=>seasonal(f)?"Antecedente desde octubre de referencia: "+seasonal(f)+".":"Sin antecedente desde octubre de referencia; verificar campaña y elegibilidad.";
 const latest=(...f)=>e.apps.filter(a=>f.includes(family(a))).map(a=>a.date).at(-1);
 if(on>=month(b,120)){
  current.push({label:"Td / Tdpa",detail:e.booster.status+"; heridas, embarazo y exposición requieren valoración individual."});
  if(on<month(b,600))current.push({label:"SR",detail:e.coverage.sr?"Componentes S/R documentados; no repetir por rutina.":"Valorar esquema previo y estrategia vigente (10–49 años)."});
  if(on>=month(b,132))current.push({label:"Hepatitis B",detail:e.coverage.hb?"Serie primaria documentada; revisar indicaciones especiales.":"Confirmar antecedente y presentación antes de valorar recuperación."});
  if(on<month(b,240))current.push({label:"VPH",detail:"Revisar grado escolar, edad, antecedente y criterios de la campaña. No asumir elegibilidad por edad sola."});
  else if(on<month(b,600))current.push({label:"VPH",detail:"Valorar criterios específicos (p. ej., VIH); no indicar por falta de un registro."});
  current.push({label:"Influenza",detail:status("flu")+" "+(on>=month(b,720)?"Revisar campaña vigente de mayores de 60.":"Confirmar comorbilidad, embarazo, personal de salud y grupos de campaña.")},{label:"COVID-19",detail:status("covid")+" Confirmar lineamiento de campaña y producto."});
  if(on>=month(b,720))current.push({label:"Neumococo",detail:(latest("pcv","pneumo_other")?"Último antecedente: "+latest("pcv","pneumo_other")+". ":"Sin antecedente registrado. ")+"Verificar presentación y documentación previa; valorar indicación vigente desde los 60 años."});
  if(on<month(b,720))current.push({label:"Embarazo / exposición",detail:"Si corresponde, verificar edad gestacional, exposición laboral y criterios de Tdpa, VSR y vacunas estacionales."});
 }else current.push({label:"Infancia",detail:"Verificar indicaciones del motor infantil actual, antecedentes, campaña y condiciones especiales."});
 return {stageReports,primary:e.primary,coverage:e.coverage,booster:e.booster,child:e.child,legacy:e.legacy,current,scope:"Evaluación de evidencia y revisión clínica por etapa. PVU 2026 como referencia actual; confirmar vigencia, expediente y condiciones individuales. No es una orden de vacunación."};
}
window.VATBetaLifetimeClinical={evidence,evaluate,family};
})();
