"""QA-only UX fixes. No schema or patient data migrations."""
from pathlib import Path
CHANGED=('module-36-vat-v19303-inventory-editor.js','module-54-vat-v193148-clinical-inventory-fixes.js','module-38-vat-v19304g-open-vials.js')
def once(s,a,b):
 assert s.count(a)==1,(a[:100],s.count(a))
 return s.replace(a,b,1)
def patch(out):
 mods=out/'js/modules'
 p=mods/CHANGED[0];s=p.read_text()
 s=once(s,"laboratory:clean(x.laboratory||x.lab)","brand:clean(x.brand),laboratory:clean(x.laboratory||x.lab)")
 s=once(s,"laboratory:x.laboratory||''","brand:x.brand||'',laboratory:x.laboratory||''")
 a=s.index("  ${field('Biológico / producto'");b=s.index("  ${field('Lote'",a)
 s=s[:a]+'''  ${field('Biológico',`<select id="iProductCode" onchange="vatInventoryProductChanged()">${catalogOptions(v.productCode)}</select>`)}
  ${field('Marca / nombre comercial (opcional)',`<input id="iBrand" value="${esc(v.brand)}" placeholder="Ej. Moderna, Pfizer">`)}
  <div class="field" id="iOtherWrap" hidden><label>Nombre del biológico</label><input id="iVac" value="${esc(v.vaccine)}"></div><input type="hidden" id="iFamily" value="${esc(v.family)}">
'''+s[b:]
 s=once(s,".vat-inv-wide{grid-column:1/-1}",".vat-inv-wide{grid-column:1/-1}.vat-inv-form [hidden]{display:none!important}")
 s=once(s,"<div class=\"vat-inv-form\">","<div class=\"vat-inv-form\" data-editing=\"${editing?'1':'0'}\">")
 s=once(s,"${field('Existencia actual',`<input id=\"iQty\" type=\"number\" min=\"0\" step=\"1\" value=\"${Number.isFinite(v.qty)?v.qty:''}\">`)}","<input type=\"hidden\" id=\"iQty\" value=\"${Number.isFinite(v.qty)?v.qty:''}\">")
 s=once(s,"${field('Presentación',`<input id=\"iPresentation\" value=\"${esc(v.presentation)}\" placeholder=\"Ej. jeringa prellenada 0.5 mL\">`)}","${field('Presentación',`<select id=\"iPresentation\">${presentationOptions(v.presentation)}</select>`)}")
 s=once(s," function field(label,html,wide)",''' function presentationOptions(current){const list=[...new Set(['',...BIOLOGICS.map(x=>x.presentation).filter(Boolean),'Frasco unidosis','Jeringa prellenada','Vial unidosis','Frasco multidosis','Frasco liofilizado','Otra presentación (verificar etiqueta)',current].filter(x=>x!==undefined))];return list.map(x=>`<option value="${esc(x)}" ${x===current?'selected':''}>${esc(x||'Selecciona según etiqueta')}</option>`).join('')}
 function field(label,html,wide)''')
 s=once(s,"${field('Total calculado',", "${field('Dosis de esta entrada',")
 s=once(s,'placeholder="Frascos × dosis">`)}','placeholder="Frascos × dosis">`)}<div class="field vat-inv-wide"><label>Existencia del biológico (antes → después)</label><output id="iProjectedStock" aria-live="polite"></output></div>')
 s=once(s,"qty=Number(get('iQty')?.value),laboratory=","qty=Number(get('iQty')?.value),brand=clean(get('iBrand')?.value),laboratory=")
 s=once(s,"if(!vaccine||!lot||!expiry||!entryDate","if((id==null&&(!Number.isInteger(vialCount)||vialCount<1||!presentation))||!vaccine||!lot||!expiry||!entryDate")
 s=s.replace('qty,laboratory,presentation,dosesPerVial','qty,brand,laboratory,presentation,dosesPerVial')
 s=once(s,"if(duplicate){if(msg)msg.innerHTML=", "if(duplicate&&id==null&&duplicate.active!==false&&active&&catalogCode(duplicate)===productCode&&norm(duplicate.brand)===norm(brand)&&norm(duplicate.laboratory)===norm(laboratory)&&norm(duplicate.presentation)===norm(presentation)&&Number(duplicate.dosesPerVial)===dosesPerVial&&(duplicate.storageLevel||'local')===storageLevel&&Number.isFinite(Number(duplicate.qty))){if(!confirm('Ya existe este lote con la misma presentación. ¿Registrar '+qty+' dosis adicionales?'))return;const before=snapshot(duplicate);duplicate.qty=Number(duplicate.qty)+qty;duplicate.vialCount=Number(duplicate.vialCount||0)+vialCount;duplicate.updatedAt=new Date().toISOString();audit('Surtimiento adicional confirmado',duplicate,before);save();vatInventoryRender();return}if(duplicate){if(msg)msg.innerHTML=")
 s=once(s,"if(!preserve||!clean(name?.value))name.value=item.name;if(fam)fam.value=item.family;","if(!preserve||!clean(name?.value))name.value=item.name;if(fam)fam.value=item.family;const other=document.getElementById('iOtherWrap');if(other)other.hidden=item.code!=='OTHER';")
 s=once(s,"if(presentation&&item.presentation&&(!preserve||!clean(presentation.value)))presentation.value=item.presentation;","if(presentation&&(!preserve||!clean(presentation.value)))presentation.value=item.presentation||'';")
 s=once(s,"if(t)t.value=v&&d?v*d:''","""if(t)t.value=v&&d?v*d:'';const form=t?.closest('.vat-inv-form'),qty=document.getElementById('iQty'),editing=form?.dataset.editing==='1',code=document.getElementById('iProductCode')?.value,out=document.getElementById('iProjectedStock');if(!editing&&qty)qty.value=v*d;const prior=(data.inventory||[]).filter(x=>x.active!==false&&catalogCode(x)===code).reduce((sum,x)=>sum+Math.max(0,Number(x.qty)||0),0);if(out)out.textContent=editing?'Existencia del lote: '+qty.value+' · Ajustar existencia desde el listado.':prior+' → '+(prior+v*d)+' dosis ('+v*d+' nuevas)'""")
 s=once(s,"esc(x.laboratory||'Laboratorio no registrado')","esc([x.brand,x.laboratory].filter(Boolean).join(' · ')||'Laboratorio no registrado')")
 p.write_text(s)
 p=mods/CHANGED[1];s=p.read_text()
 s=once(s,"if(/covid|sars/.test(n))","if(/covid|sars|spikevax|comirnaty/.test(n))")
 s=s.replace('${esc(x.vaccine)} · ${esc(x.lot)}','${esc(x.vaccine)}${x.brand?\' · \'+esc(x.brand):\'\'} · ${esc(x.lot)}')
 p.write_text(s)
 p=mods/CHANGED[2];s=p.read_text()
 # Added in same screen; existing modal, existing safeguards.
 s+='''\n(function(){let pending=false;function scan(){pending=false;for(const row of document.querySelectorAll('.vat-v166-item,.vat-v165-row')){if(row.dataset.vatSource==='quick')continue;const quick=row.classList.contains('vat-v166-item'),sel=row.querySelector(quick?'.v166-lot':'.m65-lot'),mode=row.querySelector(quick?'.v166-mode':'.m65-mode')?.value,lot=(window.data?.inventory||[]).find(x=>String(x.id)===sel?.value),old=row.querySelector('.vat-inline-open-vial');const choice=row.querySelector('.vat-qa-vial-choice');if(!sel||mode!=='current'||!lot||Number(lot.dosesPerVial||1)<=1){old?.remove();choice?.remove();continue}const date=row.querySelector(quick?'.v166-date':'.m65-date')?.value,list=window.VATOpenVials?.availableVials(lot,date)||[];let b=old;if(!b){b=document.createElement('button');b.type='button';b.className='btn secondary vat-inline-open-vial';b.style.cssText='background:#fff2bf;color:#654600;margin-top:5px';b.onclick=()=>{const selected=(window.data?.inventory||[]).find(x=>String(x.id)===sel.value);if(selected&&Number(selected.dosesPerVial)>1)window.VATOpenVials?.open(selected.id)};sel.after(b)}const label=list.length?'Abrir otro frasco':'Abrir frasco';if(b.textContent!==label)b.textContent=label;if(list.length<2){choice?.remove();continue}let wrap=choice;if(!wrap){wrap=document.createElement('label');wrap.className='vat-qa-vial-choice';wrap.style.display='grid';wrap.append(document.createTextNode('Frasco físico en uso'));const c=document.createElement('select');c.className='vat-safety-vial';wrap.append(c);b.after(wrap)}const c=wrap.querySelector('select'),signature=String(lot.id)+'|'+list.map(v=>String(v.id)+':'+v.remaining).join('|');if(c.dataset.signature!==signature){const prior=c.value;c.replaceChildren(new Option('Selecciona frasco',''),...list.map(v=>new Option((v.physicalCode||v.id)+' · '+v.remaining+' dosis',String(v.id))));if(list.some(v=>String(v.id)===prior))c.value=prior;c.dataset.signature=signature}}}function schedule(){if(!pending){pending=true;setTimeout(scan,40)}}document.addEventListener('change',schedule,true);new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});schedule()})();\n'''
 p.write_text(s)
 p=mods/'module-111-vat-rda-model.js';s=p.read_text()
 s=once(s,'let g=group(a);const cm=','let g=group(a);entry.reportGroup=g;const cm=')
 s=once(s,'else if(lot&&inv.length===1&&Number(inv[0].dosesPerVial)===1)g.unitDoses++;','else if(lot&&(Number(v.dosesPerVialAtApplication)===1||(!v.dosesPerVialAtApplication&&inv.length>0&&inv.every(x=>Number(x.dosesPerVial)===1))))g.unitDoses++;')
 p.write_text(s)
 p=mods/'module-72-vat-v1931651-clinical-safety-gate.js';s=p.read_text()
 s=once(s,"const chosen=row.row?.querySelector?.('.vat-safety-vial, .vat-open-vial-select')?.value||'';","const src=row.row?.dataset.vatSource==='quick'?[...document.querySelectorAll('.vat-v166-item')].find(i=>String(i.dataset.index??'')+'|'+norm(i.dataset.vaccine)+'|'+norm(i.dataset.dose)===row.row.dataset.vatQuickKey):row.row;const chosen=src?.querySelector('.vat-safety-vial')?.value||src?.querySelector('.vat-open-vial-select')?.value||'';")
 s=once(s,"productCode:lot?.productCode||'',presentation:","productCode:lot?.productCode||'',dosesPerVialAtApplication:lot?Number(lot.dosesPerVial)||null:null,brand:lot?.brand||'',presentation:")
 s=once(s,"if(/covid/.test(n))return'covid'","if(/covid|spikevax|comirnaty/.test(n))return'covid'")
 # preserve explicit brand requirement (unknown brand is not accepted as a named product)
 s=once(s,"if(!same(lot.vaccine,row.vaccine))","if(!same(lot.vaccine,row.vaccine)||(family(row.vaccine)==='covid'&&/pfizer|moderna|spikevax|comirnaty/.test(norm(row.vaccine))&&window.VATWinterCapture?.brand({vaccine:row.vaccine})!==window.VATWinterCapture?.brand(lot)))")
 p.write_text(s)
 p=mods/'module-112-vat-rda-xlsx.js';s=p.read_text()
 s=once(s,'function patientPage(doc,g,items,offset,user){const {cell}=prepareSheet(doc)','function patientPage(doc,g,items,offset,user,restyle){const {cell,cells}=prepareSheet(doc)')
 s=once(s,'for(const [c,val] of Object.entries(fields))if(val!=null&&val!=="")cell(c+r,val);','for(const [c,val] of Object.entries(fields))if(val!=null&&val!==""){cell(c+r,val);if(c===(a?"K":"J"))restyle(cells.get(c+r),"vertical");if(c===(a?"C":g==="1b"?"C":"B"))restyle(cells.get(c+r),"name")}')
 s=once(s,'if(c)cell(c+r,vals[i])','if(c){cell(c+r,vals[i]);restyle(cells.get(c+r),"vertical")}')
 s=once(s,'async function generate(template,model,user){','async function generate(template,model,user,scope="all"){if(!["all","1a","1b","1c","06p"].includes(scope))throw Error("Formato no válido");')
 s=once(s,' const sheetTemplates={},drawings={},sheetRels={},drawRels={};',''' const styles=await get("xl/styles.xml"),xfs=one(styles,S,"cellXfs"),fonts=one(styles,S,"fonts"),styleCache=new Map();
 function restyle(c,kind){if(!c)return;const orig=+c.getAttribute("s")||0,key=orig+"|"+kind;if(!styleCache.has(key)){const copy=xfs.children[orig].cloneNode(true);let a=one(copy,S,"alignment");if(!a){a=make(styles,S,"x:alignment");copy.append(a)}a.setAttribute("horizontal","center");a.setAttribute("vertical","center");a.setAttribute("textRotation",kind==="vertical"?"90":"0");a.setAttribute("shrinkToFit","1");copy.setAttribute("applyAlignment","1");if(kind==="name"){const f=fonts.children[+copy.getAttribute("fontId")||0].cloneNode(true),sz=one(f,S,"sz");if(sz)sz.setAttribute("val","18");copy.setAttribute("fontId",String(fonts.children.length));copy.setAttribute("applyFont","1");fonts.append(f);fonts.setAttribute("count",String(fonts.children.length))}styleCache.set(key,xfs.children.length);xfs.append(copy);xfs.setAttribute("count",String(xfs.children.length))}c.setAttribute("s",String(styleCache.get(key)))}
 const sheetTemplates={},drawings={},sheetRels={},drawRels={};''')
 s=once(s,' for(const e of Array.from(sheets.children))',' for(const path of Object.keys(z.files))if(/^xl\/(worksheets\/(?:_rels\/)?sheet\d+\.xml(?:\.rels)?|drawings\/(?:_rels\/)?drawing\d+\.xml(?:\.rels)?)$/.test(path))z.remove(path);\n for(const e of Array.from(sheets.children))')
 s=once(s,'for(const g of ["1a","1b","1c"]){','for(const g of ["1a","1b","1c"]){if(scope!=="all"&&scope!==g)continue;')
 s=once(s,'patientPage(doc,g,items.slice(offset,offset+m.capacity),offset,user);','patientPage(doc,g,items.slice(offset,offset+m.capacity),offset,user,restyle);')
 s=once(s,'for(const n of [4,5]){const doc=','for(const n of [4,5]){if(scope!=="all"&&scope!=="06p")continue;const doc=')
 s=once(s,'add("Conciliación",auditSheet(model,user),"$A$1:$I$"+(model.detail.length+3),null);','const auditModel=scope==="all"||scope==="06p"?model:{...model,detail:model.detail.filter(e=>e.reportGroup===scope)};add("Conciliación",auditSheet(auditModel,user),"$A$1:$I$"+(auditModel.detail.length+3),null);')
 s=once(s,'z.file("xl/workbook.xml",xml(wb));z.file("xl/_rels/workbook.xml.rels",xml(rels));','z.file("xl/styles.xml",xml(styles));z.file("xl/workbook.xml",xml(wb));z.file("xl/_rels/workbook.xml.rels",xml(rels));')
 s=once(s,'const result=await generate(await response.arrayBuffer(),model,user);','const scope=["1a","1b","1c","06p"].includes(root.VAT_CURRENT_FORMAT)?root.VAT_CURRENT_FORMAT:"all";const result=await generate(await response.arrayBuffer(),model,user,scope);')
 s=once(s,'download(result.bytes,"RDA_"+day','download(result.bytes,"RDA_"+scope.toUpperCase()+"_"+day')
 p.write_text(s)
