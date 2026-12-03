// Presentation-only configuration. Time is wall seconds, independent of simulation.
import {assetUrl} from './asset-url.mjs';
export const finisherSettings={
  text:['おまえのハートを','ぼじらせろ！'],
  characterImage:assetUrl('./assets/finisher-ibojitch.png'),
  backgroundEffect:'burst',
  outline:'#1b0d37',
  entryDirection:'left',exitDirection:'right',
  timeline:{dim:.05,character:.15,enter:.20,impact:.35,settle:.45,exit:1.30,fade:1.60,end:1.70},
  scale:1.10,shake:10,shakeSeconds:.10,dim:.66,hitstop:true,timeScale:0,duck:.66,soundLevel:1,
  sounds:{start:'finisherStart',impact:'finisherImpact',exit:'finisherExit'}
};
