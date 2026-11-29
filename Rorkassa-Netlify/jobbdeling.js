/* Rørkassa 9.1 – bilder på jobben og deling av jobber.
   Bilder: tas med kameraet eller hentes fra bildene på telefonen. De gjøres mindre (maks 1600 px)
   og lagres på enheten (IndexedDB «rorkassa-bilder»). Jobben har bare en liste med bilde-id-er og notater.
   Deling: «Del jobben» lager en lenke (…#delt=KODE). Den som åpner lenken, får sin egen kopi av jobben
   med deler, priser (valgfritt) og bilder. Kopien lagres i Supabase i 30 dager (rk_share_job). */
(function(root){
'use strict';
const doc=root.document;
const MAX_PHOTOS=30,MAX_SIDE=1600,SHARE_SIDE=1100,DONE='rorkassa.delteJobber.v1';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rd=k=>{try{return JSON.parse(localStorage.getItem(k)||'null');}catch(e){return null;}};
const wr=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v));}catch(e){}};
const newId=()=>'p-'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const auth=()=>root.RorkassaAuth||null;
const track=n=>{try{root.RorkassaActivity&&root.RorkassaActivity.action(n);}catch(e){}};
let B=null; // kobling til app.js

/* ---------- Lagring av bilder på enheten ---------- */
let dbp=null;
function idb(){
 if(dbp)return dbp;
 dbp=new Promise((res,rej)=>{
  if(!root.indexedDB)return rej(Error('Denne nettleseren kan ikke lagre bilder.'));
  const r=indexedDB.open('rorkassa-bilder',1);
  r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('bilder'))r.result.createObjectStore('bilder',{keyPath:'id'});};
  r.onsuccess=()=>res(r.result);r.onerror=()=>{dbp=null;rej(r.error||Error('Bildelageret kunne ikke åpnes.'));};
 });
 return dbp;
}
async function tx(mode,fn){const db=await idb();return new Promise((res,rej)=>{const t=db.transaction('bilder',mode),st=t.objectStore('bilder');let out;const r=fn(st);if(r)r.onsuccess=()=>{out=r.result;};t.oncomplete=()=>res(out);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error||Error('Lagringen ble avbrutt. Er telefonen full?'));});}
const putPhoto=rec=>tx('readwrite',st=>st.put(rec));
const getPhoto=id=>tx('readonly',st=>st.get(id));
const delPhoto=id=>tx('readwrite',st=>st.delete(id));
const allIds=()=>tx('readonly',st=>st.getAllKeys());
const URLS=new Map();
async function urlFor(id){
 if(URLS.has(id))return URLS.get(id);
 const rec=await getPhoto(id).catch(()=>null);if(!rec||!rec.blob)return null;
 const u=URL.createObjectURL(rec.blob);URLS.set(id,u);return u;
}

/* ---------- Gjør bildet mindre ---------- */
async function decode(file){
 if(root.createImageBitmap){try{return await createImageBitmap(file,{imageOrientation:'from-image'});}catch(e){try{return await createImageBitmap(file);}catch(e2){}}}
 return new Promise((res,rej)=>{const u=URL.createObjectURL(file),im=new Image();im.onload=()=>{res(im);setTimeout(()=>URL.revokeObjectURL(u),1000);};im.onerror=()=>{URL.revokeObjectURL(u);rej(Error('Bildet kunne ikke leses. Prøv et annet bilde (JPG eller PNG).'));};im.src=u;});
}
function draw(img,side){
 const w0=img.width||img.naturalWidth,h0=img.height||img.naturalHeight,k=Math.min(1,side/Math.max(w0,h0));
 const c=doc.createElement('canvas');c.width=Math.max(1,Math.round(w0*k));c.height=Math.max(1,Math.round(h0*k));
 const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);return c;
}
const toBlob=(c,q)=>new Promise(res=>c.toBlob(b=>res(b),'image/jpeg',q));
async function shrink(file){const img=await decode(file);const c=draw(img,MAX_SIDE);try{img.close&&img.close();}catch(e){}const blob=await toBlob(c,.8);if(!blob)throw Error('Bildet kunne ikke lagres.');return {blob,w:c.width,h:c.height};}
function blobToDataURL(b){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error);r.readAsDataURL(b);});}
async function dataURLToBlob(d){const r=await fetch(d);return r.blob();}
async function forShare(blob,side,q){const img=await decode(blob);const c=draw(img,side);try{img.close&&img.close();}catch(e){}return c.toDataURL('image/jpeg',q);}

/* ---------- Bilder i jobbvisningen ---------- */
function photosHTML(j){
 const ph=Array.isArray(j.photos)?j.photos:[];
 return `<section class="stack card jp-card" id="job-photos"><div class="section-head" style="margin:0"><h2>Bilder</h2><span class="hint">${ph.length?ph.length+(ph.length===1?' bilde':' bilder'):'Ingen bilder ennå'}</span></div>
 <div class="jp-grid">${ph.map((p,i)=>`<button type="button" class="jp-thumb" data-jp="open" data-id="${esc(p.id)}" aria-label="Åpne bilde ${i+1}${p.note?': '+esc(p.note):''}"><img data-jp-img="${esc(p.id)}" alt="" loading="lazy">${p.note?`<span class="jp-note">${esc(p.note)}</span>`:''}</button>`).join('')}
 ${ph.length<MAX_PHOTOS?`<label class="jp-add"><input type="file" accept="image/*" multiple data-jp-file class="jp-file"><span class="jp-plus" aria-hidden="true">+</span><span>Ta bilde eller<br>legg til fra telefonen</span></label>`:''}</div>
 <p class="hint">Bilder av stedet, skilt, rør og deler. Lagres på denne enheten og blir med når du deler jobben.</p></section>`;
}
async function hydrate(){
 const imgs=doc.querySelectorAll('img[data-jp-img]:not([src])');
 for(const im of imgs){const u=await urlFor(im.dataset.jpImg);if(u)im.src=u;else{im.closest('.jp-thumb')?.classList.add('jp-missing');im.alt='Bildet ligger ikke på denne enheten';}}
}
function repaintPhotos(j){const sec=doc.getElementById('job-photos');if(sec&&j&&B.current()&&B.current().id===j.id){const t=doc.createElement('template');t.innerHTML=photosHTML(j);sec.replaceWith(t.content);hydrate();}else B.refresh();}
async function addFiles(files){
 const j=B&&B.current();if(!j)return;
 if(!Array.isArray(j.photos))j.photos=[];
 const list=Array.from(files||[]).filter(f=>/^image\//.test(f.type)||/\.(jpe?g|png|heic|heif|webp)$/i.test(f.name));
 if(!list.length){B.toast('Velg et bilde');return;}
 const room=MAX_PHOTOS-j.photos.length;if(room<=0){B.toast(`En jobb kan ha ${MAX_PHOTOS} bilder`);return;}
 const lab=doc.querySelector('.jp-add');if(lab)lab.classList.add('busy');
 let ok=0,err='';
 for(const f of list.slice(0,room)){
  try{const s=await shrink(f);const id=newId();await putPhoto({id,blob:s.blob,w:s.w,h:s.h,at:Date.now()});j.photos.push({id,at:Date.now(),note:'',w:s.w,h:s.h});ok++;}
  catch(e){err=e&&e.message||'Bildet kunne ikke lagres';}
 }
 if(ok){B.update(j);track('bilde-pa-jobb');repaintPhotos(j);B.toast(ok===1?'Bildet er lagt på jobben':`${ok} bilder er lagt på jobben`);}
 else B.toast(err||'Bildet kunne ikke lagres');
 if(list.length>room)setTimeout(()=>B.toast(`Bare ${MAX_PHOTOS} bilder per jobb`),1800);
}
// Fjerner bilder som ingen jobb bruker lenger (etter at en jobb er slettet).
async function cleanup(){
 if(!B)return;
 try{const used=new Set();for(const j of B.jobs())for(const p of (j.photos||[]))used.add(p.id);
  const ids=await allIds();for(const id of ids||[])if(!used.has(id)){await delPhoto(id);const u=URLS.get(id);if(u){URL.revokeObjectURL(u);URLS.delete(id);}}}catch(e){}
}

/* ---------- Visning av ett bilde ---------- */
let viewer=null,vState={job:null,id:null};
function openViewer(id){
 const j=B.current();if(!j)return;vState={job:j.id,id};
 if(!viewer){viewer=doc.createElement('dialog');viewer.className='jp-dialog';doc.body.appendChild(viewer);
  viewer.addEventListener('click',e=>{if(e.target===viewer)viewer.close();});
  viewer.addEventListener('input',e=>{if(e.target.id==='jp-notefield'){const jj=B.job(vState.job),p=jj&&(jj.photos||[]).find(x=>x.id===vState.id);if(p){p.note=e.target.value.slice(0,200);B.update(jj);}}});
  viewer.addEventListener('close',()=>{const j=B.current();if(j&&j.id===vState.job)repaintPhotos(j);});
 }
 paintViewer();if(!viewer.open){try{viewer.showModal();}catch(e){viewer.setAttribute('open','');}}
}
async function paintViewer(confirm){
 const j=B.job(vState.job);if(!j){viewer.close();return;}
 const ph=j.photos||[],i=ph.findIndex(p=>p.id===vState.id);if(i<0){viewer.close();return;}
 const p=ph[i];
 viewer.innerHTML=`<div class="jp-view"><div class="jp-view-head"><b>Bilde ${i+1} av ${ph.length}</b><button class="btn sm" type="button" data-jp="close">Lukk</button></div>
 <div class="jp-view-img"><img id="jp-big" alt="${esc(p.note||'Bilde fra jobben')}">${ph.length>1?`<button type="button" class="jp-nav jp-prev" data-jp="prev" aria-label="Forrige bilde">‹</button><button type="button" class="jp-nav jp-next" data-jp="next" aria-label="Neste bilde">›</button>`:''}</div>
 <div class="field"><label for="jp-notefield">Notat til bildet</label><input id="jp-notefield" maxlength="200" value="${esc(p.note||'')}" placeholder="F.eks. «Stoppekran under vasken»" autocomplete="off"></div>
 ${confirm?`<div class="confirm"><p>Slette bildet?</p><button class="btn danger" type="button" data-jp="del-yes">Slett bildet</button><button class="btn" type="button" data-jp="del-no">Avbryt</button></div>`
  :`<div class="actions"><button class="btn" type="button" data-jp="save-img">Lagre på telefonen</button><button class="btn danger" type="button" data-jp="del">Slett bilde</button></div>`}</div>`;
 const u=await urlFor(p.id);const big=viewer.querySelector('#jp-big');if(big){if(u)big.src=u;else big.alt='Bildet ligger ikke på denne enheten';}
}
async function viewerAction(k){
 const j=B.job(vState.job);if(!j)return;const ph=j.photos||[],i=ph.findIndex(p=>p.id===vState.id);
 if(k==='close')viewer.close();
 else if(k==='prev'||k==='next'){if(!ph.length)return;vState.id=ph[(i+(k==='next'?1:-1)+ph.length)%ph.length].id;paintViewer();}
 else if(k==='del')paintViewer(true);
 else if(k==='del-no')paintViewer();
 else if(k==='del-yes'){const id=vState.id;j.photos=ph.filter(p=>p.id!==id);B.update(j);const still=B.jobs().some(x=>(x.photos||[]).some(p=>p.id===id));if(!still){await delPhoto(id).catch(()=>{});const u=URLS.get(id);if(u){URL.revokeObjectURL(u);URLS.delete(id);}}
  if(j.photos.length){vState.id=j.photos[Math.min(i,j.photos.length-1)].id;paintViewer();}else viewer.close();B.toast('Bildet er slettet');}
 else if(k==='save-img'){const rec=await getPhoto(vState.id).catch(()=>null);if(!rec)return;const name=(String(j.title||'jobb').replace(/[^\wæøåÆØÅ -]+/g,'').trim()||'jobb')+'-bilde-'+(i+1)+'.jpg';
  const file=new File([rec.blob],name,{type:'image/jpeg'});
  if(navigator.canShare&&navigator.canShare({files:[file]})){navigator.share({files:[file],title:name}).catch(()=>{});}
  else{const a=doc.createElement('a');a.href=URL.createObjectURL(rec.blob);a.download=name;doc.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1500);}}
}

/* ---------- Del jobben ---------- */
let shareDlg=null,SH={busy:false,link:'',err:'',prices:true,photos:true,from:''};
function shareButtonHTML(){return (auth()&&auth().enabled)?`<button class="btn" type="button" data-jp="share">Del jobben med en kollega</button>`:'';}
function myName(){const a=auth();if(!a)return '';const u=a.user&&a.user();return (u&&(u.name||u.email))||(a.guestName&&a.guestName())||'';}
function openShare(){
 const j=B.current();if(!j)return;
 SH={busy:false,link:'',err:'',prices:true,photos:true,from:SH.from||myName(),job:j.id,code:''};
 if(!shareDlg){shareDlg=doc.createElement('dialog');shareDlg.className='jp-dialog jp-share';doc.body.appendChild(shareDlg);
  shareDlg.addEventListener('click',e=>{if(e.target===shareDlg)shareDlg.close();});
  shareDlg.addEventListener('change',e=>{if(e.target.name==='prices')SH.prices=e.target.checked;if(e.target.name==='photos')SH.photos=e.target.checked;});
  shareDlg.addEventListener('input',e=>{if(e.target.name==='from')SH.from=e.target.value;});
 }
 paintShare();try{shareDlg.showModal();}catch(e){shareDlg.setAttribute('open','');}
}
function paintShare(){
 const j=B.job(SH.job);if(!j){shareDlg.close();return;}
 const n=(j.photos||[]).length,title=j.title||'Jobb uten navn';
 shareDlg.innerHTML=`<div class="jp-view"><div class="jp-view-head"><div><p class="eyebrow">DEL JOBBEN</p><h2>«${esc(title)}»</h2></div><button class="btn sm" type="button" data-jp="close-share">Lukk</button></div>
 ${SH.link?`<p>Lenken er klar. Send den til kollegaen din. Når de åpner den, får de sin egen kopi av jobben.</p>
  <div class="jp-link"><input readonly value="${esc(SH.link)}" aria-label="Lenke til jobben" id="jp-linkfield"><button class="btn primary" type="button" data-jp="copy-link">Kopier</button></div>
  <div class="actions">${navigator.share?'<button class="btn" type="button" data-jp="native-share">Del med …</button>':''}<a class="btn" href="sms:?&body=${encodeURIComponent(shareText(title))}">SMS</a><a class="btn" href="mailto:?subject=${encodeURIComponent('Jobb fra Rørkassa: '+title)}&body=${encodeURIComponent(shareText(title))}">E-post</a></div>
  <p class="hint">Lenken virker i 30 dager. Endringer du gjør etterpå, kommer ikke med – del på nytt om du vil sende en ny versjon.</p>`
 :`<p class="hint">Kollegaen får en lenke og sin egen kopi av jobben med materiallisten${n?' og bildene':''}. De trenger ikke bruker.</p>
  <div class="field"><label for="jp-from">Fra</label><input id="jp-from" name="from" maxlength="60" value="${esc(SH.from)}" placeholder="Navnet ditt" autocomplete="name"></div>
  <label class="jp-check"><input type="checkbox" name="prices"${SH.prices?' checked':''}> <span>Ta med priser, påslag og timer</span></label>
  ${n?`<label class="jp-check"><input type="checkbox" name="photos"${SH.photos?' checked':''}> <span>Ta med bildene (${n})</span></label>`:''}
  ${SH.err?`<p class="inline-error" role="alert">${esc(SH.err)}</p>`:''}
  <div class="actions"><button class="btn primary" type="button" data-jp="make-link"${SH.busy?' disabled':''}>${SH.busy?esc(SH.busy):'Lag delingslenke'}</button></div>`}</div>`;
}
const shareText=title=>`Her er jobben «${title}» fra Rørkassa${SH.from?' (fra '+SH.from+')':''}. Åpne lenken, så får du din egen kopi med deler${SH.photos?' og bilder':''}:\n${SH.link}`;
async function makeLink(){
 const j=B.job(SH.job);if(!j||SH.busy)return;
 const a=auth();if(!a||!a.rpc){SH.err='Deling virker ikke her.';paintShare();return;}
 if(!navigator.onLine){SH.err='Du er uten nett. Prøv igjen når du har dekning.';paintShare();return;}
 SH.err='';SH.busy='Pakker jobben …';paintShare();
 try{
  const job={title:j.title||'',kunde:j.kunde||'',adresse:j.adresse||'',dato:j.dato||'',merknad:j.merknad||'',mva:j.mva||'',
   lines:(j.lines||[]).map(l=>{const o={nrf:l.nrf||'',navn:l.navn||'',ant:l.ant||'',enhet:l.enhet||'stk'};if(SH.prices){o.innpris=l.innpris||'';o.paslag=l.paslag||'';}return o;})};
  if(SH.prices){job.timer=j.timer||'';job.timepris=j.timepris||'';}
  const payload={app:'rorkassa',v:1,from:String(SH.from||'').trim().slice(0,60),job,photos:[]};
  const ph=SH.photos?(j.photos||[]):[];
  let side=SHARE_SIDE,q=.62,dropped=0;
  for(let pass=0;pass<3;pass++){
   payload.photos=[];
   for(let i=0;i<ph.length;i++){SH.busy=`Gjør klar bilde ${i+1} av ${ph.length} …`;paintShare();const rec=await getPhoto(ph[i].id).catch(()=>null);if(!rec)continue;payload.photos.push({d:await forShare(rec.blob,side,q),note:ph[i].note||''});}
   if(JSON.stringify(payload).length<3.6e6)break;
   side=Math.round(side*.72);q=Math.max(.42,q-.1);
  }
  while(JSON.stringify(payload).length>3.6e6&&payload.photos.length){payload.photos.pop();dropped++;}
  SH.busy='Lager lenken …';paintShare();
  const out=await a.rpc('rk_share_job',{p_data:payload,p_guest:a.uid&&a.uid()?null:(a.guestId?a.guestId():null)});
  if(!out||out.error){SH.err=out&&out.error==='busy'?'Du har delt mange jobber i dag. Prøv igjen i morgen.':out&&out.error==='too_big'?'Jobben ble for stor. Prøv uten bilder.':out&&out.error==='full'?'Delingen er full akkurat nå. Si fra til Torbjørn.':'Lenken kunne ikke lages. Prøv igjen.';SH.busy=false;paintShare();return;}
  SH.code=out.code;SH.link=location.origin+location.pathname+'#delt='+out.code;SH.busy=false;track('del-jobb');paintShare();
  if(dropped)B.toast(`${dropped} ${dropped===1?'bilde ble':'bilder ble'} ikke med fordi jobben ble for stor`);
 }catch(e){SH.busy=false;SH.err=/Failed to fetch|NetworkError|offline/i.test(e&&e.message||'')?'Fikk ikke kontakt. Sjekk nettet og prøv igjen.':(e&&e.message||'Lenken kunne ikke lages.');paintShare();}
}

/* ---------- Åpne en delt jobb (#delt=KODE) ---------- */
let impDlg=null,IMP=null;
const codeFromHash=()=>{const m=/^#delt=([A-Za-z0-9-]{6,14})$/.exec(location.hash||'');return m?m[1].replace(/-/g,'').toUpperCase():null;};
function clearHash(to){try{history.replaceState(null,'',location.pathname+location.search+'#'+(to||'jobber'));}catch(e){}}
async function checkHash(){
 const code=codeFromHash();if(!code||!B)return;
 const a=auth();if(a&&a.isLocked&&a.isLocked()){setTimeout(checkHash,600);return;}
 if(IMP&&IMP.code===code)return;
 IMP={code,state:'loading'};showImport();
 try{const out=await a.rpc('rk_get_shared_job',{p_code:code});
  if(!out||!out.data||!out.data.job){IMP.state='missing';}
  else{IMP.state='ready';IMP.data=out.data;IMP.created=out.created_at;IMP.expires=out.expires_at;}
 }catch(e){IMP.state='error';}
 paintImport();
}
function showImport(){
 if(!impDlg){impDlg=doc.createElement('dialog');impDlg.className='jp-dialog jp-import';doc.body.appendChild(impDlg);
  impDlg.addEventListener('cancel',()=>{clearHash('jobber');IMP=null;});}
 paintImport();if(!impDlg.open){try{impDlg.showModal();}catch(e){impDlg.setAttribute('open','');}}
}
function paintImport(){
 if(!impDlg||!IMP)return;
 const d=IMP.data,job=d&&d.job,done=(rd(DONE)||[]).includes(IMP.code);
 let body;
 if(IMP.state==='loading')body='<p class="jp-loading"><span class="ss-spin" aria-hidden="true"></span> Henter jobben …</p>';
 else if(IMP.state==='missing')body='<p>Fant ikke jobben. Lenken kan være utløpt (de virker i 30 dager) eller skrevet feil.</p><div class="actions"><button class="btn primary" type="button" data-jp="imp-cancel">OK</button></div>';
 else if(IMP.state==='error')body='<p>Fikk ikke kontakt. Sjekk nettet og prøv igjen.</p><div class="actions"><button class="btn primary" type="button" data-jp="imp-retry">Prøv igjen</button><button class="btn" type="button" data-jp="imp-cancel">Avbryt</button></div>';
 else{
  const lines=Array.isArray(job.lines)?job.lines:[],photos=Array.isArray(d.photos)?d.photos:[];
  body=`<p>${d.from?`<b>${esc(d.from)}</b> har delt en jobb med deg.`:'Noen har delt en jobb med deg.'}</p>
  <div class="jp-imp-card"><h3>${esc(job.title||'Jobb uten navn')}</h3>${job.kunde||job.adresse?`<p class="hint">${esc([job.kunde,job.adresse].filter(Boolean).join(' · '))}</p>`:''}
  <p class="jp-imp-meta"><span>${lines.length} ${lines.length===1?'materiallinje':'materiallinjer'}</span>${photos.length?`<span>${photos.length} ${photos.length===1?'bilde':'bilder'}</span>`:''}${job.timer?`<span>${esc(job.timer)} timer</span>`:''}</p>
  ${lines.length?`<ul class="jp-imp-lines">${lines.slice(0,6).map(l=>`<li>${esc(l.navn||'Uten beskrivelse')}<small>${esc(l.ant||'')} ${esc(l.enhet||'')}${l.nrf?' · NRF '+esc(l.nrf):''}</small></li>`).join('')}${lines.length>6?`<li class="hint">… og ${lines.length-6} til</li>`:''}</ul>`:''}</div>
  ${done?'<p class="hint">Du har lagt til denne jobben før. Legger du den til igjen, får du en ny kopi.</p>':''}
  ${IMP.err?`<p class="inline-error" role="alert">${esc(IMP.err)}</p>`:''}
  <div class="actions"><button class="btn primary" type="button" data-jp="imp-yes"${IMP.busy?' disabled':''}>${IMP.busy?'Legger til …':'Legg til i mine jobber'}</button><button class="btn" type="button" data-jp="imp-cancel">Avbryt</button></div>
  <p class="hint">Du får din egen kopi. Endringer du gjør, påvirker ikke jobben til den som delte.</p>`;
 }
 impDlg.innerHTML=`<div class="jp-view"><div class="jp-view-head"><div><p class="eyebrow">DELT JOBB</p><h2>Jobb fra en kollega</h2></div></div>${body}</div>`;
}
async function importJob(){
 if(!IMP||IMP.state!=='ready'||IMP.busy)return;IMP.busy=true;IMP.err='';paintImport();
 const d=IMP.data,job=d.job,str=(v,n)=>String(v==null?'':v).slice(0,n);
 try{
  const j=B.create({title:str(job.title,120)||'Delt jobb',kunde:str(job.kunde,120),adresse:str(job.adresse,200),dato:str(job.dato,10),
   merknad:str(job.merknad,4000)+(d.from&&!String(job.merknad||'').includes('Delt av ')?`${job.merknad?'\n':''}Delt av ${str(d.from,60)}.`:''),
   timer:str(job.timer,12),timepris:str(job.timepris,12),mva:str(job.mva,6)||undefined,
   lines:(Array.isArray(job.lines)?job.lines:[]).slice(0,500).map(l=>({nrf:str(l.nrf,20),navn:str(l.navn,200),ant:str(l.ant,12)||'1',enhet:str(l.enhet,10)||'stk',innpris:str(l.innpris,14),paslag:str(l.paslag,8)}))});
  const photos=Array.isArray(d.photos)?d.photos.slice(0,MAX_PHOTOS):[];j.photos=[];let lost=0;
  for(const p of photos){try{if(!/^data:image\/(jpeg|png|webp);base64,/.test(p.d||''))throw 0;const blob=await dataURLToBlob(p.d);const id=newId();await putPhoto({id,blob,at:Date.now()});j.photos.push({id,at:Date.now(),note:str(p.note,200)});}catch(e){lost++;}}
  B.update(j);
  const list=rd(DONE)||[];if(!list.includes(IMP.code)){list.push(IMP.code);wr(DONE,list.slice(-50));}
  track('apnet-delt-jobb');
  impDlg.close();IMP=null;B.open(j.id);B.toast(lost?`Jobben er lagt til, men ${lost} ${lost===1?'bilde':'bilder'} kunne ikke lagres`:'Jobben er lagt til i Jobber');
 }catch(e){IMP.busy=false;IMP.err='Jobben kunne ikke legges til: '+(e&&e.message||'ukjent feil');paintImport();}
}

/* ---------- Hendelser ---------- */
doc.addEventListener('click',e=>{
 const b=e.target.closest&&e.target.closest('[data-jp]');if(!b||!B)return;
 const k=b.dataset.jp;
 if(k==='open'){openViewer(b.dataset.id);return;}
 if(['close','prev','next','del','del-no','del-yes','save-img'].includes(k)){viewerAction(k);return;}
 if(k==='share'){openShare();return;}
 if(k==='close-share'){shareDlg.close();return;}
 if(k==='make-link'){makeLink();return;}
 if(k==='copy-link'){const f=shareDlg.querySelector('#jp-linkfield');if(f){f.select();}B.copy(SH.link,'Lenken er kopiert');return;}
 if(k==='native-share'){const j=B.job(SH.job);navigator.share({title:'Jobb fra Rørkassa',text:shareText(j?j.title||'Jobb':'Jobb')}).catch(()=>{});return;}
 if(k==='imp-yes'){importJob();return;}
 if(k==='imp-retry'){const c=IMP&&IMP.code;IMP=null;if(c)checkHash();return;}
 if(k==='imp-cancel'){impDlg.close();IMP=null;clearHash('sok');B.go&&B.go('sok');return;}
});
doc.addEventListener('change',e=>{const t=e.target;if(t&&t.matches&&t.matches('input[data-jp-file]')&&t.files&&t.files.length){const f=Array.from(t.files);t.value='';addFiles(f);}});
addEventListener('hashchange',()=>{if(codeFromHash())checkHash();});

root.RorkassaJobShare={
 connect(b){B=b;setTimeout(checkHash,50);},
 photosHTML,shareButtonHTML,hydrate,cleanup,checkHash,
 _test:{shrink,getPhoto,allIds}
};
})(globalThis);
