import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
import {twitchChatHtml,TWITCH_CHAT_SANDBOX} from '../../public/editor-v2/core/authored-twitch-chat.js';

const esc=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const markup=twitchChatHtml({type:'twitchchat'},{channel:'SANCI9517',title:'SANCI Twitch-chat'},{esc,id:'example'});
const embeddingUrl='https://www.twitch.tv/embed/sanci9517/chat?parent=creator.example.test';
const externalUrl='https://www.twitch.tv/sanci9517';
const moduleText=await readFile(new URL('../../public/editor-v2/core/authored-twitch-chat.js',import.meta.url),'utf8');

test('Twitch chat: real user consent only, narrow fallback, unload, no preview requests',async t=>{
  const browser=await chromium.launch({headless:true,
    executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
    args:['--no-sandbox']});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:1024,height:900}});
  const requests=[],errors=[];
  // Entirely intercepted network. No real Twitch access/credentials/messages.
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.hostname==='creator.example.test'){
      if(url.pathname==='/chat.js')return route.fulfill({status:200,contentType:'text/javascript',body:moduleText});
      if(url.pathname==='/'){
        const preview=url.searchParams.get('preview')==='1';
        return route.fulfill({status:200,contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><title>Chat fixture</title><style>[hidden]{display:none!important}.creator-twitch-chat{width:450px;max-width:100%}.creator-twitch-chat-iframe{display:block;width:100%;height:450px}</style>
          <main>${markup}</main><script type="module">import {activateTwitchChats} from '/chat.js';
          const root=document.querySelector('main');
          window.activateAgain=(preview=${preview})=>activateTwitchChats(root,{preview});
          window.activateAgain();window.ready=true;</script>`});
      }
      return route.fulfill({status:404,body:''});
    }
    requests.push(url.href);
    return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Intercepted Twitch fixture</title>'});
  });
  const page=await context.newPage();page.on('pageerror',err=>errors.push(err.message));
  const open=async url=>{
    await page.goto(url);await page.waitForFunction(()=>window.ready===true);
  };
  await open('https://creator.example.test/');
  const host=page.locator('.creator-twitch-chat'),toggle=host.locator('[data-twitch-chat-toggle]'),
    fallback=host.locator('[data-twitch-chat-fallback]'),status=host.locator('[data-twitch-chat-status]'),iframe=host.locator('iframe');
  assert.equal(await toggle.isVisible(),true);assert.equal(await toggle.isEnabled(),true);
  assert.equal(await fallback.getAttribute('href'),externalUrl);
  assert.equal(await iframe.count(),0);assert.deepEqual(requests,[]);
  await page.evaluate(()=>{window.activateAgain();window.activateAgain();document.querySelector('[data-twitch-chat-toggle]').click()});
  assert.equal(await iframe.count(),0,'synthetic click cannot load third party');
  assert.deepEqual(requests,[]);
  const loaded=page.waitForRequest(request=>request.url()===embeddingUrl);
  await toggle.click();await loaded;await iframe.waitFor();
  assert.equal(await iframe.getAttribute('title'),'SANCI Twitch-chat');
  assert.equal(await iframe.getAttribute('src'),embeddingUrl);
  assert.equal(await iframe.getAttribute('sandbox'),TWITCH_CHAT_SANDBOX);
  assert.equal(await iframe.getAttribute('referrerpolicy'),'strict-origin-when-cross-origin');
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  await toggle.click();assert.equal(await iframe.count(),0);assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.deepEqual(requests,[embeddingUrl]);
  const reopened=page.waitForRequest(request=>request.url()===embeddingUrl);
  await toggle.click();await reopened;
  await host.evaluate(el=>el.style.width='320px');
  await toggle.waitFor({state:'hidden'});assert.equal(await iframe.count(),0);
  assert.match(await status.textContent(),/szélesebb hely/);assert.equal(await fallback.getAttribute('href'),externalUrl);
  await host.evaluate(el=>el.style.width='450px');
  await toggle.waitFor({state:'visible'});assert.equal(await iframe.count(),0,'resize back does not auto-load');
  assert.deepEqual(requests,[embeddingUrl,embeddingUrl]);
  await page.evaluate(()=>window.activateAgain(true));await toggle.waitFor({state:'hidden'});
  assert.equal(await fallback.getAttribute('href'),null);assert.match(await status.textContent(),/nem kapcsolódik/);
  await open('https://creator.example.test/?preview=1');
  assert.equal(await toggle.isVisible(),false);assert.equal(await fallback.getAttribute('href'),null);assert.equal(await iframe.count(),0);
  assert.deepEqual(requests,[embeddingUrl,embeddingUrl]);
  await open('http://creator.example.test/');
  assert.equal(await toggle.isVisible(),false);assert.match(await status.textContent(),/HTTPS/);assert.equal(await fallback.getAttribute('href'),externalUrl);
  assert.equal(await iframe.count(),0);assert.deepEqual(requests,[embeddingUrl,embeddingUrl]);assert.deepEqual(errors,[]);
});
