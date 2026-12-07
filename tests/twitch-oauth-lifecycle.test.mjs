import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {encryptTwitchToken} from '../src/core/twitch-crypto.ts';
import {getValidTwitchAccessToken,refreshTwitchConnection,revokeTwitchConnection,validateDueTwitchChannelConnections} from '../src/core/twitch-oauth.ts';
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
async function fixture(t,managed=false){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`CREATE TABLE sites(id TEXT PRIMARY KEY);INSERT INTO sites VALUES('site'),('other');CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE REFERENCES sites(id),broadcaster_id TEXT,broadcaster_login TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);`);
 const key='test-encryption-key',a=await encryptTwitchToken(key,'old-access'),r=await encryptTwitchToken(key,'old-refresh');
 db.prepare('INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('id','site','123','owner',a.ciphertext,a.iv,r.ciphertext,r.iv,managed?'["channel:bot","channel:read:subscriptions"]':'[]',new Date(Date.now()+3600000).toISOString(),'connected',null,null,null,null);
 if(managed){
  db.prepare('INSERT INTO site_twitch_connections SELECT ?,?, ?, broadcaster_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,last_validated_at,updated_at,refresh_lock_token,refresh_lock_until FROM site_twitch_connections WHERE id=?').run('other-id','other','456','id');
  db.exec(readFileSync(new URL('../scripts/pending/0054_twitch_managed_bot_registration.sql',import.meta.url),'utf8'));
 }
 const DB={prepare(sql){const stmt=db.prepare(sql);let params=[];return{
  bind(...values){params=values;return this},
  async first(){return stmt.get(...params)??null},
  async all(){return {results:stmt.all(...params)}},
  async run(){return{success:true,meta:{changes:Number(stmt.run(...params).changes)}}},
  syncAll(){return{success:true,results:stmt.all(...params)}}
 }},async batch(statements){
  db.exec('BEGIN IMMEDIATE');
  try{const results=statements.map(s=>s.syncAll());db.exec('COMMIT');return results;}
  catch(error){db.exec('ROLLBACK');throw error;}
 }};
 const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original});
 return {db,env:{DB,TWITCH_CLIENT_ID:'client',TWITCH_CLIENT_SECRET:'secret',TWITCH_TOKEN_ENCRYPTION_KEY:key},a,read:()=>db.prepare("SELECT * FROM site_twitch_connections WHERE site_id='site'").get(),epoch:(site='site')=>db.prepare('SELECT generation FROM twitch_managed_channel_generations WHERE site_id=?').get(site).generation};
}
test('in-flight validation cannot revive a revoked connection or overwrite a rotated token',async t=>{
 const f=await fixture(t);
 for(const status of ['revocation_pending','revoked','connected']){
  f.db.prepare('UPDATE site_twitch_connections SET status=?,access_token_ciphertext=?').run('connected',f.a.ciphertext);
  globalThis.fetch=async()=>{f.db.prepare('UPDATE site_twitch_connections SET status=?,access_token_ciphertext=?').run(status,status==='connected'?'rotated':f.a.ciphertext);return json({client_id:'client',user_id:'123',login:'owner',scopes:['other'],expires_in:3600})};
  await assert.rejects(()=>getValidTwitchAccessToken(f.env,'site','actor','id',{forceValidation:true}),/TWITCH_CONNECTION_CHANGED/);
  assert.equal(f.read().status,status);assert.equal(f.read().scopes_json,'[]');
 }
});
test('refresh cannot return unpersisted token after same-row revocation or lock loss',async t=>{
 const f=await fixture(t);
 for(const status of ['revoked','connected']){
  f.db.prepare('UPDATE site_twitch_connections SET status=?,refresh_lock_token=NULL,refresh_lock_until=NULL').run('connected');
  globalThis.fetch=async()=>{f.db.prepare('UPDATE site_twitch_connections SET status=?,refresh_lock_token=NULL').run(status);return json({access_token:'new',refresh_token:'new-refresh',expires_in:3600,scope:[]})};
  await assert.rejects(()=>refreshTwitchConnection(f.env,'site','actor','id'),/TWITCH_CONNECTION_CHANGED/);
  assert.equal(f.read().status,status);assert.equal(f.read().access_token_ciphertext,f.a.ciphertext);
 }
});
test('disconnect does not call provider while another refresh lock is active',async t=>{
 const f=await fixture(t);
 f.db.prepare('UPDATE site_twitch_connections SET refresh_lock_token=?,refresh_lock_until=?').run('lock',new Date(Date.now()+60000).toISOString());
 let calls=0;globalThis.fetch=async()=>{calls++;return json({})};
 await assert.rejects(()=>revokeTwitchConnection(f.env,'site','actor','id'),/TWITCH_REVOKE_STATE_TRANSITION_FAILED/);
 assert.equal(calls,0);assert.equal(f.read().status,'connected');
 f.db.exec('UPDATE site_twitch_connections SET refresh_lock_token=NULL,refresh_lock_until=NULL');
 await revokeTwitchConnection(f.env,'site','actor','id');assert.equal(calls,1);assert.equal(f.read().status,'revoked');
});
test('pending revocation manual reconciliation clears local secrets only on exact tenant and generation',async t=>{
 const f=await fixture(t);const {finalizePendingTwitchDisconnect}=await import('../src/core/twitch-oauth.ts');
 let calls=0;globalThis.fetch=async()=>{calls++;throw Error('must not fetch')};
 assert.equal(await finalizePendingTwitchDisconnect(f.env,'site','id'),false);
 f.db.exec("UPDATE site_twitch_connections SET status='revocation_pending'");
 assert.equal(await finalizePendingTwitchDisconnect(f.env,'other','id'),false);
 assert.equal(await finalizePendingTwitchDisconnect(f.env,'site','stale-id'),false);
 f.db.prepare('UPDATE site_twitch_connections SET refresh_lock_token=?,refresh_lock_until=?').run('lock',new Date(Date.now()+60000).toISOString());
 assert.equal(await finalizePendingTwitchDisconnect(f.env,'site','id'),false);
 f.db.exec('UPDATE site_twitch_connections SET refresh_lock_token=NULL,refresh_lock_until=NULL');
 assert.equal(await finalizePendingTwitchDisconnect(f.env,'site','id'),true);assert.equal(calls,0);
 assert.equal(f.read().status,'revoked');assert.equal(f.read().access_token_ciphertext,'');assert.equal(f.read().refresh_token_ciphertext,'');
 assert.equal(await finalizePendingTwitchDisconnect(f.env,'site','id'),false);
});

const grant=['channel:bot','channel:read:subscriptions'];
const validated=(scopes=grant,overrides={})=>json({client_id:'client',user_id:'123',login:'owner',scopes,expires_in:3550,...overrides});
const refreshResult=()=>json({access_token:'new-access',refresh_token:'new-refresh',expires_in:3600,scope:grant});
test('0054 same-grant validation preserves only current epoch despite expiry and scope order, other tenant untouched',async t=>{
 const f=await fixture(t,true),current=f.epoch(),other=f.epoch('other'),previous=f.read().access_token_expires_at;
 let calls=0;globalThis.fetch=async()=>{calls++;return validated([...grant].reverse())};
 const token=await getValidTwitchAccessToken(f.env,'site','actor','id',{forceValidation:true});
 assert.equal(token,'old-access');assert.equal(calls,1);assert.equal(f.epoch(),current);assert.equal(f.epoch('other'),other);
 assert.notEqual(f.read().access_token_expires_at,previous);assert.deepEqual(JSON.parse(f.read().scopes_json),grant);
 assert.equal(f.read().refresh_lock_token,null);assert.ok(f.read().last_validated_at);
 // A historical registration epoch can never be restored by a normal validation.
 f.db.exec("UPDATE site_twitch_connections SET access_token_expires_at='2026-12-07T01:00:00Z' WHERE site_id='site'");
 const rotated=f.epoch();assert.notEqual(rotated,current);
 await getValidTwitchAccessToken(f.env,'site','actor','id',{forceValidation:true});
 assert.equal(f.epoch(),rotated);assert.notEqual(f.epoch(),current);
});
test('0054 fresh refresh proof preserves epoch and persists both encrypted tokens, does not trust exchange scopes',async t=>{
 const f=await fixture(t,true),current=f.epoch(),other=f.epoch('other');const calls=[];
 globalThis.fetch=async(url,init)=>{calls.push(String(url));if(String(url).endsWith('/token'))return refreshResult();
  assert.equal(init.headers.Authorization,'OAuth new-access');return validated([...grant].reverse());};
 assert.equal(await refreshTwitchConnection(f.env,'site','actor','id'),'new-access');
 assert.deepEqual(calls,['https://id.twitch.tv/oauth2/token','https://id.twitch.tv/oauth2/validate']);
 assert.equal(f.epoch(),current);assert.equal(f.epoch('other'),other);assert.notEqual(f.read().access_token_ciphertext,f.a.ciphertext);
 assert.equal(f.read().refresh_lock_token,null);assert.ok(f.read().last_validated_at);
 assert.deepEqual(JSON.parse(f.read().scopes_json),grant);
 const {decryptTwitchToken}=await import('../src/core/twitch-crypto.ts');
 assert.equal(await decryptTwitchToken(f.env.TWITCH_TOKEN_ENCRYPTION_KEY,f.read().refresh_token_ciphertext,f.read().refresh_token_iv),'new-refresh');
});
test('0054 grant removal or addition rotates epoch; invalid refresh identity cannot return token or retain grant',async t=>{
 const f=await fixture(t,true),current=f.epoch();
 globalThis.fetch=async()=>validated(['channel:bot']);
 await getValidTwitchAccessToken(f.env,'site','actor','id',{forceValidation:true});
 assert.notEqual(f.epoch(),current);assert.deepEqual(JSON.parse(f.read().scopes_json),['channel:bot']);
 const reduced=f.epoch();globalThis.fetch=async url=>String(url).endsWith('/token')?refreshResult():validated(grant,{user_id:'999'});
 await assert.rejects(()=>refreshTwitchConnection(f.env,'site','actor','id'),/TWITCH_TOKEN_IDENTITY_MISMATCH/);
 assert.equal(f.read().status,'reauthorization_required');assert.notEqual(f.epoch(),reduced);
 assert.equal(f.read().access_token_ciphertext,f.a.ciphertext);
});
test('0054 renewal CAS never restores stale epoch after concurrent changes or lost lock',async t=>{
 const f=await fixture(t,true),current=f.epoch();
 let newer;globalThis.fetch=async()=>{
  f.db.exec("UPDATE site_twitch_connections SET access_token_expires_at='2026-12-07T01:00:00Z' WHERE site_id='site'");
  newer=f.epoch();return validated();
 };
 await assert.rejects(()=>getValidTwitchAccessToken(f.env,'site','actor','id',{forceValidation:true}),/TWITCH_CONNECTION_CHANGED/);
 assert.equal(f.epoch(),newer);assert.notEqual(f.epoch(),current);assert.equal(f.read().refresh_lock_token,null);
 globalThis.fetch=async url=>{
  if(String(url).endsWith('/token'))return refreshResult();
  f.db.exec("UPDATE site_twitch_connections SET refresh_lock_token='other-lock',refresh_lock_until='2099-01-01T00:00:00Z' WHERE site_id='site'");
  return validated();
 };
 await assert.rejects(()=>refreshTwitchConnection(f.env,'site','actor','id'),/TWITCH_CONNECTION_CHANGED/);
 assert.equal(f.epoch(),newer);assert.equal(f.read().refresh_lock_token,'other-lock');assert.equal(f.read().access_token_ciphertext,f.a.ciphertext);
});
test('0054 unverified refresh during provider outage persists encrypted refresh safely but never preserves grant or returns token',async t=>{
 const f=await fixture(t,true),old=f.epoch();
 globalThis.fetch=async url=>String(url).endsWith('/token')?refreshResult():json({},503);
 await assert.rejects(()=>refreshTwitchConnection(f.env,'site','actor','id'),/TWITCH_TOKEN_VALIDATION_UNAVAILABLE/);
 assert.notEqual(f.epoch(),old);assert.equal(f.read().scopes_json,'[]');assert.equal(f.read().last_validated_at,null);assert.equal(f.read().refresh_lock_token,null);
 const {decryptTwitchToken}=await import('../src/core/twitch-crypto.ts');
 assert.equal(await decryptTwitchToken(f.env.TWITCH_TOKEN_ENCRYPTION_KEY,f.read().refresh_token_ciphertext,f.read().refresh_token_iv),'new-refresh');
});
test('0054 D1 batch error rolls back both credential rotation and generation preservation',async t=>{
 const f=await fixture(t,true),old=f.epoch(),before=f.read();
 // Make the second statement fail after the 0054 trigger rotated the epoch.
 f.db.exec(`CREATE TRIGGER reject_preservation BEFORE UPDATE OF generation ON twitch_managed_channel_generations
  WHEN NEW.generation='${old}' BEGIN SELECT RAISE(ABORT,'injected batch failure'); END`);
 globalThis.fetch=async()=>validated();
 await assert.rejects(()=>getValidTwitchAccessToken(f.env,'site','actor','id',{forceValidation:true}),/injected batch failure/);
 assert.deepEqual(f.read(),before);assert.equal(f.epoch(),old);
});
test('0054 confirmed identity mismatch on ordinary validation invalidates the current managed grant',async t=>{
 const f=await fixture(t,true),current=f.epoch();
 globalThis.fetch=async()=>validated(grant,{client_id:'other-app'});
 await assert.rejects(()=>getValidTwitchAccessToken(f.env,'site','actor','id',{forceValidation:true}),/TWITCH_TOKEN_IDENTITY_MISMATCH/);
 assert.equal(f.read().status,'reauthorization_required');assert.notEqual(f.epoch(),current);
});
test('0054 validation cannot steal an active refresh lock or re-consent generation',async t=>{
 const f=await fixture(t,true),old=f.epoch();
 globalThis.fetch=async()=>{
  f.db.exec("UPDATE site_twitch_connections SET refresh_lock_token='live-other',refresh_lock_until='2099-01-01T00:00:00Z' WHERE site_id='site'");
  return validated();
 };
 await assert.rejects(()=>getValidTwitchAccessToken(f.env,'site','actor','id',{forceValidation:true}),/TWITCH_CONNECTION_CHANGED/);
 assert.equal(f.epoch(),old);assert.equal(f.read().refresh_lock_token,'live-other');
 f.db.exec("UPDATE site_twitch_connections SET refresh_lock_token=NULL,refresh_lock_until=NULL WHERE site_id='site'");
 globalThis.fetch=async()=>{
  f.db.exec("UPDATE site_twitch_connections SET id='new-id' WHERE site_id='site'");
  return validated();
 };
 await assert.rejects(()=>getValidTwitchAccessToken(f.env,'site','actor','id',{forceValidation:true}),/TWITCH_CONNECTION_CHANGED/);
 assert.notEqual(f.epoch(),old);assert.equal(f.read().id,'new-id');assert.equal(f.read().refresh_lock_token,null);
});
test('0054 actual local D1 batch preserves current epoch; failed CAS never resurrects earlier epoch', {timeout:30000}, async t=>{
 const {Miniflare,convertV4MiniflareOptions}=await import('miniflare');
 const {execFileSync}=await import('node:child_process');
 const source=readFileSync(new URL('../scripts/pending/0054_twitch_managed_bot_registration.sql',import.meta.url),'utf8');
 const statements=JSON.parse(execFileSync('python3',['-c',`import sqlite3,json,sys\ns=sys.stdin.read();b='';out=[]\nfor line in s.splitlines(True):\n b+=line\n if sqlite3.complete_statement(b):out.append(b);b=''\nassert not b.strip()\nprint(json.dumps(out))`],{input:source,encoding:'utf8'}));
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'',d1Databases:{DB:'twitch-renewal-local-d1'}}));t.after(()=>mf.dispose());
 const DB=await mf.getD1Database('DB'),key='local-d1-renewal-key';
 const a=await encryptTwitchToken(key,'old-access'),r=await encryptTwitchToken(key,'old-refresh');
 await DB.batch([
  DB.prepare('CREATE TABLE sites(id TEXT PRIMARY KEY)'),DB.prepare("INSERT INTO sites VALUES('site')"),
  DB.prepare('CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,broadcaster_id TEXT,broadcaster_login TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT)'),
  DB.prepare("INSERT INTO site_twitch_connections VALUES('id','site','123','owner',?,?,?,?,?,?,'connected',NULL,NULL,NULL,NULL)").bind(a.ciphertext,a.iv,r.ciphertext,r.iv,JSON.stringify(grant),new Date(Date.now()+3600000).toISOString()),
  ...statements.map(sql=>DB.prepare(sql))
 ]);
 const env={DB,TWITCH_CLIENT_ID:'client',TWITCH_CLIENT_SECRET:'secret',TWITCH_TOKEN_ENCRYPTION_KEY:key};
 const epoch=()=>DB.prepare("SELECT generation FROM twitch_managed_channel_generations WHERE site_id='site'").first('generation');
 const originalFetch=globalThis.fetch;t.after(()=>globalThis.fetch=originalFetch);
 const old=await epoch();globalThis.fetch=async()=>validated([...grant].reverse());
 assert.equal(await getValidTwitchAccessToken(env,'site','actor','id',{forceValidation:true}),'old-access');
 assert.equal(await epoch(),old);
 globalThis.fetch=async url=>String(url).endsWith('/token')?refreshResult():validated();
 assert.equal(await refreshTwitchConnection(env,'site','actor','id'),'new-access');assert.equal(await epoch(),old);
 let rotated;globalThis.fetch=async()=>{
  await DB.prepare("UPDATE site_twitch_connections SET access_token_expires_at='2026-12-07T01:00:00Z' WHERE site_id='site'").run();
  rotated=await epoch();return validated();
 };
 await assert.rejects(()=>getValidTwitchAccessToken(env,'site','actor','id',{forceValidation:true}),/TWITCH_CONNECTION_CHANGED/);
 assert.notEqual(rotated,old);assert.equal(await epoch(),rotated);
});

test('scheduled channel token maintenance renews an expiring grant and preserves exact managed generation',async t=>{
 const f=await fixture(t,true),other=f.epoch('other'),now=Date.now();
 f.db.prepare("UPDATE site_twitch_connections SET access_token_expires_at=?,last_validated_at=? WHERE site_id='site'").run(new Date(now+60_000).toISOString(),new Date(now-3600000).toISOString());
 f.db.prepare("UPDATE site_twitch_connections SET status='revocation_pending' WHERE site_id='other'").run();
 const epoch=f.epoch(),otherBefore=f.epoch('other'),calls=[];
 globalThis.fetch=async (url,init)=>{
  calls.push([String(url),init.method??"GET"]);
  if(String(url).endsWith('/token'))return json({access_token:'new-access',refresh_token:'new-refresh',expires_in:7200,scope:['channel:bot','channel:read:subscriptions']});
  return json({client_id:'client',user_id:'123',login:'owner',scopes:['channel:bot','channel:read:subscriptions'],expires_in:init.headers.Authorization==='OAuth old-access'?60:7200});
 };
 const report=await validateDueTwitchChannelConnections(f.env,now);
 assert.deepEqual(report,{attempted:1,success:1,failed:0,remaining:false});
 assert.ok(calls.some(([url,method])=>url.endsWith('/token')&&method==='POST'));
 assert.equal(f.epoch(),epoch);assert.equal(f.epoch('other'),otherBefore);assert.notEqual(other,otherBefore);
 assert.equal(f.read().status,'connected');assert.ok(Date.parse(f.read().access_token_expires_at)>now+3600000);
 assert.equal(f.read().refresh_lock_token,null);
 assert.deepEqual(await validateDueTwitchChannelConnections(f.env,now+1),{attempted:0,success:0,failed:0,remaining:false});
});

test('temporary token service failures do not falsely invalidate consent or rotate managed generation',async t=>{
 const f=await fixture(t,true),epoch=f.epoch(),initial=f.read();
 for(const status of [429,503,302]){
  globalThis.fetch=async()=>json({},status);
  await assert.rejects(()=>refreshTwitchConnection(f.env,'site','actor','id'),/TWITCH_TOKEN_VALIDATION_UNAVAILABLE/);
  const row=f.read();assert.equal(row.status,'connected');assert.equal(row.access_token_ciphertext,initial.access_token_ciphertext);assert.equal(row.refresh_lock_token,null);assert.equal(f.epoch(),epoch);
 }
});
