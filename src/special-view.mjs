import * as T from 'three';
import {clamp} from './simulation.mjs';
import {chargeVisual as cv} from './charge-visual-config.mjs';
function mesh(parent,geometry,material){const m=new T.Mesh(geometry,material);parent.add(m);return m;}
const glow=(color,opacity=1)=>new T.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1,toneMapped:false});
function crateMesh(scene,c){
  const root=new T.Group();root.position.set(c.x,0,c.z);scene.add(root);
  const wood=new T.MeshStandardMaterial({color:0xad7544,roughness:.88});
  const trim=new T.MeshStandardMaterial({color:c.healItem?0x62e6a2:0xe5b480,roughness:.81,emissive:c.healItem?0x105d37:0,emissiveIntensity:.65});
  const steel=new T.MeshStandardMaterial({color:0x523927,roughness:.90});
  const cut=(w,h,d,m,x,y,z)=>{const o=mesh(root,new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);return o;};
  cut(c.w,c.h,c.d,wood,0,c.h/2,0);
  for(const x of [-.43,.43])for(const z of [-.43,.43])cut(.11,c.h+.04,.11,trim,x*c.w,c.h/2,z*c.d);
  for(const z of [-.507,.507]){
    for(const y of [.16,c.h-.16])cut(c.w*.92,.11,.025,steel,0,y,z*c.d);
    const rail=cut(c.w*.87,.105,.033,trim,0,c.h/2,z*c.d);rail.rotation.z=z*c.d>0?.68:-.68;
  }
  if(c.healItem){
    const medical=glow(0xc4ffe0);
    cut(.40,.025,.095,medical,0,c.h+.016,0);
    cut(.095,.025,.40,medical,0,c.h+.016,0);
  }
  const ring=mesh(scene,new T.RingGeometry(.23,.26,24),glow(0xffcf91,.7));ring.rotation.x=-Math.PI/2;
  ring.position.set(c.x,.033,c.z);ring.visible=false;
  return {root,wood,ring};
}
export function addSpecialView(scene,config){
  const boxes=new Map(config.crates.map(c=>[c.id,crateMesh(scene,c)]));
  const practice=(config.practiceTargets??[]).map(d=>{
    const root=new T.Group();scene.add(root);root.position.set(d.x,0,d.z);
    const stand=mesh(root,new T.CylinderGeometry(.20,.36,.22,12),glow(0x9aabba));stand.position.y=.11;
    const peg=mesh(root,new T.CylinderGeometry(.07,.07,.95,8),glow(0x426c9f));peg.position.y=.58;
    const sign=mesh(root,new T.DodecahedronGeometry(.42,0),glow(0x8ce7ef));sign.position.y=1.14;
    const bar=mesh(root,new T.BoxGeometry(.87,.064,.064),glow(0x071a37));bar.position.set(0,1.69,0);
    const hp=mesh(root,new T.BoxGeometry(.82,.054,.067),glow(0x8df5eb));hp.position.set(0,1.69,0);
    return {root,hp,sign};
  });

  const rays=new T.Group();scene.add(rays);
  const cyl=new T.CylinderGeometry(1,1,1,12,1,true);
  const halo=mesh(rays,cyl,glow(0xff5696,.38));
  const body=mesh(rays,cyl,glow(0xff76bc,.79));
  const core=mesh(rays,cyl,glow(0xffdfef));
  for(const a of [halo,body,core]){a.rotation.x=Math.PI/2;}
  const veil=mesh(rays,cyl,glow(cv.beamHalo,.24));veil.rotation.x=Math.PI/2;
  veil.material.blending=T.AdditiveBlending;veil.material.side=T.DoubleSide;
  const socket=mesh(rays,new T.SphereGeometry(.15,12,8),glow(0xffb9d9));
  const impact=mesh(rays,new T.SphereGeometry(.12,10,7),glow(0xffd9ec,.80));
  const ground=mesh(rays,new T.PlaneGeometry(1,1),glow(0xff5f9f,.29));ground.rotation.x=-Math.PI/2;
  rays.visible=false;
  const dashCircle=mesh(scene,new T.RingGeometry(.56,.68,36),glow(0xafe8ff,.68));
  dashCircle.rotation.x=-Math.PI/2;dashCircle.visible=false;
  const aura=mesh(scene,new T.RingGeometry(.68,.97,42),glow(cv.dashGold,.5));
  aura.rotation.x=-Math.PI/2;aura.visible=false;
  const trailGeo=new T.SphereGeometry(1,12,8);
  const trail=Array.from({length:cv.trailCount},()=>{
    const o=mesh(scene,trailGeo,glow(cv.dashGold,.55));o.visible=false;
    o.material.blending=T.AdditiveBlending;return {o,born:-Infinity};
  });
  let nextTrail=0,head=0,lastTime=-Infinity,beamKind=null,visualRadius=0,logicRadius=0;
  const debugBeam=mesh(scene,new T.PlaneGeometry(1,1),glow(0xffffff,.18));debugBeam.rotation.x=-Math.PI/2;
  function render(battle,debug){
    for(const c of battle.crates){
      const {root,wood,ring}=boxes.get(c.id),age=c.brokenAt===null?0:battle.time-c.brokenAt;
      const shrink=c.hp>0?1:clamp(1-age/.28,0,1);
      root.visible=shrink>.01;root.scale.setScalar(shrink);
      wood.color.setHex(c.hp/c.maxHP>.5?0xad7544:0x8e5436);
      ring.visible=debug&&c.hp>0;
    }
    battle.practice.forEach((d,i)=>{
      const o=practice[i],ratio=d.hp/d.maxHP;
      o.root.visible=d.hp>0;o.hp.scale.x=ratio;o.hp.position.x=-.41*(1-ratio);
      o.sign.material.color.setHex(d.flashUntil>battle.time?0xffb9d9:0x8ce7ef);
    });

    const b=battle.beam, p=battle.player, t=battle.time;
    if(t<lastTime||t===0){
      for(const e of trail){e.born=-Infinity;e.o.visible=false;}
      nextTrail=t;head=0;
    }
    lastTime=t;
    const superBeam=b?.kind==='super',superDash=battle.dash.kind==='super'&&battle.dash.active;
    beamKind=b?(superBeam?'super':'normal'):null;
    visualRadius=b?b.radius*(superBeam?cv.beamVisualScale:1):0;
    logicRadius=b?.radius??0;
    rays.visible=Boolean(b);debugBeam.visible=Boolean(b)&&debug;
    if(b){
      const {origin,yaw,len,radius}=b, pulse=1+.11*Math.sin(battle.time*42);
      rays.position.set(origin.x,origin.y,origin.z);rays.rotation.y=yaw;
      socket.scale.setScalar(pulse);
      halo.material.color.setHex(superBeam?cv.beamHalo:0xff5696);
      body.material.color.setHex(superBeam?cv.beamBody:0xff76bc);
      core.material.color.setHex(superBeam?cv.beamCore:0xffdfef);
      ground.material.color.setHex(superBeam?cv.beamHalo:0xff5f9f);
      impact.material.color.setHex(superBeam?cv.beamCore:0xffd9ec);
      socket.material.color.setHex(superBeam?cv.beamCore:0xffb9d9);
      veil.visible=superBeam;
      if(superBeam){
        veil.position.z=len/2;veil.scale.set(visualRadius*1.26,len,visualRadius*1.26);
        veil.material.opacity=.18+.08*pulse;
        socket.scale.setScalar(pulse*1.44);
      }
      for(const [item,width] of [[halo,visualRadius],[body,visualRadius*.68],[core,visualRadius*.27]]){
        item.position.z=len/2;item.scale.set(width,len,width);
      }
      impact.position.z=len;impact.visible=len<config.beam.range-.01;impact.scale.setScalar(superBeam?pulse*1.5:pulse);
      ground.position.set(0,.027-origin.y,len/2);ground.scale.set(visualRadius*2.25,len,1);
      debugBeam.position.set(origin.x+Math.sin(yaw)*len/2,.033,origin.z+Math.cos(yaw)*len/2);
      debugBeam.rotation.order='YXZ';debugBeam.rotation.y=yaw;debugBeam.scale.set(radius*2,len,1);
    }
    dashCircle.visible=battle.dash.active;dashCircle.position.set(p.x,.045,p.z);
    dashCircle.material.color.setHex(superDash?cv.dashGold:0xafe8ff);
    aura.visible=superDash;
    if(superDash){
      aura.position.set(p.x,.051,p.z);
      aura.scale.setScalar(1.04+.12*Math.sin(t*30));
      aura.material.opacity=.45+.12*Math.sin(t*32);
      if(t+1e-6>=nextTrail){
        const e=trail[head++%trail.length];e.born=t;
        e.o.position.set(p.x,p.radius*.86,p.z);e.o.rotation.y=p.yaw;
        nextTrail=t+cv.trailSpacing;
      }
    }
    for(const e of trail){
      const age=t-e.born;e.o.visible=age>=0&&age<cv.trailSeconds;
      if(e.o.visible){
        const f=age/cv.trailSeconds;
        e.o.scale.set(.43+.24*f,.24+.13*f,.54+.38*f);
        e.o.material.opacity=.48*(1-f)**1.5;
      }
    }
  }
  return {render,get preview(){return {beamVisible:rays.visible,beamDrawLength:halo.scale.y,beamKind,beamVisualRadius:visualRadius,beamLogicRadius:logicRadius,superDashAura:aura.visible,dashAfterimages:trail.filter(e=>e.o.visible).length,
      cratesVisible:[...boxes.values()].filter(c=>c.root.visible).length};}};
}

