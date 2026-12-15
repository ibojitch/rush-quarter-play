import test from 'node:test';
import assert from 'node:assert/strict';
import {createHealing,dropChance} from '../src/healing.mjs';
import {healingSettings as opts} from '../src/healing-config.mjs';
import {campaign,campaignSettings} from '../src/stage-config.mjs';
import {createBattle} from '../src/battle.mjs';
import {createStage} from '../src/stage.mjs';
import {cueFor} from '../src/se-cues.mjs';

const hero=(hp=100)=>({x:0,z:0,px:0,pz:0,hp,maxHP:100,radius:.42});
const kill=(id,type,playerHP=100,x=0,z=0)=>({id,type:'robot-down',enemyType:type,actorId:'enemy'+id,playerHP,x,z});
const box=(id,actorId=opts.containers[0].id,x=0,z=0)=>({id,type:'box-break',actorId,x,z});
const add=(p)=>((hp)=>{const a=Math.min(hp,p.maxHP-p.hp);p.hp+=a;return a;});
const ok=()=>true;
function run(s,n=1){for(let i=0;i<n;i++)s.step({},1/120);}
function place(a,x,z){Object.assign(a,{x,z,px:x,pz:z,yaw:0,prevYaw:0});}

test('configured drop rates and inclusive 30% rescue threshold; heavy is guaranteed at low HP',()=>{
  for(const type of ['standard','scout']){
    assert.equal(dropChance(opts,type,31,100),.20);
    assert.equal(dropChance(opts,type,30,100),.40);
  }
  assert.equal(dropChance(opts,'heavy',51,100),.50);
  assert.equal(dropChance(opts,'heavy',20,100),1);
  assert.equal(dropChance(opts,'boss',20,100),0);
  assert.equal(dropChance({...opts,rescueMultiplier:10},'heavy',20,100),1);
});
test('each kill rolls once based on HP at the kill, exact probability edge excluded',()=>{
  const rolls=[.20,.39,.3999,.4,.999999];
  const h=createHealing(opts,{random:()=>rolls.shift()}),p=hero(100);
  const events=[kill(1,'standard',100),kill(2,'standard',30),kill(3,'scout',30),kill(4,'scout',30),kill(5,'heavy',30),kill(6,'boss',30)];
  h.ingest(events,p);h.ingest(events,p);h.ingest([{...events[1],id:7}],p);
  assert.deepEqual(h.items().map(x=>[x.id,x.kind]),[['robot:enemy2','small'],['robot:enemy3','small'],['robot:enemy5','large']]);
  assert.equal(rolls.length,0);
});
test('only configured containers yield an item, one per crate, with no time-to-live',()=>{
  const h=createHealing(opts),p=hero();
  h.ingest([box(1,'stage-boss-box32'),box(2),box(3),box(4,opts.containers[1].id,2,2)],p);
  for(let i=0;i<300;i++)h.collect(p,ok,add(p));
  assert.deepEqual(h.items().map(i=>[i.kind,i.x,i.z]),[['capsule',0,0],['capsule',2,2]]);
  h.reset();assert.deepEqual(h.items(),[]);
  h.ingest([box(1)],p);assert.equal(h.items().length,1);
});
test('pickup requires contact and reach; full HP preserves, swept XZ contact works, no duplicate',()=>{
  const h=createHealing(opts),p=hero();h.ingest([box(1)],p);
  h.collect(p,ok,add(p));assert.equal(h.items().length,1);
  p.hp=58;p.x=p.px=1;h.collect(p,ok,add(p));assert.equal(p.hp,58);
  p.px=-2;p.x=2;h.collect(p,()=>false,add(p));assert.equal(p.hp,58);
  h.collect(p,ok,add(p));h.collect(p,ok,add(p));assert.equal(p.hp,83);assert.equal(h.items().length,0);
});
test('dead player cannot acquire; apply small/large HP individually and stop at max',()=>{
  const h=createHealing(opts,{random:()=>0}),p=hero(0);
  h.ingest([kill(1,'standard'),kill(2,'heavy')],p);
  h.collect(p,ok,add(p));assert.equal(h.items().length,2);
  p.hp=60;h.collect(p,ok,add(p));assert.equal(p.hp,100);
  assert.deepEqual(h.items(),[]);
});
test('real normal attack breaks designated crate, allows full-HP reservation, emits exact restore, then resets',()=>{
  const cfg=campaignSettings(),s=createStage({cfg,spec:campaign,makeBattle:createBattle}),b=s.battle,c=cfg.healing.containers[0];
  place(b.player,c.x-.50,c.z-1.38);place(b.buddy,c.x-2,c.z-1.38);
  s.step({attack:true},1/120);run(s,72);
  assert.equal(b.crates.find(x=>x.id===c.id).hp,0);assert.equal(s.snapshot().items.length,1);
  const [item]=s.snapshot().items;assert.equal(item.kind,'capsule');
  place(b.player,item.x,item.z);run(s,3);assert.equal(s.snapshot().items.length,1);
  b.player.hp=92;run(s,2);assert.equal(b.player.hp,100);assert.equal(s.snapshot().items.length,0);
  const effects=b.events.filter(e=>e.type==='heal');
  assert.deepEqual(effects.map(e=>[e.kind,e.amount,cueFor(e)]),[['capsule',8,'heal']]);
  assert.equal(b.collisions.solidAt(item,b.player.radius),false);
  s.reset();assert.equal(b.crates.find(x=>x.id===c.id).hp,c.maxHP);assert.equal(b.events.length,0);
});
test('enemy combat emits a single real kill/drop; drops are not wiped by a wave transition',()=>{
  const cfg=campaignSettings(),s=createStage({cfg,spec:campaign,makeBattle:createBattle,random:()=>0}),b=s.battle;
  s.jump('area1');const [e,...other]=b.enemies;
  for(const a of other){a.hp=0;a.state='Defeated';}
  e.hp=1;place(b.player,e.x,e.z-1.45);place(b.buddy,e.x-2.6,e.z-1.5);
  s.step({attack:true},1/120);run(s,72);
  assert.equal(s.snapshot().mode,'travel');
  assert.deepEqual(b.events.filter(x=>x.type==='robot-down').map(x=>x.enemyType),['standard']);
  assert.equal(s.snapshot().items[0].kind,'small');
  s.jump('area2');assert.equal(s.snapshot().items.length,1);
  s.reset();assert.equal(s.snapshot().items.length,0);
});
test('Boji Station is single-use and unavailable during boss combat',()=>{
  const cfg=campaignSettings(),s=createStage({cfg,spec:campaign,makeBattle:createBattle}),b=s.battle;
  assert.equal(s.snapshot().stationState,'ready');
  b.player.hp=17;s.jump('rest');assert.equal(b.player.hp,100);assert.equal(s.snapshot().stationState,'used');
  assert.deepEqual(b.events.filter(e=>e.type==='heal').map(e=>[e.amount,e.kind]),[[83,'station']]);
  b.player.hp=37;s.jump('rest');assert.equal(b.player.hp,37);
  s.jump('boss');s.advancePresentation(3);run(s,3);
  assert.equal(s.snapshot().stationState,'inactive');assert.equal(b.player.hp,37);
  s.reset();assert.equal(s.snapshot().stationState,'ready');
});

test('missile drops roll exactly 1/8 per landing and spawn at the landing point, not the boss',()=>{
  const rolls=[.125,.124999,.10],h=createHealing(opts,{random:()=>rolls.shift()});
  const p=hero(20),missile={type:'boss-impact',attack:'UnpoMissile',x:0,z:99,landing:{x:3,z:4}};
  h.ingest([{id:1,...missile,attack:'Charge'},{id:2,...missile},{id:3,...missile},{id:4,...missile,landing:{x:-2,z:6}}],p);
  h.ingest([{id:3,...missile},{id:4,...missile}],p);
  assert.deepEqual(h.items(),[
    {id:'missile:3',kind:'small',x:3,z:4},{id:'missile:4',kind:'small',x:-2,z:6}
  ]);
  assert.equal(rolls.length,0);
  place(p,3,4);h.collect(p,ok,add(p));assert.equal(p.hp,35);
});
