import {error, ok} from './response';
import type {Env} from '../types/env';
import type {EditorLibrarySessionFence} from './auth/editor-library-session-fence';
import {emptyComponentFamilyRegistry,isValidComponentFamilyRegistry,componentFamilyMemberIds,FAMILY_LIMITS,type ComponentFamilyRegistry} from '../../public/editor-v2/core/component-families.js';

const FIELD='$.editorComponentFamilies';
const unavailable=()=>error('COMPONENT_FAMILIES_UNAVAILABLE',503,'A webhely variánscsalád-katalógusa nem érhető el.');
const conflict=()=>error('COMPONENT_FAMILIES_CONFLICT',409,'A variánscsalád-katalógus vagy a tagok közben megváltoztak. Frissítsd a listát.');
const missing=()=>error('COMPONENT_FAMILY_MEMBER_UNAVAILABLE',409,'A variánscsalád egyik tagja nem aktív saját komponens. Távolítsd el vagy állítsd vissza.');
type FamilyRecord={registry:ComponentFamilyRegistry;raw:string|null};
function privateOk(data:unknown){const response=ok(data);response.headers.set('Cache-Control','private, no-store');return response}
async function load(env:Env,siteId:string,fence:EditorLibrarySessionFence):Promise<FamilyRecord|Response>{
 if(env.SITE_SCOPED_SETTINGS_ENABLED!=='enabled')return unavailable();
 const row=await env.DB.prepare(`SELECT json_type(value_json) AS siteType,json_type(value_json,'${FIELD}') AS fieldType,
   json_extract(value_json,'${FIELD}') AS raw FROM site_scoped_settings
   WHERE site_id=? AND key='site' AND ${fence.sql} LIMIT 1`).bind(siteId,...fence.args).first<{siteType:string;fieldType:string|null;raw:unknown}>();
 const denied=await fence.denial();if(denied)return denied;
 if(!row)return {registry:emptyComponentFamilyRegistry(),raw:null};
 if(row.siteType!=='object')return unavailable();
 if(row.fieldType===null&&row.raw===null)return {registry:emptyComponentFamilyRegistry(),raw:null};
 if(row.fieldType!=='object'||typeof row.raw!=='string'||new TextEncoder().encode(row.raw).byteLength>FAMILY_LIMITS.bytes)return unavailable();
 try{const parsed=JSON.parse(row.raw);return isValidComponentFamilyRegistry(parsed)?{registry:parsed,raw:row.raw}:unavailable()}catch{return unavailable()}
}
export async function readComponentFamilies(env:Env,siteId:string,fence:EditorLibrarySessionFence){
 const result=await load(env,siteId,fence);if(result instanceof Response)return result;
 return privateOk({siteId,registry:result.registry});
}
export async function saveComponentFamilies(env:Env,siteId:string,userId:string,fence:EditorLibrarySessionFence,expected:unknown,rawFamilies:unknown){
 if(!Number.isInteger(expected)||Number(expected)<0||Number(expected)>=FAMILY_LIMITS.maxRevision)return error('INVALID_COMPONENT_FAMILIES',400,'Érvénytelen katalógusverzió.');
 const candidate={version:1,revision:Number(expected)+1,families:rawFamilies};
 if(!isValidComponentFamilyRegistry(candidate))return error('INVALID_COMPONENT_FAMILIES',400,'Érvénytelen variánscsalád, kombináció vagy túllépett méretkorlát.');
 const previous=await load(env,siteId,fence);if(previous instanceof Response)return previous;if(previous.registry.revision!==expected)return conflict();
 // An archived/missing pre-existing member is inert. Permit retaining its
 // exact prior identity+tuple while removing other stale members or editing a
 // label; never attach or re-coordinate an unavailable component. Any active
 // reference observed at preflight is rechecked in the atomic SQL write.
 const allIds=componentFamilyMemberIds(candidate);
 const activeRows=await env.DB.prepare(`SELECT c.id FROM editor_components c JOIN json_each(?) ref ON ref.value=c.id
   WHERE c.site_id=? AND c.archived_at IS NULL AND ${fence.sql}`).bind(JSON.stringify(allIds),siteId,...fence.args).all<{id:string}>();
 const memberDenied=await fence.denial();if(memberDenied)return memberDenied;
 const activeIds=new Set(activeRows.results.map(row=>row.id));
 for(const family of candidate.families)for(const member of family.members){
   if(activeIds.has(member.componentId))continue;
   const old=previous.registry.families.find(item=>item.id===family.id)?.members.find(item=>item.componentId===member.componentId);
   if(!old||JSON.stringify(old.coordinates)!==JSON.stringify(member.coordinates))return missing();
 }
 const ids=JSON.stringify(allIds.filter(id=>activeIds.has(id))),json=JSON.stringify(candidate);
 const active=`NOT EXISTS(SELECT 1 FROM json_each(?) ref WHERE NOT EXISTS(
   SELECT 1 FROM editor_components c WHERE c.site_id=? AND c.id=ref.value AND c.archived_at IS NULL))`;
 // The exact previous JSON child (not other site settings) guards concurrent
 // family edits; current active component membership is checked in the same
 // SQL write boundary. Other site JSON properties remain untouched.
 const mutation=env.DB.prepare(`INSERT INTO site_scoped_settings(site_id,key,value_json,updated_at)
   SELECT ?,'site',json_object('editorComponentFamilies',json(?)),CURRENT_TIMESTAMP WHERE
   (? IS NULL OR EXISTS(SELECT 1 FROM site_scoped_settings s WHERE s.site_id=? AND s.key='site' AND json_extract(s.value_json,'${FIELD}') IS ?))
   AND ${active} AND ${fence.sql}
   ON CONFLICT(site_id,key) DO UPDATE SET value_json=json_set(site_scoped_settings.value_json,'${FIELD}',json_extract(excluded.value_json,'${FIELD}')),updated_at=CURRENT_TIMESTAMP
   WHERE json_type(site_scoped_settings.value_json)='object' AND json_extract(site_scoped_settings.value_json,'${FIELD}') IS ?
   AND (json_type(site_scoped_settings.value_json,'${FIELD}') IS NULL OR json_type(site_scoped_settings.value_json,'${FIELD}')='object')
   AND ${active} AND ${fence.sql}`).bind(siteId,json,previous.raw,siteId,previous.raw,ids,siteId,...fence.args,previous.raw,ids,siteId,...fence.args);
 const audit=env.DB.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json)
   SELECT ?,?,?,?,?,? WHERE changes()=1 AND ${fence.sql}`).bind(crypto.randomUUID(),userId,'editor-component.families.save','editor-component-families',siteId,JSON.stringify({siteId,revision:candidate.revision,families:candidate.families.length}),...fence.args);
 const [result]=await env.DB.batch([mutation,audit]);
 const denied=await fence.denial();if(denied)return denied;
 if(Number(result?.meta?.changes||0)!==1){
  const current=await load(env,siteId,fence);if(current instanceof Response)return current;
  if(current.registry.revision!==previous.registry.revision)return conflict();
  const valid=await env.DB.prepare(`SELECT (${active}) AS active WHERE ${fence.sql}`).bind(ids,siteId,...fence.args).first<{active:number}>();
  const finalDenied=await fence.denial();if(finalDenied)return finalDenied;
  return valid?.active===0?missing():conflict();
 }
 return privateOk({siteId,registry:candidate});
}

/** Prepare an exact read-only family admission fence for the existing
 * current-checkpoint response. The final target SELECT binds this fence
 * together with the target snapshot and dependency predicate. */
export async function componentFamilyCheckpointFence(env:Env,siteId:string,fence:EditorLibrarySessionFence,expected:{
 familyId:string;catalogRevision:number;sourceId:string;sourceRevision:number;targetId:string;targetRevision:number
}){
 const result=await load(env,siteId,fence);if(result instanceof Response)return result;
 if(result.registry.revision!==expected.catalogRevision||!result.raw)return conflict();
 const family=result.registry.families.find(f=>f.id===expected.familyId);
 const source=family?.members.find(m=>m.componentId===expected.sourceId),target=family?.members.find(m=>m.componentId===expected.targetId);
 if(!family||!source||!target||expected.sourceId===expected.targetId)return conflict();
 return {
  sql:` AND EXISTS(SELECT 1 FROM site_scoped_settings fs WHERE fs.site_id=? AND fs.key='site' AND json_extract(fs.value_json,'${FIELD}') IS ?)
   AND EXISTS(SELECT 1 FROM editor_components source_master WHERE source_master.site_id=? AND source_master.id=? AND source_master.revision=? AND source_master.archived_at IS NULL)
   AND revision=?`,
  args:[siteId,result.raw,siteId,expected.sourceId,expected.sourceRevision,expected.targetRevision],
  receipt:{familyId:family.id,catalogRevision:result.registry.revision,
   source:{componentId:source.componentId,masterRevision:expected.sourceRevision,coordinates:source.coordinates.map(c=>({axisId:c.axisId,valueId:c.valueId}))},
   target:{componentId:target.componentId,masterRevision:expected.targetRevision,coordinates:target.coordinates.map(c=>({axisId:c.axisId,valueId:c.valueId}))}}
 };
}
