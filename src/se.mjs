import {assetUrl} from './asset-url.mjs';
import {cues,cueFor,makeSynthetic} from './se-cues.mjs?v=district-victory-20261216';
const key='rush-quarter.phase4.se.v1', cap=6, queueCap=8, queueAge=.28;
const volume100=v=>Math.min(100,Math.max(0,Math.round(v)));
export function attachSe({slider,value,getOutput,qa=false,muted=false}){
  let volume=50;
  try{const saved=localStorage.getItem(key);if(saved!==null&&Number.isFinite(Number(saved)))volume=volume100(Number(saved));}catch{}
  let graph, bus, loop, cursor=0, assetsStarted=false, probe, samples, highWater=0, dropped=0;
  const bytes=new Map(), pcm=new Map(), synth=new Map(), voices=new Set(), last=new Map(), history=[], pending=[];
  for(const [name,c] of Object.entries(cues))if(c.file||c.asset){
    bytes.set(name,fetch(assetUrl(c.asset??('./assets/se/'+c.file)))
      .then(r=>r.ok?r.arrayBuffer():null).catch(()=>null));
  }
  function apply(){
    slider.value=String(volume);value.textContent=volume+'%';
    if(bus)bus.gain.setTargetAtTime(muted?0:volume/100*.72,graph.ctx.currentTime,.012);
    if(volume===0)stopAll();
  }
  slider.addEventListener('input',()=>{
    volume=volume100(Number(slider.value));apply();
    try{localStorage.setItem(key,String(volume));}catch{}
  });
  apply();
  function preprocess(buffer,c){
    const channels=buffer.numberOfChannels,n=buffer.length;
    // Short impacts: attenuate long tails, not the original file.
    const keep=Math.min(n,Math.ceil(buffer.sampleRate*(c.priority>=6?.63:.44)));
    const prepared=graph.ctx.createBuffer(1,keep,buffer.sampleRate), samples=prepared.getChannelData(0);
    for(let k=0;k<channels;k++){
      const a=buffer.getChannelData(k);
      for(let i=0;i<keep;i++)samples[i]+=a[i]/channels;
    }
    let peak=0;for(const v of samples)peak=Math.max(peak,Math.abs(v));
    const scale=peak>.0001?.85/peak:1;
    const fade=Math.max(1,Math.min(Math.ceil(buffer.sampleRate*.024),Math.floor(keep*.15)));
    for(let i=0;i<keep;i++)samples[i]*=scale*Math.min(1,(keep-1-i)/fade,(i+1)/(fade*.18));
    return prepared;
  }
  function unlock(e){
    if(!e.isTrusted||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.type==='pointerdown'&&e.pointerType!=='mouse')return;
    if(e.type==='keyup'&&e.key!=='Enter'&&e.key!==' ')return;
    if(e.type.startsWith('pointer')&&e.button!==0)return;
    if(e.type==='keydown'&&['Escape','F2','Tab','Shift','Alt','Control','Meta'].includes(e.key))return;
    try{
      graph??=getOutput();if(!graph)return;
      const {ctx,input,limiter}=graph;
      if(ctx.state!=='running')ctx.resume().catch(()=>{});
      if(!bus){
        bus=ctx.createGain();bus.gain.value=muted?0:volume/100*.72;bus.connect(input);
        if(qa){probe=ctx.createAnalyser();probe.fftSize=1024;limiter.connect(probe);samples=new Float32Array(probe.fftSize);}
      }
      if(!assetsStarted){
        assetsStarted=true;
        for(const [name,p] of bytes)p.then(buf=>buf?ctx.decodeAudioData(buf):null)
          .then(b=>{if(b)pcm.set(name,cues[name].full?b:preprocess(b,cues[name]));}).catch(()=>{});
      }
    }catch{} // The game remains playable without audio.
  }
  for(const type of ['pointerdown','pointerup','keydown','keyup','click'])
    document.addEventListener(type,unlock,{capture:true,passive:true});
  function unplug(v){
    voices.delete(v);if(loop===v)loop=null;
    try{v.source.disconnect();v.gain.disconnect();}catch{}
  }
  function cut(v,fade=0){
    if(!v)return;
    try{
      const t=graph.ctx.currentTime;
      if(fade){
        v.gain.gain.cancelScheduledValues(t);
        v.gain.gain.setTargetAtTime(0,t,fade/5);v.source.stop(t+fade);
      }else{v.source.stop(t);unplug(v);}
    }catch{unplug(v);}
  }
  function stopBeam(){
    if(loop){const v=loop;loop=null;cut(v,.036);}
  }
  function stopAll(){
    pending.length=0;loop=null;for(const v of voices)cut(v);
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAll();});
  addEventListener('pagehide',stopAll);
  function play(name,remaining=0,level=1,when){
    const c=cues[name];if(muted||!c||!bus||graph.ctx.state!=='running'||document.hidden||volume===0)return;
    if(c.sampleOnly&&!pcm.has(name))return;
    const {ctx}=graph,now=ctx.currentTime,looped=name==='beamLoop'||name==='superBeamLoop';
    if(now-(last.get(name)??-Infinity)<c.gap||[...voices].some(v=>v.name===name)){
      dropped++;return;
    }
    if(voices.size>=cap){
      const weakest=[...voices].filter(v=>v!==loop&&!v.source.loop).sort((a,b)=>a.priority-b.priority||a.started-b.started)[0];
      if(!weakest||weakest.priority>=c.priority){dropped++;return;}
      dropped++;cut(weakest);
    }
    try{
      const source=ctx.createBufferSource(), gain=ctx.createGain();
      const asset=pcm.get(name),fallback=c.fallback??name;
      if(!asset&&!synth.has(fallback))synth.set(fallback,makeSynthetic(ctx,fallback));
      source.buffer=asset??synth.get(fallback);
      source.playbackRate.value=c.pitch;
      source.loop=looped;
      gain.gain.value=looped?0:c.level*Math.min(1.15,Math.max(0,level));
      source.connect(gain);gain.connect(bus);
      const started=when??now;
      const v={name,source,gain,priority:c.priority,started};
      source.onended=()=>unplug(v);
      source.start(started);
      voices.add(v);last.set(name,now);
      highWater=Math.max(highWater,voices.size);
      if(qa){history.push({name,sample:Boolean(asset),started,duration:source.buffer.duration});if(history.length>100)history.shift();}
      if(looped){
        loop=v;gain.gain.linearRampToValueAtTime(c.level,now+.026);
        // Fail-safe cutoff even without another simulation/render frame.
        const end=now+remaining;
        gain.gain.setTargetAtTime(0,Math.max(now+.026,end-.045),.008);
        source.stop(end+.014);
      }
      return v;
    }catch{}
  }
  function update(events,remaining=0,variant='normal'){
    // This return is deliberately independent of BGM and of game readiness.
    const playing=Boolean(!muted&&bus&&graph.ctx.state==='running'&&volume>0&&!document.hidden);
    const t=performance.now()/1000;
    if(!playing&&volume===0)pending.length=0;
    if(playing&&pending.length){
      for(const {cue,at,level} of pending)if(t-at<=queueAge)play(cue,0,level);
      pending.length=0;
    }
    // Events are ordered, with strictly increasing IDs for each round.
    // Avoid visiting the old history on every render.
    if(events.length&&events[events.length-1].id>cursor){
      let i=events.length-1;
      while(i>=0&&events[i].id>cursor)i--;
      for(i++;i<events.length;i++){
        const e=events[i],cue=cueFor(e);cursor=e.id;
        if(!cue)continue;
        if(playing)play(cue);
        else if(!muted&&volume>0&&!document.hidden){pending.push({cue,at:t});if(pending.length>queueCap)pending.shift();}
      }
    }
    const loopName=variant==='super'?'superBeamLoop':'beamLoop';
    if(loop&&loop.name!==loopName){const previous=loop;loop=null;cut(previous);}
    if(playing&&remaining>.065&&!loop)play(loopName,remaining);
    else if(!playing||remaining<=0)stopBeam();
  }
  return {update,setMuted(on){muted=Boolean(on);if(muted)stopAll();apply();},
    effect(name,level=1){
      if(muted||!cues[name]||volume===0||document.hidden)return;
      if(bus&&graph.ctx.state==='running')play(name,0,level);
      else {pending.push({cue:name,at:performance.now()/1000,level});if(pending.length>queueCap)pending.shift();}
    },
    bossVictory(){
      // Use one audio clock for both starts, independent of render rate and the result screen.
      const explosion=play('bossFinal');
      if(explosion)play('bossFanfare',0,1,explosion.started+2);
    },
    reset(nextCursor=0){stopAll();cursor=nextCursor;last.clear();},
    report(){
      let peak=0;
      if(probe){probe.getFloatTimeDomainData(samples);for(const v of samples)peak=Math.max(peak,Math.abs(v));}
      return {volume,muted,decoded:pcm.size,state:graph?.ctx.state??'locked',assetCount:bytes.size,active:voices.size,highWater,dropped,
        looping:Boolean(loop),loopName:loop?.name??null,history:[...history],peak,limit:graph?.limiterPeak??null,
        activeCues:qa?[...voices].map(v=>({name:v.name,started:v.started<=graph.ctx.currentTime})):undefined};
    },
    // Only the existing opt-in QA interface can request a saturated mix.
    audition:qa?names=>{names.slice(0,80).forEach(n=>play(n,(n==='beamLoop'||n==='superBeamLoop')?.65:0));return {voices:voices.size,dropped};}:undefined
  };
}
