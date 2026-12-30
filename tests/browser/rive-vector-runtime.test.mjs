import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {existsSync} from 'node:fs';
import {chromium,firefox,webkit} from 'playwright';
import {riveHtml} from '../../public/editor-v2/core/authored-rive.js';
const selected=process.env.MOTION_TEST_BROWSER||'chromium',engines={chromium,firefox,webkit};
assert.ok(Object.hasOwn(engines,selected),'unsupported motion test browser');
const publicDir=resolve(import.meta.dirname,'../../public');
const id='00000000-0000-4000-8000-000000000123';
const malformedId='00000000-0000-4000-8000-000000000124';
const fixture=await readFile(new URL('../fixtures/rive/runtime-nested-inputs.riv',import.meta.url));
const malformed=Uint8Array.from([0x52,0x49,0x56,0x45,...Array(20).fill(0)]);
test('Rive authored aspect ratios render at their selected geometry and invalid ratios fail closed',async t=>{
 const styles=await readFile(new URL('../../public/editor-v2/element-content.css',import.meta.url),'utf8');
 const props={assetId:id,stateMachine:'MainStateMachine',ariaLabel:'Rive képarány próba'};
 const rows=[['square','1 / 1',1],['landscape','16 / 9',16/9],['portrait','9 / 16',9/16]];
 const render=rows.map(([frameRatio])=>riveHtml({type:'rive'}, {...props,frameRatio},{esc:value=>String(value).replaceAll('&','&amp;').replaceAll('"','&quot;')})).join('');
 const invalid=riveHtml({type:'rive'}, {...props,frameRatio:'21:1'},{esc:value=>String(value).replaceAll('&','&amp;').replaceAll('"','&quot;')});
 assert.match(invalid,/creator-media-empty/,'an unsupported ratio renders the safe unavailable state');
 assert.doesNotMatch(invalid,/data-rive-asset-id|data-rive-play/,'an unsupported ratio cannot mount an asset or start playback');
 const server=createServer((req,res)=>{
  if(req.url!=='/'){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':'text/html'});
  res.end(`<!doctype html><meta charset="utf-8"><style>${styles}</style><main style="width:320px">${render}</main>${invalid}`);
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));let browser;
 t.after(async()=>{try{await browser?.close()}finally{server.closeAllConnections();await new Promise(done=>server.close(done))}});
 browser=await engines[selected].launch(selected==='chromium'?{executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']}:{headless:true});
 const page=await browser.newPage({viewport:{width:720,height:580}});await page.goto(`http://127.0.0.1:${server.address().port}/`);
 const verify=async width=>{
  await page.locator('main').evaluate((el,value)=>el.style.width=value+'px',width);
  const measured=await page.locator('main .creator-rive canvas').evaluateAll(nodes=>nodes.map(node=>{const rect=node.getBoundingClientRect();return {ratio:node.parentElement.dataset.riveRatio,computed:getComputedStyle(node).aspectRatio,width:rect.width,height:rect.height}}));
  assert.equal(measured.length,3,'only the three supported ratio nodes mount');
  rows.forEach(([ratio,computed,scale],index)=>{
   const item=measured[index];assert.equal(item.ratio,ratio,ratio+' keeps the authored Inspector value');assert.equal(item.computed,computed,ratio+' uses the selected CSS ratio');
   assert.ok(item.width>0&&Math.abs(item.width/item.height-scale)<0.01,`${ratio} has actual rendered ratio at ${width}px: ${JSON.stringify(item)}`);
  });
  assert.equal(await page.locator('.creator-media-empty').count(),1,'invalid ratios remain static and visible');
 };
 await verify(320);await verify(280);
});
test('Rive renderer budget accepts the final in-budget host and fails closed beyond the cap',async t=>{
 const requests=[],external=[],limit=2,ids=Array.from({length:limit+1},(_,i)=>'00000000-0000-4000-8000-'+String(i+10).padStart(12,'0'));
 const host=asset=>'<div data-rive-asset-id="'+asset+'" data-rive-machine="MainStateMachine" data-rive-ratio="square"><canvas data-rive-canvas role="img" aria-label="Rive budget próba" style="width:160px;height:160px"></canvas><button type="button" data-rive-play>Interakció indítása</button><span data-rive-status role="status" aria-live="polite"></span></div>';
 const html='<!doctype html><meta charset="utf-8"><main id="root">'+ids.map(host).join('')+'</main><script type="module" src="/editor-v2/test.js"></script>';
 const server=createServer(async(req,res)=>{const u=new URL(req.url,'http://127.0.0.1');requests.push(u.pathname+u.search);
  if(u.pathname==='/creator/tina/editor'){const origin='http://'+req.headers.host;res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':`default-src 'none'; script-src 'wasm-unsafe-eval' ${origin}/editor-v2/ ${origin}/assets/; style-src 'self' 'unsafe-inline'; connect-src ${origin}/assets/ ${origin}/creator/tina/; img-src 'none'; font-src 'none'; object-src 'none'; base-uri 'none'`});return res.end(html)}
  if(u.pathname==='/editor-v2/test.js'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end("import {mountRiveVectors,RIVE_RENDER_LIMIT} from '/editor-v2/core/rive-runtime.js?v=20261226-rive-v1&yts=L&retry=edt042-v2&authored-breakpoints=v1';window.renderLimit=RIVE_RENDER_LIMIT;window.mediaIds=[];const originalFetch=window.fetch.bind(window);window.fetch=(input,...args)=>{const url=new URL(String(input),location.origin);if(url.pathname==='/creator/tina/media')window.mediaIds.push(url.searchParams.get('id'));return originalFetch(input,...args)};window.cleanup=mountRiveVectors(document.querySelector('main'),{editor:true});")}
  if(u.pathname==='/creator/tina/media'){res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':String(fixture.length)});return res.end(fixture)}
  const file=resolve(publicDir,'.'+u.pathname);if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
  try{const data=await readFile(file),type=extname(file)==='.js'?'text/javascript':extname(file)==='.wasm'?'application/wasm':'application/octet-stream';res.writeHead(200,{'Content-Type':type});return res.end(data)}catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));let browser;
 t.after(async()=>{try{await browser?.close()}finally{server.closeAllConnections();await new Promise(done=>server.close(done))}});
 browser=await engines[selected].launch(selected==='chromium'?{executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']}:{headless:true});const origin='http://127.0.0.1:'+server.address().port;
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'no-preference'});page.on('pageerror',e=>external.push('pageerror:'+e.message));
 await page.addInitScript(()=>{window.IntersectionObserver=class{observe(){}disconnect(){}}});await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():(external.push(r.request().url()),r.abort()));await page.goto(origin+'/creator/tina/editor');
 assert.equal(await page.evaluate(()=>window.renderLimit),limit);const buttons=page.locator('[data-rive-play]'),statuses=page.locator('[data-rive-status]');
 for(let i=0;i<limit;i++){assert.equal(await buttons.nth(i).isVisible(),true,'in-budget host '+i+' remains operable');assert.equal(await buttons.nth(i).isHidden(),false);assert.equal(await statuses.nth(i).textContent(),'')}
 assert.equal(await buttons.nth(limit).isHidden(),true,'first over-budget control is hidden');assert.equal(await statuses.nth(limit).getAttribute('role'),'status');assert.equal(await statuses.nth(limit).getAttribute('aria-live'),'polite');assert.equal(await statuses.nth(limit).textContent(),'A Rive-megjelenítési keret betelt.');
 await buttons.nth(limit).evaluate(button=>button.click());await page.waitForTimeout(30);assert.deepEqual(await page.evaluate(()=>window.mediaIds),[],'over-budget host has no load handler and cannot fetch private media');
 await buttons.nth(limit-1).click();try{await page.waitForFunction(index=>document.querySelectorAll('[data-rive-asset-id]')[index]?.dataset.riveState==='ready',limit-1,{timeout:10000})}catch{assert.fail(JSON.stringify({states:await page.locator('[data-rive-asset-id]').evaluateAll(nodes=>nodes.map(node=>node.dataset.riveState)),mediaIds:await page.evaluate(()=>window.mediaIds),external,requests}))}assert.deepEqual(await page.evaluate(()=>window.mediaIds),[ids[limit-1]],'the final in-budget host can load on explicit request');
 await page.evaluate(()=>window.cleanup());assert.deepEqual(external,[]);assert.equal(requests.filter(path=>path.startsWith('/creator/tina/media?')).length,1);
});
test('self-hosted Rive canvas-lite loads a local state machine under strict CSP, waits for input, honors reduced motion, and cleans up',async t=>{
 const requests=[],external=[],errors=[];let malformedAttempts=0,releaseRetryFetch,retryStartedResolve;
 const retryStarted=new Promise(resolve=>retryStartedResolve=resolve),retryGate=new Promise(resolve=>releaseRetryFetch=resolve);
 const host=(asset,machine='MainStateMachine')=>'<div data-rive-asset-id="'+asset+'" data-rive-machine="'+machine+'" data-rive-ratio="square"><canvas data-rive-canvas role="img" aria-label="Rive próba" style="width:160px;height:160px"></canvas><button type="button" data-rive-play>Interakció indítása</button><span data-rive-status role="status"></span></div>';
 const html='<!doctype html><meta charset="utf-8"><main id="root">'+host(id)+host(malformedId,'MissingStateMachine')+'</main><script type="module" src="/editor-v2/test.js"></script>';
 const server=createServer(async(req,res)=>{const u=new URL(req.url,'http://127.0.0.1');requests.push(u.pathname);
  if(u.pathname==='/creator/tina/editor'){const origin='http://'+req.headers.host;res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':`default-src 'none'; script-src 'wasm-unsafe-eval' ${origin}/editor-v2/ ${origin}/assets/; style-src 'self' 'unsafe-inline'; connect-src ${origin}/assets/ ${origin}/creator/tina/; img-src 'none'; font-src 'none'; object-src 'none'; base-uri 'none'`});return res.end(html)}
  if(u.pathname==='/editor-v2/test.js'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end("import {mountRiveVectors} from '/editor-v2/core/rive-runtime.js?v=20261226-rive-v1&yts=L&retry=edt042-v2&authored-breakpoints=v1';window.mediaAttempts=0;window.rendererErrors=[];const originalFetch=window.fetch.bind(window);window.fetch=(input,...args)=>{if(String(input).includes('/creator/tina/media'))window.mediaAttempts++;return originalFetch(input,...args)};window.cleanup=mountRiveVectors(document.querySelector('main'),{editor:true,onError:error=>window.rendererErrors.push(error)});")}
  if(u.pathname==='/creator/tina/media'&&u.searchParams.get('id')===id){res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':String(fixture.length)});return res.end(fixture)}
  if(u.pathname==='/creator/tina/media'&&u.searchParams.get('id')===malformedId){malformedAttempts++;if(malformedAttempts===1){res.writeHead(503,{'Content-Type':'text/plain'});return res.end('private-token=hostile@example.test')}if(malformedAttempts===2){retryStartedResolve();await retryGate}const bytes=malformedAttempts===2?malformed:fixture;res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':String(bytes.length)});return res.end(bytes)}
  const file=resolve(publicDir,'.'+u.pathname);if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
  try{const data=await readFile(file),type=extname(file)==='.js'?'text/javascript':extname(file)==='.wasm'?'application/wasm':'application/octet-stream';res.writeHead(200,{'Content-Type':type});return res.end(data)}catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));let browser;
 t.after(async()=>{try{await browser?.close()}finally{server.closeAllConnections();await new Promise(done=>server.close(done))}});
 browser=await engines[selected].launch(selected==='chromium'?{executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']}:{headless:true});
 const origin='http://127.0.0.1:'+server.address().port,page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'no-preference'});
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('/favicon.ico')&&!/^(?:Unsupported version \d+\.\d+ expected \d+\.\d+\.|The file failed to load)$/u.test(m.text()))errors.push(m.text())});
 await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():((external.push(r.request().url())),r.abort()));
 await page.goto(origin+'/creator/tina/editor');await page.locator('[data-rive-state=ready]').waitFor({timeout:15000});
 await page.locator('[data-rive-state=unavailable]').waitFor({timeout:15000});const retry=page.getByRole('button',{name:'Rive animáció újrapróbálása'});assert.equal(await retry.isVisible(),true);assert.equal(await retry.isDisabled(),false);assert.equal(await page.locator('[data-rive-status]').last().textContent(),'A Rive-állomány vagy az állapotgép nem érhető el. Próbáld újra.');
 await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await retry.isDisabled(),false,'recovery fetch remains possible when motion is reduced');await retry.click();await retryStarted;assert.equal(await page.locator('[data-rive-status]').last().textContent(),'Újrapróbálás folyamatban.');releaseRetryFetch();await page.waitForFunction(()=>window.mediaAttempts>=2&&!document.querySelectorAll('[data-rive-asset-id]')[1].querySelector('[data-rive-play]').disabled);assert.equal(await page.locator('[data-rive-status]').last().textContent(),'A Rive-állomány vagy az állapotgép nem érhető el. Próbáld újra.');assert.equal(await page.locator('[data-rive-state=unavailable]').count(),1);assert.deepEqual(await page.evaluate(()=>window.rendererErrors),[{type:'rive'},{type:'rive'}]);
 await retry.click();await page.waitForFunction(()=>window.mediaAttempts>=3&&document.querySelectorAll('[data-rive-asset-id]')[1].dataset.riveState==='unavailable');
 assert.equal(await page.locator('[data-rive-status]').last().textContent(),'A Rive-állomány vagy az állapotgép nem érhető el. Próbáld újra.','a valid Rive file with a missing state-machine name fails closed');
 assert.equal(await retry.isVisible(),true,'missing state machine leaves an explicit retry control');assert.equal(await retry.isDisabled(),false,'state-machine failure remains recoverable');
 assert.equal(await page.locator('[data-rive-state=playing]').count(),0,'state-machine failure never starts playback');
 assert.deepEqual(await page.evaluate(()=>window.rendererErrors),[{type:'rive'},{type:'rive'},{type:'rive'}]);await page.emulateMedia({reducedMotion:'no-preference'});
 await page.waitForFunction(()=>!document.querySelector('[data-rive-play]').disabled);assert.equal(await page.locator('[data-rive-play]').first().isDisabled(),false);
 const firstPlay=page.locator('[data-rive-play]').first();
 await firstPlay.focus();assert.equal(await firstPlay.evaluate(el=>document.activeElement===el),true,'the explicit playback control receives keyboard focus');
 await firstPlay.press('Enter');await page.waitForFunction(()=>document.querySelector('[data-rive-state]')?.dataset.riveState==='playing');
 await firstPlay.press('Space');await page.waitForFunction(()=>document.querySelector('[data-rive-state]')?.dataset.riveState==='ready');
 await firstPlay.click();await page.waitForFunction(()=>document.querySelector('[data-rive-state]')?.dataset.riveState==='playing');
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>document.querySelector('[data-rive-state]')?.dataset.riveState==='ready');
 assert.equal(await page.locator('[data-rive-play]').first().isDisabled(),true);await page.waitForTimeout(100);
 assert.equal(await page.locator('[data-rive-state=ready]').first().getAttribute('data-rive-state'),'ready');
 await page.evaluate(()=>window.cleanup());assert.equal(await page.locator('[data-rive-canvas]').first().evaluate(el=>el.width),0);
 assert.deepEqual(requests.filter(path=>path.startsWith('/assets/vendor/rive-canvas-lite-2.61.0/')).sort(),['/assets/vendor/rive-canvas-lite-2.61.0/rive.js','/assets/vendor/rive-canvas-lite-2.61.0/rive.wasm'].sort());
 assert.equal(requests.filter(path=>path==='/creator/tina/media').length,4);assert.deepEqual(external,[]);assert.equal(errors.some(message=>/private-token|hostile@example\.test/u.test(message)),false,'the hostile upstream response body must not reach the browser console');
});
