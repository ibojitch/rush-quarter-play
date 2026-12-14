import * as T from 'three';

// Player's Missile mesh ported from ibojitch/shoot game.js, commit fc68aa6.
// Original geometry, palette, fins and flame preserved; no SHOOT movement code.
export function makeShootMissile(){
  const root=new T.Group();root.name='SHOOT_Missile';
  const standard=(color,metalness,roughness,flatShading=false)=>new T.MeshStandardMaterial({color,metalness,roughness,flatShading});
  const glow=(color,opacity)=>new T.MeshBasicMaterial({color,opacity,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  const wing=standard(0x278fa9,.6,.4),body=standard(0xc9e8ee,.55,.35),tail=standard(0x17334e,.85,1,true);
  const box=new T.BoxGeometry(1,1,1),flame=new T.ConeGeometry(.17,.75,6);
  function part(group,g,m,x=0,sx=1,sy=1,sz=1){
    const o=new T.Mesh(g,m);o.position.x=x;o.scale.set(sx,sy,sz);group.add(o);return o;
  }
  const mesh=new T.Group();root.add(mesh);mesh.scale.setScalar(1.6);
  part(mesh,new T.CylinderGeometry(.13,.13,.65,8),body).rotation.z=-Math.PI/2;
  part(mesh,new T.ConeGeometry(.13,.3,8),wing,.475).rotation.z=-Math.PI/2;
  part(mesh,box,tail,-.36,.12,.23,.23);
  part(mesh,box,wing,-.20,.25,.48,.045);
  part(mesh,box,wing,-.20,.25,.045,.48);
  const exhaust=new T.Group();exhaust.position.x=-.46;mesh.add(exhaust);
  part(exhaust,flame,glow(0xff751e,.65),-.375).rotation.z=Math.PI/2;
  part(exhaust,flame,glow(0xffe9a2,.9),-.23,.45,.62,.45).rotation.z=Math.PI/2;
  return {root,exhaust};
}
