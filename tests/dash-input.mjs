import test from 'node:test';
import assert from 'node:assert/strict';
import {attachDash} from '../src/dash-input.mjs';
const empty={dashPress:false,dashRelease:false};
function withPad(fn){
  const target=new EventTarget(), doc=new EventTarget(), button=new EventTarget(), captured=new Set();
  const was=[globalThis.addEventListener,globalThis.document];
  globalThis.addEventListener=target.addEventListener.bind(target);globalThis.document=doc;
  button.disabled=false;
  button.hasPointerCapture=id=>captured.has(id);
  button.setPointerCapture=id=>captured.add(id);
  button.releasePointerCapture=id=>captured.delete(id);
  const send=(x,type,props={})=>{
    const e=new Event(type,{cancelable:true});
    for(const [key,v] of Object.entries(props))Object.defineProperty(e,key,{value:v});
    x.dispatchEvent(e);
  };
  let enabled=true,n=0;
  const io=attachDash(button,{available:()=>enabled,onCancel:()=>{n++;}});
  try{return fn({io,enabled:v=>{enabled=v;},count:()=>n,send,target,button,doc,captured});}
  finally{[globalThis.addEventListener,globalThis.document]=was;}
}
test('physical keydown/keyup are separate edges and repeat cannot start again',()=>withPad(({io,send,target})=>{
  send(target,'keydown',{code:'Space',repeat:false});assert.deepEqual(io.read(),{dashPress:true,dashRelease:false});
  send(target,'keydown',{code:'Space',repeat:true});assert.deepEqual(io.read(),empty);
  send(target,'keyup',{code:'Space'});assert.deepEqual(io.read(),{dashPress:false,dashRelease:true});
  send(target,'keydown',{code:'Space',repeat:false});send(target,'keyup',{code:'Space'});
  assert.deepEqual(io.read(),{dashPress:true,dashRelease:true});
}));
test('a rejected press stays rejected while recharging; blur erases pending and held edges',()=>withPad(({io,send,target,enabled,count})=>{
  enabled(false);send(target,'keydown',{code:'Space',repeat:false});
  enabled(true);send(target,'keydown',{code:'Space',repeat:true});send(target,'keyup',{code:'Space'});
  assert.deepEqual(io.read(),empty);
  send(target,'keydown',{code:'Space',repeat:false});
  send(target,'blur');send(target,'keyup',{code:'Space'});
  assert.equal(count(),1);assert.deepEqual(io.read(),empty);
}));
test('a touch gesture cannot release a different pointer and cancel is not an up',()=>withPad(({io,send,button,count,captured})=>{
  send(button,'pointerdown',{button:0,pointerId:7});assert.ok(captured.has(7));
  send(button,'pointerdown',{button:0,pointerId:9});send(button,'pointerup',{pointerId:9});
  assert.deepEqual(io.read(),{dashPress:true,dashRelease:false});
  send(button,'pointercancel',{pointerId:7});send(button,'pointerup',{pointerId:7});
  assert.equal(count(),1);assert.equal(captured.size,0);assert.deepEqual(io.read(),empty);
  send(button,'touchstart',{changedTouches:[{identifier:3}]});
  send(button,'touchend',{changedTouches:[{identifier:3}]});
  assert.deepEqual(io.read(),{dashPress:true,dashRelease:true});
}));
