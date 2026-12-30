import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {existsSync} from 'node:fs';
import {chromium,firefox,webkit} from 'playwright';
const selected=process.env.MOTION_TEST_BROWSER||'chromium';
const engines={chromium,firefox,webkit};
assert.ok(Object.hasOwn(engines,selected),'unsupported motion test engine');
import {originalVectorFixture} from '../helpers/lottie-vector-fixture.mjs';
const publicDir=resolve(import.meta.dirname,'../../public'),id='00000000-0000-4000-8000-000000000123';
test('Lottie renderer budget accepts the final in-budget host and fails closed beyond the cap',async t=>{
 const requests=[],external=[],limit=4,ids=Array.from({length:limit+1},(_,i)=>'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
 const host=asset=>'<div data-lottie-asset-id="'+asset+'" data-lottie-mode="manual"><div data-lottie-frame style="width:160px;height:160px"></div><button type="button" data-lottie-play>Play</button><span data-lottie-status role="status" aria-live="polite"></span></div>';
 const html='<!doctype html><meta charset="utf-8"><main id="root" data-creator-motion-policy="system">'+ids.map(host).join('')+'</main><script type="module" src="/editor-v2/test.js"></script>';
 const server=createServer(async(req,res)=>{const u=new URL(req.url,'http://127.0.0.1');requests.push(u.pathname+u.search);
  if(u.pathname==='/creator/tina/editor'){const origin='http://'+req.headers.host;res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':`default-src 'none'; script-src 'self' ${origin}/editor-v2/ ${origin}/assets/; style-src 'self' 'unsafe-inline'; connect-src 'self' ${origin}/creator/tina/; img-src 'none'; font-src 'none'; object-src 'none'; base-uri 'none'`});return res.end(html)}
  if(u.pathname==='/editor-v2/test.js'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end("import {mountLottieVectors,LOTTIE_RENDER_LIMIT} from '/editor-v2/core/lottie-vector-runtime.js?v=20261222-res013-font-registry-v2&yts=L&retry=edt042-v2&authored-breakpoints=v1';window.renderLimit=LOTTIE_RENDER_LIMIT;window.mediaIds=[];const originalFetch=window.fetch.bind(window);window.fetch=(input,...args)=>{const url=new URL(String(input),location.origin);if(url.pathname==='/creator/tina/media')window.mediaIds.push(url.searchParams.get('id'));return originalFetch(input,...args)};window.cleanup=mountLottieVectors(document.querySelector('main'),{editor:true});")}
  if(u.pathname==='/creator/tina/media'){res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(originalVectorFixture()))}
  const file=resolve(publicDir,'.'+u.pathname);if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
  try{const data=await readFile(file);res.writeHead(200,{'Content-Type':extname(file)==='.js'?'text/javascript':'application/octet-stream'});return res.end(data)}catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));let browser;
 t.after(async()=>{try{await browser?.close()}finally{server.closeAllConnections();await new Promise(done=>server.close(done))}});
 browser=await engines[selected].launch(selected==='chromium'?{executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']}:{headless:true});const origin='http://127.0.0.1:'+server.address().port;
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'no-preference'});page.on('pageerror',e=>external.push('pageerror:'+e.message));
 await page.addInitScript(()=>{window.IntersectionObserver=class{observe(){}disconnect(){}}});await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():(external.push(r.request().url()),r.abort()));await page.goto(origin+'/creator/tina/editor');
 assert.equal(await page.evaluate(()=>window.renderLimit),limit);const buttons=page.locator('[data-lottie-play]'),statuses=page.locator('[data-lottie-status]');
 for(let i=0;i<limit;i++){assert.equal(await buttons.nth(i).isVisible(),true,'in-budget host '+i+' remains operable');assert.equal(await buttons.nth(i).isHidden(),false);assert.equal(await statuses.nth(i).textContent(),'')}
 assert.equal(await buttons.nth(limit).isHidden(),true,'first over-budget control is hidden');assert.equal(await statuses.nth(limit).getAttribute('role'),'status');assert.equal(await statuses.nth(limit).getAttribute('aria-live'),'polite');assert.equal(await statuses.nth(limit).textContent(),'Az animációs megjelenítési keret betelt.');
 await buttons.nth(limit).evaluate(button=>button.click());await page.waitForTimeout(30);assert.deepEqual(await page.evaluate(()=>window.mediaIds),[],'over-budget host has no load handler and cannot fetch private media');
 await buttons.nth(limit-1).click();await page.locator('[data-lottie-asset-id]').nth(limit-1).waitFor({state:'attached'});try{await page.waitForFunction(index=>document.querySelectorAll('[data-lottie-asset-id]')[index]?.dataset.lottieState==='ready',limit-1,{timeout:8000})}catch{assert.fail(JSON.stringify({states:await page.locator('[data-lottie-asset-id]').evaluateAll(nodes=>nodes.map(node=>node.dataset.lottieState)),mediaIds:await page.evaluate(()=>window.mediaIds),external,requests}))}assert.deepEqual(await page.evaluate(()=>window.mediaIds),[ids[limit-1]],'the final in-budget host can load on explicit request');
 await page.evaluate(()=>window.cleanup());assert.deepEqual(external,[]);assert.equal(requests.filter(path=>path.includes('/creator/tina/media?')).length,1);
});
test('Lottie light self-hosted strict CSP plays validated original vector on explicit request and cleans up',async t=>{
 const requests=[],external=[],errors=[];let mediaAttempts=0,releaseRetryFetch,retryStartedResolve;
 const retryStarted=new Promise(resolve=>retryStartedResolve=resolve),retryGate=new Promise(resolve=>releaseRetryFetch=resolve);
 const baseHtml='<!doctype html><meta charset="utf-8"><main id="root" data-creator-motion-policy="system"><div data-lottie-asset-id="'+id+'" data-lottie-mode="manual"><div data-lottie-frame style="width:160px;height:160px"></div><button data-lottie-play>Play</button><span data-lottie-status role="status" aria-live="polite"></span></div></main><script type="module" src="/test.js"></script>';
 const server=createServer(async(req,res)=>{const u=new URL(req.url,'http://127.0.0.1');requests.push(u.pathname);
  if(u.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'none'; font-src 'none'; object-src 'none'"});return res.end(baseHtml)}
  if(u.pathname==='/test.js'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end("import {mountLottieVectors} from '/editor-v2/core/lottie-vector-runtime.js?v=20261222-res013-font-registry-v2&yts=L&retry=edt042-v2&authored-breakpoints=v1'; import {reserveMotionSlot} from '/editor-v2/core/motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1'; window.rendererErrors=[];window.leases=Array.from({length:8},()=>reserveMotionSlot(document,'mobile')); window.cleanup=mountLottieVectors(document.querySelector('main'),{device:'mobile',onError:error=>window.rendererErrors.push(error)});")}
  if(u.pathname==='/media/'+id){mediaAttempts++;if(mediaAttempts===1){res.writeHead(503,{'Content-Type':'text/plain'});return res.end('private-token=hostile@example.test');}if(mediaAttempts===2){retryStartedResolve();await retryGate}res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(originalVectorFixture()))}
  const file=resolve(publicDir,'.'+u.pathname);if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
  try{res.writeHead(200,{'Content-Type':extname(file)==='.js'?'text/javascript':'application/octet-stream'});return res.end(await readFile(file))}catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));let browser;
 t.after(async()=>{try{await browser?.close()}finally{server.closeAllConnections();await new Promise(done=>server.close(done))}});
 browser=await engines[selected].launch(selected==='chromium'?{executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']}:{headless:true});const origin='http://127.0.0.1:'+server.address().port;
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'no-preference'});page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():((external.push(r.request().url())),r.abort()));
 await page.goto(origin);await page.locator('[data-lottie-state=unavailable]').waitFor();const retry=page.getByRole('button',{name:'Lottie animáció újrapróbálása'});assert.equal(await retry.isVisible(),true);assert.equal(await retry.isDisabled(),false);assert.equal(await page.locator('[data-lottie-status]').textContent(),'Az animáció nem érhető el. Próbáld újra.');assert.deepEqual(await page.evaluate(()=>window.rendererErrors),[{type:'lottie'}]);
 await page.emulateMedia({reducedMotion:'reduce'});await retry.click();await retryStarted;assert.equal(await page.locator('[data-lottie-status]').textContent(),'Újrapróbálás folyamatban.');releaseRetryFetch();await page.locator('[data-lottie-state=ready]').waitFor();assert.equal(await page.locator('[data-lottie-status]').textContent(),'');assert.equal(await page.getByRole('button',{name:'Play'}).isDisabled(),true);assert.deepEqual(await page.evaluate(()=>window.rendererErrors),[{type:'lottie'}]);await page.emulateMedia({reducedMotion:'no-preference'});const groups=()=>page.locator('svg g').evaluateAll(nodes=>nodes.map(e=>e.getAttribute('transform')));
 const before=await groups();await page.getByRole('button',{name:'Play'}).click();await page.waitForTimeout(120);
 assert.deepEqual(await groups(),before,'saturation leaves the rendered vector static');
 assert.match(await page.locator('[data-lottie-status]').textContent(),/Próbáld újra/);
 await page.evaluate(()=>window.leases.pop()());
 await page.getByRole('button',{name:'Play'}).click();await page.waitForFunction(initial=>JSON.stringify([...document.querySelectorAll('svg g')].map(e=>e.getAttribute('transform')))!==JSON.stringify(initial),before);
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.waitForFunction(()=>window.lottie.getRegisteredAnimations().some(a=>a.isPaused&&a.currentFrame===0));
 assert.equal(await page.getByRole('button',{name:'Play'}).isDisabled(),true);
 const paused=await groups();await page.waitForTimeout(120);assert.deepEqual(await groups(),paused,'reduced motion stops native playback');
 await page.evaluate(()=>{window.cleanup();window.leases.forEach(release=>release())});assert.equal(await page.locator('svg').count(),0);
 assert.equal(requests.filter(p=>p==='/media/'+id).length,2);assert.equal(requests.filter(p=>p.includes('lottie.min.js')).length,1);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
});
