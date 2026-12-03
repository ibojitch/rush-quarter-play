export const scenarios={
  standard:{label:'基本戦闘',roster:[[0,4.35,'standard']]},
  scout:{label:'高速戦闘',roster:[[0,4.35,'scout']]},
  heavy:{label:'重装戦闘',roster:[[0,4.35,'heavy']]},
  group:{label:'集団戦闘',roster:[[0,4.45,'standard'],[-3.9,2.95,'scout'],[3.9,2.95,'scout'],
    [-2.15,5.7,'standard'],[1.02,7.0,'standard'],[-.62,7.55,'heavy']]},
  stress:{label:'高負荷・20体',roster:Array.from({length:20},(_,i)=>[
    (i===16?-8:[-10,-7,-.65,6.65,10][i%5]), [4.1,7.2,10.3,14.4][Math.floor(i/5)],
    ['standard','scout','standard','heavy','scout'][i%5]])},
  finisher:{label:'フィニッシュ練習',roster:[[0,1.84,'heavy']]},
  beam:{label:'キレビーム練習',roster:[[-7.8,10,'standard']]}
};
export function scenarioSettings(base,name){
  const mode=scenarios[name]??scenarios.group;
  const cfg=structuredClone(base);
  cfg.scenario=name in scenarios?name:'group';
  cfg.enemies=mode.roster.map(([x,z,type],i)=>({x,z,type,id:type+'-'+(i+1),order:i}));
  if(cfg.scenario==='finisher')Object.assign(cfg.enemies[0],{startHP:9,openingRecovery:1.8});
  if(cfg.scenario==='beam'){
    cfg.world.start={player:{x:-7.8,z:1.25},buddy:{x:-7.8,z:2.8}};
    cfg.special.crates[0].x=-7.8;
    cfg.special.practiceTargets=[{id:'beam-dummy',x:-7.8,z:7.1,radius:.48,maxHP:100}];
  }
  return cfg;
}
