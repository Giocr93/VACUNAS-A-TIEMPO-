"""Port the validated territorial modules without demo data or new backend."""
from pathlib import Path
MODULES=('module-113-vat-census-review.js','module-114-vat-census-households.js','module-115-vat-census-population.js','module-116-vat-inegi-map.js','module-117-vat-poa-targets.js')
CHANGED=('module-66-vat-v193164-territorial-census.js','module-77-vat-v1931666-census-clinical-hotfix.js')
def replace_once(s,a,b):
 if s.count(a)!=1:raise ValueError('Census anchor mismatch '+a[:100])
 return s.replace(a,b,1)
def patch(OUT):
 OUT=Path(OUT)
 beta=Path(__file__).parent.parent/'beta'
 # Do not auto-select a manzana using three streets or prioritize one sector in ambiguous matches.
 ip=OUT/"js/modules/module-77-vat-v1931666-census-clinical-hotfix.js"
 it=ip.read_text("utf-8")
 ia=it.index("function resolveLocal(prefix='p'){")
 ib=it.index("function inegi()",ia)
 it=it[:ia]+"""function resolveLocal(prefix='p'){const a=addr(prefix),t=territoryPrefix(prefix),core=window.VATCensusReview;if(!core||!t.area||!t.block||t.block.value)return false;const wanted=[a.street,a.between1,a.behind,a.between2],u=window.getCurrentUser?.()||window.currentUser||{},c=core.inspect(localState(),[],u.unitId||u.unit_id||''),found=core.matches(wanted,c.blocks,t.area.value);if(found.length!==1){if(found.length>1)updateStatus(prefix,'Varias manzanas coinciden. Confirma el sector manualmente.');return false}const b=found[0];t.area.value=b.areaId;window.vatPatientTCAreaChanged?.(prefix);t.block.value=b.id;window.vatPatientTCBlockChanged?.(prefix);updateStatus(prefix,'Coincidencia de cuatro calles. Confirma la manzana y el número de vivienda antes de guardar.');return true}
 """+it[ib:]
 ip.write_text(it,"utf-8")
 # INEGI BETA: individual confirmed association, preserve validated streets and large public geometry cache.
 ip=OUT/"js/modules/module-77-vat-v1931666-census-clinical-hotfix.js"
 it=ip.read_text("utf-8")
 it=replace_once(it,"function inegi(){try{return JSON.parse(localStorage.getItem(INEGI_KEY)||'null')}catch(_){return null}}", """let inegiMemory=null;
 function inegi(){if(inegiMemory)return inegiMemory;try{return JSON.parse(localStorage.getItem(INEGI_KEY)||'null')}catch(_){return null}}
 async function storeInegi(payload){inegiMemory=payload;try{localStorage.setItem(INEGI_KEY,JSON.stringify(payload));return true}catch(_){}try{if(window.VATStorage?.put){await window.VATStorage.put(INEGI_KEY,payload,{entity:'publicInegiGeometry'});return true}}catch(_){}return false}
 async function recoverInegi(){try{const d=await window.VATStorage?.get?.(INEGI_KEY);if(d?.geometries?.length&&(!inegi()?.at||String(d.at)>String(inegi().at))){inegiMemory=d;fillDatalists()}}catch(_){}}
 setTimeout(recoverInegi,200);
 """)
 it=replace_once(it,"localStorage.setItem(INEGI_KEY,JSON.stringify(payload));fillDatalists();updateStatus(prefix,", "const persisted=await storeInegi(payload);fillDatalists();updateStatus(prefix,")
 it=replace_once(it,'return payload}catch(e){const old=inegi();', "if(!persisted)updateStatus(prefix,'INEGI disponible en esta sesión; el dispositivo no pudo guardar la copia para uso sin conexión.');return payload}catch(e){const old=inegi();")
 # Never guess a full INEGI key or change an existing street boundary from a background refresh.
 ia=it.index("function linkManualBlock(b,d=inegi()){")
 ib=it.index("function entryForLocalBlock",ia)
 it=it[:ia]+"""function linkManualBlock(b,d=inegi()){if(!b?.inegiMapValidated||!b.inegiGeoKey)return null;return (d?.geometries||[]).find(g=>String(g.geoKey)===String(b.inegiGeoKey))||null}
 """+it[ib:]
 ia=it.index(" function entryForLocalBlock(")
 ib=it.index("function cacheHealthy(",ia)
 it=it[:ia]+"""function entryForLocalBlock(b,a,d){return linkManualBlock(b,d)}
 """+it[ib:]
 # The previous normalizer stripped "Calle/Avenida" before comparing the prefix,
 # so startsWith("") always discarded the official road type.
 it=replace_once(it,"if(!type||/NINGUNO/i.test(type)||norm(name).startsWith(norm(type)))return name;","const canon=x=>String(x).normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toUpperCase().trim();if(!type||/NINGUNO/i.test(type)||canon(name)===canon(type)||canon(name).startsWith(canon(type)+' '))return name;")
 # Validate official feature identity and geometry before replacing the cache.
 it=replace_once(it,"const mf=featureList(mz),rf=featureList(roads),mapped={},geometries=[],allStreets=","const mf=featureList(mz),rf=featureList(roads),mapped={},geometries=[],seenGeo=new Set(),shortDuplicates=new Set(),allStreets=")
 it=replace_once(it,"if(!ageb||!mza)continue;const entry={geoKey:geo||`${ageb}|${mza}`","if(!/^30028[0-9]{4}[0-9]{3}[0-9A-Z][0-9]{3}$/.test(geo)||geo.slice(9,13)!==ageb||geo.slice(13)!==mza||!['Polygon','MultiPolygon'].includes(f.geometry?.type)||!f.geometry.coordinates?.length||seenGeo.has(geo))throw Error('Manzana INEGI inválida o duplicada: '+geo);seenGeo.add(geo);const entry={geoKey:geo")
 it=replace_once(it,"mapped[`${ageb}|${mza}`]=entry;geometries.push(entry)","const short=ageb+'|'+mza;if(mapped[short]){delete mapped[short];shortDuplicates.add(short)}else if(!shortDuplicates.has(short))mapped[short]=entry;geometries.push(entry)")
 it=replace_once(it,"const roadGeometries=rf.map(f=>({label:roadLabel(f),geometry:f.geometry||null}))","if((mz?.totalReg!=null&&Number(mz.totalReg)!==mf.length)||(roads?.totalReg!=null&&Number(roads.totalReg)!==rf.length))throw Error('Respuesta INEGI incompleta');if(rf.some(f=>{const k=String(prop(f,'cvegeo','cve_geo'));return k?!k.startsWith(ENT+MUN):String(prop(f,'cve_ent'))!==ENT||String(prop(f,'cve_mun'))!==MUN}))throw Error('Vialidades de otro municipio');const roadGeometries=rf.map(f=>({label:roadLabel(f),locality:String(prop(f,'cve_loc')||'').padStart(4,'0'),geometry:f.geometry||null}))")
 it=replace_once(it,"source:'INEGI Marco Geoestadístico · municipio 30/028'","source:String(mz?.metadatos?.Fuente_informacion_vectorial||'INEGI Marco Geoestadístico')+' · municipio 30/028'")
 ia=it.index("function applyInegiToLocal(d={blocks:{}}){")
 ib=it.index("function fillDatalists()",ia)
 it=it[:ia]+"""function applyInegiToLocal(){const st=localState(),api=window.VATTerritorialCensus,bs=st.blocks||[];return{filled:bs.filter(b=>api?.blockConfigured?.(b)).length,partial:bs.filter(b=>!api?.blockConfigured?.(b)).length,total:bs.length,ambiguous:bs.filter(b=>b.inegiNeedsSectorDisambiguation).length,manual:bs.filter(b=>b.boundarySource==='MANUAL').length}}
 """+it[ib:]
 # Legacy sequential assignment is superseded by explicit one-to-one binding.
 ia=it.index("function mapSave(){")
 ib=it.index("function openMapSelector(",ia)
 it=it[:ia]+"""function mapSave(){window.VATInegiMapBETA?.open?.(window.__vatInegiMapState?.areaId);document.getElementById('vatInegiMapModal')?.remove()}
 """+it[ib:]
 ia=it.index("function streetsForGeometry(")
 it=it[:ia]+"""async function importMunicipalGeoJSON(mz,roads){const mf=featureList(mz),rf=featureList(roads),prefix=ENT+MUN;if(!mf.length||!rf.length)throw Error('Selecciona los dos archivos GeoJSON del municipio.');if(mf.some(f=>!String(prop(f,'cvegeo','cve_geo')).startsWith(prefix)))throw Error('Las manzanas no corresponden a Boca del Río.');if(rf.some(f=>{const k=String(prop(f,'cvegeo','cve_geo')),e=String(prop(f,'cve_ent')),m=String(prop(f,'cve_mun'));return k?!k.startsWith(prefix):!(e.padStart(2,'0')===ENT&&m.padStart(3,'0')===MUN)}))throw Error('Las vialidades no corresponden a Boca del Río.');const d=buildInegiPayload(mz,roads);if(!cacheHealthy(d))throw Error('El catálogo es incompleto; no se reemplazó el anterior.');d.source='GeoJSON municipal importado por personal · verificar procedencia INEGI';await storeInegi(d);fillDatalists();return d}
 """+it[ia:]
 it=replace_once(it,"cache:inegi,resolveLocal,","cache:inegi,streetsForGeometry,importMunicipalGeoJSON,resolveLocal,")
 it=replace_once(it,"function streetsForGeometry(entry,d){if(!entry?.geometry)return{streets:[],rotation:0,confidence:'partial'};const roads=(d?.roadGeometries||[]).map(r=>","function streetsForGeometry(entry,d){if(!entry?.geometry)return{streets:[],rotation:0,confidence:'partial'};const loc=String(entry.geoKey||entry.key||'').slice(5,9),roads=(d?.roadGeometries||[]).filter(r=>!r.locality||r.locality===loc).map(r=>")
 ip.write_text(it,"utf-8")
 hp=OUT/"js/modules/module-66-vat-v193164-territorial-census.js"
 ht=hp.read_text("utf-8")
 # Never prune a saved empty home or family metadata when reducing the expected count.
 ht=replace_once(ht,"||h.lot||h.notes||visitsByHome.has(h.id)","||!h.placeholder||h.reportedResidents!=null||(h.families||[]).length||h.lot||h.notes||visitsByHome.has(h.id)")
 ht=replace_once(ht,"x.inegiNeedsSectorDisambiguation=false;try{window.VATINEGI", "x.inegiNeedsSectorDisambiguation=false;x.inegiNeedsReview=false;try{window.VATINEGI")
 # Existing assignment API is also used from the expediente: reject duplicate or foreign links and retain families on same-home edits.
 ha=ht.index("function assignPatient(patientId,")
 hb=ht.index("window.vatTCLinkFromCare",ha)
 ht=ht[:ha]+"""function assignPatient(patientId,areaId,blockId,homeNumber,streets=[],activity='Vinculación desde expediente'){
  patientId=String(patientId||'');homeNumber=Number(homeNumber);
  if(!patientId||!areaId||!blockId||!Number.isSafeInteger(homeNumber)||homeNumber<1||homeNumber>9999)throw Error('Selecciona AGEB/sector, manzana y consecutivo entero de vivienda.');
  const u=window.VATUnitContext?.currentUnit?.()||'',rows=window.data?.patients||[],review=window.VATCensusReview?.inspect(census,rows,u),r=review?.rows.find(x=>x.id===patientId),pp=rows.find(x=>String(x.id)===patientId);
  if(!u||!r||!pp||r.status==='review')throw Error('Paciente o vínculo requiere revisión en la unidad activa.');
  const b=census.blocks.find(x=>x.id===blockId),a=census.areas.find(x=>x.id===areaId);
  if(!a||!b||b.areaId!==areaId||!review.byBlock.has(String(blockId)))throw Error('La manzana no corresponde al AGEB/sector o unidad.');
  const matches=census.homes.filter(x=>x.blockId===blockId&&Number(x.consecutive)===homeNumber);
  if(matches.length>1)throw Error('Hay viviendas duplicadas en esta manzana.');
  let h=matches[0];if(h&&((h.unitId&&String(h.unitId)!==String(u))||!['0','1','2','6'].includes(String(h.status||'0'))))throw Error('Revisa el tipo de inmueble o la unidad de la vivienda.');
  const previous=assignmentFor(patientId),moving=previous&&previous.home.id!==h?.id;
  if(moving&&!window.confirm('El paciente ya está vinculado a otra vivienda. ¿Confirmas actualizar su domicilio censal y retirarlo del grupo familiar anterior?'))throw Error('No se modificó la ubicación censal.');
  if(b.inegiNeedsReview||b.inegiNeedsSectorDisambiguation)throw Error('Confirma la delimitación de esta manzana desde el Censo.');
  const snapB={...b},oldH=h?{...h}:null,prevH=moving?{...previous.home}:null,snapP={...pp},visLen=census.visits.length,created=!h;
  function restore(obj,snap){for(const k of Object.keys(obj))if(!(k in snap))delete obj[k];Object.assign(obj,snap)}
  if(!blockConfigured(b)){if(streets.length!==4||!streets.every(realStreet)||!window.VATCensusReview.signature(streets))throw Error('Captura y confirma cuatro calles distintas en la manzana.');setBlockStreets(b,streets)}
  if(!h){h={id:uid('home'),unitId:u,blockId,consecutive:homeNumber,lot:'',status:'1',patientIds:[],placeholder:false};census.homes.push(h)}
  if(moving){previous.home.patientIds=(previous.home.patientIds||[]).filter(id=>String(id)!==patientId);previous.home.families=(previous.home.families||[]).map(f=>({...f,patientIds:(f.patientIds||[]).filter(id=>String(id)!==patientId)}))}
  h.patientIds=[...new Set([...(h.patientIds||[]).map(String),patientId])];h.placeholder=false;if(h.status==='0')h.status='1';b.totalHomes=Math.max(Number(b.totalHomes)||0,homeNumber);
  if(!previous||moving)census.visits.push({id:uid('visit'),homeId:h.id,date:today(),activity,kind:'identity_link',notes:'Paciente vinculado a su ubicación censal.',createdAt:new Date().toISOString()});
  function rollback(){restore(b,snapB);if(created)census.homes=census.homes.filter(x=>x!==h);else restore(h,oldH);if(moving)restore(previous.home,prevH);census.visits.length=visLen;restore(pp,snapP)}
  if(!persist()){rollback();throw Error('No se guardó la ubicación censal.')}
  Object.assign(pp,{ageb:a.ageb||'',censusAgeb:a.ageb||'',sector:a.sector||'',censusSector:a.sector||'',manzana:b.code||'',blockCode:b.code||'',casa:homeNumber,homeNumber,censusLocationUpdatedAt:new Date().toISOString()});
  try{if(typeof window.save!=='function'||window.save()===false)throw Error('No se guardó el expediente.')}catch(e){rollback();if(!persist())throw Error('Revisa el almacenamiento: no se pudo revertir el vínculo censal.');throw Error('No se guardó el expediente; vínculo censal revertido.')}
  return assignmentFor(patientId);
 }
 """+ht[hb:]
 hp.write_text(ht,"utf-8")
 cp=OUT/"js/modules/module-66-vat-v193164-territorial-census.js"
 ct=cp.read_text("utf-8")
 ca=ct.index("function populationMatrix(){")
 cb=ct.index("function summary(){",ca)
 ct=ct[:ca]+"""function populationMatrix(){return '<section class="card" id="vatCensusPopulationBETA"><p>Calculando población de la unidad…</p></section>'}
 function analytics(){return ''}
 """+ct[cb:]
 # The household module already renders the validated block metrics, so avoid duplicate old counters.
 ca=ct.index("function summary(){")
 cb=ct.index("function rotatedStreets",ca)
 # Keep helpers between summary and rotatedStreets, if present.
 ce=ct.index("\n",ca)
 ct=ct[:ca]+"function summary(){return ''}"+ct[ce:]
 cp.write_text(ct,"utf-8")
 # Native state is already physically scoped by VATUnitContext's localStorage redirect.
 # The module used to retain an old in-memory census when the active unit changed.
 ct=cp.read_text()
 ct=replace_once(ct,'let census=state();','''let census=blank(),censusUnit='';
 function activeCensusUnit(){const u=window.VATIdentity?.current?.(),ctx=window.VATUnitContext,id=String(ctx?.currentUnit?.()||'');return u&&id&&ctx?.ready?.()&&String(ctx.identityUnit?.(u)||'')===id&&document.getElementById('app')&&!document.getElementById('app').classList.contains('hidden')?id:''}
 function allowedCensus(){return !!(activeCensusUnit()&&window.VATIdentity?.allowed?.('nominalCensus'))}
 function ensureScope(){const id=activeCensusUnit();if(id!==censusUnit){censusUnit=id;census=id?state():blank()}return id}
 window.addEventListener('vat:unit-context-changed',()=>{ensureScope();document.getElementById('vatTCModal')?.remove();if(document.querySelector('#view .vat-territory-head'))render()});''')
 ct=replace_once(ct,'function persist(){\n try{','function persist(){\n if(!activeCensusUnit()||activeCensusUnit()!==censusUnit)return false;\n try{')
 ct=replace_once(ct,'function preloadTerritory(){\n if(census.catalogVersion===CATALOG_VERSION)return;', '''function preloadTerritory(){
 if(!ensureScope()||!allowedCensus()||census.catalogVersion===CATALOG_VERSION)return;
 // Never seed a different unit or overwrite a configured territorial catalogue.
 if(census.areas.length||census.blocks.length||census.homes.length)return;
 const u=window.VATIdentity?.current?.()||{},name=String(u.unitName||u.unit||u.units?.name||'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase();
 if(!/centro de salud venustiano carranza/.test(name))return;''')
 ct=replace_once(ct,'function render(){census=state();document.getElementById(\'view\').innerHTML=',"""function render(){if(!ensureScope()||!allowedCensus()){document.getElementById('view').innerHTML='<div class="notice">Censo no disponible: verifica la sesión y unidad operativa.</div>';return}census=state();document.getElementById('view').innerHTML=""")
 ct=replace_once(ct,'function patient(id){return (window.data?.patients||[]).find(x=>String(x.id)===String(id))}',"""function patient(id){if(!ensureScope())return null;return window.VATCensusReview?.inspect(census,window.data?.patients||[],censusUnit).rows.find(x=>x.id===String(id))?.p||null}""")
 ct=replace_once(ct,"(window.data?.patients||[]).slice().sort((a,b)=>full(a).localeCompare(full(b),'es'))","(window.VATCensusReview?.inspect(census,window.data?.patients||[],ensureScope()).rows.map(r=>r.p)||[]).sort((a,b)=>full(a).localeCompare(full(b),'es'))")
 ct=replace_once(ct,'function assignmentFor(patientId){const h=linkedHome(patientId);','function assignmentFor(patientId){if(!ensureScope())return null;const r=window.VATCensusReview?.inspect(census,window.data?.patients||[],censusUnit).rows.find(x=>x.id===String(patientId));if(r?.status!==\'linked\')return null;const h=r.homes[0];')
 ct=replace_once(ct,"const u=window.VATUnitContext?.currentUnit?.()||'',rows=window.data?.patients||[]","const u=ensureScope(),rows=window.data?.patients||[]")
 ct=replace_once(ct,"pp=rows.find(x=>String(x.id)===patientId)","pp=r?.p")
 ct=replace_once(ct,"if(!u||!r||!pp||r.status==='review')","if(!u||!window.VATIdentity?.allowed?.('patients')&&!allowedCensus()||!r||!pp||r.status==='review')")
 ct=replace_once(ct,"if(b.inegiNeedsReview||b.inegiNeedsSectorDisambiguation)","if(b.inegiNeedsReview||b.inegiNeedsSectorDisambiguation)")
 ct=replace_once(ct,"censusLocationUpdatedAt:new Date().toISOString()});","censusLocationUpdatedAt:new Date().toISOString(),censusPending:false});")
 ct=replace_once(ct,"state:()=>census,render,symbols","state:()=>{ensureScope();return census},unit:activeCensusUnit,allowed:allowedCensus,render,symbols")
 ct=replace_once(ct,"window.nominalCensus=function(){preloadTerritory();render()};","window.nominalCensus=function(){if(ensureScope()&&allowedCensus())preloadTerritory();render()};")
 # Legacy manual import/cloud snapshot flows have no reliable unit stamp; gate
 # them for this candidate rather than silently modifying other unit records.
 ct=replace_once(ct,"window.nominalCensus=function(){if(ensureScope()&&allowedCensus())preloadTerritory();render()};","""window.nominalCensus=function(){if(ensureScope()&&allowedCensus())preloadTerritory();render()};
 for(const name of ['vatTCCloudPush','vatTCCloudPull','vatTCImport'])window[name]=()=>alert('Importación y sincronización territorial pendientes de revisión por unidad. El censo local se conserva.');
 for(const name of ['vatTCSelectArea','vatTCSelectBlock','vatTCNewArea','vatTCEditArea','vatTCSaveArea','vatTCDeleteArea','vatTCNewBlock','vatTCEditBlock','vatTCSaveBlock','vatTCDeleteBlock','vatTCExport','vatTCRotateBlock','vatTCReadMap','vatTCNewHome','vatTCEditHome','vatTCSaveHome','vatTCUnlink','vatTCSaveVisit']){
  const original=window[name];if(typeof original==='function')window[name]=function(...args){if(!allowedCensus()||!ensureScope())return false;return original.apply(this,args)}
 }
 """)
 # Official municipal API (2025-12): all five listed AGEB belong to locality Veracruz 0037.
 ct=replace_once(ct,"municipality:'Boca del Río',locality:seed.locality||''","municipality:'Boca del Río',municipalityCode:'028',localityCode:['0286','0680','0695','0708','0888'].includes(seed.ageb)?'0037':'',locality:seed.locality||''")
 # Old imported snapshots may contain explicitly foreign rows. Keep them intact, but
 # do not expose them in the legacy map or allow a destructive territorial edit.
 ct=replace_once(ct,"function allowedCensus(){","function foreignCensus(){return [...census.areas,...census.blocks,...census.homes,...census.visits].some(x=>[x.unitId,x.unit_id,x.registeredUnitId].filter(Boolean).some(v=>String(v)!==censusUnit))}\n function allowedCensus(){")
 ct=replace_once(ct,"census=state();document.getElementById('view').innerHTML=setup()+populationMatrix()+identification()+areaOverview()+analytics()+map()+legend()+population()","census=state();if(foreignCensus()){document.getElementById('view').innerHTML='<div class=\"notice\">Hay registros territoriales de otra unidad en el respaldo local. Se conservaron sin cambios. Revisa la procedencia antes de modificar el catálogo.</div>'+populationMatrix();return}document.getElementById('view').innerHTML=setup()+populationMatrix()+identification()+areaOverview()+analytics()+map()+legend()+population()")
 ct=replace_once(ct,"if(!activeCensusUnit()||activeCensusUnit()!==censusUnit)return false;","if(!activeCensusUnit()||activeCensusUnit()!==censusUnit||foreignCensus())return false;")
 # Keep heavy croquis isolated (the old unscoped IndexedDB key remains untouched).
 ct=replace_once(ct,"const maps=heavyMapPayload();if(!Object.keys(maps).length","const id=activeCensusUnit(),maps=heavyMapPayload();if(!id||id!==censusUnit||!Object.keys(maps).length")
 ct=replace_once(ct,"window.VATStorage.put(MAP_STORE_KEY,maps,{entity:'territorialCensusMaps',unitId:window.VATUnitContext?.currentUnit?.()||null})","window.VATStorage.put(MAP_STORE_KEY+':'+id,maps,{entity:'territorialCensusMaps',unitId:id})")
 ct=replace_once(ct,"if(!window.VATStorage?.get)return;try{const maps=await window.VATStorage.get(MAP_STORE_KEY);if(!maps","const id=ensureScope();if(!id||!window.VATStorage?.get)return;try{const maps=await window.VATStorage.get(MAP_STORE_KEY+':'+id);if(id!==activeCensusUnit()||id!==censusUnit||!maps")
 ct=replace_once(ct,"setTimeout(()=>hydrateHeavyMaps(),300);","setTimeout(()=>hydrateHeavyMaps(),300);window.addEventListener('vat:unit-context-changed',()=>{if(activeCensusUnit())hydrateHeavyMaps()});")
 ct=replace_once(ct,"if(!allowedCensus()||!ensureScope())return false;return original.apply(this,args)","if(!allowedCensus()||!ensureScope())return false;if(name==='vatTCDeleteArea'||name==='vatTCDeleteBlock'){const ids=new Set(census.blocks.filter(b=>name==='vatTCDeleteArea'?b.areaId===args[0]:b.id===args[0]).map(b=>b.id));if(census.homes.some(h=>ids.has(h.blockId)&&((h.patientIds||[]).length||(h.families||[]).length||h.reportedResidents!=null||census.visits.some(v=>v.homeId===h.id)))){alert('No se puede eliminar una manzana o sector con información censal. Revisa sus viviendas primero.');return false}}return original.apply(this,args)")
 cp.write_text(ct)
 # No background changes to boundaries; strict unit scope and four-way match.
 it=ip.read_text()
 it=replace_once(it,"u=window.getCurrentUser?.()||window.currentUser||{},c=core.inspect(localState(),[],u.unitId||u.unit_id||'')","u=window.VATTerritorialCensus?.unit?.(),c=core.inspect(localState(),[],u||'')")
 it=replace_once(it,"if(!core||!t.area||!t.block||t.block.value)return false;","if(!core||!window.VATTerritorialCensus?.unit?.()||!t.area||!t.block||t.block.value)return false;")
 it=replace_once(it,"if(!api)","if(!api)") if False else it
 # Legacy selector always routes to the confirmed one-to-one map, never sequential save.
 it=replace_once(it,"openMapSelector,mapRender:renderInegiMapper","openMapSelector:(id)=>window.VATInegiMapBETA?.open?.(id),mapRender:renderInegiMapper")
 ip.write_text(it)
 for src,dest in zip(('census-worklist.js','census-households.js','census-population.js','inegi-map.js','poa-targets.js'),MODULES):
  s=(beta/src).read_text()
  s=s.replace('VAT BETA','VAT candidata').replace('configuración local BETA','configuración local por unidad')
  # UI access derives only from the verified operational context. No role/name fallback.
  import re
  if src=='census-worklist.js':
   start=s.index('unit=()=>{');end=s.index(',model=()=>',start)
   s=s[:start]+"unit=()=>api()?.allowed?.()?str(api().unit()):''"+s[end:]
   a=s.index('function demoBlock()');b=s.index('function header(',a);s=s[:a]+s[b:]
   a=s.index("+(unit()==='00000000");b=s.index("+'<div class=\"vcr-controls",a);s=s[:a]+s[b:]
   s=replace_once(s,"const demo=modal.querySelector('[data-demo]');if(demo)demo.onclick=demoBlock;","")
   s=replace_once(s,"function open(){close();","function open(){close();if(!unit())return;")
   s=replace_once(s,"if(!host||!api()?.state||","if(!host||!unit()||!api()?.state||")
   s=replace_once(s,"const inUnit=(p,unit)=>!unitOf(p)||!unit||unitOf(p)===str(unit);","const inUnit=(p,unit)=>!!unit&&!p?.demoFixture&&[p.unitId,p.unit_id,p.registeredUnitId].map(str).filter(Boolean).every(v=>v===str(unit));")
   s=replace_once(s,"p.active===false||p.deleted||p._deleted||!inUnit(p,unit)","p.active===false||p.deleted||p._deleted||p._globalReference||p.readOnlyGlobal||!unitOf(p)||!inUnit(p,unit)")
   # Status review for non-residential or duplicate dwelling slots; don't count as residents.
   s=replace_once(s,"const status=all.length>1||all.length!==homes.length?'review':homes.length?'linked':'pending';","const bad=homes.some(h=>!['0','1','2','6'].includes(str(h.status||'0'))||(s.homes||[]).filter(x=>str(x.blockId)===str(h.blockId)&&Number(x.consecutive)===Number(h.consecutive)).length>1);const status=bad||all.length>1||all.length!==homes.length?'review':homes.length?'linked':'pending';")
   s=s.replace("window.VATCensusReview","window.VATCensusReview")
   s=replace_once(s,"new MutationObserver(inject).observe(doc.body,{childList:true,subtree:true});inject();","root.addEventListener('vat:unit-context-changed',close);new MutationObserver(inject).observe(doc.body,{childList:true,subtree:true});inject();")
   # Actionable pending queue, aggregated only from unit-scoped census review rows.
   s=replace_once(s,'const core={norm,signature,patientStreets,usable,inspect,matches,validate};', '''function colonyKey(p){return norm(address(p).colony)||'__SIN_COLONIA__'}
function pendingColonies(m){const groups=new Map();for(const r of m.rows){if(r.status!=='pending')continue;const key=colonyKey(r.p),a=address(r.p),g=groups.get(key)||{key,label:str(a.colony)||'Sin colonia registrada',total:0,missingStreet:0};g.total++;if(!str(a.street))g.missingStreet++;groups.set(key,g)}return [...groups.values()].sort((a,b)=>b.total-a.total||a.label.localeCompare(b.label,'es'))}
const core={norm,signature,patientStreets,usable,inspect,matches,validate,pendingColonies};''')
   s=replace_once(s,"query='',filter='pending';","query='',filter='pending',colony='';")
   s=replace_once(s,"function open(){close();if(!unit())return;","function open(status='pending',key=''){close();if(!unit())return;")
   s=replace_once(s,"query='';filter='pending';list()","query='';filter=['pending','review','linked'].includes(status)?status:'pending';colony=filter==='pending'?key:'';list()")
   s=replace_once(s,"+'<div data-results></div>';","+ '<div data-results></div>';") if "+'<div data-results></div>';" in s else s
   s=replace_once(s,"</label></div><div data-results></div>';modal.querySelector",'''</label><label data-colony-wrap>Colonia<select data-colony><option value="">Todas</option>'+pendingColonies(m).map(g=>option(g.key,g.label+' ('+g.total+')')).join('')+'</select></label></div><div data-results></div>';modal.querySelector''')
   s=replace_once(s,"f.onchange=()=>{filter=f.value;currentPage=0;list()};","f.onchange=()=>{filter=f.value;colony='';currentPage=0;list()};const cs=modal.querySelector('[data-colony]');cs.value=colony;if(filter!=='pending')modal.querySelector('[data-colony-wrap]').hidden=true;cs.onchange=()=>{colony=cs.value;currentPage=0;results()};")
   s=replace_once(s,"x.status===filter&&norm(","x.status===filter&&(!colony||colonyKey(x.p)===colony)&&norm(")
   a=s.index('function inject(){');b=s.index('const style=',a)
   s=s[:a]+'''function inject(){const host=doc.querySelector('#view .vat-territory-head');if(!host||!unit()||!api()?.state||host.querySelector('[data-census-review]'))return;const m=model(),groups=pendingColonies(m),box=doc.createElement('div');box.setAttribute('data-census-review','');box.className='vcr-summary';const pct=m.counts.total?Math.round(100*m.counts.linked/m.counts.total):0;box.innerHTML='<div style="width:100%"><h3>Sectorización de pacientes</h3><p><b>'+pct+'%</b> de expedientes registrados vinculados a vivienda ('+m.counts.linked+' de '+m.counts.total+')</p><progress max="100" value="'+pct+'" aria-label="Expedientes vinculados" style="width:100%"></progress><div class="vcr-choices"><button class="btn primary" data-status="pending">'+m.counts.pending+' sin sectorizar</button><button class="btn secondary" data-status="review">'+m.counts.review+' por revisar</button><button class="btn secondary" data-status="linked">'+m.counts.linked+' vinculados</button></div>'+(groups.length?'<details><summary>Revisar pendientes por colonia</summary>'+groups.map(g=>'<div class="vcr-person"><div><b>'+esc(g.label)+'</b><small>'+g.total+' pendientes · '+g.missingStreet+' sin calle registrada</small></div><button type="button" class="btn secondary" data-pending-colony="'+esc(g.key)+'">Revisar</button></div>').join('')+'</details>':'')+'</div>';box.querySelectorAll('[data-status]').forEach(b=>b.onclick=()=>open(b.dataset.status));box.querySelectorAll('[data-pending-colony]').forEach(b=>b.onclick=()=>open('pending',b.dataset.pendingColony));host.appendChild(box)}
'''+s[b:]
  elif src=='census-households.js':
   s=replace_once(s,"unit=()=>S(root.VATUnitContext?.currentUnit?.()||user().unitId||user().unit_id)","unit=()=>api()?.allowed?.()?S(api().unit()):''")
   s=replace_once(s,"function commit(apply,rollback){try{apply();","function commit(apply,rollback){if(!unit()||unit()!==openUnit)throw Error('Cambió la unidad activa.');try{apply();")
   s=s.replace("new MutationObserver(inject).observe(doc.body,{subtree:true,childList:true});","root.addEventListener('vat:unit-context-changed',close);new MutationObserver(inject).observe(doc.body,{subtree:true,childList:true});")
  elif src=='census-population.js':
   s=replace_once(s,"unit=()=>S(root.VATUnitContext?.currentUnit?.()||root.getCurrentUser?.()?.unitId||root.getCurrentUser?.()?.unit_id)","unit=()=>api()?.allowed?.()?S(api().unit()):''")
   s=replace_once(s,"metric('Pacientes registrados',m.counts.total)","metric('Pacientes registrados',m.counts.total)")
   s=replace_once(s,"La población registrada no equivale automáticamente a población residente.","La población registrada no equivale automáticamente a población residente. Se excluyen referencias globales y registros sin unidad confirmada.")
   s=s.replace("root.VATCensusPopulation={...core,draw};","root.VATCensusPopulation={...core,draw};")
  elif src=='inegi-map.js':
   s=replace_once(s,"unit=()=>S(root.VATUnitContext?.currentUnit?.()||root.getCurrentUser?.()?.unitId)","unit=()=>api()?.allowed?.()?S(api().unit()):''")
   s=replace_once(s,"let modal,areaId='',chosen='',zoom=1;","let modal,areaId='',chosen='',zoom=1,openUnit='';")
   s=replace_once(s,"function open(id){close();const aa=areas();","function open(id){close();if(!unit())return;openUnit=unit();const aa=areas();")
   s=replace_once(s,"function draw(){if(!modal)return;","function draw(){if(!modal)return;if(!unit()||unit()!==openUnit){close();return}")
   s=replace_once(s,"if(!unit())throw Error('Unidad operativa no identificada.');","if(!unit()||unit()!==openUnit)throw Error('Unidad operativa cambió.');")
   s=replace_once(s,"if(!host||host.querySelector('[data-inegi-touch]'))","if(!host||!unit()||host.querySelector('[data-inegi-touch]'))")
   s=replace_once(s,"if(inegi())inegi().openMapSelector=open;","root.addEventListener('vat:unit-context-changed',close);if(inegi())inegi().openMapSelector=open;")
  elif src=='poa-targets.js':
   s=replace_once(s,"unit=()=>S(root.VATUnitContext?.currentUnit?.()||session().unitId||session().unit_id)","unit=()=>root.VATTerritorialCensus?.allowed?.()?S(root.VATTerritorialCensus.unit()):''")
   s=replace_once(s,"if(v.deleted||v._deleted||v.cancelled","if(v._globalHistoryReference||v.readOnlyGlobal||v.deleted||v._deleted||v.cancelled")
   s=s.replace("v.applicationUnitId,v.appliedUnitId","v.applicationUnitId,v.appliedUnitId,v.appliedAtUnitId")
   s=s.replace("new MutationObserver(inject).observe(doc.body,{subtree:true,childList:true});","root.addEventListener('vat:unit-context-changed',close);new MutationObserver(inject).observe(doc.body,{subtree:true,childList:true});")
  if src=='census-households.js':
   s=replace_once(s,"(h.unitId&&S(h.unitId)!==unit)","[h.unitId,h.unit_id,h.registeredUnitId].map(S).filter(Boolean).some(v=>v!==S(unit))")
  if src=='inegi-map.js':
   s=replace_once(s,"loc=S(a?.localityCode);","loc=S(a?.localityCode)||(((!ent||pad(ent,2)==='30')&&(!mun||pad(mun,3)==='028')&&(a?.preloaded||/BOCA DEL R[IÍ]O/i.test(a?.municipality||'')||pad(mun,3)==='028')&&['0286','0680','0695','0708','0888'].includes(pad(up(a?.ageb),4)))?'0037':'');")
   s=replace_once(s,"+' geometrías oficiales en este AGEB. Los sectores de la unidad se vinculan por separado.'","+' geometrías oficiales en este AGEB (localidad '+(scope(a)?.loc||'por confirmar')+'). Los sectores de la unidad se vinculan por separado.'")
  if src=='inegi-map.js':
   s=replace_once(s,"const hs=(s.homes||[]).filter(h=>S(h.blockId)===S(b.id))","const hs=(s.homes||[]).filter(h=>S(h.blockId)===S(b.id)&&[h.unitId,h.unit_id,h.registeredUnitId].map(S).filter(Boolean).every(v=>v===S(unit)))")
  (OUT/'js/modules'/dest).write_text(s)

