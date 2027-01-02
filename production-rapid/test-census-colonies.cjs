const assert=require('node:assert/strict'),path=require('node:path');
const R=require(path.resolve(process.argv[2]||'census-final','js/modules/module-113-vat-census-review.js'));
const unit='unit-demo',u={unitId:unit},s={areas:[{id:'a',...u}],blocks:[{id:'b',areaId:'a',...u}],homes:[{id:'h',blockId:'b',patientIds:['5'],consecutive:1,status:'1',...u}]};
const patients=[
{id:'1',...u,addressNeighborhood:'Las Vegas',addressStreet:'Calle 1'},
{id:'2',...u,addressNeighborhood:'LAS VEGAS'},
{id:'3',...u,addressNeighborhood:'Venustiano Carranza'},
{id:'4',...u},
{id:'5',...u,addressNeighborhood:'Las Vegas'},
{id:'6',unitId:'otra',addressNeighborhood:'Las Vegas'},
{id:'7',...u,_globalReference:true,addressNeighborhood:'Las Vegas'},
{id:'8',addressNeighborhood:'Las Vegas'},
{id:'9',...u,deleted:true,addressNeighborhood:'Las Vegas'}];
const m=R.inspect(s,patients,unit),groups=R.pendingColonies(m);
assert.equal(m.counts.total,5);assert.equal(m.counts.pending,4);assert.equal(m.counts.linked,1);assert.deepEqual(groups.find(g=>g.key==='LAS VEGAS'),{key:'LAS VEGAS',label:'Las Vegas',total:2,missingStreet:1});
assert.equal(groups.find(x=>x.key==='__SIN_COLONIA__').total,1);
assert.equal(groups.reduce((n,g)=>n+g.total,0),m.counts.pending);
assert.equal(R.pendingColonies(R.inspect(s,patients,'')).length,0);
console.log('PASS: pending colony summary excludes linked, other unit, global, unscoped and deleted patients; missing address counts preserved');
