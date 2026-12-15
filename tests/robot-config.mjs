import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {robotTypes,settingsFor} from '../src/arena-config.mjs';
import {campaignSettings} from '../src/stage-config.mjs';
import {healingSettings} from '../src/healing-config.mjs';

// Exact pre-consolidation values captured from e6f18a8, including timings and enemy-specific overrides.
const ordinary=profiles=>Object.fromEntries(Object.entries(profiles).filter(([key])=>key!=='boss'));
const before=JSON.parse(readFileSync(new URL('./fixtures/robot-roster-e6f18a8.json',import.meta.url),'utf8'));
test('ordinary enemy profiles and drops match the pre-consolidation values',()=>{
  assert.deepEqual(robotTypes,before.robotTypes);
  assert.deepEqual(settingsFor('standard').robotTypes,before.training);
  assert.deepEqual(ordinary(campaignSettings().robotTypes),before.campaign);
  assert.deepEqual(healingSettings.drops,before.drops);
});
test('campaign and training configuration mutations stay isolated',()=>{
  const changed=campaignSettings();
  changed.robotTypes.standard.attack=999;
  changed.healing.drops.heavy.chance=0;
  settingsFor('standard').robotTypes.standard.attack=999;
  const fresh=campaignSettings();
  assert.deepEqual(ordinary(fresh.robotTypes),before.campaign);
  assert.deepEqual(fresh.healing.drops,before.drops);
  assert.deepEqual(settingsFor('standard').robotTypes,before.training);
});
