/* Bygg sammen: documented parts. Every measure below is copied from the manufacturer page in SRC.
   Z = centre or pipe stop to the reference point Viega uses for the part. L = overall length per end.
   Values marked old are Viega's own "previous version" values, kept so the user can check older stock. */
(function(root){
'use strict';
const CHECKED='9. november 2026';
const V='https://www.viega.co.uk/en/products/Catalogue/Piping-technology/Profipress/';
const SRC={
 e90:{url:V+'Elbows/Profipress-Elbow-90-2416.html',label:'Viega · Profipress Elbow 90° 2416'},
 e90p:{url:V+'Elbows/Profipress-Elbow-90-2416-1.html',label:'Viega · Profipress Elbow 90° 2416.1'},
 e45:{url:V+'Elbows/Profipress-Elbow-45-2426.html',label:'Viega · Profipress Elbow 45° 2426'},
 tee:{url:V+'T-pieces/Profipress-T-piece-2418.html',label:'Viega · Profipress T-piece 2418'},
 cpl:{url:V+'Couplings/Profipress-Coupling-2415.html',label:'Viega · Profipress Coupling 2415'},
 rcpl:{url:V+'Reductions/Profipress-Reducing-coupling-2415-2.html',label:'Viega · Profipress Reducing coupling 2415.2'},
 red:{url:V+'Reductions/Profipress-Reducer-2415-1.html',label:'Viega · Profipress Reducer 2415.1'},
 cap:{url:V+'Caps-plugs/Profipress-Cap-2456.html',label:'Viega · Profipress Cap 2456'},
 male:{url:V+'Adapterselbows/Sanpress-Adapter-2211.html',label:'Viega · Sanpress Adapter 2211 (R)'},
 female:{url:V+'Adapterselbows/Sanpress-Adapter-2212.html',label:'Viega · Sanpress Adapter 2212 (Rp)'},
 manual:{url:'https://web-catalog.viega.com/en_GB/html/Mounting/Piping-technology/Profipress/e0311a2c727798b5ac1140951424f46a_19_en_GB/e0311a2c727798b5ac1140951424f46a_19_en_GB.html',label:'Viega · Profipress bruksanvisning'},
 en1057:{url:'',label:'EN 1057 · kobberrør for vann og varme'},
 en10226:{url:'',label:'EN 10226-1 · R-gjenge i Rp-gjenge'}
};
/* Viega Profipress instructions for use (GB edition): permitted wall thicknesses per outside diameter, both tables combined. */
const WALLS={12:[0.7,0.8,1.0],15:[0.8,1.0],18:[0.8,1.0],22:[1.0],28:[1.0,1.5]};
/* Thread outside diameters for drawing only (EN 10226-1 / ISO 228-1 major diameter). */
const THREAD_OD={'3/8':16.662,'1/2':20.955,'3/4':26.441,'1':33.249,'1 1/4':41.91,'1 1/2':47.803,'2':59.614};
const THREAD_LABEL={'3/8':'⅜','1/2':'½','3/4':'¾','1':'1','1 1/4':'1¼','1 1/2':'1½','2':'2'};

const PP='profipress';
const press=d=>({type:'press',d,sys:PP});
const plug=d=>({type:'plain',d,sys:PP,mat:'kobber'});

/* Compact tables, one row per article. */
const E90=[[15,16,38,'291 501',[18,40]],[22,26,49,'291 518',[19,42]],[28,31,55,'291 525',[34,58]]];
const E90P=[[15,16,38,41,'291 662',[18,40,41]],[22,26,49,51,'291 679',[19,42,47]],[28,31,55,60,'291 686',[34,58,60]]];
const E45=[[15,7,29,'292 348',[8,30]],[22,11,34,'292 355',[9,32]],[28,12,36,'292 362',[14,38]]];
/* d1 run, d2 branch, d3 run */
const TEE=[[15,15,15,19,11,19,41,33,41,'291 952'],[22,22,22,19,15,19,42,38,42,'291 969'],[28,28,28,24,19,24,48,43,48,'291 976'],[22,15,22,18,15,18,41,37,41,'292 027'],[28,15,28,17,19,17,41,41,41,'295 189'],[28,22,28,20,19,20,45,42,45,'295 196']];
const CPL=[[15,3,47,'292 690'],[22,5,51,'292 683'],[28,4,52,'292 676']];
const RCPL=[[22,15,11,56,'325 794'],[28,22,11,58,'325 817']];
/* d1 = plug-in end, d2 = press end (L - Z equals the press depth of d2 in every row) */
const RED=[[22,15,36,58,'296 377'],[28,15,43,65,'296 469'],[28,22,31,54,'296 506']];
const CAP=[[15,22,25,'349 301'],[22,25,28,'349 356'],[28,26,29,'349 349']];
const MALE=[[15,'1/2',24,46,19,'105 044',[22,44]],[22,'3/4',26,49,27,'104 306',[27,50]],[28,'1',32,55,34,'106 508',null]];
const FEMALE=[[15,'1/2',7,44,26,'107 543',[11,43]],[22,'3/4',11,47,31,'108 465',null],[28,'1',14,52,38,'114 329',null]];
const PIPES=[[15,1.0],[22,1.0],[28,1.2]];

const defs=[];
const mm=n=>String(n).replace('.',',');
function old(z,l){return z?`Eldre utførelse: Z ${z} mm${l?` og L ${l} mm`:''}. Kontroller merkingen på delen du har.`:'';}
for(const [d,Z,L,art,o] of E90)defs.push({id:'pp-2416-'+d,group:'Bend',kind:'elbow',family:PP,model:'2416',article:art,d,name:`Profipress bend 90° ${d} mm`,search:`profipress bend 90 ${d}`,params:{angle:90,d,Z,depth:L-Z},conns:{a:press(d),b:press(d)},facts:[`Z ${Z} mm · L ${L} mm`,`Pressdybde ${L-Z} mm (L − Z)`],notes:[old(...o)],src:'e90'});
for(const [d,Z,L1,L2,art,o] of E90P)defs.push({id:'pp-24161-'+d,group:'Bend',kind:'elbow',family:PP,model:'2416.1',article:art,d,name:`Profipress bend 90° ${d} mm med innstikkende`,search:`profipress bend 90 innstikk ${d}`,params:{angle:90,d,Z,depth:L1-Z,spigotB:L2},conns:{a:press(d),b:plug(d)},facts:[`Z ${Z} mm · L1 ${L1} mm (presside)`,`L2 ${L2} mm til enden av innstikkenden`],notes:[old(o[0],o[1])],src:'e90p'});
for(const [d,Z,L,art,o] of E45)defs.push({id:'pp-2426-'+d,group:'Bend',kind:'elbow',family:PP,model:'2426',article:art,d,name:`Profipress bend 45° ${d} mm`,search:`profipress bend 45 ${d}`,params:{angle:45,d,Z,depth:L-Z},conns:{a:press(d),b:press(d)},facts:[`Z ${Z} mm · L ${L} mm`,`Pressdybde ${L-Z} mm`],notes:[old(...o)],src:'e45'});
for(const [d1,d2,d3,Z1,Z2,Z3,L1,L2,L3,art] of TEE)defs.push({id:`pp-2418-${d1}-${d2}-${d3}`,group:'T-stykke',kind:'tee',family:PP,model:'2418',article:art,d:d1,name:d1===d2?`Profipress T-stykke ${d1} mm`:`Profipress T-stykke ${d1} × ${d2} × ${d3} mm`,search:`profipress t-stykke ${d1}${d1===d2?'':' '+d2}`,params:{d1,d2,d3,Z1,Z2,Z3,depth1:L1-Z1,depth2:L2-Z2,depth3:L3-Z3},conns:{a:press(d1),b:press(d2),c:press(d3)},facts:[`Løp: Z ${Z1} / ${Z3} mm · L ${L1} / ${L3} mm`,`Gren: Z ${Z2} mm · L ${L2} mm`],notes:[],src:'tee'});
for(const [d,Z,L,art] of CPL)defs.push({id:'pp-2415-'+d,group:'Muffe og overgang',kind:'coupling',family:PP,model:'2415',article:art,d,name:`Profipress muffe ${d} mm`,search:`profipress muffe ${d}`,params:{d1:d,d2:d,gap:Z,depth1:(L-Z)/2,depth2:(L-Z)/2},conns:{a:press(d),b:press(d)},facts:[`Z ${Z} mm mellom rørendene · L ${L} mm`],notes:[],src:'cpl'});
for(const [d1,d2,Z,L,art] of RCPL){const p1=defs.find(x=>x.kind==='elbow'&&x.model==='2416'&&x.d===d1).params.depth,p2=L-Z-p1;defs.push({id:`pp-24152-${d1}-${d2}`,group:'Muffe og overgang',kind:'coupling',family:PP,model:'2415.2',article:art,d:d1,name:`Profipress reduksjonsmuffe ${d1} × ${d2} mm`,search:`profipress reduksjonsmuffe ${d1} ${d2}`,params:{d1,d2,gap:Z,depth1:p1,depth2:p2},conns:{a:press(d1),b:press(d2)},facts:[`Z ${Z} mm mellom rørendene · L ${L} mm`],notes:[],src:'rcpl'});}
for(const [d1,d2,Z,L,art] of RED)defs.push({id:`pp-24151-${d1}-${d2}`,group:'Muffe og overgang',kind:'reducer',family:PP,model:'2415.1',article:art,d:d1,name:`Profipress overgang ${d1} × ${d2} mm (innstikk ${d1})`,search:`profipress overgang innstikk ${d1} ${d2}`,params:{d1,d2,Z,depth2:L-Z},conns:{a:plug(d1),b:press(d2)},facts:[`Z ${Z} mm · L ${L} mm`,`Innstikkende ${d1} mm, pressende ${d2} mm`],notes:[],src:'red'});
for(const [d,Z,L,art] of CAP)defs.push({id:'pp-2456-'+d,group:'Avslutning',kind:'cap',family:PP,model:'2456',article:art,d,name:`Profipress kappe ${d} mm`,search:`profipress kappe ${d}`,params:{d,depth:Z,end:L-Z},conns:{a:press(d)},facts:[`Z ${Z} mm · L ${L} mm`],notes:[],src:'cap'});
for(const [d,t,Z,L,SS,art,o] of MALE)defs.push({id:`sp-2211-${d}-${t.replace(/\W/g,'')}`,group:'Gjengeovergang',kind:'male',family:PP,model:'2211',article:art,d,name:`Sanpress overgang ${d} mm × R${THREAD_LABEL[t]} utv. gjenge`,search:`sanpress overgang utvendig ${d} ${t}`,params:{d,thread:t,Z,depth:L-Z,SS},conns:{a:press(d),b:{type:'male',thread:'R',size:t}},material:'bronse',facts:[`Z ${Z} mm · L ${L} mm · nøkkelvidde ${SS} mm`,`Utvendig R-gjenge ${THREAD_LABEL[t]}″`],notes:[o?old(...o):'','Hvor langt gjengen skrus inn, avhenger av tetting og tiltrekking. Plasseringen i tegningen følger Viegas Z-mål.'],src:'male'});
for(const [d,t,Z,L,SS,art,o] of FEMALE)defs.push({id:`sp-2212-${d}-${t.replace(/\W/g,'')}`,group:'Gjengeovergang',kind:'female',family:PP,model:'2212',article:art,d,name:`Sanpress overgang ${d} mm × Rp${THREAD_LABEL[t]} innv. gjenge`,search:`sanpress overgang innvendig ${d} ${t}`,params:{d,thread:t,Z,press:defsPressDepth(d),tdepth:L-defsPressDepth(d)-Z,SS,L},conns:{a:press(d),b:{type:'female',thread:'Rp',size:t}},material:'bronse',facts:[`Z ${Z} mm · L ${L} mm · nøkkelvidde ${SS} mm`,`Innvendig Rp-gjenge ${THREAD_LABEL[t]}″`],notes:[o?old(...o):'','Hvor langt gjengen skrus inn, avhenger av tetting og tiltrekking. Plasseringen i tegningen følger Viegas Z-mål.'],src:'female'});
function defsPressDepth(d){return {12:18,15:22,22:23,28:24}[d];}
for(const [d,w] of PIPES)defs.push({id:'cu-'+d,group:'Rør',kind:'pipe',family:'kobber',model:'',article:'',d,name:`Kobberrør ${d} × ${mm(w)} mm`,search:`kobberrør ${d}`,params:{d,len:500,wall:w},conns:{a:{type:'plain',d,mat:'kobber',std:'EN 1057',wall:w},b:{type:'plain',d,mat:'kobber',std:'EN 1057',wall:w}},facts:['Rørstandard EN 1057'],notes:[],src:'en1057',generic:true});

const byId=new Map(defs.map(d=>[d.id,d]));
const byArticle=new Map(defs.filter(d=>d.article).map(d=>[d.article.replace(/\s/g,''),d]));
root.RorkassaAssemblyData={CHECKED,SRC,WALLS,THREAD_OD,THREAD_LABEL,defs,byId,byArticle};
})(globalThis);
