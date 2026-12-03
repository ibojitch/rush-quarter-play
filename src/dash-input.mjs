// Treat a cancelled gesture differently from a release. Gameplay owns the
// charging time and whether a press can become a dash.
export function attachDash(button,{available=()=>!button.disabled,onCancel=()=>{}}={}){
  let owner=null, down=false, up=false;
  function open(id){
    if(owner!==null||!available()||button.disabled)return false;
    owner=id;down=true;up=false;return true;
  }
  function close(id){
    if(owner!==id)return false;
    owner=null;up=true;return true;
  }
  function reset(){
    const id=owner;owner=null;down=false;up=false;
    if(typeof id==='number'&&button.hasPointerCapture(id))button.releasePointerCapture(id);
    onCancel();
  }
  const editing=e=>e.target?.closest?.('input,textarea,select,[contenteditable=true]');
  addEventListener('keydown',e=>{
    if(e.code!=='Space'||e.altKey||e.ctrlKey||e.metaKey||editing(e))return;
    e.preventDefault();
    if(!e.repeat)open('key');
  });
  addEventListener('keyup',e=>{
    if(e.code!=='Space')return;
    if(owner==='key'){e.preventDefault();close('key');}
  });
  button.addEventListener('pointerdown',e=>{
    if(e.button!==0||!open(e.pointerId))return;
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
  });
  button.addEventListener('pointerup',e=>{
    if(close(e.pointerId)){
      e.preventDefault();
      if(button.hasPointerCapture(e.pointerId))button.releasePointerCapture(e.pointerId);
    }
  });
  for(const name of ['pointercancel','lostpointercapture'])
    button.addEventListener(name,e=>{if(owner===e.pointerId)reset();});
  // Mobile wrappers can dispatch TouchEvent separately from PointerEvent.
  // Ownership makes both routes mutually exclusive even with multitouch.
  const forTouches=(e,fn)=>{for(const touch of e.changedTouches??[])if(fn('touch'+touch.identifier)){e.preventDefault();break;}};
  button.addEventListener('touchstart',e=>forTouches(e,open),{passive:false});
  button.addEventListener('touchend',e=>forTouches(e,close),{passive:false});
  button.addEventListener('touchcancel',e=>forTouches(e,id=>{if(owner!==id)return false;reset();return true;}),{passive:false});
  // Keyboard/programmatic accessibility click is a deliberate short tap.
  // Pointer-generated clicks do not bypass cancellation nor a rejected press.
  button.addEventListener('click',e=>{if(e.isTrusted&&e.detail===0&&open('accessible'))close('accessible');});
  addEventListener('blur',reset);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)reset();});
  return {read(){
    const edges={dashPress:down,dashRelease:up};
    down=up=false;return edges;
  },reset};
}
