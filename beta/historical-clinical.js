(function(){
"use strict";
// Historical audit of the documented infant core, not a complete vaccination prescription.
// PVU 2015 pp. 4,23–26; DOF PROSPERA 2018; PVU 2019 pp. 25,27–33,35;
// PVU 2026 pp. 35–44,49,64. See HISTORICAL-CLINICAL.md.
const norm=x=>String(x??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const validDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(String(d))&&Number.isFinite(Date.parse(d))&&new Date(d+"T12:00:00Z").toISOString().slice(0,10)===d;
const date=d=>new Date(d+"T12:00:00Z"),iso=d=>d.toISOString().slice(0,10),add=(d,n)=>iso(new Date(date(d).getTime()+86400000*n));
function month(d,n){const t=date(d),day=t.getUTCDate();t.setUTCDate(1);t.setUTCMonth(t.getUTCMonth()+n);t.setUTCDate(Math.min(day,new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth()+1,0)).getUTCDate()));return iso(t);}
const type=a=>norm([a.vaccine||a.vaccine_code,a.productCode,a.product,a.presentation].filter(Boolean).join(" "));
function family(a){const v=type(a);
 if(/rotavirus|\brv[15]\b|rotarix|rotateq/.test(v))return "rota";
 if(/hexavalente|\bhexa\b/.test(v))return "hex";
 if(/pentavalente/.test(v))return /acelular|dpat|dpa t/.test(v)&&!/celulas completas/.test(v)?"penta":"penta_unknown";
 if(/hepatitis b|\bhep b\b|\bhepb\b|\bhb\b/.test(v))return "hb";
 if(/\bbcg\b/.test(v))return "bcg";
 if(/neumoc|\bpcv(?:13|20|10|7)?\b/.test(v))return /polisacar|23 valente|23v/.test(v)?"other":"pcv";
 if(/\bsrp\b|triple viral/.test(v))return "srp";
 if(/\bsr\b|doble viral/.test(v))return "sr";
 if(/\btdpa\b|t dap/.test(v))return "tdpa";
 if(/\btd\b|toxoide tetanico difterico/.test(v))return "td";
 if(/\bdpt\b|triple bacteriana/.test(v))return "dpt";
 return "";
}
function dose(a){const v=norm(a.dose||a.dose_code);
 if(/\b0\b|cero/.test(v))return 0;
 if(/primera|primer\b|\b1(?:ra|a|era)?\b/.test(v)&&!/refuerzo/.test(v))return 1;
 if(/segunda|\b2(?:da|a)?\b/.test(v))return 2;
 if(/tercera|\b3(?:ra|a)?\b/.test(v))return 3;
 if(/cuarta|\b4(?:ta|a)?\b|refuerzo/.test(v))return 4;
 if(/unica|nacimiento|recien nacido/.test(v))return 1;
 return null;
}
function clean(p,apps,on){return (apps||[]).filter(a=>a&&validDate(a.date)&&a.date>=p.birth&&a.date<=on&&!a.deleted&&!a._deleted&&a.clinicalSafety?.status!=="REVIEW_REQUIRED"&&(!a.expiry||validDate(a.expiry)&&a.expiry>=a.date)).sort((a,b)=>a.date.localeCompare(b.date));}
const primary=(a,n)=>dose(a)===n;
function sequence(apps,rules){
 let seq=[];
 for(const rule of rules){const prev=seq.at(-1);const found=apps.find(a=>(!prev||a.date>prev.date)&&rule(a,prev,seq));if(!found)break;seq.push(found);}
 return seq;
}
const rvProduct=a=>{const v=type(a);return /\brv5\b|rotateq|pentavalente/.test(v)?5:/\brv1\b|rotarix|monovalente/.test(v)?1:0};
const group=(id,label,seq,target,note="",uncertain=false)=>({id,label,documented:Math.min(seq.length,target??seq.length),target,dates:seq.map(a=>a.date),uncertain,note,complete:target!=null&&!uncertain&&seq.length>=target});
const only=(apps,f)=>apps.filter(a=>family(a)===f);
function evaluate(p,apps,on){
 if(!validDate(p?.birth)||!validDate(on)||p.birth>on)return null;
 const b=p.birth,ended=month(b,120)<=on,year=+b.slice(0,4);
 if(!ended)return null; // historical 0–9 only; do not replace active childhood engine
 if(year<2016||year>2026)return {supported:false,reason:"Cohorte fuera del conjunto histórico revisado (2016–2026). Revisión profesional requerida.",groups:[],percentage:null};
 const cutoff=month(b,120),all=clean(p,apps,on),past=all.filter(a=>a.date<cutoff),under5=past.filter(a=>a.date<month(b,60));
 const by=f=>only(past,f),b5=under5.filter(a=>["penta","hex"].includes(family(a)));
 const combined=sequence(b5,[
  a=>primary(a,1)&&a.date>=add(b,42),
  (a,x)=>primary(a,2)&&a.date>=add(x.date,28),
  (a,x)=>primary(a,3)&&a.date>=add(x.date,28),
  (a,x)=>dose(a)===4&&a.date>=month(b,12)&&a.date>=month(x.date,6)
 ]);
 const bcg=by("bcg").filter(a=>a.date<month(b,60)&&dose(a)===1).slice(0,1);
 const pcv=sequence(only(under5,"pcv"),[
  a=>primary(a,1)&&a.date>=add(b,42),
  (a,x)=>primary(a,2)&&a.date>=add(x.date,28),
  (a,x)=>[3,4].includes(dose(a))&&a.date>=month(b,12)&&a.date>=add(x.date,56)
 ]);
 const srp=sequence(by("srp"),[
  a=>primary(a,1)&&a.date>=month(b,12),
  (a,x)=>[2,4].includes(dose(a))&&a.date>=add(x.date,28)
 ]);
 const dpt=by("dpt").filter(a=>[1,4].includes(dose(a))&&a.date>=month(b,48)&&a.date<month(b,84)&&(!combined[3]||a.date>=month(combined[3].date,6))).slice(0,1);
 const rotaApps=by("rota").filter(a=>a.date<month(b,8));
 const rota=sequence(rotaApps,[
  a=>primary(a,1)&&a.date>=add(b,42),
  (a,x)=>primary(a,2)&&a.date>=add(x.date,28),
  (a,x)=>primary(a,3)&&a.date>=add(x.date,28)
 ]);
 const rvUnknown=!rota.length||rota.some(a=>!rvProduct(a)),rv5=rota.some(a=>rvProduct(a)===5);
 const rvTarget=rv5?3:rvUnknown?null:2;
 const rvAmbiguous=rvUnknown||(rota.length>2&&!rv5);
 // HB monovalent or documented hexavalent. Never infer HB from unspecified pentavalent.
 const hbMono=only(under5,"hb").filter(a=>dose(a)>0&&dose(a)<=3);
 const born=hbMono.find(a=>a.date<=add(b,7)&&dose(a)===1);
 const hexaPrimary=combined.slice(0,3).filter(a=>family(a)==="hex");
 const exposure=[...hbMono,...hexaPrimary].sort((a,b)=>a.date.localeCompare(b.date));
 const hexFull=hexaPrimary.length===3;
 // Conservative validation of early monovalent/mixed series: distinct dates, spaced,
 // final dose at 6 months or later. A pure documented hexavalent primary series is also valid.
 const mixed=sequence(exposure,[
  a=>a.date<=add(b,7)||a.date>=add(b,42),
  (a,x)=>a.date>=add(x.date,28),
  (a,x,seq)=>a.date>=add(x.date,56)&&a.date>=add(seq[0].date,112)&&a.date>=month(b,6)
 ]);
 // For monovalent-only records, require actual first/second/third labels.
 const monoSeries=sequence(hbMono,[
  a=>dose(a)===1&&(a.date<=add(b,7)||a.date>=add(b,42)),
  (a,x)=>dose(a)===2&&a.date>=add(x.date,28),
  (a,x,seq)=>dose(a)===3&&a.date>=add(x.date,56)&&a.date>=add(seq[0].date,112)&&a.date>=month(b,6)
 ]);
 const neonatalIssue=only(under5,"hb").some(a=>dose(a)===0||a.date>add(b,7)&&a.date<add(b,42))||p.clinicalProfile?.premature===true||Number(p.birthWeight||p.clinicalProfile?.birthWeight||9999)<2000;
 const useHex=hexaPrimary.length>0;
 const hbPrimary=hexFull?hexaPrimary:useHex?mixed:monoSeries;
 const hbCovered=hbPrimary.length>=3&&!neonatalIssue;
 // In hexavalent pathways the neonatal dose is a separate historical requirement.
 const hbSeq=useHex&&hexFull&&born?[born,...hbPrimary]:hbPrimary;
 const hbTarget=useHex&&hexFull?4:3;
 const hbAmbiguous=neonatalIssue||(useHex&&!hexFull&&mixed.length<3); // mixed component coverage is reviewable, not certified
 const groups=[
  group("bcg","BCG",bcg,1),
  group("combined","Pentavalente acelular / hexavalente",combined,4,b5.length?"Primarias y refuerzo con fechas e intervalos.":"Confirmar producto; pentavalente sin tipo no se acredita.",past.some(a=>family(a)==="penta_unknown")),
  group("hb","Hepatitis B",hbSeq,hbTarget,useHex?"Componente de hexavalente y monovalente; valorar esquemas mixtos y nacimiento.":"Esquema monovalente infantil documentado; revisar condiciones neonatales.",hbAmbiguous),
  group("rota","Rotavirus",rota,rvTarget,rvAmbiguous?"Identificar RV1/RV5 y esquema de la época.":rv5?"RV5 o mixto documentado.":"RV1 documentado.",rvAmbiguous),
  group("pcv","Neumocócica conjugada",pcv,3),
  group("srp","SRP",srp,2,b<"2020-07-01"?"Segunda dosis oportuna a los 6 años; puede existir recuperación válida.":"Segunda dosis oportuna a los 18 meses; confirmar cohorte."),
  group("dpt","DPT",dpt,1,combined.length<4?"Revisar antecedente de primarias y refuerzo.":"",combined.length<4&&dpt.length>0)
 ];
 const unresolved=groups.some(g=>g.target==null||g.uncertain);
 const documented=groups.reduce((sum,g)=>sum+(g.target!=null&&!g.uncertain?g.documented:0),0);
 const total=groups.reduce((sum,g)=>sum+(g.target!=null&&!g.uncertain?g.target:0),0);
 const percentage=!unresolved&&total?Math.floor(documented/total*100):null;
 // Subsequent documented catch-up does not rewrite the historical percentage.
 const later=all.filter(a=>a.date>=cutoff);
 const lateSR=only(later,"sr").filter(a=>dose(a)>0&&a.date<month(b,600));
 const srEvidence=[...srp,...lateSR].sort((a,b)=>a.date.localeCompare(b.date));
 const srRecovered=srp.length<2&&srEvidence.some((a,i)=>srEvidence.slice(i+1).some(z=>z.date>=add(a.date,28)));
 const lateHB=only(later,"hb").filter(a=>a.date>=month(b,132)&&dose(a)>0);
 const h20=lateHB.filter(a=>Number(a.antigenMcg)===20),h10=lateHB.filter(a=>Number(a.antigenMcg)===10);
 const hbRecovered=!hbCovered&&(h20.some((a,i)=>h20.slice(i+1).some(z=>z.date>=add(a.date,28)))||h10.some((a,i)=>h10.slice(i+1).some((z,j,tail)=>z.date>=add(a.date,28)&&tail.slice(j+1).some(c=>c.date>=add(z.date,28)&&c.date>=month(a.date,6)))));
 const lateTd=only(later,"td").filter(a=>a.date>=month(b,120));
 const tdRecovered=sequence(lateTd,[a=>dose(a)===1,(a,x)=>dose(a)===2&&a.date>=add(x.date,28),(a,x,seq)=>dose(a)===3&&a.date>=month(seq[0].date,12)]).length===3;
 const recovery={sr:srRecovered,hb:hbRecovered,td:tdRecovered};
 const recommendations=[];
 for(const g of groups.filter(g=>!g.complete)){
  let action="Consultar cartilla original y confirmar las dosis no documentadas.";
  if(g.id==="rota")action="Ventana infantil cerrada: no recuperar con rotavirus de rutina; revisar documentación.";
  if(g.id==="bcg")action="Ventana ordinaria infantil cerrada; verificar criterio excepcional autorizado, no aplicar automáticamente.";
  if(g.id==="pcv")action="No repetir el esquema infantil; valorar indicación neumocócica según riesgo y edad actual.";
  if(g.id==="combined"||g.id==="dpt")action="No repetir pentavalente, hexavalente o DPT infantil. Valorar Td/Tdpa y antecedentes según edad, riesgo e intervalos.";
  if(g.id==="hb")action=hbCovered?"Componente primario documentado; revisar la dosis neonatal histórica, sin refuerzo monovalente automático.":on<month(b,132)?"Revisar antecedente; valoración monovalente a partir de los 11 años si corresponde.":"Valorar esquema de hepatitis B apropiado para la edad y antecedentes; no reiniciar automáticamente.";
  if(g.id==="srp")action=on<month(b,600)?"Valorar SR conforme al antecedente de sarampión y rubéola y lineamientos actuales (10–49 años).":"Revisar riesgo y lineamiento; no indicar SR por esta regla de edad.";
  const recovered=g.id==="srp"?srRecovered:g.id==="hb"?hbRecovered:["combined","dpt"].includes(g.id)?tdRecovered:false;
  if(recovered)action="Recuperación documentada en etapa posterior para los componentes correspondientes. No modifica el porcentaje histórico; verificar indicaciones actuales.";
  recommendations.push({id:g.id,label:g.label,action,kind:"review_only",recovered});
 }
 return {supported:true,cohort:year<2019?"Referencia histórica pentavalente (2016–2018)":b<"2020-07-01"?"Transición pentavalente/hexavalente (2019–junio 2020)":"Cohorte SRP segunda dosis 18 meses (julio 2020–2026)",groups,documented,total,percentage,unresolved,complete:!unresolved&&groups.every(g=>g.complete),recommendations,coverage:{hb:hbCovered&&!hbAmbiguous,sr:srp.length===2,td:combined.length===4&&dpt.length===1},recovery,scope:"Núcleo infantil: no incluye campañas estacionales, OPV de campaña, Hepatitis A según época, indicaciones especiales ni esquemas privados."};
}
window.VATBetaHistoricalClinical={evaluate,family,dose,month};
})();
