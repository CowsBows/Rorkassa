/* Only public catalogue results are cached. Jobs and company data stay separate. */
(function(root){
'use strict';
const C=root.RorkassaCatalogue,ttl=21*864e5,fresh=10*60000,memory=new Map();
let dbPromise=null,memoryItems=0,epoch=0;
function db(){
 if(!root.indexedDB)return Promise.resolve(null);
 if(dbPromise)return dbPromise;
 dbPromise=new Promise(resolve=>{
  let settled=false;const finish=value=>{if(!settled){settled=true;clearTimeout(timer);resolve(value);}};
  const timer=setTimeout(()=>finish(null),100);
  try{
   const request=root.indexedDB.open('rorkassa.public-catalogue.v5',1);
   request.onupgradeneeded=()=>{const store=request.result.createObjectStore('searches',{keyPath:'key'});store.createIndex('savedAt','savedAt');};
   request.onsuccess=()=>{if(settled){request.result.close();return;}request.result.onversionchange=()=>request.result.close();finish(request.result);};
   request.onerror=()=>finish(null);request.onblocked=()=>finish(null);
  }catch{finish(null);}
 });return dbPromise;
}
function keyFor(source,query,filters){return JSON.stringify([5,source,String(query).trim().toLocaleLowerCase('nb'),...['size','material','type','brand'].map(k=>filters[k]||''),!!filters.vvs,!!filters.onlyNRF]);}
function remember(entry){
 if(entry.items.length>8000)return;
 const old=memory.get(entry.key);if(old)memoryItems-=old.items.length;
 memory.delete(entry.key);memory.set(entry.key,entry);memoryItems+=entry.items.length;
 while(memory.size>1&&(memory.size>40||memoryItems>40000)){const key=memory.keys().next().value;memoryItems-=memory.get(key).items.length;memory.delete(key);}
}
async function read(key){
 const found=memory.get(key);if(found&&Date.now()-found.savedAt<ttl){memory.delete(key);memory.set(key,found);return found;}
 const database=await db();if(!database)return null;
 return new Promise(resolve=>{
  let done=false;const finish=value=>{if(!done){done=true;clearTimeout(timer);resolve(value);}};
  const timer=setTimeout(()=>finish(null),80);
  try{
   const req=database.transaction('searches','readonly').objectStore('searches').get(key);
   req.onsuccess=()=>{const value=req.result;if(value?.schema===5&&value.key===key&&Array.isArray(value.items)&&Date.now()-value.savedAt<ttl){remember(value);finish(value);}else finish(null);};req.onerror=()=>finish(null);
  }catch{finish(null);}
 });
}
function idle(fn){if(root.requestIdleCallback)root.requestIdleCallback(fn,{timeout:1000});else setTimeout(fn,20);}
async function write(entry){
 if(entry.items.length>8000)return;
 const database=await db();if(!database)return;
 try{
  const tx=database.transaction('searches','readwrite'),store=tx.objectStore('searches');store.put(entry);
  tx.oncomplete=()=>{
   try{let kept=0;const cleanup=database.transaction('searches','readwrite'),cursor=cleanup.objectStore('searches').index('savedAt').openCursor(null,'prev');
    cursor.onsuccess=()=>{const item=cursor.result;if(!item)return;if(++kept>250||Date.now()-item.value.savedAt>=ttl)item.delete();item.continue();};
   }catch{}
  };
 }catch{}
}
const search=C.searchAll;
C.searchAll=async function(source,query,filters={},signal,onBatch,fetcher){
 const key=keyFor(source,query,filters),cached=await read(key);
 if(signal?.aborted)throw new DOMException('Avbrutt','AbortError');
 if(cached){
  const when=new Date(cached.savedAt).toLocaleTimeString('nb-NO',{hour:'2-digit',minute:'2-digit'});
  const note=[cached.result.note,'Lagrede produktopplysninger fra kl. '+when+'.'].filter(Boolean).join(' ');
  for(let i=0;i<cached.items.length;i+=120){
   if(signal?.aborted)throw new DOMException('Avbrutt','AbortError');
   onBatch({items:cached.items.slice(i,i+120),total:cached.result.total,processed:cached.result.processed,batches:Math.floor(i/120)+1,note,cached:true});
   if(i+120<cached.items.length)await new Promise(resolve=>setTimeout(resolve,0));
  }
  /* Ferske treff (under 10 min) brukes som de er. Eldre treff vises med en gang, og oppdateres i bakgrunnen. */
  if(Date.now()-cached.savedAt<fresh)return {...cached.result,cached:true,note};
 }
 const items=[];
 const result=await search(source,query,filters,signal,batch=>{items.push(...batch.items);onBatch(batch);},fetcher);
 if(!signal?.aborted&&!result.incomplete&&!result.variantErrors){
  const entry={schema:5,key,savedAt:Date.now(),result:{...result},items};remember(entry);const generation=epoch;idle(()=>{if(generation===epoch)write(entry);});
 }
 return result;
};
C.clearCaches=async function(){
 epoch++;memory.clear();memoryItems=0;C.clearResponseCache?.();
 const database=await db();if(!database)return;
 await new Promise(resolve=>{try{const tx=database.transaction('searches','readwrite');tx.objectStore('searches').clear();tx.oncomplete=resolve;tx.onerror=resolve;tx.onabort=resolve;}catch{resolve();}});
};
})(globalThis);
