// Named responsive layout recipes are value copies, never reusable component
// references or owner IDs. They replace only the canonical container layout
// keys (the same boundary as factory layout presets), not geometry or content.
import {portablePropertyGroupSnapshot} from './named-property-group-presets.js?v=20261230-named-property-group-presets-v1&transfer=v1';
import {responsiveAppearanceScopeSignature} from './named-responsive-style-presets.js?v=20261230-responsive-style-presets-v1';
import {DEFAULT_AUTHORED_BREAKPOINTS,isCompiledAuthoredBreakpointRegistry} from './authored-breakpoint-registry.js';
import {LAYOUT_TYPES} from './layout-types.js?v=20261203-editor-functional-batch-v1';
export const NAMED_LAYOUT_KEYS=Object.freeze(['display','flexDirection','flexWrap','justifyContent','alignItems','alignContent','justifyItems','gridTemplateColumns','gridTemplateRows','gridAutoFlow','gridAutoRows','gridAutoColumns','gap','rowGap','columnGap']);
export const NAMED_LAYOUT_LIMITS=Object.freeze({count:8,bytes:6000,maxScopes:6,labelLength:60,maxEntries:NAMED_LAYOUT_KEYS.length});
const limits=NAMED_LAYOUT_LIMITS,keys=new Set(NAMED_LAYOUT_KEYS),modes=['block','flex','grid'];
const exact=(v,k)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Reflect.ownKeys(v).length===k.length&&k.every(key=>Object.hasOwn(v,key)&&Object.hasOwn(Object.getOwnPropertyDescriptor(v,key),'value'));
const strictArray=(v,max)=>Array.isArray(v)&&v.length<=max&&Reflect.ownKeys(v).length===v.length+1&&Array.from({length:v.length},(_,i)=>Object.hasOwn(v,String(i))&&Object.hasOwn(Object.getOwnPropertyDescriptor(v,String(i)),'value')).every(Boolean);
const labelKey=v=>v.normalize('NFKC').toLowerCase();
const validLabel=v=>typeof v==='string'&&v===v.trim()&&v.length>0&&v.length<=limits.labelLength&&!/[\u0000-\u001f\u007f]/u.test(v);
const fingerprint=e=>JSON.stringify([e.id,e.key,e.value]);
export function isNamedLayoutProperty(property){
 return Boolean(property&&keys.has(property.key)&&property.responsive===true&&property.command==='responsive.set'&&(property.id==='layout.display'||['flex','grid'].includes(property.group)&&property.layoutContext?.kind==='container'));
}
function knownMode(entries){return entries.find(e=>e.key==='display')?.value}
function typedEntry(entry,contract){
 if(!exact(entry,['id','key','value'])||typeof entry.id!=='string'||typeof entry.key!=='string'||typeof entry.value!=='string')return null;
 const p=contract.lookup(entry.id);if(!isNamedLayoutProperty(p)||p.key!==entry.key)return null;
 return portablePropertyGroupSnapshot({group:p.group,entries:[entry]},contract).entries[0]??null;
}
function entriesValid(entries,contract,requireMode=false){
 if(!strictArray(entries,limits.maxEntries))return false;
 const seen=new Set(),mode=knownMode(entries);
 if(requireMode&&!modes.includes(mode))return false;
 for(const entry of entries){
  if(!typedEntry(entry,contract)||seen.has(entry.key))return false;
  const property=contract.lookup(entry.id);if(requireMode&&entry.key!=='display'&&!property.layoutContext.modes.includes(mode))return false;
  seen.add(entry.key);
 }
 return true;
}
export function captureNamedLayoutSnapshot(scopes,contract){
 const signature=responsiveAppearanceScopeSignature(scopes);
 if(scopes.some(s=>!entriesValid(s.entries,contract,true)))throw Error('Minden töréspontnak érvényes, hordozható Flex, Grid vagy normál elrendezést kell tartalmaznia.');
 const rest=scopes.slice(1).map(s=>new Set(s.entries.map(fingerprint))),shared=scopes[0].entries.filter(e=>rest.every(set=>set.has(fingerprint(e)))),common=new Set(shared.map(e=>e.key));
 return {shared:structuredClone(shared),scopes:signature.map((s,i)=>({...s,entries:structuredClone(scopes[i].entries.filter(e=>!common.has(e.key)))}))};
}
function signatureValid(scopes){
 if(!strictArray(scopes,limits.maxScopes)||scopes.length<3||!scopes.every(s=>exact(s,['kind','maxWidth','entries'])))return false;
 // Reuse the exact semantic shape validator with fresh deterministic dummy
 // custom IDs; identities are not persisted or compared across websites.
 const rows=scopes.map((s,i)=>({id:s.kind==='custom'?`bp_00000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`:s.kind,maxWidth:s.maxWidth}));
 try{return JSON.stringify(responsiveAppearanceScopeSignature(rows))===JSON.stringify(scopes.map(s=>({kind:s.kind,maxWidth:s.maxWidth})))}catch{return false}
}
function validItem(item,contract){
 if(!exact(item,['id','label','version','shared','scopes'])||item.version!==1||typeof item.id!=='string'||!/^layout-[a-z0-9][a-z0-9-]{0,47}$/.test(item.id)||!validLabel(item.label)||!entriesValid(item.shared,contract)||!signatureValid(item.scopes))return false;
 const common=new Set(item.shared.map(e=>e.key));
 return item.scopes.every(s=>entriesValid(s.entries,contract)&&s.entries.every(e=>!common.has(e.key))&&entriesValid([...item.shared,...s.entries],contract,true));
}
export function isValidNamedLayoutPresets(items,contract){
 if(!strictArray(items,limits.count))return false;
 const ids=new Set(),labels=new Set();
 try{for(const item of items){if(!validItem(item,contract)||ids.has(item.id)||labels.has(labelKey(item.label)))return false;ids.add(item.id);labels.add(labelKey(item.label))}
 return new TextEncoder().encode(JSON.stringify(items)).byteLength<=limits.bytes;}catch{return false}
}
export const normalizeNamedLayoutPresets=(items,contract)=>isValidNamedLayoutPresets(items,contract)?structuredClone(items):[];
function validate(items,contract){if(!isValidNamedLayoutPresets(items,contract))throw Error('Érvénytelen elrendezésminta, névütközés vagy könyvtárkorlát.');return items}
export function editNamedLayoutPresets(existing,{action,id,label,scopes,makeId},contract){
 validate(existing,contract);
 const current=existing.find(item=>item.id===id),name=String(label??'').trim();
 if(action!=='create'&&!current)throw Error('A saját elrendezésminta nem található.');
 if(action==='create'||action==='duplicate'){
  const source=action==='duplicate'?current:captureNamedLayoutSnapshot(scopes,contract);
  const item={id:makeId(),label:name,version:1,shared:structuredClone(source.shared),scopes:structuredClone(source.scopes)};
  return {items:validate([...structuredClone(existing),item],contract),selected:item.id};
 }
 if(action==='remove')return {items:validate(existing.filter(item=>item.id!==id).map(item=>structuredClone(item)),contract),selected:''};
 if(!['rename','replace'].includes(action))throw Error('Nem támogatott mintaművelet.');
 const source=action==='replace'?captureNamedLayoutSnapshot(scopes,contract):current;
 return {items:validate(existing.map(item=>item.id===id?{...structuredClone(item),label:action==='rename'?name:item.label,shared:structuredClone(source.shared),scopes:structuredClone(source.scopes)}:structuredClone(item)),contract),selected:id};
}
export function planNamedLayoutPreset(preset,targetScopes,contract){
 try{
  if(!validItem(preset,contract))return {valid:false,compatible:false,targets:[]};
  const signature=responsiveAppearanceScopeSignature(targetScopes);
  if(JSON.stringify(signature)!==JSON.stringify(preset.scopes.map(s=>({kind:s.kind,maxWidth:s.maxWidth}))))return {valid:false,compatible:false,targets:[]};
  const targets=targetScopes.map((scope,index)=>({device:scope.id,entries:structuredClone([...preset.shared,...preset.scopes[index].entries])}));
  return {valid:true,compatible:true,signature,targets};
 }catch{return {valid:false,compatible:false,targets:[]}}
}
// Used by the canonical Page Model command, not just UI preview. The input
// contains explicit target IDs and typed values, never a personal library ID.
export function namedLayoutValuePatch(node,registry,payload,contract){
 if(!LAYOUT_TYPES.includes(node?.type))throw Error('Elrendezésminta csak elrendezési tárolóra alkalmazható.');
 if(registry!==undefined?(!isCompiledAuthoredBreakpointRegistry(registry)||!registry.isValidResponsiveMap(node.responsive)):Object.keys(node?.responsive??{}).some(s=>s.startsWith('bp_')))throw Error('Érvénytelen szerkesztett töréspont-regiszter.');
 const scopes=registry?.registry?.scopes??DEFAULT_AUTHORED_BREAKPOINTS.scopes,signature=responsiveAppearanceScopeSignature(scopes);
 if(!exact(payload,['signature','targets'])||JSON.stringify(payload.signature)!==JSON.stringify(signature)||!strictArray(payload.targets,limits.maxScopes)||payload.targets.length!==scopes.length||!payload.targets.every((t,index)=>exact(t,['device','entries'])&&t.device===scopes[index].id&&entriesValid(t.entries,contract,true)))throw Error('A saját elrendezésminta vagy a cél töréspont megváltozott.');
 const withoutLayout=source=>Object.fromEntries(Object.entries(source??{}).filter(([key])=>!keys.has(key)));
 const responsive=Object.fromEntries(payload.targets.map(t=>[t.device,{...withoutLayout(node.responsive?.[t.device]),...Object.fromEntries(t.entries.map(e=>[e.key,e.value]))}]));
 const style=withoutLayout(node.style),metadata={...node.metadata,layoutVersion:1};delete metadata.layoutPresetId;
 return {style,responsive,metadata};
}
export const NAMED_LAYOUT_TRANSFER_KIND='youfreely-named-layout-presets';
export const NAMED_LAYOUT_TRANSFER_MAX_BYTES=6500;
export function exportNamedLayoutLibrary(items,contract){validate(items,contract);return JSON.stringify({kind:NAMED_LAYOUT_TRANSFER_KIND,version:1,items:normalizeNamedLayoutPresets(items,contract)})}
export function importNamedLayoutLibrary(text,contract){
 if(typeof text!=='string'||new TextEncoder().encode(text).byteLength>NAMED_LAYOUT_TRANSFER_MAX_BYTES)throw Error('Az elrendezésmintafájl túl hosszú vagy érvénytelen.');
 let value;try{value=JSON.parse(text)}catch{throw Error('Érvénytelen JSON elrendezésmintafájl.')}
 if(!exact(value,['kind','version','items'])||value.kind!==NAMED_LAYOUT_TRANSFER_KIND||value.version!==1||!isValidNamedLayoutPresets(value.items,contract)||!value.items.length)throw Error('A fájl nem tartalmaz támogatott elrendezésmintákat.');
 return normalizeNamedLayoutPresets(value.items,contract);
}
export function planNamedLayoutImport(existing,imported,makeId,contract){
 validate(existing,contract);validate(imported,contract);
 if(!imported.length||typeof makeId!=='function')throw Error('Nincs importálható elrendezésminta.');
 const labels=new Set(existing.map(item=>labelKey(item.label)));
 if(imported.some(item=>labels.has(labelKey(item.label))))throw Error('Már létezik ilyen nevű saját elrendezésminta.');
 return validate([...structuredClone(existing),...imported.map(item=>({...structuredClone(item),id:makeId()}))],contract);
}
