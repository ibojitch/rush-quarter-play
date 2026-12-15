import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createBattle} from '../src/battle.mjs';
import {createStage} from '../src/stage.mjs';
import {campaign,campaignSettings} from '../src/stage-config.mjs';
function stage(drill=false){const cfg=campaignSettings();return [createStage({cfg,spec:campaign,makeBattle:createBattle,drill}),cfg];}
function location(a,x,z){Object.assign(a,{x,z,px:x,pz:z});}
const life=s=>s.battle.enemies.map(x=>x.type).sort();
const tick=s=>s.step({x:0,y:0},1/120);
test('all timed waves spawn only after entering, preserve HP and unlock at zero enemies',()=>{
  const [s,c]=stage();assert.equal(s.snapshot().zoneId,'start');assert.deepEqual(life(s),[]);
  s.battle.player.hp=47;
  for(const [i,roster] of ['standard,standard,standard','scout,scout,standard,standard,standard','heavy,scout,scout,standard,standard,standard'].entries()){
    const zone=campaign.zones[i];
    location(s.battle.player,-.55,zone.enter-.03);tick(s);assert.equal(s.snapshot().mode,'travel');
    location(s.battle.player,-.55,zone.enter+.05);tick(s);
    assert.equal(s.snapshot().zoneId,zone.id);assert.equal(s.snapshot().mode,'fight');assert.equal(life(s).join(','),roster);
    assert.equal(c.world.bounds.maxZ,zone.exit);
    assert.equal(s.battle.collisions.within({x:0,z:zone.exit+.6},.54),false);
    for(const e of s.battle.enemies){e.hp=0;e.state='Defeated';}
    tick(s);assert.equal(s.snapshot().mode,'travel');assert.deepEqual(life(s),[]);
    assert.equal(c.world.bounds.maxZ,campaign.bounds.maxZ);assert.equal(s.battle.player.hp,47);
  }
  assert.equal(s.snapshot().cleared,3);
  location(s.battle.player,0,57.6);tick(s);assert.equal(s.snapshot().zoneId,'rest');assert.equal(s.battle.player.hp,100);
  s.battle.player.hp=91;tick(s);assert.equal(s.battle.player.hp,91,'rest is not a healing loop');
  location(s.battle.player,-.3,65.1);tick(s);
  assert.equal(s.snapshot().mode,'intro');assert.equal(s.snapshot().boss.maxHP,400);assert.equal(s.battle.player.hp,91);
});
test('intro freezes both actors, chooses BGM at 1.7 then opens controls at 3 seconds',()=>{
  const [s]=stage(true);assert.equal(s.snapshot().mode,'intro');const x=s.battle.player.x, t=s.battle.time;
  s.step({x:1,y:1},.5);assert.equal(s.battle.time,t);assert.equal(s.battle.player.x,x);
  s.advancePresentation(1.69);assert.equal(s.snapshot().music,'silent');
  s.advancePresentation(.02);assert.equal(s.snapshot().music,'boss');
  s.advancePresentation(1.29);assert.equal(s.snapshot().mode,'fight');
  s.reset();assert.equal(s.snapshot().mode,'intro');assert.equal(s.snapshot().boss.hp,400);
});
test('boss lethal, cutin, Defeat and clear occur once, no duplicate boss-down',()=>{
  const [s]=stage(true);s.advancePresentation(3);tick(s);
  assert.ok(s.battle.debugBoss('hp',0));tick(s);
  assert.equal(s.snapshot().mode,'finisher');assert.equal(s.battle.events.filter(x=>x.type==='boss-down').length,0);
  assert.equal(s.snapshot().music,'boss');
  assert.ok(s.completeFinisher());assert.ok(!s.completeFinisher());
  assert.equal(s.snapshot().mode,'defeat');assert.equal(s.snapshot().music,'silent');
  s.advancePresentation(2.29);assert.equal(s.snapshot().mode,'defeat');
  s.advancePresentation(.02);assert.equal(s.snapshot().mode,'clear');
  s.advancePresentation(5);assert.equal(s.battle.events.filter(x=>x.type==='boss-down').length,1);
  assert.equal(s.battle.events.filter(x=>x.type==='victory').length,1);
});
test('stage reset during a pending finisher does not carry a death or boss BGM',()=>{
  const [s]=stage();s.jump('boss');s.advancePresentation(3);s.battle.debugBoss('hp',0);tick(s);
  assert.equal(s.snapshot().mode,'finisher');s.reset();
  assert.equal(s.snapshot().mode,'travel');assert.equal(s.snapshot().music,'normal');assert.ok(!s.completeFinisher());
  assert.equal(s.battle.events.length,0);
});
test('a real unguarded boss strike triggers GAME OVER and ordinary restart recovers',()=>{
  const [s]=stage();s.jump('boss');s.advancePresentation(3);
  const boss=s.snapshot().boss;
  location(s.battle.player,boss.x,boss.z-2.45);
  location(s.battle.buddy,boss.x-2.6,boss.z-2.2);
  s.battle.player.hp=1;assert.ok(s.battle.debugBoss('Punch'));
  for(let i=0;i<120;i++)tick(s);
  assert.equal(s.snapshot().mode,'gameover');assert.equal(s.snapshot().music,'silent');
  assert.equal(s.battle.player.hp,0);
  s.reset();assert.equal(s.snapshot().music,'normal');assert.equal(s.battle.player.hp,100);
});
test('boss BGM is the attached original bytes, not a transcode',async()=>{
  const b=await readFile(new URL('../assets/boss_bgm.mp3',import.meta.url));
  assert.equal(b.length,3536176);
  assert.equal(createHash('sha256').update(b).digest('hex'),'5ede1c1a14187bce41ed4d500c99fa22e14bbc557097c4fb62e589c8295c4b41');
});
