const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function createBuddyBrain(config,collision){
  let following=false, waypoint=null, stuck=0, retry=0, state='Idle';
  const clear=(a,b,r)=>!collision.barriers(a,b,r).length;
  function makeWaypoint(from,goal,rect){
    const e=config.radius+config.avoidPadding;
    const corners=[
      {x:rect.minX-e,z:rect.minZ-e},{x:rect.maxX+e,z:rect.minZ-e},
      {x:rect.maxX+e,z:rect.maxZ+e},{x:rect.minX-e,z:rect.maxZ+e}
    ].filter(p=>collision.within(p,config.radius)&&!collision.solidAt(p,config.radius));
    const nodes=[from,...corners,goal], len=nodes.length, cost=Array(len).fill(Infinity), first=Array(len).fill(-1), visited=new Set();
    const r=config.radius+.022;
    cost[0]=0;
    for(let count=0;count<len;count++){
      let i=-1;
      for(let j=0;j<len;j++)if(!visited.has(j)&&(i<0||cost[j]<cost[i]))i=j;
      if(i<0||!Number.isFinite(cost[i])||i===len-1)break;
      visited.add(i);
      for(let j=1;j<len;j++){
        const w=cost[i]+dist(nodes[i],nodes[j]);
        if(w<cost[j]&&clear(nodes[i],nodes[j],r)){cost[j]=w;first[j]=i===0?j:first[i];}
      }
    }
    if(first[len-1]>0&&first[len-1]<len-1)return nodes[first[len-1]];
    return corners.filter(p=>clear(from,p,config.radius)).sort((a,b)=>dist(a,goal)-dist(b,goal))[0]??null;
  }
  function step(actor,player,dt){
    const range=dist(actor,player), stop=config.stopDistance;
    retry=Math.max(0,retry-dt);
    if(following&&range<=stop){following=false;waypoint=null;stuck=0;}
    if(!following&&range>=config.startDistance)following=true;
    if(!following){state='Idle';return {x:0,z:0};}
    const routes=collision.barriers(actor,player,config.radius+.018);
    if(!routes.length)waypoint=null;
    else if(!waypoint||dist(actor,waypoint)<=config.waypointReached||
        (stuck>config.stuckSeconds&&retry===0)){
      waypoint=makeWaypoint(actor,player,routes[0].rect);stuck=0;retry=config.rerouteSeconds;
    }
    const goal=waypoint??player, d=dist(goal,actor);
    state=waypoint?'Detour':routes.length?'Blocked':'Follow';
    if(d<1e-5)return {x:0,z:0};
    let speed=waypoint?config.speed:Math.min(config.speed,Math.max(config.minFollowSpeed,
      config.speed*(range-stop)/config.slowBand));
    if(!waypoint)speed=Math.min(speed,Math.max(0,range-stop)/dt);
    else speed=Math.min(speed,d/dt);
    return {x:(goal.x-actor.x)*speed/d,z:(goal.z-actor.z)*speed/d};
  }
  return {step,movement(speed,dt){stuck=speed<.10?stuck+dt:0;},reset(){following=false;waypoint=null;stuck=0;retry=0;state='Idle';},get state(){return state;}};
}
