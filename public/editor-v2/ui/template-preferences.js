export const MAX_EDITOR_TEMPLATE_FAVORITES=64;
export const MAX_RECENT_EDITOR_TEMPLATES=12;
const VALID_TEMPLATE_PREFERENCE_ID=/^(?:factory|saved):[A-Za-z0-9][A-Za-z0-9._:-]{0,191}$/u;

export function templatePreferenceId(template){
 if(!template||typeof template.id!=='string')return null;
 const key=template.id.startsWith('saved:')?template.id:`factory:${template.id}`;
 return VALID_TEMPLATE_PREFERENCE_ID.test(key)?key:null;
}

export function normalizeTemplatePreferenceIds(value,limit=MAX_EDITOR_TEMPLATE_FAVORITES){
 if(!Array.isArray(value))return [];
 const max=Math.max(0,Math.min(MAX_EDITOR_TEMPLATE_FAVORITES,Math.trunc(Number(limit)||0))),result=[],seen=new Set();
 if(!max)return result;
 for(const item of value){
  if(typeof item!=='string'||!VALID_TEMPLATE_PREFERENCE_ID.test(item)||seen.has(item))continue;
  seen.add(item);result.push(item);if(result.length>=max)break;
 }
 return result;
}

export function toggleTemplatePreferenceId(values,id,{limit=MAX_EDITOR_TEMPLATE_FAVORITES}={}){
 const current=normalizeTemplatePreferenceIds(values,limit);if(!id||!VALID_TEMPLATE_PREFERENCE_ID.test(id))return current;
 const max=Math.max(0,Math.min(MAX_EDITOR_TEMPLATE_FAVORITES,Math.trunc(Number(limit)||0)));if(!max)return [];
 return current.includes(id)?current.filter(item=>item!==id):[...current,id].slice(-max);
}

export function rememberTemplatePreferenceId(values,id,limit=MAX_RECENT_EDITOR_TEMPLATES){
 if(!id||!VALID_TEMPLATE_PREFERENCE_ID.test(id))return normalizeTemplatePreferenceIds(values,limit);
 return [id,...normalizeTemplatePreferenceIds(values,limit).filter(item=>item!==id)].slice(0,Math.max(0,Math.min(limit,MAX_RECENT_EDITOR_TEMPLATES)));
}
