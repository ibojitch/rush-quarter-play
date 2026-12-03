const EPS=1e-8;
export const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
export const facing=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
export function inSector(a,yaw,b,range,angleDegrees){
  const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
  return length<=range+EPS&&(length<EPS||(dx*Math.sin(yaw)+dz*Math.cos(yaw))/length>=Math.cos(angleDegrees*Math.PI/360)-EPS);
}
export const makeVitals=c=>({hp:c.maxHP,maxHP:c.maxHP,attack:c.attack,defense:c.defense,guardReduction:c.guardReduction,invulnerableUntil:-Infinity,flashUntil:-Infinity});
export function damage(target,source,now,{guard=false,perfect=false,invulnerableSeconds=0}={}){
  if(target.hp<=0)return {kind:'defeated',amount:0};
  if(now+EPS<target.invulnerableUntil)return {kind:'invulnerable',amount:0};
  if(perfect)return {kind:'just',amount:0};
  const base=Math.max(0,source.attack-target.defense);
  const nominal=Math.round(base*(guard?1-target.guardReduction:1));
  const amount=Math.min(target.hp,nominal);
  target.hp=Math.max(0,target.hp-amount);
  if(amount>0){target.flashUntil=now+.17;if(!guard)target.invulnerableUntil=now+invulnerableSeconds;}
  return {kind:guard?'guard':'hit',amount};
}
export function createGuardControl(cfg){
  let previous=false,rearmAt=0,windowUntil=-Infinity;
  return {
    input(held,now){
      const press=held&&!previous;
      if(previous&&!held){rearmAt=Math.max(rearmAt,now+cfg.guardRearm);windowUntil=-Infinity;}
      previous=held;return press;
    },
    enter(pressed,now){windowUntil=pressed&&now+EPS>=rearmAt?now+cfg.perfectWindow:-Infinity;},
    valid(now){return previous&&now<=windowUntil+EPS;},
    consume(){windowUntil=-Infinity;},
    get rearmAt(){return rearmAt;},get windowUntil(){return windowUntil;}
  };
}
