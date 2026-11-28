/* Bygg sammen: one assembly model drawn in 2D and 3D. Parts connect at ports (pipe stop, plug-in end or thread).
   "Passer" is only shown when both sides are documented. Anything unknown is listed as "Må kontrolleres". */
(function(root){
'use strict';
const Data=root.RorkassaAssemblyData;
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mmTxt=n=>Number.isFinite(n)?String(Math.round(n*10)/10).replace('.',','):'–';
const wTxt=n=>Number.isFinite(n)?n.toFixed(1).replace('.',','):'–';
const mTxt=n=>(Math.round(n/10)/100).toLocaleString('nb-NO',{minimumFractionDigits:2,maximumFractionDigits:2});
const numIn=v=>{const n=Number(String(v==null?'':v).replace(/\s/g,'').replace(',','.'));return Number.isFinite(n)?n:null;};
const cap1=t=>t.charAt(0).toUpperCase()+t.slice(1);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const KEY='rorkassa.assembly.v1';

/* ---------- Vector maths (mm, Y up) ---------- */
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len=a=>Math.hypot(a[0],a[1],a[2]),norm=a=>{const l=len(a)||1;return [a[0]/l,a[1]/l,a[2]/l];};
const mv=(m,v)=>[m[0]*v[0]+m[1]*v[1]+m[2]*v[2],m[3]*v[0]+m[4]*v[1]+m[5]*v[2],m[6]*v[0]+m[7]*v[1]+m[8]*v[2]];
const mm3=(a,b)=>{const r=[];for(let i=0;i<3;i++)for(let j=0;j<3;j++)r.push(a[i*3]*b[j]+a[i*3+1]*b[3+j]+a[i*3+2]*b[6+j]);return r;};
const tr=m=>[m[0],m[3],m[6],m[1],m[4],m[7],m[2],m[5],m[8]];
const cols=(a,b,c)=>[a[0],b[0],c[0],a[1],b[1],c[1],a[2],b[2],c[2]];
const I3=[1,0,0,0,1,0,0,0,1];
function axisAngle(ax,deg){const [x,y,z]=norm(ax),t=deg*Math.PI/180,c=Math.cos(t),s=Math.sin(t),k=1-c;return [c+x*x*k,x*y*k-z*s,x*z*k+y*s,y*x*k+z*s,c+y*y*k,y*z*k-x*s,z*x*k-y*s,z*y*k+x*s,c+z*z*k];}
const apply=(M,v)=>add(mv(M.R,v),M.t);
function refFor(dir){const up=[0,1,0];if(Math.abs(dot(dir,up))>.95)return [1,0,0];return norm(sub(up,mul(dir,dot(up,dir))));}
const snap=v=>v.map(x=>Math.abs(x)<1e-9?0:x);

/* ---------- Geometry for each kind: ports and drawable segments ---------- */
const WALL=0.9,SOCK=1.4,BEAD=2.6;
function socket(segs,pos,dir,d,depth){const mouth=add(pos,mul(dir,depth));segs.push({a:pos,b:mouth,r:d/2+SOCK,k:'socket'});const bl=Math.min(5,depth*.28);segs.push({a:sub(mouth,mul(dir,bl+1.2)),b:sub(mouth,mul(dir,1.2)),r:d/2+BEAD,k:'bead'});}
function port(id,label,pos,dir,depth,kind){dir=norm(dir);return {id,label,pos:snap(pos),dir:snap(dir),ref:refFor(dir),depth:depth||0,kind:kind||'socket'};}
function arc(segs,ta,ua,tb,ub,r,k){/* tangent points ta/tb, ua = travel direction at ta, ub = travel direction at tb */
 const th=Math.acos(Math.max(-1,Math.min(1,dot(ua,ub))));if(th<1e-3){segs.push({a:ta,b:tb,r,k});return;}
 const n=norm(sub(ub,mul(ua,dot(ub,ua)))),R=len(sub(tb,ta))/(2*Math.sin(th/2)),C=add(ta,mul(n,R));
 const steps=Math.max(3,Math.round(th/(Math.PI/14)));let prev=ta;
 for(let i=1;i<=steps;i++){const f=th*i/steps,p=i===steps?tb:add(C,add(mul(n,-R*Math.cos(f)),mul(ua,R*Math.sin(f))));segs.push({a:prev,b:p,r,k,round:true});prev=p;}
}
function geometry(kind,p){
 const segs=[],ports=[];const X=[1,0,0],NX=[-1,0,0],Y=[0,1,0];
 if(kind==='pipe'){const h=p.len/2;ports.push(port('a','Ende 1',[-h,0,0],NX,0,'end'),port('b','Ende 2',[h,0,0],X,0,'end'));segs.push({a:[-h,0,0],b:[h,0,0],r:p.d/2,k:'pipe'});}
 else if(kind==='elbow'){
  const th=p.angle*Math.PI/180,db=[Math.cos(th),Math.sin(th),0],ta=[-p.Z,0,0],tb=mul(db,p.Z);
  arc(segs,ta,X,tb,db,p.d/2+WALL,'body');ports.push(port('a','Ende 1',ta,NX,p.depth));socket(segs,ta,NX,p.d,p.depth);
  if(p.spigotB){const tip=mul(db,p.spigotB);segs.push({a:tb,b:tip,r:p.d/2,k:'spigot'});ports.push(port('b','Innstikkende',tip,db,0,'end'));}
  else{ports.push(port('b','Ende 2',tb,db,p.depth));socket(segs,tb,db,p.d,p.depth);}
 }
 else if(kind==='tee'){
  const a=[-p.Z1,0,0],c=[p.Z3,0,0],b=[0,p.Z2,0];
  segs.push({a,b:c,r:Math.max(p.d1,p.d3)/2+WALL,k:'body'},{a:[0,0,0],b,r:p.d2/2+WALL,k:'body'});
  ports.push(port('a','Løp 1',a,NX,p.depth1),port('b','Gren',b,Y,p.depth2),port('c','Løp 2',c,X,p.depth3));
  socket(segs,a,NX,p.d1,p.depth1);socket(segs,b,Y,p.d2,p.depth2);socket(segs,c,X,p.d3,p.depth3);
 }
 else if(kind==='coupling'){
  const g=p.gap/2,a=[-g,0,0],b=[g,0,0];segs.push({a,b,r:Math.max(p.d1,p.d2)/2+SOCK,k:'body'});
  ports.push(port('a',p.d1===p.d2?'Ende 1':p.d1+' mm',a,NX,p.depth1),port('b',p.d1===p.d2?'Ende 2':p.d2+' mm',b,X,p.depth2));
  socket(segs,a,NX,p.d1,p.depth1);socket(segs,b,X,p.d2,p.depth2);
 }
 else if(kind==='reducer'){
  const tip=[-p.Z,0,0];segs.push({a:tip,b:[-p.Z*.42,0,0],r:p.d1/2,k:'spigot'},{a:[-p.Z*.42,0,0],b:[-p.Z*.18,0,0],r:(p.d1+p.d2)/4+WALL,k:'body'},{a:[-p.Z*.18,0,0],b:[0,0,0],r:p.d2/2+SOCK,k:'body'});
  ports.push(port('a','Innstikk '+p.d1+' mm',tip,NX,0,'end'),port('b','Press '+p.d2+' mm',[0,0,0],X,p.depth2));socket(segs,[0,0,0],X,p.d2,p.depth2);
 }
 else if(kind==='cap'){segs.push({a:[-p.end,0,0],b:[0,0,0],r:p.d/2+SOCK,k:'body'});ports.push(port('a','Åpning',[0,0,0],X,p.depth));socket(segs,[0,0,0],X,p.d,p.depth);}
 else if(kind==='male'){
  const od=Data.THREAD_OD[p.thread]||p.d*1.3,tl=Math.min(p.Z*.55,14),hx=Math.max(4,p.Z-tl-2);
  segs.push({a:[0,0,0],b:[hx,0,0],r:(p.SS||od)/2*1.08,k:'hex'},{a:[hx,0,0],b:[p.Z-tl,0,0],r:od/2*.86,k:'hex'},{a:[p.Z-tl,0,0],b:[p.Z,0,0],r:od/2,k:'thread'});
  ports.push(port('a','Pressende',[0,0,0],NX,p.depth),port('b','Utv. gjenge',[p.Z,0,0],X,0,'end'));socket(segs,[0,0,0],NX,p.d,p.depth);
 }
 else if(kind==='female'){
  const end=p.Z+p.tdepth;segs.push({a:[0,0,0],b:[end,0,0],r:(p.SS||p.d*1.6)/2*1.08,k:'hex'});
  ports.push(port('a','Pressende',[0,0,0],NX,p.press),port('b','Innv. gjenge',[p.Z,0,0],X,p.tdepth));socket(segs,[0,0,0],NX,p.d,p.press);
 }
 else if(kind==='nipple'){
  const od=Data.THREAD_OD[p.thread]||p.d*1.3,h=p.len/2;segs.push({a:[-h,0,0],b:[-h*.35,0,0],r:od/2,k:'thread'},{a:[-h*.35,0,0],b:[h*.35,0,0],r:od/2*1.12,k:'hex'},{a:[h*.35,0,0],b:[h,0,0],r:od/2,k:'thread'});
  ports.push(port('a','Gjenge 1',[-h,0,0],NX,0,'end'),port('b','Gjenge 2',[h,0,0],X,0,'end'));
 }
 else{/* inline: valve or unknown part with two ends */
  const h=p.len/2,r=Math.max(6,p.d*.75+3);segs.push({a:[-h,0,0],b:[h,0,0],r,k:'generic'});
  if(p.valve)segs.push({a:[0,r,0],b:[0,r+4,0],r:2.4,k:'handle'},{a:[0,r+4,0],b:[h*1.15,r+4,0],r:2.4,k:'handle'});
  const ends=p.ends||['socket','socket'];
  ports.push(port('a','Ende 1',[-h,0,0],NX,ends[0]==='socket'?Math.max(10,p.d*.9):0,ends[0]),port('b','Ende 2',[h,0,0],X,ends[1]==='socket'?Math.max(10,p.d*.9):0,ends[1]));
 }
 return {ports,segs};
}

/* ---------- Part specifications ---------- */
const GROUP_ORDER=['Rør','Bend','T-stykke','Muffe og overgang','Gjengeovergang','Avslutning','Fra søket'];
function specOf(part){
 if(part.lib){
  const d=Data.byId.get(part.lib);if(!d)return null;
  const params={...d.params};if(d.kind==='pipe'){params.len=part.len||params.len;params.wall=part.wall||params.wall;}
  const conns={};for(const k in d.conns){conns[k]={...d.conns[k]};if(d.kind==='pipe')conns[k].wall=params.wall;if(part.assumed)conns[k].assumed=part.assumed;}
  return {kind:d.kind,name:part.product?.navn||(d.kind==='pipe'?`Kobberrør ${d.d} × ${wTxt(params.wall)} mm`:d.name),libName:d.name,def:d,params,conns,doc:!part.assumed,approx:false,product:part.product||null,assumed:part.assumed||'',src:Data.SRC[d.src],facts:d.facts,notes:(d.notes||[]).filter(Boolean),model:d.model,article:d.article,material:d.material||'kobber',group:d.group};
 }
 const g=part.gen;if(!g)return null;
 const params={...g.params};if(g.kind==='pipe'){params.len=part.len||params.len;}
 const conns={};for(const k in g.conns)conns[k]={...g.conns[k]};
 return {kind:g.kind,name:part.product?.navn||g.name,def:null,params,conns,doc:false,approx:g.approx!==false,product:part.product||null,assumed:'',src:null,facts:g.facts||[],notes:g.notes||[],model:'',article:'',material:g.material||'',group:'Fra søket'};
}
const geoCache=new Map();
function geoOf(spec){const key=spec.kind+JSON.stringify(spec.params);let g=geoCache.get(key);if(!g){g=geometry(spec.kind,spec.params);geoCache.set(key,g);if(geoCache.size>400)geoCache.delete(geoCache.keys().next().value);}return g;}

/* ---------- Fit check ---------- */
const TYPE={press:'pressmuffe',plain:'rørende',male:'utvendig gjenge',female:'innvendig gjenge'};
function connText(c){
 if(!c||!c.type)return 'Tilkobling ikke dokumentert';
 if(c.type==='press')return `Pressmuffe ${c.d?c.d+' mm':'(dimensjon ukjent)'}${c.sys==='profipress'?' · Viega Profipress':''}`;
 if(c.type==='plain')return `${c.sys==='profipress'?'Innstikkende':'Rørende'} ${c.d?c.d+' mm':'(dimensjon ukjent)'}${c.mat?' · '+c.mat:''}${c.std?' · '+c.std:''}${c.wall?' · vegg '+wTxt(c.wall)+' mm':''}`;
 const t=c.size?(Data.THREAD_LABEL[c.size]||c.size)+'″':'(dimensjon ukjent)';
 return `${c.type==='male'?'Utvendig':'Innvendig'} gjenge ${c.thread?c.thread+' ':''}${t}`;
}
function fit(A,B){
 const a=A.conn||{},b=B.conn||{},no=[],miss=[],ok=[],notes=[],src=[];
 if(!a.type)miss.push(`Tilkoblingstypen til «${A.name}» er ikke oppgitt`);
 if(!b.type)miss.push(`Tilkoblingstypen til «${B.name}» er ikke oppgitt`);
 if(a.type&&b.type){
  const pair=[a.type,b.type].sort().join('+');
  if(pair==='plain+press'){
   const s=a.type==='press'?a:b,p=a.type==='press'?b:a,S=a.type==='press'?A:B,P=a.type==='press'?B:A;
   if(s.d==null)miss.push(`Dimensjonen på «${S.name}» er ikke oppgitt`);if(p.d==null)miss.push(`Dimensjonen på «${P.name}» er ikke oppgitt`);
   if(s.d!=null&&p.d!=null){if(Math.abs(s.d-p.d)>.01)no.push(`${p.d} mm passer ikke i en ${s.d} mm pressmuffe`);else ok.push(`Samme utvendige diameter: ${p.d} mm`);}
   if(s.sys==='profipress'){
    if(p.sys==='profipress'){ok.push('Viega-innstikkende i Viega Profipress-pressmuffe');src.push(Data.SRC.manual);}
    else if(p.mat&&p.mat!=='kobber')no.push(`Profipress er for kobberrør, ikke ${p.mat}`);
    else if(p.mat==='kobber'&&p.std==='EN 1057'){
     ok.push('Kobberrør etter EN 1057, som Viega krever for Profipress');src.push(Data.SRC.manual);
     const walls=Data.WALLS[p.d]||[];
     if(p.wall==null)miss.push(`Veggtykkelsen på «${P.name}» er ikke oppgitt`);
     else if(walls.includes(p.wall))ok.push(`Veggtykkelse ${wTxt(p.wall)} mm står i Viegas tabell for ${p.d} mm`);
     else miss.push(`Veggtykkelse ${wTxt(p.wall)} mm står ikke i Viegas tabell for ${p.d} mm (${walls.map(wTxt).join(' eller ')} mm). Kontroller med Viega eller grossisten.`);
    }
    else miss.push(p.mat?`Rørstandarden (EN 1057) er ikke oppgitt for «${P.name}»`:`Rørmateriale og rørstandard er ikke oppgitt for «${P.name}»`);
   }else miss.push(`Hvilke rør «${S.name}» er godkjent for, er ikke dokumentert her`);
  }
  else if(pair==='female+male'){
   const m=a.type==='male'?a:b,f=a.type==='male'?b:a,M=a.type==='male'?A:B,F=a.type==='male'?B:A;
   if(!m.size||!f.size)miss.push(`Gjengedimensjonen er ikke oppgitt for «${(!m.size?M:F).name}»`);
   else if(m.size!==f.size)no.push(`${Data.THREAD_LABEL[m.size]||m.size}″ passer ikke i ${Data.THREAD_LABEL[f.size]||f.size}″`);
   else ok.push(`Samme gjengedimensjon: ${Data.THREAD_LABEL[m.size]||m.size}″`);
   if(!m.thread||!f.thread)miss.push(`Gjengetypen (R, Rp eller G) er ikke oppgitt for «${(!m.thread?M:F).name}»`);
   else if(m.thread==='R'&&(f.thread==='Rp'||f.thread==='Rc')){ok.push(`R-gjenge i ${f.thread}-gjenge etter EN 10226-1`);src.push(Data.SRC.en10226);notes.push('Tettes i gjengene med godkjent gjengetetting.');}
   else if(m.thread==='G'&&f.thread==='G'){ok.push('G-gjenger etter ISO 228-1');notes.push('G-gjenger tetter ikke i gjengene. Bruk pakning.');}
   else miss.push(`${m.thread}-gjenge mot ${f.thread}-gjenge er ikke en standard tettende kombinasjon`);
  }
  else if(a.type===b.type)no.push({press:'To pressmuffer kan ikke kobles direkte. Sett inn et rør eller en del med innstikkende.',plain:'To rørender må kobles med en muffe.',male:'To utvendige gjenger må kobles med en muffe.',female:'To innvendige gjenger må kobles med en nippel.'}[a.type]);
  else no.push(`En ${TYPE[a.type]} kan ikke kobles direkte til en ${TYPE[b.type]}`);
 }
 for(const [X,c] of [[A,a],[B,b]])if(c.assumed)miss.push(c.assumed);
 const status=no.length?'no':miss.length?'check':'fits';
 return {status,no,miss,ok,notes,src:[...new Set(src)],label:{fits:'Passer',check:'Må kontrolleres',no:'Passer ikke'}[status]};
}

/* ---------- Product from the search → part ---------- */
function normText(s){return String(s||'').toLowerCase().replace(/(\d)\s*½/g,'$1 1/2').replace(/(\d)\s*¼/g,'$1 1/4').replace(/(\d)\s*¾/g,'$1 3/4').replace(/½/g,' 1/2').replace(/¾/g,' 3/4').replace(/¼/g,' 1/4').replace(/⅜/g,' 3/8').normalize('NFKC').replace(/⁄/g,'/').replace(/[″”“]/g,'"').replace(/(\d),(\d)/g,'$1.$2').replace(/×/g,'x').replace(/\s+/g,' ');}
const DS=[8,10,12,14,15,16,18,20,22,25,28,32,35,40,42,50,54,63,64,75,76.1,88.9,108,110];
function parseProduct(item){
 const name=String(item.navn||''),t=normText(name+' '+(item.brand||'')),tn=normText(name);
 const product={key:item.key||'',navn:name,nrf:item.nrf||'',artnr:item.artnr||'',kilde:item.kilde||'',url:item.url||'',enhet:item.enhet||'stk',brand:item.brand||''};
 const viega=/viega|profipress|sanpress/.test(t);
 /* Exact Viega article number in the name or the supplier number */
 if(viega){for(const s of [name,item.artnr||'']){for(const m of String(s).matchAll(/\b(\d{3})\s?(\d{3})\b/g)){const d=Data.byArticle.get(m[1]+m[2]);if(d)return {lib:d.id,product,how:'Viega-artikkelnummer '+d.article};}}}
 const model=(tn.match(/\b(2416\.1|2416|2426|2418|2415\.1|2415\.2|2415|2456|2211|2212)\b/)||[])[1]||'';
 let sizes=[],wall=null;
 const g=tn.match(/(\d{1,3}(?:\.\d)?)(?:\s*x\s*(\d{1,3}(?:\.\d{1,2})?))?(?:\s*x\s*(\d{1,3}(?:\.\d)?))?\s*mm\b/);
 if(g){const nums=[g[1],g[2],g[3]].filter(Boolean).map(Number);if(nums.length===2&&nums[1]<4){sizes=[nums[0]];wall=nums[1];}else sizes=nums;}
 else{const p=tn.match(/\b(\d{1,3})\s*x\s*(\d(?:\.\d{1,2})?)\b/);if(p&&Number(p[2])<4&&DS.includes(Number(p[1]))){sizes=[Number(p[1])];wall=Number(p[2]);}
  else{const all=[...tn.matchAll(/(?:^|[^\d./"])(\d{1,3}(?:\.\d)?)(?![\d./"°]|\s*(?:°|grader|gr\b|deg|"|tom))/g)].map(m=>Number(m[1])).filter(n=>DS.includes(n));if(all.length)sizes=[all[all.length-1]];}}
 sizes=sizes.filter(n=>n>0&&n<200);
 const angle=Number((tn.match(/\b(90|45|30|15|88\.5)\s*(?:°|grader|gr\b|deg)/)||tn.match(/(?:bend|albue|vinkel|bøy|elbow)\s*(90|45)\b/)||[])[1])||null;
 const TS='(1 1\\/4|1 1\\/2|1\\/2|3\\/4|3\\/8|1|2)';
 const tstd=/\brp\b|\brp\s?\d/.test(tn)?'Rp':/\brc\b|\brc\s?\d/.test(tn)?'Rc':new RegExp('\\br\\s?'+TS+'(?![\\d/])').test(tn)?'R':new RegExp('\\bg\\s?'+TS+'(?![\\d/])').test(tn)?'G':null;
 const tsz=(tn.match(new RegExp('\\b(?:rp|rc|r|g)\\s?'+TS+'(?![\\d/])'))||tn.match(new RegExp('(?:^|[^\\d/.])'+TS+'\\s*(?:"|tommer|tom\\b|inch)'))||[])[1]||null;
 const thread=tsz?{std:tstd,size:tsz}:null;
 const female=/innv|inv\.|innvendig|\bi\.g|\big\b|hunn|female|\bmf\b/.test(tn)||thread?.std==='Rp'||thread?.std==='Rc';
 const male=/utv|utvendig|\ba\.g|\bag\b|male/.test(tn)||thread?.std==='R';
 const isPress=/press/.test(t);
 const mat=/kobber|\bcu\b|copper/.test(t)?'kobber':/rustfri|inox|syrefast/.test(t)?'rustfritt':/\bpex\b/.test(t)?'PEX':/messing/.test(t)?'messing':/galv/.test(t)?'galvanisert':/\bpp\b/.test(t)?'PP':/pvc/.test(t)?'PVC':'';
 const std=/en\s?1057/.test(t)?'EN 1057':'';
 let kind='inline';
 if(/\bt-?stykke|\bt-?rør|\bt-?kobling|\btee\b|\bt-?stk|\bt-?ror\b/.test(tn))kind='tee';
 else if(/reduksjon|redusert|reduser|overgangsmuffe|reducing|reducer/.test(tn))kind=/innstikk|spiss|einsteck|plug-in/.test(tn)?'reducer':'rcoupling';
 else if(/\bbend\b|\bbøy|albue|vinkel|\belbow|\bbue\b|\bbøyning/.test(tn))kind='elbow';
 else if(/nippel/.test(tn))kind='nipple';
 else if(/kuleventil|ballofix|stengeventil|ventil|kran\b/.test(tn))kind='valve';
 else if(/\bmuffe|skjøtemuffe|skyvemuffe|\bcoupling/.test(tn))kind='coupling';
 else if(/kappe|endelokk|\blokk\b|endestykke|propp|plugg|endehette|\bcap\b/.test(tn))kind='cap';
 else if(/overgang|adapter|gjengeovergang|overgangsstykke/.test(tn))kind=thread||female||male?(female?'female':male?'male':'adapter'):/innstikk|spiss/.test(tn)?'reducer':sizes.length>1?'rcoupling':'adapter';
 else if(/kobberrør|\brør\b|rørlengde|\bstang|rør i rør/.test(tn))kind='pipe';
 /* Map recognised Viega Profipress parts to the documented table */
 if(viega){
  const d=sizes[0],find=fn=>Data.defs.find(fn);let def=null;
  if(kind==='elbow'&&d){const m=model||((angle===45)?'2426':/innstikk|spiss|einsteck/.test(tn)?'2416.1':angle===90||!angle?'2416':'');def=find(x=>x.kind==='elbow'&&x.model===m&&x.d===d);}
  else if(kind==='tee'&&d){const [a,b,c]=sizes.length===3?sizes:sizes.length===2?[sizes[0],sizes[1],sizes[0]]:[d,d,d];def=find(x=>x.kind==='tee'&&x.params.d1===a&&x.params.d2===b&&x.params.d3===c);}
  else if(kind==='coupling'&&d&&!/skyve/.test(tn))def=find(x=>x.model==='2415'&&x.d===d);
  else if(kind==='rcoupling'&&sizes.length>=2)def=find(x=>x.model==='2415.2'&&x.params.d1===Math.max(...sizes)&&x.params.d2===Math.min(...sizes));
  else if(kind==='reducer'&&sizes.length>=2)def=find(x=>x.model==='2415.1'&&x.params.d1===Math.max(...sizes)&&x.params.d2===Math.min(...sizes));
  else if(kind==='cap'&&d)def=find(x=>x.model==='2456'&&x.d===d);
  else if((kind==='male'||kind==='female')&&d&&thread)def=find(x=>x.kind===kind&&x.d===d&&x.params.thread===thread.size);
  if(def){
   if(model&&model===def.model)return {lib:def.id,product,how:'Viega modell '+def.model+' og dimensjon i produktnavnet'};
   return {lib:def.id,product,how:'Tolket fra produktnavnet',assumed:`Modellnummeret er ikke oppgitt i produktdataene. Antatt Viega ${def.model}${def.model==='2416'?' (to pressender; 2416.1 har én innstikkende)':''}. Kontroller delen.`};
  }
 }
 /* Generic part: what the name says, nothing more */
 const d=sizes[0]||null,dd=d||15,sys=viega&&isPress?'profipress':null,notes=[],facts=[];
 const pressC=x=>({type:'press',d:x||null,sys}),threadC=type=>({type,thread:thread?.std||(type==='male'&&/\br\s?\d/.test(tn)?'R':null),size:thread?.size||null});
 let gen;
 if(kind==='pipe')gen={kind:'pipe',params:{d:dd,len:500},conns:{a:{type:'plain',d,mat,std,wall},b:{type:'plain',d,mat,std,wall}},approx:false};
 else if(kind==='elbow'){const ang=angle||90;const c=isPress?pressC(d):thread?threadC(female?'female':'male'):{type:null,d};gen={kind:'elbow',params:{angle:ang,d:dd,Z:Math.round(dd*1.05+2),depth:Math.round(dd*.9+8)},conns:{a:{...c},b:{...c}}};if(!angle)notes.push('Vinkelen står ikke i produktnavnet. Tegningen viser 90°.');}
 else if(kind==='tee'){const [a,b,c]=sizes.length===3?sizes:sizes.length===2?[sizes[0],sizes[1],sizes[0]]:[d,d,d];const A=a||15,B=b||A,C=c||A;gen={kind:'tee',params:{d1:A,d2:B,d3:C,Z1:Math.round(A*.9+5),Z2:Math.round(B*.6+4),Z3:Math.round(C*.9+5),depth1:Math.round(A*.9+8),depth2:Math.round(B*.9+8),depth3:Math.round(C*.9+8)},conns:{a:isPress?pressC(a):{type:null,d:a},b:isPress?pressC(b):{type:null,d:b},c:isPress?pressC(c):{type:null,d:c}}};}
 else if(kind==='coupling'||kind==='rcoupling'){const a=sizes.length>1?Math.max(...sizes):d,b=sizes.length>1?Math.min(...sizes):d;gen={kind:'coupling',params:{d1:a||dd,d2:b||dd,gap:4,depth1:Math.round((a||dd)*.9+8),depth2:Math.round((b||dd)*.9+8)},conns:{a:isPress?pressC(a):{type:null,d:a},b:isPress?pressC(b):{type:null,d:b}}};}
 else if(kind==='reducer'){const a=sizes.length>1?Math.max(...sizes):d,b=sizes.length>1?Math.min(...sizes):null;gen={kind:'reducer',params:{d1:a||dd,d2:b||dd,Z:Math.round((a||dd)*1.4+10),depth2:Math.round((b||dd)*.9+8)},conns:{a:{type:'plain',d:a,sys,mat},b:isPress?pressC(b):{type:null,d:b}}};}
 else if(kind==='cap')gen={kind:'cap',params:{d:dd,depth:Math.round(dd*.9+8),end:3},conns:{a:isPress?pressC(d):thread?threadC('female'):{type:null,d}}};
 else if(kind==='male'||kind==='female'){const tsz=thread?.size||'1/2';gen={kind,params:{d:dd,thread:tsz,Z:kind==='male'?24:8,depth:Math.round(dd*.9+8),press:Math.round(dd*.9+8),tdepth:14,SS:Math.round((Data.THREAD_OD[tsz]||20)*1.2)},conns:{a:isPress?pressC(d):{type:null,d},b:threadC(kind)}};}
 else if(kind==='nipple'){const tsz=thread?.size||'1/2';gen={kind:'nipple',params:{d:Data.THREAD_OD[tsz]||20,thread:tsz,len:36},conns:{a:threadC('male'),b:threadC('male')}};if(!thread)notes.push('Gjengedimensjonen står ikke i produktnavnet.');}
 else{
  const c=isPress?pressC(d):thread?threadC(female||!male?'female':'male'):{type:null,d};const ends=c.type==='male'?['end','end']:['socket','socket'];
  gen={kind:'inline',params:{d:d||(thread?Data.THREAD_OD[thread.size]:null)||20,len:kind==='valve'?Math.round((d||20)*2.6+30):Math.round((d||20)*2+40),valve:kind==='valve',ends},conns:{a:{...c},b:{...c}}};
  if(kind!=='valve')notes.push('Deltypen er ikke gjenkjent. Den er tegnet som en del med to ender.');
  if(thread&&!female&&!male)notes.push('Produktnavnet sier ikke om gjengen er innvendig eller utvendig. Tegningen antar innvendig.');
 }
 gen.name=name;gen.material=mat;gen.notes=notes;gen.facts=facts;if(gen.approx==null)gen.approx=true;
 const label={pipe:'rør',elbow:'bend',tee:'T-stykke',coupling:'muffe',rcoupling:'reduksjonsmuffe',reducer:'overgang',cap:'kappe',male:'overgang med utvendig gjenge',female:'overgang med innvendig gjenge',adapter:'overgang',nipple:'nippel',valve:'ventil',inline:'del'}[kind];
 return {gen,product,how:`Tolket som ${label}${d?' '+d+' mm':''}${thread?' '+(Data.THREAD_LABEL[thread.size]||thread.size)+'″':''} fra produktnavnet`};
}

/* ---------- State ---------- */
const A={parts:[],tray:[],rootDir:'x',rootTwist:0,view:'2d',proj:'iso',sel:null,pending:null,confirm:null,zoom:1,pan:[0,0],flash:''};
function load(){try{const d=JSON.parse(localStorage.getItem(KEY)||'null');if(!d||!Array.isArray(d.parts))return;
 A.parts=d.parts.filter(p=>p&&typeof p.id==='string'&&(p.lib?Data.byId.has(p.lib):p.gen&&typeof p.gen.kind==='string')).slice(0,400);
 const ids=new Set(A.parts.map(p=>p.id));A.parts=A.parts.filter(p=>!p.parent||ids.has(p.parent.part));
 A.tray=Array.isArray(d.tray)?d.tray.filter(t=>t&&(t.lib?Data.byId.has(t.lib):t.gen)).slice(0,60):[];
 A.rootDir=['x','y','z'].includes(d.rootDir)?d.rootDir:'x';A.rootTwist=Number(d.rootTwist)||0;A.view=d.view==='3d'?'3d':'2d';A.proj=['iso','top','front','side'].includes(d.proj)?d.proj:'iso';
}catch(e){}}
function persist(){try{localStorage.setItem(KEY,JSON.stringify({parts:A.parts,tray:A.tray,rootDir:A.rootDir,rootTwist:A.rootTwist,view:A.view,proj:A.proj}));}catch(e){}}
load();
let Host={toast:m=>console.log(m),search:()=>{},addLines:()=>'',activeJobName:()=>'',refresh:()=>{}};

/* ---------- World model ---------- */
const partById=id=>A.parts.find(p=>p.id===id);
const childrenOf=id=>A.parts.filter(p=>p.parent&&p.parent.part===id);
function rootMatrix(){const dirR=A.rootDir==='y'?axisAngle([0,0,1],90):A.rootDir==='z'?axisAngle([0,1,0],-90):I3;return {R:mm3(dirR,axisAngle([1,0,0],A.rootTwist)),t:[0,0,0]};}
function world(){
 const M=new Map(),out={parts:[],joints:[],open:[],bounds:null};const specs=new Map();
 const get=p=>{if(M.has(p.id))return M.get(p.id);let m;const s=specs.get(p.id);
  if(!p.parent)m=rootMatrix();
  else{const par=partById(p.parent.part);const pm=par&&get(par),ps=specs.get(par?.id);const pp=ps&&geoOf(ps).ports.find(x=>x.id===p.parent.port),cp=geoOf(s).ports.find(x=>x.id===p.port);
   if(!pm||!pp||!cp)m=rootMatrix();else{const D=norm(mv(pm.R,pp.dir)),Rf=norm(mv(pm.R,pp.ref)),P=apply(pm,pp.pos),td=mul(D,-1),tref=mv(axisAngle(D,p.twist||0),Rf);
    const T=cols(td,tref,cross(td,tref)),F=cols(cp.dir,cp.ref,cross(cp.dir,cp.ref)),R=mm3(T,tr(F));m={R,t:sub(P,mv(R,cp.pos))};}}
  M.set(p.id,m);return m;};
 for(const p of A.parts){const s=specOf(p);if(s)specs.set(p.id,s);}
 for(const p of A.parts){const s=specs.get(p.id);if(!s)continue;const m=get(p),g=geoOf(s);
  const ports=g.ports.map(q=>({...q,w:apply(m,q.pos),wd:norm(mv(m.R,q.dir)),conn:s.conns[q.id]}));
  out.parts.push({id:p.id,part:p,spec:s,M:m,ports,segs:g.segs.map(z=>({...z,a:apply(m,z.a),b:apply(m,z.b)}))});}
 const used=new Set();
 for(const wp of out.parts){const p=wp.part;if(!p.parent)continue;const par=out.parts.find(x=>x.id===p.parent.part);if(!par)continue;
  const pp=par.ports.find(x=>x.id===p.parent.port),cp=wp.ports.find(x=>x.id===p.port);if(!pp||!cp)continue;used.add(par.id+':'+pp.id);used.add(wp.id+':'+cp.id);
  const f=fit({name:par.spec.name,conn:pp.conn},{name:wp.spec.name,conn:cp.conn});out.joints.push({child:wp.id,parent:par.id,pport:pp,cport:cp,pos:pp.w,dir:pp.wd,fit:f});}
 for(const wp of out.parts)for(const q of wp.ports)if(!used.has(wp.id+':'+q.id))out.open.push({part:wp.id,port:q,pos:q.w,dir:q.wd,mouth:add(q.w,mul(q.wd,q.depth||0))});
 const pts=[];for(const wp of out.parts)for(const z of wp.segs)pts.push(z.a,z.b);
 if(pts.length){const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const p of pts)for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],p[i]);hi[i]=Math.max(hi[i],p[i]);}out.bounds={lo,hi};}
 out.byId=new Map(out.parts.map(p=>[p.id,p]));return out;
}

/* ---------- Operations ---------- */
function makePart(src){const p={id:'p'+uid(),twist:0};if(src.lib)p.lib=src.lib;else p.gen=JSON.parse(JSON.stringify(src.gen));if(src.product)p.product={...src.product};if(src.assumed)p.assumed=src.assumed;if(src.how)p.how=src.how;
 const s=specOf(p);if(s&&s.kind==='pipe'){p.len=src.len||500;if(p.lib)p.wall=Data.byId.get(p.lib).params.wall;}return p;}
function attach(src,portId){
 const p=makePart(src);const W=world();
 if(!A.parts.length||!A.sel||A.sel.type!=='port'){if(A.parts.length&&A.sel?.type!=='port'){Host.toast('Velg først en åpning der delen skal kobles på');return null;}p.port=null;A.parts.push(p);afterAdd(p);return p;}
 const tgt=W.byId.get(A.sel.part),tp=tgt&&tgt.ports.find(q=>q.id===A.sel.port);if(!tp){Host.toast('Åpningen finnes ikke lenger');return null;}
 const s=specOf(p),ports=geoOf(s).ports;let use=portId&&ports.find(q=>q.id===portId);
 if(!use){const rank={fits:0,check:1,no:2};use=ports.map(q=>({q,f:fit({name:tgt.spec.name,conn:tp.conn},{name:s.name,conn:s.conns[q.id]})})).sort((x,y)=>rank[x.f.status]-rank[y.f.status])[0].q;}
 p.parent={part:tgt.id,port:tp.id};p.port=use.id;A.parts.push(p);afterAdd(p);return p;
}
function afterAdd(p){
 const W=world(),wp=W.byId.get(p.id);const j=W.joints.find(x=>x.child===p.id);
 if(wp.spec.kind==='pipe'||!W.open.some(o=>o.part===p.id))A.sel={type:'part',part:p.id};
 else{const o=W.open.find(o=>o.part===p.id);A.sel={type:'port',part:p.id,port:o.port.id};}
 A.flash=j?`${wp.spec.name}: ${j.fit.label.toLowerCase()}`:`${wp.spec.name} er første del`;
 persist();
}
function removePart(id){const kill=new Set([id]);let grew=true;while(grew){grew=false;for(const p of A.parts)if(p.parent&&kill.has(p.parent.part)&&!kill.has(p.id)){kill.add(p.id);grew=true;}}A.parts=A.parts.filter(p=>!kill.has(p.id));A.sel=null;A.confirm=null;persist();return kill.size;}
function subtreeSize(id){let n=1;for(const c of childrenOf(id))n+=subtreeSize(c.id);return n;}
function swapEnd(id){
 const p=partById(id);if(!p||!p.parent)return;const s=specOf(p),ports=geoOf(s).ports;if(ports.length<2)return;
 const i=ports.findIndex(q=>q.id===p.port),next=ports[(i+1)%ports.length].id,prev=p.port;
 for(const c of childrenOf(id))if(c.parent.port===next)c.parent.port=prev;p.port=next;persist();
}

/* ---------- Candidates for an open port ---------- */
function candidates(W,sel){
 const tgt=W.byId.get(sel.part),tp=tgt&&tgt.ports.find(q=>q.id===sel.port);if(!tp)return {lib:[],tray:[]};
 const T={name:tgt.spec.name,conn:tp.conn},lib=[],known=!!tp.conn?.type,assumed=tp.conn?.assumed||'';
 if(known)for(const d of Data.defs){const seen=new Set(),ports=geometry(d.kind,d.params).ports;
  for(const q of ports){const sig=JSON.stringify(d.conns[q.id])+(d.kind==='tee'?(q.id==='b'?'gren':'løp'):'');if(seen.has(sig))continue;seen.add(sig);
   const f=fit(T,{name:d.name,conn:d.kind==='pipe'?{...d.conns[q.id],wall:d.params.wall}:d.conns[q.id]});if(f.status==='no')continue;
   const multi=new Set(ports.map(x=>JSON.stringify(d.conns[x.id])+(d.kind==='tee'?(x.id==='b'?'g':'l'):''))).size>1;
   lib.push({def:d,port:q.id,label:d.kind==='pipe'?`Kobberrør ${d.d} × ${wTxt(d.params.wall)} mm`:d.name,via:multi?q.label:'',f,why:f.miss.filter(t=>t!==assumed)[0]||''});}}
 const rank={fits:0,check:1,no:2};
 lib.sort((a,b)=>rank[a.f.status]-rank[b.f.status]||GROUP_ORDER.indexOf(a.def.group)-GROUP_ORDER.indexOf(b.def.group));
 const tray=A.tray.map((t,i)=>{const s=specOf(t);if(!s)return null;const best=geoOf(s).ports.map(q=>({q,f:fit(T,{name:s.name,conn:s.conns[q.id]})})).sort((x,y)=>rank[x.f.status]-rank[y.f.status])[0];return {i,spec:s,port:best.q.id,f:best.f};}).filter(Boolean).sort((a,b)=>rank[a.f.status]-rank[b.f.status]);
 return {lib,tray,T,tp,tgt,known,assumed};
}
function searchQueryFor(c){if(!c||!c.type)return 'profipress';if(c.type==='press')return c.sys==='profipress'?`kobberrør ${c.d||''}`.trim():`rør ${c.d||''}`.trim();if(c.type==='plain')return `profipress ${c.d||''}`.trim();const t=c.size?(Data.THREAD_LABEL[c.size]||c.size)+'"':'';return c.type==='male'?`innvendig gjenge ${t}`.trim():`utvendig gjenge ${t}`.trim();}

/* ---------- Pipe lengths ---------- */
function pipeInfo(W,wp){
 /* centre-to-centre is only offered when both ends meet an elbow or a tee with documented Z */
 const ends=[];for(const q of wp.ports){const j=W.joints.find(x=>(x.child===wp.id&&x.cport.id===q.id)||(x.parent===wp.id&&x.pport.id===q.id));
  if(!j){ends.push(null);continue;}const other=W.byId.get(j.child===wp.id?j.parent:j.child),op=j.child===wp.id?j.pport:j.cport;
  ends.push({other,op,z:dot(op.pos,op.dir),ok:['elbow','tee'].includes(other.spec.kind)&&other.spec.doc&&!other.spec.approx});}
 const cc=ends.length===2&&ends.every(e=>e&&e.ok);return {ends,cc:cc?wp.spec.params.len+ends[0].z+ends[1].z:null};
}

/* ---------- Material list ---------- */
function bom(W){
 const rows=new Map();
 for(const wp of W.parts){const s=wp.spec,p=wp.part,pr=s.product;
  const ident=pr?(pr.nrf?'nrf:'+pr.nrf:pr.artnr?'art:'+pr.kilde+pr.artnr:'name:'+pr.navn):p.lib?'lib:'+p.lib+(s.kind==='pipe'?':'+s.params.wall:''):'gen:'+s.name;
  let r=rows.get(ident);
  if(!r){const name=pr?pr.navn:s.kind==='pipe'?`${s.name} (EN 1057)`:`Viega ${s.libName} (modell ${s.model})`;
   r={key:ident,name,pipe:s.kind==='pipe',qty:0,len:0,nrf:pr?.nrf||'',artnr:pr?pr.artnr:s.article,kilde:pr?pr.kilde:s.article?'Viega':'',url:pr?.url||s.src?.url||'',status:s.doc&&!s.approx?'doc':'check',search:s.def?.search||(pr?pr.navn:s.name),group:s.group,unit:pr?.enhet||'stk'};rows.set(ident,r);}
  r.qty++;if(s.kind==='pipe')r.len+=s.params.len||0;if(!(s.doc&&!s.approx))r.status='check';}
 return [...rows.values()].sort((a,b)=>(b.pipe-a.pipe)||GROUP_ORDER.indexOf(a.group)-GROUP_ORDER.indexOf(b.group)||a.name.localeCompare(b.name,'nb'));
}
function bomLines(W){return bom(W).map(r=>({navn:r.name,nrf:r.nrf,artnr:r.artnr,kilde:r.kilde,ant:r.pipe?Math.ceil(r.len/100)/10:r.qty,enhet:r.pipe?'m':(r.unit==='m'?'stk':r.unit||'stk')}));}
function bomText(W){const rows=bom(W),sum=summary(W);return ['Materialliste – Bygg sammen',...rows.map(r=>[r.name,r.nrf?'NRF '+r.nrf:r.artnr?(r.kilde==='Viega'?'Viega art. ':(r.kilde||'Grossist')+' varenr. ')+r.artnr:'',r.pipe?mTxt(r.len)+' m (sum kapplengder)':r.qty+' stk'].filter(Boolean).join(' – ')),'',`Kontroll: ${sum.text}`].join('\n');}
function summary(W){const n={fits:0,check:0,no:0};for(const j of W.joints)n[j.fit.status]++;const parts=[];if(n.fits)parts.push(`${n.fits} passer`);if(n.check)parts.push(`${n.check} må kontrolleres`);if(n.no)parts.push(`${n.no} passer ikke`);return {n,text:W.joints.length?`${W.joints.length} tilkoblinger · ${parts.join(' · ')}`:'Ingen tilkoblinger ennå',open:W.open.length};}

/* ---------- 2D drawing (same world model) ---------- */
const C30=Math.cos(Math.PI/6),S30=.5;
const PROJ={
 iso:{label:'Isometri',f:v=>[(v[0]-v[2])*C30,(v[0]+v[2])*S30-v[1],v[0]+v[1]+v[2]]},
 top:{label:'Ovenfra',f:v=>[v[0],v[2],v[1]]},
 front:{label:'Forfra',f:v=>[v[0],-v[1],v[2]]},
 side:{label:'Fra siden',f:v=>[-v[2],-v[1],v[0]]}
};
const COL={pipe:'#c27a4c',socket:'#b4683e',bead:'#93552f',body:'#b4683e',spigot:'#c27a4c',hex:'#a79562',thread:'#c2b07a',generic:'#8796a5',handle:'#c0392b'};
function svg2D(W,w,h){
 const P=PROJ[A.proj].f;if(!W.parts.length)return '';
 const pts=[];for(const wp of W.parts)for(const z of wp.segs){pts.push(P(z.a),P(z.b));}for(const o of W.open)pts.push(P(o.mouth));
 let lo=[Infinity,Infinity],hi=[-Infinity,-Infinity];for(const p of pts){lo=[Math.min(lo[0],p[0]),Math.min(lo[1],p[1])];hi=[Math.max(hi[0],p[0]),Math.max(hi[1],p[1])];}
 const pad=44,bw=Math.max(hi[0]-lo[0],1),bh=Math.max(hi[1]-lo[1],1);
 let s=Math.min((w-pad*2)/bw,(h-pad*2)/bh,3.2)*A.zoom;const dmax=Math.max(...W.parts.map(p=>p.spec.params.d||p.spec.params.d1||15)),k=Math.min(1,Math.max(.4,13/(dmax*s)));const cx=(lo[0]+hi[0])/2,cy=(lo[1]+hi[1])/2;
 const S=v=>{const p=P(v);return [(p[0]-cx)*s+w/2+A.pan[0],(p[1]-cy)*s+h/2+A.pan[1],p[2]];};
 const items=[];
 for(const wp of W.parts){const sel=A.sel&&A.sel.part===wp.id&&A.sel.type==='part',appr=wp.spec.approx;
  for(const z of wp.segs){const a=S(z.a),b=S(z.b);const wpx=Math.max(z.k==='pipe'||z.k==='spigot'?2.4:3.4,2*z.r*s*k);items.push({d:(a[2]+b[2])/2,html:`<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke-width="${(wpx+(sel?7:2)).toFixed(1)}" class="o${sel?' sel':''}${appr?' appr':''}" stroke-linecap="${z.round?'round':'butt'}"/><line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke-width="${wpx.toFixed(1)}" stroke="${appr&&z.k!=='handle'?COL.generic:COL[z.k]||COL.body}" stroke-linecap="${z.round?'round':'butt'}"/>`,part:wp.id});}}
 items.sort((a,b)=>a.d-b.d);
 let body='';for(const it of items)body+=`<g data-asm="part" data-id="${it.part}" class="seg">${it.html}</g>`;
 let labels='';
 for(const wp of W.parts){if(wp.spec.kind!=='pipe')continue;const a=S(wp.segs[0].a),b=S(wp.segs[0].b),mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1;
  if(l<26)continue;const nx=-dy/l,ny=dx/l,off=10+wp.spec.params.d*s*k/2;let ang=Math.atan2(dy,dx)*180/Math.PI;if(ang>90)ang-=180;if(ang<-90)ang+=180;
  labels+=`<text x="${(mx+nx*off).toFixed(1)}" y="${(my+ny*off).toFixed(1)}" transform="rotate(${ang.toFixed(1)} ${(mx+nx*off).toFixed(1)} ${(my+ny*off).toFixed(1)})" class="dim" data-asm="part" data-id="${wp.id}">${mmTxt(wp.spec.params.len)}</text>`;}
 let joints='';for(const j of W.joints){const p=S(j.pos);joints+=`<g class="joint ${j.fit.status}" data-asm="part" data-id="${j.child}" role="button" aria-label="Tilkobling ${esc(j.fit.label)}"><circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="6.5"/><path d="${j.fit.status==='fits'?`M${p[0]-3} ${p[1]}l2.2 2.3 4-4.6`:j.fit.status==='no'?`M${p[0]-2.6} ${p[1]-2.6}l5.2 5.2m0-5.2l-5.2 5.2`:`M${p[0]} ${p[1]-3.2}v3.6m0 2.2v.4`}"/></g>`;}
 let open='';for(const o of W.open){const m=S(o.mouth),tip=S(add(o.mouth,o.dir)),dx=tip[0]-m[0],dy=tip[1]-m[1],l=Math.hypot(dx,dy);const ux=l>.01?dx/l:0,uy=l>.01?dy/l:-1;const x=m[0]+ux*15,y=m[1]+uy*15;const on=A.sel&&A.sel.type==='port'&&A.sel.part===o.part&&A.sel.port===o.port.id;
  open+=`<g class="hot${on?' on':''}" data-asm="port" data-part="${o.part}" data-port="${o.port.id}" role="button" aria-label="Åpning ${esc(o.port.label)}"><line x1="${m[0].toFixed(1)}" y1="${m[1].toFixed(1)}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11"/><path d="M${x-4.5} ${y}h9M${x} ${y-4.5}v9"/></g>`;}
 const ax=[[1,0,0,'x'],[0,1,0,'y'],[0,0,1,'z']].map(([a,b,c,n])=>{const p0=P([0,0,0]),p1=P([a,b,c]);const dx=p1[0]-p0[0],dy=p1[1]-p0[1];if(Math.hypot(dx,dy)<.2)return `<circle cx="34" cy="${h-34}" r="2.5"/><text x="40" y="${h-38}">${n}</text>`;return `<line x1="34" y1="${h-34}" x2="${34+dx*18}" y2="${h-34+dy*18}"/><text x="${34+dx*25-3}" y="${h-34+dy*25+3}">${n}</text>`;}).join('');
 return `<svg class="asm-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Montering vist ${PROJ[A.proj].label.toLowerCase()}"><g class="axes" aria-hidden="true">${ax}</g>${body}${labels}${joints}${open}</svg>`;
}

/* ---------- Scene for 3D ---------- */
function scene3D(W){return {parts:W.parts.map(wp=>({id:wp.id,approx:wp.spec.approx,selected:!!(A.sel&&A.sel.type==='part'&&A.sel.part===wp.id),segs:wp.segs,pipe:wp.spec.kind==='pipe'?{len:wp.spec.params.len,mid:mul(add(wp.segs[0].a,wp.segs[0].b),.5)}:null})),joints:W.joints.map(j=>({pos:j.pos,status:j.fit.status,label:j.fit.label,child:j.child})),open:W.open.map(o=>({part:o.part,port:o.port.id,label:o.port.label,pos:o.mouth,dir:o.dir,on:!!(A.sel&&A.sel.type==='port'&&A.sel.part===o.part&&A.sel.port===o.port.id)})),bounds:W.bounds};}

/* ---------- Views ---------- */
const ic={
 plus:'<path d="M12 5v14M5 12h14"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',rot:'<path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/>',rotl:'<path d="M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5"/>',
 fit:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',swap:'<path d="M7 7h12l-3-3M17 17H5l3 3"/>',copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
 job:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12h18"/>',ext:'<path d="M14 3h7v7m0-7L10 14M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5"/>',x:'<path d="m6 6 12 12M6 18 18 6"/>',arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',
 cube:'<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12 4 7.5"/>',plan:'<path d="M4 4h16v16H4zM4 12h9v8M13 4v4"/>',zin:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M8 10.5h5M10.5 8v5"/>',zout:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M8 10.5h5"/>'
};
const icon=(n,c='')=>`<svg class="ico ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ic[n]||''}</svg>`;
const badge=f=>`<span class="asm-badge ${f.status}">${f.label}</span>`;
function reasonsHTML(f,compact){
 const li=(cls,t)=>`<li class="${cls}">${esc(t)}</li>`;
 return `<ul class="asm-reasons">${f.no.map(t=>li('no',t)).join('')}${f.miss.map(t=>li('check',t)).join('')}${compact?'':f.ok.map(t=>li('fits',t)).join('')}${f.notes.map(t=>li('note',t)).join('')}</ul>${!compact&&f.src.length?`<p class="asm-src">Grunnlag: ${f.src.map(s=>s.url?`<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)}</a>`:esc(s.label)).join(' · ')}</p>`:''}`;
}
function startHTML(){
 const quick=['cu-15','cu-22','cu-28','pp-2418-15-15-15','pp-2416-15','pp-2418-22-22-22'].map(id=>Data.byId.get(id));
 return `<div class="asm-start"><div class="asm-start-art" aria-hidden="true"><svg viewBox="0 0 220 120" fill="none"><path d="M18 92h62a26 26 0 0 0 26-26V24" stroke="#c27a4c" stroke-width="14"/><path d="M106 60h96" stroke="#c27a4c" stroke-width="14"/><rect x="96" y="48" width="22" height="24" rx="3" fill="#b4683e"/><circle cx="202" cy="60" r="11" fill="none" stroke="currentColor" stroke-width="2"/><path d="M197 60h10M202 55v10" stroke="currentColor" stroke-width="2"/><circle cx="106" cy="18" r="11" fill="none" stroke="currentColor" stroke-width="2"/><path d="M101 18h10M106 13v10" stroke="currentColor" stroke-width="2"/></svg></div>
 <p class="eyebrow">START HER</p><h2>Velg første del.</h2><p class="hint">Deretter trykker du på en åpning <b class="asm-plus">+</b> for å se hvilke deler som passer.</p>
 <div class="asm-quick">${quick.map(d=>`<button class="btn" data-asm="add" data-def="${d.id}">${icon('plus')}${esc(d.kind==='pipe'?`Kobberrør ${d.d} mm`:cap1(d.name.replace('Profipress ','')))}</button>`).join('')}</div>
 ${A.tray.length?`<p class="eyebrow" style="margin-top:18px">FRA SØKET</p><div class="asm-quick">${A.tray.map((t,i)=>`<button class="btn" data-asm="add-tray" data-i="${i}">${icon('plus')}${esc(specOf(t)?.name||'Del')}</button>`).join('')}</div>`:''}
 <button class="btn ghost" data-asm="search" data-q="profipress">${icon('search')} Finn en del i søket</button></div>`;
}
function stageHTML(){return `<div class="asm-stage-inner" id="asm-stage-inner"></div><div class="asm-overlay" id="asm-overlay"></div>`;}
function toolbarHTML(){
 return `<div class="asm-toolbar"><div class="asm-seg" role="group" aria-label="Visning"><button data-asm="view" data-v="2d" aria-pressed="${A.view==='2d'}">${icon('plan')}2D</button><button data-asm="view" data-v="3d" aria-pressed="${A.view==='3d'}">${icon('cube')}3D</button></div>
 ${A.view==='2d'?`<div class="asm-proj" role="group" aria-label="Vinkel">${Object.entries(PROJ).map(([k,p])=>`<button class="chip" data-asm="proj" data-v="${k}" aria-pressed="${A.proj===k}">${p.label}</button>`).join('')}</div>`:'<p class="asm-help">Dra for å rotere. Knip eller rull for å zoome.</p>'}
 <div class="asm-tools"><button class="icon-only" data-asm="zoom" data-v="out" aria-label="Zoom ut" title="Zoom ut">${icon('zout')}</button><button class="icon-only" data-asm="zoom" data-v="in" aria-label="Zoom inn" title="Zoom inn">${icon('zin')}</button><button class="icon-only" data-asm="fit" aria-label="Vis hele monteringen" title="Vis hele">${icon('fit')}</button></div></div>`;
}
function legendHTML(){return `<div class="asm-legend"><span><i class="lg-open"></i>Åpning</span><span><i class="lg-fits"></i>Passer</span><span><i class="lg-check"></i>Må kontrolleres</span><span><i class="lg-no"></i>Passer ikke</span><span><i class="lg-appr"></i>Mål ikke dokumentert</span></div>`;}
function partHead(s){
 const pr=s.product,ids=[];if(pr?.nrf)ids.push(`NRF ${esc(pr.nrf)}`);else if(pr?.artnr)ids.push(`${esc(pr.kilde||'')} varenr. ${esc(pr.artnr)}`);if(s.article)ids.push(`Viega art. ${esc(s.article)}`);if(s.model)ids.push(`modell ${esc(s.model)}`);
 const docTxt=s.doc&&!s.approx?'<span class="asm-badge fits">Mål fra produsent</span>':s.approx?'<span class="asm-badge appr">Mål ikke dokumentert</span>':'<span class="asm-badge check">Må kontrolleres</span>';
 return `<div class="asm-part-head"><p class="eyebrow">${esc(s.group==='Fra søket'?'FRA SØKET'+(pr?.kilde?' · '+pr.kilde.toUpperCase():''):s.group.toUpperCase())}</p><h3>${esc(s.name)}</h3>${pr&&s.libName&&pr.navn!==s.libName?`<p class="hint">Tegnet som ${esc(s.libName)}</p>`:''}<div class="asm-ids">${docTxt}${ids.map(t=>`<span>${t}</span>`).join('')}</div></div>`;
}
function panelHTML(W){
 if(!W.parts.length)return `<p class="eyebrow">SLIK BRUKER DU DET</p><h2>Fra første del til materialliste.</h2><ol class="asm-steps"><li><b>Velg en åpning</b><span>Trykk på + ved enden av en del.</span></li><li><b>Finn en del som passer</b><span>Rørkassa viser delene som passer, og hva som må kontrolleres.</span></li><li><b>Vri en gren</b><span>Velg en del og vri den rundt tilkoblingen.</span></li><li><b>Samle delene</b><span>Materiallisten kan legges rett i jobben.</span></li></ol>`;
 const sel=A.sel;
 if(sel&&sel.type==='port'){
  const c=candidates(W,sel);if(!c.tp){A.sel=null;return panelHTML(W);}
  const groups=new Map();for(const x of c.lib){const g=x.def.group;if(!groups.has(g))groups.set(g,[]);groups.get(g).push(x);}
  return `<div class="asm-part-head"><p class="eyebrow">VALGT ÅPNING · ${esc(c.tp.label.toUpperCase())}</p><h3>${esc(c.tgt.spec.name)}</h3><p class="asm-conn">${esc(connText(c.tp.conn))}</p></div>${c.assumed?`<p class="asm-warn">${esc(c.assumed)} Forslagene under gjelder hvis antagelsen stemmer.</p>`:''}
  <button class="btn primary asm-wide" data-asm="search" data-q="${esc(searchQueryFor(c.tp.conn))}" data-pend="1">${icon('search')} Søk etter del til åpningen</button>
  ${c.tray.length?`<h4>Fra søket</h4><div class="asm-cands">${c.tray.map(x=>`<button class="asm-cand" data-asm="add-tray" data-i="${x.i}" data-port="${x.port}"${x.f.status==='no'?' disabled':''}><span><b>${esc(x.spec.name)}</b><small>${esc(x.spec.product?.kilde||'')}${x.f.status!=='fits'?' · '+esc((x.f.no[0]||x.f.miss[0]||'')):''}</small></span>${badge(x.f)}</button>`).join('')}</div>`:''}
  ${c.lib.length?[...groups].map(([g,xs])=>`<h4>${esc(g)} <span class="asm-count">${xs.length}</span></h4><div class="asm-cands">${xs.map(x=>`<button class="asm-cand" data-asm="add" data-def="${x.def.id}" data-port="${x.port}"><span><b>${esc(x.label)}</b><small>${x.via?'Kobles med '+esc(x.via.toLowerCase())+' · ':''}${x.def.article?'Viega art. '+esc(x.def.article):'EN 1057'}${x.why?' · '+esc(x.why):''}</small></span>${badge(x.f)}</button>`).join('')}</div>`).join(''):`<p class="asm-empty">${c.known?'Ingen deler i Rørkassas utvalg med dokumenterte mål passer denne åpningen.':'Tilkoblingstypen for denne åpningen står ikke i produktdataene, så Rørkassa kan ikke foreslå deler.'} Søk etter en del, så viser Rørkassa hva som må kontrolleres.</p>`}
  <p class="asm-src">Utvalget med dokumenterte mål er Viega Profipress/Sanpress og kobberrør etter EN 1057, 15–28 mm.</p>`;
 }
 if(sel&&sel.type==='part'){
  const wp=W.byId.get(sel.part);if(!wp){A.sel=null;return panelHTML(W);}
  const s=wp.spec,p=wp.part,isRoot=!p.parent,j=W.joints.find(x=>x.child===wp.id),kids=W.joints.filter(x=>x.parent===wp.id),open=W.open.filter(o=>o.part===wp.id);
  let pipe='';
  if(s.kind==='pipe'){const pi=pipeInfo(W,wp),missing=pi.ends.map(e=>e&&!e.ok?e.other.spec.name:null).filter(Boolean);
   pipe=`<div class="asm-fields"><div class="field"><label for="asm-len">Kapplengde <span class="u">(mm)</span></label><input id="asm-len" data-asm-input="len" inputmode="decimal" value="${mmTxt(s.params.len)}" autocomplete="off"></div>
   ${pi.cc!=null?`<div class="field"><label for="asm-cc">Senter–senter <span class="u">(mm)</span></label><input id="asm-cc" data-asm-input="cc" inputmode="decimal" value="${mmTxt(pi.cc)}" autocomplete="off"></div>`:''}
   ${p.lib?`<div class="field"><label for="asm-wall">Veggtykkelse</label><select id="asm-wall" data-asm-input="wall">${[0.8,1.0,1.2,1.5].map(w=>`<option value="${w}"${w===s.params.wall?' selected':''}>${wTxt(w)} mm</option>`).join('')}</select></div>`:''}</div>
   <p class="asm-note">${pi.cc!=null?`Senter–senter = kapplengde + Z ${mmTxt(pi.ends[0].z)} + Z ${mmTxt(pi.ends[1].z)} mm. Endrer du senter–senter, regnes kapplengden ut.`:missing.length?`Senter–senter vises ikke fordi Z-målet ikke er bekreftet for ${esc(missing.join(' og '))}.`:'Senter–senter vises når begge rørendene sitter i et bend eller T-stykke med dokumentert Z-mål.'}</p>`;}
  const turn=isRoot?`<h4>Retning</h4><div class="asm-row">${[['x','Liggende'],['z','På tvers'],['y','Loddrett']].map(([k,n])=>`<button class="chip" data-asm="root-dir" data-v="${k}" aria-pressed="${A.rootDir===k}">${n}</button>`).join('')}</div><h4>Vri rundt egen akse <span class="asm-count">${((A.rootTwist%360)+360)%360}°</span></h4>${twistButtons()}`
   :`<h4>Vri grenen <span class="asm-count">${(((p.twist||0)%360)+360)%360}°</span></h4><p class="asm-note">Delen og alt som er koblet etter den, vris rundt tilkoblingen.</p>${twistButtons()}`;
  const conn=(x,other,dir)=>`<li><button class="asm-joint" data-asm="part" data-id="${dir==='in'?x.parent:x.child}">${badge(x.fit)}<span><b>${esc(other)}</b><small>${esc((dir==='in'?x.cport:x.pport).label)} · ${esc(connText((dir==='in'?x.cport:x.pport).conn))}</small></span></button>${x.fit.status!=='fits'?reasonsHTML(x.fit,true):''}</li>`;
  return `${partHead(s)}
  ${p.how&&!p.lib?`<p class="asm-note">${esc(p.how)}.</p>`:''}${p.how&&p.lib&&p.product?`<p class="asm-note">Koblet til Viegas måltabell: ${esc(p.how)}.</p>`:''}
  ${s.assumed?`<p class="asm-warn">${esc(s.assumed)}</p>`:''}${s.notes.map(n=>`<p class="asm-warn">${esc(n)}</p>`).join('')}
  ${s.approx?'<p class="asm-warn">Produsentens mål er ikke kjent for denne delen. Tegningen er en illustrasjon, og målene kan ikke brukes til kapping.</p>':''}
  ${pipe}
  ${s.facts.length?`<ul class="asm-facts">${s.facts.map(f=>`<li>${esc(f)}</li>`).join('')}</ul>`:''}
  ${j||kids.length?`<h4>Tilkoblinger</h4><ul class="asm-joints">${j?conn(j,W.byId.get(j.parent).spec.name,'in'):''}${kids.map(k=>conn(k,W.byId.get(k.child).spec.name,'out')).join('')}</ul>`:''}
  ${j&&j.fit.status==='fits'?`<details class="asm-why"><summary>Hvorfor passer den?</summary>${reasonsHTML(j.fit)}</details>`:''}
  ${open.length?`<h4>Åpne ender</h4><div class="asm-row">${open.map(o=>`<button class="btn sm" data-asm="port" data-part="${o.part}" data-port="${o.port.id}">${icon('plus')}${esc(o.port.label)}</button>`).join('')}</div>`:''}
  ${turn}
  <div class="asm-actions">${!isRoot&&geoOf(s).ports.length>1?`<button class="btn sm" data-asm="swap">${icon('swap')} Bytt tilkoblingsende</button>`:''}${s.src?.url?`<a class="btn sm ghost" href="${esc(s.src.url)}" target="_blank" rel="noopener noreferrer">Produsentdata ${icon('ext')}</a>`:''}${s.product?.url?`<a class="btn sm ghost" href="${esc(s.product.url)}" target="_blank" rel="noopener noreferrer">Produktside ${icon('ext')}</a>`:''}
  ${A.confirm==='remove:'+wp.id?`<div class="confirm"><p>Fjerne ${subtreeSize(wp.id)>1?`denne delen og ${subtreeSize(wp.id)-1} ${subtreeSize(wp.id)===2?'del':'deler'} etter den`:'denne delen'}?</p><button class="btn danger sm" data-asm="remove-yes">Fjern</button><button class="btn sm" data-asm="confirm-no">Avbryt</button></div>`:`<button class="btn sm danger ghost" data-asm="remove">${icon('trash')} Fjern${subtreeSize(wp.id)>1?` (${subtreeSize(wp.id)} deler)`:''}</button>`}</div>`;
 }
 return `<p class="eyebrow">NESTE STEG</p><h2>Velg en åpning eller en del.</h2><p class="hint">Trykk på <b class="asm-plus">+</b> i tegningen, eller velg en åpen ende her.</p><div class="asm-row">${W.open.slice(0,12).map(o=>`<button class="btn sm" data-asm="port" data-part="${o.part}" data-port="${o.port.id}">${icon('plus')}${esc(cap1(W.byId.get(o.part).spec.name.replace('Profipress ','')))} · ${esc(o.port.label.toLowerCase())}</button>`).join('')}</div>`;
}
function twistButtons(){return `<div class="asm-twist">${[-90,-45,-15,15,45,90].map(v=>`<button class="btn sm" data-asm="twist" data-v="${v}" aria-label="Vri ${v>0?'med':'mot'} klokka ${Math.abs(v)} grader">${icon(v<0?'rotl':'rot')}${v>0?'+':'−'}${Math.abs(v)}°</button>`).join('')}<button class="btn sm ghost" data-asm="twist0">0°</button></div>`;}
function checkHTML(W){
 const s=summary(W);if(!W.parts.length)return `<h2>Kontroll</h2><p class="hint">Tilkoblingene kontrolleres når du setter sammen deler.</p>`;
 const order={no:0,check:1,fits:2};const js=[...W.joints].sort((a,b)=>order[a.fit.status]-order[b.fit.status]);
 return `<div class="asm-head-row"><h2>Kontroll</h2><span class="hint">${s.open} ${s.open===1?'åpen ende':'åpne ender'}</span></div><div class="asm-sum">${['fits','check','no'].map(k=>`<div class="${k}"><b>${s.n[k]}</b><span>${{fits:'Passer',check:'Må kontrolleres',no:'Passer ikke'}[k]}</span></div>`).join('')}</div>
 ${js.length?`<ul class="asm-joints">${js.map(j=>`<li><button class="asm-joint" data-asm="part" data-id="${j.child}">${badge(j.fit)}<span><b>${esc(W.byId.get(j.parent).spec.name)} → ${esc(W.byId.get(j.child).spec.name)}</b><small>${esc(j.pport.label)} · ${esc(connText(j.pport.conn))}</small></span></button>${j.fit.status!=='fits'?reasonsHTML(j.fit,true):''}</li>`).join('')}</ul>`:''}
 ${A.confirm==='reset'?`<div class="confirm"><p>Fjerne hele monteringen? Listen «Fra søket» beholdes.</p><button class="btn danger sm" data-asm="clear-all">Fjern alt</button><button class="btn sm" data-asm="confirm-no">Avbryt</button></div>`:`<div class="asm-actions"><button class="btn sm ghost" data-asm="reset">${icon('trash')} Start på nytt</button></div>`}`;
}
function bomHTML(W){
 if(!W.parts.length)return `<h2>Materialliste</h2><p class="hint">Delene du setter sammen, samles her.</p>`;
 const rows=bom(W),job=Host.activeJobName();
 return `<div class="asm-head-row"><div><p class="eyebrow">SAMLET FRA MONTERINGEN</p><h2>Materialliste</h2></div><div class="asm-actions"><button class="btn primary" data-asm="to-job">${icon('job')} ${job?`Legg i «${esc(job)}»`:'Legg i ny jobb'}</button><button class="btn" data-asm="copy-bom">${icon('copy')} Kopier liste</button></div></div>
 <ul class="asm-bom-list">${rows.map(r=>`<li><span class="asm-qty">${r.pipe?mTxt(r.len)+' m':r.qty+' stk'}</span><span class="asm-bom-name"><b>${esc(r.name)}</b><small>${r.nrf?'NRF '+esc(r.nrf):r.artnr?(r.kilde==='Viega'?'Viega art. ':esc(r.kilde||'Grossist')+' varenr. ')+esc(r.artnr):'Nummer ikke valgt'}${r.pipe?` · ${r.qty} ${r.qty===1?'rørbit':'rørbiter'}, sum kapplengder`:''}${r.status==='check'?' · <em>må kontrolleres</em>':''}</small></span>${r.nrf?'':`<button class="btn sm ghost" data-asm="search" data-q="${esc(r.search)}">${icon('search')} Finn NRF</button>`}</li>`).join('')}</ul>
 <p class="asm-note">Rørlengden er summen av kapplengdene, uten kappetillegg. Viega-artikkelnummer er produsentens nummer, ikke NRF. Velg delen i søket for å få grossistens nummer.</p>`;
}
function trayHTML(){if(!A.tray.length)return '';return `<section class="card asm-tray"><div class="asm-head-row"><h2>Fra søket <span class="asm-count">${A.tray.length}</span></h2><span class="hint">Velg en åpning for å se om de passer</span></div><ul>${A.tray.map((t,i)=>{const s=specOf(t);return `<li><span><b>${esc(s?.name||'Del')}</b><small>${esc(t.how||'')}${s?.product?.kilde?' · '+esc(s.product.kilde):''}</small></span>${!A.parts.length?`<button class="btn sm" data-asm="add-tray" data-i="${i}">Start med denne</button>`:''}<button class="icon-only" data-asm="tray-del" data-i="${i}" aria-label="Fjern ${esc(s?.name||'del')} fra listen">${icon('x')}</button></li>`;}).join('')}</ul></section>`;}

function html(){
 unmount();const W=world();
 return `<div class="page-head"><div><p class="eyebrow">KONTROLL FØR KJØP</p><h1>Bygg sammen</h1><p class="subtitle">Sett delene sammen, se dem fra flere vinkler og få materiallisten.</p></div><span class="guide-checked">Viega-mål kontrollert ${Data.CHECKED}</span></div>
 <div class="asm-layout"><section class="asm-stage-card"><div id="asm-toolbar">${W.parts.length?toolbarHTML():''}</div><div class="asm-stage v${A.view}" id="asm-stage">${W.parts.length?stageHTML():startHTML()}</div><div id="asm-flash" class="asm-flash" role="status" aria-live="polite"></div>${W.parts.length?legendHTML():''}</section>
 <aside class="asm-side"><section class="card asm-panel" id="asm-panel">${panelHTML(W)}</section><section class="card asm-check" id="asm-check">${checkHTML(W)}</section></aside></div>
 <div id="asm-tray">${trayHTML()}</div><section class="card asm-bom" id="asm-bom">${bomHTML(W)}</section>
 <p class="asm-foot">Dokumenterte mål: Viega Profipress (kobber) og Sanpress gjengeoverganger, 15–28 mm, fra viega.co.uk kontrollert ${Data.CHECKED}. «Passer» betyr at dimensjon, tilkoblingstype og rørkrav stemmer i dataene. Det erstatter ikke produsentens monteringsanvisning. Delene fra søket tolkes fra produktnavnet, og det som mangler, står som «Må kontrolleres». Monteringen lagres bare på denne enheten.</p>`;
}

/* ---------- Painting ---------- */
let R3=null,ro=null,lastW=null;
function paintStage(W){
 const st=$('#asm-stage');if(!st)return;
 if(!W.parts.length){st.className='asm-stage start';st.innerHTML=startHTML();$('#asm-toolbar').innerHTML='';destroy3D();return;}
 if(!$('#asm-stage-inner')){st.innerHTML=stageHTML();$('#asm-toolbar').innerHTML=toolbarHTML();}
 st.className='asm-stage v'+A.view;
 const inner=$('#asm-stage-inner'),ov=$('#asm-overlay');
 if(A.view==='3d'){
  if(!root.RorkassaAssembly3D){inner.innerHTML='<p class="asm-empty">3D-visningen kunne ikke lastes. Bruk 2D.</p>';return;}
  if(!R3||!R3.alive()){inner.innerHTML='<canvas class="asm-canvas" aria-label="3D-visning av monteringen. Dra for å rotere."></canvas>';ov.innerHTML='';R3=root.RorkassaAssembly3D.create($('canvas',inner),ov,{onPick:id=>{A.sel=id?{type:'part',part:id}:null;A.confirm=null;paint();},onFail:msg=>{inner.innerHTML=`<p class="asm-empty">${esc(msg)}</p>`;R3=null;}});if(!R3)return;R3.setScene(scene3D(W),true);}
  else R3.setScene(scene3D(W),false);
 }else{
  destroy3D();ov.innerHTML='';const w=st.clientWidth||600,h=st.clientHeight||380;inner.innerHTML=svg2D(W,w,h);
 }
}
function destroy3D(){if(R3){R3.destroy();R3=null;}}
function paint(opts={}){
 const W=world();lastW=W;if(!$('#asm-panel'))return;
 paintStage(W);
 $('#asm-panel').innerHTML=panelHTML(W);$('#asm-check').innerHTML=checkHTML(W);$('#asm-bom').innerHTML=bomHTML(W);$('#asm-tray').innerHTML=trayHTML();
 const tb=$('#asm-toolbar');if(tb&&W.parts.length&&!opts.keepToolbar)tb.innerHTML=toolbarHTML();
 const legend=$('.asm-legend');if(W.parts.length&&!legend)$('#asm-flash')?.insertAdjacentHTML('afterend',legendHTML());if(!W.parts.length&&legend)legend.remove();
 if(A.flash){const f=$('#asm-flash');if(f){f.textContent=A.flash;f.classList.add('on');clearTimeout(paint.t);paint.t=setTimeout(()=>f.classList.remove('on'),2600);}A.flash='';}
}
function mount(){
 paint();const st=$('#asm-stage');
 if(st&&'ResizeObserver' in root){ro=new ResizeObserver(()=>{if(A.view==='2d'&&lastW&&lastW.parts.length){const inner=$('#asm-stage-inner');if(inner)inner.innerHTML=svg2D(lastW,st.clientWidth,st.clientHeight);}else R3?.resize();});ro.observe(st);}
 bind2DGestures();
}
function unmount(){ro?.disconnect();ro=null;destroy3D();}

/* 2D pan by dragging, zoom by wheel */
let gestureBound=false;
function bind2DGestures(){
 if(gestureBound)return;gestureBound=true;let drag=null;
 document.addEventListener('pointerdown',e=>{const st=e.target.closest?.('#asm-stage.v2d');if(!st||e.pointerType!=='mouse'||e.target.closest('[data-asm]'))return;drag={x:e.clientX,y:e.clientY,p:[...A.pan],moved:false};});
 document.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>4)drag.moved=true;if(!drag.moved)return;A.pan=[drag.p[0]+dx,drag.p[1]+dy];const st=$('#asm-stage'),inner=$('#asm-stage-inner');if(st&&inner&&lastW)inner.innerHTML=svg2D(lastW,st.clientWidth,st.clientHeight);});
 document.addEventListener('pointerup',e=>{if(drag&&!drag.moved&&e.target.closest?.('#asm-stage.v2d')&&!e.target.closest('[data-asm]')&&A.sel){A.sel=null;A.confirm=null;paint();}drag=null;});
 document.addEventListener('wheel',e=>{const st=e.target.closest?.('#asm-stage.v2d');if(!st)return;e.preventDefault();A.zoom=Math.max(.3,Math.min(8,A.zoom*(e.deltaY<0?1.12:1/1.12)));const inner=$('#asm-stage-inner');if(inner&&lastW)inner.innerHTML=svg2D(lastW,st.clientWidth,st.clientHeight);},{passive:false});
}

/* ---------- Events ---------- */
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-asm]');if(!b||b.disabled)return;
 const act=b.dataset.asm;
 switch(act){
  case 'view':A.view=b.dataset.v;persist();paint();break;
  case 'proj':A.proj=b.dataset.v;A.zoom=1;A.pan=[0,0];persist();paint();break;
  case 'fit':A.zoom=1;A.pan=[0,0];if(A.view==='3d')R3?.fit();else paint();break;
  case 'zoom':if(A.view==='3d')R3?.zoom(b.dataset.v==='in'?1/1.25:1.25);else{A.zoom=Math.max(.3,Math.min(8,A.zoom*(b.dataset.v==='in'?1.25:1/1.25)));paint();}break;
  case 'port':A.sel={type:'port',part:b.dataset.part,port:b.dataset.port};A.confirm=null;paint();if(matchMedia('(max-width:900px)').matches)$('#asm-panel')?.scrollIntoView({behavior:'smooth',block:'start'});break;
  case 'part':A.sel={type:'part',part:b.dataset.id};A.confirm=null;paint();break;
  case 'add':{const d=Data.byId.get(b.dataset.def);if(!d)break;const p=attach({lib:d.id},b.dataset.port);if(p){A.zoom=1;A.pan=[0,0];paint();R3?.fit();}break;}
  case 'add-tray':{const t=A.tray[+b.dataset.i];if(!t)break;const p=attach(t,b.dataset.port);if(p){A.tray.splice(+b.dataset.i,1);persist();A.zoom=1;A.pan=[0,0];paint();R3?.fit();}break;}
  case 'tray-del':A.tray.splice(+b.dataset.i,1);persist();paint();break;
  case 'twist':case 'twist0':{const id=A.sel?.part,p=id&&partById(id);if(!p)break;if(!p.parent)A.rootTwist=act==='twist0'?0:(A.rootTwist+Number(b.dataset.v))%360;else p.twist=act==='twist0'?0:((p.twist||0)+Number(b.dataset.v))%360;persist();paint();break;}
  case 'root-dir':A.rootDir=b.dataset.v;persist();paint();R3?.fit();break;
  case 'swap':if(A.sel?.part){swapEnd(A.sel.part);paint();}break;
  case 'remove':A.confirm='remove:'+A.sel?.part;paint();break;
  case 'remove-yes':if(A.sel?.part){const n=removePart(A.sel.part);A.flash=n>1?`${n} deler er fjernet`:'Delen er fjernet';paint();}break;
  case 'confirm-no':A.confirm=null;paint();break;
  case 'reset':A.confirm='reset';paint();break;
  case 'search':{const q=b.dataset.q||'profipress';A.pending=b.dataset.pend&&A.sel?.type==='port'?{...A.sel}:null;Host.search(q);if(A.pending)Host.toast('Trykk «Bygg» på delen som skal kobles til åpningen');break;}
  case 'pending-cancel':A.pending=null;Host.refresh();break;
  case 'to-job':{const W=world();if(!W.parts.length)break;const name=Host.addLines(bomLines(W));Host.toast(`Materiallisten er lagt i «${name}»`);paint();break;}
  case 'copy-bom':{const W=world();Host.copy(bomText(W),'Materiallisten er kopiert');break;}
  case 'clear-all':A.parts=[];A.sel=null;A.confirm=null;persist();paint();break;
 }
});
document.addEventListener('change',e=>{
 const t=e.target;if(!t.dataset||!t.dataset.asmInput)return;const id=A.sel?.part,p=id&&partById(id);if(!p)return;
 if(t.dataset.asmInput==='wall'){p.wall=Number(t.value);persist();paint();return;}
 const v=numIn(t.value);
 if(t.dataset.asmInput==='len'){if(v==null||v<=0||v>12000){Host.toast('Skriv en kapplengde mellom 1 og 12 000 mm');t.value=mmTxt(p.len);return;}p.len=v;persist();paint();}
 if(t.dataset.asmInput==='cc'){const W=world(),wp=W.byId.get(p.id),pi=pipeInfo(W,wp);if(pi.cc==null)return;const z=pi.ends[0].z+pi.ends[1].z;if(v==null||v-z<=0){Host.toast(`Senter–senter må være mer enn ${mmTxt(z)} mm`);t.value=mmTxt(pi.cc);return;}p.len=Math.round((v-z)*10)/10;persist();paint();Host.toast(`Kapplengde: ${mmTxt(p.len)} mm`);}
});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.dataset?.asmInput&&e.target.tagName==='INPUT'){e.preventDefault();e.target.blur();}});

/* ---------- From the product search ---------- */
function addFromCatalogue(item){
 const src=parseProduct(item);
 if(A.pending){const pend=A.pending;A.pending=null;const W=world();const tgt=W.byId.get(pend.part),tp=tgt&&tgt.ports.find(q=>q.id===pend.port);const free=tp&&W.open.some(o=>o.part===pend.part&&o.port.id===pend.port);
  if(free){const s=specOf(makePart(src));const rank={fits:0,check:1,no:2};const best=geoOf(s).ports.map(q=>({q,f:fit({name:tgt.spec.name,conn:tp.conn},{name:s.name,conn:s.conns[q.id]})})).sort((x,y)=>rank[x.f.status]-rank[y.f.status])[0];
   if(best.f.status==='no'){A.tray.push(src);persist();return {attached:false,message:`Passer ikke: ${best.f.no[0]} Delen er lagt i listen «Fra søket».`};}
   A.sel={type:'port',part:pend.part,port:pend.port};const p=attach(src,best.q.id);return {attached:!!p,message:`${s.name}: ${best.f.label.toLowerCase()}`};}
 }
 if(!A.parts.length){A.sel=null;const p=attach(src);return {attached:!!p,message:`${specOf(p).name} er første del i Bygg sammen`};}
 if(A.tray.length>=60)A.tray.shift();A.tray.push(src);persist();return {attached:false,message:'Lagt i Bygg sammen. Velg en åpning der, så ser du om delen passer.'};
}
function pendingHTML(){if(!A.pending)return '';const W=world(),tgt=W.byId.get(A.pending.part),tp=tgt&&tgt.ports.find(q=>q.id===A.pending.port);if(!tp){A.pending=null;return '';}
 return `<div class="asm-pending" role="status"><div><b>Velger del til ${esc(tgt.spec.name)}</b><span>${esc(tp.label)} · ${esc(connText(tp.conn))}. Trykk «Bygg» på delen som skal kobles på.</span></div><a class="btn sm" href="#bygg">Tilbake</a><button class="btn sm ghost" data-asm="pending-cancel">Avbryt</button></div>`;}

function pendingSize(){if(!A.pending)return null;const W=world(),t=W.byId.get(A.pending.part),q=t&&t.ports.find(x=>x.id===A.pending.port);return q&&q.conn?{d:q.conn.d||null,thread:q.conn.size||null}:null;}
root.RorkassaAssembly={html,mount,unmount,addFromCatalogue,pendingHTML,pendingSize,connect:h=>{Host={...Host,...h};},_:{fit,parseProduct,world,specOf,geometry,bom,A,attach,removePart,candidates,pipeInfo}};
})(globalThis);
