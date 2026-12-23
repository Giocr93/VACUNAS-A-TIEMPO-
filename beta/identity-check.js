(function(root){
"use strict";
const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim().replace(/\s+/g,' ');
const name=p=>[p.pat,p.mat,p.name].map(norm).join('|');
const official=p=>/^[A-ZÑ]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/.test(norm(p.curp))?norm(p.curp):'';
// Explicit fictional cross-unit records; never inserted in the local or synchronized census.
const demo=[{pat:'EJEMPLO',mat:'PRUEBA',name:'DEMO EXTERNO',birth:'2020-01-01',curp:''}];
function classify(p,rows){
 if(!p?.birth||!norm(p.name)||!norm(p.pat)&&!norm(p.mat))return 'invalid_identity';
 const c=official(p);
 return rows.some(x=>(c&&official(x)===c)||(p.birth===x.birth&&name(p)===name(x)))?'review_required':'no_exact_match';
}
function check(p){
 if(typeof document==='undefined'||!document.getElementById('vatBetaWarning')||root.VATCloud?.configured?.()!==false)return 'not_available';
 return classify(p,demo);
}
const api=Object.freeze({check,classify});
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.VATBetaIdentityCheck=api;
})(typeof window==='undefined'?globalThis:window);
