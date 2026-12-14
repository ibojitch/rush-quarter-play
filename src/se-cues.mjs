export const cues={
  miss:{file:'swing.ogg',level:.20,pitch:1.15,priority:1,gap:.09},
  hit:{file:'hit.ogg',level:.31,pitch:1,priority:2,gap:.055},
  dashHit:{file:'dash-hit.ogg',level:.47,pitch:.91,priority:4,gap:.08},
  hurt:{file:'hurt.ogg',level:.40,pitch:.92,priority:5,gap:.09},
  guard:{file:'guard.ogg',level:.32,pitch:.93,priority:4,gap:.08},
  just:{synth:true,level:.52,pitch:1,priority:8,gap:.12},
  dash:{file:'dash.ogg',level:.36,pitch:1.19,priority:4,gap:.10},
  warts:{file:'warts.ogg',level:.32,pitch:1.14,priority:4,gap:.12},
  beam:{file:'beam-start.ogg',level:.39,pitch:1,priority:6,gap:.14},
  finisherStart:{synth:true,level:.43,pitch:1,priority:8,gap:.10},
  finisherImpact:{synth:true,level:.58,pitch:1,priority:9,gap:.10},
  finisherExit:{synth:true,level:.38,pitch:1,priority:8,gap:.10},
  dounkosFinisherVoice:{asset:'./assets/dounkos-finisher-voice.mp3',full:true,sampleOnly:true,level:.88,pitch:1,priority:10,gap:.18},
  chargeReady:{synth:true,level:.37,pitch:1,priority:6,gap:.11},
  superDash:{synth:true,level:.49,pitch:1,priority:6,gap:.10},
  superHit:{synth:true,level:.54,pitch:1,priority:7,gap:.085},
  superBeam:{synth:true,level:.55,pitch:1,priority:7,gap:.14},
  superBeamLoop:{synth:true,level:.31,pitch:1,priority:8,gap:0},
  beamLoop:{synth:true,level:.22,pitch:1,priority:7,gap:0},
  box:{file:'box.ogg',level:.33,pitch:1,priority:3,gap:.075},
  robot:{file:'robot.ogg',level:.39,pitch:.94,priority:4,gap:.10},
  bossAlert:{synth:true,level:.40,pitch:1,priority:7,gap:.15},
  bossBoot:{synth:true,level:.44,pitch:1,priority:7,gap:.15},
  bossPhase:{synth:true,level:.45,pitch:1,priority:8,gap:.18},
  bossBurst:{synth:true,level:.36,pitch:1,priority:6,gap:.09},
  bossFinal:{asset:'./assets/boss_explosion.wav',full:true,level:.65,pitch:1,priority:11,gap:.15},
  bossFanfare:{asset:'./assets/いーぼーじー！.mp3',full:true,fallback:'win',level:.75,pitch:1,priority:11,gap:.15},
  heal:{synth:true,level:.43,pitch:1,priority:7,gap:.10},
  win:{synth:true,level:.55,pitch:1,priority:10,gap:.3},
  lose:{synth:true,level:.47,pitch:1,priority:10,gap:.3}
};
export function cueFor(e){
  switch(e.type){
    case 'swing':return (e.who==='player'||e.who==='buddy')&&!e.hit?'miss':null;
    case 'box-hit':return e.amount>0?(e.dashVariant==='super'?'superHit':e.dashBoost||e.dashVariant==='normal'?'dashHit':'hit'):null;
    case 'hit':return e.amount>0?(e.target==='player'?'hurt':e.dashVariant==='super'?'superHit':e.dashBoost||e.dashVariant==='normal'?'dashHit':'hit'):null;
    case 'guard':return 'guard';
    case 'charge-ready':return 'chargeReady';
    case 'dash':return e.variant==='super'?'superDash':'dash';
    case 'beam':return e.variant==='super'?'superBeam':'beam';
    case 'just': case 'warts':return e.type;
    case 'heal':return 'heal';
    case 'boss-launch':return ['UnpoMissile','SkyMissile'].includes(e.attack)?'superDash':null;
    case 'dounkos-burst':return 'bossBurst';
    case 'boss-impact':return ['UnpoMissile','SkyMissile'].includes(e.attack)?'bossBurst':null;
    case 'box-break':return 'box';
    case 'robot-down':return 'robot';
    case 'victory':return String(e.actorId??'').startsWith('boss')?null:'win';
    case 'defeat':return 'lose';
    default:return null; // In particular: no beam-hit/continuous damage sounds.
  }
}
const tones={
  heal:[[0,.11,659.25],[.055,.14,880],[.11,.19,1318.51]],
  bossAlert:[[0,.14,233.08],[.17,.17,311.13],[.33,.20,233.08]],
  bossBoot:[[0,.14,130.81],[.11,.20,196],[.23,.28,261.63]],
  bossPhase:[[0,.14,146.83],[.12,.18,220],[.25,.32,293.66]],
  chargeReady:[[0,.105,739.99],[.05,.125,987.77],[.10,.205,1479.98]],
  just:[[0,.13,880],[.064,.18,1320],[.126,.31,1760]],
  win:[[0,.19,523.25],[.11,.19,659.25],[.22,.22,783.99],[.36,.38,1046.5]],
  lose:[[0,.22,392],[.14,.26,311.13],[.32,.39,196]],
  warts:[[0,.10,650],[.086,.16,1040]]
};
export function makeSynthetic(ctx,key){
  const rate=ctx.sampleRate, oscill=(p)=>Math.sin(2*Math.PI*p);
  const notes=tones[key], superLoop=key==='superBeamLoop', loop=key==='beamLoop'||superLoop;
  const special={finisherStart:.28,finisherImpact:.31,finisherExit:.25,superDash:.29,superHit:.24,superBeam:.36,bossBurst:.22,bossFinal:.43}[key];
  const length=loop?.5:notes?Math.max(...notes.map(([a,b])=>a+b)):special??.16;
  const b=ctx.createBuffer(1,Math.ceil(length*rate),rate),s=b.getChannelData(0);
  let random=12345,low=0;
  for(let i=0;i<s.length;i++){
    const t=i/rate;
    if(loop){
      // All periodic components complete integer cycles per 0.5 second.
      if(superLoop){s[i]=(.47*oscill(94*t)+.21*oscill(188*t)+.18*oscill(374*t)+.11*oscill(742*t))*(.81+.15*oscill(28*t));continue;}
      s[i]=(.48*oscill(116*t)+.21*oscill(232*t)+.11*oscill(468*t))*(.72+.23*oscill(24*t))+.08*oscill(694*t);
    }else if(notes){
      let y=0;
      for(const [start,span,hz] of notes){
        const d=t-start;
        if(d>=0&&d<span)y+=(oscill(hz*d)+.27*oscill(2*hz*d))*Math.min(1,d/.005)*Math.exp(-4*d/span)*(1-d/span);
      }
      s[i]=.53*y;
    }else{
      random=(Math.imul(random,1664525)+1013904223)>>>0;
      const white=random/2147483648-1;low+=.22*(white-low);
      if(key==='superDash'||key==='superHit'||key==='superBeam'){
        const fade=(1-t/length),attack=Math.min(1,t/(key==='superHit'?.006:.018));
        const lowBoom=oscill(112*t-95*t*t);
        const wave=key==='superHit'?.59*lowBoom+.20*white+.14*oscill(595*t):
          key==='superDash'?.38*lowBoom+.32*(white-low)+.22*oscill(228*t+920*t*t):
          .28*lowBoom+.39*oscill(375*t+1540*t*t)+.19*oscill(790*t+1990*t*t)+.05*white;
        s[i]=attack*wave*Math.pow(fade,key==='superHit'?3.2:1.37);
        continue;
      }
      if(key==='bossBurst'||key==='bossFinal'){
        const decay=Math.pow(1-t/length,key==='bossFinal'?2.5:3);
        const bass=oscill((key==='bossFinal'?62:110)*t-35*t*t);
        s[i]=Math.min(1,t/.009)*decay*(.53*bass+.26*white+.17*low);
        continue;
      }
      if(special){
        const attack=Math.min(1,t/(key==='finisherImpact'?.004:.018)), fade=1-t/length;
        s[i]=attack*(key==='finisherStart'?
          (.46*oscill(100*t+390*t*t)+.18*oscill(255*t+490*t*t)+.18*low)*fade:
          key==='finisherImpact'?(.61*oscill(88*t-75*t*t)+.19*white+.16*oscill(680*t))*Math.pow(fade,3.2):
          (.54*(white-low)+.26*oscill(570*t-725*t*t))*Math.sin(Math.PI*t/length)*fade);
        continue;
      }
      const airy=key==='miss'||key==='dash'||key==='beam', metallic=key==='guard'||key==='robot', punch=key==='dashHit'||key==='hurt';
      const mode=metallic?450:punch?105:185;
      const wave=airy?.57*(white-low)+.28*oscill((470+(key==='beam'?960:680)*t)*t):
        .54*low+.35*oscill(mode*t-150*t*t)+(metallic?.20*oscill(1129*t):0);
      s[i]=wave*Math.min(1,t/.008)*Math.pow(1-t/length,2.6);
    }
  }
  return b;
}
