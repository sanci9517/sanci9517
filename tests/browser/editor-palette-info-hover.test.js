import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,resolve} from 'node:path';
import {chromium} from 'playwright';
import {createDocument} from '../../public/editor-v2/core/schema.js';

test('palette info opens on hover and closes when the pointer leaves',async t=>{
  const document=createDocument(),pageId=document.activePageId;
  let draft=structuredClone(document),version=1;
  const root=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'palette-hover-user',email:'editor@example.test',displayName:'Editor',role:'admin'}}});
    if(url.pathname==='/api/admin/editor/preferences')return json({ok:true,data:{version:1,paletteFavoriteTypes:[]}});
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'test',title:'Test',content:draft,revision:version,isPublished:false}]});
    if(url.pathname==='/api/admin/editor')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:null},revisions:[{id:'revision-'+version,version}]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
    const file=resolve(root,'.'+url.pathname);
    if(!file.startsWith(root+'/')){res.writeHead(403).end();return}
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(process.platform==='linux'&&'/usr/bin/chromium'),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const page=await browser.newPage({viewport:{width:1366,height:900}});
  await page.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
  await page.locator('.node[data-node-id="'+document.pages[pageId].rootId+'"] > .node-head').waitFor();
  await page.locator('.rail-btn[data-tab="elements"]').click();
  const search=page.locator('#elementSearch');
  await search.fill('szoveg');
  const info=page.locator('.element-info').first();
  const descriptionId=await info.getAttribute('aria-controls');
  assert.ok(descriptionId);
  assert.equal(await page.locator('#'+descriptionId).isVisible(),false);
  await info.hover();
  assert.equal(await page.locator('#'+descriptionId).isVisible(),true);
  assert.equal(await info.getAttribute('aria-expanded'),'true');
  await page.mouse.move(0,0);
  assert.equal(await page.locator('#'+descriptionId).isVisible(),false);
  assert.equal(await info.getAttribute('aria-expanded'),'false');
  await info.focus();
  assert.equal(await page.locator('#'+descriptionId).isVisible(),true,'keyboard focus exposes the same help');
  await info.evaluate(button=>button.blur());
  assert.equal(await page.locator('#'+descriptionId).isVisible(),false,'blur dismisses keyboard help');
});
