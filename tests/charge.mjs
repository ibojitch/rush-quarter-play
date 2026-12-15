import test from 'node:test';
import assert from 'node:assert/strict';
import {settingsFor} from '../src/arena-config.mjs';
import {createBattle} from '../src/battle.mjs';
const dt=1/120,push={dashPress:true},release={dashRelease:true};
const steps=(b,n,input={})=>{for(let i=0;i<n;i++)b.step(input,dt);};
function fixture(mode='standard',inert=true){
  const c=settingsFor(mode);if(inert)c.scenario='beam';c.camera.yawDegrees=0;
  return {b:createBattle(c),c};
}
const pos=(a,x,z,yaw=0)=>Object.assign(a,{x,z,px:x,pz:z,yaw,prevYaw:yaw,lockedYaw:yaw});
const near=(a,b)=>assert.ok(Math.abs(a-b)<3e-5,a+' ≠ '+b);
const events=(b,type)=>b.events.filter(e=>e.type===type);
test('short release is normal; repeated key edges while held do not restart or fire; exact .8 is super',()=>{
  let {b}=fixture();
  b.step(push,dt);assert.ok(b.charge.active&&!b.dash.active&&b.dash.warts);
  steps(b,94,push);b.step(release,dt);
  assert.equal(b.dash.kind,'normal');assert.equal(events(b,'charge-ready').length,0);
  b.reset();b.step(push,dt);steps(b,95,push);b.step(release,dt);
  assert.equal(b.dash.kind,'super');assert.equal(events(b,'charge-ready').length,1);
  assert.equal(events(b,'dash')[0].variant,'super');
  b.reset();b.step(push,dt);steps(b,260,push);
  assert.ok(b.charge.ready&&b.charge.progress===1&&!b.dash.active);
  assert.equal(events(b,'charge-ready').length,1);
  b.step(release,dt);assert.equal(b.dash.attackMultiplier,2.5);
});
test('charging permits movement and attack but blocked release never buffers',()=>{
  const {b}=fixture();
  b.step({...push,y:1},dt);const start=b.player.z;
  steps(b,10,{y:1});assert.ok(b.player.z>start&&b.charge.active);
  b.step({attack:true},dt);assert.ok(b.charge.active&&b.player.state==='Attack');
  b.step(release,dt);assert.ok(!b.charge.active&&!b.dash.active);
  steps(b,160);assert.ok(!b.dash.active);
  b.step({...push,guard:true},dt);assert.equal(b.player.state,'Guard');
  assert.ok(b.charge.active);
  b.step({...release,guard:true},dt);assert.ok(!b.dash.active&&!b.charge.active);
});
test('front guard and perfect guard retain charge; an unguarded hit or cancel drops charge',()=>{
  function setHit(b,seconds){
    pos(b.enemy,0,1.41,Math.PI);b.enemy.state='AttackWindup';b.enemy.end=b.time+seconds;
  }
  let {b}=fixture('standard',false);
  setHit(b,.12);b.step({...push,guard:true},dt);steps(b,16,{guard:true});
  assert.ok(b.charge.active&&events(b,'just').length===1);
  b.reset();setHit(b,.32);b.step({...push,guard:true},dt);steps(b,40,{guard:true});
  assert.ok(b.charge.active&&events(b,'guard').length===1&&b.player.hp<100);
  b.reset();setHit(b,.12);b.step(push,dt);steps(b,16);
  assert.ok(!b.charge.active&&b.player.hp<100);
  b.step(release,dt);assert.ok(!b.dash.active);
  b.reset();b.step(push,dt);b.step({dashRelease:true,dashCancel:true},dt);
  assert.ok(!b.charge.active&&!b.dash.active);
  b.step(push,dt);b.cancelCharge();b.step(release,dt);assert.ok(!b.dash.active);
  b.step(push,dt);b.reset();assert.equal(b.charge.active,false);
});
test('press during cooldown never arms release after warts grow; fresh press does',()=>{
  const {b}=fixture();
  b.step({...push,...release},dt);
  assert.equal(b.dash.kind,'normal');
  steps(b,73);b.step(push,dt);assert.ok(!b.charge.active);
  steps(b,130);assert.ok(b.dash.warts&&!b.charge.active);
  b.step(release,dt);assert.ok(!b.dash.active);
  b.step({...push,...release},dt);assert.equal(b.dash.kind,'normal');
});
test('same duration and speed, strike-time 1.5x/2.5x and recoil 2.5x/4x with heavy resistance',()=>{
  for(const [mode,multi] of [['standard',1],['heavy',.4]]){
    let duration=-1,z=-1;
    for(const [kind,attack,recoil] of [['normal',30,2.5],['super',50,4]]){
      const {b}=fixture(mode);pos(b.enemy,0,1.56,Math.PI);
      b.step(push,dt);if(kind==='super')steps(b,96);
      const max=b.enemy.hp,before=b.enemy.z;
      b.step({...release,attack:true},dt);assert.equal(b.dash.kind,kind);
      if(duration<0){duration=b.dash.remaining;z=b.player.z;}
      else{near(duration,b.dash.remaining);near(z,b.player.z);}
      steps(b,73);
      near(b.enemy.hp,max-attack+b.enemy.defense);
      near(b.enemy.z-before,.27*recoil*multi);
      assert.equal(events(b,'hit')[0].dashVariant,kind);
    }
  }
  const {b}=fixture();pos(b.enemy,0,3.7,Math.PI);
  b.step(push,dt);steps(b,96);b.step(release,dt);steps(b,45);
  // Attack starts in the dash, but shortened swing hits after the dash ends.
  b.step({attack:true},dt);steps(b,30);
  assert.equal(events(b,'hit')[0].dashVariant,null);near(b.enemy.hp,43);
});
function beamAt(rate,kind){
  const {b,c}=fixture('beam');
  b.step(push,dt);if(kind==='super')for(let f=0;f<rate;f++)steps(b,120/rate);
  b.step(release,dt);
  let radius;
  for(let f=0;f<rate*2;f++){steps(b,120/rate);if(b.beam){radius=b.beam.radius;assert.equal(b.beam.kind,kind);}}
  assert.equal(radius,c.special.beam.radius);
  assert.equal(events(b,'beam').length,1);assert.equal(events(b,'beam')[0].variant,kind);
  assert.deepEqual(events(b,'knockback').map(e=>e.kind),['beam']);
  near(b.crates[0].hp,0);
  return [b.enemy.hp,b.practice[0].hp,events(b,'beam')[0].time,b.crates[0].brokenAt];
}
test('super beam same hit width, one cast, 32 DPS, HP8 crate then piercing; identical at 30/60',()=>{
  const normal=beamAt(60,'normal'), super30=beamAt(30,'super'),super60=beamAt(60,'super');
  near(normal[0],52);near(normal[1],92);near(normal[3]-normal[2],.50);
  near(super30[0],36);near(super30[1],76);near(super30[3]-super30[2],.25);
  assert.deepEqual(super30,super60);
});
test('an unobstructed full super beam deals 32 to all targets',()=>{
  const c=settingsFor('beam');c.special.crates=[];
  const b=createBattle(c);b.step(push,dt);steps(b,96);b.step(release,dt);steps(b,150);
  near(b.enemy.hp,28);near(b.practice[0].hp,68);
});
