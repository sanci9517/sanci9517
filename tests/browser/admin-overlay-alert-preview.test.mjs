import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const root=new URL('../../public/',import.meta.url),assets=['admin-overlay-alert-preview.js','admin-overlay-alert-preview.css','chatbot-overlay-labels.js'];
const files=Object.fromEntries(await Promise.all(assets.map(async n=>[n,await readFile(new URL('assets/'+n,root),'utf8')])));
test('detached alert preview in two admin views: exact shared labels, fixed sample, locale and duration, reduced motion and zero network effects',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant,width,reducedMotion){
  const page=await browser.newPage({viewport:{width,height:800},reducedMotion}),unexpected=[];
  await page.clock.install({time:new Date()});
  await page.addInitScript(()=>{window.animations=[];const a=Element.prototype.animate;Element.prototype.animate=function(f,o){window.animations.push(f);return a.call(this,f,o);};});
  await page.route('**/*',async r=>{
   const u=new URL(r.request().url());if(u.origin!=='https://'+tenant+'.test'){unexpected.push(u.href);return r.abort();}
   if(u.pathname==='/admin/chatbot')return r.fulfill({contentType:'text/html',body:'<main><section data-subathon-clock>Existing clock</section><input id="draft" value="existing"></main><link rel="stylesheet" href="/assets/admin-overlay-alert-preview.css"><script type="module" src="/assets/admin-overlay-alert-preview.js"></script>'});
   const file=u.pathname.split('/').pop();if(files[file])return r.fulfill({contentType:file.endsWith('.css')?'text/css':'text/javascript',body:files[file]});
   unexpected.push(u.href);return r.fulfill({status:404});
  });
  await page.goto('https://'+tenant+'.test/admin/chatbot');const panel=page.locator('[data-detached-alert-preview]');await panel.locator('summary').click();return {page,panel,unexpected};
 }
 const a=await fixture('a',375,'reduce'),b=await fixture('b',900,'no-preference');
 assert.equal(await a.panel.locator('[data-alert]').isVisible(),false);assert.equal(await a.panel.locator('[data-stop]').isDisabled(),true);
 assert.equal(await a.panel.locator('[data-kind] option').count(),10);
 await a.panel.locator('[data-kind]').selectOption('cheer');await a.panel.locator('[data-duration]').fill('3');await a.panel.locator('[data-play]').click();await a.panel.locator('[data-alert]').waitFor();assert.equal(await a.panel.locator('[data-title]').textContent(),'Cheer érkezett!');assert.match(await a.panel.locator('[data-detail]').textContent(),/250 Bits – minta/);assert.deepEqual(await a.page.evaluate(()=>window.animations),[]);assert.equal(await b.panel.locator('[data-alert]').isVisible(),false);
 await a.page.clock.runFor(3100);assert.equal(await a.panel.locator('[data-alert]').isVisible(),false);
 await b.panel.locator('[data-kind]').selectOption('follow');await b.panel.locator('[data-locale]').selectOption('en-US');await b.panel.locator('[data-play]').click();assert.equal(await b.panel.locator('[data-title]').textContent(),'New follower!');assert.equal((await b.page.evaluate(()=>window.animations)).length,1);
 await b.panel.locator('[data-motion]').selectOption('static');assert.equal(await b.panel.locator('[data-alert]').isVisible(),false);await b.panel.locator('[data-play]').click();assert.equal((await b.page.evaluate(()=>window.animations)).length,1);
 await b.panel.locator('[data-stop]').click();assert.equal(await b.panel.locator('[data-alert]').isVisible(),false);
 await b.panel.locator('[data-duration]').fill('11');assert.equal(await b.panel.locator('[data-play]').isDisabled(),true);
 for(const f of [a,b]){assert.deepEqual(f.unexpected,[]);assert.equal(await f.page.locator('#draft').inputValue(),'existing');assert.ok(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
});
