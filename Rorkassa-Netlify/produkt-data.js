/* Rørkassa 9.9.46 – produktdetaljer.
   Henter den offentlige produktsiden hos grossisten og plukker ut det en rørlegger trenger:
   bilder, beskrivelse, tekniske data, pakning, andre størrelser og dokumenter (datablad, FDV).
   Ingen priser, ingen innlogging. Heidenreich og Brødrene Dahl gir full produktside. */
(function(root){
'use strict';
const clean=v=>String(v==null?'':v).replace(/\s+/g,' ').trim();
const httpsOnly=u=>{try{const x=new URL(String(u||''),'https://example.invalid');return x.protocol==='https:'&&x.hostname!=='example.invalid'?x.href:'';}catch(e){return '';}};
function decode(s){return String(s).replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&#x27;/g,"'").replace(/&#(\d+);/g,(m,n)=>String.fromCharCode(+n));}
/* HTML-beskrivelse → rene avsnitt (ingen markup slipper gjennom) */
function paragraphs(html){
 const t=decode(String(html||'').replace(/<\s*(br|\/p|\/li|\/h\d|\/div)\s*\/?>/gi,'\n').replace(/<li[^>]*>/gi,'• ').replace(/<[^>]+>/g,''));
 return t.split(/\n+/).map(clean).filter(Boolean).slice(0,30);
}
const uniq=(arr,key)=>{const s=new Set();return arr.filter(x=>{const k=key(x);if(!k||s.has(k))return false;s.add(k);return true;});};
const attr=(name,value,unit)=>{name=clean(name).replace(/:$/,'');value=clean(value);unit=clean(unit);return name&&value?{name,value:unit&&!value.endsWith(unit)?value+' '+unit:value}:null;};

/* ---------- Heidenreich: produktdata ligger som JSON i sidens «flight»-skript ---------- */
function parseHeidenreich(html,nrf){
 let flight='';const re=/self\.__next_f\.push\((\[[\s\S]*?\])\)<\/script>/g;let m;
 while((m=re.exec(html))){try{const v=JSON.parse(m[1]);if(Array.isArray(v)&&typeof v[1]==='string')flight+=v[1];}catch(e){}}
 let found=null,any=null;
 const visit=(v,d)=>{if(!v||d>25||found)return;if(Array.isArray(v)){for(const x of v)visit(x,d+1);return;}if(typeof v!=='object')return;
  if(v.__typename==='Product'&&v.partNo){if(String(v.partNo)===String(nrf||'')){found=v;return;}if(!any)any=v;}
  for(const x of Object.values(v))visit(x,d+1);};
 for(const line of flight.split('\n')){const p=line.match(/^[a-zA-Z0-9]+:/);if(!p)continue;try{visit(JSON.parse(line.slice(p[0].length)),0);}catch(e){}}
 const P=found||any;if(!P)return null;
 const list=a=>Array.isArray(a)?a:[];
 const flat=a=>{const out=[];const walk=v=>{if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object'){if(v.name!=null&&v.value!=null&&typeof v.value!=='object')out.push(attr(v.name,v.value,v.unit));for(const [k,x] of Object.entries(v))if(k!=='value'&&x&&typeof x==='object')walk(x);}};walk(a);return out.filter(Boolean);};
 const pack=list(P.packagingSizes&&P.packagingSizes.sizes).map(s=>s&&s.value>1?`${s.value} ${clean(s.baseUnit||'stk').toLowerCase()} per ${clean(s.unit).toLowerCase()}`:'').filter(Boolean);
 return {
  source:'heidenreich',name:clean(P.name),nrf:clean(P.partNo),brand:clean(P.brand),maker:clean(P.manufacturer),
  category:clean(list(P.categories).map(c=>c&&c.name).filter(Boolean).pop()),
  images:uniq(list(P.images).map(httpsOnly),x=>x),
  intro:clean(P.shortDescription),text:paragraphs(P.description),
  tech:uniq(flat(P.technicalInformation),a=>a.name+a.value),
  info:uniq(flat(P.productInformation).filter(a=>!/fakturareferanse/i.test(a.name)),a=>a.name+a.value),
  packaging:pack,
  variants:list(P.variants).map(v=>({name:clean(v.name),nrf:clean(v.partNo),url:v.uniqueName?'https://www.heidenreich.no/produkt/'+encodeURIComponent(v.uniqueName):''})).filter(v=>v.name&&v.url),
  documents:uniq(list(P.documents).map(d=>({name:clean(d.name)||'Dokument',url:httpsOnly(d.url)})).filter(d=>d.url),d=>d.url),
 };
}

/* ---------- Brødrene Dahl: produktdata ligger i window.CURRENT_PAGE ---------- */
function grabObject(s,marker){
 const i=s.indexOf(marker);if(i<0)return null;const j=s.indexOf('{',i);if(j<0)return null;
 let d=0,str=false,esc=false;
 for(let k=j;k<s.length;k++){const c=s[k];
  if(str){if(esc)esc=false;else if(c==='\\')esc=true;else if(c==='"')str=false;continue;}
  if(c==='"')str=true;else if(c==='{')d++;else if(c==='}'){d--;if(!d){try{return JSON.parse(s.slice(j,k+1));}catch(e){return null;}}}}
 return null;
}
function parseDahl(html){
 const P=grabObject(html,'window.CURRENT_PAGE');if(!P||!P.displayName)return null;
 const list=a=>Array.isArray(a)?a:[];
 const imgs=list(P.images).filter(v=>v&&!v.isVideoContent).map(v=>{const u=httpsOnly(v.url);if(!u)return '';try{const x=new URL(u);if(x.hostname==='media.bluestonepim.com')x.searchParams.set('w','900');return x.href;}catch(e){return u;}});
 const long=list(P.longDescription&&P.longDescription.html).map(x=>typeof x==='string'?x:(x&&(x.html||x.value||''))).join('\n');
 return {
  source:'dahl',name:clean(P.displayName),nrf:clean(P.nrfNumberM3C),brand:clean(P.brandName),maker:'',
  category:clean(list(P.breadcrumbs).map(b=>b&&b.text).filter(Boolean).pop()),
  images:uniq(imgs.filter(Boolean),x=>x),
  intro:'',text:paragraphs(long),
  tech:uniq(list(P.specificationAttributes).map(a=>a&&attr(a.key,a.value)).filter(Boolean).filter(a=>!/^unspsc$|varenummer|varenr/i.test(a.name)),a=>a.name+a.value),
  info:[attr('Leverandørens varenr.',P.supplierProductNumber),attr('Dahl varenr.',P.sgdnId)].filter(Boolean),
  packaging:list(P.packagingInfo).map(p=>p&&p.amount>1?`${p.amount} stk per ${clean(p.packageUnitLong||p.packageUnit).toLowerCase()}`:'').filter(Boolean),
  variants:list(P.variations).map(v=>({name:clean(v.displayName||v.name||(v.specification&&Object.values(v.specification).join(' '))),nrf:clean(v.nrfNumberM3C||''),url:v.url?httpsOnly('https://www.dahl.no'+v.url):''})).filter(v=>v.name&&v.url),
  documents:uniq(list(P.documents).concat(list(P.epdDocuments)).map(d=>({name:clean(d.name)||'Dokument',url:httpsOnly(d.url)})).filter(d=>d.url),d=>d.url),
 };
}

/* ---------- Hent fra nettet via Rørkassas egne, faste mellomledd ---------- */
const memo=new Map();
function proxyPath(item){
 let u;try{u=new URL(item.url);}catch(e){return null;}
 if(item.source==='heidenreich'&&u.hostname.endsWith('heidenreich.no')&&u.pathname.startsWith('/produkt/'))return {path:'/_catalog/heiden-technical/'+u.pathname.slice(9),parse:h=>parseHeidenreich(h,item.nrf)};
 if(item.source==='dahl'&&u.hostname.endsWith('dahl.no'))return {path:'/_catalog/dahl-product'+u.pathname+u.search,parse:parseDahl};
 return null;
}
async function load(item,signal){
 const p=proxyPath(item);if(!p)return null;
 if(memo.has(p.path))return memo.get(p.path);
 const C=root.RorkassaCatalogue;
 const html=await C.fetchData({path:p.path,format:'text',init:{headers:{Accept:'text/html'}}},signal);
 const d=p.parse(String(html||''));
 if(d){memo.set(p.path,d);if(memo.size>60)memo.delete(memo.keys().next().value);}
 return d;
}
root.RorkassaProdukt={parseHeidenreich,parseDahl,paragraphs,load,canLoad:item=>!!proxyPath(item)};
})(globalThis);
