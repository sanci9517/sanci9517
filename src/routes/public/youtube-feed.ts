import {error,ok} from '../../core/response';
import {normalizeEditorDocument} from '../../core/page-model';
import {readYoutubePublicFeed,YOUTUBE_CHANNEL_ID} from '../../core/youtube-public-feed';
import {publicYoutubeCounter} from './youtube-counter';
import type {Env} from '../../types/env';

type Binding={id:string;connection_id:string;channel_id:string;published_content_json:string};
const query=`SELECT p.id,c.id AS connection_id,c.account_id AS channel_id,p.published_content_json
 FROM pages p JOIN sites s ON s.id=p.site_id JOIN social_provider_connections c ON c.site_id=p.site_id
 WHERE p.site_id=? AND p.id=? AND p.is_published=1 AND p.archived_at IS NULL AND s.status='active'
 AND c.provider='youtube' AND c.status='connected' LIMIT 2`;
/** Host-derived site; only a published, public page with the native block can
 * activate the connected channel. Never accept channel ID or token from a visitor. */
export async function publicYoutubeFeed(request:Request,env:Env,siteId:string,reader=readYoutubePublicFeed){
 if(request.method!=='GET')return error('METHOD_NOT_ALLOWED',405);
 const url=new URL(request.url),origin=request.headers.get('Origin');
 if(url.searchParams.get('metric')==='subscribers')return publicYoutubeCounter(request,env,siteId);
 const id=url.searchParams.get('page');
 if(!id||!/^[A-Za-z0-9_-]{1,128}$/.test(id)||url.searchParams.size!==1||request.headers.get('X-YouTube-Public-Feed')!=='1'||origin&&origin!==url.origin||request.headers.get('Sec-Fetch-Site')==='cross-site')return error('INVALID_YOUTUBE_FEED_REQUEST',403);
 const unavailable=()=>ok({state:'unavailable',channelId:null,observedAt:null,items:[]});
 try{
  const {results}=await env.DB.prepare(query).bind(siteId,id).all<Binding>();
  if(results.length!==1)return unavailable();const row=results[0];
  if(!YOUTUBE_CHANNEL_ID.test(row.channel_id)||!row.connection_id||typeof row.published_content_json!=='string'||row.published_content_json.length>180000)return unavailable();
  const raw=JSON.parse(row.published_content_json);if(raw?.type!=='sanci-page-document'||raw.schemaVersion!==1||raw.siteId&&raw.siteId!==siteId)return unavailable();
  const model=normalizeEditorDocument(raw,id),page=model?.pages[id];
  if(!page||page.settings?.access&&page.settings.access!=='public'||!Object.values(page.nodes).some((n:any)=>n?.type==='youtubefeed'&&n.metadata?.contentVersion===1&&n.children?.length===0))return unavailable();
  const result=await reader(siteId,row.connection_id,row.channel_id);
  // Recheck the same connection and published snapshot after any provider I/O.
  const {results:after}=await env.DB.prepare(query).bind(siteId,id).all<Binding>();
  if(after.length!==1||after[0].connection_id!==row.connection_id||after[0].channel_id!==row.channel_id||after[0].published_content_json!==row.published_content_json)return unavailable();
  return result.state==='ready'&&result.channelId===row.channel_id?ok(result):unavailable();
 }catch{return unavailable()}
}
