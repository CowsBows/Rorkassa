/* Rørkassa 9.4 – «Siste nytt» og «Kommer snart».
   Eieren (super admin) skriver, endrer og sletter sakene rett i vinduet «Nytt i Rørkassa».
   Alle ser sakene. Nye saker vises som et kort øverst på Varesøk til man har sett dem.
   Lagres i Supabase (rk_news) og huskes på enheten, så det virker uten nett også. */
(function(root){
'use strict';
const doc=root.document;
const CACHE='rorkassa.nyheter.v1',SEEN='rorkassa.nyheterSett.v1';
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rd=k=>{try{return JSON.parse(localStorage.getItem(k)||'null');}catch(e){return null;}};
const wr=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v));}catch(e){}};
const auth=()=>root.RorkassaAuth||null;
const isSuper=()=>{const a=auth();return !!(a&&a.isSuper&&a.isSuper());};
const N={items:Array.isArray(rd(CACHE))?rd(CACHE):[],loaded:false,tab:'nytt',edit:null,err:'',busy:false,confirm:null};
const date=s=>{try{return new Date(s).toLocaleDateString('nb-NO',{day:'numeric',month:'long',year:'numeric'});}catch(e){return '';}};
const visible=()=>N.items.filter(i=>i.published!==false);
const seenAt=()=>rd(SEEN)||0;
const unseen=()=>visible().filter(i=>new Date(i.created_at).getTime()>seenAt());
// Første gang noen åpner Rørkassa, regnes gamle saker som sett (ellers får nye brukere en vegg av «nytt»).
if(!rd(SEEN))wr(SEEN,Date.now()-14*864e5);
function markSeen(){const max=Math.max(Date.now(),...visible().map(i=>new Date(i.created_at).getTime()));wr(SEEN,max);paintBadges();}
const text=s=>esc(s).replace(/\n{2,}/g,'</p><p>').replace(/\n/g,'<br>');

async function load(){
 const a=auth();if(!a||!a.enabled||!a.rpc)return;
 try{const out=await a.rpc('rk_list_news',{});if(Array.isArray(out)){N.items=out;N.loaded=true;wr(CACHE,out.filter(i=>i.published!==false));paintBadges();paintBanner();if(dlg&&dlg.open)paint();}}
 catch(e){}
}

/* ---------- Kort på Varesøk ---------- */
function bannerHTML(){
 const u=unseen().sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
 return `<div id="rk-news-banner">${u.length?bannerInner(u):''}</div>`;
}
function bannerInner(u){
 const first=u[0],kind=first.kind==='kommer'?'KOMMER SNART':'NYTT I RØRKASSA';
 return `<section class="nw-banner" aria-label="Nytt i Rørkassa"><span class="nw-dot" aria-hidden="true"></span><div class="nw-b-text"><p class="eyebrow">${kind}${u.length>1?` · ${u.length} nye saker`:''}</p><b>${esc(first.title)}</b></div>
 <div class="nw-b-act"><button class="btn sm primary" type="button" data-nw="open" data-tab="${first.kind}">Les mer</button><button class="btn sm" type="button" data-nw="dismiss" aria-label="Skjul til det kommer noe nytt">Skjul</button></div></section>`;
}
function paintBanner(){const el=doc.getElementById('rk-news-banner');if(el){const u=unseen().sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));el.innerHTML=u.length?bannerInner(u):'';}}

/* ---------- Knapper i menyen og nederst på siden ---------- */
const ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h13a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M19 9h1a1 1 0 0 1 1 1v8a2 2 0 0 1-2 2"/><path d="M8 9h7M8 13h7M8 17h4"/></svg>';
function addButtons(){
 const side=doc.querySelector('.side-bottom');
 if(side&&!side.querySelector('.nw-side')){const b=doc.createElement('button');b.type='button';b.className='fb-side nw-side';b.dataset.nw='open';b.innerHTML=`${ICON}<span>Nytt og kommer snart</span><span class="nw-count" hidden></span>`;side.insertBefore(b,side.firstChild);}
 const foot=doc.querySelector('.crew-footer');
 if(foot&&!foot.querySelector('.nw-foot')){const p=doc.createElement('p');p.className='nw-foot';p.innerHTML=`<button class="rk-link" type="button" data-nw="open">${ICON} Hva er nytt, og hva kommer i Rørkassa?</button>`;const fb=foot.querySelector('.fb-foot');fb?fb.before(p):foot.appendChild(p);}
 paintBadges();
}
function paintBadges(){const n=unseen().length;doc.querySelectorAll('.nw-count').forEach(el=>{el.hidden=!n;el.textContent=n?String(n):'';});}

/* ---------- Vinduet ---------- */
let dlg=null;
function open(tab){
 if(!dlg){dlg=doc.createElement('dialog');dlg.className='jp-dialog nw-dialog';dlg.setAttribute('aria-label','Nytt i Rørkassa');doc.body.appendChild(dlg);
  dlg.addEventListener('click',e=>{if(e.target===dlg)close();});
  dlg.addEventListener('close',()=>{N.edit=null;N.err='';N.confirm=null;});
 }
 if(tab)N.tab=tab;
 paint();try{dlg.showModal();}catch(e){dlg.setAttribute('open','');}
 markSeen();paintBanner();load();
 try{root.RorkassaActivity&&root.RorkassaActivity.action('nytt');}catch(e){}
}
function close(){if(dlg&&dlg.open){try{dlg.close();}catch(e){dlg.removeAttribute('open');}}}
function itemHTML(i,sup){
 const fresh=new Date(i.created_at).getTime()>Date.now()-14*864e5;
 if(N.confirm===i.id)return `<li class="nw-item"><p><b>Slette «${esc(i.title)}»?</b></p><div class="actions"><button class="btn danger sm" type="button" data-nw="del-yes" data-id="${i.id}">Slett</button><button class="btn sm" type="button" data-nw="del-no">Avbryt</button></div></li>`;
 return `<li class="nw-item${i.done?' nw-done':''}${i.published===false?' nw-draft':''}">
  <div class="nw-item-head"><h3>${i.kind==='kommer'&&i.done?'<span class="nw-check" aria-hidden="true">✓</span> ':''}${esc(i.title)}</h3>
  ${i.kind==='nytt'?`<small>${esc(date(i.created_at))}${fresh?' · <span class="nw-new">Ny</span>':''}</small>`:i.done?'<small>Ferdig – ligger i Rørkassa nå</small>':'<small>Planlagt</small>'}
  ${i.published===false?'<span class="pill">Skjult for andre</span>':''}</div>
  ${i.body?`<div class="nw-body"><p>${text(i.body)}</p></div>`:''}
  ${sup?`<div class="nw-admin"><button class="rk-link" type="button" data-nw="edit" data-id="${i.id}">Endre</button><button class="rk-link" type="button" data-nw="del" data-id="${i.id}">Slett</button></div>`:''}</li>`;
}
function formHTML(){
 const e=N.edit||{};
 return `<form class="nw-form stack" id="nw-form" novalidate><h3>${e.id?'Endre sak':'Ny sak'}</h3>
  <div class="seg" role="radiogroup" aria-label="Hvor skal saken stå?">${[['nytt','Siste nytt'],['kommer','Kommer snart']].map(([k,n])=>`<label class="seg-btn${(e.kind||N.tab)===k?' on':''}"><input type="radio" name="kind" value="${k}"${(e.kind||N.tab)===k?' checked':''}> ${n}</label>`).join('')}</div>
  <div class="field"><label for="nw-title">Overskrift</label><input id="nw-title" name="title" maxlength="120" value="${esc(e.title||'')}" placeholder="F.eks. «Nå kan du dele jobber»" required></div>
  <div class="field"><label for="nw-body">Tekst</label><textarea id="nw-body" name="body" rows="4" maxlength="2000" placeholder="Kort om hva det er og hvordan man bruker det.">${esc(e.body||'')}</textarea></div>
  <label class="jp-check"><input type="checkbox" name="published"${e.published===false?'':' checked'}> <span>Vis for alle</span></label>
  <label class="jp-check nw-done-check"${(e.kind||N.tab)==='kommer'?'':' hidden'}><input type="checkbox" name="done"${e.done?' checked':''}> <span>Ferdig (er kommet i Rørkassa)</span></label>
  ${N.err?`<p class="inline-error" role="alert">${esc(N.err)}</p>`:''}
  <div class="actions"><button class="btn primary" type="submit"${N.busy?' disabled':''}>${N.busy?'Lagrer …':e.id?'Lagre endringer':'Publiser'}</button><button class="btn" type="button" data-nw="cancel">Avbryt</button></div></form>`;
}
function paint(){
 if(!dlg)return;
 const sup=isSuper(),list=(sup?N.items:visible()).filter(i=>i.kind===N.tab);
 const sorted=N.tab==='kommer'?list.sort((a,b)=>(a.done-b.done)||new Date(b.created_at)-new Date(a.created_at)):list.sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));
 const cnt=k=>(sup?N.items:visible()).filter(i=>i.kind===k).length;
 dlg.innerHTML=`<div class="jp-view"><div class="jp-view-head"><div><p class="eyebrow">RØRKASSA</p><h2>Nytt og kommer snart</h2></div><button class="btn sm" type="button" data-nw="close">Lukk</button></div>
 <div class="seg nw-tabs" role="tablist">${[['nytt','Siste nytt'],['kommer','Kommer snart']].map(([k,n])=>`<button type="button" role="tab" class="seg-btn${N.tab===k?' on':''}" aria-selected="${N.tab===k}" data-nw="tab" data-tab="${k}">${n} <span class="nw-tabcount">${cnt(k)}</span></button>`).join('')}</div>
 ${sup?(N.edit?formHTML():`<button class="btn" type="button" data-nw="new">+ Skriv ${N.tab==='kommer'?'noe som kommer':'en nyhet'}</button>`):''}
 ${sorted.length?`<ul class="nw-list">${sorted.map(i=>itemHTML(i,sup)).join('')}</ul>`:`<p class="hint">${N.tab==='kommer'?'Ingenting på planen akkurat nå.':'Ingen nyheter ennå.'}</p>`}
 <div class="nw-foot-box"><p><b>Savner du noe i Rørkassa?</b> Si fra, så havner det kanskje under «Kommer snart».</p><button class="btn sm" type="button" data-nw="feedback">Gi tilbakemelding</button></div></div>`;
 if(N.edit)setTimeout(()=>{const f=dlg.querySelector('#nw-title');if(f&&!f.value)f.focus();},30);
}
async function save(form){
 const a=auth(),fd=new FormData(form),e=N.edit||{};
 const args={p_id:e.id||null,p_kind:fd.get('kind')||N.tab,p_title:String(fd.get('title')||'').trim(),p_body:String(fd.get('body')||'').trim(),p_published:!!fd.get('published'),p_done:fd.get('kind')==='kommer'&&!!fd.get('done')};
 if(args.p_title.length<2){N.err='Skriv en overskrift.';paint();return;}
 N.busy=true;N.err='';N.edit={id:e.id,kind:args.p_kind,title:args.p_title,body:args.p_body,published:args.p_published,done:args.p_done};paint();
 try{await a.rpc('rk_save_news',args);N.edit=null;N.tab=args.p_kind;await load();toast(e.id?'Saken er endret':'Saken er publisert');}
 catch(err){N.err=/super admin/i.test(err.message)?'Bare eieren kan skrive her.':(err.message||'Kunne ikke lagre. Sjekk nettet.');}
 N.busy=false;paint();
}
async function del(id){
 try{await auth().rpc('rk_delete_news',{p_id:Number(id)});N.items=N.items.filter(i=>String(i.id)!==String(id));N.confirm=null;await load();toast('Saken er slettet');}
 catch(e){toast('Kunne ikke slette. Sjekk nettet.');}
 paint();
}
function toast(msg){const t=doc.getElementById('toast');if(t){t.textContent=msg;t.hidden=false;clearTimeout(toast._t);toast._t=setTimeout(()=>{t.hidden=true;},2800);}}

doc.addEventListener('click',e=>{
 const b=e.target.closest&&e.target.closest('[data-nw]');if(!b)return;
 const k=b.dataset.nw;
 if(k==='open'){e.preventDefault();open(b.dataset.tab);}
 else if(k==='dismiss'){markSeen();paintBanner();}
 else if(k==='close')close();
 else if(k==='tab'){N.tab=b.dataset.tab;N.edit=null;N.err='';N.confirm=null;paint();}
 else if(k==='new'){N.edit={kind:N.tab};N.err='';paint();}
 else if(k==='edit'){const i=N.items.find(x=>String(x.id)===b.dataset.id);if(i){N.edit={...i};N.err='';paint();}}
 else if(k==='cancel'){N.edit=null;N.err='';paint();}
 else if(k==='del'){N.confirm=Number(b.dataset.id);paint();}
 else if(k==='del-no'){N.confirm=null;paint();}
 else if(k==='del-yes')del(b.dataset.id);
 else if(k==='feedback'){close();root.RorkassaFeedback&&root.RorkassaFeedback.open();}
});
doc.addEventListener('submit',e=>{if(e.target&&e.target.id==='nw-form'){e.preventDefault();save(e.target);}});
doc.addEventListener('change',e=>{const t=e.target;if(t&&t.name==='kind'&&t.closest('#nw-form')){const f=t.closest('#nw-form');f.querySelectorAll('.seg-btn').forEach(l=>l.classList.toggle('on',l.contains(t)));const d=f.querySelector('.nw-done-check');if(d)d.hidden=t.value!=='kommer';}});

function checkHash(){if(location.hash==='#nytt'){try{history.replaceState(null,'',location.pathname+location.search+'#sok');root.dispatchEvent(new HashChangeEvent('hashchange'));}catch(e){}open('nytt');}}
function start(){addButtons();setTimeout(addButtons,1500);load();root.addEventListener('hashchange',checkHash);checkHash();doc.addEventListener('rorkassa-auth',()=>load());}
root.RorkassaNews={open,close,bannerHTML,reload:load};
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',start);else start();
})(globalThis);
