export function dropChance(settings,type,hp,maxHP){
  const rule=settings.drops[type];
  if(!rule)return 0;
  return Math.min(1,Math.max(0,rule.chance*(hp<=maxHP*settings.rescueThreshold?settings.rescueMultiplier:1)));
}

function closestPoint(a,b,p){
  const x=b.x-a.x,z=b.z-a.z,length=x*x+z*z;
  const t=length?Math.max(0,Math.min(1,((p.x-a.x)*x+(p.z-a.z)*z)/length)):0;
  return {x:a.x+t*x,z:a.z+t*z};
}

// Reads one copy of each battle event. Neither enemies nor the companion
// call collect; drops never become obstacles or damage targets.
export function createHealing(settings,{random=Math.random}={}){
  const items=new Map(), seen=new Set();
  const containers=new Map(settings.containers.map(c=>[c.id,c.healItem]));
  let lastEvent=0;
  function ingest(events,player){
    for(const e of events){
      if(e.id<=lastEvent)continue;
      lastEvent=e.id;
      let key,kind,type,loc=e,chance=null;
      if(e.type==='box-break'){
        key='container:'+e.actorId;kind=containers.get(e.actorId);
      }else if(e.type==='robot-down'){
        key='robot:'+e.actorId;type=e.enemyType;kind=settings.drops[type]?.kind;
      }else if(e.type==='boss-impact'&&e.attack==='UnpoMissile'&&e.landing&&settings.missileDrop){
        key='missile:'+e.id;loc=e.landing;kind=settings.missileDrop.kind;chance=settings.missileDrop.chance;
      }
      if(!kind||seen.has(key))continue;
      seen.add(key);
      if(type)chance=dropChance(settings,type,e.playerHP??player.hp,player.maxHP);
      if(chance!==null&&random()>=chance)continue;
      items.set(key,{id:key,kind,x:loc.x,z:loc.z});
    }
  }
  function collect(player,canReach,heal){
    if(player.hp<=0||player.hp>=player.maxHP)return;
    const from={x:player.px??player.x,z:player.pz??player.z};
    const radius=settings.pickupRadius+(player.radius??0);
    for(const [id,item] of items){
      if(player.hp>=player.maxHP)break;
      const p=closestPoint(from,player,item);
      if((p.x-item.x)**2+(p.z-item.z)**2>radius*radius||!canReach(p,item))continue;
      if(heal(settings.items[item.kind].hp,{kind:item.kind,itemId:id}))items.delete(id);
    }
  }
  return {ingest,collect,items:()=>Array.from(items.values()),
    reset(cursor=0){lastEvent=cursor;items.clear();seen.clear();}};
}
