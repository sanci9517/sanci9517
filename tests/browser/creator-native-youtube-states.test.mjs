import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {chromium} from 'playwright';

test('EDT-039: real two-Creator path-scoped YouTube widget states',{timeout:300000},async t=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'',r2Buckets:['MEDIA'],d1Databases:{DB:'signup-local'}}));
 let browser;
 t.after(async()=>{if(browser)await browser.close();await mf.dispose();});
 const DB=await mf.getD1Database('DB');
 const schema=JSON.parse(readFileSync('docs/evidence/d1-ledger-postflight-2026-11-21.json')).result[0].results;
 for(const kind of ['table','index','trigger','view'])for(const row of schema.filter(x=>x.type===kind&&!x.name.startsWith('_cf_')))await DB.prepare(row.sql).run();
 // Match the already deployed library schema; the November snapshot predates
 // these changes. Run real migration statements, including complete triggers,
 // only against isolated Miniflare D1. Never omit reference guards.
 for(const migration of ['0035_social_provider_integrations.sql','0034_editor_components_site_registry.sql','0066_editor_site_template_library.sql','0073_editor_component_revision_history.sql','0075_admin_ui_preferences.sql','0076_media_rights_metadata.sql','0077_media_rights_lifecycle.sql','0078_media_asset_caption.sql','0079_media_font_face_descriptors.sql']){
  const source=readFileSync('scripts/pending/'+migration,'utf8').split('\n').filter(line=>!line.trimStart().startsWith('--')).join('\n');
  for(const sql of source.split(/\n(?=(?:CREATE|ALTER)\s)/).map(s=>s.trim()).filter(Boolean))await DB.prepare(sql).run();
  await DB.prepare('INSERT OR IGNORE INTO d1_migrations(name) VALUES(?)').bind(migration).run();
 }
 const origin='https://platform.test';
 const env={DB,MEDIA:await mf.getR2Bucket("MEDIA"),ASSETS:{async fetch(req){
 const path=new URL(typeof req==='string'?req:req.url).pathname;
 if(!/^\/(assets\/|editor-v2\/|admin-(?:home|forms|schedule|pages|media|design)\.html$|admin-pages-catalog\.js$|admin-login\.html$|admin-design-system\.css$|admin-shell\.(?:js|css)$|visual-page\.html$)/.test(path)||!existsSync('public'+path))return new Response('Not found',{status:404});
 return new Response(readFileSync('public'+path),{headers:{'Content-Type':path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html'}});
 }},SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',
 SITE_HOST_BINDINGS:JSON.stringify({'platform.test':'site-default'}),CREATOR_SIGNUP_ORIGIN:origin,
 YOUTUBE_PUBLIC_COUNTER_READY:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',YOUTUBE_CLIENT_ID:'synthetic-client',YOUTUBE_CLIENT_SECRET:'synthetic-only',INTEGRATIONS_TOKEN_ENCRYPTION_KEY:'x'.repeat(32),CREATOR_TURNSTILE_KEY:'fixture',CREATOR_TURNSTILE_SECRET:crypto.randomUUID(),CREATOR_SIGNUP_LIMIT:'3'};
 await DB.prepare("INSERT INTO sites(id,slug,name) VALUES('site-default','first','First')").run();
 await DB.prepare("INSERT INTO site_domains(hostname,site_id,status,verified_at,verification_method) VALUES('platform.test','site-default','verified',CURRENT_TIMESTAMP,'fixture')").run();
 const pw=crypto.randomUUID();
 const call=(path,body,cookie='',source=origin)=>worker.fetch(new Request(origin+'/creator'+path,{method:body?'POST':'GET',headers:{Origin:source,'Content-Type':'application/json',Cookie:cookie},body:body?JSON.stringify(body):undefined}),env,{});
 const credentials=slug=>({slug,password:pw,challenge:'test'});
 const payload=slug=>({...credentials(slug),name:slug,email:slug+'@example.com'});
 const channels=['UCabcdefghijklmnopqrstuv','UCzyxwvutsrqponmlkjihgfe'],providerCalls=[];
 // Install the mock before importing the Worker: the public reader captures
 // its fetch implementation at module initialization. No live provider I/O.
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  const parsed=new URL(url);
  if(parsed.origin==='https://www.youtube.com'){
   assert.equal(parsed.pathname,'/feeds/videos.xml');assert.equal(init.method,'GET');assert.equal(init.headers.Authorization,undefined);const channel=parsed.searchParams.get('channel_id');assert.ok(channels.includes(channel));providerCalls.push(channel);
   const item=channel===channels[0]?`<entry><yt:videoId>AAAAAAAAAAA</yt:videoId><yt:channelId>${channel}</yt:channelId><title>Fixture video</title><link rel="alternate" href="https://www.youtube.com/watch?v=AAAAAAAAAAA"/><published>${new Date(Date.now()-60000).toISOString()}</published></entry>`:'';
   return new Response(`<feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015"><yt:channelId>${channel}</yt:channelId>${item}</feed>`);
  }
  assert.equal(String(url),'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  const challenge=init.body.get('response');
  assert.equal(init.body.get('secret'),env.CREATOR_TURNSTILE_SECRET);
  return Response.json({success:challenge!=='invalid',hostname:challenge==='foreign'?'other.test':'platform.test',action:challenge==='wrong'?'other':'creator'});
 });
 const {default:worker}=await import('../../src/index.ts');const {handle}=await import('../../src/routes/auth/creator-workspace.ts');
 for(const bad of ['admin','adasrend','kozosseg','rolam','visual-page','chatbot-overlay','API','a/b','a--b','first.','a%20b','-test'])assert.equal(handle(bad),'');
 for(const challenge of ['invalid','foreign','wrong'])assert.equal((await call('/register',{...payload('demo'),challenge})).status,403);
 assert.equal((await worker.fetch(new Request('https://other.test/creator'),env,{})).status,421);
 assert.equal((await worker.fetch(new Request(origin+'/creator'),{...env,CREATOR_TURNSTILE_SECRET:undefined},{})).status,404);
 assert.equal((await call('/register',payload('first'))).status,409);
 assert.equal((await call('/register',payload('demo'),'','https://foreign.test')).status,403);
 assert.equal((await call('/register',{...payload('demo'),siteId:'site-default'})).status,403);
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 const evidence=[];
 const check=(name,detail)=>{evidence.push({name,detail});console.log('QA-PASS '+name+' '+detail)};
 let releaseGate=null;const requests=[];
 const routeContext=async opts=>{
  const context=await browser.newContext(opts);
  await context.route('**/*',async route=>{
   const r=route.request();
   if(r.url().startsWith('https://challenges.cloudflare.com/'))return route.fulfill({contentType:'text/javascript',body:"document.querySelector('.cf-turnstile').innerHTML='<input type=hidden name=cf-turnstile-response value=test>'"});
   if(r.url().startsWith('https://i.ytimg.com/'))return route.fulfill({status:404});
   assert.equal(new URL(r.url()).origin,origin,'No request to live services');
   if(/published-youtube-feed|api\/public\/youtube-feed/.test(r.url())){requests.push(r.url());if(releaseGate)await releaseGate.promise;}
   const res=/^\/(editor-v2|assets)\//.test(new URL(r.url()).pathname)?await env.ASSETS.fetch(r.url()):await worker.fetch(new Request(r.url(),{method:r.method(),headers:await r.allHeaders(),body:r.postDataBuffer()}),env,{});
   await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
  });
  return context;
 };
 const a=await routeContext({viewport:{width:1366,height:900}}),b=await routeContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),anon=await routeContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const pa=await a.newPage(),pb=await b.newPage(),pv=await anon.newPage();
 for(const p of [pa,pb,pv]){p.setDefaultTimeout(15000);p.on('dialog',d=>d.accept());}
 const register=async(p,slug,name)=>{
  await p.goto(origin+'/creator');
  await p.locator('[name=email]').fill(slug+'@example.com');
  await p.locator('[name=slug]').fill(slug);
  await p.locator('[name=name]').fill(name);
  await p.locator('[name=password]').fill(pw);await p.locator('[name=repeat]').fill(pw);
  await p.getByRole('button',{name:'Fiók létrehozása'}).click();await p.waitForURL(origin+'/creator/'+slug);
  await p.getByRole('heading',{name,exact:true}).waitFor();
 };
 await register(pa,'qatesta','QA A');await register(pb,'qatestb','QA B');



 const fixtures=[{slug:'qatesta',p:pa,ctx:a,channel:channels[0],feedState:'ready',counterState:'fresh',feedColor:'#335577',feedRgb:'rgb(51, 85, 119)',counterColor:'#775533',counterRgb:'rgb(119, 85, 51)'},{slug:'qatestb',p:pb,ctx:b,channel:channels[1],feedState:'empty',counterState:'stale',feedColor:'#336655',feedRgb:'rgb(51, 102, 85)',counterColor:'#663355',counterRgb:'rgb(102, 51, 85)'}];
 const persist=async(p,slug,publish)=>{const [r]=await Promise.all([p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/'+slug+'/document'),p.locator(publish?'#publish':'#save').click()]);assert.equal(r.status(),200,await r.text());await p.waitForFunction(publish=>document.querySelector('#saveStatus')?.textContent?.startsWith(publish?'Publikálva':'Mentve'),publish);};
 const bg=async(locator,color)=>{const end=Date.now()+5000;let actual='';do{try{actual=await locator.evaluate(el=>getComputedStyle(el).backgroundColor,undefined,{timeout:1000});if(actual===color)return}catch{}await new Promise(r=>setTimeout(r,30))}while(Date.now()<end);assert.equal(actual,color);};
 const select=async(p,id)=>{await p.locator('.node[data-node-id="'+id+'"]').evaluate(el=>el.click());if(await p.locator('#rightDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await p.locator('#openInspector').click();};
 const add=async(p)=>{if(await p.locator('#leftDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await p.locator('#editorMenu').click();await p.locator('.tool-rail [data-tab="elements"]').click();await p.locator('#elementSearch').fill('YouTube');const before=new Set(await p.locator('.node[data-content-type=youtubefeed]').evaluateAll(els=>els.map(e=>e.dataset.nodeId)));await p.locator('#elementList [data-palette-add-type="youtubefeed"]').first().click();await p.waitForFunction(before=>[...document.querySelectorAll('.node[data-content-type=youtubefeed]')].some(e=>!before.includes(e.dataset.nodeId)),[...before]);return (await p.locator('.node[data-content-type=youtubefeed]').evaluateAll(els=>els.map(e=>e.dataset.nodeId))).find(id=>!before.has(id));};
 const style=async(p,id,mode,color)=>{await select(p,id);await p.locator('#inspectorTabAdvanced').click();const group=p.locator('.inspector-group-title').filter({hasText:/^Interaktív állapotok(?:s*d+)?$/}).locator('..'),title=group.locator(':scope > .inspector-group-title');if(await title.getAttribute('aria-expanded')==='false')await title.click();await group.getByLabel('Állapot előnézete',{exact:true}).selectOption(mode);const input=group.locator('[data-state-property="backgroundColor"] input[type=text]');await input.fill(color);await input.press('Tab');};
 for(const f of fixtures){
  const row=await DB.prepare("SELECT s.id,m.user_id,m.created_at AS mc,m.updated_at AS mu,u.created_at AS uc,u.updated_at AS uu FROM sites s JOIN site_memberships m ON m.site_id=s.id JOIN users u ON u.id=m.user_id WHERE s.slug=? AND m.role='admin'").bind(f.slug).first();assert.ok(row);f.site=row.id;f.connection=crypto.randomUUID();
  await DB.prepare(`INSERT INTO social_provider_connections(id,site_id,connected_by_user_id,provider,account_id,account_name,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status) VALUES(?,?,?,'youtube',?,?,'fixture','fixture','fixture','fixture',?,?,'connected')`).bind(f.connection,f.site,row.user_id,f.channel,'Fixture '+f.slug,JSON.stringify(['https://www.googleapis.com/auth/youtube.readonly']),new Date(Date.now()+3600000).toISOString()).run();
  const record={version:1,state:'sample',siteId:f.site,connectionId:f.connection,channelId:f.channel,consentRevision:'v1',observedAt:Date.now()-(f.counterState==='stale'?16*60000:1000),subscriberCount:f.counterState==='stale'?42:123000,consentEnabled:true,consent:{userId:row.user_id,membershipCreatedAt:row.mc,membershipUpdatedAt:row.mu,userCreatedAt:row.uc,userUpdatedAt:row.uu}};
  await DB.prepare("INSERT INTO site_settings(key,value_json) VALUES(?,?)").bind('youtube-public-counter:v1:'+f.site,JSON.stringify(record)).run();
  const p=f.p;await p.setViewportSize({width:1366,height:900});await p.goto(origin+'/creator/'+f.slug+'/editor');await p.locator('.node[data-content-type=heading]').first().waitFor();await p.locator('.canvas-device-btn[data-device="desktop"]').click();f.pageId=await p.locator('#pageSelect').inputValue();
  f.feed=await add(p);await style(p,f.feed,f.feedState,f.feedColor);await bg(p.locator('.node[data-node-id="'+f.feed+'"] .creator-youtube-feed'),f.feedRgb);
  await style(p,f.feed,'loading','#123456');await bg(p.locator('.node[data-node-id="'+f.feed+'"] .creator-youtube-feed'),'rgb(18, 52, 86)');
  await style(p,f.feed,'unavailable','#654321');if(f.feedState==='ready')await style(p,f.feed,'empty','#556677');
  f.counter=await add(p);await select(p,f.counter);await p.locator('#inspectorTabContent').click();await p.getByLabel('Megjelenítési mód',{exact:true}).selectOption('subscribers');await style(p,f.counter,f.counterState,f.counterColor);await bg(p.locator('.node[data-node-id="'+f.counter+'"] .creator-youtube-counter'),f.counterRgb);
  await style(p,f.counter,'loading','#123456');await style(p,f.counter,'unavailable','#654321');
  assert.equal(requests.length,0);assert.equal(providerCalls.length,0);
  await persist(p,f.slug,false);const draft=await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=?').bind(f.pageId).first();assert.equal(draft.published_content_json,null);const nodes=JSON.parse(draft.content_json).pages[f.pageId].nodes;assert.equal(nodes[f.feed].states[f.feedState].desktop.backgroundColor,f.feedColor);assert.equal(nodes[f.counter].states[f.counterState].desktop.backgroundColor,f.counterColor);
  await p.reload();await select(p,f.feed);await p.locator('#inspectorTabAdvanced').click();const group=p.locator('.inspector-group-title').filter({hasText:/^Interaktív állapotok(?:s*d+)?$/}).locator('..'),title=group.locator(':scope > .inspector-group-title');if(await title.getAttribute('aria-expanded')==='false')await title.click();await group.getByLabel('Állapot előnézete',{exact:true}).selectOption(f.feedState);await bg(p.locator('.node[data-node-id="'+f.feed+'"] .creator-youtube-feed'),f.feedRgb);
  const preview=await f.ctx.newPage();const pr=await preview.goto(origin+'/creator/'+f.slug+'/preview?pageId='+f.pageId);assert.doesNotMatch(pr.headers()['content-security-policy'],/published-youtube-feed/);await preview.locator('[data-youtube-inert="1"]').first().waitFor();assert.equal(await preview.locator('[data-youtube-state],[data-youtube-counter-state]').count(),0);await preview.close();assert.equal(requests.length,0);
 }
 for(const f of fixtures){await persist(f.p,f.slug,true);for(const width of [1366,768,390]){
  let release;releaseGate={promise:new Promise(r=>release=r)};try{
   await pv.setViewportSize({width,height:900});const response=await pv.goto(origin+'/'+f.slug);assert.equal(response.status(),200);assert.ok(response.headers()['content-security-policy'].includes(origin+'/creator/'+f.slug+'/published-youtube-feed'));
   const feed=pv.locator('.visual-editor-node[data-node-id="'+f.feed+'"] .creator-youtube-feed'),counter=pv.locator('.visual-editor-node[data-node-id="'+f.counter+'"] .creator-youtube-counter');await feed.waitFor();await bg(feed,'rgb(18, 52, 86)');await bg(counter,'rgb(18, 52, 86)');assert.equal(await feed.getAttribute('data-youtube-state'),'loading');assert.equal(await counter.getAttribute('data-youtube-counter-state'),'loading');release();releaseGate=null;
   await bg(feed,f.feedRgb);await bg(counter,f.counterRgb);assert.equal(await feed.getAttribute('data-youtube-state'),f.feedState);assert.equal(await counter.getAttribute('data-youtube-counter-state'),f.counterState);assert.equal(await feed.locator('li').count(),f.feedState==='ready'?1:0);if(f.feedState==='ready'&&width===1366){const before=requests.length;await feed.getByRole('button',{name:'Shorts',exact:true}).click();await bg(feed,'rgb(85, 102, 119)');assert.equal(await feed.getAttribute('data-youtube-state'),'empty');await feed.getByRole('button',{name:'Minden feltöltés',exact:true}).click();await bg(feed,f.feedRgb);assert.equal(requests.length,before,'filtering is local and does not request provider data')}assert.ok((await counter.textContent()).includes('feliratkozó'));assert.equal(await pv.locator('.visual-editor-node[data-node-id="'+fixtures.find(x=>x!==f).feed+'"]').count(),0);
  }finally{release();releaseGate=null;}
 }}
 assert.deepEqual([...new Set(providerCalls)].sort(),[...channels].sort());assert.ok(requests.every(url=>url.includes('/creator/')&&!url.includes('/api/public/youtube-feed')));
 for(const f of fixtures){const other=fixtures.find(x=>x!==f);const endpoint=origin+'/creator/'+f.slug+'/published-youtube-feed?page='+f.pageId;
  const get=async(url)=>worker.fetch(new Request(url,{headers:{'X-YouTube-Public-Feed':'1'}}),env,{});
  const foreign=await get(endpoint.replace(f.pageId,other.pageId));assert.equal((await foreign.json()).data.state,'unavailable');
  assert.equal((await get(endpoint+'&siteId='+other.site)).status,403);
  const count=await get(endpoint+'&metric=subscribers&node='+other.counter+'&device=desktop');assert.equal((await count.json()).data.state,'unavailable');
  await DB.prepare("UPDATE social_provider_connections SET status='revoked' WHERE id=?").bind(f.connection).run();await pv.goto(origin+'/'+f.slug);
  await bg(pv.locator('.visual-editor-node[data-node-id="'+f.feed+'"] .creator-youtube-feed'),'rgb(101, 67, 33)');await bg(pv.locator('.visual-editor-node[data-node-id="'+f.counter+'"] .creator-youtube-counter'),'rgb(101, 67, 33)');
 }
 console.log('EDT039 YOUTUBE STATE PASS isolated two Creator, synthetic anonymous Atom, approved sample, actual loading/ready/empty/fresh/stale/unavailable styles, 3 widths, no live provider IO');
});
