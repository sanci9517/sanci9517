import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument} from '../../public/editor-v2/core/schema.js';
import {validatePageForPublication,validateElementContent} from '../../public/editor-v2/core/authored-content.js';

test('live widget palette, editable binding, draft isolation, real keyboard refresh and truthful mobile/stale/unknown states',async t=>{
 const initial=createDocument(),pageId=initial.activePageId,rootId=initial.pages[pageId].rootId;
 let draft=structuredClone(initial),published=structuredClone(initial),version=1,mode='fresh';const posts=[],requests=[],errors=[],external=[];
 const ids={};const publicDir=resolve(import.meta.dirname,'../../public');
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
  if(url.pathname==='/api/public/creator-live'){
   requests.push({node:url.searchParams.get('node'),device:url.searchParams.get('device'),slug:url.searchParams.get('slug'),header:req.headers['x-creator-live-refresh'],cookie:req.headers.cookie,query:[...url.searchParams.keys()]});
   const isCounter=[ids.followers,ids.subs].includes(url.searchParams.get('node'));
   if(isCounter)return json({ok:true,data:mode==='error'?{state:'unavailable',observedAt:null,aggregateCount:null}:{state:mode==='stale'?'stale':'fresh',observedAt:new Date(Date.now()-(mode==='stale'?90_000:0)).toISOString(),aggregateCount:url.searchParams.get('node')===ids.followers?42:0}});
   if(mode==='error')return json({ok:true,data:{state:'unavailable',observedAt:null,streamStatus:null,viewerCount:null}});
   await new Promise(resolve=>setTimeout(resolve,mode==='hold'?1000:200));const status=mode==='not_listed'?'not_listed':'live';
   // Deliberately include all three fields even for an unconfigured widget.
   // Server projection is tested separately; the actual client must still
   // expose only its own opted-in fields and never interpret provider markup.
   return json({ok:true,data:{state:mode==='stale'?'stale':'fresh',streamStatus:status,observedAt:new Date(Date.now()-(mode==='stale'?90_000:0)).toISOString(),viewerCount:status==='live'&&url.searchParams.get('node')===ids.streamcount?0:null,streamTitle:mode==='malformed'?'x'.repeat(281):'Kaland <img src="https://upstream.test/unsafe">',streamCategory:mode==='malformed'?'bad\u0000category':'Adventure',streamStartedAt:mode==='malformed'?'2999-12-02T00:00:00Z':new Date(Date.now()-3_600_000).toISOString()}});
  }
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
 const base=`http://127.0.0.1:${server.address().port}`,context=await browser.newContext({viewport:{width:1366,height:900}});
 await context.addCookies([{name:'fixture-private-cookie',value:'secret',url:base}]);
 await context.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin===base)return route.continue();external.push(url.href);return route.fulfill({status:200,body:''});});
 const editor=await context.newPage(),live=await context.newPage();
 editor.setDefaultTimeout(15000);live.setDefaultTimeout(15000);editor.on('pageerror',error=>errors.push('editor: '+error.message));live.on('pageerror',error=>errors.push('public: '+error.message));
 await editor.goto(base+'/editor-v2/index.html');await live.goto(base+'/p/test');
 const root=editor.locator(`.node[data-node-id="${rootId}"]`);await root.waitFor({state:'attached'});
 const node=type=>editor.locator(`.node[data-content-type="${type}"]`);
 const select=async type=>{await node(type).evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('.inspector-tabs button').filter({hasText:'Tartalom'}).click();};
 for(const [type,search,exact] of [['live','Élő','^Élő állapot$'],['streamcount','nézőszám','^(Élő nézőszám|Stream számláló)$'],['followers','Követők','^Követők$'],['subs','Feliratkozók','^Feliratkozók$']]){
  await root.evaluate(el=>el.click());await editor.locator('.rail-btn[data-tab="elements"]').click();
  await editor.locator('#elementSearch').fill(search);
  const palette=editor.locator('#elementList .element').filter({has:editor.locator('span').filter({hasText:new RegExp(exact)})});
  if(!await palette.count()&&type==='streamcount')await editor.locator('#elementSearch').fill('Stream számláló');
  assert.equal(await palette.count(),1);assert.ok(await palette.isEnabled());await palette.click();
  await node(type).waitFor({state:'attached'});ids[type]=await node(type).getAttribute('data-node-id');await select(type);
  const input=editor.getByRole('textbox',{name:'Csatlakoztatott Twitch-csatorna neve',exact:true});
  if(type==='live'){
   await input.fill('https://evil.test');await input.press('Tab');assert.equal(await editor.locator('.editor-publication-warning').isVisible(),true);await editor.locator('#publish').click();assert.equal(posts.length,0);
  }
  await input.fill('FixtureChannel');await input.press('Tab');
  assert.equal(await editor.locator('.editor-publication-warning').isVisible(),false);
  const widget=node(type).locator('.creator-live-widget');assert.match(await widget.textContent(),['followers','subs'].includes(type)?/külön oldalpublikálás után/:/Közzétéve, látogatói kattintásra lekérhető/);assert.equal(await widget.locator('button').isDisabled(),true);assert.equal(await widget.locator('a[href]').count(),0);
  if(type==='live'){
   const title=editor.getByRole('checkbox',{name:'Az aktuális adás címének megjelenítése',exact:true}),category=editor.getByRole('checkbox',{name:'A Twitch-kategória megjelenítése',exact:true}),start=editor.getByRole('checkbox',{name:'Az adás kezdési idejének megjelenítése',exact:true});
   assert.equal(await title.isChecked(),false);assert.equal(await category.isChecked(),false);assert.equal(await start.isChecked(),false);
   await title.check();await start.check();assert.equal(await widget.locator('[data-creator-live-detail]').count(),2);assert.match(await widget.textContent(),/Lekérdezés után/);assert.equal(await widget.locator('[data-creator-live-detail="streamCategory"]').count(),0);
  }else assert.equal(await editor.getByRole('checkbox',{name:'Az aktuális adás címének megjelenítése',exact:true}).count(),0);
 }
 // The Inspector styles actual verified lifecycle markers, not data itself.
 const colors={unknown:'#112233',loading:'#223344',live:'#334455',not_listed:'#445566',stale:'#556677',unavailable:'#667788',fresh:'#775533'};
 const rgb=hex=>'rgb('+[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(', ')+')';
 const colorOf=locator=>locator.evaluate(el=>getComputedStyle(el).backgroundColor);
 const waitColor=async(locator,hex)=>{const expected=rgb(hex);await locator.evaluate(async(el,color)=>{const end=performance.now()+2000;while(getComputedStyle(el).backgroundColor!==color&&performance.now()<end)await new Promise(requestAnimationFrame)},expected);assert.equal(await colorOf(locator),expected);};
 const stateGroup=editor.locator('.inspector-group-title').filter({hasText:/^Interaktív állapotok(?:\s*\d+)?$/}).locator('..');
 const openStates=async type=>{await select(type);await editor.locator('#inspectorTabAdvanced').click();const title=stateGroup.locator(':scope > .inspector-group-title');if(await title.getAttribute('aria-expanded')==='false')await title.click();return stateGroup.getByLabel('Állapot előnézete',{exact:true});};
 const setColor=async(type,mode,hex)=>{const picker=await openStates(type);await picker.selectOption(mode);const input=stateGroup.locator('[data-state-property="backgroundColor"] input[type=text]');await input.fill(hex);await input.press('Tab');const canvasWidget=node(type).locator('.creator-live-widget');await waitColor(canvasWidget,hex);assert.equal(await canvasWidget.getAttribute('data-creator-live-state'),'unknown','preview must not forge provider observations');};
 const livePicker=await openStates('live');assert.deepEqual(await livePicker.locator('option').evaluateAll(els=>els.map(e=>e.value)),['none','hover','focus-visible','loading','unknown','live','not_listed','stale','unavailable']);
 for(const name of ['unknown','loading','live','not_listed','stale','unavailable'])await setColor('live',name,colors[name]);
 await setColor('followers','fresh',colors.fresh);const aggregatePicker=await openStates('followers');assert.equal(await aggregatePicker.locator('option[value="live"]').count(),0);assert.equal(await aggregatePicker.locator('option[value="not_listed"]').count(),0);
 await editor.locator('.canvas-device-btn[data-device="mobile"]').click();await setColor('live','live','#885522');await editor.locator('.canvas-device-btn[data-device="desktop"]').click();
 assert.equal(requests.length,0);assert.equal(posts.length,0);
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
 assert.equal(posts.length,1);assert.equal(posts[0].publish,false);assert.equal(draft.pages[pageId].nodes[ids.live].props.channelLogin,'FixtureChannel');assert.equal(published.pages[pageId].nodes[ids.live],undefined);assert.equal(published.pages[pageId].nodes[ids.followers],undefined);assert.equal(published.pages[pageId].nodes[ids.subs],undefined);
 assert.equal(draft.pages[pageId].nodes[ids.live].states.live.desktop.backgroundColor,colors.live);assert.equal(draft.pages[pageId].nodes[ids.live].states.live.mobile.backgroundColor,'#885522');assert.equal(draft.pages[pageId].nodes[ids.followers].states.fresh.desktop.backgroundColor,colors.fresh);assert.equal(draft.pages[pageId].nodes[ids.live].props.showStreamTitle,true);assert.equal(draft.pages[pageId].nodes[ids.live].props.showCategory,false);assert.equal(draft.pages[pageId].nodes[ids.live].props.showStartTime,true);
 await live.reload();assert.equal(await live.locator('.creator-live-widget').count(),0);
 await editor.reload();await node('live').waitFor({state:'attached'});const savedStatePicker=await openStates('live');await savedStatePicker.selectOption('live');await waitColor(node('live').locator('.creator-live-widget'),colors.live);assert.equal(requests.length,0);
 const popup=editor.waitForEvent('popup');await editor.locator('#preview').click();const preview=await popup;preview.setDefaultTimeout(15000);
 const previewWidget=preview.frameLocator('.preview-viewport').locator('[data-page-node-id="'+ids.live+'"] .creator-live-widget');await previewWidget.waitFor({state:'visible'});
 assert.equal(await previewWidget.locator('button').isDisabled(),true);await waitColor(previewWidget,colors.unknown);assert.equal(await previewWidget.locator('a[href]').count(),0);assert.equal(requests.length,0);assert.match(await previewWidget.locator('[data-creator-live-detail="streamTitle"]').textContent(),/Lekérdezés után/);await preview.close();
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent==='Publikálva');assert.equal(posts.length,2);
 await live.reload();const widget=type=>live.locator(`[data-page-node-id="${ids[type]}"] .creator-live-widget`);
 await widget('live').waitFor({state:'visible'});await waitColor(widget('live'),colors.unknown);assert.match(await widget('live').textContent(),/még nem ellenőrizve/);assert.equal(requests.length,0);
 assert.equal(await widget('live').locator('[data-creator-live-details]').isVisible(),false);
 assert.equal(await widget('live').locator('a').getAttribute('href'),'https://www.twitch.tv/fixturechannel');
 const button=widget('live').locator('button');mode='hold';await button.focus();await button.press('Enter');await button.press('Enter');await live.waitForFunction(()=>document.querySelector('[data-creator-live-type="live"]')?.dataset.creatorLiveState==='loading');await waitColor(widget('live'),colors.loading);
 await live.waitForFunction(()=>document.querySelector('[data-creator-live-type="live"]')?.dataset.creatorLiveState==='live');await waitColor(widget('live'),colors.live);assert.notEqual(await colorOf(widget('streamcount')),rgb(colors.live));
 assert.equal(requests.length,1);assert.deepEqual(requests[0],{node:ids.live,slug:'test',device:'desktop',header:'1',cookie:undefined,query:['slug','node','device']});assert.match(await widget('live').textContent(),/Élő adás a lekérdezéskor/);assert.equal(await button.evaluate(el=>el===document.activeElement),true);
 const titleRow=widget('live').locator('[data-creator-live-detail="streamTitle"]'),startRow=widget('live').locator('[data-creator-live-detail="streamStartedAt"]');
 assert.equal(await titleRow.locator('dd').textContent(),'Kaland <img src="https://upstream.test/unsafe">');assert.equal(await titleRow.locator('img').count(),0);assert.equal(await widget('live').locator('[data-creator-live-detail="streamCategory"]').count(),0);assert.match(await startRow.locator('dd').textContent(),/\(budapesti idő\)/);
 mode='stale';await button.click();await live.waitForFunction(()=>document.querySelector('[data-creator-live-type="live"]')?.dataset.creatorLiveState==='stale');await waitColor(widget('live'),colors.stale);assert.equal(await titleRow.isVisible(),true);assert.match(await widget('live').textContent(),/Korábbi adat/);
 mode='not_listed';await button.click();await live.waitForFunction(()=>document.querySelector('[data-creator-live-type="live"]')?.dataset.creatorLiveState==='not_listed');await waitColor(widget('live'),colors.not_listed);assert.equal(await titleRow.isVisible(),false);assert.equal(await titleRow.locator('dd').textContent(),'');
 mode='malformed';await button.click();await live.waitForFunction(()=>document.querySelector('[data-creator-live-type="live"]')?.dataset.creatorLiveState==='live');assert.equal(await widget('live').locator('[data-creator-live-details]').isVisible(),false);
 // Turning on an additional field and saving a draft must leave the existing
 // public widget unchanged until a second explicit Publish.
 await select('live');await editor.getByRole('checkbox',{name:'A Twitch-kategória megjelenítése',exact:true}).check();
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
 assert.equal(draft.pages[pageId].nodes[ids.live].props.showCategory,true);assert.equal(published.pages[pageId].nodes[ids.live].props.showCategory,false);await live.reload();await widget('live').waitFor({state:'visible'});assert.equal(await widget('live').locator('[data-creator-live-detail="streamCategory"]').count(),0);
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent==='Publikálva');await live.reload();await widget('live').waitFor({state:'visible'});
 mode='fresh';await widget('live').locator('button').click();await live.waitForFunction(()=>document.querySelector('[data-creator-live-type="live"]')?.dataset.creatorLiveState==='live');assert.equal(await widget('live').locator('[data-creator-live-detail="streamCategory"] dd').textContent(),'Adventure');
 await widget('streamcount').locator('button').click();await live.waitForFunction(()=>document.querySelector('[data-creator-live-type="streamcount"]')?.dataset.creatorLiveState==='live');assert.match(await widget('streamcount').textContent(),/0 néző a lekérdezéskor/);
 mode='stale';await widget('streamcount').locator('button').click();await live.waitForFunction(()=>document.querySelector('[data-creator-live-type="streamcount"]')?.dataset.creatorLiveState==='stale');assert.match(await widget('streamcount').textContent(),/Korábbi adat: 0 néző/);
 mode='not_listed';await widget('streamcount').locator('button').click();await live.waitForFunction(()=>document.querySelector('[data-creator-live-type="streamcount"]')?.dataset.creatorLiveState==='not_listed');assert.match(await widget('streamcount').textContent(),/Nem látható nyilvános élő adás/);assert.doesNotMatch(await widget('streamcount').textContent(),/0 néző/);
 mode='error';await widget('streamcount').locator('button').click();await live.waitForFunction(()=>document.querySelector('[data-creator-live-type="streamcount"]')?.dataset.creatorLiveState==='unavailable');assert.match(await widget('streamcount').textContent(),/jelenleg nem érhető el/);
 // Aggregate counters are manual snapshots; a visitor never initiates a Twitch read.
 mode='fresh';
 const follower=widget('followers'),subscriber=widget('subs');
 await follower.locator('button').click();await live.waitForFunction(()=>document.querySelector('[data-creator-live-type="followers"]')?.dataset.creatorLiveState==='fresh');
 assert.match(await follower.textContent(),/42 követő a közzétett összesítésben/);await waitColor(follower,colors.fresh);assert.notEqual(await colorOf(widget('subs')),rgb(colors.fresh));
 await subscriber.locator('button').click();await live.waitForFunction(()=>document.querySelector('[data-creator-live-type="subs"]')?.dataset.creatorLiveState==='fresh');
 assert.match(await subscriber.textContent(),/0 feliratkozó a közzétett összesítésben/);
 mode='stale';await subscriber.locator('button').click();await live.waitForFunction(()=>document.querySelector('[data-creator-live-type="subs"]')?.dataset.creatorLiveState==='stale');
 assert.match(await subscriber.textContent(),/Korábbi adat: 0 feliratkozó/);
 mode='error';await follower.locator('button').click();await live.waitForFunction(()=>document.querySelector('[data-creator-live-type="followers"]')?.dataset.creatorLiveState==='unavailable');
 assert.doesNotMatch(await follower.textContent(),/42 követő/);
 await live.setViewportSize({width:390,height:844});await live.reload();await widget('live').waitFor({state:'visible'});const count=requests.length;assert.equal(await widget('live').getAttribute('data-creator-live-device'),'mobile');assert.ok((await widget('live').boundingBox()).width<=390);assert.ok((await widget('live').locator('button').boundingBox()).height>=44);assert.equal(requests.length,count);
 await live.clock.install();
 mode='fresh';await widget('live').locator('button').click();await live.waitForFunction(()=>document.querySelector('[data-creator-live-type="live"]')?.dataset.creatorLiveState==='live');assert.equal(requests.at(-1).device,'mobile');await waitColor(widget('live'),'#885522');
 const refreshCount=requests.length;
 await live.clock.fastForward(31_000);assert.equal(await widget('live').getAttribute('data-creator-live-state'),'stale');assert.equal(await colorOf(widget('live')),rgb(colors.stale));assert.match(await widget('live').textContent(),/Korábbi adat/);
 await live.clock.fastForward(5*60_000);assert.equal(await widget('live').getAttribute('data-creator-live-state'),'unavailable');assert.equal(await colorOf(widget('live')),rgb(colors.unavailable));assert.equal(await widget('live').locator('[data-creator-live-details]').isVisible(),false);
 assert.equal(requests.length,refreshCount,'aging an observed DTO never triggers another provider or Worker query');
 // Opt into the new visitor view via the actual native Inspector, not a
 // manually crafted public Page Model. Save must remain inert until Publish.
 await live.clock.setSystemTime(new Date());mode='not_listed';await select('live');
 await editor.getByRole('checkbox',{name:'Egyszerűsített látogatói nézet',exact:true}).check();
 await editor.getByRole('checkbox',{name:'Offline állapotban a kapcsolódó lejátszó és chat elrejtése',exact:true}).check();
 const fallbackField=editor.getByRole('textbox',{name:'Offline ajánló hivatkozása',exact:true});await fallbackField.fill('#kiemelt-klip');await fallbackField.press('Tab');
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
 assert.equal(draft.pages[pageId].nodes[ids.live].props.visitorMode,true);
 assert.equal(published.pages[pageId].nodes[ids.live].props.visitorMode,false);
 const before=requests.length;await live.reload();await widget('live').waitFor({state:'visible'});assert.equal(requests.length,before);
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent==='Publikálva');
 await live.reload();await live.waitForFunction(()=>document.querySelector('[data-creator-live-type="live"]')?.dataset.creatorLiveState==='not_listed');
 assert.match(await widget('live').locator('[data-creator-live-result]').textContent(),/Most nincs nyilvánosan látható élő adás/);
 assert.equal(await widget('live').locator('[data-creator-live-refresh]').isVisible(),false);
 assert.equal(await widget('live').locator('.creator-live-notice').isVisible(),false);
 assert.equal(await widget('live').locator('[data-creator-live-fallback]').getAttribute('href'),'#kiemelt-klip');
 assert.equal(requests.length,before+1);
 assert.deepEqual(errors,[]);assert.ok(!external.some(url=>/twitch\.tv|upstream\.test/.test(url)),'no browser provider API, iframe or provider markup calls');
});
