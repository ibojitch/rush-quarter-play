const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const root=process.argv[2]||pathToFileURL(resolve('offline.html')).href;
const qa=(p,name,...args)=>p.evaluate(([n,a])=>window.__rushQA[n](...a),[name,args]);
async function play(browser,drill,mobile){
 const p=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1280,height:720},hasTouch:mobile,isMobile:mobile});
 const failures=[];p.on('pageerror',e=>failures.push(e.message));p.on('console',m=>{if(m.type()==='error')failures.push(m.text());});
 await p.goto(root+'?qa&drill='+drill);
 await p.waitForFunction(()=>document.documentElement.dataset.game,{timeout:25000});
 assert.ok(await p.evaluate(()=>Boolean(window.__rushQA)),await p.locator('#startup').innerText());
 await p.locator('#start-game').click();
 return {p,failures};
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.NOARUSH_CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage']});
 try{
  const {p,failures}=await play(browser,'dounkos',false);
  await qa(p,'place',{enemy:{x:-6,z:121},player:{x:6,z:129}});
  await qa(p,'advance',1.50);
  assert.equal((await qa(p,'report')).stage.mode,'fight');
  await qa(p,'place',{enemy:{x:-6,z:121},player:{x:1,z:121}});
  const cast=await qa(p,'boss','Cast');
  assert.ok(cast,JSON.stringify((await qa(p,'report')).stage.boss));
  await qa(p,'place',{player:{x:1,z:126}});
  let report=await qa(p,'advance',1);
  assert.equal(report.bossView.projectiles.length,1);
  assert.ok(report.triangles>0);
  if(process.env.UNPO_SCREEN)await p.screenshot({path:process.env.UNPO_SCREEN});
  report=await qa(p,'advance',.84);
  assert.equal(report.bossView.projectiles.length,0);
  assert.equal(report.bossView.bursts[0].impact,'range');
  assert.deepEqual(failures,[]);
  console.log('PASS desktop / offline: Dounkos flies, then bursts at range');
  await p.close();
  const m=await play(browser,'boss',true);
  await qa(m.p,'place',{player:{x:0,z:85}});
  await qa(m.p,'advance',3.02);
  assert.equal((await qa(m.p,'report')).stage.mode,'fight');
  await qa(m.p,'place',{player:{x:0,z:65}});
  assert.ok(await qa(m.p,'boss','SkyMissile'));
  report=await qa(m.p,'advance',1.64);
  assert.ok(report.bossView.skyMissile.position[1]>5);
  assert.equal(report.bossView.warning.locked,false);
  await qa(m.p,'place',{player:{x:3,z:65}});
  report=await qa(m.p,'advance',.44);
  assert.equal(report.bossView.warning.locked,true);
  assert.equal(report.bossView.warning.x,3);
  await qa(m.p,'place',{player:{x:-3,z:65}});
  assert.equal((await qa(m.p,'advance',.54)).bossView.warning.x,3);
  if(process.env.SKY_SCREEN)await m.p.screenshot({path:process.env.SKY_SCREEN});
  report=await qa(m.p,'advance',.60);
  assert.equal(report.bossView.skyMissile,null);
  assert.equal(report.player.hp,report.player.maxHP);
  assert.deepEqual(m.failures,[]);
  console.log('PASS landscape touch viewport / offline: Monolith locks target, then dodge avoids damage');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
