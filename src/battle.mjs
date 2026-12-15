import {beamCanShove} from './beam-hit-feedback.mjs';
import {createCollision} from './collision.mjs';
import {sweepBody} from './body-collision.mjs';
import {createBuddyBrain} from './buddyAI.mjs';
import {angleDelta,smooth,screenVelocity} from './simulation.mjs';
import {distance,facing,inSector,makeVitals,damage,createGuardControl} from './combat-rules.mjs';
import {makeCrates,startBeam,mouth,applyBeam,chipCrate,beamReach} from './special.mjs';
import {pushBack,recoilStep} from './knockback.mjs';
import {enter,reach,robotTick} from './robot-ai.mjs?v=56bd871';
import {prepBoss,bossTick,bossState,bossAttack,bossEnrage,advanceEnrage,bossOverheat,bossStagger,canBossBeInterruptHit} from './boss-ai.mjs?v=boss-flight-20261215';
import {beginDounkosCast,dounkosPhaseTwo,tickDounkos} from './dounkos-combat.mjs?v=boss-flight-20261215';
import {makeUnpoShot,stepUnpoShot} from './dounkos-projectile.mjs';
const EPS=1e-7;
const forward=yaw=>({x:Math.sin(yaw),z:Math.cos(yaw)});
const free=s=>s==='Idle'||s==='Walk';
const timed=new Set(['Alert','Telegraph','Attack','Recover','Hit','Stagger']);
function actor(p,c,state,vitals={}){
  return {...p,px:p.x,pz:p.z,yaw:c.spawnYaw,prevYaw:c.spawnYaw,speed:0,radius:c.radius,state,
    stateSince:0,end:Infinity,lockedYaw:c.spawnYaw,swingResolved:false,...vitals};
}

function steer(a,target,c,dt){a.yaw+=angleDelta(a.yaw,target)*smooth(c.turnRate,dt);}
const toward=(a,b,s)=>{const d=distance(a,b);return d>EPS?{x:(b.x-a.x)*s/d,z:(b.z-a.z)*s/d}:{x:0,z:0};};
export function createBattle(cfg,{beamSocket=()=>undefined,sampleStaff}={}){
  const pc=cfg.battle.player, bc=cfg.battle.buddy, dc=cfg.special.dash, lc=cfg.special.beam;
  const ac=cfg.group.buddyAttack, kc=cfg.knockback;
  const recoiled=new Set();
  const rescueCfg=cfg.special.rescueBeam;
  let attackReady,seed,finisherTarget,rescueUsed;
  function nextAllyAttack(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return t+ac.intervalMin+(ac.intervalMax-ac.intervalMin)*(seed/4294967296);
  }
  let crates,dash,beam,beamView,nextWarts,regrownAt,practice,charge,unpoShots;
  const dashMultiplier=kind=>kind==='super'?dc.superAttackMultiplier:kind==='normal'?dc.attackMultiplier:1;
  const superBeamCfg={...lc,dps:lc.superDps};
  const col=createCollision(cfg.world,()=>crates??[]);
  const follow=createBuddyBrain(cfg.buddy,col);
  let t,player,buddy,enemies,actors,guard,outcome,id,events,lastDamage,buddyMode,side,yieldUntil,solid;
  const all=()=>actors;
  const closest=()=>enemies.reduce((a,b)=>b.hp>0&&(!a||distance(player,b)<distance(player,a))?b:a,null);
  const isBoss=a=>a?.type==='boss';
  const findBoss=()=>enemies.find(isBoss);
  function makeEnemy(s){
    const c=s.bossKind?cfg.bossVariants?.[s.bossKind]:cfg.robotTypes[s.type];
    if(!c)throw new Error('Unknown enemy type: '+s.type);
    const a=Object.assign(actor(s,c,'Idle',makeVitals(c)),{spec:c,readyAt:0,guardAt:0,blockedFor:0,avoidSide:s.order%2?1:-1,avoidUntil:0,routeAt:0});
    if(Number.isFinite(s.startHP))a.hp=Math.max(1,Math.min(a.maxHP,s.startHP));
    if(s.openingRecovery>0)enter(a,'Recovery',t,s.openingRecovery);
    if(isBoss(a))prepBoss(a);
    return a;
  }
  function replaceEnemies(specs,{scenario}={}){
    if(finisherTarget||outcome==='defeat')return false;
    const next=specs.map(makeEnemy), live=[player,buddy,...next];
    for(const a of next)if(col.solidAt(a,a.radius,live.filter(b=>b!==a)))throw Error('Invalid spawn: '+a.id+' '+a.x+','+a.z);
    if(scenario!==undefined)cfg.scenario=scenario;
    enemies=next;actors=live;solid=col.solids;outcome=null;unpoShots=[];
    return true;
  }
  function reset(){
    t=0;id=0;events=[];unpoShots=[];finisherTarget=null;rescueUsed=false;recoiled.clear();
    // Reproducible random spacing across framerates and playtest resets.
    seed=cfg.buddyAttackSeed??0x5a17d3;attackReady=nextAllyAttack();lastDamage=null;outcome=null;buddyMode='Idle';side=-1;yieldUntil=0;
    crates=makeCrates(cfg.special.crates);dash=null;beam=null;beamView=null;nextWarts=null;regrownAt=null;charge=null;
    player=actor(cfg.world.start.player,cfg.player,'Idle',makeVitals(pc));
    buddy=actor(cfg.world.start.buddy,cfg.buddy,'Idle');
    enemies=cfg.enemies.map(makeEnemy);
    actors=[player,buddy,...enemies];solid=col.solids;
    for(const a of actors)if(col.solidAt(a,a.radius,actors.filter(b=>b!==a)))throw Error('Invalid spawn: '+(a.id??'hero')+' '+a.x+','+a.z);
    practice=(cfg.special.practiceTargets??[]).map(o=>({...o,hp:o.maxHP}));
    guard=createGuardControl(pc);follow.reset();
  }
  function move(a,v,dt,c){
    if(a.knockback||recoiled.has(a))return new Set();
    const r=sweepBody(a,v.x*dt,v.z*dt,solid,col.bounds,actors);
    a.x=r.x;a.z=r.z;a.speed=Math.hypot(r.dx,r.dz)/dt;
    if(a.speed>.025)steer(a,Math.atan2(r.dx,r.dz),c,dt);
    return r.contacts;
  }
  function add(type,a,extra={}){
    const item={id:++id,time:t,type,x:a.x,z:a.z,yaw:a.lockedYaw??a.yaw,actorId:a.id,...extra};
    events.push(item);if(events.length>80)events.shift();return item;
  }
  function healPlayer(hp,{kind,itemId}={}){
    if(player.hp<=0||!Number.isFinite(hp)||hp<=0)return 0;
    const amount=Math.min(hp,Math.max(0,player.maxHP-player.hp));
    if(amount>0){
      player.hp=Math.min(player.maxHP,player.hp+amount);
      rearmRescue();
      add('heal',player,{amount,kind,itemId});
    }
    return amount;
  }
  function strikeValid(a,b,c,yaw,range=c.range){
    return inSector(a,yaw,b,range,c.attackAngle)&&!col.barriers(a,b,.001).length;
  }
  function finish(target,defer=true){
    if(target.hp>0)return false;
    if(target.state==='Defeated'||target.state==='Defeat')return true;
    if(defer&&(isBoss(target)||cfg.scenario==='finisher'&&enemies.length===1&&target===enemies[0])){
      if(!finisherTarget){
        finisherTarget=target;if(isBoss(target))bossState(target,'FinisherHold',t);else enter(target,'FinisherHold',t);target.speed=0;target.knockback=null;
        cancelCharge();stopDash();beam=null;beamView=null;enter(buddy,'Idle',t);buddyMode='Idle';
        // Preserve the exact contact pose through the unscaled UI sequence.
        for(const a of actors){a.px=a.x;a.pz=a.z;a.prevYaw=a.yaw;a.speed=0;}
        add('finisher-pending',target);
      }
      return true;
    }
    if(isBoss(target))bossState(target,'Defeat',t,target.spec.defeatSeconds);else enter(target,'Defeated',t);target.speed=0;target.knockback=null;
    if(target!==player)add(isBoss(target)?'boss-down':'robot-down',target,{enemyType:target.type,playerHP:player.hp});
    if(target===player||enemies.every(e=>e.hp<=0)){
      if(cfg.scenario!=='stage'||isBoss(target)||target===player){cancelCharge();stopDash();beam=null;beamView=null;enter(buddy,'Idle',t);buddyMode='Idle';}
      outcome=target===player?'defeat':'victory';
      add(outcome,target,target===player?{target:'player'}:{target:'enemy',enemyType:target.type});
    }
    return true;
  }
  function completeFinisher(){
    if(!finisherTarget)return false;
    const target=finisherTarget;finisherTarget=null;
    return finish(target,false);
  }
  function startEnrage(b,forced=false){
    if(!b||b.hp<=0||b.phase!==1||(!forced&&b.hp>b.maxHP*b.spec.enrageThreshold))return false;
    // The laboratory boss changes phase in live gameplay, not in Enrage state.
    if(b.bossKind==='dounkos'){const changed=dounkosPhaseTwo(b,t,add);return forced&&changed;}
    cancelCharge();
    for(const a of actors){a.px=a.x;a.pz=a.z;a.prevYaw=a.yaw;a.speed=0;}
    return bossEnrage(b,t,add);
  }
  function debugBoss(action,value){
    const b=findBoss();
    if(!b||finisherTarget||outcome)return false;
    if(action==='hp'&&Number.isFinite(value)){
      b.hp=Math.max(0,Math.min(b.maxHP,value));if(!finish(b))startEnrage(b);return true;
    }
    if(b.hp<=0||b.state==='Enrage')return false;
    if(action==='Enrage')return startEnrage(b,true);
    if(b.bossKind==='dounkos'&&action==='Cast')return beginDounkosCast(b,t,player,add,sampleStaff);
    if(action==='Overheat'){bossOverheat(b,t,add);return true;}
    if(action==='Stagger'){bossStagger(b,t,add);return true;}
    return bossAttack(b,action,t,player,add);
  }
  const hurtReach=(a,base)=>base+(isBoss(a)?Math.max(0,a.radius-.65):0);
  function knock(target,source,kind,blocked=false){
    if(target.hp<=0)return;
    const resistance=kind==='bossStandingMelee'?1:target.spec?.knockbackTaken??1;
    const dist=player.radius*2*kc.diameterFraction*kc[kind]*resistance*(blocked?kc.guard:1);
    if(pushBack(target,source,dist,kc.seconds))add('knockback',target,{kind,distance:dist,blocked});
  }
  function advanceKnockbacks(dt){
    recoiled.clear();
    for(const a of actors){
      const v=recoilStep(a,dt);if(!v)continue;
      recoiled.add(a);
      const r=sweepBody(a,v.x,v.z,solid,col.bounds,actors);
      a.x=r.x;a.z=r.z;
      // No facing reversal or Walk clip due to external motion.
    }
  }
  function stopDash(at=t){
    if(!dash)return;
    dash=null;nextWarts=at+dc.regrowthSeconds;
  }
  function updateWarts(){
    if(dash&&t+EPS>=dash.end)stopDash(dash.end);
    if(nextWarts!==null&&t+EPS>=nextWarts){nextWarts=null;regrownAt=t;player.defense=pc.defense;add('warts',player);}
  }
  function startDash(velocity,kind){
    if(dash||nextWarts!==null)return;
    const yaw=Math.hypot(velocity.x,velocity.z)>EPS?Math.atan2(velocity.x,velocity.z):player.yaw;
    dash={end:t+dc.seconds,yaw,used:false,kind};player.defense=pc.defense*dc.baldDefenseMultiplier;
    add('dash',player,{yaw,variant:kind});
  }
  function cancelCharge(){charge=null;}
  function chargeTick(input,velocity){
    // Cancel beats release when blur/cancel and up land on the same step.
    if(input.dashCancel){cancelCharge();return;}
    if(!charge&&input.dashPress&&!dash&&nextWarts===null)charge={start:t,ready:false};
    if(!charge)return;
    if(!charge.ready&&t-charge.start+EPS>=dc.chargeSeconds){
      charge.ready=true;add('charge-ready',player,{variant:'super'});
    }
    if(!input.dashRelease)return;
    const kind=charge.ready?'super':'normal';
    cancelCharge(); // Blocked releases are discarded, never buffered.
    if(!input.guard&&free(player.state)&&!recoiled.has(player)&&!player.knockback)startDash(velocity,kind);
  }
  function fireBeam(kind,targets,source,targetId){
    beam=startBeam(buddy,targets,t,lc);
    Object.assign(beam,{kind,source});
    buddy.yaw=buddy.prevYaw=beam.yaw;buddy.speed=0;buddy.swingResolved=true;enter(buddy,'BeamAttack',t,lc.seconds);
    add('beam',buddy,{yaw:beam.yaw,variant:kind,source,targetId});
  }
  function startCoop(){
    if(!dash||dash.used||beam)return;
    dash.used=true;fireBeam(dash.kind,[...enemies,...practice],'dash');
  }
  function rearmRescue(){
    if(rescueCfg&&player.hp>=player.maxHP*rescueCfg.rearmRatio)rescueUsed=false;
  }
  function tryRescue(){
    if(!rescueCfg||rescueUsed||beam||player.hp<=0||player.hp>player.maxHP*rescueCfg.triggerRatio)return;
    const target=closest();
    if(!target)return;
    rescueUsed=true;
    // Target selection is relative to Ibojitch; the ray still starts at Kirejitch.
    fireBeam('super',[target],'rescue',target.id);
  }
  function breakBox(c){solid=col.solids;add('box-break',c,{box:c.id});}
  function beamTick(dt){
    if(!beam)return;
    const active=beam, sample=(at)=>mouth(active,beamSocket(Math.min(1,Math.max(0,(at-active.start)/lc.seconds))));
    const lead=Math.max(t-dt,active.start),tail=Math.min(t,active.end);
    const hitOrigin=sample((lead+tail)/2);
    applyBeam({beam:active,origin:hitOrigin,walls:cfg.world.obstacles,crates,targets:[...enemies,...practice],config:active.kind==='super'?superBeamCfg:lc,from:lead,to:tail,onBreak:breakBox,
      onHit(e,amount,end,first){
        lastDamage={who:'enemy',kind:'beam',amount};
        if(first){
          e.flashUntil=t+.13;
          if(e.hp>EPS){
            if(beamCanShove(e))knock(e,hitOrigin,'beam');
            else e.beamFlinchAt=t;
          }
          add('beam-hit',e,{impactKind:'beam',height:isBoss(e)?1.62:.72});
        }
        if(e.spec&&e.hp<=EPS)finish(e);
      }
    });
    if(!beam)return;
    if(t+EPS>=active.end){beam=null;beamView=null;enter(buddy,'Idle',t);return;}
    const origin=sample(t);
    beamView={kind:active.kind,source:active.source,origin,len:beamReach(origin,active.dir,lc.range,cfg.world.obstacles,crates),yaw:active.yaw,
      remaining:active.end-t,progress:Math.max(0,(t-active.start)/lc.seconds),radius:lc.radius};
  }

  function meleeHit(enemy,a,{attack,who,dashVariant=null,standing=false}){
    const ec=enemy.spec,covering=enemy.state==='Guard'&&inSector(enemy,enemy.lockedYaw,a,Infinity,ec.guardAngle);
    const r=damage(enemy,{attack},t,{guard:covering,invulnerableSeconds:ec.invulnerable});
    lastDamage={who:enemy.id,...r};add(r.kind,enemy,{target:'enemy',amount:r.amount,who,impactKind:'punch',height:isBoss(enemy)?1.62:.74,dashBoost:Boolean(dashVariant),dashVariant});
    if(r.amount&&finish(enemy))return;
    if(r.amount||r.kind==='guard'){
      const kind=who==='buddy'?'buddy':dashVariant==='super'?'superDash':dashVariant?'dash':standing&&kc.standingMelee!=null?'standingMelee':'normal';
      // Heavy bosses only give ground when free to flinch. Never interrupt a committed attack.
      if(standing&&isBoss(enemy)){
        if(r.amount&&!covering&&canBossBeInterruptHit(enemy))knock(enemy,a,'bossStandingMelee');
      }else knock(enemy,a,kind,covering);
      if(standing&&kc.standingRecoil>0)knock(a,enemy,'standingRecoil',covering);
    }
    if(r.amount&&!covering){if(isBoss(enemy)){if(canBossBeInterruptHit(enemy))bossState(enemy,'Hit',t,ec.hitSeconds);}else if(enemy.state!=='Stagger')enter(enemy,'Hit',t,ec.hitSeconds);}
  }
  function playerStrike(){
    const candidates=enemies.filter(e=>e.hp>0&&strikeValid(player,e,pc,player.lockedYaw,hurtReach(e,pc.range)));
    const enemy=candidates.sort((a,b)=>distance(player,a)-distance(player,b))[0];
    const box=crates.filter(c=>c.hp>0&&inSector(player,player.lockedYaw,c,pc.range+Math.max(c.w,c.d)*.38,pc.attackAngle)&&
      !col.barriers(player,c,.001).some(o=>o.rect.source!==c)).sort((a,b)=>distance(player,a)-distance(player,b))[0];
    const dashVariant=dash?.kind??null,source={attack:player.attack*dashMultiplier(dashVariant)};
    add('swing',player,{hit:Boolean(enemy||box),who:'player'});
    if(box&&(!enemy||distance(player,box)<distance(player,enemy))){
      const amount=chipCrate(box,source.attack,t,breakBox);lastDamage={who:box.id,kind:'box',amount};add('box-hit',box,{amount,dashBoost:Boolean(dashVariant),dashVariant});return;
    }
    if(!enemy){lastDamage={who:'enemy',kind:'miss',amount:0};return;}
    meleeHit(enemy,player,{attack:source.attack,who:'player',dashVariant,standing:!dashVariant});
  }

  function spinStrike(){
    const spin=pc.spin;
    const targets=enemies.filter(e=>e.hp>0&&distance(player,e)<=hurtReach(e,spin.range)&&!col.barriers(player,e,.001).length);
    const boxes=crates.filter(c=>c.hp>0&&distance(player,c)<=spin.range+Math.max(c.w,c.d)*.38&&
      !col.barriers(player,c,.001).some(o=>o.rect.source!==c));
    const attack=player.attack*spin.powerMultiplier;
    add('swing',player,{hit:Boolean(targets.length||boxes.length),who:'player',variant:'spin'});
    for(const enemy of targets){meleeHit(enemy,player,{attack,who:'player'});if(finisherTarget)return;}
    for(const box of boxes){
      const amount=chipCrate(box,attack,t,breakBox);lastDamage={who:box.id,kind:'box',amount};add('box-hit',box,{amount,variant:'spin'});
    }
  }
  function launchUnpo(owner,lane,wave){
    const e=add('dounkos-launch',owner,{x:lane.x,y:lane.y,z:lane.z,yaw:lane.yaw,wave});
    unpoShots.push({...makeUnpoShot({lane,owner,attack:owner.attackSpec,t,wave}),id:e.id});
  }
  function tickUnpo(dt){
    for(let i=0;i<unpoShots.length;){
      const shot=unpoShots[i];
      if(shot.start===t){i++;continue;}
      const impact=stepUnpoShot(shot,dt,col,player);
      if(!impact){i++;continue;}
      unpoShots.splice(i,1);
      add('dounkos-burst',shot.owner,{x:shot.x,y:shot.y,z:shot.z,yaw:shot.yaw,wave:shot.wave,impact,shotId:shot.id});
      if(impact==='player'){
        const source={x:player.x-shot.dx,z:player.z-shot.dz};
        enemyStrike(shot.owner,shot.attack,{projectileSource:source});
        if(outcome)return;
      }
    }
  }
  function enemyStrike(enemy,attack=null,{fromContact=false,landing=null,projectileSource=null}={}){
    const ec=enemy.spec;
    const hit=projectileSource?true:landing?distance(landing,player)<=attack.range:attack?
      (fromContact||inSector(enemy,enemy.attackYaw,player,attack.range,attack.angle))&&!col.barriers(enemy,player,.001).length:
      strikeValid(enemy,player,ec,enemy.lockedYaw,reach(enemy,player));
    add('swing',enemy,{hit,who:'enemy'});
    if(!hit){lastDamage={who:'player',kind:'miss',amount:0};return;}
    const covering=player.state==='Guard'&&inSector(player,player.lockedYaw,projectileSource??enemy,Infinity,pc.guardAngle);
    const r=damage(player,attack?{attack:attack.damage}:enemy,t,{guard:covering,perfect:covering&&guard.valid(t),invulnerableSeconds:pc.invulnerable});
    lastDamage={who:'player',...r};add(r.kind,player,{target:'player',amount:r.amount,source:enemy.id,impactKind:projectileSource||landing?'missile':enemy.state==='Punch'||!attack?'punch':null,height:.71});
    if(r.kind==='just'){
      guard.consume();knock(enemy,player,'just');if(isBoss(enemy))bossStagger(enemy,t,add);else enter(enemy,'Stagger',t,ec.staggerSeconds);
    }else if((r.amount||r.kind==='guard')&&!finish(player)){
      knock(player,projectileSource??enemy,'enemy',covering);
      if(!covering){cancelCharge();stopDash();guard.consume();enter(player,'Hit',t,pc.hitSeconds);}
    }
  }
  function playerTick(input,dt){
    const pressed=guard.input(Boolean(input.guard),t);
    if(player.state==='Defeated')return;
    if(t+EPS>=player.end){
      if(player.state==='Hit')enter(player,'Stagger',t,pc.staggerSeconds);
      else if(timed.has(player.state))enter(player,'Idle',t);
    }
    if(player.state==='Guard'&&!input.guard)enter(player,'Idle',t);
    const velocity=screenVelocity(input,cfg.camera.yawDegrees,cfg.player.speed);
    chargeTick(input,velocity);
    if(free(player.state)){
      if(input.guard){
        stopDash();
        enter(player,'Guard',t);player.lockedYaw=player.yaw;guard.enter(pressed,t);
      }else if(input.attack&&!recoiled.has(player)&&!player.knockback){
        player.attackVariant=input.attack==='spin'&&pc.spin?'spin':'normal';
        const spin=player.attackVariant==='spin'?pc.spin:null;
        // Spin plants the player's feet; boost and movement stay with regular dash attacks.
        if(spin)stopDash();
        player.attackLength=spin?.length??(dash?dc.dashAttackLength:pc.attackLength);
        player.strikeStart=spin?.strikeStart??(dash?dc.dashStrikeStart:pc.strikeStart);
        player.strikeEnd=spin?.strikeEnd??(dash?dc.dashStrikeEnd:pc.strikeEnd);
        enter(player,'Attack',t,player.attackLength);player.lockedYaw=dash?dash.yaw:player.yaw;player.swingResolved=false;
      }else if(!dash){
        move(player,velocity,dt,cfg.player);
        const motion=player.speed>.075?'Walk':'Idle';if(motion!==player.state)enter(player,motion,t);
      }
    }
    if(dash){
      if(Math.hypot(velocity.x,velocity.z)>EPS)dash.yaw=Math.atan2(velocity.x,velocity.z);
      const v=forward(dash.yaw),speed=cfg.player.speed*dc.speedMultiplier;
      const contact=move(player,{x:v.x*speed,z:v.z*speed},dt,cfg.player);
      player.yaw=dash.yaw;
      if(player.state==='Attack')player.lockedYaw=dash.yaw;
      else if(player.state!=='Walk')enter(player,'Walk',t);
      if(contact.has(buddy))startCoop();
    }
    if(player.state==='Attack'&&!player.swingResolved){
      const age=t-player.stateSince;
      if(age+EPS>=player.strikeStart&&age<=player.strikeEnd+EPS){player.swingResolved=true;if(player.attackVariant==='spin')spinStrike();else playerStrike();}
    }
  }

  function allyTarget(yaw=null){
    let target=null,range=Infinity;
    for(const e of enemies){
      if(e.hp<=0)continue;
      const gap=distance(buddy,e);
      if(gap>=range||!strikeValid(buddy,e,ac,yaw??facing(buddy,e),hurtReach(e,ac.range)))continue;
      range=gap;target=e;
    }
    return target;
  }
  function allyStrike(){
    const e=allyTarget(buddy.lockedYaw);
    add('swing',buddy,{hit:Boolean(e),who:'buddy'});
    if(e)meleeHit(e,buddy,{attack:ac.attackBase*ac.attackRatio,who:'buddy'});
  }
  function buddyTick(dt,input){
    if(beam){buddyMode='BeamAttack';return;}
    if(dash&&distance(player,buddy)<=cfg.buddy.startDistance+cfg.player.speed*dc.speedMultiplier*dc.seconds){
      // Retain an existing attack if no contact yet, but freeze its motion slot.
      // The body contact path immediately cancels it and takes the beam branch.
      if(buddy.state!=='Attack'){buddyMode='Ready';if(buddy.state!=='Idle')enter(buddy,'Idle',t);return;}
    }
    const to=screenVelocity(input,cfg.camera.yawDegrees,cfg.player.speed);
    const speed=Math.hypot(to.x,to.z), gap=distance(player,buddy);
    if(speed>EPS&&gap<cfg.group.buddyYieldRange&&
       (to.x*(buddy.x-player.x)+to.z*(buddy.z-player.z))/Math.max(EPS,gap*speed)>.46)yieldUntil=t+cfg.group.buddyPassTime;
    const threat=closest(), threatNear=threat&&distance(threat,player)<3.6;
    const needsFollow=gap>=ac.returnDistance||t<yieldUntil;
    if(buddy.state==='Attack'){
      if(needsFollow||t+EPS>=buddy.end){
        buddy.swingResolved=true;enter(buddy,'Idle',t);
      }else{
        if(!dash&&!buddy.swingResolved&&t-buddy.stateSince+EPS>=ac.strikeAt){buddy.swingResolved=true;allyStrike();}
        buddyMode='Attack';return;
      }
    }
    if(t<yieldUntil||(threatNear&&gap>cfg.buddy.stopDistance)){
      const yaw=t<yieldUntil?(speed>EPS?Math.atan2(to.x,to.z):player.yaw):facing(player,threat);
      const candidate=s=>({x:player.x+s*Math.cos(yaw)*cfg.group.buddySide-Math.sin(yaw)*cfg.group.buddyFallBack,
        z:player.z-s*Math.sin(yaw)*cfg.group.buddySide-Math.cos(yaw)*cfg.group.buddyFallBack});
      const v=[side,-side].map(s=>({s,p:candidate(s)})).filter(o=>!col.solidAt(o.p,buddy.radius,actors.filter(a=>a!==buddy&&!(a.hp<=0)))&&
        !col.barriers(buddy,o.p,buddy.radius+.04).length).sort((a,b)=>distance(a.p,buddy)-distance(b.p,buddy))[0];
      if(v){side=v.s;move(buddy,toward(buddy,v.p,Math.min(cfg.buddy.speed,Math.max(0,(distance(buddy,v.p)-bc.arrive)/dt))),dt,cfg.buddy);}
      else if(t<yieldUntil&&gap>.01){
        const away=toward(player,buddy,1),f=cfg.buddy.speed;
        for(const s of [side,-side]){
          move(buddy,{x:(away.x*.24+away.z*s*.97)*f,z:(away.z*.24-away.x*s*.97)*f},dt,cfg.buddy);
          if(buddy.speed>.1){side=s;break;}
        }
      }
      buddyMode='Sidestep';
    }else{
      const v=follow.step(buddy,player,dt);move(buddy,v,dt,cfg.buddy);follow.movement(buddy.speed,dt);buddyMode=follow.state;
    }
    const state=buddy.speed>.075?'Walk':'Idle';if(state!==buddy.state)enter(buddy,state,t);
    if(state==='Idle'&&!needsFollow&&!dash&&t+EPS>=attackReady){
      const target=allyTarget();
      if(target){
        buddy.yaw=buddy.lockedYaw=facing(buddy,target);
        buddy.attackLength=ac.length;buddy.swingResolved=false;
        enter(buddy,'Attack',t,ac.length);buddyMode='Attack';
        attackReady=nextAllyAttack();
        add('buddy-attack',buddy,{targetId:target.id});
      }
    }
  }
  reset();
  return {reset,collisions:col,healPlayer,completeFinisher,cancelCharge,replaceEnemies,debugBoss,
    step(input,dt){
      if(!(dt>0)||finisherTarget)return;
      const boss=findBoss();
      if(boss?.state==='Enrage'){
        if(boss.hp<=0)finish(boss);else advanceEnrage(boss,t,dt);
        return;
      }
      if(boss?.state==='Defeat'){
        boss.clipProgress=Math.min(1,boss.clipProgress+dt/boss.spec.defeatSeconds);
        return;
      }
      input={x:0,y:0,...input};
      t+=dt;
      for(const a of actors){a.px=a.x;a.pz=a.z;a.prevYaw=a.yaw;a.speed=0;}
      if(outcome)return;
      rearmRescue();
      solid=col.solids;advanceKnockbacks(dt);updateWarts();playerTick(input,dt);
      if(outcome||finisherTarget||startEnrage(boss))return;
      if(cfg.scenario!=='beam'){
        const ctx={t,p:player,col,move,steer,emit:add,strike:enemyStrike,launchUnpo,sampleStaff,all,cfg};
        for(const e of enemies){
          if(e.bossKind==='dounkos'){if(e.hp>0)tickDounkos(e,ctx,dt,bossState);}
          else if(isBoss(e))bossTick(e,ctx,dt);else robotTick(e,ctx,dt);
          if(outcome||finisherTarget)return;
        }
      }
      tickUnpo(dt);if(outcome)return;
      tryRescue();
      beamTick(dt);if(!outcome&&!finisherTarget&&startEnrage(boss))return;
      if(!outcome&&!finisherTarget&&cfg.scenario!=='beam'){buddyTick(dt,input);if(!outcome&&!finisherTarget)startEnrage(boss);}
    },
    get finisherPending(){return finisherTarget?{targetId:finisherTarget.id,time:t}:null},
    get boss(){return findBoss()},get inEnrage(){return findBoss()?.state==='Enrage'},get time(){return t},get player(){return player},get buddy(){return buddy},get enemies(){return enemies},
    get enemy(){return closest()??enemies[0]},get living(){return enemies.filter(e=>e.hp>0).length},
    get unpoShots(){return unpoShots},get practice(){return practice},get crates(){return crates},get beam(){return beamView},get rescueUsed(){return rescueUsed},
    get charge(){
      const seconds=Math.max(0,t-(charge?.start??t));
      return {active:Boolean(charge),seconds,ready:charge?.ready??false,progress:charge?Math.min(1,seconds/Math.max(EPS,dc.chargeSeconds)):0};
    },
    get dash(){return {active:Boolean(dash),kind:dash?.kind??null,remaining:Math.max(0,(dash?.end??t)-t),
      warts:!dash&&nextWarts===null,regrownAt,regrowth:Math.max(0,(dash?dash.end+dc.regrowthSeconds:(nextWarts??t))-t),
      attackMultiplier:dashMultiplier(dash?.kind),defenseMultiplier:dash||nextWarts!==null?dc.baldDefenseMultiplier:1,combo:Boolean(dash?.used||beam)};},
    get distance(){return distance(player,buddy)},get aiState(){return beam?'BeamAttack':buddyMode},
    get outcome(){return outcome},get events(){return events},get lastDamage(){return lastDamage},
    get justOpen(){return player.state==='Guard'&&guard.valid(t)},get rearm(){return Math.max(guard.rearmAt-t,0)}
  };
}
