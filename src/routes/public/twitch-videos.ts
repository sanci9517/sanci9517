import {error,ok} from '../../core/response';
import {DEFAULT_SITE_ID} from '../../core/site-context';
import {creatorLiveReader} from '../../core/creator-live';
import type {Env} from '../../types/env';
import {unavailableRecentVideos,type RecentVideosReader} from '../../core/twitch-recent-videos';

type Binding={broadcaster_id:string;published_content_json:string;id:string;published_slug:string};

/** Default-site archive projection. Visitors cannot select a channel or query. */
export async function publicTwitchVideos(request:Request,env:Env,siteId:string,reader:RecentVideosReader=creatorLiveReader){
 if(request.method!=='GET')return error('METHOD_NOT_ALLOWED',405);
 if(siteId!==DEFAULT_SITE_ID)return error('TWITCH_VIDEOS_NOT_FOUND',404);
 const url=new URL(request.url),origin=request.headers.get('Origin');
 if(url.search||request.headers.get('X-Sanci-Video-Feed')!=='1'||origin&&origin!==url.origin||
    request.headers.get('Sec-Fetch-Site')==='cross-site')return error('INVALID_VIDEO_FEED_REQUEST',403);
 try{
  const {results}=await env.DB.prepare(`SELECT c.broadcaster_id,p.published_content_json,p.id,p.published_slug
   FROM site_twitch_connections c JOIN pages p ON p.site_id=c.site_id JOIN sites s ON s.id=p.site_id
   WHERE c.site_id=? AND c.status='connected' AND lower(c.broadcaster_login)=?
   AND p.published_slug IN ('twitch','sanci-route-twitch') AND p.archived_at IS NULL AND p.is_published=1 AND s.status='active' LIMIT 2`)
   .bind(siteId,'sanci9517').all<Binding>();
  if(results.length!==1)return ok(unavailableRecentVideos());
  const binding=results[0];
  if(typeof binding.published_content_json!=='string'||binding.published_content_json.length>180000)return ok(unavailableRecentVideos());
  const parsed=JSON.parse(binding.published_content_json),page=parsed?.pages?.[binding.id];
  if(parsed?.type!=='sanci-page-document'||parsed.schemaVersion!==1||!page?.nodes?.[page.rootId]||
    page.settings?.access&&page.settings.access!=='public'||!/^[0-9]{1,32}$/.test(binding.broadcaster_id))return ok(unavailableRecentVideos());
  if(binding.published_slug==='sanci-route-twitch'&&
    (parsed.siteId!==siteId||page.slug!==binding.published_slug||page.metadata?.sanciPublicRoute!=='/twitch/'||page.settings?.access!=='public'))
   return ok(unavailableRecentVideos());
  return ok(await reader.readRecentVideos(env,binding.broadcaster_id));
 }catch{return ok(unavailableRecentVideos())}
}
