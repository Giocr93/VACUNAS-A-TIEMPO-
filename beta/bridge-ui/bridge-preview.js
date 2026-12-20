(function(){
const model=VATBridgeClient.demo(),hosts={family:document.getElementById("family"),professional:document.getElementById("professional"),passkeys:document.getElementById("passkeys")};
let active="",dispose=()=>{};
function show(tab){dispose();active=tab;for(const [name,node] of Object.entries(hosts)){node.hidden=name!==tab;node.replaceChildren()}for(const b of document.querySelectorAll("[data-tab]")){b.className=b.dataset.tab===tab?"primary":"secondary";b.setAttribute("aria-pressed",String(b.dataset.tab===tab))}
 if(tab==="family")dispose=VATBridgeUI.mountFamily(hosts.family,{api:model.family,members:model.members,units:[model.unit],inside:()=>active==="family"});
 else if(tab==="professional")dispose=VATBridgeUI.mountProfessional(hosts.professional,{api:model.professional,unit:model.unit,patients:model.patients,inside:()=>active==="professional"});
 else dispose=VATBridgeUI.mountPasskeys(hosts.passkeys,{api:null,inside:()=>active==="passkeys"});
}
document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>show(b.dataset.tab));
show(new URLSearchParams(location.search).get("role")==="professional"?"professional":"family");
})();
