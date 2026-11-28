/* Rørkassa 8.8 – tilbakemelding og vurdering.
   Knapp nederst på hver side og i sidemenyen, et skjema med stjerner, «hva bør legges til»
   og et lite, vennlig spørsmål etter at noen har brukt Rørkassa noen dager.
   Sendes til Supabase (rk_send_feedback). Admin ser alt under Innstillinger og får push-varsel.
   Uten nett lagres tilbakemeldingen på enheten og sendes neste gang. */
(function(root){
'use strict';
const VERSION='9.7';
const META='rorkassa.feedbackMeta.v1',QUEUE='rorkassa.feedbackQueue.v1';
const IDEAS=['Flere kalkulatorer','Flere leverandører','Priser fra grossist','Bedre bildesøk','App i App Store','Mer i fagguiden','Mer om sprinkler','Deling av jobber med kolleger'];
const LABELS=['Dårlig','Kan bli bedre','Grei','Bra','Kjempebra'];
const doc=root.document;
const rd=k=>{try{return JSON.parse(localStorage.getItem(k)||'null');}catch(e){return null;}};
const wr=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v));}catch(e){}};
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const auth=()=>root.RorkassaAuth||null;
const cfg=()=>root.RORKASSA_AUTH||{};
const today=()=>new Date().toLocaleDateString('sv-SE');
const DAY=864e5;

/* ---------- Senderen ---------- */
async function rawSend(p){
 const a=auth();
 if(a&&typeof a.sendFeedback==='function')return a.sendFeedback(p);
 const c=cfg();if(!c.url||!c.key)throw Error('offline');
 const res=await fetch(c.url.replace(/\/$/,'')+'/rest/v1/rpc/rk_send_feedback',{method:'POST',headers:{'Content-Type':'application/json',apikey:c.key},
  body:JSON.stringify({p_rating:p.rating||null,p_message:p.message||null,p_wish:p.wish||null,p_name:p.name||null,p_contact:p.contact||null,p_guest:null,p_version:VERSION})});
 const out=await res.json().catch(()=>null);
 if(!res.ok)throw Error(out&&out.message||'offline');
 return out;
}
async function flushQueue(){
 const q=rd(QUEUE);if(!Array.isArray(q)||!q.length||!navigator.onLine)return;
 const left=[];
 for(const p of q){try{const r=await rawSend(p);if(r!=='ok'&&r!=='invalid'&&r!=='busy')left.push(p);}catch(e){left.push(p);}}
 wr(QUEUE,left.length?left.slice(-10):null);
}

/* ---------- Skjemaet ---------- */
let dlg=null,state={rating:0,busy:false};
function nameGuess(){const a=auth();if(!a)return '';const u=a.user&&a.user();return (u&&(u.name||''))||(a.guestName&&a.guestName())||'';}
function build(){
 dlg=doc.createElement('dialog');dlg.className='fb-dialog';dlg.setAttribute('aria-labelledby','fb-title');
 dlg.innerHTML=`<form class="fb-form" novalidate>
 <div class="fb-head"><div><p class="eyebrow">TILBAKEMELDING</p><h2 id="fb-title">Hva synes du om Rørkassa?</h2></div><button class="btn sm" type="button" data-fb="close">Lukk</button></div>
 <p class="hint">Torbjørn og Magnus leser alt. Si rett ut hva som er bra, hva som irriterer, og hva du savner – det er sånn Rørkassa blir bedre.</p>
 <fieldset class="fb-stars"><legend>Din vurdering</legend><div class="fb-star-row" role="radiogroup" aria-label="Vurdering fra 1 til 5">${[1,2,3,4,5].map(n=>`<button type="button" class="fb-star" role="radio" aria-checked="false" data-fb-star="${n}" aria-label="${n} av 5 – ${LABELS[n-1]}">★</button>`).join('')}</div><span class="fb-star-label" aria-live="polite">Trykk på en stjerne</span></fieldset>
 <div class="field"><label for="fb-msg">Hva er bra, og hva kan bli bedre?</label><textarea id="fb-msg" name="message" rows="3" maxlength="2000" placeholder="F.eks. «Søket er raskt, men jeg finner ikke …»"></textarea></div>
 <div class="field"><label for="fb-wish">Hva bør vi legge til?</label><div class="fb-ideas" aria-label="Forslag du kan trykke på">${IDEAS.map(i=>`<button type="button" class="fb-idea" data-fb-idea="${esc(i)}" aria-pressed="false">${esc(i)}</button>`).join('')}</div><textarea id="fb-wish" name="wish" rows="2" maxlength="2000" placeholder="Kalkulator, leverandør, funksjon – alt er lov å ønske seg"></textarea></div>
 <div class="g2"><div class="field"><label for="fb-name">Navn <span class="u">(valgfritt)</span></label><input id="fb-name" name="name" maxlength="80" autocomplete="name"></div><div class="field"><label for="fb-contact">E-post eller mobil <span class="u">(hvis du vil ha svar)</span></label><input id="fb-contact" name="contact" maxlength="160" autocomplete="email" inputmode="email"></div></div>
 <p class="fb-status" role="status" aria-live="polite"></p>
 <div class="actions"><button class="btn primary" type="submit">Send tilbakemelding</button><button class="btn ghost" type="button" data-fb="close">Avbryt</button></div>
 </form>
 <div class="fb-thanks" hidden><p class="fb-big" aria-hidden="true">🙌</p><h2>Tusen takk!</h2><p>Tilbakemeldingen er sendt til Torbjørn og Magnus.</p><button class="btn primary" type="button" data-fb="close">Lukk</button></div>`;
 doc.body.appendChild(dlg);
 dlg.addEventListener('click',onClick);
 dlg.querySelector('form').addEventListener('submit',onSubmit);
 dlg.addEventListener('click',e=>{if(e.target===dlg)close();});
 dlg.addEventListener('keydown',e=>{
  const s=e.target.closest&&e.target.closest('[data-fb-star]');if(!s)return;
  if(e.key==='ArrowRight'||e.key==='ArrowUp'){e.preventDefault();setRating(Math.min(5,(state.rating||0)+1),true);}
  if(e.key==='ArrowLeft'||e.key==='ArrowDown'){e.preventDefault();setRating(Math.max(1,(state.rating||2)-1),true);}
 });
}
function setRating(n,focus){
 state.rating=n;
 dlg.querySelectorAll('[data-fb-star]').forEach(b=>{const v=+b.dataset.fbStar;b.classList.toggle('on',v<=n);b.setAttribute('aria-checked',String(v===n));b.tabIndex=(v===(n||1))?0:-1;if(focus&&v===n)b.focus();});
 dlg.querySelector('.fb-star-label').textContent=n?LABELS[n-1]:'Trykk på en stjerne';
}
function onClick(e){
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.fb==='close'){close();return;}
 if(b.dataset.fbStar){setRating(+b.dataset.fbStar);return;}
 if(b.dataset.fbIdea){
  const t=dlg.querySelector('#fb-wish'),idea=b.dataset.fbIdea;
  const parts=t.value.split(/\s*,\s*/).filter(Boolean);
  const has=parts.some(p=>p.toLowerCase()===idea.toLowerCase());
  t.value=(has?parts.filter(p=>p.toLowerCase()!==idea.toLowerCase()):[...parts,idea]).join(', ');
  b.setAttribute('aria-pressed',String(!has));b.classList.toggle('on',!has);
 }
}
function status(t,bad){const el=dlg.querySelector('.fb-status');el.textContent=t||'';el.classList.toggle('bad',!!bad);}
async function onSubmit(e){
 e.preventDefault();if(state.busy)return;
 const f=e.target;
 const p={rating:state.rating||null,message:f.message.value.trim(),wish:f.wish.value.trim(),name:f.name.value.trim(),contact:f.contact.value.trim(),version:VERSION};
 if(!p.rating&&p.message.length<3&&p.wish.length<3){status('Gi en stjerne eller skriv noen ord først.',true);return;}
 state.busy=true;const btn=f.querySelector('[type=submit]');btn.disabled=true;status('Sender …');
 let ok=false,queued=false;
 try{
  const r=await rawSend(p);
  if(r==='ok')ok=true;
  else if(r==='busy'){status('Du har sendt mange tilbakemeldinger i dag. Prøv igjen i morgen.',true);}
  else if(r==='invalid'){status('Gi en stjerne eller skriv noen ord først.',true);}
  else throw Error('offline');
 }catch(err){
  const q=rd(QUEUE)||[];q.push(p);wr(QUEUE,q.slice(-10));queued=true;ok=true;
 }
 state.busy=false;btn.disabled=false;
 if(!ok)return;
 const m=rd(META)||{};m.state='sent';m.at=Date.now();wr(META,m);
 hideNudge();
 const th=dlg.querySelector('.fb-thanks');
 th.querySelector('p:not(.fb-big)').textContent=queued?'Du er visst uten nett. Tilbakemeldingen er lagret og sendes automatisk neste gang du åpner Rørkassa.':'Tilbakemeldingen er sendt til Torbjørn og Magnus.';
 f.hidden=true;th.hidden=false;th.querySelector('button').focus();
}
function open(){
 if(!dlg)build();
 const f=dlg.querySelector('form'),th=dlg.querySelector('.fb-thanks');
 f.reset();f.hidden=false;th.hidden=true;status('');setRating(0);
 dlg.querySelectorAll('[data-fb-idea]').forEach(b=>{b.classList.remove('on');b.setAttribute('aria-pressed','false');});
 f.name.value=nameGuess();
 hideNudge();
 try{dlg.showModal();}catch(err){dlg.setAttribute('open','');}
 setTimeout(()=>{const s=dlg.querySelector('[data-fb-star="1"]');if(s)s.focus();},30);
}
function close(){if(dlg&&dlg.open){try{dlg.close();}catch(e){dlg.removeAttribute('open');}}}

/* ---------- Knapper på siden ---------- */
const STAR='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/></svg>';
function addButtons(){
 const foot=doc.querySelector('.crew-footer');
 if(foot&&!foot.querySelector('.fb-foot')){
  const box=doc.createElement('div');box.className='fb-foot';
  box.innerHTML=`<p><b>Hva synes du om Rørkassa?</b> Gi en vurdering og fortell hva vi bør legge til.</p><button class="btn primary sm" type="button" data-fb-open>${STAR} Gi tilbakemelding</button>`;
  foot.appendChild(box);
 }
 const side=doc.querySelector('.side-bottom');
 if(side&&!side.querySelector('.fb-side')){
  const b=doc.createElement('button');b.type='button';b.className='fb-side';b.setAttribute('data-fb-open','');
  b.innerHTML=`${STAR}<span>Gi tilbakemelding</span>`;side.insertBefore(b,side.firstChild);
 }
}
doc.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-fb-open]');if(b){e.preventDefault();open();}});

/* ---------- Et vennlig spørsmål etter noen dagers bruk ---------- */
let nudgeEl=null;
function countDay(){const m=rd(META)||{};const d=today();m.days=Array.isArray(m.days)?m.days:[];if(!m.days.includes(d)){m.days.push(d);m.days=m.days.slice(-30);}wr(META,m);return m;}
function nudgeDue(m){
 if((m.days||[]).length<3)return false;
 if(m.state==='never')return false;
 if(m.state==='sent')return Date.now()-(m.at||0)>120*DAY;
 if(m.state==='later')return Date.now()-(m.at||0)>21*DAY;
 return true;
}
function hideNudge(){if(nudgeEl){nudgeEl.remove();nudgeEl=null;}}
function showNudge(){
 const a=auth();if(a&&a.isLocked&&a.isLocked())return;
 if(nudgeEl||(dlg&&dlg.open)||doc.querySelector('dialog[open]'))return;
 nudgeEl=doc.createElement('aside');nudgeEl.className='fb-nudge';nudgeEl.setAttribute('aria-label','Tilbakemelding');
 nudgeEl.innerHTML=`<div class="fb-nudge-ico">${STAR}</div><div><b>Bruker du Rørkassa i jobben?</b><p>Fortell oss hva du synes – og hva vi bør legge til. Det tar et halvt minutt.</p><div class="actions"><button class="btn primary sm" type="button" data-fb-open>Gi tilbakemelding</button><button class="btn ghost sm" type="button" data-fb-later>Senere</button><button class="btn ghost sm" type="button" data-fb-never>Ikke spør igjen</button></div></div>`;
 nudgeEl.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  const m=rd(META)||{};
  if(b.hasAttribute('data-fb-later')){m.state='later';m.at=Date.now();wr(META,m);hideNudge();}
  if(b.hasAttribute('data-fb-never')){m.state='never';m.at=Date.now();wr(META,m);hideNudge();}
 });
 doc.body.appendChild(nudgeEl);
}

/* ---------- Lenke: rorkassa.net/#tilbakemelding ---------- */
function checkHash(){if(location.hash==='#tilbakemelding'){try{history.replaceState(null,'',location.pathname+location.search+'#sok');root.dispatchEvent(new HashChangeEvent('hashchange'));}catch(e){}open();}}

function start(){
 addButtons();
 setTimeout(addButtons,1500);
 const m=countDay();
 if(nudgeDue(m))setTimeout(showNudge,25000);
 flushQueue();
 root.addEventListener('online',flushQueue);
 root.addEventListener('hashchange',checkHash);
 checkHash();
}
root.RorkassaFeedback={open,close};
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',start);else start();
})(globalThis);
