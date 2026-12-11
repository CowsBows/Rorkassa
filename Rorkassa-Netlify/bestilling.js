/* Rørkassa 9.9.40 – bestilling (bevegelse.css), inspirert av Symbrio.
   9.9.40: «Hent mine priser» og prisminne per NRF (dine egne tall, i Mine varer).
   Knappen «Bestilling» i toppfeltet viser antall varer og åpner en egen side:
   - Denne jobben: én bestilling per grossist med bilde av delene, innpris, antall og sum,
     status (Utkast → Bestilt → Levert → Fakturert) med dato, ordrenummer og fakturanummer.
   - Alle bestillinger: søk på ordrenummer, fakturanummer, del eller jobb, filter på status,
     og summer per grossist og per måned.
   Ordreinfo lagres på jobben (j.orders), så den følger med i skyen og sikkerhetskopien.
   Bruker appens egne data og lagring gjennom window.RorkassaOrder (app.js). */
(function(){
'use strict';
const doc=document,html=doc.documentElement,root=window;
/* 9.9.65: samme rolige tider og kurver som bevegelse.js */
const F=root.RorkassaFart||{};
const T=F.T||{press:90,fast:200,base:340,slow:480};
const E=F.E||{myk:'cubic-bezier(.25,1,.5,1)',fjaer:'cubic-bezier(.3,1.18,.55,1)',ut:'cubic-bezier(.4,0,.8,.2)',ark:'cubic-bezier(.32,.72,0,1)'};
const CLIP_OK=!!(root.CSS&&CSS.supports&&CSS.supports('clip-path','inset(1px round 2px)'));
function clipFrom(src,dst,rad){
 if(!CLIP_OK||!src)return null;
 const a=src.getBoundingClientRect(),b=dst.getBoundingClientRect();
 if(!a.width||!a.height||!b.width||!b.height)return null;
 return `inset(${Math.max(0,a.top-b.top)}px ${Math.max(0,b.right-a.right)}px ${Math.max(0,b.bottom-a.bottom)}px ${Math.max(0,a.left-b.left)}px round ${rad}px)`;
}
const CLIP_FULL='inset(0px 0px 0px 0px round 0px)';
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
 box:'<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12 4 7.5"/>',
 price:'<path d="M3 7a2 2 0 0 1 2-2h7l9 9-7 7-9-9z"/><circle cx="8" cy="10" r="1.4" fill="currentColor"/>',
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
 /* Knappen ligger i toppfeltet ved siden av Spør og Konto, så den aldri dekker innhold */
 fab=doc.createElement('button');fab.type='button';fab.className='bv-order-top rk-userbtn';
 fab.innerHTML=`${ic('list')}<span class="bv-order-label">Bestilling</span><b class="bv-order-badge">0</b>`;
 badge=fab.querySelector('.bv-order-badge');
 fab.addEventListener('click',openPage);
 place();
 refresh();
}
function place(){
 if(!fab)return;
 const top=doc.querySelector('.top .top-right');
 if(top&&fab.parentElement!==top)top.insertBefore(fab,top.querySelector('.rk-askbtn,.rk-userbtn:not(.bv-order-top)')||top.firstChild);
 else if(!top&&!fab.isConnected)doc.body.appendChild(fab);
}
function refresh(){
 if(!fab)return;
 const j=job(),n=lineCount(j);
 place();
 const hide=!ok()||html.classList.contains('rk-locked');
 fab.hidden=!!hide;
 if(n!==lastN){
  badge.textContent=String(n);badge.hidden=n===0;
  fab.setAttribute('aria-label',`Bestilling: ${n} ${n===1?'vare':'varer'}${j?' i '+(j.title||'jobben'):''}`);
  if(lastN>=0&&n>lastN&&!calm()){
   badge.animate([{transform:'scale(1.3)'},{transform:'scale(1)'}],{duration:T.slow,easing:E.fjaer});
   fab.animate([{transform:'scale(1.06)'},{transform:'none'}],{duration:T.slow,easing:E.fjaer});
  }
  lastN=n;
 }
}

/* ---------- Ordrer: én per grossist i hver jobb (lagres i j.orders) ---------- */
const STATUS=[['utkast','Utkast'],['bestilt','Bestilt'],['levert','Levert'],['fakturert','Fakturert']];
const statusName=v=>(STATUS.find(x=>x[0]===v)||STATUS[0])[1];
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const dNo=s=>{if(!s)return'';const p=String(s).split('-');return p.length===3?(+p[2])+'.'+(+p[1])+'.':s;};
const kr=n=>{try{return A().kr(n);}catch(e){return Math.round(n)+' kr';}};
const realLines=j=>j?j.lines.filter(l=>l.navn||l.nrf||l.artnr):[];
const lineSum=l=>n2(l.ant)*n2(l.innpris);
function groupsOf(j){
 const map=new Map();
 for(const l of realLines(j)){const g=A().group(l);if(!map.has(g.id))map.set(g.id,{...g,lines:[]});map.get(g.id).lines.push(l);}
 return [...map.values()];
}
function orderOf(j,gid){
 if(!j.orders||typeof j.orders!=='object')j.orders={};
 if(!j.orders[gid])j.orders[gid]={status:'utkast',ordrenr:'',fakturanr:'',bestilt:'',levert:'',fakturert:''};
 return j.orders[gid];
}
const peekOrder=(j,gid)=>(j.orders&&j.orders[gid])||{status:'utkast'};
const imgOf=(l,j)=>{try{const u=A().image(l,j.id)||'';const f=root.RorkassaCatalogue&&root.RorkassaCatalogue.imageSized;return u&&f?f(u,240):u;}catch(e){return '';}};
const imgBox=(l,j,cls)=>{const src=imgOf(l,j);return `<span class="${cls}${src?'':' rl-noimg'}" data-ol-img="${esc(l.id)}" aria-hidden="true">${src?`<img src="${esc(src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:ic('box')}</span>`;};

/* ---------- Siden ---------- */
function rowHTML(l,j){
 const name=l.navn||'Uten beskrivelse';
 const sum=lineSum(l),unit=esc(l.enhet||'stk');
 /* 9.9.58: størrelse, tomme og «Du får» rett under navnet */
 let facts='';try{const F=root.RorkassaFacts;if(F)facts=F.html({navn:l.navn,enhet:l.enhet},'ol-facts');}catch(e){}
 const num=l.nrf?`<button type="button" class="bv-ol-nrf" data-ol="copy-nrf" data-v="${esc(l.nrf)}" aria-label="NRF-nummer ${esc(l.nrf)}. Trykk for å kopiere."><span>NRF</span><b>${esc(l.nrf)}</b>${ic('copy')}</button>`:(l.artnr?`<span class="bv-ol-art">Art. ${esc(l.artnr)}</span>`:'');
 return `<li class="bv-ol-row" data-line="${esc(l.id)}">
  <div class="bv-ol-del" aria-hidden="true">${ic('trash')} Fjern</div>
  <div class="bv-ol-in">
   ${imgBox(l,j,'bv-ol-img')}
   <div class="bv-ol-text"><b class="bv-ol-name">${esc(name)}</b>${l.brand?`<span class="brand-tag"><i>Merke</i> <b>${esc(l.brand)}</b></span>`:''}${facts}${num}<b class="bv-ol-sum">${sum?kr(sum):''}</b>
   </div>
   <div class="bv-ol-right">
    <label class="bv-ol-price"><span class="sr-only">Innpris for ${esc(name)}</span><input data-lp="innpris" inputmode="decimal" autocomplete="off" placeholder="Pris" value="${esc(l.innpris||'')}"><small>kr/${unit}</small></label>
    <div class="bv-ol-step" role="group" aria-label="Antall ${esc(name)}">
     <button type="button" data-ol="dec" aria-label="Færre">−</button>
     <output aria-live="polite">${esc(l.ant||'0')}</output><span class="bv-ol-unit">${unit}</span>
     <button type="button" data-ol="inc" aria-label="Flere">+</button>
    </div>
    <button type="button" class="bv-ol-trash" data-ol="remove" aria-label="Fjern ${esc(name)}">${ic('trash')}</button>
   </div>
  </div>
 </li>`;
}
function stepsHTML(o){
 const at=STATUS.findIndex(x=>x[0]===o.status);
 return `<ol class="bv-steps" aria-label="Status for bestillingen">${STATUS.map(([v,name],i)=>`<li class="${i<at?'done':i===at?'now':''}"><button type="button" data-ol="status" data-v="${v}"${i===at?' aria-current="step"':''}><i aria-hidden="true"></i><b>${name}</b><small>${esc(dNo(o[v]))||'&nbsp;'}</small></button></li>`).join('')}</ol>`;
}
function groupHTML(g,j){
 const o=peekOrder(j,g.id),sum=g.lines.reduce((a,l)=>a+lineSum(l),0);
 const sk=/^(heidenreich|dahl|ahlsell)$/.test(g.id)?g.id:'';
 return `<section class="bv-og" data-group="${esc(g.id)}"${sk?` data-gr="${sk}"`:''}>
  <header class="bv-og-head"><div><h3>${esc(g.name)}</h3><span>${g.lines.length} ${g.lines.length===1?'vare':'varer'}</span></div><span class="bv-pill s-${esc(o.status||'utkast')}">${statusName(o.status)}</span></header>
  ${stepsHTML(o)}
  <div class="bv-og-fields">
   <label><span>Ordrenummer</span><input data-of="ordrenr" autocomplete="off" inputmode="text" placeholder="Fra grossisten" value="${esc(o.ordrenr||'')}"></label>
   <label><span>Fakturanummer</span><input data-of="fakturanr" autocomplete="off" inputmode="text" placeholder="Fra fakturaen" value="${esc(o.fakturanr||'')}"></label>
  </div>
  <ul class="bv-ol-list">${g.lines.map(l=>rowHTML(l,j)).join('')}</ul>
  <footer class="bv-og-foot"><span>Sum eks. mva</span><b data-gsum>${sum?kr(sum):'–'}</b><button type="button" class="bv-og-copy" data-ol="copy-group">${ic('copy')} Kopier</button></footer>
 </section>`;
}
function jobTabHTML(j){
 const groups=groupsOf(j);
 if(!groups.length)return `<div class="bv-ol-empty"><b>Ingen varer i bestillingen ennå</b><p>Søk opp en del og trykk «+ Jobb», så havner den her.</p><button type="button" class="btn primary" data-ol="search">${ic('search')} Gå til Varesøk</button></div>`;
 const total=realLines(j).reduce((a,l)=>a+lineSum(l),0);
 return groups.map(g=>groupHTML(g,j)).join('')+`<div class="bv-ol-total"><span>Totalt eks. mva</span><b data-total>${total?kr(total):'–'}</b></div><p class="bv-ol-hint">Sveip en vare mot venstre for å fjerne den. Trykk på et steg for å endre status.</p>`;
}
/* ---------- Alle bestillinger: oversikt, søk og summer ---------- */
function allOrders(){
 const out=[];
 for(const j of A().jobs())for(const g of groupsOf(j)){const o=peekOrder(j,g.id);out.push({j,g,o,sum:g.lines.reduce((a,l)=>a+lineSum(l),0),date:o.fakturert||o.levert||o.bestilt||j.dato||''});}
 return out.sort((a,b)=>String(b.date).localeCompare(String(a.date))||(b.j.updatedAt||0)-(a.j.updatedAt||0));
}
function matches(x,q){
 if(!q)return true;q=q.toLowerCase();
 const hay=[x.o.ordrenr,x.o.fakturanr,x.j.title,x.g.name,...x.g.lines.flatMap(l=>[l.navn,l.nrf,l.artnr])].filter(Boolean).join(' ').toLowerCase();
 return q.split(/\s+/).every(w=>hay.includes(w));
}
function barsHTML(title,rows){
 const max=Math.max(1,...rows.map(r=>r[1]));
 return `<div class="bv-stat"><h4>${title}</h4>${rows.length?rows.map(([k,v])=>`<div class="bv-bar"><span>${esc(k)}</span><i style="--w:${Math.max(4,v/max*100)}%"></i><b>${kr(v)}</b></div>`).join(''):'<p class="bv-ol-hint">Ingen priser lagt inn ennå.</p>'}</div>`;
}
function allTabHTML(){
 const all=allOrders(),f=P.f||'alle',q=(P.q||'').trim();
 const list=all.filter(x=>(f==='alle'||x.o.status===f)&&matches(x,q));
 const bySup=new Map(),byMonth=new Map();
 for(const x of all){if(!x.sum)continue;bySup.set(x.g.name,(bySup.get(x.g.name)||0)+x.sum);const m=String(x.date).slice(0,7);if(/^\d{4}-\d{2}$/.test(m))byMonth.set(m,(byMonth.get(m)||0)+x.sum);}
 const MN=['jan','feb','mar','apr','mai','jun','jul','aug','sep','okt','nov','des'];
 const months=[...byMonth.entries()].sort((a,b)=>b[0].localeCompare(a[0])).slice(0,6).map(([m,v])=>[MN[+m.slice(5)-1]+' '+m.slice(0,4),v]);
 const sups=[...bySup.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6);
 const counts=Object.fromEntries(STATUS.map(([v])=>[v,all.filter(x=>x.o.status===v).length]));
 return `<div class="bv-ov-search"><label class="sr-only" for="bv-ov-q">Søk i bestillinger</label>${ic('search')}<input id="bv-ov-q" type="search" placeholder="Ordrenr, fakturanr, del eller jobb" value="${esc(P.q||'')}" autocomplete="off"></div>
 <div class="bv-ov-filter" role="group" aria-label="Vis status">${[['alle','Alle',all.length],...STATUS.map(([v,n])=>[v,n,counts[v]])].map(([v,n,c])=>`<button type="button" data-ol="filter" data-v="${v}" aria-pressed="${f===v}">${n} <small>${c}</small></button>`).join('')}</div>
 <ul class="bv-ov-list">${list.length?list.map(x=>{
  const thumbs=x.g.lines.slice(0,4).map(l=>imgBox(l,x.j,'bv-ov-thumb')).join('');
  return `<li><button type="button" class="bv-ov-card" data-ol="goto" data-job="${esc(x.j.id)}" data-group="${esc(x.g.id)}">
   <span class="bv-ov-thumbs">${thumbs}</span>
   <span class="bv-ov-main"><b>${esc(x.g.name)}</b><span>${esc(x.j.title||'Jobb uten navn')}</span><small>${[x.o.ordrenr?'Ordre '+x.o.ordrenr:'',x.o.fakturanr?'Faktura '+x.o.fakturanr:'',x.date?dNo(x.date)+String(x.date).slice(0,4):''].filter(Boolean).map(esc).join(' · ')||x.g.lines.length+' varer'}</small></span>
   <span class="bv-ov-side"><span class="bv-pill s-${esc(x.o.status||'utkast')}">${statusName(x.o.status)}</span><b>${x.sum?kr(x.sum):'–'}</b></span>
  </button></li>`;}).join(''):`<li class="bv-ol-hint">${all.length?'Ingen bestillinger passer søket.':'Ingen bestillinger ennå. Legg varer i en jobb, så dukker de opp her.'}</li>`}</ul>
 <div class="bv-stats">${barsHTML('Per grossist',sups)}${barsHTML('Per måned',months)}</div>`;
}
const OLV='rorkassa.bestvisning.v1';
function olView(){try{return localStorage.getItem(OLV)||'kurv';}catch(e){return 'kurv';}}
function pageHTML(){
 const j=job(),jobs=ok()?A().jobs():[],tab=P.tab||'jobb';
 const pick=jobs.length>1?`<label class="bv-ol-pick"><span class="sr-only">Velg jobb</span><select id="bv-ol-job">${jobs.map(x=>`<option value="${esc(x.id)}"${j&&x.id===j.id?' selected':''}>${esc(x.title||'Jobb uten navn')}</option>`).join('')}</select></label>`:`<p class="bv-ol-sub">${esc(j?(j.title||'Jobb uten navn'):'Ingen jobb ennå')}</p>`;
 const n=lineCount(j);
 return `<header class="bv-ol-head"><div><h2 id="bv-ol-title">Bestilling</h2>${tab==='jobb'?pick:'<p class="bv-ol-sub">Alle jobber</p>'}</div><span class="bv-ol-count">${n} ${n===1?'vare':'varer'}</span></header>
 <div class="bv-tabs" role="tablist"><button type="button" role="tab" data-ol="tab" data-v="jobb" aria-selected="${tab==='jobb'}">Denne jobben</button><button type="button" role="tab" data-ol="tab" data-v="alle" aria-selected="${tab==='alle'}">Alle bestillinger</button></div>
 ${tab==='jobb'&&n?`<div class="bv-ol-view" role="group" aria-label="Visning"><span>Visning</span><button type="button" data-ol="view" data-v="kurv" aria-pressed="${olView()==='kurv'}">Handlekurv</button><button type="button" data-ol="view" data-v="kompakt" aria-pressed="${olView()==='kompakt'}">Kompakt</button></div>`:''}
 <div class="bv-ol-body">${tab==='alle'?allTabHTML():j?jobTabHTML(j):jobTabHTML({lines:[]})}</div>
 <div class="bv-ol-tools bv-glass"><i class="bv-light" aria-hidden="true"></i>
  <button type="button" class="bv-ol-done" data-ol="close">Ferdig</button>
  ${n&&tab==='jobb'?`<button type="button" class="bv-ol-btn" data-ol="fill-prices">${ic('price')} Hent mine priser</button>`:''}
  ${j&&tab==='jobb'?`<button type="button" class="bv-ol-btn" data-ol="open">${ic('open')} Jobben</button>`:''}
  ${n&&tab==='jobb'?`<button type="button" class="bv-ol-copy" data-ol="copy">${ic('copy')} Kopier alt</button>`:''}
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
function paint(animate){
 if(!P)return;
 const keep=doc.activeElement&&doc.activeElement.id==='bv-ov-q'?doc.activeElement.selectionStart:null;
 P.el.innerHTML=pageHTML();
 if(keep!=null){const q=P.el.querySelector('#bv-ov-q');if(q){q.focus({preventScroll:true});try{q.setSelectionRange(keep,keep);}catch(e){}}}
 const j=job();if(j&&P.tab!=='alle')try{A().findImages(j);}catch(e){}
 if(animate&&!calm())P.el.querySelectorAll('.bv-og,.bv-ov-list>li,.bv-stat').forEach((r,i)=>{if(i<8)r.animate([{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'none'}],{duration:T.base,easing:E.fjaer,delay:100+i*40,fill:'backwards'});});
}
function openPage(){
 if(P||!ok())return;
 const el=doc.createElement('div');el.className='bv-order';
 el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-labelledby','bv-ol-title');
 const bg=solidBg();el.style.backgroundColor=bg;el.style.setProperty('--bv-solid',bg);
 doc.body.appendChild(el);html.classList.add('bv-writing');
 P={el,opener:fab,tab:'jobb',q:'',f:'alle'};
 paint(true);refresh();
 el.addEventListener('click',onClick);el.addEventListener('change',onChange);el.addEventListener('input',onInput);
 el.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();closePage();}});
 bindSwipe(el);
 const first=el.querySelector('.bv-ol-done');if(first)first.focus({preventScroll:true});
 if(calm()){el.animate([{opacity:0},{opacity:1}],{duration:150,easing:'linear'});return;}
 /* 9.9.65: siden vokser ut fra knappen som et utsnitt – innholdet strekkes ikke */
 const from=clipFrom(fab,el,28);
 if(from)el.animate([{clipPath:from},{clipPath:CLIP_FULL}],{duration:T.slow,easing:E.ark});
 else el.animate([{opacity:0},{opacity:1}],{duration:T.base,easing:E.myk});
 el.querySelectorAll('.bv-ol-head,.bv-tabs,.bv-ol-empty').forEach(k=>k.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:T.base,easing:E.myk,delay:100,fill:'backwards'}));
 const tools=el.querySelector('.bv-ol-tools');
 if(tools)tools.animate([{opacity:0,transform:'translateY(16px) scale(.96)'},{opacity:1,transform:'none'}],{duration:T.slow,easing:E.fjaer,delay:180,fill:'backwards'});
}
function closePage(after){
 if(!P)return;const p=P;P=null;
 const done=()=>{p.el.remove();html.classList.remove('bv-writing');refresh();if(fab&&!fab.hidden)fab.focus({preventScroll:true});
  if(ok()&&st().view==='jobber')try{A().render();}catch(e){}
  if(after)after();};
 if(calm()){p.el.animate([{opacity:1},{opacity:0}],{duration:150,easing:'linear',fill:'both'}).finished.then(done);return;}
 const to=fab&&!fab.hidden?clipFrom(fab,p.el,28):null;
 if(!to||after){p.el.animate([{opacity:1},{opacity:0}],{duration:T.fast,easing:E.ut,fill:'both'}).finished.then(done);return;}
 p.el.querySelectorAll('.bv-ol-head,.bv-tabs,.bv-ol-body,.bv-ol-tools').forEach(k=>k.animate([{opacity:1},{opacity:0}],{duration:T.fast-60,easing:E.ut,fill:'both'}));
 p.el.animate([{clipPath:CLIP_FULL},{clipPath:to}],{duration:T.base,easing:E.myk,fill:'both'}).finished.then(done);
}
function bump(out){if(!calm())out.animate([{transform:'scale(1.2)'},{transform:'scale(1)'}],{duration:T.base,easing:E.fjaer});}
/* Summene oppdateres uten å tegne siden på nytt, så du ikke mister feltet du skriver i */
function updateSums(j){
 if(!P)return;
 for(const row of P.el.querySelectorAll('.bv-ol-row')){const l=j.lines.find(x=>x.id===row.dataset.line);if(!l)continue;const s=lineSum(l),b=row.querySelector('.bv-ol-sum');if(b)b.textContent=s?kr(s):'';}
 for(const sec of P.el.querySelectorAll('.bv-og')){const g=groupsOf(j).find(x=>x.id===sec.dataset.group);const b=sec.querySelector('[data-gsum]');if(g&&b){const s=g.lines.reduce((a,l)=>a+lineSum(l),0);b.textContent=s?kr(s):'–';}}
 const t=P.el.querySelector('[data-total]');if(t){const s=realLines(j).reduce((a,l)=>a+lineSum(l),0);t.textContent=s?kr(s):'–';}
}
function groupText(j,g){
 const o=peekOrder(j,g.id),L=['Bestilling – '+g.name+(j.title?' – '+j.title:'')];
 if(o.ordrenr)L.push('Ordrenummer: '+o.ordrenr);
 L.push('');
 for(const l of g.lines)L.push([`${l.ant||'1'} ${l.enhet||'stk'}`,l.nrf?'NRF '+l.nrf:l.artnr?'Art. '+l.artnr:'',l.navn||''].filter(Boolean).join('  '));
 return L.join('\n');
}
let saveT=0;
function saveSoon(j){clearTimeout(saveT);saveT=setTimeout(()=>persist(j),400);}
function onClick(e){
 const b=e.target.closest('[data-ol]');if(!b)return;
 const j=job(),act=b.dataset.ol;
 if(act==='close'){closePage();return;}
 if(act==='view'){try{localStorage.setItem(OLV,b.dataset.v);}catch(x){}html.dataset.bestvisning=b.dataset.v;P.el.querySelectorAll('[data-ol="view"]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.v===b.dataset.v)));return;}
 if(act==='remove'){const row=b.closest('[data-line]');if(row)removeLine(row);return;}
 if(act==='copy-nrf'){try{A().copy(b.dataset.v,'NRF '+b.dataset.v+' er kopiert');}catch(x){}b.classList.add('is-copied');setTimeout(()=>b.classList.remove('is-copied'),1800);return;}
 if(act==='tab'){if(P.tab!==b.dataset.v){P.tab=b.dataset.v;paint(true);}return;}
 if(act==='filter'){P.f=b.dataset.v;paint(false);return;}
 if(act==='goto'){const S=st();S.activeJob=b.dataset.job;try{A().saveUI();}catch(x){}P.tab='jobb';lastN=-1;paint(true);refresh();
  const sec=P.el.querySelector(`.bv-og[data-group="${CSS.escape(b.dataset.group)}"]`);if(sec){sec.scrollIntoView({block:'start',behavior:calm()?'auto':'smooth'});if(!calm())sec.animate([{boxShadow:'0 0 0 3px var(--accent)'},{boxShadow:'0 0 0 0 transparent'}],{duration:1200,easing:E.myk});}return;}
 if(act==='search'){closePage(()=>{location.hash='#sok';});return;}
 if(act==='open'&&j){closePage(()=>{const S=st();S.editId=j.id;S.picker=false;if(location.hash!=='#jobber')location.hash='#jobber';else A().go('jobber');});return;}
 if(act==='copy'&&j){A().copy(A().orderText(j),'Bestillingslisten er kopiert');return;}
 if(act==='fill-prices'&&j){let filled=0;try{filled=A().fillPrices(j)||0;}catch(x){}
  paint(false);
  try{A().toast(filled?`${filled} innpris hentet fra prisminnet`:'Ingen lagrede priser passet. Skriv inn innpris én gang, så huskes den til neste gang.');}catch(x){}
  return;}
 if(act==='copy-group'&&j){const sec=b.closest('.bv-og'),g=groupsOf(j).find(x=>x.id===sec.dataset.group);if(g)A().copy(groupText(j,g),'Bestillingen til '+g.name+' er kopiert');return;}
 if(act==='status'&&j){
  const sec=b.closest('.bv-og'),gid=sec.dataset.group,o=orderOf(j,gid),v=b.dataset.v;
  o.status=v;if(v!=='utkast'&&!o[v])o[v]=today();persist(j);
  const steps=sec.querySelector('.bv-steps');steps.outerHTML=stepsHTML(o);
  const pill=sec.querySelector('.bv-pill');pill.className='bv-pill s-'+v;pill.textContent=statusName(v);bump(pill);
  if(!calm()){const now=sec.querySelector('.bv-steps li.now i');if(now)now.animate([{transform:'scale(.6)'},{transform:'scale(1)'}],{duration:T.base,easing:E.fjaer});}
  try{A().toast(statusName(v)+(v!=='utkast'?' '+dNo(o[v]):''));}catch(x){}
  return;
 }
 if((act==='inc'||act==='dec')&&j){
  const row=b.closest('[data-line]'),l=row&&j.lines.find(x=>x.id===row.dataset.line);if(!l)return;
  const v=Math.max(0,n2(l.ant)+(act==='inc'?1:-1));l.ant=field(v);persist(j);
  const out=row.querySelector('output');out.textContent=l.ant;bump(out);updateSums(j);
 }
}
function onInput(e){
 const t=e.target;if(!P)return;
 if(t.id==='bv-ov-q'){P.q=t.value;paint(false);return;}
 const j=job();if(!j)return;
 if(t.dataset.of){const sec=t.closest('.bv-og');const o=orderOf(j,sec.dataset.group);o[t.dataset.of]=t.value.slice(0,60);saveSoon(j);return;}
 if(t.dataset.lp==='innpris'){const row=t.closest('[data-line]'),l=row&&j.lines.find(x=>x.id===row.dataset.line);if(!l)return;l.innpris=t.value.replace(/[^\d,.\s]/g,'').slice(0,14);if(l.nrf){try{A().rememberPrice(l.nrf,l.innpris,{navn:l.navn,enhet:l.enhet});}catch(x){}}saveSoon(j);updateSums(j);}
}
function onChange(e){
 if(e.target.id!=='bv-ol-job'||!ok())return;
 st().activeJob=e.target.value;try{A().saveUI();}catch(x){}
 lastN=-1;paint(true);refresh();
}
function removeLine(row){
 const j=job();if(!j)return;const id=row.dataset.line;
 const list=row.parentElement,others=[...P.el.querySelectorAll('.bv-ol-row,.bv-og')].filter(r=>r!==row),before=new Map(others.map(r=>[r,r.getBoundingClientRect().top]));
 const finish=()=>{
  j.lines=j.lines.filter(x=>x.id!==id);persist(j);row.remove();
  if(!list.children.length){paint(false);}
  else{
   if(!calm())others.forEach(r=>{if(!r.isConnected)return;const d=before.get(r)-r.getBoundingClientRect().top;if(d)r.animate([{transform:`translateY(${d}px)`},{transform:'none'}],{duration:T.base,easing:E.fjaer});});
   updateSums(j);
  }
  const c=P&&P.el.querySelector('.bv-ol-count'),n=lineCount(j);if(c)c.textContent=`${n} ${n===1?'vare':'varer'}`;
  refresh();try{A().toast('Fjernet fra bestillingen');}catch(x){}
 };
 if(calm()){finish();return;}
 row.querySelector('.bv-ol-in').animate([{transform:getComputedStyle(row.querySelector('.bv-ol-in')).transform},{transform:'translateX(-110%)'}],{duration:T.fast,easing:E.ut,fill:'forwards'});
 row.animate([{opacity:1},{opacity:0}],{duration:T.fast,easing:E.ut,delay:80,fill:'forwards'}).finished.then(finish);
}
function bindSwipe(el){
 let s=null;
 el.addEventListener('pointerdown',e=>{
  const row=e.target.closest('.bv-ol-row');if(!row||e.target.closest('button,select,input'))return;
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
 html.dataset.bestvisning=olView();
 makeFab();
 addEventListener('hashchange',()=>{if(P){const p=P;P=null;p.el.remove();html.classList.remove('bv-writing');}setTimeout(refresh,50);});
 new MutationObserver(refresh).observe(html,{attributes:true,attributeFilter:['class']});
 const v=doc.getElementById('view');if(v)new MutationObserver(()=>setTimeout(refresh,0)).observe(v,{childList:true});
 setInterval(refresh,1500);
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',start,{once:true});else start();
root.RorkassaBestilling={open:openPage,close:closePage};
})();
