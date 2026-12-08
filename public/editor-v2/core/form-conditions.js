// Shared data-only conditional visibility. Legacy v2–v13 equality descriptors stay intact.
export const MULTIPLE_FORM_CONDITIONS_SCHEMA_VERSION=13;
export const NEGATED_FORM_CONDITIONS_SCHEMA_VERSION=14;
export const MAX_FORM_CONDITION_RULES=4;
const record=value=>Boolean(value)&&typeof value==='object'&&!Array.isArray(value);
const only=(value,keys)=>Object.keys(value).every(key=>keys.includes(key));
const fieldId=/^[a-z][a-z0-9_-]{0,39}$/;
const sourceTypes=['select','radio','checkbox','checkbox_group'];
export const hasFormCondition=field=>field?.condition!==undefined||field?.conditionGroup!==undefined;
export function formConditionRules(field){
 if(field?.conditionGroup!==undefined)return Array.isArray(field.conditionGroup?.rules)?field.conditionGroup.rules:[];
 return field?.condition!==undefined?[field.condition]:[];
}
export const validFormConditionSource=(field,source)=>Boolean(source&&source!==field&&source.id!==field.id&&!hasFormCondition(source)&&sourceTypes.includes(source.type));
export const canNegateFormCondition=source=>['select','radio','checkbox_group'].includes(source?.type);
export const validFormConditionValue=(source,value)=>source?.type==='checkbox'?typeof value==='boolean':typeof value==='string'&&Array.isArray(source?.options)&&source.options.includes(value);
export function getFormFieldConditionError(definition,field){
 if(!hasFormCondition(field))return null;
 const fail=code=>({fieldId:field.id,code});
 const group=field.conditionGroup;
 if(group!==undefined){
  if(!Number.isInteger(definition.schemaVersion)||definition.schemaVersion<MULTIPLE_FORM_CONDITIONS_SCHEMA_VERSION)return fail('FORM_MULTIPLE_CONDITIONS_SCHEMA_VERSION_REQUIRED');
  if(field.condition!==undefined||!record(group)||!only(group,['mode','rules'])||!['all','any'].includes(group.mode)||!Array.isArray(group.rules)||group.rules.length<2||group.rules.length>MAX_FORM_CONDITION_RULES)return fail('INVALID_FORM_FIELD_CONDITION_GROUP');
 }else if(!Number.isInteger(definition.schemaVersion)||definition.schemaVersion<2)return fail('INVALID_FORM_FIELD_CONDITION');
 const seen=new Set();
 for(const rule of formConditionRules(field)){
  if(!record(rule)||!only(rule,['fieldId','equals','operator'])||typeof rule.fieldId!=='string'||!fieldId.test(rule.fieldId))return fail('INVALID_FORM_FIELD_CONDITION');
  const sources=definition.fields.filter(candidate=>candidate?.id===rule.fieldId),source=sources[0];
  if(sources.length!==1||!validFormConditionSource(field,source))return fail('INVALID_FORM_CONDITION_SOURCE');
  if(!validFormConditionValue(source,rule.equals))return fail('INVALID_FORM_CONDITION_VALUE');
  if(Object.hasOwn(rule,'operator')){
   if(rule.operator!=='not_equals')return fail('INVALID_FORM_CONDITION_OPERATOR');
   if(definition.schemaVersion<NEGATED_FORM_CONDITIONS_SCHEMA_VERSION)return fail('FORM_NEGATED_CONDITIONS_SCHEMA_VERSION_REQUIRED');
   if(!canNegateFormCondition(source))return fail('INVALID_FORM_CONDITION_OPERATOR');
  }
  const key=JSON.stringify([rule.fieldId,rule.equals,rule.operator??'equals']);
  if(seen.has(key))return fail('DUPLICATE_FORM_CONDITION_RULE');
  seen.add(key);
 }
 return null;
}
export function getFormConditionError(definition){
 if(!Array.isArray(definition?.fields))return null;
 for(const field of definition.fields){const error=getFormFieldConditionError(definition,field);if(error)return error;}
 return null;
}
export function evaluateFormFieldVisibility(definition,field,getSourceValue){
 if(!hasFormCondition(field))return true;
 if(!Array.isArray(definition?.fields)||getFormFieldConditionError(definition,field))return false;
 const matches=formConditionRules(field).map(rule=>{
  const source=definition.fields.find(candidate=>candidate.id===rule.fieldId),value=getSourceValue(source);
  // A negative predicate is not the negation of the legacy Boolean matcher:
  // an unknown/malformed choice must never become true just because it differs.
  if(rule.operator==='not_equals'){
   if(source.type==='checkbox_group'){
    // An absent optional multi-choice value represents the empty selection,
    // just as an unchecked group does in the public form. Invalid values hide.
    const selected=value===undefined?[]:value;
    if(!Array.isArray(selected)||selected.length>20||selected.some(item=>typeof item!=='string'))return false;
    const normalized=selected.map(item=>item.trim());
    if(new Set(normalized).size!==normalized.length||normalized.some(item=>!source.options.includes(item))||(source.required&&normalized.length===0))return false;
    return !normalized.includes(rule.equals);
   }
   const normalized=typeof value==='string'?value.trim():'';
   return source.options.includes(normalized)&&normalized!==rule.equals;
  }
  if(source.type==='checkbox_group')return Array.isArray(value)&&value.some(item=>typeof item==='string'&&item.trim()===rule.equals);
  if(source.type==='select'||source.type==='radio')return typeof value==='string'&&value.trim()===rule.equals;
  return (value===undefined?false:value)===rule.equals;
 });
 return field.conditionGroup?.mode==='any'?matches.some(Boolean):matches.every(Boolean);
}
export function formFieldDependsOn(field,ids){return formConditionRules(field).some(rule=>ids.has(rule?.fieldId));}
export function clearFormFieldCondition(field){delete field.condition;delete field.conditionGroup;}
export function remapFormFieldConditions(field,remap){for(const rule of formConditionRules(field))if(rule&&remap.has(rule.fieldId))rule.fieldId=remap.get(rule.fieldId);}
