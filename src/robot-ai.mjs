import {distance,facing} from './combat-rules.mjs';
import {angleDelta} from './simulation.mjs';
const EPS=1e-7;
export const enter=(a,state,t,d=Infinity)=>{a.state=state;a.stateSince=t;a.end=t+d;};
export const reach=(a,p)=>a.radius+p.radius+a.spec.weaponReach;
const toward=(a,b)=>{const d=distance(a,b);return d>EPS?{x:(b.x-a.x)/d,z:(b.z-a.z)/d}:{x:0,z:0};};
const rotate=(v,angle)=>({x:v.x*Math.cos(angle)+v.z*Math.sin(angle),z:v.z*Math.cos(angle)-v.x*Math.sin(angle)});

export function robotTick(a,ctx,dt){
  const {t,p,col,move,steer,emit,strike,all,cfg}=ctx, c=a.spec;
  if(a.hp<=0||a.state==='Defeated')return;
  if(t+EPS>=a.end){
    switch(a.state){
      case 'AttackWindup':
        enter(a,'Attack',t,c.activeSeconds);strike(a);return;
      case 'Attack': enter(a,'Recovery',t,c.recoverSeconds);return;
      case 'Hit': case 'Stagger': case 'Recovery': case 'Guard':
        a.readyAt=t+c.rethink+(a.order%5)*cfg.group.thinkJitter; a.strafeUntil=t+c.strafeSeconds;enter(a,'Chase',t);break;
    }
  }
  if(!['Idle','Chase','Strafe'].includes(a.state))return;
  const gap=distance(a,p), direct=toward(a,p), yaw=facing(a,p);
  const clear=!col.barriers(a,p,.025).length;
  if(a.state==='Idle'){
    if(gap>c.noticeDistance)return;
    a.readyAt=t+c.rethink+(a.order%5)*cfg.group.thinkJitter;
    a.strafeUntil=t+c.strafeSeconds;
    enter(a,'Chase',t);emit('notice',a);
  }
  const canStrike=gap<=reach(a,p)&&clear;
  // A robot keeps its attack slot through the start of recovery, giving the
  // player a readable break even when several other robots are in reach.
  const hasAttackSlot=()=>all().filter(o=>o!==a&&o.spec&&o.type!=='boss'&&o.hp>0&&
    (o.state==='AttackWindup'||o.state==='Attack'||
      (o.state==='Recovery'&&t-o.stateSince+EPS<(cfg.group.robotAttackBreather??0)))).length<
    (cfg.group.maxRobotAttackers??Infinity);

  const front=Math.abs(angleDelta(p.yaw,facing(p,a)))<cfg.group.scoutFront;
  if(t+EPS>=a.readyAt&&canStrike){
    if(c.guardReduction&&t>=a.guardAt&&front){
      a.yaw=a.lockedYaw=yaw;enter(a,'Guard',t,c.guardSeconds);
      a.guardAt=t+c.guardSeconds+c.guardCooldown;emit('enemy-guard',a);return;
    }
    if(!(c.strafeSeconds&&front&&t<a.strafeUntil)&&hasAttackSlot()){
      a.yaw=a.lockedYaw=yaw;enter(a,'AttackWindup',t,c.telegraphSeconds);emit('telegraph',a);return;
    }
  }
  const side=a.order%2===0?1:-1;
  const scout=c.strafeSeconds&&front&&clear&&gap<cfg.group.scoutRadius&&t<a.strafeUntil;
  const others=all();
  const lane=gap>reach(a,p)&&others.some(o=>o!==a&&o!==p&&o.hp>0&&
    (o.x-a.x)*direct.x+(o.z-a.z)*direct.z>0&&distance(a,o)<a.radius+o.radius+cfg.group.laneAhead&&
    Math.abs((o.x-a.x)*direct.z-(o.z-a.z)*direct.x)<a.radius+o.radius);
  const next=scout||lane?'Strafe':'Chase';
  if(a.state!==next)enter(a,next,t);
  if(canStrike&&!scout){steer(a,yaw,c,dt);return;}
  const route=col.barriers(a,p,a.radius+.045)[0];
  let desired=scout?rotate(direct,side*(gap>reach(a,p)?1.08:1.69)):lane?rotate(direct,side*1.01):direct;
  if(route){
    const r=route.rect,m=a.radius+.19;
    if(!a.corner||distance(a,a.corner)<.19||t>=a.routeAt){
      const corners=[[r.minX-m,r.minZ-m],[r.maxX+m,r.minZ-m],[r.minX-m,r.maxZ+m],[r.maxX+m,r.maxZ+m]];
      a.corner=corners.map(([x,z])=>({x,z})).filter(q=>!col.solidAt(q,a.radius)&&!col.barriers(a,q,a.radius+.018).length)
        .sort((q,s)=>(distance(a,q)+distance(q,p))-(distance(a,s)+distance(s,p)))[0]??null;
      a.routeAt=t+cfg.group.routeSeconds;
    }
    if(a.corner)desired=toward(a,a.corner);
  }else a.corner=null;
  if(a.blockedFor>cfg.group.blockedSeconds||(!route&&lane)){
    if(t>=a.avoidUntil){
      a.avoidSide=a.blockedFor>cfg.group.blockedSeconds?-a.avoidSide:side;
      a.avoidUntil=t+cfg.group.avoidSeconds;
    }
  }
  if(t<a.avoidUntil&&!scout)desired=rotate(desired,a.avoidSide*(route?.rect?.source?.kind?1.07:1.38));
  const speed=cfg.player.speed*c.speedMultiplier;
  move(a,{x:desired.x*speed,z:desired.z*speed},dt,c);
  a.blockedFor=a.speed<speed*.22?a.blockedFor+dt:0;
  if(a.speed<.075)steer(a,yaw,c,dt);
}

