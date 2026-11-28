/* Rørkassa 8.4 – henter manglende leverandørlogoer fra grossistenes egne produktdata.
   Logoen tas bare fra et uttrykkelig logofelt på et produkt med samme merkenavn hos
   Brødrene Dahl, Heidenreich eller Ahlsell (via de faste Netlify-rutene). Bildet må
   kunne lastes før det brukes. Funnene lagres på enheten. Ingen logo gjettes. */
(function(root){
'use strict';
const STORE='rorkassa.logofunn.v1',DAY=864e5;
const FOUND_TTL=30*DAY,MISS_TTL=3*DAY,FAIL_TTL=DAY/4,MAX_ROUNDS_FAIL=6;
const ORIGIN={dahl:'https://www.dahl.no',heidenreich:'https://www.heidenreich.no',ahlsell:'https://www.ahlsell.no'};
const ORDER=['dahl','heidenreich','ahlsell'];
const key=v=>String(v||'').normalize('NFKD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/ø/g,'o').replace(/æ/g,'ae').replace(/[^a-z0-9]/g,'');

/* Kjente navnevarianter hos grossistene (samme produsent, annen skrivemåte). */
const VARIANTS={
 georgfischer:['gf','gfpipingsystems','georgfischerpipingsystems','gfbuildingflowsolutions'],
 pam:['saintgobainpam','pamsaintgobain'],
 raccorderiemetalliche:['rm','rmraccorderiemetalliche'],
 vonroll:['vonrollhydro'],
 gpaflowsystem:['gpa','gpaflowsystems'],
 kjmasystem:['kjma','kjmasystems'],
 conti:['contiplus'],
 jungpumpen:['jung','pentairjungpumpen'],
 furnesjernstoperi:['furnes','furnesjernstoperias'],
 nibe:['nibeenergysystems'],
 homa:['homapumpen'],
 avk:['avkvalves','avkinternational'],
 aco:['acopassavant','acohaustechnik'],
 vsh:['vshfittings'],
 isan:['isanradiatory'],
 krohne:['krohnenorway'],
 tectite:['tectitebypegler']
};
function sameBrand(found,wanted){
 const f=key(found),w=key(wanted);if(!f||!w)return false;
 if(f===w||(VARIANTS[w]||[]).includes(f))return true;
 return (w.length>=5&&f.startsWith(w))||(f.length>=5&&w.startsWith(f));
}

/* ---------- Lager på enheten ---------- */
let store=(()=>{try{const v=JSON.parse(localStorage.getItem(STORE)||'{}');return v&&v.v===1&&v.b&&typeof v.b==='object'?v:{v:1,b:{}};}catch(e){return {v:1,b:{}};}})();
function save(){try{localStorage.setItem(STORE,JSON.stringify(store));}catch(e){}}
function record(name,entry){store.b[key(name)]={...entry,n:String(name).slice(0,80),t:Date.now()};save();}
function found(name){const e=store.b[key(name)];return e&&typeof e.u==='string'&&/^https:\/\//.test(e.u)?e.u:'';}
function due(name){
 const e=store.b[key(name)];if(!e||!e.t)return true;
 const age=Date.now()-e.t;return age>(e.u?FOUND_TTL:e.f?FAIL_TTL:MISS_TTL);
}

/* ---------- RorkassaLogos.get får med logoer som er funnet ---------- */
const logos=root.RorkassaLogos;
const localGet=logos&&typeof logos.get==='function'?logos.get.bind(logos):()=>'';
if(logos)logos.get=function(name,type='brand'){return localGet(name,type)||(type==='brand'?found(name):'');};

/* ---------- Oppslag hos grossistene ---------- */
function safeURL(value,source){
 if(typeof value!=='string'||!value.trim()||value.length>2000)return '';
 try{const u=new URL(value.trim(),ORIGIN[source]);if(u.protocol!=='https:'||u.username||u.password)return '';
  if(/placeholder|no[-_]?image|missing|blank\.(png|gif|svg)/i.test(u.pathname))return '';return u.href;}catch(e){return '';}
}
function logoOf(row,depth=0){
 if(!row||typeof row!=='object'||depth>1)return '';
 for(const [k,v] of Object.entries(row)){
  if(!/logo/i.test(k))continue;
  const s=typeof v==='string'?v:v&&typeof v==='object'?(v.url||v.src||v.href||v.original||''):'';
  if(typeof s==='string'&&s.trim())return s;
 }
 for(const k of ['brand','manufacturer','supplier'])if(row[k]&&typeof row[k]==='object'&&!Array.isArray(row[k])){const s=logoOf(row[k],depth+1);if(s)return s;}
 return '';
}
function brandsOf(row){
 const out=[];
 for(const v of [row.brandName,row.brand,row.manufacturerName,row.manufacturer,row.supplierName]){
  if(typeof v==='string')out.push(v);
  else if(Array.isArray(v))out.push(...v.filter(x=>typeof x==='string'));
  else if(v&&typeof v==='object'&&typeof v.name==='string')out.push(v.name);
 }
 return out;
}
function spec(source,name){
 if(source==='dahl')return {path:'/_catalog/dahl?'+new URLSearchParams({q:name,count:'30',skip:'0'}),init:{headers:{Accept:'application/json','X-Requested-With':'XMLHttpRequest'}}};
 if(source==='heidenreich')return {path:'/_catalog/heidenreich',init:{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({configurations:{prod_storefront_product:{indexName:'prod_storefront_product',itemsPerPage:30,distinct:false,page:0}},query:name})}};
 return {path:'/_catalog/ahlsell?'+new URLSearchParams({'parameters.SearchPhrase':name,'parameters.page':'1'}),init:{headers:{Accept:'application/json','X-Language':'no'}}};
}
function rowsOf(source,data){
 if(source==='dahl')return Array.isArray(data)?data:Array.isArray(data?.products)?data.products:[];
 if(source==='heidenreich')return Array.isArray(data?.results?.[0]?.hits)?data.results[0].hits:[];
 return Array.isArray(data?.productCards)?data.productCards:[];
}
async function fetchRows(source,name){
 const s=spec(source,name),c=new AbortController(),timer=setTimeout(()=>c.abort(),15000);
 try{
  const r=await root.fetch(s.path,{...s.init,signal:c.signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!r.ok)throw Error('HTTP '+r.status);
  const raw=await r.text();
  if(raw.length>6e6)throw Error('for stort svar');
  return rowsOf(source,JSON.parse(raw));
 }finally{clearTimeout(timer);}
}
function verify(url){
 return new Promise(resolve=>{
  if(typeof root.Image!=='function'){resolve(false);return;}
  const img=new root.Image();let done=false;
  const end=ok=>{if(done)return;done=true;clearTimeout(timer);img.onload=img.onerror=null;resolve(ok);};
  const timer=setTimeout(()=>end(false),10000);
  img.onload=()=>end(img.naturalWidth>=16&&img.naturalHeight>=8);
  img.onerror=()=>end(false);
  try{img.referrerPolicy='no-referrer';}catch(e){}
  img.src=url;
 });
}
async function discover(name){
 let errors=0;
 for(const source of ORDER){
  let rows;
  try{rows=await fetchRows(source,name);}catch(e){errors++;continue;}
  const votes=new Map();
  for(const row of rows){
   if(!brandsOf(row).some(b=>sameBrand(b,name)))continue;
   const u=safeURL(logoOf(row),source);if(u)votes.set(u,(votes.get(u)||0)+1);
  }
  const ranked=[...votes.entries()].sort((a,b)=>b[1]-a[1]).slice(0,2);
  for(const [u] of ranked){if(await verify(u)){record(name,{u,s:source});return 'found';}}
 }
 if(errors===ORDER.length){record(name,{u:'',f:1});return 'fail';}
 record(name,{u:''});return 'miss';
}

/* ---------- Kjøring i bakgrunnen ---------- */
let notifyTimer=0;
function notify(){clearTimeout(notifyTimer);notifyTimer=setTimeout(()=>{try{document.dispatchEvent(new CustomEvent('rorkassa:logos-updated'));}catch(e){}},900);}
function candidates(){
 const sources=new Set(Object.values(root.RorkassaCatalogue?.SOURCES||{}).map(s=>key(s.name)));
 return (root.RorkassaBrands||[]).filter(b=>!localGet(b,'brand')&&!sources.has(key(b)));
}
const finder={running:false,checked:0,total:0,found:0,
 get:found,
 pending(){return candidates().filter(due).length;},
 missing(){return candidates().filter(b=>!found(b));},
 clear(){store={v:1,b:{}};save();notify();},
 async run(){
  if(finder.running||typeof root.fetch!=='function')return;
  if(typeof navigator!=='undefined'&&navigator.onLine===false)return;
  if(typeof location!=='undefined'&&!/^https?:$/.test(location.protocol))return;
  const queue=candidates().filter(due);if(!queue.length)return;
  finder.running=true;finder.checked=0;finder.found=0;finder.total=queue.length;notify();
  let failsInRow=0;
  const worker=async()=>{
   for(;;){
    if(failsInRow>=MAX_ROUNDS_FAIL)return;
    const name=queue.shift();if(!name)return;
    let r='fail';try{r=await discover(name);}catch(e){}
    finder.checked++;
    try{const el=document.querySelector('.brand-more summary .logo-hunt');if(el)el.textContent=` · henter logoer ${finder.checked}/${finder.total}`;}catch(e){}
    if(r==='fail')failsInRow++;else failsInRow=0;
    if(r==='found'){finder.found++;notify();}
   }
  };
  try{await Promise.all([worker(),worker()]);}finally{finder.running=false;notify();}
 }
};
root.RorkassaLogoFinder=finder;

/* En lagret logo som ikke lenger kan lastes, fjernes og vises med navn igjen. */
if(typeof document!=='undefined')document.addEventListener('error',e=>{
 const t=e.target;if(!t||t.tagName!=='IMG')return;
 const src=t.getAttribute('src')||'';
 const hit=Object.entries(store.b).find(([,v])=>v&&v.u&&v.u===src);if(!hit)return;
 store.b[hit[0]]={u:'',n:hit[1].n,t:Date.now()};save();t.hidden=true;notify();
},true);

function start(){
 const go=()=>finder.run();
 if(typeof root.requestIdleCallback==='function')root.requestIdleCallback(go,{timeout:4000});else setTimeout(go,300);
}
if(typeof document!=='undefined'&&typeof window!=='undefined'){
 if(document.readyState==='complete')setTimeout(start,1500);
 else window.addEventListener('load',()=>setTimeout(start,1500),{once:true});
 window.addEventListener('online',()=>setTimeout(start,1500));
}
})(globalThis);
