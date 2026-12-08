export const healingSettings={
  items:{
    small:{label:'ボジポーション（小）',hp:15},
    large:{label:'ボジポーション（大）',hp:30},
    capsule:{label:'回復カプセル',hp:25}
  },
  drops:{
    standard:{kind:'small',chance:.20},
    scout:{kind:'small',chance:.20},
    heavy:{kind:'large',chance:.50}
  },
  missileDrop:{kind:'small',chance:1/8},
  rescueThreshold:.30,
  rescueMultiplier:2,
  // Added to the player's body radius. Does not create a solid collider.
  pickupRadius:.34,
  containers:[
    {id:'stage-box8',x:4.65,z:14.6,w:1.15,d:1.05,h:1.42,maxHP:8,healItem:'capsule'},
    {id:'stage-box16',x:-4.2,z:30.9,w:1.28,d:1.18,h:1.49,maxHP:16,healItem:'capsule'}
  ],
  station:{x:0,z:59.4}
};
