// Per-user shortcut identifiers only. No site/page/node ID, property value,
// or duplicate property store belongs in this preference contract.
export const MAX_INSPECTOR_FAVORITES=32;
export const MAX_INSPECTOR_RECENTS=12;
const propertyIdPattern=/^[a-z][A-Za-z0-9._-]{0,95}$/u;
export function isInspectorPropertyId(id,isKnown){return typeof id==='string'&&propertyIdPattern.test(id)&&typeof isKnown==='function'&&isKnown(id)===true}
export function normalizeInspectorPropertyIds(value,limit,isKnown){
 if(!Array.isArray(value)||!Number.isInteger(limit)||limit<1)return [];
 const result=[];
 for(const id of value){if(!isInspectorPropertyId(id,isKnown)||result.includes(id))continue;result.push(id);if(result.length===limit)break}
 return result;
}
export function isValidInspectorPropertyIds(value,limit,isKnown){return Array.isArray(value)&&value.length<=limit&&value.every(id=>isInspectorPropertyId(id,isKnown))&&new Set(value).size===value.length}
export function toggleInspectorFavorite(value,id,isKnown){
 const current=normalizeInspectorPropertyIds(value,MAX_INSPECTOR_FAVORITES,isKnown);
 if(!isInspectorPropertyId(id,isKnown))return {ids:current,changed:false,full:false};
 if(current.includes(id))return {ids:current.filter(x=>x!==id),changed:true,full:false};
 if(current.length===MAX_INSPECTOR_FAVORITES)return {ids:current,changed:false,full:true};
 return {ids:[...current,id],changed:true,full:false};
}
export function recordInspectorRecent(value,id,isKnown){
 const current=normalizeInspectorPropertyIds(value,MAX_INSPECTOR_RECENTS,isKnown);
 if(!isInspectorPropertyId(id,isKnown)||current[0]===id)return current;
 return [id,...current.filter(x=>x!==id)].slice(0,MAX_INSPECTOR_RECENTS);
}
