const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx={console,document:{addEventListener(){}}};ctx.window=ctx;vm.createContext(ctx);
for(const f of ['beta-historical-clinical.js','beta-lifetime-clinical.js','beta-history.js'])vm.runInContext(fs.readFileSync('beta-dist/'+f,'utf8'),ctx);
const L=ctx.VATBetaLifetimeClinical,H=ctx.VATBetaHistory;
const p={birth:'1980-01-01'},on='2026-12-20',v=(vaccine,date,dose,extra={})=>({vaccine,date,dose,...extra});
const apps=[v('SR','2000-01-01','Primera'),v('SR','2000-02-01','Segunda'),v('Td','2000-01-01','Primera'),v('Td','2000-02-01','Segunda'),v('Td','2001-01-01','Tercera'),v('Hepatitis B','2000-01-01','Primera',{antigenMcg:20}),v('Hepatitis B','2000-02-01','Segunda',{antigenMcg:20}),v('VPH','2000-03-01','Primera',{clinicalSafety:{status:'REVIEW_REQUIRED'}})];
const before=JSON.stringify(apps);
const e=L.evaluate(p,apps,on,H.stages(p.birth,on));
assert.equal(e.child.supported,false);assert.equal(e.child.percentage,null);
assert.equal(e.stageReports.length,3);assert.equal(e.stageReports[2].excluded,1);
assert.ok(e.primary.every(g=>g.verified));assert.ok(e.stageReports[1].continuity.every(g=>!g.verified));
assert.ok(e.current.some(g=>g.label==='SR'));assert.ok(e.current.some(g=>g.label==='VPH'&&g.detail.includes('criterios específicos')));
assert.equal(L.evidence(p,apps.map(a=>a.vaccine==='SR'?{...a,dose:'Primera'}:a),on).coverage.sr,false);
assert.equal(L.evidence(p,apps.map(a=>a.vaccine==='Hepatitis B'?{...a,antigenMcg:undefined}:a),on).coverage.hb,false);
const older={birth:'1950-01-01'},o=L.evaluate(older,[],on,H.stages(older.birth,on));assert.equal(o.stageReports.length,4);assert.ok(o.primary.every(g=>g.status==='sin antecedente'));assert.ok(o.current.some(g=>g.label==='Neumococo'));assert.ok(!o.current.some(g=>g.label==='SR'));
assert.equal(JSON.stringify(apps),before);
console.log('PASS: evaluación longitudinal, corte por transición, evidencia documentada sin duplicados, exclusión de alertas, edad/riesgo, sin cambios de registros');
// Older chart: reference denominator based on documented 1978 cartilla, never
// applies the newer HB, PCV, RV or SRP schema retrospectively.
const classic={birth:'1980-01-01'},old=[
 v('BCG','1980-01-01','Única'),
 v('Sabin','1980-03-01','Primera'),v('Sabin','1980-05-01','Segunda'),v('Sabin','1980-07-01','Tercera'),
 v('DPT','1980-03-01','Primera'),v('DPT','1980-05-01','Segunda'),v('DPT','1980-07-01','Tercera'),
 v('DPT','1982-01-01','Refuerzo'),v('DPT','1984-01-01','Refuerzo'),
 v('Antisarampión','1980-10-01','Única')
];
let x=L.evaluate(classic,old,on,H.stages(classic.birth,on));assert.equal(x.legacy.percentage,100);assert.equal(x.legacy.total,10);assert.equal(x.legacy.complete,true);
assert.equal(x.coverage.sr,false);assert.equal(x.coverage.hb,false);assert.equal(x.coverage.td,false);
x=L.evaluate(classic,old.filter(a=>a.vaccine!=='Sabin'),on,H.stages(classic.birth,on));assert.equal(x.legacy.percentage,70);
const mixed={birth:'2002-01-01'},whole=[v('Pentavalente de células completas','2002-03-01','Primera'),v('Pentavalente de células completas','2002-05-01','Segunda'),v('Pentavalente de células completas','2002-07-01','Tercera')];
x=L.evaluate(mixed,whole,on,H.stages(mixed.birth,on));assert.equal(x.legacy.percentage,null);assert.equal(x.coverage.hb,true);
assert.equal(L.evidence(mixed,whole.map(a=>({...a,vaccine:'Pentavalente'})),on).coverage.hb,false);
assert.equal(L.evidence(mixed,whole.map(a=>({...a,vaccine:'Pentavalente acelular'})),on).coverage.hb,false);
assert.equal(L.evidence({...mixed,birthWeight:1800},whole,on).coverage.hb,false);
const season=L.evaluate(older,[v('Influenza','2026-11-01','Única'),v('Neumocócica 23 valente','2020-01-01','Única')],on,H.stages(older.birth,on));
assert.ok(season.current.find(g=>g.label==='Influenza').detail.includes('2026-11-01'));assert.ok(season.current.find(g=>g.label==='Neumococo').detail.includes('2020-01-01'));
vm.runInContext(fs.readFileSync('beta-dist/beta-clinical-timing.js','utf8'),ctx);
const T=ctx.VATBetaTiming, rules=[{id:'vat_hb_review',status:'due'},{id:'sr_adol_1',status:'due'},{id:'td_1',status:'due'}];
// Test history source supplying only records for the synthetic patient.
ctx.VATBetaHistory.records=()=>whole;
const reconciled=T.reconcileHistory(rules,mixed,on,whole);assert.equal(reconciled[0].status,'complete');assert.equal(reconciled[0].application,null);assert.equal(reconciled[1].status,'due');assert.equal(reconciled[2].status,'due');
console.log('PASS: cartilla histórica de referencia, transición de productos, evidencia HB explícita, campañas, conciliación positiva sin crear aplicaciones');
