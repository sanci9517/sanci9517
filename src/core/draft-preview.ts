import {error} from './response';

// A binding identifies one exact saved snapshot, not an access token. The
// existing session/site grant remains mandatory before every draft read.
export const DRAFT_BINDING_PATTERN=/^[a-f0-9]{64}$/;
export const DRAFT_PAGE_ID_PATTERN=/^[^\u0000-\u001f\u007f]{1,180}$/u;
export const DRAFT_SLUG_PATTERN=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export function isDraftPreviewRequested(url:URL):boolean{return url.searchParams.getAll('preview').includes('1')}
export function withDraftPreviewHeaders(response:Response):Response{
 const headers=new Headers(response.headers);
 headers.set('Cache-Control','private, no-store, max-age=0');
 const vary=(headers.get('Vary')||'').split(',').map(value=>value.trim()).filter(Boolean);
 if(!vary.includes('*')&&!vary.some(value=>value.toLowerCase()==='cookie'))vary.push('Cookie');
 headers.set('Vary',vary.join(', '));
 headers.set('X-Robots-Tag','noindex, nofollow');
 headers.set('Referrer-Policy','no-referrer');
 // This is a private same-origin preview iframe, not a public embeddable
 // share link. Preserve existing stronger CSP policies as separate policies.
 const csp=headers.get('Content-Security-Policy');
 if(!csp?.split(',').some(policy=>policy.trim()==="frame-ancestors 'self'"))headers.set('Content-Security-Policy',csp?csp+", frame-ancestors 'self'":"frame-ancestors 'self'");
 if(headers.get('X-Frame-Options')?.toUpperCase()!=='DENY')headers.set('X-Frame-Options','SAMEORIGIN');
 headers.set('Cross-Origin-Resource-Policy','same-origin');
 headers.set('X-Content-Type-Options','nosniff');
 // Dynamic private snapshots must not inherit the static asset validator.
 for(const field of ['ETag','Last-Modified','Age','Expires'])headers.delete(field);
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
export type DraftPreviewRequest={slug:string;pageId:string|null;binding:string|null;revision:number|null;shellDraft:boolean;shellBinding:string|null};
export function parseDraftPreviewRequest(url:URL):DraftPreviewRequest|null{
 const params=url.searchParams;
 const allowed=['preview','slug','pageId','binding','revision','shellDraft','shellBinding'];
 if([...params.keys()].some(key=>!allowed.includes(key))||allowed.some(key=>params.getAll(key).length>1)||params.get('preview')!=='1')return null;
 const slug=params.get('slug')||'',pageId=params.get('pageId'),binding=params.get('binding'),rawRevision=params.get('revision');
 if(!slug||slug.length>180||!DRAFT_SLUG_PATTERN.test(slug)||pageId!==null&&!DRAFT_PAGE_ID_PATTERN.test(pageId)||binding!==null&&!DRAFT_BINDING_PATTERN.test(binding))return null;
 const shellDraft=params.get('shellDraft'),shellBinding=params.get('shellBinding');
 if(shellDraft!==null&&shellDraft!=='1'||shellBinding!==null&&(shellDraft!=='1'||!DRAFT_BINDING_PATTERN.test(shellBinding)))return null;
 const revision=rawRevision===null?null:Number(rawRevision);
 if(rawRevision!==null&&(!/^(?:0|[1-9]\d{0,15})$/.test(rawRevision)||revision===null||!Number.isSafeInteger(revision)||revision<0))return null;
 return {slug,pageId,binding,revision,shellDraft:shellDraft==='1',shellBinding};
}
export async function savedDraftBinding(siteId:string,row:{id:string;slug:string;title:string;description:string;content_json:string}):Promise<string>{
 const bytes=new TextEncoder().encode(JSON.stringify([1,siteId,row.id,row.slug,row.title,row.description,row.content_json]));
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
}
export const invalidDraftPreview=()=>error('INVALID_PREVIEW_REQUEST',400,'Az előnézethez egy konkrét mentett oldalt válassz.');
export const staleDraftPreview=()=>error('PREVIEW_REVISION_CHANGED',409,'A mentett piszkozat megváltozott. Nyisd meg az előnézetet újra a szerkesztőből.');

// Error pages never boot the draft renderer or fall back to published data.
// This also gives an actual HTTP status when the iframe snapshot is stale.
const previewFailures:Record<number,string>={
 400:'Az előnézet hivatkozása érvénytelen.',
 401:'A munkamenet lejárt, vagy bejelentkezés szükséges.',
 403:'Ehhez az előnézethez nincs jogosultságod.',
 404:'A mentett piszkozat nem található, vagy az oldal címét megváltoztatták.',
 405:'Az előnézet csak olvasásra használható.',
 409:'A mentett piszkozat megváltozott, vagy már nem jeleníthető meg. Nyisd meg újra a szerkesztőből.',
 503:'Az előnézet átmenetileg nem tölthető be.'
};
export function draftPreviewErrorHtml(status:number):Response{
 const message=previewFailures[status]||previewFailures[503];
 const html='<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Előnézet nem érhető el</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:40rem;margin:5vh auto;padding:24px;color:#172033;background:#f8fafc}a{display:inline-block;padding:10px 0;color:#163d93}</style></head><body><main><h1>Előnézet nem érhető el</h1><p role="status">'+message+'</p><a href="/admin/editor">Vissza a szerkesztőbe</a></main></body></html>';
 return withDraftPreviewHeaders(new Response(html,{status,headers:{'Content-Type':'text/html; charset=utf-8'}}));
}
