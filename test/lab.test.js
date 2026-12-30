'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { readFileSync, existsSync, mkdtempSync, writeFileSync, rmSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { execFileSync } = require('node:child_process');

const localChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const failures = [];
let browser, page;
before(async () => {
  browser = await chromium.launch({
    ...(existsSync(localChrome) ? { executablePath: localChrome } : {}),
    args: ['--disable-background-networking'],
  });
  page = await browser.newPage({ acceptDownloads: true });
  page.setDefaultTimeout(5000);
  page.on('pageerror', err => failures.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') failures.push(msg.text()); });
  await page.route(/^https?:/, route => {
    failures.push(route.request().url());
    return route.abort();
  });
});
after(async () => {
  await browser?.close();
  assert.deepEqual(failures, [], 'No page errors or network access');
});

async function visit(file) {
  await page.goto(pathToFileURL(resolve(file)).href);
  assert.deepEqual(failures, []);
}
async function download(id, name) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#' + id)]);
  assert.equal(file.suggestedFilename(), name);
  return read(await file.path());
}
function run(file, source, executable, args = []) {
  const dir = mkdtempSync(resolve('preview/run-'));
  try {
    const path = join(dir, file);
    writeFileSync(path, source, { flag: 'wx' });
    return JSON.parse(execFileSync(executable, [path, ...args], { encoding: 'utf8', timeout: 30000 }));
  } finally { rmSync(dir, { recursive: true }); }
}
const click = (id, value) => page.click('#' + id + ' [value="' + value + '"]');
const screenshot = async id => {
  if (process.env.LAB_SCREENSHOTS) await page.screenshot({path: 'preview/' + id + '.png'});
};
async function fits(name) {
  for (const width of [320, 390, 550, 625, 740, 800, 972, 1140]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() => {
      const bad = [...document.querySelectorAll('nav, .controls, .bar, .row, button, .totals, .presets, .editor, .frame, #readme, #visual, .section-top')]
        .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.id || el.className || el.nodeName);
      if (document.documentElement.scrollWidth > innerWidth) bad.push('document');
      return bad;
    });
    assert.deepEqual(overflow, [], name + ' overflow at ' + width + ': ' + overflow.join(','));
    if (width === 390 || width === 1140) await screenshot(name + '-' + width);
  }
}
test('portable README: local artwork, layout, guide and lab navigation', async () => {
  await visit('preview/index.html');
  assert.equal(await page.isVisible('#readme'), true);
  assert.equal(await page.locator('#readme img').count(), 6);
  assert.ok(await page.locator('#readme img').evaluateAll(imgs =>
    imgs.every(el => el.src.startsWith('data:image') && el.complete && el.naturalWidth > 0)));
  await fits('guide');
  await page.click('#readme a[href="#get-started"]');
  await page.waitForURL(/#get-started$/);
  await page.click('#readme a[href="#explorer"]');
  await page.waitForSelector('#visual button');
  await page.click('#guide-tab');
  await page.waitForSelector('#readme');
  await page.click('#readme a[href="#gateway"]');
  await page.waitForSelector('#gateway[open]');
});
test('standalone lab: mobile layouts, source tabs and six offline gateways', async () => {
  await visit('docs/index.html');
  assert.equal(await page.isVisible('#explorer'), true);
  await fits('lab');
  const first = await page.textContent('#source');
  assert.ok(first.length > 150);
  await click('code-switch', 'second');
  assert.notEqual(await page.textContent('#source'), first);
  assert.equal(await page.isVisible('#host'), false);
  await page.click('#gateway summary');
  for (const product of ['rotating', 'premium']) {
    await page.selectOption('#product', product);
    for (const region of ['us', 'eu', 'as']) {
      await page.selectOption('#region', region);
      const suffix = product === 'rotating' ? '.proxy.' : '.residential.';
      assert.equal(await page.textContent('#host'), region + suffix + 'lundproxy.com');
    }
  }
});

test('clipboard refusal selects the complete script for manual copying', async () => {
  await visit('preview/explorer.html');
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page.click('#copy');
  await page.waitForSelector('#selected');
  const value = await page.inputValue('#selected');
  assert.ok(value.length > 3000);
  assert.equal(await page.locator('#selected').evaluate(el => el.selectionEnd - el.selectionStart), value.length);
  assert.equal(value, await download('download', 'extract.py'));
});

test('invalid input clears prior results; valid empty selections remain exportable', async () => {
  await visit('preview/explorer.html');
  await page.click('#visual .row:last-child');
  assert.match(await page.textContent('#markup'), /W13/);
  assert.match(await page.textContent('#detail-title'), /Schedule/);
  assert.match(await page.textContent('#visual'), /Free/);
  assert.match(await page.textContent('#visual'), /Unknown/);
  for (const selector of ['', 'article[', 'main', '<svg>', '.spotlight', ':has(a)', 'a']) {
    await page.fill('#selector', selector);
    assert.ok(await page.isVisible('#error'));
    assert.equal(await page.locator('.row').count(), 0);
    for (const id of ['copy', 'download', 'export']) assert.ok(await page.isDisabled('#' + id));
  }
  await page.fill('#selector', '.absent');
  await page.press('#selector', 'Enter');
  assert.ok(await page.isHidden('#error'));
  assert.equal(await page.locator('.row').count(), 0);
  assert.equal(JSON.parse(await download('export', 'workshops.json')).matches, 0);
});

test('each preset, ID mode and custom selector matches the downloaded Python script', async () => {
  await visit('preview/explorer.html');
  const original = read('examples/extract.py');
  const baseline = await page.evaluate(() => window.LAB_DATA.baseline);
  assert.deepEqual(baseline, run('extract.py', original, 'python'));
  const presets = page.locator('.presets button');
  assert.equal(await presets.count(), 5);
  for (const mode of ['unique', 'all']) {
    await click('mode', mode);
    for (let n = 0; n < 6; n++) {
      if (n === 5) await page.fill('#selector', 'article[data-id="W10"]');
      else await presets.nth(n).click();
      const selector = await page.inputValue('#selector');
      await page.click('#run');
      const data = JSON.parse(await download('export', 'workshops.json'));
      assert.equal(data.matches, [5, 4, 4, 1, 6, 2][n]);
      assert.equal(data.mode, mode);
      assert.equal(data.selector, selector);
      assert.equal(data.matches, await page.locator('.row').count());
      const code = await download('download', 'extract.py');
      assert.equal(code, original
        .replace(/^DEFAULT_SELECTOR = .*$/m, 'DEFAULT_SELECTOR = ' + JSON.stringify(selector))
        .replace(/^DEFAULT_MODE = .*$/m, 'DEFAULT_MODE = ' + JSON.stringify(mode)));
      assert.deepEqual(run('extract.py', code, 'python'), data);
    }
  }
});
