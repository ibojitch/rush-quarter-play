const assert = require('node:assert/strict');
const {existsSync} = require('node:fs');
const {resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

async function main() {
  const input = process.argv[2] || 'http://127.0.0.1:8879/';
  const offline = input === '--file';
  const file = resolve(__dirname, '../../offline.html');
  if (offline && !existsSync(file)) throw Error('Run python tools/build_phase5_offline.py first');
  const entry = new URL(offline ? pathToFileURL(file) : input);
  const browser = await chromium.launch({headless:true, executablePath:process.env.NOARUSH_CHROMIUM || undefined,
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  try {
    const runs = [
      {name:'desktop campaign', viewport:{width:1280,height:720}},
      {name:'mobile Dounkos', viewport:{width:844,height:390}, isMobile:true, hasTouch:true, drill:'dounkos'},
    ];
    for (const {name,drill,...options} of runs) {
      const page = await browser.newPage(options);
      const errors = [];
      const entryUrl = new URL(entry);
      entryUrl.searchParams.set('qa','1');
      if (drill) entryUrl.searchParams.set('drill',drill);
      page.on('pageerror', error => errors.push(error.message));
      page.on('response', response => {
        if (response.status() >= 400) errors.push(response.status()+' '+response.url());
      });
      page.on('request', request => {
        const url = new URL(request.url());
        if (/^https?:$/.test(url.protocol) && (offline || url.origin !== entry.origin))
          errors.push('External request: '+request.url());
      });
      await page.goto(entryUrl.href);
      await page.waitForFunction(() => document.documentElement.dataset.game === 'ready');
      await page.locator('#start-game').click();
      const state = await page.evaluate(() => window.__rushQA.advance(.25));
      assert.ok(state.triangles > 0 && state.drawCalls > 0, name);
      assert.ok(state.player.hp > 0, name);
      if (drill) assert.equal(state.stage.boss.bossKind, 'dounkos');
      assert.deepEqual(errors, [], name);
      await page.close();
      console.log('PASS '+(offline?'offline':'HTTP')+' '+name);
    }
  } finally {
    await browser.close();
  }
}
main().catch(error => {console.error(error);process.exitCode=1;});
