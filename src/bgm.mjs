// The same Audio element is reused on track changes (never two BGM voices).
import {assetUrl} from './asset-url.mjs';
const key='rush-quarter.phase2.bgm.v1',clamp=n=>Math.max(0,Math.min(100,n));
const tracks={normal:'./assets/ibojitch_kirejitch_theme.mp3',boss:'./assets/boss_bgm.mp3'};
const labels={normal:'通常BGM',boss:'ボスBGM'};
export function attachBgm({audio,menu,panel,toggle,slider,value,status,getOutput,masterEnabled=true}){
  let prefs={};try{prefs=JSON.parse(localStorage.getItem(key))??{};}catch{}
  let enabled=prefs.enabled!==false, volume=Number.isFinite(prefs.volume)?clamp(Math.round(prefs.volume)):45;
  let gain,ctx,graphTried=false,armed=false,duck=1,fade=1,desired='normal',current='normal',playingPromise=null,failed=false;
  audio.loop=true;audio.muted=!masterEnabled;if(!audio.getAttribute("src"))audio.src=assetUrl(tracks.normal);
  function show(){
    const text=failed?'再生できません':!enabled||!masterEnabled?'ミュート中':desired==='silent'?'待機中':
      audio.paused?'操作で再生':labels[current]??'再生中';
    if(status.textContent!==text)status.textContent=text;
    toggle.textContent=enabled?'ON':'OFF';toggle.setAttribute('aria-pressed',String(enabled));
    menu.dataset.enabled=String(enabled);slider.value=String(volume);value.textContent=volume+'%';
  }
  function apply(smooth=false){
    const level=enabled&&masterEnabled?volume/100*duck*fade:0;
    if(gain){
      if(smooth){gain.gain.cancelScheduledValues(ctx.currentTime);gain.gain.setTargetAtTime(level,ctx.currentTime,.038);}
      else gain.gain.value=level;
    }else audio.volume=level;
    show();
  }
  function graph(){
    if(graphTried)return;graphTried=true;
    try{
      const shared=getOutput?.();if(!shared)return;
      ctx=shared.ctx;gain=ctx.createGain();const src=ctx.createMediaElementSource(audio);
      src.connect(gain);gain.connect(shared.input);audio.volume=1;
    }catch{gain=null;ctx=null;}
  }
  function stop(){playingPromise=null;audio.pause();}
  function start(priming=false){
    if(!masterEnabled||!enabled||!armed||failed||(!priming&&desired==='silent')||!audio.paused||playingPromise)return;
    graph();apply();
    if(ctx&&ctx.state!=='running')ctx.resume().catch(()=>{});
    let p;
    try{p=audio.play();}catch{return;}
    playingPromise=p;
    p?.then(()=>{
      if(playingPromise!==p)return;
      if(!masterEnabled||!enabled||(desired==='silent'&&fade===0&&!priming))stop();
      show();
    }).catch(e=>{if(playingPromise===p){if(e.name==='NotSupportedError')failed=true;show();}}).finally(()=>{if(playingPromise===p)playingPromise=null;});
  }
  function playTrack(mode){
    if(!['normal','boss','silent'].includes(mode)||mode===desired)return;
    desired=mode;
    if(audio.paused&&!playingPromise){fade=0;if(mode===current&&mode!=='silent')start();}
    show();
  }
  function update(dt){
    const fadingOut=desired!==current||desired==='silent';
    const prior=fade;
    if(fadingOut){
      fade=Math.max(0,fade-Math.max(0,dt)/.50);
      if(fade<=0){
        // Clear the pending play attempt before switching its src.
        if(!audio.paused||playingPromise)stop();
        if(desired!=='silent'&&desired!==current){
          current=desired;failed=false;playingPromise=null;audio.src=assetUrl(tracks[current]);start();
        }
      }
    }else if(enabled&&armed){
      if(!audio.paused)fade=Math.min(1,fade+Math.max(0,dt)/.50);
    }
    if(prior!==fade)apply();
  }
  function unlock(e){
    if(!e.isTrusted||toggle.contains(e.target)||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.type==='pointerdown'&&e.pointerType!=='mouse')return;
    if(e.type==='keyup'&&e.key!=='Enter'&&e.key!==' ')return;
    if(e.type.startsWith('pointer')&&e.button!==0)return;
    if(e.type==='keydown'&&['Escape','F2','Tab','Shift','Alt','Control','Meta'].includes(e.key))return;
    const first=!armed;armed=true;
    if(desired!=='silent'||first){if(desired==='silent')fade=0;start(first&&desired==='silent');}
  }
  for(const type of ['pointerdown','pointerup','keydown','keyup','click'])document.addEventListener(type,unlock,{capture:true,passive:true});
  for(const event of ['playing','pause'])audio.addEventListener(event,show);
  audio.addEventListener('error',()=>{failed=true;show();});
  function setPanel(open){panel.hidden=!open;menu.setAttribute('aria-expanded',String(open));}
  menu.addEventListener('click',()=>setPanel(panel.hidden));
  if(menu.closest('header'))document.addEventListener('pointerdown',e=>{
    if(!panel.hidden&&!panel.contains(e.target)&&!menu.contains(e.target))setPanel(false);
  });
  panel.addEventListener('keydown',e=>{if(e.key==='Escape'){setPanel(false);menu.focus();}});
  const persist=()=>{try{localStorage.setItem(key,JSON.stringify({enabled,volume}));}catch{}};
  slider.addEventListener('input',()=>{volume=Number(slider.value);apply();persist();});
  toggle.addEventListener('click',()=>{enabled=!enabled;armed=true;if(enabled)start();else stop();apply();persist();});
  apply();
  return {update,setTrack:playTrack,setMasterEnabled(on){masterEnabled=Boolean(on);audio.muted=!masterEnabled;if(masterEnabled){armed=true;start();}else stop();apply();},setDuck(f){duck=Math.max(0,Math.min(1,f));apply(true);},
    report(){return {track:current,desired,paused:audio.paused,time:audio.currentTime,loop:audio.loop,volume,
      gain:gain?.gain.value??audio.volume,enabled,masterEnabled,fade,failed,duration:audio.duration};}};
}
