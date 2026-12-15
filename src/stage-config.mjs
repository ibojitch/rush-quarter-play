import {planIndustrialLayout} from './industrial-layout.mjs';
import {arenaSettings} from './arena-config.mjs?v=beam-impact-20261215';
import {bossSpec} from './boss-config.mjs?v=boss-flight-20261215';
import {healingSettings} from './healing-config.mjs?v=unpo-boss-1';

import {dounkosRoom,labVats,labZones,makeDounkosSpec} from './dounkos-combat.mjs?v=boss-flight-20261215';

export const campaign={
  stage2:{title:'魔導研究所',entry:95.9,bounds:dounkosRoom,zones:labZones,introSeconds:1.35,bossMusicAt:.55},
  title:'第1ステージ：黒鉄の門',
  bounds:{minX:-12,maxX:12,minZ:-5,maxZ:86.5},
  introSeconds:3, bossMusicAt:1.70, defeatSeconds:2.30, retreatBuffer:3.25,
  zones:[
    {id:'area1',label:'AREA 1',subtitle:'前哨地',enter:5,exit:16.5,kind:'wave',
      roster:[['standard',-3.10,10.2],['standard',.05,11.6],['standard',3.15,10.5]]},
    {id:'area2',label:'AREA 2',subtitle:'交差通路',enter:21,exit:34.5,kind:'wave',
      roster:[['standard',-3.5,26.4],['standard',.3,27.4],['standard',3.5,27],
        ['scout',-6.3,25.9],['scout',6.2,26.3]]},
    {id:'area3',label:'AREA 3',subtitle:'重装防衛線',enter:39,exit:53.5,kind:'wave',
      roster:[['standard',-3.3,45.3],['standard',.2,46.7],['standard',3.3,45.4],
        ['scout',-6.7,44.1],['scout',6.6,44.1],['heavy',0,49.3]]},
    {id:'rest',label:'REST AREA',subtitle:'ボジステーション',enter:57.5,kind:'rest'},
    {id:'boss',label:'BOSS AREA',subtitle:'黒鉄重装機モノリス',enter:65,exit:86.5,kind:'boss',
      roster:[['boss',0,74.6]]}
  ]
};
export function campaignSettings(spec=campaign){
  const cfg=structuredClone(arenaSettings);
  cfg.scenario='travel';cfg.enemies=[];cfg.robotTypes.boss=structuredClone(bossSpec);
  cfg.battle.player.attack*=2;
  // Keep the hit window aligned with the shortened standing attack clip.
  const normalAttackScale=.70;
  for(const key of ['attackLength','strikeStart','strikeEnd'])cfg.battle.player[key]*=normalAttackScale;
  Object.assign(cfg.knockback,{standingMelee:.80,standingRecoil:.32,bossStandingMelee:.20});
  cfg.battle.player.spin={chargeSeconds:.50,length:.76,strikeStart:.34,strikeEnd:.41,range:2.52,powerMultiplier:.80};
  // Tune the campaign without changing the shared robot/boss training baseline.
  Object.assign(cfg.battle.player,{perfectWindow:.28,invulnerable:.80});
  Object.assign(cfg.group,{maxRobotAttackers:1,robotAttackBreather:.36});
  const robotTuning={
    standard:{attack:14,telegraphSeconds:.82,recoverSeconds:1.10},
    scout:{attack:11,telegraphSeconds:.60,recoverSeconds:.82},
    heavy:{attack:25,telegraphSeconds:1.20,recoverSeconds:1.80}
  };
  for(const [type,tuning] of Object.entries(robotTuning))Object.assign(cfg.robotTypes[type],tuning);
  const boss=cfg.robotTypes.boss;
  Object.assign(boss,{maxHP:400,guardCooldown:9,overheatEvery:3,overheatSeconds:2.6});
  Object.assign(boss.phase2,{attackMultiplier:1.12,windupMultiplier:.95,recoveryMultiplier:.95});
  const bossTuning={
    Punch:{damage:29,windup:.90,recovery:1.25},
    SpinAttack:{damage:22,windup:1.10,recovery:1.40},
    GroundSlam:{damage:36,windup:1.35,recovery:1.85},
    Charge:{damage:32,windup:1.10,recovery:1.60}
  };
  for(const [name,tuning] of Object.entries(bossTuning))Object.assign(boss.attackPatterns[name],tuning);

  cfg.special.rescueBeam={triggerRatio:.20,rearmRatio:.50};
  Object.assign(cfg.special.dash,{baldDefenseMultiplier:.80,regrowthSeconds:.50});
  cfg.healing=structuredClone(healingSettings);
  cfg.assets.boss='./assets/boss_robot.glb';
  cfg.assets.dounkos='./assets/dounkos-rigged.glb';
  cfg.bossVariants={dounkos:makeDounkosSpec(boss)};
  cfg.world.bounds={...spec.bounds};
  cfg.world.industrialEnd=planIndustrialLayout(spec).end;
  cfg.world.obstacles=[
    ...labVats.map(([x,z])=>({x,z,w:1.76,d:1.76,h:1.8,districtProp:'lab-vat'})),
    {x:-5.8,z:13.7,districtProp:'firmware',w:2.7,d:1.8,h:1.15,kind:'fern'},
    {x:5.8,z:12.6,districtProp:'cargo',w:2.3,d:2,h:1.30,kind:'stone'},
    {x:0,z:18.6,districtProp:'barrier',w:3.2,d:1.35,h:1,kind:'stone'},
    {x:-2.4,z:24.0,districtProp:'firmware',w:1.65,d:1.4,h:.9,kind:'stone'},
    {x:7.6,z:30.3,districtProp:'cargo',w:2.7,d:1.85,h:1.3,kind:'stone'},
    {x:-6.4,z:47.0,districtProp:'firmware',w:2.3,d:1.45,h:1.0,kind:'fern'},
    {x:6.1,z:49.8,districtProp:'cargo',w:2.7,d:2,h:1.3,kind:'stone'},
    {x:-7.65,z:73.35,w:2.05,d:2.55,h:1.40,kind:'stone',visual:'foundry-cargo'},
    {x:7.5,z:78.0,w:2.2,d:2.4,h:1.40,kind:'stone',visual:'foundry-cargo'}
  ];
  // Keep gates free. Boss crates give an optional beam cover/break decision.
  cfg.special.crates=[
    ...cfg.healing.containers,
    {id:'stage-boss-box32',x:4.35,z:72.55,w:1.48,d:1.27,h:1.55,maxHP:32}
  ];
  return cfg;
}
