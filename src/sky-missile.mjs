// Monolith's game-only sky attack. All timings are for telegraph readability.
export const skyTiming=Object.freeze({rise:.55,lock:1.35,end:2.35,altitude:7.4});
const cap=p=>Math.max(0,Math.min(1,p));
const lerp=(a,b,p)=>a+(b-a)*p;
const smooth=p=>p*p*(3-2*p);
export function skyStart(b,p){
  return {fromX:b.x,fromZ:b.z,fromY:2.65,x:p.x,z:p.z,locked:false,lockFrom:null,age:0};
}
function trackPose(m,time){
  const rise=cap(time/skyTiming.rise);
  const t=.44*smooth(cap((time-skyTiming.rise)/(skyTiming.lock-skyTiming.rise)));
  return {x:lerp(m.fromX,m.x,t),z:lerp(m.fromZ,m.z,t),y:lerp(m.fromY,skyTiming.altitude,smooth(rise))};
}
export function skyPosition(m,age=m.age){
  if(!m.lockFrom||age<skyTiming.lock)return trackPose(m,age);
  const u=cap((age-skyTiming.lock)/(skyTiming.end-skyTiming.lock));
  return {x:lerp(m.lockFrom.x,m.x,u),z:lerp(m.lockFrom.z,m.z,u),y:lerp(m.lockFrom.y,.18,u)};
}
export function skyStep(m,p,age){
  m.age=age;
  if(m.locked)return false;
  m.x=p.x;m.z=p.z;
  if(age+1e-7<skyTiming.lock)return false;
  m.lockFrom=trackPose(m,skyTiming.lock);m.locked=true;
  return true;
}
