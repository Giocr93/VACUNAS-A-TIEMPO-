"""PVU 2026 review guard. Candidate only; not a complete clinical protocol."""
from pathlib import Path
MODULES=('module-72-vat-v1931651-clinical-safety-gate.js','module-39-vat-v19304k-hepb-clinical.js','module-02-vat-v165-script.js')
def patch(out):
 p=Path(out)/'js/modules';f=p/MODULES[0];s=f.read_text()
 a=s.index('function hepBProduct(');b=s.index('function expectedSite(',a)
 s=s[:a]+"""function hepBProduct(lot){const code=String(lot?.productCode||'').toUpperCase();return code==='HEPB_20'?'20':code==='HEPB_PED'?'PED':''}
function hepBDoseInfo(lot,patient,date,row){
 if(family(lot?.family||lot?.vaccine)!=='hepatitis-b')return null;
 const product=hepBProduct(lot),m=ageMonths(patient,date),age=daysBetween(patient?.birth,date);
 const reject=reason=>({allowed:false,volumeMl:null,mcg:null,units:1,label:'Revisión clínica necesaria',reason});
 if(!validDay(patient?.birth)||!validDay(date)||m==null||m<0||!Number.isFinite(age)||age<0)return reject('Confirma fecha de nacimiento y aplicación.');
 if(!product)return reject('Confirma el código y la presentación del lote; no se deducen por el nombre.');
 const neonatal=age<=7;
 if(m<132&&!neonatal)return reject('Hepatitis B monovalente fuera de la ventana neonatal habitual: requiere resolver indicación especial conforme al protocolo institucional. No sustituye hexavalente.');
 if(neonatal&&doseNum(row?.dose)===0)return reject('La dosis cero requiere protocolo neonatal específico; no se autoriza por edad o peso aislados.');
 const checked=row?.row?.querySelector?.('.vat-hepb-review-confirm'),reviewKey=[patient?.id,date,lot.id,row?.dose].join('|');
 if(m<216&&(!checked?.checked||checked.dataset?.reviewKey!==reviewKey))return reject('Revisa la indicación, antecedentes y condiciones especiales en captura manual antes de continuar.');
 const mcg=neonatal||product==='PED'?10:20;
 const declared=Number(lot.doseUnitMl||0),half=declared===.5||(!declared&&Number(lot.dosesPerVial)===20);
 if(product==='20'&&mcg===10&&!half)return reject('Concilia el inventario como unidades de 0.5 mL antes de consumir media dosis.');
 if(product==='20'&&declared&&declared!==.5&&declared!==1)return reject('Unidad de inventario no válida.');
 return {allowed:true,volumeMl:mcg===10?.5:1,mcg,units:product==='20'&&mcg===20&&half?2:1,label:(mcg===10?'0.5 mL = 10 µg':'1 mL = 20 µg')+' · presentación confirmada'};
}
"""+s[b:]
 assert s.count('hepBDoseInfo(lot,patient,row.date)')==2
 s=s.replace('hepBDoseInfo(lot,patient,row.date)','hepBDoseInfo(lot,patient,row.date,row)')
 s=s.replace('expectedSite,vialRequired,gate,save:saveAtomic','expectedSite,vialRequired,hepBDoseInfo,gate,save:saveAtomic')
 f.write_text(s)
 f=p/MODULES[1];s=f.read_text();a=s.index('function rule(');b=s.index('function patient(',a)
 s=s[:a]+"""function rule(x,birth,date){if(!isHepB(x))return null;return {allowed:false,label:'Hepatitis B: revisar indicación y presentación; la edad menor de 18 años no determina por sí sola la dosis.',reason:''}}
"""+s[b:]
 a=s.index('if(lot&&isHepB(lot)){');b=s.index('if(lot&&Number(lot.dosesPerVial',a)
 s=s[:a]+"""if(lot&&isHepB(lot)){
 const stamp=[p?.id,date,lot.id,row.querySelector('.m65-dose')?.value].join('|');
 let check=row.querySelector('.vat-hepb-review-confirm');
 if(check&&check.dataset.reviewKey!==stamp){check.remove();check=null}
 if(!check){check=document.createElement('input');check.type='checkbox';check.className='vat-hepb-review-confirm';check.dataset.reviewKey=stamp}
 const d=document.createElement('label');d.className='vat-hepb-rule notice';d.style.display='block';d.append(check,document.createTextNode(' Confirmé indicación, antecedentes (incluida hexavalente) y, si corresponde, condiciones neonatales/riesgos. Captura manual; los casos especiales necesitan revisión de protocolo.'));
 help.appendChild(d);
 }else{row.querySelector('.vat-hepb-review-confirm')?.remove()}
"""+s[b:]
 # Preserve the review input across rendering; reset on patient/date/lot/dose changes.
 s=s.replace("help.querySelectorAll('.vat-hepb-rule,.vat-vial-rule').forEach(x=>x.remove());","const savedReview=row.querySelector('.vat-hepb-review-confirm');if(savedReview)row.appendChild(savedReview);help.querySelectorAll('.vat-hepb-rule,.vat-vial-rule').forEach(x=>x.remove());")
 f.write_text(s)
 f=p/MODULES[2];s=f.read_text();a=s.index(" else if(f==='hepatitis-b'){");b=s.index('\n',a)
 s=s[:a]+""" else if(f==='hepatitis-b'){route='Intramuscular';site=m!=null&&m<18?'Muslo anterolateral izquierdo':'Región deltoidea derecha';volume='Según presentación e indicación verificadas (PVU 2026)'}"""+s[b:]
 f.write_text(s)
