/* Explicit, browser-local crash recovery. GrapesJS 0.22.6 (BSD-3-Clause)
 * separates storage from the project model; its LocalStorage adapter was
 * reviewed as a lifecycle reference, not copied. This journal adds exact
 * authenticated scope, immutable per-write keys, strict validation and TTL. */
import {assertValidEditorDocument} from './validation.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {validPageLifecycleToken} from './page-lifecycle-token.js?v=20261222-res013-font-registry-v2';
export const LOCAL_DRAFT_PREFIX='sanci9517:editor-local-draft:v1:';
export const LOCAL_DRAFT_TTL_MS=24*60*60*1000;
export const LOCAL_DRAFT_MAX_BYTES=220000;
export const LOCAL_DRAFT_MAX_RECORDS=8;
const fail=code=>({ok:false,code});
const identity=x=>typeof x==='string'&&x.length>0&&x.length<=256&&!/[\x00-\x1f\x7f]/.test(x);
const version=x=>Number.isSafeInteger(x)&&x>=0;
const scopeKey=scope=>LOCAL_DRAFT_PREFIX+encodeURIComponent(JSON.stringify([scope.ownerUserId,scope.siteId,scope.pageId]))+':';
const bytes=value=>new TextEncoder().encode(value).length;
export function localDraftScope(snapshot){
 const ownerUserId=snapshot?.ownerUserId,siteId=snapshot?.page?.document?.siteId,pageId=snapshot?.page?.id;
 if(!identity(ownerUserId)||!identity(siteId)||!identity(pageId)||snapshot.page.document.activePageId!==pageId)return null;
 return {ownerUserId,siteId,pageId};
}
export function sameLocalDraftScope(a,b){return Boolean(a&&b&&a.ownerUserId===b.ownerUserId&&a.siteId===b.siteId&&a.pageId===b.pageId)}
function validScope(scope){return Boolean(scope&&identity(scope.ownerUserId)&&identity(scope.siteId)&&identity(scope.pageId))}
function validateDocument(document,scope){
 if(document?.siteId!==scope.siteId||document?.activePageId!==scope.pageId||Object.keys(document?.pages||{}).length!==1||document.pages[scope.pageId]?.id!==scope.pageId||!version(document.revision)||!version(document.pages[scope.pageId].revision))throw Error('INVALID_SCOPE');
 assertValidEditorDocument(document);
}
function expiry(key){const n=Number(key.slice(key.lastIndexOf(':')+1));return version(n)?n:0}
function keys(storage,now){
 const found=[];
 // Only key names are inspected for expiry/capacity; never read another
 // account's stored document. An expired journal entry cannot be restored.
 for(let index=0;index<storage.length;index++){
  const key=storage.key(index);if(typeof key==='string'&&key.startsWith(LOCAL_DRAFT_PREFIX))found.push(key);
 }
 const live=[];
 for(const key of found){if(expiry(key)<=now)storage.removeItem(key);else live.push(key)}
 return live;
}
function decode(storage,key,scope,now){
 if(!validScope(scope)||typeof key!=='string'||!key.startsWith(scopeKey(scope))||expiry(key)<=now)return null;
 const raw=storage.getItem(key);if(!raw||bytes(raw)>LOCAL_DRAFT_MAX_BYTES)return null;
 try{
  const record=JSON.parse(raw);
  if(record?.format!=='sanci9517-local-draft-v1'||!sameLocalDraftScope(record.scope,scope)||
    !version(record.baseVersion)||!(record.baseParentPageId===null||identity(record.baseParentPageId))||
    (record.baseLifecycleToken!==undefined&&!validPageLifecycleToken(record.baseLifecycleToken))||
    !version(record.updatedAt)||record.updatedAt>now||record.expiresAt!==expiry(key)||record.expiresAt!==record.updatedAt+LOCAL_DRAFT_TTL_MS||
    typeof record.writerId!=='string'||!/^[-a-zA-Z0-9]{1,80}$/.test(record.writerId)||
    !key.startsWith(scopeKey(scope)+record.writerId+':'))return null;
  validateDocument(record.document,scope);
  return {...record,key};
 }catch{return null}
}
/** Revision fields are server/local history counters, not document content. */
export function localDraftContentKey(document){
 if(!document?.pages?.[document.activePageId])return null;
 return JSON.stringify({...document,revision:0,pages:{...document.pages,[document.activePageId]:{...document.pages[document.activePageId],revision:0}}});
}
export function listLocalDrafts(storage,scope,{now=Date.now()}={}){
 if(!validScope(scope))return fail('SCOPE');
 try{
  const records=keys(storage,now).filter(key=>key.startsWith(scopeKey(scope))).map(key=>decode(storage,key,scope,now)).filter(Boolean);
  return {ok:true,records:records.sort((a,b)=>b.updatedAt-a.updatedAt||a.key.localeCompare(b.key))};
 }catch{return fail('STORAGE')}
}
export function readLocalDraft(storage,scope,key,{now=Date.now()}={}){
 try{keys(storage,now);const record=decode(storage,key,scope,now);return record?{ok:true,record}:fail('MISSING')}catch{return fail('STORAGE')}
}
export function writeLocalDraft(storage,{scope,writerId,baseVersion,baseParentPageId,baseLifecycleToken,document,previousKey=null},{now=Date.now(),recordId=()=>crypto.randomUUID()}={}){
 if(!validScope(scope)||typeof writerId!=='string'||!/^[-a-zA-Z0-9]{1,80}$/.test(writerId)||!version(baseVersion)||!(baseParentPageId===null||identity(baseParentPageId))||(baseLifecycleToken!==undefined&&!validPageLifecycleToken(baseLifecycleToken))||!version(now))return fail('SCOPE');
 try{validateDocument(document,scope)}catch{return fail('INVALID')}
 let raw;
 try{raw=JSON.stringify({format:'sanci9517-local-draft-v1',scope,writerId,baseVersion,baseParentPageId,baseLifecycleToken,updatedAt:now,expiresAt:now+LOCAL_DRAFT_TTL_MS,document});if(bytes(raw)>LOCAL_DRAFT_MAX_BYTES)return fail('SIZE')}catch{return fail('INVALID')}
 try{
  const live=keys(storage,now),ownPrefix=scopeKey(scope)+writerId+':',replace=typeof previousKey==='string'&&previousKey.startsWith(ownPrefix)&&live.includes(previousKey);
  if(live.length-(replace?1:0)>=LOCAL_DRAFT_MAX_RECORDS)return fail('CAPACITY');
  const id=recordId();if(typeof id!=='string'||!/^[-a-zA-Z0-9]{1,80}$/.test(id))return fail('STORAGE');
  const key=ownPrefix+id+':'+(now+LOCAL_DRAFT_TTL_MS);
  if(storage.getItem(key)!==null)return fail('STORAGE');
  // New writes always have a unique immutable key. A second tab cannot
  // overwrite or accidentally delete a newer entry from an older writer.
  storage.setItem(key,raw);
  if(replace)storage.removeItem(previousKey);
  return {ok:true,key};
 }catch{return fail('STORAGE')}
}
export function removeLocalDraft(storage,scope,key,{now=Date.now(),expectedContent=null}={}){
 const result=readLocalDraft(storage,scope,key,{now});if(!result.ok)return result;
 if(expectedContent!==null&&localDraftContentKey(result.record.document)!==expectedContent)return fail('MISMATCH');
 try{storage.removeItem(key);return {ok:true}}catch{return fail('STORAGE')}
}
export function localDraftMatchesBase(record,{version,baseParentPageId,baseLifecycleToken}){
 return Boolean(record&&record.baseVersion===version&&record.baseParentPageId===baseParentPageId&&record.baseLifecycleToken===baseLifecycleToken);
}
