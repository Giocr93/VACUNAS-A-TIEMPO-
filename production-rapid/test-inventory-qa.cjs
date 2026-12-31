const assert=require('node:assert/strict'),vm=require('vm'),fs=require('fs');
const fields={},f=(id,value)=>fields[id]={value:String(value),textContent:'',closest:()=>({dataset:{editing:'0'}})};
for(const [k,v] of Object.entries({iProductCode:'COVID19',iVac:'COVID-19',iFamily:'covid-19',iLot:'NUEVO',iExp:'2099-01-01',iEntryDate:'2026-01-01',iQty:0,iBrand:'Moderna',iLaboratory:'',iPresentation:'Frasco multidosis',iDosesPerVial:10,iVialCount:4,iCalculatedTotal:'',iProjectedStock:'',iStorageLevel:'local',iActive:'true',iMsg:''}))f(k,v);
const data={inventory:[{id:1,vaccine:'COVID-19',family:'covid-19',productCode:'COVID19',lot:'ANTERIOR',qty:40,active:true,dosesPerVial:10,presentation:'Frasco multidosis'}],inventoryAudit:[]};
const sandbox={data,document:{getElementById:id=>fields[id]},save(){},localStorage:{getItem:()=>null},setTimeout(){},confirm:()=>true,view:{},console};sandbox.window=sandbox;vm.createContext(sandbox);vm.runInContext(fs.readFileSync('release-dist/js/modules/module-36-vat-v19303-inventory-editor.js','utf8'),sandbox);
sandbox.vatInventoryRender=()=>{};sandbox.vatInventoryRecalculate();assert.equal(Number(fields.iQty.value),40);assert.match(fields.iProjectedStock.textContent,/40 → 80/);sandbox.vatInventorySave(null);assert.equal(data.inventory.length,2);assert.equal(data.inventory[1].qty,40);assert.equal(data.inventory[1].brand,'Moderna');assert.equal(data.inventory[0].qty,40);assert.equal(data.inventoryAudit.at(-1).after.brand,'Moderna');
sandbox.vatInventorySave(null);assert.equal(data.inventory.length,2);assert.equal(data.inventory[1].qty,80);assert.equal(data.inventoryAudit.at(-1).action,'Surtimiento adicional confirmado');console.log('PASS: 40 existentes + 40 recibidas; marca conservada; surtimiento repetido confirmado y auditado, sin duplicar lote.');

fields.iLot.value='MOD-EXACTO';fields.iPresentation.value='Spikevax LP.8.1 (unidades de 0.25 mL)';sandbox.vatInventoryRecalculate();assert.match(fields.iProjectedStock.textContent,/0 → 40 unidades de 0.25 mL/);sandbox.vatInventorySave(null);assert.equal(data.inventory.at(-1).doseUnitMl,0.25);assert.equal(data.inventory.at(-1).qty,40);console.log('PASS: recepción Moderna en unidades separadas de 0.25 mL');
// One-time correction of a legacy lot requires physical count and no open remnant.
fields.iLot.value='ANTERIOR';fields.iPresentation.value='Spikevax LP.8.1 (unidades de 0.25 mL)';fields.iQty.value=40;fields.iDosesPerVial.value=20;fields.iVialCount.value=2;
data.openVials=[{inventoryId:1,status:'open',remaining:2}];sandbox.prompt=()=>{throw Error('Do not prompt or change units with an open vial')};sandbox.vatInventorySave(1);assert.equal(data.inventory[0].qty,40);assert.equal(data.inventory[0].doseUnitMl,undefined);assert.match(fields.iMsg.textContent,/frascos abiertos/);
data.openVials[0].status='discarded';sandbox.prompt=()=>null;sandbox.vatInventorySave(1);assert.equal(data.inventory[0].qty,40);assert.equal(data.inventory[0].doseUnitMl,undefined);
sandbox.prompt=()=> '74';sandbox.vatInventorySave(1);assert.equal(data.inventory[0].qty,74);assert.equal(data.inventory[0].doseUnitMl,0.25);assert.match(data.inventoryAudit.at(-1).action,/Reconciliación física/);console.log('PASS: legacy stock reconciliation explicit physical count, no conversion, open-vial guard and cancellation');
data.inventory.push({id:77,vaccine:'BCG',lot:'AGOTADO',qty:0,active:true},{id:78,vaccine:'BCG',lot:'ARCHIVADO',qty:8,active:false});
assert.ok(!sandbox.VATInventoryStockRows(false).some(x=>x.id===77||x.id===78));
assert.ok(sandbox.VATInventoryStockRows(true).some(x=>x.id===77));
assert.ok(sandbox.VATInventoryStockRows(true).some(x=>x.id===78));
assert.ok(data.inventory.some(x=>x.id===77));console.log('PASS: lotes agotados y archivados en historial, sin borrar registros.');
