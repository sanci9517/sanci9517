/** Reciprocal private-mode guard. Schema-ready is separate from managed enable:
 * once storage is provisioned, disabling the managed feature must not allow a
 * private reconnect over an unresolved provider object. No schema reads when
 * the flag is absent; schema-ready but unavailable storage fails closed. */
import type {Env} from "../types/env.ts";
type FenceEnv=Pick<Env,"DB"> & {TWITCH_MANAGED_BOT_SCHEMA_READY?:string};
const ACTIVE="SELECT 1 FROM twitch_managed_bot_registrations WHERE site_id=? AND state NOT IN ('cancelled','revoked')";
export function privateTwitchBotFence(env:FenceEnv,siteId:string):Readonly<{predicate:string;bindings:readonly string[]}>{
 if(env.TWITCH_MANAGED_BOT_SCHEMA_READY!=="enabled")return Object.freeze({predicate:"",bindings:Object.freeze([])});
 if(!/^[A-Za-z0-9_-]{1,128}$/u.test(siteId))throw Error("TWITCH_BOT_MANAGED_BINDING_UNAVAILABLE");
 return Object.freeze({predicate:"NOT EXISTS("+ACTIVE+")",bindings:Object.freeze([siteId])});
}
export async function assertPrivateTwitchBotAllowed(env:FenceEnv,siteId:string):Promise<void>{
 const f=privateTwitchBotFence(env,siteId);if(!f.predicate)return;
 // Never send a provider request when the durable fence cannot be checked.
 let active:unknown;
 try{active=await env.DB.prepare(ACTIVE+" LIMIT 1").bind(...f.bindings).first();}
 catch{throw Error("TWITCH_BOT_MANAGED_BINDING_UNAVAILABLE");}
 if(active!==null)throw Error("TWITCH_BOT_MANAGED_BINDING_EXISTS");
}
