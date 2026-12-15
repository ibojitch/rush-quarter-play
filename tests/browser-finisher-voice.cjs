const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const root=process.argv[2]||'http://127.0.0.1:8877/';
const qa=(p,name,...args)=>p.evaluate(([n,a])=>window.__rushQA[n](...a),[name,args]);
const voiceHistory=s=>s.sound.history.filter(x=>x.name==='dounkosFinisherVoice');
async function check(browser,drill,soundOn){
  const p=await browser.newPage({viewport:{width:1280,height:720}});
  try{
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await p.goto(root+'?qa&drill='+drill);
    await p.waitForFunction(()=>window.__rushQA);
    if(soundOn)await p.locator('#sound-master').click();
    await p.locator('#start-game').click();
    if(soundOn)await p.waitForFunction(()=>window.__rushQA.report().sound.decoded>=13);
    if(drill==='boss')await qa(p,'place',{player:{x:0,z:85}});
    let s=await qa(p,'advance',drill==='boss'?3.1:1.5);
    assert.equal(s.stage.mode,'fight');
    assert.equal(s.sound.muted,!soundOn);
    assert.equal(voiceHistory(s).length,0);
    await qa(p,'boss','hp',0);
    s=await qa(p,'advance',.33);
    assert.equal(s.stage.mode,'finisher');
    assert.equal(voiceHistory(s).length,0);
    s=await qa(p,'advance',.25);
    assert.equal(s.cutin.phase,'hold');
    assert.equal(voiceHistory(s).length,Number(soundOn));
    if(soundOn)assert.ok(voiceHistory(s)[0].sample&&voiceHistory(s)[0].duration>1.5);
    s=await qa(p,'advance',8);
    assert.equal(s.stage.mode,'clear');
    assert.equal(voiceHistory(s).length,Number(soundOn));
    const boom=s.sound.history.filter(x=>x.name==='bossFinal');
    const fanfare=s.sound.history.filter(x=>x.name==='bossFanfare');
    assert.equal(boom.length,Number(soundOn));
    assert.equal(fanfare.length,Number(soundOn));
    assert.equal(s.sound.history.filter(x=>x.name==='win').length,0);
    if(soundOn)assert.ok(Math.abs(fanfare[0].started-boom[0].started-2)<1e-8);
    assert.deepEqual(errors,[]);
    console.log('PASS',drill,'sound',soundOn?'ON':'OFF');
  }finally{await p.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.NOARUSH_CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage']});
  try{
    for(const [drill,on] of [['boss',true],['boss',false],['dounkos',true]])await check(browser,drill,on);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
