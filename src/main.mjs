import {assetUrl} from './asset-url.mjs?v=cast-refresh-1';
import {attachDash} from './dash-input.mjs';
import {addSpecialView} from './special-view.mjs';
import {attachBgm} from './bgm.mjs?v=53fff61';
import {makeAudioOutput} from './audio-output.mjs';
import {attachSe} from './se.mjs?v=district-victory-20261216';
import {addUnpoFinisher,unpoTiming} from './unpo-finisher-view.mjs?v=finisher-restore-1';
import {createCutin} from './cutin.mjs?v=dounkos-s2-20261213';
import {finisherSettings,voicedFinisherSettings,finisherLeadRate} from './finisher-config.mjs?v=ibojitch-v15-art';
import {campaign,campaignSettings} from './stage-config.mjs?v=district-victory-20261216';
import {createStage} from './stage.mjs?v=dounkos-s2-20261213';
import {createStageSelectGesture} from './stage-select.mjs';
import {addFoundry,addStageScenery} from './stage-scenery.mjs?v=a17b780';
import {addIndustrialDistrict} from './industrial-district.mjs?v=district-victory-20261216';
import {addHealingView} from './healing-view.mjs';
import {addDounkosView,addLaboratory} from './dounkos-view.mjs?v=beam-impact-20261215';
import {addBossView} from './boss-view.mjs?v=beam-impact-20261215';
import {addRobotViews} from './robot-view.mjs?v=beam-impact-20261215';
import {attachInput} from './input.mjs';
import {attachActions} from './action-input.mjs?v=56bd871';
import {createBattle} from './battle.mjs?v=district-victory-20261216';
import {interpolate,smooth} from './simulation.mjs';
import {createFollowCamera} from './camera.mjs';
import {createScene} from './scene.mjs?v=ibojitch-v12';
import {addBattleView} from './battle-view.mjs?v=unpo-boss-1';

const $=id=>document.getElementById(id), q=new URLSearchParams(location.search),qa=q.has('qa');
const cfg=campaignSettings(), stageEl=$('stage'), splash=$('startup');
const show=(el,v)=>{const t=String(v);if(el.textContent!==t)el.textContent=t;};
const bgmControls=Object.fromEntries(['audio','menu','panel','toggle','volume','value','status'].map(k=>[k==='volume'?'slider':k,$('bgm-'+k)]));
const output=makeAudioOutput();
const se=attachSe({slider:$('se-volume'),value:$('se-value'),getOutput:output,qa,muted:true});
const bgm=attachBgm({...bgmControls,getOutput:output,masterEnabled:false});
let soundOn=false,selectedStartStage=1;
const stagePicker=$('test-stage-picker'),stageSelect=$('test-start-stage');
const drillMode=['boss','dounkos'].includes(q.get('drill'))?q.get('drill'):false;
const stageGesture=createStageSelectGesture();
function chooseTestStage(){
  selectedStartStage=stageSelect.value==='2'?2:1;
  show($('title-subtitle'),selectedStartStage===2?'第2ステージ：魔導研究所':campaign.title);
}
stageSelect.addEventListener('change',chooseTestStage);
$('sound-master').addEventListener('click',()=>{
  soundOn=!soundOn;
  $('sound-master').setAttribute('aria-pressed',String(soundOn));
  show($('sound-state'),soundOn?'ON':'OFF');
  bgm.setMasterEnabled(soundOn);se.setMuted(!soundOn);
  if(!drillMode&&$('game').dataset.title==='true'&&stageGesture.record(performance.now())){
    stageSelect.value='2';stagePicker.hidden=false;chooseTestStage();
  }
});
async function start(){
  let playing=false,beamSocket,sampleStaff;
  const game=$('game'), playFrame=$('play-frame');
  const touch=matchMedia('(pointer: coarse)'),landscapeTouch=matchMedia('(orientation: landscape) and (pointer: coarse)');
  const rotateNotice=$('rotate-notice'),resumeFullscreen=$('resume-fullscreen');
  let rotationPaused=false,pageAway=false,fullscreenPending=false;
  let wakeLock=null,wakePending=false;
  const needsLandscape=()=>touch.matches&&!landscapeTouch.matches;
  $('title-hero').src=assetUrl('./assets/title-ibojitch.webp','ibojitch-v15');
  if(q.get('drill')==='boss')show($('title-subtitle'),'練習：黒鉄重装機 モノリス');
  if(q.get('drill')==='dounkos')show($('title-subtitle'),'練習：魔導科学者 ドウンコス');
  const stage=createStage({cfg,spec:campaign,makeBattle:c=>createBattle(c,{beamSocket:p=>beamSocket?.(p),sampleStaff:(...args)=>sampleStaff?.(...args)}),drill:drillMode});
  const battle=stage.battle,cam={...cfg.camera},follow=createFollowCamera(cam),view=createScene(stageEl,{...cfg,world:{...cfg.world,bounds:{...campaign.bounds}}},qa);
  const district=addIndustrialDistrict(view.scene,campaign,cfg.world.obstacles);
  const scenery=addStageScenery(view.scene,campaign,cfg);
  const lab=addLaboratory(view.scene);
  const healingView=addHealingView(view.scene,stageEl,cfg);
  function resize(){const w=stageEl.clientWidth,h=stageEl.clientHeight;if(w&&h){follow.resize(w,h);view.resize(w,h);}}
  resize();new ResizeObserver(resize).observe(stageEl);
  follow.update(battle.player,0,true);
  const [player,buddy,robots,bossView,foundry,dounkosView]=await Promise.all([
    view.actor(assetUrl(cfg.assets.player,'ibojitch-v15'),cfg.player.radius,0xf6b6ff,true),view.actor(assetUrl(cfg.assets.buddy,'kirejitch-reprise-v8'),cfg.buddy.radius,0xffda85),
    addRobotViews(view.scene,cfg,battle),addBossView(view.scene,cfg),
    addFoundry(view.scene,campaign.zones.find(zone=>zone.kind==='boss')),addDounkosView(view.scene,cfg)
  ]);
  beamSocket=buddy.beamSocket;sampleStaff=dounkosView.sampleStaff;
  const fx=addBattleView(view.scene,cfg,player),specialView=addSpecialView(view.scene,cfg.special);
  const cutin=createCutin({parent:$('game'),onCue:name=>se.effect(name,finisherSettings.soundLevel),onDuck:n=>bgm.setDuck(n)});
  const unpo=addUnpoFinisher(view.scene);
  let finale=null;
  const emitter=buddy.group.getObjectByName('BeamOrigin');
  const art=new Image();art.src=finisherSettings.characterImage;
  const dashButton=$('dash'), input=attachInput($('stick'),$('knob'),cfg.input), actions=attachActions($('attack'),$('guard'),{chargeSeconds:cfg.battle.player.spin.chargeSeconds});
  const dashInput=attachDash(dashButton,{available:()=>battle.dash.warts&&!stage.snapshot().inputLocked&&!finale,onCancel:()=>battle.cancelCharge()});
  let debug=false,fps=0,debugClock=0,acc=0,last=performance.now(),queued=false,introBeat=-1,enrageBefore=false,defeatBeat=0;
  const clearInput=()=>{actions.release();input.release();dashInput.reset();queued=false;};
  function playFinisher(complete=false){
    const boss=stage.snapshot().boss;
    if(finale||!cutin.play((complete||boss?.bossKind==='dounkos')?voicedFinisherSettings:finisherSettings))return false;
    const p=battle.player,f=follow.basis.forward;
    const target=boss?{x:boss.x,z:boss.z,y:1.75,radius:boss.radius}:{x:p.x+f.x*3.2,z:p.z+f.z*3.2,y:1.55};
    finale={target,complete,time:0};
    clearInput();acc=0;return true;
  }
  function advanceFinisher(dt){
    const f=finale;
    // The overlay runs on real time. No 3D attack time passes under it.
    if(cutin.snapshot().active){cutin.step(dt);return;}
    const before=f.time;
    // Spend the part of this frame before contact at half speed, the rest at normal speed.
    const slowWall=Math.min(dt,Math.max(0,unpoTiming.hit-before)/finisherLeadRate);
    f.time=Math.min(unpoTiming.end,before+slowWall*finisherLeadRate+(dt-slowWall));
    if(before<unpoTiming.beam&&f.time>=unpoTiming.beam)se.effect('superBeam',.8);
    if(before<unpoTiming.hit&&f.time>=unpoTiming.hit)se.effect('finisherImpact',finisherSettings.soundLevel);
    if(f.time>=unpoTiming.end){
      finale=null;clearInput();acc=0;
      if(f.complete)stage.completeFinisher();
    }
  }
  const modelView=()=>stage.snapshot().boss?.bossKind==='dounkos'?dounkosView:bossView;
  function reset(checkpoint=false){
    cutin.cancel();finale=null;se.reset();
    if(checkpoint)stage.restartStage();
    else{stage.reset();if(selectedStartStage===2)stage.startFrom(2);}
    healingView.reset();clearInput();acc=0;introBeat=-1;defeatBeat=0;enrageBefore=false;
    player.motion.reset();buddy.motion.reset();fx.reset();robots.reset();bossView.reset();dounkosView.reset();
    bgm.setTrack(stage.snapshot().music);follow.update(battle.player,0,true);render(0);
  }
  function jump(id){
    cutin.cancel();finale=null;clearInput();fx.reset();robots.reset();bossView.reset();dounkosView.reset();
    const cursor=id==='start'?0:(battle.events.at(-1)?.id??0);
    if(!stage.jump(id))return false;
    healingView.reset(cursor);
    se.reset(cursor);
    acc=0;introBeat=-1;defeatBeat=0;enrageBefore=false;
    follow.update(battle.player,0,true);bgm.setTrack(stage.snapshot().music);render(0);return true;
  }
  const zoneSelect=$('debug-zone');
  for(const [id,label] of [['start','START'],...campaign.zones.map(z=>[z.id,z.label]),...campaign.stage2.zones.map(z=>[z.id,'2 / '+z.subtitle])])zoneSelect.add(new Option(label,id));
  $('debug-jump').onclick=()=>jump(zoneSelect.value);
  for(const b of document.querySelectorAll('[data-boss-action]'))b.onclick=()=>battle.debugBoss(b.dataset.bossAction);
  $('boss-set-hp').onclick=()=>battle.debugBoss('hp',Number($('boss-hp-input').value));
  $('finisher-preview').onclick=()=>{if(playFinisher())render(0);};
  function toggleDebug(force){
    debug=force;$('debug').setAttribute('aria-pressed',String(debug));$('debug-panel').hidden=!debug;view.debug(debug);render(0);
  }
  $('debug').onclick=()=>toggleDebug(!debug);$('reset').onclick=()=>reset();$('rematch').onclick=()=>reset(true);
  $('next-stage').onclick=()=>{
    if(!stage.nextStage())return;
    // Do not reset SE here; Stage 1's already-scheduled fanfare must finish.
    clearInput();acc=0;introBeat=-1;defeatBeat=0;enrageBefore=false;
    healingView.reset(battle.events.at(-1)?.id??0);fx.reset();robots.reset();bossView.reset();dounkosView.reset();
    follow.update(battle.player,0,true);bgm.setTrack(stage.snapshot().music);render(0);
    stageEl.focus({preventScroll:true});
  };
  addEventListener('keydown',e=>{
    if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target?.closest?.('input,select,textarea'))return;
    if(playing&&!needsLandscape()&&(e.code==='F2'||e.code==='KeyR')){e.preventDefault();e.code==='F2'?toggleDebug(!debug):reset();}
  });
  const clear=()=>{clearInput();acc=0;last=performance.now();};
  addEventListener('blur',clear);

  function hp(a, num, bar){
    const n=Math.max(0,a.hp);
    show(num,(Number.isInteger(n)?n:n.toFixed(1))+' / '+a.maxHP);
    bar.setAttribute('aria-valuemax',String(a.maxHP));bar.setAttribute('aria-valuenow',String(n));
    bar.firstElementChild.style.transform='scaleX('+(n/a.maxHP)+')';
  }
  function status(s){
    const e=battle.enemy,p=battle.player, boss=s.boss,charge=battle.charge,dash=battle.dash;
    show($('stage-heading'),s.stageNumber===2?'第2ステージ 魔導研究所':'第1ステージ 黒鉄の門');
    hp(p,$('php'),$('phbar'));
    $('vital-foe').hidden=!e||!!boss;
    if(e&&!boss){show($('enemy-name'),e.spec.label);hp(e,$('ehp'),$('ehbar'));}
    $('boss-vitals').hidden=!boss||s.mode==='clear'||s.mode==='intro'&&s.introTime<s.bossMusicAt;
    if(boss){
      show($('boss-name'),boss.bossKind==='dounkos'?boss.spec.label:'黒鉄重装機 モノリス');
      hp(boss,$('boss-hp'),$('boss-hp-bar'));
      const label=boss.state==='Overheat'?'OVERHEAT':boss.state==='Stagger'?'STAGGER':boss.phase===2?'PHASE 02':'PHASE 01';
      show($('boss-phase'),label);$('boss-vitals').dataset.phase=String(boss.phase);$('boss-vitals').dataset.heat=String(boss.state==='Overheat');
    }
    show($('zone-label'),s.zone?.label??'START');show($('zone-subtitle'),s.zone?.subtitle??'出撃路');
    show($('enemy-count'),s.mode==='fight'?'残り '+s.remaining+' 体':s.mode==='travel'&&s.next?'↑ '+s.next.label:'');
    $('enemy-count').hidden=!$('enemy-count').textContent;
    const frozen=!playing||s.inputLocked||cutin.snapshot().active;
    $('attack').disabled=frozen;$('guard').disabled=frozen;dashButton.disabled=frozen||!dash.warts;
    $('guard').dataset.active=String(p.state==='Guard');$('guard').dataset.perfect=String(battle.justOpen);
    $('attack').dataset.spin=actions.progress>=1?'ready':actions.progress>0?'hold':'off';
    show($('attack-label'),actions.progress>=1?'回転斬り':'攻撃');
    $('attack').dataset.active=String(p.state==='Attack');dashButton.dataset.active=String(dash.active);
    dashButton.dataset.charge=charge.ready?'ready':charge.active?'hold':'off';dashButton.dataset.variant=dash.kind??'none';
    dashButton.style.setProperty('--dash-charge',Math.round(charge.progress*100)+'%');
    show($('dash-label'),charge.ready?'SUPER！':charge.active?'チャージ':dash.warts?'ダッシュ':dash.active?'ハゲ！':dash.regrowth.toFixed(1)+'秒');
    show($('wart-status'),charge.ready?'★ 離すとスーパー！':charge.active?'チャージ '+charge.seconds.toFixed(1)+'秒':dash.warts?'● イボあり':dash.active?(dash.kind==='super'?'スーパーハゲダッシュ':'ハゲダッシュ中'):'イボ再生 '+dash.regrowth.toFixed(1)+'秒');
    $('wart-status').dataset.bald=String(!dash.warts);
    const banner=$('stage-banner');
    banner.hidden=!(s.mode==='intro'||boss?.state==='Enrage'||s.phaseBanner);
    banner.classList.toggle('live-phase',s.phaseBanner);
    if(!banner.hidden){
      const mage=boss?.bossKind==='dounkos',warning=s.mode==='intro'&&s.introTime<(mage?.46:1.12);
      show($('banner-title'),warning?'WARNING':s.mode==='intro'?(mage?'魔導科学者 ドウンコス':'黒鉄重装機 モノリス'):'PHASE 02');
      show($('banner-sub'),warning?(mage?'魔導反応を検知':'大型ユニット接近'):s.mode==='intro'?(mage?'DOUNKOS':'KUROGANE MONOLITH'):(mage?'二重詠唱':'出力上昇'));
      banner.dataset.warning=String(warning);
    }
    $('result').hidden=s.mode!=='clear'&&s.mode!=='gameover';
    $('next-stage').hidden=!(s.mode==='clear'&&s.hasNextStage);
    if(!$('result').hidden)show($('result-text'),s.mode==='clear'?(s.stageNumber===2&&!q.get('drill')?'ALL STAGES CLEAR':'STAGE CLEAR'):'GAME OVER');
    let msg='',kind='';
    if(s.mode==='travel'&&s.zoneId==='rest'){msg='ボジステーション・補給完了';kind='just';}
    else if(s.mode==='travel'&&s.stageNumber===2&&!s.zone){msg='魔導研究所へ侵入';kind='just';}
    else if(s.mode==='travel'&&s.cleared>0){msg='区画突破！ 画面奥へ';kind='just';}
    else if(boss?.state==='Overheat'){msg='OVERHEAT！ いまが攻撃のチャンス';kind='warning';}
    else if(boss?.state==='UnpoMissile'&&boss.attackStage==='active'){msg='ウンポミサイル接近！ 円の外へ';kind='warning';}
    else if(boss?.state==='SkyMissile'&&['windup','active'].includes(boss.attackStage)){
      msg=boss.skyMissile?.locked?'着弾地点確定！ 赤い円の外へ':'上空から追尾中！';kind='warning';
    }
    else if(boss?.attackStage==='windup'&&boss.bossKind==='dounkos'){msg=boss.cast?.next===1?'第2波！ 弾道の外へ':'魔法予告！ 弾道の外へ';kind='warning';}
    else if(boss?.attackStage==='windup'){msg=({Punch:'巨腕パンチ',SpinAttack:'回転攻撃',GroundSlam:'地面叩きつけ',Charge:'突進攻撃',UnpoMissile:'ウンポミサイル！ 円の外へ'})[boss.state]??'！攻撃予兆';kind='warning';}
    else if(battle.beam){msg=battle.beam.source==='rescue'?'キレジッチの救援！':battle.beam.kind==='super'?'スーパーキレビーム！':'キレビーム！';kind=battle.beam.kind==='super'?'super-beam':'beam';}
    else{
      const event=battle.events.findLast(x=>['just','guard','hit'].includes(x.type));
      if(event&&battle.time-event.time<.75){
        const amount=Math.round(event.amount);
        msg=event.type==='just'?'ジャストガード！':event.type==='guard'?'ガード · '+amount+' ダメージ':
          (event.target==='player'?'−'+amount+' HP':'敵に '+amount+' ダメージ');
        kind=event.type;
      }
    }
    if(s.inputLocked&&boss?.state!=='Enrage')msg='';
    show($('battle-notice'),msg);$('battle-notice').dataset.kind=kind;
  }
  function debugInfo(s){
    const b=s.boss,e=battle.enemy,p=battle.player,d=battle.dash,c=battle.charge,sound=bgm.report(),art=modelView().report();
    show($('debug-summary'),[
      'FPS '+fps.toFixed(0)+' ｜ 三角形 '+view.renderer.info.render.triangles+' / Calls '+view.renderer.info.render.calls,
      s.zoneId+' / '+s.mode+' ｜ 残数 '+s.remaining+' ｜ XZ '+p.x.toFixed(2)+','+p.z.toFixed(2),
      '自分 '+p.state+' / 相棒 '+battle.aiState+' / '+(e?.state??'–'),
      'チャージ '+c.seconds.toFixed(2)+'秒 '+(c.ready?'READY':'')+' / '+(d.kind??'-')+' ×'+d.attackMultiplier,
      b?'Boss '+b.hp.toFixed(1)+' / '+b.maxHP+' ｜ 攻撃 '+b.attackCount+' / 熱 '+b.attacksSinceHeat:'Boss –',
      b?'動作 '+art.clip+' / '+(b.attackStage??'–')+' ｜ Phase '+b.phase:'–',
      'Beam '+(battle.beam?.kind??'–')+' ｜ BGM '+sound.track+' → '+sound.desired+(sound.paused?' STOP':' PLAY')
    ].join('\n'));
    for(const o of document.querySelectorAll('[data-boss-action]')){
      const n=o.dataset.bossAction,mage=b?.bossKind==='dounkos';
      o.hidden=mage?!['Cast','Enrage'].includes(n):n==='Cast';
    }
    for(const o of document.querySelectorAll('[data-boss-action],#boss-set-hp'))o.disabled=!b||['clear','defeat','finisher'].includes(s.mode)||(o.dataset.bossAction==='UnpoMissile'&&(b.phase!==2||b.state==='Enrage'));
  }
  function render(dt,draw=true){
    const s=stage.snapshot(),t=Math.min(1,Math.max(0,acc/cfg.loop.step));
    const p=interpolate(battle.player,t),b=interpolate(battle.buddy,t);
    const attackTime=finale?.time??0,startingFinisher=finale&&!cutin.snapshot().active;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const shot=startingFinisher&&!reduced?unpo.pose(attackTime,finale.target,follow.basis):null;
    const motionDt=finale?0:dt;
    if(shot){
      player.update(shot.p,0,0,'Attack',{warts:true,spinProgress:shot.swing});
      buddy.update(shot.b,0,0,'BeamAttack',{beamProgress:shot.beamPose});
    }else{
      const dash=battle.dash;
      player.update(p,battle.player.speed,motionDt,battle.player.state,{warts:dash.warts,wartGrowthAge:reduced||dash.regrownAt===null?undefined:battle.time-dash.regrownAt,charge:battle.charge,attackLength:battle.player.attackLength,spinProgress:battle.player.state==='Attack'&&battle.player.attackVariant==='spin'?Math.max(0,Math.min(1,(battle.time-battle.player.stateSince)/battle.player.attackLength)):null});
      buddy.update(b,battle.buddy.speed,motionDt,battle.buddy.state,{beamProgress:battle.beam?.progress,attackLength:battle.buddy.attackLength});
    }
    const bpos=s.boss;
    const width=shot?9.1:bpos?15.2:cfg.camera.viewHeight, minWidth=shot?6.6:bpos?8.6:cfg.camera.minWidth;
    if(cam.viewHeight!==width||cam.minWidth!==minWidth){cam.viewHeight=width;cam.minWidth=minWidth;resize();}
    cam.targetY=shot?1.05:bpos?.85:cfg.camera.targetY;
    const dist=bpos?Math.hypot(bpos.x-p.x,bpos.z-p.z):0;
    const mix=bpos?(s.mode==='intro'?.52:Math.max(.24,Math.min(.49,dist*.049))):0;
    const focus=bpos?{x:p.x+Math.max(-4.3,Math.min(4.3,(bpos.x-p.x)*mix)),z:p.z+Math.max(-5.0,Math.min(5.0,(bpos.z-p.z)*mix))}:p;
    follow.update(shot?{x:shot.focus.x-follow.basis.forward.x*cam.lead,z:shot.focus.z-follow.basis.forward.z*cam.lead}:focus,dt,Boolean(shot));
    scenery.render(s);lab.render(s);robots.render(battle,t,dt,debug);bossView.render(battle,t,dt,debug,s);dounkosView.render(battle,t,dt,s);
    if(draw){
      const n=bossView.report().cameraShake??0;
      if(n&&!matchMedia('(prefers-reduced-motion: reduce)').matches)follow.camera.position.x+=.075*n*Math.sin(performance.now()*.049);
      healingView.render({items:s.items,events:battle.events,player:p,camera:follow.camera,dt:motionDt});
      fx.render(battle,t,debug);specialView.render(battle,debug);
      unpo.draw(attackTime,shot,emitter,shot&&bpos?modelView().chest():null);
      view.renderer.render(view.scene,follow.camera);status(s);
      if(debug&&debugClock<=0){debugInfo(s);debugClock=cfg.debug.refreshSeconds;}
    }
  }
  function sounds(s){
    if(s.mode==='intro'){
      const beat=s.introTime<(s.stageNumber===2?.46:1.12)?0:s.introTime<s.bossMusicAt?1:2;
      if(beat!==introBeat){introBeat=beat;if(beat<2)se.effect(beat===0?'bossAlert':'bossBoot');}
    }else introBeat=-1;
    if(s.mode==='defeat'){
      const cues=[.09,.34,.61,.92,1.24];
      while(defeatBeat<cues.length&&s.defeatTime+1e-8>=cues[defeatBeat]){
        if(defeatBeat===cues.length-1)se.bossVictory();
        else se.effect('bossBurst',.74+defeatBeat*.095);
        defeatBeat++;
      }
    }else if(s.mode!=='clear')defeatBeat=0;
    if(s.boss?.state==='Enrage'&&!enrageBefore)se.effect('bossPhase');
    enrageBefore=s.boss?.state==='Enrage';
  }
  function frame(raw,draw=true){
    if(!playing||needsLandscape()||!pageActive()){clearInput();acc=0;return;}
    const elapsed=Math.max(0,raw),delta=Math.min(elapsed,cfg.loop.maxDelta),before=stage.snapshot(),wasFinisher=Boolean(finale);
    if(wasFinisher)advanceFinisher(elapsed);
    else stage.advancePresentation(elapsed);
    let s=stage.snapshot();
    const lock=wasFinisher||before.inputLocked||s.inputLocked;
    if(lock)clearInput();
    const action=lock?{}:actions.read(),move=lock?{x:0,y:0}:input.read();
    queued||=action.attack;
    if(delta>0)fps=fps?fps+(1/delta-fps)*smooth(5,delta):1/delta;
    debugClock-=delta;
    if(wasFinisher||!['fight','travel'].includes(s.mode))acc=0;
    else{
      acc+=delta;
      while(acc+1e-10>=cfg.loop.step){
        const inputLocked=lock||stage.snapshot().inputLocked;
        stage.step(inputLocked?{x:0,y:0}:{...move,guard:action.guard,attack:queued,...dashInput.read()},cfg.loop.step);
        queued=false;acc=Math.max(0,acc-cfg.loop.step);
        s=stage.snapshot();
        if(s.mode==='finisher'){if(!finale)playFinisher(true);acc=0;break;}
        if(!['fight','travel'].includes(s.mode)){acc=0;clearInput();break;}
        if(s.inputLocked)clearInput();
      }
    }
    s=stage.snapshot();
    bgm.setTrack(s.music);bgm.update(Math.max(0,raw));sounds(s);
    se.update(battle.events,s.inputLocked||finale?0:battle.beam?.remaining,battle.beam?.kind);
    render(delta,draw);
  }
  function raf(now){
    const dt=(now-last)/1000;last=now;
    if(pageActive()){
      // Some devices stop rAF while the screen sleeps without a visibility event.
      if(dt>1)syncFullscreen();
      frame(dt>1?cfg.loop.maxDelta:dt);
    }
    requestAnimationFrame(raf);
  }
  function updateOrientation(){
    clear();
    // Reparent only when necessary so rotation preserves any active cut-in.
    const overlay=game.querySelector('.cutin'),parent=landscapeTouch.matches?playFrame:game;
    if(overlay.parentElement!==parent)parent.append(overlay);
    const previous=rotationPaused;
    rotationPaused=playing&&needsLandscape();
    rotateNotice.hidden=!rotationPaused;
    playFrame.inert=rotationPaused;
    syncFullscreen();
    if(rotationPaused&&!previous){
      se.update([],0);
      rotateNotice.focus({preventScroll:true});
    }else if(previous&&!rotationPaused)stageEl.focus({preventScroll:true});
  }
  touch.addEventListener('change',updateOrientation);
  landscapeTouch.addEventListener('change',updateOrientation);
  updateOrientation();
  bgm.setTrack('silent');
  toggleDebug(q.has('debug'));splash.hidden=true;
  const startButton=$('start-game');
  startButton.disabled=false;
  function pageActive(){return !pageAway&&!document.hidden;}
  function canFullscreen(){
    return typeof document.documentElement.requestFullscreen==='function'&&document.fullscreenEnabled!==false;
  }
  function updateFullscreenButton(){
    resumeFullscreen.hidden=!(playing&&pageActive()&&landscapeTouch.matches&&canFullscreen()&&!document.fullscreenElement);
  }
  function wantsWakeLock(){
    return playing&&pageActive()&&landscapeTouch.matches&&document.fullscreenElement===document.documentElement;
  }
  async function syncWakeLock(){
    if(!wantsWakeLock()){
      const old=wakeLock;wakeLock=null;
      if(old&&!old.released)try{await old.release();}catch{}
      return;
    }
    if(wakePending||(wakeLock&&!wakeLock.released)||!navigator.wakeLock?.request)return;
    wakePending=true;
    try{
      const lock=await navigator.wakeLock.request('screen');
      if(!wantsWakeLock()){await lock.release();return;}
      wakeLock=lock;
      lock.addEventListener('release',()=>{if(wakeLock===lock)wakeLock=null;},{once:true});
    }catch{} // Low battery, permissions, and unsupported browsers must not block play.
    finally{wakePending=false;}
  }
  function syncFullscreen(){updateFullscreenButton();void syncWakeLock();}
  function syncPage(){
    clear();updateOrientation();
    if(!pageActive())se.update([],0);
  }
  document.addEventListener('fullscreenchange',syncFullscreen);
  document.addEventListener('visibilitychange',syncPage);
  addEventListener('pagehide',()=>{pageAway=true;syncPage();});
  addEventListener('pageshow',event=>{
    // The initial pageshow can arrive after Start, especially from the embedded file.
    if(!pageAway&&!event.persisted){syncFullscreen();return;}
    pageAway=false;syncPage();
  });
  addEventListener('focus',syncFullscreen);
  addEventListener('resize',updateFullscreenButton);
  resumeFullscreen.addEventListener('click',requestLandscapeFullscreen);
  async function requestLandscapeFullscreen(){
    const element=document.documentElement;
    if(fullscreenPending||!touch.matches||!pageActive()||!canFullscreen()||document.fullscreenElement)return;
    fullscreenPending=true;
    try{
      // Stay inside the trusted tap. Returning from sleep or rotation is not a gesture.
      await element.requestFullscreen();
      if(document.fullscreenElement===element)await screen.orientation?.lock?.('landscape');
    }catch{} // Denied/unsupported: keep playing sideways.
    finally{fullscreenPending=false;syncFullscreen();}
  }
  startButton.addEventListener('click',()=>{
    if(playing)return;
    if(selectedStartStage===2&&stage.startFrom(2))follow.update(battle.player,0,true);
    playing=true;clearInput();acc=0;last=performance.now();
    game.dataset.title='false';$('title-screen').hidden=true;stageEl.tabIndex=-1;
    requestLandscapeFullscreen();updateOrientation();
    if(!rotationPaused)stageEl.focus({preventScroll:true});
    bgm.setTrack(stage.snapshot().music);render(0);last=performance.now();
  });
  document.documentElement.dataset.game='ready';
  if(!qa){requestAnimationFrame(raf);return;}
  const report=()=>({playing,rotationPaused,soundOn,stage:stage.snapshot(),time:battle.time,player:{...battle.player,motion:player.motion.state,visibleYaw:player.group.rotation.y,spinExtension:player.motion.spinExtension},buddy:{...battle.buddy,motion:buddy.motion.state},
    enemies:battle.enemies,enemy:battle.enemy,events:battle.events,dash:battle.dash,charge:battle.charge,beam:battle.beam,rescueUsed:battle.rescueUsed,
    hitFx:fx.preview,playerModel:player.meta,wartView:{visible:player.toggled.visible,inset:player.wartInset,glow:player.chargeGlow,emissive:[...player.wartMats.keys()].map(m=>m.emissiveIntensity*Math.max(m.emissive.r,m.emissive.g,m.emissive.b))},
    cutin:cutin.snapshot(),unpoFinisher:{...unpo.report(),time:finale?.time??null},bossView:modelView().report(),music:bgm.report(),sound:se.report(),robots:robots.report(),triangles:view.renderer.info.render.triangles,
    healingView:healingView.report(),stationView:scenery.report(),foundry,district,drawCalls:view.renderer.info.render.calls,viewport:{w:game.clientWidth,h:game.clientHeight},renderSize:{w:stageEl.clientWidth,h:stageEl.clientHeight},landscapeTouch:landscapeTouch.matches,debug,input:input.read()});
  window.__rushQA={report,reset,jump,
    advance(seconds,rate=60){if(!Number.isFinite(seconds)||seconds<0||seconds>15||![30,60,120].includes(rate))throw Error('bad QA step');
      for(let i=0,n=Math.round(seconds*rate);i<n;i++)frame(1/rate,i===n-1);return report();},
    place(p){for(const n of ['player','buddy','enemy'])if(p[n]&&battle[n]){
      const o=p[n],a=battle[n];if(battle.collisions.solidAt(o,a.radius))throw Error('blocked QA placement');
      Object.assign(a,{x:o.x,z:o.z,px:o.x,pz:o.z,speed:0});
      if(Number.isFinite(o.yaw))a.yaw=a.prevYaw=o.yaw;
      if(Number.isFinite(o.hp))a.hp=o.hp;
    }render(0);return report();},
    boss:(action,value)=>battle.debugBoss(action,value),
    fastWave(){if(stage.snapshot().mode==='fight'&&!stage.snapshot().boss)for(const e of battle.enemies){e.hp=0;e.state='Defeated';}return report();}
  };
}
start().catch(e=>{document.documentElement.dataset.game='error';splash.classList.add('error');
  splash.querySelector('b').textContent='起動できませんでした';splash.querySelector('span').textContent=e.message;console.error(e);});
