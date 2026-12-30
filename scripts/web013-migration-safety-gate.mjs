/**
 * WEB-013 migration safety gate.
 *
 * Production received manual migrations 0025-0036 and 0042 through reviewed, hash-pinned releases.
 * EventSub migration 0042 remains additive, manual-only, and excluded from Wrangler auto-apply.
 * Applied manual migrations stay outside automatic migrations. The 0033 Forms upload
 * migration is recorded in the manual ledger after its verified production D1 apply.
 * The 0025 SQL is a one-shot table rebuild. No part of this manual chain
 * may be copied into automatic migrations unchanged.
 *
 * This script is read-only: it inspects repository files, not D1.
 */
import {expandPrivateAdminReadyPack,validPrivateAdminReadyPack} from "../src/core/private-admin-ready-pack.mjs";
import { createHash } from "node:crypto";
import { validProductionHistoryProof } from "./d1/authored-breakpoint-history-release-proof.mjs";
import { validAdminOnlyCommunityStageProof } from "./d1/admin-only-community-stage-proof.mjs";
import { validPublicCounterAutoStageProof } from "./d1/public-counter-auto-stage-proof.mjs";
import { validNamedCounterCommandReadStageProof } from "./d1/named-counter-command-read-stage-proof.mjs";
import { validNamedCounterMutationStageProof } from "./d1/named-counter-command-mutation-stage-proof.mjs";
import { validNamedCounterStageProof } from "./d1/named-counter-stage-proof.mjs";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, dirname } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const packageJson = JSON.parse(readFileSync(resolve(root,"package.json"),"utf8"));
const safeDeploy = packageJson.scripts?.["deploy:safe"]?.trim() ?? "";
if (!/^npm run test:web013:migration-gate\s*&&\s*wrangler deploy(?:\s|$)/.test(safeDeploy) || /db:migrations:apply|migrations\s+apply/.test(safeDeploy)) {
  console.error("BLOCK: deploy:safe must run the repository migration safety gate before Wrangler deploy and must never apply D1 migrations.");
  process.exit(1);
}
const migrations = readdirSync(resolve(root, "migrations")).filter((name) => name.endsWith(".sql"));
const pending = readFileSync(resolve(root, "scripts/pending/0025_site_domains_and_site_slug.sql"), "utf8");
const memberships = readFileSync(resolve(root, "scripts/pending/0026_site_memberships.sql"), "utf8");
const settings = readFileSync(resolve(root, "scripts/pending/0027_site_scoped_settings.sql"), "utf8");
const mediaArchive = readFileSync(resolve(root,"scripts/pending/0028_media_archive.sql"),"utf8");
const mediaArchiveUnicode = readFileSync(resolve(root,"tests/fixtures/0029_media_archive_unicode_additive.sql"),"utf8");
const mediaOrganization = readFileSync(resolve(root,"scripts/pending/0030_media_library_organization.sql"),"utf8");
const mediaArchiveMalformed = readFileSync(resolve(root,"tests/fixtures/0031_media_archive_malformed_json_guard.sql"),"utf8");
const formsCandidate = readFileSync(resolve(root,"scripts/pending/0032_forms_service.sql"),"utf8");
const formsUploadsCandidate = readFileSync(resolve(root,"scripts/pending/0033_forms_submission_uploads.sql"),"utf8");
const socialProviderCandidate = readFileSync(resolve(root,"scripts/pending/0035_social_provider_integrations.sql"),"utf8");
const twitchSiteCandidate = readFileSync(resolve(root,"scripts/pending/0036_site_twitch_connections.sql"),"utf8");
const manualManifest = JSON.parse(readFileSync(resolve(root, "scripts/d1/manual-migrations.json"), "utf8"));
const candidateManifest = JSON.parse(readFileSync(resolve(root,"scripts/d1/review-only-candidates.json"),"utf8"));
const expectedNames = ["0025_site_domains_and_site_slug.sql", "0026_site_memberships.sql", "0027_site_scoped_settings.sql", "0028_media_archive.sql", "0029_media_archive_unicode_additive.sql", "0030_media_library_organization.sql", "0031_media_archive_malformed_json_guard.sql", "0032_forms_service.sql", "0033_forms_submission_uploads.sql"];
const expectedPaths = new Map(expectedNames.map((name,index)=>[name,index===4||index===6?"tests/fixtures/"+name:"scripts/pending/"+name]));
const componentRegistryName="0034_editor_components_site_registry.sql";
const componentRegistryPath=`scripts/pending/${componentRegistryName}`;
const componentRegistrySha256="e773e8594bc8f7e7556d7623f3e89d8cffd909d93fc40b2b01ebc91549ca57ad";
const componentRegistryEntry={name:componentRegistryName,path:componentRegistryPath,sha256:componentRegistrySha256};
const socialProviderName="0035_social_provider_integrations.sql";
const socialProviderPath=`scripts/pending/${socialProviderName}`;
const socialProviderSha256="cfb85ac59a9250835772958ab4c6092290340202200a230e49f36c0d32f4f9bb";
const socialProviderEntry={name:socialProviderName,path:socialProviderPath,sha256:socialProviderSha256};
const twitchSiteName="0036_site_twitch_connections.sql";
const twitchSitePath=`scripts/pending/${twitchSiteName}`;
const twitchSiteSha256="27da07eaa7850575b466d928ca1ab90328e2cb33d441128f71a1f366981be011";
const twitchSiteEntry={name:twitchSiteName,path:twitchSitePath,sha256:twitchSiteSha256};
const eventsubName="0042_twitch_eventsub_delivery_log.sql";
const eventsubPath=`scripts/pending/${eventsubName}`;
const eventsubSha256="d4695e09a366aa7b955fb608a16c984eddf7d0059743696fd87b9c502aee6578";
const eventsubEntry={name:eventsubName,path:eventsubPath,sha256:eventsubSha256};
// Production D1 0034-0036 and 0042 were activated only after their independent,
// guarded additive sequences and SELECT-only postflights.
expectedNames.push(componentRegistryName);expectedPaths.set(componentRegistryName,componentRegistryPath);
expectedNames.push(socialProviderName);expectedPaths.set(socialProviderName,socialProviderPath);
expectedNames.push(twitchSiteName);expectedPaths.set(twitchSiteName,twitchSitePath);
expectedNames.push("0041_community_participation.sql");expectedPaths.set("0041_community_participation.sql","scripts/pending/0041_community_participation.sql");
expectedNames.push(eventsubName);expectedPaths.set(eventsubName,eventsubPath);
expectedNames.push("0043_chatbot_foundation.sql");expectedPaths.set("0043_chatbot_foundation.sql","scripts/pending/0043_chatbot_foundation.sql");
expectedNames.push("0044_chatbot_automation.sql");expectedPaths.set("0044_chatbot_automation.sql","scripts/pending/0044_chatbot_automation.sql");
expectedNames.push("0045_chatbot_rewards.sql");expectedPaths.set("0045_chatbot_rewards.sql","scripts/pending/0045_chatbot_rewards.sql");
expectedNames.push("0046_chatbot_provider_events.sql");expectedPaths.set("0046_chatbot_provider_events.sql","scripts/pending/0046_chatbot_provider_events.sql");
expectedNames.push("0047_community_chatbot.sql");expectedPaths.set("0047_community_chatbot.sql","scripts/pending/0047_community_chatbot.sql");
expectedNames.push("0049_chatbot_overlay_alerts.sql");expectedPaths.set("0049_chatbot_overlay_alerts.sql","scripts/pending/0049_chatbot_overlay_alerts.sql");
expectedNames.push("0050_chatbot_chat_inbox.sql");expectedPaths.set("0050_chatbot_chat_inbox.sql","scripts/pending/0050_chatbot_chat_inbox.sql");
expectedNames.push("0051_chatbot_provider_redemptions.sql");expectedPaths.set("0051_chatbot_provider_redemptions.sql","scripts/pending/0051_chatbot_provider_redemptions.sql");
expectedNames.push("0052_twitch_automod_review.sql");expectedPaths.set("0052_twitch_automod_review.sql","scripts/pending/0052_twitch_automod_review.sql");
expectedNames.push("0053_chatbot_provider_aggregates.sql");expectedPaths.set("0053_chatbot_provider_aggregates.sql","scripts/pending/0053_chatbot_provider_aggregates.sql");
// 0054-0059 managed bot schema was installed manually on 2026-12-06,
// under explicit owner activation preparation, with exact hash and postflight.
// It is NOT a runtime activation. Pin the full filenames, not just numbers.
const appliedManagedMigrations = [
  {
    "name": "0054_twitch_managed_bot_registration.sql",
    "path": "scripts/pending/0054_twitch_managed_bot_registration.sql",
    "sha256": "a32b750797b5a0ada591926fadde5352840ef88fc72010d9e54149cc154f1017"
  },
  {
    "name": "0055_twitch_managed_bot_operator_grant.sql",
    "path": "scripts/pending/0055_twitch_managed_bot_operator_grant.sql",
    "sha256": "ff5e362b1acdeb65f24e0b8f021106b770f82a29414eb3cb320226593849b953"
  },
  {
    "name": "0056_twitch_managed_bot_operator_oauth.sql",
    "path": "scripts/pending/0056_twitch_managed_bot_operator_oauth.sql",
    "sha256": "17f2057dab388dd888cf5ac368c5e11dbbb7ce8748a137e83b6623c725119927"
  },
  {
    "name": "0057_twitch_managed_bot_registration_correlation.sql",
    "path": "scripts/pending/0057_twitch_managed_bot_registration_correlation.sql",
    "sha256": "f0f62c2b8f71f26aab5df6a0bc19fd0f651b77ab7ce80ab6271110331046e622"
  },
  {
    "name": "0058_twitch_managed_chatbot_commands.sql",
    "path": "scripts/pending/0058_twitch_managed_chatbot_commands.sql",
    "sha256": "19796f1c2a0c7dbacabee4fcc816b4ce4708a80297be64cd1f2b1f3011c1a835"
  },
  {
    "name": "0059_twitch_managed_chatbot_timers.sql",
    "path": "scripts/pending/0059_twitch_managed_chatbot_timers.sql",
    "sha256": "80125e2274a8d110dfce9ec3d104e1a90dcfed663ebd5898a2ad86dc4e0695bc"
  },
  {
    "name": "0060_twitch_managed_registration_recovery.sql",
    "path": "scripts/pending/0060_twitch_managed_registration_recovery.sql",
    "sha256": "9091909699f6f7b6ba6eea1063580c5bc2495f5507b5b8217129baf8387b29fc"
  },
  {
    "name": "0061_twitch_managed_registration_paired_recovery.sql",
    "path": "scripts/pending/0061_twitch_managed_registration_paired_recovery.sql",
    "sha256": "01486d97ed481ed6e6dca1bbc3b539585caa3047a534a540115160ea22c7d0e8"
  }
];
for(const entry of appliedManagedMigrations){
 expectedNames.push(entry.name);expectedPaths.set(entry.name,entry.path);
 if(JSON.stringify(manualManifest.find(e=>e.name===entry.name))!==JSON.stringify(entry)||
    createHash("sha256").update(readFileSync(resolve(root,entry.path))).digest("hex")!==entry.sha256||
    migrations.includes(entry.name)||candidateManifest.some(c=>c.name===entry.name)){
  throw new Error("Managed bot applied manual migration path/hash or release isolation mismatch");
 }
}
// 0064 is additive and manually verified before enabling its Worker gate.
const timerActivityMigration = {
  "name": "0064_twitch_managed_chatbot_timer_activity_v2.sql",
  "path": "scripts/pending/0064_twitch_managed_chatbot_timer_activity_v2.sql",
  "sha256": "3c96a8a6bd6c1017aef0e720d9335e08aa3f43b78be01e5a0ae36108940a4652"
};
const activityApplied=manualManifest.some(e=>e.name===timerActivityMigration.name);
const rawActivityConfig=JSON.parse(readFileSync(resolve(root,"wrangler.jsonc"),"utf8"));
if (!validPrivateAdminReadyPack(rawActivityConfig.vars ?? {})) throw new Error("Invalid or conflicting private admin readiness pack");
const activityConfig={...rawActivityConfig,vars:expandPrivateAdminReadyPack(rawActivityConfig.vars ?? {})};
const obsAdminFlags=["TWITCH_MANAGED_BOT_OVERLAY_TOKEN_LIFECYCLE_READY","TWITCH_MANAGED_BOT_OVERLAY_SETTINGS_READY","TWITCH_MANAGED_BOT_OVERLAY_TEST_READY"];
if(obsAdminFlags.some(k=>activityConfig.vars?.[k]==="enabled")){
 const observed=readFileSync(resolve(root,"scripts/d1/managed-obs-three-admin-acceptance.json"),"utf8");
 if(createHash("sha256").update(observed).digest("hex")!=="08e6fd9cbe48dabf19760aa34092512dacf690f2184eaf8ef7b63a62141287dc"||!obsAdminFlags.every(k=>activityConfig.vars?.[k]==="enabled")||!["SITE_MEMBERSHIP_ENFORCEMENT","SITE_SCOPED_SETTINGS_ENABLED","TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY"].every(k=>activityConfig.vars?.[k]==="enabled")||activityConfig.vars?.TWITCH_MANAGED_BOT_OVERLAY_TEST_RECEIPT_READY!==undefined)throw new Error("Managed OBS three admin features require exact reviewed production acceptance; no receipt or broader scope");
 const proof=JSON.parse(observed);
 for(const [name,sha] of Object.entries(proof.migrationSha256))if(createHash("sha256").update(readFileSync(resolve(root,"scripts/pending",name))).digest("hex")!==sha||manualManifest.find(e=>e.name===name)?.sha256!==sha)throw new Error("Managed OBS exact existing schema ledger mismatch");
}
const obsReceiptCandidate={name:"0139_managed_obs_test_display_receipts.sql",path:"scripts/pending/0139_managed_obs_test_display_receipts.sql",sha256:"fb63e0c0519fae24f1ff075092e480decb1fed8e4e247c77271465e698b0aedc"};
const obsReceiptSql=readFileSync(resolve(root,obsReceiptCandidate.path),"utf8");
if(createHash("sha256").update(obsReceiptSql).digest("hex")!==obsReceiptCandidate.sha256||obsReceiptSql.split(";").map(s=>s.replace(/--[^\n]*/g,"").trim()).filter(Boolean).some(s=>!/^CREATE TABLE IF NOT EXISTS\b/i.test(s))||JSON.stringify(candidateManifest.find(e=>e.name===obsReceiptCandidate.name))!==JSON.stringify(obsReceiptCandidate)||manualManifest.some(e=>e.name===obsReceiptCandidate.name)||migrations.includes(obsReceiptCandidate.name)||activityConfig.vars?.TWITCH_MANAGED_BOT_OVERLAY_TEST_RECEIPT_READY!==undefined)throw new Error("0139 managed OBS test receipt must remain exact review-only and gated");
const managedOverlayAlertCandidate={name:"0140_managed_provider_overlay_alerts.sql",path:"scripts/pending/0140_managed_provider_overlay_alerts.sql",sha256:"853232444982422c7e4c947daf75632fc67f9db9c80ba88a81b73aa6e71ac15d"};
const managedOverlayAlertSql=readFileSync(resolve(root,managedOverlayAlertCandidate.path),"utf8");
if(createHash("sha256").update(managedOverlayAlertSql).digest("hex")!==managedOverlayAlertCandidate.sha256||managedOverlayAlertSql.replace(/--[^\n]*/g,"").split(";").map(s=>s.trim()).filter(Boolean).some(s=>!/^CREATE (TABLE|INDEX) IF NOT EXISTS\b/i.test(s))||candidateManifest.some(e=>e.name===managedOverlayAlertCandidate.name)||JSON.stringify(manualManifest.find(e=>e.name===managedOverlayAlertCandidate.name))!==JSON.stringify(managedOverlayAlertCandidate)||migrations.includes(managedOverlayAlertCandidate.name))throw new Error("0140 managed provider OBS alerts must remain exact applied manual-only");
if(createHash("sha256").update(readFileSync(resolve(root,timerActivityMigration.path))).digest("hex")!==timerActivityMigration.sha256||migrations.includes(timerActivityMigration.name))throw new Error("0064 exact hash or migration isolation mismatch");
if(activityApplied){
 expectedNames.push(timerActivityMigration.name);expectedPaths.set(timerActivityMigration.name,timerActivityMigration.path);
 if(candidateManifest.some(e=>e.name===timerActivityMigration.name)||JSON.stringify(manualManifest.find(e=>e.name===timerActivityMigration.name))!==JSON.stringify(timerActivityMigration))throw new Error("0064 manual ledger mismatch");
}else if(JSON.stringify(candidateManifest.find(e=>e.name===timerActivityMigration.name))!==JSON.stringify(timerActivityMigration)||activityConfig.vars?.TWITCH_MANAGED_BOT_TIMER_ACTIVITY_SCHEMA_READY==="enabled")throw new Error("0064 must remain review-only and runtime-gated until verified manual apply");
// 0065 is additive and isolated from automatic migrations; its runtime flag
// can only be enabled after exact manual application has been recorded.
const loyaltyMigration={
 name:"0065_twitch_managed_chatbot_loyalty.sql",
 path:"scripts/pending/0065_twitch_managed_chatbot_loyalty.sql",
 sha256:"9a7e9c572321a04bfb3ebf0bbf568c082cab1b4ddacd88dc89e64fe6670d084e"
};
if(createHash("sha256").update(readFileSync(resolve(root,loyaltyMigration.path))).digest("hex")!==loyaltyMigration.sha256||migrations.includes(loyaltyMigration.name))throw new Error("0065 exact hash or migration isolation mismatch");
const loyaltyApplied=manualManifest.some(e=>e.name===loyaltyMigration.name);
if(loyaltyApplied){
 expectedNames.push(loyaltyMigration.name);expectedPaths.set(loyaltyMigration.name,loyaltyMigration.path);
 if(JSON.stringify(manualManifest.find(e=>e.name===loyaltyMigration.name))!==JSON.stringify(loyaltyMigration)||activityConfig.vars?.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY!=="enabled")throw new Error("0065 applied ledger or flag mismatch");
}else if(JSON.stringify(candidateManifest.find(e=>e.name===loyaltyMigration.name))!==JSON.stringify(loyaltyMigration)||activityConfig.vars?.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY==="enabled")throw new Error("0065 must remain review-only and gated until verified manual apply");
const editorTemplatesMigration={
 name:"0066_editor_site_template_library.sql",
 path:"scripts/pending/0066_editor_site_template_library.sql",
 sha256:"b92d3324410fc546f4c5e8efe80c66d178dbb8abbfca076f291bfa185efcb987"
};
if(createHash("sha256").update(readFileSync(resolve(root,editorTemplatesMigration.path))).digest("hex")!==editorTemplatesMigration.sha256||migrations.includes(editorTemplatesMigration.name))throw new Error("0066 exact hash or migration isolation mismatch");
const editorTemplatesApplied=manualManifest.some(e=>e.name===editorTemplatesMigration.name);
if(editorTemplatesApplied){
 expectedNames.push(editorTemplatesMigration.name);expectedPaths.set(editorTemplatesMigration.name,editorTemplatesMigration.path);
 if(candidateManifest.some(e=>e.name===editorTemplatesMigration.name)||JSON.stringify(manualManifest.find(e=>e.name===editorTemplatesMigration.name))!==JSON.stringify(editorTemplatesMigration))throw new Error("0066 applied ledger mismatch");
}else if(JSON.stringify(candidateManifest.find(e=>e.name===editorTemplatesMigration.name))!==JSON.stringify(editorTemplatesMigration))throw new Error("0066 must remain review-only until verified manual apply");
// The new table is additive; deploy the referencing runtime only after verified manual application.
const reconnectMigration={"name": "0067_twitch_managed_registration_reconnect_recovery.sql", "path": "scripts/pending/0067_twitch_managed_registration_reconnect_recovery.sql", "sha256": "f8026edf3bb877b3164e34eff4087524bcbefddde0f48796dcbbe12fa2063c1a"};
if(createHash("sha256").update(readFileSync(resolve(root,reconnectMigration.path))).digest("hex")!==reconnectMigration.sha256||migrations.includes(reconnectMigration.name))throw new Error("0067 exact hash or migration isolation mismatch");
const reconnectApplied=manualManifest.some(e=>e.name===reconnectMigration.name);
if(reconnectApplied){
 expectedNames.push(reconnectMigration.name);expectedPaths.set(reconnectMigration.name,reconnectMigration.path);
 if(candidateManifest.some(e=>e.name===reconnectMigration.name)||JSON.stringify(manualManifest.find(e=>e.name===reconnectMigration.name))!==JSON.stringify(reconnectMigration))throw new Error("0067 applied ledger mismatch");
}else if(JSON.stringify(candidateManifest.find(e=>e.name===reconnectMigration.name))!==JSON.stringify(reconnectMigration))throw new Error("0067 must remain review-only until verified manual apply");
// 0068 global provider quota is mandatory before non-default runtime admission.
const globalBudgetMigration={"name": "0068_twitch_managed_global_send_budget.sql", "path": "scripts/pending/0068_twitch_managed_global_send_budget.sql", "sha256": "b7b39a3ea200c32fc90e2567cad5db9b668597efa352d2774839d893ad67fa65"};
if(createHash("sha256").update(readFileSync(resolve(root,globalBudgetMigration.path))).digest("hex")!==globalBudgetMigration.sha256||migrations.includes(globalBudgetMigration.name))throw new Error("0068 exact hash or migration isolation mismatch");
const globalBudgetApplied=manualManifest.some(e=>e.name===globalBudgetMigration.name);
if(globalBudgetApplied){
 expectedNames.push(globalBudgetMigration.name);expectedPaths.set(globalBudgetMigration.name,globalBudgetMigration.path);
 if(candidateManifest.some(e=>e.name===globalBudgetMigration.name)||JSON.stringify(manualManifest.find(e=>e.name===globalBudgetMigration.name))!==JSON.stringify(globalBudgetMigration))throw new Error("0068 applied ledger mismatch");
}else if(JSON.stringify(candidateManifest.find(e=>e.name===globalBudgetMigration.name))!==JSON.stringify(globalBudgetMigration))throw new Error("0068 must remain review-only until verified manual apply");
if(/"TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY"\s*:\s*"enabled"/u.test(readFileSync(resolve(root,"wrangler.jsonc"),"utf8"))&&!globalBudgetApplied)throw new Error("0068 must be verified before tenant runtime admission");
// 0069 is a targeted repair of the observed incompatible 0062 trigger, not a
// rewrite of its missing historical migration. New guard precedes exact old
// guard retirement; no table/row destruction or automatic migration replay.
const operatorRefreshRepair={"name": "0069_twitch_managed_operator_same_epoch_refresh.sql", "path": "scripts/pending/0069_twitch_managed_operator_same_epoch_refresh.sql", "sha256": "6fe2acf67716938b5c9c859d76aa86b64dfcb27f3322cf5502d77228ed0c47e6"};
const repairSql=readFileSync(resolve(root,operatorRefreshRepair.path));
if(createHash("sha256").update(repairSql).digest("hex")!==operatorRefreshRepair.sha256||migrations.includes(operatorRefreshRepair.name))throw new Error("0069 exact hash or migration isolation mismatch");
const refreshRepairApplied=manualManifest.some(e=>e.name===operatorRefreshRepair.name);
if(refreshRepairApplied){
 expectedNames.push(operatorRefreshRepair.name);expectedPaths.set(operatorRefreshRepair.name,operatorRefreshRepair.path);
 if(candidateManifest.some(e=>e.name===operatorRefreshRepair.name)||JSON.stringify(manualManifest.find(e=>e.name===operatorRefreshRepair.name))!==JSON.stringify(operatorRefreshRepair))throw new Error("0069 applied ledger mismatch");
}else if(JSON.stringify(candidateManifest.find(e=>e.name===operatorRefreshRepair.name))!==JSON.stringify(operatorRefreshRepair))throw new Error("0069 must remain review-only until verified targeted manual repair");
// 0070 is exact manual-only. Enable the platform readiness flag only after
// the verified bounded D1 rollout; tenant activation remains explicit.
const viewerRewardCandidate={"name":"0070_twitch_managed_viewer_rewards.sql","path":"scripts/pending/0070_twitch_managed_viewer_rewards.sql","sha256":"629bfa3ce1e627a8d390ec171435d0bcdff601afe271749239c1db83a614f804"};
const viewerRewardApplied=manualManifest.some(e=>e.name===viewerRewardCandidate.name);
if(createHash("sha256").update(readFileSync(resolve(root,viewerRewardCandidate.path))).digest("hex")!==viewerRewardCandidate.sha256||migrations.includes(viewerRewardCandidate.name))throw new Error("0070 exact hash or migration isolation mismatch");
if(viewerRewardApplied){
 expectedNames.push(viewerRewardCandidate.name);expectedPaths.set(viewerRewardCandidate.name,viewerRewardCandidate.path);
 if(candidateManifest.some(e=>e.name===viewerRewardCandidate.name)||JSON.stringify(manualManifest.find(e=>e.name===viewerRewardCandidate.name))!==JSON.stringify(viewerRewardCandidate)||activityConfig.vars?.TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY!=="enabled"||!loyaltyApplied)throw new Error("0070 applied ledger or flag mismatch");
}else if(JSON.stringify(candidateManifest.find(e=>e.name===viewerRewardCandidate.name))!==JSON.stringify(viewerRewardCandidate)||activityConfig.vars?.TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY==="enabled")throw new Error("0070 must stay exact review-only and disabled until verified manual apply");
// 0071 is a verified installed SQL primitive; automatic replay is prohibited.
const costEscrowCandidate={"name":"0071_twitch_managed_cost_command_escrow.sql","path":"scripts/pending/0071_twitch_managed_cost_command_escrow.sql","sha256":"21ab289ac9c4871ab25f8f3cc0b5536e7365b597254af9c838e6e0302cbecfb5"};
if(createHash("sha256").update(readFileSync(resolve(root,costEscrowCandidate.path))).digest("hex")!==costEscrowCandidate.sha256||migrations.includes(costEscrowCandidate.name)||candidateManifest.some(e=>e.name===costEscrowCandidate.name)||JSON.stringify(manualManifest.find(e=>e.name===costEscrowCandidate.name))!==JSON.stringify(costEscrowCandidate)||activityConfig.vars?.TWITCH_MANAGED_BOT_COST_COMMANDS_SCHEMA_READY==="enabled")throw new Error("0071 exact verified manual migration mismatch or runtime gate enabled before independent acceptance");
expectedNames.push(costEscrowCandidate.name);expectedPaths.set(costEscrowCandidate.name,costEscrowCandidate.path);
// 0072 is verified installed. Review administration is independently enabled;
// paid admission requires the separate opt-in runtime gate, never automatic DDL replay.
const costHoldReviewCandidate={"name":"0072_twitch_managed_cost_hold_review.sql","path":"scripts/pending/0072_twitch_managed_cost_hold_review.sql","sha256":"bcc17a77a608df208fbdb093aff351d406dbcf4c52fa0220a653a1ef0f1e84cf"};
if(createHash("sha256").update(readFileSync(resolve(root,costHoldReviewCandidate.path))).digest("hex")!==costHoldReviewCandidate.sha256||migrations.includes(costHoldReviewCandidate.name)||candidateManifest.some(e=>e.name===costHoldReviewCandidate.name)||JSON.stringify(manualManifest.find(e=>e.name===costHoldReviewCandidate.name))!==JSON.stringify(costHoldReviewCandidate)||activityConfig.vars?.TWITCH_MANAGED_BOT_COST_HOLD_REVIEW_SCHEMA_READY!=="enabled")throw new Error("0072 exact verified manual migration or review-stage flag mismatch");
expectedNames.push(costHoldReviewCandidate.name);expectedPaths.set(costHoldReviewCandidate.name,costHoldReviewCandidate.path);
// Opt-in paid virtual-point command capability: exact reviewed manual schema and independent CI/provider safeguards remain mandatory.
if(activityConfig.vars?.TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY!=="enabled"||activityConfig.vars?.TWITCH_MANAGED_BOT_COST_HOLD_REVIEW_SCHEMA_READY!=="enabled"||activityConfig.vars?.SITE_MEMBERSHIP_ENFORCEMENT!=="enabled"||activityConfig.vars?.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY!=="enabled"||activityConfig.vars?.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY!=="enabled"||activityConfig.vars?.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY!=="enabled")throw new Error("Opt-in managed cost command stage requires all verified authorization, loyalty, tenant and review gates");
// 0073 is reviewed additive component history. The runtime checks the exact
// D1 marker/schema; automatic migration replay is never authorized.
const componentHistoryCandidate={"name":"0073_editor_component_revision_history.sql","path":"scripts/pending/0073_editor_component_revision_history.sql","sha256":"1716473e91afc280f9c67d07a49db3a6183717803bcecf64b8a307d1b45008d7"};
if(createHash("sha256").update(readFileSync(resolve(root,componentHistoryCandidate.path))).digest("hex")!==componentHistoryCandidate.sha256||migrations.includes(componentHistoryCandidate.name)||candidateManifest.some(e=>e.name===componentHistoryCandidate.name)||JSON.stringify(manualManifest.find(e=>e.name===componentHistoryCandidate.name))!==JSON.stringify(componentHistoryCandidate))throw new Error("0073 exact verified manual migration mismatch");
expectedNames.push(componentHistoryCandidate.name);expectedPaths.set(componentHistoryCandidate.name,componentHistoryCandidate.path);
// 0074 is a verified installed correlation registry; activation requires the
// separately reviewed stage proof (schema, no legacy subscription conflict,
// bundled isolation tests) and never certifies live provider acceptance.
const nativeEventSubCandidate={"name":"0074_twitch_native_eventsub_correlation.sql","path":"scripts/pending/0074_twitch_native_eventsub_correlation.sql","sha256":"7eb12257b800c98630984a03ffc2bd868dc1324273eb17cc8668266925504856"};
if(createHash("sha256").update(readFileSync(resolve(root,nativeEventSubCandidate.path))).digest("hex")!==nativeEventSubCandidate.sha256||migrations.includes(nativeEventSubCandidate.name)||candidateManifest.some(e=>e.name===nativeEventSubCandidate.name)||JSON.stringify(manualManifest.find(e=>e.name===nativeEventSubCandidate.name))!==JSON.stringify(nativeEventSubCandidate))throw new Error("0074 exact verified manual migration mismatch");
if(activityConfig.vars?.TWITCH_EVENTSUB_CORRELATION_READY==="enabled"){
 const proof=JSON.parse(readFileSync(resolve(root,"scripts/d1/native-eventsub-stage-acceptance.json"),"utf8"));
 if(proof.migrationSha256!==nativeEventSubCandidate.sha256||proof.schemaExact!==true||proof.correlationColumns!==3||proof.connectedSites!==1||proof.legacyOwnedSubscriptions!==0||proof.retainedNativeEvents!==0||proof.nativeAttempts!==0||proof.isolatedWorkerdPasses!==5||proof.isolatedWorkerdFailures!==0||proof.liveProviderAcceptance!=="open"||proof.ownerApproved!==true||activityConfig.vars?.TWITCH_EVENTSUB_DELIVERY_READY!=="enabled")throw new Error("0074 native correlation independent stage acceptance missing or invalid");
}
expectedNames.push(nativeEventSubCandidate.name);expectedPaths.set(nativeEventSubCandidate.name,nativeEventSubCandidate.path);
const adminUiPreferencesCandidate={"name":"0075_admin_ui_preferences.sql","path":"scripts/pending/0075_admin_ui_preferences.sql","sha256":"28b2413beff80b0d1a1f45a9737e6d0af1abda8aae408dee19567384ec6398b4"};
const adminUiPreferencesSql=readFileSync(resolve(root,adminUiPreferencesCandidate.path),"utf8");
const adminUiPreferencesApplied=manualManifest.some(e=>e.name===adminUiPreferencesCandidate.name);
if(createHash("sha256").update(adminUiPreferencesSql).digest("hex")!==adminUiPreferencesCandidate.sha256||migrations.includes(adminUiPreferencesCandidate.name)||!adminUiPreferencesSql.includes("CREATE TABLE IF NOT EXISTS admin_ui_preferences")||!adminUiPreferencesSql.includes("PRIMARY KEY (user_id, site_id)")||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX)|DELETE\s+FROM|UPDATE\s+[a-z_]+\s+SET|ALTER\s+TABLE)\b/i.test(adminUiPreferencesSql))throw new Error("0075 Admin UI preferences must remain exact, additive and outside automatic migration replay");
if(adminUiPreferencesApplied){expectedNames.push(adminUiPreferencesCandidate.name);expectedPaths.set(adminUiPreferencesCandidate.name,adminUiPreferencesCandidate.path);if(candidateManifest.some(e=>e.name===adminUiPreferencesCandidate.name)||JSON.stringify(manualManifest.find(e=>e.name===adminUiPreferencesCandidate.name))!==JSON.stringify(adminUiPreferencesCandidate))throw new Error("0075 verified manual migration registry mismatch");}
else if(JSON.stringify(candidateManifest.find(e=>e.name===adminUiPreferencesCandidate.name))!==JSON.stringify(adminUiPreferencesCandidate))throw new Error("0075 must remain exact review-only until verified manual apply");
const mediaRightsCandidate={"name":"0076_media_rights_metadata.sql","path":"scripts/pending/0076_media_rights_metadata.sql","sha256":"1d6bbbec136281a98d998e59693a63a3f9e5b7a2849303d49f2f490eb5564097"};
const mediaRightsSql=readFileSync(resolve(root,mediaRightsCandidate.path),"utf8");
const mediaRightsApplied=manualManifest.some(e=>e.name===mediaRightsCandidate.name);
if(createHash("sha256").update(mediaRightsSql).digest("hex")!==mediaRightsCandidate.sha256||migrations.includes(mediaRightsCandidate.name)||!mediaRightsSql.includes("ALTER TABLE media ADD COLUMN source_url")||!mediaRightsSql.includes("ALTER TABLE media ADD COLUMN license")||!mediaRightsSql.includes("ALTER TABLE media ADD COLUMN rights_holder")||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX)|DELETE\s+FROM|UPDATE\s+[a-z_]+\s+SET)\b/i.test(mediaRightsSql))throw new Error("0076 media rights metadata must remain exact and additive");
if(mediaRightsApplied){expectedNames.push(mediaRightsCandidate.name);expectedPaths.set(mediaRightsCandidate.name,mediaRightsCandidate.path);if(candidateManifest.some(e=>e.name===mediaRightsCandidate.name)||JSON.stringify(manualManifest.find(e=>e.name===mediaRightsCandidate.name))!==JSON.stringify(mediaRightsCandidate))throw new Error("0076 verified manual migration registry mismatch");}
else if(JSON.stringify(candidateManifest.find(e=>e.name===mediaRightsCandidate.name))!==JSON.stringify(mediaRightsCandidate))throw new Error("0076 must remain exact review-only until verified manual apply");
const mediaRightsLifecycleCandidate={"name":"0077_media_rights_lifecycle.sql","path":"scripts/pending/0077_media_rights_lifecycle.sql","sha256":"270341e18776c0ba56bcc67c2ed6b1dcd7b0da5fc40b004dcdb3203707551614"};
const mediaRightsLifecycleSql=readFileSync(resolve(root,mediaRightsLifecycleCandidate.path),"utf8");
const mediaRightsLifecycleApplied=manualManifest.some(e=>e.name===mediaRightsLifecycleCandidate.name);
if(createHash("sha256").update(mediaRightsLifecycleSql).digest("hex")!==mediaRightsLifecycleCandidate.sha256||migrations.includes(mediaRightsLifecycleCandidate.name)||!mediaRightsLifecycleSql.includes("ALTER TABLE media ADD COLUMN rights_expires_on")||!mediaRightsLifecycleSql.includes("ALTER TABLE media ADD COLUMN rights_consent_status")||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX)|DELETE\s+FROM|UPDATE\s+[a-z_]+\s+SET)\b/i.test(mediaRightsLifecycleSql))throw new Error("0077 media rights lifecycle must remain exact and additive");
if(mediaRightsLifecycleApplied){expectedNames.push(mediaRightsLifecycleCandidate.name);expectedPaths.set(mediaRightsLifecycleCandidate.name,mediaRightsLifecycleCandidate.path);if(candidateManifest.some(e=>e.name===mediaRightsLifecycleCandidate.name)||JSON.stringify(manualManifest.find(e=>e.name===mediaRightsLifecycleCandidate.name))!==JSON.stringify(mediaRightsLifecycleCandidate))throw new Error("0077 verified manual migration registry mismatch");}
else if(JSON.stringify(candidateManifest.find(e=>e.name===mediaRightsLifecycleCandidate.name))!==JSON.stringify(mediaRightsLifecycleCandidate))throw new Error("0077 must remain exact review-only until verified manual apply");
const mediaCaptionCandidate={"name":"0078_media_asset_caption.sql","path":"scripts/pending/0078_media_asset_caption.sql","sha256":"c070e43a78c4e79bc552da24c14ad686652a499a24343a83d0dda064f7ae7d6a"};
const mediaCaptionSql=readFileSync(resolve(root,mediaCaptionCandidate.path),"utf8");
const mediaCaptionApplied=manualManifest.some(e=>e.name===mediaCaptionCandidate.name);
if(createHash("sha256").update(mediaCaptionSql).digest("hex")!==mediaCaptionCandidate.sha256||migrations.includes(mediaCaptionCandidate.name)||!mediaCaptionSql.includes("ALTER TABLE media ADD COLUMN caption")||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX)|DELETE\s+FROM|UPDATE\s+[a-z_]+\s+SET)\b/i.test(mediaCaptionSql))throw new Error("0078 media caption must remain exact and additive");
if(mediaCaptionApplied){expectedNames.push(mediaCaptionCandidate.name);expectedPaths.set(mediaCaptionCandidate.name,mediaCaptionCandidate.path);if(candidateManifest.some(e=>e.name===mediaCaptionCandidate.name)||JSON.stringify(manualManifest.find(e=>e.name===mediaCaptionCandidate.name))!==JSON.stringify(mediaCaptionCandidate))throw new Error("0078 verified manual migration registry mismatch");}
else if(JSON.stringify(candidateManifest.find(e=>e.name===mediaCaptionCandidate.name))!==JSON.stringify(mediaCaptionCandidate))throw new Error("0078 must remain exact review-only until verified manual apply");
const fontFaceCandidate={"name":"0079_media_font_face_descriptors.sql","path":"scripts/pending/0079_media_font_face_descriptors.sql","sha256":"2fc0f9bdd421c494f76b9e3f05be864e46cab74492aa1b4ce8792a50780d1c64"};
const fontFaceSql=readFileSync(resolve(root,fontFaceCandidate.path),"utf8");
const fontFaceApplied=manualManifest.some(e=>e.name===fontFaceCandidate.name);
if(createHash("sha256").update(fontFaceSql).digest("hex")!==fontFaceCandidate.sha256||migrations.includes(fontFaceCandidate.name)||!fontFaceSql.includes("ALTER TABLE media ADD COLUMN font_weight")||!fontFaceSql.includes("ALTER TABLE media ADD COLUMN font_style")||/\b(?:DROP\s+(?:TABLE|INDEX)|DELETE\s+FROM|UPDATE\s+[a-z_]+\s+SET)\b/i.test(fontFaceSql))throw new Error("0079 media font-face descriptors must remain exact and additive");
if(fontFaceApplied){expectedNames.push(fontFaceCandidate.name);expectedPaths.set(fontFaceCandidate.name,fontFaceCandidate.path);if(candidateManifest.some(e=>e.name===fontFaceCandidate.name)||JSON.stringify(manualManifest.find(e=>e.name===fontFaceCandidate.name))!==JSON.stringify(fontFaceCandidate))throw new Error("0079 verified manual migration registry mismatch");}
else if(JSON.stringify(candidateManifest.find(e=>e.name===fontFaceCandidate.name))!==JSON.stringify(fontFaceCandidate))throw new Error("0079 must remain exact review-only until verified manual apply");
const powerEventsCandidate={"name":"0080_chatbot_provider_power_events.sql","path":"scripts/pending/0080_chatbot_provider_power_events.sql","sha256":"d29a88684ea36279aa9d4d6060bd57cde9f75724f2b8022dd5aa70e29ab621e4"};
const powerEventsSql=readFileSync(resolve(root,powerEventsCandidate.path),"utf8");
const powerEventsApplied=manualManifest.some(e=>e.name===powerEventsCandidate.name);
if(createHash("sha256").update(powerEventsSql).digest("hex")!==powerEventsCandidate.sha256||migrations.includes(powerEventsCandidate.name)||!powerEventsSql.includes("CREATE TABLE IF NOT EXISTS chatbot_provider_power_subscriptions")||!powerEventsSql.includes("CREATE TABLE IF NOT EXISTS chatbot_provider_power_receipts")||!powerEventsSql.includes("CREATE TRIGGER IF NOT EXISTS chatbot_provider_power_flow_guard")||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE)\b/i.test(powerEventsSql))throw new Error("0080 Power-up EventSub must remain exact and additive");
if(powerEventsApplied){expectedNames.push(powerEventsCandidate.name);expectedPaths.set(powerEventsCandidate.name,powerEventsCandidate.path);if(candidateManifest.some(e=>e.name===powerEventsCandidate.name)||JSON.stringify(manualManifest.find(e=>e.name===powerEventsCandidate.name))!==JSON.stringify(powerEventsCandidate))throw new Error("0080 verified manual migration registry mismatch");}
else if(JSON.stringify(candidateManifest.find(e=>e.name===powerEventsCandidate.name))!==JSON.stringify(powerEventsCandidate))throw new Error("0080 must remain exact review-only until verified manual apply");
const streamFlowCandidate={"name":"0081_twitch_managed_stream_receipts.sql","path":"scripts/pending/0081_twitch_managed_stream_receipts.sql","sha256":"84bc11a3dd10ee47c5a3004948140f5b7b6c4dd3398f9cc8704fafde37f26b8a"};
const streamFlowSql=readFileSync(resolve(root,streamFlowCandidate.path),"utf8");
const streamFlowApplied=manualManifest.some(e=>e.name===streamFlowCandidate.name);
if(createHash("sha256").update(streamFlowSql).digest("hex")!==streamFlowCandidate.sha256||migrations.includes(streamFlowCandidate.name)||!streamFlowSql.includes("CREATE TABLE IF NOT EXISTS twitch_managed_stream_receipts")||!streamFlowSql.includes("CREATE TRIGGER IF NOT EXISTS twitch_managed_stream_global_budget")||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE)\b/i.test(streamFlowSql))throw new Error("0081 managed stream receipt must remain exact and additive");
if(streamFlowApplied){expectedNames.push(streamFlowCandidate.name);expectedPaths.set(streamFlowCandidate.name,streamFlowCandidate.path);if(candidateManifest.some(e=>e.name===streamFlowCandidate.name)||JSON.stringify(manualManifest.find(e=>e.name===streamFlowCandidate.name))!==JSON.stringify(streamFlowCandidate))throw new Error("0081 verified manual migration registry mismatch");}
else if(JSON.stringify(candidateManifest.find(e=>e.name===streamFlowCandidate.name))!==JSON.stringify(streamFlowCandidate))throw new Error("0081 must remain exact review-only until verified manual apply");
if(activityConfig.vars?.TWITCH_MANAGED_BOT_STREAM_FLOW_READY==="enabled"){
 if(!streamFlowApplied||activityConfig.vars?.TWITCH_EVENTSUB_CORRELATION_READY!=="enabled"||activityConfig.vars?.TWITCH_EVENTSUB_DELIVERY_READY!=="enabled")throw new Error("0081 managed stream runtime must remain gated until both reviewed native correlation and receipt schema are accepted");
 const proof=JSON.parse(readFileSync(resolve(root,"scripts/d1/managed-stream-stage-acceptance.json"),"utf8"));
 if(proof.migrationSha256!==streamFlowCandidate.sha256||proof.schemaObjectsVerified!==12||proof.ledgerEntriesVerified!==1||JSON.stringify(proof.nativeEventTypes)!=='["stream.offline","stream.online"]'||proof.providerEnabledCount!==2||proof.exactSignedMatches!==2||proof.currentConnectedSites!==1||proof.activeStreamRules!==0||proof.activeStreamReceipts!==0||proof.providerCost!==0||proof.draftActivationRequired!==true||proof.naturalEventAcceptance!=="open"||proof.actualManagedEffectAcceptance!=="open")throw new Error("0081 independent managed stream readiness evidence missing or invalid");
}
const namedCounterCandidate={"name":"0082_chatbot_named_integer_counters.sql","path":"scripts/pending/0082_chatbot_named_integer_counters.sql","sha256":"8f3c16c2772ec8e0c6688341b7e4d9afbad4a28fddf8796c78c05ea53de828ff"};
const namedCounterSql=readFileSync(resolve(root,namedCounterCandidate.path),"utf8");
const namedCounterApplied=manualManifest.some(e=>e.name===namedCounterCandidate.name);
if(createHash("sha256").update(namedCounterSql).digest("hex")!==namedCounterCandidate.sha256||migrations.includes(namedCounterCandidate.name)||!namedCounterSql.includes("DELETE FROM chatbot_named_counter_history")||!namedCounterSql.includes("DELETE FROM chatbot_named_counter_quota")||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|ALTER\s+TABLE|TRUNCATE)\b/i.test(namedCounterSql))throw new Error("0082 exact additive named counter schema required; retention is only in new tables");
if(namedCounterApplied){
 expectedNames.push(namedCounterCandidate.name);expectedPaths.set(namedCounterCandidate.name,namedCounterCandidate.path);
 if(candidateManifest.some(e=>e.name===namedCounterCandidate.name)||JSON.stringify(manualManifest.find(e=>e.name===namedCounterCandidate.name))!==JSON.stringify(namedCounterCandidate))throw new Error("0082 verified manual migration registry mismatch");
 const proof=JSON.parse(readFileSync(resolve(root,"scripts/d1/named-counter-stage-acceptance.json"),"utf8"));
 if(!validNamedCounterStageProof(proof)||proof.migrationSha256!==namedCounterCandidate.sha256)throw new Error("0082 exact owner-approved manual schema acceptance evidence missing or invalid");
}else if(JSON.stringify(candidateManifest.find(e=>e.name===namedCounterCandidate.name))!==JSON.stringify(namedCounterCandidate))throw new Error("0082 must remain exact review-only until verified manual apply");
if(activityConfig.vars?.TWITCH_MANAGED_BOT_NAMED_COUNTER_READY==="enabled"&&(!namedCounterApplied||activityConfig.vars?.SITE_MEMBERSHIP_ENFORCEMENT!=="enabled"||activityConfig.vars?.SITE_SCOPED_SETTINGS_ENABLED!=="enabled"||activityConfig.vars?.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY!=="enabled"))throw new Error("0082 named counter admin must remain gated until exact manual acceptance and scoped membership authorization are enabled; secondary tenant gate remains independent");
if(activityConfig.vars?.TWITCH_MANAGED_BOT_NAMED_COUNTER_COMMAND_READ_READY==="enabled"){
 const proof=JSON.parse(readFileSync(resolve(root,"scripts/d1/named-counter-command-read-stage-acceptance.json"),"utf8"));
 if(!namedCounterApplied||!validNamedCounterCommandReadStageProof(proof)||activityConfig.vars?.TWITCH_MANAGED_BOT_NAMED_COUNTER_READY!=="enabled"||activityConfig.vars?.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY!=="enabled"||activityConfig.vars?.SITE_MEMBERSHIP_ENFORCEMENT!=="enabled"||activityConfig.vars?.SITE_SCOPED_SETTINGS_ENABLED!=="enabled"||activityConfig.vars?.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY!=="enabled")throw new Error("Named counter command read requires exact isolated evidence, empty prior binding namespace and independent named counter/scoped managed readiness");
}
if(activityConfig.vars?.TWITCH_PUBLIC_COUNTER_AUTO_REFRESH_READY==="enabled"){
 const proof=JSON.parse(readFileSync(resolve(root,"scripts/d1/public-counter-auto-stage-acceptance.json"),"utf8"));
 if(!validPublicCounterAutoStageProof(proof)||activityConfig.vars?.SITE_MEMBERSHIP_ENFORCEMENT!=="enabled"||activityConfig.vars?.SITE_SCOPED_SETTINGS_ENABLED!=="enabled"||!activityConfig.triggers?.crons?.includes("* * * * *"))throw new Error("Public aggregate automatic refresh readiness requires verified empty opt-in namespace, existing bounded minute cron and scoped membership gates");
}
const namedCounterEffectCandidate={"name":"0083_chatbot_named_counter_command_effects.sql","path":"scripts/pending/0083_chatbot_named_counter_command_effects.sql","sha256":"3ad7d98a714e24c500e209b5c8c42178bfa39d86653011195caf758dde166efe"};
const namedCounterEffectSql=readFileSync(resolve(root,namedCounterEffectCandidate.path),"utf8");
const namedCounterEffectApplied=manualManifest.some(e=>e.name===namedCounterEffectCandidate.name);
if(createHash("sha256").update(namedCounterEffectSql).digest("hex")!==namedCounterEffectCandidate.sha256||migrations.includes(namedCounterEffectCandidate.name)||!namedCounterEffectSql.includes("CREATE TABLE IF NOT EXISTS chatbot_named_counter_command_effects")||!namedCounterEffectSql.includes("CREATE TRIGGER IF NOT EXISTS chatbot_named_counter_command_effect_apply")||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE)\b/i.test(namedCounterEffectSql))throw new Error("0083 exact additive named counter command mutation schema required");
if(namedCounterEffectApplied){
 expectedNames.push(namedCounterEffectCandidate.name);expectedPaths.set(namedCounterEffectCandidate.name,namedCounterEffectCandidate.path);
 if(!namedCounterApplied||candidateManifest.some(e=>e.name===namedCounterEffectCandidate.name)||JSON.stringify(manualManifest.find(e=>e.name===namedCounterEffectCandidate.name))!==JSON.stringify(namedCounterEffectCandidate))throw new Error("0083 verified manual migration registry mismatch");
 const proof=JSON.parse(readFileSync(resolve(root,"scripts/d1/named-counter-command-mutation-stage-acceptance.json"),"utf8"));
 if(!validNamedCounterMutationStageProof(proof)||proof.migrationSha256!==namedCounterEffectCandidate.sha256)throw new Error("0083 exact owner-approved manual schema acceptance evidence missing or invalid");
}else if(JSON.stringify(candidateManifest.find(e=>e.name===namedCounterEffectCandidate.name))!==JSON.stringify(namedCounterEffectCandidate))throw new Error("0083 must remain exact review-only until verified manual apply");
if(activityConfig.vars?.TWITCH_MANAGED_BOT_NAMED_COUNTER_COMMAND_MUTATION_READY==="enabled"&&(!namedCounterEffectApplied||activityConfig.vars?.TWITCH_MANAGED_BOT_NAMED_COUNTER_READY!=="enabled"||activityConfig.vars?.TWITCH_MANAGED_BOT_NAMED_COUNTER_COMMAND_READ_READY!=="enabled"||activityConfig.vars?.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY!=="enabled"||activityConfig.vars?.SITE_MEMBERSHIP_ENFORCEMENT!=="enabled"||activityConfig.vars?.SITE_SCOPED_SETTINGS_ENABLED!=="enabled"||activityConfig.vars?.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY!=="enabled"))throw new Error("0083 signed owner-only mutation remains gated until exact manual acceptance and scoped managed authorization; secondary gate remains independent");
const adBreakCandidate={"name":"0084_chatbot_provider_ad_break.sql","path":"scripts/pending/0084_chatbot_provider_ad_break.sql","sha256":"c60ad930fa2fe354f91d6dda45e9edbca0ed98261f84e9d444ac6fa57f4a313f"};
const adBreakSql=readFileSync(resolve(root,adBreakCandidate.path),"utf8");
if(createHash("sha256").update(adBreakSql).digest("hex")!==adBreakCandidate.sha256||migrations.includes(adBreakCandidate.name)||manualManifest.some(e=>e.name===adBreakCandidate.name)||!adBreakSql.includes("CREATE TABLE IF NOT EXISTS chatbot_provider_ad_subscriptions")||!adBreakSql.includes("CREATE TABLE IF NOT EXISTS chatbot_provider_ad_receipts")||!adBreakSql.includes("CREATE TRIGGER IF NOT EXISTS chatbot_provider_ad_flow_guard")||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE)\b/i.test(adBreakSql)||JSON.stringify(candidateManifest.find(e=>e.name===adBreakCandidate.name))!==JSON.stringify(adBreakCandidate))throw new Error("0084 ad break observation remains exact review-only");
const shoutoutCandidate={"name":"0085_chatbot_provider_shoutouts.sql","path":"scripts/pending/0085_chatbot_provider_shoutouts.sql","sha256":"14802477f49ccddb36c85c678d1b1163ba3ea131efd39359b34bbb6f222010a9"};
const shoutoutSql=readFileSync(resolve(root,shoutoutCandidate.path),"utf8");
if(createHash("sha256").update(shoutoutSql).digest("hex")!==shoutoutCandidate.sha256||migrations.includes(shoutoutCandidate.name)||manualManifest.some(e=>e.name===shoutoutCandidate.name)||!shoutoutSql.includes("CREATE TABLE IF NOT EXISTS chatbot_provider_shoutout_subscriptions")||!shoutoutSql.includes("CREATE TABLE IF NOT EXISTS chatbot_provider_shoutout_receipts")||!shoutoutSql.includes("CREATE TRIGGER IF NOT EXISTS chatbot_provider_shoutout_flow_guard")||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE)\b/i.test(shoutoutSql)||JSON.stringify(candidateManifest.find(e=>e.name===shoutoutCandidate.name))!==JSON.stringify(shoutoutCandidate))throw new Error("0085 shoutout observation remains exact review-only");
const hypeProgressCandidate={"name":"0086_chatbot_provider_hype_progress.sql","path":"scripts/pending/0086_chatbot_provider_hype_progress.sql","sha256":"7bd19d415349e619eeebdb1e16f03d5cadfbc87283f2d9674e1a7b72a0f25e1f"};
const hypeProgressSql=readFileSync(resolve(root,hypeProgressCandidate.path),"utf8");
if(createHash("sha256").update(hypeProgressSql).digest("hex")!==hypeProgressCandidate.sha256||migrations.includes(hypeProgressCandidate.name)||manualManifest.some(e=>e.name===hypeProgressCandidate.name)||!hypeProgressSql.includes("CREATE TABLE IF NOT EXISTS chatbot_provider_hype_progress_subscriptions")||!hypeProgressSql.includes("CREATE TABLE IF NOT EXISTS chatbot_provider_hype_progress_receipts")||!hypeProgressSql.includes("CREATE TRIGGER IF NOT EXISTS chatbot_provider_hype_progress_monotonic")||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE)\b/i.test(hypeProgressSql)||JSON.stringify(candidateManifest.find(e=>e.name===hypeProgressCandidate.name))!==JSON.stringify(hypeProgressCandidate))throw new Error("0086 Hype Train progress observation remains exact review-only");
const goalCandidate={"name":"0087_chatbot_provider_goals.sql","path":"scripts/pending/0087_chatbot_provider_goals.sql","sha256":"e5a937d259c34ff6f0568677ad288c892e896af7bf6cfb3fdd666b38c3c4a0d3"};
const goalSql=readFileSync(resolve(root,goalCandidate.path),"utf8");
if(createHash("sha256").update(goalSql).digest("hex")!==goalCandidate.sha256||migrations.includes(goalCandidate.name)||manualManifest.some(e=>e.name===goalCandidate.name)||!goalSql.includes("CREATE TABLE IF NOT EXISTS chatbot_provider_goal_subscriptions")||!goalSql.includes("CREATE TABLE IF NOT EXISTS chatbot_provider_goal_receipts")||!goalSql.includes("CREATE TRIGGER IF NOT EXISTS chatbot_provider_goal_flow_guard")||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE)\b/i.test(goalSql)||JSON.stringify(candidateManifest.find(e=>e.name===goalCandidate.name))!==JSON.stringify(goalCandidate))throw new Error("0087 Creator Goal observation remains exact review-only");
// Only individually hash-pinned, independently verified admin/draft schema stages.
function verifiedAdminOnlyStage(entry,flag,downstreamFlags){
 const applied=manualManifest.some(e=>e.name===entry.name);
 if(downstreamFlags.some(f=>activityConfig.vars?.[f]!==undefined))throw new Error(entry.name+" downstream runtime must remain absent for this admin-only stage");
 if(applied){
  expectedNames.push(entry.name);expectedPaths.set(entry.name,entry.path);
  if(candidateManifest.some(e=>e.name===entry.name)||JSON.stringify(manualManifest.find(e=>e.name===entry.name))!==JSON.stringify(entry))throw new Error(entry.name+" verified manual registry mismatch");
  const proof=JSON.parse(readFileSync(resolve(root,"scripts/d1/admin-only-stage-"+entry.name.slice(0,4)+"-acceptance.json"),"utf8"));
  if(!validAdminOnlyCommunityStageProof(entry.name,proof))throw new Error(entry.name+" independent exact owner-approved production schema proof invalid");
 }else if(JSON.stringify(candidateManifest.find(e=>e.name===entry.name))!==JSON.stringify(entry))throw new Error(entry.name+" must remain review-only");
 if(activityConfig.vars?.[flag]!==undefined&&(!applied||activityConfig.vars?.[flag]!=="enabled"||activityConfig.vars?.SITE_MEMBERSHIP_ENFORCEMENT!=="enabled"||activityConfig.vars?.SITE_SCOPED_SETTINGS_ENABLED!=="enabled"||activityConfig.vars?.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY!=="enabled"))throw new Error(entry.name+" admin readiness requires independently verified scoped membership and migration");
 return applied;
}
const quoteCandidate={"name":"0088_community_quote_library.sql","path":"scripts/pending/0088_community_quote_library.sql","sha256":"4b8d7fb6ee109afc0a730476b513783dd8b60b8b70daef76b9d9157dbec75f28"};
const quoteSql=readFileSync(resolve(root,quoteCandidate.path),"utf8");
if(createHash("sha256").update(quoteSql).digest("hex")!==quoteCandidate.sha256||migrations.includes(quoteCandidate.name)||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE)\b/i.test(quoteSql.replace(/DELETE FROM community_quote_quota WHERE[^;]*;/g,"")))throw new Error("quoteCandidate must remain exact additive SQL");
const quoteCandidateApplied=verifiedAdminOnlyStage(quoteCandidate,"CREATOR_QUOTE_LIBRARY_READY",["TWITCH_MANAGED_BOT_QUOTE_COMMAND_READY", "TWITCH_PRIVATE_BOT_QUOTE_COMMAND_READY"]);
const dropDraftCandidate={"name":"0089_community_point_drop_drafts.sql","path":"scripts/pending/0089_community_point_drop_drafts.sql","sha256":"31c4c82459d0ac4bae8c727d9ac1b0266974e8319c5b795a14cf9aff861a7fcc"};
const dropDraftSql=readFileSync(resolve(root,dropDraftCandidate.path),"utf8");
if(createHash("sha256").update(dropDraftSql).digest("hex")!==dropDraftCandidate.sha256||migrations.includes(dropDraftCandidate.name)||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE)\b/i.test(dropDraftSql.replace(/DELETE FROM community_point_drop_draft_quota WHERE[^;]*;/g,"")))throw new Error("dropDraftCandidate must remain exact additive SQL");
const dropDraftCandidateApplied=verifiedAdminOnlyStage(dropDraftCandidate,"CREATOR_POINT_DROP_DRAFT_READY",["TWITCH_MANAGED_BOT_POINT_DROP_READY", "TWITCH_MANAGED_BOT_POINT_DROP_STATUS_READY"]);
const dropRuntimeCandidate={"name":"0090_community_point_drop_sessions.sql","path":"scripts/pending/0090_community_point_drop_sessions.sql","sha256":"700af9e322771838ecc1c0bbb61a3eeac8e17850cf57e71b7f348f17c2404eff"};
const dropRuntimeSql=readFileSync(resolve(root,dropRuntimeCandidate.path),"utf8");
if(createHash("sha256").update(dropRuntimeSql).digest("hex")!==dropRuntimeCandidate.sha256||migrations.includes(dropRuntimeCandidate.name)||manualManifest.some(e=>e.name===dropRuntimeCandidate.name)||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE)\b/i.test(dropRuntimeSql)||((dropRuntimeSql.match(/INSERT INTO chatbot_loyalty_ledger/g)||[]).length!==1)||JSON.stringify(candidateManifest.find(e=>e.name===dropRuntimeCandidate.name))!==JSON.stringify(dropRuntimeCandidate)||activityConfig.vars?.TWITCH_MANAGED_BOT_POINT_DROP_READY!==undefined)throw new Error("0090 point drop runtime remains review-only with readiness absent");
const dropOverlayCandidate={"name":"0091_community_point_drop_overlay_grants.sql","path":"scripts/pending/0091_community_point_drop_overlay_grants.sql","sha256":"3b52cfc00b2b917de84f67b52969dd34cfabdde59e352f2439730b5fa200f687"};
const dropOverlaySql=readFileSync(resolve(root,dropOverlayCandidate.path),"utf8");
if(createHash("sha256").update(dropOverlaySql).digest("hex")!==dropOverlayCandidate.sha256||migrations.includes(dropOverlayCandidate.name)||manualManifest.some(e=>e.name===dropOverlayCandidate.name)||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(dropOverlaySql)||JSON.stringify(candidateManifest.find(e=>e.name===dropOverlayCandidate.name))!==JSON.stringify(dropOverlayCandidate)||activityConfig.vars?.TWITCH_MANAGED_BOT_POINT_DROP_OVERLAY_READY!==undefined)throw new Error("0091 point drop OBS grants remain review-only with readiness absent");
const dropPublicCandidate={"name":"0092_community_point_drop_public_grants.sql","path":"scripts/pending/0092_community_point_drop_public_grants.sql","sha256":"733e87819173f21fab2ec03ae1301af4c2d69cc1a655eea0ab73cc1052870bc2"};
const dropPublicSql=readFileSync(resolve(root,dropPublicCandidate.path),"utf8");
if(createHash("sha256").update(dropPublicSql).digest("hex")!==dropPublicCandidate.sha256||migrations.includes(dropPublicCandidate.name)||manualManifest.some(e=>e.name===dropPublicCandidate.name)||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(dropPublicSql)||JSON.stringify(candidateManifest.find(e=>e.name===dropPublicCandidate.name))!==JSON.stringify(dropPublicCandidate)||activityConfig.vars?.TWITCH_MANAGED_BOT_POINT_DROP_PUBLIC_READY!==undefined)throw new Error("0092 public point drop grants remain review-only with readiness absent");
const dropChatCandidate={"name":"0093_community_point_drop_chat_controls.sql","path":"scripts/pending/0093_community_point_drop_chat_controls.sql","sha256":"1a9f628dcb0e34dfe075cec05ab824cc7ed8e59554098c330e4dce653187e46a"};
const dropChatSql=readFileSync(resolve(root,dropChatCandidate.path),"utf8");
if(createHash("sha256").update(dropChatSql).digest("hex")!==dropChatCandidate.sha256||migrations.includes(dropChatCandidate.name)||manualManifest.some(e=>e.name===dropChatCandidate.name)||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(dropChatSql)||JSON.stringify(candidateManifest.find(e=>e.name===dropChatCandidate.name))!==JSON.stringify(dropChatCandidate)||(activityConfig.vars?.TWITCH_MANAGED_BOT_POINT_DROP_CHAT_CONTROL_READY!==undefined||activityConfig.vars?.TWITCH_MANAGED_BOT_POINT_DROP_STATUS_READY!==undefined))throw new Error("0093 point drop chat controls remain review-only with readiness absent");
const rewardWebCandidate={"name":"0094_community_reward_web_grants.sql","path":"scripts/pending/0094_community_reward_web_grants.sql","sha256":"05dd09876a96005e3b65a0070265787e276dcdf994e570e441172dd2829a7121"};
const rewardWebSql=readFileSync(resolve(root,rewardWebCandidate.path),"utf8");
if(createHash("sha256").update(rewardWebSql).digest("hex")!==rewardWebCandidate.sha256||migrations.includes(rewardWebCandidate.name)||manualManifest.some(e=>e.name===rewardWebCandidate.name)||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(rewardWebSql)||JSON.stringify(candidateManifest.find(e=>e.name===rewardWebCandidate.name))!==JSON.stringify(rewardWebCandidate)||activityConfig.vars?.TWITCH_MANAGED_BOT_REWARD_WEB_READY!==undefined)throw new Error("0094 reward web grants remain review-only with readiness absent");
const rewardCoverCandidate={"name":"0095_community_reward_web_covers.sql","path":"scripts/pending/0095_community_reward_web_covers.sql","sha256":"9536d59c331ee9a1372587d91917c23e11f5087be8f3b1d4bd2181635b847b1d"};
const rewardCoverSql=readFileSync(resolve(root,rewardCoverCandidate.path),"utf8");
if(createHash("sha256").update(rewardCoverSql).digest("hex")!==rewardCoverCandidate.sha256||migrations.includes(rewardCoverCandidate.name)||manualManifest.some(e=>e.name===rewardCoverCandidate.name)||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(rewardCoverSql)||JSON.stringify(candidateManifest.find(e=>e.name===rewardCoverCandidate.name))!==JSON.stringify(rewardCoverCandidate)||activityConfig.vars?.TWITCH_MANAGED_BOT_REWARD_WEB_COVER_READY!==undefined)throw new Error("0095 reward web covers remain review-only with readiness absent");





const rewardStatusCandidate={"name":"0096_chatbot_reward_self_status_index.sql","path":"scripts/pending/0096_chatbot_reward_self_status_index.sql","sha256":"0823497a0ee8a2d59052c81ec7fa7644a295c510a629e3f3e71af2531e98c674"};
const rewardStatusSql=readFileSync(resolve(root,rewardStatusCandidate.path),"utf8");
if(createHash("sha256").update(rewardStatusSql).digest("hex")!==rewardStatusCandidate.sha256||migrations.includes(rewardStatusCandidate.name)||manualManifest.some(e=>e.name===rewardStatusCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===rewardStatusCandidate.name))!==JSON.stringify(rewardStatusCandidate)||activityConfig.vars?.TWITCH_MANAGED_BOT_REWARD_STATUS_READY!==undefined||rewardStatusSql.split(";").map(s=>s.replace(/--[^\n]*/g,"").trim()).filter(Boolean).some(s=>!/^CREATE INDEX IF NOT EXISTS\b/i.test(s)))throw new Error("0096 reward self status remains review-only with readiness absent");
const viewerIdentityCandidate={"name":"0097_twitch_viewer_identity_sessions.sql","path":"scripts/pending/0097_twitch_viewer_identity_sessions.sql","sha256":"0cfe5ca82b98787e58aa9e4882f037ce2a84b5f0d7a3480c77e2a65d9fba0417"};
const viewerIdentitySql=readFileSync(resolve(root,viewerIdentityCandidate.path),"utf8");
if(createHash("sha256").update(viewerIdentitySql).digest("hex")!==viewerIdentityCandidate.sha256||migrations.includes(viewerIdentityCandidate.name)||manualManifest.some(e=>e.name===viewerIdentityCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===viewerIdentityCandidate.name))!==JSON.stringify(viewerIdentityCandidate)||["TWITCH_VIEWER_AUTH_READY","TWITCH_VIEWER_CLIENT_ID","TWITCH_VIEWER_CLIENT_SECRET","TWITCH_VIEWER_REDIRECTS","TWITCH_VIEWER_SESSION_KEY"].some(k=>activityConfig.vars?.[k]!==undefined)||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(viewerIdentitySql))throw new Error("0097 viewer identity remains review-only with readiness/credentials absent");
const viewerHistoryCandidate={"name":"0098_twitch_viewer_private_history_grants.sql","path":"scripts/pending/0098_twitch_viewer_private_history_grants.sql","sha256":"83293c04d212eaf8c362d49e1a37e95cb45bf3f0bdc80448109f9673979c68c4"};
const viewerHistorySql=readFileSync(resolve(root,viewerHistoryCandidate.path),"utf8");
if(createHash("sha256").update(viewerHistorySql).digest("hex")!==viewerHistoryCandidate.sha256||migrations.includes(viewerHistoryCandidate.name)||manualManifest.some(e=>e.name===viewerHistoryCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===viewerHistoryCandidate.name))!==JSON.stringify(viewerHistoryCandidate)||activityConfig.vars?.TWITCH_VIEWER_REWARD_HISTORY_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(viewerHistorySql))throw new Error("0098 viewer history remains review-only with readiness absent");
const viewerRedeemCandidate={"name":"0099_twitch_viewer_web_reward_redemption.sql","path":"scripts/pending/0099_twitch_viewer_web_reward_redemption.sql","sha256":"e093f3ceaf6c96de7de0574ec3ca56f8bcba7a711873be3442e66a2804188f0e"};
const viewerRedeemSql=readFileSync(resolve(root,viewerRedeemCandidate.path),"utf8");
if(createHash("sha256").update(viewerRedeemSql).digest("hex")!==viewerRedeemCandidate.sha256||migrations.includes(viewerRedeemCandidate.name)||manualManifest.some(e=>e.name===viewerRedeemCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===viewerRedeemCandidate.name))!==JSON.stringify(viewerRedeemCandidate)||activityConfig.vars?.TWITCH_VIEWER_WEB_REDEEM_READY!==undefined||/\b(?:DROP\s+(?:TABLE|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(viewerRedeemSql)||[...viewerRedeemSql.matchAll(/DROP\s+TRIGGER\s+IF\s+EXISTS\s+([a-z0-9_]+)/gi)].map(m=>m[1]).join(",")!=="chatbot_reward_reservation_guard_v2")throw new Error("0099 viewer web redeem remains exact review-only with readiness absent");
if(activityConfig.vars?.TWITCH_MANAGED_BOT_GIVEAWAY_READY!==undefined)throw new Error("Managed free giveaway remains independently disabled pending acceptance");
const queueMaintenanceCandidate={"name":"0100_community_queue_maintenance_audit.sql","path":"scripts/pending/0100_community_queue_maintenance_audit.sql","sha256":"31c4eb3b5b573ba2a2178d119d15b105ba05d669fb4301ce73531de3f5c58336"};
const queueMaintenanceSql=readFileSync(resolve(root,queueMaintenanceCandidate.path),"utf8");
if(createHash("sha256").update(queueMaintenanceSql).digest("hex")!==queueMaintenanceCandidate.sha256||migrations.includes(queueMaintenanceCandidate.name)||manualManifest.some(e=>e.name===queueMaintenanceCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===queueMaintenanceCandidate.name))!==JSON.stringify(queueMaintenanceCandidate)||activityConfig.vars?.TWITCH_MANAGED_BOT_QUEUE_MAINTENANCE_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(queueMaintenanceSql))throw new Error("0100 queue maintenance remains review-only with readiness absent");
const quizDraftCandidate={"name":"0101_community_quiz_drafts.sql","path":"scripts/pending/0101_community_quiz_drafts.sql","sha256":"c9f815bcae656dee3869622d1cd67f2e5d94d12f076d383b2057315d78f17b0a"};
const quizDraftSql=readFileSync(resolve(root,quizDraftCandidate.path),"utf8");
if(createHash("sha256").update(quizDraftSql).digest("hex")!==quizDraftCandidate.sha256||migrations.includes(quizDraftCandidate.name)||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(quizDraftSql))throw new Error("quizDraftCandidate must remain exact additive SQL");
const quizDraftCandidateApplied=verifiedAdminOnlyStage(quizDraftCandidate,"CREATOR_QUIZ_DRAFT_READY",["CREATOR_QUIZ_SESSION_READY", "CREATOR_QUIZ_ANSWER_READY", "CREATOR_QUIZ_PUBLIC_READY", "CREATOR_QUIZ_OVERLAY_READY"]);
const quizSessionCandidate={"name":"0102_community_quiz_sessions.sql","path":"scripts/pending/0102_community_quiz_sessions.sql","sha256":"4831c037ca8fc7372883be840f13030f81e83982034962cee78c5b76bc4ed337"};
const quizSessionSql=readFileSync(resolve(root,quizSessionCandidate.path),"utf8");
if(createHash("sha256").update(quizSessionSql).digest("hex")!==quizSessionCandidate.sha256||migrations.includes(quizSessionCandidate.name)||manualManifest.some(e=>e.name===quizSessionCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===quizSessionCandidate.name))!==JSON.stringify(quizSessionCandidate)||activityConfig.vars?.CREATOR_QUIZ_SESSION_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(quizSessionSql))throw new Error("0102 local quiz sessions remain review-only with readiness absent");
const quizAnswerCandidate={"name":"0103_community_quiz_answers.sql","path":"scripts/pending/0103_community_quiz_answers.sql","sha256":"996d1281803778481a22267c90e7d434fc9af326e6115a39a1871a740bdc7122"};
const quizAnswerSql=readFileSync(resolve(root,quizAnswerCandidate.path),"utf8");
if(createHash("sha256").update(quizAnswerSql).digest("hex")!==quizAnswerCandidate.sha256||migrations.includes(quizAnswerCandidate.name)||manualManifest.some(e=>e.name===quizAnswerCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===quizAnswerCandidate.name))!==JSON.stringify(quizAnswerCandidate)||activityConfig.vars?.CREATOR_QUIZ_ANSWER_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(quizAnswerSql))throw new Error("0103 signed free quiz answers remain review-only with readiness absent");
const quizPublicCandidate={"name":"0104_community_quiz_public_grants.sql","path":"scripts/pending/0104_community_quiz_public_grants.sql","sha256":"efd4dbfeb0580e33d0dd49f1b5c6142ba92c339e620d3d3d275f1e32c7ff4b2b"};
const quizPublicSql=readFileSync(resolve(root,quizPublicCandidate.path),"utf8");
if(createHash("sha256").update(quizPublicSql).digest("hex")!==quizPublicCandidate.sha256||migrations.includes(quizPublicCandidate.name)||manualManifest.some(e=>e.name===quizPublicCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===quizPublicCandidate.name))!==JSON.stringify(quizPublicCandidate)||activityConfig.vars?.CREATOR_QUIZ_PUBLIC_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(quizPublicSql))throw new Error("0104 quiz public grants remain review-only with readiness absent");
const quizOverlayCandidate={"name":"0105_community_quiz_overlay_grants.sql","path":"scripts/pending/0105_community_quiz_overlay_grants.sql","sha256":"6f6da1f315f864d623922b4071a3830cd57dcebbb612acd545aff2d4c4fdb678"};
const quizOverlaySql=readFileSync(resolve(root,quizOverlayCandidate.path),"utf8");
if(createHash("sha256").update(quizOverlaySql).digest("hex")!==quizOverlayCandidate.sha256||migrations.includes(quizOverlayCandidate.name)||manualManifest.some(e=>e.name===quizOverlayCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===quizOverlayCandidate.name))!==JSON.stringify(quizOverlayCandidate)||activityConfig.vars?.CREATOR_QUIZ_OVERLAY_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(quizOverlaySql))throw new Error("0105 quiz overlay grants remain review-only with readiness absent");
const roundAuthoringCandidate={"name":"0106_community_round_authoring_audit.sql","path":"scripts/pending/0106_community_round_authoring_audit.sql","sha256":"a7dfc3be8c56b4d4305338edd17128b6a2e416d836100e5cb5db98db6f2d9508"};
const roundAuthoringSql=readFileSync(resolve(root,roundAuthoringCandidate.path),"utf8");
if(createHash("sha256").update(roundAuthoringSql).digest("hex")!==roundAuthoringCandidate.sha256||migrations.includes(roundAuthoringCandidate.name)||manualManifest.some(e=>e.name===roundAuthoringCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===roundAuthoringCandidate.name))!==JSON.stringify(roundAuthoringCandidate)||activityConfig.vars?.CREATOR_COMMUNITY_ROUND_AUTHORING_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(roundAuthoringSql))throw new Error("0106 community round authoring audit remain review-only with readiness absent");
const giveawayDrawCandidate={"name":"0107_community_giveaway_managed_draws.sql","path":"scripts/pending/0107_community_giveaway_managed_draws.sql","sha256":"fd5a1a9e813987b0356494d8fb3f8756d5ffc770ea8ae993b221694ebb574064"};
const giveawayDrawSql=readFileSync(resolve(root,giveawayDrawCandidate.path),"utf8");
if(createHash("sha256").update(giveawayDrawSql).digest("hex")!==giveawayDrawCandidate.sha256||migrations.includes(giveawayDrawCandidate.name)||manualManifest.some(e=>e.name===giveawayDrawCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===giveawayDrawCandidate.name))!==JSON.stringify(giveawayDrawCandidate)||activityConfig.vars?.CREATOR_COMMUNITY_GIVEAWAY_DRAW_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(giveawayDrawSql))throw new Error("0107 private managed giveaway draw remain review-only with readiness absent");
const giveawayPublicCandidate={"name":"0108_community_giveaway_public_grants.sql","path":"scripts/pending/0108_community_giveaway_public_grants.sql","sha256":"d9144b7a0bc1b0bc31b23250173c65aa2705eff35338e506bc337d79d36494da"};
const giveawayPublicSql=readFileSync(resolve(root,giveawayPublicCandidate.path),"utf8");
if(createHash("sha256").update(giveawayPublicSql).digest("hex")!==giveawayPublicCandidate.sha256||migrations.includes(giveawayPublicCandidate.name)||manualManifest.some(e=>e.name===giveawayPublicCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===giveawayPublicCandidate.name))!==JSON.stringify(giveawayPublicCandidate)||activityConfig.vars?.CREATOR_COMMUNITY_GIVEAWAY_PUBLIC_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(giveawayPublicSql))throw new Error("0108 anonymous giveaway public grant remain review-only with readiness absent");
const giveawayOverlayCandidate={"name":"0109_community_giveaway_overlay_grants.sql","path":"scripts/pending/0109_community_giveaway_overlay_grants.sql","sha256":"b71277508be9367a13254dc080a30e51c1b63303c58e3fa60df0b333e1ad1bb9"};
const giveawayOverlaySql=readFileSync(resolve(root,giveawayOverlayCandidate.path),"utf8");
if(createHash("sha256").update(giveawayOverlaySql).digest("hex")!==giveawayOverlayCandidate.sha256||migrations.includes(giveawayOverlayCandidate.name)||manualManifest.some(e=>e.name===giveawayOverlayCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===giveawayOverlayCandidate.name))!==JSON.stringify(giveawayOverlayCandidate)||activityConfig.vars?.CREATOR_COMMUNITY_GIVEAWAY_OVERLAY_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(giveawayOverlaySql))throw new Error("0109 anonymous giveaway OBS grant remain review-only with readiness absent");
const pollDraftCandidate={"name":"0110_community_poll_drafts.sql","path":"scripts/pending/0110_community_poll_drafts.sql","sha256":"05b6e63daf696fd3bfb296ed0e1cdea9115875228bdb8ba388827f06781eadce"};
const pollDraftSql=readFileSync(resolve(root,pollDraftCandidate.path),"utf8");
if(createHash("sha256").update(pollDraftSql).digest("hex")!==pollDraftCandidate.sha256||migrations.includes(pollDraftCandidate.name)||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(pollDraftSql))throw new Error("pollDraftCandidate must remain exact additive SQL");
const pollDraftCandidateApplied=verifiedAdminOnlyStage(pollDraftCandidate,"CREATOR_POLL_DRAFT_READY",["CREATOR_POLL_SESSION_READY", "CREATOR_POLL_VOTE_READY", "CREATOR_POLL_PUBLIC_READY", "CREATOR_POLL_OVERLAY_READY"]);
const pollSessionCandidate={"name":"0111_community_poll_sessions.sql","path":"scripts/pending/0111_community_poll_sessions.sql","sha256":"0d5028dd9011cdaf0a0721a5222a392b14c858fb6fec74f16d4d27a2eab7f8a6"};
const pollSessionSql=readFileSync(resolve(root,pollSessionCandidate.path),"utf8");
if(createHash("sha256").update(pollSessionSql).digest("hex")!==pollSessionCandidate.sha256||migrations.includes(pollSessionCandidate.name)||manualManifest.some(e=>e.name===pollSessionCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===pollSessionCandidate.name))!==JSON.stringify(pollSessionCandidate)||activityConfig.vars?.CREATOR_POLL_SESSION_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(pollSessionSql))throw new Error("0102 local poll sessions remain review-only with readiness absent");
const pollVoteCandidate={"name":"0112_community_poll_votes.sql","path":"scripts/pending/0112_community_poll_votes.sql","sha256":"46226dee344ae88cccccc354b0de18d50f937337d8f1a208068422df1d03397b"};
const pollVoteSql=readFileSync(resolve(root,pollVoteCandidate.path),"utf8");
if(createHash("sha256").update(pollVoteSql).digest("hex")!==pollVoteCandidate.sha256||migrations.includes(pollVoteCandidate.name)||manualManifest.some(e=>e.name===pollVoteCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===pollVoteCandidate.name))!==JSON.stringify(pollVoteCandidate)||activityConfig.vars?.CREATOR_POLL_VOTE_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(pollVoteSql))throw new Error("0103 signed free poll votes remain review-only with readiness absent");
const pollPublicCandidate={"name":"0113_community_poll_public_grants.sql","path":"scripts/pending/0113_community_poll_public_grants.sql","sha256":"8e9d1b4a72fd235de3e6297d067a0553a6b1d581075fd2dc886b0eddf563e968"};
const pollPublicSql=readFileSync(resolve(root,pollPublicCandidate.path),"utf8");
if(createHash("sha256").update(pollPublicSql).digest("hex")!==pollPublicCandidate.sha256||migrations.includes(pollPublicCandidate.name)||manualManifest.some(e=>e.name===pollPublicCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===pollPublicCandidate.name))!==JSON.stringify(pollPublicCandidate)||activityConfig.vars?.CREATOR_POLL_PUBLIC_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(pollPublicSql))throw new Error("0104 poll public grants remain review-only with readiness absent");
const pollOverlayCandidate={"name":"0114_community_poll_overlay_grants.sql","path":"scripts/pending/0114_community_poll_overlay_grants.sql","sha256":"5bc3685a553b8bc8934e50e5cb8d41bfa34c60f1d51543ea120d243dade8c668"};
const pollOverlaySql=readFileSync(resolve(root,pollOverlayCandidate.path),"utf8");
if(createHash("sha256").update(pollOverlaySql).digest("hex")!==pollOverlayCandidate.sha256||migrations.includes(pollOverlayCandidate.name)||manualManifest.some(e=>e.name===pollOverlayCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===pollOverlayCandidate.name))!==JSON.stringify(pollOverlayCandidate)||activityConfig.vars?.CREATOR_POLL_OVERLAY_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(pollOverlaySql))throw new Error("0105 poll overlay grants remain review-only with readiness absent");
const visualChoiceCandidate={"name":"0115_community_visual_choice_audit.sql","path":"scripts/pending/0115_community_visual_choice_audit.sql","sha256":"16dc60ce2d0051af16fa4e198a493f0b6a8f91b0254d96ad693392396bcdccd6"};
const visualChoiceSql=readFileSync(resolve(root,visualChoiceCandidate.path),"utf8");
if(createHash("sha256").update(visualChoiceSql).digest("hex")!==visualChoiceCandidate.sha256||migrations.includes(visualChoiceCandidate.name)||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(visualChoiceSql))throw new Error("visualChoiceCandidate must remain exact additive SQL");
const visualChoiceCandidateApplied=verifiedAdminOnlyStage(visualChoiceCandidate,"CREATOR_VISUAL_CHOICE_READY",[]);
const mediaRequestCatalogCandidate={"name":"0116_community_media_request_catalog.sql","path":"scripts/pending/0116_community_media_request_catalog.sql","sha256":"e001b5562c29355b6d949f7f083c47f1f5d1e06c8d1fe5d15daaab52dd458aef"};
const mediaRequestCatalogSql=readFileSync(resolve(root,mediaRequestCatalogCandidate.path),"utf8");
if(createHash("sha256").update(mediaRequestCatalogSql).digest("hex")!==mediaRequestCatalogCandidate.sha256||migrations.includes(mediaRequestCatalogCandidate.name)||manualManifest.some(e=>e.name===mediaRequestCatalogCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===mediaRequestCatalogCandidate.name))!==JSON.stringify(mediaRequestCatalogCandidate)||activityConfig.vars?.CREATOR_MEDIA_REQUEST_CATALOG_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(mediaRequestCatalogSql))throw new Error("0101 private poll drafts remain review-only with readiness absent");
const mediaRequestsCandidate={"name":"0117_community_media_requests.sql","path":"scripts/pending/0117_community_media_requests.sql","sha256":"973201e7f1372b36683c0ebdddf5eb879d8c02645ae361d375c8f4ab28fdd8c8"};
const mediaRequestsSql=readFileSync(resolve(root,mediaRequestsCandidate.path),"utf8");
if(createHash("sha256").update(mediaRequestsSql).digest("hex")!==mediaRequestsCandidate.sha256||migrations.includes(mediaRequestsCandidate.name)||manualManifest.some(e=>e.name===mediaRequestsCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===mediaRequestsCandidate.name))!==JSON.stringify(mediaRequestsCandidate)||activityConfig.vars?.CREATOR_MEDIA_REQUEST_CHAT_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(mediaRequestsSql))throw new Error("0101 private poll drafts remain review-only with readiness absent");
const mediaReviewsCandidate={"name":"0118_community_media_request_reviews.sql","path":"scripts/pending/0118_community_media_request_reviews.sql","sha256":"b85cd242c108bc8ae0010e7aadc055a4affd228d82582adf3032527837078990"};
const mediaReviewsSql=readFileSync(resolve(root,mediaReviewsCandidate.path),"utf8");
if(createHash("sha256").update(mediaReviewsSql).digest("hex")!==mediaReviewsCandidate.sha256||migrations.includes(mediaReviewsCandidate.name)||manualManifest.some(e=>e.name===mediaReviewsCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===mediaReviewsCandidate.name))!==JSON.stringify(mediaReviewsCandidate)||activityConfig.vars?.CREATOR_MEDIA_REQUEST_REVIEW_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(mediaReviewsSql))throw new Error("0101 private poll drafts remain review-only with readiness absent");
const mediaPlaybackCandidate={"name":"0119_community_media_playback_grants.sql","path":"scripts/pending/0119_community_media_playback_grants.sql","sha256":"0f451de89834ba37d4734a418044ba9ce7c7069204078cccbec6a5c132683813"};
const mediaPlaybackSql=readFileSync(resolve(root,mediaPlaybackCandidate.path),"utf8");
if(createHash("sha256").update(mediaPlaybackSql).digest("hex")!==mediaPlaybackCandidate.sha256||migrations.includes(mediaPlaybackCandidate.name)||manualManifest.some(e=>e.name===mediaPlaybackCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===mediaPlaybackCandidate.name))!==JSON.stringify(mediaPlaybackCandidate)||activityConfig.vars?.CREATOR_MEDIA_PLAYBACK_GRANT_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(mediaPlaybackSql))throw new Error("0101 private poll drafts remain review-only with readiness absent");
const mediaPlaybackUsageCandidate={"name":"0120_community_media_playback_usage.sql","path":"scripts/pending/0120_community_media_playback_usage.sql","sha256":"303ecedc65d23e2992e19d88440b2ca91b844eed98e0cf5de09e46421fae7a6a"};
const mediaPlaybackUsageSql=readFileSync(resolve(root,mediaPlaybackUsageCandidate.path),"utf8");
if(createHash("sha256").update(mediaPlaybackUsageSql).digest("hex")!==mediaPlaybackUsageCandidate.sha256||migrations.includes(mediaPlaybackUsageCandidate.name)||manualManifest.some(e=>e.name===mediaPlaybackUsageCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===mediaPlaybackUsageCandidate.name))!==JSON.stringify(mediaPlaybackUsageCandidate)||activityConfig.vars?.CREATOR_MEDIA_PLAYBACK_STREAM_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(mediaPlaybackUsageSql))throw new Error("0101 private poll drafts remain review-only with readiness absent");
const mediaOBSCandidate={"name":"0121_community_media_obs_grants.sql","path":"scripts/pending/0121_community_media_obs_grants.sql","sha256":"c9e1274fd91cfed114dd57a9b0b8eb72f69968f8b419438406b1d98b3d6c63b8"};
const mediaOBSSql=readFileSync(resolve(root,mediaOBSCandidate.path),"utf8");
if(createHash("sha256").update(mediaOBSSql).digest("hex")!==mediaOBSCandidate.sha256||migrations.includes(mediaOBSCandidate.name)||manualManifest.some(e=>e.name===mediaOBSCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===mediaOBSCandidate.name))!==JSON.stringify(mediaOBSCandidate)||activityConfig.vars?.CREATOR_MEDIA_OBS_GRANT_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(mediaOBSSql))throw new Error("0101 private poll drafts remain review-only with readiness absent");
const mediaTransportCandidate={"name":"0122_community_media_obs_transport.sql","path":"scripts/pending/0122_community_media_obs_transport.sql","sha256":"a788e456eb18290f52c7e0f90e9625c2e7ec537a7f326df08e2f56fbf2bbdb75"};
const mediaTransportSql=readFileSync(resolve(root,mediaTransportCandidate.path),"utf8");
if(createHash("sha256").update(mediaTransportSql).digest("hex")!==mediaTransportCandidate.sha256||migrations.includes(mediaTransportCandidate.name)||manualManifest.some(e=>e.name===mediaTransportCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===mediaTransportCandidate.name))!==JSON.stringify(mediaTransportCandidate)||activityConfig.vars?.CREATOR_MEDIA_OBS_TRANSPORT_READY!==undefined||activityConfig.vars?.CREATOR_MEDIA_OBS_STREAM_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(mediaTransportSql))throw new Error("0101 private poll drafts remain review-only with readiness absent");
const mediaPriorityCandidate={"name":"0123_community_media_queue_priorities.sql","path":"scripts/pending/0123_community_media_queue_priorities.sql","sha256":"fc6f65e265a16c088cb0cb5df3e874e8a202ebe9fad05d17febf7c53428c73a1"};
const mediaPrioritySql=readFileSync(resolve(root,mediaPriorityCandidate.path),"utf8");
if(createHash("sha256").update(mediaPrioritySql).digest("hex")!==mediaPriorityCandidate.sha256||migrations.includes(mediaPriorityCandidate.name)||manualManifest.some(e=>e.name===mediaPriorityCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===mediaPriorityCandidate.name))!==JSON.stringify(mediaPriorityCandidate)||activityConfig.vars?.CREATOR_MEDIA_QUEUE_PRIORITY_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(mediaPrioritySql))throw new Error("0123 private media priorities remain review-only with readiness absent");
const mediaQueuePublicCandidate={"name":"0124_community_media_queue_public_grants.sql","path":"scripts/pending/0124_community_media_queue_public_grants.sql","sha256":"8cb330df223e34493e8014f26af192a8650cd4e67369d7ce9b2b4b2c63621270"};
const mediaQueuePublicSql=readFileSync(resolve(root,mediaQueuePublicCandidate.path),"utf8");
if(createHash("sha256").update(mediaQueuePublicSql).digest("hex")!==mediaQueuePublicCandidate.sha256||migrations.includes(mediaQueuePublicCandidate.name)||manualManifest.some(e=>e.name===mediaQueuePublicCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===mediaQueuePublicCandidate.name))!==JSON.stringify(mediaQueuePublicCandidate)||activityConfig.vars?.CREATOR_MEDIA_QUEUE_PUBLIC_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(mediaQueuePublicSql))throw new Error("0124 public queue metadata grants remain review-only with readiness absent");
const mediaOBSReportCandidate={"name":"0125_community_media_obs_reports.sql","path":"scripts/pending/0125_community_media_obs_reports.sql","sha256":"05f6d0f8919203ae891e53747af6732abd55687e3cec75a627bcc01c9eca3eeb"};
const mediaOBSReportSql=readFileSync(resolve(root,mediaOBSReportCandidate.path),"utf8");
if(createHash("sha256").update(mediaOBSReportSql).digest("hex")!==mediaOBSReportCandidate.sha256||migrations.includes(mediaOBSReportCandidate.name)||manualManifest.some(e=>e.name===mediaOBSReportCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===mediaOBSReportCandidate.name))!==JSON.stringify(mediaOBSReportCandidate)||activityConfig.vars?.CREATOR_MEDIA_OBS_REPORT_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(mediaOBSReportSql))throw new Error("0125 private OBS reports remain review-only with readiness absent");
const mediaNowPlayingCandidate={"name":"0126_community_media_now_playing_grants.sql","path":"scripts/pending/0126_community_media_now_playing_grants.sql","sha256":"386ed6bf46200d2441833e9be863dfed7de87f3989e5631833e4fdbfdd625caa"};
const mediaNowPlayingSql=readFileSync(resolve(root,mediaNowPlayingCandidate.path),"utf8");
if(createHash("sha256").update(mediaNowPlayingSql).digest("hex")!==mediaNowPlayingCandidate.sha256||migrations.includes(mediaNowPlayingCandidate.name)||manualManifest.some(e=>e.name===mediaNowPlayingCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===mediaNowPlayingCandidate.name))!==JSON.stringify(mediaNowPlayingCandidate)||activityConfig.vars?.CREATOR_MEDIA_NOW_PLAYING_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(mediaNowPlayingSql))throw new Error("0126 public now-playing metadata grants remain review-only with readiness absent");
const ttsProfileDraftCandidate={"name":"0127_community_tts_profile_drafts.sql","path":"scripts/pending/0127_community_tts_profile_drafts.sql","sha256":"16bd57b1e017a0cdf2931879117e0d08368ebb9ee32f4694ecadb5c48402e98e"};
const ttsProfileDraftSql=readFileSync(resolve(root,ttsProfileDraftCandidate.path),"utf8");
if(createHash("sha256").update(ttsProfileDraftSql).digest("hex")!==ttsProfileDraftCandidate.sha256||migrations.includes(ttsProfileDraftCandidate.name)||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(ttsProfileDraftSql))throw new Error("ttsProfileDraftCandidate must remain exact additive SQL");
const ttsProfileDraftCandidateApplied=verifiedAdminOnlyStage(ttsProfileDraftCandidate,"CREATOR_TTS_DRAFT_READY",["CREATOR_TTS_ADMISSION_READY", "CREATOR_TTS_COMMAND_CANDIDATE_READY", "CREATOR_TTS_REVIEW_READY", "CREATOR_TTS_SPEECH_GRANT_READY", "CREATOR_TTS_SPEECH_CLAIM_READY", "CREATOR_TTS_SPEECH_TRANSPORT_READY"]);
const ttsAdmissionCandidate={"name":"0128_community_tts_admission_grants.sql","path":"scripts/pending/0128_community_tts_admission_grants.sql","sha256":"e4aa794bf52813fb7267dcd8262548b9a49eb80a31bb0fa1463cd6743609c8d9"};
const ttsAdmissionSql=readFileSync(resolve(root,ttsAdmissionCandidate.path),"utf8");
if(createHash("sha256").update(ttsAdmissionSql).digest("hex")!==ttsAdmissionCandidate.sha256||migrations.includes(ttsAdmissionCandidate.name)||manualManifest.some(e=>e.name===ttsAdmissionCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===ttsAdmissionCandidate.name))!==JSON.stringify(ttsAdmissionCandidate)||activityConfig.vars?.CREATOR_TTS_ADMISSION_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(ttsAdmissionSql))throw new Error("0128 private TTS admission grants remain review-only with readiness absent");
const ttsCandidatesCandidate={"name":"0129_community_tts_candidates.sql","path":"scripts/pending/0129_community_tts_candidates.sql","sha256":"87d8c68518e596f66afe06938b04be0e30e543383a6c82077453bb7e0d8f84e1"};
const ttsCandidatesSql=readFileSync(resolve(root,ttsCandidatesCandidate.path),"utf8");
if(createHash("sha256").update(ttsCandidatesSql).digest("hex")!==ttsCandidatesCandidate.sha256||migrations.includes(ttsCandidatesCandidate.name)||manualManifest.some(e=>e.name===ttsCandidatesCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===ttsCandidatesCandidate.name))!==JSON.stringify(ttsCandidatesCandidate)||activityConfig.vars?.CREATOR_TTS_COMMAND_CANDIDATE_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(ttsCandidatesSql))throw new Error("0129 private TTS command candidates remain review-only with readiness absent");
const ttsReviewCandidate={"name":"0130_community_tts_candidate_reviews.sql","path":"scripts/pending/0130_community_tts_candidate_reviews.sql","sha256":"b1cdcd667f482895a72406274c25885515a89e47f57739b62ccf337438ca76e1"};
const ttsReviewSql=readFileSync(resolve(root,ttsReviewCandidate.path),"utf8");
if(createHash("sha256").update(ttsReviewSql).digest("hex")!==ttsReviewCandidate.sha256||migrations.includes(ttsReviewCandidate.name)||manualManifest.some(e=>e.name===ttsReviewCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===ttsReviewCandidate.name))!==JSON.stringify(ttsReviewCandidate)||activityConfig.vars?.CREATOR_TTS_REVIEW_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(ttsReviewSql))throw new Error("0130 private TTS candidate reviews remain review-only with readiness absent");
const ttsSpeechGrantCandidate={"name":"0131_community_tts_speech_grants.sql","path":"scripts/pending/0131_community_tts_speech_grants.sql","sha256":"fc23c47ccbcdb477bfc9ac164ab858dcf7f613527713a27a3b9f540312b6222b"};
const ttsSpeechGrantSql=readFileSync(resolve(root,ttsSpeechGrantCandidate.path),"utf8");
if(createHash("sha256").update(ttsSpeechGrantSql).digest("hex")!==ttsSpeechGrantCandidate.sha256||migrations.includes(ttsSpeechGrantCandidate.name)||manualManifest.some(e=>e.name===ttsSpeechGrantCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===ttsSpeechGrantCandidate.name))!==JSON.stringify(ttsSpeechGrantCandidate)||activityConfig.vars?.CREATOR_TTS_SPEECH_GRANT_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(ttsSpeechGrantSql))throw new Error("0131 explicit TTS speech preparation remain review-only with readiness absent");
const ttsSpeechClaimCandidate={"name":"0132_community_tts_speech_claims.sql","path":"scripts/pending/0132_community_tts_speech_claims.sql","sha256":"6bd5d8cbf60de553c7a43b0270244541e69c3d82ef5db34b4c90b5fe9d205825"};
const ttsSpeechClaimSql=readFileSync(resolve(root,ttsSpeechClaimCandidate.path),"utf8");
if(createHash("sha256").update(ttsSpeechClaimSql).digest("hex")!==ttsSpeechClaimCandidate.sha256||migrations.includes(ttsSpeechClaimCandidate.name)||manualManifest.some(e=>e.name===ttsSpeechClaimCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===ttsSpeechClaimCandidate.name))!==JSON.stringify(ttsSpeechClaimCandidate)||activityConfig.vars?.CREATOR_TTS_SPEECH_CLAIM_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(ttsSpeechClaimSql))throw new Error("0132 one-shot TTS speech claim remain review-only with readiness absent");
const ttsSpeechTransportCandidate={"name":"0133_community_tts_speech_transport.sql","path":"scripts/pending/0133_community_tts_speech_transport.sql","sha256":"186dd138fa3bccaf12704c6054026f91f2af56c6eb9ed4ff4a01d626090b80cd"};
const ttsSpeechTransportSql=readFileSync(resolve(root,ttsSpeechTransportCandidate.path),"utf8");
if(createHash("sha256").update(ttsSpeechTransportSql).digest("hex")!==ttsSpeechTransportCandidate.sha256||migrations.includes(ttsSpeechTransportCandidate.name)||manualManifest.some(e=>e.name===ttsSpeechTransportCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===ttsSpeechTransportCandidate.name))!==JSON.stringify(ttsSpeechTransportCandidate)||activityConfig.vars?.CREATOR_TTS_SPEECH_TRANSPORT_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(ttsSpeechTransportSql))throw new Error("0133 one-shot TTS speech claim remain review-only with readiness absent");
const subathonClockCandidate={"name":"0134_community_subathon_clock.sql","path":"scripts/pending/0134_community_subathon_clock.sql","sha256":"b7efe53a529bf2ced4f1e23295e81392b828034ac6f99d203927aafdc5067bf3"};
const subathonClockSql=readFileSync(resolve(root,subathonClockCandidate.path),"utf8");
if(createHash("sha256").update(subathonClockSql).digest("hex")!==subathonClockCandidate.sha256||migrations.includes(subathonClockCandidate.name)||manualManifest.some(e=>e.name===subathonClockCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===subathonClockCandidate.name))!==JSON.stringify(subathonClockCandidate)||activityConfig.vars?.CREATOR_SUBATHON_CLOCK_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(subathonClockSql))throw new Error("0134 private manual subathon clock remains review-only with readiness absent");
const subathonOBSCandidate={"name":"0135_community_subathon_obs_grants.sql","path":"scripts/pending/0135_community_subathon_obs_grants.sql","sha256":"05b8d209dbc6f69d243c1fbae9953383bfd06c79537ee8e0d58bc230f4f6353a"};
const subathonOBSSql=readFileSync(resolve(root,subathonOBSCandidate.path),"utf8");
if(createHash("sha256").update(subathonOBSSql).digest("hex")!==subathonOBSCandidate.sha256||migrations.includes(subathonOBSCandidate.name)||manualManifest.some(e=>e.name===subathonOBSCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===subathonOBSCandidate.name))!==JSON.stringify(subathonOBSCandidate)||activityConfig.vars?.CREATOR_SUBATHON_OBS_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(subathonOBSSql))throw new Error("0135 exact-run subathon OBS consent remains review-only with readiness absent");
const subathonEventCandidates=[{"name":"0136_community_subathon_event_grants.sql","path":"scripts/pending/0136_community_subathon_event_grants.sql","sha256":"f0cc10161fdbfb311ca65a0dd683e6762e8294aeecd06d3e192a6f954a0c6a25"},{"name":"0137_community_subathon_event_receipts.sql","path":"scripts/pending/0137_community_subathon_event_receipts.sql","sha256":"a596c36116aacf4a51ee4d0cd8ebefc7cecee16b1ac7c0c10bb58c576fca6175"}];
for(const e of subathonEventCandidates){const sql=readFileSync(resolve(root,e.path),"utf8");if(createHash("sha256").update(sql).digest("hex")!==e.sha256||migrations.includes(e.name)||manualManifest.some(x=>x.name===e.name)||JSON.stringify(candidateManifest.find(x=>x.name===e.name))!==JSON.stringify(e)||activityConfig.vars?.CREATOR_SUBATHON_EVENT_READY!==undefined||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(sql))throw new Error("0136/0137 subathon event consent and receipt remain review-only with readiness absent");}
const managedProviderSourceCandidate={"name":"0138_twitch_managed_provider_source_attempts.sql","path":"scripts/pending/0138_twitch_managed_provider_source_attempts.sql","sha256":"3991d1433520fc57fba381dcbc9a5812668e00bcf8f4d9f648e97fccc79b07c5"};
const managedProviderSourceSql=readFileSync(resolve(root,managedProviderSourceCandidate.path),"utf8");
// Only exact reviewed DELETEs within the terminal-state trigger may remove
// the single derived managed shadow after an explicitly confirmed cleanup.
// Application of this migration itself creates objects only.
const managedProviderSourceOtherSql=managedProviderSourceSql.replaceAll(" DELETE FROM chatbot_provider_event_subscriptions WHERE NEW.state='deleted' AND site_id=NEW.site_id AND event_type=NEW.event_type AND generation=NEW.attempt_id AND callback=NEW.callback AND provider_subscription_id=NEW.create_id;","").replaceAll(" DELETE FROM chatbot_provider_aggregate_subscriptions WHERE NEW.state='deleted' AND site_id=NEW.site_id AND event_type=NEW.event_type AND generation=NEW.attempt_id AND callback=NEW.callback AND provider_subscription_id=NEW.create_id;","");
if(createHash("sha256").update(managedProviderSourceSql).digest("hex")!==managedProviderSourceCandidate.sha256||migrations.includes(managedProviderSourceCandidate.name)||JSON.stringify(manualManifest.find(x=>x.name===managedProviderSourceCandidate.name))!==JSON.stringify(managedProviderSourceCandidate)||candidateManifest.some(x=>x.name===managedProviderSourceCandidate.name)||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i.test(managedProviderSourceOtherSql))throw new Error("0138 managed provider source correlation must remain exact applied manual-only");
const managedProviderProof=readFileSync(resolve(root,"scripts/d1/managed-provider-overlay-alerts-acceptance.json"),"utf8");
if(createHash("sha256").update(managedProviderProof).digest("hex")!=="734701316629a1a68c169b52601ec7a5fff7d3ee3c15d0e678136ba94926a79f")throw new Error("Managed provider OBS schema promotion requires exact acceptance evidence");
const managedProviderAcceptance=JSON.parse(managedProviderProof);
for(const entry of [managedProviderSourceCandidate,managedOverlayAlertCandidate]){
 if(managedProviderAcceptance.migrationSha256[entry.name]!==entry.sha256)throw new Error("Managed provider migration acceptance mismatch");
 expectedNames.push(entry.name);expectedPaths.set(entry.name,entry.path);
}
if(!["TWITCH_MANAGED_PROVIDER_SOURCE_READY","TWITCH_MANAGED_PROVIDER_OVERLAY_READY"].every(k=>activityConfig.vars?.[k]==="enabled")||managedProviderAcceptance.objects.length!==13||managedProviderAcceptance.ledgerAfter!==92||managedProviderAcceptance.newRowsAtReadback!==0||!managedProviderAcceptance.explicitPerSourceAlertConsent||!managedProviderAcceptance.existingDataUnchanged||!managedProviderAcceptance.recoveryPointVerified)throw new Error("Managed provider alerts require exact verified promotion and explicit per-source consent");
const raidCandidate={"name":"0141_managed_raid_source_and_overlay.sql","path":"scripts/pending/0141_managed_raid_source_and_overlay.sql","sha256":"c1d7891b382599a304b3d7fd9111e7d7b2a853df1fe1625a196eff1d4951dff8"};
const raidProof=readFileSync(resolve(root,"scripts/d1/managed-raid-source-overlay-acceptance.json"),"utf8");
const raidAcceptance=JSON.parse(raidProof);
if(createHash("sha256").update(raidProof).digest("hex")!=="b58db4768e1047166f44d74b23d3cab4f8259715a55a4bc91b2a66334aa0f5f2"||createHash("sha256").update(readFileSync(resolve(root,raidCandidate.path))).digest("hex")!==raidCandidate.sha256||JSON.stringify(manualManifest.find(e=>e.name===raidCandidate.name))!==JSON.stringify(raidCandidate)||candidateManifest.some(e=>e.name===raidCandidate.name)||migrations.includes(raidCandidate.name)||activityConfig.vars?.TWITCH_MANAGED_PROVIDER_RAID_READY!=="enabled"||raidAcceptance.migrationSha256!==raidCandidate.sha256||raidAcceptance.objects.length!==10||raidAcceptance.ledgerAfter!==93||raidAcceptance.newRowsAtReadback!==0||raidAcceptance.existingMatchedAndEnabledGrants!==4||!raidAcceptance.existingDataUnchanged||!raidAcceptance.recoveryPointVerified||raidAcceptance.additionalOAuthScopes.length!==0||!raidAcceptance.explicitPerSourceAlertConsent)throw new Error("0141 managed raid requires exact verified manual-only migration and explicit separate readiness");
expectedNames.push(raidCandidate.name);expectedPaths.set(raidCandidate.name,raidCandidate.path);
const visualCandidate={"name":"0142_managed_obs_visual_presets.sql","path":"scripts/pending/0142_managed_obs_visual_presets.sql","sha256":"8fd6ebf3b6836441a74b879def6caf14d6506eda275b09b07bef5ef1655a17a5"};
const visualSql=readFileSync(resolve(root,visualCandidate.path),"utf8");
const visualProof=readFileSync(resolve(root,"scripts/d1/managed-obs-visual-presets-acceptance.json"),"utf8"),visualAcceptance=JSON.parse(visualProof);
if(createHash("sha256").update(visualProof).digest("hex")!=="b9aa4ebaf449ff23bb314c5156a2711f778fcc7bccd78e716fe32e853b73ee1d"||createHash("sha256").update(visualSql).digest("hex")!==visualCandidate.sha256||JSON.stringify(manualManifest.find(e=>e.name===visualCandidate.name))!==JSON.stringify(visualCandidate)||candidateManifest.some(e=>e.name===visualCandidate.name)||migrations.includes(visualCandidate.name)||activityConfig.vars?.TWITCH_MANAGED_BOT_OVERLAY_VISUAL_READY!=="enabled"||!/^CREATE TABLE IF NOT EXISTS managed_obs_visual_presets\b/i.test(visualSql.replace(/--[^\n]*/g,"").trim())||/\b(?:DROP|ALTER|DELETE FROM|TRUNCATE|UPDATE)\b/i.test(visualSql.replace(/--[^\n]*/g,"").replace(/ON DELETE CASCADE/g,""))||visualAcceptance.migrationSha256!==visualCandidate.sha256||visualAcceptance.ledgerAfter!==94||visualAcceptance.newRowsAtReadback!==0||visualAcceptance.existingGrants!==5||!visualAcceptance.existingDataUnchanged||!visualAcceptance.recoveryPointVerified||!visualAcceptance.defaultUnchanged||!visualAcceptance.explicitPresetConsent||visualAcceptance.testReceipt0139Applied!==false||visualAcceptance.additionalOAuthScopes.length!==0)throw new Error("0142 OBS visual preset requires exact verified additive manual-only promotion and separate readiness");
expectedNames.push(visualCandidate.name);expectedPaths.set(visualCandidate.name,visualCandidate.path);
const authoredBreakpointHistoryCandidate={name:"0143_editor_component_authored_breakpoint_history.sql",path:"scripts/pending/0143_editor_component_authored_breakpoint_history.sql",sha256:"6739cc94545622984e6aab98131fa20b45c3070b236378ca57362b336d538e58"};
const authoredBreakpointHistorySql=readFileSync(resolve(root,authoredBreakpointHistoryCandidate.path),"utf8"),authoredBreakpointHistoryBody=authoredBreakpointHistorySql.replace(/--[^\n]*/g,"").trim(),authoredBreakpointHistoryRest=authoredBreakpointHistoryBody.replace(/^DROP TRIGGER editor_component_history_insert_guard;\s*/,'');
// A null pin is deliberate: this local activation source is NOT deployable.
// Only after independently observed production DDL + marker and owner approval
// may the exact receipt hash be committed in a separately reviewed release.
const authoredBreakpointHistoryProductionProofSha256="6cc23ce707cd61eb6b38b63d61ab1678eae075791a318bc89c718dc626accf18";
const authoredBreakpointHistoryApplied=authoredBreakpointHistoryProductionProofSha256!==null;
const scopeSource=readFileSync(resolve(root,"src/core/authored-breakpoint-security.ts"),"utf8");
const scopeRead=scopeSource.match(/^export const AUTHORED_BREAKPOINTS_READ_READY=(true|false);$/gm)??[];
const scopeWrite=scopeSource.match(/^export const AUTHORED_BREAKPOINTS_READY=(true|false);$/gm)??[];
if(createHash("sha256").update(authoredBreakpointHistorySql).digest("hex")!==authoredBreakpointHistoryCandidate.sha256||migrations.includes(authoredBreakpointHistoryCandidate.name)||!/^DROP TRIGGER editor_component_history_insert_guard;\s*CREATE TRIGGER IF NOT EXISTS editor_component_history_insert_guard\b/.test(authoredBreakpointHistoryBody)||/\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|DELETE\s+FROM|ALTER\s+TABLE|TRUNCATE|UPDATE\s+editor_)\b/i.test(authoredBreakpointHistoryRest)||scopeRead.length!==1||scopeWrite.length!==1)throw new Error("0143 exact one-guard replacement/source admission shape mismatch");
if(authoredBreakpointHistoryApplied){
 const proof=readFileSync(resolve(root,"scripts/d1/authored-breakpoint-history-production-proof.json"),"utf8");
 if(!validProductionHistoryProof(proof,authoredBreakpointHistoryProductionProofSha256)||JSON.stringify(manualManifest.find(e=>e.name===authoredBreakpointHistoryCandidate.name))!==JSON.stringify(authoredBreakpointHistoryCandidate)||candidateManifest.some(e=>e.name===authoredBreakpointHistoryCandidate.name)||scopeRead[0]!=="export const AUTHORED_BREAKPOINTS_READ_READY=true;")throw new Error("0143 production proof/manifest/read corridor mismatch");
 expectedNames.push(authoredBreakpointHistoryCandidate.name);expectedPaths.set(authoredBreakpointHistoryCandidate.name,authoredBreakpointHistoryCandidate.path);
}else if(manualManifest.some(e=>e.name===authoredBreakpointHistoryCandidate.name)||JSON.stringify(candidateManifest.find(e=>e.name===authoredBreakpointHistoryCandidate.name))!==JSON.stringify(authoredBreakpointHistoryCandidate)||scopeWrite[0]!=="export const AUTHORED_BREAKPOINTS_READY=false;"||scopeRead[0]!=="export const AUTHORED_BREAKPOINTS_READ_READY=false;")throw new Error("0143 remains REVIEW ONLY: production proof unpinned; both gates must remain OFF");
const expectedCandidates=[...(!activityApplied?[timerActivityMigration]:[]),...(!loyaltyApplied?[loyaltyMigration]:[]),...(!editorTemplatesApplied?[editorTemplatesMigration]:[]),...(!reconnectApplied?[reconnectMigration]:[]),...(!globalBudgetApplied?[globalBudgetMigration]:[]),...(!refreshRepairApplied?[operatorRefreshRepair]:[]),...(!viewerRewardApplied?[viewerRewardCandidate]:[]),...(!adminUiPreferencesApplied?[adminUiPreferencesCandidate]:[]),...(!mediaRightsApplied?[mediaRightsCandidate]:[]),...(!mediaRightsLifecycleApplied?[mediaRightsLifecycleCandidate]:[]),...(!mediaCaptionApplied?[mediaCaptionCandidate]:[]),...(!fontFaceApplied?[fontFaceCandidate]:[]),...(!powerEventsApplied?[powerEventsCandidate]:[]),...(!streamFlowApplied?[streamFlowCandidate]:[]),...(!namedCounterApplied?[namedCounterCandidate]:[]),...(!namedCounterEffectApplied?[namedCounterEffectCandidate]:[]),adBreakCandidate,shoutoutCandidate,hypeProgressCandidate,goalCandidate,...(!quoteCandidateApplied?[quoteCandidate]:[]),...(!dropDraftCandidateApplied?[dropDraftCandidate]:[]),dropRuntimeCandidate,dropOverlayCandidate,dropPublicCandidate,dropChatCandidate,rewardWebCandidate,rewardCoverCandidate,rewardStatusCandidate,viewerIdentityCandidate,viewerHistoryCandidate,viewerRedeemCandidate,queueMaintenanceCandidate,...(!quizDraftCandidateApplied?[quizDraftCandidate]:[]),quizSessionCandidate,quizAnswerCandidate,quizPublicCandidate,quizOverlayCandidate,roundAuthoringCandidate,giveawayDrawCandidate,giveawayPublicCandidate,giveawayOverlayCandidate,...(!pollDraftCandidateApplied?[pollDraftCandidate]:[]),pollSessionCandidate,pollVoteCandidate,pollPublicCandidate,pollOverlayCandidate,...(!visualChoiceCandidateApplied?[visualChoiceCandidate]:[]),mediaRequestCatalogCandidate,mediaRequestsCandidate,mediaReviewsCandidate,mediaPlaybackCandidate,mediaPlaybackUsageCandidate,mediaOBSCandidate,mediaTransportCandidate,mediaPriorityCandidate,mediaQueuePublicCandidate,mediaOBSReportCandidate,mediaNowPlayingCandidate,...(!ttsProfileDraftCandidateApplied?[ttsProfileDraftCandidate]:[]),ttsAdmissionCandidate,ttsCandidatesCandidate,ttsReviewCandidate,ttsSpeechGrantCandidate,ttsSpeechClaimCandidate,ttsSpeechTransportCandidate,subathonClockCandidate,subathonOBSCandidate,...subathonEventCandidates,obsReceiptCandidate,...(!authoredBreakpointHistoryApplied?[authoredBreakpointHistoryCandidate]:[])];
if(JSON.stringify(candidateManifest)!==JSON.stringify(expectedCandidates))throw new Error("Unexpected review-only migration ledger");
if(
    createHash("sha256").update(readFileSync(resolve(root,eventsubPath))).digest("hex")!==eventsubSha256||
    createHash("sha256").update(readFileSync(resolve(root,componentRegistryPath))).digest("hex")!==componentRegistrySha256||
    JSON.stringify(manualManifest.find(e=>e.name===componentRegistryName))!==JSON.stringify(componentRegistryEntry)||
    JSON.stringify(manualManifest.find(e=>e.name===socialProviderName))!==JSON.stringify(socialProviderEntry)||
    JSON.stringify(manualManifest.find(e=>e.name===twitchSiteName))!==JSON.stringify(twitchSiteEntry)||
    JSON.stringify(manualManifest.find(e=>e.name===eventsubName))!==JSON.stringify(eventsubEntry)){
  throw new Error("0034-0036 and 0042 applied manual migrations must stay exact and excluded from the review-only candidate ledger");
}
const formsUploadsName = "0033_forms_submission_uploads.sql";
const formsUploadsPath = "scripts/pending/0033_forms_submission_uploads.sql";
const formsUploadsSha256 = "405e28c18c9112724b9f82acad0d11cc8add423be1457d69dd1735771237b3f8";
if (JSON.stringify(manualManifest.map(entry => entry.name)) !== JSON.stringify(expectedNames)) {
  throw new Error("Applied/manual migration registry must preserve exactly the verified 0025-0036 and 0042 chain");
}
const appliedFormsUploads = manualManifest.find(entry => entry.name === formsUploadsName);
if (appliedFormsUploads?.path !== formsUploadsPath ||
    appliedFormsUploads?.sha256 !== formsUploadsSha256 ||
    createHash("sha256").update(formsUploadsCandidate).digest("hex") !== formsUploadsSha256) {
  throw new Error("0033 Forms uploads must remain the exact hash-pinned applied manual migration after its verified D1 release");
}
for (const entry of manualManifest) {
  if (entry.path !== expectedPaths.get(entry.name) ||
      createHash("sha256").update(readFileSync(resolve(root, entry.path))).digest("hex") !== entry.sha256) {
    throw new Error(`Manual migration hash/path mismatch: ${entry.name}`);
  }
}
const retention = readFileSync(resolve(root,"scripts/pending/media_retention_requests.sql"),"utf8");

if (migrations.some((name) => /^(?:002[5-9]|003[0-6]|004[1-9]|005[0-9]|006[0-9]|007[0-8])[_-]/.test(name))) {
  console.error("BLOCK: manually reviewed migrations 0025-0036, 0042-0079 and other reviewed schema changes must never auto-replay from deploy:safe.");
  process.exit(1);
}
if (readdirSync(resolve(root,"migrations")).includes(formsUploadsName)) {
  throw new Error("0033 Forms uploads must remain excluded from automatic migrations");
}
if (readdirSync(resolve(root,"migrations")).includes(socialProviderName) ||
    candidateManifest.some(entry => entry.name === socialProviderName) ||
    readdirSync(resolve(root,"migrations")).includes(eventsubName)) {
  throw new Error("Social provider and EventSub storage must remain manually applied and excluded from automatic migrations");
}
const eventsubCandidate=readFileSync(resolve(root,eventsubPath),"utf8");
if (createHash("sha256").update(eventsubCandidate).digest("hex")!==eventsubSha256 ||
    !eventsubCandidate.includes("CREATE TABLE IF NOT EXISTS twitch_eventsub_events") ||
    !eventsubCandidate.includes("PRIMARY KEY (site_id,message_id)") ||
    !eventsubCandidate.includes("CHECK (event_type IN ('stream.online','stream.offline','channel.update'))") ||
    !eventsubCandidate.includes("length(event_json) <= 4096") ||
    /\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX)|DELETE\s+FROM|INSERT\s+INTO|UPDATE\s+[a-z_]+\s+SET|ALTER\s+TABLE)\b/i.test(eventsubCandidate)) {
  throw new Error("0042 EventSub delivery storage must remain exact-hash-pinned, additive-only and manual-only");
}
if (!retention.includes("CREATE TABLE IF NOT EXISTS media_retention_requests") ||
    !retention.includes("UNIQUE(site_id,asset_id)") ||
    !retention.includes("FOREIGN KEY(asset_id) REFERENCES media(id)") ||
    /(?:^|\n)\s*(?:DELETE\s+FROM|DROP\s+TABLE|CREATE\s+TRIGGER)/im.test(retention)) {
  console.error("BLOCK: manual-only retention proposal was changed or became destructive.");
  process.exit(1);
}
if (!pending.includes("CREATE UNIQUE INDEX idx_pages_site_slug ON pages(site_id,slug)") ||
    !pending.includes("CREATE TABLE site_domains") ||
    !pending.includes("PRAGMA defer_foreign_keys = ON") ||
    !memberships.includes("CREATE TABLE site_memberships") ||
    !settings.includes("CREATE TABLE site_scoped_settings") ||
    !mediaArchive.includes("ALTER TABLE media ADD COLUMN archived_at") ||
    !mediaArchive.includes("CREATE TRIGGER media_archive_pages_update_guard") ||
    !mediaArchive.includes("CREATE TRIGGER media_archive_revisions_insert_guard")) {
  console.error("BLOCK: pending 0025/0026/0027 migrations no longer match the verified production schema contract.");
  process.exit(1);
}
const unicodeBody=mediaArchiveUnicode.split("\n").filter(line=>!line.trimStart().startsWith("--")).join("\n");
const organizationBody=mediaOrganization.split("\n").filter(line=>!line.trimStart().startsWith("--")).join("\n");
const malformedBody=mediaArchiveMalformed.split("\n").filter(line=>!line.trimStart().startsWith("--")).join("\n");
if (!unicodeBody.includes("CREATE TRIGGER media_archive_pages_insert_unicode_guard") ||
    !organizationBody.includes("CREATE TABLE media_folders") || !organizationBody.includes("CREATE TABLE media_tags") ||
    !organizationBody.includes("CREATE TABLE media_collections") || !organizationBody.includes("ALTER TABLE media ADD COLUMN folder_id") ||
    !organizationBody.includes("FOREIGN KEY(site_id,asset_id) REFERENCES media(site_id,id)") ||
    /\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX)|DELETE\s+FROM|INSERT\s+INTO|UPDATE\s+[a-z_]+\s+SET)\b/i.test(organizationBody) ||
    !malformedBody.includes("CREATE TRIGGER IF NOT EXISTS media_archive_pages_insert_malformed_guard") ||
    !malformedBody.includes("CREATE TRIGGER IF NOT EXISTS media_archive_pages_update_malformed_guard") ||
    !malformedBody.includes("CREATE TRIGGER IF NOT EXISTS media_archive_revisions_insert_malformed_guard") ||
    !malformedBody.includes("CREATE TRIGGER IF NOT EXISTS media_archive_revisions_update_malformed_guard") ||
    !malformedBody.includes("WHEN EXISTS (SELECT 1 FROM d1_migrations WHERE name='0031_media_archive_malformed_json_guard.sql')") ||
    /\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX)|DELETE\s+FROM|ALTER\s+TABLE)\b/i.test(malformedBody)) {
  console.error("BLOCK: staged 0029-0031 manual SQL must remain exact, additive-only and outside automatic migrations.");
  process.exit(1);
}
const formsBody=formsCandidate.split("\n").filter(line=>!line.trimStart().startsWith("--")).join("\n");
if (!formsBody.includes("CREATE TABLE forms") || !formsBody.includes("CREATE TABLE form_revisions") ||
    !formsBody.includes("CREATE TABLE form_submissions") || !formsBody.includes("CREATE TABLE form_submission_rate_limits") ||
    !formsBody.includes("FOREIGN KEY (site_id,form_id,form_version)") ||
    !formsBody.includes("FOREIGN KEY (site_id,id,published_version)") ||
    !formsBody.includes("consent_accepted_at TEXT NOT NULL") || !formsBody.includes("expires_at TEXT NOT NULL") ||
    /\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX)|DELETE\s+FROM|UPDATE\s+[a-z_]+\s+SET|ALTER\s+TABLE)\b/i.test(formsBody)) {
  throw new Error("0032 Forms migration must remain additive, site-scoped, consent-aware and expiry-bounded.");
}
const formsUploadsBody=formsUploadsCandidate.split("\n").filter(line=>!line.trimStart().startsWith("--")).join("\n");
if (!formsUploadsBody.includes("CREATE TABLE form_submission_uploads") ||
    !formsUploadsBody.includes("FOREIGN KEY (site_id,form_id,form_version) REFERENCES form_revisions(site_id,form_id,version)") ||
    !formsUploadsBody.includes("FOREIGN KEY (page_id,site_id) REFERENCES pages(id,site_id)") ||
    !formsUploadsBody.includes("token_hash TEXT NOT NULL UNIQUE") ||
    !formsUploadsBody.includes("object_key LIKE 'form-uploads/%'") ||
    !formsUploadsBody.includes("size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 5242880)") ||
    /\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX)|DELETE\s+FROM|INSERT\s+INTO|UPDATE\s+[a-z_]+\s+SET|ALTER\s+TABLE)\b/i.test(formsUploadsBody)) {
  throw new Error("0033 Forms uploads must remain a bounded, tenant/revision-scoped additive manual migration");
}
const socialProviderBody=socialProviderCandidate.split("\n").filter(line=>!line.trimStart().startsWith("--")).join("\n");
const twitchSiteBody=twitchSiteCandidate.split("\n").filter(line=>!line.trimStart().startsWith("--")).join("\n");
if (createHash("sha256").update(socialProviderCandidate).digest("hex")!==socialProviderSha256 ||
    !socialProviderBody.includes("CREATE TABLE IF NOT EXISTS social_provider_connections") ||
    !socialProviderBody.includes("CREATE TABLE IF NOT EXISTS social_provider_oauth_states") ||
    !socialProviderBody.includes("UNIQUE(site_id,provider)") ||
    !socialProviderBody.includes("connected_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL") ||
    !socialProviderBody.includes("access_token_ciphertext TEXT NOT NULL") ||
    !socialProviderBody.includes("refresh_token_ciphertext TEXT NOT NULL") ||
    !socialProviderBody.includes("state_hash TEXT NOT NULL UNIQUE") ||
    !socialProviderBody.includes("CHECK (provider IN ('youtube','tiktok'))") ||
    /\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX)|DELETE\s+FROM|INSERT\s+INTO|UPDATE\s+[a-z_]+\s+SET|ALTER\s+TABLE)\b/i.test(socialProviderBody)) {
  throw new Error("0035 must remain an exact-hash-pinned, additive-only, site-scoped social OAuth migration outside automatic migrations");
}
if (createHash("sha256").update(twitchSiteCandidate).digest("hex")!==twitchSiteSha256 ||
    JSON.stringify(manualManifest.find(e=>e.name===twitchSiteName))!==JSON.stringify(twitchSiteEntry) ||
    !twitchSiteBody.includes("CREATE TABLE IF NOT EXISTS site_twitch_connections") ||
    !twitchSiteBody.includes("connected_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL") ||
    !twitchSiteBody.includes("UNIQUE(site_id)") ||
    !twitchSiteBody.includes("ROW_NUMBER() OVER (") ||
    !twitchSiteBody.includes("PARTITION BY site_id ORDER BY (status='connected') DESC,updated_at DESC,id ASC") ||
    !twitchSiteBody.includes("WHERE site_id IS NOT NULL") ||
    /\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX)|DELETE\s+FROM|UPDATE\s+[a-z_]+\s+SET)\b/i.test(twitchSiteBody) ||
    readdirSync(resolve(root,"migrations")).includes(twitchSiteName)) {
  throw new Error("0036 must remain exact-hash-pinned, additive-only in the applied manual ledger and excluded from automatic migrations");
}
if (JSON.stringify(manualManifest.find(e=>e.name===eventsubName))!==JSON.stringify(eventsubEntry) || manualManifest.find(e=>e.name===eventsubName)?.sha256!==eventsubSha256 || readdirSync(resolve(root,"migrations")).includes(eventsubName)) {
  throw new Error("0042 must remain exact-hash-pinned in the applied manual ledger and outside automatic migrations");
}
console.log("PASS: deploy:safe runs the migration safety gate and never applies D1 migrations; applied manual migrations including 0073, 0075-0079 stay hash-pinned; 0071-0072 and 0074 are verified manual-only; review administration and explicit opt-in virtual-point commands enabled, native correlation requires independent acceptance; 0081 and 0082 verified manual-only; managed stream capability and counter admin require exact acceptance and tenant authorization. Retention stays manual-only.");
// Chatbot schema is additive and manually installed; deploy:safe never replays it.
const chatbotName="0043_chatbot_foundation.sql";
const chatbotSql=readFileSync(resolve(root,"scripts/pending/"+chatbotName),"utf8");
if(createHash("sha256").update(chatbotSql).digest("hex")!=="a1d7aea0bf426ee2afa6238ecce15b0bbd3c28c0a30890aface9641ec5e8f368" ||
   migrations.includes(chatbotName) || manualManifest.find(e=>e.name===chatbotName)?.sha256!==createHash("sha256").update(chatbotSql).digest("hex") ||
   chatbotSql.split(";").map(s=>s.replace(/--[^\n]*/g,"").trim()).filter(Boolean).some(s=>!/^CREATE (TABLE|INDEX) IF NOT EXISTS\b/i.test(s)))throw new Error("Chatbot migration safety gate failed");
// 0044 creates only new automation tables, indexes and scoped immutable-ledger triggers.
const automationName="0044_chatbot_automation.sql";
const automationSql=readFileSync(resolve(root,"scripts/pending/"+automationName),"utf8");
if(createHash("sha256").update(automationSql).digest("hex")!=="dbd709759bc5cca055c4c9ab7224a70abbdbcc73e46aad0ab7aa1f6cfbc39014" ||
 migrations.includes(automationName) || manualManifest.find(e=>e.name===automationName)?.sha256!==createHash("sha256").update(automationSql).digest("hex") ||
 /\b(?:DROP\s+(?:TABLE|INDEX|TRIGGER)|ALTER\s+TABLE|DELETE\s+FROM)\b/i.test(automationSql))throw new Error("Chatbot automation migration safety gate failed");

// Reviewed additive table/index/trigger DDL only; exact hashes pin trigger bodies.
for(const entry of [{"name": "0045_chatbot_rewards.sql", "path": "scripts/pending/0045_chatbot_rewards.sql", "sha256": "2932fb03170e9e19c34b433299498f9aad540684d9bb15d108143ad30c21121f"}, {"name": "0046_chatbot_provider_events.sql", "path": "scripts/pending/0046_chatbot_provider_events.sql", "sha256": "8b25ecdb7edc3a9a32309ab04cf1ff0b0d4956bbedd8f463fcf205a300a397d0"}, {"name": "0041_community_participation.sql", "path": "scripts/pending/0041_community_participation.sql", "sha256": "2f4f7583e9df7eae4a471a60feeade842952ccb61b7f2d7557b2bf0e62fe397a"}, {"name": "0047_community_chatbot.sql", "path": "scripts/pending/0047_community_chatbot.sql", "sha256": "48f19e5a5f9f7cec32f547b4f8b5e85306acac862e31d788b18441fea186c997"}, {"name": "0049_chatbot_overlay_alerts.sql", "path": "scripts/pending/0049_chatbot_overlay_alerts.sql", "sha256": "5f88f63b0d8baa0731aa21f5164bd22d8849275d3b3f8e5b017b1786ed27ac78"}, {"name": "0050_chatbot_chat_inbox.sql", "path": "scripts/pending/0050_chatbot_chat_inbox.sql", "sha256": "9ff3789e9eccd81fd77de4d6cd8953e9bf754e0ac576ccd5098df6b21ca852c4"}, {"name": "0051_chatbot_provider_redemptions.sql", "path": "scripts/pending/0051_chatbot_provider_redemptions.sql", "sha256": "ba536ab33e7d6dd4b7066273d10bc906af681c8a3e1d0ef95372836841b68835"}, {"name": "0052_twitch_automod_review.sql", "path": "scripts/pending/0052_twitch_automod_review.sql", "sha256": "d7b617090a8e88b29181e37a6f7bd6a85fab4458ee0af62d0719a66f99528cb4"}, {"name": "0053_chatbot_provider_aggregates.sql", "path": "scripts/pending/0053_chatbot_provider_aggregates.sql", "sha256": "414a67c887f193c3b4a2e15dfc38d8ef32960183f5afd4bc007a265902f88969"}]) {
 const sql=readFileSync(resolve(root,entry.path),"utf8");
 if(migrations.includes(entry.name)||createHash("sha256").update(sql).digest("hex")!==entry.sha256||JSON.stringify(manualManifest.find(e=>e.name===entry.name))!==JSON.stringify(entry)||/\b(?:DROP\s+(?:TABLE|INDEX|TRIGGER)|ALTER\s+TABLE|DELETE\s+FROM|TRUNCATE)\b/i.test(sql))throw new Error("Chatbot advanced migration safety gate failed: "+entry.name);
}
