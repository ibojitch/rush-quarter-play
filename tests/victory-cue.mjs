import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle} from '../src/battle.mjs';
import {campaign,campaignSettings} from '../src/stage-config.mjs';
import {createStage} from '../src/stage.mjs';
import {cueFor} from '../src/se-cues.mjs';

for(const [drill,id] of [['boss','boss-boss-1'],['dounkos','dounkos-boss-1']]){
  test(`${drill} victory preserves its boss finisher without a generic win cue`,()=>{
    const stage=createStage({cfg:campaignSettings(),spec:campaign,makeBattle:createBattle,drill,random:()=>.99});
    stage.advancePresentation(4);
    const b=stage.battle;
    assert.equal(b.boss.id,id);
    assert.ok(b.debugBoss('hp',0));
    stage.step({},1/120);
    assert.equal(stage.snapshot().mode,'finisher');
    assert.ok(stage.completeFinisher());
    const victories=b.events.filter(e=>e.type==='victory');
    assert.equal(victories.length,1);
    const win=victories[0];
    assert.equal(win.actorId,id);
    assert.equal(win.enemyType,'boss');
    assert.equal(cueFor(win),null);
  });
}

test('a normal robot named with a boss prefix still plays the normal victory cue',()=>{
  const b=createBattle(campaignSettings());
  assert.ok(b.replaceEnemies([{type:'standard',id:'boss-shaped-label',order:0,x:0,z:1.8,startHP:1,openingRecovery:2}],{scenario:'stage'}));
  b.step({attack:true},1/120);
  for(let i=0;i<60;i++)b.step({},1/120);
  const victories=b.events.filter(e=>e.type==='victory');
  assert.equal(victories.length,1);
  const win=victories[0];
  assert.equal(win.actorId,'boss-shaped-label');
  assert.equal(win.enemyType,'standard');
  assert.equal(cueFor(win),'win');
});
