import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
import {tiktokProfileWidget} from '../../src/core/tiktok-profile-widget.ts';
import {renderEmbedHtml} from '../../public/editor-v2/core/creator-embed.js';
const markup=renderEmbedHtml({version:1,provider:'tiktok-profile',source:'@sanci9517twitch',title:'TikTok',ratio:'square',clickToLoad:false},{sandbox:true});
test('native TikTok profile: explicit click, no prefetch, opaque widget and safe fallback',async t=>{
 const core=new URL('../../public/editor-v2/core/creator-embed.js',import.meta.url);
 const css=new URL('../../public/editor-v2/element-content.css',import.meta.url);
 const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  if(path==='/'){res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><meta charset=utf-8><link rel="stylesheet" href="/style.css"><main>'+markup+'</main><script type=module>import {activateEmbeds} from "/embed.js";activateEmbeds(document)</script>');return;}
  if(path==='/embed.js'){res.writeHead(200,{'content-type':'text/javascript'}).end(await readFile(core));return;}
  if(/^\/(official-platform-marks|media-path|viewport-width)\.js$/.test(path)){res.writeHead(200,{'content-type':'text/javascript'}).end(await readFile(new URL(path.slice(1),core)));return;}
  if(path==='/style.css'){res.writeHead(200,{'content-type':'text/css'}).end(await readFile(css));return;}
  if(path==='/widgets/tiktok-profile'){const response=tiktokProfileWidget(new Request('http://127.0.0.1'+req.url));res.writeHead(response.status,Object.fromEntries(response.headers)).end(await response.text());return;}
  res.writeHead(404).end();
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;t.after(async()=>{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve))});
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 const ctx=await browser.newContext();let calls=0;
 // Test-only provider fixture proves a script on the profile frame cannot access the creator page.
 await ctx.route('https://www.tiktok.com/embed.js',route=>{calls++;return route.fulfill({contentType:'text/javascript',body:'try{parent.document.body.dataset.leaked="1"}catch(e){document.body.dataset.isolated="1"}'});});
 const page=await ctx.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
 await page.locator('button.visual-embed-load').waitFor();
 assert.equal(calls,0);assert.equal(await page.locator('iframe').count(),0);
 await page.locator('button.visual-embed-load').evaluate(e=>e.click());assert.equal(await page.locator('iframe').count(),0);
 await page.locator('button.visual-embed-load').click();const iframe=page.locator('iframe');
 assert.equal(await iframe.getAttribute('sandbox'),'allow-scripts allow-popups allow-popups-to-escape-sandbox');
 assert.equal(await iframe.getAttribute('referrerpolicy'),'no-referrer');assert.equal(await iframe.getAttribute('credentialless'),'');
 const frame=page.frameLocator('iframe');await frame.locator('body[data-isolated="1"]').waitFor();assert.equal(calls,1);
 assert.equal(await page.locator('body').getAttribute('data-leaked'),null);
 assert.equal(await frame.getByRole('link',{name:/megnyitása a TikTokon/}).getAttribute('href'),'https://www.tiktok.com/@sanci9517twitch');
 for(const width of [1440,768,390,320]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)}
});
