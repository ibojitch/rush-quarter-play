import * as T from 'three';
export function addStageScenery(scene,spec){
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
  for(let z=35.5;z<86;z+=2.7){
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
      plane(rails,blue,0,zone.enter+1.9,5.4,3.7,.039);
      plane(rails,safe,0,zone.enter+1.9,.50,1.7,.074);
      plane(rails,safe,0,zone.enter+1.9,1.7,.50,.074);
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
    for(const o of gates){const closed=s.zone===o.zone&&['fight','intro','finisher','defeat'].includes(s.mode);o.nodes.visible=closed;o.m.visible=!closed;}
  }};
}
