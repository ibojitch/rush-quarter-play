import {beamHitRoll} from './beam-hit-feedback.mjs';
import {assetUrl} from './asset-url.mjs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {interpolate,clamp} from './simulation.mjs';
import {reach} from './robot-ai.mjs';
import {sector} from './battle-view.mjs?v=unpo-boss-1';
// Object3D.clone shares Skeleton objects by default. Remap AND clone so that
// every animated instance owns its bone hierarchy; geometry stays shared.
function cloneRig(template){
  const root=template.clone(true), mapped=new Map();
  function pair(a,b){mapped.set(a,b);a.children.forEach((c,i)=>pair(c,b.children[i]));}
  pair(template,root);
  for(const [a,b] of mapped)if(a.isSkinnedMesh){
    b.skeleton=new T.Skeleton(a.skeleton.bones.map(bone=>mapped.get(bone)),a.skeleton.boneInverses.map(m=>m.clone()));
    if(b.skeleton.bones.some(x=>!x))throw Error('Robot has a bone outside root');
    b.bind(b.skeleton,a.bindMatrix);b.frustumCulled=false;
  }
  return root;
}
export async function addRobotViews(scene,cfg,battle){
  const gltf=await new GLTFLoader().loadAsync(assetUrl(cfg.assets.robot));
  const clips=Object.fromEntries(gltf.animations.map(c=>[c.name,c]));
  for(const clip of ['Idle','Walk','Attack','Guard'])if(!clips[clip])throw Error('Missing robot clip: '+clip);
  const ground=new T.CircleGeometry(1,20),ring=new T.RingGeometry(.97,1.03,36);
  const shadowMat=new T.MeshBasicMaterial({color:0x152832,transparent:true,opacity:.33,depthWrite:false});
  const rootScale=new T.Box3().setFromObject(gltf.scene);
  function createFoe(a){
    const spec=a.spec, model=cloneRig(gltf.scene), root=new T.Group();scene.add(root);root.add(model);
    model.scale.setScalar(cfg.render.modelScale*spec.scale);
    const mats=new Map();
    const tint=new T.Color(spec.color);
    model.traverse(o=>{
      if(!o.isMesh)return;
      const color=m=>{
        if(mats.has(m))return mats.get(m);
        const v=m.clone();
        if(v.color){
          const lum=Math.max(v.color.r,v.color.g,v.color.b);
          if(m.name==='Mint enamel')v.color.copy(tint).multiplyScalar(.84);
          else if(m.name==='Ivory shell')v.color.lerp(tint,.52);
          else if(lum<.3)v.color.lerp(tint,.15);
        }
        if(v.emissive)v.emissive.copy(tint).multiplyScalar(.04);
        mats.set(m,v);return v;
      };
      o.material=Array.isArray(o.material)?o.material.map(color):color(o.material);
    });
    const shadow=new T.Mesh(ground,shadowMat), guide=new T.Mesh(ring,new T.MeshBasicMaterial({color:spec.color,side:T.DoubleSide,depthWrite:false}));
    shadow.rotation.x=guide.rotation.x=-Math.PI/2;scene.add(shadow,guide);guide.visible=false;
    const warn=sector(scene,reach(a,battle.player),spec.attackAngle,0xffbe57,.32);
    const debugArc=sector(scene,reach(a,battle.player),spec.attackAngle,spec.color,.13);
    const guarded=spec.guardAngle?sector(scene,a.radius+.31,spec.guardAngle,0x89b5ff,.18):null;
    const mixer=new T.AnimationMixer(model);
    const actions=Object.fromEntries(Object.entries(clips).map(([n,c])=>{
      const action=mixer.clipAction(c);if(n==='Guard'||n==='Attack'){action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;}
      return [n,action];
    }));
    let clip='Idle'; actions.Idle.play();
    let real=Array.from(mats.values()),skeleton;
    model.traverse(o=>{if(o.isSkinnedMesh&&!skeleton)skeleton=o.skeleton;});
    function render(a,t,blend,dt,debug){
      const p=interpolate(a,blend),age=Math.max(0,t-a.stateSince),dead=a.state==='Defeated';
      const fade=dead?clamp(1-age/cfg.battle.view.fadeSeconds,0,1):1;
      const tele=a.state==='AttackWindup',swing=a.state==='Attack',recover=a.state==='Recovery';
      root.visible=shadow.visible=fade>.02;
      root.position.set(p.x,0,p.z);root.rotation.y=p.yaw;
      root.rotation.z=(a.state==='Stagger'?.10*Math.sin(t*18):a.state==='Hit'?.12:dead?-.30*(1-fade):0)+beamHitRoll(a,t);
      root.scale.setScalar(fade);
      shadow.position.set(p.x,.028,p.z);shadow.scale.set(a.radius*fade,a.radius*.79*fade,1);
      guide.position.set(p.x,.049,p.z);guide.scale.setScalar(a.radius);guide.visible=debug&&!dead;
      warn.set(p,tele||swing,a.lockedYaw,.043+(a.order%8)*.001);
      warn.style(swing?0xff6348:0xffbd56,tele?.14+.32*clamp(age/spec.telegraphSeconds,0,1):.47);
      debugArc.set(p,debug&&!dead,tele||swing||a.state==='Guard'?a.lockedYaw:p.yaw,.060+(a.order%8)*.001);
      guarded?.set(p,a.state==='Guard',a.lockedYaw,.051);
      if(!root.visible)return;
      const want=tele||swing||recover?'Attack':a.state==='Guard'?'Guard':a.speed>.075?'Walk':'Idle';
      if(clip!==want){
        actions[clip].stop();clip=want;actions[clip].reset().setEffectiveWeight(1).play();
      }
      const action=actions[clip];
      if(clip==='Attack'||clip==='Guard'){
        // Original Attack strikes at frame 13 of 1..30. Align this exact
        // pose with the first damaging tick for every enemy type.
        const hit=12/29;
        const phase=clip==='Guard'?Math.min(1,age/.25):tele?hit*clamp(age/spec.telegraphSeconds,0,1):
          swing?hit+.26*clamp(age/spec.activeSeconds,0,1):hit+.26+(1-hit-.26)*clamp(age/spec.recoverSeconds,0,1);
        action.paused=true;action.time=Math.min(.999999,phase)*action.getClip().duration;mixer.update(0);
      }else{
        if(clip==='Walk')action.setEffectiveTimeScale(clamp(a.speed/1.8,.52,1.90));
        mixer.update(dt);
      }
      for(const m of real)if(m.emissive){
        const flash=a.flashUntil>t,stun=a.state==='Stagger',guard=a.state==='Guard';
        m.emissive.setHex(flash?0x953121:stun?0x159e86:guard?0x1357a4:tele?0xa75408:spec.color);
        m.emissiveIntensity=flash?.54:stun?.63:guard?.41:tele?.48:.065;
      }
    }
    return {render,mixer,real,skeleton,root,guide,warn,debugArc,get clip(){return clip;},
      hide(){root.visible=shadow.visible=guide.visible=warn.root.visible=debugArc.root.visible=false;if(guarded)guarded.root.visible=false;},
      reset(){mixer.stopAllAction();clip='Idle';actions.Idle.reset().play();mixer.update(0);}};
  }
  const live=new Map(),pool=new Map();
  let foes=[];
  function release(a,v){
    v.hide();v.reset();live.delete(a);
    let spare=pool.get(a.type);
    if(!spare){spare=[];pool.set(a.type,spare);}
    spare.push(v);
  }
  function sync(actors){
    const roster=actors.filter(a=>a.type!=='boss'), still=new Set(roster);
    for(const [a,v] of live)if(!still.has(a))release(a,v);
    foes=roster.map(a=>{
      if(!live.has(a))live.set(a,pool.get(a.type)?.pop()??createFoe(a));
      return live.get(a);
    });
    return roster;
  }
  sync(battle.enemies);
  return {
    render(b,tween,dt,debug){
      const roster=sync(b.enemies);
      foes.forEach((v,i)=>v.render(roster[i],b.time,tween,dt,debug));
    },
    reset(){for(const [a,v] of live)release(a,v);foes=[];},
    report(){return {clips:Object.keys(clips),models:foes.length,independentRigs:new Set(foes.map(f=>f.skeleton)).size,
      independentBones:new Set(foes.map(f=>f.skeleton?.bones[0])).size,independentMaterials:new Set(foes.map(f=>f.real[0])).size,
      states:foes.map(f=>f.clip),visible:foes.filter(f=>f.root.visible).length,telegraphs:foes.filter(f=>f.warn.root.visible).length,
      overlays:foes.filter(f=>f.guide.visible).length+foes.filter(f=>f.debugArc.root.visible).length,
      size:rootScale.getSize(new T.Vector3()).toArray()};}
  };
}
