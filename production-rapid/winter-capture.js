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
function make(row, f, lotId, d){
 let el=row.querySelector('.vat-winter-fields');if(el&&el.dataset.family!==f){el.remove();el=null}
 if(!el){
 el=document.createElement('div');el.className='vat-winter-fields';el.style.cssText='grid-column:1/-1;border:1px solid var(--border,#ccd5dd);border-radius:10px;padding:10px;margin:8px 0;display:grid;gap:8px';el.dataset.family=f;
 const option=(v,t=v)=>new Option(t,v);
 const label=(t,control)=>{const l=document.createElement('label');l.style.cssText='display:grid;gap:4px';l.append(document.createTextNode(t),control);el.append(l)};
 const s=document.createElement('select');s.className='winter-primary';s.append(option('','Selecciona grupo principal'),option(general,'Población general / sin factores de riesgo'),...risks.map(r=>option(r)),option(unknown));label('Grupo de riesgo para paloteo (uno principal)',s);
 const details=document.createElement('details');const sum=document.createElement('summary');sum.textContent='Otros factores de riesgo (opcional)';details.append(sum);for(const r of risks){const l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.value=r;c.className='winter-extra';l.style.cssText='display:block;margin:4px 0';l.append(c,document.createTextNode(' '+r));details.append(l)}el.append(details);
 const b=document.createElement('div');b.className='winter-brand';el.append(b);
 const v=document.createElement('input');v.type='number';v.min='0.01';v.max='10';v.step='0.01';v.inputMode='decimal';v.placeholder='mL realmente aplicados';v.className='winter-volume';label('Volumen aplicado (mL; verificar presentación)',v);v.parentElement.style.display=f==='COVID'?'grid':'none';b.hidden=f!=='COVID';
 const dd=document.createElement('select');dd.className='winter-dose';dd.append(option('','Sin clasificación adicional'),option('1','Primera'),option('2','Segunda'),option('A','Anual / refuerzo'));label('Clasificación documental para el RDA',dd);
 row.append(el);
 }
 const label=el.querySelector('.winter-brand'),lot=(root.data?.inventory||[]).find(l=>String(l.id)===String(lotId));const txt='Marca del lote: '+brand(lot);if(label.textContent!==txt)label.textContent=txt;
 if(el.dataset.lot!==String(lotId)){el.querySelector('.winter-volume').value='';el.dataset.lot=String(lotId)}
 el.querySelector('.winter-dose').parentElement.style.display=dose(d)?'none':'grid';
 el.hidden=false;
}
function scan(){for(const row of document.querySelectorAll('.vat-v166-item,.vat-v165-row')){
 if(row.dataset.vatSource==='quick')continue;
 const quick=row.classList.contains('vat-v166-item'),f=family(quick?row.dataset.vaccine:get(row,'.m65-vaccine')),mode=get(row,quick?'.v166-mode':'.m65-mode')||'current',lot=get(row,quick?'.v166-lot':'.m65-lot'),d=quick?row.dataset.dose:get(row,'.m65-dose');
 if(f&&mode==='current')make(row,f,lot,d);else row.querySelector('.vat-winter-fields')?.remove();
 }}
function read(row,lot){const f=family(row.vaccine);if(!f||row.mode!=='current')return null;
 const src=row.row?.dataset.vatSource==='quick'?[...document.querySelectorAll('.vat-v166-item')].find(i=>key(i)===row.row.dataset.vatQuickKey):row.row,el=src?.querySelector('.vat-winter-fields');
 const primary=el?.querySelector('.winter-primary')?.value||'',extra=[...(el?.querySelectorAll('.winter-extra:checked')||[])].map(c=>c.value),volume=Number(el?.querySelector('.winter-volume')?.value),d=dose(row.dose)||dose(src?.dataset.vaccine?src.dataset.dose:'')||el?.querySelector('.winter-dose')?.value||'',errors=[];
 if(!primary)errors.push(row.vaccine+': selecciona grupo principal para paloteo.');
 if(primary===general&&extra.length)errors.push(row.vaccine+': el grupo sin factores no puede coexistir con otros factores.');
 if(f==='COVID'&&(!Number.isFinite(volume)||volume<=0||volume>10))errors.push(row.vaccine+': registra el volumen realmente aplicado en mL.');
 return {f,primary,groups:[...new Set([primary,...extra].filter(Boolean))],brand:f==='COVID'?brand(lot):'',volume:f==='COVID'?volume:null,dose:d,errors};
}
function screening(w){if(!w)return{};return {winterPrimary:w.primary,winterRiskGroups:w.groups,winterBrand:w.brand,winterDose:w.dose,winterVolumeMl:w.volume,...(risks.includes(w.primary)?{reportGroup:w.primary,...(w.f==='COVID'?{covidRisk:w.primary}:{})}:{})}}
root.VATWinterCapture={family,brand,dose,risks,general,unknown,read,screening,scan};
if(typeof document!=='undefined'){let pending=false;const schedule=()=>{if(pending)return;pending=true;setTimeout(()=>{pending=false;scan()},50)};document.addEventListener('change',schedule,true);new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});schedule()}
})(typeof window!=='undefined'?window:globalThis);
