import {createWorkspaceDockTree,normalizeWorkspaceDockTree} from './workspace-dock-tree.js';
import {workspacePreferenceStorageKey} from './workspace-preference-storage.js';
export const WORKSPACE_PREFERENCES_KEY='sanci-editor-workspace-preferences-v2';
export const LEGACY_WORKSPACE_PREFERENCES_KEY='sanci-editor-workspace-preferences-v1';
export const WORKSPACE_PREFERENCE_DEFAULTS=Object.freeze({version:2,layout:'canvas',theme:'graphite',colorMode:'dark',density:'comfortable',accent:'#5b8cff',dockOrder:'left-canvas-right',panelMode:'separate',panelSide:'right',floatingPosition:{left:{x:0,y:0},right:{x:0,y:0}},profiles:[]});
const layouts=new Set(['balanced','canvas','inspector','custom']);
const themes=new Set(['graphite','aurora','ocean','sage','cinder']);
const colorModes=new Set(['dark','light','system']);
const densities=new Set(['comfortable','compact']);
const dockOrders=new Set(['left-canvas-right','canvas-left-right','left-right-canvas','right-left-canvas','right-canvas-left','canvas-right-left']);
const panelModes=new Set(['separate','tabbed','floating']);
const panelSides=new Set(['left','right']);
const leftTabs=new Set(['pages','elements','layers','schedule','navigation']);
export const DEFAULT_LEFT_TAB_ORDER=Object.freeze(['pages','elements','layers','schedule','navigation']);
const inspectorTabs=new Set(['design','content','advanced']);
const hexColor=/^#[0-9a-f]{6}$/iu;
const PROFILE_LIMIT=8;
const PROFILE_NAME_LIMIT=32;
export const WORKSPACE_PROFILE_TRANSFER_KIND='sanci-editor-workspace-profile';
export const WORKSPACE_PROFILE_TRANSFER_VERSION=1;
export const WORKSPACE_PROFILE_MAX_BYTES=16_384;

function linearChannel(channel){const value=channel/255;return value<=0.04045?value/12.92:((value+0.055)/1.055)**2.4}
function luminance(hex){return [1,3,5].map(index=>linearChannel(parseInt(hex.slice(index,index+2),16))).reduce((sum,value,index)=>sum+value*[0.2126,0.7152,0.0722][index],0)}
function contrast(left,right){const a=luminance(left),b=luminance(right);return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05)}
function isRecord(value){return value&&typeof value==='object'&&!Array.isArray(value)}
function finiteWidth(value,min,max,fallback){const number=Number(value);return Number.isFinite(number)?Math.max(min,Math.min(max,number)):fallback}
function finiteOffset(value){const number=Number(value);return Number.isFinite(number)?Math.round(Math.max(0,Math.min(600,number))):0}
function normalizeFloatingPosition(value){
  const input=isRecord(value)?value:{};
  const point=side=>isRecord(input[side])?input[side]:{};
  return {left:{x:finiteOffset(point('left').x),y:finiteOffset(point('left').y)},right:{x:finiteOffset(point('right').x),y:finiteOffset(point('right').y)}};
}
function truncateProfileName(value){
  let name='',length=0;
  for(const character of value.trim()){
    const code=character.charCodeAt(0);
    // Older builds could persist half of an emoji at the 32-code-unit edge.
    // Drop malformed lone surrogates while retaining complete Unicode code points.
    if(character.length===1&&code>=0xd800&&code<=0xdfff)continue;
    if(length+character.length>PROFILE_NAME_LIMIT)break;
    name+=character;length+=character.length;
  }
  return name;
}
export function normalizeLeftTabOrder(value){
  const seen=new Set(),order=[];
  for(const tab of Array.isArray(value)?value:[]){if(leftTabs.has(tab)&&!seen.has(tab)){seen.add(tab);order.push(tab)}}
  for(const tab of DEFAULT_LEFT_TAB_ORDER)if(!seen.has(tab))order.push(tab);
  return order;
}
function normalizeVisualPreferences(input={}){
  const normalized={
    layout:layouts.has(input.layout)?input.layout:WORKSPACE_PREFERENCE_DEFAULTS.layout,
    theme:themes.has(input.theme)?input.theme:WORKSPACE_PREFERENCE_DEFAULTS.theme,
    colorMode:colorModes.has(input.colorMode)?input.colorMode:WORKSPACE_PREFERENCE_DEFAULTS.colorMode,
    density:densities.has(input.density)?input.density:WORKSPACE_PREFERENCE_DEFAULTS.density,
    accent:isAccessibleWorkspaceAccent(input.accent)?input.accent.toLowerCase():WORKSPACE_PREFERENCE_DEFAULTS.accent,
    dockOrder:dockOrders.has(input.dockOrder)?input.dockOrder:WORKSPACE_PREFERENCE_DEFAULTS.dockOrder,
    panelMode:panelModes.has(input.panelMode)?input.panelMode:WORKSPACE_PREFERENCE_DEFAULTS.panelMode,
    panelSide:panelSides.has(input.panelSide)?input.panelSide:WORKSPACE_PREFERENCE_DEFAULTS.panelSide,
    floatingPosition:normalizeFloatingPosition(input.floatingPosition),
  };
  const dockTree=normalizeWorkspaceDockTree(input.dockTree);
  if(dockTree)normalized.dockTree=dockTree;
  return normalized;
}
function normalizeDockState(value){
  const input=isRecord(value)?value:{};
  return {
    leftOpen:input.leftOpen===true,
    rightOpen:input.rightOpen===true,
    leftTab:leftTabs.has(input.leftTab)?input.leftTab:'pages',
    leftTabOrder:normalizeLeftTabOrder(input.leftTabOrder),
    inspectorTab:inspectorTabs.has(input.inspectorTab)?input.inspectorTab:'design',
    panelActive:panelSides.has(input.panelActive)?input.panelActive:(input.rightOpen===true&&input.leftOpen!==true?'right':'left'),
    leftWidth:finiteWidth(input.leftWidth,250,460,310),
    rightWidth:finiteWidth(input.rightWidth,260,440,352),
  };
}
export function nextWorkspaceProfileId(profiles,sequence=0,now=Date.now()){
  const existing=new Set((Array.isArray(profiles)?profiles:[]).filter(isRecord).map(profile=>profile.id));
  const timestamp=Number.isSafeInteger(now)&&now>=0?now:Date.now();
  let next=Number.isSafeInteger(sequence)&&sequence>=0?sequence:0;
  let id='';
  do{
    next=next>=Number.MAX_SAFE_INTEGER?1:next+1;
    id=`profile-${timestamp.toString(36)}-${next.toString(36)}`;
  }while(existing.has(id));
  return {id,sequence:next};
}
function normalizeProfiles(value){
  if(!Array.isArray(value))return [];
  const result=[],ids=new Set(),names=[];
  for(const profile of value){
    if(!isRecord(profile)||typeof profile.id!=='string'||!/^profile-[\da-z-]{1,72}$/iu.test(profile.id)||ids.has(profile.id))continue;
    const name=typeof profile.name==='string'?truncateProfileName(profile.name):'';
    if(!name||names.some(existing=>existing.localeCompare(name,undefined,{sensitivity:'base'})===0))continue;
    ids.add(profile.id);names.push(name);
    result.push({
      id:profile.id,
      name,
      createdAt:Number.isSafeInteger(profile.createdAt)&&profile.createdAt>0?profile.createdAt:0,
      appearance:normalizeVisualPreferences(isRecord(profile.appearance)?profile.appearance:{}),
      dock:normalizeDockState(profile.dock),
    });
    if(result.length>=PROFILE_LIMIT)break;
  }
  return result;
}
export function serializeWorkspaceProfile(profile){
  const safe=normalizeProfiles([profile])[0];
  if(!safe)throw new TypeError('A valid workspace profile is required');
  return JSON.stringify({kind:WORKSPACE_PROFILE_TRANSFER_KIND,version:WORKSPACE_PROFILE_TRANSFER_VERSION,profile:safe},null,2);
}
export function parseWorkspaceProfileTransfer(source){
  if(typeof source!=='string'||source.length===0||new TextEncoder().encode(source).byteLength>WORKSPACE_PROFILE_MAX_BYTES)return null;
  let input;
  try{input=JSON.parse(source)}catch{return null}
  if(!isRecord(input)||input.kind!==WORKSPACE_PROFILE_TRANSFER_KIND||input.version!==WORKSPACE_PROFILE_TRANSFER_VERSION)return null;
  return normalizeProfiles([input.profile])[0]||null;
}
function profileFileName(name){
  const slug=String(name||'workspace').normalize('NFKD').replace(/[\u0300-\u036f]/gu,'').toLowerCase().replace(/[^a-z0-9]+/gu,'-').replace(/^-+|-+$/gu,'').slice(0,32);
  return `sanci-workspace-${slug||'profile'}.json`;
}
export function isAccessibleWorkspaceAccent(value){
  if(typeof value!=='string'||!hexColor.test(value))return false;
  const accent=value.toLowerCase();
  // Keep the focus/selection accent visible on every curated workspace palette.
  // The picker never accepts arbitrary CSS or a color that disappears in one
  // of the selectable designs.
  return ['#111a26','#17162a','#10232e','#18251b','#261b17'].every(surface=>contrast(accent,surface)>=3);
}
export function normalizeWorkspacePreferences(value){
  const input=isRecord(value)?value:{};
  return {version:2,...normalizeVisualPreferences(input),profiles:normalizeProfiles(input.profiles)};
}
export function readWorkspacePreferences(storage,currentKey=WORKSPACE_PREFERENCES_KEY,legacyKey=LEGACY_WORKSPACE_PREFERENCES_KEY){
  let source;
  try{source=storage===undefined?globalThis.localStorage:storage}catch{return {...WORKSPACE_PREFERENCE_DEFAULTS,profiles:[]}}
  for(const key of [currentKey,legacyKey]){
    try{
      const saved=source?.getItem(key);
      if(!saved)continue;
      const parsed=JSON.parse(saved);
      const expectedVersion=key===currentKey?2:1;
      if(isRecord(parsed)&&parsed.version===expectedVersion)return normalizeWorkspacePreferences(parsed);
    }catch{}
  }
  return {...WORKSPACE_PREFERENCE_DEFAULTS,profiles:[]}
}
export function applyWorkspacePreferences(root,preferences){
  const value=normalizeWorkspacePreferences(preferences);
  root.dataset.workspaceTheme=value.theme;
  root.dataset.workspaceColorMode=value.colorMode;
  root.dataset.workspaceDensity=value.density;
  root.dataset.workspaceDockOrder=value.dockOrder;
  root.dataset.workspacePanelMode=value.panelMode;
  root.dataset.workspacePanelSide=value.panelSide;
  root.dataset.workspacePanelGrouped=String(value.panelMode!=='separate');
  if(value.dockTree)root.dataset.workspaceDockTree=JSON.stringify(value.dockTree);
  else delete root.dataset.workspaceDockTree;
  const workspace=root.matches?.('.workspace')?root:root.querySelector?.('.workspace');
  if(workspace)workspace.dataset.workspaceDockOrder=value.dockOrder;
  if(workspace){
    workspace.dataset.workspacePanelMode=value.panelMode;workspace.dataset.workspacePanelSide=value.panelSide;workspace.dataset.workspacePanelGrouped=String(value.panelMode!=='separate');
    if(value.dockTree)workspace.dataset.workspaceDockTree=JSON.stringify(value.dockTree);
    else delete workspace.dataset.workspaceDockTree;
    for(const side of panelSides){workspace.style.setProperty(`--floating-${side}-x`,`${value.floatingPosition[side].x}px`);workspace.style.setProperty(`--floating-${side}-y`,`${value.floatingPosition[side].y}px`)}
  }
  root.style.setProperty('--accent',value.accent);
  return value;
}
export function mountWorkspaceAppearance({documentRef=globalThis.document,root=documentRef?.querySelector('.editor-app'),onLayoutChange=()=>{},onReset=()=>{},readDockState=()=>({}),applyDockState=()=>{},moveDockTab=()=>false,onExternalChange=()=>{},onDockTreeChange=()=>{},onPreferencesChange=()=>{},canPersistDockState=()=>true}={}){
  if(!documentRef||!root)throw new Error('A document and editor root are required');
  const dialog=documentRef.querySelector('#workspaceAppearanceDialog');
  const openButton=documentRef.querySelector('#openWorkspaceAppearance');
  const closeButton=documentRef.querySelector('#closeWorkspaceAppearance');
  const resetButton=documentRef.querySelector('#resetWorkspaceAppearance');
  const saveProfileButton=documentRef.querySelector('#saveWorkspaceProfile');
  const renameProfileButton=documentRef.querySelector('#renameWorkspaceProfile');
  const loadProfileButton=documentRef.querySelector('#loadWorkspaceProfile');
  const deleteProfileButton=documentRef.querySelector('#deleteWorkspaceProfile');
  const undoButton=documentRef.querySelector('#undoWorkspaceLayout');
  const redoButton=documentRef.querySelector('#redoWorkspaceLayout');
  const enableDockTreeButton=documentRef.querySelector('#enableWorkspaceDockTree');
  const classicDockLayoutButton=documentRef.querySelector('#classicWorkspaceDockLayout');
  const importProfileButton=documentRef.querySelector('#importWorkspaceProfile');
  const exportProfileButton=documentRef.querySelector('#exportWorkspaceProfile');
  const profileFile=documentRef.querySelector('#workspaceProfileFile');
  const fields={
    layout:documentRef.querySelector('#workspaceLayout'),
    dockOrder:documentRef.querySelector('#workspaceDockOrder'),
    panelMode:documentRef.querySelector('#workspacePanelMode'),
    panelSide:documentRef.querySelector('#workspacePanelSide'),
    theme:documentRef.querySelector('#workspaceTheme'),
    colorMode:documentRef.querySelector('#workspaceColorMode'),
    density:documentRef.querySelector('#workspaceDensity'),
    accent:documentRef.querySelector('#workspaceAccent'),
    leftTool:documentRef.querySelector('#workspaceLeftTool'),
    profileName:documentRef.querySelector('#workspaceProfileName'),
    profile:documentRef.querySelector('#workspaceProfile'),
  };
  const status=documentRef.querySelector('#workspaceAppearanceStatus');
  const announcePersistence=(saved,durableMessage,sessionMessage='Ez a beállítás csak ebben a munkamenetben érvényes, mert a böngésző tárhelye nem használható.')=>{
    let dockDurable=true;try{dockDurable=canPersistDockState()!==false}catch{dockDurable=false}
    if(status)status.textContent=!saved?sessionMessage:dockDurable?durableMessage:'A munkaterület csak ebben a munkamenetben érvényes, mert a panelállapot tárhelyes mentése nem ellenőrizhető. Az oldal tartalma változatlan.';
  };
  const moveLeftToolUpButton=documentRef.querySelector('#moveWorkspaceLeftToolUp');
  const moveLeftToolDownButton=documentRef.querySelector('#moveWorkspaceLeftToolDown');
  let storage=null;
  try{storage=documentRef.defaultView?.localStorage}catch{}
  let currentStorageKey=WORKSPACE_PREFERENCES_KEY;
  let legacyStorageKey=LEGACY_WORKSPACE_PREFERENCES_KEY;
  let preferenceCachePresent=false;
  let storageReadable=Boolean(storage);
  try{if(currentStorageKey)storage?.getItem(currentStorageKey)}catch{storageReadable=false}
  let value=readWorkspacePreferences(storage,currentStorageKey,legacyStorageKey);
  let undoStack=[],redoStack=[],idSequence=0;
  const currentDock=()=>{try{return normalizeDockState(readDockState())}catch{return normalizeDockState({})}};
  const notifyPreferencesChange=()=>{try{onPreferencesChange({appearance:normalizeWorkspacePreferences(value),dock:currentDock()})}catch{}};
  const persist=({notify=true}={})=>{try{if(!storage||!storageReadable||!currentStorageKey)return false;const serialized=JSON.stringify(value);storage.setItem(currentStorageKey,serialized);const saved=storage.getItem(currentStorageKey)===serialized;if(saved&&notify)notifyPreferencesChange();return saved}catch{return false}};
  const setPreferenceOwner=userId=>{
    const hasOwner=userId!==null&&userId!==undefined;
    const nextKey=hasOwner?workspacePreferenceStorageKey(WORKSPACE_PREFERENCES_KEY,userId):WORKSPACE_PREFERENCES_KEY;
    const nextLegacyKey=hasOwner?workspacePreferenceStorageKey(LEGACY_WORKSPACE_PREFERENCES_KEY,userId):LEGACY_WORKSPACE_PREFERENCES_KEY;
    if(!nextKey||!nextLegacyKey)return false;
    currentStorageKey=nextKey;legacyStorageKey=nextLegacyKey;storageReadable=Boolean(storage);
    try{storage?.getItem(currentStorageKey);preferenceCachePresent=Boolean(storage?.getItem(currentStorageKey)||storage?.getItem(legacyStorageKey))}catch{storageReadable=false;preferenceCachePresent=false}
    value=readWorkspacePreferences(storage,currentStorageKey,legacyStorageKey);
    applyWorkspacePreferences(root,value);
    undoStack=[];redoStack=[];syncSelectedProfileName();syncHistory();paint();
    try{onLayoutChange(value.layout,{save:false})}catch{}
    return true;
  };
  const renderLeftToolOrder=()=>{
    const field=fields.leftTool;if(!field)return;
    const names={pages:'Oldalak',elements:'Elemek',layers:'Rétegek',schedule:'Adásrend',navigation:'Navigáció'};
    const order=normalizeLeftTabOrder(currentDock().leftTabOrder);
    const selected=order.includes(field.value)?field.value:order[0];
    while(field.options.length)field.remove(0);
    for(const [index,tab] of order.entries()){
      const option=documentRef.createElement('option');option.value=tab;option.textContent=`${index+1}. ${names[tab]}`;field.append(option);
    }
    field.value=selected;
    const index=order.indexOf(selected);
    if(moveLeftToolUpButton)moveLeftToolUpButton.disabled=index<=0;
    if(moveLeftToolDownButton)moveLeftToolDownButton.disabled=index<0||index>=order.length-1;
  };
  const snapshot=()=>({preferences:normalizeWorkspacePreferences(value),dock:currentDock()});
  const syncHistory=()=>{
    if(undoButton)undoButton.disabled=undoStack.length===0;
    if(redoButton)redoButton.disabled=redoStack.length===0;
  };
  const remember=()=>{
    undoStack.push(snapshot());
    if(undoStack.length>100)undoStack.shift();
    redoStack=[];syncHistory();
  };
  const renderProfiles=()=>{
    const field=fields.profile;if(!field)return;
    const selected=field.value;
    while(field.options.length>1)field.remove(1);
    for(const profile of value.profiles){
      const option=documentRef.createElement('option');
      option.value=profile.id;option.textContent=profile.name;field.append(option);
    }
    field.value=value.profiles.some(profile=>profile.id===selected)?selected:'';
    if(deleteProfileButton)deleteProfileButton.disabled=!field.value;
    if(renameProfileButton)renameProfileButton.disabled=!field.value;
    if(loadProfileButton)loadProfileButton.disabled=!field.value;
    if(exportProfileButton)exportProfileButton.disabled=!field.value;
  };
  const syncSelectedProfileName=()=>{
    if(!fields.profileName)return;
    const selected=fields.profile?.value;
    const profile=value.profiles.find(item=>item.id===selected);
    fields.profileName.value=profile?.name||'';
  };
  const paint=()=>{
    applyWorkspacePreferences(root,value);
    try{onDockTreeChange(value.dockTree||null)}catch{}
    for(const key of ['layout','dockOrder','panelMode','panelSide','theme','colorMode','density','accent'])if(fields[key])fields[key].value=value[key];
    if(fields.panelSide)fields.panelSide.disabled=value.panelMode==='separate';
    if(enableDockTreeButton)enableDockTreeButton.disabled=Boolean(value.dockTree);
    if(classicDockLayoutButton)classicDockLayoutButton.disabled=!value.dockTree;
    renderProfiles();renderLeftToolOrder();syncHistory();
  };
  const setLayout=(layout,{rememberChange=true}={})=>{
    if(!layouts.has(layout)||layout===value.layout)return false;
    if(rememberChange)remember();value={...value,layout};paint();const saved=persist();
    onLayoutChange(layout);
    announcePersistence(saved,'Az elrendezés ezen az eszközön elmentve.');
    return true;
  };
  const setDockOrder=order=>{
    if(!dockOrders.has(order)||order===value.dockOrder)return false;
    remember();value={...value,dockOrder:order};paint();const saved=persist();
    announcePersistence(saved,'A panelek sorrendje ezen az eszközön elmentve. Kis képernyőn a mobil fiók elrendezése marad.','A panelek sorrendje csak ebben a munkamenetben érvényes; kis képernyőn a biztonságos mobil fiókelrendezés marad.');
    return true;
  };
  const setDockLayout=changes=>{
    const requested={
      dockOrder:changes?.dockOrder??value.dockOrder,
      panelMode:changes?.panelMode??value.panelMode,
      panelSide:changes?.panelSide??value.panelSide,
    };
    const next=normalizeVisualPreferences({...value,...requested});
    if(next.dockOrder!==requested.dockOrder||next.panelMode!==requested.panelMode||next.panelSide!==requested.panelSide)return false;
    if(next.dockOrder===value.dockOrder&&next.panelMode===value.panelMode&&next.panelSide===value.panelSide)return false;
    remember();value={...value,dockOrder:next.dockOrder,panelMode:next.panelMode,panelSide:next.panelSide};paint();const saved=persist();
    onLayoutChange(value.layout);
    announcePersistence(saved,'A panelek új dokkolási elrendezése ezen az eszközön elmentve. Az oldal tartalma változatlan.','A panelek új dokkolási elrendezése csak ebben a munkamenetben érvényes, mert a böngésző tárhelye nem használható. Az oldal tartalma változatlan.');
    return true;
  };
  const setPanelGrouping=(mode,side)=>{
    const next=normalizeVisualPreferences({...value,panelMode:mode,panelSide:side});
    if(next.panelMode!==mode||next.panelSide!==side||next.panelMode===value.panelMode&&next.panelSide===value.panelSide)return false;
    remember();value={...value,panelMode:next.panelMode,panelSide:next.panelSide};paint();const saved=persist();
    onLayoutChange(value.layout);
    announcePersistence(saved,'A panelek csoportja ezen az eszközön elmentve. A vászon külön, szabad terület marad.','A panelek csoportja csak ebben a munkamenetben érvényes. A vászon külön, szabad terület marad.');
    return true;
  };
  const setDockTree=tree=>{
    const next=tree===null?null:normalizeWorkspaceDockTree(tree);
    if(tree!==null&&!next)return false;
    if(JSON.stringify(next)===JSON.stringify(value.dockTree||null))return false;
    remember();
    value={...value};
    if(next)value.dockTree=next;else delete value.dockTree;
    paint();const saved=persist();
    announcePersistence(saved,next?'A munkaterület csoportfája ezen az eszközön elmentve. Az oldal tartalma változatlan.':'Visszatértél a klasszikus panel-elrendezéshez. A munkaterület előzménye megmarad; az oldal tartalma nem változott.','A munkaterület elrendezése csak ebben a munkamenetben változott, mert a böngésző tárhelye nem használható. Az oldal tartalma változatlan.');
    return true;
  };
  const enableDockTree=()=>{
    const tree=createWorkspaceDockTree(value,currentDock());
    if(!tree){if(status)status.textContent='A jelenlegi panelbeállításokból nem készíthető biztonságos panel-fa.';return false}
    return setDockTree(tree);
  };
  const setFloatingPosition=(side,x,y)=>{
    if(!panelSides.has(side))return false;
    const next=normalizeFloatingPosition({...value.floatingPosition,[side]:{x,y}})[side];
    const current=value.floatingPosition[side];
    if(next.x===current.x&&next.y===current.y)return false;
    remember();value={...value,floatingPosition:{...value.floatingPosition,[side]:next}};paint();const saved=persist();
    announcePersistence(saved,'A lebegő panel helye ezen az eszközön elmentve. A vászon külön, fedetlen terület marad.','A lebegő panel új helye csak ebben a munkamenetben érvényes; a vászon külön, fedetlen terület marad.');
    return true;
  };
  const updateVisual=(key,next)=>{
    const normalized=normalizeVisualPreferences({...value,[key]:next});
    if(key==='accent'&&normalized.accent!==String(next).toLowerCase()){
      if(status)status.textContent='Válassz olyan hangsúlyszínt, amely jól látható mindkét sötét felületen.';
      if(fields.accent)fields.accent.value=value.accent;
      return false;
    }
    if(normalized[key]===value[key])return true;
    remember();value={...value,...normalized};paint();const saved=persist();
    if(key==='panelMode'||key==='panelSide')onLayoutChange(value.layout);
    announcePersistence(saved,'A munkaterület beállítása ezen az eszközön elmentve.');
    return true;
  };
  const applySnapshot=entry=>{
    value=normalizeWorkspacePreferences(entry.preferences);syncSelectedProfileName();paint();const saved=persist();
    onLayoutChange(value.layout);
    try{applyDockState(normalizeDockState(entry.dock))}catch{}
    return saved;
  };
  const undo=()=>{if(!undoStack.length)return false;redoStack.push(snapshot());const saved=applySnapshot(undoStack.pop());syncHistory();announcePersistence(saved,'A munkaterület lépését visszavontad. Az oldal tartalma nem változott.','A munkaterület lépését visszavontad, de ez csak ebben a munkamenetben érvényes; a böngésző tárhelye nem használható. Az oldal tartalma nem változott.');return true};
  const redo=()=>{if(!redoStack.length)return false;undoStack.push(snapshot());const saved=applySnapshot(redoStack.pop());syncHistory();announcePersistence(saved,'A munkaterület lépését újra alkalmaztad. Az oldal tartalma nem változott.','A munkaterület lépését újra alkalmaztad, de ez csak ebben a munkamenetben érvényes; a böngésző tárhelye nem használható. Az oldal tartalma nem változott.');return true};
  const open=()=>{if(!dialog)return;dialog.showModal();openButton?.setAttribute('aria-expanded','true');fields.layout?.focus({preventScroll:true})};
  const close=()=>{if(dialog?.open)dialog.close()};
  const reset=()=>{
    const defaults={preferences:normalizeWorkspacePreferences(WORKSPACE_PREFERENCE_DEFAULTS),dock:normalizeDockState({})};
    if(JSON.stringify(snapshot())===JSON.stringify(defaults))return false;
    remember();value={...WORKSPACE_PREFERENCE_DEFAULTS,profiles:[]};syncSelectedProfileName();paint();const saved=persist();
    onReset();onLayoutChange(value.layout);
    announcePersistence(saved,'A munkaterület visszaállt az alapbeállításokra ezen az eszközön. Az oldal tartalma változatlan.','A munkaterület ebben a munkamenetben visszaállt az alapbeállításokra; a böngésző tárhelye nem használható, így újranyitáskor a korábbi mentés betöltődhet. Az oldal tartalma változatlan.');
    return true;
  };
  const saveProfile=()=>{
    const name=fields.profileName?truncateProfileName(fields.profileName.value):'';
    if(!name){if(status)status.textContent='Adj rövid nevet a mentendő munkaterületnek.';fields.profileName?.focus();return false}
    if(value.profiles.length>=PROFILE_LIMIT){if(status)status.textContent='Legfeljebb nyolc munkaterület-profilt menthetsz. Törölj egy régit, majd próbáld újra.';return false}
    if(value.profiles.some(profile=>profile.name.localeCompare(name,undefined,{sensitivity:'base'})===0)){if(status)status.textContent='Már van ilyen nevű profil. Válassz másik nevet.';fields.profileName?.focus();return false}
    remember();const generated=nextWorkspaceProfileId(value.profiles,idSequence);idSequence=generated.sequence;
    const id=generated.id;
    value={...value,profiles:[...value.profiles,{id,name,createdAt:Date.now(),appearance:normalizeVisualPreferences(value),dock:currentDock()}]};
    paint();const saved=persist();if(fields.profile)fields.profile.value=id;renderProfiles();
    if(status)status.textContent=saved?`„${name}” munkaterület-profil elmentve ezen az eszközön.`:`„${name}” profil csak ebben a munkamenetben érhető el, mert a böngésző tárhelye nem használható.`;
    return true;
  };
  const renameProfile=()=>{
    const id=fields.profile?.value;
    const profile=value.profiles.find(item=>item.id===id);
    if(!profile){if(status)status.textContent='Válassz ki egy mentett profilt az átnevezéshez.';return false}
    const name=fields.profileName?truncateProfileName(fields.profileName.value):'';
    if(!name){if(status)status.textContent='Adj rövid nevet a kijelölt munkaterület-profilnak.';fields.profileName?.focus();return false}
    if(value.profiles.some(item=>item.id!==id&&item.name.localeCompare(name,undefined,{sensitivity:'base'})===0)){
      if(status)status.textContent='Már van ilyen nevű profil. Válassz másik nevet.';
      fields.profileName?.focus();return false;
    }
    if(profile.name===name){if(status)status.textContent='A kijelölt profil már ezen a néven szerepel.';return false}
    const oldName=profile.name;
    remember();
    value={...value,profiles:value.profiles.map(item=>item.id===id?{...item,name}:item)};
    if(fields.profileName)fields.profileName.value=name;
    paint();const saved=persist();
    if(status)status.textContent=saved
      ?`„${oldName}” profil neve „${name}” lett. Visszavonás elérhető.`
      :`„${oldName}” profil neve erre a munkamenetre „${name}” lett; a böngésző tárhelye nem használható. Visszavonás elérhető.`;
    return true;
  };
  const loadProfile=()=>{
    const profile=value.profiles.find(item=>item.id===fields.profile?.value);
    if(!profile)return false;
    remember();value={...value,...profile.appearance};paint();const saved=persist();onLayoutChange(value.layout);
    try{applyDockState(normalizeDockState(profile.dock))}catch{}
    announcePersistence(saved,`„${profile.name}” munkaterület betöltve. Az oldal tartalma nem változott.`,`„${profile.name}” munkaterület csak erre a munkamenetre töltődött be; a böngésző tárhelye nem használható. Az oldal tartalma nem változott.`);
    return true;
  };
  const deleteProfile=()=>{
    const id=fields.profile?.value;
    if(!id||!value.profiles.some(profile=>profile.id===id))return false;
    const name=value.profiles.find(profile=>profile.id===id)?.name;
    remember();value={...value,profiles:value.profiles.filter(profile=>profile.id!==id)};
    if(fields.profileName&&fields.profileName.value===name)fields.profileName.value='';
    paint();const saved=persist();
    announcePersistence(saved,`„${name}” munkaterület-profil törölve. Visszavonás elérhető.`,`„${name}” profilja csak ebből a munkamenetből törlődött; a böngésző tárhelye nem használható. Visszavonás elérhető.`);
    return true;
  };
  const exportProfile=()=>{
    const profile=value.profiles.find(item=>item.id===fields.profile?.value);
    if(!profile)return false;
    const blob=new Blob([serializeWorkspaceProfile(profile)],{type:'application/json'});
    const href=documentRef.defaultView.URL.createObjectURL(blob);
    const link=documentRef.createElement('a');link.href=href;link.download=profileFileName(profile.name);link.hidden=true;
    documentRef.body.append(link);link.click();link.remove();documentRef.defaultView.setTimeout(()=>documentRef.defaultView.URL.revokeObjectURL(href),0);
    if(status)status.textContent=`„${profile.name}” profilfájl letöltése elindult.`;
    return true;
  };
  const importProfile=async file=>{
    if(!file)return false;
    if(file.size>WORKSPACE_PROFILE_MAX_BYTES){if(status)status.textContent='A profilfájl túl nagy. Legfeljebb 16 KB-os JSON-fájlt válassz.';return false}
    let profile;
    try{profile=parseWorkspaceProfileTransfer(await file.text())}catch{profile=null}
    if(!profile){if(status)status.textContent='A profilfájl nem érvényes vagy nem támogatott formátumú. A mentett munkaterület nem változott.';return false}
    if(value.profiles.length>=PROFILE_LIMIT){if(status)status.textContent='Már nyolc profil van elmentve. Törölj egyet az importálás előtt.';return false}
    if(value.profiles.some(item=>item.name.localeCompare(profile.name,undefined,{sensitivity:'base'})===0)){if(status)status.textContent='Már van ilyen nevű profil. Nevezd át az importált profilt vagy töröld a meglévőt.';return false}
    remember();const generated=nextWorkspaceProfileId(value.profiles,idSequence);idSequence=generated.sequence;
    const imported={...profile,id:generated.id,createdAt:Date.now()};
    value={...value,profiles:[...value.profiles,imported]};paint();const saved=persist();if(fields.profile)fields.profile.value=imported.id;if(fields.profileName)fields.profileName.value=imported.name;renderProfiles();
    if(status)status.textContent=saved?`„${imported.name}” profil ezen az eszközön elmentve. A küldött fájlban lévő futtatható kódot nem használjuk.`:`„${imported.name}” profil csak ebben a munkamenetben érhető el, mert a böngésző tárhelye nem használható. A fájlból származó futtatható kódot nem használjuk.`;
    return true;
  };
  const moveLeftTool=direction=>{
    const tab=fields.leftTool?.value;
    let moved=false;
    try{moved=Boolean(moveDockTab(tab,direction))}catch{}
    if(!moved){if(status)status.textContent='Ezt az eszközt most nem lehet áthelyezni.';return false}
    renderLeftToolOrder();
    if(fields.leftTool)fields.leftTool.value=tab;
    renderLeftToolOrder();
    if(status)status.textContent=`${fields.leftTool?.selectedOptions?.[0]?.textContent?.replace(/^\d+\.\s*/u,'')||'Az eszköz'} új helyre került. Az oldal tartalma nem változott.`;
    return true;
  };
  openButton?.addEventListener('click',()=>{documentRef.querySelector('.more-actions')?.removeAttribute('open');open()});
  closeButton?.addEventListener('click',close);
  dialog?.addEventListener('close',()=>{
    // Native `close` fires in a later task. Do not finish restoring focus
    // from an older close after the dialog has already been opened again.
    const moreActions=openButton?.closest('.more-actions');
    const active=documentRef.activeElement;
    if(dialog.open||moreActions?.open)return;
    openButton?.setAttribute('aria-expanded','false');
    // The native `close` event is queued. If the user has already moved to a
    // different Editor control while it was pending, keep that newer focus
    // target instead of restoring the stale opener and stealing the action.
    const shouldRestoreFocus=!active||active===documentRef.body||active===documentRef.documentElement||active===openButton||dialog.contains(active);
    if(!shouldRestoreFocus)return;
    const moreActionsSummary=moreActions?.querySelector(':scope > summary');
    moreActions?.removeAttribute('open');
    const restoreFocus=()=>{
      if(dialog.open||moreActions?.open)return;
      const current=documentRef.activeElement;
      const stillAtDialogOrigin=!current||current===documentRef.body||current===documentRef.documentElement||current===openButton||dialog.contains(current);
      if(stillAtDialogOrigin)(moreActionsSummary||openButton)?.focus({preventScroll:true});
    };
    // Let the browser finish the native dialog focus restoration first. A
    // queued frame also avoids racing a fast account switch or a new dialog.
    if(documentRef.defaultView?.requestAnimationFrame)documentRef.defaultView.requestAnimationFrame(restoreFocus);
    else documentRef.defaultView?.setTimeout(restoreFocus,0);
  });
  fields.layout?.addEventListener('change',()=>setLayout(fields.layout.value));
  fields.dockOrder?.addEventListener('change',()=>setDockOrder(fields.dockOrder.value));
  fields.panelMode?.addEventListener('change',()=>updateVisual('panelMode',fields.panelMode.value));
  fields.panelSide?.addEventListener('change',()=>updateVisual('panelSide',fields.panelSide.value));
  fields.profile?.addEventListener('change',()=>{
    const profile=value.profiles.find(item=>item.id===fields.profile?.value);
    if(profile&&fields.profileName)fields.profileName.value=profile.name;
    renderProfiles();
  });
  fields.leftTool?.addEventListener('change',renderLeftToolOrder);
  fields.theme?.addEventListener('change',()=>updateVisual('theme',fields.theme.value));
  fields.colorMode?.addEventListener('change',()=>updateVisual('colorMode',fields.colorMode.value));
  fields.density?.addEventListener('change',()=>updateVisual('density',fields.density.value));
  fields.accent?.addEventListener('input',()=>updateVisual('accent',fields.accent.value));
  enableDockTreeButton?.addEventListener('click',enableDockTree);
  classicDockLayoutButton?.addEventListener('click',()=>setDockTree(null));
  saveProfileButton?.addEventListener('click',saveProfile);
  renameProfileButton?.addEventListener('click',renameProfile);
  loadProfileButton?.addEventListener('click',loadProfile);
  deleteProfileButton?.addEventListener('click',deleteProfile);
  importProfileButton?.addEventListener('click',()=>profileFile?.click());
  exportProfileButton?.addEventListener('click',exportProfile);
  profileFile?.addEventListener('change',async()=>{
    const file=profileFile.files?.[0];
    await importProfile(file);
    profileFile.value='';
  });
  moveLeftToolUpButton?.addEventListener('click',()=>moveLeftTool(-1));
  moveLeftToolDownButton?.addEventListener('click',()=>moveLeftTool(1));
  const syncExternalPreferences=event=>{
    if(event.storageArea&&storage&&event.storageArea!==storage)return;
    if(event.key!==null&&event.key!==currentStorageKey&&event.key!==legacyStorageKey)return;
    // A late v1 write must never overwrite a profile-aware v2 workspace.
    if(event.key===legacyStorageKey){
      try{
        const current=JSON.parse(storage?.getItem(currentStorageKey)||'null');
        if(isRecord(current)&&current.version===2)return;
      }catch{}
    }
    const selectedId=fields.profile?.value;
    const previousSelectedName=value.profiles.find(profile=>profile.id===selectedId)?.name||'';
    let next;
    try{next=event.key===null?normalizeWorkspacePreferences({}):readWorkspacePreferences(storage,currentStorageKey,legacyStorageKey)}catch{next=normalizeWorkspacePreferences({})}
    if(JSON.stringify(next)===JSON.stringify(value))return;
    try{onExternalChange({source:'storage',area:'appearance',reset:event.key===null})}catch{}
    // History from this tab is based on an older shared workspace. Keeping it
    // would let a later Undo silently replace the state received from another tab.
    value=next;undoStack=[];redoStack=[];
    const nextSelectedName=value.profiles.find(profile=>profile.id===selectedId)?.name||'';
    if(fields.profileName&&fields.profileName.value===previousSelectedName&&nextSelectedName!==previousSelectedName)fields.profileName.value=nextSelectedName;
    paint();
    try{onLayoutChange(value.layout,{save:false})}catch{}
    if(status)status.textContent='Egy másik szerkesztőlapon megváltozott a munkaterület. A friss beállításokat megjelenítettük, a régi visszavonási előzményt töröltük. Az oldal tartalma nem változott.';
  };
  const clearExternalDockHistory=({reset=false}={})=>{
    undoStack=[];redoStack=[];syncHistory();
    if(status)status.textContent=reset
      ?'Egy másik szerkesztőlapon alaphelyzetbe állították a munkaterületet. A régi visszavonási előzményt töröltük. Az oldal tartalma nem változott.'
      :'Egy másik szerkesztőlapon megváltozott a panelek állapota. A friss munkaterületet megjelenítettük, a korábbi visszavonási előzményt töröltük. Az oldal tartalma nem változott.';
  };
  const applyAccountPreferences=(preferences,{saveLocal=true}={})=>{
    if(!isRecord(preferences))return false;
    const normalized=normalizeWorkspacePreferences(preferences);
    value={...normalized,profiles:value.profiles};undoStack=[];redoStack=[];
    syncSelectedProfileName();paint();
    if(saveLocal)persist({notify:false});
    try{onLayoutChange(value.layout,{save:false})}catch{}
    return true;
  };
  const reportDockStorageUnavailable=()=>{
    if(status)status.textContent='A munkaterület beállításai csak ebben a munkamenetben érvényesek, mert a panelállapot tárhelyes mentése nem ellenőrizhető. Az oldal tartalma változatlan.';
  };
  documentRef.defaultView?.addEventListener?.('storage',syncExternalPreferences);
  undoButton?.addEventListener('click',undo);redoButton?.addEventListener('click',redo);
  resetButton?.addEventListener('click',reset);
  paint();
  return {get value(){return normalizeWorkspacePreferences(value)},setLayout,setDockOrder,setDockLayout,setPanelGrouping,setDockTree,enableDockTree,setFloatingPosition,open,close,remember,undo,redo,saveProfile,renameProfile,loadProfile,deleteProfile,importProfile,exportProfile,reset,applyAccountPreferences,setPreferenceOwner,hasPreferenceCache:()=>preferenceCachePresent,syncDockControls:renderLeftToolOrder,clearExternalDockHistory,reportDockStorageUnavailable,destroy(){documentRef.defaultView?.removeEventListener?.('storage',syncExternalPreferences)}};
}
