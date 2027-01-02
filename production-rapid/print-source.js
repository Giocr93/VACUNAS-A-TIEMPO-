// Snapshot of the same data, scope and template used by the official XLSX exporters.
function printSource(kind){
 const f=root.VATOfficialFinal,day=root.document?.getElementById('vatFormatDate')?.value||root.isoToday?.();
 if(!f?.reportAllowed?.()||!f.validCut(day)||!['1a','1b','1c','06p','winter','paloteo'].includes(kind))throw Error('Formato o sesión no autorizada.');
 const u=root.VATIdentity.current(),unit=f.unitId(),cfg=(root.data.coldChainConfigs||[]).find(c=>String(c.unitId)===unit)||{},i=cfg.identity||cfg.unitIdentity||{},user={name:u.name||u.fullName||'',unitName:u.unitName||i.unitName||cfg.unitName||'',clues:u.clues||i.clues||'',institutionName:u.institutionName||i.institutionName||'',stateName:u.stateName||i.stateName||'',jurisdictionName:u.jurisdictionName||i.jurisdictionName||'',municipalityName:u.municipalityName||i.municipalityName||'',localityName:u.localityName||i.localityName||''};
 let rows=f.appRows(day,true),patients=root.data.patients||[],ambiguous=f.ambiguousRows(day,true),model=null,blocked='',empty=false;
 if(kind==='paloteo'){const p=palData(day);if(p.ambiguous||p.model.total!==p.model.classified)blocked='Hay aplicaciones de paloteo pendientes de clasificación o atribución. Corrige antes de imprimir.';empty=!p.model.total;user.name=p.global?(palScope==='unit'?'Concentrado de unidad':p.users.get(palScope)):user.name;model=p.model;rows=[];patients=[]}
 else {if(kind==='winter'){ambiguous=ambiguous.filter(winterFamily);rows=rows.filter(winterFamily)}if(ambiguous.length)blocked='Hay aplicaciones sin unidad o vacunador confirmado. Revisa atribución antes de imprimir.';empty=!rows.length;const ids=new Set(rows.map(v=>String(v.patientId)));patients=patients.filter(p=>ids.has(String(p.id)))}
 const source=JSON.parse(JSON.stringify({kind,day,unit,actor:u.id,user,rows,patients,model,blocked,empty,palScope:kind==='paloteo'?palScope:''}));return {source,signature:JSON.stringify(source)}
}
async function buildPrintWorkbook(snapshot){
 const {source:s}=snapshot,kind=s.kind;let model,result,template=kind==='winter'?'rda_invernal_2026_2027.xlsx':kind==='paloteo'?'paloteo_invernal_2026_2027.xlsx':'rda_1a_1b_1c_06p_combinado.xlsx';
 const r=await fetch('assets/templates/'+template);if(!r.ok)throw Error('Plantilla no disponible.');const bytes=await r.arrayBuffer();
 if(printSource(kind).signature!==snapshot.signature)throw Error('El corte cambió. Abre una vista previa actualizada.');
 if(kind==='paloteo'){model=s.model;result=await generatePaloteo(bytes,model,s.user)}
 else if(kind==='winter'){model=winterPlan(s.rows,s.patients,s.day);result=await generateWinter(bytes,model,s.user)}
 else {model=M.plan(s.rows,s.patients,s.day);result=await generate(bytes,model,s.user,kind)}
 const detail=result.model?.detail||[],issues=detail.filter(x=>x.issues?.length).length;
 return {bytes:result.bytes,issues,blocked:s.blocked,empty:s.empty,missing:!s.user.unitName||(!s.user.clues&&kind!=='winter'&&kind!=='paloteo')}
}
