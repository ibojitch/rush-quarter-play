import {distance, facing, inSector} from './combat-rules.mjs';
import {skyStart,skyStep} from './sky-missile.mjs';
import {enter} from './robot-ai.mjs';
const EPS=1e-7;
const cap=x=>Math.max(0,Math.min(1,x));
const dir=yaw=>({x:Math.sin(yaw),z:Math.cos(yaw)});
const alive=b=>b.hp>0&&b.state!=='FinisherHold'&&b.state!=='Defeat';

export function clearBossAttack(b){
  b.attackStage=null;b.attackSpec=null;b.attackYaw=null;b.missile=null;b.skyMissile=null;b.cast=null;b.recovery=0;
}
export function bossState(b,state,t,duration=Infinity){
  clearBossAttack(b);enter(b,state,t,duration);b.clipProgress=0;
  b.defense=b.spec.defense*(state==='Stagger'?b.spec.staggerDefenseMultiplier:state==='Overheat'?b.spec.overheatDefenseMultiplier:1);
}
export function prepBoss(b){
  Object.assign(b,{phase:1,attackCount:0,attacksSinceHeat:0,attackStage:null,attackSpec:null,
    clipProgress:0,recovery:0,attackYaw:null,readyAt:0,guardAt:1.6,missileAt:0,missile:null,skyMissileAt:0,skyMissile:null,lastAttack:null});
}
export function bossAttack(b,name,t,p,emit){
  const pattern=b.spec.attackPatterns[name];
  if(!pattern||!alive(b)||b.state==='Enrage'||pattern.phase2Only&&b.phase!==2)return false;
  const phase=b.phase===2?b.spec.phase2:{windupMultiplier:1,recoveryMultiplier:1,attackMultiplier:1};
  const a={...pattern,
    windup:pattern.windup*phase.windupMultiplier,recovery:pattern.recovery*phase.recoveryMultiplier,
    damage:Math.round(pattern.damage*phase.attackMultiplier)};
  bossState(b,name,t,a.windup);
  const yaw=facing(b,p);
  Object.assign(b,{attackSpec:a,attackStage:'windup',attackYaw:yaw,lockedYaw:yaw,yaw,swingResolved:false,lastAttack:name});
  if(a.shape==='landing'){
    b.missile={x:p.x,z:p.z,fromX:b.x,fromZ:b.z,progress:0};
    b.missileAt=t+a.cooldown;
  }else if(a.shape==='sky'){
    b.skyMissile=skyStart(b,p);b.skyMissileAt=t+a.cooldown;
  }
  emit('boss-attack',b,{attack:name,shape:a.shape,radius:a.range,angle:a.angle});
  return true;
}
export function bossEnrage(b,t,emit){
  if(b.phase!==1||!alive(b))return false;
  bossState(b,'Enrage',t,b.spec.enrageSeconds);
  b.phase=2;b.enrageElapsed=0;
  emit('boss-enrage',b,{phase:2,duration:b.spec.enrageSeconds});return true;
}
export function advanceEnrage(b,t,dt){
  b.enrageElapsed+=dt;b.clipProgress=cap(b.enrageElapsed/b.spec.enrageSeconds);
  if(b.enrageElapsed+EPS>=b.spec.enrageSeconds)bossState(b,'Idle',t);
}
export function bossOverheat(b,t,emit){
  b.attacksSinceHeat=0;
  bossState(b,'Overheat',t,b.spec.overheatSeconds);
  emit('boss-overheat',b,{duration:b.spec.overheatSeconds});
}
export function bossStagger(b,t,emit){
  bossState(b,'Stagger',t,b.spec.staggerSeconds);
  emit('boss-stagger',b,{duration:b.spec.staggerSeconds});
}
export function canBossBeInterruptHit(b){
  return !b.attackStage&&!['Guard','Stagger','Overheat','Enrage','FinisherHold','Defeat'].includes(b.state);
}
function steerCharge(b,ctx,dt){
  ctx.steer(b,facing(b,ctx.p),{turnRate:4.1},dt);
  b.attackYaw=b.lockedYaw=b.yaw;
}
function activeWindow(b,ctx,dt){
  const {p,t,col,move,strike,emit}=ctx, a=b.attackSpec, name=b.state, age=t-b.stateSince;
  const point=b.attackStage==='windup'?0:b.attackStage==='active'?1:2;
  const start=point===0?0:a.clip[point-1], span=point===0?a.windup:point===1?a.active:a.recovery;
  b.clipProgress=(start+(a.clip[point]-start)*cap(age/span))/a.clip[2];
  b.recovery=b.attackStage==='recovery'?Math.max(0,b.end-t):0;
  if(b.attackStage==='windup'){
    if(a.shape==='charge'){
      steerCharge(b,ctx,dt);
    }
    if(a.shape==='sky'){b.skyMissile.x=p.x;b.skyMissile.z=p.z;}
    if(t+EPS<b.end)return;
    enter(b,name,t,a.active);
    b.attackStage='active';b.clipProgress=a.clip[0]/a.clip[2];
    b.attackCount++;b.attacksSinceHeat++;
    if(a.shape==='landing'||a.shape==='sky'){
      if(a.shape==='sky')b.skyMissile=skyStart(b,p);
      emit('boss-launch',b,{attack:name});return;
    }
    emit('boss-impact',b,{attack:name,shape:a.shape,radius:a.range,angle:a.angle});
    if(a.shape!=='charge'){
      b.swingResolved=true;strike(b,a);return;
    }
  }
  if(b.attackStage==='active'){
    if(a.shape==='sky'){
      const missile=b.skyMissile;
      if(skyStep(missile,p,Math.min(age,a.active)))emit('boss-sky-lock',b,{x:missile.x,z:missile.z});
      if(t+EPS<b.end)return;
      if(!b.swingResolved){
        b.swingResolved=true;
        emit('boss-impact',b,{attack:name,shape:a.shape,radius:a.range,landing:{x:missile.x,z:missile.z}});
        strike(b,a,{landing:missile});if(!b.attackStage)return;
      }
    }
    if(a.shape==='landing'){
      b.missile.progress=cap(age/a.active);
      if(t+EPS<b.end)return;
      if(!b.swingResolved){
        b.swingResolved=true;
        const {x,z}=b.missile;
        emit('boss-impact',b,{attack:name,shape:a.shape,radius:a.range,angle:a.angle,landing:{x,z}});
        strike(b,a,{landing:b.missile});if(!b.attackStage)return;
      }
    }
    if(a.shape==='charge'){
      if(t+EPS<b.end){
        const v=dir(b.attackYaw), vx=v.x*a.speed,vz=v.z*a.speed;
        // Existing continuous body sweep handles fast contact with players, friend and walls.
        const x=b.x,z=b.z,contact=move(b,{x:vx,z:vz},dt,b.spec);b.yaw=b.attackYaw;
        const close=distance(b,p)<=b.radius+p.radius+.10&&inSector(b,b.attackYaw,p,Infinity,86);
        const sideways=Math.abs((p.x-b.x)*v.z-(p.z-b.z)*v.x);
        if(!b.swingResolved&&(close||contact.has(p))&&sideways<=a.halfWidth+p.radius*.32&&!col.barriers(b,p,.01).length){
          b.swingResolved=true;strike(b,a,{fromContact:true});if(!b.attackStage)return;
        }
        if(((b.x-x)*v.x+(b.z-z)*v.z)/dt>a.speed*.08||contact.has(p))return;
        // A solid wall or other body ended the run early; start the recovery clip from the actual stride point.
        b.recoverStart=b.clipProgress*a.clip[2];
      }else b.recoverStart=a.clip[1];
    }else{
      if(t+EPS<b.end)return;
      b.recoverStart=a.clip[1];
    }
    enter(b,name,t,a.recovery);b.attackStage='recovery';b.recovery=a.recovery;return;
  }
  if(b.attackStage==='recovery'){
    const shot=b.recoverStart??a.clip[1];b.clipProgress=(shot+(a.clip[2]-shot)*cap(age/a.recovery))/a.clip[2];
    if(t+EPS>=b.end){
      if(b.attacksSinceHeat>=b.spec.overheatEvery)bossOverheat(b,t,emit);
      else{bossState(b,'Idle',t);b.readyAt=t+b.spec.rethink;}
    }
  }
}
function choose(b,ctx,gap){
  const {t,p,col,emit}=ctx, s=b.spec,a=s.attackPatterns;
  const yaw=facing(b,p), front=inSector(b,b.yaw,p,Infinity,s.guardAngle);
  const sky=a.SkyMissile;
  if(sky&&b.lastAttack!=='SkyMissile'&&t>=b.skyMissileAt&&gap>=sky.minRange&&gap<=sky.castRange)
    return bossAttack(b,'SkyMissile',t,p,emit);
  const clear=!col.barriers(b,p,.02).length;
  if(!clear)return false;
  const missile=a.UnpoMissile;
  if(missile&&b.phase===2&&b.lastAttack!=='UnpoMissile'&&t>=b.missileAt&&gap<=missile.castRange)
    return bossAttack(b,'UnpoMissile',t,p,emit);
  if(front&&gap<3.35&&b.attackCount>0&&t>=b.guardAt){
    bossState(b,'Guard',t,s.guardSeconds);
    b.guardAt=t+s.guardCooldown;b.lockedYaw=b.yaw=yaw;
    emit('enemy-guard',b,{boss:true});return true;
  }
  const close=gap<=a.Punch.range*.93, withinSpin=gap<=a.SpinAttack.range*.94, withinSlam=gap<=a.GroundSlam.range*.94;
  const pref=close?['Punch','SpinAttack','GroundSlam']:withinSpin?['SpinAttack','GroundSlam']:withinSlam?['GroundSlam','Charge']:['Charge'];
  let order=pref;
  if(b.phase===2&&close&&b.attackCount%3===1)order=['GroundSlam','SpinAttack','Punch'];
  if(gap>a.Charge.range+b.radius+p.radius-.2)return false;
  // Only charge when the target isn't already in the turner's blind point.
  if(gap<s.approachGap)order=order.filter(n=>n!=='Charge');
  const selected=order.find(n=>n!==b.lastAttack);
  return selected?bossAttack(b,selected,t,p,emit):false;
}
export function bossTick(b,ctx,dt){
  if(!alive(b)||b.state==='Enrage')return;
  const {t,p,col,steer,move,emit,cfg}=ctx, s=b.spec;
  if(b.attackStage){activeWindow(b,ctx,dt);return;}
  if(Number.isFinite(b.end)&&t+EPS>=b.end){
    if(b.attacksSinceHeat>=s.overheatEvery&&b.state!=='Overheat'){bossOverheat(b,t,emit);return;}
    bossState(b,'Idle',t);b.readyAt=t+s.rethink;
  }
  if(!['Idle','Approach'].includes(b.state)){
    if(Number.isFinite(b.end))b.clipProgress=cap((t-b.stateSince)/Math.max(EPS,b.end-b.stateSince));
    return;
  }
  const gap=distance(b,p);
  if(gap>s.noticeDistance){if(b.state!=='Idle')bossState(b,'Idle',t);return;}
  if(t>=b.readyAt&&choose(b,ctx,gap))return;
  const speed=cfg.player.speed*s.speedMultiplier*(b.phase===2?s.phase2.speedMultiplier:1);
  const blocked=col.barriers(b,p,b.radius+.03).length>0;
  const yaw=facing(b,p);
  if(gap>s.approachGap){
    if(b.state!=='Approach')bossState(b,'Approach',t);
    const v=dir(yaw+(blocked?(b.avoidSide||1)*1.12:0));
    move(b,{x:v.x*speed,z:v.z*speed},dt,s);
    b.blockedFor=b.speed<speed*.12?b.blockedFor+dt:0;
    if(b.blockedFor>.50){b.blockedFor=0;b.avoidSide=-(b.avoidSide||1);}
  }else{
    if(b.state!=='Idle')bossState(b,'Idle',t);
    steer(b,yaw,s,dt);
  }
  b.clipProgress=(b.clipProgress+dt/(b.state==='Approach'?1.2:2))%1;
}
