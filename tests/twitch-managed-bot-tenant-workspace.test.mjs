import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {adminChatbotRoute} from '../src/routes/admin/chatbot.ts';
import {emptyDraft,readWorkspace,saveDraft} from '../src/core/chatbot-workspace.ts';
import {generateTenantSessionToken,hashTenantSessionToken,hashSessionToken} from '../src/core/auth/session.ts';
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const hosts={a:'https://a.example.test',b:'https://b.example.test',first:'https://sanci9517-streamer-brand.sandor-bogadi95.workers.dev'};
const site={a:'site-a',b:'site-b',first:'site-default'};
const createDraft=template=>({...emptyDraft,commands:[{id:'same-command',trigger:'hello',template,enabled:true,globalCooldownSeconds:30,userCooldownSeconds:30}],timers:[{id:'same-timer',enabled:true,timezone:'UTC',schedule:{kind:'interval',anchorAt:Date.UTC(2026,0,1),intervalSeconds:900},livePolicy:'always',rotation:{mode:'sequential',items:[{id:'same-item',kind:'text',value:template+' timer',weight:1}]}}]});
async function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT,token_hash TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(site_id TEXT,user_id TEXT,role TEXT,status TEXT,PRIMARY KEY(site_id,user_id));
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,broadcaster_id TEXT,broadcaster_login TEXT,status TEXT,updated_at TEXT,scopes_json TEXT);
 INSERT INTO sites VALUES('site-default','First','active'),('site-a','A','active'),('site-b','B','active');
 INSERT INTO site_domains VALUES('a.example.test','site-a','verified','2026-01-01'),('b.example.test','site-b','verified','2026-01-01');
 INSERT INTO users VALUES('alice','a@test','A','viewer',1),('bob','b@test','B','viewer',1),('viewer','v@test','Viewer','admin',1),('first','f@test','First','admin',1);
 INSERT INTO site_memberships VALUES('site-a','alice','admin','active'),('site-b','bob','admin','active'),('site-a','viewer','viewer','active'),('site-default','first','admin','active');
 INSERT INTO site_twitch_connections VALUES('broadcaster-a','site-a','101','AliceTwitch','connected','2026-01-01','["channel:bot"]'),('broadcaster-b','site-b','202','BobPrivate','connected','2026-01-01','["channel:bot","channel:manage:schedule"]');`);
 db.exec(file('scripts/pending/0043_chatbot_foundation.sql'));
 const tokens={alice:generateTenantSessionToken(),bob:generateTenantSessionToken(),viewer:generateTenantSessionToken(),first:'old-first-session'};
 for(const [who,host] of [['alice','a'],['bob','b'],['viewer','a'],['first','first']]){
  const hash=who==='first'?await hashSessionToken(tokens[who]):await hashTenantSessionToken(tokens[who],site[host],new Request(hosts[host]));
  db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(who,who,hash,'2999-01-01');
 }
 const env={SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',TWITCH_MANAGED_BOT_TENANT_OAUTH_REDIRECTS:JSON.stringify([hosts.a+'/api/integrations/twitch/callback']),SITE_HOST_BINDINGS:JSON.stringify({'a.example.test':'site-a','b.example.test':'site-b'}),DB:{beforeWrite:null,prepare(sql){const stmt=db.prepare(sql);let params=[];return{bind(...args){params=args;return this;},async first(){return stmt.get(...params)??null;},async all(){return {results:stmt.all(...params)};},async run(){if(env.DB.beforeWrite&&/^(INSERT INTO chatbot_configs|UPDATE chatbot_configs)/.test(sql)){const cb=env.DB.beforeWrite;env.DB.beforeWrite=null;cb();}return {meta:{changes:Number(stmt.run(...params).changes)}};}};}}};
 const request=(host,who,action,body,options={})=>adminChatbotRoute(new Request(hosts[host]+'/api/admin/chatbot/'+action,{method:options.method??(body===undefined?'GET':'POST'),headers:{Cookie:'sanci9517_session='+tokens[who],...(body===undefined?{}:{Origin:hosts[host],'Content-Type':'application/json'}),...options.headers},...(body===undefined?{}:{body:JSON.stringify(body)})}),env,options.siteId??site[host],action);
 return{db,env,tokens,request};
}
const data=async response=>{assert.equal(response.status,200,await response.clone().text());return (await response.json()).data;};
test('secondary tenant drafts with colliding command IDs isolate status, saves, simulations and exact OAuth redirect',async t=>{
 const {db,env,request}=await fixture(t);const old=globalThis.fetch;let external=0;globalThis.fetch=async()=>{external++;throw Error('unexpected network');};t.after(()=>globalThis.fetch=old);
 assert.equal((await data(await request('a','alice','status'))).tenantOAuthRedirectConfigured,true);
 assert.equal((await data(await request('b','bob','status'))).tenantOAuthRedirectConfigured,false);
 assert.equal((await data(await request('b','bob','status'))).tenantOAuthScopeExpansionSupported,false);
 await data(await request('a','alice','save',{revision:0,draft:createDraft('A private reply'),siteId:'site-b'}));
 await data(await request('b','bob','save',{revision:0,draft:createDraft('B private reply')}));
 const a=await data(await request('a','alice','status')),b=await data(await request('b','bob','status'));
 assert.equal(a.draftRevision,1);assert.equal(b.draftRevision,1);assert.equal(a.broadcaster.login,'AliceTwitch');assert.doesNotMatch(JSON.stringify(a),/BobPrivate|B private reply/);
 assert.equal(b.draft.commands[0].template,'B private reply');assert.equal(a.draft.commands[0].template,'A private reply');assert.equal(a.draft.timers[0].rotation.items[0].value,'A private reply timer');assert.equal(b.draft.timers[0].rotation.items[0].value,'B private reply timer');
 assert.equal((await data(await request('a','alice','simulate',{revision:1,draft:a.draft,text:'!hello',badges:[],liveStatus:'unknown'}))).command.intent.message,'A private reply');
 assert.equal((await data(await request('b','bob','simulate',{revision:1,draft:b.draft,text:'!hello',badges:[],liveStatus:'unknown'}))).command.intent.message,'B private reply');
 assert.equal((await request('a','alice','save',{revision:0,draft:createDraft('stale')})).status,409);
 assert.equal(external,0);assert.equal(db.prepare('SELECT count(*) n FROM chatbot_outbox').get().n,0);assert.equal(db.prepare('SELECT count(*) n FROM chatbot_configs WHERE active_revision IS NOT NULL OR paused<>1').get().n,0);
 assert.equal((await readWorkspace(env,'site-b')).draft_revision,1);
});
test('secondary and first tenant draft CAS fails closed on copied cookies, role and membership races, session logout and CSRF',async t=>{
 const {db,env,request}=await fixture(t),draft=createDraft('safe draft');
 for(const [host,who] of [['a','bob'],['b','alice'],['a','first']])assert.equal((await request(host,who,'status')).status,401);
 assert.equal((await request('a','alice','status',undefined,{siteId:'site-b'})).status,403);
 assert.equal((await request('a','viewer','status')).status,403);
 assert.equal((await request('a','alice','save',{revision:0,draft},{headers:{Origin:hosts.b}})).status,400);
 assert.equal((await request('a','alice','save',{revision:0,draft},{headers:{'Sec-Fetch-Site':'same-site'}})).status,400);
 env.DB.beforeWrite=()=>db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-a' AND user_id='alice'");
 assert.equal((await request('a','alice','save',{revision:0,draft})).status,409);assert.equal(await readWorkspace(env,'site-a'),null);
 db.exec("UPDATE site_memberships SET role='admin' WHERE site_id='site-a' AND user_id='alice'");
 assert.equal((await request('a','alice','save',{revision:0,draft})).status,200);
 env.DB.beforeWrite=()=>db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
 assert.equal((await request('a','alice','save',{revision:1,draft:createDraft('revoked edit')})).status,409);assert.equal((await readWorkspace(env,'site-a')).draft_revision,1);
 env.DB.beforeWrite=()=>db.exec("DELETE FROM sessions WHERE user_id='bob'");
 assert.equal((await request('b','bob','save',{revision:0,draft})).status,409);assert.equal(await readWorkspace(env,'site-b'),null);
 env.DB.beforeWrite=()=>db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default' AND user_id='first'");
 assert.equal((await request('first','first','save',{revision:0,draft})).status,409);assert.equal(await readWorkspace(env,'site-default'),null);
 assert.equal(await saveDraft(env,'site-a',1,draft),false,'strict internal helper requires an actor/session fence');
});
test('secondary direct route rejects unsupported methods/private operations and runtime gate off',async t=>{
 const {env,request}=await fixture(t);
 for(const action of ['connect','connect-moderation','subscribe','disconnect','activate','pause','overlay-create','reward-save','points-adjust','provider-events-subscribe'])assert.equal((await request('a','alice',action,{confirm:true})).status,403,action);
 assert.equal((await request('a','alice','status',{})).status,403);
 env.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY='disabled';assert.equal((await request('a','alice','status')).status,403);
});
test('tenant assets reuse managed-only controls and withhold the onboarding affordance until deployment and admin checks',()=>{
 const html=file('public/admin-tenant-chatbot.html'),js=file('public/assets/admin-tenant-chatbot.js'),home=file('public/admin-tenant-home.html'),homeJS=file('public/assets/admin-tenant-home.js'),shared=file('public/admin-managed-bot-registration.js');
 assert.match(html,/data-tenant-managed-chatbot="true"/);assert.match(html,/admin-managed-bot-registration\.js\?v=12/);assert.match(html,/id="draft-indicator" data-dirty="true"/);assert.match(html,/id="tenant-connect" hidden disabled/);assert.doesNotMatch(html,/admin-managed-bot-operator\.js|admin-integrations|SANCI9517/);
 assert.match(js,/tenantOAuthRedirectConfigured===true/);assert.match(js,/tenantOAuthRedirect===channelRedirect/);assert.match(js,/credentials:'same-origin',cache:'no-store'/);assert.doesNotMatch(js,/localStorage\.|sessionStorage\.|document\.cookie|innerHTML\s*=/);
 assert.match(shared,/dataset\.tenantManagedChatbot==="true"\?"#tenant-channel"/);assert.match(shared,/Külön platformszintű biztonsági korlát/);assert.match(shared,/más munkaterületek használata itt nem jelenik meg/);
 assert.match(home,/data-managed-chatbot="disabled"/);assert.match(home,/id="chatbot-panel" hidden/);assert.match(homeJS,/role==="admin"/);assert.match(homeJS,/main\.dataset\.managedChatbot!=="enabled"/);
});
