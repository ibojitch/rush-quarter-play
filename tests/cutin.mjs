import test from 'node:test';
import assert from 'node:assert/strict';
import {createCutin,cutinTimeline,finisherDefaults} from '../src/cutin.mjs';

function harness(reduced=false){
  const doc={defaultView:{matchMedia:()=>({matches:reduced})},createElement(){
    return {
      ownerDocument:doc, children:[], dataset:{}, style:{setProperty(k,v){this[k]=v;},removeProperty(k){delete this[k];}},
      setAttribute(k,v){this[k]=v;},removeAttribute(k){delete this[k];},
      append(...nodes){this.children.push(...nodes);},replaceChildren(...nodes){this.children=nodes;},
      set textContent(text){this.text=String(text);},
      get textContent(){return this.text??this.children.map(child=>child.textContent).join('');}
    };
  }};
  const parent=doc.createElement('div'),cues=[],ducks=[];
  const fx=createCutin({parent,onCue:v=>cues.push(v),onDuck:v=>ducks.push(v)});
  return {fx,cues,ducks,overlay:parent.children[0]};
}

test('default cut-in crosses all beats in presentation time, sounds once, and ducks only during play',()=>{
  const {fx,cues,ducks,overlay}=harness();let done=0;
  assert.equal(fx.play({},()=>done++),true);
  assert.equal(fx.play(),false);
  assert.equal(fx.timeScale,0);
  assert.equal(fx.snapshot().phase,'opening');
  fx.step(.20);assert.equal(fx.snapshot().phase,'entry');
  fx.step(.1501);assert.equal(fx.snapshot().phase,'impact');
  assert.equal(fx.snapshot().impact,true);
  fx.step(.10);assert.equal(fx.snapshot().phase,'hold');
  fx.step(.85);assert.equal(fx.snapshot().phase,'exit');
  fx.step(.40);assert.equal(fx.snapshot().phase,'complete');
  assert.equal(fx.timeScale,1);assert.equal(done,1);assert.equal(overlay.hidden,true);
  fx.step(70);assert.equal(done,1);
  assert.deepEqual(cues,['finisherStart','finisherImpact','finisherExit']);
  assert.deepEqual(ducks,[.68,1]);
});
test('cancel interrupts safely and future replay can have no hit stop or slower time',()=>{
  const {fx,cues,ducks}=harness();let done=0;
  assert.ok(fx.play({hitstop:false,duck:.82},()=>done++));assert.equal(fx.timeScale,1);
  fx.step(.18);assert.ok(fx.cancel());
  assert.equal(fx.cancel(),false);fx.step(5);assert.equal(done,0);
  assert.equal(fx.snapshot().phase,'cancelled');
  assert.deepEqual(cues,['finisherStart']);assert.deepEqual(ducks,[.82,1]);
  fx.play({timeScale:.22,sounds:{start:false},onComplete:()=>done++});
  assert.equal(fx.timeScale,.22);fx.step(2);assert.equal(done,1);
  assert.deepEqual(cues,['finisherStart','finisherImpact','finisherExit']);
});
test('art, direction, timing and reduced motion are configurable with plain text',()=>{
  const {fx,overlay}=harness(true);
  const option={text:['別の演出','一撃！'],characterImage:'/image.png',backgroundImage:'/back.png',
    backgroundEffect:'speed',entryDirection:'top',exitDirection:'bottom',font:'serif',color:'#ffffff',
    timeline:{enter:.08,impact:.10,settle:.11,exit:.20,fade:.30,end:.35}};
  assert.equal(cutinTimeline(option).end,.35);
  assert.deepEqual(cutinTimeline(),finisherDefaults.timeline);
  fx.play(option);fx.step(.15);
  assert.equal(fx.snapshot().text,'別の演出一撃！');
  assert.equal(overlay.dataset.effect,'speed');assert.equal(overlay.children[4].src,'/image.png');
  assert.equal(overlay.children[5].style.transform,'none');
  fx.step(.21);assert.equal(fx.snapshot().phase,'complete');
  assert.equal(overlay.children[4].src,undefined);
});

test('the boss caption cannot skip its half-second centered hold on a late frame',()=>{
  const {fx,overlay,cues}=harness();
  const opts={centerHold:.5,timeline:{enter:.70,impact:.83,settle:.94,exit:1.67,fade:1.99,end:2.12}};
  const t=cutinTimeline(opts),banner=overlay.children[5];
  assert.equal(t.exit,t.settle+.5);
  fx.play(opts);
  fx.step(.78);assert.equal(fx.snapshot().phase,'entry');
  fx.step(1.50);assert.equal(fx.snapshot().time,t.settle);
  assert.equal(fx.snapshot().phase,'hold');
  const centered=banner.style.transform;
  assert.equal(banner.style.opacity,1);
  fx.step(.499);assert.equal(fx.snapshot().phase,'hold');
  assert.equal(banner.style.transform,centered);
  assert.ok(!cues.includes('finisherExit'));
  fx.step(.04);assert.equal(fx.snapshot().phase,'exit');
  assert.notEqual(banner.style.transform,centered);
  assert.ok(cues.includes('finisherExit'));
});
