// Continuous circle sweeps in XZ. Walls are rounded rectangles in the moving
// circle's configuration space; actors are expanded circles. No body is pushed.
const EPS=1e-8, skin=1e-6;
const dot=(x,z,nx,nz)=>x*nx+z*nz;
function arc(x,z,dx,dz,cx,cz,r,accept,offer,id){
  const ox=x-cx,oz=z-cz,a=dx*dx+dz*dz,b=dot(ox,oz,dx,dz),c=ox*ox+oz*oz-r*r;
  const det=b*b-a*c;
  if(b>=-EPS||det<=EPS*EPS)return;
  const t=Math.max(0,(-b-Math.sqrt(det))/a);
  if(t>1+EPS||!accept(x+t*dx,z+t*dz))return;
  const nx=x+t*dx-cx,nz=z+t*dz-cz,n=Math.hypot(nx,nz);
  if(n>EPS)offer(t,nx/n,nz/n,id);
}
export function sweepBody(body,dx,dz,solids,bounds,others,iterations=6){
  let {x,z}=body;const r=body.radius,contacts=new Set();
  const touch=(t)=>Math.max(0,t-skin/Math.max(skin,Math.hypot(dx,dz)));
  for(let i=0;i<iterations&&Math.hypot(dx,dz)>EPS;i++){
    let earliest=1+EPS,hits=[];
    function offer(t,nx,nz,id){
      if(t<-EPS||t>1+EPS||dot(dx,dz,nx,nz)>=-EPS)return;
      if(t<earliest-EPS){earliest=t;hits=[];}
      if(t<=earliest+EPS)hits.push({nx,nz,id});
    }
    if(dx<0)offer((bounds.minX+r-x)/dx,1,0);
    if(dx>0)offer((bounds.maxX-r-x)/dx,-1,0);
    if(dz<0)offer((bounds.minZ+r-z)/dz,0,1);
    if(dz>0)offer((bounds.maxZ-r-z)/dz,0,-1);
    const minX=Math.min(x,x+dx)-r,maxX=Math.max(x,x+dx)+r,minZ=Math.min(z,z+dz)-r,maxZ=Math.max(z,z+dz)+r;
    for(const b of solids){
      if(minX>b.maxX||maxX<b.minX||minZ>b.maxZ||maxZ<b.minZ)continue;
      if(dx){const n=dx>0?-1:1,t=((dx>0?b.minX:b.maxX)+r*n-x)/dx,s=z+dz*t;
        if(s>=b.minZ&&s<=b.maxZ)offer(t,n,0);}
      if(dz){const n=dz>0?-1:1,t=((dz>0?b.minZ:b.maxZ)+r*n-z)/dz,s=x+dx*t;
        if(s>=b.minX&&s<=b.maxX)offer(t,0,n);}
      for(const sx of [-1,1])for(const sz of [-1,1]){
        const cx=sx<0?b.minX:b.maxX,cz=sz<0?b.minZ:b.maxZ;
        arc(x,z,dx,dz,cx,cz,r,(a,b)=>(a-cx)*sx>=-EPS&&(b-cz)*sz>=-EPS,offer);
      }
    }
    for(const a of others){
      if(a===body||a.hp<=0||a.state==='Defeated'||minX>a.x+a.radius||maxX<a.x-a.radius||minZ>a.z+a.radius||maxZ<a.z-a.radius)continue;
      arc(x,z,dx,dz,a.x,a.z,r+a.radius,()=>true,offer,a);
    }
    if(!hits.length){x+=dx;z+=dz;break;}
    const u=touch(earliest);x+=dx*u;z+=dz*u;dx*=1-Math.min(1,earliest);dz*=1-Math.min(1,earliest);
    for(const h of hits){
      if(h.id)contacts.add(h.id);
      const inward=dot(dx,dz,h.nx,h.nz);
      if(inward<0){dx-=inward*h.nx;dz-=inward*h.nz;}
    }
  }
  return {x,z,dx:x-body.x,dz:z-body.z,contacts};
}
