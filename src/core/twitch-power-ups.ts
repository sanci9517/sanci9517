/** Twitch Bits Custom Power-ups: the app-owned subset only for mutations.
 * Power-ups are not Channel Points or local loyalty points. Twitch's API is
 * beta and monetization eligibility is provider-authoritative. No retry. */
const HELIX = 'https://api.twitch.tv/helix/bits/custom_power_ups';
export const TWITCH_POWER_UP_MANAGE_SCOPE = 'channel:manage:power_ups';
const ID = /^[A-Za-z0-9_-]{1,120}$/u, CHANNEL = /^\d{1,32}$/u;
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
export type PowerUpSettings = {title:string;bits:number;prompt:string;backgroundColor:string;enabled:boolean;userInputRequired:boolean;maxPerStream:number|null;maxPerUserPerStream:number|null;cooldownSeconds:number|null;paused:boolean};
export type PowerUp = PowerUpSettings & {id:string};
export const POWER_UP_SETTINGS_KEYS = ['title','bits','prompt','backgroundColor','enabled','userInputRequired','maxPerStream','maxPerUserPerStream','cooldownSeconds','paused'] as const;
export type PowerUpAction = {action:'create';settings:PowerUpSettings} | {action:'update';id:string;expected:PowerUpSettings;settings:PowerUpSettings} | {action:'delete';id:string;expected:PowerUpSettings};
type Context={clientId:string;accessToken:string;broadcasterId:string;beforeProviderRead?:()=>Promise<void>;beforeProviderWrite?:()=>Promise<void>};
function fail(code:string):never {throw new Error('TWITCH_POWER_UPS_'+code);}
const record=(v:unknown):Record<string,unknown>|null=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const exact=(v:Record<string,unknown>,keys:readonly string[])=>keys.length===Object.keys(v).length&&keys.every(k=>Object.hasOwn(v,k));
const validText=(v:unknown,min:number,max:number):v is string=>typeof v==='string'&&v.length<=max*2&&!CONTROL.test(v)&&[...v].length>=min&&[...v].length<=max;
const integer=(v:unknown,min:number,max=Number.MAX_SAFE_INTEGER):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const limit=(v:unknown,max=Number.MAX_SAFE_INTEGER):v is number|null=>v===null||integer(v,1,max);
export function normalizePowerUpSettings(v:unknown):PowerUpSettings|null{
 const s=record(v);if(!s||!exact(s,POWER_UP_SETTINGS_KEYS)||!validText(s.title,1,45)||!s.title.trim()||s.title!==s.title.trim()||!integer(s.bits,10,10_000)||!validText(s.prompt,0,200)||typeof s.backgroundColor!=='string'||!/^#[0-9a-f]{6}$/iu.test(s.backgroundColor)||typeof s.enabled!=='boolean'||typeof s.userInputRequired!=='boolean'||s.userInputRequired&&!s.prompt.trim()||!limit(s.maxPerStream)||!limit(s.maxPerUserPerStream)||!limit(s.cooldownSeconds,604_800)||typeof s.paused!=='boolean')return null;
 return {title:s.title,bits:s.bits,prompt:s.prompt,backgroundColor:s.backgroundColor.toLowerCase(),enabled:s.enabled,userInputRequired:s.userInputRequired,maxPerStream:s.maxPerStream,maxPerUserPerStream:s.maxPerUserPerStream,cooldownSeconds:s.cooldownSeconds,paused:s.paused};
}
export function normalizePowerUpAction(v:unknown):PowerUpAction|null{
 const x=record(v);if(!x)return null;
 if(x.action==='create'&&exact(x,['action','settings'])){
  const settings=normalizePowerUpSettings(x.settings);return settings&&!settings.paused?{action:'create',settings}:null;
 }
 if((x.action==='update'||x.action==='delete')&&typeof x.id==='string'&&ID.test(x.id)){
  const expected=normalizePowerUpSettings(x.expected);if(!expected)return null;
  if(x.action==='delete'&&exact(x,['action','id','expected']))return {action:'delete',id:x.id,expected};
  if(x.action==='update'&&exact(x,['action','id','expected','settings'])){
   const settings=normalizePowerUpSettings(x.settings);return settings&&!same(expected,settings)?{action:'update',id:x.id,expected,settings}:null;
  }
 }
 return null;
}
function same(a:PowerUpSettings,b:PowerUpSettings):boolean{return POWER_UP_SETTINGS_KEYS.every(k=>a[k]===b[k]);}
function responseLimit(v:unknown,field:string,max=Number.MAX_SAFE_INTEGER):number|null{
 const s=record(v);if(!s||typeof s.is_enabled!=='boolean'||!integer(s[field],0,max)||s.is_enabled&&s[field]===0)return fail('INVALID_RESPONSE');return s.is_enabled?s[field] as number:null;
}
function row(v:unknown,broadcasterId:string):PowerUp{
 const r=record(v);if(!r||r.broadcaster_id!==broadcasterId||typeof r.id!=='string'||!ID.test(r.id))return fail('INVALID_RESPONSE');
 const settings=normalizePowerUpSettings({title:r.title,bits:r.bits,prompt:r.prompt,backgroundColor:r.background_color,enabled:r.is_enabled,userInputRequired:r.is_user_input_required,maxPerStream:responseLimit(r.max_per_stream_setting,'max_per_stream'),maxPerUserPerStream:responseLimit(r.max_per_user_per_stream_setting,'max_per_user_per_stream'),cooldownSeconds:responseLimit(r.global_cooldown_setting,'global_cooldown_seconds',604_800),paused:r.is_paused});
 if(!settings)return fail('INVALID_RESPONSE');return {id:r.id,...settings};
}
function urlFor(ctx:Context,id?:string,manageable=false):URL{
 if(!CHANNEL.test(ctx.broadcasterId)||!ctx.clientId||!ctx.accessToken||id!==undefined&&!ID.test(id))return fail('INVALID_REQUEST');
 const url=new URL(HELIX);url.searchParams.set('broadcaster_id',ctx.broadcasterId);if(manageable)url.searchParams.set('only_manageable_rewards','true');if(id)url.searchParams.set('id',id);return url;
}
async function request(ctx:Context,url:URL,method:'GET'|'POST'|'PATCH'|'DELETE',body?:Record<string,unknown>):Promise<Response>{
 if(method==='GET')await ctx.beforeProviderRead?.();else {if(!ctx.beforeProviderWrite)return fail('INVALID_REQUEST');await ctx.beforeProviderWrite();}
 let response:Response;try{response=await fetch(url,{method,headers:{'Client-Id':ctx.clientId,Authorization:`Bearer ${ctx.accessToken}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:'manual',signal:AbortSignal.timeout(4000)});}catch{return fail(method==='GET'?'UNAVAILABLE':'RESULT_UNCONFIRMED');}
 if(response.status===(method==='DELETE'?204:200))return response;
 // A mutation may have succeeded despite a timeout, network or server error.
 switch(response.status){case 400:return fail('PROVIDER_REJECTED');case 401:return fail('AUTHORIZATION_FAILED');case 403:return fail('FORBIDDEN');case 404:return fail('NOT_FOUND');case 429:return fail('RATE_LIMITED');default:return fail(method==='GET'?'UNAVAILABLE':'RESULT_UNCONFIRMED');}
}
async function parseRows(response:Response,ctx:Context):Promise<PowerUp[]>{
 let value:unknown;const reader=response.body?.getReader();if(!reader)return fail('INVALID_RESPONSE');
 const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:false});let text='',size=0;try{for(;;){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>512*1024){await reader.cancel();return fail('INVALID_RESPONSE');}text+=decoder.decode(chunk.value,{stream:true});}text+=decoder.decode();value=JSON.parse(text);}catch{return fail('INVALID_RESPONSE');}finally{reader.releaseLock();}const r=record(value);if(!r||!Array.isArray(r.data)||r.data.length>50)return fail('INVALID_RESPONSE');
 if(r.pagination!==undefined&&(!record(r.pagination)||Object.keys(record(r.pagination)!).length))return fail('INVALID_RESPONSE');const rows=r.data.map(v=>row(v,ctx.broadcasterId));if(new Set(rows.map(x=>x.id)).size!==rows.length)return fail('INVALID_RESPONSE');return rows;
}
export async function readManageablePowerUps(ctx:Context):Promise<{items:PowerUp[]}>{
 return {items:await parseRows(await request(ctx,urlFor(ctx,undefined,true),'GET'),ctx)};
}
function patchBody(s:PowerUpSettings,expected?:PowerUpSettings):Record<string,unknown>{
 const body:Record<string,unknown>={};
 for(const [key,provider] of [['title','title'],['bits','bits'],['prompt','prompt'],['backgroundColor','background_color'],['enabled','is_enabled'],['userInputRequired','is_user_input_required'],['paused','is_paused']] as const){
  if(!expected&&key==='paused')continue;if(!expected||s[key]!==expected[key]||key==='prompt'&&s.userInputRequired&&!expected.userInputRequired)body[provider]=s[key];
 }
 for(const [key,flag,provider] of [['maxPerStream','is_max_per_stream_enabled','max_per_stream'],['maxPerUserPerStream','is_max_per_user_per_stream_enabled','max_per_user_per_stream'],['cooldownSeconds','is_global_cooldown_enabled','global_cooldown_seconds']] as const){
  if(!expected||s[key]!==expected[key]){body[flag]=s[key]!==null;if(s[key]!==null)body[provider]=s[key];}
 }
 return body;
}
const comparableTitle=(s:string)=>s.normalize('NFC').toLocaleLowerCase('en-US');
export async function executePowerUpAction(ctx:Context,input:PowerUpAction):Promise<{ok:true;item?:PowerUp}>{
 const action=normalizePowerUpAction(input);if(!action||!ctx.beforeProviderWrite)return fail('INVALID_REQUEST');
 if(action.action==='create'){
  const all=await parseRows(await request(ctx,urlFor(ctx),'GET'),ctx);
  if(all.length>=50||all.some(r=>comparableTitle(r.title)===comparableTitle(action.settings.title)))return fail('CONFLICT');
  const created=await parseRows(await request(ctx,urlFor(ctx),'POST',patchBody(action.settings)),ctx).catch(()=>fail('RESULT_UNCONFIRMED'));
  if(created.length!==1||all.some(r=>r.id===created[0].id)||!same(created[0],action.settings))return fail('RESULT_UNCONFIRMED');return {ok:true,item:created[0]};
 }
 // Manageable-only exact-ID pre-read is required before update/delete. A
 // caller-provided identifier or previous unfiltered listing is not proof.
 const current=await parseRows(await request(ctx,urlFor(ctx,action.id,true),'GET'),ctx);
 if(current.length!==1||current[0].id!==action.id||!same(current[0],action.expected))return fail('CONFLICT');
 if(action.action==='delete') {await request(ctx,urlFor(ctx,action.id),'DELETE');return {ok:true};}
 if(comparableTitle(action.settings.title)!==comparableTitle(current[0].title)){
  const all=await parseRows(await request(ctx,urlFor(ctx),'GET'),ctx);
  if(all.some(r=>r.id!==action.id&&comparableTitle(r.title)===comparableTitle(action.settings.title))||!all.some(r=>r.id===action.id&&same(r,action.expected)))return fail('CONFLICT');
 }
 const updated=await parseRows(await request(ctx,urlFor(ctx,action.id),'PATCH',patchBody(action.settings,current[0])),ctx).catch(()=>fail('RESULT_UNCONFIRMED'));
 if(updated.length!==1||updated[0].id!==action.id||!same(updated[0],action.settings))return fail('RESULT_UNCONFIRMED');return {ok:true,item:updated[0]};
}
