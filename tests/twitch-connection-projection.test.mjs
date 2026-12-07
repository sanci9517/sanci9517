import test,{after} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {generateTenantSessionToken,hashTenantSessionToken} from "../src/core/auth/session.ts";
import {encryptTwitchToken} from "../src/core/twitch-crypto.ts";
// Even the forced validation fixture has a deny-by-default provider delegate.
const originalFetch=globalThis.fetch;let mock=null;
globalThis.fetch=(...args)=>{if(!mock)throw Error("Unmocked network forbidden");return mock(...args);};
const {socialProviderRoute}=await import("../src/routes/integrations/social.ts");
const {twitchConnectionRoute,twitchValidationRoute}=await import("../src/routes/integrations/twitch.ts");
after(()=>{globalThis.fetch=originalFetch;});
const A="site-default",B="site-other",OA="https://creator.test",OB="https://other.test",KEY="fixture-encryption",CLIENT="fixture-client",SCOPES=["channel:manage:broadcast"];
async function fixture(t){
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 db.exec(`CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 INSERT INTO sites VALUES('site-default','Creator A','active'),('site-other','Creator B','active');
 CREATE TABLE site_domains(hostname TEXT,site_id TEXT,status TEXT,verified_at TEXT);
 INSERT INTO site_domains VALUES('creator.test','site-default','verified','2026-01-01'),('other.test','site-other','verified','2026-01-01');
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 INSERT INTO users VALUES('a','a@test','A','viewer',1),('b','b@test','B','viewer',1),('viewer','viewer@test','View','admin',1);
 CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
 INSERT INTO site_memberships VALUES('a','site-default','admin','active'),('b','site-other','admin','active'),('viewer','site-other','viewer','active');
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,
 access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,
 access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);
 CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);`);
 const tokens={},hashes={},expires=new Date(Date.now()+3600000).toISOString();
 for(const [actor,site,origin,channel] of [["a",A,OA,"100"],["b",B,OB,"101"],["viewer",B,OB,null]]){
  tokens[actor]=generateTenantSessionToken();hashes[actor]=await hashTenantSessionToken(tokens[actor],site,new Request(origin));
  db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(hashes[actor],actor,"2999-01-01T00:00:00Z");
  if(channel){const at=await encryptTwitchToken(KEY,`fixture-access-${channel}`),rt=await encryptTwitchToken(KEY,`fixture-refresh-${channel}`);
   db.prepare(`INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)`).run(`link-${channel}`,site,actor,channel,`creator_${channel}`,at.ciphertext,at.iv,rt.ciphertext,rt.iv,JSON.stringify(SCOPES),expires,new Date().toISOString());}
 }
 let hook,providerHook;const calls=[];
 const DB={prepare(sql){const stmt=db.prepare(sql);let params=[];return{bind(...values){params=values;return this;},async first(){
  if(sql.includes("AS grantValid")&&sql.includes("FROM site_twitch_connections")){
    assert.doesNotMatch(sql,/access_token_ciphertext|refresh_token|access_token_iv/);if(hook){const run=hook;hook=undefined;run();}
  }
  return stmt.get(...params)??null;},async run(){return {meta:{changes:Number(stmt.run(...params).changes)}};}};},async batch(statements){return Promise.all(statements.map(s=>s.run()));}};
 const env={DB,SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",SITE_HOST_BINDINGS:JSON.stringify({"creator.test":A,"other.test":B}),TWITCH_CLIENT_ID:CLIENT,TWITCH_CLIENT_SECRET:"fixture-secret",TWITCH_TOKEN_ENCRYPTION_KEY:KEY};
 mock=async(target,init={})=>{const url=new URL(String(target));assert.equal(url.href,"https://id.twitch.tv/oauth2/validate");assert.equal(init.headers.Authorization,"OAuth fixture-access-101");calls.push(url.href);const run=providerHook;providerHook=undefined;run?.();return Response.json({client_id:CLIENT,user_id:"101",login:"creator_101",scopes:SCOPES,expires_in:3600});};t.after(()=>{mock=null;});
 function route({actor="b",site=B,origin=site===A?OA:OB,direct=false,validate=false,postValidation=false}={}){const request=new Request(origin+"/api/integrations/twitch/"+((validate||postValidation)?"validation":"connection"),{method:postValidation?"POST":"GET",headers:{Origin:origin,Cookie:"sanci9517_session="+tokens[actor],"X-Site-ID":A,"X-Forwarded-Host":"creator.test"}});return postValidation?socialProviderRoute(request,env,"twitch","validation",site):validate?twitchValidationRoute(request,env,site):direct?twitchConnectionRoute(request,env,site):socialProviderRoute(request,env,"twitch","connection",site);}
 return {db,env,tokens,hashes,calls,route,atProjection(fn){hook=fn;},atProvider(fn){providerHook=fn;}};
}
const payload=async(r,status)=>{const body=await r.json();assert.equal(r.status,status,JSON.stringify(body));assert.equal(r.headers.get("Cache-Control"),"no-store");assert.doesNotMatch(JSON.stringify(body),/fixture-access|fixture-refresh|fixture-secret|token_hash|ciphertext/);return body;};
test("deployed social and legacy connection routes use only site-owned private projection, no provider work",async t=>{
 const f=await fixture(t);
 const a=await payload(await f.route({actor:"a",site:A}),200),b=await payload(await f.route(),200);
 assert.equal(a.data.connection.account.id,"100");assert.equal(b.data.connection.account.id,"101");assert.deepEqual(b.data.connection.scopes,SCOPES);
 assert.equal((await payload(await f.route({direct:true}),200)).data.broadcaster.id,"101");
 await payload(await f.route({actor:"a"}),401);await payload(await f.route({origin:OA}),401);await payload(await f.route({actor:"viewer"}),403);
 f.db.prepare("DELETE FROM site_twitch_connections WHERE site_id=?").run(B);
 assert.equal((await payload(await f.route(),200)).data.connection,null);assert.deepEqual((await payload(await f.route({direct:true}),200)).data,{connected:false});
 assert.equal(f.calls.length,0);
});
test("final projection snapshot denies demotion and logout even with another valid session",async t=>{
 const f=await fixture(t);const alternate=await hashTenantSessionToken(generateTenantSessionToken(),B,new Request(OB));
 f.db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(alternate,"b","2999-01-01T00:00:00Z");
 for(const direct of [false,true]){
  f.atProjection(()=>f.db.exec("UPDATE site_memberships SET role='viewer' WHERE user_id='b'"));await payload(await f.route({direct}),403);
  f.db.exec("UPDATE site_memberships SET role='admin' WHERE user_id='b'");
  f.atProjection(()=>f.db.prepare("DELETE FROM sessions WHERE token_hash=?").run(f.hashes.b));await payload(await f.route({direct}),401);
  f.db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(f.hashes.b,"b","2999-01-01T00:00:00Z");
  f.atProjection(()=>f.db.exec("UPDATE sites SET status='inactive' WHERE id='site-other'"));await payload(await f.route({direct}),403);
  f.db.exec("UPDATE sites SET status='active' WHERE id='site-other'");
 }
 f.env.SITE_MEMBERSHIP_ENFORCEMENT="disabled";f.db.exec("UPDATE users SET role='admin' WHERE id='a'");
 await payload(await f.route({actor:"a",site:A}),200);await payload(await f.route(),403);
 f.atProjection(()=>f.db.exec("UPDATE sites SET status='inactive' WHERE id='site-default'"));await payload(await f.route({actor:"a",site:A}),403);
 assert.equal(f.calls.length,0);
});
test("legacy validation GET protects final private result and never substitutes relinked account",async t=>{
 const f=await fixture(t);await payload(await f.route({validate:true}),200);assert.equal(f.calls.length,1);
 f.atProvider(()=>f.atProjection(()=>f.db.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='b'")));
 await payload(await f.route({validate:true}),403);f.db.exec("UPDATE site_memberships SET status='active' WHERE user_id='b'");
 f.atProvider(()=>f.atProjection(()=>f.db.exec("UPDATE site_twitch_connections SET id='new-link',broadcaster_id='999' WHERE site_id='site-other'")));
 await payload(await f.route({validate:true}),409);assert.equal(f.calls.length,3);
});

test("deployed validation POST also fences final disclosure after provider validation and audit",async t=>{
 const f=await fixture(t);assert.deepEqual((await payload(await f.route({postValidation:true}),200)).data,{provider:"twitch",valid:true});
 f.atProvider(()=>f.atProjection(()=>f.db.prepare("DELETE FROM sessions WHERE token_hash=?").run(f.hashes.b)));
 await payload(await f.route({postValidation:true}),401);assert.equal(f.calls.length,2);
});
