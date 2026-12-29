import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../src/index.ts';
import {generateTenantSessionToken,hashTenantSessionToken,hashSessionToken} from '../src/core/auth/session.ts';
import {tenantAdministrationAllowed} from '../src/core/tenant-admin-boundary.ts';
import {tenantTwitchOAuthScopesAllowed} from '../src/core/twitch-tenant-oauth-policy.ts';
import {encryptTwitchToken} from '../src/core/twitch-crypto.ts';

const first='https://sanci9517-streamer-brand.sandor-bogadi95.workers.dev',a='https://a.example.test',b='https://b.example.test';
const file=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

async function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`
 CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT,token_hash TEXT,expires_at TEXT);
 CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
 CREATE TABLE site_settings(key TEXT PRIMARY KEY,value_json TEXT,updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE schedule_items(id TEXT PRIMARY KEY,site_id TEXT,title TEXT,platform TEXT,starts_at TEXT,ends_at TEXT,status TEXT,url TEXT,notes TEXT,updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE media(id TEXT PRIMARY KEY,site_id TEXT,archived_at TEXT,mime_type TEXT);
 CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT,published_slug TEXT,is_published INTEGER,archived_at TEXT,published_content_json TEXT);
 CREATE TABLE site_navigation(site_id TEXT PRIMARY KEY,published_json TEXT);
 CREATE TABLE page_slug_redirects(site_id TEXT,from_slug TEXT,page_id TEXT);
 INSERT INTO sites VALUES ('site-default','Sanci9517','active'),('site-a','Creator <A>','active'),('site-b','Creator B','active');
 INSERT INTO site_domains VALUES ('a.example.test','site-a','verified','2026-10-17'),('b.example.test','site-b','verified','2026-10-17'),('a2.example.test','site-a','verified','2026-10-17'),('pending.example.test','site-a','pending',NULL);
 INSERT INTO users VALUES ('first','first@test','First','admin',1),('alice','alice@test','Alice','viewer',1),('bob','bob@test','Bob','admin',1),('reader','reader@test','Reader','admin',1),('editor','editor@test','Editor','viewer',1);
 `);
 db.exec(file('scripts/pending/0026_site_memberships.sql'));db.exec(file('scripts/pending/0027_site_scoped_settings.sql'));
 db.exec(`DELETE FROM site_memberships WHERE user_id!='first';
 INSERT INTO site_memberships(site_id,user_id,role) VALUES ('site-a','alice','admin'),('site-b','bob','admin'),('site-a','reader','viewer'),('site-a','editor','editor');
 INSERT INTO site_scoped_settings(site_id,key,value_json) VALUES ('site-default','site','{"siteName":"First secret","tagline":"first tagline"}'),('site-a','site','{"siteName":"Alice-only","tagline":"A"}'),('site-b','site','{"siteName":"Bob-only","tagline":"B"}');
 INSERT INTO schedule_items(id,site_id,title,platform,starts_at,status,notes) VALUES ('first-row','site-default','First stream','Twitch','2027-01-01','scheduled','first notes'),('a-row','site-a','Alice stream','Twitch','2027-01-01','scheduled','A notes'),('b-row','site-b','Bob stream','Twitch','2027-01-01','scheduled','B notes');
 INSERT INTO schedule_items(id,site_id,title,platform,starts_at,status,notes) VALUES ('7d969288-284e-4491-aa3c-49767a75da8d','site-default','Default artwork target','Twitch','2027-01-02','scheduled','');
 INSERT INTO media VALUES ('2c969288-284e-4491-aa3c-49767a75da8d','site-b',NULL,'image/png');
 INSERT INTO media VALUES ('6c969288-284e-4491-aa3c-49767a75da8d','site-default',NULL,'image/png');
 INSERT INTO schedule_items(id,site_id,title,platform,starts_at,status,notes) VALUES ('1d084f6e-12f2-45f7-9154-007bdb0b1833','site-a','A cover','Twitch','2027-01-02','scheduled','');
 INSERT INTO site_navigation VALUES ('site-a','{"schemaVersion":1,"items":[{"id":"one","type":"page","pageId":"a-absent","label":"A missing"}]}'),('site-b','{"schemaVersion":1,"items":[{"id":"two","type":"page","pageId":"b-absent","label":"B private report"}]}');`);
 const tokens={first:'legacy-first'};
 for(const [who,site,origin] of [['first','site-default',first],['alice','site-a',a],['bob','site-b',b],['reader','site-a',a],['editor','site-a',a]]){
  const token=who==='first'?tokens.first:generateTenantSessionToken();tokens[who]=token;
  const hash=who==='first'?await hashSessionToken(token):await hashTenantSessionToken(token,site,new Request(origin));
  db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(who,who,hash,'2999-01-01');
 }
 let assetCalls=[];
 const env={SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'a.example.test':'site-a','a2.example.test':'site-a','b.example.test':'site-b','pending.example.test':'site-a'}),
 DB:{beforeBatch:null,prepare(sql){const stmt=db.prepare(sql);let params=[];return {bind(...args){params=args;return this;},async first(){return stmt.get(...params)??null;},async all(){return {results:stmt.all(...params)};},async run(){if(sql.startsWith("INSERT INTO site_twitch_connections")&&env.DB.beforeConnectionWrite){const hook=env.DB.beforeConnectionWrite;env.DB.beforeConnectionWrite=null;hook();}return this._run();},_run(){return {meta:{changes:Number(stmt.run(...params).changes)}};}};},async batch(stmts){if(this.beforeBatch){const hook=this.beforeBatch;this.beforeBatch=null;hook();}db.exec('BEGIN');try{const results=stmts.map(s=>s._run());db.exec('COMMIT');return results;}catch(e){db.exec('ROLLBACK');throw e;}}},
 ASSETS:{async fetch(req){assetCalls.push(req);const path=new URL(req.url).pathname;assert.ok(['/admin-tenant-home.html','/admin-login.html','/admin-tenant-chatbot.html','/admin-tenant-twitch.html','/admin-chatbot.css','/admin-chatbot-simulator.js','/admin-managed-bot-registration.js','/admin-chatbot-health.js','/admin-chatbot-import.js','/assets/admin-chatbot-timer-preview.js','/admin-chatbot-presets.js','/admin-chatbot-arguments.js','/admin-chatbot-community.js','/assets/admin-chatbot-moderation-preview.js','/assets/admin-chatbot-command-flow.js','/assets/admin-chatbot-public-catalogue.js','/assets/admin-chatbot-named-counters.js','/assets/admin-chatbot-named-counters.css'].includes(path));return new Response(file('public'+path),{headers:{'Content-Type':'text/html','ETag':'"shared"','Cache-Control':'public,max-age=600'}});}}};
 const fetch=(host,path,who='',method='GET',body,headers={})=>worker.fetch(new Request(host+path,{method,headers:{...(who?{Cookie:'sanci9517_session='+tokens[who]}:{}),...(method==='GET'?{}:{Origin:host,'Content-Type':'application/json','Sec-Fetch-Site':'same-origin'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})}),env,{});
 return {env,db,fetch,assetCalls,tokens};
}
const data=async res=>{assert.equal(res.status,200,await res.clone().text());return (await res.json()).data;};
test('secondary site admin stage is exact opt-in, not blanket route authorization',async t=>{
 const f=await fixture(t);const {fetch,env}=f;
 env.SITE_TENANT_ADMIN_ENABLED='disabled';assert.equal((await fetch(a,'/admin','alice')).status,403);
 env.SITE_TENANT_ADMIN_ENABLED='enabled';env.SITE_SCOPED_SETTINGS_ENABLED='disabled';assert.equal((await fetch(a,'/admin','alice')).status,403);
 env.SITE_SCOPED_SETTINGS_ENABLED='enabled';
 for(const route of ['/api/integrations','/api/integrations/twitch/connect','/api/auth/bootstrap','/api/admin/editor','/api/admin/media','/admin/editor','/admin/chatbot','/api/admin/forms','/api/public/pages?preview=1','/admin-tenant-home.html']){
  assert.equal((await fetch(a,route,'alice')).status,403,route);
 }
 for(const alias of ['/admin-tenant-home','/admin-tenant-home/','/admin-tenant-home.html','/admin-tenant-home.html/','/admin-tenant%2Dhome']){
  assert.equal((await fetch(first,alias,'first')).status,410);
  assert.equal((await fetch(first,alias)).status,410);
 }
 assert.equal((await fetch('https://pending.example.test','/admin','alice')).status,421);
 assert.equal((await fetch('https://unknown.example.test','/admin','alice')).status,421);
 assert.equal((await fetch(a,'/api/admin/settings','alice','POST',{})).status,403);
 assert.equal(tenantAdministrationAllowed(env,'site-a','/api/admin/NEW','GET'),false);
});
test('tenant landing and role are origin-bound; copy even to a same-site alias fails closed',async t=>{
 const {fetch,assetCalls}=await fixture(t);
 assert.equal((await fetch(a,'/admin')).status,302);
 const login=await fetch(a,'/admin/login');assert.equal(login.status,200);assert.doesNotMatch(await login.text(),/Sanci9517/);
 const response=await fetch(a,'/admin','alice','GET',undefined,{'If-None-Match':'"shared"','Range':'bytes=1-7','X-Site-ID':'site-b'});
 assert.equal(response.status,200);assert.equal(response.headers.get('Cache-Control'),'private, no-store');assert.equal(response.headers.get('ETag'),null);
 const html=await response.text();assert.match(html,/Creator &lt;A&gt;/);assert.match(html,/data-site-role="admin"/);assert.doesNotMatch(html,/Sanci9517|Bob-only|__TENANT_/);
 assert.equal(assetCalls.at(-1).headers.get('Cookie'),null);assert.equal(assetCalls.at(-1).headers.get('Range'),null);
 for(const [origin,who] of [[a,'bob'],[b,'alice'],[a,'first'],['https://a2.example.test','alice']]){
  assert.equal((await fetch(origin,'/api/admin/settings',who)).status,401);
 }
 const viewer=await fetch(a,'/admin','reader');assert.match(await viewer.text(),/data-site-role="viewer"/);
 assert.equal((await fetch(a,'/api/admin/settings','reader')).status,403);
 assert.equal((await fetch(a,'/api/admin/schedule','reader')).status,403);
 assert.equal((await fetch(a,'/api/admin/settings','editor')).status,403);
 assert.equal((await data(await fetch(a,'/api/auth/session','alice'))).user.role,'admin');
 assert.equal((await data(await fetch(a,'/api/auth/session','reader'))).user.role,'viewer');
 assert.equal((await data(await fetch(first,'/api/admin/settings','first'))).siteName,'First secret');
});
test('site settings, schedule CRUD, artwork and report are independently scoped, including spoofed IDs',async t=>{
 const {fetch,db,env}=await fixture(t);
 assert.equal((await data(await fetch(a,'/api/admin/settings?siteId=site-b','alice'))).siteName,'Alice-only');
 assert.equal((await data(await fetch(b,'/api/admin/settings','bob'))).siteName,'Bob-only');
 const payload={siteName:'Alice updated',tagline:'new',siteId:'site-b'};
 assert.equal((await fetch(a,'/api/admin/settings','alice','PUT',payload,{Origin:b})).status,403);
 assert.equal((await fetch(a,'/api/admin/settings','alice','PUT',payload,{'Sec-Fetch-Site':'same-site'})).status,403);
 assert.equal((await data(await fetch(a,'/api/admin/settings','alice','PUT',payload))).siteName,'Alice updated');
 assert.equal((await data(await fetch(b,'/api/admin/settings','bob'))).siteName,'Bob-only');
 env.DB.beforeBatch=()=>db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
 assert.equal((await fetch(a,'/api/admin/settings','alice','PUT',{siteName:'must not write'})).status,403,'revoked membership is denied after the write fence recheck');
 db.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-a' AND user_id='alice'");
 assert.equal((await data(await fetch(a,'/api/admin/settings','alice'))).siteName,'Alice updated');
 const s=await data(await fetch(a,'/api/admin/schedule','editor'));assert.deepEqual(s.map(x=>x.title),['Alice stream','A cover']);
 const event={title:'New A',platform:'Twitch',startsAt:'2027-01-03T19:00:00Z',status:'scheduled',siteId:'site-b'};
 env.DB.beforeBatch=()=>db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='editor'");
 assert.equal((await fetch(a,'/api/admin/schedule','editor','POST',event)).status,409);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM schedule_items WHERE title='New A'").get().n,0);
 db.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-a' AND user_id='editor'");
 const firstEvent={title:'Default race',platform:'Twitch',startsAt:'2027-01-04T19:00:00Z',status:'scheduled'};
 env.DB.beforeBatch=()=>db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default' AND user_id='first'");
 assert.equal((await fetch(first,'/api/admin/schedule','first','POST',firstEvent)).status,409,'default-site revocation is rechecked in the write');
 assert.equal(db.prepare("SELECT COUNT(*) n FROM schedule_items WHERE title='Default race'").get().n,0);
 db.exec("UPDATE site_memberships SET status='active',role='admin' WHERE site_id='site-default' AND user_id='first'");
 env.DB.beforeBatch=()=>db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-default' AND user_id='first'");
 assert.equal((await fetch(first,'/api/admin/schedule','first','POST',firstEvent)).status,409,'default-site role is rechecked in the write');
 assert.equal(db.prepare("SELECT COUNT(*) n FROM schedule_items WHERE title='Default race'").get().n,0);
 db.exec("UPDATE site_memberships SET status='active',role='admin' WHERE site_id='site-default' AND user_id='first'");
 env.DB.beforeBatch=()=>db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default' AND user_id='first'");
 assert.equal((await fetch(first,'/api/admin/schedule/media','first','PUT',{itemId:'7d969288-284e-4491-aa3c-49767a75da8d',assetId:'6c969288-284e-4491-aa3c-49767a75da8d'})).status,409,'default-site artwork membership is rechecked in the write');
 assert.equal(db.prepare("SELECT COUNT(*) n FROM audit_log WHERE action='schedule.artwork.update' AND entity_id='7d969288-284e-4491-aa3c-49767a75da8d'").get().n,0);
 db.exec("UPDATE site_memberships SET status='active',role='admin' WHERE site_id='site-default' AND user_id='first'");
 const row=await data(await fetch(a,'/api/admin/schedule','editor','POST',event));
 assert.equal(db.prepare('SELECT site_id FROM schedule_items WHERE id=?').get(row.id).site_id,'site-a');
 assert.equal((await fetch(a,'/api/admin/schedule','editor','PUT',{...event,id:'b-row'})).status,404);
 assert.equal((await fetch(a,'/api/admin/schedule','editor','DELETE',{id:'b-row'})).status,404);
 assert.equal((await data(await fetch(a,'/api/admin/schedule','editor','PUT',{...event,id:row.id,title:'Edit A'}))).title,'Edit A');
 assert.equal((await data(await fetch(a,'/api/admin/schedule','editor','DELETE',{id:row.id}))).deleted,true);
 assert.deepEqual((await data(await fetch(b,'/api/admin/schedule','bob'))).map(x=>x.title),['Bob stream']);
 assert.equal((await fetch(a,'/api/admin/schedule/media','editor','PUT',{itemId:'1d084f6e-12f2-45f7-9154-007bdb0b1833',assetId:'2c969288-284e-4491-aa3c-49767a75da8d'})).status,409);
 const report=JSON.stringify(await data(await fetch(a,'/api/admin/link-report','editor')));assert.match(report,/A missing/);assert.doesNotMatch(report,/B private report|b-absent/);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM audit_log WHERE entity_id='b-row'").get().n,0);
});

test("managed chatbot is an exact independently staged tenant surface, auth and origin bound",async t=>{
 const {fetch,env,db}=await fixture(t);
 env.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY="enabled";
 for(const suffix of ["/admin/chatbot","/api/admin/chatbot/status","/api/admin/chatbot/managed-registration"]){
  assert.equal((await fetch(a,suffix,"bob")).status,[ "/admin/chatbot"].includes(suffix)?302:401);
  assert.equal((await fetch(a,suffix,"reader")).status,403);
  assert.equal((await fetch(a,suffix,"editor")).status,403);
 }
 const shell=await fetch(a,"/admin/chatbot","alice");assert.equal(shell.status,200);assert.equal(shell.headers.get("Cache-Control"),"private, no-store");
 assert.doesNotMatch(await shell.text(),/SANCI9517|Bob-only|__TENANT_SITE_NAME__/);
 for(const asset of ["/admin-chatbot.css","/admin-chatbot-simulator.js","/admin-managed-bot-registration.js","/admin-chatbot-health.js","/admin-chatbot-import.js","/assets/admin-chatbot-timer-preview.js","/admin-chatbot-presets.js","/admin-chatbot-arguments.js","/admin-chatbot-community.js","/assets/admin-chatbot-moderation-preview.js","/assets/admin-chatbot-command-flow.js","/assets/admin-chatbot-public-catalogue.js","/assets/admin-chatbot-named-counters.js","/assets/admin-chatbot-named-counters.css"]){
  const res=await fetch(a,asset+"?v=12","alice");assert.equal(res.status,200,asset);
  assert.equal(await res.text(),file("public"+asset));
  assert.equal((await fetch(a,asset,"alice","POST",{})).status,403);
 }
 assert.equal((await fetch(b,"/admin-chatbot-import.js?v=1","bob")).status,200);
 assert.equal((await fetch(a,"/admin-chatbot-import.js?v=1","alice","HEAD")).status,200);
 assert.equal((await fetch(b,"/assets/admin-chatbot-timer-preview.js?v=1","bob")).status,200);
 assert.equal((await fetch(a,"/assets/admin-chatbot-timer-preview.js?v=1","alice","HEAD")).status,200);
 for(const asset of ["/admin-chatbot-simulator.js","/admin-chatbot-presets.js","/admin-chatbot-arguments.js","/admin-chatbot-community.js","/assets/admin-chatbot-moderation-preview.js","/assets/admin-chatbot-command-flow.js","/assets/admin-chatbot-public-catalogue.js","/assets/admin-chatbot-named-counters.js","/assets/admin-chatbot-named-counters.css"])for(const [host,user] of [[a,"alice"],[b,"bob"]]){
  assert.equal((await fetch(host,asset+"?v=1",user)).status,200);assert.equal((await fetch(host,asset+"?v=1",user,"HEAD")).status,200);assert.equal((await fetch(host,asset,user,"POST",{})).status,403);
  env.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY="disabled";assert.equal((await fetch(host,asset,user)).status,403);assert.equal((await fetch(host,asset,user,"HEAD")).status,403);env.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY="enabled";
 }
 env.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY="disabled";assert.equal((await fetch(a,"/assets/admin-chatbot-timer-preview.js","alice")).status,403);assert.equal((await fetch(a,"/admin-chatbot-import.js","alice")).status,403);env.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY="enabled";
 assert.equal((await fetch(a,"/admin-managed-bot-operator.js","alice")).status,403);

 assert.equal((await fetch(a,"/api/admin/chatbot/save","alice","POST",{},{Origin:b})).status,403);
 for(const path of ["/api/admin/chatbot/connect","/api/admin/chatbot/activate","/api/admin/chatbot/provider-events-list","/api/admin/managed-bot-operator/connect","/api/integrations/twitch/chatbot/callback","/admin/integrations","/admin-tenant-chatbot.html"])assert.equal((await fetch(a,path,"alice")).status,403);
 assert.equal((await fetch(first,"/admin-tenant-chatbot.html","first")).status,410);
 assert.equal((await fetch(a,"/api/integrations/twitch/connect?preset=custom&scope=channel:bot","alice")).status,403);
 env.TWITCH_MANAGED_BOT_TENANT_OAUTH_REDIRECTS=JSON.stringify([b+"/api/integrations/twitch/callback"]);
 assert.equal((await fetch(a,"/api/integrations/twitch/connect?preset=custom&scope=channel:bot","alice")).status,403);
 env.TWITCH_MANAGED_BOT_TENANT_OAUTH_REDIRECTS=JSON.stringify([a+"/api/integrations/twitch/callback"]);
 assert.equal((await fetch(a,"/api/integrations/twitch/connect?preset=custom&scope=user:write:chat","alice")).status,400);
 db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
 assert.equal((await fetch(a,"/admin/chatbot","alice")).status,403);
 assert.equal((await fetch(a,"/api/integrations/twitch/connect?preset=custom&scope=channel:bot","alice")).status,403);
});


test("Twitch management stage is independent, exact GET only and bound to the tenant admin shell",async t=>{
 const {fetch,env,db,assetCalls}=await fixture(t);
 const routes=["/admin/twitch","/api/integrations/twitch/connection","/api/integrations/twitch/broadcast","/api/integrations/twitch/schedule","/api/integrations/twitch/insights","/api/integrations/twitch/eventsub",...["polls","predictions","channel-points","chat-settings","chatters","ads","moderation-bans","moderation-controls","moderation-blocked-terms","unban-requests","channel-roles","categories"].map(a=>"/api/integrations/twitch/"+a)];
 for(const path of routes)assert.equal(tenantAdministrationAllowed(env,"site-a",path,"GET"),false,path);
 env.TWITCH_TENANT_MANAGEMENT_READ_READY="enabled";
 for(const flag of ["SITE_TENANT_ADMIN_ENABLED","SITE_MEMBERSHIP_ENFORCEMENT","SITE_SCOPED_SETTINGS_ENABLED","TWITCH_TENANT_MANAGEMENT_READ_READY"]){
  const off={...env,[flag]:"disabled"};
  for(const path of routes)assert.equal(tenantAdministrationAllowed(off,"site-a",path,"GET"),false,flag+path);
 }
 for(const path of routes){
  assert.equal(tenantAdministrationAllowed(env,"site-a",path,"GET"),true,path);
  assert.equal(tenantAdministrationAllowed(env,"site-a",path,"GET",true),false,path+" preview");
  for(const method of ["POST","PATCH","PUT","DELETE","HEAD","OPTIONS"])assert.equal(tenantAdministrationAllowed(env,"site-a",path,method),false,method+path);
  assert.equal((await fetch(a,path,"reader")).status,403,path);
  assert.equal((await fetch(a,path,"editor")).status,403,path);
  assert.equal((await fetch(a,path,"bob")).status,path==="/admin/twitch"?302:401,path);
  assert.equal((await fetch(a,path,"first")).status,path==="/admin/twitch"?302:401,path);
 }
 for(const path of ["/api/integrations","/admin/integrations","/admin/chatbot","/api/integrations/twitch/connect","/api/integrations/twitch/callback","/api/integrations/twitch/disconnect","/api/integrations/twitch/chat-message","/api/integrations/youtube/connection","/api/integrations/twitch/connection/unknown","/admin-tenant-twitch.html"]){
  assert.equal((await fetch(a,path,"alice")).status,403,path);
 }
 const html=await fetch(a,"/admin/twitch","alice","GET",undefined,{"Range":"bytes=1-7","If-None-Match":"shared","X-Site-ID":"site-b"});
 assert.equal(html.status,200);assert.equal(html.headers.get("Cache-Control"),"private, no-store");assert.equal(html.headers.get("ETag"),null);
 const aHtml=await html.text();assert.match(aHtml,/Creator &lt;A&gt;/);assert.doesNotMatch(aHtml,/Creator B|Sanci9517|__TENANT_/i);assert.match(aHtml,/data-managed-chatbot="disabled"/);
 assert.equal(assetCalls.at(-1).headers.get("Cookie"),null);assert.equal(assetCalls.at(-1).headers.get("Range"),null);
 assert.match(await (await fetch(b,"/admin/twitch","bob")).text(),/Creator B/);
 const aHome=await (await fetch(a,"/admin","alice")).text();assert.match(aHome,/data-twitch-management="enabled"/);assert.match(aHome,/data-managed-chatbot="disabled"/);
 for(const who of ["reader","editor"])assert.match(await (await fetch(a,"/admin",who)).text(),/data-twitch-management="disabled"/);
 env.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY="enabled";
 assert.match(await (await fetch(a,"/admin/twitch","alice")).text(),/data-managed-chatbot="enabled"/);
 env.TWITCH_TENANT_MANAGEMENT_READ_READY="disabled";
 assert.equal((await fetch(a,"/admin/twitch","alice")).status,403);
 assert.equal((await fetch(a,"/admin/chatbot","alice")).status,200);
 env.TWITCH_TENANT_MANAGEMENT_READ_READY="enabled";
 for(const alias of ["/admin-tenant-twitch","/admin-tenant-twitch/","/admin-tenant-twitch.html","/admin-tenant-twitch.html/","/admin-tenant%2Dtwitch"]){
  assert.equal((await fetch(first,alias,"first")).status,410,alias);
  assert.equal((await fetch(first,alias)).status,410,alias);
 }
 assert.equal((await fetch("https://pending.example.test","/admin/twitch","alice")).status,421);
 assert.equal((await fetch("https://a2.example.test","/admin/twitch","alice")).status,302);
 db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
 for(const path of routes)assert.equal((await fetch(a,path,"alice")).status,403,path);
 assert.equal((await fetch(b,"/admin/twitch","bob")).status,200);
});


test("Twitch native write and managed restore stage allow only explicit paths and methods",async t=>{
 const {env,fetch}=await fixture(t);const target="/api/integrations/twitch/broadcast";
 env.TWITCH_TENANT_MANAGEMENT_READ_READY="enabled";
 assert.equal(tenantAdministrationAllowed(env,"site-a",target,"POST"),false);
 env.TWITCH_TENANT_MANAGEMENT_WRITE_READY="enabled";
 assert.equal(tenantAdministrationAllowed(env,"site-a",target,"POST"),true);
 assert.equal(tenantAdministrationAllowed(env,"site-a",target,"POST",true),false);
 for(const method of ["PATCH","PUT","DELETE","HEAD","OPTIONS"])assert.equal(tenantAdministrationAllowed(env,"site-a",target,method),false);
 for(const path of ["schedule","schedule-vacation","chat-settings","eventsub","chat-message","polls","predictions","channel-points","channel-roles","moderation-bans"])for(const method of ["POST","PATCH","DELETE"])assert.equal(tenantAdministrationAllowed(env,"site-a","/api/integrations/twitch/"+path,method),false);
 for(const flag of ["SITE_TENANT_ADMIN_ENABLED","SITE_MEMBERSHIP_ENFORCEMENT","SITE_SCOPED_SETTINGS_ENABLED","TWITCH_TENANT_MANAGEMENT_READ_READY","TWITCH_TENANT_MANAGEMENT_WRITE_READY"])assert.equal(tenantAdministrationAllowed({...env,[flag]:"disabled"},"site-a",target,"POST"),false,flag);
 assert.match(await (await fetch(a,"/admin/twitch","alice")).text(),/data-twitch-write-ready="enabled"/);
 assert.match(await (await fetch(a,"/admin/twitch","alice")).text(),/data-twitch-oauth-ready="disabled"/);
 assert.equal((await fetch(a,target,"reader","POST",{})).status,403);
 assert.equal((await fetch(a,target,"alice","POST",{},{Origin:b})).status,403);
 for(const [path,method] of [["managed-config-diff","GET"],["restore-managed-commands","POST"],["managed-points-read","POST"]]){
  const route="/api/admin/chatbot/"+path;
  assert.equal(tenantAdministrationAllowed(env,"site-a",route,method),false);
  assert.equal(tenantAdministrationAllowed({...env,TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled"},"site-a",route,method),true);
  assert.equal(tenantAdministrationAllowed({...env,TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled"},"site-a",route,method==="POST"?"GET":"POST"),false);
 }
});

test("native settings stage scopes only schedule and chat writes, OAuth consent is separately gated",async t=>{
 const {env,fetch,db}=await fixture(t);
 const prefix='/api/integrations/twitch/';
 const allowed=new Map([["schedule",["POST","PATCH","DELETE"]],["schedule-vacation",["POST"]],["chat-settings",["PATCH"]]]);
 const flags=["SITE_TENANT_ADMIN_ENABLED","SITE_MEMBERSHIP_ENFORCEMENT","SITE_SCOPED_SETTINGS_ENABLED","TWITCH_TENANT_MANAGEMENT_READ_READY","TWITCH_TENANT_MANAGEMENT_WRITE_READY","TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY"];
 for(const flag of flags.slice(0,-1))env[flag]='enabled';
 for(const [path,methods] of allowed)for(const method of methods)assert.equal(tenantAdministrationAllowed(env,"site-a",prefix+path,method),false);
 assert.match(await (await fetch(a,"/admin/twitch","alice")).text(),/data-twitch-native-settings-write-ready="disabled"/);
 env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='enabled';
 for(const [path,methods] of allowed)for(const method of ["POST","PATCH","DELETE","PUT","OPTIONS","HEAD"]){
  const target=prefix+path;
  assert.equal(tenantAdministrationAllowed(env,"site-a",target,method),methods.includes(method));
  assert.equal(tenantAdministrationAllowed(env,"site-a",target,method,true),false);
  for(const flag of flags)assert.equal(tenantAdministrationAllowed({...env,[flag]:"disabled"},"site-a",target,method),false,flag);
  if(methods.includes(method)){
   assert.equal((await fetch(a,target,"reader",method,{})).status,403);
   assert.equal((await fetch(a,target,"editor",method,{})).status,403);
   assert.equal((await fetch(a,target,"bob",method,{})).status,401);
   assert.equal((await fetch(a,target,"alice",method,{},{Origin:b})).status,403);
  }
 }
 assert.match(await (await fetch(a,"/admin/twitch","alice")).text(),/data-twitch-native-settings-write-ready="enabled"/);
 assert.match(await (await fetch(b,"/admin/twitch","bob")).text(),/data-twitch-native-settings-write-ready="enabled"/);
 for(const path of ["polls","predictions","channel-points","chat-message","eventsub","disconnect","moderation-bans","schedule/foreign","chat-settings/other"])for(const method of ["POST","PATCH","DELETE"])assert.equal(tenantAdministrationAllowed(env,"site-a",prefix+path,method),false);
 for(const scope of ["channel:manage:schedule","moderator:manage:chat_settings"]){
  assert.equal(tenantTwitchOAuthScopesAllowed(env,"site-a",[scope],true),false);
  const oauth={...env,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:'enabled'};
  assert.equal(tenantTwitchOAuthScopesAllowed(oauth,"site-a",[scope],true),true);
  for(const flag of flags)assert.equal(tenantTwitchOAuthScopesAllowed({...oauth,[flag]:'disabled'},"site-a",[scope],true),false,flag);
  assert.equal(tenantTwitchOAuthScopesAllowed(oauth,"site-a",[scope],false),false);
  assert.equal(tenantTwitchOAuthScopesAllowed(oauth,"site-a",[scope,"user:write:chat"],true),false);
 }
 db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
 for(const [path,methods] of allowed)for(const method of methods)assert.equal((await fetch(a,prefix+path,"alice",method,{})).status,403);
 assert.equal((await fetch(b,"/admin/twitch","bob")).status,200);
});

test("native moderation stage only permits exact methods, scoped consent and site admins",async t=>{
 const {env,fetch,db}=await fixture(t);
 const base=["SITE_TENANT_ADMIN_ENABLED","SITE_MEMBERSHIP_ENFORCEMENT","SITE_SCOPED_SETTINGS_ENABLED","TWITCH_TENANT_MANAGEMENT_READ_READY","TWITCH_TENANT_MANAGEMENT_WRITE_READY"];
 for(const flag of base)env[flag]="enabled";
 const flag="TWITCH_TENANT_MANAGEMENT_MODERATION_WRITE_READY",prefix="/api/integrations/twitch/";
 const routes=[["moderation-bans",["POST"]],["moderation-controls",["POST"]],["moderation-blocked-terms",["POST","DELETE"]],["unban-requests",["PATCH"]],["channel-roles",["POST","DELETE"]]];
 const scopes=["moderator:manage:banned_users","moderator:manage:automod_settings","moderator:manage:shield_mode","moderator:manage:warnings","moderator:manage:blocked_terms","moderator:manage:unban_requests","channel:manage:moderators","channel:manage:vips"];
 assert.match(await (await fetch(a,"/admin/twitch","alice")).text(),/data-twitch-moderation-write-ready="disabled"/);
 for(const [path,methods] of routes){
  assert.equal(tenantAdministrationAllowed(env,"site-a",prefix+path,"GET"),true);
  for(const method of methods)assert.equal(tenantAdministrationAllowed(env,"site-a",prefix+path,method),false);
 }
 env[flag]="enabled";
 for(const [origin,actor] of [[a,"alice"],[b,"bob"]])assert.match(await (await fetch(origin,"/admin/twitch",actor)).text(),/data-twitch-moderation-write-ready="enabled"/);
 for(const [path,methods] of routes){
  const route=prefix+path;
  for(const method of ["POST","PATCH","DELETE","PUT","OPTIONS","HEAD"])assert.equal(tenantAdministrationAllowed(env,"site-a",route,method),methods.includes(method));
  for(const method of methods){
   for(const f of [...base,flag])assert.equal(tenantAdministrationAllowed({...env,[f]:"disabled"},"site-a",route,method),false,f);
   assert.equal(tenantAdministrationAllowed(env,"site-a",route,method,true),false);
   assert.equal(tenantAdministrationAllowed(env,"site-a",route+"/foreign",method),false);
   assert.equal((await fetch(a,route,"reader",method,{})).status,403);
   assert.equal((await fetch(a,route,"editor",method,{})).status,403);
   assert.equal((await fetch(a,route,"bob",method,{})).status,401);
   assert.equal((await fetch(a,route,"alice",method,{},{Origin:b})).status,403);
  }
 }
 for(const path of ["polls","predictions","channel-points","chat-message","chat-announcement","eventsub","disconnect","schedule","ads","commercial"])assert.equal(tenantAdministrationAllowed(env,"site-a",prefix+path,"POST"),false,path);
 const oauth={...env,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:"enabled"};
 for(const scope of scopes){
  assert.equal(tenantTwitchOAuthScopesAllowed(env,"site-a",[scope],true),false);
  assert.equal(tenantTwitchOAuthScopesAllowed(oauth,"site-a",[scope],true),true);
  assert.equal(tenantTwitchOAuthScopesAllowed(oauth,"site-a",[scope,"moderator:read:chatters"],true),true);
  assert.equal(tenantTwitchOAuthScopesAllowed(oauth,"site-a",[scope],false),false);
  for(const f of [...base,flag,"TWITCH_TENANT_MANAGEMENT_OAUTH_READY"])assert.equal(tenantTwitchOAuthScopesAllowed({...oauth,[f]:"disabled"},"site-a",[scope],true),false,f);
  for(const other of ["user:write:chat","channel:manage:polls","channel:manage:redemptions","channel:manage:schedule"])assert.equal(tenantTwitchOAuthScopesAllowed(oauth,"site-a",[scope,other],true),false,other);
 }
 const managed={...oauth,[flag]:"disabled",TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled"};
 assert.equal(tenantTwitchOAuthScopesAllowed(managed,"site-a",["channel:bot","channel:manage:moderators"],false),true);
 assert.equal(tenantTwitchOAuthScopesAllowed(managed,"site-a",["channel:manage:moderators"],true),false);
 assert.equal(tenantTwitchOAuthScopesAllowed(managed,"site-a",["channel:manage:moderators","moderator:read:chatters"],true),false);
 db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
 for(const [path,methods] of routes)for(const method of methods)assert.equal((await fetch(a,prefix+path,"alice",method,{})).status,403);
 assert.equal((await fetch(b,"/admin/twitch","bob")).status,200);
});

test("chat and media stages independently allow only the confirmed POST routes and exact consent",async t=>{
 const {env,fetch,db}=await fixture(t);
 const base=["SITE_TENANT_ADMIN_ENABLED","SITE_MEMBERSHIP_ENFORCEMENT","SITE_SCOPED_SETTINGS_ENABLED","TWITCH_TENANT_MANAGEMENT_READ_READY","TWITCH_TENANT_MANAGEMENT_WRITE_READY"];
 for(const flag of base)env[flag]="enabled";
 const prefix="/api/integrations/twitch/";
 const groups=[
  {flag:"TWITCH_TENANT_MANAGEMENT_CHAT_WRITE_READY",marker:"data-twitch-chat-write-ready",paths:["chat-message","chat-announcement"],scopes:["user:write:chat","moderator:manage:chat_messages","moderator:manage:announcements"]},
  {flag:"TWITCH_TENANT_MANAGEMENT_MEDIA_WRITE_READY",marker:"data-twitch-media-write-ready",paths:["ads","commercial","markers","clips","vod-clips"],scopes:["channel:manage:ads","channel:edit:commercial","clips:edit","channel:manage:clips"]}
 ];
 for(const group of groups){
  const other=groups.find(g=>g!==group);
  assert.match(await (await fetch(a,"/admin/twitch","alice")).text(),new RegExp(group.marker+'="disabled"'));
  for(const path of group.paths)assert.equal(tenantAdministrationAllowed(env,"site-a",prefix+path,"POST"),false);
  env[group.flag]="enabled";
  for(const [origin,actor] of [[a,"alice"],[b,"bob"]])assert.match(await (await fetch(origin,"/admin/twitch",actor)).text(),new RegExp(group.marker+'="enabled"'));
  for(const path of group.paths){
   const route=prefix+path;
   assert.equal(tenantAdministrationAllowed(env,"site-a",route,"POST"),true);
   assert.equal(tenantAdministrationAllowed(env,"site-a",route,"GET"),path==="ads");
   assert.equal(tenantAdministrationAllowed(env,"site-a",route,"POST",true),false);
   for(const f of [...base,group.flag])assert.equal(tenantAdministrationAllowed({...env,[f]:"disabled"},"site-a",route,"POST"),false,f);
   for(const method of ["PATCH","PUT","DELETE","HEAD","OPTIONS"])assert.equal(tenantAdministrationAllowed(env,"site-a",route,method),false);
   for(const deny of [route+"/foreign",route+"/snooze"])assert.equal(tenantAdministrationAllowed(env,"site-a",deny,"POST"),false);
   assert.equal((await fetch(a,route,"reader","POST",{})).status,403);
   assert.equal((await fetch(a,route,"editor","POST",{})).status,403);
   assert.equal((await fetch(a,route,"bob","POST",{})).status,401);
   assert.equal((await fetch(a,route,"alice","POST",{},{Origin:b})).status,403);
   const unconfirmed=await fetch(a,route,"alice","POST",{});
   assert.equal(unconfirmed.status,400);
   assert.equal((await unconfirmed.json()).error.code,"TWITCH_WRITE_CONFIRMATION_REQUIRED");
  }
  for(const path of [...other.paths,"chat-actions","channel-points","moderation-bans","eventsub","disconnect","content-library"])assert.equal(tenantAdministrationAllowed(env,"site-a",prefix+path,"POST"),false,path);
  for(const scope of group.scopes){
   assert.equal(tenantTwitchOAuthScopesAllowed(env,"site-a",[scope],true),false);
   const oauth={...env,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:"enabled"};
   assert.equal(tenantTwitchOAuthScopesAllowed(oauth,"site-a",[scope],true),true);
   assert.equal(tenantTwitchOAuthScopesAllowed(oauth,"site-b",[scope,"channel:read:ads"],true),true);
   assert.equal(tenantTwitchOAuthScopesAllowed(oauth,"site-a",[scope],false),false);
   for(const f of [...base,group.flag,"TWITCH_TENANT_MANAGEMENT_OAUTH_READY"])assert.equal(tenantTwitchOAuthScopesAllowed({...oauth,[f]:"disabled"},"site-a",[scope],true),false,f);
   for(const deniedScope of [...other.scopes,"user:manage:whispers","channel:manage:videos","moderator:manage:shoutouts"])assert.equal(tenantTwitchOAuthScopesAllowed(oauth,"site-a",[scope,deniedScope],true),false,deniedScope);
  }
  env[group.flag]="disabled";
 }
 for(const group of groups)env[group.flag]="enabled";
 db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
 for(const group of groups)for(const path of group.paths)assert.equal((await fetch(a,prefix+path,"alice","POST",{})).status,403);
 assert.equal((await fetch(b,"/admin/twitch","bob")).status,200);
});

test("interactions and points stages are independent, exact POST paths and scope consent",async t=>{
 const {env,fetch,db}=await fixture(t);
 const base=["SITE_TENANT_ADMIN_ENABLED","SITE_MEMBERSHIP_ENFORCEMENT","SITE_SCOPED_SETTINGS_ENABLED","TWITCH_TENANT_MANAGEMENT_READ_READY","TWITCH_TENANT_MANAGEMENT_WRITE_READY"];
 for(const flag of base)env[flag]="enabled";
 const prefix="/api/integrations/twitch/";
 const groups=[
  {flag:"TWITCH_TENANT_MANAGEMENT_INTERACTIONS_WRITE_READY",marker:"data-twitch-interactions-write-ready",paths:["polls","predictions"],scopes:["channel:manage:polls","channel:manage:predictions"]},
  {flag:"TWITCH_TENANT_MANAGEMENT_POINTS_WRITE_READY",marker:"data-twitch-points-write-ready",paths:["channel-points"],scopes:["channel:manage:redemptions"]}
 ];
 for(const group of groups){
  assert.match(await (await fetch(a,"/admin/twitch","alice")).text(),new RegExp(group.marker+'="disabled"'));
  for(const path of group.paths){
   assert.equal(tenantAdministrationAllowed(env,"site-a",prefix+path,"POST"),false);
   assert.equal(tenantAdministrationAllowed(env,"site-a",prefix+path,"GET"),true);
  }
  env[group.flag]="enabled";
  assert.match(await (await fetch(a,"/admin/twitch","alice")).text(),new RegExp(group.marker+'="enabled"'));
  assert.match(await (await fetch(b,"/admin/twitch","bob")).text(),new RegExp(group.marker+'="enabled"'));
  for(const path of group.paths){
   const route=prefix+path;
   assert.equal(tenantAdministrationAllowed(env,"site-a",route,"POST"),true);
   assert.equal(tenantAdministrationAllowed(env,"site-a",route,"POST",true),false);
   for(const flag of [...base,group.flag])assert.equal(tenantAdministrationAllowed({...env,[flag]:"disabled"},"site-a",route,"POST"),false,flag);
   for(const method of ["PATCH","PUT","DELETE","HEAD","OPTIONS"])assert.equal(tenantAdministrationAllowed(env,"site-a",route,method),false);
   assert.equal((await fetch(a,route,"reader","POST",{})).status,403);
   assert.equal((await fetch(a,route,"editor","POST",{})).status,403);
   assert.equal((await fetch(a,route,"bob","POST",{})).status,401);
   assert.equal((await fetch(a,route,"alice","POST",{},{Origin:b})).status,403);
  }
  const other=groups.find(g=>g!==group);
  for(const path of [...other.paths,"chat-message","moderation-bans","eventsub","polls/foreign","predictions/foreign","channel-points/foreign"])assert.equal(tenantAdministrationAllowed(env,"site-a",prefix+path,"POST"),false,path);
  for(const scope of group.scopes){
   assert.equal(tenantTwitchOAuthScopesAllowed(env,"site-a",[scope],true),false);
   const oauth={...env,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:"enabled"};
   assert.equal(tenantTwitchOAuthScopesAllowed(oauth,"site-a",[scope],true),true);
   assert.equal(tenantTwitchOAuthScopesAllowed(oauth,"site-a",[scope,"channel:read:polls"],true),true);
   assert.equal(tenantTwitchOAuthScopesAllowed(oauth,"site-a",[scope],false),false);
   for(const flag of [...base,group.flag,"TWITCH_TENANT_MANAGEMENT_OAUTH_READY"])assert.equal(tenantTwitchOAuthScopesAllowed({...oauth,[flag]:"disabled"},"site-a",[scope],true),false,flag);
   for(const denied of [...other.scopes,"user:write:chat","channel:manage:schedule"])assert.equal(tenantTwitchOAuthScopesAllowed(oauth,"site-a",[scope,denied],true),false,denied);
  }
  env[group.flag]="disabled";
 }
 for(const group of groups)env[group.flag]="enabled";
 db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
 for(const group of groups)for(const path of group.paths)assert.equal((await fetch(a,prefix+path,"alice","POST",{})).status,403);
 assert.equal((await fetch(b,"/admin/twitch","bob")).status,200);
});

test("secondary OAuth is optional, exact callback, targeted scope and initiating browser session bound",async t=>{
 const {env,fetch,db,tokens}=await fixture(t);
 db.exec(`CREATE TABLE twitch_oauth_states(id TEXT PRIMARY KEY,user_id TEXT,site_id TEXT,state_hash TEXT UNIQUE,expires_at TEXT,used_at TEXT);
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);
 INSERT INTO site_twitch_connections VALUES('first','site-default','first','501','first-channel','encrypted','iv','encrypted-r','iv','[]','2999-01-01','connected',NULL,CURRENT_TIMESTAMP,NULL,NULL);
 INSERT INTO twitch_oauth_states VALUES('expired-other','bob','site-b','old','2000-01-01',NULL);`);
 Object.assign(env,{TWITCH_CLIENT_ID:'fixture-client',TWITCH_CLIENT_SECRET:'fixture-secret',TWITCH_TOKEN_ENCRYPTION_KEY:'test-encryption-key',TWITCH_TENANT_MANAGEMENT_READ_READY:'enabled'});
 const startPath='/api/integrations/twitch/connect?purpose=management&preset=custom&scope=channel%3Aread%3Apolls';
 const callback=state=>'/api/integrations/twitch/callback?code=fixture-code&state='+encodeURIComponent(state);
 assert.equal((await fetch(a,startPath,'alice')).status,403);
 env.TWITCH_TENANT_MANAGEMENT_OAUTH_READY='enabled';
 assert.equal((await fetch(a,startPath,'alice')).status,403);
 env.TWITCH_MANAGED_BOT_TENANT_OAUTH_REDIRECTS=JSON.stringify([b+'/api/integrations/twitch/callback']);
 assert.equal((await fetch(a,startPath,'alice')).status,403);
 env.TWITCH_MANAGED_BOT_TENANT_OAUTH_REDIRECTS=JSON.stringify([a+'/api/integrations/twitch/callback',b+'/api/integrations/twitch/callback']);
 assert.match(await (await fetch(a,'/admin/twitch','alice')).text(),/data-twitch-oauth-ready="enabled"/);
 for(const path of [startPath+'&scope=user%3Awrite%3Achat',startPath+'&scope=channel%3Aread%3Apolls',startPath+'&purpose=management',startPath+'&scope=channel%3Abot',startPath.replace('purpose=management&',''),startPath.replace('preset=custom','preset=full')])assert.equal((await fetch(a,path,'alice')).status,400,path);
 assert.equal((await fetch(a,startPath,'reader')).status,403);
 assert.equal((await fetch(a,startPath,'bob')).status,401);
 const other=generateTenantSessionToken();const otherHash=await hashTenantSessionToken(other,'site-a',new Request(a));
 db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run('alice-other','alice',otherHash,'2999-01-01');
 const original=globalThis.fetch;let calls=0,mode='ok';
 globalThis.fetch=async (target,init)=>{
  const url=new URL(String(target));assert.equal(url.hostname,'id.twitch.tv');calls++;
  if(url.pathname==='/oauth2/token'){assert.equal(init.body.get('redirect_uri'),a+'/api/integrations/twitch/callback');return Response.json({access_token:'sample-access',refresh_token:'sample-refresh',expires_in:3600});}
  assert.equal(url.pathname,'/oauth2/validate');
  if(mode==='logout')db.exec("DELETE FROM sessions WHERE id='alice'");
  if(mode==='at-save')env.DB.beforeConnectionWrite=()=>db.exec("DELETE FROM sessions WHERE id='alice'");
  return Response.json({client_id:'fixture-client',user_id:'502',login:'alice-channel',scopes:['channel:read:polls'],expires_in:3600});
 };
 try{
  async function start(){const result=await fetch(a,startPath,'alice');assert.equal(result.status,302,await result.clone().text());const url=new URL(result.headers.get('Location'));assert.equal(url.hostname,'id.twitch.tv');assert.equal(url.searchParams.get('scope'),'channel:read:polls');assert.equal(url.searchParams.get('force_verify'),'true');return url.searchParams.get('state');}
  const settingsStart=startPath.replace('channel%3Aread%3Apolls','channel%3Amanage%3Aschedule');
  assert.equal((await fetch(a,settingsStart,'alice')).status,400);
  env.TWITCH_TENANT_MANAGEMENT_WRITE_READY='enabled';env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='enabled';
  const settingsConsent=await fetch(a,settingsStart,'alice');assert.equal(settingsConsent.status,302);
  const settingsConsentURL=new URL(settingsConsent.headers.get('Location'));assert.equal(settingsConsentURL.searchParams.get('scope'),'channel:manage:schedule');
  env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='disabled';
  const blockedSettingsCallback=await fetch(a,callback(settingsConsentURL.searchParams.get('state')),'alice');
  assert.match(blockedSettingsCallback.headers.get('Location'),/status=error/);assert.equal(calls,0,'stage revoked before exchange');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM site_twitch_connections WHERE site_id='site-a'").get().n,0);
  for(const [scope,flag] of [['channel%3Amanage%3Apolls','TWITCH_TENANT_MANAGEMENT_INTERACTIONS_WRITE_READY'],['channel%3Amanage%3Apredictions','TWITCH_TENANT_MANAGEMENT_INTERACTIONS_WRITE_READY'],['channel%3Amanage%3Aredemptions','TWITCH_TENANT_MANAGEMENT_POINTS_WRITE_READY'],...['moderator:read:chat_messages','channel:read:editors','user:read:emotes'].map(scope=>[encodeURIComponent(scope),'TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY']),...['user:write:chat','moderator:manage:chat_messages','moderator:manage:announcements'].map(scope=>[encodeURIComponent(scope),'TWITCH_TENANT_MANAGEMENT_CHAT_WRITE_READY']),...['channel:manage:ads','channel:edit:commercial','clips:edit','channel:manage:clips'].map(scope=>[encodeURIComponent(scope),'TWITCH_TENANT_MANAGEMENT_MEDIA_WRITE_READY']),...['moderator%3Amanage%3Abanned_users','moderator%3Amanage%3Aautomod_settings','moderator%3Amanage%3Ashield_mode','moderator%3Amanage%3Awarnings','moderator%3Amanage%3Ablocked_terms','moderator%3Amanage%3Aunban_requests','channel%3Amanage%3Amoderators','channel%3Amanage%3Avips'].map(scope=>[scope,'TWITCH_TENANT_MANAGEMENT_MODERATION_WRITE_READY'])]){
   const stagedStart=startPath.replace('channel%3Aread%3Apolls',scope);
   env[flag]='disabled';
   assert.equal((await fetch(a,stagedStart,'alice')).status,400);
   env[flag]='enabled';
   const stagedConsent=await fetch(a,stagedStart,'alice');assert.equal(stagedConsent.status,302);
   const stagedUrl=new URL(stagedConsent.headers.get('Location'));
   assert.equal(stagedUrl.searchParams.get('scope'),decodeURIComponent(scope));
   env[flag]='disabled';
   assert.match((await fetch(a,callback(stagedUrl.searchParams.get('state')),'alice')).headers.get('Location'),/status=error/);
   assert.equal(calls,0,'revoked native mutation stage before exchange');
  }
  const state=await start();assert.equal(db.prepare("SELECT COUNT(*) AS n FROM twitch_oauth_states WHERE id='expired-other'").get().n,1);
  assert.equal(calls,0);
  const wrong=await fetch(a,callback(state),'alice','GET',undefined,{Cookie:'sanci9517_session='+other});assert.match(wrong.headers.get('Location'),/status=invalid/);
  const peer=await fetch(b,callback(state),'bob');assert.match(peer.headers.get('Location'),/status=invalid/);assert.equal(calls,0);
  const ok=await fetch(a,callback(state),'alice');assert.match(ok.headers.get('location'),/\/admin\/twitch\?provider=twitch&status=connected/);assert.equal(calls,2);
  const row=db.prepare("SELECT * FROM site_twitch_connections WHERE site_id='site-a'").get();assert.equal(row.broadcaster_id,'502');assert.deepEqual(JSON.parse(row.scopes_json),['channel:read:polls']);assert.notEqual(row.access_token_ciphertext,'sample-access');
  const replay=await fetch(a,callback(state),'alice');assert.match(replay.headers.get('Location'),/status=invalid/);assert.equal(calls,2);
  const state2=await start();mode='logout';const denied=await fetch(a,callback(state2),'alice');assert.match(denied.headers.get('Location'),/status=invalid/);assert.equal(calls,4);assert.deepEqual(db.prepare("SELECT * FROM site_twitch_connections WHERE site_id='site-a'").get(),row);
  const originalHash=await hashTenantSessionToken(tokens.alice,'site-a',new Request(a));db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run('alice','alice',originalHash,'2999-01-01');
  const state3=await start();mode='at-save';const late=await fetch(a,callback(state3),'alice');assert.match(late.headers.get('Location'),/status=account-mismatch/);assert.equal(calls,6);assert.deepEqual(db.prepare("SELECT * FROM site_twitch_connections WHERE site_id='site-a'").get(),row);
  assert.equal(db.prepare("SELECT broadcaster_id FROM site_twitch_connections WHERE site_id='site-default'").get().broadcaster_id,'501');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM site_twitch_connections WHERE site_id='site-b'").get().n,0);
  // The actual first site's authenticated route uses the same session-bound
  // state even while secondary administration is disabled in production.
  env.SITE_TENANT_ADMIN_ENABLED='disabled';
  const firstStart=await fetch(first,'/api/integrations/twitch/connect?preset=custom&scope=channel%3Aread%3Apolls','first');
  assert.equal(firstStart.status,302);const firstState=new URL(firstStart.headers.get('Location')).searchParams.get('state');
  const firstAlternate='another-first-session';db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run('first-alternate','first',await hashSessionToken(firstAlternate),'2999-01-01');
  const firstWrong=await fetch(first,callback(firstState),'first','GET',undefined,{Cookie:'sanci9517_session='+firstAlternate});
  assert.match(firstWrong.headers.get('Location'),/status=invalid/);assert.equal(calls,6);
  assert.equal(db.prepare("SELECT broadcaster_id FROM site_twitch_connections WHERE site_id='site-default'").get().broadcaster_id,'501');
 }finally{globalThis.fetch=original;}
});

test('advanced Twitch read stage admits only reviewed query forms, uses independent actor/token and never grants mutations',async t=>{
 const {env,fetch,db}=await fixture(t),prefix='/api/integrations/twitch/';
 const flags=['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY'];
 env.TWITCH_TENANT_MANAGEMENT_READ_READY='enabled';
 const eventsub=prefix+'eventsub';
 for(const flag of flags.slice(0,-1))assert.equal(tenantAdministrationAllowed({...env,[flag]:'disabled'},'site-a',eventsub,'GET'),false,flag);
 assert.equal(tenantAdministrationAllowed(env,'site-a',eventsub,'GET',false,new URLSearchParams()),true);
 assert.equal(tenantAdministrationAllowed(env,'site-a',eventsub,'GET',false,new URLSearchParams('broadcaster_id=502')),false);
 for(const method of ['POST','PATCH','DELETE','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(env,'site-a',eventsub,method),false);
 for(const [who,status] of [['reader',403],['editor',403],['bob',401],['first',401]])assert.equal((await fetch(a,eventsub,who)).status,status);
 const reads=[['chat-actions','pinned',false],['chat-actions','shared-session',false],['audience','followers',true],['audience','subscribers',true],['content-library','videos',true],['content-library','clips',true],['discovery','channel-editors',false],['discovery','channel-emotes',false],['discovery','channel-badges',false],['discovery','user-emotes',true],['channel-policy','settings',false],['community-insights','bits-leaderboard',false],['community-insights','custom-power-ups',false],['community-insights','charity',false],['community-insights','charity-donations',true],['community-insights','hype-train',false],['account-read','markers',true],['account-read','blocked-users',true],['catalog-read','content-labels',false],['catalog-read','cheermotes',false],['catalog-read','followed-channels',true],['catalog-read','followed-streams',true],['moderated-channels','directory',true],['extension-read','installed',false],['extension-read','active',false],['guest-star-read','settings',false],['guest-star-read','session',false],['guest-star-read','invites',false]];
 const check=(route,kind,method='GET',suffix='',override={},preview=false)=>tenantAdministrationAllowed({...env,...override},'site-a',prefix+route,method,preview,new URLSearchParams('kind='+kind+suffix));
 assert.match(await(await fetch(a,'/admin/twitch','alice')).text(),/data-twitch-extra-read-ready="disabled"/);
 for(const [route,kind] of reads)assert.equal(check(route,kind),false);
 env.TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY='enabled';
 for(const site of [[a,'alice'],[b,'bob']])assert.match(await(await fetch(site[0],'/admin/twitch',site[1])).text(),/data-twitch-extra-read-ready="enabled"/);
 for(const [route,kind,paginated] of reads){
  const path=prefix+route+'?kind='+kind;
  assert.equal(check(route,kind),true);
  assert.equal(check(route,kind,'GET','&after=next%2Fopaque%3D%3D'),paginated);
  for(const suffix of ['&kind='+kind,'&siteId=site-b','&query=123','&broadcaster_id=502','&after=','&after=x&after=y','&after=%00'])assert.equal(check(route,kind,'GET',suffix),false,suffix);
  assert.equal(check(route,kind,'GET','',{},true),false);
  for(const flag of flags)assert.equal(check(route,kind,'GET','',{[flag]:'disabled'}),false,flag);
  for(const method of ['POST','PATCH','DELETE','PUT','HEAD','OPTIONS'])assert.equal(check(route,kind,method),false,method);
  for(const [who,status] of [['reader',403],['editor',403],['bob',401],['first',401]])assert.equal((await fetch(a,path,who)).status,status,who+path);
  assert.equal((await fetch(a,path+'&broadcaster_id=502','alice')).status,403);
  assert.equal((await fetch(a,path,'alice','POST',{})).status,403);
 }
 for(const [route,kind] of [['discovery','live-directory'],['discovery','public-media'],['moderation-extra','moderated-channels'],['account-tools','blocked-users'],['account-tools','markers'],['account-read','clip-download'],['catalog-read','public-catalog'],['discovery','followed-streams'],['guest-star','get-session'],['user-extras','installed-extensions'],['developer-analytics','games'],['chat-actions','delete-message']]){
  assert.equal(check(route,kind),false);assert.equal((await fetch(a,prefix+route+'?kind='+kind,'alice')).status,403);
 }
 for(const [route,kind,suffix] of [['account-read','icalendar',''],['account-read','clip-download','&query=ExactClip-1'],['catalog-read','global-emotes',''],['catalog-read','global-badges','']]){
  assert.equal(check(route,kind,'GET',suffix),true);
  for(const flag of flags)assert.equal(check(route,kind,'GET',suffix,{[flag]:'disabled'}),false,flag);
  for(const q of ['&siteId=site-b','&broadcaster_id=502','&after=next','&kind='+kind,'&query=x'])assert.equal(check(route,kind,'GET',suffix+q),false,q);
  for(const method of ['POST','PATCH','DELETE','PUT','HEAD','OPTIONS'])assert.equal(check(route,kind,method,suffix),false,method);
  for(const [who,status] of [['reader',403],['editor',403],['bob',401],['first',401]])assert.equal((await fetch(a,prefix+route+'?kind='+kind+suffix,who)).status,status);
 }
 for(const invalid of ['','&query=','&query=%2F','&query='+('a'.repeat(121)),'&query=a&query=b'])assert.equal(check('account-read','clip-download','GET',invalid),false);
 for(const scope of ['moderator:read:chat_messages','channel:read:editors','user:read:emotes','bits:read','channel:read:charity','channel:read:hype_train','user:read:broadcast','user:read:blocked_users','user:read:follows','user:read:moderated_channels','channel:read:guest_star']){
  assert.equal(tenantTwitchOAuthScopesAllowed(env,'site-a',[scope],true),false);
  const oauth={...env,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:'enabled'};
  assert.equal(tenantTwitchOAuthScopesAllowed(oauth,'site-a',[scope],true),true);
  assert.equal(tenantTwitchOAuthScopesAllowed(oauth,'site-b',[scope,'moderator:read:followers'],true),true);
  assert.equal(tenantTwitchOAuthScopesAllowed(oauth,'site-a',[scope],false),false);
  for(const flag of flags)assert.equal(tenantTwitchOAuthScopesAllowed({...oauth,[flag]:'disabled'},'site-a',[scope],true),false,flag);
  for(const denied of ['user:write:chat','channel:manage:videos','channel:manage:guest_star','channel:manage:extensions','analytics:read:games','moderator:manage:chat_messages','user:manage:blocked_users'])assert.equal(tenantTwitchOAuthScopesAllowed(oauth,'site-a',[scope,denied],true),false,denied);
 }
 db.exec(`CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);`);
 Object.assign(env,{TWITCH_CLIENT_ID:'fixture-client',TWITCH_CLIENT_SECRET:'fixture-secret',TWITCH_TOKEN_ENCRYPTION_KEY:'test-encryption-key'});
 const scopes=['moderator:read:chat_messages','moderator:read:followers','channel:read:subscriptions','channel:read:editors','user:read:emotes','bits:read','channel:read:charity','channel:read:hype_train','user:read:broadcast','user:read:blocked_users','user:read:follows','user:read:moderated_channels','channel:read:guest_star'];
 const now=new Date().toISOString(),expiry=new Date(Date.now()+3600_000).toISOString();
 for(const [site,user,id] of [['site-a','alice','501'],['site-b','bob','502'],['site-default','first','500']]){
  const access=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'token-'+id),refresh=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'refresh-'+id);
  db.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)").run('link-'+id,site,user,id,'creator'+id,access.ciphertext,access.iv,refresh.ciphertext,refresh.iv,JSON.stringify(site==='site-default'?[...scopes,'analytics:read:games']:scopes),expiry,now);
 }
 // Keep provider timestamps deterministic; 501/502 are peer identity sentinels.
 const providerAt="2026-01-01T00:00:00.000Z";
 const original=globalThis.fetch;let calls=[],revoke=false,communityMode="ready",campaignReads=0,accountMode="ready",catalogMode="ready",moderatedMode="ready";
 globalThis.fetch=async (target,init={})=>{
  const url=new URL(String(target)),token=init.headers.Authorization,id=token.slice('Bearer token-'.length);assert.ok(['500','501','502'].includes(id));calls.push({url,token,method:init.method});
  assert.equal(url.origin,'https://api.twitch.tv');assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');assert.equal(token,'Bearer token-'+id);
  if(url.searchParams.has('broadcaster_id'))assert.equal(url.searchParams.get('broadcaster_id'),id);
  if(url.searchParams.has('moderator_id'))assert.equal(url.searchParams.get('moderator_id'),id);
  if(url.searchParams.has('user_id'))assert.equal(url.searchParams.get('user_id'),id);
  if(revoke)db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
  if(url.pathname==='/helix/users/extensions/list'||url.pathname==='/helix/users/extensions'){
   assert.equal(url.searchParams.size,0);
   const extension={id:'collision-extension',version:'1.0.0',name:'Extension '+id,private_token:'PRIVATE-EXTENSION'};
   return url.pathname.endsWith('/list')?Response.json({data:[{...extension,can_activate:true,type:['panel']}]}):Response.json({data:{panel:{'1':{...extension,active:true},'2':{active:false,private_token:'PRIVATE-EXTENSION'}}}});
  }
  if(url.pathname.startsWith('/helix/guest_star/')){
   const sessionId='collision-session',media={is_available:true,is_host_enabled:false,is_guest_enabled:true,private_token:'PRIVATE-GUEST'};
   assert.equal(url.searchParams.get('broadcaster_id'),id);assert.equal(url.searchParams.get('moderator_id'),id);
   if(url.pathname.endsWith('/channel_settings'))return Response.json({data:[{is_moderator_send_live_enabled:false,slot_count:id==='501'?3:4,is_browser_source_audio_enabled:true,group_layout:'TILED',browser_source_token:'PRIVATE-GUEST'}]});
   if(url.pathname.endsWith('/session'))return Response.json({data:[{id:sessionId,guests:[{slot_id:'0',user_id:id,is_live:id==='501',volume:100,assigned_at:providerAt,audio:media,video:media,private_join_url:'PRIVATE-GUEST'}]}]});
   if(url.pathname.endsWith('/invites')){assert.equal(url.searchParams.get('session_id'),sessionId);return Response.json({data:[{user_id:'900',invited_at:providerAt,status:'INVITED',is_audio_enabled:id==='501',is_video_enabled:true,is_audio_available:true,is_video_available:false,private_token:'PRIVATE-GUEST'}]});}
  }
  if(url.pathname==='/helix/analytics/games')return Response.json({data:[{game_id:'123',URL:'https://twitch-piper-reports.s3-us-west-2.amazonaws.com/games/report.csv?signature=first-private',type:'overview_v2',date_range:{started_at:'2026-01-01T00:00:00Z',ended_at:'2026-01-31T00:00:00Z'}}]});
  if(url.pathname==='/helix/channels')return Response.json({data:[{broadcaster_id:id,broadcaster_language:id==='501'?'hu':'en',delay:0,content_classification_labels:[],is_branded_content:id==='502'}]});
  if(url.pathname==='/helix/chat/pins'||url.pathname==='/helix/shared_chat/session')return Response.json({data:[]});
  if(url.pathname==='/helix/channels/followers')return Response.json({data:[{user_id:'900',user_login:'viewer',user_name:'Viewer '+id,followed_at:providerAt}],total:1,pagination:url.searchParams.has('after')?{}:{cursor:'opaque-'+id}});
  if(url.pathname==='/helix/subscriptions')return Response.json({data:[{broadcaster_id:id,user_id:'900',user_login:'viewer',user_name:'Subscriber '+id,tier:'1000',is_gift:false}],total:1,points:1,pagination:{}});
  if(url.pathname==='/helix/moderation/channels'){
   const after=url.searchParams.get('after');assert.deepEqual(Object.fromEntries(url.searchParams),{user_id:id,first:'100',...(after?{after}:{})});
   if(moderatedMode==='429')return new Response('PRIVATE-MODERATION',{status:429});if(moderatedMode==='timeout')throw Error('PRIVATE-MODERATION');
   if(moderatedMode==='revoke')db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
   const item={broadcaster_id:moderatedMode==='self'?id:'900',broadcaster_login:'friend',broadcaster_name:'Moderated '+id,private:'PRIVATE-MODERATION'};
   return Response.json({data:moderatedMode==='duplicate'?[item,item]:[item],pagination:moderatedMode==='loop'?{cursor:after}:after?{}:{cursor:'opaque-'+id}});
  }
  if(['/helix/content_classification_labels','/helix/bits/cheermotes','/helix/channels/followed','/helix/streams/followed'].includes(url.pathname)){
   if(catalogMode==='429')return new Response('PRIVATE-CATALOG-REASON',{status:429});
   if(catalogMode==='timeout')throw Error('PRIVATE-CATALOG-TIMEOUT');
   if(catalogMode==='revoke')db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
   const after=url.searchParams.get('after'),page=catalogMode==='loop'?{cursor:after}:after?{}:{cursor:'opaque-'+id};
   if(url.pathname==='/helix/content_classification_labels'){assert.deepEqual(Object.fromEntries(url.searchParams),{locale:'hu-HU'});return Response.json({data:[{id:'MatureGame',name:'Label '+id,description:'Magyar leírás',private:'PRIVATE-PROVIDER'}]});}
   if(url.pathname==='/helix/bits/cheermotes'){assert.deepEqual(Object.fromEntries(url.searchParams),{broadcaster_id:id});return Response.json({data:[{prefix:'Cheer '+id,type:'channel_custom',order:1,last_updated:providerAt,is_charitable:false,tiers:[{id:'1',min_bits:1,color:'#9146ff',can_cheer:true,show_in_bits_card:true,images:{dark:{static:{'2':'https://d3aqoihi2n8ty8.cloudfront.net/actions/cheer/dark/static/1/2.png'}}}}]},{type:'display_only',private:'PRIVATE-INTERNAL'}]});}
   assert.equal(url.searchParams.get('first'),'20');assert.equal(url.searchParams.get('user_id'),id);
   if(url.pathname==='/helix/channels/followed')return Response.json({data:[{broadcaster_id:'900',broadcaster_login:'friend',broadcaster_name:'Followed '+id,followed_at:providerAt,private:'PRIVATE-PROVIDER'}],total:1,pagination:page});
   return Response.json({data:[{id:'1000',user_id:'900',user_login:'friend',user_name:'Live '+id,game_name:'Game',title:'Title '+id,viewer_count:3,started_at:providerAt,thumbnail_url:'https://example.test/PRIVATE-PROVIDER'}],pagination:page});
  }
  if(url.pathname==='/helix/streams/markers'){assert.equal(url.searchParams.get('first'),'50');assert.equal(url.searchParams.get('user_id'),id);if(accountMode==='429')return new Response('PRIVATE-PROVIDER-REASON',{status:429});if(accountMode==='timeout')throw Error('PRIVATE-PROVIDER-TIMEOUT');if(accountMode==='revoke')db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
   const after=url.searchParams.get('after');return Response.json({data:[{user_id:'900',user_name:'PRIVATE-EDITOR-'+id,videos:[{video_id:'1000',markers:[{id:'same-marker',created_at:providerAt,position_seconds:60,description:'Marker '+id,URL:'https://example.test/PRIVATE-URL'}]}]}],pagination:accountMode==='loop'?{cursor:after}:after?{}:{cursor:'opaque-'+id}});}
  if(url.pathname==='/helix/users/blocks'){assert.equal(url.searchParams.get('first'),'50');assert.equal(url.searchParams.get('broadcaster_id'),id);const after=url.searchParams.get('after');return Response.json({data:[{user_id:'900',user_login:'blocked_viewer',display_name:'Block '+id,private:'PRIVATE-PROVIDER'}],pagination:accountMode==='loop'?{cursor:after}:after?{}:{cursor:'opaque-'+id}});}
  if(url.pathname==='/helix/videos')return Response.json({data:[{id:'1000',user_id:accountMode==='foreign-video'&&url.searchParams.has('id')?'502':id,title:'Video '+id,view_count:1,created_at:providerAt,thumbnail_url:'',type:'archive',duration:'1m2s'}],pagination:{}});
  if(url.pathname==='/helix/clips')return Response.json({data:[{id:'CollisionClip',broadcaster_id:id,title:'Clip '+id,view_count:1,created_at:providerAt,thumbnail_url:'',duration:30,is_featured:false,video_id:'',vod_offset:null}],pagination:{}});
  if(url.pathname==='/helix/channels/editors')return Response.json({data:[{user_id:'900',user_name:'Editor '+id,created_at:providerAt}]});
  if(url.pathname==='/helix/chat/emotes'||url.pathname==='/helix/chat/emotes/user')return Response.json({data:[{id:'sameemote',name:'Emote'+id,format:['static'],theme_mode:['dark'],scale:['1.0'],emote_type:'subscriptions',emote_set_id:'100',owner_id:id}]});
  if(url.pathname==='/helix/chat/badges')return Response.json({data:[{set_id:'samebadge',versions:[{id:'1',title:'Badge '+id,image_url_2x:'https://static-cdn.jtvnw.net/badges/v1/sample/2'}]}]});
  const amount={value:id==='501'?125:250,decimal_places:2,currency:'USD'};
  if(url.pathname==='/helix/bits/leaderboard'){assert.deepEqual(Object.fromEntries(url.searchParams),{count:'20',period:'all'});return Response.json({data:[{user_id:'900',user_name:'Viewer '+id,user_login:'private_login',rank:1,score:amount.value}],date_range:{started_at:'',ended_at:''},total:1});}
  if(url.pathname==='/helix/bits/custom_power_ups'){assert.deepEqual(Object.fromEntries(url.searchParams),{broadcaster_id:id});if(communityMode==='provider403')return new Response('PRIVATE-PROVIDER-TOKEN',{status:403});return Response.json({data:[{broadcaster_id:id,id:'same-power',title:'Power '+id,prompt:'PRIVATE-PROMPT',bits:amount.value,image:null,default_image:{url_2x:'https://static-cdn.jtvnw.net/badges/v1/sample/2'},background_color:'#9146ff',is_enabled:true,is_user_input_required:true,max_per_stream_setting:{is_enabled:true,max_per_stream:8},max_per_user_per_stream_setting:{is_enabled:false,max_per_user_per_stream:0},global_cooldown_setting:{is_enabled:true,global_cooldown_seconds:120},is_paused:false,is_in_stock:true,redemptions_redeemed_current_stream:null,cooldown_expires_at:null}]});}
  if(url.pathname==='/helix/charity/campaigns'){campaignReads++;assert.deepEqual(Object.fromEntries(url.searchParams),{broadcaster_id:id});if(communityMode==='empty')return Response.json({data:[]});if(communityMode==='revoke')db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
   return Response.json({data:[{id:communityMode==='drift'&&campaignReads>1?'changed-campaign':'same-campaign',broadcaster_id:communityMode==='foreign'?'999':id,charity_name:'Charity '+id,current_amount:amount,target_amount:{...amount,value:1000}}]});}
  if(url.pathname==='/helix/charity/donations'){assert.deepEqual(Object.fromEntries(url.searchParams),{broadcaster_id:id,first:'20',...(url.searchParams.has('after')?{after:'opaque-'+id}:{})});return Response.json({data:[{id:'same-donation',campaign_id:communityMode==='foreignDonation'?'foreign-campaign':'same-campaign',user_id:'900',user_name:'PRIVATE-DONOR-'+id,user_login:'private_login',amount}],pagination:url.searchParams.has('after')?{}:{cursor:'opaque-'+id}});}
  if(url.pathname==='/helix/hypetrain/status'){assert.deepEqual(Object.fromEntries(url.searchParams),{broadcaster_id:id});return Response.json({data:[{current:{id:'same-train',broadcaster_user_id:id,level:2,total:500,progress:100,goal:200,started_at:providerAt,expires_at:providerAt,type:'regular',is_shared_train:false,top_contributions:[{user_id:'900',user_name:'PRIVATE-DONOR-'+id}]},all_time_high:{level:3,total:amount.value,achieved_at:providerAt},shared_all_time_high:null}]});}
  throw Error('Unexpected mocked provider call '+url.pathname);
 };
 try{
  for(const [route,kind] of reads){
   const path=prefix+route+'?kind='+kind,before=calls.length;
   const A=await data(await fetch(a,path,'alice','GET',undefined,{'X-Site-ID':'site-b'}));
   const B=await data(await fetch(b,path,'bob'));
   const hops=kind==='charity-donations'||route==='guest-star-read'&&kind==='invites'?3:kind==='markers'?2:1;assert.equal(calls.length,before+hops*2);assert.ok(calls.slice(before,before+hops).every(x=>x.token==='Bearer token-501'));assert.ok(calls.slice(before+hops).every(x=>x.token==='Bearer token-502'));
   assert.doesNotMatch(JSON.stringify(A),/token-|refresh-|502/);assert.doesNotMatch(JSON.stringify(B),/token-|refresh-|501/);
   if(route==='community-insights'){
     assert.doesNotMatch(JSON.stringify([A,B]),/PRIVATE-|private_login|same-donation|same-power|static-cdn/);
     if(kind==='bits-leaderboard'){assert.equal(A.items[0].score,125);assert.equal(B.items[0].score,250);}
     if(kind==='custom-power-ups'){assert.equal(A.items[0].bits,125);assert.equal(B.items[0].bits,250);}
     if(kind==='charity'){assert.equal(A.items[0].currentAmount.value,125);assert.equal(B.items[0].currentAmount.value,250);}
     if(kind==='charity-donations'){assert.deepEqual(A.items,[{amount:{value:125,decimalPlaces:2,currency:'USD'}}]);assert.equal(B.items[0].amount.value,250);}
     if(kind==='hype-train'){assert.equal(A.items[0].allTimeHigh.total,125);assert.equal(B.items[0].allTimeHigh.total,250);}
   }
   if(route==='extension-read'){
    assert.doesNotMatch(JSON.stringify([A,B]),/PRIVATE-/);
    const list=kind==='installed'?'items':'slots';assert.equal(A[list][0].name,'Extension 501');assert.equal(B[list][0].name,'Extension 502');assert.equal(A[list][0].id,B[list][0].id);
   }
   if(route==='guest-star-read'){
    assert.doesNotMatch(JSON.stringify([A,B]),/PRIVATE-|browser_source_token|private_join_url/);
    if(kind==='settings'){assert.equal(A.settings.slotCount,3);assert.equal(B.settings.slotCount,4);}
    if(kind==='session'){assert.equal(A.session.id,B.session.id);assert.equal(A.session.guests[0].userId,'501');assert.equal(B.session.guests[0].userId,'502');}
    if(kind==='invites'){assert.equal(A.sessionId,B.sessionId);assert.equal(A.invites[0].isAudioEnabled,true);assert.equal(B.invites[0].isAudioEnabled,false);}
   }
   if(route==='moderated-channels'){assert.deepEqual(A.items,[{id:'900',login:'friend',name:'Moderated 501'}]);assert.deepEqual(B.items,[{id:'900',login:'friend',name:'Moderated 502'}]);assert.equal(A.nextCursor,'opaque-501');assert.equal(B.nextCursor,'opaque-502');}
   if(route==='catalog-read'){
     assert.doesNotMatch(JSON.stringify([A,B]),/PRIVATE-|example.test|cloudfront.net/);
     if(kind==='content-labels'){assert.equal(A.items[0].name,'Label 501');assert.equal(B.items[0].name,'Label 502');assert.equal(A.items[0].id,B.items[0].id);}
     if(kind==='cheermotes'){assert.equal(A.items[0].prefix,'Cheer 501');assert.equal(B.items[0].prefix,'Cheer 502');assert.deepEqual(A.items[0].tiers,[{id:'1',minBits:1,canCheer:true,showInBitsCard:true}]);assert.equal(A.items.length,1);}
     if(kind==='followed-channels'){assert.equal(A.items[0].name,'Followed 501');assert.equal(B.items[0].name,'Followed 502');assert.equal(A.items[0].id,B.items[0].id);}
     if(kind==='followed-streams'){assert.equal(A.items[0].name,'Live 501');assert.equal(B.items[0].name,'Live 502');assert.equal(A.items[0].id,B.items[0].id);assert.equal(A.items[0].viewerCount,3);}
   }
   if(route==='account-read'){assert.doesNotMatch(JSON.stringify([A,B]),/PRIVATE-|example.test/);if(kind==='markers'){assert.equal(A.items[0].description,'Marker 501');assert.equal(B.items[0].description,'Marker 502');assert.equal(A.items[0].id,B.items[0].id);assert.deepEqual(Object.keys(A.items[0]).sort(),['createdAt','description','id','positionSeconds','videoId']);}else{assert.deepEqual(A.items,[{id:'900',name:'Block 501',login:'blocked_viewer'}]);assert.deepEqual(B.items,[{id:'900',name:'Block 502',login:'blocked_viewer'}]);}}
   if(route==='channel-policy'){assert.equal(A.language,'hu');assert.equal(B.language,'en');assert.equal(A.brandedContent,false);assert.equal(B.brandedContent,true);}
  }
  const guestInvites=prefix+'guest-star-read?kind=invites';
  const restrictedBefore=calls.length;db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(scopes.filter(s=>!['channel:read:guest_star','user:read:broadcast'].includes(s))));
  for(const path of [guestInvites,prefix+'guest-star-read?kind=settings',prefix+'guest-star-read?kind=session',prefix+'extension-read?kind=installed'])assert.equal((await fetch(a,path,'alice')).status,403);
  assert.equal(calls.length,restrictedBefore);assert.equal((await fetch(a,prefix+'extension-read?kind=active','alice')).status,200);
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(scopes));
  revoke=true;const inviteBefore=calls.length;const revokedInvites=await fetch(a,guestInvites,'alice');assert.equal(revokedInvites.status,403);assert.equal(calls.length,inviteBefore+1);assert.doesNotMatch(await revokedInvites.text(),/collision-session|PRIVATE-/);revoke=false;
  db.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-a' AND user_id='alice'");
  const moderatedPath=prefix+'moderated-channels?kind=directory';
  assert.equal((await data(await fetch(a,moderatedPath+'&after=opaque-501','alice'))).nextCursor,null);
  for(const [mode,status] of [['429',429],['timeout',502],['duplicate',502],['self',502],['loop',502],['revoke',403]]){
   moderatedMode=mode;const previous=calls.length,res=await fetch(a,moderatedPath+(mode==='loop'?'&after=opaque-501':''),'alice');
   assert.equal(res.status,status,mode);assert.equal(calls.length,previous+1);assert.doesNotMatch(await res.text(),/Moderated 501|PRIVATE-/);
  }
  db.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-a' AND user_id='alice'");moderatedMode='ready';
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(scopes.filter(s=>s!=='user:read:moderated_channels')));
  const beforeModerated=calls.length;assert.equal((await fetch(a,moderatedPath,'alice')).status,403);assert.equal(calls.length,beforeModerated);
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(scopes));
  const followedPath=prefix+'catalog-read?kind=followed-channels',liveFollowedPath=prefix+'catalog-read?kind=followed-streams',cclPath=prefix+'catalog-read?kind=content-labels',cheersPath=prefix+'catalog-read?kind=cheermotes';
  for(const path of [followedPath,liveFollowedPath]){const next=await data(await fetch(a,path+'&after=opaque-501','alice'));assert.equal(next.nextCursor,null);}
  catalogMode='loop';for(const path of [followedPath,liveFollowedPath])assert.equal((await fetch(a,path+'&after=opaque-501','alice')).status,502);catalogMode='ready';
  for(const [mode,status] of [['429',429],['timeout',502]]){catalogMode=mode;const previous=calls.length,result=await fetch(a,followedPath,'alice');assert.equal(result.status,status);assert.doesNotMatch(await result.text(),/PRIVATE-/);assert.equal(calls.length,previous+1);}
  for(const path of [followedPath,cclPath]){catalogMode='revoke';const previous=calls.length,res=await fetch(a,path,'alice');assert.equal(res.status,403);assert.equal(calls.length,previous+1);assert.doesNotMatch(await res.text(),/501|PRIVATE-/);db.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-a' AND user_id='alice'");}
  catalogMode='ready';
  const preFollows=calls.length;db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(scopes.filter(s=>s!=='user:read:follows')));
  for(const path of [followedPath,liveFollowedPath])assert.equal((await fetch(a,path,'alice')).status,403);
  assert.equal(calls.length,preFollows);for(const path of [cclPath,cheersPath])assert.equal((await fetch(a,path,'alice')).status,200);assert.equal(calls.length,preFollows+2);
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(scopes));
  const markerPath=prefix+'account-read?kind=markers',blockPath=prefix+'account-read?kind=blocked-users';
  for(const path of [markerPath,blockPath]){const next=await data(await fetch(a,path+'&after=opaque-501','alice'));assert.equal(next.nextCursor,null);}
  accountMode='loop';for(const path of [markerPath,blockPath])assert.equal((await fetch(a,path+'&after=opaque-501','alice')).status,502);accountMode='ready';
  accountMode='foreign-video';const foreign=await fetch(a,markerPath,'alice');assert.equal(foreign.status,403);assert.doesNotMatch(await foreign.text(),/Marker 501|PRIVATE-/);
  for(const [mode,status] of [['429',429],['timeout',502]]){accountMode=mode;const previous=calls.length,result=await fetch(a,markerPath,'alice');assert.equal(result.status,status);assert.doesNotMatch(await result.text(),/PRIVATE-/);assert.equal(calls.length,previous+1);}
  accountMode='revoke';const previous=calls.length;assert.equal((await fetch(a,markerPath,'alice')).status,403);assert.equal(calls.length,previous+1,'revocation before the ownership read blocks its second hop');accountMode='ready';
  db.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-a' AND user_id='alice'");
  const beforeScope=calls.length;db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(scopes.filter(s=>!['user:read:broadcast','user:read:blocked_users'].includes(s))));
  assert.equal((await fetch(a,markerPath,'alice')).status,403);assert.equal((await fetch(a,blockPath,'alice')).status,403);assert.equal(calls.length,beforeScope);
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(scopes));
  const donationPath=prefix+'community-insights?kind=charity-donations';
  const page=await data(await fetch(a,donationPath+'&after=opaque-501','alice'));assert.equal(page.nextCursor,null);assert.equal(page.campaignId,'same-campaign');
  for(const mode of ['foreign','foreignDonation','drift']){communityMode=mode;campaignReads=0;const r=await fetch(a,donationPath,'alice');assert.equal(r.status,502,mode);assert.doesNotMatch(await r.text(),/PRIVATE-|foreign-campaign|changed-campaign/);}
  communityMode='empty';const emptyBefore=calls.length;assert.deepEqual(await data(await fetch(a,donationPath,'alice')),{items:[],nextCursor:null,campaignId:null});assert.equal(calls.length,emptyBefore+1);
  communityMode='provider403';const rejected=await fetch(a,prefix+'community-insights?kind=custom-power-ups','alice');assert.equal(rejected.status,403);assert.doesNotMatch(await rejected.text(),/PRIVATE-PROVIDER/);
  communityMode='ready';db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(scopes.filter(s=>s!=='channel:read:charity')));const scopedBefore=calls.length;assert.equal((await fetch(a,donationPath,'alice')).status,403);assert.equal(calls.length,scopedBefore);
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(scopes));
  communityMode='revoke';const revokeBefore=calls.length;assert.equal((await fetch(a,donationPath,'alice')).status,403);assert.equal(calls.length,revokeBefore+1);communityMode='ready';
  db.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-a' AND user_id='alice'");
  const cursorPath=prefix+'audience?kind=followers&after=opaque-501';
  const before=calls.length;await data(await fetch(a,cursorPath,'alice'));assert.equal(calls.length,before+1);assert.equal(calls.at(-1).url.searchParams.get('after'),'opaque-501');
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(scopes.filter(s=>s!=='moderator:read:chat_messages')));
  assert.equal((await fetch(a,prefix+'chat-actions?kind=pinned','alice')).status,403);assert.equal(calls.length,before+1);
  revoke=true;assert.equal((await fetch(a,prefix+'content-library?kind=videos','alice')).status,403);revoke=false;
  assert.equal((await fetch(a,prefix+'content-library?kind=videos','alice')).status,403);
  assert.equal(calls.length,before+2);assert.match(JSON.stringify(await data(await fetch(b,prefix+'content-library?kind=videos','bob'))),/Video 502/);
  // Repair the prior missing exact HTTP dispatch of both existing extra APIs.
  const firstAnalytics=await data(await fetch(first,prefix+'developer-analytics?kind=games','first'));assert.equal(firstAnalytics.items[0].resourceId,'123');assert.equal(calls.at(-1).token,'Bearer token-500');
  const firstLibrary=await data(await fetch(first,prefix+'content-library?kind=videos','first'));assert.match(JSON.stringify(firstLibrary),/Video 500/);assert.equal(calls.at(-1).token,'Bearer token-500');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n,0);
 }finally{globalThis.fetch=original;}
});

test('channel policy stage uses exact query and independent native-settings write opt-in',()=>{
 const flags=['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY'];
 const env=Object.fromEntries(flags.map(flag=>[flag,'enabled'])),prefix='/api/integrations/twitch/';
 for(const site of ['site-a','site-b']){
  const allowed=(route,method,query='',overrides={},preview=false)=>tenantAdministrationAllowed({...env,...overrides},site,prefix+route,method,preview,new URLSearchParams(query));
  assert.equal(allowed('channel-policy','GET','kind=settings'),true);
  for(const query of ['','kind=labels','kind=settings&kind=settings','kind=settings&after=x','kind=settings&broadcaster_id=502'])assert.equal(allowed('channel-policy','GET',query),false,query);
  for(const method of ['GET','PUT','PATCH','DELETE','HEAD','OPTIONS'])assert.equal(allowed('channel-policy-update',method),false,method);
  assert.equal(allowed('channel-policy','POST','kind=settings'),false);
  assert.equal(allowed('channel-policy-update','POST'),true);
  assert.equal(allowed('channel-policy-update','POST','broadcaster_id=502'),false);
  assert.equal(allowed('channel-policy-update','POST','',{},true),false);
  for(const flag of flags){
   assert.equal(allowed('channel-policy-update','POST','',{[flag]:'disabled'}),false,flag);
   assert.equal(allowed('channel-policy','GET','kind=settings',{[flag]:'disabled'}),flags.indexOf(flag)>=5,flag);
  }
 }
});
test('channel policy exact HTTP dispatch fences actor, observed state, scope, and uncertain provider writes',async t=>{
 const {env,fetch,db}=await fixture(t),prefix='/api/integrations/twitch/',path=prefix+'channel-policy-update';
 for(const flag of ['TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY'])env[flag]='enabled';
 Object.assign(env,{TWITCH_CLIENT_ID:'fixture-client',TWITCH_CLIENT_SECRET:'fixture-secret',TWITCH_TOKEN_ENCRYPTION_KEY:'test-encryption-key'});
 db.exec(`CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);`);
 for(const [site,user,id] of [['site-a','alice','501'],['site-b','bob','502']]){
  const access=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'token-'+id),refresh=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'refresh-'+id);
  db.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)").run('link-'+id,site,user,id,'creator'+id,access.ciphertext,access.iv,refresh.ciphertext,refresh.iv,JSON.stringify(['channel:manage:broadcast']),new Date(Date.now()+3600_000).toISOString(),new Date().toISOString());
 }
 const original=globalThis.fetch,calls=[],effects=[];let mode='ready';
 const snapshots={501:{language:'hu',delaySeconds:0,classificationLabels:[],brandedContent:false},502:{language:'en',delaySeconds:0,classificationLabels:['MatureGame'],brandedContent:true}};
 const payload=(id,patch={})=>({confirmed:true,expectedBroadcasterId:id,expectedPolicy:snapshots[id],action:'set-language',language:id==='501'?'en':'hu',...patch});
 globalThis.fetch=async (target,init={})=>{
  const u=new URL(String(target)),id=init.headers.Authorization.slice('Bearer token-'.length),observed=snapshots[id];
  assert.ok(observed);assert.equal(u.origin,'https://api.twitch.tv');assert.equal(u.pathname,'/helix/channels');assert.equal(u.searchParams.get('broadcaster_id'),id);assert.equal(init.redirect,'manual');calls.push({id,method:init.method});
  if(init.method==='GET'){
   if(mode==='revoke-read')db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
   return Response.json({data:[{broadcaster_id:id,broadcaster_language:observed.language,delay:observed.delaySeconds,content_classification_labels:observed.classificationLabels,is_branded_content:observed.brandedContent}]});
  }
  assert.equal(init.method,'PATCH');effects.push({id,body:JSON.parse(init.body)});
  if(mode==='uncertain')throw Error('connection lost');
  if(mode==='conflict')return new Response(null,{status:409});
  return new Response(null,{status:204});
 };
 try{
  for(const [host,user,id] of [[a,'alice','501'],[b,'bob','502']]){
   assert.deepEqual(await data(await fetch(host,prefix+'channel-policy?kind=settings',user)),snapshots[id]);
   assert.deepEqual(await data(await fetch(host,path,user,'POST',payload(id),{'X-Site-ID':id==='501'?'site-b':'site-a'})),{ok:true});
   assert.deepEqual(effects.at(-1),{id,body:{broadcaster_language:id==='501'?'en':'hu'}});
  }
  const pre=calls.length;
  for(const [host,user,id,headers,expected] of [[a,'bob','501',{},401],[a,'reader','501',{},403],[a,'alice','502',{},409],[a,'alice','501',{Origin:b},403]])assert.equal((await fetch(host,path,user,'POST',payload(id),headers)).status,expected);
  assert.equal(calls.length,pre);assert.equal(effects.length,2);
  assert.equal((await fetch(a,path,'alice','POST',payload('501',{expectedPolicy:{...snapshots[501],delaySeconds:2}}))).status,409);
  assert.equal(effects.length,2);
  mode='uncertain';assert.equal((await fetch(a,path,'alice','POST',payload('501'))).status,502);assert.equal(effects.length,3);
  mode='conflict';assert.equal((await fetch(a,path,'alice','POST',payload('501'))).status,409);assert.equal(effects.length,4);
  db.prepare("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-a'").run();
  assert.equal((await fetch(a,path,'alice','POST',payload('501'))).status,403);assert.equal(effects.length,4);
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(['channel:manage:broadcast']));
  mode='revoke-read';assert.equal((await fetch(a,path,'alice','POST',payload('501'))).status,403);assert.equal(effects.length,4);
  mode='ready';assert.deepEqual(await data(await fetch(b,path,'bob','POST',payload('502'))),{ok:true});assert.equal(effects.length,5);
  const audit=JSON.stringify(db.prepare('SELECT * FROM audit_log').all());assert.doesNotMatch(audit,/token-|refresh-|expectedPolicy|broadcaster_language/);
 }finally{globalThis.fetch=original;}
});
test('pinned chat write stage: only own current pin, exact actor and token, no shared-session or stale effects',async t=>{
 const {env,fetch,db}=await fixture(t),path='/api/integrations/twitch/pinned-chat-actions',read='/api/integrations/twitch/chat-actions?kind=pinned';
 const flags=['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_CHAT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_PINNED_WRITE_READY'];
 for(const f of flags.slice(0,-1))env[f]='enabled';
 const starts=new Date().toISOString(),expiry=new Date(Date.now()+3600_000).toISOString(),scopes=['moderator:manage:chat_messages'];
 const payload=(id,action='unpin',extra={})=>({confirmed:true,expectedBroadcasterId:id,action,messageId:'same-pin',expectedPinnedStartsAt:starts,expectedPinnedEndsAt:null,...(action==='update-pin'?{durationSeconds:120}:{}),...extra});
 assert.match(await(await fetch(a,'/admin/twitch','alice')).text(),/data-twitch-pinned-write-ready="disabled"/);
 assert.equal((await fetch(a,path,'alice','POST',payload('501'))).status,403);
 env.TWITCH_TENANT_MANAGEMENT_PINNED_WRITE_READY='enabled';
 for(const flag of flags)assert.equal(tenantAdministrationAllowed({...env,[flag]:'disabled'},'site-a',path,'POST'),false,flag);
 for(const method of ['GET','PUT','PATCH','DELETE','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(env,'site-a',path,method),false);
 assert.equal(tenantAdministrationAllowed(env,'site-a',path,'POST',true),false);
 assert.match(await(await fetch(a,'/admin/twitch','alice')).text(),/data-twitch-pinned-write-ready="enabled"/);
 assert.match(await(await fetch(b,'/admin/twitch','bob')).text(),/data-twitch-pinned-write-ready="enabled"/);
 for(const [who,status] of [['reader',403],['editor',403],['bob',401],['first',401]])assert.equal((await fetch(a,path,who,'POST',payload('501'))).status,status,who);
 assert.equal((await fetch(b,path,'alice','POST',payload('502'))).status,401);
 assert.equal((await fetch(a,path+'?broadcaster_id=502','alice','POST',payload('501'))).status,403);
 assert.equal((await fetch(a,'/api/integrations/twitch/chat-actions','alice','POST',payload('501'))).status,403);
 assert.equal((await fetch(a,path,'alice','POST',payload('501'),{Origin:b})).status,403);
 for(const form of [payload('501','pin'),payload('501','clear-chat'),payload('501','shoutout'),payload('501','update-pin',{durationSeconds:29}),payload('501','unpin',{durationSeconds:60}),payload('501','unpin',{expectedBroadcasterId:undefined}),payload('501','unpin',{expectedPinnedEndsAt:undefined}),payload('501','unpin',{messageId:''}),payload('501','unpin',{broadcasterId:'502'})])assert.equal((await fetch(a,path,'alice','POST',form)).status,400);
 assert.equal((await fetch(a,path,'alice','POST',payload('501','unpin',{confirmed:false}))).status,400);
 db.exec(`CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);`);
 Object.assign(env,{TWITCH_CLIENT_ID:'fixture-client',TWITCH_CLIENT_SECRET:'fixture-secret',TWITCH_TOKEN_ENCRYPTION_KEY:'test-encryption-key'});
 for(const [site,user,id] of [['site-a','alice','501'],['site-b','bob','502']]){
  const access=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'token-'+id),refresh=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'refresh-'+id);
  db.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)").run('link-'+id,site,user,id,'creator'+id,access.ciphertext,access.iv,refresh.ciphertext,refresh.iv,JSON.stringify(scopes),expiry,starts);
 }
 const original=globalThis.fetch,calls=[],effects=[];let mode='ready';
 globalThis.fetch=async (target,init={})=>{
  const url=new URL(String(target)),id=init.headers.Authorization.slice('Bearer token-'.length);calls.push({url,method:init.method,id});
  assert.equal(url.origin,'https://api.twitch.tv');assert.ok(['501','502'].includes(id));assert.equal(url.searchParams.get('broadcaster_id'),id);assert.equal(init.redirect,'manual');
  if(url.pathname!=='/helix/shared_chat/session')assert.equal(url.searchParams.get('moderator_id'),id);
  if(init.method==='GET'){
   if(url.pathname==='/helix/shared_chat/session')return Response.json({data:mode==='shared'?[{session_id:'shared-1',host_broadcaster_id:id,participants:[{broadcaster_id:id},{broadcaster_id:'900'}],created_at:starts,updated_at:starts}]:[]});
   assert.equal(url.pathname,'/helix/chat/pins');
   if(mode==='revoke-read')db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
   return Response.json({data:mode==='empty'?[]:[{broadcaster_id:mode==='foreign'?'502':id,message_id:mode==='changed'?'different-pin':'same-pin',sender_user_id:'900',sender_user_login:'viewer',sender_user_name:'Viewer '+id,pinned_by_user_id:id,pinned_by_user_login:'creator',pinned_by_user_name:'Creator '+id,message:{text:'private pinned text '+id},starts_at:mode==='replaced'?'2026-01-01T00:00:00Z':starts,ends_at:null}]});
  }
  assert.equal(url.searchParams.get('message_id'),'same-pin');effects.push({id,path:url.pathname,method:init.method,duration:url.searchParams.get('duration_seconds')});
  if(mode==='revoke-write')db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
  if(mode==='uncertain')throw Error('provider connection closed after effect');
  return new Response(null,{status:204});
 };
 try{
  for(const [host,user,id] of [[a,'alice','501'],[b,'bob','502']]){
   const pin=await data(await fetch(host,read,user));assert.equal(pin.messageId,'same-pin');assert.equal(pin.text,'private pinned text '+id);
   for(const action of ['update-pin','unpin','delete-message']){
    assert.deepEqual(await data(await fetch(host,path,user,'POST',payload(id,action),{'X-Site-ID':id==='501'?'site-b':'site-a'})),{ok:true});
    assert.deepEqual(effects.at(-1),{id,path:action==='delete-message'?'/helix/moderation/chat':'/helix/chat/pins',method:action==='update-pin'?'PATCH':'DELETE',duration:action==='update-pin'?'120':null});
    assert.equal(calls.at(-2).url.pathname,'/helix/chat/pins');assert.equal(calls.at(-3).url.pathname,'/helix/shared_chat/session');
   }
  }
  assert.equal(effects.length,6);
  const count=()=>db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n;assert.equal(count(),6);
  const providerCalls=calls.length;
  assert.equal((await fetch(a,path,'alice','POST',payload('502'))).status,409);
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(['moderator:read:chat_messages']));
  assert.equal((await fetch(a,path,'alice','POST',payload('501'))).status,403);assert.equal(calls.length,providerCalls);
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(scopes));
  for(const [m,status] of [['shared',409],['changed',409],['replaced',409],['empty',409],['foreign',502],['revoke-read',403]]){
   mode=m;const r=await fetch(a,path,'alice','POST',payload('501'));assert.equal(r.status,status,m+': '+await r.text());assert.equal(effects.length,6,m);assert.equal(count(),6,m);
  }
  db.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-a' AND user_id='alice'");
  mode='uncertain';assert.equal((await fetch(a,path,'alice','POST',payload('501'))).status,502);assert.equal(effects.length,7);assert.equal(count(),7);
  mode='revoke-write';assert.equal((await fetch(a,path,'alice','POST',payload('501'))).status,502);assert.equal(effects.length,8);assert.equal(count(),8);
  assert.equal((await fetch(a,path,'alice','POST',payload('501'))).status,403);assert.equal(effects.length,8);
  mode='ready';assert.deepEqual(await data(await fetch(b,path,'bob','POST',payload('502'))),{ok:true});assert.equal(effects.length,9);assert.equal(count(),9);
  assert.doesNotMatch(JSON.stringify(db.prepare('SELECT * FROM audit_log').all()),/same-pin|private pinned text|token-|refresh-/);
 }finally{globalThis.fetch=original;}
});

test('chat delete: exact actor, confirmation, no shared-session, audited single dispatch with uncertain result',async t=>{
 const {env,fetch,db}=await fixture(t),path='/api/integrations/twitch/chat-delete';
 const flags=['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_CHAT_WRITE_READY'];
 for(const f of flags.slice(0,-1))env[f]='enabled';
 const starts=new Date().toISOString(),expiry=new Date(Date.now()+3600_000).toISOString(),scopes=['moderator:manage:chat_messages'];
 const payload=(id,clear=false,extra={})=>({confirmed:true,expectedBroadcasterId:id,...(clear?{action:'clear-chat',confirmation:'CHAT TÖRLÉSE'}:{action:'delete-message',messageId:'exact-message'}),...extra});
 assert.equal((await fetch(a,path,'alice','POST',payload('501'))).status,403);
 env.TWITCH_TENANT_MANAGEMENT_CHAT_WRITE_READY='enabled';
 for(const flag of flags)assert.equal(tenantAdministrationAllowed({...env,[flag]:'disabled'},'site-a',path,'POST'),false,flag);
 for(const method of ['GET','PUT','PATCH','DELETE','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(env,'site-a',path,method),false);
 for(const [who,status] of [['reader',403],['editor',403],['bob',401],['first',401]])assert.equal((await fetch(a,path,who,'POST',payload('501'))).status,status,who);
 assert.equal((await fetch(a,path+'?broadcaster_id=502','alice','POST',payload('501'))).status,403);
 assert.equal((await fetch(a,'/api/integrations/twitch/chat-actions','alice','POST',payload('501'))).status,403);
 assert.equal((await fetch(a,path,'alice','POST',payload('501'),{Origin:b})).status,403);
 for(const form of [payload('501',false,{action:'unpin'}),payload('501',false,{messageId:''}),payload('501',false,{messageId:'x'.repeat(129)}),payload('501',false,{expectedBroadcasterId:undefined}),payload('501',false,{confirmed:false}),payload('501',false,{moderatorId:'502'}),payload('501',true,{confirmation:'YES'}),payload('501',true,{messageId:'exact-message'})])assert.equal((await fetch(a,path,'alice','POST',form)).status,400);
 db.exec(`CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);`);
 Object.assign(env,{TWITCH_CLIENT_ID:'fixture-client',TWITCH_CLIENT_SECRET:'fixture-secret',TWITCH_TOKEN_ENCRYPTION_KEY:'test-encryption-key'});
 for(const [site,user,id] of [['site-a','alice','501'],['site-b','bob','502']]){
  const access=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'token-'+id),refresh=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'refresh-'+id);
  db.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)").run('link-'+id,site,user,id,'creator'+id,access.ciphertext,access.iv,refresh.ciphertext,refresh.iv,JSON.stringify(scopes),expiry,starts);
 }
 const original=globalThis.fetch,calls=[],effects=[];let mode='ready';
 globalThis.fetch=async (target,init={})=>{
  const url=new URL(String(target)),id=init.headers.Authorization.slice('Bearer token-'.length);calls.push({url,method:init.method,id});
  assert.equal(url.origin,'https://api.twitch.tv');assert.ok(['501','502'].includes(id));assert.equal(url.searchParams.get('broadcaster_id'),id);assert.equal(init.redirect,'manual');
  if(url.pathname!=='/helix/shared_chat/session')assert.equal(url.searchParams.get('moderator_id'),id);
  if(init.method==='GET'){
   assert.equal(url.pathname,'/helix/shared_chat/session');
   if(mode==='revoke-read')db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
   if(mode==='read-fail')return new Response('PRIVATE-ERROR',{status:502});
   return Response.json({data:mode==='shared'?[{session_id:'shared-1',host_broadcaster_id:id,participants:[{broadcaster_id:id},{broadcaster_id:'900'}],created_at:starts,updated_at:starts}]:[]});
  }
  assert.equal(url.pathname,'/helix/moderation/chat');assert.equal(init.method,'DELETE');
  effects.push({id,messageId:url.searchParams.get('message_id')});
  if(mode==='revoke-write')db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
  if(mode==='uncertain')throw Error('PRIVATE-ERROR');
  if(mode==='rate-limit')return new Response('PRIVATE-ERROR',{status:429});
  return new Response(null,{status:204});
 };
 try{
  for(const [host,user,id] of [[a,'alice','501'],[b,'bob','502']])for(const clear of [false,true]){
   assert.deepEqual(await data(await fetch(host,path,user,'POST',payload(id,clear),{'X-Site-ID':id==='501'?'site-b':'site-a'})),{ok:true});
   assert.deepEqual(effects.at(-1),{id,messageId:clear?null:'exact-message'});
   assert.equal(calls.at(-2).url.pathname,'/helix/shared_chat/session');
  }
  const count=()=>db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n;assert.equal(effects.length,4);assert.equal(count(),4);
  const previous=calls.length;assert.equal((await fetch(a,path,'alice','POST',payload('502'))).status,409);
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(['moderator:read:chat_messages']));
  assert.equal((await fetch(a,path,'alice','POST',payload('501'))).status,403);assert.equal(calls.length,previous);
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(scopes));
  for(const [m,status] of [['shared',409],['read-fail',502],['revoke-read',403]]){mode=m;const r=await fetch(a,path,'alice','POST',payload('501'));assert.equal(r.status,status,m+': '+await r.text());assert.equal(effects.length,4);assert.equal(count(),4);}
  db.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-a' AND user_id='alice'");
  for(const [m,status] of [['rate-limit',429],['uncertain',502],['revoke-write',502]]){mode=m;const n=effects.length,r=await fetch(a,path,'alice','POST',payload('501'));assert.equal(r.status,status,m);assert.equal(effects.length,n+1);assert.equal(count(),n+1);assert.doesNotMatch(await r.text(),/PRIVATE-/);}
  assert.equal((await fetch(a,path,'alice','POST',payload('501'))).status,403);assert.equal(effects.length,7);
  assert.doesNotMatch(JSON.stringify(db.prepare('SELECT * FROM audit_log').all()),/exact-message|CHAT TÖRLÉSE|PRIVATE-|token-|refresh-/);
 }finally{globalThis.fetch=original;}
});

test('tenant AutoMod simulation: read-only exact diagnostic route, own actor and per-channel result, no mutation or private audit',async t=>{
 const {env,fetch,db}=await fixture(t),path='/api/integrations/twitch/automod-check',legacy='/api/integrations/twitch/moderation-extra';
 const flags=['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY'];
 env.TWITCH_TENANT_MANAGEMENT_READ_READY='enabled';
 const body=(id,extra={})=>({action:'check-automod',expectedBroadcasterId:id,message:' private e\u0301 sample ',...extra});
 assert.equal((await fetch(a,path,'alice','POST',body('501'))).status,403);
 env.TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY='enabled';
 for(const flag of flags)assert.equal(tenantAdministrationAllowed({...env,[flag]:'disabled'},'site-a',path,'POST',false,new URLSearchParams()),false,flag);
 assert.equal(tenantAdministrationAllowed(env,'site-a',path,'POST',false,new URLSearchParams()),true);
 for(const method of ['GET','PATCH','DELETE','PUT','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(env,'site-a',path,method),false,method);
 assert.equal(tenantAdministrationAllowed(env,'site-a',path,'POST',true,new URLSearchParams()),false);
 for(const query of ['kind=check-automod','broadcaster_id=502','message=private','after=opaque','siteId=site-b'])assert.equal((await fetch(a,path+'?'+query,'alice','POST',body('501'))).status,403);
 for(const [who,status] of [['reader',403],['editor',403],['bob',401],['first',401]])assert.equal((await fetch(a,path,who,'POST',body('501'))).status,status,who);
 assert.equal((await fetch(b,path,'alice','POST',body('502'))).status,401);
 assert.equal((await fetch(a,path,'alice','POST',body('501'),{Origin:b})).status,403);
 assert.equal((await fetch(a,path,'alice','POST',body('501'),{'Sec-Fetch-Site':'cross-site'})).status,403);
 assert.equal((await fetch(a,legacy,'alice','POST',body('501'))).status,403);
 for(const input of [body('501',{action:'suspicious-status'}),body('501',{action:'manage-held-automod'}),body('501',{confirmed:true}),body('501',{expectedBroadcasterId:undefined}),body('501',{message:' '}),body('501',{message:'x'.repeat(501)}),body('501',{message:'x\n'}),body('501',{message:['sample']}),body('501',{broadcasterId:'502'}),body('501',{messages:['sample']})])assert.equal((await fetch(a,path,'alice','POST',input)).status,400);
 db.exec(`CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);`);
 Object.assign(env,{TWITCH_CLIENT_ID:'fixture-client',TWITCH_CLIENT_SECRET:'fixture-secret',TWITCH_TOKEN_ENCRYPTION_KEY:'test-encryption-key'});
 const scope='moderation:read',now=new Date().toISOString(),expiry=new Date(Date.now()+3600_000).toISOString();
 for(const [site,user,id] of [['site-a','alice','501'],['site-b','bob','502']]){
  const access=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'token-'+id),refresh=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'refresh-'+id);
  db.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)").run('link-'+id,site,user,id,'creator'+id,access.ciphertext,access.iv,refresh.ciphertext,refresh.iv,JSON.stringify([scope]),expiry,now);
 }
 const original=globalThis.fetch,calls=[];let mode='ready';
 globalThis.fetch=async (target,init={})=>{
  const url=new URL(String(target)),id=init.headers.Authorization.slice('Bearer token-'.length),requestBody=JSON.parse(init.body);calls.push({id,requestBody});
  assert.ok(['501','502'].includes(id));assert.equal(url.href,'https://api.twitch.tv/helix/moderation/enforcements/status?broadcaster_id='+id);
  assert.equal(init.method,'POST');assert.equal(init.redirect,'manual');assert.equal(init.headers['Client-Id'],'fixture-client');assert.equal(init.headers['Content-Type'],'application/json');
  assert.deepEqual(requestBody,{data:[{msg_id:'1',msg_text:'private é sample'}]});
  if(mode==='revoke')db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
  if(mode==='scope-change')db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(['moderator:read:automod_settings']));
  if(mode==='foreign-correlation')return Response.json({data:[{msg_id:'2',is_permitted:true,private:'provider private'}]});
  if(mode==='rate-limit')return Response.json({message:'provider private'}, {status:429});
  if(mode==='provider-error')throw Error('provider private raw text');
  return Response.json({data:[{msg_id:'1',is_permitted:id==='501',private:'provider private '+id}]});
 };
 const count=()=>db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n;
 try{
  assert.deepEqual(await data(await fetch(a,path,'alice','POST',body('501'),{'X-Site-ID':'site-b'})),{permitted:true});
  assert.deepEqual(await data(await fetch(b,path,'bob','POST',body('502'),{'X-Site-ID':'site-a'})),{permitted:false});
  assert.deepEqual(calls.map(x=>x.id),['501','502']);assert.equal(count(),0);
  assert.equal((await fetch(a,path,'alice','POST',body('502'))).status,409);
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(['moderator:read:automod_settings','moderator:manage:automod_settings']));
  assert.equal((await fetch(a,path,'alice','POST',body('501'))).status,403);assert.equal(calls.length,2);
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify([scope]));
  for(const [m,status] of [['foreign-correlation',502],['rate-limit',429],['provider-error',502],['scope-change',403]]){
   mode=m;const before=calls.length,r=await fetch(a,path,'alice','POST',body('501')),response=await r.text();
   assert.equal(r.status,status,m+': '+response);assert.equal(calls.length,before+1,m);assert.doesNotMatch(response,/private|permitted|token-/);assert.equal(count(),0,m);
  }
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify([scope]));
  mode='revoke';const denied=await fetch(a,path,'alice','POST',body('501'));assert.equal(denied.status,403);assert.doesNotMatch(await denied.text(),/private|permitted|token-/);
  const before=calls.length;assert.equal((await fetch(a,path,'alice','POST',body('501'))).status,403);assert.equal(calls.length,before);
  mode='ready';assert.deepEqual(await data(await fetch(b,path,'bob','POST',body('502'))),{permitted:false});assert.equal(calls.length,before+1);
  assert.equal(count(),0);
 }finally{globalThis.fetch=original;}
});

test('tenant virtual reward routes are method-specific, use current site and never enable private debit',async t=>{
 const {env,fetch,db}=await fixture(t),base='/api/admin/chatbot/reward-';
 const reward=title=>({rewardId:'shared-id',expectedRevision:0,title,description:'Manual',cost:50,enabled:false,stock:null,cooldownSeconds:60,startsAtMs:null,endsAtMs:null,confirm:true});
 assert.equal((await fetch(a,base+'list','alice','POST',{})).status,403);
 Object.assign(env,{TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',TWITCH_MANAGED_BOT_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY:'enabled'});
 db.exec(file('scripts/pending/0043_chatbot_foundation.sql'));db.exec(file('scripts/pending/0044_chatbot_automation.sql'));db.exec(file('scripts/pending/0045_chatbot_rewards.sql'));
 db.exec("CREATE TABLE twitch_managed_bot_registrations(site_id TEXT,state TEXT); INSERT INTO twitch_managed_bot_registrations VALUES('site-default','verified')");
 for(const path of ['list','save','resolve','history']){
  assert.equal(tenantAdministrationAllowed(env,'site-a',base+path,'POST'),true);
  assert.equal(tenantAdministrationAllowed(env,'site-a',base+path,'GET'),false);
 }
 assert.equal(tenantAdministrationAllowed(env,'site-a',base+'reserve','POST'),false);
 for(const [host,user,title] of [[a,'alice','Alpha private'],[b,'bob','Beta private'],[first,'first','Owner private']]){
  assert.equal((await data(await fetch(host,base+'save',user,'POST',reward(title)))).entry.title,title);
  const own=await data(await fetch(host,base+'list',user,'POST',{}));assert.deepEqual(own.catalog.map(r=>r.title),[title]);assert.equal(own.reservationAvailable,false);
 }
 assert.equal((await fetch(a,base+'list','bob','POST',{})).status,401);
 assert.equal((await fetch(a,base+'list','reader','POST',{})).status,403);
 assert.equal((await fetch(a,base+'list?siteId=site-b','alice','POST',{})).status,400);
 assert.equal((await fetch(a,base+'save','alice','POST',reward('forged'),{Origin:b})).status,403);
 assert.equal((await fetch(a,base+'reserve','alice','POST',{})).status,403);
 env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY='disabled';assert.equal((await fetch(a,base+'list','alice','POST',{})).status,403);
 assert.equal(db.prepare('SELECT count(*) n FROM chatbot_reward_catalog').get().n,3);
 assert.equal(db.prepare('SELECT count(*) n FROM chatbot_loyalty_ledger').get().n,0);
});

test('shoutout and audited cost review routes have independent exact tenant stage boundaries',()=>{
 const flags=['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_CHAT_WRITE_READY'];
 const env=Object.fromEntries(flags.map(f=>[f,'enabled']));
 const path='/api/integrations/twitch/shoutout',q=new URLSearchParams('kind=target&query=creator_1');
 assert.equal(tenantAdministrationAllowed(env,'site-a',path,'GET',false,q),true);
 assert.equal(tenantAdministrationAllowed(env,'site-b',path,'POST'),true);
 for(const f of flags){const off={...env,[f]:'disabled'};assert.equal(tenantAdministrationAllowed(off,'site-a',path,'GET',false,q),false,f);assert.equal(tenantAdministrationAllowed(off,'site-b',path,'POST'),false,f);}
 for(const bad of ['', 'kind=target', 'kind=target&query=Creator', 'kind=target&query=', 'kind=target&query=%20creator','kind=target&query=a&query=b','kind=target&kind=target&query=a','kind=target&query=a&siteId=site-b','kind=other&query=a'])assert.equal(tenantAdministrationAllowed(env,'site-a',path,'GET',false,new URLSearchParams(bad)),false,bad);
 assert.equal(tenantAdministrationAllowed(env,'site-a',path,'POST',false,q),false);
 assert.equal(tenantAdministrationAllowed(env,'site-a',path,'GET',true,q),false);
 for(const method of ['PATCH','PUT','DELETE','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(env,'site-a',path,method,false,q),false);
 const oauth={...env,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:'enabled'},scope=['moderator:manage:shoutouts'];
 assert.equal(tenantTwitchOAuthScopesAllowed(oauth,'site-a',scope,true),true);
 assert.equal(tenantTwitchOAuthScopesAllowed(oauth,'site-a',scope,false),false);
 for(const f of [...flags,'TWITCH_TENANT_MANAGEMENT_OAUTH_READY'])assert.equal(tenantTwitchOAuthScopesAllowed({...oauth,[f]:'disabled'},'site-a',scope,true),false,f);
 const botFlags=['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY','TWITCH_MANAGED_BOT_COST_HOLD_REVIEW_SCHEMA_READY'];
 const bot=Object.fromEntries(botFlags.map(f=>[f,'enabled']));
 for(const action of ['managed-cost-holds','managed-cost-availability','managed-cost-review']){
  const p='/api/admin/chatbot/'+action;
  assert.equal(tenantAdministrationAllowed(bot,'site-a',p,'POST'),true);
  for(const f of botFlags)assert.equal(tenantAdministrationAllowed({...bot,[f]:'disabled'},'site-a',p,'POST'),false,f);
  for(const method of ['GET','PUT','PATCH','DELETE','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(bot,'site-a',p,method),false);
  assert.equal(tenantAdministrationAllowed(bot,'site-a',p,'POST',false,new URLSearchParams('siteId=site-b')),false);
  assert.equal(tenantAdministrationAllowed(bot,'site-a',p,'POST',true),false);
  assert.equal(tenantAdministrationAllowed(bot,'site-a',p+'/foreign','POST'),false);
 }
});

test('tenant Shoutout exact public target lookup and confirmed own-channel dispatch are independently fenced',async t=>{
 const {env,fetch,db}=await fixture(t),path='/api/integrations/twitch/shoutout',read=path+'?kind=target&query=friend';
 const flags=['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_CHAT_WRITE_READY'];
 const scope='moderator:manage:shoutouts',payload=(id,extra={})=>({confirmed:true,expectedBroadcasterId:id,action:'shoutout',targetLogin:'friend',targetBroadcasterId:'900',...extra});
 for(const flag of flags.slice(0,-1))env[flag]='enabled';
 assert.equal((await fetch(a,read,'alice')).status,403);assert.equal((await fetch(a,path,'alice','POST',payload('501'))).status,403);
 env.TWITCH_TENANT_MANAGEMENT_CHAT_WRITE_READY='enabled';
 for(const flag of flags){
  const disabled={...env,[flag]:'disabled'};assert.equal(tenantAdministrationAllowed(disabled,'site-a',path,'GET',false,new URL(read,a).searchParams),false,flag);assert.equal(tenantAdministrationAllowed(disabled,'site-a',path,'POST'),false,flag);
  assert.equal(tenantTwitchOAuthScopesAllowed({...disabled,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:'enabled'},'site-a',[scope],true),false,flag);
 }
 assert.equal(tenantTwitchOAuthScopesAllowed({...env,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:'enabled'},'site-a',[scope],true),true);
 assert.equal(tenantTwitchOAuthScopesAllowed(env,'site-a',[scope],true),false);
 for(const q of ['','kind=target','kind=other&query=friend','kind=target&query=Friend','kind=target&query=a%20b','kind=target&query=friend&query=friend','kind=target&query=friend&after=x','kind=target&query=friend&broadcaster_id=502'])assert.equal((await fetch(a,path+'?'+q,'alice')).status,403,q);
 for(const [who,status] of [['reader',403],['editor',403],['bob',401],['first',401]]){assert.equal((await fetch(a,read,who)).status,status);assert.equal((await fetch(a,path,who,'POST',payload('501'))).status,status);}
 assert.equal((await fetch(b,read,'alice')).status,401);
 assert.equal((await fetch(a,path+'?x=1','alice','POST',payload('501'))).status,403);
 assert.equal((await fetch(a,path,'alice','POST',payload('501'),{Origin:b})).status,403);
 for(const form of [payload('501',{confirmed:false}),payload('501',{expectedBroadcasterId:undefined}),payload('501',{action:'clear-chat'}),payload('501',{targetLogin:'Friend'}),payload('501',{targetLogin:'https://evil.test'}),payload('501',{targetBroadcasterId:'wrong'}),payload('501',{moderatorId:'502'})])assert.equal((await fetch(a,path,'alice','POST',form)).status,400);
 db.exec(`CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);`);
 Object.assign(env,{TWITCH_CLIENT_ID:'fixture-client',TWITCH_CLIENT_SECRET:'fixture-secret',TWITCH_TOKEN_ENCRYPTION_KEY:'test-encryption-key'});
 const now=new Date().toISOString(),expiry=new Date(Date.now()+3600_000).toISOString();
 for(const [site,user,id] of [['site-a','alice','501'],['site-b','bob','502']]){
  const access=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'token-'+id),refresh=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'refresh-'+id);
  db.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)").run('link-'+id,site,user,id,'creator'+id,access.ciphertext,access.iv,refresh.ciphertext,refresh.iv,JSON.stringify([scope]),expiry,now);
 }
 const original=globalThis.fetch,calls=[],effects=[];let mode='ready';const auditCount=()=>db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n;
 globalThis.fetch=async (target,init={})=>{
  const u=new URL(String(target)),id=init.headers.Authorization.slice('Bearer token-'.length);assert.ok(['501','502'].includes(id));assert.equal(u.origin,'https://api.twitch.tv');assert.equal(init.redirect,'manual');calls.push({path:u.pathname,id,method:init.method});
  if(u.pathname==='/helix/users'){
   assert.equal(init.method,'GET');assert.deepEqual(Object.fromEntries(u.searchParams),{login:'friend'});
   if(mode==='revoke-read')db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
   const targetId=mode==='changed'?'901':mode==='self'?id:'900';
   return Response.json({data:mode==='empty'?[]:[{id:targetId,login:mode==='foreign-login'?'wrong':'friend',display_name:'Friend seen by '+id,broadcaster_type:'affiliate',created_at:now,profile_image_url:'https://static-cdn.jtvnw.net/jtv_user_pictures/friend.png',email:'PRIVATE-EMAIL'}]});
  }
  if(u.pathname==='/helix/shared_chat/session'){assert.equal(init.method,'GET');assert.deepEqual(Object.fromEntries(u.searchParams),{broadcaster_id:id});return Response.json({data:mode==='shared'?[{session_id:'shared-1',host_broadcaster_id:id,participants:[{broadcaster_id:id},{broadcaster_id:'900'}],created_at:now,updated_at:now}]:[]});}
  assert.equal(u.pathname,'/helix/chat/shoutouts');assert.equal(init.method,'POST');assert.deepEqual(Object.fromEntries(u.searchParams),{from_broadcaster_id:id,to_broadcaster_id:'900',moderator_id:id});assert.equal(init.body,undefined);effects.push(id);
  if(mode==='revoke-write')db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
  if(mode==='uncertain')throw Error('PRIVATE-PROVIDER-FAILURE');
  if(mode==='cooldown')return new Response('PRIVATE-PROVIDER-REJECTED',{status:429});
  return new Response(null,{status:204});
 };
 try{
  for(const [host,user,id] of [[a,'alice','501'],[b,'bob','502']]){
   const target=await data(await fetch(host,read,user));assert.deepEqual(target,{id:'900',login:'friend',name:'Friend seen by '+id});
   const before=calls.length;assert.deepEqual(await data(await fetch(host,path,user,'POST',payload(id),{'X-Site-ID':id==='501'?'site-b':'site-a'})),{ok:true});
   assert.deepEqual(calls.slice(before),[{path:'/helix/users',id,method:'GET'},{path:'/helix/shared_chat/session',id,method:'GET'},{path:'/helix/chat/shoutouts',id,method:'POST'}]);assert.equal(effects.at(-1),id);
  }
  assert.equal(auditCount(),2);const before=calls.length;
  assert.equal((await fetch(a,path,'alice','POST',payload('502'))).status,409);
  assert.equal((await fetch(a,path,'alice','POST',payload('501',{targetBroadcasterId:'501'}))).status,400);
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run('[]');
  assert.equal((await fetch(a,read,'alice')).status,403);assert.equal((await fetch(a,path,'alice','POST',payload('501'))).status,403);assert.equal(calls.length,before);
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify([scope]));
  for(const [m,status] of [['changed',409],['empty',409],['self',409],['foreign-login',502],['shared',409],['revoke-read',403]]){mode=m;const r=await fetch(a,path,'alice','POST',payload('501'));assert.equal(r.status,status,m+': '+await r.text());assert.equal(effects.length,2,m);assert.equal(auditCount(),2,m);}
  db.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-a' AND user_id='alice'");
  mode='self';assert.equal(await data(await fetch(a,read,'alice')),null);mode='empty';assert.equal(await data(await fetch(a,read,'alice')),null);
  for(const [m,status] of [['cooldown',429],['uncertain',502],['revoke-write',502]]){mode=m;const r=await fetch(a,path,'alice','POST',payload('501'));assert.equal(r.status,status);assert.doesNotMatch(await r.text(),/PRIVATE-/);}
  assert.deepEqual(effects,['501','502','501','501','501']);assert.equal(auditCount(),5);
  assert.equal((await fetch(a,path,'alice','POST',payload('501'))).status,403);mode='ready';assert.deepEqual(await data(await fetch(b,path,'bob','POST',payload('502'))),{ok:true});assert.equal(auditCount(),6);
  assert.doesNotMatch(JSON.stringify(db.prepare('SELECT user_id,action,entity_type,entity_id,metadata_json FROM audit_log').all()),/friend|900|PRIVATE-|token-|refresh-/);
 }finally{globalThis.fetch=original;}
});

test('tenant Raid start and own current pending cancellation have exact target, account, grant and effect fences',async t=>{
 const {env,fetch,db}=await fixture(t),path='/api/integrations/twitch/raid',read=path+'?kind=target&query=friend';
 const flags=['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_MEDIA_WRITE_READY'];
 const scope='channel:manage:raids',start=(id,extra={})=>({confirmed:true,expectedBroadcasterId:id,action:'start-raid',targetLogin:'friend',targetBroadcasterId:'900',...extra}),cancel=(id,extra={})=>({confirmed:true,expectedBroadcasterId:id,action:'cancel-raid',confirmation:'RAID TÖRLÉSE',...extra});
 for(const flag of flags.slice(0,-1))env[flag]='enabled';
 assert.equal((await fetch(a,read,'alice')).status,403);assert.equal((await fetch(a,path,'alice','POST',start('501'))).status,403);
 env.TWITCH_TENANT_MANAGEMENT_MEDIA_WRITE_READY='enabled';
 for(const flag of flags){
  const disabled={...env,[flag]:'disabled'};assert.equal(tenantAdministrationAllowed(disabled,'site-a',path,'GET',false,new URL(read,a).searchParams),false,flag);assert.equal(tenantAdministrationAllowed(disabled,'site-a',path,'POST'),false,flag);
  assert.equal(tenantTwitchOAuthScopesAllowed({...disabled,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:'enabled'},'site-a',[scope],true),false,flag);
 }
 assert.equal(tenantTwitchOAuthScopesAllowed({...env,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:'enabled'},'site-a',[scope],true),true);
 assert.equal(tenantTwitchOAuthScopesAllowed(env,'site-a',[scope],true),false);
 for(const q of ['','kind=target','kind=active&query=friend','kind=target&query=Friend','kind=target&query=a%20b','kind=target&query=friend&query=friend','kind=target&query=friend&after=x','kind=target&query=friend&broadcaster_id=502'])assert.equal((await fetch(a,path+'?'+q,'alice')).status,403,q);
 for(const [who,status] of [['reader',403],['editor',403],['bob',401],['first',401]]){assert.equal((await fetch(a,read,who)).status,status);assert.equal((await fetch(a,path,who,'POST',start('501'))).status,status);assert.equal((await fetch(a,path,who,'POST',cancel('501'))).status,status);}
 assert.equal((await fetch(b,read,'alice')).status,401);
 assert.equal((await fetch(a,path+'?x=1','alice','POST',start('501'))).status,403);
 assert.equal((await fetch(a,path,'alice','POST',cancel('501'),{Origin:b})).status,403);
 for(const form of [start('501',{confirmed:false}),start('501',{expectedBroadcasterId:undefined}),start('501',{action:'shoutout'}),start('501',{targetLogin:'Friend'}),start('501',{targetLogin:'https://evil.test'}),start('501',{targetBroadcasterId:'wrong'}),start('501',{from_broadcaster_id:'502'}),cancel('501',{confirmation:undefined}),cancel('501',{confirmation:'yes'}),cancel('501',{targetBroadcasterId:'900'}),cancel('501',{expectedBroadcasterId:undefined})])assert.equal((await fetch(a,path,'alice','POST',form)).status,400);
 db.exec(`CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);`);
 Object.assign(env,{TWITCH_CLIENT_ID:'fixture-client',TWITCH_CLIENT_SECRET:'fixture-secret',TWITCH_TOKEN_ENCRYPTION_KEY:'test-encryption-key'});
 const now=new Date().toISOString(),expiry=new Date(Date.now()+3600_000).toISOString();
 for(const [site,user,id] of [['site-a','alice','501'],['site-b','bob','502']]){
  const access=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'token-'+id),refresh=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'refresh-'+id);
  db.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)").run('link-'+id,site,user,id,'creator'+id,access.ciphertext,access.iv,refresh.ciphertext,refresh.iv,JSON.stringify([scope]),expiry,now);
 }
 const original=globalThis.fetch,calls=[],effects=[];let mode='ready';const auditCount=()=>db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n;
 globalThis.fetch=async (target,init={})=>{
  const u=new URL(String(target)),id=init.headers.Authorization.slice('Bearer token-'.length);assert.ok(['501','502'].includes(id));assert.equal(u.origin,'https://api.twitch.tv');assert.equal(init.redirect,'manual');calls.push({path:u.pathname,id,method:init.method});
  if(u.pathname==='/helix/users'){
   assert.equal(init.method,'GET');assert.deepEqual(Object.fromEntries(u.searchParams),{login:'friend'});
   if(mode==='revoke-read')db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
   if(mode==='scope-read')db.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-a'");
   const targetId=mode==='changed'?'901':mode==='self'?id:'900';
   return Response.json({data:mode==='empty'?[]:[{id:targetId,login:mode==='foreign-login'?'wrong':'friend',display_name:'Friend seen by '+id,broadcaster_type:'affiliate',created_at:now,profile_image_url:'https://static-cdn.jtvnw.net/jtv_user_pictures/friend.png',email:'PRIVATE-EMAIL'}]});
  }
  if(u.pathname==='/helix/shared_chat/session'){assert.equal(init.method,'GET');assert.deepEqual(Object.fromEntries(u.searchParams),{broadcaster_id:id});return Response.json({data:mode==='shared'?[{session_id:'shared-1',host_broadcaster_id:id,participants:[{broadcaster_id:id},{broadcaster_id:'900'}],created_at:now,updated_at:now}]:[]});}
  assert.equal(u.pathname,'/helix/raids');assert.ok(['POST','DELETE'].includes(init.method));assert.deepEqual(Object.fromEntries(u.searchParams),init.method==='POST'?{from_broadcaster_id:id,to_broadcaster_id:'900'}:{broadcaster_id:id});assert.equal(init.body,undefined);effects.push({id,method:init.method});
  if(mode==='revoke-write')db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
  if(mode==='uncertain')throw Error('PRIVATE-PROVIDER-FAILURE');
  if(mode==='cooldown')return new Response('PRIVATE-PROVIDER-REJECTED',{status:429});
  if(mode==='already-pending')return new Response('PRIVATE-ALREADY-PENDING',{status:409});
  if(mode==='no-pending')return new Response('PRIVATE-NONE',{status:404});
  return init.method==='POST'?Response.json({data:[{created_at:mode==='malformed'?'December 2026':now,is_mature:false,private:'PRIVATE-PROVIDER'}]}):new Response(null,{status:204});
 };
 try{
  for(const [host,user,id] of [[a,'alice','501'],[b,'bob','502']]){
   const target=await data(await fetch(host,read,user));assert.deepEqual(target,{id:'900',login:'friend',name:'Friend seen by '+id});assert.equal(auditCount(),id==='501'?0:2);
   const before=calls.length;assert.deepEqual(await data(await fetch(host,path,user,'POST',start(id),{'X-Site-ID':id==='501'?'site-b':'site-a'})),{ok:true,status:'pending',createdAt:now});
   assert.deepEqual(calls.slice(before),[{path:'/helix/users',id,method:'GET'},{path:'/helix/shared_chat/session',id,method:'GET'},{path:'/helix/raids',id,method:'POST'}]);assert.deepEqual(effects.at(-1),{id,method:'POST'});
   const beforeCancel=calls.length;assert.deepEqual(await data(await fetch(host,path,user,'POST',cancel(id))),{ok:true,status:'canceled'});assert.deepEqual(calls.slice(beforeCancel),[{path:'/helix/raids',id,method:'DELETE'}]);assert.deepEqual(effects.at(-1),{id,method:'DELETE'});
  }
  assert.equal(auditCount(),4);const before=calls.length;
  assert.equal((await fetch(a,path,'alice','POST',start('502'))).status,409);assert.equal((await fetch(a,path,'alice','POST',cancel('502'))).status,409);assert.equal((await fetch(a,path,'alice','POST',start('501',{targetBroadcasterId:'501'}))).status,400);
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run('[]');
  assert.equal((await fetch(a,read,'alice')).status,403);assert.equal((await fetch(a,path,'alice','POST',start('501'))).status,403);assert.equal((await fetch(a,path,'alice','POST',cancel('501'))).status,403);assert.equal(calls.length,before);
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify([scope]));
  for(const [m,status] of [['changed',409],['empty',409],['self',409],['foreign-login',502],['shared',409],['scope-read',403],['revoke-read',403]]){
   mode=m;const r=await fetch(a,path,'alice','POST',start('501'));assert.equal(r.status,status,m+': '+await r.text());assert.equal(effects.length,4,m);assert.equal(auditCount(),4,m);
   if(m==='scope-read')db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify([scope]));
  }
  db.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-a' AND user_id='alice'");
  mode='self';assert.equal(await data(await fetch(a,read,'alice')),null);mode='empty';assert.equal(await data(await fetch(a,read,'alice')),null);
  for(const [m,form,status] of [['already-pending',start('501'),409],['no-pending',cancel('501'),404],['cooldown',start('501'),429],['malformed',start('501'),502],['uncertain',cancel('501'),502],['revoke-write',cancel('501'),502]]){mode=m;const r=await fetch(a,path,'alice','POST',form);assert.equal(r.status,status,m);assert.doesNotMatch(await r.text(),/PRIVATE-/);}
  assert.equal(effects.length,10);assert.equal(auditCount(),10);
  assert.equal((await fetch(a,path,'alice','POST',cancel('501'))).status,403);mode='ready';assert.deepEqual(await data(await fetch(b,path,'bob','POST',cancel('502'))),{ok:true,status:'canceled'});assert.equal(auditCount(),11);
  assert.doesNotMatch(JSON.stringify(db.prepare('SELECT user_id,action,entity_type,entity_id,metadata_json FROM audit_log').all()),/friend|900|PRIVATE-|token-|refresh-|RAID TÖRLÉSE/);
 }finally{globalThis.fetch=original;}
});

test('held AutoMod Worker stages exact own callback, inbox, optional scope and confirmed review on two tenants',async t=>{
 const {env,db,fetch}=await fixture(t),{createHmac}=await import('node:crypto'),{TWITCH_AUTOMOD_REVIEW_TYPES,deriveTwitchAutoModReviewSecret,reviewCallback}=await import('../src/core/twitch-automod-review-eventsub.ts');
 const path='/api/integrations/twitch/automod-review',scope='moderator:manage:automod',flags=['TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_MODERATION_WRITE_READY','TWITCH_AUTOMOD_REVIEW_ENABLED'];
 Object.assign(env,Object.fromEntries(flags.map(x=>[x,'enabled'])),{TWITCH_TENANT_MANAGEMENT_OAUTH_READY:'enabled',TWITCH_CLIENT_ID:'fixture-client',TWITCH_CLIENT_SECRET:'fixture-secret',TWITCH_TOKEN_ENCRYPTION_KEY:'fixture-long-encryption-key-for-held-automod',TWITCH_EVENTSUB_SECRET:'fixture-secret-for-eventsub'});
 db.exec("CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT)");
 db.exec(file('scripts/pending/0052_twitch_automod_review.sql'));
 const now=Date.now(),stamp=new Date(now).toISOString();
 for(const [site,user,id,origin] of [['site-a','alice','501',a],['site-b','bob','502',b]]){
  const access=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'token-'+id),refresh=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'refresh-'+id);
  db.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)").run('conn-'+id,site,user,id,'creator'+id,access.ciphertext,access.iv,refresh.ciphertext,refresh.iv,JSON.stringify([scope]),new Date(now+3600000).toISOString(),stamp);
  for(const [index,type] of TWITCH_AUTOMOD_REVIEW_TYPES.entries()){const gen='00000000-0000-4000-8000-000000000'+id.slice(1)+index;
   db.prepare('INSERT INTO twitch_automod_review_subscriptions VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(site,type,'conn-'+id,id,'sub-'+id+'-'+index,gen,reviewCallback(origin,gen),'enabled',now-1000,now-1000,0);
  }
 }
 const signed=async(site,id,origin,delivery,callbackOrigin=origin)=>{const type=TWITCH_AUTOMOD_REVIEW_TYPES[0],gen='00000000-0000-4000-8000-000000000'+id.slice(1)+'0',callback=reviewCallback(origin,gen),secret=await deriveTwitchAutoModReviewSecret(env,site,type,gen),body=JSON.stringify({subscription:{id:'sub-'+id+'-0',type,version:'2',status:'enabled',condition:{broadcaster_user_id:id,moderator_user_id:id},transport:{method:'webhook',callback}},event:{message_id:'colliding-provider-message',broadcaster_user_id:id,user_id:'900',held_at:new Date(now-50).toISOString(),reason:'automod',automod:{category:'aggression',level:3,boundaries:[]},message:{text:'Private held '+id+' <img src=x>',fragments:[]}}});
  return worker.fetch(new Request(reviewCallback(callbackOrigin,gen),{method:'POST',headers:{'Twitch-Eventsub-Message-Id':delivery,'Twitch-Eventsub-Message-Timestamp':stamp,'Twitch-Eventsub-Message-Signature':'sha256='+createHmac('sha256',secret).update(delivery+stamp+body).digest('hex'),'Twitch-Eventsub-Message-Type':'notification','Twitch-Eventsub-Subscription-Type':type,'Twitch-Eventsub-Subscription-Version':'2'},body}),env,{});
 };
 assert.equal(tenantTwitchOAuthScopesAllowed(env,'site-a',[scope],true),true);
 assert.equal(tenantTwitchOAuthScopesAllowed(env,'site-b',[scope],false),false);
 for(const flag of flags){env[flag]='disabled';assert.equal((await fetch(a,path,'alice')).status,403,flag);assert.equal((await signed('site-a','501',a,'off-'+flag)).status,404,flag);assert.equal(tenantTwitchOAuthScopesAllowed(env,'site-a',[scope],true),false,flag);env[flag]='enabled';}
 assert.match(await (await fetch(a,'/admin/twitch','alice')).text(),/data-twitch-automod-review-ready="enabled"/);
 for(const user of ['reader','editor'])assert.equal((await fetch(a,path,user)).status,403);
 assert.equal((await fetch(a,path,'bob')).status,401);assert.equal((await fetch(a,path+'?siteId=site-b','alice')).status,403);assert.equal((await fetch(a,path,'alice','PUT',{})).status,403);
 assert.equal((await signed('site-a','501',a,'wrong-host',b)).status,403);
 assert.equal((await signed('site-a','501',a,'same-delivery')).status,204);assert.equal((await signed('site-b','502',b,'same-delivery')).status,204);
 const ra=await fetch(a,path,'alice'),rb=await fetch(b,path,'bob');assert.match(ra.headers.get('Cache-Control'),/no-store/);
 const A=await data(ra),B=await data(rb);assert.equal(A.canReview,true);assert.equal(B.canReview,true);assert.equal(A.items.length,1);assert.equal(B.items.length,1);assert.match(A.items[0].text,/Private held 501/);assert.match(B.items[0].text,/Private held 502/);assert.notEqual(A.items[0].reviewId,B.items[0].reviewId);
 const decision={action:'decide',confirmed:true,expectedBroadcasterId:'501',reviewId:A.items[0].reviewId,decision:'ALLOW'};
 assert.equal((await fetch(a,path,'alice','POST',{...decision,expectedBroadcasterId:'502'})).status,409);
 assert.equal((await fetch(a,path,'alice','POST',{...decision,reviewId:B.items[0].reviewId})).status,409);
 assert.equal((await fetch(a,path,'alice','POST',decision,{Origin:b})).status,403);
 const original=globalThis.fetch;let writes=[];globalThis.fetch=async (target,init={})=>{const url=new URL(String(target)),headers=new Headers(init.headers);
  if(url.origin==='https://id.twitch.tv'&&url.pathname==='/oauth2/validate')return Response.json({client_id:env.TWITCH_CLIENT_ID,login:'creator501',user_id:'501',scopes:[scope],expires_in:3600});
  assert.equal(url.origin,'https://api.twitch.tv');assert.equal(url.pathname,'/helix/moderation/automod/message');assert.equal(init.method,'POST');assert.equal(headers.get('Authorization'),'Bearer token-501');const body=JSON.parse(init.body);assert.deepEqual(body,{user_id:'501',msg_id:'colliding-provider-message',action:'ALLOW'});writes.push(body);return new Response(null,{status:204});
 };t.after(()=>globalThis.fetch=original);
 const approved=await data(await fetch(a,path,'alice','POST',decision));assert.equal(approved.status,'approved');assert.equal(writes.length,1);
 assert.equal((await fetch(a,path,'alice','POST',decision)).status,409);assert.equal(writes.length,1);
 assert.equal((await data(await fetch(b,path,'bob'))).items[0].text,B.items[0].text);
});

test('community draft target discovery and suspicious status exact tenant stage boundaries',()=>{
 const flags=['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY','TWITCH_MANAGED_BOT_SCHEMA_READY'];
 const bot=Object.fromEntries(flags.map(f=>[f,'enabled'])), path='/api/admin/chatbot/community-queue-targets';
 assert.equal(tenantAdministrationAllowed(bot,'site-a',path,'GET'),true);
 for(const f of flags)assert.equal(tenantAdministrationAllowed({...bot,[f]:'disabled'},'site-a',path,'GET'),false,f);
 for(const method of ['POST','PUT','PATCH','DELETE','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(bot,'site-a',path,method),false,method);
 assert.equal(tenantAdministrationAllowed(bot,'site-a',path,'GET',false,new URLSearchParams('siteId=site-b')),false);
 assert.equal(tenantAdministrationAllowed(bot,'site-a',path,'GET',true),false);
 const twFlags=[...flags.slice(0,3),'TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_MODERATION_WRITE_READY'];
 const tw=Object.fromEntries(twFlags.map(f=>[f,'enabled'])),sus='/api/integrations/twitch/suspicious-status',q=new URLSearchParams('kind=target&query=viewer_1');
 assert.equal(tenantAdministrationAllowed(tw,'site-a',sus,'GET',false,q),true);
 assert.equal(tenantAdministrationAllowed(tw,'site-b',sus,'POST'),true);
 for(const f of twFlags){assert.equal(tenantAdministrationAllowed({...tw,[f]:'disabled'},'site-a',sus,'GET',false,q),false,f);assert.equal(tenantAdministrationAllowed({...tw,[f]:'disabled'},'site-b',sus,'POST'),false,f);}
 for(const raw of ['','kind=target&query=Viewer','kind=target&query=viewer&siteId=site-b','kind=target&query=v&query=w'])assert.equal(tenantAdministrationAllowed(tw,'site-a',sus,'GET',false,new URLSearchParams(raw)),false,raw);
 assert.equal(tenantAdministrationAllowed(tw,'site-a',sus,'POST',false,q),false);
 for(const method of ['PUT','PATCH','DELETE','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(tw,'site-a',sus,method,false,q),false,method);
});

test('expanded catalog, account mutation and staged community lifecycle exact Worker admission',()=>{
 const botFlags=['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY','TWITCH_MANAGED_BOT_SCHEMA_READY'];
 const bot=Object.fromEntries(botFlags.map(f=>[f,'enabled'])),life='/api/admin/chatbot/community-queue-lifecycle';
 for(const method of ['GET','POST']){assert.equal(tenantAdministrationAllowed(bot,'site-a',life,method),true);for(const f of botFlags)assert.equal(tenantAdministrationAllowed({...bot,[f]:'disabled'},'site-a',life,method),false);}
 for(const method of ['PUT','DELETE','PATCH','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(bot,'site-a',life,method),false);
 assert.equal(tenantAdministrationAllowed(bot,'site-a',life,'GET',false,new URLSearchParams('siteId=site-b')),false);
 const flags=[...botFlags.slice(0,3),'TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY'];
 const env=Object.fromEntries(flags.map(f=>[f,'enabled'])),base='/api/integrations/twitch/',allowed=(route,method,q='',config=env)=>tenantAdministrationAllowed(config,'site-a',base+route,method,false,new URLSearchParams(q));
 const valid=['kind=chat-color','kind=channel-teams','kind=own-profile','kind=top-games','kind=top-games&after=cursor','kind=emote-sets&query=123_abc','kind=games&query=12','kind=team&query=42','kind=check-subscription&query=42','kind=search-channels&query=hello','kind=search-channels&query=hello&after=page','kind=released-extension&query=ext-public','kind=extension-live-channels&query=ext-public','kind=extension-live-channels&query=ext-public&after=opaque'];
 for(const q of valid){assert.equal(allowed('catalog-read','GET',q),true,q);assert.equal(allowed('catalog-read','POST',q),false,q);assert.equal(allowed('catalog-read','GET',q,{...env,TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY:'disabled'}),false,q);}
 for(const q of ['kind=chat-color&query=42','kind=channel-teams&after=cursor','kind=games','kind=games&query=game','kind=games&query=42&siteId=site-b','kind=games&query=42&query=41','kind=check-subscription&query=42&after=x','kind=emote-sets&query=a%20b','kind=top-games&after=','kind=search-channels&query=%20hello','kind=search-channels&query=a','kind=search-channels&query=abc&after=x&after=y','kind=own-profile&broadcaster_id=502','kind=released-extension','kind=released-extension&query=ext-public&after=opaque','kind=released-extension&query=ext-public&query=other','kind=extension-live-channels&query=https://evil.test','kind=extension-live-channels&query=ext-public&after=','kind=extension-live-channels&query=ext-public&after=x&after=y','kind=extension-live-channels&query=ext-public&actor=42'])assert.equal(allowed('catalog-read','GET',q),false,q);
 for(const route of ['account-update','extension-update','guest-star-update']){
  assert.equal(allowed(route,'POST'),true);
  for(const f of flags)assert.equal(allowed(route,'POST','',{...env,[f]:'disabled'}),false,f);
  for(const method of ['GET','PATCH','PUT','DELETE','HEAD','OPTIONS'])assert.equal(allowed(route,method),false);
  assert.equal(allowed(route,'POST','siteId=site-b'),false);
  assert.equal(tenantAdministrationAllowed(env,'site-a',base+route,'POST',true),false);
 }
 assert.equal(allowed('authorization-read','GET','kind=own'),true);
 for(const q of ['','kind=own&user_id=100','kind=own&siteId=site-b','kind=own&kind=own','kind=other','kind=own&after=x'])assert.equal(allowed('authorization-read','GET',q),false,q);
 for(const method of ['POST','PATCH','PUT','DELETE','HEAD','OPTIONS'])assert.equal(allowed('authorization-read',method,'kind=own'),false);
 assert.equal(allowed('authorization-read','GET','kind=own',{...env,TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY:'disabled'}),false);
 assert.equal(allowed('account-blocks','GET','kind=target&query=friend'),true);
 assert.equal(allowed('account-blocks','POST'),true);
 for(const q of ['','kind=target','kind=target&query=Friend','kind=target&query=friend&after=x','kind=target&query=x&query=y','kind=target&query=friend&siteId=site-b'])assert.equal(allowed('account-blocks','GET',q),false,q);
 for(const method of ['PATCH','PUT','DELETE','HEAD','OPTIONS'])assert.equal(allowed('account-blocks',method),false);
 for(const f of flags){assert.equal(allowed('account-blocks','GET','kind=target&query=friend',{...env,[f]:'disabled'}),false,f);assert.equal(allowed('account-blocks','POST','',{...env,[f]:'disabled'}),false,f);}
 assert.equal(allowed('account-blocks','POST','kind=target&query=friend'),false);
 const videoEnv={...env,TWITCH_TENANT_MANAGEMENT_MEDIA_WRITE_READY:'enabled'};
 assert.equal(allowed('vod-delete','GET','kind=target&query=7001',videoEnv),true);
 assert.equal(allowed('vod-delete','POST','',videoEnv),true);
 for(const q of ['','kind=target','kind=target&query=0','kind=target&query=7001,7002','kind=target&query=7001&after=x','kind=target&query=7001&siteId=site-b'])assert.equal(allowed('vod-delete','GET',q,videoEnv),false,q);
 for(const method of ['PATCH','PUT','DELETE','HEAD','OPTIONS'])assert.equal(allowed('vod-delete',method,'',videoEnv),false);
 for(const f of [...flags.filter(f=>f!=='TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY'),'TWITCH_TENANT_MANAGEMENT_MEDIA_WRITE_READY']){assert.equal(allowed('vod-delete','GET','kind=target&query=7001',{...videoEnv,[f]:'disabled'}),false,f);assert.equal(allowed('vod-delete','POST','',{...videoEnv,[f]:'disabled'}),false,f);}
 assert.equal(allowed('vod-delete','POST','kind=target&query=7001',videoEnv),false);
 assert.equal(tenantTwitchOAuthScopesAllowed({...videoEnv,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:'enabled'},'site-a',['channel:manage:videos'],true),true);
 assert.equal(tenantTwitchOAuthScopesAllowed({...videoEnv,TWITCH_TENANT_MANAGEMENT_MEDIA_WRITE_READY:'disabled',TWITCH_TENANT_MANAGEMENT_OAUTH_READY:'enabled'},'site-a',['channel:manage:videos'],true),false);
 const consent={...env,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:'enabled'};
 for(const scope of ['channel:manage:extensions','channel:manage:guest_star','user:manage:blocked_users']){
  assert.equal(tenantTwitchOAuthScopesAllowed(consent,'site-a',[scope],true),true);
  assert.equal(tenantTwitchOAuthScopesAllowed(consent,'site-b',[scope],true),true);
  assert.equal(tenantTwitchOAuthScopesAllowed(consent,'site-a',[scope],false),false);
  for(const f of [...flags,'TWITCH_TENANT_MANAGEMENT_OAUTH_READY'])assert.equal(tenantTwitchOAuthScopesAllowed({...consent,[f]:'disabled'},'site-a',[scope],true),false,f);
  assert.equal(tenantTwitchOAuthScopesAllowed(consent,'site-a',[scope,'user:edit:broadcast'],true),false);
 }
});

test('suspicious status reaches exact full Worker dispatcher on two tenants and never authorizes foreign role or target',async t=>{
 const {env,fetch,db}=await fixture(t),path='/api/integrations/twitch/suspicious-status',read=path+'?kind=target&query=friend';
 const flags=['TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_MODERATION_WRITE_READY'];
 for(const f of flags)env[f]='enabled';
 db.exec(`CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);`);
 Object.assign(env,{TWITCH_CLIENT_ID:'fixture-client',TWITCH_CLIENT_SECRET:'fixture-secret',TWITCH_TOKEN_ENCRYPTION_KEY:'test-encryption-key'});
 const now=new Date().toISOString(),expiry=new Date(Date.now()+3600_000).toISOString(),scope='moderator:manage:suspicious_users';
 for(const [site,user,id] of [['site-a','alice','501'],['site-b','bob','502']]){
  const access=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'token-'+id),refresh=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'refresh-'+id);
  db.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)").run('link-'+id,site,user,id,'creator'+id,access.ciphertext,access.iv,refresh.ciphertext,refresh.iv,JSON.stringify([scope]),expiry,now);
 }
 const original=globalThis.fetch,effects=[],calls=[];let revoke=false;
 globalThis.fetch=async (target,init={})=>{
  const u=new URL(String(target)),id=init.headers.Authorization.slice('Bearer token-'.length),method=init.method;assert.ok(['501','502'].includes(id));assert.equal(u.origin,'https://api.twitch.tv');assert.equal(init.redirect,'manual');calls.push([id,u.pathname,method]);
  if(u.pathname==='/helix/users'){assert.equal(method,'GET');assert.deepEqual(Object.fromEntries(u.searchParams),{login:'friend'});if(revoke)db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");return Response.json({data:[{id:'900',login:'friend',display_name:'Friend seen by '+id,broadcaster_type:'affiliate',created_at:now,profile_image_url:'https://static-cdn.jtvnw.net/jtv_user_pictures/friend.png',email:'PRIVATE-EMAIL'}]});}
  if(u.pathname==='/helix/shared_chat/session'){assert.equal(method,'GET');assert.deepEqual(Object.fromEntries(u.searchParams),{broadcaster_id:id});return Response.json({data:[]});}
  assert.equal(u.pathname,'/helix/moderation/suspicious_users');assert.equal(method,'POST');assert.deepEqual(Object.fromEntries(u.searchParams),{broadcaster_id:id,moderator_id:id});assert.deepEqual(JSON.parse(init.body),{user_id:'900',status:'ACTIVE_MONITORING'});effects.push(id);
  return Response.json({data:[{broadcaster_id:id,moderator_id:id,user_id:'900',status:'ACTIVE_MONITORING',types:['PRIVATE-SUSPICION']}]});
 };t.after(()=>globalThis.fetch=original);
 const payload=id=>({confirmed:true,expectedBroadcasterId:id,action:'suspicious-status',targetLogin:'friend',targetUserId:'900',status:'ACTIVE_MONITORING'});
 for(const [host,user,id] of [[a,'alice','501'],[b,'bob','502']]){
  assert.deepEqual(await data(await fetch(host,read,user)),{id:'900',login:'friend',name:'Friend seen by '+id});
  assert.deepEqual(await data(await fetch(host,path,user,'POST',payload(id))),{status:'ACTIVE_MONITORING'});
 }
 assert.deepEqual(effects,['501','502']);const n=calls.length;
 assert.equal((await fetch(a,path,'alice','POST',payload('502'))).status,409);
 assert.equal((await fetch(a,read,'bob')).status,401);assert.equal((await fetch(a,read,'reader')).status,403);
 assert.equal((await fetch(a,read+'&siteId=site-b','alice')).status,403);assert.equal(calls.length,n);
 revoke=true;assert.equal((await fetch(a,path,'alice','POST',payload('501'))).status,403);assert.deepEqual(effects,['501','502']);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n,2);
});

test('community lifecycle disabled is a neutral exact scoped read and cannot mutate through the Worker',async t=>{
 const {env,fetch,db}=await fixture(t),route='/api/admin/chatbot/community-queue-lifecycle';
 env.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY='enabled';env.TWITCH_MANAGED_BOT_SCHEMA_READY='enabled';
 for(const [host,user] of [[a,'alice'],[b,'bob']]){
  const projection=await data(await fetch(host,route,user));assert.equal(projection.code,'disabled');assert.equal(projection.target,null);
  const r=await fetch(host,route,user,'POST',{action:'next',confirmed:true,channelId:'100',roundId:'same',bindingVersion:'a'.repeat(64)});assert.equal(r.status,409,await r.text());
 }
 assert.equal((await fetch(a,route,'bob')).status,401);assert.equal((await fetch(a,route,'reader')).status,403);
 assert.equal((await fetch(a,route+'?siteId=site-b','alice')).status,403);assert.equal((await fetch(a,route,'alice','POST',{},{Origin:b})).status,403);
 assert.equal(db.prepare('SELECT count(*) n FROM audit_log').get().n,0);
});

test('native extension and Stream Together confirmed writes reach exact Worker dispatch, current own state and independent tenant fences',async t=>{
 const {env,fetch,db}=await fixture(t),prefix='/api/integrations/twitch/',ext=prefix+'extension-update',guest=prefix+'guest-star-update';
 const flags=['TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY'];for(const f of flags)env[f]='enabled';
 db.exec(`CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);`);
 Object.assign(env,{TWITCH_CLIENT_ID:'fixture-client',TWITCH_CLIENT_SECRET:'fixture-secret',TWITCH_TOKEN_ENCRYPTION_KEY:'test-encryption-key'});
 const now=new Date().toISOString(),expiry=new Date(Date.now()+3600_000).toISOString(),scopeA=['channel:manage:extensions','channel:manage:guest_star'],scopeB=['user:edit:broadcast','channel:manage:guest_star'];
 for(const [site,user,id,scopes] of [['site-a','alice','501',scopeA],['site-b','bob','502',scopeB]]){
  const access=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'token-'+id),refresh=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'refresh-'+id);
  db.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)").run('link-'+id,site,user,id,'creator'+id,access.ciphertext,access.iv,refresh.ciphertext,refresh.iv,JSON.stringify(scopes),expiry,now);
 }
 const originals={isModeratorSendLiveEnabled:false,slotCount:3,isBrowserSourceAudioEnabled:true,groupLayout:'TILED'};
 const own=(id)=>({slot:{active:true,id:'same-old-extension',version:'1.0',name:'Private extension '+id},settings:{...originals},session:null,invites:[]});
 const states={'501':own('501'),'502':own('502')},calls=[],effects=[];let race='';
 const rawSettings=s=>({is_moderator_send_live_enabled:s.isModeratorSendLiveEnabled,slot_count:s.slotCount,is_browser_source_audio_enabled:s.isBrowserSourceAudioEnabled,group_layout:s.groupLayout,browser_source_token:'PRIVATE-token'});
 const rawSession=id=>({id:'colliding-session',guests:[{slot_id:'0',user_id:id,is_live:false,volume:100,assigned_at:now,audio:{is_host_enabled:true,is_guest_enabled:true,is_available:true},video:{is_host_enabled:true,is_guest_enabled:true,is_available:true}}]});
 const slotData=s=>({panel:{'1':s.slot,'2':{active:false},'3':{active:false}},overlay:{'1':{active:false}},component:{'1':{active:false},'2':{active:false}}});
 const original=globalThis.fetch;
 globalThis.fetch=async (target,init={})=>{
  const u=new URL(String(target)),id=init.headers.Authorization.slice('Bearer token-'.length),method=init.method,s=states[id];assert.ok(s);assert.equal(u.origin,'https://api.twitch.tv');assert.equal(init.redirect,'manual');calls.push([id,u.pathname,method]);
  if(method==='GET'){
   if(race==='revoke'){race='';db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");}
   if(race==='stage'){race='';env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='disabled';}
   if(u.pathname==='/helix/users/extensions'){assert.equal(u.search,'');return Response.json({data:slotData(s)});}
   if(u.pathname==='/helix/users/extensions/list'){assert.equal(u.search,'');return Response.json({data:[{id:'same-old-extension',version:'2.0',name:'Private installed '+id,can_activate:true,type:['panel']}]});}
   if(u.pathname==='/helix/guest_star/invites'){assert.deepEqual(Object.fromEntries(u.searchParams),{broadcaster_id:id,moderator_id:id,session_id:'colliding-session'});assert.ok(s.session);return Response.json({data:s.invites});}
   assert.deepEqual(Object.fromEntries(u.searchParams),{broadcaster_id:id,moderator_id:id});
   if(u.pathname==='/helix/guest_star/channel_settings')return Response.json({data:[rawSettings(s.settings)]});
   assert.equal(u.pathname,'/helix/guest_star/session');return Response.json({data:s.session?[s.session]:[]});
  }
  effects.push([id,u.pathname,method]);
  if(race==='unknown'){race='';env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='disabled';}
  if(race==='network'){race='';throw Error('PRIVATE-provider-diagnostic');}
  if(u.pathname==='/helix/users/extensions'){
   assert.equal(method,'PUT');assert.equal(u.search,'');const body=JSON.parse(init.body);assert.deepEqual(Object.keys(body),['data']);assert.deepEqual(Object.keys(body.data),['panel']);assert.deepEqual(Object.keys(body.data.panel),['1']);const wanted=body.data.panel['1'];
   s.slot=wanted.active?{...wanted,name:'Private new '+id}:{active:false};return Response.json({data:{panel:{'1':s.slot}}});
  }
  if(u.pathname==='/helix/guest_star/invites'){assert.deepEqual(Object.fromEntries(u.searchParams),{broadcaster_id:id,moderator_id:id,session_id:'colliding-session',guest_id:'777'});if(method==='POST')s.invites=[{user_id:'777',invited_at:now,status:'INVITED',is_audio_enabled:true,is_video_enabled:true,is_audio_available:true,is_video_available:true}];else{assert.equal(method,'DELETE');s.invites=[];}return new Response(null,{status:204});}
  if(u.pathname==='/helix/guest_star/slot'){
    const base={broadcaster_id:id,moderator_id:id,session_id:'colliding-session'};
    if(method==='POST'){assert.deepEqual(Object.fromEntries(u.searchParams),{...base,guest_id:'888',slot_id:'1'});s.session.guests.push({...s.session.guests[0],slot_id:'1',user_id:'888'});}
    else if(method==='PATCH'){assert.deepEqual(Object.fromEntries(u.searchParams),{...base,source_slot_id:'1',destination_slot_id:'2'});for(const row of s.session.guests){if(row.slot_id==='1')row.slot_id='2';else if(row.slot_id==='2')row.slot_id='1';}}
    else{assert.equal(method,'DELETE');assert.deepEqual(Object.fromEntries(u.searchParams),{...base,guest_id:'888',slot_id:'1',should_reinvite_guest:String(id==='502')});s.session.guests=s.session.guests.filter(r=>r.slot_id!=='1');}return new Response(null,{status:204});
  }
  if(u.pathname==='/helix/guest_star/slot_settings'){assert.equal(method,'PATCH');assert.deepEqual(Object.fromEntries(u.searchParams),{broadcaster_id:id,moderator_id:id,session_id:'colliding-session',slot_id:'2',is_audio_enabled:'false'});s.session.guests.find(r=>r.slot_id==='2').audio.is_host_enabled=false;return new Response(null,{status:204});}
  assert.equal(u.searchParams.get('broadcaster_id'),id);assert.equal(u.searchParams.has('moderator_id'),false);
  if(u.pathname==='/helix/guest_star/channel_settings'){assert.equal(method,'PATCH');assert.deepEqual(Object.fromEntries(u.searchParams),{broadcaster_id:id});const body=JSON.parse(init.body);assert.deepEqual(body,{slot_count:4});s.settings.slotCount=4;return new Response(null,{status:204});}
  assert.equal(u.pathname,'/helix/guest_star/session');
  if(method==='POST'){assert.deepEqual(Object.fromEntries(u.searchParams),{broadcaster_id:id});assert.equal(s.session,null);s.session=rawSession(id);return Response.json({data:[s.session]});}
  assert.equal(method,'DELETE');assert.deepEqual(Object.fromEntries(u.searchParams),{broadcaster_id:id,session_id:'colliding-session'});assert.ok(s.session);const prior=s.session;s.session=null;return Response.json({data:[prior]});
 };
 try{
  const replacement=id=>({confirmed:true,action:'update-extension',expectedBroadcasterId:id,update:{kind:'panel',slot:1,expected:{id:'same-old-extension',version:'1.0'},operation:{type:'replace',id:'same-old-extension',version:'2.0'}}});
  const settings=id=>({confirmed:true,expectedBroadcasterId:id,action:'update-settings',expectedSettings:{...originals},slotCount:4});
  const create=id=>({confirmed:true,expectedBroadcasterId:id,action:'create-session',expectedSessionId:null});
  const end=id=>({confirmed:true,expectedBroadcasterId:id,action:'end-session',expectedSessionId:'colliding-session'});
  for(const [path,payload] of [[ext,replacement('501')],[guest,settings('501')]]){
   for(const [who,status] of [['reader',403],['editor',403],['bob',401],['first',401]])assert.equal((await fetch(a,path,who,'POST',payload)).status,status);
   for(const f of flags){env[f]='disabled';assert.equal((await fetch(a,path,'alice','POST',payload)).status,403,f);env[f]='enabled';}
   assert.equal((await fetch(a,path+'?siteId=site-b','alice','POST',payload)).status,403);
   assert.equal((await fetch(a,path,'alice','POST',payload,{Origin:b})).status,403);
   assert.equal((await fetch(a,path,'alice','POST',{...payload,confirmed:false})).status,400);
   assert.equal((await fetch(a,path,'alice','POST',{...payload,expectedBroadcasterId:'502'})).status,409);
   const {expectedBroadcasterId,...noActor}=payload;assert.equal((await fetch(a,path,'alice','POST',noActor)).status,400);
   assert.equal((await fetch(a,path,'alice','POST',{...payload,siteId:'site-b'})).status,400);
  }
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(['user:read:broadcast','channel:read:guest_star']));
  assert.equal((await fetch(a,ext,'alice','POST',replacement('501'))).status,403);assert.equal((await fetch(a,guest,'alice','POST',settings('501'))).status,403);assert.equal(calls.length,0);
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(scopeA));
  race='revoke';assert.equal((await fetch(a,ext,'alice','POST',replacement('501'))).status,403);assert.equal(effects.length,0);db.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-a' AND user_id='alice'");
  race='stage';assert.equal((await fetch(a,guest,'alice','POST',settings('501'))).status,403);assert.equal(effects.length,0);env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='enabled';
  for(const [host,user,id,other] of [[a,'alice','501','502'],[b,'bob','502','501']]){
   const peer=structuredClone(states[other]);
   assert.deepEqual(await data(await fetch(host,ext,user,'POST',replacement(id))),{ok:true});assert.equal(states[id].slot.version,'2.0');
   assert.equal((await fetch(host,ext,user,'POST',replacement(id))).status,409);
   assert.deepEqual(await data(await fetch(host,guest,user,'POST',settings(id))),{ok:true});assert.equal(states[id].settings.slotCount,4);
   assert.equal((await fetch(host,guest,user,'POST',settings(id))).status,409);
   assert.deepEqual(await data(await fetch(host,guest,user,'POST',create(id))),{ok:true});assert.ok(states[id].session);
   assert.equal((await fetch(host,guest,user,'POST',create(id))).status,409);
   assert.equal((await fetch(host,guest,user,'POST',{...end(id),expectedSessionId:'foreign-session'})).status,409);
   assert.deepEqual(await data(await fetch(host,guest,user,'POST',end(id))),{ok:true});assert.equal(states[id].session,null);
   assert.equal((await fetch(host,guest,user,'POST',end(id))).status,409);assert.deepEqual(states[other],peer);
  }
  assert.equal(effects.length,8);
  const deactivate={...replacement('501'),update:{kind:'panel',slot:1,expected:{id:'same-old-extension',version:'2.0'},operation:{type:'deactivate'}}};
  race='unknown';const unknown=await fetch(a,ext,'alice','POST',deactivate);assert.equal(unknown.status,502);assert.equal((await unknown.json()).error.code,'TWITCH_EXTRA_RESULT_UNCONFIRMED');assert.equal(effects.length,9);assert.equal(states['501'].slot.active,false);env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='enabled';
  race='network';const network=await fetch(b,guest,'bob','POST',create('502'));assert.equal(network.status,502);assert.doesNotMatch(await network.text(),/PRIVATE/);assert.equal(effects.length,10);
  const audits=db.prepare('SELECT user_id,action,entity_id,metadata_json FROM audit_log').all();assert.equal(audits.length,10);assert.ok(audits.every(row=>row.entity_id===(row.user_id==='alice'?'site-a:501':'site-b:502')&&row.metadata_json==='{}'));assert.doesNotMatch(JSON.stringify(audits),/same-(?:old|new)-extension|colliding-session|PRIVATE|token-|refresh-/);
  for(const id of ['501','502']){states[id].session=rawSession(id);states[id].session.guests.push({...states[id].session.guests[0],slot_id:'1',user_id:'888'});states[id].invites=[{user_id:'777',invited_at:now,status:'INVITED',is_audio_enabled:true,is_video_enabled:true,is_audio_available:true,is_video_available:true}];}
  const removeInvite=id=>({confirmed:true,expectedBroadcasterId:id,action:'delete-invite',expectedSessionId:'colliding-session',guestId:'777',expectedInvitedAt:now});
  const removeSlot=id=>({confirmed:true,expectedBroadcasterId:id,action:'delete-slot',expectedSessionId:'colliding-session',guestId:'888',slotId:'1',expectedAssignedAt:now,shouldReinviteGuest:id==='502'});
  for(const [host,user,id,other] of [[a,'alice','501','502'],[b,'bob','502','501']]){
    const peer=structuredClone(states[other]),count=effects.length;
    for(const payload of [{...removeInvite(id),expectedInvitedAt:'2020-01-01T00:00:00Z'},{...removeInvite(id),expectedSessionId:'foreign-session'},{...removeSlot(id),guestId:'777'},{...removeSlot(id),expectedAssignedAt:'2020-01-01T00:00:00Z'}])assert.equal((await fetch(host,guest,user,'POST',payload)).status,409);
    for(const payload of [{...removeSlot(id),slotId:'0'},{...removeInvite(id),guestId:id},{...removeInvite(id),unexpected:true},{...removeSlot(id),shouldReinviteGuest:'true'}])assert.equal((await fetch(host,guest,user,'POST',payload)).status,400);
    assert.equal(effects.length,count);
    assert.deepEqual(await data(await fetch(host,guest,user,'POST',removeInvite(id))),{ok:true});
    assert.equal((await fetch(host,guest,user,'POST',removeInvite(id))).status,409);
    assert.deepEqual(await data(await fetch(host,guest,user,'POST',removeSlot(id))),{ok:true});
    assert.equal((await fetch(host,guest,user,'POST',removeSlot(id))).status,409);
    assert.equal(effects.length,count+2);assert.deepEqual(states[other],peer);
  }
  const removalAudits=db.prepare("SELECT entity_id,metadata_json FROM audit_log WHERE action IN ('integration.twitch.guest_star.delete-invite_requested','integration.twitch.guest_star.delete-slot_requested')").all();assert.equal(removalAudits.length,4);assert.ok(removalAudits.every(r=>['site-a:501','site-b:502'].includes(r.entity_id)&&r.metadata_json==='{}'));
  for(const [host,user,id,other] of [[a,'alice','501','502'],[b,'bob','502','501']]){
    const peer=structuredClone(states[other]),count=effects.length,base={confirmed:true,expectedBroadcasterId:id,expectedSessionId:'colliding-session'},source={guestId:'888',assignedAt:now};
    const invite={...base,action:'send-invite',guestId:'777'},assign={...base,action:'assign-slot',guestId:'888',slotId:'1',expectedSlotCount:4},move={...base,action:'move-slot',sourceSlotId:'1',destinationSlotId:'2',expectedSource:source,expectedDestination:null,expectedSlotCount:4},media={...base,action:'update-slot-settings',slotId:'2',expectedSource:source,field:'isAudioEnabled',expectedValue:true};
    assert.equal((await fetch(host,guest,user,'POST',{...invite,guestId:id})).status,400);
    assert.deepEqual(await data(await fetch(host,guest,user,'POST',invite)),{ok:true});assert.equal((await fetch(host,guest,user,'POST',invite)).status,409);
    assert.equal((await fetch(host,guest,user,'POST',{...assign,expectedSlotCount:3})).status,409);
    assert.deepEqual(await data(await fetch(host,guest,user,'POST',assign)),{ok:true});assert.equal((await fetch(host,guest,user,'POST',assign)).status,409);
    assert.equal((await fetch(host,guest,user,'POST',{...move,expectedDestination:{guestId:'999',assignedAt:now}})).status,409);
    assert.equal((await fetch(host,guest,user,'POST',{...move,destinationSlotId:'0'})).status,400);
    assert.deepEqual(await data(await fetch(host,guest,user,'POST',move)),{ok:true});assert.equal((await fetch(host,guest,user,'POST',move)).status,409);
    assert.equal((await fetch(host,guest,user,'POST',{...media,expectedValue:false})).status,409);
    assert.deepEqual(await data(await fetch(host,guest,user,'POST',media)),{ok:true});assert.equal((await fetch(host,guest,user,'POST',media)).status,409);
    assert.equal(effects.length,count+4);assert.deepEqual(states[other],peer);
  }
  const placementAudits=db.prepare("SELECT metadata_json FROM audit_log WHERE action IN ('integration.twitch.guest_star.send-invite_requested','integration.twitch.guest_star.assign-slot_requested','integration.twitch.guest_star.move-slot_requested','integration.twitch.guest_star.update-slot-settings_requested')").all();assert.equal(placementAudits.length,8);assert.ok(placementAudits.every(r=>r.metadata_json==='{}'));
 }finally{globalThis.fetch=original;}
});

test('Bits Power-up management reaches real Worker dispatcher: staged owner grant, two tenants, exact generation and single provider effect',async t=>{
 const {env,fetch,db}=await fixture(t),prefix='/api/integrations/twitch/',read=prefix+'power-up-read?kind=manageable',write=prefix+'power-up-update';
 const flags=['TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY'];for(const f of flags)env[f]='enabled';
 Object.assign(env,{TWITCH_CLIENT_ID:'fixture-client',TWITCH_CLIENT_SECRET:'fixture-secret',TWITCH_TOKEN_ENCRYPTION_KEY:'test-encryption-key'});
 db.exec(`CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);`);
 const scope='channel:manage:power_ups',now=new Date().toISOString(),expiry=new Date(Date.now()+3600_000).toISOString();
 const settings=(title,bits=100)=>({title,bits,prompt:'',backgroundColor:'#9147ff',enabled:false,userInputRequired:false,maxPerStream:null,maxPerUserPerStream:null,cooldownSeconds:null,paused:false});
 const provider=(id,r)=>({broadcaster_id:id,id:r.id,title:r.title,bits:r.bits,prompt:r.prompt,background_color:r.backgroundColor,is_enabled:r.enabled,is_user_input_required:r.userInputRequired,max_per_stream_setting:{is_enabled:false,max_per_stream:0},max_per_user_per_stream_setting:{is_enabled:false,max_per_user_per_stream:0},global_cooldown_setting:{is_enabled:false,global_cooldown_seconds:0},is_paused:false,private:'PRIVATE-provider-info'});
 const states={},calls=[],effects=[];let race='';
 for(const [site,user,id] of [['site-a','alice','501'],['site-b','bob','502']]){const at=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'token-'+id),rt=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,'refresh-'+id);db.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)").run('link-'+id,site,user,id,'owner'+id,at.ciphertext,at.iv,rt.ciphertext,rt.iv,JSON.stringify([scope]),expiry,now);states[id]=[{id:'same-power',...settings('Owner '+id)}];}
 const original=globalThis.fetch;globalThis.fetch=async (target,init={})=>{
  const u=new URL(String(target)),id=init.headers.Authorization.slice('Bearer token-'.length),method=init.method,rows=states[id];assert.ok(rows);assert.equal(u.origin,'https://api.twitch.tv');assert.equal(u.pathname,'/helix/bits/custom_power_ups');assert.equal(u.searchParams.get('broadcaster_id'),id);assert.equal(init.redirect,'manual');calls.push([id,method]);
  if(method==='GET'){
   if(race==='revoke'){race='';db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");}if(race==='stage'){race='';env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='disabled';}
   const target=u.searchParams.get('id');if(target)assert.equal(u.searchParams.get('only_manageable_rewards'),'true');return Response.json({data:rows.filter(r=>!target||r.id===target).map(r=>provider(id,r))});
  }
  effects.push([id,method]);assert.equal(u.searchParams.has('only_manageable_rewards'),false);assert.ok(db.prepare('SELECT count(*) n FROM audit_log WHERE entity_id=?').get((id==='501'?'site-a':'site-b')+':'+id).n);
  if(race==='network'){race='';throw Error('PRIVATE-provider-diagnostic');}
  if(method==='POST'){const body=JSON.parse(init.body);assert.equal(body.is_enabled,false);const row={id:'created-power',...settings(body.title,body.bits)};rows.push(row);return Response.json({data:[provider(id,row)]});}
  const ix=rows.findIndex(r=>r.id===u.searchParams.get('id'));assert.ok(ix>=0);if(method==='DELETE'){rows.splice(ix,1);return new Response(null,{status:204});}
  assert.equal(method,'PATCH');const body=JSON.parse(init.body);assert.deepEqual(body,{bits:450});rows[ix].bits=450;return Response.json({data:[provider(id,rows[ix])]});
 };
 try{
  const body=(id)=>({confirmed:true,expectedBroadcasterId:id,expectedConnectionId:'link-'+id,action:'update',id:'same-power',expected:settings('Owner '+id),settings:settings('Owner '+id,450)});
  for(const [who,status] of [['reader',403],['editor',403],['bob',401],['first',401]])assert.equal((await fetch(a,write,who,'POST',body('501'))).status,status);
  for(const flag of flags){env[flag]='disabled';assert.equal((await fetch(a,read,'alice')).status,403);assert.equal((await fetch(a,write,'alice','POST',body('501'))).status,403);env[flag]='enabled';}
  assert.equal((await fetch(a,read+'&id=same-power','alice')).status,403);assert.equal((await fetch(a,write+'?siteId=site-b','alice','POST',body('501'))).status,403);assert.equal((await fetch(a,write,'alice','POST',body('501'),{Origin:b})).status,403);
  assert.equal((await fetch(a,write,'alice','POST',{...body('501'),expectedConnectionId:'link-502'})).status,409);assert.equal((await fetch(a,write,'alice','POST',{...body('501'),confirmed:false})).status,400);assert.equal(calls.length,0);
  db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(['bits:read']));assert.equal((await fetch(a,write,'alice','POST',body('501'))).status,403);db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify([scope]));
  race='revoke';assert.equal((await fetch(a,write,'alice','POST',body('501'))).status,403);assert.equal(effects.length,0);db.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-a' AND user_id='alice'");race='stage';assert.equal((await fetch(a,read,'alice')).status,403);env.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY='enabled';
  for(const [host,user,id,other] of [[a,'alice','501','502'],[b,'bob','502','501']]){const peer=structuredClone(states[other]);assert.deepEqual(await data(await fetch(host,read,user)),{items:states[id],broadcasterId:id,connectionId:'link-'+id});const change=await data(await fetch(host,write,user,'POST',body(id)));assert.deepEqual(change,{ok:true,item:{id:'same-power',...settings('Owner '+id,450)}});assert.equal((await fetch(host,write,user,'POST',body(id))).status,409);const base={confirmed:true,expectedBroadcasterId:id,expectedConnectionId:'link-'+id},create={...base,action:'create',settings:settings('New '+id,150)};assert.deepEqual(await data(await fetch(host,write,user,'POST',create)),{ok:true,item:{id:'created-power',...create.settings}});assert.deepEqual(await data(await fetch(host,write,user,'POST',{...base,action:'delete',id:'created-power',expected:create.settings})),{ok:true});assert.deepEqual(states[other],peer);}
  assert.equal(effects.length,6);race='network';const fail=await fetch(a,write,'alice','POST',{confirmed:true,expectedBroadcasterId:'501',expectedConnectionId:'link-501',action:'delete',id:'same-power',expected:settings('Owner 501',450)});assert.equal(fail.status,502);assert.doesNotMatch(await fail.text(),/PRIVATE/);assert.equal(effects.length,7);assert.equal(states['501'].length,1);
  const audits=db.prepare('SELECT user_id,action,entity_id,metadata_json FROM audit_log').all();assert.equal(audits.length,7);assert.ok(audits.every(row=>row.entity_id===(row.user_id==='alice'?'site-a:501':'site-b:502')&&row.metadata_json==='{}'));assert.doesNotMatch(JSON.stringify(audits),/same-power|created-power|PRIVATE|Owner|token-/);
 }finally{globalThis.fetch=original;}
});

test("named counter review-only route exposes disabled status but no write or broad tenant query",async t=>{
 const {fetch,env}=await fixture(t);env.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY="enabled";
 const route="/api/admin/chatbot/named-counters";
 assert.equal(tenantAdministrationAllowed(env,"site-a",route,"GET"),true);
 assert.equal(tenantAdministrationAllowed(env,"site-a",route,"POST"),false);
 assert.equal((await fetch(a,route,"alice")).status,503);
 assert.equal((await fetch(a,route,"bob")).status,401);
 assert.equal((await fetch(a,route,"reader")).status,403);
 assert.equal((await fetch(a,route,"alice","POST",{})).status,403);
 assert.equal(tenantAdministrationAllowed(env,"site-a",route,"GET",false,new URLSearchParams("counter=wins")),true);
 for(const q of ["counter=wins&counter=again","counter=../../x","siteId=site-b"])assert.equal(tenantAdministrationAllowed(env,"site-a",route,"GET",false,new URLSearchParams(q)),false,q);
 const on={...env,TWITCH_MANAGED_BOT_NAMED_COUNTER_READY:"enabled"};
 assert.equal(tenantAdministrationAllowed(on,"site-a",route,"POST"),true);
 assert.equal(tenantAdministrationAllowed(on,"site-a",route,"POST",false,new URLSearchParams("counter=wins")),false);
 for(const method of ["DELETE","PATCH","PUT","HEAD","OPTIONS"])assert.equal(tenantAdministrationAllowed(on,"site-a",route,method),false);
});


test('manual own private whisper is exact chat-write and extra-read staged, separate targeted OAuth scope',()=>{
 const flags=['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_TENANT_MANAGEMENT_READ_READY','TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY','TWITCH_TENANT_MANAGEMENT_WRITE_READY','TWITCH_TENANT_MANAGEMENT_CHAT_WRITE_READY'];
 const env=Object.fromEntries(flags.map(f=>[f,'enabled'])),path='/api/integrations/twitch/whisper-send',q=new URLSearchParams('kind=target&query=recipient');
 assert.equal(tenantAdministrationAllowed(env,'site-a',path,'GET',false,q),true);assert.equal(tenantAdministrationAllowed(env,'site-a',path,'POST'),true);
 for(const flag of flags){const off={...env,[flag]:'disabled'};assert.equal(tenantAdministrationAllowed(off,'site-a',path,'GET',false,q),false);assert.equal(tenantAdministrationAllowed(off,'site-a',path,'POST'),false);}
 for(const raw of ['','kind=target','kind=target&query=Recipient','kind=target&query=a&query=b','kind=target&query=a&actor=42','kind=target&query=a&after=cursor'])assert.equal(tenantAdministrationAllowed(env,'site-a',path,'GET',false,new URLSearchParams(raw)),false);
 assert.equal(tenantAdministrationAllowed(env,'site-a',path,'POST',false,q),false);for(const method of ['PATCH','PUT','DELETE','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(env,'site-a',path,method,false,q),false);
 const oauth={...env,TWITCH_TENANT_MANAGEMENT_OAUTH_READY:'enabled'},scope=['user:manage:whispers'];
 assert.equal(tenantTwitchOAuthScopesAllowed(oauth,'site-a',scope,true),true);assert.equal(tenantTwitchOAuthScopesAllowed(oauth,'site-a',scope,false),false);
 for(const flag of [...flags,'TWITCH_TENANT_MANAGEMENT_OAUTH_READY'])assert.equal(tenantTwitchOAuthScopesAllowed({...oauth,[flag]:'disabled'},'site-a',scope,true),false);
});

test('managed provider source review is exact tenant path, type and method gated',async t=>{
 const {env}=await fixture(t);env.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY='enabled';
 const path='/api/admin/chatbot/managed-provider-source',on={...env,TWITCH_MANAGED_PROVIDER_SOURCE_READY:'enabled'};
 for(const type of ['channel.follow','channel.subscribe','channel.subscription.gift','channel.cheer']){
  const q=new URLSearchParams({type});
  assert.equal(tenantAdministrationAllowed(env,'site-a',path,'GET',false,q),true);
  assert.equal(tenantAdministrationAllowed(env,'site-a',path,'POST',false,q),false);
  assert.equal(tenantAdministrationAllowed(on,'site-a',path,'POST',false,q),true);
  assert.equal(tenantAdministrationAllowed({...on,TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'disabled'},'site-a',path,'GET',false,q),false);
  for(const method of ['PATCH','PUT','DELETE','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(on,'site-a',path,method,false,q),false);
 }
 for(const raw of ['','type=channel.raid','type=channel.follow&type=channel.cheer','type=channel.follow&siteId=site-b','type=channel.follow&actor=42']){
  for(const method of ['GET','POST'])assert.equal(tenantAdministrationAllowed(on,'site-a',path,method,false,new URLSearchParams(raw)),false);
 }
 assert.equal(tenantAdministrationAllowed(on,'site-a',path,'POST',true,new URLSearchParams('type=channel.follow')),false);
 const raid={...on,TWITCH_MANAGED_PROVIDER_RAID_READY:'enabled'},q=new URLSearchParams('type=channel.raid');
 for(const method of ['GET','POST'])assert.equal(tenantAdministrationAllowed(raid,'site-a',path,method,false,q),true);
 for(const method of ['PATCH','PUT','DELETE','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(raid,'site-a',path,method,false,q),false);
 assert.equal(tenantAdministrationAllowed(raid,'site-a','/api/admin/community/subathon-event','POST',false,q),false);
 assert.equal(tenantAdministrationAllowed({...raid,TWITCH_MANAGED_PROVIDER_SOURCE_READY:'disabled'},'site-a',path,'GET',false,q),false);
});

test('official chat dock path, static assets and API stay within exact read-only tenant gate',async t=>{
 const {env}=await fixture(t);env.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY='enabled';
 for(const path of ['/admin/chat-dock','/api/admin/chatbot/chat-dock']){
  assert.equal(tenantAdministrationAllowed(env,'site-a',path,'GET'),true);
  assert.equal(tenantAdministrationAllowed(env,'site-a',path,'GET',false,new URLSearchParams('channel=other')),false);
  assert.equal(tenantAdministrationAllowed({...env,TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'disabled'},'site-a',path,'GET'),false);
  for(const method of ['POST','PATCH','PUT','DELETE','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(env,'site-a',path,method),false);
 }
});

test('managed OBS token lifecycle exact staged no-query GET/POST tenant boundary',async t=>{
 const {env}=await fixture(t);env.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY='enabled';
 const path='/api/admin/chatbot/managed-obs-token',on={...env,TWITCH_MANAGED_BOT_OVERLAY_TOKEN_LIFECYCLE_READY:'enabled'};
 assert.equal(tenantAdministrationAllowed(env,'site-a',path,'GET'),true);assert.equal(tenantAdministrationAllowed(env,'site-a',path,'POST'),false);
 assert.equal(tenantAdministrationAllowed(on,'site-a',path,'POST'),true);
 for(const method of ['GET','POST'])assert.equal(tenantAdministrationAllowed(on,'site-a',path,method,false,new URLSearchParams('siteId=site-b')),false);
 for(const f of ['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY'])assert.equal(tenantAdministrationAllowed({...on,[f]:'disabled'},'site-a',path,'POST'),false);
 for(const method of ['PATCH','PUT','DELETE','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(on,'site-a',path,method),false);
});

test('managed OBS settings separate exact staged GET and POST tenant boundary',async t=>{
 const {env}=await fixture(t);env.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY='enabled';
 const path='/api/admin/chatbot/managed-obs-settings',on={...env,TWITCH_MANAGED_BOT_OVERLAY_SETTINGS_READY:'enabled'};
 assert.equal(tenantAdministrationAllowed(env,'site-a',path,'GET'),true);assert.equal(tenantAdministrationAllowed(env,'site-a',path,'POST'),false);
 assert.equal(tenantAdministrationAllowed({...env,TWITCH_MANAGED_BOT_OVERLAY_TOKEN_LIFECYCLE_READY:'enabled'},'site-a',path,'POST'),false);
 assert.equal(tenantAdministrationAllowed(on,'site-a',path,'POST'),true);
 for(const method of ['GET','POST'])assert.equal(tenantAdministrationAllowed(on,'site-a',path,method,false,new URLSearchParams('siteId=site-b')),false);
 for(const f of ['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY'])assert.equal(tenantAdministrationAllowed({...on,[f]:'disabled'},'site-a',path,'POST'),false);
 for(const method of ['PATCH','PUT','DELETE','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(on,'site-a',path,method),false);
});

test('managed OBS silent test exact staged tenant boundary and unrelated flags cannot admit send',async t=>{
 const {env}=await fixture(t);env.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY='enabled';
 const path='/api/admin/chatbot/managed-obs-test',on={...env,TWITCH_MANAGED_BOT_OVERLAY_TEST_READY:'enabled'};
 assert.equal(tenantAdministrationAllowed(env,'site-a',path,'GET'),true);assert.equal(tenantAdministrationAllowed(env,'site-a',path,'POST'),false);
 assert.equal(tenantAdministrationAllowed({...env,TWITCH_MANAGED_BOT_OVERLAY_TOKEN_LIFECYCLE_READY:'enabled',TWITCH_MANAGED_BOT_OVERLAY_SETTINGS_READY:'enabled'},'site-a',path,'POST'),false);
 assert.equal(tenantAdministrationAllowed(on,'site-a',path,'POST'),true);
 for(const method of ['GET','POST'])assert.equal(tenantAdministrationAllowed(on,'site-a',path,method,false,new URLSearchParams('siteId=site-b')),false);
 for(const f of ['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY'])assert.equal(tenantAdministrationAllowed({...on,[f]:'disabled'},'site-a',path,'POST'),false);
 for(const method of ['PATCH','PUT','DELETE','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(on,'site-a',path,method),false);
});

test('managed OBS display-receipt admin only exact read route, no admin write',async t=>{
 const {env}=await fixture(t);env.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY='enabled';
 const path='/api/admin/chatbot/managed-obs-test-receipt';assert.equal(tenantAdministrationAllowed(env,'site-a',path,'GET'),true);
 assert.equal(tenantAdministrationAllowed(env,'site-a',path,'GET',false,new URLSearchParams('siteId=site-b')),false);
 for(const method of ['POST','PATCH','PUT','DELETE','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(env,'site-a',path,method),false);
 for(const f of ['SITE_TENANT_ADMIN_ENABLED','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY'])assert.equal(tenantAdministrationAllowed({...env,[f]:'disabled'},'site-a',path,'GET'),false);
});

test('private managed stream readiness exact read-only tenant path, no preview/mutations or query override',async t=>{
 const {env}=await fixture(t);env.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY='enabled';
 const path='/api/admin/chatbot/managed-stream-readiness';
 assert.equal(tenantAdministrationAllowed(env,'site-a',path,'GET',false,new URLSearchParams()),true);
 for(const method of ['POST','PUT','PATCH','DELETE','HEAD','OPTIONS'])assert.equal(tenantAdministrationAllowed(env,'site-a',path,method,false,new URLSearchParams()),false);
 for(const query of ['siteId=site-b','type=channel.raid','token=invalid'])assert.equal(tenantAdministrationAllowed(env,'site-a',path,'GET',false,new URLSearchParams(query)),false);
 assert.equal(tenantAdministrationAllowed(env,'site-a',path,'GET',true,new URLSearchParams()),false);
 assert.equal(tenantAdministrationAllowed({...env,TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'disabled'},'site-a',path,'GET',false,new URLSearchParams()),false);
});
