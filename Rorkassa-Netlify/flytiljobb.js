/* Rørkassa 9.9.25 – «Fly til jobben».
   Bygget om fra CodeXR «Fly To Cart» (React + framer-motion) til vanlig JavaScript.
   Når en del legges i en jobb, flyr bildet av delen i en bue opp og ned til
   «Jobber» i menyen. Ikonet vrikker seg, og et merke teller nye deler til du
   åpner Jobber. Fire utseender kan velges under Innstillinger.
     original – som i CodeXR: bildet løftes 80 px, krymper til 30 px, ikonet vrikker
     boble     – delen i en glassboble med dråper etter seg og en ring når den lander
     lys       – en lysende komet med hale, ikonet blinker
     enkel     – liten og rask, rett inn
   glass.js kaller RorkassaFly.run() når Rørkassa sier «Lagt i …». */
(function(){
'use strict';
const doc=document,html=doc.documentElement;
const KEY='rorkassa.fly.v1',CNT='rorkassa.flycount.v1';
const VARIANTS=[
 ['original','Original','Bildet løftes og flyr i bue til Jobber, som i CodeXR.'],
 ['boble','Glassboble','Delen i en glassboble med dråper etter seg.'],
 ['lys','Lysspor','En lysende komet med hale.'],
 ['enkel','Enkel','Liten og rask. Rett inn, uten bue.']
];
const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const get=()=>{try{const v=localStorage.getItem(KEY);return VARIANTS.some(x=>x[0]===v)?v:'original';}catch(e){return 'original';}};
const set=v=>{try{localStorage.setItem(KEY,v);}catch(e){}};
const BOX='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3"/><path d="M3 12h18"/></svg>';

/* ---------- Målet: «Jobber» i menyen ---------- */
function target(){
 for(const a of doc.querySelectorAll('.tabs a.nav-item[data-v="jobber"],.tabs a.nav-item[href="#jobber"]')){
  const r=a.getBoundingClientRect();if(r.width&&r.height)return a;
 }
 return null;
}
function iconOf(a){return a.querySelector('svg')||a;}
function center(el){const r=el.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height};}

/* ---------- Merket med antall nye deler ---------- */
function count(){try{return +sessionStorage.getItem(CNT)||0;}catch(e){return 0;}}
function setCount(n){try{sessionStorage.setItem(CNT,String(n));}catch(e){}paintBadge();}
function paintBadge(){
 const n=count();
 for(const a of doc.querySelectorAll('.tabs a.nav-item[data-v="jobber"],.tabs a.nav-item[href="#jobber"]')){
  let b=a.querySelector('.fj-badge');
  if(!n){if(b)b.remove();continue;}
  if(!b){b=doc.createElement('span');b.className='fj-badge';b.setAttribute('aria-hidden','true');a.appendChild(b);}
  b.textContent=n>99?'99+':String(n);
  a.setAttribute('aria-label','Jobber, '+n+' nye deler');
 }
}
function bump(a){
 setCount(count()+1);
 const b=a.querySelector('.fj-badge');
 if(b&&!reduce())b.animate([{transform:'scale(.2)'},{transform:'scale(1.35)',offset:.55},{transform:'scale(.92)',offset:.8},{transform:'scale(1)'}],{duration:420,easing:'ease-out'});
}
addEventListener('hashchange',()=>{if(location.hash==='#jobber')setCount(0);});

/* ---------- Landing ---------- */
function wiggle(a,strong){
 if(reduce())return;
 const i=iconOf(a);
 // Fjær: stiffness 400 / damping 10 som i originalen ≈ kraftig overskyting
 i.animate([
  {transform:'scale(1) rotate(0)'},
  {transform:`scale(${strong?1.22:1.15}) rotate(-15deg)`,offset:.3},
  {transform:'scale(.95) rotate(7deg)',offset:.55},
  {transform:'scale(1.04) rotate(-3deg)',offset:.75},
  {transform:'scale(1) rotate(0)'}
 ],{duration:520,easing:'ease-out'});
 a.classList.add('fj-hit');setTimeout(()=>a.classList.remove('fj-hit'),900);
}
function ripple(a){
 const c=center(iconOf(a)),r=doc.createElement('i');
 r.className='fj-ring';r.style.left=c.x+'px';r.style.top=c.y+'px';doc.body.appendChild(r);
 r.animate([{transform:'translate(-50%,-50%) scale(.3)',opacity:.9},{transform:'translate(-50%,-50%) scale(2.6)',opacity:0}],{duration:620,easing:'cubic-bezier(.2,.8,.2,1)'}).onfinish=()=>r.remove();
}

/* Bue: ytre element går vannrett (lineært), indre loddrett (opp, så ned) – som x/y i framer-motion */
function arc(el,from,to,{dur=700,lift=80,endScale=.3,endOpacity=.8,spin=0,delay=0,easeX='linear'}={}){
 const outer=doc.createElement('div');outer.className='fj-x';
 const inner=doc.createElement('div');inner.className='fj-y';
 outer.style.left=from.x+'px';outer.style.top=from.y+'px';
 inner.appendChild(el);outer.appendChild(inner);doc.body.appendChild(outer);
 const dx=to.x-from.x,dy=to.y-from.y,up=Math.min(0,dy)*0+(-lift);
 const o={duration:dur,delay,fill:'both'};
 outer.animate([{transform:'translateX(0)'},{transform:`translateX(${dx}px)`}],{...o,easing:easeX});
 inner.animate([{transform:'translateY(0)'},{transform:`translateY(${up}px)`,offset:.4},{transform:`translateY(${dy}px)`}],{...o,easing:'ease-in-out'});
 const a=el.animate([{transform:'translate(-50%,-50%) scale(1) rotate(0)',opacity:1},{transform:`translate(-50%,-50%) scale(${endScale}) rotate(${spin}deg)`,opacity:endOpacity}],{...o,easing:'ease-in-out'});
 return new Promise(res=>{a.onfinish=()=>{outer.remove();res();};setTimeout(()=>{if(outer.isConnected)outer.remove();res();},dur+delay+600);});
}

/* ---------- De fire utseendene ---------- */
const RUN={
 async original(f,a){
  const t=center(iconOf(a));
  const el=doc.createElement('div');el.className='fj-item fj-original';
  const w=f.w||52,h=f.h||52;el.style.width=w+'px';el.style.height=h+'px';
  el.innerHTML=f.img?`<img src="${f.img}" alt="" referrerpolicy="no-referrer">`:BOX;
  if(f.imgEl){f.imgEl.classList.add('fj-dim');}
  await arc(el,f,t,{dur:700,lift:80,endScale:30/Math.max(w,h),endOpacity:.8});
  if(f.imgEl)f.imgEl.classList.remove('fj-dim');
  wiggle(a);bump(a);
 },
 async boble(f,a){
  const t=center(iconOf(a));
  const el=doc.createElement('div');el.className='fj-item fj-bubble';
  el.innerHTML=f.img?`<img src="${f.img}" alt="" referrerpolicy="no-referrer">`:BOX;
  const drops=[1,2,3].map(i=>{const d=doc.createElement('div');d.className='fj-item fj-drop';d.style.setProperty('--s',(14-i*3)+'px');return arc(d,f,t,{dur:760,lift:110,endScale:.5,endOpacity:0,delay:i*55});});
  el.animate([{borderRadius:'50%'},{borderRadius:'46% 54% 52% 48% / 55% 45% 55% 45%',offset:.35},{borderRadius:'54% 46% 45% 55% / 45% 55% 48% 52%',offset:.7},{borderRadius:'50%'}],{duration:760});
  await arc(el,f,t,{dur:760,lift:110,endScale:.32,endOpacity:.9});
  ripple(a);wiggle(a);bump(a);await Promise.all(drops);
 },
 async lys(f,a){
  const t=center(iconOf(a));
  const tail=[];
  for(let i=7;i>=1;i--){const d=doc.createElement('div');d.className='fj-item fj-spark';d.style.setProperty('--s',Math.max(3,12-i*1.2)+'px');d.style.opacity=String(1-i*.11);tail.push(arc(d,f,t,{dur:640,lift:140,endScale:.6,endOpacity:0,delay:i*22,easeX:'ease-in'}));}
  const el=doc.createElement('div');el.className='fj-item fj-comet';
  await arc(el,f,t,{dur:640,lift:140,endScale:.7,endOpacity:1,easeX:'ease-in'});
  a.classList.add('fj-flash');setTimeout(()=>a.classList.remove('fj-flash'),650);
  ripple(a);wiggle(a,true);bump(a);await Promise.all(tail);
 },
 async enkel(f,a){
  const t=center(iconOf(a));
  const el=doc.createElement('div');el.className='fj-item fj-simple';
  el.innerHTML=f.img?`<img src="${f.img}" alt="" referrerpolicy="no-referrer">`:BOX;
  await arc(el,f,t,{dur:420,lift:0,endScale:.45,endOpacity:.7,easeX:'cubic-bezier(.5,0,.75,0)'});
  wiggle(a);bump(a);
 }
};

let busy=false;
async function run(from,variant){
 const a=target();if(!a||!from)return;
 if(reduce()){bump(a);return;}
 if(busy){bump(a);return;}   // som originalen: ingen ny flyvning mens én er i lufta
 busy=true;
 try{await RUN[variant||get()](from,a);}catch(e){bump(a);}
 busy=false;
}

/* Fra et element på siden (knapp eller bilde) */
function fromEl(btn){
 const row=btn.closest('li,.product-row,.result,.card,.fj-demo');
 let imgEl=null;if(row){const im=row.querySelector('img');if(im&&im.complete&&im.naturalWidth>0)imgEl=im;}
 const src=(imgEl||btn).getBoundingClientRect();
 return {x:src.left+src.width/2,y:src.top+src.height/2,w:imgEl?Math.min(src.width,140):52,h:imgEl?Math.min(src.height,140):52,img:imgEl?(imgEl.currentSrc||imgEl.src):null,imgEl};
}

/* ---------- Valget i Innstillinger ---------- */
function pickHTML(){
 const v=get();
 return `<div class="field fj-field"><span class="lbl" id="fj-lbl">Når en del legges i jobben</span>
 <div class="fj-grid" role="radiogroup" aria-labelledby="fj-lbl">${VARIANTS.map(([k,n,d])=>`<button type="button" class="fj-opt" role="radio" data-fj-opt="${k}" aria-checked="${v===k}"><span class="fj-sw fj-sw-${k}" aria-hidden="true"><i></i></span><b>${n}</b><small>${d}</small></button>`).join('')}</div>
 <p class="hint">Trykk på et valg for å se det. Delen flyr til «Jobber» i menyen.</p></div>`;
}
function mountPick(){
 const tf=doc.querySelector('#view .tema-field');
 if(!tf||doc.querySelector('#view .fj-field'))return;
 tf.insertAdjacentHTML('afterend',pickHTML());
}
doc.addEventListener('click',e=>{
 const b=e.target.closest&&e.target.closest('[data-fj-opt]');if(!b)return;
 const v=b.dataset.fjOpt;set(v);
 for(const o of doc.querySelectorAll('[data-fj-opt]'))o.setAttribute('aria-checked',String(o===b));
 const sw=b.querySelector('.fj-sw')||b;const r=sw.getBoundingClientRect();
 busy=false;run({x:r.left+r.width/2,y:r.top+r.height/2,w:52,h:52,img:null},v).then(()=>setCount(Math.max(0,count()-1)));
});
function boot(){
 paintBadge();mountPick();
 const v=doc.getElementById('view');
 if(v)new MutationObserver(()=>{mountPick();}).observe(v,{childList:true,subtree:true});
 const tabs=doc.querySelector('.tabs');
 if(tabs)new MutationObserver(m=>{if(m.some(x=>[...x.addedNodes].some(n=>n.nodeType===1&&!n.classList.contains('fj-badge'))))paintBadge();}).observe(tabs,{childList:true,subtree:true});
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',boot,{once:true});else boot();

window.RorkassaFly={run,fromEl,get,set,variants:VARIANTS.map(v=>v[0])};
})();
