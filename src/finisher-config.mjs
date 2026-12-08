// Presentation-only configuration. Time is wall seconds, independent of simulation.
import {assetUrl} from './asset-url.mjs?v=cast-refresh-1';
import {unpoTiming} from './unpo-finisher-view.mjs?v=cast-refresh-1';
export const finisherSettings={
  text:['おまえのハートを','ぼじらせろ！！'], fitBanner:true, centerHold:.50, label:'ウンポクリスタル・フィニッシュ',
  characterImage:assetUrl('./assets/finisher-ibojitch.png'),
  backgroundEffect:'burst',
  outline:'#1b0d37',
  entryDirection:'left',exitDirection:'right',
  timeline:{dim:1.08,character:1.19,enter:unpoTiming.caption,impact:1.23,settle:1.34,exit:1.93,fade:2.24,end:unpoTiming.end},
  scale:1.10,shake:10,shakeSeconds:.10,dim:.66,hitstop:true,timeScale:0,duck:.66,soundLevel:1,
  sounds:{start:'finisherStart',impact:null,exit:'finisherExit'}
};
