"""Candidate client cut only. Backend/administrative policy cut remains mandatory."""
from pathlib import Path
CHANGED=(
 'module-86-vat-v238-global-patients.js',
 'module-89-vat-v2332-global-clinical-record.js',
 'module-97-vat-v2344-global-clinical-hydration.js',
 'module-84-vat-v231-superadmin-multiunit.js',
)
def patch(out):
    mods=Path(out)/'js/modules'
    core=mods/'module-01.js'
    content=core.read_text()
    anchor="const arr=data.patients.filter(p=>(full(p)+"
    if content.count(anchor)!=1:raise ValueError('Native patient list anchor')
    core.write_text(content.replace(anchor,"const arr=data.patients.filter(p=>!p._globalReference&&!p.deleted&&!p._deleted).filter(p=>(full(p)+",1))
    # Retain interface dependencies for local duplicate checks and counts. The native
    # patient view stays in charge; never read or expose the old remote roster.
    (mods/CHANGED[0]).write_text("""(function(){'use strict';
function rows(){return (window.data?.patients||[]).filter(p=>p&&!p._globalReference&&!p.deleted&&!p._deleted).map(p=>({kind:'local',key:'LOCAL:'+String(p.id),local:p,remote:null}))}
window.VATGlobalPatients238={version:'2.3.4.40',load:async()=>undefined,getRows:rows,render:()=>window.renderPatientsV133?.()};
})();\n""")
    # Disable old remote detail, hydration and editing. Native local record remains.
    (mods/CHANGED[1]).write_text("""(function(){'use strict';
const denied=()=>{throw Error('Usa Consulta nacional con consentimiento vigente.')};
for(const key of ['patientRecord','editPatient','deletePatient']){const base=window[key];if(typeof base!=='function')continue;window[key]=function(id){const p=(window.data?.patients||[]).find(x=>String(x.id)===String(id));if(p?._globalReference){alert('Abre este paciente desde Consulta nacional.');return}return base.apply(this,arguments)}}
window.VATGlobalClinical2332={version:'2.3.4.40',openById:denied,fetchRecord:async()=>denied(),openGlobalEdit:denied,openVaccinationForGlobal:denied,openLocal:id=>{const p=(window.data?.patients||[]).find(x=>String(x.id)===String(id)&&!x._globalReference&&!x.deleted);if(!p)return denied();return window.patientRecord?.(id)}};
})();\n""")
    (mods/CHANGED[2]).write_text("""(function(){'use strict';window.VATGlobalHydration2344={version:'2.3.4.40',hydrate:async()=>({ok:false,skipped:true}),repairLocalApplications:()=>0};})();\n""")

    (mods/CHANGED[3]).write_text(Path(__file__).with_name('admin-overview.js').read_text())
