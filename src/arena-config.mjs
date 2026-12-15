import {settings as phase3} from './config.mjs';
import {scenarioSettings} from './scenarios.mjs';
import {robotTypes} from './robot-config.mjs?v=district-victory-20261216';
export {robotTypes};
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
