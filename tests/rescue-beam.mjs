import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle} from '../src/battle.mjs';
import {campaignSettings} from '../src/stage-config.mjs';

const dt=1/120;
const advance=(b,n,input={})=>{for(let i=0;i<n;i++)b.step(input,dt);};
const fires=b=>b.events.filter(e=>e.type==='beam');
const rescue=b=>fires(b).filter(e=>e.source==='rescue');
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,`${x} != ${y}`);
function config(){
  const c=campaignSettings();c.scenario='stage';c.camera.yawDegrees=0;
  c.world.start={player:{x:0,z:0},buddy:{x:-2,z:0}};
  c.world.obstacles=[];c.special.crates=[];
  c.group.buddyAttack.intervalMin=c.group.buddyAttack.intervalMax=1000;
  c.enemies=[
    {id:'buddy-near',type:'heavy',x:-2,z:2.05,order:0,openingRecovery:30},
    {id:'player-near',type:'heavy',x:1.50,z:0,order:1,openingRecovery:30}
  ];
  return c;
}
test('rescue starts exactly at 20% and aims from the buddy at the player-nearest live enemy',()=>{
  const b=createBattle(config()), enemy=b.enemies[1];
  b.player.hp=21;advance(b,1);assert.equal(fires(b).length,0);
  b.player.hp=20;const x=b.buddy.x,z=b.buddy.z;advance(b,1);
  assert.equal(rescue(b).length,1);
  assert.equal(rescue(b)[0].targetId,'player-near');
  assert.equal(rescue(b)[0].variant,'super');
  assert.equal(b.beam.source,'rescue');assert.equal(b.buddy.state,'BeamAttack');assert.equal(b.rescueUsed,true);
  close(b.beam.yaw,Math.atan2(enemy.x-x,enemy.z-z));
  advance(b,120);close(enemy.hp,88);
  assert.equal(b.enemies[0].hp,120);assert.equal(b.player.hp,20);
});
test('fires once per low-HP episode, restored by actual healing to precisely 50%',()=>{
  const b=createBattle(config());b.player.hp=20;advance(b,145);
  assert.equal(rescue(b).length,1);assert.equal(b.rescueUsed,true);
  assert.equal(b.healPlayer(29),29);assert.equal(b.player.hp,49);assert.equal(b.rescueUsed,true);
  b.player.hp=10;advance(b,145);assert.equal(rescue(b).length,1);
  assert.equal(b.healPlayer(40),40);assert.equal(b.rescueUsed,false);
  advance(b,1);assert.equal(rescue(b).length,1);
  b.player.hp=20;advance(b,1);assert.equal(rescue(b).length,2);
  b.reset();assert.equal(b.rescueUsed,false);assert.equal(rescue(b).length,0);
});
test('does not consume rescue without a live target or while knocked out',()=>{
  const c=config();const enemies=c.enemies;c.enemies=[];
  const b=createBattle(c);b.player.hp=20;
  advance(b,20);assert.equal(rescue(b).length,0);assert.equal(b.rescueUsed,false);
  b.replaceEnemies(enemies);b.player.hp=0;
  advance(b,1);assert.equal(rescue(b).length,0);assert.equal(b.rescueUsed,false);
  b.player.hp=20;advance(b,1);assert.equal(rescue(b).length,1);
});
test('an active normal dash-combo beam is not overwritten and does not consume rescue',()=>{
  const c=config();c.world.start.buddy={x:0,z:1.35};c.enemies=[{id:'target',type:'heavy',x:0,z:6,order:0,openingRecovery:30}];
  const b=createBattle(c);advance(b,1,{dashPress:true,dashRelease:true});
  for(let i=0;i<20&&!b.beam;i++)advance(b,1);
  assert.equal(b.beam.kind,'normal');assert.equal(b.rescueUsed,false);
  b.player.hp=19;advance(b,1);assert.equal(b.beam.kind,'normal');assert.equal(b.rescueUsed,false);
  advance(b,130);assert.equal(rescue(b).length,1);assert.equal(b.rescueUsed,true);
  assert.deepEqual(fires(b).map(e=>e.variant),['normal','super']);
});
