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
async function fixture(t, {multi = false,shared=false} = {}) {
  const state = createEditorState(createDocument());
  const pageId = state.document.activePageId;
  execute(state, { type: 'element.add', payload: { type: 'heading', parentId: activePage(state).rootId, name: 'Keyframe heading' } });
  const headingId = state.selection.primaryId;
  execute(state, { type: 'content.properties.set', payload: { nodeId: headingId, patch: { text: 'Readable keyframes', level: '2' } } });
  const heading = activePage(state).nodes[headingId];
  Object.assign(heading.responsive.desktop, { opacity: '0.5', scale: '1.05', rotate: '4deg', animationName: 'sanci-entry-left' });
  let targetId=null;
  if(multi){
    const timeline=defaultMotionKeyframes();timeline.frames[0].x=16;timeline.delay=150;if(shared)timeline.duration=1800;
    execute(state,{type:'motion.keyframes.set',payload:{nodeId:headingId,device:'desktop',value:timeline}});
    execute(state,{type:'element.add',payload:{type:'text',parentId:activePage(state).rootId,name:'Timeline target'}});
    targetId=state.selection.primaryId;
    execute(state,{type:'content.properties.set',payload:{nodeId:targetId,patch:{text:'Target content'}}});
    if(shared){const target=defaultMotionKeyframes();target.duration=2000;target.delay=0;target.easing='linear';target.frames[0].x=-18;execute(state,{type:'motion.keyframes.set',payload:{nodeId:targetId,device:'desktop',value:target}});}
  }
  const draft = structuredClone(state.document);
  let published = structuredClone(activePage(state));
  let revision = 1;const writes=[];
  const root = resolve(import.meta.dirname, '../../public');
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const json = data => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(data)); };
    if (url.pathname === '/api/admin/editor') {
      if (req.method === 'GET') return json({ ok: true, data: { page: { id: pageId, document: draft, publishedRevisionId: 'published' }, revisions: [{ id: `revision-${revision}`, version: revision }] } });
      let body = ''; for await (const chunk of req) body += chunk;
      const command=JSON.parse(body);writes.push(command);Object.assign(draft,command.document);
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
  let browser;
  t.after(async () => { server.closeAllConnections(); if (browser) await browser.close(); await new Promise(done => server.close(done)); });
  browser = await launch();
  const origin = `http://127.0.0.1:${server.address().port}`;
  return { browser, origin, draft, pageId, headingId, targetId,writes, get published() { return published; }, publishFixture() { published = structuredClone(draft.pages[pageId]); } };
}
const selector = action => `[data-motion-keyframes-action="${action}"]`;
const field = key => `[data-motion-keyframe-field="${key}"]`;
const baseline = element => element.evaluate(el => {
  const style = getComputedStyle(el);
  return { opacity: style.opacity, rotate: style.rotate, scale: style.scale, transform: style.transform, animationName: style.animationName, count: el.getAnimations().length };
});
async function openLayers(page) {
  const panel=page.locator('#leftPanelLayers');
  if(!await panel.isVisible())await page.getByRole('tab',{name:'Rétegek',exact:true}).click();
  await panel.waitFor({state:'visible'});
  assert.equal(await page.locator('#leftTabLayers').getAttribute('aria-selected'),'true');
}
async function selectInspector(page, heading, {layerId=null}={}) {
  await heading.waitFor({ state: 'attached' });
  if(layerId){
    await openLayers(page);
    const row=page.locator('#leftPanelLayers .layer-row[data-node-id="'+layerId+'"]');
    await row.waitFor({state:'visible'});await row.click();
  }else await heading.evaluate(el => el.click());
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

test('EDT-040 M2 frame tools and delay-aware keyboard scrub stay local to applied draft Canvas animation', async t => {
  const f = await fixture(t);
  const page = await f.browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  page.setDefaultTimeout(10000);
  const errors = []; page.on('pageerror', err => errors.push(err.message));
  await page.goto(`${f.origin}/editor-v2/index.html`);
  const heading = page.locator(`.node[data-node-id="${f.headingId}"]`);
  let panel = await selectInspector(page, heading);
  const scrub = page.locator('[data-motion-preview-action="scrub"]');
  assert.equal(await scrub.isVisible(), false, 'preset-only preview does not expose a custom timeline scrubber');
  await panel.locator(selector('new')).click();
  assert.equal(await scrub.isVisible(), false, 'unapplied keyframe edits remain local');
  const frame = index => panel.locator(`[data-motion-keyframe-index="${index}"]`);
  await panel.locator(field('duration')).fill('1800');
  await panel.locator(field('delay')).fill('300');
  await panel.locator(field('easing')).selectOption('linear');
  await frame(0).locator(selector('insert-after')).click();
  assert.equal(await frame(1).locator(field('offset')).inputValue(), '50');
  assert.equal(await frame(1).locator(field('offset')).evaluate(el => el === document.activeElement), true, 'insertion focuses the new offset');
  await frame(1).locator(field('x')).fill('16');
  await frame(1).locator(field('opacity')).fill('0.8');
  await frame(1).locator(selector('duplicate-after')).click();
  assert.equal(await frame(2).locator(field('offset')).inputValue(), '75');
  assert.equal(await frame(2).locator(field('x')).inputValue(), '16');
  await frame(2).locator(field('x')).fill('-12');
  await frame(2).locator(selector('earlier')).click();
  assert.equal(await frame(1).locator(field('offset')).inputValue(), '50');
  assert.equal(await frame(1).locator(field('x')).inputValue(), '-12');
  assert.equal(await frame(2).locator(field('x')).inputValue(), '16');
  assert.equal(await frame(1).locator(selector('earlier')).isDisabled(), true, '0% remains a fixed anchor');
  assert.equal(await frame(2).locator(selector('later')).isDisabled(), true, '100% neutral anchor remains fixed');
  await panel.locator(selector('apply')).click();
  await scrub.waitFor({ state: 'visible' });
  assert.equal(await scrub.isDisabled(), false);
  assert.equal((await baseline(heading)).count, 0);
  // Native keyboard slider seeking from idle creates a paused animation without
  // first playing the entrance. Set exactly 50% for a deterministic frame.
  await scrub.focus();
  await scrub.press('End');
  // At the exact out-of-effect endpoint a native no-fill animation need not
  // appear in getAnimations(); the toolbar, however, retains its paused time.
  await page.waitForFunction(() => document.querySelector('[data-motion-preview-action="scrub"]')?.value === '100');
  assert.equal(await scrub.inputValue(), '100');
  assert.equal((await baseline(heading)).opacity, '0.5', 'the 100% frame is the original steady style');
  await scrub.press('Home');
  await scrub.press('ArrowRight');
  assert.equal(await scrub.inputValue(), '1', 'native range Arrow keys select the adjacent percentage');
  await scrub.evaluate(el => { el.value = '50'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  const seek = await heading.evaluate(el => {
    const animation = el.getAnimations().find(item => item.constructor.name === 'Animation');
    const matrix = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    return { currentTime: animation?.currentTime, playState: animation?.playState, opacity: Number(getComputedStyle(el).opacity), x: matrix.m41, y: matrix.m42 };
  });
  assert.equal(seek.currentTime, 1200, '50% excludes the authored 300 ms delay');
  assert.equal(seek.playState, 'paused');
  assert.ok(Math.abs(seek.opacity - .4) < .001);
  assert.ok(Math.abs(seek.x + 12) < .001 && Math.abs(seek.y - 6) < .001, 'scrub samples the exact reordered transform track');
  assert.equal(await page.locator('[data-motion-preview-progress]').textContent(), '50%');
  await page.locator('[data-motion-preview-action="pause"]').click();
  await page.waitForFunction(() => Number(document.querySelector('[data-motion-preview-action="scrub"]')?.value) > 50);
  await page.locator('[data-motion-preview-action="stop"]').click();
  assert.equal(await scrub.inputValue(), '0');
  assert.deepEqual(await baseline(heading), { opacity: '0.5', rotate: '4deg', scale: '1.05', transform: 'none', animationName: 'none', count: 0 });
  await scrub.press('ArrowRight');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(id => document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().length === 0, f.headingId);
  assert.equal(await scrub.isDisabled(), true);
  assert.equal((await baseline(heading)).opacity, '0.5');
  assert.equal(f.draft.pages[f.pageId].nodes[f.headingId].metadata.motionKeyframes, undefined, 'preview and Apply are not persisted until Save');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('#save').click();
  await page.waitForFunction(() => document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
  const timeline = f.draft.pages[f.pageId].nodes[f.headingId].metadata.motionKeyframes.desktop;
  assert.deepEqual(timeline.frames.map(item => [item.offset, item.x]), [[0, 0], [50, -12], [75, 16], [100, 0]]);
  assert.equal(Object.hasOwn(timeline, 'progress'), false, 'scrub time is never part of Page Model');
  assert.equal(f.published.nodes[f.headingId].metadata.motionKeyframes, undefined);
  await page.reload();
  panel = await selectInspector(page, heading);
  assert.equal(await frame(1).locator(field('x')).inputValue(), '-12');
  assert.equal(await scrub.inputValue(), '0');
  assert.equal((await baseline(heading)).count, 0);
  assert.deepEqual(errors, []);
});


test('EDT-040 custom timeline group fills selected nodes in layer order, one Undo, separate save and published static preference',async t=>{
  const f=await fixture(t,{multi:true});
  const page=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});page.setDefaultTimeout(10000);
  await page.goto(f.origin+'/editor-v2/index.html');
  await page.locator('.node[data-node-id="'+f.targetId+'"]').waitFor({state:'attached'});
  await openLayers(page);
  const target=page.locator('#layersTree .layer-row[data-node-id="'+f.targetId+'"]');
  const source=page.locator('#layersTree .layer-row[data-node-id="'+f.headingId+'"]');
  await target.waitFor({state:'visible'});await target.click();await source.click({modifiers:['Control']});
  if(await page.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await page.locator('#openInspector').click();
  const panel=page.locator('[data-bulk-keyframes]');
  await panel.waitFor({state:'visible'});
  assert.match(await panel.textContent(),/Keyframe heading/);
  await panel.locator('[data-bulk-keyframes-field="order"]').selectOption('forward');
  await panel.locator('[data-bulk-keyframes-field="step"]').selectOption('80');
  await panel.locator('[data-bulk-keyframes-apply]').click();
  const node=page.locator('.node[data-node-id="'+f.targetId+'"]');
  await page.waitForFunction(id=>document.querySelector('.node[data-node-id="'+id+'"]')?.dataset.motionKeyframes==='1',f.targetId);
  assert.equal((await baseline(node)).count,0,'authoring stays stationary, even after the batch');
  await page.locator('#undo').click();
  await page.waitForFunction(id=>document.querySelector('.node[data-node-id="'+id+'"]')?.dataset.motionKeyframes!=='1',f.targetId);
  await page.locator('#redo').click();
  await page.waitForFunction(id=>document.querySelector('.node[data-node-id="'+id+'"]')?.dataset.motionKeyframes==='1',f.targetId);
  await page.locator('#save').click();
  await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
  const saved=f.draft.pages[f.pageId].nodes;
  assert.equal(saved[f.headingId].metadata.motionKeyframes.desktop.delay,0);
  assert.equal(saved[f.targetId].metadata.motionKeyframes.desktop.delay,80);
  assert.equal(saved[f.targetId].metadata.motionKeyframes.desktop.frames[0].x,16);
  assert.equal(f.published.nodes[f.targetId].metadata.motionKeyframes,undefined,'Save did not publish the group');
  await page.reload();await node.waitFor({state:'attached'});assert.equal(await node.getAttribute('data-motion-keyframes'),'1');
  f.publishFixture();
  const publicPage=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  await publicPage.goto(f.origin+'/p/keyframes');
  const publicNode=publicPage.locator('[data-node-id="'+f.targetId+'"]');
  await publicNode.waitFor({state:'attached'});
  assert.equal(await publicNode.getAttribute('data-motion-keyframes'),'1');
  assert.equal((await baseline(publicNode)).count,0,'reduced-motion leaves the published copied timeline static');
});

test('EDT-040 shared visual timeline seeks on one native clock across selected rows and restores static content on switches',async t=>{
  const f=await fixture(t,{multi:true,shared:true});
  const editor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});editor.setDefaultTimeout(10000);
  const errors=[];editor.on('pageerror',error=>errors.push(error.message));await editor.goto(f.origin+'/editor-v2/index.html');
  await editor.locator('.node[data-node-id="'+f.targetId+'"]').waitFor({state:'attached'});
  await openLayers(editor);
  const sourceRow=editor.locator('#layersTree .layer-row[data-node-id="'+f.headingId+'"]'),targetRow=editor.locator('#layersTree .layer-row[data-node-id="'+f.targetId+'"]');
  const heading=editor.locator('.node[data-node-id="'+f.headingId+'"]'),target=editor.locator('.node[data-node-id="'+f.targetId+'"]');
  const selectBoth=async()=>{await targetRow.click();await sourceRow.click({modifiers:['Control']});if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();};
  await targetRow.waitFor({state:'visible'});await selectBoth();
  const panel=editor.locator('[data-shared-motion-timeline]');await panel.waitFor({state:'visible'});
  const play=panel.locator('[data-shared-motion-action="play"]'),pause=panel.locator('[data-shared-motion-action="pause"]'),stop=panel.locator('[data-shared-motion-action="stop"]'),seek=panel.locator('[data-shared-motion-seek]'),zoom=panel.locator('[data-shared-motion-zoom]');
  await play.waitFor({state:'visible'});assert.equal(await play.isDisabled(),false);
  assert.deepEqual(await panel.locator('[data-shared-motion-track]').evaluateAll(rows=>rows.map(row=>row.dataset.sharedMotionTrack)),[f.headingId,f.targetId],'layer order, not click or primary order');
  assert.equal(await seek.getAttribute('max'),'2000');
  assert.equal(await panel.locator('.shared-motion-marker').count(),4);await zoom.selectOption('4');
  assert.equal(await panel.locator('[data-shared-motion-tracks]').evaluate(el=>el.style.width),'400%');
  assert.equal(await panel.locator('.shared-motion-scroll').evaluate(el=>el.scrollWidth>el.clientWidth),true);
  const setTime=value=>seek.evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}));},value);
  const activeTime=el=>el.evaluate(node=>node.getAnimations().find(a=>a.constructor.name==='Animation')?.currentTime??null);
  const before=structuredClone(f.draft),saveStatus=await editor.locator('#saveStatus').textContent();
  // During the delayed first row, its authored baseline remains visible.
  await setTime(50);assert.equal((await baseline(heading)).opacity,'0.5');assert.equal(await activeTime(target),50);
  await setTime(300);assert.equal(await activeTime(heading),300);assert.equal(await activeTime(target),300);
  assert.equal(await heading.evaluate(el=>el.getAnimations().find(a=>a.constructor.name==='Animation').playState),'paused');
  assert.equal(await target.evaluate(el=>el.getAnimations().find(a=>a.constructor.name==='Animation').playState),'paused');
  await pause.click();await editor.waitForFunction(()=>Number(document.querySelector('[data-shared-motion-seek]')?.value)>300);await pause.click();
  const pausedTime=Number(await seek.inputValue());assert.ok(pausedTime>300);
  await setTime(1960);assert.equal((await baseline(heading)).opacity,'0.5');assert.equal(await activeTime(target),1960);
  await seek.focus();await seek.press('End');assert.equal(await seek.inputValue(),'2000');assert.equal((await baseline(heading)).opacity,'0.5');assert.equal((await baseline(target)).opacity,'1');
  await stop.click();assert.equal(await seek.inputValue(),'0');assert.equal((await baseline(heading)).count,0);assert.equal((await baseline(target)).count,0);
  // Marker selection is accessible, sorted by absolute time, and seeks.
  const markers=panel.locator('[data-shared-motion-marker]');await markers.selectOption({label:'1. Keyframe heading · 0% · 150 ms'});assert.equal(await seek.inputValue(),'150');
  await editor.emulateMedia({reducedMotion:'reduce'});await editor.waitForFunction(()=>document.querySelector('[data-shared-motion-action="play"]')?.disabled&&[...document.querySelectorAll('.node[data-motion-keyframes]')].every(el=>el.getAnimations().length===0));
  assert.equal(await seek.isDisabled(),true);
  await editor.emulateMedia({reducedMotion:'no-preference'});await editor.waitForFunction(()=>document.querySelector('[data-shared-motion-action="play"]')?.disabled===false);await setTime(300);
  await editor.locator('.canvas-devices [data-device="mobile"]').click();await editor.waitForFunction(()=>[...document.querySelectorAll('.node[data-motion-keyframes]')].every(el=>el.getAnimations().length===0));
  await panel.waitFor({state:'visible'});assert.equal(await seek.inputValue(),'0');await setTime(300);
  await sourceRow.click();await panel.waitFor({state:'detached'});assert.equal((await baseline(heading)).count,0);assert.equal((await baseline(target)).count,0);
  assert.deepEqual(f.draft,before);assert.deepEqual(f.writes,[],'shared play/pause/seek/zoom never saves or publishes');assert.equal(await editor.locator('#saveStatus').textContent(),saveStatus);assert.deepEqual(errors,[]);
});

test('EDT-040 scroll-progress real Inspector authors, seeks, Saves and publishes bounded viewport range; Chromium reversibly samples native effects',async t=>{
  const f=await fixture(t);
  const page=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
  page.setDefaultTimeout(10000);
  const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.goto(`${f.origin}/editor-v2/index.html`);
  const heading=page.locator(`.node[data-node-id="${f.headingId}"]`);
  let panel=await selectInspector(page,heading);
  await panel.locator(selector('new')).click();
  await panel.locator(field('delay')).fill('200');
  await panel.locator(field('trigger')).selectOption('scroll-progress');
  assert.equal(await panel.locator(field('delay')).isDisabled(),true);
  assert.equal(await panel.locator(field('delay')).inputValue(),'0');
  await panel.locator(field('duration')).fill('1000');
  await panel.locator(field('easing')).selectOption('linear');
  await panel.locator(field('scrollStart')).fill('10');
  await panel.locator(field('scrollEnd')).fill('20');
  await panel.locator(selector('apply')).click();
  assert.match(await panel.locator('.property-validation').textContent(),/görgetési tartomány/);
  assert.notEqual(await heading.getAttribute('data-motion-keyframes'),'1');
  await panel.locator(field('scrollStart')).fill('90');
  await panel.locator(selector('apply')).click();
  await page.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.dataset.motionKeyframes==='1',f.headingId);
  assert.equal((await baseline(heading)).count,0);
  const scrub=page.locator('[data-motion-preview-action="scrub"]');
  await scrub.waitFor({state:'visible'});
  await scrub.evaluate(el=>{el.value='50';el.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.deepEqual(await heading.evaluate(el=>{const a=el.getAnimations()[0];return [a?.currentTime,a?.playState];}),[500,'paused']);
  await page.locator('[data-motion-preview-action="stop"]').click();
  assert.equal((await baseline(heading)).count,0);
  await page.locator('[data-motion-preview-action="play"]').click();
  await page.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().length>0,f.headingId);
  await page.locator('[data-motion-preview-action="stop"]').click();
  assert.equal(f.draft.pages[f.pageId].nodes[f.headingId].metadata.motionKeyframes,undefined,'local preview does not save');
  await page.locator('#save').click();
  await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
  const timeline=f.draft.pages[f.pageId].nodes[f.headingId].metadata.motionKeyframes.desktop;
  assert.equal(timeline.trigger,'scroll-progress');assert.deepEqual(timeline.scrollRange,{start:90,end:20});assert.equal(timeline.delay,0);
  assert.equal(f.published.nodes[f.headingId].metadata.motionKeyframes,undefined);
  await page.reload();panel=await selectInspector(page,heading);
  assert.equal(await panel.locator(field('trigger')).inputValue(),'scroll-progress');
  assert.equal(await panel.locator(field('scrollStart')).inputValue(),'90');
  assert.equal(await panel.locator(field('scrollEnd')).inputValue(),'20');
  await page.locator('.canvas-device-btn[data-device="mobile"]').click();
  panel=await selectInspector(page,heading);
  assert.equal(await panel.locator(field('scrollStart')).inputValue(),'90');
  assert.match(await panel.locator('[data-motion-keyframes-source]').textContent(),/örökölt/);
  f.publishFixture();
  const visitor=await f.browser.newPage({viewport:{width:1000,height:700},reducedMotion:'reduce'});
  visitor.on('pageerror',err=>errors.push(err.message));
  await visitor.goto(`${f.origin}/p/keyframes`);
  const rendered=visitor.locator(`.creator-node[data-node-id="${f.headingId}"]`);
  await rendered.waitFor({state:'attached'});
  assert.equal(await rendered.getAttribute('data-motion-keyframes'),'1');
  assert.equal((await baseline(rendered)).count,0);
  await visitor.emulateMedia({reducedMotion:'no-preference'});
  // Same actual published module with deterministic offscreen layout and an
  // authored translate; sampling must ignore the animation's own transform.
  const native=await f.browser.newPage({viewport:{width:1000,height:700},reducedMotion:'no-preference'});
  native.on('pageerror',err=>errors.push(err.message));
  await native.goto(`${f.origin}/visual-page.html`);
  const results=await native.evaluate(async timeline=>{
    const core=await import('/editor-v2/core/motion-keyframes.js');
    const root=document.createElement('main');root.style.cssText='height:2600px;position:relative';
    const node=document.createElement('button');node.className='visual-editor-node';node.dataset.nodeId='scroll-fixture';node.textContent='Always readable target';
    node.style.cssText='position:absolute;top:1300px;height:60px;width:200px;left:100px;opacity:.6;transform:translateX(12px)';
    root.append(node);document.body.replaceChildren(root);document.documentElement.style.scrollBehavior='auto';window.scrollTo(0,0);
    const top=node.getBoundingClientRect().top;
    const model={type:'button',id:'scroll-fixture',metadata:{motionKeyframes:{version:1,desktop:timeline}}};
    const cleanup=core.mountPublishedMotionKeyframes(root,{nodes:{'scroll-fixture':model}},'desktop');
    const tick=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const sample=()=>{const a=node.getAnimations().find(x=>x.constructor.name==='Animation');return {time:a?.currentTime??null,state:a?.playState??null,opacity:Number(getComputedStyle(node).opacity)};};
    const at=async fraction=>{window.scrollTo(0,Math.round(top-innerHeight*(.9-.7*fraction)));await tick();return sample();};
    await tick();const idle=sample();
    const quarter=await at(.25),threeQuarter=await at(.75),reverse=await at(.25);
    node.focus({preventScroll:true});await tick();const focused=sample();
    node.blur();await tick();const blurred=sample();
    const end=await at(1.05),again=await at(.5);
    cleanup();cleanup();await at(.4);const stopped=sample();
    return {idle,quarter,threeQuarter,reverse,focused,blurred,end,again,stopped};
  },timeline);
  for(const name of ['idle','focused','end','stopped'])assert.deepEqual(results[name],{time:null,state:null,opacity:.6});
  for(const [name,time] of [['quarter',250],['threeQuarter',750],['reverse',250],['blurred',250],['again',500]]){
    assert.equal(results[name].state,'paused');assert.ok(Math.abs(results[name].time-time)<4,name);
    assert.ok(results[name].opacity>=.15&&results[name].opacity<=.6,name);
  }
  assert.equal(results.quarter.time,results.reverse.time,'reverse scroll uses stable layout anchor');
  assert.deepEqual(errors,[]);
});

test('EDT-040 custom Bézier real Inspector graph, replay metadata, local preview, Save/reload and published native easing agree',async t=>{
  const f=await fixture(t),page=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
  page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.goto(`${f.origin}/editor-v2/index.html`);
  const heading=page.locator(`.node[data-node-id="${f.headingId}"]`);let panel=await selectInspector(page,heading);
  await panel.locator(selector('new')).click();await panel.locator(field('trigger')).selectOption('in-view-replay');
  await panel.locator(field('easing')).selectOption('custom');await panel.locator(field('duration')).fill('2000');
  assert.equal(await panel.locator('[data-motion-curve-graph]').isVisible(),true);
  assert.equal(await panel.locator('[data-motion-replay-help]').isVisible(),true);
  for(const [key,value] of Object.entries({X1:'0.25',Y1:'0.05',X2:'0.75',Y2:'0.95'}))await panel.locator(field('curve'+key)).fill(value);
  await panel.locator(field('curveX1')).fill('1.5');await panel.locator(selector('apply')).click();
  assert.match(await panel.locator('[data-motion-keyframes-status]').textContent(),/Bézier/);
  assert.notEqual(await heading.getAttribute('data-motion-keyframes'),'1');
  await panel.locator(field('curveX1')).fill('0.25');await panel.locator(selector('apply')).click();
  await heading.waitFor({state:'attached'});assert.equal((await baseline(heading)).count,0,'Apply is static');
  await page.locator('[data-motion-preview-action="play"]').click();
  await page.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().some(a=>a.constructor.name==='Animation'),f.headingId);
  const easing=await heading.evaluate(el=>el.getAnimations().find(a=>a.constructor.name==='Animation').effect.getTiming().easing);
  assert.equal(easing.replace(/\s/g,''),'cubic-bezier(0.25,0.05,0.75,0.95)');
  await page.locator('[data-motion-preview-action="stop"]').click();
  assert.equal(f.writes.length,0);await page.locator('#save').click();
  await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
  const timeline=f.draft.pages[f.pageId].nodes[f.headingId].metadata.motionKeyframes.desktop;
  assert.equal(timeline.trigger,'in-view-replay');assert.deepEqual(timeline.curve,{x1:.25,y1:.05,x2:.75,y2:.95});
  assert.equal(f.published.nodes[f.headingId].metadata.motionKeyframes,undefined,'saving does not publish');
  await page.reload();panel=await selectInspector(page,heading);
  assert.equal(await panel.locator(field('easing')).inputValue(),'custom');assert.equal(await panel.locator(field('trigger')).inputValue(),'in-view-replay');
  assert.equal(await panel.locator(field('curveY1')).inputValue(),'0.05');
  f.publishFixture();const visitor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
  visitor.on('pageerror',err=>errors.push(err.message));await visitor.goto(`${f.origin}/p/keyframes`);
  const rendered=visitor.locator(`.creator-node[data-node-id="${f.headingId}"]`);await rendered.waitFor({state:'attached'});
  await visitor.waitForFunction(id=>document.querySelector(`.creator-node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().some(a=>a.constructor.name==='Animation'),f.headingId);
  const publishedEasing=await rendered.evaluate(el=>el.getAnimations().find(a=>a.constructor.name==='Animation').effect.getTiming().easing);
  assert.equal(publishedEasing.replace(/\s/g,''),easing.replace(/\s/g,''));
  await visitor.emulateMedia({reducedMotion:'reduce'});
  await visitor.waitForFunction(id=>document.querySelector(`.creator-node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().length===0,f.headingId);
  assert.equal((await baseline(rendered)).opacity,'0.5');assert.deepEqual(errors,[]);
});

test('EDT-040 real Chromium explicit viewport replay re-enters after cooldown but cancels when hidden or focused',async t=>{
  const f=await fixture(t),page=await f.browser.newPage({reducedMotion:'no-preference',viewport:{width:1000,height:700}});
  await page.goto(`${f.origin}/visual-page.html`);
  const result=await page.evaluate(async()=>{
    const keyframes=await import('/editor-v2/core/motion-keyframes.js');
    const root=document.createElement('main');root.style.cssText='height:2600px;position:relative';
    const node=document.createElement('button');node.className='visual-editor-node';node.dataset.nodeId='test';node.textContent='Target';
    node.style.cssText='position:absolute;top:1500px;opacity:.6;transform:translateX(12px)';root.append(node);document.body.replaceChildren(root);document.documentElement.style.scrollBehavior='auto';window.scrollTo(0,0);
    const timeline={...keyframes.defaultMotionKeyframes(),trigger:'in-view-replay',duration:1000,easing:'custom',curve:{x1:0,y1:0,x2:1,y2:1}};
    const model={type:'button',id:'test',metadata:{motionKeyframes:{version:1,desktop:timeline}}};
    const cleanup=keyframes.mountPublishedMotionKeyframes(root,{nodes:{test:model}},'desktop');
    const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const settle=async expect=>{for(let i=0;i<30&&node.getAnimations().length!==expect;i++)await sleep(25);return node.getAnimations().length;};
    await sleep(100);const idle=node.getAnimations().length;
    window.scrollTo(0,1300);const first=await settle(1);
    window.scrollTo(0,0);const exit=await settle(0);
    window.scrollTo(0,1300);await sleep(200);const tooSoon=node.getAnimations().length;
    window.scrollTo(0,0);await sleep(keyframes.MOTION_REPLAY_LIMITS.minInterval+100);
    window.scrollTo(0,1300);const second=await settle(1);
    node.focus();const focused=await settle(0);
    node.blur();const opacity=getComputedStyle(node).opacity;cleanup();cleanup();
    return {idle,first,exit,tooSoon,second,focused,opacity};
  });
  assert.deepEqual(result,{idle:0,first:1,exit:0,tooSoon:0,second:1,focused:0,opacity:'0.6'});
});

test('EDT-040 real Inspector segment curves and finite alternate playback round-trip with the same native Canvas and Public timing',async t=>{
  const f=await fixture(t),page=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
  page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.goto(`${f.origin}/editor-v2/index.html`);
  const heading=page.locator(`.node[data-node-id="${f.headingId}"]`);let panel=await selectInspector(page,heading,{layerId:f.headingId});
  const frame=index=>panel.locator(`[data-motion-keyframe-index="${index}"]`);
  await panel.locator(selector('new')).click();
  await panel.locator(field('duration')).fill('600');
  await panel.locator(field('delay')).fill('100');
  await panel.locator(field('iterations')).selectOption('3');
  await panel.locator(field('direction')).selectOption('alternate');
  await frame(0).locator(selector('insert-after')).click();
  await frame(0).locator(field('segmentEasing')).selectOption('custom');
  await frame(1).locator(field('segmentEasing')).selectOption('linear');
  assert.equal(await frame(0).locator('[data-motion-segment-curve-graph]').isVisible(),true);
  assert.equal(await frame(1).locator('[data-motion-segment-curve-graph]').isVisible(),false);
  assert.equal(await frame(2).locator(field('segmentEasing')).count(),0,'no outgoing terminal segment');
  for(const [key,value] of Object.entries({X1:'0.25',Y1:'0.05',X2:'0.75',Y2:'0.95'}))await frame(0).locator(field('segmentCurve'+key)).fill(value);
  await panel.locator(field('duration')).fill('1000');await panel.locator(selector('apply')).click();
  assert.match(await panel.locator('[data-motion-keyframes-status]').textContent(),/2000 ms/);
  assert.notEqual(await heading.getAttribute('data-motion-keyframes'),'1');
  await panel.locator(field('duration')).fill('600');await panel.locator(selector('apply')).click();
  assert.equal((await baseline(heading)).count,0,'Apply is static');
  const scrub=page.locator('[data-motion-preview-action="scrub"]');await scrub.waitFor({state:'visible'});
  await scrub.evaluate(el=>{el.value='50';el.dispatchEvent(new Event('input',{bubbles:true}));});
  const readTiming=el=>{
    const a=el.getAnimations().find(x=>x.constructor.name==='Animation'),timing=a.effect.getTiming();
    return {duration:timing.duration,delay:timing.delay,iterations:timing.iterations,direction:timing.direction,easing:timing.easing,fill:timing.fill,
      curves:a.effect.getKeyframes().slice(0,-1).map(frame=>frame.easing.replace(/\s/g,'')),time:a.currentTime,state:a.playState};
  };
  const expected={duration:600,delay:100,iterations:3,direction:'alternate',easing:'linear',fill:'none',curves:['cubic-bezier(0.25,0.05,0.75,0.95)','linear']};
  const {time,state,...canvas}=await heading.evaluate(readTiming);
  assert.deepEqual(canvas,expected);assert.equal(time,1000);assert.equal(state,'paused');
  await page.locator('[data-motion-preview-action="stop"]').click();assert.equal((await baseline(heading)).opacity,'0.5');
  assert.equal(f.writes.length,0);await page.locator('#save').click();
  await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
  const timeline=f.draft.pages[f.pageId].nodes[f.headingId].metadata.motionKeyframes.desktop;
  assert.deepEqual(timeline.playback,{iterations:3,direction:'alternate'});
  assert.deepEqual(timeline.frames[0].segment,{easing:'custom',curve:{x1:.25,y1:.05,x2:.75,y2:.95}});
  assert.equal(f.published.nodes[f.headingId].metadata.motionKeyframes,undefined,'Save is not Publish');
  await page.reload();panel=await selectInspector(page,heading,{layerId:f.headingId});
  assert.equal(await panel.locator(field('iterations')).inputValue(),'3');
  assert.equal(await panel.locator(field('direction')).inputValue(),'alternate');
  assert.equal(await frame(0).locator(field('segmentCurveY1')).inputValue(),'0.05');
  assert.equal(await frame(1).locator(field('segmentEasing')).inputValue(),'linear');
  f.publishFixture();const visitor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
  visitor.on('pageerror',err=>errors.push(err.message));await visitor.goto(`${f.origin}/p/keyframes`);
  const rendered=visitor.locator(`.creator-node[data-node-id="${f.headingId}"]`);
  await visitor.waitForFunction(id=>document.querySelector(`.creator-node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().some(a=>a.constructor.name==='Animation'),f.headingId);
  const {time:publicTime,state:publicState,...published}=await rendered.evaluate(readTiming);
  assert.deepEqual(published,expected);assert.ok(publicTime>=0);assert.equal(publicState,'running');
  await visitor.emulateMedia({reducedMotion:'reduce'});await visitor.waitForFunction(id=>document.querySelector(`.creator-node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().length===0,f.headingId);
  assert.equal((await baseline(rendered)).opacity,'0.5');assert.deepEqual(errors,[]);
});

test('EDT-040 real mouse/keyboard keyframe marker authoring clamps, cancels and applies one undoable exact retiming to shared and native timelines',async t=>{
  const f=await fixture(t,{multi:true,shared:true}),page=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
  page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.goto(`${f.origin}/editor-v2/index.html`);
  const heading=page.locator(`.node[data-node-id="${f.headingId}"]`);let panel=await selectInspector(page,heading,{layerId:f.headingId});
  const frame=index=>panel.locator(`[data-motion-keyframe-index="${index}"]`),marker=index=>panel.locator(`[data-motion-keyframe-marker="${index}"]`);
  // Establish two interior anchors in the model before exercising a separate
  // retiming transaction, so Undo must restore the original positions.
  await panel.locator(field('easing')).selectOption('linear');
  await frame(0).locator(selector('insert-after')).click();await frame(1).locator(selector('insert-after')).click();
  await frame(1).locator(field('x')).fill('18');await frame(1).locator(field('segmentEasing')).selectOption('linear');
  await panel.locator(selector('apply')).click();await marker(1).waitFor({state:'visible'});
  assert.equal(await marker(1).getAttribute('aria-valuenow'),'50');assert.equal(await marker(1).getAttribute('aria-valuemax'),'74');
  assert.equal(await panel.locator('[data-motion-keyframe-marker]').count(),2,'0/100 endpoints remain fixed');
  assert.equal(await marker(1).getAttribute('role'),'slider');assert.equal(await marker(1).getAttribute('aria-label'),'2. kulcskocka pozíciója');
  const beginDrag=async(delta)=>{
    const handle=marker(1),rail=panel.locator('[data-motion-keyframe-rail="1"]');await handle.scrollIntoViewIfNeeded();
    const h=await handle.boundingBox(),r=await rail.boundingBox();
    assert.ok(h.width>=44&&h.height>=44&&r.width>100);
    const x=h.x+h.width/2,y=h.y+h.height/2;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+delta*r.width/100,y,{steps:5});
  };
  await beginDrag(20);assert.equal(await frame(1).locator(field('offset')).inputValue(),'70');assert.equal(await marker(1).getAttribute('aria-valuenow'),'70');
  await page.keyboard.press('Escape');await page.mouse.up();assert.equal(await frame(1).locator(field('offset')).inputValue(),'50');
  assert.match(await panel.locator('[data-motion-keyframes-status]').textContent(),/megszakítva/);
  await beginDrag(35);await page.mouse.up();assert.equal(await frame(1).locator(field('offset')).inputValue(),'74','cannot cross the next 75% anchor');
  assert.equal(await marker(1).evaluate(el=>document.activeElement===el),true);
  await marker(1).press('Home');assert.equal(await frame(1).locator(field('offset')).inputValue(),'1');
  await marker(1).press('PageUp');assert.equal(await frame(1).locator(field('offset')).inputValue(),'11');
  await marker(1).press('Shift+ArrowRight');assert.equal(await frame(1).locator(field('offset')).inputValue(),'21');
  await marker(1).press('End');assert.equal(await frame(1).locator(field('offset')).inputValue(),'74');
  await marker(1).press('ArrowLeft');assert.equal(await frame(1).locator(field('offset')).inputValue(),'73');
  await panel.locator(selector('discard')).click();assert.equal(await marker(1).getAttribute('aria-valuenow'),'50','explicit discard restores the applied timeline');
  // Typed invalid topology also fails close; no implicit snapping/coercion.
  await frame(1).locator(field('offset')).fill('75');assert.equal(await marker(1).getAttribute('aria-disabled'),'true');
  await panel.locator(selector('apply')).click();assert.match(await panel.locator('[data-motion-keyframes-status]').textContent(),/egyediek/);
  await frame(1).locator(field('offset')).fill('50');
  await beginDrag(15);await page.mouse.up();
  assert.equal(await frame(1).locator(field('offset')).inputValue(),'65');
  assert.equal((await baseline(heading)).count,0,'marker drafting never auto-animates the canvas');
  assert.equal(f.writes.length,0);await panel.locator(selector('apply')).click();
  await page.locator('#undo').click();await marker(1).waitFor({state:'visible'});assert.equal(await marker(1).getAttribute('aria-valuenow'),'50');
  await page.locator('#redo').click();await marker(1).waitFor({state:'visible'});assert.equal(await marker(1).getAttribute('aria-valuenow'),'65');
  assert.equal(await frame(1).locator(field('x')).inputValue(),'18');assert.equal(await frame(1).locator(field('segmentEasing')).inputValue(),'linear');
  // Real shared timeline derives precise absolute time from committed offset.
  await openLayers(page);
  await page.locator(`#layersTree .layer-row[data-node-id="${f.targetId}"]`).click();
  await page.locator(`#layersTree .layer-row[data-node-id="${f.headingId}"]`).click({modifiers:['Control']});
  if(await page.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await page.locator('#openInspector').click();
  const shared=page.locator('[data-shared-motion-timeline]');await shared.waitFor({state:'visible'});
  const seek=shared.locator('[data-shared-motion-seek]'),markers=shared.locator('[data-shared-motion-marker]');
  await markers.selectOption({label:'1. Keyframe heading · 65% · 1320 ms'});assert.equal(await seek.inputValue(),'1320');
  const sharedEffect=await heading.evaluate(el=>{const a=el.getAnimations().find(x=>x.constructor.name==='Animation');return {time:a.currentTime,offsets:a.effect.getKeyframes().map(k=>k.offset)}});
  assert.deepEqual(sharedEffect,{time:1320,offsets:[0,.65,.75,1]});await shared.locator('[data-shared-motion-action="stop"]').click();
  assert.equal(f.writes.length,0);await page.locator('#save').click();
  await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
  const timeline=f.draft.pages[f.pageId].nodes[f.headingId].metadata.motionKeyframes.desktop;
  assert.deepEqual(timeline.frames.map(k=>[k.offset,k.x]),[[0,16],[65,18],[75,4],[100,0]]);
  assert.equal(f.published.nodes[f.headingId].metadata.motionKeyframes.desktop.frames.length,2,'applied retiming and Save do not alter the published snapshot');
  await page.reload();panel=await selectInspector(page,heading,{layerId:f.headingId});
  assert.equal(await marker(1).getAttribute('aria-valuenow'),'65');
  f.publishFixture();const visitor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
  visitor.on('pageerror',err=>errors.push(err.message));await visitor.goto(`${f.origin}/p/keyframes`);
  const rendered=visitor.locator(`.creator-node[data-node-id="${f.headingId}"]`);
  await visitor.waitForFunction(id=>document.querySelector(`.creator-node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().some(a=>a.constructor.name==='Animation'),f.headingId);
  assert.deepEqual(await rendered.evaluate(el=>el.getAnimations().find(a=>a.constructor.name==='Animation').effect.getKeyframes().map(k=>k.offset)),[0,.65,.75,1]);
  await visitor.emulateMedia({reducedMotion:'reduce'});await visitor.waitForFunction(id=>document.querySelector(`.creator-node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().length===0,f.headingId);
  assert.equal((await baseline(rendered)).opacity,'0.5');assert.deepEqual(errors,[]);
});
