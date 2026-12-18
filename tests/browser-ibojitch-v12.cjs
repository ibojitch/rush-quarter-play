const assert = require('node:assert/strict');
const {existsSync} = require('node:fs');
const {resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

async function main(){
  const input = process.argv[2] || 'http://127.0.0.1:8879/';
  const offline = input === '--file';
  const url = offline ? pathToFileURL(resolve(__dirname,'../offline.html')) : new URL(input);
  if(offline) assert.ok(existsSync(url), 'build offline.html first');
  url.searchParams.set('qa','1');
  const browser = await chromium.launch({executablePath:process.env.NOARUSH_CHROMIUM||'/usr/bin/chromium',
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  try{
    for(const mobile of [false,true]){
      const page = await browser.newPage(mobile?{viewport:{width:844,height:390},isMobile:true,hasTouch:true}:{viewport:{width:1280,height:720}});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
      page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
      await page.goto(url.href);
      await page.waitForFunction(()=>['ready','error'].includes(document.documentElement.dataset.game));
      assert.ok(await page.evaluate(()=>window.__rushQA!==undefined), await page.locator('#startup').innerText());
      await page.locator('#start-game')[mobile?'tap':'click']();
      const qa=(n,...a)=>page.evaluate(([n,a])=>window.__rushQA[n](...a),[n,a]);
      const cdp=mobile?await page.context().newCDPSession(page):null;
      const touch=async(type,selector,dx=0,dy=0)=>{
        const b=await page.locator(selector).boundingBox();
        assert.ok(b,selector);
        await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:b.x+b.width/2+dx,y:b.y+b.height/2+dy,id:1}]});
      };
      let s=await qa('advance',.12);
      assert.equal(s.playing,true);assert.equal(s.landscapeTouch,mobile);assert.equal(s.player.motion,'Idle');
      assert.equal(s.playerModel.integratedWarts,true);
      assert.deepEqual([...s.playerModel.clips].sort(),['Attack','Guard','Idle','Walk']);
      assert.equal(s.playerModel.meshes,5); // Four head primitives and the continuous v15 body.
      assert.ok(s.triangles>0&&s.drawCalls>0);
      assert.equal(s.wartView.visible,true);assert.equal(s.wartView.inset,0);assert.ok(s.wartView.emissive.length>=1);
      const original={x:s.player.x,z:s.player.z};
      if(mobile){await touch('touchStart','#stick');await touch('touchMove','#stick',32,0);}
      else await page.keyboard.down('d');
      s=await qa('advance',.35);
      assert.equal(s.player.motion,'Walk');assert.ok(Math.hypot(s.player.x-original.x,s.player.z-original.z)>.23);
      if(mobile)await touch('touchEnd','#stick');else await page.keyboard.up('d');
      await qa('place',{player:{x:0,z:5.4,yaw:0}});
      await qa('advance',.017);
      await qa('place',{player:{x:0,z:8.6,yaw:0},buddy:{x:-1.8,z:7.0},enemy:{x:0,z:10.4,yaw:Math.PI}});
      if(mobile)await page.locator('#attack').tap();else await page.keyboard.press('j');
      s=await qa('advance',.10);assert.equal(s.player.motion,'Attack');assert.equal(s.player.attackLength,.70);
      s=await qa('advance',.43);assert.ok(s.events.some(e=>e.type==='knockback'&&e.kind==='standingMelee'));
      await qa('advance',.22);
      if(mobile)await touch('touchStart','#guard');else await page.keyboard.down('k');
      s=await qa('advance',.16);assert.equal(s.player.motion,'Guard');assert.ok(s.hitFx.guard);
      if(mobile)await touch('touchEnd','#guard');else await page.keyboard.up('k');
      await qa('advance',.28);
      if(mobile)await touch('touchStart','#attack');else await page.keyboard.down('j');
      await page.waitForTimeout(545);
      if(mobile)await touch('touchEnd','#attack');else await page.keyboard.up('j');
      s=await qa('advance',.23);assert.equal(s.player.motion,'Spin');
      assert.ok(s.player.spinExtension.every(x=>x>.85),JSON.stringify(s.player.spinExtension));
      await qa('advance',.60);
      // Keep the dummy away so unrelated incoming hits don't interrupt visual QA.
      await qa('place',{player:{x:0,z:7.3,yaw:Math.PI-0.33},buddy:{x:-2,z:6.0},enemy:{x:4,z:13,yaw:Math.PI}});
      if(mobile)await touch('touchStart','#dash');else await page.keyboard.down('Space');
      s=await qa('advance',.60);assert.ok(s.wartView.glow>0&&s.wartView.emissive.some(x=>x>0));
      if(mobile)await touch('touchEnd','#dash');else await page.keyboard.up('Space');
      s=await qa('advance',.12);assert.equal(s.wartView.visible,false);assert.equal(s.wartView.inset,1);
      assert.equal(s.playerModel.integratedWarts,true);
      if(process.env.RUSH_PLAYER_SCREENSHOT && !mobile) await page.screenshot({path:process.env.RUSH_PLAYER_SCREENSHOT.replace('.png','-bald.png')});
      let middle=false;
      for(let i=0;i<48;i++){
        s=await qa('advance',.08);
        if(s.wartView.inset>0&&s.wartView.inset<1)middle=true;
        if(s.wartView.visible&&s.wartView.inset===0)break;
      }
      assert.ok(middle,'warts grow smoothly');
      assert.equal(s.wartView.visible,true);assert.equal(s.wartView.inset,0);
      assert.ok(s.triangles>0);
      if(process.env.RUSH_PLAYER_SCREENSHOT && !mobile) await page.screenshot({path:process.env.RUSH_PLAYER_SCREENSHOT});
      assert.deepEqual(errors,[]);
      await page.close();
      console.log('PASS player v15: '+(offline?'offline ':'HTTP ')+(mobile?'landscape touch':'desktop keyboard')+' / idle, move, attack, guard, spin, dash, regrowth');
    }
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
