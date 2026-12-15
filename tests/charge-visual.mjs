import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

const vendor=new URL('../vendor/package/build/three.module.js',import.meta.url);
const hooks=registerHooks({resolve(spec,context,next){
  return spec==='three'?next(vendor.href,context):next(spec,context);
}});
const T=await import('three');
const {addSpecialView}=await import('../src/special-view.mjs');
const {addBattleView}=await import('../src/battle-view.mjs');
const {chargeVisual}=await import('../src/charge-visual-config.mjs');
hooks.deregister();

const fixture=()=>({
  time:0, crates:[],practice:[], player:{x:0,z:0,radius:.54,yaw:0,state:'Idle'},
  dash:{active:false,kind:null}, beam:null, events:[]
});
test('normal glow stays pink-width; super beam expands the visual layers without changing its radius or length',()=>{
  const scene=new T.Scene(), view=addSpecialView(scene,{crates:[],beam:{range:20}});
  const b=fixture();b.beam={origin:{x:1,y:2,z:3},yaw:0,len:10,radius:.25,kind:'normal'};
  view.render(b,true);
  assert.equal(view.preview.beamKind,'normal');assert.equal(view.preview.beamVisualRadius,.25);
  b.beam.kind='super';view.render(b,true);
  assert.equal(view.preview.beamVisualRadius,.25*chargeVisual.beamVisualScale);
  assert.equal(view.preview.beamLogicRadius,.25);
  assert.equal(view.preview.beamDrawLength,10);assert.equal(view.preview.beamKind,'super');
  b.beam=null;view.render(b,false);assert.equal(view.preview.beamVisible,false);
});
test('gold dash aura and bounded trail appear only with super dash and clear on expiry or rewind',()=>{
  const scene=new T.Scene(),view=addSpecialView(scene,{crates:[],beam:{range:20}}),b=fixture();
  b.dash={active:true,kind:'normal'};view.render(b,false);assert.equal(view.preview.superDashAura,false);
  b.dash.kind='super';
  for(let i=1;i<=12;i++){b.time=i*.02;b.player.z=i*.15;view.render(b,false);}
  assert.equal(view.preview.superDashAura,true);
  assert.ok(view.preview.dashAfterimages>1&&view.preview.dashAfterimages<=chargeVisual.trailCount);
  b.dash={active:false,kind:null};b.time+=chargeVisual.trailSeconds+.02;view.render(b,false);
  assert.equal(view.preview.superDashAura,false);assert.equal(view.preview.dashAfterimages,0);
  b.time=0;view.render(b,false);assert.equal(view.preview.dashAfterimages,0);
});
test('super hit adds a transient spark burst; ordinary impacts and reset do not show it',()=>{
  const scene=new T.Scene(),view=addBattleView(scene,{battle:{player:{range:2,attackAngle:90,guardAngle:90}}},{group:new T.Group(),skinned:[]});
  const b=fixture();b.events=[{id:1,time:0,type:'hit',amount:12,x:0,z:0,dashVariant:'normal'}];
  view.render(b,0,false);assert.equal(view.preview.superHitVisible,false);
  b.events.push({id:2,time:0,type:'hit',amount:12,x:0,z:0,dashVariant:'super'});
  view.render(b,0,false);assert.equal(view.preview.superHitVisible,true);
  b.time=.5;view.render(b,0,false);assert.equal(view.preview.superHitVisible,false);
  view.reset();assert.equal(view.preview.rings,0);
});

test('contact particles distinguish punch, beam and missile and never trigger on a miss',()=>{
  const v=addBattleView(new T.Scene(),{battle:{player:{range:2,attackAngle:90,guardAngle:90}}},{group:new T.Group(),skinned:[]});
  const b=fixture(),at={x:2,z:1,time:0};
  b.events=[{...at,id:1,type:'miss',impactKind:'missile'},
    {...at,id:2,type:'hit',amount:20,impactKind:'punch'},
    {...at,id:3,type:'beam-hit',impactKind:'beam'},
    {...at,id:4,type:'hit',amount:23,impactKind:'missile'}];
  v.render(b,0,false);assert.deepEqual(v.preview.hitBursts,['punch','beam','missile']);
  b.time=.25;v.render(b,0,false);assert.deepEqual(v.preview.hitBursts,['beam','missile']);
  b.time=.40;v.render(b,0,false);assert.deepEqual(v.preview.hitBursts,[]);
});
