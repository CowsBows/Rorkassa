/* Rørkassa 9.9.17 – glass-temaene: sammenleggbar sidemeny, lysglimt på
   knappene og papirfly når du deler en lenke (bare i glass-temaene).
   9.9.17: kodebokser for engangskoden, og delen som flyr inn i jobben
   (i alle temaer). */
(function(){
'use strict';
const doc=document,html=doc.documentElement,root=window;
const FOLD_KEY='rorkassa.meny.v1';
const GLASS={'dypt':'dypt','minimal':'minimal','glass':'lys','jul-glass':'jul','jul-ror':'ror','jul-landsby':'landsby','liquid':'liquid','jul-liquid':'liquidjul'};
/* Julepynt-bryteren: hvert glass-tema har sin jule-tvilling */
const JULPAR={'glass':'jul-glass','jul-glass':'glass','jul-ror':'liquid','jul-landsby':'liquid','liquid':'jul-liquid','jul-liquid':'liquid'};
root.RorkassaJul={on:()=>/^jul-(glass|ror|landsby|liquid)$/.test(html.dataset.tema||''),toggle(){const T=root.RorkassaTema;if(!T)return;T.apply(JULPAR[html.dataset.tema]||'jul-liquid');}};
const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Hvilket glass-tema er på? ---------- */
function userTheme(){let t='light';try{t=localStorage.getItem('rorkassa.theme.v1')||'light';}catch(e){}return t==='dark'?'dark':t==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):'light';}
function syncGlass(){
 const g=GLASS[html.dataset.tema||''];
 const was=html.dataset.glass;
 if(g){if(html.dataset.glass!==g)html.dataset.glass=g;}
 else if(html.dataset.glass)delete html.dataset.glass;
 /* Rørglass er alltid mørkt */
 if(g==='ror'||g==='landsby'||g==='dypt'){if(html.dataset.theme!=='dark')html.dataset.theme='dark';}
 else if(was==='ror'||was==='landsby'||was==='dypt'){const t=userTheme();if(html.dataset.theme!==t)html.dataset.theme=t;}
}
syncGlass();
new MutationObserver(syncGlass).observe(html,{attributes:true,attributeFilter:['data-tema','data-theme']});

/* ---------- Fold menyen inn og ut ---------- */
const folded=()=>{try{return localStorage.getItem(FOLD_KEY)==='inn';}catch(e){return false;}};
/* Smal skjerm (iPad, liten PC): menyen foldes til ikoner så innholdet får hele bredden */
const smal=()=>innerWidth>800&&innerWidth<1280;
let manuell=false,varSmal=smal();
html.classList.toggle('gl-folded',folded()||varSmal);
addEventListener('resize',()=>{const n=smal();if(n!==varSmal){varSmal=n;manuell=false;html.classList.toggle('gl-folded',folded()||n);paintFold();}},{passive:true});
const fold=doc.createElement('button');
fold.type='button';fold.className='gl-fold';
fold.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>';
function paintFold(){
 const inn=html.classList.contains('gl-folded');
 fold.setAttribute('aria-label',inn?'Vis menyen':'Skjul menyen');
 fold.title=inn?'Vis menyen':'Skjul menyen';
 fold.setAttribute('aria-expanded',String(!inn));
}
fold.addEventListener('click',()=>{
 const inn=!html.classList.contains('gl-folded');
 html.classList.toggle('gl-folded',inn);manuell=true;
 if(!smal())try{localStorage.setItem(FOLD_KEY,inn?'inn':'ut');}catch(e){}
 paintFold();
});
paintFold();
function mountFold(){if(!fold.isConnected)doc.body.appendChild(fold);}
if(doc.body)mountFold();else doc.addEventListener('DOMContentLoaded',mountFold,{once:true});

/* Når menyen er foldet inn, viser navnet seg når du holder over ikonet */
function titles(){
 doc.querySelectorAll('.tabs a.nav-item,.tabs .fb-side').forEach(a=>{
  if(a.title)return;
  const s=a.querySelector('span:not(.nav-num):not(.nw-count)');
  const t=s&&s.textContent.trim();if(t)a.title=t;
 });
}
function watchNav(){
 titles();
 const nav=doc.querySelector('.tabs');
 if(nav)new MutationObserver(titles).observe(nav,{childList:true,subtree:true});
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',watchNav,{once:true});else watchNav();

/* ---------- Lysglimt over hovedknappene når de trykkes ---------- */
doc.addEventListener('click',e=>{
 if(!html.dataset.glass||reduce())return;
 const b=e.target.closest&&e.target.closest('.btn.primary,.search .search-submit');if(!b)return;
 b.classList.remove('gl-flash');void b.offsetWidth;b.classList.add('gl-flash');
 setTimeout(()=>b.classList.remove('gl-flash'),800);
},true);

/* ---------- Papirfly når en lenke eller bestilling kopieres ---------- */
const PLANE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M3 11.5 21 3l-8.5 18-2.2-7.3z" fill="currentColor" fill-opacity=".2"/><path d="M10.3 13.7 21 3"/></svg>';
const TICK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
doc.addEventListener('click',e=>{
 if(!html.dataset.glass||reduce())return;
 const b=e.target.closest&&e.target.closest('[data-jp="copy-link"],[data-act="order-copy"]');
 if(!b||b.classList.contains('gl-sending'))return;
 const w=b.offsetWidth;b.style.minWidth=w+'px';
 b.classList.add('gl-sending');
 const p=doc.createElement('span');p.className='gl-plane';p.innerHTML=PLANE;
 if(!b.classList.contains('primary'))p.style.color='var(--accent)';
 b.appendChild(p);
 setTimeout(()=>{
  if(!b.isConnected)return;
  p.remove();
  const d=doc.createElement('span');d.className='gl-done';d.innerHTML=TICK+'<span>Kopiert</span>';
  if(!b.classList.contains('primary'))d.style.color='var(--good)';
  b.appendChild(d);
  setTimeout(()=>{if(!b.isConnected)return;d.remove();b.classList.remove('gl-sending');b.style.minWidth='';},1300);
 },1750);
});
/* ---------- 9.9.17: Engangskoden i egne bokser ----------
   Det ekte feltet (#rk-code) beholdes, så skjemaet, liming og autofyll virker som før.
   Boksene bak viser bare det som står i feltet. */
const OTP_LEN=8;
const normCode=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,OTP_LEN);
function enhanceOtp(input){
 if(input.dataset.otp)return;input.dataset.otp='1';
 const wrap=doc.createElement('div');wrap.className='gl-otp';
 const boxes=doc.createElement('div');boxes.className='gl-otp-boxes';boxes.setAttribute('aria-hidden','true');
 let h='';for(let i=0;i<OTP_LEN;i++){if(i===4)h+='<span class="gl-otp-dash">–</span>';h+='<span class="gl-otp-box"><b></b></span>';}
 boxes.innerHTML=h+'<span class="gl-otp-ok"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span>';
 const note=doc.createElement('p');note.className='gl-otp-note';note.setAttribute('aria-live','polite');
 input.parentNode.insertBefore(wrap,input);wrap.appendChild(boxes);wrap.appendChild(input);wrap.after(note);
 input.classList.add('gl-otp-input');
 input.setAttribute('inputmode','text');input.setAttribute('autocomplete','one-time-code');
 const cells=[...boxes.querySelectorAll('.gl-otp-box')];
 function paint(){
  const v=normCode(input.value);
  if(input.value!==v){const end=input.selectionEnd===input.value.length;input.value=v;if(end)try{input.setSelectionRange(v.length,v.length);}catch(e){}}
  const focus=doc.activeElement===input;
  cells.forEach((c,i)=>{
   const ch=v[i]||'';const b=c.firstChild;
   if(b.textContent!==ch){b.textContent=ch;if(ch){c.classList.remove('pop');void c.offsetWidth;c.classList.add('pop');}}
   c.classList.toggle('filled',!!ch);
   c.classList.toggle('active',focus&&(i===Math.min(v.length,OTP_LEN-1))&&v.length<OTP_LEN);
  });
  const done=v.length===OTP_LEN;
  wrap.classList.toggle('done',done);
  note.textContent=done?'Koden er fylt ut. Fyll inn resten og trykk Lag bruker.':v.length?`${v.length} av ${OTP_LEN} tegn`:'';
 }
 input.addEventListener('input',paint);
 input.addEventListener('focus',paint);input.addEventListener('blur',paint);
 input.addEventListener('keyup',paint);
 paint();
}
/* Feil kode fra serveren: boksene rister og blir røde et øyeblikk */
function watchStatus(){
 const st=doc.getElementById('rk-auth-status');if(!st||st.dataset.otpWatch)return;st.dataset.otpWatch='1';
 new MutationObserver(()=>{
  const w=doc.querySelector('.gl-otp');if(!w)return;
  if(/kode/i.test(st.textContent)&&!st.classList.contains('is-ok')){
   w.classList.remove('bad');void w.offsetWidth;w.classList.add('bad');
   setTimeout(()=>w.classList.remove('bad'),1400);
  }
 }).observe(st,{childList:true,characterData:true,subtree:true});
}
/* Den nye koden i administrasjonen vises som brikker som snur seg inn */
function enhanceBigCode(el){
 if(el.dataset.otp)return;el.dataset.otp='1';
 const txt=el.textContent.trim();if(!txt)return;
 el.setAttribute('aria-label',txt);
 el.innerHTML=[...txt].map((c,i)=>c==='-'?'<span class="gl-tile-dash" aria-hidden="true">–</span>':`<span class="gl-tile" aria-hidden="true" style="--i:${i}">${c.replace(/[<>&]/g,'')}</span>`).join('');
 el.classList.add('gl-tiles');
}
/* 9.9.22: innloggingen som glassy login form – stor velkomst til venstre, glasskort til høyre */
function enhanceAuth(){
 const a=doc.getElementById('rk-auth');if(!a||a.querySelector('.gl-auth-hero'))return;
 const h=doc.createElement('div');h.className='gl-auth-hero';h.setAttribute('aria-hidden','true');
 h.innerHTML='<span class="gl-ring r1"></span><span class="gl-ring r2"></span><span class="gl-ring r3"></span><svg class="gl-tri" viewBox="0 0 100 100"><polygon points="10,10 90,50 10,90" fill="none" stroke="currentColor" stroke-width="3"/></svg><div class="gl-auth-text"><p class="gl-auth-welcome">Velkommen</p><p class="gl-auth-sub">Laget av rørleggere, for rørleggere.</p></div>';
 a.prepend(h);
}
/* 9.9.22: papirflyet fra kontaktskjemaet når tilbakemeldingen er sendt */
const FB_PLANE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M3 11.5 21 3l-8.5 18-2.2-7.3z" fill="currentColor" fill-opacity=".18"/><path d="M10.3 13.7 21 3"/></svg>';
function watchThanks(){
 doc.querySelectorAll('.fb-thanks:not([data-gl])').forEach(th=>{
  th.dataset.gl='1';
  new MutationObserver(()=>{
   if(th.hidden||reduce())return;
   const old=th.querySelector('.gl-fb-fly');if(old)old.remove();
   const f=doc.createElement('div');f.className='gl-fb-fly';f.setAttribute('aria-hidden','true');
   f.innerHTML='<span class="gl-wind w1"></span><span class="gl-wind w2"></span><span class="gl-wind w3"></span><span class="gl-fb-plane">'+FB_PLANE+'</span>';
   th.prepend(f);th.classList.remove('gl-thx');void th.offsetWidth;th.classList.add('gl-thx');
   setTimeout(()=>f.remove(),2600);
  }).observe(th,{attributes:true,attributeFilter:['hidden']});
 });
}
function scanOtp(){
 enhanceAuth();watchThanks();
 const i=doc.getElementById('rk-code');if(i&&i.tagName==='INPUT')enhanceOtp(i);
 doc.querySelectorAll('.rk-codebig:not([data-otp])').forEach(enhanceBigCode);
 watchStatus();
}
let otpRaf=0;
function queueScan(){if(otpRaf)return;otpRaf=requestAnimationFrame(()=>{otpRaf=0;scanOtp();});}
function startOtp(){scanOtp();new MutationObserver(queueScan).observe(doc.body,{childList:true,subtree:true});}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',startOtp,{once:true});else startOtp();

/* ---------- 9.9.17: Delen flyr inn i jobben ----------
   Når du trykker «+ Jobb» og Rørkassa sier «Lagt i …», flyr et lite bilde av delen
   fra knappen til «Mine jobber» i menyen, og menypunktet spretter. */
const ADD_SEL='[data-act="catalog-add"],[data-act="item-add"],[data-act="remote-add"],[data-act="assembly-add"],[data-act="ni-save-add"]';
let lastAdd=null;
doc.addEventListener('click',e=>{
 const b=e.target.closest&&e.target.closest(ADD_SEL);if(!b)return;
 const r=b.getBoundingClientRect();
 const row=b.closest('li,.product-row,.result,.card');
 let img=null;if(row){const im=row.querySelector('img');if(im&&im.complete&&im.naturalWidth>0&&im.currentSrc)img=im.currentSrc;}
 lastAdd={x:r.left+r.width/2,y:r.top+r.height/2,img,at:Date.now(),fx:root.RorkassaFly?root.RorkassaFly.fromEl(b):null};
},true);
function jobTarget(){
 const list=[...doc.querySelectorAll('.tabs a.nav-item[data-v="jobber"]')];
 for(const a of list){const r=a.getBoundingClientRect();if(r.width&&r.height)return a;}
 return null;
}
function land(a){
 a.classList.remove('gl-land');void a.offsetWidth;a.classList.add('gl-land');
 setTimeout(()=>a.classList.remove('gl-land'),700);
 const plus=doc.createElement('span');plus.className='gl-plus1';plus.setAttribute('aria-hidden','true');plus.textContent='+1';
 a.appendChild(plus);setTimeout(()=>plus.remove(),900);
}
function fly(from){
 if(root.RorkassaFly&&from.fx){root.RorkassaFly.run(from.fx);return;}
 const a=jobTarget();if(!a)return;
 if(reduce()){land(a);return;}
 const t=a.querySelector('svg')||a,tr=t.getBoundingClientRect();
 const tx=tr.left+tr.width/2,ty=tr.top+tr.height/2;
 const el=doc.createElement('div');el.className='gl-fly';el.setAttribute('aria-hidden','true');
 if(from.img){const im=doc.createElement('img');im.src=from.img;im.alt='';im.referrerPolicy='no-referrer';el.appendChild(im);}
 else el.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="7" width="16" height="13" rx="2"/><path d="M8 7V4h8v3"/></svg>';
 doc.body.appendChild(el);
 const dx=tx-from.x,dy=ty-from.y,lift=Math.min(160,Math.max(60,Math.abs(dx)*0.35));
 const mid={x:dx*0.5,y:Math.min(dy,0)*0.5-lift};
 el.style.left=from.x+'px';el.style.top=from.y+'px';
 const anim=el.animate([
  {transform:'translate(-50%,-50%) scale(.6)',opacity:0},
  {transform:'translate(-50%,-50%) scale(1.08)',opacity:1,offset:.14},
  {transform:`translate(calc(-50% + ${mid.x}px),calc(-50% + ${mid.y}px)) scale(.95) rotate(-8deg)`,opacity:1,offset:.55},
  {transform:`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.28) rotate(6deg)`,opacity:.85}
 ],{duration:820,easing:'cubic-bezier(.45,.05,.35,1)',fill:'forwards'});
 anim.onfinish=()=>{el.remove();land(a);};
 setTimeout(()=>{if(el.isConnected){el.remove();}},1600);
}
function watchToast(){
 const t=doc.getElementById('toast');if(!t)return;
 new MutationObserver(()=>{
  if(!lastAdd||Date.now()-lastAdd.at>1200)return;
  if(t.hidden||!/^(Lagt i|Lagt til i|La til)/i.test(t.textContent.trim()))return;
  const from=lastAdd;lastAdd=null;fly(from);
 }).observe(t,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['hidden']});
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',watchToast,{once:true});else watchToast();
/* ---------- 9.9.21: sidemenyen og forsiden som på glass-tegningen ----------
   Merkelapp under navnet, søkefelt i menyen, grupper (Verktøy / Arbeid),
   bryter for mørk modus og profil nederst, og stor overskrift over søket.
   Alt legges til ved siden av det som finnes, og vises bare i glass-temaene. */
const esc2=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SRCH='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
const MOON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>';
const STAR='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v20M4.5 6.5l15 11M19.5 6.5l-15 11"/><path d="m9.5 3.5 2.5 2 2.5-2M9.5 20.5l2.5-2 2.5 2"/></svg>';
const USER='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';
function who(){
 const a=root.RorkassaAuth;if(!a)return {name:'Gjest',sub:'Logg inn for å lagre jobber',in:false};
 try{
  if(a.isLoggedIn&&a.isLoggedIn()){const u=a.user&&a.user();return {name:(u&&(u.name||u.email))||'Innlogget',sub:'Innstillinger og konto',in:true};}
  const g=a.guestName&&a.guestName();return {name:g||'Gjest',sub:'Logg inn for å lagre jobber',in:false};
 }catch(e){return {name:'Gjest',sub:'Logg inn for å lagre jobber',in:false};}
}
function paintProfile(){
 const p=doc.querySelector('.gl-profile');if(!p)return;const w=who();
 p.querySelector('b').textContent=w.name;p.querySelector('small').textContent=w.sub;
 p.setAttribute('aria-label',w.in?`${w.name}, konto og innstillinger`:`${w.name}, logg inn`);
}
function paintNight(){
 const n=doc.querySelector('.gl-night:not(.gl-jul)');if(n)n.setAttribute('aria-pressed',String(html.dataset.theme==='dark'));
 const j=doc.querySelector('.gl-jul');if(j)j.setAttribute('aria-pressed',String(root.RorkassaJul.on()));
}
function buildSide(){
 const nav=doc.querySelector('.tabs');if(!nav)return;
 const brand=nav.querySelector('.side-brand');
 if(brand&&!brand.querySelector('.gl-brand-sub')){const s=doc.createElement('span');s.className='gl-brand-sub';s.textContent='Fagverktøy for rørleggere';brand.appendChild(s);}
 if(!nav.querySelector('.gl-side-search')){
  const f=doc.createElement('form');f.className='gl-side-search';f.setAttribute('role','search');
  f.innerHTML=`<label class="sr-only" for="gl-side-q">Hurtigsøk etter del eller NRF-nummer</label>${SRCH}<input id="gl-side-q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Søk del eller NRF-nr.">`;
  f.addEventListener('submit',e=>{e.preventDefault();const q=f.querySelector('input').value.trim().slice(0,120);if(!q)return;doc.dispatchEvent(new CustomEvent('rorkassa:navigate-search',{detail:{query:q}}));f.querySelector('input').value='';});
  (nav.querySelector('.side-caption')||brand).after(f);
 }
 const tabs=nav.querySelector('.tabs-in');
 if(tabs&&!tabs.querySelector('.gl-nav-label')){
  [['verktoy','Verktøy'],['arbeid','Arbeid']].forEach(([k,t])=>{const l=doc.createElement('p');l.className='gl-nav-label';l.dataset.g=k;l.textContent=t;l.setAttribute('aria-hidden','true');tabs.prepend(l);});
 }
 const bottom=nav.querySelector('.side-bottom');
 if(bottom&&!bottom.querySelector('.gl-side-extra')){
  const x=doc.createElement('div');x.className='gl-side-extra';
  x.innerHTML=`<button type="button" class="gl-night gl-jul" aria-pressed="false">${STAR}<span>Julepynt</span><i aria-hidden="true"></i></button><button type="button" class="gl-night" aria-pressed="false">${MOON}<span>Mørk modus</span><i aria-hidden="true"></i></button><button type="button" class="gl-profile"><span class="gl-avatar">${USER}</span><span class="gl-who"><b></b><small></small></span></button>`;
  x.querySelector('.gl-jul').addEventListener('click',()=>{root.RorkassaJul.toggle();setTimeout(paintNight,30);});
  x.querySelector('.gl-night:not(.gl-jul)').addEventListener('click',()=>{const t=doc.getElementById('theme-toggle');if(t)t.click();setTimeout(paintNight,30);});
  x.querySelector('.gl-profile').addEventListener('click',()=>{const a=root.RorkassaAuth,w=who();if(w.in||!a||!a.openLogin){location.hash='#oppsett';return;}try{a.openLogin();}catch(e){location.hash='#oppsett';}});
  const foot=bottom.querySelector('.side-foot');if(foot)foot.before(x);else bottom.appendChild(x);
 }
 paintProfile();paintNight();
}
/* Stor overskrift over søket på forsiden */
function buildHero(){
 const s=doc.querySelector('#view .search-hero.top-search');if(!s||s.querySelector('.gl-hero'))return;
 const h=doc.createElement('div');h.className='gl-hero';
 h.innerHTML='<p class="gl-crumb">Rørkassa / Varesøk</p><h1>Hva trenger du <em class="gl-em">i dag?</em></h1><p class="gl-lead">Søk etter deler hos grossistene, ta bilde av en del du ikke vet navnet på, eller spør Rørkassa.</p>';
 s.prepend(h);
}
function buildAll(){buildSide();buildHero();}
let sideRaf=0;
function queueSide(){if(sideRaf)return;sideRaf=requestAnimationFrame(()=>{sideRaf=0;buildAll();});}
function startSide(){
 buildAll();
 const v=doc.getElementById('view');if(v)new MutationObserver(queueSide).observe(v,{childList:true,subtree:true});
 new MutationObserver(paintNight).observe(html,{attributes:true,attributeFilter:['data-theme','data-tema']});
 doc.addEventListener('rorkassa:auth',paintProfile);addEventListener('storage',paintProfile);
 setTimeout(paintProfile,1500);
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',startSide,{once:true});else startSide();
})();

/* 9.9.23 Liquid Glass: en glasslinse som glir mellom fanene på mobil */
(function(){
 const doc=document,html=doc.documentElement,mq=matchMedia('(max-width:800px)');
 let lens=null,lastX=null,raf=0;
 function active(bar){
  for(const a of bar.querySelectorAll('a.nav-item[aria-current="page"],a.nav-more[aria-expanded="true"]')){
   if(a.offsetParent!==null&&a.getBoundingClientRect().width>0)return a;
  }
  return null;
 }
 function place(){
  raf=0;
  const bar=doc.querySelector('.tabs');
  const on=!!(bar&&html.dataset.glass&&mq.matches);
  if(!on){html.classList.remove('lg-lens-on');lastX=null;return;}
  if(!lens||!bar.contains(lens)){lens=doc.createElement('i');lens.className='lg-lens lg-still';lens.setAttribute('aria-hidden','true');bar.appendChild(lens);lastX=null;}
  const a=active(bar);
  if(!a){lens.style.opacity='0';return;}
  html.classList.add('lg-lens-on');
  const b=bar.getBoundingClientRect(),r=a.getBoundingClientRect();
  const w=Math.max(44,r.width-6),x=Math.round(r.left-b.left+(r.width-w)/2);
  if(lastX===null){lens.classList.add('lg-still');}
  else if(Math.abs(x-lastX)>2){lens.classList.remove('lg-still','lg-move');void lens.offsetWidth;lens.classList.add('lg-move');}
  lens.style.width=w+'px';lens.style.setProperty('--lg-x',x+'px');lens.style.opacity='1';
  if(lastX===null)requestAnimationFrame(()=>requestAnimationFrame(()=>lens&&lens.classList.remove('lg-still')));
  lastX=x;
 }
 const q=()=>{if(!raf)raf=requestAnimationFrame(place);};
 function start(){
  const bar=doc.querySelector('.tabs');
  if(bar)new MutationObserver(muts=>{if(muts.some(m=>m.target!==lens))q();}).observe(bar,{subtree:true,attributes:true,attributeFilter:['aria-current','aria-expanded','hidden']});
  new MutationObserver(q).observe(html,{attributes:true,attributeFilter:['data-glass','data-tema']});
  addEventListener('hashchange',()=>setTimeout(q,30));
  addEventListener('resize',q);
  mq.addEventListener?.('change',q);
  setTimeout(q,300);q();
 }
 if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
