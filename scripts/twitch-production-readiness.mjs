// Read-only production readiness audit; no provider calls, writes or secrets.
import { spawnSync } from "node:child_process";
import {readD1Selects,safeD1Diagnostic} from "./twitch-production-d1-read.mjs";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
export function buildTwitchProductionReadiness(snapshot, catalog) {
  const validCount = n => Number.isSafeInteger(n) && n > 0;
  if (!Array.isArray(catalog) || !catalog.length || catalog.some(s => typeof s !== "string" || !s) || new Set(catalog).size !== catalog.length) throw Error("INVALID_CATALOG");
  if (!snapshot || !["connections","registrations","operators","migrations","objects","eventColumns"].every(k => Array.isArray(snapshot[k]))) throw Error("INVALID_SNAPSHOT");
  const checkRows = (rows, key) => {
    if (rows.some(r => !r || typeof r[key] !== "string" || !validCount(r.count))) throw Error("INVALID_AGGREGATE");
    return rows;
  };
  const names = rows => {
    if (rows.some(r => !r || typeof r.name !== "string")) throw Error("INVALID_SCHEMA");
    return new Set(rows.map(r => r.name));
  };
  const known = new Set(catalog);
  const scopeMissingConnections = Object.fromEntries(catalog.map(s => [s, 0]));
  let connected = 0, complete = 0, malformed = 0, unexpectedScopeConnections = 0;
  const connectionRows = checkRows(snapshot.connections, "status");
  for (const row of connectionRows) {
    if (row.status !== "connected") continue;
    connected += row.count;
    let scopes;
    try { scopes = JSON.parse(row.scopes_json); } catch { scopes = null; }
    if (!Array.isArray(scopes) || scopes.some(s => typeof s !== "string") || new Set(scopes).size !== scopes.length) {
      malformed += row.count;
      continue;
    }
    const granted = new Set(scopes);
    const missing = catalog.filter(s => !granted.has(s));
    for (const scope of missing) scopeMissingConnections[scope] += row.count;
    if (scopes.some(s => !known.has(s))) unexpectedScopeConnections += row.count;
    if (!missing.length) complete += row.count;
  }
  const ledger = names(snapshot.migrations), schema = names(snapshot.objects), columns = names(snapshot.eventColumns);
  const candidates = [
    {name:"0071_twitch_managed_cost_command_escrow.sql", objects:["twitch_managed_chatbot_cost_holds","twitch_managed_cost_active_account","twitch_managed_cost_active_site","twitch_managed_cost_eligible","twitch_managed_cost_ledger_guard","twitch_managed_cost_ledger_proof","twitch_managed_cost_hold_insert","twitch_managed_cost_hold_delete","twitch_managed_cost_hold_settle","twitch_managed_cost_receipt_finalize","twitch_managed_cost_receipt_purge","twitch_managed_cost_receipt_hold",ledger.has("0072_twitch_managed_cost_hold_review.sql") ? "twitch_managed_cost_hold_update_v2" : "twitch_managed_cost_hold_update"]},
    {name:"0072_twitch_managed_cost_hold_review.sql", objects:["twitch_managed_chatbot_cost_reviews","twitch_managed_cost_review_insert_guard","twitch_managed_cost_review_no_update","twitch_managed_cost_review_no_delete","twitch_managed_cost_review_apply","twitch_managed_cost_hold_update_v2"], absentObjects:["twitch_managed_cost_hold_update"]},
    {name:"0074_twitch_native_eventsub_correlation.sql", objects:["twitch_native_eventsub_attempts"], columns:["correlation_attempt_id","correlation_connection_id","correlation_subscription_id"]}
  ];
  const migrations = candidates.map(candidate => {
    const recorded = ledger.has(candidate.name);
    const present = candidate.objects.filter(s => schema.has(s));
    const presentColumns = (candidate.columns ?? []).filter(s => columns.has(s));
    const unexpectedObjects = (candidate.absentObjects ?? []).filter(s => schema.has(s));
    const allPresent = present.length === candidate.objects.length && presentColumns.length === (candidate.columns ?? []).length && unexpectedObjects.length === 0;
    return {name:candidate.name, recorded, state:recorded && allPresent ? "present_not_certified" : !recorded && !present.length && !presentColumns.length ? "not_applied" : "partial_or_inconsistent",
      missingObjects:candidate.objects.filter(s => !schema.has(s)), missingColumns:(candidate.columns ?? []).filter(s => !columns.has(s)), unexpectedObjects};
  });
  const aggregate = (rows,key,allowed) => {
    const result = {other:0};
    for (const row of checkRows(rows,key)) {
      const label = allowed.includes(row[key]) ? row[key] : "other";
      result[label] = (result[label] ?? 0) + row.count;
    }
    return result;
  };
  return {
    scopeCoverage:{catalogSize:catalog.length, connected, complete, malformed, unexpectedScopeConnections,
      allConnectedHaveCatalog:connected > 0 && complete === connected && malformed === 0,
      missingByScope:Object.fromEntries(Object.entries(scopeMissingConnections).filter(([,n])=>n>0))},
    registrations:aggregate(snapshot.registrations,"state",["verified","submitted","blocked","revoked"]),
    operators:aggregate(snapshot.operators,"status",["ready","reauthorization_required","revoked"]),
    migrations,
    certified:false,
    limitations:["Stored scopes are not live Twitch token validation or API success.","Aggregate bot states do not establish per-site readiness.","Schema presence does not authorize migration or runtime activation."]
  };
}

const SQL = Object.freeze({
  "connections": "SELECT status, scopes_json, COUNT(*) AS count FROM site_twitch_connections GROUP BY status, scopes_json",
  "registrations": "SELECT state, COUNT(*) AS count FROM twitch_managed_bot_registrations GROUP BY state",
  "operators": "SELECT status, COUNT(*) AS count FROM twitch_managed_bot_operator_grant GROUP BY status",
  "migrations": "SELECT name FROM d1_migrations WHERE name GLOB '007[124]_*'",
  "objects": "SELECT name FROM sqlite_master WHERE name LIKE 'twitch_managed_cost_%' OR name IN ('twitch_managed_chatbot_cost_holds','twitch_managed_chatbot_cost_reviews','twitch_native_eventsub_attempts')",
  "eventColumns": "SELECT name FROM pragma_table_info('twitch_eventsub_events') WHERE name LIKE 'correlation_%'"
});
export function readSnapshotWithWrangler(run = spawnSync) {
  const snapshot = {};
  for (const [key,sql] of Object.entries(SQL)) {
    const result = run("npx", ["--no-install","wrangler","d1","execute","DB","--remote","--command",sql,"--json"], {encoding:"utf8",timeout:60000,maxBuffer:4*1024*1024});
    if (result.error || result.status !== 0) throw Error("D1_READ_FAILED:" + key);
    let decoded;
    try { decoded = JSON.parse(result.stdout); } catch { throw Error("D1_INVALID_RESPONSE:" + key); }
    if (!Array.isArray(decoded) || decoded.length !== 1 || decoded[0].success !== true || decoded[0].meta?.rows_written !== 0 || decoded[0].meta?.changed_db !== false || !Array.isArray(decoded[0].results)) throw Error("D1_READ_NOT_VERIFIED:" + key);
    snapshot[key] = decoded[0].results;
  }
  return snapshot;
}
async function main() {
  // This catalog is intentionally a JSON literal followed by 'as const'.
  // Fail closed on format changes rather than silently accepting empty scope coverage.
  const source=readFileSync(new URL("../src/core/twitch-permission-catalog.ts",import.meta.url),"utf8");
  const match=source.match(/export const TWITCH_PERMISSION_GROUPS = (\[[\s\S]*?\]) as const;/u);
  if(!match) throw Error("CATALOG_FORMAT_CHANGED");
  const catalog=JSON.parse(match[1]).flatMap(group=>group.scopes);
  const args=process.argv.slice(2);
  const snapshot=args.length===1 && args[0]==="--live" ? (process.env.CI==="true"||process.env.CLOUDFLARE_API_TOKEN||process.env.CLOUDFLARE_D1_READ_API_TOKEN ? await readD1Selects(SQL) : readSnapshotWithWrangler()) : args.length===2 && args[0]==="--snapshot" ? JSON.parse(readFileSync(args[1],"utf8")) : (()=>{throw Error("USAGE: --live or --snapshot FILE");})();
  const report=buildTwitchProductionReadiness(snapshot,catalog);
  console.log(JSON.stringify(report,null,2));
  if(!report.scopeCoverage.allConnectedHaveCatalog || report.scopeCoverage.unexpectedScopeConnections || report.migrations.some(m=>m.state!=="present_not_certified")) process.exitCode=2;
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try { await main(); } catch(error) { console.error("Twitch readiness audit failed:",safeD1Diagnostic(error)); process.exitCode=1; }
}
