import {expandPrivateAdminReadyPack} from '../src/core/private-admin-ready-pack.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {hashTenantSessionToken,generateTenantSessionToken} from '../src/core/auth/session.ts';
import {namedCounterRoute,NAMED_COUNTER_ADMIN_PATH as path} from '../src/routes/admin/chatbot-named-counters.ts';
import {mutateNamedCounter,readNamedCounters,validNamedCounterMutation,namedCounterCapability} from '../src/core/chatbot-named-counters.ts';
const migration=readFileSync(new URL('../scripts/pending/0082_chatbot_named_integer_counters.sql',import.meta.url),'utf8');
const A='site-default',B='creator_b',AO='https://a.test',BO='https://b.test';
async function fixture(t,schema=true){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 INSERT INTO sites VALUES('${A}','A','active'),('${B}','B','active');
 CREATE TABLE site_domains(hostname TEXT,site_id TEXT,status TEXT,verified_at TEXT);
 INSERT INTO site_domains VALUES('a.test','${A}','verified','2026-01-01'),('b.test','${B}','verified','2026-01-01');
 CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,status TEXT,role TEXT);
 INSERT INTO site_memberships VALUES('admin-a','${A}','active','admin'),('admin-b','${B}','active','admin'),('viewer','${A}','active','viewer');
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 INSERT INTO users VALUES('admin-a','a@test','A','admin',1),('admin-b','b@test','B','admin',1),('viewer','v@test','V','viewer',1);
 CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);`);
 if(schema)db.exec(migration);
 const actors={};for(const [userId,siteId,origin] of [['admin-a',A,AO],['admin-b',B,BO],['viewer',A,AO]]){
  const token=generateTenantSessionToken(),sessionHash=await hashTenantSessionToken(token,siteId,new Request(origin));
  db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(sessionHash,userId,'2999-01-01T00:00:00Z');actors[userId]={userId,sessionHash,token,siteId,origin};
 }
 let before=null;const queries=[];
 const DB={prepare(sql){return {bind(...args){const stmt=db.prepare(sql);return {first:async(col)=>{queries.push(sql);if(before)before(sql);const v=stmt.get(...args);return col?v?.[col]??null:v??null;},all:async()=>{queries.push(sql);if(before)before(sql);return {results:stmt.all(...args)}}}}}}};
 const env={DB,SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',TWITCH_MANAGED_BOT_NAMED_COUNTER_READY:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'a.test':A,'b.test':B})};
 const route=(actor,method='GET',body,opts={})=>{const origin=opts.origin??actor.origin,site=opts.site??actor.siteId;return namedCounterRoute(new Request(origin+path+(opts.query??''),{method,headers:{...(actor?.token?{Cookie:'sanci9517_session='+actor.token}:{}),...(method==='POST'?{'Origin':opts.requestOrigin??origin,'Content-Type':'application/json'}:{})},...(body===undefined?{}:{body:typeof body==='string'?body:JSON.stringify(body)})}),env,site);};
 return {db,env,actors,route,queries,hook:f=>{before=f;}};
}
const mutation=(operation,counterId,expectedRevision,value,requestId=randomUUID())=>({operation,counterId,expectedRevision,requestId,...(value===undefined?{}:{value})});
const body=(...args)=>({confirm:true,...mutation(...args)});
test('BR-04 named integer ledger exact tenant CAS, replay protection, bounded history and archived restore',async t=>{
 const f=await fixture(t),a=f.actors['admin-a'],b=f.actors['admin-b'];let clock=Date.now()-3*3600000;const m=(site,actor,x,now=(clock+=61000))=>mutateNamedCounter(f.env,site,actor,x,now);
 assert.equal((await m(A,a,mutation('create','wins',0,2))).counter.value,2);
 assert.equal((await m(B,b,mutation('create','wins',0,10))).counter.value,10);
 const req=mutation('add','wins',1,3),results=await Promise.all([m(A,a,req),m(A,a,req),m(A,a,mutation('add','wins',1,7))]);
 assert.equal(results.filter(x=>x.code==='ok').length,1);assert.equal(results.filter(x=>x.code==='conflict').length,2);
 assert.equal((await readNamedCounters(f.env,A,a,'wins')).counters[0].value,5);
 assert.equal((await readNamedCounters(f.env,B,b,'wins')).counters[0].value,10);
 assert.equal((await m(A,a,mutation('sub','wins',2,2))).counter.value,3);
 assert.equal((await m(A,a,mutation('set','wins',3,1000000000))).counter.value,1000000000);
 assert.equal((await m(A,a,mutation('add','wins',4,1))).code,'conflict');
 assert.equal((await m(A,a,mutation('archive','wins',4))).counter.archived,true);
 assert.equal((await m(A,a,mutation('reset','wins',5))).code,'conflict');
 assert.equal((await m(A,a,mutation('restore','wins',5))).counter.archived,false);
 assert.equal((await m(A,a,mutation('reset','wins',6))).counter.value,0);
 for(let rev=7;rev<120;rev++)assert.equal((await m(A,a,mutation('add','wins',rev,1))).code,'ok');
 const history=await readNamedCounters(f.env,A,a,'wins');assert.ok(Number.isSafeInteger(history.sampledAt));assert.equal(history.history.length,100);assert.equal(history.history[0].revision,120);assert.equal(history.history.at(-1).revision,21);
 assert.equal((await readNamedCounters(f.env,B,b,'wins')).history.length,1);
 assert.doesNotMatch(JSON.stringify(history),/admin-a|sessionHash|request_id/);
 assert.equal((await m(A,b,mutation('set','wins',120,12))).code,'authorization_changed');
 assert.equal((await m(A,a,req)).code,'conflict','pruned old request cannot replay stale revision');
 assert.throws(()=>f.db.exec("UPDATE chatbot_named_counter_history SET value=1 WHERE counter_id='wins'"),/immutable_named_counter_history/);
 for(let i=0;i<49;i++)assert.equal((await m(A,a,mutation('create','x'+i,0,0))).code,'ok');
 assert.equal((await m(A,a,mutation('create','overflow',0,0))).code,'conflict');
 assert.equal((await readNamedCounters(f.env,A,a)).counters.length,50);
 assert.equal((await readNamedCounters(f.env,B,b)).counters.length,1);
});
test('BR-04 no collection when gate or schema missing; exact payload rejects arbitrary scopes, numbers and malformed IDs',async t=>{
 const f=await fixture(t,false),a=f.actors['admin-a'];
 const original=f.queries.length;f.env.TWITCH_MANAGED_BOT_NAMED_COUNTER_READY='disabled';assert.equal((await readNamedCounters(f.env,A,a)).code,'disabled');assert.equal((await mutateNamedCounter(f.env,A,a,mutation('create','test',0,0))).code,'disabled');assert.equal(f.queries.length,original);
 f.env.TWITCH_MANAGED_BOT_NAMED_COUNTER_READY='enabled';assert.equal((await readNamedCounters(f.env,A,a)).code,'schema_unavailable');
 for(const x of [mutation('create','constructor',0,0),mutation('create','A',0,0),mutation('create','a',0,1.5),mutation('add','a',1,0),mutation('sub','a',1,-1),mutation('reset','a',1,2),mutation('create','a',1,0),{...mutation('create','a',0,0),siteId:B}])assert.equal(validNamedCounterMutation(x),false,JSON.stringify(x));
});
test('BR-04 authenticated route binds exact site, rejects foreign origin, duplicate keys and concurrent revocation',async t=>{
 const f=await fixture(t),a=f.actors['admin-a'],b=f.actors['admin-b'],v=f.actors.viewer;
 assert.equal((await f.route({...a,token:''})).status,401);assert.equal((await f.route(v)).status,403);
 assert.equal((await f.route(a,'POST',body('create','wins',0,1),{requestOrigin:'https://foreign.test'})).status,403);
 assert.equal((await f.route(a,'POST',body('create','wins',0,1),{site:B,origin:BO})).status,401);
 assert.equal((await f.route(a,'GET',undefined,{query:'?siteId=creator_b'})).status,400);
 const duplicate=JSON.stringify(body('create','wins',0,1)).replace('"operation":"create"','"operation":"create","operation":"set"');assert.equal((await f.route(a,'POST',duplicate)).status,400);
 assert.equal((await f.route(a,'POST',body('create','wins',0,1))).status,200);
 assert.equal((await f.route(b,'POST',body('create','wins',0,9))).status,200);
 const read=await f.route(a,'GET',undefined,{query:'?counter=wins'});assert.equal(read.status,200);assert.equal(read.headers.get('Cache-Control'),'no-store');const result=await read.json();assert.equal(result.counters[0].value,1);assert.equal(result.history[0].value,1);assert.ok(result.sampledAt>=result.history[0].updatedAtMs&&result.sampledAt<=Date.now());assert.deepEqual(Object.keys(result).sort(),["code","counters","history","sampledAt"]);assert.doesNotMatch(JSON.stringify(result),/admin-a|admin-b|session|request_id/);
 // Revocation between route admission and exact mutation WHERE removes all writes.
 f.hook(sql=>{if(sql.startsWith('WITH current AS MATERIALIZED'))f.db.exec("UPDATE site_memberships SET role='viewer' WHERE user_id='admin-b'");});
 assert.equal((await f.route(b,'POST',body('add','wins',1,5))).status,403);
 assert.equal(f.db.prepare("SELECT count(*) n FROM chatbot_named_counter_history WHERE site_id=?").get(B).n,1);
 f.hook(null);
 assert.equal((await f.route(a,'POST',body('add','wins',1,4))).status,200);
 assert.equal((await f.route(a,'POST',body('add','wins',1,4))).status,409);
 assert.equal((await f.route(a,'GET',undefined,{query:'?counter=wins&counter=evil'})).status,400);
});

test('BR-04 quota survives trimmed history and limits per-site minute/day and shared global day atomically',async t=>{
 const f=await fixture(t),a=f.actors['admin-a'],b=f.actors['admin-b'],now=Date.now(),m=(site,actor,x,at=now)=>mutateNamedCounter(f.env,site,actor,x,at);
 assert.equal((await m(A,a,mutation('create','quota',0,0))).code,'ok');
 for(let revision=1;revision<20;revision++)assert.equal((await m(A,a,mutation('add','quota',revision,1))).code,'ok');
 assert.equal((await m(A,a,mutation('add','quota',20,1))).code,'limit_reached');
 assert.equal((await m(B,b,mutation('create','quota',0,0))).code,'ok','independent per-site minute cap');
 const next=now+60000;assert.equal((await m(A,a,mutation('add','quota',20,1),next)).code,'ok');
 // Stage exact stored quota values in disposable SQLite; the same trigger
 // rejects a racing second mutation regardless of old history length.
 const day=Math.floor(next/86400000);
 f.db.prepare("UPDATE chatbot_named_counter_quota SET used=200 WHERE scope_id=? AND bucket_kind='day' AND bucket=?").run('site:'+A,day);
 assert.equal((await m(A,a,mutation('add','quota',21,1),next)).code,'limit_reached');
 f.db.prepare("UPDATE chatbot_named_counter_quota SET used=5000 WHERE scope_id='global' AND bucket_kind='day' AND bucket=?").run(day);
 assert.equal((await m(B,b,mutation('add','quota',1,1),next)).code,'limit_reached');
 assert.equal(f.db.prepare("SELECT count(*) n FROM chatbot_named_counter_history WHERE site_id=?").get(A).n,21);
});


test('approved 0082 production readiness enables first-site admin without widening the independent secondary tenant gate',()=>{
 const vars=expandPrivateAdminReadyPack(JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8')).vars);
 assert.equal(vars.TWITCH_MANAGED_BOT_NAMED_COUNTER_READY,'enabled');
 assert.equal(namedCounterCapability(vars,A),true);
 assert.equal(namedCounterCapability({...vars,SITE_TENANT_ADMIN_ENABLED:undefined},B),false);
 assert.equal(namedCounterCapability({...vars,SITE_TENANT_ADMIN_ENABLED:'enabled'},B),true);
 for(const field of ['SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_MANAGED_BOT_NAMED_COUNTER_READY']){
  assert.equal(namedCounterCapability({...vars,[field]:'disabled'},A),false);
  assert.equal(namedCounterCapability({...vars,SITE_TENANT_ADMIN_ENABLED:'enabled',[field]:'disabled'},B),false);
 }
 assert.equal(namedCounterCapability({...vars,SITE_TENANT_ADMIN_ENABLED:'enabled',TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'disabled'},B),false);
});


test('BR04 exact list and history head race, chronological arithmetic and corrupt chain fail closed',async t=>{
 const f=await fixture(t),a=f.actors['admin-a'],b=f.actors['admin-b'],at=Date.now()-1000;assert.equal((await mutateNamedCounter(f.env,A,a,mutation('create','wins',0,2),at)).code,'ok');assert.equal((await mutateNamedCounter(f.env,B,b,mutation('create','wins',0,9),at)).code,'ok');
 let inserted=false;f.hook(sql=>{if(!inserted&&sql.startsWith('SELECT counter_id,revision,value,archived,occurred_at_ms,operation')){inserted=true;f.db.prepare("INSERT INTO chatbot_named_counter_history VALUES(?,?,?,?,?,?,?,?,?,?,?)").run(A,'wins',2,randomUUID(),'admin-a','add',3,2,5,0,at+1);}});const raced=await readNamedCounters(f.env,A,a,'wins');assert.equal(raced.code,'storage_unavailable');assert.equal(Object.hasOwn(raced,'counters'),false);assert.equal(Object.hasOwn(raced,'history'),false);f.hook(null);const current=await readNamedCounters(f.env,A,a,'wins');assert.equal(current.code,'ok');assert.deepEqual(current.history.map(x=>[x.revision,x.previousValue,x.value]),[[2,2,5],[1,null,2]]);assert.equal((await readNamedCounters(f.env,B,b,'wins')).counters[0].value,9);assert.deepEqual((await readNamedCounters(f.env,A,a,'absent')).history,[]);
 // Replace only the immutable-update trigger in disposable SQLite to emulate corrupt storage. Runtime gate and production schema remain untouched.
 f.db.exec("DROP TRIGGER chatbot_named_counter_history_no_update; CREATE TRIGGER chatbot_named_counter_history_no_update BEFORE UPDATE ON chatbot_named_counter_history BEGIN SELECT 1; END;");f.db.prepare("UPDATE chatbot_named_counter_history SET previous_value=99 WHERE site_id=? AND counter_id='wins' AND revision=2").run(A);assert.equal((await readNamedCounters(f.env,A,a,'wins')).code,'storage_unavailable');assert.equal((await readNamedCounters(f.env,B,b,'wins')).code,'ok');
});
