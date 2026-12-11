import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const origin = 'https://creator.test';
const publicFiles = new URL('../../public/', import.meta.url);
const fixture = `<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/admin-shell.css?v=20261211-admin-shell-v15"><link rel="stylesheet" href="/assets/admin-action-dialog.css?v=1"><script defer src="/admin-shell.js?v=20261211-admin-shell-v15"></script></head><body><button id="open" type="button">+ Új elem</button><dialog id="dialog" class="admin-action-dialog" aria-labelledby="title"><h2 id="title">Új elem</h2><form id="form"><label for="first">Név</label><input id="first" required><div class="long-form">${Array.from({ length: 14 }, (_, i) => `<label for="extra-${i}">Részlet ${i + 1}</label><input id="extra-${i}">`).join('')}</div><p role="status" id="status"></p><div class="admin-dialog-actions"><button id="cancel" type="button">Mégse</button><button id="save" type="submit" class="admin-dialog-primary">Mentés</button></div></form></dialog><button id="archive" type="button">Archiválás</button><dialog id="usage" class="v3-media-usage-dialog" aria-label="Média használati helyei"><button id="usage-close" type="button">Bezárás</button></dialog><script>window.dialogWrites=0;window.archiveClicks=0;const d=document.getElementById('dialog');document.getElementById('open').addEventListener('click',()=>{d.showModal();document.getElementById('first').focus()});document.getElementById('cancel').addEventListener('click',()=>d.close());document.getElementById('form').addEventListener('submit',e=>{e.preventDefault();window.dialogWrites++});document.getElementById('archive').addEventListener('click',()=>window.archiveClicks++);document.getElementById('usage-close').addEventListener('click',()=>document.getElementById('usage').close());</script><style>.v3-media-usage-dialog{width:min(580px,calc(100% - 24px));max-width:calc(100% - 24px);max-height:calc(100dvh - 26px);box-sizing:border-box;margin:auto;padding:17px;border-radius:14px;border:1px solid #44445b;background:#171724;color:#eef0f6;overflow:auto}</style></body></html>`;

test('Admin action dialogs stay usable at 320px, 390px and desktop widths with mobile keyboards', async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--no-sandbox'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  const helperRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    let height = window.innerHeight;
    let offsetTop = 0;
    const viewport = new EventTarget();
    Object.defineProperties(viewport, {
      height: { get: () => height },
      offsetTop: { get: () => offsetTop },
      scale: { get: () => 1 }
    });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
    window.setVisibleViewport = (nextHeight, nextTop = 0) => {
      height = nextHeight;
      offsetTop = nextTop;
      viewport.dispatchEvent(new Event('resize'));
    };
  });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/admin' || url.pathname === '/admin/editor') return route.fulfill({ status: 200, contentType: 'text/html', body: fixture });
    if (url.pathname === '/assets/admin-dialog-viewport.js') helperRequests.push(url.pathname);
    const relative = url.pathname.slice(1);
    try {
      const body = await readFile(new URL(relative, publicFiles), 'utf8');
      const contentType = relative.endsWith('.css') ? 'text/css' : 'text/javascript';
      return route.fulfill({ status: 200, contentType, body });
    } catch {
      return route.fulfill({ status: 404, body: 'Not found' });
    }
  });

  await page.goto(`${origin}/admin`);
  await page.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--admin-visual-viewport-height').trim() === `${innerHeight}px`);
  await page.locator('#open').click();
  const dialog = page.locator('#dialog');
  await dialog.waitFor({ state: 'visible' });
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => window.setVisibleViewport(300, 26));
    await page.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--admin-visual-viewport-height').trim() === '300px');
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--admin-visual-viewport-top').trim()), '26px');
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--admin-visual-viewport-bottom').trim()), '518px');

    const bounds = await dialog.evaluate(element => {
      const rect = element.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, clientHeight: element.clientHeight, scrollHeight: element.scrollHeight, width: rect.width, scrollWidth: element.scrollWidth };
    });
    assert.ok(bounds.top >= 37, `${width}px dialog top ${bounds.top} should follow the visual viewport offset plus safe margin`);
    assert.ok(bounds.bottom <= 314, `${width}px dialog bottom ${bounds.bottom} should remain above the keyboard and safe margin`);
    assert.ok(bounds.width <= width && bounds.scrollWidth <= bounds.width + 1, `${width}px dialog should not overflow horizontally`);
    assert.ok(bounds.scrollHeight > bounds.clientHeight, 'long form must remain scrollable when the keyboard reduces the available height');

    await page.locator('#save').focus();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const saveBounds = await page.locator('#save').evaluate(element => {
      const rect = element.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom };
    });
    assert.ok(saveBounds.top >= 26, `${width}px save top ${saveBounds.top} should be visible in the visual viewport`);
    assert.ok(saveBounds.bottom <= 314, `${width}px save bottom ${saveBounds.bottom} should be visible above the keyboard`);
    assert.deepEqual(await page.locator('#first').inputValue(), '');
    assert.equal(await page.evaluate(() => window.dialogWrites), 0);
  }

  await page.setViewportSize({ width: 1366, height: 844 });
  await page.evaluate(() => window.setVisibleViewport(844, 0));
  await page.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--admin-visual-viewport-height').trim() === '844px');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'desktop Admin dialog does not introduce global horizontal overflow');
  assert.ok(await dialog.evaluate(element => Math.abs(element.getBoundingClientRect().left + element.offsetWidth / 2 - innerWidth / 2) <= 2), 'desktop dialog stays centered');

  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'open');
  await page.locator('#open').click();
  await dialog.waitFor({ state: 'visible' });
  await page.locator('#cancel').click();
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'open');
  assert.equal(await page.evaluate(() => window.dialogWrites), 0);
  assert.ok(helperRequests.length === 1, 'the Admin shell should load the viewport helper once');

  const usage = page.locator('#usage');
  await page.evaluate(() => window.setVisibleViewport(300, 26));
  await page.locator('#usage').evaluate(element => element.showModal());
  const usageBounds = await usage.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return { top: rect.top, bottom: rect.bottom, height: rect.height, scrollHeight: element.scrollHeight };
  });
  assert.ok(usageBounds.height < 500, 'a page-specific Admin dialog keeps its intrinsic height instead of stretching across the viewport');
  assert.ok(usageBounds.top >= 37 && usageBounds.bottom <= 314, 'a page-specific Admin dialog remains inside the visible mobile area');
  await page.locator('#usage-close').click();
  await page.locator('#archive').click();
  assert.equal(await page.evaluate(() => window.archiveClicks), 1, 'closing a page-specific modal releases page controls underneath');

  helperRequests.length = 0;
  await page.goto(`${origin}/admin/editor`);
  await page.waitForLoadState('load');
  assert.deepEqual(helperRequests, [], 'the Visual Editor route must bypass the Admin dialog helper');
  assert.deepEqual(errors, []);
});
