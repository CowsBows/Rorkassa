/* Rørkassa 10.0 – bevegelse og flytende glass (bevegelse.css).
   1) Glasset strekker seg litt når du slipper en knapp, og lyset følger fingeren.
   2) Menylinjen på mobil krymper til en liten kapsel når du scroller ned, og vokser ut igjen.
   3) «Mer»-knappen formes om til arket den åpner, og trekker seg tilbake når arket lukkes.
   4) Skrivemodus for notater: tekstfeltet vokser ut til hele skjermen.
   Tidene og kurvene er de samme som i bevegelse.css. Redusert bevegelse: bare toning. */
(function(){
'use strict';
const doc=document,html=doc.documentElement,root=window;
const T={press:90,fast:180,base:320,slow:450};
const E={myk:'cubic-bezier(.22,1,.36,1)',fjaer:'cubic-bezier(.34,1.56,.64,1)',ut:'cubic-bezier(.5,0,.75,0)'};
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile=matchMedia('(max-width: 800px)');
const fade=(el,from,to)=>el.animate([{opacity:from},{opacity:to}],{duration:150,easing:'linear',fill:'both'});

/* ---------- 1. Slipp: glasset strekker seg og fjærer tilbake ---------- */
const PRESSABLE='.btn,.chip,.src-chip,.example-chip,.mm-tile,.tabs a.nav-item,.bv-write-tools button';
doc.addEventListener('pointerup',e=>{
 if(calm())return;
 const el=e.target.closest&&e.target.closest(PRESSABLE);if(!el||el.disabled)return;
 el.classList.remove('bv-release');void el.offsetWidth;el.classList.add('bv-release');
 setTimeout(()=>el.classList.remove('bv-release'),T.base+40);
},true);

/* Lyset i glasset følger fingeren */
function addLight(host){
 if(!host||host.querySelector(':scope>.bv-light'))return;
 const l=doc.createElement('i');l.className='bv-light';l.setAttribute('aria-hidden','true');host.prepend(l);
}
function moveLight(e){
 const host=e.target.closest&&e.target.closest('.bv-glass');if(!host)return;
 const r=host.getBoundingClientRect();
 host.style.setProperty('--lx',(e.clientX-r.left)+'px');host.style.setProperty('--ly',(e.clientY-r.top)+'px');
}
doc.addEventListener('pointermove',moveLight,{passive:true});
doc.addEventListener('pointerdown',e=>{moveLight(e);const h=e.target.closest&&e.target.closest('.bv-glass');if(h)h.classList.add('bv-lit');},{passive:true});
const unlit=()=>doc.querySelectorAll('.bv-lit').forEach(h=>h.classList.remove('bv-lit'));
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
 addEventListener('scroll',onScroll,{passive:true});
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
  const more=doc.querySelector('.tabs .nav-more');
  const from=more&&!calm()&&mobile.matches&&sheet.open?morphFrom(more,sheet):null;
  if(!sheet.open){close(v);return;}
  if(calm()){fade(sheet,1,0).finished.then(()=>{close(v);sheet.getAnimations().forEach(a=>a.cancel());});return;}
  if(!from){close(v);return;}
  sheet.querySelectorAll(':scope>*:not(.bv-light)').forEach(k=>k.animate([{opacity:1},{opacity:0}],{duration:T.fast,easing:E.ut,fill:'both'}));
  const a=sheet.animate([{transform:'none',borderRadius:'32px 32px 0 0',opacity:1},{transform:from,borderRadius:'999px',opacity:.4}],{duration:T.base,easing:E.myk,fill:'both'});
  a.finished.then(()=>{close(v);sheet.getAnimations({subtree:true}).forEach(x=>x.cancel());});
 };
 sheet.addEventListener('cancel',e=>{e.preventDefault();sheet.close();});
}
function openSheet(sheet){
 hookSheet(sheet);
 sheet.classList.add('bv-glass');addLight(sheet);
 if(calm()){fade(sheet,0,1);return;}
 const more=doc.querySelector('.tabs .nav-more');
 const from=more&&mobile.matches?morphFrom(more,sheet):null;
 if(!from)return;
 sheet.animate([{transform:from,borderRadius:'999px',opacity:.4},{transform:'none',borderRadius:'32px 32px 0 0',opacity:1}],{duration:T.slow,easing:E.fjaer});
 sheet.querySelectorAll(':scope>*:not(.bv-light)').forEach(k=>k.animate([{opacity:0},{opacity:1}],{duration:T.fast,easing:E.myk,delay:150,fill:'backwards'}));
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
 const from=morphFrom(field,el);
 if(from)el.animate([{transform:from,borderRadius:'14px'},{transform:'none',borderRadius:'0px'}],{duration:T.slow,easing:E.fjaer});
 [head,ta].forEach(k=>k.animate([{opacity:0},{opacity:1}],{duration:T.fast,easing:E.myk,delay:120,fill:'backwards'}));
 tools.animate([{opacity:0,transform:'translateY(20px) scale(.8)'},{opacity:1,transform:'none'}],{duration:T.base,easing:E.fjaer,delay:220,fill:'backwards'});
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
 const to=field&&field.isConnected?morphFrom(field,w.el):null;
 if(!to){w.el.animate([{opacity:1},{opacity:0}],{duration:T.fast,easing:E.ut,fill:'both'}).finished.then(done);return;}
 w.el.querySelectorAll('.bv-write-tools,.bv-write-head').forEach(k=>k.animate([{opacity:1},{opacity:0}],{duration:T.fast,easing:E.ut,fill:'both'}));
 w.el.animate([{transform:'none',borderRadius:'0px',opacity:1},{transform:to,borderRadius:'14px',opacity:.6}],{duration:T.base,easing:E.myk,fill:'both'}).finished.then(done);
}
addEventListener('hashchange',()=>{if(W){const w=W;W=null;clearInterval(w.sync);w.el.remove();html.classList.remove('bv-writing');}});

/* ---------- Start ---------- */
function start(){
 startBar();
 addWriteButton();
 const view=doc.getElementById('view')||doc.body;
 new MutationObserver(addWriteButton).observe(view,{childList:true,subtree:true});
 const t=doc.getElementById('toast');if(t)t.classList.add('bv-glass');
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',start,{once:true});else start();
root.RorkassaBevegelse={openWrite,closeWrite};
})();
