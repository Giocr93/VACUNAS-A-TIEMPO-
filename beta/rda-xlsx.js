(function(root){
"use strict";
const M=root.VATRDAmodel,S="http://schemas.openxmlformats.org/spreadsheetml/2006/main",REL="http://schemas.openxmlformats.org/package/2006/relationships",R="http://schemas.openxmlformats.org/officeDocument/2006/relationships",CT="http://schemas.openxmlformats.org/package/2006/content-types",A="http://schemas.openxmlformats.org/drawingml/2006/main";
const parse=s=>{const d=new DOMParser().parseFromString(s,"application/xml");if(d.getElementsByTagName("parsererror").length)throw Error("XML de plantilla inválido");return d},xml=d=>new XMLSerializer().serializeToString(d);
const all=(d,ns,k)=>Array.from(d.getElementsByTagNameNS(ns,k)),one=(d,ns,k)=>all(d,ns,k)[0],make=(d,ns,n,attrs={})=>{let el=d.createElementNS(ns,n);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el};
function coords(ref){const [,c,r]=ref.match(/^([A-Z]+)(\d+)$/)||[];return [M.colNum(c||""),+r]}
function prepareSheet(doc){const grid=one(doc,S,"sheetData"),rows=new Map(all(grid,S,"row").map(r=>[+r.getAttribute("r"),r])),cells=new Map(all(grid,S,"c").map(c=>[c.getAttribute("r"),c])),merged=all(doc,S,"mergeCell").map(m=>m.getAttribute("ref").split(":"));
 function cell(ref,value,{skipMerged=false}={}){const [c,r]=coords(ref);if(!c||!r)throw Error("Celda inválida "+ref);for(const [first,last=first] of merged){const [x,y]=coords(first),[X,Y]=coords(last);if(c>=x&&c<=X&&r>=y&&r<=Y&&ref!==first){if(skipMerged)return false;throw Error("Celda combinada: "+ref+" pertenece a "+first)}}
  let row=rows.get(r);if(!row){row=make(doc,S,"x:row",{r});grid.insertBefore(row,Array.from(grid.children).find(x=>+x.getAttribute("r")>r)||null);rows.set(r,row)}
  let e=cells.get(ref);if(!e){e=make(doc,S,"x:c",{r:ref});row.insertBefore(e,Array.from(row.children).find(x=>coords(x.getAttribute("r")||"A1")[0]>c)||null);cells.set(ref,e)}
  while(e.firstChild)e.removeChild(e.firstChild);e.removeAttribute("t");if(value===null||value===undefined||value==="")return true;
  if(typeof value==="number"&&Number.isFinite(value)){const text=make(doc,S,"x:v");text.textContent=value;e.append(text)}
  else{e.setAttribute("t","inlineStr");const is=make(doc,S,"x:is"),t=make(doc,S,"x:t");t.setAttributeNS("http://www.w3.org/XML/1998/namespace","xml:space","preserve");t.textContent=String(value);is.append(t);e.append(is)}return true;
 }
 return {cell,doc,rows,cells};
}
const fmt=x=>M.dates(x)?x.slice(8)+"/"+x.slice(5,7)+"/"+x.slice(0,4):"";
function setPrint(doc){const pr=one(doc,S,"sheetPr")||make(doc,S,"x:sheetPr");if(!pr.parentNode)doc.documentElement.prepend(pr);let setup=one(pr,S,"pageSetUpPr");if(!setup){setup=make(doc,S,"x:pageSetUpPr");pr.append(setup)}setup.setAttribute("fitToPage","1");const margins=one(doc,S,"pageMargins");for(const k of ["left","right","top","bottom"])margins?.setAttribute(k,"0.25");
 let ps=one(doc,S,"pageSetup");if(!ps){ps=make(doc,S,"x:pageSetup");margins.after(ps)}for(const [k,v] of Object.entries({paperSize:5,orientation:"landscape",fitToWidth:1,fitToHeight:1}))ps.setAttribute(k,v)}
function patientPage(doc,g,items,offset,user){const {cell}=prepareSheet(doc),a=g==="1c",m=M.meta[g];
 for(let i=0;i<m.capacity;i++){const r=m.start+i*4;
  // Remove residence defaults, while keeping row labels and merged formatting.
  for(let j=0;j<4;j++){for(const c of (a?["P","Q","R","S","T"]:["O","P","Q","R","S"]))cell(c+(r+j),"",{skipMerged:true})}
  const it=items[i];cell((a?"B":"A")+r,it?offset+i+1:"");if(!it)continue;
  const p=it.p,b=p.birth,age=it.a,sex=M.norm(p.sex),fields=a?{C:p.pat,E:p.mat,G:p.name,I:+b.slice(8),J:+b.slice(5,7),K:+b.slice(0,4),L:age.years+"a "+age.months%12+"m",M:sex.startsWith("M")?"M":sex.startsWith("F")?"F":"",N:M.coverage(p),U:p.addressStreet,W:p.addressExt,X:p.addressNeighborhood}:{[g==="1b"?"C":"B"]:p.pat,D:p.mat,F:p.name,H:+b.slice(8),I:+b.slice(5,7),J:+b.slice(0,4),K:age.years+"a "+age.months%12+"m",L:sex.startsWith("M")?"M":sex.startsWith("F")?"F":"",M:M.coverage(p),T:p.addressStreet,V:p.addressExt,W:p.addressNeighborhood};
  for(const [c,val] of Object.entries(fields))if(val!=null&&val!=="")cell(c+r,val);
  if(p.curp)cell((a?"D":"C")+(r+(a?3:1)),p.curp);
  if(p.addressState)cell((a?"T":"S")+r,p.addressState);if(p.addressMunicipality)cell((a?"T":"S")+(r+1),p.addressMunicipality);if(p.addressLocality)cell((a?"T":"S")+(r+2),p.addressLocality);
  const geo=[p.addressStateCode,p.addressMunicipalityCode,p.addressLocalityCode,p.ageb||p.agebCode];
  geo.forEach((value,i)=>{const code=String(value||"");if(!/^[A-Z0-9]+$/i.test(code))return;for(let j=0;j<Math.min(code.length,4);j++)cell(M.col(M.colNum(a?"P":"O")+j)+(r+i),code[j],{skipMerged:true})});
  if(a&&M.dates(p.clinicalProfile?.fum||p.fum)){const f=p.clinicalProfile?.fum||p.fum;cell("Z"+r,+f.slice(8));cell("AA"+r,+f.slice(5,7));cell("AB"+r,+f.slice(0,4));}
  // No inferir el nombre de la madre a partir del responsable.
  for(const rec of it.apps){const [d,l,e]=rec.cols,vals=[fmt(rec.v.date),rec.v.lot,fmt(rec.v.expiry)];try{[d,l,e].forEach((c,i)=>{if(c)cell(c+r,vals[i])});rec.entry.cn=g.toUpperCase()+" "+d+r;if(!e)rec.entry.issues.push("La plantilla no tiene caducidad para este refuerzo; ver conciliación.")}catch(err){rec.entry.issues.push(err.message)}}
 }
 cell(({ "1a":"S61","1b":"N60","1c":"T72"})[g],user.name);setPrint(doc);
}
function cleanDrawing(doc,user){for(const shape of all(doc,"http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing","sp")){let nodes=all(shape,A,"t"),old=nodes.map(e=>e.textContent).join("");if(!old.trim()||old.trim()==="UNIDAD DE SALUD")continue;
 let value="";const n=M.norm(old);if(n.includes("VENUSTIANO CARRANZA"))value=user.unitName;
 else if(n.includes("SSA"))value=user.institutionName;else if(n.includes("VERACRUZ")||n.includes("VEACRUZ"))value=user.stateName;else if(n.includes("JSVIII"))value=user.jurisdictionName;else if(n.includes("BOCA DEL RIO")){const anchor=shape.parentNode,from=all(anchor,"http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing","from")[0],row=from&&all(from,"http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing","row")[0]?.textContent;value=row==="7"?user.localityName:user.municipalityName;}
 if(nodes.length){nodes[0].textContent=value||"";nodes.slice(1).forEach(e=>e.textContent="")}
 }}
function form06(doc,n,model,user){const {cell,cells}=prepareSheet(doc),day=model.day,rows=new Map(),allowed=new Set();
 const items=model.detail.filter(x=>x.form06.startsWith(n+"!"));
 for(const e of items){const ref=e.form06.split("!")[1],row=coords(ref)[1];if(!row){e.issues.push("Celda 06-P no válida");e.form06="";continue}rows.set(row,(rows.get(row)||0)+1);allowed.add(ref)}
 for(const ref of allowed){const row=coords(ref)[1],total=model.totals[n+"!"+ref];try{if(cells.get(ref)?.textContent.trim())throw Error("06-P: celda ocupada por texto de plantilla "+ref);cell(ref,total)}catch(err){for(const e of items.filter(e=>e.form06===n+"!"+ref)){e.issues.push(err.message);e.form06="";rows.set(row,rows.get(row)-1)}}}
 for(const [r,count] of rows)if(count)cell("Y"+r,count);
 const demographicRows=new Map();
 for(const e of items){if(!e.form06||n===5&&coords(e.form06.split("!")[1])[1]>=44)continue;const r=coords(e.form06.split("!")[1])[1];for(const c of ["V","W","X"])if(e.demographics?.[c]){const k=c+r;demographicRows.set(k,(demographicRows.get(k)||0)+1)}}
 for(const [ref,count] of demographicRows)cell(ref,count);
 cell("A5","UNIDAD: "+user.unitName);cell("B5","CLUES: "+(user.clues||""));cell("D5","JURISDICCIÓN SANITARIA: "+(user.jurisdictionName||""));cell(n===4?"I5":"H5","LOCALIDAD: "+(user.localityName||""));cell(n===4?"N5":"L5","NOMBRE DE LA PERSONA RESPONSABLE: "+user.name);cell("X4","DÍA "+day.slice(8)+"   MES "+day.slice(5,7)+"   AÑO "+day.slice(0,4));setPrint(doc);
}
function auditSheet(model,user){const d=parse('<x:worksheet xmlns:x="'+S+'"><x:sheetData/><x:pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/></x:worksheet>'),{cell}=prepareSheet(d);
 const columns=make(d,S,"x:cols");[12,35,35,18,18,18,38,18,80].forEach((w,i)=>columns.append(make(d,S,"x:col",{min:i+1,max:i+1,width:w,customWidth:1})));one(d,S,"sheetData").before(columns);
 const write=(r,values)=>values.forEach((v,i)=>cell(M.col(i+1)+r,v??""));
 write(1,["BETA · CONCILIACIÓN",model.day,user.unitName,user.name]);write(2,["Total de aplicaciones",model.detail.length,"Con 06-P",model.detail.filter(e=>e.form06).length,"Con observación",model.detail.filter(e=>e.issues.length).length,"Con Anexo",model.detail.filter(e=>/^1[ABC] /i.test(e.cn)).length]);
 write(3,["ID","Paciente","Vacuna","Dosis","Lote","Caducidad","Anexo / celda","06-P / celda","Observaciones"]);
 model.detail.forEach((e,i)=>write(i+4,[String(e.id),e.patient,e.vaccine,e.dose,e.lot,e.expiry,e.cn,e.form06,e.issues.join(" · ")]));
 return d}
async function generate(template,model,user){const z=await root.JSZip.loadAsync(template),get=async p=>parse(await z.file(p).async("string")),wb=await get("xl/workbook.xml"),rels=await get("xl/_rels/workbook.xml.rels"),ct=await get("[Content_Types].xml"),sheets=one(wb,S,"sheets"),defs=make(wb,S,"x:definedNames");one(wb,S,"definedNames")?.remove();sheets.after(defs);
 const sheetTemplates={},drawings={},sheetRels={},drawRels={};for(let i=1;i<=5;i++){sheetTemplates[i]=await z.file("xl/worksheets/sheet"+i+".xml").async("string");drawings[i]=await z.file("xl/drawings/drawing"+i+".xml").async("string");sheetRels[i]=await z.file("xl/worksheets/_rels/sheet"+i+".xml.rels").async("string");drawRels[i]=await z.file("xl/drawings/_rels/drawing"+i+".xml.rels").async("string")}
 for(const e of Array.from(sheets.children))e.remove();for(const e of all(rels,REL,"Relationship"))if(e.getAttribute("Type").endsWith("/worksheet"))e.remove();
 for(const e of all(ct,CT,"Override"))if(/\/xl\/(worksheets\/sheet|drawings\/drawing)/.test(e.getAttribute("PartName")))e.remove();
 let index=0;const outputs=[];
 function add(name,doc,area,source){const n=++index,path="xl/worksheets/sheet"+n+".xml",id="rVAT"+n,s=make(wb,S,"x:sheet",{name,sheetId:n});s.setAttributeNS(R,"r:id",id);sheets.append(s);rels.documentElement.append(make(rels,REL,"Relationship",{Id:id,Type:R+"/worksheet",Target:"/"+path}));ct.documentElement.append(make(ct,CT,"Override",{PartName:"/"+path,ContentType:"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"}));z.file(path,xml(doc));const dn=make(wb,S,"x:definedName",{name:"_xlnm.Print_Area",localSheetId:n-1});dn.textContent="'"+name.replaceAll("'","''")+"'!"+area;defs.append(dn);
  if(source){const d=parse(drawings[source]);if(source<=3)cleanDrawing(d,user);z.file("xl/drawings/drawing"+n+".xml",xml(d));z.file("xl/drawings/_rels/drawing"+n+".xml.rels",drawRels[source]);const sr=parse(sheetRels[source]);one(sr,REL,"Relationship").setAttribute("Target","/xl/drawings/drawing"+n+".xml");z.file("xl/worksheets/_rels/sheet"+n+".xml.rels",xml(sr));ct.documentElement.append(make(ct,CT,"Override",{PartName:"/xl/drawings/drawing"+n+".xml",ContentType:"application/vnd.openxmlformats-officedocument.drawing+xml"}))}
  outputs.push(name)
 }
 for(const g of ["1a","1b","1c"]){const m=M.meta[g],items=[...model.groups[g].values()].sort((a,b)=>[a.p.pat,a.p.mat,a.p.name].join(" ").localeCompare([b.p.pat,b.p.mat,b.p.name].join(" "),"es"));for(let offset=0;offset<Math.max(items.length,1);offset+=m.capacity){const doc=parse(sheetTemplates[m.sheet]);patientPage(doc,g,items.slice(offset,offset+m.capacity),offset,user);add("Anexo "+g.toUpperCase()+"-"+(offset/m.capacity+1),doc,"$A$1:$"+m.last+"$"+m.end,m.sheet)}}
 for(const n of [4,5]){const doc=parse(sheetTemplates[n]);form06(doc,n,model,user);add(n===4?"SINBA 06-P":"06-P reverso",doc,"$A$1:$Y$"+(n===4?66:57),n)}
 add("Conciliación BETA",auditSheet(model,user),"$A$1:$I$"+(model.detail.length+3),null);defs.lastElementChild.remove(); // audit is for review, no forced one-page print area
 z.remove("xl/worksheets/_rels/sheet"+index+".xml.rels");z.file("xl/workbook.xml",xml(wb));z.file("xl/_rels/workbook.xml.rels",xml(rels));z.file("[Content_Types].xml",xml(ct));
 const bytes=await z.generateAsync({type:"uint8array",compression:"DEFLATE"});return{bytes,sheets:outputs,model};
}
root.VATRDAxlsx={generate};
if(!root.document)return;
function download(bytes,name){const url=URL.createObjectURL(new Blob([bytes],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"})),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000)}
async function run(button){button.disabled=true;const previous=button.textContent;button.textContent="Generando Excel…";try{const day=document.getElementById("vatFormatDate")?.value||root.isoToday?.();const rows=root.VATOfficialFinal.appRows(day,true),u=root.getCurrentUser?.()||root.currentUser||{},cfg=(root.data.coldChainConfigs||[]).find(c=>u.unitId&&String(c.unitId)===String(u.unitId))||{},i=cfg.identity||cfg.unitIdentity||{},user={name:u.name||u.fullName||"",unitName:u.unitName||i.unitName||cfg.unitName||"",clues:u.clues||i.clues||"",institutionName:u.institutionName||i.institutionName||"",stateName:u.stateName||i.stateName||"",jurisdictionName:u.jurisdictionName||i.jurisdictionName||"",municipalityName:u.municipalityName||i.municipalityName||"",localityName:u.localityName||i.localityName||""};const model=M.plan(rows,root.data.patients,day),response=await fetch("assets/templates/RDA_1A_1B_1C_06P_COMBINADO.xlsx");if(!response.ok)throw Error("Plantilla oficial no disponible");const result=await generate(await response.arrayBuffer(),model,user);
 const issues=model.detail.filter(e=>e.issues.length).length;if(!user.unitName||!user.clues)alert("Comprueba el nombre y CLUES de la unidad antes de entregar el formato.");download(result.bytes,"RDA_BETA_"+day+(issues?"_REVISION":"")+".xlsx");button.textContent=issues?"Descargar Excel · "+issues+" registros para revisar":"Descargar Excel de prueba";
 }catch(e){console.error(e);alert("No fue posible generar el Excel: "+e.message);button.textContent=previous}finally{button.disabled=false}}
function inject(){const actions=document.querySelector(".vat55-actions");if(!actions||document.getElementById("vatRdaXlsx"))return;const b=document.createElement("button");b.id="vatRdaXlsx";b.className="btn primary";b.type="button";b.textContent="Descargar RDA Excel (BETA)";b.onclick=()=>run(b);actions.append(b)}
setInterval(inject,500);
})(typeof window!=="undefined"?window:globalThis);

