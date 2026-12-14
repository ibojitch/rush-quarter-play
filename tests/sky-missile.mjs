import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBattle} from '../src/battle.mjs';
import {createStage} from '../src/stage.mjs';
import {campaign,campaignSettings} from '../src/stage-config.mjs';
import {skyTiming,skyStart,skyStep,skyPosition} from '../src/sky-missile.mjs';

const dt=1/120;
function begin(drill='boss'){
  const s=createStage({cfg:campaignSettings(),spec:campaign,makeBattle:createBattle,drill,random:()=>.99});
  s.advancePresentation(4);
  const b=s.battle,p=b.player;
  return {s,b,p,tick:n=>{for(let i=0;i<n;i++)s.step({},dt);},place:(x,z)=>Object.assign(p,{x,z,px:x,pz:z})};
}
test('vertical launch, continuous switch to fixed landing path',()=>{
  const m=skyStart({x:0,z:0},{x:10,z:8});
  assert.deepEqual(skyPosition(m,.55),{x:0,z:0,y:7.4});
  skyStep(m,{x:6,z:3},.98);
  assert.equal(m.x,6);
  assert.equal(skyStep(m,{x:8,z:2},skyTiming.lock),true);
  const fix=skyPosition(m,skyTiming.lock);
  assert.deepEqual(fix,m.lockFrom);
  assert.equal(skyStep(m,{x:100,z:100},2.0),false);
  const end=skyPosition(m,skyTiming.end);
  assert.equal(end.x,8);assert.equal(end.z,2);assert.ok(Math.abs(end.y-.18)<1e-8);
});
test('Monolith selects sky missile at long range; exactly one second to dodge after lock',()=>{
  const {b,p,tick,place}=begin();
  const hp=p.hp;place(0,65);
  tick(1);
  assert.equal(b.boss.state,'SkyMissile');
  tick(100);
  assert.equal(b.boss.attackStage,'active');
  place(3,65);tick(40);
  assert.equal(b.boss.skyMissile.x,3);assert.equal(b.boss.skyMissile.locked,false);
  const event=type=>b.events.find(e=>e.type===type&&e.actorId===b.boss.id);
  for(let i=0;!event('boss-sky-lock')&&i<250;i++)tick(1);
  const lock=event('boss-sky-lock');assert.ok(lock);assert.equal(lock.x,3);
  assert.equal(b.boss.skyMissile.locked,true);
  place(-3,65);
  for(let i=0;!event('boss-impact')&&i<250;i++)tick(1);
  const impact=event('boss-impact');assert.equal(impact.attack,'SkyMissile');
  assert.ok(Math.abs(impact.time-lock.time-1)<dt/2);
  assert.deepEqual(impact.landing,{x:lock.x,z:lock.z});
  assert.equal(p.hp,hp);
});
test('standing in the locked landing circle takes damage once; old Phase 2 attack remains',()=>{
  const {s,b,p,tick,place}=begin();place(0,65);
  const hp=p.hp;
  assert.equal(b.debugBoss('SkyMissile'),true);
  tick(400);
  assert.ok(p.hp<hp);
  assert.equal(b.events.filter(e=>e.type==='boss-impact'&&e.attack==='SkyMissile').length,1);
  b.debugBoss('hp',b.boss.maxHP*.5);
  s.advancePresentation(4);
  tick(400);
  assert.equal(b.boss.phase,2);
  assert.equal(b.debugBoss('UnpoMissile'),true);
});
