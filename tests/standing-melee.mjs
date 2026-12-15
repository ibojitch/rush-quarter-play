import {test} from 'node:test';
import assert from 'node:assert/strict';
import {campaignSettings} from '../src/stage-config.mjs';
import {createBattle} from '../src/battle.mjs';
const dt=1/60;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
function setup({enemyZ=1.8,buddyZ=-2,enemyType='standard'}={}){
  const cfg=campaignSettings();
  cfg.scenario='beam'; // Keep targets stationary; exercise the normal player and real beam code.
  cfg.world.start={player:{x:0,z:0},buddy:{x:0,z:buddyZ}};
  cfg.world.obstacles=[];cfg.special.crates=[];cfg.bossVariants={};
  cfg.enemies=[{id:'target',type:enemyType,x:0,z:enemyZ,order:0}];
  const b=createBattle(cfg);
  return {b,p:b.player,e:b.enemy,step:(n,input={})=>{for(let i=0;i<n;i++)b.step(input,dt);}};
}
test('normal hit starts sooner, uses one contact, and both slide gently apart',()=>{
  const {b,p,e,step}=setup();const hp=e.hp;
  step(1,{attack:'normal'});
  close(p.attackLength,.70);close(p.strikeStart,.308);close(p.strikeEnd,.378);
  step(18);assert.equal(e.hp,hp);
  step(1);assert.ok(e.hp<hp);
  const recoil=b.events.filter(x=>x.type==='knockback');
  assert.deepEqual(recoil.map(x=>x.kind),['standingMelee','standingRecoil']);
  step(9);close(e.z,1.8+.216);close(p.z,-.0864);
  assert.equal(b.events.filter(x=>x.type==='swing').length,1);
  step(14);assert.equal(p.state,'Idle');
});
test('no self recoil on whiff; spin keeps its original length and knockback',()=>{
  const a=setup({enemyZ:4});a.step(1,{attack:'normal'});a.step(32);
  assert.equal(a.p.z,0);assert.equal(a.b.events.some(x=>x.type==='knockback'),false);
  const r=setup();r.step(1,{attack:'spin'});close(r.p.attackLength,.76);r.step(36);
  assert.deepEqual(r.b.events.filter(x=>x.type==='knockback').map(x=>x.kind),['normal']);
  close(r.p.z,0);close(r.e.z,2.07);
});
test('boss gives a tiny bit of ground during a flinch, but committed attacks are anchored',()=>{
  for(const committed of [false,true]){
    const {b,e,step}=setup({enemyZ:2,buddyZ:-2,enemyType:'boss'});
    if(committed)assert.equal(b.debugBoss('Punch'),true);
    step(1,{attack:'normal'});step(32);
    close(e.z,committed?2:2.054);
    assert.equal(b.events.some(x=>x.kind==='bossStandingMelee'),!committed);
  }
});
test('dash normal attack retains its original timing',()=>{
  const {b,p,step}=setup({enemyZ:6});
  step(1,{dashPress:true});step(1,{dashRelease:true,attack:'normal'});
  assert.equal(b.dash.active,true);close(p.attackLength,.62);
  close(p.strikeStart,.18);close(p.strikeEnd,.28);
});
