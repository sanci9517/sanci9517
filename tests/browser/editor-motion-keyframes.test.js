import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright';
import { createDocument } from '../../public/editor-v2/core/schema.js';
import { createEditorState, activePage } from '../../public/editor-v2/core/state.js';
import { execute } from '../../public/editor-v2/core/commands.js';
import { defaultMotionKeyframes, patchMotionKeyframes } from '../../public/editor-v2/core/motion-keyframes.js';

const launch = () => chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || (process.env.CI ? undefined : '/usr/bin/chromium'), args: ['--no-sandbox'] });
async function fixture(t) {
  const state = createEditorState(createDocument());
  const pageId = state.document.activePageId;
  execute(state, { type: 'element.add', payload: { type: 'heading', parentId: activePage(state).rootId, name: 'Keyframe heading' } });
  const headingId = state.selection.primaryId;
  execute(state, { type: 'content.properties.set', payload: { nodeId: headingId, patch: { text: 'Readable keyframes', level: '2' } } });
  const heading = activePage(state).nodes[headingId];
  Object.assign(heading.responsive.desktop, { opacity: '0.5', scale: '1.05', rotate: '4deg', animationName: 'sanci-entry-left' });
  const draft = structuredClone(state.document);
  let published = structuredClone(activePage(state));
  let revision = 1;
  const root = resolve(import.meta.dirname, '../../public');
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const json = data => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(data)); };
    if (url.pathname === '/api/admin/editor') {
      if (req.method === 'GET') return json({ ok: true, data: { page: { id: pageId, document: draft, publishedRevisionId: 'published' }, revisions: [{ id: `revision-${revision}`, version: revision }] } });
      let body = ''; for await (const chunk of req) body += chunk;
      Object.assign(draft, JSON.parse(body).document);
      revision++; return json({ ok: true, data: { pageId, version: revision, revisionId: `revision-${revision}` } });
    }
    if (url.pathname === '/api/admin/pages') return json({ ok: true, data: [{ id: pageId, slug: 'keyframes', title: 'Keyframes', revision, isPublished: true }] });
    if (url.pathname === '/api/public/pages') return json({ ok: true, data: { id: pageId, slug: 'keyframes', title: 'Keyframes', content: published } });
    if (url.pathname === '/api/public/presentation') return json({ ok: true, data: { tokens: {} } });
    if (url.pathname.startsWith('/api/')) return json({ ok: true, data: {} });
    const path = url.pathname.startsWith('/p/') ? '/visual-page.html' : url.pathname;
    const file = resolve(root, `.${path}`);
    if (!file.startsWith(root + '/')) return res.writeHead(403).end();
    try { res.setHeader('content-type', { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[extname(file)] || 'application/octet-stream'); res.end(await readFile(file)); }
    catch { res.writeHead(404).end(); }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const browser = await launch();
  t.after(async () => { await browser.close(); await new Promise(done => server.close(done)); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  return { browser, origin, draft, pageId, headingId, get published() { return published; }, publishFixture() { published = structuredClone(draft.pages[pageId]); } };
}
const selector = action => `[data-motion-keyframes-action="${action}"]`;
const field = key => `[data-motion-keyframe-field="${key}"]`;
const baseline = element => element.evaluate(el => {
  const style = getComputedStyle(el);
  return { opacity: style.opacity, rotate: style.rotate, scale: style.scale, transform: style.transform, animationName: style.animationName, count: el.getAnimations().length };
});
async function selectInspector(page, heading) {
  await heading.waitFor({ state: 'attached' });
  await heading.evaluate(el => el.click());
  if (await page.locator('#rightDock').evaluate(el => el.classList.contains('closed'))) await page.locator('#openInspector').click();
  await page.locator('.inspector-tabs button').first().click();
  const group = page.locator('.inspector-group-title').filter({ has: page.getByText('Animáció', { exact: true }) });
  await group.waitFor({ state: 'attached' });
  if (await group.getAttribute('aria-expanded') === 'false') await group.click();
  const panel = page.locator('[data-motion-keyframes-inspector]');
  await panel.waitFor({ state: 'visible' });
  return panel;
}

test('EDT-040 M2 real editor authors, previews, saves and reloads a responsive single-node timeline; public page consumes the published snapshot', async t => {
  const f = await fixture(t);
  const page = await f.browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  page.setDefaultTimeout(10000);
  const errors = []; page.on('pageerror', err => errors.push(err.message));
  await page.goto(`${f.origin}/editor-v2/index.html`);
  const heading = page.locator(`.node[data-node-id="${f.headingId}"]`);
  let panel = await selectInspector(page, heading);
  await panel.locator(selector('new')).click();
  await panel.locator(field('duration')).fill('1800');
  await panel.locator(selector('add')).click();
  const middle = panel.locator('[data-motion-keyframe-index="1"]');
  await middle.locator(field('offset')).fill('35');
  await middle.locator(field('x')).fill('18');
  await middle.locator(field('rotate')).fill('7');
  await middle.locator(field('scale')).fill('1.12');
  await middle.locator(field('opacity')).fill('0.8');
  await panel.locator(selector('apply')).click();
  await page.waitForFunction(id => document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.dataset.motionKeyframes === '1', f.headingId);
  assert.deepEqual(await baseline(heading), { opacity: '0.5', rotate: '4deg', scale: '1.05', transform: 'none', animationName: 'none', count: 0 }, 'authoring remains completely still on Apply and preserves authored styles');
  const play = page.locator('[data-motion-preview-action="play"]');
  await play.click();
  await page.waitForFunction(id => document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().some(a => a.constructor.name === 'Animation'), f.headingId);
  await page.locator('[data-motion-preview-action="pause"]').click();
  const preview = await heading.evaluate(el => {
    const a = el.getAnimations().find(item => item.constructor.name === 'Animation');
    return { paused: a.playState, duration: a.effect.getTiming().duration, iterations: a.effect.getTiming().iterations,
      offsets: a.effect.getKeyframes().map(frame => frame.offset), frame: a.effect.getKeyframes()[1] };
  });
  assert.equal(preview.paused, 'paused'); assert.equal(preview.duration, 1800); assert.equal(preview.iterations, 1);
  assert.deepEqual(preview.offsets, [0, .35, 1]); assert.equal(preview.frame.opacity, '0.4');
  assert.match(preview.frame.transform, /18px.*7deg.*1.12/);
  await page.locator('[data-motion-preview-action="stop"]').click();
  assert.equal((await baseline(heading)).count, 0);
  await play.click(); await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(id => document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().length === 0, f.headingId);
  assert.equal((await baseline(heading)).opacity, '0.5'); assert.equal(await play.isDisabled(), true);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('#save').click();
  await page.waitForFunction(() => document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
  assert.equal(f.draft.pages[f.pageId].nodes[f.headingId].metadata.motionKeyframes.desktop.frames[1].offset, 35);
  assert.equal(f.published.nodes[f.headingId].metadata.motionKeyframes, undefined, 'saving draft does not publish modified timeline');
  await page.reload();
  panel = await selectInspector(page, heading);
  assert.equal(await panel.locator(field('duration')).inputValue(), '1800');
  assert.equal(await panel.locator('[data-motion-keyframe-index="1"]').locator(field('rotate')).inputValue(), '7');
  await page.locator('.canvas-device-btn[data-device="mobile"]').click();
  panel = await selectInspector(page, heading);
  assert.match(await panel.locator('[data-motion-keyframes-source]').textContent(), /örökölt innen: Asztali/);
  await panel.locator(selector('off')).click();
  await page.waitForFunction(id => document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.dataset.motionKeyframes !== '1', f.headingId);
  await panel.locator(selector('reset')).click();
  await page.waitForFunction(id => document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.dataset.motionKeyframes === '1', f.headingId);
  assert.match(await panel.locator('[data-motion-keyframes-source]').textContent(), /örökölt/);
  // Exercise the real renderer against an explicitly promoted fixture snapshot.
  // The actual server Save/Publish validation is covered separately.
  f.publishFixture();
  const visitor = await f.browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  visitor.on('pageerror', err => errors.push(err.message));
  await visitor.goto(`${f.origin}/p/keyframes`);
  const rendered = visitor.locator(`.creator-node[data-node-id="${f.headingId}"]`);
  await rendered.waitFor({ state: 'attached' });
  await visitor.waitForFunction(id => document.querySelector(`[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().some(a => a.constructor.name === 'Animation'), f.headingId);
  const publicConfig = await rendered.evaluate(el => ({ preset: getComputedStyle(el).animationName, offsets: el.getAnimations()[0].effect.getKeyframes().map(frame => frame.offset) }));
  assert.deepEqual(publicConfig, { preset: 'none', offsets: [0, .35, 1] });
  await visitor.emulateMedia({ reducedMotion: 'reduce' });
  await visitor.waitForFunction(id => document.querySelector(`[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().length === 0, f.headingId);
  assert.deepEqual(await baseline(rendered), { opacity: '0.5', rotate: '4deg', scale: '1.05', transform: 'none', animationName: 'none', count: 0 });
  assert.match(await rendered.textContent(), /Readable keyframes/);
  assert.deepEqual(errors, []);
});

test('EDT-040 M2 actual Chromium once-on-entry timeline cancels on focus and never replays automatically', async t => {
  const f = await fixture(t);
  const page = await f.browser.newPage({ reducedMotion: 'no-preference', viewport: { width: 1000, height: 700 } });
  // Same module used by the real public renderer; construct an offscreen DOM
  // target directly to isolate browser viewport, focus and lifecycle behavior.
  await page.goto(`${f.origin}/visual-page.html`);
  const result = await page.evaluate(async () => {
    const keyframes = await import('/editor-v2/core/motion-keyframes.js');
    const root = document.createElement('main'); root.style.cssText = 'height:2300px;position:relative';
    const node = document.createElement('button'); node.className = 'visual-editor-node'; node.dataset.nodeId = 'test'; node.textContent = 'Target';
    node.style.cssText = 'position:absolute;top:1500px;opacity:.6;transform:translateX(12px)'; root.append(node);
    document.body.replaceChildren(root); document.documentElement.scrollTop = 0;
    const timeline = { ...keyframes.defaultMotionKeyframes(), trigger: 'in-view', duration: 1800 };
    const model = { type: 'button', id: 'test', metadata: { motionKeyframes: { version: 1, desktop: timeline } } };
    const cleanup = keyframes.mountPublishedMotionKeyframes(root, { nodes: { test: model } }, 'desktop');
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
    await sleep(100);
    const idle = node.getAnimations().length;
    node.scrollIntoView();
    for (let i=0; i<30 && !node.getAnimations().length; i++) await sleep(25);
    const started = node.getAnimations().length;
    node.focus(); await sleep(100);
    const focused = node.getAnimations().length;
    node.blur(); window.scrollTo(0,0); await sleep(100); node.scrollIntoView(); await sleep(100);
    const replay = node.getAnimations().length;
    const computed = getComputedStyle(node);
    const opacity = computed.opacity, transform = computed.transform;
    cleanup(); cleanup();
    return { idle, started, focused, replay, opacity, transform };
  });
  assert.deepEqual(result, { idle: 0, started: 1, focused: 0, replay: 0, opacity: '0.6', transform: 'matrix(1, 0, 0, 1, 12, 0)' });
});
