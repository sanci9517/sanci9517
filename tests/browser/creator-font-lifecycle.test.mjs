import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {chromium} from 'playwright';
import worker from '../../src/index.ts';
import {handle} from '../../src/routes/auth/creator-workspace.ts';

test('RES-013: two real Creator font lifecycles with tenant, preview and publication fences',{timeout:300000},async t=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'',r2Buckets:['MEDIA'],d1Databases:{DB:'signup-local'}}));
 let browser;
 t.after(async()=>{if(browser)await browser.close();await mf.dispose();});
 const DB=await mf.getD1Database('DB');
 const schema=JSON.parse(readFileSync('docs/evidence/d1-ledger-postflight-2026-11-21.json')).result[0].results;
 for(const kind of ['table','index','trigger','view'])for(const row of schema.filter(x=>x.type===kind&&!x.name.startsWith('_cf_')))await DB.prepare(row.sql).run();
 // Match the already deployed library schema; the November snapshot predates
 // these changes. Run real migration statements, including complete triggers,
 // only against isolated Miniflare D1. Never omit reference guards.
 for(const migration of ['0034_editor_components_site_registry.sql','0066_editor_site_template_library.sql','0073_editor_component_revision_history.sql','0075_admin_ui_preferences.sql','0076_media_rights_metadata.sql','0077_media_rights_lifecycle.sql','0078_media_asset_caption.sql','0079_media_font_face_descriptors.sql']){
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
 CREATOR_TURNSTILE_KEY:'fixture',CREATOR_TURNSTILE_SECRET:crypto.randomUUID(),CREATOR_SIGNUP_LIMIT:'3'};
 await DB.prepare("INSERT INTO sites(id,slug,name) VALUES('site-default','first','First')").run();
 await DB.prepare("INSERT INTO site_domains(hostname,site_id,status,verified_at,verification_method) VALUES('platform.test','site-default','verified',CURRENT_TIMESTAMP,'fixture')").run();
 const pw=crypto.randomUUID();
 const call=(path,body,cookie='',source=origin)=>worker.fetch(new Request(origin+'/creator'+path,{method:body?'POST':'GET',headers:{Origin:source,'Content-Type':'application/json',Cookie:cookie},body:body?JSON.stringify(body):undefined}),env,{});
 const credentials=slug=>({slug,password:pw,challenge:'test'});
 const payload=slug=>({...credentials(slug),name:slug,email:slug+'@example.com'});
 const fake=t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  const challenge=init.body.get('response');
  assert.equal(init.body.get('secret'),env.CREATOR_TURNSTILE_SECRET);
  return Response.json({success:challenge!=='invalid',hostname:challenge==='foreign'?'other.test':'platform.test',action:challenge==='wrong'?'other':'creator'});
 });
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
 const routeContext=async opts=>{
  const context=await browser.newContext(opts);
  await context.route('**/*',async route=>{
   const r=route.request();
   if(r.url().startsWith('https://challenges.cloudflare.com/'))return route.fulfill({contentType:'text/javascript',body:"document.querySelector('.cf-turnstile').innerHTML='<input type=hidden name=cf-turnstile-response value=test>'"});
   assert.equal(new URL(r.url()).origin,origin,'No request to live services');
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
 const fontBytes=readFileSync('public/assets/sanci-v3/type/bricolage-latin.woff2');
 const fixtureA={slug:'qatesta',page:pa,ctx:a,weight:'300 700',style:'normal'};
 const fixtureB={slug:'qatestb',page:pb,ctx:b,weight:'400 800',style:'italic'};
 const fixtures=[fixtureA,fixtureB];
 const direct=async(ctx,path,method='GET',body)=>{
  const cookie=(await ctx.cookies()).map(c=>c.name+'='+c.value).join('; ');
  return worker.fetch(new Request(origin+path,{method,headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),env,{});
 };
 const privatePath=f=>'/creator/'+f.slug+'/media?id='+f.id;
 const publicPath=f=>'/creator/'+f.slug+'/published-media/'+f.id;
 const descriptor=async(ctx,path,expected,fixture)=>{
  const r=await direct(ctx,path);
  assert.equal(r.status,expected,await r.clone().text());
  if(expected===200)assert.deepEqual((await r.json()).data,{id:fixture.id,fontWeight:fixture.weight,fontStyle:fixture.style});
 };
 for(const f of fixtures){
  const p=f.page;f.name=f.slug+'-font.woff2';
  await p.goto(origin+'/creator/'+f.slug+'/library');
  await p.getByRole('tab',{name:/Feltöltés/u}).click();
  await p.locator('#imageInput').setInputFiles({name:f.name,mimeType:'font/woff2',buffer:fontBytes});
  const [upload]=await Promise.all([
   p.waitForResponse(r=>new URL(r.url()).pathname==='/creator/'+f.slug+'/media'&&r.request().method()==='POST'),
   p.getByRole('button',{name:'Feltöltés a médiatárba',exact:true}).click()
  ]);
  assert.equal(upload.status(),201,await upload.text());
  f.id=(await upload.json()).data.id;
  await p.getByRole('tab',{name:/Médiatár/u}).click();
  const tile=p.locator('.tile').filter({hasText:f.name});
  await tile.waitFor();
  await tile.getByText('Betűkészlet-változat',{exact:true}).click();
  await tile.getByRole('textbox',{name:f.name+' · betűvastagság-tartomány'}).fill(f.weight);
  const [patch]=await Promise.all([
   p.waitForResponse(r=>new URL(r.url()).pathname==='/creator/'+f.slug+'/media'&&r.request().method()==='PATCH'),
   tile.getByRole('button',{name:'Betűvastagság mentése'}).click()
  ]);
  assert.equal(patch.status(),200,await patch.text());
  await tile.getByText('Betűvastagság mentve.',{exact:true}).waitFor();
  await tile.getByLabel(f.name+' · betűstílus').selectOption(f.style);
  const [stylePatch]=await Promise.all([
   p.waitForResponse(r=>new URL(r.url()).pathname==='/creator/'+f.slug+'/media'&&r.request().method()==='PATCH'),
   tile.getByRole('button',{name:'Betűstílus mentése'}).click()
  ]);
  assert.equal(stylePatch.status(),200,await stylePatch.text());
  await descriptor(f.ctx,privatePath(f)+'&fontDescriptor=1',200,f);
  assert.equal((await direct(anon,publicPath(f))).status,404);
  await descriptor(anon,publicPath(f)+'?fontDescriptor=1',404,f);
 }
 assert.notEqual(fixtureA.id,fixtureB.id);
 for(const [own,other] of [[fixtureA,fixtureB],[fixtureB,fixtureA]]){
  await descriptor(other.ctx,privatePath(own)+'&fontDescriptor=1',403,own);
  await descriptor(other.ctx,privatePath(other).replace(other.id,own.id)+'&fontDescriptor=1',404,own);
  await descriptor(anon,privatePath(own)+'&fontDescriptor=1',403,own);
  for(const suffix of ['&fontDescriptor=1&fontDescriptor=1','&fontDescriptor=0','&fontDescriptor=1&bogus=1','&fontDescriptor=1&id='+own.id]){
   assert.ok((await direct(own.ctx,privatePath(own)+suffix)).status>=400,'malformed descriptor must fail closed');
  }
  assert.equal((await direct(other.ctx,privatePath(own),'PATCH',{fontWeight:'900'})).status,403);
  assert.equal((await direct(own.ctx,privatePath(own),'PATCH',{fontWeight:'700 300'})).status,400);
  await descriptor(own.ctx,privatePath(own)+'&fontDescriptor=1',200,own);
 }
 const expectFace=async(p,node,sheet,f,route)=>{
  const family='creator-font-'+f.id;
  await p.waitForFunction(({sheet,family,route,weight,style})=>{
   const css=document.querySelector(sheet)?.textContent||'';
   return css.includes(family)&&css.includes(route)&&css.includes('font-weight:'+weight)&&css.includes('font-style:'+style);
  },{sheet,family,route,weight:f.weight,style:f.style},{timeout:20000});
  assert.match(await node.evaluate(el=>getComputedStyle(el).fontFamily),new RegExp(family));
  const result=await p.evaluate(async({family,style})=>(await document.fonts.load(style+' 600 32px "'+family+'"','Font QA ABC')).map(x=>({status:x.status,weight:x.weight,style:x.style})),{family,style:f.style});
  assert.ok(result.some(x=>x.status==='loaded'&&x.weight===f.weight&&x.style===f.style),JSON.stringify(result));
 };
 const persist=async(f,publish)=>{
  const [r]=await Promise.all([f.page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/'+f.slug+'/document'),f.page.locator(publish?'#publish':'#save').click()]);
  assert.equal(r.status(),200,await r.text());
  assert.equal(r.request().postDataJSON().publish,publish);
 };
 for(const f of fixtures){
  const p=f.page;
  await p.setViewportSize({width:1366,height:900});
  await p.goto(origin+'/creator/'+f.slug+'/editor');
  const heading=p.locator('.node[data-content-type=heading]').first();await heading.waitFor();
  f.nodeId=await heading.getAttribute('data-node-id');f.pageId=await p.locator('#pageSelect').inputValue();
  await heading.click();
  if(await p.locator('#rightDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await p.locator('#openInspector').click();
  await p.locator('.inspector-tabs button').first().click();
  const field=p.locator('#inspectorBody [data-property-id="typography.fontFamily"]');
  const group=field.locator('xpath=ancestor::section[1]'),title=group.locator(':scope > .inspector-group-title');
  if(await title.getAttribute('aria-expanded')==='false')await title.click();
  await field.getByRole('button',{name:'Médiatár megnyitása'}).click();
  await field.getByRole('button',{name:f.name+' kiválasztása'}).waitFor();
  const other=fixtures.find(x=>x!==f);
  assert.equal(await field.getByRole('button',{name:other.name+' kiválasztása'}).count(),0);
  await field.getByRole('button',{name:f.name+' kiválasztása'}).click();
  await expectFace(p,heading,'#editor-media-font-faces',f,privatePath(f));
  await persist(f,false);
  await p.reload();await heading.waitFor();
  await expectFace(p,heading,'#editor-media-font-faces',f,privatePath(f));
  const preview=await f.ctx.newPage();preview.setDefaultTimeout(25000);
  await preview.goto(origin+'/creator/'+f.slug+'/preview?pageId='+f.pageId);
  const previewNode=preview.locator('.visual-editor-node[data-node-id="'+f.nodeId+'"]');
  await previewNode.waitFor();
  await expectFace(preview,previewNode,'#published-media-font-faces',f,privatePath(f));
  await preview.close();
  assert.equal((await direct(anon,publicPath(f))).status,404);
  await descriptor(anon,publicPath(f)+'?fontDescriptor=1',404,f);
 }
 await persist(fixtureA,true);
 await descriptor(anon,publicPath(fixtureA)+'?fontDescriptor=1',200,fixtureA);
 await descriptor(anon,publicPath(fixtureB)+'?fontDescriptor=1',404,fixtureB);
 await persist(fixtureB,true);
 for(const f of fixtures){
  await descriptor(anon,publicPath(f)+'?fontDescriptor=1',200,f);
  const bytes=await direct(anon,publicPath(f));assert.equal(bytes.status,200);assert.deepEqual(Buffer.from(await bytes.arrayBuffer()),fontBytes);
  for(const suffix of ['?fontDescriptor=0','?fontDescriptor=1&fontDescriptor=1','?fontDescriptor=1&bogus=1'])assert.ok((await direct(anon,publicPath(f)+suffix)).status>=400);
  const other=fixtures.find(x=>x!==f);await descriptor(anon,publicPath(f).replace(f.id,other.id)+'?fontDescriptor=1',404,other);
  for(const width of [1366,768,390]){
   await pv.setViewportSize({width,height:900});
   assert.equal((await pv.goto(origin+'/'+f.slug)).status(),200);
   const node=pv.locator('.visual-editor-node[data-node-id="'+f.nodeId+'"]');
   await node.waitFor();await expectFace(pv,node,'#published-media-font-faces',f,publicPath(f));
  }
 }
 await fixtureA.page.locator('.more-actions > summary').click();
 const [withdraw]=await Promise.all([fixtureA.page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/'+fixtureA.slug+'/document'),fixtureA.page.locator('#unpublish').click()]);
 assert.equal(withdraw.status(),200,await withdraw.text());
 await fixtureA.page.waitForFunction(()=>document.querySelector('#unpublish')?.hidden===true);
 await descriptor(anon,publicPath(fixtureA)+'?fontDescriptor=1',404,fixtureA);
 assert.equal((await direct(anon,publicPath(fixtureA))).status,404);
 await descriptor(anon,publicPath(fixtureB)+'?fontDescriptor=1',200,fixtureB);
 console.log('RES013-CREATOR-LIFECYCLE PASS two tenants, metadata, Inspector, private preview, 3 public viewports, unpublish and cross-tenant negatives');
});
