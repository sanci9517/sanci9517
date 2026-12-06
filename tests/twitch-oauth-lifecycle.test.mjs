import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {encryptTwitchToken} from '../src/core/twitch-crypto.ts';
import {getValidTwitchAccessToken,refreshTwitchConnection,revokeTwitchConnection} from '../src/core/twitch-oauth.ts';
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
async function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`CREATE TABLE site_twitch_connections(id TEXT,site_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);`);
 const key='test-encryption-key',a=await encryptTwitchToken(key,'old-access'),r=await encryptTwitchToken(key,'old-refresh');
 db.prepare('INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('id','site','123','owner',a.ciphertext,a.iv,r.ciphertext,r.iv,'[]',new Date(Date.now()+3600000).toISOString(),'connected',null,null,null,null);
 const DB={prepare(sql){const stmt=db.prepare(sql);let params=[];return{bind(...values){params=values;return this},async first(){return stmt.get(...params)??null},async run(){return{meta:{changes:Number(stmt.run(...params).changes)}}}}}};
 const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original});
 return {db,env:{DB,TWITCH_CLIENT_ID:'client',TWITCH_CLIENT_SECRET:'secret',TWITCH_TOKEN_ENCRYPTION_KEY:key},a,read:()=>db.prepare('SELECT * FROM site_twitch_connections').get()};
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
