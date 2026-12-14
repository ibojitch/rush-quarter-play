import {skyTiming} from './sky-missile.mjs';
// The GLB is already approximately 3x player height at existing world scale.
// Attack reach is center-to-center; clip boundaries are from boss asset markers.
export const bossAttacks={
  Punch:{shape:'sector',damage:40,windup:.60,active:.12,recovery:.80,range:3.20,angle:86,clip:[.5,.6,1.2]},
  SpinAttack:{shape:'circle',damage:30,windup:.80,active:.36,recovery:1.0,range:3.70,angle:360,clip:[14/30,1.10,1.5]},
  GroundSlam:{shape:'circle',damage:50,windup:1.0,active:.10,recovery:1.50,range:4.40,angle:360,clip:[28/30,28/30,1.8]},
  SkyMissile:{shape:'sky',pose:'Punch',damage:25,windup:.64,active:skyTiming.end,recovery:.72,range:1.7,minRange:7,castRange:15,cooldown:8.5,angle:360,clip:[.44,.60,1.2]},
  UnpoMissile:{shape:'landing',phase2Only:true,pose:'Punch',damage:26,windup:.65,active:.68,recovery:1.05,range:1.60,castRange:11,cooldown:7.5,angle:360,clip:[.44,.60,1.2]},
  Charge:{shape:'charge',damage:45,windup:.80,active:.525,recovery:1.20,range:4.25,angle:38,halfWidth:.88,speed:8.1,clip:[14/30,.90,1.2]}
};

export const bossSpec={
  label:'大型ボスロボット',spawnYaw:Math.PI,turnRate:6.5,radius:1.42, scale:1.0,
  maxHP:500,attack:40,defense:12,speedMultiplier:.5,knockbackTaken:0,invulnerable:0,
  noticeDistance:14,guardReduction:.8,guardAngle:114,guardSeconds:.65,guardCooldown:7.2,
  hitSeconds:.30,staggerSeconds:1.5,staggerDefenseMultiplier:.5,
  overheatEvery:4,overheatSeconds:2,overheatDefenseMultiplier:0,
  enrageThreshold:.50,enrageSeconds:2,defeatSeconds:2,
  phase2:{attackMultiplier:1.25,speedMultiplier:1.2,windupMultiplier:.8,recoveryMultiplier:.8},
  attackPatterns:bossAttacks,approachGap:2.65,rethink:.18
};
