import {distance,facing} from './combat-rules.mjs';
import {obstacleBox} from './collision.mjs';
const EPS=1e-8;
export function makeCrates(specs){return specs.map(o=>({...o,hp:o.maxHP,brokenAt:null}));}
export function rayRect(origin,dir,box,range){
  let lo=0,hi=range;
  for(const [k,min,max] of [['x',box.minX,box.maxX],['z',box.minZ,box.maxZ]]){
    if(Math.abs(dir[k])<EPS){if(origin[k]<min-EPS||origin[k]>max+EPS)return Infinity;continue;}
    const a=(min-origin[k])/dir[k],b=(max-origin[k])/dir[k];
    lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
    if(hi<lo-EPS)return Infinity;
  }
  return lo;
}
export function circleEntry(origin,dir,body,range,radius=body.radius){
  const dx=body.x-origin.x,dz=body.z-origin.z,along=dx*dir.x+dz*dir.z;
  const side=dx*dir.z-dz*dir.x;
  if(Math.abs(side)>radius+EPS)return Infinity;
  const edge=Math.sqrt(Math.max(0,radius*radius-side*side));
  if(along+edge<-EPS||along-edge>range+EPS)return Infinity;
  return Math.max(0,along-edge);
}
export function startBeam(buddy,targets,t,config){
  const nearest=targets.filter(e=>e.hp>EPS).reduce((a,b)=>!a||distance(buddy,b)<distance(buddy,a)?b:a,null);
  const yaw=nearest&&distance(buddy,nearest)>EPS?facing(buddy,nearest):buddy.yaw;
  return {x:buddy.x,z:buddy.z,yaw,dir:{x:Math.sin(yaw),z:Math.cos(yaw)},start:t,end:t+config.seconds,hits:new Set()};
}
export function mouth(beam,socket={x:0,y:1.45,z:.3}){
  const {x,z}=beam.dir;
  return {x:beam.x+z*socket.x+x*socket.z,y:socket.y,z:beam.z-x*socket.x+z*socket.z};
}
function blockers(origin,dir,range,walls,crates){
  const rows=[];
  for(const b of walls){const at=rayRect(origin,dir,obstacleBox(b),range);if(Number.isFinite(at))rows.push({at});}
  for(const c of crates)if(c.hp>EPS){const at=rayRect(origin,dir,obstacleBox(c),range);if(Number.isFinite(at))rows.push({at,crate:c});}
  return rows.sort((a,b)=>a.at-b.at||Number(Boolean(a.crate))-Number(Boolean(b.crate)));
}
export function beamReach(origin,dir,range,walls,crates){return blockers(origin,dir,range,walls,crates)[0]?.at??range;}
export function chipCrate(crate,nominal,time,onBreak=()=>{}){
  if(crate.hp<=EPS||nominal<=0)return 0;
  const applied=Math.min(nominal,crate.hp);
  crate.hp-=applied;
  if(crate.hp<=EPS){crate.hp=0;crate.brokenAt=time;onBreak(crate);}
  return applied;
}
// Within a fixed simulation tick split the interval exactly at each break.
// Every target before the active blocker receives DPS only for its exposure.
export function applyBeam({beam,origin,walls,crates,targets,config,from,to,onHit=()=>{},onBreak=()=>{}}){
  let now=Math.max(from,beam.start);
  const end=Math.min(to,beam.end);
  const {range,dps,radius}=config;
  const hits=targets.map(e=>({e,at:circleEntry(origin,beam.dir,e,range,e.radius+radius)})).sort((a,b)=>a.at-b.at);
  while(end-now>EPS){
    const blocker=blockers(origin,beam.dir,range,walls,crates)[0];
    const stop=blocker?.at??range;
    const span=blocker?.crate?Math.min(end-now,blocker.crate.hp/dps):end-now;
    for(const {e,at} of hits){
      if(!Number.isFinite(at)||at>stop+EPS||(blocker&&at>=stop-EPS)||e.hp<=EPS)continue;
      const amount=Math.min(e.hp,dps*span);
      e.hp-=amount;if(e.hp<EPS)e.hp=0;
      onHit(e,amount,now+span,!beam.hits.has(e));beam.hits.add(e);
    }
    now+=span;
    if(blocker?.crate)chipCrate(blocker.crate,dps*span,now,onBreak);
  }
  return beamReach(origin,beam.dir,range,walls,crates);
}
export function sweptContact(a,b,other,radius){
  const length=distance(a,b);
  if(length<EPS)return distance(a,other)<=radius+EPS;
  return Number.isFinite(circleEntry(a,{x:(b.x-a.x)/length,z:(b.z-a.z)/length},other,length,radius));
}

