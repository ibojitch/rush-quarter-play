import test from 'node:test';
import assert from 'node:assert/strict';
import {campaign,campaignSettings} from '../src/stage-config.mjs';
import {planIndustrialLayout} from '../src/industrial-layout.mjs';

const spans=sections=>sections.map(({zone,from,to})=>[zone.id,from,to]);
test('industrial scenery keeps the three original spans and all seven collider props once',()=>{
  const cfg=campaignSettings();
  const {end,sections}=planIndustrialLayout(campaign,cfg.world.obstacles);
  assert.equal(end,cfg.world.industrialEnd);
  assert.deepEqual(spans(sections),[['area1',-5,18.5],['area2',18.5,36.5],['area3',36.5,56.25]]);
  assert.deepEqual(sections.map(({props})=>props.map(o=>o.z)),[[13.7,12.6],[18.6,24,30.3],[47,49.8]]);
  assert.equal(new Set(sections.flatMap(s=>s.props)).size,7);
});

test('a fourth wave gets contiguous scenery to rest, with each border collider assigned once',()=>{
  const next=structuredClone(campaign);
  const rest=next.zones.find(z=>z.kind==='rest');
  rest.enter=63.5;
  next.zones.splice(next.zones.indexOf(rest),0,
    {id:'area4',kind:'wave',label:'AREA 4',enter:56,exit:60,roster:[]});
  const cfg=campaignSettings(next);
  const onSeam={z:55.5,districtProp:'barrier'};
  const atEnd={z:62.25,districtProp:'cargo'};
  const layout=planIndustrialLayout(next,[...cfg.world.obstacles,onSeam,atEnd]);
  assert.equal(layout.end,cfg.world.industrialEnd);
  assert.deepEqual(spans(layout.sections),[['area1',-5,18.5],['area2',18.5,36.5],['area3',36.5,55.5],['area4',55.5,62.25]]);
  assert.deepEqual(layout.sections.at(-1).props,[onSeam]);
  assert.equal(layout.sections.flatMap(s=>s.props).length,8);
  assert.deepEqual(next.stage2,campaign.stage2);
});
