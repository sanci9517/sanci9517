import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("production tenant flags are enabled only for existing server-side guards", () => {
  const config = JSON.parse(read("../wrangler.jsonc"));
  assert.equal(config.vars?.SITE_MEMBERSHIP_ENFORCEMENT, "enabled");
  assert.equal(config.vars?.SITE_SCOPED_SETTINGS_ENABLED, "enabled");
  assert.equal(config.d1_databases?.[0]?.database_name, "sanci9517-db");

  const worker = read("../src/index.ts");
  const gate = read("../src/core/auth/admin-tenant-gate.ts");
  const settings = read("../src/routes/admin/settings.ts");
  const publicSettings = read("../src/routes/public/site-settings.ts");
  assert.match(worker, /enforceAdminTenantGate\(request, env, siteId, pathname\)/);
  assert.match(gate, /requireSiteGrant\(request, env, siteId, required\)/);
  assert.match(settings, /SITE_SCOPED_SETTINGS_ENABLED === "enabled"/);
  assert.match(publicSettings, /SITE_SCOPED_SETTINGS_ENABLED === "enabled"/);
  assert.match(gate, /if \(env\.SITE_MEMBERSHIP_ENFORCEMENT !== "enabled"\) return null/);
});

test("manual schema migrations stay out of the auto-applied folder and secrets do not enter config", () => {
  const config = JSON.parse(read("../wrangler.jsonc"));
  assert.deepEqual(Object.keys(config.vars).sort(), ["COMMUNITY_CHAT_INGRESS_READY", "COMMUNITY_GIVEAWAYS_ENABLED", "COMMUNITY_PARTICIPATION_ENABLED", "COMMUNITY_RETENTION_ENABLED", "SITE_MEMBERSHIP_ENFORCEMENT", "SITE_SCOPED_SETTINGS_ENABLED", "TWITCH_AUTOMOD_REVIEW_ENABLED", "TWITCH_EVENTSUB_DELIVERY_READY", "TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY", "TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE", "TWITCH_MANAGED_BOT_ENABLED", "TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY", "TWITCH_MANAGED_BOT_MAINTENANCE_READY", "TWITCH_MANAGED_BOT_OPERATOR_OAUTH_READY", "TWITCH_MANAGED_BOT_OPERATOR_REDIRECT_URI", "TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL", "TWITCH_MANAGED_BOT_REGISTRATION_READY", "TWITCH_MANAGED_BOT_SCHEMA_READY", "TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY", "TWITCH_MANAGED_BOT_TIMER_ACTIVITY_SCHEMA_READY", "TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY", "TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY", "TWITCH_MANAGED_BOT_USER_ID", "TWITCH_TENANT_MANAGEMENT_INTERACTIONS_WRITE_READY", "TWITCH_TENANT_MANAGEMENT_MODERATION_WRITE_READY", "TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY", "TWITCH_TENANT_MANAGEMENT_OAUTH_READY", "TWITCH_TENANT_MANAGEMENT_POINTS_WRITE_READY", "TWITCH_TENANT_MANAGEMENT_READ_READY", "TWITCH_TENANT_MANAGEMENT_WRITE_READY"]);
  assert.equal(config.vars.TWITCH_MANAGED_BOT_USER_ID, "1617359715");
  assert.equal(config.vars.TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE, "d1");
  assert.equal(config.vars.TWITCH_MANAGED_BOT_OPERATOR_REDIRECT_URI, "https://sanci9517-streamer-brand.sandor-bogadi95.workers.dev/api/integrations/twitch/managed-bot/operator/callback");
  assert.equal(config.vars.TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL, "https://sanci9517-streamer-brand.sandor-bogadi95.workers.dev/api/integrations/twitch/chatbot/webhook");
  assert.equal(config.vars.TWITCH_MANAGED_BOT_SCHEMA_READY, "enabled");
  assert.equal(config.vars.TWITCH_MANAGED_BOT_MAINTENANCE_READY, "enabled");
  assert.equal(config.vars.TWITCH_MANAGED_BOT_OPERATOR_OAUTH_READY, "enabled");
  assert.equal(config.vars.TWITCH_MANAGED_BOT_ENABLED, "enabled");
  assert.equal(config.vars.TWITCH_MANAGED_BOT_REGISTRATION_READY, "enabled");
  assert.equal(config.vars.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY, "enabled");
  for (const flag of [ "TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY", "TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY", "TWITCH_MANAGED_BOT_TIMER_ACTIVITY_SCHEMA_READY"]) assert.equal(config.vars[flag], "enabled", `timer capability release must enable ${flag}`);
  assert.equal(config.vars.TWITCH_EVENTSUB_DELIVERY_READY, "enabled");
  for (const file of ["0026_site_memberships.sql", "0027_site_scoped_settings.sql"]) {
    const text = read("../scripts/pending/" + file);
    assert.match(text, /CREATE TABLE site_/);
  }
  const migrationGate = read("../scripts/web013-migration-safety-gate.mjs");
  const manual = JSON.parse(read("../scripts/d1/manual-migrations.json"));
  const latestManualMigration = manual.at(-1)?.name.match(/^(\d{4})_/)?.[1];
  assert.ok(latestManualMigration, "the exact-hash manual migration ledger has a latest numbered migration");
  assert.equal(latestManualMigration, "0068");
  assert.equal(config.vars.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY,"enabled");
  assert.equal(config.vars.TWITCH_TENANT_MANAGEMENT_READ_READY,"enabled");
  assert.equal(config.vars.TWITCH_TENANT_MANAGEMENT_WRITE_READY,"enabled");
  assert.equal(config.vars.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY,"enabled");
  assert.equal(config.vars.TWITCH_TENANT_MANAGEMENT_INTERACTIONS_WRITE_READY,"enabled");
  assert.equal(config.vars.TWITCH_TENANT_MANAGEMENT_POINTS_WRITE_READY,"enabled");
  assert.equal(config.vars.TWITCH_TENANT_MANAGEMENT_MODERATION_WRITE_READY,"enabled");
  assert.equal(config.vars.TWITCH_TENANT_MANAGEMENT_OAUTH_READY,"enabled");
  assert.equal(config.vars.TWITCH_MANAGED_BOT_TENANT_OAUTH_REDIRECTS,undefined,"no secondary provider callback registered");
  assert.equal(config.vars.SITE_TENANT_ADMIN_ENABLED,undefined,"secondary tenants are not provisioned or enabled by the release");
  assert.equal(config.vars.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY,"enabled");
  const recoverName = "0061_twitch_managed_registration_paired_recovery.sql";
  const recoverPath = "scripts/pending/" + recoverName;
  assert.deepEqual(manual.find(e=>e.name===recoverName), { name: recoverName, path: recoverPath, sha256: createHash("sha256").update(read("../" + recoverPath)).digest("hex") });
  assert.equal(readdirSync(new URL("../migrations/", import.meta.url)).includes(recoverName), false);
  const activityName = "0064_twitch_managed_chatbot_timer_activity_v2.sql";
  const activityPath = "scripts/pending/"+activityName;
  assert.deepEqual(manual.find(e=>e.name===activityName), {name:activityName,path:activityPath,sha256:createHash("sha256").update(read("../"+activityPath)).digest("hex")});
  const loyaltyName="0065_twitch_managed_chatbot_loyalty.sql",loyaltyPath="scripts/pending/"+loyaltyName;
  assert.deepEqual(manual.find(e=>e.name===loyaltyName),{name:loyaltyName,path:loyaltyPath,sha256:createHash("sha256").update(read("../"+loyaltyPath)).digest("hex")});
  const templatesName="0066_editor_site_template_library.sql",templatesPath="scripts/pending/"+templatesName;
  assert.deepEqual(manual.find(e=>e.name===templatesName),{name:templatesName,path:templatesPath,sha256:createHash("sha256").update(read("../"+templatesPath)).digest("hex")});
  const reconnectName="0067_twitch_managed_registration_reconnect_recovery.sql",reconnectPath="scripts/pending/"+reconnectName;
  assert.deepEqual(manual.find(e=>e.name===reconnectName),{name:reconnectName,path:reconnectPath,sha256:createHash("sha256").update(read("../"+reconnectPath)).digest("hex")});
  const globalBudgetName="0068_twitch_managed_global_send_budget.sql",globalBudgetPath="scripts/pending/"+globalBudgetName;
  assert.deepEqual(manual.at(-1),{name:globalBudgetName,path:globalBudgetPath,sha256:createHash("sha256").update(read("../"+globalBudgetPath)).digest("hex")});
  assert.equal(readdirSync(new URL("../migrations/", import.meta.url)).includes(globalBudgetName),false);
  assert.equal(readdirSync(new URL("../migrations/", import.meta.url)).includes(reconnectName),false);
  assert.equal(readdirSync(new URL("../migrations/", import.meta.url)).includes(loyaltyName),false);
  assert.equal(readdirSync(new URL("../migrations/", import.meta.url)).includes(activityName), false);
  assert.equal(JSON.parse(read("../scripts/d1/review-only-candidates.json")).some(entry=>entry.name===recoverName), false);
  assert.match(migrationGate, /Production received manual migrations 0025-0036 and 0042 through reviewed, hash-pinned releases/);
  const uploadName = "0033_forms_submission_uploads.sql";
  const uploadPath = "scripts/pending/0033_forms_submission_uploads.sql";
  const uploadSql = read("../" + uploadPath);
  assert.equal(JSON.parse(read("../scripts/d1/review-only-candidates.json")).some(entry=>entry.name===uploadName), false, "0033 is applied, not review-only");
  assert.ok(manual.some(entry => entry.name === "0032_forms_service.sql"));
  assert.deepEqual(manual.find(entry=>entry.name===uploadName), { name: uploadName, path: uploadPath, sha256: createHash("sha256").update(uploadSql).digest("hex") });
  assert.equal(readdirSync(new URL("../migrations/", import.meta.url)).includes(uploadName), false);
});
