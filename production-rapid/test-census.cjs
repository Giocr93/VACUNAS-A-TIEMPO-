// Replay the established synthetic beta cases against the actual release modules.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const names={'census-worklist.js':'113-vat-census-review','census-households.js':'114-vat-census-households','census-population.js':'115-vat-census-population','inegi-map.js':'116-vat-inegi-map','poa-targets.js':'117-vat-poa-targets','rda-model.js':'111-vat-rda-model'};
for(const name of ['census-worklist','census-households','census-population','inegi-map','poa-targets','household-assignment']){
 const filename=path.resolve(__dirname,'../beta/test-'+name+'.cjs');
 let src=fs.readFileSync(filename,'utf8').replaceAll('beta-dist/js/modules/','release-dist/js/modules/');
 for(const [from,to] of Object.entries(names))src=src.replaceAll("'./"+from+"'","'../release-dist/js/modules/module-"+to+".js'");
 if(name==='household-assignment')src=src.replace('VATUnitContext:{','VATIdentity:{allowed:()=>true},VATUnitContext:{').replace('patients:[p]',"patients:[{id:1,unitId:'other',name:'Foreign'},p]").replace('const c={window,census,','const c={window,census,ensureScope:()=> "u",allowedCensus:()=>true,');
 const test=new Module(filename,module);test.filename=filename;test.paths=module.paths;test._compile(src,filename);
}
