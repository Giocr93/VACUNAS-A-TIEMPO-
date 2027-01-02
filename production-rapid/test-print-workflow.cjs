const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const dist=process.argv[2]||'preview-final',read=n=>fs.readFileSync(dist+'/js/modules/'+n,'utf8');
const doc={};class El{
 constructor(tag){this.tag=tag;this.children=[];this.style={};this.attrs={};this.classes=new Set();this.classList={add:k=>this.classes.add(k),remove:k=>this.classes.delete(k),contains:k=>this.classes.has(k)};this.textContent=''}
 get isConnected(){return this===doc.body||this===doc.head||!!this.parent?.isConnected}
 append(...children){for(const c of children){if(typeof c==='object'){c.parent=this;this.children.push(c)}}}
 prepend(c){c.parent=this;this.children.unshift(c)}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(c=>c!==this);this.parent=null}}
 setAttribute(k,v){this.attrs[k]=v}
 querySelectorAll(sel){const matches=x=>sel==='img'?x.tag==='img':sel.startsWith('#')?x.id===sel.slice(1):false;return this.children.flatMap(c=>[...(matches(c)?[c]:[]),...c.querySelectorAll(sel)])}
 querySelector(s){return this.querySelectorAll(s)[0]||null}
 focus(){doc.activeElement=this} scrollIntoView(){this.scrolled=true}
}
doc.documentElement=new El('html');doc.head=new El('head');doc.body=new El('body');doc.createElement=t=>new El(t);doc.createTextNode=t=>new El('text');doc.getElementById=id=>doc.body.querySelector('#'+id);const host=new El('div');host.id='vatFormatPreview';doc.body.append(host);
const pending=[];let printCount=0,allowed=true,revision=0;const root={VAT_CURRENT_FORMAT:'1a',VATOfficialFinal:{reportAllowed:()=>allowed},VATRDAxlsx:{printSource:k=>({signature:k+revision}),buildPrintWorkbook:async s=>{await new Promise(r=>pending.push(r));return {bytes:s.signature,issues:0,missing:false,empty:false}}},VATWorkbookPrint:{renderWorkbook:async bytes=>[{name:bytes,paper:{name:'letter',orientation:'portrait',w:8.5,h:11},svg:'<svg/>'}]},print:()=>printCount++,scrollX:0,scrollY:425,scrollTo(x,y){this.scrollX=x;this.scrollY=y},addEventListener(){}};
const timers=new Map();let tick=0;const ctx=vm.createContext({window:root,document:doc,clearTimeout:i=>timers.delete(i),setTimeout:fn=>{timers.set(++tick,fn);return tick},setInterval(){},confirm:()=>true,console});
vm.runInContext(read('module-122-vat-print-workflow.js'),ctx);
const api=root.VATPrintWorkflow,run=()=>{const f=[...timers.values()];timers.clear();f.forEach(fn=>fn())},flush=async()=>{for(let i=0;i<10;i++)await Promise.resolve()},button=(el,t)=>el.children.flatMap(c=>[c,...(c.children?c.children.flatMap(x=>[x,...x.children]):[])]).find(c=>c.textContent===t);
(async()=>{
 for(const k of ['1a','1b','1c','06p','winter','paloteo']){root.VAT_CURRENT_FORMAT=k;api.onRendered(k,host);run();pending.shift()();await flush();assert(doc.getElementById('vatPrintedSheets'),k+' auto preview');}
 api.print();await flush();const viewer=doc.getElementById('vatPrintScreen');assert(viewer);assert(doc.body.classList.contains('vat-print-active'));assert(doc.documentElement.classList.contains('vat-print-root'));assert.equal(root.scrollY,0);assert.equal(printCount,0);
 const bar=viewer.children[0];bar.children.find(x=>x.textContent==='Imprimir').onclick();assert.equal(printCount,1);bar.children.find(x=>x.textContent==='← Volver a formatos').onclick();assert(!doc.getElementById('vatPrintScreen'));assert(doc.getElementById('vatPrintedSheets'));assert(!doc.body.classList.contains('vat-print-active'));assert.equal(root.scrollY,425);
 root.VAT_CURRENT_FORMAT='1a';api.onRendered('1a',host);run();root.VAT_CURRENT_FORMAT='h';api.onRendered('h',host);pending.shift()();await flush();assert(!doc.getElementById('vatPrintedSheets'),'stale render must not overwrite H');
 const src=new El('div');src.cloneNode=()=>new El('div');api.printCold(src,'h',false,()=>allowed);await flush();const cold=doc.getElementById('vatPrintScreen');assert(cold);assert.equal(cold.children[2].children[0].textContent,'✕ Salir de impresión');cold.children[2].children[0].onclick();assert(!doc.getElementById('vatPrintScreen'));
 const module=read('module-61-vat-v193155-official-formats-final.js');assert(module.includes('VATPrintWorkflow?.onRendered(key,el)'));assert(module.includes('VATPrintWorkflow?.printCold(source,key,savePdf'));assert(!module.slice(module.indexOf('function printSelected'),module.indexOf('function printSelected')+2000).includes('window.open('));
 const ui=read('module-122-vat-print-workflow.js');assert(ui.includes('body.vat-print-active > :not(#vatPrintScreen){display:none!important}'));assert(ui.includes('position:sticky;bottom:0'));assert(!ui.includes('position:fixed;inset:0'));
 console.log('PASS: automatic preview for six types, switching during generation, inline print and exit, H same-page viewer, lexical render hook');
})().catch(e=>{console.error(e);process.exitCode=1});
