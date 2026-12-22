import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import test from "node:test";
import {
  completeSocialAuthorization,
  createSocialAuthorizationUrl,
  getSocialIntegrationsOverview,
  getSocialProviderConfig,
  getSocialProviderConnection,
  getSocialProviderScopes,
  getValidSocialProviderAccessToken,
  revokeSocialProviderConnection,
  listConnectedTikTokVideos
} from "../src/core/social-integrations.ts";
import { decryptIntegrationToken, encryptIntegrationToken, hashIntegrationOAuthState } from "../src/core/integration-crypto.ts";

if (!globalThis.crypto) globalThis.crypto = webcrypto;

const SECRET = "test-only-integration-key-material-123456";
const baseEnv = () => ({
  YOUTUBE_CLIENT_ID: "youtube-client-id",
  YOUTUBE_CLIENT_SECRET: "youtube-client-secret",
  TIKTOK_CLIENT_KEY: "tiktok-client-key",
  TIKTOK_CLIENT_SECRET: "tiktok-client-secret",
  INTEGRATIONS_TOKEN_ENCRYPTION_KEY: SECRET,
  DB: null
});

function d1Fake({stateRow = { id: "oauth-state" }, consumeChanges = 1, allRows = [], missingSchema = false} = {}) {
  const fake = {
    stateRow,
    consumeChanges,
    allRows,
    writes: [],
    batches: [],
    reads: [],
    prepare(sql) {
      fake.reads.push(sql);
      let values = [];
      const statement = {
        sql,
        bind(...args) { values = args; statement.values = values; return statement; },
        async first() {
          if (sql.includes("FROM social_provider_oauth_states")) return fake.stateRow;
          if (sql.includes("FROM social_provider_connections")) return fake.allRows[0] ? { ...fake.allRows[0] } : null;
          return null;
        },
        async all() {
          if (missingSchema) throw new Error("no such table: social_provider_connections");
          return { results: fake.allRows };
        },
        async run() {
          if (sql.includes("UPDATE social_provider_oauth_states SET used_at")) return { meta: { changes: fake.consumeChanges } };
          fake.writes.push({ sql, values: [...values] });
          if (sql.includes("INSERT INTO social_provider_connections")) {
            fake.allRows = [{ id: values[0], siteId: values[1], connectedByUserId: values[2], provider: values[3], accountId: values[4],
              accountName: values[5], avatarUrl: values[6], accessCiphertext: values[7], accessIv: values[8], refreshCiphertext: values[9],
              refreshIv: values[10], scopesJson: values[11], expiresAt: values[12], refreshExpiresAt: values[13], status: "connected",
              refreshLockToken: null, refreshLockUntil: null, lastValidatedAt: null, lastErrorCode: null }];
          }
          if (sql.includes("SET refresh_lock_token=?")) {
            const row = fake.allRows[0];
            if (!row || row.id !== values[2] || row.siteId !== values[3] || row.refreshLockToken) return { meta: { changes: 0 } };
            row.refreshLockToken = values[0]; row.refreshLockUntil = values[1];
          }
          if (sql.includes("SET access_token_ciphertext=?")) {
            const row = fake.allRows[0];
            if (!row || row.id !== values[7] || row.siteId !== values[8] || row.refreshLockToken !== values[9]) return { meta: { changes: 0 } };
            Object.assign(row, { accessCiphertext: values[0], accessIv: values[1], refreshCiphertext: values[2] ?? row.refreshCiphertext,
              refreshIv: values[3] ?? row.refreshIv, scopesJson: values[4], expiresAt: values[5], refreshExpiresAt: values[6],
              refreshLockToken: null, refreshLockUntil: null });
          }
          if (sql.includes("SET status=?,last_error_code=?")) {
            const row = fake.allRows[0];
            if (row && row.id === values[2] && row.siteId === values[3] && row.refreshLockToken === values[4]) {
              Object.assign(row, { status: values[0], lastErrorCode: values[1], refreshLockToken: null, refreshLockUntil: null });
            }
          }
          if (sql.includes("SET status='revoked'")) {
            if (fake.allRows[0]?.id !== values[0]) return { meta: { changes: 0 } };
            fake.allRows[0] = { ...fake.allRows[0], status: "revoked", accessCiphertext: "", accessIv: "", refreshCiphertext: "", refreshIv: "" };
          }
          return { meta: { changes: 1 } };
        }
      };
      return statement;
    },
    async batch(statements) {
      fake.batches.push(statements.map(statement => ({ sql: statement.sql, values: [...(statement.values || [])] })));
      return [];
    }
  };
  return fake;
}

test("provider scope and connection readiness remain explicit and fail closed", async () => {
  const env = baseEnv();
  assert.deepEqual(getSocialProviderScopes("youtube", env), ["https://www.googleapis.com/auth/youtube.readonly"]);
  assert.deepEqual(getSocialProviderScopes("tiktok", env), ["user.info.basic"]);
  assert.deepEqual(getSocialProviderScopes("tiktok", { ...env, TIKTOK_VIDEO_LIST_APPROVED: "enabled" }), ["user.info.basic", "video.list"]);
  assert.equal(getSocialProviderConfig(env, "youtube").configured, true);
  assert.equal(getSocialProviderConfig({ ...env, INTEGRATIONS_TOKEN_ENCRYPTION_KEY: "short" }, "youtube").configured, false);

  env.DB = d1Fake();
  const overview = await getSocialIntegrationsOverview(env, "site-a");
  assert.equal(overview.schemaReady, true);
  assert.deepEqual(overview.providers.map(provider => provider.provider), ["youtube", "tiktok"]);
  assert.equal(overview.providers.every(provider => provider.connection === null), true);
  assert.equal("accessToken" in overview, false);
  const overviewQuery = env.DB.reads.find(sql => sql.includes("FROM social_provider_connections"));
  assert.ok(overviewQuery);
  assert.match(overviewQuery, /WHERE site_id=\?/);
  assert.doesNotMatch(overviewQuery, /user_id/);
  for (const tokenColumn of ["access_token_ciphertext", "access_token_iv", "refresh_token_ciphertext", "refresh_token_iv"]) {
    assert.equal(overviewQuery.includes(tokenColumn), false, `overview must not read ${tokenColumn}`);
  }
  const unavailable = await getSocialIntegrationsOverview({ ...env, DB: d1Fake({ missingSchema: true }) }, "site-a");
  assert.equal(unavailable.schemaReady, false);
  await assert.rejects(() => getSocialIntegrationsOverview({ ...env, DB: { prepare() { throw new Error("connection failed"); } } }, "site-a"), /connection failed/);
});

test("authorization uses a one-time hashed state bound to the callback origin", async () => {
  const db = d1Fake();
  const env = { ...baseEnv(), DB: db, TIKTOK_VIDEO_LIST_APPROVED: "enabled" };
  const request = new Request("https://creator.example.test/api/integrations/tiktok/connect");
  const authorization = new URL(await createSocialAuthorizationUrl(request, env, "tiktok", "owner-a", "site-a"));
  const state = authorization.searchParams.get("state");
  assert.equal(authorization.origin, "https://www.tiktok.com");
  assert.equal(authorization.searchParams.get("client_key"), "tiktok-client-key");
  assert.equal(authorization.searchParams.get("redirect_uri"), "https://creator.example.test/api/integrations/tiktok/callback");
  assert.equal(authorization.searchParams.get("scope"), "user.info.basic,video.list");
  assert.equal((await hashIntegrationOAuthState(state)).length, 43);
  const inserted = db.batches.flat().find(query => query.sql.includes("INSERT INTO social_provider_oauth_states"));
  assert.deepEqual(inserted.values.slice(1, 5), ["site-a", "owner-a", "tiktok", await hashIntegrationOAuthState(state)]);
  assert.equal(inserted.values.includes(state), false, "the raw OAuth state is never persisted");
});

test("OAuth callback stores provider tokens encrypted and rejects reused/cross-tenant state before network access", async t => {
  const previousFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    if (url === "https://oauth2.googleapis.com/token") return new Response(JSON.stringify({
      access_token: "plain-access-token", refresh_token: "plain-refresh-token", expires_in: 3600,
      scope: "https://www.googleapis.com/auth/youtube.readonly"
    }), { status: 200 });
    if (url.startsWith("https://www.googleapis.com/youtube/v3/channels?")) return new Response(JSON.stringify({ items: [
      { id: "channel-1", snippet: { title: "SANCI", thumbnails: { default: { url: "https://img.example.test/avatar.png" } } } }
    ] }), { status: 200 });
    throw new Error(`Unexpected external request: ${url}`);
  };
  t.after(() => { globalThis.fetch = previousFetch; });

  const db = d1Fake();
  const env = { ...baseEnv(), DB: db };
  const request = new Request("https://creator.example.test/api/integrations/youtube/callback");
  await completeSocialAuthorization(request, env, "youtube", "authorization-code", "A".repeat(43), "owner-a", "site-a");
  assert.equal(calls.length, 2);
  assert.equal(calls[0].init.body.get("client_secret"), "youtube-client-secret");
  assert.equal(calls[1].init.headers.authorization, "Bearer plain-access-token");
  const stored = db.writes.find(write => write.sql.includes("INSERT INTO social_provider_connections"));
  assert.ok(stored);
  assert.match(stored.sql, /ON CONFLICT\(site_id,provider\) DO UPDATE SET id=excluded\.id/,
    "relinking rotates the connection identity so any in-flight refresh or revoke from the prior credentials becomes a no-op");
  assert.equal(stored.values[1], "site-a");
  assert.equal(stored.values[2], "owner-a");
  assert.equal(stored.values[3], "youtube");
  assert.notEqual(stored.values[7], "plain-access-token");
  assert.notEqual(stored.values[9], "plain-refresh-token");
  assert.equal(await decryptIntegrationToken(SECRET, stored.values[7], stored.values[8]), "plain-access-token");
  assert.equal(await decryptIntegrationToken(SECRET, stored.values[9], stored.values[10]), "plain-refresh-token");
  assert.equal(JSON.stringify(stored.values).includes("plain-access-token"), false);
  assert.equal(JSON.stringify(stored.values).includes("plain-refresh-token"), false);

  const crossTenant = d1Fake({ stateRow: null });
  await assert.rejects(() => completeSocialAuthorization(request, { ...env, DB: crossTenant }, "youtube", "another-code", "B".repeat(43), "owner-b", "site-b"), /INTEGRATION_OAUTH_STATE_INVALID/);
  assert.equal(calls.length, 2, "cross-site/user mismatch fails before provider exchange");
  const reused = d1Fake({ consumeChanges: 0 });
  await assert.rejects(() => completeSocialAuthorization(request, { ...env, DB: reused }, "youtube", "another-code", "C".repeat(43), "owner-a", "site-a"), /INTEGRATION_OAUTH_STATE_INVALID/);
  assert.equal(calls.length, 2, "a consumed one-time state cannot reach the provider");
});

test("provider OAuth rejects missing required read scopes before profile lookup or token persistence", async t => {
  const previousFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async input => {
    calls.push(String(input));
    return new Response(JSON.stringify({ access_token: "access", refresh_token: "refresh", expires_in: 3600, scope: "openid" }), { status: 200 });
  };
  t.after(() => { globalThis.fetch = previousFetch; });
  const db = d1Fake();
  await assert.rejects(() => completeSocialAuthorization(
    new Request("https://creator.example.test/api/integrations/youtube/callback"),
    { ...baseEnv(), DB: db }, "youtube", "authorization-code", "A".repeat(43), "owner-a", "site-a"
  ), /INTEGRATION_SCOPES_INSUFFICIENT/);
  assert.deepEqual(calls, ["https://oauth2.googleapis.com/token"], "the provider profile is not queried with an under-scoped token");
  assert.equal(db.writes.some(write => write.sql.includes("INSERT INTO social_provider_connections")), false);
});

test("provider profile responses are validated as unknown JSON before persistence", async t => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async input => String(input) === "https://oauth2.googleapis.com/token"
    ? new Response(JSON.stringify({ access_token: "access", refresh_token: "refresh", expires_in: 3600, scope: "https://www.googleapis.com/auth/youtube.readonly" }), { status: 200 })
    : new Response(JSON.stringify({ items: [{ id: 123 }] }), { status: 200 });
  t.after(() => { globalThis.fetch = previousFetch; });

  const db = d1Fake();
  await assert.rejects(() => completeSocialAuthorization(
    new Request("https://creator.example.test/api/integrations/youtube/callback"),
    { ...baseEnv(), DB: db }, "youtube", "authorization-code", "A".repeat(43), "owner-a", "site-a"
  ), /INTEGRATION_PROFILE_LOOKUP_FAILED/);
  assert.equal(db.writes.some(write => write.sql.includes("INSERT INTO social_provider_connections")), false,
    "an untrusted/malformed provider profile must never produce a stored account or tokens");
});

test("an in-flight refresh cannot overwrite a newly relinked provider account", async t => {
  const previousFetch = globalThis.fetch;
  let resolveRefresh;
  let refreshStarted;
  const refreshStartedPromise = new Promise(resolve => { refreshStarted = resolve; });
  const delayedRefresh = new Promise(resolve => { resolveRefresh = resolve; });
  let connection = {
    id: "old-connection", siteId: "site-a", connectedByUserId: "admin-a", provider: "youtube",
    accountId: "old-channel", accountName: "Old channel", avatarUrl: null,
    accessCiphertext: "expired-access", accessIv: "expired-iv",
    scopesJson: '["https://www.googleapis.com/auth/youtube.readonly"]',
    expiresAt: "2000-01-01T00:00:00.000Z", refreshExpiresAt: null, status: "connected",
    refreshLockToken: null, refreshLockUntil: null, lastValidatedAt: null, lastErrorCode: null
  };
  const encryptedOldRefresh = await encryptIntegrationToken(SECRET, "old-refresh-token");
  connection.refreshCiphertext = encryptedOldRefresh.ciphertext;
  connection.refreshIv = encryptedOldRefresh.iv;
  let stateUsed = false;
  const db = {
    prepare(sql) {
      let values = [];
      const statement = {
        sql,
        bind(...args) { values = args; return statement; },
        async first() {
          if (sql.includes("FROM social_provider_oauth_states")) return stateUsed ? null : { id: "oauth-state" };
          if (sql.includes("FROM social_provider_connections")) return connection ? { ...connection } : null;
          return null;
        },
        async run() {
          if (sql.includes("UPDATE social_provider_oauth_states SET used_at")) {
            if (stateUsed) return { meta: { changes: 0 } };
            stateUsed = true;
            return { meta: { changes: 1 } };
          }
          if (sql.includes("UPDATE social_provider_connections SET refresh_lock_token")) {
            if (!connection || connection.id !== values[2] || connection.siteId !== values[3] || connection.status !== "connected" || connection.refreshLockToken) {
              return { meta: { changes: 0 } };
            }
            connection.refreshLockToken = values[0];
            connection.refreshLockUntil = values[1];
            return { meta: { changes: 1 } };
          }
          if (sql.includes("INSERT INTO social_provider_connections")) {
            connection = { id: values[0], siteId: values[1], connectedByUserId: values[2], provider: values[3],
              accountId: values[4], accountName: values[5], avatarUrl: values[6], accessCiphertext: values[7], accessIv: values[8],
              refreshCiphertext: values[9], refreshIv: values[10], scopesJson: values[11], expiresAt: values[12], refreshExpiresAt: values[13],
              status: "connected", refreshLockToken: null, refreshLockUntil: null, lastValidatedAt: null, lastErrorCode: null };
            return { meta: { changes: 1 } };
          }
          if (sql.includes("UPDATE social_provider_connections SET access_token_ciphertext")) {
            if (!connection || connection.id !== values[7] || connection.siteId !== values[8] || connection.refreshLockToken !== values[9]) {
              return { meta: { changes: 0 } };
            }
            connection.accessCiphertext = values[0];
            connection.accessIv = values[1];
            connection.refreshCiphertext = values[2] || connection.refreshCiphertext;
            connection.refreshIv = values[3] || connection.refreshIv;
            connection.expiresAt = values[5];
            connection.refreshLockToken = null;
            return { meta: { changes: 1 } };
          }
          return { meta: { changes: 1 } };
        }
      };
      return statement;
    }
  };
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      const body = new URLSearchParams(init.body);
      if (body.get("grant_type") === "refresh_token") {
        refreshStarted();
        await delayedRefresh;
        return new Response(JSON.stringify({ access_token: "stale-refresh-access", refresh_token: "stale-refresh-token", expires_in: 3600,
          scope: "https://www.googleapis.com/auth/youtube.readonly" }), { status: 200 });
      }
      return new Response(JSON.stringify({ access_token: "new-account-access", refresh_token: "new-account-refresh", expires_in: 3600,
        scope: "https://www.googleapis.com/auth/youtube.readonly" }), { status: 200 });
    }
    if (url.startsWith("https://www.googleapis.com/youtube/v3/channels?")) {
      const bearer = init.headers?.authorization;
      const name = bearer === "Bearer new-account-access" ? "New channel" : "Old channel";
      const id = bearer === "Bearer new-account-access" ? "new-channel" : "old-channel";
      return new Response(JSON.stringify({ items: [{ id, snippet: { title: name } }] }), { status: 200 });
    }
    throw new Error(`Unexpected external request: ${url}`);
  };
  t.after(() => { globalThis.fetch = previousFetch; });

  const env = { ...baseEnv(), DB: db };
  const refresh = getValidSocialProviderAccessToken(env, "youtube", "site-a");
  await refreshStartedPromise;
  await completeSocialAuthorization(new Request("https://creator.example.test/api/integrations/youtube/callback"),
    env, "youtube", "new-code", "A".repeat(43), "admin-b", "site-a");
  const relinkedId = connection.id;
  assert.notEqual(relinkedId, "old-connection", "OAuth relink rotates the row identifier while the old refresh owns its lock");
  resolveRefresh();
  await assert.rejects(refresh, /INTEGRATION_REFRESH_RACE/);
  assert.equal(connection.id, relinkedId);
  assert.equal(connection.accountId, "new-channel");
  assert.equal(await decryptIntegrationToken(SECRET, connection.accessCiphertext, connection.accessIv), "new-account-access");
});

test("an in-flight provider revoke cannot revoke a newly relinked account", async t => {
  const previousFetch = globalThis.fetch;
  let resolveRevoke;
  let revokeStarted;
  const revokeStartedPromise = new Promise(resolve => { revokeStarted = resolve; });
  const delayedRevoke = new Promise(resolve => { resolveRevoke = resolve; });
  const encryptedAccess = await encryptIntegrationToken(SECRET, "old-account-access");
  const encryptedRefresh = await encryptIntegrationToken(SECRET, "old-account-refresh");
  const oldConnection = { id: "old-connection", provider: "youtube", accountId: "old-channel", accountName: "Old channel", avatarUrl: null,
    accessCiphertext: encryptedAccess.ciphertext, accessIv: encryptedAccess.iv, refreshCiphertext: encryptedRefresh.ciphertext, refreshIv: encryptedRefresh.iv,
    scopesJson: '["https://www.googleapis.com/auth/youtube.readonly"]', expiresAt: "2099-01-01T00:00:00.000Z", refreshExpiresAt: null,
    status: "connected", lastValidatedAt: null, lastErrorCode: null };
  const db = d1Fake({ allRows: [oldConnection] });
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/revoke") {
      revokeStarted();
      await delayedRevoke;
      return new Response(null, { status: 200 });
    }
    if (url === "https://oauth2.googleapis.com/token") return new Response(JSON.stringify({ access_token: "new-account-access", refresh_token: "new-account-refresh", expires_in: 3600,
      scope: "https://www.googleapis.com/auth/youtube.readonly" }), { status: 200 });
    if (url.startsWith("https://www.googleapis.com/youtube/v3/channels?")) return new Response(JSON.stringify({ items: [
      { id: "new-channel", snippet: { title: "New channel" } }
    ] }), { status: 200 });
    throw new Error(`Unexpected external request: ${url}`);
  };
  t.after(() => { globalThis.fetch = previousFetch; });

  const env = { ...baseEnv(), DB: db };
  const revoke = revokeSocialProviderConnection(env, "youtube", "site-a");
  await revokeStartedPromise;
  await completeSocialAuthorization(new Request("https://creator.example.test/api/integrations/youtube/callback"),
    env, "youtube", "new-code", "A".repeat(43), "admin-b", "site-a");
  const relinked = db.allRows[0];
  assert.notEqual(relinked.id, oldConnection.id);
  resolveRevoke();
  await revoke;
  assert.equal(db.allRows[0].id, relinked.id);
  assert.equal(db.allRows[0].accountId, "new-channel");
  assert.equal(db.allRows[0].status, "connected");
  assert.equal(await decryptIntegrationToken(SECRET, db.allRows[0].accessCiphertext, db.allRows[0].accessIv), "new-account-access");
});

test("connection projection never exposes encrypted token material", async () => {
  const row = { id: "c1", provider: "youtube", accountId: "channel", accountName: "SANCI", avatarUrl: null,
    accessCiphertext: "encrypted-access", accessIv: "iv-access", refreshCiphertext: "encrypted-refresh", refreshIv: "iv-refresh",
    scopesJson: '["youtube.readonly"]', expiresAt: "2099-01-01T00:00:00.000Z", refreshExpiresAt: null,
    status: "connected", lastValidatedAt: null, lastErrorCode: null };
  const connection = await getSocialProviderConnection({ DB: d1Fake({ allRows: [row] }) }, "youtube", "site-a");
  assert.equal(connection.connected, true);
  assert.deepEqual(connection.scopes, ["youtube.readonly"]);
  for (const field of ["accessToken", "refreshToken", "accessCiphertext", "refreshCiphertext", "accessIv", "refreshIv"]) assert.equal(field in connection, false);
  const db = d1Fake({ allRows: [row] });
  await getSocialProviderConnection({ DB: db }, "youtube", "site-a");
  const statusQuery = db.reads.find(sql => sql.includes("FROM social_provider_connections"));
  assert.ok(statusQuery);
  assert.match(statusQuery, /WHERE provider=\? AND site_id=\?/);
  assert.doesNotMatch(statusQuery, /user_id/);
  for (const tokenColumn of ["access_token_ciphertext", "access_token_iv", "refresh_token_ciphertext", "refresh_token_iv"]) {
    assert.equal(statusQuery.includes(tokenColumn), false, `status route must not read ${tokenColumn}`);
  }
});


test("YouTube management upgrade requests edit consent and binds unique state to existing connection", async () => {
  const prior={id:"connection-a",accountId:"channel-a",status:"connected",scopesJson:JSON.stringify(["https://www.googleapis.com/auth/youtube.readonly"])};
  const db=d1Fake({allRows:[prior]});
  const env={...baseEnv(),DB:db};
  const req=new Request("https://creator.example.test/api/integrations/youtube/connect?management=1");
  const url=new URL(await createSocialAuthorizationUrl(req,env,"youtube","owner-a","site-a"));
  assert.equal(url.searchParams.get("scope"),"https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube.force-ssl");
  assert.equal(url.searchParams.get("include_granted_scopes"),"true");
  const first=db.batches.flat().find(q=>q.sql.includes("INSERT INTO social_provider_oauth_states"));
  assert.match(first.values[0],/^youtube-management:connection-a:[0-9a-f-]+$/);
  await createSocialAuthorizationUrl(req,env,"youtube","owner-a","site-a");
  const inserts=db.batches.flat().filter(q=>q.sql.includes("INSERT INTO social_provider_oauth_states"));
  assert.notEqual(inserts[0].values[0],inserts[1].values[0]);
  assert.deepEqual(first.values.slice(1,4),["site-a","owner-a","youtube"]);
  await assert.rejects(()=>createSocialAuthorizationUrl(req,{...env,DB:d1Fake()},"youtube","owner-a","site-a"),/INTEGRATION_CONNECTION_NOT_FOUND/);
});
test("YouTube management callback preserves existing connection on missing grant, wrong channel or stale state", async t=>{
  const oldFetch=globalThis.fetch;t.after(()=>{globalThis.fetch=oldFetch});
  const read="https://www.googleapis.com/auth/youtube.readonly",write="https://www.googleapis.com/auth/youtube.force-ssl";
  let scope=read,channelId="channel-a",profileCalls=0;
  globalThis.fetch=async input=>{
    if(String(input)==="https://oauth2.googleapis.com/token")return Response.json({access_token:"new-access",refresh_token:"new-refresh",expires_in:3600,scope});
    if(String(input).startsWith("https://www.googleapis.com/youtube/v3/channels?")){profileCalls++;return Response.json({items:[{id:channelId,snippet:{title:"test channel"}}]});}
    throw Error("unexpected API");
  };
  const prior={id:"connection-a",accountId:"channel-a",status:"connected",scopesJson:JSON.stringify([read])};
  const db=d1Fake({stateRow:{id:"youtube-management:connection-a:attempt"},allRows:[prior]});
  const env={...baseEnv(),DB:db};
  const req=new Request("https://creator.example.test/api/integrations/youtube/callback");
  const finish=()=>completeSocialAuthorization(req,env,"youtube","code","A".repeat(43),"owner-a","site-a");
  await assert.rejects(finish,/INTEGRATION_SCOPES_INSUFFICIENT/);
  assert.equal(profileCalls,0);assert.equal(db.writes.length,0);
  scope=read+" "+write;channelId="channel-b";
  await assert.rejects(finish,/INTEGRATION_ACCOUNT_MISMATCH/);assert.equal(db.writes.length,0);
  db.allRows=[{...prior,id:"replacement"}];
  await assert.rejects(finish,/INTEGRATION_OAUTH_STATE_INVALID/);assert.equal(db.writes.length,0);
  db.allRows=[prior];channelId="channel-a";await finish();
  assert.equal(db.writes.length,1);const updated=db.writes[0];
  assert.match(updated.sql,/UPDATE social_provider_connections/);
  assert.match(updated.sql,/WHERE site_id=\? AND provider='youtube' AND id=\? AND account_id=\?/);
  assert.deepEqual(updated.values.slice(11,15),["site-a","connection-a","channel-a",prior.scopesJson]);
  assert.deepEqual(JSON.parse(updated.values[8]),[read,write]);
  assert.equal(await decryptIntegrationToken(SECRET,updated.values[4],updated.values[5]),"new-access");
});

test("YouTube analytics upgrade requests additional read scope only on explicit request",async()=>{
  const read="https://www.googleapis.com/auth/youtube.readonly",write="https://www.googleapis.com/auth/youtube.force-ssl",analytics="https://www.googleapis.com/auth/yt-analytics.readonly";
  const prior={id:"connection-a",accountId:"channel-a",status:"connected",scopesJson:JSON.stringify([read,write])};
  const db=d1Fake({allRows:[prior]}),env={...baseEnv(),DB:db};
  const req=new Request("https://creator.example.test/api/integrations/youtube/connect?management=1&analytics=1");
  const url=new URL(await createSocialAuthorizationUrl(req,env,"youtube","owner-a","site-a"));
  assert.equal(url.searchParams.get("scope"),[read,write,analytics].join(" "));
  const state=db.batches.flat().find(q=>q.sql.includes("INSERT INTO social_provider_oauth_states"));
  assert.match(state.values[0],/^youtube-analytics:connection-a:[0-9a-f-]+$/);
  assert.deepEqual(state.values.slice(1,4),["site-a","owner-a","youtube"]);
  const ordinary=new URL(await createSocialAuthorizationUrl(new Request("https://creator.example.test/api/integrations/youtube/connect?analytics=1"),env,"youtube","owner-a","site-a"));
  assert.equal(ordinary.searchParams.get("scope"),read);
});
test("YouTube analytics callback fails closed when scope or matching channel is missing",async t=>{
  const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original});
  const read="https://www.googleapis.com/auth/youtube.readonly",write="https://www.googleapis.com/auth/youtube.force-ssl",analytics="https://www.googleapis.com/auth/yt-analytics.readonly";
  let scope=read+" "+write,channelId="channel-a",profileCalls=0;
  globalThis.fetch=async input=>{
    if(String(input)==="https://oauth2.googleapis.com/token")return Response.json({access_token:"new-access",refresh_token:"new-refresh",expires_in:3600,scope});
    if(String(input).startsWith("https://www.googleapis.com/youtube/v3/channels?")){profileCalls++;return Response.json({items:[{id:channelId,snippet:{title:"test channel"}}]});}
    throw Error("unexpected API");
  };
  const prior={id:"connection-a",accountId:"channel-a",status:"connected",scopesJson:JSON.stringify([read,write])};
  const db=d1Fake({stateRow:{id:"youtube-analytics:connection-a:attempt"},allRows:[prior]}),env={...baseEnv(),DB:db},req=new Request("https://creator.example.test/api/integrations/youtube/callback");
  const finish=()=>completeSocialAuthorization(req,env,"youtube","code","A".repeat(43),"owner-a","site-a");
  await assert.rejects(finish,/INTEGRATION_SCOPES_INSUFFICIENT/);assert.equal(profileCalls,0);assert.equal(db.writes.length,0);
  scope=[read,write,analytics].join(" ");channelId="channel-b";await assert.rejects(finish,/INTEGRATION_ACCOUNT_MISMATCH/);assert.equal(db.writes.length,0);
  channelId="channel-a";await finish();assert.equal(db.writes.length,1);assert.deepEqual(new Set(JSON.parse(db.writes[0].values[8])),new Set([read,write,analytics]));
});


// TikTok's current OAuth v2 docs define top-level token fields; /user/info/
// intentionally retains its different data.user envelope.
const tikTokTokens = (overrides = {}) => ({
  access_token: "tt-access", refresh_token: "tt-refresh", expires_in: 7200,
  refresh_expires_in: 15552000, open_id: "tt-owner-1", token_type: "Bearer",
  scope: "user.info.basic,video.list", ...overrides
});
const tikTokProfile = (id = "tt-owner-1") => ({ data: { user: { open_id: id,
  display_name: "Test creator", avatar_url: "https://example.test/avatar.png" } }, error: { code: "ok" } });
const ttResponse = (body, status = 200) => new Response(JSON.stringify(body), { status });
const ttCallback = (env) => completeSocialAuthorization(new Request("https://creator.example.test/api/integrations/tiktok/callback"),
  env, "tiktok", "auth-code", "A".repeat(43), "admin-a", "site-a");

test("TikTok v2 exchanges direct token JSON, reads the matching profile, and persists only ciphertext", async t => {
  const oldFetch = globalThis.fetch; t.after(() => { globalThis.fetch = oldFetch; });
  const requests = [];
  globalThis.fetch = async (input, init) => {
    requests.push([String(input), init]);
    if (String(input).endsWith("/v2/oauth/token/")) return ttResponse(tikTokTokens());
    if (String(input).includes("/v2/user/info/")) return ttResponse(tikTokProfile());
    throw Error("unexpected provider call");
  };
  const db = d1Fake(); const env = { ...baseEnv(), DB: db, TIKTOK_VIDEO_LIST_APPROVED: "enabled" };
  await ttCallback(env);
  assert.equal(requests.length, 2);
  assert.equal(requests[0][1].body.get("redirect_uri"), "https://creator.example.test/api/integrations/tiktok/callback");
  assert.equal(requests[0][1].body.get("grant_type"), "authorization_code");
  assert.equal(requests[1][1].headers.authorization, "Bearer tt-access");
  const row = db.allRows[0];
  assert.equal(row.accountId, "tt-owner-1");
  assert.deepEqual(JSON.parse(row.scopesJson), ["user.info.basic", "video.list"]);
  assert.equal(await decryptIntegrationToken(SECRET, row.accessCiphertext, row.accessIv), "tt-access");
  assert.equal(await decryptIntegrationToken(SECRET, row.refreshCiphertext, row.refreshIv), "tt-refresh");
  assert.notEqual(row.refreshCiphertext, "tt-refresh");
});

test("TikTok v2 rejects error envelopes, legacy wrappers, missing scope and mismatched profile identities before persistence", async t => {
  const oldFetch = globalThis.fetch; t.after(() => { globalThis.fetch = oldFetch; });
  for (const [body, profileId, error, calls] of [
    [{ ...tikTokTokens(), error: "invalid_request" }, "tt-owner-1", /INTEGRATION_TOKEN_RESPONSE_INVALID/, 1],
    [{ data: tikTokTokens() }, "tt-owner-1", /INTEGRATION_TOKEN_RESPONSE_INVALID/, 1],
    [tikTokTokens({ scope: "video.list" }), "tt-owner-1", /INTEGRATION_SCOPES_INSUFFICIENT/, 1],
    [tikTokTokens(), "different-account", /INTEGRATION_ACCOUNT_MISMATCH/, 2]
  ]) {
    let n = 0;
    globalThis.fetch = async input => { n++; return String(input).includes("/oauth/token/") ? ttResponse(body) : ttResponse(tikTokProfile(profileId)); };
    const db = d1Fake();
    await assert.rejects(() => ttCallback({ ...baseEnv(), DB: db }), error);
    assert.equal(n, calls);
    assert.equal(db.allRows.length, 0);
  }
});

test("TikTok refresh rotates both encrypted tokens and rejects a different OAuth account", async t => {
  const oldFetch = globalThis.fetch; t.after(() => { globalThis.fetch = oldFetch; });
  globalThis.fetch = async input => String(input).includes("/oauth/token/") ? ttResponse(tikTokTokens()) : ttResponse(tikTokProfile());
  const db = d1Fake(); const env = { ...baseEnv(), DB: db };
  await ttCallback(env);
  db.allRows[0].expiresAt = "2000-01-01T00:00:00.000Z";
  globalThis.fetch = async (input, init) => {
    assert.equal(String(input), "https://open.tiktokapis.com/v2/oauth/token/");
    assert.equal(init.body.get("grant_type"), "refresh_token");
    assert.equal(init.body.get("refresh_token"), "tt-refresh");
    return ttResponse(tikTokTokens({ access_token: "tt-access-2", refresh_token: "tt-refresh-2" }));
  };
  assert.equal(await getValidSocialProviderAccessToken(env, "tiktok", "site-a"), "tt-access-2");
  const row = db.allRows[0];
  assert.equal(await decryptIntegrationToken(SECRET, row.refreshCiphertext, row.refreshIv), "tt-refresh-2");
  row.expiresAt = "2000-01-01T00:00:00.000Z";
  globalThis.fetch = async () => ttResponse(tikTokTokens({ open_id: "foreign-owner", access_token: "foreign-token" }));
  await assert.rejects(() => getValidSocialProviderAccessToken(env, "tiktok", "site-a"), /INTEGRATION_REAUTHORIZATION_REQUIRED/);
  assert.equal(row.status, "reauthorization_required");
  assert.equal(await decryptIntegrationToken(SECRET, row.accessCiphertext, row.accessIv), "tt-access-2");
});

test("TikTok disconnect sends the access token; provider errors retain the connection and successful revoke clears tokens", async t => {
  const oldFetch = globalThis.fetch; t.after(() => { globalThis.fetch = oldFetch; });
  globalThis.fetch = async input => String(input).includes("/oauth/token/") ? ttResponse(tikTokTokens()) : ttResponse(tikTokProfile());
  const db = d1Fake(); const env = { ...baseEnv(), DB: db };
  await ttCallback(env);
  let calls = 0; let reject = true;
  globalThis.fetch = async (input, init) => {
    calls++;
    assert.equal(String(input), "https://open.tiktokapis.com/v2/oauth/revoke/");
    assert.equal(init.body.get("token"), "tt-access");
    assert.notEqual(init.body.get("token"), "tt-refresh");
    return reject ? ttResponse({ error: "invalid_request" }) : ttResponse({});
  };
  await assert.rejects(() => revokeSocialProviderConnection(env, "tiktok", "site-a"), /INTEGRATION_REVOCATION_FAILED/);
  assert.equal(db.allRows[0].status, "connected");
  reject = false;
  await revokeSocialProviderConnection(env, "tiktok", "site-a");
  assert.equal(db.allRows[0].status, "revoked");
  assert.equal(db.allRows[0].accessCiphertext, "");
  assert.equal(db.allRows[0].refreshCiphertext, "");
  await revokeSocialProviderConnection(env, "tiktok", "site-a");
  assert.equal(calls, 2);
});

test("TikTok disconnect with expired access refreshes before revoking the new access token", async t => {
  const oldFetch = globalThis.fetch; t.after(() => { globalThis.fetch = oldFetch; });
  globalThis.fetch = async input => String(input).includes("/oauth/token/") ? ttResponse(tikTokTokens()) : ttResponse(tikTokProfile());
  const db = d1Fake(); const env = { ...baseEnv(), DB: db };
  await ttCallback(env);
  db.allRows[0].expiresAt = "2000-01-01T00:00:00.000Z";
  const calls = [];
  globalThis.fetch = async (input, init) => {
    calls.push(String(input));
    if (String(input).includes("/oauth/token/")) return ttResponse(tikTokTokens({access_token: "fresh-access", refresh_token: "fresh-refresh"}));
    assert.equal(init.body.get("token"), "fresh-access");
    return new Response(null, {status: 200});
  };
  await revokeSocialProviderConnection(env, "tiktok", "site-a");
  assert.deepEqual(calls, ["https://open.tiktokapis.com/v2/oauth/token/", "https://open.tiktokapis.com/v2/oauth/revoke/"]);
  assert.equal(db.allRows[0].status, "revoked");
});


test("TikTok video library requires platform approval and actual granted scope, and releases only normalized public records", async t=>{
  const oldFetch=globalThis.fetch;t.after(()=>{globalThis.fetch=oldFetch});
  globalThis.fetch=async input=>String(input).includes("/oauth/token/")?ttResponse(tikTokTokens()):ttResponse(tikTokProfile());
  const db=d1Fake();const env={...baseEnv(),DB:db,TIKTOK_VIDEO_LIST_APPROVED:"enabled"};await ttCallback(env);
  let calls=0;let actorChecks=0;
  globalThis.fetch=async(input,init)=>{calls++;const u=new URL(String(input));assert.equal(u.origin,"https://open.tiktokapis.com");assert.equal(u.pathname,"/v2/video/list/");
    assert.equal(init.redirect,"error");assert.equal(init.method,"POST");assert.equal(init.headers.authorization,"Bearer tt-access");
    assert.deepEqual(JSON.parse(init.body),{max_count:20,cursor:123});
    return ttResponse({data:{videos:[{id:"1234567890123456789",title:"A clip",create_time:1700000000,duration:20,share_url:"https://www.tiktok.com/@creator/video/1234567890123456789?utm_source=tracking",embed_html:"<script>alert(1)</script>",private_material:"not returned"}],cursor:456,has_more:true},error:{code:"ok"}});};
  const result=await listConnectedTikTokVideos(env,"site-a",123,async()=>{actorChecks++});
  assert.equal(calls,1);assert.equal(actorChecks,3);assert.deepEqual(result,{items:[{id:"1234567890123456789",title:"A clip",publishedAt:new Date(1700000000000).toISOString(),durationSeconds:20,shareUrl:"https://www.tiktok.com/@creator/video/1234567890123456789"}],nextCursor:456});
  await assert.rejects(()=>listConnectedTikTokVideos({...env,TIKTOK_VIDEO_LIST_APPROVED:"disabled"},"site-a",undefined,async()=>{}),/TIKTOK_VIDEO_SCOPE_REQUIRED/);
  db.allRows[0].scopesJson='["user.info.basic"]';
  await assert.rejects(()=>listConnectedTikTokVideos(env,"site-a",undefined,async()=>{}),/TIKTOK_VIDEO_SCOPE_REQUIRED/);
  assert.equal(calls,1);
});

test("TikTok video response fails closed if admission changes after request",async t=>{
  const oldFetch=globalThis.fetch;t.after(()=>{globalThis.fetch=oldFetch});
  globalThis.fetch=async input=>String(input).includes("/oauth/token/")?ttResponse(tikTokTokens()):ttResponse(tikTokProfile());
  const db=d1Fake();const env={...baseEnv(),DB:db,TIKTOK_VIDEO_LIST_APPROVED:"enabled"};await ttCallback(env);
  const response={data:{videos:[],cursor:0,has_more:false},error:{code:"ok"}};
  globalThis.fetch=async()=>{db.allRows[0].id="new-connection";return ttResponse(response)};
  await assert.rejects(()=>listConnectedTikTokVideos(env,"site-a",undefined,async()=>{}),/TIKTOK_CONNECTION_CHANGED/);
  globalThis.fetch=async()=>ttResponse(response);let checks=0;
  await assert.rejects(()=>listConnectedTikTokVideos(env,"site-a",undefined,async()=>{if(++checks===3)throw Error("SITE_ACCESS_DENIED")}),/SITE_ACCESS_DENIED/);
});
