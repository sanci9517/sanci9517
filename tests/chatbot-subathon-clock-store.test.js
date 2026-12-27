import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';

import {communitySubathonClockRoute,communitySubathonHistoryRoute} from '../src/routes/admin/community-subathon-clock.ts';
import {tenantAdministrationAllowed} from '../src/core/tenant-admin-boundary.ts';
import {generateTenantSessionToken,hashTenantSessionToken} from '../src/core/auth/session.ts';
const path='/api/admin/community/subathon-clock',start=(expectedVersion=0)=>({action:'start',expectedVersion,initialSeconds:120,capSeconds:180});
const migration=name=>readFileSync(new URL('../scripts/pending/'+name+'.sql',import.meta.url),'utf8');
async function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT,token_hash TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(site_id TEXT,user_id TEXT,role TEXT,status TEXT,PRIMARY KEY(site_id,user_id));
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,broadcaster_id TEXT,broadcaster_login TEXT,status TEXT,updated_at TEXT,scopes_json TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,access_token_expires_at TEXT,refresh_lock_token TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT);
 INSERT INTO sites VALUES('site-default','First','active'),('site-other','Other','active');
 INSERT INTO site_domains VALUES('a.test','site-default','verified','2026-01-01'),('b.test','site-other','verified','2026-01-01');
 INSERT INTO users VALUES('a','a@test','A','viewer',1),('b','b@test','B','viewer',1),('c','c@test','C','viewer',1);
 INSERT INTO site_memberships VALUES('site-default','a','admin','active'),('site-other','b','admin','active'),('site-default','c','admin','active');
 INSERT INTO site_twitch_connections VALUES('conn-a','site-default','100','a','connected','2026-01-01','["channel:bot"]','SECRET-A','iv','2999-01-01',NULL,'refresh','refreshiv'),('conn-b','site-other','100','b','connected','2026-01-01','["channel:bot"]','SECRET-B','iv','2999-01-01',NULL,'refresh','refreshiv');`);
 db.exec(migration('0054_twitch_managed_bot_registration'));db.exec(migration('0134_community_subathon_clock'));
 const token={};for(const [host,who,site] of [['a','a','site-default'],['b','b','site-other'],['a','c','site-default']]){token[who]=generateTenantSessionToken();const hash=await hashTenantSessionToken(token[who],site,new Request('https://'+host+'.test'));db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(who,who,hash,'2999-01-01');}
 let beforeWrite=null,writes=0;
 const env={CREATOR_SUBATHON_CLOCK_READY:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'a.test':'site-default','b.test':'site-other'}),DB:{prepare(sql){const stmt=db.prepare(sql);let params;return{bind(...p){params=p;return this;},async first(){if(sql.startsWith('INSERT INTO community_subathon_clock_events')){writes++;if(beforeWrite){const f=beforeWrite;beforeWrite=null;f();}}return stmt.get(...params)??null;},async all(){return {results:stmt.all(...params)};},async run(){return {meta:{changes:Number(stmt.run(...params).changes)}};}};}}};
 const req=(host,who=host,body,options={})=>{const origin='https://'+host+'.test',site=options.site??(host==='a'?'site-default':'site-other');return (options.history?communitySubathonHistoryRoute:communitySubathonClockRoute)(new Request(origin+(options.history?path+'-history':path)+(options.query??''),{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+token[who],...(body!==undefined?{'Origin':options.origin??origin,'Content-Type':'application/json','Sec-Fetch-Site':options.fetchSite??'same-origin'}:{})},...(body!==undefined?{body:options.raw??JSON.stringify(body)}:{})}),env,site);};
 return {db,env,req,token,get writes(){return writes;},race(fn){beforeWrite=fn;}};
}


const data=async r=>{assert.equal(r.status,200,await r.clone().text());assert.equal(r.headers.get('Cache-Control'),'no-store');return r.json();};
const body=(context,operation,requestId=crypto.randomUUID())=>({confirm:true,context,requestId,...operation});
test('private subathon storage persists server time and rejects stale versions, reused IDs and crossed contexts',async t=>{
 const f=await fixture(t),{env,db,req}=f;assert.equal(tenantAdministrationAllowed(env,'site-other',path,'GET'),true);assert.equal(tenantAdministrationAllowed(env,'site-other',path,'POST'),true);
 const a=await data(await req('a')),b=await data(await req('b'));assert.notEqual(a.context,b.context);assert.equal(a.clock,null);assert.equal(b.clock,null);
 const shared=crypto.randomUUID();assert.equal((await req('a','c',body(a.context,start(),shared))).status,403);assert.equal((await req('a','a',body(b.context,start(),shared))).status,403);
 const ar=await data(await req('a','a',body(a.context,start(),shared))),br=await data(await req('b','b',body(b.context,{...start(),initialSeconds:60},shared)));
 assert.equal(ar.clock.version,1);assert.equal(ar.clock.state,'running');assert.equal(ar.clock.allocatedMs,120000);assert.equal(br.clock.allocatedMs,60000);
 assert.doesNotMatch(JSON.stringify(ar),/SECRET|conn-a|actor_id|channel_generation|requestId/);
 assert.equal((await req('a','a',body(a.context,start()))).status,409);assert.equal((await req('a','a',body(a.context,{action:'pause',expectedVersion:1},shared))).status,409);
 const paused=await data(await req('a','a',body(a.context,{action:'pause',expectedVersion:1})));assert.equal(paused.clock.version,2);assert.equal(paused.clock.state,'paused');
 const fresh=await data(await req('a'));assert.equal(fresh.clock.remainingMs,paused.clock.remainingMs);assert.equal(fresh.clock.allocatedMs,120000);
 const adjusted=await data(await req('a','a',body(a.context,{action:'adjust',expectedVersion:2,deltaSeconds:3600})));assert.equal(adjusted.clock.allocatedMs,180000);assert.equal(adjusted.clock.remainingMs,paused.clock.remainingMs+60000);
 assert.equal((await req('a','a',body(a.context,{action:'adjust',expectedVersion:3,deltaSeconds:1}))).status,409);
 const resumed=await data(await req('a','a',body(a.context,{action:'resume',expectedVersion:3})));assert.equal(resumed.clock.state,'running');
 const ended=await data(await req('a','a',body(a.context,{action:'end',expectedVersion:4})));assert.equal(ended.clock.state,'ended');assert.equal(ended.clock.remainingMs,0);
 assert.equal((await data(await req('b'))).clock.version,1);
 assert.throws(()=>db.exec("UPDATE community_subathon_clock_events SET remaining_ms=1000"),/subathon_clock_immutable/);
 assert.throws(()=>db.exec("DELETE FROM community_subathon_clock_events"),/subathon_clock_immutable/);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});
test('subathon denies expired actor, changed account, schema drift, forged transitions and unready feature',async t=>{
 const f=await fixture(t),{db,req,env}=f;const a=await data(await req('a'));
 assert.equal((await req('a','b')).status,401);assert.equal((await req('a','a',undefined,{query:'?site=other'})).status,404);
 assert.equal((await req('a','a',body(a.context,start()),{origin:'https://b.test'})).status,403);assert.equal((await req('a','a',body(a.context,{...start(),reward:1}))).status,400);
 f.race(()=>db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-default' AND user_id='a'"));assert.equal((await req('a','a',body(a.context,start()))).status,403);
 db.exec("UPDATE site_memberships SET role='admin' WHERE site_id='site-default' AND user_id='a'");
 f.race(()=>db.exec("UPDATE site_domains SET status='revoked' WHERE hostname='a.test'"));assert.equal((await req('a','a',body(a.context,start()))).status,403);db.exec("UPDATE site_domains SET status='verified' WHERE hostname='a.test'");
 assert.equal(db.prepare('SELECT count(*) n FROM community_subathon_clock_events').get().n,0);
 db.exec("UPDATE site_twitch_connections SET access_token_ciphertext='changed' WHERE site_id='site-default'");const changed=await data(await req('a'));assert.notEqual(changed.context,a.context);assert.equal(changed.clock,null);
 assert.equal((await req('a','a',body(a.context,start()))).status,403);
 const ar=await data(await req('a','a',body(changed.context,start())));assert.equal(ar.clock.version,1);
 const row=db.prepare("SELECT * FROM community_subathon_clock_events WHERE site_id='site-default'").get();
 const forged={...row,request_id:crypto.randomUUID(),version:2,action:'adjust',delta_ms:3600000,allocated_ms:row.allocated_ms,remaining_ms:180000,deadline_ms:row.recorded_at_ms+180000};
 assert.throws(()=>db.prepare("INSERT INTO community_subathon_clock_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(...Object.values(forged)),/subathon_clock_transition/);
 db.exec("DROP TRIGGER community_subathon_clock_guard");db.exec("CREATE TRIGGER community_subathon_clock_guard BEFORE INSERT ON community_subathon_clock_events BEGIN SELECT 1; END");assert.equal((await req('a','a')).status,503);
 env.CREATOR_SUBATHON_CLOCK_READY='disabled';assert.equal((await req('a','a')).status,503);
});

test('private subathon history is explicit read-only, scoped, bounded and excludes actor identities',async t=>{
 const f=await fixture(t),{db,req,env}=f;const a=await data(await req('a')),b=await data(await req('b'));
 assert.equal(tenantAdministrationAllowed(env,'site-other',path+'-history','GET'),true);assert.equal(tenantAdministrationAllowed(env,'site-other',path+'-history','POST'),false);
 const h=(host,who=host)=>req(host,who,undefined,{history:true});
 assert.deepEqual((await data(await h('a'))).history,[]);
 await data(await req('a','a',body(a.context,start())));await data(await req('b','b',body(b.context,{...start(),initialSeconds:60})));
 await data(await req('a','a',body(a.context,{action:'pause',expectedVersion:1})));await data(await req('a','a',body(a.context,{action:'adjust',expectedVersion:2,deltaSeconds:5})));
 const ar=await data(await h('a')),br=await data(await h('b'));assert.equal(ar.version,3);assert.equal(br.version,1);assert.equal(ar.context,a.context);assert.equal(br.context,b.context);
 assert.deepEqual(ar.history.map(x=>[x.version,x.action,x.deltaSeconds]),[[3,'adjust',5],[2,'pause',null],[1,'start',null]]);
 assert.equal(br.history[0].allocatedMs,60000);
 assert.doesNotMatch(JSON.stringify(ar),/SECRET|conn-a|actor_id|sessionHash|requestId|generation/);
 assert.equal((await h('a','b')).status,401);assert.equal((await req('a','a',undefined,{history:true,query:'?site=other'})).status,404);
 assert.equal((await req('a','a',body(a.context,{action:'end',expectedVersion:3}),{history:true})).status,405);
 assert.equal(db.prepare('SELECT count(*) n FROM community_subathon_clock_events').get().n,4);
 db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-default' AND user_id='a'");
 assert.ok([401,403].includes((await h('a')).status));assert.equal((await data(await h('b'))).history.length,1);
});
