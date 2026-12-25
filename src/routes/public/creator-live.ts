import {error,ok} from '../../core/response';
import {normalizeEditorDocument} from '../../core/page-model';
import {DEFAULT_SITE_ID} from '../../core/site-context';
import {broadcasterIdPattern,creatorLiveReader,type CreatorLiveReader} from '../../core/creator-live';
import {counterUnavailable,publishedCounterProjection} from '../../core/twitch-public-counters';
import {CONTENT_TYPES} from '../../../public/editor-v2/core/authored-content.js';
import {liveChannelLogin,liveDefaults,liveIssue,safeLiveDetailText,safeLiveStartedAt} from '../../../public/editor-v2/core/authored-live-content.js';
import {isLeafType} from '../../../public/editor-v2/core/schema.js';
import {isStructuredType} from '../../../public/editor-v2/core/element-content.js';
import {normalizeCardContent} from '../../../public/editor-v2/core/card-content.js';
import {MAX_PAGE_NODE_COUNT} from '../../../public/editor-v2/core/hierarchy-limits.js';
import type {Env} from '../../types/env';

type PublishedPage={id:string;published_content_json:string|null};
type Binding={type:'live'|'streamcount'|'followers'|'subs';login:string;showStreamTitle:boolean;showCategory:boolean;showStartTime:boolean};
const devices=['desktop','tablet','mobile'];
const unavailable=()=>ok({state:'unavailable',observedAt:null,streamStatus:null,viewerCount:null});
const pageSlugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Mirror the public renderer's atomic child contract. Fail closed if a node
// cannot actually render, even in old/manual snapshots. Follow the published
// child edges AND parent IDs, never a detached matching node in the node map.
function findBinding(row:PublishedPage,nodeId:string,device:string,siteId:string):Binding|null{
 try{
  if(typeof row.published_content_json!=='string'||row.published_content_json.length>180_000)return null;
  const raw=JSON.parse(row.published_content_json);
  // Live authored bindings are v1 canonical Page Model nodes, not legacy
  // schema adapters or versionless placeholder nodes.
  if(raw?.type!=='sanci-page-document'||raw.schemaVersion!==1||raw.siteId&&raw.siteId!==siteId)return null;
  const document=normalizeEditorDocument(raw,row.id),page=document?.pages?.[row.id];
  if(!page?.nodes||!Object.hasOwn(page.nodes,page.rootId)||page.settings?.access&&page.settings.access!=='public')return null;
  const nodes=page.nodes,target=Object.hasOwn(nodes,nodeId)?nodes[nodeId]:null;
  if(!target||target.id!==nodeId||!['live','streamcount','followers','subs'].includes(target.type)||target.metadata?.contentVersion!==1||!Array.isArray(target.children)||target.children.length!==0)return null;
  const root=nodes[page.rootId];
  if(!root||root.id!==page.rootId||root.type!=='root')return null;
  const seen=new Set<string>();let child=target;
  while(child.id!==page.rootId){
   if(seen.has(child.id)||seen.size>=MAX_PAGE_NODE_COUNT||child.visibility===false||child.visibility?.[device]===false)return null;
   seen.add(child.id);
   const id=child.parentId,parent=typeof id==='string'&&Object.hasOwn(nodes,id)?nodes[id]:null;
   if(!parent||parent.id!==id||!Array.isArray(parent.children)||!parent.children.includes(child.id))return null;
   if(parent.id!==page.rootId){
    const dropsChildren=isLeafType(parent.type||'')||parent.type==='schedule'||parent.metadata?.contentVersion===1&&CONTENT_TYPES.includes(parent.type)||isStructuredType(parent.type)&&Boolean(parent.props?.contentModel);
    if(dropsChildren)return null;
    if(parent.type==='card'&&parent.metadata?.cardContentVersion===1)normalizeCardContent(parent.props?.cardContent);
   }
   child=parent;
  }
  // Root is not rendered as an element, but a hidden root should also fail
  // closed rather than authorize an unexpected hidden binding.
  if(root.visibility===false||root.visibility?.[device]===false)return null;
  const props={...liveDefaults(target.type),...target.props};
  if(liveIssue(target.type,props))return null;
  const login=liveChannelLogin(props.channelLogin);
  return login?{type:target.type,login,showStreamTitle:target.type==='live'&&props.showStreamTitle===true,showCategory:target.type==='live'&&props.showCategory===true,showStartTime:target.type==='live'&&props.showStartTime===true}:null;
 }catch{return null;}
}

/** siteId is resolved at Worker ingress; it is never accepted from the URL. */
export async function creatorLiveRoute(request:Request,env:Env,siteId:string,reader:CreatorLiveReader=creatorLiveReader,scope?:{creatorSlug:string}):Promise<Response>{
 if(request.method!=='GET')return error('METHOD_NOT_ALLOWED',405);
 if(!siteId||siteId.length>180)return error('LIVE_BINDING_NOT_FOUND',404);
 const url=new URL(request.url),params=url.searchParams;
 // A path-scoped tenant is resolved by creatorWorkspace, never from query
 // data. Recheck the exact registered slug in the binding and connection
 // SELECTs so a remapped/archived path cannot reuse the prior tenant read.
 const creatorSlug=scope?.creatorSlug;
 if(scope&&(!creatorSlug||!siteId.startsWith('creator_')||!pageSlugPattern.test(creatorSlug)||url.protocol!=='https:'||url.origin!==env.CREATOR_SIGNUP_ORIGIN||url.pathname!==`/creator/${creatorSlug}/published-live`))return error('LIVE_BINDING_NOT_FOUND',404);
 const pathFence=creatorSlug?" AND s.slug=? AND s.id GLOB 'creator_*' AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=s.id AND action='creator.register')":'';
 const pathArgs=creatorSlug?[creatorSlug]:[];
 // A custom header and same-origin browser guard prevent cross-site images,
 // iframe navigations etc. from triggering a read. This is not authentication
 // or a distributed rate limit: the exact binding and cache are still needed.
 const origin=request.headers.get('Origin');
 if(request.headers.get('X-Creator-Live-Refresh')!=='1'||origin&&origin!==url.origin||request.headers.get('Sec-Fetch-Site')==='cross-site')return error('INVALID_LIVE_REFRESH',403);
 if([...params.keys()].some(key=>!['slug','node','device'].includes(key))||['slug','node','device'].some(key=>params.getAll(key).length!==1))return error('INVALID_LIVE_REQUEST',400);
 const slug=params.get('slug')!,node=params.get('node')!,device=params.get('device')!;
 if(slug.length>180||!pageSlugPattern.test(slug)||!node||node.length>180||/[\u0000-\u001f\u007f]/u.test(node)||!devices.includes(device))return error('INVALID_LIVE_REQUEST',400);
 try{
  const page=await env.DB.prepare(`SELECT p.id,p.published_content_json FROM pages p JOIN sites s ON s.id=p.site_id
    WHERE p.site_id=? AND p.published_slug=? AND p.is_published=1 AND p.archived_at IS NULL AND s.status='active'${pathFence} LIMIT 1`).bind(siteId,slug,...pathArgs).first<PublishedPage>();
  const binding=page&&findBinding(page,node,device,siteId);
  if(!binding)return error('LIVE_BINDING_NOT_FOUND',404);
  // Aggregate widgets only read their explicit, previously sampled, public
  // site-admin opt-in. Unlike stream status, the visitor can never initiate
  // a Twitch API request or retrieve the broadcaster's OAuth credential.
  if(binding.type==='followers'||binding.type==='subs'){
   try{return ok(await publishedCounterProjection(request,env,siteId,page!,slug,binding.login,binding.type==='followers'?'followers':'subscriptions',scope?.creatorSlug));}
   catch{return ok(counterUnavailable());}
  }
  // Preserve the deployed default-site role fallback, while honoring explicit
  // membership when its existing schema flag is enabled. Never consult the
  // stored ciphertext or token expiry: only the current active connection.
  const enabled=env.SITE_MEMBERSHIP_ENFORCEMENT==='enabled';
  if(!enabled&&siteId!==DEFAULT_SITE_ID)return unavailable();
  const {results}=await env.DB.prepare(`SELECT c.broadcaster_id FROM site_twitch_connections c
    WHERE c.site_id=? AND lower(c.broadcaster_login)=? AND c.status='connected'${creatorSlug?` AND EXISTS(SELECT 1 FROM sites s WHERE s.id=c.site_id AND s.status='active'${pathFence})`:''} LIMIT 2`).bind(siteId,binding.login,...pathArgs).all<{broadcaster_id:string}>();
  // A stale or ambiguous connection does not authorize an arbitrary channel.
  if(results.length!==1||!broadcasterIdPattern.test(results[0].broadcaster_id))return unavailable();
  const result=await reader.read(env,siteId,results[0].broadcaster_id);
  // Whitelist the projection per persisted node. Shared cache data must not
  // escape a status-only binding, a count binding, or a switch toggled off
  // after the cached data was observed. Unknown/offline never retain details.
  const projection={state:result.state,streamStatus:result.streamStatus,observedAt:result.observedAt,viewerCount:binding.type==='streamcount'?result.viewerCount:null};
  if(result.state==='unavailable'||result.streamStatus!=='live'||binding.type!=='live')return ok(projection);
  const streamTitle=binding.showStreamTitle?safeLiveDetailText(result.streamTitle,'streamTitle'):'',streamCategory=binding.showCategory?safeLiveDetailText(result.streamCategory,'streamCategory'):'',streamStartedAt=binding.showStartTime?safeLiveStartedAt(result.streamStartedAt,Date.parse(result.observedAt)):'';
  return ok({...projection,...(streamTitle?{streamTitle}:{}),...(streamCategory?{streamCategory}:{}),...(streamStartedAt?{streamStartedAt}:{})});
 }catch{return unavailable();}
}
