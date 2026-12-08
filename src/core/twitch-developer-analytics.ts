/** Analytics for resources owned by the connected developer account.
 * https://dev.twitch.tv/docs/api/reference/analytics
 * The CSV URL is a short-lived bearer capability: never fetch, log, persist, or
 * expose it outside the authenticated site-admin response.
 */
export const TWITCH_DEVELOPER_ANALYTICS_SCOPES = Object.freeze({
  extensions:"analytics:read:extensions",
  games:"analytics:read:games"
} as const);
export type TwitchDeveloperAnalyticsKind = keyof typeof TWITCH_DEVELOPER_ANALYTICS_SCOPES;
const GAME = /^\d{1,32}$/u;
const EXTENSION = /^[A-Za-z0-9_-]{1,128}$/u;
const CONTROL = /[\u0000-\u0020\u007f]/u;
const MAX_BODY_BYTES = 524288;
const PAGE_SIZE = 20;
const invalid = () => new Error("TWITCH_DEVELOPER_ANALYTICS_INVALID_REQUEST");
const malformed = () => new Error("TWITCH_DEVELOPER_ANALYTICS_INVALID_RESPONSE");
type Query = {kind:TwitchDeveloperAnalyticsKind; resourceId?:string; cursor?:string; start?:string; end?:string};
export type TwitchDeveloperAnalyticsReport = { resourceId:string; type:"overview_v2"; startedAt:string; endedAt:string; reportUrl:string|null; linkExpiresAt:string|null };
function record(value:unknown):Record<string,unknown> {
  if(!value || typeof value!=="object" || Array.isArray(value))throw malformed();
  return value as Record<string,unknown>;
}
function day(value:unknown):string|null {
  if(typeof value!=="string" || !/^\d{4}-\d{2}-\d{2}$/u.test(value))return null;
  const d=new Date(value+"T00:00:00Z");
  return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===value?value:null;
}
function dateString(value:unknown):string {
  if(typeof value!=="string" || !/^\d{4}-\d{2}-\d{2}T00:00:00(?:\.0{1,9})?Z$/u.test(value) || !day(value.slice(0,10)))throw malformed();
  return value.slice(0,10);
}
function opaque(value:unknown):value is string {
  return typeof value==="string"&&value.length>0&&value.length<=4096&&!CONTROL.test(value);
}
export function normalizeTwitchDeveloperAnalyticsQuery(input:{kind:unknown;query?:unknown;cursor?:unknown;start?:unknown;end?:unknown}, now=Date.now()):Query|null {
  if(typeof input.kind!=="string"||!Object.hasOwn(TWITCH_DEVELOPER_ANALYTICS_SCOPES,input.kind))return null;
  const kind=input.kind as TwitchDeveloperAnalyticsKind, pattern=kind==="games"?GAME:EXTENSION;
  if(input.query!==undefined&&(typeof input.query!=="string"||!pattern.test(input.query)))return null;
  if(input.cursor!==undefined&&(!opaque(input.cursor)||input.query!==undefined))return null;
  if((input.start===undefined)!==(input.end===undefined))return null;
  let start:string|undefined,end:string|undefined;
  if(input.start!==undefined){
    const from=day(input.start),to=day(input.end);
    const yesterday=new Date(now-86400000).toISOString().slice(0,10);
    const earliest=kind==="games"?new Date(now-365*86400000).toISOString().slice(0,10):"2018-01-31";
    if(!from||!to||from<earliest||from>to||to>yesterday)return null;
    start=from;end=to;
  }
  return {kind,...(input.query!==undefined?{resourceId:input.query as string}:{}),...(input.cursor!==undefined?{cursor:input.cursor}:{}),...(start&&end?{start,end}:{})};
}
// The official examples document this exact Twitch report bucket host. Unknown
// hosts are not exposed as navigation; no broad *.amazonaws.com allowlist.
export function safeTwitchDeveloperReportUrl(value:unknown,kind:TwitchDeveloperAnalyticsKind):string|null {
  if(typeof value!=="string"||value.length>8192||CONTROL.test(value))return null;
  try {
    const url=new URL(value);
    if(url.protocol!=="https:"||url.hostname!=="twitch-piper-reports.s3-us-west-2.amazonaws.com"||url.username||url.password||url.port||url.hash||!url.pathname.startsWith(kind==="games"?"/games/":"/dynamic/"))return null;
    return url.href;
  }catch{return null;}
}
async function boundedBody(response:Response):Promise<Record<string,unknown>> {
  if(!response.body)throw malformed();
  const length=response.headers.get("content-length");
  if(length&&(!/^\d+$/u.test(length)||Number(length)>MAX_BODY_BYTES))throw malformed();
  const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false});
  let size=0,content="";
  try{
    for(;;){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>MAX_BODY_BYTES)throw malformed();content+=decoder.decode(chunk.value,{stream:true});}
    return record(JSON.parse(content+decoder.decode()));
  }catch{try{await reader.cancel();}catch{}throw malformed();}
  finally{reader.releaseLock();}
}
export async function readTwitchDeveloperAnalytics(input:Query&{clientId:string;accessToken:string;beforeProviderRead?:()=>Promise<void>},fetchImpl=globalThis.fetch,now=Date.now):Promise<{items:TwitchDeveloperAnalyticsReport[];nextCursor:string|null}>{
  const time=now(), selected=normalizeTwitchDeveloperAnalyticsQuery({kind:input.kind,query:input.resourceId,cursor:input.cursor,start:input.start,end:input.end},time);
  if(!selected||!opaque(input.clientId)||typeof input.accessToken!=="string"||!/^[A-Za-z0-9_.-]{1,2048}$/u.test(input.accessToken))throw invalid();
  const kind=selected.kind;
  const url=new URL("https://api.twitch.tv/helix/analytics/"+kind);
  url.searchParams.set("type","overview_v2");
  if(selected.resourceId)url.searchParams.set(kind==="games"?"game_id":"extension_id",selected.resourceId);
  else {url.searchParams.set("first",String(PAGE_SIZE));if(selected.cursor)url.searchParams.set("after",selected.cursor);}
  if(selected.start&&selected.end){url.searchParams.set("started_at",selected.start+"T00:00:00Z");url.searchParams.set("ended_at",selected.end+"T00:00:00Z");}
  await input.beforeProviderRead?.();
  let response:Response;
  try{response=await fetchImpl(url,{method:"GET",headers:{"Client-Id":input.clientId,Authorization:"Bearer "+input.accessToken},redirect:"manual",signal:AbortSignal.timeout(6000)});}
  catch(cause){throw new Error(cause instanceof Error && (cause.name==="TimeoutError"||cause.name==="AbortError")?"TWITCH_DEVELOPER_ANALYTICS_TIMEOUT":"TWITCH_DEVELOPER_ANALYTICS_UNAVAILABLE");}
  if(response.status!==200){
    const code=({400:"PROVIDER_REJECTED",401:"AUTHORIZATION_FAILED",403:"FORBIDDEN",404:"NOT_FOUND",429:"RATE_LIMITED"} as Record<number,string>)[response.status]||"UNAVAILABLE";
    throw new Error("TWITCH_DEVELOPER_ANALYTICS_"+code);
  }
  const body=await boundedBody(response);
  if(!Array.isArray(body.data)||body.data.length>(selected.resourceId?1:PAGE_SIZE))throw malformed();
  const seen=new Set<string>();
  const items=body.data.map((value):TwitchDeveloperAnalyticsReport=>{
    const row=record(value),id=row[kind==="games"?"game_id":"extension_id"];
    if(typeof id!=="string"||!(kind==="games"?GAME:EXTENSION).test(id)||seen.has(id)||selected.resourceId&&id!==selected.resourceId||row.type!=="overview_v2")throw malformed();
    seen.add(id);
    const date=record(row.date_range),startedAt=dateString(date.started_at),endedAt=dateString(date.ended_at);
    if(startedAt>endedAt)throw malformed();
    // Five-minute link TTL documented by Twitch; show four minutes measured at
    // request start to leave a conservative margin for transit and rendering.
    const reportUrl=now()-time<240000?safeTwitchDeveloperReportUrl(row.URL,kind):null;
    return {resourceId:id,type:"overview_v2",startedAt,endedAt,reportUrl,linkExpiresAt:reportUrl?new Date(time+240000).toISOString():null};
  });
  const page=body.pagination===undefined?{}:record(body.pagination);
  const nextCursor=page.cursor===undefined||page.cursor===""?null:page.cursor;
  if(nextCursor!==null&&(!opaque(nextCursor)||nextCursor===selected.cursor||selected.resourceId))throw malformed();
  return {items,nextCursor};
}
