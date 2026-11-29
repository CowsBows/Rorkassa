/* Rørkassa 9.9.26 – «Jul – rørglass»: levende rørnett bak glasset.
   Kobberrør med muffer og ventilratt, glassrør der vannet strømmer,
   julelys som henger i bue mellom rørene og blinker, snø på rørene og
   en kran som drypper. Rørene tegnes én gang; bare vann, lys og drypp
   beveger seg. Pauser når fanen ikke vises, står stille ved
   «Reduser bevegelse». Bare når temaet «jul-ror» er på. */
(function(){
'use strict';
const doc=document,html=doc.documentElement;
const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
let layer,base,bx,fx,fc,raf=0,last=0,running=false,W=0,H=0,dpr=1,w=20,R=[],LIGHTS=[],GLASS=[],TAP=null,drip={t:0};

/* Rør i andeler av skjermen: [[x,y],...], og hvilke biter som er glass (fra–til langs røret, 0..1) */
function routes(){
 const p=W<H; // stående skjerm (mobil)
 return p?[
  {pts:[[-.1,.93],[.62,.93],[.62,.74],[1.1,.74]],glass:[[.12,.42]],lights:true},
  {pts:[[.9,1.1],[.9,.30],[1.1,.30]],glass:[[.22,.62]]},
  {pts:[[.2,-.1],[.2,.055],[.74,.055],[.74,.15]],glass:[[.4,.72]],lights:true,tap:true},
  {pts:[[-.1,.42],[.07,.42],[.07,1.1]],glass:[[.45,.8]]},
  {pts:[[1.1,.5],[.42,.5],[.42,.62],[-.1,.62]],glass:[[.08,.5]],lights:true}
 ]:[
  {pts:[[-.05,.9],[.55,.9],[.55,.64],[1.05,.64]],glass:[[.14,.44]],lights:true},
  {pts:[[.86,1.05],[.86,.2],[1.05,.2]],glass:[[.18,.62]]},
  {pts:[[.33,-.05],[.33,.07],[.7,.07],[.7,.3]],glass:[[.38,.7]],lights:true,tap:true},
  {pts:[[-.05,.36],[.035,.36],[.035,1.05]],glass:[[.42,.78]]},
  {pts:[[1.05,.42],[.62,.42],[.62,.3],[.2,.3],[.2,-.05]],glass:[[.06,.4]]}
 ];
}
/* Gjør en rute om til en tett punktliste med runde bøyer */
function sample(pts,r){
 const P=pts.map(([x,y])=>({x:x*W,y:y*H})),out=[];
 const seg=(a,b)=>{const d=Math.hypot(b.x-a.x,b.y-a.y),n=Math.max(2,Math.ceil(d/6));for(let i=0;i<n;i++)out.push({x:a.x+(b.x-a.x)*i/n,y:a.y+(b.y-a.y)*i/n});};
 let cur=P[0];
 for(let i=1;i<P.length-1;i++){
  const a=P[i-1],b=P[i],c=P[i+1];
  const d1=Math.hypot(b.x-a.x,b.y-a.y),d2=Math.hypot(c.x-b.x,c.y-b.y),rr=Math.min(r,d1/2,d2/2);
  const s={x:b.x+(a.x-b.x)/d1*rr,y:b.y+(a.y-b.y)/d1*rr},e={x:b.x+(c.x-b.x)/d2*rr,y:b.y+(c.y-b.y)/d2*rr};
  seg(cur,s);
  for(let k=0;k<=12;k++){const t=k/12,m=1-t;out.push({x:m*m*s.x+2*m*t*b.x+t*t*e.x,y:m*m*s.y+2*m*t*b.y+t*t*e.y,bend:true});}
  cur=e;
 }
 seg(cur,P[P.length-1]);out.push(P[P.length-1]);
 let L=0;out[0].l=0;for(let i=1;i<out.length;i++){L+=Math.hypot(out[i].x-out[i-1].x,out[i].y-out[i-1].y);out[i].l=L;}
 out.L=L;return out;
}
function at(pts,f){const L=f*pts.L;let i=1;while(i<pts.length-1&&pts[i].l<L)i++;const a=pts[i-1],b=pts[i],t=(L-a.l)/((b.l-a.l)||1);return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,dx:b.x-a.x,dy:b.y-a.y};}
function path(c,pts,a=0,b=1){const i0=Math.max(0,pts.findIndex(p=>p.l>=a*pts.L)-1),i1=pts.findIndex(p=>p.l>=b*pts.L);c.beginPath();c.moveTo(pts[i0].x,pts[i0].y);for(let i=i0+1;i<=(i1<0?pts.length-1:i1);i++)c.lineTo(pts[i].x,pts[i].y);}

/* ---------- Statisk lag: natt, kobber, glass, muffer, ventiler, snø ---------- */
function drawBase(){
 const c=bx;c.setTransform(dpr,0,0,dpr,0,0);
 let g=c.createLinearGradient(0,0,W*.6,H);g.addColorStop(0,'#0c1c24');g.addColorStop(.55,'#08121a');g.addColorStop(1,'#0d0a12');
 c.fillStyle=g;c.fillRect(0,0,W,H);
 for(const [x,y,r,col] of [[.78,.18,.55,'rgba(224,122,63,.20)'],[.2,.85,.6,'rgba(40,160,220,.14)'],[.6,.62,.45,'rgba(200,30,50,.12)'],[.1,.12,.4,'rgba(246,198,91,.10)']]){
  const rg=c.createRadialGradient(x*W,y*H,0,x*W,y*H,r*Math.max(W,H));rg.addColorStop(0,col);rg.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=rg;c.fillRect(0,0,W,H);
 }
 c.lineCap='butt';c.lineJoin='round';
 for(const r of R){
  // skygge
  c.save();c.shadowColor='rgba(0,0,0,.55)';c.shadowBlur=w*.9;c.shadowOffsetY=w*.35;path(c,r.pts);c.strokeStyle='rgba(0,0,0,.6)';c.lineWidth=w;c.stroke();c.restore();
  // kobber i lag: mørk kant, kropp, glans
  path(c,r.pts);c.strokeStyle='#6e2a0d';c.lineWidth=w;c.stroke();
  path(c,r.pts);c.strokeStyle='#b9592a';c.lineWidth=w*.8;c.stroke();
  path(c,r.pts);c.strokeStyle='#d9783f';c.lineWidth=w*.5;c.stroke();
  c.save();c.translate(-w*.16,-w*.16);path(c,r.pts);c.strokeStyle='rgba(255,214,170,.75)';c.lineWidth=w*.16;c.stroke();c.restore();
  // glassbiter: tøm kobberet og tegn et klart rør
  for(const [a,b] of r.glass){
   c.save();c.globalCompositeOperation='destination-out';path(c,r.pts,a,b);c.lineWidth=w+1;c.stroke();c.restore();
   path(c,r.pts,a,b);c.strokeStyle='rgba(190,225,255,.10)';c.lineWidth=w;c.stroke();
   path(c,r.pts,a,b);c.strokeStyle='rgba(60,150,220,.28)';c.lineWidth=w*.62;c.stroke();
   c.save();c.translate(-w*.22,-w*.22);path(c,r.pts,a,b);c.strokeStyle='rgba(255,255,255,.55)';c.lineWidth=w*.1;c.stroke();c.restore();
   c.save();c.translate(w*.3,w*.3);path(c,r.pts,a,b);c.strokeStyle='rgba(255,255,255,.18)';c.lineWidth=w*.07;c.stroke();c.restore();
   for(const f of [a,b])ring(c,at(r.pts,f),1.32,'#8e3a14','#e9a06a');
  }
  // muffer i bøyene og noen langs røret
  for(let i=1;i<r.pts.length;i++)if(r.pts[i].bend&&!r.pts[i-1].bend)ring(c,{...r.pts[i],dx:r.pts[i].x-r.pts[i-1].x,dy:r.pts[i].y-r.pts[i-1].y},1.22,'#7a300f','#e09060');
  // snø oppå vannrette biter
  c.fillStyle='rgba(255,255,255,.92)';
  for(let i=0;i<r.pts.length;i+=5){const p=r.pts[i],q=r.pts[Math.min(i+1,r.pts.length-1)];if(Math.abs(q.y-p.y)>.5||p.x<0||p.x>W)continue;
   const s=Math.sin(i*1.7)*.5+.5;if(s<.35)continue;c.beginPath();c.ellipse(p.x,p.y-w*.5,w*(.35+s*.4),w*(.16+s*.14),0,Math.PI,0);c.fill();}
 }
 // ventilratt
 for(const r of R){const v=at(r.pts,r.glass.length?Math.min(.95,r.glass[0][1]+.12):.5);wheel(c,v.x,v.y,w*.95);}
 // kran
 if(TAP){const {x,y}=TAP;c.fillStyle='#b9592a';c.fillRect(x-w*.42,y,w*.84,w*.9);c.fillStyle='#e9a06a';c.fillRect(x-w*.42,y,w*.2,w*.9);c.fillStyle='#6e2a0d';c.fillRect(x-w*.55,y+w*.85,w*1.1,w*.3);}
}
function ring(c,p,k,dark,light){
 const len=Math.hypot(p.dx,p.dy)||1,ux=p.dx/len,uy=p.dy/len,h=w*.2;
 c.beginPath();c.moveTo(p.x-ux*h,p.y-uy*h);c.lineTo(p.x+ux*h,p.y+uy*h);c.strokeStyle=dark;c.lineWidth=w*k;c.stroke();
 c.beginPath();c.moveTo(p.x-ux*h*.6,p.y-uy*h*.6);c.lineTo(p.x+ux*h*.6,p.y+uy*h*.6);c.strokeStyle=light;c.lineWidth=w*k*.55;c.stroke();
}
function wheel(c,x,y,r){
 c.save();c.translate(x,y);
 c.strokeStyle='#8a0f1f';c.lineWidth=r*.34;c.beginPath();c.arc(0,0,r,0,7);c.stroke();
 c.strokeStyle='#e0283f';c.lineWidth=r*.2;c.beginPath();c.arc(0,0,r,0,7);c.stroke();
 c.strokeStyle='rgba(255,180,190,.8)';c.lineWidth=r*.07;c.beginPath();c.arc(0,0,r,3.6,5.2);c.stroke();
 c.strokeStyle='#c81a30';c.lineWidth=r*.16;for(let i=0;i<5;i++){const a=i*Math.PI*2/5;c.beginPath();c.moveTo(0,0);c.lineTo(Math.cos(a)*r,Math.sin(a)*r);c.stroke();}
 c.fillStyle='#f6c65b';c.beginPath();c.arc(0,0,r*.26,0,7);c.fill();c.restore();
}

/* ---------- Julelys: ledning i bue mellom krokene ---------- */
function buildLights(){
 LIGHTS=[];const cols=['255,60,80','246,198,91','60,210,140','90,170,255'];let k=0;
 for(const r of R){if(!r.lights)continue;
  const step=Math.max(90,Math.min(150,W*.12));
  for(let L=step*.5;L<r.pts.L-step*.5;L+=step){
   const a=at(r.pts,L/r.pts.L),b=at(r.pts,Math.min(1,(L+step)/r.pts.L));
   if(Math.abs(a.y-b.y)>2)continue;
   const wire=[];for(let i=0;i<=10;i++){const t=i/10;wire.push({x:a.x+(b.x-a.x)*t,y:a.y+w*.5+Math.sin(t*Math.PI)*w*1.3});}
   const bulbs=[.3,.7].map(t=>({x:a.x+(b.x-a.x)*t,y:a.y+w*.5+Math.sin(t*Math.PI)*w*1.3+w*.35,c:cols[(k++)%4],ph:Math.random()*6}));
   LIGHTS.push({wire,bulbs});
  }
 }
}
function buildFlow(){
 GLASS=[];
 for(const r of R)for(const [a,b] of r.glass){
  const n=Math.max(3,Math.round((b-a)*r.pts.L/70));
  for(let i=0;i<n;i++)GLASS.push({r,a,b,f:Math.random(),v:(.18+Math.random()*.2)*(90/((b-a)*r.pts.L)),s:.25+Math.random()*.25});
 }
}

/* ---------- Animert lag ---------- */
function frame(now){
 raf=requestAnimationFrame(frame);
 const step=W<=800?33:16;if(now-last<step)return;
 const dt=Math.min(.1,(now-last)/1000);last=now;
 const c=fx;c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
 // vann som strømmer i glassrørene
 c.globalCompositeOperation='lighter';c.lineCap='round';
 for(const g of GLASS){
  g.f=(g.f+g.v*dt)%1;
  const L=g.a+(g.b-g.a)*g.f,len=(g.b-g.a)*.12;
  const a=Math.max(g.a,L-len),b=Math.min(g.b,L);if(b-a<.004)continue;
  path(c,g.r.pts,a,b);c.strokeStyle='rgba(90,190,255,.35)';c.lineWidth=w*.55;c.stroke();
  path(c,g.r.pts,a,b);c.strokeStyle='rgba(200,240,255,.55)';c.lineWidth=w*.18;c.stroke();
  const p=at(g.r.pts,b);c.fillStyle='rgba(235,250,255,.9)';c.beginPath();c.arc(p.x,p.y,w*.13,0,7);c.fill();
  // små bobler
  const q=at(g.r.pts,Math.max(g.a,L-len*1.6));c.strokeStyle='rgba(220,245,255,.6)';c.lineWidth=1;c.beginPath();c.arc(q.x+w*.12,q.y-w*.08,w*.08,0,7);c.stroke();
 }
 // julelys
 c.globalCompositeOperation='source-over';
 for(const l of LIGHTS){
  c.beginPath();c.moveTo(l.wire[0].x,l.wire[0].y);for(const p of l.wire)c.lineTo(p.x,p.y);c.strokeStyle='rgba(20,40,30,.9)';c.lineWidth=1.6;c.stroke();
  for(const b of l.bulbs){
   const on=.55+.45*Math.sin(now/520+b.ph);
   c.globalCompositeOperation='lighter';
   const rg=c.createRadialGradient(b.x,b.y,0,b.x,b.y,w*1.6);rg.addColorStop(0,`rgba(${b.c},${.55*on})`);rg.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=rg;c.beginPath();c.arc(b.x,b.y,w*1.6,0,7);c.fill();
   c.globalCompositeOperation='source-over';
   c.fillStyle='#2b3a33';c.fillRect(b.x-w*.13,b.y-w*.42,w*.26,w*.18);
   c.fillStyle=`rgba(${b.c},${.65+.35*on})`;c.beginPath();c.ellipse(b.x,b.y,w*.2,w*.3,0,0,7);c.fill();
   c.fillStyle=`rgba(255,255,255,${.5*on})`;c.beginPath();c.ellipse(b.x-w*.06,b.y-w*.08,w*.06,w*.1,0,0,7);c.fill();
  }
 }
 // dryppet fra kranen
 if(TAP){
  drip.t+=dt;const T=2.6,t=drip.t%T,x=TAP.x,y0=TAP.y+w*1.15;
  if(t<1.4){const s=t/1.4;c.fillStyle='rgba(150,210,255,.85)';c.beginPath();c.ellipse(x,y0+s*w*.25,w*.16*s+1,w*.22*s+1,0,0,7);c.fill();}
  else if(t<2.1){const s=(t-1.4)/.7,y=y0+w*.25+s*s*H*.28;c.fillStyle='rgba(170,220,255,.9)';c.beginPath();c.moveTo(x,y-w*.35);c.quadraticCurveTo(x+w*.2,y,x,y+w*.16);c.quadraticCurveTo(x-w*.2,y,x,y-w*.35);c.fill();}
  else{const s=(t-2.1)/.5,y=y0+w*.25+H*.28;c.strokeStyle=`rgba(170,220,255,${.7*(1-s)})`;c.lineWidth=1.5;c.beginPath();c.ellipse(x,y+w*.2,w*(.3+s*1.4),w*(.08+s*.3),0,0,7);c.stroke();}
 }
}
function fit(){
 W=innerWidth;H=innerHeight;dpr=Math.min(devicePixelRatio||1,W<=800?1.5:2);
 w=W<=800?Math.max(16,Math.min(22,W*.052)):Math.max(22,Math.min(40,Math.min(W,H)*.042));
 for(const cv of [base,fc]){cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);}
 R=routes().map(r=>({...r,pts:sample(r.pts,w*2.2)}));
 const t=R.find(r=>r.tap);TAP=null;if(t){const p=t.pts[t.pts.length-1];TAP={x:p.x,y:p.y};}
 drawBase();buildLights();buildFlow();
 if(reduce()){last=0;frame(performance.now()+1000);cancelAnimationFrame(raf);raf=0;}
}
function start(){
 if(running)return;
 if(!layer){
  layer=doc.createElement('div');layer.className='rj-layer';layer.setAttribute('aria-hidden','true');
  layer.innerHTML='<canvas class="rj-base"></canvas><canvas class="rj-fx"></canvas>';
  base=layer.children[0];fc=layer.children[1];bx=base.getContext('2d');fx=fc.getContext('2d');
 }
 if(!layer.isConnected)doc.body.prepend(layer);
 running=true;fit();
 if(!reduce()&&!doc.hidden){last=performance.now();raf=requestAnimationFrame(frame);}
}
function stop(){running=false;cancelAnimationFrame(raf);raf=0;if(layer&&layer.isConnected)layer.remove();}
function sync(){html.dataset.glass==='ror'?start():stop();}
let rt=0;
function boot(){
 sync();
 new MutationObserver(sync).observe(html,{attributes:true,attributeFilter:['data-glass']});
 addEventListener('resize',()=>{if(!running)return;clearTimeout(rt);rt=setTimeout(fit,120);});
 doc.addEventListener('visibilitychange',()=>{if(!running)return;if(doc.hidden){cancelAnimationFrame(raf);raf=0;}else if(!raf&&!reduce()){last=performance.now();raf=requestAnimationFrame(frame);}});
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
