import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {attachLocomotion} from './animation.mjs?v=56bd871';
import {chargeVisual as cv} from './charge-visual-config.mjs?v=wart-regrowth-1';
function socketPositions(gltf){
  const emitter=gltf.scene.getObjectByName('BeamOrigin'), clip=gltf.animations.find(x=>x.name==='BeamAttack');
  if(!emitter||!clip)throw Error('Missing BeamOrigin or BeamAttack in companion GLB');
  const mixer=new THREE.AnimationMixer(gltf.scene), action=mixer.clipAction(clip);
  action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;action.play();
  const n=120, samples=[], p=new THREE.Vector3();
  for(let i=0;i<=n;i++){
    mixer.setTime(i===n?clip.duration-1e-8:clip.duration*i/n);
    emitter.getWorldPosition(p);samples.push({x:p.x,y:p.y,z:p.z});
  }
  mixer.stopAllAction();mixer.uncacheRoot(gltf.scene);
  return progress=>{
    const q=Math.min(n,Math.max(0,progress*n)),i=Math.floor(q),a=samples[i],b=samples[Math.min(n,i+1)],v=q-i;
    return {x:a.x+(b.x-a.x)*v,y:a.y+(b.y-a.y)*v,z:a.z+(b.z-a.z)*v};
  };
}
function material(color,roughness=.88){return new THREE.MeshStandardMaterial({color,roughness});}
function piece(geo,mat,x,y,z,group){
  const obj=new THREE.Mesh(geo,mat);obj.position.set(x,y,z);group.add(obj);return obj;
}
function surface(w,d,m,x,y,z,scene){
  const o=piece(new THREE.PlaneGeometry(w,d),m,x,y,z,scene);o.rotation.x=-Math.PI/2;return o;
}
function lineSegments(points,color,scene){
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  const l=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color}));scene.add(l);return l;
}
function field(scene,world){
  const b=world.bounds, w=b.maxX-b.minX, d=b.maxZ-b.minZ, mx=(b.maxX+b.minX)/2,mz=(b.maxZ+b.minZ)/2;
  piece(new THREE.BoxGeometry(w,.34,d),material(0x365f58),mx,-.18,mz,scene);
  surface(w,d,material(0x508276),mx,0,mz,scene);
  const path=material(0x629883), edge=material(0x8ad0af), marks=material(0xb4debd);
  surface(4.25,d-.22,path,0,.003,mz,scene);
  for(const x of [-2.13,2.13])surface(.035,d-.28,edge,x,.006,mz,scene);
  const grid=[],gridStart=world.industrialEnd??b.minZ;
  for(let x=b.minX;x<=b.maxX+.01;x+=world.grid)grid.push(x,.015,gridStart,x,.015,b.maxZ);
  for(let z=gridStart;z<=b.maxZ+.01;z+=world.grid)grid.push(b.minX,.015,z,b.maxX,.015,z);
  lineSegments(grid,0x568b7e,scene);
  const frame=[];
  for(const y of [.045,.11]){
    frame.push(b.minX,y,b.minZ,b.maxX,y,b.minZ,b.maxX,y,b.minZ,b.maxX,y,b.maxZ,
      b.maxX,y,b.maxZ,b.minX,y,b.maxZ,b.minX,y,b.maxZ,b.minX,y,b.minZ);
  }
  lineSegments(frame,0x93bfa9,scene);
  const chevronGeo=new THREE.BufferGeometry();
  chevronGeo.setAttribute('position',new THREE.Float32BufferAttribute(
    [-.38,0,-.19, 0,0,.18,-.27,0,-.19, .38,0,-.19,.27,0,-.19,0,0,.18,
     -.27,0,-.19,0,0,.18,0,0,.07,.27,0,-.19,0,0,.07,0,0,.18],3));
  chevronGeo.computeVertexNormals();
  const chevronMat=new THREE.MeshBasicMaterial({color:0xb5e1c2,side:THREE.DoubleSide});
  for(let z=world.industrialEnd??2;z<34;z+=3.2)piece(chevronGeo,chevronMat,0,.02,z,scene);
  for(const x of [-3.55,3.55])for(let z=world.industrialEnd??1;z<35;z+=3.1)surface(.2,.38,marks,x,.02,z,scene);
  const lip=material(0x2f514d), rocks=material(0x718aa4), rockTop=material(0xafc3c8);
  const pots=material(0x627b77), plant=material(0x9bc39b), plantBright=material(0xb1d6a3);
  const cargoShell=material(0x6e5953), cargoFrame=material(0x3d4d59), cargoEdge=material(0x9e8b64);
  for(const o of world.obstacles){
    if(o.districtProp)continue; // District meshes use these exact collider dimensions.
    const g=new THREE.Group();g.position.set(o.x,0,o.z);scene.add(g);
    if(o.visual==='foundry-cargo'){
      const box=(w,h,d,mat,x,y,z)=>piece(new THREE.BoxGeometry(w,h,d),mat,x,y,z,g);
      box(o.w*.94,o.h*.82,o.d*.94,cargoShell,0,o.h*.50,0);
      for(const y of [.085,o.h-.065])box(o.w,.13,o.d,cargoFrame,0,y,0);
      for(const x of [-.421,.421])for(const z of [-.42,.42])
        box(o.w*.15,o.h-.22,o.d*.15,cargoFrame,x*o.w,o.h*.50,z*o.d);
      for(const x of [-.49,.49])for(const z of [-.22,0,.22])
        box(o.w*.022,o.h*.65,o.d*.029,cargoEdge,x*o.w,o.h*.5,z*o.d);
      box(o.w*.067,o.h*.57,.048,cargoFrame,0,o.h*.50,-o.d*.48);
      box(o.w*.33,.21,.048,cargoEdge,-o.w*.24,o.h*.65,-o.d*.48);
      continue;
    }
    piece(new THREE.BoxGeometry(o.w,.12,o.d),lip,0,.06,0,g);
    piece(new THREE.BoxGeometry(o.w*.96,o.h-.15,o.d*.95),o.kind==='fern'?pots:rocks,0,o.h/2,0,g);
    piece(new THREE.BoxGeometry(o.w*.92,.10,o.d*.91),o.kind==='fern'?plantBright:rockTop,0,o.h-.035,0,g);
    if(o.kind==='fern'){
      for(const [x,z,s] of [[-.44,-.22,.3],[.38,.13,.36],[.12,-.42,.21]]){
        piece(new THREE.DodecahedronGeometry(s,0),plant,x,o.h+s*.27,z,g);
      }
    }else{
      piece(new THREE.BoxGeometry(o.w*.18,.025,o.d*.54),lip,-o.w*.30,o.h+.022,0,g);
      piece(new THREE.BoxGeometry(o.w*.14,.025,o.d*.35),lip,o.w*.27,o.h+.022,0,g);
    }
  }
  const pillar=material(0x4d657d), inset=material(0xd8c589);
  for(const x of [-3.25,3.25]){
    piece(new THREE.BoxGeometry(.62,2.35,.62),pillar,x,1.17,32.8,scene);
    piece(new THREE.BoxGeometry(.70,.14,.68),inset,x,2.38,32.8,scene);
  }
  surface(6.7,.30,inset,0,.025,32.8,scene);
}
function ring(radius,color,scene){
  const pts=[];
  for(let i=0;i<48;i++){const t=i*Math.PI*2/48;pts.push(radius*Math.cos(t),.034,radius*Math.sin(t));}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
  const l=new THREE.LineLoop(geo,new THREE.LineBasicMaterial({color}));l.visible=false;scene.add(l);return l;
}
export function createScene(element,cfg,keepBuffer=false){
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(cfg.render.clearColor);
  scene.fog=new THREE.Fog(cfg.render.clearColor,28,75);
  const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:keepBuffer});
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.setPixelRatio(Math.min(devicePixelRatio,cfg.render.pixelRatioCap));element.append(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xfff3dd,0x85a6bd,1.83));
  const sun=new THREE.DirectionalLight(0xffebbb,2.14);sun.position.set(-5,9,-7);scene.add(sun);
  const fill=new THREE.DirectionalLight(0xb8dfff,1);fill.position.set(4,4,7);scene.add(fill);
  field(scene,cfg.world);
  const marks=cfg.world.obstacles.map(o=>{
    const y=.037,l=o.x-o.w/2,r=o.x+o.w/2,b=o.z-o.d/2,f=o.z+o.d/2;
    const line=lineSegments([l,y,b,r,y,b,r,y,b,r,y,f,r,y,f,l,y,f,l,y,f,l,y,b],0xffcc76,scene);
    line.visible=false;return line;
  });
  const loader=new GLTFLoader(), actorViews=[];
  async function actor(url,radius,color,fighter=false){
    const gltf=await loader.loadAsync(url);
    const group=new THREE.Group();group.add(gltf.scene);scene.add(group);
    gltf.scene.scale.setScalar(cfg.render.modelScale);
    const skinned=[];gltf.scene.traverse(o=>{if(o.isSkinnedMesh){o.frustumCulled=false;skinned.push(o);}});
    if(!skinned.length)throw Error('スキン付きメッシュがありません: '+url);
    const beamSocket=fighter?null:socketPositions(gltf);
    // The v12 warts are part of the head surface: hide them by morphing, not
    // by changing the visibility of the whole head. Keep the legacy accessory path.
    const integratedHead=fighter?gltf.scene.getObjectByName('Ibojitch_Head'):null;
    const toggled=integratedHead?{visible:true}:gltf.scene.getObjectByName(fighter?'Ibojitch_Warts':'Kirejitch_Bandage');
    if(!toggled)throw Error('Missing character accessory in GLB: '+url);
    const wartMats=new Map(), wartMorphs=[];
    // Isolate these from body hit-flash materials so only the wart meshes glow.
    if(fighter)(integratedHead??toggled).traverse(node=>{
      if(!node.isMesh)return;
      const morph=node.morphTargetDictionary?.WartsBuried;
      if(morph!==undefined)wartMorphs.push([node.morphTargetInfluences,morph]);
      const clone=source=>{
        if(!source.emissive||(integratedHead&&!source.name.startsWith('IbojitchWartGlow')))return source;
        const m=source.clone();
        wartMats.set(m,{color:m.color.clone(),emissive:m.emissive.clone(),intensity:m.emissiveIntensity});
        return m;
      };
      node.material=Array.isArray(node.material)?node.material.map(clone):clone(node.material);
    });
    if(fighter&&!wartMorphs.length)throw Error('Missing WartsBuried pose in player GLB: '+url);
    const gold=new THREE.Color(cv.wartGold),spark=new THREE.Color(cv.wartEmission);
    let chargeGlow=0;
    const motion=attachLocomotion(gltf,cfg,fighter);
    const shadow=piece(new THREE.CircleGeometry(cfg.render.shadowRadius,24),new THREE.MeshBasicMaterial({color:0x102c30,transparent:true,opacity:.32,depthWrite:false}),0,.026,0,scene);
    shadow.rotation.x=-Math.PI/2;shadow.scale.y=.72;
    const guide=ring(radius,color,scene);
    const view={motion,group,guide,skinned,beamSocket,toggled,wartMats,get chargeGlow(){return chargeGlow;},get wartInset(){return wartMorphs[0]?.[0][wartMorphs[0][1]]??0;},meta:{clips:gltf.animations.map(x=>x.name),meshes:skinned.length,integratedWarts:Boolean(integratedHead)},update(p,speed,dt,state,details={}){
      group.position.set(p.x,0,p.z);group.rotation.y=p.yaw+2*Math.PI*Math.min(1,Math.max(0,((details.spinProgress??0)-.16)/.65));shadow.position.x=guide.position.x=p.x;shadow.position.z=guide.position.z=p.z;
      motion.update(speed,dt,state,details);
      toggled.visible=fighter?details.warts!==false:state!=='BeamAttack';
      const u=Math.min(1,Math.max(0,(details.wartGrowthAge??cv.wartGrowSeconds)/cv.wartGrowSeconds));
      const inset=toggled.visible?1-u*u*(3-2*u):1;
      for(const [weights,index] of wartMorphs)weights[index]=inset;
      chargeGlow=fighter&&toggled.visible&&details.charge?.active?Math.min(1,Math.max(0,details.charge.progress??0)):0;
      for(const [m,s] of wartMats){
        const amount=chargeGlow ** .72;
        m.color.copy(s.color).lerp(gold,.86*amount);
        m.emissive.copy(s.emissive).lerp(spark,amount);
        m.emissiveIntensity=s.intensity*(1-amount)+cv.wartMaxEmission*amount;
      }
    }};
    actorViews.push(view);return view;
  }
  return {scene,renderer,actor,resize(w,h){renderer.setSize(w,h,false);},
    debug(on){marks.forEach(m=>m.visible=on);actorViews.forEach(v=>v.guide.visible=on);},
    get overlayCount(){return [...marks,...actorViews.map(x=>x.guide)].filter(o=>o.visible).length;}};
}
