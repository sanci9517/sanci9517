import {isCompiledAuthoredBreakpointRegistry} from './authored-breakpoint-registry.js';
import {isKnownMotionEntryName,isMotionEntryAllowed} from './motion-capabilities.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&yts=L';
import { listProperties, STRICT_DESIGN_STYLE_KEYS, isAllowlistedDesignControlStyle } from './property-registry.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import { normalizeInspectorValue } from './property-values.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-bounds=v1&authored-breakpoints=v1';

const SCOPES = new Set(['style', 'desktop', 'tablet', 'mobile']);
const scopeSet=registry=>registry===undefined?SCOPES:isCompiledAuthoredBreakpointRegistry(registry)?new Set(['style',...registry.ids]):null;
const hasAuthoredStyleScope=node=>Object.keys(node?.responsive||{}).some(scope=>scope.startsWith('bp_'));
const CONTRACT_KEY = 'inspectorStyleContract';

function propertyFor(node, key) {
  return listProperties({nodeType:node?.type}).find(property => property.responsive && property.key === key) ?? null;
}

/** Record only style fields explicitly written through an Inspector command. */
export function trackInspectorStylePatch(node, scope, patch,registry) {
  const scopes=scopeSet(registry);if(registry!==undefined&&(!scopes||!scopes.has(scope)))throw Error('Érvénytelen szerkesztett töréspont.');
  if (!node || !scopes?.has(scope) || !patch || typeof patch !== 'object') return;
  const prior=node.metadata?.[CONTRACT_KEY];
  const fields=new Set(prior?.version===1&&Array.isArray(prior.fields)?prior.fields:[]);
  for (const [key,value] of Object.entries(patch)) {
    if (!propertyFor(node,key)) continue;
    const field=`${scope}:${key}`;
    if (value===undefined || value===null || value==='') fields.delete(field);
    else fields.add(field);
  }
  const metadata={...(node.metadata||{})};
  if (fields.size) metadata[CONTRACT_KEY]={version:1,fields:[...fields].sort()};
  else delete metadata[CONTRACT_KEY];
  node.metadata=metadata;
}

/** New design controls have no legacy untyped definition. */
export function validateDesignControlStyles(node,registry) {
  const scopes=scopeSet(registry);if(!scopes||registry===undefined&&hasAuthoredStyleScope(node))return false;
  if(registry!==undefined){
    if(!registry.isValidResponsiveMap(node?.responsive))return false;
    // Every newly authored custom scope field is typed even if a forged model
    // omits its Inspector tracking marker. Legacy fields keep their adapter.
    for(const id of registry.ids){if(SCOPES.has(id))continue;
      for(const [key,value] of Object.entries(node.responsive?.[id]||{})){
        const property=propertyFor(node,key);if(!property)return false;
        try{if(normalizeInspectorValue(property,value)!==String(value).trim())return false;}catch{return false;}
      }
    }
  }
  for(const scope of [node?.style,...[...scopes].filter(id=>id!=='style').map(id=>node?.responsive?.[id])]){
    if(!scope||typeof scope!=='object')continue;
    if(isKnownMotionEntryName(scope.animationName)&&!isMotionEntryAllowed(node?.type,scope.animationName))return false;
    for(const key of STRICT_DESIGN_STYLE_KEYS)if(Object.hasOwn(scope,key)&&!isAllowlistedDesignControlStyle(key,scope[key],node?.type))return false;
  }
  return true;
}

/** Validate the fields this Editor version authored, leaving legacy styles readable. */
export function validateInspectorStyleContract(node,registry) {
  const scopes=scopeSet(registry);if(!scopes||!validateDesignControlStyles(node,registry))return false;
  const contract=node?.metadata?.[CONTRACT_KEY];
  if (contract===undefined) return true;
  // Each registered responsive key may be authored independently at all four
  // scopes. A fixed historical cap can reject a fully valid modern Inspector.
  const allowedKeys=new Set(listProperties({nodeType:node?.type}).filter(property=>property.responsive).map(property=>property.key));
  if (!contract || contract.version!==1 || !Array.isArray(contract.fields) || contract.fields.length>allowedKeys.size*scopes.size) return false;
  const seen=new Set();
  for (const field of contract.fields) {
    if (typeof field!=='string') return false;
    const separator=field.indexOf(':');
    if (separator<1) return false;
    const scope=field.slice(0,separator),key=field.slice(separator+1);
    if (!scopes.has(scope) || !key || seen.has(field)) return false;
    seen.add(field);
    const property=propertyFor(node,key);
    if (!property) return false;
    const values=scope==='style'?node.style:node.responsive?.[scope];
    if(!values||typeof values!=='object'||Array.isArray(values)||!Object.hasOwn(values,key))return false;
    const value=values[key];
    if (value===undefined || value===null || value==='') return false;
    try {
      if (normalizeInspectorValue(property,value)!==String(value).trim()) return false;
    } catch {
      return false;
    }
  }
  return true;
}
