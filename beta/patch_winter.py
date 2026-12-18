"""Exact-anchor patch for the isolated winter campaign preview."""
from pathlib import Path
import shutil

def apply(out,html,replace):
    def edit(path,changes):
        f=out/path;s=f.read_text("utf-8")
        for old,new in changes:s=replace(s,old,new)
        f.write_text(s,"utf-8")
    edit("js/modules/module-36-vat-v19303-inventory-editor.js",[
      ("{code:'COVID19',name:'COVID-19',family:'covid-19',doses:1},","""{code:'COVID_XFG_PFIZER',name:'COVID-19 Comirnaty XFG (Pfizer/BioNTech)',family:'covid-19',doses:6,presentation:'Tapa gris oscuro · 6 dosis de 0.3 mL / 30 µg',doseUnitMl:0.3},
  {code:'COVID_LP81_MODERNA',name:'COVID-19 Spikevax LP.8.1 (Moderna)',family:'covid-19',doses:5,presentation:'Frasco 2.5 mL · 5 equivalentes de 0.5 mL / 50 µg',doseUnitMl:0.5},
  {code:'COVID19',name:'COVID-19 (otra presentación; requiere revisión)',family:'covid-19',doses:1},"""),
      ("doseUnitMl=productCode==='HEPB_20'?0.5:null,msg=", "doseUnitMl=productCode==='HEPB_20'?0.5:window.VATWinterProducts?.product({productCode})?.unitMl||null,msg="),
      ("!Number.isInteger(qty)||qty<0||!Number.isInteger(dosesPerVial)", "!window.VATWinterProducts.stockOK({productCode},qty)||!Number.isInteger(dosesPerVial)"),
      ("  if(entryDate>today())", """  const winter=window.VATWinterProducts.product({productCode});
  const previous=id!=null?data.inventory.find(i=>String(i.id)===String(id)):null;
  if(winter&&(dosesPerVial!==winter.doses||f!=='covid-19'||vaccine!==winter.name)){if(msg)msg.textContent='La presentación COVID debe conservar su nombre, familia y dosis por frasco definidos.';return}
  if(previous&&previous.productCode!==productCode&&(window.VATWinterProducts.product(previous)||winter)){if(msg)msg.textContent='No conviertas un lote existente a otra presentación COVID. Registra una entrada nueva verificada y concilia el anterior.';return}
  if(entryDate>today())"""),
      ("if(pol&&!preserve){pol.value=", "const winter=window.VATWinterProducts?.product({productCode:item.code});if(dpf)dpf.readOnly=!!winter;if(name)name.readOnly=!!winter;const qty=document.getElementById('iQty');if(qty)qty.step=item.code==='COVID_LP81_MODERNA'?'0.5':'1';if(winter){if(dpf)dpf.value=winter.doses;if(name)name.value=winter.name;const lab=document.getElementById('iLaboratory');if(lab&&!preserve)lab.value=winter.laboratory;}if(pol)pol.disabled=!!winter;if(winter&&pol)pol.value='auto';if(pol&&!preserve&&!winter){pol.value="),
      ("if(!Number.isInteger(qty)||qty<0){alert('Captura un número entero igual o mayor a cero.');return}", "if(!window.VATWinterProducts.stockOK(x,qty)){alert('Captura una existencia válida (Moderna: equivalentes de 0.5 mL, admite medios).');return}"),
      ("field('Existencia actual',", "field('Existencia actual (Moderna: equivalentes de 0.5 mL)',"),
    ])
    edit("js/modules/module-38-vat-v19304g-open-vials.js",[
      ("function policy(x){", """function policy(x){if(x&&/influenza/.test(norm(x.vaccine))&&Number(x.dosesPerVial)>1&&!["4h","6h"].includes(x.multidosePolicy))return {hours:672,label:"28 días · conservación y ficha técnica verificadas"};const winter=window.VATWinterProducts?.product(x);if(winter)return {hours:winter.hours,label:winter.name+' · '+winter.hours+' h desde primera punción · '+winter.temperature+' · proteger de luz solar directa'+(winter.sessionLimited?'':' · Puede continuar en la siguiente jornada si se mantuvo la conservación.')};"""),
      ("function effectiveEnd(v,x){", """function effectiveEnd(v,x){const winter=window.VATWinterProducts?.product(x);if(winter){if(v.productCode!==x.productCode)return new Date(0);return window.VATWinterProducts.end(v,x);}"""),
      ("&&(!effectiveEnd(v,x)||when<=effectiveEnd(v,x))", "&&(!window.VATWinterProducts?.product(x)||v.productCode===x.productCode)&&(!effectiveEnd(v,x)||when<effectiveEnd(v,x))"),
      ('<div id="vialManual" class="field"', '<div id="vatWinterSession" class="field" style="display:none"><label>Fin previsto de la jornada de vacunación</label><input name="sessionEnds" type="datetime-local"><small>El límite de uso será el primero entre el fin de jornada, la duración desde punción y la caducidad.</small></div><div id="vialManual" class="field"'),
      ("f.initial.value=Number(x&&x.dosesPerVial||1);", "f.initial.value=Number(x&&x.dosesPerVial||1);const winter=window.VATWinterProducts.product(x);f.initial.readOnly=!!winter;f.sessionEnds.disabled=!winter?.sessionLimited;f.sessionEnds.required=!!winter?.sessionLimited;o.querySelector('#vatWinterSession').style.display=winter?.sessionLimited?'block':'none';if(winter?.sessionLimited&&!f.sessionEnds.value){const prior=sessionStorage.getItem('vatWinterSessionEnd');if(prior&&new Date(prior)>new Date())f.sessionEnds.value=prior;}"),
      ("const initial=Number(f.initial.value);const committed=availableVials(x,localDate()).reduce", """const winter=window.VATWinterProducts.product(x);
       const opening=new Date(f.openedAt.value);if(!Number.isFinite(opening.getTime())||opening>new Date()){msg.textContent='Verifica la fecha y hora real de primera punción.';return}
       if(window.VATWinterProducts.covid(x)&&(!winter||Number(x.dosesPerVial)!==winter.doses||Number(x.doseUnitMl)!==winter.unitMl)){msg.textContent='Identifica primero la presentación COVID en inventario.';return}
       if(winter&&Number(f.initial.value)!==winter.doses){msg.textContent='La capacidad del frasco no es válida para esta presentación.';return}
       const sessionEnd=winter?.sessionLimited?new Date(f.sessionEnds.value):null;
       if(winter?.sessionLimited&&(!Number.isFinite(sessionEnd.getTime())||sessionEnd<=new Date()||sessionEnd<=opening)){msg.textContent='Registra el fin previsto de la jornada, posterior a la apertura y a la hora actual.';return}
       if(winter&&window.VATWinterProducts.end({openedAt:opening,sessionEndsAt:sessionEnd},x)<=new Date()){msg.textContent='El frasco ya excedió el límite de uso. No se puede abrir como vigente.';return}
       if(winter?.sessionLimited)sessionStorage.setItem('vatWinterSessionEnd',f.sessionEnds.value);
       const initial=Number(f.initial.value);const committed=data.openVials.filter(v=>String(v.inventoryId)===String(x.id)&&v.status==='open').reduce"""),
      ("if(initial<1)", "if(!Number.isInteger(initial)||initial<1||initial>Number(x.dosesPerVial||1))"),
      ("initialDoses:initial,remaining:initial,policyHours:p.hours", "initialDoses:initial,remaining:initial,productCode:x.productCode||'',doseUnitMl:winter?.unitMl||null,sessionEndsAt:sessionEnd?sessionEnd.toISOString():'',policyHours:p.hours"),
      ("const before=v.openedAt,p=policy(x),u=user();", """if(window.VATWinterProducts.product(x)&&when>new Date(v.openedAt)){msg.textContent='No se permite prolongar el límite de uso de este frasco COVID. Registra la incidencia.';return}const before=v.openedAt,p=policy(x),u=user();"""),
      ("f.openedAt.addEventListener('input',previewEnd);", "f.sessionEnds.addEventListener('input',previewEnd);f.sessionEnds.addEventListener('change',previewEnd);f.openedAt.addEventListener('input',previewEnd);"),
      ("effectiveEnd({openedAt:f.openedAt.value,policyHours:p.hours},x)", "effectiveEnd({openedAt:f.openedAt.value,policyHours:p.hours,productCode:x.productCode,sessionEndsAt:f.sessionEnds.value||null},x)"),
      ("if(p.hours==null||!f.openedAt.value)return;", "if(p.hours==null||!f.openedAt.value||(window.VATWinterProducts.product(x)?.sessionLimited&&!f.sessionEnds.value))return;"),
      ("if(end&&now>end)", "if(end&&now>=end)"),
      ("discardedDoses:remaining,reason:", "discardedDoses:remaining,doseUnitMl:v.doseUnitMl||null,discardedVolumeMl:v.doseUnitMl?remaining*v.doseUnitMl:null,reason:"),
    ])
    edit("js/modules/module-72-vat-v1931651-clinical-safety-gate.js",[
      ("const hb=family(row.vaccine)==='hepatitis-b'?hepBDoseInfo(lot,patient,row.date):null,units=hb?.units||1;", """const hb=family(row.vaccine)==='hepatitis-b'?hepBDoseInfo(lot,patient,row.date):null,covidInfo=family(row.vaccine)==='covid'?window.VATWinterProducts.dose(lot,patient,row.date):null,units=covidInfo?.units||hb?.units||1;if(family(row.vaccine)==='covid'&&row.date!==today())errors.push({code:'COVID_CURRENT_DATE',message:'Para una aplicación actual COVID utiliza la fecha de hoy; registra fechas anteriores como antecedente.'});if(family(row.vaccine)==='covid'&&!covidInfo?.allowed)errors.push({code:'COVID_PRESENTATION',message:covidInfo?.reason||'Identifica la presentación COVID del lote.'});"""),
      ("const hepB=lot&&family(row.vaccine)==='hepatitis-b'?hepBDoseInfo(lot,patient,row.date):null,units=hepB?.units||1;", """const hepB=lot&&family(row.vaccine)==='hepatitis-b'?hepBDoseInfo(lot,patient,row.date):null,covidInfo=lot&&family(row.vaccine)==='covid'?window.VATWinterProducts.dose(lot,patient,row.date):null,units=covidInfo?.units||hepB?.units||1;"""),
      (" const at=new Date((date||today())+'T12:00:00');"," if(window.VATWinterProducts?.covid(lot))return [];const at=new Date((date||today())+'T12:00:00');"),
      ("return{ok:errors.length===0,errors,warnings,vial,units,hepB};","""if(vial&&lot?.productCode==='COVID_LP81_MODERNA'){
  const verify=row.row?.querySelector?.('.vat-moderna-confirm');
  if(!verify?.checked||verify.value!==String(vial.id))errors.push({code:'MODERNA_STORAGE',message:'Verifica conservación continua de +2 a +25 °C y protección de luz solar directa desde la primera punción. Si no consta, no utilices el frasco.'});
 }
 return{ok:errors.length===0,errors,warnings,vial,units,hepB,covidInfo};"""),
      ("units=Math.max(1,Number(units||1));","units=Number(units);if(![0.5,1,2].includes(units))return{ok:false,error:'Unidad de consumo no válida.'};"),
      ("volumeMl:plan.result.hepB?.volumeMl||null","volumeMl:(plan.result.covidInfo||plan.result.hepB)?.volumeMl||null"),
      ("const hb=plan.result.hepB;const rec=", "const hb=plan.result.covidInfo||plan.result.hepB;const rec="),
      ("inventoryUnitsConsumed:plan.result.units||1,vialId:", "modernaStorageConfirmed:plan.result.vial&&lot?.productCode==='COVID_LP81_MODERNA'?true:undefined,productCode:plan.result.covidInfo?.productCode||lot?.productCode||'',inventoryUnitMl:lot?.doseUnitMl||null,inventoryUnitsConsumed:plan.result.units||1,vialId:"),
    ])
    edit("js/modules/module-02-vat-v165-script.js",[
      ("else if(f==='covid'){route='Intramuscular';site='Región deltoidea izquierda';volume='Según producto disponible'}","else if(f==='covid'){route='Intramuscular';site=m!=null&&m<19?'Muslo anterolateral izquierdo':'Región deltoidea izquierda';const info=window.VATWinterProducts?.dose(lot,p,date);volume=info?.allowed?info.label:'Verificar presentación COVID y edad'}"),
    ])
    edit("js/modules/module-54-vat-v193148-clinical-inventory-fixes.js",[
      ("&&Number(x.qty)>0&&(!x.expiry||x.expiry>=day)", "&&Number(x.qty)>0&&(!x.expiry||x.expiry>=day)&&(wanted!=='covid-19'||!!window.VATWinterProducts?.product(x))"),
    ])
    for filename in ("module-04-vat-v170-script.js","module-04-vat-v19291-clinical-strip.js"):
        edit("js/modules/"+filename,[
          (" if(/rotavirus|sabin|opv|poliomielitis oral/.test(n))return{site:", """ if(/covid/.test(n))return{site:months<19?'Muslo anterolateral izquierdo':'Región deltoidea izquierda',route:'Intramuscular',why:'Moderna en muslo izquierdo hasta los 18 meses y deltoides izquierdo desde los 19 meses. Para Pfizer selecciona el deltoides del brazo de menor uso.'};
 if(/rotavirus|sabin|opv|poliomielitis oral/.test(n))return{site:"""),
        ])
    # Isolated local preview must not await a disabled cloud client before navigation.
    edit("js/modules/module-97-vat-v2344-global-clinical-hydration.js",[
      ("async function hydrate(id,options={}){","async function hydrate(id,options={}){if(window.VATCloud?.configured?.()===false)return {ok:false,skipped:true,reason:'beta_local'};"),
    ])
    edit("js/modules/module-98-vat-v2347-consolidated-stability.js",[
      ("if(id==='vaccination'&&navigator.onLine){refreshColdChainAuthoritative(true)", "if(id==='vaccination'&&navigator.onLine&&window.VATCloud?.configured?.()!==false){refreshColdChainAuthoritative(true)"),
    ])
    # Require a deliberate regimen selection rather than assuming dose by <18/≥18.
    gate=out/"js/modules/module-72-vat-v1931651-clinical-safety-gate.js"
    g=gate.read_text("utf-8")
    start=g.index("function hepBDoseInfo(");end=g.index("\n",start)
    old=g[start:end]
    g=replace(g,old,"""function hepBDoseInfo(lot,patient,date,row){if(family(lot?.family||lot?.vaccine)!=='hepatitis-b')return null;const product=hepBProduct(lot),m=ageMonths(patient,date),regimen=row?.row?.querySelector?.('.vat-hepb-regimen')?.value||'';const reject=reason=>({allowed:false,volumeMl:null,mcg:null,units:1,label:'Verificar esquema Hepatitis B',reason});if(m==null)return reject('Confirma la fecha de nacimiento antes de calcular la dosis.');if(m>=132&&!['20','10'].includes(regimen))return reject('Selecciona el esquema indicado: 2 dosis de 20 µg o 3 dosis de 10 µg. Revisa antecedentes y riesgos.');const mcg=m<132?10:Number(regimen);if(product==='PED')return mcg===10?{allowed:true,volumeMl:.5,mcg:10,units:1,label:'0.5 mL = 10 µg · presentación anterior',regimen}:reject('La presentación anterior de 10 µg no corresponde al esquema seleccionado de 20 µg.');if(product!=='20')return reject('Identifica la presentación del lote.');const unit=Number(lot.doseUnitMl||0),half=unit===.5||(!unit&&Number(lot.dosesPerVial)===20);if(!half)return reject('Concilia el lote como equivalentes de 0.5 mL antes de descontar dosis.');return {allowed:true,volumeMl:mcg/20,mcg,units:mcg/10,label:(mcg/20)+' mL = '+mcg+' µg · frasco de 20 µg/mL',regimen};}""")
    g=g.replace("hepBDoseInfo(lot,patient,row.date)","hepBDoseInfo(lot,patient,row.date,row)")
    g=replace(g," if(f==='bcg'){"," if(f==='hepatitis-b'&&ageMonths(patient,row.date)<132&&!row.row?.querySelector?.('.vat-hepb-neonatal-review')?.checked)errors.push({code:'HEPB_NEONATAL_REVIEW',message:'Confirma indicación clínica para Hepatitis B monovalente antes de los 11 años (peso, edad gestacional, exposición materna y antecedentes). No aplicar como refuerzo rutinario de hexavalente.'});\n if(f==='bcg'){")
    g=replace(g,"inventoryUnitsConsumed:plan.result.units||1,vialId:","hepbRegimen:plan.result.hepB?.regimen||undefined,hepbNeonatalReviewed:x.row?.querySelector?.('.vat-hepb-neonatal-review')?.checked||undefined,inventoryUnitsConsumed:plan.result.units||1,vialId:")
    gate.write_text(g,"utf-8")
    capture=out/"js/modules/module-02-vat-v165-script.js"
    c=capture.read_text("utf-8")
    start=c.index(" else if(f==='hepatitis-b'){");end=c.index("\n",start)
    c=replace(c,c[start:end]," else if(f==='hepatitis-b'){route='Intramuscular';site=m!=null&&m<18?'Muslo anterolateral izquierdo':'Región deltoidea derecha';volume=m==null?'Confirmar edad':m<132?'0.5 mL = 10 µg · confirmar indicación':'Según esquema confirmado: 10 o 20 µg'}")
    capture.write_text(c,"utf-8")
    # Remove the older contradictory age-based hint; the reviewed selector is rendered by BETA UI.
    oldhb=out/"js/modules/module-39-vat-v19304k-hepb-clinical.js"
    a=oldhb.read_text("utf-8")
    a=replace(a,"if(lot&&isHepB(lot)){const r=rule(lot,p&&p.birth,date),d=document.createElement('div');","if(false&&lot&&isHepB(lot)){const r=rule(lot,p&&p.birth,date),d=document.createElement('div');")
    oldhb.write_text(a,"utf-8")
    unified=out/"js/modules/module-95-vat-v2340-unified-clinical-capture.js"
    u=unified.read_text("utf-8")
    u=replace(u," const w=item.querySelector('.vat-beta-bcg-weight');"," for(const key of ['vat-hepb-regimen','vat-hepb-neonatal-review']){row.querySelectorAll('.'+key).forEach(el=>el.remove());const original=item.querySelector('.'+key);if(original){const copy=original.cloneNode(true);copy.value=original.value;copy.checked=original.checked;row.append(copy);}}\n const w=item.querySelector('.vat-beta-bcg-weight');")
    unified.write_text(u,"utf-8")
    quick=out/"js/modules/module-03-vat-v166-script.js"
    q=quick.read_text("utf-8")
    q=replace(q,"items=[...basics,...special];","items=[...basics,...special].filter(x=>!(x.vaccine==='Hepatitis B'&&x.dose==='Revisión de esquema'));")
    quick.write_text(q,"utf-8")

    shutil.copyfile(Path("beta/winter-products.js"),out/"beta-winter-products.js")
    html=replace(html,"beta-clinical-ui.js?v=13","beta-clinical-ui.js?v=14")
    return replace(html,'<script src="beta-clinical-timing.js?v=2"></script>','<script src="beta-winter-products.js?v=2"></script><script src="beta-clinical-timing.js?v=4"></script>')

