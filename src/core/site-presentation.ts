import type {Env} from '../types/env';
import {createSitePresentation,type SitePresentation} from './domain/contracts';
import {defaultTokens,normalizeTokens} from '../../public/editor-v2/core/design-tokens.js';
import {DEFAULT_SITE_ID} from './site-context';
import {tenantMutationFence} from './auth/tenant-mutation-fence';

export type PresentationDocument={schemaVersion:1;revision:number;draft:SitePresentation;published:SitePresentation|null;history:SitePresentation[]};
export const PRESENTATION_KEY='design-system';
function scoped(env:Env,siteId:string){if(!siteId?.trim())throw new Error('SITE_CONTEXT_INVALID');if(siteId!==DEFAULT_SITE_ID&&env.SITE_SCOPED_SETTINGS_ENABLED!=='enabled')throw new Error('SITE_PRESENTATION_UNAVAILABLE');return env.SITE_SCOPED_SETTINGS_ENABLED==='enabled'}
export function defaultPresentation(siteId:string):PresentationDocument{return {schemaVersion:1,revision:0,draft:{...createSitePresentation(siteId),tokens:defaultTokens()},published:null,history:[]}}
export async function loadPresentation(env:Env,siteId:string):Promise<PresentationDocument>{
  const useScoped=scoped(env,siteId);
  // The actual deployed scoped table allows ONLY key='site'. Keep the
  // presentation in that site-owned object for every scoped site, including
  // SANCI and future non-Creator sites, not in an impossible second key.
  let value:PresentationDocument;
  if(useScoped){
    const row=await env.DB.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id=? AND key='site'").bind(siteId).first<{value_json:string}>();
    if(!row)return defaultPresentation(siteId);
    const settings=JSON.parse(row.value_json);
    if(!settings||typeof settings!=='object'||Array.isArray(settings))throw new Error('SITE_PRESENTATION_INVALID');
    if(!Object.hasOwn(settings,'presentation'))return defaultPresentation(siteId);
    value=settings.presentation;
  }else{
    const row=await env.DB.prepare('SELECT value_json FROM site_settings WHERE key=? LIMIT 1').bind(PRESENTATION_KEY).first<{value_json:string}>();
    if(!row?.value_json)return defaultPresentation(siteId);
    value=JSON.parse(row.value_json);
  }
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('SITE_PRESENTATION_INVALID');
  if(value.schemaVersion!==1||!Number.isInteger(value.revision)||value.revision<0||value.draft?.siteId!==siteId||(value.published&&value.published.siteId!==siteId))throw new Error('SITE_PRESENTATION_INVALID');
  value.draft.tokens=normalizeTokens(value.draft.tokens);if(value.published)value.published.tokens=normalizeTokens(value.published.tokens);
  value.history=Array.isArray(value.history)?value.history.slice(-20):[];
  for(const entry of value.history){if(entry.siteId!==siteId)throw new Error('SITE_PRESENTATION_INVALID');entry.tokens=normalizeTokens(entry.tokens)}return value;
}
export async function savePresentation(env:Env,siteId:string,userId:string,body:{expectedRevision:unknown;tokens:unknown;publish?:unknown;restorePublished?:unknown;restoreRevision?:unknown},writeFence=tenantMutationFence(siteId,userId,'admin',env.SITE_MEMBERSHIP_ENFORCEMENT==='enabled')):Promise<PresentationDocument|null>{
  const useScoped=scoped(env,siteId),expected=body.expectedRevision;
  if(!Number.isInteger(expected)||Number(expected)<0)throw new Error('EXPECTED_REVISION_REQUIRED');
  const current=await loadPresentation(env,siteId);if(current.revision!==expected)return null;
  const source=body.restoreRevision!==undefined?[current.published,...current.history].find(entry=>entry?.revision===body.restoreRevision):current.published;
  if(body.restoreRevision!==undefined&&!source)throw new Error('PRESENTATION_REVISION_NOT_FOUND');
  const tokens=body.restorePublished===true||body.restoreRevision!==undefined?(source?.tokens??defaultTokens()):normalizeTokens(body.tokens);
  const now=new Date().toISOString(),revision=current.revision+1;
  const draft:SitePresentation={...current.draft,tokens,revision,updatedAt:now,status:'draft'};
  const published=body.publish===true?{...draft,status:'published' as const}:current.published;
  const next:PresentationDocument={schemaVersion:1,revision,draft,published,history:[...current.history,current.draft].slice(-20)},json=JSON.stringify(next);
  // Compare-and-swap also covers the first insert; a concurrent writer cannot
  // overwrite a newly-created row with expectedRevision=0.
  const mutation=useScoped?
    env.DB.prepare(`INSERT INTO site_scoped_settings(site_id,key,value_json,updated_at)
      SELECT ?,'site',json_object('presentation',json(?)),CURRENT_TIMESTAMP WHERE
      (?=0 OR EXISTS(SELECT 1 FROM site_scoped_settings WHERE site_id=? AND key='site' AND COALESCE(json_extract(value_json,'$.presentation.revision'),0)=?)) AND ${writeFence.sql}
      ON CONFLICT(site_id,key) DO UPDATE SET value_json=json_set(site_scoped_settings.value_json,'$.presentation',json_extract(excluded.value_json,'$.presentation')),updated_at=CURRENT_TIMESTAMP
      WHERE json_type(site_scoped_settings.value_json)='object' AND COALESCE(json_extract(site_scoped_settings.value_json,'$.presentation.revision'),0)=? AND ${writeFence.sql}`)
      .bind(siteId,json,expected,siteId,expected,...writeFence.args,expected,...writeFence.args):
    env.DB.prepare(`INSERT INTO site_settings(key,value_json,updated_at) SELECT ?,?,CURRENT_TIMESTAMP WHERE (?=0 OR EXISTS(SELECT 1 FROM site_settings WHERE key=? AND json_extract(value_json,'$.revision')=?)) AND ${writeFence.sql} ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP WHERE json_extract(site_settings.value_json,'$.revision')=? AND ${writeFence.sql}`).bind(PRESENTATION_KEY,json,expected,PRESENTATION_KEY,expected,...writeFence.args,expected,...writeFence.args);
  const result=await env.DB.batch([mutation,env.DB.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1 AND ${writeFence.sql}`).bind(crypto.randomUUID(),userId,body.publish===true?'presentation.publish':body.restorePublished===true?'presentation.restore':'presentation.save','site_presentation',siteId,JSON.stringify({revision,published:body.publish===true}),...writeFence.args)]);
  return Number(result[0]?.meta?.changes||0)===1?next:null;
}
