import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {adminChatbotRoute} from '../src/routes/admin/chatbot.ts';
import {generateTenantSessionToken,hashTenantSessionToken} from '../src/core/auth/session.ts';
const A='site-default',B='site-other',origin={[A]:'https://tenant-a.test',[B]:'https://tenant-b.test'},url='/api/admin/chatbot/managed-points-read';
const SCHEMA=readFileSync(new URL('../scripts/pending/0044_chatbot_automation.sql',import.meta.url),'utf8');
async function fixture(t,{write=false}={}){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 INSERT INTO sites VALUES('${A}','Alpha','active'),('${B}','Beta','active');
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 INSERT INTO site_domains VALUES('tenant-a.test','${A}','verified','2026-01-01'),('tenant-b.test','${B}','verified','2026-01-01');
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 INSERT INTO users VALUES('a','a@test','A','viewer',1),('b','b@test','B','viewer',1),('viewer','v@test','V','admin',1),('editor','e@test','E','admin',1);
 CREATE TABLE sessions(user_id TEXT,token_hash TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
 INSERT INTO site_memberships VALUES('a','${A}','admin','active'),('b','${B}','admin','active'),('viewer','${A}','viewer','active'),('editor','${B}','editor','active');`);
 db.exec(SCHEMA);
 const tokens={},hashes={},addSession=async(name,user,site)=>{
  const token=generateTenantSessionToken(),hash=await hashTenantSessionToken(token,site,new Request(origin[site]+url));
  tokens[name]=token;hashes[name]=hash;db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(user,hash,'2999-01-01T00:00:00Z');
 };
 await addSession('a','a',A);await addSession('a2','a',A);await addSession('b','b',B);await addSession('b2','b',B);await addSession('viewer','viewer',A);await addSession('editor','editor',B);
 const log=db.prepare('INSERT INTO chatbot_loyalty_ledger VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
 const at=Date.UTC(2025,0,1),day=Math.floor(at/86400000);
 for(const [site,step,reason] of [[A,1,'ALPHA_PRIVATE_REASON'],[B,2,'BETA_PRIVATE_REASON']]){
  for(let i=1;i<=23;i++)log.run(site,'twitch','12345','activity:PRIVATE_MSG_'+i,'earn',step,i*step,at+i,day,null,null,null);
  log.run(site,'twitch','12345','adjust:PRIVATE_SOURCE','adjust',-3,23*step-3,at+24,null,null,'PRIVATE_ACTOR',reason);
 }
 log.run(A,'twitch','98765','private-zero-user','adjust',1,1,at+30,null,null,'PRIVATE_ACTOR','PRIVATE_REASON');
 log.run(A,'twitch','98765','private-zero-user-2','adjust',-1,0,at+31,null,null,'PRIVATE_ACTOR','PRIVATE_REASON');
 let race=null,afterRace=false,rankProjection=null,accountProjection=null;const privateQueries=[],otherQueries=[];
 const env={SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',TWITCH_MANAGED_BOT_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY:'enabled',
  SITE_HOST_BINDINGS:JSON.stringify({'tenant-a.test':A,'tenant-b.test':B}),DB:{prepare(sql){
   assert.ok(/^\s*SELECT/i.test(sql)||(write&&/^WITH candidate\(/.test(sql)&&sql.includes('INSERT INTO chatbot_loyalty_ledger')),'only SELECT and explicit loyalty append are permitted');const stmt=db.prepare(sql);
   const query=args=>({first:async()=>{
    if(sql.includes('chatbot_loyalty_balances')){privateQueries.push({sql,args});if(race&&!afterRace){const fn=race;race=null;fn();}}
    else otherQueries.push(sql);
    const result=stmt.get(...args)??null;if(sql.includes('chatbot_loyalty_balances')&&race&&afterRace){const fn=race;race=null;fn();}return sql.includes("entries_json")&&rankProjection&&result?rankProjection(result):sql.includes("recent_json")&&accountProjection&&result?accountProjection(result):result;
   }});return {...query([]),bind:(...args)=>{assert.ok(args.length<=100);return query(args);}};
  }}};
 const fetchBefore=globalThis.fetch;globalThis.fetch=()=>{throw Error('UNEXPECTED_TWITCH_IO')};t.after(()=>globalThis.fetch=fetchBefore);
 const call=(site=A,actor='a',body={userId:'12345'},options={})=>adminChatbotRoute(new Request((options.host??origin[site])+'/api/admin/chatbot/'+(options.action??'managed-points-read')+(options.query??''),{
  method:options.method??'POST',headers:{...(tokens[actor]?{Cookie:'sanci9517_session='+tokens[actor]}:{}),Origin:options.origin??origin[site],'Content-Type':'application/json',...(options.headers??{})},
  ...((options.method??'POST')==='POST'?{body:typeof body==='string'?body:JSON.stringify(body)}:{})
 }),env,site,options.action??'managed-points-read');
 const snapshot=()=>[db.prepare('SELECT * FROM chatbot_loyalty_balances ORDER BY site_id,user_id').all(),db.prepare('SELECT * FROM chatbot_loyalty_ledger ORDER BY site_id,user_id,source_key').all()];
 return {db,env,tokens,hashes,call,privateQueries,otherQueries,snapshot,setRankProjection(fn){rankProjection=fn;},setAccountProjection(fn){accountProjection=fn;},setRace(fn,after=false){race=fn;afterRace=after;}};
}
test('private exact viewer lookup is site-scoped, bounded, and redacts identifiers and reasons on the shared virtual ledger',async t=>{
 const f=await fixture(t),before=f.snapshot();
 for(const [site,actor,balance] of [[A,'a',20],[B,'b',43]]){
  const r=await f.call(site,actor);assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'no-store');const d=(await r.json()).data;
  assert.ok(Number.isSafeInteger(d.sampledAt)&&d.sampledAt<=Date.now());assert.equal(d.scope,'site-community-virtual-ledger');assert.equal(d.pointsKind,'sanci_virtual');assert.equal(d.known,true);assert.equal(d.balance,balance);assert.equal(d.recent.length,20);assert.equal(d.hasMore,true);
  assert.deepEqual(d.recent[0],{kind:'adjust',delta:-3,balanceAfter:balance,createdAtMs:Date.UTC(2025,0,1)+24});
  assert.ok(d.recent.slice(1).every(row=>row.kind==='earn'&&row.delta===(site===A?1:2)));
  assert.doesNotMatch(JSON.stringify(d),/PRIVATE|source_key|actor_id|reason|12345|site-default|site-other/);
 }
 const missing=(await (await f.call(B,'b',{userId:'98765'})).json()).data;
 assert.ok(Number.isSafeInteger(missing.sampledAt)&&missing.sampledAt<=Date.now());assert.deepEqual({...missing,sampledAt:0},{sampledAt:0,scope:'site-community-virtual-ledger',pointsKind:'sanci_virtual',known:false,balance:null,held:null,available:null,recent:[],hasMore:false});
 const zero=(await (await f.call(A,'a',{userId:'98765'})).json()).data;assert.equal(zero.known,true);assert.equal(zero.balance,0);assert.equal(zero.recent.length,2);assert.equal(zero.hasMore,false);
 assert.deepEqual(f.snapshot(),before);
 const {sql,args}=f.privateQueries[0],plan=f.db.prepare('EXPLAIN QUERY PLAN '+sql).all(...args).map(r=>r.detail).join('\n');
 assert.match(plan,/SEARCH b USING INDEX sqlite_autoindex_chatbot_loyalty_balances_1/);assert.match(plan,/SEARCH e USING INDEX chatbot_loyalty_history/);assert.doesNotMatch(plan,/SCAN [be]($|\n)/);
});
test('all tenants need the exact active site-admin session, strict input, CSRF and stage readiness before private lookup',async t=>{
 const f=await fixture(t);
 assert.equal((await f.call(A,'')).status,401);assert.equal((await f.call(A,'viewer')).status,403);assert.equal((await f.call(B,'editor')).status,403);
 assert.equal((await f.call(A,'b')).status,401);assert.equal((await f.call(B,'a')).status,401);
 assert.equal((await f.call(A,'a',{userId:'12345'},{host:origin[B]})).status,401);assert.equal((await f.call(B,'b',{userId:'12345'},{host:origin[A]})).status,403);
 for(const body of [{userId:12345},{userId:'012345'},{userId:'0'},{userId:'12345',siteId:B},{userId:'12345',reason:'unneeded'},{userId:'9'.repeat(33)},'{"userId":"1","userId":"12345"}', ' '.repeat(129)+'{"userId":"12345"}'])assert.equal((await f.call(A,'a',body)).status,400);
 assert.equal((await f.call(A,'a',{userId:'12345'},{origin:origin[B]})).status,400);assert.equal((await f.call(A,'a',{userId:'12345'},{headers:{'Sec-Fetch-Site':'cross-site'}})).status,400);
 assert.equal((await f.call(A,'a',{userId:'12345'},{method:'GET'})).status,405);assert.equal((await f.call(A,'a',{userId:'12345'},{query:'?siteId='+B})).status,403);
 f.env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY='disabled';assert.equal((await f.call(A,'a')).status,403);assert.equal((await f.call(B,'b')).status,403);
 f.env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY='enabled';f.env.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY='disabled';assert.equal((await f.call(B,'b')).status,403);
 f.env.SITE_MEMBERSHIP_ENFORCEMENT='disabled';assert.equal((await f.call(A,'a')).status,403);
 assert.equal(f.privateQueries.length,0);
});
test('the same-user alternate session cannot substitute for logout or expiry; atomic membership and active-site fences deny sensitive data',async t=>{
 const f=await fixture(t),before=f.snapshot();
 f.setRace(()=>f.db.prepare('DELETE FROM sessions WHERE token_hash=?').run(f.hashes.a));assert.equal((await f.call(A,'a')).status,403);
 assert.equal((await f.call(A,'a2')).status,200);
 f.setRace(()=>f.db.prepare("UPDATE sessions SET expires_at='2001-01-01T00:00:00Z' WHERE token_hash=?").run(f.hashes.b));assert.equal((await f.call(B,'b')).status,403);
 assert.equal((await f.call(B,'b2')).status,200);
 f.setRace(()=>f.db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='a'").run(A));assert.equal((await f.call(A,'a2')).status,403);
 f.setRace(()=>f.db.prepare("UPDATE sites SET status='inactive' WHERE id=?").run(B));assert.equal((await f.call(B,'b2')).status,403);
 assert.deepEqual(f.snapshot(),before);
});


test('completed managed points projection is withheld after exact session loss despite an alternate login',async t=>{
 const f=await fixture(t),before=f.snapshot();
 f.setRace(()=>f.db.prepare('DELETE FROM sessions WHERE token_hash=?').run(f.hashes.a),true);
 const r=await f.call(A,'a');assert.equal(r.status,403);assert.equal((await r.json()).data,undefined);
 assert.equal((await f.call(A,'a2')).status,200);assert.equal((await f.call(B,'b')).status,200);assert.deepEqual(f.snapshot(),before);
});

const adjustment=(delta=5,sourceId='same-operation',reason='Önkéntes javítás')=>({userId:'12345',delta,reason,sourceId,confirm:true});
const adjusted={action:'points-adjust'},ranked={action:'points-leaderboard'};
test('two tenant point rankings and exact atomic corrections use independent ledgers; no provider call or raw correction data disclosure',async t=>{
 const f=await fixture(t,{write:true});
 // Force a real 51-item sentinel only in tenant A; identical Twitch ID may
 // exist in both tenants, but neither result includes another site's balances.
 const at=Date.UTC(2025,0,1);
 for(let i=100;i<151;i++)f.db.prepare('INSERT INTO chatbot_loyalty_ledger VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(A,'twitch',String(i),'adjust:rank','adjust',1,1,at,null,null,'PRIVATE_ACTOR','PRIVATE_REASON');
 const ranksA=(await (await f.call(A,'a',{},ranked)).json()).data;
 const ranksB=(await (await f.call(B,'b',{},ranked)).json()).data;
 assert.equal(ranksA.hasMore,true);assert.equal(ranksA.entries.length,50);assert.deepEqual(ranksA.entries[0],{user_id:'12345',balance:20,held:0,available:20});
 assert.ok(Number.isSafeInteger(ranksA.sampledAt)&&ranksA.sampledAt<=Date.now());assert.ok(Number.isSafeInteger(ranksB.sampledAt)&&ranksB.sampledAt<=Date.now());assert.deepEqual({...ranksB,sampledAt:0},{sampledAt:0,scope:'site-community-virtual-ledger',pointsKind:'sanci_virtual',entries:[{user_id:'12345',balance:43,held:0,available:43}],hasMore:false});
 for(const [site,actor,delta,expected] of [[A,'a',5,25],[B,'b',-5,38]]){
  const body=adjustment(delta,'same-operation','Érvényes "idézet" \\ ok');
  const r=await f.call(site,actor,body,adjusted);assert.equal(r.status,200);const d=(await r.json()).data;
  assert.equal(d.status,'applied');assert.deepEqual(Object.keys(d.entry).sort(),['balance_after','created_at_ms','delta','kind']);
  assert.equal(d.entry.balance_after,expected);assert.equal(d.entry.delta,delta);assert.doesNotMatch(JSON.stringify(d),/idézet|actor|source|PRIVATE/);
  const retry=(await (await f.call(site,actor,body,adjusted)).json()).data;
  assert.equal(retry.status,'duplicate');assert.deepEqual(retry.entry,d.entry);
  assert.equal((await f.call(site,actor,{...body,delta:delta+1},adjusted)).status,409);
 }
 assert.equal(f.db.prepare("SELECT count(*) n FROM chatbot_loyalty_ledger WHERE source_key='adjust:same-operation'").get().n,2);
 assert.equal((await (await f.call(A,'a',{userId:'12345'})).json()).data.balance,25);
 assert.equal((await (await f.call(B,'b',{userId:'12345'})).json()).data.balance,38);
 const plan=f.privateQueries.find(x=>x.sql.includes('entries_json'));
 assert.match(f.db.prepare('EXPLAIN QUERY PLAN '+plan.sql).all(...plan.args).map(x=>x.detail).join('\n'),/chatbot_loyalty_leaderboard/);
});
test('points adjust exact browser confirmation, target, limits and tenant binding; atomic domain/session loss blocks append',async t=>{
 const f=await fixture(t,{write:true}),before=f.snapshot();
 for(const x of [{...adjustment(),siteId:B},{...adjustment(),confirm:false},{...adjustment(),delta:0},{...adjustment(),delta:1.2},{...adjustment(),userId:'01'},{...adjustment(),reason:'  '},{...adjustment(),reason:'bad\ncontrol'},{...adjustment(),delta:1000001},'{"userId":"1","userId":"12345","delta":5,"reason":"x","sourceId":"s","confirm":true}'])assert.equal((await f.call(A,'a',x,adjusted)).status,400);
 assert.equal((await f.call(B,'b',adjustment(-999),adjusted)).status,409);
 assert.equal((await f.call(B,'a',adjustment(),adjusted)).status,401);
 assert.equal((await f.call(A,'viewer',adjustment(),adjusted)).status,403);
 assert.equal((await f.call(A,'a',adjustment(),{...adjusted,origin:origin[B]})).status,400);
 assert.equal((await f.call(A,'a',adjustment(),{...adjusted,query:'?siteId='+B})).status,403);
 assert.equal((await f.call(A,'a',{siteId:B},ranked)).status,400);
 f.setRace(()=>f.db.prepare("UPDATE site_domains SET status='revoked' WHERE hostname='tenant-a.test'").run());
 assert.equal((await f.call(A,'a',adjustment(),adjusted)).status,403);assert.deepEqual(f.snapshot(),before);
 f.db.prepare("UPDATE site_domains SET status='verified' WHERE hostname='tenant-a.test'").run();
 f.setRace(()=>f.db.prepare('DELETE FROM sessions WHERE token_hash=?').run(f.hashes.b));
 assert.equal((await f.call(B,'b',adjustment(),adjusted)).status,403);assert.deepEqual(f.snapshot(),before);
 assert.equal((await f.call(B,'b2',{},ranked)).status,200);
 f.setRace(()=>f.db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='a'").run(A),true);
 assert.equal((await f.call(A,'a',{},ranked)).status,403);
 assert.deepEqual(f.snapshot(),before);
});

test('canonical total, outstanding holds and available points remain exact across two tenants even when cost runtime and review gates are disabled',async t=>{
 const f=await fixture(t);const nonce='a'.repeat(64);
 f.db.exec("CREATE TABLE twitch_managed_chatbot_cost_holds(site_id TEXT,receipt_nonce TEXT,user_id TEXT,command_id TEXT,cost INTEGER,state TEXT,PRIMARY KEY(site_id,receipt_nonce)); CREATE INDEX twitch_managed_cost_active_account ON twitch_managed_chatbot_cost_holds(site_id,user_id) WHERE state IN ('held','review_required')");
 const insert=f.db.prepare('INSERT INTO twitch_managed_chatbot_cost_holds VALUES(?,?,?,?,?,?)');
 for(const [site,cost,state] of [[A,7,'review_required'],[B,13,'held']]){insert.run(site,nonce,'12345','same-command',cost,state);insert.run(site,'b'.repeat(64),'12345','same-command',2,'settled');}
 f.env.TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY='disabled';f.env.TWITCH_MANAGED_BOT_COST_HOLD_REVIEW_SCHEMA_READY='disabled';
 for(const [site,actor,balance,held] of [[A,'a',20,7],[B,'b',43,13]]){
  const read=await f.call(site,actor);assert.equal(read.status,200);const d=(await read.json()).data;assert.equal(d.balance,balance);assert.equal(d.held,held);assert.equal(d.available,balance-held);
  const rank=(await (await f.call(site,actor,{},ranked)).json()).data;assert.deepEqual(rank.entries[0],{user_id:'12345',balance,held,available:balance-held});
 }
 const plan=f.privateQueries[0];assert.match(f.db.prepare('EXPLAIN QUERY PLAN '+plan.sql).all(...plan.args).map(x=>x.detail).join('\n'),/twitch_managed_cost_active_account/);
 assert.equal((await f.call(B,'a')).status,401);
 f.setRace(()=>f.db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='a'").run(A),true);
 const denied=await f.call(A,'a');assert.equal(denied.status,403);assert.doesNotMatch(await denied.text(),/available|held/);
});

test('private leaderboard seeks bounded tie and lower-balance pages; exact own anchor, live stale cursor and no peer or writes',async t=>{
 const f=await fixture(t);const insert=f.db.prepare('INSERT INTO chatbot_loyalty_balances(site_id,platform,user_id,balance,updated_at_ms) VALUES(?,?,?,?,?)');
 for(let i=1000;i<1112;i++){insert.run(A,'twitch',String(i),i<1060?100:10,1);insert.run(B,'twitch',String(i),i<1060?200:20,1);}
 const before=f.snapshot();
 const first=(await (await f.call(A,'a',{},ranked)).json()).data;assert.equal(first.entries.length,50);assert.equal(first.hasMore,true);assert.equal(first.entries[0].user_id,'1000');assert.equal(first.entries[49].user_id,'1049');
 const body=(d)=>({afterBalance:d.entries.at(-1).balance,afterUserId:d.entries.at(-1).user_id});
 const second=(await (await f.call(A,'a',body(first),ranked)).json()).data;assert.equal(second.entries.length,50);assert.equal(second.entries[0].user_id,'1050');assert.equal(second.entries[10].user_id,'12345');
 const third=(await (await f.call(A,'a',body(second),ranked)).json()).data;assert.equal(third.entries.length,13);assert.equal(third.hasMore,false);
 const expected=f.db.prepare("SELECT user_id,balance FROM chatbot_loyalty_balances WHERE site_id=? AND platform='twitch' AND balance>0 ORDER BY balance DESC,user_id ASC").all(A).map(x=>[x.user_id,x.balance]);assert.deepEqual([...first.entries,...second.entries,...third.entries].map(x=>[x.user_id,x.balance]),expected);
 const peer=(await (await f.call(B,'b',body(first),ranked)).json()).data;assert.equal(peer.cursorStale,true);assert.deepEqual(peer.entries,[]);
 for(const b of [{afterBalance:0,afterUserId:'1049'},{afterBalance:100,afterUserId:'01049'},{...body(first),siteId:B},{afterBalance:1.2,afterUserId:'1049'},'{"afterBalance":100,"afterBalance":200,"afterUserId":"1049"}'])assert.equal((await f.call(A,'a',b,ranked)).status,400);
 assert.equal((await f.call(A,'b',body(first),ranked)).status,401);assert.equal((await f.call(A,'a',body(first),{...ranked,query:'?siteId='+B})).status,403);
 assert.deepEqual(f.snapshot(),before);
 const plan=f.privateQueries.find(x=>x.sql.includes('UNION ALL'));assert.ok(plan);const explain=f.db.prepare('EXPLAIN QUERY PLAN '+plan.sql).all(...plan.args).map(x=>x.detail).join('\n');assert.match(explain,/chatbot_loyalty_leaderboard.*balance=\?/);assert.match(explain,/chatbot_loyalty_leaderboard.*balance</);
 f.db.prepare('UPDATE chatbot_loyalty_balances SET balance=99 WHERE site_id=? AND platform=? AND user_id=?').run(A,'twitch','1049');
 const stale=(await (await f.call(A,'a',body(first),ranked)).json()).data;assert.equal(stale.cursorStale,true);assert.deepEqual(stale.entries,[]);
});

test('private managed activity level is earn-only, capped, same exact tenant viewer and not spendable balance',async t=>{
 const f=await fixture(t),first=(await (await f.call(A,'a')).json()).data,peer=(await (await f.call(B,'b')).json()).data;
 assert.deepEqual(first.level,{pointsKind:'sanci_virtual',basis:'verified_activity_earn_only',earnedProgressCapped:23,level:1,badge:'Kezdő',nextLevelAt:100});assert.equal(first.balance,20);assert.equal(peer.level.earnedProgressCapped,46);assert.equal(peer.balance,43);
 const at=Date.UTC(2025,2,1),log=f.db.prepare('INSERT INTO chatbot_loyalty_ledger VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
 // Earn-only progress reaches the top, then spending or manual adjustments
 // still do not alter the derived capped progress.
 for(let i=0;i<101;i++){const stamp=at+Math.floor(i/10)*86400000+i;log.run(A,'twitch','9999','activity:earn-'+i,'earn',100,(i+1)*100,stamp,Math.floor(stamp/86400000),null,null,null);}
 log.run(A,'twitch','9999','adjust:manual','adjust',-10000,100,at+12*86400000,null,null,'actor','manual correction');
 log.run(B,'twitch','9999','adjust:manual','adjust',10000,10000,at,null,null,'actor','manual points, not activity');
 const before=f.snapshot();
 const a=(await (await f.call(A,'a',{userId:'9999'})).json()).data,b=(await (await f.call(B,'b',{userId:'9999'})).json()).data;
 assert.equal(a.balance,100);assert.deepEqual(a.level,{pointsKind:'sanci_virtual',basis:'verified_activity_earn_only',earnedProgressCapped:10000,level:5,badge:'Legenda',nextLevelAt:null});
 assert.equal(b.balance,10000);assert.equal(b.level.earnedProgressCapped,0);assert.equal(b.level.level,1);
 const missing=(await (await f.call(A,'a',{userId:'8888'})).json()).data;assert.equal(missing.known,false);assert.ok(!Object.hasOwn(missing,'level'));
 assert.equal((await f.call(A,'b',{userId:'9999'})).status,401);assert.equal((await f.call(A,'viewer',{userId:'9999'})).status,403);assert.deepEqual(f.snapshot(),before);
 const plan=f.privateQueries.find(x=>x.sql.includes('AS earned'));assert.ok(plan);const explain=f.db.prepare('EXPLAIN QUERY PLAN '+plan.sql).all(...plan.args).map(x=>x.detail).join('\n');assert.match(explain,/chatbot_loyalty_activity/);
});

test('private seven UTC calendar days are exact earn-only activity, not balance, spend, refund or watchtime; bounded same viewer index',async t=>{
 const f=await fixture(t),day=Math.floor(Date.now()/86400000),log=f.db.prepare('INSERT INTO chatbot_loyalty_ledger VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
 const seed=(site,viewer,entries)=>{let balance=0;for(const [offset,delta,kind,key,reversal] of entries){const stamp=(day+offset)*86400000+10;balance+=delta;log.run(site,'twitch',viewer,key,kind,delta,balance,stamp,kind==='earn'?day+offset:null,reversal??null,kind==='adjust'?'PRIVATE_ACTOR':null,kind==='adjust'?'PRIVATE_REASON':null);}};
 seed(A,'6789',[[-7,100,'earn','outside'],[-6,4,'earn','first'],[-3,9,'earn','middle1'],[-3,11,'earn','middle2'],[-2,500,'adjust','manual'],[-2,-10,'spend','purchase'],[-1,10,'refund','return','purchase']]);
 seed(B,'6789',[[-6,20,'earn','first'],[-1,7,'earn','last']]);
 seed(A,'6790',[[-1,100,'earn','other-viewer']]);
 const before=f.snapshot();
 const a=(await(await f.call(A,'a',{userId:'6789'})).json()).data,b=(await(await f.call(B,'b',{userId:'6789'})).json()).data;
 assert.equal(a.balance,624);assert.equal(a.level.earnedProgressCapped,124);assert.equal(b.balance,27);
 const days=Array.from({length:7},(_,i)=>({utcDay:day-6+i,earned:0,events:0}));days[0].earned=4;days[0].events=1;days[3].earned=20;days[3].events=2;
 assert.deepEqual(a.activityWeek,{basis:'verified_activity_earn_only',utcStartDay:day-6,utcEndDay:day,days,totalEarned:24,events:3,activeDays:2});
 assert.equal(b.activityWeek.totalEarned,27);assert.equal(b.activityWeek.events,2);assert.equal(b.activityWeek.days[5].earned,7);
 const missing=(await(await f.call(B,'b',{userId:'6790'})).json()).data;assert.equal(missing.known,false);assert.equal(Object.hasOwn(missing,'activityWeek'),false);
 const old=(await(await f.call(A,'a')).json()).data;assert.equal(old.activityWeek.totalEarned,0);assert.equal(old.activityWeek.days.length,7);
 assert.doesNotMatch(JSON.stringify(a.activityWeek),/PRIVATE|purchase|return|6789|actor|watchtime/);
 const sample=f.privateQueries.find(x=>x.sql.includes('activity_week_json'));assert.ok(sample);assert.match(sample.sql,/LIMIT 7001/);
 const plan=f.db.prepare('EXPLAIN QUERY PLAN '+sample.sql).all(...sample.args).map(x=>x.detail).join('\n');assert.match(plan,/SEARCH week USING INDEX chatbot_loyalty_activity.*earn_day>\?.*earn_day<\?/);assert.doesNotMatch(plan,/SCAN week/);
 assert.equal((await f.call(A,'b',{userId:'6789'})).status,401);assert.equal((await f.call(A,'viewer',{userId:'6789'})).status,403);assert.deepEqual(f.snapshot(),before);
});


test('rank sample rejects corrupted order, duplicate, anchor and row projection, legacy unscoped first-page shape stays exact',async t=>{
 const f=await fixture(t),before=f.snapshot();
 const normal=(await (await f.call(A,'a',{},ranked)).json()).data;assert.ok(Number.isSafeInteger(normal.sampledAt));assert.equal(normal.entries[0].user_id,'12345');
 for(const mutate of [
  r=>({...r,entries_json:JSON.stringify([{user_id:'12345',balance:20,held:0},{user_id:'12345',balance:10,held:0}])}),
  r=>({...r,entries_json:JSON.stringify([{user_id:'999',balance:10,held:0},{user_id:'1',balance:20,held:0}])}),
  r=>({...r,entries_json:JSON.stringify([{user_id:'12345',balance:20,held:21}])}),
  r=>({...r,cursor_valid:2}),
  r=>({...r,entries_json:JSON.stringify([{user_id:'12345',balance:20,held:0,private:'forged'}])})
 ]){f.setRankProjection(mutate);const r=await f.call(A,'a',{},ranked);assert.ok(r.status>=400);assert.equal((await r.json()).data,undefined);}
 f.setRankProjection(r=>({...r,cursor_valid:1,entries_json:JSON.stringify([{user_id:'12345',balance:20,held:0}])}));assert.ok((await f.call(A,'a',{afterBalance:20,afterUserId:'12345'},ranked)).status>=400);
 f.setRankProjection(null);f.db.exec(readFileSync(new URL('../scripts/pending/0043_chatbot_foundation.sql',import.meta.url),'utf8'));f.env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY='disabled';const legacy=await f.call(A,'a',{},ranked);assert.equal(legacy.status,200);assert.deepEqual((await legacy.json()).data,{entries:[{user_id:'12345',balance:20,held:0,available:20}],pointsKind:'sanci_virtual',hasMore:false});assert.equal((await f.call(B,'b',{},ranked)).status,403);assert.deepEqual(f.snapshot(),before);
});


test('managed per-viewer sample rejects corrupt chronological, sign, timestamp, week and exact row projections; equal times do not claim continuity',async t=>{
 const f=await fixture(t);const time=Date.now()-1000;
 f.db.prepare('INSERT INTO chatbot_loyalty_ledger VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(A,'twitch','12345','adjust:tie-z','adjust',4,24,time,null,null,'PRIVATE_ACTOR','PRIVATE_REASON');
 f.db.prepare('INSERT INTO chatbot_loyalty_ledger VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(A,'twitch','12345','adjust:tie-a','adjust',-1,23,time,null,null,'PRIVATE_ACTOR','PRIVATE_REASON');
 const before=f.snapshot(),r=await f.call(A,'a');assert.equal(r.status,200);const d=(await r.json()).data;assert.ok(Number.isSafeInteger(d.sampledAt));assert.equal(d.balance,23);assert.deepEqual(d.recent.slice(0,2).map(x=>[x.createdAtMs,x.balanceAfter]),[[time,24],[time,23]]);
 const cases=[
  r=>{const x=JSON.parse(r.recent_json);x.reverse();return {...r,recent_json:JSON.stringify(x)};},
  r=>{const x=JSON.parse(r.recent_json);x[0].createdAtMs=Date.now()+60000;return {...r,recent_json:JSON.stringify(x)};},
  r=>{const x=JSON.parse(r.recent_json);x[0].kind='spend';return {...r,recent_json:JSON.stringify(x)};},
  r=>{const x=JSON.parse(r.recent_json);x[0].actorId='forged';return {...r,recent_json:JSON.stringify(x)};},
  r=>{const x=JSON.parse(r.recent_json);x[0].kind='earn';x[0].delta=4;return {...r,recent_json:JSON.stringify(x)};},
  r=>({...r,activity_week_json:JSON.stringify([{utcDay:Math.floor(time/86400000),earned:1,events:1},{utcDay:Math.floor(time/86400000)-1,earned:1,events:1}])}),
  r=>({...r,balance:null})
 ];
 for(const mutate of cases){f.setAccountProjection(mutate);const bad=await f.call(A,'a');assert.ok(bad.status>=400);assert.equal((await bad.json()).data,undefined);}
 f.setAccountProjection(null);assert.equal((await f.call(B,'b')).status,200);assert.deepEqual(f.snapshot(),before);
});
