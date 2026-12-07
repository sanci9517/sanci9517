import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { hashSessionToken } from "../src/core/auth/session.ts";
import { encryptTwitchToken } from "../src/core/twitch-crypto.ts";
import { socialProviderRoute } from "../src/routes/integrations/social.ts";

// Exercise the real existing site-admin route, not a bypass around its session,
// site ownership, token validation or query allowlist. No live provider calls.
test("extension discovery uses the connected owner's token, rejects unauthorized/cross-site requests, and does not mutate Twitch",async t=>{
  const db=new DatabaseSync(":memory:");t.after(()=>db.close());
  db.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
    CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT);
    CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,
      access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,
      access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);
    INSERT INTO users VALUES ('admin','admin@test','Admin','admin',1),('viewer','viewer@test','Viewer','viewer',1),('outsider','outside@test','Other','admin',1);
    INSERT INTO sites VALUES ('site-default','active'),('site-other','active');
    INSERT INTO site_memberships VALUES ('admin','site-default','admin','active'),('viewer','site-default','viewer','active'),('outsider','site-other','admin','active');`);
  for(const user of ["admin","viewer","outsider"])db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(await hashSessionToken(`${user}-session`),user,"2999-01-01T00:00:00Z");
  const key="extension-fixture-key",access="owner-access-token",enc=await encryptTwitchToken(key,access),refresh=await encryptTwitchToken(key,"private-refresh");
  db.prepare(`INSERT INTO site_twitch_connections VALUES ('owner-connection','site-default','admin','12345','owner',?,?,?,?,?,?,?, ?,CURRENT_TIMESTAMP,NULL,NULL)`)
   .run(enc.ciphertext,enc.iv,refresh.ciphertext,refresh.iv,'[]',new Date(Date.now()+3600000).toISOString(),"connected",new Date().toISOString());
  const env={SITE_MEMBERSHIP_ENFORCEMENT:"enabled",TWITCH_CLIENT_ID:"client-id",TWITCH_CLIENT_SECRET:"client-secret",TWITCH_TOKEN_ENCRYPTION_KEY:key,DB:{prepare(sql){const stmt=db.prepare(sql);let params=[];return {bind(...args){params=args;return this;},async first(){return stmt.get(...params)??null;},async run(){return stmt.run(...params);}};}}};
  const original=globalThis.fetch,calls=[];t.after(()=>globalThis.fetch=original);const ext="extension123";
  globalThis.fetch=async (target,init)=>{const url=new URL(String(target));calls.push({url,init});assert.equal(url.origin,"https://api.twitch.tv");assert.equal(init.method,"GET");assert.equal(init.redirect,"manual");assert.equal(init.headers.Authorization,`Bearer ${access}`);assert.equal(init.headers["Client-Id"],"client-id");assert.equal(url.searchParams.get("extension_id"),ext);
   if(url.pathname==="/helix/extensions/released")return Response.json({data:[{id:ext,name:"A",author_name:"B",version:"1.0.0",state:"Released",summary:"Summary",description:"Description",bits_enabled:false,can_install:true,configuration_location:"none",has_chat_support:false,request_identity_link:false,subscriptions_support_level:"none",support_email:"private@example.invalid"}]});
   assert.equal(url.pathname,"/helix/extensions/live");return Response.json({data:[{broadcaster_id:"222",broadcaster_name:"Public creator",game_id:"",game_name:"",title:"Live"}],pagination:"after +/="});};
  const request=(kind,user="admin",suffix="",method="GET")=>socialProviderRoute(new Request(`https://creator.test/api/integrations/twitch/discovery?kind=${kind}&query=${ext}${suffix}`,{method,headers:{...(user?{Cookie:`sanci9517_session=${user}-session`}:{}),...(method==="POST"?{Origin:"https://creator.test"}:{})},...(method==="POST"?{body:"{}"}:{})}),env,"twitch","discovery", "site-default");
  for(const kind of ["released-extension","extension-live-channels"]){assert.equal((await request(kind,null)).status,401);assert.equal((await request(kind,"viewer")).status,403);assert.equal((await request(kind,"outsider")).status,403);assert.equal((await request(kind,"admin","&broadcaster_id=999")).status,400);assert.equal((await request(kind,"admin","&query=other")).status,400);}
  assert.equal((await request("released-extension","admin","","POST")).status,400);assert.equal(calls.length,0);
  const released=await request("released-extension");assert.equal(released.status,200);const metadata=await released.json();assert.equal(metadata.data.items[0].id,ext);assert.equal(metadata.data.nextCursor,null);assert.doesNotMatch(JSON.stringify(metadata),/private@example|owner-access-token|client-secret/);
  const page=await request("extension-live-channels","admin","&after=older%20%2B%2F%3D");assert.equal(page.status,200);assert.equal((await page.json()).data.nextCursor,"after +/=");assert.equal(calls[1].url.searchParams.get("after"),"older +/=");assert.equal(calls[1].url.searchParams.get("first"),"20");
  db.exec("UPDATE site_twitch_connections SET site_id='site-other'");assert.equal((await request("released-extension")).status,404);assert.equal(calls.length,2);
});
