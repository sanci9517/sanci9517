import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../src/index.ts';
import {generateTenantSessionToken,hashTenantSessionToken,hashSessionToken} from '../src/core/auth/session.ts';
import {tenantAdministrationAllowed} from '../src/core/tenant-admin-boundary.ts';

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
 DB:{beforeBatch:null,prepare(sql){const stmt=db.prepare(sql);let params=[];return {bind(...args){params=args;return this;},async first(){return stmt.get(...params)??null;},async all(){return {results:stmt.all(...params)};},async run(){return this._run();},_run(){return {meta:{changes:Number(stmt.run(...params).changes)}};}};},async batch(stmts){if(this.beforeBatch){const hook=this.beforeBatch;this.beforeBatch=null;hook();}db.exec('BEGIN');try{const results=stmts.map(s=>s._run());db.exec('COMMIT');return results;}catch(e){db.exec('ROLLBACK');throw e;}}},
 ASSETS:{async fetch(req){assetCalls.push(req);const path=new URL(req.url).pathname;assert.ok(['/admin-tenant-home.html','/admin-login.html','/admin-tenant-chatbot.html','/admin-tenant-twitch.html','/admin-chatbot.css','/admin-managed-bot-registration.js','/admin-chatbot-health.js'].includes(path));return new Response(file('public'+path),{headers:{'Content-Type':'text/html','ETag':'"shared"','Cache-Control':'public,max-age=600'}});}}};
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
 for(const asset of ["/admin-chatbot.css","/admin-managed-bot-registration.js","/admin-chatbot-health.js"]){
  const res=await fetch(a,asset+"?v=12","alice");assert.equal(res.status,200,asset);
  assert.equal(await res.text(),file("public"+asset));
  assert.equal((await fetch(a,asset,"alice","POST",{})).status,403);
 }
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
 const routes=["/admin/twitch","/api/integrations/twitch/connection","/api/integrations/twitch/broadcast","/api/integrations/twitch/schedule","/api/integrations/twitch/insights"];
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
 for(const path of ["/api/integrations","/admin/integrations","/admin/chatbot","/api/integrations/twitch/connect","/api/integrations/twitch/callback","/api/integrations/twitch/disconnect","/api/integrations/twitch/eventsub","/api/integrations/twitch/chat-message","/api/integrations/youtube/connection","/api/integrations/twitch/connection/unknown","/admin-tenant-twitch.html"]){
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
