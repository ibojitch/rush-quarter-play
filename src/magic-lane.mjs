// A fixed rectangle, expanded by the player's circular body. Draw the exact rectangle.
export function intersectLane(lane,point,radius=0){
  const s=Math.sin(lane.yaw), c=Math.cos(lane.yaw), dx=point.x-lane.x,dz=point.z-lane.z;
  const x=dx*c-dz*s,z=dx*s+dz*c;
  const ex=Math.max(0,Math.abs(x)-lane.halfWidth);
  const ez=Math.max(0,-z,z-lane.length);
  return ex*ex+ez*ez<=radius*radius+1e-8;
}
