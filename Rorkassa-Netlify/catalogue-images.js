/* Product photos from the supplier's own record or product page. */
(function(root){
'use strict';
const C=root.RorkassaCatalogue,cache=new Map();
function imageValues(value){
 if(Array.isArray(value))return value.flatMap(imageValues);
 if(typeof value==='string')return [value];
 if(value&&typeof value==='object')return imageValues(value.absoluteUrl||value.url||value.contentUrl||value.src||'');
 return [];
}
/* 9.9.61: be bildeserveren om et bilde i riktig størrelse i stedet for originalen.
   Dahl-bilder går fra ~500 kB til ~35 kB, Heidenreich fra ~55 kB til ~23 kB.
   Originalen ligger rett bak som reserve hvis det mindre bildet ikke kommer. */
function sized(u,w){
 try{const x=new URL(String(u||''));w=Math.max(80,Math.min(1600,Math.round(+w||600)));
  if(x.hostname==='heidenreich.cdn-norce.tech'||x.hostname==='media.bluestonepim.com'){
   /* Har adressen allerede en mindre bredde (Dahl: 400), beholdes den for kort – bare større visninger ber om mer */
   const had=+x.searchParams.get('w')||0;if(had&&had<=w&&w<=600)return x.href;
   x.searchParams.set('w',String(w));return x.href;}
  if(x.hostname==='cdn.sanity.io'){x.searchParams.set('w',String(w));x.searchParams.set('auto','format');return x.href;}
  return x.href;
 }catch(e){return String(u||'');}
}
function candidates(values,source){
 const raw=[...new Set(imageValues(values).map(v=>C.url(v,source,true)).filter(v=>v&&!/(?:placeholder|sprite|logo[_./-]|transparent|spacer\.)/i.test(v)))].slice(0,8);
 const out=[];for(const v of raw){const s=sized(v,600);out.push(s);if(s!==v)out.push(v);}
 return [...new Set(out)].slice(0,12);
}
function fromSrcset(value){
 return String(value||'').split(/,\s*(?=(?:https?:)?\/\/|\/(?!\/))/).map(v=>v.trim().replace(/\s+[\d.]+[wx]$/,''));
}
function elementImages(element,source){
 if(!element)return [];
 const nodes=element.matches?.('img,source')?[element]:[...element.querySelectorAll('img,source')];
 return candidates(nodes.flatMap(n=>[n.getAttribute('data-src'),n.getAttribute('data-original'),...fromSrcset(n.getAttribute('data-srcset')),...fromSrcset(n.getAttribute('srcset')),n.getAttribute('src')]).filter(Boolean),source);
}
function pageImages(html,source){
 if(typeof html!=='string')return [];
 const doc=new DOMParser().parseFromString(html,'text/html'),values=[];
 function visit(node,depth=0){
  if(!node||depth>7)return;
  if(Array.isArray(node)){node.forEach(v=>visit(v,depth+1));return;}
  if(typeof node!=='object')return;
  const types=[].concat(node['@type']||[]);
  if(types.some(t=>/^(?:https?:\/\/schema\.org\/)?Product$/i.test(t)))values.push(node.image);
  for(const [key,value]of Object.entries(node))if(key!=='image')visit(value,depth+1);
 }
 for(const node of doc.querySelectorAll('script[type="application/ld+json"]')){
  try{if(node.textContent.length<2000000)visit(JSON.parse(node.textContent));}catch{}
 }
 values.push(elementImages(doc.querySelector('[itemtype$="/Product"] [itemprop="image"], .product-image, .product-gallery, [data-test="product-image"]'),source));
 for(const meta of doc.querySelectorAll('meta[property="og:image"],meta[property="og:image:secure_url"],meta[name="twitter:image"]'))values.push(meta.content);
 return candidates(values,source);
}
function detailPath(item){
 const link=C.url(item.url,item.source);if(!link)throw Error('Produktlenken mangler.');
 const u=new URL(link);
 if(u.origin!==C.SOURCES[item.source]?.origin||u.pathname==='/')throw Error('Ugyldig produktlenke.');
 return '/_catalog/image/'+item.source+u.pathname+u.search;
}
async function productImages(item,signal,fetcher){
 const key=item.source+'|'+item.url,found=cache.get(key);
 if(found&&Date.now()-found.at<(found.images.length?300000:60000))return found.images;
 const html=await C.fetchData({path:detailPath(item),format:'text',init:{credentials:'omit',headers:{Accept:'text/html'}}},signal,fetcher);
 const images=pageImages(html,item.source);cache.set(key,{at:Date.now(),images});
 if(cache.size>160)cache.delete(cache.keys().next().value);
 return images;
}
Object.assign(C,{imageCandidates:candidates,imageSized:sized,elementImages,pageImages,productImages});
})(globalThis);
