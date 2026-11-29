/* Rørkassa 9.9.36 – egen knapp for bestillingslisten (bevegelse.css).
   En flytende glassknapp «Bestilling» med antall varer ligger nederst til høyre.
   Trykk, så strekker den seg ut til en egen side med bestillingslisten for den aktive
   jobben: endre antall med + og −, sveip en vare mot venstre for å fjerne den,
   kopier listen til grossisten eller åpne hele jobben.
   Bruker appens egne data og lagring gjennom window.RorkassaOrder (app.js). */
(function(){
'use strict';
const doc=document,html=doc.documentElement,root=window;
const T={press:90,fast:180,base:320,slow:450};
const E={myk:'cubic-bezier(.22,1,.36,1)',fjaer:'cubic-bezier(.34,1.56,.64,1)',ut:'cubic-bezier(.5,0,.75,0)'};
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const A=()=>root.RorkassaOrder||null;
const st=()=>{const a=A();return a?a.state():null;};
const ok=()=>{const s=st();return !!(s&&s.jobs);};
const ICON={
 list:'<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2"/>',
 copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
 open:'<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
 trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'
};
const ic=n=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

function job(){
 if(!ok())return null;const S=st();
 if(S.activeJob&&S.jobs[S.activeJob])return S.jobs[S.activeJob];
 return A().jobs()[0]||null;
}
const lineCount=j=>j?j.lines.filter(l=>l.navn||l.nrf||l.artnr).length:0;
const n2=v=>{const x=A().num(v);return x==null||!isFinite(x)?0:x;};
const field=n=>A().field(n);
function persist(j){try{A().touch(j);A().save(j.id);}catch(e){}}

/* ---------- Knappen ---------- */
let fab=null,badge=null,P=null,lastN=-1;
function makeFab(){
 fab=doc.createElement('button');fab.type='button';fab.className='bv-order-fab bv-glass';
 fab.innerHTML=`<i class="bv-light" aria-hidden="true"></i>${ic('list')}<span class="bv-order-label">Bestilling</span><b class="bv-order-badge">0</b>`;
 badge=fab.querySelector('.bv-order-badge');
 fab.addEventListener('click',openPage);
 doc.body.appendChild(fab);
 refresh();
}
function refresh(){
 if(!fab)return;
 const j=job(),n=lineCount(j);
 const S=st();
 const ae=doc.activeElement,typing=!!(ae&&ae.matches&&ae.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]),textarea,select,[contenteditable="true"]')&&!(P&&P.el.contains(ae)));
 const hide=typing||!ok()||html.classList.contains('rk-locked')||html.classList.contains('bv-writing')||!!P||(S.view==='jobber'&&S.editId);
 fab.hidden=!!hide;
 html.classList.toggle('bv-has-fab',!hide);
 if(n!==lastN){
  badge.textContent=String(n);badge.hidden=n===0;
  fab.setAttribute('aria-label',`Bestilling: ${n} ${n===1?'vare':'varer'}${j?' i '+(j.title||'jobben'):''}`);
  if(lastN>=0&&n>lastN&&!calm()){
   badge.animate([{transform:'scale(1)'},{transform:'scale(1.45)'},{transform:'scale(1)'}],{duration:T.slow,easing:E.fjaer});
   fab.animate([{transform:'none'},{transform:'translateY(-6px) scale(1.06,.96)'},{transform:'none'}],{duration:T.slow,easing:E.fjaer});
  }
  lastN=n;
 }
}

/* ---------- Siden ---------- */
function rowHTML(l){
 const name=l.navn||'Uten beskrivelse',meta=[l.nrf?'NRF '+l.nrf:'',l.artnr?'Art. '+l.artnr:''].filter(Boolean).join(' · ');
 return `<li class="bv-ol-row" data-line="${esc(l.id)}">
  <div class="bv-ol-del" aria-hidden="true">${ic('trash')} Fjern</div>
  <div class="bv-ol-in">
   <div class="bv-ol-text"><b>${esc(name)}</b>${meta?`<span>${esc(meta)}</span>`:''}</div>
   <div class="bv-ol-step" role="group" aria-label="Antall ${esc(name)}">
    <button type="button" data-ol="dec" aria-label="Færre">−</button>
    <output aria-live="polite">${esc(l.ant||'0')}</output><small>${esc(l.enhet||'stk')}</small>
    <button type="button" data-ol="inc" aria-label="Flere">+</button>
   </div>
  </div>
 </li>`;
}
function pageHTML(){
 const j=job(),jobs=ok()?A().jobs():[];
 const lines=j?j.lines.filter(l=>l.navn||l.nrf||l.artnr):[];
 const pick=jobs.length>1?`<label class="bv-ol-pick"><span class="sr-only">Velg jobb</span><select id="bv-ol-job">${jobs.map(x=>`<option value="${esc(x.id)}"${j&&x.id===j.id?' selected':''}>${esc(x.title||'Jobb uten navn')}</option>`).join('')}</select></label>`:`<p class="bv-ol-sub">${esc(j?(j.title||'Jobb uten navn'):'Ingen jobb ennå')}</p>`;
 const body=lines.length?`<ul class="bv-ol-list">${lines.map(rowHTML).join('')}</ul><p class="bv-ol-hint">Sveip en vare mot venstre for å fjerne den.</p>`
  :`<div class="bv-ol-empty"><b>Ingen varer i bestillingen ennå</b><p>Søk opp en del og trykk «+ Jobb», så havner den her.</p><button type="button" class="btn primary" data-ol="search">${ic('search')} Gå til Varesøk</button></div>`;
 return `<header class="bv-ol-head"><div><h2 id="bv-ol-title">Bestilling</h2>${pick}</div><span class="bv-ol-count">${lines.length} ${lines.length===1?'vare':'varer'}</span></header>
 <div class="bv-ol-body">${body}</div>
 <div class="bv-ol-tools bv-glass"><i class="bv-light" aria-hidden="true"></i>
  <button type="button" class="bv-ol-done" data-ol="close">Ferdig</button>
  ${j?`<button type="button" class="bv-ol-btn" data-ol="open">${ic('open')} Jobben</button>`:''}
  ${lines.length?`<button type="button" class="bv-ol-copy" data-ol="copy">${ic('copy')} Kopier</button>`:''}
 </div>`;
}
function solidBg(){
 for(const el of [doc.body,html]){
  const c=getComputedStyle(el).backgroundColor,m=c.match(/rgba?\(([^)]+)\)/);
  if(m){const v=m[1].split(/[ ,/]+/).filter(Boolean);if(v.length<4||parseFloat(v[3])>=.95)return c;}
 }
 return html.dataset.theme==='dark'?'#0f1d18':'#fbf8f2';
}
function morph(a,b){
 const r1=a.getBoundingClientRect(),r2=b.getBoundingClientRect();if(!r1.width||!r2.width)return null;
 return `translate(${r1.left-r2.left}px,${r1.top-r2.top}px) scale(${r1.width/r2.width},${r1.height/r2.height})`;
}
function paint(animateRows){
 if(!P)return;
 P.el.innerHTML=pageHTML();
 if(animateRows&&!calm())P.el.querySelectorAll('.bv-ol-row').forEach((r,i)=>{if(i<8)r.animate([{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'none'}],{duration:T.base,easing:E.fjaer,delay:120+i*40,fill:'backwards'});});
}
function openPage(){
 if(P||!ok())return;
 const el=doc.createElement('div');el.className='bv-order';
 el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-labelledby','bv-ol-title');
 const bg=solidBg();el.style.backgroundColor=bg;el.style.setProperty('--bv-solid',bg);
 doc.body.appendChild(el);html.classList.add('bv-writing');
 P={el,opener:fab};
 paint(true);refresh();
 el.addEventListener('click',onClick);el.addEventListener('change',onChange);
 el.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();closePage();}});
 bindSwipe(el);
 const first=el.querySelector('.bv-ol-done');if(first)first.focus({preventScroll:true});
 if(calm()){el.animate([{opacity:0},{opacity:1}],{duration:150,easing:'linear'});return;}
 const from=morph(fab,el);
 if(from)el.animate([{transform:from,borderRadius:'28px'},{transform:'none',borderRadius:'0px'}],{duration:T.slow,easing:E.fjaer});
 el.querySelectorAll('.bv-ol-head,.bv-ol-empty').forEach(k=>k.animate([{opacity:0},{opacity:1}],{duration:T.fast,easing:E.myk,delay:120,fill:'backwards'}));
 const tools=el.querySelector('.bv-ol-tools');
 if(tools)tools.animate([{opacity:0,transform:'translateY(20px) scale(.8)'},{opacity:1,transform:'none'}],{duration:T.base,easing:E.fjaer,delay:220,fill:'backwards'});
}
function closePage(after){
 if(!P)return;const p=P;P=null;
 const done=()=>{p.el.remove();html.classList.remove('bv-writing');refresh();if(fab&&!fab.hidden)fab.focus({preventScroll:true});
  if(ok()&&st().view==='jobber')try{A().render();}catch(e){}
  if(after)after();};
 if(calm()){p.el.animate([{opacity:1},{opacity:0}],{duration:150,easing:'linear',fill:'both'}).finished.then(done);return;}
 fab.hidden=false;const to=morph(fab,p.el);fab.hidden=true;
 if(!to||after){p.el.animate([{opacity:1},{opacity:0}],{duration:T.fast,easing:E.ut,fill:'both'}).finished.then(done);return;}
 p.el.querySelectorAll('.bv-ol-head,.bv-ol-body,.bv-ol-tools').forEach(k=>k.animate([{opacity:1},{opacity:0}],{duration:T.fast,easing:E.ut,fill:'both'}));
 p.el.animate([{transform:'none',borderRadius:'0px'},{transform:to,borderRadius:'28px'}],{duration:T.base,easing:E.myk,fill:'both'}).finished.then(done);
}
function bump(out){if(!calm())out.animate([{transform:'scale(1)'},{transform:'scale(1.35)'},{transform:'scale(1)'}],{duration:T.base,easing:E.fjaer});}
function onClick(e){
 const b=e.target.closest('[data-ol]');if(!b)return;
 const j=job(),act=b.dataset.ol;
 if(act==='close'){closePage();return;}
 if(act==='search'){closePage(()=>{location.hash='#sok';});return;}
 if(act==='open'&&j){closePage(()=>{const S=st();S.editId=j.id;S.picker=false;if(location.hash!=='#jobber')location.hash='#jobber';else A().go('jobber');});return;}
 if(act==='copy'&&j){A().copy(A().orderText(j),'Bestillingslisten er kopiert');return;}
 if((act==='inc'||act==='dec')&&j){
  const row=b.closest('[data-line]'),l=row&&j.lines.find(x=>x.id===row.dataset.line);if(!l)return;
  const v=Math.max(0,n2(l.ant)+(act==='inc'?1:-1));l.ant=field(v);persist(j);
  const out=row.querySelector('output');out.textContent=l.ant;bump(out);
 }
}
function onChange(e){
 if(e.target.id!=='bv-ol-job'||!ok())return;
 st().activeJob=e.target.value;try{A().saveUI();}catch(x){}
 lastN=-1;paint(true);refresh();
}
function removeLine(row){
 const j=job();if(!j)return;const id=row.dataset.line;
 const list=row.parentElement,others=[...list.children].filter(r=>r!==row),before=new Map(others.map(r=>[r,r.getBoundingClientRect().top]));
 const finish=()=>{
  j.lines=j.lines.filter(x=>x.id!==id);persist(j);row.remove();
  if(!calm())others.forEach(r=>{const d=before.get(r)-r.getBoundingClientRect().top;if(d)r.animate([{transform:`translateY(${d}px)`},{transform:'none'}],{duration:T.base,easing:E.fjaer});});
  const c=P&&P.el.querySelector('.bv-ol-count'),n=lineCount(j);if(c)c.textContent=`${n} ${n===1?'vare':'varer'}`;
  if(!n)paint(false);
  refresh();try{A().toast('Fjernet fra bestillingen');}catch(x){}
 };
 if(calm()){finish();return;}
 row.querySelector('.bv-ol-in').animate([{transform:getComputedStyle(row.querySelector('.bv-ol-in')).transform},{transform:'translateX(-110%)'}],{duration:T.fast,easing:E.ut,fill:'forwards'});
 row.animate([{opacity:1},{opacity:0}],{duration:T.fast,easing:E.ut,delay:80,fill:'forwards'}).finished.then(finish);
}
function bindSwipe(el){
 let s=null;
 el.addEventListener('pointerdown',e=>{
  const row=e.target.closest('.bv-ol-row');if(!row||e.target.closest('button,select'))return;
  s={row,inner:row.querySelector('.bv-ol-in'),x:e.clientX,y:e.clientY,dx:0,on:false,id:e.pointerId};
 });
 el.addEventListener('pointermove',e=>{
  if(!s||e.pointerId!==s.id)return;
  const dx=e.clientX-s.x,dy=e.clientY-s.y;
  if(!s.on){if(Math.abs(dy)>10){s=null;return;}if(Math.abs(dx)<10)return;s.on=true;s.row.classList.add('bv-swiping');try{s.row.setPointerCapture(e.pointerId);}catch(x){}}
  s.dx=Math.min(0,dx);s.inner.style.transform=`translateX(${s.dx}px)`;
  s.row.classList.toggle('bv-arm',s.dx<-96);
 });
 const end=e=>{
  if(!s||e.pointerId!==s.id)return;const st=s;s=null;
  st.row.classList.remove('bv-swiping','bv-arm');
  if(!st.on)return;
  if(st.dx<-96){removeLine(st.row);return;}
  const from=st.inner.style.transform;st.inner.style.transform='';
  if(!calm())st.inner.animate([{transform:from},{transform:'none'}],{duration:T.base,easing:E.fjaer});
 };
 el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);
}

/* ---------- Start ---------- */
function start(){
 makeFab();
 addEventListener('hashchange',()=>{if(P){const p=P;P=null;p.el.remove();html.classList.remove('bv-writing');}setTimeout(refresh,50);});
 new MutationObserver(refresh).observe(html,{attributes:true,attributeFilter:['class']});
 const v=doc.getElementById('view');if(v)new MutationObserver(()=>setTimeout(refresh,0)).observe(v,{childList:true});
 setInterval(refresh,1500);
 doc.addEventListener('focusin',()=>setTimeout(refresh,0));doc.addEventListener('focusout',()=>setTimeout(refresh,60));
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',start,{once:true});else start();
root.RorkassaBestilling={open:openPage,close:closePage};
})();
