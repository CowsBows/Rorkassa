/* Rørkassa 9.9.44 – søkemotoren.
   Gjør søket smartere uten å sende noe nytt ut av telefonen:
   - Rangerer treffene etter hvor godt de passer søket (ikke bare hvem som svarte først).
   - Kjenner fagord: «albue» finner bend, «tee» finner T-stykke, «cu» finner kobber osv.
   - Tåler skrivefeil: «kobebr» finner kobber, «kuleventill» finner kuleventil.
   - Forstår dimensjoner skrevet ulikt: «15mm», «15 mm», «22x15», «DN 15», «½"».
   - Forstår sammensatte ord: «kobber rør» finner «Kobberrør» og omvendt. */
(function(root){
'use strict';

/* Ord som betyr det samme for en rørlegger. Første ord er det vi samler dem under. */
const GROUPS=[
 ['bend','albue','kne','bøy','bøyning'],
 ['tstykke','t-stykke','t stykke','t-rør','t rør','tee','t-kobling','t kobling','grenrør'],
 ['overgang','reduksjon','redusering','overgangsmuffe','reduksjonsmuffe'],
 ['kobber','cu'],
 ['rustfri','rustfritt','rf','inox','stål rustfritt'],
 ['syrefast','syrefaste'],
 ['pex','pe-x'],
 ['kompositt','komposittrør','alupex','multilayer','mlc'],
 ['kuleventil','kule ventil','kuleventiler','kulekran'],
 ['stengeventil','stoppekran','stengekran'],
 ['tilbakeslagsventil','tilbakeslag','tbs','tilbakeslagventil'],
 ['sikkerhetsventil','sikkerhets ventil'],
 ['blandebatteri','batteri','ettgreps','ettgrepsbatteri'],
 ['termostat','termostatisk'],
 ['wc','toalett','klosett','do'],
 ['servant','håndvask','vask'],
 ['varmtvannsbereder','bereder','vvb','varmtvannstank'],
 ['sirkulasjonspumpe','sirk pumpe','sirkpumpe'],
 ['gulvsluk','sluk'],
 ['fordelerskap','skap for fordeler','rør i rør skap'],
 ['fordeler','manifold','stokk'],
 ['ekspansjonskar','ekspansjonstank','trykkekspansjon'],
 ['pakning','tetning','o-ring','oring'],
 ['nippel','dobbelnippel'],
 ['kappe','endelokk','lokk','plugg','propp'],
 ['klips','klammer','rørklammer'],
 ['isolasjon','rørisolasjon','isolering'],
 ['avløp','avløpsrør','pp-rør','pp rør'],
 ['innvendig','iv','innv gjenge'],
 ['utvendig','uv','utv gjenge'],
 ['press','pressfitting','presskobling'],
 ['klem','klemring','klemringskobling','klemkobling'],
];

/* Rydd tekst likt for søk og produktnavn: små bokstaver, æøå uten prikker, dimensjoner skrevet likt */
function base(s){
 return String(s==null?'':s).toLocaleLowerCase('nb').normalize('NFKC')
  .replace(/1⁄2|½/g,'1/2').replace(/3⁄4|¾/g,'3/4').replace(/1⁄4|¼/g,'1/4').replace(/⅜/g,'3/8').replace(/⅛/g,'1/8')
  .replace(/[″”“]/g,'"').replace(/(\d),(\d)/g,'$1.$2')
  .replace(/æ/g,'ae').replace(/ø/g,'o').replace(/å/g,'a').normalize('NFKD').replace(/[̀-ͯ]/g,'');
}
function tidy(s){
 return base(s)
  .replace(/(\d)\s*[x×*]\s*(?=\d)/g,'$1 ')          /* 22x15 → 22 15 */
  .replace(/(\d)(mm|cm|m|bar|l|kw|w|v|"|tom|tommer)\b/g,'$1 $2') /* 15mm → 15 mm */
  .replace(/\bdn\s*(\d)/g,'dn$1')                    /* DN 15 → dn15 */
  .replace(/[^a-z0-9/".]+/g,' ').replace(/(^|\s)\.|\.(\s|$)/g,' ')
  .replace(/\s+/g,' ').trim();
}
/* Fraser og synonymer gjøres om til ett felles ord, både i søket og i produktnavnet */
const PHRASES=[],WORD=new Map();
/* 9.9.54: den store ordlista (sokeord.js) legges til. Fagordene øverst i denne fila vinner hvis et ord står to steder. */
if(Array.isArray(root.RorkassaSokeord))for(const g of root.RorkassaSokeord)if(Array.isArray(g)&&g.length>1)GROUPS.push(g);
const seenPhrase=new Set();
for(const g of GROUPS){const canon=tidy(g[0]).replace(/\s+/g,'');for(const w of g){const t=tidy(w);if(!t)continue;if(t.includes(' ')){if(seenPhrase.has(t))continue;seenPhrase.add(t);PHRASES.push([new RegExp('(^| )'+t.replace(/[.*+?^${}()|[\]\\/]/g,'\\$&')+'(?= |$)','g'),'$1'+canon]);}else if(!WORD.has(t))WORD.set(t,canon);}}
PHRASES.sort((a,b)=>b[0].source.length-a[0].source.length);
function phrased(s){let t=' '+tidy(s)+' ';for(const [re,to] of PHRASES)t=t.replace(re,to);return t.trim().split(' ').filter(Boolean);}
/* Produktnavn: både ordene slik de står og fellesordet for synonymene */
function canon(s){const out=[];for(const w of phrased(s)){out.push(w);const c=WORD.get(w);if(c&&c!==w)out.push(c);}return out.join(' ');}
const STOP=new Set(['og','i','til','med','for','av','pa','en','et','som','the','to']);
/* Søket: hvert ord blir en liste med alternativer (ordet selv + fellesordet) */
/* 9.9.54: bøyninger – «ventiler», «rørene», «bendene», «koblingen» søker også på grunnordet */
function stem(w){
 if(w.length<5||/\d/.test(w))return '';
 for(const e of ['ene','ane','er','en','et','a','e'])if(w.endsWith(e)&&w.length-e.length>=(e.length>=3?3:4))return w.slice(0,-e.length);
 if(w.endsWith('ene')&&w.length>=5)return w.slice(0,-3);
 return '';
}
function tokens(q){return phrased(q).filter(w=>!STOP.has(w)).map(w=>{const out=[w];const c=WORD.get(w);if(c&&c!==w)out.push(c);const st=stem(w);if(st&&!out.includes(st)){out.push(st);const c2=WORD.get(st);if(c2&&!out.includes(c2))out.push(c2);}return out;});}
const alt=(qa,words,joined)=>Math.max(...qa.map((q,i)=>wordScore(q,words,joined)*(i?.95:1)));

/* Antall endringer for å gjøre a til b (stopper tidlig når det blir for mange) */
function dist(a,b,max){
 if(a===b)return 0;const la=a.length,lb=b.length;if(Math.abs(la-lb)>max)return max+1;
 let prev=new Array(lb+1),cur=new Array(lb+1),pp=null;
 for(let j=0;j<=lb;j++)prev[j]=j;
 for(let i=1;i<=la;i++){
  cur[0]=i;let best=i;
  for(let j=1;j<=lb;j++){
   let v=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));
   if(pp&&i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])v=Math.min(v,pp[j-2]+1); /* byttet om to bokstaver */
   cur[j]=v;if(v<best)best=v;
  }
  if(best>max)return max+1;
  pp=prev.slice();[prev,cur]=[cur,prev];
 }
 return prev[lb];
}
const allowed=w=>/\d/.test(w)?0:w.length>=8?2:w.length>=4?1:0;

/* Hvor godt passer ett søkeord mot ordene i et felt? 0 = ikke i det hele tatt */
function wordScore(q,words,joined){
 let best=0;const num=/^\d/.test(q),max=allowed(q);
 for(const w of words){
  if(w===q)return 10;
  if(num)continue;                                   /* tall må stemme helt: 15 er ikke 150 */
  if(w.startsWith(q))best=Math.max(best,q.length>=3?8:6);
  else if(q.length>=3&&w.includes(q))best=Math.max(best,5); /* «ror» i «kobberror» */
  else if(max&&best<4&&w[0]===q[0]&&w.length>=q.length-max&&[q.length,q.length+1,q.length-1].some(n=>n<=w.length&&dist(q,w.slice(0,n),max)<=max))best=Math.max(best,3.5);
 }
 if(!best&&!num&&q.length>=4&&joined.includes(q))best=4; /* «kobberror» i «kobber ror» */
 return best;
}
function fields(item){
 if(item.__sk)return item.__sk;
 const mk=s=>{const t=canon(s);return {w:t.split(' ').filter(Boolean),j:t.replace(/ /g,'')};};
 const f={name:mk(item.navn||item.name||''),extra:mk([item.brand,item.category,item.kilde,item.material,item.type].filter(Boolean).join(' ')),
  nrf:String(item.nrf||'').replace(/\s/g,''),art:base(item.artnr||'').replace(/\s/g,''),len:String(item.navn||'').length};
 try{Object.defineProperty(item,'__sk',{value:f,enumerable:false,configurable:true});}catch(e){}
 return f;
}
/* Poeng for ett produkt. Høyere er bedre. 0 betyr at det ikke passer. */
function score(query,item,pre){
 const qt=pre||tokens(query);if(!qt.length)return 0;
 const f=fields(item),raw=String(query).replace(/\s/g,'');
 if(f.nrf&&raw===f.nrf)return 1000;
 if(f.art&&base(raw)===f.art)return 900;
 let sum=0,hit=0,inName=0,firstPos=-1;
 qt.forEach((qa,i)=>{
  const q=qa[0];
  if(/^\d{5,}$/.test(q)&&(f.nrf.startsWith(q)||f.art.startsWith(q))){sum+=12;hit++;return;}
  const a=alt(qa,f.name.w,f.name.j),b=alt(qa,f.extra.w,f.extra.j)*.6;
  const s=Math.max(a,b);if(s>0){sum+=s;hit++;if(a>=b)inName++;}
  if(i===0&&a>=8)firstPos=f.name.w.findIndex(w=>qa.some(x=>w.startsWith(x)));
 });
 if(!hit)return 0;
 const missing=qt.length-hit;
 let total=sum+(missing?0:25)-missing*14;
 if(inName===qt.length)total+=6;
 const firstNum=f.name.w.find(w=>/^\d/.test(w));if(firstNum&&qt.some(qa=>qa[0]===firstNum))total+=3; /* «15» er hoveddimensjonen */
 if(firstPos===0)total+=4;
 const phrase=qt.map(x=>x[0]).join(' ');if(qt.length>1&&f.name.w.join(' ').includes(phrase))total+=8;
 total-=Math.min(6,f.len/30);                       /* kort, presist navn før lange */
 return Math.max(.01,total);
}
/* Passer produktet alle ordene i søket (med synonymer og små skrivefeil)? */
function matchesAll(query,item,pre){
 const qt=pre||tokens(query);if(!qt.length)return false;const f=fields(item);
 const raw=String(query).replace(/\s/g,'');if(f.nrf&&f.nrf.startsWith(raw)&&/^\d{3,}$/.test(raw))return true;
 return qt.every(qa=>(/^\d{5,}$/.test(qa[0])&&(f.nrf.startsWith(qa[0])||f.art.startsWith(qa[0])))||alt(qa,f.name.w,f.name.j)>0||alt(qa,f.extra.w,f.extra.j)>0);
}
/* Sorter en liste etter relevans. Like poeng beholder rekkefølgen de hadde. */
function rank(query,items){
 const qt=tokens(query);if(!qt.length)return items;
 return items.map((v,i)=>[score(query,v,qt),i,v]).sort((a,b)=>b[0]-a[0]||a[1]-b[1]).map(x=>x[2]);
}
/* «Mente du …?»: rett ord som ikke finnes i ordlista til det nærmeste som gjør det */
function correct(query,vocab){
 if(!vocab||!vocab.size)return '';
 const parts=tidy(query).split(' ').filter(Boolean);let changed=false;
 const out=parts.map(w=>{
  const c=WORD.get(w)||w;if(vocab.has(c)||vocab.has(w)||/\d/.test(w)||w.length<4)return w;
  if([...vocab.keys()].some(v=>v.startsWith(w)))return w;
  const max=allowed(w);let best='',bd=max+1,bc=0;
  for(const [v,n] of vocab){if(Math.abs(v.length-w.length)>max||v[0]!==w[0]&&max<2)continue;const d=dist(w,v,max);if(d<bd||(d===bd&&n>bc)){bd=d;best=v;bc=n;}}
  if(best&&bd<=max){changed=true;return best;}return w;
 });
 return changed?out.join(' '):'';
}
function vocabOf(items,into){
 const m=into||new Map();
 for(const it of items){for(const w of tidy(it.navn||'').split(' '))if(w.length>=3&&!/\d/.test(w))m.set(w,(m.get(w)||0)+1);}
 return m;
}

/* Rask grovsiling uten skrivefeil-retting: brukes på tusenvis av lagrede deler per tastetrykk */
function quick(qt,c,cj){
 for(const qa of qt){let ok=false;for(const q of qa){if(/^\d/.test(q)?c.includes(' '+q+' '):(c.includes(q)||(q.length>=4&&cj.includes(q)))){ok=true;break;}}if(!ok)return false;}
 return true;
}
function prepText(item){const c=' '+canon([item.navn,item.brand,item.category,item.kilde,item.nrf,item.artnr].filter(Boolean).join(' '))+' ';return {c,cj:c.replace(/ /g,'')};}
/* 9.9.54: ord grossistene faktisk bruker i produktnavnene. Søket som sendes til dem, oversettes,
   så «albue 15» blir «bend 15» og «vvb 200» blir «bereder 200». Det du skrev, står urørt i søkefeltet. */
const SUPPLIER={albue:'bend',kne:'bend','bøy':'bend','bøyning':'bend',tee:'t-stykke','t-rør':'t-stykke','t-kobling':'t-stykke',
 cu:'kobber',inox:'rustfri',vvb:'bereder',varmtvannstank:'bereder',varmtvannsbereder:'bereder',stoppekran:'stengeventil',
 kulekran:'kuleventil',ballofiks:'ballofix',balofix:'ballofix',kopperrør:'kobberrør',klosett:'toalett',do:'toalett',
 skyllekasse:'sisterne',cisterne:'sisterne',innbygningssisterne:'sisterne','håndvask':'servant',hollender:'union',
 'omløpsmutter':'union',sortrør:'stålrør','svartrør':'stålrør',teflon:'gjengetape',teflontape:'gjengetape',
 'sirkpumpe':'sirkulasjonspumpe',ekspansjonstank:'ekspansjonskar',manifold:'fordeler',stuts:'stuss',
 'rørklemme':'rørklammer',klemme:'klammer',clips:'klammer',sifong:'vannlås',luktlås:'vannlås',
 'hageventil':'utekran','hagekran':'utekran',termohode:'termostat','følerhode':'termostat',reduseringsventil:'reduksjonsventil',
 'trykkreduserer':'reduksjonsventil',kartusj:'patron',kartuch:'patron',sprinkel:'sprinkler',sprinkelhode:'sprinkler',
 'rørirør':'rør-i-rør',rir:'rør-i-rør',varerør:'rør-i-rør',kloakkpumpe:'pumpe',kaldvann:'kaldtvann',varmvann:'varmtvann',
 radkran:'radiatorventil',radventil:'radiatorventil',radiatorkran:'radiatorventil',pushfit:'stikkfitting','push-fit':'stikkfitting'};
function supplierQuery(q){
 const s=String(q==null?'':q);if(/^\s*\d+\s*$/.test(s))return s;
 let changed=false;
 const out=s.split(/(\s+)/).map(w=>{const k=w.toLocaleLowerCase('nb');const t=SUPPLIER[k];if(t){changed=true;return t;}return w;}).join('');
 return changed?out:s;
}
root.RorkassaSok={supplierQuery,stem,quick,prepText,tidy,canon,tokens,score,matchesAll,rank,correct,vocabOf,dist};
})(globalThis);
