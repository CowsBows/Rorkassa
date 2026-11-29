/* Rørkassa 9.9.28 – «Jul – landsby», interaktiv.
   Lag med dybde (himmel, nordlys, fjell, landsby, forgrunn, snø) som flytter
   seg med mus, vipping av telefonen og scrolling. Snøen virvler unna
   fingeren og blåses med når du sveiper. Vinduene tennes der du peker.
   Trykk på himmelen gir stjerneskudd, trykk lenger ned gir gullglitter.
   Nordlyset lyser sterkere der du peker.
   Landskapet tegnes én gang per lag; bare det som beveger seg tegnes hver
   frame. Pauser når fanen ikke vises, står stille ved «Reduser bevegelse».
   Bare når temaet «jul-landsby» er på. */
(function(){
'use strict';
const doc=document,html=doc.documentElement;
const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
let layer=null,running=false,raf=0,last=0,W=0,H=0,dpr=1,GY=0,mob=false;
const L={};                     // lagene: {el,cv,cx,depth}
let STARS=[],WINDOWS=[],CHIMNEYS=[],SMOKE=[],BULBS=[],TREE=null,PIPE=null,FLOW=[],FLAKES=[],SHOOT=[],SPARK=[],MOON=null;
let seed=3;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
/* peker / vipping / scroll */
const P={x:-1e4,y:-1e4,tx:0,ty:0,px:0,py:0,vx:0,vy:0,active:false,lt:0,tilt:false};
const PAD=40;                   // ekstra kant så lagene kan flytte seg uten å vise hull

/* ---------- Oppsett av lag ---------- */
const DEFS=[['sky',.08],['aurora',.15],['far',.25],['near',.4],['town',.62],['townfx',.62],['front',1],['frontfx',1],['snow',0]];
function makeLayer(){
 layer=doc.createElement('div');layer.className='ls-layer';layer.setAttribute('aria-hidden','true');
 for(const [k,d] of DEFS){const el=doc.createElement('div');el.className='ls-l ls-'+k;const cv=doc.createElement('canvas');el.appendChild(cv);layer.appendChild(el);L[k]={el,cv,cx:cv.getContext('2d'),d};}
}
function sizeLayers(){
 W=innerWidth;H=innerHeight;mob=W<=800;dpr=Math.min(devicePixelRatio||1,mob?1.5:2);
 for(const k in L){const l=L[k],pad=l.d?PAD:0;l.pad=pad;l.cv.width=Math.round((W+pad*2)*dpr);l.cv.height=Math.round((H+pad*2)*dpr);
  l.cv.style.width=(W+pad*2)+'px';l.cv.style.height=(H+pad*2)+'px';l.el.style.left=l.el.style.top=(-pad)+'px';
  l.cx.setTransform(dpr,0,0,dpr,pad*dpr,pad*dpr);}
}

/* ---------- Tegnehjelpere ---------- */
function mountains(c,y,amp,top,bot,snow,n,sd){
 seed=sd;const pts=[],step=W/n;
 for(let i=-1;i<=n+1;i++){pts.push([i*step+(rnd()-.5)*step*.3,y-amp*(.55+rnd()*.45),1]);pts.push([(i+.5)*step+(rnd()-.5)*step*.3,y-amp*(.05+rnd()*.25),0]);}
 c.beginPath();c.moveTo(-PAD-step,H+PAD);for(const [x,yy] of pts)c.lineTo(x,yy);c.lineTo(W+PAD+step,H+PAD);c.closePath();
 const g=c.createLinearGradient(0,y-amp,0,y+amp*.4);g.addColorStop(0,top);g.addColorStop(1,bot);c.fillStyle=g;c.fill();
 // månelys på venstre flanke
 c.save();c.clip();
 for(let i=1;i<pts.length-1;i++){const [px,py,pk]=pts[i];if(!pk)continue;const [lx,ly]=pts[i-1];
  c.beginPath();c.moveTo(px,py);c.lineTo(lx,ly);c.lineTo(px,y+amp);c.closePath();c.fillStyle='rgba(160,180,255,.08)';c.fill();}
 c.restore();
 c.fillStyle=snow;
 for(let i=1;i<pts.length-1;i++){const [px,py,pk]=pts[i];if(!pk)continue;const [lx,ly]=pts[i-1],[rx,ry]=pts[i+1];
  const k=.3+rnd()*.14,ax=px+(lx-px)*k,ay=py+(ly-py)*k,bx=px+(rx-px)*k,by=py+(ry-py)*k;
  c.beginPath();c.moveTo(px,py);c.lineTo(bx,by);for(let j=5;j>=0;j--){const t=j/5;c.lineTo(ax+(bx-ax)*t,ay+(by-ay)*t+(j%2?amp*.07:-amp*.01));}c.closePath();c.fill();}
}
function pine(c,x,y,h,dark){
 const w=h*.42;
 for(let k=0;k<3;k++){const ty=y-h+k*h*.28,bw=w*(.55+k*.25);
  c.fillStyle=dark?(k%2?'#0b2219':'#081a13'):(k%2?'#123326':'#0f2a20');c.beginPath();c.moveTo(x,ty);c.lineTo(x+bw,ty+h*.42);c.lineTo(x-bw,ty+h*.42);c.closePath();c.fill();
  c.fillStyle='rgba(235,245,255,.92)';c.beginPath();c.moveTo(x,ty);c.lineTo(x+bw*.6,ty+h*.21);c.quadraticCurveTo(x,ty+h*.28,x-bw*.6,ty+h*.21);c.closePath();c.fill();}
 c.fillStyle='#3a2416';c.fillRect(x-h*.04,y-h*.1,h*.08,h*.12);
}
function star5(c,x,y,r){c.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,rr=i%2?r*.45:r;c.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr);}c.closePath();c.fill();}
function wheel(c,x,y,r){c.save();c.translate(x,y);c.strokeStyle='#8a0f1f';c.lineWidth=r*.34;c.beginPath();c.arc(0,0,r,0,7);c.stroke();c.strokeStyle='#e0283f';c.lineWidth=r*.2;c.beginPath();c.arc(0,0,r,0,7);c.stroke();c.strokeStyle='#c81a30';c.lineWidth=r*.16;for(let i=0;i<5;i++){const a=i*Math.PI*2/5;c.beginPath();c.moveTo(0,0);c.lineTo(Math.cos(a)*r,Math.sin(a)*r);c.stroke();}c.fillStyle='#f6c65b';c.beginPath();c.arc(0,0,r*.26,0,7);c.fill();c.restore();}
function house(c,x,y,w,h,col,roofH,church){
 c.fillStyle=col;c.fillRect(x,y-h,w,h);
 c.strokeStyle='rgba(0,0,0,.16)';c.lineWidth=1;for(let i=x+5;i<x+w;i+=6){c.beginPath();c.moveTo(i,y-h);c.lineTo(i,y);c.stroke();}
 const sh=c.createLinearGradient(x,0,x+w,0);sh.addColorStop(0,'rgba(170,190,255,.10)');sh.addColorStop(1,'rgba(0,0,20,.42)');c.fillStyle=sh;c.fillRect(x,y-h,w,h);
 c.fillStyle='#24181a';c.beginPath();c.moveTo(x-w*.1,y-h);c.lineTo(x+w/2,y-h-roofH);c.lineTo(x+w*1.1,y-h);c.closePath();c.fill();
 c.fillStyle='#f2f7ff';c.beginPath();c.moveTo(x-w*.12,y-h+2);c.lineTo(x+w/2,y-h-roofH-3);c.lineTo(x+w*1.12,y-h+2);
 for(let i=6;i>=0;i--){const t=i/6;c.quadraticCurveTo(x-w*.12+(w*1.24)*t+4,y-h+8+Math.sin(i*2.1)*3,x-w*.12+(w*1.24)*t,y-h+3);}c.closePath();c.fill();
 // istapper
 c.fillStyle='rgba(220,240,255,.85)';for(let i=x-w*.08;i<x+w*1.08;i+=7){const l=3+((i*13)%7);c.beginPath();c.moveTo(i,y-h+4);c.lineTo(i+2,y-h+4+l);c.lineTo(i+4,y-h+4);c.fill();}
 if(!church){const px=x+w*.72,pw=Math.max(5,w*.12),ph=roofH*.55;c.fillStyle='#5a2e22';c.fillRect(px,y-h-roofH*.62-ph*.3,pw,ph);c.fillStyle='#f2f7ff';c.fillRect(px-1,y-h-roofH*.62-ph*.3-3,pw+2,4);
  CHIMNEYS.push({x:px+pw/2,y:y-h-roofH*.62-ph*.3-3,next:rnd()*2});}
 const rows=church?1:(h>w*.7?2:1),cols=church?1:Math.max(1,Math.round(w/22));
 for(let r=0;r<rows;r++)for(let k=0;k<cols;k++){
  const ww=Math.min(10,w*.2),wh=ww*1.25,wx=x+(k+.5)*w/cols-ww/2,wy=y-h+(r+.5)*h/rows-wh/2-(rows===1?h*.05:0);
  WINDOWS.push({x:wx,y:wy,w:ww,h:wh,on:rnd()<.55,lit:0,ph:rnd()*100,next:3+rnd()*20,boost:0});
 }
 if(church){const tx=x+w*.5-w*.14,tw=w*.28,th=h*1.3;c.fillStyle=col;c.fillRect(tx,y-h-th,tw,th);
  c.fillStyle='#24181a';c.beginPath();c.moveTo(tx-3,y-h-th);c.lineTo(tx+tw/2,y-h-th-th*.9);c.lineTo(tx+tw+3,y-h-th);c.closePath();c.fill();
  c.fillStyle='#f2f7ff';c.beginPath();c.moveTo(tx+tw/2,y-h-th-th*.9);c.lineTo(tx+tw*.75,y-h-th-th*.5);c.lineTo(tx+tw*.25,y-h-th-th*.5);c.closePath();c.fill();
  c.strokeStyle='#f6c65b';c.lineWidth=2;c.beginPath();c.moveTo(tx+tw/2,y-h-th-th*.9);c.lineTo(tx+tw/2,y-h-th-th*1.05);c.moveTo(tx+tw/2-4,y-h-th-th);c.lineTo(tx+tw/2+4,y-h-th-th);c.stroke();
  WINDOWS.push({x:tx+tw*.3,y:y-h-th*.75,w:tw*.4,h:tw*.6,on:true,lit:1,ph:0,next:1e9,boost:0});}
 // krans på døra
 const dx=x+w*.12,dw=Math.max(6,w*.16);c.fillStyle='rgba(20,12,10,.85)';c.fillRect(dx,y-h*.42,dw,h*.42);
 c.strokeStyle='#1f7a45';c.lineWidth=2;c.beginPath();c.arc(dx+dw/2,y-h*.3,dw*.28,0,7);c.stroke();c.fillStyle='#e0283f';c.fillRect(dx+dw/2-1,y-h*.3+dw*.22,2,2);
}

/* ---------- Statiske lag ---------- */
function drawStatic(){
 WINDOWS=[];CHIMNEYS=[];
 // himmel
 let c=L.sky.cx;c.clearRect(-PAD,-PAD,W+PAD*2,H+PAD*2);
 let g=c.createLinearGradient(0,-PAD,0,H);g.addColorStop(0,'#03071a');g.addColorStop(.45,'#0a1640');g.addColorStop(.75,'#1a2456');g.addColorStop(1,'#33295e');
 c.fillStyle=g;c.fillRect(-PAD,-PAD,W+PAD*2,H+PAD*2);
 const mx=W*(mob?.78:.82),my=H*.13,mr=Math.min(W,H)*.045;MOON={x:mx,y:my,r:mr};
 let mg=c.createRadialGradient(mx,my,0,mx,my,mr*7);mg.addColorStop(0,'rgba(255,245,215,.32)');mg.addColorStop(.3,'rgba(200,210,255,.10)');mg.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=mg;c.fillRect(mx-mr*7,my-mr*7,mr*14,mr*14);
 const mm=c.createRadialGradient(mx-mr*.3,my-mr*.3,mr*.1,mx,my,mr);mm.addColorStop(0,'#fffaf0');mm.addColorStop(1,'#e9dfc2');c.fillStyle=mm;c.beginPath();c.arc(mx,my,mr,0,7);c.fill();
 c.fillStyle='rgba(190,175,140,.35)';for(const [a,b,r] of [[-.3,-.2,.22],[.25,.15,.16],[-.1,.35,.12],[.35,-.3,.09]]){c.beginPath();c.arc(mx+a*mr,my+b*mr,r*mr,0,7);c.fill();}
 // fjell
 GY=H*(mob?.80:.76);
 c=L.far.cx;c.clearRect(-PAD,-PAD,W+PAD*2,H+PAD*2);mountains(c,GY-H*.12,H*.2,'#26336a','#101a40','rgba(225,236,255,.78)',mob?3:6,11);
 c=L.near.cx;c.clearRect(-PAD,-PAD,W+PAD*2,H+PAD*2);mountains(c,GY-H*.03,H*.11,'#1a2552','#0c1433','rgba(215,228,255,.62)',mob?4:8,23);
 // tåke ved foten
 g=c.createLinearGradient(0,GY-H*.08,0,GY+10);g.addColorStop(0,'rgba(150,170,230,0)');g.addColorStop(1,'rgba(150,170,230,.22)');c.fillStyle=g;c.fillRect(-PAD,GY-H*.08,W+PAD*2,H*.08+10);
 // landsby
 c=L.town.cx;c.clearRect(-PAD,-PAD,W+PAD*2,H+PAD*2);
 g=c.createLinearGradient(0,GY-20,0,H);g.addColorStop(0,'#e3ecf8');g.addColorStop(.25,'#bccbe4');g.addColorStop(1,'#8495bd');
 c.fillStyle=g;c.beginPath();c.moveTo(-PAD,GY+8);for(let x=-PAD;x<=W+PAD;x+=W/12)c.quadraticCurveTo(x+W/24,GY-6+Math.sin(x*.013)*6,x+W/12,GY+6);c.lineTo(W+PAD,H+PAD);c.lineTo(-PAD,H+PAD);c.closePath();c.fill();
 seed=41;for(let i=0;i<(mob?10:22);i++){const x=rnd()*(W+PAD)-PAD/2,h=H*.05+rnd()*H*.05;pine(c,x,GY-2+rnd()*6,h);}
 seed=77;const cols=['#a3242d','#c9a227','#efe6d6','#7a2a20','#2f5d73','#b8442f'];
 const n=mob?6:12,slot=W/n,churchAt=Math.floor(n*.62);
 for(let i=0;i<n;i++){
  const ch=i===churchAt,w=ch?slot*.72:slot*(.5+rnd()*.25),h=ch?w*.6:w*(.55+rnd()*.35),x=i*slot+(slot-w)/2+(rnd()-.5)*slot*.15,y=GY+H*.035+rnd()*H*.02;
  house(c,x,y,w,h,ch?'#efe6d6':cols[Math.floor(rnd()*cols.length)],w*.42,ch);
  if(rnd()<.6)pine(c,x+w+slot*.08,y+2,h*1.2);
 }
 // forgrunn: rør, juletre, store graner i hjørnene
 c=L.front.cx;c.clearRect(-PAD,-PAD,W+PAD*2,H+PAD*2);
 const py=H*(mob?.93:.95),pw=Math.max(10,Math.min(20,W*.014));PIPE={y:py,w:pw,a:W*.55,b:W*.86};
 g=c.createLinearGradient(0,py-30,0,H+PAD);g.addColorStop(0,'rgba(220,232,248,0)');g.addColorStop(.3,'#cdd9ee');g.addColorStop(1,'#9fb0d4');c.fillStyle=g;
 c.beginPath();c.moveTo(-PAD,py-6);for(let x=-PAD;x<=W+PAD;x+=W/8)c.quadraticCurveTo(x+W/16,py-16+Math.sin(x*.02)*5,x+W/8,py-6);c.lineTo(W+PAD,H+PAD);c.lineTo(-PAD,H+PAD);c.closePath();c.fill();
 c.fillStyle='rgba(0,0,0,.22)';c.fillRect(-PAD,py+pw*.45,W+PAD*2,pw*.35);
 for(const [col,k] of [['#6e2a0d',1],['#b9592a',.78],['#d9783f',.5]]){c.fillStyle=col;c.fillRect(-PAD,py-pw*k/2,W+PAD*2,pw*k);}
 c.fillStyle='rgba(255,214,170,.7)';c.fillRect(-PAD,py-pw*.36,W+PAD*2,pw*.13);
 c.clearRect(PIPE.a,py-pw/2-1,PIPE.b-PIPE.a,pw+2);c.fillStyle='#c4d2ea';c.fillRect(PIPE.a,py-pw/2-1,PIPE.b-PIPE.a,pw+2);
 c.fillStyle='rgba(60,150,220,.35)';c.fillRect(PIPE.a,py-pw*.3,PIPE.b-PIPE.a,pw*.6);c.fillStyle='rgba(255,255,255,.6)';c.fillRect(PIPE.a,py-pw*.42,PIPE.b-PIPE.a,pw*.08);
 for(const x of [PIPE.a,PIPE.b]){c.fillStyle='#7a300f';c.fillRect(x-pw*.3,py-pw*.66,pw*.6,pw*1.32);c.fillStyle='#e09060';c.fillRect(x-pw*.15,py-pw*.66,pw*.18,pw*1.32);}
 c.fillStyle='#f2f7ff';for(let x=6;x<W;x+=26){if(x>PIPE.a-10&&x<PIPE.b+10)continue;c.beginPath();c.ellipse(x,py-pw*.48,8+Math.sin(x)*3,3.5,0,Math.PI,0);c.fill();}
 wheel(c,W*.12,py,pw*1.1);
 const tx=W*(mob?.3:.4),ty=H*.985,th=H*(mob?.17:.2);pine(c,tx,ty,th);TREE={x:tx,y:ty,h:th};
 c.fillStyle='#f6c65b';star5(c,tx,ty-th-4,th*.06);
 // store mørke graner i hjørnene gir dybde
 if(!mob){pine(c,W*.015,H+PAD*.4,H*.34,true);pine(c,W*.99,H+PAD*.4,H*.3,true);}
 BULBS=[];seed=5;for(let i=0;i<40;i++){const t=rnd(),yy=ty-th+t*th*.9,half=th*.42*(.25+t*.75)*(rnd()*.9);BULBS.push({x:tx+(rnd()<.5?-1:1)*half,y:yy,c:['255,60,80','246,198,91','90,170,255','60,210,140','255,255,255'][i%5],ph:rnd()*6});}
 FLOW=[];for(let i=0;i<5;i++)FLOW.push({f:i/5,v:.12+rnd()*.06});
 STARS=[];seed=9;for(let i=0;i<(mob?110:220);i++)STARS.push({x:rnd()*(W+PAD*2)-PAD,y:rnd()*GY*.78,r:.4+rnd()*1.4,ph:rnd()*6,sp:.6+rnd()*1.6});
 FLAKES=[];const nf=mob?70:150;for(let i=0;i<nf;i++)FLAKES.push(newFlake(true));
}
function newFlake(any){const z=Math.random();return {x:Math.random()*W,y:any?Math.random()*H:-10,z,r:.8+z*z*3.4,vx:0,vy:12+z*38,ph:Math.random()*6,sw:.5+Math.random()};}

/* ---------- Interaksjon ---------- */
function onMove(x,y){
 const now=performance.now(),dt=Math.max(16,now-P.lt);
 if(P.x>-1e3){P.vx=(x-P.x)/dt*16;P.vy=(y-P.y)/dt*16;}
 P.x=x;P.y=y;P.lt=now;P.active=true;
 if(!P.tilt){P.tx=(x/W-.5)*2;P.ty=(y/H-.5)*2;}
}
addEventListener('pointermove',e=>{if(running)onMove(e.clientX,e.clientY);},{passive:true});
addEventListener('pointerdown',e=>{if(!running)return;onMove(e.clientX,e.clientY);P.down={x:e.clientX,y:e.clientY,t:performance.now(),tg:e.target};askTilt();},{passive:true});
addEventListener('pointerup',e=>{
 if(!running||!P.down)return;const d=P.down;P.down=null;
 if(performance.now()-d.t>260||Math.hypot(e.clientX-d.x,e.clientY-d.y)>10)return;
 if(!tappable(d.tg))return;
 if(e.clientY<GY*.7)shoot(e.clientX,e.clientY);else sparkle(e.clientX,e.clientY);
},{passive:true});
addEventListener('pointerleave',()=>{P.active=false;},{passive:true});
function tappable(t){
 if(!t||!t.closest)return false;
 if(t.closest('a,button,input,select,textarea,label,summary,[role="button"],[contenteditable="true"],dialog,.tabs,.top,.card,.idag-row,.rk-row,img,svg'))return false;
 for(const n of t.childNodes)if(n.nodeType===3&&n.textContent.trim())return false;
 return true;
}
/* vipping på telefon (iOS spør om lov første gang du trykker) */
let tiltAsked=false;
function onTilt(e){if(e.gamma==null)return;P.tilt=true;P.tx=Math.max(-1,Math.min(1,e.gamma/25));P.ty=Math.max(-1,Math.min(1,(e.beta-45)/30));}
function askTilt(){
 if(tiltAsked||!mob)return;tiltAsked=true;
 const D=window.DeviceOrientationEvent;if(!D)return;
 if(typeof D.requestPermission==='function'){D.requestPermission().then(s=>{if(s==='granted')addEventListener('deviceorientation',onTilt);}).catch(()=>{});}
 else addEventListener('deviceorientation',onTilt);
}
function shoot(x,y){SHOOT.push({x,y,vx:(x<W/2?1:-1)*(9+Math.random()*5),vy:3+Math.random()*2,life:0});}
function sparkle(x,y){for(let i=0;i<36;i++){const a=Math.random()*Math.PI*2,s=1.5+Math.random()*5;SPARK.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-2,life:0,max:40+Math.random()*30,c:Math.random()<.7?'255,214,120':'255,255,255'});}}
/* stjerneskudd av seg selv av og til */
let autoShoot=6;

/* ---------- Animasjon ---------- */
function frame(now){
 raf=requestAnimationFrame(frame);
 if(now-last<(mob?33:16))return;
 const dt=Math.min(.1,(now-last)/1000);last=now;const t=now/1000;
 // parallakse: myk mot målet, pluss scroll
 P.px+=(P.tx-P.px)*Math.min(1,dt*3);P.py+=(P.ty-P.py)*Math.min(1,dt*3);
 const sy=Math.min(260,scrollY||0),amp=mob?16:26;
 for(const k in L){const l=L[k];if(!l.d)continue;const dx=-P.px*amp*l.d,dy=-P.py*amp*.55*l.d-sy*.06*l.d;l.el.style.transform=`translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0)`;}
 const lx=P.x+P.px*amp*.15,ly=P.y;   // pekeren i landsby-koordinater (omtrent)
 // --- nordlys og stjerner ---
 let c=L.aurora.cx;c.clearRect(-PAD,-PAD,W+PAD*2,H+PAD*2);c.globalCompositeOperation='lighter';
 for(const [i,col,base,am,sp] of [[0,'60,230,160',.15,.05,.18],[1,'110,130,255',.22,.06,.13],[2,'200,90,255',.11,.04,.22]]){
  const y0=H*base,band=H*.22;const xs=[];
  for(let x=-PAD;x<=W+PAD;x+=(mob?14:18)){let y=y0+Math.sin(x*.004+t*sp+i)*H*am+Math.sin(x*.011-t*sp*1.7)*H*am*.35;
   if(P.active){const d=Math.abs(x-P.x);if(d<220)y+=Math.sin(t*2+x*.02)*(1-d/220)*12;}xs.push([x,y]);}
  // gardinstriper
  for(const [x,y] of xs){let a=.10+.05*Math.sin(x*.05+t*sp*3+i*2);if(P.active){const d=Math.abs(x-P.x);if(d<260)a+=(1-d/260)*.16;}
   const g=c.createLinearGradient(0,y,0,y+band);g.addColorStop(0,`rgba(${col},0)`);g.addColorStop(.18,`rgba(${col},${a})`);g.addColorStop(1,`rgba(${col},0)`);c.fillStyle=g;c.fillRect(x,y,mob?14:18,band);}
 }
 for(const s of STARS){const a=.35+.65*Math.abs(Math.sin(t*s.sp+s.ph));c.fillStyle=`rgba(255,255,255,${a*.9})`;c.fillRect(s.x,s.y,s.r,s.r);}
 autoShoot-=dt;if(autoShoot<0){autoShoot=7+Math.random()*10;shoot(Math.random()*W,Math.random()*H*.25);}
 for(let i=SHOOT.length-1;i>=0;i--){const s=SHOOT[i];s.life++;s.x+=s.vx;s.y+=s.vy;const a=Math.max(0,1-s.life/55);if(a<=0){SHOOT.splice(i,1);continue;}
  const g=c.createLinearGradient(s.x,s.y,s.x-s.vx*9,s.y-s.vy*9);g.addColorStop(0,`rgba(255,255,255,${a})`);g.addColorStop(1,'rgba(255,255,255,0)');c.strokeStyle=g;c.lineWidth=2;c.beginPath();c.moveTo(s.x,s.y);c.lineTo(s.x-s.vx*9,s.y-s.vy*9);c.stroke();
  c.fillStyle=`rgba(255,250,220,${a})`;c.beginPath();c.arc(s.x,s.y,2.2,0,7);c.fill();}
 c.globalCompositeOperation='source-over';
 // --- vinduer og røyk ---
 c=L.townfx.cx;c.clearRect(-PAD,-PAD,W+PAD*2,H+PAD*2);
 for(const w of WINDOWS){
  w.next-=dt;if(w.next<0){w.on=Math.random()<.6;w.next=5+Math.random()*25;}
  const near=P.active&&Math.hypot(w.x-lx,w.y-ly)<(mob?110:150);
  if(near)w.boost=Math.min(1,w.boost+dt*4);else w.boost=Math.max(0,w.boost-dt*.6);
  const target=Math.max(w.on?1:0,w.boost);w.lit+=(target-w.lit)*Math.min(1,dt*5);
  if(w.lit<.05){c.fillStyle='rgba(18,20,44,.92)';c.fillRect(w.x,w.y,w.w,w.h);continue;}
  const f=(.86+.14*Math.sin(t*3+w.ph))*w.lit;
  c.globalCompositeOperation='lighter';const g=c.createRadialGradient(w.x+w.w/2,w.y+w.h/2,0,w.x+w.w/2,w.y+w.h/2,w.w*2.6);g.addColorStop(0,`rgba(255,190,90,${.38*f})`);g.addColorStop(1,'rgba(255,190,90,0)');c.fillStyle=g;c.fillRect(w.x-w.w*2.2,w.y-w.w*2.2,w.w*5.4,w.h+w.w*4.4);
  c.globalCompositeOperation='source-over';c.fillStyle=`rgba(${18+237*f|0},${20+190*f|0},${44+76*f|0},.96)`;c.fillRect(w.x,w.y,w.w,w.h);
  c.fillStyle='rgba(60,30,20,.7)';c.fillRect(w.x+w.w/2-.5,w.y,1,w.h);c.fillRect(w.x,w.y+w.h/2-.5,w.w,1);
 }
 const wind=P.vx*.6;
 for(const ch of CHIMNEYS){ch.next-=dt;if(ch.next<0){SMOKE.push({x:ch.x,y:ch.y,r:2.5,a:.22,vx:6+Math.random()*6,vy:-14-Math.random()*8});ch.next=.5+Math.random()*.7;}}
 for(let i=SMOKE.length-1;i>=0;i--){const s=SMOKE[i];s.vx+=(wind-s.vx)*.02;s.x+=s.vx*dt;s.y+=s.vy*dt;s.r+=9*dt;s.a-=.07*dt;if(s.a<=0){SMOKE.splice(i,1);continue;}
  c.fillStyle=`rgba(210,215,240,${s.a})`;c.beginPath();c.arc(s.x,s.y,s.r,0,7);c.fill();}
 // --- juletre, vann ---
 c=L.frontfx.cx;c.clearRect(-PAD,-PAD,W+PAD*2,H+PAD*2);c.globalCompositeOperation='lighter';
 const nearTree=P.active&&Math.hypot(P.x-TREE.x,P.y-(TREE.y-TREE.h/2))<TREE.h*.7;
 for(const b of BULBS){const on=nearTree?.75+.25*Math.sin(t*9+b.ph):.5+.5*Math.sin(t*2.2+b.ph);const r=Math.max(2,TREE.h*.018)*(nearTree?1.3:1);
  const g=c.createRadialGradient(b.x,b.y,0,b.x,b.y,r*4);g.addColorStop(0,`rgba(${b.c},${.6*on})`);g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(b.x-r*4,b.y-r*4,r*8,r*8);
  c.fillStyle=`rgba(${b.c},${.5+.5*on})`;c.beginPath();c.arc(b.x,b.y,r,0,7);c.fill();}
 const sg=c.createRadialGradient(TREE.x,TREE.y-TREE.h-4,0,TREE.x,TREE.y-TREE.h-4,TREE.h*.28);sg.addColorStop(0,`rgba(255,220,120,${(nearTree?.6:.35)+.15*Math.sin(t*1.5)})`);sg.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=sg;c.fillRect(TREE.x-TREE.h*.28,TREE.y-TREE.h*1.32,TREE.h*.56,TREE.h*.56);
 const Pp=PIPE,len=Pp.b-Pp.a;
 for(const f of FLOW){f.f=(f.f+f.v*dt)%1;const x=Pp.a+f.f*len,l=len*.12;
  const g=c.createLinearGradient(x-l,0,x,0);g.addColorStop(0,'rgba(120,200,255,0)');g.addColorStop(1,'rgba(160,225,255,.75)');c.fillStyle=g;c.fillRect(Math.max(Pp.a,x-l),Pp.y-Pp.w*.22,Math.min(l,x-Pp.a),Pp.w*.44);
  c.fillStyle='rgba(235,250,255,.95)';c.beginPath();c.arc(x,Pp.y,Pp.w*.13,0,7);c.fill();}
 c.globalCompositeOperation='source-over';
 // --- snø som svarer på fingeren ---
 c=L.snow.cx;c.clearRect(0,0,W,H);
 const rr=mob?80:110;
 for(const f of FLAKES){
  f.vx+=((P.vx*.5+Math.sin(t*.3)*6)-f.vx)*.02;
  let x=f.x+(f.vx*(.3+f.z)+Math.sin(t*f.sw+f.ph)*8*f.z)*dt,y=f.y+f.vy*dt;
  if(P.active){const dx=x-P.x,dy=y-P.y,d=Math.hypot(dx,dy);if(d<rr&&d>0.1){const k=(1-d/rr)*(1-d/rr)*240*dt*(.4+f.z);x+=dx/d*k-dy/d*k*.6;y+=dy/d*k+dx/d*k*.6;}}
  f.x=x;f.y=y;
  if(f.y>H+10||f.x<-20||f.x>W+20){Object.assign(f,newFlake(false));if(f.x<-20)f.x=W;}
  const a=.35+f.z*.55;
  if(f.z>.85){c.fillStyle=`rgba(255,255,255,${a*.35})`;c.beginPath();c.arc(f.x,f.y,f.r*1.8,0,7);c.fill();}
  c.fillStyle=`rgba(255,255,255,${a})`;c.beginPath();c.arc(f.x,f.y,f.r,0,7);c.fill();
 }
 for(let i=SPARK.length-1;i>=0;i--){const s=SPARK[i];s.life++;s.vy+=.12;s.vx*=.98;s.x+=s.vx;s.y+=s.vy;const a=1-s.life/s.max;if(a<=0){SPARK.splice(i,1);continue;}
  c.fillStyle=`rgba(${s.c},${a})`;const z=1.2+1.6*a;c.fillRect(s.x-z/2,s.y-z*1.6,z,z*3.2);c.fillRect(s.x-z*1.6,s.y-z/2,z*3.2,z);}
 P.vx*=.9;P.vy*=.9;
}
function fit(){sizeLayers();SMOKE=[];SPARK=[];SHOOT=[];drawStatic();if(reduce()){last=0;frame(performance.now()+1000);cancelAnimationFrame(raf);raf=0;}}
function start(){
 if(running)return;
 if(!layer)makeLayer();
 if(!layer.isConnected)doc.body.prepend(layer);
 running=true;fit();
 if(!reduce()&&!doc.hidden){last=performance.now();raf=requestAnimationFrame(frame);}
}
function stop(){running=false;cancelAnimationFrame(raf);raf=0;if(layer&&layer.isConnected)layer.remove();}
function sync(){(html.dataset.glass==='landsby'||html.dataset.glass==='liquidjul')?start():stop();}
let rt=0;
function boot(){
 sync();
 new MutationObserver(sync).observe(html,{attributes:true,attributeFilter:['data-glass']});
 addEventListener('resize',()=>{if(!running)return;clearTimeout(rt);rt=setTimeout(fit,120);});
 doc.addEventListener('visibilitychange',()=>{if(!running)return;if(doc.hidden){cancelAnimationFrame(raf);raf=0;}else if(!raf&&!reduce()){last=performance.now();raf=requestAnimationFrame(frame);}});
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
window.RorkassaLandsby={shoot,sparkle,move:onMove};
})();
