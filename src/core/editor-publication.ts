import {admittedAuthoredBreakpointContext,authoredPublicationFormIds} from './authored-breakpoint-security.ts';
import type { Env } from "../types/env";
import { safeMediaUrl } from "../../public/editor-v2/core/authored-content.js";
import { lottieIssue } from '../../public/editor-v2/core/authored-lottie.js';
import { riveIssue } from '../../public/editor-v2/core/authored-rive.js';
import { normalizeElementContent } from "../../public/editor-v2/core/element-content.js";

const PUBLISHABLE_MEDIA_MIMES=new Set(['image/png','image/jpeg','image/gif','image/webp','audio/mpeg','audio/ogg','audio/wav','video/webm','text/vtt','font/woff2','application/json','application/octet-stream']);
const ROLE_MIMES={
 image:new Set(['image/png','image/jpeg','image/gif','image/webp']),
 audio:new Set(['audio/mpeg','audio/ogg','audio/wav']),
 video:new Set(['video/webm']),
 captions:new Set(['text/vtt']),
 font:new Set(['font/woff2']),
 animation:new Set(['application/json']),
 rive:new Set(['application/octet-stream']),
 unsupported:new Set<string>()
} as const;
type MediaRole=keyof typeof ROLE_MIMES|'any';
const MEDIA_NODE_ROLES:Record<string,MediaRole>={image:'image',audio:'audio',video:'video',gallery:'image',carousel:'image',accordion:'image',dropdown:'image'};
const IMAGE_REFERENCE_KEYS=new Set(['backgroundAssetId','imageAssetId','posterAssetId','tabletAssetId','mobileAssetId']);
const CAPTION_LANGUAGE=/^(?=.{2,35}$)[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const ROUTE_ASSET_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ASSET_ID=ROUTE_ASSET_ID;
const fontAssetId=(value:unknown):string|null=>typeof value==='string'?value.match(/^media:([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i)?.[1]?.toLowerCase()||null:null;
const INVALID_MEDIA_REFERENCE='invalid-media-route';
const decodedMediaPath=(pathname:string)=>{try{return decodeURIComponent(pathname);}catch{return null;}};
const isPrivateMediaPath=(pathname:string)=>{
 const decoded=decodedMediaPath(pathname);
 return decoded==='/api/admin/media'||Boolean(decoded?.startsWith('/api/admin/media/'));
};

function renderedPublicationValue(parent:Record<string,unknown>,key:string,value:unknown):unknown{
 if(key==='props'&&(parent.type==='gallery'||parent.type==='carousel')&&value&&typeof value==='object'){
  const props=value as Record<string,unknown>;
  if(props.contentModel!==undefined){
   try{return {...props,contentModel:normalizeElementContent(parent.type,props.contentModel)};}catch{/* Publish rejects invalid structured content before media validation. */}
  }
 }
 if(key==='contentModel'&&(parent.type==='gallery'||parent.type==='carousel')){
  try{return normalizeElementContent(parent.type,value);}catch{/* Publish rejects invalid structured content before media validation. */}
 }
 return value;
}

function localMediaUrlAssetId(value:unknown,allowedOrigins:ReadonlySet<string>):string|null{
 if(typeof value!=='string')return null;
 try{
  const normalized=safeMediaUrl(value);
  let url:URL;
  if(normalized.startsWith('/')){
   if(normalized.startsWith('//')||normalized.startsWith('/\\'))return null;
   url=new URL(normalized,'https://media-reference.invalid');
  }else{
   url=new URL(normalized);
   if(url.protocol!=='https:'||!allowedOrigins.has(url.origin))return null;
  }
  const rawPath=url.pathname.replace(/\/+$/,'');
  const pathname=decodedMediaPath(rawPath);
  if(pathname===null)return null;
  if(isPrivateMediaPath(rawPath))return INVALID_MEDIA_REFERENCE;
  if(pathname==='/media'||pathname.startsWith('/media/')){
   if(pathname!==rawPath)return INVALID_MEDIA_REFERENCE;
   const match=pathname.match(/^\/media\/([^/]+)$/);
   return match&&ROUTE_ASSET_ID.test(match[1])?match[1].toLowerCase():INVALID_MEDIA_REFERENCE;
  }
  return null;
 }catch{return null;}
}

export function hasAbsoluteMediaLibraryUrl(value:unknown,depth=0):boolean{
 if(depth>24||!value||typeof value!=='object')return false;
 if(Array.isArray(value))return value.some(item=>hasAbsoluteMediaLibraryUrl(item,depth+1));
 for(const [key,item] of Object.entries(value)){
  if((key==='src'||key==='poster'||key==='imageSrc')&&typeof item==='string'){
   const override=key==='poster'?'posterAssetId':key==='imageSrc'?'imageAssetId':'assetId';
   if(!(typeof (value as Record<string,unknown>)[override]==='string'&&ASSET_ID.test((value as Record<string,string>)[override]))){
    try{
     const normalized=safeMediaUrl(item);
     if(!normalized.startsWith('/')){
      const url=new URL(normalized);
      if(url.protocol!=='https:')continue;
      const rawPath=url.pathname;
      const pathname=decodedMediaPath(rawPath);
      if(pathname==='/media'||pathname?.startsWith('/media/')||isPrivateMediaPath(rawPath))return true;
     }
    }catch{ /* Invalid sources cannot authorize or require a tenant domain. */ }
   }
  }
  if(item&&typeof item==='object'&&hasAbsoluteMediaLibraryUrl(renderedPublicationValue(value as Record<string,unknown>,key,item),depth+1))return true;
 }
 return false;
}

/** Persist canonical IDs in the live snapshot so D1's existing archive triggers
 * still recognize references if archive and Publish race after validation. */
export function canonicalizePublicationMediaReferences(value:any,allowedOrigins:ReadonlySet<string>,depth=0):any{
 if(depth>24||!value||typeof value!=='object')return value;
 if(Array.isArray(value))return value.map(item=>canonicalizePublicationMediaReferences(item,allowedOrigins,depth+1));
 const result:Record<string,unknown>={...value};
 for(const [key,item] of Object.entries(value)){
  if((key==='assetId'||IMAGE_REFERENCE_KEYS.has(key)||key==='captionsAssetId')&&typeof item==='string'&&ASSET_ID.test(item))result[key]=item.toLowerCase();
  else if((key==='src'||key==='poster'||key==='imageSrc')&&typeof item==='string'){
   const override=key==='poster'?'posterAssetId':key==='imageSrc'?'imageAssetId':'assetId';
   const mediaId=localMediaUrlAssetId(item,allowedOrigins);
   if(!(typeof value[override]==='string'&&ASSET_ID.test(value[override]))&&mediaId&&mediaId!==INVALID_MEDIA_REFERENCE){
    result[key]=safeMediaUrl(item).replace(/(\/media\/)([0-9a-f-]{36})(?=\/*(?:[?#]|$))/i,(_match:string,prefix:string,id:string)=>prefix+id.toLowerCase());
   }
  }else if(item&&typeof item==='object')result[key]=canonicalizePublicationMediaReferences(renderedPublicationValue(value,key,item),allowedOrigins,depth+1);
 }
 return result;
}

function collectPublicationAssetRoles(value:any,out=new Map<string,Set<MediaRole>>(),inheritedRole:MediaRole='any',depth=0,allowedOrigins:ReadonlySet<string>=new Set(),inheritedCaptionTrack=false):Map<string,Set<MediaRole>>{
 if(depth>24||!value||typeof value!=='object')return out;
 if(Array.isArray(value)){for(const item of value)collectPublicationAssetRoles(item,out,inheritedRole,depth+1,allowedOrigins,inheritedCaptionTrack);return out;}
 const nodeRole=typeof value.type==='string'?MEDIA_NODE_ROLES[value.type]||inheritedRole:inheritedRole;
 const animationId=value.type==='lottie'&&value.metadata?.contentVersion===1&&!lottieIssue('lottie',value.props)?value.props.assetId.toLowerCase():null;
 const riveId=value.type==='rive'&&value.metadata?.contentVersion===1&&!riveIssue('rive',value.props)?value.props.assetId.toLowerCase():null;
 if(animationId){const roles=out.get(animationId)||new Set<MediaRole>();roles.add('animation');out.set(animationId,roles);}
 if(riveId){const roles=out.get(riveId)||new Set<MediaRole>();roles.add('rive');out.set(riveId,roles);}
 const captionTrackAllowed=value.type==='video'||value.type==='audio'||inheritedCaptionTrack;
 for(const [key,item] of Object.entries(value)){
  if(key==='fontFamily'){
   const id=fontAssetId(item);
   if(id){const roles=out.get(id)||new Set<MediaRole>();roles.add('font');out.set(id,roles)}
  }
  if((key==='assetId'||IMAGE_REFERENCE_KEYS.has(key)||key==='captionsAssetId')&&typeof item==='string'&&ASSET_ID.test(item)){
   const role:MediaRole=IMAGE_REFERENCE_KEYS.has(key)?'image':key==='captionsAssetId'?(captionTrackAllowed&&['video','audio'].includes(nodeRole)&&typeof value.captionsLanguage==='string'&&CAPTION_LANGUAGE.test(value.captionsLanguage)?'captions':'unsupported'):nodeRole;
   const id=item.toLowerCase();
   const roles=out.get(id)||new Set<MediaRole>();roles.add(role);out.set(id,roles);
  }
  if((key==='src'||key==='poster'||key==='imageSrc')&&typeof item==='string'){
   const override=key==='poster'?'posterAssetId':key==='imageSrc'?'imageAssetId':'assetId';
   if(!(typeof value[override]==='string'&&ASSET_ID.test(value[override]))){
    const id=localMediaUrlAssetId(item,allowedOrigins);
    if(id){
     const role:MediaRole=key==='poster'||key==='imageSrc'?'image':nodeRole;
     const roles=out.get(id)||new Set<MediaRole>();roles.add(role);out.set(id,roles);
    }
   }
  }
  if(item&&typeof item==='object'){
   const itemRole=key==='items'&&['gallery','carousel'].includes(value.type)?'image':nodeRole;
    const nested=key==='props'&&(animationId||riveId)?Object.fromEntries(Object.entries(item).filter(([field])=>field!=='assetId')):renderedPublicationValue(value,key,item);
    collectPublicationAssetRoles(nested,out,itemRole,depth+1,allowedOrigins,captionTrackAllowed);
  }
 }
 return out;
}

export function collectPublicationAssetIds(value:any,out=new Set<string>(),depth=0):Set<string>{
 for(const id of collectPublicationAssetRoles(value,new Map(), 'any',depth).keys())out.add(id);
 return out;
}

/** Ensures published media is active, owned by the site, and used only for a compatible element role. */
export async function validatePublicationAssets(db:Env['DB'],siteId:string,document:unknown,allowedOrigins:ReadonlySet<string>=new Set()):Promise<'MEDIA_NOT_FOUND'|null>{
 const requirements=collectPublicationAssetRoles(document,new Map(),'any',0,allowedOrigins),assetIds=[...requirements.keys()];
 for(let offset=0;offset<assetIds.length;offset+=80){
  const chunk=assetIds.slice(offset,offset+80);
  const owned=await db.prepare(`SELECT id,mime_type FROM media WHERE site_id=? AND archived_at IS NULL AND id IN (${chunk.map(()=>'?').join(',')})`).bind(siteId,...chunk).all<{id:string;mime_type:string}>();
  if(owned.results.length!==chunk.length||owned.results.some(asset=>{
   const roles=requirements.get(asset.id)||new Set<MediaRole>(['any']);
   return !PUBLISHABLE_MEDIA_MIMES.has(asset.mime_type)||[...roles].some(role=>role==='any'?['application/json','application/octet-stream'].includes(asset.mime_type)||!PUBLISHABLE_MEDIA_MIMES.has(asset.mime_type):!ROLE_MIMES[role].has(asset.mime_type));
  }))return 'MEDIA_NOT_FOUND';
 }
 return null;
}


// Creator media also has a public scoped URL. A copied URL of one's own
// already-live asset must not circumvent the new-publication rights check;
// direct links hosted elsewhere are not rights declarations in this tenant.
const CREATOR_PUBLIC_MEDIA=/^\/creator\/[a-z0-9-]+\/published-media\/([^/]+)$/;
function visitCreatorPublicMediaSources(value:unknown,visit:(url:URL,absolute:boolean,id:string)=>void,depth=0){
 if(depth>24||!value||typeof value!=='object')return;
 if(Array.isArray(value)){for(const item of value)visitCreatorPublicMediaSources(item,visit,depth+1);return;}
 const record=value as Record<string,unknown>;
 for(const [key,item] of Object.entries(record)){
  if((key==='src'||key==='poster'||key==='imageSrc')&&typeof item==='string'){
   const override=key==='poster'?'posterAssetId':key==='imageSrc'?'imageAssetId':'assetId';
   if(!(typeof record[override]==='string'&&ASSET_ID.test(record[override] as string))){
    try{
     const raw=safeMediaUrl(item);
     if(raw.startsWith('//')||raw.startsWith('/\\'))continue;
     const absolute=!raw.startsWith('/');
     const url=new URL(raw,'https://media-reference.invalid');
     const match=CREATOR_PUBLIC_MEDIA.exec(url.pathname);
     if(url.protocol==='https:'&&match&&ROUTE_ASSET_ID.test(match[1]))visit(url,absolute,match[1].toLowerCase());
    }catch{/* Non-media URL. */}
   }
  }
  if(item&&typeof item==='object')visitCreatorPublicMediaSources(renderedPublicationValue(record,key,item),visit,depth+1);
 }
}
export function hasAbsoluteCreatorPublicationMediaUrl(document:unknown):boolean{
 let found=false;visitCreatorPublicMediaSources(document,(_url,absolute)=>{if(absolute)found=true;});return found;
}
function publicationRightsAssetIds(document:unknown,allowedOrigins:ReadonlySet<string>){
 const ids=new Set(collectPublicationAssetRoles(document,new Map(),'any',0,allowedOrigins).keys());
 visitCreatorPublicMediaSources(document,(url,absolute,id)=>{if(!absolute||allowedOrigins.has(url.origin))ids.add(id);});
 return [...ids];
}

// A date-only grant remains valid through its stated UTC calendar day, as
// in the Media Library. An empty date and unknown/pending consent are not
// evidence of expiry or revocation and do not by themselves veto publication.
const invalidRightsSql="(m.rights_consent_status='revoked' OR (m.rights_expires_on<>'' AND m.rights_expires_on<date('now')))";
export async function validatePublicationMediaRights(db:Env['DB'],siteId:string,document:unknown,allowedOrigins:ReadonlySet<string>=new Set()):Promise<'MEDIA_RIGHTS_RESTRICTED'|null>{
 const ids=publicationRightsAssetIds(document,allowedOrigins);
 if(!ids.length)return null;
 const blocked=await db.prepare(`SELECT 1 FROM media m WHERE m.site_id=? AND m.id IN (SELECT value FROM json_each(?)) AND ${invalidRightsSql} LIMIT 1`).bind(siteId,JSON.stringify(ids)).first();
 return blocked?'MEDIA_RIGHTS_RESTRICTED':null;
}

/** Recheck rights inside the very first write of the atomic Publish batch.
 * Do not apply this guard to Save, template creation or public reads. */
export function publicationMediaRightsCommitGuard(document:unknown,siteId:string,allowedOrigins:ReadonlySet<string>=new Set()){
 const ids=publicationRightsAssetIds(document,allowedOrigins);
 if(!ids.length)return {sql:'',params:[] as string[]};
 return {sql:` AND NOT EXISTS (SELECT 1 FROM media m WHERE m.site_id=? AND m.id IN (SELECT value FROM json_each(?)) AND ${invalidRightsSql})`,params:[siteId,JSON.stringify(ids)]};
}

export const publicationMediaRightsMessage='Az oldal lejárt vagy visszavont felhasználási jogú médiafájlt tartalmaz. Cseréld a médiát, vagy ellenőrizd a jogosultságát a Médiatárban. A piszkozat mentése továbbra is lehetséges.';

// All explicit publication entry points have the same form binding policy.
// Hidden form nodes remain editable in drafts without a live binding; a
// visible form must point at a published form belonging to the route site.
export function publicationFormIds(document:any,pageId:string,siteId:string=document?.siteId):{ids:string[],error:string|null}{
 try{const registry=admittedAuthoredBreakpointContext(document,pageId,siteId);if(registry)return authoredPublicationFormIds(document.pages[pageId],registry);}catch(cause){return {ids:[],error:cause instanceof Error&&cause.message==='AUTHORED_BREAKPOINTS_UNAVAILABLE'?cause.message:'INVALID_EDITOR_CONTENT'};}
 const formIds=new Set<string>();
 for(const node of Object.values(document.pages[pageId].nodes) as any[]){
  if(node?.type!=='form'||node.visibility===false||['desktop','tablet','mobile'].every(device=>node.visibility?.[device]===false))continue;
  const formId=typeof node.props?.formId==='string'?node.props.formId:'';
  if(!/^[0-9a-f-]{36}$/i.test(formId)||node.props?.formBindingVersion!==1)return {ids:[],error:'FORM_BINDING_REQUIRED'};
  formIds.add(formId);
 }
 return {ids:[...formIds],error:null};
}

export async function validatePublicationForms(db:Env['DB'],siteId:string,document:any,pageId:string):Promise<string|null>{
 const {ids,error}=publicationFormIds(document,pageId,siteId);
 if(error)return error;
 for(const formId of ids){
  const form=await db.prepare("SELECT id FROM forms WHERE id=? AND site_id=? AND status='published' AND published_version IS NOT NULL LIMIT 1").bind(formId,siteId).first<{id:string}>();
  if(!form)return 'FORM_NOT_PUBLISHED';
 }
 return null;
}

/** Must be included in the first conditional INSERT of the atomic publication
 * batch after preflight. The bound JSON array avoids the SQLite bind-count
 * limit for pages using many forms. An empty set needs no forms-table access. */
export function publicationFormCommitGuard(document:any,pageId:string,siteId:string){
 const {ids,error}=publicationFormIds(document,pageId,siteId);
 if(error)throw new Error(error);
 if(!ids.length)return {sql:'',params:[] as string[]};
 return {sql:` AND NOT EXISTS (
   SELECT 1 FROM json_each(?) required_form
   WHERE NOT EXISTS (SELECT 1 FROM forms f WHERE f.id=required_form.value
     AND f.site_id=? AND f.status='published' AND f.published_version IS NOT NULL)
 )`,params:[JSON.stringify(ids),siteId]};
}
