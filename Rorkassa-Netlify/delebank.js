/* Delebanken: alle deler du har sett i et søk lagres på telefonen,
   så neste søk viser treff med en gang – før grossistene har svart.
   Bare offentlige produktopplysninger lagres (navn, NRF, bilde, lenke). Jobber og priser ligger ikke her. */
(function(root){
'use strict';
const C=root.RorkassaCatalogue;if(!C||!C.searchAll)return;
const DB='rorkassa.delebank.v1',MAX=60000,MAX_HITS=80;
const norm=s=>String(s||'').toLocaleLowerCase('nb').normalize('NFKD').replace(/[̀-ͯ]/g,'').replace(/æ/g,'ae').replace(/ø/g,'o').replace(/å/g,'a').replace(/[×x](?=\d)/g,' ').replace(/[^a-z0-9/"]+/g,' ').replace(/\s+/g,' ').trim();
const mem=new Map();let loaded=null,dbp=null,dirty=new Map(),flushT=0;
function db(){
 if(!root.indexedDB)return Promise.resolve(null);
 if(dbp)return dbp;
 dbp=new Promise(res=>{let done=false;const fin=v=>{if(!done){done=true;res(v);}};setTimeout(()=>fin(null),1500);
  try{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{const s=r.result.createObjectStore('items',{keyPath:'key'});s.createIndex('t','t');};r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();fin(r.result);};r.onerror=()=>fin(null);r.onblocked=()=>fin(null);}catch(e){fin(null);}
 });return dbp;
}
function slim(it){
 const o={};for(const k of ['key','source','kilde','nrf','artnr','navn','brand','brandLogo','category','url','image','images','enhet','variantCount','productKind','hasVariants','attributes','size','material','type'])if(it[k]!=null&&it[k]!=='')o[k]=it[k];
 if(Array.isArray(o.images))o.images=o.images.slice(0,3);
 if(Array.isArray(o.attributes))o.attributes=o.attributes.slice(0,12);
 return o;
}
const textOf=it=>norm([it.navn,it.brand,it.nrf,it.artnr,it.category,it.kilde].filter(Boolean).join(' '));
function put(it,t){
 if(!it||!it.key||!it.source||!it.navn)return;
 const rec={key:it.key,source:it.source,t:t||Date.now(),x:textOf(it),it:slim(it)};
 mem.set(rec.key,rec);dirty.set(rec.key,rec);if(vocab&&K){for(const w of K.tidy(it.navn).split(' '))if(w.length>=3&&!/\d/.test(w))vocab.set(w,(vocab.get(w)||0)+1);}
 clearTimeout(flushT);flushT=setTimeout(flush,1200);
}
async function flush(){
 if(!dirty.size)return;const batch=[...dirty.values()];dirty=new Map();
 const d=await db();if(!d)return;
 try{const tx=d.transaction('items','readwrite'),s=tx.objectStore('items');for(const r of batch)s.put(r);
  tx.oncomplete=()=>{if(mem.size>MAX)prune(d);};}catch(e){}
}
function prune(d){
 const drop=[...mem.values()].sort((a,b)=>a.t-b.t).slice(0,mem.size-Math.floor(MAX*.9));
 try{const tx=d.transaction('items','readwrite'),s=tx.objectStore('items');for(const r of drop){s.delete(r.key);mem.delete(r.key);}}catch(e){}
}
function load(){
 if(loaded)return loaded;
 loaded=db().then(d=>new Promise(res=>{
  if(!d)return res();
  try{const req=d.transaction('items','readonly').objectStore('items').getAll();req.onsuccess=()=>{for(const r of req.result||[])if(!mem.has(r.key)){delete r.c;delete r.cj;mem.set(r.key,r);}res();warm();};req.onerror=()=>res();}catch(e){res();}
 }));
 return loaded;
}
/* Søk i delebanken. Med søkemotoren (sokemotor.js): fagord, sammensatte ord og skrivefeil,
   og treffene rangeres etter hvor godt de passer. Uten den: enkelt ordsøk som før. */
const K=root.RorkassaSok;let vocab=null,prepping=false;
function prep(r){if(!r.c){const p=K.prepText(r.it);r.c=p.c;r.cj=p.cj;}return r;}
function buildVocab(){if(!K)return;vocab=K.vocabOf([...mem.values()].map(r=>r.it));}
function warm(){
 if(!K||prepping)return;prepping=true;const all=[...mem.values()];let i=0;
 const step=dl=>{const end=Date.now()+8;while(i<all.length&&(dl&&dl.timeRemaining?dl.timeRemaining()>1:Date.now()<end))prep(all[i++]);
  if(i<all.length)(root.requestIdleCallback||(f=>setTimeout(f,16)))(step);else{prepping=false;buildVocab();}};
 (root.requestIdleCallback||(f=>setTimeout(f,16)))(step);
}
function scan(source,qt){const out=[];for(const r of mem.values()){if(source&&r.source!==source)continue;prep(r);if(K.quick(qt,r.c,r.cj))out.push(r);}return out;}
function find(source,query,limit){
 if(!K)return findPlain(source,query,limit);
 if(String(query||'').trim().length<2)return [];
 let qt=K.tokens(query),used=query,hits=scan(source,qt),corrected='';
 if(hits.length<5&&vocab){const c=K.correct(query,vocab);if(c&&c!==query){const more=scan(source,K.tokens(c));if(more.length>hits.length){corrected=c;used=c;qt=K.tokens(c);const seen=new Set(hits.map(r=>r.key));hits=hits.concat(more.filter(r=>!seen.has(r.key)));}}}
 const now=Date.now(),ranked=hits.map(r=>[K.score(used,r.it,qt)+Math.max(0,Math.min(2,(r.t-now+30*864e5)/(15*864e5))),r]).sort((a,b)=>b[0]-a[0]);
 const out=ranked.slice(0,limit||MAX_HITS).map(([,r])=>({...r.it,fromBank:true}));
 if(corrected)out.corrected=corrected;
 return out;
}
function findPlain(source,query,limit){
 const q=norm(query).split(' ').filter(Boolean);if(!q.length||norm(query).length<2)return [];
 const out=[];
 for(const r of mem.values()){
  if(source&&r.source!==source)continue;
  const x=r.x;let ok=true,sc=0;
  for(const w of q){const i=x.indexOf(w);if(i<0){ok=false;break;}sc+=(i===0||x[i-1]===' ')?3:1;if(r.it.nrf===w)sc+=20;}
  if(ok)out.push([sc+Math.min(2,(r.t-Date.now()+30*864e5)/(15*864e5)),r]);
 }
 out.sort((a,b)=>b[0]-a[0]);
 return out.slice(0,limit||MAX_HITS).map(([,r])=>({...r.it,fromBank:true}));
}
const plain=f=>!f||(!f.size&&!f.material&&!f.type&&!f.brand&&!f.onlyNRF&&!f.vvs);
const inner=C.searchAll;
C.searchAll=async function(source,query,filters={},signal,onBatch,fetcher){
 if(plain(filters)){
  if(!loaded)load();
  await Promise.race([loaded,new Promise(r=>setTimeout(r,60))]);
  const hits=find(source,query);
  if(hits.length&&!(signal&&signal.aborted)){try{onBatch({items:hits,total:hits.length,processed:hits.length,batches:0,fromBank:true});}catch(e){}}
 }
 const now=Date.now();
 return inner(source,query,filters,signal,b=>{try{for(const it of b.items||[])if(!it.fromBank)put(it,now);}catch(e){}onBatch(b);},fetcher);
};
C.delebank={find,put,load,size:()=>mem.size,vocab:()=>vocab,clear:async()=>{mem.clear();vocab=vocab&&new Map();const d=await db();if(d)try{d.transaction('items','readwrite').objectStore('items').clear();}catch(e){}}};
/* Last inn så snart nettleseren har et ledig øyeblikk */
(root.requestIdleCallback||(f=>setTimeout(f,300)))(()=>load());
root.addEventListener('pagehide',flush);
})(globalThis);
