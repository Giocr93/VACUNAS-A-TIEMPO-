from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import base64,hashlib,re,xml.etree.ElementTree as ET
DIR=Path(__file__).parent
TEMPLATE='assets/templates/vale_resguardo.xlsx'
def patch(out):
 def asset(name):
  d=DIR/'resguardo-template';raw=base64.b64decode(''.join(p.read_text() for p in sorted(d.glob(name+'*.b64'))));assert hashlib.sha256(raw).hexdigest()==(d/(name+'.sha256')).read_text().strip();return raw
 (out/TEMPLATE).write_bytes(asset('vale'))
 target=out/'assets/templates/rda_1a_1b_1c_06p_combinado.xlsx'
 with ZipFile(target) as z: files={p:z.read(p) for p in z.namelist()}
 logo=asset('logo')
 for n,m in [(1,'image.jpg'),(2,'image2.jpg'),(3,'image3.jpg')]:
  files['xl/media/'+m]=logo;p=f'xl/drawings/drawing{n}.xml'
  # Preserve original header position and dimensions; use actual cropped image, no Office-specific crop/effects.
  files[p]=re.sub(rb'<a:srcRect[^>]*/>',b'<a:srcRect/>',files[p])
  # Image must print; remove office extension that can suppress the image.
  files[p]=re.sub(rb'<a:extLst>.*?</a:extLst>',b'',files[p],flags=re.S)
 with ZipFile(target,'w',ZIP_DEFLATED) as z:
  for p,v in files.items():z.writestr(p,v)
 p=out/'js/modules/module-112-vat-rda-xlsx.js';s=p.read_text()
 s=s.replace('root.VATRDAxlsx={generate,','root.VATRDAxlsx={resguardoPlan,currentResguardo,generateResguardo,generate,',1)
 s=s.replace('root.VATRDAxlsx={',(DIR/'resguardo.js').read_text()+'\nroot.VATRDAxlsx={',1)
 s=s.replace('injectPackage();const b=','injectPackage();injectResguardo();const b=',1)
 s=s.replace("g=sc.winterPrimary||'',groups=sc.winterRiskGroups||[],d=winterDose(v)","g=sc.winterPrimary||((a?.months>=6&&a?.months<60&&f==='FLU')?'6 a 59 meses':a?.years>=60?'60 y más':''),groups=sc.winterRiskGroups||[],d=winterDose(v)",1)
 s=s.replace("if(!risks.recorded)entry.issues.push('Grupo de riesgo no documentado; revisar antes de entregar');","if(!risks.recorded&&!(f==='FLU'&&a.months>=6&&a.months<60)&&a.years<60)entry.issues.push('Grupo de riesgo no documentado; revisar antes de entregar');",1)

 p.write_text(s)
 p=out/'js/modules/module-111-vat-rda-model.js';s=p.read_text()
 a=s.index('function report06Choices(');b=s.index('function map06(',a)
 s=s[:a]+'''function report06Choices(v,a){
 const f=family(v.vaccine),w=root.VATWinterCapture,sc=v.screening||{};
 if(!a)return [];
 if(f==="HA"&&a.months!==18&&!(a.years>=2&&a.years<=4)&&!tagged(v,"RIESGO")&&category(v)!=="POBLACION GENERAL")return ["Población en riesgo","Población general","No documentado"];
 if(!["FLU","COVID"].includes(f)||!w)return [];
 if(f==="FLU"&&a.months>=6&&a.months<60||a.years>=60)return [];
 if(f==="COVID"&&a.months>=6&&a.months<60)return [];
 const current=sc.winterPrimary||sc.covidRisk||sc.reportGroup;
 if(current&&current!==w.unknown&&current!==w.general&&norm(current)!=="POBLACION EN RIESGO")return [];
 return [...w.risks,...(f==="COVID"?["Población en riesgo",w.general]:[]),w.unknown];
}
'''+s[b:]
 # Explicitly exclude "sin factores de riesgo" as positive HA.
 s=s.replace('else if(tagged(v,"RIESGO"))return front(66,"D")','else if(tagged(v,"RIESGO")&&!/SIN FACTORES|NO DOCUMENTADO/.test(category(v)))return front(66,"D")',1)
 p.write_text(s)
 p=out/'js/modules/module-61-vat-v193155-official-formats-final.js';s=p.read_text();a=s.index(' const report06Draft=');b=s.index('function svgSheet(',a)
 s=s[:a]+''' function appRows(d=dateSel(),own=true){const unit=unitId();if(!reportAllowed())return [];return (window.data?.vaccinations||[]).filter(v=>String(v.date||'').slice(0,10)===d&&appliedHere(v)&&applicationUnit(v)===unit&&(!own||belongs(v)))}
 window.vat06SetDraft=function(select){
 if(!reportAllowed()||!select.value)return;const d=dateSel(),id=select.dataset.reportKey,rows=appRows(d,true).filter(v=>String(v._syncId||v.recordId||v.id||"")===id);
 if(rows.length!==1){alert("No se identificó una aplicación única.");return}
 const v=rows[0],p=pFor(v),M=window.VATRDAmodel,a=M.age(p?.birth,d),choices=M.report06Choices(v,a),choice=select.value;if(!choices.includes(choice))return;
 if(!confirm("¿Confirmas que el grupo "+choice+" está documentado? Se guardará en la aplicación original sin alterar la vacuna, dosis ni inventario.")){select.value="";return}
 const before=v.screening||{},history=v.reportClassificationHistory||[],u=curUser(),f=M.family(v.vaccine),sc={...before,reportGroup:choice};
 if(f!=="HA"){sc.winterPrimary=choice;sc.winterRiskGroups=[choice];if(f==="COVID")sc.covidRisk=choice}
 const prevTime=v.updatedAt,prevScreen=v.screening,prevHistory=v.reportClassificationHistory;
 const at=new Date().toISOString();v.screening=sc;v.updatedAt=at;v.reportClassificationHistory=[...history,{at,actorId:u.id||u.userId||u.cloudAuthId||"",actorName:u.name||u.fullName||"",before:{reportGroup:before.reportGroup||"",winterPrimary:before.winterPrimary||"",winterRiskGroups:before.winterRiskGroups||[],covidRisk:before.covidRisk||""},after:choice,source:"Corrección documental 06-P"}];
 try{if(window.save?.()===false)throw Error("No se pudo guardar");const saved=JSON.parse(localStorage.getItem("vat_v1_data")||"{}").vaccinations?.find(x=>String(x._syncId||x.recordId||x.id||"")===id);if(saved?.screening?.reportGroup!==choice||saved?.reportClassificationHistory?.at(-1)?.at!==at)throw Error("No se pudo comprobar el guardado local");window.VATRecordSync?.captureChanges?.();alert("Grupo guardado en la aplicación original. La sincronización con nube sigue el flujo habitual de VAT.");render("06p")}
 catch(e){v.screening=prevScreen;v.reportClassificationHistory=prevHistory;v.updatedAt=prevTime;alert(e.message);select.value=""}
 };
'''+s[b:]
 s=s.replace('La elección se usa en este reporte durante la sesión y no modifica el expediente ni el inventario.','La confirmación guarda el grupo en la aplicación original y deja historial de corrección. No cambia la dosis ni el inventario.')
 p.write_text(s)
 # Capture HA grouping through existing safety-gate metadata field.
 p=out/'js/modules/module-119-vat-winter-capture.js'
 if not p.exists():p=next((out/'js/modules').glob('*winter-capture*'))
 s=p.read_text();s=s.replace("const risks=[","const haFamily=x=>/hepatitis a|hep a/.test(norm(x))?'HA':'';\nconst risks=[",1)
 s=s.replace("const quick=row.classList.contains('vat-v166-item'),f=family(quick?row.dataset.vaccine:get(row,'.m65-vaccine')),","const quick=row.classList.contains('vat-v166-item'),name=quick?row.dataset.vaccine:get(row,'.m65-vaccine'),f=family(name)||haFamily(name),")
 s=s.replace("if(f&&mode==='current')make(row,f,lot,d,ageGroup(f,p,date),p,date);","if(f==='HA'&&mode==='current'){let el=row.querySelector('.vat-winter-fields');if(el?.dataset.family!=='HA'){el?.remove();el=document.createElement('label');el.className='vat-winter-fields';el.dataset.family='HA';el.style.cssText='grid-column:1/-1';el.textContent='Grupo documental hepatitis A';const s=document.createElement('select');s.className='winter-primary';for(const x of ['No documentado','Población general','Población en riesgo'])s.add(new Option(x,x));el.append(s);row.append(el)}}else if(f&&mode==='current')make(row,f,lot,d,ageGroup(f,p,date),p,date);")
 s=s.replace("const f=family(row.vaccine);","const f=family(row.vaccine)||haFamily(row.vaccine);",1)
 s=s.replace("const automatic=ageGroup(f,p,row.date),","if(f==='HA')return {f,primary:el?.querySelector('.winter-primary')?.value||unknown,errors:[]};\n const automatic=ageGroup(f,p,row.date),")
 s=s.replace("if(!w)return{};return","if(!w)return{};if(w.f==='HA')return {reportGroup:w.primary};return",1)
 p.write_text(s)
