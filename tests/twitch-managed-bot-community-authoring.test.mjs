import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {adminChatbotRoute} from '../src/routes/admin/chatbot.ts';
import {tenantAdministrationAllowed,isManagedChatbotStatic} from '../src/core/tenant-admin-boundary.ts';
import {hashTenantSessionToken,generateTenantSessionToken} from '../src/core/auth/session.ts';
import {compileDraft,emptyDraft,syntheticIdentity} from '../src/core/chatbot-workspace.ts';
import {managedCommunityQueueTarget} from '../src/core/twitch-managed-bot-community-capability.ts';
import {previewCommunityQueue} from '../public/admin-chatbot-community.js';
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
async function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());const now=Date.now();
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT,token_hash TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(site_id TEXT,user_id TEXT,role TEXT,status TEXT,PRIMARY KEY(site_id,user_id));
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,broadcaster_id TEXT,broadcaster_login TEXT,status TEXT,updated_at TEXT,scopes_json TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,access_token_expires_at TEXT,refresh_lock_token TEXT);
 CREATE TABLE twitch_eventsub_events(site_id TEXT,broadcaster_id TEXT,event_type TEXT,event_json TEXT,received_at TEXT,occurred_at TEXT);
 INSERT INTO sites VALUES('site-default','First','active'),('site-other','Other','active');
 INSERT INTO site_domains VALUES('a.test','site-default','verified','2026-01-01'),('b.test','site-other','verified','2026-01-01');
 INSERT INTO users VALUES('a','a@test','A','viewer',1),('b','b@test','B','viewer',1),('v','v@test','Viewer','admin',1);
 INSERT INTO site_memberships VALUES('site-default','a','admin','active'),('site-other','b','admin','active'),('site-default','v','viewer','active');
 INSERT INTO site_twitch_connections VALUES('conn-a','site-default','100','a','connected','2026-01-01','["channel:bot"]','SECRET-A','iv','2999-01-01',NULL),('conn-b','site-other','100','b','connected','2026-01-01','["channel:bot"]','SECRET-B','iv','2999-01-01',NULL);`);
 for(const name of ['0041_community_participation','0047_community_chatbot','0043_chatbot_foundation'])db.exec(file('scripts/pending/'+name+'.sql'));
 for(const [suffix,site] of [['a','site-default'],['b','site-other']]){
  const insert=db.prepare('INSERT INTO community_rounds VALUES(?,?,?,?,?,?,?, ?,?,?,?,NULL)');
  insert.run('round-'+suffix,site,'game',0,'Own title '+suffix,'PRIVATE RULES '+suffix,'open',now-2000,suffix,now-1000,now+600000);
  insert.run('test-'+suffix,site,'game',1,'Hidden rehearsal','x','open',now-2000,suffix,now-1000,now+600000);
  insert.run('give-'+suffix,site,'giveaway',0,'Hidden giveaway','x','open',now-2000,suffix,now-1000,now+600000);
  db.prepare('INSERT INTO community_round_options VALUES(?,?,?)').run('round-'+suffix,suffix==='a'?5:15,suffix==='a'?'subscriber':'all');
  db.prepare("INSERT INTO community_entries VALUES(?,'500','HIDDEN VIEWER','waiting',?,?)").run('round-'+suffix,now-1000,now-1000);
 }
 const tokens={};for(const [host,who,site] of [['a','a','site-default'],['b','b','site-other'],['a','v','site-default']]){tokens[who]=generateTenantSessionToken();const hash=await hashTenantSessionToken(tokens[who],site,new Request('https://'+host+'.test'));db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(who,who,hash,'2999-01-01');}
 let writes=0,afterRead=null,queries=[];
 const env={SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',TWITCH_MANAGED_BOT_SCHEMA_READY:'enabled',COMMUNITY_PARTICIPATION_ENABLED:'enabled',COMMUNITY_CHAT_INGRESS_READY:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'a.test':'site-default','b.test':'site-other'}),DB:{prepare(sql){const stmt=db.prepare(sql);queries.push(sql);let params=[];return{bind(...args){params=args;return this;},async first(){const result=stmt.get(...params)??null;if(afterRead&&sql.includes('AS connectionId')){const f=afterRead;afterRead=null;f();}return result;},async all(){return {results:stmt.all(...params)};},async run(){writes++;return {meta:{changes:Number(stmt.run(...params).changes)}};}};}}};
 const request=(host,who,options={})=>{const origin='https://'+host+'.test',site=options.site??(host==='a'?'site-default':'site-other'),action=options.action??'community-queue-targets';return adminChatbotRoute(new Request(origin+'/api/admin/chatbot/'+action+(options.query??''),{method:options.method??'GET',headers:{Cookie:'sanci9517_session='+tokens[who],...(options.method==='POST'?{'Origin':origin,'Content-Type':'application/json'}:{})},...(options.method==='POST'?{body:JSON.stringify(options.body??{})}:{})}),env,site,action);};
 return{db,env,request,get writes(){return writes;},queries,race:fn=>{afterRead=fn;}};
}
const data=async r=>{assert.equal(r.status,200,await r.clone().text());return (await r.json()).data;};
test('current site own active target only, redacted projection, same broadcaster ID isolates targets and disabled draft saves',async t=>{
 const f=await fixture(t),{db,request,env}=f,old=globalThis.fetch;let external=0;globalThis.fetch=async()=>{external++;throw Error('network forbidden');};t.after(()=>globalThis.fetch=old);
 const a=await data(await request('a','a')),b=await data(await request('b','b'));
 assert.equal(a.target.channelId,b.target.channelId);assert.equal(a.target.roundId,'round-a');assert.equal(b.target.roundId,'round-b');assert.notEqual(a.target.bindingVersion,b.target.bindingVersion);
 assert.equal(a.target.capacity,5);assert.equal(b.target.capacity,15);assert.equal(a.target.requiredRole,'subscriber');assert.deepEqual(a.runtimeFlags,{position:false,join:false,leave:false});assert.equal(a.providerVerified,false);
 assert.doesNotMatch(JSON.stringify(a),/SECRET|conn-a|PRIVATE RULES|HIDDEN VIEWER|round-b|Hidden giveaway|Hidden rehearsal/);
 assert.equal(f.writes,0);assert.equal(f.queries.filter(q=>q.includes('FROM site_twitch_connections t JOIN community_rounds')).length,2);
 for(const [host,site,target] of [['a','site-default',a.target],['b','site-other',b.target]]){
  const p=previewCommunityQueue(structuredClone(emptyDraft),target);assert.equal(p.ready,3);const commands=p.rows.map(x=>x.command);assert.ok(commands.every(c=>!c.enabled&&c.pointsCost===0&&c.aliases.length===0&&c.argumentPolicy===undefined));
  const compiled=compileDraft({...structuredClone(emptyDraft),commands},syntheticIdentity(site),1);assert.equal(compiled.ok,true,JSON.stringify(compiled));const normalized=compiled.draft.commands;assert.deepEqual(normalized.map(c=>managedCommunityQueueTarget(c)),['position','join','leave'].map(operation=>({channelId:'100',roundId:'round-'+host,operation})));
  const saved=await data(await request(host,host,{method:'POST',action:'save',body:{revision:0,draft:compiled.draft}}));assert.equal(saved.revision,1);assert.equal(db.prepare('SELECT paused FROM chatbot_configs WHERE site_id=?').get(site).paused,1);
 }
 assert.equal(db.prepare('SELECT count(*) n FROM chatbot_configs WHERE active_revision IS NOT NULL').get().n,0);assert.equal(db.prepare('SELECT count(*) n FROM community_entries').get().n,2);assert.equal(external,0);
 env.TWITCH_MANAGED_BOT_COMMUNITY_QUEUE_READY='enabled';assert.deepEqual((await data(await request('a','a'))).runtimeFlags,{position:true,join:false,leave:false});
});
test('exact path and methods, unauthorized site/user, current grant/round epoch, role/session/domain race fail closed',async t=>{
 const f=await fixture(t),{db,env,request}=f,path='/api/admin/chatbot/community-queue-targets';
 assert.ok(tenantAdministrationAllowed(env,'site-other',path,'GET'));assert.equal(tenantAdministrationAllowed(env,'site-other',path,'POST'),false);assert.equal(tenantAdministrationAllowed(env,'site-other',path,'GET',false,new URLSearchParams('round=round-a')),false);assert.equal(isManagedChatbotStatic('/admin-chatbot-community.js','GET'),true);
 for(const [host,who] of [['a','b'],['b','a'],['a','v']])assert.ok([401,403].includes((await request(host,who)).status));
 assert.ok([401,403].includes((await request('b','b',{site:'site-default'})).status));assert.equal((await request('a','a',{query:'?round=round-b'})).status,403);assert.ok([403,405].includes((await request('b','b',{method:'POST'})).status));
 const old=(await data(await request('a','a'))).target;db.exec("UPDATE site_twitch_connections SET id='conn-a-new' WHERE site_id='site-default'");const newTarget=(await data(await request('a','a'))).target;assert.notEqual(old.bindingVersion,newTarget.bindingVersion);
 db.exec("UPDATE community_rounds SET opened_at=opened_at+1 WHERE id='round-a'");assert.notEqual((await data(await request('a','a'))).target.bindingVersion,newTarget.bindingVersion);
 db.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-default'");assert.equal((await data(await request('a','a'))).target,null);db.exec(`UPDATE site_twitch_connections SET scopes_json='["channel:bot"]' WHERE site_id='site-default'`);
 db.exec("UPDATE community_rounds SET status='closed' WHERE id='round-a'");assert.equal((await data(await request('a','a'))).target,null);assert.equal((await data(await request('b','b'))).target.roundId,'round-b');db.exec("UPDATE community_rounds SET status='open' WHERE id='round-a'");
 f.race(()=>db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-default' AND user_id='a'"));assert.equal((await request('a','a')).status,403);db.exec("UPDATE site_memberships SET role='admin' WHERE site_id='site-default' AND user_id='a'");
 f.race(()=>db.exec("UPDATE site_domains SET status='revoked' WHERE hostname='b.test'"));assert.equal((await request('b','b')).status,403);assert.equal(f.writes,0);
 env.TWITCH_MANAGED_BOT_SCHEMA_READY='disabled';assert.equal((await request('a','a')).status,403);env.TWITCH_MANAGED_BOT_SCHEMA_READY='enabled';f.race(()=>db.exec("DELETE FROM sessions WHERE user_id='a'"));assert.equal((await request('a','a')).status,403);
});
test('preview rejects wrong prefix, malformed target, command and alias collisions, dangling ID references and capacity',()=>{
 const target={channelId:'100',roundId:'round-a',title:'A',openedAtMs:10,deadlineAtMs:20,capacity:5,requiredRole:'all',bindingVersion:'a'.repeat(64)};
 const d=structuredClone(emptyDraft);d.commands=[{id:'contender',trigger:'different',aliases:['!SOR']}];d.timers=[{rotation:{items:[{kind:'command',value:'community-queue-kor'}]}}];d.flows=[{trigger:{kind:'chat.command',reference:'community-queue-kilep'}}];const p=previewCommunityQueue(d,target);assert.equal(p.ready,2);assert.equal(p.rows[0].ready,false);assert.equal(p.rows[1].command.id,'community-queue-kor-2');assert.equal(p.rows[2].command.id,'community-queue-kilep-2');assert.equal(d.commands.length,1);
 assert.equal(previewCommunityQueue({...d,prefix:'?'},target).ok,false);assert.equal(previewCommunityQueue(d,{...target,roundId:'../../bad'}).ok,false);assert.equal(previewCommunityQueue(d,{...target,channelId:'1'.repeat(32),roundId:'r'.repeat(80)}).ok,false);
 const full={...d,commands:Array.from({length:200},(_,i)=>({id:'c'+i,trigger:'c'+i,aliases:[]}))};assert.equal(previewCommunityQueue(full,target).ready,0);
});

test('free giveaway authoring: exact own free open round, no paid role, no points or automatic winner',async t=>{
 const f=await fixture(t),{db,env,request}=f,action='community-giveaway-targets',path='/api/admin/chatbot/'+action;
 const a=await data(await request('a','a',{action})),b=await data(await request('b','b',{action}));
 assert.equal(a.target.roundId,'give-a');assert.equal(b.target.roundId,'give-b');assert.notEqual(a.target.bindingVersion,b.target.bindingVersion);assert.equal(a.target.requiredRole,'all');assert.equal(a.target.capacity,500);assert.deepEqual(a.runtimeFlags,{position:false,join:false,leave:false});assert.doesNotMatch(JSON.stringify(a),/SECRET|conn-a|PRIVATE RULES|HIDDEN VIEWER|give-b/);
 for(const target of [a.target,b.target]){
  const p=previewCommunityQueue(structuredClone(emptyDraft),target,'giveaway');assert.ok(p.ok);assert.equal(p.ready,3);assert.ok(p.rows.every(r=>!r.command.enabled&&r.command.pointsCost===0&&r.command.aliases.length===0));
  const compiled=compileDraft({...structuredClone(emptyDraft),commands:p.rows.map(r=>r.command)},syntheticIdentity('site-default'),1);assert.equal(compiled.ok,true,JSON.stringify(compiled));assert.deepEqual(compiled.draft.commands.map(c=>managedCommunityQueueTarget(c)),['position','join','leave'].map(operation=>({channelId:'100',roundId:target.roundId,operation,kind:'giveaway'})));
  for(const c of compiled.draft.commands){assert.equal(managedCommunityQueueTarget({...c,pointsCost:1}),null);assert.equal(managedCommunityQueueTarget({...c,roles:{anyOf:['subscriber'],allOf:[],noneOf:[],ownerBypass:false}}),null);assert.equal(managedCommunityQueueTarget({...c,publicListed:true}),null);}
 }
 assert.ok(tenantAdministrationAllowed(env,'site-other',path,'GET'));assert.equal(tenantAdministrationAllowed(env,'site-other',path,'POST'),false);
 assert.ok([401,403].includes((await request('a','b',{action})).status));assert.equal((await request('a','a',{action,query:'?round=give-b'})).status,403);
 env.TWITCH_MANAGED_BOT_GIVEAWAY_READY='enabled';assert.deepEqual((await data(await request('a','a',{action}))).runtimeFlags,{position:false,join:false,leave:false});
 env.COMMUNITY_GIVEAWAYS_ENABLED='enabled';assert.deepEqual((await data(await request('a','a',{action}))).runtimeFlags,{position:true,join:true,leave:true});
 db.prepare('INSERT INTO community_round_options VALUES(?,?,?)').run('give-a',500,'subscriber');assert.equal((await data(await request('a','a',{action}))).target,null);
 assert.equal((await data(await request('b','b',{action}))).target.roundId,'give-b');
 db.prepare("UPDATE community_round_options SET required_role='all' WHERE round_id='give-a'").run();
 db.prepare("UPDATE community_rounds SET deadline_at=0 WHERE id='give-a'").run();assert.equal((await data(await request('a','a',{action}))).target,null);
 db.prepare("UPDATE community_rounds SET deadline_at=? WHERE id='give-a'").run(Date.now()+600000);
 db.prepare("INSERT INTO community_giveaway_snapshots VALUES('give-a','frozen',?,0)").run(Date.now());assert.equal((await data(await request('a','a',{action}))).target,null);
 assert.equal(previewCommunityQueue(structuredClone(emptyDraft),{...a.target,requiredRole:'subscriber'},'giveaway').ok,false);
 assert.equal(f.writes,0);assert.equal(db.prepare('SELECT count(*) n FROM community_entries').get().n,2);
});
