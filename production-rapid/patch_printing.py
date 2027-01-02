from pathlib import Path
NEW='module-121-vat-workbook-print.js'
UI='module-122-vat-print-workflow.js'
def patch(out):
 p=Path(out)/'js/modules'
 for dest,src in [(NEW,'print-workbook.js'),(UI,'print-workflow.js')]:
  (p/dest).write_text(Path(__file__).with_name(src).read_text())
 f=p/'module-112-vat-rda-xlsx.js';s=f.read_text()
 # JSZip decodes XML to Unicode; remove BOM/encoding declaration before DOMParser.
 old='const parse=s=>{const d=new DOMParser().parseFromString(s,"application/xml");if(d.getElementsByTagName("parsererror").length)throw Error("XML de plantilla inválido");return d}'
 new=r'const parse=(s,part="formato")=>{const clean=String(s).replace(/^\uFEFF/,"").replace(/^<\?xml[^?]*\?>\s*/i,"");const d=new DOMParser().parseFromString(clean,"application/xml");if(d.documentElement?.localName==="parsererror"||d.getElementsByTagName("parsererror").length)throw Error("XML de plantilla inválido ("+part+")");return d}'
 assert old in s
 s=s.replace(old,new).replace('parse(await z.file(p).async("string"))','parse(await z.file(p).async("string"),p)').replace("parse(await z.file(p).async('string'))","parse(await z.file(p).async('string'),p)")
 # Residential geographic keys: one character per actual white cell; never infer AGEB from the unit.
 geo=Path(__file__).with_name('rda-residence.js').read_text()
 s=s.replace('function patientPage(doc,g,items,offset,user,restyle){',geo+'\nfunction patientPage(doc,g,items,offset,user,restyle){',1)
 a=s.index('  if(p.addressState)cell(');b=s.index('  if(a&&M.dates(',a)
 s=s[:a]+"""  const residence=rdaResidence(p,user),geo=residence.codes,names=residence.names;
  names.forEach((name,i)=>{if(name){const ref=(a?"T":"S")+(r+i);cell(ref,name);restyle(cells.get(ref),"geo")}});
  geo.forEach((code,i)=>{for(let j=0;j<code.length;j++){const ref=M.col(M.colNum(a?"P":"O")+j)+(r+i);cell(ref,code[j],{skipMerged:true});restyle(cells.get(ref),"geo")}});
"""+s[b:]
 s=s.replace('root.VATRDAxlsx={printSource,','root.VATRDAxlsx={printSource,') # export added below
 # Preserve a single alignment node in cloned styles, including the Node test DOM.
 s=s.replace('let a=one(copy,S,"alignment");if(!a)', 'let a=Array.from(copy.children).find(e=>String(e.localName||e.local||"")==="alignment");if(!a)')
 # Source 06-P logos have a zero-sized anchor; restore the actual embedded asset in the header.
 s=s.replace('else for(const mark of marks)append06Tally(d,doc,mark.ref,mark.total,source);','''else {const X="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing";const anchor=one(d,X,"oneCellAnchor"),ext=one(anchor,X,"ext"),from=one(anchor,X,"from"),column=all(doc,S,"col").find(c=>+c.getAttribute("min")===1);if(ext&&+ext.getAttribute("cx")===0){const width=Math.floor((+column?.getAttribute("width")||20)*7+5)-8;ext.setAttribute("cx",String(width*9525));ext.setAttribute("cy",String(Math.round(width*76/591*9525)));const xx=one(from,X,"colOff"),yy=one(from,X,"rowOff");if(xx)xx.textContent=String(4*9525);if(yy)yy.textContent=String(5*9525)}for(const mark of marks)append06Tally(d,doc,mark.ref,mark.total,source);}''')
 # User and scope match existing download functions. No external rendering.
 idx=s.index('root.VATRDAxlsx={')
 s=s[:idx]+Path(__file__).with_name('print-source.js').read_text()+'\n'+s[idx:]
 s=s.replace('root.VATRDAxlsx={resguardoPlan,','root.VATRDAxlsx={rdaResidence,printSource,buildPrintWorkbook,resguardoPlan,')
 f.write_text(s)
 f=p/'module-61-vat-v193155-official-formats-final.js';s=f.read_text()
 s=s.replace("if(!['h','g'].includes(window.VAT_CURRENT_FORMAT)){alert('Para el RDA, descarga el Excel generado y revisa la conciliación; la vista preliminar no está habilitada para impresión oficial.');return}","if(!['h','g'].includes(window.VAT_CURRENT_FORMAT)){window.VATPrintWorkflow?.print(savePdf);return}")
 s=s.replace('Vista preliminar. Para RDA, verifica la hoja de conciliación del Excel. Descarga los Excel llenos. RDA invernal separado; los anexos por edad se paginan automáticamente.','Consulta las aplicaciones y abre la vista previa de impresión. Los Excel siguen disponibles para exportar. Los anexos por edad se paginan automáticamente.')
 s=s.replace('<button class="btn secondary" onclick="vatPrintOfficialFormat()">','<button id="vatOpenPrintPreview" class="btn secondary" onclick="VATPrintWorkflow.preview()">Ver vista previa</button><button class="btn primary" onclick="vatPrintOfficialFormat()">')
 s=s.replace("window.vatSaveOfficialFormatPdf=()=>{alert('Se abrirá el diálogo de impresión. Elige “Guardar como PDF” o “PDF”.');printSelected(true)};","window.vatSaveOfficialFormatPdf=()=>{printSelected(true)};")
 anchor="b.classList.toggle('secondary',!active)});}"
 assert anchor in s
 s=s.replace(anchor,"b.classList.toggle('secondary',!active)});window.VATPrintWorkflow?.onRendered(key,el);}",1)
 s=s.replace("el.textContent='Unidad o sesión no autorizada.';return","el.textContent='Unidad o sesión no autorizada.';window.VATPrintWorkflow?.clear();return")
 # H/G already render an official image and native temperature graph; print precisely that sheet.
 start=s.index(" const preview=document.getElementById('vatFormatPreview');if(!preview)return;",s.index('function printSelected'))
 end=s.index('\n}',start)
 s=s[:start]+""" const preview=document.getElementById('vatFormatPreview');if(!preview)return;
 const key=window.VAT_CURRENT_FORMAT,source=preview.querySelector('.vat55-sheet');if(!source)return;
 const snapshot=source.outerHTML,scope=unitId(),actor=curUser().id;
 if(preview.querySelector('.notice')&&!confirm('El formato tiene observaciones. Confirma que las revisaste antes de imprimir.'))return;
 window.VATPrintWorkflow?.printCold(source,key,savePdf,()=>reportAllowed()&&unitId()===scope&&curUser().id===actor&&window.VAT_CURRENT_FORMAT===key&&source.isConnected&&source.outerHTML===snapshot);"""+s[end:]
 f.write_text(s)
