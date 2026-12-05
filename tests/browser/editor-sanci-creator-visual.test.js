import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {instantiateEditorTemplate} from '../../public/editor-v2/core/editor-templates.js';

const publicDir=resolve(import.meta.dirname,'../../public');
const keys=['twitch','youtube','tiktok','shows','community','game','giveaway','loyalty'];
const drafts=new Map(keys.map(key=>[key,instantiateEditorTemplate('sanci-native-'+key,{siteId:'site-default',title:key,slug:'parity-'+key})]));
const find=(key,name)=>Object.values(drafts.get(key).pages[drafts.get(key).activePageId].nodes).find(n=>n.name===name);
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};

test('creator public render has native consent, tabs, links, FAQ and responsive source layouts',async t=>{
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
  if(url.pathname==='/api/public/pages'){
   const key=url.searchParams.get('slug')?.replace(/^parity-/,'');
   const doc=drafts.get(key);
   if(!doc)return res.writeHead(404).end();
   return json({ok:true,data:{id:doc.activePageId,slug:'parity-'+key,title:key,description:'',content:doc.pages[doc.activePageId]}});
  }
  if(url.pathname==='/api/public/community-participation')return json({ok:true,data:null});
  if(url.pathname.startsWith('/api/'))return json({ok:true,data:{items:[],tokens:{},siteName:'SANCI'}});
  const path=url.pathname.startsWith('/p/parity-')?'/visual-page.html':url.pathname,file=resolve(publicDir,'.'+path);
  if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',mime[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{return res.writeHead(404).end()}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 let browser;t.after(async()=>{await browser?.close();await new Promise(done=>server.close(done))});
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(process.env.CI?undefined:'/usr/bin/chromium'),args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1366,height:900}}),base='http://127.0.0.1:'+server.address().port;
 const remote=[];await page.route('**/*',route=>{
  if(route.request().url().startsWith(base+'/'))return route.continue();
  remote.push(route.request().url());return route.abort();
 });
 page.setDefaultTimeout(15000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const node=(key,name)=>page.locator('#content-canvas [data-node-id="'+find(key,name).id+'"]');
 const box=locator=>locator.boundingBox();
 const open=async key=>{
  await page.goto(base+'/p/parity-'+key);
  await page.locator('#content-canvas h1').waitFor();
  await page.evaluate(()=>document.fonts.ready);
 };
 const noOverflow=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'whole-document overflow');
 const waitStack=async(a,b)=>page.waitForFunction(({a,b})=>{
  const x=document.querySelector('[data-node-id="'+a+'"]').getBoundingClientRect();
  const y=document.querySelector('[data-node-id="'+b+'"]').getBoundingClientRect();return y.y>x.y+20;
 },{a,b});
 const desktopSplit=async(a,b)=>assert.ok((await box(b)).x>(await box(a)).x+20,'two desktop columns');

 await open('twitch');
 const player=node('twitch','Twitch élő lejátszó'),chat=node('twitch','Twitch chat · kattintásra');
 await desktopSplit(player,chat);
 assert.equal(await page.locator('#content-canvas iframe').count(),0,'no Twitch frame before consent');
 assert.equal(await player.locator('button').count(),1);
 assert.equal(await chat.locator('button').count(),1);
 assert.equal(await node('twitch','A győztes pillanat').locator('video').getAttribute('poster'),'/assets/sanci-v3/clip-victory.webp');
 await noOverflow();
 await page.setViewportSize({width:390,height:900});
 await waitStack(find('twitch','Twitch élő lejátszó').id,find('twitch','Twitch chat · kattintásra').id);
 await noOverflow();

 await open('youtube');
 const tabs=node('youtube','Videók, Shorts és teljes adások');
 await tabs.getByRole('tab',{name:'Shorts',exact:true}).click();
 assert.equal(await tabs.getByRole('tab',{name:'Shorts'}).getAttribute('aria-selected'),'true');
 assert.equal(await tabs.getByRole('tabpanel').getByRole('heading',{name:'Shorts'}).count(),1);
 assert.equal(await tabs.getByRole('tabpanel').getByRole('link').getAttribute('href'),'https://www.youtube.com/@sanci9517vod/shorts');
 await noOverflow();
 await open('tiktok');
 assert.equal(await page.getByRole('link',{name:'Megnézem a TikTok-profilt'}).getAttribute('href'),'https://www.tiktok.com/@sanci9517twitch');
 assert.ok(await node('tiktok','TikTok piktogram').locator('img').evaluate(async img=>{await img.decode();return img.complete&&img.naturalWidth>0}));
 await noOverflow();

 await open('shows');
 assert.ok(await node('shows','Többjátékos · ikon').locator('img').evaluate(async img=>{await img.decode();return img.complete&&img.naturalWidth>0}));
 assert.equal(await page.getByRole('link',{name:'Három mondat, ami duóban segít'}).getAttribute('href'),'/naplo/duo-jelzes/');
 await noOverflow();
 await open('community');
 const faq=node('community','Lenyitható kérdések és válaszok');
 await faq.getByText('Kinek írjak, ha nem működik a meghívó?',{exact:true}).click();
 assert.equal(await faq.getByRole('link',{name:'A Kapcsolat oldalon'}).getAttribute('href'),'/kapcsolat/');
 assert.equal(await page.getByRole('link',{name:'Belépek a Discordra'}).getAttribute('href'),'https://discord.gg/RWBCYNMqy');
 const circle=node('community','Közösségi kör');
 const c=await box(circle);assert.ok(Math.abs(c.width-c.height)<=2,'KÖR mark is circular');
 await noOverflow();
 await page.setViewportSize({width:1366,height:900});
 await page.waitForFunction(({a,b})=>document.querySelector('[data-node-id="'+b+'"]').getBoundingClientRect().x>document.querySelector('[data-node-id="'+a+'"]').getBoundingClientRect().x+20,
  {a:find('community','Közösségi kör').id,b:find('community','Discord szöveg').id});
 await noOverflow();

 for(const key of ['game','giveaway','loyalty']){
  await open(key);
  await desktopSplit(node(key,'Nyitóblokk'),node(key,'Jelenlegi állapot'));
  const stepBox=await box(node(key,'Lépések'));
  assert.ok(stepBox.width>600);
  await noOverflow();
  await page.setViewportSize({width:390,height:900});
  await waitStack(find(key,'Nyitóblokk').id,find(key,'Jelenlegi állapot').id);
  await noOverflow();
  await page.setViewportSize({width:1366,height:900});
 }
 assert.deepEqual(errors,[]);
 assert.deepEqual(remote,[],'no third-party requests before visitor navigation/consent');
});
