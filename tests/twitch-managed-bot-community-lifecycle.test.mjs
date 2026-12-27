import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {adminChatbotRoute} from '../src/routes/admin/chatbot.ts';
import {tenantAdministrationAllowed} from '../src/core/tenant-admin-boundary.ts';
import {hashTenantSessionToken,generateTenantSessionToken} from '../src/core/auth/session.ts';
const file=p=>readFileSync(new URL('../scripts/pending/'+p+'.sql',import.meta.url),'utf8');
async function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());const now=Date.now();
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT,token_hash TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(site_id TEXT,user_id TEXT,role TEXT,status TEXT,PRIMARY KEY(site_id,user_id));
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,broadcaster_id TEXT,broadcaster_login TEXT,status TEXT,updated_at TEXT,scopes_json TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,access_token_expires_at TEXT,refresh_lock_token TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT);
 CREATE TABLE twitch_eventsub_events(site_id TEXT,broadcaster_id TEXT,event_type TEXT,event_json TEXT,received_at TEXT,occurred_at TEXT);
 INSERT INTO sites VALUES('site-default','First','active'),('site-other','Other','active');
 INSERT INTO site_domains VALUES('a.test','site-default','verified','2026-01-01'),('b.test','site-other','verified','2026-01-01');
 INSERT INTO users VALUES('a','a@test','A','viewer',1),('b','b@test','B','viewer',1),('c','c@test','C','viewer',1),('v','v@test','Viewer','admin',1);
 INSERT INTO site_memberships VALUES('site-default','a','admin','active'),('site-other','b','admin','active'),('site-default','c','admin','active'),('site-default','v','viewer','active');
 INSERT INTO site_twitch_connections VALUES('conn-a','site-default','100','a','connected','2026-01-01','["channel:bot"]','SECRET-A','iv','2999-01-01',NULL,'refresh','refreshiv'),('conn-b','site-other','100','b','connected','2026-01-01','["channel:bot"]','SECRET-B','iv','2999-01-01',NULL,'refresh','refreshiv');`);
 for(const name of ['0041_community_participation','0047_community_chatbot','0054_twitch_managed_bot_registration','0100_community_queue_maintenance_audit'])db.exec(file(name));
 for(const [suffix,site] of [['a','site-default'],['b','site-other']]){
  const insert=db.prepare('INSERT INTO community_rounds VALUES(?,?,?,?,?,?,?, ?,?,?,?,NULL)');
  insert.run('round-'+suffix,site,'game',0,'Own title '+suffix,'PRIVATE RULES '+suffix,'open',now-2000,suffix,now-1000,now+600000);
  insert.run('test-'+suffix,site,'game',1,'Hidden rehearsal','x','open',now-2000,suffix,now-1000,now+600000);
  insert.run('give-'+suffix,site,'giveaway',0,'Hidden giveaway','x','open',now-2000,suffix,now-1000,now+600000);
  db.prepare('INSERT INTO community_round_options VALUES(?,?,?)').run('round-'+suffix,5,'subscriber');
  // Deliberately colliding participant IDs, head login, timestamp, channel ID.
  for(const [id,login,status,delta] of [['500','same_login','waiting',100],['501','peer_private_'+suffix,'waiting',100],['502','called_'+suffix,'called',300],['503','left_'+suffix,'left',200]])db.prepare('INSERT INTO community_entries VALUES(?,?,?,?,?,?)').run('round-'+suffix,id,login,status,now-delta,now-delta);
 }
 const tokens={};for(const [host,who,site] of [['a','a','site-default'],['b','b','site-other'],['a','c','site-default'],['a','v','site-default']]){tokens[who]=generateTenantSessionToken();const hash=await hashTenantSessionToken(tokens[who],site,new Request('https://'+host+'.test'));db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(who,who,hash,'2999-01-01');}
 let writes=0,afterRead=null,beforeWrite=null,queries=[];
 const env={TWITCH_MANAGED_BOT_QUEUE_MAINTENANCE_READY:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',TWITCH_MANAGED_BOT_SCHEMA_READY:'enabled',COMMUNITY_PARTICIPATION_ENABLED:'enabled',COMMUNITY_CHAT_INGRESS_READY:'enabled',TWITCH_MANAGED_BOT_COMMUNITY_LIFECYCLE_READY:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'a.test':'site-default','b.test':'site-other'}),DB:{prepare(sql){const stmt=db.prepare(sql);queries.push(sql);let params=[];return{bind(...args){params=args;return this;},async first(){if(sql.startsWith('UPDATE community_')||sql.startsWith('INSERT INTO community_queue_maintenance_audit')){writes++;if(beforeWrite){const f=beforeWrite;beforeWrite=null;f();}}const result=stmt.get(...params)??null;if(afterRead&&sql.startsWith('SELECT t.id AS connectionId')){const f=afterRead;afterRead=null;f();}return result;},async all(){return {results:stmt.all(...params)};},async run(){writes++;return {meta:{changes:Number(stmt.run(...params).changes)}};}};}}};
 const request=(host,who,options={})=>{const origin='https://'+host+'.test',site=options.site??(host==='a'?'site-default':'site-other'),action=options.action??'community-queue-lifecycle';return adminChatbotRoute(new Request(origin+'/api/admin/chatbot/'+action+(options.query??''),{method:options.method??'GET',headers:{Cookie:'sanci9517_session='+tokens[who],...(options.method==='POST'?{'Origin':options.origin??origin,'Content-Type':'application/json','Sec-Fetch-Site':options.fetchSite??'same-origin'}:{})},...(options.method==='POST'?{body:options.raw??JSON.stringify(options.body??{})}:{})}),env,site,action);};
 return{db,env,request,get writes(){return writes;},queries,race:fn=>{afterRead=fn;},raceWrite:fn=>{beforeWrite=fn;}};
}
const data=async r=>{assert.equal(r.status,200,await r.clone().text());return (await r.json()).data;};
const body=(t,action)=>({action,confirmed:true,channelId:t.channelId,roundId:t.roundId,bindingVersion:t.bindingVersion});
const read=async(f,host,who=host)=>(await data(await f.request(host,who))).target;
const post=(f,host,target,action,who=host,other={})=>f.request(host,who,{method:'POST',body:body(target,action),...other});
const entries=(f,round)=>f.db.prepare('SELECT * FROM community_entries WHERE round_id=? ORDER BY participant_id').all(round);
test('current own queue next, close and reopen retain all entries, never affect peer even with colliding IDs',async t=>{
 const f=await fixture(t),oldFetch=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;throw Error('provider forbidden');};t.after(()=>globalThis.fetch=oldFetch);
 const a=await read(f,'a'),b=await read(f,'b');assert.equal(a.channelId,b.channelId);assert.equal(a.nextLogin,b.nextLogin);assert.equal(a.roundId,'round-a');assert.equal(b.roundId,'round-b');assert.notEqual(a.bindingVersion,b.bindingVersion);
 assert.deepEqual(a.actions,{next:true,pause:true,resume:false});assert.doesNotMatch(JSON.stringify(a),/SECRET|conn-a|PRIVATE RULES|peer_private|called_a|left_a|round-b|headId|generation/);assert.equal(f.writes,0);
 const peer=entries(f,'round-b');assert.equal((await post(f,'a',b,'next')).status,409);assert.equal(f.writes,0);
 assert.deepEqual(await data(await post(f,'a',a,'next')),{action:'next'});assert.equal((await post(f,'a',a,'next')).status,409);
 assert.deepEqual(entries(f,'round-a').map(r=>r.status),['called','waiting','called','left']);const second=await read(f,'a');assert.equal(second.nextLogin,'peer_private_a');assert.equal(second.waitingCount,1);assert.equal(second.calledCount,2);
 assert.deepEqual(await data(await post(f,'a',second,'pause')),{action:'pause'});const closed=await read(f,'a');assert.equal(closed.state,'closed');assert.deepEqual(closed.actions,{next:false,pause:false,resume:true});assert.equal((await post(f,'a',closed,'next')).status,409);assert.equal((await post(f,'a',second,'pause')).status,409);
 const before=entries(f,'round-a');assert.deepEqual(await data(await post(f,'a',closed,'resume')),{action:'resume'});assert.deepEqual(entries(f,'round-a'),before);const resumed=await read(f,'a');assert.equal(resumed.state,'open');assert.ok(resumed.openedAtMs>a.openedAtMs);assert.equal(resumed.deadlineAtMs-resumed.openedAtMs,6*60*60*1000);assert.notEqual(resumed.bindingVersion,a.bindingVersion);assert.equal((await post(f,'a',closed,'resume')).status,409);assert.deepEqual(entries(f,'round-b'),peer);assert.equal(calls,0);
});
test('strict lifecycle route, caller/session/host/grant revocation, head CAS and candidate flag fail closed',async t=>{
 const f=await fixture(t),{env,db}=f,path='/api/admin/chatbot/community-queue-lifecycle';for(const method of ['GET','POST'])assert.equal(tenantAdministrationAllowed(env,'site-other',path,method),true);assert.equal(tenantAdministrationAllowed(env,'site-other',path,'GET',false,new URLSearchParams('round=round-a')),false);assert.equal(tenantAdministrationAllowed(env,'site-other',path,'DELETE'),false);
 const a=await read(f,'a');assert.equal((await post(f,'a',a,'next','c')).status,409);assert.equal((await f.request('a','a',{query:'?round=round-b'})).status,403);
 for(const [host,who] of [['a','b'],['b','a'],['a','v']])assert.ok([401,403].includes((await f.request(host,who)).status));assert.ok([401,403].includes((await f.request('b','b',{site:'site-default'})).status));
 for(const v of [{...body(a,'next'),extra:true},{...body(a,'next'),confirmed:false},{...body(a,'reset')},{...body(a,'next'),roundId:'../../bad'}])assert.equal((await f.request('a','a',{method:'POST',body:v})).status,400);
 assert.equal((await post(f,'a',a,'next','a',{origin:'https://b.test'})).status,400);assert.equal((await post(f,'a',a,'next','a',{fetchSite:'cross-site'})).status,400);assert.equal((await post(f,'a',a,'next','a',{raw:JSON.stringify(body(a,'next')).replace('{','{"confirmed":false,')})).status,400);
 env.TWITCH_MANAGED_BOT_COMMUNITY_LIFECYCLE_READY='disabled';assert.equal((await data(await f.request('a','a'))).code,'disabled');assert.equal((await post(f,'a',a,'next')).status,409);env.TWITCH_MANAGED_BOT_COMMUNITY_LIFECYCLE_READY='enabled';assert.equal(f.writes,0);
 const head=await read(f,'a');f.raceWrite(()=>db.exec("UPDATE community_entries SET event_at=event_at-1 WHERE round_id='round-a' AND participant_id='500'"));assert.equal((await post(f,'a',head,'next')).status,409);db.exec("UPDATE community_entries SET event_at=joined_at WHERE round_id='round-a' AND participant_id='500'");
 const grant=await read(f,'a');f.raceWrite(()=>db.exec("UPDATE site_twitch_connections SET access_token_ciphertext='changed' WHERE site_id='site-default'"));assert.equal((await post(f,'a',grant,'next')).status,409);
 const epoch=await read(f,'b');f.raceWrite(()=>db.exec("UPDATE community_rounds SET opened_at=opened_at+1 WHERE id='round-b'"));assert.equal((await post(f,'b',epoch,'next')).status,409);
 const role=await read(f,'a');f.raceWrite(()=>db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-default' AND user_id='a'"));assert.equal((await post(f,'a',role,'next')).status,403);db.exec("UPDATE site_memberships SET role='admin' WHERE site_id='site-default' AND user_id='a'");
 const domain=await read(f,'b');f.raceWrite(()=>db.exec("UPDATE site_domains SET status='revoked' WHERE hostname='b.test'"));assert.equal((await post(f,'b',domain,'next')).status,403);db.exec("UPDATE site_domains SET status='verified' WHERE hostname='b.test'");
 f.race(()=>db.exec("DELETE FROM sessions WHERE user_id='a'"));assert.equal((await f.request('a','a')).status,403);
 assert.deepEqual(entries(f,'round-a').map(r=>r.status),['waiting','waiting','called','left']);assert.deepEqual(entries(f,'round-b').map(r=>r.status),['waiting','waiting','called','left']);
});
test('expired round cannot advance, newer draft blocks previous reopen, unknown schema and invalid grant fail closed',async t=>{
 const f=await fixture(t),{db}=f;db.exec("UPDATE community_rounds SET deadline_at=opened_at+1 WHERE id='round-a'");const expired=await read(f,'a');assert.equal(expired.state,'expired');assert.deepEqual(expired.actions,{next:false,pause:true,resume:false});assert.equal((await post(f,'a',expired,'next')).status,409);await data(await post(f,'a',expired,'pause'));const closed=await read(f,'a');assert.ok(closed.actions.resume);
 db.prepare("INSERT INTO community_rounds VALUES('draft-new','site-default','game',0,'Draft','x','draft',?,'a',NULL,NULL,NULL)").run(Date.now());assert.equal(await read(f,'a'),null);assert.equal((await post(f,'a',closed,'resume')).status,409);
 db.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-other'");assert.equal(await read(f,'b'),null);db.exec("DROP TABLE twitch_managed_channel_generations");assert.equal((await data(await f.request('b','b'))).code,'unavailable');
});

test('queue maintenance: two current admin sessions, exact opaque snapshot, remove and clear preserve entries and audit',async t=>{
 const f=await fixture(t),{db,env}=f,action='community-queue-maintenance',path='/api/admin/chatbot/'+action;
 const read=async(host,who=host)=>(await data(await f.request(host,who,{action}))).target;
 const post=(host,target,op,entryKey=null,who=host,extra={})=>f.request(host,who,{action,method:'POST',body:{action:op,confirmed:true,channelId:target.channelId,roundId:target.roundId,bindingVersion:target.bindingVersion,entryKey},...extra});
 for(const method of ['GET','POST'])assert.equal(tenantAdministrationAllowed(env,'site-other',path,method),true);
 assert.equal(tenantAdministrationAllowed(env,'site-other',path,'GET',false,new URLSearchParams('round=round-a')),false);
 const a=await read('a'),b=await read('b');assert.equal(a.channelId,b.channelId);assert.notEqual(a.bindingVersion,b.bindingVersion);assert.equal(a.waiting.length,2);assert.equal(a.calledCount,1);assert.equal(a.leftCount,1);assert.doesNotMatch(JSON.stringify(a),/SECRET|conn-a|PRIVATE RULES|peer_private_b|round-b|participant_id|generation/);
 assert.equal(f.writes,0);assert.equal((await post('a',b,'clear')).status,409);assert.equal((await post('a',a,'remove',b.waiting[0].key)).status,409);assert.equal((await post('a',a,'clear',null,'c')).status,409);
 const peer=entries(f,'round-b');assert.deepEqual(await data(await post('a',a,'remove',a.waiting[0].key)),{action:'remove',removedCount:1});assert.equal((await post('a',a,'remove',a.waiting[0].key)).status,409);
 assert.deepEqual(entries(f,'round-a').map(x=>x.status),['left','waiting','called','left']);const fresh=await read('a');assert.equal(fresh.waiting.length,1);assert.deepEqual(await data(await post('a',fresh,'clear')),{action:'clear',removedCount:1});
 assert.deepEqual(entries(f,'round-a').map(x=>x.status),['left','left','called','left']);assert.deepEqual(entries(f,'round-b'),peer);
 const history=(await read('a')).history;assert.equal(history.length,2);assert.ok(history.every(h=>Object.keys(h).sort().join(',')==='action,appliedAt,count'&&h.count===1));assert.deepEqual((await read('b')).history,[]);
 assert.deepEqual(db.prepare('SELECT site_id,round_id,action,expected_count FROM community_queue_maintenance_audit ORDER BY applied_at,action').all().map(x=>({...x})),[{site_id:'site-default',round_id:'round-a',action:'remove',expected_count:1},{site_id:'site-default',round_id:'round-a',action:'clear',expected_count:1}]);
 assert.throws(()=>db.exec("UPDATE community_queue_maintenance_audit SET expected_count=2"),/queue_maintenance_immutable/);assert.throws(()=>db.exec("DELETE FROM community_queue_maintenance_audit"),/queue_maintenance_immutable/);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 db.exec("DELETE FROM community_entries WHERE round_id='round-a'; DELETE FROM community_round_options WHERE round_id='round-a'; DELETE FROM community_rounds WHERE id='round-a'");assert.equal(db.prepare('SELECT count(*) n FROM community_queue_maintenance_audit').get().n,0);assert.deepEqual(entries(f,'round-b'),peer);

});
test('queue maintenance: flags/role/domain/race/frozen snapshot fail closed and trigger mismatch is atomic',async t=>{
 const f=await fixture(t),{db,env}=f,action='community-queue-maintenance';
 const read=async(host,who=host)=>data(await f.request(host,who,{action}));
 const post=(host,target,extra={})=>f.request(host,host,{action,method:'POST',body:{action:'clear',confirmed:true,channelId:target.channelId,roundId:target.roundId,bindingVersion:target.bindingVersion,entryKey:null},...extra});
 const target=(await read('a')).target;env.TWITCH_MANAGED_BOT_QUEUE_MAINTENANCE_READY='disabled';assert.equal((await read('a')).code,'disabled');assert.equal((await post('a',target)).status,409);env.TWITCH_MANAGED_BOT_QUEUE_MAINTENANCE_READY='enabled';
 assert.equal((await f.request('a','a',{action,query:'?round=round-b'})).status,403);assert.equal((await post('a',target,{origin:'https://b.test'})).status,400);
 for(const [host,who] of [['a','b'],['b','a'],['a','v']])assert.ok([401,403].includes((await f.request(host,who,{action})).status));
 const b=(await read('b')).target;f.raceWrite(()=>db.exec("UPDATE community_entries SET status='left' WHERE round_id='round-b' AND participant_id='501'"));assert.equal((await post('b',b)).status,409);db.exec("UPDATE community_entries SET status='waiting' WHERE round_id='round-b' AND participant_id='501'");
 f.raceWrite(()=>db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-default' AND user_id='a'"));assert.equal((await post('a',target)).status,403);db.exec("UPDATE site_memberships SET role='admin' WHERE site_id='site-default' AND user_id='a'");
 const b2=(await read('b')).target;f.raceWrite(()=>db.exec("UPDATE site_domains SET status='revoked' WHERE hostname='b.test'"));assert.equal((await post('b',b2)).status,403);db.exec("UPDATE site_domains SET status='verified' WHERE hostname='b.test'");
 const before=entries(f,'round-b');assert.throws(()=>db.prepare("INSERT INTO community_queue_maintenance_audit VALUES(?,?,?,?,?,?,?,?,?)").run(crypto.randomUUID(),'site-other','round-b','b','clear',null,1,'a'.repeat(64),Date.now()),/queue_maintenance_count/);assert.deepEqual(entries(f,'round-b'),before);assert.equal(db.prepare('SELECT count(*) n FROM community_queue_maintenance_audit').get().n,0);
 db.exec("UPDATE community_rounds SET deadline_at=opened_at+1 WHERE id='round-a'");assert.equal((await read('a')).code,'no_owned_open_queue');
 db.exec("DROP TRIGGER community_queue_maintenance_apply");assert.equal((await read('b')).code,'unavailable');
 db.exec("CREATE TRIGGER community_queue_maintenance_apply AFTER INSERT ON community_queue_maintenance_audit BEGIN SELECT 1; END");assert.equal((await read('b')).code,'unavailable');
 db.exec("DROP TABLE community_queue_maintenance_audit");assert.equal((await read('b')).code,'unavailable');
});
