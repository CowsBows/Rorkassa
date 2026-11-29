/* Rørkassa 9.9.30 – tema «Liquid» (D) og «Jul – liquid».
   Liquid: lyst flytende glass over et varmt rom med et blankt kobberrør.
   Jul – liquid: samme glass over den interaktive julelandsbyen (landsby.js),
   julelys som henger ned langs kantene, julekalenderen og en knapp som
   spiller «Last Christmas» i Spotify. */
(function(){
'use strict';
const doc=document,html=doc.documentElement;
let bg=null,lights=null,raf=0;
const COLS=['#ff3b4f','#ffcc4d','#3fd68a','#5aa9ff','#ff9a3c'];

function strandSVG(h,side){
 const n=Math.max(6,Math.floor(h/58));let wire='',bulbs='';
 for(let i=0;i<=n;i++){
  const y=i*h/n,x=side?8+Math.sin(i*1.3)*5:22-Math.sin(i*1.3)*5;
  wire+=(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)+' ';
  if(i&&i<n){const c=COLS[i%COLS.length],d=(i*0.37%2.4).toFixed(2);
   bulbs+=`<g class="lj-b" style="animation-delay:-${d}s"><rect x="${(x-2.5).toFixed(1)}" y="${(y+1).toFixed(1)}" width="5" height="5" rx="1" fill="#2c3a33"/><ellipse cx="${x.toFixed(1)}" cy="${(y+11).toFixed(1)}" rx="5" ry="7.5" fill="${c}"/><ellipse cx="${(x-1.6).toFixed(1)}" cy="${(y+8.5).toFixed(1)}" rx="1.6" ry="2.6" fill="#fff" opacity=".7"/></g>`;}
 }
 return `<svg width="30" height="${h}" viewBox="0 0 30 ${h}" aria-hidden="true"><path d="${wire}" fill="none" stroke="#24302b" stroke-width="1.6"/>${bulbs}</svg>`;
}
function paintLights(){
 if(!lights)return;const h=Math.round(innerHeight*(innerWidth<=800?.62:.9));
 lights.querySelector('.lj-l').innerHTML=strandSVG(h,1);
 lights.querySelector('.lj-r').innerHTML=strandSVG(Math.round(h*.8),0);
}
function addChip(){
 const hero=doc.querySelector('#view .gl-hero');if(!hero||hero.querySelector('.lj-song'))return;
 const a=doc.createElement('a');a.className='lj-song';a.target='_blank';a.rel='noopener';
 a.href='https://open.spotify.com/search/Last%20Christmas%20Wham!';
 a.setAttribute('aria-label','Spill Last Christmas i Spotify');
 a.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg><span>Last Christmas</span>';
 hero.appendChild(a);
}
function sync(){
 const g=html.dataset.glass;
 if(g==='liquid'||g==='dypt'){
  if(!bg){bg=doc.createElement('div');bg.setAttribute('aria-hidden','true');}
  bg.className=g==='dypt'?'lq-layer dp-layer':'lq-layer';
  if(!bg.isConnected)doc.body.prepend(bg);
 }else if(bg&&bg.isConnected)bg.remove();
 if(g==='liquidjul'){
  if(!lights){lights=doc.createElement('div');lights.className='lj-lights';lights.setAttribute('aria-hidden','true');lights.innerHTML='<div class="lj-l"></div><div class="lj-r"></div>';}
  if(!lights.isConnected){doc.body.appendChild(lights);paintLights();}
  addChip();
 }else{
  if(lights&&lights.isConnected)lights.remove();
  doc.querySelectorAll('.lj-song').forEach(e=>e.remove());
 }
}
function boot(){
 sync();
 new MutationObserver(sync).observe(html,{attributes:true,attributeFilter:['data-glass']});
 const v=doc.getElementById('view');
 if(v)new MutationObserver(()=>{if(html.dataset.glass==='liquidjul'){cancelAnimationFrame(raf);raf=requestAnimationFrame(addChip);}}).observe(v,{childList:true,subtree:true});
 let t=0;addEventListener('resize',()=>{clearTimeout(t);t=setTimeout(paintLights,150);});
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
