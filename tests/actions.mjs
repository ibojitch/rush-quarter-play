import test from 'node:test';
import assert from 'node:assert/strict';
import {createBattle} from '../src/battle.mjs';
import {settingsFor} from '../src/arena-config.mjs';
import {pushBack,recoilStep} from '../src/knockback.mjs';
const dt=1/120;
const steps=(b,n,input={})=>{for(let i=0;i<n;i++)b.step(input,dt);};
const put=(a,x,z,yaw=0)=>Object.assign(a,{x,z,px:x,pz:z,yaw,lockedYaw:yaw,prevYaw:yaw});
const near=(a,b,tol=2e-5)=>assert.ok(Math.abs(a-b)<tol,a+' ≠ '+b);
function inert(cfg){cfg.scenario='beam';cfg.camera.yawDegrees=0;return cfg;}
function hold(a,t=99){a.state='Recovery';a.stateSince=0;a.end=t;}
const filter=(b,type)=>b.events.filter(e=>e.type===type);
test('bald defense lasts one exact second after dash ends and an input on regeneration can redash',()=>{
  const cfg=inert(settingsFor('standard')), b=createBattle(cfg);
  assert.equal(cfg.special.dash.regrowthSeconds,1);
  b.step({dashPress:true,dashRelease:true},dt);steps(b,59);
  assert.equal(b.dash.active,true);
  b.step({},dt);assert.equal(b.dash.active,false);near(b.dash.regrowth,1);
  steps(b,119,{dashPress:true,dashRelease:true});assert.equal(b.dash.warts,false);
  assert.equal(b.player.defense,cfg.battle.player.defense/2);
  assert.equal(filter(b,'dash').length,1);
  b.step({dashPress:true,dashRelease:true},dt);assert.equal(b.dash.active,true);
  assert.equal(filter(b,'warts').length,1);assert.equal(filter(b,'dash').length,2);
});
test('ally uses 2/3 attack and an idle-only 2–4 second cooldown; follow priority cancels queued damage',()=>{
  const cfg=settingsFor('standard'), b=createBattle(cfg);
  put(b.buddy,-1.28,.1);put(b.enemy,-1.28,1.34);hold(b.enemy);
  while(b.time<4.1&&b.buddy.state!=='Attack')b.step({},dt);
  assert.equal(b.buddy.state,'Attack');assert.ok(b.time>=2&&b.time<=4.01);
  const first=b.time;
  steps(b,50);
  assert.equal(b.enemy.hp,50);
  assert.equal(filter(b,'hit').filter(e=>e.who==='buddy').length,1);
  assert.equal(filter(b,'knockback').find(e=>e.kind==='buddy').distance,.27*.67);
  while(b.time<first+4.05&&filter(b,'buddy-attack').length<2)b.step({},dt);
  assert.ok(filter(b,'buddy-attack')[1].time-first>=2&&filter(b,'buddy-attack')[1].time-first<=4.01);
  put(b.player,4,0);
  steps(b,55);
  assert.equal(b.enemy.hp,50);assert.notEqual(b.buddy.state,'Attack');
});
test('dash body contact interrupts ally attack before its hit and selects beam',()=>{
  const b=createBattle(settingsFor('standard'));
  put(b.buddy,0,1.28);put(b.enemy,-1.26,1.28);hold(b.enemy);
  while(b.time<4.1&&b.buddy.state!=='Attack')b.step({},dt);
  assert.equal(b.buddy.state,'Attack');
  b.step({dashPress:true,dashRelease:true},dt);steps(b,11);
  assert.equal(b.buddy.state,'BeamAttack');assert.ok(b.beam);assert.equal(filter(b,'beam').length,1);
  steps(b,65);
  assert.equal(filter(b,'hit').filter(e=>e.who==='buddy').length,0);
  assert.deepEqual(filter(b,'knockback').map(e=>e.kind),['beam']);
});
function hitDistance(type='standard',mult='normal',rate=60){
  const b=createBattle(inert(settingsFor(type)));
  put(b.enemy,0,1.6,Math.PI);
  if(mult==='guard'){b.enemy.state='Guard';b.enemy.end=99;}
  b.step({dashPress:mult==='dash',dashRelease:mult==='dash',attack:true},dt);
  for(let i=0;i<rate;i++)steps(b,120/rate);
  return b.enemy.z-1.6;
}
test('normal, dash, guard and per-enemy resistance distances are exact at 30–60 fps',()=>{
  near(hitDistance(),.27);
  near(hitDistance('standard','dash'),.675);
  near(hitDistance('scout'),.3375);
  near(hitDistance('heavy'),.108);
  near(hitDistance('heavy','guard'),.027);
  near(hitDistance('standard','dash',30),hitDistance('standard','dash',60));
});
test('guard shove and just-guard knockback honor signs and keep existing hit timers',()=>{
  const mk=()=>{
    const b=createBattle(settingsFor('standard'));put(b.enemy,0,1.4,Math.PI);
    b.enemy.state='AttackWindup';b.enemy.end=.32;return b;
  };
  const normal=mk();steps(normal,38,{guard:true});steps(normal,19,{guard:true});
  near(normal.player.z,-.27*.25);assert.equal(normal.player.state,'Guard');
  const just=mk();steps(just,33);steps(just,25,{guard:true});
  near(just.enemy.z,1.4+.27*1.5);assert.equal(just.player.hp,100);assert.equal(just.enemy.state,'Stagger');
  const dealt=mk();steps(dealt,57,{x:0,y:0});
  near(dealt.player.z,-.27);assert.equal(dealt.player.state,'Hit');
  near(dealt.player.invulnerableUntil,.825);
});
test('shove replacement never adds speed vectors or exceeds stronger travel budget',()=>{
  const b={x:0,z:1},from={x:0,z:0};
  assert.ok(pushBack(b,from,.27,.15));let travel=0;
  const move=n=>{for(let i=0;i<n;i++){const v=recoilStep(b,dt);if(!v)continue;travel+=Math.hypot(v.x,v.z);b.x+=v.x;b.z+=v.z;}};
  move(6);assert.equal(pushBack(b,from,.27,.15),0);
  assert.ok(pushBack(b,{x:-3,z:0},.675,.15));move(30);
  near(travel,.675);assert.equal(b.knockback,null);
});
test('knockback is swept against both world edge and another body, without pushing it',()=>{
  const cfg=inert(settingsFor('standard'));
  const b=createBattle(cfg), border=b.collisions.bounds.maxX;
  put(b.player,border-2,0,Math.PI/2);put(b.enemy,border-.62,0,-Math.PI/2);
  b.step({attack:true},dt);steps(b,90);
  near(b.enemy.x,border-b.enemy.radius);
  const c=createBattle(cfg);put(c.player,0,0);put(c.enemy,0,1.5);put(c.buddy,0,2.66);
  c.step({attack:true},dt);steps(c,90);
  near(c.enemy.z,2.66-c.enemy.radius-c.buddy.radius);
  near(c.buddy.z,2.66);
});
test('lethal drill defers mark down and victory exactly once; reset discards pending kill',()=>{
  const cfg=settingsFor('heavy');cfg.scenario='finisher';cfg.enemies[0].startHP=9;cfg.enemies[0].openingRecovery=1.8;
  const b=createBattle(cfg);
  assert.equal(b.enemy.hp,9);assert.equal(b.enemy.state,'Recovery');
  put(b.enemy,0,1.84,Math.PI);
  b.step({attack:true},dt);steps(b,80);
  assert.equal(b.enemy.hp,0);assert.equal(b.enemy.state,'FinisherHold');
  assert.ok(b.finisherPending);assert.equal(b.outcome,null);assert.equal(filter(b,'finisher-pending').length,1);
  const stop=b.time;steps(b,300,{attack:true,dashPress:true,dashRelease:true});near(b.time,stop);
  assert.ok(b.completeFinisher());assert.ok(!b.completeFinisher());
  assert.equal(b.outcome,'victory');assert.equal(filter(b,'victory').length,1);assert.equal(filter(b,'robot-down').length,1);
  b.reset();put(b.enemy,0,1.84,Math.PI);b.step({attack:true},dt);steps(b,80);assert.ok(b.finisherPending);
  b.reset();assert.equal(b.finisherPending,null);assert.equal(b.enemy.hp,9);
});
