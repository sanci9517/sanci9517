import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,createNode} from '../../public/editor-v2/core/schema.js';
import {defaultCardContent} from '../../public/editor-v2/core/card-content.js';

const publicDir=resolve(import.meta.dirname,'../../public');

test('public legacy/authored media omit private routes and legacy icon exposes the Inspector name or decorative state',async t=>{
 const doc=createDocument(undefined,{modern:true}),page=doc.pages[doc.activePageId],root=page.nodes[page.rootId];
 const privateUrl='https://private.example.test/%252fapi%252fadmin%252fmedia?id=private',validUrl='/public-file%20name.svg';
 const add=(type,props,metadata={},accessibility={})=>{
  const node=createNode(type,{parentId:root.id,props,metadata,accessibility});root.children.push(node.id);page.nodes[node.id]=node;return node.id;
 };
 // Simulate older published snapshots containing private media; do not mutate
 // their security disposition or expose the private resource on a read-only page.
 const ids={
  image:add('image',{src:privateUrl,alt:'Privát'}),video:add('video',{src:privateUrl}),audio:add('audio',{src:privateUrl}),
  poster:add('video',{src:'/valid.webm',poster:privateUrl}),
  gallery:add('gallery',{contentModel:{version:1,items:[{src:privateUrl,alt:'Privát',caption:''}]}},{structuredContentVersion:1}),
  carousel:add('carousel',{contentModel:{version:1,items:[{src:privateUrl,alt:'Privát',label:'Dia',content:'Tartalom'}]}},{structuredContentVersion:1}),
  card:add('card',{cardContent:{...defaultCardContent(),imageSrc:privateUrl,imageAlt:'Privát'}},{cardContentVersion:1}),
  authored:add('image',{src:'/public/%252e%252e/%2561pi/%61dmin/media?id=private',alt:'Privát'},{contentVersion:1}),
  publicImage:add('image',{src:validUrl,alt:'Nyilvános kép'}),
  namedIcon:add('icon',{icon:'star',label:'Régi ikon'},{a11yVersion:1},{label:'A felhasználó által adott név',id:'icon-anchor'}),
  decorativeIcon:add('icon',{icon:'star',label:'Dísz'},{a11yVersion:1},{decorative:true,label:'Ezt ne olvasd fel'})
 };
 const serialized=JSON.stringify(doc),writes=[],requests=[];
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
  if(!['GET','HEAD'].includes(req.method))writes.push(req.url);
  if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:page.id,slug:'test',title:'Media safety',description:'',content:page}});
  if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
  if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
  if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Media safety'}});
  if(url.pathname===validUrl){res.setHeader('content-type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>')}
  if(url.pathname==='/valid.webm')return res.writeHead(204).end();
  const path=url.pathname==='/p/test'?'/visual-page.html':url.pathname,filename=resolve(publicDir,'.'+path);
  if(!filename.startsWith(publicDir+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(filename)]||'application/octet-stream');res.end(await readFile(filename))}catch{res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 t.after(()=>new Promise(done=>server.close(done)));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 // This must not contact the external provider if a regression emits its URL.
 await context.route('https://private.example.test/**',route=>route.abort());
 const tab=await context.newPage(),errors=[];tab.on('pageerror',error=>errors.push(error.message));tab.on('request',req=>requests.push(req.url()));
 await tab.goto(`http://127.0.0.1:${server.address().port}/p/test`);
 const node=id=>tab.locator(`[data-node-id="${id}"]`);
 await node(ids.namedIcon).waitFor({timeout:20000});
 for(const id of [ids.image,ids.video,ids.audio,ids.gallery,ids.carousel,ids.card,ids.authored]){
  assert.equal(await node(id).locator('[src],[poster]').count(),0,`private resource not exposed inside ${id}`);
  assert.equal(await node(id).getAttribute('src'),null,`private resource not exposed by ${id}`);
 }
 assert.equal(await node(ids.poster).getAttribute('poster'),null,'private legacy video poster omitted');
 assert.ok((await node(ids.poster).getAttribute('src')).endsWith('/valid.webm'),'valid video remains available');
 assert.ok((await node(ids.publicImage).getAttribute('src')).endsWith(validUrl),'encoded public filename remains available');
 assert.equal(await node(ids.publicImage).getAttribute('alt'),'Nyilvános kép');
 assert.equal(await node(ids.namedIcon).getAttribute('id'),'icon-anchor');
 assert.equal(await tab.getByRole('img',{name:'A felhasználó által adott név',exact:true}).count(),1,'saved accessibility label is the effective public accessible name');
 assert.equal(await node(ids.decorativeIcon).getAttribute('aria-hidden'),'true');
 assert.equal(await node(ids.decorativeIcon).getAttribute('aria-label'),null);
 assert.equal(await tab.getByRole('img',{name:'Ezt ne olvasd fel',exact:true}).count(),0,'decorative icon excluded from accessibility tree');
 assert.ok(!requests.some(url=>url.includes('private.example.test')||url.includes('id=private')),'no private endpoint requested');
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);assert.equal(JSON.stringify(doc),serialized,'read-only renderer does not mutate published snapshot');
});
