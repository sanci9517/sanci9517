import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
const root=resolve(import.meta.dirname,'../../public');

test('approved TikTok user can fetch, page and copy actual native Editor sources without rendering provider HTML',async t=>{
 const html=await readFile(resolve(root,'admin-integrations.html'),'utf8');
 const css=await readFile(resolve(root,'admin-integrations.css'),'utf8');
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const fixture=html.replace(/<link rel="stylesheet"[^>]*>/gu,'').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gu,'').replace('</head>',`<style>${css}</style></head>`);
 let approved=true, granted=true, fail=false; const calls=[];
 const id='1234567890123456789',id2='2234567890123456789';
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url());if(u.origin!=='https://creator.example.test')return r.abort();
  if(u.pathname==='/api/integrations')return r.fulfill({json:{ok:true,data:{schemaReady:true,providers:[{provider:'twitch',configured:false,connection:null},{provider:'youtube',configured:false,connection:null},{provider:'tiktok',configured:true,requestedScopes:approved?['user.info.basic','video.list']:['user.info.basic'],connection:{id:'safe',connected:true,status:'connected',account:{name:'TikTok creator'},scopes:granted?['user.info.basic','video.list']:['user.info.basic']}}]}}});
  if(u.pathname==='/api/integrations/tiktok/videos') {calls.push(u.search);if(fail)return r.fulfill({status:429,json:{ok:false,error:{code:'TIKTOK_VIDEO_RATE_LIMITED'}}});return r.fulfill({json:{ok:true,data:u.searchParams.has('cursor')?{items:[{id:id2,title:'Második videó',publishedAt:'2026-12-01T00:00:00Z',shareUrl:'https://evil.test/fake',durationSeconds:5}],nextCursor:null}:{items:[{id,title:'<img src=x onerror=alert(1)>',publishedAt:'2026-12-02T00:00:00Z',shareUrl:`https://www.tiktok.com/@creator/video/${id}`,durationSeconds:15}],nextCursor:123}}});}
  if(u.pathname==='/admin/integrations')return r.fulfill({contentType:'text/html',body:fixture});
  return r.fulfill({status:404});
 });
 await page.addInitScript(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:async v=>{window.__copied=v}}})});
 const load=async()=>{await page.goto('https://creator.example.test/admin/integrations?provider=tiktok');await page.addScriptTag({path:resolve(root,'admin-integrations.js')});await page.locator('#tiktok-panel').waitFor();};
 await load();
 const panel=page.getByRole('region',{name:'Saját TikTok-videók'});await panel.waitFor();assert.equal(calls.length,0);
 await panel.getByRole('button',{name:'Videók betöltése'}).click();await panel.getByText('<img src=x onerror=alert(1)>',{exact:true}).waitFor();assert.equal(await panel.locator('img').count(),0);
 assert.equal(await panel.getByRole('link',{name:'Megnézem a TikTokon'}).getAttribute('href'),`https://www.tiktok.com/@creator/video/${id}`);
 await panel.getByRole('button',{name:'Másolás az Editorhoz'}).click();await panel.getByText(/Kimásolva/).waitFor();assert.equal(await page.evaluate(()=>window.__copied),`https://www.tiktok.com/@creator/video/${id}`);
 await panel.getByRole('button',{name:'Következő videók'}).click();await panel.getByText('Második videó').waitFor();assert.equal(await panel.getByRole('link',{name:'Megnézem a TikTokon'}).count(),1);
 assert.equal(await panel.getByRole('button',{name:'Következő videók'}).isHidden(),true);assert.deepEqual(calls,['','?cursor=123']);
 assert.equal(await panel.evaluate(n=>n.scrollWidth<=n.clientWidth),true);
 fail=true;await panel.getByRole('button',{name:'Videók betöltése'}).click();await panel.getByText(/korlátozza a lekérést/).waitFor();assert.equal(await panel.locator('li').count(),0);
 granted=false;await load();assert.equal(await page.getByRole('region',{name:'Saját TikTok-videók'}).count(),0);assert.equal(await page.getByRole('link',{name:'TikTok-videók engedélyezése'}).count(),1);
 approved=false;granted=true;await load();assert.equal(await page.getByRole('region',{name:'Saját TikTok-videók'}).count(),0);assert.equal(await page.getByRole('link',{name:'TikTok-videók engedélyezése'}).count(),0);
});
