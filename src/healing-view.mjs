import * as T from 'three';

const labels={small:'ボジポーション（小）',large:'ボジポーション（大）',capsule:'回復カプセル',station:'ボジステーション'};
const bodyProfiles={
  small:[[0,-.27],[.16,-.27],[.26,-.16],[.28,.01],[.22,.14],[.10,.22],[.1,.32],[0,.32]],
  large:[[0,-.31],[.23,-.31],[.33,-.23],[.34,.09],[.30,.17],[.15,.25],[.15,.36],[0,.36]],
  capsule:[[0,-.39],[.13,-.36],[.20,-.27],[.22,-.16],[.22,.16],[.20,.27],[.13,.36],[0,.39]]
};

export function addHealingView(scene,overlayParent,cfg){
  const group=new T.Group();
  group.name='healing pickups';
  scene.add(group);
  const overlay=document.createElement('div');
  overlay.dataset.healingFeedback='';
  Object.assign(overlay.style,{position:'absolute',inset:'0',pointerEvents:'none',overflow:'hidden',zIndex:'1'});
  overlayParent.append(overlay);
  const notice=document.createElement('p');
  notice.setAttribute('role','status');
  Object.assign(notice.style,{position:'absolute',width:'1px',height:'1px',padding:'0',margin:'-1px',overflow:'hidden',clipPath:'inset(50%)',whiteSpace:'nowrap'});
  overlay.append(notice);

  const lit=(color,emissive,intensity)=>new T.MeshStandardMaterial({
    color,emissive,emissiveIntensity:intensity,roughness:.4,metalness:.12,flatShading:true
  });
  const glint=new T.MeshBasicMaterial({color:0xe5ffcb,toneMapped:false,side:T.DoubleSide});
  const shadow=new T.MeshBasicMaterial({color:0x6bf9a2,transparent:true,opacity:.56,depthWrite:false,toneMapped:false});
  const ringGeo=new T.RingGeometry(.79,1,18).rotateX(-Math.PI/2);
  const bandGeo=new T.CylinderGeometry(1,1,1,10);
  const glyph=new T.Shape();
  for(const [x,y] of [[-1,-.28],[-.28,-.28],[-.28,-1],[.28,-1],[.28,-.28],[1,-.28],[1,.28],[.28,.28],[.28,1],[-.28,1],[-.28,.28],[-1,.28]]) {
    if(x===-1&&y===-.28)glyph.moveTo(x,y);else glyph.lineTo(x,y);
  }
  glyph.closePath();
  const glyphGeo=new T.ShapeGeometry(glyph);
  const batch=(geometry,material)=>{
    let mesh,capacity=0;
    const grow=n=>{
      if(mesh){group.remove(mesh);mesh.dispose();}
      capacity=n;mesh=new T.InstancedMesh(geometry,material,n);
      mesh.count=0;mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      group.add(mesh);
    };
    grow(16);
    return {clear(){mesh.count=0;},push(matrix){
      if(mesh.count>=capacity){
        const old=mesh.instanceMatrix.array.slice(0,mesh.count*16),size=mesh.count;
        grow(capacity*2);mesh.instanceMatrix.array.set(old);mesh.count=size;
      }
      mesh.setMatrixAt(mesh.count++,matrix);
    },flush(){mesh.visible=mesh.count>0;mesh.instanceMatrix.needsUpdate=true;},count(){return mesh.count;}};
  };
  const bodies=Object.fromEntries(Object.entries(bodyProfiles).map(([key,path])=>[key,batch(
    new T.LatheGeometry(path.map(([x,y])=>new T.Vector2(x,y)),key==='large'?8:10),
    key==='small'?lit(0x55cd86,0x2dfa85,.67):
      key==='large'?lit(0x32e99f,0x0cc576,.86):lit(0xb2e776,0x65ed51,.7)
  )]));
  const collar=batch(bandGeo,lit(0xe1ffe8,0x6ffbc7,.72));
  const cross=batch(glyphGeo,glint), floor=batch(ringGeo,shadow);
  const batches=[...Object.values(bodies),collar,cross,floor];
  const dummy=new T.Object3D(), v=new T.Vector3(), axis=new T.Vector3(0,1,0), twist=new T.Quaternion();
  const toward=new T.Vector3(), world=new T.Vector3(), orient=new T.Quaternion();
  const onScreen=(p,c)=>p.z>=-1&&p.z<=1&&Math.abs(p.x)<=1+c&&Math.abs(p.y)<=1+c;

  let cursor=0,time=0,visible=0;
  const floats=[];
  const reduce=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
  function release(f){ f.label.remove();group.remove(f.ring);f.ring.material.dispose(); }
  function addFloat(e,p){
    if(!Number.isFinite(e.amount)||e.amount<=0)return;
    if(floats.length>=5)release(floats.shift());
    const label=document.createElement('span');
    label.dataset.healAmount=String(e.amount);
    const amount=String(Math.round(e.amount*100)/100);
    label.textContent='+'+amount+' HP';
    label.setAttribute('aria-hidden','true');
    Object.assign(label.style,{
      position:'absolute',top:'0',left:'0',whiteSpace:'nowrap',
      background:'#13331fe8',border:'1px solid #a4f3b1',borderRadius:'999px',
      color:'#c7ffad',padding:'4px 8px',font:'900 var(--field-feedback-size, clamp(15px, 2.7vmin, 25px)) var(--game-body)',
      fontVariantNumeric:'tabular-nums',lineHeight:'1',textShadow:'0 1px 4px #06190a'
    });
    overlay.append(label);
    notice.textContent=(labels[e.kind]??'回復')+'：'+amount+' HP回復';
    const ring=new T.Mesh(ringGeo,new T.MeshBasicMaterial({
      color:0xb9ff8e,transparent:true,opacity:.9,depthWrite:false,toneMapped:false
    }));
    const x=e.x??p.x,z=e.z??p.z;
    ring.position.set(x,.11,z);
    group.add(ring);
    floats.push({label,ring,x,z,at:time});
  }
  function render({items,events,player,camera,dt=0}){
    time+=Math.max(0,dt||0);
    camera.updateMatrixWorld();
    camera.getWorldQuaternion(orient);
    toward.set(0,0,1).applyQuaternion(orient);
    for(const mat of batches)mat.clear();
    visible=0;
    for(const item of items){
      const part=Object.hasOwn(bodies,item.kind)?bodies[item.kind]:null;
      if(!part||!onScreen(v.set(item.x,.54,item.z).project(camera),.18))continue;
      visible++;
      const large=item.kind==='large', capsule=item.kind==='capsule';
      const spin=reduce?0:time*1.85+(item.x+item.z)*.42;
      const y=.54+(reduce?0:.078*Math.sin(time*4.5+item.x+item.z));
      dummy.position.set(item.x,y,item.z);
      dummy.quaternion.setFromAxisAngle(axis,spin);
      if(capsule){
        twist.setFromAxisAngle(v.set(0,0,1),.44);
        dummy.quaternion.multiply(twist);
      }
      dummy.scale.setScalar(1);dummy.updateMatrix();part.push(dummy.matrix);
      v.set(0,capsule?0:large?.365:.315,0).applyQuaternion(dummy.quaternion);
      dummy.position.add(v);dummy.scale.set(capsule?.232:large?.173:.135,capsule?.114:.115,capsule?.232:large?.173:.135);
      dummy.updateMatrix();collar.push(dummy.matrix);
      const reach=large?.34:capsule?.23:.29;
      dummy.position.set(item.x,y+.014,item.z).addScaledVector(toward,reach);
      dummy.quaternion.copy(orient);dummy.scale.setScalar(large?.116:.086);
      dummy.updateMatrix();cross.push(dummy.matrix);
      dummy.position.set(item.x,.057,item.z);dummy.quaternion.identity();
      dummy.scale.setScalar(large?.58:.44);dummy.updateMatrix();floor.push(dummy.matrix);
    }
    for(const mat of batches)mat.flush();
    for(const e of events){
      if(e.id<=cursor)continue;
      cursor=e.id;
      if(e.type==='heal')addFloat(e,player);
    }
    const width=overlay.clientWidth,height=overlay.clientHeight;
    for(let i=floats.length-1;i>=0;i--){
      const f=floats[i],age=time-f.at,progress=Math.min(1,age/1.07);
      if(progress>=1){release(f);floats.splice(i,1);continue;}
      f.ring.scale.setScalar(reduce?.87:.35+progress*1.65);
      f.ring.material.opacity=.90*(1-progress);
      world.set(f.x,1.55+(reduce?0:progress*.90),f.z).project(camera);
      f.label.hidden=!onScreen(world,0);
      if(!f.label.hidden){
        const left=(world.x+1)*.5*width,top=(1-world.y)*.5*height-(floats.length-i-1)*22;
        f.label.style.transform='translate3d('+left+'px,'+top+'px,0) translate(-50%,-50%)';
        f.label.style.opacity=String(Math.min(1,(1-progress)*3.4));
      }
    }
  }
  function reset(after=0){
    cursor=after;time=0;visible=0;notice.textContent='';
    for(const f of floats)release(f);
    floats.length=0;
    for(const mat of batches){mat.clear();mat.flush();}
  }
  return {render,reset,report:()=>({items:visible,floats:floats.length,effects:floats.length,pickupDraws:batches.filter(b=>b.count()).length})};
}

