"""VAT 2.3.4.50: stock views, current snapshot, presentation-specific winter capture."""
def patch(out):
 p=out/'js/modules/module-36-vat-v19303-inventory-editor.js';s=p.read_text()
 def once(a,b):
  nonlocal s
  assert s.count(a)==1,(a[:100],s.count(a));s=s.replace(a,b,1)
 once("'Comirnaty LP.8.1','Otra presentación", "'Comirnaty LP.8.1','Comirnaty XFG (12 años y más)','Comirnaty original/XBB.1.5 pediátrica naranja 10 mcg/0.2 mL (revisión de vigencia)','Otra presentación")
 once(' window.vatInventoryList=function(){migrate();const box=', ''' let stockView='active';
 function stockRows(history=false){const unit=String(window.VATUnitContext?.currentUnit?.()||'');return (data.inventory||[]).filter(x=>x&&typeof x==='object'&&!x.deleted&&!x._deleted&&(!x.unitId&&!x.unit_id||String(x.unitId||x.unit_id)===unit)&&(history?(x.active===false||Number(x.qty)<=0):x.active!==false&&Number(x.qty)>0))}
 window.VATInventoryStockRows=stockRows;
 window.vatInventorySetView=function(mode){stockView=mode==='history'?'history':'active';window.vatInventoryList()};
 window.vatInventoryList=function(){migrate();const box=''')
 once("const arr=data.inventory.filter(x=>x&&typeof x==='object').slice().sort", "const arr=stockRows(stockView==='history').slice().sort")
 once('box.innerHTML=arr.length?', '''const bar='<div class="vat-inv-actions" style="margin-bottom:12px"><button class="btn '+(stockView==='active'?'primary':'secondary')+'" onclick="vatInventorySetView(\'active\')">Existencias activas ('+stockRows(false).length+')</button><button class="btn '+(stockView==='history'?'primary':'secondary')+'" onclick="vatInventorySetView(\'history\')">Historial de lotes ('+stockRows(true).length+')</button></div>';box.innerHTML=bar+(arr.length?''')
 # fix JS inner quoting via double quotes encoded in Python replacement
 s=s.replace("onclick=\"vatInventorySetView('active')\"","onclick=\"vatInventorySetView(&quot;active&quot;)\"").replace("onclick=\"vatInventorySetView('history')\"","onclick=\"vatInventorySetView(&quot;history&quot;)\"")
 once(":'<p class=\"muted\">Sin lotes registrados.</p>'}",":'<p class=\"muted\">Sin lotes en esta vista.</p>')}")
 once('${data.inventory.length} lote(s)','${stockRows(false).length} lote(s) activo(s)')
 # Replace unsafe hard delete with archival; physical stock remains as observed until adjusted.
 once(' window.vatInventoryFamily=family;', ''' window.vatDeleteInventoryLot=function(id){const x=data.inventory.find(i=>String(i.id)===String(id));if(!x||x.active===false)return;if(Number(x.qty)>0&&!confirm('Este lote aún tiene existencia. Archivar lo retira de vacunación, pero conserva el saldo para revisión y el historial. ¿Continuar?'))return;const why=prompt('Motivo de archivo:','Lote agotado / fuera de uso');if(why===null||!clean(why))return;const before=snapshot(x);x.active=false;x.archivedAt=new Date().toISOString();x.archivedReason=clean(why);x.updatedAt=x.archivedAt;audit('Archivo de lote',x,before);if(typeof save==='function')save();window.vatInventoryList()};
 window.vatInventoryFamily=family;''')
 once('>Eliminar</button></td>','>Archivar</button></td>')
 once('window.inventory=function(){vatInventoryRender()};','window.inventory=function(){stockView=\'active\';vatInventoryRender()};')
 p.write_text(s)
 # Explicit family + exact dose selection, including numbers and ordinal shorthand.
 p=out/'js/modules/module-119-vat-winter-capture.js';s=p.read_text()
 a=s.index('const dose=x=>');b=s.index('const key=',a)
 s=s[:a]+'''const dose=x=>{let n=norm(x);return /\\bprimera\\b|\\bprimer\\b|^1(?:\\s?(?:a|ra|er|dosis))?$|\\bdosis 1(?:\\s|$)|\\b1(?:a|ra)? dosis\\b/.test(n)?'1':/\\bsegunda\\b|^2(?:\\s?(?:a|da|dosis))?$|\\bdosis 2(?:\\s|$)|\\b2(?:a|da)? dosis\\b/.test(n)?'2':/\\banual\\b|\\brevacunacion\\b|\\brefuerzo\\b|^r$/.test(n)?'A':''};
const selectedDose=(d,v)=>dose(d)||dose(v);
'''+s[b:]
 once("pf=/^comirnaty lp 8 1$/.test(n)","pf=/^comirnaty (?:lp 8 1|xfg(?: 12 anos y mas)?)$/.test(n),ped=/^comirnaty original xbb 1 5 pediatrica naranja 10 mcg 0 2 ml revision de vigencia$/.test(n)")
 once("if(!mod&&!pf)return {known:false,volume:null,units:1};","if(!mod&&!pf&&!ped)return {known:false,volume:null,units:1,error:'Confirma la formulación en Inventario una sola vez; no se calcula por marca sola.'};")
 once("source:ruleSource,product:mod?'Spikevax LP.8.1':'Comirnaty LP.8.1'","source:ped?'COFEPRIS-451M2023-V0-2024':pf&&n.includes('xfg')?'CENSIA-INVIERNO-2026-2027':ruleSource,product:mod?'Spikevax LP.8.1':ped?'Comirnaty pediátrica naranja':n.includes('xfg')?'Comirnaty XFG':'Comirnaty LP.8.1'")
 once("(pf&&b!=='Pfizer')","((pf||ped)&&b!=='Pfizer')")
 once("if(months<(mod?6:144))","if(ped){if(months<60||months>=144)return {...result,error:'Edad incompatible con presentación pediátrica naranja.'};return {...result,volume:0.2,error:'Presentación de ficha 2024; su aplicación actual no está confirmada en campaña 2026–2027. Verifica autorización y lineamiento vigente.'}}\n if(months<(mod?6:144))")
 once("v.parentElement.style.display=f==='COVID'&&lot&&!r.known?'grid':'none';","v.parentElement.style.display='none';")
 once("v.readOnly=!!r.known;","v.readOnly=true;")
 once("el.querySelector('.winter-dose').parentElement.style.display=dose(d)||(f==='FLU'&&auto==='60 y más')?'none':'grid';","el.querySelector('.winter-dose').parentElement.style.display=selectedDose(d,row.dataset.vaccine||get(row,'.m65-vaccine'))||(f==='FLU'&&auto==='60 y más')?'none':'grid';")
 once("d=dose(row.dose)||dose(src?.dataset.vaccine?src.dataset.dose:'')","d=selectedDose(src?.dataset.dose||row.dose,src?.dataset.vaccine||row.vaccine)||selectedDose(row.dose,row.vaccine)")
 once("volume=rule.known?rule.volume:Number(el?.querySelector('.winter-volume')?.value)","volume=rule.known?rule.volume:null")
 once("if(rule.error)errors.push(row.vaccine+': '+rule.error);","if(rule.error)errors.push(row.vaccine+': '+rule.error);\n if(!d)errors.push(row.vaccine+': confirma la clasificación de la dosis solo si no está especificada en la aplicación.');")
 once("if(f==='COVID'&&(!Number.isFinite(volume)||volume<=0||volume>10))errors.push(row.vaccine+': registra el volumen realmente aplicado en mL.');","if(f==='COVID'&&!rule.error&&(!Number.isFinite(volume)||volume<=0||volume>10))errors.push(row.vaccine+': no se pudo calcular el volumen; revisa la presentación.');")
 once("ageGroup,covidDose,read,","ageGroup,covidDose,selectedDose,read,")
 once("El lote no tiene una presentación identificada. Verifica la etiqueta y configura la marca y presentación en Inventario para calcular automáticamente en todas las capturas.","El lote requiere identificar su formulación según etiqueta en Inventario. Hazlo una sola vez; después el volumen será automático.")
 p.write_text(s)
 # Avoid stale or contradictory document classification; use same normalized selection.
 p=out/'js/modules/module-112-vat-rda-xlsx.js';s=p.read_text()
 a=s.index('function winterDose(v)');b=s.index('const winterRiskMap',a)
 s=s[:a]+'''function winterDose(v){const w=root.VATWinterCapture,d=w?.selectedDose?.(v.dose,v.vaccine);if(d)return d;const n=M.norm(v.dose),legacy=M.dose(v.dose);if(legacy==='1'||legacy==='2')return legacy;if(/\\bANUAL\\b/.test(n)||legacy==='R')return 'A';return ['1','2','A'].includes(v.screening?.winterDose)?v.screening.winterDose:''}
'''+s[b:]
 p.write_text(s)
