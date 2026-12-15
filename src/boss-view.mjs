import {beamHitRoll} from './beam-hit-feedback.mjs';
import {assetUrl} from './asset-url.mjs?v=cast-refresh-1';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {skyPosition} from './sky-missile.mjs';
import {makeShootMissile} from './shoot-missile-view.mjs';
import {clamp,interpolate} from './simulation.mjs';
import {sector} from './battle-view.mjs?v=unpo-boss-1';

const required=['Idle','Walk','Punch','SpinAttack','GroundSlam','Charge','Guard','Hit','Stagger','Overheat','Enrage','Defeat'];
const socketNames=['Eye','Chest','Fist_L','Fist_R','Foot_L','Foot_R','GroundImpact','Smoke_L','Smoke_R'];
const atkNames=new Set(['Punch','SpinAttack','GroundSlam','Charge','UnpoMissile','SkyMissile']);
const clamp01=n=>clamp(n,0,1), rng=i=>{const x=Math.sin(i*71.416+81.315)*43758.5453;return x-Math.floor(x);};
const danger={Punch:0xffb65a,SpinAttack:0xff8348,GroundSlam:0xff7858,Charge:0xffb458,UnpoMissile:0xff7254,SkyMissile:0xffb656};
const warningSets={
  Punch:{range:3.20,angle:86,shape:'sector'},SpinAttack:{range:3.70,angle:360,shape:'circle'},
  GroundSlam:{range:4.40,angle:360,shape:'circle'},Charge:{range:4.25,halfWidth:1.42,shape:'charge'},UnpoMissile:{range:1.60,angle:360,shape:'landing'},SkyMissile:{range:1.70,angle:360,shape:'sky'}
};
function ground(scene,geo,color,opacity){
  const m=new T.Mesh(geo,new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,side:T.DoubleSide,toneMapped:false}));
  m.rotation.x=-Math.PI/2;m.visible=false;scene.add(m);return m;
}
function makeDust(scene,smoke){
  const max=smoke?28:54, points=new T.BufferGeometry(), xyz=new Float32Array(max*3), look=new Float32Array(max*3);
  const colors=new Float32Array(max*3);
  points.setAttribute('position',new T.BufferAttribute(xyz,3).setUsage(T.DynamicDrawUsage));
  points.setAttribute('vfxLook',new T.BufferAttribute(look,3).setUsage(T.DynamicDrawUsage));
  points.setAttribute('vfxColor',new T.BufferAttribute(colors,3).setUsage(T.DynamicDrawUsage));
  const mat=new T.ShaderMaterial({
    uniforms:{pixelRatio:{value:Math.min(globalThis.devicePixelRatio??1,1.7)}},
    transparent:true,depthWrite:false,blending:smoke?T.NormalBlending:T.AdditiveBlending,
    vertexShader:`uniform float pixelRatio; attribute vec3 vfxLook; attribute vec3 vfxColor;
      varying vec3 fx; varying vec3 tint;
      void main(){ fx=vfxLook;tint=vfxColor;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);gl_PointSize=fx.x*pixelRatio; }`,
    fragmentShader:`varying vec3 fx; varying vec3 tint;
      void main(){
        vec2 p=gl_PointCoord*2.0-1.0;
        float r=length(vec2(p.x,p.y*fx.z));
        float edge=pow(max(0.0,1.0-r),1.35);
        if(edge<.012||fx.y<.005) discard;
        gl_FragColor=vec4(tint,edge*fx.y);
      }`
  });
  const cloud=new T.Points(points,mat);
  cloud.frustumCulled=false;cloud.visible=false;cloud.renderOrder=smoke?7:8;scene.add(cloud);
  const particles=Array.from({length:max},()=>({born:-1e9,life:0,color:new T.Color()}));
  let next=0,serial=0;
  return {
    emit(at,t,n,color,amount=1){
      for(let i=0;i<n;i++){
        const p=particles[next++%max], j=++serial,a=rng(j)*6.2831853,spread=(.55+.45*rng(j+31))*(smoke?.62:3.6)*amount;
        Object.assign(p,{x:at.x,z:at.z,y:at.y,born:t,life:smoke?.56+rng(j+3)*.45:.21+rng(j+3)*.35,
          dx:Math.sin(a)*spread,dz:Math.cos(a)*spread,dy:(smoke?.66:2.7)*(.55+rng(j+22)*.65)*amount,
          size:(smoke?22:6)+(smoke?18:6)*rng(j+12)});
        p.color.setHex(color);
      }
    },
    draw(t){
      let count=0;
      for(const p of particles){
        const age=t-p.born;if(age<0||age>=p.life)continue;
        const q=age/p.life,k=count++*3;
        xyz[k]=p.x+age*p.dx;xyz[k+1]=Math.max(.028,p.y+age*p.dy-(smoke?0:4.1*age*age));xyz[k+2]=p.z+age*p.dz;
        look[k]=p.size*(smoke?1+.95*q:1-.28*q);look[k+1]=(smoke?.56:1.12)*(1-q);
        look[k+2]=smoke?1:1.28;
        colors[k]=p.color.r;colors[k+1]=p.color.g;colors[k+2]=p.color.b;
      }
      points.setDrawRange(0,count);for(const name of ['position','vfxLook','vfxColor'])points.getAttribute(name).needsUpdate=true;
      cloud.visible=count>0;return count;
    },
    reset(){for(const p of particles)p.born=-1e9;next=serial=0;cloud.visible=false;}
  };
}
export async function addBossView(scene,cfg){
  const gltf=await new GLTFLoader().loadAsync(assetUrl(cfg.assets?.boss??'./assets/boss_robot.glb'));
  const clips=new Map(gltf.animations.map(c=>[c.name,c]));
  for(const name of required)if(!clips.has(name))throw Error('Missing boss clip: '+name);
  const model=gltf.scene,root=new T.Group();root.add(model);scene.add(root);root.visible=false;
  const modelScale=cfg.render.modelScale;model.scale.setScalar(modelScale);
  model.updateMatrixWorld(true);
  const dims=new T.Box3().setFromObject(model,true).getSize(new T.Vector3());
  const sockets=Object.fromEntries(socketNames.map(name=>{
    const node=model.getObjectsByProperty('name',name).find(n=>!n.isBone);
    if(!node)throw Error('Missing boss socket: '+name);
    return [name,node];
  }));
  const emitters=new Map(),baseColors=new Map(),boneNames=new Set();
  model.traverse(o=>{
    if(o.isBone)boneNames.add(o.name);
    if(!o.isSkinnedMesh)return;
    o.frustumCulled=false;
    for(const mat of Array.isArray(o.material)?o.material:[o.material]){
      if(mat?.emissive&&/^(Sensor|Vent)_Emissive/i.test(mat.name)){
        emitters.set(mat.name,mat);baseColors.set(mat,{color:mat.emissive.clone(),intensity:mat.emissiveIntensity});
      }
    }
  });
  if(emitters.size!==2)throw Error('Expected sensor and vent emissive boss materials');
  const mixer=new T.AnimationMixer(model),acts=new Map();
  for(const [name,clip] of clips){
    const act=mixer.clipAction(clip);act.setLoop(T.LoopOnce,1);act.clampWhenFinished=true;acts.set(name,act);
  }
  const shadow=ground(scene,new T.CircleGeometry(1,30),0x082333,.37);
  const guide=ground(scene,new T.RingGeometry(.987,1.013,64),0xffe3a4,.89);
  const warnings={},warningAngles={};
  for(const [name,{shape}] of Object.entries(warningSets)){
    if(shape!=='charge'){warningAngles[name]=warningSets[name].angle;warnings[name]=sector(scene,1,warningAngles[name],danger[name],.25);}
  }
  const lane=new T.Group();scene.add(lane);lane.visible=false;
  const laneBase=ground(lane,new T.PlaneGeometry(1,1),0xffb65b,.27);
  laneBase.position.z=.5;laneBase.visible=true;
  const laneOutline=new T.LineLoop(new T.BufferGeometry().setFromPoints([
    new T.Vector3(-.5,.003,0),new T.Vector3(.5,.003,0),new T.Vector3(.5,.003,1),new T.Vector3(-.5,.003,1)]),
    new T.LineBasicMaterial({color:0xffd784,transparent:true,opacity:.92,depthWrite:false,toneMapped:false}));
  lane.add(laneOutline);
  const chevrons=Array.from({length:4},(_,i)=>{
    const m=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(-.36,.004,-.045),new T.Vector3(0,.004,.045),new T.Vector3(.36,.004,-.045)]),
      new T.LineBasicMaterial({color:0xffda86,transparent:true,opacity:.80,depthWrite:false,toneMapped:false}));
    m.position.z=.13+.23*i;lane.add(m);return m;
  });
  const orb=new T.Group(),stub=new T.Mesh(new T.DodecahedronGeometry(.47),
    new T.MeshStandardMaterial({color:0xad6b2e,emissive:0x632015,emissiveIntensity:.85}));
  orb.add(stub);scene.add(orb);orb.visible=false;
  new GLTFLoader().loadAsync(assetUrl('./assets/unpo-finisher.glb')).then(({scene:model})=>{
    const bounds=new T.Box3().setFromObject(model),size=bounds.getSize(new T.Vector3());
    const scale=.96/Math.max(size.x,size.y,size.z);
    model.scale.setScalar(scale);model.position.copy(bounds.getCenter(new T.Vector3())).multiplyScalar(-scale);
    stub.visible=false;orb.add(model);
  }).catch(()=>{}); // Retain the simple stand-in if the decorative model is unavailable.
  const sky=makeShootMissile();scene.add(sky.root);sky.root.visible=false;
  const skyNose=new T.Vector3(1,0,0),skyAxis=new T.Vector3();
  const spark=makeDust(scene,false),smoke=makeDust(scene,true);
  const waveGeo=new T.RingGeometry(.89,1,56);
  const waves=Array.from({length:5},()=>({mesh:ground(scene,waveGeo,0xffaa56,.6),birth:-1e9,life:.4,size:1}));
  let waveClock=0,clipName=null,clipAt=0,clock=0,lastEvent=0,lastEnemy=null,walk=0,idle=0,wake=0,defeatBurst=0;
  let warning=null,sparks=0,smokes=0,healthPose='hidden',phase=1,cameraShake=0,activeAttack=null;
  const y1=new T.Vector3(),y2=new T.Vector3(),tmp=new T.Vector3(),modeHue=new T.Color(),stunHue=new T.Color(0x93fff2),rageHue=new T.Color(0xff244a),heatedHue=new T.Color(0xffb935);
  function pulse(x,z,size,t,color,life=.38){
    const w=waves[waveClock++%waves.length];w.birth=t;w.size=size;w.life=life;
    w.mesh.position.set(x,.068+.0004*(waveClock%5),z);w.mesh.material.color.setHex(color);
  }
  function world(name,v=tmp){return sockets[name].getWorldPosition(v);}
  function sample(name,progress){
    const act=acts.get(name)??acts.get('Idle');
    if(clipName!==name){
      if(clipName)acts.get(clipName)?.stop();
      act.reset().setEffectiveWeight(1).play();act.paused=true;clipName=name;
    }
    clipAt=clamp01(progress);
    act.time=act.getClip().duration*clipAt;mixer.update(0);
  }
  function fullReset(){
    mixer.stopAllAction();root.visible=shadow.visible=guide.visible=lane.visible=orb.visible=sky.root.visible=false;
    for(const w of Object.values(warnings))w.root.visible=false;
    for(const w of waves){w.birth=-1e9;w.mesh.visible=false;}
    spark.reset();smoke.reset();
    waveClock=clock=lastEvent=walk=idle=wake=defeatBurst=cameraShake=0;
    clipName=lastEnemy=warning=activeAttack=null;
    clipAt=sparks=smokes=0;phase=1;healthPose='hidden';
  }
  function warningUpdate(a,p,t,showDebug){
    lane.visible=false;for(const w of Object.values(warnings))w.root.visible=false;
    const name=a.state, attack=a.attackSpec??warningSets[name], winding=a.attackStage==='windup', active=a.attackStage==='active';
    if(!atkNames.has(name)||!attack||(!winding&&!(active&&(showDebug||attack.shape==='landing'||attack.shape==='sky'))))return null;
    const frac=a.clipProgress??0,yaw=a.attackYaw??a.lockedYaw??a.yaw,alpha=winding?.19+.22*clamp01(frac*2):.18;
    if(attack.shape==='charge'){
      const origin=a.attackOrigin??p, len=attack.range, width=attack.halfWidth*2;
      lane.visible=true;lane.position.set(origin.x,.047,origin.z);lane.rotation.y=yaw;lane.scale.set(width,1,len);
      laneBase.material.opacity=alpha;laneBase.material.color.setHex(winding?danger.Charge:0xef7766);
      for(const chevron of chevrons)chevron.material.opacity=.45+.28*Math.sin(t*12);
      return {name,shape:'charge',yaw,len,width};
    }
    let area=warnings[name];
    if(Number.isFinite(attack.angle)&&attack.angle!==warningAngles[name]){
      scene.remove(area.root);
      area.root.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
      warningAngles[name]=attack.angle;
      area=warnings[name]=sector(scene,1,attack.angle,danger[name],.25);
    }
    const center=attack.shape==='landing'?a.missile:attack.shape==='sky'?a.skyMissile:p;
    if(!center)return null;
    area.set(center,true,yaw,.046);area.style(attack.shape==='sky'&&center.locked?0xff4f40:danger[name],attack.shape==='landing'||attack.shape==='sky'?.42+.14*Math.sin(t*17):alpha);
    area.root.scale.set(attack.range,1,attack.range);
    return {name,shape:attack.shape,yaw,radius:attack.range,angle:attack.angle,x:center.x,z:center.z,...(attack.shape==='sky'?{locked:center.locked}:{})};
  }
  function effects(a,b,t){
    for(const e of b.events){
      if(e.id<=lastEvent)continue;lastEvent=e.id;
      if(e.actorId!=null&&e.actorId!==a.id)continue;
      if(e.type==='boss-impact'){
        const name=e.attack??a.state, c=danger[name]??0xffb35e;
        if((name==='UnpoMissile'||name==='SkyMissile')&&e.landing){
          const {x,z}=e.landing;
          pulse(x,z,e.radius,t,c,.58);spark.emit(y2.set(x,.12,z),t,17,0xffb664,1.06);
          smoke.emit(y2,t,6,0xb78565);cameraShake=Math.max(cameraShake,.08);
        }else if(name==='GroundSlam'||name==='SpinAttack'){
          const feet=world('GroundImpact',y1);
          const x=name==='GroundSlam'?feet.x:a.x,z=name==='GroundSlam'?feet.z:a.z;
          pulse(x,z,e.radius??a.attackSpec?.range??3.5,t,c,name==='GroundSlam'?.62:.38);
          spark.emit(y2.set(x,.14,z),t,name==='GroundSlam'?16:10,c,1.25);
          if(name==='GroundSlam'){smoke.emit(y2,t,7,0xa89c8c,1.36);cameraShake=Math.max(cameraShake,.12);}
        }else{
          const at=name==='Punch'?world('Fist_R',y1):world('Foot_L',y1);
          spark.emit(at,t,9,c,name==='Charge'?1.26:.85);
          if(name==='Charge')pulse(a.x,a.z,1.8,t,c);
        }
      }
      if(e.type==='boss-overheat'||e.type==='boss-enrage'){
        spark.emit(world('Eye',y1),t,12,e.type==='boss-enrage'?0xff6d54:0xffc95e);
        pulse(a.x,a.z,a.radius*1.5,t,e.type==='boss-enrage'?0xff6957:0xffb548,.50);
      }
    }
  }
  function draw(b,tween,dt,debug,stage={}){
    clock+=Math.max(0,Math.min(.10,dt||0));cameraShake*=Math.exp(-14*Math.max(0,dt||0));
    const a=b.enemies.find(x=>x.type==='boss'&&x.bossKind!=='dounkos');
    if(!a){if(lastEnemy)fullReset();return;}
    if(a!==lastEnemy){fullReset();lastEnemy=a;}
    phase=a.phase??1;
    const intro=stage.mode==='intro', defeat=stage.mode==='defeat'||stage.mode==='clear'||a.state==='Defeat';
    const introTime=stage.introTime??stage.elapsed??0, down=stage.defeatTime??0;
    const pos=interpolate(a,tween),vfxTime=clock;
    root.position.set(pos.x,intro?clamp(.18*(introTime-1),-.18,0):0,pos.z);
    root.rotation.set(0,pos.yaw,defeat?0:beamHitRoll(a,b.time));
    const dissolve=defeat?clamp01((down-1.24)/.70):0;
    root.scale.setScalar(1-dissolve*.99);
    root.visible=stage.mode!=='clear'&&dissolve<.999;
    shadow.visible=root.visible;shadow.position.set(pos.x,.021,pos.z);
    shadow.scale.set(a.radius*(1-dissolve),a.radius*.82*(1-dissolve),1);
    guide.visible=debug&&root.visible;guide.position.set(pos.x,.071,pos.z);guide.scale.setScalar(a.radius);

    if(defeat){sample('Defeat',down/1.9);healthPose='defeat';}
    else if(a.state==='FinisherHold'){if(!clipName)sample('Hit',1);healthPose='finisher';}
    else{
      walk+=(dt||0)*clamp((a.speed??0)/1.18,.48,1.65);
      idle+=(dt||0);
      const name=a.state==='Approach'?'Walk':a.attackSpec?.pose??(clips.has(a.state)?a.state:'Idle');
      const progress=name==='Walk'?(walk/clips.get(name).duration)%1:name==='Idle'?(idle/clips.get(name).duration)%1:a.clipProgress??0;
      sample(name,progress);
      healthPose=name==='Overheat'?'overheat':name==='Enrage'?'enrage':name==='Stagger'?'stagger':name==='Guard'?'guard':'steady';
    }
    model.updateMatrixWorld(true);
    const heat=a.state==='Overheat',enrage=a.state==='Enrage',stun=a.state==='Stagger',flash=a.flashUntil>b.time;
    const beat=.5+.5*Math.sin(clock*(heat?15:phase===2?7:4));
    for(const [m,base] of baseColors){
      modeHue.copy(base.color);
      if(phase===2)modeHue.lerp(rageHue,.82);
      if(heat)modeHue.lerp(heatedHue,.77);
      if(stun)modeHue.lerp(stunHue,.42);
      const intensity=base.intensity*(intro?clamp01((introTime-.22)*1.1)*.92+.10:
        heat?1.15+beat*.60:enrage?1.55+beat*.65:phase===2?1.34+beat*.37:1+.045*beat);
      m.emissive.copy(modeHue);
      m.emissiveIntensity=(intensity+(flash?.42:0))*(1-dissolve);
    }
    activeAttack=atkNames.has(a.state)?a.state:null;
    warning=warningUpdate(a,pos,b.time,debug);
    const m=a.missile;
    orb.visible=Boolean(m&&a.state==='UnpoMissile'&&a.attackStage==='active'&&!intro&&!defeat);
    if(orb.visible){
      const p=clamp01(m.progress);
      orb.position.set(m.fromX+(m.x-m.fromX)*p,2.65*(1-p)+.16*p+2.9*Math.sin(Math.PI*p),m.fromZ+(m.z-m.fromZ)*p);
      orb.rotation.set(p*Math.PI*5,p*Math.PI*6,p*Math.PI*4);
    }
    const skyShot=a.skyMissile;
    sky.root.visible=Boolean(skyShot&&a.attackStage==='active'&&!intro&&!defeat);
    if(sky.root.visible){
      const f=skyPosition(skyShot),p=skyPosition(skyShot,Math.max(0,skyShot.age-.014));
      sky.root.position.set(f.x,f.y,f.z);
      skyAxis.set(f.x-p.x,f.y-p.y,f.z-p.z);
      if(skyAxis.lengthSq()<.000001)skyAxis.set(0,1,0);
      sky.root.quaternion.setFromUnitVectors(skyNose,skyAxis.normalize());
      sky.exhaust.scale.setScalar(.92+.13*Math.sin(clock*43));
    }
    if(!intro&&!defeat)effects(a,b,vfxTime);
    if(intro&&introTime>.7&&wake===0){
      wake=clock+.28;pulse(a.x,a.z,a.radius*1.38,vfxTime,0xffa658,.49);
      smoke.emit(world('GroundImpact',y1),vfxTime,8,0x8494a9,1.32);
    }
    if((enrage||heat||a.state==='Charge'&&a.attackStage==='active')&&clock>=wake){
      wake=clock+(enrage?.075:heat?.112:.082);
      const left=world(a.state==='Charge'?'Foot_L':'Smoke_L',y1),right=world(a.state==='Charge'?'Foot_R':'Smoke_R',y2);
      smoke.emit(left,vfxTime,2,heat?0x9b8b90:0x94a0b0);
      smoke.emit(right,vfxTime,2,heat?0x9b8b90:0x94a0b0);
      spark.emit(right,vfxTime,enrage?6:3,enrage?0xff6858:0xffdc6c);
      if(enrage)cameraShake=Math.max(cameraShake,.05);
    }
    if(defeat&&stage.mode!=='clear'){
      const beats=[.09,.34,.61,.92,1.24];
      while(defeatBurst<beats.length&&down+1e-8>=beats[defeatBurst]){
        const at=world(['Chest','Fist_L','Fist_R','Eye','GroundImpact'][defeatBurst],y1);
        spark.emit(at,vfxTime,9+2*defeatBurst,defeatBurst%2?0xff9760:0xffe49a,1.15+.12*defeatBurst);
        smoke.emit(at,vfxTime,5,0x938095,1.10+.09*defeatBurst);
        pulse(at.x,at.z,a.radius*(1.21+.22*defeatBurst),vfxTime,defeatBurst===4?0xffdf8c:0xff905c,.42+.04*defeatBurst);
        cameraShake=Math.max(cameraShake,.05+.03*defeatBurst);defeatBurst++;
      }
    }
    sparks=spark.draw(vfxTime);smokes=smoke.draw(vfxTime);
    for(const w of waves){
      const p=(vfxTime-w.birth)/w.life;w.mesh.visible=p>=0&&p<1;
      if(w.mesh.visible){w.mesh.scale.setScalar(w.size*(.14+.86*(1-(1-p)**2)));w.mesh.material.opacity=.76*(1-p)**1.45;}
    }
  }
  return {render:draw,reset:fullReset,chest(){return root.visible?world('Chest'):null;},
    report(){return {visible:root.visible,position:root.position.toArray(),dimensions:dims.toArray(),modelScale,
      clip:clipName,clipProgress:clipAt,phase,healthPose,activeAttack,warning,sparks,smoke:smokes,cameraShake,
      skyMissile:sky.root.visible?{position:sky.root.position.toArray()}:null,
      missile:orb.visible?{position:orb.position.toArray(),spin:orb.rotation.y}:null,
      socketNames:Object.keys(sockets),boneCount:boneNames.size,clips:[...clips.keys()],
      glow:[...emitters.values()].map(m=>({color:m.emissive.getHex(),intensity:m.emissiveIntensity})),
      rings:waves.filter(w=>w.mesh.visible).length,defeatBursts:defeatBurst};}
  };
}
