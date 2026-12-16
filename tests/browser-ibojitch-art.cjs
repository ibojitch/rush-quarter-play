const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const root = resolve(__dirname, '..');
const entry = process.argv[2] || 'http://127.0.0.1:8879/';
const offline = entry === '--file';
const preview = process.env.RUSH_ART_SCREENSHOTS;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const qa = (page, name, ...args) => page.evaluate(([n, a]) => window.__rushQA[n](...a), [name, args]);

async function checkImage(page, selector, file, width, height) {
  const image = page.locator(selector);
  await image.waitFor({state:'visible'});
  const [w, h, protocol, raw] = await image.evaluate(async element => {
    await element.decode();
    const blob = await (await fetch(element.currentSrc)).blob();
    const url = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    return [element.naturalWidth, element.naturalHeight, new URL(element.currentSrc).protocol, url.split(',')[1]];
  });
  assert.deepEqual([w, h], [width, height], file);
  assert.equal(protocol, offline ? 'blob:' : 'http:', file);
  assert.equal(sha(Buffer.from(raw, 'base64')), sha(readFileSync(resolve(root, 'assets', file))), file);
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.NOARUSH_CHROMIUM, headless:true,
    args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
  try {
    for (const [drill, mobile] of [['boss', false], ['dounkos', true]]) {
      const page = await browser.newPage({ viewport:mobile ? {width:844,height:390} : {width:1280,height:720},
        isMobile:mobile, hasTouch:mobile });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('response', response => { if (response.status() >= 400) errors.push(response.url()); });
      try {
        const url = new URL(offline ? pathToFileURL(resolve(root, 'offline.html')) : entry);
        url.search = '?qa=1&drill=' + drill;
        await page.goto(url.href);
        await page.waitForFunction(() => document.documentElement.dataset.game === 'ready');
        await checkImage(page, '#title-hero', 'title-ibojitch.webp', 1200, 1200);
        if (preview) await page.screenshot({path:resolve(preview, (offline?'file':'http')+'-'+drill+'-title.png')});
        await page.locator('#start-game').click();
        if (!mobile) await qa(page, 'place', {player:{x:0,z:85}});
        assert.equal((await qa(page, 'advance', mobile ? 1.5 : 3.1)).stage.mode, 'fight');
        await qa(page, 'boss', 'hp', 0);
        const hold = await qa(page, 'advance', .58);
        assert.equal(hold.cutin.phase, 'hold');
        assert.match(hold.cutin.text, /おまえのハートを.*ぼじらせろ/);
        await checkImage(page, '.cutin__portrait', 'finisher-ibojitch.png', 512, 512);
        if (preview) await page.screenshot({path:resolve(preview, (offline?'file':'http')+'-'+drill+'-cutin.png')});
        assert.equal((await qa(page, 'advance', 8)).stage.mode, 'clear');
        assert.deepEqual(errors, []);
        console.log('PASS', offline ? 'file' : 'HTTP', drill, 'title and finisher');
      } finally { await page.close(); }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
