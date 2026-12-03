const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const EPS=1e-8;
export const obstacleBox=o=>({minX:o.x-o.w/2,maxX:o.x+o.w/2,minZ:o.z-o.d/2,maxZ:o.z+o.d/2});
export function createCollision(world,extra=()=>[]){
  const {bounds}=world;
  const fixed=world.obstacles.map(source=>({...obstacleBox(source),source}));
  const active=()=>[...fixed,...extra().filter(o=>o.hp>0).map(source=>({...obstacleBox(source),source}))];
  const within=(p,r=0)=>p.x>=bounds.minX+r-EPS&&p.x<=bounds.maxX-r+EPS&&p.z>=bounds.minZ+r-EPS&&p.z<=bounds.maxZ-r+EPS;
  function solidAt(p,r,other){
    if(!within(p,r))return true;
    if((Array.isArray(other)?other:other?[other]:[]).some(o=>(p.x-o.x)**2+(p.z-o.z)**2<(r+o.radius)**2-EPS))return true;
    return active().some(b=>{
      const dx=p.x-clamp(p.x,b.minX,b.maxX),dz=p.z-clamp(p.z,b.minZ,b.maxZ);
      return dx*dx+dz*dz<r*r-EPS;
    });
  }
  function move(p,dx,dz,r,other){
    const start={x:p.x,z:p.z};
    const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/Math.max(.04,r*.40)));
    function axis(k,d){
      if(!d)return;
      const old=p[k];p[k]=old+d;
      if(!solidAt(p,r,other))return;
      let lo=0,hi=1;
      for(let i=0;i<10;i++){
        const t=(lo+hi)/2;p[k]=old+d*t;
        if(solidAt(p,r,other))hi=t;else lo=t;
      }
      p[k]=old+d*lo;
    }
    for(let i=0;i<n;i++){
      if(Math.abs(dx)>=Math.abs(dz)){axis('x',dx/n);axis('z',dz/n);}
      else{axis('z',dz/n);axis('x',dx/n);}
    }
    return {x:p.x-start.x,z:p.z-start.z};
  }
  function barriers(a,b,r){
    return active().map(rect=>({rect,t:entryTime(a,b,rect,r)}))
      .filter(item=>item.t!==null).sort((i,j)=>i.t-j.t);
  }
  return {bounds,get solids(){return active();},within,solidAt,move,barriers};
}
function entryTime(a,b,r,pad){
  let lo=0,hi=1;
  for(const [k,min,max] of [['x',r.minX-pad,r.maxX+pad],['z',r.minZ-pad,r.maxZ+pad]]){
    const d=b[k]-a[k];
    if(Math.abs(d)<EPS){if(a[k]<=min||a[k]>=max)return null;continue;}
    const t=(min-a[k])/d,u=(max-a[k])/d;
    lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));
    if(lo>=hi)return null;
  }
  return lo;
}
