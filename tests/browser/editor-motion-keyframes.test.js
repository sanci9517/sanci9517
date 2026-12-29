import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright';
import { createDocument } from '../../public/editor-v2/core/schema.js';
import { createEditorState, activePage } from '../../public/editor-v2/core/state.js';
import { execute } from '../../public/editor-v2/core/commands.js';
import { defaultMotionKeyframes, patchMotionKeyframes, neutralMotionFrame } from '../../public/editor-v2/core/motion-keyframes.js';

const launch = () => chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || (process.env.CI ? undefined : '/usr/bin/chromium'), args: ['--no-sandbox'] });
async function fixture(t, {multi = false,shared=false,retime=false,named=false,sequence=false,filter=false,gradient=false,pivot=false} = {}) {
  const state = createEditorState(createDocument());
  const pageId = state.document.activePageId;
  execute(state, { type: 'element.add', payload: { type: 'heading', parentId: activePage(state).rootId, name: 'Keyframe heading' } });
  const headingId = state.selection.primaryId;
  execute(state, { type: 'content.properties.set', payload: { nodeId: headingId, patch: { text: 'Readable keyframes', level: '2' } } });
  const heading = activePage(state).nodes[headingId];
  if(!pivot)Object.assign(heading.responsive.desktop, { opacity: '0.5', scale: '1.05', rotate: '4deg', animationName: 'sanci-entry-left' });
  let targetId=null;
  if(multi){
    const timeline=defaultMotionKeyframes();timeline.frames[0].x=16;timeline.delay=150;if(shared)timeline.duration=1800;if(sequence){timeline.duration=800;timeline.playback={iterations:1,direction:'normal',speed:2};timeline.frames[0].label='First cue';}if(retime)timeline.frames.splice(1,0,{...neutralMotionFrame(35),x:8});
    execute(state,{type:'motion.keyframes.set',payload:{nodeId:headingId,device:'desktop',value:timeline}});
    execute(state,{type:'element.add',payload:{type:'text',parentId:activePage(state).rootId,name:'Timeline target'}});
    targetId=state.selection.primaryId;
    execute(state,{type:'content.properties.set',payload:{nodeId:targetId,patch:{text:'Target content'}}});
    if(shared){const target=defaultMotionKeyframes();target.duration=sequence?1000:2000;target.delay=0;target.easing='linear';target.frames[0].x=-18;if(retime)target.frames.splice(1,0,{...neutralMotionFrame(40),x:-9});execute(state,{type:'motion.keyframes.set',payload:{nodeId:targetId,device:'desktop',value:target}});}
  }
  if(filter){
    execute(state,{type:'element.add',payload:{type:'icon',parentId:activePage(state).rootId,name:'Filter icon'}});
    targetId=state.selection.primaryId;
    Object.assign(activePage(state).nodes[targetId].responsive.desktop,{width:'90px',height:'70px'});
  }
  if(gradient){
    execute(state,{type:'element.add',payload:{type:'spacer',parentId:activePage(state).rootId,name:'Gradient spacer'}});targetId=state.selection.primaryId;
    Object.assign(activePage(state).nodes[targetId].responsive.desktop,{width:'120px',height:'64px'});
  }
  const draft = structuredClone(state.document);
  let published = structuredClone(activePage(state));
  let revision = 1;const writes=[];
  let owner='motion-user-a';const accountPresets=new Map(),preferenceWrites=[];const account=()=>{if(!accountPresets.has(owner))accountPresets.set(owner,{list:[],revision:0});return accountPresets.get(owner)};

  const root = resolve(import.meta.dirname, '../../public');
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const json = data => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(data)); };
    if(named&&url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:owner,role:'admin',email:owner+'@example.test'}}});
    if(named&&url.pathname==='/api/admin/editor/preferences'){
      const payload=()=>({version:1,ownerUserId:owner,paletteFavoriteTypes:[],templateFavoriteIds:[],recentTemplateIds:[],customDevicePresets:[],workspace:null,layerTreeByPage:{},canvasAlignment:null,namedMotionPresets:account().list,revisions:{paletteFavoriteTypes:0,templateFavoriteIds:0,recentTemplateIds:0,workspace:0,layerTreeByPage:0,canvasAlignment:0,customDevicePresets:0,namedMotionPresets:account().revision}});
      if(req.method==='GET')return json({ok:true,data:payload()});let body='';for await(const chunk of req)body+=chunk;const request=JSON.parse(body);if(!Object.hasOwn(request,'namedMotionPresets'))return json({ok:true,data:payload()});preferenceWrites.push(request);
      if(request.ownerUserId!==owner){res.statusCode=409;return json({ok:false,error:{code:'PREFERENCES_OWNER_CHANGED'}})}
      if(request.baseRevisions?.namedMotionPresets!==account().revision){res.statusCode=409;return json({ok:false,error:{code:'PREFERENCES_CONFLICT'},data:payload()})}
      account().list=structuredClone(request.namedMotionPresets);account().revision++;return json({ok:true,data:payload()});
    }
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
  return { browser, origin, draft, pageId, headingId, targetId,writes,preferenceWrites,accountPresets,switchOwner(value){owner=value;},bumpPreference(){account().revision++;},get published() { return published; }, publishFixture() { published = structuredClone(draft.pages[pageId]); } };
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
  assert.equal(await panel.locator('.shared-motion-marker').count(),4);
  const measure=()=>panel.locator('.shared-motion-scroll').evaluate(el=>({viewport:el.clientWidth,scrollWidth:el.scrollWidth,track:el.querySelector('[data-shared-motion-tracks]').getBoundingClientRect().width,strip:el.querySelector('.shared-motion-strip').getBoundingClientRect().width}));
  const baseWidth=await measure();assert.ok(baseWidth.track>0);
  for(const factor of [2,4,8]){
    await zoom.selectOption(String(factor));
    const measured=await measure();
    assert.ok(Math.abs(measured.track/baseWidth.track-factor)<0.05,JSON.stringify({factor,baseWidth,measured}));
    assert.ok(measured.strip>baseWidth.strip*factor*0.9);
    assert.ok(measured.scrollWidth>measured.viewport);
    assert.ok(Math.abs(measured.viewport-baseWidth.viewport)<=2,'zoom does not widen the Inspector');
  }
  await zoom.selectOption('1');assert.ok(Math.abs((await measure()).track-baseWidth.track)<=2);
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

test('EDT-040 real Inspector multi-frame selection shifts, copies and removes a group in one responsive draft/Undo step',async t=>{
  const f=await fixture(t,{multi:true}),page=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
  page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.goto(`${f.origin}/editor-v2/index.html`);
  const heading=page.locator(`.node[data-node-id="${f.headingId}"]`);let panel=await selectInspector(page,heading,{layerId:f.headingId});
  const frame=index=>panel.locator(`[data-motion-keyframe-index="${index}"]`),check=index=>panel.locator(`[data-motion-keyframe-select="${index}"]`);
  const offsets=()=>panel.locator(field('offset')).evaluateAll(inputs=>inputs.map(input=>input.valueAsNumber));
  await panel.locator(field('duration')).fill('1800');
  await frame(0).locator(selector('insert-after')).click();await frame(1).locator(selector('insert-after')).click();
  await frame(1).locator(field('x')).fill('18');await frame(1).locator(field('segmentEasing')).selectOption('linear');
  await frame(2).locator(field('x')).fill('-12');await frame(2).locator(field('segmentEasing')).selectOption('ease-in');
  await panel.locator(selector('apply')).click();await check(1).waitFor({state:'visible'});
  assert.deepEqual(await offsets(),[0,50,75,100]);
  assert.equal(await panel.locator('[data-motion-keyframe-select]').count(),2,'only interior frames can be selected');
  assert.equal(await panel.locator(selector('batch-shift')).isDisabled(),true);
  await check(1).check();await check(2).focus();await page.keyboard.press('Space');
  assert.equal(await check(1).isChecked(),true);assert.equal(await check(2).isChecked(),true);
  assert.match(await panel.locator('[data-motion-keyframe-batch-status]').textContent(),/Kijelölve: 2.*-49 – 24/);
  assert.equal(await panel.locator('[data-motion-keyframe-marker="1"]').getAttribute('data-motion-batch-selected'),'true');
  await panel.locator(field('batchShift')).fill('30');assert.equal(await panel.locator(selector('batch-shift')).isDisabled(),true);
  await panel.locator(field('batchShift')).fill('-10');await panel.locator(selector('batch-shift')).click();
  assert.deepEqual(await offsets(),[0,40,65,100]);assert.equal(await check(1).isChecked(),true);assert.equal(await check(2).isChecked(),true);
  await panel.locator(field('batchAnchor')).fill('40');assert.equal(await panel.locator(selector('batch-duplicate')).isDisabled(),true);
  await panel.locator(field('batchAnchor')).fill('10');await panel.locator(selector('batch-duplicate')).click();
  assert.deepEqual(await offsets(),[0,10,35,40,65,100]);
  assert.equal(await check(1).isChecked(),true);assert.equal(await check(2).isChecked(),true);assert.equal(await check(3).isChecked(),false);
  assert.equal(await frame(1).locator(field('x')).inputValue(),'18');assert.equal(await frame(1).locator(field('segmentEasing')).inputValue(),'linear');
  assert.equal(await frame(2).locator(field('x')).inputValue(),'-12');assert.equal(await frame(2).locator(field('segmentEasing')).inputValue(),'ease-in');
  await panel.locator(selector('batch-remove')).click();assert.deepEqual(await offsets(),[0,40,65,100]);
  assert.equal(await check(1).isChecked(),false);assert.equal(await check(2).isChecked(),false);
  await panel.locator(selector('batch-all')).click();
  await panel.locator(field('batchAnchor')).fill('70');await panel.locator(selector('batch-duplicate')).click();
  assert.deepEqual(await offsets(),[0,40,65,70,95,100]);
  await panel.locator(selector('batch-all')).click();assert.equal(await panel.locator(selector('batch-duplicate')).isDisabled(),true,'six stored frames plus four selected copies exceeds eight');
  await panel.locator(selector('batch-clear')).click();assert.equal(await panel.locator(selector('batch-remove')).isDisabled(),true);
  assert.equal(f.writes.length,0);assert.equal((await baseline(heading)).count,0);
  await panel.locator(selector('apply')).click();await check(4).waitFor({state:'visible'});
  await page.locator('#undo').click();await frame(3).waitFor({state:'visible'});assert.deepEqual(await offsets(),[0,50,75,100]);
  await page.locator('#redo').click();await check(4).waitFor({state:'visible'});assert.deepEqual(await offsets(),[0,40,65,70,95,100]);
  assert.equal(f.writes.length,0);await page.locator('#save').click();
  await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
  const timeline=f.draft.pages[f.pageId].nodes[f.headingId].metadata.motionKeyframes.desktop;
  assert.deepEqual(timeline.frames.map(k=>[k.offset,k.x]),[[0,16],[40,18],[65,-12],[70,18],[95,-12],[100,0]]);
  assert.equal(f.published.nodes[f.headingId].metadata.motionKeyframes.desktop.frames.length,2,'Apply and Save are distinct from publishing');
  await page.reload();panel=await selectInspector(page,heading,{layerId:f.headingId});
  assert.deepEqual(await offsets(),[0,40,65,70,95,100]);assert.equal(await check(4).isChecked(),false,'local selection is not persisted');
  f.publishFixture();const visitor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
  visitor.on('pageerror',err=>errors.push(err.message));await visitor.goto(`${f.origin}/p/keyframes`);
  const rendered=visitor.locator(`.creator-node[data-node-id="${f.headingId}"]`);
  await visitor.waitForFunction(id=>document.querySelector(`.creator-node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().some(a=>a.constructor.name==='Animation'),f.headingId);
  assert.deepEqual(await rendered.evaluate(el=>el.getAnimations().find(a=>a.constructor.name==='Animation').effect.getKeyframes().map(k=>k.offset)),[0,.4,.65,.7,.95,1]);
  await visitor.emulateMedia({reducedMotion:'reduce'});await visitor.waitForFunction(id=>document.querySelector(`.creator-node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().length===0,f.headingId);
  assert.equal((await baseline(rendered)).opacity,'0.5');assert.deepEqual(errors,[]);
});

test('EDT-040 M4 real Inspector transfers a data-only timeline between elements without applying or publishing until explicit operations',async t=>{
  const f=await fixture(t,{multi:true}),page=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
  page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.goto(`${f.origin}/editor-v2/index.html`);
  const source=page.locator(`.node[data-node-id="${f.headingId}"]`),target=page.locator(`.node[data-node-id="${f.targetId}"]`);
  let panel=await selectInspector(page,source,{layerId:f.headingId});
  const transfer=()=>panel.locator('[data-motion-timeline-transfer]'),status=()=>panel.locator('[data-motion-timeline-transfer-status]');
  const openTransfer=async()=>{if(!await transfer().evaluate(el=>el.open))await transfer().locator('summary').click();};
  await openTransfer();await panel.locator(field('duration')).fill('1800');
  await panel.locator(selector('transfer-export')).click();
  const json=await panel.locator(field('transferText')).inputValue(),data=JSON.parse(json);
  assert.deepEqual(Object.keys(data),['kind','version','timeline']);assert.equal(data.version,1);assert.equal(data.timeline.duration,1800);
  assert.equal(data.timeline.frames[0].x,16);assert.equal(await panel.locator(field('transferText')).evaluate(el=>el.selectionStart===0&&el.selectionEnd===el.value.length),true);
  assert.equal(f.writes.length,0);assert.equal((await baseline(source)).count,0);
  panel=await selectInspector(page,target,{layerId:f.targetId});await openTransfer();
  assert.equal(await panel.locator(field('transferText')).inputValue(),'','no implicit transfer or global clipboard');
  assert.equal(await panel.locator(selector('transfer-export')).isDisabled(),true);
  await panel.locator(field('transferText')).fill(JSON.stringify({...data,siteId:'private'}));await panel.locator(selector('transfer-import')).click();
  assert.match(await status().textContent(),/ismeretlen idővonal-átviteli formátum/);assert.equal(await panel.locator(field('duration')).count(),0);
  assert.notEqual(await target.getAttribute('data-motion-keyframes'),'1');
  await panel.locator(field('transferText')).fill(json);await panel.locator(selector('transfer-import')).click();
  assert.equal(await panel.locator(field('duration')).inputValue(),'1800');assert.match(await status().textContent(),/Még nincs alkalmazva/);
  assert.notEqual(await target.getAttribute('data-motion-keyframes'),'1');assert.equal(f.writes.length,0);
  await panel.locator(selector('apply')).click();await page.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.dataset.motionKeyframes==='1',f.targetId);
  assert.equal((await baseline(target)).count,0);
  await page.locator('#undo').click();await page.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.dataset.motionKeyframes!=='1',f.targetId);
  await page.locator('#redo').click();await page.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.dataset.motionKeyframes==='1',f.targetId);
  assert.equal(f.writes.length,0);await page.locator('#save').click();await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
  const saved=f.draft.pages[f.pageId];assert.equal(saved.nodes[f.headingId].metadata.motionKeyframes.desktop.duration,600,'exporting local edited values did not change the source');
  assert.deepEqual(saved.nodes[f.targetId].metadata.motionKeyframes.desktop,data.timeline);assert.equal(f.published.nodes[f.targetId].metadata.motionKeyframes,undefined,'Save is not Publish');
  await page.reload();panel=await selectInspector(page,target,{layerId:f.targetId});await openTransfer();
  await panel.locator(selector('transfer-export')).click();assert.equal(await panel.locator(field('transferText')).inputValue(),json,'reload preserves the exact transferred payload');
  f.publishFixture();const visitor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
  visitor.on('pageerror',err=>errors.push(err.message));await visitor.goto(`${f.origin}/p/keyframes`);
  const rendered=visitor.locator(`.creator-node[data-node-id="${f.targetId}"]`);
  await visitor.waitForFunction(id=>document.querySelector(`.creator-node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().some(a=>a.constructor.name==='Animation'),f.targetId);
  assert.equal(await rendered.evaluate(el=>el.getAnimations().find(a=>a.constructor.name==='Animation').effect.getTiming().duration),1800);
  await visitor.emulateMedia({reducedMotion:'reduce'});await visitor.waitForFunction(id=>document.querySelector(`.creator-node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().length===0,f.targetId);
  assert.match(await rendered.textContent(),/Target content/);assert.deepEqual(errors,[]);
});

test('EDT-040 M1/M2 real factory gallery searches, previews only a miniature, then applies an editable preset to the Canvas and published snapshot',async t=>{
  const f=await fixture(t,{multi:true}),page=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
  page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.goto(`${f.origin}/editor-v2/index.html`);
  const source=page.locator(`.node[data-node-id="${f.headingId}"]`),target=page.locator(`.node[data-node-id="${f.targetId}"]`);
  let panel=await selectInspector(page,target,{layerId:f.targetId});
  const gallery=()=>panel.locator('[data-motion-factory-gallery]'),status=()=>panel.locator('[data-motion-preset-status]'),sample=()=>panel.locator('[data-motion-preset-sample]'),choice=()=>panel.locator(field('presetChoice'));
  const openGallery=async()=>{if(!await gallery().evaluate(el=>el.open))await gallery().locator('summary').click();};
  const preview=()=>panel.locator(selector('preset-preview')),stop=()=>panel.locator(selector('preset-stop')),load=()=>panel.locator(selector('preset-load'));
  await openGallery();assert.equal(await choice().locator('option').count(),17);assert.equal(await choice().locator('option[value="horizontal-drift"]').count(),1);assert.equal(await choice().locator('option[value="corner-pivot"]').count(),1);assert.equal(await choice().inputValue(),'fade-in');assert.equal(await stop().isDisabled(),true);
  await panel.locator(field('presetCategory')).selectOption('attention');assert.equal(await choice().locator('option').count(),8);assert.equal(await choice().locator('option[value="corner-pivot"]').count(),1);
  await panel.locator(field('presetQuery')).fill('kettoS pulzus');assert.equal(await choice().inputValue(),'double-pulse');assert.equal(await choice().locator('option').count(),1);
  assert.match(await panel.locator('[data-motion-preset-info]').textContent(),/1000 ms, 3 kulcskocka/);
  await panel.locator(field('presetCategory')).selectOption('entrance');assert.equal(await load().isDisabled(),true);assert.equal(await preview().isDisabled(),true);
  await panel.locator(field('presetCategory')).selectOption('attention');assert.equal(await load().isDisabled(),false);
  // Preview never begins automatically, and only the decorative sample moves.
  assert.equal(await sample().evaluate(el=>el.getAnimations().length),0);
  await preview().click();await page.waitForFunction(()=>document.querySelector('[data-motion-preset-sample]')?.getAnimations().length===1);
  assert.deepEqual(await sample().evaluate(el=>({iterations:el.getAnimations()[0].effect.getTiming().iterations,duration:el.getAnimations()[0].effect.getTiming().duration})),{iterations:2,duration:500});
  assert.equal((await baseline(target)).count,0);assert.equal((await baseline(source)).count,0);assert.equal(f.writes.length,0);assert.notEqual(await target.getAttribute('data-motion-keyframes'),'1');
  await stop().click();assert.equal(await sample().evaluate(el=>el.getAnimations().length),0);
  // Changing the search tears down an active preview instead of animating stale catalog selection.
  await preview().click();await panel.locator(field('presetQuery')).fill('lebeges');assert.equal(await sample().evaluate(el=>el.getAnimations().length),0);
  await panel.locator(field('presetQuery')).fill('kettoS pulzus');await preview().click();
  await page.waitForFunction(()=>document.querySelector('[data-motion-preset-status]')?.textContent.includes('befejeződött'));
  assert.equal(await sample().evaluate(el=>el.getAnimations().length),0);
  await preview().click();await page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));assert.equal(await sample().evaluate(el=>el.getAnimations().length),0);
  await preview().click();await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>document.querySelector('[data-motion-preset-sample]')?.getAnimations().length===0);
  await preview().click();assert.match(await status().textContent(),/csökkentett mozgás/i);assert.equal(await sample().evaluate(el=>el.getAnimations().length),0);
  await page.emulateMedia({reducedMotion:'no-preference'});await preview().click();await gallery().locator('summary').click();await page.waitForFunction(()=>document.querySelector('[data-motion-preset-sample]')?.getAnimations().length===0);
  await openGallery();await preview().click();const staleSample=await sample().elementHandle();
  panel=await selectInspector(page,source,{layerId:f.headingId});await page.waitForFunction(el=>!el.isConnected&&el.getAnimations().length===0,staleSample);await staleSample.dispose();
  // New panel has a fresh catalog filter; no stale sample or selected ID.
  panel=await selectInspector(page,target,{layerId:f.targetId});await openGallery();assert.equal(await panel.locator(field('presetQuery')).inputValue(),'');assert.equal(await choice().inputValue(),'fade-in');
  await panel.locator(field('presetCategory')).selectOption('attention');await choice().selectOption('double-pulse');await load().click();
  assert.equal(await panel.locator(field('duration')).inputValue(),'500');assert.equal(await panel.locator(field('iterations')).inputValue(),'2');assert.match(await status().textContent(),/még nincs alkalmazva/);
  assert.notEqual(await target.getAttribute('data-motion-keyframes'),'1');assert.equal(f.writes.length,0);
  await panel.locator(field('duration')).fill('850');await panel.locator(selector('apply')).click();await page.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.dataset.motionKeyframes==='1',f.targetId);
  assert.equal((await baseline(target)).count,0);
  await page.locator('#undo').click();await page.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.dataset.motionKeyframes!=='1',f.targetId);
  await page.locator('#redo').click();await page.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.dataset.motionKeyframes==='1',f.targetId);
  assert.equal(f.writes.length,0);await page.locator('#save').click();await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
  const stored=f.draft.pages[f.pageId].nodes[f.targetId].metadata.motionKeyframes.desktop;
  assert.equal(stored.duration,850);assert.deepEqual(stored.playback,{iterations:2,direction:'normal'});assert.equal(stored.frames[1].scale,1.04);
  assert.equal(f.published.nodes[f.targetId].metadata.motionKeyframes,undefined,'Save is not Publish');
  await page.reload();panel=await selectInspector(page,target,{layerId:f.targetId});assert.equal(await panel.locator(field('duration')).inputValue(),'850');assert.equal(await panel.locator(field('iterations')).inputValue(),'2');
  f.publishFixture();const visitor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});
  visitor.on('pageerror',err=>errors.push(err.message));await visitor.goto(`${f.origin}/p/keyframes`);
  const rendered=visitor.locator(`.creator-node[data-node-id="${f.targetId}"]`);
  await visitor.waitForFunction(id=>document.querySelector(`.creator-node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().some(a=>a.constructor.name==='Animation'),f.targetId);
  assert.deepEqual(await rendered.evaluate(el=>{const effect=el.getAnimations().find(a=>a.constructor.name==='Animation').effect,timing=effect.getTiming();return {iterations:timing.iterations,duration:timing.duration,offsets:effect.getKeyframes().map(k=>k.offset)};}),{iterations:2,duration:850,offsets:[0,.5,1]});
  await visitor.emulateMedia({reducedMotion:'reduce'});await visitor.waitForFunction(id=>document.querySelector(`.creator-node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().length===0,f.targetId);
  assert.match(await rendered.textContent(),/Target content/);assert.deepEqual(errors,[]);
});


test('EDT-040 shared row marker authoring stages independent offsets, atomically applies mobile override, undoes and publishes',async t=>{
 const f=await fixture(t,{multi:true,shared:true,retime:true});
 const editor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});editor.setDefaultTimeout(10000);const errors=[];editor.on('pageerror',err=>errors.push(err.message));
 await editor.goto(f.origin+'/editor-v2/index.html');await openLayers(editor);
 const source=editor.locator(`#layersTree .layer-row[data-node-id="${f.headingId}"]`),target=editor.locator(`#layersTree .layer-row[data-node-id="${f.targetId}"]`);
 const choose=async()=>{await target.click();await source.click({modifiers:['Control']});if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();};
 await choose();await editor.locator('.canvas-devices [data-device="mobile"]').click();
 const panel=editor.locator('[data-shared-motion-timeline]');await panel.waitFor();
 const a=panel.locator(`[data-shared-motion-track="${f.headingId}"]`),b=panel.locator(`[data-shared-motion-track="${f.targetId}"]`),slider=a.locator('[data-shared-motion-retime-slider="1"]'),number=b.locator('[data-shared-motion-retime-number="1"]'),apply=panel.locator('[data-shared-motion-retime-action="apply"]'),cancel=panel.locator('[data-shared-motion-retime-action="cancel"]'),play=panel.locator('[data-shared-motion-action="play"]');
 assert.equal(await slider.inputValue(),'35');assert.equal(await number.inputValue(),'40');assert.equal(await slider.isEnabled(),true);assert.equal(await apply.isDisabled(),true);
 await slider.focus();await slider.press('ArrowRight');assert.equal(await slider.inputValue(),'36');assert.equal(await slider.evaluate(el=>document.activeElement===el),true);
 await number.fill('65');await number.press('Tab');assert.equal(await number.inputValue(),'65');assert.equal(await play.isDisabled(),true);assert.equal(await apply.isEnabled(),true);assert.equal(f.writes.length,0);
 await cancel.click();assert.equal(await slider.inputValue(),'35');assert.equal(await number.inputValue(),'40');
 await slider.focus();await slider.press('End');assert.equal(await slider.inputValue(),'99');await number.fill('100');await number.press('Tab');assert.equal(await number.inputValue(),'40','endpoint cannot be changed');
 await number.fill('60');await number.press('Tab');assert.equal(await apply.isEnabled(),true);assert.equal(f.writes.length,0);
 await apply.click();await panel.waitFor();assert.equal(await slider.inputValue(),'99');assert.equal(await number.inputValue(),'60');assert.equal(await play.isEnabled(),true);
 assert.equal(await editor.locator('.node[data-node-id="'+f.headingId+'"]').evaluate(el=>el.getAnimations().length),0);
 await editor.locator('#undo').click();await panel.waitFor();assert.equal(await slider.inputValue(),'35');assert.equal(await number.inputValue(),'40','one undo restores both rows');
 await editor.locator('#redo').click();await panel.waitFor();assert.equal(await slider.inputValue(),'99');assert.equal(await number.inputValue(),'60');
 // Stage another edit then switch selection; it must not enter the model.
 await slider.press('ArrowLeft');assert.equal(await slider.inputValue(),'98');await source.click();await panel.waitFor({state:'detached'});
 await choose();await panel.waitFor();assert.equal(await slider.inputValue(),'99');
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
 const saved=f.draft.pages[f.pageId].nodes;
 assert.deepEqual([saved[f.headingId].metadata.motionKeyframes.desktop.frames[1].offset,saved[f.targetId].metadata.motionKeyframes.desktop.frames[1].offset],[35,40]);
 assert.deepEqual([saved[f.headingId].metadata.motionKeyframes.mobile.frames[1].offset,saved[f.targetId].metadata.motionKeyframes.mobile.frames[1].offset],[99,60]);
 assert.deepEqual([saved[f.headingId].metadata.motionKeyframes.mobile.frames[1].x,saved[f.targetId].metadata.motionKeyframes.mobile.frames[1].x],[8,-9]);
 assert.equal(f.published.nodes[f.headingId].metadata.motionKeyframes.mobile,undefined);
 await editor.reload();await openLayers(editor);await editor.locator('.canvas-devices [data-device="mobile"]').click();await choose();await panel.waitFor();assert.equal(await slider.inputValue(),'99');assert.equal(await number.inputValue(),'60');
 f.publishFixture();const visitor=await f.browser.newPage({viewport:{width:390,height:900},reducedMotion:'no-preference'});await visitor.goto(f.origin+'/p/keyframes');
 const publicA=visitor.locator('[data-node-id="'+f.headingId+'"]'),publicB=visitor.locator('[data-node-id="'+f.targetId+'"]');
 await publicA.waitFor({state:'attached'});await visitor.waitForFunction(id=>document.querySelector('[data-node-id="'+id+'"]')?.getAnimations().some(a=>a.constructor.name==='Animation'),f.headingId);
 assert.deepEqual(await publicA.evaluate(el=>el.getAnimations().find(a=>a.constructor.name==='Animation').effect.getKeyframes().map(k=>k.offset)),[0,.99,1]);
 assert.deepEqual(await publicB.evaluate(el=>el.getAnimations().find(a=>a.constructor.name==='Animation').effect.getKeyframes().map(k=>k.offset)),[0,.6,1]);
 await visitor.emulateMedia({reducedMotion:'reduce'});await visitor.waitForFunction(id=>document.querySelector('[data-node-id="'+id+'"]')?.getAnimations().length===0,f.headingId);assert.deepEqual(errors,[]);
});

test('EDT-040 segmented word and character motion is no-code, semantic once, explicit on Canvas and finite public',async t=>{
 const f=await fixture(t);const original='Árvíz a\u0301 👩‍👩‍👧‍👦';
 f.draft.pages[f.pageId].nodes[f.headingId].props.text=original;
 const editor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});editor.setDefaultTimeout(10000);const errors=[];editor.on('pageerror',err=>errors.push(err.message));
 await editor.goto(f.origin+'/editor-v2/index.html');const heading=editor.locator('.node[data-node-id="'+f.headingId+'"]');await selectInspector(editor,heading,{layerId:f.headingId});
 const surface=heading.locator('.plain-text-content-surface'),entry=editor.locator('[data-property-id="motion.entry"] select'),duration=editor.locator('[data-property-id="motion.duration"] select'),delay=editor.locator('[data-property-id="motion.delay"] select');
 const play=editor.locator('[data-motion-preview-action="play"]'),pause=editor.locator('[data-motion-preview-action="pause"]'),stop=editor.locator('[data-motion-preview-action="stop"]');
 await entry.selectOption('sanci-entry-word-reveal');await duration.selectOption('800ms');await delay.selectOption('1000ms');
 assert.equal(await surface.textContent(),original);assert.equal(await surface.locator('[data-creator-text-reveal]').count(),0);
 await play.click();const visual=surface.locator('[data-creator-text-reveal]');await visual.waitFor();
 assert.equal(await visual.getAttribute('aria-hidden'),'true');assert.equal(await surface.locator('.creator-text-reveal-accessible').textContent(),original);
 assert.equal(await visual.locator('[data-creator-text-reveal-segment]').count(),3);
 await pause.click();assert.equal(await visual.locator('[data-creator-text-reveal-segment]').evaluateAll(nodes=>nodes.every(el=>el.getAnimations().every(a=>a.playState==='paused'))),true);
 await stop.click();assert.equal(await surface.textContent(),original);assert.equal(await visual.count(),0);assert.equal(f.writes.length,0);
 await play.click();await visual.waitFor();await editor.emulateMedia({reducedMotion:'reduce'});await visual.waitFor({state:'detached'});assert.equal(await surface.textContent(),original);assert.equal(await play.isDisabled(),true);
 await editor.emulateMedia({reducedMotion:'no-preference'});await editor.locator('.canvas-devices [data-device="mobile"]').click();await entry.selectOption('sanci-entry-character-reveal');await editor.locator('[data-property-id="motion.trigger"] select').selectOption('in-view');await play.click();await visual.waitFor();
 const graphemes=await visual.locator('[data-creator-text-reveal-segment]').allTextContents();assert.ok(graphemes.includes('a\u0301'));assert.ok(graphemes.includes('👩‍👩‍👧‍👦'));assert.equal(graphemes.length,7);
 await stop.click();await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
 const saved=f.draft.pages[f.pageId].nodes[f.headingId];assert.equal(saved.props.text,original);assert.equal(saved.responsive.desktop.animationName,'sanci-entry-word-reveal');assert.equal(saved.responsive.mobile.animationName,'sanci-entry-character-reveal');assert.ok(!JSON.stringify(saved).includes('data-creator-text-reveal'));assert.notEqual(f.published.nodes[f.headingId].responsive.desktop.animationName,'sanci-entry-word-reveal');
 await editor.reload();await selectInspector(editor,heading,{layerId:f.headingId});await editor.locator('.canvas-devices [data-device="mobile"]').click();assert.equal(await entry.inputValue(),'sanci-entry-character-reveal');assert.equal(await visual.count(),0);
 f.publishFixture();
 for(const [width,count] of [[1366,3],[390,7]]){
  const guest=await f.browser.newPage({viewport:{width,height:900},reducedMotion:'no-preference'});guest.on('pageerror',err=>errors.push(err.message));if(width===390)await guest.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>{const css=document.createElement('style');css.textContent='#content-canvas {padding-top:1600px !important}';document.head.append(css)}));await guest.goto(f.origin+'/p/keyframes');
  const node=guest.locator('[data-node-id="'+f.headingId+'"]'),copy=node.locator('[data-creator-text-reveal]');await node.waitFor();if(width===390){assert.ok((await node.boundingBox()).y>900,'fixture is below the initial viewport');assert.equal(await copy.count(),0,'in-view text remains static offscreen');await node.scrollIntoViewIfNeeded();}await copy.waitFor();assert.equal(await copy.locator('[data-creator-text-reveal-segment]').count(),count);
  assert.equal(await copy.getAttribute('aria-hidden'),'true');assert.equal(await node.locator('.creator-text-reveal-accessible').textContent(),original);
  const ax=await node.ariaSnapshot();assert.equal(ax.split(original).length-1,1,'real accessibility snapshot exposes logical text once');
  await guest.emulateMedia({reducedMotion:'reduce'});await copy.waitFor({state:'detached'});assert.equal(await node.textContent(),original);
  await guest.reload();await node.waitFor();assert.equal(await copy.count(),0);assert.equal(await node.textContent(),original);await guest.close();
 }
 const fallback=await f.browser.newPage({viewport:{width:1366,height:900},reducedMotion:'no-preference'});await fallback.addInitScript(()=>{Element.prototype.animate=undefined});await fallback.goto(f.origin+'/p/keyframes');const fallbackNode=fallback.locator('[data-node-id="'+f.headingId+'"]');await fallbackNode.waitFor();assert.equal(await fallbackNode.locator('[data-creator-text-reveal]').count(),0);assert.equal(await fallbackNode.textContent(),original);await fallback.close();
 assert.deepEqual(errors,[]);
});

test('EDT-040 line reveal derives actual wrapped native text rows and cancels on resize without changing content',async t=>{
 const f=await fixture(t);const original='Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa';
 const authored=f.draft.pages[f.pageId].nodes[f.headingId];authored.props.text=original;
 Object.assign(authored.responsive.desktop,{width:'245px',rotate:'0deg',scale:'1',fontSize:'24px'});
 Object.assign(authored.responsive.mobile,{width:'220px',fontSize:'20px'});
 const editor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});editor.setDefaultTimeout(10000);const errors=[];editor.on('pageerror',err=>errors.push(err.message));
 await editor.goto(f.origin+'/editor-v2/index.html');const heading=editor.locator('.node[data-node-id="'+f.headingId+'"]');await selectInspector(editor,heading,{layerId:f.headingId});
 const surface=heading.locator('.plain-text-content-surface'),entry=editor.locator('[data-property-id="motion.entry"] select'),duration=editor.locator('[data-property-id="motion.duration"] select'),delay=editor.locator('[data-property-id="motion.delay"] select');
 await entry.selectOption('sanci-entry-line-reveal');await duration.selectOption('800ms');await delay.selectOption('1000ms');
 const nativeRows=locator=>locator.evaluate(el=>{const original=el.firstChild,range=document.createRange(),rows=[];let cursor=0;for(const piece of original.data.split(/(\s+)/u).filter(Boolean)){const start=cursor;cursor+=piece.length;if(/^\s+$/u.test(piece))continue;range.setStart(original,start);range.setEnd(original,cursor);rows.push(Math.round(range.getBoundingClientRect().top));}return rows;});
 const before=await nativeRows(surface);assert.ok(new Set(before).size>1,before);
 await editor.locator('[data-motion-preview-action="play"]').click();const visual=surface.locator('[data-creator-text-reveal]');await visual.waitFor();
 const delays=await visual.locator('[data-creator-text-reveal-segment]').evaluateAll(nodes=>nodes.map(el=>el.getAnimations()[0].effect.getTiming().delay));
 assert.equal(delays.length,before.length);for(let i=1;i<before.length;i++){if(before[i]===before[i-1])assert.equal(delays[i],delays[i-1]);else assert.ok(delays[i]>delays[i-1]);}
 assert.equal(await visual.getAttribute('aria-hidden'),'true');await editor.locator('[data-motion-preview-action="stop"]').click();assert.equal(await surface.textContent(),original);
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
 assert.equal(f.draft.pages[f.pageId].nodes[f.headingId].responsive.desktop.animationName,'sanci-entry-line-reveal');assert.equal(f.draft.pages[f.pageId].nodes[f.headingId].props.text,original);
 assert.notEqual(f.published.nodes[f.headingId].responsive.desktop.animationName,'sanci-entry-line-reveal');f.publishFixture();
 const visitor=await f.browser.newPage({viewport:{width:390,height:900},reducedMotion:'no-preference'});await visitor.goto(f.origin+'/p/keyframes');
 const mount=visitor.locator('[data-node-id="'+f.headingId+'"]'),copy=mount.locator('[data-creator-text-reveal]');await copy.waitFor();
 const rows=await copy.locator('[data-creator-text-reveal-segment]').evaluateAll(nodes=>nodes.map(el=>({top:Math.round(el.getBoundingClientRect().top),delay:el.getAnimations()[0].effect.getTiming().delay})));
 assert.ok(new Set(rows.map(r=>r.top)).size>1);for(let i=1;i<rows.length;i++){if(rows[i].top===rows[i-1].top)assert.equal(rows[i].delay,rows[i-1].delay);else assert.ok(rows[i].delay>rows[i-1].delay);}
 assert.equal((await mount.ariaSnapshot()).split(original).length-1,1);
 await visitor.setViewportSize({width:420,height:900});await copy.waitFor({state:'detached'});assert.equal(await mount.textContent(),original);
 f.draft.pages[f.pageId].nodes[f.headingId].responsive.mobile.rotate='4deg';f.publishFixture();await visitor.reload();await mount.waitFor();assert.equal(await copy.count(),0,'ambiguous rotated geometry stays static');assert.equal(await mount.textContent(),original);
 assert.deepEqual(errors,[]);
});


test('EDT-040 click trigger uses trusted native mouse and Enter activation without interrupting Page Action',async t=>{
 const f=await fixture(t);const state=createEditorState(f.draft),rootId=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:'tabs',authored:true,parentId:rootId,props:{ariaLabel:'Feedback target',items:[{title:'First',text:'First panel'},{title:'Second',text:'Second panel'}]}}});const tabsId=state.selection.primaryId;
 execute(state,{type:'element.add',payload:{type:'button',authored:true,parentId:rootId,props:{text:'Try motion',href:''}}});const buttonId=state.selection.primaryId;
 activePage(state).nodes[buttonId].interactions=[{schemaVersion:1,event:'click',action:'select-tab',targetId:tabsId,itemIndex:1}];
 Object.assign(f.draft,state.document);
 const editor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});editor.setDefaultTimeout(10000);const errors=[];editor.on('pageerror',err=>errors.push(err.message));
 await editor.goto(f.origin+'/editor-v2/index.html');const button=editor.locator('.node[data-node-id="'+buttonId+'"]');const panel=await selectInspector(editor,button,{layerId:buttonId});
 await panel.locator('[data-motion-keyframes-action="new-click"]').click();assert.equal(await panel.locator('[data-motion-keyframe-field="trigger"]').inputValue(),'on-click');
 await panel.locator('[data-motion-keyframe-field="duration"]').fill('800');await panel.locator('[data-motion-keyframes-action="apply"]').click();
 assert.equal(await button.evaluate(el=>el.getAnimations().length),0,'Canvas never autoplays click trigger');
 await editor.locator('[data-motion-preview-action="play"]').click();await editor.waitForFunction(id=>document.querySelector('.node[data-node-id="'+id+'"]')?.getAnimations().length>0,buttonId);await editor.locator('[data-motion-preview-action="stop"]').click();
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
 assert.equal(f.draft.pages[f.pageId].nodes[buttonId].metadata.motionKeyframes.desktop.trigger,'on-click');assert.equal(f.published.nodes[buttonId],undefined);
 await editor.reload();await selectInspector(editor,button,{layerId:buttonId});assert.equal(await panel.locator('[data-motion-keyframe-field="trigger"]').inputValue(),'on-click');
 f.publishFixture();const guest=await f.browser.newPage({viewport:{width:1366,height:900},reducedMotion:'no-preference'});guest.on('pageerror',err=>errors.push(err.message));await guest.goto(f.origin+'/p/keyframes');
 const live=guest.locator('[data-node-id="'+buttonId+'"]'),tabs=guest.locator('[data-node-id="'+tabsId+'"]');await live.waitFor();
 assert.equal(await live.evaluate(el=>el.getAnimations().length),0,'click motion never autoplays on page load');
 await live.evaluate(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true,button:0})));assert.equal(await live.evaluate(el=>el.getAnimations().length),0,'untrusted click never animates');
 await tabs.getByRole('tab',{name:'First',exact:true}).click();
 await live.click();await guest.waitForFunction(id=>document.querySelector('[data-node-id="'+id+'"]')?.getAnimations().some(a=>a.constructor.name==='Animation'),buttonId);
 assert.equal(await tabs.getByRole('tab',{name:'Second',exact:true}).getAttribute('aria-selected'),'true','normal Page Action remains functional');
 const values=await live.evaluate(el=>{const a=el.getAnimations().find(x=>x.constructor.name==='Animation');return {duration:a.effect.getTiming().duration,offsets:a.effect.getKeyframes().map(k=>k.offset),focus:document.activeElement===el}});assert.equal(values.duration,800);assert.deepEqual(values.offsets,[0,.45,1]);
 await guest.waitForFunction(id=>document.querySelector('[data-node-id="'+id+'"]')?.getAnimations().length===0,buttonId);
 await tabs.getByRole('tab',{name:'First',exact:true}).click();await live.focus();await live.press('Enter');await guest.waitForFunction(id=>document.querySelector('[data-node-id="'+id+'"]')?.getAnimations().length>0,buttonId);assert.equal(await tabs.getByRole('tab',{name:'Second',exact:true}).getAttribute('aria-selected'),'true');
 await guest.emulateMedia({reducedMotion:'reduce'});await guest.waitForFunction(id=>document.querySelector('[data-node-id="'+id+'"]')?.getAnimations().length===0,buttonId);
 await tabs.getByRole('tab',{name:'First',exact:true}).click();await live.click();assert.equal(await live.evaluate(el=>el.getAnimations().length),0);assert.equal(await tabs.getByRole('tab',{name:'Second',exact:true}).getAttribute('aria-selected'),'true');assert.deepEqual(errors,[]);
});


test('EDT-040 private account motion presets save and load detached, CAS and account changes fail closed',async t=>{
 const f=await fixture(t,{multi:true,named:true}),page=await f.browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(15000);
 await page.goto(f.origin+'/editor-v2/index.html');await page.waitForFunction(()=>document.querySelector('#elementPaletteStatus')?.textContent?.includes('Személyes kedvencek'));
 const heading=page.locator(`.node[data-node-id="${f.headingId}"]`),panel=await selectInspector(page,heading);
 const library=panel.locator('details[data-named-motion-presets]');await library.locator(':scope > summary').click();await page.waitForFunction(()=>!document.querySelector('[data-named-motion-action="save"]')?.disabled);
 await panel.locator(field('duration')).fill('420');await library.getByLabel('Új animációminta neve',{exact:true}).fill('Privát minta');await library.locator('[data-named-motion-action="save"]').click();await page.waitForFunction(()=>document.querySelector('[data-named-motion-status]')?.textContent?.includes('elmentve a fiókodhoz'));
 assert.equal(f.preferenceWrites.length,1);assert.equal(f.preferenceWrites[0].ownerUserId,'motion-user-a');assert.equal(f.accountPresets.get('motion-user-a').list[0].timeline.duration,420);assert.equal(f.writes.length,0);assert.equal(f.draft.pages[f.pageId].nodes[f.headingId].metadata.motionKeyframes.desktop.duration,600);
 await library.getByLabel('Új animációminta neve',{exact:true}).fill('Átnevezett minta');await library.locator('[data-named-motion-action="rename"]').click();await page.waitForFunction(()=>document.querySelector('[data-named-motion-choice] option')?.textContent==='Átnevezett minta');assert.equal(f.accountPresets.get('motion-user-a').list[0].timeline.duration,420);
 await panel.locator(field('duration')).fill('500');await library.locator('[data-named-motion-action="replace"]').click();await page.waitForFunction(()=>!document.querySelector('[data-named-motion-action="replace"]')?.disabled&&document.querySelector('[data-named-motion-status]')?.textContent?.includes('elmentve'));assert.equal(f.accountPresets.get('motion-user-a').list[0].timeline.duration,500);
 await panel.locator(field('duration')).fill('600');await library.locator('[data-named-motion-action="load"]').click();await page.waitForFunction(()=>document.querySelector('[data-named-motion-status]')?.textContent?.includes('még nincs alkalmazva'));assert.equal(await panel.locator(field('duration')).inputValue(),'500');assert.equal(f.writes.length,0);
 await library.getByLabel('Új animációminta neve',{exact:true}).fill('Másolat');await library.locator('[data-named-motion-action="duplicate"]').click();await page.waitForFunction(()=>document.querySelectorAll('[data-named-motion-choice] option').length===2);assert.equal(f.preferenceWrites.length,4);assert.deepEqual(f.accountPresets.get('motion-user-a').list.map(x=>x.label),['Átnevezett minta','Másolat']);assert.notEqual(f.accountPresets.get('motion-user-a').list[0].id,f.accountPresets.get('motion-user-a').list[1].id);assert.deepEqual(f.accountPresets.get('motion-user-a').list.map(x=>x.timeline.duration),[500,500]);assert.equal(f.writes.length,0,'duplicate saves only account preferences, not the page');
 await library.getByLabel('Új animációminta neve',{exact:true}).fill('másolat');await library.locator('[data-named-motion-action="duplicate"]').click();await page.waitForFunction(()=>document.querySelector('[data-named-motion-status]')?.textContent?.includes('Már létezik ilyen nevű'));assert.equal(f.preferenceWrites.length,4,'normalized duplicate label is rejected without a write');
 const transfer=library.locator('details').last();await transfer.locator('summary').click();await library.locator('[data-named-motion-action="export-all"]').click();await page.waitForFunction(()=>document.querySelector('[data-named-motion-status]')?.textContent?.includes('exportálva'));const json=library.getByLabel('Saját minták JSON',{exact:true});const portable=JSON.parse(await json.inputValue());assert.equal(portable.kind,'sanci-editor-named-motion-presets');assert.equal(portable.items[0].label,'Átnevezett minta');assert.equal(f.preferenceWrites.length,4);
 await library.locator('[data-named-motion-action="import-preview"]').click();assert.equal(await library.locator('[data-named-motion-action="import-apply"]').isDisabled(),true);assert.equal(f.preferenceWrites.length,4,'duplicate-name preview never writes');
 portable.items[0].label='Másik minta';portable.items[1].label='Importált másolat';await json.fill(JSON.stringify(portable));await library.locator('[data-named-motion-action="import-preview"]').click();assert.equal(await library.locator('[data-named-motion-action="import-apply"]').isDisabled(),false);assert.equal(f.preferenceWrites.length,4,'valid preview remains local');await library.locator('[data-named-motion-action="import-apply"]').click();await page.waitForFunction(()=>document.querySelectorAll('[data-named-motion-choice] option').length===4);assert.equal(f.preferenceWrites.length,5);assert.equal(new Set(f.accountPresets.get('motion-user-a').list.map(x=>x.id)).size,4);assert.deepEqual(f.accountPresets.get('motion-user-a').list.map(x=>x.timeline.duration),[500,500,500,500]);assert.equal(f.writes.length,0);
 // The old revision cannot erase another device's preset list.
 f.bumpPreference();await library.getByLabel('Új animációminta neve',{exact:true}).fill('Ütköző');await library.locator('[data-named-motion-action="save"]').click();await page.waitForFunction(()=>document.querySelector('[data-named-motion-status]')?.textContent?.includes('időközben változtak'));assert.equal(f.accountPresets.get('motion-user-a').list.length,4);
 await library.locator('[data-named-motion-action="refresh"]').click();await page.waitForFunction(()=>!document.querySelector('[data-named-motion-action="load"]')?.disabled);
 f.switchOwner('motion-user-b');await library.locator('[data-named-motion-action="load"]').click();await page.locator('#revisionConflict').waitFor({state:'visible'});assert.match(await page.locator('#revisionConflictTitle').textContent(),/Fiók megváltozott/);assert.equal(f.preferenceWrites.length,6);assert.equal(f.writes.length,0);assert.equal(f.accountPresets.get('motion-user-a').list.length,4);assert.equal(f.accountPresets.get('motion-user-b')?.list?.length??0,0);
});

test('native outline icon no-code variants and SVG line draw are typed and saved before separate Publish',async t=>{
 const f=await fixture(t),editor=await f.browser.newPage({viewport:{width:1366,height:900}}),live=await f.browser.newPage();editor.setDefaultTimeout(15000);live.setDefaultTimeout(15000);
 await editor.goto(f.origin+'/editor-v2/index.html');await editor.locator('.node').first().waitFor();if(await editor.locator('#leftDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await editor.locator('#editorMenu').click();await editor.locator('.tool-rail [data-tab="elements"]').click();await editor.locator('#elementSearch').fill('ikon');await editor.locator('#elementList [data-palette-add-type="icon"]').first().click();const node=editor.locator('.node[data-content-type="icon"]');await node.waitFor({state:'attached'});const id=await node.getAttribute('data-node-id');await node.evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('#inspectorTabContent').click();
 const variant=editor.getByRole('combobox',{name:'Ikon stílusa',exact:true});assert.equal(await variant.inputValue(),'glyph');await editor.getByRole('combobox',{name:'Ikon',exact:true}).selectOption('heart');await variant.selectOption('outline');await editor.getByRole('combobox',{name:'Ikon kontúrjának vastagsága',exact:true}).selectOption('1.5');await editor.getByLabel('Ikon leírása',{exact:true}).fill('Kedvenc');await editor.getByLabel('Ikon leírása',{exact:true}).press('Tab');assert.equal(await node.locator('svg.creator-outline-icon').getAttribute('stroke-width'),'1.5');assert.equal(await node.getAttribute('aria-label'),'Kedvenc');
 await editor.locator('.inspector-tabs button').first().click();const mg=editor.locator('.inspector-group-title').filter({hasText:/^Animáció(?:\s*\d+)?$/});if(await mg.getAttribute('aria-expanded')==='false')await mg.click();await editor.locator('[data-property-id="motion.entry"] select').selectOption('sanci-entry-svg-draw');await editor.locator('[data-property-id="motion.duration"] select').selectOption('800ms');await editor.locator('[data-property-id="motion.delay"] select').selectOption('1000ms');const path=node.locator('svg path');assert.equal(await path.evaluate(el=>el.getAnimations().length),0);await editor.locator('[data-motion-preview-action="play"]').click();await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${id}"] svg path`)?.getAnimations().length>0,id);await editor.locator('[data-motion-preview-action="pause"]').click();assert.equal(await path.evaluate(el=>el.getAnimations()[0].playState),'paused');await path.evaluate(el=>{el.getAnimations()[0].currentTime=1400;});assert.ok(Number.parseFloat(await path.evaluate(el=>getComputedStyle(el).strokeDashoffset))>0);await editor.locator('[data-motion-preview-action="stop"]').click();assert.equal(await path.evaluate(el=>getComputedStyle(el).strokeDasharray),'none');
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));assert.equal(f.writes.at(-1).publish,false);assert.equal(f.draft.pages[f.pageId].nodes[id].props.iconVariant,'outline');assert.equal(f.published.nodes[id],undefined);
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));assert.equal(f.writes.at(-1).publish,true);f.publishFixture();await live.goto(f.origin+'/p/keyframes');const publicIcon=live.locator(`[data-page-node-id="${id}"]`);await publicIcon.waitFor();assert.equal(await publicIcon.locator('svg.creator-outline-icon').getAttribute('stroke-width'),'1.5');assert.equal(await publicIcon.getAttribute('aria-label'),'Kedvenc');assert.equal(await publicIcon.locator('svg').getAttribute('aria-hidden'),'true');const publicPath=publicIcon.locator('svg path');await live.waitForFunction(id=>document.querySelector(`[data-page-node-id="${id}"] svg path`)?.getAnimations().length>0,id);await live.emulateMedia({reducedMotion:'reduce'});await live.waitForFunction(id=>document.querySelector(`[data-page-node-id="${id}"] svg path`)?.getAnimations().length===0,id);assert.equal(await publicPath.evaluate(el=>getComputedStyle(el).strokeDasharray),'none');
});

test('native compatible SVG outline morph interpolates actual path geometry through Canvas and public playback',async t=>{
 const f=await fixture(t),editor=await f.browser.newPage({viewport:{width:1366,height:900}}),live=await f.browser.newPage();editor.setDefaultTimeout(15000);live.setDefaultTimeout(15000);
 await editor.goto(f.origin+'/editor-v2/index.html');await editor.locator('.node').first().waitFor();if(await editor.locator('#leftDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await editor.locator('#editorMenu').click();await editor.locator('.tool-rail [data-tab="elements"]').click();await editor.locator('#elementSearch').fill('ikon');await editor.locator('#elementList [data-palette-add-type="icon"]').first().click();const node=editor.locator('.node[data-content-type="icon"]');await node.waitFor({state:'attached'});const id=await node.getAttribute('data-node-id');await node.evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('#inspectorTabContent').click();
 await editor.getByRole('combobox',{name:'Ikon',exact:true}).selectOption('star');await editor.getByRole('combobox',{name:'Ikon stílusa',exact:true}).selectOption('outline');await editor.getByLabel('Ikon leírása',{exact:true}).fill('Csillag');await editor.getByLabel('Ikon leírása',{exact:true}).press('Tab');
 await editor.locator('.inspector-tabs button').first().click();const mg=editor.locator('.inspector-group-title').filter({hasText:/^Animáció(?:\s*\d+)?$/});if(await mg.getAttribute('aria-expanded')==='false')await mg.click();await editor.locator('[data-property-id="motion.entry"] select').selectOption('sanci-entry-svg-morph');await editor.locator('[data-property-id="motion.duration"] select').selectOption('800ms');await editor.locator('[data-property-id="motion.delay"] select').selectOption('1000ms');await editor.locator('[data-property-id="motion.easing"] select').selectOption('linear');
 const path=node.locator('svg path');const resting=await path.evaluate(el=>({d:el.getAttribute('d'),css:getComputedStyle(el).d}));
 await editor.locator('[data-motion-preview-action="play"]').click();await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${id}"] svg path`)?.getAnimations().length>0,id);await editor.locator('[data-motion-preview-action="pause"]').click();
 const geometry=await path.evaluate(el=>{const animation=el.getAnimations()[0];animation.currentTime=1000;const start=getComputedStyle(el).d;animation.currentTime=1400;const mid=getComputedStyle(el).d;return {start,mid,d:el.getAttribute('d'),length:el.getTotalLength()};});
 assert.notEqual(geometry.start,geometry.mid);assert.notEqual(geometry.mid,resting.css);assert.equal(geometry.d,resting.d);assert.ok(geometry.length>0);
 await editor.locator('[data-motion-preview-action="stop"]').click();assert.equal(await path.evaluate(el=>getComputedStyle(el).d),resting.css);
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));assert.equal(f.writes.at(-1).publish,false);assert.equal(f.draft.pages[f.pageId].nodes[id].responsive.desktop.animationName,'sanci-entry-svg-morph');assert.equal(f.published.nodes[id],undefined);
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));f.publishFixture();await live.goto(f.origin+'/p/keyframes');const publicIcon=live.locator(`[data-page-node-id="${id}"]`);await publicIcon.waitFor();assert.equal(await publicIcon.getAttribute('aria-label'),'Csillag');const publicPath=publicIcon.locator('svg path');await live.waitForFunction(id=>document.querySelector(`[data-page-node-id="${id}"] svg path`)?.getAnimations().length>0,id);
 const publicGeometry=await publicPath.evaluate(el=>{const a=el.getAnimations()[0];a.pause();a.currentTime=1000;const start=getComputedStyle(el).d;a.currentTime=1400;return {start,mid:getComputedStyle(el).d,d:el.getAttribute('d')};});assert.notEqual(publicGeometry.start,publicGeometry.mid);assert.equal(publicGeometry.d,resting.d);
 await live.emulateMedia({reducedMotion:'reduce'});await live.waitForFunction(id=>document.querySelector(`[data-page-node-id="${id}"] svg path`)?.getAnimations().length===0,id);assert.equal(await publicPath.evaluate(el=>getComputedStyle(el).d),resting.css);
});

test('all four compatible native SVG glyphs morph continuously rather than jumping, and unsupported shapes remain static',async t=>{
 const f=await fixture(t),p=await f.browser.newPage();await p.goto(f.origin+'/editor-v2/index.html');await p.locator('.node').first().waitFor();
 const results=await p.evaluate(async()=>{
  const {renderOutlineIcon}=await import('/editor-v2/core/outline-icon.js?v=20261222-res013-font-registry-v2&yts=L');
  const {svgDrawPlan,playSvgLineDraw}=await import('/editor-v2/core/svg-line-draw.js?v=20261222-res013-font-registry-v2&yts=L');
  const style={animationName:'sanci-entry-svg-morph',animationDuration:'800ms',animationTimingFunction:'linear'};
  return ['star','heart','check','play','calendar'].map(icon=>{
   const wrap=document.createElement('div');wrap.innerHTML=renderOutlineIcon(icon,'2');document.body.append(wrap);const surface=wrap.firstElementChild,path=surface.querySelector('path'),rest=getComputedStyle(path).d,plan=svgDrawPlan({type:'icon',props:{icon,iconVariant:'outline'}},style,null);
   const playback=playSvgLineDraw(surface,plan);if(!playback){wrap.remove();return {icon,played:false};}
   playback.pause();const animation=path.getAnimations()[0];animation.currentTime=0;const start=getComputedStyle(path).d;animation.currentTime=400;const mid=getComputedStyle(path).d;playback.cancel();const restored=getComputedStyle(path).d;wrap.remove();return {icon,played:true,interpolated:start!==mid&&mid!==rest,restored:restored===rest};
  });
 });
 assert.deepEqual(results,[...['star','heart','check','play'].map(icon=>({icon,played:true,interpolated:true,restored:true})),{icon:'calendar',played:false}]);
});

test('native SVG arc travel follows a sampled real path in Canvas and public, then restores the neutral icon',async t=>{
 const f=await fixture(t),editor=await f.browser.newPage({viewport:{width:1366,height:900}}),live=await f.browser.newPage();editor.setDefaultTimeout(15000);live.setDefaultTimeout(15000);
 await editor.goto(f.origin+'/editor-v2/index.html');await editor.locator('.node').first().waitFor();if(await editor.locator('#leftDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await editor.locator('#editorMenu').click();await editor.locator('.tool-rail [data-tab="elements"]').click();await editor.locator('#elementSearch').fill('ikon');await editor.locator('#elementList [data-palette-add-type="icon"]').first().click();const node=editor.locator('.node[data-content-type="icon"]');await node.waitFor({state:'attached'});const id=await node.getAttribute('data-node-id');await node.evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('#inspectorTabContent').click();
 await editor.getByRole('combobox',{name:'Ikon',exact:true}).selectOption('star');await editor.getByRole('combobox',{name:'Ikon stílusa',exact:true}).selectOption('outline');await editor.getByLabel('Ikon leírása',{exact:true}).fill('Pálya');await editor.getByLabel('Ikon leírása',{exact:true}).press('Tab');
 await editor.locator('.inspector-tabs button').first().click();const mg=editor.locator('.inspector-group-title').filter({hasText:/^Animáció(?:\s*\d+)?$/});if(await mg.getAttribute('aria-expanded')==='false')await mg.click();
 await editor.locator('[data-property-id="motion.duration"] select').selectOption('800ms');await editor.locator('[data-property-id="motion.delay"] select').selectOption('1000ms');await editor.locator('[data-property-id="motion.easing"] select').selectOption('linear');
 const surface=node.locator('svg.creator-outline-icon'),readPath=el=>{const a=el.getAnimations()[0];a.pause();a.currentTime=1000;const start=new DOMMatrix(getComputedStyle(el).transform);a.currentTime=1200;const quarter=new DOMMatrix(getComputedStyle(el).transform);a.currentTime=1400;const mid=new DOMMatrix(getComputedStyle(el).transform);return {startX:start.e,startY:start.f,quarterX:quarter.e,quarterY:quarter.f,midX:mid.e,midY:mid.f,frames:a.effect.getKeyframes().length};};
 for(const name of ['sanci-entry-svg-orbit','sanci-entry-svg-arc']){
  await editor.locator('[data-property-id="motion.entry"] select').selectOption(name);await editor.locator('[data-motion-preview-action="play"]').click();await editor.waitForFunction(id=>document.querySelector(`.node[data-node-id="${id}"] svg`)?.getAnimations().length>0,id);await editor.locator('[data-motion-preview-action="pause"]').click();
  const actual=await surface.evaluate(readPath);assert.equal(actual.frames,25);assert.ok(Math.abs(actual.quarterX-actual.startX)>1||Math.abs(actual.quarterY-actual.startY)>1);if(name.endsWith('arc')){assert.ok(actual.startX<0&&actual.startY>0&&actual.midY<0);}
  await editor.locator('[data-motion-preview-action="stop"]').click();assert.equal(await surface.evaluate(el=>getComputedStyle(el).transform),'none');
 }
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));assert.equal(f.writes.at(-1).publish,false);assert.equal(f.draft.pages[f.pageId].nodes[id].responsive.desktop.animationName,'sanci-entry-svg-arc');assert.equal(f.published.nodes[id],undefined);
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));f.publishFixture();await live.bringToFront();await live.goto(f.origin+'/p/keyframes');const publicIcon=live.locator(`[data-page-node-id="${id}"]`);await publicIcon.waitFor();assert.equal(await publicIcon.getAttribute('aria-label'),'Pálya');await live.waitForFunction(id=>document.querySelector(`[data-page-node-id="${id}"] svg`)?.getAnimations().length>0,id);
 const publicSurface=publicIcon.locator('svg');const actual=await publicSurface.evaluate(readPath);assert.ok(actual.startX<0&&actual.startY>0&&actual.midY<0);assert.equal(actual.frames,25);await live.emulateMedia({reducedMotion:'reduce'});await live.waitForFunction(id=>document.querySelector(`[data-page-node-id="${id}"] svg`)?.getAnimations().length===0,id);assert.equal(await publicSurface.evaluate(el=>getComputedStyle(el).transform),'none');
});

test('typed damped spring timing previews real native progress and persists global and segment easings separately',async t=>{
 const f=await fixture(t),page=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});page.setDefaultTimeout(15000);
 await page.goto(f.origin+'/editor-v2/index.html');const heading=page.locator(`.node[data-node-id="${f.headingId}"]`);let panel=await selectInspector(page,heading,{layerId:f.headingId});
 const frame=index=>panel.locator(`[data-motion-keyframe-index="${index}"]`);await panel.locator(selector('new')).click();await panel.locator(field('duration')).fill('800');await panel.locator(field('delay')).fill('1000');await panel.locator(field('easing')).selectOption('spring-firm');await frame(0).locator(selector('insert-after')).click();await panel.locator(selector('apply')).click();
 const scrub=page.locator('[data-motion-preview-action="scrub"]');await scrub.waitFor({state:'visible'});await scrub.evaluate(el=>{el.value='50';el.dispatchEvent(new Event('input',{bubbles:true}));});
 const global=await heading.evaluate(el=>{const a=el.getAnimations().find(x=>x.constructor.name==='Animation');return {easing:a.effect.getTiming().easing,progress:a.effect.getComputedTiming().progress,state:a.playState};});assert.ok(global.easing.startsWith('linear('));assert.ok(global.progress>.5&&global.progress<1);assert.equal(global.state,'paused');await page.locator('[data-motion-preview-action="stop"]').click();assert.equal((await baseline(heading)).opacity,'0.5');
 await frame(0).locator(field('segmentEasing')).selectOption('spring-soft');await frame(1).locator(field('segmentEasing')).selectOption('spring-snap');await panel.locator(selector('apply')).click();await scrub.evaluate(el=>{el.value='50';el.dispatchEvent(new Event('input',{bubbles:true}));});
 const read=el=>{const a=el.getAnimations().find(x=>x.constructor.name==='Animation');return {easing:a.effect.getTiming().easing,curves:a.effect.getKeyframes().slice(0,-1).map(row=>row.easing)};};
 const actual=await heading.evaluate(read);assert.equal(actual.easing,'linear');assert.equal(actual.curves.length,2);assert.ok(actual.curves.every(v=>v.startsWith('linear(')));assert.notEqual(actual.curves[0],actual.curves[1]);await page.locator('[data-motion-preview-action="stop"]').click();assert.equal(f.writes.length,0);
 await page.locator('#save').click();await page.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));assert.equal(f.writes.at(-1).publish,false);const timeline=f.draft.pages[f.pageId].nodes[f.headingId].metadata.motionKeyframes.desktop;assert.equal(timeline.easing,'spring-firm');assert.deepEqual(timeline.frames.slice(0,-1).map(row=>row.segment.easing),['spring-soft','spring-snap']);assert.equal(f.published.nodes[f.headingId].metadata.motionKeyframes,undefined);
 await page.reload();panel=await selectInspector(page,heading,{layerId:f.headingId});assert.equal(await panel.locator(field('easing')).inputValue(),'spring-firm');assert.equal(await frame(0).locator(field('segmentEasing')).inputValue(),'spring-soft');
 await page.locator('#publish').click();await page.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));assert.equal(f.writes.at(-1).publish,true);f.publishFixture();const visitor=await f.browser.newPage({viewport:{width:1440,height:900}});await visitor.bringToFront();await visitor.goto(f.origin+'/p/keyframes');const publicNode=visitor.locator(`.creator-node[data-node-id="${f.headingId}"]`);await visitor.waitForFunction(id=>document.querySelector(`.creator-node[data-node-id="${id}"]`)?.getAnimations().some(a=>a.constructor.name==='Animation'),f.headingId);assert.deepEqual(await publicNode.evaluate(read),actual);await visitor.emulateMedia({reducedMotion:'reduce'});await visitor.waitForFunction(id=>document.querySelector(`.creator-node[data-node-id="${id}"]`)?.getAnimations().length===0,f.headingId);assert.equal((await baseline(publicNode)).opacity,'0.5');
});

test('EDT-040 Sticky release trigger appears only on Sticky Inspector; authored range survives Save/reload and separate public snapshot',async t=>{
 const f=await fixture(t);const state=createEditorState(f.draft),rootId=activePage(state).rootId;
 execute(state,{type:'element.add',payload:{type:'section',authored:true,parentId:rootId,name:'Sticky parent'}});
 const parentId=state.selection.primaryId;Object.assign(activePage(state).nodes[parentId].style,{display:'block',height:'1500px'});
 execute(state,{type:'element.add',payload:{type:'sticky',authored:true,parentId,name:'Sticky target'}});
 const stickyId=state.selection.primaryId;Object.assign(activePage(state).nodes[stickyId].style,{position:'sticky',top:'80px',height:'100px'});
 Object.assign(f.draft,state.document);
 const editor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});editor.setDefaultTimeout(10000);const errors=[];editor.on('pageerror',err=>errors.push(err.message));
 await editor.goto(f.origin+'/editor-v2/index.html');const sticky=editor.locator('.node[data-node-id="'+stickyId+'"]');let panel=await selectInspector(editor,sticky,{layerId:stickyId});
 await panel.locator(selector('new')).click();await panel.locator(field('trigger')).selectOption('sticky-release');
 assert.equal(await panel.locator(field('delay')).isDisabled(),true);assert.match(await panel.locator('[data-motion-scroll-help]').textContent(),/Sticky elem feloldását/);
 await panel.locator(field('scrollStart')).fill('90');await panel.locator(field('scrollEnd')).fill('0');await panel.locator(selector('apply')).click();
 await editor.waitForFunction(id=>document.querySelector('.node[data-node-id="'+id+'"]')?.dataset.motionKeyframes==='1',stickyId);
 assert.equal(await sticky.evaluate(el=>el.getAnimations().length),0);
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
 const timeline=f.draft.pages[f.pageId].nodes[stickyId].metadata.motionKeyframes.desktop;assert.equal(timeline.trigger,'sticky-release');assert.deepEqual(timeline.scrollRange,{start:90,end:0});assert.equal(f.published.nodes[stickyId],undefined);
 await editor.reload();panel=await selectInspector(editor,sticky,{layerId:stickyId});assert.equal(await panel.locator(field('trigger')).inputValue(),'sticky-release');assert.equal(await panel.locator(field('scrollEnd')).inputValue(),'0');
 const heading=editor.locator('.node[data-node-id="'+f.headingId+'"]');panel=await selectInspector(editor,heading,{layerId:f.headingId});await panel.locator(selector('new')).click();assert.equal(await panel.locator(field('trigger')).locator('option[value="sticky-release"]').count(),0);
 f.publishFixture();const visitor=await f.browser.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce'});visitor.on('pageerror',err=>errors.push(err.message));await visitor.goto(f.origin+'/p/keyframes');const live=visitor.locator('[data-node-id="'+stickyId+'"]');await live.waitFor();assert.equal(await live.getAttribute('data-motion-keyframes'),'1');assert.equal(await live.evaluate(el=>el.getAnimations().length),0);assert.deepEqual(errors,[]);
});

test('EDT-040 timeline controls stay operable at 200% effective zoom, keyboard preview and reduced public motion',async t=>{
 const f=await fixture(t);const editor=await f.browser.newPage({viewport:{width:720,height:450},reducedMotion:'no-preference'});
 editor.setDefaultTimeout(15000);const errors=[];editor.on('pageerror',err=>errors.push(err.message));
 await editor.goto(f.origin+'/editor-v2/index.html');assert.deepEqual(await editor.evaluate(()=>[innerWidth,innerHeight]),[720,450]);
 const heading=editor.locator('.node[data-node-id="'+f.headingId+'"]');if(await editor.locator('#leftDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await editor.locator('#editorMenu').click();
 await editor.locator('.rail-btn[data-tab="layers"]').click();let panel=await selectInspector(editor,heading,{layerId:f.headingId});
 const reach=async control=>{
  await control.scrollIntoViewIfNeeded();const box=await control.boundingBox();assert.ok(box&&box.width>0&&box.height>0&&box.x>=-1&&box.y>=-1&&box.x+box.width<=721&&box.y+box.height<=451,JSON.stringify(box));
  await control.focus();assert.equal(await control.evaluate(el=>document.activeElement===el),true);
 };
 const make=panel.locator(selector('new'));await reach(make);await make.press('Enter');
 const duration=panel.locator(field('duration'));await reach(duration);await duration.fill('1800');
 const apply=panel.locator(selector('apply'));await reach(apply);await apply.press('Enter');
 await editor.waitForFunction(id=>document.querySelector('.node[data-node-id="'+id+'"]')?.dataset.motionKeyframes==='1',f.headingId);
 assert.equal(await heading.evaluate(el=>el.getAnimations().length),0);
 const scrub=editor.locator('[data-motion-preview-action="scrub"]');await reach(scrub);await scrub.press('Home');await scrub.press('ArrowRight');assert.equal(await scrub.inputValue(),'1');
 const stop=editor.locator('[data-motion-preview-action="stop"]');await reach(stop);await stop.press('Enter');assert.equal(await heading.evaluate(el=>el.getAnimations().length),0);
 assert.equal(await editor.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'no document horizontal overflow');
 await editor.keyboard.press('Control+s');await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
 assert.equal(f.draft.pages[f.pageId].nodes[f.headingId].metadata.motionKeyframes.desktop.duration,1800);assert.equal(f.published.nodes[f.headingId].metadata.motionKeyframes,undefined);
 f.publishFixture();const visitor=await f.browser.newPage({viewport:{width:720,height:450},reducedMotion:'reduce'});visitor.on('pageerror',err=>errors.push(err.message));await visitor.goto(f.origin+'/p/keyframes');
 const live=visitor.locator('[data-node-id="'+f.headingId+'"]');await live.waitFor();assert.match(await live.textContent(),/Readable keyframes/);assert.equal(await live.evaluate(el=>el.getAnimations().length),0);assert.equal(await visitor.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);assert.deepEqual(errors,[]);
});

test('EDT-040 no-code cue labels and playback speed persist independently with exact native preview/public effective durations',async t=>{
 const f=await fixture(t);const editor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});editor.setDefaultTimeout(10000);const errors=[];editor.on('pageerror',err=>errors.push(err.message));
 await editor.goto(f.origin+'/editor-v2/index.html');const heading=editor.locator('.node[data-node-id="'+f.headingId+'"]');let panel=await selectInspector(editor,heading);
 await panel.locator(selector('new')).click();await panel.locator(field('duration')).fill('800');await panel.locator(field('speed')).selectOption('2');
 await panel.locator(selector('add')).click();let middle=panel.locator('[data-motion-keyframe-index="1"]');await middle.locator(field('cue')).fill('Kiemelés');await middle.locator(field('x')).fill('7');
 assert.match(await panel.locator('[data-motion-playback-help]').textContent(),/400 ms/);
 await panel.locator(selector('apply')).click();await editor.waitForFunction(id=>document.querySelector('.node[data-node-id="'+id+'"]')?.dataset.motionKeyframes==='1',f.headingId);
 assert.equal(await heading.evaluate(el=>el.getAnimations().length),0);
 await editor.locator('[data-motion-preview-action="play"]').click();await editor.locator('[data-motion-preview-action="pause"]').click();
 const actual=await heading.evaluate(el=>{const a=el.getAnimations().find(x=>x.constructor.name==='Animation');return {duration:a.effect.getTiming().duration,labels:a.effect.getKeyframes().some(k=>Object.hasOwn(k,'label'))}});
 assert.deepEqual(actual,{duration:400,labels:false});await editor.locator('[data-motion-preview-action="stop"]').click();
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
 const saved=f.draft.pages[f.pageId].nodes[f.headingId].metadata.motionKeyframes.desktop;assert.equal(saved.duration,800);assert.equal(saved.playback.speed,2);assert.equal(saved.frames[1].label,'Kiemelés');assert.equal(f.published.nodes[f.headingId].metadata.motionKeyframes,undefined);
 await editor.reload();panel=await selectInspector(editor,heading);assert.equal(await panel.locator(field('speed')).inputValue(),'2');assert.equal(await panel.locator('[data-motion-keyframe-index="1"]').locator(field('cue')).inputValue(),'Kiemelés');
 await panel.locator(field('duration')).fill('120');await panel.locator(selector('apply')).click();assert.match(await panel.locator('[data-motion-keyframes-status]').textContent(),/120 ms/);
 assert.equal(f.draft.pages[f.pageId].nodes[f.headingId].metadata.motionKeyframes.desktop.duration,800);
 f.publishFixture();const visitor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});visitor.on('pageerror',err=>errors.push(err.message));await visitor.goto(f.origin+'/p/keyframes');const live=visitor.locator('[data-node-id="'+f.headingId+'"]');await live.waitFor();assert.equal(await live.evaluate(el=>el.getAnimations().length),0);assert.equal(await visitor.getByText('Kiemelés',{exact:true}).count(),0);assert.deepEqual(errors,[]);
});

test('EDT-040 shared load sequence proposal applies finite delays atomically without changing timeline cues or other device scopes',async t=>{
 const f=await fixture(t,{multi:true,shared:true,sequence:true});const editor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});editor.setDefaultTimeout(10000);const errors=[];editor.on('pageerror',err=>errors.push(err.message));
 await editor.goto(f.origin+'/editor-v2/index.html');await openLayers(editor);
 const source=editor.locator('#layersTree .layer-row[data-node-id="'+f.headingId+'"]'),target=editor.locator('#layersTree .layer-row[data-node-id="'+f.targetId+'"]');
 const choose=async()=>{await target.click();await source.click({modifiers:['Control']});if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();};
 await choose();await editor.locator('.canvas-devices [data-device="mobile"]').click();
 const panel=editor.locator('[data-shared-motion-timeline]');await panel.waitFor();const gap=panel.locator('[data-shared-motion-sequence-gap]'),propose=panel.locator('[data-shared-motion-sequence-action="preview"]'),apply=panel.locator('[data-shared-motion-sequence-action="apply"]'),cancel=panel.locator('[data-shared-motion-sequence-action="cancel"]'),rows=panel.locator('[data-shared-motion-sequence-rows]');
 await gap.fill('80');await propose.click();assert.deepEqual(await rows.locator('li').allTextContents(),['Keyframe heading · 150 ms – 550 ms','Timeline target · 630 ms – 1630 ms']);
 assert.equal(await panel.locator('[data-shared-motion-action="play"]').isDisabled(),true);assert.equal(f.writes.length,0);await cancel.click();assert.equal(await rows.isHidden(),true);
 await propose.click();await apply.click();await panel.waitFor();const summary=panel.locator('[data-shared-motion-track="'+f.targetId+'"] .shared-motion-track-summary');assert.match(await summary.textContent(),/630 ms – 1630 ms/);
 await editor.locator('#undo').click();await panel.waitFor();assert.match(await summary.textContent(),/0 ms – 1000 ms/);await editor.locator('#redo').click();await panel.waitFor();assert.match(await summary.textContent(),/630 ms – 1630 ms/);
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
 const saved=f.draft.pages[f.pageId].nodes;
 assert.equal(saved[f.headingId].metadata.motionKeyframes.desktop.playback.speed,2);assert.equal(saved[f.headingId].metadata.motionKeyframes.desktop.frames[0].label,'First cue');
 assert.equal(saved[f.targetId].metadata.motionKeyframes.desktop.delay,0);assert.equal(saved[f.targetId].metadata.motionKeyframes.mobile.delay,630);assert.equal(f.published.nodes[f.targetId].metadata.motionKeyframes.mobile,undefined);
 await editor.reload();await openLayers(editor);await editor.locator('.canvas-devices [data-device="mobile"]').click();await choose();await panel.waitFor();assert.match(await summary.textContent(),/630 ms – 1630 ms/);
 f.publishFixture();const visitor=await f.browser.newPage({viewport:{width:390,height:900},reducedMotion:'no-preference'});visitor.on('pageerror',err=>errors.push(err.message));await visitor.goto(f.origin+'/p/keyframes');
 const live=visitor.locator('[data-node-id="'+f.targetId+'"]');await visitor.waitForFunction(id=>document.querySelector('[data-node-id="'+id+'"]')?.getAnimations().some(a=>a.constructor.name==='Animation'),f.targetId);
 assert.equal(await live.evaluate(el=>el.getAnimations().find(a=>a.constructor.name==='Animation').effect.getTiming().delay),630);
 await visitor.emulateMedia({reducedMotion:'reduce'});await visitor.waitForFunction(id=>document.querySelector('[data-node-id="'+id+'"]')?.getAnimations().length===0,f.targetId);assert.deepEqual(errors,[]);
});

test('EDT-040 no-code causal event chain uses native finish, scope, undo, save, publication and cancellation without changing individual timing',async t=>{
 const f=await fixture(t,{multi:true,shared:true,sequence:true});const editor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});editor.setDefaultTimeout(10000);const errors=[];editor.on('pageerror',err=>errors.push(err.message));
 await editor.goto(f.origin+'/editor-v2/index.html');await openLayers(editor);
 const source=editor.locator('#layersTree .layer-row[data-node-id="'+f.headingId+'"]'),target=editor.locator('#layersTree .layer-row[data-node-id="'+f.targetId+'"]');
 const choose=async()=>{await target.click();await source.click({modifiers:['Control']});if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();};
 await choose();await editor.locator('.canvas-devices [data-device="mobile"]').click();
 const panel=editor.locator('[data-shared-motion-timeline]');await panel.waitFor();const action=key=>panel.locator('[data-shared-motion-chain-action="'+key+'"]');
 await action('propose').click();assert.deepEqual(await panel.locator('[data-shared-motion-chain-rows] li').allTextContents(),['Keyframe heading','Timeline target']);assert.equal(f.writes.length,0);
 await action('play').click();await editor.waitForFunction(id=>document.querySelector('.node[data-node-id="'+id+'"]')?.getAnimations().some(a=>a.constructor.name==='Animation'),f.headingId);
 assert.equal(await editor.locator('.node[data-node-id="'+f.targetId+'"]').evaluate(el=>el.getAnimations().filter(a=>a.constructor.name==='Animation').length),0);
 await editor.waitForFunction(id=>document.querySelector('.node[data-node-id="'+id+'"]')?.getAnimations().some(a=>a.constructor.name==='Animation'),f.targetId);
 await action('stop').click();await action('apply').click();await panel.waitFor();
 await editor.locator('#undo').click();await panel.waitFor();await action('propose').click();assert.match(await panel.locator('[data-shared-motion-chain-status]').textContent(),/még nincs/);
 await editor.locator('#redo').click();await panel.waitFor();await action('propose').click();assert.equal(await action('apply').isDisabled(),true);
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
 const saved=f.draft.pages[f.pageId];assert.deepEqual(saved.metadata.motionChains,{version:1,mobile:[f.headingId,f.targetId]});assert.equal(saved.nodes[f.targetId].metadata.motionKeyframes.desktop.delay,0);assert.equal(saved.nodes[f.targetId].metadata.motionKeyframes.mobile,undefined);assert.equal(f.published.metadata.motionChains,undefined);
 await editor.reload();await openLayers(editor);await editor.locator('.canvas-devices [data-device="mobile"]').click();await choose();await action('propose').click();assert.match(await panel.locator('[data-shared-motion-chain-status]').textContent(),/már alkalmazva/);
 f.publishFixture();
 // The root Advanced inspector exposes explicit recovery before an invalidating edit.
 const rootRow=editor.locator('#layersTree .layer-row[data-node-id="'+saved.rootId+'"]');await rootRow.click();await editor.locator('#inspectorTabAdvanced').click();
 const clear=editor.locator('[data-motion-chain-clear="mobile"]');await clear.waitFor();await clear.click();assert.equal(await clear.count(),0);await editor.locator('#undo').click();await clear.waitFor();
 const visitor=await f.browser.newPage({viewport:{width:390,height:900},reducedMotion:'no-preference'});visitor.on('pageerror',err=>errors.push(err.message));
 await visitor.addInitScript(({a,b})=>{window.chainLog=[];const native=Element.prototype.animate;Element.prototype.animate=function(...args){const result=native.apply(this,args);if([a,b].includes(this.dataset.nodeId)){window.chainLog.push({id:this.dataset.nodeId,event:'start'});result.finished.then(()=>window.chainLog.push({id:this.dataset.nodeId,event:'finish'}),()=>window.chainLog.push({id:this.dataset.nodeId,event:'cancel'}));}return result;};},{a:f.headingId,b:f.targetId});
 await visitor.goto(f.origin+'/p/keyframes');await visitor.waitForFunction(()=>window.chainLog.length===1);assert.deepEqual(await visitor.evaluate(()=>window.chainLog),[{id:f.headingId,event:'start'}]);
 await visitor.waitForFunction(id=>window.chainLog.some(x=>x.id===id&&x.event==='start'),f.targetId);assert.deepEqual((await visitor.evaluate(()=>window.chainLog)).slice(0,3),[{id:f.headingId,event:'start'},{id:f.headingId,event:'finish'},{id:f.targetId,event:'start'}]);
 await visitor.reload();await visitor.waitForFunction(()=>window.chainLog.length===1);await visitor.locator('[data-node-id="'+f.headingId+'"]').evaluate(el=>el.getAnimations().find(a=>a.constructor.name==='Animation').cancel());await visitor.waitForTimeout(800);
 assert.equal(await visitor.evaluate(id=>window.chainLog.some(x=>x.id===id),f.targetId),false);
 await visitor.reload();await visitor.waitForFunction(()=>window.chainLog.length===1);await visitor.emulateMedia({reducedMotion:'reduce'});await visitor.waitForTimeout(800);
 assert.equal(await visitor.evaluate(id=>window.chainLog.some(x=>x.id===id),f.targetId),false);
 assert.deepEqual(errors,[]);
});

test('EDT-040 no-code perspective track toggles locally, validates, previews native 3D and persists without changing legacy timing',async t=>{
 const f=await fixture(t);const editor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});editor.setDefaultTimeout(10000);const errors=[];editor.on('pageerror',e=>errors.push(e.message));
 await editor.goto(f.origin+'/editor-v2/index.html');const heading=editor.locator('.node[data-node-id="'+f.headingId+'"]'),panel=await selectInspector(editor,heading,{layerId:f.headingId});
 await panel.locator(selector('new')).click();await panel.locator(selector('depth-add')).click();assert.equal(await panel.locator(field('perspective')).inputValue(),'1400');assert.equal(await panel.locator(field('trigger')+' option[value="scroll-progress"]').count(),0);
 await panel.locator(field('depthAxis')).selectOption('x');await panel.locator(field('perspective')).fill('900');await panel.locator(field('tilt')).first().fill('9');await panel.locator(selector('apply')).click();assert.match(await panel.locator('.motion-keyframes-status.property-validation').textContent(),/1000–1800 px/);
 await panel.locator(field('perspective')).fill('1500');await panel.locator(selector('apply')).click();assert.equal(f.writes.length,0);assert.equal(await heading.evaluate(el=>el.getAnimations().length),0);
 const play=editor.locator('[data-motion-preview-action="play"]'),stop=editor.locator('[data-motion-preview-action="stop"]');await play.click();await editor.waitForFunction(id=>document.querySelector('.node[data-node-id="'+id+'"]')?.getAnimations().some(a=>a.effect.getKeyframes().some(k=>k.transform?.includes('perspective(1500px)'))),f.headingId);assert.ok((await heading.evaluate(el=>el.getAnimations()[0].effect.getKeyframes().map(k=>k.transform))).some(k=>k.includes('rotateX(9deg)')));await stop.click();
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));const saved=f.draft.pages[f.pageId].nodes[f.headingId].metadata.motionKeyframes.desktop;assert.deepEqual(saved.depth,{axis:'x',perspective:1500});assert.equal(saved.frames[0].tilt,9);assert.equal(f.published.nodes[f.headingId].metadata.motionKeyframes,undefined);
 await editor.reload();await selectInspector(editor,heading,{layerId:f.headingId});assert.equal(await panel.locator(field('perspective')).inputValue(),'1500');await panel.locator(selector('depth-remove')).click();assert.equal(await panel.locator(field('tilt')).count(),0);assert.equal(await panel.locator(field('trigger')+' option[value="scroll-progress"]').count(),1);await panel.locator(selector('apply')).click();await editor.locator('#undo').click();assert.equal(await panel.locator(field('perspective')).inputValue(),'1500');
 f.publishFixture();const guest=await f.browser.newPage({viewport:{width:390,height:900},reducedMotion:'no-preference'});await guest.goto(f.origin+'/p/keyframes');const publicNode=guest.locator('[data-node-id="'+f.headingId+'"]');await publicNode.waitFor();await guest.waitForFunction(id=>document.querySelector('[data-node-id="'+id+'"]')?.getAnimations().some(a=>a.effect.getKeyframes().some(k=>k.transform?.includes('perspective(1500px)'))),f.headingId);assert.equal(await publicNode.innerText(),'Readable keyframes');await guest.emulateMedia({reducedMotion:'reduce'});await guest.waitForFunction(id=>document.querySelector('[data-node-id="'+id+'"]')?.getAnimations().length===0,f.headingId);assert.deepEqual(errors,[]);
});

test('EDT-040 no-code hover tilt is local until Apply and Save, public only after publication',async t=>{
 const f=await fixture(t);const editor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});editor.setDefaultTimeout(10000);const errors=[];editor.on('pageerror',e=>errors.push(e.message));
 await editor.goto(f.origin+'/editor-v2/index.html');const heading=editor.locator('.node[data-node-id="'+f.headingId+'"]'),panel=await selectInspector(editor,heading,{layerId:f.headingId});
 await panel.locator(selector('new-hover')).click();assert.equal(await panel.locator(field('trigger')).inputValue(),'on-hover');assert.equal(await panel.locator(field('delay')).isDisabled(),true);assert.equal(await panel.locator(field('iterations')).isDisabled(),true);assert.equal(await panel.locator(field('tilt')).count(),3);
 await panel.locator(field('tilt')).nth(1).fill('9');await panel.locator(selector('apply')).click();assert.match(await panel.locator('.motion-keyframes-status.property-validation').textContent(),/±8°/);assert.equal(f.writes.length,0);
 await panel.locator(field('tilt')).nth(1).fill('7');await panel.locator(field('depthAxis')).selectOption('x');await panel.locator(selector('apply')).click();assert.equal(f.writes.length,0);assert.equal(await heading.evaluate(el=>el.getAnimations().length),0);
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));const saved=f.draft.pages[f.pageId].nodes[f.headingId].metadata.motionKeyframes.desktop;assert.equal(saved.trigger,'on-hover');assert.equal(saved.frames[1].tilt,7);assert.equal(saved.depth.axis,'x');assert.equal(f.published.nodes[f.headingId].metadata.motionKeyframes,undefined);
 await editor.reload();await selectInspector(editor,heading,{layerId:f.headingId});assert.equal(await panel.locator(field('trigger')).inputValue(),'on-hover');assert.equal(await panel.locator(field('tilt')).nth(1).inputValue(),'7');
 f.publishFixture();const visitor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});visitor.on('pageerror',e=>errors.push(e.message));await visitor.addInitScript(()=>{window.hoverLog=[];const native=Element.prototype.animate;Element.prototype.animate=function(...args){const result=native.apply(this,args);if(this.dataset.nodeId)window.hoverLog.push({id:this.dataset.nodeId,frames:result.effect.getKeyframes()});return result}});
 await visitor.goto(f.origin+'/p/keyframes');const live=visitor.locator('[data-node-id="'+f.headingId+'"]');await live.waitFor();assert.equal(await visitor.evaluate(id=>window.hoverLog.filter(x=>x.id===id).length,f.headingId),0);await live.hover();await visitor.waitForFunction(id=>window.hoverLog.some(x=>x.id===id&&x.frames.some(k=>k.transform?.includes('rotateX(7deg)'))),f.headingId);assert.equal(await live.innerText(),'Readable keyframes');await visitor.mouse.move(1,1);await visitor.waitForFunction(id=>document.querySelector('[data-node-id="'+id+'"]')?.getAnimations().length===0,f.headingId);assert.deepEqual(errors,[]);
});

test('EDT-040 no-code decoration restricts gallery to visual nodes, edits typed color and strength, saves and publishes separately',async t=>{
 const f=await fixture(t,{filter:true});const editor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});editor.setDefaultTimeout(10000);const errors=[];editor.on('pageerror',e=>errors.push(e.message));
 await editor.goto(f.origin+'/editor-v2/index.html');const heading=editor.locator('.node[data-node-id="'+f.headingId+'"]'),icon=editor.locator('.node[data-node-id="'+f.targetId+'"]');
 const panel=await selectInspector(editor,heading,{layerId:f.headingId});await panel.locator('[data-motion-factory-gallery] summary').click();await panel.locator(field('presetQuery')).fill('glow');assert.equal(await panel.locator(field('presetChoice')+' option[value="glow-pulse"]').count(),0);
 await selectInspector(editor,icon,{layerId:f.targetId});await panel.locator(selector('new')).click();await panel.locator(field('decorationKind')).selectOption('blur');
 assert.equal(await panel.locator(field('strength')).count(),2);assert.equal(await panel.locator(field('delay')).isDisabled(),true);assert.equal(await panel.locator(selector('depth-add')).isDisabled(),true);assert.equal(await panel.locator(field('trigger')+' option').count(),2);
 await panel.locator(field('strength')).first().fill('4');await panel.locator(selector('apply')).click();assert.match(await panel.locator('.motion-keyframes-status.property-validation').textContent(),/tartományon kívüli/);
 await panel.locator(field('strength')).first().fill('2.5');await panel.locator(field('decorationKind')).selectOption('glow');await panel.locator(field('decorationColor')).fill('#123456');await panel.locator(selector('apply')).click();assert.equal(f.writes.length,0);assert.equal(await icon.evaluate(el=>el.getAnimations().length),0);
 const play=editor.locator('[data-motion-preview-action="play"]');await play.click();await editor.waitForFunction(id=>document.querySelector('.node[data-node-id="'+id+'"]')?.getAnimations().some(a=>a.effect.getKeyframes().some(k=>k.filter?.includes('drop-shadow'))),f.targetId);
 await editor.locator('[data-motion-preview-action="stop"]').click();assert.equal(await icon.evaluate(el=>getComputedStyle(el).filter),'none');
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));let saved=f.draft.pages[f.pageId].nodes[f.targetId].metadata.motionKeyframes.desktop;assert.deepEqual(saved.decoration,{kind:'glow',color:'#123456'});assert.equal(saved.frames[0].strength,2.5);assert.equal(f.published.nodes[f.targetId].metadata.motionKeyframes,undefined);
 await editor.reload();await selectInspector(editor,icon,{layerId:f.targetId});assert.equal(await panel.locator(field('decorationColor')).inputValue(),'#123456');await panel.locator(field('decorationKind')).selectOption('off');assert.equal(await panel.locator(field('strength')).count(),0);await panel.locator(selector('apply')).click();await editor.locator('#undo').click();assert.equal(await panel.locator(field('decorationColor')).inputValue(),'#123456');
 f.publishFixture();const guest=await f.browser.newPage({viewport:{width:390,height:900},reducedMotion:'no-preference'});await guest.addInitScript(id=>{window.filterLog=[];const native=Element.prototype.animate;Element.prototype.animate=function(...args){const result=native.apply(this,args);if(this.dataset.nodeId===id)window.filterLog.push(result.effect.getKeyframes());return result};},f.targetId);
 await guest.goto(f.origin+'/p/keyframes');await guest.waitForFunction(()=>window.filterLog.length===1);assert.ok((await guest.evaluate(()=>window.filterLog[0])).some(k=>k.filter?.includes('drop-shadow')));assert.deepEqual(errors,[]);
});

test('EDT-040 no-code gradient chooses the authored background and axis, previews, saves, undoes and publishes separately',async t=>{
 const f=await fixture(t,{gradient:true});const editor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});editor.setDefaultTimeout(10000);const errors=[];editor.on('pageerror',e=>errors.push(e.message));
 await editor.goto(f.origin+'/editor-v2/index.html');const heading=editor.locator('.node[data-node-id="'+f.headingId+'"]'),space=editor.locator('.node[data-node-id="'+f.targetId+'"]');
 const panel=await selectInspector(editor,heading,{layerId:f.headingId});await panel.locator('[data-motion-factory-gallery] summary').click();await panel.locator(field('presetQuery')).fill('gradient');assert.equal(await panel.locator(field('presetChoice')+' option[value="gradient-drift"]').count(),0);
 await selectInspector(editor,space,{layerId:f.targetId});const background=editor.locator('[data-property-id="background.gradient"]');const title=background.locator('xpath=ancestor::section[1]').locator(':scope > .inspector-group-title');if(await title.getAttribute('aria-expanded')==='false')await title.click();const authored='linear-gradient(135deg, #111827 0%, #475569 100%)';await background.locator('select:not(.property-token-picker)').selectOption(authored);
 const before=await space.evaluate(el=>getComputedStyle(el).backgroundImage);assert.match(before,/linear-gradient/);
 await panel.locator('[data-motion-factory-gallery] summary').click();await panel.locator(field('presetQuery')).fill('gradient');assert.equal(await panel.locator(field('presetChoice')+' option[value="gradient-drift"]').count(),1);
 await panel.locator(selector('preset-preview')).click();await editor.waitForFunction(()=>document.querySelector('[data-motion-preset-sample]')?.getAnimations().some(a=>a.effect.getKeyframes().some(k=>k.backgroundSize==='130% 100%')));await panel.locator(selector('preset-stop')).click();await panel.locator(selector('preset-load')).click();
 await panel.locator(field('gradientAxis')).selectOption('y');await panel.locator(field('strength')).nth(1).fill('2.5');await panel.locator(selector('apply')).click();assert.equal(f.writes.length,0);
 await editor.locator('[data-motion-preview-action="play"]').click();await editor.waitForFunction(id=>document.querySelector('.node[data-node-id="'+id+'"]')?.getAnimations().some(a=>a.effect.getKeyframes().some(k=>k.backgroundSize==='100% 125%')),f.targetId);await editor.locator('[data-motion-preview-action="stop"]').click();assert.equal(await space.evaluate(el=>getComputedStyle(el).backgroundImage),before);
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));const saved=f.draft.pages[f.pageId].nodes[f.targetId];assert.equal(saved.responsive.desktop.backgroundImage,authored);assert.deepEqual(saved.metadata.motionKeyframes.desktop.decoration,{kind:'gradient',axis:'y'});assert.equal(saved.metadata.motionKeyframes.desktop.frames[1].strength,2.5);assert.equal(f.published.nodes[f.targetId].metadata.motionKeyframes,undefined);
 await editor.reload();await selectInspector(editor,space,{layerId:f.targetId});assert.equal(await panel.locator(field('gradientAxis')).inputValue(),'y');await panel.locator(field('decorationKind')).selectOption('off');await panel.locator(selector('apply')).click();await editor.locator('#undo').click();assert.equal(await panel.locator(field('gradientAxis')).inputValue(),'y');
 f.publishFixture();const visitor=await f.browser.newPage({viewport:{width:1366,height:900},reducedMotion:'no-preference'});await visitor.addInitScript(id=>{window.gradientLog=[];const native=Element.prototype.animate;Element.prototype.animate=function(...args){const result=native.apply(this,args);if(this.dataset.nodeId===id)window.gradientLog.push(result.effect.getKeyframes());return result}},f.targetId);
 await visitor.goto(f.origin+'/p/keyframes');await visitor.waitForFunction(()=>window.gradientLog.length===1);assert.ok((await visitor.evaluate(()=>window.gradientLog[0])).some(k=>k.backgroundSize==='100% 125%'));const live=visitor.locator('[data-node-id="'+f.targetId+'"]');assert.equal(await live.getAttribute('aria-hidden'),'true');assert.equal(await live.evaluate(el=>getComputedStyle(el).backgroundImage),before);assert.deepEqual(errors,[]);
});

test('EDT-040 no-code color pulse uses the authored background and typed target, previews and publishes separately',async t=>{
 const f=await fixture(t,{gradient:true});const editor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});editor.setDefaultTimeout(10000);const errors=[];editor.on('pageerror',e=>errors.push(e.message));
 await editor.goto(f.origin+'/editor-v2/index.html');const heading=editor.locator('.node[data-node-id="'+f.headingId+'"]'),space=editor.locator('.node[data-node-id="'+f.targetId+'"]');
 const panel=await selectInspector(editor,heading,{layerId:f.headingId});await panel.locator('[data-motion-factory-gallery] summary').click();await panel.locator(field('presetQuery')).fill('color');assert.equal(await panel.locator(field('presetChoice')+' option[value="color-pulse"]').count(),0);
 await selectInspector(editor,space,{layerId:f.targetId});const background=editor.locator('[data-property-id="background.color"]'),title=background.locator('xpath=ancestor::section[1]').locator(':scope > .inspector-group-title');if(await title.getAttribute('aria-expanded')==='false')await title.click();await background.locator('input[type="color"]').evaluate(input=>{input.value='#000064';input.dispatchEvent(new Event('change',{bubbles:true}))});
 const before=await space.evaluate(el=>getComputedStyle(el).backgroundColor);assert.equal(before,'rgb(0, 0, 100)');
 await panel.locator('[data-motion-factory-gallery] summary').click();await panel.locator(field('presetQuery')).fill('color');assert.equal(await panel.locator(field('presetChoice')+' option[value="color-pulse"]').count(),1);
 await panel.locator(selector('preset-preview')).click();await editor.waitForFunction(()=>document.querySelector('[data-motion-preset-sample]')?.getAnimations().some(a=>a.effect.getKeyframes().some(k=>k.backgroundColor==='rgb(99, 43, 43)')));await panel.locator(selector('preset-stop')).click();await panel.locator(selector('preset-load')).click();assert.equal(await panel.locator(field('duration')).getAttribute('min'),'400');
 await panel.locator(field('decorationColor')).fill('#c86400');await panel.locator(field('strength')).nth(1).fill('2.5');await panel.locator(field('strength')).first().fill('1');await panel.locator(selector('apply')).click();assert.match(await panel.locator('.motion-keyframes-status.property-validation').textContent(),/semleges kezdő/);await panel.locator(field('strength')).first().fill('0');await panel.locator(selector('apply')).click();assert.equal(f.writes.length,0);
 await editor.locator('[data-motion-preview-action="play"]').click();await editor.waitForFunction(id=>document.querySelector('.node[data-node-id="'+id+'"]')?.getAnimations().some(a=>a.effect.getKeyframes().some(k=>k.backgroundColor==='rgb(50, 25, 75)')),f.targetId);await editor.locator('[data-motion-preview-action="stop"]').click();assert.equal(await space.evaluate(el=>getComputedStyle(el).backgroundColor),before);
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));const saved=f.draft.pages[f.pageId].nodes[f.targetId];assert.equal(saved.responsive.desktop.backgroundColor,'#000064');assert.deepEqual(saved.metadata.motionKeyframes.desktop.decoration,{kind:'color',color:'#c86400'});assert.equal(saved.metadata.motionKeyframes.desktop.frames[1].strength,2.5);assert.equal(f.published.nodes[f.targetId].metadata.motionKeyframes,undefined);
 await editor.reload();await selectInspector(editor,space,{layerId:f.targetId});assert.equal(await panel.locator(field('decorationColor')).inputValue(),'#c86400');await panel.locator(field('decorationKind')).selectOption('off');await panel.locator(selector('apply')).click();await editor.locator('#undo').click();assert.equal(await panel.locator(field('decorationColor')).inputValue(),'#c86400');
 f.publishFixture();const visitor=await f.browser.newPage({viewport:{width:1366,height:900},reducedMotion:'no-preference'});await visitor.addInitScript(id=>{window.colorLog=[];const native=Element.prototype.animate;Element.prototype.animate=function(...args){const result=native.apply(this,args);if(this.dataset.nodeId===id)window.colorLog.push(result.effect.getKeyframes());return result}},f.targetId);
 await visitor.goto(f.origin+'/p/keyframes');await visitor.waitForFunction(()=>window.colorLog.length===1);assert.ok((await visitor.evaluate(()=>window.colorLog[0])).some(k=>k.backgroundColor==='rgb(50, 25, 75)'));const live=visitor.locator('[data-node-id="'+f.targetId+'"]');await visitor.waitForFunction(id=>document.querySelector('[data-node-id="'+id+'"]')?.getAnimations().length===0,f.targetId);assert.equal(await live.getAttribute('aria-hidden'),'true');assert.equal(await live.evaluate(el=>getComputedStyle(el).backgroundColor),before);assert.deepEqual(errors,[]);
});

test('EDT-040 no-code animation pivot selects nine anchors, previews, saves, undoes and publishes separately',async t=>{
 const f=await fixture(t,{gradient:true,pivot:true});const editor=await f.browser.newPage({viewport:{width:1440,height:900},reducedMotion:'no-preference'});editor.setDefaultTimeout(10000);const errors=[];editor.on('pageerror',e=>errors.push(e.message));
 await editor.goto(f.origin+'/editor-v2/index.html');const heading=editor.locator('.node[data-node-id="'+f.headingId+'"]'),space=editor.locator('.node[data-node-id="'+f.targetId+'"]');
 const panel=await selectInspector(editor,space,{layerId:f.targetId});await panel.locator('[data-motion-factory-gallery] summary').click();await panel.locator(field('presetQuery')).fill('pivot');assert.equal(await panel.locator(field('presetChoice')+' option[value="corner-pivot"]').count(),0);
 await selectInspector(editor,heading,{layerId:f.headingId});await panel.locator('[data-motion-factory-gallery] summary').click();await panel.locator(field('presetQuery')).fill('pivot');assert.equal(await panel.locator(field('presetChoice')+' option[value="corner-pivot"]').count(),1);
 await panel.locator(selector('preset-load')).click();assert.equal(await panel.locator(field('origin')+' option').count(),10);assert.equal(await panel.locator(field('origin')).inputValue(),'0,0');
 await panel.locator(field('origin')).selectOption('100,0');await panel.locator(selector('apply')).click();assert.equal(f.writes.length,0);
 const before=await heading.evaluate(el=>getComputedStyle(el).transformOrigin);
 await editor.locator('[data-motion-preview-action="play"]').click();await editor.waitForFunction(id=>document.querySelector('.node[data-node-id="'+id+'"]')?.getAnimations().some(a=>a.effect.getKeyframes().every(k=>k.transformOrigin==='100% 0%')),f.headingId);await editor.locator('[data-motion-preview-action="stop"]').click();assert.equal(await heading.evaluate(el=>getComputedStyle(el).transformOrigin),before);
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));assert.deepEqual(f.draft.pages[f.pageId].nodes[f.headingId].metadata.motionKeyframes.desktop.origin,{x:100,y:0});assert.equal(f.published.nodes[f.headingId].metadata.motionKeyframes,undefined);
 await editor.reload();await selectInspector(editor,heading,{layerId:f.headingId});assert.equal(await panel.locator(field('origin')).inputValue(),'100,0');await panel.locator(field('origin')).selectOption('inherit');await panel.locator(selector('apply')).click();await editor.locator('#undo').click();assert.equal(await panel.locator(field('origin')).inputValue(),'100,0');
 f.publishFixture();const visitor=await f.browser.newPage({viewport:{width:1366,height:900},reducedMotion:'no-preference'});await visitor.addInitScript(id=>{window.pivotLog=[];const native=Element.prototype.animate;Element.prototype.animate=function(...args){const result=native.apply(this,args);if(this.dataset.nodeId===id)window.pivotLog.push(result.effect.getKeyframes());return result}},f.headingId);
 await visitor.goto(f.origin+'/p/keyframes');await visitor.waitForFunction(()=>window.pivotLog.length===1);assert.ok((await visitor.evaluate(()=>window.pivotLog[0])).every(k=>k.transformOrigin==='100% 0%'));assert.deepEqual(errors,[]);
});
