/* Finn delen med bilde (versjon 8.7).
   Ta bilde av en del du ikke vet navnet eller størrelsen på. Bildet gjøres mindre på telefonen
   og sendes til Supabase-funksjonen «finn-del», som spør en AI (Claude) hva delen trolig er.
   Svaret gir forslag med størrelse, materiale og tilkobling, og søket finner lignende deler
   hos grossistene. Bildene lagres ikke. Krever innlogging (AI-en koster penger per bilde).
   «Mål delen» virker uten innlogging og uten nett: skriv målet fra skyvelæra, så vises
   nærmeste standardstørrelser. */
(function(root){
'use strict';
const doc=document;
const MAX_IMG=3,MAX_SIDE=1280,QUALITY=.82;

/* ---------- Hjelpere ---------- */
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{const n=parseFloat(String(v==null?'':v).replace(',','.').replace(/[^\d.]/g,''));return Number.isFinite(n)?n:null;};
const fmt=n=>String(Math.round(n*100)/100).replace('.',',');
const ICON={
 camera:'<path d="M4 8h3l1.6-2.4A1.5 1.5 0 0 1 9.9 5h4.2a1.5 1.5 0 0 1 1.3.6L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 x:'<path d="M6 6l12 12M18 6 6 18"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
 ruler:'<path d="m3 16 13-13 5 5L8 21zM7 12l3 3M11 8l2 2M15 4l3 3"/>',
 user:'<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
 down:'<path d="M12 5v14m0 0-5-5m5 5 5-5"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
 spark:'<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>'
};
const ic=(n,cls='ico')=>`<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]||''}</svg>`;
const Auth=()=>root.RorkassaAuth;
const loggedIn=()=>!!(Auth()&&Auth().enabled&&Auth().isLoggedIn&&Auth().isLoggedIn());

/* ---------- Standardmål for «Mål delen» ---------- */
// Utvendig diameter i mm. Gjengene er utvendig gjengediameter (BSP), som i Gjenger-verktøyet.
const STD=[
 ...[10,12,15,18,22,28,35,42,54].map(d=>({d,txt:`${d} mm kobberrør / pressrør`,sok:`${d} mm`})),
 ...[16,20,25,32,40,50,63].map(d=>({d,txt:`${d} mm komposittrør`,sok:`komposittrør ${d}`})),
 ...[32,40,50,75,110].map(d=>({d,txt:`${d} mm avløpsrør (PP/PVC)`,sok:`avløp ${d}`})),
 ...[['1/8″',9.73,'1/8'],['1/4″',13.16,'1/4'],['3/8″',16.66,'3/8'],['1/2″ (DN15)',20.96,'1/2'],['3/4″ (DN20)',26.44,'3/4'],['1″ (DN25)',33.25,'1'],['1 1/4″ (DN32)',41.91,'1 1/4'],['1 1/2″ (DN40)',47.80,'1 1/2'],['2″ (DN50)',59.61,'2']].map(([t,d,s])=>({d,txt:`${t} utvendig gjenge`,sok:`${s}"`})),
 ...[['DN15',21.3],['DN20',26.9],['DN25',33.7],['DN32',42.4],['DN40',48.3],['DN50',60.3]].map(([t,d])=>({d,txt:`${t} stålrør (${fmt(d)} mm)`,sok:t}))
];
function sizeMatches(v){
 const mm=num(v);if(!(mm>3&&mm<200))return [];
 return STD.map(s=>({...s,diff:Math.abs(s.d-mm)})).filter(s=>s.diff<=Math.max(1.2,mm*.04)).sort((a,b)=>a.diff-b.diff).slice(0,4);
}

/* ---------- Tilstand ---------- */
const P={open:false,images:[],note:'',measured:'',status:'idle',result:null,error:'',code:'',searched:'',used:0,limit:0};
let app=null,seq=0;

/* ---------- Bilder: gjør mindre før opplasting ---------- */
function loadImage(file){
 return new Promise((res,rej)=>{
  const url=URL.createObjectURL(file),img=new Image();
  img.onload=()=>res({img,url});
  img.onerror=()=>{URL.revokeObjectURL(url);rej(Error('Bildet kunne ikke åpnes. Prøv et annet bilde.'));};
  img.src=url;
 });
}
async function prepare(file){
 if(!file||!/^image\//.test(file.type||'image/'))throw Error('Velg et bilde.');
 const {img,url}=await loadImage(file);
 const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
 if(!w||!h){URL.revokeObjectURL(url);throw Error('Bildet kunne ikke leses.');}
 const k=Math.min(1,MAX_SIDE/Math.max(w,h)),cw=Math.round(w*k),ch=Math.round(h*k);
 const c=doc.createElement('canvas');c.width=cw;c.height=ch;
 const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,cw,ch);g.drawImage(img,0,0,cw,ch);
 const data=c.toDataURL('image/jpeg',QUALITY).split(',')[1]||'';
 if(!data){URL.revokeObjectURL(url);throw Error('Bildet kunne ikke gjøres klart.');}
 return {id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),url,data,type:'image/jpeg'};
}
function dropImage(id){
 const i=P.images.findIndex(x=>x.id===id);if(i<0)return;
 try{URL.revokeObjectURL(P.images[i].url);}catch(e){}
 P.images.splice(i,1);
}
function clearAll(){P.images.forEach(x=>{try{URL.revokeObjectURL(x.url);}catch(e){}});P.images=[];P.result=null;P.status='idle';P.error='';P.code='';P.searched='';}

/* ---------- Spør AI-en ---------- */
async function identify(){
 if(!P.images.length){P.error='Ta eller velg et bilde først.';P.status='error';paint();return;}
 if(!loggedIn()){P.status='idle';paint();return;}
 const my=++seq;P.status='busy';P.error='';P.code='';paint();
 try{
  const out=await Auth().callFunction('finn-del',{images:P.images.map(x=>({data:x.data,type:x.type})),note:P.note.trim().slice(0,400),measured:P.measured?`${P.measured} mm utvendig diameter`:''});
  if(my!==seq)return;
  P.result=out.result||null;P.used=out.used||0;P.limit=out.limit||0;P.status='done';
  const top=P.result&&P.result.kandidater&&P.result.kandidater[0];
  if(top&&P.result.er_vvs_del!==false){P.searched=top.sok;if(app&&app.search)app.search(top.sok);}
  paint();
  doc.getElementById('delfoto-result')?.scrollIntoView({behavior:'smooth',block:'start'});
 }catch(e){
  if(my!==seq)return;
  P.status='error';P.code=e.code||'';P.error=e.message||'Noe gikk galt. Prøv igjen.';paint();
 }
}

/* ---------- Visning ---------- */
const SURE={sikker:['Sikker','good'],trolig:['Trolig','ok'],usikker:['Usikker','warn'],ukjent:['Ukjent størrelse','warn']};
function triggerHTML(){
 // Kamera-knappen i søkefeltet. Innlogget: åpner kamera/bilder med en gang.
 if(loggedIn())return `<label class="delfoto-trigger" title="Finn delen med bilde">${ic('camera')}<span class="sr-only">Ta bilde av delen</span><input type="file" accept="image/*" data-delfoto-file="1" class="sr-only" tabindex="-1"></label>`;
 return `<button type="button" class="delfoto-trigger" data-delfoto="open" title="Finn delen med bilde" aria-label="Finn delen med bilde">${ic('camera')}</button>`;
}
function chipHTML(){
 return `<button type="button" class="example-chip delfoto-chip" data-delfoto="open">${ic('camera')} Vet ikke hva delen heter? Ta bilde</button>`;
}
function measureHTML(){
 const m=sizeMatches(P.measured);
 return `<div class="delfoto-measure"><label for="delfoto-mm">${ic('ruler')} Mål med skyvelære <span class="u">(valgfritt)</span></label><div class="delfoto-mm-row"><input id="delfoto-mm" inputmode="decimal" autocomplete="off" placeholder="Utvendig mål, f.eks. 21" value="${esc(P.measured)}" maxlength="8"><span>mm</span></div><div id="delfoto-mm-out" class="delfoto-mm-out" aria-live="polite">${mmOutHTML(m)}</div></div>`;
}
function mmOutHTML(m){
 if(!P.measured)return '<p class="hint">Mål utvendig diameter på røret eller gjengen. Da blir størrelsen mye sikrere.</p>';
 if(!m.length)return `<p class="hint">Fant ingen standardstørrelse nær ${esc(P.measured)} mm. Mål på nytt, rett over gjengen eller røret.</p>`;
 return `<p class="hint">Nærmeste standardmål for ${esc(P.measured)} mm:</p><ul class="delfoto-mm-list">${m.map(s=>`<li><b>${esc(s.txt)}</b><small>${s.diff<.3?'passer':'avvik '+fmt(s.diff)+' mm'}</small></li>`).join('')}</ul>`;
}
function loginHTML(){
 const on=Auth()&&Auth().enabled;
 return `<div class="delfoto-login">${ic('user')}<div><b>Logg inn for å bruke bildesøket</b><p>AI-en som kjenner igjen delen koster litt per bilde, så bildesøket er for innloggede brukere. Ny bruker trenger en engangskode. Alt annet i Rørkassa virker uten innlogging.</p>${on?`<div class="actions"><button class="btn primary" type="button" data-delfoto="login">Logg inn</button><button class="btn" type="button" data-delfoto="signup">Ny bruker</button></div>`:''}</div></div>`;
}
function thumbsHTML(){
 const add=P.images.length<MAX_IMG?`<label class="delfoto-add">${ic(P.images.length?'plus':'camera')}<span>${P.images.length?'Bilde fra en annen vinkel':'Ta bilde eller velg fra bilder'}</span><input type="file" accept="image/*" data-delfoto-file="1" class="sr-only"></label>`:'';
 return `<div class="delfoto-thumbs">${P.images.map((x,i)=>`<figure class="delfoto-thumb"><img src="${esc(x.url)}" alt="Bilde ${i+1} av delen"><button type="button" class="delfoto-x" data-delfoto="remove" data-id="${esc(x.id)}" aria-label="Fjern bilde ${i+1}">${ic('x')}</button></figure>`).join('')}${add}</div>`;
}
function candidateHTML(k,i){
 const sure=SURE[k.storrelse_sikkerhet]||SURE.ukjent,p=Math.max(0,Math.min(100,k.sannsynlighet|0));
 const chips=[k.storrelse?`<span class="delfoto-tag is-${sure[1]}"><b>${esc(k.storrelse)}</b> · ${sure[0].toLowerCase()}</span>`:`<span class="delfoto-tag is-warn">${sure[0]}</span>`,k.materiale&&`<span class="delfoto-tag">${esc(k.materiale)}</span>`,k.tilkobling&&`<span class="delfoto-tag">${esc(k.tilkobling)}</span>`,k.merke&&`<span class="delfoto-tag">${esc(k.merke)}</span>`].filter(Boolean).join('');
 const searches=[k.sok,...(k.sok_alternativ||[])].filter((s,j,a)=>s&&a.indexOf(s)===j);
 return `<li class="delfoto-cand${i===0?' is-top':''}"><div class="delfoto-cand-head"><div><p class="eyebrow">${i===0?'MEST SANNSYNLIG':'KAN OGSÅ VÆRE'}${k.kategori?' · '+esc(k.kategori.toUpperCase()):''}</p><h3>${esc(k.navn)}</h3></div><div class="delfoto-pct" aria-label="Sannsynlighet ${p} prosent"><b>${p} %</b><i style="--p:${p}%"></i></div></div>
 <div class="delfoto-tags">${chips}</div>
 ${k.beskrivelse?`<p class="delfoto-desc">${esc(k.beskrivelse)}</p>`:''}
 ${k.merking_lest?`<p class="delfoto-mark">Merking på delen: <b>${esc(k.merking_lest)}</b></p>`:''}
 <div class="delfoto-search">${searches.map((s,j)=>`<button type="button" class="${j===0?'btn primary':'btn'}${P.searched===s?' is-current':''}" data-delfoto="search" data-q="${esc(s)}">${ic('search')} ${j===0?'Vis lignende deler':esc(s)}</button>`).join('')}</div></li>`;
}
function resultHTML(){
 const r=P.result;if(!r)return '';
 if(r.er_vvs_del===false||!r.kandidater.length)return `<div id="delfoto-result" class="delfoto-result"><div class="delfoto-none">${ic('info')}<div><b>Fant ikke en VVS-del i bildet.</b><p>${esc(r.oppsummering||'Prøv et nytt bilde.')}</p>${r.bedre_bilde?`<p class="hint">${esc(r.bedre_bilde)}</p>`:''}</div></div></div>`;
 return `<div id="delfoto-result" class="delfoto-result">
  ${r.oppsummering?`<p class="delfoto-sum">${ic('spark')}<span>${esc(r.oppsummering)}</span></p>`:''}
  <ol class="delfoto-cands">${r.kandidater.map(candidateHTML).join('')}</ol>
  ${P.searched?`<button type="button" class="delfoto-jump" data-delfoto="jump">${ic('down')} Lignende deler for «${esc(P.searched)}» vises lenger ned</button>`:''}
  ${r.slik_maler_du&&r.slik_maler_du.length?`<div class="delfoto-tips"><h3>Slik blir du sikker</h3><ul>${r.slik_maler_du.map(t=>`<li>${esc(t)}</li>`).join('')}</ul></div>`:''}
  ${r.bedre_bilde?`<p class="hint delfoto-better">${ic('camera')} ${esc(r.bedre_bilde)}</p>`:''}
  ${root.RorkassaSpor?`<button type="button" class="delfoto-ask" data-delfoto="ask">${ic('spark')} Spør Rørkassa videre om denne delen</button>`:''}
  <p class="delfoto-fine">Forslag fra AI ut fra bildet. Sjekk mål og merking før du bestiller.${P.limit?` Du har brukt ${P.used} av ${P.limit} bildesøk i dag.`:''}</p>
 </div>`;
}
function panelHTML(){
 const busy=P.status==='busy',inn=loggedIn();
 return `<section class="delfoto card" aria-labelledby="delfoto-title">
 <div class="delfoto-head"><div><p class="eyebrow">BILDESØK</p><h2 id="delfoto-title">Finn delen med bilde</h2><p class="hint">Vet du ikke hva delen heter eller hvilken størrelse den har? Ta bilde, så får du forslag og lignende deler fra grossistene.</p></div><button type="button" class="btn sm ghost" data-delfoto="close">Lukk</button></div>
 ${inn?`${thumbsHTML()}
 ${P.images.length?'':`<ul class="delfoto-howto"><li>Legg en tommestokk, skyvelære eller et bankkort ved siden av delen.</li><li>Ta bilde av merking og tall på delen, gjerne ett nærbilde.</li><li>Godt lys, rolig hånd, delen midt i bildet.</li></ul>`}
 <div class="field delfoto-note"><label for="delfoto-note">Hva vet du om delen? <span class="u">(valgfritt)</span></label><input id="delfoto-note" maxlength="400" autocomplete="off" placeholder="F.eks. sitter på varmtvannsberederen, kobberrør inn" value="${esc(P.note)}"></div>`:loginHTML()}
 ${measureHTML()}
 ${inn?`<div class="delfoto-go"><button type="button" class="btn primary delfoto-run${busy?' is-busy':''}" data-delfoto="run"${busy||!P.images.length?' disabled':''}>${busy?'<span class="delfoto-spin" aria-hidden="true"></span> Ser på bildet …':`${ic('spark')} ${P.result?'Finn delen på nytt':'Finn delen'}`}</button>${P.images.length||P.result?`<button type="button" class="btn ghost" data-delfoto="reset">Ny del</button>`:''}</div>
 ${P.status==='error'?`<p class="inline-error" role="alert">${esc(P.error)}</p>${P.code==='not_configured'?'<p class="hint">Administrator må legge inn en API-nøkkel i Supabase. Se LES-MEG.txt.</p>':''}`:''}
 <p class="delfoto-privacy">Bildet gjøres mindre på telefonen og sendes til en AI-tjeneste (Anthropic) via Rørkassas server. Det lagres ikke.</p>`:''}
 ${resultHTML()}
 </section>`;
}
function hostHTML(){return `<div id="delfoto" class="delfoto-host">${P.open?panelHTML():''}</div>`;}
function paint(){
 const el=doc.getElementById('delfoto');if(!el)return;
 const f=doc.activeElement,id=f&&f.id,pos=f&&'selectionStart' in f?f.selectionStart:null;
 el.innerHTML=P.open?panelHTML():'';
 if(id&&(id==='delfoto-mm'||id==='delfoto-note')){const n=doc.getElementById(id);if(n){n.focus({preventScroll:true});try{if(pos!=null)n.setSelectionRange(pos,pos);}catch(e){}}}
 doc.querySelectorAll('.delfoto-trigger').forEach(t=>{const fresh=doc.createElement('div');fresh.innerHTML=triggerHTML();t.replaceWith(fresh.firstChild);});
}
function open(scroll=true){
 P.open=true;paint();
 if(scroll)setTimeout(()=>doc.getElementById('delfoto')?.scrollIntoView({behavior:'smooth',block:'start'}),30);
}

/* ---------- Hendelser ---------- */
doc.addEventListener('change',async e=>{
 const t=e.target;if(!t||!t.dataset||!t.dataset.delfotoFile)return;
 const files=[...(t.files||[])].slice(0,MAX_IMG-P.images.length);t.value='';
 if(!files.length)return;
 if(!loggedIn()){open();return;}
 const first=!P.images.length&&!P.result;
 P.open=true;P.status='idle';P.error='';
 for(const f of files){try{P.images.push(await prepare(f));}catch(err){P.status='error';P.error=err.message;}}
 open(first);
 if(first&&P.images.length)identify();
});
doc.addEventListener('input',e=>{
 const t=e.target;
 if(t.id==='delfoto-note')P.note=t.value.slice(0,400);
 if(t.id==='delfoto-mm'){P.measured=t.value.replace(/[^\d.,]/g,'').slice(0,8);const out=doc.getElementById('delfoto-mm-out');if(out)out.innerHTML=mmOutHTML(sizeMatches(P.measured));}
});
doc.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.target.id==='delfoto-note'||e.target.id==='delfoto-mm')){e.preventDefault();if(P.images.length&&loggedIn())identify();else e.target.blur();}});
doc.addEventListener('click',e=>{
 const b=e.target.closest&&e.target.closest('[data-delfoto]');if(!b)return;
 const act=b.dataset.delfoto;
 if(act==='open'){open();return;}
 if(act==='close'){P.open=false;seq++;if(P.status==='busy')P.status='idle';paint();return;}
 if(act==='remove'){dropImage(b.dataset.id);if(!P.images.length&&P.status!=='busy'){P.result=null;P.status='idle';}paint();return;}
 if(act==='reset'){seq++;clearAll();P.note='';P.measured='';paint();return;}
 if(act==='run'){identify();return;}
 if(act==='login'||act==='signup'){Auth()&&Auth().openLogin&&Auth().openLogin(act);return;}
 if(act==='search'){const q=b.dataset.q;P.searched=q;paint();if(app&&app.search)app.search(q,true);return;}
 if(act==='jump'){app&&app.scrollToResults&&app.scrollToResults();return;}
 if(act==='ask'&&root.RorkassaSpor){
  const r=P.result,top=r&&r.kandidater&&r.kandidater[0];
  const what=top?`Bildesøket tror dette er: ${top.navn}${top.storrelse?` (${top.storrelse})`:''}${top.materiale?`, ${top.materiale}`:''}${top.tilkobling?`, ${top.tilkobling}`:''}.`:'';
  root.RorkassaSpor.ask({images:P.images.map(x=>({data:x.data,type:x.type})),text:[what,P.note.trim()?`Jeg skrev: «${P.note.trim()}».`:'','Hva er dette, hva brukes det til, og hva bør jeg passe på ved montering eller bytte?'].filter(Boolean).join(' '),send:false});
  return;
 }
});
doc.addEventListener('rorkassa-auth',()=>{paint();});

/* ---------- Grensesnitt mot app.js ---------- */
root.RorkassaDelfoto={
 connect(b){app=b;},
 triggerHTML,chipHTML,hostHTML,open,
 isOpen:()=>P.open,
 sizeMatches
};
})(globalThis);
