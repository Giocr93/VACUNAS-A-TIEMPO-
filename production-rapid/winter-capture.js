(function(root){
'use strict';
const norm=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const family=x=>/covid|spikevax|comirnaty|sars cov/.test(norm(x))?'COVID':/influ/.test(norm(x))?'FLU':'';
const risks=['Embarazo','Personal de salud','VIH','Diabetes mellitus','Obesidad mórbida','Cardiopatías','EPOC','Asma','Cáncer','Enfermedades cardiacas congénitas','Consumo prolongado de salicilatos','Insuficiencia renal','Inmunosupresión adquirida','Hipertensión arterial','Discapacidad','Fibrosis quística','Otro grupo'];
const general='Sin factores de riesgo', unknown='No documentado';
const brand=lot=>{const codes=[lot?.vaccine,lot?.name,lot?.productName,lot?.manufacturer,lot?.brand,lot?.laboratory,lot?.lab,lot?.presentation,lot?.productCode].filter(Boolean),n=norm(codes.join(' ')),p=/pfizer|comirnaty|biontech/.test(n),m=/moderna|spikevax/.test(n);return p&&m?'Marca contradictoria':p?'Pfizer':m?'Moderna':codes.length?'Otra / no identificada':'No identificada'};
const dose=x=>{let n=norm(x);return /primera|^1$|^1a$|dosis 1/.test(n)?'1':/segunda|^2$|^2a$|dosis 2/.test(n)?'2':/anual|revacunacion|refuerzo/.test(n)?'A':''};
const key=i=>String(i.dataset.index??'')+'|'+norm(i.dataset.vaccine)+'|'+norm(i.dataset.dose);
const get=(row,sel)=>row.querySelector(sel)?.value||'';
function ageGroup(f,p,date){const birth=p?.birth;if(!/^\d{4}-\d{2}-\d{2}$/.test(birth||'')||!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||birth>date)return '';const b=new Date(birth+'T12:00:00'),t=new Date(date+'T12:00:00');if(!Number.isFinite(+b)||!Number.isFinite(+t))return '';const m=(t.getFullYear()-b.getFullYear())*12+t.getMonth()-b.getMonth()-(t.getDate()<b.getDate()?1:0);return f==='FLU'&&m>=6&&m<60?'6 a 59 meses':m>=720?'60 y más':''}
// CENSIA 2025-2026, cuadros 4 y 5. Only the exact identified formulations
// are eligible for automation; never infer from brand alone or from a historical dose.
const ruleSource='CENSIA-2025-2026-C4-C5-LP8.1';
const validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
function covidDose(lot,p,date){
 const n=norm(lot?.presentation),b=brand(lot),mod=/^spikevax lp 8 1(?: unidades de 0 25 ml)?$/.test(n),pf=/^comirnaty lp 8 1$/.test(n);
 if(!mod&&!pf)return {known:false,volume:null,units:1};
 const result={known:true,volume:null,units:1,source:ruleSource,product:mod?'Spikevax LP.8.1':'Comirnaty LP.8.1',error:''};
 if((mod&&b!=='Moderna')||(pf&&b!=='Pfizer'))return {...result,error:'La marca y la presentación del lote no coinciden.'};
 const birth=p?.birth;
 if(!validDate(birth)||!validDate(date)||birth>date)return {...result,error:'Verifica la fecha de nacimiento y aplicación antes de calcular el volumen.'};
 const [y,m,d]=birth.split('-').map(Number),[Y,M,D]=date.split('-').map(Number),months=(Y-y)*12+M-m-(D<d?1:0);
 if(months<(mod?6:144))return {...result,error:'La edad no corresponde a la presentación indicada de COVID-19.'};
 const volume=mod&&months<144?0.25:mod?0.5:0.3;
 if(mod&&Number(lot?.doseUnitMl)!==0.25)return {...result,volume,error:'Reconcilia primero la existencia de este lote Moderna en unidades de 0.25 mL; no se convertirán existencias automáticamente.'};
 const units=mod?volume/0.25:1;if(mod&&Number(lot?.dosesPerVial)<units)return {...result,volume,units,error:'El volumen de la dosis supera el contenido declarado de un frasco.'};return {...result,volume,units};
}
function make(row, f, lotId, d,auto,p,date){
 let el=row.querySelector('.vat-winter-fields');if(el&&el.dataset.family!==f){el.remove();el=null}
 if(!el){
 el=document.createElement('div');el.className='vat-winter-fields';el.style.cssText='grid-column:1/-1;border:1px solid var(--border,#ccd5dd);border-radius:10px;padding:10px;margin:8px 0;display:grid;gap:8px';el.dataset.family=f;
 const option=(v,t=v)=>new Option(t,v);
 const label=(t,control)=>{const l=document.createElement('label');l.style.cssText='display:grid;gap:4px';l.append(document.createTextNode(t),control);el.append(l)};
 const s=document.createElement('select');s.className='winter-primary';s.append(option('','Selecciona grupo de riesgo'),option(general,'Población general / sin factores de riesgo'),...risks.map(r=>option(r)),option(unknown));label('Grupo de riesgo',s);
 const b=document.createElement('div');b.className='winter-brand';el.append(b);
 const v=document.createElement('input');v.type='number';v.min='0.01';v.max='10';v.step='0.01';v.inputMode='decimal';v.placeholder='mL realmente aplicados';v.className='winter-volume';label('Volumen aplicado (mL; verificar presentación)',v);v.parentElement.style.display=f==='COVID'?'grid':'none';b.hidden=f!=='COVID';
 const dd=document.createElement('select');dd.className='winter-dose';dd.append(option('','Sin clasificación adicional'),option('1','Primera'),option('2','Segunda'),option('A','Anual / refuerzo'));label('Clasificación documental para el RDA',dd);
 row.append(el);
 }
 const label=el.querySelector('.winter-brand'),lot=(root.data?.inventory||[]).find(l=>String(l.id)===String(lotId));const txt='Marca del lote: '+brand(lot);if(label.textContent!==txt)label.textContent=txt;
 const v=el.querySelector('.winter-volume'),r=f==='COVID'?covidDose(lot,p,date):{known:false};
 const signature=[lotId,p?.id,p?.birth,date,lot?.brand,lot?.presentation,lot?.doseUnitMl].join('|');
 if(el.dataset.signature!==signature){v.value='';el.dataset.signature=signature}
 v.readOnly=!!r.known;v.parentElement.style.display=f==='COVID'&&lot&&!r.known?'grid':'none';
 if(r.known){v.value=r.volume??'';v.title=r.error||'Calculado por presentación y edad en la fecha de aplicación';}
 else v.title='Presentación no validada: verifica la etiqueta y captura el volumen real.';
 const message=f==='COVID'?(r.known?((r.volume!=null?'Volumen automático según '+r.product+': '+r.volume+' mL. ':'')+(r.error||'')):lot?'El lote no tiene una presentación identificada. Verifica la etiqueta y configura la marca y presentación en Inventario para calcular automáticamente en todas las capturas.':'Selecciona el lote para calcular el volumen.'):'';let status=el.querySelector('.winter-volume-status');if(!status){status=document.createElement('small');status.className='winter-volume-status';el.append(status)}if(status.textContent!==message)status.textContent=message;
 el.querySelector('.winter-primary').parentElement.style.display=auto?'none':'grid';el.querySelector('.winter-dose').parentElement.style.display=dose(d)||(f==='FLU'&&auto==='60 y más')?'none':'grid';
 el.hidden=false;
}
function scan(){for(const row of document.querySelectorAll('.vat-v166-item,.vat-v165-row')){
 if(row.dataset.vatSource==='quick')continue;
 const quick=row.classList.contains('vat-v166-item'),f=family(quick?row.dataset.vaccine:get(row,'.m65-vaccine')),mode=get(row,quick?'.v166-mode':'.m65-mode')||'current',lot=get(row,quick?'.v166-lot':'.m65-lot'),d=quick?row.dataset.dose:get(row,'.m65-dose');
 const p=(root.data?.patients||[]).find(p=>String(p.id)===String(document.getElementById('vatV165Patient')?.value));const date=get(row,quick?'.v166-date':'.m65-date');if(f&&mode==='current')make(row,f,lot,d,ageGroup(f,p,date),p,date);else row.querySelector('.vat-winter-fields')?.remove();
 }}
function read(row,lot,p){const f=family(row.vaccine);if(!f||row.mode!=='current')return null;
 const src=row.row?.dataset.vatSource==='quick'?[...document.querySelectorAll('.vat-v166-item')].find(i=>key(i)===row.row.dataset.vatQuickKey):row.row,el=src?.querySelector('.vat-winter-fields');
 const automatic=ageGroup(f,p,row.date),primary=automatic||el?.querySelector('.winter-primary')?.value||'',extra=[],rule=f==='COVID'?covidDose(lot,p,row.date):{known:false},volume=rule.known?rule.volume:Number(el?.querySelector('.winter-volume')?.value),d=dose(row.dose)||dose(src?.dataset.vaccine?src.dataset.dose:'')||(f==='FLU'&&automatic==='60 y más'?'A':'')||el?.querySelector('.winter-dose')?.value||'',errors=[];
 if(!primary||(f==='FLU'&&!automatic&&primary===general))errors.push(row.vaccine+': selecciona grupo de riesgo para paloteo.');
 if(primary===general&&extra.length)errors.push(row.vaccine+': el grupo sin factores no puede coexistir con otros factores.');
 if(rule.error)errors.push(row.vaccine+': '+rule.error);
 if(f==='COVID'&&(!Number.isFinite(volume)||volume<=0||volume>10))errors.push(row.vaccine+': registra el volumen realmente aplicado en mL.');
 return {f,primary,groups:[...new Set([primary,...extra].filter(Boolean))],brand:f==='COVID'?brand(lot):'',volume:f==='COVID'?volume:null,volumeRule:rule.known?rule.source:'',dose:d,errors};
}
function screening(w){if(!w)return{};return {winterPrimary:w.primary,winterRiskGroups:w.groups,winterBrand:w.brand,winterDose:w.dose,winterVolumeMl:w.volume,winterVolumeRule:w.volumeRule||null,...(risks.includes(w.primary)?{reportGroup:w.primary,...(w.f==='COVID'?{covidRisk:w.primary}:{})}:{})}}
root.VATWinterCapture={family,brand,dose,risks,general,unknown,ageGroup,covidDose,read,screening,scan};
if(typeof document!=='undefined'){let pending=false;const schedule=()=>{if(pending)return;pending=true;setTimeout(()=>{pending=false;scan()},50)};document.addEventListener('change',schedule,true);new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});schedule()}
})(typeof window!=='undefined'?window:globalThis);
