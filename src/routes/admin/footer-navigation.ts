import {error,ok} from '../../core/response';
import {readAuthJson} from '../../core/auth/auth-route-context';
import {readFooter,footerKey,type FooterTree} from '../../core/footer-navigation';
import type {Env} from '../../types/env';
type Fence={sql:string;args:string[]};
type Validate=(value:unknown)=>{tree?:FooterTree;pageIds:string[];code?:string};
type Page={id:string;title:string;slug:string;published_title:string|null;published_slug:string|null;is_published:number};
export async function footerNavigationRoute(request:Request,env:Env,siteId:string,userId:string,fence:Fence,denial:()=>Promise<Response|null>,validate:Validate){
 const deny=await denial();if(deny)return deny;
 const {raw,snapshot}=await readFooter(env,siteId);
 if(!snapshot||!validate(snapshot.draft).tree||!validate(snapshot.published).tree)return error('INVALID_FOOTER_SNAPSHOT',409);
 const {draft,published,revision,publishedRevision}=snapshot;
 if(request.method==='GET'){
  const pages=await env.DB.prepare('SELECT id,title,slug,published_title,published_slug,is_published FROM pages WHERE site_id=? AND archived_at IS NULL ORDER BY sort_order,id').bind(siteId).all<Page>();
  const revoked=await denial();if(revoked)return revoked;
  const response=ok({siteId,ownerUserId:userId,draft,published,revision,publishedRevision,pages:pages.results.map(p=>({id:p.id,title:p.title,slug:p.slug,isPublished:Boolean(p.is_published),publishedTitle:p.published_title,publishedSlug:p.published_slug}))});
  response.headers.set('Cache-Control','private, no-store');return response;
 }
 if(!['PUT','POST'].includes(request.method))return error('METHOD_NOT_ALLOWED',405);
 if(request.headers.get('Origin')!==new URL(request.url).origin||request.headers.get('Sec-Fetch-Site')==='cross-site')return error('INVALID_ORIGIN',403);
 const body=await readAuthJson(request,180000);
 if(!body||Object.keys(body).some(k=>!['expectedOwnerId','expectedSiteId','expectedRevision',request.method==='PUT'?'tree':'action'].includes(k)))return error('INVALID_NAVIGATION',400);
 if(body.expectedOwnerId!==userId||body.expectedSiteId!==siteId)return error('NAVIGATION_CONTEXT_CHANGED',409);
 if(!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision!==revision)return error('REVISION_CONFLICT',409);
 const publishing=request.method==='POST';
 if(publishing&&(body.action!=='publish'||raw===null))return error('INVALID_NAVIGATION_ACTION',400);
 const checked=validate(publishing?draft:body.tree);
 if(!checked.tree||JSON.stringify(checked.tree).length>170000)return error('INVALID_NAVIGATION',400);
 if(!publishing&&revision>=Number.MAX_SAFE_INTEGER)return error('REVISION_CONFLICT',409);
 const next=publishing?{...snapshot,published:checked.tree,publishedRevision:revision}:{...snapshot,draft:checked.tree,revision:revision+1};
 const key=footerKey(siteId);
 // The compare-and-swap and page ownership check happen in the same SQL
 // statement. Public targets must still be published at commit time.
 const targetGuard=`NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM pages p WHERE p.site_id=? AND p.id=j.value AND p.archived_at IS NULL${publishing?' AND p.is_published=1 AND p.published_slug IS NOT NULL AND p.published_content_json IS NOT NULL AND EXISTS(SELECT 1 FROM editor_revisions r WHERE r.id=p.published_revision_id AND r.page_id=p.id)':''}))`;
 const args=[JSON.stringify(checked.pageIds),siteId,...fence.args];
 const write=raw===null
  ?env.DB.prepare(`INSERT INTO site_settings(key,value_json,updated_at) SELECT ?,?,CURRENT_TIMESTAMP WHERE ${targetGuard} AND ${fence.sql} ON CONFLICT(key) DO NOTHING`).bind(key,JSON.stringify(next),...args)
  :env.DB.prepare(`UPDATE site_settings SET value_json=?,updated_at=CURRENT_TIMESTAMP WHERE key=? AND value_json=? AND ${targetGuard} AND ${fence.sql}`).bind(JSON.stringify(next),key,raw,...args);
 const result=await env.DB.batch([write,env.DB.prepare('INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1').bind(crypto.randomUUID(),userId,publishing?'footer.publish':'footer.update','site',siteId,JSON.stringify({revision:next.revision}))]);
 const revoked=await denial();if(revoked)return revoked;
 if(result[0]?.meta.changes!==1||result[1]?.meta.changes!==1)return error('REVISION_OR_TARGET_CONFLICT',409,'A lábléc vagy a céloldal megváltozott. Frissítsd a listát.');
 return ok(publishing?{published:true,revision:next.revision,publishedRevision:next.publishedRevision}:{draft:next.draft,revision:next.revision,publishedRevision:next.publishedRevision});
}
