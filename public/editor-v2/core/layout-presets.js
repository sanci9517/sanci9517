import {isCompiledAuthoredBreakpointRegistry} from './authored-breakpoint-registry.js';
import { resolveNodeStyle } from './canvas-engine.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import { LAYOUT_TYPES, gridTrackList, GRID_FLOW_TRACKS, GRID_SIDEBAR_TRACKS } from './layout-types.js?v=20261203-editor-functional-batch-v1';
export { LAYOUT_TYPES } from './layout-types.js?v=20261203-editor-functional-batch-v1';

// An explicit, versioned layout opts a subtree out of legacy public card/mobile
// fallbacks. Old documents are not migrated or restyled on load.
export const LAYOUT_VERSION = 1;
const grid = columns => ({display:'grid',gridTemplateColumns:columns,gridTemplateRows:'auto'});
const flex = (direction, extra={}) => ({display:'flex',flexDirection:direction,flexWrap:'nowrap',justifyContent:'flex-start',alignItems:'stretch',...extra});
export const LAYOUT_PRESETS = Object.freeze([
  {id:'stack',label:'Tartalmi oszlop',help:'Szöveg, kép és gomb egymás alatt, minden nézetben.',layouts:[flex('column'),flex('column'),flex('column')]},
  {id:'split',label:'Két egyenlő oszlop',help:'Bemutatkozás vagy kép és szöveg két oszlopban; telefonon egymás alatt.',layouts:[grid('repeat(2, minmax(0, 1fr))'),grid('repeat(2, minmax(0, 1fr))'),grid('1fr')]},
  {id:'editorial',label:'Tartalom és oldalsáv',help:'Kétharmad tartalom, egyharmad kiegészítés; tableten és telefonon egy oszlop.',layouts:[grid('minmax(0, 2fr) minmax(0, 1fr)'),grid('1fr'),grid('1fr')]},
  {id:'cards',label:'Három kártya',help:'Projektek vagy videók rácsa: asztali 3, tablet 2, mobil 1 oszlop.',layouts:[grid('repeat(3, minmax(0, 1fr))'),grid('repeat(2, minmax(0, 1fr))'),grid('1fr')]},
  {id:'gallery',label:'Négyes galériarács',help:'Sűrűbb tartalomrács: asztali 4, tablet és mobil 2 oszlop.',layouts:[grid('repeat(4, minmax(0, 1fr))'),grid('repeat(2, minmax(0, 1fr))'),grid('repeat(2, minmax(0, 1fr))')]},
  {id:'centered',label:'Középre rendezett',help:'Bemutatkozó vagy felhívás elemei függőlegesen, középre igazítva.',layouts:[flex('column',{alignItems:'center'}),flex('column',{alignItems:'center'}),flex('column',{alignItems:'center'})]},
  {id:'actions',label:'Tördelődő gombsor',help:'A gombok vagy linkek sorba kerülnek, és kevés helyen új sorba törnek.',layouts:[flex('row',{flexWrap:'wrap',alignItems:'center'}),flex('row',{flexWrap:'wrap',alignItems:'center'}),flex('row',{flexWrap:'wrap',alignItems:'center'})]},
  {id:'spread',label:'Két szélre rendezett',help:'Logó és műveletek két szélen; telefonon áttekinthető függőleges sor.',layouts:[flex('row',{justifyContent:'space-between',alignItems:'center'}),flex('row',{justifyContent:'space-between',alignItems:'center'}),flex('column')]},
  {id:'split-compact',label:'Korán törő két oszlop',help:'Tág asztali nézetben két oszlop; tableten és mobilon egymás alatt.',layouts:[grid(gridTrackList(2)),grid('1fr'),grid('1fr')]},
  {id:'sidebar-left',label:'Oldalsáv és tartalom',help:'Bal oldalon keskeny kiegészítés, jobb oldalon széles tartalom; tableten és mobilon egymás alatt.',layouts:[grid(GRID_SIDEBAR_TRACKS.left),grid('1fr'),grid('1fr')]},
  {id:'four-cards',label:'Négy tartalmi kártya',help:'Asztali 4, tablet 2, mobil 1 oszlop; szöveges kártyákhoz.',layouts:[grid(gridTrackList(4)),grid(gridTrackList(2)),grid('1fr')]},
  {id:'sponsors-grid',label:'Hat támogatói vagy médiacsempe',help:'Logók és rövid csempék: asztali 6, tablet 3, mobil 2 oszlop.',layouts:[grid(gridTrackList(6)),grid(gridTrackList(3)),grid(gridTrackList(2))]},
  {id:'fluid-cards',label:'Önmagát méretező kártyarács',help:'A tároló tényleges szélessége szabja meg az oszlopok számát; mobilon egy oszlop.',layouts:[grid(GRID_FLOW_TRACKS.spacious),grid(GRID_FLOW_TRACKS.compact),grid('1fr')]},
  {id:'modular-grid',label:'12-es modulrács',help:'Haladó rács: 12, 8 és 4 oszlop. A gyermek Oszlophely mezőjében beállíthatod a több oszlopon átívelő méretet nézetenként.',layouts:[grid(gridTrackList(12)),grid(gridTrackList(8)),grid(gridTrackList(4))]}
].map(preset=>Object.freeze({...preset,layouts:Object.freeze(preset.layouts.map(layout=>Object.freeze(layout)))})));

export function isManagedLayout(node) {
  return LAYOUT_TYPES.includes(node?.type) && node.metadata?.layoutVersion === LAYOUT_VERSION;
}

// Native Flex/Grid palette nodes in modern authored documents intentionally have
// a plain display value before a layout preset is chosen. Do not silently add
// a legacy card's padding/border or mobile fallback to these containers.
export function isRenderManagedLayout(node,page) {
  const root=page?.nodes?.[page.rootId];
  return isManagedLayout(node)||Boolean(root?.metadata?.editorRootVersion===1&&
    ['flex','grid'].includes(node?.type)&&node.style?.display===node.type);
}

export function layoutMode(node, device='desktop',registry) {
  const display=resolveNodeStyle(node,device,registry).display;
  return ['flex','inline-flex'].includes(display)?'flex':['grid','inline-grid'].includes(display)?'grid':'block';
}

// Keep the warning conservative for authored/legacy CSS: an explicitly
// repeated list can contain multiple tracks and named lines; auto-repeat,
// subgrid and unresolved variables have no statically knowable track count.
function trackTokens(value) {
  const tokens=[];let start=0,parens=0,brackets=0;
  for(let i=0;i<value.length;i++){
    const char=value[i];
    if(char==='(')parens++;if(char===')')parens--;
    if(char==='[')brackets++;if(char===']')brackets--;
    if(parens<0||brackets<0)return null;
    if(/\s/.test(char)&&parens===0&&brackets===0){if(i>start)tokens.push(value.slice(start,i));start=i+1}
  }
  if(parens||brackets)return null;
  if(start<value.length)tokens.push(value.slice(start));
  return tokens;
}
function countTracks(value,depth=0){
  if(depth>4||!value||/[;{}]/.test(value))return null;
  const tokens=trackTokens(value);if(!tokens)return null;
  let count=0;
  for(const token of tokens){
    if(/^\[[^\[\]]*\]$/.test(token))continue;
    const repeat=token.match(/^repeat\(\s*(\d+)\s*,\s*(.+)\)$/i);
    if(repeat){const times=Number(repeat[1]),tracks=countTracks(repeat[2],depth+1);if(!times||!tracks)return null;count+=times*tracks}
    else if(/^(?:auto|min-content|max-content|(?:\d+(?:\.\d+)?|\.\d+)(?:fr|px|%|r?em|ch|vw|vh|vmin|vmax)|0)$/i.test(token)||/^(?:minmax|fit-content|calc|min|max|clamp)\(.+\)$/i.test(token))count++;
    else return null;
    if(!Number.isSafeInteger(count)||count>10000)return null;
  }
  return count||null;
}
export function explicitGridColumnCount(template) {
  return typeof template==='string'?countTracks(template.trim()):null;
}

// A child with an inherited span can create implicit columns even when it
// does not have a number at the start of its grid-column declaration.
export function gridPlacementExceedsColumns(value,columns){
  if(typeof value==='number'&&Number.isInteger(value))value=String(value);
  if(!Number.isInteger(columns)||columns<1||typeof value!=='string')return false;
  const parts=value.trim().split(/\s*\/\s*/);if(parts.length>2)return false;
  const [start,end]=parts;
  const span=part=>Number(part?.match(/^span\s+(\d+)$/i)?.[1]||0);
  const line=part=>/^-?\d+$/.test(part||'')?Number(part):null;
  const first=line(start),last=line(end),tracks=span(start)||span(end);
  if(tracks>columns)return true;
  if(first!==null&&(first>columns||first<-(columns+1)))return true;
  if(last!==null&&(last>columns+1||last<-(columns+1)))return true;
  if(first>0&&span(end)&&first+span(end)-1>columns)return true;
  if(last>0&&span(start)&&last-span(start)<1)return true;
  return false;
}

export function layoutPresetPatch(node, id,registry) {
  if(registry!==undefined?(!isCompiledAuthoredBreakpointRegistry(registry)||!registry.isValidResponsiveMap(node?.responsive)):Object.keys(node?.responsive||{}).some(scope=>scope.startsWith('bp_')))throw new Error('Érvénytelen vagy hiányzó szerkesztett töréspont-regiszter.');
  if (!LAYOUT_TYPES.includes(node?.type)) throw new Error('Elrendezésminta csak elrendezési tárolóra alkalmazható.');
  const preset=LAYOUT_PRESETS.find(item=>item.id===id);
  if (!preset) throw new Error('Ismeretlen elrendezésminta.');
  // Replace layout only. Geometry, paint, content, child placement and metadata
  // outside this contract are preserved; each device gets an explicit recipe.
  const layoutKeys=['display','flexDirection','flexWrap','justifyContent','alignItems','alignContent','justifyItems','gridTemplateColumns','gridTemplateRows','gridAutoFlow','gridAutoRows','gridAutoColumns','gap','rowGap','columnGap'];
  const withoutLayout=source=>Object.fromEntries(Object.entries(source||{}).filter(([key])=>!layoutKeys.includes(key)));
  const devices=['desktop','tablet','mobile'],scopes=registry?.ids??devices;
  const responsive=Object.fromEntries(scopes.map(device=>{const index=devices.indexOf(registry?registry.legacyScopeForScope(device):device);return [device,{
    ...withoutLayout(node.responsive?.[device]),
    display:'block',flexDirection:'row',flexWrap:'nowrap',justifyContent:'flex-start',alignItems:'stretch',
    gridTemplateColumns:'1fr',gridTemplateRows:'auto',gap:index===2?'16px':'24px',
    ...preset.layouts[index]
  }]}));
  const style=withoutLayout(node.style);
  const metadata={...node.metadata,layoutVersion:LAYOUT_VERSION,layoutPresetId:preset.id};
  // Replacing a recipe removes old layout overrides; remove only their stale
  // tracked Inspector fields, otherwise the server's authored-style contract
  // would reject a perfectly valid document on Save/Publish. Never drop markers
  // for unrelated values, unknown scopes or malformed fields.
  const contract=metadata.inspectorStyleContract;
  if(contract?.version===1&&Array.isArray(contract.fields)){
    const fields=contract.fields.filter(field=>{
      if(typeof field!=='string')return true;
      const [scope,key,...rest]=field.split(':');
      if(rest.length||!layoutKeys.includes(key)||!['style',...scopes].includes(scope))return true;
      return Object.hasOwn(scope==='style'?style:responsive[scope],key);
    });
    if(fields.length)metadata.inspectorStyleContract={...contract,fields};
    else delete metadata.inspectorStyleContract;
  }
  return {style,responsive,metadata};
}

export function isLayoutPropertyRelevant(property,node,parent,device='desktop',registry) {
  if (!['flex','grid'].includes(property.group)) return true;
  const context=property.layoutContext;
  if(!context)return false;
  return context.kind==='container'
    ?context.modes.includes(layoutMode(node,device,registry))
    :context.parentModes.includes(layoutMode(parent,device,registry));
}

export const CHILD_LAYOUT_DEFAULTS=Object.freeze({gridColumn:'auto',gridRow:'auto',flexGrow:'0',flexShrink:'1',flexBasis:'auto',alignSelf:'auto',justifySelf:'auto',order:'0'});
