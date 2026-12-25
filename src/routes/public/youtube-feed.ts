import {error,ok} from '../../core/response';
import {normalizeEditorDocument} from '../../core/page-model';
import {readYoutubePublicFeed,YOUTUBE_CHANNEL_ID} from '../../core/youtube-public-feed';
import {publicYoutubeCounter} from './youtube-counter';
import {requestHostSiteBinding,resolvedRequestSite} from '../../core/site-domain';
import {DEFAULT_SITE_ID} from '../../core/site-context';
import type {Env} from '../../types/env';

type Binding={id:string;connection_id:string;channel_id:string;published_content_json:string};
const query=`SELECT p.id,c.id AS connection_id,c.account_id AS channel_id,p.published_content_json
 FROM pages p JOIN sites s ON s.id=p.site_id JOIN social_provider_connections c ON c.site_id=p.site_id
 WHERE p.site_id=? AND p.id=? AND p.is_published=1 AND p.archived_at IS NULL AND s.status='active'
 AND c.provider='youtube' AND c.status='connected'`;
/** Host-derived site; only a published, public page with the native block can
 * activate the connected channel. Never accept channel ID or token from a visitor. */
export async function publicYoutubeFeed(request:Request,env:Env,siteId:string,reader=readYoutubePublicFeed,scope?:{creatorSlug:string}){
 if(request.method!=='GET')return error('METHOD_NOT_ALLOWED',405);
 const url=new URL(request.url),origin=request.headers.get('Origin');
 if(url.searchParams.get('metric')==='subscribers')return publicYoutubeCounter(request,env,siteId);
 const id=url.searchParams.get('page');
 if(!id||!/^[A-Za-z0-9_-]{1,128}$/.test(id)||url.searchParams.size!==1||request.headers.get('X-YouTube-Public-Feed')!=='1'||origin&&origin!==url.origin||request.headers.get('Sec-Fetch-Site')==='cross-site')return error('INVALID_YOUTUBE_FEED_REQUEST',403);
 const unavailable=()=>ok({state:'unavailable',channelId:null,observedAt:null,items:[]});
 // The ingress already resolved the tenant from its registered workspace.
 // Fence it at both the binding read and the post-provider read, including
 // the exact platform host. Do not accept tenant IDs from query or headers.
 let pathSql='',pathArgs:string[]=[];
 if(scope){
  const slug=scope.creatorSlug,host=requestHostSiteBinding(request,env),resolved=resolvedRequestSite(request,env);
  if(!siteId.startsWith('creator_')||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||
    env.SITE_MEMBERSHIP_ENFORCEMENT!=='enabled'||env.SITE_SCOPED_SETTINGS_ENABLED!=='enabled'||
    url.protocol!=='https:'||url.origin!==env.CREATOR_SIGNUP_ORIGIN||url.pathname!==`/creator/${slug}/published-youtube-feed`||
    !host||host.siteId!==DEFAULT_SITE_ID||resolved&&resolved.siteId!==DEFAULT_SITE_ID)return unavailable();
  pathSql=" AND s.slug=? AND s.id GLOB 'creator_*' AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=s.id AND action='creator.register') AND EXISTS(SELECT 1 FROM sites WHERE id=? AND status='active')"+(host.requiresVerifiedDomain?" AND EXISTS(SELECT 1 FROM site_domains WHERE hostname=? AND site_id=? AND status='verified' AND verified_at IS NOT NULL)":"");
  pathArgs=[slug,DEFAULT_SITE_ID,...(host.requiresVerifiedDomain?[host.hostname,DEFAULT_SITE_ID]:[])];
 }else if(url.pathname!=='/api/public/youtube-feed')return unavailable();
 const readBinding=()=>env.DB.prepare(query+pathSql+' LIMIT 2').bind(siteId,id,...pathArgs).all<Binding>();
 try{
  const {results}=await readBinding();
  if(results.length!==1)return unavailable();const row=results[0];
  if(!YOUTUBE_CHANNEL_ID.test(row.channel_id)||!row.connection_id||typeof row.published_content_json!=='string'||row.published_content_json.length>180000)return unavailable();
  const raw=JSON.parse(row.published_content_json);if(raw?.type!=='sanci-page-document'||raw.schemaVersion!==1||raw.siteId&&raw.siteId!==siteId)return unavailable();
  const model=normalizeEditorDocument(raw,id),page=model?.pages[id];
  if(!page||page.settings?.access&&page.settings.access!=='public'||!Object.values(page.nodes).some((n:any)=>n?.type==='youtubefeed'&&n.metadata?.contentVersion===1&&n.children?.length===0&&n.props?.displayMode!=='subscribers'))return unavailable();
  const result=await reader(siteId,row.connection_id,row.channel_id);
  // Recheck the same connection and published snapshot after any provider I/O.
  const {results:after}=await readBinding();
  if(after.length!==1||after[0].connection_id!==row.connection_id||after[0].channel_id!==row.channel_id||after[0].published_content_json!==row.published_content_json)return unavailable();
  return result.state==='ready'&&result.channelId===row.channel_id?ok(result):unavailable();
 }catch{return unavailable()}
}
