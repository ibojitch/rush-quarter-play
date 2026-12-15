import {beamHitRoll} from './beam-hit-feedback.mjs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {assetUrl} from './asset-url.mjs';
import {interpolate} from './simulation.mjs';
import {castTiming,dounkosRoom,labVats} from './dounkos-combat.mjs?v=boss-flight-20261215';
import {unpoFlight,unpoObstacle} from './dounkos-projectile.mjs';
const cap=x=>Math.max(0,Math.min(1,x));
const basic=(color,opacity=1)=>new T.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1,toneMapped:false,side:T.DoubleSide});
function floor(group,w,d,x,z,color,y=.012){
  const m=new T.Mesh(new T.PlaneGeometry(w,d),basic(color));
  m.rotation.x=-Math.PI/2;m.position.set(x,y,z);group.add(m);return m;
}
export function addLaboratory(scene,room=dounkosRoom){
  const roomView=new T.Group();roomView.name='Laboratory';scene.add(roomView);
  const depth=room.maxZ-room.minZ,mid=(room.maxZ+room.minZ)/2;
  floor(roomView,24,depth,0,mid,0x242134,0);
  floor(roomView,9,depth,0,mid,0x343046,.002);
  floor(roomView,17,18,0,123.3,0x3b2d51,.003);
  const rails=new T.BufferGeometry().setFromPoints([-11.7,-4.55,4.55,11.7].flatMap(x=>[
    new T.Vector3(x,.013,room.minZ),new T.Vector3(x,.013,room.maxZ)
  ]));
  roomView.add(new T.LineSegments(rails,new T.LineBasicMaterial({color:0x66577d})));
  const markings=[];
  for(let z=96;z<room.maxZ;z+=1.82)for(const x of [-4.38,4.38])markings.push([x,z]);
  const tx=new T.Object3D();
  const guide=new T.InstancedMesh(new T.BoxGeometry(.07,.016,.65),basic(0x987aba),markings.length);
  markings.forEach(([x,z],i)=>{tx.position.set(x,.04,z);tx.updateMatrix();guide.setMatrixAt(i,tx.matrix);});roomView.add(guide);
  const vats=labVats;
  function batch(geo,mat,height){
    const b=new T.InstancedMesh(geo,mat,vats.length);
    vats.forEach(([x,z],i)=>{tx.position.set(x,height,z);tx.updateMatrix();b.setMatrixAt(i,tx.matrix);});roomView.add(b);
  }
  const shell=new T.MeshStandardMaterial({color:0x5d5573,metalness:.44,roughness:.46});
  const fluid=new T.MeshStandardMaterial({color:0xb167e6,emissive:0x8b37ac,emissiveIntensity:.49,roughness:.48});
  batch(new T.CylinderGeometry(.84,1,.38,12),shell,.19);
  batch(new T.CylinderGeometry(.77,.77,1.38,12),fluid,1.06);
  batch(new T.CylinderGeometry(.72,.86,.28,12),shell,1.87);
  batch(new T.TorusGeometry(.775,.049,6,12).rotateX(Math.PI/2),basic(0xe6adff),1.48);
  for(const x of [-11.45,11.45]){
    const rim=new T.Mesh(new T.BoxGeometry(.38,.37,depth),shell);rim.position.set(x,.18,mid);roomView.add(rim);
  }
  const ring=new T.Mesh(new T.RingGeometry(4.85,4.92,48),basic(0x8867af));ring.position.set(0,.014,122.2);ring.rotation.x=-Math.PI/2;roomView.add(ring);
  const gate=floor(roomView,23.5,.17,0,109,0xf083ff,.025);
  const gateBack=floor(roomView,23.5,.17,0,95.75,0xf083ff,.025);
  roomView.visible=false;
  return {render(s){
    roomView.visible=s.stageNumber===2;
    const lock=['fight','intro','finisher','defeat'].includes(s.mode)&&Boolean(s.zone);
    gate.visible=gateBack.visible=lock;
    if(lock){gate.position.z=s.zone.exit;gateBack.position.z=s.zone.enter-3.25;}
  }};
}
function strip(scene){
  const g=new T.Group();scene.add(g);g.visible=false;
  const fill=new T.Mesh(new T.PlaneGeometry(1,1),basic(0xee8b45,.30));
  fill.rotation.x=-Math.PI/2;fill.position.z=.5;g.add(fill);
  const outline=new T.LineLoop(new T.BufferGeometry().setFromPoints([
    new T.Vector3(-.5,.002,0),new T.Vector3(.5,.002,0),new T.Vector3(.5,.002,1),new T.Vector3(-.5,.002,1)]),
    new T.LineBasicMaterial({color:0xffe194,transparent:true,opacity:.95,depthWrite:false,toneMapped:false}));
  g.add(outline);
  return {g,fill,outline};
}
function alignStrip(s,l,y=.06){
  s.g.position.set(l.x,y,l.z);s.g.rotation.y=l.yaw;s.g.scale.set(2*l.halfWidth,1,l.length);s.g.visible=true;
}
export async function addDounkosView(scene,cfg){
  const {scene:model,animations}=await new GLTFLoader().loadAsync(assetUrl(cfg.assets.dounkos,'stage2-1'));
  const root=new T.Group();root.name='Dounkos';root.add(model);scene.add(root);
  const tip=model.getObjectByName('StaffTip');
  const clips=new Map(animations.map(c=>[c.name,c]));
  if(!tip||!clips.has('Walk')||!clips.has('Cast'))throw Error('ドウンコスの杖先またはモーションを読み込めません');
  const mixer=new T.AnimationMixer(model),actions=new Map();
  for(const [n,c] of clips){const a=mixer.clipAction(c);a.setLoop(T.LoopOnce,1);a.clampWhenFinished=true;actions.set(n,a);}
  model.scale.setScalar(.94);
  const skinned=[];model.traverse(o=>{if(o.isSkinnedMesh){o.frustumCulled=false;skinned.push(o);}});
  const warning=strip(scene);
  const shots=new T.Group();shots.name='DounkosUnpoShots';scene.add(shots);
  const brown=new T.MeshStandardMaterial({color:0xd28342,roughness:.66,emissive:0x6b3110,emissiveIntensity:.35});
  const gold=basic(0xffb05e,.8),dust=basic(0xe9964b,.8);
  const bit=new T.IcosahedronGeometry(1,0);
  const flightMeshes=Array.from({length:3},()=>{
    const flight=new T.Group(),spin=new T.Group();
    for(const [y,r] of [[-.23,.30],[0,.235],[.19,.15],[.31,.07]]){
      const m=new T.Mesh(bit,brown);m.scale.set(r,r*.64,r);m.position.y=y;spin.add(m);
    }
    const trail=new T.Mesh(bit,gold);trail.scale.set(.11,.11,.55);trail.position.z=-.56;
    flight.add(spin,trail);shots.add(flight);return {flight,spin};
  });
  // Share the existing comic spiral, with a procedural silhouette as fallback.
  new GLTFLoader().loadAsync(assetUrl('./assets/unpo-finisher.glb')).then(({scene:asset})=>{
    const inner=new T.Group();asset.rotation.x=-Math.PI/2;inner.add(asset);
    const box=new T.Box3().setFromObject(inner),size=box.getSize(new T.Vector3());
    const k=.74/Math.max(size.x,size.y,size.z);
    if(!Number.isFinite(k)||k<=0)return;
    inner.scale.setScalar(k);inner.position.copy(box.getCenter(new T.Vector3())).multiplyScalar(-k);
    for(const {spin} of flightMeshes){spin.clear();spin.add(inner.clone(true));}
  }).catch(()=>{});
  const fragments=Array.from({length:3},()=>{
    const g=new T.Group(),flash=new T.Mesh(bit,basic(0xffe3a3,.9));
    const ring=new T.Mesh(new T.RingGeometry(.82,1,24),basic(0xffb45f,.9));
    ring.rotation.x=-Math.PI/2;g.add(flash,ring);
    const debris=Array.from({length:11},(_,i)=>{
      const m=new T.Mesh(bit,i%3===0?gold:dust);g.add(m);return m;
    });
    shots.add(g);return {g,flash,ring,debris};
  });
  const sparks=new T.Mesh(new T.IcosahedronGeometry(1,1),basic(0xfed6ff,.9));scene.add(sparks);
  const blast=new T.Mesh(new T.RingGeometry(.83,1,40),basic(0xffa86d,.90));blast.rotation.x=-Math.PI/2;scene.add(blast);
  const shadow=new T.Mesh(new T.CircleGeometry(1,30),basic(0x160f27,.46));shadow.rotation.x=-Math.PI/2;scene.add(shadow);
  let actor=null,clip=null,time=0,walk=0,cursor=0,bursts=[],shownLane=null,defeatBursts=0;
  const P=new T.Vector3();
  function setPose(n,seconds){
    if(clip!==n){
      if(clip)actions.get(clip).stop();
      const a=actions.get(n);a.reset().play();a.paused=true;clip=n;
    }
    const a=actions.get(n);time=seconds;a.time=Math.min(a.getClip().duration,Math.max(0,seconds));mixer.update(0);
  }
  function reset(){
    root.visible=warning.g.visible=shots.visible=blast.visible=sparks.visible=shadow.visible=false;
    actor=clip=shownLane=null;bursts=[];time=walk=cursor=defeatBursts=0;mixer.stopAllAction();
  }
  function render(b,blend,dt,s){
    const a=s.boss?.bossKind==='dounkos'?s.boss:null;
    if(!a){if(actor)reset();return;}
    if(actor!==a){reset();actor=a;cursor=b.events.at(-1)?.id??0;}
    const p=interpolate(a,blend),fading=s.mode==='defeat'||s.mode==='clear',down=s.defeatTime??0;
    root.position.set(p.x,0,p.z);root.rotation.set(0,p.yaw,0);
    root.visible=s.mode!=='clear';root.scale.setScalar(fading?1-.99*cap((down-1.24)/.8):1);
    root.rotation.z=fading?-.65*cap(down/1.24):beamHitRoll(a,b.time);
    shadow.visible=root.visible;shadow.position.set(p.x,.021,p.z);shadow.scale.set(.77*root.scale.x,.62*root.scale.x,1);
    if(a.cast&&!fading)setPose('Cast',Math.max(0,b.time-a.cast.start));
    else if(a.state==='Approach'&&a.speed>.04){
      const clipLen=clips.get('Walk').duration;
      walk=(walk+dt*a.speed/.70)%clipLen;setPose('Walk',walk);
    }else setPose('Cast',0);
    root.updateMatrixWorld(true);
    for(const e of b.events){
      if(e.id<=cursor)continue;
      cursor=e.id;
      if(e.type==='dounkos-burst'&&e.actorId===a.id)bursts.push(e);
    }
    const fighting=s.mode==='fight';
    shots.visible=fighting;
    shownLane=a.cast?.lanes[a.cast.next]??null;
    warning.g.visible=sparks.visible=blast.visible=false;
    if(shownLane&&fighting){
      const q=cap(1-(shownLane.at-b.time)/.60),s=Math.sin(shownLane.yaw),c=Math.cos(shownLane.yaw);
      const end={x:shownLane.x+s*shownLane.length,z:shownLane.z+c*shownLane.length};
      const length=shownLane.length*Math.min(1,unpoObstacle(shownLane,end,b.collisions));
      if(length>.04)alignStrip(warning,{...shownLane,length});
      warning.fill.material.color.setHex(a.cast.next===1?0xd65bff:0xee8b45);
      warning.outline.material.color.setHex(a.cast.next===1?0xf3aeff:0xffe194);
      warning.fill.material.opacity=.24+.24*q;
    }
    for(const [i,{flight,spin}] of flightMeshes.entries()){
      const shot=b.unpoShots[i];
      flight.visible=fighting&&Boolean(shot);
      if(!flight.visible)continue;
      const pos=interpolate({...shot,prevYaw:shot.yaw},blend),age=b.time-shot.start;
      flight.position.set(pos.x,shot.y,pos.z);flight.rotation.y=shot.yaw;
      spin.rotation.set(age*9,age*6,.22);
    }
    bursts=bursts.filter(e=>b.time-e.time<unpoFlight.burstSeconds);
    for(const [i,{g,flash,ring,debris}] of fragments.entries()){
      const e=bursts.at(-1-i);g.visible=fighting&&Boolean(e);
      if(!g.visible)continue;
      const s=cap((b.time-e.time)/unpoFlight.burstSeconds);
      g.position.set(e.x,e.y,e.z);flash.visible=s<.38;
      flash.scale.setScalar(.24+.91*s);flash.material.opacity=cap(1-s/.38);
      ring.position.y=.03-e.y;ring.scale.setScalar(.18+1.82*s);ring.material.opacity=.95*(1-s);
      debris.forEach((m,i)=>{
        const a=i*2.399963+e.id*.71,r=(.45+(i%4)*.24)*s;
        m.position.set(Math.cos(a)*r,Math.max(.06-e.y,(1+(i%3)*.44)*s-1.5*s*s),Math.sin(a)*r);
        m.scale.setScalar((.14+(i%3)*.025)*(1-s));m.rotation.set(a+s*7,s*8,a);
      });
    }
    if(fading&&s.mode!=='clear'){
      defeatBursts=[.09,.34,.61,.92,1.24].filter(v=>down>=v).length;
      const pulse=down-[0,.09,.34,.61,.92,1.24][defeatBursts];
      blast.visible=defeatBursts>0&&pulse<.47;
      blast.position.set(p.x,.075,p.z);
      blast.scale.setScalar(.4+pulse*7+(defeatBursts===5?.45:0));
      blast.material.opacity=cap(1-pulse/.47);
      if(blast.visible){sparks.visible=true;sparks.position.set(p.x,.7+1.25*pulse,p.z);sparks.scale.setScalar(.36+pulse);sparks.material.opacity=blast.material.opacity;}
    }
  }
  reset();
  return {render,reset,sampleStaff(b,yaw,seconds){
      root.position.set(b.x,0,b.z);root.rotation.set(0,yaw,0);root.scale.setScalar(1);
      setPose('Cast',seconds);root.updateMatrixWorld(true);
      const p=tip.getWorldPosition(P);return {x:p.x,y:p.y,z:p.z};
    },chest(){return root.visible?root.getWorldPosition(P).add(new T.Vector3(0,1.45,0)):null;},
    report(){return {visible:root.visible,clip,clipProgress:clip==='Cast'?time/castTiming.end:clip?time/clips.get(clip).duration:0,
      modelMeshes:skinned.length,clips:[...clips.keys()],staffTip:root.visible?tip.getWorldPosition(P).toArray():null,
      warning:shownLane,projectiles:flightMeshes.filter(x=>shots.visible&&x.flight.visible).map(x=>x.flight.position.toArray()),bursts:shots.visible?bursts.map(({x,y,z,impact})=>({x,y,z,impact})):[],defeatBursts};}};
}
