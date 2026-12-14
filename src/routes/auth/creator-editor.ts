import type {Env} from '../../types/env';
import {error} from '../../core/response';
import {readAuthJson} from '../../core/auth/auth-route-context';
import {executeEditorAction} from '../admin/editor';
import {mapPage,type PageRow} from '../public/pages';

function headers(origin:string,scope:string,media=scope+'/media'){
 return {'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','Referrer-Policy':'no-referrer',
 'X-Robots-Tag':scope?'noindex, nofollow':'noindex',
 'Content-Security-Policy':`default-src 'none'; script-src ${origin}/editor-v2/ ${origin}/assets/; style-src 'self' 'unsafe-inline'; img-src data: blob: ${origin}/assets/ ${origin}/editor-v2/ ${origin+media}; media-src ${origin+media}; font-src 'self' data:; connect-src ${scope?origin+scope+'/':"'none'"}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`};
}

export async function creatorEditorHtml(env:Env,origin:string,slug:string){
 const response=await env.ASSETS.fetch(origin+'/editor-v2/index.html');
 if(!response.ok)return error('EDITOR_UNAVAILABLE',503);
 const scope='/creator/'+slug;
 const html=(await response.text()).replace('<title>Sanci9517 Visual Editor v2</title>','<title>Visual Editor · '+slug+'</title>');
 const scoped=html.replace('<strong>SANCI9517</strong>',`<strong><a style="color:inherit" href="${scope}" title="Vissza a munkatérhez">${slug}</a></strong>`)
  .replace('<button id="newPage"', '<button hidden disabled id="newPage"');
 return new Response(scoped,{headers:headers(origin,scope)});
}

// The existing renderer receives one immutable, already scoped page. It
// must never fetch the platform host's default page or presentation.
export async function creatorRender(env:Env,origin:string,slug:string,row:PageRow,draft:boolean,fallback='',navigationHtml=''){
 const page=mapPage(row,draft);
 if(!page)return error('INVALID_PAGE',409);
 const shell=await env.ASSETS.fetch(origin+'/visual-page.html');
 if(!shell.ok)return error('RENDERER_UNAVAILABLE',503);
 const template=await shell.text();
 const styles=template.split('</head>')[0].match(/<link rel="stylesheet"[^>]+>|<style>[\s\S]*?<\/style>/g)?.join('')||'';
 const renderer=template.match(/<script type="module" src="\/assets\/page-renderer\.js\?[^"]+"><\/script>/)?.[0];
 if(!renderer)return error('RENDERER_UNAVAILABLE',503);
 const snapshot=JSON.stringify(page).replaceAll('<','\\u003c');
 return new Response(`<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Creator</title>${styles}</head>
 <body data-creator-snapshot="1" data-creator-media="/creator/${slug}/${draft?'media':'published-media/'}">${draft?'<aside style="padding:10px;text-align:center;background:#152034;color:white">Mentett piszkozat · privát előnézet</aside>':''}
 ${navigationHtml}<main>${fallback}<h1 hidden id="page-title"></h1><p hidden id="page-description"></p><div id="content-canvas" class="content-canvas"></div></main>
 <script type="application/json" id="creator-snapshot">${snapshot}</script>${renderer}</body></html>`,{headers:headers(origin,'','/creator/'+slug+(draft?'/media':'/published-media/'))});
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
