
(function(){
'use strict';
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{if(v==null)return null;const s=String(v).replace(/[\s ]/g,'').replace(',','.');if(s==='')return null;const n=Number(s);return Number.isFinite(n)?n:null;};
const fmt=(n,d=0)=>Number.isFinite(n)?n.toLocaleString('nb-NO',{minimumFractionDigits:d,maximumFractionDigits:d}):'–';
const fmtA=(n,max=2)=>Number.isFinite(n)?n.toLocaleString('nb-NO',{maximumFractionDigits:max}):'–';
const kr=n=>fmt(n,2)+' kr';
const toField=n=>String(Math.round(n*1000)/1000).replace('.',',');
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const clone=o=>JSON.parse(JSON.stringify(o));
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
const dateNo=s=>{if(!s)return'';const p=String(s).split('-');return p.length===3?(+p[2])+'.'+(+p[1])+'.'+p[0]:s;};

const GROSS=[
  {key:'ahlsell',name:'Ahlsell',url:'https://www.ahlsell.no/'},
  {key:'dahl',name:'Brødrene Dahl',url:'https://www.dahl.no/'},
  {key:'heidenreich',name:'Heidenreich',url:'https://www.heidenreich.no/'},
  ...['kruge','tyco','armatec','abkqviller'].map(key=>({key,name:globalThis.RorkassaCatalogue.SOURCES[key].name,url:globalThis.RorkassaCatalogue.SOURCES[key].origin+'/'}))
];
const KILDER=['Ahlsell','Brødrene Dahl','Heidenreich','Kruge','Tyco','Armatec','ABK-Qviller','Annen'];
const UNITS=['stk','m','sett','pk','rull','l','kg','t'];
const DEF={firma:'',orgnr:'',telefon:'',epost:'',timepris:'',paslag:'',mva:'25'};
const PIPES={
  kobber:{name:'Kobber',items:[['12×1',10],['15×1',13],['18×1',16],['22×1',20],['28×1,2',25.6],['35×1,5',32],['42×1,5',39],['54×2',50]]},
  pex:{name:'PEX',items:[['12×2,0',8],['15×2,5',10],['18×2,5',13],['22×3,0',16],['28×4,0',20]]},
  kompositt:{name:'Komposittrør',items:[['16×2,0',12],['20×2,25',15.5],['25×2,5',20],['32×3,0',26],['40×4,0',32]]},
  staal:{name:'Stålrør',items:[['DN15 (½″)',16.1],['DN20 (¾″)',21.7],['DN25 (1″)',27.3],['DN32 (1¼″)',36],['DN40 (1½″)',41.9],['DN50 (2″)',53.1]]},
  avlop:{name:'Avløp PP',items:[['32',28.4],['40',36.4],['50',46.4],['75',71.2],['110',104.6]]}
};
const CALCS=[['fall','Fall'],['off','Forskyvning'],['vol','Rørvolum'],['dim','Dimensjon'],['tr','Trykk']];
const CALC_DEF={tab:'fall',fall:{mode:'hoyde',len:'4,5',val:'60',unit:'ratio',dh:'75'},off:{f:'300',ang:'45',ded:''},vol:{rows:[{p:'kobber:3',len:'20',id:''},{p:'pex:1',len:'35',id:''}]},dim:{q:'0,6',qu:'ls',fam:'kobber',v:'2,0'},tr:{p:'4,5',h:'7',cv:'1',cu:'bar'}};
const EXAMPLE={title:'Bytte varmtvannsbereder',timer:'5',lines:[
  {navn:'Varmtvannsbereder 200 l',ant:'1',enhet:'stk'},
  {navn:'Blandeventil',ant:'1',enhet:'stk'},
  {navn:'Sikkerhetsventil',ant:'1',enhet:'stk'},
  {navn:'Rør-i-rør PEX 15 mm',ant:'6',enhet:'m'},
  {navn:'Koblingsmateriell',ant:'1',enhet:'sett'}
]};

/* ---------- Tilstand ---------- */
const S={mode:'local',settings:{...DEF},varer:[],jobs:{},activeJob:null,view:'sok',editId:null,q:'',
  newItem:null,editItem:null,confirm:null,picker:false,pickQ:'',imp:null,calc:clone(CALC_DEF),renderPending:false};
const LS='rorkassa.data.v1',LSUI='rorkassa.ui.v1';
const lsRead=k=>{try{return JSON.parse(localStorage.getItem(k)||'null');}catch(e){return null;}};
let lsWrite=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}};
function loadLocal(){
  const d=lsRead(LS);
  if(d){S.settings={...DEF,...(d.settings||{})};S.varer=Array.isArray(d.varer)?d.varer:[];S.jobs=d.jobs&&typeof d.jobs==='object'?d.jobs:{};}
  const u=lsRead(LSUI);
  if(u){S.activeJob=u.activeJob||null;if(u.calc){for(const k in CALC_DEF){if(u.calc[k]!=null)S.calc[k]=typeof CALC_DEF[k]==='object'?{...CALC_DEF[k],...u.calc[k]}:u.calc[k];}}}
}
let lsT;
function saveLocalSoon(){clearTimeout(lsT);lsT=setTimeout(saveLocalNow,250);}
function saveLocalNow(){lsWrite(LS,{settings:S.settings,varer:S.varer,jobs:S.jobs});}
let uiT;
function saveUI(){clearTimeout(uiT);uiT=setTimeout(()=>lsWrite(LSUI,{activeJob:S.activeJob,calc:S.calc}),300);}

/* ---------- Lagring på kontoen (db), med nettleser som reserve ---------- */
const C={col:null,unsub:null,timers:{},busy:{},dirty:{},written:{},retry:{},chunks:0,first:false,loadT:null,backup:null,dl:null};
const CHUNK=600;
const chunkCount=()=>Math.ceil(S.varer.length/CHUNK);
function docFor(id){
  if(id==='settings')return{kind:'settings',...S.settings};
  if(id.startsWith('varer-')){const n=+id.slice(6);if(n>=chunkCount())return null;return{kind:'varer',n,items:S.varer.slice(n*CHUNK,(n+1)*CHUNK)};}
  const j=S.jobs[id];return j?clone(j):null;
}
function save(what){
  if(S.mode==='local'){saveLocalSoon();return;}
  if(what==='varer'){const n=Math.max(chunkCount(),C.chunks);for(let i=0;i<n;i++)queue('varer-'+i);return;}
  queue(what);
}
function queue(id,delay=700){clearTimeout(C.timers[id]);setSync('saving');C.timers[id]=setTimeout(()=>{delete C.timers[id];flush(id);},delay);}
const pending=id=>!!(C.timers[id]||C.busy[id]||C.dirty[id]);
async function flush(id){
  if(S.mode!=='cloud')return;
  if(C.busy[id]){C.dirty[id]=true;return;}
  const data=docFor(id);const str=JSON.stringify(data);
  if(C.written[id]===str){idle();return;}
  C.busy[id]=true;C.dirty[id]=false;
  try{const ref=C.col.doc(id);if(data===null)await ref.delete();else await ref.set(data);C.written[id]=str;C.retry[id]=0;}
  catch(e){C.busy[id]=false;onWriteError(e,id);return;}
  C.busy[id]=false;
  if(C.dirty[id]){flush(id);return;}
  idle();
}
function idle(){const busy=Object.keys(C.timers).length||Object.values(C.busy).some(Boolean);setSync(busy?'saving':'saved');}
function onWriteError(e,id){
  const code=e&&e.code;
  if(code==='unavailable'&&!(C.retry[id]>0)){C.retry[id]=1;setTimeout(()=>flush(id),1200+Math.random()*1200);return;}
  if(code==='quota_exceeded'){setSync('error');toast('Lagringen er full. Slett gamle jobber eller varer.');return;}
  goLocal();
  toast('Lagrer i denne nettleseren i stedet');
}
function goLocal(){
  if(S.mode==='local')return;
  S.mode='local';
  try{C.unsub&&C.unsub();}catch(e){}
  for(const k in C.timers)clearTimeout(C.timers[k]);
  C.timers={};clearTimeout(C.loadT);
  if(C.backup){
    S.jobs={...C.backup.jobs,...S.jobs};
    const seen=new Set(S.varer.map(v=>v.id));
    S.varer=S.varer.concat(C.backup.varer.filter(v=>!seen.has(v.id)));
  }
  saveLocalNow();setSync('local');softRender();
}
async function initCloud(){
  const cl=window.claude;
  if(!cl||typeof cl.use!=='function')return;
  cl.use('downloads').then(d=>{if(d){C.dl=d;softRender();}}).catch(()=>{});
  let db=null,user=null;
  try{[db,user]=await Promise.all([cl.use('db'),cl.use('user')]);}catch(e){return;}
  if(!db||!user)return;
  let uid=null;
  try{uid=await user.id();}catch(e){}
  if(!uid)return;
  try{if((await user.can('data.write'))===false)return;}catch(e){}
  try{C.col=db.collection('data/users/'+uid);}catch(e){return;}
  C.backup={settings:clone(S.settings),varer:clone(S.varer),jobs:clone(S.jobs)};
  S.mode='cloud';setSync('loading');
  C.loadT=setTimeout(()=>{if(!C.first)setSync('slow');},10000);
  C.unsub=C.col.onSnapshot(applySnap,()=>{clearTimeout(C.loadT);goLocal();});
}
function applySnap(snap){
  const before=JSON.stringify([S.jobs,S.settings,S.varer.length]);
  const jobs={},chunks={};let settings=null;
  for(const d of snap.docs){
    const v=d.data();if(!v)continue;const id=d.id;
    if(id==='settings')settings=v;
    else if(id.startsWith('varer-'))chunks[+id.slice(6)]=Array.isArray(v.items)?v.items:[];
    else if(id.startsWith('j-'))jobs[id]=v;
    else continue;
    if(!pending(id))C.written[id]=JSON.stringify(v);
  }
  const merged={};
  for(const id in jobs){if(pending(id)){if(S.jobs[id])merged[id]=S.jobs[id];}else merged[id]=clone(jobs[id]);}
  for(const id in S.jobs)if(!(id in merged)&&pending(id))merged[id]=S.jobs[id];
  S.jobs=merged;
  if(settings&&!pending('settings')){const s={...settings};delete s.kind;S.settings={...DEF,...s};}
  const idx=Object.keys(chunks).map(Number).sort((a,b)=>a-b);
  C.chunks=idx.length?idx[idx.length-1]+1:0;
  const vp=Object.keys(C.timers).some(k=>k.startsWith('varer-'))||Object.keys(C.busy).some(k=>k.startsWith('varer-')&&C.busy[k]);
  if(!vp)S.varer=idx.flatMap(i=>chunks[i].map(x=>({...x})));
  if(!C.first&&!snap.metadata.fromCache){
    C.first=true;clearTimeout(C.loadT);idle();
    const b=C.backup;
    if(snap.empty&&b&&(Object.keys(b.jobs).length||b.varer.length)){
      S.jobs=clone(b.jobs);S.varer=clone(b.varer);S.settings={...DEF,...b.settings};
      save('settings');save('varer');for(const id in S.jobs)save(id);
      toast('Flyttet dataene dine fra nettleseren til kontoen');
    }
  }
  if(S.editId&&!S.jobs[S.editId])S.editId=null;
  if(JSON.stringify([S.jobs,S.settings,S.varer.length])!==before||S.view==='sok')softRender();
}
function setSync(s){
  const el=$('#sync');if(!el)return;
  const t={local:'Lagres på denne enheten',loading:'Kobler til …',saving:'Lagrer …',saved:'Lagret på kontoen',slow:'Venter på lagring …',error:'Kunne ikke lagre'};
  el.dataset.s=s;el.textContent=t[s]||'';
}

/* ---------- Hjelpere ---------- */
let toastT;
function toast(msg){const t=$('#toast');t.textContent=msg;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>{t.hidden=true;},2800);}
function copyText(text,ok){
  let p;try{p=navigator.clipboard.writeText(text);}catch(e){p=Promise.reject(e);}
  return p.then(()=>{toast(ok);return true;},()=>{showCopyBox(text);return false;});
}
function showCopyBox(text){
  const box=$('#copybox');
  if(!box){toast('Kunne ikke kopiere automatisk');return;}
  box.innerHTML='<div class="field copybox"><label for="copy-ta">Marker og kopier teksten</label><textarea id="copy-ta" readonly></textarea></div>';
  const ta=$('#copy-ta');ta.value=text;ta.focus();ta.select();
}
const unitOpts=sel=>UNITS.concat(sel&&!UNITS.includes(sel)?[sel]:[]).map(u=>`<option value="${esc(u)}"${u===sel?' selected':''}>${esc(u)}</option>`).join('');
const kildeOpts=sel=>`<option value="">–</option>`+KILDER.map(k=>`<option${k===sel?' selected':''}>${esc(k)}</option>`).join('');
const norm=s=>String(s||'').toLowerCase().replace(/×/g,'x').replace(/[°º]/g,'').replace(/,/g,'.');
function isTyping(){const a=document.activeElement;return !!(a&&$('#view').contains(a)&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));}
function softRender(){if(isTyping()){S.renderPending=true;return;}render();}

/* ---------- Varer og søk ---------- */
function searchVarer(q){
  if(!q)return S.varer.slice().reverse().slice(0,60);
  const toks=norm(q).split(/\s+/).filter(Boolean);const qn=q.replace(/\s/g,'');
  const out=S.varer.filter(v=>{const h=norm(v.navn+' '+v.nrf+' '+v.kilde);return toks.every(t=>h.includes(t));});
  const sc=v=>(v.nrf===qn?4:0)+(v.nrf&&v.nrf.startsWith(qn)?2:0)+(norm(v.navn).startsWith(toks[0])?1:0);
  return out.sort((a,b)=>sc(b)-sc(a)||String(a.navn).localeCompare(String(b.navn),'nb'));
}
function itemForm(kind,d){
  return `<div class="card" id="${kind}-form">
    ${kind==='ni'?`<div class="field"><label for="ni-paste">Lim inn fra produktsiden <span class="opt">(valgfritt)</span></label><textarea id="ni-paste" rows="2" placeholder="Lim inn navn og NRF-nummer, så fylles feltene ut"></textarea></div>`:''}
    <div class="g2">
      <div class="field"><label for="${kind}-nrf">NRF-nummer</label><input id="${kind}-nrf" class="mono" inputmode="numeric" autocomplete="off" value="${esc(d.nrf)}"></div>
      <div class="field"><label for="${kind}-enhet">Enhet</label><select id="${kind}-enhet">${unitOpts(d.enhet||'stk')}</select></div>
    </div>
    <div class="field"><label for="${kind}-navn">Beskrivelse</label><input id="${kind}-navn" autocomplete="off" value="${esc(d.navn)}" placeholder="F.eks. Bend 45° PP 110"></div>
    <div class="g2">
      <div class="field"><label for="${kind}-kilde">Leverandør</label><select id="${kind}-kilde">${kildeOpts(d.kilde)}</select></div>
      <div class="field"><label for="${kind}-pris">Innpris <span class="opt">(valgfritt)</span></label><input id="${kind}-pris" inputmode="decimal" autocomplete="off" value="${esc(d.pris)}" placeholder="kr eks. mva"></div>
    </div>
    ${kind==='ni'
      ?`<div class="actions"><button class="btn primary" data-act="ni-save-add">Lagre og legg i jobb</button><button class="btn" data-act="ni-save">Lagre</button><button class="btn ghost" data-act="ni-cancel">Avbryt</button></div>`
      :S.confirm==='item:'+d.id
        ?`<div class="confirm"><p>Slette «${esc(d.navn||d.nrf)}» fra Mine varer?</p><button class="btn danger" data-act="ie-del-yes" data-id="${d.id}">Slett</button><button class="btn" data-act="confirm-no">Avbryt</button></div>`
        :`<div class="actions"><button class="btn primary" data-act="ie-save" data-id="${d.id}">Lagre</button><button class="btn" data-act="ie-cancel">Avbryt</button><button class="btn danger" data-act="ie-del" data-id="${d.id}">Slett</button></div>`}
  </div>`;
}
function readItemForm(kind){
  const g=id=>{const el=$('#'+kind+'-'+id);return el?el.value.trim():'';};
  return{nrf:g('nrf').replace(/\s/g,''),navn:g('navn'),enhet:g('enhet')||'stk',kilde:g('kilde'),pris:g('pris')};
}
function itemHTML(v){
  if(S.editItem===v.id)return `<li>${itemForm('ie',v)}</li>`;
  return `<li class="item">
    <div class="item-main">
      <div class="item-name">${esc(v.navn||'Uten beskrivelse')}</div>
      <div class="item-meta">${v.nrf?`<button class="nrf nrf-tag" data-act="copy-nrf" data-v="${esc(v.nrf)}" aria-label="NRF-nummer ${esc(v.nrf)}. Trykk for å kopiere.">${nrfTagInner(v.nrf)}</button>`:''}${v.kilde?`<span class="tag">${esc(v.kilde)}</span>`:''}<span>${esc(v.enhet||'stk')}</span>${num(v.pris)?`<span>${kr(num(v.pris))}</span>`:''}</div>
    </div>
    <div class="item-act"><button class="btn sm" data-act="item-edit" data-id="${v.id}">Endre</button><button class="btn sm primary" data-act="item-add" data-id="${v.id}" aria-label="Legg ${esc(v.navn)} i jobb">+ Jobb</button></div>
  </li>`;
}
function hitsHTML(){
  const q=S.q.trim();
  if(!S.varer.length)return `<div class="empty"><h3>Slik bygger du varelisten</h3><ol>
    <li>Skriv det du trenger i søkefeltet, for eksempel «bend 45 110».</li>
    <li>Trykk på en grossist. Søkeordet er kopiert, så du limer det inn i søket der og finner riktig vare.</li>
    <li>Kopier navn og NRF-nummer fra produktsiden, trykk «+ Ny vare» og lim inn. Feltene fylles ut.</li></ol>
    <p class="hint">Har du en vareliste i Excel eller CSV, kan du importere den nederst på siden.</p></div>`;
  const hits=searchVarer(q);
  if(!hits.length)return `<div class="empty"><p><b>Ingen av dine varer passer «${esc(q)}».</b></p><p class="hint">Søk hos en grossist over, og lagre varen du velger.</p><div><button class="btn primary" data-act="new-item">+ Ny vare</button></div></div>`;
  return `<p class="hint">${q?`${hits.length} treff${hits.length>100?', viser de 100 første':''}`:'Sist lagt til'}</p><ul class="list">${hits.slice(0,100).map(itemHTML).join('')}</ul>`;
}
function targetHTML(){
  const jobs=sortedJobs();
  if(!jobs.length)return `<p class="target">Trykk «+ Jobb» på en vare, så lages en ny materialliste.</p>`;
  return `<div class="target"><label for="active-job">Legges i:</label><select id="active-job">${jobs.map(j=>`<option value="${j.id}"${j.id===S.activeJob?' selected':''}>${esc(jobTitle(j))}</option>`).join('')}<option value="__new">+ Ny jobb</option></select></div>`;
}
function viewSok(){
  const q=S.q.trim();
  return `<section class="stack first">
    <div class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>
      <input id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="Søk på navn eller NRF-nummer" aria-label="Søk på navn eller NRF-nummer" value="${esc(S.q)}"></div>
    <div class="field"><span class="lbl" id="gross-lbl">${q?`Søk etter «${esc(q)}» hos`:'Søk hos grossist'}</span>
      <div class="gross-row">${GROSS.map(g=>`<a class="btn gbtn" href="${g.url}" target="_blank" rel="noopener" data-gross="${g.key}">${esc(g.name)}<small>kopierer og åpner</small></a>`).join('')}</div>
    </div>
  </section>
  <section class="stack">
    <div class="row"><h2>Mine varer<span class="count">${S.varer.length}</span></h2>${S.newItem?'':`<button class="btn sm" data-act="new-item">+ Ny vare</button>`}</div>
    ${S.newItem?itemForm('ni',S.newItem):''}
    <div id="target">${S.varer.length?targetHTML():''}</div>
    <div id="hits">${hitsHTML()}</div>
  </section>
  <section class="stack">${importHTML()}</section>`;
}
function importHTML(){
  const p=S.imp;
  let body=`<p class="hint">Har du en vareliste eller handleliste i Excel eller CSV, for eksempel fra kundeportalen hos grossisten? Velg filen, så finner appen kolonnene for NRF-nummer, beskrivelse, enhet og pris. Varer med samme NRF-nummer oppdateres.</p>
    <div class="g2"><div class="field"><label for="imp-kilde">Leverandør</label><select id="imp-kilde">${kildeOpts(p&&p.kilde)}</select></div>
    <div class="field"><label for="imp-file">Fil</label><input id="imp-file" type="file" accept=".csv,.txt,.tsv,.xlsx,.xls"></div></div>`;
  if(p&&p.error)body+=`<p class="hint" style="color:var(--bad)">${esc(p.error)}</p>`;
  if(p&&p.items){
    body+=`<p><b>Fant ${p.items.length} varer.</b> ${esc(p.cols)}</p>
    <div class="preview"><table><tr><th>NRF</th><th>Beskrivelse</th><th>Enhet</th><th>Pris</th></tr>${p.items.slice(0,4).map(i=>`<tr><td class="mono">${esc(i.nrf)}</td><td>${esc(i.navn)}</td><td>${esc(i.enhet)}</td><td>${esc(i.pris)}</td></tr>`).join('')}</table></div>
    <div class="actions"><button class="btn primary" data-act="imp-go">Importer ${p.items.length} varer</button><button class="btn" data-act="imp-cancel">Avbryt</button></div>`;
  }
  return `<details class="card" id="imp"${p?' open':''}><summary>Importer varer fra Excel eller CSV</summary>${body}</details>`;
}
function parsePaste(t){
  const m=t.match(/NRF[^0-9]{0,15}(\d{5,9})/i)||t.match(/\b(\d{7})\b/);
  const nrf=m?m[1]:'';
  const lines=t.split(/\r?\n/).map(s=>s.replace(/NRF[^0-9]{0,15}\d{5,9}/ig,'').trim()).filter(s=>s.length>2&&!/^\d[\d\s.,]*$/.test(s)&&!/^(pris|kr|lager|antall|legg i|på lager|varenr|art)/i.test(s));
  return{nrf,navn:lines[0]||''};
}
function parseCSV(text){
  text=text.replace(/^﻿/,'');
  const first=text.split(/\r?\n/,1)[0]||'';
  const cnt=c=>first.split(c).length-1;
  const d=[';','\t',','].sort((a,b)=>cnt(b)-cnt(a))[0];
  const rows=[];let row=[],cur='',q=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(q){if(ch==='"'){if(text[i+1]==='"'){cur+='"';i++;}else q=false;}else cur+=ch;}
    else if(ch==='"')q=true;
    else if(ch===d){row.push(cur);cur='';}
    else if(ch==='\n'){row.push(cur);rows.push(row);row=[];cur='';}
    else if(ch!=='\r')cur+=ch;
  }
  if(cur!==''||row.length){row.push(cur);rows.push(row);}
  return rows;
}
function normUnit(u){
  const s=String(u||'').trim().toLowerCase();
  if(!s)return'stk';
  if(/^(st|stk|stykk|pcs|pc|ea)\.?$/.test(s))return'stk';
  if(/^(m|mtr|meter)\.?$/.test(s))return'm';
  return s.length<=6?s:'stk';
}
function mapRows(rows){
  rows=rows.map(r=>r.map(c=>c==null?'':String(c))).filter(r=>r.some(c=>c.trim()!==''));
  if(!rows.length)return{error:'Fant ingen rader i filen.'};
  const head=rows[0].map(c=>c.toLowerCase().trim());
  const find=re=>head.findIndex(h=>re.test(h));
  let iN=find(/nrf/);if(iN<0)iN=find(/varenr|varenummer|artikkelnr|art\.? ?nr/);
  let iB=find(/beskr|navn|tekst|benevnelse/);
  const iE=find(/^enhet|enhet$|unit/), iP=find(/pris|price|netto/), iK=find(/grossist|kilde|supplier/);
  let start=1;
  if(iN<0&&iB<0){start=0;iN=0;iB=rows[0].length>1?1:-1;}
  if(iB===iN)iB=-1;
  const items=[];
  for(let r=start;r<rows.length;r++){
    const row=rows[r];
    const nrf=iN>=0?(row[iN]||'').replace(/\s/g,''):'';
    const navn=iB>=0?(row[iB]||'').trim():'';
    if(!nrf&&!navn)continue;
    items.push({nrf,navn,enhet:iE>=0?normUnit(row[iE]):'stk',pris:iP>=0?(row[iP]||'').trim():'',kilde:iK>=0?(row[iK]||'').trim():''});
  }
  if(!items.length)return{error:'Fant ingen varer i filen. Sjekk at den har en kolonne for NRF-nummer eller beskrivelse.'};
  const nm=i=>start===1&&i>=0?`«${rows[0][i]}»`:'–';
  return{items,cols:`NRF: ${nm(iN)} · Beskrivelse: ${nm(iB)} · Enhet: ${nm(iE)} · Pris: ${nm(iP)}`};
}
function loadXLSX(){
  if(window.XLSX)return Promise.resolve(window.XLSX);
  return new Promise((res,rej)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';s.onload=()=>res(window.XLSX);s.onerror=()=>rej(new Error('load'));document.head.appendChild(s);});
}
async function readImportFile(file){
  const kilde=($('#imp-kilde')||{}).value||'';
  try{
    let rows;
    if(/\.xlsx?$/i.test(file.name)){
      const X=await loadXLSX();const wb=X.read(await file.arrayBuffer(),{type:'array'});
      rows=X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:false,defval:''});
    }else rows=parseCSV(await file.text());
    S.imp={kilde,...mapRows(rows)};
  }catch(e){S.imp={kilde,error:'Klarte ikke å lese filen. Prøv å lagre den som CSV og velg den på nytt.'};}
  render();
}
function doImport(){
  const p=S.imp;if(!p||!p.items)return;
  const kilde=($('#imp-kilde')||{}).value||p.kilde||'';
  const by=new Map(S.varer.filter(v=>v.nrf).map(v=>[v.nrf,v]));
  let add=0,upd=0;
  for(const it of p.items){
    const ex=it.nrf&&by.get(it.nrf);
    if(ex){if(it.navn)ex.navn=it.navn;if(it.enhet)ex.enhet=it.enhet;if(it.pris)ex.pris=it.pris;if(kilde||it.kilde)ex.kilde=kilde||it.kilde;upd++;}
    else{const v={id:newId(),nrf:it.nrf,navn:it.navn,enhet:it.enhet||'stk',kilde:kilde||it.kilde||'',pris:it.pris||''};S.varer.push(v);if(v.nrf)by.set(v.nrf,v);add++;}
  }
  S.imp=null;save('varer');
  const aj=S.jobs[S.activeJob];const filled=aj?fillPrices(aj):0;
  render();
  toast(`${add} nye varer${upd?`, ${upd} oppdatert`:''}${filled?` · ${filled} innpris fylt i jobben`:''}`);
}

/* ---------- Jobber ---------- */
const jobTitle=j=>j.title||'Jobb uten navn';
const sortedJobs=()=>Object.values(S.jobs).sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));
function newJob(seed){
  const now=Date.now();
  return{id:'j-'+newId(),title:'',kunde:'',adresse:'',dato:today(),merknad:'',lines:[],timer:'',timepris:S.settings.timepris||'',mva:S.settings.mva||'25',createdAt:now,updatedAt:now,...(seed||{})};
}
function touch(j){j.updatedAt=Date.now();if(S.activeJob!==j.id){S.activeJob=j.id;saveUI();}}
const unitPrice=l=>(num(l.innpris)||0)*(1+(num(l.paslag)||0)/100);
function totals(j){
  let inn=0,ut=0;
  for(const l of j.lines){const a=num(l.ant)||0,p=num(l.innpris)||0;inn+=a*p;ut+=a*unitPrice(l);}
  const arbeid=(num(j.timer)||0)*(num(j.timepris)||0);
  const eks=ut+arbeid;const mvaPct=num(j.mva);const mp=mvaPct==null?25:mvaPct;const mva=eks*mp/100;
  return{inn,ut,paslag:ut-inn,arbeid,eks,mvaPct:mp,mva,total:eks+mva,money:eks>0};
}
function ensureActive(){
  let j=S.jobs[S.activeJob];
  if(!j){const d=new Date();j=newJob({title:`Jobb ${d.getDate()}.${d.getMonth()+1}`});S.jobs[j.id]=j;S.activeJob=j.id;saveUI();}
  return j;
}
function addToJob(j,v){
  const ex=j.lines.find(l=>(v.nrf&&l.nrf===v.nrf)||(!v.nrf&&l.navn===v.navn&&!l.nrf));
  let n=1;
  if(ex){n=(num(ex.ant)||0)+1;ex.ant=toField(n);}
  else j.lines.push({id:newId(),nrf:v.nrf||'',navn:v.navn||'',ant:'1',enhet:v.enhet||'stk',innpris:v.pris||priceFor(v.nrf)||'',paslag:S.settings.paslag||''});
  touch(j);save(j.id);
  return{n,unit:(ex||v).enhet||'stk'};
}
/* ---------- Prisminne: din egen innpris huskes per NRF i Mine varer ----------
   Dine egne tall. Ingenting hentes fra andres systemer. Grossistens offisielle
   pris-API kan kobles på senere som en egen serverfunksjon. */
const cleanNrf=v=>String(v||'').replace(/\s/g,'');
function priceFor(nrf){nrf=cleanNrf(nrf);if(!nrf)return'';const v=S.varer.find(x=>x.nrf===nrf);return v&&v.pris?v.pris:'';}
function rememberPrice(nrf,pris,extra){
  nrf=cleanNrf(nrf);pris=String(pris==null?'':pris).trim();
  if(!nrf||!pris)return;
  let v=S.varer.find(x=>x.nrf===nrf);
  if(v){if(v.pris===pris)return;v.pris=pris;if(extra&&extra.enhet&&!v.enhet)v.enhet=extra.enhet;if(extra&&extra.kilde&&!v.kilde)v.kilde=extra.kilde;}
  else{v={id:newId(),nrf,navn:(extra&&extra.navn)||'',enhet:(extra&&extra.enhet)||'stk',kilde:(extra&&extra.kilde)||'',pris};S.varer.push(v);}
  save('varer');
}
/* Fyll tomme innpriser i en jobb fra prisminnet. Returnerer antall fylt. */
function fillPrices(j){
  if(!j||!Array.isArray(j.lines))return 0;let n=0;
  for(const l of j.lines){if(l.nrf&&!String(l.innpris||'').trim()){const p=priceFor(l.nrf);if(p){l.innpris=p;n++;}}}
  if(n){touch(j);save(j.id);}
  return n;
}
function viewJobber(){
  if(S.editId&&S.jobs[S.editId])return viewJob(S.jobs[S.editId]);
  const jobs=sortedJobs();
  let list;
  if(!jobs.length){
    list=`<div class="card"><div class="row"><h3>${esc(EXAMPLE.title)}</h3><span class="pill ex">Eksempel</span></div>
      <ul class="list">${EXAMPLE.lines.map(l=>`<li class="row"><span>${esc(l.navn)}</span><span class="hint">${esc(l.ant)} ${esc(l.enhet)}</span></li>`).join('')}</ul>
      <p class="hint">En jobb er en materialliste. Legg inn NRF-nummer og antall, og kopier bestillingslisten til grossisten. Priser og timer er valgfritt, og blir til et tilbud.</p>
      <div class="actions"><button class="btn primary" data-act="use-example">Bruk som mal</button><button class="btn" data-act="new-job">Ny tom jobb</button></div></div>`;
  }else{
    list=`<div class="list">${jobs.map(j=>{const t=totals(j);const n=j.lines.length;return `<button class="jobcard" data-act="open-job" data-id="${j.id}">
      <span class="t">${esc(jobTitle(j))}${j.id===S.activeJob?'<span class="pill on">Aktiv</span>':''}</span>
      <span class="m">${esc([j.kunde,dateNo(j.dato)].filter(Boolean).join(' · ')||'Ingen kunde')}</span>
      <span class="r"><span>${n} ${n===1?'linje':'linjer'}</span><span>${t.money?kr(t.total):''}</span></span></button>`;}).join('')}</div>`;
  }
  return `<section class="stack first"><div class="row"><h2>Jobber</h2><button class="btn sm primary" data-act="new-job">+ Ny jobb</button></div>${list}</section>`;
}
function lineHTML(l){
  const p='l-'+l.id;
  return `<li class="line" data-line="${l.id}">
    <div class="line-top"><input id="${p}-navn" data-l="navn" value="${esc(l.navn)}" placeholder="Beskrivelse" aria-label="Beskrivelse"><button class="icon-btn" data-act="line-del" aria-label="Fjern linjen">×</button></div>
    <div class="line-mid">
      <label class="mini m-nrf" for="${p}-nrf">NRF<input id="${p}-nrf" class="mono" data-l="nrf" inputmode="numeric" autocomplete="off" value="${esc(l.nrf)}"></label>
      <div class="mini"><span>Antall</span><div class="step"><button data-act="qty-dec" aria-label="Færre">−</button><input id="${p}-ant" data-l="ant" inputmode="decimal" autocomplete="off" value="${esc(l.ant)}" aria-label="Antall"><button data-act="qty-inc" aria-label="Flere">+</button></div></div>
      <label class="mini" for="${p}-enhet">Enhet<select id="${p}-enhet" data-l="enhet">${unitOpts(l.enhet)}</select></label>
    </div>
    <div class="line-price">
      <label class="mini" for="${p}-pris">Innpris<input id="${p}-pris" data-l="innpris" inputmode="decimal" autocomplete="off" value="${esc(l.innpris)}" placeholder="valgfri"></label>
      <label class="mini" for="${p}-pas">Påslag %<input id="${p}-pas" data-l="paslag" inputmode="decimal" autocomplete="off" value="${esc(l.paslag)}"></label>
      <div class="line-sum">${lineSum(l)}</div>
    </div>
  </li>`;
}
const lineSum=l=>{const p=unitPrice(l);return p?kr((num(l.ant)||0)*p):'';};
function pickListHTML(){
  if(!S.varer.length)return `<p class="hint">Du har ingen lagrede varer ennå. Lagre varer under Søk, så kan du plukke dem her.</p>`;
  const hits=searchVarer(S.pickQ.trim()).slice(0,30);
  if(!hits.length)return `<p class="hint">Ingen treff.</p>`;
  return `<ul class="list">${hits.map(v=>`<li><button class="pick" data-act="pick" data-id="${v.id}"><span><b>${esc(v.navn||'Uten beskrivelse')}</b>${v.nrf?` <span class="hint mono">${esc(v.nrf)}</span>`:''}</span><span class="plus" aria-hidden="true">+</span></button></li>`).join('')}</ul>`;
}
function summaryHTML(j){
  const t=totals(j);
  if(!t.money)return `<p class="hint">Bestillingslisten trenger ingen priser. Vil du lage tilbud, legger du inn innpris på linjene eller timer under Arbeid.</p>`;
  return `<div class="sum">
    <div class="sum-row muted"><span>Materiell, innpris</span><span>${kr(t.inn)}</span></div>
    <div class="sum-row muted"><span>Påslag</span><span>${kr(t.paslag)}</span></div>
    <div class="sum-row"><span>Materiell til kunde</span><span>${kr(t.ut)}</span></div>
    <div class="sum-row"><span>Arbeid</span><span>${kr(t.arbeid)}</span></div>
    <div class="sum-row"><span>Sum eks. mva</span><span>${kr(t.eks)}</span></div>
    <div class="sum-row"><span>MVA ${fmtA(t.mvaPct,2)} %</span><span>${kr(t.mva)}</span></div>
    <div class="sum-row total"><span>Totalt inkl. mva</span><span>${kr(t.total)}</span></div></div>`;
}
function totalbarInner(j){
  const t=totals(j);const n=j.lines.length;
  return t.money?`<span>Totalt inkl. mva</span><b>${kr(t.total)}</b>`:`<span>Materialliste</span><b>${n} ${n===1?'linje':'linjer'}</b>`;
}
function viewJob(j){
  const del=S.confirm==='job:'+j.id;
  return `<section class="stack first">
    <div class="row"><button class="btn ghost" data-act="back">‹ Alle jobber</button>${j.id===S.activeJob?'<span class="pill on">Aktiv i Søk</span>':`<button class="btn sm" data-act="make-active">Gjør aktiv</button>`}</div>
    <div class="field"><label for="j-title">Jobb</label><input id="j-title" data-j="title" value="${esc(j.title)}" placeholder="F.eks. Bad 2. etg, Storgata 4" autocomplete="off"></div>
    <div class="g2"><div class="field"><label for="j-kunde">Kunde</label><input id="j-kunde" data-j="kunde" value="${esc(j.kunde)}" autocomplete="off"></div>
      <div class="field"><label for="j-dato">Dato</label><input id="j-dato" type="date" data-j="dato" value="${esc(j.dato)}"></div></div>
    <div class="field"><label for="j-adresse">Adresse</label><input id="j-adresse" data-j="adresse" value="${esc(j.adresse)}" autocomplete="off"></div>
  </section>
  <section class="stack">
    <div class="row"><h2>Materialliste</h2><span class="hint" id="nlines">${j.lines.length} ${j.lines.length===1?'linje':'linjer'}</span></div>
    ${j.lines.length?`<ul class="lines">${j.lines.map(lineHTML).join('')}</ul>`:`<p class="hint">Ingen linjer ennå. Hent fra Mine varer, eller legg til en tom linje.</p>`}
    ${S.picker?`<div class="card picker"><div class="search sm"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg><input id="pk-q" type="search" placeholder="Søk i Mine varer" aria-label="Søk i Mine varer" value="${esc(S.pickQ)}" autocomplete="off"></div><div id="pk-list">${pickListHTML()}</div><div><button class="btn" data-act="pick-close">Ferdig</button></div></div>`
      :`<div class="actions"><button class="btn primary" data-act="pick-open">+ Fra Mine varer</button><button class="btn" data-act="line-add">+ Tom linje</button></div>`}
  </section>
  <section class="stack">
    <h2>Arbeid</h2>
    <div class="g2"><div class="field"><label for="j-timer">Timer</label><input id="j-timer" data-j="timer" inputmode="decimal" value="${esc(j.timer)}" autocomplete="off"></div>
      <div class="field"><label for="j-timepris">Timepris <span class="u">(kr eks. mva)</span></label><input id="j-timepris" data-j="timepris" inputmode="decimal" value="${esc(j.timepris)}" autocomplete="off"></div></div>
  </section>
  <section class="stack">
    <div class="field"><label for="j-merknad">Merknad på tilbudet</label><textarea id="j-merknad" data-j="merknad" rows="3" placeholder="Forbehold, hva som ikke er med, hvor lenge tilbudet gjelder">${esc(j.merknad)}</textarea></div>
  </section>
  <section class="stack" id="sum-wrap"><h2>Sammendrag</h2><div id="sum">${summaryHTML(j)}</div></section>
  <section class="stack">
    <h2>Del</h2>
    <div class="actions"><button class="btn primary" data-act="copy-order">Kopier bestillingsliste</button><button class="btn" data-act="copy-quote">Kopier tilbud</button>${C.dl?`<button class="btn" data-act="dl-quote">Last ned tilbud</button>`:''}</div>
    <p class="hint">Bestillingslisten har NRF-nummer, antall og beskrivelse, klar til å lime inn hos grossisten. Tilbudet viser kundepriser med påslag.</p>
    <div id="copybox"></div>
    ${del?`<div class="confirm"><p>Slette «${esc(jobTitle(j))}» for godt?</p><button class="btn danger" data-act="del-job-yes">Slett jobben</button><button class="btn" data-act="confirm-no">Avbryt</button></div>`
      :`<div class="actions"><button class="btn" data-act="dup-job">Dupliser</button><button class="btn danger" data-act="del-job">Slett jobb</button></div>`}
  </section>
  <button class="totalbar" id="totalbar" data-act="to-sum">${totalbarInner(j)}</button>`;
}
function updateTotals(){
  const j=S.jobs[S.editId];if(!j)return;
  const s=$('#sum');if(s)s.innerHTML=summaryHTML(j);
  const tb=$('#totalbar');if(tb)tb.innerHTML=totalbarInner(j);
  $$('[data-line]').forEach(li=>{const l=j.lines.find(x=>x.id===li.dataset.line);const el=li.querySelector('.line-sum');if(l&&el)el.textContent=lineSum(l);});
}
function orderText(j){
  const L=['Bestillingsliste'+(j.title?' – '+j.title:'')];
  const meta=[j.kunde,j.adresse,dateNo(j.dato)].filter(Boolean).join(' · ');if(meta)L.push(meta);
  L.push('');
  for(const l of j.lines){if(!l.navn&&!l.nrf)continue;L.push(`${l.nrf?'NRF '+l.nrf+' – ':''}${fmtA(num(l.ant)||0,2)} ${l.enhet} – ${l.navn||''}`.trim());}
  return L.join('\n');
}
function quoteText(j){
  const s=S.settings,t=totals(j),L=['TILBUD'];
  if(s.firma)L.push([s.firma,s.orgnr&&'Org.nr. '+s.orgnr].filter(Boolean).join(' · '));
  if(s.telefon||s.epost)L.push([s.telefon,s.epost].filter(Boolean).join(' · '));
  L.push('');
  if(j.kunde)L.push('Kunde: '+j.kunde);if(j.adresse)L.push('Adresse: '+j.adresse);if(j.dato)L.push('Dato: '+dateNo(j.dato));if(j.title)L.push('Jobb: '+j.title);
  L.push('','Materiell');
  for(const l of j.lines){if(!l.navn&&!l.nrf)continue;const a=num(l.ant)||0,p=unitPrice(l);L.push(`- ${l.navn||'Vare'}${l.nrf?' (NRF '+l.nrf+')':''}: ${fmtA(a,2)} ${l.enhet}${p?' × '+kr(p)+' = '+kr(a*p):''}`);}
  if(t.arbeid>0)L.push('',`Arbeid: ${fmtA(num(j.timer),2)} t × ${kr(num(j.timepris))} = ${kr(t.arbeid)}`);
  L.push('','Sum eks. mva: '+kr(t.eks),`MVA ${fmtA(t.mvaPct,2)} %: `+kr(t.mva),'Totalt inkl. mva: '+kr(t.total));
  if(j.merknad)L.push('',j.merknad);
  return L.join('\n');
}
function quoteDoc(j){
  const s=S.settings,t=totals(j);
  const rows=j.lines.filter(l=>l.navn||l.nrf).map(l=>{const a=num(l.ant)||0,p=unitPrice(l);return `<tr><td>${esc(l.navn)}${l.nrf?`<div class="n">NRF ${esc(l.nrf)}</div>`:''}</td><td class="r">${fmtA(a,2)} ${esc(l.enhet)}</td><td class="r">${p?kr(p):''}</td><td class="r">${p?kr(a*p):''}</td></tr>`;}).join('');
  const arb=t.arbeid>0?`<tr><td>Arbeid</td><td class="r">${fmtA(num(j.timer),2)} t</td><td class="r">${kr(num(j.timepris))}</td><td class="r">${kr(t.arbeid)}</td></tr>`:'';
  const firm=[s.firma,s.orgnr&&'Org.nr. '+s.orgnr,s.telefon,s.epost].filter(Boolean).map(esc).join(' · ');
  return `<!doctype html><html lang="nb"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tilbud ${esc(j.title||'')}</title>
<style>body{font:15px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;color:#14212c;max-width:780px;margin:32px auto;padding:0 20px}h1{font-size:30px;margin:0 0 4px}.f{color:#56687a;margin-bottom:24px}.meta{display:grid;grid-template-columns:max-content 1fr;gap:2px 16px;margin-bottom:24px}.meta b{color:#56687a;font-weight:600}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{padding:8px 6px;border-bottom:1px solid #d5dde4;text-align:left;vertical-align:top}th{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#56687a}.r{text-align:right;white-space:nowrap}.n{font:12px ui-monospace,Menlo,monospace;color:#56687a}.tot{margin-left:auto;width:min(100%,340px);margin-top:16px}.tot div{display:flex;justify-content:space-between;padding:5px 0}.tot .g{font-size:20px;font-weight:700;border-top:2px solid #14212c;margin-top:6px;padding-top:8px}.mk{margin-top:28px;white-space:pre-wrap;color:#33424f}</style></head><body>
<h1>Tilbud</h1>${firm?`<div class="f">${firm}</div>`:''}
<div class="meta">${j.kunde?`<b>Kunde</b><span>${esc(j.kunde)}</span>`:''}${j.adresse?`<b>Adresse</b><span>${esc(j.adresse)}</span>`:''}${j.dato?`<b>Dato</b><span>${esc(dateNo(j.dato))}</span>`:''}${j.title?`<b>Jobb</b><span>${esc(j.title)}</span>`:''}</div>
<table><thead><tr><th>Beskrivelse</th><th class="r">Antall</th><th class="r">Pris</th><th class="r">Sum</th></tr></thead><tbody>${rows}${arb}</tbody></table>
<div class="tot"><div><span>Sum eks. mva</span><span>${kr(t.eks)}</span></div><div><span>MVA ${fmtA(t.mvaPct,2)} %</span><span>${kr(t.mva)}</span></div><div class="g"><span>Totalt inkl. mva</span><span>${kr(t.total)}</span></div></div>
${j.merknad?`<div class="mk">${esc(j.merknad)}</div>`:''}
</body></html>`;
}

/* ---------- Kalkulatorer ---------- */
function pipeId(key){if(key==='egen')return null;const[f,i]=String(key).split(':');const p=PIPES[f]&&PIPES[f].items[+i];return p?p[1]:null;}
function pipeName(key){const[f,i]=String(key).split(':');const p=PIPES[f]&&PIPES[f].items[+i];return p?PIPES[f].name+' '+p[0]:'Egendefinert';}
function pipeOpts(sel){
  let h='';
  for(const f in PIPES)h+=`<optgroup label="${PIPES[f].name}">`+PIPES[f].items.map((p,i)=>`<option value="${f}:${i}"${sel===f+':'+i?' selected':''}>${PIPES[f].name} ${p[0]}</option>`).join('')+'</optgroup>';
  return h+`<option value="egen"${sel==='egen'?' selected':''}>Egendefinert innv. Ø</option>`;
}
const inp=(id,path,label,unit,val)=>`<div class="field"><label for="${id}">${label}${unit?` <span class="u">(${unit})</span>`:''}</label><input id="${id}" data-c="${path}" inputmode="decimal" autocomplete="off" value="${esc(val)}"></div>`;
const res=(val,unit,label,subs)=>`<div class="res-label">${label}</div><div class="big">${val}${unit?`<span class="un">${unit}</span>`:''}</div>${(subs||[]).filter(Boolean).map(s=>`<div class="sub">${s}</div>`).join('')}`;
const out=(html,id='#c-out')=>{const el=$(id);if(el)el.innerHTML=html;};
const missing=t=>`<div class="sub">${t}</div>`;
const SVG_FALL=`<svg class="diag" viewBox="0 0 340 112" role="img" aria-label="Rør med fall over lengden L og høydeforskjell Δh">
  <path class="ref" d="M24 26H296"/><path class="pipe" d="M24 26L282 70"/>
  <path class="dim" d="M304 26V70M298 26H310M298 70H310"/><text x="314" y="54">Δh</text>
  <path class="dim" d="M24 94H282M24 88V100M282 88V100"/><text x="146" y="88">L</text></svg>`;
const SVG_OFF=`<svg class="diag" viewBox="0 0 340 140" role="img" aria-label="Forskyvning F med to bend, skrålengde S og lengde L">
  <path class="ref" d="M110 110H306"/><path class="pipe" d="M18 110H110L180 40H322"/>
  <path class="dim" d="M300 40V110M294 40H306M294 110H306"/><text x="309" y="80">F</text>
  <path class="dim" d="M110 128H180M110 122V134M180 122V134"/><text x="139" y="124">L</text>
  <text x="122" y="66">S</text></svg>`;
function fallFrac(s){const v=num(s.val);if(!(v>0))return null;return s.unit==='ratio'?1/v:s.unit==='promille'?v/1000:v/100;}
const ratioStr=f=>'1 : '+fmtA(1/f,1/f<10?1:0);
const deg=f=>Math.atan(f)*180/Math.PI;
const PANELS={
  fall(){const s=S.calc.fall;return `
    <div class="seg"><button data-act="fall-mode" data-v="hoyde" aria-pressed="${s.mode==='hoyde'}">Finn høydeforskjell</button><button data-act="fall-mode" data-v="fall" aria-pressed="${s.mode==='fall'}">Finn fall</button></div>
    ${SVG_FALL}
    <div class="g2">${inp('c-fall-len','fall.len','Lengde L','m',s.len)}
    ${s.mode==='hoyde'?`<div class="field"><label for="c-fall-val">Fall</label><div class="join"><input id="c-fall-val" data-c="fall.val" inputmode="decimal" autocomplete="off" value="${esc(s.val)}"><select id="c-fall-unit" data-c="fall.unit" aria-label="Enhet for fall">${[['ratio','1 : x'],['promille','‰'],['pst','cm/m']].map(([v,n])=>`<option value="${v}"${s.unit===v?' selected':''}>${n}</option>`).join('')}</select></div></div>`:inp('c-fall-dh','fall.dh','Høydeforskjell Δh','mm',s.dh)}</div>
    ${s.mode==='hoyde'?`<div class="chips">${[40,50,60,80,100,200].map(x=>`<button class="chip sm" data-act="fall-preset" data-v="${x}" aria-pressed="false">1:${x}</button>`).join('')}</div>`:''}
    <div class="result" id="c-out" aria-live="polite"></div>
    <p class="hint">Velg fall etter kravene til anlegget. Dette er en geometrisk beregning, ikke en kontroll av dimensjonering eller forskriftskrav.</p>`;},
  off(){const s=S.calc.off;return `${SVG_OFF}
    ${inp('c-off-f','off.f','Forskyvning F','mm',s.f)}
    <div class="field"><span class="lbl">Bendvinkel</span><div class="chips">${['11.25','15','22.5','30','45','60'].map(a=>`<button class="chip sm" data-act="off-ang" data-v="${a}" aria-pressed="${s.ang===a}">${a.replace('.',',')}°</button>`).join('')}</div></div>
    ${inp('c-off-ded','off.ded','Z-mål per bend','mm, valgfritt',s.ded)}
    <div class="result" id="c-out" aria-live="polite"></div>
    <p class="hint">Mål senter–senter. Legg inn bendens Z-mål fra produsentens tabell, så får du kapplengden.</p>`;},
  vol(){const rows=S.calc.vol.rows;return `<ul class="vrows">${rows.map((r,i)=>`<li class="vrow">
      <div class="field v-pipe"><label for="c-vol-p-${i}">Rør</label><select id="c-vol-p-${i}" data-c="vol.rows.${i}.p" data-rerender="1">${pipeOpts(r.p)}</select></div>
      ${r.p==='egen'?inp(`c-vol-id-${i}`,`vol.rows.${i}.id`,'Innv. Ø','mm',r.id):`<div class="field"><span class="lbl">Innv. Ø</span><div class="ro">${fmtA(pipeId(r.p),1)} mm</div></div>`}
      ${inp(`c-vol-l-${i}`,`vol.rows.${i}.len`,'Lengde','m',r.len)}
      ${rows.length>1?`<button class="icon-btn" data-act="vol-del" data-v="${i}" aria-label="Fjern røret">×</button>`:'<span></span>'}
    </li>`).join('')}</ul>
    <div><button class="btn" data-act="vol-add">+ Legg til rør</button></div>
    <div class="result" id="c-out" aria-live="polite"></div>
    <p class="hint">Innvendig diameter er typiske verdier. Velg «Egendefinert» og bruk produsentens mål når det må være nøyaktig.</p>`;},
  dim(){const s=S.calc.dim;return `<div class="g2"><div class="field"><label for="c-dim-q">Vannmengde</label><div class="join"><input id="c-dim-q" data-c="dim.q" inputmode="decimal" autocomplete="off" value="${esc(s.q)}"><select id="c-dim-qu" data-c="dim.qu" aria-label="Enhet for vannmengde"><option value="ls"${s.qu==='ls'?' selected':''}>l/s</option><option value="lmin"${s.qu==='lmin'?' selected':''}>l/min</option></select></div></div>
    ${inp('c-dim-v','dim.v','Maks hastighet','m/s',s.v)}</div>
    <div class="field"><label for="c-dim-fam">Rørtype</label><select id="c-dim-fam" data-c="dim.fam">${Object.keys(PIPES).filter(k=>k!=='avlop').map(k=>`<option value="${k}"${s.fam===k?' selected':''}>${PIPES[k].name}</option>`).join('')}</select></div>
    <div class="result" id="c-out" aria-live="polite"></div><div class="tbl" id="c-out2"></div>
    <p class="hint">Grensen for hastighet velger du selv ut fra anlegget. Hastigheten sier ikke alt om trykktapet.</p>`;},
  tr(){const s=S.calc.tr;return `<h3>Trykk ved tappested</h3><div class="g2">${inp('c-tr-p','tr.p','Trykk ved inntak','bar',s.p)}${inp('c-tr-h','tr.h','Høyde over inntak','m',s.h)}</div>
    <div class="result" id="c-out" aria-live="polite"></div>
    <h3 class="mt">Regn om trykk</h3><div class="field"><label for="c-tr-cv">Verdi</label><div class="join"><input id="c-tr-cv" data-c="tr.cv" inputmode="decimal" autocomplete="off" value="${esc(s.cv)}"><select id="c-tr-cu" data-c="tr.cu" aria-label="Enhet">${['bar','kPa','mVS','psi'].map(u=>`<option value="${u}"${s.cu===u?' selected':''}>${u}</option>`).join('')}</select></div></div>
    <div class="result" id="c-out2" aria-live="polite"></div>
    <p class="hint">Statisk trykk, uten trykktap i rør og utstyr. 1 meter vannsøyle er omtrent 0,098 bar.</p>`;}
};
const COMPUTE={
  fall(){const s=S.calc.fall;const L=num(s.len);
    $$('[data-act="fall-preset"]').forEach(b=>b.setAttribute('aria-pressed',String(s.unit==='ratio'&&num(s.val)===+b.dataset.v)));
    if(s.mode==='hoyde'){const f=fallFrac(s);if(!(L>0)||!f)return out(missing('Fyll inn lengde og fall.'));
      const dh=L*f*1000;return out(res(dh>=100?fmt(dh,0):fmtA(dh,1),'mm','Høydeforskjell Δh',[`${ratioStr(f)} · ${fmtA(f*1000,1)} ‰ · ${fmtA(f*100,2)} cm/m · ${fmtA(deg(f),2)}°`]));}
    const dh=num(s.dh);if(!(L>0)||!(dh>0))return out(missing('Fyll inn lengde og høydeforskjell.'));
    const f=dh/1000/L;return out(res(ratioStr(f),'','Fall',[`${fmtA(f*1000,1)} ‰ · ${fmtA(f*100,2)} cm/m · ${fmtA(deg(f),2)}°`]));},
  off(){const s=S.calc.off;const F=num(s.f),a=num(s.ang);if(!(F>0)||!(a>0))return out(missing('Fyll inn forskyvning.'));
    const r=a*Math.PI/180,S1=F/Math.sin(r),L=F/Math.tan(r),z=num(s.ded)||0;
    return out(res(fmt(S1,0),'mm','Skrålengde S, senter–senter',[`Lengde L: ${fmt(L,0)} mm`,`Faktor: ${fmtA(1/Math.sin(r),3)} × F`,z>0?`Kapplengde: ${fmt(S1-2*z,0)} mm (S − 2 × Z)`:'']));},
  vol(){let tot=0;const subs=[];
    for(const r of S.calc.vol.rows){const d=r.p==='egen'?num(r.id):pipeId(r.p);const L=num(r.len);if(!(d>0)||!(L>0))continue;
      const lpm=Math.PI*Math.pow(d/1000,2)/4*1000;tot+=lpm*L;subs.push(`${esc(r.p==='egen'?'Ø '+fmtA(d,1)+' mm':pipeName(r.p))}: ${fmtA(lpm,3)} l/m × ${fmtA(L,2)} m = ${fmtA(lpm*L,2)} l`);}
    if(!subs.length)return out(missing('Velg rør og fyll inn lengde.'));
    out(res(fmtA(tot,tot<10?2:1),'liter','Vannvolum totalt',subs));},
  dim(){const s=S.calc.dim;const q=num(s.q),vmax=num(s.v);
    if(!(q>0)||!(vmax>0)){out(missing('Fyll inn vannmengde og maks hastighet.'));out('','#c-out2');return;}
    const Q=s.qu==='ls'?q/1000:q/60000;const fam=PIPES[s.fam]||PIPES.kobber;
    const rows=fam.items.map(([n,d])=>({n,d,v:Q/(Math.PI*Math.pow(d/1000,2)/4)}));
    const best=rows.find(r=>r.v<=vmax);
    out(best?res(esc(fam.name+' '+best.n),'','Minste dimensjon under grensen',[`${fmtA(best.v,2)} m/s ved ${fmtA(Q*1000,2)} l/s`]):res('Ingen','','Alle dimensjonene er over grensen',[`Største: ${fmtA(rows[rows.length-1].v,2)} m/s`]));
    out(`<table><thead><tr><th>Dimensjon</th><th>Innv. Ø</th><th>Hastighet</th><th></th></tr></thead><tbody>${rows.map(r=>`<tr class="${best&&r===best?'best':''}"><td>${esc(r.n)}</td><td>${fmtA(r.d,1)} mm</td><td>${fmtA(r.v,2)} m/s</td><td>${r.v<=vmax?'<span class="pill ok">Under</span>':'<span class="pill no">Over</span>'}</td></tr>`).join('')}</tbody></table>`,'#c-out2');},
  tr(){const s=S.calc.tr;const p=num(s.p),h=num(s.h);
    if(p==null||h==null)out(missing('Fyll inn trykk og høyde.'));
    else{const drop=h*0.0980665,pt=p-drop;out(pt>0?res(fmtA(pt,2),'bar','Statisk trykk ved tappestedet',[`Høyden tar ${fmtA(drop,2)} bar`]):res('0','bar','Trykket rekker ikke opp hit',[`Høyden tar ${fmtA(drop,2)} bar`]));}
    const v=num(s.cv);const fac={bar:100,kPa:1,mVS:9.80665,psi:6.894757};
    if(v==null){out(missing('Fyll inn en verdi.'),'#c-out2');return;}
    const k=v*(fac[s.cu]||100);
    out(`<div class="conv">${[['bar',k/100,3],['kPa',k,1],['mVS',k/9.80665,2],['psi',k/6.894757,1]].map(([u,x,d])=>`<div><b>${fmtA(x,d)}</b><span>${u}</span></div>`).join('')}</div>`,'#c-out2');}
};
function viewKalk(){const t=S.calc.tab;return `<section class="stack first"><div class="chips" role="tablist" aria-label="Kalkulatorer">${CALCS.map(([k,n])=>`<button class="chip" role="tab" data-act="calc-tab" data-v="${k}" aria-pressed="${k===t}" aria-selected="${k===t}">${n}</button>`).join('')}</div>${(PANELS[t]||PANELS.fall)()}</section>`;}
function setPath(o,path,v){const ks=path.split('.');let x=o;for(let i=0;i<ks.length-1;i++)x=x[ks[i]];x[ks[ks.length-1]]=v;}

/* ---------- Oppsett ---------- */
function viewOppsett(){
  const s=S.settings;const f=(k,l,ph,mode)=>`<div class="field"><label for="s-${k}">${l}</label><input id="s-${k}" data-s="${k}" value="${esc(s[k])}" placeholder="${ph||''}" autocomplete="off"${mode?` inputmode="${mode}"`:''}></div>`;
  const delV=S.confirm==='varer';
  return `<section class="stack first"><h2>Lagring</h2>
    <p>${S.mode==='cloud'?'Jobber, varer og innstillinger lagres på claude.ai-kontoen din. Bare du ser dem.':'Alt lagres i denne nettleseren på denne enheten. Tømmer du nettleserdata, forsvinner det.'}</p>
    <p class="hint">Deler du lenken, får hver person sin egen tomme Rørkassa. Ingen ser jobbene eller varene dine.</p></section>
  <section class="stack"><h2>Firma på tilbud</h2><p class="hint">Vises øverst på tilbudene. Kan stå tomt.</p>
    ${f('firma','Firmanavn')}<div class="g2">${f('orgnr','Org.nr.','','numeric')}${f('telefon','Telefon','','tel')}</div>${f('epost','E-post','','email')}</section>
  <section class="stack"><h2>Standardverdier</h2><p class="hint">Brukes på nye jobber og nye linjer.</p>
    <div class="g2">${f('timepris','Timepris (kr eks. mva)','','decimal')}${f('paslag','Påslag på materiell (%)','','decimal')}</div>
    <div class="g2">${f('mva','MVA (%)','25','decimal')}<span></span></div></section>
  <section class="stack"><h2>Mine varer</h2><p>${S.varer.length} varer lagret.</p>
    ${S.varer.length?(delV?`<div class="confirm"><p>Slette alle ${S.varer.length} varene?</p><button class="btn danger" data-act="del-varer-yes">Slett alle</button><button class="btn" data-act="confirm-no">Avbryt</button></div>`
      :`<div class="actions">${C.dl?'<button class="btn" data-act="export-csv">Last ned som CSV</button>':''}<button class="btn danger" data-act="del-varer">Slett alle varer</button></div>`):''}</section>
  <section class="stack"><h2>På mobilen</h2><p class="hint">Åpne lenken i Safari eller Chrome og velg «Legg til på Hjem-skjerm». Da ligger Rørkassa som et ikon ved siden av appene dine.</p></section>`;
}

/* ---------- Visning ---------- */
const VIEWS=['sok','jobber','kalk','handbok','oppsett'];
function render(){
  S.renderPending=false;
  const v=$('#view');
  v.innerHTML=S.view==='jobber'?viewJobber():S.view==='kalk'?viewKalk():S.view==='oppsett'?viewOppsett():S.view==='handbok'?globalThis.RorkassaHandbook.html():viewSok();
  if(S.view==='kalk')(COMPUTE[S.calc.tab]||COMPUTE.fall)();
  $$('.tabs a').forEach(a=>a.setAttribute('aria-current',a.dataset.v===S.view?'page':'false'));
}
function go(view){S.view=view;S.confirm=null;render();window.scrollTo(0,0);saveUI();}
function fromHash(){const h=location.hash.slice(1);go(VIEWS.includes(h)?h:'sok');}
window.addEventListener('hashchange',fromHash);
document.addEventListener('focusout',()=>{if(S.renderPending)setTimeout(()=>{if(S.renderPending&&!isTyping())render();},200);});

/* ---------- Inndata ---------- */
const view=$('#view');
view.addEventListener('input',e=>{
  const t=e.target;
  if(t.id==='q'){queryChanged(t.value);return;}
  if(t.id==='pk-q'){S.pickQ=t.value;$('#pk-list').innerHTML=pickListHTML();return;}
  if(t.id==='ni-paste'){const p=parsePaste(t.value);if(p.nrf)$('#ni-nrf').value=p.nrf;if(p.navn)$('#ni-navn').value=p.navn;return;}
  if(t.id==='active-job'){
    if(t.value==='__new'){const j=newJob({title:`Jobb ${new Date().getDate()}.${new Date().getMonth()+1}`});S.jobs[j.id]=j;S.activeJob=j.id;save(j.id);saveUI();$('#target').innerHTML=targetHTML();toast('Ny jobb laget');}
    else{S.activeJob=t.value;saveUI();}
    return;
  }
  if(t.dataset.c){setPath(S.calc,t.dataset.c,t.value);saveUI();if(t.dataset.rerender)render();else(COMPUTE[S.calc.tab]||COMPUTE.fall)();return;}
  if(t.dataset.s){S.settings[t.dataset.s]=t.value;save('settings');return;}
  const j=S.jobs[S.editId];if(!j)return;
  if(t.dataset.j){j[t.dataset.j]=t.value;touch(j);save(j.id);updateTotals();return;}
  if(t.dataset.l){const li=t.closest('[data-line]');const l=li&&j.lines.find(x=>x.id===li.dataset.line);if(!l)return;l[t.dataset.l]=t.value;
    if(t.dataset.l==='innpris'&&l.nrf)rememberPrice(l.nrf,t.value,{navn:l.navn,enhet:l.enhet});
    if(t.dataset.l==='nrf'&&!String(l.innpris||'').trim()){const p=priceFor(t.value);if(p){l.innpris=p;const pe=li.querySelector('[data-l="innpris"]');if(pe)pe.value=p;}}
    touch(j);save(j.id);updateTotals();}
});
view.addEventListener('change',e=>{if(e.target.id==='imp-file'&&e.target.files&&e.target.files[0])readImportFile(e.target.files[0]);});
view.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='q'&&(e.target.tagName!=='TEXTAREA'||e.ctrlKey||e.metaKey)){e.preventDefault();if(S.q.trim().length>=2){clearTimeout(searchTimer);runSearch(S.q.trim());e.target.blur();if(S.renderPending)render();$('#remote')?.scrollIntoView({behavior:'smooth',block:'start'});}else e.target.blur();}});

document.addEventListener('click',e=>{
  const a=e.target.closest('a[data-gross]');
  if(a){const q=S.q.trim();if(q){try{navigator.clipboard.writeText(q).then(()=>toast(`«${q}» er kopiert. Lim inn i søket.`),()=>{});}catch(err){}}return;}
  const nav=e.target.closest('.tabs a');
  if(nav&&nav.dataset.v===S.view){S.editId=null;S.picker=false;go(S.view);return;}
  const b=e.target.closest('[data-act]');if(!b)return;
  const act=b.dataset.act,id=b.dataset.id,val=b.dataset.v;
  if(enhancedAction(act,b)){e.preventDefault();return;}
  const j=S.jobs[S.editId];
  switch(act){
    /* Søk og varer */
    case 'new-item':{const q=S.q.trim();const isN=/^\d{5,9}$/.test(q.replace(/\s/g,''));S.newItem={nrf:isN?q.replace(/\s/g,''):'',navn:isN?'':q,enhet:'stk',kilde:'',pris:''};S.editItem=null;render();const f=$('#ni-paste');if(f)f.focus();break;}
    case 'ni-cancel':S.newItem=null;render();break;
    case 'ni-save':case 'ni-save-add':{
      const d=readItemForm('ni');if(!d.navn&&!d.nrf){toast('Skriv beskrivelse eller NRF-nummer');break;}
      let v=d.nrf&&S.varer.find(x=>x.nrf===d.nrf);
      if(v)Object.assign(v,{navn:d.navn||v.navn,enhet:d.enhet,kilde:d.kilde||v.kilde,pris:d.pris||v.pris});
      else{v={id:newId(),...d};S.varer.push(v);}
      save('varer');S.newItem=null;
      if(act==='ni-save-add'){const jj=ensureActive();const r=addToJob(jj,v);render();toast(`Lagt i «${jobTitle(jj)}» (${fmtA(r.n,2)} ${r.unit})`);}
      else{render();toast('Varen er lagret');}
      break;}
    case 'item-edit':S.editItem=id;S.newItem=null;S.confirm=null;render();break;
    case 'ie-cancel':S.editItem=null;S.confirm=null;render();break;
    case 'ie-save':{const v=S.varer.find(x=>x.id===id);if(!v)break;const d=readItemForm('ie');if(!d.navn&&!d.nrf){toast('Skriv beskrivelse eller NRF-nummer');break;}Object.assign(v,d);save('varer');S.editItem=null;render();toast('Endringen er lagret');break;}
    case 'ie-del':S.confirm='item:'+id;render();break;
    case 'ie-del-yes':S.varer=S.varer.filter(x=>x.id!==id);save('varer');S.editItem=null;S.confirm=null;render();toast('Varen er slettet');break;
    case 'item-add':{const v=S.varer.find(x=>x.id===id);if(!v)break;const jj=ensureActive();const r=addToJob(jj,v);$('#target').innerHTML=targetHTML();toast(`Lagt i «${jobTitle(jj)}» (${fmtA(r.n,2)} ${r.unit})`);break;}
    case 'copy-nrf':copyText(val,`NRF ${val} er kopiert`);break;
    case 'imp-go':doImport();break;
    case 'imp-cancel':S.imp=null;render();break;
    /* Jobber */
    case 'new-job':{const nj=newJob();S.jobs[nj.id]=nj;touch(nj);save(nj.id);S.editId=nj.id;S.picker=false;render();window.scrollTo(0,0);const f=$('#j-title');if(f)f.focus();break;}
    case 'use-example':{const nj=newJob({title:EXAMPLE.title,timer:EXAMPLE.timer,lines:EXAMPLE.lines.map(l=>({id:newId(),nrf:'',innpris:'',paslag:S.settings.paslag||'',...l}))});S.jobs[nj.id]=nj;touch(nj);save(nj.id);S.editId=nj.id;render();window.scrollTo(0,0);break;}
    case 'open-job':S.editId=id;S.picker=false;S.pickQ='';S.confirm=null;render();window.scrollTo(0,0);break;
    case 'back':S.editId=null;S.picker=false;S.confirm=null;render();window.scrollTo(0,0);break;
    case 'make-active':if(j){S.activeJob=j.id;saveUI();render();toast('Varer fra Søk legges nå i denne jobben');}break;
    case 'line-add':if(j){const l={id:newId(),nrf:'',navn:'',ant:'1',enhet:'stk',innpris:'',paslag:S.settings.paslag||''};j.lines.push(l);touch(j);save(j.id);render();const f=$('#l-'+l.id+'-navn');if(f)f.focus();}break;
    case 'line-del':if(j){const li=b.closest('[data-line]');j.lines=j.lines.filter(x=>x.id!==li.dataset.line);touch(j);save(j.id);render();}break;
    case 'qty-inc':case 'qty-dec':if(j){const li=b.closest('[data-line]');const l=j.lines.find(x=>x.id===li.dataset.line);if(!l)break;const n=Math.max(0,(num(l.ant)||0)+(act==='qty-inc'?1:-1));l.ant=toField(n);li.querySelector('[data-l="ant"]').value=l.ant;touch(j);save(j.id);updateTotals();}break;
    case 'pick-open':S.picker=true;S.pickQ='';render();break;
    case 'pick-close':S.picker=false;render();break;
    case 'pick':if(j){const v=S.varer.find(x=>x.id===id);if(!v)break;const r=addToJob(j,v);render();toast(`${v.navn||v.nrf}: ${fmtA(r.n,2)} ${r.unit}`);}break;
    case 'copy-order':if(j){if(!j.lines.length){toast('Listen er tom');break;}copyText(orderText(j),'Bestillingslisten er kopiert');}break;
    case 'copy-quote':if(j)copyText(quoteText(j),'Tilbudet er kopiert');break;
    case 'dl-quote':if(j&&C.dl){const name=('Tilbud '+(j.title||j.kunde||dateNo(j.dato))).replace(/[\\/:*?"<>|]+/g,' ').trim()+'.html';
      C.dl.save({filename:name,data:quoteDoc(j)}).then(()=>toast('Tilbudet er lastet ned. Åpne filen og skriv ut som PDF.'),err=>{if(!err||err.code!=='declined')toast('Kunne ikke laste ned. Bruk «Kopier tilbud» i stedet.');});}break;
    case 'dup-job':if(j){const nj=newJob({...clone(j),id:undefined,title:(j.title||'Jobb')+' (kopi)',dato:today()});nj.id='j-'+newId();nj.lines=nj.lines.map(l=>({...l,id:newId()}));nj.createdAt=nj.updatedAt=Date.now();S.jobs[nj.id]=nj;touch(nj);save(nj.id);S.editId=nj.id;render();window.scrollTo(0,0);toast('Jobben er duplisert');}break;
    case 'del-job':S.confirm='job:'+S.editId;render();break;
    case 'del-job-yes':if(j){const jid=j.id;delete S.jobs[jid];if(S.activeJob===jid){S.activeJob=null;saveUI();}S.editId=null;S.confirm=null;if(S.mode==='cloud')queue(jid,0);else saveLocalSoon();render();toast('Jobben er slettet');}break;
    case 'to-sum':{const s=$('#sum-wrap');if(s)s.scrollIntoView({behavior:'smooth',block:'start'});break;}
    case 'confirm-no':S.confirm=null;render();break;
    /* Kalkulatorer */
    case 'calc-tab':S.calc.tab=val;saveUI();render();break;
    case 'fall-mode':S.calc.fall.mode=val;saveUI();render();break;
    case 'fall-preset':S.calc.fall.unit='ratio';S.calc.fall.val=val;saveUI();render();break;
    case 'off-ang':S.calc.off.ang=val;saveUI();render();break;
    case 'vol-add':S.calc.vol.rows.push({p:'kobber:1',len:'',id:''});saveUI();render();break;
    case 'vol-del':S.calc.vol.rows.splice(+val,1);saveUI();render();break;
    /* Oppsett */
    case 'del-varer':S.confirm='varer';render();break;
    case 'del-varer-yes':S.varer=[];save('varer');S.confirm=null;render();toast('Alle varer er slettet');break;
    case 'export-csv':if(C.dl){const q=x=>{const s=String(x==null?'':x);return /[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};
      const csv='﻿NRF;Beskrivelse;Enhet;Grossist;Innpris\n'+S.varer.map(v=>[v.nrf,v.navn,v.enhet,v.kilde,v.pris].map(q).join(';')).join('\n');
      C.dl.save({filename:'Mine varer.csv',data:csv}).then(()=>toast('Varelisten er lastet ned'),err=>{if(!err||err.code!=='declined')toast('Kunne ikke laste ned filen');});}break;
  }
});

/* Rørkassa 2.0: live catalogue, device storage and a responsive workbench. */
const SITE_ORIGIN = '';
const I={
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
 box:'<path d="m3 7 9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10M7.5 5l9 4"/>',
 briefcase:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12h18M10 12v3h4v-3"/>',
 ruler:'<path d="m3 16 13-13 5 5L8 21zM7 12l3 3M11 8l2 2M15 4l3 3"/>',
 arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',
 external:'<path d="M14 3h7v7m0-7L10 14M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5"/>',
 star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/>',
 copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
 save:'<path d="M5 3h14v18l-7-4-7 4z"/>',
 check:'<path d="m5 12 4 4L20 5"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 edit:'<path d="m16 3 5 5-12 12-6 1 1-6zM13 6l5 5"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
 upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5"/>',
 shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6zM8 12l3 3 5-6"/>',
 moon:'<path d="M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10Z"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
 fall:'<path d="M3 6h18M3 7l18 10M3 21h18M5 18v4m14-4v4"/>',
 off:'<path d="M2 18h7l8-12h5M16 18h6M20 6v12"/>',
 vol:'<path d="M12 3C10 7 5 12 5 16a7 7 0 0 0 14 0c0-4-5-9-7-13Z"/>',
 dim:'<path d="M5 3v18M19 3v18M5 7h14M8 4 5 7l3 3m8-6 3 3-3 3M9 17h6"/>',
 tr:'<path d="M5 18a9 9 0 1 1 14 0M8 18h8M12 13l4-5"/><circle cx="12" cy="13" r="1"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v1"/>',
 print:'<path d="M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11h1"/>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>'
};
const icon=(name,cls='')=>`<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[name]||I.box}</svg>`;
const TOOL_INFO={fall:['Fall','Lengde, høyde og helning','Δh = L × fall'],off:['Forskyvning','To bend og riktig kapplengde','S = F / sin(vinkel)\nL = F / tan(vinkel)'],vol:['Rørvolum','Liter i ett eller flere rør','V = π × (d / 2)² × L'],dim:['Dimensjon','Vannmengde og hastighet','v = Q / (π × (d / 2)²)'],tr:['Trykk','Høydeforskjell og omregning','Δp = h × 0,0980665 bar/m']};
Object.assign(S,{onlyFav:false,sort:'recent',jobQ:'',restore:null,theme:'light',editDraft:null,remote:{status:'idle',query:'',items:[],total:0,error:''}});
let searchTimer,searchController,searchSeq=0,storageWarned=false;
const searchCache=new Map();
const standalone=location.protocol==='file:' || location.origin==='null';
const baseLoad=loadLocal;
loadLocal=function(){
 baseLoad();
 S.varer=S.varer.filter(v=>v&&typeof v==='object'&&typeof v.id==='string').map(v=>({...v,navn:String(v.navn||''),nrf:String(v.nrf||'')}));
 S.jobs=Object.fromEntries(Object.entries(S.jobs).filter(([id,j])=>id.startsWith('j-')&&j&&typeof j==='object'&&Array.isArray(j.lines)).map(([id,j])=>[id,{...j,id,lines:j.lines.filter(l=>l&&typeof l==='object')} ]));
 if(!CALCS.some(([k])=>k===S.calc.tab))S.calc.tab='fall';
 if(!Array.isArray(S.calc.vol.rows)||!S.calc.vol.rows.length)S.calc.vol.rows=clone(CALC_DEF.vol.rows);
 const u=lsRead(LSUI);S.onlyFav=!!(u&&u.onlyFav);S.sort=u&&['recent','name','nrf'].includes(u.sort)?u.sort:'recent';
 try{S.theme=localStorage.getItem('rorkassa.theme.v1')||'light';}catch(e){S.theme='light';}
};
lsWrite=function(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true;}catch(e){return false;}};
setSync=function(s){const el=$('#sync');if(!el)return;const t={local:'Lagres på enheten','local-saved':'Lagret på enheten',saving:'Lagrer …',error:'Lagring utilgjengelig'};el.dataset.s=s;el.textContent=t[s]||t.local;};
saveLocalNow=function(){const ok=lsWrite(LS,{settings:S.settings,varer:S.varer,jobs:S.jobs});setSync(ok?'local-saved':'error');if(!ok&&!storageWarned){storageWarned=true;toast('Kunne ikke lagre på enheten. Ta en sikkerhetskopi under Innstillinger.');}return ok;};
save=function(){setSync('saving');saveLocalSoon();};
saveUI=function(){clearTimeout(uiT);uiT=setTimeout(()=>lsWrite(LSUI,{activeJob:S.activeJob,calc:S.calc,onlyFav:S.onlyFav,sort:S.sort,view:S.view,editId:S.editId||''}),250);};
function flushDevice(){clearTimeout(lsT);clearTimeout(uiT);saveLocalNow();lsWrite(LSUI,{activeJob:S.activeJob,calc:S.calc,onlyFav:S.onlyFav,sort:S.sort,view:S.view,editId:S.editId||''});}
window.addEventListener('pagehide',flushDevice);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushDevice();});
function applyTheme(theme,persist=true){S.theme=theme;const dark=theme==='dark'||(theme==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=dark?'dark':'light';if(persist){try{localStorage.setItem('rorkassa.theme.v1',theme);}catch(e){}}const b=$('#theme-toggle');if(b){b.innerHTML=icon(dark?'sun':'moon');b.setAttribute('aria-label',dark?'Bytt til lys visning':'Bytt til mørk visning');b.title=dark?'Lys visning':'Mørk visning';}}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(S.theme==='system')applyTheme('system',false);});
function updateShell(){
 $('#page-context').textContent={sok:'Varesøk',jobber:S.editId?'Jobbdetaljer':'Mine jobber',kalk:'Verktøykasse',handbok:'Fagguide',oppsett:'Innstillinger'}[S.view]||'Varesøk';
 $('#nav-items').textContent=S.varer.length;$('#nav-jobs').textContent=Object.keys(S.jobs).length;
 const mi=$('#metric-items'),mj=$('#metric-jobs');if(mi)mi.textContent=S.varer.length;if(mj)mj.textContent=Object.keys(S.jobs).length;
 const ac=$('#active-card');if(ac)ac.innerHTML=activeCardHTML();
}
const baseRender=render;
render=function(){
 const f=$('#ni-form');if(f&&S.newItem)Object.assign(S.newItem,readItemForm('ni'));
 baseRender();updateShell();
};
function pageHeading(title,sub,action=''){return `<div class="page-head"><div><h1>${title}</h1><p class="subtitle">${sub}</p></div>${action||`<span class="page-date">${esc(new Date().toLocaleDateString('nb-NO',{weekday:'long',day:'numeric',month:'long'}))}</span>`}</div>`;}
function activeCardHTML(){const j=S.jobs[S.activeJob]||sortedJobs()[0];return j?`<div class="eyebrow">SISTE JOBB <span class="pill on">Aktiv</span></div><div class="active-icon">${icon('briefcase')}</div><h3>${esc(jobTitle(j))}</h3><p class="hint">${esc(j.kunde||'Klar for neste del av jobben.')}</p><div class="active-info"><span>${j.lines.length} ${j.lines.length===1?'materiallinje':'materiallinjer'}</span><b>${totals(j).money?kr(totals(j).total):'Ingen priser'}</b></div><button class="btn" data-act="continue-job" data-id="${esc(j.id)}">Fortsett på jobben ${icon('arrow')}</button>`:`<div class="active-icon">${icon('briefcase')}</div><h3>Samle alt<br>til neste jobb.</h3><p class="hint">Legg til deler etter hvert. Materialliste og tilbud følger med.</p><div class="mini-dashes" aria-hidden="true"><i></i><i></i><i></i><i></i></div><button class="btn" data-act="create-job-from-search">${icon('plus')} Opprett din første jobb</button>`;}
function toolsHTML(){return `<div class="toolbox"><p class="eyebrow" style="margin-bottom:7px">GODT VERKTØY I LOMMA</p><h2>Regn det ut.</h2><p class="hint">Små beregninger. Stor forskjell.</p><div class="tools-list">${CALCS.map(([k])=>`<button class="tool-link" data-act="quick-calc" data-v="${k}"><span>${icon(k)}</span><span><b>${TOOL_INFO[k][0]}</b><small>${TOOL_INFO[k][1]}</small></span>${icon('arrow')}</button>`).join('')}</div></div><div class="mini-note">${icon('shield')}<b>Din egen arbeidsbenk.</b><p>Jobber og favoritter lagres i denne nettleseren. Ta en sikkerhetskopi i Innstillinger når du vil flytte dem.</p></div>`;}
const pipeArt=`<svg class="pipe-art" viewBox="0 0 240 220" fill="none" aria-hidden="true"><defs><pattern id="grid-pipe" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" stroke="#bac6ab" stroke-width=".6"/></pattern><linearGradient id="pipe-grad" x1="120" y1="40" x2="200" y2="180" gradientUnits="userSpaceOnUse"><stop stop-color="#b5bca2"/><stop offset=".5" stop-color="#d6dbc4"/><stop offset="1" stop-color="#a9b195"/></linearGradient></defs><rect x="12" y="8" width="220" height="204" fill="url(#grid-pipe)"/><path d="M99 190v-66a52 52 0 0 1 52-52h61" stroke="#a1ad8e" stroke-width="36"/><path d="M99 190v-66a52 52 0 0 1 52-52h61" stroke="url(#pipe-grad)" stroke-width="31"/><path d="M91 183v-59a60 60 0 0 1 60-60h54" stroke="#eef1e4" stroke-width="3" opacity=".8"/><rect x="77" y="172" width="44" height="14" rx="2" fill="#aab499" stroke="#96a487"/><rect x="193" y="49" width="14" height="45" rx="2" fill="#aab499" stroke="#96a487"/><path d="M60 53v139M55 53h10M55 192h10M86 211h126M86 206v10M212 206v10" stroke="#96a185" stroke-width="1" stroke-dasharray="3 3"/><circle cx="151" cy="124" r="3" fill="#ba7448"/><path d="M140 124h22M151 113v22" stroke="#ba7448" stroke-width=".8"/></svg>`;
viewSok=function(){return `${pageHeading('Arbeidsbenken','Riktig del. Ryddig jobb. Enklere hverdag.')}<div class="hero-grid"><section class="search-hero"><h2>Finn delen.<br>Få NRF-nummeret.</h2><p class="hero-copy">Søk i Heidenreichs produktkatalog. Finn riktig variant, kopier nummeret og legg delen rett i jobben.</p>${pipeArt}<div class="search">${icon('search')}<input id="q" type="search" enterkeyhint="search" autocomplete="off" placeholder="F.eks. ballofix 15 eller bend 45 110" aria-label="Søk etter deler eller NRF-nummer" aria-controls="remote" value="${esc(S.q)}"><button class="search-submit" data-act="search-now">Søk</button></div><div class="search-examples"><span>Prøv et søk</span>${['Ballofix 15','Bend 45 110','PEX 15 mm'].map(q=>`<button class="example-chip" data-act="query-example" data-v="${esc(q)}">${esc(q)}</button>`).join('')}</div></section><aside class="active-card" id="active-card">${activeCardHTML()}</aside></div><div class="metrics"><a class="metric" href="#sok" data-act="to-library"><div class="metric-icon">${icon('box')}</div><div><strong id="metric-items">${S.varer.length}</strong><span>lagrede deler</span></div></a><a class="metric" href="#jobber"><div class="metric-icon">${icon('briefcase')}</div><div><strong id="metric-jobs">${Object.keys(S.jobs).length}</strong><span>jobber i oversikten</span></div></a><a class="metric" href="#kalk"><div class="metric-icon">${icon('ruler')}</div><div><strong>5</strong><span>praktiske kalkulatorer</span></div></a></div><div class="content-grid"><div><section class="remote-section" aria-label="Produkter fra Heidenreich"><div id="remote" aria-live="polite" aria-atomic="false">${remoteHTML()}</div><div class="external-sources"><span>Andre nettbutikker</span><a href="https://www.ahlsell.no/" target="_blank" rel="noopener noreferrer">Ahlsell ↗</a><a href="https://www.dahl.no/" target="_blank" rel="noopener noreferrer">Brødrene Dahl ↗</a></div></section><section class="library-card" id="library"><div class="library-heading section-head"><div><h2>Mine varer<span class="count" id="library-count">${S.varer.length}</span></h2></div><button class="btn sm" data-act="new-item">${icon('plus')} Ny vare</button></div><div class="library-toolbar"><div class="chips"><button class="chip" data-act="filter-favs" data-v="all" aria-pressed="${!S.onlyFav}">Alle deler</button><button class="chip" data-act="filter-favs" data-v="favs" aria-pressed="${S.onlyFav}">Favoritter</button></div><select id="item-sort" aria-label="Sorter lagrede deler">${[['recent','Nyeste først'],['name','Navn A–Å'],['nrf','NRF-nummer']].map(([v,n])=>`<option value="${v}"${S.sort===v?' selected':''}>${n}</option>`).join('')}</select></div>${S.newItem?itemForm('ni',S.newItem):''}<div class="library-body"><div id="target">${S.varer.length?targetHTML():''}</div><div id="hits">${hitsHTML()}</div></div></section><section class="stack">${importHTML()}</section></div><aside class="search-aside">${toolsHTML()}</aside></div>`;};
function remoteHTML(){
 const r=S.remote;
 const head=`<div class="results-top"><h2>${r.status==='done'?'Søkeresultater':'Finn deler på nett'}</h2><span class="source-note">${icon('shield')}<span>Produktkilde:</span> <a href="https://www.heidenreich.no/" target="_blank" rel="noopener noreferrer">Heidenreich ↗</a></span></div>`;
 if(r.status==='loading')return head+`<div role="status"><span class="hint">Søker etter «${esc(r.query)}» …</span><div class="remote-list" style="margin-top:12px">${[1,2,3].map(()=>`<div class="remote-item skeleton" aria-hidden="true"><div class="sk sk-img"></div><div class="remote-main"><div class="sk sk-title"></div><div class="sk sk-sub"></div></div></div>`).join('')}</div></div>`;
 if(r.status==='error')return head+`<div class="search-empty"><div class="empty-icon">${icon('info')}</div><div><h3>${standalone?'Åpne direktesøket på nett.':'Søket fikk ikke kontakt.'}</h3><p>${esc(r.error||'Sjekk nettilkoblingen og prøv igjen. Lagrede varer og kalkulatorer kan fortsatt brukes.')}</p></div><div class="actions">${standalone?`<a class="btn primary" href="${SITE_ORIGIN}/?q=${encodeURIComponent(S.q)}" target="_blank" rel="noopener">Åpne Rørkassa ${icon('external')}</a>`:`<button class="btn" data-act="search-now">Prøv igjen</button>`}<a class="btn ghost" href="https://www.heidenreich.no/sok?query=${encodeURIComponent(S.q)}" target="_blank" rel="noopener noreferrer">Søk hos Heidenreich ↗</a></div></div>`;
 if(r.status==='done'){
  if(!r.items.length)return head+`<div class="search-empty"><div class="empty-icon">${icon('search')}</div><div><h3>Ingen deler med NRF funnet.</h3><p>Prøv færre ord, en annen skrivemåte eller et NRF-nummer. Ingen treff med NRF ble funnet for «${esc(r.query)}».</p></div><a class="btn ghost" href="https://www.heidenreich.no/sok?query=${encodeURIComponent(r.query)}" target="_blank" rel="noopener noreferrer">Se søket hos Heidenreich ↗</a></div>`;
  return head+`<ul class="remote-list">${r.items.map((v,i)=>{const saved=S.varer.some(x=>x.nrf===v.nrf);return `<li class="remote-item"><a class="product-img" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer" tabindex="-1" aria-hidden="true">${v.image?`<img src="${esc(v.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">`:icon('box')}</a><div class="remote-main"><p class="product-brand">${esc(v.brand||'Heidenreich')}</p><a class="product-name" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">${esc(v.navn)}</a><div class="remote-meta"><button class="nrf" data-act="copy-nrf" data-v="${esc(v.nrf)}" aria-label="Kopier NRF ${esc(v.nrf)}">NRF ${esc(v.nrf)} ${icon('copy')}</button><a class="product-link" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">Se produkt ${icon('external')}</a></div></div><div class="product-actions"><button class="icon-only" data-act="remote-save" data-v="${i}" aria-label="${saved?'Lagret: ':'Lagre '}${esc(v.navn)}" title="${saved?'Lagret i Mine varer':'Lagre i Mine varer'}">${icon(saved?'check':'save')}</button><button class="btn primary" data-act="remote-add" data-v="${i}" aria-label="Legg ${esc(v.navn)} til jobb">+ Jobb</button></div></li>`;}).join('')}</ul><div class="results-foot"><p>Viser ${r.items.length} deler med NRF. Sjekk dimensjon og variant på produktsiden.</p><a href="https://www.heidenreich.no/sok?query=${encodeURIComponent(r.query)}" target="_blank" rel="noopener noreferrer">Alle ${fmtA(r.total)} treff hos Heidenreich ↗</a></div>`;
 }
 return head+`<div class="search-empty"><div class="empty-icon">${icon('search')}</div><div><h3>Delen du trenger, nummeret du mangler.</h3><p>Skriv navnet eller dimensjonen i søket over. Du får opp produkter med NRF-nummer, bilde og lenke til riktig vare.</p></div><button class="btn" data-menu-action="open" aria-haspopup="dialog" aria-controls="assortment-menu" aria-expanded="false">Bla i sortimentet</button><div class="how-row"><div><b>1</b><span>Søk etter delen<br>og velg riktig variant.</span></div><div><b>2</b><span>Kopier NRF-nummeret<br>eller lagre delen.</span></div><div><b>3</b><span>Legg den rett i<br>materiallisten til jobben.</span></div></div></div>`;
}
function paintRemote(){const el=$('#remote');if(el){el.innerHTML=remoteHTML();el.setAttribute('aria-busy',String(S.remote.status==='loading'));}}
function paintLibrary(){const el=$('#hits');if(el)el.innerHTML=hitsHTML();const t=$('#target');if(t)t.innerHTML=S.varer.length?targetHTML():'';const c=$('#library-count');if(c)c.textContent=S.varer.length;updateShell();}
function queryChanged(value,immediate=false){
 S.q=value.slice(0,100);clearTimeout(searchTimer);searchSeq++;if(searchController)searchController.abort();
 const q=S.q.trim();paintLibrary();
 if(q.length<2){S.remote={status:'idle',query:q,items:[],total:0,error:''};paintRemote();return;}
 S.remote={status:'loading',query:q,items:[],total:0,error:''};paintRemote();
 if(immediate)runSearch(q);else searchTimer=setTimeout(()=>runSearch(q),450);
}
async function runSearch(q){
 const seq=++searchSeq;if(searchController)searchController.abort();searchController=new AbortController();
 S.remote={status:'loading',query:q,items:[],total:0,error:''};paintRemote();
 if(standalone){S.remote={...S.remote,status:'error',error:'Direktesøket bruker nettversjonen av Rørkassa. Åpne den for å hente oppdaterte produkter og NRF-numre.'};paintRemote();return;}
 try{
  let d=searchCache.get(q.toLowerCase());
  if(!d){const res=await fetch('/api/search?q='+encodeURIComponent(q),{signal:searchController.signal,headers:{Accept:'application/json'}});d=await res.json().catch(()=>({}));if(!res.ok)throw Error(d.error||'Produktkilden svarte ikke. Prøv igjen om litt.');if(!Array.isArray(d.items))throw Error('Uventet svar fra produktkilden.');searchCache.set(q.toLowerCase(),d);if(searchCache.size>35)searchCache.delete(searchCache.keys().next().value);}
  if(seq!==searchSeq)return;S.remote={status:'done',query:q,items:d.items,total:d.total||0,error:''};
 }catch(e){if(e.name==='AbortError'||seq!==searchSeq)return;S.remote={status:'error',query:q,items:[],total:0,error:navigator.onLine?e.message:'Du er uten nett. Prøv igjen når forbindelsen er tilbake. Lagrede deler og kalkulatorer virker fortsatt.'};}
 paintRemote();
}
function saveRemote(v){let item=S.varer.find(x=>x.nrf===v.nrf);if(!item){item={id:newId(),navn:v.navn,nrf:v.nrf,enhet:v.enhet||'stk',kilde:'Heidenreich',pris:'',url:v.url,brand:v.brand||'',image:v.image||'',favorite:false};S.varer.push(item);save('varer');}return item;}
const baseSearch=searchVarer;
searchVarer=function(q){const all=!q?S.varer.slice().reverse():baseSearch(q);return all;};
itemHTML=function(v){
 if(S.editItem===v.id)return `<li>${itemForm('ie',S.editDraft&&S.editDraft.id===v.id?S.editDraft:v)}</li>`;
 return `<li class="item"><button class="icon-only" data-act="favorite" data-id="${esc(v.id)}" aria-pressed="${!!v.favorite}" aria-label="${v.favorite?'Fjern favoritt: ':'Merk som favoritt: '}${esc(v.navn||v.nrf)}">${icon('star')}</button><div class="item-main"><div class="item-name">${esc(v.navn||'Uten beskrivelse')}</div><div class="item-meta">${v.nrf?`<button class="nrf" data-act="copy-nrf" data-v="${esc(v.nrf)}" aria-label="Kopier NRF ${esc(v.nrf)}">NRF ${esc(v.nrf)} ${icon('copy')}</button>`:''}${v.kilde?`<span class="tag">${esc(v.kilde)}</span>`:''}<span>${esc(v.enhet||'stk')}</span>${num(v.pris)!=null?`<span>${kr(num(v.pris))}</span>`:''}</div></div><div class="item-act"><button class="icon-only edit-item" data-act="item-edit" data-id="${esc(v.id)}" aria-label="Endre ${esc(v.navn||v.nrf)}">${icon('edit')}</button><button class="btn sm primary" data-act="item-add" data-id="${esc(v.id)}" aria-label="Legg ${esc(v.navn)} til jobb">+ Jobb</button></div></li>`;
};
hitsHTML=function(){
 if(!S.varer.length)return `<div class="empty">${icon('box')}<h3>Bygg din egen samling.</h3><p class="hint">Lagre deler fra søkeresultatene, så finner du dem raskt igjen neste gang. Du kan også legge inn egne varer.</p><div class="actions"><button class="btn primary" data-act="focus-search">${icon('search')} Finn din første del</button><button class="btn ghost" data-act="new-item">Legg inn manuelt</button></div></div>`;
 let hits=searchVarer(S.q.trim()).filter(v=>!S.onlyFav||v.favorite);
 if(S.sort==='name')hits.sort((a,b)=>a.navn.localeCompare(b.navn,'nb'));if(S.sort==='nrf')hits.sort((a,b)=>a.nrf.localeCompare(b.nrf,'nb',{numeric:true}));
 if(!hits.length)return `<div class="empty">${icon(S.onlyFav?'star':'search')}<h3>${S.onlyFav?'Ingen favoritter i dette søket.':'Ingen lagrede deler passer.'}</h3><p class="hint">${S.onlyFav?'Trykk på stjernen ved en lagret del for å merke den som favoritt.':'Søket over henter deler fra leverandørene. Lagre delene du vil bruke igjen.'}</p></div>`;
 return `<p class="hint">${hits.length} ${hits.length===1?'del':'deler'}${S.q.trim()?' i søket':''}${hits.length>100?' · viser de første 100':''}</p><ul class="list">${hits.slice(0,100).map(itemHTML).join('')}</ul>`;
};
targetHTML=function(){const jobs=sortedJobs();if(!jobs.length)return `<p class="target">«+ Jobb» oppretter en materialliste for deg.</p>`;if(!S.jobs[S.activeJob]){S.activeJob=jobs[0].id;saveUI();}return `<div class="target"><label for="active-job">Legg deler i</label><select id="active-job">${jobs.map(j=>`<option value="${esc(j.id)}"${j.id===S.activeJob?' selected':''}>${esc(jobTitle(j))}</option>`).join('')}<option value="__new">+ Ny jobb</option></select></div>`;};
const baseImport=importHTML;
importHTML=function(){return baseImport().replace('Importer varer fra Excel eller CSV',`${icon('upload')} Importer en vareliste`).replace('Har du en vareliste eller handleliste i Excel eller CSV, for eksempel fra kundeportalen hos grossisten? Velg filen, så finner appen kolonnene for NRF-nummer, beskrivelse, enhet og pris. Varer med samme NRF-nummer oppdateres.','Importer NRF-nummer, beskrivelse, enhet og innpris fra en vareliste. Varer med samme NRF-nummer oppdateres. CSV virker uten nett. Excel krever nettilgang.');};
function jobsListHTML(){const jobs=sortedJobs().filter(j=>norm([jobTitle(j),j.kunde,j.adresse].join(' ')).includes(norm(S.jobQ)));if(!jobs.length)return '<div class="card empty"><h3>Ingen jobber i søket.</h3><p class="hint">Prøv jobbnavn, kunde eller adresse.</p></div>';return `<div class="jobs-grid">${jobs.map(j=>{const t=totals(j);return `<button class="jobcard ${j.id===S.activeJob?'active':''}" data-act="open-job" data-id="${esc(j.id)}"><span class="job-top"><span class="job-icon">${icon('briefcase')}</span>${j.id===S.activeJob?'<span class="pill on">Aktiv materialliste</span>':'<span class="hint">Åpne ↗</span>'}</span><span class="t">${esc(jobTitle(j))}</span><span class="m">${esc([j.kunde||'Ingen kunde lagt til',dateNo(j.dato)].filter(Boolean).join(' · '))}${j.adresse?'<br>'+esc(j.adresse):''}</span><span class="r"><span>${j.lines.length} ${j.lines.length===1?'materiallinje':'materiallinjer'}</span><span class="amount">${t.money?kr(t.total):''}</span></span></button>`;}).join('')}</div>`;}
viewJobber=function(){
 if(S.editId&&S.jobs[S.editId])return viewJob(S.jobs[S.editId]);
 const jobs=sortedJobs();return `${pageHeading('Mine jobber','Fra den første delen til tilbudet er klart.',`<button class="btn primary" data-act="new-job">${icon('plus')} Ny jobb</button>`)}${jobs.length?`<div class="search sm job-filter">${icon('search')}<input id="job-search" type="search" placeholder="Søk på jobb, kunde eller adresse" aria-label="Søk i jobber" value="${esc(S.jobQ)}"></div><div id="job-list">${jobsListHTML()}</div>`:`<section class="card job-blank"><div><span class="pill ex">KOM I GANG</span><h2>God oversikt starter med én jobb.</h2><p class="hint">Samle delene du trenger, legg inn antall og lag en bestillingsliste. Legger du til priser og arbeidstimer, har du også et tilbud.</p><div class="actions"><button class="btn primary" data-act="new-job">${icon('plus')} Opprett en jobb</button><button class="btn" data-act="use-example">Bruk eksempel som mal</button></div></div><div class="example-list"><div class="row"><h3>${EXAMPLE.title}</h3><span class="pill ex">Eksempel</span></div>${EXAMPLE.lines.map(l=>`<div class="row"><span>${esc(l.navn)}</span><span class="hint">${esc(l.ant)} ${esc(l.enhet)}</span></div>`).join('')}<p class="hint">Du fyller inn riktige produkter og priser.</p></div></section>`}`;
};
viewJob=function(j){
 const del=S.confirm==='job:'+j.id;
 return `${pageHeading('Jobbdetaljer','Alt du trenger til jobben, samlet i én liste.',`<button class="btn" data-act="back">← Alle jobber</button>`)}<div class="job-editor"><div class="editor-main"><section class="stack first card"><div class="section-head" style="margin:0"><h2>Om jobben</h2><div class="editor-status">${j.id===S.activeJob?'<span class="pill on">Aktiv materialliste</span>':'<button class="btn sm" data-act="make-active">Gjør aktiv</button>'}</div></div><div class="field editor-title"><label for="j-title">Jobbnavn</label><input id="j-title" data-j="title" value="${esc(j.title)}" placeholder="F.eks. Bad i Storgata 4" autocomplete="off"></div><div class="g2"><div class="field"><label for="j-kunde">Kunde</label><input id="j-kunde" data-j="kunde" value="${esc(j.kunde)}" placeholder="Navn på kunde" autocomplete="off"></div><div class="field"><label for="j-dato">Dato</label><input id="j-dato" type="date" data-j="dato" value="${esc(j.dato)}"></div></div><div class="field"><label for="j-adresse">Adresse</label><input id="j-adresse" data-j="adresse" value="${esc(j.adresse)}" placeholder="Hvor skal jobben utføres?" autocomplete="off"></div></section><section class="stack"><div class="section-head" style="margin:0"><h2>Materialliste</h2><span class="hint" id="nlines">${j.lines.length} linjer</span></div>${j.lines.length?`<ul class="lines">${j.lines.map(lineHTML).join('')}</ul>`:'<div class="empty-line">Listen er klar. Legg til deler fra Mine varer eller opprett en egen linje.</div>'}${S.picker?`<div class="card picker"><div class="search sm">${icon('search')}<input id="pk-q" type="search" placeholder="Søk i Mine varer" aria-label="Søk i Mine varer" value="${esc(S.pickQ)}"></div><div id="pk-list">${pickListHTML()}</div><button class="btn" data-act="pick-close">Ferdig</button></div>`:`<div class="actions"><button class="btn primary" data-act="pick-open">${icon('plus')} Fra Mine varer</button><button class="btn" data-act="line-add">${icon('plus')} Tom linje</button><button class="btn ghost" data-act="find-for-job">Søk etter deler ↗</button></div>`}</section><section class="stack card"><h2>Arbeid og merknader</h2><div class="g2"><div class="field"><label for="j-timer">Arbeidstimer</label><input id="j-timer" data-j="timer" inputmode="decimal" value="${esc(j.timer)}" placeholder="0" autocomplete="off"></div><div class="field"><label for="j-timepris">Timepris <span class="u">(kr eks. mva)</span></label><input id="j-timepris" data-j="timepris" inputmode="decimal" value="${esc(j.timepris)}" placeholder="0,00" autocomplete="off"></div></div><div class="field"><label for="j-mva">MVA <span class="u">(%)</span></label><input id="j-mva" data-j="mva" inputmode="decimal" value="${esc(j.mva)}" placeholder="25" autocomplete="off"></div><div class="field"><label for="j-merknad">Merknad på tilbudet</label><textarea id="j-merknad" data-j="merknad" rows="3" placeholder="Forbehold eller informasjon til kunden">${esc(j.merknad)}</textarea></div></section></div><aside class="editor-side"><section class="card" id="sum-wrap"><h2>Sammendrag</h2><div id="sum">${summaryHTML(j)}</div></section><section class="card"><h2>Klart til å deles</h2><div class="actions"><button class="btn primary" data-act="copy-order">${icon('copy')} Kopier bestillingsliste</button><button class="btn" data-act="copy-quote">Kopier tilbud</button><button class="btn" data-act="print-quote">${icon('print')} Skriv ut / lagre som PDF</button><button class="btn" data-act="dl-quote">${icon('download')} Last ned tilbud</button></div><p class="hint">Bestillingslisten inneholder NRF, antall og beskrivelse. Tilbudet viser kundepriser med påslag og MVA.</p><div id="copybox"></div></section><section class="card"><h2>Administrer jobb</h2>${del?`<div class="confirm"><p>Slette «${esc(jobTitle(j))}»?</p><button class="btn danger" data-act="del-job-yes">Slett jobben</button><button class="btn" data-act="confirm-no">Avbryt</button></div>`:`<div class="actions"><button class="btn" data-act="dup-job">Dupliser</button><button class="btn danger" data-act="del-job">Slett jobb</button></div>`}</section></aside></div>`;
};
const baseQuoteDoc=quoteDoc;
quoteDoc=function(j){return baseQuoteDoc(j).replace('</style>','button{font:600 13px system-ui;padding:11px 17px;border:0;border-radius:8px;background:#233b36;color:white;cursor:pointer}.print-actions{margin:0 0 25px}@media print{.print-actions{display:none}body{margin:0;max-width:none;padding:0}tr{break-inside:avoid}.tot,.mk{break-inside:avoid}}@page{margin:18mm}</style>').replace('<h1>Tilbud</h1>','<div class="print-actions"><button onclick="window.print()">Skriv ut / lagre som PDF</button></div><h1>Tilbud</h1>');};
viewKalk=function(){const t=S.calc.tab,d=TOOL_INFO[t]||TOOL_INFO.fall;return `${pageHeading('Verktøykassa','Raske svar på de små og store målene.')}<div class="chips calc-tabs" role="tablist" aria-label="Kalkulatorer">${CALCS.map(([k,n])=>`<button class="chip" id="tab-${k}" role="tab" data-act="calc-tab" data-v="${k}" aria-controls="calc-panel" aria-pressed="${k===t}" aria-selected="${k===t}" tabindex="${k===t?'0':'-1'}">${icon(k)} ${n}</button>`).join('')}</div><div class="calc-layout"><section class="card calc-panel" id="calc-panel" role="tabpanel" aria-labelledby="tab-${t}"><div><p class="eyebrow" style="margin-bottom:6px">REGNEBORDET</p><h2>${d[0]}</h2></div>${(PANELS[t]||PANELS.fall)()}<div class="calc-example">${icon('info')} Eksempelverdier er forhåndsutfylt. Bruk målene fra din jobb.</div></section><aside class="card calc-info"><h3>${d[0]}</h3><p class="hint">${{fall:'Bruk horisontal lengde og ønsket fall for å finne høydeforskjellen. Du kan også regne fra høydeforskjell til fall.',off:'Regn ut senterlengder mellom to like bend. Legger du inn Z-målet per bend, får du også kapplengden.',vol:'Legg sammen volumet i flere rørstrekk. Bruk innvendig diameter fra produsenten for et nøyaktig resultat.',dim:'Finn minste viste rørdimensjon som holder seg under hastighetsgrensen du velger. Beregningen inkluderer ikke trykktap.',tr:'Beregn det statiske trykket ut fra høydeforskjellen. Omregneren viser samme trykk i fire enheter.'}[t]}</p><div class="formula">${esc(d[2]).replace(/\n/g,'<br>')}</div><button class="btn" data-act="copy-result">${icon('copy')} Kopier resultat</button></aside></div>`;};
viewOppsett=function(){
 const s=S.settings,f=(k,l,ph,mode)=>`<div class="field"><label for="s-${k}">${l}</label><input id="s-${k}" data-s="${k}" value="${esc(s[k])}" placeholder="${ph||''}" autocomplete="off"${mode?` inputmode="${mode}"`:''}></div>`;
 return `${pageHeading('Innstillinger','Gjør arbeidsbenken til din egen.')}<div class="settings-grid"><div class="settings-col"><section class="stack first card"><h2>Firma på tilbud</h2><p class="hint">Vises øverst på tilbudene dine. Feltene kan stå tomme.</p>${f('firma','Firmanavn','Ditt firmanavn')}<div class="g2">${f('orgnr','Organisasjonsnummer','9 sifre','numeric')}${f('telefon','Telefon','','tel')}</div>${f('epost','E-post','navn@firma.no','email')}</section><section class="stack card"><h2>Standardverdier</h2><p class="hint">Brukes for nye jobber og nye materiallinjer.</p><div class="g2">${f('timepris','Timepris (kr eks. mva)','0,00','decimal')}${f('paslag','Påslag på materiell (%)','0','decimal')}</div>${f('mva','MVA (%)','25','decimal')}</section><section class="stack card"><h2>Visning</h2><div class="field"><label for="theme-select">Utseende</label><select id="theme-select">${[['system','Følg enheten'],['light','Lys'],['dark','Mørk']].map(([v,n])=>`<option value="${v}"${S.theme===v?' selected':''}>${n}</option>`).join('')}</select></div></section></div><div class="settings-col"><section class="stack first card"><h2>Lagring og sikkerhetskopi</h2><div class="storage-row">${icon('shield')}<div><b>Lagres på denne enheten</b><small>${S.varer.length} deler · ${Object.keys(S.jobs).length} jobber</small></div></div><p class="hint">Jobber, deler og innstillinger lagres automatisk i denne nettleseren. De følger ikke automatisk med til en annen enhet og forsvinner hvis nettleserdata slettes.</p><div class="actions"><button class="btn primary" data-act="backup-export">${icon('download')} Last ned sikkerhetskopi</button></div><div class="field"><label for="backup-file">Gjenopprett fra en sikkerhetskopi</label><input class="file-input" id="backup-file" type="file" accept=".json,application/json"></div><p class="hint">Gjenoppretting legger til data. Eksisterende jobber og deler beholdes.</p><div id="backup-preview">${backupPreviewHTML()}</div></section><section class="stack card"><h2>Mine varer</h2><p class="hint">Eksporter varene dine til CSV for å bruke dem i Excel eller hos grossisten.</p><div class="actions"><button class="btn" data-act="export-csv">${icon('download')} Last ned CSV</button></div>${S.varer.length?S.confirm==='varer'?`<div class="confirm"><p>Slette alle ${S.varer.length} lagrede delene?</p><button class="btn danger" data-act="del-varer-yes">Slett alle</button><button class="btn" data-act="confirm-no">Avbryt</button></div>`:'<div><button class="btn ghost danger" data-act="del-varer">Slett alle varer</button></div>':''}</section><section class="stack card"><h2>Om produktsøket</h2><p class="hint">Direktesøket henter offentlige produktopplysninger fra Heidenreich. Hvert treff har lenke til kilden. Sortiment og resultater kan endres.</p><p class="hint">Priser og din avtale hos grossisten hentes ikke. Legg inn innpris selv når du lager tilbud.</p><a class="btn" href="https://www.heidenreich.no/" target="_blank" rel="noopener noreferrer">Åpne Heidenreich ${icon('external')}</a></section></div></div>`;
};
function backupPreviewHTML(){const r=S.restore;if(!r)return '';if(r.error)return `<p class="inline-error" role="alert">${esc(r.error)}</p>`;return `<div class="backup-preview"><b>Klar til å gjenopprette</b><p>${r.data.varer.length} deler og ${Object.keys(r.data.jobs).length} jobber i sikkerhetskopien.</p><label class="check-line"><input id="restore-settings" type="checkbox"${!S.varer.length&&!Object.keys(S.jobs).length?' checked':''}>Bruk firma og standardverdier fra sikkerhetskopien</label><div class="actions"><button class="btn primary" data-act="backup-restore">Legg til data</button><button class="btn" data-act="backup-cancel">Avbryt</button></div></div>`;}
async function downloadFile(filename,data,type='text/plain;charset=utf-8'){
 const blob=new Blob([data],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);return true;
}
function csvText(){const q=x=>{let s=String(x??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return /[;"\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;};return '\ufeffNRF;Beskrivelse;Enhet;Grossist;Innpris\n'+S.varer.map(v=>[v.nrf,v.navn,v.enhet,v.kilde,v.pris].map(q).join(';')).join('\n');}
showCopyBox=function(text){const d=$('#copy-dialog'),ta=$('#copy-dialog-text');ta.value=text;if(!d.open){if(d.showModal)d.showModal();else d.setAttribute('open','');}ta.focus();ta.select();};
copyText=async function(text,ok){try{if(!navigator.clipboard)throw Error();await navigator.clipboard.writeText(text);toast(ok);return true;}catch(e){showCopyBox(text);return false;}};
function safeBackupURL(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}}
async function readBackup(file){
 try{if(file.size>15*1024*1024)throw Error('Filen er for stor. Velg en sikkerhetskopi fra Rørkassa.');const d=JSON.parse(await file.text());if(d.app!=='rorkassa'||d.version!==2||!d.data||!Array.isArray(d.data.varer)||!d.data.jobs||Array.isArray(d.data.jobs)||typeof d.data.jobs!=='object')throw Error('Dette er ikke en gyldig Rørkassa-sikkerhetskopi.');if(d.data.varer.length>30000||Object.keys(d.data.jobs).length>5000)throw Error('Sikkerhetskopien inneholder for mange poster.');
 const str=(v,n=2000)=>typeof v==='string'||typeof v==='number'?String(v).slice(0,n):'';const safeID=(id,job=false)=>(job?/^j-[a-z0-9-]{1,80}$/i:/^[a-z0-9-]{1,80}$/i).test(id)?id:(job?'j-':'')+newId();
 const data={settings:{...DEF},varer:d.data.varer.filter(v=>v&&typeof v==='object').map(v=>({id:safeID(str(v.id)),navn:str(v.navn),nrf:str(v.nrf,30),enhet:normUnit(v.enhet),kilde:str(v.kilde,80),pris:str(v.pris,40),favorite:!!v.favorite,artnr:str(v.artnr,80),url:safeBackupURL(v.url),brand:str(v.brand,100),productKind:['model','series'].includes(v.productKind)?v.productKind:'variant'})),jobs:{}};
 for(const k in DEF)if(d.data.settings&&k in d.data.settings)data.settings[k]=str(d.data.settings[k]);
 for(const [id,j] of Object.entries(d.data.jobs)){if(!j||!Array.isArray(j.lines)||j.lines.length>10000)throw Error('En jobb i sikkerhetskopien har ugyldig innhold.');const key=safeID(id,true),now=Date.now();data.jobs[key]=newJob({id:key,...Object.fromEntries(['title','kunde','adresse','dato','merknad','timer','timepris','mva'].map(k=>[k,str(j[k])])),createdAt:Number.isFinite(j.createdAt)?j.createdAt:now,updatedAt:Number.isFinite(j.updatedAt)?j.updatedAt:now,lines:j.lines.map(l=>{if(!l||typeof l!=='object')throw Error('Ugyldig materiallinje.');return {id:newId(),...Object.fromEntries(['nrf','navn','ant','enhet','innpris','paslag','artnr','kilde'].map(k=>[k,str(l[k])]))};})});}
 S.restore={data};
 }catch(e){S.restore={error:e instanceof SyntaxError?'Filen kunne ikke leses som JSON. Velg en sikkerhetskopi fra Rørkassa.':e.message};}
 const el=$('#backup-preview');if(el)el.innerHTML=backupPreviewHTML();
}
function restoreBackup(){const r=S.restore;if(!r||!r.data)return;const useSettings=$('#restore-settings')?.checked;let count=0;for(const v of r.data.varer){if(v.nrf?S.varer.some(x=>x.nrf===v.nrf):S.varer.some(x=>x.navn===v.navn&&x.enhet===v.enhet))continue;v.id=newId();S.varer.push(v);count++;}let jobs=0;for(const j of Object.values(r.data.jobs)){const ex=S.jobs[j.id];const content=x=>JSON.stringify([x.title,x.kunde,x.adresse,x.dato,x.merknad,x.timer,x.timepris,x.mva,x.lines.map(({id,...l})=>l)]);if(ex&&content(ex)===content(j))continue;if(ex){j.id='j-'+newId();j.title=(j.title||'Jobb')+' (gjenopprettet)';}S.jobs[j.id]=j;jobs++;}if(useSettings)S.settings={...DEF,...r.data.settings};S.restore=null;flushDevice();render();toast(`${count} deler og ${jobs} jobber lagt til`);}
function enhancedAction(act,b){const val=b.dataset.v,id=b.dataset.id,j=S.jobs[S.editId];switch(act){
 case 'toggle-theme':applyTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');if(S.view==='oppsett')render();return true;
 case 'search-now':if(S.q.trim().length>=2){clearTimeout(searchTimer);runSearch(S.q.trim());if(S.renderPending)render();$('#remote')?.scrollIntoView({behavior:'smooth',block:'start'});}else{toast('Skriv minst to tegn for å søke');$('#q')?.focus();}return true;
 case 'query-example':S.q=val;$('#q').value=val;queryChanged(val,true);$('#remote')?.scrollIntoView({behavior:'smooth',block:'start'});return true;
 case 'focus-search':$('#q')?.focus();window.scrollTo({top:0,behavior:'smooth'});return true;
 case 'to-library':b.blur();$('#library')?.scrollIntoView({behavior:'smooth',block:'start'});return true;
 case 'quick-calc':S.calc.tab=val;saveUI();if(S.view==='kalk')render();else location.hash='kalk';return true;
 case 'create-job-from-search':{const nj=newJob();S.jobs[nj.id]=nj;touch(nj);save(nj.id);S.editId=nj.id;location.hash='jobber';return true;}
 case 'continue-job':S.editId=id;location.hash='jobber';return true;
 case 'find-for-job':if(j){S.activeJob=j.id;saveUI();}S.q='';S.remote={status:'idle',query:'',items:[],total:0};location.hash='sok';return true;
 case 'remote-save':case 'remote-add':{const v=S.remote.items[+val];if(!v)return true;const item=saveRemote(v);if(act==='remote-add'){const jj=ensureActive();const r=addToJob(jj,item);toast(`Lagt i «${jobTitle(jj)}» · ${fmtA(r.n,2)} ${r.unit}`);}else toast('Delen er lagret i Mine varer');paintRemote();paintLibrary();return true;}
 case 'filter-favs':S.onlyFav=val==='favs';saveUI();$$('[data-act="filter-favs"]').forEach(x=>x.setAttribute('aria-pressed',String((x.dataset.v==='favs')===S.onlyFav)));paintLibrary();return true;
 case 'favorite':{const v=S.varer.find(x=>x.id===id);if(v){v.favorite=!v.favorite;save('varer');paintLibrary();}return true;}
 case 'item-edit':S.editItem=id;S.editDraft=clone(S.varer.find(x=>x.id===id)||{});S.newItem=null;S.confirm=null;render();$('#ie-navn')?.focus();return true;
 case 'ie-save':{const v=S.varer.find(x=>x.id===id),d=readItemForm('ie');if(!d.navn&&!d.nrf){toast('Skriv beskrivelse eller NRF-nummer');return true;}if(d.nrf&&S.varer.some(x=>x.id!==id&&x.nrf===d.nrf)){toast('En annen lagret del har allerede dette NRF-nummeret');return true;}if(v)Object.assign(v,d);S.editItem=null;S.editDraft=null;save('varer');render();toast('Endringen er lagret');return true;}
 case 'ie-cancel':S.editItem=null;S.editDraft=null;S.confirm=null;render();return true;
 case 'item-add':{const v=S.varer.find(x=>x.id===id);if(v){const jj=ensureActive(),r=addToJob(jj,v);paintLibrary();toast(`Lagt i «${jobTitle(jj)}» · ${fmtA(r.n,2)} ${r.unit}`);}return true;}
 case 'copy-result':{const text=$$('.result').map(x=>x.innerText).join('\n\n');if(text)copyText(TOOL_INFO[S.calc.tab][0]+'\n'+text,'Resultatet er kopiert');return true;}
 case 'dl-quote':if(j)downloadFile(('Tilbud '+(j.title||j.kunde||dateNo(j.dato))).replace(/[\\/:*?"<>|]+/g,' ').trim()+'.html',quoteDoc(j),'text/html;charset=utf-8').then(()=>toast('Tilbudet er lastet ned'));return true;
 case 'print-quote':if(j){const w=window.open('','_blank');if(!w)toast('Tillat en ny fane for å åpne tilbudet.');else{w.document.open();w.document.write(quoteDoc(j));w.document.close();w.opener=null;}}return true;
 case 'export-csv':if(!S.varer.length)toast('Lagre en del først, så kan du eksportere den');else downloadFile('Mine-varer.csv',csvText(),'text/csv;charset=utf-8').then(()=>toast('Varelisten er lastet ned'));return true;
 case 'backup-export':flushDevice();downloadFile('Rorkassa-sikkerhetskopi-'+today()+'.json',JSON.stringify({app:'rorkassa',version:2,createdAt:new Date().toISOString(),data:{settings:S.settings,varer:S.varer,jobs:S.jobs}},null,2),'application/json').then(()=>toast('Sikkerhetskopien er lastet ned'));return true;
 case 'backup-restore':restoreBackup();return true;
 case 'backup-cancel':S.restore=null;$('#backup-preview').innerHTML='';$('#backup-file').value='';return true;
 case 'close-copy':$('#copy-dialog').close();return true;
 default:return false;
}}
document.addEventListener('input',e=>{const t=e.target;if(t.id==='item-sort'){S.sort=t.value;saveUI();paintLibrary();}if(t.id==='theme-select')applyTheme(t.value);if(t.id==='job-search'){S.jobQ=t.value;$('#job-list').innerHTML=jobsListHTML();}if(S.newItem&&t.id.startsWith('ni-')&&t.id!=='ni-paste')Object.assign(S.newItem,readItemForm('ni'));if(S.editItem&&t.id.startsWith('ie-'))S.editDraft={id:S.editItem,...readItemForm('ie')};});
document.addEventListener('change',e=>{if(e.target.id==='backup-file'&&e.target.files[0])readBackup(e.target.files[0]);});
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key==='k'){e.preventDefault();if(S.view==='sok')$('#q')?.focus();else{location.hash='sok';setTimeout(()=>$('#q')?.focus(),0);}}if(e.target.closest('.calc-tabs')&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const keys=CALCS.map(([k])=>k),n=keys.indexOf(S.calc.tab);S.calc.tab=e.key==='Home'?keys[0]:e.key==='End'?keys.at(-1):keys[(n+(e.key==='ArrowRight'?1:-1)+keys.length)%keys.length];saveUI();render();$('#tab-'+S.calc.tab)?.focus();}});
window.addEventListener('online',()=>{if(S.remote.status==='error'&&S.q.trim().length>=2)runSearch(S.q.trim());});
const computeOffset=COMPUTE.off;
COMPUTE.off=function(){const s=S.calc.off,F=num(s.f),a=num(s.ang),z=num(s.ded);if(z!=null&&z<0)return out(missing('Z-målet kan ikke være negativt.'));computeOffset();if(F>0&&a>0&&z>0&&2*z>=F/Math.sin(a*Math.PI/180)){const el=$('#c-out');if(el){const invalid=$$('.sub',el).find(x=>x.textContent.startsWith('Kapplengde:'));if(invalid){invalid.textContent='Ingen positiv kapplengde. Kontroller forskyvning og Z-mål.';invalid.style.color='var(--bad)';}}}};
const computeVolume=COMPUTE.vol;
COMPUTE.vol=function(){computeVolume();const invalid=S.calc.vol.rows.filter(r=>!((r.p==='egen'?num(r.id):pipeId(r.p))>0&&num(r.len)>0)).length;if(invalid&&invalid<S.calc.vol.rows.length){const el=$('#c-out');if(el){const p=document.createElement('p');p.className='sub';p.style.color='var(--warn)';p.textContent=invalid+' ufullstendige rørstrekk er ikke med i summen.';el.append(p);}}};

/* One workbench, three live catalogues. Included inside the original application scope. */
const Catalogue=window.RorkassaCatalogue;
const SOURCE_KEYS=Object.keys(Catalogue.SOURCES);
const SIZE_OPTIONS=[['Millimeter',['8','10','12','15','16','18','20','22','25','28','32','35','40','42','50','54','63','75','90','110','160'].map(v=>['mm:'+v,v+' mm'])],['Tommer',[['1/8','⅛″'],['1/4','¼″'],['3/8','⅜″'],['1/2','½″'],['3/4','¾″'],['1','1″'],['1 1/4','1¼″'],['1 1/2','1½″'],['2','2″'],['2 1/2','2½″'],['3','3″'],['4','4″']].map(([v,n])=>['inch:'+v,n])]];
const MATERIALS=[['','Alle materialer'],['kobber','Kobber'],['messing','Messing'],['PEX','PEX'],['rustfritt','Rustfritt'],['galvanisert','Galvanisert'],['PP','PP'],['PVC','PVC'],['PE','PE']];
const PART_TYPES=[['','Alle deltyper'],['rør','Rør'],['bend','Bend / albue'],['t-rør','T-rør'],['muffe','Muffer'],['nippel','Nipler'],['overgang','Overganger'],['reduksjon','Reduksjoner'],['ventil','Ventiler'],['kobling','Koblinger'],['klammer','Klammer'],['plugg','Plugger'],['pakning','Pakninger']];
let FF={supplier:'all',size:'',material:'',type:'',brand:'',sort:'relevance',onlyNRF:false,vvs:false};
try{const stored=JSON.parse(localStorage.getItem('rorkassa.filters.v1')||'null');if(stored&&typeof stored==='object'){for(const k of ['supplier','size','material','type','brand','sort'])if(typeof stored[k]==='string')FF[k]=stored[k];FF.onlyNRF=stored.onlyNRF===true;FF.vvs=stored.vvs===true;}}catch{}
if(!['all',...SOURCE_KEYS].includes(FF.supplier))FF.supplier='all';
if(!SIZE_OPTIONS.flatMap(([,a])=>a.map(([v])=>v)).includes(FF.size))FF.size='';
if(!MATERIALS.some(([v])=>v===FF.material))FF.material='';if(!PART_TYPES.some(([v])=>v===FF.type))FF.type='';
const Fed={sources:{},items:new Map(),expanded:new Map(),run:0,paused:false,query:'',shownKeys:[],rendered:new Set(),variantItems:new Map()};
SOURCE_KEYS.forEach(k=>Fed.sources[k]={status:'idle',loaded:0,total:0,processed:0,error:'',note:''});
function storeFilters(){try{localStorage.setItem('rorkassa.filters.v1',JSON.stringify(FF));}catch{}}
function sizeLabel(size){for(const [,opts] of SIZE_OPTIONS){const o=opts.find(([v])=>v===size);if(o)return o[1];}return '';}
function filterSelect(id,label,options,value){return `<div class="field"><label for="${id}">${label}</label><select id="${id}">${options.map(([v,n])=>`<option value="${esc(v)}"${v===value?' selected':''}>${esc(n)}</option>`).join('')}</select></div>`;}
function brands(){const values=new Map();for(const v of [...(FF.brand?[FF.brand]:[]),...(globalThis.RorkassaBrands||[]),...[...Fed.items.values()].map(v=>v.brand)])if(v&&!values.has(v.toLocaleLowerCase('nb')))values.set(v.toLocaleLowerCase('nb'),v);return [...values.values()].sort((a,b)=>a.localeCompare(b,'nb'));}
function filterHTML(){return `<section class="catalog-filters" aria-label="Filtrer produktsøket"><div class="filters-heading"><div><h2>Finn riktig del</h2><p>Søk hos sju kilder. Avgrens med størrelse og egenskaper.</p></div><button class="btn ghost sm" data-act="filters-clear">Nullstill filtre</button></div><div class="filters-grid">${filterSelect('filter-supplier','Leverandør',[['all','Alle leverandører'],...SOURCE_KEYS.map(k=>[k,Catalogue.SOURCES[k].name])],FF.supplier)}<div class="field"><label for="filter-size">Dimensjon · mm eller tommer</label><select id="filter-size"><option value="">Alle dimensjoner</option>${SIZE_OPTIONS.map(([label,options])=>`<optgroup label="${label}">${options.map(([v,n])=>`<option value="${esc(v)}"${FF.size===v?' selected':''}>${n}</option>`).join('')}</optgroup>`).join('')}</select></div>${filterSelect('filter-material','Materiale',MATERIALS,FF.material)}${filterSelect('filter-type','Deltype',PART_TYPES,FF.type)}${filterSelect('filter-brand','Merke',[['','Alle merker'],...brands().map(v=>[v,v])],FF.brand)}${filterSelect('filter-sort','Sorter',[['relevance','Relevans'],['name','Navn A–Å'],['nrf','NRF-nummer'],['supplier','Leverandør A–Å'],['brand','Merke A–Å']],FF.sort)}</div><div class="filters-extras"><label><input id="filter-nrf" type="checkbox"${FF.onlyNRF?' checked':''}>Bare deler med oppgitt NRF</label><label><input id="filter-vvs" type="checkbox"${FF.vvs?' checked':''}>Kun VVS hos Ahlsell</label><span>Merker fra oversikten og søket. Sortimentet varierer mellom leverandørene.</span></div><div id="active-filters">${activeFiltersHTML()}</div></section>`;}
function activeFiltersHTML(){const values=[FF.size&&['size',sizeLabel(FF.size)],FF.material&&['material',FF.material],FF.type&&['type',PART_TYPES.find(([v])=>v===FF.type)?.[1]],FF.brand&&['brand',FF.brand]].filter(Boolean);return values.length?`<div class="active-filter-list">${values.map(([key,label])=>`<button data-act="remove-search-filter" data-key="${key}">${esc(label)} <span aria-hidden="true">×</span><span class="sr-only">Fjern filter</span></button>`).join('')}</div>`:'';}
function refreshFilterUI(){
 const a=$('#active-filters');if(a)a.innerHTML=activeFiltersHTML();
 const b=$('#filter-brand');if(b&&document.activeElement!==b){const opts=[['','Alle merker'],...brands().map(v=>[v,v])];const str=opts.map(([v,n])=>`<option value="${esc(v)}"${v===FF.brand?' selected':''}>${esc(n)}</option>`).join('');if(b.innerHTML!==str)b.innerHTML=str;}
}
const earlierSearchView=viewSok;
viewSok=function(){
 const html=earlierSearchView().replace('Finn delen.<br>Få NRF-nummeret.','Ett søk.<br>Flere leverandører.').replace('Søk i Heidenreichs produktkatalog. Finn riktig variant, kopier nummeret og legg delen rett i jobben.','Finn deler og produktmodeller fra Heidenreich, Ahlsell, Brødrene Dahl, Kruge, Tyco, Armatec og ABK-Qviller. Samle det du trenger til jobben.').replace('F.eks. ballofix 15 eller bend 45 110',innerWidth<=650?(innerWidth<360?'Del eller NRF':'Søk del eller NRF'):'Søk f.eks. kobber, ballofix eller NRF').replace("['Ballofix 15','Bend 45 110','PEX 15 mm']", "['Kobber','Bend 45 110','PEX 15 mm']");
 return html.replace('<section class="remote-section" aria-label="Produkter fra Heidenreich">','<section class="remote-section" aria-label="Deler fra grossister og leverandører">'+filterHTML()).replace(/<div class="external-sources">[\s\S]*?<\/div>/,'').replace('data-v="Ballofix 15">Ballofix 15','data-v="Kobber">Kobber');
};
const beforeCatalogueSettings=viewOppsett;
viewOppsett=function(){return beforeCatalogueSettings().replace('Direktesøket henter offentlige produktopplysninger fra Heidenreich. Hvert treff har lenke til kilden. Sortiment og resultater kan endres.','Søket henter offentlige produktopplysninger fra Heidenreich, Ahlsell, Brødrene Dahl, Kruge, Armatec og ABK-Qviller, samt modeller fra Tycos produktregister. Treff hentes fortløpende, og hver del lenker til riktig kilde. Kruge, Armatec og Ahlsell har valg av varianter i listen. Tycos register oppgir ikke norske NRF-numre eller dimensjonsvarianter.').replace('Priser og din avtale hos grossisten hentes ikke. Legg inn innpris selv når du lager tilbud.','NRF, leverandørens varenummer og produktserier holdes atskilt. Bare et uttrykkelig NRF-felt brukes som NRF. Priser og kundeavtaler hentes ikke. Legg inn innpris når du lager tilbud.');};
function sourceStatusHTML(){return `<div class="catalog-sources">${SOURCE_KEYS.map(k=>{const p=Fed.sources[k],selected=FF.supplier==='all'||FF.supplier===k;const status={idle:'Klar',loading:'Henter …',done:'Ferdig',error:'Ikke tilgjengelig',partial:'Delvis',paused:'Stoppet',skipped:'Ikke valgt'}[p.status]||'Klar';return `<button class="catalog-source ${selected?'chosen':''} ${p.status}" data-act="select-supplier" data-v="${k}" aria-pressed="${FF.supplier===k}"><span class="catalog-source-name">${catalogLogo(k,'supplier')}${Catalogue.SOURCES[k].name}</span><span class="catalog-source-status">${p.loaded?fmtA(p.loaded)+' deler · ':''}${status}</span></button>`;}).join('')}</div>`;}
function isLoading(){return SOURCE_KEYS.some(k=>Fed.sources[k].status==='loading');}
/* 9.9.44: «Relevans» betyr nå at de delene som passer søket best, kommer først – uansett grossist */
const visibleBeforeRank=visibleItems;const RankCache={sig:'',list:null};
visibleItems=function(){
 const list=visibleBeforeRank();const K=globalThis.RorkassaSok;
 if(!K||FF.sort!=='relevance'||!Fed.query||Fed.query.trim().length<2)return list;
 const sig=Fed.query+'|'+Fed.items.size+'|'+list.length+'|'+FF.supplier+'|'+FF.onlyNRF;
 if(RankCache.sig===sig&&RankCache.list&&RankCache.list.length===list.length)return RankCache.list.slice();
 const ranked=K.rank(Fed.query,list);RankCache.sig=sig;RankCache.list=ranked;return ranked.slice();
};
function activeSources(){return FF.supplier==='all'?SOURCE_KEYS:[FF.supplier];}
function visibleItems(){let values=[...Fed.items.values()].filter(v=>(FF.supplier==='all'||v.source===FF.supplier)&&(!FF.onlyNRF||!!v.nrf));if(FF.sort==='name')values.sort((a,b)=>a.navn.localeCompare(b.navn,'nb'));else if(FF.sort==='nrf')values.sort((a,b)=>(a.nrf||'zz').localeCompare(b.nrf||'zz','nb',{numeric:true}));else if(FF.sort==='supplier')values.sort((a,b)=>a.kilde.localeCompare(b.kilde,'nb')||a.navn.localeCompare(b.navn,'nb'));else if(FF.sort==='brand')values.sort((a,b)=>(a.brand||'øøø').localeCompare(b.brand||'øøø','nb')||a.navn.localeCompare(b.navn,'nb'));else if(FF.supplier==='all'){const groups=SOURCE_KEYS.map(k=>values.filter(v=>v.source===k)),lead=[];for(let i=0;i<12;i++)for(const g of groups)if(g[i])lead.push(g[i]);const keys=new Set(lead.map(v=>v.key));values=lead.concat(values.filter(v=>!keys.has(v.key)));}return values;}
function progressHTML(){
 const all=visibleItems(),states=activeSources().map(k=>Fed.sources[k]),loading=isLoading(),errors=states.filter(s=>s.status==='error'),partial=states.some(s=>s.status==='partial');
 const total=states.reduce((sum,s)=>sum+s.total,0);
 const label=loading?(all.length?'Treffene kan brukes nå. Henter flere …':'Henter de første treffene …'):Fed.paused?'Hentingen er stoppet':errors.length===states.length?'Katalogene kunne ikke nås':partial||errors.length?'Viser tilgjengelige treff':'Hele søket er hentet';
 return `<div class="catalog-progress"><div><h2>${all.length?fmtA(all.length)+' deler i listen':'Søkeresultater'}</h2><p>${label}${total?' · '+fmtA(total)+' katalogtreff':''}</p></div>${loading?'<button class="btn sm" data-act="pause-search">Stopp henting</button>':Fed.paused?'<button class="btn sm" data-act="resume-search">Fortsett henting</button>':'<button class="btn sm" data-act="refresh-catalog">Oppdater treff</button>'}</div>${states.filter(s=>s.error||s.note).map(s=>`<p class="${s.error?'catalog-alert':'catalog-info'}">${esc(s.error||s.note)}</p>`).join('')}${loading?'<div class="catalog-loading-line" aria-hidden="true"></div>':''}`;
}
function catalogLogo(name,type='brand',fallback=''){
 const source=globalThis.RorkassaLogos?.get(name,type)||fallback;
 return source?`<img class="catalog-logo ${type==='supplier'?'supplier-logo logo-'+esc(name):'brand-logo'}" src="${esc(source)}" alt="" width="88" height="26" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:'';
}
function sameCatalogItem(x,v){return v.nrf?x.nrf===v.nrf:v.artnr?x.kilde===v.kilde&&x.artnr===v.artnr:!!v.url&&x.url===v.url;}
function needsVariant(v){return (v.source==='ahlsell'||v.hasVariants)&&!v.resolved;}
function productHTML(v){const saved=isCatalogSaved(v);const idx=Fed.expanded.get(v.key);const hasVariants=needsVariant(v);
 return `<li class="remote-item catalogue-product" data-product-key="${esc(v.key)}"><div class="product-row">${productPictureHTML(v)}<div class="remote-main"><p class="product-brand"><span class="supplier-label supplier-${v.source}">${catalogLogo(v.source,'supplier')}${esc(v.kilde)}</span>${v.brand?`<span class="product-brand-name">${catalogLogo(v.brand,'brand',v.brandLogo||'')}${esc(v.brand)}</span>`:''}</p><span class="product-name">${esc(v.navn)}</span><div class="remote-meta">${v.nrf?`<button class="nrf" data-act="copy-nrf" data-v="${esc(v.nrf)}" aria-label="Kopier NRF ${esc(v.nrf)}">NRF ${esc(v.nrf)} ${icon('copy')}</button>`:`${v.artnr?`<button class="nrf supplier-number" data-act="copy-article" data-v="${esc(v.artnr)}" aria-label="Kopier ${esc(v.kilde)} ${v.productKind==='series'?'serienummer':'varenummer'} ${esc(v.artnr)}">${v.productKind==='series'?'Serie':'Varenr.'} ${esc(v.artnr)} ${icon('copy')}</button>`:'<span class="model-label">Modell / produktserie · NRF ikke oppgitt</span>'}`}${hasVariants?`<button class="variant-trigger" data-act="catalog-variants" data-key="${esc(v.key)}" aria-expanded="${!!idx}">${v.variantCount>1?'Velg størrelse · '+v.variantCount:'Velg størrelse'} ${idx?'−':'+'}</button>`:''}<a class="product-link" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">Produktinfo ${icon('external')}</a></div>${v.category?`<p class="category-text">${esc(v.category)}</p>`:''}</div><div class="product-actions"><button class="icon-only" data-act="catalog-save" data-key="${esc(v.key)}" aria-label="${saved?'Lagret: ':'Lagre '}${esc(v.navn)}" title="${saved?'Lagret i Mine varer':'Lagre denne delen'}">${icon(saved?'check':'save')}</button><button class="btn primary" data-act="catalog-add" data-key="${esc(v.key)}">${hasVariants?'Velg størrelse':'+ Jobb'}</button></div></div>${idx?variantsHTML(v,idx):''}</li>`;
}
function variantsHTML(parent,state){
 if(state.status==='loading')return `<div class="variant-panel"><p class="hint">Henter størrelser fra ${esc(parent.kilde)} …</p></div>`;
 if(state.status==='error')return `<div class="variant-panel"><p class="inline-error">${esc(state.error)}</p><button class="btn sm" data-act="retry-variants" data-key="${esc(parent.key)}">Prøv igjen</button></div>`;
 const items=state.items.filter(v=>Catalogue.dimensionMatch(v,FF.size)&&(!NL.active||NL.includeConflicts||needsAssessment(v).status!=='conflict'));
 return `<div class="variant-panel"><p class="eyebrow">VELG KONKRET STØRRELSE</p>${items.length?items.map(v=>`<div class="variant-row">${productPictureHTML(v)}<div class="variant-copy"><b>${esc(v.navn)}</b><small>${esc(v.kilde)} varenr. ${esc(v.artnr)} · ${esc(v.enhet)}</small>${NL.active?needsProductHTML(v):''}${v.nrf?`<button class="nrf" data-act="copy-nrf" data-v="${esc(v.nrf)}">NRF ${esc(v.nrf)} ${icon('copy')}</button>`:''}</div><div class="actions"><button class="icon-only" data-act="catalog-save" data-key="${esc(v.key)}" aria-label="Lagre ${esc(v.navn)}">${icon('save')}</button><button class="btn sm primary" data-act="catalog-add" data-key="${esc(v.key)}">+ Jobb</button></div></div>`).join(''):'<p class="hint">Ingen størrelser passer dimensjonsfilteret.</p>'}<p class="hint">Numre vises slik de oppgis av ${esc(parent.kilde)}. NRF vises bare når leverandøren oppgir et gyldig NRF-nummer.</p></div>`;
}
remoteHTML=function(){
 if(S.remote.status==='idle')return `<div class="catalog-intro"><div class="live-three"><i></i> 7 KILDER · RØR · SPRINKLER · VARME</div><h2>Flere leverandører. Én produktliste.</h2><p>Søk for eksempel på <button class="text-button" data-act="query-example" data-v="Kobber">kobber</button>. Bruk filtre for leverandør, tommer, millimeter, deltype, materiale og merke.</p><p class="catalog-supplier-names">Heidenreich · Ahlsell · Brødrene Dahl · Kruge · Tyco · Armatec · ABK-Qviller</p><button class="btn" data-menu-action="open" aria-haspopup="dialog" aria-controls="assortment-menu" aria-expanded="false">Bla i sortimentet</button><div class="how-row"><div><b>1</b><span>Søk én gang.<br>Vi søker i alle katalogene.</span></div><div><b>2</b><span>Velg delen og størrelsen.<br>Hele listen fylles fortløpende.</span></div><div><b>3</b><span>Kopier nummeret<br>eller legg delen rett i jobben.</span></div></div></div>`;
 if(standalone)return `<div class="search-empty"><h3>Last opp hele mappen til Netlify.</h3><p>Søket trenger Netlifys søkeruter. Åpne nettsiden på Netlify-adressen din, ikke som en lokal HTML-fil.</p></div>`;
 return `<div id="catalog-source-status">${sourceStatusHTML()}</div><div id="catalog-progress">${progressHTML()}</div><p class="catalog-hint">Ingen grense på 20 treff. Alle katalogsidene hentes automatisk. Produktserier kan ha flere størrelser som åpnes her i listen.</p><ul id="catalog-products" class="remote-list">${renderableItems().map(productHTML).join('')}</ul><div id="catalog-more" class="catalog-more"></div><div id="catalog-empty">${emptyCatalogHTML()}</div><p class="catalog-footnote">NRF vises bare når kilden oppgir det. Leverandørens varenummer merkes separat. Tyco viser produktmodeller uten norske bestillingsnumre. Priser og kundeavtaler hentes ikke.</p>`;
};
function emptyCatalogHTML(){if(visibleItems().length)return '';return isLoading()?'<div class="catalog-wait"><span class="search-spinner"></span><p>Henter treff fra leverandørene …</p></div>':'<div class="search-empty"><h3>Ingen deler passer dette søket.</h3><p>Prøv færre søkeord, fjern et filter eller velg en annen størrelse.</p></div>';}
paintRemote=function(force=false){
 const outer=$('#remote');if(!outer)return;
 if(S.remote.status==='idle'||standalone){outer.innerHTML=remoteHTML();Fed.rendered.clear();return;}
 let list=$('#catalog-products');
 if(!list||force){outer.innerHTML=remoteHTML();Fed.rendered=new Set(visibleItems().map(v=>v.key));}
 else{
  $('#catalog-source-status').innerHTML=sourceStatusHTML();$('#catalog-progress').innerHTML=progressHTML();
  const items=visibleItems();const existing=Array.from(Fed.rendered);
  const sameOrder=existing.every((key,i)=>items[i]?.key===key);
  if(sameOrder){const fresh=items.filter(v=>!Fed.rendered.has(v.key));if(fresh.length)list.insertAdjacentHTML('beforeend',fresh.map(productHTML).join(''));fresh.forEach(v=>Fed.rendered.add(v.key));}
  else{list.innerHTML=items.map(productHTML).join('');Fed.rendered=new Set(items.map(v=>v.key));}
  $('#catalog-empty').innerHTML=emptyCatalogHTML();
 }
 outer.setAttribute('aria-busy',String(isLoading()));refreshFilterUI();
 S.remote.items=[...Fed.items.values()];
};
function applyBatch(source,batch,run){if(run!==Fed.run)return;let added=0;for(const item of batch.items){if(!Fed.items.has(item.key))added++;Fed.items.set(item.key,{...item,resolved:item.resolved===true||!(item.source==='ahlsell'||item.hasVariants)||!!FF.size});}const state=Fed.sources[source];state.total=batch.total;state.processed=batch.processed;state.loaded=(state.loaded||0)+added;if(batch.note)state.note=batch.note;if(batch.secondary)state.note=Catalogue.SOURCES[source].name+' foreslo også lignende treff.';paintRemote();}
queryChanged=function(value,immediate=false){
 S.q=value.slice(0,100);clearTimeout(searchTimer);Fed.run++;searchController?.abort();Fed.paused=false;
 if(S.q.trim().length<2&&!FF.material&&!FF.type&&!FF.brand){S.remote={status:'idle',query:'',items:[],total:0};Fed.items.clear();paintRemote();paintLibrary();return;}
 paintLibrary();if(S.q.trim().length<2&&!FF.material&&!FF.type&&!FF.brand)return;
 if(immediate)runSearch(S.q.trim());else searchTimer=setTimeout(()=>runSearch(S.q.trim()),Catalogue.delebank&&Catalogue.delebank.size()>0?160:260);
};
runSearch=async function(query,resume=false){
 clearTimeout(searchTimer);searchController?.abort();searchController=new AbortController();const signal=searchController.signal,run=++Fed.run;
 Fed.paused=false;Fed.query=query;
 if(!resume){Fed.items.clear();Fed.expanded.clear();Fed.variantItems.clear();}
 for(const k of SOURCE_KEYS)Fed.sources[k]={status:activeSources().includes(k)?'loading':'skipped',total:0,processed:0,loaded:resume?[...Fed.items.values()].filter(v=>v.source===k).length:0,error:'',note:''};
 S.remote={status:'loading',query,items:[...Fed.items.values()],total:0};paintRemote(true);
 if(standalone){S.remote.status='error';paintRemote();return;}
 await Promise.allSettled(activeSources().map(async source=>{
  try{
   const result=await Catalogue.searchAll(source,NL.active&&NL.request?.valid?NL.request.query:query,{...FF},signal,b=>applyBatch(source,b,run));
   if(run!==Fed.run||signal.aborted)return;
   const state=Fed.sources[source];state.status=result.incomplete||result.variantErrors?'partial':'done';state.total=result.total;state.processed=result.processed;if(result.note)state.note=result.note;
   if(result.incomplete)state.note=Catalogue.SOURCES[source].name+' kunne ikke levere hele søket. Bruk et mer presist søk eller prøv igjen.';
   if(result.variantErrors)state.note='Noen størrelser fra '+Catalogue.SOURCES[source].name+' kunne ikke hentes. Prøv søket igjen.';
  }catch(e){if(run!==Fed.run||signal.aborted)return;Fed.sources[source].status=Fed.sources[source].loaded?'partial':'error';Fed.sources[source].error=Catalogue.SOURCES[source].name+': '+(navigator.onLine?e.message:'Du er uten nett.');}
  if(run===Fed.run)paintRemote();
 }));
 if(run!==Fed.run)return;
 S.remote.status=Fed.paused?'paused':'done';S.remote.total=SOURCE_KEYS.reduce((sum,k)=>sum+Fed.sources[k].total,0);paintRemote();
};
function record(key){return Fed.variantItems.get(key)||Fed.items.get(key);}
async function showVariants(item,force=false){
 if(!item)return;const current=Fed.expanded.get(item.key);
 if(current&&!force){Fed.expanded.delete(item.key);paintRemote(true);return;}
 const queryRun=Fed.run;Fed.expanded.set(item.key,{status:'loading',items:[]});paintRemote(true);
 try{const items=(await Catalogue.variants(item,FF,searchController?.signal)).map(v=>({...v,resolved:true}));if(queryRun!==Fed.run)return;items.forEach(v=>Fed.variantItems.set(v.key,v));Fed.expanded.set(item.key,{status:'done',items});}
 catch(e){if(e.name==='AbortError')return;Fed.expanded.set(item.key,{status:'error',error:e.message,items:[]});}
 paintRemote(true);
}
saveRemote=function(v){let item=S.varer.find(x=>sameCatalogItem(x,v));if(!item){item={id:newId(),navn:v.navn,nrf:v.nrf||'',artnr:v.artnr||'',enhet:v.enhet||'stk',kilde:v.kilde,pris:'',url:v.url,brand:v.brand||'',image:v.image||'',brandLogo:v.brandLogo||'',productKind:v.productKind||'variant',favorite:false};S.varer.push(item);save('varer');}return item;};
const addBeforeFederation=addToJob;
addToJob=function(j,v){if(v.productKind==='model'&&!v.navn.endsWith('(produktserie – velg utførelse)'))v={...v,navn:v.navn+' (produktserie – velg utførelse)'};const result=addBeforeFederation(j,v);const line=j.lines.find(l=>(v.nrf&&l.nrf===v.nrf)||(!v.nrf&&l.navn===v.navn&&!l.nrf));if(line){line.artnr=v.artnr||line.artnr||'';line.kilde=v.kilde||line.kilde||'';}save(j.id);return result;};
const savedItemBeforeFederation=itemHTML;
itemHTML=function(v){const logos=(v.kilde?catalogLogo(v.kilde,'supplier'):'')+(v.brand?catalogLogo(v.brand,'brand',v.brandLogo||''):'');const html=savedItemBeforeFederation(v).replace('<div class="item-meta">','<div class="item-meta">'+logos+(v.productKind==='model'?'<span class="tag">Produktserie</span>':''));return !v.nrf&&v.artnr?html.replace('<div class="item-meta">',`<div class="item-meta"><button class="nrf supplier-number" data-act="copy-article" data-v="${esc(v.artnr)}" aria-label="Kopier varenummer ${esc(v.artnr)}">Varenr. ${esc(v.artnr)}</button>`):html;};
orderText=function(j){const lines=['Bestillingsliste'+(j.title?' – '+j.title:'')];const meta=[j.kunde,j.adresse,dateNo(j.dato)].filter(Boolean).join(' · ');if(meta)lines.push(meta);lines.push('');for(const l of j.lines){if(!l.navn&&!l.nrf&&!l.artnr)continue;const id=l.nrf?'NRF '+l.nrf:l.artnr?(l.kilde||'Grossist')+' varenr. '+l.artnr:'';lines.push([id,fmtA(num(l.ant)||0,2)+' '+l.enhet,l.navn||''].filter(Boolean).join(' – '));}return lines.join('\n');};
function hasSearchCriteria(){return S.q.trim().length>=2||FF.material||FF.type||FF.brand;}
function clearEmptyCatalogue(){searchController?.abort();Fed.run++;Fed.items.clear();Fed.expanded.clear();Fed.variantItems.clear();Fed.paused=false;resetPhotoWork();resetNeedWork();S.remote={status:'idle',query:'',items:[],total:0};paintRemote(true);}
const actionsBeforeFederation=enhancedAction;
enhancedAction=function(act,b){
 const key=b.dataset.key,item=key?record(key):null;
 if(act==='filters-clear'){FF={supplier:'all',size:'',material:'',type:'',brand:'',sort:'relevance',onlyNRF:false,vvs:false};storeFilters();if(!hasSearchCriteria())clearEmptyCatalogue();render();if(hasSearchCriteria())runSearch(S.q.trim());return true;}
 if(act==='remove-search-filter'){FF[b.dataset.key]='';storeFilters();if(!hasSearchCriteria())clearEmptyCatalogue();render();if(hasSearchCriteria())runSearch(S.q.trim());return true;}
 if(act==='select-supplier'){FF.supplier=FF.supplier===b.dataset.v?'all':b.dataset.v;storeFilters();const el=$('#filter-supplier');if(el)el.value=FF.supplier;runSearch(S.q.trim());return true;}
 if(act==='pause-search'){Fed.paused=true;searchController?.abort();for(const k of SOURCE_KEYS)if(Fed.sources[k].status==='loading')Fed.sources[k].status='paused';paintRemote();return true;}
 if(act==='resume-search'){runSearch(S.q.trim(),true);return true;}
 if(act==='catalog-variants'||act==='retry-variants'){showVariants(item,act==='retry-variants');return true;}
 if(act==='catalog-add'||act==='catalog-save'){
  if(!item)return true;
  if(needsVariant(item)){showVariants(item,true);toast('Velg konkret størrelse i listen under delen');return true;}
  const v=saveRemote(item);
  if(act==='catalog-add'){const job=ensureActive(),entry=v.productKind==='model'?{...v,navn:v.navn+' (produktserie – velg utførelse)'}:v,r=addToJob(job,entry);toast(v.productKind==='model'?'Modellen er lagt i listen. Velg konkret utførelse før bestilling.':`Lagt i «${jobTitle(job)}» · ${fmtA(r.n,2)} ${r.unit}`);}else toast('Delen er lagret i Mine varer');
  paintLibrary();paintRemote(true);return true;
 }
 if(act==='copy-article'){copyText(b.dataset.v,'Varenummeret er kopiert');return true;}
 return actionsBeforeFederation(act,b);
};
document.addEventListener('change',e=>{
 const id=e.target.id;if(!id.startsWith('filter-'))return;
 const key={supplier:'supplier',size:'size',material:'material',type:'type',brand:'brand',sort:'sort',nrf:'onlyNRF',vvs:'vvs'}[id.slice(7)];if(!key)return;
 FF[key]=e.target.type==='checkbox'?e.target.checked:e.target.value;storeFilters();refreshFilterUI();
 if(key==='sort'){paintRemote(true);return;}if(key==='onlyNRF'&&!S.q.trim()&&!FF.material&&!FF.type&&!FF.brand){paintRemote(true);return;}
 if(hasSearchCriteria())runSearch(S.q.trim());else clearEmptyCatalogue();
});
const renderBeforeCatalogue=render;
render=function(){renderBeforeCatalogue();Fed.rendered=new Set(visibleItems().map(v=>v.key));refreshFilterUI();};

/* ---------- Describe a pump requirement ---------- */
const Needs=globalThis.RorkassaNeeds;
const NL={mode:'parts',request:null,active:false,hasRun:false,details:new Map(),queue:[],queued:new Set(),inFlight:0,generation:0,autoBudget:{},includeConflicts:false,renderTimer:null};
const NEED_EXAMPLES=[
 ['Varmeanlegg','Jeg trenger en sirkulasjonspumpe til varmeanlegg som leverer 2 m³/t ved 4 m løftehøyde, 1 x 230 V.'],
 ['Liter per sekund','Jeg trenger en pumpe som leverer 0,6 l/s ved 6 m løftehøyde, 230 V.'],
 ['Med byggelengde','Sirkulasjonspumpe som leverer 1,5 m³/t ved 3 m løftehøyde, 230 V og byggelengde 180 mm.']
];
function needsSummaryHTML(req){
 if(!req?.raw)return '<p class="needs-hint">Beskriv pumpen med tall og enheter. Du kan oppgi mengde, løftehøyde, spenning, byggelengde og bruksområde.</p>';
 return `<div class="needs-interpretation"><div class="row"><b>Tolket behov</b><button class="text-button" data-act="needs-edit">Endre teksten</button></div>${req.labels.length?`<div class="needs-tags">${req.labels.map(v=>`<span>${esc(v)}</span>`).join('')}</div>`:''}${req.issues.map(v=>`<p class="needs-problem">${esc(v)}</p>`).join('')}${req.missing.map(v=>`<p class="needs-hint">Mangler: ${esc(v)}</p>`).join('')}${req.unhandled.map(v=>`<p class="needs-hint">${esc(v)}</p>`).join('')}<p class="needs-hint">${req.valid?'Søker etter '+esc(req.query)+'. Kravene sammenlignes med tilgjengelige produktdata.':'Rett beskrivelsen før du søker.'}</p></div>`;
}
function updateNeedsSummary(){const target=$('#needs-summary');if(target)target.innerHTML=needsSummaryHTML(Needs.parse(S.q));}
const viewBeforeNeeds=viewSok;
viewSok=function(){
 let html=viewBeforeNeeds();const needs=NL.mode==='needs';
 const modes=`<div class="search-modes" role="group" aria-label="Velg søkemåte"><button data-act="search-mode" data-v="parts" aria-pressed="${!needs}">${icon('search')} Delsøk</button><button data-act="search-mode" data-v="needs" aria-pressed="${needs}">${icon('info')} Behovssøk</button></div>`;
 html=html.replace('<div class="search">',modes+`<div class="search${needs?' needs-search':''}">`);
 if(!needs)return html;
 html=html.replace('Ett søk.<br>Flere leverandører.','Beskriv behovet.<br>Finn aktuelle pumper.').replace(/<p class="hero-copy">[\s\S]*?<\/p>/,'<p class="hero-copy">Skriv hva pumpen skal levere. Vi tolker tall og enheter, finner pumper og viser hvilke krav produktdataene bekrefter.</p>');
 html=html.replace(/<input id="q"[^>]*>/,`<textarea id="q" rows="3" maxlength="800" autocomplete="off" aria-label="Beskriv pumpen og ytelsen du trenger" aria-controls="remote" placeholder="Jeg trenger en pumpe som leverer 2 m³/t ved 4 m løftehøyde, 230 V.">${esc(S.q)}</textarea>`);
 html=html.replace('data-act="search-now">Søk</button>','data-act="search-now">Finn pumpeforslag</button>');
 html=html.replace(/<div class="search-examples">[\s\S]*?<\/div>/,`<div class="search-examples needs-examples"><span>Prøv en beskrivelse</span>${NEED_EXAMPLES.map(([title,example])=>`<button class="example-chip" data-act="needs-example" data-v="${esc(example)}">${esc(title)}</button>`).join('')}</div><div id="needs-summary">${needsSummaryHTML(Needs.parse(S.q))}</div><p class="needs-hint">Behovssøk er laget for pumpekrav. Delsøk finner andre deler og NRF-numre.</p>`);
 return html;
};
function technicalFor(item){return NL.details.get(item.key)?.data;}
function needsAssessment(item){return Needs.assess(item,NL.request,technicalFor(item));}
function scheduleNeedsPaint(){if(NL.renderTimer)return;NL.renderTimer=setTimeout(()=>{NL.renderTimer=null;if(NL.active&&S.view==='sok')paintRemote(true);},100);}
function supportsTechnical(item){return !needsVariant(item)&&['abkqviller','heidenreich'].includes(item.source);}
function enqueueTechnical(items,all=false){
 for(const item of items){
  if(!supportsTechnical(item)||NL.details.has(item.key)||NL.queued.has(item.key))continue;
  if(!all&&(NL.autoBudget[item.source]||0)<=0)continue;
  if(!all)NL.autoBudget[item.source]--;
  NL.queue.push({item,generation:NL.generation,signal:searchController?.signal});NL.queued.add(item.key);
 }
 pumpTechnicalQueue();
}
function pumpTechnicalQueue(){
 while(NL.inFlight<3&&NL.queue.length){
  const task=NL.queue.shift();if(task.generation!==NL.generation||task.signal?.aborted){NL.queued.delete(task.item.key);continue;}
  NL.inFlight++;NL.details.set(task.item.key,{status:'loading',generation:task.generation});scheduleNeedsPaint();
  Needs.fetchTechnical(task.item,task.signal).then(data=>{
   if(task.generation!==NL.generation||task.signal?.aborted){if(NL.details.get(task.item.key)?.generation===task.generation)NL.details.delete(task.item.key);return;}
   NL.details.set(task.item.key,{status:'done',data});
   const current=Fed.items.get(task.item.key);if(current&&data.nrf){current.nrf=data.nrf;Fed.items.set(current.key,current);}
  }).catch(e=>{if(task.generation!==NL.generation||task.signal?.aborted){if(NL.details.get(task.item.key)?.generation===task.generation)NL.details.delete(task.item.key);return;}NL.details.set(task.item.key,{status:'error',error:e.message});}).finally(()=>{
   NL.inFlight--;if(task.generation===NL.generation)NL.queued.delete(task.item.key);scheduleNeedsPaint();pumpTechnicalQueue();
  });
 }
}
function resetNeedWork(){NL.generation++;NL.queue=[];NL.queued.clear();for(const [key,v] of NL.details)if(v.status==='loading'||v.status==='error')NL.details.delete(key);}
const visibleBeforeNeeds=visibleItems;
visibleItems=function(){
 const items=visibleBeforeNeeds();if(!NL.active||!NL.request)return items;
 const filtered=items.filter(Needs.isPump).filter(v=>NL.includeConflicts||needsAssessment(v).status!=='conflict');return FF.sort==='relevance'?filtered.sort((a,b)=>needsAssessment(b).score-needsAssessment(a).score||a.navn.localeCompare(b.navn,'nb')):filtered;
};
function needsProductHTML(item){
 if(!NL.active||!NL.request)return '';
 const result=needsAssessment(item),state=NL.details.get(item.key),label=result.label;
 return `<div class="needs-product-check ${result.status}"><b class="needs-status">${icon(result.status==='documented'?'check':'info')}${esc(label)}</b>${result.checks.length?`<ul class="needs-checks">${result.checks.map(c=>`<li class="${c.state}"><span class="needs-check-icon" aria-hidden="true">${c.state==='match'?'✓':c.state==='conflict'?'×':'?'}</span><div><b>${esc(c.label)}</b><span>${esc(c.evidence)}</span></div></li>`).join('')}</ul>`:'<p class="hint">Oppgi mengde og løftehøyde for å vurdere ytelsen.</p>'}<div class="needs-data-actions">${supportsTechnical(item)?state?.status==='loading'?'<span class="hint">Henter tekniske data …</span>':state?.status==='done'?`<span class="hint">Tekniske data kontrollert for ${esc(item.kilde)} ${esc(item.nrf?'NRF '+item.nrf:'varenr. '+item.artnr)}.</span>`:`<button class="text-button" data-act="needs-technical" data-key="${esc(item.key)}">${state?.status==='error'?'Prøv tekniske data igjen':'Kontroller tekniske data'}</button>`:needsVariant(item)?'<span class="hint">Velg konkret størrelse før tekniske krav kan kontrolleres.</span>':'<span class="hint">Kontroller kravene via produktinformasjonen.</span>'}${state?.status==='error'?`<span class="needs-hint">${esc(state.error)}</span>`:''}</div></div>`;
}
const productBeforeNeeds=productHTML;
productHTML=function(item){const html=productBeforeNeeds(item);if(!NL.active)return html;const at=html.lastIndexOf('</li>');return html.slice(0,at)+needsProductHTML(item)+html.slice(at);};
const progressBeforeNeeds=progressHTML;
progressHTML=function(){
 const html=progressBeforeNeeds();if(!NL.active||!NL.request)return html;
 const pumps=[...Fed.items.values()].filter(Needs.isPump),conflicts=pumps.filter(v=>needsAssessment(v).status==='conflict').length;
 const checked=pumps.filter(v=>NL.details.get(v.key)?.status==='done').length;
 return html+`<section class="needs-results-summary"><p class="eyebrow">BEHOVSSØK · PUMPER</p><div class="needs-tags">${NL.request.labels.map(v=>`<span>${esc(v)}</span>`).join('')}</div><p>${pumps.length?fmtA(pumps.length)+' pumpeprodukter i katalogtreffene. ':'Pumpeprodukter hentes fra de valgte leverandørene. '}${checked?fmtA(checked)+' har fått tekniske detaljer kontrollert. ':''}Tilbehør vises ikke som pumpeforslag.</p><p class="needs-hint">Maksimal mengde og maksimal løftehøyde bekrefter ikke ytelsen samtidig. Driftspunktet må fremgå av pumpekurve eller nominelle data. «Må kontrolleres» betyr at vi mangler dokumentasjon.</p><div class="needs-result-actions"><label><input id="needs-show-conflicts" type="checkbox"${NL.includeConflicts?' checked':''}> Vis også dokumenterte avvik${conflicts?' ('+fmtA(conflicts)+')':''}</label>${pumps.some(v=>supportsTechnical(v)&&!NL.details.has(v.key))?'<button class="btn sm" data-act="needs-all-technical">Kontroller tekniske data for alle forslag</button>':''}${NL.inFlight||NL.queue.length?`<span class="hint">Kontrollerer ${NL.inFlight+NL.queue.length} produkter …</span>`:''}</div></section>`;
};
const remoteBeforeNeeds=remoteHTML;
remoteHTML=function(){
 if(NL.mode!=='needs'&&!NL.active)return remoteBeforeNeeds();
 if(NL.hasRun&&NL.request&&!NL.request.valid)return `<div class="catalog-intro"><h2>Beskriv pumpebehovet litt tydeligere.</h2>${NL.request.issues.map(v=>`<p>${esc(v)}</p>`).join('')}<button class="btn" data-act="needs-edit">Endre beskrivelsen</button></div>`;
 if(S.remote.status==='idle')return '<div class="catalog-intro"><div class="live-three"><i></i> BEHOVSSØK · PUMPER</div><h2>Fra beskrivelse til aktuelle produkter.</h2><p>Oppgi hva pumpen skal levere, for eksempel mengde, løftehøyde og spenning. Søket finner pumper og sammenligner tilgjengelige opplysninger med kravene.</p><p>Krav som ikke kan bekreftes, merkes «må kontrolleres». Ingen kapasitet gjettes ut fra modellnavn eller NRF-nummer.</p></div>';
 return remoteBeforeNeeds();
};
const runBeforeNeeds=runSearch;
runSearch=async function(query,resume=false){
 const auto=Needs.isRequest(query);
 if(NL.mode==='needs'||auto){
  const switching=NL.mode!=='needs';NL.mode='needs';NL.active=true;NL.hasRun=true;NL.request=Needs.parse(query);S.q=query.slice(0,800);resetNeedWork();NL.autoBudget={heidenreich:4,abkqviller:4};
  if(switching){FF={...FF,size:'',material:'',type:'',brand:'',onlyNRF:false,vvs:false};storeFilters();render();}
  updateNeedsSummary();
  if(!NL.request.valid){searchController?.abort();Fed.run++;Fed.items.clear();S.remote.status='idle';paintRemote(true);return;}
 }else{NL.active=false;NL.request=null;NL.hasRun=false;resetNeedWork();}
 return runBeforeNeeds(query,resume);
};
const batchBeforeNeeds=applyBatch;
applyBatch=function(source,batch,run){batchBeforeNeeds(source,batch,run);if(run===Fed.run&&NL.active)enqueueTechnical(batch.items.filter(Needs.isPump).sort((a,b)=>needsAssessment(b).score-needsAssessment(a).score));};
const queryBeforeNeeds=queryChanged;
queryChanged=function(value,immediate=false){
 if(NL.mode!=='needs'){if(Needs.isRequest(value)){S.q=value.slice(0,800);clearTimeout(searchTimer);searchController?.abort();Fed.run++;if(immediate)runSearch(S.q.trim());return;}return queryBeforeNeeds(value,immediate);}
 S.q=value.slice(0,800);clearTimeout(searchTimer);searchController?.abort();Fed.run++;resetNeedWork();NL.active=false;NL.hasRun=false;Fed.items.clear();S.remote.status='idle';updateNeedsSummary();paintLibrary();paintRemote(true);
 if(immediate)runSearch(S.q.trim());
};
const actionsBeforeNeeds=enhancedAction;
enhancedAction=function(act,b){
 if(act==='search-mode'){
  if(NL.mode===b.dataset.v)return true;
  NL.mode=b.dataset.v==='needs'?'needs':'parts';NL.active=false;NL.hasRun=false;NL.request=null;S.q='';clearTimeout(searchTimer);searchController?.abort();Fed.run++;resetNeedWork();Fed.items.clear();S.remote.status='idle';
  if(NL.mode==='needs'){FF={...FF,size:'',material:'',type:'',brand:'',onlyNRF:false,vvs:false};storeFilters();}
  render();$('#q')?.focus();return true;
 }
 if(act==='needs-example'){S.q=b.dataset.v.slice(0,800);$('#q').value=S.q;runSearch(S.q);$('#remote')?.scrollIntoView({behavior:'smooth',block:'start'});return true;}
 if(act==='needs-edit'){$('#q')?.focus();$('#q')?.scrollIntoView({behavior:'smooth',block:'center'});return true;}
 if(act==='needs-technical'){const item=record(b.dataset.key);if(item){NL.details.delete(item.key);enqueueTechnical([item],true);}return true;}
 if(act==='needs-all-technical'){enqueueTechnical([...Fed.items.values()].filter(Needs.isPump),true);paintRemote(true);return true;}
 return actionsBeforeNeeds(act,b);
};
document.addEventListener('change',e=>{if(e.target.id==='needs-show-conflicts'){NL.includeConflicts=e.target.checked;paintRemote(true);}});


/* Load missing photos only near the viewport, two product pages at a time. */
const PhotoUI={states:new Map(),queue:[],active:0,observer:null,observed:new WeakSet(),generation:0,controllers:new Set()};
function photoState(item){
 let state=PhotoUI.states.get(item.key);
 if(!state||state.url!==item.url){
  const images=Catalogue.imageCandidates([item.image,item.images],item.source);
  state={url:item.url,images,src:images[0]||'',failed:new Set(),status:images.length?'ready':'waiting',detail:false,queued:false,revision:0};PhotoUI.states.set(item.key,state);
 }
 return state;
}
function productPictureHTML(item){
 const state=photoState(item),label='Se større bilde av '+item.navn;
 return state.src?`<button class="product-img product-photo" data-act="catalog-image" data-key="${esc(item.key)}" aria-label="${esc(label)}"><img src="${esc(state.src)}" data-photo-key="${esc(item.key)}" alt="${esc(item.navn)}" width="160" height="160" loading="lazy" decoding="async" referrerpolicy="no-referrer"></button>`:`<div class="product-img product-photo photo-empty" data-photo-pending="${esc(item.key)}"><span>${icon('box')}<small>${state.status==='missing'?'Bilde mangler':'Henter bilde …'}</small></span>${state.status==='missing'?`<button class="photo-retry" data-act="retry-photo" data-key="${esc(item.key)}" aria-label="Prøv å hente bilde av ${esc(item.navn)}">Prøv igjen</button>`:''}</div>`;
}
function resetPhotoWork(){
 PhotoUI.generation++;PhotoUI.queue=[];PhotoUI.controllers.forEach(c=>c.abort());PhotoUI.states.clear();PhotoUI.observer?.disconnect();PhotoUI.observed=new WeakSet();
}
function enqueuePhoto(item){
 const state=photoState(item);if(state.queued||state.detail||state.src)return;
 state.queued=true;state.status='loading';PhotoUI.queue.push({item,state,generation:PhotoUI.generation});drainPhotos();
}
function drainPhotos(){
 while(PhotoUI.active<4&&PhotoUI.queue.length){
  const job=PhotoUI.queue.shift();if(job.generation!==PhotoUI.generation)continue;
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),9000);PhotoUI.controllers.add(ctl);PhotoUI.active++;
  Catalogue.productImages(job.item,ctl.signal).then(images=>{
   if(job.generation!==PhotoUI.generation)return;
   const state=job.state;state.images=Catalogue.imageCandidates([...state.images,...images],job.item.source);state.src=state.images.find(src=>!state.failed.has(src))||'';
  }).catch(()=>{}).finally(()=>{
   clearTimeout(timer);PhotoUI.controllers.delete(ctl);PhotoUI.active--;
   if(job.generation===PhotoUI.generation){job.state.queued=false;job.state.detail=true;job.state.status=job.state.src?'ready':'missing';job.state.revision++;paintRemote();}
   drainPhotos();
  });
 }
}
function observeProductPhotos(outer){
 if(!('IntersectionObserver' in window)){for(const el of [...outer.querySelectorAll('[data-photo-pending]')].slice(0,8)){const item=record(el.dataset.photoPending);if(item)enqueuePhoto(item);}return;}
 if(!PhotoUI.observer)PhotoUI.observer=new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting){PhotoUI.observer.unobserve(entry.target);const item=record(entry.target.dataset.photoPending);if(item)enqueuePhoto(item);}
 },{rootMargin:'900px 0px'});
 for(const el of outer.querySelectorAll('[data-photo-pending]'))if(!PhotoUI.observed.has(el)){PhotoUI.observed.add(el);PhotoUI.observer.observe(el);}
}
document.addEventListener('error',event=>{
 const img=event.target;if(img.matches?.('img.catalog-logo')){img.hidden=true;return;}if(!img.matches?.('img[data-photo-key]'))return;
 const item=record(img.dataset.photoKey);if(!item)return;
 const state=photoState(item);if(img.getAttribute('src')!==state.src)return;
 state.failed.add(state.src);state.src=state.images.find(src=>!state.failed.has(src))||'';state.revision++;
 if(!state.src){if(state.detail)state.status='missing';else enqueuePhoto(item);}
 paintRemote();
},true);
const actionsBeforePhotos=enhancedAction;
enhancedAction=function(act,button){
 if(act==='retry-photo'){
  const item=record(button.dataset.key);if(item){const state=photoState(item);state.detail=false;state.failed.clear();state.src=state.images[0]||'';state.status=state.src?'ready':'waiting';state.revision++;if(!state.src)enqueuePhoto(item);paintRemote();}return true;
 }
 if(act==='catalog-image'){
  const item=record(button.dataset.key);if(!item)return true;const state=photoState(item);if(!state.src)return true;
  const dialog=$('#product-image-dialog');$('#product-image-title').textContent=item.navn;$('#product-image-large').src=imgAt(state.src,1200);$('#product-image-large').alt=item.navn;$('#product-image-source').textContent='Produktbilde fra '+item.kilde+'. Bildet kan vise produktserien.';$('#product-image-link').href=item.url;$('#product-image-error').hidden=true;dialog.showModal();return true;
 }
 if(act==='close-product-image'){$('#product-image-dialog').close();return true;}
 return actionsBeforePhotos(act,button);
};
$('#product-image-large').addEventListener('error',()=>{$('#product-image-error').hidden=false;});
$('#product-image-dialog').addEventListener('close',()=>{$('#product-image-large').removeAttribute('src');});
$('#product-image-dialog').addEventListener('click',event=>{if(event.target===$('#product-image-dialog'))event.target.close();});

/* Batch paints and keep large catalogues out of the initial DOM. */
const FastUI={limit:80,signature:'',scheduled:false,timer:null,inRender:false,items:null,observer:null,observed:null};
function updateListSignature(){
 const signature=JSON.stringify([Fed.query,FF.supplier,FF.size,FF.material,FF.type,FF.brand,FF.sort,FF.onlyNRF,NL.active,NL.active?NL.request?.raw:'']);
 if(signature!==FastUI.signature){FastUI.signature=signature;FastUI.limit=80;}
}
function renderableItems(){updateListSignature();return visibleItems().slice(0,FastUI.limit);}
const uncachedVisibleItems=visibleItems;
visibleItems=function(){if(!FastUI.inRender)return uncachedVisibleItems();if(!FastUI.items)FastUI.items=uncachedVisibleItems();return FastUI.items;};
function withVisibleSnapshot(fn){
 const outer=FastUI.inRender;if(!outer){FastUI.inRender=true;FastUI.items=null;}
 try{return fn();}finally{if(!outer){FastUI.inRender=false;FastUI.items=null;}}
}
const assessmentMemo=new WeakMap();
needsAssessment=function(item){
 const data=technicalFor(item),old=assessmentMemo.get(item);
 if(old&&old.request===NL.request&&old.data===data&&old.nrf===item.nrf)return old.value;
 const value=Needs.assess(item,NL.request,data);assessmentMemo.set(item,{request:NL.request,data,nrf:item.nrf,value});return value;
};
let savedEpoch=0,savedIndex={epoch:-1,length:-1,nrf:new Set(),article:new Set(),url:new Set()};
const saveBeforeFastUI=save;
save=function(key){if(key==='varer')savedEpoch++;return saveBeforeFastUI(key);};
function isCatalogSaved(item){
 if(savedIndex.epoch!==savedEpoch||savedIndex.length!==S.varer.length){
  const nrf=new Set(),article=new Set(),url=new Set();
  for(const v of S.varer){if(v.nrf)nrf.add(v.nrf);if(v.artnr)article.add(v.kilde+'\n'+v.artnr);if(v.url)url.add(v.url);}
  savedIndex={epoch:savedEpoch,length:S.varer.length,nrf,article,url};
 }
 return item.nrf?savedIndex.nrf.has(item.nrf):item.artnr?savedIndex.article.has(item.kilde+'\n'+item.artnr):savedIndex.url.has(item.url);
}
const rowMemo=new WeakMap();
function rowMarkup(item){
 const saved=isCatalogSaved(item),expanded=Fed.expanded.get(item.key),technical=NL.details.get(item.key),prior=rowMemo.get(item),photo=[photoState(item).revision,...(expanded?.items||[]).map(v=>photoState(v).revision)].join(',');
 if(prior&&prior.photo===photo&&prior.saved===saved&&prior.expanded===expanded&&prior.technical===technical&&prior.request===NL.request&&prior.active===NL.active&&prior.size===FF.size&&prior.include===NL.includeConflicts&&prior.nrf===item.nrf)return prior.html;
 const html=productHTML(item);rowMemo.set(item,{photo,saved,expanded,technical,request:NL.request,active:NL.active,size:FF.size,include:NL.includeConflicts,nrf:item.nrf,html});return html;
}
const previousBrands=brands;let brandMemo={run:-1,size:-1,selected:'',value:[]};
brands=function(){if(brandMemo.run===Fed.run&&brandMemo.size===Fed.items.size&&brandMemo.selected===FF.brand)return brandMemo.value;const value=previousBrands();brandMemo={run:Fed.run,size:Fed.items.size,selected:FF.brand,value};return value;};
function replaceIfChanged(element,html){if(element&&element._catalogHTML!==html){element.innerHTML=html;element._catalogHTML=html;}}
function observeMore(target,hasMore){
 if(FastUI.observed===target&&FastUI.observer&&hasMore){FastUI.observer.unobserve(target);FastUI.observer.observe(target);return;}
 FastUI.observer?.disconnect();FastUI.observed=target;
 if(!target||!hasMore||!('IntersectionObserver' in window))return;
 FastUI.observer=new IntersectionObserver(entries=>{
  if(entries.some(e=>e.isIntersecting)&&FastUI.limit<visibleItems().length){FastUI.limit+=80;paintRemote();}
 },{rootMargin:'900px 0px'});
 FastUI.observer.observe(target);
}
function moreHTML(shown,total){return shown<total?`<p>${fmtA(total)} treff er tilgjengelige. Flere vises automatisk mens du ruller.</p><button class="btn sm" data-act="catalog-show-more">Vis flere i listen</button><span class="hint">Viser ${fmtA(shown)} av ${fmtA(total)} hentede treff</span>`:'';}
/* 9.9.65: Mens fingeren ligger på et kort, venter listen med å bytte ut kort (nye treff fra neste grossist).
   Da går trykket aldri tapt. Etterpå tegnes listen straks. Maks 1,5 s venting. */
const PressHold={on:false,since:0,held:false};
try{
 document.addEventListener('pointerdown',e=>{try{if(e.target&&e.target.closest&&e.target.closest('#catalog-products')){PressHold.on=true;PressHold.since=Date.now();}}catch(x){}},true);
 const release=()=>{if(!PressHold.on)return;PressHold.on=false;if(PressHold.held){PressHold.held=false;setTimeout(()=>{try{paintRemote();}catch(x){}},120);}};
 document.addEventListener('pointerup',release,true);document.addEventListener('pointercancel',release,true);
}catch(e){}
function flushRemotePaint(){
 FastUI.scheduled=false;const outer=$('#remote');if(!outer)return;
 if(PressHold.on&&Date.now()-PressHold.since<1500){PressHold.held=true;setTimeout(()=>{if(PressHold.held&&Date.now()-PressHold.since>=1500){PressHold.on=false;PressHold.held=false;try{paintRemote();}catch(x){}}},1600);return;}
 withVisibleSnapshot(()=>{
  updateListSignature();
  if(S.remote.status==='idle'||standalone){replaceIfChanged(outer,remoteHTML());Fed.rendered.clear();observeMore(null,false);return;}
  let list=$('#catalog-products');
  if(!list){outer.innerHTML=remoteHTML();outer._catalogHTML=null;list=$('#catalog-products');}
  if(!list)return;
  replaceIfChanged($('#catalog-source-status'),sourceStatusHTML());replaceIfChanged($('#catalog-progress'),progressHTML());
  const items=visibleItems(),shown=items.slice(0,FastUI.limit),wanted=new Set(shown.map(v=>v.key));
  const nodes=new Map([...list.children].filter(n=>n.dataset.productKey).map(n=>[n.dataset.productKey,n]));
  const focused=document.activeElement,card=focused?.closest?.('[data-product-key]');
  const focus=card&&list.contains(card)?{card:card.dataset.productKey,act:focused.dataset.act,key:focused.dataset.key,v:focused.dataset.v}:null;
  const template=document.createElement('template');let cursor=list.firstElementChild;
  for(const item of shown){
   let node=nodes.get(item.key);const html=rowMarkup(item);
   if(!node||node._catalogHTML!==html){
    template.innerHTML=html;const fresh=template.content.firstElementChild;fresh._catalogHTML=html;
    if(node){if(cursor===node)cursor=fresh;node.replaceWith(fresh);}node=fresh;
   }
   if(node!==cursor)list.insertBefore(node,cursor);
   cursor=node.nextElementSibling;
  }
  for(const [key,node] of nodes)if(!wanted.has(key))node.remove();
  Fed.rendered=wanted;
  if(focus&&document.activeElement!==focused){
   const row=[...list.children].find(n=>n.dataset.productKey===focus.card);
   const button=row&&[...row.querySelectorAll('[data-act]')].find(b=>b.dataset.act===focus.act&&b.dataset.key===focus.key&&b.dataset.v===focus.v);
   button?.focus({preventScroll:true});
  }
  const more=$('#catalog-more'),moreFocused=more?.contains(document.activeElement);replaceIfChanged(more,moreHTML(shown.length,items.length));if(moreFocused){const next=shown.find(v=>!nodes.has(v.key)),row=next&&[...list.children].find(n=>n.dataset.productKey===next.key);if(row){row.tabIndex=-1;row.focus({preventScroll:true});}else more?.querySelector('button')?.focus({preventScroll:true});}
  if(more){more.hidden=shown.length>=items.length;observeMore(more,shown.length<items.length);}
  replaceIfChanged($('#catalog-empty'),emptyCatalogHTML());outer.setAttribute('aria-busy',String(isLoading()));refreshFilterUI();
  observeProductPhotos(outer);if(!isLoading())S.remote.items=[...Fed.items.values()];
 });
}
paintRemote=function(){
 if(FastUI.scheduled||!$('#remote'))return;FastUI.scheduled=true;
 if(document.hidden)setTimeout(flushRemotePaint,50);else requestAnimationFrame(flushRemotePaint);
};
const renderBeforeFastUI=render;
render=function(){const result=withVisibleSnapshot(()=>renderBeforeFastUI());observeMore(null,false);if(S.view==='sok'&&S.remote.status!=='idle')paintRemote();if(S.view==='handbok')globalThis.RorkassaHandbook.mount();return result;};
const runBeforeFastUI=runSearch;
runSearch=function(query,resume=false){if(!resume){resetPhotoWork();FastUI.limit=80;FastUI.signature='';}return runBeforeFastUI(query,resume);};
const actionBeforeFastUI=enhancedAction;
enhancedAction=function(act,b){
 if(act==='catalog-show-more'){FastUI.limit+=80;paintRemote();return true;}
 if(act==='refresh-catalog'){
  const query=S.q.trim();searchController?.abort();const run=++Fed.run;
  Promise.resolve(Catalogue.clearCaches?.()).then(()=>{if(run===Fed.run)runSearch(query);});return true;
 }
 return actionBeforeFastUI(act,b);
};


function browseCatalogue(query='',brand=''){
 NL.mode='parts';NL.active=false;NL.request=null;S.q=String(query).slice(0,100);FF={supplier:'all',size:'',material:'',type:'',brand,sort:'relevance',onlyNRF:false,vvs:false};storeFilters();if(location.hash!=='#sok')location.hash='sok';go('sok');runSearch(S.q);
}
document.addEventListener('rorkassa:navigate-search',event=>{if(typeof event.detail?.query==='string'&&event.detail.query.trim())browseCatalogue(event.detail.query);});
const actionsBeforeBrandBrowse=enhancedAction;
enhancedAction=function(act,b){if(act==='brand-browse'){const brand=b.dataset.brand;if((globalThis.RorkassaBrands||[]).includes(brand))browseCatalogue('',brand);return true;}return actionsBeforeBrandBrowse(act,b);};

/* Torbjørn and Magnus keep the plumbing jokes in one small corner. */
const crewJokes=[
 'Ikke noe press. Bare presskoblinger.',
 'Torbjørn fant delen. Magnus fant kaffekoppen.',
 'Magnus har kontroll. Torbjørn har rørtang.',
 'Vi er ikke vanskelige. Bare litt rør i hodet.',
 'God flyt i rørene. Litt dårligere flyt i vitsene.'
];
let crewJokeIndex=0;
const actionsBeforeCrew=enhancedAction;
enhancedAction=function(act,b){
 if(act==='crew-joke'){
  toast(crewJokes[crewJokeIndex++%crewJokes.length]);
  return true;
 }
 return actionsBeforeCrew(act,b);
};

/* ---------- Bygg sammen: put parts together in 2D and 3D, check the connections, collect a material list ---------- */
const Assembly=globalThis.RorkassaAssembly;
Object.assign(I,{cube:'<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12 4 7.5"/>'});
if(Assembly){
 VIEWS.push('bygg');
 Assembly.connect({
  toast,
  copy:(text,ok)=>copyText(text,ok),
  search:query=>browseCatalogue(query),
  refresh:()=>render(),
  activeJobName:()=>{const j=S.jobs[S.activeJob];return j?jobTitle(j):'';},
  addLines(lines){
   const j=ensureActive();
   for(const l of lines){
    const ant=Math.max(0,Number(l.ant)||0);if(!ant)continue;
    const ex=j.lines.find(x=>(l.nrf&&x.nrf===l.nrf)||(!l.nrf&&l.artnr&&x.artnr===l.artnr&&(x.kilde||'')===(l.kilde||''))||(!l.nrf&&!l.artnr&&!x.nrf&&!x.artnr&&x.navn===l.navn));
    if(ex)ex.ant=toField((num(ex.ant)||0)+ant);
    else j.lines.push({id:newId(),nrf:l.nrf||'',artnr:l.artnr||'',kilde:l.kilde||'',navn:l.navn||'',ant:toField(ant),enhet:l.enhet||'stk',innpris:'',paslag:S.settings.paslag||''});
   }
   touch(j);save(j.id);updateShell();return jobTitle(j);
  }
 });
 const renderBeforeAssembly=render;
 render=function(){
  if(S.view!=='bygg'){Assembly.unmount();return renderBeforeAssembly();}
  S.renderPending=false;$('#view').innerHTML=Assembly.html();
  $$('.tabs a').forEach(a=>a.setAttribute('aria-current',a.dataset.v===S.view?'page':'false'));
  updateShell();$('#page-context').textContent='Bygg sammen';Assembly.mount();
 };
 const searchViewBeforeAssembly=viewSok;
 viewSok=function(){const html=searchViewBeforeAssembly(),banner=Assembly.pendingHTML();return banner?html.replace('<div class="hero-grid">',banner+'<div class="hero-grid">'):html;};
 const toolsBeforeAssembly=toolsHTML;
 toolsHTML=function(){return toolsBeforeAssembly()+`<a class="mini-note asm-teaser" href="#bygg">${icon('cube')}<b>Bygg sammen før du kjøper.</b><p>Sett delene sammen i 2D og 3D, se om tilkoblingene passer og få materiallisten.</p></a>`;};
 const buildButton=(key,name)=>`<button class="btn sm asm-build" data-act="assembly-add" data-key="${esc(key)}" title="Bygg sammen med andre deler" aria-label="Bygg sammen: ${esc(name)}">${icon('cube')} Bygg</button>`;
 const productBeforeAssembly=productHTML;
 productHTML=function(v){return productBeforeAssembly(v).replace('<div class="product-actions">','<div class="product-actions">'+buildButton(v.key,v.navn));};
 const variantsBeforeAssembly=variantsHTML;
 variantsHTML=function(parent,state){return variantsBeforeAssembly(parent,state).replace(/<div class="actions"><button class="icon-only" data-act="catalog-save" data-key="([^"]+)" aria-label="Lagre ([^"]*)">/g,(m,key,name)=>'<div class="actions">'+buildButton(key.replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>'),name.replace(/&amp;/g,'&'))+m.slice('<div class="actions">'.length));};
 const actionsBeforeAssembly=enhancedAction;
 enhancedAction=function(act,b){
  if(act==='assembly-add'){
   const item=record(b.dataset.key);if(!item)return true;
   if(needsVariant(item)){showVariants(item,true);toast('Velg konkret størrelse først, så kan delen bygges sammen');return true;}
   const r=Assembly.addFromCatalogue(item);toast(r.message);if(r.attached)location.hash='bygg';return true;
  }
  return actionsBeforeAssembly(act,b);
 };
}

/* ---------- Størrelse på varekortet: ett kort per produkt, en knapp per størrelse ---------- */
const SizePick={family:new Map(),variant:new Map(),listAll:new Set(),labels:new WeakMap(),fam:new Map(),last:null,lastOut:null};
const FRAC={'1/8':'⅛','1/4':'¼','3/8':'⅜','1/2':'½','5/8':'⅝','3/4':'¾','7/8':'⅞'};
const sizeNorm=t=>String(t||'').replace(/(\d)\s*([½¼¾⅜⅛⅝⅞])/g,'$1 $2').replace(/[½¼¾⅜⅛⅝⅞]/g,c=>({'½':'1/2','¼':'1/4','¾':'3/4','⅜':'3/8','⅛':'1/8','⅝':'5/8','⅞':'7/8'}[c])).replace(/⁄/g,'/').replace(/[″”“]/g,'"').replace(/×/g,'x');
const inchTxt=v=>String(v).trim().replace(/(\d)\s+(\d\/\d+)/,'$1$2').replace(/\d\/\d+/,f=>FRAC[f]||f);
const SIZE_PATTERNS=[
 [/(\d{1,4}(?:[.,]\d+)?(?:\s*x\s*\d{1,4}(?:[.,]\d+)?){0,3})\s*mm\b/i,m=>m[1].replace(/\s*x\s*/gi,' × ').replace(/\./g,',')+' mm'],
 [/\bDN\s?(\d{1,4})(?:\s*[x\/]\s*(\d{1,4}))?\b/i,m=>'DN '+m[1]+(m[2]?' × '+m[2]:'')],
 [/\b(Rp|Rc|R|G)\s?((?:\d\s)?\d\/\d{1,2}|\d)(?![\d\/.,])/,m=>m[1]+inchTxt(m[2])+'″'],
 [/(?:^|[^\d\/.,])((?:\d\s)?\d\/\d{1,2}|\d{1,2})\s*(?:"|tommer|tom\b)/i,m=>inchTxt(m[1])+'″'],
 [/\b(\d{1,3})\s*x\s*(\d(?:[.,]\d{1,2})?)\b/i,m=>m[1]+' × '+m[2].replace('.',',')+' mm']
];
function sizeLabelOf(item){
 if(SizePick.labels.has(item))return SizePick.labels.get(item);
 let label='';
 const attrs=(item.attributes||[]).filter(a=>a&&a.value&&/dimensjon|diameter|rørdia|størrelse|tilkobling|gjenge|^dn\b|nominell|^size/i.test(a.name||'')&&!/lengde|vekt|tykkelse|trykk|^pn\b/i.test(a.name||''));
 if(attrs.length)label=attrs.slice(0,2).map(a=>{let v=String(a.value).trim();if(a.unit&&!v.toLowerCase().endsWith(String(a.unit).toLowerCase()))v+=' '+a.unit;if(/^dn$/i.test(a.name||'')&&/^\d+$/.test(v))v='DN '+v;const t=sizeNorm(v).trim(),m=t.match(/^(?:(Rp|Rc|R|G)\s?)?((?:\d\s)?\d\/\d+|\d{1,2})\s*("|tommer|tomme|tom)$/i)||(/\d\/\d/.test(t)?t.match(/^(?:(Rp|Rc|R|G)\s?)?((?:\d\s)?\d\/\d+)\s*"?$/i):null);return m?(m[1]||'')+inchTxt(m[2])+'″':v;}).join(' / ');
 if(!label){const t=sizeNorm(item.navn);for(const [re,fmt] of SIZE_PATTERNS){const m=t.match(re);if(m){label=fmt(m);break;}}}
 label=label.replace(/\s+/g,' ').trim().slice(0,26);SizePick.labels.set(item,label);return label;
}
function sizeSortValue(label){const t=sizeNorm(label);if(/″/.test(label)){const m=t.match(/(?:(\d+)\s*)?(\d)\/(\d+)/);if(m)return ((+m[1]||0)+(+m[2])/(+m[3]))*25.4;const n=t.match(/\d+(?:[.,]\d+)?/);return n?parseFloat(n[0].replace(',','.'))*25.4:1e6;}const n=t.match(/\d+(?:[.,]\d+)?/);return n?parseFloat(n[0].replace(',','.')):1e6;}
function firstMM(label){if(!label||/″/.test(label))return null;const n=String(label).replace(/^DN\s*/,'').match(/\d+(?:[.,]\d+)?/);return /mm|^DN/.test(label)&&n?parseFloat(n[0].replace(',','.')):null;}
function nameKey(name){let t=sizeNorm(name);for(const [re] of SIZE_PATTERNS)t=t.replace(new RegExp(re.source,re.flags.includes('g')?re.flags:re.flags+'g'),' ');return t.toLowerCase().replace(/[·,;–\-()\[\]]+/g,' ').replace(/\s+/g,' ').trim();}
function familyKey(v){if(needsVariant(v)||v.hasVariants||v.productKind==='series'||v.productKind==='model'||!sizeLabelOf(v))return '';const base=nameKey(v.navn);return base.length<3?'':v.source+'|'+String(v.brand||'').toLowerCase()+'|'+base;}
function sizeHints(){const out=[];const ps=Assembly?.pendingSize?.();if(ps&&ps.d)out.push(ps.d);for(const m of String(Fed.query||S.q||'').matchAll(/(?:^|\D)(\d{1,3})(?![\d.,])/g))out.push(+m[1]);return out;}
function hintPick(items){for(const h of sizeHints()){const hit=items.filter(v=>firstMM(sizeLabelOf(v))===h);if(hit.length===1)return hit[0];}return null;}
function collapseFamilies(list){
 if(list===SizePick.last)return SizePick.lastOut;
 const groups=new Map();for(const v of list){const k=familyKey(v);if(!k)continue;let g=groups.get(k);if(!g)groups.set(k,g=[]);g.push(v);}
 const fam=new Map();
 for(const [key,members] of groups){if(members.length<2)continue;const count=new Map();for(const m of members){const l=sizeLabelOf(m);count.set(l,(count.get(l)||0)+1);}
  const uniq=members.filter(m=>count.get(sizeLabelOf(m))===1);if(uniq.length<2)continue;
  const f={key,first:uniq[0],members:uniq.slice().sort((a,b)=>sizeSortValue(sizeLabelOf(a))-sizeSortValue(sizeLabelOf(b)))};for(const m of uniq)fam.set(m.key,f);}
 const out=[],done=new Set();
 for(const v of list){const f=fam.get(v.key);if(!f){out.push(v);continue;}if(done.has(f.key))continue;done.add(f.key);const picked=f.members.find(m=>m.key===SizePick.family.get(f.key))||hintPick(f.members)||f.first;f.current=picked;out.push(picked);}
 SizePick.fam=fam;SizePick.last=list;SizePick.lastOut=out;return out;
}
function sizeChipsHTML(members,current,act,extra){return `<div class="size-chips">${members.map(m=>`<button class="size-chip" data-act="${act}" data-key="${esc(m.key)}"${extra} aria-pressed="${!!current&&m.key===current.key}">${esc(sizeLabelOf(m))}</button>`).join('')}</div>`;}
const visibleBeforeSizes=visibleItems;
visibleItems=function(){return collapseFamilies(visibleBeforeSizes());};
const rowBeforeSizes=rowMarkup;
rowMarkup=function(item){
 const html=rowBeforeSizes(item),f=SizePick.fam.get(item.key);if(!f)return html;
 return html.replace(/<\/li>$/,`<div class="size-picker" role="group" aria-label="Velg størrelse"><span class="size-picker-label">Størrelse <b>${f.members.length}</b></span>${sizeChipsHTML(f.members,item,'pick-size',` data-family="${esc(f.key)}"`)}</div></li>`);
};
const variantsBeforeSizes=variantsHTML;
variantsHTML=function(parent,state){
 if(state.status!=='done')return variantsBeforeSizes(parent,state);
 const items=state.items.filter(v=>Catalogue.dimensionMatch(v,FF.size)&&(!NL.active||NL.includeConflicts||needsAssessment(v).status!=='conflict'));
 const labels=items.map(sizeLabelOf),usable=items.length>1&&labels.every(Boolean)&&new Set(labels).size===labels.length;
 if(!usable)return variantsBeforeSizes(parent,state);
 const pk=` data-parent="${esc(parent.key)}"`;
 if(SizePick.listAll.has(parent.key))return variantsBeforeSizes(parent,state).replace(/<\/div>$/,`<button class="text-button size-toggle" data-act="variant-list" data-v="chips"${pk}>Vis som størrelsesknapper</button></div>`);
 const sorted=items.slice().sort((a,b)=>sizeSortValue(sizeLabelOf(a))-sizeSortValue(sizeLabelOf(b)));
 const pick=items.find(v=>v.key===SizePick.variant.get(parent.key))||hintPick(items);
 const chips=`<p class="eyebrow">VELG STØRRELSE · ${items.length}</p>${sizeChipsHTML(sorted,pick,'pick-variant',pk)}`,toggle=`<button class="text-button size-toggle" data-act="variant-list" data-v="all"${pk}>Vis alle som liste</button>`;
 if(!pick)return `<div class="variant-panel">${chips}<p class="hint">Trykk på størrelsen du trenger. Da vises nummeret og knappene for akkurat den varen.</p>${toggle}</div>`;
 return variantsBeforeSizes(parent,{...state,items:[pick]}).replace('<p class="eyebrow">VELG KONKRET STØRRELSE</p>',chips).replace(/<\/div>$/,toggle+'</div>');
};
function refreshExpanded(parentKey){const st=Fed.expanded.get(parentKey);if(st)Fed.expanded.set(parentKey,{...st});}
function focusChip(act,key){setTimeout(()=>{const el=[...document.querySelectorAll(`[data-act="${act}"]`)].find(x=>x.dataset.key===key);el?.focus({preventScroll:true});},80);}
const actionsBeforeSizes=enhancedAction;
enhancedAction=function(act,b){
 if(act==='pick-size'){SizePick.family.set(b.dataset.family,b.dataset.key);SizePick.last=null;paintRemote();focusChip('pick-size',b.dataset.key);return true;}
 if(act==='pick-variant'){SizePick.variant.set(b.dataset.parent,b.dataset.key);refreshExpanded(b.dataset.parent);paintRemote();focusChip('pick-variant',b.dataset.key);return true;}
 if(act==='variant-list'){if(b.dataset.v==='all')SizePick.listAll.add(b.dataset.parent);else SizePick.listAll.delete(b.dataset.parent);refreshExpanded(b.dataset.parent);paintRemote();return true;}
 return actionsBeforeSizes(act,b);
};
const runBeforeSizes=runSearch;
runSearch=function(query,resume=false){if(!resume){SizePick.family.clear();SizePick.variant.clear();SizePick.listAll.clear();SizePick.last=null;}return runBeforeSizes(query,resume);};

/* ---------- Flere verktøy: bøying, utstyr, gulvvarme, ekspansjonskar, effekt og gjenger ---------- */
const NEW_TOOLS=[['boy','Bøying'],['utst','Utstyr'],['gulv','Gulvvarme'],['eksp','Ekspansjon'],['eff','Effekt'],['gj','Gjenger']];
CALCS.splice(2,0,...NEW_TOOLS);
Object.assign(CALC_DEF,{
 boy:{mode:'en',mat:'kobber',d:'15',R:'',ang:'90',ref:'senter',a:'300',b:'250',f:'150',w:'200',adj:''},
 utst:{cc:'160',rows:[{t:'dusj',x:'400',cc:''},{t:'servant',x:'1300',cc:''},{t:'wc',x:'2100',cc:''}]},
 gulv:{area:'12',cc:'200',tilf:'3',max:'',dim:'17'},
 eksp:{V:'200',t:'70',h:'6',psv:'3'},
 eff:{mode:'p',q:'0,2',qu:'ls',dt:'10',p:'5',p50:'1000',tf:'55',tr:'45',ti:'20',n:'1,33'},
 gj:{q:''}
});
for(const [k] of NEW_TOOLS)if(!S.calc[k])S.calc[k]=clone(CALC_DEF[k]);
Object.assign(I,{
 boy:'<path d="M4 20V13a7 7 0 0 1 7-7h9"/><path d="M8 20v-7a3 3 0 0 1 3-3h9"/>',
 utst:'<path d="M5 4h14v4H5zM8 8v3a4 4 0 0 0 8 0V8M12 15v5M9 20h6"/>',
 gulv:'<path d="M3 20h18M5 16c3 0 3-3 6-3s3 3 6 3M5 11c3 0 3-3 6-3s3 3 6 3"/>',
 eksp:'<circle cx="12" cy="11" r="7"/><path d="M12 18v3M8 21h8M5 11h14"/>',
 eff:'<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
 gj:'<path d="M7 4v16M17 4v16M7 7l10 2M7 11l10 2M7 15l10 2"/>'
});
Object.assign(TOOL_INFO,{
 boy:['Bøying','Kapplengde og merker for bend','T = R × tan(v / 2)\nBue = π × R × v / 180\nKapplengde = A + B − (2T − bue)'],
 utst:['Utstyr','Veggbokser og vannmengde','1 LU = 0,1 l/s (NS-EN 806-3)\nl/t = l/s × 3600'],
 gulv:['Gulvvarme','Sløyfer og rørlengde','Rør i gulvet = areal ÷ c/c\nSløyfe = gulvrør + 2 × tilførsel'],
 eksp:['Ekspansjonskar','Minste karvolum','Vn = (Ve + Vwr) × (Pe + 1) ÷ (Pe − P0)'],
 eff:['Effekt','kW, vannmengde og ΔT','P = q × 4,18 × ΔT\nP = P50 × (ΔT / 49,8)ⁿ'],
 gj:['Gjenger','Tommer, DN og mm','Gjengestigning = 25,4 ÷ gjenger per tomme']
});
const TOOL_SOURCES={
 boy:[['Viega · Profipress bruksanvisning (kaldbøying av kobber, radius minst 3,5 × d)','https://web-catalog.viega.com/en_GB/html/Mounting/Piping-technology/Profipress/e0311a2c727798b5ac1140951424f46a_19_en_GB/e0311a2c727798b5ac1140951424f46a_19_en_GB.html'],['Uponor · Teknisk informasjon PEX (bøyeradius)','https://brandportal.uponor.com/m/7aaace5028322435/original/TI-PEX-piping-systems-NO-1119837-v1.pdf'],['Uponor · Teknisk informasjon komposittrør (bøying)','https://brandportal.uponor.com/m/7cd1df4973815bd7/original/TI-MLC-tap-water-heating-NO-1120240.pdf'],['Mueller/Wednesbury · bøyefjær opp til 22 mm','https://www.wednesburytube.com/downloads/UK/BlackLabel-v3.pdf']],
 utst:[['NS-EN 806-3, tabell 2 (belastningsenheter)','https://cdn.standards.iteh.ai/samples/6923/4e8830667c884db49575919ffa3613d7/SIST-EN-806-3-2006.pdf']],
 gulv:[],
 eksp:[['Armatec · Kunnskapsguide trykkholding (NS-EN 12828)','https://armatec.com/globalassets/armatec-no/kunnskapsguide_trykkholding_ekspansioni.pdf']],
 eff:[['Engineering ToolBox · radiatoreffekt og eksponent n','https://www.engineeringtoolbox.com/heat-emission-radiators-d_272.html']],
 gj:[['ISO 228-1 og EN 10226-1 (gjenger) · EN 10255 (stålrør)','']]
};
const TOOL_TEXT={
 boy:'Regn ut kapplengden og hvor du merker røret før du bøyer. Målene er senterlinjemål med bøyeradiusen du oppgir. Bøyemaskinens egen merking varierer, så gjør en prøvebøy og legg inn avviket.',
 utst:'Legg inn tappestedene. Du får antall veggbokser, plassering langs veggen og summen av vannmengdene etter belastningsenhetene i NS-EN 806-3.',
 gulv:'Rørlengden i gulvet er arealet delt på c/c. Hver sløyfe får i tillegg tur og retur til fordeleren. Maks sløyfelengde og c/c skal komme fra systemleverandørens dimensjonering.',
 eksp:'Minste volum for lukket membrankar i varmeanlegg med vann, etter metoden i NS-EN 12828 slik Armatec beskriver den. Velg nærmeste større kar.',
 eff:'Effekt i vannbåren varme: vannmengde ganger varmekapasitet ganger temperaturforskjell. Radiatoreffekt regnes om fra 75/65/20 med eksponenten n fra produsenten.',
 gj:'Finn riktig tommemål fra DN eller fra den utvendige diameteren du måler på gjengen.'
};
const svgWrap=(w,h,inner,label)=>`<svg class="diag tool-diag" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">${inner}</svg>`;

/* ---- Bøying ---- */
const BEND_MAT={kobber:{name:'Kobber',min:d=>3.5*d,minTxt:'3,5 × d (Viega, kaldbøying 12–28 mm)'},pex:{name:'PEX',min:d=>8*d,minTxt:'8 × d fritt, 5 × d med bøyeholder (Uponor)'},kompositt:{name:'Komposittrør',min:null,minTxt:'se produsentens tabell for røret'},annet:{name:'Annet rør',min:null,minTxt:'se produsentens anvisning'}};
function bendNeeds(mat){
 const L={
  kobber:['Bøyemaskin eller bøyetang med bøyeform for riktig rørdimensjon','Innvendig eller utvendig bøyefjær i riktig størrelse (vanlig opp til 22 mm)','Målebånd, tusj og vinkelmåler','Rørkutter og avgrader','Kontroller at røret er egnet for bøying (hardhet står på røret og i produsentens data)'],
  pex:['Bøyeholder (bendbøyle) for faste bend','Målebånd og tusj','Rørkutter for PEX','Ikke bøy strammere enn 8 × d fritt, eller 5 × d med bøyeholder'],
  kompositt:['Innvendig eller utvendig bøyefjær, eller bøyeverktøy for røret','Målebånd og tusj','Rørkutter og kalibreringsverktøy','Ikke bruk åpen flamme, og ikke bøy flere ganger på samme sted (Uponor)'],
  annet:['Bøyeverktøy som produsenten godkjenner for røret','Målebånd, tusj og vinkelmåler']};
 return L[mat]||L.annet;
}
function bendGeom(s){
 const d=num(s.d),Rin=num(s.R),mat=BEND_MAT[s.mat]||BEND_MAT.annet,Rmin=mat.min&&d>0?mat.min(d):null,R=Rin>0?Rin:Rmin;
 if(!(d>0))return {err:'Fyll inn utvendig diameter.'};
 if(!(R>0))return {err:'Fyll inn bøyeradius. Bruk radiusen på bøyeformen eller produsentens tabell.'};
 const warn=[];if(Rmin&&R<Rmin-0.05)warn.push(`Radius ${fmtA(R,1)} mm er mindre enn ${fmtA(Rmin,1)} mm (${mat.minTxt}).`);
 if(s.mat==='kobber'&&d>28)warn.push('Viega oppgir kaldbøying av kobber for 12–28 mm. Større rør: følg produsentens anvisning.');
 const adj=num(s.adj)||0,ref=s.ref||'senter',off=ref==='ut'?-d/2:ref==='inn'?d/2:0;
 const tan=(deg)=>R*Math.tan(deg*Math.PI/360),arc=deg=>Math.PI*R*deg/180;
 let segs=[],marks=[],cut=0,info=[],legs={};
 if(s.mode==='en'){
  const ang=num(s.ang);if(!(ang>0&&ang<180))return {err:'Vinkelen må være mellom 0 og 180°.'};
  const useRef=Math.abs(ang-90)<1e-6?off:0,A=num(s.a),B=num(s.b);if(!(A>0)||!(B>0))return {err:'Fyll inn ben A og ben B.'};
  const Ac=A+useRef,Bc=B+useRef,T=tan(ang),bue=arc(ang);
  if(Ac<T||Bc<T)return {err:`Benene er for korte for denne radiusen. Hvert ben må være minst ${fmtA(T-useRef,1)} mm.`};
  segs=[{L:Ac-T,tag:'A'},{a:ang},{L:Bc-T,tag:'B'}];cut=Ac+Bc-(2*T-bue);
  marks=[['Start på bendet',Ac-T],['Slutt på bendet',Ac-T+bue]];info=[`T (tangent): ${fmtA(T,1)} mm`,`Bue: ${fmtA(bue,1)} mm`,`Spart lengde (2T − bue): ${fmtA(2*T-bue,1)} mm`];
  legs={A:`${fmtA(A,0)} mm`,B:`${fmtA(B,0)} mm`};
 }else if(s.mode==='etasje'){
  const ang=num(s.ang),F=num(s.f),A=num(s.a),B=num(s.b);if(!(ang>0&&ang<=90))return {err:'Velg en vinkel mellom 0 og 90°.'};if(!(F>0)||!(A>0)||!(B>0))return {err:'Fyll inn forskyvning F, ben A og ben B.'};
  const T=tan(ang),bue=arc(ang),Sk=F/Math.sin(ang*Math.PI/180),Lr=F/Math.tan(ang*Math.PI/180),mid=Sk-2*T;
  if(mid<0)return {err:`Bendene overlapper. Med radius ${fmtA(R,0)} mm må forskyvningen være minst ${fmtA(2*T*Math.sin(ang*Math.PI/180),0)} mm ved ${fmtA(ang,1)}°. Velg mindre vinkel eller større forskyvning.`};
  if(A<T||B<T)return {err:`Ben A og B må være minst ${fmtA(T,1)} mm med denne radiusen.`};
  segs=[{L:A-T,tag:'A'},{a:ang},{L:mid,tag:'S'},{a:-ang},{L:B-T,tag:'B'}];cut=A+Sk+B-2*(2*T-bue);
  const m1=A-T;marks=[['Start bend 1',m1],['Slutt bend 1',m1+bue],['Start bend 2',m1+bue+mid],['Slutt bend 2',m1+2*bue+mid]];
  info=[`Skrålengde S senter–senter: ${fmtA(Sk,1)} mm`,`Lengde langs løpet L: ${fmtA(Lr,1)} mm`,`Rett stykke mellom bendene: ${fmtA(mid,1)} mm`,`T: ${fmtA(T,1)} mm · bue: ${fmtA(bue,1)} mm`];
  legs={A:`${fmtA(A,0)} mm`,B:`${fmtA(B,0)} mm`,F:`${fmtA(F,0)} mm`};
 }else{
  const W=num(s.w),A=num(s.a),B=num(s.b);if(!(W>0)||!(A>0)||!(B>0))return {err:'Fyll inn bredde W, ben A og ben B.'};
  const Wc=W+2*off,Ac=A+off,Bc=B+off,T=R,bue=arc(90),mid=Wc-2*R;
  if(mid<-0.01)return {err:`Bredden er for liten. Senter–senter må være minst 2 × R = ${fmtA(2*R,0)} mm.`};
  if(Ac<R||Bc<R)return {err:`Ben A og B må være minst ${fmtA(R-off,1)} mm med denne radiusen.`};
  segs=[{L:Ac-R,tag:'A'},{a:90},{L:Math.max(0,mid),tag:'W'},{a:90},{L:Bc-R,tag:'B'}];cut=Ac+Wc+Bc-2*(2*R-bue);
  const m1=Ac-R;marks=[['Start bend 1',m1],['Slutt bend 1',m1+bue],['Start bend 2',m1+bue+Math.max(0,mid)],['Slutt bend 2',m1+2*bue+Math.max(0,mid)]];
  info=[`Senter–senter mellom bena: ${fmtA(Wc,1)} mm`,`Rett stykke i bunnen: ${fmtA(Math.max(0,mid),1)} mm`,`Bue per bend: ${fmtA(bue,1)} mm`];
  legs={A:`${fmtA(A,0)} mm`,B:`${fmtA(B,0)} mm`,W:`${fmtA(W,0)} mm`};
 }
 marks=marks.map(([t,v])=>[t,v-adj]);
 return {R,Rmin,d,warn,segs,marks,cut,info,legs,adj};
}
function bendSVG(g){
 const pts=[[0,0]],dist=[0];let h=0,p=[0,0],s=0;const legPos=[];
 for(const seg of g.segs){
  if(seg.L!=null){const n=[p[0]+Math.cos(h)*seg.L,p[1]+Math.sin(h)*seg.L];legPos.push({tag:seg.tag,a:p,b:n});pts.push(n);s+=seg.L;dist.push(s);p=n;}
  else{const sg=Math.sign(seg.a),steps=Math.max(6,Math.ceil(Math.abs(seg.a)/6)),da=seg.a*Math.PI/180/steps,cx=p[0]+Math.cos(h+sg*Math.PI/2)*g.R,cy=p[1]+Math.sin(h+sg*Math.PI/2)*g.R;let an=Math.atan2(p[1]-cy,p[0]-cx);
   for(let i=0;i<steps;i++){an+=da;const q=[cx+Math.cos(an)*g.R,cy+Math.sin(an)*g.R];s+=Math.hypot(q[0]-p[0],q[1]-p[1]);pts.push(q);dist.push(s);p=q;}h+=seg.a*Math.PI/180;}
 }
 const at=v=>{v=Math.max(0,Math.min(s,v));for(let i=1;i<dist.length;i++)if(dist[i]>=v){const t=(v-dist[i-1])/((dist[i]-dist[i-1])||1),a=pts[i-1],b=pts[i];return {p:[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],dir:Math.atan2(b[1]-a[1],b[0]-a[0])};}return {p:pts[pts.length-1],dir:0};};
 const xs=pts.map(q=>q[0]),ys=pts.map(q=>q[1]),minx=Math.min(...xs),maxx=Math.max(...xs),miny=Math.min(...ys),maxy=Math.max(...ys);
 const W=360,H=200,pad=34,sc=Math.min((W-pad*2)/Math.max(maxx-minx,1),(H-pad*2)/Math.max(maxy-miny,1));
 const X=q=>[(q[0]-minx)*sc+pad+((W-pad*2)-(maxx-minx)*sc)/2,H-((q[1]-miny)*sc+pad+((H-pad*2)-(maxy-miny)*sc)/2)];
 const path=pts.map((q,i)=>(i?'L':'M')+X(q).map(v=>v.toFixed(1)).join(' ')).join('');
 const sw=Math.max(7,Math.min(16,g.d*sc));
 let marks='';g.marks.forEach(([,v],i)=>{const m=at(v),c=X(m.p),nx=-Math.sin(m.dir),ny=-Math.cos(m.dir),l=sw/2+5;marks+=`<path class="mark" d="M${(c[0]-nx*l).toFixed(1)} ${(c[1]-ny*l).toFixed(1)}L${(c[0]+nx*l).toFixed(1)} ${(c[1]+ny*l).toFixed(1)}"/><circle class="mark-dot" cx="${(c[0]+nx*(l+9)).toFixed(1)}" cy="${(c[1]+ny*(l+9)).toFixed(1)}" r="8"/><text class="mark-no" x="${(c[0]+nx*(l+9)).toFixed(1)}" y="${(c[1]+ny*(l+9)+3.5).toFixed(1)}">${i+1}</text>`;});
 let tags='';for(const l of legPos){if(!l.tag)continue;const a=X(l.a),b=X(l.b),mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<14)continue;const nx=(b[1]-a[1])/len,ny=-(b[0]-a[0])/len;tags+=`<text class="leg" x="${(mx+nx*(sw/2+12)).toFixed(1)}" y="${(my+ny*(sw/2+12)+4).toFixed(1)}">${l.tag}</text>`;}
 const e0=X(pts[0]);
 return svgWrap(W,H,`<path class="pipe" style="stroke-width:${sw.toFixed(1)}" d="${path}"/><path class="ref" d="${path}"/>${tags}${marks}<text class="end" x="${(e0[0]).toFixed(1)}" y="${(e0[1]+sw/2+16).toFixed(1)}">Enden du måler fra</text>`,'Røret med merker for bøying');
}

/* ---- Utstyr ---- */
const UTSTYR={
 dusj:{n:'Dusj',lu:2,qa:0.2,box:2,wall:true,h:'dusjbatteri'},kar:{n:'Badekar',lu:4,qa:0.4,box:2,wall:true,h:'badekarbatteri'},servant:{n:'Servant',lu:1,qa:0.1,box:2,h:'servant'},handvask:{n:'Håndvask',lu:1,qa:0.1,box:2},
 wc:{n:'WC (sisterne)',lu:1,qa:0.1,box:1,h:'wc'},bidet:{n:'Bidet',lu:1,qa:0.1,box:2},kjokken:{n:'Kjøkkenkum',lu:2,qa:0.2,box:2,h:'kjokkenkum'},oppvask:{n:'Oppvaskmaskin',lu:2,qa:0.2,box:1,h:'oppvask'},
 vask:{n:'Vaskemaskin',lu:2,qa:0.2,box:1,h:'vaskemaskin'},utslag:{n:'Utslagsvask',lu:2,qa:0.2,box:2,h:'utslagsvask'},urinal:{n:'Urinal med spyleventil',lu:3,qa:0.3,box:1,h:'urinal'},utekran:{n:'Utekran (hage/garasje)',lu:5,qa:0.5,box:1}
};
function rowCC(s,r){const u=UTSTYR[r.t];if(!u||u.box<2)return null;const own=num(r.cc);return own>0?own:u.wall?num(s.cc):null;}
function utstBoxes(s){
 const out=[];s.rows.forEach((r,i)=>{const u=UTSTYR[r.t];if(!u)return;const x=num(r.x);if(x==null||r.x==='')return;
  if(u.box===1)out.push({x,label:u.n,kind:'kaldt',row:i});else{const cc=rowCC(s,r);if(!(cc>0))return;out.push({x:x-cc/2,label:u.n,kind:'varmt',row:i},{x:x+cc/2,label:u.n,kind:'kaldt',row:i});}});
 return out.sort((a,b)=>a.x-b.x);
}
function wallSVG(boxes){
 if(!boxes.length)return '';const min=Math.min(0,...boxes.map(b=>b.x)),max=Math.max(...boxes.map(b=>b.x))+150,W=360,H=140,pad=18,sc=(W-pad*2)/Math.max(max-min,1),X=v=>pad+(v-min)*sc;
 let s=`<path class="wall" d="M${pad} 30H${W-pad}M${pad} 30V118"/><text class="end" x="${pad+3}" y="24">Hjørne</text>`;
 boxes.forEach((b,i)=>{const x=X(b.x);s+=`<circle class="box ${b.kind}" cx="${x.toFixed(1)}" cy="62" r="7"/><text class="box-t" x="${x.toFixed(1)}" y="${i%2?96:48}">${b.kind==='varmt'?'V':'K'}</text>`;
  if(i){const p=X(boxes[i-1].x);if(x-p>18)s+=`<path class="dimline" d="M${p.toFixed(1)} 110H${x.toFixed(1)}M${p.toFixed(1)} 104V116M${x.toFixed(1)} 104V116"/><text class="dimt" x="${((p+x)/2).toFixed(1)}" y="${(i%2?134:126)}">${fmt(b.x-boxes[i-1].x,0)}</text>`;}});
 return svgWrap(W,H,s,'Veggbokser langs veggen målt fra hjørnet');
}

/* ---- Gulvvarme ---- */
const UFH_PIPES={'16':['PEX/kompositt 16 × 2,0',12],'17':['PEX 17 × 2,0',13],'20':['PEX 20 × 2,0',16]};

/* ---- Gjenger ---- */
const THREADS=[['1/8',6,9.728,28,10.2],['1/4',8,13.157,19,13.5],['3/8',10,16.662,19,17.2],['1/2',15,20.955,14,21.3],['3/4',20,26.441,14,26.9],['1',25,33.249,11,33.7],['1 1/4',32,41.910,11,42.4],['1 1/2',40,47.803,11,48.3],['2',50,59.614,11,60.3],['2 1/2',65,75.184,11,76.1],['3',80,87.884,11,88.9],['4',100,113.030,11,114.3]];
const inchLbl=t=>t.replace(/(\d) (\d\/\d)/,'$1$2').replace(/\d\/\d/,f=>({'1/8':'⅛','1/4':'¼','3/8':'⅜','1/2':'½','3/4':'¾'}[f]||f))+'″';
function threadMatch(q){
 const t=String(q||'').trim().toLowerCase().replace(',','.').replace(/[″"]/g,'').replace(/½/g,'1/2').replace(/¾/g,'3/4').replace(/¼/g,'1/4').replace(/⅜/g,'3/8').replace(/⅛/g,'1/8');if(!t)return null;
 const dn=t.match(/^dn\s?(\d+)$/);if(dn)return THREADS.find(r=>r[1]===+dn[1])?{row:THREADS.find(r=>r[1]===+dn[1]),why:'DN'}:null;
 const inch=THREADS.find(r=>r[0]===t.replace(/\s+/g,' ')||r[0].replace(' ','')===t.replace(/\s+/g,''));if(inch&&/\//.test(t)||inch&&/^[1-4]$/.test(t)&&!/mm/.test(t))return {row:inch,why:'tommer'};
 const v=parseFloat(t);if(!(v>0))return null;
 const best=THREADS.map(r=>({r,dt:Math.abs(r[2]-v),dp:Math.abs(r[4]-v)})).sort((a,b)=>Math.min(a.dt,a.dp)-Math.min(b.dt,b.dp))[0];
 return {row:best.r,why:best.dt<=best.dp?'gjenge':'stålrør',diff:Math.min(best.dt,best.dp),v};
}

Object.assign(PANELS,{
 boy(){const s=S.calc.boy,mat=BEND_MAT[s.mat]||BEND_MAT.annet,d=num(s.d),Rmin=mat.min&&d>0?mat.min(d):null,is90=s.mode==='u'||(s.mode==='en'&&num(s.ang)===90);
  const angs=s.mode==='etasje'?['15','22.5','30','45','60']:['90','60','45','30','22.5','15'];
  return `<div class="seg seg3"><button data-act="boy-mode" data-v="en" aria-pressed="${s.mode==='en'}">Ett bend</button><button data-act="boy-mode" data-v="etasje" aria-pressed="${s.mode==='etasje'}">Etasjebend</button><button data-act="boy-mode" data-v="u" aria-pressed="${s.mode==='u'}">U-bøy</button></div>
  <div id="c-diag" class="tool-diag-wrap"></div>
  <div class="g2"><div class="field"><label for="c-boy-mat">Rør</label><select id="c-boy-mat" data-c="boy.mat" data-rerender="1">${Object.entries(BEND_MAT).map(([k,m])=>`<option value="${k}"${s.mat===k?' selected':''}>${m.name}</option>`).join('')}</select></div>${inp('c-boy-d','boy.d','Utvendig diameter d','mm',s.d)}</div>
  <div class="g2"><div class="field"><label for="c-boy-r">Bøyeradius R <span class="u">(mm, senterlinje)</span></label><input id="c-boy-r" data-c="boy.R" inputmode="decimal" autocomplete="off" value="${esc(s.R)}" placeholder="${Rmin?'Minst '+fmtA(Rmin,0):'Fra bøyeformen'}"></div>${inp('c-boy-adj','boy.adj','Korreksjon fra prøvebøy','mm, valgfritt',s.adj)}</div>
  ${s.mode!=='u'?`<div class="field"><span class="lbl">Vinkel</span><div class="chips">${angs.map(a=>`<button class="chip sm" data-act="boy-ang" data-v="${a}" aria-pressed="${num(s.ang)===num(a)}">${a.replace('.',',')}°</button>`).join('')}<input class="chip-input" id="c-boy-ang" data-c="boy.ang" inputmode="decimal" aria-label="Annen vinkel i grader" value="${esc(s.ang)}"></div></div>`:''}
  ${is90?`<div class="field"><span class="lbl">Målene er tatt til</span><div class="chips">${[['senter','Senterlinje'],['ut','Utsiden (bakkant)'],['inn','Innsiden']].map(([k,n])=>`<button class="chip sm" data-act="boy-ref" data-v="${k}" aria-pressed="${(s.ref||'senter')===k}">${n}</button>`).join('')}</div></div>`:''}
  <div class="g2">${s.mode==='etasje'?inp('c-boy-f','boy.f','Forskyvning F','mm, senter–senter',s.f):s.mode==='u'?inp('c-boy-w','boy.w','Bredde W','mm mellom bena',s.w):''}${inp('c-boy-a','boy.a',s.mode==='en'?'Ben A':'Ben A','mm fra enden til knekkpunktet',s.a)}${inp('c-boy-b','boy.b','Ben B','mm fra knekkpunktet til enden',s.b)}</div>
  <div class="result" id="c-out" aria-live="polite"></div>
  <div class="tool-cols"><div class="tool-box"><h3>Dette trenger du</h3><ul>${bendNeeds(s.mat).map(t=>`<li>${esc(t)}</li>`).join('')}</ul></div>
  <div class="tool-box"><h3>Slik måler og merker du</h3><ol><li>Mål ben A fra rørenden til knekkpunktet, der senterlinjene møtes${is90?', eller til utsiden eller innsiden av røret slik du har valgt':''}.</li><li>Kapp røret til kapplengden.</li><li>Mål fra den samme enden og sett merkene 1${s.mode==='en'?' og 2':'–4'}. Merke 1 er der bendet begynner.</li><li>Legg merke 1 ved starten av bøyeformen og bøy til vinkelen. Kontroller med vinkelmåler.</li><li>Bøy et prøvestykke først. Bommer det, skriver du avviket i «Korreksjon fra prøvebøy».</li></ol></div></div>`;},
 utst(){const s=S.calc.utst;
  return `<div class="field"><span class="lbl">Legg til tappested</span><div class="chips chips-wrap">${Object.entries(UTSTYR).map(([k,u])=>`<button class="chip sm" data-act="utst-add" data-v="${k}">+ ${esc(u.n.replace(/ \(.*\)/,''))}</button>`).join('')}</div></div>
  <div class="field"><span class="lbl">c/c på veggbatteri (dusj og badekar)</span><div class="chips">${['150','160'].map(v=>`<button class="chip sm" data-act="utst-cc" data-v="${v}" aria-pressed="${s.cc===v}">${v} mm</button>`).join('')}</div><p class="hint">Bruk c/c som står på batteriet du skal montere.</p></div>
  <ul class="vrows utst-rows">${s.rows.map((r,i)=>{const u=UTSTYR[r.t]||UTSTYR.servant;return `<li class="vrow utst-row"><div class="field"><label for="c-ut-t-${i}">Tappested</label><select id="c-ut-t-${i}" data-c="utst.rows.${i}.t" data-rerender="1">${Object.entries(UTSTYR).map(([k,x])=>`<option value="${k}"${r.t===k?' selected':''}>${esc(x.n)}</option>`).join('')}</select></div>
   ${inp(`c-ut-x-${i}`,`utst.rows.${i}.x`,'Senter fra hjørnet','mm',r.x)}
   ${u.box===2?`<div class="field"><label for="c-ut-cc-${i}">c/c veggbokser <span class="u">(mm)</span></label><input id="c-ut-cc-${i}" data-c="utst.rows.${i}.cc" inputmode="decimal" autocomplete="off" value="${esc(r.cc)}" placeholder="${u.wall?esc(s.cc):'Velg'}"></div>`:`<div class="field"><span class="lbl">Veggbokser</span><div class="ro">1 · kaldt</div></div>`}
   <button class="icon-btn" data-act="utst-del" data-v="${i}" aria-label="Fjern ${esc(u.n)}">×</button></li>`;}).join('')}</ul>
  <div class="result" id="c-out" aria-live="polite"></div><div id="c-out2"></div>
  <p class="hint">Vannmengdene er normalvannmengder fra NS-EN 806-3. Vaskemaskin og utstyr i næringsbygg skal kontrolleres mot produsentens data.</p>`;},
 gulv(){const s=S.calc.gulv;return `<div class="g2">${inp('c-gu-a','gulv.area','Gulvareal med varme','m²',s.area)}${inp('c-gu-cc','gulv.cc','c/c mellom rørene','mm',s.cc)}</div>
  <div class="chips">${['100','150','200','250','300'].map(v=>`<button class="chip sm" data-act="gulv-cc" data-v="${v}" aria-pressed="${s.cc===v}">c/c ${v}</button>`).join('')}</div>
  <div class="g2">${inp('c-gu-t','gulv.tilf','Avstand til fordeleren','m, én vei',s.tilf)}${inp('c-gu-m','gulv.max','Maks sløyfelengde','m, fra systemleverandør',s.max)}</div>
  <div class="field"><label for="c-gu-d">Rør</label><select id="c-gu-d" data-c="gulv.dim">${Object.entries(UFH_PIPES).map(([k,[n]])=>`<option value="${k}"${s.dim===k?' selected':''}>${n}</option>`).join('')}</select></div>
  <div class="result" id="c-out" aria-live="polite"></div>
  <p class="hint">Areal er gulvet der rørene legges, uten faste innredninger. Legg til kappsvinn etter egen erfaring.</p>`;},
 eksp(){const s=S.calc.eksp;return `<div class="g2">${inp('c-ek-v','eksp.V','Anleggsvolum V','liter',s.V)}${inp('c-ek-t','eksp.t','Høyeste turtemperatur','°C',s.t)}</div>
  <div class="g2">${inp('c-ek-h','eksp.h','Statisk høyde','m fra karet til høyeste punkt',s.h)}${inp('c-ek-p','eksp.psv','Sikkerhetsventil','bar åpningstrykk',s.psv)}</div>
  <div class="result" id="c-out" aria-live="polite"></div>
  <p class="hint">Gjelder vann. Glykol utvider seg annerledes, så bruk leverandørens beregning. Vet du ikke anleggsvolumet, kan Rørvolum hjelpe for rørene. Radiatorer og bereder kommer i tillegg.</p>`;},
 eff(){const s=S.calc.eff;const qsel=`<select id="c-ef-qu" data-c="eff.qu" aria-label="Enhet for vannmengde">${[['ls','l/s'],['lmin','l/min'],['lt','l/t'],['m3t','m³/t']].map(([v,n])=>`<option value="${v}"${s.qu===v?' selected':''}>${n}</option>`).join('')}</select>`;
  return `<div class="seg seg3"><button data-act="eff-mode" data-v="p" aria-pressed="${s.mode==='p'}">Finn effekt</button><button data-act="eff-mode" data-v="q" aria-pressed="${s.mode==='q'}">Finn vannmengde</button><button data-act="eff-mode" data-v="rad" aria-pressed="${s.mode==='rad'}">Radiator</button></div>
  ${s.mode==='p'?`<div class="g2"><div class="field"><label for="c-ef-q">Vannmengde</label><div class="join"><input id="c-ef-q" data-c="eff.q" inputmode="decimal" autocomplete="off" value="${esc(s.q)}">${qsel}</div></div>${inp('c-ef-dt','eff.dt','Temperaturforskjell ΔT','K, tur − retur',s.dt)}</div>`
  :s.mode==='q'?`<div class="g2">${inp('c-ef-p','eff.p','Effekt','kW',s.p)}${inp('c-ef-dt','eff.dt','Temperaturforskjell ΔT','K, tur − retur',s.dt)}</div>`
  :`<div class="g2">${inp('c-ef-p50','eff.p50','Effekt ved 75/65/20','W, fra produsenten',s.p50)}${inp('c-ef-n','eff.n','Eksponent n','fra produsenten',s.n)}</div><div class="g3">${inp('c-ef-tf','eff.tf','Tur','°C',s.tf)}${inp('c-ef-tr','eff.tr','Retur','°C',s.tr)}${inp('c-ef-ti','eff.ti','Rom','°C',s.ti)}</div>`}
  <div class="result" id="c-out" aria-live="polite"></div>
  <p class="hint">${s.mode==='rad'?'Engineering ToolBox oppgir n = 1,33 for vanlige panelradiatorer og 1,3–1,6 for konvektorer. Bruk tallet fra produsentens katalog når du har det.':'Gjelder vann (4,18 kJ per liter og grad). Glykolblanding gir lavere effekt ved samme vannmengde.'}</p>`;},
 gj(){const s=S.calc.gj;return `<div class="field"><label for="c-gj-q">Søk eller mål</label><input id="c-gj-q" data-c="gj.q" autocomplete="off" value="${esc(s.q)}" placeholder="F.eks. 26,4 (målt mm), DN20 eller 3/4"></div>
  <div class="result" id="c-out" aria-live="polite"></div>
  <div class="tbl"><table class="thread-table"><thead><tr><th>Tommer</th><th>DN</th><th>Gjenge utv. Ø</th><th>Gjenger/tomme</th><th>Stålrør utv. Ø</th></tr></thead><tbody id="c-gj-rows">${THREADS.map(r=>`<tr data-row="${r[0]}"><td><b>${inchLbl(r[0])}</b></td><td>DN ${r[1]}</td><td>${fmtA(r[2],2)} mm</td><td>${r[3]} <span class="hint">(${fmtA(25.4/r[3],3)} mm)</span></td><td>${fmtA(r[4],1)} mm</td></tr>`).join('')}</tbody></table></div>
  <p class="hint">Gjengediameter er største diameter etter ISO 228-1 og EN 10226-1. R, Rp og G har samme diameter og stigning, men G tetter ikke i gjengene. Stålrør etter EN 10255.</p>`;}
});
Object.assign(COMPUTE,{
 boy(){const s=S.calc.boy;$$('[data-act="boy-ang"]').forEach(b=>b.setAttribute('aria-pressed',String(num(s.ang)===num(b.dataset.v))));
  const g=bendGeom(s),diag=$('#c-diag');if(g.err){out(missing(g.err));if(diag)diag.innerHTML='';return;}
  if(diag)diag.innerHTML=bendSVG(g);
  out(res(fmt(g.cut,0),'mm','Kapplengde',[...g.marks.map(([t,v],i)=>`<b>${i+1}</b> ${t}: ${fmtA(v,1)} mm fra enden`),...g.info,`Radius: ${fmtA(g.R,1)} mm${num(s.R)>0?'':' (minste anbefalte, bruk radiusen på bøyeformen)'}`,g.adj?`Merkene er flyttet ${fmtA(g.adj,1)} mm etter prøvebøyen`:'',...g.warn.map(w=>`<span class="warn-text">${esc(w)}</span>`)]));},
 utst(){const s=S.calc.utst;$$('[data-act="utst-cc"]').forEach(b=>b.setAttribute('aria-pressed',String(s.cc===b.dataset.v)));
  const rows=s.rows.map(r=>({r,u:UTSTYR[r.t]})).filter(x=>x.u);if(!rows.length){out(missing('Legg til tappesteder.'));out('','#c-out2');return;}
  const cold=rows.reduce((a,x)=>a+x.u.lu,0),hot=rows.filter(x=>x.u.box===2).reduce((a,x)=>a+x.u.lu,0),maxLU=Math.max(...rows.map(x=>x.u.lu));
  const fl=lu=>{const ls=lu*0.1;return `${fmtA(ls,2)} l/s · ${fmtA(ls*60,1)} l/min · ${fmt(ls*3600,0)} l/t`;};
  const nHot=rows.filter(x=>x.u.box===2).length,nBox=rows.reduce((a,x)=>a+x.u.box,0);
  out(res(fmt(cold*0.1*3600,0),'l/t','Kaldtvann hvis alt tappes samtidig',[`Kaldtvann: ${cold} LU = ${fl(cold)}`,`Varmtvann: ${hot} LU = ${fl(hot)}`,`Høyeste enkelttappested: ${maxLU} LU`,`Veggbokser: ${nBox} (${nBox-nHot} kaldt og ${nHot} varmt)`,'Dimensjonerende vannmengde er lavere enn summen. NS-EN 806-3 gir den i vedlegg B ut fra summen av LU og høyeste enkelt-LU.']));
  const guide=[...(globalThis.RorkassaHandbook?.heights||[]),...(globalThis.RorkassaHandbook?.guide||[])],boxes=utstBoxes(s);
  const per=rows.map(({r,u})=>{const cc=rowCC(s,r),x=num(r.x),h=u.h&&guide.find(g=>g.id===u.h);const pos=x!=null&&r.x!==''?(u.box===2&&cc>0?`varmt ${fmt(x-cc/2,0)} mm og kaldt ${fmt(x+cc/2,0)} mm fra hjørnet`:u.box===1?`${fmt(x,0)} mm fra hjørnet`:''):'';
   return `<li><b>${esc(u.n)}</b><span>${u.box===2?(cc>0?`2 veggbokser, c/c ${fmt(cc,0)} mm: varmt ${fmtA(cc/2,1)} mm til venstre og kaldt ${fmtA(cc/2,1)} mm til høyre for senter`:'2 veggbokser. Skriv inn c/c for batteriet eller servantoppsettet'):'1 veggboks, kaldt'}${pos?` · ${pos}`:''} · ${u.lu} LU</span>${h?`<span class="hint">${h.type==='Følg produktet'?'Høyde: følg produktets målskisse. Det finnes ingen felles standardhøyde':`Høyde: ${esc(h.value)} ${esc(h.unit)} (${esc(h.source)}, ${esc(h.type.toLowerCase())})`}. Se Fagguide → Monteringshøyder.</span>`:''}</li>`;}).join('');
  const dists=boxes.slice(1).map((b,i)=>`<li>${esc(boxes[i].label)} ${boxes[i].kind} → ${esc(b.label)} ${b.kind}: <b>${fmt(b.x-boxes[i].x,0)} mm</b></li>`).join('');
  out(`<h3 class="mt">Veggbokser</h3><ul class="utst-list">${per}</ul>${boxes.length>1?`<h3 class="mt">Avstander langs veggen</h3>${wallSVG(boxes)}<ol class="utst-dist">${dists}</ol>`:'<p class="hint">Skriv senter fra hjørnet på tappestedene, så får du avstandene mellom boksene.</p>'}<p class="hint">Varmt til venstre og kaldt til høyre er vanlig plassering for blandebatterier. Følg monteringsanvisningen for produktet.</p><div class="actions"><button class="btn sm" data-act="utst-search">Søk etter veggbokser ↗</button></div>`,'#c-out2');},
 gulv(){const s=S.calc.gulv,A=num(s.area),cc=num(s.cc),t=num(s.tilf)||0,max=num(s.max),p=UFH_PIPES[s.dim]||UFH_PIPES['17'];
  $$('[data-act="gulv-cc"]').forEach(b=>b.setAttribute('aria-pressed',String(s.cc===b.dataset.v)));
  if(!(A>0)||!(cc>0))return out(missing('Fyll inn areal og c/c.'));
  const floor=A/(cc/1000),perM2=1000/cc,lpm=Math.PI*Math.pow(p[1]/2000,2)*1000;
  let loops=1;if(max>0){if(max<=2*t)return out(missing('Maks sløyfelengde må være lengre enn tur og retur til fordeleren.'));loops=Math.ceil(floor/(max-2*t));}
  const per=floor/loops+2*t,total=floor+loops*2*t;
  out(res(fmt(total,0),'m','Rør totalt',[`${loops} ${loops===1?'sløyfe':'sløyfer'} på ca. ${fmt(per,0)} m${max>0?` (maks ${fmt(max,0)} m)`:''}`,`I gulvet: ${fmt(floor,0)} m (${fmtA(perM2,1)} m per m²)`,`Tur og retur til fordeleren: ${fmt(loops*2*t,0)} m`,`Vann i rørene: ${fmtA(total*lpm,1)} liter (${esc(p[0])}, innv. Ø ${p[1]} mm)`,max>0?'':'Skriv maks sløyfelengde fra systemleverandøren for å fordele på flere sløyfer.']));},
 eksp(){const s=S.calc.eksp,V=num(s.V),t=num(s.t),H=num(s.h),psv=num(s.psv);
  if(!(V>0)||!(t>0)||H==null||!(psv>0))return out(missing('Fyll inn volum, temperatur, statisk høyde og sikkerhetsventil.'));
  const Ve=(3.9e-4*t*t+0.31)*V/100,Vwr=Math.max(0.005*V,3),P0=H/10+0.3,Pe=0.9*psv;
  if(Pe<=P0)return out(missing(`Sluttrykket ${fmtA(Pe,2)} bar må være høyere enn fortrykket ${fmtA(P0,2)} bar. Sikkerhetsventilen er for lav for denne høyden.`));
  const Vn=(Ve+Vwr)*(Pe+1)/(Pe-P0);
  out(res(fmt(Math.ceil(Vn),0),'liter','Minste karvolum',[`Fortrykk i karet P0: ${fmtA(P0,2)} bar (statisk høyde ÷ 10 + 0,3)`,`Sluttrykk Pe: ${fmtA(Pe,2)} bar (90 % av sikkerhetsventilen)`,`Ekspansjon Ve: ${fmtA(Ve,1)} l`,`Vannreserve Vwr: ${fmtA(Vwr,1)} l (0,5 %, minst 3 l)`,'Velg nærmeste større kar, og still fortrykket før karet fylles.']));},
 eff(){const s=S.calc.eff;$$('[data-act="eff-mode"]').forEach(b=>b.setAttribute('aria-pressed',String(s.mode===b.dataset.v)));
  const flows=ls=>`${fmtA(ls,3)} l/s · ${fmtA(ls*60,1)} l/min · ${fmt(ls*3600,0)} l/t · ${fmtA(ls*3.6,2)} m³/t`;
  if(s.mode==='p'){const q=num(s.q),dt=num(s.dt);if(!(q>0)||!(dt>0))return out(missing('Fyll inn vannmengde og ΔT.'));const ls=q/({ls:1,lmin:60,lt:3600,m3t:3.6}[s.qu]||1);const P=ls*4.18*dt;return out(res(fmtA(P,P<10?2:1),'kW','Effekt',[flows(ls),`ΔT ${fmtA(dt,1)} K`]));}
  if(s.mode==='q'){const P=num(s.p),dt=num(s.dt);if(!(P>0)||!(dt>0))return out(missing('Fyll inn effekt og ΔT.'));const ls=P/(4.18*dt);return out(res(fmt(ls*3600,0),'l/t','Vannmengde',[flows(ls),`${fmtA(P,2)} kW ved ΔT ${fmtA(dt,1)} K`]));}
  const P50=num(s.p50),n=num(s.n),tf=num(s.tf),trr=num(s.tr),ti=num(s.ti);
  if(!(P50>0)||!(n>0)||tf==null||trr==null||ti==null)return out(missing('Fyll inn effekt, n og temperaturer.'));
  if(!(tf>trr&&trr>ti))return out(missing('Tur må være høyere enn retur, og retur høyere enn romtemperaturen.'));
  const lm=(a,b,c)=>(a-b)/Math.log((a-c)/(b-c)),nom=lm(75,65,20),dT=lm(tf,trr,ti),P=P50*Math.pow(dT/nom,n),ls=P/1000/(4.18*(tf-trr));
  out(res(fmt(P,0),'W','Radiatoreffekt',[`${fmt(P/P50*100,0)} % av effekten ved 75/65/20`,`Logaritmisk ΔT: ${fmtA(dT,1)} K (75/65/20 gir ${fmtA(nom,1)} K)`,`Vannmengde: ${fmtA(ls*3600,1)} l/t`,`Trenger du ${fmt(P50,0)} W ved ${fmtA(tf,0)}/${fmtA(trr,0)}/${fmtA(ti,0)}, må radiatoren ha ${fmt(P50*P50/P,0)} W ved 75/65/20`]));},
 gj(){const s=S.calc.gj,m=threadMatch(s.q);$$('#c-gj-rows tr').forEach(tr=>tr.classList.toggle('best',!!m&&tr.dataset.row===m.row[0]));
  if(!String(s.q||'').trim())return out(missing('Skriv et mål du har tatt, et DN-tall eller tommer.'));
  if(!m)return out(missing('Fant ikke et mål som passer. Skriv for eksempel 20,9, DN15 eller 1/2.'));
  const r=m.row;out(res(inchLbl(r[0]),'',m.why==='DN'?`DN ${r[1]}`:m.why==='tommer'?'Tommer':m.why==='gjenge'?`Nærmest utvendig gjenge (${fmtA(m.v,2)} mm målt)`:`Nærmest stålrør (${fmtA(m.v,2)} mm målt)`,[`DN ${r[1]} · gjenge ${fmtA(r[2],2)} mm · ${r[3]} gjenger per tomme`,`Stålrør utv. Ø ${fmtA(r[4],1)} mm`,m.diff!=null&&m.diff>1.2?'Målet ligger langt fra standardmålene. Mål igjen med skyvelære.':'']));}
});
const viewKalkBeforeTools=viewKalk;
viewKalk=function(){
 const t=S.calc.tab,h=viewKalkBeforeTools();if(!TOOL_TEXT[t])return h;
 const src=(TOOL_SOURCES[t]||[]).map(([l,u])=>u?`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(l)} ↗</a>`:`<span>${esc(l)}</span>`).join('');
 return h.replace('<p class="hint">undefined</p>',`<p class="hint">${esc(TOOL_TEXT[t])}</p>`).replace('<button class="btn" data-act="copy-result">',`${src?`<div class="tool-sources"><b>Kilder</b>${src}</div>`:''}<button class="btn" data-act="copy-result">`).replace('<div class="calc-example">','<div class="calc-example"'+(t==='gj'?' hidden':'')+'>');
};
const toolsBeforeNew=toolsHTML;
toolsHTML=function(){const pick=['fall','off','boy','utst','eff','gj'];return toolsBeforeNew().replace(/<div class="tools-list">[\s\S]*?<\/div><\/div>/,`<div class="tools-list">${pick.map(k=>`<button class="tool-link" data-act="quick-calc" data-v="${k}"><span>${icon(k)}</span><span><b>${TOOL_INFO[k][0]}</b><small>${TOOL_INFO[k][1]}</small></span>${icon('arrow')}</button>`).join('')}<a class="tool-all" href="#kalk">Alle ${CALCS.length} verktøy ${icon('arrow')}</a></div></div>`);};
const actionsBeforeTools=enhancedAction;
enhancedAction=function(act,b){
 const v=b.dataset.v,re=()=>{saveUI();render();};
 switch(act){
  case 'boy-mode':S.calc.boy.mode=v;if(v==='etasje'&&num(S.calc.boy.ang)>60)S.calc.boy.ang='45';if(v==='en'&&!num(S.calc.boy.ang))S.calc.boy.ang='90';re();return true;
  case 'boy-ang':S.calc.boy.ang=v;re();return true;
  case 'boy-ref':S.calc.boy.ref=v;re();return true;
  case 'utst-add':S.calc.utst.rows.push({t:v,x:'',cc:''});re();return true;
  case 'utst-del':S.calc.utst.rows.splice(+v,1);re();return true;
  case 'utst-cc':S.calc.utst.cc=v;re();return true;
  case 'utst-search':browseCatalogue('veggboks');return true;
  case 'gulv-cc':S.calc.gulv.cc=v;re();return true;
  case 'eff-mode':S.calc.eff.mode=v;re();return true;
 }
 return actionsBeforeTools(act,b);
};

/* ---------- Leverandører og merker før første søk ---------- */
function brandWallHTML(){
 const brands=globalThis.RorkassaBrands||[],logo=b=>globalThis.RorkassaLogos?.get(b)||'',withLogo=brands.filter(logo),rest=brands.filter(b=>!logo(b));
 return `<section class="brand-wall" aria-label="Leverandører og merker"><div class="brand-wall-head"><p class="eyebrow">LEVERANDØRER</p><h3>Søk hos én leverandør</h3></div>
 <div class="supplier-wall">${SOURCE_KEYS.map(k=>`<button class="supplier-tile${FF.supplier===k?' on':''}" data-act="idle-supplier" data-v="${k}" aria-pressed="${FF.supplier===k}">${catalogLogo(k,'supplier')}<span>${esc(Catalogue.SOURCES[k].name)}</span></button>`).join('')}</div>
 <div class="brand-wall-head"><p class="eyebrow">MERKER · ${brands.length}</p><h3>Trykk på et merke for å se produktene</h3></div>
 <div class="brand-logos">${withLogo.map(b=>`<button class="brand-logo-tile" data-act="brand-browse" data-brand="${esc(b)}" aria-label="Vis produkter fra ${esc(b)}"><img src="${esc(logo(b))}" alt="" loading="lazy" decoding="async"><span>${esc(b)}</span></button>`).join('')}</div>
 <details class="brand-more"><summary>Flere merker (${rest.length})</summary><div class="brand-names">${rest.map(b=>`<button class="brand-name-chip" data-act="brand-browse" data-brand="${esc(b)}">${esc(b)}</button>`).join('')}</div></details></section>`;
}
const remoteBeforeBrands=remoteHTML;
remoteHTML=function(){const h=remoteBeforeBrands();return S.remote.status==='idle'&&!standalone?h+brandWallHTML():h;};
const actionsBeforeWall=enhancedAction;
enhancedAction=function(act,b){
 if(act==='idle-supplier'){const k=b.dataset.v;FF.supplier=FF.supplier===k?'all':k;storeFilters();const sel=$('#filter-supplier');if(sel)sel.value=FF.supplier;$$('[data-act="idle-supplier"]').forEach(x=>{const on=x.dataset.v===FF.supplier;x.classList.toggle('on',on);x.setAttribute('aria-pressed',String(on));});
  if(FF.supplier!=='all'){toast(`Søker bare hos ${Catalogue.SOURCES[k].name}. Skriv hva du leter etter.`);const q=$('#q');if(q){q.focus({preventScroll:true});q.scrollIntoView({behavior:'smooth',block:'center'});}}else toast('Søker hos alle leverandørene');return true;}
 return actionsBeforeWall(act,b);
};
const viewSokBeforeTools=viewSok;
viewSok=function(){return viewSokBeforeTools().replace('<strong>5</strong><span>praktiske kalkulatorer</span>',`<strong>${CALCS.length}</strong><span>praktiske verktøy</span>`);};

/* ---------- Fagområder: store knapper som snevrer inn til riktig fag ---------- */
Object.assign(I,{book:I.book||'<path d="M4 5a2 2 0 0 1 2-2h5v17H6a2 2 0 0 0-2 2zM20 5a2 2 0 0 0-2-2h-5v17h5a2 2 0 0 1 2 2z"/>'});
const FAG=[
 {k:'sanitar',n:'Sanitær',d:'Bad, kjøkken og tappesteder',i:'<path d="M4 10h16v2a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6zM8 10V5a2 2 0 0 1 2-2h3M10 18v3h4v-3"/>',
  groups:[['Bad',[['Toaletter','toalett'],['Vegghengte toaletter','vegghengt toalett'],['Innbyggingssisterner','innbyggingssisterne'],['Betjeningsplater','betjeningsplate'],['Servanter','servant'],['Urinaler','urinal'],['Badekar','badekar']]],['Armatur',[['Blandebatterier','blandebatteri'],['Dusjbatterier','dusjbatteri'],['Termostatbatterier','termostatbatteri'],['Dusjsett','dusjsett'],['Kjøkkenbatterier','kjøkkenbatteri'],['Servantbatterier','servantbatteri']]],['Kjøkken og vaskerom',[['Kjøkkenkummer','kjøkkenkum'],['Utslagsvasker','utslagsvask'],['Vaskemaskinkraner','vaskemaskinkran']]],['Tilkobling',[['Veggbokser','veggboks'],['Vannlåser','vannlås'],['Kvernpumper','kvernpumpe'],['HC og tilgjengelighet','toalettstøtte']]]],
  brands:['Geberit','Gustavsberg','Villeroy & Boch','Porsgrund','Ifö','Duravit','Laufen','Grohe','Hansgrohe','FM Mattsson','Oras','Tapwell','a-collection','Dansani','Macro Design','Intra','Saniflo','Pressalit'],
  tools:['utst','fall','vol'],guide:[['hoyder','Monteringshøyder'],['guide','Regler og krav']]},
 {k:'varme',n:'Vannbåren varme',d:'Radiator, gulvvarme og varmesentral',i:'<path d="M5 6v12M9 6v12M13 6v12M17 6v12M3 9h18M3 15h18"/>',
  groups:[['Varmesentral',[['Sirkulasjonspumper','sirkulasjonspumpe'],['Ekspansjonskar','ekspansjonskar'],['Sikkerhetsventiler','sikkerhetsventil'],['Blandeventiler','blandeventil'],['Smussutskillere','smussutskiller'],['Avluftere','avlufter'],['Manometre','manometer']]],['Gulvvarme',[['Gulvvarmerør','gulvvarmerør'],['Gulvvarmefordelere','gulvvarmefordeler'],['Romtermostater','romtermostat'],['Aktuatorer','aktuator']]],['Radiatorer',[['Radiatorer','radiator'],['Radiatorventiler','radiatorventil'],['Termostathoder','termostathode'],['Returventiler','returventil']]],['Varmekilder',[['Varmepumper','varmepumpe'],['Varmtvannsberedere','varmtvannsbereder'],['Akkumulatortanker','akkumulatortank'],['Rørisolasjon','rørisolasjon']]]],
  brands:['Grundfos','Wilo','Uponor','Roth','LK Systems','Danfoss','IMI','Purmo','Lyngson','Flamco','OSO Hotwater','NIBE','CTC','Froster','Frico','Korado','Vaillant','Isoterm'],
  tools:['eff','gulv','eksp','dim','tr'],guide:[['guide','Regler og krav']]},
 {k:'sprinkler',n:'Sprinkler',d:'Sprinklerhoder, ventiler og rillesystem',i:'<path d="M12 3v6M8 9h8M12 9 7 16M12 9l5 7M12 9v8M9 21h6"/>',
  groups:[['Sprinkler',[['Sprinklerhoder','sprinkler'],['Sprinklerslanger','sprinklerslange'],['Sprinklerrør','sprinklerrør'],['Strømningsvakter','strømningsvakt']]],['Ventiler',[['Alarmventiler','alarmventil'],['Stengeventiler','stengeventil'],['Tilbakeslagsventiler','tilbakeslagsventil'],['Manometre','manometer']]],['Rillesystem',[['Rillekoblinger','rillekobling'],['Rilledeler','rilledeler'],['Oppheng','røroppheng']]]],
  brands:['Tyco','Viking','Victaulic','Grinnell','Armatec'],
  tools:['tr','dim','gj'],guide:[]},
 {k:'avlop',n:'Avløp',d:'Rør, sluk, pumper og utskillere',i:'<circle cx="12" cy="12" r="8"/><path d="M8 10h8M8 14h8M12 4v16"/>',
  groups:[['Rør og deler',[['Avløpsrør','avløpsrør'],['PP-rør','pp-rør'],['Støpejernsrør','støpejern avløp'],['Mansjetter','mansjett'],['Stakeluker','stakeluke']]],['Sluk og lufting',[['Sluk','sluk'],['Vannlåser','vannlås'],['Lufteventiler','lufteventil'],['Tilbakeslagsventiler avløp','tilbakeslagsventil avløp']]],['Pumper og utskillere',[['Kvernpumper','kvernpumpe'],['Avløpspumper','avløpspumpe'],['Pumpekummer','pumpekum'],['Fettutskillere','fettutskiller']]]],
  brands:['Wavin','Pipelife','Blücher','Unidrain','ACO','Purus','Jafo','Düker','PAM','Kessel','Jung Pumpen','Saniflo','Grundfos'],
  tools:['fall'],guide:[['tb','Tekniske bestemmelser'],['guide','Regler og krav']]},
 {k:'vann',n:'Tappevann',d:'Rør-i-rør, ventiler og fordelere',i:'<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>',
  groups:[['Rør',[['Rør-i-rør','rør i rør'],['PEX','PEX'],['Kobberrør','kobberrør'],['Komposittrør','komposittrør']]],['Fordeling',[['Fordelerskap','fordelerskap'],['Fordelere','vannfordeler'],['Veggbokser','veggboks']]],['Ventiler',[['Kuleventiler','kuleventil'],['Ballofix','ballofix'],['Stengeventiler','stengeventil'],['Reduksjonsventiler','reduksjonsventil'],['Tilbakeslagsventiler','tilbakeslagsventil']]],['Måling og sikring',[['Vannmålere','vannmåler'],['Lekkasjestoppere','lekkasjestopper'],['Vannfiltre','vannfilter']]]],
  brands:['Uponor','Roth','Pipelife','Viega','Geberit','Isiflo','Conel','Waterguard','Altech','Armatec','Danfoss','Tapwell'],
  tools:['dim','tr','utst','vol'],guide:[['tb','Tekniske bestemmelser'],['guide','Regler og krav']]},
 {k:'ror',n:'Rør og deler',d:'Pressdeler, gjenger, feste og verktøy',i:'<path d="M4 20V13a7 7 0 0 1 7-7h9M8 20v-7a3 3 0 0 1 3-3h9"/>',
  groups:[['Deler',[['Pressdeler','presskobling'],['Profipress','profipress'],['Gjengedeler','gjengedeler'],['Nipler og muffer','muffe'],['Bend og T-rør','bend'],['Overganger','overgang']]],['Rør',[['Kobber','kobber'],['Rustfrie rør','rustfrie rør'],['Stål og galvanisert','galvanisert']]],['Feste og tetting',[['Rørklammer','rørklammer'],['Oppheng','røroppheng'],['Pakninger','pakning'],['Gjengetetting','gjengetetting'],['Pressverktøy','pressverktøy']]]],
  brands:['Viega','Geberit','Uponor','Roth','Georg Fischer','Walraven','VSH','Tectite','Victaulic'],
  tools:['boy','off','gj'],guide:[],build:true},
 {k:'utvendig',n:'Utvendig VA',d:'Stikkledning, kum og overvann',i:'<path d="M3 18h18M5 18l4-6 3 3 3-5 4 8M12 3v4"/>',
  groups:[['Ledning',[['PE-rør','pe-rør'],['Anboringsklammer','anboringsklammer'],['Gatekraner','gatekran'],['Varmekabel','varmekabel']]],['Kum og overvann',[['Kummer','kum'],['Sandfang','sandfang'],['Overvann','overvann'],['Kumlokk','kumlokk']]]],
  brands:['Hawle','AVK','Ulefos','Furnes Jernstøperi','Pipelife','Wavin','Isiflo','Plasson','Georg Fischer'],
  tools:['fall','dim'],guide:[['tb','Tekniske bestemmelser']]},
 {k:'vannbeh',n:'Vannbehandling',d:'Filter, trykk og lekkasjesikring',i:'<path d="M4 4h16l-6 8v6l-4 2v-8z"/>',
  groups:[['Behandling',[['Vannfiltre','vannfilter'],['Avherding','avherding'],['UV-filter','uv-filter'],['Partikkelfilter','partikkelfilter']]],['Trykk og sikring',[['Trykkøkningspumper','trykkøkningspumpe'],['Reduksjonsventiler','reduksjonsventil'],['Lekkasjestoppere','lekkasjestopper'],['Tilbakestrømningssikring','tilbakestrømningssikring']]]],
  brands:['Klart Vann','Waterguard','Grundfos','Wilo','Danfoss','Elysator','Sentinel'],
  tools:['tr','dim'],guide:[['guide','Regler og krav']]}
];
const FAG_KEY='rorkassa.fag.v1';
let fagOpen=(()=>{try{const v=localStorage.getItem(FAG_KEY);return FAG.some(f=>f.k===v)?v:'';}catch(e){return '';}})();
function fagHTML(){
 const f=FAG.find(x=>x.k===fagOpen),brands=globalThis.RorkassaBrands||[],logo=b=>globalThis.RorkassaLogos?.get(b)||'';
 const panel=f?`<div class="fag-panel" id="fag-panel" role="region" aria-label="${esc(f.n)}"><div class="fag-panel-head"><div><h2>${esc(f.n)}</h2></div><button class="btn sm ghost" data-act="fag" data-v="${f.k}" aria-label="Lukk ${esc(f.n)}">Lukk</button></div>
  ${f.groups.map(([t,items])=>`<div class="fag-group"><h3>${esc(t)}</h3><div class="fag-cats">${items.map(([l,q])=>`<button class="fag-cat" data-act="fag-search" data-q="${esc(q)}">${esc(l)}</button>`).join('')}</div></div>`).join('')}
  <div class="fag-group"><h3>Merker</h3><div class="fag-brands">${f.brands.filter(b=>brands.includes(b)).map(b=>`<button class="fag-brand${logo(b)?' has-logo':''}" data-act="brand-browse" data-brand="${esc(b)}" aria-label="Vis produkter fra ${esc(b)}">${logo(b)?`<img src="${esc(logo(b))}" alt="" loading="lazy">`:''}<span>${esc(b)}</span></button>`).join('')}</div></div>
  <div class="fag-group fag-links"><h3>Verktøy og oppslag</h3><div class="fag-cats">${f.tools.map(k=>`<button class="fag-tool" data-act="quick-calc" data-v="${k}">${icon(k)}${esc(TOOL_INFO[k]?TOOL_INFO[k][0]:k)}</button>`).join('')}${f.build?`<a class="fag-tool" href="#bygg">${icon('cube')}Bygg sammen</a>`:''}${f.guide.map(([t,l])=>`<button class="fag-tool" data-act="fag-guide" data-v="${t}">${icon('book')}${esc(l)}</button>`).join('')}</div></div></div>`:'';
 return `<section class="fag" aria-label="Velg fagområde"><div class="fag-strip">${FAG.map(x=>`<button class="fag-btn${x.k===fagOpen?' on':''}" data-act="fag" data-v="${x.k}" aria-expanded="${x.k===fagOpen}" aria-controls="fag-panel"><span class="fag-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${x.i}</svg></span><b>${esc(x.n)}</b><small>${esc(x.d)}</small></button>`).join('')}</div>${panel}</section>`;
}
const viewSokBeforeFag=viewSok;
viewSok=function(){const h=viewSokBeforeFag();return h.includes('<div class="hero-grid">')?h.replace('<div class="hero-grid">',fagHTML()+'<div class="hero-grid">'):h;};
function repaintFag(){const box=document.querySelector('section.fag');if(box)box.outerHTML=fagHTML();}
const actionsBeforeFag=enhancedAction;
enhancedAction=function(act,b){
 if(act==='fag'){fagOpen=fagOpen===b.dataset.v?'':b.dataset.v;try{localStorage.setItem(FAG_KEY,fagOpen);}catch(e){}repaintFag();if(fagOpen)requestAnimationFrame(()=>document.querySelector('#fag-panel')?.scrollIntoView({behavior:'smooth',block:'nearest'}));return true;}
 if(act==='fag-search'){browseCatalogue(b.dataset.q||'');return true;}
 if(act==='fag-guide'){const tab=b.dataset.v;location.hash='handbok';setTimeout(()=>document.querySelector(`[data-handbook-action="tab"][data-value="${tab}"]`)?.click(),60);return true;}
 return actionsBeforeFag(act,b);
};

/* ---------- Grossister og leverandører hver for seg ---------- */
const SOURCE_KIND={heidenreich:'grossist',ahlsell:'grossist',dahl:'grossist',kruge:'leverandor',armatec:'leverandor',tyco:'leverandor',abkqviller:'leverandor'};
const KIND_LABEL={grossist:'Grossist',leverandor:'Leverandør',produsent:'Produsent',annet:'Uten leverandør',nrf:'NRF'};
const kindOf=k=>SOURCE_KIND[k]||'leverandor';
const keysOf=kind=>SOURCE_KEYS.filter(k=>kindOf(k)===kind);
sourceStatusHTML=function(){
 const tile=k=>{const p=Fed.sources[k],selected=FF.supplier==='all'||FF.supplier===k;const status={idle:'Klar',loading:'Henter …',done:'Ferdig',error:'Ikke tilgjengelig',partial:'Delvis',paused:'Stoppet',skipped:'Ikke valgt'}[p.status]||'Klar';return `<button class="catalog-source ${selected?'chosen':''} ${p.status}" data-act="select-supplier" data-v="${k}" aria-pressed="${FF.supplier===k}"><span class="catalog-source-name">${catalogLogo(k,'supplier')}${Catalogue.SOURCES[k].name}</span><span class="catalog-source-status">${p.loaded?fmtA(p.loaded)+' deler · ':''}${status}</span></button>`;};
 return `<div class="catalog-sources">${[['grossist','Grossister'],['leverandor','Leverandører']].map(([kind,t])=>`<p class="src-kind">${t}</p>${keysOf(kind).map(tile).join('')}`).join('')}</div>`;
};
brandWallHTML=(prev=>function(){
 const h=prev();const tile=k=>`<button class="supplier-tile${FF.supplier===k?' on':''}" data-act="idle-supplier" data-v="${k}" aria-pressed="${FF.supplier===k}">${catalogLogo(k,'supplier')}<span>${esc(Catalogue.SOURCES[k].name)}</span></button>`;
 return h.replace(/<div class="brand-wall-head"><p class="eyebrow">LEVERANDØRER<\/p><h3>Søk hos én leverandør<\/h3><\/div>\s*<div class="supplier-wall">[\s\S]*?<\/div>\s*(?=<div class="brand-wall-head">)/,`<div class="brand-wall-head"><p class="eyebrow">GROSSISTER</p><h3>Søk hos én grossist</h3></div><div class="supplier-wall">${keysOf('grossist').map(tile).join('')}</div><div class="brand-wall-head"><p class="eyebrow">LEVERANDØRER</p><h3>Søk hos én leverandør</h3></div><div class="supplier-wall">${keysOf('leverandor').map(tile).join('')}</div>`);
})(brandWallHTML);
const filterBeforeKinds=filterHTML;
filterHTML=function(){
 return filterBeforeKinds().replace(/(<label for="filter-supplier">)Leverandør(<\/label>\s*<select id="filter-supplier"[^>]*>)[\s\S]*?(<\/select>)/,(m,a,b,c)=>`${a}Grossist eller leverandør${b}<option value="all"${FF.supplier==='all'?' selected':''}>Alle grossister og leverandører</option>${[['grossist','Grossister'],['leverandor','Leverandører']].map(([kind,t])=>`<optgroup label="${t}">${keysOf(kind).map(k=>`<option value="${k}"${FF.supplier===k?' selected':''}>${esc(Catalogue.SOURCES[k].name)}</option>`).join('')}</optgroup>`).join('')}${c}`);
};

/* ---------- Bestilling per grossist og leverandør ---------- */
const ORDER_KEY='rorkassa.orderEmails.v1';
let orderEmails=(()=>{try{return JSON.parse(localStorage.getItem(ORDER_KEY)||'{}')||{};}catch(e){return {};}})();
function lineGroup(l){
 const kilde=String(l.kilde||'').trim(),key=SOURCE_KEYS.find(k=>Catalogue.SOURCES[k].name.toLowerCase()===kilde.toLowerCase());
 if(key)return {id:key,name:Catalogue.SOURCES[key].name,kind:kindOf(key),url:Catalogue.SOURCES[key].origin};
 if(kilde&&l.artnr)return {id:'p:'+kilde.toLowerCase(),name:kilde,kind:'produsent',url:''};
 if(l.nrf)return {id:'nrf',name:'Valgfri grossist',kind:'nrf',url:''};
 return {id:'annet',name:'Uten leverandør',kind:'annet',url:''};
}
function orderGroups(j){
 const map=new Map();for(const l of j.lines){if(!l.navn&&!l.nrf&&!l.artnr)continue;const g=lineGroup(l);if(!map.has(g.id))map.set(g.id,{...g,lines:[]});map.get(g.id).lines.push(l);}
 const rank={grossist:0,leverandor:1,nrf:2,produsent:3,annet:4};return [...map.values()].sort((a,b)=>rank[a.kind]-rank[b.kind]||a.name.localeCompare(b.name,'nb'));
}
const lineId=(l,g)=>l.nrf?'NRF '+l.nrf:l.artnr?(g.kind==='produsent'?g.name+' art. ':'Varenr. ')+l.artnr:'';
function groupText(j,g){
 const head=[`Bestilling${g.kind==='grossist'||g.kind==='leverandor'?' til '+g.name:''}${j.title?' – '+j.title:''}`];const meta=[j.kunde,j.adresse,dateNo(j.dato)].filter(Boolean).join(' · ');if(meta)head.push(meta);if(j.title)head.push('Merkes: '+j.title);head.push('');
 for(const l of g.lines)head.push([lineId(l,g),fmtA(num(l.ant)||0,2)+' '+(l.enhet||'stk'),l.navn||''].filter(Boolean).join(' – '));
 return head.join('\n');
}
function groupCSV(g){const q=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';return '﻿'+['NRF;Varenummer;Antall;Enhet;Beskrivelse',...g.lines.map(l=>[l.nrf||'',l.artnr||'',fmtA(num(l.ant)||0,2),l.enhet||'stk',l.navn||''].map(q).join(';'))].join('\r\n');}
function orderHTML(j){
 const gs=orderGroups(j);if(!gs.length)return '';
 const note={grossist:'',leverandor:'',nrf:'Linjer med NRF uten valgt grossist. NRF-nummeret er det samme hos alle grossistene.',produsent:'Produsentens artikkelnummer. Finn NRF hos grossisten før du bestiller.',annet:'Linjer uten NRF eller varenummer. Skriv inn nummer eller bestill manuelt.'};
 return `<section class="card order-card" id="order-card"><h2>Bestill per grossist og leverandør</h2><p class="hint">${gs.length} ${gs.length===1?'bestilling':'bestillinger'} fra denne jobben. Hver får sin egen liste med riktig nummer og antall.</p>
 ${gs.map(g=>`<div class="order-group"><div class="order-head"><b>${esc(g.name)}</b><span class="order-kind ${g.kind}">${KIND_LABEL[g.kind]}</span><span class="order-count">${g.lines.length} ${g.lines.length===1?'linje':'linjer'}</span></div>
  <ul class="order-lines">${g.lines.slice(0,5).map(l=>`<li><span>${esc(lineId(l,g)||'Uten nummer')}</span><b>${fmtA(num(l.ant)||0,2)} ${esc(l.enhet||'stk')}</b><small>${esc(l.navn||'')}</small></li>`).join('')}${g.lines.length>5?`<li class="more">+ ${g.lines.length-5} til</li>`:''}</ul>
  ${note[g.kind]?`<p class="hint">${note[g.kind]}</p>`:''}
  ${g.kind==='grossist'||g.kind==='leverandor'?`<div class="field order-mail"><label for="om-${g.id}">E-post til ordrekontoret</label><input id="om-${g.id}" type="email" data-order-mail="${g.id}" value="${esc(orderEmails[g.id]||'')}" placeholder="ordre@…" autocomplete="email"></div>`:''}
  <div class="actions"><button class="btn sm primary" data-act="order-copy" data-v="${esc(g.id)}">${icon('copy')} Kopier</button><button class="btn sm" data-act="order-mail" data-v="${esc(g.id)}">E-post</button><button class="btn sm" data-act="order-csv" data-v="${esc(g.id)}">${icon('download')} CSV</button>${g.url?`<a class="btn sm ghost" href="${esc(g.url)}" target="_blank" rel="noopener noreferrer">Nettbutikk ↗</a>`:''}</div></div>`).join('')}
 <p class="hint">CSV-filen har NRF, varenummer, antall, enhet og beskrivelse, skilt med semikolon. Sjekk i nettbutikken om du kan laste opp fil eller lime inn linjer.</p></section>`;
}
const viewJobBeforeOrder=viewJob;
viewJob=function(j){return viewJobBeforeOrder(j).replace('<div id="copybox"></div></section>','<div id="copybox"></div></section>'+orderHTML(j));};
const actionsBeforeOrder=enhancedAction;
enhancedAction=function(act,b){
 if(act==='order-copy'||act==='order-mail'||act==='order-csv'){
  const j=S.jobs[S.editId]||S.jobs[S.activeJob];if(!j)return true;const g=orderGroups(j).find(x=>x.id===b.dataset.v);if(!g)return true;
  if(act==='order-copy')copyText(groupText(j,g),`Bestillingen til ${g.name} er kopiert`);
  if(act==='order-mail'){const to=(orderEmails[g.id]||'').trim(),subj=`Bestilling${j.title?' – '+j.title:''}`;location.href=`mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(groupText(j,g))}`;}
  if(act==='order-csv'){try{const blob=new Blob([groupCSV(g)],{type:'text/csv;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`Bestilling ${g.name} ${(j.title||dateNo(j.dato)||'').replace(/[\\/:*?"<>|]+/g,' ')}.csv`.replace(/\s+/g,' ').trim().replace(/[æÆ]/g,'ae').replace(/[øØ]/g,'o').replace(/[åÅ]/g,'a');document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);toast('CSV-filen er lastet ned');}catch(e){toast('Kunne ikke lage filen. Bruk «Kopier».');}}
  return true;
 }
 return actionsBeforeOrder(act,b);
};
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset||!t.dataset.orderMail)return;orderEmails[t.dataset.orderMail]=t.value.trim().slice(0,200);try{localStorage.setItem(ORDER_KEY,JSON.stringify(orderEmails));}catch(err){}toast('E-postadressen er lagret på denne enheten');});

/* ---------- Versjon 8.2: forsiden i reklamens drakt ---------- */
const HERO_SOURCES=['Heidenreich','Ahlsell','Brødrene Dahl','Kruge','Tyco','Armatec','ABK-Qviller'];
const heroPipe=`<svg class="pipe-art hero-pipe" viewBox="0 0 210 190" aria-hidden="true"><path d="M230 40H124A26 26 0 0 0 98 66V88" fill="none" stroke="#d97a3a" stroke-width="26"/><rect x="162" y="22" width="14" height="36" rx="3" fill="#f2a365"/><rect x="78" y="84" width="40" height="14" rx="4" fill="#f2a365"/><path class="drop" d="M98 110c0 0-16 18-16 27.6a16 16 0 0 0 32 0C114 128 98 110 98 110z" fill="#f4eee2"/></svg>`;
const viewSokBeforeBrand=viewSok;
viewSok=function(){
 let h=viewSokBeforeBrand().replace(/<svg class="pipe-art"[\s\S]*?<\/svg>/,heroPipe);
 if(h.includes('Ett søk.<br>Flere leverandører.'))h=h.replace('Ett søk.<br>Flere leverandører.','Mindre leting.<br><span class="hero-accent">Mer gjort.</span>').replace(/<p class="hero-copy">[\s\S]*?<\/p>/,`<p class="hero-copy">Ett søk i sju grossister og leverandører – fra riktig NRF-nummer til ferdig materialliste.</p><ul class="hero-suppliers" aria-label="Søket henter fra">${HERO_SOURCES.map(n=>`<li>${esc(n)}</li>`).join('')}</ul>`);
 else h=h.replace('Beskriv behovet.<br>Finn aktuelle pumper.','Beskriv behovet.<br><span class="hero-accent">Finn aktuelle pumper.</span>');
 return h;
};

/* ---------- Versjon 8.3: tre grossister, alle leverandører samlet og favoritter ---------- */
const FAV_KEY='rorkassa.favoritter.v1';
let wallFavs=(()=>{try{const v=JSON.parse(localStorage.getItem(FAV_KEY)||'[]');return Array.isArray(v)?[...new Set(v.filter(x=>typeof x==='string'&&x.length<=120))].slice(0,300):[];}catch(e){return [];}})();
wallFavs=wallFavs.filter(id=>!(id.startsWith('s:')&&kindOf(id.slice(2))==='grossist'));
function saveFavs(){try{localStorage.setItem(FAV_KEY,JSON.stringify(wallFavs));}catch(e){}}
const favSVG=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I.star}</svg>`;
function wallEntries(){
 const brands=globalThis.RorkassaBrands||[],logo=b=>globalThis.RorkassaLogos?.get(b)||'';
 const taken=new Set(SOURCE_KEYS.map(k=>Catalogue.SOURCES[k].name.toLowerCase()));
 const sources=SOURCE_KEYS.map(k=>({id:'s:'+k,kind:kindOf(k),name:Catalogue.SOURCES[k].name,key:k}));
 const merker=brands.filter(b=>!taken.has(b.toLowerCase())).map(b=>({id:'b:'+b,kind:'merke',name:b,src:logo(b)}));
 return {sources,merker,byId:new Map([...sources,...merker].map(e=>[e.id,e]))};
}
function favButton(e,cls=''){
 const on=wallFavs.includes(e.id);
 return `<button class="wall-fav${cls}" type="button" data-act="wall-fav" data-fav="${esc(e.id)}" aria-pressed="${on}" aria-label="${on?'Fjern '+esc(e.name)+' fra favoritter':'Legg '+esc(e.name)+' til i favoritter'}" title="${on?'Fjern fra favoritter':'Legg til i favoritter'}">${favSVG}</button>`;
}
const canFav=e=>e&&e.kind!=='grossist';
function wallTile(e){
 const fav=!canFav(e)?' no-fav':wallFavs.includes(e.id)?' is-fav':'';
 if(e.key){const on=FF.supplier===e.key;return `<div class="wall-tile${fav}"><button class="supplier-tile${on?' on':''}" data-act="idle-supplier" data-v="${e.key}" aria-pressed="${on}">${catalogLogo(e.key,'supplier')}<span>${esc(e.name)}</span></button>${canFav(e)?favButton(e):''}</div>`;}
 return `<div class="wall-tile${fav}"><button class="supplier-tile merke-tile${e.src?'':' no-logo'}" data-act="brand-browse" data-brand="${esc(e.name)}" aria-label="Vis produkter fra ${esc(e.name)}">${e.src?`<img class="catalog-logo merke-logo" src="${esc(e.src)}" alt="" width="88" height="26" loading="lazy" decoding="async">`:''}<span>${esc(e.name)}</span></button>${favButton(e)}</div>`;
}
brandWallHTML=function(){
 const {sources,merker,byId}=wallEntries();
 const favs=wallFavs.map(id=>byId.get(id)).filter(canFav);
 const grossister=sources.filter(e=>e.kind==='grossist');
 const leverandorer=[...sources.filter(e=>e.kind!=='grossist'),...merker.filter(e=>e.src)];
 const rest=merker.filter(e=>!e.src);
 const head=(eyebrow,title)=>`<div class="brand-wall-head"><p class="eyebrow">${eyebrow}</p><h3>${title}</h3></div>`;
 return `<section class="brand-wall" aria-label="Grossister og leverandører">
 ${favs.length?`<div class="wall-favs">${head(`FAVORITTER · ${favs.length}`,'Dine favoritter')}<div class="supplier-wall">${favs.map(wallTile).join('')}</div></div>`:`<p class="wall-fav-hint">${favSVG}<span>Trykk på stjernen på en leverandør for å legge den i favoritter. Favorittene vises her øverst.</span></p>`}
 ${head('GROSSISTER','Søk hos én grossist')}<div class="supplier-wall">${grossister.map(wallTile).join('')}</div>
 ${head(`LEVERANDØRER · ${leverandorer.length+rest.length}`,'Søk hos én leverandør')}<div class="supplier-wall">${leverandorer.map(wallTile).join('')}</div>
 ${rest.length?`<details class="brand-more"><summary>Flere leverandører (${rest.length})</summary><div class="brand-names">${rest.map(e=>`<span class="brand-chip-wrap${wallFavs.includes(e.id)?' is-fav':''}"><button class="brand-name-chip" data-act="brand-browse" data-brand="${esc(e.name)}">${esc(e.name)}</button>${favButton(e,' in-chip')}</span>`).join('')}</div></details>`:''}</section>`;
};
function repaintWall(id){
 const sec=document.querySelector('section.brand-wall');if(!sec)return;
 const sel=`[data-act="wall-fav"][data-fav="${CSS.escape(id)}"]`;
 const anchor=[...sec.querySelectorAll(sel)].find(x=>!x.closest('.wall-favs'));
 const before=anchor?anchor.getBoundingClientRect().top:null,open=!!sec.querySelector('details.brand-more')?.open;
 sec.outerHTML=brandWallHTML();
 const now=document.querySelector('section.brand-wall');if(!now)return;
 const more=now.querySelector('details.brand-more');if(more&&open)more.open=true;
 const target=[...now.querySelectorAll(sel)].find(x=>!x.closest('.wall-favs'));
 if(target){if(before!=null)window.scrollBy(0,target.getBoundingClientRect().top-before);target.focus({preventScroll:true});}
}
const actionsBeforeFavs=enhancedAction;
enhancedAction=function(act,b){
 if(act==='wall-fav'){
  const id=b.dataset.fav,e=wallEntries().byId.get(id);if(!canFav(e))return true;
  const on=wallFavs.includes(id);wallFavs=on?wallFavs.filter(x=>x!==id):[...wallFavs,id];saveFavs();repaintWall(id);
  toast(on?`${e.name} er fjernet fra favoritter`:`${e.name} er lagt til i favoritter`);return true;
 }
 return actionsBeforeFavs(act,b);
};

/* ---------- Versjon 8.4: leverandørlogoer fra grossistenes produktdata ---------- */
// Hver leverandør vises én gang: med logo i flisene, eller med navn under «Flere leverandører».
const wallBeforeLogoHunt=brandWallHTML;
brandWallHTML=function(){
 let h=wallBeforeLogoHunt();const f=globalThis.RorkassaLogoFinder;
 if(f&&f.running)h=h.replace(/(Flere leverandører \(\d+\))<\/summary>/,`$1<span class="logo-hunt"> · henter logoer ${f.checked}/${f.total}</span></summary>`);
 return h;
};
document.addEventListener('rorkassa:logos-updated',()=>{
 const sec=document.querySelector('section.brand-wall');if(!sec)return;
 const box=sec.getBoundingClientRect(),open=!!sec.querySelector('details.brand-more')?.open;
 const idOf=el=>el.dataset.brand?'b:'+el.dataset.brand:el.dataset.fav?'f:'+el.dataset.fav:el.dataset.v?'s:'+el.dataset.v:'';
 const find=(root,id)=>{if(!id)return null;const [t,v]=[id[0],id.slice(2)];const attr=t==='b'?'data-brand':t==='f'?'data-fav':'data-v';return [...root.querySelectorAll(`[${attr}="${CSS.escape(v)}"]`)].find(x=>!x.closest('.wall-favs'))||null;};
 // Hold det brukeren ser på i ro når fliser flyttes fra navnelisten til logoflisene.
 let anchorId='',anchorTop=0;
 if(box.top<0&&box.bottom>0){const a=[...sec.querySelectorAll('[data-brand],[data-v]')].find(x=>!x.closest('.wall-favs')&&x.getBoundingClientRect().top>=0);if(a){anchorId=idOf(a);anchorTop=a.getBoundingClientRect().top;}}
 const focusId=sec.contains(document.activeElement)?idOf(document.activeElement):'';
 sec.outerHTML=brandWallHTML();
 const now=document.querySelector('section.brand-wall');if(!now)return;
 const more=now.querySelector('details.brand-more');if(more&&open)more.open=true;
 if(box.bottom<=0)window.scrollBy(0,now.getBoundingClientRect().height-box.height);
 else if(anchorId){const a=find(now,anchorId);if(a)window.scrollBy(0,a.getBoundingClientRect().top-anchorTop);}
 if(focusId){const el=find(now,focusId);if(el)el.focus({preventScroll:true});}
});

/* ---------- Versjon 8.5: timeføring ---------- */
// Timene lagres i timer.js (rorkassa.timer.v1). Her kobles fanen, jobbene og sikkerhetskopien til.
const TimeMod=globalThis.RorkassaTimer;
if(TimeMod){
 VIEWS.push('timer');
 Object.assign(I,{clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'});
 TimeMod.connect({
  jobs:()=>sortedJobs().map(j=>({id:j.id,title:jobTitle(j),kunde:j.kunde||'',adresse:j.adresse||''})),
  toast,
  copy:(text,ok)=>copyText(text,ok),
  download:(name,data,type)=>downloadFile(name,data,type),
  company:()=>({firma:S.settings.firma||'',orgnr:S.settings.orgnr||''}),
  refresh:()=>render(),
  openJob(id){if(!S.jobs[id]){toast('Jobben finnes ikke lenger');return;}S.editId=id;S.picker=false;S.pickQ='';S.confirm=null;if(location.hash==='#jobber')go('jobber');else location.hash='jobber';},
  newJob(title){const nj=newJob({title:String(title||'').slice(0,120)});S.jobs[nj.id]=nj;save(nj.id);updateShell();return nj.id;}
 });
 const renderBeforeTime=render;
 render=function(){
  if(S.view!=='timer')return renderBeforeTime();
  if(Assembly)Assembly.unmount();
  S.renderPending=false;$('#view').innerHTML=TimeMod.html();
  $$('.tabs a').forEach(a=>a.setAttribute('aria-current',a.dataset.v===S.view?'page':'false'));
  updateShell();TimeMod.mount();
 };
 const shellBeforeTime=updateShell;
 updateShell=function(){shellBeforeTime();if(S.view==='timer')$('#page-context').textContent='Timeføring';TimeMod.paintNav();};
 const jobViewBeforeTime=viewJob;
 viewJob=function(j){
  const h=TimeMod.jobHours(j.id);
  const box=`<div class="time-jobbox">${icon('clock')}<div><b>${h.count?`Ført i Timeføring: ${fmtA(h.hours,2)} t`:'Ingen timer ført på jobben ennå'}</b><small>${h.count?`${h.count} ${h.count===1?'føring':'føringer'} · ${h.from===h.to?dateNo(h.from):dateNo(h.from)+'–'+dateNo(h.to)}`:'Før timene under Timer, så kan du bruke dem i tilbudet.'}</small></div><div class="actions">${h.count&&num(j.timer)!==h.hours?`<button class="btn sm" data-act="time-use-hours">Bruk ${fmtA(h.hours,2)} t som arbeidstimer</button>`:''}<button class="btn sm${h.count?' ghost':''}" data-act="time-for-job">${icon('clock')} Før timer på jobben</button></div></div>`;
  return jobViewBeforeTime(j).replace('<h2>Arbeid og merknader</h2>','<h2>Arbeid og merknader</h2>'+box);
 };
 const settingsBeforeTime=viewOppsett;
 viewOppsett=function(){const n=TimeMod.count();return settingsBeforeTime().replace(/(<small>\d+ deler · \d+ jobber)<\/small>/,`$1 · ${n} ${n===1?'timeføring':'timeføringer'}</small>`).replace('Jobber, deler og innstillinger lagres automatisk','Jobber, deler, timer og innstillinger lagres automatisk');};
 const actionsBeforeTime=enhancedAction;
 enhancedAction=function(act,b){
  const j=S.jobs[S.editId];
  if(act==='time-use-hours'){if(j){const h=TimeMod.jobHours(j.id).hours;j.timer=toField(h);touch(j);save(j.id);render();toast(`${fmtA(h,2)} t er lagt inn som arbeidstimer`);}return true;}
  if(act==='time-for-job'){if(j)TimeMod.preselectJob(j.id);location.hash='timer';return true;}
  if(act==='backup-export'){flushDevice();downloadFile('Rorkassa-sikkerhetskopi-'+today()+'.json',JSON.stringify({app:'rorkassa',version:2,createdAt:new Date().toISOString(),data:{settings:S.settings,varer:S.varer,jobs:S.jobs,timeforing:TimeMod.exportData()}},null,2),'application/json').then(()=>toast('Sikkerhetskopien er lastet ned'));return true;}
  return actionsBeforeTime(act,b);
 };
 const readBackupBeforeTime=readBackup;
 readBackup=async function(file){
  await readBackupBeforeTime(file);
  if(!S.restore||!S.restore.data)return;
  try{const d=JSON.parse(await file.text());S.restore.data.timeforing=TimeMod.sanitize(d&&d.data&&d.data.timeforing);}
  catch(e){S.restore={error:e.message||'Timeføringene i sikkerhetskopien kunne ikke leses.'};}
  const el=$('#backup-preview');if(el)el.innerHTML=backupPreviewHTML();
 };
 const previewBeforeTime=backupPreviewHTML;
 backupPreviewHTML=function(){const r=S.restore,n=r&&r.data&&r.data.timeforing?r.data.timeforing.entries.length:0;const h=previewBeforeTime();return n?h.replace(/(\d+) deler og (\d+) jobber i sikkerhetskopien\./,`$1 deler, $2 jobber og ${n} timeføringer i sikkerhetskopien.`):h;};
 const restoreBeforeTime=restoreBackup;
 restoreBackup=function(){
  const t=S.restore&&S.restore.data&&S.restore.data.timeforing;
  const n=t?TimeMod.importData(t):0;
  restoreBeforeTime();
  if(n){const el=$('#toast'),msg=el?el.textContent:'';toast(msg.includes(' lagt til')?msg.replace(' og ',', ').replace(' lagt til',` og ${n} timeføringer lagt til`):`${n} timeføringer lagt til`);}
 };
}

/* ---------- Versjon 8.7: søk fra andre moduler (notater og bildesøk) ---------- */
function searchFor(q,scroll){
 q=String(q||'').trim().slice(0,100);if(q.length<2)return;
 if(NL.mode==='needs'){NL.mode='parts';NL.active=false;NL.hasRun=false;NL.request=null;resetNeedWork();}
 const run=()=>{S.q=q;const el=$('#q');if(el)el.value=q;queryChanged(q,true);if(scroll)setTimeout(()=>$('#remote')?.scrollIntoView({behavior:'smooth',block:'start'}),60);};
 if(S.view!=='sok'){S.q=q;if(location.hash==='#sok')go('sok');else location.hash='sok';setTimeout(run,40);}
 else run();
}

/* ---------- Versjon 8.7: notater med sjekkliste ---------- */
// Notatene lagres i notater.js (rorkassa.notater.v1). Her kobles fanen, jobbene og sikkerhetskopien til.
const NoteMod=globalThis.RorkassaNotater;
if(NoteMod){
 VIEWS.push('notater');
 NoteMod.connect({
  toast,
  copy:(text,ok)=>copyText(text,ok),
  refresh:()=>render(),
  search:q=>searchFor(q,true),
  jobs:()=>sortedJobs().map(j=>({id:j.id,title:jobTitle(j)})),
  activeJob:()=>S.jobs[S.activeJob]?S.activeJob:'',
  suggest(q){q=String(q||'').trim().toLowerCase();if(q.length<2)return [];const out=[],seen=new Set();for(const v of S.varer){const name=String(v.navn||'').trim();if(!name)continue;const key=name.toLowerCase();if(seen.has(key))continue;if(key.includes(q)||String(v.nrf||'').includes(q)){seen.add(key);out.push(name);if(out.length>=6)break;}}return out;},
  addLines(jobId,title,lines){
   let j=S.jobs[jobId];
   if(!j){j=newJob({title:String(title||'').slice(0,120)});S.jobs[j.id]=j;}
   for(const l of lines)j.lines.push({id:newId(),nrf:'',navn:String(l.navn||'').slice(0,200),ant:l.ant||'1',enhet:l.enhet||'stk',innpris:'',paslag:S.settings.paslag||''});
   touch(j);save(j.id);updateShell();
   return j.id;
  }
 });
 const renderBeforeNotes=render;
 render=function(){
  if(S.view!=='notater')return renderBeforeNotes.apply(this,arguments);
  if(Assembly)Assembly.unmount();
  S.renderPending=false;$('#view').innerHTML=NoteMod.html();
  $$('.tabs a').forEach(a=>a.setAttribute('aria-current',a.dataset.v===S.view?'page':'false'));
  updateShell();NoteMod.mount();
 };
 const shellBeforeNotes=updateShell;
 updateShell=function(){shellBeforeNotes();if(S.view==='notater')$('#page-context').textContent='Notater';NoteMod.paintNav();};
 const settingsBeforeNotes=viewOppsett;
 viewOppsett=function(){const n=NoteMod.count();return settingsBeforeNotes().replace(/(<small>\d+ deler · \d+ jobber[^<]*)<\/small>/,`$1 · ${n} ${n===1?'notat':'notater'}</small>`).replace('Jobber, deler, timer og innstillinger lagres automatisk','Jobber, deler, timer, notater og innstillinger lagres automatisk');};
 const actionsBeforeNotes=enhancedAction;
 enhancedAction=function(act,b){
  if(act==='backup-export'){flushDevice();downloadFile('Rorkassa-sikkerhetskopi-'+today()+'.json',JSON.stringify({app:'rorkassa',version:2,createdAt:new Date().toISOString(),data:{settings:S.settings,varer:S.varer,jobs:S.jobs,timeforing:TimeMod?TimeMod.exportData():undefined,notater:NoteMod.exportData()}},null,2),'application/json').then(()=>toast('Sikkerhetskopien er lastet ned'));return true;}
  return actionsBeforeNotes(act,b);
 };
 const readBackupBeforeNotes=readBackup;
 readBackup=async function(file){
  await readBackupBeforeNotes(file);
  if(!S.restore||!S.restore.data)return;
  try{const d=JSON.parse(await file.text());S.restore.data.notater=NoteMod.sanitize(d&&d.data&&d.data.notater);}
  catch(e){S.restore={error:e.message||'Notatene i sikkerhetskopien kunne ikke leses.'};}
  const el=$('#backup-preview');if(el)el.innerHTML=backupPreviewHTML();
 };
 const previewBeforeNotes=backupPreviewHTML;
 backupPreviewHTML=function(){const r=S.restore,n=r&&r.data&&r.data.notater?r.data.notater.notes.length:0;const h=previewBeforeNotes();return n?h.replace(/ i sikkerhetskopien\./,` og ${n} ${n===1?'notat':'notater'} i sikkerhetskopien.`).replace(/ og ([^,]+?) og (\d+ notat)/,', $1 og $2'):h;};
 const restoreBeforeNotes=restoreBackup;
 restoreBackup=function(){
  const t=S.restore&&S.restore.data&&S.restore.data.notater;
  const n=t?NoteMod.importData(t):0;
  restoreBeforeNotes();
  if(n){const el=$('#toast'),msg=el?el.textContent:'';toast(msg.includes(' lagt til')?msg.replace(' lagt til',` og ${n} ${n===1?'notat':'notater'} lagt til`):`${n} ${n===1?'notat':'notater'} lagt til`);}
 };
}

/* ---------- Versjon 8.5.1: be nettleseren ta vare på dataene ---------- */
// Cookies hjelper ikke her: på iPhone slettes cookies laget av skript etter 7 dager.
// I stedet bes nettleseren om fast lagring, og Innstillinger viser hvor trygt dataene ligger.
const STORE_INFO={persisted:null,standalone:false,ios:false,app:false};
try{STORE_INFO.standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;}catch(e){}
// Versjon 9.6: kjenner igjen Rørkassa-appen fra App Store (Capacitor).
try{STORE_INFO.app=!!(window.Capacitor&&typeof window.Capacitor.isNativePlatform==='function'&&window.Capacitor.isNativePlatform())||/RorkassaApp/.test(navigator.userAgent);}catch(e){}
STORE_INFO.ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const BACKUP_KEY='rorkassa.backup.v1';
function lastBackup(){try{return Number(localStorage.getItem(BACKUP_KEY))||0;}catch(e){return 0;}}
function hasUserData(){return Object.keys(S.jobs).length>0||S.varer.length>0||(TimeMod?TimeMod.count()>0:false)||(NoteMod?NoteMod.count()>0:false);}
function storageStatusHTML(){
 const rows=[],lb=lastBackup(),days=lb?Math.floor((Date.now()-lb)/864e5):null;
 if(STORE_INFO.app)rows.push(['good','Åpnet i Rørkassa-appen. Her blir dataene liggende til du sletter appen.']);
 else if(STORE_INFO.ios&&STORE_INFO.standalone)rows.push(['good','Åpnet fra Hjem-skjermen. Her blir dataene liggende til du sletter ikonet.']);
 else if(STORE_INFO.ios)rows.push(['warn','I Safari kan iPhone slette dataene etter 7 dager uten bruk. Åpne Rørkassa fra Hjem-skjermen, så husker den alt.']);
 else if(STORE_INFO.persisted===true)rows.push(['good','Fast lagring er slått på. Nettleseren sletter ikke dataene på egen hånd.']);
 else if(STORE_INFO.persisted===false)rows.push(['warn','Nettleseren kan slette dataene hvis lagringsplassen blir full.',`<button class="btn sm" data-act="storage-persist">Be om fast lagring</button>`]);
 if(lb)rows.push([hasUserData()&&days>30?'warn':'good',`Siste sikkerhetskopi: ${new Date(lb).toLocaleDateString('nb-NO')}${days>0?` (${days} ${days===1?'dag':'dager'} siden)`:' (i dag)'}.`]);
 else if(hasUserData())rows.push(['warn','Ingen sikkerhetskopi lastet ned fra denne enheten ennå.']);
 return rows.map(([k,t,extra])=>`<p class="store-line is-${k}"><i aria-hidden="true"></i><span>${esc(t)}</span>${extra||''}</p>`).join('');
}
function paintStorageStatus(){const el=$('#storage-status');if(el)el.innerHTML=storageStatusHTML();}
async function protectStorage(ask){
 const st=navigator.storage;
 if(!st||!st.persisted)return;
 try{
  STORE_INFO.persisted=await st.persisted();
  if(!STORE_INFO.persisted&&ask&&st.persist)STORE_INFO.persisted=await st.persist();
 }catch(e){}
 paintStorageStatus();
}
const settingsBeforeStore=viewOppsett;
viewOppsett=function(){
 return settingsBeforeStore().replace(/<p class="hint">Jobber, deler[^<]*<\/p>/,'<p class="hint">Jobber, deler, timer og innstillinger huskes automatisk i denne nettleseren på denne enheten. De følger ikke med til en annen enhet, og de forsvinner hvis nettleserdataene slettes.</p><div id="storage-status" class="storage-status">'+storageStatusHTML()+'</div>');
};
const actionsBeforeStore=enhancedAction;
enhancedAction=function(act,b){
 if(act==='storage-persist'){protectStorage(true).then(()=>toast(STORE_INFO.persisted?'Fast lagring er slått på':'Nettleseren sa nei. Ta sikkerhetskopi jevnlig.'));return true;}
 const r=actionsBeforeStore(act,b);
 if(act==='backup-export'){try{localStorage.setItem(BACKUP_KEY,String(Date.now()));}catch(e){}paintStorageStatus();}
 if(act==='backup-restore')protectStorage(true);
 return r;
};
setTimeout(()=>protectStorage(hasUserData()),1500);

/* ---------- Versjon 8.6: innlogging ---------- */
// Innloggingen ligger i auth.js. Her legges Konto og administrasjon inn i Innstillinger.
const AuthMod=globalThis.RorkassaAuth;
if(AuthMod&&AuthMod.enabled){
 AuthMod.connect({toast,copy:(text,ok)=>copyText(text,ok),refresh:()=>{if(S.view==='oppsett'&&!isTyping())render();else updateShell();}});
 const settingsBeforeAuth=viewOppsett;
 viewOppsett=function(){const h=settingsBeforeAuth(),a=AuthMod.settingsHTML();if(!a)return h;const i=h.indexOf('<div class="settings-grid">');return i<0?a+h:h.slice(0,i)+a+h.slice(i);};
 const renderBeforeAuth=render;
 render=function(){const r=renderBeforeAuth.apply(this,arguments);if(S.view==='oppsett')AuthMod.afterRender();return r;};
}

/* ---------- Versjon 8.7: finn delen med bilde ---------- */
// Bildesøket ligger i delfoto.js. Her legges kameraknappen i søkefeltet og panelet under søket.
const DelFoto=globalThis.RorkassaDelfoto;
if(DelFoto){
 DelFoto.connect({search:(q,scroll)=>searchFor(q,scroll),scrollToResults:()=>$('#remote')?.scrollIntoView({behavior:'smooth',block:'start'})});
 const viewSokBeforeFoto=viewSok;
 viewSok=function(){
  let h=viewSokBeforeFoto();
  if(NL.mode==='needs')return h;
  h=h.replace('<button class="search-submit" data-act="search-now">',DelFoto.triggerHTML()+'<button class="search-submit" data-act="search-now">');
  h=h.replace(/(<div class="search-examples">[\s\S]*?)(<\/div>)/,(m,a,b)=>a+DelFoto.chipHTML()+b);
  const at=h.indexOf('<aside class="active-card"'),end=at<0?-1:h.indexOf('</aside></div>',at);
  return end<0?h+DelFoto.hostHTML():h.slice(0,end+14)+DelFoto.hostHTML()+h.slice(end+14);
 };
}

/* ---------- Versjon 8.9: søket helt øverst og filtre som kan skjules ---------- */
const FILTER_OPEN_KEY='rorkassa.filtersOpen.v1';
function filtersOpen(){try{const v=localStorage.getItem(FILTER_OPEN_KEY);if(v==='1')return true;if(v==='0')return false;}catch(e){}return matchMedia('(min-width: 900px)').matches;}
function activeFilterCount(){return [FF.supplier&&FF.supplier!=='all',FF.size,FF.material,FF.type,FF.brand,FF.onlyNRF,FF.vvs].filter(Boolean).length;}
function filterToggleLabel(open){const n=activeFilterCount();return `${open?'Skjul filtre':'Vis filtre'}${n?` <span class="filter-count">${n}</span>`:''} <span class="filter-caret" aria-hidden="true">${open?'▴':'▾'}</span>`;}
const viewSokBeforeTop=viewSok;
viewSok=function(){
 const t=document.createElement('template');t.innerHTML=viewSokBeforeTop();const f=t.content;
 // 1) Søkefeltet flyttes helt øverst på siden, i et eget kompakt kort.
 const hero=f.querySelector('.search-hero');
 if(hero&&!f.querySelector('.top-search')){
  const top=document.createElement('section');top.className='search-hero top-search';top.setAttribute('aria-label','Søk etter deler');
  for(const sel of ['.search-modes','.search','.search-examples','#needs-summary','.needs-hint']){const n=hero.querySelector(':scope > '+sel);if(n)top.appendChild(n);}
  if(top.querySelector('.search')){
   hero.classList.add('hero-no-search');
   const foto=f.querySelector('#delfoto');
   f.insertBefore(top,f.firstChild);
   if(foto)top.after(foto);
  }
 }
 // 2) Filtrene kan legges sammen. Valget huskes på enheten.
 const box=f.querySelector('.catalog-filters');
 if(box&&!box.querySelector('.filters-body')){
  const open=filtersOpen(),body=document.createElement('div');body.className='filters-body';body.id='filters-body';
  for(const sel of ['.filters-grid','.filters-extras']){const n=box.querySelector(':scope > '+sel);if(n)body.appendChild(n);}
  box.appendChild(body);box.classList.toggle('is-collapsed',!open);body.hidden=!open;
  const head=box.querySelector('.filters-heading');
  if(head){
   const btns=document.createElement('div');btns.className='filters-head-actions';
   const tg=document.createElement('button');tg.type='button';tg.className='btn sm filters-toggle';tg.setAttribute('data-filters-toggle','');tg.setAttribute('aria-expanded',String(open));tg.setAttribute('aria-controls','filters-body');tg.innerHTML=filterToggleLabel(open);
   const clear=head.querySelector('[data-act="filters-clear"]');
   btns.appendChild(tg);if(clear)btns.appendChild(clear);head.appendChild(btns);
  }
 }
 return t.innerHTML;
};
function syncFilterToggle(){const b=document.querySelector('[data-filters-toggle]');if(b)b.innerHTML=filterToggleLabel(b.getAttribute('aria-expanded')==='true');}
document.addEventListener('click',e=>{
 const b=e.target.closest&&e.target.closest('[data-filters-toggle]');if(!b)return;
 const box=b.closest('.catalog-filters'),body=box&&box.querySelector('.filters-body');if(!body)return;
 const open=body.hidden;body.hidden=!open;box.classList.toggle('is-collapsed',!open);b.setAttribute('aria-expanded',String(open));b.innerHTML=filterToggleLabel(open);
 try{localStorage.setItem(FILTER_OPEN_KEY,open?'1':'0');}catch(err){}
 if(open){const first=body.querySelector('select,input');if(first)first.focus({preventScroll:true});}
});
document.addEventListener('change',e=>{if(e.target.closest&&e.target.closest('.catalog-filters'))setTimeout(syncFilterToggle,0);});
document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('[data-act="filters-clear"],[data-act="remove-search-filter"]'))setTimeout(syncFilterToggle,0);});

/* ---------- Versjon 9.0: tydelig beskjed om at søket er oppdatert ---------- */
let statusScrollWanted=false,lastStatusKey='';
function searchStatusHTML(){
 const r=S.remote||{},q=String(r.query||S.q||'').trim(),n=(r.items&&r.items.length)||Fed.items.size||0;
 const act=activeSources(),done=act.filter(k=>Fed.sources[k]&&!['loading'].includes(Fed.sources[k].status)).length;
 const qt=q?` for «${esc(q.length>40?q.slice(0,40)+'…':q)}»`:'';
 if(r.status==='loading')return `<div class="ss-row"><span class="ss-spin" aria-hidden="true"></span><span><b>Søker${qt} …</b> ${done} av ${act.length} kilder ferdig${n?` · ${n} treff så langt`:''}</span></div><div class="ss-bar"><i style="width:${Math.max(8,Math.round(done/Math.max(1,act.length)*100))}%"></i></div>`;
 const failed=act.filter(k=>Fed.sources[k]&&Fed.sources[k].status==='error').length;
 if((r.status==='done'||r.status==='paused')&&failed&&failed===act.length&&!n)return `<div class="ss-row ss-err"><span aria-hidden="true">!</span><span><b>Fikk ikke svar fra leverandørene.</b> ${navigator.onLine?'Prøv igjen om litt.':'Du er uten nett.'}</span><button type="button" class="btn sm" data-act="search-now">Prøv igjen</button></div>`;
 if(r.status==='done'||r.status==='paused'){const t=new Date().toLocaleTimeString('nb-NO',{hour:'2-digit',minute:'2-digit'});return `<div class="ss-row ss-done"><span class="ss-ok" aria-hidden="true">✓</span><span><b>${n?n+' treff':'Ingen treff'}${qt}</b> · oppdatert ${t}${n?'':'. Prøv et kortere eller annet ord.'}${failed?` (${failed} av ${act.length} kilder svarte ikke)`:''}</span>${n?'<button type="button" class="btn sm ss-show" data-ss-show>Vis treff ↓</button>':''}</div>`;}
 if(r.status==='error')return `<div class="ss-row ss-err"><span aria-hidden="true">!</span><span><b>Søket ble ikke ferdig.</b> ${esc(r.error||'Sjekk nettet og prøv igjen.')}</span><button type="button" class="btn sm" data-act="search-now">Prøv igjen</button></div>`;
 return '';
}
function updateSearchStatus(){
 const el=document.getElementById('search-status');if(!el)return;
 /* 9.9.65: ikke flytt innholdet mens fingeren ligger på et kort – det kommer straks fingeren slippes */
 if(PressHold.on&&Date.now()-PressHold.since<1500){PressHold.held=true;return;}
 const html=searchStatusHTML();el.hidden=!html;
 const key=(S.remote&&S.remote.status)+'|'+(S.remote&&S.remote.query);
 if(el.innerHTML!==html)el.innerHTML=html;
 if(S.remote&&S.remote.status==='done'&&key!==lastStatusKey){
  el.classList.remove('ss-flash');void el.offsetWidth;el.classList.add('ss-flash');
  const rem=document.getElementById('remote');if(rem){rem.classList.remove('ss-updated');void rem.offsetWidth;rem.classList.add('ss-updated');}
  if(statusScrollWanted){statusScrollWanted=false;requestAnimationFrame(()=>document.getElementById('remote')?.scrollIntoView({behavior:'smooth',block:'start'}));}
 }
 lastStatusKey=key;
}
const paintRemoteBeforeStatus=paintRemote;
paintRemote=function(...a){const r=paintRemoteBeforeStatus.apply(this,a);updateSearchStatus();return r;};
const viewSokBeforeStatus=viewSok;
viewSok=function(){return viewSokBeforeStatus().replace(/(<section class="search-hero top-search"[\s\S]*?<div class="search[ "][\s\S]*?<\/div>)/,'$1<div id="search-status" class="search-status" role="status" aria-live="polite" hidden></div>');};
document.addEventListener('click',e=>{
 if(e.target.closest&&e.target.closest('[data-ss-show]')){document.getElementById('remote')?.scrollIntoView({behavior:'smooth',block:'start'});return;}
 if(e.target.closest&&e.target.closest('[data-act="search-now"],.example-chip,[data-act="query-example"]'))statusScrollWanted=true;
},true);
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target&&e.target.id==='q'&&e.target.tagName==='INPUT')statusScrollWanted=true;},true);
/* 9.9.65: har du allerede begynt å bla eller trykke i treffene, hopper ikke siden av seg selv når søket blir ferdig */
document.addEventListener('pointerdown',e=>{try{if(e.target&&e.target.closest&&e.target.closest('#remote'))statusScrollWanted=false;}catch(x){}},true);
window.addEventListener('wheel',()=>{statusScrollWanted=false;},{passive:true});
document.addEventListener('touchmove',()=>{statusScrollWanted=false;},{passive:true});
document.addEventListener('input',e=>{
 if(!e.target||e.target.id!=='q')return;const el=document.getElementById('search-status');if(!el)return;
 const v=e.target.value.trim();
 if(v.length<2){el.hidden=true;el.innerHTML='';return;}
 if(NL.mode==='needs')return;
 el.hidden=false;el.innerHTML=`<div class="ss-row"><span class="ss-spin" aria-hidden="true"></span><span><b>Søker etter «${esc(v.slice(0,40))}» …</b></span></div><div class="ss-bar"><i style="width:8%"></i></div>`;
});
addEventListener('hashchange',()=>setTimeout(updateSearchStatus,60));
setTimeout(updateSearchStatus,300);

/* ---------- Versjon 9.1: aktivitet, bilder på jobben og deling av jobber ---------- */
const Act=globalThis.RorkassaActivity;
const JobShare=globalThis.RorkassaJobShare;
if(JobShare){
 JobShare.connect({
  current:()=>S.jobs[S.editId]||null,
  job:id=>S.jobs[id]||null,
  jobs:()=>Object.values(S.jobs),
  update(j){if(!S.jobs[j.id])return;touch(j);save(j.id);},
  create(seed){const nj=newJob({...seed,lines:(seed.lines||[]).map(l=>({id:newId(),paslag:'',innpris:'',...l}))});if(seed.mva==null)nj.mva=S.settings.mva||'25';S.jobs[nj.id]=nj;touch(nj);save(nj.id);return nj;},
  open(id){S.editId=id;S.picker=false;S.pickQ='';S.confirm=null;if(location.hash==='#jobber')go('jobber');else location.hash='jobber';},
  go(v){go(v);},
  refresh:()=>{if(!isTyping())render();else S.renderPending=true;},
  toast,copy:(text,ok)=>copyText(text,ok)
 });
 const jobViewBeforeShare=viewJob;
 viewJob=function(j){
  let h=jobViewBeforeShare(j);
  const photos=JobShare.photosHTML(j);
  const at=h.indexOf('<section class="stack card"><h2>Arbeid og merknader</h2>');
  h=at<0?h.replace('</div><aside class="editor-side">',photos+'</div><aside class="editor-side">'):h.slice(0,at)+photos+h.slice(at);
  h=h.replace('<button class="btn" data-act="print-quote">',JobShare.shareButtonHTML()+'<button class="btn" data-act="print-quote">');
  return h;
 };
 const actionsBeforeShare=enhancedAction;
 enhancedAction=function(act,b){const r=actionsBeforeShare(act,b);if(act==='del-job-yes')setTimeout(()=>JobShare.cleanup(),300);return r;};
}
{
 const renderBeforeActivity=render;
 render=function(){
  const r=renderBeforeActivity.apply(this,arguments);
  if(Act)Act.view(S.view==='jobber'&&S.editId?'jobber:jobb':S.view);
  if(JobShare&&S.view==='jobber'&&S.editId)JobShare.hydrate();
  return r;
 };
 if(Act){
  let lastDone='';
  const paintRemoteBeforeActivity=paintRemote;
  paintRemote=function(...a){
   const r=paintRemoteBeforeActivity.apply(this,a);
   const rem=S.remote||{};
   if((rem.status==='done'||rem.status==='paused')&&rem.query){
    const n=(rem.items&&rem.items.length)||Fed.items.size||0,key=rem.query+'|'+n;
    if(key!==lastDone){lastDone=key;Act.searchDone(rem.query,n,NL.mode==='needs'?'need':'search');}
   }
   return r;
  };
 }
}

/* ---------- Versjon 9.4: «Nytt og kommer snart» på Varesøk ---------- */
if(globalThis.RorkassaNews){
 const viewSokBeforeNews=viewSok;
 viewSok=function(){
  const h=viewSokBeforeNews(),banner=globalThis.RorkassaNews.bannerHTML();
  const t=document.createElement('template');t.innerHTML=h;const f=t.content;
  const after=f.querySelector('#delfoto')||f.querySelector('.top-search');
  if(after){const w=document.createElement('template');w.innerHTML=banner;after.after(w.content);return t.innerHTML;}
  return banner+h;
 };
}

/* ---------- Versjon 9.8: ren visning og bilder av delene i materiallisten og bestillingen ---------- */
{
 const safeImg=u=>{u=String(u||'').trim();return /^https:\/\/[^\s"'<>]+$/i.test(u)?u:'';};
 const lineKey=l=>String(l.nrf||l.artnr||'').trim();
 let imgDirty=new Set();
 /* Finn bilde til en linje: lagret på linjen, i Mine varer eller i søketreffene. */
 function varerImage(l){
  return S.varer.find(v=>safeImg(v.image)&&((l.nrf&&v.nrf===l.nrf)||(!l.nrf&&l.artnr&&v.artnr===l.artnr&&(!l.kilde||!v.kilde||v.kilde===l.kilde))));
 }
 function fedImage(l){
  try{
   for(const map of [Fed.items,Fed.variantItems]){
    for(const it of map.values()){
     if(!((l.nrf&&it.nrf===l.nrf)||(!l.nrf&&l.artnr&&it.artnr===l.artnr&&(!l.kilde||it.kilde===l.kilde))))continue;
     const st=PhotoUI.states.get(it.key);
     const src=safeImg((st&&st.src)||Catalogue.imageCandidates([it.image,it.images],it.source)[0]);
     if(src)return {src,url:it.url,source:it.source};
    }
   }
  }catch(e){}
  return null;
 }
 function lineImage(l,jid){
  if(l.image&&l.imgFor!=null&&l.imgFor!==lineKey(l)){l.image='';l.imgFor='';delete l.imgTried;if(jid)imgDirty.add(jid);}
  const own=safeImg(l.image);if(own)return own;
  if(!lineKey(l))return '';
  const v=varerImage(l);
  if(v){l.image=v.image;l.imgFor=lineKey(l);if(!l.url&&v.url)l.url=v.url;if(jid)imgDirty.add(jid);return safeImg(l.image);}
  const f=fedImage(l);
  if(f){l.image=f.src;l.imgFor=lineKey(l);if(!l.url&&f.url)l.url=f.url;if(!l.source&&f.source)l.source=f.source;if(jid)imgDirty.add(jid);return f.src;}
  return '';
 }
 /* Bestillingssiden (bestilling.js) viser de samme bildene */
 window.RorkassaLineImage=(l,jid)=>lineImage(l,jid);window.RorkassaFindImages=j=>queueLookups(j);
 const imgTag=(src,alt)=>`<img src="${esc(src)}" alt="${esc(alt||'')}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;

 /* Hent bilde for linjer med NRF som ikke har bilde ennå (f.eks. skrevet inn for hånd). */
 const tried=new Set(),queue=[];let busy=0;
 function queueLookups(j){
  if(standalone||!navigator.onLine||!j)return;
  let n=0;
  for(const l of j.lines){
   if(n>=25)break;
   if(lineImage(l,j.id))continue;
   const key=lineKey(l);if(!key||(!l.nrf&&!l.source))continue;
   if(l.nrf&&!/^\d{5,9}$/.test(l.nrf))continue;
   const k=(l.source||'')+'|'+key;if(tried.has(k))continue;
   if(l.imgTried&&Date.now()-l.imgTried<3*864e5)continue;
   tried.add(k);queue.push({jid:j.id,lid:l.id,key});n++;
  }
  pump();
 }
 function pump(){while(busy<2&&queue.length){const t=queue.shift();busy++;lookup(t).catch(()=>{}).finally(()=>{busy--;pump();});}}
 async function lookup(t){
  const j=S.jobs[t.jid],l=j&&j.lines.find(x=>x.id===t.lid);if(!l||lineKey(l)!==t.key)return;
  const sources=l.source&&Catalogue.SOURCES[l.source]?[l.source]:['heidenreich','dahl'];
  let found=null;
  for(const src of sources){
   if(found)break;
   const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),15000);
   try{
    await Catalogue.searchAll(src,t.key,{},ctl.signal,b=>{
     if(found)return;
     const hit=(b.items||[]).find(it=>(l.nrf&&it.nrf===l.nrf)||(!l.nrf&&l.artnr&&it.artnr===l.artnr));
     if(!hit)return;
     const c=safeImg(Catalogue.imageCandidates([hit.image,hit.images],hit.source)[0]);
     if(c){found={src:c,url:hit.url,source:hit.source};ctl.abort();}
    });
   }catch(e){}
   clearTimeout(timer);
  }
  if(lineKey(l)!==t.key)return;
  l.imgTried=Date.now();
  if(found){l.image=found.src;l.imgFor=t.key;if(!l.url)l.url=found.url;if(!l.source)l.source=found.source;paintImage(t.lid,found.src,l.navn);}
  save(t.jid);
 }
 function paintImage(lid,src,alt){
  for(const box of $$(`[data-rl-img="${CSS.escape(lid)}"],[data-ol-img="${CSS.escape(lid)}"]`)){
   if(box.tagName==='SPAN'&&box.classList.contains('rl-img')){
    const b=document.createElement('button');b.type='button';b.className='rl-img';b.dataset.rlImg=lid;b.setAttribute('aria-label','Se større bilde av '+(alt||'delen'));b.innerHTML=imgTag(src,'');box.replaceWith(b);
   }else{box.classList.remove('rl-noimg');box.innerHTML=imgTag(src,'');}
  }
 }
 /* Bilde som ikke lastes: vis et rolig symbol i stedet. */
 document.addEventListener('error',e=>{
  const img=e.target;if(!img||img.tagName!=='IMG')return;
  const box=img.closest('.rl-img,.ol-img,.job-thumb');if(!box)return;
  box.classList.add('rl-noimg');box.innerHTML=icon('box');
 },true);

 /* Når en del legges i jobben: ta med bildet, lenken og leverandøren. */
 const addBefore98=addToJob;
 addToJob=function(j,v){
  const r=addBefore98(j,v);
  try{
   const base=String(v.navn||'');
   const l=j.lines.find(x=>(v.nrf&&x.nrf===v.nrf))||j.lines.find(x=>!v.nrf&&v.artnr&&x.artnr===v.artnr&&(!v.kilde||x.kilde===v.kilde))||j.lines.find(x=>!v.nrf&&!v.artnr&&base&&String(x.navn||'').startsWith(base));
   if(l){
    let src='';
    if(v.key&&PhotoUI.states.has(v.key))src=PhotoUI.states.get(v.key).src||'';
    if(!src&&v.source&&Catalogue.SOURCES[v.source])src=Catalogue.imageCandidates([v.image,v.images],v.source)[0]||'';
    if(!src)src=v.image||'';
    src=safeImg(src);
    if(src&&!safeImg(l.image)){l.image=src;l.imgFor=lineKey(l);}
    if(v.url&&!l.url)l.url=String(v.url).slice(0,500);
    if(v.source&&!l.source)l.source=v.source;
    if(v.brand&&!l.brand)l.brand=String(v.brand).slice(0,100);
    save(j.id);
   }
  }catch(e){}
  return r;
 };

 /* Materiallisten: én kompakt rad per del, med bilde – som i en nettbutikk. */
 const openLines=new Set();
 const metaText=l=>{
  const id=l.nrf?'NRF '+l.nrf:l.artnr?(l.kilde?l.kilde+' varenr. ':'Varenr. ')+l.artnr:'';
  return [id,l.nrf&&l.kilde?l.kilde:''].filter(Boolean).join(' · ')||'Uten nummer – trykk Endre';
 };
 lineHTML=function(l){
  const p='l-'+l.id,src=lineImage(l,S.editId),open=openLines.has(l.id)||(!l.navn&&!l.nrf&&!l.artnr);
  if(open)openLines.add(l.id);
  const pic=src?`<button type="button" class="rl-img" data-rl-img="${esc(l.id)}" aria-label="Se større bilde av ${esc(l.navn||'delen')}">${imgTag(src,'')}</button>`:`<span class="rl-img rl-noimg" data-rl-img="${esc(l.id)}" aria-hidden="true">${icon('box')}</span>`;
  return `<li class="line rl${open?' rl-open':''}" data-line="${esc(l.id)}">
   <div class="rl-row">${pic}
    <div class="rl-main">
     <input class="rl-name" id="${p}-navn" data-l="navn" value="${esc(l.navn)}" placeholder="Hva trenger du?" aria-label="Beskrivelse" autocomplete="off">
     <p class="rl-meta-row"><span class="rl-meta" data-rl-meta>${esc(metaText(l))}</span><span class="line-sum">${lineSum(l)}</span></p>
     <div class="rl-ctl">
      <div class="step rl-step"><button type="button" data-act="qty-dec" aria-label="Færre">−</button><input id="${p}-ant" data-l="ant" inputmode="decimal" autocomplete="off" value="${esc(l.ant)}" aria-label="Antall"><button type="button" data-act="qty-inc" aria-label="Flere">+</button></div>
      <span class="rl-unit" data-rl-unit>${esc(l.enhet||'stk')}</span>
      <button type="button" class="rl-edit" data-rl-edit aria-expanded="${open}" aria-controls="${p}-more">${open?'Ferdig':'Endre'}</button>
     </div>
    </div>
   </div>
   <div class="rl-more" id="${p}-more"${open?'':' hidden'}>
    <label class="mini" for="${p}-nrf">NRF<input id="${p}-nrf" class="mono" data-l="nrf" inputmode="numeric" autocomplete="off" value="${esc(l.nrf)}"></label>
    <label class="mini" for="${p}-enhet">Enhet<select id="${p}-enhet" data-l="enhet">${unitOpts(l.enhet)}</select></label>
    <label class="mini" for="${p}-pris">Innpris<input id="${p}-pris" data-l="innpris" inputmode="decimal" autocomplete="off" value="${esc(l.innpris)}" placeholder="valgfri"></label>
    <label class="mini" for="${p}-pas">Påslag %<input id="${p}-pas" data-l="paslag" inputmode="decimal" autocomplete="off" value="${esc(l.paslag)}"></label>
    <div class="rl-more-act">${l.url?`<a class="btn sm ghost" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">Produktinfo ↗</a>`:''}<button type="button" class="btn sm danger" data-act="line-del">Fjern linjen</button></div>
   </div>
  </li>`;
 };
 document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('[data-rl-edit]');if(!b)return;
  const li=b.closest('[data-line]'),more=li&&li.querySelector('.rl-more');if(!more)return;
  const open=more.hidden;more.hidden=!open;li.classList.toggle('rl-open',open);b.setAttribute('aria-expanded',String(open));b.textContent=open?'Ferdig':'Endre';
  if(open)openLines.add(li.dataset.line);else openLines.delete(li.dataset.line);
  if(open){const f=more.querySelector('input');if(f)f.focus({preventScroll:true});}
 });
 document.addEventListener('input',e=>{
  const t=e.target;if(!t||!t.dataset||!t.dataset.l)return;
  const li=t.closest('.rl');if(!li)return;
  const j=S.jobs[S.editId],l=j&&j.lines.find(x=>x.id===li.dataset.line);if(!l)return;
  if(t.dataset.l==='enhet'){const u=li.querySelector('[data-rl-unit]');if(u)u.textContent=l.enhet||'stk';}
  if(t.dataset.l==='nrf'){const m=li.querySelector('[data-rl-meta]');if(m)m.textContent=metaText(l);}
 });
 document.addEventListener('change',e=>{
  const t=e.target;if(!t||!t.dataset||t.dataset.l!=='nrf')return;
  const li=t.closest('.rl'),j=S.jobs[S.editId],l=li&&j&&j.lines.find(x=>x.id===li.dataset.line);if(!l)return;
  if(l.image&&l.imgFor!==lineKey(l)){l.image='';l.imgFor='';delete l.imgTried;save(j.id);}
  const src=lineImage(l,j.id);
  if(src)paintImage(l.id,src,l.navn);else{const box=li.querySelector('.rl-img');if(box&&box.tagName==='BUTTON'){const s=document.createElement('span');s.className='rl-img rl-noimg';s.dataset.rlImg=l.id;s.setAttribute('aria-hidden','true');s.innerHTML=icon('box');box.replaceWith(s);}queueLookups(j);}
 });
 /* Trykk på bildet: vis det stort. */
 document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('button.rl-img,button.ol-img');if(!b)return;
  const id=b.dataset.rlImg||b.dataset.olImg,j=S.jobs[S.editId],l=j&&j.lines.find(x=>x.id===id);if(!l)return;
  const src=safeImg(l.image);if(!src)return;
  const d=$('#product-image-dialog');if(!d)return;
  $('#product-image-title').textContent=l.navn||'Delen';
  const img=$('#product-image-large');img.src=src;img.alt=l.navn||'';
  $('#product-image-error').hidden=true;
  $('#product-image-source').textContent=[l.nrf?'NRF '+l.nrf:l.artnr?'Varenr. '+l.artnr:'',l.kilde?'Bilde fra '+l.kilde:''].filter(Boolean).join(' · ');
  const a=$('#product-image-link');if(l.url){a.href=l.url;a.hidden=false;}else{a.removeAttribute('href');a.hidden=true;}
  d.showModal();
 });

 /* Bestilling per grossist: alle linjene med bilde, navn, nummer og antall. */
 orderHTML=function(j){
  const gs=orderGroups(j);if(!gs.length)return '';
  const note={grossist:'',leverandor:'',nrf:'NRF er det samme hos alle grossistene. Velg grossist når du bestiller.',produsent:'Produsentens artikkelnummer. Finn NRF hos grossisten før du bestiller.',annet:'Uten NRF eller varenummer. Legg inn nummer under «Endre», eller bestill manuelt.'};
  const row=(l,g)=>{const src=lineImage(l,j.id);return `<li>${src?`<button type="button" class="ol-img" data-ol-img="${esc(l.id)}" aria-label="Se større bilde av ${esc(l.navn||'delen')}">${imgTag(src,'')}</button>`:`<span class="ol-img rl-noimg" data-ol-img="${esc(l.id)}" aria-hidden="true">${icon('box')}</span>`}<span class="ol-main"><b>${esc(l.navn||'Uten beskrivelse')}</b><small>${esc(lineId(l,g)||'Uten nummer')}</small></span><span class="ol-qty">${fmtA(num(l.ant)||0,2)}<small>${esc(l.enhet||'stk')}</small></span></li>`;};
  return `<section class="card order-card" id="order-card"><div class="section-head" style="margin:0"><h2>Bestilling</h2><button class="btn sm" data-act="order-print">${icon('print')} Skriv ut med bilder</button></div><p class="hint">${gs.length===1?'Én bestilling':gs.length+' bestillinger'} – én per grossist og leverandør, med riktig nummer og antall.</p>
  ${gs.map(g=>`<div class="order-group"><div class="order-head"><b>${esc(g.name)}</b><span class="order-kind ${g.kind}">${KIND_LABEL[g.kind]}</span><span class="order-count">${g.lines.length} ${g.lines.length===1?'linje':'linjer'}</span></div>
   <ul class="order-lines ol-list">${g.lines.map(l=>row(l,g)).join('')}</ul>
   ${note[g.kind]?`<p class="hint">${note[g.kind]}</p>`:''}
   <div class="actions"><button class="btn sm primary" data-act="order-copy" data-v="${esc(g.id)}">${icon('copy')} Kopier</button><button class="btn sm" data-act="order-mail" data-v="${esc(g.id)}">E-post</button><button class="btn sm" data-act="order-csv" data-v="${esc(g.id)}">${icon('download')} CSV</button>${g.url?`<a class="btn sm ghost" href="${esc(g.url)}" target="_blank" rel="noopener noreferrer">Nettbutikk ↗</a>`:''}</div>
   ${g.kind==='grossist'||g.kind==='leverandor'?`<details class="order-mail-wrap"><summary>${orderEmails[g.id]?'E-post: '+esc(orderEmails[g.id]):'Legg til e-post til ordrekontoret'}</summary><div class="field order-mail"><label for="om-${g.id}">E-post til ordrekontoret hos ${esc(g.name)}</label><input id="om-${g.id}" type="email" data-order-mail="${g.id}" value="${esc(orderEmails[g.id]||'')}" placeholder="ordre@…" autocomplete="email"></div></details>`:''}</div>`).join('')}
  <p class="hint">CSV-filen har NRF, varenummer, antall, enhet og beskrivelse, skilt med semikolon.</p></section>`;
 };
 function orderDoc(j){
  const gs=orderGroups(j),meta=[j.kunde,j.adresse,dateNo(j.dato)].filter(Boolean).map(esc).join(' · ');
  const rows=g=>g.lines.map(l=>{const src=lineImage(l,j.id);return `<tr><td class="i">${src?`<img src="${esc(src)}" alt="">`:'<span class="ph"></span>'}</td><td><b>${esc(l.navn||'Uten beskrivelse')}</b><div class="n">${esc(lineId(l,g)||'Uten nummer')}</div></td><td class="q">${fmtA(num(l.ant)||0,2)} ${esc(l.enhet||'stk')}${stangText(l)?`<div class="n">${esc(stangText(l))}</div>`:''}</td><td class="c">☐</td></tr>`;}).join('');
  return `<!doctype html><html lang="nb"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>Bestilling ${esc(j.title||'')}</title>
<style>body{font:15px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#16201c;max-width:820px;margin:28px auto;padding:0 18px}h1{font-size:26px;margin:0 0 4px}.m{color:#5e6964;margin-bottom:22px}h2{font-size:18px;margin:26px 0 8px;display:flex;justify-content:space-between;align-items:baseline}h2 small{font-size:13px;color:#5e6964;font-weight:500}table{width:100%;border-collapse:collapse}td{padding:8px 6px;border-bottom:1px solid #e4e7e5;vertical-align:middle}td.i{width:64px}td.i img{width:56px;height:56px;object-fit:contain;border:1px solid #e4e7e5;border-radius:8px;background:#fff;display:block}.n{font:13px ui-monospace,Menlo,monospace;color:#5e6964;margin-top:2px}td.q{text-align:right;white-space:nowrap;font-weight:600;font-variant-numeric:tabular-nums}td.c{width:28px;text-align:center;font-size:20px;color:#8a948f}.ph{display:block;width:56px;height:56px;border-radius:8px;background:#f3f4f3}.p{margin-top:22px}.p button{font:600 15px/1 inherit;padding:12px 18px;border:0;border-radius:10px;background:#c0561b;color:#fff;cursor:pointer}@media print{.p{display:none}body{margin:0}tr{break-inside:avoid}}</style></head><body>
<h1>Bestilling${j.title?' – '+esc(j.title):''}</h1>${meta?`<div class="m">${meta}</div>`:''}
${gs.map(g=>`<h2>${esc(g.name)} <small>${KIND_LABEL[g.kind]} · ${g.lines.length} ${g.lines.length===1?'linje':'linjer'}</small></h2><table><tbody>${rows(g)}</tbody></table>`).join('')}
<p class="p"><button onclick="print()">Skriv ut / lagre som PDF</button></p></body></html>`;
 }
 const actionsBefore98=enhancedAction;
 enhancedAction=function(act,b){
  if(act==='order-print'){
   const j=S.jobs[S.editId]||S.jobs[S.activeJob];if(!j)return true;
   const w=window.open('','_blank');if(!w){toast('Tillat en ny fane for å åpne bestillingen.');return true;}
   w.document.open();w.document.write(orderDoc(j));w.document.close();w.opener=null;return true;
  }
  return actionsBefore98(act,b);
 };

 /* Jobbsiden: navnet og materiallisten først, kunde/dato/adresse kan foldes. */
 const aboutOpen=new Set();
 const viewJobBefore98=viewJob;
 viewJob=function(j){
  const t=document.createElement('template');t.innerHTML=viewJobBefore98(j);const f=t.content;
  const tag=(el,k)=>{if(el&&!el.dataset.sec)el.dataset.sec=k;};
  const main=f.querySelector('.editor-main'),side=f.querySelector('.editor-side');
  if(main)for(const s of main.children){const h=s.querySelector('h2'),txt=h?h.textContent.trim():'';if(s.id==='job-photos')tag(s,'photos');else if(/^Om jobben/.test(txt))tag(s,'about');else if(/^Materialliste/.test(txt))tag(s,'lines');else if(/^Arbeid/.test(txt))tag(s,'work');else tag(s,'other');}
  if(side)for(const s of side.children){if(s.id==='sum-wrap')tag(s,'sum');else if(s.id==='order-card')tag(s,'order');else if(s.querySelector('#copybox'))tag(s,'share');else if(s.querySelector('[data-act="del-job"],[data-act="del-job-yes"]'))tag(s,'admin');else tag(s,'other');}
  const about=f.querySelector('[data-sec="about"]');
  if(about){
   const fields=[...about.children].filter(n=>(n.matches('.g2')||n.matches('.field'))&&!n.matches('.editor-title'));
   if(fields.length){
    const open=aboutOpen.has(j.id)||(!j.title&&!j.lines.length);
    const sum=[j.kunde,dateNo(j.dato),j.adresse].filter(Boolean).join(' · ');
    const d=document.createElement('details');d.className='job-more';d.dataset.job=j.id;if(open)d.open=true;
    d.innerHTML=`<summary><span>${sum?esc(sum):'Legg til kunde, dato og adresse'}</span><span class="job-more-hint">${open?'Skjul':'Endre'}</span></summary>`;
    const body=document.createElement('div');body.className='job-more-body';fields.forEach(n=>body.appendChild(n));d.appendChild(body);
    about.appendChild(d);
   }
  }
  const lines=f.querySelector('[data-sec="lines"]');
  if(lines){const n=lines.querySelector('#nlines');if(n)n.textContent=`${j.lines.length} ${j.lines.length===1?'linje':'linjer'}`;}
  return t.innerHTML;
 };
 document.addEventListener('toggle',e=>{
  const d=e.target;if(!d||!d.classList||!d.classList.contains('job-more'))return;
  if(d.open)aboutOpen.add(d.dataset.job);else aboutOpen.delete(d.dataset.job);
  const h=d.querySelector('.job-more-hint');if(h)h.textContent=d.open?'Skjul':'Endre';
 },true);

 /* Jobblisten: små bilder av delene i hver jobb. */
 const jobsListBefore98=jobsListHTML;
 jobsListHTML=function(){
  const t=document.createElement('template');t.innerHTML=jobsListBefore98();
  for(const b of t.content.querySelectorAll('.jobcard[data-id]')){
   const j=S.jobs[b.dataset.id];if(!j||!j.lines.length)continue;
   const pics=j.lines.map(l=>lineImage(l,j.id)).filter(Boolean);
   const shown=pics.slice(0,5),more=j.lines.length-shown.length;
   if(!shown.length)continue;
   const s=document.createElement('span');s.className='job-thumbs';
   s.innerHTML=shown.map(src=>`<span class="job-thumb">${imgTag(src,'')}</span>`).join('')+(more>0?`<span class="job-thumb job-more-n">+${more}</span>`:'');
   const r=b.querySelector('.r');if(r)b.insertBefore(s,r);else b.appendChild(s);
  }
  return t.innerHTML;
 };

 /* Hvilken side som vises – brukes av stilarket. Lagre bilder som ble funnet. */
 const renderBefore98=render;
 render=function(){
  const r=renderBefore98.apply(this,arguments);
  const jobOpen=S.view==='jobber'&&S.editId&&S.jobs[S.editId];
  document.documentElement.dataset.view=jobOpen?'jobb':S.view;
  if(imgDirty.size){for(const id of imgDirty)if(S.jobs[id])save(id);imgDirty=new Set();}
  if(jobOpen)queueLookups(S.jobs[S.editId]);
  return r;
 };
}

/* ---------- Versjon 9.9: «I dag», rask ny jobb, antall i søket, animasjoner, sammenligning og plukkliste ---------- */
{
 const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 const safeImg98=u=>{u=String(u||'').trim();return /^https:\/\/[^\s"'<>]+$/i.test(u)?u:'';};
 Object.assign(I,{
  clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  play:'<path d="M8 5.5v13l10-6.5z"/>',
  note:'<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="m8.5 12.5 1.5 1.5 3-3M8.5 17.5h7"/>'
 });
 const activeJob=()=>S.jobs[S.activeJob]||null;
 const lineFor=(j,v)=>{if(!j||!v)return null;return j.lines.find(l=>v.nrf&&l.nrf===v.nrf)||j.lines.find(l=>!v.nrf&&v.artnr&&l.artnr===v.artnr&&(!v.kilde||!l.kilde||l.kilde===v.kilde))||null;};
 const unitOf=(l,v)=>(l&&l.enhet)||(v&&v.enhet)||'stk';

 /* ----- Animasjon: grønn +1 og sprett, rød −1, rist ved 0 ----- */
 function animateQty(el,dir){
  if(!el)return;
  const cls=dir>0?'qa-up':dir<0?'qa-down':'qa-shake';
  el.classList.remove('qa-up','qa-down','qa-shake');void el.offsetWidth;el.classList.add(cls);
  clearTimeout(el._qaT);el._qaT=setTimeout(()=>el.classList.remove(cls),700);
  if(!dir||reduce())return;
  const r=el.getBoundingClientRect(),f=document.createElement('span');
  f.className='qa-float '+(dir>0?'qa-float-up':'qa-float-down');f.textContent=dir>0?'+1':'−1';f.setAttribute('aria-hidden','true');
  f.style.left=(r.left+r.width/2)+'px';f.style.top=(r.top-2)+'px';
  document.body.appendChild(f);setTimeout(()=>f.remove(),800);
 }
 /* Jobber-fanen: tallet viser deler i den aktive jobben og spretter når noe legges til */
 function paintJobBadge(bump){
  const a=document.querySelector('.tabs a[data-v="jobber"]');if(!a)return;
  let b=a.querySelector('.nav-badge');
  if(!b){b=document.createElement('i');b.className='nav-badge';b.setAttribute('aria-hidden','true');a.appendChild(b);}
  const j=activeJob(),n=j?j.lines.filter(l=>l.navn||l.nrf||l.artnr).length:0;
  b.textContent=n>99?'99+':String(n);b.hidden=!n;a.classList.toggle('has-badge',!!n);
  a.title=j&&n?`${n} ${n===1?'del':'deler'} i «${jobTitle(j)}»`:'';
  if(bump&&n){b.classList.remove('nav-bump');void b.offsetWidth;b.classList.add('nav-bump');clearTimeout(b._t);b._t=setTimeout(()=>b.classList.remove('nav-bump'),700);}
 }
 const shellBefore99=updateShell;
 updateShell=function(){const r=shellBefore99.apply(this,arguments);paintJobBadge(false);return r;};

 /* ----- Materiallisten i jobben: animasjon på − og +, aldri under 0 ----- */
 let qtyBefore=null;
 document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('.rl [data-act="qty-inc"],.rl [data-act="qty-dec"]');
  if(!b){qtyBefore=null;return;}
  const inp=b.closest('.rl').querySelector('[data-l="ant"]');qtyBefore={b,v:num(inp&&inp.value)||0};
 },true);
 document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('.rl [data-act="qty-inc"],.rl [data-act="qty-dec"]');
  if(!b||!qtyBefore||qtyBefore.b!==b)return;
  const li=b.closest('.rl'),step=li.querySelector('.rl-step'),inc=b.dataset.act==='qty-inc';
  if(!inc&&qtyBefore.v<=0)animateQty(step,0);else animateQty(step,inc?1:-1);
  li.classList.toggle('rl-zero',!inc&&qtyBefore.v<=1);
  if(inc){li.classList.remove('rl-zero');paintJobBadge(true);}
  qtyBefore=null;
 });
 /* Skrevet inn et negativt tall? Sett det til 0. */
 document.addEventListener('change',e=>{
  const t=e.target;if(!t||!t.dataset||t.dataset.l!=='ant')return;
  const j=S.jobs[S.editId],li=t.closest('[data-line]'),l=li&&j&&j.lines.find(x=>x.id===li.dataset.line);if(!l)return;
  const n=num(t.value);if(n!=null&&n<0){l.ant='0';t.value='0';save(j.id);updateTotals();animateQty(li.querySelector('.rl-step'),0);}
  li.classList.toggle('rl-zero',(num(l.ant)||0)<=0);
 });
 /* Antall i bestillingen følger med når du endrer i listen */
 const totalsBefore99=updateTotals;
 updateTotals=function(){
  const r=totalsBefore99.apply(this,arguments);
  const j=S.jobs[S.editId];
  if(j)for(const box of $$('[data-ol-img]')){const l=j.lines.find(x=>x.id===box.dataset.olImg),q=box.parentElement&&box.parentElement.querySelector('.ol-qty');if(l&&q)q.innerHTML=`${fmtA(num(l.ant)||0,2)}<small>${esc(l.enhet||'stk')}</small>`;}
  return r;
 };

 /* ----- Søketreffene: «+ Jobb» blir til − 2 stk + når delen ligger i jobben ----- */
 const qpHTML=(key,l,v,size)=>`<div class="qp${size?' qp-'+size:''}" data-qp="${esc(key)}" role="group" aria-label="Antall i jobben"><button type="button" class="qp-b" data-qp-act="dec" aria-label="Én færre">−</button><span class="qp-n" aria-live="polite"><b>${fmtA(num(l.ant)||0,2)}</b> ${esc(unitOf(l,v))}</span><button type="button" class="qp-b" data-qp-act="inc" aria-label="Én til">+</button></div>`;
 const addBtnHTML=(key,sm)=>`<button class="btn ${sm?'sm ':''}primary" data-act="catalog-add" data-key="${esc(key)}">+ Jobb</button>`;
 function decorateQty(html){
  const j=activeJob();if(!j||!j.lines.length)return html;
  return html.replace(/<button class="btn (sm )?primary" data-act="catalog-add" data-key="([^"]*)">\+ Jobb<\/button>/g,(m,sm,k)=>{
   const key=k.replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
   const v=record(key),l=lineFor(j,v);
   return l&&(num(l.ant)||0)>0?qpHTML(key,l,v,sm?'sm':''):m;
  });
 }
 /* «Finnes også hos» når samme NRF finnes hos flere grossister */
 const Compare={others:new Map()};
 function alsoHTML(item){
  const list=Compare.others.get(item.key);if(!list||!list.length)return '';
  return `<p class="also-at"><span>Også hos</span>${list.map(o=>`<a href="${esc(o.url)}" target="_blank" rel="noopener noreferrer" class="also-src">${esc(o.kilde)} ↗</a>`).join('')}</p>`;
 }
 const rowBefore99=rowMarkup;
 rowMarkup=function(item){
  let h=rowBefore99(item);
  const also=alsoHTML(item);
  if(also)h=h.replace('</div><div class="product-actions">',also+'</div><div class="product-actions">');
  return decorateQty(h);
 };
 const visibleBefore99=visibleItems;
 visibleItems=function(){
  const list=visibleBefore99.apply(this,arguments);
  Compare.others=new Map();
  if(FF.supplier!=='all')return list;
  const first=new Map(),out=[];
  for(const v of list){
   if(!v.nrf){out.push(v);continue;}
   const p=first.get(v.nrf);
   if(!p){first.set(v.nrf,v);out.push(v);continue;}
   if(p.source===v.source){out.push(v);continue;}
   const arr=Compare.others.get(p.key)||[];if(!arr.some(o=>o.source===v.source))arr.push(v);Compare.others.set(p.key,arr);
  }
  return out;
 };
 function refreshRow(key){
  const li=[...$$('#catalog-products>li')].find(n=>n.dataset.productKey===key)||null;
  const v=record(key);
  if(li){const parent=Fed.items.get(li.dataset.productKey);if(parent)li._catalogHTML=rowMarkup(parent);}
  return {v};
 }
 function swapToStepper(key,dir){
  const j=activeJob(),v=record(key),l=lineFor(j,v);if(!l)return;
  for(const b of $$(`[data-act="catalog-add"][data-key="${CSS.escape(key)}"]`)){
   if(b.textContent.trim()!=='+ Jobb')continue;
   const t=document.createElement('template');t.innerHTML=qpHTML(key,l,v,b.classList.contains('sm')?'sm':'');const qp=t.content.firstElementChild;b.replaceWith(qp);
   animateQty(qp.querySelector('.qp-n'),dir);
  }
  refreshRow(key);
 }
 document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('[data-qp-act]');if(!b)return;
  e.preventDefault();
  const qp=b.closest('[data-qp]'),key=qp.dataset.qp,v=record(key);if(!v)return;
  const inc=b.dataset.qpAct==='inc';
  if(inc){
   const j=ensureActive();addToJob(j,v);
   const l=lineFor(j,v);qp.querySelector('.qp-n b').textContent=fmtA(num(l&&l.ant)||0,2);
   animateQty(qp.querySelector('.qp-n'),1);paintJobBadge(true);
  }else{
   const j=activeJob(),l=lineFor(j,v);if(!l)return;
   const n=Math.max(0,(num(l.ant)||0)-1);
   if(n<=0){
    j.lines=j.lines.filter(x=>x!==l);touch(j);save(j.id);
    const t=document.createElement('template');t.innerHTML=addBtnHTML(key,qp.classList.contains('qp-sm'));const btn=t.content.firstElementChild;qp.replaceWith(btn);
    animateQty(btn,-1);toast(`Tatt ut av «${jobTitle(j)}»`);
   }else{
    l.ant=toField(n);touch(j);save(j.id);qp.querySelector('.qp-n b').textContent=fmtA(n,2);animateQty(qp.querySelector('.qp-n'),-1);
   }
  }
  updateShell();refreshRow(key);
 });
 const actionsBefore99=enhancedAction;
 enhancedAction=function(act,b){
  const key=act==='catalog-add'?b.dataset.key:null,wasPlus=key&&b.textContent.trim()==='+ Jobb';
  const r=actionsBefore99(act,b);
  if(key&&wasPlus){setTimeout(()=>{swapToStepper(key,1);paintJobBadge(true);},0);}
  if(act==='new-job-quick'){openNewJob();return true;}
  if(act==='idag-start'){if(TimeMod&&TimeMod.start(S.activeJob&&S.jobs[S.activeJob]?S.activeJob:'')){toast('Klokka går');paintIdag();}return true;}
  if(act==='idag-note'){if(NoteMod&&NoteMod.open(b.dataset.v))location.hash='notater';return true;}
  if(act==='idag-job'){const j=activeJob();if(j){S.editId=j.id;S.picker=false;S.pickQ='';S.confirm=null;if(location.hash==='#jobber')go('jobber');else location.hash='jobber';}return true;}
  if(act==='pick-open'){openPick();return true;}
  return r;
 };

 /* ----- Ny jobb med ett trykk ----- */
 let njDialog=null;
 const NJ_SUGGEST=['Bad','Kjøkken','Bytte bereder','Varmepumpe','Lekkasje','Service','Radiator','Gulvvarme'];
 function openNewJob(){
  if(!njDialog){
   njDialog=document.createElement('dialog');njDialog.className='nj-dialog';njDialog.setAttribute('aria-labelledby','nj-title');
   njDialog.innerHTML=`<form method="dialog" class="nj-form" novalidate>
    <div class="nj-head"><h2 id="nj-title">Ny jobb</h2><button type="button" class="btn sm ghost" data-nj="close">Avbryt</button></div>
    <label class="nj-label" for="nj-name">Hva skal du gjøre?</label>
    <input id="nj-name" name="navn" autocomplete="off" maxlength="120" placeholder="F.eks. Bad hos Hansen" enterkeyhint="done">
    <div class="nj-chips" role="group" aria-label="Forslag">${NJ_SUGGEST.map(s=>`<button type="button" class="chip sm" data-nj-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>
    <label class="nj-label" for="nj-kunde">Kunde eller adresse</label>
    <input id="nj-kunde" name="kunde" autocomplete="off" maxlength="120" placeholder="F.eks. Storgata 4">
    <button type="submit" class="btn primary nj-go">Lag jobben</button>
    <p class="hint nj-hint">Delene du legger til med «+ Jobb» havner i denne jobben.</p>
   </form>`;
   document.body.appendChild(njDialog);
   njDialog.addEventListener('click',e=>{
    const s=e.target.closest('[data-nj-s]');
    if(s){const i=njDialog.querySelector('#nj-name');const cur=i.value.trim();i.value=cur&&!NJ_SUGGEST.includes(cur)?s.dataset.njS+' – '+cur:s.dataset.njS;i.focus();return;}
    if(e.target.closest('[data-nj="close"]')||e.target===njDialog)njDialog.close();
   });
   njDialog.querySelector('form').addEventListener('submit',e=>{
    e.preventDefault();
    const name=njDialog.querySelector('#nj-name').value.trim().slice(0,120),kunde=njDialog.querySelector('#nj-kunde').value.trim().slice(0,120);
    const d=new Date(),j=newJob({title:name||`Jobb ${d.getDate()}.${d.getMonth()+1}`});
    if(kunde){if(/\d/.test(kunde)&&/\s/.test(kunde))j.adresse=kunde;else j.kunde=kunde;}
    S.jobs[j.id]=j;S.activeJob=j.id;saveUI();save(j.id);njDialog.close();
    updateShell();paintJobBadge(false);
    if(S.view==='sok'){paintIdag(true);const q=$('#q');if(q)q.focus({preventScroll:true});}
    toast(`«${jobTitle(j)}» er klar. Søk etter deler og trykk «+ Jobb».`);
   });
  }
  njDialog.querySelector('#nj-name').value='';njDialog.querySelector('#nj-kunde').value='';
  njDialog.showModal();setTimeout(()=>njDialog.querySelector('#nj-name').focus(),50);
 }

 /* ----- «I dag» på startsiden ----- */
 const dur=ms=>{const m=Math.floor(ms/60000),h=Math.floor(m/60);return h?`${h} t ${m%60} min`:`${m} min`;};
 function idagHTML(){
  const j=activeJob(),jobs=Object.keys(S.jobs).length;
  const d0=new Date().toLocaleDateString('nb-NO',{weekday:'long',day:'numeric',month:'long'}),d=d0.charAt(0).toUpperCase()+d0.slice(1);
  let job;
  if(j){
   const t=totals(j),n=j.lines.length,pics=j.lines.map(l=>safeImg98(l.image)).filter(Boolean).slice(0,3);
   job=`<div class="idag-row idag-job"><button class="idag-main" data-act="idag-job"><span class="idag-ico">${pics.length?pics.map(s=>`<img src="${esc(s)}" alt="" loading="lazy" referrerpolicy="no-referrer">`).join(''):icon('briefcase')}</span><span class="idag-txt"><b>${esc(jobTitle(j))}</b><small>${n?`${n} ${n===1?'del':'deler'}`:'Ingen deler ennå – søk og trykk «+ Jobb»'}${t.money?' · '+kr(t.total):''}</small></span></button><button class="btn sm primary idag-new" data-act="new-job-quick">${icon('plus')} Ny jobb</button></div>`;
  }else{
   job=`<div class="idag-row idag-first"><span class="idag-ico idag-ico-accent">${icon('briefcase')}</span><span class="idag-txt"><b>${jobs?'Ingen aktiv jobb':'Lag din første jobb'}</b></span><button class="btn primary idag-new" data-act="new-job-quick">${icon('plus')} Ny jobb</button></div>`;
  }
  let clock='';
  if(TimeMod&&TimeMod.status){
   const st=TimeMod.status();
   if(st.running){const jt=S.jobs[st.jobId];clock=`<div class="idag-row"><a class="idag-main" href="#timer"><span class="idag-ico idag-ico-live">${icon('clock')}</span><span class="idag-txt"><b>${st.paused?'Pause':'Klokka går'} · <span data-idag-clock="${st.start}">${dur(st.ms)}</span></b><small>${jt?esc(jobTitle(jt)):'Uten jobb'} · startet ${new Date(st.start).toLocaleTimeString('nb-NO',{hour:'2-digit',minute:'2-digit'})}</small></span></a><a class="btn sm" href="#timer">Åpne</a></div>`;}
   else clock=`<div class="idag-row"><a class="idag-main" href="#timer"><span class="idag-ico">${icon('clock')}</span><span class="idag-txt"><b>Klokka står</b>${j?'<small>'+esc(jobTitle(j))+'</small>':''}</span></a><button class="btn sm" data-act="idag-start">${icon('play')} Start</button></div>`;
  }
  let note='';
  const nl=NoteMod&&NoteMod.latest?NoteMod.latest():null;
  if(nl)note=`<div class="idag-row"><button class="idag-main" data-act="idag-note" data-v="${esc(nl.id)}"><span class="idag-ico">${icon('note')}</span><span class="idag-txt"><b>${esc(nl.title||'Notat uten navn')}</b><small>${nl.items?`${nl.done} av ${nl.items} krysset av`:'Notat'}${nl.next?' · neste: '+esc(nl.next):''}</small></span></button><button class="btn sm" data-act="idag-note" data-v="${esc(nl.id)}">Åpne</button></div>`;
  const steps=!jobs?`<ol class="idag-steps"><li><b>1</b> Lag en jobb</li><li><b>2</b> Søk etter delen</li><li><b>3</b> Trykk «+ Jobb»</li></ol>`:'';
  const now=new Date(),eve=new Date(now.getFullYear(),11,24),days=Math.ceil((eve-new Date(now.getFullYear(),now.getMonth(),now.getDate()))/864e5);
  const jul=days>0&&days<=60?`<p class="idag-jul"><b>${days}</b> ${days===1?'dag':'dager'} til julaften</p>`:days===0?'<p class="idag-jul"><b>God jul!</b> Det er julaften</p>':(now.getMonth()===11||now.getMonth()===0&&now.getDate()<=6)?'<p class="idag-jul"><b>God jul</b> og godt nytt år!</p>':'';
  return `<section class="idag" id="idag" aria-label="I dag"><div class="idag-head"><h2>I dag</h2><span>${esc(d)}</span></div>${jul}<div class="idag-list">${job}${clock}${note}</div>${steps}</section>`;
 }
 function paintIdag(flash){
  const el=$('#idag');if(!el)return;
  const t=document.createElement('template');t.innerHTML=idagHTML();const fresh=t.content.firstElementChild;el.replaceWith(fresh);
  if(flash){const r=fresh.querySelector('.idag-job,.idag-first');if(r)animateQty(r,1);}
 }
 const viewSokBefore99=viewSok;
 viewSok=function(){
  const h=viewSokBefore99(),t=document.createElement('template');t.innerHTML=h;const f=t.content;
  const w=document.createElement('template');w.innerHTML=idagHTML();
  const after=f.querySelector('#rk-news-banner')||f.querySelector('#delfoto')||f.querySelector('.top-search');
  if(after)after.after(w.content);else f.prepend(w.content);
  return t.innerHTML;
 };
 setInterval(()=>{for(const el of $$('[data-idag-clock]')){const st=TimeMod&&TimeMod.status&&TimeMod.status();if(st&&st.running)el.textContent=dur(st.ms);}},30000);

 /* ----- Plukkliste: stor visning for lageret og med hansker ----- */
 let pickDialog=null,wake=null;
 function pickHTML(j){
  const gs=orderGroups(j),all=gs.flatMap(g=>g.lines),done=all.filter(l=>l.plukket).length,pct=all.length?Math.round(done/all.length*100):0;
  return `<div class="pk-head"><div><p class="pk-job">${esc(jobTitle(j))}</p><h2 id="pk-title">Plukkliste</h2></div><button type="button" class="btn primary" data-pk="close">Ferdig</button></div>
  <div class="pk-progress${done===all.length&&all.length?' pk-all':''}"><b>${done===all.length&&all.length?'Alt er plukket ✓':`${done} av ${all.length} plukket`}</b><span class="pk-bar"><i style="width:${pct}%"></i></span></div>
  <div class="pk-body">${gs.map(g=>`${gs.length>1?`<h3 class="pk-group">${esc(g.name)}</h3>`:''}<ul class="pk-list">${g.lines.map(l=>{const src=safeImg98(l.image);return `<li><button type="button" class="pk-row${l.plukket?' is-done':''}" data-pk-line="${esc(l.id)}" aria-pressed="${!!l.plukket}"><span class="pk-check" aria-hidden="true">${l.plukket?'✓':''}</span><span class="pk-img">${src?`<img src="${esc(src)}" alt="" referrerpolicy="no-referrer">`:icon('box')}</span><span class="pk-txt"><b>${esc(l.navn||'Uten beskrivelse')}</b><small>${esc(lineId(l,g)||'Uten nummer')}</small></span><span class="pk-qty">${fmtA(num(l.ant)||0,2)}<small>${esc(l.enhet||'stk')}</small>${stangText(l)?`<small>${esc(stangText(l))}</small>`:''}</span></button></li>`;}).join('')}</ul>`).join('')||'<p class="hint">Listen er tom.</p>'}</div>
  <div class="pk-foot"><button type="button" class="btn" data-pk="reset">Nullstill</button><button type="button" class="btn primary" data-pk="close">Ferdig</button></div>`;
 }
 function openPick(){
  const j=S.jobs[S.editId]||activeJob();if(!j)return;
  if(!pickDialog){
   pickDialog=document.createElement('dialog');pickDialog.className='pk-dialog';pickDialog.setAttribute('aria-labelledby','pk-title');document.body.appendChild(pickDialog);
   pickDialog.addEventListener('click',e=>{
    const jj=S.jobs[pickDialog.dataset.job];if(!jj)return;
    const row=e.target.closest('[data-pk-line]');
    if(row){const l=jj.lines.find(x=>x.id===row.dataset.pkLine);if(!l)return;l.plukket=!l.plukket;save(jj.id);const y=pickDialog.querySelector('.pk-body').scrollTop;pickDialog.innerHTML=pickHTML(jj);pickDialog.querySelector('.pk-body').scrollTop=y;const nr=pickDialog.querySelector(`[data-pk-line="${CSS.escape(l.id)}"]`);if(nr){animateQty(nr.querySelector('.pk-check'),l.plukket?1:-1);nr.focus({preventScroll:true});}return;}
    const a=e.target.closest('[data-pk]');if(!a)return;
    if(a.dataset.pk==='reset'){jj.lines.forEach(l=>delete l.plukket);save(jj.id);pickDialog.innerHTML=pickHTML(jj);}
    if(a.dataset.pk==='close')pickDialog.close();
   });
   pickDialog.addEventListener('close',()=>{try{wake&&wake.release();}catch(e){}wake=null;if(S.view==='jobber'&&S.editId)render();});
  }
  pickDialog.dataset.job=j.id;pickDialog.innerHTML=pickHTML(j);pickDialog.showModal();
  try{if(navigator.wakeLock)navigator.wakeLock.request('screen').then(w=>{wake=w;}).catch(()=>{});}catch(e){}
 }

 /* Knapp for plukkliste og «Bestill fra» i jobben */
 const viewJobBefore99=viewJob;
 viewJob=function(j){
  let h=viewJobBefore99(j);
  if(j.lines.length)h=h.replace(/(<section[^>]*data-sec="lines"[^>]*>[\s\S]*?<span class="hint" id="nlines">[^<]*<\/span>)/,`$1<button class="btn sm pk-open" data-act="pick-open">${icon('check')} Plukkliste</button>`);
  return h;
 };
 const KILDE_OPTS=()=>[...new Set(['Ahlsell','Brødrene Dahl','Heidenreich',...SOURCE_KEYS.map(k=>Catalogue.SOURCES[k].name)])];
 const lineBefore99=lineHTML;
 lineHTML=function(l){
  let h=lineBefore99(l);
  const opts=KILDE_OPTS();if(l.kilde&&!opts.includes(l.kilde))opts.push(l.kilde);
  const p='l-'+l.id;
  const sel=`<label class="mini" for="${p}-kilde">Bestill fra<select id="${p}-kilde" data-l="kilde"><option value="">Velg senere</option>${opts.map(o=>`<option${o===l.kilde?' selected':''}>${esc(o)}</option>`).join('')}</select></label>`;
  h=h.replace('<div class="rl-more-act">',sel+'<div class="rl-more-act">');
  if(l.plukket)h=h.replace('<span class="rl-meta" data-rl-meta>','<span class="rl-picked" title="Plukket">✓ Plukket</span><span class="rl-meta" data-rl-meta>');
  if((num(l.ant)||0)<=0)h=h.replace('<li class="line rl','<li class="rl-zero line rl');
  return h;
 };
 document.addEventListener('change',e=>{const t=e.target;if(t&&t.dataset&&t.dataset.l==='kilde'&&S.view==='jobber'&&S.editId)setTimeout(()=>{render();toast(t.value?'Bestilles fra '+t.value:'Grossist velges senere');},0);});
 setTimeout(()=>paintJobBadge(false),0);
}

/* ---------- Versjon 9.9: fargetemaer ---------- */
{
 const TEMA_KEY='rorkassa.tema.v1';
 const TEMA=[
  ['dypt','Dypt glass','Standard. Mørkt petrol med frostet glass, lyse glasskanter og kobber som eneste aksent.',{s:'#071a20',p:'rgba(255,255,255,.12)',l:'rgba(255,255,255,.2)',a:'#f2b48a',st:'linear-gradient(90deg,#0b2a30,#3a5a5e,#e27d43)'}],
  ['minimal','Minimal','Rent og rolig: svart toppfelt, hvit flate, svarte knapper, ingen pynt.',{s:'#ffffff',p:'#ffffff',l:'#e6e6e6',a:'#111111',st:'linear-gradient(90deg,#111,#111 30%,#fff 30%)'}],
  ['liquid','Liquid','Lyst flytende glass over et varmt rom med et blankt kobberrør. Hvite glassbobler for valgt.',{s:'#f3e8dc',p:'rgba(255,255,255,.8)',l:'#eadccd',a:'#c2581b',st:'linear-gradient(90deg,#ffd2ad,#e2551b,#8e3a14)'}],
  ['lys','Lys','Hvitt og rolig.',{s:'#f5f6f5',p:'#ffffff',l:'#e4e7e5',a:'#c0561b'}],
  ['apple','Apple','Følger Apples retningslinjer: systemfarger, lys og mørk modus, tekst som følger tekststørrelsen på iPhone, store trykkflater og glass bare på menyene.',{s:'#f2f2f7',p:'#ffffff',l:'#e5e5ea',a:'#b03a0a',st:'linear-gradient(90deg,#f2f2f7,#ffffff,#1c1c1e)'}],
  ['glass','Glass','Frostet glass over fordelerskapet. Menyen kan foldes inn.',{s:'#dfe4e0',p:'rgba(255,255,255,.85)',l:'#e1e5e2',a:'#ad4a1c',st:'linear-gradient(90deg,#fff,#d99a72,#fff)'}],
  ['retro','80-tall','Solnedgang og neon i sidemenyen.',{s:'linear-gradient(#2a1454,#110826)',p:'#ffffff',l:'#ece6f3',a:'#d6336c',st:'linear-gradient(90deg,#ff3cac,#ff7a59,#ffd23f)'}],
  ['fjord','Fjord','Rolig blått.',{s:'#f1f5f9',p:'#ffffff',l:'#e2e9ef',a:'#0a6db3'}],
  ['klassisk','Klassisk grønn','Slik Rørkassa så ut før.',{s:'#1f3a33',p:'#ffffff',l:'#e4e7e5',a:'#c0561b'}]
 ];
 const curTema=()=>document.documentElement.dataset.tema||'dypt';
 function syncThemeColor(){
  const m=document.querySelector('meta[name="theme-color"]');if(!m)return;
  const cs=getComputedStyle(document.documentElement),top=cs.getPropertyValue('--top-bg').trim();
  const solid=(top.match(/#[0-9a-f]{6}/i)||[])[0]||cs.getPropertyValue('--bg').trim();if(solid)m.content=solid;
 }
 window.RorkassaTema={apply:t=>applyTema(t,true),current:()=>document.documentElement.dataset.tema||'dypt'};
/* Bestillingsknappen (bestilling.js) leser og endrer jobbene gjennom denne */
window.RorkassaOrder={group:l=>lineGroup(l),kr:n=>kr(n),image:(l,jid)=>{try{return (window.RorkassaLineImage||(()=>''))(l,jid);}catch(e){return '';}},findImages:j=>{try{(window.RorkassaFindImages||(()=>{}))(j);}catch(e){}},fillPrices:j=>fillPrices(j),rememberPrice:(nrf,pris,x)=>rememberPrice(nrf,pris,x),priceFor:nrf=>priceFor(nrf),state:()=>S,jobs:()=>sortedJobs(),num:v=>num(v),field:n=>toField(n),touch:j=>touch(j),save:id=>save(id),saveUI:()=>saveUI(),orderText:j=>orderText(j),copy:(t,ok)=>copyText(t,ok),go:v=>go(v),render:()=>render(),toast:m=>toast(m)};
function applyTema(t,persist=true){
  if(!TEMA.some(x=>x[0]===t))t='dypt';
  document.documentElement.dataset.tema=t;
  if(persist){try{localStorage.setItem(TEMA_KEY,t);}catch(e){}}
  syncThemeColor();
 }
 const applyThemeBefore99=applyTheme;
 applyTheme=function(){const r=applyThemeBefore99.apply(this,arguments);syncThemeColor();return r;};
 const temaHTML=()=>`<div class="field tema-field"><span class="lbl" id="tema-lbl">Fargetema</span><div class="tema-grid" role="radiogroup" aria-labelledby="tema-lbl">${TEMA.map(([k,n,d,c])=>`<button type="button" class="tema-opt" role="radio" data-tema-opt="${k}" aria-checked="${curTema()===k}"><span class="tema-sw" style="--s:${c.s};--p:${c.p};--l:${c.l};--a:${c.a};--st:${c.st||'transparent'}" aria-hidden="true"><i></i><span><em></em><em></em><em></em></span></span><b>${n}</b><small>${d}</small></button>`).join('')}</div></div>`;
 const settingsBefore99=viewOppsett;
 viewOppsett=function(){
  const t=document.createElement('template');t.innerHTML=settingsBefore99.apply(this,arguments);
  const sel=t.content.querySelector('#theme-select'),field=sel&&sel.closest('.field');
  if(field){const w=document.createElement('template');w.innerHTML=temaHTML();field.after(w.content);}
  return t.innerHTML;
 };
 document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('[data-tema-opt]');if(!b)return;
  applyTema(b.dataset.temaOpt);
  for(const o of $$('[data-tema-opt]'))o.setAttribute('aria-checked',String(o===b));
  const n=TEMA.find(x=>x[0]===b.dataset.temaOpt);toast(b.dataset.temaOpt.startsWith('jul')?'God jul! Tema: '+(n?n[1]:''):'Tema: '+(n?n[1]:''));
 });
 applyTema(curTema(),false);
}

/* ---------- Versjon 9.9: talesøk – si hva du trenger (for bilen) ---------- */
{
 const SRV=window.SpeechRecognition||window.webkitSpeechRecognition||null;
 Object.assign(I,{mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>'});
 const WORDNUM={tolv:'12',femten:'15',atten:'18',tjueto:'22','tjue to':'22','tjueåtte':'28','tjue åtte':'28',trettito:'32','tretti to':'32',trettifem:'35','tretti fem':'35','førtito':'42','førti to':'42','førti':'40',femti:'50',femtifire:'54','femti fire':'54','syttifem':'75','sytti fem':'75','hundreogti':'110','hundre og ti':'110'};
 const T_=String.raw`(?:tommes?|tommer|tomme|toms?|tom)`;
 /* ----- 9.9.5: retter ord talegjenkjenningen hører feil («kopper» → kobber) ----- */
 const VOCAB=new Set(('akkumulatortank aktuator alarmventil albue anboringsklammer armatur avherding avlufter avløp avløpspumpe avløpsrør avstengning badekar ballofix batteri bend bereder betjeningsplate blandebatteri blandeventil brannslange bunnventil dusj dusjbatteri dusjsett dusjslange ekspansjonskar endelokk fettutskiller filter fittings fleksislange flens fordeler fordelerskap forkrommet forminskning galvanisert gatekran gjengedeler gjenger gjengetape gjengetetting grenrør gulvsluk gulvvarme gulvvarmefordeler gulvvarmerør hovedstoppekran hylse innbyggingssisterne isolasjon kapillar kappe kjøkkenbatteri kjøkkenkum klammer klemring klemringskobling kobber kobberrør kobling kompositt komposittrør kran kulekran kuleventil kumlokk kvernpumpe lekkasjestopper lodde loddebend loddefittings luftemaskin lufteventil manometer mansjett messing muffe mutter nippel overgang overgangsnippel overgangsmuffe pakning pakningssett partikkelfilter pex plugg press pressdeler presskobling pressverktøy profipress pumpe radiator radiatorventil reduksjon reduksjonsmuffe reduksjonsnippel reduksjonsventil rett returventil rillekobling romtermostat rustfri rør rørbend rørisolasjon rørklammer rørkappe røroppheng sandfang servant servantbatteri sikkerhetsventil sirkulasjonspumpe sisterne slange sluk smussutskiller sprinkler sprinklerhode stakeluke stengeventil stoppekran støpejern støttehylse sveisebend t-stykke t-rør teflon termostat termostatbatteri termostathode tilbakeslagsventil tilbakestrømningssikring toalett rør-i-rør trykkmåler trykkreduksjonsventil urinal utslagsvask vannfilter vannfordeler vannlås vannmåler varmekabel varmepumpe varmtvannsbereder vaskemaskinkran veggboks ventil vinkel vinkelventil').split(' '));
 const KEEP=new Set(('og så med uten til på for av fra som den det denne dette noen litt sånn også pluss neste ferdig angre stykk stykker stk meter mm millimeter tomme tommer tommes halv kvart grader rett lang lange kort korte hvit hvitt svart sort grå liten lite stor stort store ny nye gammel inne ute utvendig innvendig hann hunn ytre indre dobbel enkel rund lav høy vegg gulv tak bad kjøkken vask varm kald varmt kaldt vann gass olje luft fra halvannen trekvart femkvart pakke pakker rull boks sett par lengde vanlig samme annen andre første siste geberit gustavsberg porsgrund grundfos wilo uponor roth danfoss viega oras tapwell mora hansgrohe grohe damixa børma purmo nibe flamco tece pipelife wavin sanipex tyco viking victaulic armatec heidenreich ahlsell dahl onninen mapress sanpress jafo jaspi altech lyngson korado vaillant isoterm frico froster trenger trengs behøver mangler ønsker deretter etterpå bestille hente finne søke søk kanskje gjerne takk tusen egentlig fortsatt greie dings sånne skal vil leter etter meg hei hallo okei bare altså liksom type typ stykke helt nesten akkurat omtrent cirka ganger').split(' '));
 const ph=w=>w.replace(/ch|ck|c|q/g,'k').replace(/w/g,'v').replace(/z/g,'s').replace(/x/g,'ks').replace(/ph/g,'f').replace(/th/g,'t').replace(/aa/g,'å').replace(/p/g,'b').replace(/([a-zæøå])\1+/g,'$1');
 const VPH=[...VOCAB].map(w=>[w,ph(w)]);
 function lev(a,b,max){
  if(a===b)return 0;if(Math.abs(a.length-b.length)>max)return max+1;
  let prev=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){const cur=[i];let low=i;for(let j=1;j<=b.length;j++){cur[j]=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));if(cur[j]<low)low=cur[j];}if(low>max)return max+1;prev=cur;}
  return prev[b.length];
 }
 function nearest(w){
  if(w.length<4||VOCAB.has(w)||KEEP.has(w)||/\d/.test(w))return null;
  const p=ph(w),lim=p.length>=11?3:p.length>=7?2:1;
  let best=null,bd=lim+1;
  for(const [v,vp] of VPH){
   if(Math.abs(vp.length-p.length)>lim)continue;
   if(lim<2&&vp[0]!==p[0])continue;
   const d=lev(p,vp,lim);
   if(d<bd||(d===bd&&best&&Math.abs(v.length-w.length)<Math.abs(best.length-w.length))){bd=d;best=v;}
  }
  return bd<=lim?best:null;
 }
 const MISHEAR=[
  [/\b(?:ventil(?:er)?\s+(?:til|mot|for)\s+(?:til\s*)?bake?\s*slag|(?:til\s*)?bake\s*slags?\s*ventil(?:er)?|bakslags?\s*ventil(?:er)?|tilbake\s*slags?\s*ventil(?:er)?|tilbakeslag\s*ventil(?:er)?|tilbakeslagventil(?:er)?|en\s*veis\s*ventil(?:er)?|enveisventil(?:er)?)\b/g,' tilbakeslagsventil '],
  [/\b(?:kopper|copper|cobber|kobbe|kober|kåber|kåper|kobbar|cupper|kobbers)\b/g,' kobber '],
  [/\bkobber\s+rør\b/g,' kobberrør '],
  [/\b(?:mesing|messig|messin|massing|messingen|messinga|messings)\b/g,' messing '],
  [/\b(?:pres|prees|presse)\b(?!\s*verktøy)/g,' press '],
  [/\b(?:peks|pecs|pecks|pæks|pe\s?eks|p\s?e\s?x)\b/g,' pex '],
  [/\b(?:t|te|tee)\s*-?\s*stykke(?:r)?\b/g,' t-stykke '],
  [/\b(?:albu|alboge|albuer)\b/g,' albue '],
  [/\b(?:nipple|nipel|nipler)\b/g,' nippel '],
  [/\b(?:muffa|mufe|muffer)\b/g,' muffe '],
  [/\bover\s+gang\b/g,' overgang '],
  [/\brør\s+i\s+rør\b/g,' rør-i-rør '],
  [/\b(?:kapilær|kapiller|kapilar|kapilla|kappilar|kapillær)\b/g,' kapillar '],
  [/\brust\s*fri(?:tt|e)?\b/g,' rustfri '],
  [/\bfor\s*kromm?(?:et|a)\b/g,' forkrommet '],
  [/\b(?:ballo\s*fi(?:x|ks)|balofi(?:x|ks)|ballofiks|bellofix)\b/g,' ballofix '],
  [/\b(?:gebrit|geberitt|gebe\s*rit)\b/g,' geberit '],
  [/\b(?:grunnfos|grundfoss|grunn\s*foss)\b/g,' grundfos '],
  [/\b(?:upponor|u\s*pon\s*or)\b/g,' uponor '],
  [/\bvann\s+(lås|måler|filter|fordeler)\b/g,' vann$1 '],
  [/\bklem\s*rings?\b/g,' klemring ']
 ];
 const JOIN=/^(?:ventil(?:er)?|kran(?:er)?|rør|pumpe(?:r)?|batteri(?:er)?|kobling(?:er)?|muffe(?:r)?|nippel|bend|stykke|bereder|fordeler|filter|termostat|hode|sisterne|sluk|kar|skap|måler|lås)$/;
 function fixPhrases(s){
  let t=' '+String(s||'').toLowerCase()+' ';
  for(const [re,to] of MISHEAR)t=t.replace(re,to);
  return t;
 }
 function fixTokens(s){
  const w=String(s||'').trim().split(/\s+/).filter(Boolean),out=[];
  for(let i=0;i<w.length;i++){
   const a=w[i],b=w[i+1];
   /* «sikkerhets ventil» → sikkerhetsventil, «sirkulasjons pumpe» → sirkulasjonspumpe */
   if(b&&JOIN.test(b)&&a.length>=3&&!/\d/.test(a)&&!KEEP.has(a)){
    const c1=a+b,c2=a.endsWith('s')?'':a+'s'+b,hit=VOCAB.has(c1)?c1:c2&&VOCAB.has(c2)?c2:(nearest(c1)||(c2&&nearest(c2)));
    if(hit&&hit.length>=b.length+3){out.push(hit);i++;continue;}
   }
   out.push(nearest(a)||a);
  }
  return out.join(' ');
 }
 const fixSpoken=s=>fixTokens(fixPhrases(s));
 function vocabHits(s){let n=0;for(const w of fixPhrases(s).split(/[^a-zæøå0-9-]+/))if(VOCAB.has(w))n++;return n;}
 function spokenToQuery(t){
  let s=' '+String(t||'').toLowerCase().replace(/[.,!?;:]/g,' ').replace(/\s+/g,' ')+' ';
  s=fixPhrases(s);
  s=s.replace(/\b(?:jeg|vi)\s+(?:vil\s+ha|skal\s+ha|trenger|må\s+ha|ønsker|ser\s+etter|leter\s+etter)\b/g,' ')
     .replace(/\b(?:kan\s+du|vennligst|takk|finn|finne|søk\s+etter|søk\s+på|let\s+etter|gi\s+meg|hei|rørkassa)\b/g,' ');
  for(const [w,n] of Object.entries(WORDNUM))s=s.replace(new RegExp('\\b'+w+'\\b','g'),n);
  const IN=[
   [new RegExp(String.raw`\b(?:en\s+og\s+en\s+halv|halvannen)\s*${T_}?`,'g'),' 1 1/2" '],
   [new RegExp(String.raw`\b(?:en\s+og\s+en\s+kvart|fem\s*kvart)\s*${T_}?`,'g'),' 1 1/4" '],
   [new RegExp(String.raw`\btre\s*kvarts?\s*${T_}?`,'g'),' 3/4" '],
   [new RegExp(String.raw`\btrekvarts?\s*${T_}?`,'g'),' 3/4" '],
   [new RegExp(String.raw`\btre\s*åttende(?:dels?)?\s*${T_}?`,'g'),' 3/8" '],
   [new RegExp(String.raw`\b(?:en\s+)?halv\s*${T_}`,'g'),' 1/2" '],
   [new RegExp(String.raw`\bhalv${T_}`,'g'),' 1/2" '],
   [new RegExp(String.raw`\b(?:en\s+)?kvart\s*${T_}`,'g'),' 1/4" '],
   [new RegExp(String.raw`\bkvart${T_}`,'g'),' 1/4" '],
   [new RegExp(String.raw`\b(?:en|ett|1)\s*${T_}\b`,'g'),' 1" '],
   [new RegExp(String.raw`\ben${T_}\b`,'g'),' 1" '],
   [new RegExp(String.raw`\b(?:to|2)\s*${T_}\b`,'g'),' 2" '],
   [new RegExp(String.raw`\bto${T_}\b`,'g'),' 2" '],
   [new RegExp(String.raw`(\d+\s*/\s*\d+)\s*${T_}\b`,'g'),' $1" '],
   [new RegExp(String.raw`(\d+)\s*${T_}\b`,'g'),' $1" ']
  ];
  for(const [re,to] of IN)s=s.replace(re,to);
  s=s.replace(/(\d)\s*milli?meters?\b/g,'$1 mm').replace(/(\d)\s*meters?\b/g,'$1 m').replace(/(\d)\s*grader?s?\b/g,'$1°')
     .replace(/\bnitti\s*grader?s?\b/g,'90°').replace(/\bførtifem\s*grader?s?\b/g,'45°').replace(/\b(\d+)\s*graders\b/g,'$1°');
  s=s.replace(/(\d)\s*\/\s*(\d)/g,'$1/$2').replace(/"\s*"/g,'"');
  s=s.replace(/\b(?:en|ei|et|ett|med|som|er|til|av|i|på|for|den|det|litt|sånn|noen|stykk|stk)\b/g,' ');
  s=s.replace(/\s+/g,' ').trim();
  s=s.replace(/^(?:to|tre|fire|fem|seks|sju|syv|åtte|ni|ti|tolv|\d{1,2})\s+(?=[a-zæøå])/,'');
  s=fixTokens(s).replace(/\s+/g,' ').trim();
  return s.slice(0,100);
 }
 function splitParts(t){
  let s=' '+String(t||'').toLowerCase().replace(/\s*[,;]\s*/g,' neste ').replace(/\.(?=\s|$)/g,' neste ').replace(/\s+/g,' ')+' ';
  s=s.replace(/\ben\s+og\s+en\s+halv\b/g,'halvannen').replace(/\ben\s+og\s+en\s+kvart\b/g,'femkvart').replace(/\bhundre\s+og\s+ti\b/g,'hundreogti');
  return s.split(SEP_S).map(x=>x.replace(/^\s*(?:neste|og)\s+/,'').trim()).filter(x=>x.length>1&&!/^(?:neste|og|og så)$/.test(x));
 }
 /* Mikrofonen i søkefeltet og en stor «Si hva du trenger»-knapp */
 const viewSokBeforeVoice=viewSok;
 viewSok=function(){
  const t=document.createElement('template');t.innerHTML=viewSokBeforeVoice();const f=t.content;
  const search=f.querySelector('.top-search .search');
  if(search&&!search.querySelector('.voice-trigger')){
   const w=document.createElement('template');w.innerHTML=`<button type="button" class="voice-trigger" data-voice="start" aria-label="Snakk inn det du leter etter" title="Snakk inn det du leter etter">${icon('mic')}</button>`;
   const cam=search.querySelector('.delfoto-trigger');if(cam)cam.before(w.content);else search.appendChild(w.content);
  }
  const ex=f.querySelector('.top-search .search-examples');
  if(ex&&!ex.querySelector('.voice-chip')){const w=document.createElement('template');w.innerHTML=`<button type="button" class="example-chip voice-chip" data-voice="start">${icon('mic')} Si hva du trenger</button>`;ex.prepend(w.content);}
  return t.innerHTML;
 };
 /* ----- Bestill med stemmen: si mange deler etter hverandre (for bilen) -----
    «Neste» (eller en pause) = ny del · «Angre» = fjern siste · «Ferdig» = legg alt i jobben */
 const QTY_WORDS={en:1,ett:1,ei:1,to:2,tre:3,fire:4,fem:5,seks:6,sju:7,syv:7,'åtte':8,ni:9,ti:10,elleve:11,tolv:12,femten:15,tjue:20,'et par':2,'ett par':2};
 const SIZE_NEXT=/^(?:halv|kvart|trekvart|tre\s*kvart|tommes?|tommer|tomme|toms?|tom|og\s+en)/;
 function parsePart(raw){
  let t=' '+String(raw||'').toLowerCase().replace(/[.,!?;:]/g,' ').replace(/\s+/g,' ').trim()+' ';
  let ant=null,enhet='stk';
  // «seks meter kobberrør» / «kobberrør 22 seks meter»
  const mm=t.match(/(?:^|\s)(\d+(?:[.,]\d+)?|en|ett|to|tre|fire|fem|seks|sju|syv|åtte|ni|ti|tolv|femten|tjue)\s*meter\b/);
  if(mm){ant=/\d/.test(mm[1])?Number(mm[1].replace(',','.')):QTY_WORDS[mm[1]];enhet='m';t=t.replace(mm[0],' ');}
  if(ant==null){
   const lead=t.trim().match(/^(et par|ett par|\d{1,3}|en|ett|ei|to|tre|fire|fem|seks|sju|syv|åtte|ni|ti|elleve|tolv|femten|tjue)\s+(?:stykk(?:er)?\s+|stk\s+)?(.*)$/);
   if(lead&&!SIZE_NEXT.test(lead[2])){ant=/\d/.test(lead[1])?Number(lead[1]):QTY_WORDS[lead[1]];t=' '+lead[2]+' ';}
  }
  const q=spokenToQuery(t);
  return q&&q.length>=2?{navn:q,ant:ant&&ant>0?ant:1,enhet,raw:String(raw||'').trim()}:null;
 }
 const SEP=/\b(?:neste|ny del|nytt punkt|og så)\b/i, DONE=/\b(?:ferdig|det var alt|det er alt|stopp|avslutt)\b/i, UNDO=/\b(?:angre|slett siste|fjern siste)\b/i;
 const VO={items:[],buffer:'',rec:null,el:null,pause:null,on:false,jobId:''};
 function voHTML(live){
  const j=S.jobs[VO.jobId];
  return `<div class="vo-in">
   ${SRV&&VO.on?'<span class="vs-rec"><i></i><span>Tar opp</span></span>':''}<div class="vo-top"><b>Bestill med stemmen</b><span>${j?'til «'+esc(jobTitle(j))+'»':'til en ny jobb'}</span></div>
   ${SRV?`<button type="button" class="vs-mic is-on" data-vo="done" aria-label="Ferdig">${icon('mic')}</button>
   <p class="vo-hint">Si delen. Si <b>«neste»</b> før neste del, og <b>«ferdig»</b> til slutt. «Angre» fjerner siste.</p>
   <p class="vo-live" aria-live="polite">${live?'«'+esc(live)+'»':'Lytter …'}</p>`
   :`<p class="vo-hint">Trykk på mikrofonen på tastaturet og si delene. Én del per linje, eller si «neste» mellom dem.</p>
   <textarea class="vo-text" rows="5" placeholder="Kuleventil halv tomme&#10;To bend 22 millimeter&#10;Seks meter kobberrør 22"></textarea>`}
   <ol class="vo-list">${VO.items.map(it=>`<li><b>${fmtA(it.ant,2)} ${esc(it.enhet)}</b><span>${esc(it.navn)}</span></li>`).join('')}</ol>
   <div class="vs-act"><button type="button" class="btn" data-vo="${VO.items.length?'undo':'cancel'}">${VO.items.length?'Angre siste':'Avbryt'}</button><button type="button" class="btn primary" data-vo="done">${VO.items.length?`Legg ${VO.items.length} ${VO.items.length===1?'del':'deler'} i jobben`:'Ferdig'}</button></div>
  </div>`;
 }
 function voPaint(live){if(!VO.el)return;const ta=VO.el.querySelector('.vo-text'),keep=ta?ta.value:null;VO.el.innerHTML=voHTML(live);if(keep!=null){const n=VO.el.querySelector('.vo-text');if(n){n.value=keep;}}}
 function commitBuffer(){
  const parts=VO.buffer.split(SEP).map(x=>x.trim()).filter(Boolean);VO.buffer='';
  for(const p of parts){const it=parsePart(p);if(it)VO.items.push(it);}
 }
 function handleFinal(text){
  let t=String(text||'');
  if(UNDO.test(t)){const before=t.split(UNDO)[0];VO.buffer+=' '+before;commitBuffer();VO.items.pop();t=t.split(UNDO).slice(1).join(' ');}
  if(DONE.test(t)){VO.buffer+=' '+t.split(DONE)[0];commitBuffer();voFinish();return;}
  VO.buffer+=' '+t;
  if(SEP.test(VO.buffer)){const segs=VO.buffer.split(SEP);VO.buffer=segs.pop();for(const p of segs){const it=parsePart(p);if(it)VO.items.push(it);}}
  clearTimeout(VO.pause);VO.pause=setTimeout(()=>{if(VO.buffer.trim()){commitBuffer();voPaint('');}},2600);
  voPaint('');
 }
 function voListen(){
  if(!SRV||!VO.on)return;
  const r=new SRV();VO.rec=r;r.lang='nb-NO';r.interimResults=true;r.continuous=true;r.maxAlternatives=3;r._start=Date.now();r._f=[];
  r.onresult=e=>{let interim='';for(let i=e.resultIndex;i<e.results.length;i++){const res=e.results[i],tx=(res[0]&&res[0].transcript)||'';if(res.isFinal){const t2=pickAlt(res);if(r._f[i]===t2)continue;const fr=freshPart(r._f[i]!=null?r._f[i]:r._f[i-1],t2);r._f[i]=t2;if(fr.trim())handleFinal(fr);}else interim+=tx;}
   if(interim&&VO.el){const l=VO.el.querySelector('.vo-live');if(l)l.textContent='«'+(VO.buffer+' '+interim).trim()+'»';}};
  r.onerror=e=>{const m={'not-allowed':'Rørkassa fikk ikke bruke mikrofonen. Tillat mikrofon for nettsiden i innstillingene på telefonen.','service-not-allowed':'Tale er ikke tilgjengelig her. Bruk mikrofonen på tastaturet.','audio-capture':'Fant ingen mikrofon.','network':'Talegjenkjenning trenger nett.'}[e.error];if(m){VO.on=false;toast(m);}};
  r.onend=()=>{if(VO.rec!==r)return;VO.rec=null;if(VO.buffer.trim()){commitBuffer();voPaint('');}if(VO.on&&Date.now()-r._start<10*60e3){try{voListen();}catch(err){}}};
  try{r.start();}catch(err){VO.on=false;toast('Kunne ikke starte mikrofonen.');}
 }
 function voStop(){VO.on=false;clearTimeout(VO.pause);if(VO.rec){try{VO.rec.stop();}catch(e){}VO.rec=null;}}
 function voClose(){voStop();if(VO.el){VO.el.remove();VO.el=null;}document.documentElement.classList.remove('vo-open');}
 function voFinish(){
  voStop();
  const ta=VO.el&&VO.el.querySelector('.vo-text');
  if(ta&&ta.value.trim()){for(const line of ta.value.split(/\n+/))for(const p of line.split(SEP)){const it=parsePart(p);if(it)VO.items.push(it);}}
  if(VO.buffer.trim())commitBuffer();
  const items=VO.items.slice();voClose();
  if(!items.length){cue('stop');toast('Ingen deler ble lagt til.');return;}
  cue('done');buzz(true);
  let j=S.jobs[VO.jobId];if(!j)j=ensureActive();
  for(const it of items)j.lines.push({id:newId(),nrf:'',navn:it.navn.slice(0,200),ant:toField(it.ant),enhet:it.enhet,innpris:'',paslag:S.settings.paslag||'',voice:true});
  touch(j);save(j.id);updateShell();
  const msg=`${items.length} ${items.length===1?'del':'deler'} lagt i «${jobTitle(j)}». Velg riktig del når du står stille.`;
  toast(msg);
  try{if(window.speechSynthesis&&window.SpeechSynthesisUtterance){const u=new SpeechSynthesisUtterance(`${items.length} ${items.length===1?'del':'deler'} er lagt i jobben.`);u.lang='nb-NO';speechSynthesis.speak(u);}}catch(e){}
  try{window.RorkassaActivity&&window.RorkassaActivity.action('bestill-med-stemmen');}catch(e){}
  if(S.view==='jobber'||S.view==='sok')render();
 }
 function voOpen(){
  voClose();VO.items=[];VO.buffer='';VO.jobId=S.jobs[S.activeJob]?S.activeJob:'';VO.on=true;
  VO.el=document.createElement('div');VO.el.className='vo-sheet';VO.el.setAttribute('role','dialog');VO.el.setAttribute('aria-label','Bestill med stemmen');
  document.body.appendChild(VO.el);document.documentElement.classList.add('vo-open');voPaint('');
  if(SRV){cue('start');buzz(true);voListen();}else setTimeout(()=>{const ta=VO.el&&VO.el.querySelector('.vo-text');if(ta)ta.focus();},60);
 }
 document.addEventListener('click',e=>{
  const s=e.target.closest&&e.target.closest('[data-vo-start]');if(s){e.preventDefault();voOpen();return;}
  const b=e.target.closest&&e.target.closest('[data-vo]');if(!b)return;e.preventDefault();
  const a=b.dataset.vo;
  if(a==='cancel'){const had=VO.on;voClose();if(had&&SRV)cue('stop');}
  if(a==='undo'){VO.items.pop();voPaint('');buzz(false);}
  if(a==='done')voFinish();
 });
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&VO.el)voClose();});

 /* Deler sagt i bilen: «Finn delen» søker, og «+ Jobb» bytter ut linjen med riktig del */
 const VR={job:'',line:'',navn:'',ant:1,enhet:'stk'};
 const lineBeforeVoice=lineHTML;
 lineHTML=function(l){
  let h=lineBeforeVoice(l);
  if(l.voice&&!l.nrf&&!l.artnr)h=h.replace(/<span class="rl-meta" data-rl-meta>[^<]*<\/span>/,`<span class="rl-meta rl-voice" data-rl-meta>${icon('mic')} Sagt i bilen</span><button type="button" class="rl-find" data-act="voice-find" data-v="${esc(l.id)}">${icon('search')} Finn delen</button>`);
  return h;
 };
 document.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset||t.dataset.l!=='nrf'||!t.value.trim())return;const li=t.closest('[data-line]'),j=S.jobs[S.editId],l=li&&j&&j.lines.find(x=>x.id===li.dataset.line);if(l&&l.voice){delete l.voice;save(j.id);}});
 const actionsBeforeVoice=enhancedAction;
 enhancedAction=function(act,b){
  if(act==='voice-find'){
   const j=S.jobs[S.editId]||S.jobs[S.activeJob],l=j&&j.lines.find(x=>x.id===b.dataset.v);if(!l)return true;
   Object.assign(VR,{job:j.id,line:l.id,navn:l.navn,ant:num(l.ant)||1,enhet:l.enhet||'stk'});
   if(S.activeJob!==j.id){S.activeJob=j.id;saveUI();}
   searchFor(l.navn,false);setTimeout(()=>{paintVR();const bar=document.querySelector('.vr-bar');if(bar)bar.scrollIntoView({behavior:'smooth',block:'center'});},180);return true;
  }
  if(act==='voice-find-cancel'){VR.line='';paintVR();return true;}
  if(act==='catalog-add'&&VR.line){
   const j=S.jobs[VR.job],ph=j&&j.lines.find(x=>x.id===VR.line),v=record(b.dataset.key);
   if(!j||!ph||!v){VR.line='';return actionsBeforeVoice(act,b);}
   const findL=()=>j.lines.find(l=>v.nrf&&l.nrf===v.nrf)||j.lines.find(l=>!v.nrf&&v.artnr&&l.artnr===v.artnr&&(!v.kilde||l.kilde===v.kilde));
   const had=findL(),before=had?num(had.ant)||0:0;
   if(S.activeJob!==j.id){S.activeJob=j.id;saveUI();}
   const r=actionsBeforeVoice(act,b);
   const now=findL();
   if(now&&now!==ph){now.ant=toField(before+(VR.ant||1));if(ph.enhet==='m'&&now.enhet!=='m'&&!before)now.enhet=ph.enhet;
    const at=j.lines.indexOf(ph);j.lines=j.lines.filter(x=>x!==ph&&x!==now);j.lines.splice(Math.max(0,Math.min(at,j.lines.length)),0,now);touch(j);save(j.id);
    toast(`«${VR.navn}» er byttet med ${now.navn}`);VR.line='';
    setTimeout(()=>{S.editId=j.id;S.picker=false;S.pickQ='';S.confirm=null;if(location.hash==='#jobber')go('jobber');else location.hash='jobber';},350);
   }
   return r;
  }
  return actionsBeforeVoice(act,b);
 };
 function paintVR(){
  let bar=document.querySelector('.vr-bar');
  const show=VR.line&&S.view==='sok';document.documentElement.classList.toggle('vr-on',!!show);
  if(!show){if(bar)bar.remove();if(typeof paintBar==='function')paintBar();return;}
  if(!bar){bar=document.createElement('div');bar.className='vr-bar';bar.setAttribute('role','region');document.body.appendChild(bar);if(typeof paintBar==='function')paintBar();}
  bar.innerHTML=`<span>${icon('mic')}</span><p><b>Velg riktig del for «${esc(VR.navn)}»</b><small>${fmtA(VR.ant,2)} ${esc(VR.enhet)} · trykk «+ Jobb» på riktig treff, så byttes linjen ut</small></p><button type="button" class="btn sm" data-act="voice-find-cancel">Avbryt</button>`;
 }
 /* Mens du velger del for en linje: vis alltid «+ Jobb», ikke antall-telleren */
 const rowBeforeVoice=rowMarkup;
 rowMarkup=function(item){if(!VR.line)return rowBeforeVoice(item);const keep=S.activeJob;S.activeJob='__velg__';try{return rowBeforeVoice(item);}finally{S.activeJob=keep;}};
 /* Inngangene: «I dag» og materiallisten */
 const viewSokBeforeVO=viewSok;
 viewSok=function(){
  const t=document.createElement('template');t.innerHTML=viewSokBeforeVO();const f=t.content;
  const list=f.querySelector('#idag .idag-list');
  if(list){const w=document.createElement('template');w.innerHTML=`<div class="idag-row idag-voice"><button class="idag-main" data-vo-start><span class="idag-ico idag-ico-accent">${icon('mic')}</span><span class="idag-txt"><b>Bestill med stemmen</b></span></button><button class="btn sm" data-vo-start>${icon('mic')} Start</button></div>`;const first=list.querySelector('.idag-row');if(first)first.after(w.content);else list.prepend(w.content);}
  return t.innerHTML;
 };
 const viewJobBeforeVO=viewJob;
 viewJob=function(j){
  return viewJobBeforeVO(j).replace(/(<button class="btn" data-act="line-add">)/,`<button class="btn" data-vo-start>${icon('mic')} Snakk inn deler</button>$1`);
 };
 /* ----- 9.9.5: talesøket lytter til du er ferdig, tar mange deler og går gjennom dem én for én ----- */
 Object.assign(I,{chevL:'<path d="m14.5 6-6 6 6 6"/>',chevR:'<path d="m9.5 6 6 6-6 6"/>',chevD:'<path d="m6 9.5 6 6 6-6"/>'});
 const buzz=s=>{try{I.haptic&&I.haptic(s);}catch(e){}};
 const isIOSv=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 /* Lydsignaler: lyst «pling» når den begynner å ta opp, to toner når den søker, dypere tone ved stopp */
 const CUE={ac:null};
 function cue(kind){
  try{
   const A=window.AudioContext||window.webkitAudioContext;if(!A)return;
   if(!CUE.ac)CUE.ac=new A();const ac=CUE.ac;if(ac.state==='suspended')ac.resume();
   const seq={start:[[784,0,.11],[1175,.12,.16]],done:[[988,0,.1],[1319,.11,.18]],stop:[[740,0,.1],[494,.11,.16]],error:[[330,0,.16],[262,.18,.22]]}[kind]||[];
   const t0=ac.currentTime+.02;
   for(const [f,at,d] of seq){
    const o=ac.createOscillator(),g=ac.createGain();o.type='sine';o.frequency.value=f;
    g.gain.setValueAtTime(0,t0+at);g.gain.linearRampToValueAtTime(.2,t0+at+.015);g.gain.exponentialRampToValueAtTime(.0005,t0+at+d);
    o.connect(g);g.connect(ac.destination);o.start(t0+at);o.stop(t0+at+d+.05);
   }
  }catch(e){}
 }
 function say(text){try{if(!window.speechSynthesis||!window.SpeechSynthesisUtterance)return;speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang='nb-NO';u.rate=1.05;speechSynthesis.speak(u);}catch(e){}}
 /* Velg det alternativet fra talegjenkjenningen som ligner mest på rørleggerord */
 function pickAlt(res){
  if(!res||!res.length)return '';
  let best=res[0].transcript||'',score=-1;
  for(let k=0;k<res.length;k++){const tx=res[k].transcript||'';const sc=(res[k].confidence||0)+.35*vocabHits(tx)-k*.05;if(sc>score){score=sc;best=tx;}}
  return best;
 }
 const normW=s=>String(s||'').toLowerCase().replace(/[.,!?;:]/g,' ').trim().split(/\s+/).filter(Boolean);
 /* Android kan sende samme setning flere ganger, med litt mer for hver gang: behold bare det nye */
 function freshPart(prev,tx){
  if(!prev)return tx;const a=normW(prev),b=normW(tx);
  if(a.join(' ')===b.join(' '))return '';
  if(b.length>a.length&&a.every((w,i)=>b[i]===w))return b.slice(a.length).join(' ');
  return tx;
 }
 const SEP_S=/\s+(?:og så|og|pluss|deretter|neste|ny del|samt|i tillegg)\s+/;
 const LEAD_SEP=/^\s*(?:og så|og|pluss|deretter|neste|ny del|samt)\b/,TAIL_SEP=/\b(?:og så|og|pluss|deretter|neste|ny del)\s*$/;
 const DONE_S=/(?:^|\s)(?:ferdig|det var alt|det er alt|det var det|søk nå|stopp|avslutt)(?=\s|$)/,UNDO_S=/(?:^|\s)(?:angre|slett siste|fjern siste|feil)(?=\s|$)/;
 const CONT=/^(?:halv|kvart|tre\s*kvart|trekvart|tommes?|tommer|tomme|toms?|i\s|med\s|uten\s|til\s|på\s|for\s|x\s|ganger|millimeter|mm\b|grader|\d+\s*(?:mm|millimeter|grader)|messing|kobber|rustfri|forkrommet|press|kapillar|gjenger|utvendig|innvendig|hann|hunn)/;
 const PAUSE_JOIN=1300,SILENCE=4500,NOTHING=15000;
 const LS={rec:null,on:false,finishing:false,sid:0,parts:[],interim:'',interimGap:0,lastAt:0,startAt:0,restarts:[],tick:0,finT:0,append:false,forceNew:false,finals:new Map(),gapAt:new Map(),el:null,text:false};
 function addFinal(tx,gap,noEnd){
  let t=' '+String(tx||'').toLowerCase().replace(/[!?:]/g,' ').replace(/\s+/g,' ')+' ';
  let end=false;const dm=t.match(DONE_S);if(dm&&!noEnd){t=t.slice(0,dm.index)+' ';end=true;}
  const pieces=t.split(UNDO_S);let added=false;
  pieces.forEach((piece,k)=>{
   if(k>0){LS.parts.pop();LS.forceNew=true;}
   if(LEAD_SEP.test(piece))LS.forceNew=true;
   splitParts(piece).forEach((sp,n)=>{
    const join=n===0&&!LS.forceNew&&LS.parts.length&&(gap<PAUSE_JOIN||CONT.test(sp));
    if(join)LS.parts[LS.parts.length-1]+=' '+sp;else{LS.parts.push(sp);added=true;}
    LS.forceNew=false;
   });
   if(TAIL_SEP.test(piece.trim()))LS.forceNew=true;
  });
  if(added)buzz(false);
  if(end)finishListening();
 }
 function sheetSkeleton(){
  if(LS.text)return `<div class="vs-in">
   <div class="vs-head"><b>Si eller skriv delene</b></div>
   <p class="vs-hint">Trykk på mikrofonen på tastaturet og si delene. Én del per linje, eller si «neste» mellom dem.</p>
   <textarea class="vo-text vs-text" rows="5" placeholder="Tilbakeslagsventil halv tomme messing&#10;To bend 22 millimeter&#10;Seks meter kobberrør 22"></textarea>
   <div class="vs-act"><button type="button" class="btn" data-voice="cancel">Avbryt</button><button type="button" class="btn primary" data-voice="text-go">${icon('search')} Søk</button></div></div>`;
  return `<div class="vs-in">
   <div class="vs-head"><span class="vs-rec"><i></i><span>Tar opp</span></span></div>
   <button type="button" class="vs-mic" data-voice="stop" aria-label="Ferdig – søk nå"><span class="vs-ring"></span><span class="vs-ring r2"></span>${icon('mic')}</button>
   <span class="vs-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>
   <p class="vs-state" aria-live="polite">Starter mikrofonen …</p>
   <p class="vs-hint">Si delene etter hverandre. Si <b>«neste»</b> eller <b>«og»</b> mellom dem, og <b>«ferdig»</b> når du er klar.</p>
   <div class="vs-count" hidden><i></i></div>
   <ol class="vs-parts"></ol>
   <div class="vs-act"><button type="button" class="btn" data-voice="cancel">Avbryt</button><button type="button" class="btn primary" data-voice="stop">${icon('search')} <span class="vs-go">Søk</span></button></div>
  </div>`;
 }
 const STATE_TXT={starting:'Starter mikrofonen …',listening:'Snakk nå – jeg lytter',hearing:'Jeg hører deg …',finishing:'Et øyeblikk …',nothing:'Hørte ingenting',error:''};
 function setState(st,msg){
  const el=LS.el;if(!el)return;
  if(el.dataset.state===st&&!msg)return;
  el.dataset.state=st;
  const p=el.querySelector('.vs-state');if(p)p.textContent=msg||STATE_TXT[st]||'';
  const rec=el.querySelector('.vs-rec span');if(rec)rec.textContent=st==='starting'?'Kobler til':st==='finishing'?'Ferdig':st==='nothing'||st==='error'?'Stoppet':'Tar opp';
  const act=el.querySelector('.vs-act');
  if(act&&(st==='nothing'||st==='error'))act.innerHTML=`<button type="button" class="btn" data-voice="type">Skriv i stedet</button><button type="button" class="btn primary" data-voice="retry">${icon('mic')} Prøv igjen</button>`;
 }
 function qtyTxt(it){return it.enhet==='m'?`${fmtA(it.ant,2)} m`:it.ant>1?`${fmtA(it.ant,2)} stk`:'';}
 function paintParts(){
  const el=LS.el;if(!el||LS.text)return;
  const ol=el.querySelector('.vs-parts');if(!ol)return;
  const rows=LS.parts.map((raw,i)=>{const it=parsePart(raw);if(!it)return '';const q=qtyTxt(it);
   return `<li><span class="vs-n">${i+1}</span><span class="vs-p"><b>${esc(it.navn)}</b><small>${q?esc(q)+' · ':''}«${esc(raw.trim())}»</small></span><button type="button" class="vs-del" data-vs-del="${i}" aria-label="Fjern ${esc(it.navn)}">${icon('close')}</button></li>`;}).join('');
  const live=LS.interim?`<li class="is-live"><span class="vs-n">${icon('mic')}</span><span class="vs-p"><b>«${esc(LS.interim)}»</b></span></li>`:'';
  const had=ol.children.length;ol.innerHTML=rows+live;
  if(ol.lastElementChild&&ol.children.length>had)ol.lastElementChild.scrollIntoView({block:'nearest'});
  const n=LS.parts.filter(r=>parsePart(r)).length,go=el.querySelector('.vs-go');
  if(go)go.textContent=n>1?`Søk ${n} deler`:'Søk';
 }
 function showCount(left){
  const c=LS.el&&LS.el.querySelector('.vs-count');if(!c)return;
  if(left==null){c.hidden=true;return;}
  c.hidden=false;c.firstElementChild.style.transform=`scaleX(${Math.max(0,Math.min(1,left/(SILENCE-1600)))})`;
  const p=LS.el.querySelector('.vs-state');if(p)p.textContent=`Søker om ${Math.ceil(left/1000)} … si mer for å legge til`;
 }
 function tick(){
  if(!LS.on||LS.finishing||!LS.el)return;
  const now=Date.now(),have=LS.parts.length||LS.interim,quiet=now-(LS.lastAt||LS.startAt);
  LS.el.classList.toggle('is-hearing',now-LS.lastAt<550);
  if(have){
   if(quiet>=SILENCE){finishListening();return;}
   if(quiet>=1600){showCount(SILENCE-quiet);LS.el.dataset.state='waiting';}
   else{showCount(null);if(LS.el.dataset.state==='waiting'||LS.el.dataset.state==='listening')setState('hearing',STATE_TXT.hearing);}
  }else if(now-LS.startAt>NOTHING){stopListening();setState('nothing');cue('stop');buzz(true);}
 }
 function listen(){
  const r=new SRV();LS.rec=r;const sid=++LS.sid;
  r.lang='nb-NO';r.interimResults=true;r.continuous=true;r.maxAlternatives=3;
  const ready=()=>{if(LS.rec===r&&LS.el&&LS.el.dataset.state==='starting')setState(LS.parts.length?'hearing':'listening');};
  r.onstart=ready;r.onaudiostart=ready;
  r.onspeechstart=()=>{LS.lastAt=Date.now();};
  r.onresult=e=>{
   if(LS.rec!==r)return;
   const now=Date.now();let interim='',ikey='';
   for(let i=e.resultIndex;i<e.results.length;i++){
    const res=e.results[i],key=sid+':'+i;
    if(!LS.gapAt.has(key))LS.gapAt.set(key,LS.lastAt?now-LS.lastAt:PAUSE_JOIN);
    if(res.isFinal){
     const tx=pickAlt(res);if(LS.finals.get(key)===tx)continue;
     const prev=LS.finals.has(key)?LS.finals.get(key):LS.finals.get(sid+':'+(i-1));
     LS.finals.set(key,tx);const gap=LS.gapAt.get(key);LS.gapAt.delete(key);
     const fresh=freshPart(prev,tx);
     if(fresh.trim())addFinal(fresh,gap);
     if(LS.finishing)return;
    }else{if(!ikey)ikey=key;interim+=(res[0]&&res[0].transcript)||'';}
   }
   LS.interim=interim.trim();LS.interimGap=ikey?LS.gapAt.get(ikey):PAUSE_JOIN;LS.lastAt=now;
   if(LS.el&&LS.el.dataset.state!=='finishing')setState('hearing');
   paintParts();
  };
  r.onerror=e=>{
   if(LS.rec!==r||e.error==='no-speech'||e.error==='aborted')return;
   const m={'not-allowed':'Rørkassa fikk ikke bruke mikrofonen. Tillat mikrofon for nettsiden i innstillingene på telefonen.','service-not-allowed':'Talesøk er ikke tilgjengelig her. Bruk «Skriv i stedet» og mikrofonen på tastaturet.','audio-capture':'Fant ingen mikrofon.','network':'Talesøket trenger nett. Sjekk dekningen og prøv igjen.','language-not-supported':'Telefonen støtter ikke norsk talesøk. Bruk mikrofonen på tastaturet.'}[e.error];
   if(m){stopListening();setState('error',m);cue('error');buzz(true);}
  };
  r.onend=()=>{
   if(LS.rec!==r)return;LS.rec=null;
   if(LS.finishing){complete();return;}
   if(!LS.on)return;
   /* Telefonen stopper av og til opptaket selv: start igjen med en gang så du kan fortsette å snakke */
   if(LS.interim){addFinal(LS.interim,LS.interimGap);LS.interim='';paintParts();if(LS.finishing){complete();return;}}
   const now=Date.now();LS.restarts=LS.restarts.filter(t=>now-t<60000);
   if(LS.restarts.length>=15){stopListening();setState('error','Mikrofonen stoppet. Trykk «Prøv igjen».');return;}
   LS.restarts.push(now);
   setTimeout(()=>{if(LS.on&&!LS.finishing&&!LS.rec){try{listen();}catch(err){}}},LS.restarts.length>4?350:40);
  };
  try{r.start();}catch(err){LS.rec=null;stopListening();setState('error','Kunne ikke starte mikrofonen. Prøv igjen.');}
 }
 function stopListening(){LS.on=false;clearInterval(LS.tick);if(LS.rec){const r=LS.rec;LS.rec=null;try{r.abort();}catch(e){}}if(LS.el)LS.el.classList.remove('is-hearing');showCount(null);}
 function finishListening(){
  if(LS.finishing||!LS.el)return;
  LS.finishing=true;LS.on=false;clearInterval(LS.tick);showCount(null);setState('finishing');
  if(LS.rec){try{LS.rec.stop();}catch(e){}}
  clearTimeout(LS.finT);LS.finT=setTimeout(complete,LS.rec?900:0);
 }
 function complete(){
  if(!LS.finishing)return;LS.finishing=false;clearTimeout(LS.finT);
  if(LS.rec){const r=LS.rec;LS.rec=null;try{r.abort();}catch(e){}}
  if(LS.interim){addFinal(LS.interim,LS.interimGap,true);LS.interim='';}
  const items=LS.parts.map(parsePart).filter(Boolean);
  closeSheet();
  if(!items.length){cue('error');toast('Fikk ikke med meg noen deler. Trykk på mikrofonen og prøv igjen.');return;}
  cue('done');buzz(true);queueStart(items,LS.append);
 }
 function closeSheet(){stopListening();LS.finishing=false;clearTimeout(LS.finT);if(LS.el){LS.el.remove();LS.el=null;}document.documentElement.classList.remove('vs-open');}
 function startVoice(append){
  closeSheet();
  Object.assign(LS,{parts:[],interim:'',interimGap:0,lastAt:0,startAt:Date.now(),restarts:[],append:!!append,forceNew:false,finals:new Map(),gapAt:new Map(),text:!SRV});
  const el=document.createElement('div');el.className='voice-sheet';el.setAttribute('role','dialog');el.setAttribute('aria-label','Talesøk');
  el.innerHTML=sheetSkeleton();document.body.appendChild(el);LS.el=el;document.documentElement.classList.add('vs-open');
  if(LS.text){setTimeout(()=>{const ta=el.querySelector('.vs-text');if(ta)ta.focus();},60);return;}
  setState('starting');cue('start');buzz(true);
  LS.on=true;LS.tick=setInterval(tick,200);listen();
 }
 function textGo(){
  const ta=LS.el&&LS.el.querySelector('.vs-text');const txt=ta?ta.value:'';
  const items=[];for(const line of txt.split(/\n+/))for(const p of splitParts(line)){const it=parsePart(p);if(it)items.push(it);}
  closeSheet();
  if(!items.length){toast('Skriv eller si minst én del.');return;}
  queueStart(items,LS.append);
 }

 /* ----- Listen over deler du sa: «Neste del» er alltid synlig nederst ----- */
 const VQ_KEY='rorkassa.talekoe.v1';
 const VQ={items:[],i:0,open:false,watch:0};
 try{const d=JSON.parse(localStorage.getItem(VQ_KEY)||'null');if(d&&Date.now()-d.t<12*3600e3&&Array.isArray(d.items)&&d.items.length){VQ.items=d.items;VQ.i=Math.min(d.i||0,d.items.length-1);}}catch(e){}
 function vqSave(){try{if(VQ.items.length)localStorage.setItem(VQ_KEY,JSON.stringify({t:Date.now(),items:VQ.items,i:VQ.i}));else localStorage.removeItem(VQ_KEY);}catch(e){}}
 function queueStart(items,append){
  const add=items.map(it=>({q:it.navn,raw:it.raw,ant:it.ant,enhet:it.enhet,done:false,shown:'',note:'',tried:[]}));
  if(append&&VQ.items.length){VQ.items.push(...add);VQ.i=VQ.items.length-add.length;}else{VQ.items=add;VQ.i=0;}
  VQ.open=false;
  if(add.length>1)say(`${add.length} deler. Første: ${add[0].raw}`);
  try{window.RorkassaActivity&&window.RorkassaActivity.action('talesok');}catch(e){}
  goPart(VQ.i,true);
 }
 function goPart(i,fresh){
  const p=VQ.items[i];if(!p)return;
  VQ.i=i;p.note='';const q=p.shown||p.q;
  searchFor(q,true);vqSave();
  setTimeout(()=>paintBar(fresh?'in':'swap'),60);
  watchHits(i,q);
 }
 /* Ingen treff? Prøv en enklere variant av det du sa */
 function variantsFor(q){
  const out=[],mat=/\b(?:messing|kobber|rustfri|forkrommet|plast|galvanisert|press|kapillar)\b/g;
  const a=q.replace(mat,' ').replace(/\s+/g,' ').trim();if(a.length>=3&&a!==q)out.push(a);
  const b=a.replace(/\d+(?:[.,]\d+)?\s*(?:mm|m|°)|\d+\s\d\/\d"|\d\/\d"|\d+"|\b\d+\b/g,' ').replace(/\s+/g,' ').trim();if(b.length>=3&&b!==a)out.push(b);
  const c=b.split(' ').filter(w=>w.length>=4).sort((x,y)=>y.length-x.length)[0];if(c&&c!==b)out.push(c);
  return [...new Set(out)];
 }
 function watchHits(i,q){
  clearInterval(VQ.watch);const t0=Date.now();
  VQ.watch=setInterval(()=>{
   const p=VQ.items[i];
   if(!p||VQ.i!==i||Date.now()-t0>40000){clearInterval(VQ.watch);return;}
   if(!S.remote||S.remote.query!==q||S.remote.status==='loading'||S.remote.status==='idle')return;
   clearInterval(VQ.watch);
   let n=0;try{n=Fed.items.size;}catch(e){n=1;}
   if(n||S.remote.status==='error')return;
   const next=variantsFor(p.q).find(v=>!p.tried.includes(v));
   if(next){p.tried.push(next);p.shown=next;p.note=`Ingen treff på «${p.q}». Viser «${next}».`;searchFor(next,true);vqSave();paintBar('swap');watchHits(i,next);}
   else{p.note='Fant ingen treff. Si delen på en annen måte, eller skriv i søkefeltet.';paintBar('swap');}
  },250);
 }
 function paintBar(anim){
  let bar=document.querySelector('.vq-bar');
  const show=VQ.items.length&&S.view==='sok'&&!VR.line;
  document.documentElement.classList.toggle('vq-on',!!show);
  if(!show){if(bar)bar.remove();return;}
  const isNew=!bar;
  if(!bar){bar=document.createElement('div');bar.className='vq-bar';bar.setAttribute('role','region');bar.setAttribute('aria-label','Delene du sa');document.body.appendChild(bar);}
  const n=VQ.items.length,p=VQ.items[VQ.i],last=VQ.i>=n-1,q=qtyTxt(p);
  bar.classList.toggle('is-done',!!p.done);
  bar.innerHTML=`<div class="vq-top">
    <button type="button" class="vq-count" data-vq="list" aria-expanded="${VQ.open}">${icon('mic')}<span>Del ${VQ.i+1} av ${n}</span>${icon('chevD','vq-chev')}</button>
    <span class="vq-dots" aria-hidden="true">${VQ.items.map((x,k)=>`<i class="${k===VQ.i?'on':''}${x.done?' ok':''}"></i>`).join('')}</span>
    <button type="button" class="vq-x" data-vq="close" aria-label="Lukk listen">${icon('close')}</button>
   </div>
   ${VQ.open?`<ol class="vq-list">${VQ.items.map((x,k)=>`<li><button type="button" data-vq="go" data-v="${k}" class="${k===VQ.i?'on':''}${x.done?' ok':''}"><span class="vq-k">${x.done?icon('check'):k+1}</span><b>${esc(x.shown||x.q)}</b>${qtyTxt(x)?`<small>${esc(qtyTxt(x))}</small>`:''}</button></li>`).join('')}</ol>
   <button type="button" class="vq-more" data-voice="more">${icon('mic')} Si flere deler</button>`:''}
   <div class="vq-main">
    <div class="vq-txt">${p.done?`<span class="vq-ok">${icon('check')} Lagt i jobben</span>`:''}<b>${esc(p.shown||p.q)}</b><small>${q?esc(q)+' · ':''}du sa «${esc(p.raw||p.q)}»</small></div>
    <button type="button" class="btn vq-prev" data-vq="prev" aria-label="Forrige del"${VQ.i?'':' disabled'}>${icon('chevL')}</button>
    <button type="button" class="btn primary vq-next" data-vq="${last?'finish':'next'}">${last?`Ferdig ${icon('check')}`:`Neste del ${icon('chevR')}`}</button>
   </div>
   ${p.note?`<p class="vq-note">${esc(p.note)}</p>`:''}`;
  if(isNew)bar.classList.add('vq-in');
  else if(anim==='swap'||anim==='in'){bar.classList.remove('vq-swap');void bar.offsetWidth;bar.classList.add('vq-swap');}
  if(anim==='done'){const b=bar.querySelector('.vq-next');if(b)b.classList.add('vq-glow');}
 }
 /* «+ Jobb» mens du går gjennom listen: bruk antallet du sa, og merk delen som tatt */
 const lineOf=(j,v)=>j&&v?j.lines.find(l=>v.nrf&&l.nrf===v.nrf)||j.lines.find(l=>!v.nrf&&v.artnr&&l.artnr===v.artnr&&(!v.kilde||l.kilde===v.kilde)):null;
 const actionsBeforeQueue=enhancedAction;
 enhancedAction=function(act,b){
  if(act!=='catalog-add'||!VQ.items.length||VR.line||S.view!=='sok')return actionsBeforeQueue(act,b);
  const p=VQ.items[VQ.i],v=record(b.dataset.key);
  const before=v?num((lineOf(S.jobs[S.activeJob],v)||{}).ant)||0:0;
  const r=actionsBeforeQueue(act,b);
  const j=S.jobs[S.activeJob],l=lineOf(j,v);
  if(p&&l&&!p.done){
   if(p.ant>1||p.enhet==='m'){l.ant=toField(before+(p.ant||1));if(p.enhet==='m'&&l.enhet!=='m'&&!before)l.enhet='m';touch(j);save(j.id);}
   p.done=true;vqSave();
   setTimeout(()=>{paintBar('done');if(VQ.i<VQ.items.length-1)toast(`${q2(p)}lagt til. Trykk «Neste del» når du er klar.`);},40);
  }
  return r;
 };
 const q2=p=>{const q=qtyTxt(p);return q?q+' ':'';};
 function vqFinish(){
  const n=VQ.items.length,done=VQ.items.filter(x=>x.done).length;
  VQ.items=[];VQ.i=0;VQ.open=false;clearInterval(VQ.watch);vqSave();paintBar();
  cue('done');buzz(true);
  if(done&&S.jobs[S.activeJob]){toast(`Ferdig – ${done} av ${n} deler er lagt i jobben.`);S.editId=S.activeJob;S.picker=false;S.confirm=null;if(location.hash==='#jobber')go('jobber');else location.hash='jobber';}
  else toast('Listen er lukket.');
 }
 document.addEventListener('click',e=>{
  const t=e.target;if(!t||!t.closest)return;
  const d=t.closest('[data-vs-del]');
  if(d){e.preventDefault();LS.parts.splice(Number(d.dataset.vsDel),1);LS.forceNew=true;paintParts();LS.lastAt=Date.now();return;}
  const q=t.closest('[data-vq]');
  if(q){
   e.preventDefault();const a=q.dataset.vq;
   if(a==='next'){buzz(false);goPart(Math.min(VQ.i+1,VQ.items.length-1));}
   else if(a==='prev'){buzz(false);goPart(Math.max(VQ.i-1,0));}
   else if(a==='go'){VQ.open=false;goPart(Number(q.dataset.v)||0);}
   else if(a==='list'){VQ.open=!VQ.open;paintBar();}
   else if(a==='finish')vqFinish();
   else if(a==='close'){VQ.items=[];VQ.open=false;clearInterval(VQ.watch);vqSave();paintBar();cue('stop');}
   return;
  }
  const b=t.closest('[data-voice]');if(!b)return;
  e.preventDefault();const a=b.dataset.voice;
  if(a==='start')startVoice(false);
  else if(a==='more')startVoice(true);
  else if(a==='retry')startVoice(LS.append);
  else if(a==='stop'){if(LS.el&&(LS.el.dataset.state==='nothing'||LS.el.dataset.state==='error'))startVoice(LS.append);else finishListening();}
  else if(a==='cancel'){const had=LS.on;closeSheet();if(had)cue('stop');}
  else if(a==='text-go')textGo();
  else if(a==='type'){const ap=LS.append;closeSheet();Object.assign(LS,{text:true,append:ap});const el=document.createElement('div');el.className='voice-sheet';el.setAttribute('role','dialog');el.setAttribute('aria-label','Skriv delene');el.innerHTML=sheetSkeleton();document.body.appendChild(el);LS.el=el;setTimeout(()=>{const ta=el.querySelector('.vs-text');if(ta)ta.focus();},60);}
 });
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&LS.el){const had=LS.on;closeSheet();if(had)cue('stop');}});
 /* Listen og velg-del-linjen følger med når siden tegnes på nytt */
 const renderBeforeQueue=render;
 render=function(){const r=renderBeforeQueue.apply(this,arguments);try{paintVR();paintBar();}catch(e){}return r;};
 setTimeout(()=>{paintVR();paintBar();},0);
}

/* ---------- Versjon 9.9: rør i stenger og bestilling som PDF ---------- */
const STANG_YES=/(kobber|stål|stal|rustfri|galv|sprinkler|svartrør|svart rør|rørstang|stang|\brør\b)/i;
const STANG_NO=/(pex|rull|kveil|rør-i-rør|rør i rør|ringrør|slange|bend|kobling|overgang|muffe|t-stykke|ventil|klammer|isolasjon|kappe|nippel|hylse)/i;
function stangLen(l){
 if(!l||(l.enhet||'stk')!=='m')return 0;
 if(l.stang!=null&&l.stang!=='')return Math.max(0,+l.stang||0);
 const n=String(l.navn||'');return STANG_YES.test(n)&&!STANG_NO.test(n)?5:0;
}
function stangText(l){
 const len=stangLen(l),m=num(l&&l.ant)||0;if(!len||m<=0)return '';
 const n=Math.ceil(m/len-1e-9);return `${n} ${n===1?'stang':'stenger'} à ${fmtA(len,1)} m`;
}
{
 /* Materiallisten: «= 2 stenger à 5 m» ved antallet, og valg av stanglengde under «Endre» */
 const lineBeforeStang=lineHTML;
 lineHTML=function(l){
  let h=lineBeforeStang(l);const p='l-'+l.id;
  h=h.replace('<span class="rl-unit" data-rl-unit>',`<span class="rl-stang" data-rl-stang>${esc(stangText(l))}</span><span class="rl-unit" data-rl-unit>`);
  if((l.enhet||'stk')==='m'){
   const cur=l.stang==null?'':String(l.stang);
   const sel=`<label class="mini" for="${p}-stang">Stanglengde<select id="${p}-stang" data-l="stang"><option value=""${cur===''?' selected':''}>Automatisk</option><option value="0"${cur==='0'?' selected':''}>Ikke stenger</option>${[3,4,5,6].map(v=>`<option value="${v}"${cur===String(v)?' selected':''}>${v} m</option>`).join('')}</select></label>`;
   h=h.replace('<div class="rl-more-act">',sel+'<div class="rl-more-act">');
  }
  return h;
 };
 function paintStang(li,l){const s=li&&li.querySelector('[data-rl-stang]');if(s)s.textContent=stangText(l);}
 const lineOf=li=>{const j=S.jobs[S.editId];return li&&j?j.lines.find(x=>x.id===li.dataset.line):null;};
 document.addEventListener('input',e=>{const t=e.target;if(!t||!t.dataset||!/^(ant|enhet|stang|navn)$/.test(t.dataset.l||''))return;const li=t.closest('.rl');paintStang(li,lineOf(li));});
 document.addEventListener('change',e=>{const t=e.target;if(!t||!t.dataset||!/^(enhet|stang)$/.test(t.dataset.l||''))return;if(S.view==='jobber'&&S.editId)setTimeout(()=>render(),0);});
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('.rl [data-act="qty-inc"],.rl [data-act="qty-dec"]');if(!b)return;setTimeout(()=>{const li=b.closest('.rl');paintStang(li,lineOf(li));},0);});
 /* Bestillingen: stenger under antallet */
 const totalsBeforeStang=updateTotals;
 updateTotals=function(){
  const r=totalsBeforeStang.apply(this,arguments);const j=S.jobs[S.editId];
  if(j)for(const box of $$('[data-ol-img]')){const l=j.lines.find(x=>x.id===box.dataset.olImg),q=box.parentElement&&box.parentElement.querySelector('.ol-qty');if(l&&q){const st=stangText(l);q.innerHTML=`${fmtA(num(l.ant)||0,2)}<small>${esc(l.enhet||'stk')}</small>${st?`<small class="ol-stang">${esc(st)}</small>`:''}`;}}
  return r;
 };
 /* Tekst til grossisten: «3 m (1 stang à 5 m)» */
 groupText=function(j,g){
  const head=[`Bestilling${g.kind==='grossist'||g.kind==='leverandor'?' til '+g.name:''}${j.title?' – '+j.title:''}`];const meta=[j.kunde,j.adresse,dateNo(j.dato)].filter(Boolean).join(' · ');if(meta)head.push(meta);if(j.title)head.push('Merkes: '+j.title);head.push('');
  for(const l of g.lines){const st=stangText(l);head.push([lineId(l,g),fmtA(num(l.ant)||0,2)+' '+(l.enhet||'stk')+(st?' ('+st+')':''),l.navn||''].filter(Boolean).join(' – '));}
  return head.join('\n');
 };
 orderText=function(j){
  const lines=['Bestillingsliste'+(j.title?' – '+j.title:'')];const meta=[j.kunde,j.adresse,dateNo(j.dato)].filter(Boolean).join(' · ');if(meta)lines.push(meta);lines.push('');
  for(const l of j.lines){if(!l.navn&&!l.nrf&&!l.artnr)continue;const id=l.nrf?'NRF '+l.nrf:l.artnr?(l.kilde||'Grossist')+' varenr. '+l.artnr:'';const st=stangText(l);lines.push([id,fmtA(num(l.ant)||0,2)+' '+l.enhet+(st?' ('+st+')':''),l.navn||''].filter(Boolean).join(' – '));}
  return lines.join('\n');
 };

 /* ----- Bestilling som PDF med bilder ----- */
 let pdfLib=null;
 function loadPdfLib(){
  if(window.PDFLib)return Promise.resolve(window.PDFLib);
  if(pdfLib)return pdfLib;
  pdfLib=new Promise((ok,fail)=>{const s=document.createElement('script');s.src='vendor/pdf-lib/pdf-lib.min.js?v=1';s.onload=()=>window.PDFLib?ok(window.PDFLib):fail(Error('PDF'));s.onerror=()=>{pdfLib=null;fail(Error('PDF'));};document.head.appendChild(s);});
  return pdfLib;
 }
 const IMG_PROXY={'www.ahlsell.no':'/_catalog/image/ahlsell','www.dahl.no':'/_catalog/image/dahl','www.heidenreich.no':'/_catalog/image/heidenreich','heidenreich.cdn-norce.tech':'/_catalog/image/heidenreich-cdn'};
 function sameOrigin(u){try{const x=new URL(u);const base=IMG_PROXY[x.hostname];return base?base+x.pathname+x.search:'';}catch(e){return '';}}
 async function jpegFor(url){
  const path=sameOrigin(url);if(!path||standalone)return null;
  const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),7000);
  try{
   const r=await fetch(path,{signal:ctl.signal,credentials:'omit'});if(!r.ok)return null;
   const blob=await r.blob();if(!/^image\//.test(blob.type||'image/'))return null;
   const bmp=await createImageBitmap(blob);
   const c=document.createElement('canvas');c.width=c.height=160;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,160,160);
   const k=Math.min(150/bmp.width,150/bmp.height),w=bmp.width*k,h=bmp.height*k;g.drawImage(bmp,(160-w)/2,(160-h)/2,w,h);
   const out=await new Promise(res=>c.toBlob(res,'image/jpeg',.82));return out?new Uint8Array(await out.arrayBuffer()):null;
  }catch(e){return null;}finally{clearTimeout(t);}
 }
 const CP1252='€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
 const pdfSafe=s=>String(s==null?'':s).replace(/[−‐‑‒]/g,'-').replace(/[″]/g,'"').replace(/[′]/g,"'").replace(/⁄/g,'/').replace(/ | | /g,' ').split('').map(c=>{const n=c.charCodeAt(0);return (n>=32&&n<=126)||(n>=160&&n<=255)||CP1252.includes(c)?c:(n===10?' ':'?');}).join('');
 async function buildOrderPdf(j,onlyGroup){
  const L=await loadPdfLib(),{PDFDocument,StandardFonts,rgb}=L;
  const doc=await PDFDocument.create();doc.setTitle(pdfSafe('Bestilling '+(j.title||'')));doc.setProducer('Rørkassa');doc.setCreator('Rørkassa');
  const reg=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold);
  const W=595.28,H=841.89,M=40,ink=rgb(.09,.13,.11),muted=rgb(.37,.41,.39),line=rgb(.88,.9,.89),accent=rgb(.75,.34,.11);
  const groups=orderGroups(j).filter(g=>!onlyGroup||g.id===onlyGroup);
  const lines=groups.flatMap(g=>g.lines);
  const imgs=new Map();let i=0;
  async function worker(){while(i<lines.length){const l=lines[i++];const src=safeImg99(l.image);if(src&&!imgs.has(src))imgs.set(src,await jpegFor(src));}}
  await Promise.all([worker(),worker(),worker()]);
  let page=doc.addPage([W,H]),y=H-M;
  const text=(s,x,yy,o)=>page.drawText(pdfSafe(s),{x,y:yy,size:o.size||10,font:o.bold?bold:reg,color:o.color||ink});
  const fit=(s,font,size,max)=>{s=pdfSafe(s);if(font.widthOfTextAtSize(s,size)<=max)return [s];const words=s.split(' '),out=[];let cur='';for(const w of words){const t=cur?cur+' '+w:w;if(font.widthOfTextAtSize(t,size)>max&&cur){out.push(cur);cur=w;}else cur=t;}if(cur)out.push(cur);if(out.length>2){out.length=2;while(font.widthOfTextAtSize(out[1]+'…',size)>max&&out[1].length>1)out[1]=out[1].slice(0,-1);out[1]+='…';}return out;};
  const newPage=()=>{page=doc.addPage([W,H]);y=H-M;};
  text('Bestilling'+(j.title?' – '+j.title:''),M,y-18,{size:20,bold:true});y-=30;
  const meta=[j.kunde,j.adresse,dateNo(j.dato)].filter(Boolean).join(' · ');if(meta){text(meta,M,y-10,{size:10,color:muted});y-=18;}
  if(j.title){text('Merkes: '+j.title,M,y-10,{size:10,color:muted});y-=18;}
  page.drawRectangle({x:M,y:y-6,width:W-2*M,height:2,color:accent});y-=18;
  for(const g of groups){
   if(y<M+90)newPage();
   text(g.name,M,y-14,{size:14,bold:true});
   text(`${KIND_LABEL[g.kind]} · ${g.lines.length} ${g.lines.length===1?'linje':'linjer'}`,M+bold.widthOfTextAtSize(pdfSafe(g.name),14)+10,y-13,{size:9.5,color:muted});
   y-=26;
   for(const l of g.lines){
    const rowH=50;if(y-rowH<M+20)newPage();
    const top=y,img=imgs.get(safeImg99(l.image));
    page.drawRectangle({x:M,y:top-44,width:40,height:40,borderColor:line,borderWidth:1,color:rgb(1,1,1)});
    if(img){try{const e=await doc.embedJpg(img);page.drawImage(e,{x:M+2,y:top-42,width:36,height:36});}catch(err){}}
    const nameLines=fit(l.navn||'Uten beskrivelse',bold,11,W-2*M-40-14-110);
    nameLines.forEach((s,k)=>text(s,M+52,top-14-k*13,{size:11,bold:true}));
    const st=stangText(l);
    text([lineId(l,g)||'Uten nummer',st].filter(Boolean).join('  ·  '),M+52,top-16-nameLines.length*13,{size:9,color:muted});
    const qty=fmtA(num(l.ant)||0,2)+' '+(l.enhet||'stk');
    text(qty,W-M-30-bold.widthOfTextAtSize(pdfSafe(qty),13),top-22,{size:13,bold:true});
    page.drawRectangle({x:W-M-16,y:top-30,width:14,height:14,borderColor:muted,borderWidth:1.2});
    page.drawLine({start:{x:M,y:top-rowH+2},end:{x:W-M,y:top-rowH+2},thickness:.6,color:line});
    y-=rowH;
   }
   y-=14;
  }
  const pages=doc.getPages();pages.forEach((p,k)=>{p.drawText(pdfSafe(`Laget med Rørkassa · ${dateNo(today())}${pages.length>1?` · side ${k+1} av ${pages.length}`:''}`),{x:M,y:24,size:8.5,font:reg,color:muted});});
  return await doc.save();
 }
 const safeImg99=u=>{u=String(u||'').trim();return /^https:\/\/[^\s"'<>]+$/i.test(u)?u:'';};
 let pdfSheet=null;
 function showPdfSheet(state,file){
  if(!pdfSheet){pdfSheet=document.createElement('div');pdfSheet.className='voice-sheet pdf-sheet';pdfSheet.setAttribute('role','dialog');pdfSheet.setAttribute('aria-label','Bestilling som PDF');document.body.appendChild(pdfSheet);}
  if(state==='busy')pdfSheet.innerHTML=`<div class="vs-in"><span class="search-spinner pdf-spin" aria-hidden="true"></span><p class="vs-state">Lager PDF med bilder …</p><p class="vs-live">Henter bildene av delene.</p><div class="vs-act"><button type="button" class="btn" data-pdf="close">Avbryt</button></div></div>`;
  else{
   const canShare=!!(navigator.canShare&&navigator.canShare({files:[file]}));
   pdfSheet._file=file;
   pdfSheet.innerHTML=`<div class="vs-in"><span class="pdf-ok" aria-hidden="true">${icon('check')}</span><p class="vs-state">PDF-en er klar</p><p class="vs-live">${esc(file.name)}</p><div class="vs-act">${canShare?`<button type="button" class="btn primary" data-pdf="share">Send på SMS / e-post</button>`:''}<button type="button" class="btn${canShare?'':' primary'}" data-pdf="save">${icon('download')} Lagre</button></div><button type="button" class="btn ghost" data-pdf="close">Lukk</button></div>`;
  }
 }
 function closePdf(){if(pdfSheet){pdfSheet.remove();pdfSheet=null;}}
 document.addEventListener('click',async e=>{
  const b=e.target.closest&&e.target.closest('[data-pdf]');if(!b)return;
  const a=b.dataset.pdf,file=pdfSheet&&pdfSheet._file;
  if(a==='close'){closePdf();return;}
  if(a==='share'&&file){try{await navigator.share({files:[file],title:file.name.replace(/\.pdf$/,'')});closePdf();}catch(err){if(err&&err.name!=='AbortError')toast('Kunne ikke dele. Bruk «Lagre».');}return;}
  if(a==='save'&&file){const url=URL.createObjectURL(file),x=document.createElement('a');x.href=url;x.download=file.name;document.body.appendChild(x);x.click();setTimeout(()=>{URL.revokeObjectURL(url);x.remove();},1500);toast('PDF-en er lagret');return;}
 });
 const actionsBeforePdf=enhancedAction;
 enhancedAction=function(act,b){
  if(act==='order-pdf'){
   const j=S.jobs[S.editId]||S.jobs[S.activeJob];if(!j)return true;
   const gid=b.dataset.v||'',g=gid?orderGroups(j).find(x=>x.id===gid):null;
   showPdfSheet('busy');
   const run=++pdfRun;
   buildOrderPdf(j,gid).then(bytes=>{
    if(run!==pdfRun||!pdfSheet)return;
    const name=`Bestilling ${g?g.name+' ':''}${j.title||dateNo(j.dato)||''}`.replace(/[\\/:*?"<>|]+/g,' ').replace(/\s+/g,' ').trim()+'.pdf';
    showPdfSheet('ready',new File([bytes],name,{type:'application/pdf'}));
    try{window.RorkassaActivity&&window.RorkassaActivity.action('bestilling-pdf');}catch(err){}
   }).catch(()=>{closePdf();toast('Kunne ikke lage PDF-en. Prøv «Skriv ut med bilder».');});
   return true;
  }
  return actionsBeforePdf(act,b);
 };
 let pdfRun=0;
 const orderBeforePdf=orderHTML;
 orderHTML=function(j){
  let h=orderBeforePdf(j);if(!h)return h;
  h=h.replace(`<button class="btn sm" data-act="order-print">`,`<span class="order-top-act"><button class="btn sm primary" data-act="order-pdf">${icon('download')} Send som PDF</button><button class="btn sm" data-act="order-print">`).replace(/Skriv ut med bilder<\/button><\/div>/,'Skriv ut</button></span></div>');
  h=h.replace(/<button class="btn sm" data-act="order-csv" data-v="([^"]*)">/g,(m,v)=>`<button class="btn sm" data-act="order-pdf" data-v="${v}">PDF</button>${m}`);
  for(const l of j.lines){const st=stangText(l);if(!st)continue;h=h.replace(new RegExp(`(data-ol-img="${l.id.replace(/[^a-z0-9]/gi,'')}"[\\s\\S]*?<span class="ol-qty">[^<]*<small>[^<]*</small>)`),`$1<small class="ol-stang">${esc(st)}</small>`);}
  return h;
 };
}

/* ---------- Versjon 9.9.3: koselig jul – snømenn, pynt, julekalender og tips om hjemskjermen ---------- */
{
 const FIGS={"snowman": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 150'> <ellipse cx='58' cy='144' rx='36' ry='5' fill='#000' opacity='.18'/> <circle cx='58' cy='112' r='31' fill='#fff' stroke='#c9dceb' stroke-width='2'/> <circle cx='58' cy='70' r='23' fill='#fff' stroke='#c9dceb' stroke-width='2'/> <circle cx='58' cy='37' r='18' fill='#fff' stroke='#c9dceb' stroke-width='2'/> <path d='M38 33 a20 18 0 0 1 40 0 z' fill='#f28c28'/><rect x='34' y='31' width='48' height='6' rx='3' fill='#d9711a'/><rect x='55' y='16' width='6' height='13' rx='2.5' fill='#ffa64d'/> <circle cx='51' cy='41' r='2.3' fill='#2b2b2b'/><circle cx='64' cy='41' r='2.3' fill='#2b2b2b'/> <path d='M57 45 l15 3.5 l-15 3.5z' fill='#ff7a1a'/> <g fill='#2b2b2b'><circle cx='49' cy='50' r='1.2'/><circle cx='53' cy='52.5' r='1.2'/><circle cx='58' cy='53.5' r='1.2'/><circle cx='63' cy='52.5' r='1.2'/></g> <path d='M39 56 q19 9 38 0 v7 q-19 9 -38 0z' fill='#c8232f'/><path d='M68 60 l8 20 l-7 2 l-6 -19z' fill='#a81b26'/> <g fill='#2b2b2b'><circle cx='58' cy='72' r='2.4'/><circle cx='58' cy='82' r='2.4'/><circle cx='58' cy='104' r='2.6'/><circle cx='58' cy='116' r='2.6'/></g> <path d='M37 70 l-20 -12 M24 62 l-6 -9 M22 61 l-9 2' stroke='#6b4423' stroke-width='3' stroke-linecap='round' fill='none'/> <path d='M79 70 l16 -12' stroke='#6b4423' stroke-width='3' stroke-linecap='round'/> <g transform='rotate(-24 98 50)'><rect x='95' y='38' width='7' height='34' rx='2.5' fill='#c8232f'/><path d='M90 30 h17 v8 h-5 v-4 h-7 v4 h-5z' fill='#a7b1ba'/><rect x='96' y='40' width='5' height='6' fill='#8a949c'/></g> </svg>", "ginger": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 110 140'> <ellipse cx='52' cy='134' rx='30' ry='4.5' fill='#000' opacity='.16'/> <g fill='#b8692e'> <circle cx='52' cy='26' r='17'/> <rect x='34' y='40' width='36' height='46' rx='16'/> <rect x='8' y='46' width='34' height='15' rx='7.5' transform='rotate(-14 25 53)'/> <rect x='62' y='46' width='34' height='15' rx='7.5' transform='rotate(14 79 53)'/> <rect x='31' y='78' width='16' height='48' rx='8' transform='rotate(10 39 102)'/> <rect x='57' y='78' width='16' height='48' rx='8' transform='rotate(-10 65 102)'/> </g> <g fill='none' stroke='#fff' stroke-width='2.4' stroke-linecap='round'> <path d='M42 32 q10 7 20 0'/> <path d='M13 50 l3 6 l3 -6 l3 6'/><path d='M85 50 l3 6 l3 -6 l3 6'/> <path d='M33 117 l4 4 l4 -4 l4 4'/><path d='M59 117 l4 4 l4 -4 l4 4'/> </g> <circle cx='46' cy='22' r='2.6' fill='#fff'/><circle cx='58' cy='22' r='2.6' fill='#fff'/> <circle cx='52' cy='54' r='3.6' fill='#d8232f'/><circle cx='52' cy='66' r='3.6' fill='#2a9d4b'/><circle cx='52' cy='78' r='3.6' fill='#d8232f'/> <path d='M88 48 h8 a8 8 0 0 1 8 8 v12' fill='none' stroke='#c27c45' stroke-width='6'/><path d='M88 48 h8 a8 8 0 0 1 8 8 v12' fill='none' stroke='#e3a46f' stroke-width='2' opacity='.7'/> </svg>", "nisse": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 150'> <ellipse cx='58' cy='145' rx='34' ry='4.5' fill='#000' opacity='.16'/> <path d='M30 58 q28 -54 60 -10 q8 12 4 24 h-64z' fill='#d8232f'/> <circle cx='96' cy='36' r='8' fill='#fff'/> <path d='M90 48 q4 -8 6 -12' stroke='#d8232f' stroke-width='9' stroke-linecap='round'/> <rect x='26' y='62' width='66' height='12' rx='6' fill='#fff'/> <circle cx='59' cy='86' r='17' fill='#f6c9a8'/> <circle cx='53' cy='84' r='2.2' fill='#2b2b2b'/><circle cx='65' cy='84' r='2.2' fill='#2b2b2b'/> <circle cx='59' cy='91' r='3.6' fill='#e88b7a'/> <path d='M40 86 q1 30 19 34 q18 -4 19 -34 q-8 10 -19 10 q-11 0 -19 -10z' fill='#fff'/> <path d='M38 112 h42 v26 a6 6 0 0 1 -6 6 h-30 a6 6 0 0 1 -6 -6z' fill='#d8232f'/> <rect x='38' y='120' width='42' height='6' fill='#2b2b2b'/><rect x='55' y='119' width='8' height='8' rx='1' fill='#d9a441'/> <g transform='rotate(18 96 104)'><rect x='94' y='70' width='5' height='46' rx='2' fill='#a0673a'/><path d='M84 114 h25 a3 3 0 0 1 3 3 a14 10 0 0 1 -31 0 a3 3 0 0 1 3 -3z' fill='#c8232f'/></g> <circle cx='86' cy='104' r='5' fill='#f6c9a8'/> </svg>"};
 const isJul=()=>String(document.documentElement.dataset.tema||'').startsWith('jul');
 const ICONS={
  lock:'<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  share:'<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>',
  addsq:'<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/></svg>',
  phone:'<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3M12 7.5v6M9 10.5h6"/></svg>',
  dots:'<svg class="ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>',
  star:'<svg class="ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.8l2.7 5.9 6.4.7-4.8 4.3 1.4 6.3L12 16.8 6.3 20l1.4-6.3L2.9 9.4l6.4-.7z"/></svg>'
 };
 const dayStart=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate());
 function daysToEve(){const now=new Date(),eve=new Date(now.getFullYear(),11,24);return Math.round((eve-dayStart(now))/864e5);}
 const inSeason=()=>{const d=new Date(),m=d.getMonth(),day=d.getDate();return (m===11&&day>=24)||(m===0&&day<=6);};

 /* ----- Snø, pynt i arket og snømenn som titter fram når du scroller ----- */
 let peek=null,peekT=null,peekIdx=0,lastY=0;const ORDER=['snowman','ginger','nisse'];
 function setFig(){if(!peek)return;const k=ORDER[peekIdx%ORDER.length];peek.dataset.side=peekIdx%2?'left':'right';peek.dataset.fig=k;peek.innerHTML=`<span class="xp-in">${FIGS[k]}</span>`;}
 function syncDecor(){
  const on=isJul();
  let snow=document.querySelector('body>.xmas-snow');
  if(on&&!snow){snow=document.createElement('div');snow.className='xmas-snow';snow.setAttribute('aria-hidden','true');document.body.prepend(snow);}
  if(!on&&snow)snow.remove();
  const w=document.querySelector('.workspace');
  if(w){let d=w.querySelector(':scope>.xmas-sheet');if(on&&!d){d=document.createElement('div');d.className='xmas-sheet';d.setAttribute('aria-hidden','true');d.innerHTML='<span class="xs-holly xs-l"></span><span class="xs-holly xs-r"></span><span class="xs-bauble"></span>';w.prepend(d);}if(!on&&d)d.remove();}
  if(on&&!peek){peek=document.createElement('div');peek.className='xmas-peek';peek.setAttribute('aria-hidden','true');document.body.appendChild(peek);setFig();}
  if(!on&&peek){peek.remove();peek=null;}
 }
 addEventListener('scroll',()=>{
  if(!peek)return;
  const y=scrollY,dy=Math.abs(y-lastY);lastY=y;if(dy<3)return;
  if(y<140){peek.classList.remove('show');return;}
  peek.classList.add('show');
  clearTimeout(peekT);peekT=setTimeout(()=>{if(!peek)return;peek.classList.remove('show');setTimeout(()=>{if(peek&&!peek.classList.contains('show')){peekIdx++;setFig();}},650);},1500);
 },{passive:true});
 new MutationObserver(()=>syncDecor()).observe(document.documentElement,{attributes:true,attributeFilter:['data-tema']});

 /* ----- Julekalender: 24 luker med rørleggervitser ----- */
 const JOKES=[
  ['Hva er likheten mellom en rørlegger og julenissen?','Begge kommer med en stor sekk, ingen vet helt hva som er i den – og regningen kommer i januar.'],
  ['Hvordan vet du at julenissen ikke er rørlegger?','Han kommer faktisk den dagen han har lovet.'],
  ['Hvorfor gikk snømannen til rørleggeren?','Han hadde begynt å lekke.'],
  ['Hva sa rørleggeren da han så juleribba?','«Den der møter jeg igjen i sluket i februar.»'],
  ['Hva er rørleggerens favorittfilm i jula?','«Tre pakninger til Askepott.»'],
  ['Hvordan får nissen alle gavene ned pipa?','110 mm rør og riktig fall. 1:60, selvfølgelig.'],
  ['Kona: «Kan du fikse den dryppende kranen før jul?»','«Jeg har jo sagt at jeg skal gjøre det. Du trenger ikke mase om det hvert eneste år.»'],
  ['Hvorfor var snømannen sur på rørleggeren?','Han hadde lagt gulvvarme i garasjen.'],
  ['Hva er verdens korteste julefortelling?','«Rørleggeren kom som avtalt.» Slutt.'],
  ['Hvorfor er rørleggeren alltid rolig i julekøen?','Han er vant til at ting står helt fast.'],
  ['«Pappa, hvorfor har du på deg arbeidsbuksa på julaften?»','«Vi får fjorten gjester. Og vi har ett toalett.»'],
  ['Hva sa pepperkakemannen til rørleggeren?','«Jeg har en sprekk i beinet.» – «Ikke mitt fag, men jeg har silikon.»'],
  ['Hvorfor står rørleggeren alltid nærmest juletreet?','Juletrefoten er den eneste vannbeholderen i huset uten sluk. Han stoler ikke på den.'],
  ['Hvorfor kom ikke Rudolf på jobb?','Han hadde tett nese, og rørleggeren hadde juleferie.'],
  ['Hva ønsker rørleggeren seg til jul?','Sokker. Helst tørre.'],
  ['Kunden: «Hva koster det å komme ut på julaften?»','«Hvor mye er pinnekjøttet ditt verdt?»'],
  ['Hvorfor kan ikke rørleggeren bytte julegaver?','Alt han får, har gått gjennom en tilbakeslagsventil.'],
  ['Hvorfor er nissen så glad i rørleggere?','Endelig noen andre som jobber natt i desember og kryper inn i trange rom.'],
  ['Hvordan ser du at en rørlegger har pyntet til jul?','Lysslyngen er festet med rørklammer, og stjerna på toppen er en 22 mm T-kobling.'],
  ['Hva sa radiatoren til juletreet?','«Slapp av, jeg holder deg varm hele jula.» – «Det er akkurat det jeg er redd for.»'],
  ['Hva sa varmtvannsberederen 2. juledag?','«Sju dusjer på rad? Hva trodde dere skulle skje?»'],
  ['Hva er det verste en rørlegger kan høre på julaften?','«Jeg skylte bare ned litt riskrem.»'],
  ['Hvorfor får rørleggeren alltid den største biten av ribba?','Han er den eneste som vet nøyaktig hvor mye fett et rør tåler.'],
  ['Hva er det eneste som skal flyte fritt på julaften?','Julestemningen. God jul fra Torbjørn & Magnus!']
 ];
 const CAL_KEY='rorkassa.kalender.v1',POS=[7,15,1,22,10,3,18,12,24,5,20,9,14,2,17,11,23,6,19,4,13,21,8,16];
 const opened=()=>{try{return new Set(JSON.parse(localStorage.getItem(CAL_KEY)||'[]'));}catch(e){return new Set();}};
 const markOpen=n=>{const s=opened();s.add(n);try{localStorage.setItem(CAL_KEY,JSON.stringify([...s]));}catch(e){}};
 function canOpen(n){const d=new Date(),m=d.getMonth(),day=d.getDate();return (m===11&&day>=n)||(m===0&&day<=6);}
 let cal=null;
 function calHTML(){
  const op=opened(),dec=new Date().getMonth()===11||inSeason(),left=daysToEve();
  return `<div class="cal-in"><div class="cal-head"><div><p class="cal-kicker">Rørkassas julekalender</p><h2 id="cal-title">24 luker med rørleggervitser</h2></div><button type="button" class="btn sm" data-cal="close">Lukk</button></div>
  <p class="cal-sub">${dec?'Én ny luke hver dag fram til julaften. Trykk på dagens luke.':`Lukene er låst til 1. desember. Da får du én ny vits hver dag fram til julaften. ${left>0?left+' dager igjen til jul.':''}`}</p>
  <div class="cal-grid">${POS.map(n=>{const ok=canOpen(n),seen=op.has(n);return `<button type="button" class="cal-door c${n%4}${ok?' is-ready':' is-locked'}${seen?' is-open':''}" data-door="${n}" aria-label="Luke ${n}${ok?(seen?', åpnet':''):', låst til '+n+'. desember'}"><span class="cal-num">${n}</span>${ok?(seen?`<span class="cal-ico">${ICONS.star}</span>`:''):`<span class="cal-ico">${ICONS.lock}</span>`}</button>`;}).join('')}</div>
  <div class="cal-joke" id="cal-joke" hidden></div></div>`;
 }
 function openCal(){
  if(!cal){cal=document.createElement('dialog');cal.className='cal-dialog';cal.setAttribute('aria-labelledby','cal-title');document.body.appendChild(cal);
   cal.addEventListener('click',e=>{
    if(e.target===cal){cal.close();return;}
    const c=e.target.closest('[data-cal]');
    if(c&&c.dataset.cal==='close'){cal.close();return;}
    if(c&&c.dataset.cal==='reveal'){const a=cal.querySelector('.cal-a');if(a){a.hidden=false;c.remove();}return;}
    const d=e.target.closest('[data-door]');if(!d)return;
    const n=+d.dataset.door,box=cal.querySelector('#cal-joke');
    if(!canOpen(n)){d.classList.remove('qa-shake');void d.offsetWidth;d.classList.add('qa-shake');box.hidden=false;box.innerHTML=`<p class="cal-day">Luke ${n}</p><p class="cal-q">Denne luken åpnes ${n}. desember.</p><p class="cal-a">Tålmodighet – som å vente på at silikonen herder.</p>`;box.scrollIntoView({behavior:'smooth',block:'nearest'});return;}
    markOpen(n);d.classList.add('is-open','is-opening');if(!d.querySelector('.cal-ico'))d.insertAdjacentHTML('beforeend',`<span class="cal-ico">${ICONS.star}</span>`);
    const [q,a]=JOKES[n-1];box.hidden=false;box.innerHTML=`<p class="cal-day">Luke ${n}${n===24?' · Julaften':''}</p><p class="cal-q">${esc(q)}</p><button type="button" class="btn primary" data-cal="reveal">Vis svaret</button><p class="cal-a" hidden>${esc(a)}</p>`;
    box.scrollIntoView({behavior:'smooth',block:'nearest'});
    try{window.RorkassaActivity&&window.RorkassaActivity.action('julekalender');}catch(err){}
   });
  }
  cal.innerHTML=calHTML();cal.showModal();
 }
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-cal-open]');if(b){e.preventDefault();openCal();}});
 if(/kalender/.test(location.hash))setTimeout(openCal,400);

 /* ----- Nedtelling til jul med pepperkakemann ----- */
 const LINES=['Tid for å tømme sluket før julegrøten kommer.','Husk: riskrem hører ikke hjemme i vasken.','Snømannen lekker. Det er helt normalt.','Nissen har bestilt 110 mm til pipa.','Sjekk varmtvannsberederen før svigers kommer.','Pepperkakene er bakt. Pakningene er byttet.','Juletrefoten: husets eneste vannbeholder uten sluk.','Ribbefett i sluket = rørlegger i januar.','Tett nese, tett sluk – desember har alt.','Lysslynge festet med rørklammer? Det er pynt, det.'];
 function countHTML(){
  const n=daysToEve(),doy=Math.floor((dayStart(new Date())-new Date(new Date().getFullYear(),0,0))/864e5),line=LINES[doy%LINES.length];
  const head=n>0?`<p><b class="xc-num">${n}</b> ${n===1?'dag':'dager'} til julaften</p>`:n===0?'<p><b class="xc-num">God jul!</b> Det er julaften</p>':'<p><b class="xc-num">God jul</b> og godt nytt år!</p>';
  return `<div class="idag-jul xmas-count"><span class="xc-fig" aria-hidden="true">${FIGS.ginger}</span><div class="xc-txt">${head}<small>${esc(line)}</small></div><button type="button" class="btn sm xc-cal" data-cal-open>${ICONS.star} Julekalender</button></div>`;
 }

 /* ----- Tips: legg Rørkassa på hjemskjermen ----- */
 const HT_KEY='rorkassa.hjemtips.v1';let installEvt=null;
 addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;});
 const isIOS=()=>/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 function homeTipOK(){
  const ua=navigator.userAgent||'',mobile=isIOS()||/Android/.test(ua),standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  if(!mobile||standalone||STORE_INFO.app)return false;
  try{const v=localStorage.getItem(HT_KEY);if(v==='aldri')return false;if(v&&Date.now()-Number(v)<14*864e5)return false;}catch(e){}
  return true;
 }
 const homeRow=()=>`<div class="idag-row idag-home"><button class="idag-main" data-home="how"><span class="idag-ico idag-ico-accent">${ICONS.phone}</span><span class="idag-txt"><b>Legg Rørkassa på hjemskjermen</b></span></button><button class="btn sm" data-home="how">Slik gjør du</button><button class="idag-x" data-home="later" aria-label="Ikke nå">×</button></div>`;
 let homeSheet=null;
 function openHome(){
  if(installEvt){const ev=installEvt;installEvt=null;ev.prompt();ev.userChoice&&ev.userChoice.then(r=>{if(r&&r.outcome==='accepted'){try{localStorage.setItem(HT_KEY,'aldri');}catch(e){}render();}}).catch(()=>{});return;}
  const ua=navigator.userAgent||'',ios=isIOS(),chromeIOS=/CriOS/.test(ua),otherIOS=/FxiOS|EdgiOS|OPiOS/.test(ua),
   samsung=/SamsungBrowser/.test(ua),firefox=/Firefox|FxiOS/.test(ua)&&!ios,edge=/EdgA/.test(ua);
  const steps=ios?[
   [ICONS.share,chromeIOS||otherIOS?'Trykk på <b>Del</b>-knappen oppe ved adressefeltet (firkant med pil opp).':'Trykk på <b>Del</b>-knappen nederst i Safari (firkant med pil opp).'],
   [ICONS.addsq,'Bla ned og trykk <b>«Legg til på Hjem-skjerm»</b>.'],
   [ICONS.phone,'Trykk <b>«Legg til»</b>. Nå ligger Rørkassa på hjemskjermen.']
  ]:samsung?[
   [ICONS.dots,'Trykk på menyen <b>≡</b> nederst til høyre i Samsung Internet.'],
   [ICONS.addsq,'Velg <b>«Legg til side på»</b> og så <b>«Startskjerm»</b>.'],
   [ICONS.phone,'Trykk <b>«Legg til»</b>. Nå ligger Rørkassa på startskjermen.']
  ]:firefox?[
   [ICONS.dots,'Trykk på menyen <b>⋮</b> i Firefox.'],
   [ICONS.addsq,'Velg <b>«Legg til på startskjermen»</b> (eller «Installer»).'],
   [ICONS.phone,'Trykk <b>«Legg til»</b>. Nå ligger Rørkassa på startskjermen.']
  ]:[
   [ICONS.dots,edge?'Trykk på menyen <b>⋯</b> nederst i Edge.':'Trykk på menyen <b>⋮</b> øverst til høyre i Chrome.'],
   [ICONS.addsq,'Velg <b>«Installer app»</b> eller <b>«Legg til på startskjermen»</b>.'],
   [ICONS.phone,'Trykk <b>«Installer»</b>. Nå ligger Rørkassa på startskjermen.']
  ];
  if(!homeSheet){homeSheet=document.createElement('div');homeSheet.className='voice-sheet home-sheet';homeSheet.setAttribute('role','dialog');homeSheet.setAttribute('aria-label','Legg Rørkassa på hjemskjermen');document.body.appendChild(homeSheet);}
  homeSheet.innerHTML=`<div class="vs-in"><div class="home-ikon"><img src="rorkassa-merke-192.png?v=merke1" alt="" width="84" height="84"><span>Rørkassa</span></div><p class="vs-state">Legg Rørkassa på hjemskjermen</p><p class="vs-live">Da får du dette ikonet og åpner Rørkassa med ett trykk, akkurat som de andre appene dine.</p><ol class="home-steps">${steps.map(([i,t],k)=>`<li><span class="hs-n">${k+1}</span><span class="hs-i">${i}</span><span>${t}</span></li>`).join('')}</ol><div class="vs-act"><button type="button" class="btn" data-home="close">Lukk</button><button type="button" class="btn primary" data-home="done">Ferdig, den ligger der</button></div></div>`;
 }
 document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('[data-home]');if(!b)return;e.preventDefault();
  const a=b.dataset.home;
  if(a==='how')openHome();
  if(a==='close'&&homeSheet){homeSheet.remove();homeSheet=null;}
  if(a==='done'){try{localStorage.setItem(HT_KEY,'aldri');}catch(err){}if(homeSheet){homeSheet.remove();homeSheet=null;}toast('Flott! Nå åpner du Rørkassa fra hjemskjermen.');const r=$('.idag-home');if(r)r.remove();}
  if(a==='later'){try{localStorage.setItem(HT_KEY,String(Date.now()));}catch(err){}const r=$('.idag-home');if(r)r.remove();}
 });

 /* ----- Sett det inn på «I dag» ----- */
 const viewSokBeforeXmas=viewSok;
 viewSok=function(){
  const t=document.createElement('template');t.innerHTML=viewSokBeforeXmas();const f=t.content;
  const old=f.querySelector('#idag .idag-jul');
  if(old){const w=document.createElement('template');w.innerHTML=countHTML();old.replaceWith(w.content);}
  const list=f.querySelector('#idag .idag-list');
  if(list&&homeTipOK()){const w=document.createElement('template');w.innerHTML=homeRow();list.prepend(w.content);}
  return t.innerHTML;
 };
 const renderBeforeXmas=render;
 render=function(){const r=renderBeforeXmas.apply(this,arguments);syncDecor();return r;};
 setTimeout(syncDecor,0);
}

/* ---------- Versjon 9.9.4: animasjoner og trykkfølelse ---------- */
{
 const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 const HAP_KEY='rorkassa.vibrasjon.v1';
 const touchy=('ontouchstart' in window)||navigator.maxTouchPoints>0;
 const isIOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const hapOn=()=>{try{return localStorage.getItem(HAP_KEY)!=='av';}catch(e){return true;}};

 /* Et lite dunk i hånda: Android via vibrate, nyere iPhone via en skjult bryter */
 function haptic(strong){
  if(!touchy||!hapOn())return;
  try{
   if(!isIOS&&navigator.vibrate){navigator.vibrate(strong?18:9);return;}
   if(isIOS){
    const l=document.createElement('label'),i=document.createElement('input');
    i.type='checkbox';i.setAttribute('switch','');i.tabIndex=-1;
    l.className='rk-hap';l.setAttribute('aria-hidden','true');l.appendChild(i);
    l.addEventListener('click',e=>e.stopPropagation());
    document.head.appendChild(l);l.click();l.remove();
   }
  }catch(e){}
 }

 /* ----- Trykk: alt som kan trykkes krymper litt og får en bølge ----- */
 const TAP='button,a[href],[role="button"],summary';
 const NO_RIPPLE='.product-img,.rl-img,.ol-img,.pk-img,.cal-door,.skip-link,a:not([class]),.rk-hap *';
 let pressEl=null,pressT=0,pressShown=0,sx=0,sy=0,pid=null,ptype='';
 const tapTarget=t=>{
  const el=t&&t.closest&&t.closest(TAP);
  if(!el||el.closest('.rk-hap,[data-no-tap]'))return null;
  if(el.matches(':disabled,[aria-disabled="true"]'))return null;
  return el;
 };
 function pressScale(el){const r=el.getBoundingClientRect(),w=Math.max(r.width,r.height*1.6);return w<64?.88:w<130?.94:w<260?.96:w<460?.975:.985;}
 function ripple(el,x,y,sc){
  if(el.matches(NO_RIPPLE))return;
  const r=el.getBoundingClientRect();if(r.width<10||r.height<10||r.width>1000||r.height>600)return;
  const cs=getComputedStyle(el);if(cs.display==='inline')return;
  const host=el.closest('dialog[open]'),o=document.createElement('span');
  o.className='rk-ripple';o.setAttribute('aria-hidden','true');
  let L=r.left,T=r.top;
  if(host){const d=host.getBoundingClientRect();L=r.left-d.left-host.clientLeft+host.scrollLeft;T=r.top-d.top-host.clientTop+host.scrollTop;o.style.position='absolute';}
  o.style.cssText+=`;left:${L}px;top:${T}px;width:${r.width}px;height:${r.height}px;border-radius:${cs.borderRadius};color:${cs.color};scale:${sc}`;
  const px=Math.min(Math.max(x,r.left),r.right),py=Math.min(Math.max(y,r.top),r.bottom);
  const rad=Math.hypot(Math.max(px-r.left,r.right-px),Math.max(py-r.top,r.bottom-py));
  const c=document.createElement('i');c.style.cssText=`left:${px-r.left-rad}px;top:${py-r.top-rad}px;width:${rad*2}px;height:${rad*2}px`;
  o.appendChild(c);(host||document.body).appendChild(o);
  setTimeout(()=>o.remove(),680);
 }
 function showPress(el,x,y){
  if(!el||!el.isConnected)return;
  const sc=pressScale(el);
  el.style.setProperty('--press',sc);el.classList.add('tap-down');pressShown=performance.now();
  ripple(el,x,y,sc);
 }
 function releasePress(el){
  if(!el)return;
  const wait=Math.max(0,120-(performance.now()-pressShown));
  setTimeout(()=>el.classList.remove('tap-down'),wait);
 }
 function cancelPress(){clearTimeout(pressT);if(pressEl)pressEl.classList.remove('tap-down');pressEl=null;}
 document.addEventListener('pointerdown',e=>{
  if(e.button>0||calm())return;
  const el=tapTarget(e.target);if(!el)return;
  cancelPress();
  pressEl=el;sx=e.clientX;sy=e.clientY;pid=e.pointerId;ptype=e.pointerType;pressShown=0;
  if(ptype==='mouse')showPress(el,sx,sy);
  else pressT=setTimeout(()=>{if(pressEl===el)showPress(el,sx,sy);},60);
 },{passive:true});
 document.addEventListener('pointermove',e=>{
  if(!pressEl||e.pointerId!==pid||ptype==='mouse')return;
  if(Math.hypot(e.clientX-sx,e.clientY-sy)>12)cancelPress();
 },{passive:true});
 document.addEventListener('pointerup',e=>{
  if(!pressEl||e.pointerId!==pid)return;
  const el=pressEl;pressEl=null;clearTimeout(pressT);
  if(!el.classList.contains('tap-down'))showPress(el,sx,sy);
  releasePress(el);
 },{passive:true});
 document.addEventListener('pointercancel',cancelPress,{passive:true});
 window.addEventListener('blur',cancelPress);
 /* Tastatur (Enter/mellomrom) får samme svar som et trykk */
 document.addEventListener('keydown',e=>{
  if((e.key!=='Enter'&&e.key!==' ')||e.repeat||calm())return;
  const el=tapTarget(document.activeElement);if(!el||el.matches('a')&&e.key===' ')return;
  const r=el.getBoundingClientRect();showPress(el,r.left+r.width/2,r.top+r.height/2);releasePress(el);
 });
 /* iOS viser bare trykk-tilstand når siden lytter på berøring */
 document.addEventListener('touchstart',()=>{},{passive:true});

 /* ----- Vibrasjon på de trykkene der det gir mening ----- */
 const HAP_SEL='[data-qp-act],.rl-step button,[data-act="catalog-add"],[data-act="qty-inc"],[data-act="qty-dec"],.cal-door,[data-tema-opt],.pk-row,.tabs .nav-item,[data-vo-start],[data-voice],.idag-main,.idag-new,[data-act="new-job-quick"],.nj-go,[data-act="toggle-theme"],.vs-mic';
 document.addEventListener('click',e=>{
  const t=e.target;if(!t||!t.closest||t.closest('.rk-hap'))return;
  if(t.closest(HAP_SEL))haptic(false);
  if(t.closest('[data-tema-opt],[data-act="toggle-theme"]'))themeFade();
  const add=t.closest('[data-act="catalog-add"],[data-qp-act="inc"]');
  if(add)flyToJobs(add);
 },true);
 document.addEventListener('change',e=>{
  const t=e.target;if(!t||!t.matches||t.closest('.rk-hap'))return;
  if(t.matches('input[type="checkbox"],input[type="radio"]')){if(t.id!=='rk-hap')haptic(false);pop(t,'ck-pop',400);}
 },true);
 document.addEventListener('input',e=>{if(e.target&&e.target.id==='theme-select')themeFade();},true);

 function pop(el,cls,ms){
  if(!el||calm())return;
  el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls);
  clearTimeout(el['_'+cls]);el['_'+cls]=setTimeout(()=>el.classList.remove(cls),ms||500);
 }
 function themeFade(){
  if(calm())return;const h=document.documentElement;
  h.classList.add('theme-fade');clearTimeout(h._tf);h._tf=setTimeout(()=>h.classList.remove('theme-fade'),560);
 }

 /* ----- «+ Jobb»: delen flyr ned i Jobber-fanen ----- */
 function jobsTab(){
  for(const a of $$('.tabs a[data-v="jobber"]')){const r=a.getBoundingClientRect();if(r.width&&r.height&&r.bottom>0&&r.top<innerHeight)return a;}
  return null;
 }
 function flyToJobs(btn){
  if(calm()||S.view==='jobber'||btn.closest('dialog[open],.vo-sheet,.pk-dialog'))return;
  const nav=jobsTab();if(!nav)return;
  const row=btn.closest('.catalogue-product,.variant-row,.remote-item,li')||btn.parentElement;
  const img=row&&[...row.querySelectorAll('img')].find(i=>i.complete&&i.naturalWidth&&i.getBoundingClientRect().width>12);
  const from=(img||btn).getBoundingClientRect();if(!from.width)return;
  const target=(nav.querySelector('svg')||nav).getBoundingClientRect();
  const ax=from.left+from.width/2,ay=from.top+from.height/2,bx=target.left+target.width/2,by=target.top+target.height/2;
  const f=document.createElement('div'),inner=document.createElement('i');
  f.className='rk-fly';f.setAttribute('aria-hidden','true');f.style.left=(ax-24)+'px';f.style.top=(ay-24)+'px';
  if(img){const c=document.createElement('img');c.src=img.currentSrc||img.src;c.alt='';c.referrerPolicy='no-referrer';inner.appendChild(c);}else inner.textContent='+1';
  f.appendChild(inner);document.body.appendChild(f);
  nav.classList.add('fly-wait');
  const dur=Math.min(820,Math.max(560,Math.hypot(bx-ax,by-ay)*0.9)),lift=Math.min(90,40+Math.abs(by-ay)*0.12);
  const done=()=>{
   f.remove();nav.classList.remove('fly-wait');
   pop(nav,'nav-catch',600);
   const b=nav.querySelector('.nav-badge');if(b&&!b.hidden)pop(b,'nav-bump',700);
  };
  if(!f.animate){done();return;}
  f.animate([{transform:'translateX(0)'},{transform:`translateX(${bx-ax}px)`}],{duration:dur,easing:'cubic-bezier(.35,.1,.55,1)',fill:'forwards'});
  const a=inner.animate([
   {transform:'translateY(0) scale(1)',opacity:1,easing:'cubic-bezier(.2,.75,.4,1)'},
   {transform:`translateY(${-lift}px) scale(1.08)`,opacity:1,offset:.3,easing:'cubic-bezier(.6,0,.85,.55)'},
   {transform:`translateY(${by-ay}px) scale(.32)`,opacity:.55}
  ],{duration:dur,fill:'forwards'});
  a.onfinish=done;a.oncancel=done;
  setTimeout(()=>{if(f.isConnected)done();},dur+400);
 }

 /* ----- Meldingen nederst: spretter inn, glir ut ----- */
 let toastOut=0;
 toast=function(msg){
  const t=$('#toast');if(!t)return;
  t.textContent=msg;t.classList.remove('t-out');
  if(!t.hidden)pop(t,'t-again',340);
  t.hidden=false;clearTimeout(toastT);clearTimeout(toastOut);
  toastT=setTimeout(()=>{
   if(calm()){t.hidden=true;return;}
   t.classList.add('t-out');toastOut=setTimeout(()=>{t.hidden=true;t.classList.remove('t-out','t-again');},200);
  },2800);
 };

 /* ----- Bytte side: glir inn fra riktig kant ----- */
 const navOrder=()=>$$('.tabs a[data-v]').map(a=>a.dataset.v);
 const viewKey=()=>S.view+'|'+(S.view==='jobber'&&S.editId&&S.jobs[S.editId]?S.editId:'');
 let lastKey=null,lastView=null,counted=false;
 function slideView(){
  const key=viewKey();
  if(lastKey!==null&&key!==lastKey&&!calm()){
   let dir='fwd';
   if(S.view===lastView)dir=key.split('|')[1]?'fwd':'back';
   else{const o=navOrder(),a=o.indexOf(lastView),b=o.indexOf(S.view);if(a>-1&&b>-1&&b<a)dir='back';}
   const v=$('#view');
   if(v){v.dataset.dir=dir;v.classList.remove('view-in');void v.offsetWidth;v.classList.add('view-in');clearTimeout(v._vt);v._vt=setTimeout(()=>v.classList.remove('view-in'),460);}
  }
  lastKey=key;lastView=S.view;
 }
 /* Nedtellingen til jul teller opp første gang den vises */
 function countUp(){
  if(counted||calm())return;
  const el=document.querySelector('.xc-num');if(!el)return;
  const n=parseInt(el.textContent,10);if(!(n>1)||String(n)!==el.textContent.trim())return;
  counted=true;const t0=performance.now(),dur=Math.min(1100,500+n*12);
  const step=t=>{
   if(!el.isConnected)return;
   const p=Math.min(1,(t-t0)/dur),k=1-Math.pow(1-p,3);
   el.textContent=String(Math.round(n*k));
   if(p<1)requestAnimationFrame(step);else{el.textContent=String(n);pop(el,'num-pop',500);}
  };
  el.textContent='0';requestAnimationFrame(step);
 }
 const renderBefore994=render;
 render=function(){
  const r=renderBefore994.apply(this,arguments);
  try{slideView();countUp();}catch(e){}
  return r;
 };

 /* ----- Nye rader og bilder i siden ----- */
 const ROW='.catalogue-product[data-product-key],li[data-line],.jobcard[data-id]';
 const rowId=el=>(el.matches('li[data-line]')?'L':el.matches('.jobcard')?'J':'P')+(el.dataset.productKey||el.dataset.line||el.dataset.id||'');
 function waitImg(img){
  if(img.complete||img.classList.contains('img-wait'))return;
  img.classList.add('img-wait','img-fade');
  const done=()=>{
   img.removeEventListener('load',done);img.removeEventListener('error',done);
   img.classList.remove('img-wait');setTimeout(()=>img.classList.remove('img-fade'),420);
  };
  img.addEventListener('load',done);img.addEventListener('error',done);setTimeout(done,4500);
 }
 const mo=new MutationObserver(muts=>{
  if(calm())return;
  const gone=new Set(),added=[],imgs=[];
  for(const m of muts){
   for(const n of m.removedNodes){if(n.nodeType!==1)continue;if(n.matches(ROW))gone.add(rowId(n));for(const x of n.querySelectorAll(ROW))gone.add(rowId(x));}
   for(const n of m.addedNodes){
    if(n.nodeType!==1)continue;
    if(n.matches(ROW))added.push(n);for(const x of n.querySelectorAll(ROW))added.push(x);
    if(n.tagName==='IMG')imgs.push(n);for(const x of n.querySelectorAll('img'))imgs.push(x);
   }
  }
  for(const img of imgs)waitImg(img);
  if(!added.length)return;
  const vh=innerHeight,now=performance.now();let i=0;
  for(const [k,t] of rowAnim)if(now-t>700)rowAnim.delete(k);
  for(const el of added){
   if(!el.isConnected||el.closest('.skeleton'))continue;
   const id=rowId(el),started=rowAnim.get(id);
   /* Lista tegnes ofte på nytt mens treffene kommer inn: fortsett animasjonen der den var */
   if(started!=null){if(now-started<440)rowIn(el,started-now);continue;}
   if(gone.has(id))continue;
   const r=el.getBoundingClientRect();if(r.bottom<-1600||r.top>vh+1600)continue;
   if(el.matches('li[data-line]')&&gone.size){el.classList.add('row-new');setTimeout(()=>el.classList.remove('row-new'),1000);continue;}
   if(i>7)continue;
   const d=i++*40;rowAnim.set(id,now+d);rowIn(el,d);
  }
 });
 const rowAnim=new Map();
 function rowIn(el,delay){
  el.style.animationDelay=Math.round(delay)+'ms';el.classList.add('row-in');
  setTimeout(()=>{el.classList.remove('row-in');el.style.animationDelay='';},Math.max(0,delay)+480);
 }
 const viewEl=$('#view');if(viewEl)mo.observe(viewEl,{childList:true,subtree:true});

 /* ----- Tall som endrer seg spretter litt ----- */
 const totalsBefore994=updateTotals;
 updateTotals=function(){
  const tb=()=>{const b=$('#totalbar b');return b?b.textContent:'';};
  const before=tb(),old=new Map($$('[data-line] .line-sum,.ol-qty').map(el=>[el,el.textContent]));
  const r=totalsBefore994.apply(this,arguments);
  if(!calm()){
   const nb=$('#totalbar b');if(before&&nb&&nb.textContent!==before)popNum(nb);
   for(const [el,t] of old)if(el.isConnected&&el.textContent!==t)popNum(el);
  }
  return r;
 };
 function popNum(el){if(getComputedStyle(el).display==='inline')el.style.display='inline-block';pop(el,'num-pop',500);}

 /* ----- Utfolding (details) glir ned ----- */
 document.addEventListener('toggle',e=>{const d=e.target;if(d&&d.tagName==='DETAILS'&&d.open)pop(d,'det-in',400);},true);

 /* ----- Oppsett: vibrasjon av/på (bare på enheter med berøring) ----- */
 const settingsBefore994=viewOppsett;
 viewOppsett=function(){
  const html=settingsBefore994.apply(this,arguments);if(!touchy)return html;
  const t=document.createElement('template');t.innerHTML=html;
  const f=t.content.querySelector('.tema-field');
  if(f){const w=document.createElement('template');w.innerHTML=`<label class="check-line rk-hap-line"><input id="rk-hap" type="checkbox"${hapOn()?' checked':''}>Vibrasjon når du trykker på + og −, «+ Jobb» og menyen</label>`;f.after(w.content);}
  return t.innerHTML;
 };
 document.addEventListener('change',e=>{
  if(!e.target||e.target.id!=='rk-hap')return;
  try{localStorage.setItem(HAP_KEY,e.target.checked?'på':'av');}catch(x){}
  if(e.target.checked)haptic(true);
  toast(e.target.checked?'Vibrasjon er på':'Vibrasjon er av');
 });

 Object.assign(I,{haptic,pop});
}

/* ---------- Versjon 9.9.6: julelandsby – snø på kantene, lysslynger og et levende vinterbilde ---------- */
{
/* JW = julelandsby. Illustrasjonssett: alle figurer tegnes med samme målestokk (1 m ≈ 14 enheter i mellomgrunnen). */
const JW=(()=>{
 let seed=7;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const r1=n=>Math.round(n*10)/10;
 const P={sky0:'#081329',sky1:'#13254a',sky2:'#2b4374',snow:'#f2f6fc',snow2:'#d7e3f2',snow3:'#a9bdd8',tree:'#163a31',tree2:'#1f4d40',win:'#ffd479',glow:'#ffb347',ice:'#cde9f5',ice2:'#93c9e2',wood:'#7a4b2c',wood2:'#5a3520'};
 /* Gran med snø på hver etasje */
 function pine(x,y,h,o={}){
  const c=o.c||P.tree,c2=o.c2||P.tree2,t=[];
  t.push(`<rect x="${r1(x-h*.035)}" y="${r1(y-h*.1)}" width="${r1(h*.07)}" height="${r1(h*.12)}" fill="#3b2a20"/>`);
  for(let i=0;i<3;i++){
   const top=y-h+i*h*.27,th=h*.44,w=h*(.36+.17*i),b=top+th;
   t.push(`<path d="M${r1(x)} ${r1(top)}L${r1(x+w/2)} ${r1(b)}Q${r1(x)} ${r1(b-th*.14)} ${r1(x-w/2)} ${r1(b)}Z" fill="${i%2?c2:c}"/>`);
   t.push(`<path d="M${r1(x)} ${r1(top+.5)}L${r1(x+w*.23)} ${r1(top+th*.44)}Q${r1(x+w*.12)} ${r1(top+th*.37)} ${r1(x+w*.03)} ${r1(top+th*.47)}Q${r1(x-w*.1)} ${r1(top+th*.36)} ${r1(x-w*.24)} ${r1(top+th*.45)}Z" fill="${P.snow}" opacity=".95"/>`);
   t.push(`<path d="M${r1(x+w*.3)} ${r1(b-th*.06)}q${r1(w*.1)} ${r1(th*.04)} ${r1(w*.2)} ${r1(th*.06)}q${r1(-w*.12)} ${r1(-th*.02)} ${r1(-w*.2)} ${r1(-th*.06)}Z" fill="${P.snow2}"/>`);
  }
  if(o.lights){for(let i=0;i<7;i++){const yy=y-h*.82+i*h*.11,xx=x+(i%2?1:-1)*h*(.08+i*.03);t.push(`<circle class="jw-tw" cx="${r1(xx)}" cy="${r1(yy)}" r="${r1(h*.022)}" fill="${['#ffd166','#ff6b6b','#8ce99a','#74c0fc'][i%4]}"/>`);}t.push(`<path d="M${r1(x)} ${r1(y-h-h*.06)}l${r1(h*.03)} ${r1(h*.06)}l${r1(h*.06)} 0l${r1(-h*.05)} ${r1(h*.04)}l${r1(h*.02)} ${r1(h*.06)}l${r1(-h*.06)} ${r1(-h*.035)}l${r1(-h*.06)} ${r1(h*.035)}l${r1(h*.02)} ${r1(-h*.06)}l${r1(-h*.05)} ${r1(-h*.04)}l${r1(h*.06)} 0z" fill="#ffd166"/>`);}
  return `<g class="jw-pine">${t.join('')}</g>`;
 }
 /* Røyk fra pipa: tre dotter som stiger og blir borte */
 function smoke(x,y,s=1,id=''){
  let g='';for(let i=0;i<4;i++){const d=(i*1.4).toFixed(1);
   g+=`<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(5*s)}" fill="#e8eef6" opacity="0"><animate attributeName="cy" values="${r1(y)};${r1(y-46*s)}" dur="5.6s" begin="${d}s" repeatCount="indefinite"/><animate attributeName="cx" values="${r1(x)};${r1(x+6*s)};${r1(x+18*s)}" dur="5.6s" begin="${d}s" repeatCount="indefinite"/><animate attributeName="r" values="${r1(4*s)};${r1(11*s)}" dur="5.6s" begin="${d}s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.55;.3;0" dur="5.6s" begin="${d}s" repeatCount="indefinite"/></circle>`;}
  return `<g class="jw-smoke"${id?` id="${id}"`:''}>${g}</g>`;
 }
 /* Vindu med varmt lys og sprosser */
 function win(x,y,w,h,o={}){
  const fr=o.frame||'#f4efe6',lit=o.lit!==false;
  return `<g class="jw-win${lit?' is-lit':''}"${o.id?` id="${o.id}"`:''}><rect x="${r1(x-w*.6)}" y="${r1(y-h*.5)}" width="${r1(w*2.2)}" height="${r1(h*2)}" fill="url(#jwGlow)" class="jw-wglow"/><rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="${lit?P.win:'#2a2f45'}" class="jw-wpane"/><path d="M${r1(x+w/2)} ${r1(y)}v${r1(h)}M${r1(x)} ${r1(y+h*.48)}h${r1(w)}" stroke="${fr}" stroke-width="${r1(Math.max(1,w*.09))}"/><rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" fill="none" stroke="${fr}" stroke-width="${r1(Math.max(1.2,w*.12))}"/><path d="M${r1(x-w*.12)} ${r1(y-1)}q${r1(w*.6)} ${r1(-h*.18)} ${r1(w*1.24)} 0z" fill="${P.snow}"/><rect x="${r1(x-w*.1)}" y="${r1(y+h)}" width="${r1(w*1.2)}" height="${r1(Math.max(1.5,h*.12))}" fill="${P.snow}"/></g>`;
 }
 /* Hus i trekvart: gavl foran, langvegg til høyre, snø på taket og istapper */
 function house(x,y,w,h,o={}){
  const c=o.c||'#a8323a',cs=o.cs||'#7d222a',roof=o.roof||'#3a2b2b',rh=w*(o.pitch||.52),d=w*(o.depth||.8),k=d*.28,t=[];
  const gx=x+w/2,gy=y-h-rh;
  t.push(`<ellipse cx="${r1(x+w*.5+d*.5)}" cy="${r1(y+2)}" rx="${r1((w+d)*.62)}" ry="${r1(h*.07)}" fill="#9db1cc" opacity=".55"/>`);
  t.push(`<path d="M${r1(x+w)} ${r1(y)}L${r1(x+w+d)} ${r1(y-k)}V${r1(y-h-k)}L${r1(x+w)} ${r1(y-h)}Z" fill="${cs}"/>`);
  t.push(`<path d="M${r1(x)} ${r1(y)}V${r1(y-h)}L${r1(gx)} ${r1(gy)}L${r1(x+w)} ${r1(y-h)}V${r1(y)}Z" fill="${c}"/>`);
  if(o.boards!==false)t.push(`<path d="M${r1(x+1.5)} ${r1(y)}V${r1(y-h)}M${r1(x+w-1.5)} ${r1(y)}V${r1(y-h)}" stroke="#f1ebe0" stroke-width="${r1(w*.035)}" opacity=".9"/>`);
  for(let i=1;i<6;i++)t.push(`<path d="M${r1(x+w+d*i/6)} ${r1(y-k*i/6)}V${r1(y-h-k*i/6)}" stroke="#000" stroke-opacity=".08" stroke-width="1"/>`);
  /* takflate */
  const e=w*.08;
  t.push(`<path d="M${r1(gx)} ${r1(gy)}L${r1(gx+d)} ${r1(gy-k)}L${r1(x+w+d+e)} ${r1(y-h-k+e*.55)}L${r1(x+w+e)} ${r1(y-h+e*.55)}Z" fill="${roof}"/>`);
  t.push(`<path d="M${r1(gx+1)} ${r1(gy-1)}L${r1(gx+d+1)} ${r1(gy-k-1)}L${r1(x+w+d+e*.6)} ${r1(y-h-k+e*.2)}Q${r1(x+w+d*.5)} ${r1(y-h-k*.5+e*.9)} ${r1(x+w+e*.6)} ${r1(y-h+e*.2)}Z" fill="${P.snow}"/>`);
  t.push(`<path d="M${r1(gx+d*.15)} ${r1(gy-k*.15+3)}L${r1(x+w+d*.85)} ${r1(y-h-k*.85-2)}" stroke="${P.snow2}" stroke-width="${r1(w*.05)}" stroke-linecap="round" opacity=".7"/>`);
  /* vindskier på gavlen */
  t.push(`<path d="M${r1(x-e)} ${r1(y-h+e*.55)}L${r1(gx)} ${r1(gy-2)}L${r1(x+w+e)} ${r1(y-h+e*.55)}" fill="none" stroke="${roof}" stroke-width="${r1(w*.07)}" stroke-linejoin="round"/>`);
  t.push(`<path d="M${r1(x-e)} ${r1(y-h+e*.55-w*.045)}L${r1(gx)} ${r1(gy-2-w*.045)}L${r1(x+w+e)} ${r1(y-h+e*.55-w*.045)}" fill="none" stroke="${P.snow}" stroke-width="${r1(w*.05)}" stroke-linejoin="round" stroke-linecap="round"/>`);
  /* istapper under takfoten */
  let ic='';for(let i=0;i<7;i++){const xx=x+w+e*.6+(d*.95)*i/7,yy=y-h-k*i/7+e*.25,L=3+((i*37)%7);ic+=`M${r1(xx)} ${r1(yy)}l1.6 0l-.8 ${L}z`;}
  t.push(`<path d="${ic}" fill="#e6f4fb" opacity=".95"/>`);
  /* pipe */
  if(o.chimney!==false){const cx=gx+d*.62,cy=gy-k*.62+(rh*.05);t.push(`<path d="M${r1(cx)} ${r1(cy+rh*.42)}V${r1(cy-rh*.12)}h${r1(w*.13)}V${r1(cy+rh*.36)}Z" fill="#6b3b2f"/><rect x="${r1(cx-2)}" y="${r1(cy-rh*.16)}" width="${r1(w*.13+4)}" height="${r1(rh*.08)}" rx="2" fill="${P.snow}"/>`);t.push(smoke(cx+w*.065,cy-rh*.2,w/90,o.smokeId));}
  /* vinduer og dør */
  const ww=w*.2,wh=h*.34;
  if(o.front===false){}
  else if(o.door!==false){t.push(`<rect x="${r1(gx-w*.1)}" y="${r1(y-h*.5)}" width="${r1(w*.2)}" height="${r1(h*.5)}" fill="${o.doorC||'#4a2c22'}"/><circle cx="${r1(gx+w*.06)}" cy="${r1(y-h*.25)}" r="1.1" fill="#f2c14e"/><path d="M${r1(gx-w*.14)} ${r1(y-h*.53)}h${r1(w*.28)}" stroke="${P.snow}" stroke-width="2.4" stroke-linecap="round"/>`);
   t.push(win(x+w*.1,y-h*.66,ww*.8,wh,{id:o.winId?o.winId+'a':''}));t.push(win(x+w*.74,y-h*.66,ww*.8,wh,{id:o.winId?o.winId+'b':''}));}
  else{t.push(win(x+w*.16,y-h*.7,ww,wh*1.1));t.push(win(x+w*.64,y-h*.7,ww,wh*1.1));}
  if(o.front!==false)t.push(win(gx-ww*.35,gy+rh*.46,ww*.7,rh*.34));
  /* vinduer på langveggen (skjevt) */
  for(let i=0;i<2;i++){const sx=x+w+d*(.22+i*.42),sy=y-h*.62-k*(.22+i*.42);t.push(`<g transform="translate(${r1(sx)} ${r1(sy)}) skewY(${r1(-Math.atan(k/d)*57.3)})">${win(0,0,d*.2,h*.32,{frame:'#efe7da'})}</g>`);}
  if(o.wreath)t.push(`<circle cx="${r1(gx)}" cy="${r1(y-h*.36)}" r="${r1(w*.055)}" fill="none" stroke="#2f7d4f" stroke-width="${r1(w*.03)}"/><circle cx="${r1(gx)}" cy="${r1(y-h*.36+w*.055)}" r="1.4" fill="#d23a44"/>`);
  return `<g class="jw-house"${o.id?` id="${o.id}" role="button" tabindex="0" aria-label="${o.label||'Hus'}"`:''}>${t.join('')}</g>`;
 }
 function church(x,y,s=1){
  const w=64*s,h=50*s,gx=x+w/2,rh=w*.6,top=y-h-rh,t=[];
  t.push(house(x,y,w,h,{c:'#ece6dc',cs:'#c4bcae',roof:'#3d3434',pitch:.6,depth:1.05,chimney:false,door:false,boards:false}));
  for(let i=0;i<2;i++)t.push(`<path d="M${r1(x+w*(.18+i*.46))} ${r1(y-h*.18)}v${r1(-h*.42)}a${r1(w*.09)} ${r1(w*.09)} 0 0 1 ${r1(w*.18)} 0v${r1(h*.42)}z" fill="${P.win}" class="jw-cwin"/>`);
  t.push(`<path d="M${r1(gx-6*s)} ${r1(y)}v${r1(-15*s)}a${r1(6*s)} ${r1(6*s)} 0 0 1 ${r1(12*s)} 0v${r1(15*s)}z" fill="#5a3520"/><path d="M${r1(gx-8*s)} ${r1(y-16*s)}h${r1(16*s)}" stroke="${P.snow}" stroke-width="2.4" stroke-linecap="round"/>`);
  /* tårnet står på gavlen */
  const tw=20*s,tx=gx-tw/2,tb=top+rh*.55,tt=tb-30*s;
  t.push(`<rect x="${r1(tx)}" y="${r1(tt)}" width="${r1(tw)}" height="${r1(tb-tt)}" fill="#ece6dc"/><rect x="${r1(tx+tw)}" y="${r1(tt-3*s)}" width="${r1(7*s)}" height="${r1(tb-tt)}" fill="#c4bcae" transform="skewY(-14)" transform-origin="${r1(tx+tw)} ${r1(tt)}"/>`);
  t.push(`<path d="M${r1(tx+4*s)} ${r1(tt+6*s)}h${r1(tw-8*s)}v${r1(12*s)}h${r1(-(tw-8*s))}z" fill="#2a2f45" opacity=".55"/>`);
  t.push(`<g id="jw-bell"><path d="M${r1(gx-4.5*s)} ${r1(tt+16*s)}q0 ${r1(-8*s)} ${r1(4.5*s)} ${r1(-8*s)}q${r1(4.5*s)} 0 ${r1(4.5*s)} ${r1(8*s)}l${r1(1.4*s)} ${r1(1.8*s)}h${r1(-11.8*s)}z" fill="#f2c14e"/></g>`);
  t.push(`<path d="M${r1(tx-3*s)} ${r1(tt+1)}L${r1(gx)} ${r1(tt-46*s)}L${r1(tx+tw+3*s)} ${r1(tt+1)}Z" fill="#3d3434"/><path d="M${r1(gx)} ${r1(tt-46*s)}L${r1(gx-6*s)} ${r1(tt-16*s)}L${r1(gx+1*s)} ${r1(tt-13*s)}Z" fill="${P.snow}" opacity=".92"/><path d="M${r1(tx-3*s)} ${r1(tt+1)}h${r1(tw+6*s)}" stroke="${P.snow}" stroke-width="2.6" stroke-linecap="round"/>`);
  t.push(`<path d="M${r1(gx)} ${r1(tt-46*s)}v${r1(-11*s)}M${r1(gx-4*s)} ${r1(tt-53*s)}h${r1(8*s)}" stroke="#f2c14e" stroke-width="${r1(1.6*s)}"/>`);
  return `<g class="jw-church" id="jw-church" role="button" tabindex="0" aria-label="Kirka – ring med klokka">${t.join('')}</g>`;
 }
 /* Menneske (målestokk: s=1 ≈ 1,75 m ≈ 24 enheter) */
 function person(x,y,s=1,o={}){
  const coat=o.coat||'#c4313b',hat=o.hat||'#2f5f9e',pants=o.pants||'#2b3348',skin='#f1c6a6',t=[];
  const S=v=>r1(v*s);
  t.push(`<ellipse cx="${r1(x)}" cy="${r1(y+.5)}" rx="${S(7)}" ry="${S(1.6)}" fill="#7f95b5" opacity=".45"/>`);
  t.push(`<path d="M${r1(x-3.2*s)} ${r1(y)}l${S(.8)} ${S(-9)}h${S(2.2)}l${S(.4)} ${S(9)}zM${r1(x+.4*s)} ${r1(y)}l${S(-.2)} ${S(-9)}h${S(2.2)}l${S(.8)} ${S(9)}z" fill="${pants}"/>`);
  t.push(`<path d="M${r1(x-3.8*s)} ${r1(y)}h${S(3.4)}M${r1(x+.6*s)} ${r1(y)}h${S(3.4)}" stroke="#2a1d17" stroke-width="${S(1.8)}" stroke-linecap="round"/>`);
  t.push(`<path d="M${r1(x-4.6*s)} ${r1(y-8*s)}q${S(-.4)} ${S(-8)} ${S(1.6)} ${S(-10.5)}h${S(6)}q${S(2)} ${S(2.5)} ${S(1.6)} ${S(10.5)}z" fill="${coat}"/>`);
  if(o.arm==='up')t.push(`<path d="M${r1(x+3.4*s)} ${r1(y-16.5*s)}l${S(3.5)} ${S(-5)}" stroke="${coat}" stroke-width="${S(2.4)}" stroke-linecap="round"/><circle cx="${r1(x+7.4*s)}" cy="${r1(y-22*s)}" r="${S(1.3)}" fill="#fff"/>`);
  else t.push(`<path d="M${r1(x-3.8*s)} ${r1(y-16*s)}l${S(-1.6)} ${S(6.5)}M${r1(x+3.8*s)} ${r1(y-16*s)}l${S(1.6)} ${S(6.5)}" stroke="${coat}" stroke-width="${S(2.4)}" stroke-linecap="round"/>`);
  t.push(`<path d="M${r1(x-3.4*s)} ${r1(y-18.6*s)}h${S(6.8)}" stroke="${o.scarf||'#f2c14e'}" stroke-width="${S(2.2)}" stroke-linecap="round"/>`);
  t.push(`<circle cx="${r1(x)}" cy="${r1(y-21.6*s)}" r="${S(3)}" fill="${skin}"/>`);
  t.push(`<path d="M${r1(x-3.2*s)} ${r1(y-22*s)}q${S(.2)} ${S(-4.4)} ${S(3.2)} ${S(-4.4)}q${S(3)} 0 ${S(3.2)} ${S(4.4)}z" fill="${hat}"/><circle cx="${r1(x)}" cy="${r1(y-26.6*s)}" r="${S(1.3)}" fill="#fff"/>`);
  return `<g class="jw-p">${t.join('')}</g>`;
 }
 /* Skiløper i fart (tegnet rundt 0,0 – flyttes med transform) */
 function skier(s=1,coat='#d23a44'){
  const S=v=>r1(v*s);
  return `<path d="M${S(-11)} ${S(0)}h${S(22)}q${S(3)} 0 ${S(4)} ${S(-2.5)}" stroke="#2b3348" stroke-width="${S(1.4)}" fill="none" stroke-linecap="round"/><path d="M${S(-3)} ${S(-1)}l${S(1)} ${S(-6)}l${S(-2)} ${S(-4)}M${S(2)} ${S(-1)}l${S(-1)} ${S(-6)}" stroke="#2b3348" stroke-width="${S(2.2)}" stroke-linecap="round"/><path d="M${S(-4)} ${S(-9)}q${S(1)} ${S(-7)} ${S(6)} ${S(-8)}l${S(2)} ${S(5)}q${S(-3)} ${S(3)} ${S(-3)} ${S(4)}z" fill="${coat}"/><circle cx="${S(5.5)}" cy="${S(-18)}" r="${S(2.6)}" fill="#f1c6a6"/><path d="M${S(3)} ${S(-18.6)}q${S(.5)} ${S(-4)} ${S(3.4)} ${S(-3.6)}q${S(2)} ${S(.6)} ${S(1.6)} ${S(3)}z" fill="#f2f6fc"/><circle cx="${S(4.4)}" cy="${S(-22.4)}" r="${S(1.2)}" fill="#d23a44"/><path d="M${S(3)} ${S(-12)}l${S(-9)} ${S(10)}M${S(4)} ${S(-12)}l${S(-6)} ${S(11)}" stroke="#9aa5b8" stroke-width="${S(.8)}"/>`;
 }
 function snowman(x,y,s=1,o={}){
  const S=v=>r1(v*s);
  return `<g class="jw-snowman"${o.id?` id="${o.id}" role="button" tabindex="0" aria-label="Snømann"`:''}><ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${S(14)}" ry="${S(2.6)}" fill="#8da3c2" opacity=".5"/>
  <circle cx="${r1(x)}" cy="${r1(y-10*s)}" r="${S(11)}" fill="#f6f9fd"/><path d="M${r1(x+3*s)} ${r1(y-20*s)}a${S(11)} ${S(11)} 0 0 1 0 ${S(20)}a${S(13)} ${S(13)} 0 0 0 0 ${S(-20)}z" fill="${P.snow2}"/>
  <circle cx="${r1(x)}" cy="${r1(y-26*s)}" r="${S(8)}" fill="#f6f9fd"/><circle cx="${r1(x)}" cy="${r1(y-38.5*s)}" r="${S(5.8)}" fill="#fbfdff"/>
  <path d="M${r1(x-7*s)} ${r1(y-27*s)}l${S(-10)} ${S(-7)}l${S(-2)} ${S(-3)}M${r1(x-14*s)} ${r1(y-31.6*s)}l${S(-2)} ${S(2)}M${r1(x+7*s)} ${r1(y-27*s)}l${S(10)} ${S(-8)}l${S(3)} ${S(-1)}" stroke="#5a3520" stroke-width="${S(1.3)}" stroke-linecap="round" fill="none"/>
  <circle cx="${r1(x-2*s)}" cy="${r1(y-40*s)}" r="${S(.8)}" fill="#222"/><circle cx="${r1(x+2*s)}" cy="${r1(y-40*s)}" r="${S(.8)}" fill="#222"/><path d="M${r1(x)} ${r1(y-38.4*s)}l${S(6)} ${S(1.4)}l${S(-6)} ${S(1)}z" fill="#f08a24"/>
  <path d="M${r1(x-6*s)} ${r1(y-33.6*s)}q${S(6)} ${S(3)} ${S(12)} 0" stroke="#d23a44" stroke-width="${S(2.6)}" fill="none" stroke-linecap="round"/><path d="M${r1(x+3.5*s)} ${r1(y-33*s)}l${S(1.5)} ${S(7)}" stroke="#d23a44" stroke-width="${S(2.4)}" stroke-linecap="round"/>
  <circle cx="${r1(x)}" cy="${r1(y-28*s)}" r="${S(.9)}" fill="#333"/><circle cx="${r1(x)}" cy="${r1(y-24*s)}" r="${S(.9)}" fill="#333"/>
  <g class="jw-hat"><rect x="${r1(x-6.5*s)}" y="${r1(y-45*s)}" width="${S(13)}" height="${S(1.8)}" rx="${S(.9)}" fill="#1f1f24"/><rect x="${r1(x-4.2*s)}" y="${r1(y-53*s)}" width="${S(8.4)}" height="${S(8.4)}" fill="#1f1f24"/><rect x="${r1(x-4.2*s)}" y="${r1(y-47.6*s)}" width="${S(8.4)}" height="${S(1.6)}" fill="#d23a44"/></g></g>`;
 }
 function igloo(x,y,s=1){
  const S=v=>r1(v*s);let lines='';
  for(let i=1;i<4;i++){const ry=y-i*7*s,half=Math.sqrt(Math.max(0,1-Math.pow(i*7/24,2)))*32*s;lines+=`M${r1(x-half)} ${r1(ry)}H${r1(x+half)}`;}
  for(let i=0;i<4;i++){const yy=y-(i*7+3.5)*s;const half=Math.sqrt(Math.max(0,1-Math.pow((i*7+3.5)/24,2)))*32*s;for(let j=-2;j<=2;j++){const xx=x+(j+(i%2)*.5)*half/2.4;if(Math.abs(xx-x)<half-2)lines+=`M${r1(xx)} ${r1(yy-3.5*s)}v${S(7)}`;}}
  return `<g class="jw-igloo"><ellipse cx="${r1(x)}" cy="${r1(y+1)}" rx="${S(40)}" ry="${S(3.4)}" fill="#8da3c2" opacity=".5"/><path d="M${r1(x-32*s)} ${r1(y)}a${S(32)} ${S(24)} 0 0 1 ${S(64)} 0z" fill="#f3f8fd"/><path d="M${r1(x+8*s)} ${r1(y-23*s)}a${S(32)} ${S(24)} 0 0 1 ${S(24)} ${S(23)}h${S(-10)}a${S(30)} ${S(24)} 0 0 0 ${S(-14)} ${S(-23)}z" fill="${P.snow2}"/><path d="${lines}" stroke="#c3d3e8" stroke-width="${S(.9)}"/><path d="M${r1(x-26*s)} ${r1(y)}v${S(-6)}a${S(9)} ${S(9)} 0 0 1 ${S(18)} 0v${S(6)}z" fill="#eef4fb"/><path d="M${r1(x-22*s)} ${r1(y)}v${S(-5)}a${S(5)} ${S(5)} 0 0 1 ${S(10)} 0v${S(5)}z" fill="#ffb347"/><path d="M${r1(x-22*s)} ${r1(y)}v${S(-5)}a${S(5)} ${S(5)} 0 0 1 ${S(10)} 0v${S(5)}z" fill="url(#jwGlow)" opacity=".9"/></g>`;
 }
 function lamp(x,y,s=1){const S=v=>r1(v*s);return `<g class="jw-lamp"><circle cx="${r1(x)}" cy="${r1(y-34*s)}" r="${S(16)}" fill="url(#jwGlow)" opacity=".8"/><path d="M${r1(x)} ${r1(y)}v${S(-30)}" stroke="#2c2c34" stroke-width="${S(2)}"/><path d="M${r1(x-3.5*s)} ${r1(y-30*s)}h${S(7)}l${S(-1)} ${S(-7)}h${S(-5)}z" fill="#ffd479" stroke="#2c2c34" stroke-width="${S(.8)}"/><path d="M${r1(x-4.5*s)} ${r1(y-37*s)}h${S(9)}l${S(-4.5)} ${S(-3)}z" fill="#2c2c34"/><path d="M${r1(x-4.6*s)} ${r1(y-37.6*s)}q${S(4.6)} ${S(-4)} ${S(9.2)} 0z" fill="${P.snow}"/></g>`;}
 function fence(x1,x2,y,s=1){let d='',sn='';for(let x=x1;x<=x2;x+=9*s){d+=`M${r1(x)} ${r1(y)}v${r1(-10*s)}`;sn+=`<ellipse cx="${r1(x)}" cy="${r1(y-10.5*s)}" rx="${r1(2*s)}" ry="${r1(1.2*s)}" fill="${P.snow}"/>`;}
  return `<g><path d="${d}M${r1(x1)} ${r1(y-7*s)}H${r1(x2)}M${r1(x1)} ${r1(y-3*s)}H${r1(x2)}" stroke="#6b4a33" stroke-width="${r1(1.6*s)}"/><path d="M${r1(x1)} ${r1(y-7.8*s)}H${r1(x2)}" stroke="${P.snow}" stroke-width="${r1(1.2*s)}"/>${sn}</g>`;}
 function stars(n,w,h,seedv){seed=seedv||11;let g='';for(let i=0;i<n;i++){const x=rnd()*w,y=rnd()*h,r=.5+rnd()*1.3;g+=`<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="#fff" opacity="${(.35+rnd()*.6).toFixed(2)}">${i%4===0?`<animate attributeName="opacity" values=".2;1;.2" dur="${(2+rnd()*3).toFixed(1)}s" begin="${(rnd()*3).toFixed(1)}s" repeatCount="indefinite"/>`:''}</circle>`;}return `<g class="jw-stars">${g}</g>`;}
 function aurora(w,y){return `<g class="jw-aurora" id="jw-aurora" opacity=".55"><path d="M-20 ${y+40}C${w*.2} ${y-30} ${w*.35} ${y+70} ${w*.55} ${y+10}S${w*.85} ${y+50} ${w+20} ${y-10}V${y+60}C${w*.8} ${y+100} ${w*.6} ${y+40} ${w*.4} ${y+95}S${w*.1} ${y+70} -20 ${y+100}Z" fill="url(#jwAur)"><animate attributeName="d" dur="14s" repeatCount="indefinite" values="M-20 ${y+40}C${w*.2} ${y-30} ${w*.35} ${y+70} ${w*.55} ${y+10}S${w*.85} ${y+50} ${w+20} ${y-10}V${y+60}C${w*.8} ${y+100} ${w*.6} ${y+40} ${w*.4} ${y+95}S${w*.1} ${y+70} -20 ${y+100}Z;M-20 ${y+20}C${w*.18} ${y+30} ${w*.38} ${y-20} ${w*.58} ${y+30}S${w*.82} ${y-10} ${w+20} ${y+20}V${y+80}C${w*.8} ${y+60} ${w*.62} ${y+100} ${w*.42} ${y+70}S${w*.12} ${y+110} -20 ${y+80}Z;M-20 ${y+40}C${w*.2} ${y-30} ${w*.35} ${y+70} ${w*.55} ${y+10}S${w*.85} ${y+50} ${w+20} ${y-10}V${y+60}C${w*.8} ${y+100} ${w*.6} ${y+40} ${w*.4} ${y+95}S${w*.1} ${y+70} -20 ${y+100}Z"/></path></g>`;}
 function snowfall(w,h,n,seedv){seed=seedv||5;let a='';for(let i=0;i<n;i++){const x=rnd()*w,y=rnd()*h,r=.8+rnd()*1.8;a+=`<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}"/>`;}
  return `<g class="jw-fall" fill="#fff" opacity=".8"><g>${a}<animateTransform attributeName="transform" type="translate" values="0 ${-h};14 0" dur="16s" repeatCount="indefinite"/></g><g>${a}<animateTransform attributeName="transform" type="translate" values="0 0;14 ${h}" dur="16s" repeatCount="indefinite"/></g></g>`;}
 function defs(){return `<defs><linearGradient id="jwSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.sky0}"/><stop offset=".55" stop-color="${P.sky1}"/><stop offset="1" stop-color="${P.sky2}"/></linearGradient>
  <radialGradient id="jwGlow"><stop offset="0" stop-color="#ffcc66" stop-opacity=".75"/><stop offset=".45" stop-color="#ffb347" stop-opacity=".25"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>
  <radialGradient id="jwMoon"><stop offset=".3" stop-color="#fff8dc" stop-opacity=".5"/><stop offset="1" stop-color="#fff8dc" stop-opacity="0"/></radialGradient>
  <linearGradient id="jwAur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cf5c4" stop-opacity="0"/><stop offset=".45" stop-color="#5ef2b0" stop-opacity=".55"/><stop offset=".75" stop-color="#3fd1c6" stop-opacity=".25"/><stop offset="1" stop-color="#7b6cf6" stop-opacity="0"/></linearGradient>
  <linearGradient id="jwIce" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6f6fc"/><stop offset="1" stop-color="#9fd0e6"/></linearGradient>
  <linearGradient id="jwHill" gradientUnits="userSpaceOnUse" x1="0" y1="150" x2="0" y2="470"><stop offset="0" stop-color="#f4f8fd"/><stop offset="1" stop-color="#c9d8ea"/></linearGradient>
  <linearGradient id="jwFar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3c5684"/><stop offset="1" stop-color="#263b62"/></linearGradient></defs>`;}
 /* Nisse (liten, ca. 1 m) */
 function nisse(x,y,s=1,o={}){
  const S=v=>r1(v*s);
  return `<g class="jw-nisse"${o.id?` id="${o.id}"`:''}><ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${S(8)}" ry="${S(1.6)}" fill="#7f95b5" opacity=".45"/>
  <path d="M${r1(x-3.4*s)} ${r1(y)}v${S(-5)}h${S(2.6)}v${S(5)}zM${r1(x+.8*s)} ${r1(y)}v${S(-5)}h${S(2.6)}v${S(5)}z" fill="#4a5568"/><path d="M${r1(x-4.6*s)} ${r1(y)}h${S(4.2)}M${r1(x+.6*s)} ${r1(y)}h${S(4.2)}" stroke="#3b2a20" stroke-width="${S(2)}" stroke-linecap="round"/>
  <path d="M${r1(x-5*s)} ${r1(y-4.4*s)}q${S(-.6)} ${S(-8)} ${S(2)} ${S(-10.4)}h${S(6)}q${S(2.6)} ${S(2.4)} ${S(2)} ${S(10.4)}z" fill="#c4313b"/><path d="M${r1(x-5*s)} ${r1(y-5.4*s)}h${S(10)}" stroke="#3b2a20" stroke-width="${S(1.4)}"/><rect x="${r1(x-1*s)}" y="${r1(y-6.2*s)}" width="${S(2)}" height="${S(1.6)}" fill="#f2c14e"/>
  ${o.arm?o.arm:`<path d="M${r1(x-4.2*s)} ${r1(y-13*s)}l${S(-1.8)} ${S(6)}M${r1(x+4.2*s)} ${r1(y-13*s)}l${S(1.8)} ${S(6)}" stroke="#c4313b" stroke-width="${S(2.2)}" stroke-linecap="round"/>`}
  <circle cx="${r1(x)}" cy="${r1(y-17.4*s)}" r="${S(3.2)}" fill="#f1c6a6"/><path d="M${r1(x-3.4*s)} ${r1(y-17*s)}q${S(.4)} ${S(6.4)} ${S(3.4)} ${S(6.6)}q${S(3)} ${S(-.2)} ${S(3.4)} ${S(-6.6)}q${S(-3.4)} ${S(1.8)} ${S(-6.8)} 0z" fill="#f4f1ea"/><circle cx="${r1(x+.2*s)}" cy="${r1(y-16.8*s)}" r="${S(.9)}" fill="#e8a08a"/>
  <path d="M${r1(x-3.8*s)} ${r1(y-18.4*s)}q${S(1)} ${S(-6)} ${S(5)} ${S(-6.4)}q${S(4)} ${S(1)} ${S(6)} ${S(4.4)}q${S(-3)} ${S(-1.4)} ${S(-3.4)} ${S(.4)}l${S(-.2)} ${S(1.6)}z" fill="#c4313b"/><circle cx="${r1(x+7.4*s)}" cy="${r1(y-20*s)}" r="${S(1.5)}" fill="#f4f1ea"/><path d="M${r1(x-4*s)} ${r1(y-18.2*s)}h${S(7.8)}" stroke="#f4f1ea" stroke-width="${S(1.6)}" stroke-linecap="round"/></g>`;
 }
 /* Stor kakaokopp med damp */
 function mug(x,y,s=1,o={}){
  const S=v=>r1(v*s);let st='';
  for(let i=0;i<3;i++){const sx=x-8*s+i*8*s;st+=`<path d="M${r1(sx)} ${r1(y-34*s)}c${S(-5)} ${S(-6)} ${S(5)} ${S(-10)} 0 ${S(-17)}c${S(-4)} ${S(-6)} ${S(4)} ${S(-9)} 0 ${S(-15)}" fill="none" stroke="#f4f7fb" stroke-width="${S(2.4)}" stroke-linecap="round" opacity="0"><animate attributeName="opacity" values="0;.6;0" dur="3.6s" begin="${(i*1.1).toFixed(1)}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 6;${i%2?2:-2} -10" dur="3.6s" begin="${(i*1.1).toFixed(1)}s" repeatCount="indefinite"/></path>`;}
  return `<g class="jw-mug"${o.id?` id="${o.id}" role="button" tabindex="0" aria-label="${o.label||'Varm kakao'}"`:''}>${st}<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${S(22)}" ry="${S(3.4)}" fill="#7f95b5" opacity=".45"/>
  <path d="M${r1(x+14*s)} ${r1(y-24*s)}c${S(11)} 0 ${S(11)} ${S(14)} 0 ${S(14)}" fill="none" stroke="#a8282f" stroke-width="${S(3.6)}"/>
  <path d="M${r1(x-15*s)} ${r1(y-33*s)}h${S(30)}l${S(-2)} ${S(29)}q0 ${S(4)} ${S(-4)} ${S(4)}h${S(-18)}q${S(-4)} 0 ${S(-4)} ${S(-4)}z" fill="#c4313b"/>
  <path d="M${r1(x+6*s)} ${r1(y-33*s)}h${S(9)}l${S(-2)} ${S(29)}q0 ${S(4)} ${S(-4)} ${S(4)}h${S(-3)}z" fill="#a8282f"/>
  <g fill="#f4f1ea">${[[-9,-24],[-1,-18],[7,-25],[-6,-11],[4,-10],[10,-15]].map(([a,b])=>`<circle cx="${r1(x+a*s)}" cy="${r1(y+b*s)}" r="${S(1.6)}"/>`).join('')}</g>
  <ellipse cx="${r1(x)}" cy="${r1(y-33*s)}" rx="${S(15)}" ry="${S(3.2)}" fill="#5b3420"/><ellipse cx="${r1(x)}" cy="${r1(y-33*s)}" rx="${S(15)}" ry="${S(3.2)}" fill="none" stroke="#e7d8c9" stroke-width="${S(1.2)}"/>
  <g class="jw-marsh"><rect x="${r1(x-7*s)}" y="${r1(y-37*s)}" width="${S(6)}" height="${S(5)}" rx="${S(1.4)}" fill="#fff"/><rect x="${r1(x+1*s)}" y="${r1(y-38*s)}" width="${S(6)}" height="${S(5)}" rx="${S(1.4)}" fill="#fbe3ea"/></g>
  <path d="M${r1(x+5*s)} ${r1(y-34*s)}l${S(8)} ${S(-14)}" stroke="#c9ced8" stroke-width="${S(1.8)}" stroke-linecap="round"/></g>`;
 }
 /* Pepperkakemann (tegnet rundt bunnen) */
 function ginger(x,y,s=1,o={}){
  const S=v=>r1(v*s);
  return `<g class="jw-ginger"${o.id?` id="${o.id}"`:''}><path d="M${r1(x)} ${r1(y-20*s)}c${S(-4)} 0 ${S(-5)} ${S(4)} ${S(-3)} ${S(6)}l${S(-6)} ${S(1)}c${S(-2)} ${S(.4)} ${S(-2)} ${S(3.4)} 0 ${S(3.4)}l${S(5)} ${S(.2)}l${S(-3)} ${S(8)}c${S(-.8)} ${S(2)} ${S(1.6)} ${S(3)} ${S(2.6)} ${S(1.4)}l${S(4.4)} ${S(-6)}l${S(4.4)} ${S(6)}c${S(1)} ${S(1.6)} ${S(3.4)} ${S(.6)} ${S(2.6)} ${S(-1.4)}l${S(-3)} ${S(-8)}l${S(5)} ${S(-.2)}c${S(2)} 0 ${S(2)} ${S(-3)} 0 ${S(-3.4)}l${S(-6)} ${S(-1)}c${S(2)} ${S(-2)} ${S(1)} ${S(-6)} ${S(-3)} ${S(-6)}z" fill="#b8692e" stroke="#8f4c1c" stroke-width="${S(.6)}"/>
  <path d="M${r1(x-6*s)} ${r1(y-12*s)}l${S(2)} ${S(.4)}l${S(-2)} ${S(.6)}M${r1(x+6*s)} ${r1(y-12*s)}l${S(-2)} ${S(.4)}l${S(2)} ${S(.6)}M${r1(x-3*s)} ${r1(y-2.6*s)}l${S(1.4)} ${S(1)}M${r1(x+3*s)} ${r1(y-2.6*s)}l${S(-1.4)} ${S(1)}M${r1(x-1.6*s)} ${r1(y-15.2*s)}q${S(1.6)} ${S(1.4)} ${S(3.2)} 0" stroke="#fff" stroke-width="${S(.8)}" fill="none" stroke-linecap="round"/>
  <circle cx="${r1(x-1.3*s)}" cy="${r1(y-17*s)}" r="${S(.6)}" fill="#fff"/><circle cx="${r1(x+1.3*s)}" cy="${r1(y-17*s)}" r="${S(.6)}" fill="#fff"/><circle cx="${r1(x)}" cy="${r1(y-11*s)}" r="${S(.7)}" fill="#d23a44"/><circle cx="${r1(x)}" cy="${r1(y-8*s)}" r="${S(.7)}" fill="#2f7d4f"/></g>`;
 }
 function woodpile(x,y,s=1){const S=v=>r1(v*s);let g='';for(let r=0;r<3;r++)for(let i=0;i<5-r;i++){const cx=x+(i+r*.5)*8*s,cy=y-4*s-r*7*s;g+=`<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${S(3.8)}" fill="#a8723f" stroke="#6e4423" stroke-width="${S(.8)}"/><circle cx="${r1(cx)}" cy="${r1(cy)}" r="${S(1.4)}" fill="none" stroke="#6e4423" stroke-width="${S(.5)}"/>`;}
  return `<g>${g}<path d="M${r1(x-4*s)} ${r1(y-23*s)}q${S(20)} ${S(-6)} ${S(40)} ${S(2)}l0 ${S(3)}q${S(-20)} ${S(-5)} ${S(-40)} ${S(-2)}z" fill="${P.snow}"/></g>`;}
 function gift(x,y,w,h,c,rb){return `<g><rect x="${r1(x)}" y="${r1(y-h)}" width="${r1(w)}" height="${r1(h)}" fill="${c}"/><path d="M${r1(x+w/2)} ${r1(y-h)}v${r1(h)}M${r1(x)} ${r1(y-h*.55)}h${r1(w)}" stroke="${rb}" stroke-width="${r1(Math.max(1.2,w*.12))}"/><path d="M${r1(x+w/2)} ${r1(y-h)}c${r1(-w*.3)} ${r1(-h*.4)} ${r1(-w*.45)} 0 0 0c${r1(w*.3)} ${r1(-h*.4)} ${r1(w*.45)} 0 0 0" fill="none" stroke="${rb}" stroke-width="${r1(Math.max(1,w*.08))}"/></g>`;}
 function lantern(x,y,s=1){const S=v=>r1(v*s);return `<g class="jw-lantern"><circle cx="${r1(x)}" cy="${r1(y)}" r="${S(18)}" fill="url(#jwGlow)"/><path d="M${r1(x)} ${r1(y-14*s)}v${S(6)}" stroke="#2c2c34" stroke-width="${S(1)}"/><path d="M${r1(x-4*s)} ${r1(y-8*s)}h${S(8)}l${S(1)} ${S(12)}h${S(-10)}z" fill="#ffd479" stroke="#2c2c34" stroke-width="${S(1.1)}"/><path d="M${r1(x-5*s)} ${r1(y-8*s)}h${S(10)}l${S(-5)} ${S(-3)}z" fill="#2c2c34"/><circle cx="${r1(x)}" cy="${r1(y-1*s)}" r="${S(1.8)}" fill="#fff6d8"><animate attributeName="r" values="${S(1.6)};${S(2.2)};${S(1.5)};${S(2)}" dur="1.3s" repeatCount="indefinite"/></circle></g>`;}
 return {nisse,mug,ginger,woodpile,gift,lantern,P,r1,pine,smoke,win,house,church,person,skier,snowman,igloo,lamp,fence,stars,aurora,snowfall,defs,rnd,setSeed:v=>{seed=v;}};
})();

function village(JW){
 const {P,r1,pine,house,church,person,skier,snowman,igloo,lamp,fence,stars,aurora,snowfall,defs}=JW;
 const W=1200,H=460,t=[];
 t.push(defs());
 t.push(`<rect width="${W}" height="${H}" fill="url(#jwSky)"/>`);
 t.push(stars(90,W,250,3));
 t.push(`<g id="jw-sky-hit" class="jw-hit" role="button" tabindex="0" aria-label="Nordlyset"><rect width="${W}" height="150" fill="transparent"/>${aurora(W,40)}</g>`);
 t.push(`<circle cx="1050" cy="74" r="60" fill="url(#jwMoon)"/><circle cx="1050" cy="74" r="20" fill="#fff6d8"/><circle cx="1043" cy="69" r="4" fill="#efe3bd" opacity=".7"/><circle cx="1056" cy="81" r="3" fill="#efe3bd" opacity=".6"/>`);
 /* fjell langt bak */
 t.push(`<g class="jw-l1"><path d="M0 250L90 196L150 222L250 150L330 206L420 170L520 232L640 160L720 214L820 176L930 230L1040 168L1120 210L1200 186V330H0Z" fill="url(#jwFar)"/>
 <path d="M250 150L232 168L246 166L258 176L270 164L285 170ZM640 160L622 178L636 176L648 186L660 174L676 180ZM1040 168L1022 186L1036 184L1048 194L1060 182L1074 188ZM420 170L404 184L418 183L428 190L440 181Z" fill="#dbe6f4" opacity=".9"/></g>`);
 /* skog bak landsbyen */
 let forest='';for(let i=0;i<34;i++){const x=360+i*25+((i*37)%11),h=34+((i*53)%28);forest+=pine(x,318-((i*13)%8),h,{c:'#183c37',c2:'#1d463f'});}
 t.push(`<g class="jw-l2">${forest}</g>`);
 t.push(`<g class="jw-l3"><path d="M0 326Q520 312 660 322T980 314T1200 318V460H0Z" fill="url(#jwHill)"/></g>`);
 /* skibakken */
 t.push(`<g class="jw-l2b"><path d="M-20 176Q60 140 150 168Q290 214 420 300Q470 330 560 344L560 460H-20Z" fill="url(#jwHill)"/>
 <path d="M150 168Q290 214 420 300Q470 330 560 344" fill="none" stroke="#c3d3e8" stroke-width="3" opacity=".7"/>
 <path id="jw-track" d="M62 160C140 170 220 205 290 248S420 322 470 334S560 350 620 354" fill="none" stroke="#dbe6f3" stroke-width="2" stroke-dasharray="4 5" opacity=".9"/>
 ${pine(20,190,58)}${pine(46,176,40)}${pine(180,206,44)}${pine(214,222,36)}${pine(110,330,52)}${pine(146,346,38)}
 <path d="M48 160l3-22 3 22zM44 140h14" stroke="#7a4b2c" stroke-width="1.6" fill="#d23a44"/>
 <g id="jw-skier" transform="translate(62 158) rotate(8)">${skier(.9)}</g>
 <path id="jw-hill-hit" class="jw-hit" role="button" tabindex="0" aria-label="Skibakken – send skiløperen ned" d="M-20 176Q60 140 150 168Q290 214 420 300Q470 330 520 338L520 380L-20 380Z" fill="transparent"/></g>`);
 /* bakken i landsbyen */
 t.push(`<g class="jw-l3b">
 ${house(470,330,70,50,{c:'#a8323a',cs:'#7d222a',wreath:true,id:'jw-h1',winId:'jw-h1w',smokeId:'jw-s1',label:'Det røde huset'})}
 ${church(600,330,1)}
 ${pine(742,330,74,{lights:true})}
 ${house(790,332,62,44,{c:'#cf9634',cs:'#9f6c22',roof:'#40302a',id:'jw-h2',smokeId:'jw-s2',label:'Det gule huset'})}
 ${house(918,328,54,40,{c:'#e3ddd1',cs:'#b5ac9d',roof:'#7d222a',id:'jw-h3',smokeId:'jw-s3',label:'Det hvite huset',boards:false,doorC:'#2f5f9e'})}
 ${house(1040,334,66,46,{c:'#8f2d33',cs:'#661d23',roof:'#3a2b2b',id:'jw-h4',smokeId:'jw-s4',label:'Låven',door:false,chimney:false})}
 ${lamp(590,338,.9)}${lamp(880,340,.9)}${lamp(1018,342,.9)}
 ${fence(1110,1196,346,1)}
 ${person(706,346,.85,{coat:'#2f5f9e',hat:'#d23a44'})}${person(720,347,.65,{coat:'#e3a92b',hat:'#2f7d4f',scarf:'#d23a44'})}
 </g>`);
 /* forgrunn: isen, snømannen og igloen */
 t.push(`<g class="jw-l4"><path d="M0 388Q260 368 520 384T900 382T1200 380V460H0Z" fill="#f4f8fd"/><path d="M0 410Q300 398 600 410T1200 404V460H0Z" fill="#e4edf8"/>
 <g id="jw-pond" class="jw-hit" role="button" tabindex="0" aria-label="Skøytedammen – få skøyteløperne til å snurre"><ellipse cx="700" cy="420" rx="160" ry="24" fill="url(#jwIce)"/><ellipse cx="700" cy="420" rx="160" ry="24" fill="none" stroke="#f4f8fd" stroke-width="4"/><path d="M590 414q60 -8 130 -2M640 426q70 6 150 -4" stroke="#fff" stroke-width="1.4" opacity=".7" fill="none"/>
  <g id="jw-sk1"><g transform="translate(0 0)">${person(0,0,.95,{coat:'#d23a44',hat:'#f2f6fc',scarf:'#2f7d4f'})}</g><animateMotion dur="18s" repeatCount="indefinite" path="M560 418a140 14 0 1 0 280 0a140 14 0 1 0 -280 0"/></g>
  <g id="jw-sk2"><g>${person(0,0,.8,{coat:'#2f7d4f',hat:'#e3a92b',scarf:'#d23a44'})}</g><animateMotion dur="18s" repeatCount="indefinite" path="M840 424a140 14 0 1 0 -280 0a140 14 0 1 0 280 0"/></g></g>
 ${snowman(436,430,.66,{id:'jw-snowman'})}
 <g id="jw-igloo" class="jw-hit" role="button" tabindex="0" aria-label="Igloen – snøballkrig">${igloo(1072,426,1.25)}${person(1004,432,.78,{coat:'#e3a92b',hat:'#d23a44',arm:'up'})}${person(1152,434,.76,{coat:'#2f5f9e',hat:'#2f7d4f'})}<circle id="jw-ball" cx="1006" cy="412" r="2.4" fill="#fff" opacity="0"/></g>
 <g><path d="M262 440l44 -2" stroke="#7a4b2c" stroke-width="3" stroke-linecap="round"/><path d="M258 440q-4 0 -4 -4M302 438q4 0 4 -4" stroke="#7a4b2c" stroke-width="2" fill="none"/><rect x="266" y="432" width="34" height="5" rx="2" fill="#b5462e"/>${person(282,432,.7,{coat:'#2f7d4f',hat:'#d23a44'})}</g>
 ${pine(18,470,120)}${pine(1186,470,110)}${pine(1140,462,70)}
 </g>`);
 t.push(snowfall(W,H,70,9));
 return `<svg class="jw-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Julelandsby: skibakke, kirke, hus med røyk fra pipa, skøytedam, snømann og iglo">${t.join('')}</svg>`;
}

function workshop(JW){
 const {P,r1,pine,house,person,nisse,mug,ginger,woodpile,gift,lantern,win,stars,aurora,snowfall,defs,smoke}=JW;
 const W=1200,H=460,t=[];
 t.push(defs());
 t.push(`<rect width="${W}" height="${H}" fill="url(#jwSky)"/>`,stars(80,W,240,21));
 t.push(`<circle cx="150" cy="70" r="56" fill="url(#jwMoon)"/><circle cx="150" cy="70" r="17" fill="#fff6d8"/>`);
 let back='';for(let i=0;i<40;i++){const x=i*31+((i*29)%13),h=44+((i*41)%34);back+=pine(x,300-((i*17)%10),h,{c:'#163632',c2:'#1b4039'});}
 t.push(`<g class="jw-l1"><path d="M0 240Q300 200 600 232T1200 222V330H0Z" fill="#2a4169"/>${back}</g>`);
 t.push(`<g class="jw-l3"><path d="M0 322Q300 304 600 318T1200 310V460H0Z" fill="url(#jwHill)"/></g>`);
 /* Verkstedet: rød låve med åpne dører */
 const bx=290,by=360,bw=220,bh=92,D=64,dh=74,dx=bx+bw/2-D/2;
 t.push(`<defs><linearGradient id="jwShop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd58a" stop-opacity=".5"/><stop offset="1" stop-color="#ff9f43" stop-opacity=".95"/></linearGradient></defs>`);
 t.push(`<g class="jw-l3b" id="jw-shop" role="button" tabindex="0" aria-label="Verkstedet – nissen snekrer">
  ${house(bx,by,bw,bh,{c:'#a8323a',cs:'#7d222a',roof:'#3a2b2b',pitch:.4,depth:.5,front:false,chimney:false,boards:false})}
  ${[...Array(10)].map((_,i)=>`<path d="M${bx+11+i*22} ${by}V${by-bh}" stroke="#000" stroke-opacity=".1" stroke-width="1.4"/>`).join('')}
  <rect x="${dx}" y="${by-dh}" width="${D}" height="${dh}" fill="#4a2814"/><rect x="${dx}" y="${by-dh}" width="${D}" height="${dh}" fill="url(#jwShop)"/>
  <path d="M${dx+4} ${by-58}h${D-8}" stroke="#3b2414" stroke-width="2.4"/>
  <path d="M${dx+10} ${by-70}v11M${dx+7} ${by-70}h6" stroke="#c9ced8" stroke-width="1.8"/><path d="M${dx+20} ${by-71}l10 10" stroke="#8a5a34" stroke-width="2.4"/><rect x="${dx+34}" y="${by-70}" width="14" height="6" fill="#c9ced8"/><circle cx="${dx+54}" cy="${by-68}" r="3" fill="none" stroke="#c9ced8" stroke-width="1.6"/>
  <rect x="${dx+4}" y="${by-28}" width="${D-8}" height="5" fill="#8a5a34"/><path d="M${dx+8} ${by-23}v23M${dx+D-8} ${by-23}v23" stroke="#6e4423" stroke-width="3"/>
  <path d="M${dx+12} ${by-31}h26q6 0 7 -5" stroke="#b5462e" stroke-width="3.4" fill="none" stroke-linecap="round"/><path d="M${dx+15} ${by-31}v-3M${dx+35} ${by-31}v-3" stroke="#6e4423" stroke-width="1.6"/>
  <g id="jw-shopnisse">${nisse(dx+46,by-1,1.45,{arm:`<g id="jw-hammer"><path d="M${dx+51} ${by-20}l9 -8" stroke="#c4313b" stroke-width="3" stroke-linecap="round"/><path d="M${dx+59} ${by-27}l6 -10" stroke="#8a5a34" stroke-width="2.2"/><rect x="${dx+61}" y="${by-42}" width="10" height="4.6" rx="1" fill="#6b7280" transform="rotate(30 ${dx+66} ${by-40})"/></g><path d="M${dx+40} ${by-20}l-3 8" stroke="#c4313b" stroke-width="3" stroke-linecap="round"/>`})}</g>
  <g id="jw-sparks" opacity="0">${[0,1,2,3,4].map(i=>`<circle cx="${dx+40+i*3}" cy="${by-38-i*2}" r="1.3" fill="#ffd166"/>`).join('')}</g>
  <path d="M${dx} ${by}v-${dh}h-30v${dh}z" fill="#8f2830"/><path d="M${dx} ${by-dh}h-30v${dh}h30M${dx-28} ${by-dh+2}l26 ${dh-4}M${dx-28} ${by-2}l26 ${-(dh-4)}" stroke="#f1ebe0" stroke-width="2.6" fill="none"/>
  <path d="M${dx+D} ${by}v-${dh}h30v${dh}z" fill="#8f2830"/><path d="M${dx+D} ${by-dh}h30v${dh}h-30M${dx+D+2} ${by-dh+2}l26 ${dh-4}M${dx+D+2} ${by-2}l26 ${-(dh-4)}" stroke="#f1ebe0" stroke-width="2.6" fill="none"/>
  <path d="M${dx-34} ${by-dh-3}h${D+68}" stroke="#f1ebe0" stroke-width="3.4"/>
  <rect x="${bx+bw/2-38}" y="${by-bh-30}" width="76" height="20" rx="3" fill="#3a2414"/><text x="${bx+bw/2}" y="${by-bh-15.5}" text-anchor="middle" font-family="Georgia,serif" font-size="12" font-weight="700" letter-spacing="1" fill="#f2c14e">VERKSTED</text>
  ${lantern(dx-44,by-dh-6,1)}${lantern(dx+D+44,by-dh-6,1)}
 </g>`);
 /* Hytta med pepperkaker i vinduet */
 const hx=760,hy=352;
 t.push(`<g class="jw-l3b">${house(hx,hy,150,92,{c:'#e3ddd1',cs:'#b5ac9d',roof:'#7d222a',door:false,depth:.55,pitch:.48,smokeId:'jw-s1',boards:false})}
  <g id="jw-bakery" role="button" tabindex="0" aria-label="Kjøkkenvinduet – pepperkakene">
  <rect x="${hx+22}" y="${hy-70}" width="106" height="52" fill="#ffd27a"/><rect x="${hx+10}" y="${hy-82}" width="130" height="76" fill="url(#jwGlow)" opacity=".7"/>
  <path d="M${hx+22} ${hy-70}h106v52h-106z" fill="none" stroke="#f4efe6" stroke-width="5"/><path d="M${hx+75} ${hy-70}v52" stroke="#f4efe6" stroke-width="3"/>
  <path d="M${hx+28} ${hy-70}q24 18 0 46M${hx+122} ${hy-70}q-24 18 0 46" fill="#d23a44" opacity=".9"/>
  <rect x="${hx+34}" y="${hy-26}" width="82" height="4" fill="#8a8f99"/>
  ${ginger(hx+46,hy-26,.62,{id:'jw-g1'})}${ginger(hx+62,hy-26,.62,{id:'jw-g2'})}${ginger(hx+104,hy-26,.62,{id:'jw-g3'})}
  <path d="M${hx+80} ${hy-27}c-2 -6 6 -9 7 -3c1 -6 9 -3 7 3l-7 6z" fill="#b8692e"/>
  <path d="M${hx+16} ${hy-14}h118v6h-118z" fill="${P.snow}"/><path d="M${hx+18} ${hy-70}h114" stroke="${P.snow}" stroke-width="4" stroke-linecap="round"/>
  </g></g>`);
 /* forgrunn */
 t.push(`<g class="jw-l4"><path d="M0 392Q300 372 600 388T1200 384V460H0Z" fill="#f4f8fd"/><path d="M0 414Q300 404 600 414T1200 408V460H0Z" fill="#e4edf8"/>
  ${woodpile(150,412,1.3)}<g><rect x="214" y="398" width="22" height="16" rx="3" fill="#8a5a34"/><ellipse cx="225" cy="398" rx="11" ry="3" fill="#c49a6c"/><path d="M226 398l10 -22" stroke="#6e4423" stroke-width="2.4"/><path d="M232 378l8 4l-4 6z" fill="#9aa3b2"/></g>
  <g><path d="M560 430h70" stroke="#6e4423" stroke-width="3"/><path d="M556 430q-6 0 -6 -6M630 430q6 0 6 -6" stroke="#6e4423" stroke-width="2.4" fill="none"/>${gift(568,426,18,16,'#2f7d4f','#f2c14e')}${gift(588,426,14,22,'#c4313b','#fff')}${gift(604,426,20,13,'#2f5f9e','#f2c14e')}${gift(586,404,12,9,'#f2c14e','#c4313b')}</g>
  ${person(680,430,1,{coat:'#2f5f9e',hat:'#d23a44'})}${person(700,431,.72,{coat:'#e3a92b',hat:'#2f7d4f',arm:'up'})}
  ${pine(40,470,120)}${pine(1110,454,60)}
 </g>`);
 /* rekkverket helt foran, med kakaokoppen */
 t.push(`<g class="jw-l5"><path d="M880 430h340v40H880z" fill="#7a4b2c"/><path d="M880 430h340" stroke="#5a3520" stroke-width="2"/><path d="M876 428q60 -10 120 -4t120 -3t110 2v8H876z" fill="${P.snow}"/><path d="M900 438v40M1000 438v40M1100 438v40" stroke="#5a3520" stroke-width="2" opacity=".5"/>${mug(1010,431,1.7,{id:'jw-cocoa',label:'Kakaoen – mer damp'})}${ginger(1090,431,1.1,{id:'jw-g4'})}</g>`);
 t.push(snowfall(W,H,60,13));
 return `<svg class="jw-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Snekkerverkstedet: nissen snekrer, pepperkaker i vinduet og en kopp varm kakao">${t.join('')}</svg>`;
}

function rink(JW){
 const {P,r1,pine,house,person,mug,win,lamp,stars,aurora,snowfall,defs,lantern,gift}=JW;
 const W=1200,H=460,t=[];
 t.push(defs(),`<rect width="${W}" height="${H}" fill="url(#jwSky)"/>`,stars(90,W,240,31));
 t.push(`<g id="jw-sky-hit" role="button" tabindex="0" aria-label="Nordlyset"><rect width="${W}" height="140" fill="transparent"/>${aurora(W,30)}</g>`);
 let back='';for(let i=0;i<42;i++){const x=i*30+((i*23)%11),h=40+((i*37)%30);back+=pine(x,306-((i*11)%9),h,{c:'#163632',c2:'#1b4039'});}
 t.push(`<g class="jw-l1"><path d="M0 250L120 210L260 236L420 196L560 232L700 204L860 236L1000 200L1200 230V330H0Z" fill="url(#jwFar)"/>${back}</g>`);
 t.push(`<g class="jw-l3"><path d="M0 318Q300 304 600 314T1200 308V460H0Z" fill="url(#jwHill)"/></g>`);
 /* Klokketårnet viser riktig tid */
 const cx=230,base=332;
 t.push(`<g class="jw-l3b" id="jw-clock" role="button" tabindex="0" aria-label="Klokketårnet – hør klokka slå">
  <ellipse cx="${cx+8}" cy="${base+3}" rx="62" ry="6" fill="#9db1cc" opacity=".55"/>
  ${house(cx-56,base,52,40,{c:'#c9c2b6',cs:'#a39b8d',roof:'#3d3434',chimney:false,door:false,boards:false,depth:.5})}
  ${house(cx+10,base,52,40,{c:'#c9c2b6',cs:'#a39b8d',roof:'#3d3434',chimney:false,door:false,boards:false,depth:.5})}
  <rect x="${cx-22}" y="${base-150}" width="44" height="150" fill="#e3ddd1"/><path d="M${cx+22} ${base}l16 -5v-150l-16 5z" fill="#bdb5a8"/>
  <path d="M${cx-22} ${base-100}h44M${cx-22} ${base-50}h44" stroke="#bdb5a8" stroke-width="2"/>
  <path d="M${cx-8} ${base}v-26a8 8 0 0 1 16 0v26z" fill="#5a3520"/>
  ${win(cx-6,base-84,12,20)}
  <circle cx="${cx}" cy="${base-126}" r="18" fill="#fffaf0" stroke="#3d3434" stroke-width="3"/>
  ${[...Array(12)].map((_,i)=>{const a=i*Math.PI/6,r0=i%3?14:12.4;return `<path d="M${r1(cx+Math.sin(a)*r0)} ${r1(base-126-Math.cos(a)*r0)}L${r1(cx+Math.sin(a)*16)} ${r1(base-126-Math.cos(a)*16)}" stroke="#3d3434" stroke-width="${i%3?1:2}"/>`;}).join('')}
  <path id="jw-hh" d="M${cx} ${base-126}V${base-135}" stroke="#2a1d17" stroke-width="3" stroke-linecap="round" transform="rotate(0 ${cx} ${base-126})"/>
  <path id="jw-mh" d="M${cx} ${base-126}V${base-140}" stroke="#2a1d17" stroke-width="2" stroke-linecap="round" transform="rotate(0 ${cx} ${base-126})"/>
  <circle cx="${cx}" cy="${base-126}" r="2" fill="#2a1d17"/>
  <path d="M${cx-28} ${base-148}L${cx} ${base-206}L${cx+28} ${base-148}Z" fill="#7d222a"/><path d="M${cx+28} ${base-148}l14 -5L${cx} ${base-206}z" fill="#5e1a20"/>
  <path d="M${cx} ${base-206}L${cx-14} ${base-176}L${cx-2} ${base-171}Z" fill="${P.snow}"/><path d="M${cx-30} ${base-148}h60" stroke="${P.snow}" stroke-width="4" stroke-linecap="round"/>
  <path d="M${cx} ${base-206}v-12" stroke="#f2c14e" stroke-width="2"/><circle cx="${cx}" cy="${base-220}" r="3.4" fill="#f2c14e"/>
 </g>`);
 /* Kakaobua */
 const kx=930,ky=350;
 t.push(`<g class="jw-l3b" id="jw-stall" role="button" tabindex="0" aria-label="Kakaobua – mer damp fra gryta">
  <ellipse cx="${kx+60}" cy="${ky+3}" rx="80" ry="6" fill="#9db1cc" opacity=".55"/>
  <rect x="${kx}" y="${ky-56}" width="120" height="56" fill="#8a5a34"/>${[...Array(7)].map((_,i)=>`<path d="M${kx} ${ky-8-i*8}h120" stroke="#6e4423" stroke-width="1.2"/>`).join('')}
  <rect x="${kx+8}" y="${ky-52}" width="104" height="22" fill="#ffd27a"/><rect x="${kx-6}" y="${ky-32}" width="132" height="8" fill="#6e4423"/>
  <path d="M${kx-10} ${ky-56}l10 -24h120l10 24z" fill="#fff"/>${[...Array(7)].map((_,i)=>`<path d="M${kx+(i*20)} ${ky-80}l${-10+i*0} 24h10l10 -24z" fill="#c4313b"/>`).join('')}
  <path d="M${kx-10} ${ky-56}q15 10 30 0q15 10 30 0q15 10 30 0q15 10 30 0q15 10 30 0" fill="#fff" stroke="#c4313b" stroke-width="1.4"/>
  <path d="M${kx-8} ${ky-82}h136" stroke="${P.snow}" stroke-width="6" stroke-linecap="round"/>
  <rect x="${kx+30}" y="${ky-106}" width="60" height="20" rx="3" fill="#3a2414"/><text x="${kx+60}" y="${ky-91.5}" text-anchor="middle" font-family="Georgia,serif" font-size="12" font-weight="700" letter-spacing="1" fill="#f2c14e">KAKAO</text>
  <g><rect x="${kx+46}" y="${ky-46}" width="28" height="14" rx="3" fill="#4b5563"/><ellipse cx="${kx+60}" cy="${ky-46}" rx="14" ry="3" fill="#5b3420"/>
  ${[0,1,2].map(i=>`<path d="M${kx+52+i*8} ${ky-50}c-4 -6 4 -9 0 -16c-3 -5 3 -8 0 -13" fill="none" stroke="#f4f7fb" stroke-width="2" stroke-linecap="round" opacity="0" class="jw-steam"><animate attributeName="opacity" values="0;.6;0" dur="3s" begin="${i}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 4;0 -10" dur="3s" begin="${i}s" repeatCount="indefinite"/></path>`).join('')}</g>
  ${[0,1,2,3].map(i=>`<rect x="${kx+14+i*8}" y="${ky-40}" width="5" height="7" rx="1" fill="${i%2?'#fff':'#c4313b'}"/>`).join('')}
  ${person(kx+92,ky-25,.62,{coat:'#2f7d4f',hat:'#c4313b'})}
 </g>`);
 /* Lysslynge over isen */
 let bulbs='';const lx1=330,lx2=880,ly=250;
 const sag=(x)=>{const u=(x-lx1)/(lx2-lx1);return ly+Math.sin(u*Math.PI)*34;};
 let wire=`M${lx1} ${ly}`;for(let x=lx1;x<=lx2;x+=10)wire+=`L${x} ${r1(sag(x))}`;
 for(let i=0;i<28;i++){const x=lx1+15+i*19.5,y=sag(x)+4;bulbs+=`<circle cx="${r1(x)}" cy="${r1(y)}" r="2.6" fill="${['#ffd166','#ff6b6b','#8ce99a','#74c0fc'][i%4]}"${i%3===0?`><animate attributeName="opacity" values="1;.35;1" dur="${1.4+(i%5)*.3}s" repeatCount="indefinite"/></circle>`:'/>'}`;}
 t.push(`<g class="jw-l3b"><path d="M${lx1} ${ly}V346M${lx2} ${ly}V346" stroke="#3b2a20" stroke-width="4"/><path d="${wire}" fill="none" stroke="#2c2c34" stroke-width="1.2"/>${bulbs}</g>`);
 /* Isen med skøyteløpere */
 const skaters=[['#d23a44','#f2f6fc',.95,22,0],['#2f5f9e','#e3a92b',.9,26,1],['#2f7d4f','#d23a44',.75,19,0],['#e3a92b','#2f5f9e',.8,30,1],['#7b4fa0','#f2f6fc',.92,24,0]];
 let sk='';skaters.forEach(([c,h,s,d,rev],i)=>{const rx=230-i*22,ry=26-i*2.4,path=rev?`M${600+rx} 404a${rx} ${ry} 0 1 0 ${-rx*2} 0a${rx} ${ry} 0 1 0 ${rx*2} 0`:`M${600-rx} 404a${rx} ${ry} 0 1 1 ${rx*2} 0a${rx} ${ry} 0 1 1 ${-rx*2} 0`;sk+=`<g class="jw-skater">${person(0,0,s,{coat:c,hat:h})}<animateMotion dur="${d}s" repeatCount="indefinite" path="${path}" begin="${-(i*3.7).toFixed(1)}s"/></g>`;});
 t.push(`<g class="jw-l4"><path d="M0 376Q300 362 600 372T1200 368V460H0Z" fill="#f4f8fd"/>
  <g id="jw-pond" role="button" tabindex="0" aria-label="Isen – skøyteløperne snurrer"><ellipse cx="600" cy="404" rx="270" ry="38" fill="url(#jwIce)"/><ellipse cx="600" cy="404" rx="270" ry="38" fill="none" stroke="#f4f8fd" stroke-width="6"/>
  <path d="M400 396q90 -12 200 -4M480 414q120 10 260 -6M650 392q60 -4 120 4" stroke="#fff" stroke-width="1.4" opacity=".7" fill="none"/><g id="jw-skaters">${sk}</g></g>
  ${lamp(320,382,1)}${lamp(880,382,1)}
  <g>${person(146,428,.95,{coat:'#c4313b',hat:'#2f7d4f'})}${person(166,428,.7,{coat:'#74a7d9',hat:'#c4313b',scarf:'#fff'})}<rect x="120" y="420" width="70" height="6" rx="2" fill="#8a5a34"/><rect x="120" y="406" width="70" height="5" rx="2" fill="#8a5a34" opacity="0"/><path d="M128 426v14M182 426v14" stroke="#6e4423" stroke-width="4"/><path d="M118 419h74" stroke="${P.snow}" stroke-width="3" stroke-linecap="round"/></g>
  ${pine(40,470,120)}${pine(1170,470,120,{lights:true})}${pine(1118,456,64)}
 </g>`);
 t.push(snowfall(W,H,70,17));
 return `<svg class="jw-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Skøyteis under lysslynge, klokketårn som viser tida og en kakaobu">${t.join('')}</svg>`;
}

function cabin(JW,hero){
 const {P,r1,pine,house,person,nisse,mug,ginger,woodpile,gift,lantern,win,stars,aurora,snowfall,defs,smoke,snowman}=JW;
 const W=1200,H=460,t=[];
 t.push(defs(),`<rect width="${W}" height="${H}" fill="url(#jwSky)"/>`,stars(100,W,250,41));
 t.push(`<g id="jw-sky-hit" role="button" tabindex="0" aria-label="Nordlyset"><rect width="${W}" height="140" fill="transparent"/>${aurora(W,50)}</g>`);
 t.push(`<circle cx="1060" cy="70" r="56" fill="url(#jwMoon)"/><circle cx="1060" cy="70" r="17" fill="#fff6d8"/>`);
 let back='';for(let i=0;i<44;i++){const x=i*28+((i*19)%13),h=50+((i*43)%40);back+=pine(x,312-((i*7)%10),h,{c:'#14322e',c2:'#193c36'});}
 t.push(`<g class="jw-l1"><path d="M0 232L160 186L300 224L470 176L640 220L800 182L980 226L1200 190V330H0Z" fill="url(#jwFar)"/>${back}</g>`);
 t.push(`<g class="jw-l3"><path d="M0 324Q300 306 600 320T1200 312V460H0Z" fill="url(#jwHill)"/></g>`);
 /* Tømmerhytta */
 const cx=460,cy=356,cw=170,ch=78;
 let logs='';for(let i=0;i<9;i++)logs+=`<rect x="${cx-4}" y="${cy-ch+i*8.6}" width="${cw+8}" height="8" rx="4" fill="${i%2?'#7a4b2c':'#86532f'}"/>`;
 t.push(`<g class="jw-l3b" id="jw-cabin" role="button" tabindex="0" aria-label="Hytta – tenn peisen">
  ${house(cx,cy,cw,ch,{c:'#7a4b2c',cs:'#5a3520',roof:'#2e2622',pitch:.42,depth:.62,front:false,boards:false,smokeId:'jw-s1'})}
  ${logs}${[...Array(6)].map((_,i)=>`<circle cx="${cx-2}" cy="${cy-ch+4+i*14}" r="4.2" fill="#c49a6c" stroke="#6e4423"/><circle cx="${cx+cw+2}" cy="${cy-ch+4+i*14}" r="4.2" fill="#c49a6c" stroke="#6e4423"/>`).join('')}
  <g id="jw-hearth"><rect x="${cx+20}" y="${cy-60}" width="74" height="44" fill="#ffcc70"/><rect x="${cx+4}" y="${cy-76}" width="106" height="76" fill="url(#jwGlow)" opacity=".8"/>
   <rect x="${cx+30}" y="${cy-36}" width="24" height="20" fill="#3b2a20"/><path id="jw-fire" d="M${cx+34} ${cy-16}q2 -12 8 -14q-2 6 4 8q2 -8 6 -9q2 8 -2 15z" fill="#ff7b2e"><animate attributeName="d" dur="1.2s" repeatCount="indefinite" values="M${cx+34} ${cy-16}q2 -12 8 -14q-2 6 4 8q2 -8 6 -9q2 8 -2 15z;M${cx+34} ${cy-16}q1 -10 7 -16q0 7 5 9q1 -7 7 -8q1 9 -3 15z;M${cx+34} ${cy-16}q2 -12 8 -14q-2 6 4 8q2 -8 6 -9q2 8 -2 15z"/></path>
   ${pine(cx+76,cy-17,30,{lights:true})}
   <path d="M${cx+20} ${cy-60}h74v44h-74z" fill="none" stroke="#f4efe6" stroke-width="4"/><path d="M${cx+57} ${cy-60}v44M${cx+20} ${cy-38}h74" stroke="#f4efe6" stroke-width="2.4"/>
   <path d="M${cx+16} ${cy-62}h82" stroke="${P.snow}" stroke-width="4" stroke-linecap="round"/><path d="M${cx+16} ${cy-15}h82" stroke="${P.snow}" stroke-width="3.4" stroke-linecap="round"/></g>
  <rect x="${cx+116}" y="${cy-56}" width="34" height="56" fill="#4a2c22"/><path d="M${cx+112} ${cy-58}h42" stroke="${P.snow}" stroke-width="3" stroke-linecap="round"/><circle cx="${cx+143}" cy="${cy-28}" r="1.6" fill="#f2c14e"/>
  <circle cx="${cx+133}" cy="${cy-44}" r="8" fill="none" stroke="#2f7d4f" stroke-width="3.6"/><circle cx="${cx+133}" cy="${cy-36}" r="1.8" fill="#d23a44"/>
  ${lantern(cx+164,cy-62,.9)}
 </g>`);
 /* Rein og slede */
 const rein=(x,y,s,flip)=>{const S=v=>r1(v*s);return `<g transform="translate(${x} ${y})${flip?' scale(-1 1)':''}"><ellipse cx="0" cy="1" rx="${S(18)}" ry="${S(2.4)}" fill="#7f95b5" opacity=".45"/><path d="M${S(-12)} 0v${S(-13)}M${S(-7)} 0v${S(-13)}M${S(8)} 0v${S(-13)}M${S(12)} 0v${S(-13)}" stroke="#5a3a28" stroke-width="${S(2)}"/><ellipse cx="0" cy="${S(-17)}" rx="${S(16)}" ry="${S(7)}" fill="#8b5a3c"/><ellipse cx="${S(-3)}" cy="${S(-13)}" rx="${S(10)}" ry="${S(3)}" fill="#c9a27e"/><path d="M${S(12)} ${S(-20)}l${S(7)} ${S(-12)}l${S(4)} 0l${S(-4)} ${S(14)}z" fill="#8b5a3c"/><ellipse cx="${S(23)}" cy="${S(-31)}" rx="${S(6)}" ry="${S(3.6)}" fill="#8b5a3c"/><circle cx="${S(28)}" cy="${S(-30)}" r="${S(1.4)}" fill="#3b2a20"/><circle cx="${S(22)}" cy="${S(-33)}" r="${S(.8)}" fill="#111"/><path d="M${S(20)} ${S(-34)}l${S(-3)} ${S(-9)}l${S(-4)} ${S(-3)}M${S(18.6)} ${S(-38)}l${S(4)} ${S(-4)}M${S(23)} ${S(-34)}l${S(2)} ${S(-10)}l${S(4)} ${S(-3)}M${S(24.2)} ${S(-39)}l${S(-3)} ${S(-3)}" stroke="#d8c3a5" stroke-width="${S(1.4)}" fill="none" stroke-linecap="round"/><path d="M${S(-16)} ${S(-19)}l${S(-4)} ${S(-2)}" stroke="#8b5a3c" stroke-width="${S(2)}" stroke-linecap="round"/><path d="M${S(10)} ${S(-21)}q${S(4)} ${S(5)} ${S(9)} ${S(3)}" stroke="#c4313b" stroke-width="${S(2)}" fill="none"/><circle cx="${S(15)}" cy="${S(-17)}" r="${S(1.6)}" fill="#f2c14e"/></g>`;};
 const sleigh=(x,y,s)=>{const S=v=>r1(v*s);return `<g transform="translate(${x} ${y})"><path d="M${S(-26)} 0h${S(52)}q${S(8)} 0 ${S(8)} ${S(-7)}" stroke="#c9a227" stroke-width="${S(2.4)}" fill="none" stroke-linecap="round"/><path d="M${S(-18)} 0v${S(-6)}M${S(14)} 0v${S(-6)}" stroke="#c9a227" stroke-width="${S(2)}"/><path d="M${S(-28)} ${S(-6)}h${S(46)}l${S(8)} ${S(-16)}h${S(-8)}l${S(-4)} ${S(6)}h${S(-30)}q${S(-12)} ${S(-6)} ${S(-12)} ${S(-16)}q${S(-6)} ${S(12)} 0 ${S(26)}z" fill="#c4313b"/><path d="M${S(-28)} ${S(-6)}h${S(46)}" stroke="#f2c14e" stroke-width="${S(1.6)}"/>${gift(-22*s,-16*s,10*s,11*s,'#2f7d4f','#f2c14e')}${gift(-10*s,-16*s,9*s,15*s,'#2f5f9e','#fff')}${gift(0,-16*s,10*s,9*s,'#f2c14e','#c4313b')}</g>`;};
 t.push(`<g class="jw-l3b">${rein(740,368,1.1)}${rein(790,366,1.05)}<path d="M700 352l52 -4" stroke="#6e4423" stroke-width="1.2"/>${sleigh(670,370,1.2)}</g>`);
 /* Hovedfiguren endrer seg med siden */
 let heroSvg='';
 if(hero==='post'){
  heroSvg=`<g id="jw-hero" role="button" tabindex="0" aria-label="Postkassa til nissen – send brevene"><rect x="206" y="326" width="110" height="108" fill="transparent"/><rect x="244" y="380" width="6" height="40" fill="#3b2a20"/><path d="M226 384v-22a21 21 0 0 1 42 0v22z" fill="#c4313b"/><path d="M226 362a21 21 0 0 1 42 0" fill="none" stroke="#8f2129" stroke-width="2"/><rect x="236" y="364" width="22" height="4" rx="2" fill="#2a1d17"/><path d="M224 344q23 -26 46 0" stroke="${P.snow}" stroke-width="6" stroke-linecap="round" fill="none"/><text x="247" y="379" text-anchor="middle" font-family="Georgia,serif" font-size="6.4" font-weight="700" fill="#f2c14e">TIL NISSEN</text>
   ${[0,1,2,3,4].map(i=>`<g class="jw-letter" id="jw-l${i}" transform="translate(${238+i*4} 362)" opacity="${i<2?1:0}"><rect x="-6" y="-4" width="12" height="8" fill="#fbf7ee" stroke="#c9b99a" stroke-width=".6"/><path d="M-6 -4l6 4l6 -4" stroke="#c9b99a" stroke-width=".6" fill="none"/><circle cx="3.4" cy="-1.6" r="1" fill="#d23a44"/></g>`).join('')}
   ${person(292,424,.9,{coat:'#2f5f9e',hat:'#c4313b',arm:'up'})}</g>`;
 }else if(hero==='fort'){
  let blocks='';for(let r=0;r<3;r++)for(let i=0;i<7-r;i++)blocks+=`<rect x="${196+i*16+r*8}" y="${410-r*10}" width="15" height="9.4" rx="1.4" fill="#f4f8fd" stroke="#c3d3e8"/>`;
  heroSvg=`<g id="jw-hero" role="button" tabindex="0" aria-label="Snøborgen – bygg videre"><rect x="160" y="370" width="190" height="64" fill="transparent"/>${blocks}<g id="jw-newblocks"></g>${person(176,424,.8,{coat:'#e3a92b',hat:'#2f7d4f'})}${person(330,426,.85,{coat:'#c4313b',hat:'#2f5f9e',arm:'up'})}<path d="M196 420h112" stroke="#c3d3e8" stroke-width="2"/></g>`;
 }else if(hero==='sled'){
  heroSvg=`<g id="jw-hero" role="button" tabindex="0" aria-label="Akebakken – ake ned"><path d="M-20 338Q60 316 130 318Q200 322 262 366T430 452V460H-20Z" fill="#f4f8fd"/><path d="M130 318Q200 322 262 366T430 452" fill="none" stroke="#d7e3f2" stroke-width="3"/><path id="jw-sledpath" d="M128 314Q200 318 262 362T420 446L470 450" fill="none"/><g id="jw-sled" transform="translate(128 314) rotate(4)"><path d="M-12 0h24q4 0 5 -3" stroke="#7a4b2c" stroke-width="2" fill="none" stroke-linecap="round"/><rect x="-11" y="-5" width="22" height="4" rx="1.6" fill="#c4313b"/>${person(-2,-4,.7,{coat:'#2f7d4f',hat:'#f2c14e'})}${person(7,-4,.6,{coat:'#2f5f9e',hat:'#c4313b'})}</g></g>`;
 }else if(hero==='sleigh'){
  heroSvg=`<g id="jw-hero" role="button" tabindex="0" aria-label="Sleden – send nissen på tur"><rect x="215" y="372" width="140" height="62" fill="transparent"/>${snowman(250,428,.7)}<path d="M300 424h40" stroke="#c3d3e8" stroke-width="2"/></g>`;
 }else{
  heroSvg=`<g id="jw-hero" role="button" tabindex="0" aria-label="Snømannen"><rect x="215" y="372" width="110" height="62" fill="transparent"/>${snowman(250,428,.72,{id:'jw-snowman'})}${person(292,428,.8,{coat:'#c4313b',hat:'#2f7d4f',arm:'up'})}</g>`;
 }
 t.push(`<g class="jw-l4"><path d="M0 384Q300 366 600 380T1200 376V460H0Z" fill="#f4f8fd"/><path d="M0 410Q300 400 600 410T1200 404V460H0Z" fill="#e4edf8"/>
  ${heroSvg}
  ${nisse(860,428,1.15,{id:'jw-walker',arm:`<path d="M${860-4.8} ${428-15}l-3 7" stroke="#c4313b" stroke-width="2.6" stroke-linecap="round"/><path d="M${860+4.6} ${428-15}l4 4" stroke="#c4313b" stroke-width="2.6" stroke-linecap="round"/>`})}${lantern(870,414,.6)}
  ${woodpile(980,420,1.1)}
  ${pine(40,470,124)}${pine(110,462,70)}${pine(1170,470,120,{lights:true})}${pine(1110,456,62)}
 </g>`);
 if(hero==='sleigh')t.push(`<g id="jw-flysleigh" opacity="0">${rein(60,0,.7)}${rein(30,0,.7)}${sleigh(0,4,.75)}${nisse(-4,-6,.8)}</g>`);
 t.push(snowfall(W,H,70,23));
 return `<svg class="jw-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Tømmerhytte i skogen med rein, slede og nisse med lykt">${t.join('')}</svg>`;
}
 /* ----- Hvilket bilde hører til hvilken side ----- */
 const isKos=()=>document.documentElement.dataset.tema==='jul-koselig';
 const calmJ=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 const SCENE_FOR={sok:['village'],jobber:['workshop'],timer:['rink'],notater:['cabin','post'],bygg:['cabin','fort'],kalk:['cabin','sled'],handbok:['cabin','hearth'],oppsett:['cabin','sleigh']};
 const HINTS={village:'Trykk på skibakken, isen, kirka, husene eller igloen',workshop:'Trykk på verkstedet, kjøkkenvinduet eller kakaoen',rink:'Trykk på klokketårnet, isen eller kakaobua','cabin|post':'Trykk på postkassa til nissen','cabin|fort':'Trykk på snøborgen','cabin|sled':'Trykk på akebakken','cabin|hearth':'Trykk på hytta for å fyre i peisen','cabin|sleigh':'Trykk på snømannen – og følg med på himmelen'};
 const FOCUS={village:.52,workshop:.36,rink:.5,cabin:.42,'cabin|post':.3,'cabin|fort':.27,'cabin|sled':.26,'cabin|sleigh':.32};
 const sceneCache=new Map();
 function sceneSvg(name,hero){const k=name+'|'+(hero||'');if(!sceneCache.has(k)){const fn={village,workshop,rink,cabin}[name];sceneCache.set(k,fn(JW,hero));}return sceneCache.get(k);}
 const SC={el:null,key:'',vis:false,raf:0,busy:new Set(),boost:0};
 const jbuzz=s=>{try{I.haptic&&I.haptic(s);}catch(e){}};
 function tone(notes,type){
  if(window.RorkassaLyd&&!window.RorkassaLyd.on())return;
  try{const A=window.AudioContext||window.webkitAudioContext;if(!A)return;const ac=tone.ac||(tone.ac=new A());if(ac.state==='suspended')ac.resume();const t0=ac.currentTime+.02;
   notes.forEach(([f,at,d,g])=>{const o=ac.createOscillator(),gn=ac.createGain();o.type=type||'sine';o.frequency.value=f;gn.gain.setValueAtTime(0,t0+at);gn.gain.linearRampToValueAtTime(g||.14,t0+at+.01);gn.gain.exponentialRampToValueAtTime(.0004,t0+at+d);o.connect(gn);gn.connect(ac.destination);o.start(t0+at);o.stop(t0+at+d+.05);});
  }catch(e){}
 }
 const bell=()=>tone([[784,0,1.6,.12],[1568,0,.9,.04],[659,.45,1.6,.11],[1318,.45,.8,.035],[523,.9,2.2,.12],[1046,.9,1,.04]]);
 function syncScene(){
  const ws=document.querySelector('.workspace');
  if(!isKos()||!ws){if(SC.el){SC.el.remove();SC.el=null;SC.key='';}return;}
  const [name,hero]=SCENE_FOR[S.view]||SCENE_FOR.sok,key=name+'|'+(hero||'');
  if(!SC.el){SC.el=document.createElement('section');SC.el.className='jw-scene';SC.el.setAttribute('data-no-tap','');SC.el.setAttribute('aria-label','Julebilde du kan trykke på');sceneIO.observe(SC.el);}
  if(SC.el.parentElement!==ws||SC.el.nextElementSibling)ws.appendChild(SC.el);
  if(SC.key===key)return;
  SC.key=key;SC.busy.clear();SC.el.dataset.scene=name;
  SC.el.innerHTML=`<div class="jw-ice" aria-hidden="true"></div><p class="jw-hint"><span>${icon('star')}<b class="long">${esc(HINTS[key]||HINTS[name]||'')}</b><b class="short">Trykk på ting i bildet</b></span><span class="jw-swipe">Sveip for å se mer ›</span><span class="jw-snowhint">Hold inne og dra for å strø snø</span></p><div class="jw-frame"><div class="jw-pan">${sceneSvg(name,hero)}</div></div>`;
  const svg=SC.el.querySelector('.jw-svg');
  svg.querySelectorAll('.jw-house,#jw-church,#jw-hearth,#jw-bakery,#jw-shop,#jw-stall,#jw-cabin,#jw-clock').forEach(g=>g.classList.add('dark'));
  if(name==='rink')setClock(svg);
  const fr=SC.el.querySelector('.jw-frame');requestAnimationFrame(()=>{if(fr.scrollWidth>fr.clientWidth+4)fr.scrollLeft=Math.max(0,fr.scrollWidth*(FOCUS[key]||FOCUS[name]||.5)-fr.clientWidth/2);});
  if(!SC.vis||calmJ())try{svg.pauseAnimations();}catch(e){}
  paintP();
 }
 function setClock(svg){const d=new Date(),h=d.getHours()%12+d.getMinutes()/60,m=d.getMinutes();const hh=svg.querySelector('#jw-hh'),mh=svg.querySelector('#jw-mh');if(!hh||!mh)return;const c=hh.getAttribute('transform').match(/rotate\([^ ]+ ([^ ]+) ([^)]+)\)/);const cx=c?c[1]:0,cy=c?c[2]:0;hh.setAttribute('transform',`rotate(${(h*30).toFixed(1)} ${cx} ${cy})`);mh.setAttribute('transform',`rotate(${m*6} ${cx} ${cy})`);}
 setInterval(()=>{if(SC.el&&SC.vis){const s=SC.el.querySelector('.jw-svg');if(s&&s.querySelector('#jw-hh'))setClock(s);}},30000);
 const sceneIO=new IntersectionObserver(es=>{for(const e of es){SC.vis=e.isIntersecting;const svg=SC.el&&SC.el.querySelector('.jw-svg');if(!svg)continue;try{if(SC.vis&&!calmJ())svg.unpauseAnimations();else svg.pauseAnimations();}catch(err){}if(SC.vis)paintP();}},{rootMargin:'120px 0px'});
 /* Når bildet kommer inn i skjermen: lagene glir på plass og lysene tennes ett for ett */
 function paintP(){
  if(!SC.el)return;const svg=SC.el.querySelector('.jw-svg');if(!svg)return;
  const r=SC.el.getBoundingClientRect(),vh=innerHeight||800;
  const p=Math.max(0,Math.min(1,(vh-r.top)/(Math.min(r.height,vh)*.95)));
  if(!calmJ()){const mv=(sel,y)=>{const g=svg.querySelector(sel);if(g)g.style.transform=`translateY(${(y*(1-p)).toFixed(1)}px)`;};mv('.jw-l1',54);mv('.jw-l2',30);mv('.jw-l2b',14);mv('.jw-l3b',12);}
  let i=0;svg.querySelectorAll('.dark,.litup').forEach(g=>{if(g.dataset.manual)return;const on=calmJ()||p>.3+i*.09;g.classList.toggle('dark',!on);g.classList.toggle('litup',on);i++;});
  const au=svg.querySelector('.jw-aurora');if(au)au.style.opacity=(Date.now()<SC.boost?1:(.12+.48*p)).toFixed(2);
 }
 addEventListener('scroll',()=>{if(!SC.el||!SC.vis)return;cancelAnimationFrame(SC.raf);SC.raf=requestAnimationFrame(paintP);},{passive:true});
 addEventListener('resize',()=>{if(SC.el)paintP();},{passive:true});

 /* ----- Små animasjoner når du trykker i bildet ----- */
 const NS='http://www.w3.org/2000/svg';
 function anim(dur,fn,done){const t0=performance.now();const step=now=>{const u=Math.max(0,Math.min(1,(now-t0)/dur));fn(u);if(u<1)requestAnimationFrame(step);else done&&done();};requestAnimationFrame(step);}
 function alongPath(el,path,dur,ease,done){const L=path.getTotalLength();anim(dur,u=>{const k=ease(u),a=path.getPointAtLength(k*L),b=path.getPointAtLength(Math.min(L,k*L+3));el.setAttribute('transform',`translate(${a.x.toFixed(1)} ${a.y.toFixed(1)}) rotate(${(Math.atan2(b.y-a.y,b.x-a.x)*57.3).toFixed(1)})`);},done);}
 function puff(svg,x,y,n=4,color='#eef4fb',up=34){for(let i=0;i<n;i++){const c=document.createElementNS(NS,'circle');c.setAttribute('fill',color);svg.appendChild(c);const dx=(Math.random()-.5)*22,d=900+Math.random()*700;anim(d,u=>{c.setAttribute('cx',(x+dx*u).toFixed(1));c.setAttribute('cy',(y-up*u).toFixed(1));c.setAttribute('r',(3+7*u).toFixed(1));c.setAttribute('opacity',(.75*(1-u)).toFixed(2));},()=>c.remove());}}
 function cls(el,c,ms){if(!el)return;el.classList.remove(c);void el.getBoundingClientRect();el.classList.add(c);setTimeout(()=>el.classList.remove(c),ms||1200);}
 function once(k,ms,fn){if(SC.busy.has(k))return;SC.busy.add(k);fn();setTimeout(()=>SC.busy.delete(k),ms);}
 function chimney(svg,g){const sm=g&&g.querySelector('.jw-smoke circle');if(sm)puff(svg,+sm.getAttribute('cx'),+sm.getAttribute('cy'),5,'#e8eef6',44);}
 const ACT={
  'jw-hill-hit':svg=>once('ski',4600,()=>{const sk=svg.querySelector('#jw-skier'),p=svg.querySelector('#jw-track');if(!sk||!p)return;const start=sk.getAttribute('transform');alongPath(sk,p,3200,u=>u<.85?Math.pow(u/.85,1.7)*.96:.96+(u-.85)/.15*.04,()=>{const L=p.getTotalLength(),e=p.getPointAtLength(L);puff(svg,e.x,e.y,6,'#ffffff',16);setTimeout(()=>sk.setAttribute('transform',start),1300);});}),
  'jw-pond':svg=>once('spin',1500,()=>svg.querySelectorAll('#jw-sk1>g,#jw-sk2>g,#jw-skaters .jw-skater>.jw-p').forEach((g,i)=>setTimeout(()=>cls(g,'jw-spin',1100),i*90))),
  'jw-igloo':svg=>once('ball',1300,()=>{const b=svg.querySelector('#jw-ball');if(!b)return;const x0=1012,y0=410,x1=1150,y1=408;anim(900,u=>{b.setAttribute('cx',(x0+(x1-x0)*u).toFixed(1));b.setAttribute('cy',(y0+(y1-y0)*u-60*u*(1-u)*2).toFixed(1));b.setAttribute('opacity',u<.98?1:0);},()=>puff(svg,x1,y1,5,'#ffffff',10));}),
  'jw-snowman':svg=>cls(svg.querySelector('#jw-snowman .jw-hat'),'jw-hop',900),
  'jw-church':svg=>once('bell',2200,()=>{cls(svg.querySelector('#jw-bell'),'jw-swing',2000);bell();}),
  'jw-clock':svg=>once('clock',2600,()=>{setClock(svg);cls(svg.querySelector('#jw-clock'),'jw-pulse',900);tone([[659,0,1.2,.11],[523,.5,1.2,.11],[587,1,1.2,.11],[392,1.5,1.8,.12]]);}),
  'jw-sky-hit':svg=>once('sky',2600,()=>{SC.boost=Date.now()+2600;paintP();setTimeout(paintP,2700);const l=document.createElementNS(NS,'path');l.setAttribute('stroke','#fff');l.setAttribute('stroke-width','2');l.setAttribute('stroke-linecap','round');svg.appendChild(l);const x0=200+Math.random()*500,y0=30+Math.random()*40;anim(900,u=>{const x=x0+380*u,y=y0+120*u;l.setAttribute('d',`M${(x-60).toFixed(0)} ${(y-19).toFixed(0)}L${x.toFixed(0)} ${y.toFixed(0)}`);l.setAttribute('opacity',(1-u).toFixed(2));},()=>l.remove());}),
  'jw-shop':svg=>once('ham',1400,()=>{cls(svg.querySelector('#jw-hammer'),'jw-hammer',1300);[0,330,660].forEach(t=>setTimeout(()=>{cls(svg.querySelector('#jw-sparks'),'jw-flash',260);jbuzz(false);tone([[180,0,.06,.12]],'triangle');},t+180));}),
  'jw-bakery':svg=>svg.querySelectorAll('#jw-bakery .jw-ginger').forEach((g,i)=>setTimeout(()=>cls(g,'jw-jump',700),i*140)),
  'jw-cocoa':svg=>once('cocoa',1200,()=>{cls(svg.querySelector('#jw-cocoa .jw-marsh'),'jw-bob',900);const m=svg.querySelector('#jw-cocoa ellipse');const x=m?+m.getAttribute('cx'):1010;puff(svg,x,370,5,'#f4f7fb',50);}),
  'jw-stall':svg=>once('stall',1200,()=>puff(svg,990,300,6,'#f4f7fb',46)),
  'jw-cabin':svg=>once('fire',1400,()=>{cls(svg.querySelector('#jw-fire'),'jw-flare',1300);chimney(svg,svg.querySelector('#jw-cabin'));}),
  'jw-walker':svg=>cls(svg.querySelector('#jw-walker'),'jw-hop',800),
  'jw-g4':svg=>cls(svg.querySelector('#jw-g4'),'jw-jump',700),
  'jw-hero':(svg,el)=>{
   const k=SC.key.split('|')[1];
   if(k==='post')once('post',2600,()=>{svg.querySelectorAll('.jw-letter').forEach((l,i)=>{const x0=238+i*4,y0=362,x1=980+Math.random()*140,y1=40+Math.random()*60;setTimeout(()=>{l.setAttribute('opacity',1);anim(2000,u=>{const x=x0+(x1-x0)*u+Math.sin(u*9+i)*14,y=y0+(y1-y0)*u;l.setAttribute('transform',`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(Math.sin(u*8+i)*25).toFixed(0)}) scale(${(1-u*.6).toFixed(2)})`);l.setAttribute('opacity',(1-Math.max(0,u-.7)/.3).toFixed(2));},()=>{l.setAttribute('transform',`translate(${x0} ${y0})`);l.setAttribute('opacity',i<2?1:0);});},i*160);});});
   else if(k==='fort'){const box=svg.querySelector('#jw-newblocks');if(!box)return;const n=box.children.length;if(n>=8){box.innerHTML='';return;}const r=Math.floor(n/4),x=212+(n%4)*16+r*8,y=380-r*10;const b=document.createElementNS(NS,'rect');b.setAttribute('x',x);b.setAttribute('width',15);b.setAttribute('height',9.4);b.setAttribute('rx',1.4);b.setAttribute('fill','#f4f8fd');b.setAttribute('stroke','#c3d3e8');box.appendChild(b);anim(420,u=>b.setAttribute('y',(y-40*(1-u*u)).toFixed(1)),()=>puff(svg,x+7,y+9,3,'#ffffff',8));}
   else if(k==='sled')once('sled',4200,()=>{const s=svg.querySelector('#jw-sled'),p=svg.querySelector('#jw-sledpath');if(!s||!p)return;const st=s.getAttribute('transform');alongPath(s,p,2600,u=>u*u,()=>setTimeout(()=>s.setAttribute('transform',st),1200));});
   else if(k==='sleigh')once('sleigh',5600,()=>{const g=svg.querySelector('#jw-flysleigh');if(!g)return;g.setAttribute('opacity',1);anim(5200,u=>{const x=-120+1440*u,y=150-70*Math.sin(u*Math.PI)+Math.sin(u*14)*6;g.setAttribute('transform',`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(Math.cos(u*14)*3-8*Math.cos(u*Math.PI)).toFixed(1)})`);if(Math.random()<.25)puff(svg,x-30,y,1,'#ffe8a3',-6);},()=>g.setAttribute('opacity',0));cls(svg.querySelector('#jw-hero .jw-hat'),'jw-hop',900);});
   else{cls(svg.querySelector('#jw-hero .jw-hat'),'jw-hop',900);const c=svg.querySelector('#jw-cabin');if(c){cls(svg.querySelector('#jw-fire'),'jw-flare',1300);chimney(svg,c);}}
  }
 };
 function sceneTap(t){
  const svg=SC.el&&SC.el.querySelector('.jw-svg');if(!svg)return false;
  const hit=t.closest('[id]');let el=hit;
  while(el&&el!==svg&&!ACT[el.id])el=el.parentElement&&el.parentElement.closest('[id]');
  if(el&&ACT[el.id]){
   ACT[el.id](svg,el);jbuzz(false);
   const g=t.closest('.jw-house');if(g&&g.id&&/^jw-h\d/.test(g.id)){g.dataset.manual='1';g.classList.toggle('dark');chimney(svg,g);tone([[g.classList.contains('dark')?392:784,0,.12,.08]],'triangle');}
   return true;
  }
  const g=t.closest('.jw-house');if(g&&g.id){g.dataset.manual='1';g.classList.toggle('dark');chimney(svg,g);jbuzz(false);tone([[g.classList.contains('dark')?392:784,0,.12,.08]],'triangle');return true;}
  return false;
 }
 document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest||!t.closest('.jw-scene'))return;if(sceneTap(t))e.preventDefault();});
 document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target&&e.target.closest&&e.target.closest('.jw-scene')&&e.target.getAttribute('role')==='button'){e.preventDefault();sceneTap(e.target);}});

 /* ----- Lysslynger langs kantene, med pynt du oppdager når du blar ----- */
 const ORN={
  red:`<path d="M12 0v9" stroke="#c9a227" stroke-width="1"/><rect x="9.5" y="8" width="5" height="3.4" rx="1" fill="#c9a227"/><circle cx="12" cy="19" r="8" fill="url(#oR)"/><ellipse cx="9.4" cy="16" rx="2.4" ry="1.6" fill="#fff" opacity=".6"/>`,
  gold:`<path d="M12 0v9" stroke="#c9a227" stroke-width="1"/><rect x="9.5" y="8" width="5" height="3.4" rx="1" fill="#a8841f"/><circle cx="12" cy="19" r="8" fill="url(#oG)"/><path d="M4.5 19h15" stroke="#fff" stroke-width="1" opacity=".5"/><ellipse cx="9.4" cy="16" rx="2.4" ry="1.6" fill="#fff" opacity=".6"/>`,
  green:`<path d="M12 0v9" stroke="#c9a227" stroke-width="1"/><rect x="9.5" y="8" width="5" height="3.4" rx="1" fill="#c9a227"/><circle cx="12" cy="19" r="8" fill="url(#oN)"/><path d="M5 17q7 4 14 0M5 21q7 4 14 0" stroke="#f2c14e" stroke-width=".9" fill="none"/><ellipse cx="9.4" cy="15.6" rx="2.2" ry="1.4" fill="#fff" opacity=".5"/>`,
  star:`<path d="M12 0v8" stroke="#c9a227" stroke-width="1"/><path d="M12 7.5l2.6 5.6 6 .7-4.5 4 1.3 6-5.4-3.1-5.4 3.1 1.3-6-4.5-4 6-.7z" fill="#f2c14e" stroke="#c9952a" stroke-width=".6"/>`,
  bell:`<path d="M12 0v7" stroke="#c9a227" stroke-width="1"/><path d="M5.6 22q0-13 6.4-14t6.4 14l1.6 2h-16z" fill="url(#oG)"/><circle cx="12" cy="25" r="2" fill="#a8841f"/><path d="M8 11q3-2 5 0" stroke="#fff" stroke-width="1" opacity=".55" fill="none"/>`,
  heart:`<path d="M12 0v8" stroke="#c9a227" stroke-width="1"/><path d="M12 30C3 23 3.5 13 8 12c2.2-.4 3.4 1 4 2.4.6-1.4 1.8-2.8 4-2.4 4.5 1 5 11-4 18z" fill="#c4313b"/><path d="M12 30C3 23 3.5 13 8 12c2.2-.4 3.4 1 4 2.4" fill="none" stroke="#fff" stroke-width="0"/><path d="M8.6 14l7 9M6.8 17.2l5.6 7.6M11 13.6l5.8 7.2M14 13l4 5" stroke="#fff" stroke-width="1.5" opacity=".9"/>`,
  ginger:`<path d="M12 0v6" stroke="#c9a227" stroke-width="1"/><g transform="translate(12 31) scale(.95)"><path d="M0-25c-3.8 0-4.8 3.8-2.8 5.8l-5.6 1c-2 .4-2 3.2 0 3.2l4.8.2-2.8 7.6c-.8 2 1.6 2.8 2.4 1.2l4-5.6 4 5.6c1 1.6 3.2.8 2.4-1.2l-2.8-7.6 4.8-.2c2 0 2-2.8 0-3.2l-5.6-1c2-2 1-5.8-2.8-5.8z" fill="#b8692e"/><path d="M-5.6-14.4l2 .4l-2 .6M5.6-14.4l-2 .4l2 .6M-1.5-17.8q1.5 1.3 3 0" stroke="#fff" stroke-width=".8" fill="none" stroke-linecap="round"/><circle cx="-1.2" cy="-19.8" r=".6" fill="#fff"/><circle cx="1.2" cy="-19.8" r=".6" fill="#fff"/><circle cx="0" cy="-13" r=".7" fill="#d23a44"/><circle cx="0" cy="-10" r=".7" fill="#2f7d4f"/></g>`,
  mitten:`<path d="M12 0v7" stroke="#c4313b" stroke-width="1"/><path d="M7 30v-7c-3-1-4.6-4.6-2.4-6.4 1.6-1.2 3 .2 3.4 1.2l.4-5.8c.2-3 2.8-4.8 5.4-4 2.6.8 3.4 3.4 3.2 6l-.6 9V30z" fill="#c4313b"/><rect x="6.4" y="27" width="11" height="5" rx="1.6" fill="#f4f1ea"/><path d="M9 15h6M9 19h6" stroke="#fff" stroke-width="1" stroke-dasharray="1.4 1.4"/>`,
  cane:`<path d="M12 0v5" stroke="#c9a227" stroke-width="1"/><path d="M15 34V13a4.5 4.5 0 0 0-9 0" fill="none" stroke="#f4f1ea" stroke-width="3.6" stroke-linecap="round"/><path d="M15 34V13a4.5 4.5 0 0 0-9 0" fill="none" stroke="#d23a44" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="2.6 2.6"/>`,
  cone:`<path d="M12 0v8" stroke="#c9a227" stroke-width="1"/><path d="M12 9c5 0 7 6 6 12-.8 5-3.6 9-6 9s-5.2-4-6-9C5 15 7 9 12 9z" fill="#7a4b2c"/><path d="M6.5 15h11M6 20h12M7 25h10M9 11v17M15 11v17" stroke="#4e2f1b" stroke-width=".9"/><path d="M8 10q4-3 8 0" fill="#fff" opacity=".8"/>`,
  flake:`<path d="M12 0v8" stroke="#bcd6ea" stroke-width="1"/><g transform="translate(12 19)" stroke="#e6f4fb" stroke-width="1.6" stroke-linecap="round"><path d="M0-10V10M-8.7-5 8.7 5M-8.7 5 8.7-5M0-6l-2.4-2.4M0-6l2.4-2.4M0 6l-2.4 2.4M0 6l2.4 2.4"/><circle r="1.6" fill="#fff"/></g>`,
  ice:`<path d="M12 0v9" stroke="#bcd6ea" stroke-width="1"/><rect x="9.5" y="8" width="5" height="3.4" rx="1" fill="#bcd6ea"/><circle cx="12" cy="19" r="8" fill="url(#oI)"/><path d="M7 15l10 8M17 15l-10 8" stroke="#fff" stroke-width=".8" opacity=".6"/><ellipse cx="9.4" cy="16" rx="2.4" ry="1.6" fill="#fff" opacity=".75"/>`
 };
 const ORN_DEFS=`<defs><radialGradient id="oR" cx=".35" cy=".35"><stop offset="0" stop-color="#ff7b84"/><stop offset=".55" stop-color="#d23a44"/><stop offset="1" stop-color="#7e141c"/></radialGradient><radialGradient id="oG" cx=".35" cy=".35"><stop offset="0" stop-color="#fff0b3"/><stop offset=".5" stop-color="#e2b23f"/><stop offset="1" stop-color="#8c6514"/></radialGradient><radialGradient id="oN" cx=".35" cy=".35"><stop offset="0" stop-color="#7fd39a"/><stop offset=".55" stop-color="#2f7d4f"/><stop offset="1" stop-color="#14402a"/></radialGradient><radialGradient id="oI" cx=".35" cy=".35"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#b9e2f5"/><stop offset="1" stop-color="#5f9cc0"/></radialGradient></defs>`;
 const DEPTH=[['red','gold','star','bell','green'],['heart','ginger','mitten','cane','cone','heart'],['flake','ice','flake','ice']];
 const RAIL={el:null,h:0,w:0,ro:null,io:null,t:0};
 function figSvg(k){
  const vb={pine:'0 0 120 170',snowman:'0 0 70 96',lamp:'0 0 50 110',nisse:'0 0 60 70',gifts:'0 0 80 50',mug:'0 0 70 70',sled:'0 0 110 60',rein:'0 0 90 80'}[k];
  let b='';
  if(k==='pine')b=JW.pine(60,166,154,{lights:true});
  if(k==='snowman')b=JW.snowman(35,92,1.5);
  if(k==='lamp')b=JW.lamp(25,108,2.6);
  if(k==='nisse')b=JW.nisse(28,66,2.6)+JW.lantern(48,40,1);
  if(k==='gifts')b=JW.gift(8,48,24,22,'#c4313b','#f2c14e')+JW.gift(30,48,20,30,'#2f7d4f','#fff')+JW.gift(50,48,24,16,'#2f5f9e','#f2c14e')+JW.gift(34,18,14,10,'#f2c14e','#c4313b');
  if(k==='mug')b=JW.mug(35,66,1.4);
  if(k==='sled')b=`<path d="M10 52h86q8 0 9-7" stroke="#7a4b2c" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M20 52v-6M86 52v-6" stroke="#7a4b2c" stroke-width="2.4"/><rect x="14" y="40" width="80" height="7" rx="3" fill="#b5462e"/>`+JW.gift(24,40,20,16,'#2f7d4f','#f2c14e')+JW.gift(46,40,16,24,'#c4313b','#fff')+JW.gift(64,40,22,14,'#2f5f9e','#f2c14e');
  const vw=+vb.split(' ')[2];
  return `<svg viewBox="${vb}" style="width:${Math.round(vw*1.3)}px" aria-hidden="true">${JW.defs()}<ellipse cx="50%" cy="98%" rx="46%" ry="5%" fill="#e9f1fa" opacity=".9"/>${b}</svg>`;
 }
 const FIGS_W=['pine','snowman','lamp','gifts','nisse','pine','mug','sled'];
 function buildRails(){
  const ws=document.querySelector('.workspace');
  if(!isKos()||!ws){if(RAIL.el){RAIL.el.remove();RAIL.el=null;}return;}
  if(!RAIL.el){RAIL.el=document.createElement('div');RAIL.el.className='jw-rails';RAIL.el.setAttribute('aria-hidden','true');}
  if(RAIL.el.parentElement!==ws)ws.prepend(RAIL.el);
  const sc=ws.querySelector('.jw-scene'),stop=sc?sc.offsetTop+20:ws.scrollHeight;
  const app=document.getElementById('app'),wr=ws.getBoundingClientRect(),ar=app?app.getBoundingClientRect():wr;
  const outL=Math.max(8,Math.round(wr.left-Math.max(ar.left,innerWidth>800?232:0))),outR=Math.max(8,Math.round(innerWidth-wr.right));
  const wide=Math.min(outL,outR)>=130;
  const key=[stop,Math.round(wr.width),outL,outR,S.view].join('|');if(key===RAIL.key)return;RAIL.key=key;
  ws.style.setProperty('--jw-outl',outL+'px');ws.style.setProperty('--jw-outr',outR+'px');ws.style.setProperty('--jw-stop',stop+'px');
  RAIL.el.classList.toggle('is-wide',wide);
  const step=wide?520:innerWidth<=800?380:440;let html='<div class="jw-rail l"><i class="a"></i><i class="b"></i><i class="c"></i></div><div class="jw-rail r"><i class="a"></i><i class="b"></i><i class="c"></i></div>';
  let n=0;
  for(let y=230;y<stop-140;y+=step){
   const f=y/stop,set=DEPTH[f<.4?0:f<.75?1:2],k=set[n%set.length],side=n%2?'r':'l';
   html+=`<button type="button" class="jw-orn ${side}" data-k="${k}" style="top:${y+(n%3)*36}px" tabindex="-1" aria-hidden="true"><svg viewBox="0 0 24 36">${ORN_DEFS}${ORN[k]}</svg></button>`;
   if(wide){const fk=FIGS_W[n%FIGS_W.length];html+=`<button type="button" class="jw-fig ${side==='l'?'r':'l'}" data-f="${fk}" style="top:${y+170}px" tabindex="-1" aria-hidden="true">${figSvg(fk)}</button>`;}
   n++;
  }
  RAIL.el.innerHTML=html;
  const again=RAIL.built;RAIL.built=true;
  RAIL.el.querySelectorAll('.jw-orn,.jw-fig').forEach(o=>{if(again&&o.getBoundingClientRect().top<innerHeight)o.classList.add('in','still');else railIO.observe(o);});
 }
 const railIO=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){e.target.classList.add('in');railIO.unobserve(e.target);}},{rootMargin:'0px 0px -12% 0px'});
 document.addEventListener('click',e=>{const o=e.target&&e.target.closest&&e.target.closest('.jw-orn,.jw-fig');if(!o)return;e.preventDefault();cls(o,'ring',1100);jbuzz(false);if(o.dataset.k==='bell')tone([[1318,0,.5,.07],[1760,.08,.6,.05]]);else tone([[1568+Math.random()*400,0,.25,.05]]);});
 let railT=0;const railSoon=()=>{clearTimeout(railT);railT=setTimeout(buildRails,180);};
 const wsRO=new ResizeObserver(railSoon);
 function syncWorld(){
  syncScene();buildRails();
  const ws=document.querySelector('.workspace');if(ws&&!ws._jwro){ws._jwro=1;wsRO.observe(ws);}
  syncPerch();
 }
 /* Nissen som sitter på søkefeltet */
 function syncPerch(){
  const box=document.querySelector('.top-search .search');
  if(!isKos()||!box){return;}
  if(box.querySelector('.jw-perch'))return;
  const b=document.createElement('button');b.type='button';b.className='jw-perch';b.setAttribute('aria-label','Nissen');b.tabIndex=-1;
  b.innerHTML=`<svg viewBox="0 0 40 46" aria-hidden="true">${JW.nisse(20,44,2)}</svg>`;box.appendChild(b);
 }
 document.addEventListener('click',e=>{const p=e.target&&e.target.closest&&e.target.closest('.jw-perch');if(!p)return;e.preventDefault();cls(p,'wave',1200);jbuzz(false);tone([[988,0,.15,.06],[1319,.1,.2,.05]]);});
 const renderBeforeWorld=render;
 render=function(){const r=renderBeforeWorld.apply(this,arguments);try{syncWorld();}catch(e){console.warn(e);}return r;};
 new MutationObserver(()=>{try{syncWorld();}catch(e){}}).observe(document.documentElement,{attributes:true,attributeFilter:['data-tema']});
 addEventListener('resize',railSoon,{passive:true});
 setTimeout(()=>{try{syncWorld();}catch(e){}},0);
}

/* ---------- Versjon 9.9.7: bilder på lagrede deler, skjul jobber, velg grossist, snølek ---------- */
{
 Object.assign(I,{
  eyeoff:'<path d="M3 3l18 18"/><path d="M10.6 5.2A9.8 9.8 0 0 1 12 5c5 0 8.5 4.2 9.5 7-.4 1.1-1.2 2.5-2.4 3.8M6.6 6.7C4.6 8 3.2 10 2.5 12c1 2.8 4.5 7 9.5 7 1.8 0 3.4-.5 4.8-1.3"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  eye:'<path d="M2.5 12c1-2.8 4.5-7 9.5-7s8.5 4.2 9.5 7c-1 2.8-4.5 7-9.5 7s-8.5-4.2-9.5-7z"/><circle cx="12" cy="12" r="3"/>'
 });
 const okImg=u=>{u=String(u||'').trim();return /^https:\/\/[^\s"'<>]+$/i.test(u)?u:'';};
 const buzz7=s=>{try{I.haptic&&I.haptic(s);}catch(e){}};

 /* ----- Leverandørlogoen på lagrede deler: Heidenreich ble en tom hvit boks ----- */
 const slug=n=>String(n||'').toLowerCase().replace(/æ/g,'ae').replace(/ø/g,'o').replace(/å/g,'a').replace(/[^a-z0-9]+/g,'');
 const logoBefore997=catalogLogo;
 catalogLogo=function(name,type,fallback){
  const h=logoBefore997(name,type,fallback);
  return h.replace(/supplier-logo logo-[^"]*"/,`supplier-logo logo-${slug(name)}"`);
 };

 /* ----- Bilde av delen i «Mine varer» ----- */
 const KILDE_SRC={heidenreich:'heidenreich',ahlsell:'ahlsell','brødrene dahl':'dahl',dahl:'dahl'};
 let varerDirty=false;
 function itemImage(v){
  const own=okImg(v.image);if(own)return own;
  if(!v.nrf&&!v.artnr)return '';
  for(const j of Object.values(S.jobs))for(const l of j.lines||[]){
   if(((v.nrf&&l.nrf===v.nrf)||(!v.nrf&&v.artnr&&l.artnr===v.artnr))&&okImg(l.image)){v.image=l.image;varerDirty=true;return v.image;}
  }
  try{for(const map of [Fed.items,Fed.variantItems])for(const it of map.values()){
   if(!((v.nrf&&it.nrf===v.nrf)||(!v.nrf&&v.artnr&&it.artnr===v.artnr)))continue;
   const st=PhotoUI.states.get(it.key);const src=okImg((st&&st.src)||Catalogue.imageCandidates([it.image,it.images],it.source)[0]);
   if(src){v.image=src;varerDirty=true;return src;}
  }}catch(e){}
  return '';
 }
 const vq=[],vtried=new Set();let vbusy=0;
 function queueItem(v){
  if(standalone||!navigator.onLine||okImg(v.image)||!v.nrf||!/^\d{5,9}$/.test(v.nrf)||vtried.has(v.id))return;
  if(v.imgTried&&Date.now()-v.imgTried<3*864e5)return;
  vtried.add(v.id);vq.push(v);setTimeout(vpump,400);
 }
 function vpump(){while(vbusy<2&&vq.length){const v=vq.shift();vbusy++;vlookup(v).catch(()=>{}).finally(()=>{vbusy--;vpump();});}}
 async function vlookup(v){
  const s=KILDE_SRC[String(v.kilde||'').toLowerCase()],sources=s&&Catalogue.SOURCES[s]?[s]:['heidenreich','dahl'];
  let found='';
  for(const src of sources){
   if(found)break;
   const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),15000);
   try{await Catalogue.searchAll(src,v.nrf,{},ctl.signal,b=>{if(found)return;const hit=(b.items||[]).find(it=>it.nrf===v.nrf);if(!hit)return;const c=okImg(Catalogue.imageCandidates([hit.image,hit.images],hit.source)[0]);if(c){found=c;ctl.abort();}});}catch(e){}
   clearTimeout(tm);
  }
  v.imgTried=Date.now();
  if(found){v.image=found;paintItemImg(v);}
  save('varer');
 }
 const thumb=(v,src)=>src?`<button type="button" class="item-img" data-item-img="${esc(v.id)}" aria-label="Se større bilde av ${esc(v.navn||'delen')}"><img src="${esc(src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></button>`:`<span class="item-img is-empty" data-item-img="${esc(v.id)}" aria-hidden="true">${icon('box')}</span>`;
 function paintItemImg(v){for(const el of $$(`[data-item-img="${CSS.escape(v.id)}"]`)){const t=document.createElement('template');t.innerHTML=thumb(v,okImg(v.image));el.replaceWith(t.content.firstElementChild);}}
 const itemBefore997=itemHTML;
 itemHTML=function(v){
  const h=itemBefore997(v);if(S.editItem===v.id||!/<li class="item">/.test(h))return h;
  const src=itemImage(v);if(!src)queueItem(v);
  return h.replace('<li class="item">','<li class="item has-img">'+thumb(v,src));
 };
 document.addEventListener('error',e=>{const img=e.target;if(!img||img.tagName!=='IMG')return;const box=img.closest('.item-img');if(!box)return;const s=document.createElement('span');s.className='item-img is-empty';s.dataset.itemImg=box.dataset.itemImg||'';s.setAttribute('aria-hidden','true');s.innerHTML=icon('box');box.replaceWith(s);},true);
 /* Større bilde */
 function showBig(src,name){
  let d=document.querySelector('dialog.img-dialog');
  if(!d){d=document.createElement('dialog');d.className='img-dialog';document.body.appendChild(d);d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-img-close]'))d.close();});}
  d.innerHTML=`<figure><img src="${esc(src)}" alt="${esc(name||'')}" referrerpolicy="no-referrer"><figcaption>${esc(name||'')}</figcaption></figure><button type="button" class="btn" data-img-close>Lukk</button>`;
  try{d.showModal();}catch(e){d.setAttribute('open','');}
 }
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('button.item-img');if(!b)return;const v=S.varer.find(x=>x.id===b.dataset.itemImg);const img=b.querySelector('img');if(img)showBig(img.currentSrc||img.src,v&&v.navn);});

 /* ----- Skjul jobber: listen blir kortere, ingenting slettes ----- */
 const listBefore997=jobsListHTML;
 jobsListHTML=function(){
  const t=document.createElement('template');t.innerHTML=listBefore997();
  const grid=t.content.querySelector('.jobs-grid');if(!grid)return t.innerHTML;
  const searching=!!String(S.jobQ||'').trim(),hidden=[];
  for(const card of [...grid.querySelectorAll(':scope>.jobcard[data-id]')]){
   const j=S.jobs[card.dataset.id];if(!j)continue;
   const w=document.createElement('div');w.className='jobcard-wrap'+(j.hidden?' is-hidden':'');w.dataset.wrap=j.id;
   card.replaceWith(w);w.appendChild(card);
   const tag=card.querySelector('.job-top .hint');if(tag&&/Åpne/.test(tag.textContent))tag.remove();
   if(j.hidden&&searching){const s=document.createElement('span');s.className='pill hidden-pill';s.textContent='Skjult';const top=card.querySelector('.job-top');if(top)top.appendChild(s);}
   w.insertAdjacentHTML('beforeend',`<button type="button" class="job-hide" data-act="${j.hidden?'unhide-job':'hide-job'}" data-id="${esc(j.id)}" aria-label="${j.hidden?'Vis jobben i listen igjen':'Skjul jobben fra listen'}: ${esc(jobTitle(j))}" title="${j.hidden?'Vis i listen':'Skjul fra listen'}">${icon(j.hidden?'eye':'eyeoff')}<span>${j.hidden?'Vis':'Skjul'}</span></button>`);
   if(j.hidden&&!searching)hidden.push(w);
  }
  if(hidden.length){
   const d=document.createElement('details');d.className='jobs-hidden';if(S.showHiddenJobs)d.open=true;
   d.innerHTML=`<summary>${icon('eyeoff')}<span>Skjulte jobber</span><b>${hidden.length}</b></summary><p class="hint">Skjulte jobber er ikke slettet. Trykk «Vis» for å ta en jobb tilbake i listen.</p><div class="jobs-grid"></div>`;
   const g2=d.querySelector('.jobs-grid');hidden.forEach(w=>g2.appendChild(w));grid.after(d);
   if(!grid.children.length)grid.insertAdjacentHTML('beforebegin','<p class="hint jobs-allhidden">Alle jobbene er skjult. Du finner dem under «Skjulte jobber».</p>');
  }
  return t.innerHTML;
 };
 document.addEventListener('toggle',e=>{const d=e.target;if(d&&d.classList&&d.classList.contains('jobs-hidden'))S.showHiddenJobs=d.open;},true);
 const targetBefore997=targetHTML;
 targetHTML=function(){
  const h=targetBefore997(),hid=Object.values(S.jobs).filter(j=>j.hidden&&j.id!==S.activeJob);
  if(!hid.length)return h;
  const t=document.createElement('template');t.innerHTML=h;
  for(const j of hid){const o=t.content.querySelector(`option[value="${CSS.escape(j.id)}"]`);if(o)o.remove();}
  return t.innerHTML;
 };
 const jobViewBefore997=viewJob;
 viewJob=function(j){
  return jobViewBefore997(j).replace(/<button class="btn" data-act="dup-job">/g,`<button class="btn" data-act="${j.hidden?'unhide':'hide'}-job" data-id="${esc(j.id)}">${icon(j.hidden?'eye':'eyeoff')} ${j.hidden?'Vis i jobblisten':'Skjul fra jobblisten'}</button><button class="btn" data-act="dup-job">`);
 };
 function setHidden(id,on){
  const j=S.jobs[id];if(!j)return;
  j.hidden=!!on;save(j.id);buzz7(false);
  const redo=()=>{if(S.view==='jobber'&&!S.editId){const l=$('#job-list');if(l)l.innerHTML=jobsListHTML();else render();}else render();};
  const w=document.querySelector(`.jobcard-wrap[data-wrap="${CSS.escape(id)}"]`);
  if(w&&!matchMedia('(prefers-reduced-motion: reduce)').matches){w.style.height=w.offsetHeight+'px';void w.offsetHeight;w.classList.add('is-leaving');w.style.height='0px';setTimeout(redo,280);}else redo();
  toast(on?`«${jobTitle(j)}» er skjult. Du finner den under «Skjulte jobber».`:`«${jobTitle(j)}» vises i listen igjen.`);
 }
 const actionsBefore997=enhancedAction;
 enhancedAction=function(act,b){
  if(act==='hide-job'){setHidden(b.dataset.id||S.editId,true);return true;}
  if(act==='unhide-job'){setHidden(b.dataset.id||S.editId,false);return true;}
  if(act==='crew-joke'){crewBubble(b);return true;}
  return actionsBefore997(act,b);
 };

 /* ----- Velg grossist rett under søkefeltet: færre steder å søke = raskere svar ----- */
 const SRC_KEY='rorkassa.kilder.v1';
 const QUICK=[['heidenreich','Heidenreich'],['ahlsell','Ahlsell'],['dahl','Brødrene Dahl','<span class="src-long">Brødrene </span>Dahl']].filter(([k])=>Catalogue.SOURCES[k]);
 let picked=(()=>{try{const a=JSON.parse(localStorage.getItem(SRC_KEY)||'null');return Array.isArray(a)?a.filter(k=>Catalogue.SOURCES[k]):[];}catch(e){return [];}})();
 const srcBefore997=activeSources;
 activeSources=function(){const a=srcBefore997();if(FF.supplier!=='all'||!picked.length)return a;const s=a.filter(k=>picked.includes(k));return s.length?s:a;};
 function pickHTML(){
  const all=!picked.length;
  return `<div class="src-pick" role="group" aria-label="Velg hvor du søker"><span class="src-lbl">Søk hos</span><div class="src-row"><button type="button" class="src-chip${all?' on':''}" data-src="all" aria-pressed="${all}">Alle</button>${QUICK.map(([k,n,h])=>`<button type="button" class="src-chip${picked.includes(k)?' on':''}" data-src="${k}" aria-pressed="${picked.includes(k)}" aria-label="${esc(n)}"><i class="src-dot d-${k}"></i>${h||esc(n)}</button>`).join('')}</div></div>`;
 }
 const sokBefore997=viewSok;
 viewSok=function(){
  const t=document.createElement('template');t.innerHTML=sokBefore997();
  const s=t.content.querySelector('.top-search .search');
  if(s&&!t.content.querySelector('.src-pick'))s.insertAdjacentHTML('afterend',pickHTML());
  return t.innerHTML;
 };
 document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('.src-chip[data-src]');if(!b)return;e.preventDefault();
  const k=b.dataset.src;
  if(k==='all')picked=[];else{picked=picked.includes(k)?picked.filter(x=>x!==k):[...picked,k];if(picked.length===QUICK.length&&!SOURCE_KEYS.some(x=>!QUICK.find(q=>q[0]===x)))picked=[];}
  try{localStorage.setItem(SRC_KEY,JSON.stringify(picked));}catch(err){}
  if(FF.supplier!=='all'){FF.supplier='all';storeFilters();}
  const box=document.querySelector('.src-pick');if(box){const t=document.createElement('template');t.innerHTML=pickHTML();box.replaceWith(t.content.firstElementChild);}
  buzz7(false);
  const names=picked.map(x=>(QUICK.find(q=>q[0]===x)||[x,x])[1]);
  if(S.q&&S.q.trim().length>=2){clearTimeout(searchTimer);runSearch(S.q.trim());}
  toast(picked.length?`Søker bare hos ${names.join(' og ')}`:'Søker hos alle grossister og leverandører');
 });

 /* ----- Torbjørn & Magnus øverst: hopper og sier en vits i en snakkeboble ----- */
 let bubT=0,jokeI=Math.floor(Math.random()*50);
 function crewBubble(b){
  const list=typeof crewJokes!=='undefined'&&crewJokes.length?crewJokes:['Ikke noe press. Bare presskoblinger.'];
  const txt=String(list[jokeI++%list.length]);
  let bub=document.querySelector('.crew-bubble');
  if(!bub){bub=document.createElement('div');bub.className='crew-bubble';bub.setAttribute('role','status');document.body.appendChild(bub);bub.addEventListener('click',()=>bub.classList.remove('show'));}
  const r=b.getBoundingClientRect(),w=Math.min(300,innerWidth-24);
  const left=Math.max(12,Math.min(innerWidth-w-12,r.left+r.width/2-w/2));
  bub.style.width=w+'px';bub.style.left=left+'px';bub.style.top=(r.bottom+10)+'px';bub.style.setProperty('--tail',Math.round(r.left+r.width/2-left)+'px');
  bub.textContent=txt;bub.classList.remove('show');void bub.offsetWidth;bub.classList.add('show');
  const img=b.querySelector('img');if(img){img.classList.remove('crew-jump');void img.offsetWidth;img.classList.add('crew-jump');}
  buzz7(true);
  try{snowBurst(r.left+r.width/2,r.top+r.height*.4,26);}catch(e){}
  clearTimeout(bubT);bubT=setTimeout(()=>bub.classList.remove('show'),6500);
 }
 addEventListener('scroll',()=>{const bub=document.querySelector('.crew-bubble.show');if(bub&&scrollY>40)bub.classList.remove('show');},{passive:true});

 /* ----- Snølek: hold fingeren nede, så kan du dra snø og glitter over hele skjermen ----- */
 const SN={cv:null,cx:null,ps:[],raf:0,on:false,pend:0,id:null,sx:0,sy:0,x:0,y:0,px:0,py:0,vx:0,vy:0,lt:0,ball:null,pile:null,floor:0,dpr:1,quiet:0,block:null};
 const snowAllowed=()=>String(document.documentElement.dataset.tema||'').startsWith('jul')&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
 function ensureCanvas(){
  if(SN.cv)return;
  const c=document.createElement('canvas');c.className='snow-play';c.setAttribute('aria-hidden','true');document.body.appendChild(c);
  SN.cv=c;SN.cx=c.getContext('2d');sizeCanvas();
 }
 function measureFloor(){
  /* Snøen legger seg helt nederst på skjermen, under ikonene og tekstene i menyen – aldri oppå dem */
  SN.floor=innerHeight;SN.cap=26;
  const nav=document.querySelector('.tabs'),nr=nav&&nav.getBoundingClientRect();
  if(nr&&nr.width>innerWidth*.6&&nr.top>innerHeight*.5){
   let low=nr.top;
   nav.querySelectorAll('a.nav-item').forEach(a=>{const r=a.getBoundingClientRect();if(!r.width)return;
    const w=document.createTreeWalker(a,NodeFilter.SHOW_TEXT);let t;while((t=w.nextNode())){if(!t.nodeValue.trim())continue;const rg=document.createRange();rg.selectNodeContents(t);const b=rg.getBoundingClientRect();if(b.height&&b.bottom>low)low=b.bottom;}
    const sv=a.querySelector('svg');if(sv){const b=sv.getBoundingClientRect();if(b.bottom>low)low=b.bottom;}
   });
   SN.cap=Math.max(5,Math.min(26,innerHeight-low-3));
  }
 }
 function sizeCanvas(){
  if(!SN.cv)return;const d=Math.min(2,devicePixelRatio||1);SN.dpr=d;
  const w=innerWidth,h=innerHeight;
  SN.cv.width=Math.round(w*d);SN.cv.height=Math.round(h*d);SN.cv.style.width=w+'px';SN.cv.style.height=h+'px';SN.cx.setTransform(d,0,0,d,0,0);
  measureFloor();
  const n=Math.ceil(w/4)+2;if(!SN.pile||SN.pile.length!==n)SN.pile=new Float32Array(n);
 }
 addEventListener('resize',()=>{if(SN.cv)sizeCanvas();},{passive:true});
 if(window.visualViewport)visualViewport.addEventListener('resize',()=>{if(SN.cv)sizeCanvas();},{passive:true});
 function emit(x,y,n,spread,boost){
  if(!SN.ps.length&&SN.cv){const t=performance.now();if(!SN.mt||t-SN.mt>800){SN.mt=t;measureFloor();}}
  for(let i=0;i<n;i++){
   const r=Math.random();
   SN.ps.push({x:x+(Math.random()-.5)*spread,y:y+(Math.random()-.5)*spread,vx:(Math.random()-.5)*(boost?4:1.8)+SN.vx*.12,vy:(Math.random()-.75)*(boost?4:1.6)+SN.vy*.08,s:1+Math.random()*2.4,life:0,max:110+Math.random()*170,k:r<.2?'star':r<.32?'flake':'dot',ph:Math.random()*6.3,rot:Math.random()*6.3});
  }
  if(SN.ps.length>1100)SN.ps.splice(0,SN.ps.length-1100);
  run();
 }
 function snowBurst(x,y,n){if(!snowAllowed())return;ensureCanvas();emit(x,y,n,10,true);}
 function run(){if(!SN.raf)SN.raf=requestAnimationFrame(frame);}
 function drawStar(c,x,y,s,a){c.globalAlpha=a;c.beginPath();c.moveTo(x,y-s*2.4);c.lineTo(x+s*.45,y-s*.45);c.lineTo(x+s*2.4,y);c.lineTo(x+s*.45,y+s*.45);c.lineTo(x,y+s*2.4);c.lineTo(x-s*.45,y+s*.45);c.lineTo(x-s*2.4,y);c.lineTo(x-s*.45,y-s*.45);c.closePath();c.fill();}
 function drawFlake(c,x,y,s,rot,a){c.globalAlpha=a;c.save();c.translate(x,y);c.rotate(rot);c.beginPath();for(let i=0;i<6;i++){const an=i*Math.PI/3;c.moveTo(0,0);c.lineTo(Math.cos(an)*s*2.6,Math.sin(an)*s*2.6);}c.stroke();c.restore();}
 function frame(){
  SN.raf=0;const c=SN.cx;if(!c)return;
  c.clearRect(0,0,innerWidth,innerHeight);
  const floor=SN.floor,pile=SN.pile;let live=0;
  c.fillStyle='#ffffff';c.strokeStyle='rgba(255,255,255,.95)';c.lineWidth=1.1;
  for(let i=SN.ps.length-1;i>=0;i--){
   const p=SN.ps[i];p.life++;
   p.vy=Math.min(p.vy+.03,1.5);p.vx*=.985;p.x+=p.vx+Math.sin(p.life*.05+p.ph)*.4;p.y+=p.vy;p.rot+=.02;
   const ix=Math.max(0,Math.min(pile.length-1,Math.round(p.x/4)));
   if(p.y>=floor-pile[ix]-1&&p.vy>0){if(p.k!=='star'){pile[ix]=Math.min(SN.cap,pile[ix]+p.s*.55);if(ix>0)pile[ix-1]=Math.min(SN.cap,pile[ix-1]+p.s*.25);if(ix<pile.length-1)pile[ix+1]=Math.min(SN.cap,pile[ix+1]+p.s*.25);}SN.ps.splice(i,1);continue;}
   if(p.life>p.max||p.x<-20||p.x>innerWidth+20){SN.ps.splice(i,1);continue;}
   const a=p.life<8?p.life/8:Math.min(1,(p.max-p.life)/40);
   if(p.k==='star'){c.fillStyle=p.life%2?'#fff4c2':'#ffffff';drawStar(c,p.x,p.y,p.s*(.6+.4*Math.abs(Math.sin(p.life*.2+p.ph))),a);c.fillStyle='#ffffff';}
   else if(p.k==='flake')drawFlake(c,p.x,p.y,p.s,p.rot,a*.95);
   else{c.globalAlpha=a*.35;c.beginPath();c.arc(p.x,p.y,p.s*2.1,0,6.283);c.fill();c.globalAlpha=a;c.beginPath();c.arc(p.x,p.y,p.s,0,6.283);c.fill();}
   live++;
  }
  /* Snøen som legger seg nederst smelter sakte */
  let pmax=0;for(let i=0;i<pile.length;i++){if(pile[i]>0){pile[i]*=.9982;if(pile[i]<.2)pile[i]=0;}if(pile[i]>pmax)pmax=pile[i];}
  if(pmax>0){
   for(let i=1;i<pile.length-1;i++)pile[i]=pile[i]*.96+(pile[i-1]+pile[i+1])*.02;
   c.globalAlpha=1;c.beginPath();c.moveTo(0,floor);for(let i=0;i<pile.length;i++)c.lineTo(i*4,floor-pile[i]);c.lineTo(innerWidth,floor);c.closePath();
   const g=c.createLinearGradient(0,floor-26,0,floor);g.addColorStop(0,'#ffffff');g.addColorStop(1,'#d7e6f5');c.fillStyle=g;c.shadowColor='rgba(0,0,0,.25)';c.shadowBlur=4;c.fill();c.shadowBlur=0;
   c.fillStyle='#ffffff';
  }
  /* Snøballen du holder */
  const b=SN.ball;
  if(b){
   if(b.held){b.x+=(SN.x-b.x)*.4;b.y+=(SN.y-14-b.y)*.4;}
   else{b.vy+=.35;b.vx*=.995;b.x+=b.vx;b.y+=b.vy;b.t++;
    if(b.y>=floor-b.r||b.x<b.r||b.x>innerWidth-b.r||b.y<b.r||b.t>90){emit(b.x,Math.min(b.y,floor-4),Math.round(18+b.r*3),b.r,true);buzz7(false);SN.ball=null;}
   }
   if(SN.ball){c.globalAlpha=1;const g=c.createRadialGradient(b.x-b.r*.35,b.y-b.r*.35,b.r*.15,b.x,b.y,b.r);g.addColorStop(0,'#ffffff');g.addColorStop(1,'#c9dbee');c.fillStyle=g;c.shadowColor='rgba(0,0,0,.3)';c.shadowBlur=6;c.beginPath();c.arc(b.x,b.y,b.r,0,6.283);c.fill();c.shadowBlur=0;c.fillStyle='#ffffff';}
  }
  c.globalAlpha=1;
  if(live||SN.ball||pmax>0||SN.on)run();else c.clearRect(0,0,innerWidth,innerHeight);
 }
 const blockMove=e=>{if(SN.on&&e.cancelable)e.preventDefault();};
 function startPlay(){
  SN.on=true;ensureCanvas();sizeCanvas();
  document.documentElement.classList.add('snow-playing');
  document.addEventListener('touchmove',blockMove,{passive:false});
  SN.ball={x:SN.x,y:SN.y-14,r:inScene(SN.target)?9:5,held:true,vx:0,vy:0,t:0};
  emit(SN.x,SN.y,22,14,true);buzz7(true);
 }
 function endPlay(){
  if(!SN.on)return;SN.on=false;
  document.documentElement.classList.remove('snow-playing');
  document.removeEventListener('touchmove',blockMove,{passive:false});
  if(SN.ball){SN.ball.held=false;SN.ball.vx=Math.max(-26,Math.min(26,SN.vx*1.1));SN.ball.vy=Math.max(-26,Math.min(20,SN.vy*1.1));if(Math.hypot(SN.vx,SN.vy)<1.5){emit(SN.ball.x,SN.ball.y,26,SN.ball.r,true);SN.ball=null;}}
  SN.quiet=Date.now();run();
 }
 const inScene=t=>!!(t&&t.closest&&t.closest('.jw-scene'));
 function startable(t){
  if(!t||!t.closest||!snowAllowed())return false;
  if(inScene(t))return true;
  if(t.closest('a,button,input,select,textarea,label,summary,[role="button"],[contenteditable="true"],dialog,.voice-sheet,.vo-sheet,.vq-bar,.vr-bar,.tabs,.top,.jw-orn,.jw-fig,canvas'))return false;
  for(const n of t.childNodes)if(n.nodeType===3&&n.textContent.trim())return false;
  return true;
 }
 document.addEventListener('pointerdown',e=>{
  if(e.button>0||!e.isPrimary||SN.on)return;
  if(!startable(e.target))return;
  SN.id=e.pointerId;SN.sx=SN.x=SN.px=e.clientX;SN.sy=SN.y=SN.py=e.clientY;SN.vx=SN.vy=0;SN.lt=performance.now();SN.target=e.target;
  clearTimeout(SN.pend);SN.pend=setTimeout(()=>{SN.pend=0;startPlay();},e.pointerType==='mouse'?220:380);
 },{passive:true});
 document.addEventListener('pointermove',e=>{
  if(e.pointerId!==SN.id)return;
  if(SN.pend){if(Math.hypot(e.clientX-SN.sx,e.clientY-SN.sy)>9){clearTimeout(SN.pend);SN.pend=0;}return;}
  if(!SN.on)return;
  const now=performance.now(),dt=Math.max(8,now-SN.lt);
  SN.x=e.clientX;SN.y=e.clientY;SN.vx=(SN.x-SN.px)/dt*16;SN.vy=(SN.y-SN.py)/dt*16;
  const d=Math.hypot(SN.x-SN.px,SN.y-SN.py);
  emit(SN.x,SN.y,Math.min(9,2+Math.round(d/5)),8,false);
  if(SN.ball&&SN.ball.held)SN.ball.r=Math.min(16,SN.ball.r+d*.012);
  SN.px=SN.x;SN.py=SN.y;SN.lt=now;
 },{passive:true});
 const upPlay=e=>{if(e.pointerId!==SN.id)return;clearTimeout(SN.pend);SN.pend=0;if(SN.on){endPlay();}SN.id=null;};
 document.addEventListener('pointerup',upPlay,{passive:true});
 document.addEventListener('pointercancel',upPlay,{passive:true});
 /* Etter snølek skal ikke slippet telle som et vanlig trykk */
 document.addEventListener('click',e=>{if(SN.quiet&&Date.now()-SN.quiet<350){e.preventDefault();e.stopPropagation();SN.quiet=0;}},true);
 document.addEventListener('contextmenu',e=>{if(SN.on||SN.pend)e.preventDefault();});
}

/* ---------- Versjon 9.9.8: lynraske søk – siste søk og delebanken ---------- */
{
 const RK='rorkassa.sistesok.v1';try{localStorage.removeItem(RK);}catch(e){}
 const recent=()=>{try{const a=JSON.parse(localStorage.getItem(RK)||'[]');return Array.isArray(a)?a:[];}catch(e){return [];}};
 function remember(q){
  q=String(q||'').trim();if(q.length<2||q.length>60)return;
  let a=recent();const now=Date.now(),lc=q.toLocaleLowerCase('nb');
  if(a[0]&&now-a[0].t<9000){const p=a[0].q.toLocaleLowerCase('nb');if(lc.startsWith(p)||p.startsWith(lc))a.shift();}
  a=a.filter(x=>x.q.toLocaleLowerCase('nb')!==lc);a.unshift({q,t:now});
  try{localStorage.setItem(RK,JSON.stringify(a.slice(0,10)));}catch(e){}
 }
 const runBefore998=runSearch;
 runSearch=function(q,resume){return runBefore998.apply(this,arguments);}; /* «Nylig søkt» er fjernet (9.9.37) */
 const sokBefore998=viewSok;
 viewSok=function(){
  const t=document.createElement('template');t.innerHTML=sokBefore998();
  const ex=t.content.querySelector('.top-search .search-examples'),a=[];
  if(ex&&a.length&&!ex.querySelector('.recent-chip')){
   const w=document.createElement('template');
   w.innerHTML=a.map(x=>`<button type="button" class="example-chip recent-chip" data-act="query-example" data-v="${esc(x.q)}" title="Søk igjen">${icon('clock')}${esc(x.q)}</button>`).join('');
   const voice=ex.querySelector('.voice-chip');if(voice)voice.after(w.content);else ex.prepend(w.content);
  }
  return t.innerHTML;
 };
 /* Oppsett: hvor mange deler som ligger lagret på telefonen */
 const setBefore998=viewOppsett;
 viewOppsett=function(){
  const html=setBefore998.apply(this,arguments),D=Catalogue.delebank;if(!D)return html;
  const t=document.createElement('template');t.innerHTML=html;
  const f=t.content.querySelector('.tema-field');
  if(f){const w=document.createElement('template');w.innerHTML=`<div class="bank-line"><p><b>Delebanken:</b> <span id="bank-n">${D.size().toLocaleString('nb-NO')}</span> deler lagret</p><button type="button" class="btn sm" data-act="bank-clear">Tøm delebanken</button></div>`;f.after(w.content);}
  return t.innerHTML;
 };
 const actBefore998=enhancedAction;
 enhancedAction=function(act,b){
  if(act==='bank-clear'){Promise.resolve(Catalogue.delebank&&Catalogue.delebank.clear()).then(()=>{try{localStorage.removeItem(RK);}catch(e){}const n=$('#bank-n');if(n)n.textContent='0';toast('Delebanken og siste søk er tømt.');});return true;}
  return actBefore998(act,b);
 };
}

/* ---------- Versjon 9.9.9: kontakter – ring eller send e-post til grossister og leverandører ---------- */
{
 Object.assign(I,{
  phone:'<path d="M5 3.5h3.2l1.6 4.2-2.1 1.4a12 12 0 0 0 5.2 5.2l1.4-2.1 4.2 1.6V17a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 3 5.7 2 2 0 0 1 5 3.5z"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="2.2"/><path d="m3.6 6.5 8.4 6.4 8.4-6.4"/>',
  users:'<circle cx="9" cy="8" r="3.4"/><path d="M2.8 19c.6-3.3 3.1-5.2 6.2-5.2s5.6 1.9 6.2 5.2"/><path d="M15.5 4.8a3.2 3.2 0 0 1 0 6.3M17.6 13.9c2 .6 3.3 2.3 3.7 5.1"/>'
 });
 if(!VIEWS.includes('kontakter'))VIEWS.push('kontakter');
 const CT_KEY='rorkassa.kontakter.v1',CT_HIDE='rorkassa.kontakter.skjult.v1';
 /* Sentralbord og kundeservice hentet fra grossistenes egne nettsider (november 2026). */
 const BUILTIN=[
  {id:'b-heid',firma:'Heidenreich',navn:'Sentralbord',tlf:'+47 22 02 42 00',epost:'firmapost@heidenreich.no',notat:'Hverdager 07–16',kilde:'heidenreich',web:'https://www.heidenreich.no/kontaktinformasjon'},
  {id:'b-heid-vakt',firma:'Heidenreich',navn:'Vakttelefon Stor-Oslo',tlf:'+47 333 09 862',notat:'Hele døgnet – utlevering av varer utenom åpningstid',kilde:'heidenreich'},
  {id:'b-dahl',firma:'Brødrene Dahl',navn:'Sentralbord',tlf:'+47 91 66 22 20',notat:'Hverdager 08–16',kilde:'dahl',web:'https://www.dahl.no/kundesenter/kontakt-oss'},
  {id:'b-dahl-eh',firma:'Brødrene Dahl',navn:'Support e-handel',tlf:'+47 91 66 22 25',notat:'Man–fre 08–15.30',kilde:'dahl'},
  {id:'b-ahlsell',firma:'Ahlsell Norge',navn:'Sentralbord',tlf:'+47 51 81 85 00',kilde:'ahlsell',web:'https://www.ahlsell.no'},
  {id:'b-onninen',firma:'Onninen',navn:'Kundeservice og ordre',tlf:'+47 22 39 60 00',epost:'ordre@onninen.com',notat:'Hverdager 07–16 · vakt hele døgnet (tastevalg 9)',kilde:'onninen',web:'https://www.onninen.no'}
 ];
 const load=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k)||'null');return v==null?d:v;}catch(e){return d;}};
 let mine=load(CT_KEY,[]),hidden=new Set(load(CT_HIDE,[])),ctEdit=null,showHidden=false;
 const saveCt=()=>{try{localStorage.setItem(CT_KEY,JSON.stringify(mine));localStorage.setItem(CT_HIDE,JSON.stringify([...hidden]));}catch(e){}};
 const telHref=t=>String(t||'').replace(/[^\d+]/g,'');
 const firmaKey=f=>{const n=String(f||'').toLowerCase();if(/heidenreich/.test(n))return 'heidenreich';if(/dahl/.test(n))return 'dahl';if(/ahlsell/.test(n))return 'ahlsell';if(/onninen/.test(n))return 'onninen';return '';};
 function contactFor(g){
  const want=c=>(c.kilde||firmaKey(c.firma))===g.id||String(c.firma||'').toLowerCase()===String(g.name||'').toLowerCase();
  const own=mine.filter(want).sort((a,b)=>(b.fav?1:0)-(a.fav?1:0));
  return {mail:(own.find(c=>c.epost)||BUILTIN.find(c=>want(c)&&c.epost&&!hidden.has(c.id))||null),call:(own.find(c=>c.tlf)||BUILTIN.find(c=>want(c)&&c.tlf&&!hidden.has(c.id))||null)};
 }
 function card(c,builtin){
  const sub=[c.navn,c.rolle].filter(Boolean).join(' · ');
  const hay=[c.firma,c.navn,c.rolle,c.notat,c.tlf,c.epost].filter(Boolean).join(' ').toLowerCase();
  return `<li class="ct-card${c.fav?' is-fav':''}" data-hay="${esc(hay)}">
   <div class="ct-main"><b>${esc(c.firma||c.navn||'Kontakt')}</b>${sub&&c.firma?`<span>${esc(sub)}</span>`:''}${c.notat?`<small>${esc(c.notat)}</small>`:''}
    <small class="ct-nums">${[c.tlf?esc(c.tlf):'',c.epost?esc(c.epost):''].filter(Boolean).join(' · ')}</small></div>
   <div class="ct-act">
    ${c.tlf?`<a class="btn primary ct-call" href="tel:${esc(telHref(c.tlf))}">${icon('phone')}<span>Ring</span></a>`:''}
    ${c.epost?`<a class="btn ct-mail" href="mailto:${esc(c.epost)}">${icon('mail')}<span>E-post</span></a>`:''}
    ${c.web?`<a class="btn ghost ct-web" href="${esc(c.web)}" target="_blank" rel="noopener noreferrer">Nettside ↗</a>`:''}
    ${builtin&&hidden.has(c.id)?`<button type="button" class="btn sm" data-act="ct-unhide" data-id="${esc(c.id)}">${icon('eye')} Vis</button>`:builtin?`<button type="button" class="icon-only" data-act="ct-hide" data-id="${esc(c.id)}" aria-label="Skjul ${esc(c.firma)} ${esc(c.navn||'')}" title="Skjul">${icon('eyeoff')}</button>`
     :`<button type="button" class="icon-only" data-act="ct-fav" data-id="${esc(c.id)}" aria-pressed="${!!c.fav}" aria-label="${c.fav?'Fjern fra favoritter':'Merk som favoritt'}">${icon('star')}</button><button type="button" class="icon-only" data-act="ct-edit" data-id="${esc(c.id)}" aria-label="Endre ${esc(c.firma||c.navn)}">${icon('edit')}</button>`}
   </div></li>`;
 }
 function formHTML(c){
  const firms=[...new Set(['Heidenreich','Brødrene Dahl','Ahlsell Norge','Onninen',...SOURCE_KEYS.map(k=>Catalogue.SOURCES[k].name)])];
  const f=(id,label,val,type,ph,extra)=>`<div class="field"><label for="${id}">${label}</label><input id="${id}" type="${type||'text'}" value="${esc(val||'')}" placeholder="${esc(ph||'')}" ${extra||''}></div>`;
  return `<section class="card ct-form" id="ct-form"><h2>${c.id?'Endre kontakt':'Ny kontakt'}</h2>
   <div class="ct-grid">${f('ct-firma','Firma',c.firma,'text','F.eks. Heidenreich Tønsberg','list="ct-firms" autocomplete="organization"')}${f('ct-navn','Navn',c.navn,'text','F.eks. Kari Selger','autocomplete="name"')}
   ${f('ct-rolle','Rolle',c.rolle,'text','F.eks. Inneselger VVS')}${f('ct-tlf','Telefon',c.tlf,'tel','+47 …','autocomplete="tel" inputmode="tel"')}
   ${f('ct-epost','E-post',c.epost,'email','navn@firma.no','autocomplete="email"')}${f('ct-notat','Notat',c.notat,'text','F.eks. ordre før kl. 14 kommer neste dag')}</div>
   <datalist id="ct-firms">${firms.map(n=>`<option value="${esc(n)}">`).join('')}</datalist>
   <div class="actions"><button type="button" class="btn primary" data-act="ct-save">Lagre</button><button type="button" class="btn" data-act="ct-cancel">Avbryt</button>${c.id?`<button type="button" class="btn danger" data-act="ct-del" data-id="${esc(c.id)}">Slett</button>`:''}</div></section>`;
 }
 function viewKontakter(){
  const own=[...mine].sort((a,b)=>(b.fav?1:0)-(a.fav?1:0)||String(a.firma||a.navn).localeCompare(String(b.firma||b.navn),'nb'));
  const bi=BUILTIN.filter(c=>showHidden||!hidden.has(c.id));
  return `${pageHeading('Kontakter','Ring eller send e-post til grossister, leverandører og selgerne dine med ett trykk.',`<button class="btn primary" data-act="ct-new">${icon('plus')} Ny kontakt</button>`)}
  ${ctEdit?formHTML(ctEdit):''}
  <div class="search sm ct-search">${icon('search')}<input id="ct-q" type="search" placeholder="Firma, navn eller nummer" aria-label="Søk i kontakter"></div>
  <section class="ct-sec"><h2>Mine kontakter <span class="u">${own.length||''}</span></h2>
   ${own.length?`<ul class="ct-list">${own.map(c=>card(c,false)).join('')}</ul>`:`<p class="hint ct-empty">Legg inn din faste selger eller butikken du bruker mest – så ringer du dem med ett trykk. Kontakter med e-post brukes også når du sender en bestilling fra en jobb.</p>`}</section>
  <section class="ct-sec"><h2>Grossister</h2><p class="hint">Sentralbord og kundeservice. Finn din lokale butikk og selger på nettsiden deres, og legg dem inn under «Mine kontakter».</p>
   <ul class="ct-list">${bi.map(c=>card(c,true)).join('')}</ul>
   ${hidden.size?`<button type="button" class="btn ghost sm" data-act="ct-showhidden">${showHidden?'Skjul de skjulte igjen':`Vis skjulte (${hidden.size})`}</button>`:''}</section>`;
 }
 const sokBefore999=viewSok;
 viewSok=function(){
  if(S.view==='kontakter')return viewKontakter();
  const t=document.createElement('template');t.innerHTML=sokBefore999();
  const list=t.content.querySelector('#idag .idag-list');
  if(list&&!list.querySelector('.idag-ct')){const w=document.createElement('template');w.innerHTML=`<div class="idag-row idag-ct"><button class="idag-main" data-act="go-kontakter"><span class="idag-ico">${icon('phone')}</span><span class="idag-txt"><b>Ring grossisten</b></span></button></div>`;list.appendChild(w.content);}
  return t.innerHTML;
 };
 const shellBefore999=updateShell;
 updateShell=function(){shellBefore999.apply(this,arguments);if(S.view==='kontakter'){const p=$('#page-context');if(p)p.textContent='Kontakter';}};
 /* Menypunkt (på PC i menyen til venstre; på telefon via «I dag» og Innstillinger) */
 function addNav(){
  const ref=document.querySelector('.tabs a[data-v="oppsett"]');if(!ref||document.querySelector('.tabs a[data-v="kontakter"]'))return;
  const a=document.createElement('a');a.className='nav-item nav-kontakter';a.href='#kontakter';a.dataset.v='kontakter';a.dataset.short='Kontakter';
  a.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I.phone}</svg><span>Kontakter</span>`;
  ref.before(a);
 }
 addNav();
 const setBefore999=viewOppsett;
 viewOppsett=function(){const h=setBefore999.apply(this,arguments);return h.replace(/(<div class="bank-line">)/,`<div class="bank-line"><p><b>Kontakter</b></p><button type="button" class="btn sm" data-act="go-kontakter">${icon('phone')} Åpne kontakter</button></div>$1`);};

 /* Bestilling fra en jobb: bruk e-posten og telefonen fra kontaktene */
 const orderBefore999=orderHTML;
 orderHTML=function(j){
  let h=orderBefore999(j);if(!h)return h;
  for(const g of orderGroups(j)){
   if(g.kind!=='grossist'&&g.kind!=='leverandor')continue;
   const c=contactFor(g);
   if(c.mail&&!orderEmails[g.id])h=h.replace(`data-order-mail="${g.id}" value=""`,`data-order-mail="${g.id}" value="${esc(c.mail.epost)}"`);
   if(c.call)h=h.replace(`<button class="btn sm" data-act="order-mail" data-v="${esc(g.id)}">E-post</button>`,m=>`${m}<a class="btn sm ct-order-call" href="tel:${esc(telHref(c.call.tlf))}" title="${esc(c.call.firma+' – '+(c.call.navn||''))}">${icon('phone')} Ring</a>`);
  }
  return h;
 };
 const actBefore999=enhancedAction;
 enhancedAction=function(act,b){
  if(act==='go-kontakter'){if(location.hash==='#kontakter')go('kontakter');else location.hash='kontakter';return true;}
  if(act==='order-mail'){const j=S.jobs[S.editId]||S.jobs[S.activeJob],g=j&&orderGroups(j).find(x=>x.id===b.dataset.v);if(g&&!String(orderEmails[g.id]||'').trim()){const c=contactFor(g);if(c.mail)orderEmails[g.id]=c.mail.epost;}return actBefore999(act,b);}
  if(act==='ct-new'){ctEdit={};render();setTimeout(()=>{const f=$('#ct-firma');if(f){f.focus();f.scrollIntoView({block:'center',behavior:'smooth'});}},60);return true;}
  if(act==='ct-edit'){const c=mine.find(x=>x.id===b.dataset.id);if(c){ctEdit={...c};render();setTimeout(()=>$('#ct-form')?.scrollIntoView({block:'start',behavior:'smooth'}),60);}return true;}
  if(act==='ct-cancel'){ctEdit=null;render();return true;}
  if(act==='ct-save'){
   const v=id=>($('#'+id)?.value||'').trim();
   const c={...ctEdit,firma:v('ct-firma'),navn:v('ct-navn'),rolle:v('ct-rolle'),tlf:v('ct-tlf'),epost:v('ct-epost'),notat:v('ct-notat')};
   if(!c.firma&&!c.navn){toast('Skriv inn firma eller navn.');$('#ct-firma')?.focus();return true;}
   if(!c.tlf&&!c.epost){toast('Legg inn telefonnummer eller e-post.');$('#ct-tlf')?.focus();return true;}
   if(c.epost&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.epost)){toast('E-postadressen ser ikke riktig ut.');$('#ct-epost')?.focus();return true;}
   c.kilde=firmaKey(c.firma);
   if(c.id){mine=mine.map(x=>x.id===c.id?c:x);}else{c.id='c-'+newId();mine.push(c);}
   saveCt();ctEdit=null;render();toast(`${c.firma||c.navn} er lagret`);return true;
  }
  if(act==='ct-del'){const c=mine.find(x=>x.id===b.dataset.id);if(c&&confirm(`Slette ${c.firma||c.navn}?`)){mine=mine.filter(x=>x.id!==c.id);saveCt();ctEdit=null;render();toast('Kontakten er slettet');}return true;}
  if(act==='ct-fav'){const c=mine.find(x=>x.id===b.dataset.id);if(c){c.fav=!c.fav;saveCt();render();}return true;}
  if(act==='ct-hide'){hidden.add(b.dataset.id);saveCt();render();toast('Skjult. Du finner den under «Vis skjulte».');return true;}
  if(act==='ct-showhidden'){showHidden=!showHidden;render();return true;}
  if(act==='ct-unhide'){hidden.delete(b.dataset.id);if(!hidden.size)showHidden=false;saveCt();render();toast('Vises igjen');return true;}
  return actBefore999(act,b);
 };
  /* Søk i kontaktene uten å tegne siden på nytt */
 document.addEventListener('input',e=>{if(e.target&&e.target.id==='ct-q'){const q=e.target.value.trim().toLowerCase();$$('.ct-card').forEach(li=>{li.hidden=!!q&&!li.dataset.hay.includes(q);});}});
}

/* ---------- Versjon 9.9.10: lydeffekter – rørleggerjul i øret (kan skrus av) ---------- */
{
 const LYD_KEY='rorkassa.lyd.v1';
 const lydOn=()=>{try{return localStorage.getItem(LYD_KEY)!=='av';}catch(e){return true;}};
 const calmL=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 window.RorkassaLyd={on:lydOn};
 let ac=null,noiseBuf=null,master=null;
 function ctx(){
  const A=window.AudioContext||window.webkitAudioContext;if(!A)return null;
  if(!ac){ac=new A();master=ac.createGain();master.gain.value=.9;const comp=ac.createDynamicsCompressor();master.connect(comp);comp.connect(ac.destination);
   noiseBuf=ac.createBuffer(1,ac.sampleRate*.6,ac.sampleRate);const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}
  if(ac.state==='suspended')ac.resume();return ac;
 }
 const env=(g,t,a,peak,dur)=>{g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+a);g.gain.exponentialRampToValueAtTime(.0004,t+dur);};
 /* «Plopp» – en vanndråpe i et rør. Opp = pluss, ned = minus */
 function drop(up,base){
  const c=ctx();if(!c)return;const t=c.currentTime+.005,o=c.createOscillator(),g=c.createGain();
  const f0=(base||520)*(up?1:1.25),f1=f0*(up?2.4:.45);
  o.type='sine';o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+.09);
  env(g,t,.006,.32,.16);o.connect(g);g.connect(master);o.start(t);o.stop(t+.2);
 }
 /* Bjelleklang – små sølvbjeller på sleden */
 function bell(f,t,vol){
  const c=ac;[1,2.76,5.4,8.93].forEach((m,i)=>{if(!(f*m<16000))return;const o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.value=f*m;env(g,t,.002,(vol||.12)/(1+i*1.6),.5-i*.08);o.connect(g);g.connect(master);o.start(t);o.stop(t+.6);});
 }
 function jingle(n,root){const c=ctx();if(!c)return;const t=c.currentTime+.01;for(let i=0;i<(n||3);i++)bell((root||1760)*(1+((i*7)%5)*.06),t+i*.055+Math.random()*.02,.1);}
 /* «Klonk» – rørtanga mot et kobberrør */
 function clank(){
  const c=ctx();if(!c)return;const t=c.currentTime+.005;
  [[523,.16],[1187,.1],[1873,.07],[2950,.04]].forEach(([f,v])=>{const o=c.createOscillator(),g=c.createGain();o.type='triangle';o.frequency.value=f;env(g,t,.001,v,.35);o.connect(g);g.connect(master);o.start(t);o.stop(t+.4);});
  const s=c.createBufferSource(),bp=c.createBiquadFilter(),g=c.createGain();s.buffer=noiseBuf;bp.type='bandpass';bp.frequency.value=3200;bp.Q.value=3;env(g,t,.001,.25,.06);s.connect(bp);bp.connect(g);g.connect(master);s.start(t);s.stop(t+.08);
 }
 /* «Glugg-glugg» – bobler i sluket (søk) */
 function gurgle(){
  const c=ctx();if(!c)return;const t0=c.currentTime+.005;
  for(let i=0;i<5;i++){const t=t0+i*.055,o=c.createOscillator(),g=c.createGain(),f=260+Math.random()*220;o.type='sine';o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*1.9,t+.05);env(g,t,.004,.18,.08);o.connect(g);g.connect(master);o.start(t);o.stop(t+.1);}
  const s=c.createBufferSource(),lp=c.createBiquadFilter(),g=c.createGain();s.buffer=noiseBuf;lp.type='lowpass';lp.frequency.setValueAtTime(1800,t0);lp.frequency.exponentialRampToValueAtTime(300,t0+.32);env(g,t0,.02,.07,.34);s.connect(lp);lp.connect(g);g.connect(master);s.start(t0);s.stop(t0+.36);
 }
 /* «Sluket» – noe forsvinner (slett / skjul) */
 function drain(){
  const c=ctx();if(!c)return;const t=c.currentTime+.005,o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.setValueAtTime(700,t);o.frequency.exponentialRampToValueAtTime(140,t+.28);env(g,t,.01,.2,.3);o.connect(g);g.connect(master);o.start(t);o.stop(t+.32);
 }
 const NAV_ROOT={sok:1568,jobber:1760,timer:1976,notater:2093,bygg:2349,kalk:2637,handbok:1397,kontakter:1865,oppsett:1319};
 let last=0;
 function play(fn){if(!lydOn()||calmL())return;const now=performance.now();if(now-last<40)return;last=now;try{fn();}catch(e){}}
 document.addEventListener('click',e=>{
  const t=e.target;if(!t||!t.closest)return;
  const b=t.closest('button,a,[role="button"]');if(!b||b.closest('.jw-scene,.voice-sheet,.vo-sheet'))return;
  const qp=b.dataset.qpAct,act=b.dataset.act||'';
  if(qp==='inc'||act==='qty-inc'||/^\+/.test((b.textContent||'').trim())&&b.closest('.rl-step'))return play(()=>drop(true));
  if(qp==='dec'||act==='qty-dec'||/^[−-]/.test((b.textContent||'').trim())&&b.closest('.rl-step'))return play(()=>drop(false));
  if(act==='catalog-add'||act==='item-add')return play(()=>{drop(true,600);setTimeout(()=>jingle(2,2093),70);});
  if(b.matches('.tabs a[data-v]'))return play(()=>jingle(2,NAV_ROOT[b.dataset.v]||1760));
  if(act==='search-now'||b.matches('.search-submit,.search button[type="submit"]')||act==='query-example')return play(gurgle);
  if(act==='new-job'||act==='new-job-quick'||b.matches('.nj-go'))return play(()=>{clank();setTimeout(()=>jingle(3,1976),120);});
  if(/^(del-job-yes|ct-del|hide-job|line-del|del-line)$/.test(act))return play(drain);
  if(act==='unhide-job'||act==='ct-save'||act==='order-copy'||act==='order-pdf')return play(()=>jingle(3,2349));
  if(b.matches('.cal-door'))return play(()=>jingle(4,2637));
  if(act==='toggle-theme')return play(()=>jingle(2,1319));
 },true);
 document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target&&e.target.id==='q'&&String(e.target.value).trim().length>=2)play(gurgle);});
 /* Innstillinger: lyd av/på */
 const setBefore9910=viewOppsett;
 viewOppsett=function(){
  const html=setBefore9910.apply(this,arguments);
  const t=document.createElement('template');t.innerHTML=html;const f=t.content.querySelector('.tema-field');
  if(f){const w=document.createElement('template');w.innerHTML=`<label class="check-line"><input id="rk-lyd" type="checkbox"${lydOn()?' checked':''}>Lydeffekter: «plopp» på + og −, bjelleklang i menyen, «glugg» når du søker</label>`;
   const hap=t.content.querySelector('.rk-hap-line');(hap||f).after(w.content);}
  return t.innerHTML;
 };
 document.addEventListener('change',e=>{if(!e.target||e.target.id!=='rk-lyd')return;try{localStorage.setItem(LYD_KEY,e.target.checked?'på':'av');}catch(x){}if(e.target.checked){ctx();setTimeout(()=>jingle(4,1976),30);}toast(e.target.checked?'Lydeffekter er på':'Lydeffekter er av');});
 window.RorkassaLyd.play=n=>play({drop:()=>drop(true),jingle:()=>jingle(3),clank,gurgle,drain}[n]||(()=>{}));
}

 /* ---------- 9.9.11: ekte app på hjemskjermen ---------- */
 {
  const okProto=location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1';
  if('serviceWorker' in navigator&&okProto){
   const reg=()=>navigator.serviceWorker.register('/sw.js',{scope:'/'}).catch(()=>{});
   const later=()=>('requestIdleCallback' in window)?requestIdleCallback(reg,{timeout:4000}):setTimeout(reg,1500);
   if(document.readyState==='complete')later();else addEventListener('load',later,{once:true});
  }
  addEventListener('appinstalled',()=>{try{localStorage.setItem('rorkassa.hjemtips.v1','aldri');}catch(e){}const r=document.querySelector('.idag-home');if(r)r.remove();const h=document.querySelector('.home-sheet');if(h)h.remove();toast('Rørkassa ligger nå på hjemskjermen 🎄');});
 }

 /* ---------- 9.9.12: Torbjørn og Magnus i julekostyme ---------- */
 {
  const IMG={
   small:['torbjorn-og-magnus-small.webp','torbjorn-og-magnus-jul-small.webp?v=1'],
   big:['torbjorn-og-magnus.webp','torbjorn-og-magnus-jul.webp?v=1']
  };
  const isJul=()=>/^jul/.test(document.documentElement.dataset.tema||'');
  function crewSwap(){
   const j=isJul()?1:0;
   document.querySelectorAll('.crew-mascot img,.crew-footer img').forEach(im=>{
    const small=!!im.closest('.crew-mascot'),want=(small?IMG.small:IMG.big)[j];
    if(im.getAttribute('src')!==want){im.setAttribute('src',want);}
    if(j){im.setAttribute('srcset',small?`${IMG.small[1]} 1x, ${IMG.big[1]} 1.5x, torbjorn-og-magnus-jul-2x.webp?v=1 3x`:`${IMG.big[1]} 1x, torbjorn-og-magnus-jul-2x.webp?v=1 2x`);}
    else im.removeAttribute('srcset');
   });
  }
  crewSwap();
  new MutationObserver(crewSwap).observe(document.documentElement,{attributes:true,attributeFilter:['data-tema']});
  if(isJul()){const pre=new Image();pre.src=IMG.big[1];}
 }

/* ---------- Start ---------- */
loadLocal();
setSync('local');
/* ---------- Versjon 9.9.15: Spør Rørkassa (fagassistent med AI) ---------- */
// Selve siden ligger i spor.js. Her kobles siden, menyen, «I dag», Varesøk og Fagguiden til.
const SporMod=globalThis.RorkassaSpor;
if(SporMod){
 if(!VIEWS.includes('spor'))VIEWS.push('spor');
 SporMod.connect({toast,copy:(text,ok)=>copyText(text,ok),refresh:()=>render(),search:q=>searchFor(q,true)});
 const renderBeforeSpor=render;
 render=function(){
  if(S.view!=='spor')return renderBeforeSpor.apply(this,arguments);
  if(Assembly)Assembly.unmount();
  S.renderPending=false;$('#view').innerHTML=SporMod.html();
  $$('.tabs a').forEach(a=>a.setAttribute('aria-current',a.dataset.v===S.view?'page':'false'));
  updateShell();SporMod.mount();
 };
 const shellBeforeSpor=updateShell;
 updateShell=function(){shellBeforeSpor.apply(this,arguments);if(S.view==='spor'){const p=$('#page-context');if(p)p.textContent='Spør Rørkassa';}};
 // Menypunkt i menyen til venstre på PC. På telefon ligger «Spør» øverst på skjermen.
 (function(){
  const ref=document.querySelector('.tabs a[data-v="handbok"]');if(!ref||document.querySelector('.tabs a[data-v="spor"]'))return;
  const a=document.createElement('a');a.className='nav-item nav-spor';a.href='#spor';a.dataset.v='spor';a.dataset.short='Spør';
  a.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A1.5 1.5 0 0 1 4 14.5z"/><path d="M8.5 8.5h7M8.5 11.5h4.5"/></svg><span>Spør Rørkassa</span>';
  ref.after(a);
 })();
 // «I dag» på forsiden og et forslag under søkefeltet
 const sokBeforeSpor=viewSok;
 viewSok=function(){
  const h=sokBeforeSpor.apply(this,arguments);
  if(S.view!=='sok'||NL.mode==='needs')return h;
  const t=document.createElement('template');t.innerHTML=h;
  const list=t.content.querySelector('#idag .idag-list');
  if(list&&!list.querySelector('.idag-spor')){const w=document.createElement('template');w.innerHTML=`<div class="idag-row idag-spor"><button class="idag-main" data-act="go-spor"><span class="idag-ico"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A1.5 1.5 0 0 1 4 14.5z"/><path d="M8.5 8.5h7M8.5 11.5h4.5"/></svg></span><span class="idag-txt"><b>Spør Rørkassa</b></span></button></div>`;list.insertBefore(w.content,list.firstChild);}
  const ex=t.content.querySelector('.search-examples');
  if(ex&&!ex.querySelector('.spor-chip')){const w=document.createElement('template');w.innerHTML=`<button type="button" class="example-chip spor-chip" data-act="go-spor"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A1.5 1.5 0 0 1 4 14.5z"/></svg> Fagspørsmål? Spør Rørkassa</button>`;ex.appendChild(w.content);}
  return t.innerHTML;
 };
 const actionsBeforeSpor=enhancedAction;
 enhancedAction=function(act,b){
  if(act==='go-spor'){if(location.hash==='#spor')go('spor');else location.hash='spor';return true;}
  return actionsBeforeSpor(act,b);
 };
 // Spørrefelt øverst i Fagguiden
 if(globalThis.RorkassaHandbook){
  const hb=globalThis.RorkassaHandbook,htmlBefore=hb.html;
  hb.html=function(){const t=document.createElement('template');t.innerHTML=htmlBefore.apply(this,arguments);const head=t.content.querySelector('.page-head'),w=document.createElement('template');w.innerHTML=SporMod.entryHTML();if(head)head.after(w.content);else t.content.prepend(w.content);return t.innerHTML;};
 }
}

/* ---------- 9.9.48: sørg for at nye stilark og skript er lastet, selv om telefonen har en gammel index.html ---------- */
{
 const V='65';
 const css=['lynsok.css','produkt.css','stille.css','fullbredde.css','kort.css','proff.css','fin.css'];
 const has=f=>[...document.querySelectorAll('link[rel=stylesheet],script[src]')].some(e=>(e.getAttribute('href')||e.getAttribute('src')||'').split('?')[0].replace(/^\.?\//,'')===f);
 for(const f of css)if(!has(f)){const l=document.createElement('link');l.rel='stylesheet';l.href=f+'?v='+V;document.head.append(l);}
 for(const f of ['sokeord.js','sokemotor.js','produkt-data.js'])if(!has(f)){const sc=document.createElement('script');sc.src=f+'?v='+V;sc.async=false;document.head.append(sc);}
}

/* ---------- Versjon 9.9.43: lynsøk – deler rett under søkefeltet mens du skriver ----------
   Hvert tastetrykk viser treff med en gang: først fra Mine varer og delebanken på telefonen,
   så fylles lista med svar fra grossistene etter hvert som de kommer. */
{
 const MAXN=6;let raf=0,dismissed=false;
 const safeImg=u=>/^https:\/\//i.test(String(u||''))?String(u):'';
 const same=(a,b)=>String(a||'').trim().toLocaleLowerCase('nb')===String(b||'').trim().toLocaleLowerCase('nb');
 const bankItems=new Map();globalThis.__rkBank=bankItems;
 function liveOn(){return S.view==='sok'&&NL.mode!=='needs'&&!NL.active;}
 function box(){
  const q=$('#q');if(!q||q.tagName!=='INPUT')return null;
  const s=q.closest('.search');if(!s)return null;
  let b=$('#live-hits');
  if(!b||b.previousElementSibling!==s){b?.remove();b=document.createElement('div');b.id='live-hits';b.className='live-hits';b.hidden=true;s.after(b);}
  return b;
 }
 function gather(q){
  const src=activeSources(),seen=new Set(),out=[];
  const take=(v,kind)=>{
   if(!v||out.length>=MAXN)return;
   const k=v.nrf?'nrf:'+v.nrf:(v.key||v.id);if(seen.has(k))return;
   if(kind==='cat'&&v.source&&!src.includes(v.source))return;
   if(kind==='cat'&&FF.onlyNRF&&!v.nrf)return;
   seen.add(k);out.push({kind,v});
  };
  try{for(const v of searchVarer(q).slice(0,2))take(v,'mine');}catch(e){}
  if(same(Fed.query,q)&&Fed.items.size){try{for(const v of visibleItems()){take(v,'cat');if(out.length>=MAXN)break;}}catch(e){}}
  const D=Catalogue.delebank;
  if(D&&out.length<MAXN){for(const v of D.find(null,q,24)){bankItems.set(v.key,v);take(v,'cat');}}
  return out;
 }
 function rowHTML({kind,v}){
  const img=imgAt(safeImg(v.image||(Array.isArray(v.images)&&v.images[0])),200);
  const pic=`<span class="lh-img">${img?`<img src="${esc(img)}" alt="" width="44" height="44" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:icon('box')}</span>`;
  const sub=kind==='mine'?'Mine varer':(v.kilde||'');
  const num=v.nrf?`<button class="lh-nrf nrf-tag" data-act="copy-nrf" data-v="${esc(v.nrf)}" aria-label="NRF-nummer ${esc(v.nrf)}. Trykk for å kopiere.">${nrfTagInner(v.nrf)}</button>`:(v.artnr?`<span class="lh-sub">Varenr. ${esc(v.artnr)}</span>`:'');
  const add=kind==='mine'
   ?`<button class="btn sm primary lh-add" data-act="item-add" data-id="${esc(v.id)}" aria-label="Legg ${esc(v.navn)} i jobb">+ Jobb</button>`
   :(needsVariant(v)
    ?`<button class="btn sm lh-add" data-act="live-go" data-key="${esc(v.key)}">Velg</button>`
    :`<button class="btn sm primary lh-add" data-act="live-add" data-key="${esc(v.key)}" aria-label="Legg ${esc(v.navn)} i jobb">+ Jobb</button>`);
  const name=kind==='mine'?`<span class="lh-name">${esc(v.navn||v.nrf||'')}</span>`:`<button type="button" class="lh-name" data-act="product-open" data-key="${esc(v.key)}">${esc(v.navn||v.nrf||'')}</button>`;
  let facts='';try{const F=globalThis.RorkassaFacts;if(F)facts=F.html(v,'mini');}catch(e){}
  const sk=kind==='mine'?'':srcKeyOf(v);
  const subHTML=sk?`<span class="src-tag" data-gr="${sk}">${esc(srcNameOf(v))}</span>`:`<span class="lh-sub">${esc(sub)}</span>`;
  const brandHTML=v.brand?`<span class="brand-tag"><i>Merke</i> <b>${esc(v.brand)}</b></span>`:'';
  const stk=kind==='mine'?'':stockLineHTML(v,'mini');
  return `<li class="lh-row"${sk?` data-gr="${sk}"`:''}>${pic}<div class="lh-main">${name}${facts}${stk}<span class="lh-line">${subHTML}${brandHTML}${num}</span></div>${add}</li>`;
 }
 function paintLive(){
  raf=0;const b=box();if(!b)return;
  const q=S.q.trim();
  if(!liveOn()||q.length<2||dismissed){b.hidden=true;b.innerHTML='';return;}
  const rows=gather(q),loading=isLoading()||!same(Fed.query,q);
  if(!rows.length){
   b.hidden=false;
   b.innerHTML=`<p class="lh-wait" role="status">${loading?`<span class="lh-dot"></span>Henter deler for «${esc(q)}» …`:`Ingen treff for «${esc(q)}».`}</p>`;
   return;
  }
  const total=same(Fed.query,q)?Fed.items.size:0;
  b.hidden=false;
  b.innerHTML=`<ul class="lh-list" aria-label="Raske treff">${rows.map(rowHTML).join('')}</ul><button type="button" class="lh-all" data-act="live-all">${loading?'<span class="lh-dot"></span>Henter flere …':`Se alle${total>rows.length?' '+total:''} treff`} ↓</button>`;
 }
 function schedule(){if(!raf)raf=requestAnimationFrame(paintLive);}
 /* Tegn med en gang på hvert tastetrykk – før søket mot grossistene starter */
 view.addEventListener('input',e=>{if(e.target.id==='q'){dismissed=false;const D=Catalogue.delebank;if(D)D.load();schedule();}});
 view.addEventListener('focusin',e=>{if(e.target.id==='q'){if(Catalogue.delebank)Catalogue.delebank.load();}});
 view.addEventListener('keydown',e=>{if((e.key==='Escape'||e.key==='Enter')&&e.target.id==='q'){dismissed=true;const b=$('#live-hits');if(b)b.hidden=true;}},true);
 document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('.search-submit,[data-act="search-submit"],.search button[type="submit"]')){dismissed=true;const b=$('#live-hits');if(b)b.hidden=true;}},true);
 const paintBeforeLive=paintRemote;
 paintRemote=function(){const r=paintBeforeLive.apply(this,arguments);schedule();return r;};
 const renderBeforeLive=render;
 render=function(){const r=renderBeforeLive.apply(this,arguments);schedule();return r;};
 /* Kortere ventetid før grossistene spørres */
 const queryBeforeLive=queryChanged;
 queryChanged=function(value,immediate=false){
  const r=queryBeforeLive(value,immediate);
  if(!immediate&&NL.mode!=='needs'&&!Needs.isRequest(value)&&String(value).trim().length>=2){
   clearTimeout(searchTimer);searchTimer=setTimeout(()=>runSearch(S.q.trim()),Catalogue.delebank&&Catalogue.delebank.size()>0?90:160);
  }
  schedule();return r;
 };
 function jumpTo(key){
  const q=S.q.trim();clearTimeout(searchTimer);
  if(!same(Fed.query,q)||!Fed.items.size)runSearch(q);
  dismissed=true;const b=$('#live-hits');if(b)b.hidden=true;$('#q')?.blur();
  let n=0;const go=()=>{
   const el=key&&$(`#remote [data-product-key="${CSS.escape(key)}"]`);
   if(el||n>12){const t=el||$('#remote');t?.scrollIntoView({behavior:'smooth',block:el?'center':'start'});if(el){el.classList.remove('lh-flash');void el.offsetWidth;el.classList.add('lh-flash');}return;}
   n++;setTimeout(go,120);
  };go();
 }
 const actionsBeforeLive=enhancedAction;
 enhancedAction=function(act,b){
  if(act==='live-go'){jumpTo(b.dataset.key);return true;}
  if(act==='live-all'){jumpTo('');return true;}
  if(act==='live-add'){
   const key=b.dataset.key;
   if(!record(key)){const v=bankItems.get(key);if(!v){toast('Delen er ikke klar ennå. Prøv igjen.');return true;}Fed.items.set(key,{...v,resolved:!(v.source==='ahlsell'||v.hasVariants)});}
   return actionsBeforeLive('catalog-add',b);
  }
  return actionsBeforeLive(act,b);
 };
}

/* ---------- Versjon 9.9.46: slett-knapp i søket og produktside inne i appen ---------- */
{
 /* Slett-knapp (×) inne i søkefeltet. Vises bare når det står noe der. */
 function ensureClear(){
  const q=$('#q');if(!q)return;const wrap=q.closest('.search');if(!wrap)return;
  let b=wrap.querySelector('.q-clear');
  if(!b){b=document.createElement('button');b.type='button';b.className='q-clear';b.setAttribute('aria-label','Tøm søket');b.innerHTML=icon('close')+'<span>Tøm</span>';q.after(b);}
  b.hidden=!q.value;
  /* Plasser krysset rett til venstre for mikrofon/kamera/Søk – de som faktisk vises */
  const wr=wrap.getBoundingClientRect();let left=wr.right;
  for(const el of wrap.children){if(el===b||el===q||el.tagName==='svg')continue;const cs=getComputedStyle(el);if(cs.position!=='absolute'||cs.display==='none'||el.hidden)continue;const r=el.getBoundingClientRect();if(r.width&&r.left<left&&r.left>wr.left+wr.width/3)left=r.left;}
  const right=Math.max(6,Math.round(wr.right-left+2));b.style.right=right+'px';
  /* 9.9.60: teksten skal aldri gå under «Tøm» – avstanden settes med !important så ingen annen stil overstyrer den */
  if(b.hidden){q.style.removeProperty('padding-right');}
  else{q.style.removeProperty('padding-right');const base=parseFloat(getComputedStyle(q).paddingRight)||0;const qr=q.getBoundingClientRect(),br=b.getBoundingClientRect();
   /* 9.9.62: står knappen på egen rad under teksten, trengs ingen ekstra plass */
   const below=br.height&&br.top>=qr.bottom-6;
   const need=below?0:(br.width&&qr.width?Math.round(qr.right-br.left+8):right+(b.offsetWidth||90)+8);
   q.style.setProperty('padding-right',Math.max(base,need)+'px','important');}
 }
 window.addEventListener('resize',()=>ensureClear());
 document.addEventListener('input',e=>{if(e.target&&e.target.id==='q')ensureClear();},true);
 document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('.q-clear');if(!b)return;
  e.preventDefault();e.stopPropagation();
  const q=$('#q');if(!q)return;q.value='';q.dispatchEvent(new Event('input',{bubbles:true}));q.focus();ensureClear();try{q.closest('.search').scrollIntoView({block:'nearest',behavior:'smooth'});}catch(err){}
 },true);
 const renderBeforeClear=render;
 render=function(){const r=renderBeforeClear.apply(this,arguments);ensureClear();return r;};

 /* ---------- Produktside: trykk på en vare for å lese om den ---------- */
 I.pdoc='<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>';
 const P=globalThis.RorkassaProdukt;
 const PD={stack:[],ctrl:null};
 const SRC_NAME={heidenreich:'Heidenreich',dahl:'Brødrene Dahl',ahlsell:'Ahlsell'};
 const UNIT={kt:'kartong',ki:'kartong',pal:'pall',pk:'pakke',krt:'kartong',esk:'eske',bnt:'bunt',rl:'rull'};
 const httpsImg=u=>/^https:\/\//i.test(String(u||''))?String(u):'';
 function sheet(){
  let d=$('#pd-sheet');
  if(!d){d=document.createElement('dialog');d.id='pd-sheet';d.className='pd-sheet';d.setAttribute('aria-label','Produkt');document.body.append(d);
   d.addEventListener('click',e=>{if(e.target===d)closeSheet();});
   d.addEventListener('cancel',e=>{e.preventDefault();closeSheet();});}
  return d;
 }
 function closeSheet(){const d=$('#pd-sheet');PD.ctrl?.abort();PD.stack=[];if(d&&d.open){d.classList.add('pd-out');setTimeout(()=>{d.classList.remove('pd-out');d.close();},180);}document.documentElement.classList.remove('pd-lock');}
 /* Varen som «+ Jobb» og «Lagre» skal bruke: det vi fikk fra søket, oppdatert med produktsiden */
 function concrete(item,d){
  const nrf=(d&&d.nrf)||item.nrf||'';
  const key=item.nrf&&item.nrf===nrf?item.key:(item.source+':'+(nrf||item.url));
  const v={...item,key,nrf,navn:(d&&d.name)||item.navn,brand:(d&&d.brand)||item.brand||'',image:(d&&d.images&&d.images[0])||item.image||'',resolved:true,hasVariants:false,productKind:'variant'};
  if(!Fed.items.has(key))Fed.variantItems.set(key,v);
  return v;
 }
 const rows=list=>`<dl class="pd-dl">${list.map(a=>`<div><dt>${esc(a.name)}</dt><dd>${esc(a.value)}</dd></div>`).join('')}</dl>`;
 function bodyHTML(item,d,state){
  const v=concrete(item,d);
  const imgs=((d&&d.images&&d.images.length?d.images:[v.image||'',...(Array.isArray(item.images)?item.images.map(x=>typeof x==='string'?x:x&&x.url):[])]).map(httpsImg).filter(Boolean));
  const pics=[...new Set(imgs.map(u=>imgAt(u,1000)))].slice(0,8);
  const shop=SRC_NAME[item.source]||item.kilde||'grossisten';
  const brand=[(d&&d.brand)||item.brand,(d&&d.category)||''].filter(Boolean).join(' · ');
  let h=`<div class="pd-bar">${PD.stack.length>1?`<button type="button" class="pd-icon" data-pd="back" aria-label="Tilbake">‹</button>`:'<span></span>'}<button type="button" class="pd-icon" data-pd="close" aria-label="Lukk">${icon('close')}</button></div>`;
  h+=`<div class="pd-scroll">`;
  h+=pics.length?`<div class="pd-gallery${pics.length>1?' many':''}">${pics.map((u,i)=>`<img src="${esc(u)}" alt="${i?'':esc(v.navn)}" loading="${i?'lazy':'eager'}" decoding="async" referrerpolicy="no-referrer">`).join('')}</div>`:`<div class="pd-gallery none">${icon('box')}</div>`;
  {const sk=srcKeyOf(item),mk=(d&&d.brand)||item.brand||'';h+=`<div class="pd-head"><p class="pd-who">${sk?`<span class="src-tag" data-gr="${sk}">${esc(srcNameOf(item))}</span>`:''}${mk?`<span class="brand-tag"><i>Merke</i> <b>${esc(mk)}</b></span>`:''}</p>${brand&&brand!==mk?`<p class="pd-brand">${esc(brand)}</p>`:''}<h2 class="pd-name">${esc(v.navn)}</h2>`;}
  h+=v.nrf?`<button type="button" class="pd-nrf nrf-tag" data-act="copy-nrf" data-v="${esc(v.nrf)}" aria-label="NRF-nummer ${esc(v.nrf)}. Trykk for å kopiere.">${nrfTagInner(v.nrf)}</button>`:'';
  h+=`${partFactsHTML(v,'pd-facts')}${stockLineHTML(item,'pd-stock')||(srcKeyOf(item)==='ahlsell'?'<p class="stock-line s-none pd-stock"><i aria-hidden="true"></i><span>Lager hos Ahlsell vises bare når du er logget inn der</span></p>':'')}</div><div class="pd-actions"><button type="button" class="btn primary" data-act="catalog-add" data-key="${esc(v.key)}">+ Legg i jobb</button><button type="button" class="btn" data-act="catalog-save" data-key="${esc(v.key)}">Lagre</button></div>`;
  if(state==='loading')h+=`<div class="pd-loading" role="status"><span class="lh-dot"></span>Henter produktinfo …</div>`;
  if(d){
   const text=[d.intro,...(d.text||[])].filter(Boolean);
   if(text.length)h+=`<section class="pd-sec"><h3>Beskrivelse</h3>${text.map(t=>`<p>${esc(t)}</p>`).join('')}</section>`;
   const vars=(d.variants||[]).filter(x=>x.url);
   if(vars.length>1)h+=`<section class="pd-sec"><h3>Størrelser</h3><div class="pd-vars">${vars.map(x=>{const cur=(x.nrf&&x.nrf===d.nrf)||x.name===d.name;return `<button type="button" class="pd-var" data-pd="variant" data-url="${esc(x.url)}" data-nrf="${esc(x.nrf)}" data-name="${esc(x.name)}" aria-pressed="${cur}">${esc(x.name)}</button>`;}).join('')}</div></section>`;
   if(d.tech&&d.tech.length)h+=`<section class="pd-sec"><h3>Tekniske data</h3>${rows(d.tech)}</section>`;
   const info=(d.info||[]).concat(d.maker&&!(d.info||[]).some(a=>a.value===d.maker)?[{name:'Produsent',value:d.maker}]:[]);
   if(info.length)h+=`<section class="pd-sec"><h3>Produktinfo</h3>${rows(info)}</section>`;
   if(d.packaging&&d.packaging.length)h+=`<section class="pd-sec"><h3>Pakning</h3>${rows(d.packaging.map(p=>{const m=p.match(/^(\d+) (\S+) per (\S+)$/);return m?{name:'1 '+(UNIT[m[3]]||m[3]),value:m[1]+' '+m[2]}:{name:'Pakning',value:p};}))}</section>`;
   if(d.documents&&d.documents.length)h+=`<section class="pd-sec"><h3>Dokumenter</h3><ul class="pd-docs">${d.documents.map(x=>`<li><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${icon('pdoc')}<span>${esc(x.name)}</span>${icon('external')}</a></li>`).join('')}</ul></section>`;
  }else if(state!=='loading'&&Array.isArray(item.attributes)&&item.attributes.length){
   h+=`<section class="pd-sec"><h3>Tekniske data</h3>${rows(item.attributes.filter(a=>a&&a.name&&a.value).map(a=>({name:a.name,value:a.value+(a.unit?' '+a.unit:'')})))}</section>`;
  }
  if(state==='error')h+=`<p class="pd-loading">Fikk ikke hentet mer om varen nå.</p>`;
  h+=similarHTML(v);
  if(item.url)h+=`<a class="pd-out" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">Åpne hos ${esc(shop)} ${icon('external')}</a>`;
  return h+`</div>`;
 }
 function paint(item,d,state){const s=sheet();const sc=s.querySelector('.pd-scroll');const top=sc?sc.scrollTop:0;s.innerHTML=bodyHTML(item,d,state);if(state!=='loading'&&d){const n=s.querySelector('.pd-scroll');if(n)n.scrollTop=top;}}
 async function show(item,push=true){
  if(!item)return;
  if(push)PD.stack.push(item);
  const s=sheet();PD.ctrl?.abort();const ctrl=PD.ctrl=new AbortController();
  const can=P&&P.canLoad(item)&&!standalone;
  paint(item,null,can?'loading':'');
  if(!s.open){s.showModal();document.documentElement.classList.add('pd-lock');}
  s.querySelector('.pd-scroll')?.scrollTo(0,0);
  if(!can)return;
  try{const d=await P.load(item,ctrl.signal);if(ctrl.signal.aborted)return;paint(item,d,d?'':'error');}
  catch(e){if(e.name!=='AbortError'&&!ctrl.signal.aborted)paint(item,null,'error');}
 }
 document.addEventListener('click',e=>{
  const t=e.target.closest&&e.target.closest('[data-pd]');
  if(t&&t.closest('#pd-sheet')){
   e.preventDefault();const a=t.dataset.pd;
   if(a==='close')closeSheet();
   else if(a==='back'){PD.stack.pop();show(PD.stack[PD.stack.length-1],false);}
   else if(a==='variant'){if(t.getAttribute('aria-pressed')==='true')return;const cur=PD.stack[PD.stack.length-1];show({source:cur.source,kilde:cur.kilde,url:t.dataset.url,nrf:t.dataset.nrf||'',navn:t.dataset.name,key:cur.source+':'+(t.dataset.nrf||t.dataset.url)});}
   return;
  }
  /* I resultatlista: navnet, bildet og «Produktinfo» åpner produktsiden */
  const hit=e.target.closest&&e.target.closest('#remote .product-name, #remote .product-link, #remote .product-photo, #remote .product-img');
  if(hit){const li=hit.closest('[data-key],[data-product-key]');const key=li&&(li.dataset.key||li.dataset.productKey);const it=key&&record(key);if(it){e.preventDefault();e.stopPropagation();show(it);}}
 },true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#pd-sheet')?.open){e.preventDefault();closeSheet();}});
 const actionsBeforePD=enhancedAction;
 enhancedAction=function(act,b){
  if(act==='product-open'){const it=record(b.dataset.key)||(globalThis.__rkBank&&globalThis.__rkBank.get(b.dataset.key));if(it)show(it);return true;}
  const r=actionsBeforePD(act,b);
  if((act==='catalog-add'||act==='catalog-save')&&b.closest&&b.closest('#pd-sheet')){
   const s=b.closest('#pd-sheet .pd-actions');if(s&&act==='catalog-save')b.textContent='Lagret';
  }
  return r;
 };
 globalThis.RorkassaProduktside={open:show,close:closeSheet};
}

/* ---------- Versjon 9.9.47: full bredde – bokser som fyller bredden går helt ut til skjermkanten ---------- */
{
 const SEL='.card,.library-card,.catalog-filters,.hy-card,.asm-stage-card,.spor-row,.storage-row,.bank-line,.example-list,.result,.formula,.time-day,.backup-preview,.jobcard,.remote-item,details.card,.ct-card,.live-hits,.settings-col>section,.search,.fag,.catalog-intro,.search-empty,.seg,.item,.needs-product-check,.hy-views,.hy-fig';
 let raf=0;
 function mark(reset){
  raf=0;const v=$('#view');if(!v)return;
  const cs=getComputedStyle(v),inner=v.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);
  if(reset)for(const el of v.querySelectorAll('.bleed'))el.classList.remove('bleed');
  for(const el of v.querySelectorAll(SEL)){
   if(el.classList.contains('bleed')||el.closest('.bleed')||!el.offsetParent)continue;
   const w=el.getBoundingClientRect().width;
   if(w>=inner-2)el.classList.add('bleed');
  }
 }
 const later=(reset)=>{if(reset){cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>mark(true));}else if(!raf)raf=requestAnimationFrame(()=>mark(false));};
 const mo=new MutationObserver(()=>later(false));
 const start=()=>{const v=$('#view');if(v){mo.observe(v,{childList:true,subtree:true});later(true);}};
 start();
 let rt=0;window.addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>later(true),120);});
}

globalThis.__rkSafe={productHTML,progressHTML,visibleItems,variantsHTML};
/* ---------- 9.9.53: Katalogkort – store bildekort, tydelig nummer, deltype-knapper med antall ---------- */
if(!I.filter)I.filter='<path d="M4 6h16M7 12h10M10 18h4"/>';
{
 const KINDS=[
  ['t-ror','T-rør',/\bt-rør|t-stykke|grenrør|\bt-kobling/],
  ['bend','Bend',/bend|albue|vinkel|bøy/],
  ['overgang','Overganger',/overgang|reduks|redusering/],
  ['ventil','Ventiler',/ventil|stengekran|\bkran\b/],
  ['batteri','Batterier',/batteri|blander/],
  ['kobling','Koblinger',/kobling|union|klemring|press-?kobling|kopling/],
  ['muffe','Muffer',/muffe|hylse/],
  ['nippel','Nipler',/nippel/],
  ['plugg','Plugger og lokk',/plugg|propp|lokk|kappe/],
  ['pakning','Pakninger',/pakning|o-ring|tetning/],
  ['feste','Feste',/klammer|holder|braket|brakett|skinne|feste|oppheng|konsoll/],
  ['sluk','Sluk',/sluk/],
  ['pumpe','Pumper',/pumpe/],
  ['isolasjon','Isolasjon',/isolasjon|rørskål/],
  ['ror','Rør',/rør\b|rør,|\brør/],
 ];
 const kindOf=v=>{if(v.__kind!==undefined)return v.__kind;const n=String(v.navn||'').toLowerCase();let k='annet';for(const [id,,re] of KINDS)if(re.test(n)){k=id;break;}try{Object.defineProperty(v,'__kind',{value:k,enumerable:false,configurable:true});}catch(e){}return k;};
 const K={pick:'',q:null};
 globalThis.__rkKind={of:kindOf,label:id=>(KINDS.find(k=>k[0]===id)||[0,'Annet'])[1]};
 const sync=()=>{if(K.q!==Fed.query){K.q=Fed.query;K.pick='';}};
 const visBeforeKind=visibleItems;
 visibleItems=function(){const all=visBeforeKind.apply(this,arguments);sync();return K.pick?all.filter(v=>kindOf(v)===K.pick):all;};
 const progBeforeKind=progressHTML;
 progressHTML=function(){
  sync();
  let html=progBeforeKind.apply(this,arguments);
  const all=visBeforeKind(),loading=isLoading(),shown=K.pick?all.filter(v=>kindOf(v)===K.pick).length:all.length;
  const sorted=FF.sort&&FF.sort!=='relevance'?({name:'navn',supplier:'leverandør',brand:'merke',nrf:'NRF'}[FF.sort]||''):'relevans';
  const sub=loading?(all.length?'Henter flere …':'Henter treff …'):Fed.paused?'Hentingen er stoppet':(all.length?'Sortert etter '+sorted:'');
  html=html.replace(/<div class="catalog-progress"><div><h2>[^<]*<\/h2><p>[^<]*<\/p><\/div>/,`<div class="catalog-progress kk-head"><div><h2>${all.length?fmtA(shown)+(shown===1?' del':' deler'):'Søkeresultater'}</h2>${sub?`<p>${esc(sub)}</p>`:''}</div><div class="kk-head-btns"><button class="btn sm kk-filter" type="button" data-kk="filter">${icon('filter')||''}<span>Filter</span>${activeFilterCount()?`<b>${activeFilterCount()}</b>`:''}</button>`);
  html=html.replace(/(<button class="btn sm" data-act="(?:pause-search|resume-search|refresh-catalog)">[^<]*<\/button>)<\/div>/,'$1</div></div>');
  const counts=new Map();for(const v of all){const k=kindOf(v);counts.set(k,(counts.get(k)||0)+1);}
  const kinds=[...KINDS.map(([id,label])=>[id,label]),['annet','Annet']].filter(([id])=>counts.get(id)).sort((a,b)=>counts.get(b[0])-counts.get(a[0]));
  if(K.pick&&!counts.get(K.pick))K.pick='';
  const row=kinds.length>1?`<div class="kk-kinds" role="group" aria-label="Deltyper"><button type="button" class="kk-kind" data-kk="kind" data-v="" aria-pressed="${!K.pick}">Alle<span>${fmtA(all.length)}</span></button>${kinds.map(([id,label])=>`<button type="button" class="kk-kind" data-kk="kind" data-v="${id}" aria-pressed="${K.pick===id}">${esc(label)}<span>${fmtA(counts.get(id))}</span></button>`).join('')}</div>`:'';
  return html+row;
 };
 document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('[data-kk]');if(!b)return;
  if(b.dataset.kk==='kind'){
   const v=b.dataset.v||'';K.pick=K.pick===v?'':v;
   if(typeof FastUI==='object'&&FastUI){FastUI.limit=80;FastUI.items=null;}
   paintRemote(true);
   const head=document.getElementById('catalog-progress');
   if(head){const y=head.getBoundingClientRect().top+scrollY-90;if(scrollY>y)scrollTo({top:y,behavior:'smooth'});}
   requestAnimationFrame(()=>{const n=document.querySelector(`.kk-kind[data-v="${CSS.escape(K.pick)}"]`);if(n)n.scrollIntoView({block:'nearest',inline:'center'});});
   return;
  }
  if(b.dataset.kk==='filter'){
   const box=document.querySelector('.catalog-filters');if(!box)return;
   const open=!document.documentElement.classList.contains('rk-filt-open');
   document.documentElement.classList.toggle('rk-filt-open',open);b.setAttribute('aria-expanded',String(open));
   if(!open)return;
   const tg=box.querySelector('[data-filters-toggle]');if(tg&&tg.getAttribute('aria-expanded')!=='true')tg.click();
   box.scrollIntoView({behavior:'smooth',block:'start'});
  }
 });
}

/* ---------- 9.9.54: Tydelig NRF-nummer, knapper med tekst og smartere søk mot grossistene ---------- */
/* 9.9.63: lagerstatus på en linje. Vises bare når grossisten faktisk har gitt oss svar. */
function stockLineHTML(v,cls){
 try{
  const st=v&&v.stock;if(!st||!st.state)return '';
  let t='',k=st.state;
  if(k==='in')t=st.count?`<b>${esc(st.count)}</b> på lager`:'På lager';
  else if(k==='ext')t='På lager hos leverandør';
  else if(k==='out'){t='Ikke på lager';if(st.back){const d=new Date(st.back);if(!isNaN(d))t+=` – ventes ${d.getDate()}.${d.getMonth()+1}.`;}}
  else return '';
  return `<p class="stock-line s-${k}${cls?' '+cls:''}"><i aria-hidden="true"></i><span>${t}</span></p>`;
 }catch(e){return '';}
}
/* 9.9.61: bilde i riktig størrelse (mindre fil = raskere) */
function imgAt(u,w){try{const f=globalThis.RorkassaCatalogue&&globalThis.RorkassaCatalogue.imageSized;return u&&f?f(u,w):u;}catch(e){return u;}}
/* 9.9.59: hvilken grossist en vare kommer fra (fast nøkkel → egen farge) */
function srcKeyOf(x){try{if(!x)return '';const s=String(x.source||'').toLowerCase();if(s==='heidenreich'||s==='dahl'||s==='ahlsell')return s;const k=String(x.kilde||'').toLowerCase();if(k.includes('heidenreich'))return 'heidenreich';if(k.includes('dahl'))return 'dahl';if(k.includes('ahlsell'))return 'ahlsell';return '';}catch(e){return '';}}
function srcNameOf(x){const k=srcKeyOf(x);return k==='dahl'?'Brødrene Dahl':k==='ahlsell'?'Ahlsell':k==='heidenreich'?'Heidenreich':String((x&&x.kilde)||'');}
function nrfTagInner(nrf){return `<span class="nt-l">NRF</span><span class="nt-n">${esc(nrf)}</span><span class="nt-c">${icon('copy')}<i>Kopier</i></span>`;}
{
 const NRF_RE=/<button class="nrf" data-act="copy-nrf" data-v="([^"]+)" aria-label="[^"]*">NRF [^<]*(?:<svg[\s\S]*?<\/svg>)?<\/button>/g;
 const tag=(m,v)=>`<button class="nrf nrf-tag" data-act="copy-nrf" data-v="${v}" aria-label="NRF-nummer ${v}. Trykk for å kopiere.">${nrfTagInner(v.replace(/&amp;/g,'&'))}</button>`;
 const prodBeforeNrf=productHTML;
 productHTML=function(v){
  return prodBeforeNrf.apply(this,arguments).replace(NRF_RE,tag)
   .replace(/(data-act="catalog-add" data-key="[^"]*">)\+ Jobb<\/button>/,'$1+ Legg i jobb</button>')
   .replace(/(<button class="icon-only" data-act="catalog-save"[^>]*aria-label="(Lagret|Lagre)[^"]*"[^>]*>)(<svg[\s\S]*?<\/svg>)<\/button>/,(m,open,state,svg)=>`${open}${svg}<span class="kk-lbl">${state==='Lagret'?'Lagret':'Lagre'}</span></button>`);
 };
 const varBeforeNrf=variantsHTML;
 variantsHTML=function(){return varBeforeNrf.apply(this,arguments).replace(NRF_RE,tag);};
 /* «Kopiert» rett på knappen, så du ser at det gikk */
 document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('.nrf-tag');if(!b)return;
  setTimeout(()=>{const i=b.querySelector('.nt-c i');if(!i)return;b.classList.add('is-copied');i.textContent='Kopiert';clearTimeout(b._kt);b._kt=setTimeout(()=>{b.classList.remove('is-copied');i.textContent='Kopier';},2200);},0);
 },true);
 /* Søket til grossistene bruker ordene de selv bruker (albue → bend). Det du skrev, står urørt. */
 if(Catalogue&&typeof Catalogue.searchAll==='function'&&!Catalogue.__rkSupplierWords){
  const sa=Catalogue.searchAll;
  Catalogue.searchAll=function(src,q,...rest){const Sk=globalThis.RorkassaSok;const q2=Sk&&Sk.supplierQuery?Sk.supplierQuery(q):q;return sa.call(this,src,q2,...rest);};
  Catalogue.__rkSupplierWords=true;
 }
 /* Søkefeltet forklarer seg selv */
 const fixPlaceholder=()=>{const q=document.getElementById('q');if(q&&q.placeholder!=='F.eks. kobberrør 22 mm'){q.placeholder='F.eks. kobberrør 22 mm';}};
 fixPlaceholder();new MutationObserver(fixPlaceholder).observe(document.getElementById('view')||document.body,{childList:true,subtree:true});
}

/* ---------- 9.9.55: Størrelse og mengde tydelig, «Hvilken mener du?», like og lignende deler, valgfri visning ---------- */
const INCH_DN={'1/8':6,'1/4':8,'3/8':10,'1/2':15,'3/4':20,'1':25,'1 1/4':32,'5/4':32,'1 1/2':40,'6/4':40,'2':50,'2 1/2':65,'3':80,'4':100,'5':125,'6':150};
const DN_INCH={6:'1/8',8:'1/4',10:'3/8',15:'1/2',20:'3/4',25:'1',32:'1 1/4',40:'1 1/2',50:'2',65:'2 1/2',80:'3',100:'4',125:'5',150:'6'};
const MM_INCH={12:'3/8',15:'1/2',18:'1/2',22:'3/4',28:'1',35:'1 1/4',42:'1 1/2',54:'2'};
const UNIT_TXT={stk:'stk',m:'meter',pk:'pakke',sett:'sett',rull:'rull',l:'liter',kg:'kg',t:'time'};
/* Leser størrelse, lengde, vinkel, volum og hva du får per kjøp ut av produktnavnet */
function partFacts(v){
 if(v&&v.__facts)return v.__facts;
 const n=String(v&&v.navn||'').replace(/,(\d)/g,'.$1'),low=n.toLowerCase(),out=[];
 const num=x=>String(x).replace('.',',');
 const dims=n.match(/\b\d+(?:\.\d+)?(?:\s*[x×*]\s*\d+(?:\.\d+)?)*\s*mm\b/i);
 const inch=n.match(/(?:^|[\s(x×\-])((?:\d\s)?\d\/\d|\d{1,2}(?:\s\d\/\d)?)\s*(?:"|”|''|tommer\b|tomme\b|tom\b)/i);
 const dn=n.match(/\bDN\s?(\d{1,3})\b/i);
 let inchTxt='';
 if(dims){const t=dims[0].replace(/\s*[x×*]\s*/g,' × ').replace(/\s*mm$/i,' mm');out.push({k:'dim',l:'Størrelse',v:num(t)});}
 if(inch){inchTxt=inch[1].replace(/\s+/g,' ');const d=INCH_DN[inchTxt];out.push({k:'inch',l:'Tomme',v:inchTxt+'"'+(d?' · DN'+d:'')});}
 else if(dn){const i=DN_INCH[+dn[1]];out.push({k:'inch',l:'Dimensjon',v:'DN'+dn[1]+(i?' · '+i+'"':'')});}
 else if(dims&&!/avløp|avlop|\bpp\b|\bpe\b|\bpvc\b|pex|plast|kompositt|alupex|sml|drens|grunn|isolasjon/.test(low)){const first=parseFloat(dims[0]);const i=MM_INCH[first];if(i&&/kobber|press|klem|lodd/.test(low))out.push({k:'inch',l:'Tilsvarer ca.',v:i+'"'});}
 const len=n.match(/\b(\d+(?:\.\d+)?)\s*(?:m|meter|mtr)\b(?!m)/i);
 if(len&&!/\bm\d/i.test(len[0]))out.push({k:'len',l:'Lengde',v:num(len[1])+' m'});
 const ang=n.match(/\b(\d{1,3})\s*(?:°|grader|gr\.)/i);if(ang)out.push({k:'ang',l:'Vinkel',v:ang[1]+'°'});
 const lit=n.match(/\b(\d{2,4})\s*(?:l|liter)\b/i);if(lit)out.push({k:'vol',l:'Volum',v:lit[1]+' liter'});
 const pn=n.match(/\bPN\s?(\d{1,3})\b/i);if(pn)out.push({k:'pn',l:'Trykklasse',v:'PN'+pn[1]});
 const pack=n.match(/\b(\d{1,4})\s*(?:stk|pk|pakk|pcs|st)\b\.?(?!\s*\/)/i);
 const unit=String(v&&v.enhet||'').toLowerCase();
 let buy='';
 if(pack&&+pack[1]>1)buy='Pakke med '+pack[1]+' stk';
 else if(unit==='m')buy='Selges per meter';
 else if(len&&(unit==='stk'||!unit)&&/rør|ror|slange|stang|skinne|kabel/.test(low))buy='1 stk = '+num(len[1])+' m';
 else if(unit&&UNIT_TXT[unit])buy='Selges per '+UNIT_TXT[unit];
 if(buy)out.push({k:'buy',l:'Du får',v:buy});
 try{Object.defineProperty(v,'__facts',{value:out,enumerable:false,configurable:true});}catch(e){}
 return out;
}
globalThis.RorkassaFacts={get:v=>partFacts(v),html:(v,cls)=>partFactsHTML(v,cls)};
function partFactsHTML(v,cls){const f=partFacts(v);return f.length?`<dl class="pfacts ${cls||''}">${f.map(x=>`<div class="pf pf-${x.k}"><dt>${esc(x.l)}</dt><dd>${esc(x.v)}</dd></div>`).join('')}</dl>`:'';}
const MATS=[['rustfri','Rustfritt stål',/rustfri|inox|syrefast|aisi|\b316l?\b|\b304\b/],['galv','Galvanisert stål',/galv|forsinket/],['pp','PP-plast',/\bpp\b|polypropylen/],['pex','PEX',/\bpex|pe-x/],['komposit','Komposittrør',/kompositt|alupex|multilayer|\bmlc\b/],['pe','PE-plast',/\bpe\b|pe100|pe80|polyetylen/],['pvc','PVC',/\bpvc\b/],['kobber','Kobber',/kobber|\bcu\b/],['messing','Messing',/messing|\bms\b|\bdzr\b|avsinkingsfri/],['rodgods','Rødgods / bronse',/rødgods|bronse|\brg\b/],['stopejern','Støpejern',/støpejern|\bsml\b|\bsmu\b/],['sort','Sort stål',/\bsort\b|svart|sortrør|\bstål\b|stålrør/],['plast','Plast',/plast|\babs\b/]];
const SYSS=[['press','Press',/press/],['klem','Klemring',/klem/],['lodd','Lodd',/lodd|kapillar/],['stikk','Stikk / push',/stikk|push|instikk|sharkbite/],['sveis','Sveis',/sveis/],['gjenget','Gjenget',/gjeng|\bi\.?g\.?\b|\bu\.?g\.?\b|\bbsp|\d\/\d\s*(?:"|”)|\d\s*(?:"|”)/],['muffe','Muffeskjøt',/muffe(?!.*gjeng)|spissende/]];
const pickOf=(list,v,prop)=>{if(v[prop]!==undefined)return v[prop];const n=String(v.navn||'').toLowerCase();let k='';for(const [id,,re] of list)if(re.test(n)){k=id;break;}try{Object.defineProperty(v,prop,{value:k,enumerable:false,configurable:true});}catch(e){}return k;};
const matOf=v=>pickOf(MATS,v,'__mat'),sysOf=v=>pickOf(SYSS,v,'__sys');
/* Samme NRF hos flere grossister = samme del */
const SameNRF={size:-1,map:new Map()};
function sameNrfMap(){
 const all=[...Fed.items.values()];if(SameNRF.size===all.length)return SameNRF.map;
 const m=new Map();for(const v of all){if(!v.nrf)continue;let a=m.get(v.nrf);if(!a)m.set(v.nrf,a=[]);a.push(v);}
 SameNRF.size=all.length;SameNRF.map=m;return m;
}
function similarHTML(v){
 const kindF=globalThis.__rkKind;if(!kindF)return '';
 const pool=new Map();for(const x of Fed.items.values())pool.set(x.key,x);if(globalThis.__rkBank)for(const [k,x] of globalThis.__rkBank)if(!pool.has(k))pool.set(k,x);
 const kind=kindF.of(v),mat=matOf(v),dimOf=x=>{const f=partFacts(x);const d=f.find(y=>y.k==='dim'||y.k==='inch');return d?d.v.split(' ')[0]:'';},dim=dimOf(v);
 const sc=[];
 for(const x of pool.values()){
  if(!x||x.key===v.key||!x.navn)continue;
  let s=0;
  if(v.nrf&&x.nrf===v.nrf)s=100;
  else{if(kindF.of(x)!==kind||kind==='annet')continue;s=20;if(dim&&dimOf(x)===dim)s+=30;else if(dim)s-=8;if(mat&&matOf(x)===mat)s+=10;if(sysOf(x)&&sysOf(x)===sysOf(v))s+=6;}
  sc.push([s,x]);
 }
 sc.sort((a,b)=>b[0]-a[0]);const top=sc.slice(0,8);if(!top.length)return '';
 const thumb=x=>{const u=String(x.image||'');return /^https:\/\//.test(u)?`<img src="${esc(u)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`:icon('box');};
 return `<section class="pd-sec pd-sim-sec"><h3>Samme og lignende deler</h3><ul class="pd-sim">${top.map(([s,x])=>`<li${s>=100?' class="is-same"':''}><span class="pd-sim-img">${thumb(x)}</span><div class="pd-sim-main">${s>=100?'<p class="pd-sim-tag">Samme del – annen grossist</p>':''}<button type="button" class="pd-sim-name" data-act="product-open" data-key="${esc(x.key)}">${esc(x.navn)}</button>${partFactsHTML(x,'mini')}<div class="pd-sim-row">${x.nrf?`<button class="nrf-tag" data-act="copy-nrf" data-v="${esc(x.nrf)}" aria-label="NRF-nummer ${esc(x.nrf)}. Trykk for å kopiere.">${nrfTagInner(x.nrf)}</button>`:''}<span class="pd-sim-src">${esc(x.kilde||'')}</span></div></div>${Fed.items.has(x.key)?`<button type="button" class="btn sm primary" data-act="catalog-add" data-key="${esc(x.key)}">+ Jobb</button>`:''}</li>`).join('')}</ul></section>`;
}
{
 /* Kortet: fakta om størrelse og mengde + «samme del hos» */
 const prodBeforeFacts=productHTML;
 productHTML=function(v){
  let h=prodBeforeFacts.apply(this,arguments);
  const facts=partFactsHTML(v,'card');
  if(facts)h=h.replace('</span><div class="remote-meta">','</span>'+facts+'<div class="remote-meta">');
  if(v.nrf){const same=(sameNrfMap().get(v.nrf)||[]).filter(x=>x.source!==v.source);if(same.length){const names=[...new Set(same.map(x=>x.kilde))];h=h.replace('<div class="remote-meta">',`<p class="kk-same">${icon('check')}<span>Samme del finnes også hos <b>${esc(names.join(', '))}</b></span></p><div class="remote-meta">`);}}
  return h;
 };
 /* «Hvilken muffe mener du?» – materiale og koblingstype */
 const Q={mat:'',sys:'',q:null};
 const syncQ=()=>{if(Q.q!==Fed.query){Q.q=Fed.query;Q.mat='';Q.sys='';}};
 const visBeforeQ=visibleItems;
 visibleItems=function(){const all=visBeforeQ.apply(this,arguments);syncQ();if(!Q.mat&&!Q.sys)return all;return all.filter(v=>(!Q.mat||matOf(v)===Q.mat)&&(!Q.sys||sysOf(v)===Q.sys));};
 const VIEW_KEY='rorkassa.kortvisning.v1';
 const view=()=>{try{return localStorage.getItem(VIEW_KEY)||'stor';}catch(e){return 'stor';}};
 document.documentElement.dataset.kortvisning=view();
 const progBeforeQ=progressHTML;
 progressHTML=function(){
  syncQ();
  let html=progBeforeQ.apply(this,arguments);
  const base=visBeforeQ();
  const cnt=(list,fn)=>{const m=new Map();for(const v of list){const k=fn(v);if(k)m.set(k,(m.get(k)||0)+1);}return m;};
  const mats=cnt(base.filter(v=>!Q.sys||sysOf(v)===Q.sys),matOf),syss=cnt(base.filter(v=>!Q.mat||matOf(v)===Q.mat),sysOf);
  if(Q.mat&&!mats.get(Q.mat))Q.mat='';if(Q.sys&&!syss.get(Q.sys))Q.sys='';
  const chips=(list,m,cur,act)=>list.filter(([id])=>m.get(id)).sort((a,b)=>m.get(b[0])-m.get(a[0])).map(([id,label])=>`<button type="button" class="kk-kind" data-kk="${act}" data-v="${id}" aria-pressed="${cur===id}">${esc(label)}<span>${fmtA(m.get(id))}</span></button>`).join('');
  const needMat=mats.size>1||Q.mat,needSys=syss.size>1||Q.sys;
  const word=(String(Fed.query||'').toLowerCase().split(/\s+/).find(w=>w.length>2&&!/\d/.test(w))||'del');
  const ask=(needMat||needSys)&&base.length>1?`<section class="kk-ask" aria-label="Hva mener du?"><h3>Hvilken ${esc(word)} mener du?</h3>${needMat?`<p class="kk-ask-l">Materiale</p><div class="kk-kinds">${chips(MATS,mats,Q.mat,'mat')}</div>`:''}${needSys?`<p class="kk-ask-l">Kobling</p><div class="kk-kinds">${chips(SYSS,syss,Q.sys,'sys')}</div>`:''}${Q.mat||Q.sys?'<button type="button" class="btn sm kk-ask-all" data-kk="ask-all">Vis alle igjen</button>':''}</section>`:'';
  const v=view();
  const viewBtns=`<div class="kk-view" role="group" aria-label="Visning"><span class="kk-view-l">Visning</span>${[['stor','Store kort','<rect x="4" y="4" width="16" height="16"/>'],['rutenett','Rutenett','<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/>'],['liste','Liste','<path d="M9 6h11M9 12h11M9 18h11"/><rect x="3.5" y="4.5" width="3" height="3"/><rect x="3.5" y="10.5" width="3" height="3"/><rect x="3.5" y="16.5" width="3" height="3"/>']].map(([id,label,svg])=>`<button type="button" data-kk="view" data-v="${id}" aria-pressed="${v===id}"><svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">${svg}</svg><span>${label}</span></button>`).join('')}</div>`;
  return html+ask+(base.length?viewBtns:'');
 };
 document.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('[data-kk]');if(!b)return;const a=b.dataset.kk;
  if(a==='view'){const v=b.dataset.v;try{localStorage.setItem(VIEW_KEY,v);}catch(err){}document.documentElement.dataset.kortvisning=v;document.querySelectorAll('[data-kk="view"]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.v===v)));return;}
  if(a!=='mat'&&a!=='sys'&&a!=='ask-all')return;
  if(a==='ask-all'){Q.mat='';Q.sys='';}else{const v=b.dataset.v||'';Q[a]=Q[a]===v?'':v;}
  if(typeof FastUI==='object'&&FastUI){FastUI.limit=80;FastUI.items=null;}
  paintRemote(true);
  const head=document.getElementById('catalog-products');if(head){const y=head.getBoundingClientRect().top+scrollY-140;if(a!=='ask-all'&&Math.abs(scrollY-y)>40)scrollTo({top:Math.max(0,y),behavior:'smooth'});}
 });
}

/* ---------- 9.9.56: Ingen feil skal synes, navnet først, tydelig søkeboks ---------- */
{
 /* Går noe galt i våre tillegg, vises kortet/listen slik det var før – brukeren merker ingenting */
 const SAFE=globalThis.__rkSafe||{};
 const quiet=e=>{try{console.warn('[Rørkassa] håndtert feil:',e);}catch(x){}};
 for(const name of ['productHTML','progressHTML','visibleItems','variantsHTML']){
  const cur={productHTML,progressHTML,visibleItems,variantsHTML}[name],safe=SAFE[name];if(!cur||!safe||cur===safe)continue;
  const g=function(){try{return cur.apply(this,arguments);}catch(e){quiet(e);try{return safe.apply(this,arguments);}catch(e2){quiet(e2);return name==='visibleItems'?[]:'';}}};
  if(name==='productHTML')productHTML=g;else if(name==='progressHTML')progressHTML=g;else if(name==='visibleItems')visibleItems=g;else variantsHTML=g;
 }
 window.addEventListener('error',e=>{quiet(e.error||e.message);},true);
 window.addEventListener('unhandledrejection',e=>{quiet(e.reason);e.preventDefault();});
 /* Søkeboksen: tydelig merket. Etter et søk markeres ordet når du trykker i feltet, så du bare skriver det neste. */
 const label=()=>{const q=$('#q');if(!q)return;const w=q.closest('.search');if(!w||w.previousElementSibling&&w.previousElementSibling.classList.contains('q-label'))return;const l=document.createElement('label');l.className='q-label';l.htmlFor='q';l.innerHTML=icon('search')+'<span>Søk etter deler her</span>';w.before(l);};
 const renderBeforeLabel=render;
 render=function(){const r=renderBeforeLabel.apply(this,arguments);try{label();}catch(e){quiet(e);}return r;};
 try{label();}catch(e){}
 let searched=false;
 document.addEventListener('keydown',e=>{if(e.target&&e.target.id==='q'&&e.key==='Enter')searched=true;},true);
 document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('.search-submit,[data-act="live-all"]'))searched=true;},true);
 document.addEventListener('input',e=>{if(e.target&&e.target.id==='q')searched=false;},true);
 document.addEventListener('focusin',e=>{const q=e.target;if(!q||q.id!=='q'||!searched||!q.value)return;setTimeout(()=>{try{q.select();}catch(err){}},0);searched=false;});
}

/* 9.9.59: Hver vare viser tydelig hvilken grossist den kommer fra (egen farge per grossist)
   og hvilket merke/produsent den er. Merket følger med inn i jobben og Bestilling. */
(function(){
 try{
  const before=productHTML;
  productHTML=function(v){
   const html=before.apply(this,arguments);
   try{const sk=srcKeyOf(v);if(!sk)return html;
    let out=html.replace('<li class="remote-item catalogue-product"',`<li data-gr="${sk}" class="remote-item catalogue-product"`);
    const sl=stockLineHTML(v);if(sl&&out.includes('<div class="remote-meta">'))out=out.replace('<div class="remote-meta">',sl+'<div class="remote-meta">');
    out=out.replace(/(<span class="supplier-label supplier-[a-z]+">)([\s\S]*?)(<\/span>)/,(m,a,inner,c)=>a+inner.replace(/>[^<>]*$/,'>'+esc(srcNameOf(v))).replace(/^[^<>]+$/,esc(srcNameOf(v)))+c);
    return out;}catch(e){return html;}
  };
  const addBefore=addToJob;
  addToJob=function(j,v){
   const r=addBefore.apply(this,arguments);
   try{if(v&&v.brand){const line=j.lines.find(l=>(v.nrf&&l.nrf===v.nrf)||(!v.nrf&&l.navn&&String(l.navn).startsWith(String(v.navn||''))&&!l.nrf));if(line&&!line.brand){line.brand=String(v.brand).slice(0,100);save(j.id);}}}catch(e){}
   return r;
  };
 }catch(e){}
})();

/* 9.9.61: Bildene du ser først, hentes først. De øverste kortene lastes med en gang (høy prioritet),
   resten mens du blar. Små bilder i hurtiglista og Bestilling. */
(function(){
 try{
  const boost=()=>{try{
   const imgs=document.querySelectorAll('#catalog-products > li img[data-photo-key]');
   for(let i=0;i<imgs.length;i++){const im=imgs[i];
    if(i<4){if(im.loading!=='eager')im.loading='eager';if(im.getAttribute('fetchpriority')!=='high')im.setAttribute('fetchpriority','high');}
    else if(i<10){if(im.loading!=='eager')im.loading='eager';}
   }
  }catch(e){}};
  const before=paintRemote;
  paintRemote=function(){const r=before.apply(this,arguments);boost();return r;};
  globalThis.__rkImgBoost=boost;
 }catch(e){}
})();

/* 9.9.63: Lager hos Brødrene Dahl hentes samlet for varene du ser, og legges på kortene når svaret kommer.
   Feiler det, vises bare ingenting – aldri en feilmelding. */
(function(){
 try{
  const asked=new Map(),facts=new Map();let busy=false,again=false,timer=0;
  /* 9.9.65: lagerlinjen settes rett inn i kortet som allerede står der – listen tegnes ikke på nytt,
     så et trykk på et kort i samme øyeblikk aldri går tapt. */
  function place(v){
   try{
    const sel='#catalog-products > li[data-product-key="'+(window.CSS&&CSS.escape?CSS.escape(v.key):String(v.key).replace(/"/g,'\\"'))+'"]';
    const li=document.querySelector(sel);if(!li||li.querySelector('.stock-line'))return;
    const m=li.querySelector('.remote-meta');const h=stockLineHTML(v);if(m&&h)m.insertAdjacentHTML('beforebegin',h);
   }catch(e){}
  }
  async function pull(){
   if(busy){again=true;return;}
   const C=globalThis.RorkassaCatalogue;if(!C||!C.dahlStock)return;
   const now=Date.now(),want=[];let reused=0;
   for(const li of document.querySelectorAll('#catalog-products > li[data-gr="dahl"][data-product-key]')){
    const v=record(li.dataset.productKey);if(!v||!v.stockCtx||v.stock)continue;
    const mem=facts.get(v.key);if(mem&&now-mem.at<300000){v.stock=mem.f;try{rowMemo.delete(v);}catch(e){}place(v);reused++;continue;}
    const at=asked.get(v.key);if(at&&now-at<300000)continue;
    want.push(v);if(want.length>=30)break;
   }
   if(!want.length)return;
   busy=true;if(asked.size>3000)asked.clear();if(facts.size>3000)facts.clear();want.forEach(v=>asked.set(v.key,now));
   try{
    const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),9000);
    const got=await C.dahlStock(want,ctl.signal);clearTimeout(t);
    let n=0;for(const v of want){const f=got.get(v.key);if(f){v.stock=f;try{rowMemo.delete(v);}catch(e){}facts.set(v.key,{f,at:Date.now()});place(v);n++;}}
   }catch(e){}
   finally{busy=false;if(again){again=false;schedule();}}
  }
  function schedule(){clearTimeout(timer);timer=setTimeout(pull,250);}
  const before=paintRemote;
  paintRemote=function(){const r=before.apply(this,arguments);try{schedule();}catch(e){}return r;};
 }catch(e){}
})();

/* Husk hvor du var sist: hvis ingen side er valgt i URL-en, åpne den du forlot. */
try{
 const u=lsRead(LSUI)||{};
 if(!location.hash && u.view && VIEWS.includes(u.view) && u.view!=='sok'){location.hash=u.view;}
 if(u.editId && S.jobs[u.editId]) S.editId=u.editId;
}catch(e){}
fromHash();
applyTheme(S.theme,false);
const initialQuery=new URL(location.href).searchParams.get('q');
if(initialQuery){S.view='sok';S.q=initialQuery.slice(0,100);render();queryChanged(S.q,true);}
})();
