import {error,ok} from './response';
import type {Env} from '../types/env';
import type {EditorLibrarySessionFence} from './auth/editor-library-session-fence';
import {emptyComponentFamilyRegistry,isValidComponentFamilyRegistry,type ComponentFamilyRegistry} from '../../public/editor-v2/core/component-families.js';
import {emptyComponentFamilySlots,isValidComponentFamilySlots,componentFamilySlotBindingOptions,resolveComponentFamilySlotPairs,FAMILY_SLOT_LIMITS,type ComponentFamilySlots,type FamilySlotBinding,type FamilySlot} from '../../public/editor-v2/core/component-family-slots.js';
import {isValidComponentFamilyBlueprintV2,planComponentFamilyBlueprintV2Import} from '../../public/editor-v2/core/component-family-blueprint.js';
import {isSafeComponentFamilyHref,isSafeComponentFamilyStyleValue,componentFamilyStyleDescriptor} from '../../public/editor-v2/core/component-family-slot-fields.js';
const FAMILY='$.editorComponentFamilies',SLOTS='$.editorComponentFamilySlots';
const unavailable=()=>error('COMPONENT_FAMILY_SLOTS_UNAVAILABLE',503,'A webhely szöveghely-katalógusa nem érhető el.');
const conflict=()=>error('COMPONENT_FAMILY_SLOTS_CONFLICT',409,'A család, szöveghely vagy mesterverzió időközben változott. Frissítsd a katalógust.');
const invalid=()=>error('INVALID_COMPONENT_FAMILY_SLOTS',400,'Érvénytelen vagy túl nagy szöveghely-katalógus.');
const missing=()=>error('COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE',409,'A megadott mesterverzió vagy szövegmező nem aktív és kompatibilis.');
const privateOk=(data:unknown)=>{const r=ok(data);r.headers.set('Cache-Control','private, no-store');return r};
type Loaded={catalog:ComponentFamilyRegistry;registry:ComponentFamilySlots;familyRaw:string|null;slotRaw:string|null};
async function load(env:Env,siteId:string,fence:EditorLibrarySessionFence):Promise<Loaded|Response>{
 if(env.SITE_SCOPED_SETTINGS_ENABLED!=='enabled')return unavailable();
 const row=await env.DB.prepare(`SELECT json_type(value_json) siteType,json_type(value_json,'${FAMILY}') familyType,json_extract(value_json,'${FAMILY}') familyRaw,
  json_type(value_json,'${SLOTS}') slotType,json_extract(value_json,'${SLOTS}') slotRaw FROM site_scoped_settings WHERE site_id=? AND key='site' AND ${fence.sql} LIMIT 1`).bind(siteId,...fence.args).first<{siteType:string;familyType:string|null;familyRaw:string|null;slotType:string|null;slotRaw:string|null}>();
 const denied=await fence.denial();if(denied)return denied;
 if(!row)return {catalog:emptyComponentFamilyRegistry(),registry:emptyComponentFamilySlots(),familyRaw:null,slotRaw:null};
 if(row.siteType!=='object')return unavailable();
 try{
  if(row.familyType!==null&&row.familyType!=='object'||row.slotType!==null&&row.slotType!=='object')return unavailable();
  if(row.familyRaw!==null&&new TextEncoder().encode(row.familyRaw).byteLength>48000||row.slotRaw!==null&&new TextEncoder().encode(row.slotRaw).byteLength>FAMILY_SLOT_LIMITS.bytes)return unavailable();
  const catalog=row.familyType===null?emptyComponentFamilyRegistry():JSON.parse(row.familyRaw!);
  const registry=row.slotType===null?emptyComponentFamilySlots():JSON.parse(row.slotRaw!);
  if(!isValidComponentFamilyRegistry(catalog)||!isValidComponentFamilySlots(registry))return unavailable();
  return {catalog,registry,familyRaw:row.familyRaw,slotRaw:row.slotRaw};
 }catch{return unavailable()}
}
export async function readComponentFamilySlots(env:Env,siteId:string,fence:EditorLibrarySessionFence){
 const result=await load(env,siteId,fence);if(result instanceof Response)return result;
 return privateOk({siteId,catalog:result.catalog,registry:result.registry});
}
/** V2 transfer creates only a new empty own family and empty typed slot
 * declarations. Both JSON children are replaced in one exact CAS; unrelated
 * settings, old families, masters/history and all page rows remain untouched. */
export async function importComponentFamilyBlueprintV2(env:Env,siteId:string,userId:string,fence:EditorLibrarySessionFence,expectedFamily:unknown,expectedSlots:unknown,blueprint:unknown,newName:unknown,historyGuard:string){
 if(!Number.isSafeInteger(expectedFamily)||Number(expectedFamily)<0||!Number.isSafeInteger(expectedSlots)||Number(expectedSlots)<0||typeof newName!=='string'||!isValidComponentFamilyBlueprintV2(blueprint))return invalid();
 const previous=await load(env,siteId,fence);if(previous instanceof Response)return previous;
 if(previous.catalog.revision!==expectedFamily||previous.registry.revision!==expectedSlots)return conflict();
 let candidate;try{candidate=planComponentFamilyBlueprintV2Import(previous.catalog,previous.registry,blueprint,newName);}catch{return invalid();}
 const fJson=JSON.stringify(candidate.catalog),sJson=JSON.stringify(candidate.registry);
 const mutation=env.DB.prepare(`INSERT INTO site_scoped_settings(site_id,key,value_json,updated_at)
 SELECT ?,'site',json_object('editorComponentFamilies',json(?),'editorComponentFamilySlots',json(?)),CURRENT_TIMESTAMP WHERE
 ((? IS NULL AND ? IS NULL) OR EXISTS(SELECT 1 FROM site_scoped_settings s WHERE s.site_id=? AND s.key='site' AND json_extract(s.value_json,'${FAMILY}') IS ? AND json_extract(s.value_json,'${SLOTS}') IS ?))
 AND ${fence.sql}${historyGuard}
 ON CONFLICT(site_id,key) DO UPDATE SET value_json=json_set(site_scoped_settings.value_json,'${FAMILY}',json_extract(excluded.value_json,'${FAMILY}'),'${SLOTS}',json_extract(excluded.value_json,'${SLOTS}')),updated_at=CURRENT_TIMESTAMP
 WHERE json_type(site_scoped_settings.value_json)='object' AND json_extract(site_scoped_settings.value_json,'${FAMILY}') IS ? AND json_extract(site_scoped_settings.value_json,'${SLOTS}') IS ?
 AND (json_type(site_scoped_settings.value_json,'${FAMILY}') IS NULL OR json_type(site_scoped_settings.value_json,'${FAMILY}')='object')
 AND (json_type(site_scoped_settings.value_json,'${SLOTS}') IS NULL OR json_type(site_scoped_settings.value_json,'${SLOTS}')='object')
 AND ${fence.sql}${historyGuard}`).bind(siteId,fJson,sJson,previous.familyRaw,previous.slotRaw,siteId,previous.familyRaw,previous.slotRaw,...fence.args,previous.familyRaw,previous.slotRaw,...fence.args);
 const audit=env.DB.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1 AND ${fence.sql}`).bind(crypto.randomUUID(),userId,'editor-component.family-blueprint.import','editor-component-families',siteId,JSON.stringify({siteId,familyRevision:candidate.catalog.revision,slotRevision:candidate.registry.revision,slotCount:blueprint.slots.length}),...fence.args);
 const [result]=await env.DB.batch([mutation,audit]);const denied=await fence.denial();if(denied)return denied;
 if(Number(result?.meta?.changes||0)!==1)return conflict();return privateOk({siteId,...candidate});
}
const sameBinding=(a:FamilySlotBinding,b:FamilySlotBinding)=>a.componentId===b.componentId&&a.masterRevision===b.masterRevision&&a.nodeId===b.nodeId&&a.nodeType===b.nodeType&&a.field===b.field;
type Master={id:string;name:string;revision:number;archivedAt:string|null;componentJson:string};
export async function saveComponentFamilySlots(env:Env,siteId:string,userId:string,fence:EditorLibrarySessionFence,expected:unknown,expectedFamily:unknown,families:unknown,historyGuard:string){
 if(!Number.isInteger(expected)||Number(expected)<0||Number(expected)>=FAMILY_SLOT_LIMITS.maxRevision||!Number.isInteger(expectedFamily)||Number(expectedFamily)<0)return invalid();
 const candidate={version:1,revision:Number(expected)+1,families};if(!isValidComponentFamilySlots(candidate))return invalid();
 const previous=await load(env,siteId,fence);if(previous instanceof Response)return previous;
 if(previous.registry.revision!==expected||previous.catalog.revision!==expectedFamily||!previous.familyRaw)return conflict();
 const wanted=Array.from(new Set(candidate.families.flatMap(f=>f.slots.flatMap(s=>s.bindings.map(b=>b.componentId)))));
 const rows=await env.DB.prepare(`SELECT c.id,c.name,c.revision,c.archived_at archivedAt,c.component_json componentJson FROM editor_components c JOIN json_each(?) j ON j.value=c.id
   WHERE c.site_id=? AND c.archived_at IS NULL AND ${fence.sql}`).bind(JSON.stringify(wanted),siteId,...fence.args).all<Master>();
 const denied=await fence.denial();if(denied)return denied;
 const byId=new Map(rows.results.map(r=>[r.id,r])),activeChecks:(FamilySlotBinding&{kind:FamilySlot['kind'];hrefValue?:string;styleValue?:string})[]=[];
 const verified=new Map<string,ReturnType<typeof componentFamilySlotBindingOptions>>();
 for(const family of candidate.families)for(const slot of family.slots){
   const old=previous.registry.families.find(f=>f.familyId===family.familyId)?.slots.find(s=>s.id===slot.id);
   const activeFamily=previous.catalog.families.find(f=>f.id===family.familyId);
   if(!activeFamily&&!old)return missing();
   if(old&&old.kind!==slot.kind)return invalid();
   for(const binding of slot.bindings){
    const row=byId.get(binding.componentId),member=activeFamily?.members.some(m=>m.componentId===binding.componentId);
    let valid=false;
    if(row&&member&&row.revision===binding.masterRevision){
      const key=family.familyId+':'+row.id+':'+row.revision+':'+slot.kind;
      if(!verified.has(key))try{verified.set(key,componentFamilySlotBindingOptions(previous.catalog,family.familyId,{...row,snapshot:JSON.parse(row.componentJson)},siteId,slot.kind));}catch{verified.set(key,[]);}
      valid=verified.get(key)!.some(option=>sameBinding(option,binding));
    }
    if(!valid&&!old?.bindings.some(b=>sameBinding(b,binding)))return missing();
    if(valid){
      const hrefValue=slot.kind==='link-url'?JSON.parse(row!.componentJson).clipboard.nodes[binding.nodeId].props.href:undefined;
      if(slot.kind==='link-url'&&!isSafeComponentFamilyHref(hrefValue))return missing();
      const descriptor=componentFamilyStyleDescriptor(slot.kind);
      const styleValue=descriptor?JSON.parse(row!.componentJson).clipboard.nodes[binding.nodeId].responsive?.[descriptor.scope]?.[descriptor.key]:undefined;
      if(descriptor&&!isSafeComponentFamilyStyleValue(slot.kind,styleValue))return missing();
      activeChecks.push({...binding,kind:slot.kind,...(hrefValue!==undefined?{hrefValue}:{}),...(styleValue!==undefined?{styleValue}:{})});
    }
   }
 }
 // Exact family and slot JSON child CAS, independently of other site fields;
 // immutable master revision + actual field/type rechecked at the SQL write.
 // Static server-authored kind/field/path rows avoid unbounded SQL OR depth.
 // No path can be supplied by request data; the lookup only returns fixed literals.
 const checkSql=`NOT EXISTS(SELECT 1 FROM json_each(?) ref WHERE NOT EXISTS(
  SELECT 1 FROM editor_components c WHERE c.site_id=? AND c.id=json_extract(ref.value,'$.componentId') AND c.revision=json_extract(ref.value,'$.masterRevision') AND c.archived_at IS NULL
  AND json_extract(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.type')=json_extract(ref.value,'$.nodeType')
  AND json_extract(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.metadata.contentVersion')=1
  AND COALESCE(json_extract(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.locked'),0)=0
  AND ((json_extract(ref.value,'$.kind')='plain-text' AND json_extract(ref.value,'$.field')='text'
    AND json_extract(ref.value,'$.nodeType') IN ('heading','text','button','link')
    AND json_type(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.props.text')='text')
   OR (json_extract(ref.value,'$.kind')='link-url' AND json_extract(ref.value,'$.field')='href'
    AND json_extract(ref.value,'$.nodeType') IN ('button','link')
    AND json_type(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.props.href')='text'
    AND json_extract(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.props.href')=json_extract(ref.value,'$.hrefValue')
    AND json_type(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.props.url') IS NULL
    AND json_type(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.props.newWindow') IS NULL
    AND COALESCE(json_extract(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.props.twitchSiteConsentChannel'),'')='')
   OR (EXISTS(
    SELECT 1 FROM json_each('[{"kind":"desktop-text-color","field":"desktop-color","path":".responsive.desktop.color"},{"kind":"desktop-font-size","field":"desktop-font-size","path":".responsive.desktop.fontSize"},{"kind":"desktop-background-color","field":"desktop-background-color","path":".responsive.desktop.backgroundColor"},{"kind":"desktop-border-radius","field":"desktop-border-radius","path":".responsive.desktop.borderRadius"},{"kind":"desktop-border-color","field":"desktop-border-color","path":".responsive.desktop.borderColor"},{"kind":"desktop-border-width","field":"desktop-border-width","path":".responsive.desktop.borderWidth"},{"kind":"desktop-border-style","field":"desktop-border-style","path":".responsive.desktop.borderStyle"},{"kind":"desktop-font-weight","field":"desktop-font-weight","path":".responsive.desktop.fontWeight"},{"kind":"tablet-text-color","field":"tablet-color","path":".responsive.tablet.color"},{"kind":"tablet-font-size","field":"tablet-font-size","path":".responsive.tablet.fontSize"},{"kind":"tablet-background-color","field":"tablet-background-color","path":".responsive.tablet.backgroundColor"},{"kind":"tablet-border-radius","field":"tablet-border-radius","path":".responsive.tablet.borderRadius"},{"kind":"tablet-border-color","field":"tablet-border-color","path":".responsive.tablet.borderColor"},{"kind":"tablet-border-width","field":"tablet-border-width","path":".responsive.tablet.borderWidth"},{"kind":"tablet-border-style","field":"tablet-border-style","path":".responsive.tablet.borderStyle"},{"kind":"tablet-font-weight","field":"tablet-font-weight","path":".responsive.tablet.fontWeight"},{"kind":"mobile-text-color","field":"mobile-color","path":".responsive.mobile.color"},{"kind":"mobile-font-size","field":"mobile-font-size","path":".responsive.mobile.fontSize"},{"kind":"mobile-background-color","field":"mobile-background-color","path":".responsive.mobile.backgroundColor"},{"kind":"mobile-border-radius","field":"mobile-border-radius","path":".responsive.mobile.borderRadius"},{"kind":"mobile-border-color","field":"mobile-border-color","path":".responsive.mobile.borderColor"},{"kind":"mobile-border-width","field":"mobile-border-width","path":".responsive.mobile.borderWidth"},{"kind":"mobile-border-style","field":"mobile-border-style","path":".responsive.mobile.borderStyle"},{"kind":"mobile-font-weight","field":"mobile-font-weight","path":".responsive.mobile.fontWeight"}]') sf
    WHERE json_extract(sf.value,'$.kind')=json_extract(ref.value,'$.kind')
    AND json_extract(sf.value,'$.field')=json_extract(ref.value,'$.field')
    AND (json_extract(ref.value,'$.nodeType') IN ('heading','text','button','link') OR (json_extract(ref.value,'$.nodeType') IN ('section','container','row','columns','flex','grid','stack','group') AND json_extract(sf.value,'$.field') IN ('desktop-background-color','tablet-background-color','mobile-background-color','desktop-border-radius','tablet-border-radius','mobile-border-radius','desktop-border-color','tablet-border-color','mobile-border-color','desktop-border-width','tablet-border-width','mobile-border-width','desktop-border-style','tablet-border-style','mobile-border-style')))
    AND json_type(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||json_extract(sf.value,'$.path'))='text'
    AND json_extract(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||json_extract(sf.value,'$.path'))=json_extract(ref.value,'$.styleValue'))))))`;
 const mutation=env.DB.prepare(`UPDATE site_scoped_settings SET value_json=json_set(value_json,'${SLOTS}',json(?)),updated_at=CURRENT_TIMESTAMP
  WHERE site_id=? AND key='site' AND json_extract(value_json,'${FAMILY}') IS ? AND json_extract(value_json,'${SLOTS}') IS ?
  AND (json_type(value_json,'${SLOTS}') IS NULL OR json_type(value_json,'${SLOTS}')='object')
  AND ${checkSql} AND ${fence.sql}${historyGuard}`).bind(JSON.stringify(candidate),siteId,previous.familyRaw,previous.slotRaw,JSON.stringify(activeChecks),siteId,...fence.args);
 const audit=env.DB.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1 AND ${fence.sql}`).bind(crypto.randomUUID(),userId,'editor-component.family-slots.save','editor-component-family-slots',siteId,JSON.stringify({siteId,revision:candidate.revision}),...fence.args);
 const [result]=await env.DB.batch([mutation,audit]);const postDenied=await fence.denial();if(postDenied)return postDenied;
 if(Number(result?.meta?.changes||0)!==1)return conflict();
 return privateOk({siteId,catalog:previous.catalog,registry:candidate});
}


/** Read-only C2 admission. The route combines this slot-manifest fence with
 * the independently verified active family, source checkpoint and target
 * dependency fence in its final exact target SELECT. */
export async function componentFamilySlotCheckpointFence(env:Env,siteId:string,fence:EditorLibrarySessionFence,expected:{
 familyId:string;catalogRevision:number;slotRevision:number;
 source:{id:string;name:string;revision:number;archivedAt:null;snapshot:unknown};
 target:{id:string;name:string;revision:number;archivedAt:null;snapshot:unknown}
}){
 const result=await load(env,siteId,fence);if(result instanceof Response)return result;
 if(!result.familyRaw||!result.slotRaw||result.catalog.revision!==expected.catalogRevision||result.registry.revision!==expected.slotRevision)return conflict();
 let pairs:ReturnType<typeof resolveComponentFamilySlotPairs>;
 try{pairs=resolveComponentFamilySlotPairs(result.registry,result.catalog,expected.familyId,expected.source,expected.target,siteId);}catch{return missing();}
 if(!pairs.length)return missing();
 return {sql:` AND EXISTS(SELECT 1 FROM site_scoped_settings ss WHERE ss.site_id=? AND ss.key='site' AND json_extract(ss.value_json,'${FAMILY}') IS ? AND json_extract(ss.value_json,'${SLOTS}') IS ?)`,
  args:[siteId,result.familyRaw,result.slotRaw],
  receipt:{familyId:expected.familyId,catalogRevision:expected.catalogRevision,slotRevision:result.registry.revision,pairs}};
}
