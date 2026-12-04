import * as THREE from 'three';
import {smooth,clamp} from './simulation.mjs';
// GLB bones point along local +Y. Aim each upper arm outward in spine space
// while preserving its original twist, then straighten the elbow.
function spinClip(root){
  const times=[0,.20,.78,1], axis=new THREE.Vector3(0,1,0), tracks=[];
  for(const [side,sign] of [['L',1],['R',-1]]){
    const upper=root.getObjectByName('UpperArm_'+side),elbow=root.getObjectByName('Forearm_'+side);
    if(!upper||!elbow)throw Error('Missing player arm bones for Spin');
    const base=upper.quaternion.clone();
    const aim=new THREE.Quaternion().setFromUnitVectors(axis.clone().applyQuaternion(base),new THREE.Vector3(sign,0,0));
    const extend=aim.multiply(base), straight=new THREE.Quaternion();
    for(const [bone,to] of [[upper,extend],[elbow,straight]]){
      tracks.push(new THREE.QuaternionKeyframeTrack(bone.name+'.quaternion',times,
        [bone.quaternion,to,to,bone.quaternion].flatMap(q=>q.toArray())));
    }
  }
  return new THREE.AnimationClip('Spin',1,tracks);
}
export function attachLocomotion(gltf,cfg,fighter=false){
  const names=fighter?['Idle','Walk','Attack','Guard','Spin']:['Idle','Walk','Attack','BeamAttack'], anim=cfg.animation;
  const mixer=new THREE.AnimationMixer(gltf.scene);
  const tracks=Object.fromEntries(names.map(name=>{
    const clip=name==='Spin'?spinClip(gltf.scene):gltf.animations.find(c=>c.name===name);if(!clip)throw Error('Missing GLB clip: '+name);
    const action=mixer.clipAction(clip);const once=['Attack','Guard','BeamAttack','Spin'].includes(name);
    action.setLoop(once?THREE.LoopOnce:THREE.LoopRepeat,once?1:Infinity);action.clampWhenFinished=once;
    return [name,{action,weight:name==='Idle'?1:0}];
  }));
  tracks.Idle.action.play();
  let state='Idle';
  function update(speed,dt,requested,details={}){
    const desired=fighter&&details.spinProgress!=null?'Spin':['Attack','Guard','BeamAttack'].includes(requested)?requested:(speed>anim.walkThreshold?'Walk':'Idle');
    const next=tracks[desired]?desired:'Idle';
    if(next==='BeamAttack'||next==='Spin'){
      const v=tracks[next];
      if(state!==next){mixer.stopAllAction();for(const m of Object.values(tracks))m.weight=0;v.weight=1;v.action.reset().setEffectiveWeight(1).play();}
      state=next;
      v.action.paused=true;v.action.time=Math.max(0,Math.min(1,(next==='Spin'?details.spinProgress:details.beamProgress)??0))*v.action.getClip().duration;
      mixer.update(0);return;
    }
    if(next!==state){
      const m=tracks[next];m.action.reset().setEffectiveWeight(m.weight).play();
      if(next==='Attack')m.action.setEffectiveTimeScale(m.action.getClip().duration/(details.attackLength??(fighter?cfg.battle.player.attackLength:cfg.group.buddyAttack.length)));
      if(next==='Guard')m.action.setEffectiveTimeScale(m.action.getClip().duration/cfg.battle.view.guardRaiseSeconds);
      state=next;
    }
    if(state==='Walk')tracks.Walk.action.setEffectiveTimeScale(clamp(speed/anim.walkReferenceSpeed,anim.minWalkRate,anim.maxWalkRate));
    let sum=0;
    for(const [name,v] of Object.entries(tracks)){
      v.weight+=((name===state?1:0)-v.weight)*smooth(3/anim.fadeSeconds,dt);
      sum+=v.weight;
    }
    for(const [name,v] of Object.entries(tracks)){
      if(name!==state&&v.weight<.002)v.action.stop();
      else v.action.setEffectiveWeight(v.weight/Math.max(sum,.001));
    }
    mixer.update(dt);
  }
  const up=new THREE.Vector3(0,1,0);
  return {update,get spinExtension(){return state==='Spin'?['L','R'].map((side,i)=>up.clone().applyQuaternion(gltf.scene.getObjectByName('UpperArm_'+side).quaternion).x*(i===0?1:-1)):null;},get state(){return state;},get walkWeight(){return tracks.Walk.weight;},
    reset(){mixer.stopAllAction();for(const [n,m] of Object.entries(tracks))m.weight=n==='Idle'?1:0;
      state='Idle';tracks.Idle.action.reset().setEffectiveWeight(1).play();mixer.update(0);}};
}
