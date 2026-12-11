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
      ...(method === "PUT" ? { Origin: originHeader, "Sec-Fetch-Site": fetchSite } : {}),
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
    version: 1, theme: "light", experience: "beginner", focusModules: ["website", "live", "integrations"], revision: 0,
    ownerUserId: "one", updatedAt: null
  });

  const saved = await f.call("PUT", "one", {
    ownerUserId: "one", baseRevision: 0, theme: "dark", experience: "pro", focusModules: ["integrations", "media", "integrations"]
  });
  assert.equal(saved.status, 200, JSON.stringify(await saved.clone().json()));
  assert.deepEqual((await saved.json()).data.focusModules, ["integrations", "media"]);
  assert.equal((await (await f.call("GET", "one")).json()).data.theme, "dark");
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

  const other = await f.call("PUT", "two", { ownerUserId: "two", baseRevision: 0, theme: "light", experience: "advanced", focusModules: ["chatbot"] });
  assert.equal(other.status, 200);
  assert.deepEqual((await (await f.call("GET", "two")).json()).data.focusModules, ["chatbot"]);
  assert.equal((await (await f.call("GET", "one")).json()).data.experience, "advanced",
    "another account cannot overwrite or read this user's home layout");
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
  await f.call("PUT", "one", { ownerUserId: "one", baseRevision: 0, experience: "advanced", focusModules: ["brand"] });
  const stale = await f.call("PUT", "one", { ownerUserId: "one", baseRevision: 0, experience: "pro", focusModules: ["forms"] });
  assert.equal(stale.status, 409);
  assert.deepEqual((await stale.json()).data.focusModules, ["brand"]);
  assert.equal(f.db.prepare("SELECT COUNT(*) AS count FROM admin_ui_preferences").get().count, 1);
});
