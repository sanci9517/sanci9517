import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {adminChatbotRoute} from '../src/routes/admin/chatbot.ts';
import {emptyDraft,readWorkspace,saveDraft,compileDraft,syntheticIdentity} from '../src/core/chatbot-workspace.ts';
import {managedKeywordReplyFromFlow,selectManagedKeywordReply,serializeManagedCommandConfig} from '../src/core/twitch-managed-bot-keyword-replies.ts';
import {normalizeManagedLoyaltyPolicy} from '../src/core/twitch-managed-bot-loyalty-capability.ts';
import {normalizeChatbotModerationPolicy,evaluateChatbotModeration} from '../src/core/chatbot-moderation.ts';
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
 const env={SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',TWITCH_MANAGED_BOT_TENANT_OAUTH_REDIRECTS:JSON.stringify([hosts.a+'/api/integrations/twitch/callback']),SITE_HOST_BINDINGS:JSON.stringify({'a.example.test':'site-a','b.example.test':'site-b'}),DB:{beforeWrite:null,afterRead:null,prepare(sql){const stmt=db.prepare(sql);let params=[];return{bind(...args){params=args;return this;},async first(){const result=stmt.get(...params)??null;if(env.DB.afterRead){const [match,cb]=env.DB.afterRead;if(match(sql)){env.DB.afterRead=null;cb();}}return result;},async all(){return {results:stmt.all(...params)};},async run(){if(env.DB.beforeWrite&&/^(INSERT INTO chatbot_configs|UPDATE chatbot_configs)/.test(sql)){const cb=env.DB.beforeWrite;env.DB.beforeWrite=null;cb();}return {meta:{changes:Number(stmt.run(...params).changes)}};}};}}};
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
 assert.equal((await request('a','alice','save',{revision:0,draft})).status,403);assert.equal(await readWorkspace(env,'site-a'),null);
 db.exec("UPDATE site_memberships SET role='admin' WHERE site_id='site-a' AND user_id='alice'");
 assert.equal((await request('a','alice','save',{revision:0,draft})).status,200);
 env.DB.beforeWrite=()=>db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-a' AND user_id='alice'");
 assert.equal((await request('a','alice','save',{revision:1,draft:createDraft('revoked edit')})).status,403);assert.equal((await readWorkspace(env,'site-a')).draft_revision,1);
 env.DB.beforeWrite=()=>db.exec("DELETE FROM sessions WHERE user_id='bob'");
 assert.equal((await request('b','bob','save',{revision:0,draft})).status,403);assert.equal(await readWorkspace(env,'site-b'),null);
 env.DB.beforeWrite=()=>db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default' AND user_id='first'");
 assert.equal((await request('first','first','save',{revision:0,draft})).status,403);assert.equal(await readWorkspace(env,'site-default'),null);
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
 assert.match(html,/data-tenant-managed-chatbot="true"/);assert.match(html,/admin-managed-bot-registration\.js\?v=21-timer-compare/);assert.match(html,/id="draft-indicator" data-dirty="true"/);assert.match(html,/id="tenant-connect" hidden disabled/);assert.doesNotMatch(html,/admin-managed-bot-operator\.js|admin-integrations|SANCI9517/);
 assert.match(js,/tenantOAuthRedirectConfigured===true/);assert.match(js,/tenantOAuthRedirect===channelRedirect/);assert.match(js,/credentials:'same-origin',cache:'no-store'/);assert.doesNotMatch(js,/localStorage\.|sessionStorage\.|document\.cookie|innerHTML\s*=/);
 assert.match(shared,/dataset\.tenantManagedChatbot==="true"\?"#tenant-channel"/);assert.match(shared,/Külön platformszintű biztonsági korlát/);assert.match(shared,/más munkaterületek használata itt nem jelenik meg/);
 assert.match(home,/data-managed-chatbot="disabled"/);assert.match(home,/id="chatbot-panel" hidden/);assert.match(homeJS,/role==="admin"/);assert.match(homeJS,/main\.dataset\.managedChatbot!=="enabled"/);
});


test('simple FAQ and chat-activity loyalty edits use canonical draft validators, preserve advanced flows and isolate all tenants',async t=>{
 const {db,env,request}=await fixture(t);const oldFetch=globalThis.fetch;globalThis.fetch=()=>{throw Error('UNEXPECTED_TWITCH_IO')};t.after(()=>globalThis.fetch=oldFetch);
 const faq=(text,reference='KE\u0301RDE\u0301S')=>({schemaVersion:1,id:'same-faq',enabled:true,trigger:{kind:'chat.keyword',reference},entry:'same-leaf',nodes:[{id:'same-leaf',kind:'action',action:{kind:'chat.reply',text}}],edges:[]});
 const advanced={schemaVersion:1,id:'advanced-flow',enabled:false,trigger:{kind:'chat.keyword',reference:'halado'},entry:'advanced-stop',nodes:[{id:'advanced-stop',kind:'stop'}],edges:[]};
 const build=(text,award)=>({...createDraft('unchanged command'),flows:[advanced,faq(text)],loyalty:{enabled:true,award,dailyCap:50,minIntervalSeconds:60}});
 for(const [host,actor,siteId,text,award] of [['a','alice','site-a','A private FAQ',3],['b','bob','site-b','B private FAQ',7],['first','first','site-default','First private FAQ',9]]){
  const saved=await data(await request(host,actor,'save',{revision:0,draft:build(text,award)}));
  assert.equal(saved.revision,1);assert.deepEqual(saved.draft.flows.map(f=>f.id),['advanced-flow','same-faq']);assert.deepEqual(saved.draft.flows[0],{...advanced,revision:1});
  assert.equal(saved.draft.flows[1].trigger.reference,'kérdés');const rule=managedKeywordReplyFromFlow(saved.draft.flows[1]);
  assert.deepEqual(rule,{id:'flow:same-faq',keyword:'kérdés',message:text});assert.equal(selectManagedKeywordReply([rule],'!','KÉRDÉS?').message,text);assert.equal(selectManagedKeywordReply([rule],'!','kérdések'),undefined);assert.equal(selectManagedKeywordReply([rule],'!','! kérdés'),undefined);
  assert.deepEqual(normalizeManagedLoyaltyPolicy(saved.draft.loyalty),{enabled:true,award,dailyCap:50,minIntervalSeconds:60});
  assert.equal((await readWorkspace(env,siteId)).active_revision,null);
 }
 const originalB=await readWorkspace(env,'site-b'),originalFirst=await readWorkspace(env,'site-default'),currentA=await readWorkspace(env,'site-a');
 const badPolicy={...build('ignored',60),loyalty:{enabled:true,award:60,dailyCap:30,minIntervalSeconds:60}};
 assert.equal((await request('a','alice','save',{revision:1,draft:badPolicy})).status,400);
 const badKeyword=build('ignored',3);badKeyword.flows[1]=faq('ignored','two .* words');assert.equal((await request('a','alice','save',{revision:1,draft:badKeyword})).status,400);
 assert.deepEqual(await readWorkspace(env,'site-a'),currentA);
 const next=build('A updated FAQ',4);next.flows[1].enabled=false;
 const result=await data(await request('a','alice','save',{revision:1,draft:next}));assert.equal(result.revision,2);assert.equal(result.draft.flows[1].enabled,false);assert.equal(managedKeywordReplyFromFlow(result.draft.flows[1]),null);
 assert.deepEqual(result.draft.flows[0],{...advanced,revision:2});assert.deepEqual(await readWorkspace(env,'site-b'),originalB);assert.deepEqual(await readWorkspace(env,'site-default'),originalFirst);
 assert.equal(db.prepare('SELECT count(*) n FROM chatbot_outbox').get().n,0);assert.equal(db.prepare('SELECT count(*) n FROM chatbot_configs WHERE active_revision IS NOT NULL OR paused<>1').get().n,0);
});


test('dry-run moderation editor saves only its own validated draft and never sanctions chat; stale revision/session races fail closed',async t=>{
 const {db,env,request}=await fixture(t);const oldFetch=globalThis.fetch;globalThis.fetch=()=>{throw Error('UNEXPECTED_TWITCH_IO')};t.after(()=>globalThis.fetch=oldFetch);
 const advanced={id:'advanced-rule',kind:'phrase',enabled:false,exemptRoles:['vip'],action:{kind:'ban'},steps:[],terms:['unusual phrase'],exceptions:[],ignoreDiacritics:false};
 const build=(letters,allowId,domain)=>({...createDraft('unchanged'),moderation:{mode:'dry-run',allowUserIds:[allowId],rules:[advanced,{id:'same-caps',kind:'caps',enabled:true,exemptRoles:['subscriber'],action:{kind:'warn'},steps:[],minLetters:letters,minPercent:90},{id:'same-link',kind:'link',enabled:false,exemptRoles:[],action:{kind:'warn'},steps:[],allowDomains:[domain],allowSubdomains:false,minLinks:1}]}});
 const fixtures=[['a','alice','site-a',3,'12345','alpha.test'],['b','bob','site-b',20,'98765','beta.test'],['first','first','site-default',8,'54321','first.test']];
 const event={broadcasterId:'100',botUserId:'101',userId:'789',messageId:'same-message',text:'HELLO',receivedAt:Date.UTC(2026,0,1),roles:['regular']};
 for(const [host,actor,siteId,letters,allowId,domain] of fixtures){
  const saved=await data(await request(host,actor,'save',{revision:0,draft:build(letters,allowId,domain)}));assert.equal(saved.revision,1);assert.deepEqual(saved.draft.moderation.rules[0],advanced);assert.deepEqual(saved.draft.moderation.allowUserIds,[allowId]);assert.equal(saved.draft.moderation.rules[1].minLetters,letters);
  const policy=normalizeChatbotModerationPolicy({...saved.draft.moderation,siteId,broadcasterId:'100',revision:1});assert.ok(policy);const actual=evaluateChatbotModeration({policy,event:{...event,siteId},enforcementEnabled:true,grantedActions:['warn','delete','timeout','ban']});
  assert.equal(actual.eligibleAction,null,'dry-run never produces an eligible action even with capabilities');assert.equal(actual.reason,letters<=5?'dry_run':'no_match');
  const exempt=evaluateChatbotModeration({policy,event:{...event,siteId,userId:allowId}});assert.equal(exempt.reason,'allowlisted_user');
 }
 const originalB=await readWorkspace(env,'site-b'),originalA=await readWorkspace(env,'site-a'),originalFirst=await readWorkspace(env,'site-default');
 const invalid=build(2,'12345','alpha.test');assert.equal((await request('a','alice','save',{revision:1,draft:invalid})).status,400);
 const badLink=build(5,'12345','https://foreign.test/path');assert.equal((await request('a','alice','save',{revision:1,draft:badLink})).status,400);
 const badId=build(5,'012345','alpha.test');assert.equal((await request('a','alice','save',{revision:1,draft:badId})).status,400);
 assert.equal((await request('a','alice','save',{revision:0,draft:build(4,'12345','alpha.test')})).status,409);
 assert.deepEqual(await readWorkspace(env,'site-a'),originalA);
 const next=build(12,'12345','alpha.test');next.moderation.rules[1].enabled=false;
 const result=await data(await request('a','alice','save',{revision:1,draft:next}));assert.equal(result.revision,2);assert.equal(result.draft.moderation.rules[1].minLetters,12);assert.deepEqual(result.draft.moderation.rules[0],advanced);
 const savedA=await readWorkspace(env,'site-a');env.DB.beforeWrite=()=>db.exec("DELETE FROM sessions WHERE user_id='alice'");
 assert.equal((await request('a','alice','save',{revision:2,draft:build(6,'12345','alpha.test')})).status,403);assert.deepEqual(await readWorkspace(env,'site-a'),savedA);assert.deepEqual(await readWorkspace(env,'site-b'),originalB);assert.deepEqual(await readWorkspace(env,'site-default'),originalFirst);
 assert.equal(db.prepare('SELECT count(*) n FROM chatbot_outbox').get().n,0);assert.equal(db.prepare('SELECT count(*) n FROM chatbot_configs WHERE active_revision IS NOT NULL OR paused<>1').get().n,0);
});


test('private status and simulation withhold results after exact initiating logout, health role loss, and legacy save CAS',async t=>{
 const {db,env,tokens,request}=await fixture(t);
 const aDraft=createDraft('Alice private data'),bDraft=createDraft('Bob private data');
 await data(await request('a','alice','save',{revision:0,draft:aDraft}));await data(await request('b','bob','save',{revision:0,draft:bDraft}));
 tokens.alice2=generateTenantSessionToken();const a2Hash=await hashTenantSessionToken(tokens.alice2,site.a,new Request(hosts.a)),aHash=await hashTenantSessionToken(tokens.alice,site.a,new Request(hosts.a));
 const login=()=>db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run('alice','alice',aHash,'2999-01-01');
 const logout=()=>db.prepare('DELETE FROM sessions WHERE token_hash=?').run(aHash);
 db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run('alice2','alice',a2Hash,'2999-01-01');
 const denied=async response=>{assert.equal(response.status,403,await response.clone().text());const d=await response.json();assert.equal(d.ok,false);assert.equal(d.data,undefined);};
 env.DB.afterRead=[sql=>sql.includes('FROM chatbot_configs WHERE site_id=?'),logout];
 await denied(await request('a','alice','status'));assert.equal(env.DB.afterRead,null);
 assert.equal((await data(await request('a','alice2','status'))).draft.commands[0].template,'Alice private data');
 assert.equal((await data(await request('b','bob','status'))).draft.commands[0].template,'Bob private data');login();
 // Secondary health intentionally reads only the common-bot store, not
 // historical private rows. Revoke during its real active-site gate.
 Object.assign(env,{TWITCH_MANAGED_BOT_ENABLED:'enabled',TWITCH_MANAGED_BOT_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:'d1',TWITCH_MANAGED_BOT_REGISTRATION_READY:'enabled',TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:'A'.repeat(48),TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:hosts.first+'/api/integrations/twitch/chatbot/webhook'});
 env.DB.afterRead=[sql=>sql.includes("SELECT 1 AS active FROM sites"),()=>db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-a' AND user_id='alice'")];
 await denied(await request('a','alice','health'));assert.equal(env.DB.afterRead,null);
 db.exec("UPDATE site_memberships SET role='admin' WHERE site_id='site-a' AND user_id='alice'");
 const otherHealth=await data(await request('b','bob','health'));assert.deepEqual(Object.keys(otherHealth).sort(),['liveProviderCheck','managed','managedTimeline','sampledAtMs','source']);delete env.TWITCH_MANAGED_BOT_SCHEMA_READY;delete env.TWITCH_MANAGED_BOT_ENABLED;
 // Revoke precisely when the input stream is being read, not before request auth.
 let pulled=false;const body={revision:1,draft:aDraft,text:'!hello',badges:[],liveStatus:'unknown'};
 const stream=new ReadableStream({pull(controller){pulled=true;logout();controller.enqueue(new TextEncoder().encode(JSON.stringify(body)));controller.close();}},{highWaterMark:0});
 const simulation=await adminChatbotRoute(new Request(hosts.a+'/api/admin/chatbot/simulate',{method:'POST',headers:{Cookie:'sanci9517_session='+tokens.alice,Origin:hosts.a,'Content-Type':'application/json'},body:stream,duplex:'half'}),env,site.a,'simulate');
 assert.equal(pulled,true);await denied(simulation);assert.equal((await request('a','alice2','simulate',body)).status,200);
 // Legacy first-site browser is still session-fenced at the actual draft CAS.
 env.SITE_MEMBERSHIP_ENFORCEMENT='disabled';
 const firstHash=await hashSessionToken(tokens.first);env.DB.beforeWrite=()=>db.prepare('DELETE FROM sessions WHERE token_hash=?').run(firstHash);
 await denied(await request('first','first','save',{revision:0,draft:createDraft('Legacy draft')}));assert.equal(await readWorkspace(env,site.first),null);
 assert.equal((await readWorkspace(env,site.b)).draft_revision,1);
});

test('current verified domain and deployment host mapping fence status and draft CAS in two tenants',async t=>{
 const {db,env,request}=await fixture(t);const oldBindings=env.SITE_HOST_BINDINGS;
 await data(await request('a','alice','save',{revision:0,draft:createDraft('A domain-private reply')}));
 await data(await request('b','bob','save',{revision:0,draft:createDraft('B domain-private reply')}));
 const beforeA=await readWorkspace(env,site.a),beforeB=await readWorkspace(env,site.b);
 const denied=async res=>{assert.equal(res.status,403,await res.clone().text());assert.equal((await res.json()).data,undefined);};
 const revoke=()=>db.exec("UPDATE site_domains SET status='revoked' WHERE hostname='a.example.test'");
 const restore=()=>db.exec("UPDATE site_domains SET status='verified',verified_at='2026-01-01' WHERE hostname='a.example.test'");
 env.DB.afterRead=[sql=>sql.includes('FROM chatbot_configs WHERE site_id=?'),revoke];
 await denied(await request('a','alice','status'));assert.equal(env.DB.afterRead,null);
 assert.equal((await data(await request('b','bob','status'))).draft.commands[0].template,'B domain-private reply');restore();
 // The exact authorized save was assembled before this domain revocation;
 // its SQL must include the domain proof alongside session and role.
 env.DB.beforeWrite=revoke;await denied(await request('a','alice','save',{revision:1,draft:createDraft('Denied draft')}));
 assert.deepEqual(await readWorkspace(env,site.a),beforeA);restore();
 env.DB.afterRead=[sql=>sql.includes('FROM chatbot_configs WHERE site_id=?'),()=>{env.SITE_HOST_BINDINGS=JSON.stringify({'a.example.test':site.b,'b.example.test':site.b});}];
 await denied(await request('a','alice','status'));assert.equal(env.DB.afterRead,null);env.SITE_HOST_BINDINGS=oldBindings;
 assert.equal((await request('a','alice','status')).status,200);assert.deepEqual(await readWorkspace(env,site.b),beforeB);
});

test('managed viewer rewards status projects actual local capability and independently scoped stored activation, redacting revoked reads',async t=>{
 const {db,env,request}=await fixture(t);
 assert.deepEqual((await data(await request('a','alice','status'))).managedViewerRewards,{ready:false,releaseKnown:false,storedActivation:null});
 Object.assign(env,{TWITCH_MANAGED_BOT_ENABLED:'enabled',TWITCH_MANAGED_BOT_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:'d1',TWITCH_MANAGED_BOT_REGISTRATION_READY:'enabled',TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY:'enabled',TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:'https://example.test/api/integrations/twitch/chatbot/webhook',TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:'s'.repeat(48)});
 // Deliberately minimal D1 probe fixture; the full migration/guards are
 // independently exercised in twitch-managed-bot-loyalty.test.mjs.
 db.exec(`CREATE TABLE twitch_managed_chatbot_command_activations(site_id TEXT PRIMARY KEY,activation_version INTEGER,draft_revision INTEGER,paused INTEGER,compiled_commands_json TEXT,channel_user_id TEXT,bot_user_id TEXT);
 CREATE TABLE twitch_managed_chatbot_reward_claims(id TEXT);
 CREATE VIEW twitch_managed_reward_eligible AS SELECT id FROM twitch_managed_chatbot_reward_claims;
 CREATE TRIGGER chatbot_reward_reservation_guard_v2 BEFORE INSERT ON twitch_managed_chatbot_reward_claims BEGIN SELECT id FROM twitch_managed_reward_eligible; END;`);
 const loyalty={enabled:true,award:1,dailyCap:50,minIntervalSeconds:60};
 for(const [host,actor,siteId,version,enabled,paused] of [['a','alice','site-a',9,false,0],['b','bob','site-b',3,true,1]]){
  const draft={...createDraft(siteId+' confidential'),loyalty,viewerRewards:{enabled:false}};
  await data(await request(host,actor,'save',{revision:0,draft}));
  const c=compileDraft(draft,syntheticIdentity(siteId),1);assert.ok(c.ok);
  db.prepare("INSERT INTO twitch_managed_chatbot_command_activations VALUES(?,?,?,?,?,?,?)").run(siteId,version,1,paused,serializeManagedCommandConfig(c.commands,[],null,loyalty,enabled),'100','101');
 }
 assert.equal((await data(await request('a','alice','status'))).managedViewerRewards.ready,false);
 db.exec("DROP TRIGGER IF EXISTS chatbot_reward_reservation_guard; CREATE TRIGGER twitch_managed_reward_claim_apply AFTER INSERT ON twitch_managed_chatbot_reward_claims BEGIN SELECT 1; END;");
 const {managedViewerRewardsReady}=await import('../src/core/twitch-managed-bot-viewer-rewards-capability.ts');
 const {managedCommandRuntimeAvailability}=await import('../src/core/twitch-managed-bot-command-activation.ts');
 assert.equal(managedCommandRuntimeAvailability(env),'ready');assert.equal(await managedViewerRewardsReady(env),true);
 const a=await data(await request('a','alice','status')),b=await data(await request('b','bob','status'));
 assert.deepEqual(a.managedViewerRewards,{ready:true,releaseKnown:true,storedActivation:{activationVersion:9,draftRevision:1,paused:false,enabled:false}});
 assert.deepEqual(b.managedViewerRewards,{ready:true,releaseKnown:true,storedActivation:{activationVersion:3,draftRevision:1,paused:true,enabled:true}});
 assert.deepEqual(a.managedCostCommands,{ready:false,releaseKnown:true,storedActivation:{activationVersion:9,draftRevision:1,paused:false,enabled:false}});
 const paidDraft={...createDraft('Cost sample'),loyalty,commands:[{id:'same-command',trigger:'hello',template:'Paid sample',enabled:true,pointsCost:5}]},pc=compileDraft(paidDraft,syntheticIdentity('site-a'),1);assert.ok(pc.ok);
 db.prepare("UPDATE twitch_managed_chatbot_command_activations SET compiled_commands_json=? WHERE site_id='site-a'").run(serializeManagedCommandConfig(pc.commands,[],null,loyalty,false,true));
 const paidStatus=await data(await request('a','alice','status'));assert.equal(paidStatus.managedCostCommands.ready,false);assert.equal(paidStatus.managedCostCommands.storedActivation.enabled,true);assert.equal(paidStatus.draft.commands[0].pointsCost,0);
 assert.equal(b.draft.viewerRewards.enabled,false);assert.doesNotMatch(JSON.stringify(a.managedViewerRewards),/confidential|site-b|channel|botUserId/);
 env.TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY='disabled';assert.equal((await data(await request('a','alice','status'))).managedViewerRewards.ready,false);assert.equal((await data(await request('b','bob','status'))).managedViewerRewards.storedActivation.enabled,true);
 db.exec("UPDATE twitch_managed_chatbot_command_activations SET compiled_commands_json='{}' WHERE site_id='site-a'");
 assert.equal((await data(await request('a','alice','status'))).managedViewerRewards.releaseKnown,false);
 env.DB.afterRead=[sql=>sql.includes('FROM twitch_managed_chatbot_command_activations'),()=>db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-b' AND user_id='bob'")];
 const revoked=await request('b','bob','status');assert.equal(revoked.status,403);assert.doesNotMatch(await revoked.text(),/storedActivation|confidential/);
 assert.equal((await request('a','bob','status')).status,401);
});

test('cost hold admin route denies disabled schema, scopes exact colliding holds, confirms stale review and withholds revoked projection',async t=>{
 const {db,env,request}=await fixture(t),hold='a'.repeat(64),at=Date.now()-10000;
 const call=(host,actor,action,body,options)=>request(host,actor,'managed-cost-'+action,body,options);
 for(const action of ['holds','availability','review'])assert.equal((await call('a','alice',action,{})).status,403);
 assert.equal((await data(await request('a','alice','status'))).managedCostHoldReviewReady,false);
 Object.assign(env,{TWITCH_MANAGED_BOT_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY:'enabled',TWITCH_MANAGED_BOT_COST_HOLD_REVIEW_SCHEMA_READY:'enabled'});
 // Minimal schema-probe fixture exercising actual 0072 review triggers and
 // real route/auth helper. Full 0071/0072 receipt/ledger lifecycle is covered
 // by the independent managed cost backend suite.
 db.exec(`CREATE TABLE twitch_managed_chatbot_cost_holds(site_id TEXT,receipt_nonce TEXT,user_id TEXT,command_id TEXT,cost INTEGER,state TEXT,created_at_ms INTEGER,updated_at_ms INTEGER,PRIMARY KEY(site_id,receipt_nonce));
 CREATE TABLE twitch_managed_chatbot_command_receipts(site_id TEXT,nonce TEXT,state TEXT,finalized_at_ms INTEGER,expires_at_ms INTEGER);
 CREATE TABLE chatbot_loyalty_balances(site_id TEXT,platform TEXT,user_id TEXT,balance INTEGER);
 CREATE VIEW twitch_managed_cost_eligible AS SELECT * FROM twitch_managed_chatbot_cost_holds;
 CREATE TRIGGER twitch_managed_cost_hold_update BEFORE UPDATE ON twitch_managed_chatbot_cost_holds BEGIN SELECT 1; END;`);
 for(const name of ['ledger_guard','ledger_proof','hold_insert','hold_delete','hold_settle','receipt_finalize','receipt_purge','receipt_hold'])db.exec('CREATE TRIGGER twitch_managed_cost_'+name+' AFTER INSERT ON twitch_managed_chatbot_cost_holds BEGIN SELECT 1; END');
 for(const [siteId,cost] of [['site-a',10],['site-b',20]]){db.prepare("INSERT INTO twitch_managed_chatbot_cost_holds VALUES(?,?,?,?,?,'review_required',?,?)").run(siteId,hold,'111','same-command',cost,at,at+1);db.prepare("INSERT INTO chatbot_loyalty_balances VALUES(?,'twitch','111',100)").run(siteId);}
 assert.equal((await data(await request('a','alice','status'))).managedCostHoldReviewReady,false);
 db.exec(file('scripts/pending/0072_twitch_managed_cost_hold_review.sql'));
 assert.equal((await data(await request('a','alice','status'))).managedCostHoldReviewReady,true);
 const a=await data(await call('a','alice','holds',{})),b=await data(await call('b','bob','holds',{}));
 assert.equal(a.holds[0].cost,10);assert.equal(b.holds[0].cost,20);assert.equal(a.holds[0].receiptNonce,b.holds[0].receiptNonce);
 for(const [site,actor,cost] of [['a','alice',10],['b','bob',20]]){const {sampledAtMs,...sample}=await data(await call(site,actor,'availability',{userId:'111'}));assert.ok(Number.isSafeInteger(sampledAtMs)&&sampledAtMs>=at);assert.deepEqual(sample,{scope:'site-managed-virtual-cost-holds',userId:'111',balance:100,held:cost,available:100-cost});}
 assert.ok(Number.isSafeInteger(a.sampledAtMs)&&a.sampledAtMs>=at&&Number.isSafeInteger(b.sampledAtMs)&&b.sampledAtMs>=at);
 // Disposable minimal schema contains intentionally malformed fixture rows:
 // the whole own sample is unavailable, peer and existing action CAS survive.
 const invalid='f'.repeat(64);
 db.prepare("INSERT INTO twitch_managed_chatbot_cost_holds VALUES(?,?,?,?,?,'held',?,?)").run('site-a',invalid,'111','bad',1000001,at,at);
 let bad=await call('a','alice','holds',{});assert.equal(bad.status,503);assert.doesNotMatch(await bad.text(),/same-command|receiptNonce|1000001/);
 assert.equal((await data(await call('b','bob','holds',{}))).holds.length,1);
 bad=await call('a','alice','availability',{userId:'111'});assert.equal(bad.status,503);assert.doesNotMatch(await bad.text(),/balance|available/);
 db.prepare("DELETE FROM twitch_managed_chatbot_cost_holds WHERE site_id='site-a' AND receipt_nonce=?").run(invalid);
 for(let i=0;i<101;i++)db.prepare("INSERT INTO twitch_managed_chatbot_cost_holds VALUES(?,?,?,?,?,'released',?,?)").run('site-a',String(i).padStart(64,'0'),'111','bounded',1,at-2,at-i%3);
 const bounded=await data(await call('a','alice','holds',{}));assert.equal(bounded.holds.length,100);assert.equal(bounded.holds[0].state,'review_required');assert.ok(bounded.holds.slice(2).every((r,i)=>r.updatedAtMs<=bounded.holds[i+1].updatedAtMs));
 assert.equal((await data(await call('b','bob','holds',{}))).holds.length,1);db.exec("DELETE FROM twitch_managed_chatbot_cost_holds WHERE site_id='site-a' AND command_id='bounded'");
 const body={receiptNonce:hold,expectedUpdatedAtMs:at+1,decision:'confirmed_not_sent',reason:'Proof not sent',confirm:true};
 assert.equal((await call('a','bob','holds',{})).status,401);assert.equal((await call('a','viewer','holds',{})).status,403);
 assert.equal((await call('a','alice','holds',{siteId:'site-b'})).status,400);
 assert.equal((await call('a','alice','review',{...body,confirm:false})).status,400);
 assert.equal((await call('a','alice','review',{...body,expectedUpdatedAtMs:at})).status,409);
 assert.equal((await call('a','alice','review',body,{headers:{Origin:hosts.b}})).status,400);
 const saved=await data(await call('a','alice','review',body));assert.equal(saved.code,'resolved');assert.equal(saved.hold.state,'released');assert.equal(saved.hold.decision,'confirmed_not_sent');assert.equal(Object.hasOwn(saved.hold,'reviewedBy'),false);assert.equal(Object.hasOwn(saved.hold,'reason'),false);
 assert.equal((await data(await call('a','alice','review',body))).code,'duplicate');
 assert.equal(db.prepare("SELECT state FROM twitch_managed_chatbot_cost_holds WHERE site_id='site-b'").get().state,'review_required');
 assert.equal(db.prepare("SELECT count(*) n FROM twitch_managed_chatbot_cost_reviews").get().n,1);
 env.DB.afterRead=[sql=>sql.includes('WITH account AS MATERIALIZED'),()=>db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-b' AND user_id='bob'")];
 const revoked=await call('b','bob','availability',{userId:'111'});assert.equal(revoked.status,403);assert.doesNotMatch(await revoked.text(),/balance|available/);
});

test('explicit timer preview is read-only, own tenant/session only and leaves ordinary simulation unchanged',async t=>{
 const {db,env,request}=await fixture(t);const oldFetch=globalThis.fetch;globalThis.fetch=()=>{throw Error('UNEXPECTED_TWITCH_IO')};t.after(()=>globalThis.fetch=oldFetch);
 const a=createDraft('A private reply'),b=createDraft('B private reply');
 a.timers.push({...a.timers[0],id:'only-a',rotation:{mode:'sequential',items:[{id:'only-a-item',kind:'text',value:'A private timer',weight:1}]}});
 b.timers.push({...b.timers[0],id:'only-b',enabled:false,rotation:{mode:'sequential',items:[{id:'only-b-item',kind:'text',value:'B private timer',weight:1}]}});
 const savedA=await data(await request('a','alice','save',{revision:0,draft:a})),savedB=await data(await request('b','bob','save',{revision:0,draft:b}));
 const beforeA=await readWorkspace(env,site.a),beforeB=await readWorkspace(env,site.b);
 const body=draft=>({revision:1,draft,text:'!timerschedulepreview',badges:[],liveStatus:'unknown',timerPreviewPage:0});
 const first=await data(await request('a','alice','simulate',body(savedA.draft))),second=await data(await request('b','bob','simulate',body(savedB.draft)));
 assert.equal(first.simulationOnly,true);assert.equal(second.simulationOnly,true);
 const pa=first.timerSchedulePreview,pb=second.timerSchedulePreview;
 assert.ok(pa.ok&&pb.ok);assert.deepEqual(pa.timers[0].occurrences[0].peerIds,['only-a']);assert.deepEqual(pb.timers[0].occurrences[0].peerIds,[]);
 assert.doesNotMatch(JSON.stringify(first),/B private|only-b|channelId|A private/);assert.doesNotMatch(JSON.stringify(second),/A private|only-a|channelId|B private/);
 const plain=await data(await request('a','alice','simulate',{revision:1,draft:savedA.draft,text:'!hello',badges:[],liveStatus:'unknown'}));
 assert.equal(plain.command.intent.message,'A private reply');assert.equal('timerSchedulePreview' in plain,false);
 for(const invalid of [{timerPreviewPage:-1},{timerPreviewPage:3},{timerPreviewPage:'0'},{text:'!hello'},{badges:['moderator']}])assert.equal((await request('a','alice','simulate',{...body(savedA.draft),...invalid})).status,400);
 assert.equal((await request('a','viewer','simulate',body(savedA.draft))).status,403);
 assert.equal((await request('b','alice','simulate',body(savedA.draft))).status,401);
 assert.equal((await request('a','alice','simulate',body(savedA.draft),{headers:{Origin:hosts.b}})).status,400);
 assert.deepEqual(await readWorkspace(env,site.a),beforeA);assert.deepEqual(await readWorkspace(env,site.b),beforeB);
 assert.equal(db.prepare('SELECT count(*) n FROM chatbot_outbox').get().n,0);
});

test('explicit moderation lab is synthetic draft-only and exact two-tenant route/session/revocation fenced',async t=>{
 const {db,env,tokens,request}=await fixture(t);const oldFetch=globalThis.fetch;globalThis.fetch=()=>{throw Error('UNEXPECTED_TWITCH_IO')};t.after(()=>globalThis.fetch=oldFetch);
 const draft=(term,privateId)=>({...createDraft('unchanged'),moderation:{mode:'enforce',allowUserIds:[privateId,'102'],regularUserIds:['102'],rules:[{id:'colliding-rule',kind:'phrase',enabled:true,exemptRoles:[],action:{kind:'ban'},steps:[],terms:[term],exceptions:[],ignoreDiacritics:false}]}});
 const a=await data(await request('a','alice','save',{revision:0,draft:draft('alpha secret','123456789')})),b=await data(await request('b','bob','save',{revision:0,draft:draft('beta secret','987654321')}));
 const beforeA=await readWorkspace(env,site.a),beforeB=await readWorkspace(env,site.b);
 const sample={text:'alpha secret',role:'viewer',origin:'local',expected:'no-action',historyCount:0,historyKind:'same',spacingSeconds:1,priorConfirmedViolations:0,emoteCount:null};
 const body=d=>({revision:1,draft:d,text:'!moderationpreview',badges:[],liveStatus:'unknown',moderationPreview:sample});
 const x=await data(await request('a','alice','simulate',body(a.draft))),y=await data(await request('b','bob','simulate',body(b.draft)));
 assert.equal(x.simulationOnly,true);assert.equal(x.moderationScenarioPreview.comparison,'possible-false-positive');assert.equal(x.moderationScenarioPreview.eligibleAction,null);assert.equal(y.moderationScenarioPreview.status,'allow');assert.equal(y.moderationScenarioPreview.eligibleAction,null);
 assert.doesNotMatch(JSON.stringify(x),/alpha secret|beta secret|123456789|987654321|site-a|site-b/);assert.doesNotMatch(JSON.stringify(y),/alpha secret|beta secret|123456789|987654321|site-a|site-b/);
 for(const patch of [{timerPreviewPage:0},{text:'!hello'},{badges:['moderator']},{liveStatus:'live'},{moderationPreview:{...sample,historyCount:21}},{moderationPreview:{...sample,userId:'123456789'}}])assert.equal((await request('a','alice','simulate',{...body(a.draft),...patch})).status,400);
 assert.equal((await request('a','viewer','simulate',body(a.draft))).status,403);assert.equal((await request('b','alice','simulate',body(a.draft))).status,401);assert.equal((await request('a','alice','simulate',body(a.draft),{headers:{Origin:hosts.b}})).status,400);
 const stream=new ReadableStream({pull(controller){db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-a' AND user_id='alice'");controller.enqueue(new TextEncoder().encode(JSON.stringify(body(a.draft))));controller.close();}});
 const denied=await adminChatbotRoute(new Request(hosts.a+'/api/admin/chatbot/simulate',{method:'POST',headers:{Cookie:'sanci9517_session='+tokens.alice,Origin:hosts.a,'Content-Type':'application/json'},body:stream,duplex:'half'}),env,site.a,'simulate');
 assert.equal(denied.status,403);assert.equal((await denied.json()).data,undefined);
 assert.deepEqual(await readWorkspace(env,site.a),beforeA);assert.deepEqual(await readWorkspace(env,site.b),beforeB);assert.equal(db.prepare('SELECT count(*) n FROM chatbot_outbox').get().n,0);
});
