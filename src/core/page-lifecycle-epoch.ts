import {error} from './response';
import type {Env} from '../types/env';

// Private exact-key control records, not presentation settings or grants.
// A page epoch follows its incarnation; a separate list epoch serializes
// structural list intent without unnecessarily blocking unrelated Saves.
const PAGE_PREFIX='editor-page-epoch:v1:';
const LIST_PREFIX='editor-page-list-epoch:v1:';
export const pageEpochKey=(siteId:string,pageId:string)=>PAGE_PREFIX+siteId+':'+pageId;
export const listEpochKey=(siteId:string)=>LIST_PREFIX+siteId;
export const INITIAL_PAGE_EPOCH='initial';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
export const validPageEpoch=(value:unknown):value is string=>typeof value==='string'&&(value===INITIAL_PAGE_EPOCH||UUID.test(value));
export const newPageEpoch=()=>crypto.randomUUID();
function rawEpoch(token:string):string|null{return token===INITIAL_PAGE_EPOCH?null:JSON.stringify(token);}
// Corrupt persisted values never map to the baseline.
export function parsePageEpoch(raw:unknown):string|null{
 if(raw===null)return INITIAL_PAGE_EPOCH;
 if(typeof raw!=='string'||raw.length!==38)return null;
 try{const parsed=JSON.parse(raw);return typeof parsed==='string'&&UUID.test(parsed)&&JSON.stringify(parsed)===raw?parsed:null;}catch{return null;}
}
export function validatePageEpochInput(value:unknown,required=true):Response|null{
 if(value===undefined)return required?error('EXPECTED_LIFECYCLE_TOKEN_REQUIRED',428,'Töltsd újra az oldalt vagy oldallistát a művelet előtt.'):null;
 return validPageEpoch(value)?null:error('INVALID_LIFECYCLE_TOKEN',400);
}
export const epochConflict=()=>error('REVISION_CONFLICT',409,'Az oldal vagy az oldallista időközben módosult. Töltsd újra.');
export const epochUnavailable=()=>error('PAGE_LIFECYCLE_UNAVAILABLE',503,'Az oldal életciklusa nem ellenőrizhető.');
export function observeEpoch(raw:unknown,expected:unknown):Response|null{
 const bad=validatePageEpochInput(expected);if(bad)return bad;
 const current=parsePageEpoch(raw);if(current===null)return epochUnavailable();
 return current===expected?null:epochConflict();
}
export function pageEpochSelect(alias:string):string{return `(SELECT value_json FROM site_settings WHERE key=('${PAGE_PREFIX}' || ${alias}.site_id || ':' || ${alias}.id))`;}
export function listEpochSelect(siteExpression:string):string{return `(SELECT value_json FROM site_settings WHERE key=('${LIST_PREFIX}' || ${siteExpression}))`;}
export function epochFence(key:string,expected:string){return {sql:'(SELECT value_json FROM site_settings WHERE key=?) IS ?',args:[key,rawEpoch(expected)]};}
// Must be in the same D1 batch, immediately after a guarded mutation/audit,
// or guarded by the unique successful revision/audit ID. No standalone writes.
export function rotateEpoch(env:Env,key:string,token:string,guard={sql:'changes()=1',args:[] as string[]}):D1PreparedStatement{
 return env.DB.prepare(`INSERT INTO site_settings (key,value_json,updated_at) SELECT ?,?,CURRENT_TIMESTAMP WHERE ${guard.sql}
 ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP`).bind(key,JSON.stringify(token),...guard.args);
}
export async function readEpoch(env:Env,key:string):Promise<string|null>{
 const row=await env.DB.prepare('SELECT value_json FROM site_settings WHERE key=? LIMIT 1').bind(key).first<{value_json:string}>();return parsePageEpoch(row?row.value_json:null);
}
