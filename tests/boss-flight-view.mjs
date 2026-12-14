import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {registerHooks} from 'node:module';
import {createBattle} from '../src/battle.mjs';
import {createStage} from '../src/stage.mjs';
import {campaign,campaignSettings} from '../src/stage-config.mjs';
const vendor=new URL('../vendor/package/',import.meta.url);
registerHooks({resolve(specifier,ctx,next){
  if(specifier==='three')specifier=new URL('build/three.module.js',vendor).href;
  if(specifier.startsWith('three/addons/'))specifier=new URL('examples/jsm/'+specifier.slice(13),vendor).href;
  return next(specifier,ctx);
}});
const {Scene}=await import('three');
const {addBossView}=await import('../src/boss-view.mjs');
const {addDounkosView}=await import('../src/dounkos-view.mjs');
globalThis.ProgressEvent??=class extends Event{constructor(type,init){super(type);Object.assign(this,init);}};
globalThis.__rushQuarterOfflineAssets=Object.fromEntries(await Promise.all(
  ['dounkos-rigged.glb','boss_robot.glb','unpo-finisher.glb'].map(async name=>{
    const path='./assets/'+name;
    return [path,URL.createObjectURL(new Blob([await readFile(new URL('../'+path,import.meta.url))],{type:'model/gltf-binary'}))];
  })
));
const dt=1/120;
async function setup(drill){
  const cfg=campaignSettings(),scene=new Scene();
  const view=await (drill==='boss'?addBossView:addDounkosView)(scene,cfg);
  const s=createStage({cfg,spec:campaign,makeBattle:c=>createBattle(c,{sampleStaff:view.sampleStaff}),drill,random:()=>.99});
  const b=s.battle,p=b.player;
  s.advancePresentation(4);
  function tick(n){for(let i=0;i<n;i++)s.step({},dt);view.render(b,1,n*dt,...(drill==='boss'?[false]:[]),s.snapshot());return view.report();}
  function place(x,z){Object.assign(p,{x,z,px:x,pz:z});}
  return {b,scene,tick,place};
}
test('Dounkos GLB staff socket is the visible flight origin; the range burst renders',async()=>{
  const {b,tick,place}=await setup('dounkos');
  Object.assign(b.boss,{x:-6,z:121,px:-6,pz:121});
  place(1,121);tick(0);
  assert.ok(b.debugBoss('Cast'));
  const warning=tick(0).warning;
  assert.ok(warning.y>0);
  place(1,126);
  const first=tick(105);
  assert.equal(first.projectiles.length,1);
  for(const [i,key] of ['x','y','z'].entries())assert.ok(Math.abs(first.projectiles[0][i]-warning[key])<1e-7);
  const next=tick(8).projectiles[0];assert.ok(next[0]>first.projectiles[0][0]+.8);
  assert.equal(next[1],first.projectiles[0][1]);
  const last=tick(100);assert.equal(last.projectiles.length,0);assert.equal(last.bursts[0].impact,'range');
});
test('Monolith renders SHOOT player missile with silver body and a locked impact indicator',async()=>{
  const {b,scene,tick,place}=await setup('boss');place(0,65);
  const rocket=scene.getObjectByName('SHOOT_Missile');
  assert.equal(rocket.children[0].children[0].material.color.getHex(),0xc9e8ee);
  assert.ok(b.debugBoss('SkyMissile'));
  const rise=tick(125);assert.ok(rise.skyMissile.position[1]>5);
  place(3,65);
  const lock=tick(120);assert.equal(lock.warning.locked,true);
  assert.equal(lock.warning.x,3);
  place(-3,65);
  assert.equal(tick(30).warning.x,3);
  assert.equal(tick(90).skyMissile,null);
});
