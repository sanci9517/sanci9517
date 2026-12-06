import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { hashTwitchOAuthState } from "../src/core/twitch-crypto.ts";
import {
  TWITCH_BOT_SCOPES, TWITCH_BOT_MODERATION_SCOPES, getTwitchBotModerationToken, TWITCH_BOT_OAUTH_CALLBACK_PATH, TWITCH_BOT_EVENTSUB_CALLBACK_PATH,
  createTwitchBotAuthorizationUrl, exchangeTwitchBotAuthorizationCode, readTwitchBotConnection, ensureValidTwitchBotConnection,
  revokeTwitchBotConnection, validateDueTwitchBotConnections, createTwitchBotChatSubscription, readTwitchBotChatSubscription, deleteTwitchBotChatSubscription
} from "../src/core/twitch-chatbot-oauth.ts";

const REDIRECT = `https://creator.test${TWITCH_BOT_OAUTH_CALLBACK_PATH}`;
const CALLBACK = `https://creator.test${TWITCH_BOT_EVENTSUB_CALLBACK_PATH}`;
const SITE = "site-a", ACTOR = "actor-a", BROADCASTER = "100", BOT = "200";
function makeEnv(t) {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE sites (id TEXT PRIMARY KEY); INSERT INTO sites VALUES ('site-a'),('site-b')");
  db.exec(readFileSync(new URL("../scripts/pending/0043_chatbot_foundation.sql", import.meta.url), "utf8"));
  t.after(() => db.close());
  const env = { TWITCH_CLIENT_ID: "test-chatbot-client", TWITCH_CLIENT_SECRET: "client-secret", TWITCH_TOKEN_ENCRYPTION_KEY: "encryption-key" };
  env.DB = {
    prepare(sql) {
      let bound = [];
      const stmt = db.prepare(sql);
      return { bind(...args) { bound = args; return this; }, async first() { return stmt.get(...bound) ?? null; },
        async run() { return { meta: { changes: Number(stmt.run(...bound).changes) } }; }, async all() { return { results: stmt.all(...bound) }; } };
    },
    async batch(statements) {
      db.exec("BEGIN");
      try { const results = []; for (const stmt of statements) results.push(await stmt.run()); db.exec("COMMIT"); return results; }
      catch (cause) { db.exec("ROLLBACK"); throw cause; }
    }
  };
  return { db, env, input: { env, siteId: SITE, userId: ACTOR, redirectUri: REDIRECT } };
}
function mockFetch(t, handler) {
  const old = globalThis.fetch, calls = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input)); calls.push({ url, init });
    assert.equal(init.redirect, "manual");
    return handler(url, init);
  };
  t.after(() => { globalThis.fetch = old; });
  return calls;
}
function token({ access = "test-access-token", refresh = "test-refresh-token" } = {}) {
  return Response.json({ access_token: access, refresh_token: refresh, expires_in: 3600, token_type: "bearer", scope: ["wrong:unvalidated:scope"] });
}
function validated({ userId = BOT, scopes = [...TWITCH_BOT_SCOPES], clientId = "test-chatbot-client" } = {}) {
  return Response.json({ user_id: userId, client_id: clientId, login: "bot_login", expires_in: 3599, scopes });
}
async function start(input) { return new URL(await createTwitchBotAuthorizationUrl(input)); }
async function finish(input, authorization, overrides = {}) {
  return exchangeTwitchBotAuthorizationCode({ ...input, broadcasterId: BROADCASTER, code: "provider-code", state: authorization.searchParams.get("state"), ...overrides });
}

test("dedicated bot OAuth state and confidential PKCE are bound to actor/site/redirect, expiry and single claim; tokens encrypted", async t => {
  const { db, env, input } = makeEnv(t);
  const authorization = await start(input);
  const sp = authorization.searchParams;
  assert.equal(authorization.origin, "https://id.twitch.tv");
  assert.equal(sp.get("client_id"), env.TWITCH_CLIENT_ID);
  assert.equal(sp.get("redirect_uri"), REDIRECT);
  assert.equal(sp.get("force_verify"), "true");
  assert.equal(sp.get("code_challenge_method"), "S256");
  assert.deepEqual(sp.get("scope").split(" "), [...TWITCH_BOT_SCOPES]);
  assert.doesNotMatch(authorization.toString(), /code_verifier|client-secret|encryption-key/);
  const pending = db.prepare("SELECT * FROM twitch_bot_oauth_states").get();
  assert.equal(pending.state_hash, await hashTwitchOAuthState(sp.get("state")));
  assert.notEqual(pending.state_hash, sp.get("state"));
  assert.equal(pending.site_id, SITE);
  assert.equal(pending.user_id, ACTOR);
  const calls = mockFetch(t, async (url, init) => {
    if (url.pathname === "/oauth2/token") {
      const body = init.body;
      assert.equal(body.get("client_secret"), env.TWITCH_CLIENT_SECRET);
      assert.equal(body.get("grant_type"), "authorization_code");
      assert.equal(body.get("redirect_uri"), REDIRECT);
      assert.equal(await hashTwitchOAuthState(body.get("code_verifier")), sp.get("code_challenge"));
      assert.notEqual(body.get("code_verifier"), pending.code_verifier_ciphertext);
      return token();
    }
    assert.equal(url.pathname, "/oauth2/validate");
    assert.equal(init.headers.Authorization, "OAuth test-access-token");
    return validated();
  });
  await assert.rejects(finish(input, authorization, { userId: "actor-b" }), /TWITCH_BOT_INVALID_STATE/);
  await assert.rejects(finish(input, authorization, { siteId: "site-b" }), /TWITCH_BOT_INVALID_STATE/);
  await assert.rejects(finish(input, authorization, { redirectUri: `https://other.test${TWITCH_BOT_OAUTH_CALLBACK_PATH}` }), /TWITCH_BOT_INVALID_STATE/);
  await assert.rejects(finish(input, authorization, { redirectUri: "https://creator.test/wrong-callback" }), /TWITCH_BOT_INVALID_CALLBACK/);
  assert.equal(calls.length, 0);
  const connection = await finish(input, authorization);
  assert.equal(connection.botUserId, BOT);
  assert.equal(connection.broadcasterId, BROADCASTER);
  assert.equal(connection.status, "connected");
  assert.deepEqual(connection.scopes, [...TWITCH_BOT_SCOPES].sort());
  const stored = db.prepare("SELECT * FROM bot_connections").get();
  assert.notEqual(stored.access_token_ciphertext, "test-access-token");
  assert.notEqual(stored.refresh_token_ciphertext, "test-refresh-token");
  assert.doesNotMatch(JSON.stringify(connection), /token|ciphertext|\biv\b|client-secret|encryption-key|wrong:unvalidated/);
  assert.equal((await readTwitchBotConnection(env, SITE)).id, connection.id);
  assert.equal(await readTwitchBotConnection(env, "site-b"), null);
  await assert.rejects(finish(input, authorization), /TWITCH_BOT_INVALID_STATE/);
  const expired = await start(input);
  db.exec("UPDATE twitch_bot_oauth_states SET expires_at='2000-01-01T00:00:00Z' WHERE used_at IS NULL");
  await assert.rejects(finish(input, expired), /TWITCH_BOT_INVALID_STATE/);
  assert.equal(calls.length, 2);
});

test("same broadcaster account, foreign OAuth client, or incomplete grants cannot create a bot connection", async t => {
  const { db, input } = makeEnv(t);
  let validation = { userId: BROADCASTER };
  mockFetch(t, (url) => url.pathname === "/oauth2/token" ? token() : validated(validation));
  await assert.rejects(finish(input, await start(input)), /TWITCH_BOT_DISTINCT_ACCOUNT_REQUIRED/);
  validation = { clientId: "foreign-client" };
  await assert.rejects(finish(input, await start(input)), /TWITCH_BOT_IDENTITY_MISMATCH/);
  validation = { scopes: ["user:read:chat", "user:write:chat"] };
  await assert.rejects(finish(input, await start(input)), /TWITCH_BOT_SCOPE_REQUIRED/);
  assert.equal(db.prepare("SELECT count(*) AS n FROM bot_connections").get().n, 0);
});

test("refresh locks, verified effective scopes, and revoke fail closed; credentials purged after success", async t => {
  const { db, env, input } = makeEnv(t);
  let refreshes = 0, revoked = 0, revokeFailure = true, validation = {};
  mockFetch(t, (url, init) => {
    if (url.pathname === "/oauth2/token") {
      if (init.body.get("grant_type") === "refresh_token") {
        refreshes++;
        assert.equal(init.body.get("refresh_token"), "test-refresh-token");
        return token({ access: "rotated-access", refresh: "rotated-refresh+=" });
      }
      return token();
    }
    if (url.pathname === "/oauth2/revoke") {
      revoked++;
      assert.equal(init.body.get("token"), "rotated-access");
      return new Response(null, { status: revokeFailure ? 500 : 200 });
    }
    return validated(validation);
  });
  const connected = await finish(input, await start(input));
  assert.equal((await ensureValidTwitchBotConnection(env, SITE)).id, connected.id);
  assert.equal(refreshes, 0);
  db.exec("UPDATE bot_connections SET access_token_expires_at='2000-01-01T00:00:00Z', refresh_lock_token='busy', refresh_lock_until='2099-01-01T00:00:00Z'");
  await assert.rejects(ensureValidTwitchBotConnection(env, SITE), /TWITCH_BOT_CONNECTION_BUSY/);
  db.exec("UPDATE bot_connections SET refresh_lock_until='2000-01-01T00:00:00Z'");
  assert.equal((await ensureValidTwitchBotConnection(env, SITE)).status, "connected");
  assert.equal(refreshes, 1);
  validation = { scopes: ["user:read:chat"] };
  db.exec("INSERT INTO chatbot_configs(site_id,draft_revision,draft_json,paused,updated_at) VALUES ('site-a',1,'{}',0,0)");
  db.exec("UPDATE bot_connections SET last_validated_at='2000-01-01T00:00:00Z'");
  assert.deepEqual(await validateDueTwitchBotConnections(env), {attempted:1,success:0,failed:1,remaining:false});
  assert.equal((await readTwitchBotConnection(env, SITE)).status, "reauthorization_required");
  assert.equal(db.prepare("SELECT paused FROM chatbot_configs WHERE site_id='site-a'").get().paused, 1);
  await assert.rejects(ensureValidTwitchBotConnection(env, SITE), /TWITCH_BOT_REAUTHORIZATION_REQUIRED/);
  await assert.rejects(revokeTwitchBotConnection(env, SITE), /TWITCH_BOT_PROVIDER_UNAVAILABLE/);
  assert.equal((await readTwitchBotConnection(env, SITE)).status, "revocation_pending");
  revokeFailure = false;
  await revokeTwitchBotConnection(env, SITE);
  const row = db.prepare("SELECT * FROM bot_connections").get();
  assert.equal(row.status, "revoked");
  assert.equal(row.access_token_ciphertext, "");
  assert.equal(row.refresh_token_ciphertext, "");
  assert.equal(row.refresh_lock_token, null);
  await revokeTwitchBotConnection(env, SITE);
  assert.equal(revoked, 2);
});

const sub = { env: { TWITCH_CLIENT_ID: "eventsub-chatbot-client", TWITCH_CLIENT_SECRET: "eventsub-secret" }, broadcasterId: BROADCASTER, botUserId: BOT, callback: CALLBACK };
function providerSubscription(overrides = {}) {
  return { id: "chat-sub", status: "webhook_callback_verification_pending", type: "channel.chat.message", version: "1",
    condition: { broadcaster_user_id: BROADCASTER, user_id: BOT }, transport: { method: "webhook", callback: CALLBACK, secret: "never-return-this" }, ...overrides };
}
test("app-token chat subscription enforces exact condition, callback, type/version and no secret in normalized output", async t => {
  let responseStatus = 202, responseData = providerSubscription();
  const calls = mockFetch(t, (url, init) => {
    if (url.hostname === "id.twitch.tv") {
      assert.equal(init.body.get("grant_type"), "client_credentials");
      return Response.json({ access_token: "app-token", token_type: "bearer", expires_in: 3600 });
    }
    assert.equal(url.pathname, "/helix/eventsub/subscriptions");
    assert.equal(init.method, "POST");
    assert.equal(init.headers.Authorization, "Bearer app-token");
    const body = JSON.parse(init.body);
    assert.deepEqual(body, { type: "channel.chat.message", version: "1", condition: { broadcaster_user_id: BROADCASTER, user_id: BOT },
      transport: { method: "webhook", callback: CALLBACK, secret: "secure-hook-secret" } });
    return Response.json({ data: [responseData], message: "provider-secret" }, { status: responseStatus });
  });
  await assert.rejects(createTwitchBotChatSubscription({ ...sub, secret: "short" }), /TWITCH_BOT_INVALID_SUBSCRIPTION/);
  await assert.rejects(createTwitchBotChatSubscription({ ...sub, callback: "https://creator.test/api/integrations/twitch/eventsub/webhook", secret: "secure-hook-secret" }), /TWITCH_BOT_INVALID_CALLBACK/);
  assert.equal(calls.length, 0);
  const result = await createTwitchBotChatSubscription({ ...sub, secret: "secure-hook-secret" });
  assert.equal(result.status, "webhook_callback_verification_pending");
  assert.doesNotMatch(JSON.stringify(result), /secret|app-token|creator.test/);
  responseStatus = 403;
  await assert.rejects(createTwitchBotChatSubscription({ ...sub, secret: "secure-hook-secret" }), /TWITCH_BOT_CHANNEL_AUTHORIZATION_REQUIRED/);
  responseStatus = 409;
  await assert.rejects(createTwitchBotChatSubscription({ ...sub, secret: "secure-hook-secret" }), /TWITCH_BOT_SUBSCRIPTION_ALREADY_EXISTS/);
  responseStatus = 202; responseData = providerSubscription({ condition: { broadcaster_user_id: BROADCASTER, user_id: "999" } });
  await assert.rejects(createTwitchBotChatSubscription({ ...sub, secret: "secure-hook-secret" }), /TWITCH_BOT_SUBSCRIPTION_MISMATCH/);
});

test("delete cross-tenant / cross-bot subscription is rejected; exact missing subscription is idempotent", async t => {
  let data = [providerSubscription({ condition: { broadcaster_user_id: "999", user_id: BOT } })], deleted = 0;
  mockFetch(t, (url, init) => {
    if (url.hostname === "id.twitch.tv") return Response.json({ access_token: "app-token", token_type: "bearer", expires_in: 3600 });
    if (init.method === "GET") { assert.equal(url.searchParams.get("subscription_id"), "chat-sub"); return Response.json({ data }); }
    assert.equal(init.method, "DELETE");
    assert.equal(url.searchParams.get("id"), "chat-sub");
    deleted++; return new Response(null, { status: 404 });
  });
  const input = { ...sub, subscriptionId: "chat-sub" };
  await assert.rejects(deleteTwitchBotChatSubscription(input), /TWITCH_BOT_SUBSCRIPTION_MISMATCH/);
  data = [providerSubscription({ id: "other-sub" })];
  await assert.rejects(deleteTwitchBotChatSubscription(input), /TWITCH_BOT_SUBSCRIPTION_MISMATCH/);
  assert.equal(deleted, 0);
  data = [providerSubscription()];
  assert.equal((await readTwitchBotChatSubscription(input)).id, "chat-sub");
  await deleteTwitchBotChatSubscription(input);
  assert.equal(deleted, 1);
  data = [];
  await deleteTwitchBotChatSubscription(input);
  assert.equal(deleted, 1);
});

 test("moderation scopes are explicit opt-in and a server-only token requires fresh exact grants",async t=>{
 const {env,input}=makeEnv(t); const base=await start(input);assert.deepEqual(base.searchParams.get("scope").split(" "),[...TWITCH_BOT_SCOPES]);
 const auth=await start({...input,moderation:true});assert.deepEqual(auth.searchParams.get("scope").split(" "),[...TWITCH_BOT_SCOPES,...TWITCH_BOT_MODERATION_SCOPES]);
 let scopes=[...TWITCH_BOT_SCOPES,...TWITCH_BOT_MODERATION_SCOPES]; const calls=mockFetch(t,url=>url.pathname==="/oauth2/token"?token():validated({scopes}));
 const connection=await finish(input,auth);assert.equal(connection.scopes.length,7);assert.doesNotMatch(JSON.stringify(connection),/test-access-token/);
 const grant=await getTwitchBotModerationToken(env,SITE,"moderator:manage:warnings");assert.equal(grant.connection.id,connection.id);assert.equal(grant.accessToken,"test-access-token");assert.ok(calls.filter(c=>c.url.pathname==="/oauth2/validate").length>=2);
 await assert.rejects(getTwitchBotModerationToken(env,SITE,"channel:manage:broadcast"),/TWITCH_BOT_SCOPE_REQUIRED/);
 scopes=scopes.filter(x=>x!=="moderator:manage:warnings");await assert.rejects(getTwitchBotModerationToken(env,SITE,"moderator:manage:warnings"),/TWITCH_BOT_MODERATION_SCOPE_REQUIRED/);
 await assert.rejects(getTwitchBotModerationToken(env,"other","user:read:moderated_channels"),/REAUTHORIZATION_REQUIRED/);
});
