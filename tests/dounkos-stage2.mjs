import {test} from 'node:test';
import assert from 'node:assert/strict';
import {campaign,campaignSettings} from '../src/stage-config.mjs';
import {createBattle} from '../src/battle.mjs';
import {createStage} from '../src/stage.mjs';
import {castTiming} from '../src/dounkos-combat.mjs';
const dt=1/60;
const create=drill=>createStage({cfg:campaignSettings(),spec:campaign,makeBattle:createBattle,drill,random:()=>.99});
const ticks=(s,seconds,input={})=>{for(let i=0;i<Math.round(seconds/dt);i++)s.step(input,dt);};
const at=(a,x,z,yaw=0)=>Object.assign(a,{x,z,px:x,pz:z,yaw,prevYaw:yaw});
const casts=s=>s.battle.events.filter(e=>e.type==='dounkos-launch');
function open(s){s.advancePresentation(4);assert.equal(s.snapshot().mode,'fight');return s.battle;}
function magic(){const s=create('dounkos'),b=open(s);at(b.player,0,116,0);return {s,b,e:b.boss,p:b.player};}
test('stage 1 defeat opens the lab; both stages, gates, wave and clear route work',()=>{
  const s=create(),b=s.battle;
  assert.equal(s.nextStage(),false);assert.equal(s.snapshot().stageNumber,1);
  s.jump('boss');open(s);b.debugBoss('hp',0);tickets();s.completeFinisher();s.advancePresentation(2.31);
  assert.equal(s.snapshot().mode,'clear');assert.equal(s.nextStage(),true);
  assert.equal(s.snapshot().stageNumber,2);assert.equal(s.snapshot().mode,'travel');
  assert.equal(b.player.hp,b.player.maxHP);assert.ok(b.player.z>94);
  at(b.player,0,100);ticks(s,.017);
  assert.equal(s.snapshot().zoneId,'lab-entry');assert.equal(b.living,3);
  for(const enemy of b.enemies){enemy.hp=0;enemy.state='Defeated';}ticks(s,.017);
  assert.equal(s.snapshot().mode,'travel');
  at(b.player,0,113);ticks(s,.017);open(s);
  assert.equal(b.boss.bossKind,'dounkos');
  b.debugBoss('hp',0);tickets();s.completeFinisher();s.advancePresentation(2.31);
  assert.equal(s.snapshot().mode,'clear');assert.equal(s.nextStage(),false);
  s.restartStage();assert.equal(s.snapshot().stageNumber,2);assert.equal(s.snapshot().mode,'travel');
  s.reset();assert.equal(s.snapshot().stageNumber,1);
  function tickets(){ticks(s,.017);assert.equal(s.snapshot().mode,'finisher');}
});
test('phase threshold leaves clock, movement, charge and controls live, and triggers only once',()=>{
  const {s,b,e,p}=magic();
  ticks(s,.017,{x:1,dashPress:true,dashHeld:true});
  const t=b.time,x=p.x;
  b.debugBoss('hp',e.maxHP/2);
  assert.equal(e.phase,2);assert.notEqual(e.state,'Enrage');assert.equal(s.snapshot().inputLocked,false);
  assert.equal(s.snapshot().phaseBanner,true);assert.equal(b.charge.active,true);
  ticks(s,.2,{x:1,dashHeld:true});
  assert.ok(b.time>t+.18);assert.ok(Math.abs(p.x-x)>.35);assert.equal(b.charge.active,true);
  ticks(s,.017,{guard:true});assert.equal(p.state,'Guard');ticks(s,.017);
  ticks(s,.017,{attack:'normal'});assert.equal(p.state,'Attack');
  ticks(s,1.4);assert.equal(s.snapshot().phaseBanner,false);
  assert.equal(b.events.filter(e=>e.type==='boss-phase-live').length,1);
});
test('already-telegraphed phase-1 cast is not replaced; next phase-2 cast gets two separate warnings',()=>{
  const {s,b,p,e}=magic();
  assert.equal(b.debugBoss('Cast'),true);
  const locked=e.cast.lanes[0];ticks(s,.2);
  b.debugBoss('hp',160);assert.strictEqual(e.cast.lanes[0],locked);assert.equal(e.cast.double,false);
  at(p,4,116);ticks(s,2.3);
  assert.equal(casts(s).length,1);assert.equal(p.hp,p.maxHP);
  if(!e.cast)assert.equal(b.debugBoss('Cast'),true);
  assert.equal(e.cast.double,true);const first=e.cast.lanes[0];const start=e.cast.start;
  const before=casts(s).length;
  at(p,-3,116);while(b.time+1e-8<start+castTiming.release+dt)s.step({},dt);
  assert.equal(casts(s).length,before+1);assert.equal(e.cast.lanes.length,2);
  const second=e.cast.lanes[1];
  assert.notEqual(first.yaw,second.yaw);
  assert.ok(second.at-b.time>.55);assert.equal(e.cast.next,1);
  const hp=p.hp;
  while(b.time+1e-8<second.at+dt)s.step({},dt);
  assert.equal(casts(s).length,before+2);assert.equal(p.hp,hp);
  ticks(s,.47);assert.ok(p.hp<hp);
  ticks(s,.15);assert.equal(casts(s).length,before+2);
});
test('cast launches a visible straight shot before applying any damage',()=>{
  const {s,b,p}=magic();
  const hp=p.hp;
  assert.equal(b.debugBoss('Cast'),true);
  ticks(s,.88);
  assert.equal(b.unpoShots.length,1);assert.equal(p.hp,hp);
  const first={...b.unpoShots[0]},len=b.unpoShots[0].length;
  ticks(s,.12);
  const next=b.unpoShots[0];
  assert.ok(next.travel>1&&next.travel<len);assert.ok(Math.abs(next.x-first.x)<1e-8);
  assert.ok(next.z<first.z);
  ticks(s,.4);
  assert.equal(b.unpoShots.length,0);assert.ok(p.hp<hp);
  assert.equal(b.events.filter(e=>e.type==='dounkos-burst'&&e.impact==='player').length,1);
});
test('dodging a locked shot leaves it straight and creates one range burst',()=>{
  const {s,b,p}=magic();const hp=p.hp;
  at(b.boss,0,122);
  at(p,0,127);
  assert.equal(b.debugBoss('Cast'),true);
  at(p,4,126);ticks(s,1.8);
  const bursts=b.events.filter(e=>e.type==='dounkos-burst');assert.equal(bursts.length,1);
  // Aim down the corridor on the next reset to test the exact range, not its gates.
  assert.equal(bursts[0].impact,'obstacle');assert.equal(p.hp,hp);
  const r=magic();at(r.e,-6,121);at(r.p,1,121);
  assert.equal(r.b.debugBoss('Cast'),true);at(r.p,1,125);ticks(r.s,1.8);
  const end=r.b.events.filter(e=>e.type==='dounkos-burst');
  assert.equal(end.length,1);assert.equal(end[0].impact,'range');
  assert.ok(Math.abs(end[0].x-6)<1e-7);assert.ok(Math.abs(end[0].z-121)<1e-7);
  assert.equal(r.p.hp,r.p.maxHP);
});
test('Monolith keeps the original phase transition',()=>{
  const s=create('boss'),b=open(s);
  b.debugBoss('hp',200);assert.equal(b.boss.state,'Enrage');assert.equal(s.snapshot().inputLocked,true);
});
