// Presentation-only configuration. Time is wall seconds, independent of simulation.
import {assetUrl} from './asset-url.mjs';
import {unpoTiming} from './unpo-finisher-view.mjs';
export const finisherSettings={
  text:['おまえのハートを','ぼじらせろ！！'], fitBanner:true, centerHold:.50, label:'ウンポクリスタル・フィニッシュ',
  characterImage:assetUrl('./assets/finisher-ibojitch.png'),
  backgroundEffect:'burst',
  outline:'#1b0d37',
  entryDirection:'left',exitDirection:'right',
  timeline:{dim:.79,character:.82,enter:.70,impact:unpoTiming.hit,settle:.94,exit:1.67,fade:1.99,end:unpoTiming.end},
  scale:1.10,shake:10,shakeSeconds:.10,dim:.66,hitstop:true,timeScale:0,duck:.66,soundLevel:1,
  sounds:{start:'finisherStart',impact:'finisherImpact',exit:'finisherExit'}
};
