import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {chromium} from 'playwright';
import worker from '../../src/index.ts';
import {handle} from '../../src/routes/auth/creator-workspace.ts';

test('MED-10: real Creator Worker, D1/R2 and two Chromium sessions reject restricted Publish',{timeout:300000},async t=>{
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
 check('TEN-local-2','Both accounts registered by real UI in separate Chromium contexts; fixture Turnstile only in local test');
 const edit=async(p,slug,label)=>{
  await p.goto(origin+'/creator/'+slug+'/editor');
  const node=p.locator('.node[data-content-type=heading]').first();await node.waitFor();
  await node.click();
  if(await p.locator('#rightDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await p.locator('#openInspector').click();
  await p.locator('#inspectorTabContent').click();
  await p.getByRole('textbox',{name:'Szöveg tartalma',exact:true}).fill(label);
  const save=p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/'+slug+'/document');
  await p.locator('#save').click();const resp=await save;assert.equal(resp.status(),200,await resp.text());
  await p.reload();await p.locator('.node[data-content-type=heading]').first().waitFor();
  assert.match(await p.locator('.node[data-content-type=heading]').first().innerText(),new RegExp(label));
  return await p.locator('#pageSelect').inputValue();
 };
 const idA=await edit(pa,'qatesta','QA A mentett címsor');const idB=await edit(pb,'qatestb','QA B mentett címsor');
 assert.notEqual(idA,idB);check('ACC-local-save','Desktop A and emulated mobile B: own heading Save/reload confirmed, distinct page identifiers');
 const privateA=origin+'/creator/qatesta/editor?pageId='+idA,privateB=origin+'/creator/qatestb/editor?pageId='+idB;
 const foreignA=await pb.goto(privateA);assert.equal(foreignA.status(),403);
 const foreignB=await pa.goto(privateB);assert.equal(foreignB.status(),403);
 const foreignOwn=await pb.goto(origin+'/creator/qatestb/editor?pageId='+idA);assert.equal(foreignOwn.status(),404);
 assert.equal((await pv.goto(privateA)).status(),403);
 check('TEN-local-foreign','Cross-account editor URL denied in both directions, foreign ID in own scope 404, anonymous 403');
 await pa.goto(privateA);await pb.goto(privateB);
 assert.match(await pa.locator('.node[data-content-type=heading]').first().innerText(),/QA A mentett/);
 assert.match(await pb.locator('.node[data-content-type=heading]').first().innerText(),/QA B mentett/);
 assert.equal((await pv.goto(origin+'/qatesta')).status(),404);assert.equal((await pv.goto(origin+'/qatestb')).status(),404);
 const publish=async(p,slug)=>{const wait=p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/'+slug+'/document');await p.locator('#publish').click();const res=await wait;assert.equal(res.status(),200,await res.text());};
 await publish(pa,'qatesta');assert.equal((await pv.goto(origin+'/qatesta')).status(),200); await pv.locator('#content-canvas').getByText('QA A mentett címsor',{exact:true}).waitFor();
 assert.equal((await pv.goto(origin+'/qatestb')).status(),404);await publish(pb,'qatestb');assert.equal((await pv.goto(origin+'/qatestb')).status(),200);await pv.locator('#content-canvas').getByText('QA B mentett címsor',{exact:true}).waitFor();
 assert.doesNotMatch(await pv.locator('#content-canvas').innerText(),/QA A mentett/);check('PUB-local-mobile','Independent publish, anonymous mobile viewer only sees corresponding published content');
 assert.ok(await pv.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'mobile public no horizontal overflow');

 const aLogin=await routeContext({viewport:{width:1366,height:900}}),bLogin=await routeContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const pA=await aLogin.newPage(),pB=await bLogin.newPage();
 const signIn=async(p,slug)=>{p.setDefaultTimeout(15000);p.on('dialog',d=>d.accept());await p.goto(origin+'/admin/login');await p.locator('#email').fill(slug+'@example.com');await p.locator('#password').fill(pw);await p.getByRole('button',{name:'Belépés'}).click();await p.waitForURL(origin+'/creator/'+slug);};
 await signIn(pA,'qatesta');await signIn(pB,'qatestb');check('TEN-local-login','Both existing test accounts sign in through UI from fresh browser contexts');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 const image=async(p,slug,id)=>{
  await p.goto(origin+'/creator/'+slug+'/editor?pageId='+id);
  await p.locator('.node[data-content-type=heading]').first().waitFor();
  if(await p.locator('#leftDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await p.locator('#editorMenu').click();
  await p.locator('.tool-rail [data-tab="elements"]').click();
  await p.locator('#elementSearch').fill('kép');
  await p.locator('#elementList [data-palette-add-type="image"]').first().click();
  const node=p.locator('.node[data-content-type=image]').first();await node.waitFor();
  if(await p.locator('#rightDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await p.locator('#openInspector').click();
  await p.locator('#inspectorTabContent').click();
  const upload=p.locator('[data-content-key=assetId],.legacy-media-inspector').getByLabel('Feltöltés a saját médiatárba').first();
  const [stored]=await Promise.all([p.waitForResponse(r=>r.url().includes('/'+slug+'/media?name=')),upload.setInputFiles({name:slug+'-qa.png',mimeType:'image/png',buffer:png})]);
  assert.equal(stored.status(),201,await stored.text());const {data:asset}=await stored.json();
  const authoredAlt=`QA ${slug} saját képleírás`,authoredCaption=`QA ${slug} saját képaláírás`;
  await p.locator('[data-content-key="alt"] input,[data-content-key="alt"] textarea,.legacy-media-inspector [data-inspector-key="props.alt"] input').first().fill(authoredAlt);
  await p.locator('[data-content-key="caption"] input,[data-content-key="caption"] textarea,.legacy-media-inspector [data-inspector-key="props.caption"] input,.legacy-media-inspector [data-inspector-key="props.caption"] textarea').first().fill(authoredCaption);
  const wait=p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/'+slug+'/document');await p.locator('#save').click();const saved=await wait;assert.equal(saved.status(),200,await saved.text());await p.reload();
  const savedImage=p.locator('.node[data-content-type=image]').first();await savedImage.waitFor();
  assert.match(await savedImage.locator('img').getAttribute('src'),new RegExp(asset.id));
  const dock=p.locator('#rightDock');if(!await dock.evaluate(el=>el.classList.contains('closed')))await dock.locator('[data-collapse="right"]').click();
  await savedImage.click();
  if(await dock.evaluate(el=>el.classList.contains('closed')))await p.locator('#openInspector').click();
  await p.locator('#inspectorTabContent').click();
  assert.equal(await p.locator('[data-content-key="alt"] input,[data-content-key="alt"] textarea,.legacy-media-inspector [data-inspector-key="props.alt"] input').first().inputValue(),authoredAlt,slug+' saved image alt survives fresh Editor reload');
  assert.equal(await p.locator('[data-content-key="caption"] input,[data-content-key="caption"] textarea,.legacy-media-inspector [data-inspector-key="props.caption"] input,.legacy-media-inspector [data-inspector-key="props.caption"] textarea').first().inputValue(),authoredCaption,slug+' saved image caption survives fresh Editor reload');
  return asset.id;
 };
 const assetA=await image(pA,'qatesta',idA),assetB=await image(pB,'qatestb',idB);assert.notEqual(assetA,assetB);
 check('MED-local-own','Desktop and emulated mobile: image inserted, uploaded to own R2, saved/reloaded fresh UI');
 assert.equal((await pA.goto(origin+'/creator/qatestb/media?id='+assetB)).status(),403);
 assert.equal((await pB.goto(origin+'/creator/qatesta/media?id='+assetA)).status(),403);
 assert.equal((await pB.goto(origin+'/creator/qatestb/media?id='+assetA)).status(),404);
 assert.equal((await pv.goto(origin+'/creator/qatesta/published-media/'+assetA)).status(),404);
 assert.equal((await pv.goto(origin+'/creator/qatestb/published-media/'+assetB)).status(),404);
 check('MED-local-private','Both cross-account private assets and anonymously requested unpublished media rejected');
 await pA.goto(privateA);await pB.goto(privateB);await pv.goto(origin+'/qatestb');


 // The real Library UI uses the common metadata contract. A's licensed image
 // is explicitly expired, independent B remains unaffected.
 await pA.goto(origin+'/creator/qatesta/library');
 await pA.getByText('Forrás, licenc és felhasználási jogok',{exact:true}).click();
 await pA.getByLabel('qatesta-qa.png · Felhasználási jog lejárata').fill('2000-01-01');
 await pA.getByRole('button',{name:'Felhasználási jog lejárata mentése'}).click();
 await pA.getByText('Felhasználási jog lejárata mentve.',{exact:true}).waitFor();
 assert.match(await pA.locator('.media-metadata-warnings').textContent(),/új publikálás tiltva/);
 const cookieA=(await aLogin.cookies()).find(c=>c.name==='__Host-creator');const cookieB=(await bLogin.cookies()).find(c=>c.name==='__Host-creator');
 const ckA=cookieA.name+'='+cookieA.value,ckB=cookieB.name+'='+cookieB.value;
 const direct=(path,method='GET',cookie=ckA,body)=>worker.fetch(new Request(origin+path,{method,headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}),env,{});
 const siteId=(await DB.prepare("SELECT id FROM sites WHERE slug='qatesta'").first()).id;
 const ownerUser=(await DB.prepare('SELECT user_id FROM site_memberships WHERE site_id=?').bind(siteId).first()).user_id;
 const ownAsset='/creator/qatesta/media?id='+assetA;
 const foreign='/creator/qatestb/media?id='+assetB;
 const rightsRow=()=>DB.prepare('SELECT rights_holder,license,source_url,rights_expires_on,rights_consent_status FROM media WHERE id=? AND site_id=?').bind(assetA,siteId).first();
 const bSite=(await DB.prepare("SELECT id FROM sites WHERE slug='qatestb'").first()).id;
 const bRights=()=>DB.prepare('SELECT rights_holder,license,source_url,rights_expires_on,rights_consent_status FROM media WHERE id=? AND site_id=?').bind(assetB,bSite).first();
 const privateRights={sourceUrl:'https://rights-source-private.invalid/qa-med12',license:'QA-PRIVATE-LICENSE-MED12',rightsHolder:'QA-PRIVATE-HOLDER-MED12'};
 const patches={...privateRights,rightsConsentStatus:'granted'};
 for(const [field,value] of Object.entries(patches))assert.equal((await direct(ownAsset,'PATCH',ckA,{[field]:value})).status,200,field);
 const bBefore=await bRights();
 assert.equal((await direct(foreign,'PATCH',ckA,{rightsConsentStatus:'revoked'})).status,403);
 assert.equal((await direct('/creator/qatesta/media?id='+assetB,'PATCH',ckA,{rightsConsentStatus:'revoked'})).status,404);
 assert.equal((await direct(ownAsset,'PATCH',ckB,{rightsConsentStatus:'revoked'})).status,403);
 assert.equal((await direct(ownAsset,'PATCH',ckA,{rightsConsentStatus:'not-a-status'})).status,400);
 assert.equal((await direct(ownAsset,'PATCH',ckA,{rightsExpiresOn:'2026-02-31'})).status,400);
 assert.deepEqual(await bRights(),bBefore);
 const before=await rightsRow();
 await DB.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id=?").bind(siteId,ownerUser).run();
 assert.equal((await direct(ownAsset,'PATCH',ckA,{rightsConsentStatus:'revoked'})).status,403);
 assert.deepEqual(await rightsRow(),before);
 await DB.prepare("UPDATE site_memberships SET role='admin' WHERE site_id=? AND user_id=?").bind(siteId,ownerUser).run();
 check('MED-10-own-metadata','Own scoped Library UI and individual PATCH fields pass, invalid and foreign rights edits blocked; viewer cannot mutate');
 const snapshot=()=>DB.prepare('SELECT content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id=? AND site_id=?').bind(idA,siteId).first();
 const failPublish=async(label)=>{
  await pA.goto(privateA);await pA.locator('.node[data-content-type=image]').waitFor();
  const baseline=await snapshot();
  const rp=pA.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/qatesta/document');
  await pA.locator('#publish').click();
  const response=await rp;assert.equal(response.status(),409);assert.equal((await response.json()).error.code,'MEDIA_RIGHTS_RESTRICTED');
  assert.deepEqual(await snapshot(),baseline,'failed Publish leaves draft and live snapshot unchanged');
  check(label,'actual Creator Editor Publish returned 409, unchanged snapshot');
 };
 await failPublish('MED-10-expired');
 assert.equal((await direct('/creator/qatesta/published-media/'+assetA,'GET','')).status,404);
 assert.equal((await direct(ownAsset,'PATCH',ckA,{rightsExpiresOn:'2999-01-01'})).status,200);
 assert.equal((await direct(ownAsset,'PATCH',ckA,{rightsConsentStatus:'revoked'})).status,200);
 await failPublish('MED-10-revoked');
 // B can publish its own unrestricted media; A's revoked state does not affect it.
 await pB.goto(privateB);await pB.locator('.node[data-content-type=image]').waitFor();await publish(pB,'qatestb');
 assert.equal((await direct('/creator/qatestb/published-media/'+assetB,'GET','')).status,200);
 // Reinstatement permits A to publish; revocation afterwards must not
 // automatically unpublish its already-live image or page.
 assert.equal((await direct(ownAsset,'PATCH',ckA,{rightsConsentStatus:'granted'})).status,200);
 await pA.goto(privateA);await pA.locator('.node[data-content-type=image]').waitFor();await publish(pA,'qatesta');
 assert.equal((await direct('/creator/qatesta/published-media/'+assetA,'GET','')).status,200);
 const publicAStatus=await pv.goto(origin+'/qatesta');assert.equal(publicAStatus.status(),200,'published image metadata is read from the anonymous public renderer');
 const publicA=pv.locator('#content-canvas'),publicAImage=publicA.locator('img').first();
 assert.equal(await publicAImage.getAttribute('alt'),'QA qatesta saját képleírás','the authored alt is public after explicit Publish');
 assert.equal(await publicA.locator('figure figcaption').first().textContent(),'QA qatesta saját képaláírás','the authored caption is public after explicit Publish');
 const publicAMarkup=await pv.locator('html').innerHTML();
 for(const value of Object.values(privateRights))assert.equal(publicAMarkup.includes(value),false,'private media rights metadata is not serialized into the public document: '+value);
 check('MED-12-public-metadata','Own synthetic asset alt and caption survive Save/reload and explicit Publish; private rights fields stay out of public markup');
 const published=await snapshot();
 assert.equal((await direct(ownAsset,'PATCH',ckA,{rightsConsentStatus:'revoked'})).status,200);
 assert.deepEqual(await snapshot(),published);
 assert.equal((await direct('/creator/qatesta/published-media/'+assetA,'GET','')).status,200);
 // A fully synchronized live draft has no new publication to issue. Make
 // a real new draft revision while rights are revoked, then explicitly retry.
 await pA.goto(privateA);const heading=pA.locator('.node[data-content-type=heading]').first();await heading.waitFor();await heading.click();
 if(await pA.locator('#rightDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await pA.locator('#openInspector').click();
 await pA.locator('#inspectorTabContent').click();await pA.getByRole('textbox',{name:'Szöveg tartalma',exact:true}).fill('QA revoked rights draft text');
 const savedAfterRevocation=pA.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/qatesta/document');
 await pA.locator('#save').click();assert.equal((await savedAfterRevocation).status(),200);
 const newDraft=await snapshot();assert.notEqual(newDraft.content_json,published.content_json);assert.equal(newDraft.published_content_json,published.published_content_json);assert.equal(newDraft.published_revision_id,published.published_revision_id);
 await failPublish('MED-10-republish-restricted');
 check('MED-10-existing-public','Independent B Publish and A reinstatement PASS; later revocation keeps old snapshot and public image intact');
});
