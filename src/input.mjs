const directions={KeyA:[-1,0],ArrowLeft:[-1,0],KeyD:[1,0],ArrowRight:[1,0],
  KeyW:[0,1],ArrowUp:[0,1],KeyS:[0,-1],ArrowDown:[0,-1]};
export function inputState(config){
  const keys=new Set();
  let stick={x:0,y:0};
  return {key(code,on){if(!directions[code])return false;on?keys.add(code):keys.delete(code);return true;},
    stick(dx,dy,radius=config.radiusPx){
      const length=Math.hypot(dx,dy), raw=length/radius;
      const mag=Math.max(0,(Math.min(1,raw)-config.deadZone)/(1-config.deadZone));
      stick=length?{x:dx/length*mag,y:-dy/length*mag}:{x:0,y:0};
    },
    read(){
      let l=false,r=false,u=false,d=false;
      for(const k of keys){const [x,y]=directions[k];l||=x<0;r||=x>0;u||=y>0;d||=y<0;}
      const x=Number(r)-Number(l), y=Number(u)-Number(d), m=Math.max(1,Math.hypot(x,y));
      return keys.size?{x:x/m,y:y/m}:{...stick};
    },
    release(){keys.clear();stick={x:0,y:0};}
  };
}
export function attachInput(base,knob,config){
  const state=inputState(config);
  let active=null;
  function update(e){
    const r=base.getBoundingClientRect(), dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2;
    // Keep travel/dead-zone proportional to the rendered stick (128px desktop reference).
    const radius=config.radiusPx*Math.max(1,r.width)/128;
    const k=Math.min(1,radius/Math.max(1,Math.hypot(dx,dy)));
    state.stick(dx,dy,radius);knob.style.translate=dx*k+'px '+dy*k+'px';
  }
  base.addEventListener('pointerdown',e=>{
    if(active!==null||e.button!==0)return;
    e.preventDefault();active=e.pointerId;base.setPointerCapture(active);update(e);
  });
  base.addEventListener('pointermove',e=>{if(e.pointerId===active){e.preventDefault();update(e);}});
  function end(e){if(e.pointerId===active){active=null;state.stick(0,0);knob.style.translate='';}}
  for(const type of ['pointerup','pointercancel','lostpointercapture'])base.addEventListener(type,end);
  for(const type of ['keydown','keyup'])addEventListener(type,e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||['INPUT','TEXTAREA'].includes(e.target?.tagName))return;
    if(state.key(e.code,type==='keydown'))e.preventDefault();
  });
  const release=()=>{if(active!==null&&base.hasPointerCapture(active))base.releasePointerCapture(active);active=null;state.release();knob.style.translate='';};
  addEventListener('blur',release);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)release();});
  return {read:state.read,release};
}
