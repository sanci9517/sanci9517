import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const origin = 'https://admin-home-mobile.test';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const readPublic = file => readFile(path.join(root, 'public', file));

test('mobile Admin home keeps navigation and search in the top toolbar with no fixed bottom menu', async t => {
  const browser = await chromium.launch({headless: true, executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--no-sandbox']});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 390, height: 844}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/admin') return route.fulfill({status: 200, contentType: 'text/html', body: await readPublic('admin-home.html')});
    if (url.pathname === '/api/auth/session') return route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({authenticated: true, user: {displayName: 'Creator', role: 'admin'}})});
    if (url.pathname === '/api/admin/settings') return route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({siteName: 'Creator site', tagline: 'Creator workspace'})});
    if (url.pathname === '/api/admin/pages' || url.pathname === '/api/admin/schedule') return route.fulfill({status: 200, contentType: 'application/json', body: '[]'});
    const relative = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    if (relative && !relative.split('/').includes('..')) {
      try {
        const body = await readPublic(relative);
        const contentType = url.pathname.endsWith('.css') ? 'text/css' : url.pathname.endsWith('.js') ? 'text/javascript' : 'application/octet-stream';
        return route.fulfill({status: 200, contentType, body});
      } catch {}
    }
    return route.fulfill({status: 204, body: ''});
  });

  await page.goto(origin + '/admin');
  const menu = page.getByRole('button', {name: 'Navigáció megnyitása'});
  const search = page.locator('#mobileSearch');
  assert.equal(await menu.isVisible(), true);
  assert.equal(await search.isVisible(), true);
  assert.equal(await menu.evaluate(el => el.closest('.topbar') !== null), true);
  assert.equal(await search.evaluate(el => el.closest('.topbar') !== null), true);
  assert.equal(await page.locator('.home-mobile-bar, .admin-mobile-bar').count(), 0);
  assert.equal(await page.locator('.mobile-menu').evaluate(el => getComputedStyle(el).position), 'static');
  await menu.click();
  assert.equal(await page.locator('#sidebar').evaluate(el => el.classList.contains('open')), true);
  await page.keyboard.press('Escape');
  assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  assert.equal(await menu.evaluate(el => el === document.activeElement), true);
  await search.click();
  const searchWrap = page.locator('#searchWrap');
  assert.equal(await search.getAttribute('aria-expanded'), 'true');
  assert.equal(await search.getAttribute('aria-label'), 'Funkciókeresés bezárása');
  assert.equal(await page.locator('#menuSearch').evaluate(el => el === document.activeElement), true);
  const searchPosition = await searchWrap.evaluate(el => ({position: getComputedStyle(el).position, top: getComputedStyle(el).top, bottom: getComputedStyle(el).bottom}));
  assert.equal(searchPosition.position, 'fixed');
  assert.notEqual(searchPosition.top, 'auto');
  assert.ok((await searchWrap.boundingBox()).y < 160, 'mobile search opens below the top toolbar, not over the lower page');
  await page.keyboard.press('Escape');
  assert.equal(await search.getAttribute('aria-expanded'), 'false');
  assert.equal(await search.getAttribute('aria-label'), 'Funkciókeresés megnyitása');
  assert.equal(await search.evaluate(el => el === document.activeElement), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.setViewportSize({width: 768, height: 844});
  assert.equal(await menu.isVisible(), true);
  assert.equal(await search.isVisible(), false);
  assert.equal(await page.locator('#searchWrap').isVisible(), true, 'tablet keeps the inline search field');
  assert.equal(await page.locator('.home-mobile-bar, .admin-mobile-bar').count(), 0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
});
