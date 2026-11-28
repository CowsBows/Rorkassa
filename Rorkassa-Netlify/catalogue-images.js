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
function candidates(values,source){
 return [...new Set(imageValues(values).map(v=>C.url(v,source,true)).filter(v=>v&&!/(?:placeholder|sprite|logo[_./-]|transparent|spacer\.)/i.test(v)))].slice(0,8);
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
Object.assign(C,{imageCandidates:candidates,elementImages,pageImages,productImages});
})(globalThis);
