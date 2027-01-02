from pathlib import Path
CHANGED=('module-61-vat-v193155-official-formats-final.js','module-71-vat-v1931650-stability-fixes.js','module-78-vat-v1931667-patient-location-srp.js','module-72-vat-v1931651-clinical-safety-gate.js')
def patch(out):
 p=Path(out)/'js/modules'
 def edit(n,fn):
  f=p/n; f.write_text(fn(f.read_text()))
 def formats(s):
  # No age limit on a historical cut. Validate real calendar dates without UTC conversion.
  a=s.index('function cutMin()'); b=s.index('window.vatSetOfficialCutDate=setCutDate;',a)
  s=s[:a]+'''function validCut(v){if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(String(v||'')))return false;const [y,m,d]=v.split('-').map(Number),x=new Date(y,m-1,d,12);return y>=1900&&localDate(x)===v&&v<=today()}
function savedCut(){const v=sessionStorage.getItem(CUT_KEY+'::'+unitId())||'';return validCut(v)?v:today()}
function dateSel(){const el=document.getElementById('vatFormatDate');return el?el.value:savedCut()}
function setCutDate(v){if(!validCut(v))return false;sessionStorage.setItem(CUT_KEY+'::'+unitId(),v);const input=document.getElementById('vatFormatDate');if(input&&input.value!==v)input.value=v;render(window.VAT_CURRENT_FORMAT||'06p');return true}
'''+s[b:]
  s=s.replace('sessionStorage.setItem(CUT_KEY,d);',"sessionStorage.setItem(CUT_KEY+'::'+unitId(),d);")
  s=s.replace(' min="${cutMin()}"','')
  s=s.replace('Historial / reimpresión últimos 7 días','Accesos rápidos a fechas recientes')
  s=s.replace('function applicationUnit(v){return String(v.appliedAtUnitId||v.unitId||v.unit_id||\'\')}','''function applicationUnit(v){const ids=[v.appliedAtUnitId,v.applicationUnitId,v.appliedUnitId,v.applied_at_unit_id,v.application_unit_id,v.unitId,v.unit_id].filter(Boolean).map(x=>String(x).trim());return new Set(ids).size===1?ids[0]:''}''')
  # A strict identity match continues to be required, including legacy snake case.
  s=s.replace('[v.appliedById,v.vaccinatorId,v.nurseId].some(Boolean)?[v.appliedById,v.vaccinatorId,v.nurseId]:[v.userId,v.createdBy,v.createdById]', '[v.appliedById,v.vaccinatorId,v.nurseId,v.applied_by_id,v.vaccinator_id,v.nurse_id].some(Boolean)?[v.appliedById,v.vaccinatorId,v.nurseId,v.applied_by_id,v.vaccinator_id,v.nurse_id]:[v.userId,v.createdBy,v.createdById,v.user_id,v.created_by_id,v.created_by]')
  s=s.replace('[v.vaccinatorEmail,v.userEmail,v.createdByEmail,v.appliedByEmail]','[v.vaccinatorEmail,v.userEmail,v.createdByEmail,v.appliedByEmail,v.vaccinator_email,v.applied_by_email]')
  s=s.replace("v.appliedByEmail,v.vaccinatorEmail,v.userEmail,v.createdByEmail].some(Boolean)", "v.appliedByEmail,v.vaccinatorEmail,v.userEmail,v.createdByEmail,v.applied_by_id,v.vaccinator_id,v.nurse_id,v.user_id,v.created_by_id,v.created_by,v.applied_by_email,v.vaccinator_email].some(Boolean)")
  a=s.index(' function appRows(');b=s.index(' window.vat06SetDraft',a)
  s=s[:a]+''' function filteredRows(d,own){const unit=unitId();return (window.data?.vaccinations||[]).filter(v=>String(v.date||'').slice(0,10)===d&&appliedHere(v)&&applicationUnit(v)===unit&&(!own||belongs(v)))}
 function appRows(d=dateSel(),own=true){return reportAllowed()&&validCut(d)?filteredRows(d,own):[]}
 function dailyAllowed(){return !!(unitId()&&window.VATIdentity?.allowed?.('vaccinatedToday')&&document.getElementById('app')&&!document.getElementById('app').classList.contains('hidden'))}
 function dailyRows(d){return dailyAllowed()&&validCut(d)?filteredRows(d,true):[]}
 function dailyReview(d){if(!dailyAllowed()||!validCut(d))return {allowed:false};const unit=unitId(),own=filteredRows(d,true),scope=(window.data?.vaccinations||[]).filter(v=>String(v.date||'').slice(0,10)===d&&!v.deleted&&!v._deleted&&!v._globalHistoryReference&&!v.readOnlyGlobal&&applicationUnit(v)===unit),review=scope.filter(v=>appliedHere(v)&&!belongs(v));
 const supervisor=window.VATIdentity.allowed('reports')&&['responsable','director','supervisor','administrador'].includes(curUser().role);
 const pending=(window.data?.vaccinations||[]).filter(v=>String(v.date||'').slice(0,10)===d&&appliedHere(v)&&!applicationUnit(v)&&belongs(v)).length;
 return {allowed:true,own:own.length,pending,supervisor,other:supervisor?review.length:0,excluded:scope.filter(v=>!appliedHere(v)&&(supervisor||belongs(v))).length,review:supervisor?review:[]}}
'''+s[b:]
  s=s.replace('reportAllowed,ambiguousRows,','reportAllowed,dailyAllowed,dailyRows,dailyReview,validCut,ambiguousRows,')
  return s
 edit(CHANGED[0],formats)
 for n in CHANGED[1:3]:
  def daily(s):
   s=s.replace('?.value||localDate()', '?.value??localDate()')
   s=s.replace(' min="${dateMin7()}"','').replace(' min="${min7()}"','').replace(' Disponible para consulta de los últimos 7 días.',' Selecciona cualquier fecha anterior.')
   return s
  edit(n,daily)
 def capture(s):
  return s.replace('activeUser=window.getCurrentUser?.()||window.currentUser||window.VATIdentity?.current?.()||{}','activeUser=window.VATIdentity?.current?.()||{}')
 edit(CHANGED[3],capture)
