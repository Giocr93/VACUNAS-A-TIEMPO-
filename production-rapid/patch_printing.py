from pathlib import Path
NEW='module-121-vat-workbook-print.js'
UI='module-122-vat-print-workflow.js'
def patch(out):
 p=Path(out)/'js/modules'
 for dest,src in [(NEW,'print-workbook.js'),(UI,'print-workflow.js')]:
  (p/dest).write_text(Path(__file__).with_name(src).read_text())
 f=p/'module-112-vat-rda-xlsx.js';s=f.read_text()
 # Preserve a single alignment node in cloned styles, including the Node test DOM.
 s=s.replace('let a=one(copy,S,"alignment");if(!a)', 'let a=Array.from(copy.children).find(e=>String(e.localName||e.local||"")==="alignment");if(!a)')
 # Source 06-P logos have a zero-sized anchor; restore the actual embedded asset in the header.
 s=s.replace('else for(const mark of marks)append06Tally(d,doc,mark.ref,mark.total,source);','''else {const X="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing";const anchor=one(d,X,"oneCellAnchor"),ext=one(anchor,X,"ext"),from=one(anchor,X,"from"),column=all(doc,S,"col").find(c=>+c.getAttribute("min")===1);if(ext&&+ext.getAttribute("cx")===0){const width=Math.floor((+column?.getAttribute("width")||20)*7+5)-8;ext.setAttribute("cx",String(width*9525));ext.setAttribute("cy",String(Math.round(width*76/591*9525)));const xx=one(from,X,"colOff"),yy=one(from,X,"rowOff");if(xx)xx.textContent=String(4*9525);if(yy)yy.textContent=String(5*9525)}for(const mark of marks)append06Tally(d,doc,mark.ref,mark.total,source);}''')
 # User and scope match existing download functions. No external rendering.
 idx=s.index('root.VATRDAxlsx={')
 s=s[:idx]+Path(__file__).with_name('print-source.js').read_text()+'\n'+s[idx:]
 s=s.replace('root.VATRDAxlsx={resguardoPlan,','root.VATRDAxlsx={printSource,buildPrintWorkbook,resguardoPlan,')
 f.write_text(s)
 f=p/'module-61-vat-v193155-official-formats-final.js';s=f.read_text()
 s=s.replace("if(!['h','g'].includes(window.VAT_CURRENT_FORMAT)){alert('Para el RDA, descarga el Excel generado y revisa la conciliación; la vista preliminar no está habilitada para impresión oficial.');return}","if(!['h','g'].includes(window.VAT_CURRENT_FORMAT)){window.VATPrintWorkflow?.print(savePdf);return}")
 s=s.replace('Vista preliminar. Para RDA, verifica la hoja de conciliación del Excel. Descarga los Excel llenos. RDA invernal separado; los anexos por edad se paginan automáticamente.','Consulta las aplicaciones y abre la vista previa de impresión. Los Excel siguen disponibles para exportar. Los anexos por edad se paginan automáticamente.')
 s=s.replace('<button class="btn secondary" onclick="vatPrintOfficialFormat()">','<button id="vatOpenPrintPreview" class="btn secondary" onclick="VATPrintWorkflow.preview()">Vista previa de impresión</button><button class="btn primary" onclick="vatPrintOfficialFormat()">')
 s=s.replace("window.vatSaveOfficialFormatPdf=()=>{alert('Se abrirá el diálogo de impresión. Elige “Guardar como PDF” o “PDF”.');printSelected(true)};","window.vatSaveOfficialFormatPdf=()=>{printSelected(true)};")
 # H/G already render an official image and native temperature graph; print precisely that sheet.
 start=s.index(" const preview=document.getElementById('vatFormatPreview');if(!preview)return;",s.index('function printSelected'))
 end=s.index('\n}',start)
 s=s[:start]+""" const preview=document.getElementById('vatFormatPreview');if(!preview)return;
 const key=window.VAT_CURRENT_FORMAT,source=preview.querySelector('.vat55-sheet');if(!source)return;
 const snapshot=source.outerHTML,scope=unitId(),copy=source.cloneNode(true);copy.querySelectorAll('img').forEach(img=>{img.src=new URL(img.getAttribute('src'),location.href).href});
 const title=key==='h'?'Anexo H':'Anexo G',paper=key==='h'?'letter':'A4',width=key==='h'?'8.1in':'200mm';
 if(preview.querySelector('.notice')&&!confirm('El formato tiene observaciones. Confirma que las revisaste antes de imprimir.'))return;
 const w=window.open('','_blank');if(!w){alert('Permite ventanas emergentes para imprimir.');return}
 w.document.open();w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${title}</title><style>@page{size:${paper} portrait;margin:0.2in}html,body{margin:0;padding:0;background:white;-webkit-print-color-adjust:exact;print-color-adjust:exact}.vat55-sheet{position:relative;width:${width};max-width:100%;height:auto;margin:0 auto;break-inside:avoid;overflow:hidden}.vat55-sheet img,.vat55-sheet svg{position:absolute;inset:0;width:100%;height:100%;display:block}</style></head><body>${copy.outerHTML}</body></html>`);w.document.close();
 const go=async()=>{try{await Promise.all([...w.document.images].map(img=>img.decode()));await w.document.fonts?.ready;if(!reportAllowed()||unitId()!==scope||window.VAT_CURRENT_FORMAT!==key||!source.isConnected||source.outerHTML!==snapshot){w.close();alert('El formato cambió; vuelve a abrir la vista previa.');return}w.focus();w.print()}catch(e){w.close();alert('No fue posible cargar la plantilla para imprimir.')}};setTimeout(go,0);"""+s[end:]
 f.write_text(s)
