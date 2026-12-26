/* CENSIA 2026–2027, enmienda 08/oct/2026, cuadro 4. */
(function(root){
"use strict";
const products=Object.freeze({
 COVID_XFG_PFIZER:Object.freeze({name:"COVID-19 Comirnaty XFG (Pfizer/BioNTech)",laboratory:"Pfizer/BioNTech",sessionLimited:true,hours:12,doses:6,unitMl:.3,minMonths:144,presentation:"Tapa gris oscuro · 6 dosis de 0.3 mL / 30 µg",temperature:"+2 a +30 °C"}),
 COVID_LP81_MODERNA:Object.freeze({name:"COVID-19 Spikevax LP.8.1 (Moderna)",laboratory:"Moderna",sessionLimited:false,hours:24,doses:5,unitMl:.5,minMonths:6,presentation:"2.5 mL · 5 equivalentes de 0.5 mL / 50 µg",temperature:"+2 a +25 °C"})
});
const product=x=>Object.prototype.hasOwnProperty.call(products,x?.productCode)?products[x.productCode]:null;
const covid=x=>/covid|sars.cov.2|comirnaty|spikevax/i.test(String(x?.family||"")+" "+String(x?.vaccine||""));
function months(p,on){
 const b=p?.birth;if(!/^\d{4}-\d{2}-\d{2}$/.test(b||"")||!/^\d{4}-\d{2}-\d{2}$/.test(on||"")||on<b)return null;
 const [y,m,d]=b.split("-").map(Number),[Y,M,D]=on.split("-").map(Number);
 return (Y-y)*12+M-m-(D<d?1:0);
}
function dose(lot,p,on){
 if(!covid(lot))return null;
 const x=product(lot),age=months(p,on);
 if(!x)return {allowed:false,reason:"COVID-19: identifica la presentación exacta del lote en inventario; no se puede inferir por laboratorio."};
 if(Number(lot.dosesPerVial)!==x.doses||Number(lot.doseUnitMl)!==x.unitMl)return {allowed:false,reason:"COVID-19: presentación o unidad de inventario inconsistente; verifica el alta del lote."};
 if(age===null||age<x.minMonths)return {allowed:false,reason:x.name+": no cumple la edad mínima o falta fecha de nacimiento."};
 const pediatric=lot.productCode==="COVID_LP81_MODERNA"&&age<144,volumeMl=pediatric?.25:x.unitMl,mcg=lot.productCode==="COVID_XFG_PFIZER"?30:pediatric?25:50;
 return {allowed:true,units:volumeMl/x.unitMl,volumeMl,mcg,label:volumeMl+" mL / "+mcg+" µg",productCode:lot.productCode};
}
function end(v,lot){
 const x=product(lot);if(!x)return null;
 if(!v.openedAt||(x.sessionLimited&&!v.sessionEndsAt))return new Date(0);
 const start=new Date(v.openedAt).getTime();if(!Number.isFinite(start))return new Date(0);
 const bounds=[start+x.hours*3600000];
 if(v.policyHours!=null&&Number(v.policyHours)>0)bounds.push(start+Number(v.policyHours)*3600000);
 for(const raw of [v.manualUseBy,x.sessionLimited?v.sessionEndsAt:null,lot.expiry?lot.expiry+"T23:59:59":null])if(raw){const t=new Date(raw).getTime();if(!Number.isFinite(t))return new Date(0);bounds.push(t)}
 return new Date(Math.min(...bounds));
}
const stockOK=(lot,n)=>Number.isFinite(n)&&n>=0&&(lot?.productCode==="COVID_LP81_MODERNA"?Number.isInteger(n*2):Number.isInteger(n));
root.VATWinterProducts=Object.freeze({products,product,covid,dose,end,stockOK});
})(typeof window!=="undefined"?window:globalThis);
