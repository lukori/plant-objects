{
const $=i=>document.getElementById(i), cv=$('c'), bar=document.querySelector('#load b');
const fail=t=>{ $('load').firstElementChild.textContent=t; bar.parentNode.hidden=true; };
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const gl=cv.getContext('webgl2',{antialias:true,alpha:false,stencil:true,powerPreference:'high-performance'});
// ---- numbers measured from the Blender light ----
const TUNE={EXP_SUN:'.45',EXP_STUDIO:'.55',LOOK_POW:'1.35',LOOK_SAT:'1.16',LIT:'2.4',AMB:'.45',SUN:'7.'};
const fix=s=>s.replace(/\b(EXP_SUN|EXP_STUDIO|LOOK_POW|LOOK_SAT|LIT|AMB|SUN)\b/g,k=>TUNE[k]);
function prog(v,f){ const p=gl.createProgram(); for(const [t,s] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,fix(f)]]){ const h=gl.createShader(t); gl.shaderSource(h,s); gl.compileShader(h); if(!gl.getShaderParameter(h,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p,h); }
  gl.linkProgram(p); if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); const u={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS); for(let i=0;i<n;i++){ const q=gl.getActiveUniform(p,i).name; u[q]=gl.getUniformLocation(p,q); } return {p,u}; }

// ---- small vector and matrix helpers ----
const sub=(a,b)=>a.map((x,i)=>x-b[i]), add=(a,b,k=1)=>a.map((x,i)=>x+b[i]*k), dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], norm=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)};
const mix=(a,b,t)=>a+(b-a)*t, clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), ease=t=>t*t*(3-2*t);

// ---- loading ----
async function bytes(url,total,on){ const r=await fetch(url); if(!r.ok) throw Error(url+' '+r.status); const rd=r.body.getReader(), out=[]; let n=0; for(;;){ const {done,value}=await rd.read(); if(done) break; out.push(value); n+=value.length; on(Math.min(1,n/total)); } const b=new Uint8Array(n); let o=0; for(const c of out){ b.set(c,o); o+=c.length; } return b; }
async function unpack(png,w){ // the shapes travel as the rows of a picture file; read them back exactly
  const v=new DataView(png.buffer); let p=8, idat; while(p<png.length){ const l=v.getUint32(p); if(v.getUint32(p+4)===0x49444154) idat=png.subarray(p+8,p+8+l); p+=12+l; }
  const raw=new Uint8Array(await new Response(new Blob([idat]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); const h=raw.length/(w+1), out=new Uint8Array(h*w); for(let y=0;y<h;y++) out.set(raw.subarray(y*(w+1)+1,(y+1)*(w+1)),y*w); return out; }
async function tex(url,o={}){ const im=new Image(); im.src=url; await im.decode(); const t=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,t); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
  let src=im; const mx=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),o.max||4096); if(im.naturalWidth>mx){ src=document.createElement('canvas'); src.width=mx; src.height=Math.round(im.naturalHeight*mx/im.naturalWidth); src.getContext('2d').drawImage(im,0,0,src.width,src.height); }
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB8,gl.RGB,gl.UNSIGNED_BYTE,src); if(o.mips) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,o.mips?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,o.wrap?gl.REPEAT:gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  const an=o.mips&&gl.getExtension('EXT_texture_filter_anisotropic'); if(an&&!o.wrap) gl.texParameterf(gl.TEXTURE_2D,an.TEXTURE_MAX_ANISOTROPY_EXT,8); return t; }
function vao(list,index){ const v=gl.createVertexArray(); gl.bindVertexArray(v); for(const [loc,data,n,type,nm] of list){ const b=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,b); gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,n,type,nm,0,0); }
  if(index){ const b=gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,index,gl.STATIC_DRAW); } gl.bindVertexArray(null); return v; }

function decode(b,J){ const n=J.verts; let o=0; const c8=()=>{ const r=b.subarray(o,o+n); o+=n; return r; };
  const d16=()=>{ const lo=c8(),hi=c8(),r=new Uint16Array(n); let a=0; for(let i=0;i<n;i++) r[i]=a=(a+lo[i]+hi[i]*256)&65535; return r; }, d8=()=>{ const q=c8(),r=new Uint8Array(n); let a=0; for(let i=0;i<n;i++) r[i]=a=(a+q[i])&255; return r; };
  const P=[d16(),d16(),d16()],N=[d8(),d8(),d8()],U=[d16(),d16()],T=d8(),A=[d16(),d16(),d16()],B=[d16(),d16(),d16()];
  const pos=new Uint16Array(n*4),nor=new Uint8Array(n*4),uv=new Uint16Array(n*2),la=new Uint32Array(n),lb=new Uint32Array(n);
  for(let i=0;i<n;i++){ for(let k=0;k<3;k++){ pos[i*4+k]=P[k][i]; nor[i*4+k]=N[k][i]; } nor[i*4+3]=T[i]*127/255|0; uv[i*2]=U[0][i]; uv[i*2+1]=U[1][i]; la[i]=A[0][i]|A[1][i]<<10|A[2][i]<<20; lb[i]=B[0][i]|B[1][i]<<10|B[2][i]<<20; }
  const m=J.tris*3, ix=new Uint32Array(m), p0=b.subarray(o,o+m),p1=b.subarray(o+m,o+2*m),p2=b.subarray(o+2*m,o+3*m); o+=3*m; let a=0; for(let i=0;i<m;i++){ const z=p0[i]|p1[i]<<8|p2[i]<<16; a+=z&1?-(z+1)/2:z/2; ix[i]=a; }
  const bug=new Float32Array(b.slice(o,o+J.bugVerts*40).buffer); o+=J.bugVerts*40; const bi=new Uint16Array(b.slice(o,o+J.bugTris*6).buffer); return {pos,nor,uv,la,lb,ix,bug,bi}; }

// ---- the slide leans on the trunk ----
// The shapes hold it upright. It tips about its foot, 4.3 degrees, until its top edge touches; the ladybird's path goes along. angle 0 is upright.
const LEAN={angle:.0755,axis:[.6945,-.7195,0],foot:[.26,-.2,.93]};
function lean(G,J){ const {angle,axis,foot}=LEAN,c=Math.cos(angle),n=Math.sin(angle); if(!angle) return;
  const turn=d=>{ const k=dot(d,axis)*(1-c),x=cross(axis,d); return d.map((v,i)=>v*c+x[i]*n+axis[i]*k); }, move=p=>add(turn(sub(p,foot)),foot);
  const s=J.parts.find(p=>p.name==='Slide'), N=new Int8Array(G.nor.buffer,G.nor.byteOffset,G.nor.length);
  for(const i of new Set(G.ix.subarray(s.start,s.start+s.count))){ const o=i*4; move([0,1,2].map(k=>J.lo[k]+G.pos[o+k]/65535*J.size)).forEach((v,k)=>G.pos[o+k]=Math.round((v-J.lo[k])/J.size*65535)); turn([N[o],N[o+1],N[o+2]]).forEach((v,k)=>N[o+k]=clamp(Math.round(v),-127,127)); }
  J.path=J.path.map(move); }

// ---- the fern keeps out of the horn ----
// Fronds that ran into the horn, as [frond, degrees round, degrees up]; each turns about its own foot. Frond n is 240 points of stem and 1386 of leaf.
const COMB=[[0,9,0],[2,0,3],[5,0,6],[10,0,15],[13,0,6],[15,0,12],[18,0,6],[21,3,0],[23,0,15],[26,0,9],[28,0,15],[31,3,9],[34,6,0],[36,3,3],[39,0,6],[42,0,15],[44,0,3],[47,0,12],[52,0,3],[57,3,12],[60,0,9],[62,-3,0]];
function comb(G,J){ const N=new Int8Array(G.nor.buffer,G.nor.byteOffset,G.nor.length), first=n=>{ const p=J.parts.find(p=>p.name===n); let a=1e9; for(let i=p.start;i<p.start+p.count;i++) a=Math.min(a,G.ix[i]); return a; }, L=first('Fern_leaves'), T=first('Fern_stems');
  const get=i=>[0,1,2].map(k=>J.lo[k]+G.pos[i*4+k]/65535*J.size), mean=a=>{ const o=[0,0,0]; for(let i=a;i<a+6;i++) get(i).forEach((v,k)=>o[k]+=v/6); return o; };
  const rot=(d,a,x)=>{ const c=Math.cos(a),k=dot(d,x)*(1-c),q=cross(x,d); return d.map((v,i)=>v*c+q[i]*Math.sin(a)+x[i]*k); }, R=Math.PI/180;
  for(const [f,yaw,lift] of COMB){ const t=T+f*240,l=L+f*1386,b=mean(t),d=sub(mean(t+234),b),ax=norm(cross([d[0],d[1],0],[0,0,1])),turn=v=>rot(rot(v,lift*R,ax),yaw*R,[0,0,1]);
    for(const [s,n] of [[t,240],[l,1386]]) for(let i=s;i<s+n;i++){ const o=i*4; add(turn(sub(get(i),b)),b).forEach((v,k)=>G.pos[o+k]=Math.round((v-J.lo[k])/J.size*65535)); turn([N[o],N[o+1],N[o+2]]).forEach((v,k)=>N[o+k]=clamp(Math.round(v),-127,127)); } }
  // light: what was dark only because the leaves were in the horn
  const M=[-2.518,-.32,1.717], UP=[Math.sin(.1396),0,Math.cos(.1396)], moved=new Set(COMB.map(c=>c[0])), un=v=>[v&1023,v>>>10&1023,v>>>20&1023], pk=c=>(c[0]|c[1]<<10|c[2]<<20)>>>0, med=a=>a.sort((x,y)=>x-y)[a.length>>1];
  const floor=(A,i,m,f)=>{ const c=un(A[i]); A[i]=pk(c.map((v,k)=>{ const g=m[k]*f; return Math.round(v>=g*1.25?v:g+(v/(g*1.25))**2*g*.25); })); };
  const h=J.parts.find(p=>p.name==='Horn'), hs=[...new Set(G.ix.subarray(h.start,h.start+h.count))].filter(i=>{ const d=sub(get(i),M); return dot(d,UP)>-.2&&N[i*4+2]>20; });
  for(const [A,fh,ff] of [[G.la,.55,.55],[G.lb,.86,.62]]){ const mh=[0,1,2].map(k=>med(hs.map(i=>un(A[i])[k]))); for(const i of hs) floor(A,i,mh,fh);
    const all=[]; for(let i=L;i<L+88704;i+=7) all.push(un(A[i])); const ml=[0,1,2].map(k=>med(all.map(c=>c[k])));
    for(let i=L;i<L+88704;i++){ const near=1-clamp((Math.hypot(...sub(get(i),M))-.45)/.4,0,1), w=moved.has((i-L)/1386|0)?1:near; if(w>0) floor(A,i,ml,ff*w+1e-3); } } }

// ---- roots and soil inside the bridge ----
const BR={c:[-1.55,0,.52],half:.89};
const inner=x=>{ x=Math.abs(x); let r=.025; for(const c of [0,.3692]){ const d=x-c; if(Math.abs(d)<.2) r=Math.max(r,Math.sqrt(.206*.206-d*d)); } // three balls
  r=Math.max(r,.1*Math.max(0,1-((x-.1846)/.12)**4)); if(x>.3692) r=Math.max(x<.5?r:.025, x<.5?0:.025+.13*Math.exp(-(((x-.5)/.062)**1.35))); return r; };
function rootMesh(){ const P=[],N=[],L=[],I=[]; let seed=5; const R=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const strand=(x0,x1,ph,tw,t0,t1,w,tone,far)=>{ const n=110,sg=6,base=P.length/3; const pts=[]; for(let i=0;i<=n;i++){ const t=i/n,x=mix(x0,x1,t),r=Math.max(.012,(inner(x)-.010-w)*far*(.95+.05*Math.sin(t*17+ph))), a=ph+tw*t+.38*Math.sin(t*8+ph*3)+.14*Math.sin(t*19+ph); pts.push([BR.c[0]+x,BR.c[1]+r*Math.cos(a),BR.c[2]+r*Math.sin(a)]); }
    for(let i=0;i<=n;i++){ const T=norm(sub(pts[Math.min(n,i+1)],pts[Math.max(0,i-1)])),a=norm(cross(T,[.2,.3,1])),b=cross(T,a),rr=Math.min(w*(1-.8*(i/n)**1.5),.0072+Math.max(0,inner(mix(x0,x1,i/n))-.03)*.2); for(let k=0;k<sg;k++){ const q=k/sg*6.2832,d=add(a.map(v=>v*Math.cos(q)),b,Math.sin(q)); P.push(...add(pts[i],d,rr)); N.push(...d); L.push(mix(t0,t1,i/n),tone,0,0); if(i<n){ const A=base+i*sg+k,B=base+i*sg+(k+1)%sg; I.push(A,B,A+sg,B,B+sg,A+sg); } } } };
  for(let s=-1;s<=1;s+=2) for(let i=0;i<7;i++){ const ph=i*.9+R()*.5+(s>0?.4:0), end=-s*mix(.25,.8,R()); strand(s*.9,end,ph,(R()-.5)*1.6,0,.7+.3*R(),.013+.005*R(),s>0?1:0,1);
    for(let j=0;j<3;j++){ const x=s*mix(.42,-.3,R()); const t=.75*(.9-s*x)/1.7+.02; strand(x,x-s*mix(.25,.5,R()),ph+(R()-.5)*1.6,(R()-.5)*1.5,t,t+.3,.0065,s>0?1:0,1); } }
  return {P:new Float32Array(P),N:new Float32Array(N),L:new Float32Array(L),I:new Uint32Array(I)}; }
function coreMesh(){ const P=[],N=[],I=[],sg=32,n=130; for(let i=0;i<=n;i++){ const x=mix(-.885,.885,i/n),r=Math.max(.006,inner(x)-.030-.012*clamp((.05-inner(x))/.02,0,1)),dr=(inner(x+.004)-inner(x-.004))/.008; for(let k=0;k<sg;k++){ const a=k/sg*6.2832,c=Math.cos(a),s=Math.sin(a),q=r*(1+.05*Math.sin(a*5+x*40)+.04*Math.sin(a*9-x*61)); P.push(BR.c[0]+x,BR.c[1]+q*c,BR.c[2]+q*s); N.push(...norm([-clamp(dr,-2,2),c,s])); if(i<n){ const A=i*sg+k,B=i*sg+(k+1)%sg; I.push(A,B,A+sg,B,B+sg,A+sg); } } } return {P:new Float32Array(P),N:new Float32Array(N),L:new Float32Array(P.length/3*4),I:new Uint32Array(I)}; }

// ---- camera ----
const VIEW={ whole:{t:[-1.66,0,1.86],d:14.8,az:-.1915,el:.192}, speak:{t:[-2.95,0,1.12],d:8.2,az:-.2,el:.36}, roots:{t:[-1.55,0,.62],d:4.6,az:.12,el:.2}, ride:{t:[.02,0,1.62],d:5.4,az:.05,el:.3} };
const cam={...VIEW.whole,t:[...VIEW.whole.t]}; let fly=null, touched=false;
const goto=(k,ms=1500)=>{ fly={a:{...cam,t:[...cam.t]},b:VIEW[k],s:performance.now(),ms:calm?1:ms}; };
const drags=new Map(); let last=null;
cv.addEventListener('contextmenu',e=>e.preventDefault());
cv.addEventListener('pointerdown',e=>{ cv.setPointerCapture(e.pointerId); drags.set(e.pointerId,[e.clientX,e.clientY]); fly=null; last=null; });
const lift=e=>{ drags.delete(e.pointerId); last=null; }; cv.addEventListener('pointerup',lift); cv.addEventListener('pointercancel',lift);
function pan(dx,dy){ const k=cam.d*.42/innerHeight, {R:right,U:up}=axes(); cam.t=add(add(cam.t,right,-dx*k),up,dy*k); cam.t=[clamp(cam.t[0],-4.6,1.2),clamp(cam.t[1],-1.6,1.6),clamp(cam.t[2],.2,3.8)]; }
cv.addEventListener('pointermove',e=>{ const p=drags.get(e.pointerId); if(!p) return; const dx=e.clientX-p[0],dy=e.clientY-p[1]; drags.set(e.pointerId,[e.clientX,e.clientY]);
  if(drags.size===1){ if(e.buttons&2||e.shiftKey) pan(dx,dy); else { cam.az-=dx*.0055; cam.el=clamp(cam.el+dy*.0045,.035,1.35); } }
  else { const [a,b]=[...drags.values()], d=Math.hypot(a[0]-b[0],a[1]-b[1]), m=[(a[0]+b[0])/2,(a[1]+b[1])/2]; if(last){ cam.d=clamp(cam.d*last.d/d,2.2,19); pan(m[0]-last.m[0],m[1]-last.m[1]); } last={d,m}; } });
cv.addEventListener('wheel',e=>{ e.preventDefault(); fly=null; cam.d=clamp(cam.d*Math.exp(clamp(e.deltaY,-120,120)*(e.ctrlKey?.01:.0014)),2.2,19); },{passive:false});
cv.addEventListener('keydown',e=>{ const k={ArrowLeft:[-.08,0],ArrowRight:[.08,0],ArrowUp:[0,.06],ArrowDown:[0,-.06]}[e.key]; if(k){ fly=null; cam.az+=k[0]; cam.el=clamp(cam.el+k[1],.035,1.35); e.preventDefault(); } if(e.key==='+'||e.key==='=') cam.d=clamp(cam.d*.9,2.2,19); if(e.key==='-') cam.d=clamp(cam.d*1.1,2.2,19); });
function axes(){ const ce=Math.cos(cam.el), D=[Math.sin(cam.az)*ce,-Math.cos(cam.az)*ce,Math.sin(cam.el)], F=D.map(v=>-v), R=norm(cross(F,[0,0,1])), U=cross(R,F); return {D,F,R,U}; }
function matrices(asp){ const {D,F,R,U}=axes(), eye=add(cam.t,D,cam.d); eye[2]=Math.max(.12,eye[2]); const vt=asp>=1.41?.1965:(asp<.8?.235:.277)/asp, n=.3,f=60; const p=[1/(vt*asp),1/vt,-(f+n)/(f-n),-2*f*n/(f-n)];
  const V=[R[0],U[0],D[0],0,R[1],U[1],D[1],0,R[2],U[2],D[2],0,-dot(R,eye),-dot(U,eye),-dot(D,eye),1], M=new Float32Array(16); for(let c=0;c<4;c++){ M[c*4]=V[c*4]*p[0]; M[c*4+1]=V[c*4+1]*p[1]; M[c*4+2]=V[c*4+2]*p[2]+V[c*4+3]*p[3]; M[c*4+3]=-V[c*4+2]; }
  return {M,eye,R:R.map(v=>v*vt*asp),U:U.map(v=>v*vt),F}; }

// ---- what is going on ----
const rider={go:()=>true};   // filled in once the scene has loaded
const act={speak:-1,roots:-1,ride:-1}, LEN={roots:9.5,ride:1e9}; let now=0, hushed=1e9; const GAP=.8, LIFE=3.4;
const press=k=>{
  if(k==='speak'){ const on=act.speak<0||hushed<1e9; $('speak').classList.toggle('on',on); $('speak').setAttribute('aria-pressed',on);
    if(!on){ hushed=now; marva.stop(); return; } act.speak=now; hushed=1e9; marva.play().catch(()=>{}); if(!(cam.t[0]<-2.2&&cam.d<10)) goto(k); return; }
  if(k==='ride'&&!rider.go()) return; // she is already on her way down
  act[k]=now; goto(k); $(k).classList.add('on'); };
for(const k in act) $(k).onclick=()=>press(k);
$('whole').onclick=()=>goto('whole'); let sound=true; $('snd').onclick=e=>{ sound=!sound; e.target.textContent=sound?'Sound on':'Sound off'; e.target.setAttribute('aria-pressed',sound); marva.mute(!sound); };
let studio=0,studioTo=0,back=0,backTo=0; const choose=s=>{ studioTo=s==='white'?1:0; if(s!=='white'){ backTo=s==='sky'?1:0; if(studio>.98) back=backTo; } document.querySelectorAll('#sets button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.s===s)); };
document.querySelectorAll('#sets button').forEach(b=>b.onclick=()=>choose(b.dataset.s));

async function start(){
  const J=await (await fetch('scene.json')).json(); const png=await bytes('shapes.png',J.bytes,p=>bar.style.width=p*82+'%'); const G=decode(await unpack(png,J.rows),J); lean(G,J); comb(G,J); bar.style.width='86%';
  const small=Math.min(innerWidth,innerHeight)<600; const sunPic=new Image(); sunPic.src='light_sun.png'; await sunPic.decode(); const [envA,envB,picA,picB,wood,la,lb]=await Promise.all([tex('env_garden.png',{mips:1,wrap:1}),tex('env_sky.png',{mips:1,wrap:1}),tex('back_garden.jpg',{wrap:1}),tex('back_sky.jpg',{wrap:1}),tex('wood.jpg',{mips:1,max:small?2048:4096}),tex('light_sun.png'),tex('light_studio.png')]); bar.style.width='97%';
  const pm=prog(VS_MAIN,FS_MAIN),pf=prog(VS_FLOOR,FS_FLOOR),pb=prog(VS_BACK,FS_BACK),pl=prog(VS_LIVE,FS_LIVE),pr=prog(VS_RING,FS_RING),ps=prog(VS_LIVE,FS_SHADE);
  const main=vao([[0,G.pos,4,gl.UNSIGNED_SHORT,true],[1,G.nor,4,gl.BYTE,true],[2,G.uv,2,gl.UNSIGNED_SHORT,true],[3,G.la,4,gl.UNSIGNED_INT_2_10_10_10_REV,true],[4,G.lb,4,gl.UNSIGNED_INT_2_10_10_10_REV,true]],G.ix);
  const RECT=[-7.76,-5.04,4.56,4.2]; const FP=[],FN=[]; const quad=(a,b,c,d,n)=>{ for(const v of [a,b,c,a,c,d]){ FP.push(...v); FN.push(...n); } }; { const [x0,y0,x1,y1]=RECT,h=-.35; quad([x0,y0,0],[x1,y0,0],[x1,y1,0],[x0,y1,0],[0,0,1]); quad([x0,y0,h],[x1,y0,h],[x1,y0,0],[x0,y0,0],[0,-1,0]); quad([x1,y1,h],[x0,y1,h],[x0,y1,0],[x1,y1,0],[0,1,0]); quad([x0,y1,h],[x0,y0,h],[x0,y0,0],[x0,y1,0],[-1,0,0]); quad([x1,y0,h],[x1,y1,h],[x1,y1,0],[x1,y0,0],[1,0,0]); }
  const floor=vao([[0,new Float32Array(FP),3,gl.FLOAT,false],[1,new Float32Array(FN),3,gl.FLOAT,false]]); const empty=gl.createVertexArray();
  const bn=J.bugVerts,bp=new Float32Array(bn*3),bnn=new Float32Array(bn*3),bl=new Float32Array(bn*4); for(let i=0;i<bn;i++){ for(let k=0;k<3;k++){ bp[i*3+k]=G.bug[i*10+k]; bnn[i*3+k]=G.bug[i*10+3+k]; } for(let k=0;k<4;k++) bl[i*4+k]=G.bug[i*10+6+k]; const q=i-(bn-224); if(q>=0){ const j=q%112; bl[i*4+2]=q<112?-1:1; if(j<72){ bl[i*4]=(j/24|0); bl[i*4+1]=((j%24)/6|0)/3; } else { bl[i*4]=9; bl[i*4+1]=((j-72)/5|0)/7; } } }   // which leg or feeler, and how far along it
  const bug=vao([[0,bp,3,gl.FLOAT,false],[1,bnn,3,gl.FLOAT,false],[2,bl,4,gl.FLOAT,false]],G.bi); const mk=m=>({v:vao([[0,m.P,3,gl.FLOAT,false],[1,m.N,3,gl.FLOAT,false],[2,m.L,4,gl.FLOAT,false]],m.I),n:m.I.length}); const roots=mk(rootMesh()),core=mk(coreMesh());
  const bridge=J.parts.find(p=>p.name==='Bridge'); const I4=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
  const path=J.path; const along=t=>{ const q=clamp(t,0,1)*(path.length-1),i=Math.min(path.length-2,q|0),f=q-i,p=k=>path[clamp(k,0,path.length-1)],a=p(i-1),b=p(i),c=p(i+1),d=p(i+2); return [0,1,2].map(k=>.5*(2*b[k]+(c[k]-a[k])*f+(2*a[k]-5*b[k]+4*c[k]-d[k])*f*f+(3*b[k]-a[k]-3*c[k]+d[k])*f*f*f)); };
  // Her round trip as one line: down the slide, a loop on the soil, and up the slide again.
  { const pts=[],n=260; for(let i=0;i<=n;i++) pts.push(along(i/n)); const nDown=pts.length; const G0=J.ground; for(let i=0;i<G0.length-1;i++) for(let j=0;j<4;j++) pts.push(G0[i].map((v,k)=>mix(v,G0[i+1][k],j/4))); for(let i=nDown-1;i>=0;i--) pts.push(pts[i]);
    const D=[0]; for(let i=1;i<pts.length;i++) D.push(D[i-1]+Math.hypot(...sub(pts[i],pts[i-1]))); const END=D[D.length-1], FOOT=D[nDown-1], CLIMB=END-FOOT;
    const point=d=>{ d=clamp(d,0,END); let a=0,b=D.length-1; while(b-a>1){ const m=a+b>>1; D[m]<=d?a=m:b=m; } const f=(d-D[a])/((D[b]-D[a])||1); return pts[a].map((v,k)=>mix(v,pts[b][k],f)); };
    const soft=d=>{ const o=[0,0,0]; for(const q of [-.02,-.01,0,.01,.02]) point(d+q).forEach((v,k)=>o[k]+=v/5); return o; };
    const SPEED=.115; let clock=0, half=0;
    Object.assign(rider,{ d:0,v:0,mode:'wait',turn:0,walk:0,amp:0,spread:.1,END,FOOT,CLIMB,
      at(d){ const F=norm(sub(point(Math.min(END,d+.035)),point(Math.max(0,d-.035)))); return [soft(clamp(d,.021,END-.021)),F,norm(cross(norm(cross(F,[0,0,1])),F))]; },
      go(){ if(rider.mode==='wait'){ rider.mode='ready'; clock=0; return true; } if(rider.mode==='climb'&&rider.d>CLIMB+.05){ rider.mode='about'; half=rider.turn=0; clock=0; return true; } return false; },
      move(dt){ const R=rider; clock+=dt; let amp=0,spread=.1; const steps=q=>{ R.walk+=q/(STRIDE*RIDER/1.25); };
        if(R.mode==='ready'){ R.walk+=dt*2.6; amp=.7*clamp((.7-clock)/.2,0,1); if(clock>.8) R.mode='slide'; }
        else if(R.mode==='slide'){ spread=1; R.v=Math.min(.95,R.v+dt*(.12+.2*R.d)); R.d+=R.v*dt; if(R.d>FOOT-.03) R.mode='land'; }
        else if(R.mode==='land'){ spread=.4; amp=.6; R.v+=(SPEED-R.v)*Math.min(1,dt*9); R.d+=R.v*dt; steps(R.v*dt); if(R.v<SPEED*1.15){ R.mode='climb'; clock=0; } }
        else if(R.mode==='climb'){ const b=clock%6.5, on=clamp(b/.3,0,1)*clamp((5.7-b)/.3,0,1), uphill=R.d>CLIMB?.88:1; R.v=SPEED*uphill*on; R.d+=R.v*dt; steps(R.v*dt); amp=.15+.85*on; if(R.d>=END-.022){ R.d=END-.022; R.mode='round'; clock=0; } }
        else if(R.mode==='round'||R.mode==='about'){ const T=R.mode==='round'?3:1.5, k=clamp(clock/T,0,1), a=Math.PI*ease(k); steps(Math.abs(a-R.turn)*.036); R.turn=a; amp=1-clamp((k-.9)/.1,0,1)*.9; // on the spot, to face downhill again
          if(k>=1){ R.d=END-R.d; R.turn=0; R.v=0; if(R.mode==='round'){ R.mode='wait'; act.ride=-1; $('ride').classList.remove('on'); } else R.mode='slide'; } }
        const q=Math.min(1,dt*8); R.amp+=(amp-R.amp)*q; R.spread+=(spread-R.spread)*q; } }); }
  const basis=(p,f,u,s)=>{ u=norm(u); f=norm(sub(f,u.map(v=>v*dot(f,u)))); const l=cross(u,f); return new Float32Array([...f.map(v=>v*s),0,...l.map(v=>v*s),0,...u.map(v=>v*s),0,...p,1]); };
  const bind=(P,m)=>{ gl.useProgram(P.p); const u=P.u; if(u.uVP) gl.uniformMatrix4fv(u.uVP,false,m.M); if(u.uEye) gl.uniform3fv(u.uEye,m.eye); gl.uniform1f(u.uStudio??null,ease(studio)); gl.uniform1f(u.uBack??null,ease(back)); gl.uniform1f(u.uTime??null,now); if(u.uEnvA){ gl.uniform1i(u.uEnvA,0); gl.uniform1i(u.uEnvB,1); } return u; };
  [envA,envB,picA,picB,wood,la,lb].forEach((t,i)=>{ gl.activeTexture(gl.TEXTURE0+i); gl.bindTexture(gl.TEXTURE_2D,t); });
  gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  let res=Math.min(devicePixelRatio||1,2), slow=0, prev=0, first=true;
  const PINK=[.96,.27,.47], RIDER=.8, STRIDE=.065;   // the one on the slide is about 8 mm long, life size
   let wander=4.4, walked=0, lastNow=0;
  const sun=(()=>{ try{ const c=document.createElement('canvas'); c.width=320; c.height=240; const g=c.getContext('2d'); g.drawImage(sunPic,0,0,320,240); return g.getImageData(0,0,320,240).data; }catch(e){ return null; } })();
  const sunAt=(x,y)=>{ if(!sun) return 1; const i=(clamp((RECT[3]-y)/(RECT[3]-RECT[1])*240|0,0,239)*320+clamp((x-RECT[0])/(RECT[2]-RECT[0])*320|0,0,319))*4, v=(sun[i+1]/255)**2*J.floorMax; return ease(clamp((v-.7)/.8,0,1)); };   // is this spot of the table in the sun?
  function frame(ms){
    const dt=Math.min(.1,(ms-prev)/1000); prev=ms; if(document.hidden){ requestAnimationFrame(frame); return; } now+=dt;
    if(dt>.045) slow++; else slow=Math.max(0,slow-.5); if(slow>25&&res>1){ res=Math.max(1,res*.8); slow=0; }
    if(fly){ const t=clamp((performance.now()-fly.s)/fly.ms,0,1),e=ease(t); let da=(fly.b.az-fly.a.az)%6.28318; if(da>3.1416) da-=6.28318; if(da<-3.1416) da+=6.28318; cam.az=fly.a.az+da*e; cam.el=mix(fly.a.el,fly.b.el,e); cam.d=mix(fly.a.d,fly.b.d,e); cam.t=fly.a.t.map((v,i)=>mix(v,fly.b.t[i],e)); if(t>=1) fly=null; }
    const go=(a,b,s)=>a<b?Math.min(b,a+s):Math.max(b,a-s); studio=go(studio,studioTo,dt/.7); back=go(back,backTo,dt/.7);
    draw(); requestAnimationFrame(frame); if(first){ first=false; $('load').classList.add('done'); }
  }
  function ring(u,c,x,y,r,w,a,col,blob){ gl.uniform3fv(u.uC,c); gl.uniform3fv(u.uX,x); gl.uniform3fv(u.uY,y); gl.uniform1f(u.uR,r); gl.uniform1f(u.uW,w); gl.uniform1f(u.uA,a); gl.uniform3fv(u.uCol,col); gl.uniform1i(u.uBlob,blob?1:0); gl.drawArrays(gl.TRIANGLE_STRIP,0,4); }
  function draw(){
    const W=Math.round(innerWidth*res),H=Math.round(innerHeight*res); if(cv.width!==W||cv.height!==H){ cv.width=W; cv.height=H; } gl.viewport(0,0,W,H); const m=matrices(W/H); let u;
    const t={}; for(const k in act){ t[k]=act[k]<0?-1:now-act[k]; if(k==='speak'?hushed<1e9&&now>hushed+LIFE:t[k]>LEN[k]){ act[k]=-1; t[k]=-1; $(k).classList.remove('on'); } }
    gl.clear(gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    // floor
    u=bind(pf,m); gl.uniform1i(u.uWood,4); gl.uniform1i(u.uLA,5); gl.uniform1i(u.uLB,6); gl.uniform4fv(u.uRect,RECT); gl.uniform1f(u.uFM,J.floorMax); gl.bindVertexArray(floor); gl.drawArrays(gl.TRIANGLES,0,30);
    // shapes
    const see=t.roots<0?1:1-.74*ease(clamp(t.roots/.9,0,1))*ease(clamp((LEN.roots-t.roots)/1.1,0,1));
    u=bind(pm,m); gl.uniform3fv(u.uLo,J.lo); gl.uniform1f(u.uSize,J.size); gl.uniform1f(u.uLM,J.lightMax); gl.uniform1f(u.uWind,calm?0:1); gl.uniform1f(u.uAlpha,1); gl.bindVertexArray(main);
    for(const p of J.parts){ if(p===bridge&&see<1) continue; gl.uniform1i(u.uMat,p.mat); gl.drawElements(gl.TRIANGLES,p.count,gl.UNSIGNED_INT,p.start*4); }
    // ladybirds
    const bugs=[], S=ease(studio)>.5?[-.230,-.538,.811]:[-.497,-.552,.669], step=calm?0:Math.max(0,now-lastNow); lastNow=now;
    { // the one on the table walks a loop, and stops now and then to feel around
      const beat=now%11, go=clamp((beat-1.6)/.5,0,1)*clamp((10.6-beat)/.5,0,1), at=a=>[-1.75+.62*Math.cos(a),-1.32+.24*Math.sin(a)+.05*Math.sin(3*a),0];
      const speed=Math.hypot(...sub(at(wander+.01),at(wander)))/.01, was=at(wander); wander+=step*go*.15/speed; const p=at(wander); walked+=Math.hypot(...sub(p,was)); const f=sub(at(wander+.02),at(wander-.02)), c=walked/STRIDE*6.2832;
      bugs.push({size:1.25,m:basis([p[0],p[1],.0012*go*Math.abs(Math.sin(c))],f,[.035*go*Math.sin(c),0,1],1.25),p,up:[0,0,1],f:norm(f),lit:sunAt(p[0],p[1]),walk:walked/STRIDE,amp:.25+.75*go,spread:0}); }
    for(let left=step;left>0;left-=.02) rider.move(Math.min(left,.02));
    { const R=rider, [p,F0,up0]=R.at(R.d), c=Math.cos(R.turn), n=Math.sin(R.turn), l=cross(up0,F0), F=F0.map((v,i)=>v*c+l[i]*n), out=norm([p[0],p[1],0]), up=norm(add(up0,out,-.16*clamp(R.v/.8,0,1)));
      bugs.push({size:RIDER,m:basis(p,F,up,RIDER),p,up,f:F,lit:.7,walk:R.walk,amp:R.amp,spread:R.spread}); }
    const legs=(u,b)=>{ gl.uniformMatrix4fv(u.uM,false,b.m); gl.uniform1f(u.uWalk,b.walk); gl.uniform1f(u.uAmp,b.amp); gl.uniform1f(u.uSpread,b.spread); gl.uniform1i(u.uKind,0); };
    u=bind(pl,m); gl.uniform1i(u.uKind,0); gl.bindVertexArray(bug); for(const b of bugs){ legs(u,b); gl.uniform1f(u.uLit,b.lit); gl.drawElements(gl.TRIANGLES,G.bi.length,gl.UNSIGNED_SHORT,0); }
    if(see<1){ gl.uniformMatrix4fv(u.uM,false,I4); gl.uniform1f(u.uLit,.5); gl.uniform1i(u.uKind,2); gl.bindVertexArray(core.v); gl.drawElements(gl.TRIANGLES,core.n,gl.UNSIGNED_INT,0); gl.uniform1i(u.uKind,1); gl.uniform1f(u.uGrow,clamp((t.roots-.8)/5.6,0,1)*1.05); gl.bindVertexArray(roots.v); gl.drawElements(gl.TRIANGLES,roots.n,gl.UNSIGNED_INT,0); }
    // background
    u=bind(pb,m); gl.uniform1i(u.uPicA,2); gl.uniform1i(u.uPicB,3); gl.uniform3fv(u.uR,m.R); gl.uniform3fv(u.uU,m.U); gl.uniform3fv(u.uF,m.F); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES,0,3);
    // see-through things: first the ladybirds' shadows, each spot darkened once
    gl.enable(gl.BLEND); gl.depthMask(false); u=bind(ps,m); gl.enable(gl.STENCIL_TEST); gl.stencilOp(gl.KEEP,gl.KEEP,gl.INCR); gl.bindVertexArray(bug); bugs.forEach((b,i)=>{ gl.stencilFunc(gl.EQUAL,0,255); let L=S; const d=dot(L,b.up); if(d<.6) L=norm(add(L,b.up,.75-d)); legs(u,b);
      gl.uniform3fv(u.uFlatN,b.up); gl.uniform3fv(u.uFlatS,L); gl.uniform3fv(u.uFlatP,add(b.p,b.up,.0025)); gl.uniform1f(u.uDark,mix((i?.42:.6)*b.lit,.34,ease(studio))); gl.drawElements(gl.TRIANGLES,G.bi.length,gl.UNSIGNED_SHORT,0); }); gl.disable(gl.STENCIL_TEST);
    u=bind(pr,m); gl.bindVertexArray(empty); const X=[1,0,0],Y=[0,1,0];
    for(const b of bugs) ring(u,add(b.p,b.up,.0018),b.f,norm(cross(b.up,b.f)),b.size*.08,0,.85,[.05,.025,.012],true);
    if(t.speak>=0){ const i0=Math.max(0,Math.ceil((t.speak-.15-LIFE)/GAP)), i1=Math.floor((Math.min(now,hushed)-act.speak-.15)/GAP); for(let i=i0;i<=i1;i++){ const s=(t.speak-.15-i*GAP)/LIFE; if(s>0&&s<1){ const r=mix(.28,1.65,1-(1-s)**1.6); ring(u,[-4.07,0,.004],X,Y,r,.016/r+.004,Math.min(1,s*8)*(1-s)**1.1*.95,PINK); } }
      const tilt=.1396,cx=[Math.cos(tilt),0,-Math.sin(tilt)],up=[Math.sin(tilt),0,Math.cos(tilt)]; for(let i=i0;i<=i1;i++){ const s=(t.speak-.1-i*GAP)/3.2; if(s>0&&s<1){ ring(u,add([-2.5,-.32,1.853],up,.03+s*.95),cx,Y,mix(.19,.52,s),.03,Math.min(1,s*7)*(1-s)**1.2*.95,PINK); } } }
    if(see<1){ gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); u=bind(pm,m); gl.uniform3fv(u.uLo,J.lo); gl.uniform1f(u.uSize,J.size); gl.uniform1f(u.uLM,J.lightMax); gl.uniform1f(u.uAlpha,see); gl.uniform1i(u.uMat,2); gl.bindVertexArray(main); gl.drawElements(gl.TRIANGLES,bridge.count,gl.UNSIGNED_INT,bridge.start*4); gl.disable(gl.CULL_FACE); }
    gl.depthMask(true); gl.depthFunc(gl.LESS);
  }
  self.scene={get bug(){ return wander; },rider,cam,act,press,choose,goto,VIEW,step(t){ now+=t; },shot(o={}){ Object.assign(cam,o); fly=null; studio=studioTo; back=backTo; draw(); }};
  requestAnimationFrame(t=>{ prev=t; frame(t); });
}
if(!gl) fail('This page needs WebGL 2, which this browser has turned off.'); else if(!self.DecompressionStream) fail('Please update your browser to open this scene.'); else start().catch(e=>{ console.error(e); fail('The scene could not load. Please reload the page.'); });
}
