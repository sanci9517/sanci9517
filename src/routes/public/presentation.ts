import {error,ok} from '../../core/response';
import {loadPresentation,defaultPresentation} from '../../core/site-presentation';
import {presentationAccess} from '../admin/presentation';
import {isDraftPreviewRequested,withDraftPreviewHeaders} from '../../core/draft-preview';
import type {Env} from '../../types/env';

export async function publicPresentationRoute(request:Request,env:Env,siteId:string){
  const url=new URL(request.url),preview=isDraftPreviewRequested(url),finish=preview?withDraftPreviewHeaders:(response:Response)=>response;
  if(request.method!=='GET')return finish(error('METHOD_NOT_ALLOWED',405));
  try{
    // The Editor itself uses the site's draft tokens without any page slug.
    // Keep that site-scoped authenticated API; it is not a draft page catalog.
    if(preview){const user=await presentationAccess(request,env,siteId,'editor');if(user instanceof Response)return finish(user);if(url.searchParams.getAll('preview').length!==1)return finish(error('INVALID_PRESENTATION_PREVIEW',400));}
    const document=await loadPresentation(env,siteId);const presentation=preview?document.draft:document.published??defaultPresentation(siteId).draft;
    return finish(ok({siteId,themeVersion:presentation.themeVersion,revision:preview?document.revision:presentation.revision,tokens:presentation.tokens,status:preview?'draft':'published'}));
  }catch{return finish(error('SITE_PRESENTATION_UNAVAILABLE',503))}
}
