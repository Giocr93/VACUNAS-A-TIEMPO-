'use strict';
function makeDemo(now){
 const unitId="00000000-0000-4000-8000-000000000002", unitName="Unidad ficticia BETA";
 const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 const days=n=>{const d=new Date(now);d.setDate(d.getDate()+n);return iso(d)};
 const months=n=>{const d=new Date(now);d.setDate(1);d.setMonth(d.getMonth()+n);d.setDate(10);return iso(d)};
 const years=n=>{const d=new Date(now);d.setMonth(0,10);d.setFullYear(d.getFullYear()-n);return iso(d)};
 const patients=[],vaccinations=[],inventory=[],openVials=[],homes=[];
 const ages=[[-0,-2,-3,-4,-5,-6,-7,-8,-9,-10],[1,1,2,2,3,3,3,4,4,4],[5,5,6,6,7,7,8,8,9,9],[10,11,12,13,14,15,16,17,18,19],[21,22,25,28,30,35,40,45,50,55],[60,62,65,67,70,72,75,78,80,85]];
 const names=[["Recién nacido","Lactante 02","Lactante 03","Lactante 04","Lactante 05","Lactante 06","Lactante 07","Lactante 08","Lactante 09","Lactante 10"],["Infante 01","Infante 02","Infante 03","Infante 04","Infante 05","Infante 06","Infante 07","Infante 08","Infante 09","Infante 10"],["Escolar 01","Escolar 02","Escolar 03","Escolar 04","Escolar 05","Escolar 06","Escolar 07","Escolar 08","Escolar 09","Escolar 10"],["Adolescente 01","Adolescente 02","Adolescente 03","Adolescente 04","Adolescente 05","Adolescente 06","Adolescente 07","Adolescente 08","Adolescente 09","Adolescente 10"],["Benjamín","Adulta con riesgo","Adulto 03","Adulta 04","Adulto 05","Adulta 06","Adulto 07","Adulta 08","Adulto 09","Adulta 10"],["Mayor 01","Mayor 02","Mayor 03","Mayor 04","Mayor 05","Mayor 06","Mayor 07","Mayor 08","Mayor 09","Mayor 10"]];
 ages.forEach((band,g)=>band.forEach((age,j)=>{
  const n=g*10+j+1,id=980000+n, code=String(n).padStart(3,'0'), linked=j<8, ageb=j<4?"0695":"0286",sector=j<4?"":"1",block=String(g+1);
  const p={id,name:names[g][j],pat:"Prueba",mat:"Demo",curp:"",medicalRecordNumber:"DEMO-"+code,birth:g===0?(j===0?days(-3):months(age)):years(age),sex:j%2?"Femenino":"Masculino",guardian:g<3?"Tutor ficticio":"",phone:"",whatsappConsent:false,active:true,unitId,unit_id:unitId,unitName,demoFixture:true,clinicalProfile:g>=4&&j===1?{riskFactors:true,chronicRisk:true}:{}};
  if(linked){const consecutive=(j%4)+1;Object.assign(p,{ageb,censusAgeb:ageb,sector,censusSector:sector,manzana:block,blockCode:block,casa:consecutive,homeNumber:consecutive});homes.push({id:"demo-home-"+code,blockId:`block_${ageb}_s${sector||'0'}_${block}`,consecutive,lot:"DEMO-"+code,status:"1",patientIds:[String(id)],placeholder:false,notes:"Vivienda ficticia para prueba",demoFixture:true});}
  patients.push(p);
  const add=(vaccine,dose,date)=>vaccinations.push({id:990000+vaccinations.length,patientId:id,patient:[p.name,p.pat,p.mat].join(" "),vaccine,dose,date,expiry:days(365),lot:"DEMO-HIST",laboratory:"Simulación",source:"Histórica / cartilla",recordType:"history",inventoryDiscounted:false,vaccinator:"Enfermería DEMO",unitId,unit_id:unitId,demoFixture:true});
  if(j>=4&&g<=2){add("BCG","Dosis única",p.birth);if(g>=1){const d=new Date(p.birth+"T12:00:00");d.setMonth(d.getMonth()+2);add("Hexavalente","Primera",iso(d));}}
  if(j>=4&&g>=3){add("Td","Primera",days(-500));if(j>=6)add("Td","Segunda",days(-470));if(j>=8)add("Td","Tercera",days(-120));}
 }));
 const lots=[
 ["BCG","BCG","bcg",10,"BCG-CERRADO","tokyo","auto"],
 ["BCG","BCG","bcg",10,"BCG-4H-VENCIDO","tokyo","auto"],
 ["BCG","BCG","bcg",10,"BCG-6H-VENCIDO","moscow","auto"],
 ["BCG","BCG","bcg",10,"BCG-ABIERTO","tokyo","auto"],
 ["HEPB_PED","Hepatitis B pediátrica 10 µg unidosis","hepatitis-b",1,"HEPB-PED"],
 ["HEPB_20","Hepatitis B 20 µg multidosis","hepatitis-b",20,"HEPB-CERRADO"],
 ["HEX","Hexavalente","hexavalente",1,"HEXA"],
 ["ROTA","Rotavirus","rotavirus",1,"ROTA"],
 ["PCV13","Neumocócica conjugada 13V","neumococica-conjugada",1,"PCV13"],
 ["PCV20","Neumocócica conjugada 20V","neumococica-conjugada",1,"PCV20"],
 ["MENINGO","Meningocócica","meningococo",1,"MENINGO"],
 ["DPT","DPT multidosis","dpt",10,"DPT-CERRADO"],
 ["TD","Td multidosis","td",10,"TD-CERRADO"],
 ["TD","Td multidosis","td",10,"TD-ABIERTO"],
 ["SR","SR multidosis","sr",10,"SR-CERRADO"],
 ["SR","SR multidosis","sr",10,"SR-6H-VENCIDO"],
 ["SRP","SRP multidosis","srp",10,"SRP-CERRADO"],
 ["INFLUENZA","Influenza","influenza",10,"FLU-CERRADO","","fabricante"],
 ["COVID19","COVID-19","covid-19",1,"COVID"],
 ["VPH","VPH","vph",1,"VPH"],
 ["HEPA","Hepatitis A","hepatitis-a",1,"HEPA"],
 ["OTHER","Tdpa","tdpa",1,"TDPA"],
 ["OTHER","VSR","vsr",1,"VSR"],
 ["TD","Td multidosis","td",10,"TD-LOTE-CADUCADO"]
 ];
 lots.forEach((l,i)=>{
  const [productCode,vaccine,family,dosesPerVial,suffix,bcgStrain="",multidosePolicy="auto"]=l;
  inventory.push({id:981000+i,productCode,vaccine,family,lot:"DEMO-"+suffix,expiry:days(suffix==="TD-LOTE-CADUCADO"?-2:180),entryDate:days(-7),levelEntryDate:days(-7),localEntryDate:days(-7),qty:dosesPerVial*4,vialCount:4,laboratory:"Laboratorio ficticio",presentation:"Simulación",dosesPerVial,bcgStrain,multidosePolicy,storageLevel:"local",active:productCode!=="HEPB_PED",unitId,unit_id:unitId,demoFixture:true,notes:"Datos ficticios, no utilizar clínicamente",...(productCode==="HEPB_20"?{doseUnitMl:.5}:{})});
 });
 const vial=(suffix,hours,ago)=>{const x=inventory.find(l=>l.lot==="DEMO-"+suffix);openVials.push({id:"demo-vial-"+suffix,inventoryId:x.id,physicalCode:"DEMO-F01",vaccine:x.vaccine,family:x.family,lot:x.lot,bcgStrain:x.bcgStrain,useLocation:"unit",openedAt:new Date(now.getTime()-ago*3600000).toISOString(),openedBy:"Enfermería DEMO",initialDoses:x.dosesPerVial,remaining:x.dosesPerVial,policyHours:hours,manualUseBy:"",status:"open",createdAt:now.toISOString(),unitId,unitName,demoFixture:true});};
 vial("BCG-4H-VENCIDO",4,5);vial("BCG-6H-VENCIDO",6,7);vial("BCG-ABIERTO",4,.2);vial("SR-6H-VENCIDO",6,7);vial("TD-ABIERTO",672,1);
 return {patients,vaccinations,inventory,openVials,homes};
}

(function(){
"use strict";
if(location.hostname!=="pruebas-vat-profesional-v2-3-4-37--vacunasatiempo.netlify.app"&&!location.hostname.endsWith("--vacunasatiempo.netlify.app"))return;
const unit="00000000-0000-4000-8000-000000000002", key="vat_v1_data", censusKey="vat_territorial_census_v1", resetKey="vat_beta_reset_demo_v1", version=1;
const ctx=window.VATUnitContext;
if(!ctx||!ctx.raw)throw Error("BETA: contexto local no disponible");
const oldUnit=ctx.currentUnit();
if(oldUnit&&oldUnit!==unit)throw Error("BETA: unidad inesperada");
ctx.raw.set.call(localStorage,ctx.MARKER,unit);
function read(k,fallback){try{return JSON.parse(localStorage.getItem(k)||"null")||fallback}catch(e){return fallback}}
const data=read(key,{}),census=read(censusKey,{version:3,areas:[],blocks:[],homes:[],visits:[],deletedPreloadedBlocks:[],activeArea:"",activeBlock:""});
const force=localStorage.getItem(resetKey)==="1";
const fixture=makeDemo(new Date());
if(force||data.betaFixtureVersion!==version){
 delete data.betaWinter2026Seeded;
 const isDemo=x=>x?.demoFixture===true;
 const ids=new Set((data.patients||[]).filter(isDemo).map(x=>String(x.id)));
 const invIds=new Set((data.inventory||[]).filter(isDemo).map(x=>String(x.id)));
 const vialIds=new Set((data.openVials||[]).filter(x=>isDemo(x)||invIds.has(String(x.inventoryId))).map(x=>String(x.id)));
 for(const k of ["patients","vaccinations","inventory","openVials","appointments","stockAdjustments","monthClosures","vialDisposals","openVialAudit","inventoryAudit"]){
  const old=Array.isArray(data[k])?data[k]:[];
  data[k]=old.filter(x=>!isDemo(x)&&!ids.has(String(x?.patientId))&&!invIds.has(String(x?.inventoryId))&&!vialIds.has(String(x?.vialId)));
 }
 for(const k of ["patients","vaccinations","inventory","openVials"])data[k].push(...fixture[k]);
 census.homes=(Array.isArray(census.homes)?census.homes:[]).filter(h=>!isDemo(h));
 for(const h of census.homes)h.patientIds=(h.patientIds||[]).filter(id=>!ids.has(String(id)));
 // The official catalogue is retained. Seed only synthetic household associations on existing catalogue IDs.
 census.areas=Array.isArray(census.areas)?census.areas:[];
 census.blocks=Array.isArray(census.blocks)?census.blocks:[];
 const descriptors=[{ageb:"0695",sector:"",count:44},{ageb:"0286",sector:"1",count:32}];
 for(const a of descriptors){
  const areaId="area_"+a.ageb+"_s"+(a.sector||"0");
  let found=census.areas.find(x=>String(x.ageb)===a.ageb&&String(x.sector||"")===a.sector);
  if(!found){found={id:areaId,ageb:a.ageb,sector:a.sector,territoryType:"AGEB",expectedBlocks:a.count,preloaded:true,locality:"Sector de demostración"};census.areas.push(found);}
  for(let n=1;n<=6;n++){
   let b=census.blocks.find(x=>x.areaId===found.id&&String(x.code)===String(n));
   if(!b){b={id:"block_"+a.ageb+"_s"+(a.sector||"0")+"_"+n,areaId:found.id,code:String(n),preloaded:true};census.blocks.push(b);}
   const hs=fixture.homes.filter(h=>h.blockId==="block_"+a.ageb+"_s"+(a.sector||"0")+"_"+n);
   let next=Math.max(0,...census.homes.filter(h=>h.blockId===b.id).map(h=>Number(h.consecutive)||0));
   for(const h of hs){h.blockId=b.id;h.consecutive=++next;const p=fixture.patients.find(p=>String(p.id)===h.patientIds[0]);p.casa=p.homeNumber=h.consecutive;census.homes.push(h);}
   b.totalHomes=Math.max(Number(b.totalHomes)||0,next);
  }
 }
 if(!census.activeArea)census.activeArea=census.areas[0]?.id||"";
 if(!census.activeBlock)census.activeBlock=census.blocks.find(b=>b.areaId===census.activeArea)?.id||"";
 data.betaFixtureVersion=version;
 localStorage.setItem(key,JSON.stringify(data));
 localStorage.setItem(censusKey,JSON.stringify(census));
 localStorage.removeItem(resetKey);
}
// Add only new synthetic lots (preserve existing tests and records).
const current=read(key,{});
if(current.betaFixtureVersion===version&&!current.betaWinter2026Seeded){
 const template=fixture.inventory.find(x=>x.lot==="DEMO-COVID"),add=[
  {id:989201,productCode:"COVID_XFG_PFIZER",vaccine:"COVID-19 Comirnaty XFG (Pfizer/BioNTech)",lot:"DEMO-PFIZER-XFG",laboratory:"Pfizer/BioNTech (simulación)",presentation:"Tapa gris oscuro · 6 dosis de 0.3 mL",dosesPerVial:6,doseUnitMl:.3,qty:24},
  {id:989202,productCode:"COVID_LP81_MODERNA",vaccine:"COVID-19 Spikevax LP.8.1 (Moderna)",lot:"DEMO-MODERNA-LP81",laboratory:"Moderna (simulación)",presentation:"2.5 mL · 5 equivalentes de 0.5 mL",dosesPerVial:5,doseUnitMl:.5,qty:20}
 ];
 current.inventory=current.inventory||[];for(const x of add)if(!current.inventory.some(y=>y.id===x.id||y.lot===x.lot))current.inventory.push({...template,...x,multidosePolicy:"auto"});
 current.betaWinter2026Seeded=true;localStorage.setItem(key,JSON.stringify(current));
}
// Retire only the original synthetic legacy HepB lot from the list of usable lots.
// Do not change quantities or records, or alter manually captured lots.
if(current.betaFixtureVersion===version){
 let changed=false;
 for(const lot of current.inventory||[])if(lot.demoFixture===true&&lot.productCode==="HEPB_PED"&&lot.lot==="DEMO-HEPB-PED"&&lot.active!==false){lot.active=false;changed=true}
 if(changed)localStorage.setItem(key,JSON.stringify(current));
}
document.addEventListener("DOMContentLoaded",()=>{
 const nav=document.getElementById("nav");if(!nav||document.getElementById("vatBetaDemoGuide"))return;
 const panel=document.createElement("details");panel.id="vatBetaDemoGuide";panel.style.cssText="background:#fff;color:#17324d;border:2px solid #e5a34d;border-radius:10px;padding:10px;margin:10px 0;font:14px system-ui";
 panel.innerHTML="<summary><b>🧪 Guía y datos de prueba</b></summary><p>60 pacientes ficticios, lotes y frascos de ejemplo; nuevos DEMO-PFIZER-XFG y DEMO-MODERNA-LP81. Los datos son locales en este navegador.</p><p><b>Caducidad:</b> busca Benjamín Prueba Demo. Captura antecedente Td, lote DEMO-HIST, aplicación 20/10/2020, caducidad 05/10/2020. Debe aparecer alerta.</p><p><b>Frascos:</b> busca lotes DEMO-BCG-CERRADO, DEMO-BCG-4H-VENCIDO, DEMO-BCG-6H-VENCIDO, DEMO-SR-6H-VENCIDO y DEMO-TD-ABIERTO. Revisa su estado en Red de Frío.</p><p><b>Motor:</b> Benjamín sin vacunas; Adulta con riesgo. <b>Censo:</b> 48 vinculados y 12 sin AGEB; 10 por grupo de edad. Las correcciones restantes están pendientes.</p><button type='button' id='vatBetaReset'>Restablecer ejemplos DEMO</button>";
 nav.parentElement.insertBefore(panel,nav);
 panel.querySelector("#vatBetaReset").onclick=()=>{if(confirm("Se restablecerán los pacientes, lotes y frascos DEMO y los registros asociados. Los datos independientes de las pruebas se conservarán. ¿Continuar?")){localStorage.setItem(resetKey,"1");location.reload();}};
},{once:true});
})();


