import test from 'node:test';
import assert from 'node:assert/strict';
import { readTwitchPermissionQuery, encodeTwitchPermissionState, decodeTwitchPermissionState, parseTwitchPermissionState, assertTwitchPermissionGrant } from '../src/core/twitch-permission-state.ts';
import { createTwitchAuthorizationUrl, exchangeTwitchCode } from '../src/core/twitch-oauth.ts';
import { TWITCH_PERMISSION_SCOPES } from '../src/core/twitch-permission-catalog.ts';
import { hashTwitchOAuthState } from '../src/core/twitch-crypto.ts';
const nonce='a'.repeat(43), base='https://example.test/api/integrations/twitch/connect';
const req=(query='')=>new Request(base+query);
const scope=['user:write:chat'];
const envConfig={TWITCH_CLIENT_ID:'test-client',TWITCH_CLIENT_SECRET:'test-secret',TWITCH_TOKEN_ENCRYPTION_KEY:'test-encryption-key'};
const json=value=>new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json'}});
test('selected query permits exact known scopes and rejects malformed/empty input',()=>{
 assert.equal(readTwitchPermissionQuery(new URL(base)),null);
 assert.deepEqual(readTwitchPermissionQuery(new URL(base+'?preset=custom&scope=user%3Awrite%3Achat')),scope);
 for(const q of ['?preset=minimal','?preset=custom','?preset=custom&scope=*','?preset=custom&scope=user:write:chat&scope=user:write:chat','?preset=streamer&scope=user:write:chat','?preset=streamer&preset=moderator','?scope=user:write:chat']) assert.throws(()=>readTwitchPermissionQuery(new URL(base+q)),/TWITCH_PERMISSION_SELECTION_INVALID/);
});
test('versioned scope state is bounded and reversible, legacy unaffected',()=>{
 const state=encodeTwitchPermissionState(nonce,scope);assert.ok(state.length<128);assert.deepEqual(decodeTwitchPermissionState(state),scope);assert.equal(decodeTwitchPermissionState(nonce),null);
 assert.throws(()=>decodeTwitchPermissionState('p1.'+nonce+'.0000000000000'));
 assert.throws(()=>encodeTwitchPermissionState(nonce,['*']));
 assert.throws(()=>encodeTwitchPermissionState(nonce,[]));
 const snapshot='b'.repeat(43), all=encodeTwitchPermissionState(nonce,TWITCH_PERMISSION_SCOPES,snapshot);
 assert.ok(all.startsWith('p8.'));assert.ok(all.length<128);assert.equal(parseTwitchPermissionState(all).snapshot,snapshot);assert.deepEqual(decodeTwitchPermissionState(all).sort(),[...TWITCH_PERMISSION_SCOPES].sort());assert.throws(()=>encodeTwitchPermissionState(nonce,['channel:bot']));
 assert.deepEqual(decodeTwitchPermissionState('p2.'+nonce+'.10000000000000.'+snapshot),['channel:bot']);
 assert.throws(()=>decodeTwitchPermissionState('p2.'+nonce+'.20000000000000.'+snapshot));
 assert.deepEqual(decodeTwitchPermissionState(encodeTwitchPermissionState(nonce,['analytics:read:games'],snapshot)),['analytics:read:games']);
 assert.deepEqual(decodeTwitchPermissionState('p3.'+nonce+'.40000000000000.'+snapshot),['analytics:read:games']);
 assert.throws(()=>decodeTwitchPermissionState('p3.'+nonce+'.80000000000000.'+snapshot));
 assert.deepEqual(decodeTwitchPermissionState(encodeTwitchPermissionState(nonce,['channel:read:redemptions'],snapshot)),['channel:read:redemptions']);
 assert.deepEqual(decodeTwitchPermissionState('p4.'+nonce+'.80000000000000.'+snapshot),['channel:read:redemptions']);
 assert.deepEqual(decodeTwitchPermissionState('p5.'+nonce+'.300000000000000.'+snapshot),['channel:read:polls','channel:read:predictions']);
 assert.deepEqual(decodeTwitchPermissionState('p6.'+nonce+'.3c00000000000000.'+snapshot),['moderator:read:chat_messages','user:read:broadcast','user:read:blocked_users','channel:read:guest_star']);
 assert.throws(()=>decodeTwitchPermissionState('p6.'+nonce+'.8000000000000000.'+snapshot));
 assert.deepEqual(decodeTwitchPermissionState('p7.'+nonce+'.4000000000000000.'+snapshot),['channel:manage:power_ups']);
 assert.throws(()=>decodeTwitchPermissionState('p6.'+nonce+'.4000000000000000.'+snapshot));
 assert.throws(()=>decodeTwitchPermissionState('p7.'+nonce+'.8000000000000000.'+snapshot));
 assert.deepEqual(decodeTwitchPermissionState('p8.'+nonce+'.8000000000000000.'+snapshot),['moderator:read:shoutouts']);
 assert.ok(encodeTwitchPermissionState(nonce,['moderator:read:shoutouts'],snapshot).startsWith('p8.'));
 assert.ok(encodeTwitchPermissionState(nonce,['channel:manage:power_ups'],snapshot).startsWith('p7.'));
 assert.throws(()=>encodeTwitchPermissionState(nonce,['moderator:read:shoutouts']));
 assert.throws(()=>encodeTwitchPermissionState(nonce,['channel:manage:power_ups']));
 assert.throws(()=>decodeTwitchPermissionState('p6.'+nonce+'.400000000000000.'+snapshot));
 assert.throws(()=>decodeTwitchPermissionState('p5.'+nonce+'.400000000000000.'+snapshot));
 for(const invalid of ['p5.'+nonce+'.0000000000001', 'p2.'+nonce+'.0000000000001.'+snapshot, 'p1.'+nonce+'.0000000000001.'+snapshot, 'p2.'+nonce+'.80000000000000.'+snapshot]) assert.throws(()=>decodeTwitchPermissionState(invalid));
});
test('validated grant must equal selection: missing, extra, duplicate, null fail closed',()=>{
 assert.doesNotThrow(()=>assertTwitchPermissionGrant(scope,scope));
 for(const actual of [null,[],['user:write:chat','user:write:chat'],['user:write:chat','user:manage:whispers'],['moderator:read:chatters']]) assert.throws(()=>assertTwitchPermissionGrant(scope,actual),/TWITCH_PERMISSION_GRANT_MISMATCH/);
});
function fixture(existing=null, race=false){
 let stateHash,used=false,writes=0,record=existing,expectedActor='actor',expectedSite='site';
 const DB={prepare(sql){let binds=[];const st={bind(...v){binds=v;return st;},async first(){if(sql.includes('FROM twitch_oauth_states')) return !used&&binds[0]===stateHash&&binds[1]===expectedActor&&binds[2]===expectedSite?{id:'state-1',userId:expectedActor,siteId:expectedSite}:null;if(sql.includes('FROM site_twitch_connections'))return record;throw Error(sql)},async run(){if(sql.startsWith('UPDATE twitch_oauth_states')){if(used)return{meta:{changes:0}};used=true;return{meta:{changes:1}}}if(sql.startsWith('INSERT INTO site_twitch_connections')){assert.match(sql,/WHERE site_twitch_connections.id=\?/);if(race)return{meta:{changes:0}};writes++;record={id:binds[0],broadcasterId:binds[3],status:'connected',scopesJson:binds[9]};return{meta:{changes:1}}}throw Error(sql)},get binds(){return binds}};return st;},async batch(stmts){stateHash=stmts[1].binds[3];return[]}};
 return {env:{...envConfig,DB},get stateHash(){return stateHash},get record(){return record},get writes(){return writes},set record(value){record=value}};
}
test('actual OAuth start binds chosen scope to persisted actor/site state; callback validates before saving',async()=>{
 const f=fixture();const url=new URL(await createTwitchAuthorizationUrl(req('?preset=custom&scope=user%3Awrite%3Achat'),f.env,'actor','site'));const state=url.searchParams.get('state');
 assert.equal(url.searchParams.get('scope'),'user:write:chat');assert.equal(url.searchParams.get('force_verify'),'true');assert.equal(f.stateHash,await hashTwitchOAuthState(state));
 const orig=globalThis.fetch;let actual=scope;globalThis.fetch=async input=>String(input).endsWith('/token')?json({access_token:'access',refresh_token:'refresh',expires_in:3600,scope:['untrusted']}):json({client_id:'test-client',user_id:'123',login:'channel',scopes:actual,expires_in:3600});
 try {await assert.rejects(()=>exchangeTwitchCode(req(),f.env,'code',state,'other','site'),/TWITCH_OAUTH_STATE_INVALID/);await assert.rejects(()=>exchangeTwitchCode(req(),f.env,'code',state.slice(0,-1)+(state.endsWith('0')?'1':'0'),'actor','site'),/TWITCH_OAUTH_STATE_INVALID/);assert.equal(f.writes,0);await exchangeTwitchCode(req(),f.env,'code',state,'actor','site');assert.equal(f.writes,1);assert.deepEqual(JSON.parse(f.record.scopesJson),scope);await assert.rejects(()=>exchangeTwitchCode(req(),f.env,'code',state,'actor','site'),/TWITCH_OAUTH_STATE_INVALID/);}finally{globalThis.fetch=orig}
});
test('mismatched grant, wrong account, and reduction preserve the existing connection',async()=>{
 const old={id:'old',broadcasterId:'123',status:'connected',scopesJson:JSON.stringify(scope)};const orig=globalThis.fetch;
 try {for(const [actual,account,error] of [[[], '123',/GRANT_MISMATCH/],[scope,'456',/ACCOUNT_MISMATCH/]]){const f=fixture(old);const url=new URL(await createTwitchAuthorizationUrl(req('?preset=custom&scope=user%3Awrite%3Achat'),f.env,'actor','site'));globalThis.fetch=async input=>String(input).endsWith('/token')?json({access_token:'access',refresh_token:'refresh',expires_in:3600}):json({client_id:'test-client',user_id:account,login:'channel',scopes:actual,expires_in:3600});await assert.rejects(()=>exchangeTwitchCode(req(),f.env,'code',url.searchParams.get('state'),'actor','site'),error);assert.equal(f.writes,0);assert.deepEqual(f.record,old);}}finally{globalThis.fetch=orig}
});

test('a concurrent connection-generation change fails the atomic write without replacing it',async()=>{
 const old={id:'old',broadcasterId:'123',status:'connected',scopesJson:JSON.stringify(scope)};const f=fixture(old,true);const url=new URL(await createTwitchAuthorizationUrl(req('?preset=custom&scope=user%3Awrite%3Achat'),f.env,'actor','site'));const orig=globalThis.fetch;globalThis.fetch=async input=>String(input).endsWith('/token')?json({access_token:'access',refresh_token:'refresh',expires_in:3600}):json({client_id:'test-client',user_id:'123',login:'channel',scopes:scope,expires_in:3600});try{await assert.rejects(()=>exchangeTwitchCode(req(),f.env,'code',url.searchParams.get('state'),'actor','site'),/ACCOUNT_MISMATCH/);assert.equal(f.writes,0);assert.deepEqual(f.record,old)}finally{globalThis.fetch=orig}
});

test('scope reduction, malformed storage and revocation pending prevent authorization start',async()=>{
 for(const old of [
 {id:'old',broadcasterId:'123',status:'connected',scopesJson:JSON.stringify([...scope,'moderator:read:chatters'])},
 {id:'old',broadcasterId:'123',status:'connected',scopesJson:'bad json'},
 {id:'old',broadcasterId:'123',status:'revocation_pending',scopesJson:JSON.stringify(scope)}
 ]) {const f=fixture(old);await assert.rejects(()=>createTwitchAuthorizationUrl(req('?preset=custom&scope=user:write:chat'),f.env,'actor','site'),/REDUCTION_UNSUPPORTED|ACCOUNT_MISMATCH/);assert.equal(f.stateHash,undefined);}
});
test('revocation or grant mutation after authorization start invalidates callback before provider I/O',async()=>{
 const old={id:'old',broadcasterId:'123',status:'connected',scopesJson:JSON.stringify(scope)};
 const orig=globalThis.fetch;globalThis.fetch=async()=>{throw Error('must not fetch')};
 try{for(const changed of [{...old,status:'revoked'},{...old,scopesJson:'[]'},null,{...old,id:'another'}]){
 const f=fixture(old);const url=new URL(await createTwitchAuthorizationUrl(req('?preset=custom&scope=user:write:chat'),f.env,'actor','site'));f.record=changed;
 await assert.rejects(()=>exchangeTwitchCode(req(),f.env,'code',url.searchParams.get('state'),'actor','site'),/ACCOUNT_MISMATCH/);
 assert.equal(f.writes,0);assert.equal(f.record,changed);
 }}finally{globalThis.fetch=orig}
});

test('actual SQLite conditional upsert prevents same-ID changes during Twitch exchange',async()=>{
 const { DatabaseSync } = await import('node:sqlite');
 const db = new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE twitch_oauth_states (id TEXT,user_id TEXT,site_id TEXT,state_hash TEXT,expires_at TEXT,used_at TEXT);
 CREATE TABLE site_twitch_connections (id TEXT,site_id TEXT UNIQUE,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);`);
 const DB={prepare(sql){const stmt=db.prepare(sql);let params=[];return {bind(...values){params=values;return this},async first(){return stmt.get(...params)??null},async run(){return{meta:{changes:Number(stmt.run(...params).changes)}}}}},async batch(stmts){for(const stmt of stmts)await stmt.run()}};
 const env={...envConfig,DB};
 const query=req('?preset=custom&scope=user:write:chat');
 const originalFetch=globalThis.fetch;
 let mutate=()=>{};
 globalThis.fetch=async input=>{
   if(String(input).endsWith('/token')) return json({access_token:'access',refresh_token:'refresh',expires_in:3600});
   mutate();
   return json({client_id:'test-client',user_id:'123',login:'channel',scopes:scope,expires_in:1800});
 };
 try{
   const first=new URL(await createTwitchAuthorizationUrl(query,env,'actor','site'));
   const firstId=await exchangeTwitchCode(req(),env,'code',first.searchParams.get('state'),'actor','site');
   const row=()=>db.prepare('SELECT * FROM site_twitch_connections WHERE site_id=?').get('site');
   assert.equal(row().id,firstId);assert.ok(Date.parse(row().access_token_expires_at)-Date.now()<=1800*1000);
   const second=new URL(await createTwitchAuthorizationUrl(query,env,'actor','site'));
   const newId=await exchangeTwitchCode(req(),env,'code',second.searchParams.get('state'),'actor','site');
   assert.notEqual(newId,firstId);
   for(const [sql, result] of [
       ["UPDATE site_twitch_connections SET status='revoked'", ()=>assert.equal(row().status,'revoked')],
       ["UPDATE site_twitch_connections SET scopes_json='[]'", ()=>assert.equal(row().scopes_json,'[]')],
       ["DELETE FROM site_twitch_connections", ()=>assert.equal(row(),undefined)]
   ]){
      db.prepare("DELETE FROM site_twitch_connections").run();
      db.prepare("INSERT INTO site_twitch_connections(id,site_id,broadcaster_id,status,scopes_json) VALUES('prior','site','123','connected',?)").run(JSON.stringify(scope));
      const authorization=new URL(await createTwitchAuthorizationUrl(query,env,'actor','site'));
      mutate=()=>db.exec(sql);
      await assert.rejects(()=>exchangeTwitchCode(req(),env,'code',authorization.searchParams.get('state'),'actor','site'),/ACCOUNT_MISMATCH/);
      result();
   }
   const authorization=new URL(await createTwitchAuthorizationUrl(query,env,'actor','site'));
   mutate=()=>db.prepare("INSERT INTO site_twitch_connections(id,site_id,broadcaster_id,status,scopes_json) VALUES('other','site','123','connected',?)").run(JSON.stringify(scope));
   await assert.rejects(()=>exchangeTwitchCode(req(),env,'code',authorization.searchParams.get('state'),'actor','site'),/ACCOUNT_MISMATCH/);
   assert.equal(row().id,'other');
 }finally{globalThis.fetch=originalFetch;db.close()}
});
