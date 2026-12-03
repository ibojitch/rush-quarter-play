import {settings as base} from './base-config.mjs';
export const settings={
 ...base,
 battle:{
   player:{maxHP:100,attack:20,defense:0,guardReduction:.80,guardAngle:120,perfectWindow:.20,guardRearm:.28,
     hitSeconds:.16,staggerSeconds:.14,invulnerable:.50,attackLength:1.0,strikeStart:.44,strikeEnd:.54,range:2.17,attackAngle:108},
   enemy:{x:.1,z:4.28,spawnYaw:Math.PI,radius:.59,turnRate:11,speed:1.72,maxHP:100,attack:20,defense:0,guardReduction:0,
     noticeDistance:4.0,alertSeconds:.25,approachStop:1.72,range:2.05,attackAngle:96,
     telegraphSeconds:.80,activeSeconds:.20,recoverSeconds:1.0,hitSeconds:.22,staggerSeconds:1.50,invulnerable:0},
   buddy:{sideDistance:2.15,backDistance:.82,switchSeconds:.35,arrive:.16},
   view:{feedbackSeconds:.72,fadeSeconds:.58,guardRaiseSeconds:.26}
 }
};

export const phase3={
  dash:{seconds:.50,speedMultiplier:2.5,attackMultiplier:1.5,baldDefenseMultiplier:.50,regrowthSeconds:3,
        normalDefense:6,dashAttackLength:.62,dashStrikeStart:.18,dashStrikeEnd:.28,contactSlop:.003},
  beam:{seconds:1,dps:16,range:21.7,radius:.20},
  crates:[
    {id:'box8',x:-3.2,z:4.55,w:1.15,d:1.05,h:1.42,maxHP:8},
    {id:'box16',x:-5,z:7.25,w:1.28,d:1.18,h:1.49,maxHP:16},
    {id:'box32',x:4.65,z:9.4,w:1.48,d:1.27,h:1.55,maxHP:32}
  ]
};
settings.battle.player.defense=phase3.dash.normalDefense;
settings.special=phase3;

export function trainingSettings(base){
  const cfg=structuredClone(base);
  cfg.world.start={player:{x:-7.8,z:1.25},buddy:{x:-7.8,z:2.8}};
  Object.assign(cfg.battle.enemy,{x:-7.8,z:10.0});
  cfg.special.crates[0].x=-7.8;
  cfg.special.practiceTargets=[{id:'beam-dummy',x:-7.8,z:7.1,radius:.48,maxHP:100}];
  return cfg;
}

