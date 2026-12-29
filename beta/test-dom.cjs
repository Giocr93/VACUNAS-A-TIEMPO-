// Minimal XML DOM for Node-only workbook regression tests; browser uses native XML DOM.
const X=require('xml-js');
class N{
 constructor(raw,doc,parent){this.raw=raw;this.d=doc||this;this.parentNode=parent;this.k=(raw.elements||[]).map(x=>new N(x,this.d,this))}
 cloneNode(deep=false){const raw=deep?this.serialize():{...this.raw,elements:[]};return new N(JSON.parse(JSON.stringify(raw)),this.d)}
 get children(){return this.k.filter(n=>n.raw.type==='element')}
 get documentElement(){return this.children[0]}
 get firstChild(){return this.k[0]}
 get lastElementChild(){return this.children.at(-1)}
 get textContent(){return this.raw.type==='text'?this.raw.text:this.k.map(n=>n.textContent).join('')}
 set textContent(v){this.k=[new N({type:'text',text:String(v)},this.d,this)]}
 getAttribute(n){return this.raw.attributes?.[n]??null}
 setAttribute(n,v){(this.raw.attributes??={})[n]=String(v)}
 setAttributeNS(ns,n,v){this.setAttribute(n,v);if(n.includes(':')&&n.split(':')[0]!=='xml')this.setAttribute('xmlns:'+n.split(':')[0],ns)}
 removeAttribute(n){delete this.raw.attributes?.[n]}
 get ns(){const prefix=this.raw.name?.includes(':')?this.raw.name.split(':')[0]:'';let p=this;while(p){const v=p.getAttribute(prefix?'xmlns:'+prefix:'xmlns');if(v)return v;p=p.parentNode}return this.raw.ns}
 get local(){return this.raw.name?.split(':').at(-1)}
 getElementsByTagNameNS(ns,name){return this.children.flatMap(c=>[...(c.ns===ns&&c.local===name?[c]:[]),...c.getElementsByTagNameNS(ns,name)])}
 getElementsByTagName(name){return this.children.flatMap(c=>[...(c.local===name?[c]:[]),...c.getElementsByTagName(name)])}
 createElementNS(ns,name){return new N({type:'element',name,ns,attributes:{}},this)}
 append(...n){n.forEach(x=>this.insertBefore(x,null))}
 prepend(n){this.insertBefore(n,this.firstChild)}
 before(n){this.parentNode.insertBefore(n,this)}
 after(n){const p=this.parentNode;p.insertBefore(n,p.k[p.k.indexOf(this)+1])}
 insertBefore(n,v){if(n.parentNode)n.remove();n.parentNode=this;this.k.splice(v?this.k.indexOf(v):this.k.length,0,n)}
 removeChild(n){this.k.splice(this.k.indexOf(n),1);n.parentNode=null}
 remove(){this.parentNode?.removeChild(this)}
 serialize(){const a={...this.raw};delete a.ns;if(this.k.length||a.elements)a.elements=this.k.map(n=>n.serialize());return a}
}
global.DOMParser=class{parseFromString(s){return new N(X.xml2js(s,{compact:false}))}};
global.XMLSerializer=class{serializeToString(d){return X.js2xml(d.serialize(),{compact:false})}};

