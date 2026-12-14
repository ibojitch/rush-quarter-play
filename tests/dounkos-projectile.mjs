import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCollision} from '../src/collision.mjs';
import {makeUnpoShot,stepUnpoShot,unpoFlight} from '../src/dounkos-projectile.mjs';
const world={bounds:{minX:-20,maxX:20,minZ:-20,maxZ:20},obstacles:[]};
const shot=()=>makeUnpoShot({lane:{x:0,y:.9,z:0,yaw:Math.PI/2,length:12},t:0});
const player=(x,z=0)=>({x,z,hp:100,radius:.54});
test('large step sweeps a narrow obstacle before the player and clips at the surface',()=>{
 const inner=shot(),col=createCollision({...world,obstacles:[{x:3,z:0,w:.09,d:2}]});
 assert.equal(stepUnpoShot(inner,1,col,player(5)),'obstacle');
 assert.ok(Math.abs(inner.x-(3-.045-unpoFlight.radius))<1e-8);
});
test('player before an obstacle gets the only impact; boundary counts as wall',()=>{
 const near=shot(),col=createCollision({...world,bounds:{...world.bounds,maxX:4}});
 assert.equal(stepUnpoShot(near,1,col,player(2)),'player');
 const far=shot();assert.equal(stepUnpoShot(far,1,col,player(5)),'obstacle');
 assert.ok(Math.abs(far.x-(4-unpoFlight.radius))<1e-8);
});
test('intact dynamic crates block a shot and destroyed ones do not',()=>{
 const crate={x:5,z:0,w:1,d:1,hp:10},col=createCollision(world,()=>[crate]);
 assert.equal(stepUnpoShot(shot(),1,col,player(15)),'obstacle');
 crate.hp=0;
 const next=shot();assert.equal(stepUnpoShot(next,1,col,player(15)),'range');
 assert.equal(next.x,12);
});
