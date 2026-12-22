import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import {validatePageForPublication,validateElementContent} from '../../public/editor-v2/core/authored-content.js?v=20261205-public-parity-v1';

const blocks=[
 {name:'YouTube',type:'youtube',source:'https://www.youtube.com/watch?v=M7lc1UVf-VE&tracking=remove',label:'YouTube-videó URL vagy azonosító',player:'https://www.youtube-nocookie.com/embed/M7lc1UVf-VE?rel=0'},
 {name:'Twitch',type:'twitch',source:'sanci9517',label:'Twitch-csatorna URL vagy név'},
 {name:'VOD',type:'vod',source:'https://www.twitch.tv/videos/123456789',label:'Twitch VOD URL vagy azonosító'},
 {name:'Shorts',type:'shorts',source:'https://www.youtube.com/shorts/dQw4w9WgXcQ',label:'YouTube Shorts URL vagy videóazonosító',player:'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0'},
 {name:'Iframe',type:'iframe',source:'https://www.tiktok.com/@sanci9517/video/1234567890?is_copy_url=1',label:'Videó URL vagy azonosító',player:'https://www.tiktok.com/player/v1/1234567890?autoplay=1'},
 {name:'TikTok',type:'tiktok',source:'https://www.tiktok.com/@sanci9517/video/1234567890?is_copy_url=1',label:'TikTok-profil vagy videó URL',href:'https://www.tiktok.com/@sanci9517/video/1234567890'},
 {name:'Discord',type:'discord',source:'https://discord.com/invite/exampleInvite?utm_source=tracking',label:'Discord-meghívó URL',href:'https://discord.gg/exampleInvite'}
];

test('Authored provider palette, Inspector, restricted links, consent and Save / Preview / Publish isolation',async t=>{
 const coverA='11111111-2222-4333-8444-555555555555',coverB='66666666-7777-4888-8999-aaaaaaaaaaaa';
 const initial=createDocument(),pageId=initial.activePageId,rootId=initial.pages[pageId].rootId;
 let draft=structuredClone(initial),published=structuredClone(initial),version=1;const posts=[];
 const publicDir=resolve(import.meta.dirname,'../../public');
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data));};
  if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:version,isPublished:true}]});
  if(url.pathname==='/api/admin/editor'){
   if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
   let body='';for await(const chunk of req)body+=chunk;
   const request=JSON.parse(body);posts.push(request);
   if(request.publish){const page=request.document.pages[pageId];validatePageForPublication(page);Object.values(page.nodes).forEach(validateElementContent);}
   draft=structuredClone(request.document);version++;if(request.publish)published=structuredClone(draft);
   return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
  }
  if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Test',content:(url.searchParams.get('preview')==='1'?draft:published).pages[pageId]}});
  if(url.pathname==='/api/admin/media'&&!url.searchParams.has('id'))return json({ok:true,data:{assets:[{id:coverA,name:'Első borító.png',mimeType:'image/png',previewUrl:'/api/admin/media?id='+coverA},{id:coverB,name:'Második borító.png',mimeType:'image/png',previewUrl:'/api/admin/media?id='+coverB}],nextCursor:null}});
  if(url.pathname==='/api/admin/media'||url.pathname.startsWith('/media/')){res.setHeader('content-type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="180"><rect width="100" height="180" fill="purple"/></svg>')}
  if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
  if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
  if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:false,user:null}});
  if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
  const file=resolve(publicDir,'.'+(url.pathname.startsWith('/p/')?'/visual-page.html':url.pathname));
  if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
  try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.writeHead(404).end();}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(async()=>{await browser.close();await new Promise(done=>server.close(done));});
 const base=`http://127.0.0.1:${server.address().port}`,context=await browser.newContext({viewport:{width:1366,height:900}}),errors=[],providerRequests=[];
 // Never make an actual external request. The provider fixtures exercise the
 // local renderer/consent contract, not live upstream availability.
 await context.route('**/*',route=>{
  const url=new URL(route.request().url());if(url.origin===base)return route.continue();
  if(['www.youtube-nocookie.com','player.vimeo.com','player.twitch.tv','www.youtube.com','www.twitch.tv','www.tiktok.com','discord.gg','discord.com'].includes(url.hostname))providerRequests.push(url.href);
  return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Intercepted player fixture</title>'});
 });
 const editor=await context.newPage(),live=await context.newPage();
 editor.setDefaultTimeout(15000);live.setDefaultTimeout(15000);editor.on('pageerror',error=>errors.push('editor: '+error.message));live.on('pageerror',error=>errors.push('public: '+error.message));
 await editor.goto(base+'/editor-v2/index.html');await live.goto(base+'/p/test');
 const ids={};const node=type=>editor.locator(`.node[data-content-type="${type}"]`);
 const select=async type=>{await node(type).evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('.inspector-tabs button').filter({hasText:'Tartalom'}).click();};
 const root=editor.locator(`.node[data-node-id="${rootId}"]`);await root.waitFor({state:'attached'});
 for(const block of blocks){
  await root.evaluate(el=>el.click());await editor.locator('.rail-btn[data-tab="elements"]').click();
  await editor.locator('#elementSearch').fill(block.name);
  const palette=editor.locator('#elementList .element').filter({has:editor.locator('span').filter({hasText:new RegExp('^'+block.name+'$')})});
  assert.equal(await palette.count(),1,block.name+' is a real palette element');assert.ok(await palette.isEnabled());await palette.click();
  await node(block.type).waitFor({state:'attached'});ids[block.type]=await node(block.type).getAttribute('data-node-id');await select(block.type);
  if(block.type==='iframe')await editor.getByRole('combobox',{name:'Videóplatform',exact:true}).selectOption('tiktok');
  const source=editor.getByRole('textbox',{name:block.label,exact:true});
  if(block.type==='youtube'){
   await source.fill('https://www.youtube.com.evil.example/watch?v=M7lc1UVf-VE');
   assert.equal(await editor.locator('.editor-publication-warning').isVisible(),true);
   assert.equal(await node(block.type).locator('iframe, .visual-embed-player').count(),0,'wrong provider source fails closed');
   await editor.locator('#publish').click();assert.equal(posts.length,0,'unsafe draft cannot publish');
   await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
   assert.equal(posts.length,1);assert.equal(posts[0].publish,false);assert.equal(published.pages[pageId].nodes[ids.youtube],undefined);
  }
  await source.fill(block.source);await source.press('Tab');
  const title=block.type==='youtube'?'Videó <script>alert(1)</script>':block.name+' próba';
  const titleInput=editor.getByRole('textbox',{name:block.href?'Hivatkozás felirata':'Lejátszó címe',exact:true});await titleInput.fill(title);await titleInput.press('Tab');
  if(block.type==='youtube')await editor.getByRole('combobox',{name:'Videó arány',exact:true}).selectOption('classic');
  if(block.type==='iframe'){
   await editor.getByRole('combobox',{name:'Videó arány',exact:true}).selectOption('portrait');
   const picker=editor.locator('[data-content-key="posterAssetId"]');
   await picker.getByRole('button',{name:'Médiatár megnyitása'}).click();await picker.getByRole('button',{name:'Első borító.png kiválasztása'}).click();
   assert.equal(await node('iframe').locator('img.visual-embed-poster').getAttribute('src'),'/api/admin/media?id='+coverA);
   await source.fill('7717255573099646230');await source.press('Tab');assert.equal(await node('iframe').locator('img.visual-embed-poster').getAttribute('src'),'/api/admin/media?id='+coverA);
   await source.fill(block.source);await source.press('Tab');
   await picker.getByRole('button',{name:'Médiatár megnyitása'}).click();await picker.getByRole('button',{name:'Második borító.png kiválasztása'}).click();
   assert.equal(await source.inputValue(),block.source);assert.equal(await node('iframe').locator('img.visual-embed-poster').getAttribute('src'),'/api/admin/media?id='+coverB);
  }
  if(block.type==='discord')await editor.getByRole('checkbox',{name:'Megnyitás új lapon',exact:true}).uncheck();
  assert.equal(await editor.locator('.editor-publication-warning').isVisible(),false,block.type+' source resolves the publication warning');
  if(block.href){assert.equal(await node(block.type).locator('.visual-social-link').count(),1);assert.equal(await node(block.type).locator('a[href]').count(),0,'canvas links remain inert');}
  else{
   const player=node(block.type).locator('.visual-embed-player');assert.equal(await player.count(),1);assert.equal(await player.getAttribute('data-embed-editor'),'true');
   assert.equal(await player.locator('script,iframe,button').count(),0,'canvas player/title is inert');
  }
 }
 assert.deepEqual(providerRequests,[]);assert.equal(posts.length,1,'typing and insertion never implicitly save');
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
 assert.equal(posts.length,2);assert.equal(posts.at(-1).publish,false);
 for(const block of blocks){const saved=draft.pages[pageId].nodes[ids[block.type]];assert.equal(saved.props.source,block.source);assert.equal(saved.metadata.contentVersion,1);assert.equal(published.pages[pageId].nodes[ids[block.type]],undefined);}
 assert.equal(draft.pages[pageId].nodes[ids.iframe].props.posterAssetId,coverB);
 await live.reload();assert.equal(await live.locator('.visual-embed-player, .visual-social-link').count(),0,'draft Save leaves public page unchanged');
 await editor.reload();await select('youtube');assert.equal(await editor.getByRole('combobox',{name:'Videó arány',exact:true}).inputValue(),'classic');
 assert.equal(await editor.getByRole('textbox',{name:blocks[0].label,exact:true}).inputValue(),blocks[0].source);
 const popup=editor.waitForEvent('popup');await editor.locator('#preview').click();const preview=await popup;preview.setDefaultTimeout(15000);
 const previewFrame=preview.frameLocator('.preview-viewport');const previewPlayer=previewFrame.locator(`[data-page-node-id="${ids.youtube}"] .visual-embed-player`);
 await previewPlayer.waitFor({state:'attached'});assert.equal(await previewPlayer.locator('iframe').count(),0);
 assert.equal(await previewFrame.locator('[data-page-node-id="'+ids.iframe+'"] img.visual-embed-poster').getAttribute('src'),'/api/admin/media?id='+coverB);assert.deepEqual(providerRequests,[]);
 const previewResponse=preview.waitForResponse(item=>item.url()===blocks[0].player);
 await previewPlayer.locator('button.visual-embed-load').click();await previewPlayer.locator('iframe').waitFor();
 assert.equal((await previewResponse).status(),200,'Safe Preview only activates the saved draft player after explicit consent');
 assert.deepEqual(providerRequests,[blocks[0].player]);await preview.close();
 providerRequests.length=0;
 assert.equal(posts.length,2,'Safe Preview activation never saves or publishes');
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent==='Publikálva');
 assert.equal(posts.length,3);assert.equal(posts.at(-1).publish,true);
 await live.reload();const publicNode=type=>live.locator(`[data-page-node-id="${ids[type]}"]`);
 await publicNode('youtube').locator('.visual-embed-player').waitFor({state:'visible'});
 assert.equal(await live.locator('.visual-embed-player iframe').count(),0);assert.deepEqual(providerRequests,[],'no provider fetch before visitor activation');
 for(const block of blocks.filter(block=>block.href)){
  const link=publicNode(block.type).locator('.visual-social-link');assert.equal(await link.getAttribute('href'),block.href);
  if(block.type==='discord')assert.equal(await link.getAttribute('target'),null);
  else {assert.equal(await link.getAttribute('target'),'_blank');assert.equal(await link.getAttribute('rel'),'noopener noreferrer');}
 }
 for(const block of blocks.filter(block=>block.player)){
  const player=publicNode(block.type).locator('.visual-embed-player'),button=player.locator('button.visual-embed-load');
  if(block.type==='youtube'){assert.equal(await button.locator('script').count(),0);assert.match(await button.textContent(),/<script>alert\(1\)<\/script>/);}
  if(block.type==='shorts')assert.match(await player.getAttribute('class'),/visual-embed-portrait/);
  if(block.type==='iframe'){assert.equal(await player.locator('img.visual-embed-poster').getAttribute('src'),'/media/'+coverB);await button.evaluate(el=>el.click());assert.equal(await player.locator('iframe').count(),0);}
  const response=live.waitForResponse(item=>item.url()===block.player);await button.focus();if(block.type==='iframe')await button.click();else await button.press('Enter');
  const frame=player.locator('iframe');await frame.waitFor();assert.equal((await response).status(),200);
  assert.equal(await frame.getAttribute('sandbox'),'allow-scripts allow-same-origin allow-presentation');
  assert.equal(await frame.getAttribute('referrerpolicy'),'strict-origin-when-cross-origin');assert.equal(await frame.evaluate(el=>el===document.activeElement),true);
  if(block.type==='iframe'){
   const url=new URL(await frame.getAttribute('src'));
   assert.equal(url.origin,'https://www.tiktok.com');assert.equal(url.pathname,'/player/v1/1234567890');
   assert.equal(url.searchParams.get('autoplay'),'1');assert.match(await frame.getAttribute('allow'),/autoplay/);
   assert.equal(await frame.getAttribute('title'),'Iframe próba');assert.equal(await player.locator('img.visual-embed-poster').count(),0);
  }
 }
 // Public Twitch frames use the real host as provider parent at adequate
 // width, and a keyboard-accessible safe external link under 400px.
 for(const [type,param,value] of [['twitch','channel','sanci9517'],['vod','video','v123456789']]){
  const player=publicNode(type).locator('.visual-embed-player');await player.evaluate(el=>{el.style.width='480px';el.style.maxWidth='none'});
  const button=player.locator('button.visual-embed-load');const response=live.waitForResponse(item=>{const url=new URL(item.url());return url.origin==='https://player.twitch.tv'&&url.searchParams.get(param)===value;});await button.focus();await button.press('Enter');
  const frame=player.locator('iframe');await frame.waitFor();assert.equal((await response).status(),200);const url=new URL(await frame.getAttribute('src'));assert.equal(url.origin,'https://player.twitch.tv');assert.equal(url.searchParams.get('parent'),'127.0.0.1');assert.equal(url.searchParams.get(param),value);
 }
 assert.equal(providerRequests.length,5,'only the five explicitly activated video players were requested');
 await live.setViewportSize({width:390,height:844});await live.reload();
 const mobileShorts=publicNode('shorts').locator('.visual-embed-player');await mobileShorts.waitFor();
 assert.equal(await mobileShorts.evaluate(el=>getComputedStyle(el).aspectRatio),'9 / 16');
 const mobileBounds=await mobileShorts.boundingBox();assert.ok(mobileBounds.width<=390&&mobileBounds.height>mobileBounds.width,'portrait Shorts fits a mobile viewport');
 for(const [type,path] of [['twitch','sanci9517'],['vod','videos/123456789']]){
  const player=publicNode(type).locator('.visual-embed-player');await player.evaluate(el=>{el.style.width='320px';el.style.maxWidth='100%'});
  const button=player.locator('button.visual-embed-load');await button.focus();await button.press('Enter');const link=player.locator('.visual-embed-external');assert.equal(await link.getAttribute('href'),'https://www.twitch.tv/'+path);assert.equal(await link.getAttribute('rel'),'noopener noreferrer');assert.equal(await player.locator('iframe').count(),0);
 }
 assert.equal(providerRequests.length,5);assert.deepEqual(errors,[]);
});
