import {error,ok} from './response';
import type {Env} from '../types/env';
import type {EditorLibrarySessionFence} from './auth/editor-library-session-fence';
import {emptyComponentFamilyRegistry,isValidComponentFamilyRegistry,type ComponentFamilyRegistry} from '../../public/editor-v2/core/component-families.js';
import {emptyComponentFamilySlots,isValidComponentFamilySlots,componentFamilySlotBindingOptions,resolveComponentFamilySlotPairs,FAMILY_SLOT_LIMITS,type ComponentFamilySlots,type FamilySlotBinding,type FamilySlot} from '../../public/editor-v2/core/component-family-slots.js';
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
   OR (json_extract(ref.value,'$.kind')='desktop-text-color' AND json_extract(ref.value,'$.field')='desktop-color'
    AND json_extract(ref.value,'$.nodeType') IN ('heading','text','button','link')
    AND json_type(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.desktop.color')='text'
    AND json_extract(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.desktop.color')=json_extract(ref.value,'$.styleValue'))
   OR (json_extract(ref.value,'$.kind')='tablet-text-color' AND json_extract(ref.value,'$.field')='tablet-color'
    AND json_extract(ref.value,'$.nodeType') IN ('heading','text','button','link')
    AND json_type(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.tablet.color')='text'
    AND json_extract(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.tablet.color')=json_extract(ref.value,'$.styleValue'))
   OR (json_extract(ref.value,'$.kind')='mobile-text-color' AND json_extract(ref.value,'$.field')='mobile-color'
    AND json_extract(ref.value,'$.nodeType') IN ('heading','text','button','link')
    AND json_type(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.mobile.color')='text'
    AND json_extract(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.mobile.color')=json_extract(ref.value,'$.styleValue'))
   OR (json_extract(ref.value,'$.kind')='desktop-font-size' AND json_extract(ref.value,'$.field')='desktop-font-size'
    AND json_extract(ref.value,'$.nodeType') IN ('heading','text','button','link')
    AND json_type(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.desktop.fontSize')='text'
    AND json_extract(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.desktop.fontSize')=json_extract(ref.value,'$.styleValue'))
   OR (json_extract(ref.value,'$.kind')='tablet-font-size' AND json_extract(ref.value,'$.field')='tablet-font-size'
    AND json_extract(ref.value,'$.nodeType') IN ('heading','text','button','link')
    AND json_type(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.tablet.fontSize')='text'
    AND json_extract(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.tablet.fontSize')=json_extract(ref.value,'$.styleValue'))
   OR (json_extract(ref.value,'$.kind')='mobile-font-size' AND json_extract(ref.value,'$.field')='mobile-font-size'
    AND json_extract(ref.value,'$.nodeType') IN ('heading','text','button','link')
    AND json_type(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.mobile.fontSize')='text'
    AND json_extract(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.mobile.fontSize')=json_extract(ref.value,'$.styleValue'))
   OR (json_extract(ref.value,'$.kind')='desktop-background-color' AND json_extract(ref.value,'$.field')='desktop-background-color'
    AND json_extract(ref.value,'$.nodeType') IN ('heading','text','button','link')
    AND json_type(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.desktop.backgroundColor')='text'
    AND json_extract(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.desktop.backgroundColor')=json_extract(ref.value,'$.styleValue'))
   OR (json_extract(ref.value,'$.kind')='tablet-background-color' AND json_extract(ref.value,'$.field')='tablet-background-color'
    AND json_extract(ref.value,'$.nodeType') IN ('heading','text','button','link')
    AND json_type(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.tablet.backgroundColor')='text'
    AND json_extract(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.tablet.backgroundColor')=json_extract(ref.value,'$.styleValue'))
   OR (json_extract(ref.value,'$.kind')='mobile-background-color' AND json_extract(ref.value,'$.field')='mobile-background-color'
    AND json_extract(ref.value,'$.nodeType') IN ('heading','text','button','link')
    AND json_type(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.mobile.backgroundColor')='text'
    AND json_extract(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.mobile.backgroundColor')=json_extract(ref.value,'$.styleValue'))
   OR (json_extract(ref.value,'$.kind')='desktop-border-radius' AND json_extract(ref.value,'$.field')='desktop-border-radius'
    AND json_extract(ref.value,'$.nodeType') IN ('heading','text','button','link')
    AND json_type(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.desktop.borderRadius')='text'
    AND json_extract(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.desktop.borderRadius')=json_extract(ref.value,'$.styleValue'))
   OR (json_extract(ref.value,'$.kind')='tablet-border-radius' AND json_extract(ref.value,'$.field')='tablet-border-radius'
    AND json_extract(ref.value,'$.nodeType') IN ('heading','text','button','link')
    AND json_type(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.tablet.borderRadius')='text'
    AND json_extract(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.tablet.borderRadius')=json_extract(ref.value,'$.styleValue'))
   OR (json_extract(ref.value,'$.kind')='mobile-border-radius' AND json_extract(ref.value,'$.field')='mobile-border-radius'
    AND json_extract(ref.value,'$.nodeType') IN ('heading','text','button','link')
    AND json_type(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.mobile.borderRadius')='text'
    AND json_extract(c.component_json,'$.clipboard.nodes.'||json_quote(json_extract(ref.value,'$.nodeId'))||'.responsive.mobile.borderRadius')=json_extract(ref.value,'$.styleValue')))))`;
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
