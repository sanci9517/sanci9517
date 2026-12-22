import {error,ok} from '../../core/response';
import {DEFAULT_SITE_ID} from '../../core/site-context';
import {creatorLiveReader} from '../../core/creator-live';
import {unavailableRecentClips,type RecentClipsReader} from '../../core/twitch-recent-clips';
import type {Env} from '../../types/env';

type Binding={broadcaster_id:string;published_content_json:string;id:string;published_slug:string};
/** Default-site brand projection. Never accept a broadcaster or cursor from visitors. */
export async function publicTwitchClips(request:Request,env:Env,siteId:string,reader:RecentClipsReader=creatorLiveReader){
 if(request.method!=='GET')return error('METHOD_NOT_ALLOWED',405);
 if(siteId!==DEFAULT_SITE_ID)return error('TWITCH_CLIPS_NOT_FOUND',404);
 const url=new URL(request.url),origin=request.headers.get('Origin');
 if(url.search||request.headers.get('X-Sanci-Clip-Feed')!=='1'||origin&&origin!==url.origin||
    request.headers.get('Sec-Fetch-Site')==='cross-site')return error('INVALID_CLIP_FEED_REQUEST',403);
 try{
  const {results}=await env.DB.prepare(`SELECT c.broadcaster_id,p.published_content_json,p.id,p.published_slug
   FROM site_twitch_connections c JOIN pages p ON p.site_id=c.site_id JOIN sites s ON s.id=p.site_id
   WHERE c.site_id=? AND c.status='connected' AND lower(c.broadcaster_login)=?
   AND p.published_slug IN ('twitch','sanci-route-twitch') AND p.archived_at IS NULL AND p.is_published=1 AND s.status='active' LIMIT 2`)
   .bind(siteId,'sanci9517').all<Binding>();
  if(results.length!==1)return ok(unavailableRecentClips());
  const binding=results[0];
  if(typeof binding.published_content_json!=='string'||binding.published_content_json.length>180000)return ok(unavailableRecentClips());
  const parsed=JSON.parse(binding.published_content_json);
  const page=parsed?.pages?.[binding.id];
  if(parsed?.type!=='sanci-page-document'||parsed.schemaVersion!==1||!page?.nodes?.[page.rootId]||
    page.settings?.access&&page.settings.access!=='public'||!/^\d{1,32}$/.test(binding.broadcaster_id))
   return ok(unavailableRecentClips());
  if(binding.published_slug==='sanci-route-twitch'&&
    (parsed.siteId!==siteId||page.slug!==binding.published_slug||page.metadata?.sanciPublicRoute!=='/twitch/'||page.settings?.access!=='public'))
   return ok(unavailableRecentClips());
  return ok(await reader.readRecentClips(env,binding.broadcaster_id));
 }catch{return ok(unavailableRecentClips())}
}
