(function(){
"use strict";
function mount(){
 const view=document.getElementById("view"),title=document.getElementById("title");
 if(!view||title?.textContent.trim()!=="Pacientes"||!view.querySelector("#pSearch")||view.querySelector("#vatBridgeBetaEntry"))return;
 const anchor=[...view.querySelectorAll("button")].find(b=>b.textContent.includes("Registrar nuevo paciente"));if(!anchor)return;
 const button=document.createElement("button");button.type="button";button.id="vatBridgeBetaEntry";button.className="btn secondary";button.textContent="Vinculación familiar (prueba)";
 button.onclick=()=>{location.href="./bridge-ui/bridge-preview.html?role=professional"};anchor.insertAdjacentElement("afterend",button);anchor.parentElement.style.flexWrap="wrap";
}
document.addEventListener("DOMContentLoaded",mount);setInterval(mount,500);
})();
