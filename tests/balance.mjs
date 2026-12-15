import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle} from '../src/battle.mjs';
import {campaignSettings} from '../src/stage-config.mjs';
import {settingsFor} from '../src/arena-config.mjs';
const dt=1/120;
const steps=(battle,n,input={})=>{for(let i=0;i<n;i++)battle.step(input,dt);};
const hits=b=>b.events.filter(e=>e.type==='hit'&&e.target==='enemy');
const near=(got,want)=>assert.ok(Math.abs(got-want)<1e-6,`${got} != ${want}`);
function make({scenario='beam',ally=false}={}){
  const cfg=campaignSettings();cfg.scenario=scenario;cfg.camera.yawDegrees=0;
  cfg.world.start={player:{x:0,z:0},buddy:ally?{x:-1.45,z:.05}:{x:-4,z:-.2}};
  cfg.enemies=[{id:'heavy-1',type:'heavy',order:0,x:ally?-1.4:0,z:1.7,openingRecovery:20}];
  return createBattle(cfg);
}
test('campaign melee uses 40/60/100 power with existing timing, multipliers and enemy defense',()=>{
  const baseline=settingsFor('standard');
  assert.equal(baseline.battle.player.attack,20);
  for(const [kind,power] of [[null,40],['normal',60],['super',100]]){
    const battle=make();
    if(kind==='super'){battle.step({dashPress:true},dt);steps(battle,96);}
    const dash=kind?{dashPress:kind==='normal',dashRelease:true}:{};
    battle.step({...dash,attack:true},dt);
    steps(battle,65);
    assert.equal(hits(battle).length,1);
    assert.equal(hits(battle)[0].dashVariant,kind);
    assert.equal(hits(battle)[0].amount,power-10);
    assert.equal(battle.enemy.hp,120-power+10);
  }
});
test('campaign loses just 20% defense through the dash and restores immediately at 0.5-second cooldown',()=>{
  const b=make();
  b.step({dashPress:true,dashRelease:true},dt);
  assert.equal(b.dash.kind,'normal');near(b.dash.remaining,.5);near(b.player.defense,4.8);near(b.dash.defenseMultiplier,.8);
  steps(b,60);assert.ok(!b.dash.active&&!b.dash.warts);near(b.dash.regrowth,.5);near(b.player.defense,4.8);
  steps(b,59);assert.ok(!b.dash.warts);
  b.step({},dt);assert.ok(b.dash.warts);assert.equal(b.player.defense,6);
  assert.equal(b.events.filter(e=>e.type==='warts').length,1);
  b.step({dashPress:true,dashRelease:true},dt);assert.equal(b.dash.kind,'normal');
});
test('ally melee damage and beam DPS are not tied to the player buff',()=>{
  const b=make({scenario:'stage',ally:true});
  steps(b,550);
  assert.ok(hits(b).length>0);
  assert.ok(hits(b).every(e=>e.who==='buddy'&&e.amount===3),JSON.stringify(hits(b)));
  const cfg=campaignSettings();
  assert.deepEqual([cfg.special.beam.dps,cfg.special.beam.superDps],[16,32]);
});

test('crowded campaign has one attack telegraph and a gap before the next one',()=>{
  const c=campaignSettings();c.scenario='stage';c.camera.yawDegrees=0;
  c.world.start={player:{x:0,z:0},buddy:{x:-5,z:-3}};
  c.world.obstacles=[];c.special.crates=[];c.group.buddyAttack.intervalMin=c.group.buddyAttack.intervalMax=30;
  c.enemies=[{id:'left',type:'standard',order:0,x:-.8,z:1.4},{id:'right',type:'standard',order:1,x:.8,z:1.4}];
  const b=createBattle(c);
  for(let i=0;i<480;i++){
    b.step({},dt);
    assert.ok(b.enemies.filter(e=>['AttackWindup','Attack'].includes(e.state)).length<=1);
  }
  const warnings=b.events.filter(e=>e.type==='telegraph');
  assert.ok(warnings.length>=3);
  assert.ok(new Set(warnings.map(e=>e.actorId)).size>1);
  for(let i=1;i<warnings.length;i++){
    assert.ok(warnings[i].time-warnings[i-1].time>1.39);
  }
  const hits=b.events.filter(e=>e.type==='hit'&&e.target==='player');
  assert.ok(hits.length>=2&&hits.every(e=>e.amount===8));
});

test('campaign boss takes longer to telegraph, hits less hard and offers earlier counter windows',()=>{
  const c=campaignSettings();c.scenario='boss';c.camera.yawDegrees=0;
  c.world.start={player:{x:0,z:0},buddy:{x:-5,z:-3}};
  c.world.obstacles=[];c.special.crates=[];c.enemies=[{id:'boss',type:'boss',order:0,x:0,z:2.6}];
  const b=createBattle(c);
  assert.equal(b.boss.hp,400);assert.ok(b.debugBoss('Punch'));
  steps(b,95);assert.equal(b.player.hp,100);
  steps(b,17);assert.equal(b.player.hp,77);near(b.player.invulnerableUntil-b.events.find(e=>e.type==='hit'&&e.target==='player').time,.80);
  assert.ok(b.debugBoss('hp',200));steps(b,241);assert.equal(b.boss.phase,2);
  assert.ok(b.debugBoss('Punch'));
  near(b.boss.attackSpec.windup,.855);near(b.boss.attackSpec.recovery,1.1875);
  assert.equal(b.boss.attackSpec.damage,32);
  assert.deepEqual([b.boss.spec.overheatEvery,b.boss.spec.overheatSeconds],[3,2.6]);
  assert.equal(c.battle.player.perfectWindow,.28);
  assert.equal(settingsFor('standard').group.maxRobotAttackers,undefined);
});


test('spin hits the whole circle once per target, respects cover, and stays planted',()=>{
  const c=campaignSettings();c.scenario='beam';c.camera.yawDegrees=0;
  c.world.start={player:{x:0,z:0},buddy:{x:-5,z:-3}};
  c.world.obstacles=[{x:0,z:-1.30,w:.45,d:.35}];
  c.special.crates=[{id:'spin-box',x:1.8,z:1.6,w:.5,d:.5,maxHP:16}];
  c.enemies=[['left',-1.65,0],['right',1.65,0],['behind-wall',0,-2.4],['far',0,3.1]]
    .map(([id,x,z],order)=>({id,x,z,order,type:'standard',openingRecovery:20}));
  const b=createBattle(c);b.step({attack:'spin'},dt);steps(b,32,{y:1});
  assert.equal(b.events.some(e=>e.type==='swing'),false);
  steps(b,57,{y:1,attack:'spin'});assert.equal(b.player.x,0);assert.equal(b.player.z,0);
  assert.deepEqual(b.enemies.map(e=>e.hp),[31,31,60,60]);assert.equal(b.crates[0].hp,0);
  assert.equal(b.events.filter(e=>e.type==='swing'&&e.variant==='spin').length,1);
  assert.equal(b.events.filter(e=>e.type==='hit'&&e.target==='enemy').length,2);
});
