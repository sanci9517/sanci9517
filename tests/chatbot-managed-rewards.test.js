import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {adminChatbotRoute} from '../src/routes/admin/chatbot.ts';
import {generateTenantSessionToken,hashTenantSessionToken} from '../src/core/auth/session.ts';
import {reserveChatbotReward} from '../src/core/chatbot-rewards.ts';
const A='site-default',B='site-other',origin={[A]:'https://tenant-a.test',[B]:'https://tenant-b.test'};
const data=async r=>{assert.equal(r.status,200,await r.clone().text());assert.equal(r.headers.get('Cache-Control'),'no-store');return (await r.json()).data;};
const reward=(title='Same ID',cost=25,revision=0)=>({rewardId:'same-reward',expectedRevision:revision,title,description:'Manual',cost,enabled:true,stock:5,cooldownSeconds:60,startsAtMs:null,endsAtMs:null,confirm:true});
async function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 INSERT INTO sites VALUES('${A}','Alpha','active'),('${B}','Beta','active');
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 INSERT INTO site_domains VALUES('tenant-a.test','${A}','verified','2026-01-01'),('tenant-b.test','${B}','verified','2026-01-01');
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 INSERT INTO users VALUES('a','a@test','A','viewer',1),('b','b@test','B','viewer',1),('viewer','v@test','V','admin',1);
 CREATE TABLE sessions(user_id TEXT,token_hash TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
 INSERT INTO site_memberships VALUES('a','${A}','admin','active'),('b','${B}','admin','active'),('viewer','${B}','viewer','active');
 CREATE TABLE site_twitch_connections(site_id TEXT PRIMARY KEY,broadcaster_id TEXT,status TEXT);
 CREATE TABLE twitch_managed_bot_registrations(site_id TEXT,state TEXT);
 INSERT INTO twitch_managed_bot_registrations VALUES('${A}','verified'),('${B}','verified');`);
 for(const name of ['0043_chatbot_foundation.sql','0044_chatbot_automation.sql','0045_chatbot_rewards.sql'])db.exec(readFileSync(new URL('../scripts/pending/'+name,import.meta.url),'utf8'));
 const tokens={},hashes={};
 for(const [name,user,site] of [['a','a',A],['a2','a',A],['b','b',B],['b2','b',B],['viewer','viewer',B]]){
  const token=generateTenantSessionToken(),hash=await hashTenantSessionToken(token,site,new Request(origin[site]+'/api/admin/chatbot/reward-list'));tokens[name]=token;hashes[name]=hash;db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(user,hash,'2999-01-01T00:00:00Z');
 }
 let race=null,after=false;
 const env={SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',TWITCH_MANAGED_BOT_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY:'enabled',
 SITE_HOST_BINDINGS:JSON.stringify({'tenant-a.test':A,'tenant-b.test':B}),DB:{prepare(sql){
  const stmt=db.prepare(sql);const query=args=>({bind:(...v)=>query(v),async first(){if(race&&!after&&race.match(sql)){const fn=race.fn;race=null;fn();}const r=stmt.get(...args)??null;if(race&&after&&race.match(sql)){const fn=race.fn;race=null;fn();}return r;},async all(){const rows=stmt.all(...args);if(race&&after&&race.match(sql)){const fn=race.fn;race=null;fn();}return {results:rows};}});return query([]);
 }}};
 const original=globalThis.fetch;globalThis.fetch=()=>{throw Error('UNEXPECTED_TWITCH_IO');};t.after(()=>globalThis.fetch=original);
 const call=(site,actor,action,body={},opts={})=>adminChatbotRoute(new Request((opts.host??origin[site])+'/api/admin/chatbot/'+action+(opts.query??''),{method:opts.method??'POST',headers:{...(tokens[actor]?{Cookie:'sanci9517_session='+tokens[actor]}:{}),Origin:opts.origin??origin[site],'Content-Type':'application/json',...opts.headers},...((opts.method??'POST')==='POST'?{body:typeof body==='string'?body:JSON.stringify(body)}:{})}),env,site,action);
 const snapshot=()=>['chatbot_reward_catalog','chatbot_reward_redemptions','chatbot_reward_history','chatbot_loyalty_balances','chatbot_loyalty_ledger'].map(table=>db.prepare('SELECT * FROM '+table+' ORDER BY site_id').all());
 async function seed(site,broadcaster,bot,cost){
  // Pre-existing private-mode reservation, then retained across bot-mode changes.
  const at=Date.now()-60000,config=JSON.stringify({loyalty:{enabled:true,award:10,dailyCap:50,minIntervalSeconds:60}});
  db.prepare('INSERT INTO chatbot_configs VALUES(?,1,?,1,?,0,?)').run(site,config,config,at);
  db.prepare("INSERT INTO chatbot_subscriptions VALUES(?,?,?,?,'https://example.test/','enabled',?)").run(site,site,broadcaster,bot,at);
  db.prepare("INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at) VALUES(?,?, 'admin',?,?,'bot','cipher','iv','cipher','iv','[]','2030-01-01','connected','2026-01-01')").run(site,site,broadcaster,bot);
  db.prepare("INSERT INTO site_twitch_connections VALUES(?,?,'connected')").run(site,broadcaster);
  db.prepare("INSERT INTO chatbot_loyalty_ledger VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").run(site,'twitch','12345','adjust:seed','adjust',100,100,at,null,null,'admin','seed');
  const r=await reserveChatbotReward(env.DB,{siteId:site,platform:'twitch',userId:'12345'},{rewardId:'same-reward',expectedRewardRevision:1,redemptionId:'same-claim',actorId:'legacy-admin',nowMs:at+1});
  assert.equal(r.status,'applied');assert.equal(r.entry.cost,cost);
  db.prepare("UPDATE chatbot_configs SET paused=1 WHERE site_id=?").run(site);
  db.prepare("UPDATE chatbot_subscriptions SET status='revoked' WHERE site_id=?").run(site);
 }
 return {db,env,call,hashes,snapshot,seed,setRace(match,fn,isAfter=false){race={match,fn};after=isAfter;}};
}
test('first and second tenants can maintain independent catalog revisions and reconcile only their own legacy redemptions',async t=>{
 const f=await fixture(t);
 assert.equal((await data(await f.call(A,'a','reward-save',reward('Alpha',25)))).entry.actor_id,'a');
 assert.equal((await data(await f.call(B,'b','reward-save',reward('Beta',40)))).entry.actor_id,'b');
 await f.seed(A,'100','101',25);await f.seed(B,'200','201',40);
 const a=await data(await f.call(A,'a','reward-list')),b=await data(await f.call(B,'b','reward-list'));
 assert.equal(a.catalog[0].title,'Alpha');assert.equal(b.catalog[0].title,'Beta');assert.equal(a.redemptions[0].cost,25);assert.equal(b.redemptions[0].cost,40);assert.equal(a.reservationAvailable,false);assert.equal(b.reservationAvailable,false);
 assert.equal((await data(await f.call(A,'a','reward-save',reward('Alpha new',35,1)))).entry.revision,2);
 assert.equal((await f.call(A,'a','reward-save',reward('stale Alpha',39,1))).status,409);
 const resolve={redemptionId:'same-claim',expectedStatus:'reserved',decision:'confirmed_failed',reason:'Nem teljesült',confirm:true};
 assert.equal((await data(await f.call(B,'b','reward-resolve',resolve))).entry.status,'refunded');
 assert.equal((await data(await f.call(B,'b','reward-resolve',resolve))).status,'duplicate');
 assert.equal((await data(await f.call(A,'a','reward-list'))).redemptions[0].status,'reserved');
 assert.equal((await data(await f.call(B,'b','reward-history',{redemptionId:'same-claim'}))).history.length,2);
 assert.equal((await data(await f.call(A,'a','reward-history',{redemptionId:'same-claim'}))).history.length,1);
 assert.deepEqual(f.db.prepare('SELECT site_id,balance FROM chatbot_loyalty_balances ORDER BY site_id').all().map(r=>[r.site_id,r.balance]),[[A,75],[B,100]]);
 // Managed reservation is deliberately unavailable, including for the owner.
 const request={rewardId:'same-reward',expectedRewardRevision:1,redemptionId:'new-claim',userId:'12345',confirm:true};
 assert.equal((await f.call(A,'a','reward-reserve',request)).status,403);assert.equal((await f.call(B,'b','reward-reserve',request)).status,403);
 assert.equal(f.db.prepare("SELECT count(*) n FROM chatbot_loyalty_ledger WHERE kind='refund'").get().n,1);
});
test('reward operations fail closed on body, copied sessions, stage, role and authorization races at SQL boundary',async t=>{
 const f=await fixture(t),before=f.snapshot();
 for(const x of [{...reward(),siteId:A},{...reward(),actorId:'a'},{...reward(),confirm:false},{...reward(),cost:0},JSON.stringify(reward()).replace('"cost":25','"cost":25,"cost":30')])assert.equal((await f.call(B,'b','reward-save',x)).status,400);
 assert.equal((await f.call(B,'a','reward-save',reward())).status,401);
 assert.equal((await f.call(B,'viewer','reward-save',reward())).status,403);
 assert.equal((await f.call(B,'b','reward-save',reward(),{origin:origin[A]})).status,400);
 assert.equal((await f.call(B,'b','reward-save',reward(),{query:'?siteId='+A})).status,400);
 assert.equal((await f.call(B,'b','reward-list',{}, {method:'GET'})).status,403);
 f.env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY='disabled';assert.equal((await f.call(B,'b','reward-list')).status,403);f.env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY='enabled';
 f.setRace(sql=>sql.includes('INSERT INTO chatbot_reward_catalog'),()=>f.db.prepare('DELETE FROM sessions WHERE token_hash=?').run(f.hashes.b));
 assert.equal((await f.call(B,'b','reward-save',reward())).status,403);assert.deepEqual(f.snapshot(),before);
 await data(await f.call(B,'b2','reward-save',reward('Beta',40)));
 await f.seed(B,'200','201',40);const seeded=f.snapshot();
 f.setRace(sql=>sql.includes('UPDATE chatbot_reward_redemptions'),()=>f.db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='b'").run(B));
 const resolve={redemptionId:'same-claim',expectedStatus:'reserved',decision:'confirmed_failed',reason:'Nem teljesült',confirm:true};
 assert.equal((await f.call(B,'b2','reward-resolve',resolve)).status,403);assert.deepEqual(f.snapshot(),seeded);
 f.db.prepare("UPDATE site_memberships SET role='admin' WHERE site_id=? AND user_id='b'").run(B);
 f.setRace(sql=>sql.includes('FROM chatbot_reward_catalog r'),()=>f.db.prepare("UPDATE site_domains SET status='revoked' WHERE site_id=?").run(B),true);
 assert.equal((await f.call(B,'b2','reward-list')).status,403);assert.deepEqual(f.snapshot(),seeded);
});
