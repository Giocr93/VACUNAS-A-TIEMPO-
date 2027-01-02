const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const dist=process.argv[2]||'release-dist',actor={id:'a',role:'administrador',unitId:'u'};
const applied={date:'2026-12-30',unitId:'u',recordType:'current',source:'Aplicada hoy',appliedById:'a',vaccinator:'Profesional A',vaccine:'Influenza',dose:'Refuerzo',patientId:1};
const hist={...applied,date:'2020-02-05',recordType:'history',source:'Antecedente / aplicada en unidad',appliedHere:true,inventoryDiscounted:false,createdAt:'2026-12-30T18:00:00Z'};
const data={vaccinations:[{...applied,id:1},{...applied,id:2,vaccine:'COVID-19'},
 {...hist,id:3},{...hist,id:4,date:'2026-12-30',createdAt:'2027-01-01T18:00:00Z'},
 {...hist,id:5,recordType:'current',source:'Antecedente / otra institución'},
 {...hist,id:6,createdAt:''},{...applied,id:7,unitId:'other'},
 {...applied,id:8,_globalHistoryReference:true},{...applied,id:9,deleted:true},
 {...applied,id:10,recordType:'',source:'',appliedHere:false},
 {...applied,id:11,unitId:''},{...applied,id:12,clinicalSafety:{status:'REVIEW_REQUIRED'}},
 {...applied,id:13,date:'2027-01-01'},{...applied,id:14,cancelled:true},
 {...hist,id:15,createdAt:'2026-12-30',unitId:'other'},{...hist,id:16,createdAt:'2026-12-99'}],
 patients:[{id:1,curp:'FICTICIO'}],appointments:[],inventory:[],monthClosures:[{month:'2026-11',closedAt:'2026-11-30',applications:20,patients:10,appointments:0,checksum:'old'}]};
let allowed=true;const fields={vat55css:{},app:{classList:{contains:()=>false}},msMonth:{value:'2026-12'},msVaccinator:{value:''},msOutput:{},msClosures:{},vatFormatDate:{value:'2026-12-30'}};
const window={data,VATIdentity:{current:()=>actor,allowed:()=>allowed},VATUnitContext:{currentUnit:()=>'u',ready:()=>true,identityUnit:u=>u.unitId}};
let csv, saved=0;
const ctx=vm.createContext({window,data,document:{getElementById:k=>fields[k]||null},sessionStorage:{getItem:()=>null},console,esc:String,formatDateMX:String,isoToday:()=> '2027-01-01',msMonth:fields.msMonth,msVaccinator:fields.msVaccinator,downloadCSV:(name,rows)=>csv=rows,confirm:()=>true,save:()=>saved++,qrChecksum:()=>'TEST',alert:()=>{}});
const file=n=>fs.readFileSync(dist+'/js/modules/'+n,'utf8');
vm.runInContext(file('module-61-vat-v193155-official-formats-final.js'),ctx);
const source=file('module-01.js'),begin=source.indexOf('function vatMonthKey('),end=source.indexOf('const dashboardV143Base=',begin);
vm.runInContext(source.slice(begin,end),ctx);
const ids=x=>x.map(r=>r.id).join(',');
let m=ctx.vatMonthlyData('2026-12');assert.equal(ids(m.applications),'1,2');assert.equal(ids(m.antecedents),'3,5');assert.equal(ids(m.pending),'10,11,12');assert.equal(m.undatedAntecedents,2);assert.equal(m.byDay['2026-12-30'],2);assert.equal(m.historyByDay['2026-12-30'],2);
assert.equal(ids(ctx.vatMonthlyData('2027-01').applications),'13');assert.equal(ids(ctx.vatMonthlyData('2027-01').antecedents),'4');
assert.equal(ids(window.VATOfficialFinal.appRows('2026-12-30',false)),'1,2');assert.equal(ctx.vatMonthlyData('2026-12','Otro').applications.length,0);
ctx.renderMonthlySummary();assert.match(fields.msOutput.innerHTML,/Dosis aplicadas en la unidad<\/span><b>2/);assert.match(fields.msOutput.innerHTML,/Antecedentes capturados<\/span><b>2/);
ctx.exportMonthlySummaryCSV();assert.equal(csv.find(r=>r[0]==='Dosis aplicadas en la unidad')[1],2);assert.equal(csv.find(r=>r[0]==='Antecedentes capturados (fecha de captura)')[1],2);
assert(csv.some(r=>r[0]==='ANTECEDENTES CAPTURADOS (NO SON APLICACIONES)'));
ctx.closeOperationalMonth();assert.equal(saved,1);assert.equal(data.monthClosures.find(x=>x.month==='2026-12').applications,2);assert.equal(data.monthClosures.find(x=>x.month==='2026-12').antecedents,2);assert.match(fields.msClosures.innerHTML,/Revisar cierre anterior \(20\)/);
allowed=false;assert.equal(ctx.vatMonthlyData('2026-12').applications.length,0);ctx.closeOperationalMonth();assert.equal(saved,1);
assert(file('module-85-vat-v232-flow-audit-fixes.js').includes('vatMonthlyData(month,vaccinator).applications'));
const remote=file('module-84-vat-v231-superadmin-multiunit.js'),a=remote.indexOf('function remoteCategory('),b=remote.indexOf('async function realVaccinations',a);vm.runInContext(remote.slice(a,b),ctx);
assert.equal(ctx.remoteCategory({...hist,recordType:undefined,record_type:'history'},'u'),'history');assert.equal(ctx.remoteCategory(applied,'u'),'application');assert.equal(ctx.remoteCategory(applied,'other'),'review');assert(remote.includes("v.category==='application'"));assert(remote.includes("v.category==='history'"));
console.log('PASS: December and January app/history separation, capture versus historical date, unit and permission isolation, excluded records, breakdown, CSV, closure and nominal audit consistency.');
