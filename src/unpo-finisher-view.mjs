import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {assetUrl} from './asset-url.mjs?v=cast-refresh-1';

export const unpoTiming=Object.freeze({pass:.19,beam:.48,hit:.83,caption:1.10,end:2.37});
const clamp=x=>Math.max(0,Math.min(1,x));
const between=(t,a,b)=>clamp((t-a)/(b-a));
const ease=x=>x*x*(3-2*x);
const yaw=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const up=new T.Vector3(0,1,0);
const light=color=>new T.MeshBasicMaterial({color,transparent:true,depthWrite:false,toneMapped:false});
const twirl=Math.PI*(3-Math.sqrt(5));
const trailMax=8,sparkMax=22;

function streaks(count){
  const o=new T.InstancedMesh(new T.OctahedronGeometry(1),light(0xffffff),count);
  // Coordinates are world-space and entirely cinematic; do not use stale instance bounds.
  o.frustumCulled=false;o.count=0;
  o.instanceMatrix.setUsage(T.DynamicDrawUsage);return o;
}

export function addUnpoFinisher(scene){
  const root=new T.Group(),crystal=new T.Group();
  const placeholder=new T.Mesh(new T.DodecahedronGeometry(.56),new T.MeshStandardMaterial({
    color:0xe69c35,emissive:0xa3510d,emissiveIntensity:.65,flatShading:true
  }));
  const beam=new T.Mesh(new T.CylinderGeometry(1,1,1,10,1,true),light(0xff55ad));
  beam.material.side=T.DoubleSide;
  const core=new T.Mesh(beam.geometry,light(0xffe4ef));
  const ring=new T.Mesh(new T.RingGeometry(.88,1,48),light(0xffbd56));
  const echo=new T.Mesh(ring.geometry,light(0xffe48a));
  for(const r of [ring,echo])r.rotation.x=-Math.PI/2;
  const flash=new T.Mesh(new T.IcosahedronGeometry(1,0),light(0xffe6a6));
  const muzzle=new T.Mesh(flash.geometry,light(0xff73c0));
  const muzzleCore=new T.Mesh(flash.geometry,light(0xfff2cf));
  const trail=streaks(trailMax),sparks=streaks(sparkMax);
  crystal.add(placeholder);root.add(crystal,beam,core,ring,echo,flash,muzzle,muzzleCore,trail,sparks);scene.add(root);
  root.visible=false;
  let loaded=false,activePhase='idle';
  const ready=new GLTFLoader().loadAsync(assetUrl('./assets/unpo-finisher.glb')).then(({scene:model})=>{
    model.rotation.x=-Math.PI/2; // Source GLB stores the spiral with +Z up.
    const box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3());
    const scale=1.12/size.y;
    if(!Number.isFinite(scale)||scale<=0)return;
    model.scale.setScalar(scale);
    model.position.copy(box.getCenter(new T.Vector3())).multiplyScalar(-scale);
    crystal.add(model);placeholder.visible=false;loaded=true;
  }).catch(()=>{}); // A missing optional asset must never block the finisher.

  function pose(time,target,basis){
    const {forward:f,right:r}=basis;
    const actor=(side,back)=>({x:target.x-back*f.x+side*r.x,z:target.z-back*f.z+side*r.z});
    const p=actor(-1.38,3.22),b=actor(1.25,3.50);
    p.yaw=yaw(p,time<unpoTiming.pass+.1?b:target);
    b.yaw=yaw(b,target);
    const back=2.10;
    return {p,b,target,focus:{x:target.x-back*f.x,z:target.z-back*f.z},
      swing:between(time,.05,.38),beamPose:between(time,.21,.98)};
  }
  const origin=new T.Vector3(),destination=new T.Vector3(),hand=new T.Vector3(),delta=new T.Vector3();
  const point=new T.Vector3(),previous=new T.Vector3(),beamEnd=new T.Vector3(),front=new T.Vector3();
  const dummy=new T.Object3D(),tint=new T.Color();
  function shaft(o,end,radius,opacity){
    delta.subVectors(end,origin);
    const len=delta.length();
    o.visible=len>.035&&opacity>.015;
    if(!o.visible)return;
    o.position.copy(origin).addScaledVector(delta,.5);
    o.quaternion.setFromUnitVectors(up,delta.multiplyScalar(1/len));
    o.scale.set(radius,len,radius);o.material.opacity=opacity;
  }
  function crystalAt(time,out){
    const {pass,beam,hit}=unpoTiming;
    if(time>=beam)return out.copy(origin).lerp(destination,between(time,beam,hit)**1.45);
    const f=ease(between(time,pass,beam));
    out.copy(hand).lerp(origin,f);
    out.y+=.38*Math.sin(Math.PI*f)+.18*ease(between(time,0,pass))*(1-f);
    return out;
  }
  function addStreak(batch,index,position,axis,width,length,color){
    dummy.position.copy(position);dummy.quaternion.setFromUnitVectors(up,axis);
    dummy.scale.set(width,length,width);dummy.updateMatrix();
    batch.setMatrixAt(index,dummy.matrix);batch.setColorAt(index,color);
  }
  function batchDone(batch,count,opacity){
    batch.count=count;batch.visible=count>0;batch.material.opacity=opacity;
    if(count){batch.instanceMatrix.needsUpdate=true;batch.instanceColor.needsUpdate=true;}
  }
  function goldTrail(time){
    const {pass,beam,hit}=unpoTiming;
    let count=0;
    for(let i=0;i<trailMax;i++){
      const age=.043+i*.026,t=time-age;
      if(t<pass||t>=hit||time>=hit+.10)continue;
      crystalAt(t,point);crystalAt(Math.max(pass,t-.022),previous);
      delta.subVectors(point,previous);
      const length=delta.length();
      if(length<.007)continue;
      const weight=1-i/trailMax;
      tint.setHex(t<beam?0xffbd48:0xffdf72).multiplyScalar(.52+.48*weight);
      addStreak(trail,count++,point,delta.multiplyScalar(1/length),.053*weight+.018,.10+.14*weight,tint);
    }
    batchDone(trail,count,.86*(1-between(time,hit,hit+.10)));
  }
  function hitSparks(age){
    if(age<0||age>=.42){batchDone(sparks,0,0);return;}
    for(let i=0;i<sparkMax;i++){
      const angle=i*twirl,speed=2.6+(i%6)*.61,lift=1.9+(i%5)*.54;
      const x=Math.cos(angle)*speed+front.x*2.6,z=Math.sin(angle)*speed+front.z*2.6;
      point.copy(destination);point.x+=x*(age+.024);point.z+=z*(age+.024);
      point.y+=lift*(age+.024)-7*age*age;
      delta.set(x,Math.max(-3,lift-14*age),z).normalize();
      const f=1-age/.42;
      tint.setHex(i%4===0?0xfff0bd:i%4===1?0xff8461:0xffbe55);
      addStreak(sparks,i,point,delta,.023+.032*f,.081+.17*f,tint);
    }
    batchDone(sparks,sparkMax,(1-age/.42)**.75);
  }
  function groundWave(o,age,delay,duration,radius,height,target){
    const t=age-delay,u=clamp(t/duration);
    o.visible=t>=0&&u<1;
    if(!o.visible)return;
    o.position.set(target.x,height,target.z);
    o.scale.setScalar(.48+(radius-.48)*(1-(1-u)**1.55));
    o.material.opacity=(1-u)**1.2*.82;
  }
  function draw(time,shot,socket,chest){
    if(!shot){root.visible=false;activePhase='idle';return;}
    const {beam:start,hit,pass}=unpoTiming;
    activePhase=time<pass?'raise':time<start?'pass':time<hit?'launch':'impact';
    root.visible=true;
    const {p,b,target}=shot;
    hand.set(p.x+.38*Math.sin(p.yaw),1.22,p.z+.38*Math.cos(p.yaw));
    origin.set(b.x,1.5,b.z);
    socket?.getWorldPosition(origin);
    destination.set(target.x,target.y??1.5,target.z);
    if(chest)destination.copy(chest);
    front.set(origin.x-target.x,0,origin.z-target.z).normalize();
    // Preserve chest height; put the hit on the near armour face even when
    // the frozen boss pose is turned away from Kirejitch.
    if(chest){
      const reach=Math.max(.96,(target.radius??1.4)*.82);
      destination.x=target.x+front.x*reach;
      destination.z=target.z+front.z*reach;
    }
    crystalAt(time,point);
    crystal.position.copy(point);crystal.rotation.y=time*7;
    crystal.scale.setScalar(.45+.65*ease(between(time,0,pass)));crystal.visible=time<hit;
    const hot=time<start?0:1-ease(between(time,hit,hit+.095));
    const travel=origin.distanceTo(point),trim=time<hit?Math.min(.46,travel):0;
    beamEnd.copy(point).lerp(origin,travel>0?trim/travel:0);
    shaft(beam,beamEnd,.135,hot*.67);shaft(core,beamEnd,.041,hot*.96);
    const charge=ease(between(time,start-.19,start))*(1-ease(between(time,start+.025,start+.19)));
    for(const [o,size,alpha] of [[muzzle,.24,.53],[muzzleCore,.12,.96]]){
      o.visible=charge>.015;o.position.copy(origin);
      o.scale.setScalar(size*(.57+.57*charge));o.material.opacity=alpha*charge;
    }
    const age=time-hit,flashTime=clamp(age/.13);
    flash.visible=age>=0&&flashTime<1;
    flash.position.copy(destination);flash.scale.setScalar(.18+.55*ease(flashTime));
    flash.material.opacity=(1-flashTime)**1.4*.95;
    groundWave(ring,age,.015,.44,4.05,.078,target);
    groundWave(echo,age,.105,.44,3.45,.083,target);
    goldTrail(time);hitSparks(age);
  }
  const report=()=>({loaded,phase:activePhase,crystal:root.visible&&crystal.visible,beam:root.visible&&beam.visible,
    muzzle:root.visible&&muzzle.visible,trail:root.visible?trail.count:0,sparks:root.visible?sparks.count:0,
    waves:root.visible?Number(ring.visible)+Number(echo.visible):0});
  return {ready,pose,draw,report};
}
