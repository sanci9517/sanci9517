import { DEFAULT_SITE_ID } from './site-context';
import { TWITCH_PERMISSION_CATALOG_VERSION, TWITCH_PERMISSION_SCOPES } from './twitch-permission-catalog.ts';
import { TWITCH_GUEST_STAR_MANAGE_SCOPE, TWITCH_GUEST_STAR_READ_SCOPE } from './twitch-guest-star.ts';
import { TWITCH_EXTENSIONS_READ_SCOPE_OPTIONS, TWITCH_EXTENSIONS_WRITE_SCOPE_OPTIONS, TWITCH_WHISPERS_SCOPE } from './twitch-user-extras.ts';
import { TWITCH_ACCOUNT_READ_SCOPES,TWITCH_ACCOUNT_WRITE_SCOPES } from './twitch-account-tools.ts';
import { TWITCH_MODERATED_CHANNELS_READ_SCOPE } from './twitch-moderation-extra.ts';
import { TWITCH_MODERATOR_MANAGE_SCOPE,TWITCH_MODERATOR_READ_SCOPE,TWITCH_VIP_MANAGE_SCOPE,TWITCH_VIP_READ_SCOPE } from './twitch-channel-roles.ts';
import { TWITCH_POWER_UP_MANAGE_SCOPE } from './twitch-power-ups.ts';
import { TWITCH_DEVELOPER_ANALYTICS_SCOPES } from './twitch-developer-analytics.ts';
import { twitchTenantManagementExtraReadAllowed, twitchTenantManagementNativeSettingsWriteAllowed, twitchTenantManagementChatWriteAllowed, twitchTenantManagementMediaWriteAllowed, twitchTenantManagementReadAllowed,tenantAdministrationAllowed,type TenantManagementFlags } from './tenant-admin-boundary.ts';

type Coverage='T'|'F'|'K';
type Stage='extra'|'native'|'chat'|'media'|'read'|'moderation'|'first'|'operator';
type Row={id:string;label:string;coverage:Coverage;stage:Stage;scopes:readonly string[];actor:'own-account'|'broadcaster'|'developer-owner'|'moderator'|'operator';constraint:'target'|'beta'|'monetized-beta'|'ownership'|'provider'|'excluded'|'none'};
const rows:readonly Row[]=[
 {id:'guest-read',label:'Stream Together: beállítások, munkamenet, meghívások',coverage:'T',stage:'extra',scopes:[TWITCH_GUEST_STAR_READ_SCOPE,TWITCH_GUEST_STAR_MANAGE_SCOPE],actor:'broadcaster',constraint:'beta'},
 {id:'guest-write',label:'Stream Together: beállítás, indítás, vendég, slot',coverage:'T',stage:'native',scopes:[TWITCH_GUEST_STAR_MANAGE_SCOPE],actor:'broadcaster',constraint:'beta'},
 {id:'extension-installed',label:'Telepített Extensionök',coverage:'T',stage:'extra',scopes:TWITCH_EXTENSIONS_READ_SCOPE_OPTIONS,actor:'own-account',constraint:'ownership'},
 {id:'extension-active',label:'Aktív Extension-slotok megtekintése',coverage:'T',stage:'extra',scopes:[],actor:'own-account',constraint:'ownership'},
 {id:'extension-write',label:'Aktív Extension cseréje vagy kikapcsolása',coverage:'T',stage:'native',scopes:TWITCH_EXTENSIONS_WRITE_SCOPE_OPTIONS,actor:'own-account',constraint:'ownership'},
 {id:'profile-write',label:'Saját profil leírása',coverage:'T',stage:'native',scopes:[TWITCH_ACCOUNT_WRITE_SCOPES['update-description']],actor:'own-account',constraint:'target'},
 {id:'chat-color',label:'Saját chat szín módosítása',coverage:'T',stage:'native',scopes:[TWITCH_ACCOUNT_WRITE_SCOPES['chat-color']],actor:'own-account',constraint:'target'},
 {id:'block-list',label:'Saját személyes tiltólista megtekintése',coverage:'T',stage:'extra',scopes:TWITCH_ACCOUNT_READ_SCOPES['blocked-users'],actor:'own-account',constraint:'ownership'},
 {id:'moderated-channels',label:'Saját moderált csatornák',coverage:'T',stage:'extra',scopes:[TWITCH_MODERATED_CHANNELS_READ_SCOPE],actor:'moderator',constraint:'provider'},
 {id:'moderator-read',label:'Saját csatorna moderátorlistája',coverage:'T',stage:'read',scopes:[TWITCH_MODERATOR_READ_SCOPE,TWITCH_MODERATOR_MANAGE_SCOPE],actor:'broadcaster',constraint:'ownership'},
 {id:'moderator-write',label:'Saját csatorna moderátor hozzáadása vagy eltávolítása',coverage:'T',stage:'moderation',scopes:[TWITCH_MODERATOR_MANAGE_SCOPE],actor:'broadcaster',constraint:'target'},
 {id:'vip-read',label:'Saját csatorna VIP-listája',coverage:'T',stage:'read',scopes:[TWITCH_VIP_READ_SCOPE,TWITCH_VIP_MANAGE_SCOPE],actor:'broadcaster',constraint:'ownership'},
 {id:'vip-write',label:'Saját csatorna VIP hozzáadása vagy eltávolítása',coverage:'T',stage:'moderation',scopes:[TWITCH_VIP_MANAGE_SCOPE],actor:'broadcaster',constraint:'target'},
 {id:'account-block',label:'Személyes tiltás és feloldás',coverage:'T',stage:'native',scopes:['user:manage:blocked_users'],actor:'own-account',constraint:'target'},
 {id:'vod-delete',label:'Egyetlen saját VOD törlése',coverage:'T',stage:'media',scopes:['channel:manage:videos'],actor:'broadcaster',constraint:'target'},
 {id:'whisper',label:'Egyedi kézi privát üzenet',coverage:'T',stage:'chat',scopes:[TWITCH_WHISPERS_SCOPE],actor:'own-account',constraint:'target'},
 {id:'power-up',label:'Alkalmazással kezelhető Bits Power-upok',coverage:'T',stage:'native',scopes:[TWITCH_POWER_UP_MANAGE_SCOPE],actor:'broadcaster',constraint:'monetized-beta'},
 {id:'extension-analytics',label:'Extension fejlesztői riport',coverage:'F',stage:'first',scopes:[TWITCH_DEVELOPER_ANALYTICS_SCOPES.extensions],actor:'developer-owner',constraint:'ownership'},
 {id:'game-analytics',label:'Játék fejlesztői riport',coverage:'F',stage:'first',scopes:[TWITCH_DEVELOPER_ANALYTICS_SCOPES.games],actor:'developer-owner',constraint:'ownership'},
 {id:'conduits',label:'App-szintű Conduit és shard',coverage:'K',stage:'operator',scopes:[],actor:'operator',constraint:'excluded'},
 {id:'drops',label:'Drops és entitlement',coverage:'K',stage:'operator',scopes:[],actor:'operator',constraint:'excluded'},
 {id:'extension-secrets',label:'Extension fejlesztői konfiguráció, titkok és tranzakciók',coverage:'K',stage:'operator',scopes:[],actor:'operator',constraint:'excluded'},
 {id:'stream-key',label:'Adáskulcs (titkos adat)',coverage:'K',stage:'operator',scopes:[],actor:'operator',constraint:'excluded'}
];
const selectable=new Set<string>(TWITCH_PERMISSION_SCOPES);
/** Advisory only: existing actor-bound auth receipt, never authorizes or invokes a capability. */
export function describeTwitchNativeCapabilityReview(env:TenantManagementFlags,siteId:string,hasAuthorized:boolean,local:readonly string[],confirmed:readonly string[]){
 const extra=twitchTenantManagementExtraReadAllowed(env,siteId);
 const stages:Record<Stage,boolean>={extra,native:extra&&twitchTenantManagementNativeSettingsWriteAllowed(env,siteId),chat:extra&&twitchTenantManagementChatWriteAllowed(env,siteId),media:extra&&twitchTenantManagementMediaWriteAllowed(env,siteId),read:twitchTenantManagementReadAllowed(env,siteId),moderation:tenantAdministrationAllowed(env,siteId,'/api/integrations/twitch/channel-roles','POST'),first:siteId===DEFAULT_SITE_ID,operator:false};
 const localSet=new Set(local),confirmedSet=new Set(confirmed);
 return {version:1,catalogVersion:TWITCH_PERMISSION_CATALOG_VERSION,rows:rows.map(row=>{
  const stageEnabled=stages[row.stage];
  const scopeStatus=row.coverage==='K'?'not-applicable':!hasAuthorized?'unconfirmed':!row.scopes.length?'not-required':row.scopes.some(s=>confirmedSet.has(s))?'confirmed':row.scopes.some(s=>localSet.has(s))?'unconfirmed':'missing';
  const state=!stageEnabled||row.coverage==='K'?'blocked':scopeStatus==='missing'||scopeStatus==='unconfirmed'?'blocked':'eligible';
  return {...row,scopes:[...row.scopes],selectableScopes:row.scopes.filter(s=>selectable.has(s)),stageEnabled,scopeStatus,state,providerAvailability:row.coverage==='K'?'excluded':'unknown'};
 })};
}
