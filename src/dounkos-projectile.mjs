const EPS=1e-8;
export const unpoFlight=Object.freeze({speed:14,radius:.37,burstSeconds:.42});
const position=(from,to,t)=>({x:from.x+(to.x-from.x)*t,z:from.z+(to.z-from.z)*t});

function contactCircle(from,to,body,radius){
  const x=from.x-body.x,z=from.z-body.z,dx=to.x-from.x,dz=to.z-from.z;
  const c=x*x+z*z-radius*radius;
  if(c<=0)return 0;
  const a=dx*dx+dz*dz,b=x*dx+z*dz;
  const disc=b*b-a*c;
  if(a<EPS||disc<0)return Infinity;
  const entry=(-b-Math.sqrt(disc))/a;
  return entry>=0&&entry<=1?entry:Infinity;
}

export function unpoObstacle(from,to,col){
  const r=unpoFlight.radius;
  // Playfield gates are collision bounds rather than obstacle meshes.
  const b=col.bounds;
  if(!col.within(from,r))return 0;
  let wall=Infinity;
  for(const [k,min,max] of [['x',b.minX+r,b.maxX-r],['z',b.minZ+r,b.maxZ-r]]){
    if(to[k]<min-EPS)wall=Math.min(wall,(min-from[k])/(to[k]-from[k]));
    if(to[k]>max+EPS)wall=Math.min(wall,(max-from[k])/(to[k]-from[k]));
  }
  return Math.max(0,Math.min(wall,col.barriers(from,to,r)[0]?.t??Infinity));
}

export function makeUnpoShot({lane,owner,attack,t,wave}){
  return {x:lane.x,z:lane.z,y:lane.y,px:lane.x,pz:lane.z,yaw:lane.yaw,
    owner,attack,start:t,wave,length:lane.length,travel:0,dx:Math.sin(lane.yaw),dz:Math.cos(lane.yaw)};
}

export function stepUnpoShot(shot,dt,col,player){
  shot.px=shot.x;shot.pz=shot.z;
  const remaining=shot.length-shot.travel,travel=Math.min(remaining,unpoFlight.speed*dt);
  const to={x:shot.x+shot.dx*travel,z:shot.z+shot.dz*travel};
  const wall=unpoObstacle(shot,to,col);
  const touch=player.hp>0?contactCircle(shot,to,player,player.radius+unpoFlight.radius):Infinity;
  const impact=wall<=1&&wall<=touch?'obstacle':touch<=1?'player':travel>=remaining-EPS?'range':null;
  const f=Math.min(1,wall,touch);
  Object.assign(shot,position(shot,to,f));shot.travel+=travel*f;
  return impact;
}
