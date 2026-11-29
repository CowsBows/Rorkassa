/* Public supplier catalogues. HTML/XML is parsed in an inert document, never inserted. */
(function(root){
'use strict';
const C=root.RorkassaCatalogue;
if(!C)throw Error('Produktkatalogen må lastes først.');
Object.assign(C.SOURCES,{
 kruge:{name:'Kruge',origin:'https://www.kruge.no',path:'/_catalog/kruge'},
 tyco:{name:'Tyco',origin:'https://www.tyco-fire.com',path:'/_catalog/tyco-register'},
 armatec:{name:'Armatec',origin:'https://www.armatec.com',path:'/_catalog/armatec'},
 abkqviller:{name:'ABK-Qviller',origin:'https://www.abkqviller.no',path:'/_catalog/abkqviller'}
});
const extraKeys=['kruge','tyco','armatec','abkqviller'];
const txt=node=>C.text(node?.textContent||'',1500).replace(/\s+/g,' ').trim();
function parseHTML(value){
 if(typeof value!=='string')throw Error('Leverandøren leverte et ukjent svar.');
 // Source scripts, frames, embedded objects and their URLs never become part of the app.
 const clean=value.replace(/<(script|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
 return new DOMParser().parseFromString(clean,'text/html');
}
const previousURL=C.url;
C.url=function(value,source,image=false){
 if(!extraKeys.includes(source))return previousURL(value,source,image);
 if(typeof value!=='string'||!value.trim())return '';
 try{
  const origin=C.SOURCES[source].origin,u=new URL(value,origin);
  if(u.protocol!=='https:'||u.username||u.password)return '';
  const own=u.origin===origin;
  return own||(image&&source==='kruge'&&u.hostname==='res.cloudinary.com'&&u.pathname.startsWith('/kruge-no-no/'))?u.href:'';
 }catch{return '';}
};
function sourceItem(source,data){return {source,kilde:C.SOURCES[source].name,nrf:'',artnr:'',brand:'',category:'',image:'',enhet:'stk',variantCount:1,attributes:[],productKind:'variant',...data};}
function supplierQuery(query,filters){return [C.compiledQuery(query,filters),filters.brand].filter(Boolean).join(' ').slice(0,260);}
function krugeResult(html){
 const doc=parseHTML(html);
 if(!doc.querySelector('#results, [data-test="wrapper-products"]'))throw Error('Kruge leverte ikke en produktliste. Prøv igjen.');
 const rows=[...doc.querySelectorAll('[data-test="wrapper-product"]')];
 const items=rows.flatMap(row=>{
  const artnr=C.text(row.querySelector('meta[itemprop="sku"]')?.content,100);
  const navn=C.text(row.querySelector('meta[itemprop="name"]')?.content||txt(row.querySelector('[data-test="product-name"]')),600);
  const link=C.url(row.querySelector('a[itemprop="url"], [data-test="product-name"] a')?.getAttribute('href'),'kruge');
  if(!artnr||!navn||!link)return [];
  return [sourceItem('kruge',{key:'kruge:'+artnr,artnr,navn,url:link,brand:'Kruge',
   image:C.elementImages?.(row,'kruge')[0]||C.url(row.querySelector('img')?.getAttribute('src'),'kruge',true),images:C.elementImages?.(row,'kruge')||[],
   description:txt(row.querySelector('[itemprop="description"]')),rawId:(row.getAttribute('data-itag')||'').split('_')[0],
   familyCode:artnr,hasVariants:true,productKind:'series',variantCount:0})];
 });
 return {items,total:items.length,rawCount:rows.length,hasMore:txt(doc.querySelector('#hasMore'))==='true'};
}
function krugeVariants(html,parent){
 const doc=parseHTML(html),rows=[...doc.querySelectorAll('.pro-variant-list-table tbody tr')];
 if(!doc.querySelector('.pro-variant-list-table'))throw Error('Kruge leverte ikke variantlisten.');
 return rows.flatMap(row=>{
  const cells=[...row.querySelectorAll('td[data-label]')];
  const cell=name=>cells.find(c=>name.test(c.getAttribute('data-label')||''));
  const artnr=txt(cell(/^Kruge-varenummer$/i)),navn=txt(cell(/^Navn$/i));
  if(!artnr||!navn)return [];
  const attributes=cells.filter(c=>/dimensjon|diameter|gjenge|lengde|tykkelse/i.test(c.getAttribute('data-label')||'')).map(c=>({name:c.getAttribute('data-label'),value:txt(c),unit:''}));
  const number=txt(cell(/^NRF(?:[- ]?nummer)?$/i)).replace(/\s/g,'');
  return [sourceItem('kruge',{...parent,key:'kruge-variant:'+artnr,artnr,nrf:C.nrf(number),navn,
   url:C.url('/product?number='+encodeURIComponent(artnr),'kruge'),
   image:C.elementImages?.(row,'kruge')[0]||C.url(row.querySelector('img')?.getAttribute('src'),'kruge',true)||parent.image,images:[C.elementImages?.(row,'kruge')||[],parent.image,parent.images],
   attributes,hasVariants:false,productKind:'variant',variantCount:1,resolved:true})];
 });
}
function armatecResult(html){
 const doc=parseHTML(html);
 if(!doc.querySelector('#search-heading, #result'))throw Error('Armatec leverte ikke en produktliste. Prøv igjen.');
 const rows=[...doc.querySelectorAll('#result a.c-search-result')];
 const seen=new Set();
 const items=rows.flatMap(row=>{
  const link=C.url(row.getAttribute('href'),'armatec');
  if(!link||!new URL(link).pathname.startsWith('/no/produkter/')||seen.has(link))return [];
  const navn=txt(row.querySelector('.c-search-result__heading'));if(!navn)return [];seen.add(link);
  return [sourceItem('armatec',{key:'armatec:'+new URL(link).pathname,navn,url:link,brand:'Armatec',
   image:C.elementImages?.(row,'armatec')[0]||C.url(row.querySelector('img')?.getAttribute('src'),'armatec',true),images:C.elementImages?.(row,'armatec')||[],description:txt(row.querySelector('.c-search-result__text')),
   productKind:'series',hasVariants:true,variantCount:0})];
 });
 const totalText=txt(doc.querySelector('#section-filter a[href*="section=product"]'))||txt(doc.querySelector('#search-heading'));
 const total=Number((totalText.match(/\d[\d\s\u00a0]*/)||['0'])[0].replace(/\s/g,''))||0;
 const next=doc.querySelector('#result a.get-more__button')?.getAttribute('href');
 let nextPage=0;try{nextPage=Number(new URL(next,C.SOURCES.armatec.origin).searchParams.get('page'))||0;}catch{}
 return {items,total:Math.max(total,items.length),rawCount:rows.length,nextPage,hasMore:nextPage>0};
}
function armatecVariants(html,parent){
 const doc=parseHTML(html),table=doc.querySelector('table.c-variants-table');
 if(!table)throw Error('Armatec oppgir ingen variantliste for denne produktserien. Se produktinformasjonen.');
 return [...table.querySelectorAll('tbody tr')].flatMap(row=>{
  const cells=[...row.querySelectorAll('td[data-th]')];
  const numberCell=cells.find(c=>/Artikkelnummer/i.test(c.getAttribute('data-th'))),artnr=txt(numberCell);
  const link=C.url(numberCell?.querySelector('a')?.getAttribute('href'),'armatec');
  if(!artnr||!link)return [];
  const attributes=cells.filter(c=>!/(Artikkelnummer|Avs\.dato)/i.test(c.getAttribute('data-th'))).map(c=>({name:c.getAttribute('data-th'),value:txt(c),unit:''}));
  const dims=attributes.filter(a=>/^(DN|PN)$|dimensjon|tilkobling/i.test(a.name)).map(a=>a.name+' '+a.value).join(' · ');
  const nrfCell=cells.find(c=>/^NRF/i.test(c.getAttribute('data-th')));
  return [sourceItem('armatec',{...parent,key:'armatec-variant:'+artnr,artnr,nrf:C.nrf(txt(nrfCell)),
   navn:parent.navn+' · '+artnr+(dims?' · '+dims:''),url:link,attributes,hasVariants:false,productKind:'variant',variantCount:1,resolved:true})];
 });
}
function abkResult(data){
 if(!data||!Array.isArray(data.items)||!data.paging)throw Error('ABK-Qviller leverte et ukjent svar.');
 const items=data.items.flatMap(p=>{
  const artnr=C.text(p.variantCode||p.code,100),link=C.url(p.absoluteUrl||p.url,'abkqviller');
  if(!artnr||!link||!p.name||p.isExpired)return [];
  const family=!p.variantCode;
  return [sourceItem('abkqviller',{key:'abkqviller:'+artnr,artnr,familyCode:C.text(p.code,100),navn:C.text(p.name),url:link,
   nrf:C.nrf(p.nrfNumber||p.nrf),brand:C.text(p.brand,100),category:C.text((p.gtmCategories||[]).join(' · ')),
   description:C.text(p.shortDescription),image:C.url(p.absoluteImageUrl||p.mainImage?.absoluteUrl,'abkqviller',true),images:[p.absoluteImageUrl,p.mainImage,p.images],
   enhet:C.unit(p.unit||p.salesUnit),attributes:p.mostImportantAttribute?[{name:'Egenskap',value:C.text(p.mostImportantAttribute),unit:''}]:[],
   productKind:family?'series':'variant',resolved:!family})];
 });
 return {items,total:Math.max(0,Number(data.paging.totalNumberOfItems)||0),rawCount:data.items.length,page:Number(data.paging.page)||1,pageSize:Number(data.paging.pageSize)||100};
}
const TYCO_CATEGORIES={
 'sprinklers-nozzles-and-accessories':'Sprinklere, dyser og tilbehør',
 'valves-devices-and-components':'Ventiler og komponenter',
 'valves-and-accessories':'Ventiler og tilbehør',
 'grooved-products':'Rilledeler og rillekoblinger',
 'stainless-steel-systems':'Rustfrie rørsystemer',
 'flexible-hose-assemblies-and-components':'Sprinklerslanger og tilbehør',
 'mlc-s-pipe-system':'MLC-S rørsystem',
 'corrosion-solutions':'Korrosjonsbeskyttelse',
 'performance-based-design':'Prosjekterte sprinklerløsninger',
 'antifreeze':'Frostvæske'
};
const TYCO_WORDS={sprinklerhode:['sprinkler'],sprinklerhoder:['sprinkler'],sprinkleranlegg:['sprinkler'],sprinklerdyse:['nozzle'],sprinklerslange:['sprinkler hose','flexible hose'],sprinklerslanger:['sprinkler hose','flexible hose'],ventil:['valve'],ventiler:['valve'],alarmventil:['alarm valve','deluge valve'],spjeldventil:['butterfly'],tilbakeslagsventil:['check valve'],reduksjonsventil:['pressure reducing'],dyse:['nozzle'],dyser:['nozzle'],rør:['pipe','tube'],kobber:['copper'],bend:['elbow','bend'],muffe:['coupling','socket'],kobling:['coupling'],rillekobling:['coupling'],rilledeler:['grooved'],rille:['grooved'],slange:['hose'],rustfri:['stainless'],stål:['steel'],frostvæske:['antifreeze'],tørr:['dry'],våt:['wet'],stående:['upright'],hengende:['pendent'],sidevegg:['sidewall']};
const compact=v=>C.norm(v).replace(/[^a-z0-9æøå]/g,'');
function tycoMatches(item,query,filters={}){
 const terms=supplierQuery(query,filters).replace(/\btyco\b/gi,'').trim().split(/\s+/).filter(Boolean);
 const hay=C.norm([item.navn,item.category,item.url].join(' ')).replace(/[-_]/g,' '),flat=compact(hay);
 return terms.every(t=>(TYCO_WORDS[C.norm(t)]||[t]).some(word=>hay.includes(C.norm(word))||flat.includes(compact(word))));
}
function tycoResult(xml,query,filters={}){
 if(typeof xml!=='string')throw Error('Tyco leverte et ukjent produktregister.');
 const doc=new DOMParser().parseFromString(xml,'application/xml');
 if(doc.querySelector('parsererror')||!doc.querySelector('urlset'))throw Error('Tycos offentlige produktregister kunne ikke leses.');
 const links=[...doc.getElementsByTagNameNS('*','loc')].map(n=>C.url(txt(n),'tyco')).filter(Boolean);
 const unique=[...new Set(links)];
 const all=unique.filter(link=>{
  const path=new URL(link).pathname.split('/').filter(Boolean);
  return path[0]?.toLowerCase()==='products-and-solutions'&&path.length>=4&&!unique.some(other=>other.startsWith(link.replace(/\/$/,'')+'/'));
 }).map(link=>{
  const path=new URL(link).pathname.split('/').filter(Boolean),slug=decodeURIComponent(path.at(-1));
  const navn=slug.replace(/_(fsp|fis)$/i,'').replace(/[-_]+/g,' ').replace(/\b\w/g,s=>s.toUpperCase())
   .replace(/\bTy (B|Frb|Frl|L|Fs|Frfs)\b/gi,(_,x)=>'TY-'+x.toUpperCase())
   .replace(/\b(Dv|Bfv|Av|Cv|Rv|Raven|Esfr|Mlcs)\b/gi,s=>s.toUpperCase());
  return sourceItem('tyco',{key:'tyco:'+new URL(link).pathname,navn,url:link,brand:'Tyco',
   category:TYCO_CATEGORIES[path[1]]||path[1].replace(/-/g,' '),productKind:'model',resolved:true,registerEntry:true});
 });
 if(!all.length)throw Error('Tycos produktregister inneholdt ingen lesbare produktmodeller.');
 const items=filters.size?[]:all.filter(v=>tycoMatches(v,query,filters));
 const note=filters.size?'Tycos produktregister oppgir ikke dimensjonsvarianter. Fjern dimensjonsfilteret for å vise modellene.':'Tyco: offentlige modeller og produktserier. Registeret oppgir ikke norske NRF-numre eller bestillingsnumre. Velg konkret utførelse i produktinformasjonen.';
 return {items,total:items.length,rawCount:all.length,note};
}
const previousSpec=C.requestSpec;
C.requestSpec=function(source,query,filters={},page=0){
 if(!extraKeys.includes(source))return previousSpec(source,query,filters,page);
 const q=supplierQuery(query,filters),headers={Accept:'application/json','Content-Type':'application/json'};
 if(source==='kruge')return {path:C.SOURCES.kruge.path+'?action=search&tab=products',format:'text',init:{method:'POST',headers:{...headers,Accept:'text/html'},body:JSON.stringify({query:q,dispatcherType:'search',dispatcherId:null,context:'search',filters:[],size:page===0?40:(page+1)*100,orderBy:null,orderDir:null,extraParams:{pricesWithVat:true}})}};
 if(source==='armatec')return {path:C.SOURCES.armatec.path+'?'+new URLSearchParams({q,section:'product',page:String(page+1)}),format:'text',init:{headers:{Accept:'text/html'}}};
 if(source==='abkqviller')return {path:C.SOURCES.abkqviller.path+'?'+new URLSearchParams({query:q}),init:{method:'POST',headers,body:JSON.stringify({page:page+1,pageSize:100,categoryCode:null,facets:[],activeTab:0})}};
 return {path:C.SOURCES.tyco.path,format:'text',init:{headers:{Accept:'application/xml,text/xml'}}};
};
const previousVariants=C.variants;
C.variants=async function(parent,filters={},signal,fetcher){
 if(parent.source==='armatec'){
  const url=new URL(parent.url);if(url.origin!==C.SOURCES.armatec.origin||!url.pathname.startsWith('/no/produkter/'))throw Error('Ugyldig produktlenke.');
  const html=await C.fetchData({path:'/_catalog/armatec-product/'+url.pathname.slice('/no/produkter/'.length),format:'text',init:{headers:{Accept:'text/html'}}},signal,fetcher);
  return armatecVariants(html,parent);
 }
 if(parent.source==='kruge'){
  const number=C.text(parent.familyCode||parent.artnr,100);if(!number)throw Error('Kruge-varenummeret mangler.');
  const html=await C.fetchData({path:'/_catalog/kruge-product?'+new URLSearchParams({number}),format:'text',init:{headers:{Accept:'text/html'}}},signal,fetcher);
  const doc=parseHTML(html),element=doc.querySelector('[data-pro-variant-list-id]'),listId=element?.getAttribute('data-pro-variant-list-id');
  const id=(html.match(/pro-variant-list-load-variant-table&id=(\d+)/)||[])[1];
  if(!/^\d+$/.test(listId||'')||!/^\d+$/.test(id||''))throw Error('Kruge oppgir ingen lesbar variantliste. Se produktinformasjonen.');
  const variants=await C.fetchData({path:'/_catalog/kruge-variants?'+new URLSearchParams({action:'pro-variant-list-load-variant-table',id,listId}),format:'text',init:{headers:{Accept:'text/html'}}},signal,fetcher);
  return krugeVariants(variants,parent);
 }
 return previousVariants(parent,filters,signal,fetcher);
};
const previousSearch=C.searchAll;
C.searchAll=async function(source,query,filters={},signal,onBatch,fetcher){
 if(!extraKeys.includes(source))return previousSearch(source,query,filters,signal,onBatch,fetcher);
 const seen=new Set(),seenFamilies=new Set();let total=0,processed=0,batches=0,incomplete=false,variantErrors=0,note='';
 for(let page=0;;page++){
  const data=await C.fetchData(C.requestSpec(source,query,filters,page),signal,fetcher);
  const result=source==='kruge'?krugeResult(data):source==='armatec'?armatecResult(data):source==='abkqviller'?abkResult(data):tycoResult(data,query,filters);
  const freshFamilies=result.items.filter(v=>!seenFamilies.has(v.key)&&seenFamilies.add(v.key));
  let items=freshFamilies;
  if((filters.size||filters.onlyNRF)&&(source==='kruge'||source==='armatec')){
   let index=0;const expanded=[];
   await Promise.all(Array.from({length:Math.min(3,items.length)},async()=>{
    for(;;){const i=index++;if(i>=items.length)return;
     try{expanded[i]=await C.variants(items[i],filters,signal,fetcher);}catch(e){if(e.name==='AbortError'||signal?.aborted)throw e;variantErrors++;expanded[i]=[];}
    }
   }));items=expanded.flat();
  }
  if(filters.size&&source!=='tyco')items=items.filter(v=>C.dimensionMatch(v,filters.size));
  const fresh=items.filter(v=>!seen.has(v.key)&&seen.add(v.key));
  total=source==='kruge'?seenFamilies.size:result.total;
  processed=source==='abkqviller'?Math.min(total,(page+1)*result.pageSize):source==='tyco'?total:seenFamilies.size;
  note=result.note||'';batches++;onBatch({items:fresh,total,processed,batches,note});
  const more=source==='abkqviller'?processed<total:result.hasMore;
  if(!more)break;
  if(!freshFamilies.length||!result.rawCount){incomplete=true;break;}
  // A source that repeats its last page must not create an endless search.
  if(source==='armatec'&&result.nextPage!==page+2){incomplete=true;break;}
 }
 return {total,processed,count:seen.size,batches,incomplete,variantErrors,note};
};
Object.assign(C,{krugeResult,krugeVariants,armatecResult,armatecVariants,abkResult,tycoResult,tycoMatches});
})(globalThis);
