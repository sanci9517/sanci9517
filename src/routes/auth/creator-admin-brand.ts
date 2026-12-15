import type {Env} from '../../types/env';
import {error,ok} from '../../core/response';
import {readAuthJson} from '../../core/auth/auth-route-context';

type Fence={sql:string;args:string[]};
type Brand={name:string;logoId:string|null;revision:number};
const imageId=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/u;
const mimeList="('image/png','image/jpeg','image/webp')";
export const brandEscape=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));

export async function readCreatorAdminBrand(env:Env,siteId:string,fallback:string,fence:Fence):Promise<Brand>{
 const row=await env.DB.prepare(`SELECT json_extract(s.value_json,'$.adminName') AS name,
  json_extract(s.value_json,'$.siteName') AS siteName,
  coalesce(json_extract(s.value_json,'$.adminBrandRevision'),0) AS revision,
  (SELECT m.id FROM media m WHERE m.site_id=s.site_id AND m.id=json_extract(s.value_json,'$.adminLogoId')
   AND m.archived_at IS NULL AND m.mime_type IN ${mimeList}) AS logoId
  FROM site_scoped_settings s WHERE s.site_id=? AND s.key='site' AND ${fence.sql}`).bind(siteId,...fence.args)
  .first<{name:unknown;siteName:unknown;revision:unknown;logoId:string|null}>();
 const validName=(value:unknown):value is string=>typeof value==='string'&&!!value.trim()&&value.length<=64;
 return {name:validName(row?.name)?row.name:validName(row?.siteName)?row.siteName:fallback,
  logoId:row?.logoId&&imageId.test(row.logoId)?row.logoId:null,
  revision:Number.isSafeInteger(row?.revision)&&Number(row?.revision)>=0?Number(row?.revision):0};
}

export async function creatorAdminBrandRoute(request:Request,env:Env,siteId:string,scope:string,fallback:string,fence:Fence){
 const stillOwn=()=>env.DB.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();
 if(request.method==='PUT'){
  const body=await readAuthJson(request,4096);
  if(!body||Object.keys(body).length!==3||Object.keys(body).some(k=>!['name','logoId','revision'].includes(k))
   ||typeof body.name!=='string'||body.name.trim().length<1||body.name.trim().length>64||/[\u0000-\u001f\u007f]/u.test(body.name)
   ||!(body.logoId===null||typeof body.logoId==='string'&&imageId.test(body.logoId))
   ||!Number.isSafeInteger(body.revision)||Number(body.revision)<0||Number(body.revision)>=Number.MAX_SAFE_INTEGER)
   return error('INVALID_ADMIN_BRAND',400);
  const old=Number(body.revision),logo=body.logoId as string|null;
  const result=await env.DB.prepare(`UPDATE site_scoped_settings SET
    value_json=json_set(value_json,'$.adminName',?,'$.adminLogoId',?,'$.adminBrandRevision',?),updated_at=CURRENT_TIMESTAMP
    WHERE site_id=? AND key='site' AND coalesce(json_extract(value_json,'$.adminBrandRevision'),0)=?
    AND (? IS NULL OR EXISTS(SELECT 1 FROM media WHERE site_id=? AND id=? AND archived_at IS NULL AND mime_type IN ${mimeList}))
    AND ${fence.sql}`).bind(body.name.trim(),logo,old+1,siteId,old,logo,siteId,logo,...fence.args).run();
  if(!await stillOwn())return error('CREATOR_ACCESS_DENIED',403);
  if(result.meta.changes!==1)return error('ADMIN_BRAND_CONFLICT',409);
  return ok(await readCreatorAdminBrand(env,siteId,fallback,fence));
 }
 const brand=await readCreatorAdminBrand(env,siteId,fallback,fence);
 const assets=await env.DB.prepare(`SELECT id,original_name AS name FROM media WHERE site_id=? AND archived_at IS NULL
  AND mime_type IN ${mimeList} AND ${fence.sql} ORDER BY id=? DESC,created_at DESC,id LIMIT 200`)
  .bind(siteId,...fence.args,brand.logoId).all<{id:string;name:string}>();
 if(!await stillOwn())return error('CREATOR_ACCESS_DENIED',403);
 const options=assets.results.filter(x=>imageId.test(x.id)).map(x=>`<option value="${x.id}"${x.id===brand.logoId?' selected':''}>${brandEscape(x.name.slice(0,140))}</option>`).join('');
 return new Response(`<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
 <meta name="robots" content="noindex,nofollow"><title>Admin arculat · Creator Studio</title>
 <link rel="stylesheet" href="/admin-shell.css?v=20261215-creator-brand-v1">
 <style>.creator-brand-panel{max-width:680px;padding:20px;background:var(--admin-surface);border:1px solid var(--admin-border)}.creator-brand-panel label{display:grid;gap:6px;margin:12px 0}.creator-brand-panel :is(input,select){width:100%;padding:8px;min-width:0}.creator-brand-panel img{display:block;width:64px;height:64px;object-fit:contain;margin:12px 0}.creator-brand-panel [hidden]{display:none}.creator-brand-panel button{cursor:pointer;padding:7px 16px}.creator-brand-panel p{overflow-wrap:anywhere}</style></head>
 <body><main data-creator-scope="${scope}" data-site-role="admin"><h1>Admin arculat</h1>
 <p><a href="${scope}/design">Webhely közös stílusainak szerkesztése</a></p>
 <p>A név és a logó csak ennek a webhelynek az adminfelületén jelenik meg. A webcím, a fióknév és a nyilvános oldal nem változik.</p>
 <form id="creator-brand-form" class="panel creator-brand-panel" data-brand-revision="${brand.revision}" action="${scope}/brand" method="post">
 <label>Megjelenő stúdiónév<input name="name" maxlength="64" required value="${brandEscape(brand.name)}"></label>
 <label>Logó a saját Médiatárból<select name="logoId"><option value="">Alapértelmezett jel</option>${options}</select></label>
 <img data-brand-preview alt="Logó előnézete"${brand.logoId?` src="${scope}/media?id=${brand.logoId}"`:' hidden'}>
 <p>PNG, JPG vagy WebP. Ha nincs még logód a listában, tölts fel egy képet a <a href="${scope}/library#mediaUploadPanel">Médiatárban</a>.</p>
 <button type="submit">Arculat mentése</button><p role="status" aria-live="polite"></p>
 </form></main><script src="/admin-shell.js?v=20261215-creator-recent-routes-v1" defer></script>
 <script src="/assets/creator-admin-brand.js?v=1" defer></script></body></html>`,{headers:{
  'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer',
  'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'self'"
 }});
}
