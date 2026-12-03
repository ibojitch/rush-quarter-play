import {createCollision} from './collision.mjs';
import {createBuddyBrain} from './buddyAI.mjs';
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const smooth=(rate,dt)=>1-Math.exp(-rate*dt);
export const angleDelta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
export function movementBasis(yawDegrees){
  const a=yawDegrees*Math.PI/180;
  return {forward:{x:-Math.sin(a),z:Math.cos(a)},right:{x:-Math.cos(a),z:-Math.sin(a)}};
}
export function screenVelocity(input,yawDegrees,speed){
  const basis=movementBasis(yawDegrees), m=Math.max(1,Math.hypot(input.x,input.y));
  return {x:(basis.right.x*input.x+basis.forward.x*input.y)*speed/m,
    z:(basis.right.z*input.x+basis.forward.z*input.y)*speed/m};
}
function spawn(point,c){return {...point,px:point.x,pz:point.z,yaw:c.spawnYaw,prevYaw:c.spawnYaw,speed:0,radius:c.radius};}
function advance(actor,vel,other,cfg,collisions,dt){
  actor.px=actor.x;actor.pz=actor.z;actor.prevYaw=actor.yaw;
  const delta=collisions.move(actor,vel.x*dt,vel.z*dt,cfg.radius,other);
  actor.speed=Math.hypot(delta.x,delta.z)/dt;
  if(actor.speed>.025){
    const target=Math.atan2(delta.x,delta.z);
    actor.yaw+=angleDelta(actor.yaw,target)*smooth(cfg.turnRate,dt);
  }
}
export function createSimulation(cfg){
  const collisions=createCollision(cfg.world), brain=createBuddyBrain(cfg.buddy,collisions);
  let player,buddy;
  function reset(){player=spawn(cfg.world.start.player,cfg.player);buddy=spawn(cfg.world.start.buddy,cfg.buddy);brain.reset();}
  reset();
  return {collisions,reset,
    step(input,dt){
      if(!(dt>0))return;
      advance(player,screenVelocity(input,cfg.camera.yawDegrees,cfg.player.speed),buddy,cfg.player,collisions,dt);
      advance(buddy,brain.step(buddy,player,dt),player,cfg.buddy,collisions,dt);
      brain.movement(buddy.speed,dt);
    },
    get player(){return player;},get buddy(){return buddy;},get aiState(){return brain.state;},
    get distance(){return Math.hypot(player.x-buddy.x,player.z-buddy.z);}
  };
}
export function interpolate(actor,t){
  return {x:actor.px+(actor.x-actor.px)*t,z:actor.pz+(actor.z-actor.pz)*t,
    yaw:actor.prevYaw+angleDelta(actor.prevYaw,actor.yaw)*t};
}
