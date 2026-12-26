import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {existsSync} from 'node:fs';
import {chromium,firefox,webkit} from 'playwright';
const selected=process.env.MOTION_TEST_BROWSER||'chromium',engines={chromium,firefox,webkit};
assert.ok(Object.hasOwn(engines,selected),'unsupported motion test browser');
const publicDir=resolve(import.meta.dirname,'../../public');
const id='00000000-0000-4000-8000-000000000123';
const malformedId='00000000-0000-4000-8000-000000000124';
const fixture=await readFile(new URL('../fixtures/rive/runtime-nested-inputs.riv',import.meta.url));
const malformed=Uint8Array.from([0x52,0x49,0x56,0x45,...Array(20).fill(0)]);
test('self-hosted Rive canvas-lite loads a local state machine under strict CSP, waits for input, honors reduced motion, and cleans up',async t=>{
 const requests=[],external=[],errors=[];
 const host=(asset,machine='MainStateMachine')=>'<div data-rive-asset-id="'+asset+'" data-rive-machine="'+machine+'" data-rive-ratio="square"><canvas data-rive-canvas role="img" aria-label="Rive próba" style="width:160px;height:160px"></canvas><button type="button" data-rive-play>Interakció indítása</button><span data-rive-status role="status"></span></div>';
 const html='<!doctype html><meta charset="utf-8"><main id="root">'+host(id)+host(malformedId)+'</main><script type="module" src="/editor-v2/test.js"></script>';
 const server=createServer(async(req,res)=>{const u=new URL(req.url,'http://127.0.0.1');requests.push(u.pathname);
  if(u.pathname==='/creator/tina/editor'){const origin='http://'+req.headers.host;res.writeHead(200,{'Content-Type':'text/html','Content-Security-Policy':`default-src 'none'; script-src 'wasm-unsafe-eval' ${origin}/editor-v2/ ${origin}/assets/; style-src 'self' 'unsafe-inline'; connect-src ${origin}/assets/ ${origin}/creator/tina/; img-src 'none'; font-src 'none'; object-src 'none'; base-uri 'none'`});return res.end(html)}
  if(u.pathname==='/editor-v2/test.js'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end("import {mountRiveVectors} from '/editor-v2/core/rive-runtime.js?v=20261226-rive-v1';window.cleanup=mountRiveVectors(document.querySelector('main'),{editor:true});")}
  if(u.pathname==='/creator/tina/media'&&u.searchParams.get('id')===id){res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':String(fixture.length)});return res.end(fixture)}
  if(u.pathname==='/creator/tina/media'&&u.searchParams.get('id')===malformedId){res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':String(malformed.length)});return res.end(malformed)}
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
 await page.locator('[data-rive-state=unavailable]').waitFor({timeout:15000});
 assert.equal(await page.locator('[data-rive-play]').first().isDisabled(),false);
 await page.getByRole('button',{name:'Interakció indítása'}).click();await page.waitForFunction(()=>document.querySelector('[data-rive-state]')?.dataset.riveState==='playing');
 await page.getByRole('button',{name:/interakció szüneteltetése/i}).click();assert.equal(await page.locator('[data-rive-state=ready]').getAttribute('data-rive-state'),'ready');
 await page.getByRole('button',{name:'Interakció indítása'}).click();await page.waitForFunction(()=>document.querySelector('[data-rive-state]')?.dataset.riveState==='playing');
 await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(()=>document.querySelector('[data-rive-state]')?.dataset.riveState==='ready');
 assert.equal(await page.locator('[data-rive-play]').first().isDisabled(),true);await page.waitForTimeout(100);
 assert.equal(await page.locator('[data-rive-state=ready]').getAttribute('data-rive-state'),'ready');
 await page.evaluate(()=>window.cleanup());assert.equal(await page.locator('[data-rive-canvas]').first().evaluate(el=>el.width),0);
 assert.deepEqual(requests.filter(path=>path.startsWith('/assets/vendor/rive-canvas-lite-2.61.0/')).sort(),['/assets/vendor/rive-canvas-lite-2.61.0/rive.js','/assets/vendor/rive-canvas-lite-2.61.0/rive.wasm'].sort());
 assert.equal(requests.filter(path=>path==='/creator/tina/media').length,2);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
});
