// Coordinates: y up, +z toward the far end, GLB front +z. Units are game-world units.
export const settings = {
  loop: {step: 1/120, maxDelta: .10},
  world: {
    bounds:{minX:-12,maxX:12,minZ:-5,maxZ:35}, grid:1.5,
    start:{player:{x:0,z:0}, buddy:{x:-1.78,z:-.68}},
    obstacles:[
      {x:2.8,z:5.8,w:2.0,d:2.1,h:1.30,kind:'stone'},
      {x:-2.7,z:8.1,w:2.3,d:2.15,h:1.03,kind:'fern'},
      {x:.1,z:12.2,w:2.9,d:1.65,h:1.38,kind:'stone'},
      {x:-5.6,z:15.8,w:2.4,d:2.8,h:1.03,kind:'fern'},
      {x:4.9,z:17.2,w:3.1,d:2.05,h:1.25,kind:'stone'},
      {x:-2.1,z:21.8,w:1.8,d:2.25,h:1.12,kind:'fern'},
      {x:1.9,z:26.1,w:3.1,d:2.6,h:1.40,kind:'stone'},
      {x:-5.4,z:28.5,w:2.0,d:1.8,h:1.20,kind:'stone'}
    ]
  },
  player:{speed:2.65,radius:.54,turnRate:11,spawnYaw:0},
  buddy:{speed:3.15,radius:.52,turnRate:9,spawnYaw:0,startDistance:2.34,stopDistance:1.67,
    slowBand:.86,minFollowSpeed:.45,avoidPadding:.17,waypointReached:.15,stuckSeconds:.52,rerouteSeconds:.54},
  camera:{yawDegrees:19,elevationDegrees:48,distance:15.5,targetY:.55,lead:1.72,
    viewHeight:10.85,minWidth:6.9,followRate:5.7,near:.1,far:85},
  input:{radiusPx:46,deadZone:.105},
  animation:{walkThreshold:.075,fadeSeconds:.15,walkReferenceSpeed:1.85,minWalkRate:.53,maxWalkRate:1.85},
  render:{modelScale:.78,pixelRatioCap:1.75,clearColor:0x162e38,shadowRadius:.56},
  debug:{refreshSeconds:.14},
  assets:{player:'./assets/ibojitch_chibi.glb',buddy:'./assets/kirejitch.glb'}
};
