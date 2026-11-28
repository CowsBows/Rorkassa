/* Rørkassa 9.9.19 – bunnmenyen på mobil etter Apples retningslinjer:
   høyst fem faner. Varesøk, Jobber, Timer og Fagguide ligger fast, resten under «Mer». */
(function(){
'use strict';
const doc=document,html=doc.documentElement,root=window;
const PRIMARY=['sok','jobber','timer','handbok'];
const mq=matchMedia('(max-width: 800px)');
const DOTS='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" aria-hidden="true"><circle cx="5.5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="18.5" cy="12" r="1.6" fill="currentColor"/></svg>';
let more=null,sheet=null;
const label=a=>{const s=a.querySelector('span:not(.nav-num):not(.nav-badge)');return (s&&s.textContent.trim())||a.dataset.short||a.getAttribute('title')||'';};

function mount(){
 const tabs=doc.querySelector('.tabs-in');if(!tabs)return;
 if(!more){
  more=doc.createElement('a');more.className='nav-item nav-more';more.href='#mer';more.dataset.v='mer';
  more.setAttribute('role','button');more.setAttribute('aria-haspopup','dialog');more.setAttribute('aria-expanded','false');
  more.innerHTML=DOTS+'<span>Mer</span>';
  more.addEventListener('click',e=>{e.preventDefault();open();});
 }
 if(!more.isConnected)tabs.appendChild(more);
 sync();
}
function hidden(){return [...doc.querySelectorAll('.tabs-in a.nav-item[data-v]')].filter(a=>a!==more&&!PRIMARY.includes(a.dataset.v));}
function sync(){
 if(html.classList.contains('mm-on')!==mq.matches)html.classList.toggle('mm-on',mq.matches);
 if(!more)return;
 const cur=hidden().some(a=>a.getAttribute('aria-current')==='page');
 if(more.classList.contains('is-current')!==cur)more.classList.toggle('is-current',cur);
 const has=more.getAttribute('aria-current')==='page';
 if(cur&&!has)more.setAttribute('aria-current','page');else if(!cur&&more.hasAttribute('aria-current'))more.removeAttribute('aria-current');
}
function open(){
 if(!sheet){
  sheet=doc.createElement('dialog');sheet.className='mm-sheet';sheet.setAttribute('aria-labelledby','mm-title');doc.body.appendChild(sheet);
  sheet.addEventListener('click',e=>{
   if(e.target===sheet){sheet.close();return;}
   if(e.target.closest('a[href],[data-fb-open],[data-nw]'))setTimeout(()=>sheet.close(),0);
  });
  sheet.addEventListener('close',()=>{if(more)more.setAttribute('aria-expanded','false');});
 }
 const items=hidden().map(a=>{const ico=a.querySelector('svg');const cur=a.getAttribute('aria-current')==='page';
  return `<a class="mm-tile${cur?' is-current':''}" href="${a.getAttribute('href')}"${cur?' aria-current="page"':''}>${ico?ico.outerHTML:''}<span>${label(a).replace(/[<>&]/g,'')}</span></a>`;}).join('');
 const extra=[...doc.querySelectorAll('.side-bottom .fb-side')].map(b=>{const ico=b.querySelector('svg');const attrs=b.hasAttribute('data-fb-open')?' data-fb-open':b.dataset.nw?` data-nw="${b.dataset.nw}"`:'';
  return `<button type="button" class="mm-tile"${attrs}>${ico?ico.outerHTML:''}<span>${label(b).replace(/[<>&]/g,'')}</span></button>`;}).join('');
 const glassy=/^(dypt|minimal|glass|jul-glass|jul-ror|jul-landsby|liquid|jul-liquid)$/.test(html.dataset.tema||''),jul=/^jul-(glass|ror|landsby|liquid)$/.test(html.dataset.tema||'');
 const julBtn=glassy&&root.RorkassaTema?`<button type="button" class="mm-tile mm-jul${jul?' is-current':''}" data-mm-jul aria-pressed="${jul}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v20M4.5 6.5l15 11M19.5 6.5l-15 11"/><path d="m9.5 3.5 2.5 2 2.5-2M9.5 20.5l2.5-2 2.5 2"/></svg><span>Julepynt ${jul?'på':'av'}</span></button>`:'';
 sheet.innerHTML=`<div class="mm-head"><h2 id="mm-title">Mer</h2><button class="btn sm" type="button" data-mm-close>Lukk</button></div><nav class="mm-grid" aria-label="Flere sider">${items}${extra}${julBtn}</nav>`;
 const jb=sheet.querySelector('[data-mm-jul]');if(jb)jb.addEventListener('click',()=>{(root.RorkassaJul?root.RorkassaJul.toggle():root.RorkassaTema.apply(html.dataset.tema==='jul-glass'?'glass':'jul-glass'));sheet.close();});
 sheet.querySelector('[data-mm-close]').addEventListener('click',()=>sheet.close());
 try{sheet.showModal();}catch(e){sheet.setAttribute('open','');}
 more.setAttribute('aria-expanded','true');
}
function start(){
 mount();
 const tabs=doc.querySelector('.tabs');
 if(tabs)new MutationObserver(()=>{if(more&&!more.isConnected)mount();else sync();}).observe(tabs,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-current']});
 (mq.addEventListener?mq.addEventListener('change',sync):mq.addListener(sync));
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
