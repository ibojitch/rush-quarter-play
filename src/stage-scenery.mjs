import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {assetUrl} from './asset-url.mjs';
export async function addFoundry(scene,zone) {
  const asset='./assets/black-iron-gate.glb';
  try {
    const {scene:model}=await new GLTFLoader().loadAsync(assetUrl(asset));
    model.name='Black Iron Gate / foundry';
    model.position.z=zone.enter;
    let batches=0, triangles=0;
    model.traverse(node=>{
      if(!node.isMesh)return;
      batches++;
      const g=node.geometry;
      triangles+=(g.index?.count??g.attributes.position.count)/3;
    });
    scene.add(model);
    return {loaded:true,batches,triangles};
  } catch (error) {
    // Decoration must never prevent the existing stage from booting.
    console.warn('Foundry scenery unavailable; using the base stage.',error);
    return {loaded:false,batches:0,triangles:0};
  }
}
export function addStageScenery(scene,spec,cfg){
  const rails=new T.Group();scene.add(rails);
  const ink=(color,opacity=1)=>new T.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1});
  const pale=ink(0x8fe7c5,.75),safe=ink(0x83eabc,.82),danger=ink(0xff674b,.76),blue=ink(0x73d7ff,.40),amber=ink(0xf0aa67,.58);
  const steel=new T.MeshStandardMaterial({color:0x304951,roughness:.9});
  const pad=new T.PlaneGeometry(1,1), post=new T.BoxGeometry(1,1,1);
  function plane(parent,mat,x,z,w,l,y=.05){
    const m=new T.Mesh(pad,mat);m.rotation.x=-Math.PI/2;m.scale.set(w,l,1);m.position.set(x,y,z);parent.add(m);return m;
  }
  function pieces(name){
    const o=new T.Group();o.name=name;rails.add(o);return o;
  }
  function block(parent,mat,x,y,z,w,h,d){
    const b=new T.Mesh(post,mat);b.position.set(x,y,z);b.scale.set(w,h,d);parent.add(b);return b;
  }
  function marker(z,label,rest){
    const can=document.createElement('canvas');can.width=256;can.height=56;
    const cx=can.getContext('2d');cx.fillStyle='#13262d';cx.fillRect(0,0,256,56);
    cx.strokeStyle=rest?'#81efb9':'#c6d6a8';cx.lineWidth=3;cx.strokeRect(3,3,250,50);
    cx.fillStyle=rest?'#a9ffe4':'#f5f9d5';cx.font='800 26px system-ui';cx.textAlign='center';cx.textBaseline='middle';cx.fillText(label,128,27);
    const t=new T.CanvasTexture(can);t.colorSpace=T.SRGBColorSpace;t.center.set(.5,.5);t.rotation=Math.PI;
    const m=new T.MeshBasicMaterial({map:t,transparent:false});plane(rails,m,0,z,3.5,.76,.064);
  }
  const stations=[];
  const deckMat=ink(0x143e41,.86),usedDeck=ink(0x172e33,.78);
  const liveCell=new T.MeshStandardMaterial({color:0x86ffb9,emissive:0x28e888,emissiveIntensity:.9,roughness:.42});
  const usedCell=new T.MeshStandardMaterial({color:0x557a70,emissive:0x315b47,emissiveIntensity:.24,roughness:.7});
  function signText(ready){
    const sign=document.createElement('canvas');sign.width=512;sign.height=128;
    const ctx=sign.getContext('2d');
    ctx.fillStyle='#0b211c';ctx.fillRect(0,0,512,128);
    ctx.strokeStyle=ready?'#73ffab':'#628d80';ctx.lineWidth=6;ctx.strokeRect(4,4,504,120);
    ctx.fillStyle=ready?'#b4ffbd':'#aac9b5';ctx.font='900 49px system-ui';
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('ボジステーション',256,47);
    ctx.font='800 28px system-ui';ctx.fillText(ready?'＋ FULL HP  ／  回復':'補給済み',256,97);
    const tex=new T.CanvasTexture(sign);tex.colorSpace=T.SRGBColorSpace;
    return new T.MeshBasicMaterial({map:tex,side:T.DoubleSide,toneMapped:false});
  }
  const signReady=signText(true),signUsed=signText(false);
  function addStation(zone){
    const node=pieces('ボジステーション');
    const x=cfg?.healing?.station?.x??0,z=cfg?.healing?.station?.z??zone.enter+1.9;
    const deck=plane(node,deckMat,x,z,5.2,3.45,.084), lamps=[], channels=[];
    for(const dx of [-2.15,2.15]){
      const side=x+dx;
      channels.push(plane(node,safe,side,z,.12,3.11,.093));
      block(node,steel,side,.43,z+.83,.59,.86,.52);
      lamps.push(block(node,liveCell,side,.90,z+.83,.47,.13,.42));
    }
    // Leave the center unobstructed; floor cross and inclined display mark the supply point.
    channels.push(plane(node,safe,x,z-.07,.36,1.33,.094),plane(node,safe,x,z-.07,1.34,.37,.094));
    const sign=new T.Mesh(pad,signReady);
    sign.position.set(x,1.06,z+1.39);sign.scale.set(2.65,.68,1);
    sign.rotation.set(-.40,Math.PI,0,'YXZ');
    node.add(sign);
    stations.push({node,deck,lamps,channels,sign,status:null});
  }

  for(let z=cfg?.world.industrialEnd??35.5;z<86;z+=2.7){
    for(const x of [-2.12,2.12])plane(rails,pale,x,z,.075,1.13);
    const m=plane(rails,pale,0,z,.2,.68);
    m.rotation.z=.66;
    const n=plane(rails,pale,.40,z,.2,.68);n.rotation.z=-.66;
  }
  marker(1.6,'START',false);
  const gates=[];
  for(const zone of spec.zones){
    marker(zone.enter+.6,zone.label,zone.kind==='rest');
    const color=zone.kind==='boss'?amber:blue;
    for(const x of [-10.7,10.7]){
      block(rails,steel,x,.45,zone.enter,.49,.90,.48);
      block(rails,color,x,.927,zone.enter,.45,.08,.42);
    }
    if(zone.kind==='rest'){
      addStation(zone);
      continue;
    }
    for(const [tag,z] of [['front',zone.exit],['rear',zone.enter-spec.retreatBuffer]]){
      const nodes=pieces(zone.id+'-'+tag);
      const beam=block(nodes,danger,0,.62,z,23.6,.052,.08);
      plane(nodes,danger,0,z,23.6,.21,.077);
      const m=plane(rails,safe,0,z,23.6,.085,.061);
      gates.push({nodes,beam,m,zone});
    }
  }
  return {render(s){
    for(const o of stations){
      const state=s.stationState??(s.boss?'inactive':s.healed?'used':'ready');
      if(state===o.status)continue;
      o.status=state;o.node.userData.state=state;o.node.visible=state!=='inactive';
      const ready=state==='ready';
      o.deck.material=ready?deckMat:usedDeck;
      for(const lamp of o.lamps)lamp.material=ready?liveCell:usedCell;
      for(const channel of o.channels)channel.material=ready?safe:blue;
      o.sign.material=ready?signReady:signUsed;
    }
    for(const o of gates){const closed=s.zone===o.zone&&['fight','intro','finisher','defeat'].includes(s.mode);o.nodes.visible=closed;o.m.visible=!closed;}
  },report(){return {stationState:stations[0]?.status??null};}};
}
