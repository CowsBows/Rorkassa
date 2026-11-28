/* Bygg sammen: a small WebGL view of the same assembly model. No external library. */
(function(root){
'use strict';
const COL={pipe:[.80,.50,.31],socket:[.70,.40,.24],bead:[.58,.32,.19],body:[.70,.40,.24],spigot:[.80,.50,.31],hex:[.64,.57,.39],thread:[.77,.69,.49],generic:[.56,.61,.67],handle:[.74,.22,.19]};
const SEL=[.22,.62,.60];
const VS=`attribute vec3 p;attribute vec3 n;attribute vec3 c;uniform mat4 m;varying vec3 vn;varying vec3 vc;varying vec3 vp;void main(){gl_Position=m*vec4(p,1.);vn=n;vc=c;vp=p;}`;
const FS=`precision mediump float;varying vec3 vn;varying vec3 vc;varying vec3 vp;uniform vec3 eye;uniform vec3 ld;void main(){vec3 N=normalize(vn);vec3 V=normalize(eye-vp);if(dot(N,V)<0.)N=-N;vec3 L=normalize(ld);vec3 H=normalize(L+V);float d=max(dot(N,L),0.);float h=.5+.5*N.y;float s=pow(max(dot(N,H),0.),36.);float rim=pow(1.-max(dot(N,V),0.),3.);gl_FragColor=vec4(vc*(.30+.32*h+.55*d)+vec3(1.,.95,.9)*s*.38+vc*rim*.25,1.);}`;
const LVS=`attribute vec3 p;attribute vec3 c;uniform mat4 m;varying vec3 vc;void main(){gl_Position=m*vec4(p,1.);vc=c;}`;
const LFS=`precision mediump float;varying vec3 vc;void main(){gl_FragColor=vec4(vc,1.);}`;

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l];};
function persp(fov,asp,n,f){const t=1/Math.tan(fov/2),r=1/(n-f);return [t/asp,0,0,0,0,t,0,0,0,0,(n+f)*r,-1,0,0,2*n*f*r,0];}
function look(e,t,u){const z=norm(sub(e,t)),x=norm(cross(u,z)),y=cross(z,x);return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1];}
function mmul(a,b){const r=new Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];r[i*4+j]=s;}return r;}
function xform(m,v){return [m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12],m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13],m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14],m[3]*v[0]+m[7]*v[1]+m[11]*v[2]+m[15]];}

function cyl(P,N,Cc,a,b,r,col,sides){
 const ax=sub(b,a),L=Math.hypot(...ax);if(L<1e-6)return;const w=mul(ax,1/L);
 const u=norm(Math.abs(w[1])<.9?cross(w,[0,1,0]):cross(w,[1,0,0])),v=cross(w,u);
 const ring=[];for(let i=0;i<=sides;i++){const t=i/sides*Math.PI*2,c=Math.cos(t),s=Math.sin(t);ring.push(add(mul(u,c),mul(v,s)));}
 const push=(p,n)=>{P.push(p[0],p[1],p[2]);N.push(n[0],n[1],n[2]);Cc.push(col[0],col[1],col[2]);};
 for(let i=0;i<sides;i++){const n0=ring[i],n1=ring[i+1],a0=add(a,mul(n0,r)),a1=add(a,mul(n1,r)),b0=add(b,mul(n0,r)),b1=add(b,mul(n1,r));
  push(a0,n0);push(b0,n0);push(b1,n1);push(a0,n0);push(b1,n1);push(a1,n1);
  push(a,mul(w,-1));push(a1,mul(w,-1));push(a0,mul(w,-1));push(b,w);push(b0,w);push(b1,w);}
}

function create(canvas,overlay,cb){
 let gl;try{gl=canvas.getContext('webgl',{antialias:true,alpha:true,premultipliedAlpha:true})||canvas.getContext('experimental-webgl');}catch(e){}
 if(!gl){cb.onFail('3D-visning støttes ikke i denne nettleseren. Bruk 2D.');return null;}
 const prog=(vs,fs)=>{const p=gl.createProgram();for(const [t,s] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const sh=gl.createShader(t);gl.shaderSource(sh,s);gl.compileShader(sh);gl.attachShader(p,sh);}gl.linkProgram(p);return p;};
 const mesh=prog(VS,FS),lines=prog(LVS,LFS);
 if(!gl.getProgramParameter(mesh,gl.LINK_STATUS)){cb.onFail('3D-visningen kunne ikke startes. Bruk 2D.');return null;}
 const buf={p:gl.createBuffer(),n:gl.createBuffer(),c:gl.createBuffer(),lp:gl.createBuffer(),lc:gl.createBuffer()};
 let count=0,lcount=0,scene=null,dead=false,frame=0,center=[0,0,0],radius=200;
 const cam={yaw:Math.PI/4,pitch:.5,dist:800,target:[0,0,0],fov:.62};
 const css=n=>getComputedStyle(canvas).getPropertyValue(n).trim();
 const hex=h=>{const m=/^#?([0-9a-f]{6})$/i.exec(h||'');if(!m)return [.8,.82,.78];const v=parseInt(m[1],16);return [(v>>16&255)/255,(v>>8&255)/255,(v&255)/255];};

 function build(){
  const P=[],N=[],C=[];
  for(const part of scene.parts)for(const s of part.segs){let col=part.approx&&s.k!=='handle'?COL.generic:COL[s.k]||COL.body;if(part.selected)col=col.map((x,i)=>x*.35+SEL[i]*.65);cyl(P,N,C,s.a,s.b,s.r,col,s.r>9?24:s.r>4?18:12);}
  count=P.length/3;
  gl.bindBuffer(gl.ARRAY_BUFFER,buf.p);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(P),gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER,buf.n);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(N),gl.STATIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER,buf.c);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(C),gl.STATIC_DRAW);
  const b=scene.bounds;if(b){center=mul(add(b.lo,b.hi),.5);radius=Math.max(60,Math.hypot(...sub(b.hi,b.lo))/2);}
  /* floor grid under the assembly */
  const lc0=hex(css('--line')),bg=hex(css('--surface')),gc=lc0.map((x,i)=>x*.55+bg[i]*.45),LP=[],LC=[],fy=(b?b.lo[1]:0)-Math.max(20,radius*.08),ext=radius*1.6,step=[50,100,200,500,1000].find(s=>ext*2/s<=24)||1000;
  const x0=Math.floor((center[0]-ext)/step)*step,x1=Math.ceil((center[0]+ext)/step)*step,z0=Math.floor((center[2]-ext)/step)*step,z1=Math.ceil((center[2]+ext)/step)*step;
  for(let x=x0;x<=x1;x+=step){LP.push(x,fy,z0,x,fy,z1);LC.push(...gc,...gc);}for(let z=z0;z<=z1;z+=step){LP.push(x0,fy,z,x1,fy,z);LC.push(...gc,...gc);}
  lcount=LP.length/3;gl.bindBuffer(gl.ARRAY_BUFFER,buf.lp);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(LP),gl.STATIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,buf.lc);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(LC),gl.STATIC_DRAW);
 }
 function fit(){cam.target=[...center];cam.dist=radius/Math.sin(cam.fov/2)*.95;cam.yaw=Math.PI/4;cam.pitch=.5;draw();}
 function eye(){const cp=Math.cos(cam.pitch);return add(cam.target,mul([cp*Math.sin(cam.yaw),Math.sin(cam.pitch),cp*Math.cos(cam.yaw)],cam.dist));}
 let MVP=null,W=1,H=1;
 function size(){const dpr=Math.min(2,root.devicePixelRatio||1);W=canvas.clientWidth||1;H=canvas.clientHeight||1;const w=Math.round(W*dpr),h=Math.round(H*dpr);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}}
 function draw(){if(dead||frame)return;frame=requestAnimationFrame(render);}
 function render(){
  frame=0;if(dead||!scene)return;size();gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);
  const e=eye(),far=cam.dist+radius*4;MVP=mmul(persp(cam.fov,W/H,Math.max(1,cam.dist*.02),far+radius),look(e,cam.target,[0,1,0]));
  gl.useProgram(lines);let loc=gl.getAttribLocation(lines,'p');gl.bindBuffer(gl.ARRAY_BUFFER,buf.lp);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,gl.FLOAT,false,0,0);
  let lc=gl.getAttribLocation(lines,'c');gl.bindBuffer(gl.ARRAY_BUFFER,buf.lc);gl.enableVertexAttribArray(lc);gl.vertexAttribPointer(lc,3,gl.FLOAT,false,0,0);gl.uniformMatrix4fv(gl.getUniformLocation(lines,'m'),false,MVP);gl.drawArrays(gl.LINES,0,lcount);
  gl.disableVertexAttribArray(lc);
  gl.useProgram(mesh);for(const [name,b] of [['p',buf.p],['n',buf.n],['c',buf.c]]){const l=gl.getAttribLocation(mesh,name);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,3,gl.FLOAT,false,0,0);}
  gl.uniformMatrix4fv(gl.getUniformLocation(mesh,'m'),false,MVP);gl.uniform3fv(gl.getUniformLocation(mesh,'eye'),e);gl.uniform3fv(gl.getUniformLocation(mesh,'ld'),norm(add(sub(e,cam.target),[radius*.6,radius*1.6,-radius*.3])));
  gl.drawArrays(gl.TRIANGLES,0,count);
  placeOverlay();
 }
 function project(v){const c=xform(MVP,v);if(c[3]<=0)return null;return [(c[0]/c[3]+1)/2*W,(1-c[1]/c[3])/2*H,c[3]];}
 function placeOverlay(){
  if(!overlay)return;let html='';
  for(const j of scene.joints){const p=project(j.pos);if(!p)continue;html+=`<button class="asm-pin ${j.status}" style="transform:translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)" data-asm="part" data-id="${j.child}" aria-label="Tilkobling: ${j.label}" title="${j.label}"></button>`;}
  for(const pt of scene.parts){if(!pt.pipe)continue;const p=project(pt.pipe.mid);if(!p)continue;html+=`<span class="asm-len3" style="transform:translate(${p[0].toFixed(1)}px,${(p[1]-18).toFixed(1)}px)">${String(Math.round(pt.pipe.len*10)/10).replace('.',',')}</span>`;}
  for(const o of scene.open){const m=project(o.pos),t=project(add(o.pos,mul(o.dir,10)));if(!m)continue;let ux=0,uy=-1;if(t){const dx=t[0]-m[0],dy=t[1]-m[1],l=Math.hypot(dx,dy);if(l>.01){ux=dx/l;uy=dy/l;}}
   html+=`<button class="asm-hot3${o.on?' on':''}" style="transform:translate(${(m[0]+ux*18).toFixed(1)}px,${(m[1]+uy*18).toFixed(1)}px)" data-asm="port" data-part="${o.part}" data-port="${o.port}" aria-label="Åpning: ${o.label}" title="${o.label}">+</button>`;}
  overlay.innerHTML=html;
 }
 function pick(x,y){
  if(!MVP)return null;let best=null;const ft=1/Math.tan(cam.fov/2);
  for(const pt of scene.parts)for(const s of pt.segs){const a=project(s.a),b=project(s.b);if(!a||!b)continue;
   const dx=b[0]-a[0],dy=b[1]-a[1],l2=dx*dx+dy*dy;let t=l2?((x-a[0])*dx+(y-a[1])*dy)/l2:0;t=Math.max(0,Math.min(1,t));const px=a[0]+dx*t,py=a[1]+dy*t,d=Math.hypot(x-px,y-py),w=a[2]+(b[2]-a[2])*t,rad=s.r*ft*H/2/w;
   if(d<=Math.max(rad,9)+2&&(!best||w<best.w))best={id:pt.id,w};}
  return best&&best.id;
 }
 /* pointer gestures */
 const pts=new Map();let start=null,pinch=null;
 const onDown=e=>{canvas.setPointerCapture?.(e.pointerId);pts.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pts.size===1)start={x:e.clientX,y:e.clientY,t:Date.now(),moved:false};else{start&&(start.moved=true);pinch=null;}};
 const onMove=e=>{const prev=pts.get(e.pointerId);if(!prev)return;const cur={x:e.clientX,y:e.clientY};
  if(pts.size===1){const dx=cur.x-prev.x,dy=cur.y-prev.y;if(start&&Math.hypot(cur.x-start.x,cur.y-start.y)>5)start.moved=true;cam.yaw-=dx*.009;cam.pitch=Math.max(-1.45,Math.min(1.45,cam.pitch+dy*.009));}
  pts.set(e.pointerId,cur);
  if(pts.size===2){const [p1,p2]=[...pts.values()],d=Math.hypot(p1.x-p2.x,p1.y-p2.y),mx=(p1.x+p2.x)/2,my=(p1.y+p2.y)/2;
   if(pinch){cam.dist=Math.max(radius*.15,Math.min(radius*30,cam.dist*pinch.d/Math.max(d,1)));const e3=eye(),f=norm(sub(cam.target,e3)),r=norm(cross(f,[0,1,0])),u=cross(r,f),k=cam.dist*Math.tan(cam.fov/2)*2/H;cam.target=add(cam.target,add(mul(r,-(mx-pinch.x)*k),mul(u,(my-pinch.y)*k)));}
   pinch={d,x:mx,y:my};}
  draw();};
 const onUp=e=>{const was=pts.size;pts.delete(e.pointerId);if(pts.size<2)pinch=null;
  if(was===1&&start&&!start.moved&&Date.now()-start.t<600){const r=canvas.getBoundingClientRect();cb.onPick(pick(e.clientX-r.left,e.clientY-r.top));}
  if(!pts.size)start=null;};
 const onWheel=e=>{e.preventDefault();cam.dist=Math.max(radius*.15,Math.min(radius*30,cam.dist*Math.exp(e.deltaY*.0012)));draw();};
 const onDbl=()=>fit();
 const onLost=e=>{e.preventDefault();dead=true;cb.onFail('3D-visningen ble stoppet av nettleseren. Velg 2D og deretter 3D igjen.');};
 canvas.addEventListener('pointerdown',onDown);canvas.addEventListener('pointermove',onMove);canvas.addEventListener('pointerup',onUp);canvas.addEventListener('pointercancel',onUp);canvas.addEventListener('wheel',onWheel,{passive:false});canvas.addEventListener('dblclick',onDbl);canvas.addEventListener('webglcontextlost',onLost);
 return {
  alive:()=>!dead&&canvas.isConnected,
  setScene(s,refit){scene=s;build();if(refit)fit();else draw();},
  fit,zoom(f){cam.dist=Math.max(radius*.15,Math.min(radius*30,cam.dist*f));draw();},resize:draw,
  destroy(){dead=true;if(frame)cancelAnimationFrame(frame);canvas.removeEventListener('pointerdown',onDown);canvas.removeEventListener('pointermove',onMove);canvas.removeEventListener('pointerup',onUp);canvas.removeEventListener('pointercancel',onUp);canvas.removeEventListener('wheel',onWheel);canvas.removeEventListener('dblclick',onDbl);canvas.removeEventListener('webglcontextlost',onLost);try{gl.getExtension('WEBGL_lose_context')?.loseContext();}catch(e){}if(overlay)overlay.innerHTML='';}
 };
}
root.RorkassaAssembly3D={create};
})(globalThis);
