import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,mkdtempSync,rmSync} from 'node:fs';
import {createServer} from 'node:https';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {chromium} from 'playwright';
import worker from '../../src/index.ts';
import {createChatbotOverlayToken,createChatbotOverlayEvent,writeChatbotOverlaySettings,DEFAULT_CHATBOT_OVERLAY_SETTINGS} from '../../src/core/chatbot-overlay.ts';
import {savePresentation} from '../../src/core/site-presentation.ts';
import {defaultTokens} from '../../public/editor-v2/core/design-tokens.js';

test('M4 real two verified hosts inherit only published Brand Kit motion in authenticated OBS browser sources',{timeout:90000},async t=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'',d1Databases:{DB:'overlay-motion-local'},r2Buckets:['MEDIA']}));
 let browser;t.after(async()=>{if(browser)await browser.close();await mf.dispose()});
 const DB=await mf.getD1Database('DB');
 const schema=JSON.parse(readFileSync('docs/evidence/d1-ledger-postflight-2026-11-21.json')).result[0].results;
 for(const kind of ['table','index','trigger','view'])for(const row of schema.filter(x=>x.type===kind&&!x.name.startsWith('_cf_')))await DB.prepare(row.sql).run();
 // Only apply deployed overlay schema in the isolated local database.
 for(const migration of ['0044_chatbot_automation.sql','0049_chatbot_overlay_alerts.sql']){
  const src=readFileSync('scripts/pending/'+migration,'utf8').split('\n').filter(line=>!line.trimStart().startsWith('--')).join('\n');
  for(const sql of src.split(/\n(?=(?:CREATE|ALTER)\s)/).map(s=>s.trim()).filter(Boolean))await DB.prepare(sql).run();
 }
 const certDir=mkdtempSync(join(tmpdir(),'overlay-motion-'));t.after(()=>rmSync(certDir,{recursive:true,force:true}));
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',join(certDir,'key.pem'),'-out',join(certDir,'cert.pem'),'-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1'],{stdio:'ignore'});
 const hostA='127.0.0.1',hostB='localhost',sites=['site-default','site-secondary'];
 const server=createServer({key:readFileSync(join(certDir,'key.pem')),cert:readFileSync(join(certDir,'cert.pem'))},async(req,res)=>{
  try{
   const host=req.headers.host;if(![hostA+':'+server.address().port,hostB+':'+server.address().port].includes(host)){res.writeHead(421).end();return}
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   const request=new Request('https://'+host+req.url,{method:req.method,headers:{...req.headers,'CF-Connecting-IP':'203.0.113.99'},...(chunks.length?{body:Buffer.concat(chunks)}:{})});
   const path=new URL(request.url).pathname;
   const response=/^\/(chatbot-overlay\.(?:css|js)|editor-v2\/core\/site-motion-policy\.js|assets\/chatbot-overlay-labels\.js)$/.test(path)?await env.ASSETS.fetch(request):await worker.fetch(request,env,{});
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
  }catch(e){console.error(e);res.writeHead(500).end('fixture error')}
 });
 await new Promise(done=>server.listen(0,hostA,done));t.after(()=>new Promise(done=>server.close(done)));
 const origins=[hostA,hostB].map(host=>'https://'+host+':'+server.address().port);
 const env={DB,MEDIA:await mf.getR2Bucket('MEDIA'),ASSETS:{async fetch(req){
 const path=new URL(typeof req==='string'?req:req.url).pathname;
 if(!/^\/(chatbot-overlay\.(?:html|css|js)|editor-v2\/core\/site-motion-policy\.js|assets\/chatbot-overlay-labels\.js)$/.test(path)||!existsSync('public'+path))return new Response('Not found',{status:404});
 return new Response(readFileSync('public'+path),{headers:{'Content-Type':path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html'}});
 }},SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',
 SITE_HOST_BINDINGS:JSON.stringify({[hostA]:sites[0],[hostB]:sites[1]})};
 const accounts=[];
 for(const [i,site] of sites.entries()){
  const user='overlay-admin-'+i,host=[hostA,hostB][i];
  await DB.prepare('INSERT INTO sites(id,slug,name) VALUES(?,?,?)').bind(site,'overlay-'+i,'Overlay '+i).run();
  await DB.prepare("INSERT INTO site_domains(hostname,site_id,status,verified_at,verification_method) VALUES(?,?,'verified',CURRENT_TIMESTAMP,'fixture')").bind(host,site).run();
  await DB.prepare("INSERT INTO users(id,email,display_name,role) VALUES(?,?,?,'admin')").bind(user,user+'@test.invalid',user).run();
  await DB.prepare("INSERT INTO site_memberships(site_id,user_id,role,status) VALUES(?,?,'admin','active')").bind(site,user).run();
  await DB.prepare("INSERT INTO site_scoped_settings(site_id,key,value_json) VALUES(?,'site',?)").bind(site,JSON.stringify({siteName:'Overlay '+i,secretNotPublic:'PRIVATE_FIELD'})).run();
  const tokens=defaultTokens();tokens.motion.policy=i?'static':'subtle';
  assert.equal((await savePresentation(env,site,user,{expectedRevision:0,tokens,publish:true})).published.tokens.motion.policy,tokens.motion.policy);
  tokens.motion.policy='system';assert.equal((await savePresentation(env,site,user,{expectedRevision:1,tokens,publish:false})).draft.tokens.motion.policy,'system');
  const grant=await createChatbotOverlayToken(Date.now());
  await DB.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?,'main',?,1,?)").bind(site,grant.tokenHash,grant.expiresAtMs).run();
  await writeChatbotOverlaySettings(DB,site,'main',{...DEFAULT_CHATBOT_OVERLAY_SETTINGS,durationMs:3000});
  accounts.push({site,user,grant});
 }
 const emit=async(site,kind)=>{
  const e=createChatbotOverlayEvent(kind,Date.now()-50,60000);
  await DB.prepare("INSERT INTO chatbot_overlay_events(site_id,overlay_id,event_id,kind,occurred_at_ms,expires_at_ms) VALUES(?,'main',?,?,?,?)").bind(site,e.id,e.kind,e.occurredAtMs,e.expiresAtMs).run();return e;
 };
 const first=await emit(sites[0],'follow'),second=await emit(sites[1],'raid');
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:360,height:200},reducedMotion:'no-preference'});
 await ctx.addInitScript(()=>{globalThis.overlayMotion=[];const native=Element.prototype.animate;Element.prototype.animate=function(frames,options){if(this.id==='alert')globalThis.overlayMotion.push(frames);return native.call(this,frames,options)}});
 const pages=await Promise.all(accounts.map(async(a,i)=>{const p=await ctx.newPage();p.setDefaultTimeout(15000);const response=await p.goto(origins[i]+'/overlay/chatbot#'+a.grant.token);assert.equal(response.status(),200);assert.match(response.headers()['content-security-policy'],/frame-ancestors 'none'/);await p.locator('#alert').waitFor({state:'visible'});return p}));
 assert.equal(await pages[0].locator('#message').textContent(),'Új követés!');assert.equal(await pages[1].locator('#message').textContent(),'Raid érkezett!');
 assert.deepEqual(await pages[0].evaluate(()=>globalThis.overlayMotion),[[{opacity:.5,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0px)'}]]);
 assert.deepEqual(await pages[1].evaluate(()=>globalThis.overlayMotion),[]);
 assert.equal(await pages[0].locator('html').getAttribute('data-creator-motion-policy'),'subtle');assert.equal(await pages[1].locator('html').getAttribute('data-creator-motion-policy'),'static');
 // Loopback TLS reused sockets may reset before an HTTP response. Only the
 // idempotent fixture GET retries one ECONNRESET (Playwright does not retry
 // HTTP status codes); all tenant/status assertions below remain exact.
 const wrong=await ctx.request.get(origins[1]+'/api/public/chatbot-overlay',{maxRetries:1,headers:{Authorization:'Bearer '+accounts[0].grant.token}});assert.equal(wrong.status(),404);
 const own=await ctx.request.get(origins[0]+'/api/public/chatbot-overlay',{maxRetries:1,headers:{Authorization:'Bearer '+accounts[0].grant.token}});const data=await own.json();assert.equal(data.motionPolicy,'subtle');assert.deepEqual(data.events,[first]);assert.doesNotMatch(JSON.stringify(data),/PRIVATE_FIELD|site-default|site-secondary|cbov1_/);assert.notEqual(first.id,second.id);
 const tokens=defaultTokens();tokens.motion.policy='system';await savePresentation(env,sites[1],accounts[1].user,{expectedRevision:2,tokens,publish:true});
 await emit(sites[1],'sub');await pages[1].waitForFunction(()=>document.querySelector('#message')?.textContent==='Feliratkozás!');
 assert.deepEqual(await pages[1].evaluate(()=>globalThis.overlayMotion),[[{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'translateY(0px)'}]]);
 assert.equal(await pages[0].locator('html').getAttribute('data-creator-motion-policy'),'subtle');
 tokens.motion.policy='adaptive';await savePresentation(env,sites[1],accounts[1].user,{expectedRevision:3,tokens,publish:true});
 await pages[1].evaluate(()=>Object.defineProperty(navigator,'hardwareConcurrency',{value:2,configurable:true}));
 await emit(sites[1],'follow');await pages[1].waitForFunction(()=>document.querySelector('#message')?.textContent==='Új követés!');
 assert.equal(await pages[1].locator('html').getAttribute('data-creator-motion-policy'),'static');
 assert.equal((await pages[1].evaluate(()=>globalThis.overlayMotion)).length,1);
 const adaptive=await ctx.request.get(origins[1]+'/api/public/chatbot-overlay',{maxRetries:1,headers:{Authorization:'Bearer '+accounts[1].grant.token}});
 assert.equal((await adaptive.json()).motionPolicy,'adaptive','local resolver never changes server policy');
 await pages[1].evaluate(()=>Object.defineProperty(navigator,'hardwareConcurrency',{value:8,configurable:true}));
 await emit(sites[1],'reward');await pages[1].waitForFunction(()=>document.querySelector('#message')?.textContent==='Jutalom beváltva!');
 assert.equal(await pages[1].locator('html').getAttribute('data-creator-motion-policy'),'system');
 assert.equal((await pages[1].evaluate(()=>globalThis.overlayMotion)).length,2);
 await pages[0].emulateMedia({reducedMotion:'reduce'});await emit(sites[0],'reward');await pages[0].waitForFunction(()=>document.querySelector('#message')?.textContent==='Jutalom beváltva!');
 assert.equal((await pages[0].evaluate(()=>globalThis.overlayMotion)).length,1);
 await DB.prepare("UPDATE chatbot_overlay_tokens SET revoked_at_ms=? WHERE site_id=? AND overlay_id='main'").bind(Date.now(),sites[1]).run();
 await pages[1].locator('#alert').waitFor({state:'hidden'});const revoked=await ctx.request.get(origins[1]+'/api/public/chatbot-overlay',{maxRetries:1,headers:{Authorization:'Bearer '+accounts[1].grant.token}});assert.equal(revoked.status(),404);
});
