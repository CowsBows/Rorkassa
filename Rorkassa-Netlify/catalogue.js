/* Public catalogue adapters. No account, price or stock endpoints are called. */
(function(root){
'use strict';
const SOURCES={
 heidenreich:{name:'Heidenreich',origin:'https://www.heidenreich.no',path:'/_catalog/heidenreich'},
 ahlsell:{name:'Ahlsell',origin:'https://www.ahlsell.no',path:'/_catalog/ahlsell'},
 dahl:{name:'Brødrene Dahl',origin:'https://www.dahl.no',path:'/_catalog/dahl'}
};
const cache=new Map();
let cacheBytes=0;
const text=(v,max=600)=>typeof v==='string'||typeof v==='number'?String(v).replace(/<[^>]*>/g,'').trim().slice(0,max):'';
const nrf=v=>/^\d{7}$/.test(text(v,30))?text(v,30):'';
const unit=v=>{const s=text(v,20).toLowerCase();return /^(m|mtr|meter)$/.test(s)?'m':/^(stk|st|ea|pc|pcs)$/.test(s)?'stk':['sett','pk','rull','l','kg','t'].includes(s)?s:'stk';};
function url(value,source,image=false){if(typeof value!=='string'||!value.trim())return '';try{const u=new URL(value,SOURCES[source].origin);if(u.protocol!=='https:'||u.username||u.password)return '';const h=u.hostname;return image?(h==='www.ahlsell.no'||h==='heidenreich.cdn-norce.tech'||h==='cdn.sanity.io'||h==='media.bluestonepim.com'||h==='www.dahl.no'||h==='www.heidenreich.no'?u.href:''):(h===new URL(SOURCES[source].origin).hostname?u.href:'');}catch{return '';}}
function norm(v){return text(v,3000).toLowerCase().normalize('NFKC').replace(/1⁄2|½/g,'1/2').replace(/3⁄4|¾/g,'3/4').replace(/1⁄4|¼/g,'1/4').replace(/⅜/g,'3/8').replace(/⅛/g,'1/8').replace(/⅝/g,'5/8').replace(/⅞/g,'7/8').replace(/[″”]/g,'"').replace(/,/g,'.').replace(/×/g,'x');}
function dimensionMatch(item,size){
 if(!size)return true;
 const [kind,value]=size.split(':');const attrs=item.attributes||[];
 const name=norm(item.navn||item.name||'');
 if(kind==='inch'){
  const normalize=v=>norm(v).trim().replace(/(\d)\s*[- ]\s*(\d+\/\d+)/g,'$1-$2');
  const want=normalize(value),texts=[name,...attrs.map(a=>norm(a.value)+(a.unit?' '+norm(a.unit):''))];
  return texts.some(t=>Array.from(normalize(t).matchAll(/(?:^|[^0-9/])((?:\d+[ -]+)?\d+\/\d+|\d+(?:\.\d+)?\s*(?="|tom|inch))/g)).some(m=>normalize(m[1])===want));
 }
 const want=Number(value);
 if(attrs.some(a=>norm(a.unit)==='mm'&&Math.abs(Number(norm(a.value))-want)<.001&&/dimensjon|diameter|dia\.|tilkobling|rørdia|utvendig|innvendig/i.test(a.name||'')))return true;
 const material=[name,...attrs.map(a=>norm(a.value))].join(' ');
 const groups=material.match(/\d+(?:\.\d+)?(?:\s*x\s*\d+(?:\.\d+)?){0,3}\s*mm/g)||[];
 return groups.some(group=>(group.match(/\d+(?:\.\d+)?/g)||[]).some(v=>Math.abs(Number(v)-want)<.001));
}
function heidenreichResult(data){
 const r=data?.results?.[0];if(!r||!Array.isArray(r.hits))throw Error('Heidenreich ga et ukjent svar.');
 const items=r.hits.flatMap(h=>{
  const id=nrf(h.partNo),link=url('/produkt/'+text(h.slug||h.uniqueUrl,350).replace(/^\/+/,''),'heidenreich');
  if(!id||!link||!text(h.name)||h.isHidden||h.isExpired)return [];
  return [{key:'heidenreich:'+id,source:'heidenreich',kilde:'Heidenreich',nrf:id,artnr:id,navn:text(h.name),brand:text(h.brand,100),brandLogo:url(h.brandLogoUrl||h.brandLogo,'heidenreich',true),category:text((h.category?.lvl0||[]).join(' · ')),url:link,image:url(h.image,'heidenreich',true),images:[h.image,h.images],enhet:unit(h.unit),variantCount:1,attributes:[],rawId:text(h.objectID||h.partNo,100),stock:h.inStock===true?{state:'in'}:h.inExternalStock===true?{state:'ext'}:h.inStock===false?{state:'out'}:null}];
 });
 return {items,total:Math.max(0,Number(r.nbHits)||0),pages:Math.max(0,Number(r.nbPages)||0),page:Number(r.page)||0,pageSize:Number(r.hitsPerPage)||60,facets:r.facets||{},raw:r.hits.map(h=>({id:text(h.objectID||h.partNo,100),...Object.fromEntries(['brand','manufacturerName','series'].map(k=>[k,h[k]])),category:h.category})),secondary:false};
}
function ahlsellResult(data){
 if(!data||!Array.isArray(data.productCards))throw Error('Ahlsell ga et ukjent svar.');
 const items=data.productCards.flatMap(c=>{
  const artnr=text(c.variantNumber||c.mostRelevantVariantId,80),link=url(c.firstVariationPageUrl,'ahlsell');if(!artnr||!link||!text(c.name))return [];
  let category='';try{category=text(JSON.parse(c.trackingProductAttributes||'{}').item_category,100);}catch{}
  return [{key:'ahlsell:'+artnr,source:'ahlsell',kilde:'Ahlsell',nrf:'',artnr,navn:text(c.name),brand:text(c.brand,100),brandLogo:url(c.brandLogoUrl||c.brandLogo,'ahlsell',true),category,url:link,image:url(c.image?.url,'ahlsell',true),images:[c.image,c.variantImages],enhet:'stk',familyCode:text(c.code,200),variantCount:Math.max(1,Number(c.numberOfVariants)||1),attributes:[]}];
 });
 return {items,total:Math.max(0,Number(data.productCount)||0),page:Number(data.currentPage)||1,rawCount:data.productCards.length,secondary:!!data.hasSecondarySearchResults};
}
/* 9.9.63: lagerstatus hos Brødrene Dahl. Søket gir en «nøkkel» per vare; selve tallet hentes samlet etterpå. */
function dahlStockCtx(p){try{const c=p&&p.centralStock&&p.centralStock.context;return c&&typeof c==='object'&&c.variationCode?c:null;}catch(e){return null;}}
const DAHL_STOCK_TYPE='Avensia.Common.Stock.CentralStockDetailsViewModel,Avensia.Common';
const sortKeys=o=>{if(Array.isArray(o))return o.map(sortKeys);if(o&&typeof o==='object'){const r={};for(const k of Object.keys(o).sort())r[k]=sortKeys(o[k]);return r;}return o;};
function dahlStockFact(x){
 if(!x||typeof x!=='object'||x.isFailed)return null;
 const q=Number(x.quantity)||0,seg=text(x.segmentedQuantity,20),lvl=text(x.stockLevel,20).toLowerCase(),exp=text(x.expectedInStockDate,40);
 if(seg&&seg!=='0')return {state:'in',count:seg};
 if(q>0)return {state:'in',count:String(Math.round(q))};
 if(lvl==='high'||lvl==='medium'||lvl==='low')return {state:'in'};
 if(exp){const d=new Date(exp);if(!isNaN(d))return {state:'out',back:d.toISOString().slice(0,10)};}
 return {state:'out'};
}
async function dahlStock(items,signal,fetcher){
 const list=(items||[]).filter(v=>v&&v.source==='dahl'&&v.stockCtx).slice(0,30);
 if(!list.length)return new Map();
 const parts=list.map((v,i)=>'{'+(i===0?'t:"'+DAHL_STOCK_TYPE+'",':'')+'c:'+JSON.stringify(sortKeys(v.stockCtx))+'}');
 const data=await fetchData({path:'/_catalog/dahl-stock',init:{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json','X-Requested-With':'XMLHttpRequest'},body:JSON.stringify('['+parts.join(',')+']')}},signal,fetcher);
 const out=new Map();if(!Array.isArray(data))return out;
 list.forEach((v,i)=>{const f=dahlStockFact(data[i]);if(f)out.set(v.key,f);});
 return out;
}
function dahlItem(p){
 const id=nrf(p?.nrfNumberM3C),link=url(p?.url||p?.canonicalUrl,'dahl');if(!id||!link||!text(p.displayName))return null;
 const attributes=Object.entries(p.variantSelectorSpecification||{}).map(([name,value])=>({name:text(name),value:text(value),unit:''}));
 let image=url(p.images?.[0]?.url,'dahl',true);if(image&&new URL(image).hostname==='media.bluestonepim.com'){const u=new URL(image);u.searchParams.set('w','400');image=u.href;}
 return {key:'dahl:'+id,source:'dahl',kilde:'Brødrene Dahl',nrf:id,artnr:text(p.itemNumber||p.sgdnId,80),navn:text(p.displayName),brand:text(p.brandName,100),brandLogo:url(p.brandLogoUrl,'dahl',true),category:'',url:link,image,images:(p.images||[]).filter(v=>!v.isVideoContent),enhet:unit(p.units?.sales?.name||p.units?.base?.name||p.unit),variantCount:1,attributes,stockCtx:dahlStockCtx(p)};
}
function dahlResult(data,previousTotal=0){
 const rows=Array.isArray(data)?data:Array.isArray(data?.products)?data.products:data?.nrfNumberM3C?[data]:null;
 if(!rows)throw Error('Brødrene Dahl ga et ukjent svar.');
 return {items:rows.map(dahlItem).filter(Boolean),total:Array.isArray(data)?previousTotal:Math.max(0,Number(data.totalProductCount) || rows.length),rawCount:rows.length,exact:!!data?.nrfNumberM3C,secondary:!!data?.didYouMean};
}
function ahlsellVariants(data,parent){
 if(!Array.isArray(data?.items))throw Error('Variantene kunne ikke leses.');
 return data.items.flatMap(v=>{
  const artnr=text(v.code,80),link=url(v.url,'ahlsell');if(!artnr||!link||v.isReplacement)return [];
  const attributes=Object.entries(v.attributes||{}).map(([key,a])=>({name:text(data.settings?.headers?.[key]||key,100),value:text(a.value,180),unit:text(a.unit,30)}));
  const dimensions=attributes.filter(a=>/dimensjon|diameter|rørdia|gjenge|tilkobling|størrelse|veggtykkelse|^dn ?[12]?$/i.test(a.name)).map(a=>a.value+(a.unit?' '+a.unit:''));
  const enhet=Object.values(v.attributes||{}).find(a=>a.isUnit)?.value;
  return [{...parent,key:'ahlsell-variant:'+artnr,nrf:'',artnr,navn:text(v.productName||parent.navn)+(dimensions.length?' · '+dimensions.join(' / '):''),url:link,image:url(v.image?.url,'ahlsell',true)||parent.image,images:[v.image,parent.image,parent.images],enhet:unit(enhet),attributes,variantCount:1}];
 });
}
function compiledQuery(query,filters={}){
 const words=[query,filters.material,filters.type];
 if(filters.size){const [kind,v]=filters.size.split(':');words.push(kind==='mm'?v+' mm':v+'"');}
 // A brand is sent using its native field where supported; Dahl accepts it as a search term.
 return words.filter(Boolean).map(v=>text(v,100)).filter((v,i,a)=>a.findIndex(x=>norm(x)===norm(v))===i).join(' ').trim().slice(0,240);
}
function requestSpec(source,query,filters={},page=0,extra={}){
 if(!SOURCES[source])throw Error('Ukjent grossist.');
 const q=compiledQuery(query,filters);
 if(source==='heidenreich'){
  const parts=[];if(filters.brand)parts.push('brand:'+JSON.stringify(filters.brand));if(extra.filter)parts.push(extra.filter);
  return {path:SOURCES[source].path,init:{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({configurations:{prod_storefront_product:{indexName:'prod_storefront_product',itemsPerPage:60,distinct:false,page,filters:parts.join(' AND ')||undefined}},query:q})}};
 }
 if(source==='ahlsell'){
  const p=new URLSearchParams({'parameters.SearchPhrase':q,'parameters.page':String(page+1)});
  if(filters.brand)p.set('parameters.Facets[static_virtual_brand]',filters.brand);
  if(filters.vvs)p.set('parameters.Facets[static_top_level_category_name]','VVS Teknisk');
  return {path:SOURCES[source].path+'?'+p,init:{headers:{Accept:'application/json','X-Language':'no'}}};
 }
 const size=120,offset=page*size,exact=/^\d{7}$/.test(q)&&!filters.brand;
 const p=new URLSearchParams({q:[q,filters.brand].filter(Boolean).join(' '),count:String(exact?24:offset+size),skip:String(offset)});
 return {path:(exact?'/_catalog/dahl-exact':SOURCES[source].path)+'?'+p,init:{headers:{Accept:'application/json','X-Requested-With':'XMLHttpRequest'}}};
}
const pendingRequests=new Map(),networkQueue=[];
let activeRequests=0;
const abortError=()=>new DOMException('Avbrutt','AbortError');
function runNetworkQueue(){
 while(activeRequests<6&&networkQueue.length){
  const job=networkQueue.shift();job.signal.removeEventListener('abort',job.cancel);
  if(job.signal.aborted){job.reject(abortError());continue;}
  activeRequests++;
  Promise.resolve().then(job.task).then(job.resolve,job.reject).finally(()=>{activeRequests--;runNetworkQueue();});
 }
}
function scheduleNetwork(signal,task){
 return new Promise((resolve,reject)=>{
  const job={signal,task,resolve,reject,cancel:null};
  job.cancel=()=>{const at=networkQueue.indexOf(job);if(at>=0){networkQueue.splice(at,1);reject(abortError());}};
  if(signal.aborted){reject(abortError());return;}
  signal.addEventListener('abort',job.cancel,{once:true});networkQueue.push(job);runNetworkQueue();
 });
}
function rememberResponse(key,value,bytes){
 if(bytes>=10*1024*1024)return;
 const old=cache.get(key);if(old)cacheBytes-=old.bytes;
 cache.set(key,{value,bytes,until:Date.now()+5*60000});cacheBytes+=bytes;
 while(cache.size>1&&(cacheBytes>14*1024*1024||cache.size>55)){
  const first=cache.keys().next().value;cacheBytes-=cache.get(first).bytes;cache.delete(first);
 }
}
function requestEntry(key,spec,fetcher){
 const controller=new AbortController(),entry={controller,fetcher,clients:new Set(),promise:null};
 entry.promise=scheduleNetwork(controller.signal,async()=>{
  const timer=setTimeout(()=>controller.abort('timeout'),25000);
  try{
   const response=await fetcher.call(root,spec.path,{...spec.init,signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
   if(!response.ok)throw Error(response.status===404?'Søkerutene mangler. Last opp hele Netlify-mappen, inkludert _redirects.':'Katalogen svarte ikke (HTTP '+response.status+').');
   const raw=await response.text();let value;
   try{value=spec.format==='text'?raw:JSON.parse(raw);}catch{throw Error('Katalogen leverte ikke produktdata. Kontroller Netlify-oppsettet.');}
   if(controller.signal.aborted)throw abortError();
   rememberResponse(key,value,raw.length*2);return value;
  }catch(e){if(controller.signal.aborted&&controller.signal.reason==='timeout')throw Error('Katalogen brukte for lang tid. Prøv igjen.');throw e;}
  finally{clearTimeout(timer);}
 });
 pendingRequests.set(key,entry);
 const cleanup=()=>{if(pendingRequests.get(key)===entry)pendingRequests.delete(key);};
 entry.promise.then(cleanup,cleanup);return entry;
}
async function fetchData(spec,signal,fetcher=root.fetch){
 if(signal?.aborted)throw abortError();
 const key=(spec.format||'json')+'\n'+spec.path+'\n'+(spec.init.body||''),cached=cache.get(key);
 if(cached&&cached.until>Date.now()){cache.delete(key);cache.set(key,cached);return cached.value;}
 const prior=pendingRequests.get(key),entry=prior&&!prior.controller.signal.aborted&&prior.fetcher===fetcher?prior:requestEntry(key,spec,fetcher);
 return new Promise((resolve,reject)=>{
  const client={};let settled=false;entry.clients.add(client);
  const done=()=>{settled=true;entry.clients.delete(client);signal?.removeEventListener('abort',cancel);};
  const cancel=()=>{
   if(settled)return;done();reject(abortError());
   if(!entry.clients.size){if(pendingRequests.get(key)===entry)pendingRequests.delete(key);entry.controller.abort();}
  };
  signal?.addEventListener('abort',cancel,{once:true});
  if(signal?.aborted){cancel();return;}
  entry.promise.then(value=>{if(!settled){done();resolve(value);}},error=>{if(!settled){done();reject(signal?.aborted?abortError():error);}});
 });
}
function clearResponseCache(){cache.clear();cacheBytes=0;}

async function variants(parent,filters={},signal,fetcher){
 if(parent.source!=='ahlsell'||!parent.familyCode)return [parent];
 const params=new URLSearchParams({'productCode':parent.familyCode,'activeVariantNumber':parent.artnr});
 const spec=requestSpec('ahlsell','',filters);for(const [k,v] of new URLSearchParams(spec.path.split('?')[1]||''))if(k.startsWith('parameters.Facets')||k.startsWith('parameters.IntervalFacets'))params.append(k,v);
 const data=await fetchData({path:'/_catalog/ahlsell-variants?'+params,init:{headers:{Accept:'application/json','X-Language':'no'}}},signal,fetcher);
 return ahlsellVariants(data,parent);
}
async function mapPool(items,limit,fn){const out=new Array(items.length);let index=0;await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{for(;;){const i=index++;if(i>=items.length)return;out[i]=await fn(items[i],i);}}));return out;}
async function searchAll(source,query,filters,signal,onBatch,fetcher){
 const seen=new Set(),seenRaw=new Set();let total=0,processed=0,batches=0,secondary=false,incomplete=false,variantErrors=0;
 const add=async(result)=>{
  secondary=secondary||result.secondary;
  let items=result.items;
  if(source==='ahlsell'&&filters.size){const expanded=await mapPool(items,4,async item=>{try{return await variants(item,filters,signal,fetcher);}catch(e){if(e.name==='AbortError')throw e;variantErrors++;return []}});items=expanded.flat().filter(v=>dimensionMatch(v,filters.size));}
  else if(filters.size)items=items.filter(v=>dimensionMatch(v,filters.size));
  const fresh=items.filter(v=>!seen.has(v.key)&&seen.add(v.key));batches++;
  onBatch({items:fresh,total,processed,batches,secondary,variantErrors});
  await new Promise(resolve=>setTimeout(resolve,0));
 };
 if(source==='heidenreich'){
  const rootResult=heidenreichResult(await fetchData(requestSpec(source,query,filters),signal,fetcher));total=rootResult.total;
  for(const h of rootResult.raw)if(h.id)seenRaw.add(h.id);processed=seenRaw.size;await add(rootResult);
  // The source caps a single query at 1,000 hits. Partition by real catalogue facets
  // and deduplicate concrete variant IDs so broad searches are not silently truncated.
  async function collect(result,extraFilter='',depth=0){
   if(signal?.aborted)throw new DOMException('Avbrutt','AbortError');
   if(result.total<=Math.min(1000,result.pages*result.pageSize)){
    for(let start=1;start<result.pages;start+=3){const pages=Array.from({length:Math.min(3,result.pages-start)},(_,i)=>start+i);const results=await Promise.all(pages.map(p=>fetchData(requestSpec(source,query,filters,p,{filter:extraFilter}),signal,fetcher).then(heidenreichResult)));for(const next of results){for(const h of next.raw)if(h.id)seenRaw.add(h.id);processed=seenRaw.size;await add(next);}}return;
   }
   const fields=['brand','manufacturerName','category.lvl2','category.lvl3','series'];
   let field=fields.find(k=>{const values=result.facets[k]||{},counts=Object.values(values);return counts.length>1&&counts.reduce((a,b)=>a+b,0)>=result.total&&Math.max(...counts)<result.total;});
   if(!field||depth>6){incomplete=true;return;}
   const entries=Object.entries(result.facets[field]);
   for(const [value,count] of entries){
    if(signal?.aborted)throw new DOMException('Avbrutt','AbortError');
    const already=result.raw.filter(h=>field.startsWith('category.')?(h.category?.[field.slice(9)]||[]).includes(value):Array.isArray(h[field])?h[field].includes(value):h[field]===value).length;
    if(already>=count)continue;
    const clause=field+':'+JSON.stringify(value),combined=[extraFilter,clause].filter(Boolean).join(' AND ');
    const branch=heidenreichResult(await fetchData(requestSpec(source,query,filters,0,{filter:combined}),signal,fetcher));
    for(const h of branch.raw)if(h.id)seenRaw.add(h.id);processed=seenRaw.size;await add(branch);
    if(branch.total>=result.total){incomplete=true;continue;}
    await collect(branch,combined,depth+1);
   }
  }
  await collect(rootResult);if(seenRaw.size<total)incomplete=true;
 }else if(source==='ahlsell'){
  for(let page=0;;page++){
   const result=ahlsellResult(await fetchData(requestSpec(source,query,filters,page),signal,fetcher));total=result.total;processed+=result.rawCount;
   const before=seen.size;await add(result);
   if(!result.rawCount||processed>=total)break;
   if(!filters.size&&seen.size===before){incomplete=true;break;}
  }
 }else{
  const exact=/^\d{7}$/.test(compiledQuery(query,filters))&&!filters.brand;
  for(let page=0;;page++){
   const result=dahlResult(await fetchData(requestSpec(source,query,filters,page),signal,fetcher),total);total=result.total;processed=Math.min(total,(page+1)*120);await add(result);
   if(exact||result.exact||processed>=total)break;
   if(!result.rawCount){incomplete=true;break;}
  }
 }
 return {total,processed,count:seen.size,secondary,incomplete,variantErrors,batches};
}
root.RorkassaCatalogue={dahlStock,dahlStockFact,SOURCES,text,nrf,unit,url,norm,dimensionMatch,heidenreichResult,ahlsellResult,dahlResult,ahlsellVariants,compiledQuery,requestSpec,fetchData,searchAll,variants,clearResponseCache};
})(globalThis);
