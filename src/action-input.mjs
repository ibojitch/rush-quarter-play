export function attachActions(attackButton,guardButton){
  let pending=false,keyboardGuard=false,guardPointer=null,attackPointer=null,lastAttackPress=-Infinity;
  const key=(e,on)=>{
    if(e.altKey||e.ctrlKey||e.metaKey||['INPUT','TEXTAREA'].includes(e.target?.tagName))return;
    if(e.code==='KeyJ'){e.preventDefault();if(on&&!e.repeat)pending=true;}
    if(e.code==='KeyK'||(e.code==='Enter'&&e.target===guardButton)){
      e.preventDefault();keyboardGuard=on;
    }
  };
  addEventListener('keydown',e=>key(e,true));addEventListener('keyup',e=>key(e,false));
  function setup(button,which){
    const get=()=>which==='guard'?guardPointer:attackPointer;
    const put=id=>{if(which==='guard')guardPointer=id;else attackPointer=id;};
    button.addEventListener('pointerdown',e=>{
      if(e.button!==0||get()!==null)return;
      e.preventDefault();put(e.pointerId);button.setPointerCapture(e.pointerId);
      if(which==='attack'){pending=true;lastAttackPress=performance.now();}
    });
    function done(e){
      if(e.pointerId!==get())return;
      put(null);
      if(button.hasPointerCapture(e.pointerId))button.releasePointerCapture(e.pointerId);
    }
    for(const ev of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(ev,done);
    button.addEventListener('pointermove',e=>{
      if(e.clientX<0||e.clientY<0||e.clientX>=innerWidth||e.clientY>=innerHeight)done(e);
    });
  }
  setup(attackButton,'attack');setup(guardButton,'guard');
    // Some touch/browser combinations provide only the synthesized click.
  // Ignore the click if a pointer press already queued this same activation.
  attackButton.onclick=e=>{
    if(!attackButton.disabled&&(e.detail===0||performance.now()-lastAttackPress>480))pending=true;
  };
  function release(){
    for(const [button,id] of [[guardButton,guardPointer],[attackButton,attackPointer]])if(id!==null&&button.hasPointerCapture(id))button.releasePointerCapture(id);
    pending=false;keyboardGuard=false;guardPointer=attackPointer=null;
  }
  addEventListener('blur',release);document.addEventListener('visibilitychange',()=>{if(document.hidden)release();});
  return {read(){const v={attack:pending,guard:keyboardGuard||guardPointer!==null};pending=false;return v;},release};
}
