import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { adminUiPreferencesRoute } from "../src/routes/admin/ui-preferences.ts";
import { hashSessionToken } from "../src/core/auth/session.ts";

async function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);
    CREATE TABLE sites(id TEXT PRIMARY KEY,slug TEXT,name TEXT,status TEXT);
    CREATE TABLE site_memberships(site_id TEXT,user_id TEXT,role TEXT,status TEXT,PRIMARY KEY(site_id,user_id));
  `);
  db.exec(readFileSync(new URL("../scripts/pending/0075_admin_ui_preferences.sql", import.meta.url), "utf8"));
  const tokens = new Map();
  for (const [id, role, sites] of [["one", "admin", ["site-default", "site-second"]], ["two", "editor", ["site-default"]], ["viewer", "viewer", ["site-default"]]]) {
    const token = `session-${id}`;
    tokens.set(id, token);
    db.prepare("INSERT INTO users VALUES (?,?,?,?,1)").run(id, `${id}@example.test`, id, role);
    db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(await hashSessionToken(token), id, "2999-01-01T00:00:00.000Z");
    for (const siteId of sites) {
      if (!db.prepare("SELECT id FROM sites WHERE id=?").get(siteId)) db.prepare("INSERT INTO sites VALUES (?,?,?,'active')").run(siteId, siteId, siteId);
      db.prepare("INSERT INTO site_memberships VALUES (?,?,?,'active')").run(siteId, id, role);
    }
  }
  const env = {
    SITE_MEMBERSHIP_ENFORCEMENT: "enabled",
    DB: {
      prepare(sql) {
        const statement = db.prepare(sql.replace(/\?\d+/gu, "?"));
        let values = [];
        return {
          bind(...args) { values = args; return this; },
          async first() { return statement.get(...values) ?? null; },
          async run() { return { meta: { changes: Number(statement.run(...values).changes) } }; }
        };
      }
    }
  };
  const request = (method, userId, body, { origin = "https://example.test", originHeader = origin, fetchSite = "same-origin" } = {}) => new Request(`${origin}/api/admin/ui-preferences`, {
    method,
    headers: {
      ...(userId ? { Cookie: `sanci9517_session=${tokens.get(userId)}` } : {}),
      ...(method === "PUT" || method === "POST" ? { Origin: originHeader, "Sec-Fetch-Site": fetchSite } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" })
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const call = (method = "GET", userId = "one", body, siteId = "site-default", options = {}) =>
    adminUiPreferencesRoute(request(method, userId, body, options), env, siteId);
  return { db, env, request, call };
}

test("Admin experience and focus modules persist per authenticated user and site", async t => {
  const f = await fixture(t);
  const defaults = await f.call("GET", "one");
  assert.equal(defaults.status, 200);
  assert.match(defaults.headers.get("Cache-Control"), /no-store/u);
  assert.deepEqual((await defaults.json()).data, {
    version: 1, theme: "light", experience: "beginner", focusModules: ["website", "live", "integrations"], recentRoutes: [], revision: 0,
    ownerUserId: "one", updatedAt: null
  });

  const saved = await f.call("PUT", "one", {
    ownerUserId: "one", baseRevision: 0, theme: "dark", experience: "pro", focusModules: ["integrations", "media", "integrations"]
  });
  assert.equal(saved.status, 200, JSON.stringify(await saved.clone().json()));
  assert.deepEqual((await saved.json()).data.focusModules, ["integrations", "media"]);
  assert.equal((await (await f.call("GET", "one")).json()).data.theme, "dark");
  assert.deepEqual((await (await f.call("GET", "one")).json()).data.recentRoutes, [], "legacy preference updates do not fabricate recent routes");
  assert.equal((await (await f.call("GET", "one")).json()).data.revision, 1);
  assert.equal((await (await f.call("GET", "one", undefined, "site-second")).json()).data.experience, "beginner",
    "the same user receives an independent preference in a different workspace");
  assert.equal((await (await f.call("GET", "one", undefined, "site-second")).json()).data.theme, "light",
    "a theme in one workspace is not inherited by another workspace");

  const legacyTab = await f.call("PUT", "one", {
    ownerUserId: "one", baseRevision: 1, experience: "advanced", focusModules: ["media"]
  });
  assert.equal(legacyTab.status, 200, JSON.stringify(await legacyTab.clone().json()));
  assert.equal((await legacyTab.json()).data.theme, "dark", "a cached older tab cannot reset the persisted theme");

  const recent = await f.call("POST", "one", { ownerUserId:"one", path:"/admin/media" });
  assert.equal(recent.status, 200);
  assert.deepEqual((await recent.json()).data.recentRoutes, ["/admin/media"]);
  const legacyViewUpdate = await f.call("PUT", "one", {
    ownerUserId:"one", baseRevision:3, experience:"advanced", focusModules:["media"]
  });
  assert.equal(legacyViewUpdate.status, 200);
  assert.deepEqual((await legacyViewUpdate.json()).data.recentRoutes, ["/admin/media"], "a later profile/theme save preserves server-recorded recent routes");

  const other = await f.call("PUT", "two", { ownerUserId: "two", baseRevision: 0, theme: "light", experience: "advanced", focusModules: ["chatbot"] });
  assert.equal(other.status, 200);
  assert.deepEqual((await (await f.call("GET", "two")).json()).data.focusModules, ["chatbot"]);
  assert.equal((await (await f.call("GET", "one")).json()).data.experience, "advanced",
    "another account cannot overwrite or read this user's home layout");
});

test("path-bound Creator sessions can record only allowlisted recent routes inside their own site preference", async t => {
  const f = await fixture(t);
  f.db.prepare("INSERT INTO sites VALUES (?,?,?,'active')").run("creator_alpha", "alpha", "Alpha Studio");
  f.db.prepare("INSERT INTO site_memberships VALUES (?,?,?,'active')").run("creator_alpha", "one", "admin");
  const creator = {
    user: { id: "one", role: "admin" },
    fence: { sql: "EXISTS(SELECT 1 FROM site_memberships WHERE site_id=? AND user_id=? AND role='admin' AND status='active')", args: ["creator_alpha", "one"] },
    denial: async () => null
  };
  const request = (method, body) => new Request("https://example.test/creator/alpha/ui-preferences", {
    method,
    headers: method === "POST" ? { Origin: "https://example.test", "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" } : {},
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const saved = await adminUiPreferencesRoute(request("POST", { ownerUserId: "one", path: "/admin/media" }), f.env, "creator_alpha", creator);
  assert.equal(saved.status, 200, JSON.stringify(await saved.clone().json()));
  assert.deepEqual((await saved.json()).data.recentRoutes, ["/admin/media"]);
  const rejected = await adminUiPreferencesRoute(request("POST", { ownerUserId: "one", path: "/admin/platform" }), f.env, "creator_alpha", creator);
  assert.equal(rejected.status, 400, "Creator history cannot store operator or arbitrary routes");
  const revoked = await adminUiPreferencesRoute(request("POST", { ownerUserId: "one", path: "/admin/forms" }), f.env, "creator_alpha", {
    ...creator, denial: async () => new Response(null, { status: 403 })
  });
  assert.equal(revoked.status, 403, "a revoked Creator session cannot write recent history");
  assert.deepEqual((await (await adminUiPreferencesRoute(request("GET"), f.env, "creator_alpha", creator)).json()).data.recentRoutes, ["/admin/media"]);
  assert.deepEqual((await (await f.call("GET", "one")).json()).data.recentRoutes, [], "the first site's preference remains separate");
});

test("Admin UI preferences reject untrusted, stale, unauthorized, or invalid changes", async t => {
  const f = await fixture(t);
  assert.equal((await f.call("GET", null)).status, 401);
  const invalid = await f.call("PUT", "one", { ownerUserId: "one", baseRevision: 0, experience: "owner", focusModules: ["unknown"] });
  assert.equal(invalid.status, 400);
  const invalidTheme = await f.call("PUT", "one", { ownerUserId: "one", baseRevision: 0, theme: "contrast", experience: "beginner", focusModules: ["website"] });
  assert.equal(invalidTheme.status, 400);
  const emptyFocus = await f.call("PUT", "one", { ownerUserId: "one", baseRevision: 0, experience: "beginner", focusModules: [] });
  assert.equal(emptyFocus.status, 400);
  const switchedOwner = await f.call("PUT", "two", { ownerUserId: "one", baseRevision: 0, experience: "beginner", focusModules: ["website"] });
  assert.equal(switchedOwner.status, 409);
  const badOrigin = await adminUiPreferencesRoute(f.request("PUT", "one", {
    ownerUserId: "one", baseRevision: 0, experience: "beginner", focusModules: ["website"]
  }, { originHeader: "https://attacker.test" }), f.env, "site-default");
  assert.equal(badOrigin.status, 403);
  const badRecentOrigin = await adminUiPreferencesRoute(f.request("POST", "one", {
    ownerUserId:"one", path:"/admin/media"
  }, { originHeader:"https://attacker.test" }), f.env, "site-default");
  assert.equal(badRecentOrigin.status, 403);
  await f.call("PUT", "one", { ownerUserId: "one", baseRevision: 0, experience: "advanced", focusModules: ["brand"] });
  const stale = await f.call("PUT", "one", { ownerUserId: "one", baseRevision: 0, experience: "pro", focusModules: ["forms"] });
  assert.equal(stale.status, 409);
  assert.deepEqual((await stale.json()).data.focusModules, ["brand"]);
  assert.equal(f.db.prepare("SELECT COUNT(*) AS count FROM admin_ui_preferences").get().count, 1);
});

test("recent Admin routes are bounded, allowlisted, revision-safe and isolated by user and site", async t => {
  const f = await fixture(t);
  const post = (userId, path, siteId = "site-default", options = {}) => f.call("POST", userId, { ownerUserId: userId, path }, siteId, options);

  const first = await post("one", "/admin/media");
  assert.equal(first.status, 200, JSON.stringify(await first.clone().json()));
  assert.deepEqual((await first.json()).data.recentRoutes, ["/admin/media"]);
  assert.equal((await (await f.call("GET", "one")).json()).data.revision, 1);

  const second = await post("one", "/admin/twitch");
  assert.deepEqual((await second.json()).data.recentRoutes, ["/admin/twitch", "/admin/media"]);
  const duplicate = await post("one", "/admin/media");
  assert.deepEqual((await duplicate.json()).data.recentRoutes, ["/admin/media", "/admin/twitch"]);
  assert.equal((await (await f.call("GET", "one")).json()).data.revision, 3);

  for (const path of ["/admin/media?site=other", "/admin/../admin/twitch", "/admin/unknown", "/admin/editor", "https://attacker.test/admin"]) {
    const invalid = await post("one", path);
    assert.equal(invalid.status, 400, `reject non-canonical route ${path}`);
  }
  const foreignOrigin = await f.call("POST", "one", { ownerUserId: "one", path: "/admin/community" }, "site-default", { originHeader: "https://attacker.test" });
  assert.equal(foreignOrigin.status, 403);
  const forgedOwner = await f.call("POST", "two", { ownerUserId: "one", path: "/admin/community" });
  assert.equal(forgedOwner.status, 409);

  const otherSite = await post("one", "/admin/design", "site-second");
  assert.deepEqual((await otherSite.json()).data.recentRoutes, ["/admin/design"]);
  assert.deepEqual((await (await f.call("GET", "one")).json()).data.recentRoutes, ["/admin/media", "/admin/twitch"]);
  const otherUser = await post("two", "/admin/community");
  assert.deepEqual((await otherUser.json()).data.recentRoutes, ["/admin/community"]);
  assert.deepEqual((await (await f.call("GET", "one")).json()).data.recentRoutes, ["/admin/media", "/admin/twitch"]);

  for (const path of ["/admin/chatbot", "/admin/community", "/admin/forms", "/admin/youtube", "/admin/schedule", "/admin/integrations"]) {
    const response = await post("one", path);
    assert.equal(response.status, 200);
  }
  const bounded = await f.call("GET", "one");
  assert.deepEqual((await bounded.json()).data.recentRoutes, ["/admin/integrations", "/admin/schedule", "/admin/youtube", "/admin/forms", "/admin/community"]);
  assert.equal(f.db.prepare("SELECT COUNT(*) AS count FROM admin_ui_preferences").get().count, 3,
    "recent navigation is stored in the existing user/site preference row without adding a table");
});

test("recent route writes fail closed after membership revocation", async t => {
  const f = await fixture(t);
  f.db.prepare("UPDATE site_memberships SET status='inactive' WHERE user_id='one' AND site_id='site-default'").run();
  assert.equal((await f.call("POST", "one", { ownerUserId: "one", path: "/admin/media" })).status, 403);
});

test("simultaneous route visits preserve both server-side recents without sharing between tenants", async t => {
  const f = await fixture(t);
  const visits = await Promise.all([
    f.call("POST", "one", { ownerUserId: "one", path: "/admin/media" }),
    f.call("POST", "one", { ownerUserId: "one", path: "/admin/twitch" })
  ]);
  assert.deepEqual(visits.map(response => response.status), [200, 200]);
  const data = (await (await f.call("GET", "one")).json()).data;
  assert.deepEqual(new Set(data.recentRoutes), new Set(["/admin/media", "/admin/twitch"]));
  assert.equal(data.revision, 2);
  assert.deepEqual((await (await f.call("GET", "one", undefined, "site-second")).json()).data.recentRoutes, []);
});

test("media views are tenant- and user-scoped, revision-checked and preserved by older clients", async t => {
  const f = await fixture(t);
  const a = {name:"Archivált borítók",query:"borító",state:"archived",folderId:"root",tagId:"",collectionId:""};
  const b = {name:"Stream",query:"",state:"active",folderId:"",tagId:"stream-1",collectionId:"clips"};
  const put = (mediaViews, baseRevision=0, user="one", extra={}) =>
    f.call("PUT",user,{ownerUserId:user, baseRevision, mediaViews, ...extra});
  assert.equal((await put([a],0,"viewer")).status,403);
  for (const bad of [[{...a,folderId:"../../x"}],[{...a,query:"x".repeat(81)}],[a,{...a,name:"archivált borítók"}],Array(6).fill(a)]) {
    assert.equal((await put(bad)).status,400);
  }
  assert.equal((await put([a],0,"one",{theme:"dark"})).status,400);
  const saved = await put([a,b]);
  assert.equal(saved.status,200,JSON.stringify(await saved.clone().json()));
  assert.deepEqual((await saved.json()).data.mediaViews,[a,b]);
  assert.equal((await put([],0)).status,409);
  const theme = await f.call("PUT","one",{ownerUserId:"one",baseRevision:1,theme:"dark",experience:"pro",focusModules:["website"]});
  assert.deepEqual((await theme.json()).data.mediaViews,[a,b]);
  const recent = await f.call("POST","one",{ownerUserId:"one",path:"/admin/media"});
  assert.deepEqual((await recent.json()).data.mediaViews,[a,b]);
  assert.equal((await (await f.call("GET","two")).json()).data.mediaViews,undefined);
  assert.equal((await (await f.call("GET","one",undefined,"site-second")).json()).data.mediaViews,undefined);
  const removed = (await (await put([b],3)).json()).data;
  assert.deepEqual(removed.mediaViews,[b]);
  assert.equal(removed.theme,"dark");
  assert.deepEqual(removed.recentRoutes,["/admin/media"]);
});

test("saved form views never accept inbox search or submission data and preserve other preferences", async t => {
  const f = await fixture(t);
  const a = {name:"Új megkeresések",formId:"form-1",status:"new"};
  const put = (formViews, baseRevision=0, user="one", extra={}) =>
    f.call("PUT",user,{ownerUserId:user, baseRevision, formViews,...extra});
  assert.equal((await put([a],0,"viewer")).status,403);
  for (const bad of [[{...a,query:"private@example.test"}],[{...a,submissionId:"test"}],[{...a,formId:"../foreign"}],[{...a,status:"deleted"}],Array(6).fill(a)]) {
    assert.equal((await put(bad)).status,400);
  }
  assert.equal((await put([a],0,"one",{mediaViews:[]})).status,400);
  const mediaViews=[{name:"Stream",query:"",state:"active",folderId:"",tagId:"",collectionId:""}];
  assert.equal((await f.call("PUT","one",{ownerUserId:"one",baseRevision:0,mediaViews})).status,200);
  const saved = await put([a],1);
  assert.equal(saved.status,200,JSON.stringify(await saved.clone().json()));
  assert.deepEqual((await saved.json()).data.formViews,[a]);
  assert.equal((await put([],1)).status,409);
  const theme = await f.call("PUT","one",{ownerUserId:"one",baseRevision:2,theme:"dark",experience:"pro",focusModules:["website"]});
  assert.deepEqual((await theme.json()).data.formViews,[a]);
  const recent = await f.call("POST","one",{ownerUserId:"one",path:"/admin/forms"});
  const latest = (await recent.json()).data;
  assert.deepEqual(latest.formViews,[a]);
  assert.deepEqual(latest.mediaViews,mediaViews);
  assert.equal((await (await f.call("GET","two")).json()).data.formViews,undefined);
  assert.equal((await (await f.call("GET","one",undefined,"site-second")).json()).data.formViews,undefined);
  const removed = (await (await put([],4)).json()).data;
  assert.equal(removed.formViews,undefined);
  assert.deepEqual(removed.mediaViews,mediaViews);
  assert.equal(removed.theme,"dark");
  assert.deepEqual(removed.recentRoutes,["/admin/forms"]);
});

test("saved page views are scoped to personal site preferences, validate list state and preserve unrelated settings",async t=>{
  const f=await fixture(t);
  const a={name:"Saját piszkozatok",query:"rólam",state:"draft",sort:"title",showPath:true,showUpdated:false};
  const mediaViews=[{name:"Stream",query:"",state:"active",folderId:"",tagId:"",collectionId:""}];
  const put=(pageViews,baseRevision=0,user="one",extra={})=>f.call("PUT",user,{ownerUserId:user,baseRevision,pageViews,...extra});
  assert.equal((await put([a],0,"viewer")).status,403);
  for(const bad of [[{...a,state:"destroyed"}],[{...a,sort:"owner"}],[{...a,showPath:"true"}],[{...a,slug:"hidden"}],[{...a,query:"x".repeat(81)}],[a,{...a,name:"SAJÁT PISZKOZATOK"}],Array(6).fill(a)])assert.equal((await put(bad)).status,400);
  assert.equal((await put([a],0,"one",{mediaViews})).status,400);
  assert.equal((await f.call("PUT","one",{ownerUserId:"one",baseRevision:0,mediaViews})).status,200);
  const saved=await put([a],1);assert.equal(saved.status,200);assert.deepEqual((await saved.json()).data.pageViews,[a]);
  assert.equal((await put([],1)).status,409);
  assert.equal((await put([a],2,"one",{ownerUserId:"two"})).status,409);
  const theme=await f.call("PUT","one",{ownerUserId:"one",baseRevision:2,theme:"dark",experience:"pro",focusModules:["website"]});
  assert.deepEqual((await theme.json()).data.pageViews,[a]);
  const recent=await f.call("POST","one",{ownerUserId:"one",path:"/admin/media"});
  assert.deepEqual((await recent.json()).data.pageViews,[a]);
  assert.equal((await (await f.call("GET","two")).json()).data.pageViews,undefined);
  assert.equal((await (await f.call("GET","one",undefined,"site-second")).json()).data.pageViews,undefined);
  const removed=(await (await put([],4)).json()).data;
  assert.equal(removed.pageViews,undefined);assert.deepEqual(removed.mediaViews,mediaViews);
  assert.equal(removed.theme,"dark");assert.deepEqual(removed.recentRoutes,["/admin/media"]);
});
