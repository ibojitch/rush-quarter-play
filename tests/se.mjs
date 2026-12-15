import test from 'node:test';
import assert from 'node:assert/strict';
import {cueFor,cues,makeSynthetic} from '../src/se-cues.mjs';
import {outputSample} from '../src/audio-output.mjs';
import {readdir,readFile} from 'node:fs/promises';
test('routes all instant cues, differentiates dash damage and ignores continuous beam events',()=>{
  const rows=[
    [{type:'swing',who:'player',hit:false},'miss'],[{type:'swing',who:'enemy',hit:false},null],
    [{type:'swing',who:'player',hit:true},null],
    [{type:'hit',target:'enemy',amount:17},'hit'],[{type:'hit',target:'enemy',amount:27,dashBoost:true},'dashHit'],
    [{type:'hit',target:'player',amount:14},'hurt'],[{type:'hit',target:'player',amount:0},null],
    [{type:'box-hit',amount:12,dashBoost:true},'dashHit'],[{type:'box-break'},'box'],
    [{type:'guard',amount:0},'guard'],[{type:'just'},'just'],
    [{type:'dash'},'dash'],[{type:'warts'},'warts'],[{type:'beam'},'beam'],
    [{type:'beam-hit'},null],[{type:'robot-down'},'robot'],[{type:'victory'},'win'],[{type:'defeat'},'lose']
  ];
  for(const [event,expected] of rows)assert.equal(cueFor(event),expected,event.type);
  assert.ok(cues.dashHit.level>cues.hit.level);
  assert.ok(cues.just.priority>cues.guard.priority);
});
test('master curve is unity at ordinary levels and bounds a worst-case signal below digital clipping',()=>{
  let last=-1;
  for(let i=-600;i<=600;i++){
    const x=i/100,y=outputSample(x);
    assert.ok(Math.abs(y)<.96&&y>=last);
    if(Math.abs(x)<=.72)assert.equal(y,x);
    last=y;
  }
  assert.ok(outputSample(1)>.8);
});
test('only the ten used Ogg files are shipped and every cue has a synthesis fallback',async()=>{
  const dir=new URL('../assets/se/',import.meta.url), manifest=Object.values(cues).flatMap(c=>c.file?[c.file]:[]).sort();
  assert.deepEqual((await readdir(dir)).sort(),manifest);
  for(const file of manifest)assert.equal((await readFile(new URL(file,dir))).subarray(0,4).toString(),'OggS');
  const ctx={sampleRate:48000,createBuffer(ch,n){const f=new Float32Array(n);return {getChannelData:()=>f};}};
  for(const name of Object.keys(cues)){
    const s=makeSynthetic(ctx,name).getChannelData(0);
    assert.ok(s.length>=4000,s.length);
    assert.ok(s.some(x=>Math.abs(x)>.05)&&s.every(x=>Number.isFinite(x)&&Math.abs(x)<1));
    if(name==='beamLoop')assert.ok(Math.abs(s[0]-s.at(-1))<.04);
  }
});
