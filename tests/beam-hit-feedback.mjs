import {test} from 'node:test';
import assert from 'node:assert/strict';
import {campaignSettings} from '../src/stage-config.mjs';
import {createBattle} from '../src/battle.mjs';
import {beamHitRoll} from '../src/beam-hit-feedback.mjs';
const dt=1/60;
const almost=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const events=(b,kind)=>b.events.filter(e=>e.type===kind);
function fight({type='standard',enemyZ=4,buddyZ=-1.65,active=false,rescueEnabled=true,wall=false}={}){
  const c=campaignSettings();
  c.scenario=active?'travel':'beam';c.world.obstacles=wall?[{x:0,z:2.5,w:3,d:.2,h:3}]:[];
  c.special.crates=[];if(!rescueEnabled)c.special.rescueBeam=null;
  c.world.start={player:{x:0,z:0},buddy:{x:0,z:buddyZ}};
  c.enemies=[{id:'target',type,x:0,z:enemyZ,order:0}];
  const b=createBattle(c);
  return {b,p:b.player,e:b.enemy,step:(n,inputs={})=>{for(let i=0;i<n;i++)b.step(inputs,dt);}};
}
test('both beam types shove an idle enemy once per exposure; damage stays continuous',()=>{
  for(const rescue of [false,true]){
    const {b,p,e,step}=fight({buddyZ:rescue?-1.65:1.15});
    if(rescue)p.hp=10;else{step(1,{dashPress:true});step(1,{dashRelease:true});}
    step(12);const pre=e.hp;
    step(50);assert.ok(e.hp<pre);
    const knock=events(b,'knockback');assert.equal(knock.length,1);
    assert.equal(knock[0].kind,'beam');assert.equal(events(b,'beam-hit').length,1);
    almost(knock[0].distance,.081);almost(e.z,4.081);assert.equal(e.state,'Idle');
  }
});
test('a winding-up or striking enemy keeps its state and gets a decaying visual roll only',()=>{
  for(const state of ['AttackWindup','Attack','Guard']){
    const {b,p,e,step}=fight();p.hp=10;e.state=state;e.end=.8;
    step(4);assert.equal(e.state,state);assert.equal(e.end,.8);
    assert.notEqual(beamHitRoll(e,b.time),0);assert.equal(events(b,'knockback').length,0);
    step(20);assert.equal(beamHitRoll(e,b.time),0);almost(e.z,4);
  }
});
test('a live winding-up robot still attacks on schedule under beam fire',()=>{
  const {b,p,e,step}=fight({enemyZ:1.60,active:true});p.hp=10;e.state='AttackWindup';e.lockedYaw=Math.PI;e.end=.34;
  step(12);assert.equal(e.state,'AttackWindup');assert.equal(events(b,'beam-hit').length,1);
  almost(e.z,1.60);
  step(10);
  assert.equal(e.state,'Attack');assert.equal(events(b,'swing').some(x=>x.actorId==='target'&&x.hit),true);
});
test('Monolith charge timeline and translation match an unhit control',()=>{
  const opts={type:'boss',enemyZ:4.3,active:true};
  const a=fight(opts),c=fight({...opts,rescueEnabled:false});
  for(const x of [a,c]){x.p.hp=10;assert.equal(x.b.debugBoss('Charge'),true);x.step(6);}
  assert.equal(events(a.b,'beam-hit').length,1);assert.notEqual(beamHitRoll(a.e,a.b.time),0);
  assert.equal(events(a.b,'knockback').length,0);
  for(const x of [a,c])x.step(69);
  assert.equal(a.e.attackStage,'active');
  assert.equal(a.e.attackStage,c.e.attackStage);assert.equal(a.e.state,c.e.state);
  assert.ok(a.e.z<4.25);almost(a.e.z,c.e.z);almost(a.e.end,c.e.end);
});
test('blocked and lethal hits do not push the target',()=>{
  const a=fight({wall:true});a.p.hp=10;a.step(30);
  assert.equal(events(a.b,'beam-hit').length,0);assert.equal(a.e.hp,a.e.maxHP);
  const b=fight();b.p.hp=10;b.e.hp=.01;b.step(3);
  assert.equal(b.e.state,'Defeated');assert.equal(events(b.b,'knockback').length,0);
  assert.equal(beamHitRoll(b.e,b.b.time),0);
});
