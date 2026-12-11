/* Notater med sjekkliste (versjon 8.7, tale i 9.5).
   Skriv fritt hva du trenger, uten å søke opp hver del. Hvert notat har en sjekkliste
   og et fritt tekstfelt. Kryss av mens du plukker, kopier hele notatet med sjekklisten,
   del det, eller legg punktene rett i en jobb.
   Alt lagres i nettleseren på enheten (rorkassa.notater.v1) og er med i sikkerhetskopien. */
(function(root){
'use strict';
const KEY='rorkassa.notater.v1';
const MAX_PER_NOTE=12;
const doc=document;

/* ---------- Hjelpere ---------- */
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const str=(v,max)=>typeof v==='string'?v.slice(0,max):'';
const dt=ms=>{if(!ms)return '';const d=new Date(ms),now=new Date();const same=d.toDateString()===now.toDateString();return same?'i dag '+d.toLocaleTimeString('nb-NO',{hour:'2-digit',minute:'2-digit'}):d.toLocaleDateString('nb-NO',{day:'numeric',month:'short',year:d.getFullYear()===now.getFullYear()?undefined:'numeric'});};
const ICON={
 note:'<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h5"/>',
 camera:'<path d="M4 7h3l1.6-2h6.8L17 7h3v12H4z"/><circle cx="12" cy="13" r="3.4"/>',
 image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.6"/><path d="m4 18 5-5 4 4 3-3 4 4"/>',
 check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
 share:'<path d="M12 15V4m0 0L8 8m4-4 4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
 trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
 x:'<path d="M6 6l12 12M18 6 6 18"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
 brief:'<rect x="4" y="7" width="16" height="13" rx="2"/><path d="M8 7V4h8v3M4 12h16"/>',
 back:'<path d="M15 5l-7 7 7 7"/>',
 list:'<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2"/>',
 pin:'<path d="M12 17v5M8 3h8l-1 6 3 3v2H6v-2l3-3z"/>',
 up:'<path d="M12 19V5m0 0-5 5m5-5 5 5"/>',
 down:'<path d="M12 5v14m0 0-5-5m5 5 5-5"/>',
 mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
 speaker:'<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
 stop:'<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>'
};
const ic=(n,cls='ico')=>`<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]||''}</svg>`;

/* ---------- Lagring ---------- */
function cleanItem(i){if(!i||typeof i!=='object')return null;const text=str(i.text,300).trim();if(!text)return null;const e=UNITS[String(i.enhet||'').toLowerCase()];const a=str(i.ant,12).replace(/[^\d.,]/g,'');return {id:str(i.id,40)||newId(),text,done:!!i.done,...(e?{enhet:e}:{}),...(a?{ant:a}:{})};}
function cleanNote(n){
 if(!n||typeof n!=='object')return null;
 const items=Array.isArray(n.items)?n.items.slice(0,500).map(cleanItem).filter(Boolean):[];
 const now=Date.now();
 const images=Array.isArray(n.images)?n.images.map(im=>im&&typeof im==='object'&&im.id?{id:str(im.id,40),w:Number(im.w)||0,h:Number(im.h)||0}:null).filter(Boolean).slice(0,MAX_PER_NOTE):[];
 return {id:str(n.id,40)||newId(),title:str(n.title,120),text:str(n.text,20000),items,images,pinned:!!n.pinned,createdAt:Number.isFinite(n.createdAt)?n.createdAt:now,updatedAt:Number.isFinite(n.updatedAt)?n.updatedAt:now};
}
function load(){try{const d=JSON.parse(localStorage.getItem(KEY)||'null');if(d&&Array.isArray(d.notes))return {notes:d.notes.slice(0,2000).map(cleanNote).filter(Boolean)};}catch(e){}return {notes:[]};}
const D=load();

/* ---------- Bilder i notater: lagres i IndexedDB (ikke localStorage), med i sikkerhetskopi ----------
   Komprimeres på telefonen (som bildesøket). Notatet holder bare {id,w,h}; selve bildet ligger i IDB. */
const IMGDB='rorkassa.notatbilder.v1',IMG_MAX=1280,IMG_Q=0.62;
let idbP=null;
function idb(){
 if(!root.indexedDB)return Promise.resolve(null);
 if(idbP)return idbP;
 idbP=new Promise(res=>{let done=false;const fin=v=>{if(!done){done=true;res(v);}};setTimeout(()=>fin(null),2000);
  try{const r=indexedDB.open(IMGDB,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('img'))r.result.createObjectStore('img',{keyPath:'id'});};r.onsuccess=()=>fin(r.result);r.onerror=()=>fin(null);}catch(e){fin(null);}
 });return idbP;
}
function idbReq(mode,fn){return idb().then(db=>new Promise(res=>{if(!db)return res(null);try{const tx=db.transaction('img',mode),st=tx.objectStore('img'),rq=fn(st);tx.oncomplete=()=>res(rq&&'result'in rq?rq.result:true);tx.onerror=()=>res(null);tx.onabort=()=>res(null);}catch(e){res(null);}}));}
const imgPut=rec=>idbReq('readwrite',st=>st.put(rec));
const imgGet=id=>idbReq('readonly',st=>st.get(id));
const imgDel=id=>idbReq('readwrite',st=>st.delete(id));
function imgAll(){return idb().then(db=>new Promise(res=>{if(!db)return res([]);try{const out=[],tx=db.transaction('img','readonly'),c=tx.objectStore('img').openCursor();c.onsuccess=e=>{const cur=e.target.result;if(cur){out.push(cur.value);cur.continue();}else res(out);};c.onerror=()=>res(out);}catch(e){res([]);}}));}
const thumbCache=new Map();
function compressImage(file){
 return new Promise((resolve,reject)=>{
  if(!file||!/^image\//.test(file.type||''))return reject(Error('Velg et bilde.'));
  const url=URL.createObjectURL(file),img=new Image();
  img.onload=()=>{URL.revokeObjectURL(url);const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;if(!w||!h)return reject(Error('Bildet kunne ikke leses.'));
   const k=Math.min(1,IMG_MAX/Math.max(w,h)),cw=Math.round(w*k),ch=Math.round(h*k);
   const c=doc.createElement('canvas');c.width=cw;c.height=ch;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,cw,ch);g.drawImage(img,0,0,cw,ch);
   const data=(c.toDataURL('image/jpeg',IMG_Q).split(',')[1])||'';if(!data)return reject(Error('Bildet kunne ikke gjøres klart.'));
   resolve({id:'img-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),data,type:'image/jpeg',w:cw,h:ch});};
  img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('Bildet kunne ikke åpnes. Prøv et annet.'));};
  img.src=url;
 });
}
/* Fyll inn miniatyrene etter at en side er tegnet. */
function hydrateThumbs(){
 doc.querySelectorAll('img[data-note-thumb]').forEach(el=>{
  const id=el.dataset.noteThumb;if(!id||el.dataset.loaded)return;
  const set=src=>{if(src){el.src=src;el.dataset.loaded='1';}};
  if(thumbCache.has(id)){set(thumbCache.get(id));return;}
  imgGet(id).then(rec=>{if(rec&&rec.data){const src='data:'+(rec.type||'image/jpeg')+';base64,'+rec.data;thumbCache.set(id,src);set(src);}});
 });
}
/* Fullskjermvisning av et notatbilde. */
function showImage(id){
 imgGet(id).then(rec=>{if(!rec||!rec.data)return;
  const src='data:'+(rec.type||'image/jpeg')+';base64,'+rec.data;
  let d=doc.querySelector('.note-img-view');
  if(!d){d=doc.createElement('div');d.className='note-img-view';d.innerHTML='<button class="note-img-close" type="button" aria-label="Lukk">✕</button><img alt="Bilde i notatet">';d.addEventListener('click',e=>{if(e.target===d||e.target.closest('.note-img-close'))d.remove();});doc.body.appendChild(d);}
  d.querySelector('img').src=src;
 });
}
let saveT;
function save(){clearTimeout(saveT);saveT=setTimeout(saveNow,200);}
function saveNow(){clearTimeout(saveT);try{localStorage.setItem(KEY,JSON.stringify(D));}catch(e){toast('Notatet kunne ikke lagres. Lagringsplassen kan være full.');}}
addEventListener('pagehide',saveNow);
addEventListener('resize',()=>{if(doc.getElementById('notes-root'))doc.querySelectorAll('.note-item-text').forEach(el=>{el.style.height='auto';el.style.height=el.scrollHeight+'px';});});
doc.addEventListener('visibilitychange',()=>{if(doc.visibilityState==='hidden')saveNow();});

/* ---------- Tilstand i visningen ---------- */
const T={open:null,q:'',confirm:null,paste:false,pasteText:'',jobPick:false,jobId:'',focusAdd:false,listen:null,listenNote:null,heardLast:'',speaking:false};
let app=null;
const toast=m=>app&&app.toast?app.toast(m):0;
const note=id=>D.notes.find(n=>n.id===id);
const sorted=()=>D.notes.slice().sort((a,b)=>(b.pinned-a.pinned)||(b.updatedAt-a.updatedAt));
const touch=n=>{n.updatedAt=Date.now();save();};
const titleOf=n=>n.title.trim()||(n.items[0]&&n.items[0].text)||n.text.trim().split('\n')[0].slice(0,60)||'Notat uten navn';
const doneCount=n=>n.items.filter(i=>i.done).length;

/* Tekst til kopiering og deling: ☐ og ☑ virker i SMS, e-post og de fleste apper. */
function noteText(n,onlyOpen){
 const lines=[n.title.trim()||'Notat'];
 const items=onlyOpen?n.items.filter(i=>!i.done):n.items;
 if(items.length){lines.push('');for(const i of items)lines.push(`${i.done?'☑':'☐'} ${i.text}`);}
 if(n.text.trim()){lines.push('');lines.push(n.text.trim());}
 return lines.join('\n');
}
function allText(){return sorted().map(n=>noteText(n,false)).join('\n\n———\n\n');}

/* Leser «2 stk bend 22», «3 m kobberrør 15» eller «bend 22 x2» til antall, enhet og navn. */
const UNITS={stk:'stk',st:'stk',stykk:'stk',m:'m',meter:'m',sett:'sett',pk:'pk',pakke:'pk',rull:'rull',l:'l',liter:'l',kg:'kg'};
function parseLine(t){
 let s=String(t||'').trim().replace(/^[-–•*☐☑✓✔]\s*/,'');
 let ant='1',enhet='stk',m;
 if((m=/^(\d+(?:[.,]\d+)?)\s*(stk|st|stykk|m|meter|sett|pk|pakke|rull|l|liter|kg)?\.?\s+(.+)$/i.exec(s))&&!/^(mm|tommer|″|")/i.test(m[3])){ant=m[1].replace('.',',');enhet=UNITS[(m[2]||'stk').toLowerCase()]||'stk';s=m[3];}
 else if((m=/^(.+?)\s+[x×]\s?(\d+)$/i.exec(s))){s=m[1];ant=m[2];}
 return {navn:s.slice(0,200),ant,enhet};
}

/* ---------- Forslag: hjelp til deler og størrelser så man slipper å skrive alt ---------- */
const SUG_TERMS=['bend 90°','bend 45°','muffe','overgangsmuffe','overgang','overgangsnippel','nippel','dobbeltnippel','reduksjon','t-rør','kryss','plugg','kappe','pressmuffe','klemringskobling','unionkobling','kuleventil','ballofix','stoppekran','tilbakeslagsventil','sikkerhetsventil','blandeventil','termostatventil','radiatorventil','reduksjonsventil','smussfilter','manometer','kobberrør','pexrør','rør-i-rør','komposittrør','avløpsrør','grenrør','sluk','gulvsluk','vannlås','stakeluke','rørklammer','røroppheng','pakning','fordelerskap','veggboks','gjennomføring'];
const SZ_MM=['15','22','28'],SZ_KOBBER=['15','18','22','28','35','42'],SZ_PEX=['16','20','25'],SZ_AVLOP=['32','40','50','75','110'],SZ_GJENGE=['1/2"','3/4"','1"','1 1/4"'];
function sizeSet(t){
 if(/kobber/.test(t))return SZ_KOBBER;
 if(/pex|rør-i-rør|kompos/.test(t))return SZ_PEX;
 if(/avløp|avlop|sluk|bend 45|bend 90|grenrør/.test(t))return SZ_AVLOP;
 if(/nippel|gjeng|overgang|kuleventil|ballofix|stoppekran|ventil/.test(t))return SZ_GJENGE;
 return SZ_MM;
}
/* Returnerer opptil 6 forslag for teksten som skrives. */
function suggestFor(text){
 const t=String(text||'').trim();if(t.length<1)return [];
 const low=t.toLowerCase(),out=[],seen=new Set();
 const add=s=>{s=s.trim();const k=s.toLowerCase();if(s&&!seen.has(k)){seen.add(k);out.push(s);}};
 // 1) Dine egne deler
 try{if(app&&app.suggest)app.suggest(low).forEach(add);}catch(e){}
 const lastIsNum=/[\d/]["]?$/.test(low)||/\b\d+\s*(mm|")?$/.test(low);
 // 2) Har du skrevet en del uten mål? Foreslå vanlige størrelser.
 if(low.length>=3&&!lastIsNum)for(const s of sizeSet(low)){add(`${t} ${s}`);if(out.length>=6)break;}
 // 3) Delnavn som starter med det du skriver
 if(out.length<6)for(const term of SUG_TERMS){if(term.startsWith(low)&&term!==low){add(term);if(out.length>=6)break;}}
 return out.slice(0,6);
}
function suggestHTML(list){
 if(!list.length)return '';
 return `<div class="note-suggest" role="listbox" aria-label="Forslag">${list.map(s=>`<button type="button" class="note-sug" data-sug="${esc(s)}">${esc(s)}</button>`).join('')}</div>`;
}

/* ---------- Visning ---------- */
function head(title,sub,action){return `<div class="page-head"><div><h1>${title}</h1><p class="subtitle">${sub}</p></div>${action||''}</div>`;}
function listHTML(){
 const q=T.q.trim().toLowerCase();
 const all=sorted(),list=q?all.filter(n=>(n.title+' '+n.text+' '+n.items.map(i=>i.text).join(' ')).toLowerCase().includes(q)):all;
 const top=head('Notater','Skriv ned det du trenger. Kryss av mens du plukker.',`<button class="btn primary" data-note="new">${ic('plus')} Nytt notat</button>`);
 if(!all.length)return top+`<section class="note-empty card"><div class="note-empty-icon">${ic('list')}</div><h2>Orker du ikke å søke opp hver del?</h2><p>Lag et notat med en sjekkliste: skriv «2 stk bend 22», «kuleventil 15», «rørklammer» – én linje per ting. Kryss av når du har det, og kopier hele lista til SMS eller e-post.</p><div class="actions"><button class="btn primary" data-note="new">${ic('plus')} Lag første notat</button><button class="btn" data-note="new-paste">${ic('list')} Lim inn en liste</button></div></section>`;
 return top+`<section class="note-tools"><div class="note-search">${ic('search')}<input id="note-q" type="search" placeholder="Søk i notatene" value="${esc(T.q)}" autocomplete="off" aria-label="Søk i notatene"></div><button class="btn" data-note="copy-all">${ic('copy')} Kopier alle notater</button></section>
 ${list.length?`<ul class="note-list">${list.map(n=>{const d=doneCount(n),t=n.items.length,p=t?Math.round(d/t*100):0;const preview=n.items.filter(i=>!i.done).slice(0,3).map(i=>i.text).join(' · ')||n.text.trim().slice(0,120);return `<li><button class="note-card${t&&d===t?' is-done':''}" data-note="open" data-id="${esc(n.id)}"><span class="note-card-top"><b>${n.pinned?ic('pin','ico note-pin'):''}${esc(titleOf(n))}</b><small>${esc(dt(n.updatedAt))}</small></span>${t?`<span class="note-progress"><i style="width:${p}%"></i></span><span class="note-count">${d===t?'Alt krysset av':`${d} av ${t} krysset av`}</span>`:''}${preview?`<span class="note-preview">${esc(preview)}</span>`:''}</button></li>`;}).join('')}</ul>`:`<p class="hint">Ingen notater passer «${esc(T.q)}».</p>`}
 <p class="hint note-foot">Notatene lagres på denne enheten og er med i sikkerhetskopien under Innstillinger.</p>`;
}
const UNIT_OPTS=[['stk','stk'],['m','m'],['sett','sett'],['pk','pk'],['rull','rull'],['l','l'],['kg','kg']];
function itemHTML(i,idx,n){
 const p=parseLine(i.text),cur=i.enhet||p.enhet,ant=i.ant||p.ant||'1';
 const id=esc(i.id);
 return `<li class="note-item${i.done?' is-done':''}" data-item="${id}">
  <div class="note-item-main">
   <button class="note-check" data-note="toggle" data-id="${id}" role="checkbox" aria-checked="${i.done}" aria-label="${i.done?'Fjern kryss på':'Kryss av'} ${esc(i.text)}">${ic('check')}</button>
   <textarea class="note-item-text" data-note-item="${id}" rows="1" maxlength="300" aria-label="Punkt ${idx+1}" autocomplete="off" enterkeyhint="next">${esc(i.text)}</textarea>
  </div>
  <div class="note-item-row2">
   <div class="note-qty" role="group" aria-label="Antall">
    <button type="button" class="note-qty-btn" data-note="qty-dec" data-id="${id}" aria-label="Færre">−</button>
    <input class="note-qty-in" data-note-qty="${id}" inputmode="decimal" autocomplete="off" value="${esc(ant)}" aria-label="Antall">
    <button type="button" class="note-qty-btn" data-note="qty-inc" data-id="${id}" aria-label="Flere">+</button>
   </div>
   <select class="note-item-unit" data-note-unit="${id}" aria-label="Enhet">${UNIT_OPTS.map(([v,t])=>`<option value="${v}"${v===cur?' selected':''}>${t}</option>`).join('')}</select>
   <span class="note-item-tools"><button class="icon-only" data-note="search-item" data-id="${id}" aria-label="Søk etter ${esc(i.text)} hos grossistene" title="Søk etter delen">${ic('search')}</button><button class="icon-only" data-note="del-item" data-id="${id}" aria-label="Fjern ${esc(i.text)}" title="Fjern punktet">${ic('x')}</button></span>
  </div>
 </li>`;
}
function jobPickHTML(n){
 const jobs=app&&app.jobs?app.jobs():[];
 const open=n.items.filter(i=>!i.done).length;
 return `<div class="note-jobpick card"><h3>Legg punktene i en jobb</h3><p class="hint">Punktene blir linjer i materiallisten. Antall leses fra starten av linjen, f.eks. «2 stk» eller «3 m», og enhet kan du velge på hvert punkt (stk, m …). Søk opp NRF senere med «Finn NRF» i jobben.</p>
 <div class="field"><label for="note-job">Jobb</label><select id="note-job">${jobs.map(j=>`<option value="${esc(j.id)}"${j.id===T.jobId?' selected':''}>${esc(j.title)}</option>`).join('')}<option value="__new"${T.jobId==='__new'||!jobs.length?' selected':''}>+ Ny jobb: ${esc(titleOf(n))}</option></select></div>
 <div class="actions"><button class="btn primary" data-note="to-job" data-which="open"${open?'':' disabled'}>Legg inn ${open} som ikke er krysset av</button><button class="btn" data-note="to-job" data-which="all">Legg inn alle ${n.items.length}</button><button class="btn ghost" data-note="job-cancel">Avbryt</button></div></div>`;
}
function editorHTML(n){
 const d=doneCount(n),t=n.items.length,canShare=!!navigator.share;
 const top=head(esc(titleOf(n)),t?`${d} av ${t} krysset av · endret ${esc(dt(n.updatedAt))}`:`Endret ${esc(dt(n.updatedAt))}`,`<div class="actions"><button class="btn" data-note="back">${ic('back')} Alle notater</button><button class="btn" data-note="copy">${ic('copy')} Kopier</button></div>`);
 return top+`<div class="note-editor">
 <section class="card stack note-main">
  <div class="field"><label for="note-title">Tittel</label><input id="note-title" maxlength="120" placeholder="F.eks. Materialliste bad Hansen" value="${esc(n.title)}" autocomplete="off"></div>
  <div class="note-check-head"><h2>Sjekkliste${t?` <span class="count">${t}</span>`:''}</h2>${t?`<div class="note-check-actions">${d?`<button class="btn sm ghost" data-note="clear-checks">Fjern alle kryss</button><button class="btn sm ghost" data-note="remove-done">Slett avkryssede (${d})</button>`:`<button class="btn sm ghost" data-note="check-all">Kryss av alle</button>`}</div>`:''}</div>
  ${t?`<div class="note-progress big"><i style="width:${Math.round(d/t*100)}%"></i></div>`:''}
  <ul class="note-items">${n.items.map((i,idx)=>itemHTML(i,idx,n)).join('')}</ul>
  <form class="note-add" data-note-form="add"><span class="note-add-box" aria-hidden="true">${ic('plus')}</span><input id="note-new" maxlength="300" placeholder="F.eks. 2 stk bend 22" autocomplete="off" enterkeyhint="done" aria-label="Nytt punkt i sjekklisten"><button class="btn primary sm" type="submit">Legg til</button></form><div id="note-suggest" class="note-suggest-wrap"></div>
  ${voiceHTML('items')}
  ${T.paste?`<div class="note-paste"><label for="note-paste">Lim inn en liste – én linje blir ett punkt</label><textarea id="note-paste" rows="6" placeholder="2 stk bend 22&#10;kuleventil 15&#10;3 m kobberrør 22">${esc(T.pasteText)}</textarea><div class="actions"><button class="btn primary sm" data-note="paste-add">Legg til linjene</button><button class="btn sm ghost" data-note="paste-toggle">Avbryt</button></div></div>`:`<button class="note-link" data-note="paste-toggle">${ic('list')} Lim inn mange linjer på en gang</button>`}
  <div class="field note-photos"><div class="note-text-head"><label>Bilder${n.images&&n.images.length?` <span class="count">${n.images.length}</span>`:''}</label></div>
   <div class="note-photo-grid">${(n.images||[]).map(im=>`<div class="note-photo" data-img="${esc(im.id)}"><img data-note-thumb="${esc(im.id)}" alt="Bilde i notatet" data-note="open-img" data-id="${esc(im.id)}"><button class="note-photo-del" type="button" data-note="img-del" data-id="${esc(im.id)}" aria-label="Fjern bildet">${ic('x')}</button></div>`).join('')}${(n.images||[]).length<MAX_PER_NOTE?`<label class="note-photo-add">${ic('camera')}<span>Legg til bilde</span><input type="file" accept="image/*" data-note-photo="1" class="sr-only"></label>`:''}</div></div>
  <div class="field note-text"><div class="note-text-head"><label for="note-text">Notater</label>${SR?`<button class="btn sm ghost note-mic-sm${T.listen==='text'?' on':''}" type="button" data-note="${T.listen==='text'?'dictate-stop':'dictate'}" data-target="text" aria-pressed="${T.listen==='text'}">${ic(T.listen==='text'?'stop':'mic')} ${T.listen==='text'?'Stopp':'Snakk inn'}</button>`:''}</div>${T.listen==='text'?liveHTML('text'):''}<textarea id="note-text" rows="5" maxlength="20000" placeholder="Mål, adresse, hva kunden ønsker, hva som må sjekkes …">${esc(n.text)}</textarea></div>
 </section>
 <aside class="card stack note-side">
  <h2>Del og bruk</h2>
  ${TTS?(T.speaking?`<button class="btn primary" data-note="speak-stop">${ic('stop')} Stopp opplesingen</button>`:`<button class="btn" data-note="speak" data-which="open"${t&&d<t?'':' disabled'}>${ic('speaker')} Les opp det som mangler${t&&d<t?` (${t-d})`:''}</button><button class="btn" data-note="speak" data-which="all">${ic('speaker')} Les opp hele notatet</button>`):''}
  <button class="btn primary" data-note="copy">${ic('copy')} Kopier hele notatet</button>
  ${d?`<button class="btn" data-note="copy-open">${ic('copy')} Kopier bare det som mangler (${t-d})</button>`:''}
  ${canShare?`<button class="btn" data-note="share">${ic('share')} Del</button>`:''}
  ${t?`<button class="btn" data-note="job-pick">${ic('brief')} Legg i en jobb</button>`:''}
  <button class="btn ghost" data-note="pin">${ic('pin')} ${n.pinned?'Løsne fra toppen':'Fest øverst'}</button>
  ${T.confirm===n.id?`<div class="note-confirm"><p>Slette notatet for godt?</p><div class="actions"><button class="btn danger sm" data-note="delete-yes">Slett</button><button class="btn sm" data-note="delete-no">Avbryt</button></div></div>`:`<button class="btn ghost note-del" data-note="delete">${ic('trash')} Slett notatet</button>`}
  <details class="note-preview-box"><summary>Slik ser teksten ut når du kopierer</summary><pre>${esc(noteText(n,false))}</pre></details>
 </aside>
 ${T.jobPick?jobPickHTML(n):''}
 </div>`;
}
/* ---------- Tale: snakk inn og les opp (versjon 9.5) ----------
   Snakk inn: nettleserens talegjenkjenning (norsk bokmål). Hver pause, eller ordet «neste»,
   blir et nytt punkt i sjekklisten. Les opp: nettleserens talesyntese med norsk stemme.
   Lyden behandles av nettleseren/telefonen (Apple/Google), ikke av Rørkassa. */
const SR=root.SpeechRecognition||root.webkitSpeechRecognition||null;
const TTS=('speechSynthesis' in root&&root.SpeechSynthesisUtterance)?root.speechSynthesis:null;
let rec=null;
function voiceHTML(target){
 if(!SR)return `<p class="note-voice-hint">${ic('mic')} Vil du snakke inn i stedet for å skrive? Trykk på mikrofonen på tastaturet.</p>`;
 if(T.listen===target)return liveHTML(target);
 return `<button class="btn note-mic" type="button" data-note="dictate" data-target="${target}">${ic('mic')} Snakk inn punkter</button>`;
}
function liveHTML(target){
 return `<div class="note-voice" role="status"><span class="note-voice-dot" aria-hidden="true"></span><div class="note-voice-text"><b>Lytter …</b><span id="note-voice-live">${target==='items'?'Si én del om gangen, f.eks. «to stykk bend 22». Ta en liten pause eller si «neste» mellom hver.':'Snakk, så skrives det inn i notatet.'}</span>${T.heardLast?`<small>Sist lagt til: ${esc(T.heardLast)}</small>`:''}</div><button class="btn sm primary" type="button" data-note="dictate-stop">${ic('stop')} Ferdig</button></div>`;
}
const NUM={en:'1',ett:'1',ei:'1',to:'2',tre:'3',fire:'4',fem:'5',seks:'6',sju:'7',syv:'7','åtte':'8',ni:'9',ti:'10',elleve:'11',tolv:'12',femten:'15',tjue:'20'};
function tidy(t){
 t=String(t||'').trim().replace(/\s+/g,' ');
 if(!t)return '';
 t=t.replace(/^(en|ett|ei|to|tre|fire|fem|seks|sju|syv|åtte|ni|ti|elleve|tolv|femten|tjue)\b/i,w=>NUM[w.toLowerCase()]||w);
 t=t.replace(/\bstykk(er)?\b/gi,'stk').replace(/(\d)\s*millimeter\b/gi,'$1 mm').replace(/(\d)\s*meter\b/gi,'$1 m').replace(/(\d)\s*tommer?\b/gi,'$1"').replace(/(\d)\s*grader\b/gi,'$1°').replace(/\bprosent\b/gi,'%');
 return t.charAt(0).toUpperCase()+t.slice(1);
}
function heard(tx){
 const n=T.listenNote&&note(T.listenNote);if(!n)return;
 if(T.listen==='items'){
  const parts=String(tx).split(/\s*(?:[,;.]|\bneste\b|\bny linje\b|\bnytt punkt\b|\bog så\b)\s*/i).map(tidy).filter(x=>x.length>1);
  if(!parts.length)return;
  const c=addItems(n,parts);if(c){T.heardLast=parts.join(' · ');paint(false);}
 }else if(T.listen==='text'){
  const add=tidy(tx);if(!add)return;
  const cur=n.text.replace(/\s+$/,'');n.text=(cur?cur+(/[.!?:]$/.test(cur)?' ':'. '):'')+add;touch(n);
  const el=doc.getElementById('note-text');if(el){el.value=n.text;el.scrollTop=el.scrollHeight;}
 }
}
function startDictate(target){
 if(!SR){toast('Tale til tekst virker ikke i denne nettleseren. Bruk mikrofonen på tastaturet.');return;}
 stopSpeak();stopDictate(true);
 const n=T.open&&note(T.open);if(!n)return;
 T.listen=target;T.listenNote=n.id;T.heardLast='';
 const r=new SR();rec=r;
 r.lang='nb-NO';r.interimResults=true;r.continuous=true;r.maxAlternatives=1;r._start=Date.now();
 r.onresult=e=>{let interim='';for(let i=e.resultIndex;i<e.results.length;i++){const res=e.results[i],tx=res[0]&&res[0].transcript||'';if(res.isFinal)heard(tx);else interim+=tx;}
  const live=doc.getElementById('note-voice-live');if(live&&interim)live.textContent='«'+interim.trim()+'»';};
 r.onerror=e=>{const m={'not-allowed':'Rørkassa fikk ikke bruke mikrofonen. Tillat mikrofon for nettsiden i innstillingene på telefonen.','service-not-allowed':'Tale til tekst er ikke tilgjengelig her. Bruk mikrofonen på tastaturet.','audio-capture':'Fant ingen mikrofon.','network':'Tale til tekst trenger nett.','language-not-supported':'Telefonen støtter ikke norsk tale til tekst her. Bruk mikrofonen på tastaturet.'}[e.error];
  if(m){r._stopped=true;toast(m);}};
 r.onend=()=>{
  // Safari stopper etter en pause. Start igjen så lenge brukeren ikke har trykket «Ferdig» (maks 5 min).
  if(rec===r&&T.listen&&!r._stopped&&Date.now()-r._start<5*60e3){try{r.start();return;}catch(err){}}
  if(rec===r){rec=null;T.listen=null;paint(false);}
 };
 try{r.start();}catch(err){rec=null;T.listen=null;toast('Kunne ikke starte mikrofonen.');return;}
 paint(false);
 try{root.RorkassaActivity&&root.RorkassaActivity.action('tale-inn');}catch(e){}
}
function stopDictate(quiet){
 const r=rec;rec=null;const was=T.listen;T.listen=null;
 if(r){r._stopped=true;try{r.stop();}catch(e){}}
 if(was&&!quiet)paint(false);
}
let voicesWarned=false;
function norVoice(){const vs=TTS.getVoices()||[];return vs.find(v=>/^nb[-_]/i.test(v.lang))||vs.find(v=>/^(no|nn)[-_]?/i.test(v.lang))||vs.find(v=>/norsk|norwegian/i.test(v.name))||null;}
function sayable(t){return String(t).replace(/(\d)\s*stk\b/gi,'$1 stykk').replace(/\bstk\b/gi,'stykk').replace(/(\d)\s*mm\b/gi,'$1 millimeter').replace(/(\d)\s*m\b/gi,'$1 meter').replace(/(\d)\s*"/g,'$1 tommer').replace(/(\d)\s*°/g,'$1 grader').replace(/\bNRF\b/g,'N R F').replace(/\s*[\/]\s*/g,' ').replace(/(\d)\s*x\s*(\d)/gi,'$1 ganger $2');}
function speak(n,which){
 if(!TTS){toast('Opplesing virker ikke i denne nettleseren.');return;}
 stopDictate(true);TTS.cancel();
 const items=n.items.filter(i=>which==='all'||!i.done),parts=[sayable(titleOf(n))+'.'];
 if(items.length){parts.push(which==='all'?`Sjekkliste med ${items.length} ${items.length===1?'punkt':'punkter'}.`:`Det mangler ${items.length} ${items.length===1?'del':'deler'}.`);items.forEach((i,k)=>parts.push(`${k+1}. ${sayable(i.text)}${which==='all'&&i.done?', krysset av':''}.`));}
 else parts.push(which==='all'?'Sjekklisten er tom.':'Alt er krysset av.');
 if(which==='all'&&n.text.trim())parts.push('Notater.',sayable(n.text));
 const v=norVoice();
 if(!v&&!voicesWarned&&(TTS.getVoices()||[]).length){voicesWarned=true;toast('Fant ingen norsk stemme på enheten. Teksten leses med en annen stemme.');}
 T.speaking=true;
 parts.forEach((txt,k)=>{const u=new SpeechSynthesisUtterance(txt);u.lang='nb-NO';if(v)u.voice=v;u.rate=.95;
  if(k===parts.length-1){u.onend=u.onerror=()=>{T.speaking=false;paint(false);};}
  TTS.speak(u);});
 paint(false);
 try{root.RorkassaActivity&&root.RorkassaActivity.action('les-opp');}catch(e){}
}
function stopSpeak(){if(TTS&&(T.speaking||TTS.speaking)){TTS.cancel();}if(T.speaking){T.speaking=false;}}
if(TTS&&TTS.getVoices&&!TTS.getVoices().length&&'onvoiceschanged' in TTS)TTS.onvoiceschanged=()=>{};
addEventListener('pagehide',()=>{stopDictate(true);stopSpeak();});
addEventListener('hashchange',()=>{if(T.listen)stopDictate(true);if(T.speaking){stopSpeak();}});

function html(){
 const n=T.open&&note(T.open);
 if(T.open&&!n)T.open=null;
 return `<div id="notes-root" class="notes">${n?editorHTML(n):listHTML()}</div>`;
}
function paint(keepFocus=true){
 const root=doc.getElementById('notes-root');if(!root){if(app&&app.refresh)app.refresh();return;}
 const f=doc.activeElement,fid=f&&(f.id||f.dataset.noteItem),pos=f&&'selectionStart' in f?f.selectionStart:null,y=root.getBoundingClientRect().top;
 root.outerHTML=html();
 paintNav();fitAll();hydrateThumbs();
 if(keepFocus&&fid){const el=doc.getElementById(fid)||doc.querySelector(`[data-note-item="${CSS.escape(fid)}"]`);if(el){el.focus({preventScroll:true});try{if(pos!=null)el.setSelectionRange(pos,pos);}catch(e){}}}
 const now=doc.getElementById('notes-root');if(now)scrollBy(0,now.getBoundingClientRect().top-y);
}
function fit(el){if(!el)return;el.style.height='auto';el.style.height=el.scrollHeight+'px';}
function fitAll(){doc.querySelectorAll('.note-item-text').forEach(fit);}
function mount(){
 paintNav();fitAll();hydrateThumbs();
 if(T.focusAdd){T.focusAdd=false;const el=doc.getElementById(T.paste?'note-paste':'note-new');if(el)el.focus();}
}
function paintNav(){const el=doc.getElementById('nav-notes');if(el)el.textContent=String(D.notes.length);}

/* ---------- Handlinger ---------- */
function createNote(paste){
 const n=cleanNote({id:'n-'+newId(),title:'',text:'',items:[]});
 D.notes.push(n);save();T.open=n.id;T.confirm=null;T.paste=!!paste;T.pasteText='';T.jobPick=false;T.focusAdd=true;
 if(app&&app.refresh)app.refresh();scrollTo(0,0);
}
function openNote(id){T.open=id;T.confirm=null;T.paste=false;T.jobPick=false;if(app&&app.refresh)app.refresh();scrollTo(0,0);}
function addItems(n,texts){
 const clean=texts.map(raw=>{const t=String(raw).replace(/^\s*[-–•*]\s*/,'');return {done:/^\s*[☑✓✔]/.test(t),text:t.replace(/^\s*[☐☑✓✔]\s*/,'').trim()};}).filter(x=>x.text).slice(0,Math.max(0,500-n.items.length));
 for(const x of clean)n.items.push({id:newId(),text:x.text.slice(0,300),done:x.done});
 if(clean.length)touch(n);
 return clean.length;
}
function share(text,title){if(navigator.share)navigator.share({title,text}).catch(()=>{});}
function copy(text,ok){if(app&&app.copy)return app.copy(text,ok);(navigator.clipboard?navigator.clipboard.writeText(text):Promise.reject()).then(()=>toast(ok)).catch(()=>toast('Kunne ikke kopiere'));}

doc.addEventListener('click',e=>{
 const b=e.target.closest&&e.target.closest('[data-note]');if(!b||!doc.getElementById('notes-root')&&!b.closest('.note-launch'))return;
 const act=b.dataset.note,n=T.open&&note(T.open);
 switch(act){
  case 'new':createNote(false);return;
  case 'new-paste':createNote(true);return;
  case 'open':openNote(b.dataset.id);return;
  case 'dictate':startDictate(b.dataset.target==='text'?'text':'items');return;
  case 'dictate-stop':stopDictate(false);return;
  case 'speak':if(n)speak(n,b.dataset.which==='all'?'all':'open');return;
  case 'speak-stop':stopSpeak();paint(false);return;
  case 'back':stopDictate(true);stopSpeak();saveNow();T.open=null;T.jobPick=false;T.confirm=null;if(app&&app.refresh)app.refresh();scrollTo(0,0);return;
  case 'copy-all':copy(allText(),`${D.notes.length} ${D.notes.length===1?'notat':'notater'} kopiert`);return;
 }
 if(!n)return;
 const item=b.dataset.id&&n.items.find(i=>i.id===b.dataset.id);
 switch(act){
  case 'toggle':if(item){item.done=!item.done;touch(n);paint(false);}break;
  case 'del-item':if(item){n.items=n.items.filter(i=>i!==item);touch(n);paint(false);}break;
  case 'qty-inc':case 'qty-dec':if(item){const cur=parseFloat(String(item.ant||parseLine(item.text).ant||'1').replace(',','.'))||0;const v=Math.max(0,Math.round((cur+(act==='qty-inc'?1:-1))*100)/100);item.ant=String(v).replace('.',',');touch(n);const inp=doc.querySelector(`[data-note-qty="${CSS.escape(item.id)}"]`);if(inp)inp.value=item.ant;}break;
  case 'search-item':if(item&&app&&app.search){saveNow();app.search(parseLine(item.text).navn);}break;
  case 'open-img':if(b.dataset.id)showImage(b.dataset.id);break;
  case 'img-del':{const id=b.dataset.id;if(id){n.images=(n.images||[]).filter(im=>im.id!==id);imgDel(id);thumbCache.delete(id);touch(n);paint(false);}break;}
  case 'check-all':n.items.forEach(i=>i.done=true);touch(n);paint(false);break;
  case 'clear-checks':n.items.forEach(i=>i.done=false);touch(n);paint(false);break;
  case 'remove-done':{const c=doneCount(n);n.items=n.items.filter(i=>!i.done);touch(n);paint(false);toast(`${c} ${c===1?'punkt':'punkter'} slettet`);break;}
  case 'paste-toggle':T.paste=!T.paste;T.pasteText='';paint(false);if(T.paste)doc.getElementById('note-paste')?.focus();break;
  case 'paste-add':{const c=addItems(n,T.pasteText.split(/\r?\n/));T.paste=false;T.pasteText='';paint(false);toast(c?`${c} ${c===1?'punkt':'punkter'} lagt til`:'Ingen linjer å legge til');break;}
  case 'copy':copy(noteText(n,false),'Notatet med sjekklisten er kopiert');break;
  case 'copy-open':copy(noteText(n,true),'Det som mangler er kopiert');break;
  case 'share':share(noteText(n,false),titleOf(n));break;
  case 'pin':n.pinned=!n.pinned;touch(n);paint(false);break;
  case 'delete':T.confirm=n.id;paint(false);break;
  case 'delete-no':T.confirm=null;paint(false);break;
  case 'delete-yes':D.notes=D.notes.filter(x=>x!==n);saveNow();T.open=null;T.confirm=null;toast('Notatet er slettet');if(app&&app.refresh)app.refresh();scrollTo(0,0);break;
  case 'job-pick':{const jobs=app&&app.jobs?app.jobs():[];T.jobPick=!T.jobPick;if(!T.jobId||!jobs.some(j=>j.id===T.jobId))T.jobId=(app&&app.activeJob&&app.activeJob())||(jobs[0]&&jobs[0].id)||'__new';paint(false);if(T.jobPick)doc.querySelector('.note-jobpick')?.scrollIntoView({behavior:'smooth',block:'center'});break;}
  case 'job-cancel':T.jobPick=false;paint(false);break;
  case 'to-job':{
   const items=b.dataset.which==='open'?n.items.filter(i=>!i.done):n.items;if(!items.length||!app||!app.addLines)break;
   const sel=doc.getElementById('note-job'),jobId=sel?sel.value:'__new';
   const id=app.addLines(jobId,titleOf(n),items.map(i=>{const p=parseLine(i.text);return {navn:p.navn,ant:i.ant||p.ant,enhet:i.enhet||p.enhet};}));
   T.jobPick=false;paint(false);
   if(id)toast(`${items.length} ${items.length===1?'linje':'linjer'} lagt i jobben`);
   break;
  }
 }
});
doc.addEventListener('input',e=>{
 const t=e.target;
 if(t.id==='note-q'){T.q=t.value.slice(0,80);const r=doc.getElementById('notes-root');if(r){const y=scrollY;paint(true);scrollTo(0,y);}return;}
 if(t.id==='note-paste'){T.pasteText=t.value.slice(0,20000);return;}
 if(t.id==='note-job'){T.jobId=t.value;return;}
 if(t.id==='note-new'){const el=doc.getElementById('note-suggest');if(el)el.innerHTML=suggestHTML(suggestFor(t.value));return;}
 const n=T.open&&note(T.open);if(!n)return;
 if(t.id==='note-title'){n.title=t.value.slice(0,120);touch(n);const h=doc.querySelector('#notes-root .page-head h1');if(h)h.textContent=titleOf(n);return;}
 if(t.id==='note-text'){n.text=t.value.slice(0,20000);touch(n);return;}
 if(t.dataset.noteQty){const i=n.items.find(x=>x.id===t.dataset.noteQty);if(i){i.ant=t.value.replace(/[^\d.,]/g,'').slice(0,12);touch(n);}return;}
 if(t.dataset.noteItem){const i=n.items.find(x=>x.id===t.dataset.noteItem);if(i){i.text=t.value.replace(/\s*\n\s*/g,' ').slice(0,300);touch(n);}fit(t);}
});
/* Trykk på et forslag: fyll «Legg til»-feltet. */
doc.addEventListener('click',e=>{
 const s=e.target.closest&&e.target.closest('.note-sug');if(!s)return;
 const inp=doc.getElementById('note-new');if(inp){inp.value=s.dataset.sug||'';inp.focus({preventScroll:true});}
 const el=doc.getElementById('note-suggest');if(el)el.innerHTML='';
});
doc.addEventListener('change',e=>{
 const t=e.target;if(t.id==='note-job'){T.jobId=t.value;return;}
 if(t.dataset&&t.dataset.notePhoto){const nn=T.open&&note(T.open),file=t.files&&t.files[0];t.value='';if(!nn||!file)return;
  nn.images=nn.images||[];if(nn.images.length>=MAX_PER_NOTE){toast(`Maks ${MAX_PER_NOTE} bilder per notat.`);return;}
  toast('Legger til bilde …');
  compressImage(file).then(rec=>imgPut(rec).then(ok=>{if(ok===null)throw Error('lager');nn.images.push({id:rec.id,w:rec.w,h:rec.h});thumbCache.set(rec.id,'data:'+rec.type+';base64,'+rec.data);touch(nn);paint(false);})).catch(err=>toast(err&&err.message?err.message:'Bildet kunne ikke legges til.'));
  return;}
 if(t.dataset&&t.dataset.noteUnit){const nn=T.open&&note(T.open);if(nn){const it=nn.items.find(x=>x.id===t.dataset.noteUnit);if(it){it.enhet=UNITS[String(t.value).toLowerCase()]||'stk';touch(nn);}}return;}
 const n=T.open&&note(T.open);if(!n||!t.dataset||!t.dataset.noteItem)return;
 const i=n.items.find(x=>x.id===t.dataset.noteItem);
 if(i&&!i.text.trim()){n.items=n.items.filter(x=>x!==i);touch(n);paint(false);}
});
doc.addEventListener('submit',e=>{
 const f=e.target;if(!f.dataset||f.dataset.noteForm!=='add')return;
 e.preventDefault();
 const n=T.open&&note(T.open),inp=doc.getElementById('note-new');if(!n||!inp)return;
 const lines=inp.value.split(/\r?\n/);
 if(addItems(n,lines)){inp.value='';paint(false);const sg=doc.getElementById('note-suggest');if(sg)sg.innerHTML='';const again=doc.getElementById('note-new');if(again)again.focus({preventScroll:true});again?.scrollIntoView({block:'nearest'});}
});
doc.addEventListener('keydown',e=>{
 const t=e.target;if(e.key!=='Enter'||!t.dataset||!t.dataset.noteItem)return;
 e.preventDefault();doc.getElementById('note-new')?.focus();
});
doc.addEventListener('paste',e=>{
 // Lim inn flere linjer i «Legg til»-feltet: hver linje blir ett punkt.
 const t=e.target;if(t.id!=='note-new')return;
 const text=(e.clipboardData||root.clipboardData)?.getData('text')||'';
 if(!/\n/.test(text.trim()))return;
 const n=T.open&&note(T.open);if(!n)return;
 e.preventDefault();const c=addItems(n,text.split(/\r?\n/));paint(false);doc.getElementById('note-new')?.focus();toast(`${c} ${c===1?'punkt':'punkter'} lagt til`);
});

/* ---------- Grensesnitt mot app.js ---------- */
root.RorkassaNotater={
 html,mount,paintNav,
 connect(b){app=b;paintNav();},
 count:()=>D.notes.length,
 // Versjon 9.9.15: brukes av «Spør Rørkassa» for å lagre et svar som notat.
 addNote({title,text,items}={}){const n=cleanNote({id:'n-'+newId(),title:String(title||'').slice(0,120),text:String(text||'').slice(0,20000),items:[]});if(!n)return '';if(Array.isArray(items)&&items.length)addItems(n,items);D.notes.push(n);saveNow();paintNav();return n.id;},
 latest(){const n=[...D.notes].sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0))[0];if(!n)return null;const next=n.items.find(i=>!i.done);return {id:n.id,title:n.title||'',items:n.items.length,done:n.items.filter(i=>i.done).length,next:next?next.text:''};},
 open(id){if(!D.notes.some(n=>n.id===id))return false;T.open=id;T.confirm=null;T.paste=false;T.jobPick=false;return true;},
 reset(){T.open=null;T.confirm=null;T.jobPick=false;},
 async exportData(){const ids=new Set();for(const n of D.notes)for(const im of (n.images||[]))ids.add(im.id);const all=await imgAll();const images=all.filter(r=>r&&ids.has(r.id)).map(r=>({id:r.id,data:r.data,type:r.type||'image/jpeg',w:r.w||0,h:r.h||0}));return {notes:D.notes,images};},
 sanitize(raw){if(!raw||typeof raw!=='object'||!Array.isArray(raw.notes))return null;if(raw.notes.length>5000)throw Error('Sikkerhetskopien har for mange notater.');const images=Array.isArray(raw.images)?raw.images.filter(im=>im&&typeof im.id==='string'&&typeof im.data==='string'&&im.data.length<4000000).slice(0,5000):[];return {notes:raw.notes.map(cleanNote).filter(Boolean),images};},
 importData(data){
  if(!data||!Array.isArray(data.notes))return 0;
  const have=new Map(D.notes.map(n=>[n.id,n]));let c=0;
  for(const n of data.notes){const ex=have.get(n.id);if(ex){if(JSON.stringify([ex.title,ex.text,ex.items,ex.images||[]])===JSON.stringify([n.title,n.text,n.items,n.images||[]]))continue;if(n.updatedAt<=ex.updatedAt)continue;Object.assign(ex,n);c++;continue;}D.notes.push(n);have.set(n.id,n);c++;}
  if(Array.isArray(data.images))for(const im of data.images)imgPut({id:im.id,data:im.data,type:im.type||'image/jpeg',w:im.w||0,h:im.h||0});
  saveNow();return c;
 },
 parseLine
};
})(globalThis);
