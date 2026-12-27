import type {Env} from "../types/env";
import {POWER_SCHEMA_OBJECTS} from "./chatbot-provider-power-events";
import {AD_BREAK_SCHEMA_OBJECTS} from "./chatbot-provider-ad-break";
import {SHOUTOUT_SCHEMA_OBJECTS} from "./chatbot-provider-shoutouts";
/** Single bounded schema check keeps optional-event projections independent
 * without adding an extra sqlite_master scan per event family.
 */
export async function readOptionalProviderSchemaStates(env:Pick<Env,"DB">){
 const state=(n:number|undefined,expected:number):"ready"|"absent"|"partial"=>n===expected?"ready":n===0?"absent":"partial";
 try{
  const row=await env.DB.prepare(`SELECT count(CASE WHEN (${POWER_SCHEMA_OBJECTS}) THEN 1 END) AS power,
   count(CASE WHEN (${AD_BREAK_SCHEMA_OBJECTS}) THEN 1 END) AS ad,
   count(CASE WHEN (${SHOUTOUT_SCHEMA_OBJECTS}) THEN 1 END) AS shoutout
   FROM sqlite_master WHERE (${POWER_SCHEMA_OBJECTS}) OR (${AD_BREAK_SCHEMA_OBJECTS}) OR (${SHOUTOUT_SCHEMA_OBJECTS})`).first<{power:number;ad:number;shoutout:number}>();
  return {power:state(row?.power,7),ad:state(row?.ad,6),shoutout:state(row?.shoutout,6)};
 }catch{return {power:"partial" as const,ad:"partial" as const,shoutout:"partial" as const};}
}
