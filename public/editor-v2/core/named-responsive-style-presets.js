// Named, portable *different* appearances across target breakpoints. This is
// independent of current-scope presets and the site-bound style clipboard.
// Stored scope signatures contain semantic kind and width, never site IDs,
// custom breakpoint IDs, labels, node IDs or resource references.
import {portableStyleSnapshot,planNamedStylePreset} from './named-style-presets.js?v=20261230-named-style-presets-v1&transfer=v1&multi=v1&all-scopes=v1';
export const NAMED_RESPONSIVE_STYLE_LIMITS=Object.freeze({count:8,bytes:6000,maxScopes:6,labelLength:60,maxEntries:64});
const limits=NAMED_RESPONSIVE_STYLE_LIMITS;
const kinds=['desktop','tablet','mobile','custom'];
const customId=/^bp_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const exact=(v,k)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Reflect.ownKeys(v).length===k.length&&k.every(key=>Object.hasOwn(v,key)&&Object.hasOwn(Object.getOwnPropertyDescriptor(v,key),'value'));
const strictArray=(v,max)=>Array.isArray(v)&&v.length<=max&&Reflect.ownKeys(v).length===v.length+1&&Array.from({length:v.length},(_,i)=>Object.hasOwn(v,String(i))&&Object.hasOwn(Object.getOwnPropertyDescriptor(v,String(i)),'value')).every(Boolean);
const labelKey=v=>v.normalize('NFKC').toLowerCase();
const validLabel=v=>typeof v==='string'&&v===v.trim()&&v.length>0&&v.length<=limits.labelLength&&!/[\u0000-\u001f\u007f]/u.test(v);
const fingerprint=e=>JSON.stringify([e.id,e.key,e.value]);
function validSignature(scopes){
 if(!strictArray(scopes,limits.maxScopes)||scopes.length<3)return false;
 let width=Infinity;const legacy=[];
 for(const [index,s] of scopes.entries()){
  if(!exact(s,['kind','maxWidth'])||!kinds.includes(s.kind)|| (index===0?s.maxWidth!==null:(!Number.isSafeInteger(s.maxWidth)||s.maxWidth<240||s.maxWidth>2560||s.maxWidth>=width)))return false;
  if(s.kind!=='custom')legacy.push(s.kind);
  if(index>0)width=s.maxWidth;
 }
 return JSON.stringify(legacy)===JSON.stringify(kinds.slice(0,3));
}
export function responsiveAppearanceScopeSignature(scopes){
 if(!Array.isArray(scopes)||new Set(scopes.map(s=>s.id)).size!==scopes.length)throw Error('Érvénytelen szerkesztett töréspontok.');
 const signature=scopes.map(s=>({kind:kinds.slice(0,3).includes(s.id)?s.id:customId.test(s.id)?'custom':null,maxWidth:s.maxWidth}));
 if(!validSignature(signature))throw Error('Érvénytelen szerkesztett töréspontok.');return signature;
}
function entriesValid(entries,contract){
 if(!strictArray(entries,limits.maxEntries))return false;
 const portable=portableStyleSnapshot(entries,contract);
 return portable.skipped.length===0&&portable.entries.length===entries.length;
}
export function createResponsiveAppearanceSnapshot(scopes,contract){
 const signature=responsiveAppearanceScopeSignature(scopes),portables=scopes.map(s=>portableStyleSnapshot(s.entries,contract));
 if(portables.some(p=>!p.entries.length))throw Error('Minden törésponton szükséges legalább egy hordozható megjelenési mező.');
 const rest=portables.slice(1).map(p=>new Set(p.entries.map(fingerprint)));
 const shared=portables[0].entries.filter(e=>rest.every(set=>set.has(fingerprint(e)))),common=new Set(shared.map(e=>e.key));
 const snapshots=signature.map((s,i)=>({...s,entries:portables[i].entries.filter(e=>!common.has(e.key))}));
 return {shared,scopes:snapshots,skipped:portables.reduce((sum,p)=>sum+p.skipped.length,0)};
}
function validItem(item,contract){
 if(!exact(item,['id','label','version','shared','scopes'])||item.version!==1||typeof item.id!=='string'||!/^responsive-style-[a-z0-9][a-z0-9-]{0,47}$/.test(item.id)||!validLabel(item.label)||!entriesValid(item.shared,contract)||!strictArray(item.scopes,limits.maxScopes))return false;
 if(!item.scopes.every(s=>exact(s,['kind','maxWidth','entries'])))return false;
 if(!validSignature(item.scopes.map(s=>({kind:s.kind,maxWidth:s.maxWidth}))))return false;
 const common=new Set(item.shared.map(e=>e.key));
 return item.scopes.every(s=>entriesValid(s.entries,contract)&&s.entries.every(e=>!common.has(e.key))&&item.shared.length+s.entries.length>0&&item.shared.length+s.entries.length<=limits.maxEntries);
}
export function isValidNamedResponsiveStylePresets(items,contract){
 if(!strictArray(items,limits.count))return false;
 const ids=new Set(),labels=new Set();
 try{for(const item of items){if(!validItem(item,contract)||ids.has(item.id)||labels.has(labelKey(item.label)))return false;ids.add(item.id);labels.add(labelKey(item.label))}
 return new TextEncoder().encode(JSON.stringify(items)).byteLength<=limits.bytes;}catch{return false}
}
export const normalizeNamedResponsiveStylePresets=(items,contract)=>isValidNamedResponsiveStylePresets(items,contract)?structuredClone(items):[];
function validate(items,contract){if(!isValidNamedResponsiveStylePresets(items,contract))throw Error('Érvénytelen többnézetes megjelenésminta, névütközés vagy könyvtárkorlát.');return items}
export function editNamedResponsiveStylePresets(existing,{action,id,label,scopes,makeId},contract){
 validate(existing,contract);
 const current=existing.find(item=>item.id===id),name=String(label??'').trim();
 if(action!=='create'&&!current)throw Error('A többnézetes minta nem található.');
 if(action==='create'||action==='duplicate'){
  const source=action==='duplicate'?current:createResponsiveAppearanceSnapshot(scopes,contract);
  const item={id:makeId(),label:name,version:1,shared:structuredClone(source.shared),scopes:structuredClone(source.scopes)};
  return {items:validate([...structuredClone(existing),item],contract),selected:item.id};
 }
 if(action==='remove')return {items:validate(existing.filter(item=>item.id!==id).map(item=>structuredClone(item)),contract),selected:''};
 if(!['rename','replace'].includes(action))throw Error('Nem támogatott mintaművelet.');
 const source=action==='replace'?createResponsiveAppearanceSnapshot(scopes,contract):current;
 return {items:validate(existing.map(item=>item.id===id?{...structuredClone(item),label:action==='rename'?name:item.label,shared:structuredClone(source.shared),scopes:structuredClone(source.scopes)}:structuredClone(item)),contract),selected:id};
}
export function planNamedResponsiveStylePreset(preset,properties,{targetScopes,contract,normalize,isRelevant=()=>true}={}){
 if(!validItem(preset,contract))return {valid:false,compatible:false,targets:[]};
 let targetSignature;try{targetSignature=responsiveAppearanceScopeSignature(targetScopes)}catch{return {valid:false,compatible:false,targets:[]}}
 const storedSignature=preset.scopes.map(s=>({kind:s.kind,maxWidth:s.maxWidth}));
 if(JSON.stringify(targetSignature)!==JSON.stringify(storedSignature))return {valid:false,compatible:false,targets:[]};
 const targets=targetScopes.map((scope,index)=>({device:scope.id,...planNamedStylePreset({entries:[...preset.shared,...preset.scopes[index].entries]},properties,{normalize,isRelevant:property=>isRelevant(property,scope.id)})}));
 return {compatible:true,valid:targets.every(t=>t.valid),targets};
}
export const NAMED_RESPONSIVE_STYLE_TRANSFER_KIND='youfreely-named-responsive-style-presets';
export const NAMED_RESPONSIVE_STYLE_TRANSFER_MAX_BYTES=6500;
export function exportNamedResponsiveStyleLibrary(items,contract){validate(items,contract);return JSON.stringify({kind:NAMED_RESPONSIVE_STYLE_TRANSFER_KIND,version:1,items:normalizeNamedResponsiveStylePresets(items,contract)})}
export function importNamedResponsiveStyleLibrary(text,contract){
 if(typeof text!=='string'||new TextEncoder().encode(text).byteLength>NAMED_RESPONSIVE_STYLE_TRANSFER_MAX_BYTES)throw Error('A többnézetes mintafájl túl hosszú vagy érvénytelen.');
 let value;try{value=JSON.parse(text)}catch{throw Error('Érvénytelen JSON többnézetes mintafájl.')}
 if(!exact(value,['kind','version','items'])||value.kind!==NAMED_RESPONSIVE_STYLE_TRANSFER_KIND||value.version!==1||!isValidNamedResponsiveStylePresets(value.items,contract)||!value.items.length)throw Error('A fájl nem tartalmaz támogatott többnézetes megjelenésmintákat.');
 return normalizeNamedResponsiveStylePresets(value.items,contract);
}
export function planNamedResponsiveStyleImport(existing,imported,makeId,contract){
 validate(existing,contract);validate(imported,contract);
 if(!imported.length||typeof makeId!=='function')throw Error('Nincs importálható többnézetes minta.');
 const labels=new Set(existing.map(item=>labelKey(item.label)));
 if(imported.some(item=>labels.has(labelKey(item.label))))throw Error('Már létezik ilyen nevű többnézetes megjelenésminta.');
 return validate([...structuredClone(existing),...imported.map(item=>({...structuredClone(item),id:makeId()}))],contract);
}
