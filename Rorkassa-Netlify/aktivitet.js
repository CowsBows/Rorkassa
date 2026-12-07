/* Rørkassa 9.1 – aktivitet på nettsiden.
   1) Teller besøk, tid i bruk, hvilke sider og funksjoner som brukes, og hva folk søker etter.
      Sendes samlet til Supabase (rk_hit) omtrent hvert minutt og når appen legges bort.
      Databasen lagrer også IP-adressen – både for innloggede og gjester – for å se om samme person
      lager flere kontoer eller gjestebrukere.
   2) Oversikten under Innstillinger → Aktivitet. Bare super admin ser den (sjekkes i databasen). */
(function(root){
'use strict';
const doc=root.document;
const SKEY='rorkassa.okt.v1',QKEY='rorkassa.oktKo.v1',OFF='rorkassa.ikkeTell.v1';
const IDLE_NEW=30*60e3;      // ny økt etter 30 min uten bruk
const ACTIVE_WINDOW=3*60e3;  // tid teller bare når noen har rørt skjermen de siste 3 minuttene
const rd=k=>{try{return JSON.parse(localStorage.getItem(k)||'null');}catch(e){return null;}};
const wr=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v));}catch(e){}};
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const auth=()=>root.RorkassaAuth||null;
const on=()=>{const a=auth();return !!(a&&a.enabled&&typeof a.rpc==='function');};
function uuid(){try{if(crypto.randomUUID)return crypto.randomUUID();}catch(e){}const b=new Uint8Array(16);crypto.getRandomValues(b);b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;}
const standalone=()=>{try{return matchMedia('(display-mode: standalone)').matches||navigator.standalone===true||!!(root.Capacitor&&typeof root.Capacitor.isNativePlatform==='function'&&root.Capacitor.isNativePlatform())||/RorkassaApp/.test(navigator.userAgent);}catch(e){return false;}};

/* ---------- Telleren ---------- */
/* 9.9.51: testnettlesere (automatisert) og lokale kopier telles ikke – ellers dukker utviklerens testmaskin opp som besøkende. */
const TEST=(()=>{try{return navigator.webdriver===true||/^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(location.hostname);}catch(e){return false;}})();
const T={queue:Array.isArray(rd(QKEY))?rd(QKEY).slice(-200):[],activeMs:0,visibleAt:doc.visibilityState==='visible'?Date.now():0,lastTouch:Date.now(),sending:false,stopped:!!rd(OFF)||TEST,timer:null,lastView:'',pending:null,pendingT:null,lastSearch:''};
function session(){
 const a=auth(),uid=a&&a.uid?a.uid():null;
 let s=rd(SKEY);const now=Date.now();
 if(!s||!s.id||now-(s.last||0)>IDLE_NEW||(s.uid||null)!==(uid||null)){s={id:uuid(),start:now,last:now,uid:uid||null,isNew:true};}
 s.last=now;wr(SKEY,s);return s;
}
function addActive(){
 const now=Date.now();
 if(T.visibleAt){const touched=now-T.lastTouch<ACTIVE_WINDOW;if(touched)T.activeMs+=Math.min(now-T.visibleAt,ACTIVE_WINDOW);T.visibleAt=now;}
}
function push(kind,name,count){
 if(T.stopped)return;
 name=String(name||'').trim().slice(0,100);if(!name)return;
 const ev={k:kind,n:name,t:Date.now()};if(Number.isFinite(count))ev.c=count;
 T.queue.push(ev);if(T.queue.length>200)T.queue.splice(0,T.queue.length-200);
 wr(QKEY,T.queue);
 schedule(kind==='load'?2500:20000);
}
function schedule(ms){if(T.stopped)return;if(T.timer&&ms>=20000)return;clearTimeout(T.timer);T.timer=setTimeout(()=>{T.timer=null;send(false);},ms);}
async function send(leaving){
 if(T.stopped||!on()||T.sending)return;
 /* 9.9.52: ingenting sendes før personen har skrevet navnet sitt – da står det aldri «Gjest» uten navn */
 {const a=auth();if(a&&typeof a.needName==='function'&&a.needName()){schedule(5000);return;}}
 if(T.pending&&leaving)flushSearch();
 addActive();
 const a=auth(),secs=Math.round(T.activeMs/1000);
 if(!T.queue.length&&secs<5)return;
 if(!navigator.onLine)return;
 const s=session(),batch=T.queue.slice(0,40),now=Date.now();
 const args={p_session:s.id,p_guest:a.uid&&a.uid()?null:(a.guestId?a.guestId():null),p_src:standalone()?'hjemskjerm':'nettleser',p_active:Math.min(secs,180),p_events:batch.map(e=>{const o={k:e.k,n:e.n,ago:Math.max(0,Math.round((now-e.t)/1000))};if(e.c!=null)o.c=e.c;return o;})};
 T.sending=true;
 const usedMs=T.activeMs;T.activeMs=0;
 try{
  let r=await a.rpc('rk_hit',args,{keepalive:!!leaving});
  if(r==='rotate'){wr(SKEY,null);args.p_session=session().id;r=await a.rpc('rk_hit',args,{keepalive:!!leaving});}
  if(r==='self'){stop(true);return;}
  T.queue.splice(0,batch.length);wr(QKEY,T.queue.length?T.queue:null);
  if(T.queue.length)schedule(1500);
 }catch(e){T.activeMs+=usedMs;}
 finally{T.sending=false;}
}
// Eieren (super admin) telles ikke – databasen svarer «self», og da slutter telleren på denne enheten.
function stop(forever){T.stopped=true;T.queue=[];wr(QKEY,null);clearTimeout(T.timer);if(forever)wr(OFF,1);}
function resume(){if(TEST)return;wr(OFF,null);T.stopped=false;}

// Søk: bare det endelige søket telles («kob», «kobb», «kobber» blir ett søk).
function searchDone(q,count,kind){
 q=String(q||'').trim().replace(/\s+/g,' ');if(q.length<2||T.stopped)return;
 const p=T.pending;
 if(p&&p.q.toLowerCase()===q.toLowerCase()){p.c=count;}
 else{
  if(p&&!(q.toLowerCase().startsWith(p.q.toLowerCase())||p.q.toLowerCase().startsWith(q.toLowerCase())))flushSearch();
  T.pending={q,c:count,k:kind==='need'?'need':'search'};
 }
 clearTimeout(T.pendingT);T.pendingT=setTimeout(flushSearch,6000);
}
function flushSearch(){
 clearTimeout(T.pendingT);const p=T.pending;T.pending=null;if(!p)return;
 const key=p.k+'|'+p.q.toLowerCase();if(key===T.lastSearch)return;T.lastSearch=key;
 push(p.k,p.q,Number.isFinite(p.c)?p.c:undefined);
}
function view(name){name=String(name||'');if(!name||name===T.lastView)return;T.lastView=name;push('view',name);}
function action(name){push('action',name);}

/* Hva som telles som «funksjoner». Bare kjente knapper, med korte navn. */
const ACT={
 'item-add':'legg-i-jobb','remote-add':'legg-i-jobb','catalog-add':'legg-i-jobb','assembly-add':'legg-i-jobb','utst-add':'legg-i-jobb',
 'remote-save':'lagre-vare','catalog-save':'lagre-vare','ni-save':'lagre-vare','ni-save-add':'lagre-vare',
 'copy-order':'kopier-bestilling','order-copy':'kopier-bestilling','order-mail':'send-bestilling','order-csv':'last-ned-csv','export-csv':'last-ned-csv',
 'copy-quote':'kopier-tilbud','print-quote':'skriv-ut-tilbud','dl-quote':'last-ned-tilbud',
 'new-job':'ny-jobb','create-job-from-search':'ny-jobb','use-example':'ny-jobb','dup-job':'dupliser-jobb',
 'copy-nrf':'kopier-nrf','copy-article':'kopier-nrf','brand-browse':'merke','favorite':'favoritt','backup-export':'sikkerhetskopi',
 'fag-guide':'fagstoff','fag-search':'fagstoff','quick-calc':'hurtigkalkulator','time-for-job':'timer-fra-jobb','time-use-hours':'timer-fra-jobb',
 'share-job':'del-jobb','jp-add':'bilde-pa-jobb','catalog-variants':'varianter','select-supplier':'velg-leverandor'
};
const TIME={start:'timer-start',save:'timer-lagre',mail:'timer-eksport',csv:'timer-eksport',print:'timer-eksport',copy:'timer-eksport'};
const NOTE={'new':'nytt-notat','new-paste':'nytt-notat','to-job':'notat-til-jobb',share:'del-notat'};
doc.addEventListener('pointerdown',()=>{T.lastTouch=Date.now();},{capture:true,passive:true});
doc.addEventListener('keydown',()=>{T.lastTouch=Date.now();},{capture:true,passive:true});
addEventListener('scroll',()=>{T.lastTouch=Date.now();},{capture:true,passive:true});
doc.addEventListener('click',e=>{
 const t=e.target;if(!t||!t.closest)return;
 let b=t.closest('[data-act]');
 if(b){const a=b.dataset.act;if(a==='calc-tab'&&b.dataset.v)return action('kalk-'+b.dataset.v);if(a==='search-mode'&&b.dataset.v==='needs')return action('behovssok');if(ACT[a])return action(ACT[a]);return;}
 if((b=t.closest('[data-time-action]'))&&TIME[b.dataset.timeAction])return action(TIME[b.dataset.timeAction]);
 if((b=t.closest('[data-note]'))&&NOTE[b.dataset.note])return action(NOTE[b.dataset.note]);
 if((b=t.closest('[data-delfoto]'))&&/^(run|search)$/.test(b.dataset.delfoto))return action('bildesok');
 if((b=t.closest('[data-asm]'))&&/^(add|add-tray)$/.test(b.dataset.asm))return action('montering');
 if((b=t.closest('[data-handbook-action]'))&&b.dataset.handbookAction==='open-page')return action('handbok-side');
 if(t.closest('[data-fb-open]'))return action('tilbakemelding');
},true);
doc.addEventListener('visibilitychange',()=>{
 if(doc.visibilityState==='hidden'){addActive();T.visibleAt=0;send(true);}
 else{T.visibleAt=Date.now();T.lastTouch=Date.now();const s=rd(SKEY);if(!s||Date.now()-(s.last||0)>IDLE_NEW)push('load',standalone()?'hjemskjerm':'nettleser');schedule(20000);}
});
addEventListener('pagehide',()=>{addActive();T.visibleAt=0;send(true);});
addEventListener('online',()=>schedule(3000));
setInterval(()=>{if(doc.visibilityState==='visible')send(false);},60e3);
// Eieren telles ikke: gjelder bare så lenge eieren er logget inn på enheten.
function checkSelf(){if(TEST)return;const a=auth(),u=a&&a.user?a.user():null;if(u&&u.role==='super_admin')stop(true);else if(rd(OFF)||T.stopped)resume();}
doc.addEventListener('rorkassa-auth',()=>{wr(SKEY,null);checkSelf();});
// Første besøk i denne økten
checkSelf();
(function start(){const s=rd(SKEY);if(!s||Date.now()-(s.last||0)>IDLE_NEW||!s.id)push('load',standalone()?'hjemskjerm':'nettleser');else schedule(20000);})();

/* ---------- Oversikten (super admin) ---------- */
const VIEW_NAMES={sok:'Søk',jobber:'Jobber (liste)','jobber:jobb':'Jobb åpnet',timer:'Timeføring',kalk:'Kalkulatorer',handbok:'Håndbok / fagstoff',oppsett:'Innstillinger',notater:'Notater'};
const ACT_NAMES={'legg-i-jobb':'La del i jobb','lagre-vare':'Lagret vare','kopier-bestilling':'Kopierte bestillingsliste','send-bestilling':'Sendte bestilling på e-post','last-ned-csv':'Lastet ned CSV',
 'kopier-tilbud':'Kopierte tilbud','skriv-ut-tilbud':'Skrev ut tilbud / PDF','last-ned-tilbud':'Lastet ned tilbud','ny-jobb':'Laget ny jobb','dupliser-jobb':'Dupliserte jobb','kopier-nrf':'Kopierte NRF-nummer',
 'merke':'Bladde i merke','favoritt':'Favoritt','sikkerhetskopi':'Tok sikkerhetskopi','fagstoff':'Fagstoff','hurtigkalkulator':'Hurtigkalkulator','timer-fra-jobb':'Timer fra jobb',
 'del-jobb':'Delte jobb','bilde-pa-jobb':'La bilde på jobb','varianter':'Så varianter','velg-leverandor':'Valgte leverandør','behovssok':'Byttet til behovssøk',
 'timer-start':'Startet timeføring','timer-lagre':'Lagret timer','timer-eksport':'Sendte/skrev ut timer','nytt-notat':'Nytt notat','notat-til-jobb':'Notat til jobb','del-notat':'Delte notat',
 'bildesok':'Bildesøk av del','montering':'Monteringsverktøy','handbok-side':'Åpnet side i håndboka','tilbakemelding':'Åpnet tilbakemelding','apnet-delt-jobb':'Åpnet delt jobb','nytt':'Åpnet «Nytt og kommer»','tale-inn':'Snakket inn notat','les-opp':'Fikk notat lest opp',
 'kalk-fall':'Kalkulator: fall','kalk-off':'Kalkulator: forskyvning','kalk-vol':'Kalkulator: rørvolum','kalk-dim':'Kalkulator: dimensjon','kalk-tr':'Kalkulator: trykk'};
const P={el:null,days:30,data:null,loading:false,err:'',open:{},tab:'oversikt'};
const nf=n=>Number(n||0).toLocaleString('nb-NO');
const dtt=s=>s?new Date(s).toLocaleString('nb-NO',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'–';
const ago=s=>{if(!s)return '–';const m=Math.round((Date.now()-new Date(s))/60e3);if(m<2)return 'nå nettopp';if(m<60)return m+' min siden';const h=Math.round(m/60);if(h<24)return h+' t siden';const d=Math.round(h/24);return d===1?'i går':d+' dager siden';};
const timeTxt=min=>{min=Math.round(min||0);if(min<60)return min+' min';const h=Math.floor(min/60),m=min%60;return h+' t'+(m?' '+m+' min':'');};
function device(ua){ua=String(ua||'');if(!ua)return '';const os=/iPhone/.test(ua)?'iPhone':/iPad/.test(ua)?'iPad':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows':/Mac OS X|Macintosh/.test(ua)?'Mac':/Linux/.test(ua)?'Linux':'';const br=/RorkassaApp/.test(ua)?'Rørkassa-appen':/Edg\//.test(ua)?'Edge':/SamsungBrowser/.test(ua)?'Samsung':/CriOS|Chrome\//.test(ua)?'Chrome':/FxiOS|Firefox\//.test(ua)?'Firefox':/Safari\//.test(ua)?'Safari':'';return [os,br].filter(Boolean).join(' · ');}
const vName=n=>VIEW_NAMES[n]||n;const aName=n=>ACT_NAMES[n]||n;

async function load(){
 if(!P.el)return;P.loading=true;P.err='';paint();
 try{P.data=await auth().rpc('rk_activity',{p_days:P.days});}
 catch(e){P.err=/super admin/i.test(e.message)?'Bare super admin kan se aktiviteten.':'Fikk ikke hentet aktiviteten. Sjekk nettet og prøv igjen.';}
 P.loading=false;paint();
}
function bars(rows,label,max){
 max=max||Math.max(1,...rows.map(r=>r.c));
 return `<ul class="ak-bars ak-ranked">${rows.map((r,i)=>`<li><span class="ak-rank${i<3?' ak-top':''}" aria-hidden="true">${i+1}</span><span class="ak-bl">${label(r)}</span><span class="ak-bt" aria-hidden="true"><i style="width:${Math.max(2,Math.round(r.c/max*100))}%;--d:${i*40}ms"></i></span><b>${nf(r.c)}</b></li>`).join('')}</ul>`;
}
/* 9.9.17: dashbord – små kurver, ikoner og ring i nøkkeltallene */
const KI={
 visits:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
 people:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',
 time:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
 home:'<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>',
 fresh:'<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>'
};
function spark(vals){
 vals=(vals||[]).map(v=>Number(v)||0);if(vals.length<2||!vals.some(Boolean))return '';
 const max=Math.max(1,...vals),W=100,H=30,n=vals.length;
 const pts=vals.map((v,i)=>[(i/(n-1)*W).toFixed(1),(H-2-(v/max)*(H-6)).toFixed(1)]);
 const line='M'+pts.map(p=>p.join(' ')).join(' L');
 return `<svg class="ak-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="ak-spark-a" d="${line} L${W} ${H} L0 ${H}Z"/><path class="ak-spark-l" d="${line}" vector-effect="non-scaling-stroke"/></svg>`;
}
function kpi(label,value,sub,ico,vals,ring){
 return `<div class="ak-kpi ak-kpi2"><span class="ak-kpi-top"><i class="ak-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${KI[ico]||''}</svg></i>${label}</span><b>${value}</b>${sub?`<small>${sub}</small>`:''}${ring!=null?`<span class="ak-ring" style="--p:${Math.max(0,Math.min(100,ring))}" aria-hidden="true"><em>${ring} %</em></span>`:spark(vals)}</div>`;
}
function dailyChart(daily){
 if(!daily||!daily.length)return '';
 const n=daily.length,max=Math.max(1,...daily.map(d=>d.visits)),W=Math.max(100,(n-1)*10),H=100,top=10,bot=4;
 const lab=d=>new Date(d+'T12:00').toLocaleDateString('nb-NO',{day:'numeric',month:'short'});
 const mid=Math.floor((n-1)/2);
 const X=i=>n===1?W/2:i/(n-1)*W,Y=v=>H-bot-(v/max)*(H-top-bot);
 const P=daily.map((d,i)=>[X(i),Y(d.visits)]);
 const f=v=>v.toFixed(1),cl=v=>Math.min(H-bot,Math.max(top-2,v));
 let line=`M${f(P[0][0])} ${f(P[0][1])}`;
 if(n===1)line+=` L${f(W)} ${f(P[0][1])}`;
 for(let i=0;i<n-1;i++){const p0=P[i-1]||P[i],p1=P[i],p2=P[i+1],p3=P[i+2]||p2;line+=` C${f(p1[0]+(p2[0]-p0[0])/6)} ${f(cl(p1[1]+(p2[1]-p0[1])/6))} ${f(p2[0]-(p3[0]-p1[0])/6)} ${f(cl(p2[1]-(p3[1]-p1[1])/6))} ${f(p2[0])} ${f(p2[1])}`;}
 const peak=daily.reduce((b,d,i)=>d.visits>daily[b].visits?i:b,0),step=n===1?W:W/(n-1);
 const total=daily.reduce((a,d)=>a+(d.visits||0),0);
 return `<figure class="ak-chart ak-area"><figcaption>Besøk per dag <span class="hint">· ${nf(total)} totalt · mest ${nf(max)} på én dag</span></figcaption>
  <div class="ak-plot"><span class="ak-ymax" aria-hidden="true">${nf(max)}</span><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Besøk per dag, siste ${n} dager. Mest ${max} på én dag.">
  <defs><linearGradient id="ak-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".32"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
  <g class="ak-grid" aria-hidden="true">${[.25,.5,.75].map(q=>`<line x1="0" x2="${W}" y1="${f(H-bot-q*(H-top-bot))}" y2="${f(H-bot-q*(H-top-bot))}" vector-effect="non-scaling-stroke"/>`).join('')}</g>
  <path class="ak-area-f" d="${line} L${f(P[n-1][0])} ${H} L${f(P[0][0])} ${H}Z" fill="url(#ak-fill)"/>
  <path class="ak-area-l" d="${line}" vector-effect="non-scaling-stroke"/>
  ${daily.map((d,i)=>`<g class="ak-col"><rect class="ak-hit" x="${f(Math.max(0,X(i)-step/2))}" y="0" width="${f(step)}" height="${H}"/><title>${lab(d.day)}: ${d.visits} besøk, ${d.people} personer, ${timeTxt(d.minutes)}</title></g>`).join('')}
  </svg><span class="ak-peak" style="left:${(X(peak)/W*100).toFixed(2)}%;top:${(Y(daily[peak].visits)/H*100).toFixed(2)}%" aria-hidden="true"><em>${nf(daily[peak].visits)}</em></span></div><div class="ak-xlab" aria-hidden="true"><span>${lab(daily[0].day)}</span>${n>2?`<span>${lab(daily[mid].day)}</span>`:''}<span>${lab(daily[n-1].day)}</span></div></figure>`;
}
function userCard(u){
 const open=!!P.open[u.id],ips=u.ips||[],shared=ips.some(i=>i.others>0);
 return `<li class="ak-user${shared?' ak-warn':''}"><button class="ak-user-head" type="button" data-ak="user" data-id="${esc(u.id)}" aria-expanded="${open}">
  <span><b>${esc(u.name||u.email)}</b>${u.blocked?' <span class="pill rk-bad">Sperret</span>':''}${shared?' <span class="pill ak-pill-warn">Delt IP</span>':''}<small>${esc(u.email||'')}${ips[0]&&ips[0].sted?' · '+esc(placeShort(ips[0].sted)):''}</small></span>
  <span class="ak-user-num"><b>${nf(u.visits)}</b> besøk · ${timeTxt(u.minutes)}<small>${u.last_seen?'sist '+esc(ago(u.last_seen)):'ikke brukt i perioden'}</small></span></button>
  ${open?`<div class="ak-user-body">
   <p class="hint">Totalt siden start: ${nf(u.visits_all)} besøk · ${timeTxt(u.minutes_all)} · bruker siden ${esc(new Date(u.created_at).toLocaleDateString('nb-NO'))}</p>
   <h4>IP-adresser og sted (${ips.length})</h4>${ipList(ips)}
   <h4>Søker etter</h4>${(u.searches||[]).length?`<p class="ak-tags">${u.searches.map(s=>`<span>${esc(s)}</span>`).join('')}</p>`:'<p class="hint">Ingen søk i perioden.</p>'}
   <h4>Bruker Rørkassa til</h4>${(u.uses||[]).length?`<p class="ak-tags">${u.uses.map(s=>`<span>${esc(vName(s.name)!==s.name?vName(s.name):aName(s.name))} <b>${nf(s.c)}</b></span>`).join('')}</p>`:'<p class="hint">Ingenting registrert i perioden.</p>'}
  </div>`:''}</li>`;
}
// «Bergen (Vestland) · Norge · Telenor Norge AS». Sted ut fra IP er omtrentlig.
function placeTxt(g,withOrg){if(!g)return '';const where=g.kommune?(g.kommune+(g.region&&g.region!==g.kommune?' ('+g.region+')':'')+(g.city&&g.city!==g.kommune?' · '+g.city:'')):(g.city||'');return [where,g.country,withOrg?g.org:''].filter(Boolean).join(' · ');}
function placeShort(g){if(!g)return '';return g.kommune||g.city||g.country||'';}
function ipList(ips){
 return ips.length?`<ul class="ak-ips">${ips.map(i=>`<li><code>${esc(i.ip)}</code>${i.others>0?` <span class="pill ak-pill-warn">også brukt av ${i.others} ${i.others===1?'annen':'andre'}</span>`:''}${i.sted?`<span class="ak-place">${esc(placeTxt(i.sted,true))}</span>`:'<span class="ak-place ak-place-wait">Sted slås opp i løpet av noen minutter</span>'}<small>${esc(device(i.ua))}${device(i.ua)?' · ':''}${nf(i.n)} ${i.n===1?'gang':'ganger'} · første ${esc(dtt(i.first))} · sist ${esc(dtt(i.last))}</small></li>`).join('')}</ul>`:'<p class="hint">Ingen IP-adresse ennå. Den lagres neste gang de åpner Rørkassa.</p>';
}
function guestCard(g){
 const key='g:'+g.id,open=!!P.open[key],ips=g.ips||[],shared=ips.some(i=>i.others>0);
 return `<li class="ak-user${shared?' ak-warn':''}"><button class="ak-user-head" type="button" data-ak="user" data-id="${esc(key)}" aria-expanded="${open}">
  <span><b>${esc(g.name||'Uten navn')}</b> <span class="pill">Uten konto</span>${shared?' <span class="pill ak-pill-warn">Delt IP</span>':''}<small>${ips.length?esc(ips[0].ip)+(ips[0].sted?' · '+esc(placeShort(ips[0].sted)):'')+(ips.length>1?' + '+(ips.length-1)+' til':''):'Ingen IP ennå'}</small></span>
  <span class="ak-user-num"><b>${nf(g.visits)}</b> besøk · ${timeTxt(g.minutes)}<small>sist ${esc(ago(g.last_seen))}</small></span></button>
  ${open?`<div class="ak-user-body">${g.created_at?`<p class="hint">Gjest siden ${esc(new Date(g.created_at).toLocaleDateString('nb-NO'))}</p>`:''}
   <h4>IP-adresser og sted (${ips.length})</h4>${ipList(ips)}
   <h4>Søker etter</h4>${(g.searches||[]).length?`<p class="ak-tags">${g.searches.map(s=>`<span>${esc(s)}</span>`).join('')}</p>`:'<p class="hint">Ingen søk i perioden.</p>'}
   <h4>Bruker Rørkassa til</h4>${(g.uses||[]).length?`<p class="ak-tags">${g.uses.map(s=>`<span>${esc(vName(s.name)!==s.name?vName(s.name):aName(s.name))} <b>${nf(s.c)}</b></span>`).join('')}</p>`:'<p class="hint">Ingenting registrert i perioden.</p>'}
  </div>`:''}</li>`;
}
function placesHTML(pl){
 if(!pl)return '';
 const k=(pl.kommuner||[]).map(r=>({c:r.people,name:r.name,v:r.visits})),c=(pl.countries||[]).map(r=>({c:r.people,name:r.name,v:r.visits}));
 if(!k.length&&!c.length)return `<section><h3>Hvor folk er fra</h3><p class="hint">Ingen steder ennå. Stedet slås opp fra IP-adressen noen minutter etter besøket.</p></section>`;
 return `<section class="ak-places"><h3>Hvor folk er fra</h3><p class="hint">Antall personer per kommune og land, ut fra IP-adressen. Omtrentlig: mobilnett viser ofte en annen by enn der personen er.</p>
  <div class="ak-cols"><div><h4>Kommune / by</h4>${bars(k,r=>esc(r.name))}</div><div><h4>Land</h4>${bars(c,r=>esc(r.name))}</div></div>
  ${pl.no_ip?`<p class="hint">${nf(pl.no_ip)} ${pl.no_ip===1?'besøk':'besøk'} uten IP (fra før IP ble lagret).</p>`:''}</section>`;
}
const MON=['januar','februar','mars','april','mai','juni','juli','august','september','oktober','november','desember'];
function monthKey(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');}
function shiftMonth(key,n){const [y,m]=key.split('-').map(Number);return monthKey(new Date(y,m-1+n,1));}
async function loadMonth(){
 if(!P.month)P.month=monthKey(new Date());
 P.mLoading=true;P.mErr='';paint();
 try{P.m=await auth().rpc('rk_month_report',{p_month:P.month+'-01'});}
 catch(e){P.mErr='Fikk ikke hentet oppsummeringen. Sjekk nettet og prøv igjen.';}
 P.mLoading=false;paint();
}
function change(now,before){if(!before)return '';const p=Math.round((now-before)/before*100);return `<small class="${p>=0?'ak-up':'ak-down'}">${p>=0?'+':''}${p} % fra forrige måned</small>`;}
function monthHTML(){
 if(!P.month)P.month=monthKey(new Date());
 const cur=monthKey(new Date()),[y,mo]=P.month.split('-').map(Number);
 const nav=`<div class="ak-month-nav"><button class="btn sm" type="button" data-ak="month" data-v="-1" aria-label="Forrige måned">‹</button><b>${MON[mo-1]} ${y}</b><button class="btn sm" type="button" data-ak="month" data-v="1" aria-label="Neste måned"${P.month>=cur?' disabled':''}>›</button></div>`;
 if(P.mErr)return nav+`<p class="inline-error" role="alert">${esc(P.mErr)}</p>`;
 const m=P.m;if(!m||m.month!==P.month)return nav+'<p class="hint">Henter oppsummeringen …</p>';
 const t=m.totals||{},pv=m.prev||{};
 const uses=(m.uses||[]).map(u=>({c:u.c,label:u.kind==='view'?vName(u.name):aName(u.name)}));
 const ppl=m.people||[];
 return nav+`${m.complete?'':'<p class="hint">Måneden er ikke ferdig ennå. Oppsummeringen sendes som varsel den 1. i neste måned.</p>'}
 <div class="ak-kpis">
  ${kpi('Besøk',nf(t.visits),'','visits',null).replace('</b>','</b>'+change(t.visits,pv.visits))}
  ${kpi('Personer',nf(t.people),nf(t.users)+' med bruker · '+nf(t.guests)+' gjester','people',null)}
  ${kpi('Tid i bruk',timeTxt(t.minutes),'','time',null).replace('</b>','</b>'+change(t.minutes,pv.minutes))}
  ${kpi('Søk',nf(m.searches_n),'','search',null)}
  ${kpi('Nye folk',nf((m.new_users||[]).length),((m.new_users||[]).length===1?'ny bruker':'nye brukere')+' · '+nf(m.new_guests)+' nye gjester','fresh',null)}
 </div>
 ${m.best_day?`<p class="hint">Travleste dag: ${esc(new Date(m.best_day.day+'T12:00').toLocaleDateString('nb-NO',{weekday:'long',day:'numeric',month:'long'}))} med ${nf(m.best_day.visits)} besøk. Brukt ${nf(t.days)} av dagene i måneden.</p>`:''}
 <section><h3>Hvem som åpnet Rørkassa</h3>${ppl.length?`<div class="ak-scroll"><table class="ak-table ak-people"><thead><tr><th>Navn</th><th>Åpnet</th><th>Dager</th><th>Tid</th><th>Sted</th></tr></thead><tbody>${ppl.map(p=>`<tr><td><b>${esc(p.name)}</b> <span class="pill">${p.kind==='guest'?'Uten konto':'Konto'}</span>${p.email?`<small>${esc(p.email)}</small>`:''}</td><td>${nf(p.visits)} ${p.visits===1?'gang':'ganger'}</td><td>${nf(p.days)}</td><td>${timeTxt(p.minutes)}</td><td>${esc(placeShort(p.sted)||'–')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="hint">Ingen besøk denne måneden.</p>'}</section>
 ${(m.new_users||[]).length?`<section><h3>Nye brukere</h3><ul class="ak-list">${m.new_users.map(u=>`<li><b>${esc(u.name)}</b><small>${esc(u.email||'')} · ${esc(dtt(u.at))}</small></li>`).join('')}</ul></section>`:''}
 <div class="ak-cols"><section><h3>Mest søkt</h3>${(m.searches||[]).length?bars(m.searches,r=>esc(r.name)):'<p class="hint">Ingen søk.</p>'}</section>
 <section><h3>Hva siden ble brukt til</h3>${uses.length?bars(uses,r=>esc(r.label)):'<p class="hint">Ingenting registrert.</p>'}</section></div>
 ${(m.zero||[]).length?`<section><h3>Søk uten treff</h3><p class="ak-tags">${m.zero.map(z=>`<span>${esc(z.name)} <b>${nf(z.c)}</b></span>`).join('')}</p></section>`:''}
 ${placesHTML(m.places)}`;
}
function inner(){
 const d=P.data;
 const head=`<div class="ak-head"><div><h2>Aktivitet på nettsiden</h2><p class="hint">Bare du ser dette. Dine egne besøk telles ikke.</p></div>
  <div class="ak-ctl"><div class="seg" role="group" aria-label="Periode">${[7,30,90].map(n=>`<button type="button" class="seg-btn${P.days===n?' on':''}" data-ak="days" data-v="${n}" aria-pressed="${P.days===n}">${n} d</button>`).join('')}</div>
  <button class="btn sm" type="button" data-ak="reload"${P.loading?' disabled':''}>${P.loading?'Henter …':'Oppdater'}</button></div></div>`;
 if(P.err)return head+`<p class="inline-error" role="alert">${esc(P.err)}</p>`;
 if(!d)return head+'<p class="hint">Henter aktivitet …</p>';
 const t=d.totals||{};
 const tabs=[['oversikt','Oversikt'],['maned','Måned'],['sok','Søk'],['brukere','Brukere og IP'],['gjester','Gjester']];
 let body='';
 if(P.tab==='oversikt'){
  const uses=[...(d.views||[]).map(v=>({c:v.c,label:vName(v.name)})),...(d.actions||[]).map(v=>({c:v.c,label:aName(v.name)}))].sort((a,b)=>b.c-a.c).slice(0,16);
  const dl=d.daily||[];
  body=`<div class="ak-kpis">
    ${kpi('Besøk',nf(t.visits),'',  'visits',dl.map(x=>x.visits))}
    ${kpi('Personer',nf(t.people),nf(t.users)+' innlogget','people',dl.map(x=>x.people))}
    ${kpi('Tid i bruk',timeTxt(t.minutes),t.visits?'≈ '+timeTxt(t.minutes/t.visits)+' per besøk':'','time',dl.map(x=>x.minutes))}
    ${kpi('Søk',nf(d.search_count),'','search',null)}
    ${kpi('Fra hjemskjerm',nf(t.home),t.visits?'av besøkene':'','home',null,t.visits?Math.round(t.home/t.visits*100):null)}
  </div>
  ${dailyChart(d.daily)}
  <div class="ak-cols"><section><h3>Hva siden brukes til</h3>${uses.length?bars(uses,r=>esc(r.label)):'<p class="hint">Ingenting registrert ennå.</p>'}</section>
  <section><h3>Mest søkt</h3>${(d.searches||[]).length?bars(d.searches.slice(0,10),r=>`${esc(r.name)}${r.kind==='need'?' <small>(behov)</small>':''}`):'<p class="hint">Ingen søk ennå.</p>'}</section></div>
  ${placesHTML(d.places)}
  ${(d.same_ip||[]).length?`<p class="ak-alert" role="status"><b>${d.same_ip.length} ${d.same_ip.length===1?'IP-adresse':'IP-adresser'} er brukt av flere brukere eller gjester.</b> <button class="rk-link" type="button" data-ak="tab" data-v="brukere">Se hvem</button></p>`:''}`;
 }else if(P.tab==='maned'){
  body=monthHTML();
 }else if(P.tab==='sok'){
  body=`<div class="ak-cols"><section><h3>Hva folk søker etter</h3>${(d.searches||[]).length?`<table class="ak-table"><thead><tr><th>Søk</th><th>Ganger</th><th>Personer</th><th>Uten treff</th></tr></thead><tbody>${d.searches.map(s=>`<tr><td>${esc(s.name)}${s.kind==='need'?' <small>(behov)</small>':''}</td><td>${nf(s.c)}</td><td>${nf(s.people)}</td><td>${s.zero?nf(s.zero):''}</td></tr>`).join('')}</tbody></table>`:'<p class="hint">Ingen søk ennå.</p>'}</section>
  <section><h3>Søk uten treff</h3><p class="hint">Deler folk ikke fant. Kanskje noe som bør legges til.</p>${(d.zero||[]).length?`<ul class="ak-list">${d.zero.map(z=>`<li><b>${esc(z.name)}</b><small>${nf(z.c)} ${z.c===1?'gang':'ganger'} · sist ${esc(ago(z.last))}</small></li>`).join('')}</ul>`:'<p class="hint">Ingen søk uten treff. Bra!</p>'}
  <h3>Siste søk</h3>${(d.recent||[]).length?`<ul class="ak-list">${d.recent.map(r=>`<li><b>${esc(r.name)}</b><small>${esc(r.who)}${r.logged_in?'':' (uten konto)'} · ${esc(ago(r.at))}${r.n!=null?' · '+nf(r.n)+' treff':''}</small></li>`).join('')}</ul>`:'<p class="hint">Ingen søk ennå.</p>'}</section></div>`;
 }else if(P.tab==='brukere'){
  const same=d.same_ip||[];
  body=`<section><h3>Samme IP-adresse – brukere og gjester</h3>
   <p class="hint">Samme IP betyr ikke alltid samme person. Folk på samme jobb-nett, samme hjemme-nett eller samme mobiloperatør kan dele IP. Se etter kontoer som er laget tett etter hverandre og brukes fra samme enhet.</p>
   ${same.length?`<ul class="ak-list ak-same">${same.map(g=>`<li><code>${esc(g.ip)}</code>${g.sted?` <span class="ak-place">${esc(placeTxt(g.sted,true))}</span>`:''}<small>sist brukt ${esc(ago(g.last))}</small><ul>${g.users.map(u=>`<li><b>${esc(u.name)}</b> <span class="pill">${u.kind==='guest'?'Gjest':'Bruker'}</span>${u.deleted?' <span class="pill">Slettet</span>':''}<small>${u.email?esc(u.email)+' · ':''}første gang på denne IP ${esc(dtt(u.first))}</small></li>`).join('')}</ul></li>`).join('')}</ul>`:'<p class="hint">Ingen brukere eller gjester deler IP-adresse.</p>'}</section>
  <section><h3>Innloggede brukere (${(d.users||[]).length})</h3><p class="hint">Trykk på en bruker for å se IP-adresser, søk og hva de bruker Rørkassa til.</p>
   <ul class="ak-users">${(d.users||[]).map(userCard).join('')||'<li class="hint">Ingen brukere.</li>'}</ul></section>`;
 }else{
  body=`<section><h3>Gjester uten bruker (${(d.guests||[]).length})</h3><p class="hint">Gjester har bare navnet de skrev. Trykk på en gjest for å se IP-adresser.</p>
   ${(d.guests||[]).length?`<ul class="ak-users">${d.guests.map(guestCard).join('')}</ul>`:'<p class="hint">Ingen gjester i perioden.</p>'}</section>`;
 }
 return head+`<div class="seg ak-tabs" role="tablist" aria-label="Aktivitet">${tabs.map(([k,n])=>`<button type="button" role="tab" class="seg-btn${P.tab===k?' on':''}" aria-selected="${P.tab===k}" data-ak="tab" data-v="${k}">${n}</button>`).join('')}</div>`+body
  +(d.first?`<p class="hint ak-foot">Tellingen startet ${esc(new Date(d.first).toLocaleDateString('nb-NO',{day:'numeric',month:'long',year:'numeric'}))}.</p>`:'<p class="hint ak-foot">Tellingen starter nå. Tallene kommer etter hvert som folk bruker Rørkassa.</p>');
}
function paint(){if(P.el&&P.el.isConnected)P.el.innerHTML=inner();}
function fromLink(){try{const u=new URL(location.href),r=u.searchParams.get('rapport');if(r&&/^\d{4}-\d{2}$/.test(r)){P.tab='maned';P.month=r;P.m=null;u.searchParams.delete('rapport');history.replaceState(null,'',u.pathname+(u.search||'')+u.hash);return true;}}catch(e){}return false;}
function mount(el){
 if(!el)return;const fresh=P.el!==el;P.el=el;
 if(fromLink()){loadMonth();setTimeout(()=>{try{el.scrollIntoView({block:'start'});}catch(e){}},60);}
 if(P.data&&!fresh){paint();return;}
 paint();if(!P.loading&&(!P.data||fresh))load();
}
doc.addEventListener('click',e=>{
 const b=e.target.closest&&e.target.closest('[data-ak]');if(!b||!P.el||!P.el.contains(b))return;
 const k=b.dataset.ak;
 if(k==='days'){P.days=Number(b.dataset.v)||30;load();}
 else if(k==='reload'){load();if(P.tab==='maned')loadMonth();}
 else if(k==='tab'){P.tab=b.dataset.v;paint();if(P.tab==='maned'&&!P.mLoading&&(!P.m||P.m.month!==P.month))loadMonth();}
 else if(k==='month'){P.month=shiftMonth(P.month||monthKey(new Date()),Number(b.dataset.v));P.m=null;loadMonth();}
 else if(k==='user'){P.open[b.dataset.id]=!P.open[b.dataset.id];paint();}
});

root.RorkassaActivity={view,action,searchDone,push,mount,flush:()=>send(false),resume,_state:T};
})(globalThis);
