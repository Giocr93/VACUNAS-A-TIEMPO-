// Archived PUBLIC sample, not patients or confidential census information.
// Source: INEGI Marco Geoestadístico December 2025, accessed 2026-12-25:
// https://gaia.inegi.org.mx/wscatgeo/v2/geo/mza/30/028/0037
// https://gaia.inegi.org.mx/wscatgeo/v2/geo/vialidades/30/028
// Municipal response: 2278 manzanas / 6134 road segments; five target AGEB all in locality 0037.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const M=require('../release-dist/js/modules/module-116-vat-inegi-map.js');
const src=fs.readFileSync('release-dist/js/modules/module-77-vat-v1931666-census-clinical-hotfix.js','utf8');
const sample=[
 ['0708','035',[[-96.12049755,19.12482271],[-96.12045372,19.12609003],[-96.12019522,19.12606832],[-96.1201306,19.12606289],[-96.12013817,19.12587908],[-96.12018051,19.12484894],[-96.12049755,19.12482271]]],
 ['0695','037',[[-96.12316578,19.12815914],[-96.12321134,19.12747135],[-96.12323348,19.12713705],[-96.12328217,19.12640188],[-96.12356983,19.12641826],[-96.12356377,19.12650595],[-96.12353075,19.1269836],[-96.1234844,19.12782198],[-96.12347955,19.12790974],[-96.12347468,19.12799751],[-96.12346498,19.12817302],[-96.12316578,19.12815914]]],
 ['0680','030',[[-96.12946769,19.13160234],[-96.12949518,19.13261305],[-96.12949665,19.13266737],[-96.12951723,19.13342408],[-96.12905197,19.13338078],[-96.12907523,19.13302417],[-96.12909363,19.13247475],[-96.12906746,19.13160126],[-96.12946769,19.13160234]]],
 ['0286','007',[[-96.12773265,19.13568969],[-96.12774272,19.13611392],[-96.12774023,19.13671538],[-96.1277356,19.13783445],[-96.12735297,19.13788292],[-96.12734211,19.13673214],[-96.12735922,19.13634691],[-96.12735442,19.13613985],[-96.12733488,19.13593855],[-96.12733592,19.13575745],[-96.12773265,19.13568969]]],
 ['0888','012',[[-96.126719757,19.122203957],[-96.126771153,19.122037192],[-96.12672905,19.121662111],[-96.126931902,19.121639694],[-96.127083904,19.123127991],[-96.126776393,19.123127963],[-96.126719757,19.122203957]]]
];
const fc=features=>({type:'FeatureCollection',metadatos:{Fuente_informacion_vectorial:'INEGI. Marco Geoestadístico, diciembre de 2025'},totalReg:features.length,features});
const mz=fc(sample.map(([a,b,r])=>({type:'Feature',properties:{cvegeo:'300280037'+a+b,cve_ent:'30',cve_mun:'028',cve_loc:'0037',cve_ageb:a,cve_mza:b},geometry:{type:'MultiPolygon',coordinates:[[r]]}})));
const roads=fc([
 {type:'Feature',properties:{cvegeo:'3002800370157600001',cve_ent:'30',cve_mun:'028',cve_loc:'0037',cvevial:'01576',nomvial:'Novedades',tipovial:'Calle'},geometry:{type:'MultiLineString',coordinates:[[[-96.12731271,19.13571714],[-96.12732606,19.13649258],[-96.12733189,19.13792275]]]}},
 {type:'Feature',properties:{cvegeo:'3002800370022700002',cve_ent:'30',cve_mun:'028',cve_loc:'0037',cvevial:'00227',nomvial:'Ovaciones',tipovial:'Calle'},geometry:{type:'MultiLineString',coordinates:[[[-96.12780309,19.13647269],[-96.12829308,19.13646032]]]}},
 {type:'Feature',properties:{cvegeo:'3002800370024600006',cve_ent:'30',cve_mun:'028',cve_loc:'0037',cvevial:'00246',nomvial:'Dictamen',tipovial:'Avenida'},geometry:{type:'MultiLineString',coordinates:[[[-96.12767754,19.13515749],[-96.12817537,19.13507143]]]}}
]);
// Exercise the actual compiled payload and renderer, no browser or patient data.
const ctx=vm.createContext({ENT:'30',MUN:'028',mz,roads});
const helpers=src.slice(src.indexOf('function featureList('),src.indexOf('async function importMunicipalGeoJSON('));
vm.runInContext(helpers+'\nthis.build=buildInegiPayload;',ctx);
const data=ctx.build(mz,roads);
assert.equal(data.geometries.length,5);assert.equal(data.roadGeometries.length,3);
assert(data.streets.includes('Calle Novedades'));assert(data.streets.includes('Avenida Dictamen'));
assert.match(data.source,/diciembre de 2025/);
for(const [ageb,mza] of sample){
 const a={id:ageb,stateCode:'30',municipalityCode:'028',ageb,preloaded:true};
 assert.equal(M.scope(a).loc,'0037');const e=M.areaEntries(data,a);
 assert.equal(e.length,1);assert.equal(e[0].key,'300280037'+ageb+mza);
 assert.equal(M.areaEntries(data,{...a,localityCode:'0001'}).length,0);
 const p=M.projection(e);assert.match(M.path(e[0].geometry,p),/^M.* Z$/);assert(!M.path(e[0].geometry,p).includes('NaN'));
}
assert.throws(()=>ctx.build({...mz,totalReg:6},roads),/incompleta/);
assert.throws(()=>ctx.build(fc([mz.features[0],mz.features[0]]),roads),/duplicada/);
const foreign=structuredClone(roads.features[0]);foreign.properties.cvegeo='3002900370157600001';
assert.throws(()=>ctx.build(mz,fc([foreign])),/otro municipio/);
console.log('PASS: official INEGI 2025 sample of five AGEB; locality 0037, complete keys, geometry, road names, invalid/partial payload rejected.');
