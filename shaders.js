// All drawing code for the scene. Light was calculated in Blender and is stored per point (vLa sun, vLb studio).
const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec3 uEye; uniform float uStudio, uTime; uniform sampler2D uEnvA, uEnvB; uniform float uBack;
const vec3 S1 = vec3(-.497,-.552,.669), S2 = vec3(-.230,-.538,.811);
vec3 lin(vec3 c){ return mix(c/12.92, pow((c+.055)/1.055, vec3(2.4)), step(.04045,c)); }
vec3 srgb(vec3 c){ c=clamp(c,0.,1.); return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-.055, step(.0031308,c)); }
vec3 hex(int h){ return lin(vec3(float((h>>16)&255),float((h>>8)&255),float(h&255))/255.); }
// Blender's AgX view with its Punchy look
vec3 view(vec3 c){
  c *= exp2(mix(EXP_SUN, EXP_STUDIO, uStudio));
  c = mat3(.6274,.0691,.0164,.3293,.9195,.0880,.0433,.0113,.8956)*c;
  c = mat3(.856627153315983,.137318972929847,.11189821299995,.0951212405381588,.761241990602591,.0767994186031903,.0482516061458583,.101439036467562,.811302368396859)*c;
  c = clamp((log2(max(c,1e-10))+12.47393)/16.500009,0.,1.);
  vec3 a=c*c,b=a*a; c = 15.5*b*a-40.14*b*c+31.96*b-6.868*a*c+.4298*a+.1191*c-.00232;
  c = pow(max(c,0.),vec3(LOOK_POW)); c = mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,LOOK_SAT);
  c = mat3(1.1271005818144368,-.1413297634984383,-.14132976349843826,-.11060664309660323,1.157823702216272,-.11060664309660294,-.016493938717834573,-.016493938717834257,1.2519364065950405)*c;
  c = pow(max(c,0.),vec3(2.2));
  c = mat3(1.6605,-.1246,-.0182,-.5876,1.1329,-.1006,-.0728,-.0083,1.1187)*c;
  return srgb(c);
}
float hash(vec3 p){ p=fract(p*.3183099+vec3(.71,.113,.419)); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ return noise(p)*.5+noise(p*2.03+7.)*.27+noise(p*4.1+3.)*.15+noise(p*8.3)*.08; }
vec3 ramp(float x,float a,float b,float c,int A,int B,int C){ return x<b? mix(hex(A),hex(B),clamp((x-a)/(b-a),0.,1.)) : mix(hex(B),hex(C),clamp((x-b)/(c-b),0.,1.)); }
vec2 eq(vec3 d){ return vec2(.5+atan(d.x,d.y)/6.2831853, .5-asin(clamp(d.z,-1.,1.))/3.14159265); }
vec3 env(vec3 d,float r){
  vec3 q; float l=r*7.;
  if(uStudio<.99){ vec3 e=mix(textureLod(uEnvA,eq(d),l).rgb,textureLod(uEnvB,eq(d),l).rgb,uBack); e=e*e*6.; q=mix(vec3(.33,.2,.11),e,smoothstep(-.12-r*.3,.06+r*.3,d.z)); }
  vec3 s=vec3(.72)+vec3(9.)*smoothstep(.905-r*.35,.95+r*.03,dot(d,S2))*(1.-r)*(1.-r*.6);
  return mix(q,s,uStudio);
}
vec3 spec(vec3 N,vec3 V,float rough,float f0,float occ,float sun){
  vec3 R=reflect(-V,N); float nv=max(dot(N,V),.001); float F=f0+(max(1.-rough,f0)-f0)*pow(1.-nv,5.);
  vec3 c=env(R,rough)*F*occ; vec3 H=normalize(V+S1); float a=rough*rough+.004,nh=max(dot(N,H),0.),d=nh*nh*(a*a-1.)+1.; float nl=max(dot(N,S1),0.);
  c+=(1.-uStudio)*SUN*min(a*a/(3.14159*d*d),40.)*.25*(f0+(1.-f0)*pow(1.-max(dot(V,H),0.),5.))/max(.25,nl+nv)*nl*sun*2.;
  return c;
}
vec3 bump(vec3 N,float h,float k,vec3 P){ vec3 x=dFdx(P),y=dFdy(P); vec3 r1=cross(y,N),r2=cross(N,x); float d=dot(x,r1); vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(d)*N-k*g+1e-12); }
`;
const VS_MAIN = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec4 aP; layout(location=1) in vec4 aN; layout(location=2) in vec2 aU; layout(location=3) in vec4 aA; layout(location=4) in vec4 aB;
uniform mat4 uVP; uniform vec3 uLo; uniform float uSize,uTime,uWind,uLM; uniform int uMat;
out vec3 vP,vN,vLa,vLb; out vec2 vU; out float vT;
vec3 sway(vec3 p){ float big=step(-1.,p.x); float h=max(0.,p.z-mix(1.3,2.3,big))*uWind; float a=.011*h*h*(big>.5?1.:1.8);
  return vec3(a*(sin(uTime*.9+p.x*1.4)+.5*sin(uTime*1.7+p.y*2.1+p.x)), a*.7*cos(uTime*.8+p.x*1.8+p.y), a*.4*sin(uTime*1.3+p.x*2.+p.y*1.6)); }
void main(){ vec3 p=uLo+aP.xyz*uSize; vP=p; if(uMat>=7&&uMat<=11) p+=sway(p); vN=aN.xyz; vT=aN.w; vU=aU*2.-1.; vLa=aA.rgb*aA.rgb*uLM; vLb=aB.rgb*aB.rgb*uLM; gl_Position=uVP*vec4(p,1.); }`;
const FS_MAIN = COMMON + `
in vec3 vP,vN,vLa,vLb; in vec2 vU; in float vT; uniform int uMat; uniform float uAlpha; out vec4 o;
void main(){
  vec3 V=normalize(uEye-vP), N=normalize(vN), P=vP, L=mix(vLa,vLb,uStudio), a; float r=.4,f0=.04; vec3 G=N;
  if((uMat==8||uMat==10)&&dot(N,V)<0.) N=-N;
  G=N; vec3 S=normalize(mix(S1,S2,uStudio)); float dist=length(uEye-vP), fine=1.-smoothstep(9.,26.,dist);
  if(uMat==1){a=hex(0xffc200);r=.34;f0=.045;} else if(uMat==2){a=hex(0x0068c4);r=.33;f0=.05;} else if(uMat==3){a=hex(0xee3f74);r=.36;f0=.05;}
  else if(uMat==4||uMat==5){ float n=fbm(P*(uMat==4?1.5:1.7)+4.); n=(n-.5)*1.35+.5; a=uMat==4?ramp(n,.28,.52,.76,0xcdb594,0xdcc7a8,0xe8d7bd):ramp(n,.28,.52,.76,0x9a4f30,0xb2623f,0xc98560);
    float g=noise(P*48.)+.5*noise(P*97.); N=bump(N,g,.0026*fine,P); r=.82; f0=.03; }
  else if(uMat==6){ a=ramp(vT,0.,.6,1.,0x1f130c,0x3a2416,0x5c4029); a*=.8+.4*noise(P*60.); r=.95; f0=.02; }
  else if(uMat==7){ float n=fbm(P*vec3(9.,9.,22.)); a=ramp((n-.5)*1.5+.5,.3,.55,.78,0x5b4128,0x8a6a47,0xa98e66); N=bump(N,n,.02,P); r=.8; f0=.03; }
  else if(uMat==8){ float n=fbm(P*3.); a=mix(mix(hex(0x1f5a12),hex(0x3f8a1c),smoothstep(.3,.7,n)),hex(0x8fbf3a),vT);
    float u=abs(vU.x), w=fwidth(vU.x)+1e-4, k=vU.y-u*.16, m=abs(mod(k,.09)-.045), wk=fwidth(k)+1e-4; float side=smoothstep(.045-.010-wk,.045-.001,m)*.55*(1.-smoothstep(.03,.09,wk)); float v=max(1.-smoothstep(0.,.085+w,u),side);
    a=mix(a,hex(0xa9cc62),v*.42); a*=vec3(1.224,1.288,.904); N=bump(N,v,.006*fine,P); r=.38; f0=.04; }
  else if(uMat==9){ a=hex(0x86a848); r=.45; }
  else if(uMat==10){ float n=noise(P*5.); a=mix(mix(hex(0x3a7a1e),hex(0x7aae3c),n),hex(0xcf8428),vT)*vec3(1.224,1.288,.904); r=.42; }
  else { a=hex(0x4a3520); r=.5; }
  float lum=dot(L,vec3(.3,.5,.2)), rel=clamp(1.+.95*(dot(N,S)-dot(G,S)),.35,1.8);
  float full=mix(LIT*max(dot(G,S1),0.)+AMB,1.1,uStudio); float occ=clamp(lum/mix(AMB*1.1,.62,uStudio),0.,1.); float sun=smoothstep(.45,.85,lum/full);
  vec3 c=a*L*rel+spec(N,V,r,f0,occ,sun);
  o=vec4(view(c),uAlpha);
  if(uMat==1){ // the film look washes yellow out, so the slide picks its yellow by how lit it is: shade, body, bright
    float s=dot(view(vec3(.42)*L*rel),vec3(.3,.6,.1)); vec3 y=s<.55?mix(vec3(.42,.24,0.),vec3(.93,.68,0.),smoothstep(.12,.55,s)):mix(vec3(.93,.68,0.),vec3(1.,.85,.06),smoothstep(.55,.9,s));
    o.rgb=1.-(1.-y)*(1.-.7*view(spec(N,V,.22,f0,occ,sun))); }
  if(uAlpha<1.){ float e=pow(1.-max(dot(G,V),0.),2.2); o.a=mix(uAlpha,1.,e*.75*(1.-uAlpha)); }
}`;
const VS_FLOOR = `#version 300 es
precision highp float; precision highp int; layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; uniform mat4 uVP; out vec3 vP,vN; void main(){ vP=aP; vN=aN; gl_Position=uVP*vec4(aP,1.); }`;
const FS_FLOOR = COMMON + `
const float WHITE_SHADOW = .65;   // strength of the shadows on the white surface: 1 as Blender made them, 0 none
in vec3 vP,vN; uniform sampler2D uWood,uLA,uLB; uniform vec4 uRect; uniform float uFM; out vec4 o;
void main(){ vec2 q=(vP.xy-uRect.xy)/(uRect.zw-uRect.xy); vec3 V=normalize(uEye-vP); bool top=vN.z>.5;
  vec3 w=lin(texture(uWood,vec2(q.x,1.-q.y)).rgb); vec3 l=texture(uLA,vec2(q.x,1.-q.y)).rgb; l=l*l*uFM; if(!top) l=vec3(.9,.85,.75)*(vN.y<-.5?1.:.45);
  float g=dot(w,vec3(.33)), gap=smoothstep(.004,.03,g); w=max(w,vec3(.018,.011,.006));  vec3 N=vN; float lum=dot(l,vec3(.3,.5,.2)); float sun=smoothstep(.45,.85,lum/(LIT*.669+AMB));
  vec3 c=w*l+(top?spec(N,V,mix(.62,.46,smoothstep(.05,.3,g)),.04,clamp(lum/(AMB*1.1),0.,1.),sun)*gap:vec3(0));
  vec3 t=view(c); float s=texture(uLB,vec2(q.x,1.-q.y)).r; s*=s; vec2 e=min(q,1.-q)*vec2(12.3,9.2); float ed=smoothstep(0.,1.3,min(e.x,e.y)); s=mix(1.,pow(s,.8),ed*WHITE_SHADOW);
  if(top) o=vec4(mix(t,vec3(s),uStudio),1.); else { if(uStudio>.5) discard; o=vec4(t,1.); } }`;
const VS_BACK = `#version 300 es
precision highp float; precision highp int; out vec2 vQ; void main(){ vQ=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.; gl_Position=vec4(vQ,.99999,1.); }`;
const FS_BACK = COMMON + `
in vec2 vQ; uniform sampler2D uPicA,uPicB; uniform vec3 uR,uU,uF; out vec4 o;
vec3 cubic(sampler2D t,vec2 uv){ vec2 s=vec2(textureSize(t,0)); uv=uv*s-.5; vec2 f=fract(uv); uv-=f; vec2 f2=f*f,f3=f2*f; vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f2+3.*f3)/6.,w3=f3/6.,w2=1.-w0-w1-w3; vec2 g0=w0+w1,g1=w2+w3,h0=w1/g0-.5,h1=w3/g1+1.5;
  return (textureLod(t,(uv+vec2(h0.x,h0.y))/s,0.).rgb*g0.x+textureLod(t,(uv+vec2(h1.x,h0.y))/s,0.).rgb*g1.x)*g0.y+(textureLod(t,(uv+vec2(h0.x,h1.y))/s,0.).rgb*g0.x+textureLod(t,(uv+vec2(h1.x,h1.y))/s,0.).rgb*g1.x)*g1.y; }
void main(){ vec2 e=eq(normalize(uF+vQ.x*uR+vQ.y*uU)); vec3 c=vec3(1); if(uStudio<1.) c=mix(uBack<1.?cubic(uPicA,e):c, uBack>0.?cubic(uPicB,e):c, uBack);
  o=vec4(mix(c,vec3(1),uStudio),1.); }`;
// ladybirds, roots and the soil in the bridge: lit simply, as they move
const VS_LIVE = `#version 300 es
precision highp float; precision highp int; layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aL; uniform mat4 uVP,uM; uniform int uKind; uniform float uWalk,uAmp,uSpread,uTime; uniform vec3 uFlatN,uFlatS,uFlatP; out vec3 vP,vN; out vec4 vL;
void main(){ vec3 q=aP;
  if(uKind==0&&aL.w>.5&&aL.w<1.5&&aL.z!=0.){ float w=aL.y, side=aL.z;
    if(aL.x<5.){ // legs step three at a time: a foot stays put while the body moves on, then swings forward
      float c=fract(uWalk+.5*mod(aL.x+step(0.,side),2.)), fwd=c<.5?1.-4.*c:-3.+4.*c, up=c<.5?0.:sin((c-.5)*6.2832);
      q.x+=.013*fwd*w*uAmp+(1.-aL.x)*.010*w*uSpread; q.z+=.011*up*sin(w*2.2)*uAmp; q.y+=side*.012*w*uSpread; }
    else { q.y+=side*.005*w*w*sin(uTime*3.1+side*1.3); q.z+=.006*w*w*sin(uTime*4.3+side*2.); } }
  vec4 p=uM*vec4(q,1.); if(dot(uFlatN,uFlatN)>0.) p.xyz-=uFlatS*(dot(p.xyz-uFlatP,uFlatN)/dot(uFlatS,uFlatN)); vP=p.xyz; vN=mat3(uM)*aN; vL=aL; gl_Position=uVP*p; }`;
const FS_LIVE = COMMON + `
in vec3 vP,vN; in vec4 vL; uniform int uKind; uniform float uGrow,uLit; out vec4 o;
void main(){ vec3 N=normalize(vN),V=normalize(uEye-vP),a; float r=.25,f0=.05;
  if(uKind==0){ int k=int(vL.w+.5); if(k==0){ a=hex(0xc4160a); r=.18; f0=.08; vec3 l=vL.xyz; float d=9.; vec3 q[7]=vec3[7](vec3(.62,0,.8),vec3(.25,.55,.75),vec3(.25,-.55,.75),vec3(-.25,.42,.85),vec3(-.25,-.42,.85),vec3(-.65,.3,.6),vec3(-.65,-.3,.6)); for(int i=0;i<7;i++) d=min(d,distance(l,q[i])); float w=fwidth(d); float s=max(1.-smoothstep(.2-w,.2+w,d),1.-smoothstep(.012,.022+fwidth(l.y),abs(l.y))); a=mix(a,vec3(.006),s); } else a=k==1?vec3(.004):hex(0xeeeae0); }
  else if(uKind==1){ if(vL.x>uGrow) discard; a=mix(hex(0xf6ecd2),hex(0xe6f0bf),vL.y); r=.6; f0=.03; }
  else { a=mix(hex(0x24160d),hex(0x4a3020),noise(vP*22.)); a*=.7+.6*noise(vP*55.); r=.95; f0=.01; }
  float sun=max(dot(N,S1),0.)*uLit; vec3 l=mix(vec3(LIT)*vec3(1.08,1.,.86)*sun+vec3(.86,1.,1.25)*AMB*(.55+.45*N.z), vec3(.62+.75*max(dot(N,S2),0.)),uStudio); if(uKind==1) l=l*.6+.55;
  o=vec4(view(a*l+spec(N,V,r,f0,.8,uLit)),1.); }`;
const FS_SHADE = `#version 300 es
precision highp float; precision highp int; uniform float uDark; out vec4 o; void main(){ o=vec4(.045,.022,.012,uDark); }`;
const VS_RING = `#version 300 es
precision highp float; precision highp int; uniform mat4 uVP; uniform vec3 uC,uX,uY; uniform float uR; out vec2 vQ; void main(){ vQ=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; gl_Position=uVP*vec4(uC+(uX*vQ.x+uY*vQ.y)*uR,1.); }`;
const FS_RING = `#version 300 es
precision highp float; precision highp int; in vec2 vQ; uniform float uW,uA; uniform vec3 uCol; uniform int uBlob; out vec4 o;
void main(){ float d=length(vQ); if(uBlob==1){ o=vec4(uCol,uA*pow(max(0.,1.-d),1.4)); return; } float w=fwidth(d); float a=smoothstep(uW+w,uW*.35,abs(d-(1.-uW*1.6))); a+=.18*smoothstep(1.-uW*9.,1.-uW*2.,d)*step(d,1.-uW*1.6); o=vec4(uCol,uA*min(a,1.)); }`;
