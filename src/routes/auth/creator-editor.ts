import {siteMotionPolicy} from '../../../public/editor-v2/core/site-motion-policy.js';
import {publishedCreatorTransitionHead} from '../../core/page-view-transition';
import {loadPresentation} from '../../core/site-presentation';
import type {Env} from '../../types/env';
import {error} from '../../core/response';
import {readAuthJson} from '../../core/auth/auth-route-context';
import {executeEditorAction} from '../admin/editor';
import {mapAuthorizedPage,type PageRow} from '../public/pages';
import {creatorMenuPresentation} from './creator-public-menu';
import {renderCreatorFooter} from './creator-footer';
import {DRAFT_BINDING_PATTERN,DRAFT_PAGE_ID_PATTERN,draftPreviewErrorHtml,savedDraftBinding} from '../../core/draft-preview';
import {normalizeOpenGraphMetadata} from '../../../public/editor-v2/core/seo-metadata.js';

function headers(origin:string,scope:string,media=scope+'/media',view?:{path:string;embedded:boolean},schedulePath?:string,youtubePath?:string,livePath?:string,formsPath?:string){
 return {'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer',
 'X-Robots-Tag':scope?'noindex, nofollow':'noindex',
 'Content-Security-Policy':`default-src 'none'; script-src 'wasm-unsafe-eval' ${origin}/editor-v2/ ${origin}/assets/; style-src 'self' 'unsafe-inline'; img-src data: blob: ${origin}/assets/ ${origin}/editor-v2/ ${origin+media}${youtubePath?' https://i.ytimg.com':''}; media-src ${origin+media}; font-src 'self' data:; connect-src ${origin}/assets/ ${scope?origin+scope+'/':schedulePath?origin+schedulePath+' '+origin+media:"'none'"}${youtubePath?' '+origin+youtubePath:''}${livePath?' '+origin+livePath:''}${formsPath?' '+origin+formsPath+'/published-forms '+origin+formsPath+'/published-form-uploads':''}; frame-ancestors ${view?.embedded?"'self'":"'none'"}; ${view&&!view.embedded?'frame-src '+origin+view.path+'; ':youtubePath?'frame-src https://www.youtube-nocookie.com; ':''}base-uri 'none'; form-action 'none'`};
}

export async function creatorEditorHtml(env:Env,origin:string,slug:string){
 const response=await env.ASSETS.fetch(origin+'/editor-v2/index.html');
 if(!response.ok)return error('EDITOR_UNAVAILABLE',503);
 const scope='/creator/'+slug;
 const html=(await response.text()).replace(/<title>(?:Sanci9517 Visual Editor v2|Youfreely Visual Editor)<\/title>/,'<title>Youfreely Visual Editor · '+slug+'</title>');
 const scoped=html.replace(/<strong>(?:SANCI9517|Youfreely)<\/strong>/,`<strong><a style="color:inherit" href="${scope}" title="Vissza a munkatérhez">${slug}</a></strong>`).replace('<span>Visual Editor</span>','<span>Youfreely Visual Editor</span>');
 return new Response(scoped,{headers:headers(origin,scope)});
}

// The existing renderer receives one immutable, already scoped page. It
// must never fetch the platform host's default page or presentation.
type DraftView={pageId:string;binding:string;toolbar:boolean;embedded:boolean};
const viewportKeys=['width','height','desktopWidth','tabletWidth','mobileWidth','desktopHeight','tabletHeight','mobileHeight'];
const previewKeys=['pageId','preview','embed','compare','device','binding','revision','inspectChannel',...viewportKeys];

export function parseCreatorPreview(query:URLSearchParams){
 if([...query.keys()].some(key=>!previewKeys.includes(key))||previewKeys.some(key=>query.getAll(key).length>1))return null;
 const pageId=query.get('pageId'),binding=query.get('binding'),device=query.get('device'),channel=query.get('inspectChannel'),rawRevision=query.get('revision');
 const revision=rawRevision===null?null:/^(?:0|[1-9]\d{0,15})$/.test(rawRevision)&&Number.isSafeInteger(Number(rawRevision))?Number(rawRevision):undefined;
 if(revision===undefined)return null;
 const toolbar=query.get('preview')==='1',embedded=query.get('embed')==='1';
 if(pageId!==null&&!DRAFT_PAGE_ID_PATTERN.test(pageId))return null;
 if(!toolbar)return query.size===0||query.size===1&&pageId?{pageId,binding:null,revision:null,toolbar:false,embedded:false}:null;
 if(!pageId||binding!==null&&!DRAFT_BINDING_PATTERN.test(binding)||embedded&&!binding||
    ['embed','compare'].some(key=>query.has(key)&&query.get(key)!=='1')||
    embedded&&query.has('compare')||device!==null&&!['desktop','tablet','mobile'].includes(device)||
    channel!==null&&!/^sanci9517-editor-parity-[a-f0-9]{64}$/.test(channel)||
    viewportKeys.some(key=>query.has(key)&&!/^\d{3,4}$/.test(query.get(key)!)))return null;
 return {pageId,binding,revision,toolbar,embedded};
}

export async function creatorPrivatePreview(env:Env,origin:string,slug:string,siteId:string,row:PageRow,view:NonNullable<ReturnType<typeof parseCreatorPreview>>){
 const binding=await savedDraftBinding(siteId,{...row,content_json:row.content_json||''});
 if(view.binding!==null&&view.binding!==binding){
  const failed=draftPreviewErrorHtml(409);
  return new Response((await failed.text()).replace('href="/admin/editor"',`href="/creator/${slug}/editor"`),{status:409,headers:failed.headers});
 }
 return creatorRender(env,origin,slug,siteId,row,true,'','',{pageId:row.id,binding,toolbar:view.toolbar,embedded:view.embedded});
}

export async function creatorRender(env:Env,origin:string,slug:string,siteId:string,row:PageRow,draft:boolean,fallback='',navigationHtml='',view?:DraftView){
 const page=await mapAuthorizedPage(env,siteId,row,draft);
 if(!page)return error('INVALID_PAGE',409);
 const shell=await env.ASSETS.fetch(origin+'/visual-page.html');
 if(!shell.ok)return error('RENDERER_UNAVAILABLE',503);
 const template=await shell.text();
 const styles=template.split('</head>')[0].match(/<link rel="stylesheet"[^>]+>|<style>[\s\S]*?<\/style>/g)?.join('')||'';
 const watchdog=template.match(/<script src="\/assets\/page-hydration-watchdog\.js\?v=20261222-hydration-v2"><\/script>/)?.[0]||'';
 const renderer=template.match(/<script type="module" src="\/assets\/page-renderer\.js\?[^"]+"><\/script>/)?.[0];
 if(!renderer)return error('RENDERER_UNAVAILABLE',503);
 const presentation=await loadPresentation(env,siteId).catch(()=>null);
 const tokens=draft?presentation?.draft.tokens:presentation?.published?.tokens;
 const snapshot=JSON.stringify({...page,tokens}).replaceAll('<','\\u003c');
 const outer=view?.toolbar&&!view.embedded;
 const footer=draft?'':await renderCreatorFooter(env,siteId,slug,page.slug).catch(()=> '');
 const escapeAttribute=(value:string)=>value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const headTitle=draft?'Mentett piszkozat előnézete':page.title.trim()||'Creator';
 let openGraph:{title?:string;description?:string}={};try{openGraph=normalizeOpenGraphMetadata(page.content?.metadata?.openGraph)}catch{}
 const openGraphTitle=!draft&&(openGraph.title||headTitle),openGraphDescription=!draft&&(openGraph.description||page.description.trim());
 const canonical=draft?'':new URL('/'+encodeURIComponent(slug)+(page.slug==='kezdolap'?'':'/'+encodeURIComponent(page.slug)),origin).href;
 const description=draft?'':page.description.trim();
 const seo=canonical?[
  `<link rel="canonical" href="${escapeAttribute(canonical)}">`,
  `<meta property="og:url" content="${escapeAttribute(canonical)}">`,
  '<meta property="og:type" content="website">',
  `<meta property="og:title" content="${escapeAttribute(openGraphTitle||headTitle)}">`,
  '<meta name="twitter:card" content="summary">',
   ...(description?[
   `<meta name="description" content="${escapeAttribute(description)}">`,
   ]:[]),
   ...(openGraphDescription?[`<meta property="og:description" content="${escapeAttribute(openGraphDescription)}">`]:[])
 ].join(''):'<meta name="robots" content="noindex, nofollow">';
 const meta=view?`<meta name="sanci-draft-binding" content="${view.binding}"><meta name="sanci-draft-page-id" content="${escapeAttribute(view.pageId)}">`:'';
 const previewPath='/creator/'+slug+'/preview';
 const mediaPath='/creator/'+slug+(draft?'/media':'/published-media/');
 const schedulePath=outer?undefined:'/creator/'+slug+(draft?'/editor-schedule':'/published-schedule');
 const youtubePath=!draft&&Object.values(page.content.nodes).some((n:any)=>n?.type==='youtubefeed'&&n.metadata?.contentVersion===1)?'/creator/'+slug+'/published-youtube-feed':undefined;
 const livePath=!draft&&Object.values(page.content.nodes).some((n:any)=>['live','streamcount','followers','subs'].includes(n?.type)&&n.metadata?.contentVersion===1)?'/creator/'+slug+'/published-live':undefined;
 const formsPath=!draft&&Object.values(page.content.nodes).some((n:any)=>n?.type==='form'&&n.props?.formBindingVersion===1&&typeof n.props?.formId==='string')?'/creator/'+slug:undefined;
 const renderHeaders=headers(origin,'',mediaPath,view?.toolbar?{path:previewPath,embedded:view.embedded}:undefined,schedulePath,youtubePath,livePath,formsPath);
 const responseHeaders=new Headers(renderHeaders);
 if(draft){
  responseHeaders.set('X-Robots-Tag','noindex, nofollow');
  responseHeaders.set('Vary','Cookie');
  responseHeaders.set('X-Content-Type-Options','nosniff');
  responseHeaders.set('Cross-Origin-Resource-Policy','same-origin');
  responseHeaders.set('X-Frame-Options',view?.embedded?'SAMEORIGIN':'DENY');
 }else responseHeaders.delete('X-Robots-Tag');
 return new Response(`<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeAttribute(headTitle)}</title>${seo}${meta}${publishedCreatorTransitionHead(page.content?.metadata?.viewTransition,slug,Boolean(navigationHtml),draft||siteMotionPolicy(tokens)==='static')}${styles}${!draft&&navigationHtml?creatorMenuPresentation(page.content):''}</head>
 <body data-creator-snapshot="1"${draft?' data-creator-draft="1"':''} data-creator-media="/creator/${slug}/${draft?'media':'published-media/'}">${draft?'<aside style="padding:10px;text-align:center;background:#152034;color:white">Mentett piszkozat · privát előnézet</aside>':''}
 ${navigationHtml}<main>${fallback}<h1 hidden id="page-title"></h1><p hidden id="page-description"></p><div id="content-canvas" class="content-canvas"></div></main>${footer}
 ${outer?'':`<script type="application/json" id="creator-snapshot">${snapshot}</script>`}${watchdog}${renderer}</body></html>`,{headers:responseHeaders});
}

type Context={pageSlug:string;slug:string;site:string;uid:string;id:string;fence:{sql:string;args:string[]}};
export async function creatorDocument(request:Request,env:Env,ctx:Context){
 const {uid,id,site,fence}=ctx;
 const url=new URL(request.url);
 if(url.searchParams.get('pageId')!==id||url.searchParams.size!==1)return error('PAGE_NOT_FOUND',404);
 let command=request;
 if(request.method!=='GET'){
  if(!['POST','PUT'].includes(request.method))return error('METHOD_NOT_ALLOWED',405);
  const body=await readAuthJson(request,190000);
  if(!body||body.pageId!==id||body.expectedOwnerUserId!==uid)return error('EDITOR_ACCOUNT_CHANGED',409);
  if(request.method==='POST'&&body.action!=='unpublish'){
   const doc=body.document as {siteId?:string;activePageId?:string;pages?:Record<string,{slug?:string}>}|undefined;
   if(doc?.siteId!==site||doc.activePageId!==id||doc.pages?.[id]?.slug!==ctx.pageSlug)return error('SITE_SCOPE_MISMATCH',403);
  }
  command=new Request(request.url,{method:request.method,body:JSON.stringify(body)});
 }
 return executeEditorAction(command,env,site,{user:{id:uid},fence,denial:async()=>{
  const valid=await env.DB.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();
  return valid?null:error('SITE_ACCESS_DENIED',403);
 }});
}
