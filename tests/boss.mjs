import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle} from '../src/battle.mjs';
import {settingsFor} from '../src/arena-config.mjs';
import {bossSpec,bossAttacks} from '../src/boss-config.mjs';
const dt=1/120, pos=(a,x,z,yaw=0)=>Object.assign(a,{x,z,px:x,pz:z,yaw,prevYaw:yaw,lockedYaw:yaw});
const events=(b,type)=>b.events.filter(e=>e.type===type);
const near=(a,b,eps=.000015)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);
function cfgBoss({z=2.6,x=0,stage='boss',wall=null,...over}={}){
  const c=settingsFor('standard');c.scenario=stage;c.camera.yawDegrees=0;
  c.world.start={player:{x:0,z:0},buddy:{x:-4.2,z:-.2}};
  c.world.obstacles=wall?[wall]:[];c.special.crates=[];c.special.practiceTargets=[];
  c.robotTypes.boss=structuredClone(bossSpec);
  Object.assign(c.robotTypes.boss,over);
  c.enemies=Number.isFinite(z)?[{type:'boss',id:'boss-1',order:0,x,z}]:[];
  return c;
}
const run=(b,n,i={})=>{for(let k=0;k<n;k++)b.step(i,dt);};
const toward=(b,fn,i={},max=750)=>{for(let j=0;j<max;j++){if(fn())return;b.step(i,dt);}assert.fail('timeout: '+b.boss?.state+'/'+b.boss?.attackStage);};
const start=(b,n)=>assert.equal(b.debugBoss(n),true);
test('phase config, no enemies means no victory, and replacing roster keeps time/player stats/charge',()=>{
  const c=cfgBoss({z:NaN,stage:'stage'}),b=createBattle(c);
  b.step({dashPress:true},dt);run(b,17,{y:1});b.player.hp=77;
  assert.equal(b.enemy,undefined);assert.equal(b.outcome,null);
  const snapshot=[b.time,b.charge.seconds,b.player.z,b.player.hp];
  assert.ok(b.replaceEnemies([{type:'boss',id:'boss-1',order:0,x:0,z:4}],{scenario:'boss'}));
  assert.deepEqual([b.time,b.charge.seconds,b.player.z,b.player.hp],snapshot);
  assert.deepEqual([b.boss.hp,b.boss.defense,b.boss.radius,b.boss.spec.knockbackTaken],[500,12,1.42,0]);
});
test('ordinary room victory preserves attack charge and allows next spawn',()=>{
  const c=cfgBoss({z:NaN,stage:'stage'}),b=createBattle(c);
  assert.ok(b.replaceEnemies([{type:'standard',id:'a',order:0,x:0,z:1.8,startHP:1,openingRecovery:2}]));
  b.step({dashPress:true,attack:true},dt);run(b,60);
  assert.equal(b.outcome,'victory');assert.ok(b.charge.active);
  const t=b.time,eid=b.events.at(-1).id;
  assert.ok(b.replaceEnemies([],{}));assert.equal(b.outcome,null);assert.equal(b.time,t);
  run(b,90);assert.equal(b.outcome,null);assert.ok(b.events.at(-1).id>eid);
});
// SkyMissile is a ranged lock-and-land attack, covered by sky-missile.mjs.
for(const [name,a] of Object.entries(bossAttacks).filter(([attack,pattern])=>!pattern.phase2Only&&attack!=='SkyMissile')){
  test(name+' tells, then both guard and just guard work',()=>{
    const b=createBattle(cfgBoss());
    start(b,name);assert.equal(b.boss.attackStage,'windup');assert.equal(events(b,'boss-attack').length,1);
    run(b,Math.round(a.windup*120)-1,{guard:true});assert.equal(b.player.hp,100);
    toward(b,()=>b.player.hp<100,{guard:true});assert.equal(b.player.hp,100-Math.round((a.damage-6)*.2));
    assert.equal(events(b,'boss-impact').length,1);
    assert.equal(b.boss.attackCount,1);
    // A late K is still in the window when a swept charge contacts.
    const t=createBattle(cfgBoss());start(t,name);
    run(t,Math.round((a.windup-.075)*120));
    toward(t,()=>t.boss.state==='Stagger',{guard:true});
    assert.equal(t.player.hp,100);assert.equal(events(t,'just').length,1);
    assert.equal(t.boss.defense,6);near(t.boss.end-t.time,1.5);
    const timer=t.boss.end;
    pos(t.player,0,t.boss.z-2.28);run(t,60,{attack:true});
    assert.equal(t.boss.end,timer);assert.ok(t.boss.hp<500);
  });
}
test('the fourth executed attack opens an exact 2-second, defense-zero overheat',()=>{
  const b=createBattle(cfgBoss({z:6.2}));
  for(const n of ['Punch','SpinAttack','GroundSlam','Punch']){
    start(b,n);
    toward(b,()=>b.boss.attackStage==='active');
  }
  toward(b,()=>b.boss.state==='Overheat');
  assert.equal(b.boss.attackCount,4);assert.equal(b.boss.defense,0);
  assert.equal(events(b,'boss-overheat').length,1);const end=b.boss.end;
  pos(b.player,0,4.0);b.step({attack:true},dt);run(b,60);
  assert.equal(b.boss.hp,480);assert.equal(b.boss.end,end);
  toward(b,()=>b.boss.state!=='Overheat');near(b.time,end);assert.equal(b.boss.defense,12);
});
test('boss front guard reduces 80%, rear bypasses, and recoil does not move the boss',()=>{
  const b=createBattle(cfgBoss());
  b.boss.state='Guard';b.boss.end=2;b.boss.lockedYaw=Math.PI;
  b.step({attack:true},dt);run(b,64);
  assert.equal(b.boss.hp,498);near(b.boss.z,2.6);
  b.reset();b.boss.state='Guard';b.boss.end=2;b.boss.lockedYaw=0;
  b.step({dashPress:true,dashRelease:true,attack:true},dt);run(b,59);
  assert.equal(b.boss.hp,482);near(b.boss.z,2.6);
  assert.ok(!events(b,'knockback').some(e=>e.actorId==='boss-1'));
});
test('enrage one-shot, frozen clock and parties, no heal, exact phase2 multipliers and lethal priority',()=>{
  const b=createBattle(cfgBoss());b.player.hp=71;start(b,'GroundSlam');assert.ok(b.debugBoss('hp',250));
  assert.equal(b.boss.phase,2);assert.ok(b.inEnrage);assert.equal(b.boss.attackStage,null);
  const state=[b.time,b.player.x,b.player.z,b.player.hp,b.boss.hp];
  run(b,120,{attack:true,y:1,dashPress:true,dashRelease:true});
  assert.deepEqual([b.time,b.player.x,b.player.z,b.player.hp,b.boss.hp],state);
  near(b.boss.clipProgress,.5);run(b,120);assert.ok(!b.inEnrage);
  start(b,'Punch');near(b.boss.attackSpec.windup,.48);near(b.boss.attackSpec.recovery,.64);assert.equal(b.boss.attackSpec.damage,50);
  b.debugBoss('hp',240);assert.equal(events(b,'boss-enrage').length,1);
  const d=createBattle(cfgBoss());d.debugBoss('hp',0);assert.equal(d.boss.phase,1);assert.equal(events(d,'boss-enrage').length,0);
  assert.ok(d.finisherPending&&d.boss.state==='FinisherHold');assert.equal(d.outcome,null);
  assert.ok(d.completeFinisher());assert.equal(d.boss.state,'Defeat');assert.equal(d.outcome,'victory');assert.equal(d.completeFinisher(),false);
  run(d,120);near(d.boss.clipProgress,.5);run(d,120);near(d.boss.clipProgress,1);assert.equal(events(d,'victory').length,1);
});
test('charge locks at windup end, one hit max, can be dodged and is stopped by arena wall',()=>{
  const b=createBattle(cfgBoss({z:6.8}));
  start(b,'Charge');toward(b,()=>b.boss.attackStage==='active');
  const yaw=b.boss.attackYaw;run(b,70,{x:1});
  assert.equal(yaw,b.boss.attackYaw);
  assert.equal(b.player.hp,100);
  const w=createBattle(cfgBoss({z:5.3,wall:{x:0,z:2.5,w:4,d:.6}}));
  start(w,'Charge');toward(w,()=>w.boss.attackStage==='recovery');
  assert.ok(w.boss.z>=2.8+w.boss.radius-.00001);assert.equal(w.player.hp,100);
});
test('beam uses DPS independent of boss guard/defense; super lethality uses same finisher',()=>{
  for(const [held,dps] of [[0,16],[96,32]]){
    const b=createBattle(cfgBoss({z:5.1}));
    pos(b.buddy,0,1.35);b.boss.state='Guard';b.boss.end=9;
    b.step({dashPress:true},dt);run(b,held);
    b.step({dashRelease:true},dt);run(b,145);
    near(b.boss.hp,500-dps);
  }
  const b=createBattle(cfgBoss({z:5.1}));pos(b.buddy,0,1.35);
  b.debugBoss('hp',2);run(b,242);b.boss.state='Guard';b.boss.end=b.time+9;
  b.step({dashPress:true,dashRelease:true},dt);run(b,120);
  assert.ok(b.finisherPending);assert.equal(events(b,'finisher-pending').length,1);
});
test('30 and 60 render-FPS fixed-step grouping give identical boss collision and damage',()=>{
  const runRate=rate=>{
    const b=createBattle(cfgBoss({z:3.3}));start(b,'Charge');
    for(let f=0;f<rate*2.5;f++)run(b,120/rate,{guard:true});
    return [b.time,b.boss.state,b.boss.x,b.boss.z,b.boss.attackCount,b.player.hp,b.player.x,b.player.z];
  };
  assert.deepEqual(runRate(30),runRate(60));
});

test('second form uses the missile automatically; its landing circle stays fixed and can be dodged',()=>{
  const b=createBattle(cfgBoss({z:6}));
  assert.equal(b.debugBoss('UnpoMissile'),false);
  run(b,100);
  assert.ok(events(b,'boss-attack').every(e=>e.attack!=='UnpoMissile'));
  assert.ok(b.debugBoss('hp',250));
  toward(b,()=>b.boss.attackStage==='windup'&&b.boss.state==='UnpoMissile');
  const aim={x:b.boss.missile.x,z:b.boss.missile.z};
  toward(b,()=>events(b,'boss-launch').length===1,{x:1});
  assert.deepEqual({x:b.boss.missile.x,z:b.boss.missile.z},aim);
  assert.equal(b.player.hp,100);
  toward(b,()=>events(b,'boss-impact').some(x=>x.attack==='UnpoMissile'),{x:1});
  const impact=events(b,'boss-impact').filter(x=>x.attack==='UnpoMissile');
  assert.equal(impact.length,1);assert.deepEqual(impact[0].landing,aim);assert.equal(b.player.hp,100);
  b.reset();assert.equal(b.boss.phase,1);assert.equal(b.boss.missile,null);
});

test('inside the missile circle takes damage once on landing, not on launch',()=>{
  const b=createBattle(cfgBoss({z:6}));
  b.debugBoss('hp',250);toward(b,()=>b.boss.state==='UnpoMissile');
  toward(b,()=>b.boss.attackStage==='active');
  assert.equal(b.player.hp,100);
  toward(b,()=>b.boss.attackStage==='recovery');
  assert.equal(b.player.hp,100-(Math.round(26*bossSpec.phase2.attackMultiplier)-6));
  const hp=b.player.hp;run(b,25);assert.equal(b.player.hp,hp);
  assert.equal(events(b,'boss-impact').filter(e=>e.attack==='UnpoMissile').length,1);
});
