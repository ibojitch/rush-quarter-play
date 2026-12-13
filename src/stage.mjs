// Campaign ownership: gates, waves, healing and presentation. Combat rules
// never inspect a zone number or a game map name.
import {createHealing} from './healing.mjs?v=dounkos-s2-20261213';
export function createStage({cfg,spec,makeBattle,drill=false,random=Math.random}){
  const battle=makeBattle(cfg);
  const healing=createHealing(cfg.healing,{random});
  const bounds=cfg.world.bounds;
  let mode,index,current,introTime,defeatTime,cleared,healed,started,version,stageNumber;
  const chapter=()=>stageNumber===2?spec.stage2:spec;
  const unlocked=()=>Object.assign(bounds,chapter().bounds);
  function put(a,x,z,yaw=a.yaw){
    Object.assign(a,{x,z,px:x,pz:z,yaw,prevYaw:yaw,speed:0,knockback:null});
  }
  function startAt(p){
    put(battle.player,-.32,p,0);
    put(battle.buddy,-1.95,p-.62,0);
  }
  function lock(zone){
    bounds.minZ=zone.enter-spec.retreatBuffer;
    bounds.maxZ=zone.exit;
    // Only a lagging companion already outside the new lock is repositioned.
    const a=battle.buddy,p=battle.player,r=a.radius;
    if(a.z<bounds.minZ+r||a.z>bounds.maxZ-r){
      const z=Math.max(bounds.minZ+r+.002,Math.min(bounds.maxZ-r-.002,a.z));
      const candidates=[a.x,p.x-1.65,p.x+1.65,0,-5,5].map(x=>({x:Math.max(bounds.minX+r+.002,Math.min(bounds.maxX-r-.002,x)),z}));
      const v=candidates.find(x=>!battle.collisions.solidAt(x,r,[p]));
      if(v)put(a,v.x,v.z);
    }
  }
  function enterZone(i,debug=false){
    index=i;current=chapter().zones[i];version++;
    introTime=0;defeatTime=0;
    unlocked();
    if(debug)startAt(current.enter+.14);
    if(current.kind==='rest'){
      battle.replaceEnemies([],{scenario:'stage'});
      if(!healed){
        battle.healPlayer(battle.player.maxHP,{kind:'station'});
        healed=true;
      }
      mode='travel';return;
    }
    lock(current);
    const roster=current.roster.map(([type,x,z],order)=>({type,x,z,order,id:current.id+'-'+type+'-'+(order+1),...(type==='boss'&&current.bossKind?{bossKind:current.bossKind}:{})}));
    battle.replaceEnemies(roster,{scenario:current.kind==='boss'?'boss':'stage'});
    mode=current.kind==='boss'?'intro':'fight';
  }
  function reset(){
    stageNumber=1;mode='travel';index=-1;current=null;introTime=defeatTime=0;cleared=0;healed=false;started=false;version=(version??0)+1;
    unlocked();cfg.enemies=[];cfg.scenario='stage';
    battle.reset();
    healing.reset();
    if(drill==='dounkos'&&spec.stage2){enterLab();enterZone(chapter().zones.findIndex(z=>z.id==='dounkos'),true);}
    else if(drill)enterZone(spec.zones.findIndex(z=>z.kind==='boss'),true);
  }
  function step(input,dt){
    if(!started)started=true;
    if(!['travel','fight'].includes(mode)||battle.outcome==='defeat')return;
    battle.step(input,dt);
    healing.ingest(battle.events,battle.player);
    if(battle.outcome!=='defeat'&&!battle.finisherPending&&!battle.inEnrage){
      const reachable=(from,item)=>battle.collisions.within(item)&&!battle.collisions.barriers(from,item,.001).length;
      healing.collect(battle.player,reachable,battle.healPlayer);
    }
    if(battle.outcome==='defeat'){mode='gameover';version++;return;}
    if(mode==='fight'){
      if(battle.finisherPending){mode='finisher';version++;return;}
      if(current.kind==='wave'&&(battle.outcome==='victory'||battle.living===0)){
        battle.replaceEnemies([],{scenario:'stage'});
        unlocked();cleared++;mode='travel';version++;
      }
    }else{
      const next=chapter().zones[index+1];
      if(next&&battle.player.z>=next.enter)enterZone(index+1);
    }
  }
  function advancePresentation(dt){
    if(!Number.isFinite(dt)||dt<0)return;
    if(mode==='intro'){
      introTime=Math.min(chapter().introSeconds,introTime+dt);
      if(introTime+1e-8>=chapter().introSeconds){mode='fight';version++;}
    }
    if(mode==='defeat'){
      defeatTime=Math.min(spec.defeatSeconds,defeatTime+dt);
      if(defeatTime+1e-8>=spec.defeatSeconds){mode='clear';version++;}
    }
  }
  function completeFinisher(){
    if(mode!=='finisher'||!battle.completeFinisher())return false;
    mode='defeat';defeatTime=0;version++;return true;
  }
  function enterLab(){
    if(!spec.stage2)return false;
    if(!battle.replaceEnemies([],{scenario:'stage'}))return false;
    stageNumber=2;mode='travel';current=null;index=-1;introTime=defeatTime=cleared=0;healed=false;version++;
    unlocked();startAt(chapter().entry);
    healing.reset(battle.events.at(-1)?.id??0);
    battle.healPlayer(battle.player.maxHP,{kind:'stage-start'});
    return true;
  }
  function startFrom(number){
    if(drill||started||index!==-1||mode!=='travel'||stageNumber!==1)return false;
    return number===1||(number===2&&enterLab());
  }
  function nextStage(){return stageNumber===1&&mode==='clear'&&!drill&&enterLab();}
  function restartStage(){if(stageNumber===2&&!drill){reset();return enterLab();}reset();return true;}
  function jump(id){
    if(id==='start'){
      reset();
      if(drill){stageNumber=1;unlocked();battle.replaceEnemies([],{scenario:'stage'});startAt(0);mode='travel';index=-1;current=null;introTime=0;}
      return true;
    }
    const first=spec.zones.findIndex(a=>a.id===id),second=spec.stage2?.zones.findIndex(a=>a.id===id)??-1;
    if(first<0&&second<0)return false;
    if(first>=0&&stageNumber===2){
      if(!battle.replaceEnemies([],{scenario:'stage'}))return false;
      stageNumber=1;healed=false;cleared=0;unlocked();
    }
    if(second>=0&&stageNumber!==2&&!enterLab())return false;
    enterZone(first>=0?first:second,true);return true;
  }
  function snapshot(){
    const boss=battle.enemies.find(e=>e.type==='boss')??null;
    const next=chapter().zones[index+1]??null;
    const music=mode==='intro'?(introTime>=chapter().bossMusicAt?'boss':'silent'):
      mode==='finisher'||(mode==='fight'&&boss)?'boss':
      ['defeat','clear','gameover'].includes(mode)?'silent':'normal';
    return {mode,index,stageNumber,phaseBanner:Boolean(boss?.phaseBannerUntil>battle.time&&mode==='fight'),bossMusicAt:chapter().bossMusicAt,hasNextStage:stageNumber===1&&Boolean(spec.stage2)&&!drill,zone:current,zoneId:current?.id??'start',next,cleared,healed,started,version,introTime,defeatTime,music,
      remaining:battle.living,boss,items:healing.items(),stationState:boss?'inactive':healed?'used':'ready',canAdvance:mode==='travel',inputLocked:!['travel','fight'].includes(mode)||boss?.state==='Enrage'};
  }
  reset();
  return {battle,reset,startFrom,restartStage,nextStage,step,advancePresentation,completeFinisher,jump,snapshot};
}
