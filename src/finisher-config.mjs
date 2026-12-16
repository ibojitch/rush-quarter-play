// Presentation-only configuration. Time is wall seconds, independent of simulation.
import {assetUrl} from './asset-url.mjs?v=cast-refresh-1';
// Only the crystal wind-up and flight are slowed. Normal speed resumes on impact.
export const finisherLeadRate=.5;
export const finisherSettings={
  text:['おまえのハートを','ぼじらせろ！！'], fitBanner:true, centerHold:1.50, label:'ウンポクリスタル・フィニッシュ',
  characterImage:assetUrl('./assets/finisher-ibojitch.png','ibojitch-v12'),
  backgroundEffect:'burst',
  outline:'#1b0d37',
  entryDirection:'left',exitDirection:'right',
  timeline:{dim:.05,character:.15,enter:.20,impact:.35,settle:.46,exit:1.96,fade:2.27,end:2.40},
  scale:1.10,shake:10,shakeSeconds:.10,dim:.66,hitstop:true,timeScale:0,duck:.66,soundLevel:1,
  sounds:{start:'finisherStart',impact:null,exit:'finisherExit'}
};
// Use the existing centered hold beat, not the fight's simulation clock.
export const voicedFinisherSettings={
  ...finisherSettings,sounds:{...finisherSettings.sounds,hold:'dounkosFinisherVoice'}
};
