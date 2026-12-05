import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {assetUrl} from './asset-url.mjs';

export const unpoTiming=Object.freeze({pass:.19,beam:.48,hit:.83,end:2.12});
const clamp=x=>Math.max(0,Math.min(1,x));
const between=(t,a,b)=>clamp((t-a)/(b-a));
const ease=x=>x*x*(3-2*x);
const yaw=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const up=new T.Vector3(0,1,0);
const light=color=>new T.MeshBasicMaterial({color,transparent:true,depthWrite:false,toneMapped:false});

export function addUnpoFinisher(scene){
  const root=new T.Group(), crystal=new T.Group();
  const placeholder=new T.Mesh(new T.DodecahedronGeometry(.56),new T.MeshStandardMaterial({
    color:0xe69c35,emissive:0xa3510d,emissiveIntensity:.65,flatShading:true
  }));
  const beam=new T.Mesh(new T.CylinderGeometry(1,1,1,12,1,true),light(0xff55ad));
  beam.material.side=T.DoubleSide;
  const core=new T.Mesh(beam.geometry,light(0xffe5bb));
  const ring=new T.Mesh(new T.RingGeometry(.78,1,36),light(0xffcb60));
  ring.rotation.x=-Math.PI/2;
  const spark=new T.Mesh(new T.IcosahedronGeometry(1,1),light(0xffd274));
  crystal.add(placeholder);root.add(crystal,beam,core,ring,spark);scene.add(root);
  root.visible=false;
  let loaded=false, activePhase='idle';
  const ready=new GLTFLoader().loadAsync(assetUrl('./assets/unpo-finisher.glb')).then(({scene:model})=>{
    model.rotation.x=-Math.PI/2; // Source GLB stores the spiral with +Z up.
    const box=new T.Box3().setFromObject(model), size=box.getSize(new T.Vector3());
    const scale=1.12/size.y;
    if(!Number.isFinite(scale)||scale<=0)return;
    model.scale.setScalar(scale);
    model.position.copy(box.getCenter(new T.Vector3())).multiplyScalar(-scale);
    crystal.add(model);placeholder.visible=false;loaded=true;
  }).catch(()=>{}); // A missing optional asset must never block the finisher.

  function pose(time,target,basis){
    const {forward:f,right:r}=basis;
    const actor=(side,back)=>({x:target.x-back*f.x+side*r.x,z:target.z-back*f.z+side*r.z});
    const p=actor(-1.38,3.22), b=actor(1.25,3.50);
    p.yaw=yaw(p,time<unpoTiming.pass+.1?b:target);
    b.yaw=yaw(b,target);
    const back=2.10;
    return {p,b,target,focus:{x:target.x-back*f.x,z:target.z-back*f.z},
      swing:between(time,.05,.38),beamPose:between(time,.21,.98)};
  }
  const origin=new T.Vector3(),destination=new T.Vector3(),hand=new T.Vector3(),delta=new T.Vector3(),point=new T.Vector3(),beamEnd=new T.Vector3();
  function shaft(o,end,radius,opacity){
    delta.subVectors(end,origin);
    const len=delta.length();
    o.visible=len>.035&&opacity>.015;
    if(!o.visible)return;
    o.position.copy(origin).addScaledVector(delta,.5);
    o.quaternion.setFromUnitVectors(up,delta.multiplyScalar(1/len));
    o.scale.set(radius,len,radius);o.material.opacity=opacity;
  }
  function draw(time,shot,socket){
    if(!shot){root.visible=false;activePhase='idle';return;}
    const {beam:start,hit,pass}=unpoTiming;
    activePhase=time<pass?'raise':time<start?'pass':time<hit?'launch':'impact';
    root.visible=true;
    const {p,b,target}=shot;
    hand.set(p.x+.38*Math.sin(p.yaw),1.22,p.z+.38*Math.cos(p.yaw));
    origin.set(b.x,1.5,b.z);
    socket?.getWorldPosition(origin);
    destination.set(target.x,target.y??1.5,target.z);
    if(time<start){
      const f=ease(between(time,pass,start));
      point.copy(hand).lerp(origin,f);
      point.y+=.38*Math.sin(Math.PI*f)+.18*ease(between(time,0,pass))*(1-f);
    }else{
      const f=between(time,start,hit)**1.45;
      point.copy(origin).lerp(destination,f);
    }
    crystal.position.copy(point);
    crystal.rotation.y=time*7;
    crystal.scale.setScalar(.45+.65*ease(between(time,0,pass)));
    crystal.visible=time<hit;
    const hot=time<start?0:1-ease(between(time,hit,hit+.16));
    const travel=origin.distanceTo(point);
    const trim=time<hit?Math.min(.42,travel):0;
    beamEnd.copy(point).lerp(origin,travel>0?trim/travel:0);
    shaft(beam,beamEnd,.23,hot*.58);
    shaft(core,beamEnd,.086,hot*.94);
    const burst=between(time,hit,hit+.34);
    ring.visible=spark.visible=time>=hit&&burst<1;
    ring.position.set(target.x,.065,target.z);ring.scale.setScalar(.5+3.3*burst);
    ring.material.opacity=(1-burst)*.86;
    spark.position.copy(destination);spark.scale.setScalar(.18+1.65*ease(burst));
    spark.material.opacity=(1-burst)**2*.82;
  }
  return {ready,pose,draw,report:()=>({loaded,phase:activePhase,crystal:root.visible&&crystal.visible,beam:root.visible&&beam.visible})};
}
