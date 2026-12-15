import test from 'node:test';
import assert from 'node:assert/strict';
import {settingsFor} from '../src/arena-config.mjs';
import {createBattle} from '../src/battle.mjs';
import {sweepBody} from '../src/body-collision.mjs';
const near=(a,b,e=1e-5)=>assert.ok(Math.abs(a-b)<e,`${a} ≠ ${b}`);
const dt=1/120, bounds={minX:-20,maxX:20,minZ:-20,maxZ:20};
const step=(b,s,input={})=>{for(let i=0;i<Math.round(s/dt);i++)b.step(typeof input==='function'?input(i):input,dt);};
const place=(a,x,z,yaw=0)=>Object.assign(a,{x,z,px:x,pz:z,yaw,prevYaw:yaw,lockedYaw:yaw});
const bdist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function clean(b){
  const all=[b.player,b.buddy,...b.enemies].filter(a=>!(a.hp<=0));
  for(let i=0;i<all.length;i++){
    const a=all[i];assert.equal(b.collisions.solidAt(a,a.radius),false,`wall/bounds ${a.id} ${a.x},${a.z}`);
    for(let j=0;j<i;j++)assert.ok(bdist(a,all[j])>=a.radius+all[j].radius-2e-6,`overlap ${a.id} ${all[j].id}`);
  }
}
test('swept circles block 24u travel, keep precise distance, and slide with a diagonal approach',()=>{
  const a={x:0,z:0,radius:.54},b={x:0,z:4,radius:.59};
  const r=sweepBody(a,0,24,[],bounds,[b]);near(r.z,4-.54-.59);assert.ok(r.contacts.has(b));
  const d=sweepBody(a,1.7,7,[],bounds,[b]);assert.ok(d.x>1.7&&d.z>4);
});
test('cast catches grazing circles and rounded obstacle corners; does not push into a wall',()=>{
  const rect={minX:0,maxX:1,minZ:0,maxZ:1};
  const a={x:-2,z:-.30,radius:.48}, b={x:1.75,z:-.54,radius:.54};
  const c=sweepBody(a,8,0,[rect],bounds,[b]);assert.ok(c.z<-.48);
  const edge=sweepBody({x:0,z:18,radius:.54},0,9,[],bounds,[{x:0,z:19.46,radius:.54}]);near(edge.z,18.38);
  const dead=sweepBody(a,5,0,[],bounds,[{x:0,z:-.30,radius:.7,hp:0}]);near(dead.x,3);
});
test('all scenarios spawn without overlap; standard, scout and heavy parameters',()=>{
  for(const [name,n] of [['standard',1],['scout',1],['heavy',1],['group',6],['stress',20],['beam',1]]){
    const b=createBattle(settingsFor(name));clean(b);assert.equal(b.enemies.length,n);
  }
  const b=createBattle(settingsFor('group'));
  assert.deepEqual(b.enemies.map(a=>a.hp).sort((a,b)=>a-b),[40,40,60,60,60,120]);
});
test('normal contact blocks without firing; dash fires once at separation, preserves HP, breaks box and pierces',()=>{
  const cfg=settingsFor('beam');cfg.camera.yawDegrees=0;
  const b=createBattle(cfg);step(b,1,{x:0,y:1});assert.equal(b.beam,null);clean(b);
  b.reset();b.step({dashPress:true,dashRelease:true},dt);step(b,.65);
  assert.equal(b.events.filter(e=>e.type==='beam').length,1);
  assert.equal(b.dash.warts,false);
  clean(b);step(b,.9);
  near(b.enemy.hp,52,.003);near(b.practice[0].hp,92,.003);assert.equal(b.crates[0].hp,0);
  assert.equal(b.player.hp,100);assert.equal(b.dash.warts,true);
  b.reset();assert.equal(b.crates[0].hp,8);assert.equal(b.enemy.hp,60);
});
test('body collision never causes dash damage; dash strike still multiplies at hit time',()=>{
  const cfg=settingsFor('standard');cfg.scenario='beam';const b=createBattle(cfg);
  place(b.enemy,0,1.4,Math.PI);
  b.step({dashPress:true,dashRelease:true},dt);step(b,.50);assert.equal(b.enemy.hp,60);clean(b);
  b.reset();place(b.enemy,0,1.4,Math.PI);
  b.step({dashPress:true,dashRelease:true,attack:true},dt);step(b,.28);
  assert.equal(b.enemy.hp,33);clean(b);
});
test('heavy guard attenuates front-only melee and cannot start while recovering',()=>{
  const cfg=settingsFor('heavy'),b=createBattle(cfg), h=b.enemy;
  cfg.scenario='beam';place(h,0,1.45,Math.PI);h.state='Guard';h.end=999;
  b.step({attack:true},dt);step(b,.46);assert.equal(h.hp,118);
  b.reset();place(b.enemy,0,1.45,0);b.enemy.state='Guard';b.enemy.end=999;
  b.step({attack:true},dt);step(b,.46);assert.equal(b.enemy.hp,110);
  b.reset();cfg.scenario='heavy';place(b.enemy,0,1.45,Math.PI);
  b.enemy.state='Recovery';b.enemy.end=1.5;step(b,1.4);assert.equal(b.enemy.state,'Recovery');
});
test('beam deals exactly 16 to a guarding heavy robot, ignoring defense and i-frames',()=>{
  const cfg=settingsFor('heavy');cfg.scenario='beam';const b=createBattle(cfg);
  place(b.buddy,0,1.25);place(b.enemy,0,4.3,Math.PI);
  b.enemy.state='Guard';b.enemy.end=9;b.enemy.invulnerableUntil=9;
  b.step({dashPress:true,dashRelease:true},dt);step(b,1.4);
  near(b.enemy.hp,104);assert.equal(b.enemy.state,'Guard');
});
test('all three enemy types can be just-guarded and freeze only the striking robot',()=>{
  for(const type of ['standard','scout','heavy']){
    const b=createBattle(settingsFor(type)),e=b.enemy;
    place(e,0,1.41,Math.PI);e.state='AttackWindup';e.end=.12;e.readyAt=5;
    step(b,.19,{guard:true});
    assert.equal(e.state,'Stagger',type);assert.equal(b.player.hp,100,type);assert.ok(b.events.some(e=>e.type==='just'));
  }
});
test('Scout tries to flank and Heavy naturally raises guard before melee',()=>{
  const scout=createBattle(settingsFor('scout'));let strafed=false;
  for(let i=0;i<480;i++){scout.step({},dt);strafed||=scout.enemy.state==='Strafe';}
  assert.ok(strafed);assert.ok(Math.abs(scout.enemy.x)>.3);
  const heavy=createBattle(settingsFor('heavy'));step(heavy,4.5);
  assert.ok(heavy.events.some(a=>a.type==='enemy-guard'));
});
test('fixed ticks are equivalent via 30/60Hz grouping for 20 enemies, positions stay valid',()=>{
  const run=rate=>{
    const b=createBattle(settingsFor('stress'));const was=new Set();
    for(let frame=0;frame<rate*12;frame++){
      for(let sub=0;sub<120/rate;sub++){
        const i=frame*120/rate+sub;b.step({x:i<120?.9:0,y:i<240?1:0,guard:i>=240,dashPress:i===15,dashRelease:i===15},dt);
        for(const e of b.enemies)if(e.state!=='Idle')was.add(e.id);
        if(i%8===0)clean(b);
      }
    }
    assert.ok(was.size>4,was.size+' active');
    assert.equal(b.enemies.length,20);
    return [b.player.hp,b.player.x,b.player.z,...b.enemies.flatMap(a=>[a.hp,a.x,a.z,a.state])];
  };
  assert.deepEqual(run(30),run(60));
});
test('defeated robot stops colliding without ending a group fight; last robot yields victory and reset restores',()=>{
  const cfg=settingsFor('group');cfg.scenario='beam';cfg.camera.yawDegrees=0;
  const b=createBattle(cfg), e=b.enemies[0];place(e,0,1.4,Math.PI);e.hp=1;
  b.step({attack:true},dt);step(b,.55);assert.equal(e.state,'Defeated');assert.equal(b.outcome,null);
  step(b,1.25,{x:0,y:1});assert.ok(b.player.z>1.5);
  for(const a of b.enemies)a.hp=0;
  const last=b.enemies[1];last.hp=1;place(last,b.player.x,b.player.z+1.4,Math.PI);
  b.step({attack:true},dt);step(b,.55);assert.equal(b.outcome,'victory');
  b.reset();assert.equal(b.living,6);assert.equal(b.outcome,null);
});
