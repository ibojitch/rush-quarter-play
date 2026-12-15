const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const root=process.argv[2]||'http://127.0.0.1:8878/';
const qa=(page,name,...args)=>page.evaluate(([n,a])=>window.__rushQA[n](...a),[name,args]);
async function check(browser,drill){
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  try{
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    const url=new URL(root);url.searchParams.set('qa','1');if(drill)url.searchParams.set('drill',drill);
    await page.goto(url.href);
    await page.waitForFunction(()=>window.__rushQA);
    await page.locator('#start-game').click();
    if(drill){
      await qa(page,'place',{player:{x:0,z:85}});
      await qa(page,'advance',3.1);
      await qa(page,'place',{player:{x:0,z:81,hp:10},buddy:{x:0,z:83}});
      assert.equal(await qa(page,'boss','Charge'),true);
    }else{
      await qa(page,'place',{player:{x:0,z:5.4}});
      await qa(page,'advance',.017);
      await qa(page,'place',{player:{x:0,z:8.6,hp:10},buddy:{x:0,z:7},enemy:{x:0,z:11.2}});
    }
    const hit=await qa(page,'advance',.10);
    assert.equal(hit.stage.mode,'fight');
    const first=hit.events.find(e=>e.type==='beam-hit');assert.ok(first);
    if(drill){
      assert.equal(hit.bossView.clip,'Charge');
      assert.ok(Number.isFinite(hit.stage.boss.beamFlinchAt));
      assert.equal(hit.events.filter(e=>e.kind==='beam'&&e.type==='knockback').length,0);
      const later=await qa(page,'advance',1.25);
      assert.ok(later.events.some(e=>e.type==='boss-impact'&&e.attack==='Charge'));
    }else{
      const later=await qa(page,'advance',.75);
      const knock=later.events.filter(e=>e.type==='knockback'&&e.kind==='beam'&&e.actorId===first.actorId);
      assert.equal(knock.length,1);assert.ok(knock[0].distance<=.108);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',drill||'regular enemy','beam impact');
  }finally{await page.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.NOARUSH_CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage']});
  try{await check(browser);await check(browser,'boss');}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
