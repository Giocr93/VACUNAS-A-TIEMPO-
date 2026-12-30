from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import hashlib,base64,io
TEMPLATE='assets/templates/rda_1a_1b_1c_06p_combinado.xlsx'
def patch(out):
 d=Path(__file__).with_name('rda-layout')
 raw=base64.b64decode(''.join(p.read_text() for p in sorted(d.glob('*.b64'))))
 assert hashlib.sha256(raw).hexdigest()==(d/'sha256').read_text().strip()
 target=out/TEMPLATE
 with ZipFile(io.BytesIO(raw)) as z: updates={p:z.read(p) for p in z.namelist()}
 with ZipFile(target) as z: files={p:z.read(p) for p in z.namelist()}
 assert set(updates)<=set(files)
 files.update(updates)
 with ZipFile(target,'w',ZIP_DEFLATED) as z:
  for p,v in files.items():z.writestr(p,v)
 p=out/'js/modules/module-112-vat-rda-xlsx.js';s=p.read_text()
 def once(a,b):
  nonlocal s
  assert s.count(a)==1,(a[:100],s.count(a))
  s=s.replace(a,b,1)
 once('a=g==="1c",m=M.meta[g];','''a=g==="1c",m=M.meta[g];
 const hdr=a?16:14,dose=g==="1a"?17:g==="1b"?16:18,vertical=a?["L","M","N"]:["K","L","M"];
 for(const c of vertical)restyle(cells.get(c+hdr),"vertical");
 for(const [ref,c] of cells){const [col,row]=coords(ref);if(row===dose&&c.textContent.trim()&&((col>=M.colNum(a?"AC":"Y"))||(col>=M.colNum(a?"I":"H")&&col<=M.colNum(a?"K":"J"))||(a&&col>=26&&col<=28)))restyle(c,"vertical");}''')
 once('if(c===(a?"K":"J"))restyle','if((a?["K","L","M","N"]:["J","K","L","M"]).includes(c))restyle')
 once('a.setAttribute("shrinkToFit","1");','a.setAttribute("wrapText","0");a.setAttribute("shrinkToFit","1");')
 start=s.index('function cleanDrawing(');end=s.index('function form06(',start)
 s=s[:start]+'''function cleanDrawing(doc,user){for(const shape of all(doc,"http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing","sp")){const nodes=all(shape,A,"t"),old=nodes.map(e=>e.textContent).join("");if(!old.startsWith("VAT_FIELD_"))continue;const key=old.slice(10);nodes[0].textContent=String(user[key]||"");nodes.slice(1).forEach(e=>e.textContent="");}}
'''+s[end:]
 once('["all","1a","1b","1c","06p"].includes(scope)','["all","rda","1a","1b","1c","06p"].includes(scope)')
 once('if(scope!=="all"&&scope!==g)continue;','if(scope!=="all"&&scope!=="rda"&&scope!==g)continue;')
 once('scope==="all"||scope==="06p"?model','scope==="all"||scope==="rda"||scope==="06p"?model')
 once('const scope=["1a","1b","1c","06p"].includes(root.VAT_CURRENT_FORMAT)?root.VAT_CURRENT_FORMAT:"all";','const scope=root.VAT_CURRENT_FORMAT==="06p"?"06p":"rda";')
 once('download(result.bytes,"RDA_"+scope.toUpperCase()+"_"+day','download(result.bytes,(scope==="06p"?"SINBA_06P":"RDA_1A_1B_1C")+"_"+day')
 # Add package API (no alteration to winter generator or template).
 start=s.index('root.VATRDAxlsx={')
 s=s[:start]+'''async function generatePackage(templates,rows,patients,day,user,hPlan){
 const rda=await generate(templates.rda,M.plan(rows,patients,day),user,"rda"),sinba=await generate(templates.rda,M.plan(rows,patients,day),user,"06p"),winter=await generateWinter(templates.winter,winterPlan(rows,patients,day),user),h=await generateCold(templates.h,hPlan),zip=new root.JSZip();
 const review=x=>x.model.detail.some(e=>e.issues.length),missing=!user.unitName||!user.clues;
 const files=[["RDA_1A_1B_1C",rda.bytes,review(rda)||missing],["SINBA_06P",sinba.bytes,review(sinba)||missing],["Anexo_H",h,hPlan.issues.length>0||missing],["RDA_Invernal",winter.bytes,review(winter)||missing]];
 for(const [name,bytes,issues] of files)zip.file(name+"_"+day+(issues?"_REVISION":"")+".xlsx",bytes);
 zip.file("LEEME.txt",["VAT Profesional · "+day,"RDA 1A, 1B, 1C, 06-P e invernal: aplicaciones del vacunador autorizado.","Anexo H: contexto de termo de la unidad (seleccionado o predeterminado).","Revise las hojas Conciliación y los archivos marcados REVISION antes de entregar.",...(missing?["Falta nombre o CLUES de unidad."]:[]),...hPlan.issues].join("\\n"));
 return {bytes:await zip.generateAsync({type:"uint8array",compression:"DEFLATE"}),review:files.some(f=>f[2])};
}
'''+s[start:]
 once('root.VATRDAxlsx={generate,','root.VATRDAxlsx={generate,generatePackage,')
 once('function download(bytes,name){const url=URL.createObjectURL(new Blob([bytes],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}))','function download(bytes,name){const url=URL.createObjectURL(new Blob([bytes],{type:name.endsWith(".zip")?"application/zip":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}))')
 start=s.index('setInterval(()=>{inject();')
 s=s[:start]+'''function injectPackage(){
 const actions=document.querySelector(".vat55-actions");if(!actions||!root.VATOfficialFinal?.reportAllowed?.()||document.getElementById("vatFormatPackage"))return;
 const b=document.createElement("button");b.id="vatFormatPackage";b.className="btn primary";b.type="button";b.textContent="Descargar paquete de formatos (ZIP)";
 b.onclick=async()=>{if(b.disabled)return;b.disabled=true;const old=b.textContent;b.textContent="Generando paquete…";try{
  const f=root.VATOfficialFinal,day=document.getElementById("vatFormatDate")?.value||root.isoToday?.();
  if(!f.reportAllowed())throw Error("No hay sesión de unidad autorizada.");
  if(f.ambiguousRows(day,true).length)throw Error("Existen aplicaciones sin unidad o vacunador confirmado. Revisa la atribución.");
  const u=root.VATIdentity.current(),uid=f.unitId(),cfg=(root.data.coldChainConfigs||[]).find(c=>String(c.unitId)===uid)||{},i=cfg.identity||cfg.unitIdentity||{},user={name:u.name||u.fullName||"",unitName:u.unitName||i.unitName||cfg.unitName||"",clues:u.clues||i.clues||"",institutionName:u.institutionName||i.institutionName||"",stateName:u.stateName||i.stateName||"",jurisdictionName:u.jurisdictionName||i.jurisdictionName||"",municipalityName:u.municipalityName||i.municipalityName||"",localityName:u.localityName||i.localityName||""};
  const rows=JSON.parse(JSON.stringify(f.appRows(day,true))),patients=JSON.parse(JSON.stringify(root.data.patients||[])),hPlan=f.coldWorkbookPlan("h");
  if(hPlan.day!==day)throw Error("La fecha del Anexo H no coincide con la fecha de RDA.");
  const load=async path=>{const r=await fetch("assets/templates/"+path);if(!r.ok)throw Error("Plantilla no disponible: "+path);return r.arrayBuffer()};
  const [rda,winter,h]=await Promise.all([load("rda_1a_1b_1c_06p_combinado.xlsx"),load("rda_invernal_2026_2027.xlsx"),load("anexo_h.xlsx")]);
  const result=await generatePackage({rda,winter,h},rows,patients,day,user,hPlan);
  const now=root.VATIdentity.current();if(!f.reportAllowed()||uid!==f.unitId()||JSON.stringify(now)!==JSON.stringify(u))throw Error("La sesión cambió durante la exportación.");
  download(result.bytes,"VAT_Formatos_"+day+(result.review?"_REVISION":"")+".zip");
 }catch(e){alert("No fue posible generar el paquete: "+e.message)}finally{b.disabled=false;b.textContent=old}};
 actions.append(b)
}
'''+s[start:]
 once('inject();injectCold();injectWinter();','inject();injectCold();injectWinter();injectPackage();')
 once("if(b)b.style.display=['h','g','winter','paloteo'].includes(root.VAT_CURRENT_FORMAT)?'none':''","if(b){b.style.display=['h','g','winter','paloteo'].includes(root.VAT_CURRENT_FORMAT)?'none':'';if(!b.disabled)b.textContent=root.VAT_CURRENT_FORMAT==='06p'?'Descargar 06-P (anverso y reverso)':'Descargar RDA 1A, 1B y 1C juntos'}")
 p.write_text(s)
