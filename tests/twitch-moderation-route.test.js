import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { hashSessionToken } from "../src/core/auth/session.ts";
import { encryptTwitchToken } from "../src/core/twitch-crypto.ts";

const SITE = "site-default", ADMIN = "admin", VIEWER = "viewer", CLIENT = "moderation-route-client", SECRET = "moderation-route-secret", ENCRYPTION = "moderation-route-encryption", ACCESS = "moderation-access-token";

test("Twitch bans route is tenant/admin/scope/origin gated and ignores client channel identities", async t => {
  const db = new DatabaseSync(":memory:"); t.after(() => db.close());
  db.exec(`
    CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT);
    INSERT INTO sites VALUES('site-default','active');
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,
      access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,
      access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);
    CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
    INSERT INTO users VALUES ('admin','admin@test','Admin','admin',1),('viewer','viewer@test','Viewer','viewer',1);
  `);
  for (const user of [ADMIN, VIEWER]) db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(await hashSessionToken(`${user}-cookie`), user, "2999-01-01T00:00:00Z");
  const accessToken = await encryptTwitchToken(ENCRYPTION, ACCESS), refreshToken = await encryptTwitchToken(ENCRYPTION, "moderation-refresh");
  let scopes = [];
  const insertConnection = () => db.prepare(`INSERT OR REPLACE INTO site_twitch_connections VALUES ('moderation-connection',?,'admin','12345','fixture',?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)`)
    .run(SITE, accessToken.ciphertext, accessToken.iv, refreshToken.ciphertext, refreshToken.iv, JSON.stringify(scopes), new Date(Date.now() + 3_600_000).toISOString(), new Date().toISOString());
  insertConnection();
  const env = { DB: {
    prepare(sql) { const statement = db.prepare(sql); let binds = []; return { bind(...values) { binds = values; return this; }, async first() { return statement.get(...binds) ?? null; }, async run() { return statement.run(...binds); } }; },
    async batch(statements) { return Promise.all(statements.map(statement => statement.run())); }
  }, SITE_MEMBERSHIP_ENFORCEMENT:"disabled", TWITCH_CLIENT_ID:CLIENT, TWITCH_CLIENT_SECRET:SECRET, TWITCH_TOKEN_ENCRYPTION_KEY:ENCRYPTION };
  const calls = [];
  let fetchImpl = async (target, init = {}) => {
    const url = new URL(String(target)); calls.push({ url, init });
    if (url.pathname.endsWith("/moderation/automod/settings") && init.method === "GET") return Response.json({ data:[{ broadcaster_id:"12345",moderator_id:"12345",overall_level:null,aggression:1,bullying:2,disability:3,misogyny:4,race_ethnicity_or_religion:0,sex_based_terms:1,sexuality_sex_or_gender:2,swearing:3 }] });
    if (url.pathname.endsWith("/moderation/shield_mode") && init.method === "GET") return Response.json({ data:[{ is_active:false,last_activated_at:"" }] });
    if (url.pathname.endsWith("/moderation/warnings")) return Response.json({ data:[{ user_id:"9009",moderator_id:"12345",reason:"private" }] });
    if (url.pathname.endsWith("/moderation/automod/settings") || url.pathname.endsWith("/moderation/shield_mode")) return new Response(null,{status:204});
    if (url.pathname.endsWith("/moderation/banned")) return Response.json({ data:[{user_id:"9001",user_login:"viewer_one",user_name:"<img src=x>",created_at:"2026-12-01T10:00:00Z",expires_at:""}], pagination:url.searchParams.has("user_id")?{}:{cursor:"next=="} });
    if (url.pathname.endsWith("/moderation/moderators") || url.pathname.endsWith("/channels/vips")) return Response.json({ data:[{user_id:"7001",user_login:"role_user",user_name:"Role User",broadcaster_id:"12345",created_at:"2026-12-01T10:00:00Z"}], pagination:{cursor:null} });
    if (init.method === "DELETE") return new Response(null,{status:204});
    return Response.json({ data:[{user_id:"9001",created_at:"2026-12-01T10:00:00Z",end_time:"2026-12-01T10:10:00Z"}] });
  };
  const oldFetch = globalThis.fetch; globalThis.fetch = (...args) => fetchImpl(...args); t.after(() => { globalThis.fetch = oldFetch; });
  const { socialProviderRoute } = await import("../src/routes/integrations/social.ts");
  const request = (user, method = "GET", body = null, origin = "https://creator.test", query = "") => new Request(`https://creator.test/api/integrations/twitch/moderation-bans${query}`, {
    method, headers:{Cookie:`sanci9517_session=${user}-cookie`,...(origin?{Origin:origin}:{}),...(body?{"Content-Type":"application/json"}:{})}, ...(body?{body:JSON.stringify(body)}:{})
  });
  assert.equal((await socialProviderRoute(request(VIEWER),env,"twitch","moderation-bans", "site-default")).status,403);
  assert.equal((await socialProviderRoute(request(ADMIN),env,"twitch","moderation-bans", "site-default")).status,403);
  assert.equal(calls.length,0,"viewer and missing-scope requests never call Helix");
  const roleRequest = (kind, query = "") => new Request(`https://creator.test/api/integrations/twitch/channel-roles?kind=${kind}${query}`, { headers:{Cookie:"sanci9517_session=admin-cookie"} });
  assert.equal((await socialProviderRoute(roleRequest("moderators"),env,"twitch","channel-roles", "site-default")).status,403,"role reads require the matching Twitch scope");
  assert.equal(calls.length,0,"missing role scopes never call Helix");
  scopes=["moderation:read"]; insertConnection();
  const moderators = await socialProviderRoute(roleRequest("moderators","&broadcaster_id=999&after=cursor%2Fone"),env,"twitch","channel-roles", "site-default");
  assert.equal(moderators.status,200);
  assert.deepEqual((await moderators.json()).data,{items:[{id:"7001",login:"role_user",name:"Role User"}],nextCursor:null});
  assert.equal(calls.at(-1).url.pathname,"/helix/moderation/moderators");
  assert.equal(calls.at(-1).url.searchParams.get("broadcaster_id"),"12345");
  assert.equal(calls.at(-1).url.searchParams.get("after"),"cursor/one");
  assert.equal((await socialProviderRoute(roleRequest("vips"),env,"twitch","channel-roles", "site-default")).status,403,"moderator read scope does not grant VIP roster access");
  scopes=["moderation:read","channel:read:vips"]; insertConnection();
  const vips = await socialProviderRoute(roleRequest("vips"),env,"twitch","channel-roles", "site-default");
  assert.equal(vips.status,200);
  assert.equal(calls.at(-1).url.pathname,"/helix/channels/vips");
  assert.equal((await socialProviderRoute(roleRequest("invalid"),env,"twitch","channel-roles", "site-default")).status,400);
  const exactRole=await socialProviderRoute(roleRequest("moderators","&user_id=7001&user_id=7002"),env,"twitch","channel-roles", "site-default");
  assert.equal(exactRole.status,200);assert.deepEqual(calls.at(-1).url.searchParams.getAll("user_id"),["7001","7002"]);
  assert.equal(calls.at(-1).url.searchParams.has("first"),false);
  assert.equal((await socialProviderRoute(roleRequest("vips","&user_id=7001&first=1"),env,"twitch","channel-roles", "site-default")).status,400);

  const roleMutationRequest = (kind, method, body, origin = "https://creator.test") => new Request("https://creator.test/api/integrations/twitch/channel-roles", { method, headers:{Cookie:"sanci9517_session=admin-cookie",Origin:origin,"Content-Type":"application/json"}, body:JSON.stringify({kind,userId:"9009",confirmed:true,...body}) });
  calls.length=0;
  scopes=["moderation:read","channel:read:vips"]; insertConnection();
  assert.equal((await socialProviderRoute(roleMutationRequest("moderators","POST",{}),env,"twitch","channel-roles", "site-default")).status,403,"a roster read scope never authorizes role changes");
  assert.equal((await socialProviderRoute(roleMutationRequest("vips","DELETE",{},"https://evil.test"),env,"twitch","channel-roles", "site-default")).status,403,"role changes are same-origin only");
  assert.equal(calls.length,0,"denied role changes never reach Helix");
  scopes=["channel:manage:moderators","channel:manage:vips"]; insertConnection();
  const addModerator = await socialProviderRoute(roleMutationRequest("moderators","POST",{broadcaster_id:"999"}),env,"twitch","channel-roles", "site-default");
  assert.equal(addModerator.status,200,JSON.stringify(await addModerator.clone().json()));
  assert.equal(calls.at(-1).url.pathname,"/helix/moderation/moderators");
  assert.equal(calls.at(-1).init.method,"POST");
  assert.equal(calls.at(-1).url.searchParams.get("broadcaster_id"),"12345","the caller cannot replace the owned broadcaster identity");
  assert.equal(calls.at(-1).url.searchParams.get("user_id"),"9009");
  assert.equal((await socialProviderRoute(roleMutationRequest("moderators","DELETE",{}),env,"twitch","channel-roles", "site-default")).status,200);
  assert.equal(calls.at(-1).init.method,"DELETE");
  assert.equal((await socialProviderRoute(roleMutationRequest("vips","POST",{userId:"12345"}),env,"twitch","channel-roles", "site-default")).status,400,"the owner account itself is not offered as a role target");
  assert.equal((await socialProviderRoute(roleMutationRequest("vips","POST",{confirmed:false}),env,"twitch","channel-roles", "site-default")).status,400,"explicit confirmation is required");
  const roleAudit = db.prepare("SELECT action,metadata_json FROM audit_log ORDER BY rowid DESC LIMIT 1").get();
  assert.equal(roleAudit.action,"integration.twitch.channel_role.moderators.remove_requested");
  assert.deepEqual(JSON.parse(roleAudit.metadata_json),{kind:"moderators",operation:"remove"});
  assert.doesNotMatch(roleAudit.metadata_json,/9009/u,"the audit record omits the target account ID");
  calls.length=0;
  scopes=["moderation:read"]; insertConnection();
  const read=await socialProviderRoute(request(ADMIN,"GET",null,"https://creator.test","?broadcaster_id=999&moderator_id=888&first=1&after=cursor%2Fone"),env,"twitch","moderation-bans", "site-default");
  assert.equal(read.status,200);
  assert.deepEqual((await read.json()).data,{items:[{id:"9001",login:"viewer_one",name:"<img src=x>",createdAt:"2026-12-01T10:00:00Z",expiresAt:null}],nextCursor:"next=="});
  assert.equal(calls[0].url.searchParams.get("broadcaster_id"),"12345");
  assert.equal(calls[0].url.searchParams.get("first"),"1");
  assert.equal(calls[0].url.searchParams.get("after"),"cursor/one");
  assert.equal((await socialProviderRoute(request(ADMIN,"POST",{action:"ban",confirmed:true,ban:{userId:"9001",duration:null}}),env,"twitch","moderation-bans", "site-default")).status,403,"read scope cannot mutate moderation");
  assert.equal((await socialProviderRoute(request(ADMIN,"POST",{action:"ban",confirmed:true,ban:{userId:"9001",duration:null}},"https://evil.test"),env,"twitch","moderation-bans", "site-default")).status,403);
  assert.equal(calls.length,1);
  const exactBan=await socialProviderRoute(request(ADMIN,"GET",null,"https://creator.test","?user_id=9001"),env,"twitch","moderation-bans", "site-default");
  assert.equal(exactBan.status,200);assert.equal((await exactBan.json()).data.items[0].expiresAt,null);
  assert.equal(calls.at(-1).url.searchParams.has("first"),false);
  assert.equal((await socialProviderRoute(request(ADMIN,"GET",null,"https://creator.test","?user_id=9001&after=cursor"),env,"twitch","moderation-bans", "site-default")).status,400);
  assert.equal(calls.length,2);
  calls.pop();
  scopes=["moderator:manage:banned_users"]; insertConnection();
  assert.equal((await socialProviderRoute(request(ADMIN,"POST",{action:"ban",confirmed:true,ban:{userId:"9001",duration:1_209_601}}),env,"twitch","moderation-bans", "site-default")).status,400);
  assert.equal((await socialProviderRoute(request(ADMIN,"POST",{action:"ban",confirmed:true,ban:{userId:"12345",duration:null}}),env,"twitch","moderation-bans", "site-default")).status,400,"the owner cannot accidentally ban their connected broadcaster account");
  assert.equal((await socialProviderRoute(request(ADMIN,"POST",{action:"ban",confirmed:"yes",ban:{userId:"9001",duration:null}}),env,"twitch","moderation-bans", "site-default")).status,400,"write confirmation must be explicit boolean true");
  assert.equal((await socialProviderRoute(request(ADMIN,"POST",{action:"unban",confirmed:1,userId:"9001"}),env,"twitch","moderation-bans", "site-default")).status,400,"unban confirmation must be explicit boolean true");
  assert.equal(calls.length,1,"invalid actions do not reach Twitch");
  const banned=await socialProviderRoute(request(ADMIN,"POST",{action:"ban",confirmed:true,broadcaster_id:"999",moderator_id:"888",ban:{userId:"9001",duration:600,reason:"private reason"}}),env,"twitch","moderation-bans", "site-default");
  assert.equal(banned.status,200);
  assert.deepEqual(JSON.parse(calls.at(-1).init.body),{data:{user_id:"9001",duration:600,reason:"private reason"}});
  assert.equal(calls.at(-1).url.searchParams.get("broadcaster_id"),"12345");
  assert.equal(calls.at(-1).url.searchParams.get("moderator_id"),"12345");
  const audit=db.prepare("SELECT action,metadata_json FROM audit_log ORDER BY rowid DESC LIMIT 1").get();
  assert.equal(audit.action,"integration.twitch.moderation.ban_requested");
  assert.deepEqual(JSON.parse(audit.metadata_json),{action:"ban",duration:600,reasonProvided:true});
  assert.doesNotMatch(audit.metadata_json,/private reason|9001/u,"audit omits target identity and reason");
  const unbanned=await socialProviderRoute(request(ADMIN,"POST",{action:"unban",confirmed:true,userId:"9001"}),env,"twitch","moderation-bans", "site-default");
  assert.equal(unbanned.status,200,JSON.stringify(await unbanned.clone().json()));
  assert.equal(calls.at(-1).init.method,"DELETE");
  assert.equal(calls.at(-1).url.searchParams.get("user_id"),"9001");
  fetchImpl=async()=>{throw new Error("transport failed after possible acceptance")};
  const uncertain=await socialProviderRoute(request(ADMIN,"POST",{action:"ban",confirmed:true,ban:{userId:"9002",duration:null}}),env,"twitch","moderation-bans", "site-default");
  assert.equal(uncertain.status,502);
  assert.equal((await uncertain.json()).error.code,"TWITCH_MODERATION_RESULT_UNCONFIRMED");

  const controlRequest = (method = "GET", body = null, origin = "https://creator.test") => new Request("https://creator.test/api/integrations/twitch/moderation-controls", {
    method, headers:{Cookie:"sanci9517_session=admin-cookie",...(origin?{Origin:origin}:{}),...(body?{"Content-Type":"application/json"}:{})}, ...(body?{body:JSON.stringify(body)}:{})
  });
  fetchImpl = async (target, init = {}) => {
    const url = new URL(String(target)); calls.push({url,init});
    if (url.pathname.endsWith("/moderation/automod/settings") && init.method === "GET") return Response.json({ data:[{ broadcaster_id:"12345",moderator_id:"12345",overall_level:null,aggression:1,bullying:2,disability:3,misogyny:4,race_ethnicity_or_religion:0,sex_based_terms:1,sexuality_sex_or_gender:2,swearing:3 }] });
    if (url.pathname.endsWith("/moderation/shield_mode") && init.method === "GET") return Response.json({ data:[{ is_active:false,last_activated_at:"" }] });
    if (url.pathname.endsWith("/moderation/warnings")) return Response.json({ data:[{ user_id:"9009",moderator_id:"12345",reason:"private" }] });
    if (url.pathname.endsWith("/moderation/automod/settings") || url.pathname.endsWith("/moderation/shield_mode")) return new Response(null,{status:204});
    throw new Error("unexpected controls request " + url.pathname);
  };
  calls.length=0; scopes=["moderator:read:automod_settings","moderator:manage:automod_settings","moderator:read:shield_mode","moderator:manage:shield_mode","moderator:manage:warnings"]; insertConnection();
  const controls=await socialProviderRoute(controlRequest(),env,"twitch","moderation-controls", "site-default");
  assert.equal(controls.status,200,JSON.stringify(await controls.clone().json()));
  const controlData=(await controls.json()).data;
  assert.equal(controlData.automod.categories.aggression,1);
  assert.deepEqual(controlData.shield,{active:false,lastActivatedAt:null});
  assert.equal(calls[0].url.searchParams.get("broadcaster_id"),"12345");
  assert.equal(calls[0].url.searchParams.get("moderator_id"),"12345");
  const categoryUpdate={aggression:1,bullying:2,disability:3,misogyny:4,race_ethnicity_or_religion:0,sex_based_terms:1,sexuality_sex_or_gender:2,swearing:3};
  assert.equal((await socialProviderRoute(controlRequest("POST",{action:"automod-settings",settings:{categories:categoryUpdate},confirmed:true}),env,"twitch","moderation-controls", "site-default")).status,200);
  assert.deepEqual(JSON.parse(calls.at(-1).init.body),categoryUpdate,"custom-category saves send all eight levels so Twitch does not reset omitted values");
  assert.equal((await socialProviderRoute(controlRequest("POST",{action:"shield-mode",active:true,confirmed:true}),env,"twitch","moderation-controls", "site-default")).status,200);
  assert.deepEqual(JSON.parse(calls.at(-1).init.body),{is_active:true});
  assert.equal((await socialProviderRoute(controlRequest("POST",{action:"warn",warning:{userId:"9009",reason:"private warning"},confirmed:true}),env,"twitch","moderation-controls", "site-default")).status,200);
  assert.deepEqual(JSON.parse(calls.at(-1).init.body),{data:{user_id:"9009",reason:"private warning"}});
  const controlAudit=db.prepare("SELECT action,metadata_json FROM audit_log ORDER BY rowid DESC LIMIT 1").get();
  assert.equal(controlAudit.action,"integration.twitch.moderation.warning_requested");
  assert.deepEqual(JSON.parse(controlAudit.metadata_json),{reasonProvided:true});
  assert.doesNotMatch(controlAudit.metadata_json,/private warning|9009/u,"the warning reason and target are not copied into our audit data");
  assert.equal((await socialProviderRoute(controlRequest("POST",{action:"shield-mode",active:true,confirmed:true},"https://evil.test"),env,"twitch","moderation-controls", "site-default")).status,403);
  assert.equal((await socialProviderRoute(controlRequest("POST",{action:"warn",warning:{userId:"12345",reason:"self"},confirmed:true}),env,"twitch","moderation-controls", "site-default")).status,400);
  calls.length=0; scopes=["moderator:read:automod_settings"]; insertConnection();
  assert.equal((await socialProviderRoute(controlRequest("POST",{action:"shield-mode",active:true,confirmed:true}),env,"twitch","moderation-controls", "site-default")).status,403);
  assert.equal(calls.length,0,"missing manage scope blocks writes before token or Helix side effects");

  const requestAction = (action,method="GET",body=null,origin="https://creator.test",query="") => new Request("https://creator.test/api/integrations/twitch/"+action+query, {
    method,headers:{Cookie:"sanci9517_session=admin-cookie",...(origin?{Origin:origin}:{}),...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})
  });
  calls.length=0; scopes=["moderator:read:blocked_terms"]; insertConnection();
  fetchImpl=async (target,init={}) => { const url=new URL(String(target)); calls.push({url,init}); if(url.pathname.endsWith("/moderation/blocked_terms")) return Response.json({data:[{id:"term-123",text:"bad phrase",created_at:"2026-12-01T10:00:00Z",updated_at:"2026-12-01T10:00:00Z",expires_at:null}],pagination:{cursor:"opaque=="}}); throw new Error("unexpected moderation API path "+url.pathname); };
  assert.equal((await socialProviderRoute(requestAction("moderation-blocked-terms"),env,"twitch","moderation-blocked-terms", "site-default")).status,200);
  assert.equal(calls.at(-1).url.searchParams.get("broadcaster_id"),"12345");
  assert.equal(calls.at(-1).url.searchParams.get("moderator_id"),"12345");
  assert.equal(calls.at(-1).url.searchParams.get("first"),"100");
  assert.equal((await socialProviderRoute(requestAction("moderation-blocked-terms","POST",{text:"bad phrase",confirmed:true}),env,"twitch","moderation-blocked-terms", "site-default")).status,403,"read scope cannot change blocked terms");
  assert.equal(calls.length,1,"missing write scope blocks Helix before side effects");
  scopes=["moderator:manage:blocked_terms"]; insertConnection();
  assert.equal((await socialProviderRoute(requestAction("moderation-blocked-terms","POST",{text:"bad phrase",confirmed:true},"https://evil.test"),env,"twitch","moderation-blocked-terms", "site-default")).status,403);
  assert.equal((await socialProviderRoute(requestAction("moderation-blocked-terms","POST",{text:"bad phrase",confirmed:true,broadcaster_id:"999"}),env,"twitch","moderation-blocked-terms", "site-default")).status,400,"clients cannot choose the broadcaster identity");
  fetchImpl=async (target,init={}) => { const url=new URL(String(target)); calls.push({url,init}); if(init.method==="POST") return Response.json({data:[{id:"term-456",text:"bad phrase"}]}); if(init.method==="DELETE") return new Response(null,{status:204}); throw new Error("unexpected blocked term request"); };
  assert.equal((await socialProviderRoute(requestAction("moderation-blocked-terms","POST",{text:"bad phrase",confirmed:true}),env,"twitch","moderation-blocked-terms", "site-default")).status,200);
  assert.equal(JSON.parse(calls.at(-1).init.body).text,"bad phrase");
  assert.equal(calls.at(-1).url.searchParams.get("broadcaster_id"),"12345");
  const addAudit=db.prepare("SELECT action,metadata_json FROM audit_log ORDER BY rowid DESC LIMIT 1").get();
  assert.equal(addAudit.action,"integration.twitch.blocked_terms.add_requested");
  assert.equal(addAudit.metadata_json,"{}","blocked term contents are excluded from audit metadata");
  assert.equal((await socialProviderRoute(requestAction("moderation-blocked-terms","DELETE",{id:"term-456",confirmed:true}),env,"twitch","moderation-blocked-terms", "site-default")).status,200);
  const termAudit=db.prepare("SELECT action,metadata_json FROM audit_log ORDER BY rowid DESC LIMIT 1").get();
  assert.equal(termAudit.action,"integration.twitch.blocked_terms.remove_requested");
  assert.equal(termAudit.metadata_json,"{}","term IDs and text are excluded from audit metadata");
  fetchImpl=async()=>{throw new Error("connection dropped after write");};
  const uncertainTerm=await socialProviderRoute(requestAction("moderation-blocked-terms","POST",{text:"uncertain phrase",confirmed:true}),env,"twitch","moderation-blocked-terms", "site-default");
  assert.equal(uncertainTerm.status,502); assert.equal((await uncertainTerm.json()).error.code,"TWITCH_BLOCKED_TERMS_RESULT_UNCONFIRMED");

  calls.length=0; scopes=["moderator:read:unban_requests"]; insertConnection();
  fetchImpl=async(target,init={})=>{const url=new URL(String(target));calls.push({url,init});return Response.json({data:[{id:"request-1",user_id:"9002",user_login:"viewer_two",user_name:"<img src=x>",text:"please reconsider",status:"pending",created_at:"2026-12-01T10:00:00Z",resolution_text:"private"}],pagination:{cursor:null}});};
  const requests=await socialProviderRoute(requestAction("unban-requests","GET",null,null,"?status=pending&broadcaster_id=999"),env,"twitch","unban-requests", "site-default");
  assert.equal(requests.status,200); assert.equal(calls.at(-1).url.searchParams.get("broadcaster_id"),"12345"); assert.equal(calls.at(-1).url.searchParams.get("moderator_id"),"12345");
  assert.doesNotMatch(JSON.stringify((await requests.json()).data),/resolution_text|private/u);
  const requestCallCount=calls.length;
  assert.equal((await socialProviderRoute(requestAction("unban-requests","GET",null,null,"?status=unknown"),env,"twitch","unban-requests", "site-default")).status,400);
  assert.equal(calls.length,requestCallCount,"unsupported filter values never reach Helix");
  scopes=["moderator:read:unban_requests"]; insertConnection(); calls.length=0;
  assert.equal((await socialProviderRoute(requestAction("unban-requests","PATCH",{id:"request-1",status:"approved",confirmed:true}),env,"twitch","unban-requests", "site-default")).status,403,"read scope cannot resolve requests");
  assert.equal(calls.length,0);
  scopes=["moderator:manage:unban_requests"]; insertConnection();
  assert.equal((await socialProviderRoute(requestAction("unban-requests","PATCH",{id:"request-1",status:"approved",confirmed:true,moderator_id:"999"}),env,"twitch","unban-requests", "site-default")).status,400,"clients cannot choose moderator identity");
  assert.equal((await socialProviderRoute(requestAction("unban-requests","PATCH",{id:"request-1",status:"approved",confirmed:true},"https://evil.test"),env,"twitch","unban-requests", "site-default")).status,403);
  fetchImpl=async(target,init={})=>{const url=new URL(String(target));calls.push({url,init});return Response.json({data:[{id:"request-1",status:"pending"}]});};
  const pending=await socialProviderRoute(requestAction("unban-requests","PATCH",{id:"request-1",status:"approved",resolutionText:"private response",confirmed:true}),env,"twitch","unban-requests", "site-default");
  assert.equal(pending.status,200); assert.equal((await pending.json()).data.result.status,"pending"); assert.equal(calls.at(-1).url.searchParams.get("status"),"approved"); assert.equal(calls.at(-1).url.searchParams.get("resolution_text"),"private response"); assert.equal(calls.at(-1).init.method,"PATCH");
  const requestAudit=db.prepare("SELECT action,metadata_json FROM audit_log ORDER BY rowid DESC LIMIT 1").get();
  assert.equal(requestAudit.action,"integration.twitch.unban_request.resolve_requested"); assert.deepEqual(JSON.parse(requestAudit.metadata_json),{status:"approved"}); assert.doesNotMatch(requestAudit.metadata_json,/private response/u);
  fetchImpl=async()=>{throw new Error("connection dropped after patch");};
  const uncertainRequest=await socialProviderRoute(requestAction("unban-requests","PATCH",{id:"request-1",status:"denied",confirmed:true}),env,"twitch","unban-requests", "site-default");
  assert.equal(uncertainRequest.status,502); assert.equal((await uncertainRequest.json()).error.code,"TWITCH_UNBAN_REQUESTS_RESULT_UNCONFIRMED");
});
