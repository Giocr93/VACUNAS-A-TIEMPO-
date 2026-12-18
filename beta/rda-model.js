/* Mapeo de la plantilla RDA_1A_1B_1C_06P_COMBINADO.xlsx incluida en el ZIP.
   Las categorías ambiguas se envían a conciliación; no se reasignan a celdas vecinas. */
(function(root){
"use strict";
const norm=x=>String(x??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().replace(/[^A-Z0-9]+/g," ").trim();
const col=n=>{let s="";while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26)}return s};
const colNum=s=>[...s].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0);
const triplet=c=>[c,col(colNum(c)+1),col(colNum(c)+2)];
const dates=x=>/^\d{4}-\d{2}-\d{2}$/.test(x||"")&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
function age(b,d){if(!dates(b)||!dates(d)||b>d)return null;let months=(+d.slice(0,4)-+b.slice(0,4))*12+(+d.slice(5,7)-+b.slice(5,7))-(d.slice(8)<b.slice(8)?1:0);return {months,years:Math.floor(months/12),days:Math.floor((Date.parse(d)-Date.parse(b))/86400000)}}
function family(v){const x=norm(v);if(/BCG/.test(x))return"BCG";if(/HEPATITIS B|HEP B/.test(x))return"HB";if(/HEPATITIS A|HEP A/.test(x))return"HA";if(/HEXAVAL/.test(x))return"HEX";if(/ROTAV/.test(x))return"ROTA";if(/NEUMO/.test(x))return /\b20\b|20V/.test(x)?"N20":/\b13\b|13V/.test(x)?"N13":"N?";if(/SRP|TRIPLE VIRAL/.test(x))return"SRP";if(/\bSR\b|DOBLE VIRAL/.test(x))return"SR";if(/DPT/.test(x))return"DPT";if(/TDPA/.test(x))return"TDPA";if(/\bTD\b|TETANICO DIFT/.test(x))return"TD";if(/VPH|PAPILOMA/.test(x))return"VPH";if(/VSR|SINCITIAL/.test(x))return"VSR";if(/COVID|SPIKEVAX|COMIRNATY/.test(x))return"COVID";if(/INFLU/.test(x))return"FLU";if(/VARIC/.test(x))return"VAR";return""}
function dose(v){const x=norm(v);if(/DOSIS 0|CERO/.test(x))return"0";if(/REFUERZO/.test(x))return"R";if(/TERCERA|^3/.test(x))return"3";if(/SEGUNDA|^2/.test(x))return"2";if(/PRIMERA|^1/.test(x))return"1";if(/UNICA|ANUAL/.test(x))return"U";return""}
const CENSO={
 "1a":{"BCG:U":"Y","HB:U":"AB","N13:1":"AE","N13:2":"AH","N13:3":"AK","N13:R":"AK","N20:1":"AN","N20:2":"AQ","N20:3":"AT","N20:R":"AT","HEX:1":"AW","HEX:2":"AZ","HEX:3":"BC","HEX:R":"BF","ROTA:1":"BI","ROTA:2":"BL","SRP:1":"BO","SRP:2":"BR","SRP:0":"BU","DPT:U":"BX","DPT:R":"BX","VAR:1":"CA","VAR:2":"CD","VAR:U":"CA","HA:U":"CG","COVID:1":"CV","COVID:2":"CY","COVID:3":"DB","COVID:R":"DE"},
 "1b":{"SR:U":"Y","TDPA:U":"AB","VSR:U":"AE","N20:U":"AH","HB:1":"AK","HB:2":"AN","HB:3":"AQ","TD:1":"BF","TD:2":"BI","TD:3":"BL","TD:R":"BO","COVID:1":"CD","COVID:2":"CG","COVID:3":"CJ"},
 "1c":{"TDPA:U":"AC","TD:1":"AU","TD:2":"AX","TD:3":"BA","TD:R":"BD","N20:U":"BF","N13:U":"BI","VSR:U":"BL","SRP:U":"BO","SR:U":"BR","HB:1":"BU","HB:2":"BX","VAR:U":"CA","HA:U":"CD","COVID:1":"CS","COVID:2":"CV","COVID:R":"CY"}
};
function group(a){return a.years<10?"1a":a.years<20?"1b":"1c"}
function covidGroup(v,a){const r=norm(v.screening?.covidRisk);if(a.months>=6&&a.months<60)return"child";if(a.months<6)return"";if(r.includes("EMBARAZ"))return"pregnant";if(r.includes("PERSONAL DE SALUD"))return"staff";if(a.years>=60)return"senior";if(r)return"risk";return""}
function mapCenso(v,p,a){let F=family(v.vaccine),D=dose(v.dose),g=group(a);const name=norm(v.vaccine),risk=norm(v.screening?.covidRisk);
 if(F==="FLU")return {group:g,notInTemplate:true,reason:"Influenza no tiene columna en estos anexos; 06-P y conciliación."};
 if(a.years<0)return {group:g,reason:"Edad inválida"};
 if(F==="VPH")return {group:g,reason:"VPH requiere acreditar la categoría específica de la plantilla."};
 if(F==="BCG"&&D==="1")D="U";
 if(F==="HB"&&g==="1a"&&a.days<=28&&D==="1")D="U";
 if(F==="HA"&&D==="1")D="U";
 if(["TDPA","VSR"].includes(F)&&D==="1")D="U";
 if(F==="TD"&&name.includes("EMBARAZ")){const c=({"1":"AT","2":"AW","3":"AZ","R":"BC"})[D];if(g==="1b"&&c)return{group:g,cols:triplet(c)};const d=({"1":"AI","2":"AL","3":"AO","R":"AR"})[D];if(g==="1c"&&d)return{group:g,cols:triplet(d)}}
 if(F==="TDPA"&&name.includes("RIESGO")&&g==="1c")return{group:g,cols:triplet("AF")};
 if(F==="COVID"&&D==="U"){return{group:g,reason:"Dosis única de campaña sin columna explícita en este Anexo; se conserva en 06-P y conciliación."}}
 const c=CENSO[g][F+":"+D];return c?{group:g,cols:g==="1c"&&F==="TD"&&D==="R"?[c,"BE"]:triplet(c)}:{group:g,reason:"Biológico o dosis sin columna exacta en Anexo "+g.toUpperCase()};
}
function ageCol(a){if(a.days===0)return"D";if(a.days<=7)return"E";if(a.days<=28)return"F";if(a.months<=3)return"G";if(a.months<=6)return"H";if(a.months<=11)return"I";if(a.months<=17)return"J";if(a.months===18)return"K";if(a.months<=23)return"L";if(a.years<=9)return col(13+a.years-2);if(a.years<=13)return"U";return null}
function map06(v,p,a){const F=family(v.vaccine),D=dose(v.dose),m=a.months,y=a.years,n=norm(v.vaccine),rg=norm(v.screening?.covidRisk);let r=null,c=ageCol(a),side=4;
 const back=row=>({sheet:5,row,col:"E"}),front=(row,column=c)=>column?{sheet:4,row,col:column}:null;
 if(F==="BCG"){if(a.days===0)r=10;else if(a.days<=28)r=11;else if(m<12)r=12;else if(y<=4)r=13;else if(y<=13)r=14}
 else if(F==="HB"){if(a.days<=28&&(D==="U"||D==="1"))r=15;else if(y>=11&&n.includes("PERSONAL DE SALUD"))return front(D==="1"?20:D==="2"?21:null,"Y");else if(y>=11&&n.includes("RIESGO"))return front(D==="1"?18:D==="2"?19:null,"Y");else if(y>=11&&n.includes("SIN ANTECEDENTE"))return front(D==="1"?16:D==="2"?17:null,"Y")}
 else if(F==="HEX"){if(m>=2&&m<=11&&D==="1")r=22;else if(m>=4&&m<=11&&D==="2")r=23;else if(m>=6&&m<=11&&D==="3")r=24;else if(m>=18&&m<=23&&D==="R")r=25;else if(y>=1&&y<=4)r=({"1":26,"2":27,"3":28,"R":29})[D]}
 else if(F==="DPT"){if(y===4)r=30;else if(y===5||y===6)r=31}
 else if(F==="ROTA"){if(m===2&&D==="1")r=32;else if(m===4&&D==="2")r=33;else if(m>=3&&m<=7&&D==="1")r=34;else if(m>=5&&m<=7&&D==="2")r=35}
 else if(F==="N13"||F==="N20"){const k=F==="N20"?7:0;if(y>=60&&D==="U")return front(42+k,"D");if(m>=2&&m<=11&&D==="1")r=36+k;else if(m>=4&&m<=11&&D==="2")r=37+k;else if(m>=12&&m<=23&&["3","R"].includes(D))r=38+k;else if(y>=1&&y<=4)r=({"1":39,"2":40,"3":41,"R":41})[D]+k}
 else if(F==="SRP"){if(m===12&&D==="1")r=50;else if(m===18&&D==="2")r=51;else if(m>=17&&y<=9&&D==="1")r=52;else if(y>=2&&y<=9&&D==="2")r=53}
 else if(F==="SR"){if(n.includes("PERSONAL DE SALUD"))return front(59,"Y");if(n.includes("PERSONAL EDUCATIVO"))return front(60,"Y");if(n.includes("JORNALERO"))return front(61,"Y");if(m>=6&&m<=11&&n.includes("ADICIONAL"))r=54;else if(y>=1&&y<=4&&n.includes("ADICIONAL"))r=55;else if(y>=10&&y<=19)return front(56,"Y");else if(y>=20&&y<=39)return front(57,"Y");else if(y>=40&&y<=49)return front(58,"Y")}
 else if(F==="VAR"){if(y===1&&["1","U"].includes(D))r=62;else if(y>=2&&y<=4&&["1","U"].includes(D))r=63}
 else if(F==="HA"){if(m===18&&["1","U"].includes(D))r=64;else if(y>=2&&y<=4&&["1","U"].includes(D))r=65;else if(n.includes("RIESGO"))return front(66,"Y")}
 else if(F==="VPH"){if(n.includes("VIH")&&y>=11&&y<=49){const rr=({"1":11,"2":12,"3":13})[D];if(rr)return back(rr)}}
 else if(F==="TD"){const d=({"1":0,"2":1,"3":2,"R":3})[D];if(d!=null){if(n.includes("EMBARAZ")&&y>=10)return back(14+d*2+(y>=20?1:0));if(y>=15)return back(22+d*3+(y>=60?2:y>=20?1:0))}}
 else if(F==="TDPA"){if(n.includes("EMBARAZ"))return back(34);if(n.includes("RIESGO"))return back(35)}
 else if(F==="VSR"){if(n.includes("EMBARAZ"))return back(36)}
 else if(F==="COVID"){const g=covidGroup(v,a);if(g==="child"){const rr=({"1":37,"2":38,"R":39})[D];if(rr)return back(rr)}else if(g)return back(({risk:40,senior:41,pregnant:42,staff:43})[g])}
 else if(F==="FLU")return back(51);
 return Number.isInteger(r)?front(r):null;
}
const meta={"1a":{sheet:1,start:19,capacity:10,end:63,last:"DH"},"1b":{sheet:2,start:18,capacity:10,end:62,last:"CM"},"1c":{sheet:3,start:20,capacity:12,end:73,last:"DB"}};
const key=(sheet,ref)=>sheet+"!"+ref;
function plan(rows,patients,day){const groups={"1a":new Map(),"1b":new Map(),"1c":new Map()},detail=[],totals={},seen=new Set();
 for(const raw of rows){const v={...raw,expiry:raw.expiry||raw.expiration||raw.expiryDate||raw.caducidad||""};const p=patients.find(p=>String(p.id)===String(v.patientId));const a=age(p?.birth,day);const entry={id:v.id,patient:p?[p.pat,p.mat,p.name].filter(Boolean).join(" "):"Expediente no encontrado",vaccine:v.vaccine,dose:v.dose,lot:v.lot,expiry:v.expiry||"",cn:"",form06:"",issues:[]};
  if(!a){entry.issues.push("Edad o expediente faltante");detail.push(entry);continue}
  let g=group(a);const cm=mapCenso(v,p,a);let bucket=groups[g];if(!bucket.has(String(p.id)))bucket.set(String(p.id),{p,a,apps:[]});
  if(cm.cols){const k=[g,p.id,cm.cols[0]].join("|");if(seen.has(k))entry.issues.push("Dos dosis en la misma columna del Anexo");else if(!v.lot||!dates(v.expiry)||!dates(v.date))entry.issues.push("Falta lote o fecha válida");else{seen.add(k);bucket.get(String(p.id)).apps.push({v,cols:cm.cols,entry})}}
  else if(cm.notInTemplate)entry.cn=cm.reason;else entry.issues.push(cm.reason);
  const t=map06(v,p,a);if(t&&t.row){if(t.col==="Y")entry.issues.push("06-P: total del grupo; revisar desglose de casillas.");const k=key(t.sheet,t.col+t.row);totals[k]=(totals[k]||0)+1;entry.form06=k}else entry.issues.push("06-P: clasificación no inequívoca");
  if(!p.healthCoverageCode)entry.issues.push("Derechohabiencia sin código");
  if(!p.curp&&p.curpProvisional)entry.issues.push("CURP provisional pendiente de confirmar; campo CURP sin dato oficial");
  detail.push(entry);
 }
 return {groups,detail,totals,day};
}
root.VATRDAmodel={norm,age,family,dose,group,mapCenso,map06,meta,plan,col,colNum,dates};
})(typeof window!=="undefined"?window:globalThis);

