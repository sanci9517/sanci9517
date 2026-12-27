import type {Env} from "../types/env";
import {POWER_SCHEMA_OBJECTS} from "./chatbot-provider-power-events";
import {AD_BREAK_SCHEMA_OBJECTS} from "./chatbot-provider-ad-break";
import {SHOUTOUT_SCHEMA_OBJECTS} from "./chatbot-provider-shoutouts";
import {HYPE_PROGRESS_SCHEMA_OBJECTS} from "./chatbot-provider-hype-progress";
import {GOAL_SCHEMA_OBJECTS} from "./chatbot-provider-goals";
/** Single bounded schema check keeps optional-event projections independent
 * without adding an extra sqlite_master scan per event family.
 */
export async function readOptionalProviderSchemaStates(env:Pick<Env,"DB">){
 const state=(n:number|undefined,expected:number):"ready"|"absent"|"partial"=>n===expected?"ready":n===0?"absent":"partial";
 try{
  const row=await env.DB.prepare(`SELECT count(CASE WHEN (${POWER_SCHEMA_OBJECTS}) THEN 1 END) AS power,
   count(CASE WHEN (${AD_BREAK_SCHEMA_OBJECTS}) THEN 1 END) AS ad,
   count(CASE WHEN (${SHOUTOUT_SCHEMA_OBJECTS}) THEN 1 END) AS shoutout,
   count(CASE WHEN (${HYPE_PROGRESS_SCHEMA_OBJECTS}) THEN 1 END) AS hype,
   count(CASE WHEN (${GOAL_SCHEMA_OBJECTS}) THEN 1 END) AS goal
   FROM sqlite_master WHERE (${POWER_SCHEMA_OBJECTS}) OR (${AD_BREAK_SCHEMA_OBJECTS}) OR (${SHOUTOUT_SCHEMA_OBJECTS}) OR (${HYPE_PROGRESS_SCHEMA_OBJECTS}) OR (${GOAL_SCHEMA_OBJECTS})`).first<{power:number;ad:number;shoutout:number;hype:number;goal:number}>();
  return {power:state(row?.power,7),ad:state(row?.ad,6),shoutout:state(row?.shoutout,6),hype:state(row?.hype,7),goal:state(row?.goal,6)};
 }catch{return {power:"partial" as const,ad:"partial" as const,shoutout:"partial" as const,hype:"partial" as const,goal:"partial" as const};}
}
