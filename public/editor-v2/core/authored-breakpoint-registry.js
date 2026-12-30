/* P2 contract prototype. This is intentionally not wired into the existing
 * Page Model, Editor, Save, Publish, preview or public renderer. Viewport
 * preference presets and functional CSS breakpoints remain separate. */
import {isSafeResponsivePropertyKey} from './responsive.js';

export const AUTHORED_BREAKPOINT_VERSION=1;
export const MAX_AUTHORED_BREAKPOINTS=6;
export const MIN_AUTHORED_BREAKPOINT_WIDTH=240;
export const MAX_AUTHORED_BREAKPOINT_WIDTH=2560;
export const LEGACY_AUTHORED_SCOPE_IDS=Object.freeze(['desktop','tablet','mobile']);
const customId=/^bp_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const controls=/[\p{Cc}\p{Cf}]/u;
const defaultRows=[{id:'desktop',label:'Asztali',maxWidth:null},{id:'tablet',label:'Tablet',maxWidth:900},{id:'mobile',label:'Telefon',maxWidth:700}];
const frozenRegistry=rows=>Object.freeze({version:AUTHORED_BREAKPOINT_VERSION,scopes:Object.freeze(rows.map(row=>Object.freeze({...row})))});
export const DEFAULT_AUTHORED_BREAKPOINTS=frozenRegistry(defaultRows);
const own=(record,key)=>Object.hasOwn(record,key);
const ownData=(value,key)=>{if(!plain(value))return undefined;const descriptor=Object.getOwnPropertyDescriptor(value,key);return descriptor?.enumerable===true&&own(descriptor,'value')?descriptor.value:undefined;};
const plain=value=>Boolean(value&&typeof value==='object'&&!Array.isArray(value)&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null));
const exact=(value,keys)=>plain(value)&&Reflect.ownKeys(value).length===keys.length&&keys.every(key=>own(value,key)&&Object.getOwnPropertyDescriptor(value,key)?.enumerable===true&&own(Object.getOwnPropertyDescriptor(value,key),'value'));
const arrayRows=value=>Array.isArray(value)&&Object.getPrototypeOf(value)===Array.prototype&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,i)=>Object.getOwnPropertyDescriptor(value,String(i))).every(d=>d?.enumerable===true&&own(d,'value'));
const fail=()=>{throw new RangeError('Érvénytelen szerkesztett töréspont-regiszter.');};
const validMaxWidth=value=>Number.isSafeInteger(value)&&value>=MIN_AUTHORED_BREAKPOINT_WIDTH&&value<=MAX_AUTHORED_BREAKPOINT_WIDTH;
const validLabel=value=>typeof value==='string'&&value===value.trim()&&value===value.normalize('NFC')&&Array.from(value).length>=1&&Array.from(value).length<=48&&!controls.test(value);
const compiledRegistries=new WeakSet();
export const isCompiledAuthoredBreakpointRegistry=value=>Boolean(value&&typeof value==='object'&&compiledRegistries.has(value));
const validScalar=value=>typeof value==='string'&&value.trim()!==''||typeof value==='number'&&Number.isFinite(value);

/** Absence alone is legacy compatibility. A present null, unknown version,
 * unsorted/overlapping ranges, inherited/accessor keys, or duplicate IDs and
 * Unicode labels are rejected rather than silently normalized or merged. */
export function parseAuthoredBreakpointRegistry(value){
  if(value===undefined)return DEFAULT_AUTHORED_BREAKPOINTS;
  if(!exact(value,['version','scopes'])||value.version!==AUTHORED_BREAKPOINT_VERSION||!Array.isArray(value.scopes)||value.scopes.length<3||value.scopes.length>MAX_AUTHORED_BREAKPOINTS||!arrayRows(value.scopes))return fail();
  const ids=new Set(),labels=new Set(),result=[];let previous=Infinity;
  for(let i=0;i<value.scopes.length;i++){
    const scope=value.scopes[i];if(!exact(scope,['id','label','maxWidth'])||typeof scope.id!=='string'||!LEGACY_AUTHORED_SCOPE_IDS.includes(scope.id)&&!customId.test(scope.id)||!validLabel(scope.label))return fail();
    const label=scope.label.toLowerCase();if(ids.has(scope.id)||labels.has(label))return fail();
    if(i===0?scope.maxWidth!==null:!validMaxWidth(scope.maxWidth)||scope.maxWidth>=previous)return fail();
    ids.add(scope.id);labels.add(label);if(i>0)previous=scope.maxWidth;result.push({id:scope.id,label:scope.label,maxWidth:scope.maxWidth});
  }
  const order=result.map(scope=>scope.id),desktop=order.indexOf('desktop'),tablet=order.indexOf('tablet'),mobile=order.indexOf('mobile');
  if(desktop<0||tablet<=desktop||mobile<=tablet)return fail();
  return frozenRegistry(result);
}

/** UUID-derived identity is deliberately independent of label and width.
 * Callers generate it once on explicit creation, may not reuse a removed
 * ID, and must persist it unchanged across rename/boundary edits. */
export function authoredBreakpointId(randomId){
  if(typeof randomId!=='string')return null;const id='bp_'+randomId;return customId.test(id)?id:null;
}

/** Compile once per exact saved Page Model revision (future integration), not
 * once per node. Desktop remains the cascade base even when a wide optional
 * scope precedes it. Smaller and larger authored branches never inherit from
 * the opposite side of the base. The legacy viewport mapper stays untouched. */
export function compileAuthoredBreakpointRegistry(input){
  const registry=parseAuthoredBreakpointRegistry(input),scopes=registry.scopes,ids=Object.freeze(scopes.map(scope=>scope.id)),index=new Map(ids.map((id,i)=>[id,i])),desktop=index.get('desktop');
  const known=id=>typeof id==='string'&&index.has(id);
  function scopeForWidth(width){
    if(typeof width!=='number'||!Number.isFinite(width)||width<0)return null;
    for(let i=scopes.length-1;i>0;i--)if(width<=scopes[i].maxWidth)return scopes[i].id;
    return scopes[0].id;
  }
  function cascadeForScope(id){
    if(!known(id))return Object.freeze([]);const start=index.get(id),step=start<desktop?1:-1,result=[id];
    for(let i=start;i!==desktop;){i+=step;result.push(scopes[i].id);}
    return Object.freeze(result);
  }
  // Visibility is independently authored per legacy device, not a responsive
  // style cascade. A missing custom flag uses its corresponding legacy scope
  // to avoid revealing an element hidden in the old device range.
  function legacyScopeForScope(id){
    if(!known(id))return null;if(LEGACY_AUTHORED_SCOPE_IDS.includes(id))return id;
    const start=index.get(id);if(start<desktop)return 'desktop';
    for(let i=start-1;i>=desktop;i--)if(LEGACY_AUTHORED_SCOPE_IDS.includes(scopes[i].id))return scopes[i].id;
    return 'desktop';
  }
  function resolveResponsiveValue(responsive,property,id){
    if(!known(id)||!isSafeResponsivePropertyKey(property)||!plain(responsive))return {value:undefined,source:null,inherited:false};
    for(const source of cascadeForScope(id)){
      const values=ownData(responsive,source),value=ownData(values,property);if(validScalar(value))return {value,source,inherited:source!==id};
    }
    return {value:undefined,source:null,inherited:false};
  }
  function resolveVisibility(visibility,id){
    if(!known(id))return {visible:false,source:null,inherited:false};
    if(visibility===false)return {visible:false,source:'legacy-node',inherited:false};
    const explicit=ownData(visibility,id);if(typeof explicit==='boolean')return {visible:explicit,source:id,inherited:false};
    const legacy=legacyScopeForScope(id),fallback=ownData(visibility,legacy);
    if(typeof fallback==='boolean')return {visible:fallback,source:legacy,inherited:legacy!==id};
    return {visible:true,source:null,inherited:false};
  }
  // Save/Publish consumers must validate the typed property contract in
  // addition to this shape. These validators reject unknown or malformed
  // scope data as opposed to the defensive resolver's legacy fallback.
  function isValidResponsiveMap(value){
    if(!plain(value))return false;
    for(const scope of Reflect.ownKeys(value)){
      if(!known(scope)||Object.getOwnPropertyDescriptor(value,scope)?.enumerable!==true||!own(Object.getOwnPropertyDescriptor(value,scope),'value')||!plain(value[scope]))return false;
      for(const field of Reflect.ownKeys(value[scope]))if(!isSafeResponsivePropertyKey(field)||Object.getOwnPropertyDescriptor(value[scope],field)?.enumerable!==true||!own(Object.getOwnPropertyDescriptor(value[scope],field),'value')||!validScalar(value[scope][field]))return false;
    }
    return true;
  }
  function isValidVisibilityMap(value){
    if(value===false)return true;
    return plain(value)&&Reflect.ownKeys(value).every(id=>known(id)&&Object.getOwnPropertyDescriptor(value,id)?.enumerable===true&&own(Object.getOwnPropertyDescriptor(value,id),'value')&&typeof value[id]==='boolean');
  }
  const compiled=Object.freeze({registry,ids,scopeForWidth,cascadeForScope,legacyScopeForScope,resolveResponsiveValue,resolveVisibility,isValidResponsiveMap,isValidVisibilityMap});compiledRegistries.add(compiled);return compiled;
}

/** Transfer preflight only. Labels are display metadata, not scope identity.
 * Same ID with another threshold is incompatible just like a missing scope.
 * No silent conversion, override removal, or Page Model mutation here. */
export function compareAuthoredBreakpointRegistries(before,after){
  const previous=parseAuthoredBreakpointRegistry(before),next=parseAuthoredBreakpointRegistry(after);
  const from=new Map(previous.scopes.map(scope=>[scope.id,scope])),to=new Map(next.scopes.map(scope=>[scope.id,scope]));
  const added=next.scopes.filter(scope=>!from.has(scope.id)).map(scope=>scope.id),removed=previous.scopes.filter(scope=>!to.has(scope.id)).map(scope=>scope.id);
  const changedBounds=next.scopes.filter(scope=>from.has(scope.id)&&scope.maxWidth!==from.get(scope.id).maxWidth).map(scope=>({id:scope.id,before:from.get(scope.id).maxWidth,after:scope.maxWidth}));
  const renamed=next.scopes.filter(scope=>from.has(scope.id)&&scope.label!==from.get(scope.id).label).map(scope=>({id:scope.id,before:from.get(scope.id).label,after:scope.label}));
  return {added,removed,changedBounds,renamed,compatibleForTransfer:added.length===0&&removed.length===0&&changedBounds.length===0};
}
