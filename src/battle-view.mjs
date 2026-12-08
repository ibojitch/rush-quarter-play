import * as T from 'three';
import {clamp} from './simulation.mjs';
import {chargeVisual as cv} from './charge-visual-config.mjs';
const palette={circle:0x83fbd8,guard:0x7edaff,swing:0xfde39f,miss:0xf6d08b,hit:0xff916e,just:0xb8ffde,'robot-down':0xe6d68c,victory:0xe6d68c,defeat:0xb0bddd};
const contactFX={
  punch:{color:0xffdc86,life:.23,spread:.68,lift:.34,stretch:1.35},
  beam:{color:0xff76e0,life:.29,spread:.80,lift:.44,stretch:2.9},
  missile:{color:0xffac4d,life:.34,spread:1.18,lift:.73,stretch:1.48},
  'super-hit':{color:cv.hitGold,life:cv.hitDuration,spread:1.30,lift:.48,stretch:2.0}
};
function mesh(g,m,p,x=0,y=0,z=0){const a=new T.Mesh(g,m);a.position.set(x,y,z);p.add(a);return a;}
export function sector(scene,range,arc,color,opacity){
  const half=arc*Math.PI/360, positions=[0,0,0], indices=[], outline=[0,0,0];
  for(let i=0;i<=32;i++){
    const a=-half+2*half*i/32;const x=Math.sin(a)*range,z=Math.cos(a)*range;
    positions.push(x,0,z);outline.push(x,.002,z);
    if(i)indices.push(0,i,i+1);
  }
  outline.push(0,0,0);
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setIndex(indices);
  const ringG=new T.BufferGeometry();ringG.setAttribute('position',new T.Float32BufferAttribute(outline,3));
  const fill=new T.MeshBasicMaterial({color,transparent:true,opacity,side:T.DoubleSide,depthWrite:false});
  const edge=new T.LineBasicMaterial({color,transparent:true,opacity:Math.min(.92,opacity+.47)});
  const root=new T.Group();root.add(new T.Mesh(geometry,fill),new T.Line(ringG,edge));root.visible=false;scene.add(root);
  return {root,set(a,vis,yaw,rise=.038){root.visible=vis;root.position.set(a.x,rise,a.z);root.rotation.y=yaw;},
    style(color,alpha){fill.color.setHex(color);fill.opacity=alpha;edge.color.setHex(color);edge.opacity=Math.min(.95,alpha+.43);}};
}
export function addBattleView(scene,cfg,playerView){
  const pc=cfg.battle.player;
  const playerAttack=sector(scene,pc.range,pc.attackAngle,0xffdf8b,.20);
  const spinArc=pc.spin&&sector(scene,pc.spin.range,360,0xddafff,.24);
  const playerGuard=sector(scene,1.47,pc.guardAngle,0x84daf8,.12);
  const da=sector(scene,pc.range,pc.attackAngle,0x90e8e1,.12);
  const dg=sector(scene,1.63,pc.guardAngle,0xb7a7f0,.11);
  const hudFx=new T.Group();scene.add(hudFx);
  const pool=Array.from({length:8},()=>{
    const o=mesh(new T.RingGeometry(.81,1,40),new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide,transparent:true,depthWrite:false}),hudFx);
    const burst=new T.Group();hudFx.add(burst);burst.visible=false;
    const sparkMat=new T.MeshBasicMaterial({color:0xfff197,transparent:true,opacity:0,depthWrite:false,toneMapped:false});
    const sparks=Array.from({length:6},(_,i)=>{
      const s=mesh(new T.OctahedronGeometry(.12,0),sparkMat,burst);
      s.rotation.y=i*Math.PI/3;s.scale.set(1,.46,2.0);return s;
    });
    o.rotation.x=-Math.PI/2;o.visible=false;return {o,burst,sparks,sparkMat,id:-1,born:0,kind:''};
  });
  let seen=0;
  function absorb(events){
    for(const e of events){
      if(e.id<=seen)continue;seen=e.id;
      const superHit=e.dashVariant==='super'&&(e.type==='hit'||e.type==='box-hit')&&e.amount>0;
      const contact=superHit?'super-hit':(e.type==='hit'&&e.amount>0||e.type==='beam-hit')?e.impactKind:null;
      if(!contact&&!['hit','guard','just','robot-down','victory','defeat'].includes(e.type))continue;
      const slot=pool.find(p=>!p.o.visible)??pool.reduce((a,b)=>a.born<b.born?a:b);
      slot.id=e.id;slot.born=e.time;slot.kind=superHit?'super-hit':e.type;slot.contact=contact;
      slot.o.position.set(e.x,.055,e.z);
      slot.o.material.color.setHex(contactFX[contact]?.color??palette[e.type]);slot.o.visible=true;
      slot.burst.position.set(e.x,e.height??.62,e.z);slot.burst.visible=Boolean(contact);
      if(contact)slot.sparkMat.color.setHex(contactFX[contact].color);
    }
  }
  const skinMats=new Set(playerView.skinned.flatMap(o=>Array.isArray(o.material)?o.material:[o.material]));
  function render(battle,tween,debug){
    const p=battle.player,t=battle.time;
    const playerAge=t-p.stateSince, playerActive=p.state==='Attack'&&playerAge>=(p.strikeStart??pc.strikeStart)-.03&&playerAge<=(p.strikeEnd??pc.strikeEnd)+.03;
    playerAttack.set(p,playerActive&&p.attackVariant!=='spin',p.lockedYaw,.047);
    spinArc?.set(p,playerActive&&p.attackVariant==='spin',0,.049);
    playerGuard.set(p,p.state==='Guard',p.lockedYaw,.044);
    playerGuard.style(battle.justOpen?0xc6ffe8:0x81cfee,battle.justOpen?.29:.13);
    da.set(p,debug,p.state==='Attack'?p.lockedYaw:p.yaw,.054);
    dg.set(p,debug,p.state==='Guard'?p.lockedYaw:p.yaw,.056);
    playerView.group.rotation.z=p.state==='Defeated'?-.92:p.state==='Hit'?.15:p.state==='Stagger'?.065:0;
    for(const m of skinMats){if(m.emissive&&!playerView.wartMats?.has(m)){m.emissive.setHex(p.flashUntil>t?0x9e271c:0);m.emissiveIntensity=p.flashUntil>t?.52:0;}}
    absorb(battle.events);
    for(const s of pool)if(s.o.visible){
      const strong=s.kind==='super-hit',fx=contactFX[s.contact];
      const age=t-s.born,max=fx?.life??(s.kind==='just'?.53:.36), v=clamp(age/max,0,1);
      s.o.visible=v<1;
      s.o.scale.setScalar(strong?.43+v*2.32:(s.kind==='just'?.28:.29)+v*(s.kind==='just'?1.77:1.12));
      s.burst.visible=Boolean(fx)&&v<1;
      if(s.burst.visible){
        s.sparkMat.opacity=.9*(1-v);
        s.sparks.forEach((spark,i)=>{
          const a=i*Math.PI/3+s.id*.29,r=.14+fx.spread*v*(.88+.12*(i%3));
          spark.position.set(Math.sin(a)*r,fx.lift*4*v*(1-v),Math.cos(a)*r);
          spark.rotation.y=a;spark.scale.set(1,.52,fx.stretch);
        });
      }
      s.o.material.opacity=(strong?.94:s.kind==='just'?.92:.67)*(1-v);
    }
  }
  return {render,reset(){seen=0;for(const s of pool)s.o.visible=s.burst.visible=false;},
    get preview(){return {guard:playerGuard.root.visible,debugArcs:[da,dg].filter(x=>x.root.visible).length,rings:pool.filter(p=>p.o.visible).length,superHitVisible:pool.some(p=>p.burst.visible&&p.contact==='super-hit'),hitBursts:pool.filter(p=>p.burst.visible).map(p=>p.contact)};}};
}
