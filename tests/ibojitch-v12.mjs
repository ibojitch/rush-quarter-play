import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const file=readFileSync(new URL('../assets/ibojitch_chibi.glb',import.meta.url));
const jsonSize=file.readUInt32LE(12), doc=JSON.parse(file.toString('utf8',20,20+jsonSize));
const head=doc.nodes.find(n=>n.name==='Ibojitch_Head');

test('replacement player contains four runtime clips and the two Spin arm chains',()=>{
  assert.equal(file.toString('ascii',0,4),'glTF');
  assert.equal(file.readUInt32LE(8),file.length);
  assert.deepEqual(doc.animations.map(a=>a.name).sort(),['Attack','Guard','Idle','Walk']);
  assert.ok(doc.animations.every(a=>a.channels.some(c=>c.target.path==='rotation')));
  assert.equal(doc.skins[0].joints.length,16);
  for(const side of ['L','R']){
    const upper=doc.nodes.find(n=>n.name==='UpperArm_'+side);
    assert.ok(upper.children.some(i=>doc.nodes[i].name==='Forearm_'+side));
  }
});

test('scalp regrowth has a morph and dedicated glow materials without hiding the head',()=>{
  assert.ok(head&&Number.isInteger(head.skin));
  const mesh=doc.meshes[head.mesh];
  assert.deepEqual(mesh.extras.targetNames,['WartsBuried']);
  const names=mesh.primitives.map(p=>doc.materials[p.material].name);
  assert.ok(names.some(n=>n.startsWith('IbojitchWartGlow')));
  assert.ok(names.some(n=>!n.startsWith('IbojitchWartGlow')));
  assert.ok(mesh.primitives.every(p=>Number.isInteger(p.targets[0].POSITION)));
  assert.ok(mesh.primitives.some(p=>{
    const a=doc.accessors[p.targets[0].POSITION];
    return a.min.some(x=>x<-.06)||a.max.some(x=>x>.06);
  }));
});

test('runtime player stays within the lightweight asset budget',()=>{
  const triangles=doc.meshes.reduce((a,m)=>a+m.primitives.reduce((b,p)=>b+doc.accessors[p.indices].count/3,0),0);
  assert.ok(triangles<33000,triangles);
  assert.ok(file.length<1_500_000,file.length);
});
