import {publicGiveawayRoute} from "../public/giveaway";
import {publicQuizRoute} from "../public/quiz";
import {publicPollRoute} from "../public/poll";
import {publicMediaQueueRoute} from "../public/media-queue";
import {publicMediaNowPlayingRoute} from "../public/media-now-playing";
import {publicChatbotCommands} from "../public/chatbot-commands";
import {publicPointDropRoute} from "../public/point-drop";
import {viewerAuthRoute} from "../public/viewer-auth";
import {rewardWebPublicRoute} from "../public/reward-web";
import {creatorSchedulePublication} from './creator-schedule-publication';
import {publicScheduleRoute} from "../public/schedule";
import {publicYoutubeFeed} from "../public/youtube-feed";
import {creatorFormScope,publicFormRoute} from "../public/forms";
import {publicFormUploadRoute} from "../public/form-uploads";
import {creatorLiveRoute} from "../public/creator-live";
import {adminPresentationRoute} from '../admin/presentation';
import {loadPresentation} from '../../core/site-presentation';
import {draftPreviewErrorHtml,withDraftPreviewHeaders} from '../../core/draft-preview';
import {accountSecurity} from './account-security';
import {creatorDocument,creatorEditorHtml,creatorPrivatePreview,parseCreatorPreview} from './creator-editor';
import type {PageRow} from '../public/pages';
import type {Env} from '../../types/env';
import {DEFAULT_SITE_ID} from '../../core/site-context';
import {error,ok} from '../../core/response';
import {readAuthJson,sameOriginAuthMutation} from '../../core/auth/auth-route-context';
import {generateSalt,bytesToBase64,hashPassword,verifyPassword} from '../../core/auth/password';
import {generateTenantSessionToken,hashTenantSessionToken,SESSION_TTL_SECONDS,clearSessionCookie,SESSION_COOKIE} from '../../core/auth/session';
import {validateDraftStructure} from '../../core/editor-validation';
import {createPage,createDocument,createNode} from '../../../public/editor-v2/core/schema.js';
import {executeEditorAction} from '../admin/editor';
import {pageEpochSelect,parsePageEpoch,listEpochSelect,listEpochKey,newPageEpoch} from '../../core/page-lifecycle-epoch';
import {starterHeading} from './creator-starter';
import {SANCI_BRAND_ROUTES} from '../../../public/editor-v2/core/sanci-brand-routes.js';
import {getAuthenticatedUser} from '../../core/auth/require-auth';
import {authLoginRoute} from './login';
import {creatorPage} from './creator-page';
import {adminMediaRoute,publishedMediaRoute} from '../admin/media';
import {adminUiPreferencesRoute} from '../admin/ui-preferences';
import {adminPagesRoute} from '../admin/pages';
import {adminNavigationRoute} from '../admin/navigation';
import {adminEditorTemplatesRoute} from '../admin/editor-templates';
import {adminEditorComponentsRoute} from '../admin/editor-components';
import {adminFormsRoute} from '../admin/forms';
import {adminScheduleRoute} from '../admin/schedule';
import {adminScheduleMediaRoute} from '../admin/schedule-media';
import {editorPreferencesRoute} from '../admin/editor-preferences';
import {brandEscape,creatorAdminBrandRoute,readCreatorAdminBrand} from './creator-admin-brand';
import {getSocialIntegrationsOverview} from '../../core/social-integrations';
import {getOwnedTwitchConnection,assertTwitchConnectionOwnership} from '../../core/twitch-site-ownership';
import {getTwitchConnection} from '../../core/twitch-oauth';
import {creatorPageCapacityFence,readCreatorPageLimit,creatorPageLimitMessage} from '../../core/creator-page-capacity';


const reserved=new Set('admin api public auth assets media creator login logout register settings dashboard editor editor-v2 pages home index p www root support system integrations twitch youtube discord chatbot schedule forms preview community shop blog contact about privacy terms help status sitemap robots sanci9517 chatbot-overlay visual-page connect'.split(' '));
for(const route of SANCI_BRAND_ROUTES)reserved.add(route.path.split('/')[1]);
export function handle(value:unknown){
 if(typeof value!=='string')return '';
 const slug=value.trim().toLowerCase();
 return !slug.startsWith('admin')&&slug.length>=3&&slug.length<=32&&/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(slug)&&!reserved.has(slug)?slug:'';
}
const unavailable=()=>error('UNAVAILABLE',404);
const denied=()=>error('ACCESS_DENIED',403);
const uuid=()=>crypto.randomUUID();


async function challenge(secret:string,token:unknown,host:string){
 if(typeof token!=='string'||!token||token.length>2048)return false;
 const response=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
  body:new URLSearchParams({secret,response:token})
 });
 if(!response.ok)return false;
 const result=await response.json<{success:boolean;hostname:string;action:string}>();
 return result.success===true&&result.hostname===host&&result.action==='creator';
}

function pageDraft(site:string,id:string,slug:string,label:string,name:string){
 const page=createPage({id,name:label,slug});
 const title=createNode('heading',{name:'Webhely neve',parentId:page.rootId,props:{text:name,level:1},metadata:{contentVersion:1}});
 page.nodes[title.id]=title;
 page.nodes[page.rootId].children.push(title.id);
 page.revision=1;
 const draft=createDocument(page,{modern:true});
 draft.siteId=site;draft.revision=1;
 if(validateDraftStructure(draft,id))throw Error('INVALID_STARTER');
 return draft;
}

async function addPage(request:Request,db:D1Database,site:string,uid:string,fence:{sql:string;args:string[]}){
 const body=await readAuthJson(request,2048);
 if(!body||Object.keys(body).some(k=>!['slug','title'].includes(k)))return denied();
 const slug=typeof body.slug==='string'?body.slug.trim().toLowerCase():'';
 const title=typeof body.title==='string'?body.title.trim():'';
 if(!title||title.length>80||/[<>\x00-\x1f]/.test(title)||slug==='kezdolap'||slug.length>48||
    !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(slug))return error('INVALID_PAGE',400);
 const id=uuid(),json=JSON.stringify(pageDraft(site,id,slug,title,title)),capacity=creatorPageCapacityFence(site,uid);
 // The limit, reservation and session check share the insert's transaction.
 const [created]=await db.batch([
  db.prepare(`INSERT INTO pages(id,site_id,slug,title,content_json,is_published,sort_order)
    SELECT ?,?,?,?,?,0,(SELECT coalesce(max(sort_order),0)+1 FROM pages WHERE site_id=?)
    WHERE ${fence.sql} AND ${capacity.sql}
    AND NOT EXISTS(SELECT 1 FROM pages WHERE site_id=? AND (slug=? OR published_slug=?))
    AND NOT EXISTS(SELECT 1 FROM page_slug_redirects WHERE site_id=? AND from_slug=?)`)
    .bind(id,site,slug,title,json,site,...fence.args,...capacity.args,site,slug,slug,site,slug),
  db.prepare(`INSERT INTO editor_revisions(id,page_id,version,document_json,created_by,note)
    SELECT ?,id,1,content_json,?,'Új oldal' FROM pages WHERE id=? AND site_id=?`).bind(uuid(),uid,id,site),
  db.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json)
    SELECT ?,?,'creator.page.create','page',id,? FROM pages WHERE id=? AND site_id=?`)
    .bind(uuid(),uid,JSON.stringify({siteId:site}),id,site),
  db.prepare(`INSERT INTO site_settings(key,value_json,updated_at) SELECT ?,?,CURRENT_TIMESTAMP WHERE EXISTS(SELECT 1 FROM pages WHERE id=? AND site_id=?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP`).bind(listEpochKey(site),JSON.stringify(newPageEpoch()),id,site)
 ]);
 if(!created.meta.changes){
  const valid=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();
  if(!valid)return denied();
  const count=await db.prepare('SELECT COUNT(*) AS count FROM pages WHERE site_id=?').bind(site).first<{count:number}>();
  const stillValid=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();
  if(!stillValid)return denied();
  const limit=await readCreatorPageLimit(db,site,uid);
  if(Number(count?.count??0)>=limit)return error('PAGE_LIMIT_REACHED',409,creatorPageLimitMessage(limit));
  return error('PAGE_TAKEN_OR_FULL',409,'Ez az oldal-URL már foglalt. Válassz másik URL-részt.');
 }
 return ok({id,slug});
}

// An address is a login identifier, never proof of mailbox ownership.
function emailAddress(value:unknown){
 if(typeof value!=='string')return '';
 const email=value.trim().toLowerCase();
 const [local,domain,...extra]=email.split('@');
 if(extra.length||!domain||email.length>254||!local||local.length>64||local.startsWith('.')||
    local.endsWith('.')||local.includes('..')||!/^[a-z0-9.!#$%&'*+/=?^_{}|~-]+$/.test(local)||
    !/^[a-z]{2,63}$/.test(domain.split('.').at(-1)!)||!domain.includes('.')||domain.endsWith('.invalid')||
    domain.split('.').some(part=>!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part)))return '';
 if((domain==='gmail.com'||domain==='googlemail.com')&&!local.split('+')[0].replaceAll('.',''))return '';
 return email;
}

// Compare aliases only for consumer Gmail. Retain the submitted address
// for login and never fold dots or plus tags on unrelated domains.
function gmailMailbox(email:string){
 const [local,domain]=email.split('@');
 return domain==='gmail.com'||domain==='googlemail.com'?local.split('+')[0].replaceAll('.',''):'';
}
const storedLocal="substr(lower(trim(email)),1,instr(trim(email),'@')-1)";
const mailboxTaken=`SELECT 1 FROM users WHERE lower(trim(email))=? OR
 (?<>'' AND substr(lower(trim(email)),instr(trim(email),'@')+1) IN ('gmail.com','googlemail.com')
 AND replace(substr(${storedLocal},1,instr(${storedLocal}||'+','+')-1),'.','')=?)`;

async function provision(db:D1Database,request:Request,slug:string,email:string,name:string,password:string,limit:number){
 const mailbox=gmailMailbox(email);
 const site='creator_'+uuid(),user=uuid(),id=uuid(),salt=generateSalt();
 const draft=pageDraft(site,id,'kezdolap','Kezdőlap',name);
 const json=JSON.stringify(draft),hash=await hashPassword(password,salt);
 // Unique sites.slug serializes competing claims. No inserts after a lost
 // claim. A failed statement rolls back the entire D1 batch.
 const session=generateTenantSessionToken(),digest=await hashTenantSessionToken(session,site,request);
 if(!digest)return denied();
 const result=await db.batch([
  db.prepare(`INSERT INTO sites(id,slug,name,status)
    SELECT ?,?,?,'active' WHERE (SELECT count(*) FROM sites WHERE id GLOB 'creator_*')<?
      AND NOT EXISTS(${mailboxTaken})
      AND NOT EXISTS(SELECT 1 FROM sites WHERE lower(slug)=?) ON CONFLICT(slug) DO NOTHING`).bind(site,slug,name,limit,email,mailbox,mailbox,slug),
  db.prepare(`INSERT INTO users(id,email,display_name,role,is_active,password_hash,password_salt)
    SELECT ?,?,?,'viewer',1,?,? FROM sites WHERE id=?`).bind(user,email,name,hash,bytesToBase64(salt),site),
  db.prepare(`INSERT INTO site_memberships(site_id,user_id,role,status)
    SELECT id,?,'admin','active' FROM sites WHERE id=?`).bind(user,site),
  db.prepare(`INSERT INTO site_scoped_settings(site_id,key,value_json)
    SELECT id,'site',? FROM sites WHERE id=?`).bind(JSON.stringify({siteName:name,tagline:''}),site),
  db.prepare(`INSERT INTO pages(id,site_id,slug,title,content_json,is_published,sort_order)
    SELECT ?,id,'kezdolap','Kezdőlap',?,0,0 FROM sites WHERE id=?`).bind(id,json,site),
  db.prepare(`INSERT INTO editor_revisions(id,page_id,version,document_json,created_by,note)
    SELECT ?,id,1,content_json,?,'Kezdő piszkozat' FROM pages WHERE id=? AND site_id=?`).bind(uuid(),user,id,site),
  db.prepare(`INSERT INTO sessions(id,user_id,token_hash,expires_at)
    SELECT ?,user_id,?,? FROM site_memberships WHERE site_id=? AND user_id=? AND status='active'`)
    .bind(uuid(),digest,new Date(Date.now()+SESSION_TTL_SECONDS*1000).toISOString(),site,user),
  db.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json)
    SELECT ?,?,'creator.register','site',id,'{}' FROM sites WHERE id=?`).bind(uuid(),user,site)
 ]);
 if(!result[0].meta.changes){
  const count=await db.prepare("SELECT count(*) n FROM sites WHERE id GLOB 'creator_*'").first<{n:number}>();
  if(!count||count.n>=limit)return error('SIGNUP_FULL',409);
  if(!await db.prepare('SELECT 1 FROM sites WHERE lower(slug)=?').bind(slug).first())return error('ACCOUNT_CONFLICT',409);
  const base=slug.slice(0,23).replace(/-$/,'');
  for(let i=0;i<3;i++){
   const alternative=base+'-'+uuid().slice(0,8);
   if(!await db.prepare('SELECT id FROM sites WHERE lower(slug)=?').bind(alternative).first())
    return Response.json({alternative},{status:409,headers:{'Cache-Control':'no-store'}});
  }
  return error('NAME_TAKEN',409);
 }
 if(result.some(r=>r.meta.changes!==1))throw Error('INCOMPLETE');
 return signedIn(slug,session,request);
}

const owner=`FROM sites s JOIN site_memberships m ON m.site_id=s.id JOIN users u ON u.id=m.user_id
 WHERE s.id GLOB 'creator_*' AND s.slug=? AND s.status='active' AND m.role='admin'
 AND m.status='active' AND u.is_active=1
 AND EXISTS(SELECT 1 FROM audit_log a WHERE a.entity_id=s.id AND a.user_id=u.id AND a.action='creator.register')`;

// Resolve an identifier server-side. The primary site's session is still
// issued exclusively by its existing password and membership checks.
async function primaryLogin(env:Env,request:Request,identifier:string,password:string){
 const alias=identifier==='sanci9517';
 if(!alias&&!identifier.includes('@'))return denied();
 const candidates=await env.DB.prepare(`SELECT u.id,u.email FROM users u
  JOIN site_memberships m ON m.user_id=u.id WHERE m.site_id=? AND m.status='active'
  AND u.is_active=1 AND (?=1 OR lower(u.email)=?)`)
  .bind(DEFAULT_SITE_ID,alias?1:0,identifier).all<{id:string;email:string}>();
 let account=alias?undefined:candidates.results.length===1?candidates.results[0]:undefined;
 if(alias&&env.PLATFORM_OWNER_BINDING&&new URL(request.url).origin===env.PLATFORM_OWNER_ORIGIN){
  for(const candidate of candidates.results){
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('platform-owner/v1:'+candidate.id));
   if(bytesToBase64(new Uint8Array(digest))===env.PLATFORM_OWNER_BINDING){account=candidate;break}
  }
 }
 if(!account)return denied();
 const headers=new Headers(request.headers);
 headers.delete('Content-Length');
 const command=new Request(new URL('/api/auth/login',request.url),{method:'POST',headers,
  body:JSON.stringify({email:account.email,password})});
 const result=await authLoginRoute(command,env,DEFAULT_SITE_ID,account.id);
 if(!result.ok)return result.status>=500?unavailableLogin():denied();
 const cookie=result.headers.get('Set-Cookie');
 if(!cookie)return unavailableLogin();
 const response=ok({admin:true});
 response.headers.set('Set-Cookie',cookie);
 if(request.headers.get('Cookie')?.includes('__Host-creator='))response.headers.append('Set-Cookie',expiredCreatorCookie);
 return response;
}
const unavailableLogin=()=>error('LOGIN_UNAVAILABLE',503);
const expiredCreatorCookie='__Host-creator=; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=0';

async function login(env:Env,request:Request,identifier:string,password:string){
 const db=env.DB;
 const byEmail=identifier.includes('@');
 if(identifier==='sanci9517')return primaryLogin(env,request,identifier,password);
 const query=byEmail?owner.replace('s.slug=?','lower(u.email)=?'):owner;
 const rows=await db.prepare('SELECT s.slug,s.id site,u.id uid,u.password_hash hash,u.password_salt salt '+query+' LIMIT 2')
  .bind(identifier).all<{slug:string;site:string;uid:string;hash:string;salt:string}>();
 if(!rows.results.length)return primaryLogin(env,request,identifier,password);
 if(rows.results.length!==1)return denied();
 const row=rows.results[0],slug=row.slug;
 if(!await verifyPassword(password,Uint8Array.from(atob(row.salt),c=>c.charCodeAt(0)),row.hash))return denied();
 const token=generateTenantSessionToken(),digest=await hashTenantSessionToken(token,row.site,request);
 if(!digest)return denied();
 const write=await db.prepare(`INSERT INTO sessions(id,user_id,token_hash,expires_at)
  SELECT ?,u.id,?,? ${owner} AND s.id=? AND u.id=? AND u.password_hash=? AND u.password_salt=? AND (?=0 OR lower(u.email)=?)`)
 .bind(uuid(),digest,new Date(Date.now()+SESSION_TTL_SECONDS*1000).toISOString(),slug,row.site,row.uid,row.hash,row.salt,byEmail?1:0,identifier).run();
 if(write.meta.changes!==1)return denied();
 return signedIn(slug,token,request);
}

function signedIn(slug:string,token:string,request:Request){
 const response=ok({slug});
 response.headers.set('Set-Cookie','__Host-creator='+slug+':'+token+'; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age='+SESSION_TTL_SECONDS);
 if(request.headers.get('Cookie')?.includes(SESSION_COOKIE+'='))response.headers.append('Set-Cookie',clearSessionCookie());
 return response;
}

function creatorCookie(request:Request){
 const cookies=(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith('__Host-creator='));
 if(cookies.length!==1)return null;
 const value=cookies[0].slice('__Host-creator='.length);
 const split=value.indexOf(':');
 return {slug:split<0?'':value.slice(0,split),token:value.slice(split+1)};
}

// A routing hint never grants access. Recheck the exact site-bound session
// and membership before redirecting an otherwise unauthenticated Admin visit.
export async function creatorReturn(request:Request,env:Env,hostSite:string){
 const slug=creatorCookie(request)?.slug;
 if(!slug||handle(slug)!==slug||!creatorEntryReady(new URL(request.url),env,hostSite))return null;
 const result=await dashboard(request,env,slug,'/session');
 if(!result.ok)return null;
 return new Response(null,{status:302,headers:{Location:'/creator/'+slug,'Cache-Control':'private, no-store'}});
}

async function dashboard(request:Request,env:Env,slug:string,action:string){
 const db=env.DB;
 const cookie=creatorCookie(request);
 if(!cookie||cookie.slug&&cookie.slug!==slug)return denied();
 const site=await db.prepare("SELECT id FROM sites WHERE slug=? AND id GLOB 'creator_*'").bind(slug).first<{id:string}>();
 if(!site)return denied();
 const digest=await hashTenantSessionToken(cookie.token,site.id,request);
 if(!digest)return denied();
 if(action==='/security')return accountSecurity(request,env,{site:site.id,digest,slug});
 if(action==='/logout'){
  await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(digest).run();
  const response=ok({loggedOut:true});
  response.headers.set('Set-Cookie',expiredCreatorCookie);
  return response;
 }
 const where=`${owner} AND s.id=? AND EXISTS(SELECT 1 FROM sessions WHERE user_id=u.id AND token_hash=? AND julianday(expires_at)>julianday('now'))`;
 const args=[slug,site.id,digest];
 const data=await db.prepare(`SELECT s.name,u.id uid,u.email,
  (SELECT count(*) FROM pages WHERE site_id=s.id AND archived_at IS NULL AND is_published=0) drafts,
  (SELECT count(*) FROM media WHERE site_id=s.id) files ${where}`)
  .bind(...args).first<{name:string;drafts:number;files:number;uid:string;email:string}>();
 if(!data)return denied();
 const fence={sql:`EXISTS(SELECT 1 ${where} AND u.id=?)`,args:[...args,data.uid]};
 const capacity=creatorPageCapacityFence(site.id,data.uid);
 const origin=new URL(request.url).origin;
 const scope='/creator/'+slug;
 if(action==='/design'||action==='/presentation'){
  const authorize=async()=>Boolean(await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first());
  if(action==='/presentation'){
   const response=await adminPresentationRoute(request,env,site.id,{userId:data.uid,fence,authorize});
   if(!await authorize()){await response.body?.cancel();return denied();}
   return withDraftPreviewHeaders(response);
  }
  const asset=await env.ASSETS.fetch(origin+'/admin-design.html');
  if(!asset.ok)return error('CREATOR_DESIGN_UNAVAILABLE',503);
  const html=(await asset.text())
   .replace('<main id="main">',`<main id="main" data-creator-scope="${scope}" data-site-role="admin">`)
   .replace('href="/admin"',`href="${scope}"`)
   .replace('</section>',`<p><a href="${scope}/brand">Admin név és logó beállítása</a></p></section>`);
  if(!await authorize())return denied();
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store',
   'X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
 }
 if(action==='/editor-presentation'){
  const presentation=await loadPresentation(env,site.id);
  const valid=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();
  if(!valid)return denied();
  return withDraftPreviewHeaders(ok({siteId:site.id,tokens:presentation.draft.tokens}));
 }
 if(action==='/brand')return creatorAdminBrandRoute(request,env,site.id,scope,data.name,fence);
 const brand=!action||action==='/session'||action==='/home-settings'?await readCreatorAdminBrand(env,site.id,data.name,fence):null;
 const safeName=brandEscape(brand?.name??data.name);

 if(action==='/home-settings'){
  if(request.method!=='GET'||new URL(request.url).search)return error('METHOD_NOT_ALLOWED',405);
  const row=await db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id=? AND key='site' LIMIT 1").bind(site.id).first<{value_json:string}>();
  if(!row)return ok({siteName:brand?.name??data.name,tagline:''});
  try{const value=JSON.parse(row.value_json) as {siteName?:unknown;tagline?:unknown};return ok({siteName:brand?.name??data.name,tagline:typeof value.tagline==='string'?value.tagline:''});}
  catch{return error('SITE_SETTINGS_UNAVAILABLE',503);}
 }
 if(action==='/integrations'){
  if(request.method!=='GET'||new URL(request.url).search)return error('METHOD_NOT_ALLOWED',405);
  try{
   const social=await getSocialIntegrationsOverview(env,site.id);
   let twitch:{id:string;broadcasterId:string;broadcasterLogin:string;scopesJson:string;accessTokenExpiresAt:string;status:string;lastValidatedAt:string|null}|null=null;
   let twitchStatusUnavailable=false;
   try{
    const owned=await getOwnedTwitchConnection(env,site.id,data.uid);
    const candidate=owned&&await assertTwitchConnectionOwnership(env,site.id,data.uid,owned.id)
     ?await getTwitchConnection(env,data.uid,site.id):null;
    twitch=candidate?.id===owned?.id&&candidate?.broadcasterId===owned?.broadcasterId?candidate:null;
   }catch{twitchStatusUnavailable=true;}
   const valid=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();
   if(!valid)return denied();
   return ok({schemaReady:social.schemaReady,providers:[
    {provider:'twitch',configured:Boolean(env.TWITCH_CLIENT_ID&&env.TWITCH_CLIENT_SECRET&&env.TWITCH_TOKEN_ENCRYPTION_KEY),statusUnavailable:twitchStatusUnavailable,connection:twitch?{
     id:twitch.id,provider:'twitch',connected:twitch.status==='connected',status:twitch.status,
     account:{id:twitch.broadcasterId,name:twitch.broadcasterLogin,avatarUrl:null},
     scopes:(()=>{try{const scopes=JSON.parse(twitch.scopesJson);return Array.isArray(scopes)?scopes.filter((scope):scope is string=>typeof scope==='string'):[]}catch{return []}})(),
     accessTokenExpiresAt:twitch.accessTokenExpiresAt,lastValidatedAt:twitch.lastValidatedAt
    }:null},...social.providers]});
  }catch{return error('INTEGRATIONS_STATUS_UNAVAILABLE',503);}
 }
 if(action==='/schedule-publication')return creatorSchedulePublication(request,env,site.id,data.uid,fence);
 if(action==='/editor-schedule'){
  const params=new URL(request.url).searchParams;
  const keys=[...params.keys()];
  if(keys.some(key=>!['mode','limit','statuses','platforms','order','weekStart'].includes(key))||new Set(keys).size!==keys.length)return error('INVALID_SCHEDULE_QUERY',400);
  const response=await publicScheduleRoute(request,env,site.id,{workspacePreview:true});
  if(!await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first()){await response.body?.cancel();return denied();}
  return withDraftPreviewHeaders(response);
 }
 if(action==='/home-schedule'){
  if(request.method!=='GET'||new URL(request.url).search)return error('METHOD_NOT_ALLOWED',405);
  const rows=await db.prepare("SELECT id,title,platform,starts_at AS startsAt,ends_at AS endsAt,status FROM schedule_items WHERE site_id=? ORDER BY starts_at ASC LIMIT 500").bind(site.id).all();
  const revoked=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();
  return revoked?ok(rows.results):denied();
 }

 if(action==='/session')return ok({authenticated:true,user:{id:data.uid,role:'admin',displayName:data.name},branding:brand});
 if(action==='/editor-preferences')return editorPreferencesRoute(request,env,site.id,{
  user:{id:data.uid,role:'admin'},fence,denial:async()=>{
   const valid=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();
   return valid?null:denied();
  }
 });
 if(action==='/ui-preferences')return adminUiPreferencesRoute(request,env,site.id,{
  user:{id:data.uid,role:'admin'},fence,denial:async()=>{
   const valid=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();
   return valid?null:denied();
  }
 });
 if(action==='/navigation'){
  const own=async()=>{const valid=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();return valid?null:denied();};
  let command=request;
  if(request.method!=='GET'){
   const body=await readAuthJson(request,180000);
   if(!body||Object.keys(body).some(k=>!['expectedOwnerId','expectedSiteId','expectedRevision',...(request.method==='PUT'?['tree']:['action'])].includes(k)))return error('INVALID_NAVIGATION',400);
   if(body.expectedOwnerId!==data.uid||body.expectedSiteId!==site.id)return error('NAVIGATION_CONTEXT_CHANGED',409);
   command=new Request(request.url,{method:request.method,headers:request.headers,body:JSON.stringify(body)});
  }
  const response=await adminNavigationRoute(command,env,site.id,{user:{id:data.uid},fence,denial:own});
  const revoked=await own();if(revoked){await response.body?.cancel();return revoked;}
  response.headers.set('Cache-Control','private, no-store');return response;
 }
 if(action==='/media') {
  const access={...fence,denial:async()=>{
   const valid=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();
   return valid?null:denied();
  }};
  const result=await adminMediaRoute(request,env,site.id,{user:{id:data.uid},fence:access});
  const deniedNow=await access.denial();
  if(deniedNow){await result.body?.cancel();return deniedNow;}
  if(result.headers.get('Content-Type')?.includes('application/json')&&result.ok){
   const payload=await result.json() as {data?:{assets?:Array<{id:string;previewUrl:string}>;id?:string;previewUrl?:string}};
   const preview=(id:string)=>'/creator/'+slug+'/media?id='+encodeURIComponent(id);
   for(const asset of payload.data?.assets||[])asset.previewUrl=preview(asset.id);
   if(payload.data?.id&&payload.data.previewUrl)payload.data.previewUrl=preview(payload.data.id);
   return Response.json(payload,{status:result.status,headers:{'Cache-Control':'private, no-store'}});
  }
  return result;
 }
 if(action==='/pages'&&request.method==='POST')return addPage(request,db,site.id,data.uid,fence);
 if(action==='/editor-pages'){
  if(request.method!=='POST')return error('METHOD_NOT_ALLOWED',405);
  const body=await readAuthJson(request,190000);
  const allowed=['id','title','slug','description','isPublished','document','expectedListLifecycleToken','expectedOwnerUserId'];
  if(!body||Object.keys(body).some(k=>!allowed.includes(k)))return denied();
  if(body.isPublished!==false)return denied();
  if(body.expectedOwnerUserId!==undefined&&body.expectedOwnerUserId!==data.uid)return error('EDITOR_ACCOUNT_CHANGED',409);
  const writeFence={sql:fence.sql+` AND ${capacity.sql}`,args:[...fence.args,...capacity.args]};
  const command=new Request(request.url,{method:'POST',headers:request.headers,body:JSON.stringify({...body,expectedOwnerUserId:data.uid})});
  const result=await adminPagesRoute(command,env,site.id,{user:{id:data.uid},fence:writeFence,denial:async()=>{
   const valid=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();
   return valid?null:denied();
  }});
  const stillOwned=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();
  if(!stillOwned){await result.body?.cancel();return denied();}
  return result;
 }
 if(action==='/page-management'){
  const url=new URL(request.url);
  const own=async()=>{const valid=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();return valid?null:denied();};
  let command=request,writeFence=fence;
  if(request.method!=='GET'){
   const body=await readAuthJson(request,8192);
   if(!body||body.expectedOwnerUserId!==data.uid)return denied();
   const common=['expectedOwnerUserId','expectedVersion','expectedLifecycleToken','expectedListLifecycleToken'];
   if(request.method==='PATCH'){
    if(typeof body.id!=='string'||!body.id)return error('INVALID_PAGE_ID',400);
    if(body.action!==undefined){
     if(body.action==='setParent'){
      if(Object.keys(body).some(k=>![...common,'id','action','parentPageId','expectedParentPageId'].includes(k))||
         ![body.parentPageId,body.expectedParentPageId].every(v=>v===null||typeof v==='string'&&v.length>0&&v.length<=180))return error('INVALID_PAGE_PARENT',400);
      const target=await db.prepare('SELECT slug FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL AND '+fence.sql).bind(body.id,site.id,...fence.args).first<{slug:string}>();
      if(!target)return error('PAGE_NOT_FOUND',404);
      if(target.slug==='kezdolap'&&body.parentPageId!==null)return error('CREATOR_HOME_REQUIRED',409,'A kezdőlap nem rendelhető másik oldal alá.');
     }else if(!['archive','restore'].includes(String(body.action))||Object.keys(body).some(k=>![...common,'id','action'].includes(k)))return denied();
     if(body.action==='archive'){
      const target=await db.prepare('SELECT slug FROM pages WHERE id=? AND site_id=? AND '+fence.sql).bind(body.id,site.id,...fence.args).first<{slug:string}>();
      if(!target)return error('PAGE_NOT_FOUND',404);
      if(target.slug==='kezdolap')return error('CREATOR_HOME_REQUIRED',409,'A kezdőlapot nem lehet archiválni.');
     }
    }else{
     if(Object.keys(body).some(k=>![...common,'id','title','description','sortOrder','slug'].includes(k)))return denied();
     if(body.slug!==undefined){
      if(typeof body.slug!=='string'||body.slug==='kezdolap'||body.slug.length>48||!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(body.slug))return error('INVALID_PAGE_SLUG',400);
      const target=await db.prepare('SELECT slug FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL AND '+fence.sql).bind(body.id,site.id,...fence.args).first<{slug:string}>();
      if(!target)return error('PAGE_NOT_FOUND',404);
      if(target.slug==='kezdolap')return error('CREATOR_HOME_REQUIRED',409,'A kezdőlap webcíme rögzített.');
     }
    }
   }else if(request.method==='DELETE'){
    if(Object.keys(body).some(k=>![...common,'id'].includes(k))||typeof body.id!=='string'||!body.id)return denied();
   }else if(request.method==='POST'){
    if(Object.keys(body).some(k=>![...common,'sourcePageId','title','slug','description'].includes(k))||
       typeof body.sourcePageId!=='string'||!body.sourcePageId||typeof body.slug!=='string'||body.slug==='kezdolap'||
       body.slug.length>48||!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(body.slug))return error('INVALID_PAGE',400);
    writeFence={sql:fence.sql+` AND ${capacity.sql}`,args:[...fence.args,...capacity.args]};
   }else return denied();
   if(body.title!==undefined&&(typeof body.title!=='string'||!body.title.trim()||body.title.length>80||/[<>\x00-\x1f]/.test(body.title)))return error('INVALID_PAGE_TITLE',400);
   if(body.description!==undefined&&(typeof body.description!=='string'||body.description.length>500))return error('INVALID_PAGE_DESCRIPTION',400);
   if(body.sortOrder!==undefined&&(!Number.isSafeInteger(body.sortOrder)||Number(body.sortOrder)<0))return error('INVALID_PAGE_ORDER',400);
   command=new Request(request.url,{method:request.method,headers:request.headers,body:JSON.stringify(body)});
  }else{
   // Use the canonical list serializer, but expose metadata only.
   if(url.searchParams.has('publishedRouteUsages')){
    if(url.searchParams.size!==2||url.searchParams.get('publishedRouteUsages')!=='1'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(url.searchParams.get('slug')||''))return denied();
   }else url.searchParams.set('meta','1');
   command=new Request(url,{headers:request.headers});
  }
  const result=await adminPagesRoute(command,env,site.id,{user:{id:data.uid},fence:writeFence,denial:own});
  const revoked=await own();if(revoked){await result.body?.cancel();return revoked;}
  return result;
 }
 if(action==='/editor-templates'){
  const own=async()=>{const valid=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();return valid?null:denied();};
  const result=await adminEditorTemplatesRoute(request,env,site.id,{user:{id:data.uid},fence:{...fence,denial:own}});
  const revoked=await own();if(revoked){await result.body?.cancel();return revoked;}
  result.headers.set('Cache-Control','private, no-store');return result;
 }
 if(action==='/editor-components'){
  const own=async()=>{const valid=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();return valid?null:denied();};
  const result=await adminEditorComponentsRoute(request,env,site.id,{user:{id:data.uid},fence:{...fence,denial:own}});
  const revoked=await own();if(revoked){await result.body?.cancel();return revoked;}
  result.headers.set('Cache-Control','private, no-store');return result;
 }
 if(action==='/schedule'||action==='/schedule-data'||action==='/schedule-artwork'){
  const own=()=>db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();
  if(action!=='/schedule'){
   const context={user:{id:data.uid},fence};
   const result=await (action==='/schedule-data'?adminScheduleRoute:adminScheduleMediaRoute)(request,env,site.id,context);
   if(!await own()){await result.body?.cancel();return denied();}
   result.headers.set('Cache-Control','private, no-store');return result;
  }
  const asset=await env.ASSETS.fetch(origin+'/admin-schedule.html');
  if(!asset.ok)return error('CREATOR_SCHEDULE_UNAVAILABLE',503);
  const template=await asset.text();
  if(!template.includes('<main class="wrap">'))return error('CREATOR_SCHEDULE_UNAVAILABLE',503);
  const html=template.replace('<main class="wrap">',`<main class="wrap" data-creator-scope="${scope}" data-site-role="admin">`)
   .replace(/<title>[^<]*<\/title>/u,'<title>Adásrend · Youfreely</title>')
   .replace(/<header class="top">[^]*?<\/header>/u,`<header class="top"><div class="wrap top-inner"><a class="brand" href="${scope}">Youfreely</a></div></header>`)
   .replaceAll('href="/admin/media"',`href="${scope}/library"`)
   .replaceAll('href="/admin/schedule',`href="${scope}/schedule`)
   .replaceAll('href="/admin/editor"',`href="${scope}/editor"`)
   .replace('https://www.twitch.tv/sanci9517','https://www.twitch.tv/')
   .replace('Az adás borítója a publikus heti naptárkártyán jelenik meg. Ha más elrendezést szeretnél, a ', 'A borító a saját adminnaptáradban jelenik meg. Az oldalad szerkesztését a ')
   .replace(' az egész naptár oldalát alakíthatod.',' folytathatod.')
   .replace('Egy bejegyzés mentése nem indít adást.','A mentett adás privát. Az összes rögzített adás listájában külön közzéteheted az időpontot.')
   .replace('/assets/admin-schedule.js?v=20261212-calendar-view-v1&creator-layout=v1','/assets/admin-schedule.js?v=20261215-creator-schedule-publish-v3&creator-layout=v1')
   .replace(/\/admin-shell\.js\?v=(?:20261213-v3-nav-parity|20261215-creator-recent-routes-v1)/g,'/admin-shell.js?v=20261229-youfreely-brand-v1');
  if(!await own())return denied();
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store',
   'X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer',
   'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'self'"}});
 }
 if(action==='/library'){
  const asset=await env.ASSETS.fetch(origin+'/admin-media.html');
  if(!asset.ok)return error('CREATOR_LIBRARY_UNAVAILABLE',503);
  const template=await asset.text();
  if(!template.includes('<main>'))return error('CREATOR_LIBRARY_UNAVAILABLE',503);
  const html=template.replace('<main>',`<main data-creator-scope="${scope}" data-site-role="admin">`)
   .replace(/<title>[^<]*<\/title>/u,'<title>Médiatár · Youfreely</title>')
   .replace(/<header>[^]*?<\/header>/u,'')
   .replace(/<a class="media-workspace-tab" id="media-(?:retention|integrity)-tab"[^>]*>[^]*?<\/a>/gu,'')
   .replace(/<section class="panel retention-panel" id="mediaRetentionPanel"[^>]*>[^]*?(?=<p class="note">)/u,'')
   .replace('Kezdeti webhelykvóta: 5 GB.','Webhelykvóta: 100 MB.')
   .replace('/assets/admin-media.js?v=20261212-v3-organization','/assets/admin-media.js?v=20261215-creator-library-v1')
   .replace(/\/admin-shell\.js\?v=(?:20261213-v3-nav-parity|20261215-creator-recent-routes-v1)/g,'/admin-shell.js?v=20261229-youfreely-brand-v1');
  const valid=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();
  if(!valid)return denied();
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store',
   'X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer',
   'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'self'"}});
 }
 if(action==='/menu'||action==='/templates'){
  const asset=await env.ASSETS.fetch(origin+'/admin-pages.html');
  if(!asset.ok)return error('CREATOR_SITE_LIBRARY_UNAVAILABLE',503);
  const template=await asset.text(),title=action==='/menu'?'Menükezelő':'Sablonkönyvtár';
  if(!template.includes('<main id="main">'))return error('CREATOR_SITE_LIBRARY_UNAVAILABLE',503);
  const html=template.replace('<main id="main">',`<main id="main" data-creator-scope="${scope}" data-site-role="admin">`)
   .replace('href="/admin">Főoldal',`href="${scope}">Főoldal`)
   .replace('href="/admin/editor"',`href="${scope}/editor"`)
   .replace(/\/admin-shell\.js\?v=(?:20261213-v3-nav-parity|20261215-creator-recent-routes-v1)/g,'/admin-shell.js?v=20261229-youfreely-brand-v1')
   .replace('/assets/admin-site-library.js?v=8-footer-v1','/assets/admin-site-library.js?v=20261215-footer-v1')
   .replace(/<script defer src="\/(?:admin-pages-catalog|assets\/admin-link-report)\.js\?[^"]*"><\/script>/gu,'')
   .replace('<section class="site-library-bar" id="site-library-bar"','<section hidden class="site-library-bar" id="site-library-bar"')
   .replace('<section id="page-catalog-workspace"','<section hidden id="page-catalog-workspace"')
   .replace('<h1 id="pages-title">Oldalak</h1>',`<h1 id="pages-title">${title}</h1>`)
   .replace(/<title>Oldalak · (?:Creator Platform|Youfreely)<\/title>/,`<title>${title} · Youfreely</title>`);
  const valid=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();
  if(!valid)return denied();
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store',
   'X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer',
   'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'self'"}});
 }
 if(action==='/page-catalog'||action==='/releases'){
  const asset=await env.ASSETS.fetch(origin+'/admin-pages.html');
  if(!asset.ok)return error('CREATOR_CATALOG_UNAVAILABLE',503);
  const template=await asset.text(),releases=action==='/releases';
  if(!template.includes('<main id="main">'))return error('CREATOR_CATALOG_UNAVAILABLE',503);
  const html=template.replace('<main id="main">',`<main id="main" data-creator-scope="${scope}" data-site-role="admin">`)
   .replace('href="/admin">Főoldal',`href="${scope}">Főoldal`)
   .replace('href="/admin/editor"',`href="${scope}/editor"`)
   .replace(/\/admin-shell\.js\?v=(?:20261213-v3-nav-parity|20261215-creator-recent-routes-v1)/g,'/admin-shell.js?v=20261229-youfreely-brand-v1')
   .replace('/admin-pages-catalog.js?v=8-v3-review','/admin-pages-catalog.js?v=20261215-creator-pages-v1')
   .replace(/<script defer src="\/assets\/admin-(?:link-report|site-library)\.js\?[^"]*"><\/script>/gu,'')
   .replace(/<section class="site-library-bar" id="site-library-bar"[^>]*>[^]*?<\/section>/u,'')
   .replace(/<details class="v3-page-link-report">[^]*?<\/details>/u,'')
   .replace('data-v3-workspace="pages"',`data-v3-workspace="${releases?'releases':'pages'}"`)
   .replace('<h1 id="pages-title">Oldalak</h1>',`<h1 id="pages-title">${releases?'Előnézet és kiadások':'Oldalak'}</h1>`)
   .replace(/<title>Oldalak · (?:Creator Platform|Youfreely)<\/title>/,`<title>${releases?'Előnézet és kiadások':'Oldalak'} · Youfreely</title>`);
  const valid=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();
  if(!valid)return denied();
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store',
   'X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer',
   'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'self'"}});
 }
 if(action==='/inbox'){
  if(request.method!=='GET')return error('METHOD_NOT_ALLOWED',405);
  const response=await env.ASSETS.fetch(origin+'/admin-forms.html');
  if(!response.ok)return error('CREATOR_INBOX_UNAVAILABLE',503);
  const source=await response.text();
  if(!source.includes('<main class="wrap">'))return error('CREATOR_INBOX_UNAVAILABLE',503);
  const scope='/creator/'+slug;
  const html=source.replace('<main class="wrap">',`<main class="wrap" data-creator-scope="${scope}" data-site-role="admin">`)
    .replace(/\/admin-shell\.js\?v=(?:20261215-creator-inbox-v1|20261215-creator-recent-routes-v1)/g,'/admin-shell.js?v=20261229-youfreely-brand-v1')
    .replace(/<title>[^<]*<\/title>/u,'<title>Űrlapbeküldések · Youfreely</title>')
    .replace(/<header class="top">[^]*?<\/header>/u,
     `<header class="top"><div class="wrap top-inner"><a class="brand" href="${scope}">Youfreely</a></div></header>`);
  const valid=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();
  if(!valid)return denied();
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store',
   'X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer',
   'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'"}});
 }
 if(action==='/forms'){
  const own=async()=>{const valid=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();return valid?null:denied();};
  const result=await adminFormsRoute(request,env,site.id,{user:{id:data.uid,email:data.email,displayName:data.name,role:'admin'},fence:{...fence,denial:own}});
  const revoked=await own();if(revoked){await result.body?.cancel();return revoked;}
  result.headers.set('Cache-Control','private, no-store');return result;
 }
 const query=new URL(request.url).searchParams;
 const preview=action==='/preview'?parseCreatorPreview(query):null;
 if(action==='/preview'&&!preview)return error('INVALID_PREVIEW_REQUEST',400);
 if(action!=='/preview'&&query.size&&!(action==='/pages'&&query.size===1&&query.get('meta')==='1')&&(query.size!==1||!query.get('pageId')))return unavailable();
 const selected=query.get('pageId');
 let pages:{id:string;slug:string;title:string;isPublished:boolean;publishedSlug:string|null;parentPageId:string|null;publishedParentPageId:string|null}[]=[];
 if(action==='/pages'||!action){
  const {results}=await db.prepare(`SELECT id,slug,title,description,sort_order,is_published,published_revision_id,published_slug,parent_page_id,published_parent_page_id,
   ${pageEpochSelect('pages')} epoch,${listEpochSelect('pages.site_id')} listEpoch,(SELECT max(version) FROM editor_revisions WHERE page_id=pages.id) version
   FROM pages WHERE site_id=? AND archived_at IS NULL AND ${fence.sql} ORDER BY sort_order,id`)
   .bind(site.id,...fence.args).all<{id:string;slug:string;title:string;description:string;sort_order:number;version:number;is_published:number;published_revision_id:string|null;published_slug:string|null;parent_page_id:string|null;published_parent_page_id:string|null;epoch:string|null;listEpoch:string|null}>();
  const listLifecycleToken=parsePageEpoch(results[0]?.listEpoch??null);
  if(listLifecycleToken===null||results.some(r=>parsePageEpoch(r.epoch)===null))return error('PAGE_LIFECYCLE_UNAVAILABLE',503);
  pages=results.map(r=>({id:r.id,slug:r.slug,title:r.title,description:r.description,sortOrder:r.sort_order,
   revision:r.version,isPublished:!!r.is_published,publishedRevisionId:r.published_revision_id,publishedSlug:r.published_slug,parentPageId:r.parent_page_id,publishedParentPageId:r.published_parent_page_id,
   lifecycleToken:parsePageEpoch(r.epoch),listLifecycleToken}));
  if(action==='/pages'){
   const pageCapacityLimit=await readCreatorPageLimit(db,site.id,data.uid);
   if(!await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first())return denied();
   return Response.json({ok:true,listLifecycleToken,pageCapacityLimit,data:pages},{headers:{'Cache-Control':'private, no-store'}});
  }
 }
 const row=await db.prepare(`SELECT id,slug,title,description,content_json,sort_order,updated_at,published_at,published_title,published_description,published_slug,published_revision_id,is_published,${pageEpochSelect('pages')} epoch,
  (SELECT max(version) FROM editor_revisions WHERE page_id=pages.id) version
  FROM pages WHERE site_id=? AND ${selected?'id=?':"slug='kezdolap'"} AND archived_at IS NULL AND ${fence.sql}`)
  .bind(site.id,...(selected?[selected]:[]),...fence.args).first<Omit<PageRow,"content_json"|"published_content_json">&{published_revision_id:string|null;content_json:string;is_published:number;epoch:string|null;version:number}>();
 if(action==='/editor'){
  if(!row)return unavailable();
  return creatorEditorHtml(env,origin,slug);
 }
 if(row&&action==='/document')return creatorDocument(request,env,{slug,site:site.id,uid:data.uid,id:row.id,pageSlug:row.slug,fence});
 if(preview){
  if(!row)return unavailable();
  if(preview.revision!==null&&preview.revision!==row.version){
   const failed=draftPreviewErrorHtml(409);
   return new Response((await failed.text()).replace('href="/admin/editor"',`href="/creator/${slug}/editor"`),{status:409,headers:failed.headers});
  }
  const response=await creatorPrivatePreview(env,origin,slug,site.id,{...row,published_content_json:null},preview);
  const valid=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();
  if(!valid){await response.body?.cancel();return denied();}
  return response;
 }
 const doc=row&&JSON.parse(row.content_json);
 const title=row&&starterHeading(doc,site.id,row.id);
 const epoch=row&&parsePageEpoch(row.epoch);
 const starter=row&&title&&epoch?{id:row.id,title:title.props.text,version:row.version,epoch,live:!!row.is_published}:null;
 if(!action){
  const asset=await env.ASSETS.fetch(origin+'/admin-home.html');
  if(!asset.ok)return error('CREATOR_HOME_UNAVAILABLE',503);
  const home=await asset.text();
  const legacy=await creatorPage('',{name:data.name,drafts:data.drafts,files:data.files,slug,starter,pages},false,true,origin).text();
  const inner=legacy.match(/<main data-creator-scope="[^"]+" data-site-role="admin">([\s\S]*?)<\/main>/)?.[1];
  if(!inner)return error('CREATOR_HOME_UNAVAILABLE',503);
  const scoped=home.replace('<body>',`<body class="creator-v3-home">`)
   .replace('</head>',`<link rel="stylesheet" href="/admin-shell.css?v=20261215-creator-brand-v1"><style>
   body.creator-v3-home .creator-home-shell-sentinel{display:none!important}
   body.creator-v3-home .main-shell{margin-left:0;min-width:0}
   body.creator-v3-home .main-shell>.topbar{display:none!important}
   body.creator-v3-home .creator-legacy-workspace{margin-top:24px;padding:18px;border:1px solid var(--line);border-radius:14px;background:var(--surface);min-width:0;overflow-wrap:anywhere}
   body.creator-v3-home .creator-legacy-workspace>summary{cursor:pointer;font-weight:700;min-height:44px}
   body.creator-v3-home .creator-legacy-workspace section{margin:12px 0;padding:16px;border:1px solid var(--line);border-radius:12px;background:var(--surface-raised)}
   body.creator-v3-home .creator-legacy-workspace :is(input:not([type=checkbox]):not([type=radio]),select,textarea){max-width:100%;width:100%}
   body.creator-v3-home .creator-legacy-workspace :is(button,input,select,textarea){font:inherit}
   body.creator-v3-home .creator-legacy-workspace button{cursor:pointer}
   body.creator-v3-home .creator-legacy-workspace [id]{scroll-margin-top:84px}
   body.creator-v3-home .creator-legacy-workspace [hidden]{display:none!important}
   @media(max-width:600px){body.creator-v3-home .creator-legacy-workspace{padding:12px}body.creator-v3-home .creator-legacy-workspace section{padding:12px}}
   </style></head>`)
   .replace('<aside class="sidebar" id="sidebar" aria-label="Admin navigáció">','<aside class="creator-home-shell-sentinel" id="sidebar" hidden aria-label="Admin navigáció">')
   .replace(/<title>(?:Sanci9517|Youfreely) — Vezérlőpult<\/title>/,'<title>Youfreely · Vezérlőpult</title>')
   .replace('<main class="main-content">',`<main class="main-content" data-creator-scope="${scope}" data-site-role="admin">`)
   .replace('</main>',`<details class="creator-legacy-workspace"><summary>Oldalak, médiatár és további eszközök</summary>${inner}</details></main>`)
   // Also neutralize old cache-generation generic shell fragments, before the
   // authenticated own brand is mounted. No personal logo is loaded by a peer.
   .replace('<span class="brand-mark" aria-hidden="true"><img src="/assets/sanci-v3/sanci-logo.webp" alt=""></span>','<span class="brand-mark" aria-hidden="true">Y</span>')
   .replace('<span class="brand-name">SANCI Studio</span>','<span class="brand-name">Youfreely</span>')
   .replace('aria-label="Sanci9517 vezérlőpult"','aria-label="Youfreely vezérlőpult"')
   .replace('Sanci9517 / Creator Center','Youfreely / Creator Center')
   .replace('A Sanci9517 célja egyetlen összefüggő rendszerben','A Youfreely célja egyetlen összefüggő rendszerben')
   .replace('const siteName = settings.siteName || "Sanci9517";','const siteName = settings.siteName || "Saját webhely";')
   .replace(/(<h1 id="pageTitle">)(?:SANCI|Youfreely) műszerfal(<\/h1>)/u,(_match,open,close)=>open+safeName+close)
   .replace(/(<strong id="sidebarSiteName">)[^<]*(<\/strong>)/u,(_match,open,close)=>open+safeName+close)
   .replace(/(<h2 id="sitePanelTitle">)[^<]*(<\/h2>)/u,(_match,open,close)=>open+safeName+close)
   .replace(/(<strong id="sitePreviewName">)[^<]*(<\/strong>)/u,(_match,open,close)=>open+safeName+close)
   .replace('<p class="eyebrow">SANCI STUDIO</p>','<p class="eyebrow">YOUFREELY</p>')
   .replace('Sanci9517 Creator Control Center','Youfreely Creator Control Center')
   .replace('<img class="v3-hero-mark" src="/assets/sanci-v3/sanci-logo.webp" alt="">','')
   .replace('<span class="v3-hero-mark" aria-hidden="true">Y</span>','')
   .replace('href="/schedule/" target="_blank" rel="noopener noreferrer">Nyilvános adásrend','href="/'+slug+'" target="_blank" rel="noopener noreferrer">Saját nyilvános webhely')
   .replace('A következő időpont itt jelenik meg, miután felvetted az Adásrendben.','Ennek a webhelynek nincs közelgő adása.')
   .replace('<button class="theme-toggle" id="themeToggle"','<button hidden class="theme-toggle" id="themeToggle"')
   .replace('<button class="mobile-menu" id="mobileMenu"','<button hidden class="mobile-menu" id="mobileMenu"')
   .replace('<div class="search-wrap" id="searchWrap"','<div hidden class="search-wrap" id="searchWrap"')
   .replace('<button class="icon-action mobile-search" id="mobileSearch"','<button hidden class="icon-action mobile-search" id="mobileSearch"')
   .replaceAll('href="/admin/schedule',`href="${scope}/schedule`)
   .replaceAll('href="/admin/editor"',`href="${scope}/editor"`)
   .replaceAll('href="/admin/pages?workspace=navigation"',`href="${scope}/menu"`)
   .replaceAll('href="/admin/pages?workspace=templates"',`href="${scope}/templates"`)
   .replaceAll('href="/admin/pages?workspace=releases"',`href="${scope}/releases"`)
   .replaceAll('href="/admin/forms"',`href="${scope}/inbox"`)
   .replaceAll('href="/admin/design"',`href="${scope}/design"`)
   .replaceAll('href="/admin/pages"',`href="${scope}/page-catalog"`)
   .replaceAll('href="/admin/media"',`href="${scope}/library"`)
   .replaceAll('href="/" target="_blank"',`href="/${slug}" target="_blank"`)
   .replaceAll('href="/"',`href="/${slug}"`)
   .replace(/\/admin-shell\.js\?v=(?:20261212-v3-menu|20261215-creator-recent-routes-v1)/g,'/admin-shell.js?v=20261229-youfreely-brand-v1');
  const nonce=crypto.randomUUID();
  const nonceHtml=scoped.replace(/<script>([\s\S]*?)<\/script>/g,`<script nonce="${nonce}">$1</script>`)
   .replace(/<script nonce="[^"]*">/g,`<script nonce="${nonce}">`)
   .replace('</body>',`<script nonce="${nonce}">(()=>{const details=document.querySelector('.creator-legacy-workspace');const sync=()=>{if(!details)return;const hash=location.hash;const id=['#pages','#media','#navigation','#starter'].includes(hash)?hash.slice(1):'';details.open=Boolean(id);const target=id&&document.getElementById(id);if(!target||!details.contains(target))return;requestAnimationFrame(()=>{if(location.hash!==hash)return;target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'start'})})};addEventListener('DOMContentLoaded',sync,{once:true});addEventListener('hashchange',sync)})()</script></body>`);
  return new Response(nonceHtml,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer',
   'Content-Security-Policy':`default-src 'none'; script-src 'self' 'nonce-${nonce}' ${origin}/assets/; style-src 'self' 'unsafe-inline'; img-src 'self' data: ${origin}/assets/; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'`}});
 }
 if(action!=='/starter'||!starter||!row||!title)return unavailable();
 const body=await readAuthJson(request,2048);
 if(!body||Object.keys(body).some(k=>!['id','version','epoch','action','title'].includes(k))||
    typeof body.action!=='string'||!['save','publish','unpublish'].includes(body.action))return denied();
 if(body.id!==row.id||body.version!==row.version||body.epoch!==epoch)return error('REVISION_CONFLICT',409);
 const next=typeof body.title==='string'?body.title.trim():'';
 if(body.action!=='unpublish'){
  if(!next||next.length>120||/[<>\x00-\x1f]/.test(next))return error('INVALID_TITLE',400);
  title.props.text=next;
 }
 const payload={pageId:row.id,expectedVersion:row.version,expectedLifecycleToken:epoch,expectedOwnerUserId:data.uid,
  ...(body.action==='unpublish'?{action:'unpublish'}:{document:doc,publish:body.action==='publish'})};
 const command=new Request(request.url,{method:'POST',body:JSON.stringify(payload)});
 const result=await executeEditorAction(command,env,site.id,{user:{id:data.uid},fence,denial:async()=>{
  const valid=await db.prepare('SELECT 1 WHERE '+fence.sql).bind(...fence.args).first();
  return valid?null:denied();
 }});
 if(!result.ok)return result;
 const ack=await result.json<{data:{version:number;lifecycleToken:string}}>();
 return ok({version:ack.data.version,epoch:ack.data.lifecycleToken});
}

export function creatorEntryReady(url:URL,env:Env,hostSite:string){
 return hostSite===DEFAULT_SITE_ID&&url.protocol==='https:'&&url.origin===env.CREATOR_SIGNUP_ORIGIN&&
  env.SITE_MEMBERSHIP_ENFORCEMENT==='enabled'&&env.SITE_SCOPED_SETTINGS_ENABLED==='enabled'&&
  !!env.CREATOR_TURNSTILE_KEY&&/^[a-zA-Z0-9_-]+$/.test(env.CREATOR_TURNSTILE_KEY)&&!!env.CREATOR_TURNSTILE_SECRET;
}

export async function creatorWorkspace(request:Request,env:Env,hostSite:string){
 const url=new URL(request.url),limit=Number(env.CREATOR_SIGNUP_LIMIT),key=env.CREATOR_TURNSTILE_KEY;
 // Only the precise read-only descriptor query is allowed on the public font route.
 const publicFontDescriptor=request.method==='GET'&&/^\/creator\/[a-z0-9-]+\/published-media\/[0-9a-f-]{36}$/.test(url.pathname)&&url.searchParams.size===1&&url.searchParams.get('fontDescriptor')==='1';
 const presentationUsage=request.method==='GET'&&/^\/creator\/[a-z0-9-]+\/presentation$/.test(url.pathname)&&url.searchParams.size===4&&['usage','expectedRevision','expectedOwnerId','expectedSiteId'].every(key=>url.searchParams.getAll(key).length===1);
 if(hostSite!==DEFAULT_SITE_ID||url.origin!==env.CREATOR_SIGNUP_ORIGIN||url.protocol!=='https:'||(url.search&&!publicFontDescriptor&&!presentationUsage&&!['/document','/editor','/editor-schedule','/published-schedule','/published-youtube-feed','/published-live','/published-forms','/published-form-uploads','/media','/preview','/page-management','/editor-templates','/editor-components','/forms','/navigation','/editor-preferences'].some(path=>url.pathname.endsWith(path)))||
    env.SITE_MEMBERSHIP_ENFORCEMENT!=='enabled'||env.SITE_SCOPED_SETTINGS_ENABLED!=='enabled')return unavailable();
 try{
  const path=url.pathname;
  const publicCommands=path.match(/^\/creator\/([a-z0-9-]+)\/(published-chatbot-commands|chatbot-commands)$/);
  if(publicCommands&&handle(publicCommands[1])){
   const site=await env.DB.prepare("SELECT id FROM sites WHERE slug=? AND id GLOB 'creator_*' AND status='active' AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=sites.id AND action='creator.register')").bind(publicCommands[1]).first<{id:string}>();
   if(!site)return unavailable();
   return publicChatbotCommands(request,env,site.id,{creatorSlug:publicCommands[1]});
  }
  const publicGiveaway=path.match(/^\/creator\/([a-z0-9-]+)\/(published-giveaway-result|giveaway-result)$/);
  if(publicGiveaway&&handle(publicGiveaway[1])){
   const site=await env.DB.prepare("SELECT id FROM sites WHERE slug=? AND id GLOB 'creator_*' AND status='active' AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=sites.id AND action='creator.register')").bind(publicGiveaway[1]).first<{id:string}>();
   if(!site)return unavailable();
   return publicGiveawayRoute(request,env,site.id,{creatorSlug:publicGiveaway[1]});
  }
  const publicQuiz=path.match(/^\/creator\/([a-z0-9-]+)\/(published-quiz|quiz)$/);
  if(publicQuiz&&handle(publicQuiz[1])){
   const site=await env.DB.prepare("SELECT id FROM sites WHERE slug=? AND id GLOB 'creator_*' AND status='active' AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=sites.id AND action='creator.register')").bind(publicQuiz[1]).first<{id:string}>();
   if(!site)return unavailable();
   return publicQuizRoute(request,env,site.id,{creatorSlug:publicQuiz[1]});
  }
  const publicPoll=path.match(/^\/creator\/([a-z0-9-]+)\/(published-poll|poll)$/);
  if(publicPoll&&handle(publicPoll[1])){
   const site=await env.DB.prepare("SELECT id FROM sites WHERE slug=? AND id GLOB 'creator_*' AND status='active' AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=sites.id AND action='creator.register')").bind(publicPoll[1]).first<{id:string}>();
   if(!site)return unavailable();
   return publicPollRoute(request,env,site.id,{creatorSlug:publicPoll[1]});
  }
  const publicMediaQueue=path.match(/^\/creator\/([a-z0-9-]+)\/(published-media-queue|media-queue)$/);
  if(publicMediaQueue&&handle(publicMediaQueue[1])){
   const site=await env.DB.prepare("SELECT id FROM sites WHERE slug=? AND id GLOB 'creator_*' AND status='active' AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=sites.id AND action='creator.register')").bind(publicMediaQueue[1]).first<{id:string}>();
   if(!site)return unavailable();
   return publicMediaQueueRoute(request,env,site.id,{creatorSlug:publicMediaQueue[1]});
  }
  const publicMediaNowPlaying=path.match(/^\/creator\/([a-z0-9-]+)\/(published-now-playing|now-playing)$/);
  if(publicMediaNowPlaying&&handle(publicMediaNowPlaying[1])){
   const site=await env.DB.prepare("SELECT id FROM sites WHERE slug=? AND id GLOB 'creator_*' AND status='active' AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=sites.id AND action='creator.register')").bind(publicMediaNowPlaying[1]).first<{id:string}>();
   if(!site)return unavailable();
   return publicMediaNowPlayingRoute(request,env,site.id,{creatorSlug:publicMediaNowPlaying[1]});
  }
  const publicDrop=path.match(/^\/creator\/([a-z0-9-]+)\/(published-point-drop|point-drop)$/);
  if(publicDrop&&handle(publicDrop[1])){
   const site=await env.DB.prepare("SELECT id FROM sites WHERE slug=? AND id GLOB 'creator_*' AND status='active' AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=sites.id AND action='creator.register')").bind(publicDrop[1]).first<{id:string}>();
   if(!site)return unavailable();
   return publicPointDropRoute(request,env,site.id,{creatorSlug:publicDrop[1]});
  }
  const viewerRoute=path.match(/^\/creator\/([a-z0-9-]+)\/viewer-twitch-(start|session|logout|rewards|redeem)$/);
  if(viewerRoute&&handle(viewerRoute[1])){
   const site=await env.DB.prepare("SELECT id FROM sites WHERE slug=? AND id GLOB 'creator_*' AND status='active' AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=sites.id AND action='creator.register')").bind(viewerRoute[1]).first<{id:string}>();
   if(!site)return unavailable();
   return viewerAuthRoute(request,env,site.id,viewerRoute[1]);
  }
  const publicRewardShop=path.match(/^\/creator\/([a-z0-9-]+)\/(published-reward-shop|reward-shop|reward-cover\/[A-Za-z0-9][A-Za-z0-9_-]{0,79})$/);
  if(publicRewardShop&&handle(publicRewardShop[1])){
   const site=await env.DB.prepare("SELECT id FROM sites WHERE slug=? AND id GLOB 'creator_*' AND status='active' AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=sites.id AND action='creator.register')").bind(publicRewardShop[1]).first<{id:string}>();
   if(!site)return unavailable();
   return rewardWebPublicRoute(request,env,site.id,{creatorSlug:publicRewardShop[1]});
  }
  const publicYoutube=path.match(/^\/creator\/([a-z0-9-]+)\/published-youtube-feed$/);
  if(publicYoutube&&handle(publicYoutube[1])){
   const site=await env.DB.prepare("SELECT id FROM sites WHERE slug=? AND id GLOB 'creator_*' AND status='active' AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=sites.id AND action='creator.register')").bind(publicYoutube[1]).first<{id:string}>();
   if(!site)return unavailable();
   return publicYoutubeFeed(request,env,site.id,undefined,{creatorSlug:publicYoutube[1]});
  }
  const publicLive=path.match(/^\/creator\/([a-z0-9-]+)\/published-live$/);
  if(publicLive&&handle(publicLive[1])){
   const site=await env.DB.prepare("SELECT id FROM sites WHERE slug=? AND id GLOB 'creator_*' AND status='active' AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=sites.id AND action='creator.register')").bind(publicLive[1]).first<{id:string}>();
   if(!site)return unavailable();
   return creatorLiveRoute(request,env,site.id,undefined,{creatorSlug:publicLive[1]});
  }
  const publicForms=path.match(/^\/creator\/([a-z0-9-]+)\/(published-forms|published-form-uploads)$/);
  if(publicForms&&handle(publicForms[1])){
   const uploads=publicForms[2]==='published-form-uploads';
   if(!(uploads?['POST','DELETE']:['GET','POST']).includes(request.method))return error('METHOD_NOT_ALLOWED',405);
   const site=await env.DB.prepare("SELECT id FROM sites WHERE slug=? AND id GLOB 'creator_*' AND status='active' AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=sites.id AND action='creator.register')").bind(publicForms[1]).first<{id:string}>();
   if(!site)return unavailable();
   const scope=creatorFormScope(request,env,site.id,publicForms[1],uploads);
   if(!scope)return unavailable();
   return uploads?publicFormUploadRoute(request,env,site.id,scope):publicFormRoute(request,env,site.id,scope);
  }
  const publicCalendar=path.match(/^\/creator\/([a-z0-9-]+)\/published-schedule$/);
  if(publicCalendar&&handle(publicCalendar[1])&&request.method==='GET'){
   const site=await env.DB.prepare("SELECT id FROM sites WHERE slug=? AND id GLOB 'creator_*' AND status='active' AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=sites.id AND action='creator.register')").bind(publicCalendar[1]).first<{id:string}>();
   if(!site)return unavailable();
   const response=await publicScheduleRoute(request,env,site.id,{creatorPublished:true});
   response.headers.set('Cache-Control','no-store');
   return response;
  }
  const published=path.match(/^\/creator\/([a-z0-9-]+)\/published-media\/([0-9a-f-]{36})$/);
  if(published&&handle(published[1])&&['GET','HEAD'].includes(request.method)){
   const site=await env.DB.prepare("SELECT id FROM sites WHERE slug=? AND id GLOB 'creator_*' AND status='active' AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=sites.id AND action='creator.register')").bind(published[1]).first<{id:string}>();
   if(!site)return unavailable();
   const asset=await publishedMediaRoute(request,env,site.id,published[2]);
   asset.headers.set('Cache-Control','no-store');
   return asset;
  }
  const challengeReady=creatorEntryReady(url,env,hostSite);
  if(request.method==='GET'&&path==='/creator')return challengeReady?creatorPage(key!):unavailable();
  const editor=path.match(/^\/creator\/([a-z0-9-]+)(\/(?:editor|editor-schedule|editor-presentation|design|presentation|session|pages|document|preview|media|ui-preferences|editor-preferences|page-management|editor-pages|navigation|editor-templates|editor-components|forms|inbox|brand|page-catalog|releases|menu|templates|library|schedule|schedule-data|schedule-artwork|schedule-publication|home-settings|home-schedule|integrations))$/);
  if(editor&&handle(editor[1])){
   if(editor[2]==='/media'){
    const keys=[...url.searchParams.keys()];
    const id=url.searchParams.get('id');
    const isId=typeof id==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id);
    const allowed=new Set(['limit','q','before','mime','folderId','tagId','collectionId','state']);
    const listed=request.method==='GET'&&keys.every(k=>allowed.has(k))&&new Set(keys).size===keys.length;
    const asset=['GET','HEAD'].includes(request.method)&&keys.length===1&&keys[0]==='id'&&isId;
    const organization=request.method==='GET'&&keys.length===1&&keys[0]==='organization'&&url.searchParams.get('organization')==='1';
    const usageId=url.searchParams.get('usage');
    const usage=request.method==='GET'&&keys.length===1&&keys[0]==='usage'&&typeof usageId==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/iu.test(usageId);
    const fontDescriptor=request.method==='GET'&&keys.length===2&&new Set(keys).size===2&&keys.every(k=>k==='id'||k==='fontDescriptor')&&isId&&url.searchParams.get('fontDescriptor')==='1';
    const read=listed||asset||organization||usage||fontDescriptor;
    const sameOrigin=request.headers.get('Origin')===url.origin&&sameOriginAuthMutation(request);
    const upload=request.method==='POST'&&keys.length===1&&keys[0]==='name'&&!!url.searchParams.get('name')&&sameOrigin;
    const orgWrite=['POST','PATCH'].includes(request.method)&&keys.length===1&&url.searchParams.get('organization')==='1';
    const orgDelete=request.method==='DELETE'&&keys.length===3&&new Set(keys).size===3&&keys.every(k=>['organization','kind','id'].includes(k))&&url.searchParams.get('organization')==='1'&&isId;
    const assetPatch=request.method==='PATCH'&&keys.length===1&&keys[0]==='id'&&isId;
    if(!read&&!upload){
     if(!sameOrigin||!(orgWrite||orgDelete||assetPatch))return denied();
     if(!orgDelete){
      const body=await readAuthJson(request.clone(),8192);if(!body)return error('INVALID_JSON',400);
      if(assetPatch&&(Object.keys(body).length!==1||!['altText','caption','sourceUrl','license','rightsHolder','rightsExpiresOn','rightsConsentStatus','fontWeight','fontStyle','folderId','tagIds','collectionIds','archived'].includes(Object.keys(body)[0])))return denied();
     }
    }
   }else if(editor[2]==='/navigation'){
    if((url.search&&(url.searchParams.size!==1||url.searchParams.get('placement')!=='footer'))||!['GET','POST','PUT'].includes(request.method)||request.method!=='GET'&&(request.headers.get('Origin')!==url.origin||!sameOriginAuthMutation(request)))return denied();
   }else if(editor[2]==='/page-management'){
    if(request.method==='GET'){
     const publishedUsage=url.searchParams.has('publishedRouteUsages');
     if(publishedUsage?(url.searchParams.size!==2||url.searchParams.get('publishedRouteUsages')!=='1'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(url.searchParams.get('slug')||'')):(url.searchParams.size>1||url.searchParams.size===1&&url.searchParams.get('archived')!=='1'))return denied();
    }else if(!['POST','PATCH','DELETE'].includes(request.method)||url.search||request.headers.get('Origin')!==url.origin||!sameOriginAuthMutation(request))return denied();
   }else if(editor[2]==='/editor-templates'){
    if(!['GET','POST'].includes(request.method)||request.method==='POST'&&(request.headers.get('Origin')!==url.origin||!sameOriginAuthMutation(request)))return denied();
   }else if(editor[2]==='/editor-components'){
    if(!['GET','POST'].includes(request.method)||request.method==='POST'&&(request.headers.get('Origin')!==url.origin||!sameOriginAuthMutation(request)))return denied();
   }else if(['/schedule','/schedule-data','/schedule-artwork','/schedule-publication'].includes(editor[2])){
    const actions=editor[2]==='/schedule'?['GET']:editor[2]==='/schedule-data'?['GET','POST','PUT','DELETE']:['PUT'];
    if(url.search||!actions.includes(request.method)||request.method!=='GET'&&(request.headers.get('Origin')!==url.origin||!sameOriginAuthMutation(request)))return denied();
  }else if(editor[2]==='/forms'){
   if(!['GET','POST','PATCH','DELETE'].includes(request.method)||request.method!=='GET'&&(request.headers.get('Origin')!==url.origin||!sameOriginAuthMutation(request)))return denied();
   }else if(editor[2]==='/editor-pages'){
    if(request.method!=='POST'||url.search||request.headers.get('Origin')!==url.origin||!sameOriginAuthMutation(request))return denied();
   }else if(request.method!=='GET'&&(!(editor[2]==='/document'&&['POST','PUT'].includes(request.method)||editor[2]==='/pages'&&request.method==='POST'||['/ui-preferences','/editor-preferences'].includes(editor[2])&&['POST','PUT'].includes(request.method)||['/brand','/presentation'].includes(editor[2])&&request.method==='PUT')||request.headers.get('Origin')!==url.origin||!sameOriginAuthMutation(request)))return denied();
   return await dashboard(request,env,editor[1],editor[2]);
  }
  const match=path.match(/^\/creator\/([a-z0-9-]+)(\/(?:logout|starter|security))?$/);
  if(match&&handle(match[1])&&(!match[2]||match[2]==='/security')&&request.method==='GET')return await dashboard(request,env,match[1],match[2]||'');
  if(request.method!=='POST'||request.headers.get('Origin')!==url.origin||!sameOriginAuthMutation(request))return denied();
  if(match&&match[2]&&handle(match[1]))return await dashboard(request,env,match[1],match[2]);
  if(path!=='/creator/register'&&path!=='/creator/login'||!challengeReady||!env.CREATOR_TURNSTILE_SECRET)return unavailable();
  const body=await readAuthJson(request,8192);
  const registering=path==='/creator/register';
  const fields=registering?['slug','email','name','password','challenge']:['slug','password','challenge'];
  if(!body||Object.keys(body).some(k=>!fields.includes(k)))return denied();
  const raw=typeof body.slug==='string'?body.slug.trim().toLowerCase():'';
  const slug=handle(raw),password=body.password;
  if(typeof password!=='string'||!password||password.length>1024)return error('INVALID_INPUT',400);
  if(!await challenge(env.CREATOR_TURNSTILE_SECRET,body.challenge,url.hostname))return error('TURNSTILE_REJECTED',403);
  if(!registering){
   if(!raw||raw.length>320||(!slug&&raw!=='sanci9517'&&!raw.includes('@'))||raw.endsWith('@creator.invalid'))return denied();
   return await login(env,request,raw,password);
  }
  if(await getAuthenticatedUser(request,env,hostSite)||await creatorReturn(request,env,hostSite))return error('ALREADY_SIGNED_IN',409);
  const email=emailAddress(body.email);
  const name=typeof body.name==='string'?body.name.trim():'';
  if(!slug||!email||password.trim().length<12||password.length>200||!name||name.length>80||/[<>\x00-\x1f]/.test(name))return error('INVALID_INPUT',400);
  if([slug,email,email.split('@')[0]].includes(password.trim().toLowerCase()))return error('WEAK_PASSWORD',400);
  if(!Number.isSafeInteger(limit)||limit<1)return error('SIGNUP_CLOSED',403);
  return await provision(env.DB,request,slug,email,name,password,limit);
 }catch{return error('WORKSPACE_UNAVAILABLE',503)}
}
