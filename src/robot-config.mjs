const common={spawnYaw:Math.PI,turnRate:11,noticeDistance:9,weaponReach:.69,attackAngle:96,
  rethink:.18,activeSeconds:.22,hitSeconds:.22,staggerSeconds:1.5,invulnerable:0,guardReduction:0,strafeSeconds:0};

// Keep each ordinary enemy's training baseline, campaign overrides, and healing drop together.
const definitions={
  standard:{
    base:{...common,label:'量産型',knockbackTaken:1,maxHP:60,attack:20,defense:3,speedMultiplier:.8,telegraphSeconds:.60,recoverSeconds:.80,scale:1,radius:.59,color:0x9aa5b4},
    campaign:{attack:14,telegraphSeconds:.82,recoverSeconds:1.10},
    drop:{kind:'small',chance:.20}
  },
  scout:{
    base:{...common,label:'高速型',knockbackTaken:1.25,maxHP:40,attack:15,defense:0,speedMultiplier:1.3,telegraphSeconds:.35,recoverSeconds:.50,scale:.8,radius:.48,color:0xef5256,
      weaponReach:.59,strafeSeconds:1.30,noticeDistance:10.5},
    campaign:{attack:11,telegraphSeconds:.60,recoverSeconds:.82},
    drop:{kind:'small',chance:.20}
  },
  heavy:{
    base:{...common,label:'重装型',knockbackTaken:.40,maxHP:120,attack:35,defense:10,speedMultiplier:.5,telegraphSeconds:1.0,recoverSeconds:1.50,scale:1.3,radius:.77,color:0x477fea,
      weaponReach:.85,guardReduction:.8,guardAngle:120,guardSeconds:.74,guardCooldown:3.1},
    campaign:{attack:25,telegraphSeconds:1.20,recoverSeconds:1.80},
    drop:{kind:'large',chance:.50}
  },
};

const project=key=>Object.fromEntries(Object.entries(definitions).map(([type,entry])=>[type,{...entry[key]}]));
export const robotTypes=project('base');
export const robotDrops=project('drop');

export function tuneCampaignRobots(robotTypes){
  for(const [type,{campaign}] of Object.entries(definitions))Object.assign(robotTypes[type],campaign);
}
