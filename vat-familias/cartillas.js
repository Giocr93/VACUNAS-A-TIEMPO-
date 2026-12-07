/* VAT Familias · Cartillas por etapa de vida
   Adaptación del generador visual usado por Vacunas a Tiempo.
*/
(function(){
'use strict';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function ageYears(p){if(!p?.birth)return null;const b=new Date(String(p.birth).slice(0,10)+'T12:00:00'),n=new Date();if(Number.isNaN(b.getTime()))return null;let y=n.getFullYear()-b.getFullYear();if(n.getMonth()<b.getMonth()||(n.getMonth()===b.getMonth()&&n.getDate()<b.getDate()))y--;return y}
function stage(p){const y=ageYears(p),s=norm(p?.sex),female=/femen|mujer|female|^f$/.test(s);if(y===null)return'unknown';if(y<=9)return'child';if(y<=19)return'adolescent';if(y<=59)return female?'woman':'man';return'older'}
function vaccineKey(v){const n=norm(v);if(/bcg|tuberculosis/.test(n))return'bcg';if(/hexaval|pentaval/.test(n))return'hexa';if(/hepatitis b|hep b|hepb/.test(n))return'hepb';if(/hepatitis a|hep a|hepa/.test(n))return'hepa';if(/rotavirus/.test(n))return'rota';if(/neumoc|pneumo|pcv/.test(n))return'pneumo';if(/srp|triple viral/.test(n))return'srp';if(/(^| )sr( |$)|doble viral/.test(n))return'sr';if(/meningoc/.test(n))return'meningo';if(/influenza|gripe/.test(n))return'flu';if(/covid|sars/.test(n))return'covid';if(/varicela/.test(n))return'varicela';if(/tdpa|t dap/.test(n))return'tdpa';if(/(^| )td( |$)|toxoide tetanico difterico/.test(n))return'td';if(/dpt|dpa?t/.test(n))return'dpt';if(/vph|papiloma/.test(n))return'vph';if(/vsr|sincitial/.test(n))return'vsr';if(/zoster/.test(n))return'zoster';return n}
function doseIndex(v){const n=norm(v);if(/dosis 0|cero/.test(n))return 0;if(/unica/.test(n))return 0;if(/primera|1ra|1a|dosis 1/.test(n))return 1;if(/segunda|2da|2a|dosis 2/.test(n))return 2;if(/tercera|3ra|3a|dosis 3/.test(n))return 3;if(/cuarta|4ta|4a|dosis 4/.test(n))return 4;if(/refuerzo/.test(n))return 9;return null}
function apps(p){return Array.isArray(p?.__portalVaccinations)?p.__portalVaccinations:[]}
function originClass(a){if(!a)return'';if(a.source==='familia'||a.verification_status==='capturado_familia'||a.verification_status==='pendiente_verificacion'||a.verification_status==='requiere_aclaracion')return'family-pending';if(a.source==='familia_verificada'||a.verification_status==='verificado')return'family-verified';return'unit-record'}
function findApp(p,aliases,dose,single=false,occurrence=0){
 const keys=(Array.isArray(aliases)?aliases:[aliases]).map(vaccineKey);
 const list=apps(p).filter(a=>keys.includes(vaccineKey(a.vaccine||a.name))).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
 if(!list.length)return null;if(single)return list.at(-1);
 const want=doseIndex(dose);
 if(want!==null){const exact=list.filter(a=>doseIndex(a.dose)===want);if(exact.length)return exact.at(-1);if(want===1){const u=list.filter(a=>doseIndex(a.dose)===0);if(u.length)return u.at(-1)}return null}
 return list[occurrence]||list.at(-1)||null;
}
function val(a,key){return a?'<span class="cart-record '+originClass(a)+'">'+esc(a[key]||'')+'</span>':''}
function row(p,aliases,label,when,opt={}){const a=findApp(p,aliases,opt.key||label,!!opt.single,opt.occurrence||0);return '<tr><td class="cart-dose">'+esc(label)+'</td><td class="cart-age">'+when+'</td><td class="cart-write">'+val(a,'date')+'</td><td class="cart-write">'+val(a,'lot')+'</td></tr>'}
function block(p,b){const rs=b.doses.map(d=>row(p,b.match||b.vaccine,d.label,d.when,d));return '<tbody class="cart-block"><tr><td class="cart-vaccine '+b.color+'" rowspan="'+rs.length+'">'+b.vaccine+'</td><td class="cart-disease" rowspan="'+rs.length+'">'+b.disease+'</td>'+rs[0].replace(/^<tr>/,'')+rs.slice(1).join('')+'</tbody>'}
function table(p,blocks){return '<div class="cart-scroll"><table class="life-table"><thead><tr><th>Vacuna</th><th>Enfermedades que previene</th><th>Dosis</th><th>Edad de vacunación oportuna y grupo de intervención</th><th>Fecha de aplicación</th><th>Lote de la vacuna</th></tr></thead>'+blocks.map(b=>block(p,b)).join('')+'<tbody><tr><td class="cart-vaccine gray">Otras vacunas</td><td></td><td></td><td></td><td class="cart-lines"></td><td class="cart-lines"></td></tr></tbody></table></div>'}

const CHILD_LEFT=[
 {vaccine:'BCG',match:'bcg',disease:'Tuberculosis meníngea y miliar',color:'bcg',doses:[{label:'Única',when:'Al nacer'}]},
 {vaccine:'Hepatitis B',match:'hepb',disease:'Hepatitis B',color:'hepb',doses:[{label:'Única',when:'Al nacer'}]},
 {vaccine:'Hexavalente<br><small>DPaT+VPI+Hib+HepB</small>',match:'hexa',disease:'Difteria, tosferina, tétanos, poliomielitis, hepatitis B y enfermedades graves por H. influenzae tipo b',color:'hexa',doses:[{label:'Primera',when:'2 meses'},{label:'Segunda',when:'4 meses'},{label:'Tercera',when:'6 meses'},{label:'Refuerzo',when:'18 meses'}]},
 {vaccine:'DPT',match:'dpt',disease:'Difteria, tosferina y tétanos',color:'dpt',doses:[{label:'Refuerzo',when:'4 años'}]},
 {vaccine:'Rotavirus',match:'rota',disease:'Diarrea por rotavirus',color:'rota',doses:[{label:'Primera',when:'2 meses'},{label:'Segunda',when:'4 meses'}]},
 {vaccine:'Neumocócica conjugada',match:'pneumo',disease:'Neumonía, meningitis y otras enfermedades graves por neumococo',color:'pneumo',doses:[{label:'Primera',when:'2 meses'},{label:'Segunda',when:'4 meses'},{label:'Refuerzo',when:'12 meses'}]},
 {vaccine:'SRP<br><small>Triple viral</small>',match:'srp',disease:'Sarampión, rubéola y parotiditis',color:'srp',doses:[{label:'Dosis 0',when:'6 a 11 meses'},{label:'Primera',when:'12 meses'},{label:'Segunda',when:'18 meses'},{label:'Tercera',when:'6 años'}]},
 {vaccine:'Meningocócica',match:'meningo',disease:'Enfermedad meningocócica invasiva',color:'meningo',doses:[{label:'Primera',when:'Según producto'},{label:'Segunda',when:'Según producto e intervalo mínimo'},{label:'Refuerzo',when:'Según riesgo y producto'}]}
];
const CHILD_RIGHT=[
 {vaccine:'Influenza',match:'flu',disease:'Neumonía por virus de la influenza A y B',color:'flu',doses:[{label:'Primera',when:'A partir de 6 meses'},{label:'Segunda',when:'4 semanas después'},{label:'Dosis anual',when:'1 a 4 años',occurrence:2}]},
 {vaccine:'COVID-19',match:'covid',disease:'Formas graves de la COVID-19',color:'covid',doses:[{label:'Primera',when:'Según lineamiento vigente'},{label:'Segunda',when:'Según producto'},{label:'Refuerzo',when:'Según lineamiento vigente'}]},
 {vaccine:'Hepatitis A',match:'hepa',disease:'Hepatitis A',color:'hepa',doses:[{label:'Única',when:'A partir de 12 meses'},{label:'Segunda',when:'6 a 12 meses después'}]},
 {vaccine:'Varicela',match:'varicela',disease:'Varicela',color:'varicela',doses:[{label:'Primera',when:'12 meses'},{label:'Segunda',when:'4 a 6 años'}]}
];

const SETS={
 adolescent:{theme:'green',title:'ADOLESCENTES DE 10 A 19 AÑOS',left:[
  {vaccine:'Hepatitis B',disease:'Hepatitis B',color:'orange',doses:[{label:'Primera',when:'A partir de los 11 años'},{label:'Segunda',when:'4 semanas posteriores a la primera'}]},
  {vaccine:'Td',disease:'Tétanos y Difteria',color:'green',doses:[{label:'Refuerzo',when:'15 años de edad'},{label:'Primera',when:'Dosis inicial'},{label:'Segunda',when:'1 mes después de la primera dosis'},{label:'Tercera',when:'12 meses posteriores a la primera dosis'}]},
  {vaccine:'Tdpa',disease:'Tétanos, Difteria y Tosferina',color:'blue',doses:[{label:'Única',when:'A partir de la semana 20 del embarazo'}]},
  {vaccine:'Influenza',match:'flu',disease:'Neumonía por virus de la influenza A y B',color:'pink',doses:[{label:'Dosis anual',when:'Cualquier trimestre del embarazo / factores de riesgo'}]},
  {vaccine:'VSR',disease:'Infecciones respiratorias graves por Virus Sincitial Respiratorio',color:'cyan',doses:[{label:'Dosis única',when:'Embarazo de la semana 32 a la 36'}]}
 ],right:[
  {vaccine:'SR',disease:'Sarampión y Rubéola',color:'orange',doses:[{label:'Primera',when:'En el primer contacto'},{label:'Segunda',when:'4 semanas después de la primera dosis'},{label:'Dosis única',when:'Con esquema incompleto: en el primer contacto'}]},
  {vaccine:'VPH',disease:'Infección por el Virus del Papiloma Humano',color:'yellow',doses:[{label:'Dosis única',when:'Niñas y niños de 5.º de primaria o no escolarizados de 11 años'}]},
  {vaccine:'Neumocócica 20V',match:'pneumo',disease:'Neumonía, meningitis, bacteriemia y otras infecciones',color:'purple',doses:[{label:'Dosis única',when:'Con esquema incompleto o sin esquema documentado'}]},
  {vaccine:'COVID-19',disease:'Formas graves de la COVID-19',color:'red',doses:[{label:'Primera',when:'En el primer contacto'},{label:'Segunda',when:'Conforme a producto'},{label:'Tercera',when:'Conforme a producto'},{label:'Refuerzo',when:'12 meses después de la última dosis'}]}
 ]},
 woman:{theme:'pink',title:'MUJERES DE 20 A 59 AÑOS',left:[
  {vaccine:'SR',disease:'Sarampión y Rubéola',color:'orange',doses:[{label:'Primera',when:'En el primer contacto'},{label:'Segunda',when:'4 semanas después de la primera dosis'},{label:'Única',when:'Con esquema incompleto'}]},
  {vaccine:'Td',disease:'Tétanos y Difteria',color:'green',doses:[{label:'Refuerzo',when:'Cada 10 años'},{label:'Primera',when:'Dosis inicial'},{label:'Segunda',when:'1 mes después'},{label:'Tercera',when:'12 meses después de la primera'}]},
  {vaccine:'VSR',disease:'Virus Sincitial Respiratorio',color:'purple',doses:[{label:'Única',when:'Embarazo de 32 a 36 semanas'}]},
  {vaccine:'Tdpa',disease:'Tétanos, Difteria y Tosferina',color:'blue',doses:[{label:'Única',when:'A partir de la semana 20 del embarazo'}]}
 ],right:[
  {vaccine:'Influenza Estacional',match:'flu',disease:'Neumonía por virus de la Influenza A y B',color:'pink',doses:[{label:'Dosis anual',when:'Embarazo / factores de riesgo'}]},
  {vaccine:'COVID-19',disease:'Formas graves de la COVID-19',color:'red',doses:[{label:'Refuerzo',when:'12 meses después de la última dosis'}]},
  {vaccine:'VPH',disease:'Virus del Papiloma Humano',color:'yellow',doses:[{label:'1ra',when:'Mujeres de 11 a 49 años que viven con VIH'},{label:'2da',when:'Conforme a lineamiento vigente'},{label:'3ra',when:'Completar esquema'}]},
  {vaccine:'Neumococo 20V',match:'pneumo',disease:'Enfermedad neumocócica',color:'cyan',doses:[{label:'Única',when:'Personas con factores de riesgo'}]},
  {vaccine:'Hepatitis B',match:'hepb',disease:'Hepatitis B',color:'blue',doses:[{label:'1ra',when:'Sin antecedente documentado'},{label:'2da',when:'1 mes después'}]}
 ]},
 man:{theme:'wine',title:'HOMBRES DE 20 A 59 AÑOS',left:[
  {vaccine:'SR',disease:'Sarampión y Rubéola',color:'orange',doses:[{label:'Primera',when:'En el primer contacto'},{label:'Segunda',when:'4 semanas después'},{label:'Única',when:'Con esquema incompleto'}]},
  {vaccine:'Td',disease:'Tétanos y Difteria',color:'green',doses:[{label:'Primera',when:'Dosis inicial'},{label:'Segunda',when:'1 mes después'},{label:'Tercera',when:'12 meses después de la primera'}]},
  {vaccine:'Neumococo 20V',match:'pneumo',disease:'Enfermedad neumocócica',color:'cyan',doses:[{label:'Única',when:'Personas con factores de riesgo'}]},
  {vaccine:'VPH',disease:'Virus del Papiloma Humano',color:'yellow',doses:[{label:'1ra',when:'Hombres de 11 a 49 años que viven con VIH'},{label:'2da',when:'Conforme a lineamiento vigente'},{label:'3ra',when:'Completar esquema'}]}
 ],right:[
  {vaccine:'Influenza Estacional',match:'flu',disease:'Neumonía por virus de la Influenza A y B',color:'pink',doses:[{label:'Dosis anual',when:'Personas con factores de riesgo'}]},
  {vaccine:'COVID-19',disease:'Formas graves de la COVID-19',color:'red',doses:[{label:'Refuerzo',when:'12 meses después de la última dosis'}]},
  {vaccine:'Hepatitis B',match:'hepb',disease:'Hepatitis B',color:'blue',doses:[{label:'1ra',when:'Sin antecedente documentado'},{label:'2da',when:'1 mes después'}]}
 ]},
 older:{theme:'brown',title:'PERSONAS ADULTAS MAYORES',left:[
  {vaccine:'Neumococo 20V',match:'pneumo',disease:'Neumonía y enfermedad neumocócica',color:'sky',doses:[{label:'Dosis única',when:'A partir de los 60 años'},{label:'Refuerzo',when:'Cuando corresponda según antecedente'}]},
  {vaccine:'VSR',disease:'Virus Sincitial Respiratorio',color:'purple',doses:[{label:'Única',when:'Personas con factores de riesgo'}]},
  {vaccine:'Influenza Estacional',match:'flu',disease:'Neumonía por virus de la influenza A y B',color:'pink',doses:[{label:'Dosis anual',when:'A partir de los 60 años'}]}
 ],right:[
  {vaccine:'Td',disease:'Tétanos y Difteria',color:'green',doses:[{label:'Refuerzo',when:'Cada 10 años'},{label:'Primera',when:'Dosis inicial'},{label:'Segunda',when:'1 mes después'},{label:'Tercera',when:'12 meses después de la primera'}]},
  {vaccine:'Herpes Zóster',match:'zoster',disease:'Herpes Zóster',color:'brown',doses:[{label:'Primera dosis',when:'Esquema particular'},{label:'Segunda dosis',when:'2 meses después'}]},
  {vaccine:'COVID-19',disease:'Formas graves de la COVID-19',color:'red',doses:[{label:'Refuerzo',when:'12 meses después de la última dosis'}]}
 ]}
};

let currentZoom=.85;
function defaultZoom(){
 if(matchMedia('(max-width:700px) and (orientation:portrait)').matches)return .55;
 if(matchMedia('(max-width:700px) and (orientation:landscape)').matches)return .88;
 return .85;
}
function setZoom(value,{keepCenter=false}={}){
 const viewport=document.getElementById('familyCartillaViewport');
 const stageEl=document.getElementById('familyCartillaStage');
 const content=document.getElementById('familyCartillaContent');
 if(!viewport||!stageEl||!content)return;
 const old=currentZoom||defaultZoom(),z=Math.max(.45,Math.min(1.15,Number(value)||defaultZoom()));
 const centerX=viewport.scrollLeft+viewport.clientWidth/2;
 const centerY=viewport.scrollTop+viewport.clientHeight/2;
 currentZoom=z;
 content.style.transform='scale('+z+')';
 content.style.transformOrigin='top left';
 content.style.width='1180px';
 requestAnimationFrame(()=>{
   const naturalW=Math.max(1180,content.scrollWidth||1180);
   const naturalH=Math.max(700,content.scrollHeight||700);
   stageEl.style.width=Math.ceil(naturalW*z)+'px';
   stageEl.style.height=Math.ceil(naturalH*z)+'px';
   viewport.dataset.zoom=String(z);
   const pct=document.getElementById('familyCartillaZoomPct');if(pct)pct.textContent=Math.round(z*100)+'%';
   document.querySelectorAll('[data-cartilla-zoom]').forEach(b=>b.classList.toggle('active',Math.abs(Number(b.dataset.cartillaZoom)-z)<.01));
   if(keepCenter){
     viewport.scrollLeft=Math.max(0,(centerX/old)*z-viewport.clientWidth/2);
     viewport.scrollTop=Math.max(0,(centerY/old)*z-viewport.clientHeight/2);
   }
 });
}
function fitZoom(){
 const viewport=document.getElementById('familyCartillaViewport');
 if(!viewport)return;
 const z=Math.max(.45,Math.min(1.15,(viewport.clientWidth-10)/1180));
 setZoom(z);
}
function bindVisible(){
 const viewport=document.getElementById('familyCartillaViewport');
 if(!viewport||viewport.dataset.bound==='1')return;
 viewport.dataset.bound='1';
 let startDist=0,startZoom=currentZoom;
 const dist=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
 viewport.addEventListener('touchstart',e=>{
   if(e.touches.length===2){startDist=dist(e.touches);startZoom=currentZoom;e.preventDefault()}
 },{passive:false});
 viewport.addEventListener('touchmove',e=>{
   if(e.touches.length===2&&startDist){
     const z=startZoom*(dist(e.touches)/startDist);
     setZoom(z,{keepCenter:true});
     e.preventDefault();
   }
 },{passive:false});
 viewport.addEventListener('touchend',e=>{if(e.touches.length<2)startDist=0},{passive:true});
 document.getElementById('familyCartillaZoomMinus')?.addEventListener('click',()=>setZoom(currentZoom-.10,{keepCenter:true}));
 document.getElementById('familyCartillaZoomPlus')?.addEventListener('click',()=>setZoom(currentZoom+.10,{keepCenter:true}));
 document.getElementById('familyCartillaZoomFit')?.addEventListener('click',fitZoom);
 document.querySelectorAll('[data-cartilla-zoom]').forEach(b=>b.addEventListener('click',()=>setZoom(Number(b.dataset.cartillaZoom))));
 setZoom(defaultZoom());
}
function render(p){
 const s=stage(p);
 const title=s==='child'?'NIÑAS Y NIÑOS DE 0 A 9 AÑOS':SETS[s]?.title||'CARTILLA POR ETAPA DE VIDA';
 const theme=s==='child'?'green':SETS[s]?.theme||'green';
 const left=s==='child'?CHILD_LEFT:SETS[s]?.left||[];
 const right=s==='child'?CHILD_RIGHT:SETS[s]?.right||[];
 const applied=apps(p).filter(x=>x.date).length;
 const inner='<section class="family-cartilla '+theme+'" data-stage="'+s+'">'+
 '<div class="cartilla-stage-title">CARTILLA NACIONAL DE SALUD · '+esc(title)+'</div>'+
 '<div class="cartilla-summary"><span><b>'+applied+'</b> aplicaciones registradas</span><span><i class="dot unit"></i> Unidad de salud</span><span><i class="dot verified"></i> Familia verificada</span><span><i class="dot pending"></i> Pendiente de revisión</span></div>'+
 '<div class="cartilla-book"><article class="cartilla-page"><h2>ESQUEMA DE</h2>'+table(p,left)+'</article><article class="cartilla-page"><h2>VACUNACIÓN*</h2>'+table(p,right)+'</article></div>'+
 '<p class="cartilla-note">Adaptación digital de la cartilla por etapa de vida. Conserva tu Cartilla Nacional de Salud y sigue las indicaciones de tu unidad.</p></section>';
 return '<section class="vat-family-cartilla-section">'+
 '<div class="vat-family-cartilla-toolbar no-print"><b>Vista de cartilla</b><span>Desliza, pellizca con dos dedos o cambia el tamaño:</span>'+
 '<button id="familyCartillaZoomMinus" type="button" aria-label="Alejar">−</button>'+
 '<b id="familyCartillaZoomPct">85%</b>'+
 '<button id="familyCartillaZoomPlus" type="button" aria-label="Acercar">+</button>'+
 '<button type="button" data-cartilla-zoom="0.55">55%</button>'+
 '<button type="button" data-cartilla-zoom="0.75">75%</button>'+
 '<button type="button" data-cartilla-zoom="1">100%</button>'+
 '<button id="familyCartillaZoomFit" type="button">Ajustar a pantalla</button></div>'+
 '<div id="familyCartillaViewport" class="vat-family-clinical-cartilla">'+
 '<div id="familyCartillaStage" class="vat-family-cartilla-stage">'+
 '<div id="familyCartillaContent" class="vat-family-cartilla-content">'+inner+'</div></div></div></section>';
}
window.VATFamilyCartillas={render,stage,ageYears,setZoom,fitZoom,bindVisible};
})();