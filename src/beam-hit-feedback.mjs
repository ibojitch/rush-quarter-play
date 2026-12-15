const mobileStates=new Set(['Idle','Chase','Strafe','Recovery','Hit','Stagger']);

// An ongoing attack or guard keeps its original position and timing.
export const beamCanShove=a=>Boolean(a.spec&&a.type!=='boss'&&mobileStates.has(a.state));

export function beamHitRoll(a,t){
  if(!(a.hp>0)||!Number.isFinite(a.beamFlinchAt))return 0;
  const u=(t-a.beamFlinchAt)/.16;
  if(u<0||u>=1)return 0;
  return .042*Math.sin(u*Math.PI*2)*(1-u);
}
