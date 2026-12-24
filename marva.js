// The evolving plant score from Marva (github.com/lukori/marva), with its default settings:
// soil moisture 64%, conductivity 50%, warmth 68, density 38, space 74, motion 26, volume 65.
const marva=(()=>{
const rand=Math.random, set={soil:.64,conductivity:.5,Warmth:.68,Density:.38,Space:.74,Motion:.26,vol:.65}, range=k=>set[k];
let ctx,bus,shelf,presence,filter,wet,master,lfo,depth,playing=false,muted=false,next=0,chord=0,degree=0,moist=64.2,noise=0;
function tone(n,amp,attack,duration,pan){
  const t=ctx.currentTime,g=ctx.createGain(),p=ctx.createStereoPanner();
  p.pan.value=pan; g.connect(p).connect(bus);
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(amp,t+attack); g.gain.exponentialRampToValueAtTime(.0001,t+duration);
  for(const offset of [-5,5]){ const o=ctx.createOscillator();
    o.frequency.value=130.81*2**(n/12); o.detune.value=offset+rand()*4-2; depth.connect(o.detune); o.connect(g); o.start(); o.stop(t+duration); o.onended=()=>{ depth.disconnect(o.detune); o.disconnect(); }; }
}
function start(){
  ctx=new AudioContext(); bus=ctx.createGain(); filter=ctx.createBiquadFilter(); wet=ctx.createGain(); master=ctx.createGain();
  const rev=ctx.createConvolver(),len=ctx.sampleRate*6,buf=ctx.createBuffer(2,len,ctx.sampleRate);
  for(let j=0;j<2;j++){ const d=buf.getChannelData(j); for(let i=0;i<len;i++) d[i]=(rand()*2-1)*(1-i/len)**3; }
  shelf=ctx.createBiquadFilter(); shelf.type='highshelf'; shelf.frequency.value=310;
  presence=ctx.createBiquadFilter(); presence.type='peaking'; presence.frequency.value=460; presence.Q.value=1.1;
  rev.buffer=buf; bus.connect(shelf).connect(presence).connect(filter).connect(master); filter.connect(rev).connect(wet).connect(master); master.connect(ctx.destination);
  lfo=ctx.createOscillator(); depth=ctx.createGain(); lfo.connect(depth); lfo.start(); master.gain.value=0;
  tone(0,.105,.45,32,0); tone(7,.042,1,18,.2); tone(24,.021,1.4,12,-.4);
}
function schedule(){
  if(!playing) return;
  const t=ctx.currentTime,m=moist/100,delta=.75*range('soil')+.25*m-.64;
  shelf.gain.setTargetAtTime(18*delta,t,.24); presence.gain.setTargetAtTime((range('conductivity')-.5)*7,t,.32);
  for(const [param,v] of [[master.gain,muted?0:range('vol')],[filter.frequency,(600+(1-range('Warmth'))*1300)*2**(2.5*delta)],[wet.gain,range('Space')*2.4*(1+.85*delta)],[depth.gain,range('Motion')*12],[lfo.frequency,.07+range('Motion')*.36]]) param.setTargetAtTime(v,t,.08);
  if(t>=chord){ degree=(degree+1+Math.floor(rand()*3))%4; const notes=[[0,7,16],[0,4,11],[0,9,17],[0,7,14]][degree];
    notes.forEach((n,i)=>tone(n,[.09,.064,.04][i],chord?7+i:2+i,32+i*2,(i-1)*.28)); chord=t+13+rand()*4; }
  if(t>=next){ const scale=[[12,16,19,23,26],[11,16,19,24,28],[12,17,21,24,28],[9,14,19,24,26]][degree];
    tone(scale[Math.floor(rand()*5)]+(rand()<m**3*.59?12:0),.016+rand()*.018,.6+rand()*2,9+rand()*9,rand()*1.6-.8);
    next=t+(.9+rand()*1.5)/((.467+range('Density')*1.4)*2**(1.9*delta)); }
}
setInterval(schedule,120);
setInterval(()=>{ noise=noise*.92+(rand()-.5)*.54; moist=Math.max(0,Math.min(100,moist+(range('soil')*100-moist)*.23+noise*.21)); },250);
return {
  async play(){ if(!ctx) start(); playing=true; await ctx.resume(); schedule(); },
  stop(){ if(!ctx) return; playing=false; master.gain.setTargetAtTime(0,ctx.currentTime,.35); setTimeout(()=>{ if(!playing) ctx.suspend(); },1800); },
  mute(v){ muted=v; schedule(); },
  get state(){ return {playing,muted,ctx:ctx&&ctx.state,gain:master&&master.gain.value,time:ctx&&ctx.currentTime}; }
};
})();
