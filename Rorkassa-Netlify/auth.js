/* Innlogging for Rørkassa (Supabase).
   - Versjon 8.7: Alle kan bruke Rørkassa uten å logge inn. Innlogging er et valg
     (Innstillinger → Konto eller personknappen øverst) og trengs for bildesøk og administrasjon.
   - Den som ikke har bruker, må skrive navnet sitt første gang. Navnet lagres på enheten
     (rorkassa.gjest.v1) og sendes én gang per dag til Supabase sammen med en tilfeldig
     enhets-id, så administrator ser hvem som bruker Rørkassa.
   - Ny bruker krever en engangskode fra administrator. Koden sjekkes i databasen.
   - Den som har logget inn én gang, er fortsatt logget inn også uten nett.
   Lastes uten defer i <head>, så lenken fra e-post (nytt passord) håndteres før appen tegnes. */
(function(root){
'use strict';
const CFG=root.RORKASSA_AUTH||{};
const ON=!!(CFG.url&&CFG.key);
const KEY='rorkassa.auth.v1',ACC='rorkassa.access.v1',GUEST='rorkassa.gjest.v1';
const LIB='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
const ADMIN=CFG.admin||'administratoren';
const doc=document,htmlEl=doc.documentElement;

/* ---------- Hjelpere ---------- */
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normCode=c=>String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
const fmtCode=c=>{c=normCode(c);return c.length===8?c.slice(0,4)+'-'+c.slice(4):c;};
const dt=s=>s?new Date(s).toLocaleDateString('nb-NO',{day:'numeric',month:'short',year:'numeric'}):'';
const dtt=s=>s?new Date(s).toLocaleString('nb-NO',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';
const $=id=>doc.getElementById(id);
function readJSON(k){try{return JSON.parse(localStorage.getItem(k)||'null');}catch(e){return null;}}
function writeJSON(k,v){try{if(v==null)localStorage.removeItem(k);else localStorage.setItem(k,JSON.stringify(v));}catch(e){}}
function storedSession(){const s=readJSON(KEY);if(!s)return null;if(s.refresh_token)return s;if(s.currentSession&&s.currentSession.refresh_token)return s.currentSession;return null;}
const ROLE={super_admin:'Super admin',admin:'Administrator',user:'Bruker'};
const ICON={
 user:'<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
 key:'<circle cx="8" cy="15" r="4"/><path d="m11 12 8.5-8.5M16 7l2.5 2.5M14 9l2 2"/>',
 out:'<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10"/>',
 copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
 share:'<path d="M12 15V4m0 0L8 8m4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
 ticket:'<path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a3 3 0 0 0 0 6v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a3 3 0 0 0 0-6z"/><path d="M14 5v14" stroke-dasharray="2 2.5"/>',
 eye:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
 bell:'<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/>',
 check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
 trash:'<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.9 12.1a1.6 1.6 0 0 0 1.6 1.4h6a1.6 1.6 0 0 0 1.6-1.4L17.5 7M10.2 11v5.5M13.8 11v5.5"/>'
};
const ic=n=>`<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]||''}</svg>`;
const LOGO='<img class="rk-logo rk-logo-img" src="/rorkassa-jul-192.png?v=jul26" alt="" width="46" height="46" decoding="async">';

/* ---------- Tilstand ---------- */
const freshAdmin=()=>({loaded:false,loading:false,codes:[],users:[],guests:[],requests:[],err:'',newCode:null,temp:null,confirm:null,form:{note:'',email:''}});
const A={push:{state:'unknown',err:'',synced:false},mode:'login',err:'',msg:'',busy:false,f:{},session:null,access:readJSON(ACC),pwOpen:false,pwErr:'',adm:freshAdmin(),lastCheck:0};
let sb=null,libPromise=null,bridge=null;

/* ---------- Lenke fra e-post (nytt passord) ---------- */
let recovery=null;
if(ON){
 const h=location.hash||'';
 if(/access_token=|error_code=|error_description=/.test(h)){
  const p=new URLSearchParams(h.slice(1));
  if(p.get('error')||p.get('error_code')||p.get('error_description'))A.err=p.get('error_code')==='otp_expired'?'Lenken er utløpt eller allerede brukt. Be om en ny.':'Lenken virket ikke. Be om en ny.';
  else if(p.get('access_token')&&p.get('refresh_token'))recovery={access_token:p.get('access_token'),refresh_token:p.get('refresh_token'),type:p.get('type')||''};
  try{history.replaceState(null,'',location.pathname+location.search+'#sok');}catch(e){}
 }
}

const isLocked=()=>htmlEl.classList.contains('rk-locked');
function newUUID(){
 try{if(root.crypto&&crypto.randomUUID)return crypto.randomUUID();}catch(e){}
 const b=new Uint8Array(16);crypto.getRandomValues(b);b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
 const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');
 return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
}
function guest(){const g=readJSON(GUEST);return g&&typeof g==='object'&&typeof g.name==='string'?g:{};}
const cleanName=v=>String(v||'').replace(/\s+/g,' ').trim().slice(0,60);
const isLoggedIn=()=>!!(ON&&(A.session||storedSession())&&!(A.access&&A.access.blocked));
const needName=()=>!!(ON&&!isLoggedIn()&&cleanName(guest().name).length<2);
const isAdmin=()=>!!(A.access&&!A.access.blocked&&(A.access.role==='admin'||A.access.role==='super_admin'));
const isSuper=()=>!!(A.access&&!A.access.blocked&&A.access.role==='super_admin');

/* ---------- Innloggingsskjermen vises bare når den trengs ---------- */
// Appen er åpen for alle. Skjermen vises med en gang bare når siden er åpnet fra en lenke i e-post.
if(ON){
 if(A.access&&A.access.blocked){A.access=null;writeJSON(ACC,null);}
 if(recovery||A.err){
  htmlEl.classList.add('rk-locked');
  A.mode=recovery?'loading':'login';
 }else if(needName()){
  // Den som ikke har bruker, må skrive navnet sitt før appen vises.
  htmlEl.classList.add('rk-locked');
  A.mode='guest';
 }
}

/* ---------- Supabase ---------- */
function loadLib(){
 if(libPromise)return libPromise;
 libPromise=new Promise((res,rej)=>{
  if(root.supabase&&root.supabase.createClient)return res(root.supabase);
  const s=doc.createElement('script');s.src=LIB;s.async=true;s.crossOrigin='anonymous';
  s.onload=()=>root.supabase&&root.supabase.createClient?res(root.supabase):rej(Error('offline'));
  s.onerror=()=>{libPromise=null;s.remove();rej(Error('offline'));};
  doc.head.appendChild(s);
 });
 return libPromise;
}
async function client(){
 if(sb)return sb;
 const lib=await loadLib();
 sb=lib.createClient(CFG.url,CFG.key,{auth:{storageKey:KEY,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
 sb.auth.onAuthStateChange((event,session)=>{A.session=session;setTimeout(()=>onAuth(event),0);});
 return sb;
}
function onAuth(event){
 if(event==='SIGNED_OUT'){A.session=null;changed();}
 if(event==='PASSWORD_RECOVERY')lock('recovery');
}
// Sier fra til resten av appen (bildesøket, Innstillinger og personknappen) når innloggingen endres.
function changed(){
 paintUserBtn();
 try{doc.dispatchEvent(new CustomEvent('rorkassa-auth',{detail:{loggedIn:isLoggedIn()}}));}catch(e){}
 if(bridge&&bridge.refresh)bridge.refresh();else paintSettings();
}
async function refreshAccess(){
 const c=await client();
 const {data,error}=await c.rpc('rk_my_access');
 if(error)return A.access;
 const u=A.session&&A.session.user;
 const acc=Object.assign({role:'user',blocked:false,name:''},data||{});
 acc.email=acc.email||(u&&u.email)||'';acc.uid=u&&u.id;
 A.access=acc;writeJSON(ACC,acc);A.lastCheck=Date.now();
 if(acc.blocked){await localOut('blocked');return acc;}
 paintSettings();
 return acc;
}
async function localOut(reason){
 const nm=A.access&&A.access.name||'';
 try{const c=await client();await c.auth.signOut({scope:'local'});}catch(e){}
 try{localStorage.removeItem(KEY);}catch(e){}
 A.session=null;A.adm=freshAdmin();A.pwOpen=false;A.access=null;writeJSON(ACC,null);
 if(isLocked()){A.err=reason==='expired'?'Du er logget ut. Logg inn igjen.':'';A.msg='';A.mode=reason==='blocked'?'blocked':'login';renderScreen();}
 else toast(reason==='blocked'?'Kontoen er sperret. Du kan fortsatt bruke Rørkassa uten å logge inn.':'Du er logget ut. Du kan logge inn igjen under Innstillinger.');
 changed();
 if(!isLocked()&&needName())toAppOrName(nm);
}
async function verify(){
 const c=await client();
 const {data}=await c.auth.getSession();A.session=data.session;
 if(!A.session){if(A.access){A.access=null;writeJSON(ACC,null);changed();}return;}
 const u=await c.auth.getUser();
 if(u.error){
  const st=u.error.status,code=String(u.error.code||u.error.message||'');
  if(/banned/i.test(code)){await localOut('blocked');return;}
  if(st===401||st===403||st===404)await localOut('expired');
  return;
 }
 const acc=await refreshAccess();
 if(acc&&acc.blocked)return;
 if(isLocked()&&A.mode!=='recovery')unlock();else paintUserBtn();
}
async function init(){
 if(!ON)return;
 let c;
 try{c=await client();}
 catch(e){if(isLocked()){if(A.mode==='loading')A.mode='login';A.err='Får ikke kontakt med innloggingen. Sjekk at du er på nett.';renderScreen();}paintUserBtn();return;}
 if(recovery){
  const r=recovery;recovery=null;
  const {error}=await c.auth.setSession({access_token:r.access_token,refresh_token:r.refresh_token});
  if(error){A.mode='login';A.err='Lenken virket ikke. Den kan være brukt eller utløpt.';renderScreen();return;}
  if(r.type==='recovery'){A.mode='recovery';A.err='';renderScreen();return;}
 }
 try{await verify();}catch(e){}
}
doc.addEventListener('visibilitychange',()=>{if(ON&&doc.visibilityState==='visible'&&!isLocked()&&storedSession()&&Date.now()-A.lastCheck>10*60e3)verify().catch(()=>{});});

/* ---------- Gjest med navn ---------- */
function guestPing(force){
 const g=guest();if(!ON||isLoggedIn()||!g.id||cleanName(g.name).length<2)return;
 const day=new Date().toLocaleDateString('sv-SE');
 if(!force&&g.ping===day)return;
 fetch(CFG.url.replace(/\/$/,'')+'/rest/v1/rpc/rk_guest_hello',{method:'POST',headers:{'Content-Type':'application/json',apikey:CFG.key},body:JSON.stringify({p_id:g.id,p_name:cleanName(g.name)}),keepalive:true})
  .then(r=>{if(r.ok){const now=guest();if(now.id===g.id){now.ping=day;writeJSON(GUEST,now);}}}).catch(()=>{});
}
function saveGuestName(name){
 const g=guest();g.name=cleanName(name);if(!g.id)g.id=newUUID();if(!g.since)g.since=Date.now();delete g.ping;
 writeJSON(GUEST,g);guestPing(true);
}
// Går til navneskjermen hvis den som ikke er logget inn, mangler navn. Ellers inn i appen.
function toAppOrName(prefill){
 if(needName()){A.f={'rk-guestname':prefill||''};A.err='';A.msg='';lock('guest');return;}
 unlock();
}

/* ---------- Innloggingsskjerm ---------- */
let scrollBack=0;
function lock(mode){if(mode)A.mode=mode;if(!isLocked())scrollBack=root.scrollY||0;htmlEl.classList.add('rk-locked');renderScreen();}
function unlock(){
 htmlEl.classList.remove('rk-locked');
 const el=$('rk-auth');if(el)el.remove();
 A.err='';A.msg='';A.f={};
 changed();
 if(scrollBack)root.scrollTo(0,scrollBack);
}
// Åpne innloggingen når brukeren selv vil (fra Innstillinger, personknappen eller bildesøket).
function openLogin(mode){
 if(!ON)return;
 A.err='';A.msg='';A.f={};
 lock(mode==='signup'?'signup':'login');
 client().catch(()=>{if(isLocked()){A.err='Får ikke kontakt med innloggingen. Sjekk at du er på nett.';renderScreen();}});
}
const field=(id,label,attrs,hint)=>`<div class="field"><label for="${id}">${label}</label><input id="${id}" ${attrs} value="${esc(A.f[id]||'')}">${hint?`<p class="hint">${hint}</p>`:''}</div>`;
const pwField=(id,label,auto,hint)=>`<div class="field"><label for="${id}">${label}</label><div class="rk-pw"><input id="${id}" name="${id.replace('rk-','')}" type="password" autocomplete="${auto}" value="${esc(A.f[id]||'')}" required${auto==='new-password'?' minlength="8"':''}><button type="button" class="rk-eye" data-auth-action="eye" data-for="${id}" aria-label="Vis passord">${ic('eye')}</button></div>${hint?`<p class="hint">${hint}</p>`:''}</div>`;
function screenHTML(){
 const m=A.mode,tabs=m==='login'||m==='signup';
 const titles={request:'Be om engangskode',guest:'Velkommen til Rørkassa',login:'Logg inn',signup:'Ny bruker',forgot:'Glemt passord',recovery:'Velg nytt passord',blocked:'Kontoen er sperret',loading:'Logger inn …'};
 const subs={request:`Skriv navn og e-post, så får ${esc(ADMIN)} beskjed på telefonen og sender deg en kode.`,guest:'Skriv navnet ditt og trykk Fortsett, så er du i gang.',login:'Alt i Rørkassa virker uten innlogging. Logg inn for bildesøk av deler.',signup:`Bruker trengs bare for bildesøk av deler. Du trenger en engangskode fra ${esc(ADMIN)}.`,forgot:'Skriv e-postadressen du logger inn med.',recovery:'Velg et nytt passord med minst 8 tegn.',blocked:`Kontakt ${esc(ADMIN)} hvis du mener dette er feil.`,loading:''};
 let body='';
 // Tydelig beskjed om at bruker ikke trengs (versjon 8.7)
 const noUser=`<div class="rk-nouser">${ic('check')}<div><b>Du trenger ikke lage bruker for å bruke Rørkassa.</b><span>Varesøk, jobber, timer, notater og verktøy virker med bare navnet ditt.</span></div></div>`;
 const noUserBack=needName()&&m!=='loading'&&m!=='guest'&&m!=='recovery'?`<button type="button" class="rk-nouser rk-nouser-link" data-auth-action="mode" data-mode="guest">${ic('check')}<div><b>Du trenger ikke bruker for å bruke Rørkassa.</b><span>Trykk her for å fortsette med bare navnet ditt →</span></div></button>`:'';
 if(m==='request')body=`<form id="rk-request" novalidate>${field('rk-rname','Navn','name="name" autocomplete="name" autocapitalize="words" maxlength="80" required')}${field('rk-remail','E-post','name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" maxlength="160" required')}${field('rk-rphone','Mobil <span class="u">(valgfritt)</span>','name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20"','Da kan koden sendes på SMS.')}${field('rk-rnote','Melding <span class="u">(valgfritt)</span>','name="note" maxlength="300" autocomplete="off" placeholder="F.eks. hvor du jobber"')}<button class="btn primary" type="submit">Send forespørsel</button></form>`;
 else if(m==='guest')body=`${noUser}<form id="rk-guest" novalidate>${field('rk-guestname','Navn','name="name" autocomplete="name" autocapitalize="words" maxlength="60" placeholder="Fornavn og etternavn" required enterkeyhint="go"','Navnet vises for administrator, så vi ser hvem som bruker Rørkassa.')}<button class="btn primary" type="submit">Fortsett</button>${privacyHTML()}</form><div class="rk-or"><span>Har du bruker, eller vil du ha en?</span></div><div class="rk-guest-alt"><button class="btn" type="button" data-auth-action="mode" data-mode="login">Logg inn</button><button class="btn" type="button" data-auth-action="mode" data-mode="signup">Ny bruker</button></div><p class="hint rk-center">Bruker trengs bare for bildesøk av deler. Det kan du ordne senere under Innstillinger.</p>`;
 else if(m==='login')body=`<form id="rk-login" novalidate>${field('rk-email','E-post','name="email" type="email" inputmode="email" autocomplete="username" autocapitalize="off" spellcheck="false" required')}${pwField('rk-password','Passord','current-password')}<button class="btn primary" type="submit">Logg inn</button>${privacyHTML()}</form><button class="rk-link" type="button" data-auth-action="mode" data-mode="forgot">Glemt passord?</button>`;
 else if(m==='signup')body=`<form id="rk-signup" novalidate>${field('rk-code','Engangskode','name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD-2345" maxlength="12" required')}${field('rk-name','Navn','name="name" autocomplete="name" maxlength="80" required')}${field('rk-email','E-post','name="email" type="email" inputmode="email" autocomplete="username" autocapitalize="off" spellcheck="false" required')}${pwField('rk-password','Passord','new-password','Minst 8 tegn.')}${pwField('rk-password2','Gjenta passord','new-password')}<button class="btn primary" type="submit">Lag bruker</button>${privacyHTML()}</form><button class="rk-link" type="button" data-auth-action="mode" data-mode="request">Har du ikke engangskode? Be om en</button>`;
 else if(m==='forgot')body=`<form id="rk-forgot" novalidate>${field('rk-email','E-post','name="email" type="email" inputmode="email" autocomplete="username" autocapitalize="off" spellcheck="false" required')}<button class="btn primary" type="submit">Send lenke til nytt passord</button></form><p class="hint rk-center">Får du ingen e-post, kan ${esc(ADMIN)} gi deg et nytt passord.</p><button class="rk-link" type="button" data-auth-action="mode" data-mode="login">Tilbake til innlogging</button>`;
 else if(m==='recovery')body=`<form id="rk-recovery" novalidate>${pwField('rk-password','Nytt passord','new-password','Minst 8 tegn.')}${pwField('rk-password2','Gjenta passord','new-password')}<button class="btn primary" type="submit">Lagre nytt passord</button></form>`;
 else if(m==='blocked')body=`<button class="btn" type="button" data-auth-action="mode" data-mode="login">Logg inn med en annen konto</button>`;
 else body=`<div class="rk-spin" aria-hidden="true"></div>`;
 const skip=m==='loading'||m==='guest'?'':`<button class="rk-skip" type="button" data-auth-action="close">${m==='recovery'?'Hopp over – behold gammelt passord':m==='request'?'← Tilbake':needName()?'← Fortsett med bare navnet':'← Fortsett uten å logge inn'}</button>`;
 return `<div class="rk-auth-card"><div class="rk-auth-brand">${LOGO}<div><b>Rørkassa</b><small>Verktøykassa for rørleggere</small></div></div>${tabs?`<div class="seg rk-tabs" role="group" aria-label="Velg"><button type="button" data-auth-action="mode" data-mode="login" aria-pressed="${m==='login'}">Logg inn</button><button type="button" data-auth-action="mode" data-mode="signup" aria-pressed="${m==='signup'}">Ny bruker</button></div>`:''}<div class="rk-auth-head"><h1 id="rk-auth-title">${titles[m]||''}</h1>${subs[m]?`<p>${subs[m]}</p>`:''}</div>${noUserBack}<p id="rk-auth-status" class="rk-auth-status${A.msg&&!A.err?' is-ok':''}" role="alert">${esc(A.err||A.msg)}</p>${body}</div>${skip}<p class="rk-auth-foot">Laget av rørleggere, for rørleggere.</p>`;
}
function renderScreen(){
 if(!isLocked())return;
 if(!doc.body){doc.addEventListener('DOMContentLoaded',renderScreen,{once:true});return;}
 let el=$('rk-auth');
 if(!el){el=doc.createElement('main');el.id='rk-auth';el.className='rk-auth';el.setAttribute('aria-labelledby','rk-auth-title');doc.body.appendChild(el);}
 el.innerHTML=screenHTML();
 const first=el.querySelector('input:not([value]),input[value=""]')||el.querySelector('input');
 if(first&&!matchMedia('(pointer:coarse)').matches)first.focus({preventScroll:true});
}
function setStatus(err,msg){
 A.err=err||'';A.msg=msg||'';
 const s=$('rk-auth-status');if(!s)return;
 s.textContent=A.err||A.msg;s.classList.toggle('is-ok',!!A.msg&&!A.err);
 if(A.err)s.scrollIntoView({behavior:'smooth',block:'center'});
}
function setBusy(form,on){
 A.busy=on;if(!form)return;
 const b=form.querySelector('[type="submit"]');
 if(b){b.disabled=on;b.classList.toggle('is-busy',on);if(on){b.dataset.label=b.textContent;b.textContent='Vent litt …';}else if(b.dataset.label)b.textContent=b.dataset.label;}
}

/* ---------- Feilmeldinger ---------- */
function mapErr(e){
 const m=String(e&&(e.message||e.error_description)||e||''),code=String(e&&e.code||''),both=m+' '+code;
 if(m.startsWith('CODE_'))return {used:'Engangskoden er allerede brukt. Be om en ny.',expired:'Engangskoden er utløpt. Be om en ny.',email:'Engangskoden er laget for en annen e-postadresse.',invalid:'Fant ikke engangskoden. Sjekk at den er skrevet riktig.'}[m.slice(5)]||'Engangskoden virker ikke.';
 if(/invalid login credentials|invalid_credentials/i.test(both))return 'Feil e-post eller passord.';
 if(/email not confirmed|email_not_confirmed/i.test(both))return 'E-posten er ikke bekreftet ennå. Sjekk innboksen din.';
 if(/already registered|already been registered|user_already_exists|email_exists/i.test(both))return 'Det finnes allerede en bruker med denne e-posten. Logg inn i stedet.';
 if(/database error saving new user|RORKASSA_INVITE|unexpected_failure/i.test(both))return 'Engangskoden er ugyldig, brukt eller utløpt.';
 if(/same_password|should be different/i.test(both))return 'Det nye passordet må være forskjellig fra det gamle.';
 if(/weak_password|password should|pwned/i.test(both))return 'Passordet er for svakt. Bruk minst 8 tegn, gjerne med tall og bokstaver.';
 if(/banned/i.test(both))return `Kontoen er sperret. Kontakt ${ADMIN}.`;
 if(/not authorized|email_address_not_authorized/i.test(both))return `Rørkassa kan ikke sende e-post til deg ennå. Be ${ADMIN} om et nytt passord.`;
 if(/rate.?limit|too many/i.test(both))return 'For mange forsøk. Vent litt og prøv igjen.';
 if(/email_address_invalid|validate email|invalid format/i.test(both))return 'E-postadressen ser ikke riktig ut.';
 if(/signups? not allowed|signup_disabled/i.test(both))return 'Det er ikke åpent for nye brukere akkurat nå.';
 if(code==='42501')return 'Bare administrator kan gjøre dette.';
 if(code==='P0001'&&m)return m;
 if(/offline|fetch|network|load failed|timeout/i.test(both))return 'Får ikke kontakt. Sjekk at du er på nett.';
 return m?'Noe gikk galt: '+m:'Noe gikk galt. Prøv igjen.';
}

/* ---------- Skjemaer på innloggingsskjermen ---------- */
async function doLogin(f){
 const email=f.email.value.trim(),pw=f.password.value;
 if(!email||!pw)return setStatus('Fyll inn e-post og passord.');
 setBusy(f,true);setStatus();
 try{
  const c=await client();
  const {data,error}=await c.auth.signInWithPassword({email,password:pw});
  if(error)throw error;
  A.session=data.session;
  const acc=await refreshAccess();if(acc&&acc.blocked)return;
  unlock();toast('Du er logget inn');
 }catch(e){setStatus(mapErr(e));}finally{setBusy(f,false);}
}
async function doSignup(f){
 const code=normCode(f.code.value),name=f.name.value.trim(),email=f.email.value.trim(),pw=f.password.value,pw2=f.password2.value;
 if(code.length!==8)return setStatus('Engangskoden har 8 tegn, for eksempel ABCD-2345.');
 if(!name)return setStatus('Skriv navnet ditt.');
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return setStatus('Skriv en gyldig e-postadresse.');
 if(pw.length<8)return setStatus('Passordet må ha minst 8 tegn.');
 if(pw!==pw2)return setStatus('Passordene er ikke like.');
 setBusy(f,true);setStatus();
 try{
  const c=await client();
  const chk=await c.rpc('rk_check_invite_code',{p_code:code,p_email:email});
  if(!chk.error&&chk.data!=='ok')throw Error('CODE_'+chk.data);
  const {data,error}=await c.auth.signUp({email,password:pw,options:{data:{invite_code:code,name},emailRedirectTo:location.origin+'/'}});
  if(error)throw error;
  if(!data.session){A.f={};A.mode='login';A.err='';A.msg='Brukeren er laget. Sjekk e-posten din og trykk på lenken for å bekrefte. Så kan du logge inn.';renderScreen();return;}
  A.session=data.session;
  const acc=await refreshAccess();if(acc&&acc.blocked)return;
  unlock();toast(`Velkommen${name?', '+name.split(/\s+/)[0]:''}! Brukeren er laget.`);
 }catch(e){setStatus(mapErr(e));}finally{setBusy(f,false);}
}
async function doRequest(f){
 const name=cleanName(f.name.value),email=f.email.value.trim(),phone=f.phone.value.trim(),note=f.note.value.trim();
 if(name.length<2)return setStatus('Skriv navnet ditt.');
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return setStatus('Skriv en gyldig e-postadresse.');
 setBusy(f,true);setStatus();
 try{
  const res=await fetch(CFG.url.replace(/\/$/,'')+'/rest/v1/rpc/rk_request_code',{method:'POST',headers:{'Content-Type':'application/json',apikey:CFG.key},body:JSON.stringify({p_name:name,p_email:email,p_phone:phone||null,p_note:note||null})});
  const out=await res.json().catch(()=>null);
  if(!res.ok)throw Error(out&&out.message||'offline');
  if(out==='invalid')return setStatus('Sjekk navn og e-post.');
  if(out==='busy')return setStatus(`Det er sendt mange forespørsler i dag. Prøv igjen i morgen, eller kontakt ${ADMIN}.`);
  A.f={};A.mode='signup';A.err='';A.msg=`Takk! ${ADMIN.charAt(0).toUpperCase()+ADMIN.slice(1)} har fått beskjed og sender deg en engangskode${phone?' på SMS':''}. Skriv den inn her når du får den.`;renderScreen();
 }catch(e){setStatus(mapErr(e));}finally{setBusy(f,false);}
}
async function doForgot(f){
 const email=f.email.value.trim();
 if(!email)return setStatus('Skriv e-postadressen din.');
 setBusy(f,true);setStatus();
 try{
  const c=await client();
  const {error}=await c.auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/'});
  if(error)throw error;
  A.mode='login';A.err='';A.msg=`Hvis adressen har en bruker, kommer det en e-post med lenke til nytt passord. Kommer den ikke, be ${ADMIN} om et nytt passord.`;renderScreen();
 }catch(e){setStatus(mapErr(e));}finally{setBusy(f,false);}
}
async function doRecovery(f){
 const pw=f.password.value,pw2=f.password2.value;
 if(pw.length<8)return setStatus('Passordet må ha minst 8 tegn.');
 if(pw!==pw2)return setStatus('Passordene er ikke like.');
 setBusy(f,true);setStatus();
 try{
  const c=await client();
  const {error}=await c.auth.updateUser({password:pw});
  if(error)throw error;
  const {data}=await c.auth.getSession();A.session=data.session;
  const acc=await refreshAccess();if(acc&&acc.blocked)return;
  unlock();toast('Passordet er endret. Du er logget inn.');
 }catch(e){setStatus(mapErr(e));}finally{setBusy(f,false);}
}

/* ---------- Konto og administrasjon i Innstillinger ---------- */
function accountInner(){
 const acc=A.access||{},s=A.session||storedSession(),email=acc.email||(s&&s.user&&s.user.email)||'';
 return `<h2>Konto</h2><div class="storage-row rk-who">${ic('user')}<div><b>${esc(email||'Innlogget')}</b><small>${esc(ROLE[acc.role]||'Bruker')}${acc.name?' · '+esc(acc.name):''}</small></div></div>
 ${A.pwOpen?`<form id="rk-pwform" class="stack rk-pwform" novalidate><div class="g2">${pwField('rk-newpw','Nytt passord','new-password','Minst 8 tegn.')}${pwField('rk-newpw2','Gjenta passord','new-password')}</div>${A.pwErr?`<p class="inline-error" role="alert">${esc(A.pwErr)}</p>`:''}<div class="actions"><button class="btn primary" type="submit">Lagre passord</button><button class="btn" type="button" data-auth-action="pw-toggle">Avbryt</button></div></form>`:`<div class="actions"><button class="btn" type="button" data-auth-action="pw-toggle">${ic('key')} Endre passord</button><button class="btn" type="button" data-auth-action="logout">${ic('out')} Logg ut</button></div>`}
 <p class="hint">Når du logger ut, blir jobber og timer liggende på denne enheten.</p>${deleteAccountHTML(acc)}${privacyHTML()}`;
}
/* Versjon 9.6: brukeren kan slette sin egen konto (krav fra Apple for App Store). */
function deleteAccountHTML(acc){
 if(acc.role==='super_admin')return '';
 if(!A.delOpen)return `<div class="rk-delzone"><button class="btn danger" type="button" data-auth-action="del-toggle">${ic('trash')} Slett kontoen min</button></div>`;
 return `<form id="rk-delform" class="stack rk-delzone rk-delform" novalidate>
 <h3>Slett kontoen din</h3>
 <p>Brukeren din, e-posten og navnet ditt slettes for godt, og du blir logget ut. Det kan ikke angres. Vil du bruke Rørkassa med bruker igjen senere, trenger du en ny engangskode.</p>
 <p>Jobber, timer og notater blir liggende på denne enheten. Aktivitet og IP-adresser beholdes for å hindre misbruk, slik det står under.</p>
 <div class="field"><label for="rk-delconfirm">Skriv SLETT for å bekrefte</label><input id="rk-delconfirm" name="delconfirm" type="text" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="done"></div>
 ${A.delErr?`<p class="inline-error" role="alert">${esc(A.delErr)}</p>`:''}
 <div class="actions"><button class="btn danger" type="submit">${ic('trash')} Slett kontoen for godt</button><button class="btn" type="button" data-auth-action="del-toggle">Avbryt</button></div>
 </form>`;
}
async function doDeleteAccount(f){
 setBusy(f,true);
 try{
  const c=await client();
  const {error}=await c.rpc('rk_delete_my_account');
  if(error)throw error;
  const nm=A.access&&A.access.name||'';
  try{await c.auth.signOut({scope:'local'});}catch(err){}
  try{localStorage.removeItem(KEY);}catch(err){}
  A.session=null;A.access=null;writeJSON(ACC,null);A.adm=freshAdmin();A.pwOpen=false;A.delOpen=false;A.delErr='';A.err='';A.msg='';
  setBusy(f,false);
  toast('Kontoen din er slettet. Jobber og timer ligger fortsatt på enheten.');changed();
  if(needName())toAppOrName(nm);else guestPing(true);
 }catch(e){setBusy(f,false);A.delErr=mapErr(e);paintSettings();}
}
function codeStatus(c){
 if(c.used_at)return `Brukt av ${esc(c.used_by_email||'ukjent')} ${esc(dt(c.used_at))}`;
 if(c.expires_at&&new Date(c.expires_at)<=new Date())return `Utløpt ${esc(dt(c.expires_at))}`;
 return `Ubrukt · gjelder til ${esc(dt(c.expires_at))}${c.for_email?' · bare for '+esc(c.for_email):''}`;
}
function adminInner(){
 const a=A.adm,me=A.access&&A.access.uid;
 const nc=a.newCode;
 const codes=a.codes.slice(0,30),users=a.users;
 const canShare=!!navigator.share;
 const reqs=a.requests||[];
 return `<div><h2>Brukere og engangskoder</h2><p class="hint">Gi en engangskode til den som skal bruke Rørkassa. Koden virker én gang og gjelder i 14 dager.</p></div>
 <div class="rk-block rk-push" id="rk-push">${pushInner()}</div>
 ${reqs.length?`<div class="rk-block rk-requests"><h3>Vil ha engangskode (${reqs.length})</h3><ul class="rk-list">${reqs.map(r=>`<li class="rk-row"><div><b>${esc(r.name)}</b><small>${esc(r.email)}${r.phone?' · '+esc(r.phone):''} · ${esc(dtt(r.created_at))}</small>${r.note?`<small class="rk-req-note">«${esc(r.note)}»</small>`:''}</div><div class="rk-actions"><button class="btn primary sm" type="button" data-auth-action="req-code" data-id="${esc(r.id)}">${ic('ticket')} Lag kode</button><button class="btn ghost sm" type="button" data-auth-action="req-done" data-id="${esc(r.id)}">Fjern</button></div></li>`).join('')}</ul></div>`:''}
 ${a.loaded?(()=>{const fb=a.feedback||[],fbNew=fb.filter(f=>!f.read_at).length;return `<div class="rk-block rk-feedback"><h3>Tilbakemeldinger (${fbNew?fbNew+' nye av '+fb.length:fb.length})</h3>${fb.length?`<ul class="rk-list">${fb.slice(0,60).map(f=>`<li class="rk-row${f.read_at?' is-used':''}"><div><b>${esc(f.name||'Uten navn')}</b>${f.rating?` <span class="rk-stars" aria-label="${f.rating} av 5">${'★'.repeat(f.rating)}${'☆'.repeat(5-f.rating)}</span>`:''}${f.is_user?' <span class="pill">Bruker</span>':''}${f.read_at?'':' <span class="pill on">Ny</span>'}<small>${esc(dtt(f.created_at))}${f.contact?' · '+esc(f.contact):''}</small>${f.message?`<p class="rk-fb-text">${esc(f.message)}</p>`:''}${f.wish?`<p class="rk-fb-text"><b>Ønsker seg:</b> ${esc(f.wish)}</p>`:''}</div><div class="rk-actions">${f.read_at?'':`<button class="btn sm" type="button" data-auth-action="fb-read" data-id="${esc(f.id)}">Merk som lest</button>`}${isSuper()?`<button class="btn ghost sm" type="button" data-auth-action="fb-del" data-id="${esc(f.id)}">Slett</button>`:''}</div></li>`).join('')}</ul>`:'<p class="hint">Ingen tilbakemeldinger ennå. Folk kan gi tilbakemelding fra knappen nederst på hver side, eller via lenken rorkassa.net/#tilbakemelding.</p>'}</div>`;})():''}
 <form id="rk-codeform\" class="stack" novalidate><div class="g2"><div class="field"><label for="rk-code-note">Til hvem</label><input id="rk-code-note" name="note" maxlength="80" autocomplete="off" placeholder="F.eks. Magnus" value="${esc(a.form.note)}"></div><div class="field"><label for="rk-code-email">Bare for e-post <span class="u">(valgfritt)</span></label><input id="rk-code-email" name="email" type="email" inputmode="email" autocomplete="off" autocapitalize="off" placeholder="navn@firma.no" value="${esc(a.form.email)}"></div></div><div class="actions"><button class="btn primary" type="submit">${ic('ticket')} Lag engangskode</button></div></form>
 ${nc?`<div class="rk-newcode" role="status"><p class="eyebrow">NY ENGANGSKODE${nc.note?' TIL '+esc(nc.note.toUpperCase()):''}</p><div class="rk-codebig">${esc(fmtCode(nc.code))}</div><p class="hint">Gjelder til ${esc(dt(nc.expires))}. Send den til personen, for eksempel på SMS.</p><div class="actions">${nc.phone?`<a class="btn primary" href="sms:${esc(nc.phone.replace(/[^0-9+]/g,''))}?&body=${esc(encodeURIComponent(inviteText(nc)))}">${ic('share')} Send SMS</a>`:''}${nc.email?`<a class="btn${nc.phone?'':' primary'}" href="mailto:${esc(nc.email)}?subject=${esc(encodeURIComponent('Engangskode til Rørkassa'))}&body=${esc(encodeURIComponent(inviteText(nc)))}">Send e-post</a>`:''}${canShare?`<button class="btn${nc.phone||nc.email?'':' primary'}" type="button" data-auth-action="code-share">${ic('share')} Del</button>`:''}<button class="btn" type="button" data-auth-action="code-copy">${ic('copy')} Kopier melding</button><button class="btn ghost" type="button" data-auth-action="code-done">Ferdig</button></div></div>`:''}
 ${a.err?`<p class="inline-error" role="alert">${esc(a.err)}</p>`:''}
 ${a.loading&&!a.loaded?'<p class="hint">Henter brukere og koder …</p>':''}
 ${a.loaded?`<div class="rk-block"><h3>Engangskoder</h3>${codes.length?`<ul class="rk-list">${codes.map(c=>`<li class="rk-row${c.used_at?' is-used':''}"><div><b class="rk-code">${esc(fmtCode(c.code))}</b>${c.note?` <span class="rk-note">${esc(c.note)}</span>`:''}${c.role==='super_admin'?' <span class="pill">Super admin</span>':''}<small>${codeStatus(c)}</small></div>${c.used_at?'':`<button class="btn ghost sm" type="button" data-auth-action="code-del" data-code="${esc(c.code)}">Slett</button>`}</li>`).join('')}</ul>`:'<p class="hint">Ingen engangskoder ennå.</p>'}</div>
 <div class="rk-block"><h3>Brukere (${users.length})</h3><ul class="rk-list">${users.map(u=>{
  const self=u.id===me,locked=u.role==='super_admin'||self,conf=a.confirm===u.id,temp=a.temp&&a.temp.id===u.id;
  return `<li class="rk-row${u.blocked?' is-blocked':''}"><div><b>${esc(u.name||u.email)}</b>${u.role!=='user'?` <span class="pill">${esc(ROLE[u.role])}</span>`:''}${u.blocked?' <span class="pill rk-bad">Sperret</span>':''}${self?' <span class="pill on">Deg</span>':''}<small>${esc(u.email)} · ${u.last_sign_in_at?'sist innlogget '+esc(dtt(u.last_sign_in_at)):'aldri logget inn'}</small></div>${locked?'':conf?`<div class="rk-actions"><button class="btn danger sm" type="button" data-auth-action="user-del-yes" data-id="${esc(u.id)}">Slett for godt</button><button class="btn sm" type="button" data-auth-action="confirm-no">Avbryt</button></div>`:`<div class="rk-actions"><button class="btn sm" type="button" data-auth-action="${u.blocked?'user-unblock':'user-block'}" data-id="${esc(u.id)}">${u.blocked?'Åpne':'Sperr'}</button><button class="btn sm" type="button" data-auth-action="user-pw" data-id="${esc(u.id)}">Nytt passord</button>${isSuper()?`<button class="btn ghost sm" type="button" data-auth-action="user-del" data-id="${esc(u.id)}">Slett</button>`:''}</div>`}
  ${temp?`<div class="rk-temp" role="status"><p>Nytt passord for ${esc(u.email)}:</p><code>${esc(a.temp.pw)}</code><p class="hint">Gi det til brukeren. De er logget ut overalt, og kan endre passordet under Innstillinger → Konto.</p><button class="btn sm" type="button" data-auth-action="temp-copy">${ic('copy')} Kopier</button></div>`:''}</li>`;}).join('')}</ul></div>
 <div class="rk-block"><h3>Gjester uten bruker (${a.guests.length})</h3><p class="hint">Folk som bruker Rørkassa uten å logge inn, med navnet de skrev. Én linje per telefon eller PC.</p>${a.guests.length?`<ul class="rk-list">${a.guests.map(g=>`<li class="rk-row"><div><b>${esc(g.name)}</b><small>Sist brukt ${esc(dtt(g.last_seen))} · ${g.days} ${g.days===1?'dag':'dager'} · første gang ${esc(dt(g.first_seen))}</small></div>${isSuper()?`<div class="rk-actions"><button class="btn ghost sm" type="button" data-auth-action="guest-del" data-id="${esc(g.id)}">Slett</button></div>`:''}</li>`).join('')}</ul>`:'<p class="hint">Ingen gjester ennå.</p>'}</div>`:''}`;
}
function guestInner(){
 const g=guest(),nm=cleanName(g.name);
 return `<h2>Konto</h2><div class="storage-row rk-who">${ic('user')}<div><b>${nm?esc(nm):'Ikke logget inn'}</b><small>${nm?'Uten bruker · ':''}Du trenger ikke bruker for å bruke Rørkassa. Jobber, timer og notater lagres på denne enheten.</small></div></div>
 ${A.nameOpen?`<form id="rk-guestname-form" class="stack" novalidate><div class="field"><label for="rk-newname">Navn</label><input id="rk-newname" name="name" maxlength="60" autocomplete="name" autocapitalize="words" value="${esc(nm)}"></div><div class="actions"><button class="btn primary" type="submit">Lagre navn</button><button class="btn" type="button" data-auth-action="name-edit">Avbryt</button></div></form>`:`<div class="actions"><button class="btn" type="button" data-auth-action="name-edit">Endre navn</button></div>`}
 <p class="hint">Bruker trengs bare for bildesøk av deler. Ny bruker trenger en engangskode fra ${esc(ADMIN)}.</p>
 <div class="actions"><button class="btn primary" type="button" data-auth-action="open" data-mode="login">${ic('user')} Logg inn</button><button class="btn" type="button" data-auth-action="open" data-mode="signup">Ny bruker</button></div>${privacyHTML()}`;
}
function settingsHTML(){
 if(!ON)return '';
 if(!isLoggedIn())return `<div class="rk-settings"><section class="stack card rk-account" id="rk-account">${guestInner()}</section></div>`;
 return `<div class="rk-settings"><section class="stack card rk-account" id="rk-account">${accountInner()}</section>${isSuper()?'<section class="stack card rk-activity" id="rk-activity" aria-label="Aktivitet på nettsiden"></section>':''}${isAdmin()?`<section class="stack card rk-admin" id="rk-admin">${adminInner()}</section>`:''}</div>`;
}
function paintSettings(){
 const acc=$('rk-account');if(!acc)return;
 if(isAdmin()!==!!$('rk-admin')){if(bridge&&bridge.refresh)bridge.refresh();return;}
 acc.innerHTML=isLoggedIn()?accountInner():guestInner();
 paintAdmin();
}
/* ---------- Personknappen øverst ---------- */
function paintUserBtn(){
 if(!ON||!doc.body)return;
 const host=doc.querySelector('.top-right');if(!host)return;
 let b=$('rk-userbtn');
 if(!b){b=doc.createElement('button');b.id='rk-userbtn';b.type='button';b.className='rk-userbtn';b.dataset.authAction='userbtn';host.insertBefore(b,host.querySelector('.theme-toggle'));}
 const inn=isLoggedIn(),acc=A.access||{},s=A.session||storedSession(),who=acc.name||acc.email||(s&&s.user&&s.user.email)||'';
 b.classList.toggle('is-in',inn);
 b.innerHTML=ic('user')+`<span>${inn?'Konto':'Logg inn'}</span>`;
 b.setAttribute('aria-label',inn?`Konto: ${who||'innlogget'}`:'Logg inn (valgfritt)');
 b.title=inn?(who||'Konto'):'Logg inn (valgfritt)';
}
async function callFunction(name,body){
 if(!ON)throw Error('Innloggingen er slått av.');
 const c=await client();
 const {data}=await c.auth.getSession();
 const token=data&&data.session&&data.session.access_token;
 if(!token){const e=Error('Logg inn for å bruke bildesøket.');e.code='login';throw e;}
 let res;
 try{res=await fetch(CFG.url.replace(/\/$/,'')+'/functions/v1/'+name,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,apikey:CFG.key},body:JSON.stringify(body)});}
 catch(err){const e=Error('Får ikke kontakt. Sjekk at du er på nett.');e.code='offline';throw e;}
 const out=await res.json().catch(()=>null);
 if(!res.ok){const e=Error(out&&out.message||'Tjenesten svarte med en feil ('+res.status+').');e.code=out&&out.error||String(res.status);if(e.code==='login')localOut('expired');throw e;}
 return out;
}
function paintAdmin(){const el=$('rk-admin');if(el)el.innerHTML=adminInner();}
function afterRender(){if($('rk-activity')&&root.RorkassaActivity)root.RorkassaActivity.mount($('rk-activity'));if($('rk-admin')){if(!A.adm.loaded&&!A.adm.loading)loadAdmin();pushRefresh();}}

/* ---------- Push-varsler til admin (versjon 8.7) ---------- */
const VAPID=CFG.vapid||'';
const isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const isStandalone=()=>{try{return matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;}catch(e){return false;}};
const isApp=()=>{try{return !!(root.Capacitor&&typeof root.Capacitor.isNativePlatform==='function'&&root.Capacitor.isNativePlatform())||/RorkassaApp/.test(navigator.userAgent);}catch(e){return false;}};
const pushOK=()=>!!(VAPID&&'serviceWorker' in navigator&&'PushManager' in root&&'Notification' in root);
function b64u(s){s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';const b=atob(s),o=new Uint8Array(b.length);for(let i=0;i<b.length;i++)o[i]=b.charCodeAt(i);return o;}
function deviceLabel(){const ua=navigator.userAgent;return (/iPhone/.test(ua)?'iPhone':/iPad/.test(ua)||isIOS?'iPad':/Android/.test(ua)?'Android':/Mac/.test(ua)?'Mac':/Windows/.test(ua)?'PC':'Enhet')+' · '+new Date().toLocaleDateString('nb-NO');}
function pushInner(){
 const p=A.push,st=p.state;
 const head=`<h3>${ic('bell')} Varsler på telefonen</h3><p class="hint">Få varsel når noen ber om engangskode, lager bruker, eller begynner å bruke Rørkassa med navnet sitt uten bruker.</p>`;
 let body='';
 if(st==='ios-app')body=`<p class="rk-push-note">Varsler virker ikke i Rørkassa-appen ennå. Åpne rorkassa.net i Safari, legg den til på Hjem-skjermen og slå på varsler der.</p>`;
 else if(st==='ios-home')body=`<p class="rk-push-note">På iPhone må Rørkassa åpnes fra Hjem-skjermen for å kunne gi varsler (iOS 16.4 eller nyere). Åpne Rørkassa fra ikonet på Hjem-skjermen og kom tilbake hit.</p>`;
 else if(st==='unsupported')body=`<p class="rk-push-note">Denne nettleseren kan ikke gi varsler. Bruk Rørkassa fra Hjem-skjermen på telefonen, eller Chrome, Edge eller Safari på PC.</p>`;
 else if(st==='denied')body=`<p class="rk-push-note">Varsler er blokkert for Rørkassa på denne enheten. På iPhone: Innstillinger → Varslinger → Rørkassa → Tillat varslinger. Kom tilbake hit etterpå.</p>`;
 else if(st==='on')body=`<p class="rk-push-on">${ic('check')} Varsler er på for denne enheten.</p><div class="actions"><button class="btn sm" type="button" data-auth-action="push-test">Send testvarsel</button><button class="btn ghost sm" type="button" data-auth-action="push-off">Slå av</button></div>`;
 else if(st==='busy'||st==='unknown')body=`<p class="hint">Sjekker varsler …</p>`;
 else body=`<div class="actions"><button class="btn primary" type="button" data-auth-action="push-on">${ic('bell')} Slå på varsler på denne enheten</button></div>`;
 return head+body+(p.err?`<p class="inline-error" role="alert">${esc(p.err)}</p>`:'');
}
function paintPush(){const el=$('rk-push');if(el)el.innerHTML=pushInner();}
async function saveSub(sub){const j=sub.toJSON();const c=await client();const {error}=await c.rpc('rk_push_save',{p_endpoint:j.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth,p_label:deviceLabel()});if(error)throw error;}
async function pushRefresh(){
 const p=A.push;if(p.state==='busy')return;
 if(!pushOK()){p.state=isApp()?'ios-app':isIOS&&!isStandalone()?'ios-home':'unsupported';return paintPush();}
 if(Notification.permission==='denied'){p.state='denied';return paintPush();}
 try{
  const reg=await navigator.serviceWorker.getRegistration('/');
  const sub=reg&&await reg.pushManager.getSubscription();
  p.state=sub&&Notification.permission==='granted'?'on':'off';
  if(sub&&p.state==='on'&&!p.synced){p.synced=true;saveSub(sub).catch(()=>{p.synced=false;});}
 }catch(e){p.state='off';}
 paintPush();
}
async function pushOn(){
 const p=A.push;p.err='';
 let perm;
 try{perm=await Notification.requestPermission();}catch(e){perm=Notification.permission;}
 if(perm!=='granted'){p.state=perm==='denied'?'denied':'off';if(perm!=='denied')p.err='Trykk «Tillat» når telefonen spør, ellers kommer ingen varsler.';return paintPush();}
 p.state='busy';paintPush();
 try{
  const reg=await navigator.serviceWorker.register('/sw.js',{scope:'/'});
  await navigator.serviceWorker.ready;
  let sub=await reg.pushManager.getSubscription();
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(VAPID)});
  await saveSub(sub);p.synced=true;p.state='on';toast('Varsler er slått på. Trykk «Send testvarsel» for å prøve.');
 }catch(e){p.state='off';p.err='Kunne ikke slå på varsler: '+(e&&e.message||e);}
 paintPush();
}
async function pushOff(){
 const p=A.push;p.err='';p.state='busy';paintPush();
 try{
  const reg=await navigator.serviceWorker.getRegistration('/');const sub=reg&&await reg.pushManager.getSubscription();
  if(sub){const ep=sub.endpoint;await sub.unsubscribe().catch(()=>{});const c=await client();await c.rpc('rk_push_delete',{p_endpoint:ep});}
  p.state='off';p.synced=false;toast('Varsler er slått av for denne enheten');
 }catch(e){p.state='off';p.err=mapErr(e);}
 paintPush();
}
async function pushTest(b){
 if(b)b.disabled=true;
 try{const out=await callFunction('varsle',{test:true});toast(out&&out.sent?'Testvarsel sendt. Det kommer om et øyeblikk.':'Fant ingen enhet med varsler. Slå av og på igjen.');}
 catch(e){toast(e.message||'Testvarselet kunne ikke sendes');}
 finally{if(b)b.disabled=false;}
}
// Trykk på et varsel: hopp til riktig side i appen som allerede er åpen.
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{const d=e.data;if(d&&d.type==='rk-open'){try{const u=new URL(d.url,location.href);if(u.hash&&u.hash!==location.hash)location.hash=u.hash;}catch(err){}}});
async function loadAdmin(){
 const a=A.adm;a.loading=true;a.err='';paintAdmin();
 try{
  const c=await client();
  const [codes,users,guests,reqs,fb]=await Promise.all([c.rpc('rk_list_codes'),c.rpc('rk_list_users'),c.rpc('rk_list_guests'),c.rpc('rk_list_requests'),c.rpc('rk_list_feedback')]);
  if(codes.error)throw codes.error;if(users.error)throw users.error;
  a.codes=codes.data||[];a.users=users.data||[];a.guests=guests.error?[]:(guests.data||[]);a.requests=reqs.error?[]:(reqs.data||[]);a.feedback=fb.error?[]:(fb.data||[]);a.loaded=true;
 }catch(e){a.err=mapErr(e);}
 a.loading=false;paintAdmin();
}
async function adminCall(fn,args,ok){
 const a=A.adm;a.err='';
 try{const c=await client();const {error,data}=await c.rpc(fn,args);if(error)throw error;if(ok)toast(ok);await loadAdmin();return data;}
 catch(e){a.err=mapErr(e);paintAdmin();return null;}
}
function tempPassword(){const s='abcdefghjkmnpqrstuvwxyz23456789',r=new Uint32Array(10);crypto.getRandomValues(r);let o='';for(let i=0;i<10;i++){o+=s[r[i]%s.length];if(i===4)o+='-';}return o;}
function inviteText(nc){return `Hei${nc.note?' '+nc.note:''}! Her er engangskoden din til Rørkassa: ${fmtCode(nc.code)}\n\n1. Åpne ${location.origin}\n2. Trykk «Ny bruker»\n3. Skriv inn koden, navnet ditt, e-post og et passord.\n\nKoden virker én gang og gjelder til ${dt(nc.expires)}.`;}
function copy(text,ok){
 if(bridge&&bridge.copy)return bridge.copy(text,ok);
 (navigator.clipboard?navigator.clipboard.writeText(text):Promise.reject()).then(()=>toast(ok)).catch(()=>toast('Kunne ikke kopiere'));
}
function toast(msg){
 if(bridge&&bridge.toast)return bridge.toast(msg);
 const t=$('toast');if(!t)return;t.textContent=msg;t.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>{t.hidden=true;},3200);
}

/* ---------- Hendelser ---------- */
doc.addEventListener('input',e=>{const t=e.target;if(t.id&&t.closest&&t.closest('#rk-auth'))A.f[t.id]=t.value;if(t.id==='rk-code-note')A.adm.form.note=t.value;if(t.id==='rk-code-email')A.adm.form.email=t.value;});
doc.addEventListener('submit',async e=>{
 const f=e.target;if(!f.id||!f.id.startsWith('rk-'))return;
 e.preventDefault();if(A.busy)return;
 if(f.id==='rk-guest'){
  const name=cleanName(f.name.value);
  if(name.length<2)return setStatus('Skriv navnet ditt (minst 2 tegn).');
  saveGuestName(name);unlock();toast(`Velkommen, ${name.split(' ')[0]}!`);return;
 }
 if(f.id==='rk-guestname-form'){
  const name=cleanName(f.name.value);
  if(name.length<2){toast('Skriv navnet ditt (minst 2 tegn).');return;}
  saveGuestName(name);A.nameOpen=false;paintSettings();toast('Navnet er endret');return;
 }
 if(f.id==='rk-request')return doRequest(f);
 if(f.id==='rk-login')return doLogin(f);
 if(f.id==='rk-signup')return doSignup(f);
 if(f.id==='rk-forgot')return doForgot(f);
 if(f.id==='rk-recovery')return doRecovery(f);
 if(f.id==='rk-delform'){
  if(A.busy)return;
  if(String(f.delconfirm.value||'').trim().toUpperCase()!=='SLETT'){A.delErr='Skriv SLETT i feltet for å bekrefte.';paintSettings();setTimeout(()=>$('rk-delconfirm')?.focus(),50);return;}
  return doDeleteAccount(f);
 }
 if(f.id==='rk-pwform'){
  const pw=f.newpw.value,pw2=f.newpw2.value;
  A.pwErr=pw.length<8?'Passordet må ha minst 8 tegn.':pw!==pw2?'Passordene er ikke like.':'';
  if(A.pwErr){paintSettings();return;}
  setBusy(f,true);
  try{const c=await client();const {error}=await c.auth.updateUser({password:pw});if(error)throw error;A.pwOpen=false;A.pwErr='';paintSettings();toast('Passordet er endret');}
  catch(err){A.pwErr=mapErr(err);paintSettings();}
  finally{A.busy=false;}
  return;
 }
 if(f.id==='rk-codeform'){
  const note=f.note.value.trim(),email=f.email.value.trim();
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){A.adm.err='E-postadressen ser ikke riktig ut.';paintAdmin();return;}
  setBusy(f,true);
  const code=await adminCall('rk_create_code',{p_note:note||null,p_email:email||null,p_days:14});
  A.busy=false;
  if(code){A.adm.newCode={code,note,email,expires:new Date(Date.now()+14*864e5).toISOString()};A.adm.form={note:'',email:''};paintAdmin();$('rk-admin')?.querySelector('.rk-newcode')?.scrollIntoView({behavior:'smooth',block:'center'});}
 }
});
doc.addEventListener('click',async e=>{
 const b=e.target.closest&&e.target.closest('[data-auth-action]');if(!b)return;
 const act=b.dataset.authAction,a=A.adm;
 switch(act){
  case 'mode':A.mode=b.dataset.mode;A.err='';A.msg='';renderScreen();break;
  case 'eye':{const i=$(b.dataset.for);if(i){const show=i.type==='password';i.type=show?'text':'password';b.setAttribute('aria-label',show?'Skjul passord':'Vis passord');b.classList.toggle('on',show);}break;}
  case 'logout':{b.disabled=true;const nm=A.access&&A.access.name||'';try{const c=await client();await c.auth.signOut({scope:'local'});}catch(err){}try{localStorage.removeItem(KEY);}catch(err){}A.session=null;A.access=null;writeJSON(ACC,null);A.adm=freshAdmin();A.pwOpen=false;A.delOpen=false;A.delErr='';A.err='';A.msg='';toast('Du er logget ut. Jobber og timer ligger fortsatt på enheten.');changed();if(needName())toAppOrName(nm);else guestPing(true);break;}
  case 'del-toggle':A.delOpen=!A.delOpen;A.delErr='';paintSettings();if(A.delOpen)setTimeout(()=>{const z=$('rk-delform');if(z)z.scrollIntoView({behavior:'smooth',block:'center'});},50);break;
  case 'name-edit':A.nameOpen=!A.nameOpen;paintSettings();if(A.nameOpen)setTimeout(()=>$('rk-newname')?.focus(),50);break;
  case 'guest-del':adminCall('rk_delete_guest',{p_id:b.dataset.id},'Gjesten er slettet');break;
  case 'fb-read':adminCall('rk_feedback_read',{p_id:Number(b.dataset.id),p_read:true});break;
  case 'fb-del':adminCall('rk_feedback_delete',{p_id:Number(b.dataset.id)},'Tilbakemeldingen er slettet');break;
  case 'push-on':pushOn();break;
  case 'push-off':pushOff();break;
  case 'push-test':pushTest(b);break;
  case 'req-done':adminCall('rk_handle_request',{p_id:Number(b.dataset.id)},'Forespørselen er fjernet');break;
  case 'req-code':{
   const r=(a.requests||[]).find(x=>String(x.id)===b.dataset.id);if(!r)break;b.disabled=true;
   const code=await adminCall('rk_create_code',{p_note:r.name,p_email:r.email,p_days:14});
   if(code){await adminCall('rk_handle_request',{p_id:r.id});a.newCode={code,note:r.name,email:r.email,phone:r.phone||'',expires:new Date(Date.now()+14*864e5).toISOString()};paintAdmin();$('rk-admin')?.querySelector('.rk-newcode')?.scrollIntoView({behavior:'smooth',block:'center'});}
   else b.disabled=false;
   break;
  }
  case 'open':openLogin(b.dataset.mode);break;
  case 'close':if(A.mode==='request'){A.mode='signup';A.err='';A.msg='';renderScreen();}else if(A.mode==='recovery'||!needName())unlock();else{A.mode='guest';A.err='';A.msg='';renderScreen();}break;
  case 'userbtn':if(isLoggedIn()){if(location.hash!=='#oppsett')location.hash='oppsett';setTimeout(()=>$('rk-account')?.scrollIntoView({behavior:'smooth',block:'start'}),120);}else openLogin('login');break;
  case 'pw-toggle':A.pwOpen=!A.pwOpen;A.pwErr='';paintSettings();if(A.pwOpen)setTimeout(()=>$('rk-newpw')?.focus(),50);break;
  case 'code-copy':if(a.newCode)copy(inviteText(a.newCode),'Meldingen med koden er kopiert');break;
  case 'code-share':if(a.newCode&&navigator.share)navigator.share({title:'Engangskode til Rørkassa',text:inviteText(a.newCode)}).catch(()=>{});break;
  case 'code-done':a.newCode=null;paintAdmin();break;
  case 'code-del':adminCall('rk_delete_code',{p_code:b.dataset.code},'Engangskoden er slettet');break;
  case 'user-block':adminCall('rk_set_blocked',{p_user:b.dataset.id,p_blocked:true},'Brukeren er sperret og logget ut');break;
  case 'user-unblock':adminCall('rk_set_blocked',{p_user:b.dataset.id,p_blocked:false},'Brukeren er åpnet igjen');break;
  case 'user-pw':{const pw=tempPassword(),id=b.dataset.id;const ok=await adminCall('rk_set_password',{p_user:id,p_password:pw});if(ok!==null||!a.err){a.temp={id,pw};paintAdmin();}break;}
  case 'temp-copy':if(a.temp)copy(a.temp.pw,'Passordet er kopiert');break;
  case 'user-del':a.confirm=b.dataset.id;paintAdmin();break;
  case 'confirm-no':a.confirm=null;paintAdmin();break;
  case 'user-del-yes':a.confirm=null;adminCall('rk_delete_user',{p_user:b.dataset.id},'Brukeren er slettet');break;
 }
});

if(ON){
 const start=()=>{renderScreen();paintUserBtn();if(storedSession()||recovery||A.mode==='loading'||(isLocked()&&A.mode!=='guest'))init();else guestPing(false);};
 if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',start,{once:true});
 else start();
}
doc.addEventListener('keydown',e=>{if(e.key!=='Escape'||!isLocked()||A.mode==='loading'||A.mode==='guest'||!$('rk-auth'))return;if(needName()&&A.mode!=='recovery'){A.mode='guest';A.err='';A.msg='';renderScreen();}else unlock();});

/* ---------- Tilbakemelding (versjon 8.8) ---------- */
async function sendFeedback(p){
 const args={p_rating:p.rating||null,p_message:p.message||null,p_wish:p.wish||null,p_name:p.name||null,p_contact:p.contact||null,p_guest:guest().id||null,p_version:p.version||null};
 if(isLoggedIn()){try{const c=await client();const {data,error}=await c.rpc('rk_send_feedback',args);if(!error)return data;}catch(e){}}
 const res=await fetch(CFG.url.replace(/\/$/,'')+'/rest/v1/rpc/rk_send_feedback',{method:'POST',headers:{'Content-Type':'application/json',apikey:CFG.key},body:JSON.stringify(args)});
 const out=await res.json().catch(()=>null);
 if(!res.ok)throw Error(out&&out.message||'offline');
 return out;
}
/* ---------- Versjon 9.1: felles kall til databasen (aktivitet og deling) ---------- */
// Innlogget: kallet sendes med brukerens nøkkel, så databasen vet hvem det er. Ellers som gjest.
async function rpc(fn,args,opt){
 opt=opt||{};if(!ON)throw Error('offline');
 let token=null;
 if(isLoggedIn()){
  if(!opt.keepalive&&sb){try{const {data}=await sb.auth.getSession();token=data&&data.session&&data.session.access_token;}catch(e){}}
  if(!token){const s=A.session||storedSession();token=s&&s.access_token||null;}
 }
 const headers={'Content-Type':'application/json',apikey:CFG.key};
 if(token)headers.Authorization='Bearer '+token;
 const res=await fetch(CFG.url.replace(/\/$/,'')+'/rest/v1/rpc/'+fn,{method:'POST',headers,body:JSON.stringify(args||{}),keepalive:!!opt.keepalive});
 const out=await res.json().catch(()=>null);
 if(!res.ok){const e=Error(out&&out.message||'offline');e.status=res.status;throw e;}
 return out;
}
function guestId(){const g=guest();if(!g.id&&ON&&!isLoggedIn()){g.id=newUUID();writeJSON(GUEST,g);}return g.id||null;}
function privacyHTML(){return '<p class="rk-privacy">Rørkassa lagrer IP-adressen din (og omtrentlig sted ut fra den: land, by og kommune), hvor lenge du bruker siden og hva du bruker den til (sider, søk og funksjoner) – både med bruker og som gjest. Det brukes for å gjøre Rørkassa bedre og for å hindre misbruk, blant annet at samme person lager flere kontoer. Bare eieren av Rørkassa ser det.</p>';}
root.RorkassaAuth={
 enabled:ON,
 connect(b){bridge=b;paintUserBtn();},
 settingsHTML,afterRender,
 isLocked,isLoggedIn,openLogin,callFunction,
 functionURL:name=>CFG.url.replace(/\/$/,'')+'/functions/v1/'+name,
 publicKey:()=>CFG.key,
 async accessToken(){if(!ON)return '';try{const c=await client();const {data}=await c.auth.getSession();return (data&&data.session&&data.session.access_token)||'';}catch(e){return '';}},
 guestName:()=>cleanName(guest().name),
 sendFeedback,
 user:()=>A.access?{email:A.access.email,name:A.access.name,role:A.access.role,uid:A.access.uid}:null,
 rpc,guestId,isSuper,
 uid:()=>isLoggedIn()?((A.access&&A.access.uid)||(A.session&&A.session.user&&A.session.user.id)||null):null
};
})(globalThis);
