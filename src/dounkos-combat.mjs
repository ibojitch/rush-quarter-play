import {distance,facing} from './combat-rules.mjs';
import {unpoFlight} from './dounkos-projectile.mjs';
const EPS=1e-7;
export const castTiming=Object.freeze({release:.875,second:1.475,end:1.875,settle:.43});
export const dounkosRoom=Object.freeze({minX:-12,maxX:12,minZ:94,maxZ:133});
export const labVats=[-9.4,9.4].flatMap(x=>[98,103,108.1,116,124,131].map(z=>[x,z]));
export const labZones=[
  {id:'lab-entry',label:'LAB ENTRY',subtitle:'培養槽の通路',enter:99,exit:109,kind:'wave',
    roster:[['standard',-2.9,104],['standard',2.9,104],['scout',0,106.8]]},
  {id:'dounkos',label:'BOSS AREA',subtitle:'魔導科学者 ドウンコス',enter:112,exit:133,kind:'boss',bossKind:'dounkos',
    roster:[['boss',0,121.4]]}
];
export function makeDounkosSpec(base){
  return {...base,label:'魔導科学者 ドウンコス',radius:.89,maxHP:340,attack:26,defense:7,
    enrageThreshold:.5,enrageSeconds:0,noticeDistance:15,turnRate:7.5,knockbackTaken:0,
    speedMultiplier:.37,approachGap:3.25,rethink:.22,castRange:9.5,
    phase2:{attackMultiplier:1.15,speedMultiplier:1.18,windupMultiplier:1,recoveryMultiplier:1},
    attackPatterns:{Cast:{shape:'projectile',damage:26,windup:castTiming.release,active:.11,recovery:castTiming.end-castTiming.release,range:12,halfWidth:unpoFlight.radius,angle:0,clip:[.875,.985,1.875]}}};
}
function aim(b,p,sampleStaff,release){
  const bossYaw=facing(b,p), spec=b.spec.attackPatterns.Cast;
  const origin=sampleStaff?.(b,bossYaw,release)??{x:b.x,y:.9,z:b.z};
  return {...origin,bossYaw,yaw:facing(origin,p),length:spec.range,halfWidth:spec.halfWidth};
}
export function beginDounkosCast(b,t,p,emit,sampleStaff){
  if(b.hp<=0||b.attackStage||!['Idle','Approach','Hit','Stagger','Overheat'].includes(b.state))return false;
  const active={...b.spec.attackPatterns.Cast,damage:Math.round(b.spec.attackPatterns.Cast.damage*(b.phase===2?b.spec.phase2.attackMultiplier:1))};
  const lane=aim(b,p,sampleStaff,castTiming.release);
  b.state='Cast';b.stateSince=t;b.end=t+castTiming.end+castTiming.settle;
  Object.assign(b,{attackStage:'windup',attackSpec:active,attackYaw:lane.yaw,lockedYaw:lane.bossYaw,yaw:lane.bossYaw,
    cast:{start:t,double:b.phase===2,next:0,lanes:[{...lane,at:t+castTiming.release}]},clipProgress:0,swingResolved:false});
  emit('boss-attack',b,{attack:'Cast',shape:'projectile',wave:1,at:t+castTiming.release});
  return true;
}
export function dounkosPhaseTwo(b,t,emit){
  if(b.phase!==1||b.hp<=0)return false;
  b.phase=2;
  b.phaseBannerUntil=t+1.32;
  emit('boss-phase-live',b,{phase:2,duration:1.32});
  // Keep the current attack and its promised danger lanes intact. The next cast changes.
  return true;
}
export function tickDounkos(b,ctx,dt,idle){
  const {t,p,col,move,steer,emit,launchUnpo,sampleStaff,cfg}=ctx;
  if(b.cast){
    const cast=b.cast,age=t-cast.start;
    b.clipProgress=Math.min(1,age/castTiming.end);
    const next=cast.lanes[cast.next];
    b.attackStage=next?'windup':'recovery';
    b.recovery=next?0:Math.max(0,b.end-t);
    if(next&&t+EPS>=next.at){
      cast.next++;
      b.attackCount++;
      b.attackYaw=next.yaw;b.lockedYaw=b.yaw=next.bossYaw;
      launchUnpo(b,next,cast.next);
      if(cast.double&&cast.next===1){
        const second=aim(b,p,sampleStaff,castTiming.second);
        b.lockedYaw=b.yaw=second.bossYaw;
        cast.lanes.push({...second,at:cast.start+castTiming.second});
        emit('boss-attack',b,{attack:'Cast',shape:'projectile',wave:2,at:cast.start+castTiming.second});
      }
      b.attackStage=cast.next<cast.lanes.length?'windup':'recovery';
    }
    if(t+EPS>=b.end){idle(b,'Idle',t);b.readyAt=t+b.spec.rethink;}
    return;
  }
  if(!['Idle','Approach'].includes(b.state)){
    if(t+EPS<b.end)return;
    idle(b,'Idle',t);b.readyAt=t+b.spec.rethink;
  }
  const gap=distance(b,p), spec=b.spec;
  if(gap>spec.noticeDistance){if(b.state!=='Idle')idle(b,'Idle',t);return;}
  const yaw=facing(b,p), los=!col.barriers(b,p,.02).length;
  if(los&&gap<=spec.castRange&&t+EPS>=b.readyAt){beginDounkosCast(b,t,p,emit,sampleStaff);return;}
  if(gap>spec.approachGap){
    if(b.state!=='Approach')idle(b,'Approach',t);
    const speed=cfg.player.speed*spec.speedMultiplier*(b.phase===2?spec.phase2.speedMultiplier:1);
    move(b,{x:Math.sin(yaw)*speed,z:Math.cos(yaw)*speed},dt,spec);
  }else{
    if(b.state!=='Idle')idle(b,'Idle',t);
    steer(b,yaw,spec,dt);
  }
}
