/* Rørkassa 9.9.65 – bevegelse og flytende glass (bevegelse.css).
   1) Glasset strekker seg litt når du slipper en knapp, og lyset følger fingeren.
   2) Menylinjen på mobil krymper til en liten kapsel når du scroller ned, og vokser ut igjen.
   3) «Mer»-knappen formes om til arket den åpner, og trekker seg tilbake når arket lukkes.
   4) Skrivemodus for notater: tekstfeltet vokser ut til hele skjermen.
   Tidene og kurvene er de samme som i bevegelse.css. Redusert bevegelse: bare toning. */
(function(){
'use strict';
const doc=document,html=doc.documentElement,root=window;
const T={press:90,fast:200,base:340,slow:480};
/* 9.9.65: samme rolige kurver som bevegelse.css. Fjæra går bare så vidt forbi målet. */
const SPRING='linear(0,.044,.149,.284,.428,.565,.687,.789,.871,.933,.977,1.007,1.026,1.035,1.038,1.037,1.034,1.028,1.023,1.018,1.013,1.009,1.006,1.003,1.001,1,.999,.999,.999,.999,.999,.999,.999,.999,1,1,1)';
const E={myk:'cubic-bezier(.25,1,.5,1)',fjaer:(root.CSS&&CSS.supports&&CSS.supports('transition-timing-function','linear(0,1)'))?SPRING:'cubic-bezier(.3,1.18,.55,1)',ut:'cubic-bezier(.4,0,.8,.2)',ark:'cubic-bezier(.32,.72,0,1)'};
root.RorkassaFart={T,E};
/* Utsnitt i stedet for skalering: innholdet strekkes aldri, så teksten står stødig mens flaten vokser */
function clipFrom(src,dst,rad){
 const a=src&&src.getBoundingClientRect(),b=dst.getBoundingClientRect();
 if(!a||!a.width||!a.height||!b.width||!b.height)return null;
 const t=Math.max(0,a.top-b.top),l=Math.max(0,a.left-b.left),r=Math.max(0,b.right-a.right),bo=Math.max(0,b.bottom-a.bottom);
 return `inset(${t}px ${r}px ${bo}px ${l}px round ${rad}px)`;
}
const CLIP_SUPPORTED=!!(root.CSS&&CSS.supports&&CSS.supports('clip-path','inset(1px round 2px)'));
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile=matchMedia('(max-width: 800px)');
const fade=(el,from,to)=>el.animate([{opacity:from},{opacity:to}],{duration:150,easing:'linear',fill:'both'});

/* ---------- 1. Slipp: glasset strekker seg og fjærer tilbake ---------- */
const PRESSABLE='.btn,.chip,.src-chip,.example-chip,.mm-tile,.tabs a.nav-item,.bv-write-tools button';
/* 9.9.65: tatt bort. Strekken tvang nettleseren til å regne ut hele siden på nytt ved hvert trykk
   (offsetWidth), og det ga et lite hakk akkurat når du slapp. Fjæra i tap-down gjør jobben. */
void PRESSABLE;

/* Lyset i glasset følger fingeren */
function addLight(host){
 if(!host||host.querySelector(':scope>.bv-light'))return;
 const l=doc.createElement('i');l.className='bv-light';l.setAttribute('aria-hidden','true');host.prepend(l);
}
/* 9.9.65: lyset oppdateres høyst én gang per bilde, og bare mens fingeren er nede,
   så glasset ikke tegnes på nytt for hver eneste musebevegelse */
let lit=null,litRect=null,litX=0,litY=0,litRaf=0;
function paintLight(){litRaf=0;if(!lit||!litRect)return;lit.style.setProperty('--lx',(litX-litRect.left).toFixed(0)+'px');lit.style.setProperty('--ly',(litY-litRect.top).toFixed(0)+'px');}
function moveLight(e){
 if(!lit)return;litX=e.clientX;litY=e.clientY;
 if(!litRaf)litRaf=requestAnimationFrame(paintLight);
}
doc.addEventListener('pointermove',moveLight,{passive:true});
doc.addEventListener('pointerdown',e=>{
 const h=e.target.closest&&e.target.closest('.bv-glass');if(!h)return;
 lit=h;litRect=h.getBoundingClientRect();litX=e.clientX;litY=e.clientY;paintLight();h.classList.add('bv-lit');
},{passive:true});
const unlit=()=>{lit=null;litRect=null;doc.querySelectorAll('.bv-lit').forEach(h=>h.classList.remove('bv-lit'));};
doc.addEventListener('pointerup',unlit,{passive:true});doc.addEventListener('pointercancel',unlit,{passive:true});

/* ---------- 2. Menylinjen krymper når du scroller ned ---------- */
let bar=null,mini=false,lastY=0,ticking=false;
function activeItem(){
 if(!bar)return null;
 return bar.querySelector('a.nav-item[aria-current="page"]')||bar.querySelector('a.nav-item.is-current')||bar.querySelector('a.nav-item');
}
function measure(){
 const a=activeItem();if(!a)return false;
 bar.querySelectorAll('.bv-keep').forEach(x=>{if(x!==a)x.classList.remove('bv-keep');});if(!a.classList.contains('bv-keep'))a.classList.add('bv-keep');
 const b=bar.getBoundingClientRect(),r=a.getBoundingClientRect();
 if(!b.width||!r.width)return false;
 const pad=6;
 html.style.setProperty('--bv-t',Math.max(0,r.top-b.top-pad+4)+'px');
 html.style.setProperty('--bv-b',Math.max(0,b.bottom-r.bottom-pad+4)+'px');
 html.style.setProperty('--bv-l',Math.max(0,r.left-b.left-pad)+'px');
 html.style.setProperty('--bv-r',Math.max(0,b.right-r.right-pad)+'px');
 return true;
}
function setMini(on){
 if(on===mini)return;
 if(on&&(calm()||!mobile.matches||!html.classList.contains('mm-on')||!measure()))return;
 mini=on;html.classList.toggle('bv-mini',on);
}
function onScroll(){
 if(ticking)return;ticking=true;
 requestAnimationFrame(()=>{
  ticking=false;
  const y=root.scrollY||0,dy=y-lastY;
  if(y<80)setMini(false);
  else if(dy>8)setMini(true);
  else if(dy<-8)setMini(false);
  if(Math.abs(dy)>8||y<80)lastY=y;
 });
}
function startBar(){
 bar=doc.querySelector('.tabs');if(!bar)return;
 html.classList.add('bv-mini-ok');
 bar.classList.add('bv-glass');addLight(bar);
 /* 9.9.57: bunnmenyen krymper ikke lenger til en boble når du blar */
 addEventListener('hashchange',()=>setMini(false));
 addEventListener('resize',()=>{if(mini&&!measure())setMini(false);},{passive:true});
 mobile.addEventListener?mobile.addEventListener('change',()=>setMini(false)):mobile.addListener(()=>setMini(false));
 /* Trykk på den lille kapselen: menyen vokser ut igjen før du velger */
 bar.addEventListener('click',e=>{if(!mini)return;e.preventDefault();e.stopPropagation();setMini(false);},true);
 bar.addEventListener('focusin',()=>setMini(false));
 new MutationObserver(()=>{if(mini)measure();if(!bar.querySelector(':scope>.bv-light'))addLight(bar);}).observe(bar,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-current']});
}

/* ---------- 3. «Mer»-knappen formes om til arket ---------- */
function rectOf(el){const r=el.getBoundingClientRect();return r.width&&r.height?r:null;}
function morphFrom(src,dst){
 const a=rectOf(src),b=rectOf(dst);if(!a||!b)return null;
 return `translate(${a.left-b.left}px,${a.top-b.top}px) scale(${a.width/b.width},${a.height/b.height})`;
}
function hookSheet(sheet){
 if(sheet._bv)return;sheet._bv=true;
 const close=sheet.close.bind(sheet);
 sheet.close=function(v){
  if(!sheet.open){close(v);return;}
  if(sheet._bvClosing)return;
  if(calm()){fade(sheet,1,0).finished.then(()=>{close(v);sheet.getAnimations().forEach(a=>a.cancel());});return;}
  if(!mobile.matches){close(v);return;}
  /* 9.9.65: arket glir rett ned igjen i ett stykke – ingen skalering, ingen hjørner som tegnes om */
  sheet._bvClosing=true;
  sheet.getAnimations().forEach(x=>x.cancel());
  const a=sheet.animate([{transform:'translateY(0)'},{transform:'translateY(100%)'}],{duration:T.base-60,easing:'cubic-bezier(.4,0,.9,.6)',fill:'both'});
  try{sheet.animate([{opacity:1},{opacity:0}],{duration:T.base-60,easing:'ease',fill:'both',pseudoElement:'::backdrop'});}catch(e){}
  const end=()=>{sheet._bvClosing=false;close(v);sheet.getAnimations({subtree:true}).forEach(x=>x.cancel());};
  a.finished.then(end,end);
 };
 sheet.addEventListener('cancel',e=>{e.preventDefault();sheet.close();});
}
function openSheet(sheet){
 hookSheet(sheet);
 sheet.classList.add('bv-glass');addLight(sheet);
 if(calm()){fade(sheet,0,1);return;}
 if(!mobile.matches)return;
 /* 9.9.65: glir opp nedenfra med iOS-kurven. Bare transform, så alt går på skjermkortet. */
 sheet.animate([{transform:'translateY(100%)'},{transform:'translateY(0)'}],{duration:T.slow,easing:E.ark});
 sheet.querySelectorAll(':scope>*:not(.bv-light)').forEach((k,i)=>{if(i<6)k.animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:T.base,easing:E.myk,delay:90+i*30,fill:'backwards'});});
}
new MutationObserver(muts=>{
 for(const m of muts){
  const t=m.target;
  if(m.type==='attributes'&&t.classList&&t.classList.contains('mm-sheet')&&t.open)openSheet(t);
 }
}).observe(doc.body,{subtree:true,attributes:true,attributeFilter:['open']});
html.classList.add('bv-morph');

/* ---------- 4. Skrivemodus for notater ---------- */
const PEN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>';
const MIC='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>';
const STOP='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6.5" y="6.5" width="11" height="11" rx="2"/></svg>';
let W=null;

function addWriteButton(){
 const head=doc.querySelector('.note-text-head');
 if(!head||head.querySelector('.bv-write-btn'))return;
 const b=doc.createElement('button');b.type='button';b.className='btn sm bv-write-btn';
 b.innerHTML=PEN+' Skriv i fullskjerm';
 b.addEventListener('click',openWrite);
 const mic=head.querySelector('.note-mic-sm');head.insertBefore(b,mic||null);
}
const realText=()=>doc.getElementById('note-text');
const realMic=()=>doc.querySelector('.note-text-head [data-target="text"]');
/* Skrivemodus trenger en tett bakgrunn, også i glass-temaene der bakgrunnen er gjennomsiktig */
function solidBg(){
 for(const el of [doc.body,html]){
  const c=getComputedStyle(el).backgroundColor,m=c.match(/rgba?\(([^)]+)\)/);
  if(m){const v=m[1].split(/[ ,\/]+/).filter(Boolean);if(v.length<4||parseFloat(v[3])>=.95)return c;}
 }
 return html.dataset.theme==='dark'?'#0f1d18':'#fbf8f2';
}
function words(s){const m=s.trim().match(/\S+/g);return m?m.length:0;}

function openWrite(){
 if(W)return;
 const src=realText();if(!src)return;
 const field=src.closest('.field')||src;
 const title=(doc.getElementById('note-title')||{}).value||'Notat';
 const el=doc.createElement('div');el.className='bv-write';
 el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Skrivemodus: '+title);
 el.innerHTML=`<div class="bv-write-head"><h2></h2><span>Lagres mens du skriver</span></div>
 <textarea class="bv-write-text" id="bv-write-text" maxlength="20000" aria-label="Notater" placeholder="Mål, adresse, hva kunden ønsker, hva som må sjekkes …"></textarea>
 <div class="bv-write-tools bv-glass"><button type="button" class="bv-done">Ferdig</button><span class="bv-count" aria-live="off"></span>${realMic()?`<button type="button" class="bv-mic" aria-pressed="false" aria-label="Snakk inn">${MIC}</button>`:'<span></span>'}</div>`;
 el.querySelector('h2').textContent=title;el.style.backgroundColor=solidBg();
 const ta=el.querySelector('.bv-write-text'),tools=el.querySelector('.bv-write-tools'),count=el.querySelector('.bv-count'),mic=el.querySelector('.bv-mic'),head=el.querySelector('.bv-write-head');
 addLight(tools);
 ta.value=src.value;
 const showCount=()=>{const n=words(ta.value);count.textContent=n?n+' ord':'';};
 showCount();
 doc.body.appendChild(el);html.classList.add('bv-writing');
 W={el,ta,field,opener:doc.activeElement,sync:0};

 /* Det du skriver går rett inn i notatet, så det lagres som før */
 ta.addEventListener('input',()=>{
  const r=realText();if(r){r.value=ta.value;r.dispatchEvent(new Event('input',{bubbles:true}));}
  showCount();
 });
 tools.querySelector('.bv-done').addEventListener('click',closeWrite);
 if(mic)mic.addEventListener('click',()=>{const b=realMic();if(b)b.click();setTimeout(syncMic,60);});
 el.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();closeWrite();}});
 W.sync=setInterval(()=>{
  syncMic();
  const r=realText();
  if(r&&isListening()&&r.value!==ta.value){ta.value=r.value;ta.scrollTop=ta.scrollHeight;showCount();}
 },300);

 /* Tastaturet på iPhone: verktøylinjen ligger over det */
 const vv=root.visualViewport;
 if(vv){W.vv=()=>{const kb=Math.max(0,innerHeight-vv.height-vv.offsetTop);el.style.setProperty('--bv-kb',kb+'px');};vv.addEventListener('resize',W.vv);vv.addEventListener('scroll',W.vv);W.vv();}

 ta.focus({preventScroll:true});
 try{ta.setSelectionRange(ta.value.length,ta.value.length);}catch(e){}

 if(calm()){fade(el,0,1);return;}
 /* 9.9.65: flaten vokser ut fra tekstfeltet som et utsnitt (clip-path) – teksten strekkes ikke */
 const from=CLIP_SUPPORTED?clipFrom(field,el,14):null;
 if(from)el.animate([{clipPath:from},{clipPath:'inset(0px 0px 0px 0px round 0px)'}],{duration:T.slow,easing:E.ark});
 else el.animate([{opacity:0},{opacity:1}],{duration:T.base,easing:E.myk});
 [head,ta].forEach(k=>k.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:T.base,easing:E.myk,delay:100,fill:'backwards'}));
 tools.animate([{opacity:0,transform:'translateY(16px) scale(.96)'},{opacity:1,transform:'none'}],{duration:T.slow,easing:E.fjaer,delay:180,fill:'backwards'});
}
function isListening(){const b=realMic();return !!(b&&(b.classList.contains('on')||b.dataset.note==='dictate-stop'));}
function syncMic(){
 if(!W)return;const m=W.el.querySelector('.bv-mic');if(!m)return;
 const on=isListening();m.classList.toggle('on',on);m.setAttribute('aria-pressed',String(on));
 m.innerHTML=on?STOP:MIC;m.setAttribute('aria-label',on?'Stopp opptaket':'Snakk inn');
}
function closeWrite(){
 if(!W)return;const w=W;W=null;
 clearInterval(w.sync);
 if(w.vv&&root.visualViewport){root.visualViewport.removeEventListener('resize',w.vv);root.visualViewport.removeEventListener('scroll',w.vv);}
 if(isListening()){const b=realMic();if(b)b.click();}
 const r=realText();if(r&&r.value!==w.ta.value){r.value=w.ta.value;r.dispatchEvent(new Event('input',{bubbles:true}));}
 if(r){r.style.height='auto';r.style.height=r.scrollHeight+'px';}
 const done=()=>{w.el.remove();html.classList.remove('bv-writing');const back=doc.querySelector('.bv-write-btn')||w.opener;if(back&&back.focus)back.focus({preventScroll:true});};
 w.ta.blur();
 if(calm()){fade(w.el,1,0).finished.then(done);return;}
 const field=r&&(r.closest('.field')||r);
 const to=CLIP_SUPPORTED&&field&&field.isConnected?clipFrom(field,w.el,14):null;
 if(!to){w.el.animate([{opacity:1},{opacity:0}],{duration:T.fast,easing:E.ut,fill:'both'}).finished.then(done);return;}
 w.el.querySelectorAll('.bv-write-tools,.bv-write-head').forEach(k=>k.animate([{opacity:1},{opacity:0}],{duration:T.fast-60,easing:E.ut,fill:'both'}));
 w.el.animate([{clipPath:'inset(0px 0px 0px 0px round 0px)',opacity:1},{clipPath:to,opacity:.85}],{duration:T.base,easing:E.myk,fill:'both'}).finished.then(done);
}
addEventListener('hashchange',()=>{if(W){const w=W;W=null;clearInterval(w.sync);w.el.remove();html.classList.remove('bv-writing');}});

/* ---------- 5. Sjekklisten: sveip, hake som spretter og feiring ---------- */
let sw=null;
doc.addEventListener('pointerdown',e=>{
 const li=e.target.closest&&e.target.closest('.note-items .note-item');
 if(!li||e.target.closest('button')||e.pointerType==='mouse'&&e.button!==0)return;
 sw={li,x:e.clientX,y:e.clientY,dx:0,on:false,id:e.pointerId,kids:[...li.children].filter(k=>!k.classList.contains('bv-light'))};
},true);
doc.addEventListener('pointermove',e=>{
 if(!sw||e.pointerId!==sw.id)return;
 const dx=e.clientX-sw.x,dy=e.clientY-sw.y;
 if(!sw.on){if(Math.abs(dy)>10){sw=null;return;}if(Math.abs(dx)<12)return;sw.on=true;sw.li.classList.add('bv-swiping');const a=doc.activeElement;if(a&&sw.li.contains(a))a.blur();}
 sw.dx=Math.max(-160,Math.min(160,dx));
 sw.kids.forEach(k=>k.style.transform=`translateX(${sw.dx}px)`);
 const dir=sw.dx>0?'right':'left';
 if(sw.li.dataset.swipe!==dir)sw.li.dataset.swipe=dir;
 sw.li.classList.toggle('bv-arm',Math.abs(sw.dx)>96);
},{passive:true});
function endSwipe(e){
 if(!sw||e.pointerId!==sw.id)return;const s=sw;sw=null;
 if(!s.on)return;
 const arm=Math.abs(s.dx)>96,right=s.dx>0;
 const reset=()=>{s.kids.forEach(k=>{const f=k.style.transform;k.style.transform='';if(!calm()&&f)k.animate([{transform:f},{transform:'none'}],{duration:T.base,easing:E.fjaer});});s.li.classList.remove('bv-swiping','bv-arm');delete s.li.dataset.swipe;};
 if(!arm){reset();return;}
 if(right){reset();const b=s.li.querySelector('[data-note="toggle"]');if(b)b.click();return;}
 const del=s.li.querySelector('[data-note="del-item"]');
 if(calm()||!del){reset();if(del)del.click();return;}
 s.kids.forEach(k=>k.animate([{transform:k.style.transform},{transform:'translateX(-110%)'}],{duration:T.fast,easing:E.ut,fill:'forwards'}));
 s.li.animate([{opacity:1},{opacity:0}],{duration:T.fast,easing:E.ut,delay:60,fill:'forwards'}).finished.then(()=>del.click());
}
doc.addEventListener('pointerup',endSwipe,true);doc.addEventListener('pointercancel',endSwipe,true);
/* Et sveip skal ikke også bli et trykk */
doc.addEventListener('click',e=>{const li=e.target.closest&&e.target.closest('.note-item.bv-swiping');if(li){e.preventDefault();e.stopPropagation();}},true);

doc.addEventListener('click',e=>{
 const b=e.target.closest&&e.target.closest('.note-items [data-note="toggle"]');if(!b)return;
 const id=b.dataset.id,was=b.getAttribute('aria-checked')==='true';
 setTimeout(()=>{
  const li=doc.querySelector(`.note-item[data-item="${CSS.escape(id)}"]`);if(!li)return;
  const now=li.classList.contains('is-done');if(now===was||calm())return;
  const box=li.querySelector('.note-check');
  if(now){
   if(box)box.animate([{transform:'scale(.7)'},{transform:'scale(1)'}],{duration:T.base,easing:E.fjaer});
   li.animate([{transform:'translateX(6px)'},{transform:'none'}],{duration:T.base,easing:E.fjaer});
   const all=doc.querySelectorAll('.note-items .note-item'),done=doc.querySelectorAll('.note-items .note-item.is-done');
   if(all.length>=2&&all.length===done.length)celebrate(box||li);
  }else if(box)box.animate([{transform:'scale(1.15)'},{transform:'scale(1)'}],{duration:T.base,easing:E.fjaer});
 },0);
},true);
function celebrate(from){
 const r=from.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
 const layer=doc.createElement('div');layer.className='bv-burst';layer.setAttribute('aria-hidden','true');doc.body.appendChild(layer);
 const cols=['var(--accent)','var(--good,#2d6a4f)','#f2a365','#ffd166'];
 for(let i=0;i<16;i++){
  const p=doc.createElement('i');p.style.left=cx+'px';p.style.top=cy+'px';p.style.background=cols[i%cols.length];layer.appendChild(p);
  const a=i/16*Math.PI*2+Math.random()*.3,d=60+Math.random()*70;
  p.animate([{transform:'translate(-50%,-50%) scale(1)',opacity:1},{transform:`translate(calc(-50% + ${Math.cos(a)*d}px),calc(-50% + ${Math.sin(a)*d-30}px)) scale(.4) rotate(${(Math.random()*240)|0}deg)`,opacity:0}],{duration:700+Math.random()*250,easing:E.myk,fill:'forwards'});
 }
 setTimeout(()=>layer.remove(),1100);
 const prog=doc.querySelector('.note-progress');if(prog)prog.animate([{transform:'scaleY(1)'},{transform:'scaleY(1.8)'},{transform:'scaleY(1)'}],{duration:T.slow,easing:E.fjaer});
 try{if(root.RorkassaOrder)root.RorkassaOrder.toast('Alt er krysset av');}catch(e){}
}

/* ---------- 6. Lys der fingeren treffer kort og fliser ---------- */
const CARDS='.card,.jobcard,.idag-main,.supplier-tile,.merke-tile,.brand-logo-tile,.fag-btn,.fag-cat,.mm-tile,.note-item,.metric,.tool-link,.bv-ol-in';
doc.addEventListener('pointerdown',e=>{
 if(calm())return;
 const c=e.target.closest&&e.target.closest(CARDS);if(!c||c.closest('.bv-glass:not(.bv-card)'))return;
 if(!c.classList.contains('bv-glass')){
  if(getComputedStyle(c).position==='static')c.style.position='relative';
  c.classList.add('bv-glass','bv-card');addLight(c);
 }else if(!c.querySelector(':scope>.bv-light'))addLight(c);
 moveLight(e);c.classList.add('bv-lit');
},{passive:true,capture:true});

/* ---------- Tett bakgrunn for ting som ligger fast øverst (glass-temaene er gjennomsiktige) ---------- */
function setSolid(){
 let c=html.dataset.theme==='dark'?'#0f1d18':'#fbf8f2';
 for(const el of [doc.body,html]){
  const v=getComputedStyle(el).backgroundColor,m=v.match(/rgba?\(([^)]+)\)/);
  if(m){const p=m[1].split(/[ ,\/]+/).filter(Boolean);if(p.length<4||parseFloat(p[3])>=.95){c=v;break;}}
 }
 html.style.setProperty('--bv-solid',c);
}
new MutationObserver(()=>requestAnimationFrame(setSolid)).observe(html,{attributes:true,attributeFilter:['data-theme','data-tema','data-glass']});

/* Behovssøk: skrivefeltet vokser med teksten */
function growQ(t){if(!t||t.tagName!=='TEXTAREA'||t.id!=='q')return;t.style.height='auto';t.style.setProperty('height',Math.max(132,Math.min(t.scrollHeight+2,innerHeight*.45))+'px','important');}
doc.addEventListener('input',e=>growQ(e.target));
doc.addEventListener('focusin',e=>growQ(e.target));

/* ---------- Start ---------- */
function start(){
 setSolid();
 startBar();
 addWriteButton();
 const view=doc.getElementById('view')||doc.body;
 new MutationObserver(addWriteButton).observe(view,{childList:true,subtree:true});
 const t=doc.getElementById('toast');if(t)t.classList.add('bv-glass');
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',start,{once:true});else start();
root.RorkassaBevegelse={openWrite,closeWrite};
})();
