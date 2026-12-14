import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {chromium} from 'playwright';
import worker from '../../src/index.ts';
import {handle} from '../../src/routes/auth/creator-workspace.ts';
import {validateDocument} from '../../public/editor-v2/core/schema.js';

test('registration, isolation, revocation and rollback on local D1 and Chromium',{timeout:150000},async t=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'',d1Databases:{DB:'signup-local'}}));
 t.after(()=>mf.dispose());
 const DB=await mf.getD1Database('DB');
 const schema=JSON.parse(readFileSync('docs/evidence/d1-ledger-postflight-2026-11-21.json')).result[0].results;
 for(const kind of ['table','index','trigger','view'])for(const row of schema.filter(x=>x.type===kind&&!x.name.startsWith('_cf_')))await DB.prepare(row.sql).run();
 const origin='https://platform.test';
 const env={DB,SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',
 SITE_HOST_BINDINGS:JSON.stringify({'platform.test':'site-default'}),CREATOR_SIGNUP_ORIGIN:origin,
 CREATOR_TURNSTILE_KEY:'fixture',CREATOR_TURNSTILE_SECRET:crypto.randomUUID(),CREATOR_SIGNUP_LIMIT:'3'};
 await DB.prepare("INSERT INTO sites(id,slug,name) VALUES('site-default','first','First')").run();
 await DB.prepare("INSERT INTO site_domains(hostname,site_id,status,verified_at,verification_method) VALUES('platform.test','site-default','verified',CURRENT_TIMESTAMP,'fixture')").run();
 const pw=crypto.randomUUID();
 const call=(path,body,cookie='',source=origin)=>worker.fetch(new Request(origin+'/creator'+path,{method:body?'POST':'GET',headers:{Origin:source,'Content-Type':'application/json',Cookie:cookie},body:body?JSON.stringify(body):undefined}),env,{});
 const payload=slug=>({slug,password:pw,name:slug,challenge:'test'});
 const fake=t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  const challenge=init.body.get('response');
  assert.equal(init.body.get('secret'),env.CREATOR_TURNSTILE_SECRET);
  return Response.json({success:challenge!=='invalid',hostname:challenge==='foreign'?'other.test':'platform.test',action:challenge==='wrong'?'other':'creator'});
 });
 for(const bad of ['admin','API','a/b','a--b','first.','a%20b','-test'])assert.equal(handle(bad),'');
 for(const challenge of ['invalid','foreign','wrong'])assert.equal((await call('/register',{...payload('demo'),challenge})).status,403);
 assert.equal((await worker.fetch(new Request('https://other.test/creator'),env,{})).status,421);
 assert.equal((await worker.fetch(new Request(origin+'/creator'),{...env,CREATOR_TURNSTILE_SECRET:undefined},{})).status,404);
 assert.equal((await call('/register',payload('first'))).status,409);
 assert.equal((await call('/register',payload('demo'),'','https://foreign.test')).status,403);
 assert.equal((await call('/register',{...payload('demo'),siteId:'site-default'})).status,403);
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}});
 page.setDefaultTimeout(5000);
 await page.route('**/*',async route=>{
  const r=route.request();
  if(r.url().startsWith('https://challenges.cloudflare.com/'))return route.fulfill({contentType:'text/javascript',body:"document.querySelector('.cf-turnstile').innerHTML='<input type=hidden name=cf-turnstile-response value=test>'"});
  assert.equal(new URL(r.url()).origin,origin);
  const res=await worker.fetch(new Request(r.url(),{method:r.method(),headers:await r.allHeaders(),body:r.postData()}),env,{});
  await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
 });
 await page.goto(origin+'/creator');
 await page.locator('[name=slug]').fill('Alpha');
 await page.locator('[name=name]').fill('Alpha Studio');
 await page.locator('[name=password]').fill(pw);
 await page.getByRole('button').click();
 await page.getByRole('heading',{name:'Alpha Studio'}).waitFor();
 assert.equal(page.url(),origin+'/creator/alpha');
 assert.match(await page.locator('section').textContent(),/Piszkozatok száma: 1/);
 assert.equal((await call('/register',payload('alpha'))).status,409);
 const cookie=(await page.context().cookies())[0];
 assert.ok(cookie.httpOnly&&cookie.secure&&cookie.sameSite==='Strict');
 const token=cookie.name+'='+cookie.value;
 const results=await Promise.all(['Bravo','bravo'].map(slug=>call('/register',payload(slug))));
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 assert.match((await results.find(r=>r.status===409).json()).alternative,/^bravo-/);
 const second=await call('/login',payload('bravo'));
 assert.equal(second.status,200);
 const other=second.headers.get('set-cookie').split(';')[0];
 assert.equal((await call('/bravo',null,other)).status,200);
 assert.equal((await call('/bravo',null,token)).status,403);
 assert.equal((await call('/alpha',null,other)).status,403);
 assert.equal((await call('/login',{...payload('bravo'),password:crypto.randomUUID()})).status,403);
 const rows=(await DB.prepare('SELECT * FROM pages').all()).results;
 assert.equal(rows.length,2);
 assert.notEqual(rows[0].site_id,rows[1].site_id);
 for(const row of rows){
  const doc=JSON.parse(row.content_json);
  assert.equal(doc.siteId,row.site_id);assert.equal(row.is_published,0);assert.equal(row.published_content_json,null);
  assert.deepEqual(validateDocument(doc),[]);
  const heading=Object.values(doc.pages[row.id].nodes).find(n=>n.type==='heading');
  assert.equal(heading.props.text,(await DB.prepare('SELECT name FROM sites WHERE id=?').bind(row.site_id).first()).name);
 }
 await DB.prepare("CREATE TRIGGER stop_registration BEFORE INSERT ON editor_revisions BEGIN SELECT RAISE(ABORT,'rollback'); END").run();
 assert.equal((await call('/register',payload('charlie'))).status,503);
 for(const table of ['users','site_memberships','site_scoped_settings','pages','editor_revisions'])
  assert.equal((await DB.prepare('SELECT count(*) n FROM '+table).first()).n,2);
 assert.equal((await DB.prepare('SELECT count(*) n FROM sites').first()).n,3);
 env.CREATOR_SIGNUP_LIMIT='2';
 assert.equal((await call('/register',payload('charlie'))).status,409);
 await DB.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id=(SELECT id FROM sites WHERE slug='bravo')").run();
 assert.equal((await call('/bravo',null,other)).status,403);
 await page.getByRole('button',{name:'Kijelentkezés'}).click();
 await page.waitForURL(origin+'/creator');
 assert.equal((await call('/alpha',null,token)).status,403);
 await page.locator('#mode').selectOption('login');
 await page.locator('[name=slug]').fill('Alpha');
 await page.locator('[name=password]').fill(pw);
 await page.getByRole('button').click();
 await page.getByRole('heading',{name:'Alpha Studio'}).waitFor();
 assert.ok(fake.mock.callCount()>0);
});
