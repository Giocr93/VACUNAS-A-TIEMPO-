// Defaults requested for Centro de Salud Venustiano Carranza only.
// INEGI: 30/028/0037 Veracruz; 30/028/0001 Boca del Río.
// Never mutate the patient, override an explicit code, or derive AGEB from clinic location.
function rdaResidence(p,user={}){
 const addr=p.address||{},val=(...xs)=>String(xs.find(x=>x!=null&&String(x).trim()!=='')??'').trim(),n=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();
 const code=(x,len)=>{x=val(x);return /^\d+$/.test(x)&&x.length<=len?x.padStart(len,'0'):''};
 let state=val(p.addressState,addr.state,p.censusStateName),mun=val(p.addressMunicipality,addr.municipality,p.censusMunicipalityName),loc=val(p.addressLocality,addr.locality,p.censusLocalityName);
 let sc=code(val(p.addressStateCode,addr.stateCode,p.censusStateCode),2),mc=code(val(p.addressMunicipalityCode,addr.municipalityCode,p.censusMunicipalityCode),3),lc=code(val(p.addressLocalityCode,addr.localityCode,p.censusLocalityCode),4);
 const ver=x=>/^(VER|VERACRUZ|VERACRUZ DE IGNACIO DE LA LLAVE)$/.test(n(x)),boca=x=>n(x)==='BOCA DEL RIO';
 const unitLocal=/\b(?:CENTRO DE SALUD|C S|CS) VENUSTIANO CARRANZA\b/.test(n(user.unitName))&&(!user.stateName||ver(user.stateName));
 // Explicit contrary geography prevents the default from leaking to other patients.
 const stateCompatible=(!state||ver(state))&&(!sc||sc==='30'),munCompatible=(!mun||boca(mun))&&(!mc||mc==='028');
 if(!sc&&ver(state))sc='30';
 if(stateCompatible&&(unitLocal||sc==='30')&&boca(mun)&&!mc){sc=sc||'30';mc='028'}
 if(unitLocal&&stateCompatible&&munCompatible){
  sc=sc||'30';mc=mc||'028';state=state||'VERACRUZ';mun=mun||'BOCA DEL RÍO';
  if(!lc){if(!loc||ver(loc)||n(loc)==='VENUSTIANO CARRANZA'||n(loc)==='V CARRANZA')lc='0037';else if(boca(loc))lc='0001'}
 }
 if(sc==='30'&&!state)state='VERACRUZ';
 if(sc==='30'&&mc==='028'&&!mun)mun='BOCA DEL RÍO';
 if(sc==='30'&&mc==='028'){if(lc==='0037')loc='VERACRUZ';else if(lc==='0001')loc='BOCA DEL RÍO'}
 const raw=val(p.censusAgeb,p.agebCode,p.ageb,addr.ageb).toUpperCase().replace(/-/g,'');const ageb=/^\d{3}[0-9A-Z]$/.test(raw)?raw:/^\d{1,3}$/.test(raw)&&Number(raw)>0?raw.padStart(4,'0'):'';
 return {codes:[sc,mc,lc,ageb==='0000'?'':ageb],names:[state,mun,loc]};
}
