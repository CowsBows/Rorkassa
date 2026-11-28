/* Timeføring: stemplingsklokke, føring av timer, uke- og månedsoversikt og timeliste.
   Alt lagres i nettleseren på enheten (rorkassa.timer.v1). */
(function(root){
'use strict';
const KEY='rorkassa.timer.v1';
const TYPES=[['ord','Ordinær'],['ot50','Overtid 50 %'],['ot100','Overtid 100 %'],['reise','Reisetid'],['kurs','Kurs/opplæring'],['intern','Intern/verksted']];
const TYPE=Object.fromEntries(TYPES);
const DEF_SET={navn:'',ansattnr:'',leder:'',normal:'37,5',dagFra:'07:00',dagTil:'15:00',pause:'30'};
const DAYS=['Mandag','Tirsdag','Onsdag','Torsdag','Fredag','Lørdag','Søndag'];
const DAYS_S=['Man','Tir','Ons','Tor','Fre','Lør','Søn'];
const MONTHS=['januar','februar','mars','april','mai','juni','juli','august','september','oktober','november','desember'];

/* ---------- Hjelpere ---------- */
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{if(v==null)return null;const s=String(v).replace(/[\s ]/g,'').replace(',','.');if(s==='')return null;const n=Number(s);return Number.isFinite(n)?n:null;};
const pad=n=>String(n).padStart(2,'0');
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parseDate=s=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s||''));if(!m)return null;const d=new Date(+m[1],+m[2]-1,+m[3]);return d.getMonth()===+m[2]-1?d:null;};
const todayISO=()=>iso(new Date());
const addDays=(s,n)=>{const d=parseDate(s);d.setDate(d.getDate()+n);return iso(d);};
const weekday=s=>(parseDate(s).getDay()+6)%7;
const mondayOf=s=>addDays(s,-weekday(s));
const weekNo=s=>{const p=parseDate(s),d=new Date(Date.UTC(p.getFullYear(),p.getMonth(),p.getDate())),n=d.getUTCDay()||7;d.setUTCDate(d.getUTCDate()+4-n);const y=new Date(Date.UTC(d.getUTCFullYear(),0,1));return Math.ceil(((d-y)/864e5+1)/7);};
const mins=v=>{const m=/^(\d{1,2})[:.](\d{2})$/.exec(String(v||'').trim());if(!m)return null;const h=+m[1],mi=+m[2];return h<24&&mi<60?h*60+mi:null;};
const normTime=v=>{const m=mins(v);return m==null?'':pad(Math.floor(m/60))+':'+pad(m%60);};
const clockOf=ms=>{const d=new Date(ms);return pad(d.getHours())+':'+pad(d.getMinutes());};
const round2=n=>Math.round(n*100)/100;
const fmtH=n=>round2(n||0).toLocaleString('nb-NO',{maximumFractionDigits:2});
const field=n=>String(round2(n)).replace('.',',');
const dm=s=>{const d=parseDate(s);return d?d.getDate()+'.'+(d.getMonth()+1)+'.':'';};
const dmy=s=>{const d=parseDate(s);return d?d.getDate()+'.'+(d.getMonth()+1)+'.'+d.getFullYear():'';};
const dayLabel=(s,short)=>(short?DAYS_S:DAYS)[weekday(s)]+' '+dm(s);
const hms=ms=>{const t=Math.max(0,Math.floor(ms/1000));return Math.floor(t/3600)+':'+pad(Math.floor(t/60)%60)+':'+pad(t%60);};
const hm=ms=>{const t=Math.max(0,Math.floor(ms/60000));return Math.floor(t/60)+':'+pad(t%60);};

/* ---------- Lagring ---------- */
function cleanEntry(e){
 if(!e||typeof e!=='object')return null;
 const s=(v,n)=>typeof v==='string'||typeof v==='number'?String(v).slice(0,n):'';
 const dato=s(e.dato,10);if(!parseDate(dato))return null;
 const now=Date.now();
 return {id:/^[a-z0-9-]{1,40}$/i.test(e.id||'')?e.id:newId(),dato,fra:normTime(e.fra),til:normTime(e.til),pause:s(e.pause,6),timer:s(e.timer,8),
  type:TYPE[e.type]?e.type:'ord',jobId:/^j-[a-z0-9-]{1,80}$/i.test(e.jobId||'')?e.jobId:'',prosjekt:s(e.prosjekt,120),km:s(e.km,10),notat:s(e.notat,1000),
  createdAt:Number.isFinite(e.createdAt)?e.createdAt:now,updatedAt:Number.isFinite(e.updatedAt)?e.updatedAt:now};
}
function cleanSettings(v){const out={...DEF_SET};if(v&&typeof v==='object')for(const k in DEF_SET)if(typeof v[k]==='string')out[k]=v[k].slice(0,200);return out;}
function load(){
 let d=null;try{d=JSON.parse(localStorage.getItem(KEY)||'null');}catch(e){}
 const out={entries:[],running:null,settings:{...DEF_SET},last:{jobId:'',prosjekt:'',type:'ord'}};
 if(!d||typeof d!=='object')return out;
 if(Array.isArray(d.entries))out.entries=d.entries.map(cleanEntry).filter(Boolean);
 out.settings=cleanSettings(d.settings);
 const r=d.running;
 if(r&&Number.isFinite(r.start)&&r.start<=Date.now())out.running={start:r.start,pauseMs:Number.isFinite(r.pauseMs)?r.pauseMs:0,pausedAt:Number.isFinite(r.pausedAt)?r.pausedAt:null,jobId:typeof r.jobId==='string'?r.jobId:'',prosjekt:String(r.prosjekt||'').slice(0,120),type:TYPE[r.type]?r.type:'ord',notat:String(r.notat||'').slice(0,1000)};
 if(d.last&&typeof d.last==='object')out.last={jobId:typeof d.last.jobId==='string'?d.last.jobId:'',prosjekt:String(d.last.prosjekt||'').slice(0,120),type:TYPE[d.last.type]?d.last.type:'ord'};
 return out;
}
let D=load(),warned=false;
function save(){
 try{localStorage.setItem(KEY,JSON.stringify(D));}
 catch(e){if(!warned){warned=true;say('Kunne ikke lagre timene på enheten. Ta en sikkerhetskopi under Innstillinger.');}}
 paintNav();
}
window.addEventListener('storage',e=>{if(e.key===KEY){D=load();if(isOpen())refresh();else paintNav();}});

/* ---------- Kobling til resten av appen ---------- */
let app=null;
const say=msg=>{if(app)app.toast(msg);};
const jobsList=()=>app?app.jobs():[];
const jobMap=()=>new Map(jobsList().map(j=>[j.id,j]));
const isOpen=()=>!!document.getElementById('time-root');
function refresh(){if(app)app.refresh();else{const v=document.getElementById('view');if(v){v.innerHTML=html();mount();}}}

/* ---------- Beregning ---------- */
function hoursOf(e){
 const a=mins(e.fra),b=mins(e.til);
 if(a!=null&&b!=null){let d=b-a;if(d<0)d+=1440;d-=Math.max(0,num(e.pause)||0);return Math.max(0,d)/60;}
 return Math.max(0,num(e.timer)||0);
}
function elapsed(r,now=Date.now()){return now-r.start-(r.pauseMs||0)-(r.pausedAt?now-r.pausedAt:0);}
function range(){
 if(T.period==='month'){const d=parseDate(T.anchor);return {from:iso(new Date(d.getFullYear(),d.getMonth(),1)),to:iso(new Date(d.getFullYear(),d.getMonth()+1,0))};}
 const s=mondayOf(T.anchor);return {from:s,to:addDays(s,6)};
}
const byTime=(a,b)=>a.dato<b.dato?-1:a.dato>b.dato?1:(mins(a.fra)??9999)-(mins(b.fra)??9999)||a.createdAt-b.createdAt;
const entriesIn=r=>D.entries.filter(e=>e.dato>=r.from&&e.dato<=r.to).sort(byTime);
const sumH=list=>list.reduce((s,e)=>s+hoursOf(e),0);
function weekHours(day=todayISO()){const s=mondayOf(day);return sumH(entriesIn({from:s,to:addDays(s,6)}));}
function rangeLabel(r){
 if(T.period==='month'){const d=parseDate(r.from);return MONTHS[d.getMonth()][0].toUpperCase()+MONTHS[d.getMonth()].slice(1)+' '+d.getFullYear();}
 const a=parseDate(r.from),b=parseDate(r.to);
 const left=a.getMonth()===b.getMonth()?a.getDate()+'.':a.getDate()+'. '+MONTHS[a.getMonth()]+(a.getFullYear()!==b.getFullYear()?' '+a.getFullYear():'');
 return `${left}–${b.getDate()}. ${MONTHS[b.getMonth()]} ${b.getFullYear()}`;
}
const periodTitle=r=>T.period==='month'?rangeLabel(r):'Uke '+weekNo(r.from);
function jobLabel(e,jm){const j=e.jobId&&jm.get(e.jobId);return j?j.title:e.prosjekt||(e.jobId?'Slettet jobb':'Uten jobb');}
function groupByJob(list,jm){
 const g=new Map();
 for(const e of list){const j=e.jobId&&jm.get(e.jobId),key=j?'j:'+e.jobId:e.prosjekt?'p:'+e.prosjekt.toLowerCase():'-';const x=g.get(key)||{key,jobId:j?e.jobId:'',label:jobLabel(e,jm),h:0};x.h+=hoursOf(e);g.set(key,x);}
 return [...g.values()].sort((a,b)=>b.h-a.h);
}
function overlapWith(f){
 const a=mins(f.fra),b=mins(f.til);if(a==null||b==null)return null;
 const end=b<=a?b+1440:b;
 return D.entries.find(e=>{if(e.id===f.id||e.dato!==f.dato)return false;const x=mins(e.fra),y=mins(e.til);if(x==null||y==null)return false;const ye=y<=x?y+1440:y;return a<ye&&x<end;})||null;
}

/* ---------- Visningstilstand ---------- */
const blankForm=keep=>({id:null,dato:keep&&keep.dato||todayISO(),fra:keep&&keep.til||'',til:'',pause:'',timer:'',type:'ord',jobId:keep?keep.jobId:D.last.jobId||'',prosjekt:keep?keep.prosjekt:D.last.prosjekt||'',km:'',notat:''});
const T={form:blankForm(),formError:'',confirmDel:false,confirmDiscard:false,period:'week',anchor:todayISO(),clock:{jobId:D.last.jobId||'',prosjekt:D.last.prosjekt||'',type:'ord',notat:''}};
try{const p=localStorage.getItem('rorkassa.timer.periode.v1');if(p==='month')T.period='month';}catch(e){}

/* ---------- Ikoner ---------- */
const ICONS={
 clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
 play:'<path d="M8 5.5v13l10.5-6.5z"/>',
 pause:'<path d="M9 5.5v13M15 5.5v13"/>',
 stop:'<rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/>',
 copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
 mail:'<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>',
 download:'<path d="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 19.5h14"/>',
 print:'<path d="M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11h1"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 left:'<path d="m14.5 6-6 6 6 6"/>',
 right:'<path d="m9.5 6 6 6-6 6"/>',
 gear:'<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 0 0-2.1-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2.1 1.2l-2.3-.9-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-.9a7 7 0 0 0 2.1 1.2L10 21h4l.5-2.6a7 7 0 0 0 2.1-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z"/>'
};
const ic=(n,cls='')=>`<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]||''}</svg>`;

/* ---------- HTML ---------- */
function jobOptions(sel){
 const jobs=jobsList();
 let h=`<option value="">Uten jobb</option>`;
 for(const j of jobs)h+=`<option value="${esc(j.id)}"${j.id===sel?' selected':''}>${esc(j.title)}${j.kunde?' · '+esc(j.kunde):''}</option>`;
 if(sel&&!jobs.some(j=>j.id===sel))h+=`<option value="${esc(sel)}" selected>Slettet jobb</option>`;
 return h+`<option value="__new">＋ Ny jobb</option>`;
}
const typeOptions=sel=>TYPES.map(([k,n])=>`<option value="${k}"${k===sel?' selected':''}>${n}</option>`).join('');

function clockHTML(){
 const r=D.running,c=r||T.clock;
 const fields=`<div class="g2"><div class="field"><label for="tc-job">Jobb</label><select id="tc-job" data-clock="jobId">${jobOptions(c.jobId)}</select></div><div class="field"><label for="tc-type">Timetype</label><select id="tc-type" data-clock="type">${typeOptions(c.type)}</select></div></div><div class="field"><label for="tc-prosjekt">Prosjekt / ordrenr <span class="u">(valgfritt)</span></label><input id="tc-prosjekt" data-clock="prosjekt" value="${esc(c.prosjekt)}" placeholder="F.eks. 24-1180 eller arbeidsordre" autocomplete="off" maxlength="120"></div>`;
 if(!r)return `<section class="card time-clock" id="time-clock"><div class="time-clock-top"><div><p class="eyebrow">STEMPLINGSKLOKKE</p><div class="time-display is-idle" id="time-display" role="timer">0:00:00</div><p class="hint">Start når du begynner. Stopp når du er ferdig, så føres timene.</p></div><button class="btn primary time-big" data-time-action="start">${ic('play')} Start klokka</button></div>${fields}</section>`;
 const paused=!!r.pausedAt;
 return `<section class="card time-clock is-running${paused?' is-paused':''}" id="time-clock"><div class="time-clock-top"><div><p class="eyebrow">${paused?'PAUSE':'KLOKKA GÅR'} <span class="time-live" aria-hidden="true"></span></p><div class="time-display" id="time-display" role="timer">${hms(elapsed(r))}</div><div class="time-started"><label for="tc-start">Startet kl.</label><input id="tc-start" type="time" data-clock="startTime" value="${clockOf(r.start)}"><span class="hint">${r.start<new Date().setHours(0,0,0,0)?dmy(iso(new Date(r.start))):'i dag'}${r.pauseMs||r.pausedAt?' · pause '+hm((r.pauseMs||0)+(r.pausedAt?Date.now()-r.pausedAt:0)):''}</span></div></div><div class="time-clock-btns"><button class="btn primary time-big" data-time-action="stop">${ic('stop')} Stopp og før</button><button class="btn" data-time-action="pause">${paused?ic('play')+' Fortsett':ic('pause')+' Pause'}</button></div></div>${fields}<div class="field"><label for="tc-notat">Hva gjør du? <span class="u">(valgfritt)</span></label><input id="tc-notat" data-clock="notat" value="${esc(r.notat)}" placeholder="F.eks. bytter bereder" autocomplete="off" maxlength="1000"></div>${T.confirmDiscard?`<div class="confirm"><p>Nullstille klokka uten å føre timene?</p><button class="btn danger" data-time-action="discard-yes">Nullstill</button><button class="btn" data-time-action="discard-no">Avbryt</button></div>`:`<button class="btn ghost sm time-discard" data-time-action="discard">Nullstill uten å føre</button>`}</section>`;
}

function formCalcHTML(){
 const f=T.form,h=hoursOf(f),timed=mins(f.fra)!=null&&mins(f.til)!=null,ov=overlapWith(f);
 const parts=[];
 if(timed||num(f.timer))parts.push(`<b>${fmtH(h)} t</b>${timed&&mins(f.til)<=mins(f.fra)?' <span class="hint">(over midnatt)</span>':''}`);
 if(ov)parts.push(`<span class="time-warn">Overlapper med ${esc(ov.fra)}–${esc(ov.til)} samme dag</span>`);
 return parts.join(' · ');
}
function formHTML(){
 const f=T.form,editing=!!f.id,timed=mins(f.fra)!=null&&mins(f.til)!=null,s=D.settings;
 const last=D.entries.slice().sort((a,b)=>b.updatedAt-a.updatedAt)[0];
 const day=s.dagFra&&s.dagTil?`${s.dagFra}–${s.dagTil}`:'';
 return `<section class="card time-form${editing?' is-editing':''}" id="time-form"><div class="section-head"><div><p class="eyebrow">${editing?'ENDRE FØRING':'FØR TIMER'}</p><h2>${editing?esc(dayLabel(f.dato)):'Før timer manuelt'}</h2></div>${editing?'':`<div class="chips chips-wrap time-quick">${day?`<button class="chip sm" data-time-action="fill-day">Vanlig dag ${esc(day)}</button>`:''}${last?`<button class="chip sm" data-time-action="fill-last">Som forrige</button>`:''}</div>`}</div>
 <div class="g3 time-when"><div class="field"><label for="tf-dato">Dato</label><input id="tf-dato" type="date" data-tf="dato" value="${esc(f.dato)}"></div><div class="field"><label for="tf-fra">Fra</label><input id="tf-fra" type="time" data-tf="fra" value="${esc(f.fra)}"></div><div class="field"><label for="tf-til">Til</label><input id="tf-til" type="time" data-tf="til" value="${esc(f.til)}"></div></div>
 <div class="g3"><div class="field"><label for="tf-pause">Pause <span class="u">(min)</span></label><input id="tf-pause" data-tf="pause" inputmode="numeric" value="${esc(f.pause)}" placeholder="0" autocomplete="off"></div><div class="field"><label for="tf-timer">Timer</label><input id="tf-timer" data-tf="timer" inputmode="decimal" value="${timed?field(hoursOf(f)):esc(f.timer)}" placeholder="7,5" autocomplete="off"${timed?' disabled':''}></div><div class="field"><label for="tf-km">Km <span class="u">(valgfritt)</span></label><input id="tf-km" data-tf="km" inputmode="decimal" value="${esc(f.km)}" placeholder="0" autocomplete="off"></div></div>
 <p class="hint time-calc" id="time-calc" aria-live="polite">${formCalcHTML()}</p>
 <div class="g2"><div class="field"><label for="tf-job">Jobb</label><select id="tf-job" data-tf="jobId">${jobOptions(f.jobId)}</select></div><div class="field"><label for="tf-type">Timetype</label><select id="tf-type" data-tf="type">${typeOptions(f.type)}</select></div></div>
 <div class="field"><label for="tf-prosjekt">Prosjekt / ordrenr <span class="u">(valgfritt)</span></label><input id="tf-prosjekt" data-tf="prosjekt" value="${esc(f.prosjekt)}" placeholder="F.eks. 24-1180 eller arbeidsordre" autocomplete="off" maxlength="120"></div>
 <div class="field"><label for="tf-notat">Hva ble gjort <span class="u">(valgfritt)</span></label><textarea id="tf-notat" data-tf="notat" rows="2" placeholder="F.eks. byttet bereder og blandeventil" maxlength="1000">${esc(f.notat)}</textarea></div>
 ${T.formError?`<p class="inline-error" role="alert">${esc(T.formError)}</p>`:''}
 ${editing&&T.confirmDel?`<div class="confirm"><p>Slette føringen ${esc(dayLabel(f.dato,true))}?</p><button class="btn danger" data-time-action="delete-yes">Slett</button><button class="btn" data-time-action="delete-no">Avbryt</button></div>`:`<div class="actions">${editing?`<button class="btn primary" data-time-action="save">Lagre endring</button><button class="btn" data-time-action="cancel-edit">Avbryt</button><button class="btn" data-time-action="as-new">Bruk som ny føring</button><button class="btn danger" data-time-action="delete">Slett</button>`:`<button class="btn primary" data-time-action="save">${ic('plus')} Før timene</button>${f.fra||f.til||f.timer||f.notat||f.km?'<button class="btn" data-time-action="clear">Tøm skjema</button>':''}`}</div>`}
 </section>`;
}

function entryRow(e,jm){
 const sub=[TYPE[e.type],e.jobId&&jm.get(e.jobId)&&e.prosjekt?e.prosjekt:'',num(e.km)?fmtH(num(e.km))+' km':'',e.notat].filter(Boolean).map(esc).join(' · ');
 return `<li><button class="time-entry${T.form.id===e.id?' is-active':''}" data-time-action="edit" data-id="${esc(e.id)}" aria-label="Endre føring ${esc(dayLabel(e.dato,true))} ${esc(jobLabel(e,jm))}"><span class="te-when">${e.fra&&e.til?esc(e.fra)+'–'+esc(e.til):'Timer'}</span><span class="te-main"><b>${esc(jobLabel(e,jm))}</b><small>${sub}</small></span><span class="te-h">${fmtH(hoursOf(e))} t</span></button></li>`;
}
function dayHTML(day,list,jm,showEmpty){
 if(!list.length&&!showEmpty)return '';
 const today=day===todayISO();
 return `<div class="time-day${today?' is-today':''}${list.length?'':' is-empty'}"><div class="time-day-head"><b>${esc(dayLabel(day))}${today?' <span class="pill on">I dag</span>':''}</b><span class="time-day-sum">${list.length?fmtH(sumH(list))+' t':'–'}</span><button class="btn ghost sm" data-time-action="add-day" data-date="${day}" aria-label="Før timer ${esc(dayLabel(day))}">${ic('plus')} Før</button></div>${list.length?`<ul class="time-entries">${list.map(e=>entryRow(e,jm)).join('')}</ul>`:''}</div>`;
}
function daysHTML(r,list,jm){
 const by=new Map();for(const e of list){if(!by.has(e.dato))by.set(e.dato,[]);by.get(e.dato).push(e);}
 let h='';
 if(T.period==='week'){for(let i=0;i<7;i++){const d=addDays(r.from,i);h+=dayHTML(d,by.get(d)||[],jm,true);}return h;}
 if(!list.length)return `<div class="empty-line">Ingen timer ført i ${esc(rangeLabel(r).toLowerCase())}.</div>`;
 let wk='';
 for(let d=r.from;d<=r.to;d=addDays(d,1)){
  const items=by.get(d);if(!items)continue;
  const w=mondayOf(d);if(w!==wk){wk=w;const wl=entriesIn({from:w,to:addDays(w,6)}).filter(e=>e.dato>=r.from&&e.dato<=r.to);h+=`<p class="time-week-sep"><span>Uke ${weekNo(d)}</span><b>${fmtH(sumH(wl))} t</b></p>`;}
  h+=dayHTML(d,items,jm,false);
 }
 return h;
}
function summaryHTML(r,list,jm){
 const total=sumH(list),normal=num(D.settings.normal)||0,isWeek=T.period==='week';
 const types=TYPES.map(([k,n])=>[n,sumH(list.filter(e=>e.type===k))]).filter(([,h])=>h>0);
 const km=list.reduce((s,e)=>s+(num(e.km)||0),0),jobs=groupByJob(list,jm);
 const pct=normal>0?Math.min(100,total/normal*100):0;
 const diff=round2(total-normal);
 return `<section class="card time-sum" id="time-sum"><p class="eyebrow">${isWeek?'SUM FOR UKA':'SUM FOR MÅNEDEN'}</p><div class="time-total"><b>${fmtH(total)}</b><span>timer</span></div>${isWeek&&normal>0?`<div class="time-bar" role="img" aria-label="${fmtH(total)} av ${fmtH(normal)} timer"><i style="width:${pct.toFixed(1)}%"></i></div><p class="hint">Normaltid ${fmtH(normal)} t · ${diff>0?fmtH(diff)+' t over':diff<0?fmtH(-diff)+' t igjen':'akkurat'}</p>`:''}
 ${types.length?`<dl class="time-types">${types.map(([n,h])=>`<div><dt>${esc(n)}</dt><dd>${fmtH(h)} t</dd></div>`).join('')}${km?`<div><dt>Kjøring</dt><dd>${fmtH(km)} km</dd></div>`:''}</dl>`:'<p class="hint">Ingen timer ført ennå.</p>'}
 ${jobs.length?`<div class="time-jobs"><p class="eyebrow">FORDELT PÅ JOBB</p>${jobs.map(j=>j.jobId?`<button class="time-job" data-time-action="open-job" data-id="${esc(j.jobId)}"><span>${esc(j.label)}</span><b>${fmtH(j.h)} t</b></button>`:`<div class="time-job"><span>${esc(j.label)}</span><b>${fmtH(j.h)} t</b></div>`).join('')}</div>`:''}
 <div class="actions time-export"><button class="btn" data-time-action="copy">${ic('copy')} Kopier timeliste</button><button class="btn" data-time-action="mail">${ic('mail')} Send på e-post</button><button class="btn" data-time-action="print">${ic('print')} Skriv ut / PDF</button><button class="btn" data-time-action="csv">${ic('download')} Last ned CSV</button></div></section>`;
}
function settingsHTML(){
 const s=D.settings,f=(k,l,ph,extra='')=>`<div class="field"><label for="ts-${k}">${l}</label><input id="ts-${k}" data-tset="${k}" value="${esc(s[k])}" placeholder="${ph}" autocomplete="off"${extra}></div>`;
 return `<details class="card time-settings" id="time-settings"${T.openSettings?' open':''}><summary>${ic('gear')} Innstillinger for timelisten</summary><p class="hint">Navn og ansattnummer står på timelisten. E-postadressen brukes av «Send på e-post». Alt lagres bare på denne enheten.</p><div class="g2">${f('navn','Navn','Ditt navn')}${f('ansattnr','Ansattnummer','Valgfritt')}</div>${f('leder','E-post til leder eller lønn','navn@firma.no',' type="email" inputmode="email"')}<div class="g2">${f('normal','Normaltid per uke (timer)','37,5',' inputmode="decimal"')}${f('pause','Vanlig pause (min)','30',' inputmode="numeric"')}</div><div class="g2"><div class="field"><label for="ts-dagFra">Vanlig dag fra</label><input id="ts-dagFra" type="time" data-tset="dagFra" value="${esc(s.dagFra)}"></div><div class="field"><label for="ts-dagTil">Vanlig dag til</label><input id="ts-dagTil" type="time" data-tset="dagTil" value="${esc(s.dagTil)}"></div></div><p class="hint">Rørkassa regner ikke ut overtid etter tariff. Velg timetype selv når du fører.</p></details>`;
}
function periodHTML(){
 const r=range(),list=entriesIn(r),jm=jobMap(),isWeek=T.period==='week';
 const current=isWeek?mondayOf(todayISO())===r.from:T.anchor.slice(0,7)===todayISO().slice(0,7);
 return `<div class="time-period" id="time-period"><div class="time-period-head"><div class="seg time-seg" role="group" aria-label="Periode"><button data-time-action="period" data-v="week" aria-pressed="${isWeek}">Uke</button><button data-time-action="period" data-v="month" aria-pressed="${!isWeek}">Måned</button></div><div class="time-nav"><button class="icon-btn" data-time-action="prev" aria-label="${isWeek?'Forrige uke':'Forrige måned'}">${ic('left')}</button><div class="time-nav-label"><b>${esc(periodTitle(r))}</b>${isWeek?`<small>${esc(rangeLabel(r))}</small>`:''}</div><button class="icon-btn" data-time-action="next" aria-label="${isWeek?'Neste uke':'Neste måned'}">${ic('right')}</button></div>${current?'':`<button class="btn sm" data-time-action="now">${isWeek?'Denne uka':'Denne måneden'}</button>`}</div><div class="time-period-grid"><div class="time-days">${daysHTML(r,list,jm)}</div><aside>${summaryHTML(r,list,jm)}</aside></div></div>`;
}
function html(){
 const date=new Date().toLocaleDateString('nb-NO',{weekday:'long',day:'numeric',month:'long'});
 return `<div id="time-root"><div class="page-head"><div><h1>Timeføring</h1><p class="subtitle">Før timene mens du husker dem.</p></div><span class="page-date">${esc(date)} · uke ${weekNo(todayISO())}</span></div><div class="time-top">${clockHTML()}${formHTML()}</div>${periodHTML()}${settingsHTML()}</div>`;
}
function mount(){paintNav();}

/* ---------- Delvis oppdatering ---------- */
function repaint(id,fn){
 const el=document.getElementById(id);if(!el)return;
 const a=document.activeElement,had=a&&el.contains(a),act=had&&a.dataset?a.dataset.timeAction:'';
 el.outerHTML=fn();
 if(!had)return;
 const now=document.getElementById(id);if(!now)return;
 const same=act&&now.querySelector(`[data-time-action="${act}"]`);
 if(same)same.focus({preventScroll:true});else{now.setAttribute('tabindex','-1');now.focus({preventScroll:true});}
}
const repaintForm=()=>repaint('time-form',formHTML);
const repaintClock=()=>repaint('time-clock',clockHTML);
const repaintPeriod=()=>repaint('time-period',periodHTML);
function focusForm(){const el=document.getElementById('time-form');if(!el)return;el.setAttribute('tabindex','-1');el.focus({preventScroll:true});el.scrollIntoView({behavior:'smooth',block:'start'});}
function updateCalc(){
 const f=T.form,timed=mins(f.fra)!=null&&mins(f.til)!=null,ti=document.getElementById('tf-timer'),c=document.getElementById('time-calc');
 if(ti){if(timed){ti.disabled=true;ti.value=field(hoursOf(f));}else if(ti.disabled){ti.disabled=false;ti.value=f.timer;}}
 if(c)c.innerHTML=formCalcHTML();
}

/* ---------- Handlinger ---------- */
function saveForm(){
 const f=T.form,err=m=>{T.formError=m;repaintForm();document.querySelector('#time-form .inline-error')?.scrollIntoView({behavior:'smooth',block:'center'});};
 if(!parseDate(f.dato))return err('Velg en dato.');
 const a=mins(f.fra),b=mins(f.til);
 if((f.fra&&a==null)||(f.til&&b==null))return err('Skriv klokkeslett som 07:30.');
 if((a==null)!==(b==null))return err('Fyll inn både fra og til, eller bare antall timer.');
 if(f.pause&&num(f.pause)==null)return err('Pause skrives i minutter, for eksempel 30.');
 if(f.km&&num(f.km)==null)return err('Km må være et tall.');
 const h=hoursOf(f);
 if(a==null&&f.timer&&num(f.timer)==null)return err('Timer må være et tall, for eksempel 7,5.');
 if(!(h>0))return err(a!=null?'Pausen er like lang som arbeidstiden. Sjekk tidene.':'Fyll inn fra og til, eller antall timer.');
 if(h>24)return err('En føring kan ikke være over 24 timer.');
 const now=Date.now(),old=f.id&&D.entries.find(e=>e.id===f.id);
 const entry=cleanEntry({...f,id:old?old.id:newId(),timer:a!=null?'':f.timer,createdAt:old?old.createdAt:now,updatedAt:now});
 if(old)D.entries[D.entries.indexOf(old)]=entry;else D.entries.push(entry);
 D.last={jobId:entry.jobId,prosjekt:entry.prosjekt,type:entry.type};
 save();
 T.anchor=entry.dato;T.formError='';T.confirmDel=false;
 T.form=old?blankForm():blankForm(entry);
 refresh();
 say(`${old?'Endret':'Ført'}: ${fmtH(h)} t ${dayLabel(entry.dato,true).toLowerCase()}`);
}
function startClock(){
 const c=T.clock;
 D.running={start:Date.now(),pauseMs:0,pausedAt:null,jobId:c.jobId||'',prosjekt:c.prosjekt||'',type:c.type||'ord',notat:''};
 D.last={jobId:D.running.jobId,prosjekt:D.running.prosjekt,type:D.running.type};
 T.confirmDiscard=false;save();repaintClock();say('Klokka går');
}
function stopClock(){
 const r=D.running;if(!r)return;
 const end=Date.now();if(r.pausedAt){r.pauseMs+=end-r.pausedAt;r.pausedAt=null;}
 const workMin=Math.round((end-r.start-r.pauseMs)/60000),pauseMin=Math.round(r.pauseMs/60000),spanMin=Math.round((end-r.start)/60000);
 if(workMin<1){D.running=null;save();T.confirmDiscard=false;refresh();say('Under ett minutt. Ingenting ble ført.');return;}
 const base={id:newId(),dato:iso(new Date(r.start)),type:r.type,jobId:r.jobId,prosjekt:r.prosjekt,notat:r.notat,km:'',createdAt:end,updatedAt:end};
 let entry,long=false;
 if(spanMin<1440)entry=cleanEntry({...base,fra:clockOf(r.start),til:clockOf(end),pause:pauseMin?String(pauseMin):'',timer:''});
 else{long=true;entry=cleanEntry({...base,fra:'',til:'',pause:'',timer:field(Math.min(24,workMin/60))});}
 D.entries.push(entry);D.last={jobId:entry.jobId,prosjekt:entry.prosjekt,type:entry.type};
 T.clock={jobId:r.jobId,prosjekt:r.prosjekt,type:'ord',notat:''};
 D.running=null;save();
 T.form={...entry};T.formError='';T.confirmDel=false;T.confirmDiscard=false;T.anchor=entry.dato;
 refresh();focusForm();
 say(long?'Klokka gikk i over et døgn. Sjekk og juster timene.':`Ført ${fmtH(hoursOf(entry))} t. Sjekk og juster om nødvendig.`);
}
function togglePause(){
 const r=D.running;if(!r)return;const now=Date.now();
 if(r.pausedAt){r.pauseMs+=now-r.pausedAt;r.pausedAt=null;say('Klokka går igjen');}
 else{r.pausedAt=now;say('Pause');}
 save();repaintClock();
}
function setStart(value){
 const r=D.running,m=mins(value);if(!r||m==null)return;
 const d=new Date(r.start);d.setHours(Math.floor(m/60),m%60,0,0);
 let t=d.getTime();if(t>Date.now())t-=864e5;if(Date.now()-t>=864e5)t+=864e5;
 if(t>Date.now())return;
 r.start=t;save();
 const el=document.getElementById('time-display');if(el)el.textContent=hms(elapsed(r));
}
function fillFrom(src){Object.assign(T.form,src);T.formError='';repaintForm();updateCalc();}
function newJobFor(target,prosjekt){
 if(!app)return '';
 const d=new Date(),id=app.newJob((prosjekt||'').trim()||`Jobb ${d.getDate()}.${d.getMonth()+1}`);
 say('Ny jobb laget. Gi den navn under Mine jobber.');
 return id;
}
function exportPeriod(kind){
 const r=range(),list=entriesIn(r),jm=jobMap();
 if(!list.length){say(`Ingen timer ført ${T.period==='week'?'denne uka':'denne måneden'}.`);return;}
 const title=T.period==='week'?`Timeliste uke ${weekNo(r.from)}`:`Timeliste ${rangeLabel(r).toLowerCase()}`;
 if(kind==='copy'){app&&app.copy(periodText(r,list,jm),'Timelisten er kopiert');return;}
 if(kind==='mail'){
  const body=periodText(r,list,jm),to=D.settings.leder.trim();
  const url=`mailto:${encodeURIComponent(to).replace(/%40/g,'@')}?subject=${encodeURIComponent(title+(D.settings.navn?' – '+D.settings.navn:''))}&body=${encodeURIComponent(body)}`;
  if(url.length>7500){app&&app.copy(body,'Timelisten er kopiert. Lim den inn i e-posten.');location.href=`mailto:${encodeURIComponent(to).replace(/%40/g,'@')}?subject=${encodeURIComponent(title)}`;return;}
  location.href=url;return;
 }
 if(kind==='csv'){const name=fileName(r)+'.csv';app&&app.download(name,csvText(list,jm),'text/csv;charset=utf-8').then(()=>say('CSV-filen er lastet ned'));return;}
 if(kind==='print'){
  const w=window.open('','_blank');
  if(!w){say('Tillat en ny fane for å åpne timelisten.');return;}
  w.document.open();w.document.write(printDoc(r,list,jm));w.document.close();try{w.opener=null;}catch(e){}
 }
}
const fileName=r=>('Timeliste '+(T.period==='week'?`uke ${weekNo(r.from)} ${parseDate(r.from).getFullYear()}`:rangeLabel(r))+(D.settings.navn?' '+D.settings.navn:'')).replace(/[\\/:*?"<>|]+/g,' ').trim();

/* ---------- Tekst, CSV og utskrift ---------- */
function periodText(r,list,jm){
 const s=D.settings,L=[];
 L.push(`Timeliste ${T.period==='week'?`uke ${weekNo(r.from)} (${rangeLabel(r)})`:rangeLabel(r)}`);
 const who=[s.navn,s.ansattnr?'ansattnr '+s.ansattnr:''].filter(Boolean).join(', ');if(who)L.push(who);
 L.push('');
 let day='';
 for(const e of list){
  if(e.dato!==day){if(day)L.push('');day=e.dato;const dl=list.filter(x=>x.dato===day);L.push(`${dayLabel(day)} – ${fmtH(sumH(dl))} t`);}
  const bits=[e.fra&&e.til?`${e.fra}–${e.til}`+(num(e.pause)?` (pause ${fmtH(num(e.pause))} min)`:''):'',`${fmtH(hoursOf(e))} t`,TYPE[e.type],jobLabel(e,jm)+(e.jobId&&jm.get(e.jobId)&&e.prosjekt?` (${e.prosjekt})`:''),num(e.km)?fmtH(num(e.km))+' km':''].filter(Boolean);
  L.push('  '+bits.join(' · ')+(e.notat?` – ${e.notat}`:''));
 }
 L.push('');
 const types=TYPES.map(([k,n])=>[n,sumH(list.filter(e=>e.type===k))]).filter(([,h])=>h>0);
 const km=list.reduce((t,e)=>t+(num(e.km)||0),0);
 L.push(`Sum: ${fmtH(sumH(list))} t`+(types.length>1||types[0]&&types[0][0]!=='Ordinær'?` (${types.map(([n,h])=>`${n} ${fmtH(h)}`).join(' · ')})`:'')+(km?` · ${fmtH(km)} km`:''));
 const jobs=groupByJob(list,jm);
 if(jobs.length>1){L.push('');L.push('Per jobb:');for(const j of jobs)L.push(`  ${j.label}: ${fmtH(j.h)} t`);}
 return L.join('\n');
}
function csvText(list,jm){
 const q=x=>{let s=String(x??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return /[;"\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
 const jobs=jobsList(),jf=id=>jobs.find(j=>j.id===id)||{};
 const head=['Dato','Ukedag','Uke','Fra','Til','Pause (min)','Timer','Timetype','Jobb','Kunde','Adresse','Prosjekt/ordrenr','Km','Beskrivelse','Navn','Ansattnr'];
 const rows=list.map(e=>{const j=jf(e.jobId);return [dmy(e.dato),DAYS[weekday(e.dato)],weekNo(e.dato),e.fra,e.til,e.fra&&e.til?e.pause:'',field(hoursOf(e)),TYPE[e.type],e.jobId?(j.title||'Slettet jobb'):'',j.kunde||'',j.adresse||'',e.prosjekt,e.km,e.notat,D.settings.navn,D.settings.ansattnr];});
 return '﻿'+[head,...rows].map(r=>r.map(q).join(';')).join('\r\n');
}
function printDoc(r,list,jm){
 const s=D.settings,co=app?app.company():{},jobs=groupByJob(list,jm);
 const types=TYPES.map(([k,n])=>[n,sumH(list.filter(e=>e.type===k))]).filter(([,h])=>h>0);
 const km=list.reduce((t,e)=>t+(num(e.km)||0),0);
 let rows='',day='';
 for(const e of list){
  if(e.dato!==day){day=e.dato;const dl=list.filter(x=>x.dato===day);rows+=`<tr class="day"><td colspan="6">${esc(dayLabel(day))}</td><td class="r">${fmtH(sumH(dl))} t</td></tr>`;}
  rows+=`<tr><td>${e.fra&&e.til?esc(e.fra)+'–'+esc(e.til):''}</td><td class="r">${e.fra&&e.til&&num(e.pause)?fmtH(num(e.pause)):''}</td><td>${esc(TYPE[e.type])}</td><td>${esc(jobLabel(e,jm))}${e.jobId&&jm.get(e.jobId)&&e.prosjekt?`<br><small>${esc(e.prosjekt)}</small>`:''}</td><td>${esc(e.notat)}</td><td class="r">${num(e.km)?fmtH(num(e.km)):''}</td><td class="r">${fmtH(hoursOf(e))}</td></tr>`;
 }
 const period=T.period==='week'?`Uke ${weekNo(r.from)} · ${rangeLabel(r)}`:rangeLabel(r);
 return `<!doctype html><html lang="nb"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(fileName(r))}</title><style>
 body{font:14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;color:#14212c;max-width:900px;margin:0 auto;padding:28px 22px}
 h1{font-size:26px;margin:0 0 2px}.sub{color:#56687a;margin:0 0 18px}
 .meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:6px 18px;padding:12px 14px;background:#f2f4f0;border-radius:8px;margin-bottom:18px}.meta span{display:block;font-size:11px;color:#56687a;text-transform:uppercase;letter-spacing:.06em}
 table{width:100%;border-collapse:collapse}th,td{padding:7px 6px;border-bottom:1px solid #dde3e8;text-align:left;vertical-align:top}th{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#56687a}.r{text-align:right;white-space:nowrap}
 tr.day td{background:#203b34;color:#fff;font-weight:650;border:0}small{color:#56687a}
 .tot{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:20px}.tot h2{font-size:14px;margin:0 0 6px}.tot div div{display:flex;justify-content:space-between;border-bottom:1px solid #eef1f3;padding:4px 0}.sum{font-size:18px;font-weight:700}
 .sign{display:grid;grid-template-columns:1fr 1fr;gap:30px;margin-top:46px}.sign div{border-top:1px solid #14212c;padding-top:6px;font-size:12px;color:#56687a}
 button{font:600 13px system-ui;padding:11px 17px;border:0;border-radius:8px;background:#203b34;color:#fff;cursor:pointer}.print-actions{margin:0 0 22px}
 @media print{.print-actions{display:none}body{padding:0;max-width:none}tr{break-inside:avoid}.tot,.sign{break-inside:avoid}}@page{margin:16mm}
 </style></head><body><div class="print-actions"><button onclick="window.print()">Skriv ut / lagre som PDF</button></div>
 <h1>Timeliste</h1><p class="sub">${esc(period)}</p>
 <div class="meta"><div><span>Navn</span>${esc(s.navn)||'&nbsp;'}</div><div><span>Ansattnummer</span>${esc(s.ansattnr)||'&nbsp;'}</div>${co.firma?`<div><span>Firma</span>${esc(co.firma)}</div>`:''}<div><span>Skrevet ut</span>${esc(dmy(todayISO()))}</div></div>
 <table><thead><tr><th>Tid</th><th class="r">Pause</th><th>Type</th><th>Jobb / prosjekt</th><th>Beskrivelse</th><th class="r">Km</th><th class="r">Timer</th></tr></thead><tbody>${rows}</tbody></table>
 <div class="tot"><div><h2>Sum per timetype</h2>${types.map(([n,h])=>`<div><span>${esc(n)}</span><b>${fmtH(h)} t</b></div>`).join('')}${km?`<div><span>Kjøring</span><b>${fmtH(km)} km</b></div>`:''}<div class="sum"><span>Sum</span><span>${fmtH(sumH(list))} t</span></div></div><div><h2>Per jobb</h2>${jobs.map(j=>`<div><span>${esc(j.label)}</span><b>${fmtH(j.h)} t</b></div>`).join('')}</div></div>
 <div class="sign"><div>Signatur ansatt og dato</div><div>Godkjent av leder og dato</div></div>
 </body></html>`;
}

/* ---------- Hendelser ---------- */
document.addEventListener('input',ev=>{
 const t=ev.target;if(!t.closest||!t.closest('#time-root'))return;
 if(t.dataset.tf){
  const k=t.dataset.tf;if(k==='jobId'&&t.value==='__new')return;
  T.form[k]=t.value;
  if(['fra','til','pause','timer','dato'].includes(k)){if(T.formError){T.formError='';document.querySelector('#time-form .inline-error')?.remove();}updateCalc();}
  return;
 }
 if(t.dataset.clock){
  const k=t.dataset.clock;if(k==='jobId'&&t.value==='__new')return;
  if(k==='startTime')return;
  if(D.running){D.running[k]=t.value;save();}else T.clock[k]=t.value;
  return;
 }
 if(t.dataset.tset){D.settings[t.dataset.tset]=t.value.slice(0,200);save();}
});
document.addEventListener('change',ev=>{
 const t=ev.target;if(!t.closest||!t.closest('#time-root'))return;
 if(t.value==='__new'&&(t.dataset.tf==='jobId'||t.dataset.clock==='jobId')){
  if(t.dataset.tf){T.form.jobId=newJobFor('form',T.form.prosjekt);repaintForm();}
  else{const id=newJobFor('clock',(D.running||T.clock).prosjekt);if(D.running){D.running.jobId=id;save();}else T.clock.jobId=id;repaintClock();}
  return;
 }
 if(t.dataset.clock==='startTime'){setStart(t.value);repaintClock();return;}
 if(t.dataset.tset==='normal'){const el=document.getElementById('time-sum');if(el)repaintPeriod();}
 if(t.dataset.tset==='dagFra'||t.dataset.tset==='dagTil'){if(!T.form.id){const chip=document.querySelector('[data-time-action="fill-day"]');if(chip)chip.textContent=`Vanlig dag ${D.settings.dagFra}–${D.settings.dagTil}`;}}
});
document.addEventListener('toggle',ev=>{if(ev.target&&ev.target.id==='time-settings')T.openSettings=ev.target.open;},true);
document.addEventListener('click',ev=>{
 const b=ev.target.closest&&ev.target.closest('[data-time-action]');if(!b)return;
 const act=b.dataset.timeAction;ev.preventDefault();
 switch(act){
  case 'start':startClock();break;
  case 'stop':stopClock();break;
  case 'pause':togglePause();break;
  case 'discard':T.confirmDiscard=true;repaintClock();break;
  case 'discard-no':T.confirmDiscard=false;repaintClock();break;
  case 'discard-yes':D.running=null;T.confirmDiscard=false;save();repaintClock();say('Klokka er nullstilt');break;
  case 'save':saveForm();break;
  case 'clear':T.form=blankForm({dato:T.form.dato,type:T.form.type,jobId:T.form.jobId,prosjekt:T.form.prosjekt});T.formError='';repaintForm();break;
  case 'cancel-edit':T.form=blankForm();T.formError='';T.confirmDel=false;repaintForm();repaintPeriod();break;
  case 'as-new':T.form={...T.form,id:null,dato:todayISO()};T.formError='';T.confirmDel=false;repaintForm();repaintPeriod();focusForm();say('Kopiert til i dag. Juster og trykk «Før timene».');break;
  case 'delete':T.confirmDel=true;repaintForm();break;
  case 'delete-no':T.confirmDel=false;repaintForm();break;
  case 'delete-yes':{D.entries=D.entries.filter(e=>e.id!==T.form.id);save();T.form=blankForm();T.confirmDel=false;refresh();say('Føringen er slettet');break;}
  case 'edit':{const e=D.entries.find(x=>x.id===b.dataset.id);if(!e)break;T.form={...e};T.formError='';T.confirmDel=false;repaintForm();repaintPeriod();focusForm();break;}
  case 'add-day':T.form={...blankForm(),dato:b.dataset.date};T.formError='';T.confirmDel=false;repaintForm();repaintPeriod();focusForm();break;
  case 'fill-day':{const s=D.settings;fillFrom({fra:normTime(s.dagFra),til:normTime(s.dagTil),pause:s.pause||''});break;}
  case 'fill-last':{const e=D.entries.slice().sort((a,b)=>b.updatedAt-a.updatedAt)[0];if(e)fillFrom({fra:e.fra,til:e.til,pause:e.pause,timer:e.timer,type:e.type,jobId:e.jobId,prosjekt:e.prosjekt});break;}
  case 'period':T.period=b.dataset.v==='month'?'month':'week';try{localStorage.setItem('rorkassa.timer.periode.v1',T.period);}catch(e){}repaintPeriod();break;
  case 'prev':case 'next':{const n=act==='next'?1:-1;if(T.period==='week')T.anchor=addDays(mondayOf(T.anchor),7*n);else{const d=parseDate(T.anchor);T.anchor=iso(new Date(d.getFullYear(),d.getMonth()+n,1));}repaintPeriod();break;}
  case 'now':T.anchor=todayISO();repaintPeriod();break;
  case 'open-job':if(app)app.openJob(b.dataset.id);break;
  case 'copy':case 'mail':case 'csv':case 'print':exportPeriod(act);break;
 }
});

/* ---------- Klokke i toppen og menyen ---------- */
let pill=null;
function ensurePill(){
 if(pill)return pill;const host=document.querySelector('.top-right');if(!host)return null;
 pill=document.createElement('a');pill.className='time-pill';pill.href='#timer';pill.hidden=true;
 host.insertBefore(pill,host.firstChild);return pill;
}
function paintNav(){
 const n=document.getElementById('nav-time');if(n)n.textContent=fmtH(weekHours())+' t';
 const item=document.querySelector('.tabs a[data-v="timer"]');if(item)item.classList.toggle('time-running',!!D.running);
 paintPill();
}
function paintPill(){
 const p=ensurePill();if(!p)return;const r=D.running;
 if(!r){if(!p.hidden)p.hidden=true;return;}
 const text=hm(elapsed(r));
 const label=`${r.pausedAt?'Pause':'Klokka går'}: ${text}. Åpne timeføring`;
 if(p.dataset.t!==text+(r.pausedAt?'p':'')){p.dataset.t=text+(r.pausedAt?'p':'');p.innerHTML=`${ic('clock')}<span>${text}</span>`;p.setAttribute('aria-label',label);p.classList.toggle('is-paused',!!r.pausedAt);}
 if(p.hidden)p.hidden=false;
}
function tick(){
 const r=D.running,el=document.getElementById('time-display');
 if(el&&r)el.textContent=hms(elapsed(r));
 if(r)paintPill();
}
setInterval(tick,1000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){tick();paintNav();}});

/* ---------- Grensesnitt mot app.js ---------- */
root.RorkassaTimer={
 html,mount,paintNav,
 connect(bridge){app=bridge;paintNav();},
 preselectJob(id){if(!D.running)T.clock.jobId=id;if(!T.form.id)T.form.jobId=id;},
 jobHours(id){const list=D.entries.filter(e=>e.jobId===id).sort(byTime);return {hours:round2(sumH(list)),count:list.length,from:list[0]?.dato||'',to:list[list.length-1]?.dato||''};},
 count:()=>D.entries.length,
 status(){const r=D.running;return r?{running:true,paused:!!r.pausedAt,ms:Math.max(0,elapsed(r)),start:r.start,jobId:r.jobId||''}:{running:false};},
 start(jobId){if(D.running)return false;if(jobId!=null)T.clock.jobId=jobId;startClock();paintNav();return true;},
 exportData:()=>({entries:D.entries,settings:D.settings}),
 sanitize(raw){if(!raw||typeof raw!=='object'||!Array.isArray(raw.entries))return null;if(raw.entries.length>50000)throw Error('Sikkerhetskopien har for mange timeføringer.');return {entries:raw.entries.map(cleanEntry).filter(Boolean),settings:cleanSettings(raw.settings)};},
 importData(data){
  if(!data||!Array.isArray(data.entries))return 0;
  const sig=e=>JSON.stringify([e.dato,e.fra,e.til,e.pause,e.timer,e.type,e.jobId,e.prosjekt,e.km,e.notat]);
  const have=new Map(D.entries.map(e=>[e.id,e])),sigs=new Set(D.entries.map(sig));let n=0;
  for(const e of data.entries){if(sigs.has(sig(e)))continue;const x={...e};if(have.has(x.id))x.id=newId();D.entries.push(x);sigs.add(sig(x));have.set(x.id,x);n++;}
  if(data.settings)for(const k in DEF_SET)if(!D.settings[k]||D.settings[k]===DEF_SET[k])if(data.settings[k])D.settings[k]=data.settings[k];
  save();return n;
 }
};
})(globalThis);
