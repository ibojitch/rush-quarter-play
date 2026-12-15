const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.NOARUSH_CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage']});
  try {
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.goto((process.argv[2]||'http://127.0.0.1:8879/')+'?qa');
    await page.waitForFunction(()=>window.__rushQA);
    const qa=(n,...a)=>page.evaluate(([n,a])=>window.__rushQA[n](...a),[n,a]);
    await page.locator('#start-game').click();
    await qa('place',{player:{x:0,z:5.4,yaw:0}});
    let s=await qa('advance',.017);assert.equal(s.stage.mode,'fight');
    await qa('place',{player:{x:0,z:8.6,yaw:0},buddy:{x:-1.8,z:7.0},enemy:{x:0,z:10.4,yaw:Math.PI}});
    await page.keyboard.press('j');
    s=await qa('advance',.10);
    assert.equal(s.player.motion,'Attack');assert.equal(s.player.attackLength,.70);
    s=await qa('advance',.43);
    assert.ok(s.events.some(e=>e.type==='knockback'&&e.kind==='standingMelee'));
    assert.ok(s.events.some(e=>e.type==='knockback'&&e.kind==='standingRecoil'));assert.ok(s.player.z<8.59);
    s=await qa('advance',.19);
    assert.notEqual(s.player.motion,'Attack');
    await page.keyboard.down('j');
    await page.waitForTimeout(540);
    await page.keyboard.up('j');
    s=await qa('advance',.10);
    assert.equal(s.player.motion,'Spin');assert.equal(s.player.attackLength,.76);
    assert.deepEqual(errors,[]);
    console.log('PASS: normal keyboard attack renders faster, with bilateral light recoil');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
