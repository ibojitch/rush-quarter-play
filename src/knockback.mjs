const EPS=1e-8;
// Replace a weaker simultaneous shove, never add velocities. Count elapsed
// travel budget even if a wall stopped the actual movement.
export function pushBack(target,source,dist,seconds){
  if(!(dist>EPS&&seconds>EPS))return 0;
  const dx=target.x-source.x,dz=target.z-source.z,len=Math.hypot(dx,dz);
  if(len<=EPS)return 0;
  const prior=target.knockback;
  if(prior&&prior.budget>=dist-EPS)return 0;
  const remaining=dist-(prior?.spent??0);
  if(remaining<=EPS)return 0;
  target.knockback={x:dx/len,z:dz/len,time:0,seconds,distance:remaining,budget:dist,spent:prior?.spent??0};
  return dist;
}
// Integrated quadratic ease-out: exact total distance for any timestep.
export function recoilStep(target,dt){
  const k=target.knockback;if(!k)return null;
  const a=k.time/k.seconds;
  k.time=Math.min(k.time+dt,k.seconds);
  const b=k.time/k.seconds, n=k.distance*(b-a)*(2-a-b);
  k.spent+=n;
  if(b>=1-EPS)target.knockback=null;
  return {x:k.x*n,z:k.z*n};
}
