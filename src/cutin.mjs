export const finisherDefaults = Object.freeze({
  text:'おまえのハートを\nぼじらせろ！', label:'BOJIGEN FINISHER',
  characterImage:null, backgroundImage:null, backgroundEffect:'burst',
  entryDirection:'left',exitDirection:'right',
  scale:1.10,shake:11,shakeSeconds:.10,dim:.64,duck:.68,hitstop:true,timeScale:0,
  timeline:Object.freeze({dim:.05,character:.15,enter:.20,impact:.35,settle:.45,exit:1.30,fade:1.60,end:1.70}),
  sounds:Object.freeze({start:'finisherStart',impact:'finisherImpact',exit:'finisherExit'})
});

const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const positive=(n,fallback)=>typeof n==='number'&&Number.isFinite(n)?Math.max(0,n):fallback;
const ratio=(t,a,b)=>t<b?clamp((t-a)/Math.max(.000001,b-a)):1;
const easeOut=t=>1-(1-t)**3;
const translate=(axis,offset)=>axis==='y'?'translate3d(0,'+offset+'dvh,0)':'translate3d('+offset+'dvw,0,0)';
const directions={left:['x',-1],right:['x',1],top:['y',-1],bottom:['y',1]};

export function cutinTimeline(options={}){
  const t={...finisherDefaults.timeline,...options.timeline};
  if(options.entryTime!=null)t.impact=positive(t.enter,.20)+positive(options.entryTime,.15);
  if(options.holdTime!=null)t.exit=positive(t.impact,.35)+positive(options.holdTime,.95);
  if(options.exitTime!=null)t.fade=positive(t.exit,1.30)+positive(options.exitTime,.30);
  t.dim=positive(t.dim,.05);t.character=positive(t.character,.15);
  let previous=0;
  for(const k of ['enter','impact','settle','exit','fade','end']){
    const explicitHold=k==='exit'&&options.centerHold>0;
    t[k]=explicitHold?previous+positive(options.centerHold,0):Math.max(previous,positive(t[k],finisherDefaults.timeline[k]));
    previous=t[k];
  }
  return t;
}

export function createCutin({parent=document.querySelector('#game'),onCue=()=>{},onDuck=()=>{}}={}){
  if(!parent)throw new Error('A cut-in requires an overlay parent.');
  const doc=parent.ownerDocument;
  const node=(tag,name)=>{const n=doc.createElement(tag);n.className='cutin__'+name;return n;};
  const overlay=doc.createElement('section');
  overlay.className='cutin';overlay.hidden=true;
  const dim=node('div','dim'),art=node('div','art'),rays=node('div','rays'),strike=node('div','strike');
  const portrait=node('img','portrait'),banner=node('div','banner'),label=node('span','label'),copy=node('div','copy');
  portrait.alt='';portrait.hidden=true;
  copy.setAttribute('role','status');copy.setAttribute('aria-live','polite');
  banner.append(label,copy);
  overlay.append(dim,art,rays,strike,portrait,banner);parent.append(overlay);
  const reduced=()=>Boolean(doc.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let current=null, lastPhase='idle';
  function phase(t,s){
    if(t<s.enter)return 'opening';
    if(t<s.impact)return 'entry';
    if(t<s.settle)return 'impact';
    if(t<s.exit)return 'hold';
    return 'exit';
  }
  function render(c){
    const {t,time,o}=c;
    const motion=reduced(),stage=phase(time,t),sceneIn=easeOut(ratio(time,t.dim,t.dim+.12)),sceneOut=1-ratio(time,t.fade,t.end);
    overlay.dataset.phase=stage;
    dim.style.opacity=sceneIn*sceneOut*clamp(positive(o.dim,.64));
    const characterIn=easeOut(ratio(time,t.character,t.character+.13));
    portrait.style.opacity=characterIn*sceneOut;
    portrait.style.transform=motion?'none':'translateX('+((1-characterIn)*-16)+'%) rotate(-7deg)';
    art.style.opacity=sceneIn*sceneOut*.47;
    const entering=ratio(time,t.enter,t.impact),exiting=ratio(time,t.exit,t.fade),age=Math.max(0,time-t.impact);
    const trap=positive(o.shakeSeconds,.10);
    const strength=time>=t.impact&&trap>0?Math.max(0,1-age/trap)**2:0;
    const kick=time>=t.impact?Math.max(0,1-age/.096)**2:0;
    rays.style.opacity=sceneIn*sceneOut*(.60+.32*kick);
    strike.style.opacity=motion?0:kick*.82;
    const shake=motion?0:positive(o.shake,11)*strength;
    const squeeze=motion?1:1+(positive(o.scale,1.10)-1)*kick;
    const [entryAxis,inSide]=directions[o.entryDirection]??directions.left;
    const [exitAxis,outSide]=directions[o.exitDirection]??directions.right;
    const from=translate(entryAxis,105*inSide*(1-easeOut(entering)));
    const to=translate(exitAxis,105*outSide*exiting**2.2);
    banner.style.opacity=time<t.enter?0:(motion?Math.min(1,entering*3):Math.min(1,entering*7))*(1-exiting**1.2);
    banner.style.transform=motion?'none':
      from+' '+to+' translate3d('+(shake*Math.sin(age*141))+'px,'+(shake*.36*Math.cos(age*167))+'px,0) scale('+squeeze+')';
  }
  function clear(finished){
    if(!current)return false;
    const c=current;current=null;
    lastPhase=finished?'complete':'cancelled';
    overlay.hidden=true;
    portrait.hidden=true;portrait.removeAttribute('src');
    art.style.backgroundImage='';
    onDuck(1);
    if(finished)c.done?.();
    return true;
  }
  function play(options={},onComplete){
    if(current)return false;
    const o={...finisherDefaults,...options,sounds:{...finisherDefaults.sounds,...options.sounds}};
    const t=cutinTimeline(options);
    const source=o.text??finisherDefaults.text;
    const lines=(Array.isArray(source)?source:String(source).split('\n')).filter(s=>String(s).trim());
    copy.replaceChildren(...lines.map((line,i)=>{
      const el=node('span',i===lines.length-1?'punch':'line');el.textContent=line;return el;
    }));
    label.hidden=!o.label;label.textContent=o.label??'';
    portrait.hidden=!o.characterImage;
    if(o.characterImage)portrait.src=o.characterImage;
    art.style.backgroundImage=o.backgroundImage?'url('+JSON.stringify(String(o.backgroundImage))+')':'';
    overlay.dataset.effect=o.backgroundEffect??'burst';
    overlay.dataset.fit=o.fitBanner?'wide':'default';
    for(const [prop,val] of Object.entries({'--ct-font':o.font,'--ct-size':o.fontSize,'--ct-color':o.color,
      '--ct-outline':o.outline,'--ct-stroke':o.outlineWidth,'--ct-shadow':o.shadow,'--ct-accent':o.accent})){
      if(val==null)overlay.style.removeProperty(prop);else overlay.style.setProperty(prop,String(val));
    }
    const slow=clamp(positive(o.timeScale,0));
    current={o,t,time:0,gameRate:o.hitstop===false?(options.timeScale==null?1:slow):slow,
      done:onComplete??o.onComplete,playedImpact:false,playedHold:false,playedExit:false};
    lastPhase='opening';overlay.hidden=false;render(current);
    onDuck(clamp(positive(o.duck,.68)));
    if(o.sounds.start)onCue(o.sounds.start);
    return true;
  }
  return {
    play, cancel(){return clear(false);},
    step(dt){
      const c=current;
      if(!c||!(dt>=0)||!Number.isFinite(dt))return;
      const next=Math.min(c.t.end,c.time+dt);
      // A slow frame may skip the entry, but must show a settled caption before timing the hold.
      c.time=c.o.centerHold>0&&c.time<c.t.settle&&next>=c.t.settle?c.t.settle:next;
      if(!c.playedImpact&&c.time+1e-8>=c.t.impact){
        c.playedImpact=true;if(c.o.sounds.impact)onCue(c.o.sounds.impact);
      }
      if(current!==c)return;
      if(!c.playedHold&&c.time+1e-8>=c.t.settle){
        c.playedHold=true;if(c.o.sounds.hold)onCue(c.o.sounds.hold);
      }
      if(current!==c)return;
      if(!c.playedExit&&c.time+1e-8>=c.t.exit){
        c.playedExit=true;if(c.o.sounds.exit)onCue(c.o.sounds.exit);
      }
      if(current!==c)return;
      if(c.time+1e-8>=c.t.end)clear(true);else render(c);
    },
    snapshot(){
      const c=current;
      return c?{active:true,time:c.time,phase:phase(c.time,c.t),timeScale:c.gameRate,
        impact:c.playedImpact,exit:c.playedExit,text:copy.textContent}
        :{active:false,time:0,phase:lastPhase,timeScale:1};
    },
    get timeScale(){return current?.gameRate??1;}
  };
}
