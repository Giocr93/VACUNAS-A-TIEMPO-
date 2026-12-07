/* VAT Familias · Carátula nativa 11 x 14 cm
   Trasladada del comportamiento del Portal Familiar de Vacunas a Tiempo.
*/
(function(){
'use strict';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const full=p=>[p?.name,p?.pat,p?.mat].filter(Boolean).join(' ')||p?.fullName||'Paciente';
function ageYears(p){if(!p?.birth)return null;const b=new Date(String(p.birth).slice(0,10)+'T12:00:00'),d=new Date();let y=d.getFullYear()-b.getFullYear();if(d<new Date(d.getFullYear(),b.getMonth(),b.getDate()))y--;return y}
function group(p){const y=ageYears(p),female=/femen|mujer|female|^f$/.test(norm(p?.sex));if(y==null||y<=9)return{key:'child',label:'Niñas y niños (0-9 años)',color:'#176a3a',soft:'#eaf7ee'};if(y<=19)return{key:'teen',label:'Adolescente (10-19 años)',color:'#155eb5',soft:'#eaf3ff'};if(y>=60)return{key:'senior',label:'Adulto mayor (60 años y más)',color:'#946028',soft:'#faf1e6'};return female?{key:'woman',label:'Mujer (20-59 años)',color:'#d43d74',soft:'#fff0f5'}:{key:'man',label:'Hombre (20-59 años)',color:'#7b1024',soft:'#faeef1'}}
function data(p){const birth=String(p.birth||'').split('-');return{
 name:full(p),curp:p.curp||'',folio:[p.medicalRecordNumber||p.expediente||'',p.portalPatientCode||''].filter(Boolean).join(' - '),
 unit:p.unitName||p.healthUnit||'Unidad de salud',consultorio:p.consultorio||p.office||'',sex:p.sex||'',
 street:[p.addressStreet||'',p.addressExt||''].filter(Boolean).join(' '),neighborhood:p.addressNeighborhood||'',
 municipality:p.addressMunicipality||'',state:p.addressState||'',postal:p.addressPostalCode||'',
 guardian:p.guardian||p.tutor||p.parentName||'',relation:p.guardianRelation||p.relationship||'',phone:p.phone||'',
 day:birth[2]||'',month:birth[1]||'',year:birth[0]||'',ageb:p.ageb||p.censusAgeb||'',sector:p.sector||p.censusSector||'',
 block:p.manzana||p.blockCode||p.block||'',home:p.casa||p.homeNumber||p.house||'',photo:p.patientPhoto||'',
 blood:p.bloodType||p.blood||'',indigenous:p.indigenousRecognition===true?'SÍ':p.indigenousRecognition===false?'NO':''
}}
function rr(ctx,x,y,w,h,r,fill,stroke,lw=2){ctx.beginPath();ctx.roundRect(x,y,w,h,r);if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=lw;ctx.stroke()}}
function txt(ctx,t,x,y,size=22,color='#172033',weight=500,align='left',max){ctx.save();ctx.fillStyle=color;ctx.font=`${weight} ${size}px Arial, sans-serif`;ctx.textAlign=align;ctx.textBaseline='middle';let s=size;if(max){while(s>12&&ctx.measureText(String(t||'')).width>max){s--;ctx.font=`${weight} ${s}px Arial, sans-serif`}}ctx.fillText(String(t||''),x,y);ctx.restore()}
function line(ctx,x1,y1,x2,y2,color,lw=2){ctx.strokeStyle=color;ctx.lineWidth=lw;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
function field(ctx,label,value,x,y,w,color,labelW=0,size=20){txt(ctx,label,x,y,size-3,color,700);const start=x+(labelW||Math.min(w*.38,label.length*10+22));line(ctx,start,y+12,x+w,y+12,color,1.6);if(value)txt(ctx,value,start+8,y-1,size,'#10151f',600,'left',x+w-start-12)}
function section(ctx,title,x,y,w,h,color){rr(ctx,x,y,w,h,22,'#fff',color,3);const tw=Math.min(w*.48,Math.max(220,title.length*15+60));rr(ctx,x,y-22,tw,46,14,color,color,2);txt(ctx,title,x+22,y+2,24,'#fff',800)}
function drawDate(ctx,d,x,y,w,color){txt(ctx,'FECHA DE NACIMIENTO',x+w/2,y-28,18,color,700,'center');const vals=[d.day,d.month,d.year],labs=['DÍA','MES','AÑO'],bw=w/3;for(let i=0;i<3;i++){ctx.strokeStyle=color;ctx.lineWidth=2;ctx.strokeRect(x+i*bw,y,bw,50);txt(ctx,vals[i]||'',x+i*bw+bw/2,y+24,19,'#111',700,'center');txt(ctx,labs[i],x+i*bw+bw/2,y+72,14,color,600,'center')}}
function drawCurp(ctx,curp,x,y,w,color){txt(ctx,'Clave Única de Registro de Población (CURP)',x,y-18,20,color,700);const n=18,cw=w/n;for(let i=0;i<n;i++){line(ctx,x+i*cw,y+22,x+(i+1)*cw,y+22,color,1.5);line(ctx,x+i*cw,y-12,x+i*cw,y+22,color,1.5);if(curp?.[i])txt(ctx,curp[i],x+i*cw+cw/2,y+5,19,'#111',700,'center')}line(ctx,x+w,y-12,x+w,y+22,color,1.5)}
function loadImg(src){return new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=src})}
async function drawPhoto(ctx,src,x,y,w,h,color){rr(ctx,x,y,w,h,14,'#fff',color,3);if(!src){txt(ctx,'FOTOGRAFÍA',x+w/2,y+h/2-10,21,color,700,'center');txt(ctx,'opcional',x+w/2,y+h/2+22,15,'#6b7280',500,'center');return}try{const im=await loadImg(src),scale=Math.max(w/im.width,h/im.height),sw=w/scale,sh=h/scale,sx=(im.width-sw)/2,sy=(im.height-sh)/2;ctx.save();ctx.beginPath();ctx.roundRect(x,y,w,h,12);ctx.clip();ctx.drawImage(im,sx,sy,sw,sh,x,y,w,h);ctx.restore();rr(ctx,x,y,w,h,14,null,color,3)}catch{}}
async function drawQr(ctx,p,x,y,size,color){rr(ctx,x,y,size,size,10,'#fff',color,2);try{const folio=String(p.portalPatientCode||p.id||'').trim();if(folio&&window.VATQR?.draw){const c=document.createElement('canvas');window.VATQR.draw('VAT-PATIENT|'+folio,c,420);await new Promise(r=>setTimeout(r,10));ctx.drawImage(c,x+12,y+12,size-24,size-24)}else txt(ctx,'QR',x+size/2,y+size/2,38,color,800,'center')}catch{txt(ctx,'QR',x+size/2,y+size/2,38,color,800,'center')}}
async function canvasFor(p){
 const g=group(p),d=data(p),c=document.createElement('canvas');c.width=1275;c.height=1650;const ctx=c.getContext('2d'),C=g.color;
 ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
 rr(ctx,42,38,1191,292,30,g.soft,C,3);
 txt(ctx,'Cartilla Nacional de Salud',88,105,47,C,900);
 txt(ctx,g.label,88,176,27,C,800);
 txt(ctx,'Vacunas a Tiempo',88,235,24,'#305d4f',700);
 await drawPhoto(ctx,d.photo,960,78,210,210,C);
 drawCurp(ctx,d.curp,72,372,920,C);
 txt(ctx,'¿SE RECONOCE INDÍGENA?',72,448,18,C,700);txt(ctx,d.indigenous||'—',340,448,19,'#111',700);
 txt(ctx,'TIPO DE SANGRE',635,448,18,C,700);line(ctx,805,461,970,461,C,1.5);if(d.blood)txt(ctx,d.blood,812,446,19,'#111',700);
 section(ctx,'IDENTIFICACIÓN',62,480,1150,305,C);
 field(ctx,'NOMBRE Y APELLIDOS',d.name,92,540,1080,C,265,21);
 field(ctx,'EXPEDIENTE / FOLIO VAT',d.folio,92,605,1080,C,285,20);
 field(ctx,'UNIDAD MÉDICA',d.unit,92,670,1080,C,210,20);
 field(ctx,'CONSULTORIO',d.consultorio,92,735,500,C,155,19);field(ctx,'SEXO',d.sex,660,735,500,C,80,19);
 const responsible=(g.key==='child'||g.key==='senior'),generalY=855,generalH=responsible?455:365;
 section(ctx,'DATOS GENERALES',62,generalY,1150,generalH,C);
 field(ctx,'CALLE Y NÚMERO',d.street,92,generalY+62,1080,C,205,20);
 field(ctx,'COLONIA / LOCALIDAD',d.neighborhood,92,generalY+125,500,C,215,19);
 field(ctx,'MUNICIPIO',d.municipality,652,generalY+125,530,C,135,19);
 field(ctx,'CÓDIGO POSTAL',d.postal,92,generalY+188,500,C,175,19);
 field(ctx,'ENTIDAD FEDERATIVA',d.state,652,generalY+188,530,C,220,19);
 if(responsible){drawDate(ctx,d,775,generalY+270,365,C);field(ctx,'PERSONA RESPONSABLE',d.guardian,92,generalY+300,560,C,235,18);field(ctx,'PARENTESCO',d.relation,92,generalY+405,500,C,145,18);field(ctx,'TELÉFONO',d.phone,652,generalY+405,530,C,120,18)}
 else if(g.key==='teen')drawDate(ctx,d,442,generalY+260,390,C);else drawDate(ctx,d,750,generalY+238,390,C);
 const bottomY=generalY+generalH+42;
 section(ctx,'UBICACIÓN CENSAL',62,bottomY,690,225,C);field(ctx,'AGEB',d.ageb,92,bottomY+60,280,C,70,18);field(ctx,'SECTOR',d.sector,405,bottomY+60,300,C,90,18);field(ctx,'MANZANA',d.block,92,bottomY+125,280,C,120,18);field(ctx,'CASA CONSECUTIVA',d.home,405,bottomY+125,300,C,190,18);
 rr(ctx,792,bottomY,420,225,22,'#fff',C,3);rr(ctx,792,bottomY-22,420,46,14,C,C,2);txt(ctx,'QR DE IDENTIFICACIÓN DEL PACIENTE',1002,bottomY+2,18,'#fff',800,'center');await drawQr(ctx,p,910,bottomY+48,175,C);txt(ctx,'Vacunas a Tiempo',1002,bottomY+206,15,'#667085',500,'center');
 txt(ctx,'Carátula creada y llenada automáticamente por Vacunas a Tiempo',637,1612,16,C,700,'center');txt(ctx,'La fotografía es opcional y requiere autorización del paciente o tutor.',637,1637,14,'#667085',500,'center');
 const out=document.createElement('canvas');out.width=1100;out.height=1400;const o=out.getContext('2d');o.fillStyle='#fff';o.fillRect(0,0,out.width,out.height);const scale=Math.min(out.width/c.width,out.height/c.height),dw=c.width*scale,dh=c.height*scale;o.drawImage(c,(out.width-dw)/2,(out.height-dh)/2,dw,dh);return out;
}
async function render(host,p){if(!host)return;host.innerHTML='<div class="native-cover-toolbar no-print"><button id="coverDownloadPdf" class="primary" type="button">⬇️ Descargar PDF 11 × 14 cm</button><button id="coverDownloadPng" class="secondary" type="button">⬇️ Descargar imagen</button><span>Medida física calibrada: 11 × 14 cm</span></div><canvas id="familyNativeCoverCanvas" class="native-cover-canvas"></canvas><p class="muted mini">Los campos salen directamente del expediente de Vacunas a Tiempo.</p>';const c=await canvasFor(p),d=host.querySelector('#familyNativeCoverCanvas');d.width=c.width;d.height=c.height;d.getContext('2d').drawImage(c,0,0);host.querySelector('#coverDownloadPng').onclick=()=>downloadPng(p);host.querySelector('#coverDownloadPdf').onclick=()=>downloadPdf(p)}
async function downloadPng(p){const c=await canvasFor(p),a=document.createElement('a');a.href=c.toDataURL('image/png');a.download='Caratula_'+full(p).replace(/[^A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ]+/g,'_')+'_11x14cm.png';a.click()}
function bytesFromDataUrl(url){const b=atob(url.split(',')[1]),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
function concat(parts){const n=parts.reduce((s,p)=>s+p.length,0),o=new Uint8Array(n);let x=0;for(const p of parts){o.set(p,x);x+=p.length}return o}
function enc(s){return new TextEncoder().encode(s)}
async function pdfBlob(p){const c=await canvasFor(p),jpg=bytesFromDataUrl(c.toDataURL('image/jpeg',.94));const objs=[];objs[1]='<< /Type /Catalog /Pages 2 0 R >>';objs[2]='<< /Type /Pages /Kids [3 0 R] /Count 1 >>';objs[3]='<< /Type /Page /Parent 2 0 R /MediaBox [0 0 311.811 396.85] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>';const imgHead=enc('4 0 obj\n<< /Type /XObject /Subtype /Image /Width '+c.width+' /Height '+c.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>\nstream\n');const imgTail=enc('\nendstream\nendobj\n');const content='q\n311.811 0 0 396.85 0 0 cm\n/Im0 Do\nQ\n';objs[5]='<< /Length '+content.length+' >>\nstream\n'+content+'endstream';let parts=[enc('%PDF-1.4\n')],offsets=[0];let pos=parts[0].length;for(let i=1;i<=5;i++){offsets[i]=pos;let chunk;if(i===4)chunk=concat([imgHead,jpg,imgTail]);else chunk=enc(i+' 0 obj\n'+objs[i]+'\nendobj\n');parts.push(chunk);pos+=chunk.length}const xref=pos;let xs='xref\n0 6\n0000000000 65535 f \n';for(let i=1;i<=5;i++)xs+=String(offsets[i]).padStart(10,'0')+' 00000 n \n';xs+='trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';parts.push(enc(xs));return new Blob(parts,{type:'application/pdf'})}
async function downloadPdf(p){const b=await pdfBlob(p),u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download='Caratula_'+full(p).replace(/[^A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ]+/g,'_')+'_11x14cm.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(u),3000)}
window.VATFamilyNativeCover={canvasFor,render,downloadPng,downloadPdf,group};
})();