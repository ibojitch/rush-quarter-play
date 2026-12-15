import * as T from 'three';
import {planIndustrialLayout} from './industrial-layout.mjs?v=district-victory-20261216';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const palette={
  asphalt:0x323e44, apron:0x485254, concrete:0x626567, dark:0x222c32,
  steel:0x455761, zinc:0x737d7f, rust:0x844c37, oxide:0x644136,
  paint:0xb99f67, faded:0x7c8780, tar:0x2d3437, teal:0x3d625f, lamp:0x9db6b7
};

function district(scene,name,z0,z1) {
  const root=new T.Group(); root.name=name; scene.add(root);
  const bins=new Map(), meshes=[];
  const add=(key,geo,x,y,z,rx=0,ry=0,rz=0)=>{
    geo.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(geo);
  };
  const box=(key,x,y,z,w,h,d)=>add(key,new T.BoxGeometry(w,h,d),x,y,z);
  const mark=(key,x,z,w,d,y=.022,turn=0)=>add(key,new T.PlaneGeometry(w,d),x,y,z,-Math.PI/2,turn);
  const pipe=(key,x,y,z,r,len,along)=>add(key,new T.CylinderGeometry(r,r,len,10,1),x,y,z,along==='z'?Math.PI/2:0,0,along==='x'?-Math.PI/2:0);
  function sign(text,sub,x,y,z,width=3.1,ground=false){
    const canvas=document.createElement('canvas');
    canvas.width=384; canvas.height=128;
    const c=canvas.getContext('2d');
    c.fillStyle=ground?'#434d50':'#253239';c.fillRect(0,0,384,128);
    c.fillStyle='#bab497';c.fillRect(12,12,6,104);
    c.font='bold 53px monospace';c.textBaseline='middle';c.fillText(text,35,48,332);
    c.font='24px monospace';c.fillStyle='#aab2a7';c.fillText(sub,36,99,331);
    const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
    const mesh=new T.Mesh(new T.PlaneGeometry(width,width/3),
      new T.MeshBasicMaterial({map:tex,side:T.DoubleSide,toneMapped:false}));
    mesh.position.set(x,y,z);
    if(ground)mesh.rotation.set(-Math.PI/2,0,Math.PI,'XYZ');
    else mesh.rotation.y=Math.PI;
    root.add(mesh); meshes.push(mesh);
  }
  function paving(key,l,r,from,to,y=.0205){
    mark(key,(l+r)/2,(from+to)/2,r-l,to-from,y);
  }
  function pavement({cross,label,sub}){
    paving('asphalt',-12,12,z0,z1);
    for(const side of [-1,1]){
      // Continuous service apron grounds the exterior equipment beyond the rail.
      box('apron',side*16.25,-.19,(z0+z1)/2,8.5,.36,z1-z0);
      paving('apron',side*9-3,side*9+3,z0,z1,.0208);
      paving('tar',side*6.05-.11,side*6.05+.11,z0,z1,.021);
      const gutter=side*10.95;
      paving('dark',gutter-.20,gutter+.20,z0,z1,.021);
      for(let z=z0+1.4;z<z1-.45;z+=2.6){
        for(let bar=-2;bar<=2;bar++)mark('zinc',gutter,z+bar*.075,.31,.023);
        mark('faded',side*5.84,z,.055,1.90);
        mark('tar',side*8.35,z+.35,4.2,.032);
      }
    }
    paving('apron',-5.8,5.8,cross-1.5,cross+1.5,.0209);
    for(let x=-5.1;x<=5.2;x+=.85) mark('faded',x,cross,.53,.055);
    for(let z=z0+3;z<z1-1;z+=3.55){
      if(Math.abs(z-cross)<1.85) continue;
      mark('paint',-.13,z,.073,.42,.025,.58);
      mark('paint',.13,z,.073,.42,.025,-.58);
    }
    sign(label,sub,2.1,.03,cross-.90,2.65,true);
    for(const x of [-4.8,4.8]){
      mark('tar',x,cross+2.4,.46,.57);
      for(let i=-2;i<=2;i++) mark('zinc',x,cross+2.4+i*.082,.36,.026,.024);
    }
  }
  function warehouse(side,z,number,color){
    const x=side*16.0,face=z-3.82;
    box('concrete',x,.34,z,7.65,.68,7.6);
    box(color,x,1.81,z,7.4,2.94,7.5);
    box('dark',x,3.4,z,7.74,.19,7.83);
    box('zinc',x,3.55,z,7.68,.11,7.75);
    box('dark',x,1.56,face,4.45,2.22,.16);
    box('steel',x,1.59,face-.09,4.02,1.92,.08);
    for(let i=0;i<9;i++)box('zinc',x,.68+i*.219,face-.146,3.99,.032,.024);
    for(const dx of [-2.25,2.25])box('paint',x+dx,1.43,face-.13,.105,1.52,.08);
    box('oxide',x,2.95,face-.20,5.0,.46,.14);
    sign(number,'FREIGHT / SERVICE',x,2.95,face-.28,2.20);
    box('steel',x,.23,face-.7,5.1,.46,1.34);
    box('lamp',x,2.67,face-.23,.48,.12,.07);
    for(const d of [-1.45,1.2,2.15])box('zinc',side*12.25,1.45,z+d,.085,1.64,.085);
    box('steel',x+side*1.8,3.85,z+.9,1.15,.5,1.18);
    for(let i=-2;i<=2;i++) box('dark',x+side*1.8+i*.16,3.96,z+.29,.065,.19,.07);
  }
  function freight(side,z,color){
    const x=side*13.7;
    box('dark',x,.18,z,2.7,.36,4.9);
    box(color,x,.92,z,2.55,1.38,4.75);
    box('steel',x,1.63,z,2.67,.12,4.91);
    for(let i=-4;i<=4;i++)
      box(i%2?'zinc':color,x-side*1.295,.91,z+i*.48,.12,1.22,.10);
    for(const dz of [-2.34,2.34])
      box('steel',x,.91,z+dz,2.68,1.53,.15);
    for(const dx of [-1.06,1.06])box('paint',x+dx,.89,z-2.43,.068,1.23,.036);
  }
  function fence(side,from,to){
    const x=side*12.31;
    box('concrete',x,.21,(from+to)/2,.46,.42,to-from);
    for(const y of [.52,1.49])box('steel',x,y,(from+to)/2,.10,.085,to-from);
    for(let z=from;z<=to+.02;z+=1.25)box('zinc',x,.93,z,.092,1.20,.092);
  }
  function duct(side,from,to){
    const x=side*13.24;
    for(const y of [.91,1.33]){
      pipe('rust',x,y,(from+to)/2,.125,to-from,'z');
      for(let z=from+.35;z<to;z+=1.95)pipe('zinc',x,y,z,.167,.17,'z');
    }
    for(let z=from+.9;z<to;z+=3.2)box('steel',x,.62,z,.38,1.24,.26);
  }
  function tank(side,z){
    const x=side*15.1;
    box('concrete',x,.17,z,4.4,.34,4.45);
    pipe('steel',x,1.66,z,1.3,2.65,'y');
    for(const y of [.51,1.13,2.38,2.99])pipe('zinc',x,y,z,1.37,.093,'y');
    pipe('oxide',x,3.20,z,.57,.36,'y');
    pipe('rust',x,2.58,z-1.6,.19,1.9,'y');
    pipe('rust',x,2.82,z-1.40,.19,.78,'z');
    sign('COOLANT','RETURN LOOP',x,1.73,z-1.31,1.46);
  }
  function prop({x,z,w,d,h,districtProp}){
    const X=(k)=>x+k*w, Z=(k)=>z+k*d, Y=(k)=>k*h;
    const part=(key,a,b,c,u,v,t)=>box(key,X(a),Y(b),Z(c),u*w,v*h,t*d);
    part('dark',0,.075,0,1,.15,1);
    if(districtProp==='barrier'){
      part('concrete',0,.42,0,.96,.65,.83);
      part('rust',0,.66,0,.94,.31,.60);
      part('dark',0,.60,-.43,.91,.20,.08);
      for(let i=-4;i<=4;i++)
        add('paint',new T.BoxGeometry(.054*w,.20*h,.012*d),X(i*.099),Y(.60),Z(-.475),0,0,-.50);
      for(const a of [-.41,.41]){
        part('steel',a,.83,0,.12,.27,.43);
        part('lamp',a,.977,0,.084,.044,.19);
      }
      return;
    }
    const cargo=districtProp==='cargo', body=cargo?'oxide':'teal';
    part(body,0,.53,0,.92,.76,.91);
    part('steel',0,.932,0,.98,.093,.97);
    for(const a of [-.43,.43])for(const b of [-.43,.43])
      part('steel',a,.52,b,.12,.84,.12);
    for(let i=-2;i<=2;i++){
      part('zinc',i*.117,.49,-.47,.019,.58,.031);
      part('zinc',.478,.49,i*.129,.027,.58,.033);
    }
    part('dark',-.18,.74,-.483,.34,.16,.023);
    part(cargo?'paint':'lamp',-.18,.743,-.495,.25,.055,.009);
    if(!cargo)for(const a of [-.18,0,.18])
      part('dark',a,.981,.10,.055,.018,.44);
    else for(const a of [-.30,.30])
      part('zinc',a,.985,.04,.032,.025,.60);
  }
  function finish(){
    for(const [key,parts] of bins){
      const geo=mergeGeometries(parts);
      for(const p of parts)p.dispose();
      geo.computeBoundingSphere();
      const mat=new T.MeshStandardMaterial({color:palette[key],roughness:.94});
      const mesh=new T.Mesh(geo,mat);mesh.name=name+' / '+key;root.add(mesh);meshes.push(mesh);
    }
    return {name,batches:meshes.length,triangles:meshes.reduce((n,o)=>n+(o.geometry.index?.count??o.geometry.attributes.position.count)/3,0)};
  }
  return {pavement,warehouse,freight,fence,duct,tank,prop,finish};
}

// Existing dressing is bound to zone IDs, not to their position in the array.
const dressing={
  area1:{label:'01 / INTAKE',sub:'FREIGHT RECEIVING',crossOffset:2.3,
    place(d){d.warehouse(-1,2.35,'DOCK 01','oxide');d.freight(1,2.4,'teal');d.freight(1,9.45,'rust');d.fence(-1,6.9,16.9);d.duct(-1,8.5,17.2);}},
  area2:{label:'02 / CROSSING',sub:'SERVICE CROSSING',crossOffset:3.8,
    place(d){d.freight(-1,23.8,'teal');d.warehouse(1,26.1,'DOCK 02','steel');d.fence(1,19,21.5);d.duct(-1,27,35);}},
  area3:{label:'03 / WORKS',sub:'CASTING AND COOLANT',crossOffset:3.6,
    place(d){d.tank(-1,42);d.warehouse(1,49,'WORKS','oxide');d.tank(-1,49.5);d.duct(-1,37,54.5);d.fence(1,37.7,44);}}
};

// Reuse collider footprints for visible props; nothing here changes gameplay.
export function addIndustrialDistrict(scene,spec,obstacles) {
  return planIndustrialLayout(spec,obstacles).sections.map(({zone,from,to,props})=>{
    const style=Object.hasOwn(dressing,zone.id)?dressing[zone.id]:null;
    const label=style?.label??zone.label??zone.id;
    const sub=style?.sub??zone.subtitle??'';
    const cross=style?zone.enter+style.crossOffset:(from+to)/2;
    const d=district(scene,label,from,to);
    d.pavement({cross,label,sub});
    style?.place(d);
    for(const o of props)d.prop(o);
    return d.finish();
  });
}
