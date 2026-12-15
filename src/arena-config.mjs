import {settings as phase3} from './config.mjs';
import {scenarioSettings} from './scenarios.mjs';
const common={spawnYaw:Math.PI,turnRate:11,noticeDistance:9,weaponReach:.69,attackAngle:96,
  rethink:.18,activeSeconds:.22,hitSeconds:.22,staggerSeconds:1.5,invulnerable:0,guardReduction:0,strafeSeconds:0};
export const robotTypes={
  standard:{...common,label:'量産型',knockbackTaken:1,maxHP:60,attack:20,defense:3,speedMultiplier:.8,telegraphSeconds:.60,recoverSeconds:.80,scale:1,radius:.59,color:0x9aa5b4},
  scout:{...common,label:'高速型',knockbackTaken:1.25,maxHP:40,attack:15,defense:0,speedMultiplier:1.3,telegraphSeconds:.35,recoverSeconds:.50,scale:.8,radius:.48,color:0xef5256,
    weaponReach:.59,strafeSeconds:1.30,noticeDistance:10.5},
  heavy:{...common,label:'重装型',knockbackTaken:.40,maxHP:120,attack:35,defense:10,speedMultiplier:.5,telegraphSeconds:1.0,recoverSeconds:1.50,scale:1.3,radius:.77,color:0x477fea,
    weaponReach:.85,guardReduction:.8,guardAngle:120,guardSeconds:.74,guardCooldown:3.1}
};
export const arenaSettings={
  ...phase3,
  special:{...phase3.special,dash:{...phase3.special.dash,regrowthSeconds:1,chargeSeconds:.8,superAttackMultiplier:2.5},beam:{...phase3.special.beam,superDps:32}},
  knockback:{diameterFraction:.25,seconds:.15,normal:1,dash:2.5,superDash:4,buddy:.67,enemy:1,just:1.5,guard:.25,beam:.30},
  assets:{...phase3.assets,robot:'./assets/noa_biped.glb'}, robotTypes,
  group:{thinkJitter:.087,laneAhead:.7,scoutFront:1.10,scoutRadius:3.4,routeSeconds:.50,blockedSeconds:.20,avoidSeconds:.88,
    buddyAttack:{attackBase:phase3.battle.player.attack,attackRatio:2/3,intervalMin:2,intervalMax:4,range:1.72,attackAngle:102,length:.90,strikeAt:.40,returnDistance:2.45},
    buddyYieldRange:2.1,buddyFallBack:.54,buddySide:1.64,buddyPassTime:.30}
};
export const settingsFor=(name)=>scenarioSettings(arenaSettings,name);
