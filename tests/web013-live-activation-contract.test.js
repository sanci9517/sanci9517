import {expandPrivateAdminReadyPack,validPrivateAdminReadyPack,PRIVATE_ADMIN_READY_LOGICAL_FLAGS,PRIVATE_ADMIN_READY_PACK_KEY,PRIVATE_ADMIN_READY_PACK_VALUE,PRIVATE_ADMIN_READY_PACK_V2_VALUE,PRIVATE_ADMIN_READY_V2_FLAGS,OBS_ADMIN_READY_FLAGS,PRIVATE_ADMIN_READY_PACK_V3_VALUE,PRIVATE_ADMIN_READY_V3_FLAGS,MANAGED_PROVIDER_READY_FLAGS,PRIVATE_ADMIN_READY_PACK_V4_VALUE,PRIVATE_ADMIN_READY_V4_FLAGS,MANAGED_PROVIDER_RAID_READY_FLAGS,PRIVATE_ADMIN_READY_PACK_V5_VALUE,PRIVATE_ADMIN_READY_V5_FLAGS,OBS_VISUAL_READY_FLAGS} from "../src/core/private-admin-ready-pack.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import {adminOnlyCommunityStageNames,validAdminOnlyCommunityStageProof} from "../scripts/d1/admin-only-community-stage-proof.mjs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("production tenant flags are enabled only for existing server-side guards", () => {
  const raw = JSON.parse(read("../wrangler.jsonc"));
  const config = {...raw,vars:expandPrivateAdminReadyPack(raw.vars)};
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
  const raw = JSON.parse(read("../wrangler.jsonc"));
  const config = {...raw,vars:expandPrivateAdminReadyPack(raw.vars)};
  const manualForStage=JSON.parse(read("../scripts/d1/manual-migrations.json"));
  const stageFlags=["CREATOR_QUOTE_LIBRARY_READY","CREATOR_POINT_DROP_DRAFT_READY","CREATOR_QUIZ_DRAFT_READY","CREATOR_POLL_DRAFT_READY","CREATOR_VISUAL_CHOICE_READY","CREATOR_TTS_DRAFT_READY"];
  const verifiedStageFlags=[];
  for(const [i,name] of adminOnlyCommunityStageNames.entries()){
    if(!manualForStage.some(e=>e.name===name)){assert.equal(config.vars[stageFlags[i]],undefined);continue;}
    const proof=JSON.parse(read("../scripts/d1/admin-only-stage-"+name.slice(0,4)+"-acceptance.json"));assert.ok(validAdminOnlyCommunityStageProof(name,proof));
    if(Object.hasOwn(config.vars,stageFlags[i])){assert.equal(config.vars[stageFlags[i]],"enabled");verifiedStageFlags.push(stageFlags[i]);}
  }
  assert.deepEqual(Object.keys(config.vars).sort(), [...["COMMUNITY_CHAT_INGRESS_READY", "COMMUNITY_GIVEAWAYS_ENABLED", "COMMUNITY_PARTICIPATION_ENABLED", "COMMUNITY_RETENTION_ENABLED", "CREATOR_SIGNUP_LIMIT", "CREATOR_SIGNUP_ORIGIN", "CREATOR_TURNSTILE_KEY", "PLATFORM_OWNER_BINDING", "PLATFORM_OWNER_ORIGIN", "SITE_MEMBERSHIP_ENFORCEMENT", "SITE_SCOPED_SETTINGS_ENABLED", "TWITCH_AUTOMOD_REVIEW_ENABLED", "TWITCH_EVENTSUB_CORRELATION_READY", "TWITCH_EVENTSUB_DELIVERY_READY", "TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY", "TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY", "TWITCH_MANAGED_BOT_COST_HOLD_REVIEW_SCHEMA_READY", "TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE", "TWITCH_MANAGED_BOT_ENABLED", "TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY", "TWITCH_MANAGED_BOT_MAINTENANCE_READY", "TWITCH_MANAGED_BOT_NAMED_COUNTER_COMMAND_MUTATION_READY", "TWITCH_MANAGED_BOT_NAMED_COUNTER_COMMAND_READ_READY", "TWITCH_MANAGED_BOT_NAMED_COUNTER_READY", "TWITCH_MANAGED_BOT_OPERATOR_OAUTH_READY", "TWITCH_MANAGED_BOT_OPERATOR_REDIRECT_URI", "TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL", "TWITCH_MANAGED_BOT_REGISTRATION_READY", "TWITCH_MANAGED_BOT_SCHEMA_READY", "TWITCH_MANAGED_BOT_STREAM_FLOW_READY", "TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY", "TWITCH_MANAGED_BOT_TIMER_ACTIVITY_SCHEMA_READY", "TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY", "TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY", "TWITCH_MANAGED_BOT_USER_ID", "TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY", "TWITCH_PUBLIC_COUNTER_AUTO_REFRESH_READY", "TWITCH_TENANT_MANAGEMENT_CHAT_WRITE_READY", "TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY", "TWITCH_TENANT_MANAGEMENT_INTERACTIONS_WRITE_READY", "TWITCH_TENANT_MANAGEMENT_MEDIA_WRITE_READY", "TWITCH_TENANT_MANAGEMENT_MODERATION_WRITE_READY", "TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY", "TWITCH_TENANT_MANAGEMENT_OAUTH_READY", "TWITCH_TENANT_MANAGEMENT_PINNED_WRITE_READY", "TWITCH_TENANT_MANAGEMENT_POINTS_WRITE_READY", "TWITCH_TENANT_MANAGEMENT_READ_READY", "TWITCH_TENANT_MANAGEMENT_WRITE_READY", "YOUTUBE_STUDIO_READY", "YOUTUBE_STUDIO_WRITE_READY", "YOUTUBE_TENANT_STUDIO_READY", "YOUTUBE_TENANT_STUDIO_WRITE_READY"],...verifiedStageFlags,...OBS_ADMIN_READY_FLAGS,...MANAGED_PROVIDER_READY_FLAGS,...MANAGED_PROVIDER_RAID_READY_FLAGS,...OBS_VISUAL_READY_FLAGS].sort());
  assert.equal(config.vars.CREATOR_SIGNUP_ORIGIN, config.vars.PLATFORM_OWNER_ORIGIN);
  assert.equal(config.vars.CREATOR_SIGNUP_LIMIT, "2");
  // Only the public widget sitekey may appear in client-facing configuration.
  assert.equal(config.vars.CREATOR_TURNSTILE_KEY, "0x4AAAAAAGu-P6rZNxT3JpU1");
  assert.equal(Object.hasOwn(config.vars, "CREATOR_TURNSTILE_SECRET"), false);
  assert.match(config.vars.PLATFORM_OWNER_BINDING,/^[A-Za-z0-9+/]{43}=$/);
  assert.equal(config.vars.PLATFORM_OWNER_ORIGIN,"https://sanci9517-streamer-brand.sandor-bogadi95.workers.dev");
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
  assert.equal(config.vars.TWITCH_EVENTSUB_CORRELATION_READY, "enabled");
  assert.equal(config.vars.TWITCH_MANAGED_BOT_STREAM_FLOW_READY, "enabled");
  assert.equal(config.vars.TWITCH_MANAGED_BOT_NAMED_COUNTER_READY, "enabled");
  assert.equal(config.vars.TWITCH_MANAGED_BOT_NAMED_COUNTER_COMMAND_READ_READY, "enabled");
  assert.equal(config.vars.TWITCH_PUBLIC_COUNTER_AUTO_REFRESH_READY, "enabled");
  for (const file of ["0026_site_memberships.sql", "0027_site_scoped_settings.sql"]) {
    const text = read("../scripts/pending/" + file);
    assert.match(text, /CREATE TABLE site_/);
  }
  const migrationGate = read("../scripts/web013-migration-safety-gate.mjs");
  const manual = JSON.parse(read("../scripts/d1/manual-migrations.json"));
  const latestManualMigration = manual.at(-1)?.name.match(/^(\d{4})_/)?.[1];
  assert.ok(latestManualMigration, "the exact-hash manual migration ledger has a latest numbered migration");
  const authored0143=manual.find(e=>e.name==="0143_editor_component_authored_breakpoint_history.sql");
  if(authored0143){const raw=read("../scripts/d1/authored-breakpoint-history-production-proof.json");assert.match(migrationGate,new RegExp('authoredBreakpointHistoryProductionProofSha256="'+createHash("sha256").update(raw).digest("hex")+'"'));assert.equal(latestManualMigration,"0143");assert.equal(authored0143.sha256,"6739cc94545622984e6aab98131fa20b45c3070b236378ca57362b336d538e58");assert.ok(!JSON.parse(read("../scripts/d1/review-only-candidates.json")).some(e=>e.name===authored0143.name));}else assert.equal(latestManualMigration,"0142");
  const visualName="0142_managed_obs_visual_presets.sql",visualPath="scripts/pending/"+visualName;const visualProof=JSON.parse(read("../scripts/d1/managed-obs-visual-presets-acceptance.json"));assert.equal(visualProof.ledgerAfter,94);assert.equal(visualProof.newRowsAtReadback,0);assert.equal(visualProof.defaultUnchanged,true);assert.equal(visualProof.testReceipt0139Applied,false);assert.deepEqual(visualProof.additionalOAuthScopes,[]);assert.deepEqual(manual.find(e=>e.name===visualName),{name:visualName,path:visualPath,sha256:createHash("sha256").update(read("../"+visualPath)).digest("hex")});assert.equal(visualProof.migrationSha256,manual.find(e=>e.name===visualName).sha256);assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(visualName));
  const raidName="0141_managed_raid_source_and_overlay.sql",raidPath="scripts/pending/"+raidName;const raidProof=JSON.parse(read("../scripts/d1/managed-raid-source-overlay-acceptance.json"));assert.equal(raidProof.objects.length,10);assert.equal(raidProof.ledgerAfter,93);assert.equal(raidProof.existingMatchedAndEnabledGrants,4);assert.deepEqual(raidProof.additionalOAuthScopes,[]);assert.deepEqual(manual.find(e=>e.name===raidName),{name:raidName,path:raidPath,sha256:createHash("sha256").update(read("../"+raidPath)).digest("hex")});assert.equal(raidProof.migrationSha256,manual.find(e=>e.name===raidName).sha256);assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(raidName));
  const sourceProof=JSON.parse(read("../scripts/d1/managed-provider-overlay-alerts-acceptance.json"));
  assert.equal(sourceProof.objects.length,13);assert.equal(sourceProof.ledgerAfter,92);assert.equal(sourceProof.explicitPerSourceAlertConsent,true);
  for(const name of ["0138_twitch_managed_provider_source_attempts.sql","0140_managed_provider_overlay_alerts.sql"]){
    const path="scripts/pending/"+name,sha256=createHash("sha256").update(read("../"+path)).digest("hex");
    assert.deepEqual(manual.find(e=>e.name===name),{name,path,sha256});assert.equal(sourceProof.migrationSha256[name],sha256);
    assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.ok(!JSON.parse(read("../scripts/d1/review-only-candidates.json")).some(e=>e.name===name));
  }
  const mutationName="0083_chatbot_named_counter_command_effects.sql",mutationPath="scripts/pending/"+mutationName;
  assert.deepEqual(manual.find(e=>e.name===mutationName),{name:mutationName,path:mutationPath,sha256:createHash("sha256").update(read("../"+mutationPath)).digest("hex")});
  assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(mutationName));
  assert.ok(!JSON.parse(read("../scripts/d1/review-only-candidates.json")).some(e=>e.name===mutationName));
  assert.equal(config.vars.TWITCH_MANAGED_BOT_NAMED_COUNTER_COMMAND_MUTATION_READY,"enabled");
  const counterName="0082_chatbot_named_integer_counters.sql",counterPath="scripts/pending/"+counterName;
  assert.deepEqual(manual.find(e=>e.name===counterName),{name:counterName,path:counterPath,sha256:createHash("sha256").update(read("../"+counterPath)).digest("hex")});
  assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(counterName));
  assert.ok(!JSON.parse(read("../scripts/d1/review-only-candidates.json")).some(e=>e.name===counterName));
  const streamName="0081_twitch_managed_stream_receipts.sql",streamPath="scripts/pending/"+streamName;
  assert.deepEqual(manual.find(e=>e.name===streamName),{name:streamName,path:streamPath,sha256:createHash("sha256").update(read("../"+streamPath)).digest("hex")});
  assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(streamName));
  assert.ok(!JSON.parse(read("../scripts/d1/review-only-candidates.json")).some(e=>e.name===streamName));
  assert.ok(!manual.some(e=>e.name.startsWith("0080_")));
  assert.equal(config.vars.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY,"enabled");
  assert.equal(config.vars.TWITCH_TENANT_MANAGEMENT_READ_READY,"enabled");
  assert.equal(config.vars.TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY,"enabled");
  assert.equal(config.vars.TWITCH_TENANT_MANAGEMENT_WRITE_READY,"enabled");
  assert.equal(config.vars.TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY,"enabled");
  assert.equal(config.vars.TWITCH_TENANT_MANAGEMENT_INTERACTIONS_WRITE_READY,"enabled");
  assert.equal(config.vars.TWITCH_TENANT_MANAGEMENT_POINTS_WRITE_READY,"enabled");
  assert.equal(config.vars.TWITCH_TENANT_MANAGEMENT_MODERATION_WRITE_READY,"enabled");
  assert.equal(config.vars.TWITCH_TENANT_MANAGEMENT_CHAT_WRITE_READY,"enabled");
  assert.equal(config.vars.TWITCH_TENANT_MANAGEMENT_PINNED_WRITE_READY,"enabled");
  assert.equal(config.vars.TWITCH_TENANT_MANAGEMENT_MEDIA_WRITE_READY,"enabled");
  assert.equal(config.vars.TWITCH_TENANT_MANAGEMENT_OAUTH_READY,"enabled");
  assert.equal(config.vars.TWITCH_MANAGED_BOT_TENANT_OAUTH_REDIRECTS,undefined,"no secondary provider callback registered");
  assert.equal(config.vars.SITE_TENANT_ADMIN_ENABLED,undefined,"secondary tenants are not provisioned or enabled by the release");
  assert.equal(config.vars.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY,"enabled");
  assert.equal(config.vars.TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY,"enabled");
  const viewerName="0070_twitch_managed_viewer_rewards.sql",viewerPath="scripts/pending/"+viewerName;
  assert.deepEqual(manual.find(e=>e.name===viewerName),{name:viewerName,path:viewerPath,sha256:createHash("sha256").update(read("../"+viewerPath)).digest("hex")});
  assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(viewerName));
  const historyName="0073_editor_component_revision_history.sql",historyPath="scripts/pending/"+historyName;
  assert.deepEqual(manual.find(e=>e.name===historyName),{name:historyName,path:historyPath,sha256:createHash("sha256").update(read("../"+historyPath)).digest("hex")});
  assert.ok(!JSON.parse(read("../scripts/d1/review-only-candidates.json")).some(e=>e.name===historyName));
  assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(historyName));
  const preferencesName="0075_admin_ui_preferences.sql",preferencesPath="scripts/pending/"+preferencesName;
  assert.deepEqual(manual.find(e=>e.name===preferencesName),{name:preferencesName,path:preferencesPath,sha256:createHash("sha256").update(read("../"+preferencesPath)).digest("hex")});
  assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(preferencesName));
  const mediaRightsName="0076_media_rights_metadata.sql",mediaRightsPath="scripts/pending/"+mediaRightsName;
  assert.deepEqual(manual.find(e=>e.name===mediaRightsName),{name:mediaRightsName,path:mediaRightsPath,sha256:createHash("sha256").update(read("../"+mediaRightsPath)).digest("hex")});
  assert.ok(!JSON.parse(read("../scripts/d1/review-only-candidates.json")).some(e=>e.name===mediaRightsName));
  assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(mediaRightsName));
  const lifecycleName="0077_media_rights_lifecycle.sql",lifecyclePath="scripts/pending/"+lifecycleName;
  const lifecycleEntry={name:lifecycleName,path:lifecyclePath,sha256:createHash("sha256").update(read("../"+lifecyclePath)).digest("hex")};
  assert.deepEqual(manual.find(e=>e.name===lifecycleName),lifecycleEntry);
  assert.ok(!JSON.parse(read("../scripts/d1/review-only-candidates.json")).some(e=>e.name===lifecycleName));
  assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(lifecycleName));
  const captionName="0078_media_asset_caption.sql",captionPath="scripts/pending/"+captionName;
  const captionEntry={name:captionName,path:captionPath,sha256:createHash("sha256").update(read("../"+captionPath)).digest("hex")};
  assert.deepEqual(manual.find(e=>e.name===captionName),captionEntry);
  assert.ok(!JSON.parse(read("../scripts/d1/review-only-candidates.json")).some(e=>e.name===captionName));
  assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(captionName));
  const fontFaceName="0079_media_font_face_descriptors.sql",fontFacePath="scripts/pending/"+fontFaceName;
  const fontFaceEntry={name:fontFaceName,path:fontFacePath,sha256:createHash("sha256").update(read("../"+fontFacePath)).digest("hex")};
  assert.deepEqual(manual.find(e=>e.name===fontFaceName),fontFaceEntry);
  assert.equal(JSON.parse(read("../scripts/d1/review-only-candidates.json")).some(e=>e.name===fontFaceName),false);
  assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(fontFaceName));

  const costName="0071_twitch_managed_cost_command_escrow.sql",costPath="scripts/pending/"+costName;
  assert.deepEqual(manual.find(e=>e.name===costName),{name:costName,path:costPath,sha256:createHash("sha256").update(read("../"+costPath)).digest("hex")});
  assert.ok(!JSON.parse(read("../scripts/d1/review-only-candidates.json")).some(e=>e.name===costName));
  assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(costName));
  const reviewName="0072_twitch_managed_cost_hold_review.sql",reviewPath="scripts/pending/"+reviewName;
  assert.deepEqual(manual.find(e=>e.name===reviewName),{name:reviewName,path:reviewPath,sha256:createHash("sha256").update(read("../"+reviewPath)).digest("hex")});
  assert.ok(!JSON.parse(read("../scripts/d1/review-only-candidates.json")).some(e=>e.name===reviewName));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(reviewName));
  assert.equal(config.vars.TWITCH_MANAGED_BOT_COST_HOLD_REVIEW_SCHEMA_READY,"enabled");
  assert.equal(config.vars.TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY,"enabled");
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
  assert.deepEqual(manual.find(e=>e.name===globalBudgetName),{name:globalBudgetName,path:globalBudgetPath,sha256:createHash("sha256").update(read("../"+globalBudgetPath)).digest("hex")});
  const repairName="0069_twitch_managed_operator_same_epoch_refresh.sql",repairPath="scripts/pending/"+repairName;
  assert.deepEqual(manual.find(e=>e.name===repairName),{name:repairName,path:repairPath,sha256:createHash("sha256").update(read("../"+repairPath)).digest("hex")});
  assert.equal(readdirSync(new URL("../migrations/", import.meta.url)).includes(repairName),false);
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

test("private admin pack is exact, finite, conflict-safe and preserves other binding identities",()=>{
  const raw=JSON.parse(read("../wrangler.jsonc")).vars;
  assert.equal(raw[PRIVATE_ADMIN_READY_PACK_KEY],PRIVATE_ADMIN_READY_PACK_V5_VALUE);
  assert.ok(validPrivateAdminReadyPack(raw));
  assert.equal(Object.keys(raw).length, Object.keys(expandPrivateAdminReadyPack(raw)).length-13);
  assert.equal(Object.keys(raw).length,52);
  for(const key of PRIVATE_ADMIN_READY_V5_FLAGS) assert.ok(!Object.hasOwn(raw,key));
  const db={}, legacy={DB:db,TWITCH_MANAGED_BOT_NAMED_COUNTER_READY:"enabled"};
  assert.equal(expandPrivateAdminReadyPack(legacy),legacy);
  const env={DB:db,OTHER:"enabled",[PRIVATE_ADMIN_READY_PACK_KEY]:PRIVATE_ADMIN_READY_PACK_VALUE};
  const expanded=expandPrivateAdminReadyPack(env);
  assert.equal(expanded.DB,db);
  assert.equal(expanded.OTHER,"enabled");
  assert.deepEqual(Object.keys(expanded).sort(),["DB","OTHER",...PRIVATE_ADMIN_READY_LOGICAL_FLAGS].sort());
  for(const key of PRIVATE_ADMIN_READY_LOGICAL_FLAGS) assert.equal(expanded[key],"enabled");
  assert.equal(Object.keys(env).length,3);
  for(const key of OBS_ADMIN_READY_FLAGS)assert.equal(expanded[key],undefined);
  const v2={...env,[PRIVATE_ADMIN_READY_PACK_KEY]:PRIVATE_ADMIN_READY_PACK_V2_VALUE},expanded2=expandPrivateAdminReadyPack(v2);
  assert.deepEqual(Object.keys(expanded2).sort(),["DB","OTHER",...PRIVATE_ADMIN_READY_V2_FLAGS].sort());assert.equal(expanded2.DB,db);
  for(const key of PRIVATE_ADMIN_READY_V2_FLAGS)assert.equal(expanded2[key],"enabled");
  for(const key of OBS_ADMIN_READY_FLAGS)assert.equal(validPrivateAdminReadyPack({...env,[key]:"enabled"}),false);
  assert.deepEqual(expandPrivateAdminReadyPack({...v2,TWITCH_MANAGED_BOT_OVERLAY_SETTINGS_READY:"enabled"}),{DB:db,OTHER:"enabled"});
  assert.equal(expanded2.TWITCH_MANAGED_BOT_OVERLAY_TEST_RECEIPT_READY,undefined);
  for(const key of MANAGED_PROVIDER_READY_FLAGS){assert.equal(expanded2[key],undefined);assert.equal(expanded[key],undefined);}
  const v3={...env,[PRIVATE_ADMIN_READY_PACK_KEY]:PRIVATE_ADMIN_READY_PACK_V3_VALUE},expanded3=expandPrivateAdminReadyPack(v3);
  assert.deepEqual(Object.keys(expanded3).sort(),["DB","OTHER",...PRIVATE_ADMIN_READY_V3_FLAGS].sort());assert.equal(expanded3.DB,db);
  for(const key of PRIVATE_ADMIN_READY_V3_FLAGS){assert.equal(expanded3[key],"enabled");assert.equal(validPrivateAdminReadyPack({...v3,[key]:"enabled"}),false);assert.deepEqual(expandPrivateAdminReadyPack({...v3,[key]:"enabled"}),{DB:db,OTHER:"enabled"});}
  for(const key of ["TWITCH_MANAGED_BOT_OVERLAY_TEST_RECEIPT_READY","CREATOR_SUBATHON_CLOCK_READY","CREATOR_SUBATHON_EVENT_READY"])assert.equal(expanded3[key],undefined);
  assert.deepEqual(MANAGED_PROVIDER_READY_FLAGS,["TWITCH_MANAGED_PROVIDER_SOURCE_READY","TWITCH_MANAGED_PROVIDER_OVERLAY_READY"]);
  assert.deepEqual(PRIVATE_ADMIN_READY_V3_FLAGS,[...PRIVATE_ADMIN_READY_V2_FLAGS,...MANAGED_PROVIDER_READY_FLAGS]);
  assert.equal(expanded3.TWITCH_MANAGED_PROVIDER_RAID_READY,undefined);
  const v4={...env,[PRIVATE_ADMIN_READY_PACK_KEY]:PRIVATE_ADMIN_READY_PACK_V4_VALUE},expanded4=expandPrivateAdminReadyPack(v4);
  assert.deepEqual(Object.keys(expanded4).sort(),["DB","OTHER",...PRIVATE_ADMIN_READY_V4_FLAGS].sort());assert.equal(expanded4.DB,db);
  assert.deepEqual(MANAGED_PROVIDER_RAID_READY_FLAGS,["TWITCH_MANAGED_PROVIDER_RAID_READY"]);
  assert.deepEqual(PRIVATE_ADMIN_READY_V4_FLAGS,[...PRIVATE_ADMIN_READY_V3_FLAGS,...MANAGED_PROVIDER_RAID_READY_FLAGS]);
  for(const key of PRIVATE_ADMIN_READY_V4_FLAGS){assert.equal(expanded4[key],"enabled");assert.equal(validPrivateAdminReadyPack({...v4,[key]:"enabled"}),false);assert.deepEqual(expandPrivateAdminReadyPack({...v4,[key]:"enabled"}),{DB:db,OTHER:"enabled"});}
  assert.equal(expanded4.CREATOR_SUBATHON_EVENT_READY,undefined);
  assert.equal(expanded4.TWITCH_MANAGED_BOT_OVERLAY_VISUAL_READY,undefined);
  const v5={...env,[PRIVATE_ADMIN_READY_PACK_KEY]:PRIVATE_ADMIN_READY_PACK_V5_VALUE},expanded5=expandPrivateAdminReadyPack(v5);
  assert.deepEqual(Object.keys(expanded5).sort(),["DB","OTHER",...PRIVATE_ADMIN_READY_V5_FLAGS].sort());assert.equal(expanded5.DB,db);
  assert.deepEqual(OBS_VISUAL_READY_FLAGS,["TWITCH_MANAGED_BOT_OVERLAY_VISUAL_READY"]);
  assert.deepEqual(PRIVATE_ADMIN_READY_V5_FLAGS,[...PRIVATE_ADMIN_READY_V4_FLAGS,...OBS_VISUAL_READY_FLAGS]);
  for(const key of PRIVATE_ADMIN_READY_V5_FLAGS){assert.equal(expanded5[key],"enabled");assert.equal(validPrivateAdminReadyPack({...v5,[key]:"enabled"}),false);assert.deepEqual(expandPrivateAdminReadyPack({...v5,[key]:"enabled"}),{DB:db,OTHER:"enabled"});}
  assert.equal(expanded5.TWITCH_MANAGED_BOT_OVERLAY_TEST_RECEIPT_READY,undefined);
  const proof=JSON.parse(read("../scripts/d1/managed-obs-three-admin-acceptance.json"));
  assert.equal(createHash("sha256").update(read("../scripts/d1/managed-obs-three-admin-acceptance.json")).digest("hex"),"08e6fd9cbe48dabf19760aa34092512dacf690f2184eaf8ef7b63a62141287dc");
  assert.deepEqual(proof.activatedCapabilities,OBS_ADMIN_READY_FLAGS);assert.equal(proof.rowsWritten,0);assert.equal(proof.schemaTriggers,0);assert.equal(proof.readOnlyMetadata.receipt_objects,0);assert.equal(Object.keys(proof.schemaSha256).length,4);
  for(const bad of [{...env,[PRIVATE_ADMIN_READY_PACK_KEY]:"v2:unknown"},{...env,[PRIVATE_ADMIN_READY_PACK_KEY]:PRIVATE_ADMIN_READY_PACK_VALUE+",tts-speech"},{...env,TWITCH_MANAGED_BOT_NAMED_COUNTER_READY:"enabled"}]){
    assert.equal(validPrivateAdminReadyPack(bad),false);
    assert.deepEqual(expandPrivateAdminReadyPack(bad),{DB:db,OTHER:"enabled"});
  }
  const index=read("../src/index.ts");
  assert.match(index,/async fetch[^\n]*\n    env = expandPrivateAdminReadyPack\(env\);/);
  assert.match(index,/async scheduled[^\n]*\n    env = expandPrivateAdminReadyPack\(env\);/);
});
