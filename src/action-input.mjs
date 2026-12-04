export function attachActions(attackButton,guardButton,{chargeSeconds=.50,now=()=>performance.now()}={}){
  let pending=false,keyboardGuard=false,guardPointer=null,owner=null,started=0,lastPointer=-Infinity;
  const begin=id=>{
    if(owner!==null||attackButton.disabled)return false;
    owner=id;started=now();return true;
  };
  const end=(id,commit)=>{
    if(owner!==id)return false;
    if(commit&&!attackButton.disabled)pending=now()-started>=chargeSeconds*1000?'spin':'normal';
    owner=null;
    if(typeof id==='number'){
      lastPointer=now();
      if(attackButton.hasPointerCapture(id))attackButton.releasePointerCapture(id);
    }
    return true;
  };
  const editing=e=>e.target?.closest?.('input,textarea,select,[contenteditable=true]');
  const key=(e,on)=>{
    if(!on&&e.code==='KeyJ'&&owner==='key'){
      e.preventDefault();end('key',!e.altKey&&!e.ctrlKey&&!e.metaKey);return;
    }
    if(!on&&(e.code==='KeyK'||e.code==='Enter'&&e.target===guardButton)){keyboardGuard=false;return;}
    if(e.altKey||e.ctrlKey||e.metaKey||editing(e))return;
    if(e.code==='KeyJ'){e.preventDefault();if(on&&!e.repeat)begin('key');}
    if(e.code==='KeyK'||e.code==='Enter'&&e.target===guardButton){e.preventDefault();keyboardGuard=true;}
  };
  addEventListener('keydown',e=>key(e,true));addEventListener('keyup',e=>key(e,false));
  attackButton.addEventListener('pointerdown',e=>{
    if(e.button!==0||!begin(e.pointerId))return;
    lastPointer=now();e.preventDefault();attackButton.setPointerCapture(e.pointerId);
  });
  attackButton.addEventListener('pointerup',e=>end(e.pointerId,true));
  for(const ev of ['pointercancel','lostpointercapture'])attackButton.addEventListener(ev,e=>end(e.pointerId,false));
  const outside=e=>e.clientX<0||e.clientY<0||e.clientX>=innerWidth||e.clientY>=innerHeight;
  attackButton.addEventListener('pointermove',e=>{if(outside(e))end(e.pointerId,false);});
  guardButton.addEventListener('pointerdown',e=>{
    if(e.button!==0||guardPointer!==null)return;
    e.preventDefault();guardPointer=e.pointerId;guardButton.setPointerCapture(e.pointerId);
  });
  function stopGuard(id){
    if(guardPointer!==id||id===null)return;
    guardPointer=null;if(guardButton.hasPointerCapture(id))guardButton.releasePointerCapture(id);
  }
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])guardButton.addEventListener(ev,e=>stopGuard(e.pointerId));
  guardButton.addEventListener('pointermove',e=>{if(outside(e))stopGuard(e.pointerId);});
  // Some mobile wrappers only emit click. Never let a follow-up pointer click
  // turn a real release (or a cancelled hold) into another attack.
  attackButton.addEventListener('click',e=>{
    if(e.isTrusted&&!attackButton.disabled&&owner===null&&(e.detail===0||now()-lastPointer>480))pending='normal';
  });
  function release(){if(owner!==null)end(owner,false);stopGuard(guardPointer);pending=false;keyboardGuard=false;}
  addEventListener('blur',release);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)release();});
  return {
    read(){const v={attack:pending,guard:keyboardGuard||guardPointer!==null};pending=false;return v;},
    get progress(){return owner===null?0:Math.min(1,(now()-started)/(chargeSeconds*1000));},release
  };
}
