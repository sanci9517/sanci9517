import {error,ok} from '../../core/response';
import {normalizeEditorDocument} from '../../core/page-model';
import {projectYoutubeCounter,unavailableYoutubeCounter,type YoutubeCounterGrant,type YoutubeCounterSample} from '../../core/youtube-public-counter';
import {requestHostSiteBinding,resolvedRequestSite} from '../../core/site-domain';
import {CONTENT_TYPES} from '../../../public/editor-v2/core/authored-content.js';
import {youtubeFeedDefaults,youtubeFeedIssue} from '../../../public/editor-v2/core/authored-youtube-feed.js';
import {isLeafType} from '../../../public/editor-v2/core/schema.js';
import {isStructuredType} from '../../../public/editor-v2/core/element-content.js';
import {normalizeCardContent} from '../../../public/editor-v2/core/card-content.js';
import {MAX_PAGE_NODE_COUNT} from '../../../public/editor-v2/core/hierarchy-limits.js';
import {VISIBILITY_DEVICES,isVisibleOnDevice} from '../../../public/editor-v2/core/visibility.js';
import {DEFAULT_SITE_ID} from '../../core/site-context';
import {allowedYoutubeCounter} from '../../core/youtube-counter-storage';
import type {Env} from '../../types/env';

// A platform-owned namespace, not a generic site setting exposed to editors.
// A separate admin consent writer/cron must atomically maintain this record.
export const youtubeCounterSettingsKey=(siteId:string)=>'youtube-public-counter:v1:'+siteId;
type Row={id:string;connection_id:string;channel_id:string;published_content_json:string;status:string;scopes_json:string;expires_at:string;value_json:string};
const query=`SELECT p.id,c.id AS connection_id,c.account_id AS channel_id,p.published_content_json,c.status,c.scopes_json,c.access_token_expires_at AS expires_at,t.value_json
 FROM pages p JOIN sites s ON s.id=p.site_id JOIN social_provider_connections c ON c.site_id=p.site_id
 JOIN site_settings t ON t.key=?
 WHERE p.site_id=? AND p.id=? AND p.is_published=1 AND p.archived_at IS NULL AND s.status='active'
 AND c.provider='youtube' AND c.status='connected' AND CASE WHEN length(t.value_json)<=2048 AND json_valid(t.value_json) THEN c.connected_by_user_id=json_extract(t.value_json,'$.consent.userId') AND EXISTS(
 SELECT 1 FROM site_memberships m JOIN users u ON u.id=m.user_id AND u.is_active=1
 WHERE m.site_id=s.id AND m.role='admin' AND m.status='active' AND m.user_id=json_extract(t.value_json,'$.consent.userId')
 AND m.created_at=json_extract(t.value_json,'$.consent.membershipCreatedAt') AND m.updated_at=json_extract(t.value_json,'$.consent.membershipUpdatedAt')
 AND u.created_at=json_extract(t.value_json,'$.consent.userCreatedAt') AND u.updated_at=json_extract(t.value_json,'$.consent.userUpdatedAt')) ELSE 0 END`;
function visibleCounterNode(page:any,nodeId:string,device:string):boolean{
 const nodes=page?.nodes,target=nodes&&Object.hasOwn(nodes,nodeId)?nodes[nodeId]:null,root=nodes&&Object.hasOwn(nodes,page.rootId)?nodes[page.rootId]:null;
 if(!root||root.id!==page.rootId||root.type!=='root'||!isVisibleOnDevice(root,device)||!target||target.id!==nodeId||target.type!=='youtubefeed'||target.metadata?.contentVersion!==1||!Array.isArray(target.children)||target.children.length!==0||target.props?.displayMode!=='subscribers'||youtubeFeedIssue('youtubefeed',{...youtubeFeedDefaults('youtubefeed'),...target.props}))return false;
 const seen=new Set<string>();let child=target;while(child.id!==page.rootId){
  if(seen.has(child.id)||seen.size>=MAX_PAGE_NODE_COUNT||!isVisibleOnDevice(child,device))return false;seen.add(child.id);
  const id=child.parentId,parent=typeof id==='string'&&Object.hasOwn(nodes,id)?nodes[id]:null;if(!parent||parent.id!==id||!Array.isArray(parent.children)||!parent.children.includes(child.id))return false;
  if(parent.id!==page.rootId){const dropsChildren=isLeafType(parent.type||'')||parent.type==='schedule'||parent.metadata?.contentVersion===1&&CONTENT_TYPES.includes(parent.type)||isStructuredType(parent.type)&&Boolean(parent.props?.contentModel);if(dropsChildren)return false;if(parent.type==='card'&&parent.metadata?.cardContentVersion===1)normalizeCardContent(parent.props?.cardContent);}
  child=parent;
 }return true;
}
/** Anonymous read of one tenant/site/page, no provider calls, no credentials,
 * no visitor-triggered refresh, no public cache. The existing tenant router
 * must derive siteId. An exact native authored block is an additional gate. */
export async function publicYoutubeCounter(request:Request,env:Env,siteId:string,clock=Date.now){
 if(request.method!=='GET')return error('METHOD_NOT_ALLOWED',405);
 const url=new URL(request.url),id=url.searchParams.get('page'),node=url.searchParams.get('node'),device=url.searchParams.get('device'),origin=request.headers.get('Origin');
 if(!id||!/^[A-Za-z0-9_-]{1,128}$/.test(id)||!node||node.length>180||/[\u0000-\u001f\u007f]/u.test(node)||!device||!VISIBILITY_DEVICES.includes(device)||url.searchParams.size!==4||['page','metric','node','device'].some(k=>url.searchParams.getAll(k).length!==1)||url.searchParams.get('metric')!=='subscribers'||request.headers.get('X-YouTube-Public-Feed')!=='1'||origin&&origin!==url.origin||request.headers.get('Sec-Fetch-Site')==='cross-site')return error('INVALID_YOUTUBE_COUNTER_REQUEST',403);
 const none=()=>ok(unavailableYoutubeCounter());
 if(!allowedYoutubeCounter(env,siteId))return none();
 const host=requestHostSiteBinding(request,env),resolved=resolvedRequestSite(request,env),workspace=url.pathname.match(/^\/creator\/([a-z0-9-]+)\/published-youtube-feed$/);if(!host||resolved&&resolved.siteId!==host.siteId)return none();
 if(workspace?(host.siteId!==DEFAULT_SITE_ID||url.origin!==env.CREATOR_SIGNUP_ORIGIN||url.protocol!=='https:'||env.SITE_MEMBERSHIP_ENFORCEMENT!=='enabled'||env.SITE_SCOPED_SETTINGS_ENABLED!=='enabled'):(url.pathname!=='/api/public/youtube-feed'||host.siteId!==siteId))return none();
 const hostSql=host.requiresVerifiedDomain?" AND EXISTS(SELECT 1 FROM site_domains WHERE hostname=? AND site_id=? AND status='verified' AND verified_at IS NOT NULL)":'';
 const tenantSql=workspace?" AND s.slug=? AND s.id GLOB 'creator_*' AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=s.id AND action='creator.register') AND EXISTS(SELECT 1 FROM sites WHERE id=? AND status='active')":'';
 try{
  const {results}=await env.DB.prepare(query+hostSql+tenantSql+' LIMIT 2').bind(youtubeCounterSettingsKey(siteId),siteId,id,...(host.requiresVerifiedDomain?[host.hostname,host.siteId]:[]),...(workspace?[workspace[1],DEFAULT_SITE_ID]:[])).all<Row>();if(results.length!==1)return none();const row=results[0];
  if(row.id!==id||typeof row.published_content_json!=='string'||row.published_content_json.length>180000||typeof row.value_json!=='string'||row.value_json.length>2048)return none();
  const raw=JSON.parse(row.published_content_json);if(raw?.type!=='sanci-page-document'||raw.schemaVersion!==1||raw.siteId&&raw.siteId!==siteId)return none();
  const page=normalizeEditorDocument(raw,id)?.pages[id];
  if(!page||page.settings?.access&&page.settings.access!=='public'||!visibleCounterNode(page,node,device))return none();
  const r=JSON.parse(row.value_json);if(r?.version!==1||r.state!=='sample'||r.siteId!==siteId||r.connectionId!==row.connection_id||r.channelId!==row.channel_id||r.consentEnabled!==true||!r.consent||typeof r.consent.userId!=='string')return none();
  const grant:YoutubeCounterGrant={siteId,connectionId:row.connection_id,channelId:row.channel_id,consentRevision:r.consentRevision,status:row.status,scopesJson:row.scopes_json,expiresAt:row.expires_at,consentEnabled:true};
  const sample:YoutubeCounterSample={siteId:r.siteId,connectionId:r.connectionId,channelId:r.channelId,consentRevision:r.consentRevision,observedAt:r.observedAt,subscriberCount:r.subscriberCount};
  return ok(projectYoutubeCounter(sample,grant,clock()));
 }catch{return none()}
}
