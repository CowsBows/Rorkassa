/* Rørkassa 9.9.29 – små rettinger etter Apples retningslinjer, i alle temaer.
   Gir skjemafelt riktig tastatur og autofyll når de mangler det:
   søkefelt får «Søk»-tast og ikke autofyll, tallfelt får talltastatur,
   e-post og telefon får riktig tastatur og autofyll. */
(function(){
'use strict';
const doc=document;
const NUM=/(antall|pris|kr\b|mm\b|lengde|bredde|høyde|dybde|tall|prosent|%|timer?\b|minutt|meter|liter|dimensjon|fall|trykk|bar\b|kw\b|grader|°)/i;
function hint(e){return ((e.placeholder||'')+' '+(e.name||'')+' '+(e.id||'')+' '+(e.getAttribute('aria-label')||'')+' '+((e.labels&&e.labels[0]&&e.labels[0].textContent)||'')).toLowerCase();}
function fix(e){
 if(e.dataset.higOk)return;e.dataset.higOk='1';
 const t=(e.getAttribute('type')||'text').toLowerCase(),h=hint(e);
 if(t==='search'||/søk|sok\b|finn|search/.test(h)){
  if(!e.getAttribute('autocomplete'))e.setAttribute('autocomplete','off');
  if(!e.getAttribute('enterkeyhint'))e.setAttribute('enterkeyhint','search');
  if(!e.getAttribute('autocapitalize'))e.setAttribute('autocapitalize','off');
  return;
 }
 if(t==='email'||/e-?post|email/.test(h)){if(!e.getAttribute('autocomplete'))e.setAttribute('autocomplete','email');if(!e.getAttribute('inputmode'))e.setAttribute('inputmode','email');return;}
 if(t==='tel'||/telefon|mobil|tlf/.test(h)){if(!e.getAttribute('autocomplete'))e.setAttribute('autocomplete','tel');if(!e.getAttribute('inputmode'))e.setAttribute('inputmode','tel');return;}
 if(/engangskode|kode fra e-?post|one-time/.test(h)){e.setAttribute('autocomplete','one-time-code');if(!e.getAttribute('inputmode'))e.setAttribute('inputmode','numeric');return;}
 if(t==='number'||(t==='text'&&NUM.test(h))){if(!e.getAttribute('inputmode'))e.setAttribute('inputmode','decimal');if(!e.getAttribute('autocomplete'))e.setAttribute('autocomplete','off');return;}
 if(t==='time'||t==='date'||t==='datetime-local'){if(!e.getAttribute('autocomplete'))e.setAttribute('autocomplete','off');return;}
 if(/navn|name/.test(h)&&!/jobb|prosjekt|kunde|notat|del\b|vare/.test(h)){if(!e.getAttribute('autocomplete'))e.setAttribute('autocomplete','name');return;}
 if(!e.getAttribute('autocomplete'))e.setAttribute('autocomplete','off');
}
function scan(root){(root.querySelectorAll?root:doc).querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([data-hig-ok]),textarea:not([data-hig-ok])').forEach(fix);}
/* Små trykkbare figurer i SVG (julelandsbyen i Koselig jul): usynlig større trykkflate */
function svgHit(){
 doc.querySelectorAll('svg [role="button"]:not([data-hig-hit])').forEach(g=>{
  const r=g.getBoundingClientRect();if(!r.width||!r.height)return;
  if(r.width>=44&&r.height>=44)return;
  const m=g.getScreenCTM&&g.getScreenCTM();if(!m)return;g.dataset.higHit='1';const k=Math.hypot(m.a,m.b)||1;
  let bb;try{bb=g.getBBox();}catch(e){return;}
  const w=Math.max(bb.width,44/k),h=Math.max(bb.height,44/k);
  const rc=doc.createElementNS('http://www.w3.org/2000/svg','rect');
  rc.setAttribute('x',bb.x+bb.width/2-w/2);rc.setAttribute('y',bb.y+bb.height/2-h/2);rc.setAttribute('width',w);rc.setAttribute('height',h);
  rc.setAttribute('fill','transparent');rc.setAttribute('pointer-events','all');rc.setAttribute('aria-hidden','true');
  g.insertBefore(rc,g.firstChild);
 });
}
let q=0;
function boot(){
 scan(doc);setTimeout(svgHit,600);addEventListener('resize',()=>setTimeout(svgHit,200));
 new MutationObserver(()=>{if(q)return;q=requestAnimationFrame(()=>{q=0;scan(doc);svgHit();});}).observe(doc.body,{childList:true,subtree:true});
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
