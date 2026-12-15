// Scenery only: the battle still advances using the original zone triggers.
export function planIndustrialLayout({bounds,zones},obstacles=[]){
  const restIndex=zones.findIndex(zone=>zone.kind==='rest');
  if(restIndex<0)throw new Error('Industrial layout requires a rest zone');
  const end=zones[restIndex].enter-1.25;
  const waves=zones.slice(0,restIndex).filter(zone=>zone.kind==='wave');
  let from=bounds.minZ;
  const sections=waves.map((zone,i)=>{
    const to=i===waves.length-1?end:zone.exit+2;
    if(!(to>from))throw new Error('Invalid industrial section order: '+zone.id);
    const section={zone,from,to,props:obstacles.filter(o=>o.districtProp&&o.z>=from&&o.z<to)};
    from=to;
    return section;
  });
  return {end,sections};
}
