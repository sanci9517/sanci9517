// Read-only exact SQL schema verification for the reviewed Twitch releases.
import {spawnSync} from "node:child_process";
import {readD1Selects,safeD1Diagnostic} from "./twitch-production-d1-read.mjs";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
export const names=["0071_twitch_managed_cost_command_escrow.sql","0072_twitch_managed_cost_hold_review.sql","0074_twitch_native_eventsub_correlation.sql"];
const correlationColumns=["correlation_attempt_id","correlation_connection_id","correlation_subscription_id"];
export function normalizeDdl(sql){
 if(typeof sql!=="string")throw Error("INVALID_DDL");
 const tokens=(sql.match(/'(?:''|[^'])*'|"(?:""|[^"])*"|--[^\n]*|\/\*[\s\S]*?\*\/|[A-Za-z0-9_]+|<=|>=|<>|!=|==|\|\||[^\s]/gu)??[]).filter(t=>!t.startsWith("--")&&!t.startsWith("/*"));
 if(tokens[0]==="CREATE"&&tokens.slice(2,5).join(" ")==="IF NOT EXISTS")tokens.splice(2,3);
 if(tokens.at(-1)===";")tokens.pop();
 return JSON.stringify(tokens);
}
export function expectedObjects(sources){
 const result=new Map();
 if(sources.length!==names.length)throw Error("INVALID_SOURCE_COUNT");
 for(const [index,s] of sources.entries()){
  if(s.name!==names[index]||typeof s.sql!=="string")throw Error("INVALID_SOURCE_ORDER");
  for(const statement of s.sql.split(/(?=^(?:CREATE (?:TABLE|INDEX|VIEW|TRIGGER)|ALTER TABLE|DROP TRIGGER))/mu)){
   const m=statement.match(/^CREATE (TABLE|INDEX|VIEW|TRIGGER) IF NOT EXISTS (\w+)/u);
   if(m){if(result.has(m[2]))throw Error("DUPLICATE_OBJECT");result.set(m[2],{name:m[2],type:m[1].toLowerCase(),sql:statement});}
   const d=statement.match(/^DROP TRIGGER IF EXISTS (\w+)/u);
   if(d&&!result.delete(d[1]))throw Error("UNEXPECTED_DROP");
  }
 }
 if(result.size!==19)throw Error("INVALID_OBJECT_COUNT");
 return [...result.values()];
}
export function verifyProductionSchema(snapshot,sources){
 const expected=expectedObjects(sources);
 if(!snapshot||!["objects","columns","ledger"].every(k=>Array.isArray(snapshot[k])))throw Error("INVALID_SNAPSHOT");
 const objects=new Map(snapshot.objects.map(x=>[x.name,x]));
 const columns=new Map(snapshot.columns.map(x=>[x.name,x]));
 const ledger=new Set(snapshot.ledger.map(x=>x.name));
 const mismatchedObjects=expected.filter(x=>{const a=objects.get(x.name);return !a||a.type!==x.type||typeof a.sql!=="string"||normalizeDdl(a.sql)!==normalizeDdl(x.sql);}).map(x=>x.name);
 const unexpectedObjects=[...objects.keys()].filter(k=>!expected.some(e=>e.name===k));
 const mismatchedColumns=correlationColumns.filter(k=>{const c=columns.get(k);return !c||c.type!=="TEXT"||c.notnull!==0||c.dflt_value!==null||c.pk!==0;});
 const unexpectedColumns=[...columns.keys()].filter(k=>!correlationColumns.includes(k));
 const missingLedger=names.filter(k=>!ledger.has(k)),unexpectedLedger=[...ledger].filter(k=>!names.includes(k));
 const duplicateRows=objects.size!==snapshot.objects.length||columns.size!==snapshot.columns.length||ledger.size!==snapshot.ledger.length;
 const ok=!duplicateRows&&[mismatchedObjects,unexpectedObjects,mismatchedColumns,unexpectedColumns,missingLedger,unexpectedLedger].every(x=>x.length===0);
 return {ok,expectedObjects:expected.length,expectedColumns:correlationColumns.length,expectedLedger:names.length,mismatchedObjects,unexpectedObjects,mismatchedColumns,unexpectedColumns,missingLedger,unexpectedLedger,duplicateRows};
}
const SQL={
 objects:"SELECT type,name,sql FROM sqlite_master WHERE name LIKE 'twitch_managed_cost_%' OR name IN ('twitch_managed_chatbot_cost_holds','twitch_managed_chatbot_cost_reviews','twitch_native_eventsub_attempts')",
 columns:"SELECT name,type,\"notnull\",dflt_value,pk FROM pragma_table_info('twitch_eventsub_events') WHERE name LIKE 'correlation_%'",
 ledger:"SELECT name FROM d1_migrations WHERE name GLOB '007[124]_*'"
};
export function readSchemaSnapshot(run=spawnSync){
 const snapshot={};
 for(const [key,sql] of Object.entries(SQL)){
  const r=run("npx",["--no-install","wrangler","d1","execute","DB","--remote","--command",sql,"--json"],{encoding:"utf8",timeout:60000,maxBuffer:4*1024*1024});
  if(r.error||r.status!==0)throw Error("D1_READ_FAILED:"+key);
  let rows;try{rows=JSON.parse(r.stdout);}catch{throw Error("D1_INVALID_RESPONSE:"+key);}
  const x=rows?.[0];
  if(!Array.isArray(rows)||rows.length!==1||x?.success!==true||x.meta?.rows_written!==0||x.meta?.changed_db!==false||!Array.isArray(x.results))throw Error("D1_READ_NOT_VERIFIED:"+key);
  snapshot[key]=x.results;
 }
 return snapshot;
}
export function readPinnedSources(){
 const manifest=JSON.parse(readFileSync(new URL("./d1/manual-migrations.json",import.meta.url),"utf8"));
 const review=JSON.parse(readFileSync(new URL("./d1/review-only-candidates.json",import.meta.url),"utf8"));
 return names.map(name=>{
  const entry=manifest.find(e=>e.name===name),path="scripts/pending/"+name;
  if(!entry||entry.path!==path||review.some(e=>e.name===name))throw Error("INVALID_MANUAL_LEDGER");
  const bytes=readFileSync(new URL("../"+path,import.meta.url));
  if(createHash("sha256").update(bytes).digest("hex")!==entry.sha256)throw Error("INVALID_SQL_HASH");
  return {name,sql:bytes.toString("utf8")};
 });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  if(process.argv.length!==3||process.argv[2]!=="--live")throw Error("USAGE: --live");
  const snapshot=process.env.CI==="true"||process.env.CLOUDFLARE_API_TOKEN||process.env.CLOUDFLARE_D1_READ_API_TOKEN ? await readD1Selects(SQL) : readSchemaSnapshot();
  const report=verifyProductionSchema(snapshot,readPinnedSources());
  console.log(JSON.stringify(report,null,2));if(!report.ok)process.exitCode=2;
 }catch(error){console.error("Twitch schema preflight failed:",safeD1Diagnostic(error));process.exitCode=1;}
}
