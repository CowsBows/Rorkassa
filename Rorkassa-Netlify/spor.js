/* Spør Rørkassa (versjon 9.9.15).
   Still fagspørsmål med tekst, tale eller bilde. Svaret kommer fra Supabase-funksjonen «spor»,
   som bruker en AI (Claude) med Rørkassas fagbase (TEK17, Våtromsnormen, kommunale tekniske
   bestemmelser, Rørhåndboka 2026 og hele Fagguiden). Den kan også søke på nettet.
   Har brukeren lagt inn sin egen Rørhåndbok-PDF i Fagguiden, søkes den på telefonen, og de beste
   utdragene sendes med spørsmålet. Samtalene lagres bare på denne enheten.
   Krever innlogging, fordi hvert svar koster penger. */
(function(root){
'use strict';
const doc=document;
const KEY='rorkassa.spor.v1',OPT='rorkassa.sporValg.v1';
const MAX_CONVS=30,MAX_MSGS=40,MAX_IMG=3,MAX_SIDE=1280,THUMB=360,SEND_TURNS=24;

/* ---------- Hjelpere ---------- */
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const $=id=>doc.getElementById(id);
const Auth=()=>root.RorkassaAuth;
const loggedIn=()=>!!(Auth()&&Auth().enabled&&Auth().isLoggedIn&&Auth().isLoggedIn());
const ICON={
 chat:'<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5z"/><path d="M8.5 8.5h7M8.5 11.5h4.5"/>',
 camera:'<path d="M4 8h3l1.6-2.4A1.5 1.5 0 0 1 9.9 5h4.2a1.5 1.5 0 0 1 1.3.6L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/>',
 send:'<path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/>',
 stop:'<rect x="7" y="7" width="10" height="10" rx="2"/>',
 mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
 x:'<path d="M6 6l12 12M18 6 6 18"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
 note:'<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h6M9 16h4"/>',
 globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/>',
 book:'<path d="M12 5c-3-2-7-2-10-1v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1Zm0 0v15"/>',
 history:'<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3 4v4.5h4.5M12 7.5V12l3 2"/>',
 trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
 user:'<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
 retry:'<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3"/><path d="M18 3v4h-4M6 21v-4h4"/>'
};
const ic=(n,cls='ico')=>`<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]||''}</svg>`;

const SUGGEST=[
 'Hvilket fall må det være i dusjsonen?',
 'Hvor må jeg ha automatisk lekkasjestopper?',
 'Hvilken temperatur skal berederen stå på, og hvorfor?',
 'Minste dimensjon på avløp til vegghengt WC?',
 'Hvordan trykkprøver jeg et nytt rør-i-rør-anlegg?',
 'Hva sier reglene om tilbakestrømningssikring på en slangekran?',
 'Når trengs reduksjonsventil?',
 'Lag materialliste for å flytte en servant 1 meter med rør-i-rør 15 mm'
];

/* ---------- Lagring (bare på enheten) ---------- */
function load(){
 try{const d=JSON.parse(localStorage.getItem(KEY)||'null');if(d&&Array.isArray(d.convs))return {convs:d.convs.filter(c=>c&&c.id&&Array.isArray(c.msgs)).slice(0,MAX_CONVS),current:d.current||''};}catch(e){}
 return {convs:[],current:''};
}
const D=load();
const opts=(()=>{try{return Object.assign({web:true,book:true},JSON.parse(localStorage.getItem(OPT)||'{}'));}catch(e){return {web:true,book:true};}})();
function saveOpts(){try{localStorage.setItem(OPT,JSON.stringify(opts));}catch(e){}}
let saveT;
function save(){clearTimeout(saveT);saveT=setTimeout(saveNow,300);}
function saveNow(){
 clearTimeout(saveT);
 D.convs.sort((a,b)=>(b.updated||0)-(a.updated||0));D.convs=D.convs.slice(0,MAX_CONVS);
 const plain=()=>JSON.stringify({convs:D.convs.map(c=>({...c,msgs:c.msgs.filter(m=>!m.streaming).map(m=>({...m,images:undefined,thumbs:m.thumbs}))})),current:D.current});
 try{localStorage.setItem(KEY,plain());return;}catch(e){}
 // Full lagring: fjern småbildene i eldre samtaler og prøv igjen.
 for(let i=D.convs.length-1;i>=0;i--){D.convs[i].msgs.forEach(m=>{if(m.thumbs)m.thumbs=m.thumbs.length;});try{localStorage.setItem(KEY,plain());return;}catch(e){}}
 try{D.convs=D.convs.slice(0,5);localStorage.setItem(KEY,plain());}catch(e){}
}
addEventListener('pagehide',saveNow);
const conv=()=>D.convs.find(c=>c.id===D.current)||null;
function newConv(){const c={id:newId(),title:'',created:Date.now(),updated:Date.now(),msgs:[]};D.convs.unshift(c);D.current=c.id;save();return c;}
const fullImages=new Map(); // meldings-id → bilder i full størrelse (bare i minnet)

/* ---------- Tilstand ---------- */
const S={consent:false,draft:'',images:[],busy:false,ctrl:null,error:'',errCode:'',history:false,listening:false,status:'',confirmClear:false};
let app=null;

/* ---------- Bilder ---------- */
function loadImage(file){return new Promise((res,rej)=>{const url=URL.createObjectURL(file),img=new Image();img.onload=()=>res({img,url});img.onerror=()=>{URL.revokeObjectURL(url);rej(Error('Bildet kunne ikke åpnes.'));};img.src=url;});}
function draw(img,side,q){
 const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height,k=Math.min(1,side/Math.max(w,h)),cw=Math.max(1,Math.round(w*k)),ch=Math.max(1,Math.round(h*k));
 const c=doc.createElement('canvas');c.width=cw;c.height=ch;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,cw,ch);g.drawImage(img,0,0,cw,ch);
 return c.toDataURL('image/jpeg',q).split(',')[1]||'';
}
async function prepare(file){
 if(!file||!/^image\//.test(file.type||'image/'))throw Error('Velg et bilde.');
 const {img,url}=await loadImage(file);
 try{const data=draw(img,MAX_SIDE,.82),thumb=draw(img,THUMB,.7);if(!data)throw Error('Bildet kunne ikke gjøres klart.');return {id:newId(),data,type:'image/jpeg',thumb};}
 finally{URL.revokeObjectURL(url);}
}
async function thumbFromData(b64){
 return new Promise(res=>{const img=new Image();img.onload=()=>res(draw(img,THUMB,.7));img.onerror=()=>res('');img.src='data:image/jpeg;base64,'+b64;});
}

/* ---------- Tekst: enkel og trygg markdown ---------- */
function splitAnswer(text){
 const searches=[],lines=[];
 for(const l of String(text||'').split('\n')){const m=l.match(/^\s*\**\s*SØK\s*:\s*\**\s*(.+?)\s*\**\s*$/i);if(m){const q=m[1].replace(/[«»"]/g,'').trim();if(q&&searches.length<3&&!searches.includes(q))searches.push(q.slice(0,60));}else lines.push(l);}
 return {body:lines.join('\n').replace(/\n{3,}/g,'\n\n').trim(),searches};
}
function inline(s){
 s=esc(s);
 s=s.replace(/`([^`]+)`/g,'<code>$1</code>');
 s=s.replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>');
 s=s.replace(/(^|[\s(])\*([^*\s][^*]*?)\*(?=[\s).,:;!?]|$)/g,'$1<i>$2</i>');
 s=s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,(m,t,u)=>`<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`);
 s=s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,])/g,(m,p,u)=>`${p}<a href="${u}" target="_blank" rel="noopener noreferrer">${u.replace(/^https?:\/\/(www\.)?/,'').slice(0,48)}</a>`);
 return s;
}
function md(text){
 const out=[];let list=null,para=[];
 const flushP=()=>{if(para.length){out.push(`<p>${para.map(inline).join('<br>')}</p>`);para=[];}};
 const flushL=()=>{if(list){out.push(`<${list.t}>${list.items.map(i=>`<li>${inline(i)}</li>`).join('')}</${list.t}>`);list=null;}};
 for(const raw of String(text||'').split('\n')){
  const l=raw.replace(/\s+$/,'');
  let m;
  if(!l.trim()){flushP();flushL();continue;}
  if((m=l.match(/^\s*#{1,4}\s+(.+)/))){flushP();flushL();out.push(`<h4>${inline(m[1].replace(/\*\*/g,''))}</h4>`);continue;}
  if((m=l.match(/^\s*[-*•]\s+(.+)/))){flushP();if(!list||list.t!=='ul'){flushL();list={t:'ul',items:[]};}list.items.push(m[1]);continue;}
  if((m=l.match(/^\s*\d+[.)]\s+(.+)/))){flushP();if(!list||list.t!=='ol'){flushL();list={t:'ol',items:[]};}list.items.push(m[1]);continue;}
  if(/^\s*(---|\*\*\*)\s*$/.test(l)){flushP();flushL();continue;}
  if(/^\s*\|.*\|\s*$/.test(l)){flushL();if(!/^\s*\|[\s:|-]+\|\s*$/.test(l))para.push(l.replace(/^\s*\||\|\s*$/g,'').split('|').map(x=>x.trim()).join(' · '));continue;}
  flushL();para.push(l);
 }
 flushP();flushL();return out.join('');
}
const plainText=t=>splitAnswer(t).body.replace(/\*\*/g,'').replace(/^#{1,4}\s+/gm,'');

/* ---------- Visning ---------- */
function headerHTML(c){
 return `<div class="spor-head">
  <div class="spor-title">${ic('chat')}<div><h1>Spør Rørkassa</h1><p>Fagspørsmål, regler og bilder. Svarene bygger på TEK17, Våtromsnormen, tekniske bestemmelser, Rørhåndboka og Fagguiden.</p></div></div>
  <div class="spor-head-actions">
   <button type="button" class="spor-ghost" data-spor="history" aria-pressed="${S.history}">${ic('history')}<span>Tidligere</span></button>
   ${c&&c.msgs.length?`<button type="button" class="spor-ghost" data-spor="new">${ic('plus')}<span>Ny samtale</span></button>`:''}
  </div>
 </div>`;
}
function historyHTML(){
 if(!S.history)return '';
 const list=D.convs.filter(c=>c.msgs.length);
 return `<div class="spor-history">
  ${list.length?`<ul>${list.map(c=>`<li><button type="button" class="spor-hist-item${c.id===D.current?' is-on':''}" data-spor="open" data-id="${esc(c.id)}"><b>${esc(c.title||'Samtale')}</b><small>${new Date(c.updated).toLocaleDateString('nb-NO',{day:'numeric',month:'short'})} · ${c.msgs.filter(m=>m.role==='user').length} spørsmål</small></button><button type="button" class="spor-icon" data-spor="del" data-id="${esc(c.id)}" aria-label="Slett samtalen">${ic('trash')}</button></li>`).join('')}</ul>`:'<p class="spor-muted">Ingen tidligere samtaler ennå.</p>'}
  ${list.length?(S.confirmClear?`<p class="spor-confirm">Slette alle samtalene på denne enheten? <button type="button" class="spor-link danger" data-spor="clear-yes">Slett alle</button> <button type="button" class="spor-link" data-spor="clear-no">Avbryt</button></p>`:`<button type="button" class="spor-link" data-spor="clear">Slett alle samtaler</button>`):''}
 </div>`;
}
function emptyHTML(){
 return `<div class="spor-empty">
  <p class="spor-lead">Spør om alt i rørfaget: krav, fall, dimensjoner, feilsøking, montering eller hva en del heter. Ta gjerne bilde.</p>
  <div class="spor-suggest">${SUGGEST.map(q=>`<button type="button" data-spor="suggest" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
 </div>`;
}
function userHTML(m){
 const n=Array.isArray(m.thumbs)?m.thumbs:[],extra=typeof m.thumbs==='number'?m.thumbs:0;
 return `<div class="spor-msg is-user" data-mid="${esc(m.id)}">
  ${n.length||extra?`<div class="spor-thumbs">${n.map(t=>t?`<img src="data:image/jpeg;base64,${t}" alt="Bilde du sendte">`:'').join('')}${extra?`<span class="spor-thumb-gone">${ic('camera')} ${extra}</span>`:''}</div>`:''}
  ${m.text?`<p>${esc(m.text).replace(/\n/g,'<br>')}</p>`:''}
 </div>`;
}
function botInner(m){
 const {body,searches}=splitAnswer(m.text);
 const status=m.streaming?(m.status||'Tenker …'):'';
 const src=(m.sources&&m.sources.length?m.sources:(m.results||[])).slice(0,5);
 return `${m.searched&&m.searched.length?`<p class="spor-searched">${ic('globe')} Søkte på nettet: ${m.searched.map(q=>`«${esc(q)}»`).join(', ')}</p>`:''}
  ${m.book?`<p class="spor-searched">${ic('book')} Brukte ${m.book} ${m.book===1?'side':'sider'} fra din Rørhåndbok</p>`:''}
  <div class="spor-answer">${body?md(body):''}${m.streaming?`<span class="spor-typing" aria-hidden="true"><i></i><i></i><i></i></span>`:''}</div>
  ${status&&!body?`<p class="spor-status">${esc(status)}</p>`:status&&m.status?`<p class="spor-status">${esc(m.status)}</p>`:''}
  ${m.error?`<div class="spor-err"><p>${esc(m.error)}</p><button type="button" class="spor-link" data-spor="retry">${ic('retry')} Prøv igjen</button></div>`:''}
  ${!m.streaming&&searches.length?`<div class="spor-buy"><span>Søk hos grossistene</span>${searches.map(q=>`<button type="button" data-spor="search" data-q="${esc(q)}">${ic('search')}${esc(q)}</button>`).join('')}</div>`:''}
  ${!m.streaming&&src.length?`<details class="spor-src"><summary>Kilder fra nettet (${src.length})</summary><ul>${src.map(s=>`<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.title||s.url)}</a><small>${esc(String(s.url).replace(/^https?:\/\/(www\.)?/,'').split('/')[0])}</small></li>`).join('')}</ul></details>`:''}
  ${!m.streaming&&body?`<div class="spor-acts"><button type="button" data-spor="copy" data-mid="${esc(m.id)}">${ic('copy')}Kopier</button>${root.RorkassaNotater&&root.RorkassaNotater.addNote?`<button type="button" data-spor="note" data-mid="${esc(m.id)}">${ic('note')}Lagre som notat</button>`:''}</div>`:''}`;
}
function botHTML(m){return `<div class="spor-msg is-bot" data-mid="${esc(m.id)}" aria-live="${m.streaming?'polite':'off'}">${botInner(m)}</div>`;}
function loginHTML(){
 if(loggedIn())return '';
 const on=!!(Auth()&&Auth().enabled);
 return `<div class="spor-login">${ic('user')}<div><b>Logg inn for å spørre</b><p>Hvert svar koster litt å lage, så Spør Rørkassa krever en gratis konto.${on?'':' Innlogging er ikke slått på.'}</p>${on?`<div class="spor-login-btns"><button type="button" class="btn sm" data-spor="login">Logg inn</button><button type="button" class="spor-link" data-spor="signup">Lag konto</button></div>`:''}</div></div>`;
}
function composerHTML(){
 const sr=!!(root.SpeechRecognition||root.webkitSpeechRecognition);
 if(S.consent)return `<div class="spor-compose spor-consent" data-spor-form role="dialog" aria-labelledby="spor-consent-h">
  <b id="spor-consent-h">Før du spør</b>
  <p>Spørsmålet ditt og eventuelle bilder sendes til AI-tjenesten Claude fra Anthropic, via Rørkassas server, for å lage svaret. Det lagres ikke hos Rørkassa eller brukes til å trene AI-en. Ikke send personopplysninger om kunder.</p>
  <div class="spor-consent-btns"><button type="button" class="btn primary" data-spor="consent-yes">Greit, send spørsmålet</button><button type="button" class="spor-link" data-spor="consent-no">Avbryt</button></div>
 </div>`;
 return `<form class="spor-compose" data-spor-form>
  ${S.images.length?`<div class="spor-pending">${S.images.map(im=>`<span><img src="data:image/jpeg;base64,${im.thumb}" alt=""><button type="button" data-spor="unimg" data-id="${esc(im.id)}" aria-label="Fjern bildet">${ic('x')}</button></span>`).join('')}</div>`:''}
  <div class="spor-row">
   <label class="spor-icon spor-cam" title="Ta eller velg bilde" aria-label="Legg ved bilde">${ic('camera')}<input id="spor-file" type="file" accept="image/*" multiple hidden ${S.busy||S.images.length>=MAX_IMG?'disabled':''}></label>
   <textarea id="spor-input" rows="1" maxlength="4000" placeholder="${S.images.length?'Hva lurer du på med bildet?':'Spør om faget …'}" enterkeyhint="send" aria-label="Spørsmålet ditt">${esc(S.draft)}</textarea>
   ${sr?`<button type="button" class="spor-icon${S.listening?' is-live':''}" data-spor="mic" aria-label="${S.listening?'Stopp diktering':'Snakk inn spørsmålet'}" aria-pressed="${S.listening}">${ic('mic')}</button>`:''}
   ${S.busy?`<button type="button" class="spor-send is-stop" data-spor="stop" aria-label="Stopp svaret">${ic('stop')}</button>`:`<button type="submit" class="spor-send" aria-label="Send">${ic('send')}</button>`}
  </div>
  <div class="spor-opts">
   <label><input type="checkbox" data-spor-opt="web" ${opts.web?'checked':''}> ${ic('globe')}Søk på nettet ved behov</label>
   <label data-spor-booklabel hidden><input type="checkbox" data-spor-opt="book" ${opts.book?'checked':''}> ${ic('book')}Bruk min Rørhåndbok</label>
  </div>
  ${S.error?`<p class="spor-form-err">${esc(S.error)}</p>`:''}
 </form>`;
}
function html(){
 const c=conv();
 return `<section class="stack first spor-root" id="spor-root">
  ${headerHTML(c)}${historyHTML()}
  ${loginHTML()}
  <div class="spor-thread" id="spor-thread">${c&&c.msgs.length?c.msgs.map(m=>m.role==='user'?userHTML(m):botHTML(m)).join(''):emptyHTML()}</div>
  ${composerHTML()}
  <p class="spor-fine">AI kan ta feil. Sjekk viktige krav i kilden og følg produsentens monteringsanvisning. Samtalene lagres bare på denne enheten. Bilder og spørsmål sendes til en AI-tjeneste (Anthropic) via Rørkassas server og lagres ikke der.</p>
 </section>`;
}
function fit(){const t=$('spor-input');if(!t)return;t.style.height='auto';t.style.height=Math.min(t.scrollHeight,180)+'px';}
async function mount(){
 fit();
 const lbl=doc.querySelector('[data-spor-booklabel]');
 if(lbl&&root.RorkassaHandbook&&root.RorkassaHandbook.hasBook){try{if(await root.RorkassaHandbook.hasBook())lbl.hidden=false;}catch(e){}}
}
function isHere(){return !!$('spor-root');}
function paint(keepScroll){
 if(!isHere()){app&&app.refresh&&app.refresh();return;}
 const t=$('spor-input'),focused=doc.activeElement===t,pos=t?t.selectionStart:0;
 const y=scrollY;
 $('view').innerHTML=html();mount();
 if(keepScroll)scrollTo(0,y);
 const n=$('spor-input');if(n&&focused){n.focus();try{n.setSelectionRange(pos,pos);}catch(e){}}
}
let rafId=0;
function paintMsg(m){
 cancelAnimationFrame(rafId);
 rafId=requestAnimationFrame(()=>{
  const el=doc.querySelector(`.spor-msg[data-mid="${CSS.escape(m.id)}"]`);if(!el)return;
  el.innerHTML=botInner(m);el.setAttribute('aria-live',m.streaming?'polite':'off');
 });
}
function scrollToEnd(smooth){
 // Viser det siste spørsmålet øverst, så svaret kan leses ovenfra mens det kommer.
 const all=doc.querySelectorAll('.spor-msg.is-user'),el=all[all.length-1];if(!el)return;
 const head=doc.querySelector('.top'),off=(head&&getComputedStyle(head).position.match(/sticky|fixed/)?head.getBoundingClientRect().height:0)+56;
 scrollTo({top:Math.max(0,scrollY+el.getBoundingClientRect().top-off),behavior:smooth?'smooth':'auto'});
}
function paintForm(){
 const f=doc.querySelector('[data-spor-form]');if(!f)return;
 const t=$('spor-input'),focused=doc.activeElement===t;
 const box=doc.createElement('div');box.innerHTML=composerHTML();f.replaceWith(box.firstElementChild);mount();
 if(focused)$('spor-input')?.focus();
}

/* ---------- Send ---------- */
function titleFrom(text){const t=String(text||'').replace(/\s+/g,' ').trim();return t.length>64?t.slice(0,61)+' …':t||'Bildespørsmål';}
async function send(text,images){
 text=String(text||'').trim().slice(0,4000);images=(images||[]).slice(0,MAX_IMG);
 if(S.busy)return;
 if(!text&&!images.length){S.error='Skriv et spørsmål eller legg ved et bilde.';paintForm();return;}
 if(!loggedIn()){S.error='';paint();doc.querySelector('.spor-login')?.scrollIntoView({behavior:'smooth',block:'center'});return;}
 // Første gang: be om tydelig samtykke til at spørsmål og bilder sendes til AI-tjenesten.
 if(!opts.ok){S.draft=text;S.images=images;S.consent=true;paintForm();doc.querySelector('.spor-consent')?.scrollIntoView({behavior:'smooth',block:'center'});return;}
 S.consent=false;
 let c=conv();if(!c)c=newConv();
 const um={id:newId(),role:'user',text,thumbs:images.map(i=>i.thumb),at:Date.now()};
 if(images.length)fullImages.set(um.id,images.map(i=>({data:i.data,type:i.type})));
 c.msgs.push(um);if(!c.title)c.title=titleFrom(text);
 S.draft='';S.images=[];S.error='';S.history=false;
 await answer(c);
}
async function answer(c){
 const bm={id:newId(),role:'assistant',text:'',streaming:true,status:'Tenker …',searched:[],sources:[],results:[],at:Date.now()};
 c.msgs.push(bm);c.msgs=c.msgs.slice(-MAX_MSGS);c.updated=Date.now();save();
 S.busy=true;paint();scrollToEnd(true);
 try{root.RorkassaActivity&&root.RorkassaActivity.action('spor');}catch(e){}

 // Samtalen som sendes: bilder i full størrelse bare for de to siste spørsmålene.
 const turns=c.msgs.filter(m=>m!==bm&&!m.error&&(m.role==='user'||m.text)).slice(-SEND_TURNS);
 const userIdx=turns.map((m,i)=>m.role==='user'?i:-1).filter(i=>i>=0).slice(-2);
 const messages=turns.map((m,i)=>{
  const o={role:m.role,text:m.role==='assistant'?splitAnswer(m.text).body.slice(0,4000)||'(svar)':m.text};
  const count=Array.isArray(m.thumbs)?m.thumbs.length:(Number(m.thumbs)||0);
  if(m.role==='user'&&count){
   if(userIdx.includes(i)){const full=fullImages.get(m.id);o.images=full||(Array.isArray(m.thumbs)?m.thumbs.filter(Boolean).map(t=>({data:t,type:'image/jpeg'})):[]);if(!o.images.length)o.images=new Array(count).fill(0);}
   else o.images=new Array(count).fill(0);
  }
  return o;
 });
 const last=turns[turns.length-1];
 let book=[];
 if(opts.book&&root.RorkassaHandbook&&root.RorkassaHandbook.bookExcerpts&&last&&last.text){
  try{const prev=turns.filter(m=>m.role==='user').slice(-2).map(m=>m.text).join(' ');const r=await root.RorkassaHandbook.bookExcerpts(prev,4);book=r.list||[];}catch(e){}
 }
 bm.book=book.length;

 const ctrl=new AbortController();S.ctrl=ctrl;
 const fail=(msg,code)=>{bm.streaming=false;bm.status='';bm.error=msg;bm.code=code||'';if(code==='login'){bm.error='Du er logget ut. Logg inn og prøv igjen.';}};
 try{
  const A=Auth(),tok=A&&A.accessToken?await A.accessToken():'';
  if(!tok){fail('Logg inn for å spørre Rørkassa.','login');}
  else{
   let res;
   try{res=await fetch(A.functionURL('spor'),{method:'POST',signal:ctrl.signal,headers:{'Content-Type':'application/json',Authorization:'Bearer '+tok,apikey:A.publicKey()},body:JSON.stringify({messages,book,web:!!opts.web})});}
   catch(e){if(e.name==='AbortError')throw e;fail('Får ikke kontakt. Sjekk at du er på nett.','offline');}
   if(res){
    const ct=res.headers.get('content-type')||'';
    if(!res.ok||!/ndjson/.test(ct)){
     const out=await res.json().catch(()=>null);
     fail(out&&out.message||`Tjenesten svarte med en feil (${res.status}).`,out&&out.error||String(res.status));
    }else{
     const reader=res.body.getReader(),dec=new TextDecoder();let buf='';
     const handle=ev=>{
      if(ev.t==='meta'){bm.used=ev.used;bm.limit=ev.limit;}
      else if(ev.t==='text'){bm.text+=ev.d;bm.status='';}
      else if(ev.t==='search'){if(ev.q)bm.searched.push(ev.q);bm.status=ev.q?`Søker på nettet: «${ev.q}» …`:'Søker på nettet …';}
      else if(ev.t==='results'){for(const r of ev.list||[])if(r.url&&/^https?:\/\//i.test(r.url)&&!bm.results.some(x=>x.url===r.url))bm.results.push({title:r.title||'',url:r.url});bm.status='Leser kildene …';}
      else if(ev.t==='source'){if(ev.url&&/^https?:\/\//i.test(ev.url)&&!bm.sources.some(x=>x.url===ev.url))bm.sources.push({title:ev.title||'',url:ev.url});}
      else if(ev.t==='error'){bm.error=ev.message||'Noe gikk galt.';}
      else if(ev.t==='done'){bm.stop=ev.stop||'';}
      paintMsg(bm);
     };
     while(true){
      const {value,done}=await reader.read();if(done)break;
      buf+=dec.decode(value,{stream:true});let nl;
      while((nl=buf.indexOf('\n'))>=0){const line=buf.slice(0,nl).trim();buf=buf.slice(nl+1);if(!line)continue;try{handle(JSON.parse(line));}catch(e){}}
     }
     bm.streaming=false;bm.status='';
     if(bm.stop==='max_tokens')bm.text+='\n\n*(Svaret ble kuttet fordi det ble for langt. Spør gjerne «fortsett».)*';
     if(!bm.text&&!bm.error)bm.error='Fikk ikke noe svar. Prøv igjen.';
    }
   }
  }
 }catch(e){
  if(e&&e.name==='AbortError'){bm.streaming=false;bm.status='';if(!bm.text)bm.error='Stoppet.';else bm.text+='\n\n*(Stoppet)*';}
  else fail('Forbindelsen ble brutt. Prøv igjen.','offline');
 }
 bm.streaming=false;S.busy=false;S.ctrl=null;c.updated=Date.now();
 if(bm.error&&!bm.text){/* feilmeldingen vises med «Prøv igjen» */}
 saveNow();
 // Oppdater bare svaret og skrivefeltet, så siden ikke hopper mens du leser.
 if(isHere()){cancelAnimationFrame(rafId);const el=doc.querySelector(`.spor-msg[data-mid="${CSS.escape(bm.id)}"]`);if(el){el.innerHTML=botInner(bm);el.setAttribute('aria-live','off');paintForm();}else paint(true);}
}
function retry(){
 const c=conv();if(!c||S.busy)return;
 while(c.msgs.length&&c.msgs[c.msgs.length-1].role==='assistant')c.msgs.pop();
 if(!c.msgs.length)return;
 answer(c);
}

/* ---------- Tale ---------- */
let rec=null;
function toggleMic(){
 const SR=root.SpeechRecognition||root.webkitSpeechRecognition;if(!SR)return;
 if(rec){try{rec.stop();}catch(e){}return;}
 const base=S.draft?S.draft.replace(/\s*$/,' '):'';
 rec=new SR();rec.lang='nb-NO';rec.interimResults=true;rec.continuous=false;
 rec.onresult=e=>{let t='';for(let i=0;i<e.results.length;i++)t+=e.results[i][0].transcript;S.draft=(base+t).slice(0,4000);const el=$('spor-input');if(el){el.value=S.draft;fit();}};
 rec.onerror=e=>{if(e.error==='not-allowed')S.error='Rørkassa fikk ikke bruke mikrofonen. Sjekk innstillingene, eller trykk på mikrofonen på tastaturet.';};
 rec.onend=()=>{rec=null;S.listening=false;paintForm();};
 try{rec.start();S.listening=true;S.error='';paintForm();}catch(e){rec=null;S.listening=false;}
}

/* ---------- Hendelser ---------- */
doc.addEventListener('click',e=>{
 const b=e.target.closest&&e.target.closest('[data-spor]');if(!b)return;
 const act=b.dataset.spor;
 if(act==='suggest'){send(b.dataset.q,[]);return;}
 if(act==='new'){if(S.busy)S.ctrl&&S.ctrl.abort();D.current='';S.history=false;S.error='';save();paint();scrollTo(0,0);return;}
 if(act==='history'){S.history=!S.history;S.confirmClear=false;paint(true);return;}
 if(act==='open'){if(S.busy)return;D.current=b.dataset.id;S.history=false;save();paint();scrollToEnd(false);return;}
 if(act==='del'){if(S.busy&&b.dataset.id===D.current)return;D.convs=D.convs.filter(c=>c.id!==b.dataset.id);if(D.current===b.dataset.id)D.current='';saveNow();paint(true);return;}
 if(act==='clear'){S.confirmClear=true;paint(true);return;}
 if(act==='clear-no'){S.confirmClear=false;paint(true);return;}
 if(act==='clear-yes'){if(S.busy)S.ctrl&&S.ctrl.abort();D.convs=[];D.current='';S.confirmClear=false;S.history=false;fullImages.clear();saveNow();paint();return;}
 if(act==='stop'){S.ctrl&&S.ctrl.abort();return;}
 if(act==='consent-yes'){opts.ok=true;saveOpts();S.consent=false;send(S.draft,S.images);return;}
 if(act==='consent-no'){S.consent=false;paintForm();return;}
 if(act==='retry'){retry();return;}
 if(act==='mic'){toggleMic();return;}
 if(act==='unimg'){S.images=S.images.filter(i=>i.id!==b.dataset.id);paintForm();return;}
 if(act==='login'||act==='signup'){Auth()&&Auth().openLogin&&Auth().openLogin(act==='signup'?'signup':'login');return;}
 if(act==='search'){app&&app.search&&app.search(b.dataset.q);return;}
 const c=conv(),m=c&&c.msgs.find(x=>x.id===b.dataset.mid);
 if(act==='copy'&&m){const t=plainText(m.text);app&&app.copy?app.copy(t,'Svaret er kopiert'):navigator.clipboard&&navigator.clipboard.writeText(t);return;}
 if(act==='note'&&m&&root.RorkassaNotater){
  const i=c.msgs.indexOf(m),q=c.msgs.slice(0,i).reverse().find(x=>x.role==='user');
  const body=plainText(m.text),parts=body.split('\n').filter(l=>/^\s*[-•*]\s+\d+\s*(stk|m|meter|pk|stk\.)\b/i.test(l));
  const id=root.RorkassaNotater.addNote({title:titleFrom(q&&q.text||'Svar fra Rørkassa'),text:parts.length?body.split('\n').filter(l=>!parts.includes(l)).join('\n').trim():body,items:parts});
  app&&app.toast&&app.toast(parts.length?`Lagret som notat med ${parts.length} punkter`:'Lagret som notat');
  b.outerHTML=`<a href="#notater" class="spor-open-note" data-note="${esc(id)}">${ic('note')}Åpne notatet</a>`;
  return;
 }
});
doc.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('.spor-open-note');if(a&&root.RorkassaNotater)root.RorkassaNotater.open(a.dataset.note);},true);
doc.addEventListener('submit',e=>{
 if(!e.target.matches||!e.target.matches('[data-spor-form]'))return;
 e.preventDefault();const t=$('spor-input');send(t?t.value:S.draft,S.images);
});
doc.addEventListener('keydown',e=>{
 if(e.target.id!=='spor-input'||e.key!=='Enter'||e.shiftKey||e.isComposing)return;
 // På telefon gir Enter ny linje; send med knappen. På PC sender Enter.
 if(matchMedia('(pointer:coarse)').matches)return;
 e.preventDefault();send(e.target.value,S.images);
});
doc.addEventListener('input',e=>{
 if(e.target.id==='spor-input'){S.draft=e.target.value;fit();if(S.error){S.error='';const p=doc.querySelector('.spor-form-err');if(p)p.remove();}}
});
doc.addEventListener('change',async e=>{
 const t=e.target;
 if(t.matches&&t.matches('[data-spor-opt]')){opts[t.dataset.sporOpt]=t.checked;saveOpts();return;}
 if(t.id!=='spor-file')return;
 const files=[...(t.files||[])].slice(0,MAX_IMG-S.images.length);t.value='';
 for(const f of files){try{S.images.push(await prepare(f));}catch(err){S.error=err.message;}}
 paintForm();$('spor-input')?.focus();
});
doc.addEventListener('rorkassa-auth',()=>{if(isHere()&&!S.busy)paint(true);paintHeaderBtn();});

/* ---------- Knapp øverst ---------- */
function paintHeaderBtn(){
 const host=doc.querySelector('.top-right');if(!host)return;
 let b=$('rk-askbtn');
 if(!b){b=doc.createElement('a');b.id='rk-askbtn';b.href='#spor';b.className='rk-userbtn rk-askbtn';b.innerHTML=ic('chat')+'<span>Spør</span>';b.setAttribute('aria-label','Spør Rørkassa om faget');b.title='Spør Rørkassa';host.insertBefore(b,host.firstChild);}
 b.classList.toggle('is-here',location.hash==='#spor');
}
addEventListener('hashchange',paintHeaderBtn);
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',paintHeaderBtn);else paintHeaderBtn();
setTimeout(paintHeaderBtn,800);

/* ---------- Grensesnitt mot app.js og andre moduler ---------- */
root.RorkassaSpor={
 html,mount,
 connect(b){app=b;paintHeaderBtn();},
 // Åpne Spør Rørkassa med et ferdig spørsmål (og ev. bilder). send:false lar brukeren se over først.
 async ask({text='',images=[],send:go=true,fresh=true}={}){
  if(S.busy)return;
  if(fresh){D.current='';}
  S.draft=String(text||'');S.images=[];
  for(const im of (images||[]).slice(0,MAX_IMG)){if(im&&im.data)S.images.push({id:newId(),data:im.data,type:im.type||'image/jpeg',thumb:await thumbFromData(im.data)});}
  if(location.hash!=='#spor')location.hash='spor';
  setTimeout(()=>{if(go&&S.draft.trim())send(S.draft,S.images);else{paint();const t=$('spor-input');if(t){t.focus();t.setSelectionRange(t.value.length,t.value.length);}}},60);
 },
 entryHTML(){return `<form class="spor-entry" data-spor-entry><label for="spor-entry-q">${ic('chat')}<b>Spør Rørkassa</b><span>Fagspørsmål, regler og bilder</span></label><div><input id="spor-entry-q" type="search" placeholder="F.eks. hvilket fall i dusjsonen?" enterkeyhint="send" autocomplete="off"><button type="submit" aria-label="Spør">${ic('send')}</button></div></form>`;}
};
doc.addEventListener('submit',e=>{
 if(!e.target.matches||!e.target.matches('[data-spor-entry]'))return;
 e.preventDefault();const q=e.target.querySelector('input').value.trim();
 root.RorkassaSpor.ask({text:q,send:!!q});
});
})(globalThis);
