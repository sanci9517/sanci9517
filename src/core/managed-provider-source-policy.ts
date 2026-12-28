import {SUBATHON_EVENT_SCOPE} from "./community-subathon-event-policy";
export const MANAGED_PROVIDER_SOURCE_SCOPE=Object.freeze({...SUBATHON_EVENT_SCOPE,"channel.raid":""} as const);
export type ManagedProviderEventType=keyof typeof MANAGED_PROVIDER_SOURCE_SCOPE;
export const managedProviderTypeReady=(env:{TWITCH_MANAGED_PROVIDER_SOURCE_READY?:string;TWITCH_MANAGED_PROVIDER_RAID_READY?:string},type:unknown):type is ManagedProviderEventType=>typeof type==="string"&&Object.hasOwn(MANAGED_PROVIDER_SOURCE_SCOPE,type)&&env.TWITCH_MANAGED_PROVIDER_SOURCE_READY==="enabled"&&(type!=="channel.raid"||env.TWITCH_MANAGED_PROVIDER_RAID_READY==="enabled");
export const providerSourceTable=(type:ManagedProviderEventType)=>type==="channel.raid"?"twitch_managed_raid_source_attempts":"twitch_managed_provider_source_attempts";
export const providerOverlayGrantTable=(type:ManagedProviderEventType)=>type==="channel.raid"?"managed_provider_raid_overlay_grants":"managed_provider_overlay_grants";
export const managedProviderCondition=(type:ManagedProviderEventType,channel:string)=>type==="channel.raid"?{to_broadcaster_user_id:channel}:type==="channel.follow"?{broadcaster_user_id:channel,moderator_user_id:channel}:{broadcaster_user_id:channel};
