import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright';
import { createDocument } from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import { createEditorState, activePage } from '../../public/editor-v2/core/state.js?v=20261205-public-parity-v1';
import { execute } from '../../public/editor-v2/core/commands.js?v=20261205-public-parity-v1';
import { MOTION_STYLE_OPTIONS } from '../../public/editor-v2/core/motion-style.js';

test('EDT-040 motion controls are visible, typed, allowlisted and reduced-motion safe', async t => {
  const state = createEditorState(createDocument());
  const pageId = state.document.activePageId;
  execute(state, { type: 'element.add', payload: { type: 'heading', parentId: activePage(state).rootId, name: 'Motion heading' } });
  const headingId = state.selection.primaryId;
  execute(state, { type: 'content.properties.set', payload: { nodeId: headingId, patch: { text: 'Readable motion content', level: '2' } } });
  const draft = structuredClone(state.document);
  let revision = 1;
  const root = resolve(import.meta.dirname, '../../public');
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const json = data => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(data)); };
    if (url.pathname === '/api/admin/editor') {
      if (req.method === 'GET') return json({ ok: true, data: { page: { id: pageId, document: draft, publishedRevisionId: 'published' }, revisions: [{ id: `revision-${revision}`, version: revision }] } });
      let body = '';
      for await (const chunk of req) body += chunk;
      const payload = JSON.parse(body);
      Object.assign(draft, payload.document);
      revision += 1;
      return json({ ok: true, data: { pageId, version: revision, revisionId: `revision-${revision}` } });
    }
    if (url.pathname === '/api/admin/pages') return json({ ok: true, data: [{ id: pageId, slug: 'motion', title: 'Motion', revision, isPublished: true }] });
    if (url.pathname.startsWith('/api/')) return json({ ok: true, data: {} });
    const path = url.pathname.startsWith('/p/') ? '/visual-page.html' : url.pathname;
    const file = resolve(root, `.${path}`);
    if (!file.startsWith(root + '/')) return res.writeHead(403).end();
    try {
      res.setHeader('content-type', { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[extname(file)] || 'application/octet-stream');
      res.end(await readFile(file));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || (process.env.CI ? undefined : '/usr/bin/chromium'), args: ['--no-sandbox'] });
  t.after(async () => { await browser.close(); await new Promise(done => server.close(done)); });

  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
  const heading = page.locator(`.node[data-node-id="${headingId}"]`);
  await heading.waitFor({ state: 'attached' });
  await heading.evaluate(el => el.click());
  if (await page.locator('#rightDock').evaluate(el => el.classList.contains('closed'))) await page.locator('#openInspector').click();
  await page.locator('.inspector-tabs button').first().click();
  const group = page.locator('.inspector-group-title').filter({ has: page.getByText('Animáció', { exact: true }) });
  await page.waitForFunction(() => [...document.querySelectorAll('#inspectorBody .inspector-group-title')].some(el => el.querySelector('strong')?.textContent === 'Animáció'));
  if (await group.getAttribute('aria-expanded') === 'false') await group.click();

  const entry = page.locator('[data-property-id="motion.entry"] select');
  const duration = page.locator('[data-property-id="motion.duration"] select');
  const delay = page.locator('[data-property-id="motion.delay"] select');
  const easing = page.locator('[data-property-id="motion.easing"] select');
  const trigger = page.locator('[data-property-id="motion.trigger"] select');
  assert.equal(await entry.inputValue(), 'none', 'motion defaults to disabled');
  assert.equal(await duration.inputValue(), '280ms', 'duration is bounded to the safe default');
  assert.equal(await delay.inputValue(), '0ms', 'entrance delay defaults to immediate');
  assert.equal(await easing.inputValue(), 'ease-out', 'easing defaults to a supported timing function');
  assert.equal(await trigger.inputValue(), 'on-load', 'the default keeps the existing load behavior');
  assert.equal(await entry.isVisible(), true, 'the control remains reachable in the Inspector');

  for(const name of ['sanci-entry-mask','sanci-entry-fold']){
    await entry.selectOption(name);await duration.selectOption('800ms');
    assert.equal(await heading.evaluate(el=>getComputedStyle(el).animationName),'none');
    await page.locator('[data-motion-preview-action="play"]').click();
    await page.waitForFunction(({id,name})=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().some(a=>a.animationName===name),{id:headingId,name});
    await page.locator('[data-motion-preview-action="stop"]').click();assert.equal(await heading.evaluate(el=>getComputedStyle(el).clipPath),'none');
  }
  // The actual edit canvas remains still as property changes or selection
  // redraw it; the explicit replay button may play only the selected node.
  await entry.selectOption('sanci-entry-left');
  await delay.selectOption('1000ms');
  assert.equal(await heading.evaluate(el=>getComputedStyle(el).animationDelay),'1s');
  assert.equal(await heading.evaluate(el=>getComputedStyle(el).animationName),'none','editing never autoplays authored motion');
  await trigger.selectOption('in-view');
  assert.equal(await heading.evaluate(el=>getComputedStyle(el).animationDelay),'0s','view progress ignores load delay');
  await duration.selectOption('800ms');
  await easing.selectOption('ease-in-out');
  const play=page.locator('[data-motion-preview-action="play"]');
  const stop=page.locator('[data-motion-preview-action="stop"]');
  await play.click();
  await page.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.dataset.motionPreview==='playing',headingId);
  assert.deepEqual(await heading.evaluate(el => ({
    name: getComputedStyle(el).animationName,
    duration: getComputedStyle(el).animationDuration,
    easing: getComputedStyle(el).animationTimingFunction,
    trigger: el.dataset.motionTrigger,
    timeline: getComputedStyle(el).animationTimeline,
    range: getComputedStyle(el).animationRange,
  })), {
    name: 'sanci-entry-left', duration: '0.8s', easing: 'ease-in-out',
    trigger: 'in-view', timeline: 'auto', range: 'normal'
  }, 'explicit edit replay uses the authored timing, with a finite time timeline even for a scroll-linked preset');
  const pause=page.locator('[data-motion-preview-action="pause"]');
  await pause.click();
  await page.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().some(animation=>animation.animationName==='sanci-entry-left'&&animation.playState==='paused'),headingId);
  assert.equal(await heading.getAttribute('data-motion-preview'),'playing','the authoring marker retains the live animation while paused');
  await play.click();
  await page.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.getAnimations().some(animation=>animation.animationName==='sanci-entry-left'&&animation.playState==='running'),headingId);
  await stop.click();
  assert.equal(await heading.evaluate(el=>getComputedStyle(el).animationName),'none','ending a replay restores the stable edit canvas');
  await play.click();
  await page.waitForFunction(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)?.dataset.motionPreview==='playing',headingId);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.deepEqual(await heading.evaluate(el => ({
    name: getComputedStyle(el).animationName,
    opacity: getComputedStyle(el).opacity,
    transform: getComputedStyle(el).transform,
    active: el.getAnimations().filter(animation => animation.animationName.startsWith('sanci-entry-')).length,
  })), { name: 'none', opacity: '1', transform: 'none', active: 0 }, 'reduced-motion never hides or displaces the authored content');

  await page.locator('#save').click();
  await page.waitForFunction(() => document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
  await page.reload();
  const reloadedHeading = page.locator(`.node[data-node-id="${headingId}"]`);
  await reloadedHeading.waitFor({ state: 'attached' });
  await reloadedHeading.evaluate(el => el.click());
  await page.waitForFunction(() => document.querySelector('[data-property-id="motion.entry"] select'));
  assert.deepEqual(await page.evaluate(() => Object.fromEntries(['motion.entry', 'motion.duration', 'motion.delay', 'motion.easing', 'motion.trigger'].map(id => [id, document.querySelector(`[data-property-id="${id}"] select`)?.value]))), {
    'motion.entry': 'sanci-entry-left',
    'motion.duration': '800ms',
    'motion.delay': '1000ms',
    'motion.easing': 'ease-in-out',
    'motion.trigger': 'in-view',
  }, 'Save/reload preserves the authored motion choices in the Inspector');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.deepEqual(await reloadedHeading.evaluate(el => ({
    name: getComputedStyle(el).animationName,
    opacity: getComputedStyle(el).opacity,
    transform: getComputedStyle(el).transform,
    active: el.getAnimations().filter(animation => animation.animationName.startsWith('sanci-entry-')).length,
  })), { name: 'none', opacity: '1', transform: 'none', active: 0 }, 'saved motion remains disabled when the visitor requests reduced motion');
  assert.deepEqual(errors, [], 'motion Inspector interaction emits no runtime errors');
});

test('EDT-040 public renderer ignores malformed persisted motion without hiding content', async t => {
  const state = createEditorState(createDocument());
  const pageId = state.document.activePageId;
  const page = activePage(state);
  execute(state, { type: 'element.add', payload: { type: 'heading', parentId: page.rootId, name: 'Legacy motion' } });
  const headingId = state.selection.primaryId;
  execute(state, { type: 'content.properties.set', payload: { nodeId: headingId, patch: { text: 'Readable legacy heading', level: '2' } } });
  const published = structuredClone(activePage(state));
  Object.assign(published.nodes[headingId].responsive.desktop, {
    animationName: 'sanci-entry-rise;display:none',
    animationDuration: '12s !important',
    animationDelay: '12s !important',
    animationTimingFunction: 'steps(9,end)',
    transition: 'all 42s linear',
  });

  const root = resolve(import.meta.dirname, '../../public');
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const json = data => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(data)); };
    if (url.pathname === '/api/public/pages') return json({ ok: true, data: { id: pageId, slug: 'legacy-motion', title: 'Legacy motion', content: published } });
    if (url.pathname === '/api/public/presentation') return json({ ok: true, data: { tokens: {} } });
    if (url.pathname.startsWith('/api/')) return json({ ok: true, data: {} });
    const path = url.pathname.startsWith('/p/') ? '/visual-page.html' : url.pathname;
    const file = resolve(root, `.${path}`);
    if (!file.startsWith(root + '/')) return res.writeHead(403).end();
    try {
      res.setHeader('content-type', { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[extname(file)] || 'application/octet-stream');
      res.end(await readFile(file));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || (process.env.CI ? undefined : '/usr/bin/chromium'), args: ['--no-sandbox'] });
  t.after(async () => { await browser.close(); await new Promise(done => server.close(done)); });

  const pageView = await browser.newPage();
  const errors = [];
  pageView.setDefaultTimeout(10000);
  pageView.on('pageerror', error => errors.push(error.message));
  await pageView.goto(`http://127.0.0.1:${server.address().port}/p/legacy-motion`);
  const heading = pageView.locator(`.creator-node[data-node-id="${headingId}"]`);
  await heading.waitFor({ state: 'attached' });
  const output = await heading.evaluate(el => ({
    text: el.textContent,
    inlineStyle: el.getAttribute('style') || '',
    animationName: getComputedStyle(el).animationName,
    display: getComputedStyle(el).display,
  }));
  assert.match(output.text, /Readable legacy heading/, 'malformed motion never removes the authored content');
  assert.doesNotMatch(output.inlineStyle, /animation-name|animation-duration|animation-delay|animation-timing-function|transition\s*:|display\s*:\s*none/i, 'untrusted motion values and injected declarations are omitted');
  assert.equal(output.animationName, 'none', 'an unsupported saved animation does not execute');
  assert.notEqual(output.display, 'none', 'an unsupported saved animation cannot hide the element');
  assert.deepEqual(errors, [], 'malformed persisted motion does not throw during public rendering');
});

test('EDT-040 published in-view motion follows the document scroll timeline', async t => {
  const state = createEditorState(createDocument());
  const pageId = state.document.activePageId;
  const pageModel = activePage(state);
  execute(state, { type: 'element.add', payload: { type: 'heading', parentId: pageModel.rootId, name: 'In-view motion' } });
  const headingId = state.selection.primaryId;
  execute(state, { type: 'content.properties.set', payload: { nodeId: headingId, patch: { text: 'Readable content enters the viewport', level: '2' } } });
  const published = structuredClone(activePage(state));
  Object.assign(published.nodes[headingId].responsive.desktop, {
    animationName: 'sanci-entry-rise',
    animationDuration: '180ms',
    animationTimingFunction: 'ease-out',
    motionTrigger: 'in-view',
    margin: '960px 0 0',
  });

  const root = resolve(import.meta.dirname, '../../public');
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const json = data => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(data)); };
    if (url.pathname === '/api/public/pages') return json({ ok: true, data: { id: pageId, slug: 'motion-scroll', title: 'Motion scroll', content: published } });
    if (url.pathname === '/api/public/presentation') return json({ ok: true, data: { tokens: {} } });
    if (url.pathname.startsWith('/api/')) return json({ ok: true, data: {} });
    const path = url.pathname.startsWith('/p/') ? '/visual-page.html' : url.pathname;
    const file = resolve(root, `.${path}`);
    if (!file.startsWith(root + '/')) return res.writeHead(403).end();
    try {
      res.setHeader('content-type', { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[extname(file)] || 'application/octet-stream');
      res.end(await readFile(file));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || (process.env.CI ? undefined : '/usr/bin/chromium'), args: ['--no-sandbox'] });
  t.after(async () => { await browser.close(); await new Promise(done => server.close(done)); });

  const pageView = await browser.newPage({ viewport: { width: 1280, height: 640 } });
  pageView.setDefaultTimeout(10000);
  const errors = [];
  pageView.on('pageerror', error => errors.push(error.message));
  await pageView.goto(`http://127.0.0.1:${server.address().port}/p/motion-scroll`);
  const heading = pageView.locator(`.creator-node[data-node-id="${headingId}"]`);
  await heading.waitFor({ state: 'attached' });
  assert.equal(await pageView.evaluate(() => CSS.supports('animation-timeline', 'view()') && CSS.supports('animation-range', 'entry 0% entry 100%')), true,
    'the browser used for this acceptance check supports the progressive scroll timeline');
  assert.equal(await heading.getAttribute('data-motion-trigger'), 'in-view');
  assert.deepEqual(await heading.evaluate(el => ({
    timeline: getComputedStyle(el).animationTimeline,
    range: getComputedStyle(el).animationRange,
    text: el.textContent,
    belowFold: el.getBoundingClientRect().top > innerHeight,
  })), { timeline: 'view()', range: 'entry', text: 'Readable content enters the viewport', belowFold: true },
  'the published Page Model keeps the authored content below the fold and binds its finite entrance to view progress');
  await pageView.evaluate(() => window.scrollTo(0, 1200));
  await pageView.waitForFunction(id => {
    const node = document.querySelector(`[data-node-id="${CSS.escape(id)}"]`);
    return node && node.getBoundingClientRect().top < innerHeight && getComputedStyle(node).opacity === '1';
  }, headingId);
  assert.deepEqual(errors, [], 'scroll-triggered public motion produces no runtime error');
});

test('EDT-040 every finite keyframe preserves the authored base and attention never hides text',async t=>{
  const css=await readFile(new URL('../../public/editor-v2/editor-motion.css',import.meta.url),'utf8');
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(process.env.CI?undefined:'/usr/bin/chromium'),args:['--no-sandbox']});
  t.after(()=>browser.close());
  const page=await browser.newPage({reducedMotion:'no-preference'});
  await page.setContent(`<style>${css}</style><main></main>`);
  const result=await page.evaluate(async names=>{
    const main=document.querySelector('main');
    const authored={opacity:'.65',rotate:'8deg',scale:'1.2',translate:'8px 0px',filter:'brightness(1.15)',clipPath:'inset(2px)'};
    const make=(name,{authoring=false,tag='div'}={})=>{
      const el=document.createElement(tag);el.className=authoring?'node':'visual-editor-node';
      if(authoring)el.dataset.motionAuthoring='';
      Object.assign(el.style,authored,{animationName:name,animationDuration:'800ms',animationDelay:'600ms',animationTimingFunction:'linear',transition:'opacity 240ms ease-out'});
      el.textContent='Megmaradó tartalom';main.append(el);return el;
    };
    const sampled=[];
    for(const name of names){
      const el=make(name);
      const animations=el.getAnimations();
      if(animations.length!==1){sampled.push({name,error:'missing animation'});continue}
      const animation=animations[0];
      animation.pause();await animation.ready;
      animation.currentTime=1000;
      const mid=getComputedStyle(el).opacity,midClip=getComputedStyle(el).clipPath,midTransform=getComputedStyle(el).transform;
      animation.finish();
      const resolved=getComputedStyle(el);
      const matrix=resolved.transform==='none'||new DOMMatrix(resolved.transform).isIdentity;
      sampled.push({name,mid:Number(mid),midClip,midTransform,clipPath:resolved.clipPath,opacity:resolved.opacity,rotate:resolved.rotate,scale:resolved.scale,translate:resolved.translate.split(' ')[0],filter:resolved.filter,identity:matrix,iterations:animation.effect.getTiming().iterations});
    }
    const edit=make('sanci-entry-rise',{authoring:true});edit.dataset.motionTrigger='in-view';
    const idle={name:getComputedStyle(edit).animationName,opacity:getComputedStyle(edit).opacity};
    edit.dataset.motionPreview='playing';
    const replay={name:getComputedStyle(edit).animationName,timeline:getComputedStyle(edit).animationTimeline,range:getComputedStyle(edit).animationRange,delay:getComputedStyle(edit).animationDelay};
    const control=make('sanci-entry-fade',{tag:'button'});control.focus();
    const focused={name:getComputedStyle(control).animationName,opacity:getComputedStyle(control).opacity};
    return {sampled,idle,replay,focused};
  },MOTION_STYLE_OPTIONS.animationName.slice(1).filter(name=>!['sanci-entry-word-reveal','sanci-entry-character-reveal','sanci-entry-line-reveal','sanci-entry-svg-draw','sanci-entry-svg-morph','sanci-entry-svg-arc','sanci-entry-svg-orbit'].includes(name)));
  assert.equal(result.sampled.length,16);
  for(const motion of result.sampled){
    assert.equal(motion.error,undefined,motion.name);
    assert.deepEqual({opacity:motion.opacity,rotate:motion.rotate,scale:motion.scale,translate:motion.translate,filter:motion.filter,identity:motion.identity,iterations:motion.iterations},{opacity:'0.65',rotate:'8deg',scale:'1.2',translate:'8px',filter:'brightness(1.15)',identity:true,iterations:1},motion.name+' restores all authored visual properties at completion');
    assert.equal(motion.clipPath,'inset(2px)',motion.name+' restores authored clipping');
    if(motion.name==='sanci-entry-mask')assert.match(motion.midClip,/inset\(0px 50%/,'native clip-path really reveals at midpoint');
    if(motion.name==='sanci-entry-fold')assert.match(motion.midTransform,/matrix3d/,'native perspective fold');
    if(/(pulse|bounce|wiggle|nudge)$/.test(motion.name))assert.equal(motion.mid,.65,motion.name+' never fades the text');
  }
  assert.deepEqual(result.idle,{name:'none',opacity:'0.65'});
  assert.deepEqual(result.replay,{name:'sanci-entry-rise',timeline:'auto',range:'normal',delay:'0s'});
  assert.deepEqual(result.focused,{name:'none',opacity:'0.65'},'keyboard focus immediately restores delayed content');
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.evaluate(()=>[...document.querySelectorAll('main>*')].every(el=>getComputedStyle(el).animationName==='none'&&getComputedStyle(el).transitionProperty==='none'&&getComputedStyle(el).opacity==='0.65')),true,'reduced motion disables all presets and typed transitions, including an explicit edit replay');
});
