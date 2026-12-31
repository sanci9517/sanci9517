import {componentFamilyStyleFieldDescriptor} from './component-family-slot-fields.js?v=20261230-typed-slots-v10';
import {previewAuthoredBreakpointMigration} from './authored-breakpoint-migration.js';
import {compileAuthoredBreakpointRegistry} from './authored-breakpoint-registry.js';
import {resolveNodeStyle,safeCssText} from './canvas-engine.js?authored-breakpoints=v1';
import {getNodeVisibilityState} from './visibility.js?authored-breakpoints=v1';
import {bindAuthoredViewport} from './authored-breakpoint-viewport.js';
import {normalizeContainerResponsive,patchContainerResponsive} from './container-responsive.js?v=20261222-res013-font-registry-v2&yts=L';
import {normalizePageViewTransition} from './page-view-transition.js?v=20261222-res013-font-registry-v2&yts=L';
/*
 * Sanci9517 Visual Editor v2 — canonical command engine.
 *
 * UI, future AI and integrations must use these structured mutations instead
 * of changing the Page Model directly. Validation and history stay centralized.
 */

import {isServiceFormNode,introducesServiceFormChildren,SERVICE_FORM_CHILD_MESSAGE} from './service-form-hierarchy.js?v=20261225-form-hierarchy-v1&yts=L';
import {replacePageMediaReferences} from './media-reference-replacement.js?v=20261224-d06-icon-media-v1&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import { canContain, cloneDocument, createEmptyRichText, createNode, getNode, normalizeRichText } from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import { assertValidEditorDocument } from './validation.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import { activePage, clearSelection, setSelection, refreshHistoryDirty, HISTORY_LIMIT,authoredRegistryForState,canAuthorBreakpoints } from './state.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import { createDefaultScheduleConfig, normalizeScheduleConfig } from './schedule-schema.js?v=20261205-runtime-parity-v1&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&rive=v1';
import {isStructuredType,createElementContent,normalizeElementContent} from './element-content.js?v=20261222-res013-font-registry-v2';
import {defaultDividerStyle,normalizeDividerStyle} from './decorative-elements.js?v=20261222-res013-font-registry-v2&yts=L';
import {defaultCardContent,normalizeCardContent} from './card-content.js?v=20261222-res013-font-registry-v2';
import {defaultCountdownContent} from './countdown-content.js';
import {defaultSocialLinks} from './social-links.js';
import {defaultEmbedContent} from './creator-embed.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&creator-layout=v1&twitch-adaptive=v7';
import {defaultCodeSnippet} from './code-snippet.js';
import {AUTHORED_ONLY_CONTENT_TYPES, normalizeElementContent as normalizeAuthoredElementContent, CONTENT_TYPES } from './authored-content.js?v=20261224-d06-icon-media-v1&native-states=v1&live-state=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1&dropdown-escape=v1';
import {normalizeAccessibility,remapDuplicateAnchors} from './accessibility.js?v=20261203-editor-functional-batch-v1';
import {normalizeStatePatch} from './state-styles.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import { applyStyleSnapshot, STYLE_SNAPSHOT_PROPERTIES } from './style-snapshot.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {NAMED_LAYOUT_KEYS,namedLayoutValuePatch} from './named-layout-presets.js?v=20261230-named-layout-presets-v1';
import { layoutPresetPatch, layoutMode, CHILD_LAYOUT_DEFAULTS, isLayoutPropertyRelevant } from './layout-presets.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {VISIBILITY_DEVICES,normalizeVisibility} from './visibility.js?authored-breakpoints=v1';
import {isSafeResponsivePropertyKey} from './responsive.js?v=20261203-editor-components-responsive-v2';
import {trackInspectorStylePatch} from './inspector-style-contract.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {listProperties,STRICT_DESIGN_STYLE_KEYS,isAllowlistedDesignControlStyle} from './property-registry.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {normalizeInspectorValue} from './property-values.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&d06-bounds=v1&authored-breakpoints=v1';
import {normalizeOpenGraphMetadata} from './seo-metadata.js?v=20261215-editor-page-seo-v1';
import {getElementContentProfileMetadata} from './content-profiles.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {createNodeClipboard,isNodeClipboardForPage} from './node-clipboard.js?v=20261217-clipboard-tenant-fence-v1&authored-breakpoints=v1';
import { instantiateEditorBlock, instantiateCustomEditorBlock } from './editor-blocks.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v3';
import {validateLibraryEntry,isLinkedComponentInstance,makeLinkedComponentReference,getLibraryInstanceState,compareLibraryInstance,compareLibraryInstanceAlternative,assertLibraryInstanceReplacementExpectation,assertLibraryInstanceBatchExpectation,planLibraryInstanceMerge,compareLibraryFamilyTextOverrideSwitch,planLibraryFamilyTextOverrideSwitch} from './component-instances.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&av=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&bp=v1&slot-overrides=v27';
import {patchMotionKeyframes,patchPageMotionChain,resolvePageMotionChain} from './motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
import {planHierarchyPlacement} from './layer-drop.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L';
import {MAX_PAGE_HIERARCHY_DEPTH} from './hierarchy-limits.js?v=20261125-edt016-child-reference-limit-v1';
import {detachPageAnchorReferences} from './page-anchor-references.js?v=20261220-edt011-anchor-deletion-v1';

// Programmatic callers (including future AI commands) must cross the same
// typed style contract as the Inspector. Untouched legacy properties remain
// readable; known fields are validated on explicit mutation, not on import.
function validatedStylePatch(node,patch){
  if(!patch||typeof patch!=='object'||Array.isArray(patch))throw Error('Invalid style patch');
  const properties=new Map(listProperties({nodeType:node.type}).filter(p=>p.responsive).map(p=>[p.key,p]));
  const entries=Object.entries(patch);
  if(entries.length>280||!entries.every(([key])=>isSafeResponsivePropertyKey(key)))throw Error('Invalid responsive property key');
  return Object.fromEntries(entries.map(([key,value])=>{
    if(value===undefined||value===null||value==='')return [key,value];
    const property=properties.get(key);
    if(STRICT_DESIGN_STYLE_KEYS.includes(key)){
      if(!property)throw Error('A kijelölt elem nem támogatja ezt a vizuális beállítást.');
      const normalized=normalizeInspectorValue(property,value);
      if(!isAllowlistedDesignControlStyle(key,normalized,node.type))throw Error('Érvénytelen vizuális beállítás.');
      return [key,normalized];
    }
    if(property){const normalized=normalizeInspectorValue(property,value);return [key,normalized===String(value).trim()?value:normalized]}
    // Existing dedicated geometry/background/layout routes still own their
    // fields. Do not silently coerce arbitrary objects into authored CSS.
    if(typeof value!=='string'&&!(typeof value==='number'&&Number.isFinite(value)))throw Error(`Invalid style property value: ${key}`);
    return [key,value];
  }));
}

function assertLayoutContextPatch(node,parent,device,patch,registry){
  const candidateNode={...node,responsive:{...node.responsive,[device]:{...(node.responsive?.[device]??{}),...patch}}};
  const properties=new Map(listProperties({nodeType:node.type}).filter(item=>item.responsive).map(item=>[item.key,item]));
  for(const [key,value] of Object.entries(patch)){
    if(value===undefined||value===null||value==='')continue;
    const property=properties.get(key);
    if(property?.layoutContext&&!isLayoutPropertyRelevant(property,candidateNode,parent,device,registry))throw new Error('Ez az elrendezési beállítás ezen a nézeten nem alkalmazható.');
  }
}

function assertBaseStyleLayoutContext(node,parent,patch,registry){
  const candidateNode={...node,style:{...node.style,...patch}};
  const properties=new Map(listProperties({nodeType:node.type}).filter(item=>item.responsive).map(item=>[item.key,item]));
  for(const [key,value] of Object.entries(patch)){
    if(value===undefined||value===null||value==='')continue;
    const property=properties.get(key);
    if(property?.layoutContext&&!(registry?.ids??['desktop','tablet','mobile']).some(device=>isLayoutPropertyRelevant(property,candidateNode,parent,device,registry)))throw new Error('Ez az elrendezési beállítás egyik nézeten sem alkalmazható.');
  }
}

function requirePage(state) {
  const page = activePage(state);
  if (!page) throw new Error('Active page not found');
  return page;
}

function requireNode(state, nodeId, { allowLocked = false } = {}) {
  const page = requirePage(state);
  const node = getNode(page, nodeId);
  if (!node) throw new Error(`Node not found: ${nodeId}`);
  if (!allowLocked && node.locked) throw new Error(`Node is locked: ${nodeId}`);
  requireUnlockedAncestors(page,node);
  return { page, node };
}

function replaceLibraryInstance(draft,page,node,resolved,{finalize=true}={}){
    const nodeId=node.id;
    const fresh=instantiateCustomEditorBlock(resolved.snapshot,draft.document),freshRoot=fresh.nodes[fresh.rootId];
    // Preserve the externally addressable wrapper ID and its placement.
    // The guard has already rejected local edits, descendant anchors and
    // external declarative references into the children to be replaced.
    const oldIds=collectDescendants(page,nodeId);oldIds.delete(nodeId);
    for(const id of oldIds)delete page.nodes[id];
    delete fresh.nodes[fresh.rootId];
    for(const copy of Object.values(fresh.nodes)){
      if(Object.hasOwn(page.nodes,copy.id))throw new Error('A komponens elemazonosítója ütközik egy meglévő elemmel.');
      if(copy.parentId===freshRoot.id)copy.parentId=nodeId;
      page.nodes[copy.id]=copy;
    }
    freshRoot.id=nodeId;freshRoot.parentId=node.parentId;
    page.nodes[nodeId]=freshRoot;
    remapDuplicateAnchors([freshRoot,...Object.values(fresh.nodes)],page.nodes);
    freshRoot.component=makeLinkedComponentReference(page,nodeId,resolved,draft.document.siteId);
    if(finalize){setSelection(draft,[nodeId],nodeId);bumpRevision(draft.document)}
}

function requireUnlockedAncestors(page,node){
  let ancestorId=node?.parentId;
  const seen=new Set([node?.id]);
  while(ancestorId){
    if(seen.has(ancestorId)||seen.size>MAX_PAGE_HIERARCHY_DEPTH)throw Error('Invalid hierarchy lineage');
    seen.add(ancestorId);
    const ancestor=getNode(page,ancestorId);
    if(!ancestor)throw new Error(`Parent not found: ${ancestorId}`);
    if(ancestor.locked)throw new Error(`Cannot modify a descendant of locked node: ${ancestorId}`);
    ancestorId=ancestor.parentId;
  }
}

// A bounded synchronous batch can contain at most one action per permitted
// page node. Oversized requests fail before starting a transaction.
export const MAX_BATCH_ACTIONS = 1000;

function snapshot(state) { return cloneDocument(state.document); }
function historyLimit(state) {
  return Number.isSafeInteger(state.history.limit) && state.history.limit >= 0 ? Math.min(state.history.limit,HISTORY_LIMIT) : HISTORY_LIMIT;
}
function trimHistory(state) {
  const {past,future}=state.history;
  // Retain the nearest edits on each side if a caller lowers the limit.
  const excess=past.length+future.length-historyLimit(state);
  if(excess>0){const fromPast=Math.min(past.length,excess);past.splice(0,fromPast);future.splice(0,excess-fromPast)}
}
function makeHistoryEntry(state,before,action,selectionBefore) {
  return { action: structuredClone(action), before, after: snapshot(state),
    selectionBefore: structuredClone(selectionBefore), selectionAfter: structuredClone(state.selection),
    positionBefore: state.history.position, positionAfter: state.history.nextPosition, timestamp: Date.now() };
}
function pushHistory(state, entry, coalescing) {
  const history=state.history, previous=history.past.at(-1);
  // Coalesce before eviction: a typing burst at the history limit must not
  // evict an unrelated older edit or lose the original Undo snapshot. Never
  // fold across Save, Undo, Redo, a redo branch, or a pending server Save.
  const canMerge=Boolean(coalescing?.group && previous && state.persistence.dirty &&
    !state.persistence.saving && !history.future.length && previous.typingGroup===coalescing.group &&
    previous.coalesceEpoch===history.coalesceEpoch && previous.positionAfter===entry.positionBefore &&
    previous.action.type===entry.action.type && previous.action.payload?.nodeId===entry.action.payload?.nodeId &&
    entry.timestamp>=previous.timestamp && entry.timestamp-previous.timestamp<=coalescing.interval);
  if(coalescing?.group){entry.typingGroup=coalescing.group;entry.coalesceEpoch=history.coalesceEpoch}
  if(canMerge){
    history.past[history.past.length-1]={...entry,before:previous.before,selectionBefore:previous.selectionBefore,positionBefore:previous.positionBefore};
  }else history.past.push(entry);
  history.position=entry.positionAfter;history.nextPosition++;
  history.future=[];trimHistory(state);
  refreshHistoryDirty(state);state.persistence.error=null;
}
function record(state, before, action, selectionBefore, coalescing) {
  const transaction=state.history.transaction;
  if(transaction){
    if(transaction.actions.length>=MAX_BATCH_ACTIONS)throw new Error('Maximum history transaction action count exceeded');
    transaction.actions.push(structuredClone(action));
    state.persistence.dirty=true;state.persistence.error=null;
    return;
  }
  pushHistory(state,makeHistoryEntry(state,before,action,selectionBefore),coalescing);
}
function commit(state, action, mutate) {
  const before = snapshot(state);
  const selectionBefore = structuredClone(state.selection);
  const persistenceBefore = structuredClone(state.persistence);
  try {
    mutate(state);
    assertValidEditorDocument(state.document,{registry:authoredRegistryForState(state)});
    if(introducesServiceFormChildren(before,state.document))throw new Error(SERVICE_FORM_CHILD_MESSAGE);
    record(state, before, action, selectionBefore, state.runtime.coalescing);
    return state;
  }catch(error){
    state.document=before;state.selection=selectionBefore;state.persistence=persistenceBefore;throw error;
  }
}
function moveHistory(state,undo) {
  if(state.history.transaction)throw new Error('Cannot change history during an active transaction');
  const {past,future}=state.history;
  const source=undo?past:future, target=undo?future:past;
  const entry=source.at(-1);if(!entry)return state;
  const document=cloneDocument(undo?entry.before:entry.after);
  if(document.siteId!==state.document.siteId||document.activePageId!==state.document.activePageId)throw new Error('History snapshot belongs to a different site or page');
  // Historical snapshots may be pre-existing repairable drafts; allow the
  // same recovery exceptions as loadPage, but never invalid tree structure.
  assertValidEditorDocument(document,{allowInvalidAuthoredContent:true,allowInvalidPageInteractions:true,registry:authoredRegistryForState(state,document)});
  const selection=undo?entry.selectionBefore:entry.selectionAfter;
  state.document=document;
  setSelection(state,selection?.ids??state.selection.ids,selection?.primaryId??state.selection.primaryId);
  source.pop();target.push(entry);
  trimHistory(state);
  state.history.position=undo?entry.positionBefore:entry.positionAfter;
  state.history.coalesceEpoch++;refreshHistoryDirty(state);
  return state;
}
function collectDescendants(page, nodeId, result = new Set()) {
  if (result.has(nodeId)) return result;
  result.add(nodeId);
  for (const childId of page.nodes[nodeId]?.children ?? []) collectDescendants(page, childId, result);
  return result;
}

// Deletion and duplication affect the complete subtree, not just its root.
// A locked descendant must not be deleted indirectly or copied through the
// duplicate command while the equivalent clipboard operation rejects it.
function findLockedNode(page, nodeId) {
  const pending = [nodeId], visited = new Set();
  while (pending.length) {
    const id = pending.pop();
    if (visited.has(id)) continue;
    visited.add(id);
    const node = getNode(page, id);
    if (!node) continue;
    if (node.locked) return node;
    pending.push(...node.children);
  }
  return null;
}
export function containsLockedNode(page, nodeId) {
  return Boolean(findLockedNode(page, nodeId));
}
function requireUnlockedSubtree(page, nodeId) {
  const locked = findLockedNode(page, nodeId);
  if (locked) throw new Error(`Cannot modify a subtree containing a locked node: ${locked.id}`);
}

function detachPageActionsTargeting(page, targetIds) {
  const updates = [];
  for (const node of Object.values(page.nodes)) {
    if (targetIds.has(node.id) || !Array.isArray(node.interactions)) continue;
    const filtered = node.interactions.filter((action) => !targetIds.has(action?.targetId));
    if (filtered.length === node.interactions.length) continue;
    // Referential-integrity cleanup is itself a model mutation. Reject the
    // operation rather than silently editing a locked surviving action source.
    if (node.locked) throw new Error(`Cannot remove a page action from locked node: ${node.id}`);
    requireUnlockedAncestors(page,node);
    updates.push([node,filtered]);
  }
  for (const [node,filtered] of updates) node.interactions=filtered;
}
function detachPageAnchorsTargeting(page,targetIds){
  return detachPageAnchorReferences(page,targetIds,node=>{
    if(node.locked)throw new Error(`Cannot remove an anchor link from locked node: ${node.id}`);
    requireUnlockedAncestors(page,node);
  });
}
function removeFromParent(page, nodeId) {
  const node = page.nodes[nodeId];
  if (node?.parentId && page.nodes[node.parentId]) page.nodes[node.parentId].children = page.nodes[node.parentId].children.filter((id) => id !== nodeId);
}
function requireUnlockedParent(page, parentId, operation) {
  const parent = getNode(page, parentId);
  if (!parent) throw new Error('Parent not found');
  if (parent.locked) throw new Error(`Cannot ${operation} children of locked node: ${parentId}`);
  requireUnlockedAncestors(page,parent);
  return parent;
}
function insertChild(parent, nodeId, index) {
  const safeIndex = Number.isInteger(index) ? Math.max(0, Math.min(index, parent.children.length)) : parent.children.length;
  parent.children.splice(safeIndex, 0, nodeId);
}
// Preview and command admission share one planner; do not make a history
// entry or change persistence state for either a denied or no-op move.
function moveHierarchy(state,type,nodeId,parentId,index){
  const page=requirePage(state),planned=planHierarchyPlacement(page,nodeId,parentId,index);
  if(planned.noOp)return state;
  const payload=type==='hierarchy.reparent'?{nodeId,parentId,index:planned.index}:{nodeId,index:planned.index};
  return commit(state,{type,payload},draft=>{
    const current=requirePage(draft),node=getNode(current,nodeId),parent=getNode(current,planned.parentId);
    removeFromParent(current,nodeId);
    node.parentId=parent.id;
    insertChild(parent,nodeId,planned.index);
    bumpRevision(draft.document);
  });
}

// Root appearance was previously dropped by the public renderer. Enable
// parity only after an explicit Editor style edit, preserving legacy pages.
function markRootAppearance(page, node) {
  if (node.id === page.rootId) {
    node.metadata = { ...(node.metadata ?? {}), rootStyleVersion: 1 };
  }
}
function remapInternalPageActionTargets(copies,idMap){
  for(const copy of copies){
    if(!Array.isArray(copy.interactions))continue;
    copy.interactions=copy.interactions.map(interaction=>{
      const targetId=idMap.get(interaction?.targetId);
      return targetId?{...interaction,targetId}:interaction;
    });
  }
}
// Detached block insertion is one canonical mutation. A curated pattern or
// selection snapshot supplies only a new validated subtree; parent validation,
// anchor remapping, dirty revision, selection and undo remain centralized.
function insertDetachedBlock(draft, block, parentId, index) {
  const page = requirePage(draft);
  const targetParent = requireUnlockedParent(page, parentId ?? page.rootId, 'insert a block into');
  const root = block.nodes[block.rootId];
  if (!root || !canContain(targetParent, root.type)) throw new Error('A kijelölt hely nem fogadja be a blokkot.');
  const copies = Object.values(block.nodes);
  for (const copy of copies) {
    if (Object.hasOwn(page.nodes, copy.id)) throw new Error('A blokk elemazonosítója ütközik egy meglévő elemmel.');
    page.nodes[copy.id] = copy;
  }
  remapDuplicateAnchors(copies, page.nodes);
  root.parentId = targetParent.id;
  insertChild(targetParent, root.id, index);
  setSelection(draft, [root.id], root.id);
  bumpRevision(draft.document);
  return root;
}
function bumpRevision(document) {
  document.revision = (document.revision ?? 0) + 1;
  const page = document.pages?.[document.activePageId];
  if (page) page.revision = (page.revision ?? 0) + 1;
}

const breakpointReviews=new WeakMap();
function geometryComparison(before,after){
 const current=compileAuthoredBreakpointRegistry(before.settings?.authoredBreakpoints),next=compileAuthoredBreakpointRegistry(after.settings?.authoredBreakpoints);
 const samples=new Set([390,768,1440]);for(const registry of [current,next])for(const row of registry.registry.scopes)if(row.maxWidth!==null)for(const delta of [-1,0,1])samples.add(row.maxWidth+delta);
 const signature=value=>JSON.stringify(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)));
 return [...samples].sort((a,b)=>a-b).map(width=>{const beforeScope=current.scopeForWidth(width),afterScope=next.scopeForWidth(width);let styleChanged=0,visibilityChanged=0;
  for(const id of Object.keys(before.nodes)){if(signature(resolveNodeStyle(before.nodes[id],beforeScope,current))!==signature(resolveNodeStyle(after.nodes[id],afterScope,next)))styleChanged++;if(getNodeVisibilityState(before,id,beforeScope,current).effectiveVisible!==getNodeVisibilityState(after,id,afterScope,next).effectiveVisible)visibilityChanged++;}
  return Object.freeze({width,beforeScope,afterScope,styleChanged,visibilityChanged});
 });
}
/** Local review capability. The full before bytes stay private, not in command
 * history, and any subsequent edit, stale page, or reuse invalidates it. The
 * count preview is model-derived, not a measured browser layout; the UI must
 * show that distinction. No mutation until the explicit apply command. */
export function previewBreakpointCommand(state,nextRegistry,remap={}){
 if(!canAuthorBreakpoints(state))throw Error('A szerkesztett töréspont parancs nincs engedélyezve.');const document=state.document,page=requirePage(state);
 requireNode(state,page.rootId);const binding={siteId:document.siteId,pageId:page.id,expectedDocumentRevision:document.revision,expectedPageRevision:page.revision};const before=JSON.stringify(document),migration=previewAuthoredBreakpointMigration(document,binding,nextRegistry,remap),candidate=migration.document.pages[page.id];
 const review=Object.freeze({pageId:page.id,documentRevision:document.revision,pageRevision:page.revision,registry:Object.freeze(compileAuthoredBreakpointRegistry(candidate.settings.authoredBreakpoints).registry),movedReferences:migration.movedReferences,samples:Object.freeze(geometryComparison(page,candidate))});
 breakpointReviews.set(review,{state,before,candidate:migration.document});return review;
}
const previewGeometryKeys=new Set(['display','position','width','minWidth','maxWidth','height','minHeight','maxHeight','left','top','right','bottom','margin','marginTop','marginRight','marginBottom','marginLeft','padding','paddingTop','paddingRight','paddingBottom','paddingLeft','gap','rowGap','columnGap','flexDirection','flexWrap','flexGrow','flexShrink','flexBasis','alignItems','alignContent','alignSelf','justifyContent','justifyItems','justifySelf','gridTemplateRows','gridTemplateColumns','gridColumn','gridRow','gridAutoFlow','gridAutoRows','gridAutoColumns','order','fontSize','fontWeight','lineHeight','letterSpacing','textAlign','whiteSpace','overflow','overflowWrap','borderWidth','borderStyle','borderRadius','color','backgroundColor','opacity','visibility','boxSizing']);
const inertValue=value=>typeof value==='number'&&Number.isFinite(value)?String(value):typeof value==='string'&&value.length<=512&&!/[;{}<>\\]/.test(value)&&!/(?:url|image-set|expression|var)\s*\(/i.test(value)?safeCssText(value):'';
function geometryLayout(document,width){const page=document.pages[document.activePageId],registry=compileAuthoredBreakpointRegistry(page.settings?.authoredBreakpoints),scope=registry.scopeForWidth(width);const view=id=>{const node=page.nodes[id];if(!getNodeVisibilityState(page,id,scope,registry).effectiveVisible)return null;const resolved=resolveNodeStyle(node,scope,registry),style={};for(const key of previewGeometryKeys){const value=inertValue(resolved[key]);if(value)style[key]=value;}const plainText=typeof node.props?.text==='string'?node.props.text.slice(0,160):'';return {id,type:String(node.type).slice(0,40),text:plainText,style,children:node.children.map(view).filter(Boolean)};};return {scope,width,root:view(page.rootId)};}
/** An inert layout-only projection for actual browser width review. Does not
 * copy links, media IDs, fonts, scripts, form/provider widgets or custom code.
 * The private review token binds exact source and candidate; no writes. */
export function breakpointGeometryPreview(review,width){const evidence=breakpointReviews.get(review);if(!evidence||JSON.stringify(evidence.state.document)!==evidence.before||!review.samples.some(sample=>sample.width===width))throw Error('A töréspont áttekintése elavult.');return {before:geometryLayout(evidence.state.document,width),after:geometryLayout(evidence.candidate,width)};}
export const commands = Object.freeze(Object.assign(Object.create(null),{
  'page.breakpoints.apply':(state,{review}={})=>{const evidence=breakpointReviews.get(review);if(!evidence||evidence.state!==state||!canAuthorBreakpoints(state)||JSON.stringify(state.document)!==evidence.before)throw Error('A töréspont-változtatás áttekintése elavult vagy hiányzik.');breakpointReviews.delete(review);return commit(state,{type:'page.breakpoints.apply',payload:{registry:structuredClone(review.registry),movedReferences:review.movedReferences}},draft=>{requireNode(draft,requirePage(draft).rootId);draft.document=cloneDocument(evidence.candidate);bumpRevision(draft.document);});},
  'container.responsive.batch':(state,{nodeIds,patch}={})=>commit(state,{type:'container.responsive.batch',payload:{nodeIds:structuredClone(nodeIds),patch:structuredClone(patch)}},draft=>{
    if(!Array.isArray(nodeIds)||nodeIds.length<1||nodeIds.length>500||nodeIds.some(id=>typeof id!=='string')||new Set(nodeIds).size!==nodeIds.length)throw new Error('Érvénytelen konténer-kijelölés.');
    const updates=nodeIds.map(id=>{const {node}=requireNode(draft,id);return {node,next:patchContainerResponsive(node,patch)}});
    if(updates.every(({node,next})=>JSON.stringify(next)===JSON.stringify(node.metadata?.containerResponsive)))return;
    for(const {node,next} of updates)node.metadata={...(node.metadata||{}),containerResponsive:next};bumpRevision(draft.document);
  }),
  'container.responsive.set':(state,{nodeId,value}={})=>commit(state,{type:'container.responsive.set',payload:{nodeId,value:structuredClone(value)}},draft=>{const {node}=requireNode(draft,nodeId);const next=normalizeContainerResponsive(value,node);if(JSON.stringify(next)===JSON.stringify(node.metadata?.containerResponsive))return;node.metadata={...(node.metadata||{}),containerResponsive:next};bumpRevision(draft.document)}),
  'page.view-transition.set':(state,{value}={})=>commit(state,{type:'page.view-transition.set',payload:{value}},draft=>{const page=requirePage(draft);requireNode(draft,page.rootId);const next=normalizePageViewTransition(value);if(next===(page.metadata?.viewTransition??'none'))return;page.metadata={...(page.metadata||{}),viewTransition:next};bumpRevision(draft.document)}),
  'page.open-graph.set':(state,{value}={})=>commit(state,{type:'page.open-graph.set',payload:{value:structuredClone(value)}},draft=>{const page=requirePage(draft),next=normalizeOpenGraphMetadata(value);if(JSON.stringify(next)===JSON.stringify(page.metadata?.openGraph||{}))return;page.metadata={...(page.metadata||{}),openGraph:next};bumpRevision(draft.document)}),
  'media.references.replace':(state,payload)=>commit(state,{type:'media.references.replace',payload:structuredClone(payload)},draft=>{replacePageMediaReferences(draft.document,payload);bumpRevision(draft.document)}),
  'page.motion-chain.set':(state,{device,ids}={})=>commit(state,{type:'page.motion-chain.set',payload:{device,ids:structuredClone(ids)}},draft=>{
    const page=requirePage(draft);requireNode(draft,page.rootId);
    const registry=authoredRegistryForState(draft),previous=resolvePageMotionChain(page,device,registry);
    if(!previous.valid)throw new Error('Az eseménylánc sérült; állíts vissza egy érvényes revíziót.');
    const next=patchPageMotionChain(page,device,ids,registry);
    for(const id of new Set([...previous.ids,...(ids||[])]))requireNode(draft,id);
    if(JSON.stringify(next)===JSON.stringify(page.metadata))return;
    page.metadata=next;bumpRevision(draft.document);
  }),
  'motion.keyframes.set':(state,{nodeId,device,value}={})=>commit(state,{type:'motion.keyframes.set',payload:{nodeId,device,value:structuredClone(value)}},draft=>{const {node}=requireNode(draft,nodeId);const metadata=patchMotionKeyframes(node,device,value,authoredRegistryForState(draft));if(JSON.stringify(metadata)===JSON.stringify(node.metadata))return;node.metadata=metadata;bumpRevision(draft.document)}),
  'states.set':(state,{nodeId,state:mode,device,patch}={})=>commit(state,{type:'states.set',payload:{nodeId,state:mode,device,patch:structuredClone(patch)}},draft=>{const {node}=requireNode(draft,nodeId);node.states=normalizeStatePatch(node,mode,device,patch,authoredRegistryForState(draft));node.metadata={...node.metadata,stateVersion:1};bumpRevision(draft.document)}),
  'content.properties.set':(state,{nodeId,patch}={})=>commit(state,{type:'content.properties.set',payload:{nodeId,patch:structuredClone(patch)}},draft=>{const {node}=requireNode(draft,nodeId);node.props=normalizeAuthoredElementContent(node,patch);node.metadata={...node.metadata,contentVersion:1};bumpRevision(draft.document)}),
  'accessibility.set':(state,{nodeId,patch}={})=>commit(state,{type:'accessibility.set',payload:{nodeId,patch:structuredClone(patch)}},draft=>{const {page,node}=requireNode(draft,nodeId);node.accessibility=normalizeAccessibility(node,patch,page.nodes);node.metadata={...node.metadata,a11yVersion:1};bumpRevision(draft.document)}),
  'root.appearance.enable':(state,{nodeId}={})=>commit(state,{type:'root.appearance.enable',payload:{nodeId}},draft=>{const {node}=requireNode(draft,nodeId);if(node.type!=='root')throw new Error('Csak az oldal gyökerén használható.');node.metadata={...node.metadata,editorRootVersion:1};bumpRevision(draft.document)}),
  'layout.preset.apply': (state, {nodeId,presetId}={}) => commit(state,{type:'layout.preset.apply',payload:{nodeId,presetId}},draft=>{
    const {node}=requireNode(draft,nodeId);Object.assign(node,layoutPresetPatch(node,presetId,authoredRegistryForState(draft)));bumpRevision(draft.document);
  }),
  'layout.named-preset.apply': (state,{nodeId,layout}={}) => commit(state,{type:'layout.named-preset.apply',payload:{nodeId,layout:structuredClone(layout)}},draft=>{
    const {page,node}=requireNode(draft,nodeId),registry=authoredRegistryForState(draft),properties=listProperties({nodeType:node.type}),parent=node.parentId?getNode(page,node.parentId):null;
    const contract={lookup:id=>properties.find(p=>p.id===id)??null,normalize:(property,value)=>{const normalized=normalizeInspectorValue(property,value);if(!isAllowlistedDesignControlStyle(property.key,normalized,node.type))throw Error('Érvénytelen elrendezési mező.');return normalized}};
    const next=namedLayoutValuePatch(node,registry,layout,contract),candidate={...node,...next};
    for(const target of layout.targets){const patch=validatedStylePatch(candidate,Object.fromEntries(target.entries.map(e=>[e.key,e.value])));assertLayoutContextPatch(candidate,parent,target.device,patch,registry)}
    // Remove layout-only historical Inspector markers, then record exactly
    // the canonical target fields. Never leave a factory preset ID or the
    // creator's private personal preset ID/name in Page Model metadata.
    const styleContract=next.metadata.inspectorStyleContract;
    if(styleContract?.version===1&&Array.isArray(styleContract.fields)){
      const scopes=new Set(['style',...layout.targets.map(t=>t.device)]),fields=styleContract.fields.filter(field=>{if(typeof field!=='string')return true;const [scope,key,...rest]=field.split(':');return rest.length||!scopes.has(scope)||!NAMED_LAYOUT_KEYS.includes(key)});
      if(fields.length)next.metadata.inspectorStyleContract={...styleContract,fields};else delete next.metadata.inspectorStyleContract;
    }
    Object.assign(node,next);
    for(const target of layout.targets)trackInspectorStylePatch(node,target.device,Object.fromEntries(target.entries.map(e=>[e.key,e.value])),registry);
    bumpRevision(draft.document);
  }),
  'layout.children.auto': (state, {nodeId,device}={}) => commit(state,{type:'layout.children.auto',payload:{nodeId,device}},draft=>{
    const {node}=requireNode(draft,nodeId);
    const registry=authoredRegistryForState(draft);if(!(registry?.ids??['desktop','tablet','mobile']).includes(device)||!['flex','grid'].includes(layoutMode(node,device,registry)))throw new Error('Válassz Flex vagy Grid tárolót és érvényes nézetet.');
    for(const id of node.children){const {node:child}=requireNode(draft,id);child.responsive={...child.responsive,[device]:{...child.responsive?.[device],...CHILD_LAYOUT_DEFAULTS}}}
    bumpRevision(draft.document);
  }),
  'selection.set': (state, { ids = [], primaryId } = {}) => { if(!Array.isArray(ids))throw new Error('Invalid selection IDs');setSelection(state, ids, primaryId);return state; },
  'selection.clear': (state) => { clearSelection(state); return state; },
  // Explicit local-draft recovery is a whole-document history mutation, not
  // an implicit Save, Publish, or revision restore. A caller must confirm it.
  'document.recover-local': (state,{document}={}) => commit(state,{type:'document.recover-local'},draft=>{
    const current=draft.document, pageId=current.activePageId;
    if(Object.keys(current.pages).length!==1 || !document || document.siteId!==current.siteId || document.activePageId!==pageId ||
      !document.pages || Object.keys(document.pages).length!==1 || !Object.hasOwn(document.pages,pageId) || document.pages[pageId]?.id!==pageId){
      throw new Error('Local recovery document does not belong to this site and page');
    }
    const recovered=cloneDocument(document);
    recovered.revision=current.revision??0;
    recovered.pages[pageId].revision=current.pages[pageId].revision??0;
    draft.document=recovered;bumpRevision(draft.document);
    setSelection(draft,draft.selection.ids,draft.selection.primaryId);
  }),
  'block.insert': (state,{templateId,parentId,index}={}) => commit(state,{type:'block.insert',payload:{templateId,parentId,index}},draft=>{
    insertDetachedBlock(draft,instantiateEditorBlock(templateId),parentId,index);
  }),
  'block.insert-custom': (state,{snapshot,siteId,parentId,index}={}) => commit(state,{type:'block.insert-custom',payload:{parentId,index}},draft=>{
    insertDetachedBlock(draft,instantiateCustomEditorBlock(snapshot,draft.document,{siteId}),parentId,index);
  }),
  'block.insert-library': (state,{entry,mode='copy',parentId,index}={}) => commit(state,{type:'block.insert-library',payload:{mode,parentId,index}},draft=>{
    if(!['copy','linked'].includes(mode))throw new Error('Ismeretlen komponensbeszúrási mód.');
    const page=requirePage(draft),resolved=validateLibraryEntry(entry,draft.document.siteId,authoredRegistryForState(draft));
    if(mode==='linked'){
      let ancestor=getNode(page,parentId??page.rootId);
      while(ancestor){
        if(isLinkedComponentInstance(ancestor))throw new Error('Kapcsolt példány nem helyezhető másik kapcsolt példány belsejébe.');
        ancestor=ancestor.parentId?getNode(page,ancestor.parentId):null;
      }
    }
    const root=insertDetachedBlock(draft,instantiateCustomEditorBlock(resolved.snapshot,draft.document),parentId,index);
    if(mode==='linked')root.component=makeLinkedComponentReference(page,root.id,resolved,draft.document.siteId);
  }),
  'block.refresh-library': (state,{nodeId,entry,confirm=false,expectedSource,baseEntry}={}) => commit(state,{type:'block.refresh-library',payload:{nodeId}},draft=>{
    if(confirm!==true)throw new Error('A példányfrissítéshez külön megerősítés szükséges.');
    const {page,node}=requireNode(draft,nodeId);
    const status=getLibraryInstanceState(draft.document,nodeId);
    if(!status.linked||(!status.canRefresh&&!status.canMerge))throw new Error(status.reason||'Csak ellenőrzött, kapcsolt példány frissíthető.');
    const resolved=validateLibraryEntry(entry,draft.document.siteId,authoredRegistryForState(draft));
    if(resolved.id!==status.libraryId||resolved.revision<=status.revision)throw new Error('A példányhoz tartozó újabb komponensverzió szükséges.');
    const comparison=compareLibraryInstance(draft.document,nodeId,resolved,baseEntry,expectedSource?.conflictResolutions);
    if(!comparison.canRefresh)throw new Error(comparison.reason||'A példány nem frissíthető.');
    if(draft.selection.primaryId!==nodeId)throw new Error('A kijelölés időközben megváltozott.');
    assertLibraryInstanceReplacementExpectation(comparison,expectedSource);
    if(status.locallyModified){
      const merge=planLibraryInstanceMerge(draft.document,nodeId,resolved,baseEntry,expectedSource?.conflictResolutions);
      if(merge.conflictCount)throw Error('A frissítés ütközés miatt nem hajtható végre.');
      for(const id of merge.removedNodeIds)delete page.nodes[id];
      Object.assign(page.nodes,merge.nodes);setSelection(draft,[nodeId],nodeId);bumpRevision(draft.document);
    }else replaceLibraryInstance(draft,page,node,resolved);
  }),
  'block.refresh-library-batch': (state,{nodeIds,entry,confirm=false,expected}={}) => commit(state,{type:'block.refresh-library-batch',payload:{nodeIds}},draft=>{
    if(confirm!==true)throw new Error('A csoportos példányfrissítéshez külön megerősítés szükséges.');
    const resolved=validateLibraryEntry(entry,draft.document.siteId,authoredRegistryForState(draft));
    if(!Array.isArray(nodeIds)||nodeIds.length!==draft.selection.ids.length||!nodeIds.every((id,index)=>id===draft.selection.ids[index]))throw new Error('A kijelölés időközben változott. Hasonlítsd össze újra.');
    assertLibraryInstanceBatchExpectation(draft.document,nodeIds,resolved,expected);
    const page=requirePage(draft),primary=draft.selection.primaryId;
    for(const nodeId of nodeIds)replaceLibraryInstance(draft,page,getNode(page,nodeId),resolved,{finalize:false});
    setSelection(draft,nodeIds,nodeIds.includes(primary)?primary:nodeIds[0]);bumpRevision(draft.document);
  }),
  'block.switch-library': (state,{nodeId,entry,confirm=false,expectedSource}={}) => commit(state,{type:'block.switch-library',payload:{nodeId}},draft=>{
    if(confirm!==true)throw new Error('A komponensváltáshoz külön megerősítés szükséges.');
    const {page,node}=requireNode(draft,nodeId);
    const comparison=compareLibraryInstanceAlternative(draft.document,nodeId,entry);
    if(!comparison.canSwitch)throw new Error(comparison.reason||'Csak változatlan, kapcsolt példány váltható másik komponensre.');
    if(draft.selection.primaryId!==nodeId)throw new Error('A kijelölés időközben megváltozott.');
    assertLibraryInstanceReplacementExpectation(comparison,expectedSource);
    const resolved=validateLibraryEntry(entry,draft.document.siteId,authoredRegistryForState(draft));
    replaceLibraryInstance(draft,page,node,resolved);
  }),
  'block.switch-library-preserve-text': (state,{nodeId,entry,baseEntry,pairs,confirm=false,expectedSource}={}) => commit(state,{type:'block.switch-library-preserve-text',payload:{nodeId}},draft=>{
    if(confirm!==true)throw new Error('A szövegmegőrző komponensváltáshoz külön megerősítés szükséges.');
    const {page,node}=requireNode(draft,nodeId);
    if(draft.selection.primaryId!==nodeId||draft.selection.ids.length!==1)throw new Error('A kijelölés időközben változott.');
    const comparison=compareLibraryFamilyTextOverrideSwitch(draft.document,nodeId,entry,baseEntry,pairs);
    assertLibraryInstanceReplacementExpectation(comparison,expectedSource);
    const plan=planLibraryFamilyTextOverrideSwitch(draft.document,nodeId,entry,baseEntry,pairs);
    replaceLibraryInstance(draft,page,node,plan.target,{finalize:false});
    // Baseline must describe the unmodified target master. Preserve the
    // declared local text only AFTER the target sourceMap/baseline is written.
    const ref=page.nodes[nodeId].component;
    for(const override of plan.overrides){
      const target=page.nodes[ref.sourceMap[override.targetNodeId]],property=override.field==='href'?'href':'text';
      const styleDescriptor=componentFamilyStyleFieldDescriptor(override.field);
      if(styleDescriptor){
        const {scope,key}=styleDescriptor;
        if(!target||target.type!==override.targetNodeType||target.locked||typeof target.responsive?.[scope]?.[key]!=='string')throw new Error('A cél töréspont színhelye nem ellenőrizhető.');
        trackInspectorStylePatch(target,scope,{[key]:override.value},authoredRegistryForState(draft));
        target.responsive[scope][key]=override.value;
        continue;
      }
      if(!target||target.type!==override.targetNodeType||target.locked||typeof target.props?.[property]!=='string')throw new Error('A cél mezőhely nem ellenőrizhető.');
      target.props[property]=override.value;if(property==='text'&&override.mirrorContent)target.props.content=override.value;
    }
    setSelection(draft,[nodeId],nodeId);bumpRevision(draft.document);
  }),
  'block.detach-library-batch': (state,{nodeIds,confirm=false}={}) => commit(state,{type:'block.detach-library-batch',payload:{nodeIds}},draft=>{
    if(confirm!==true)throw new Error('A csoportos leválasztáshoz megerősítés szükséges.');
    if(!Array.isArray(nodeIds)||nodeIds.length<2||nodeIds.length!==draft.selection.ids.length||new Set(nodeIds).size!==nodeIds.length||!nodeIds.every(id=>typeof id==='string'&&draft.selection.ids.includes(id)))throw new Error('A kijelölés időközben változott.');
    const targets=nodeIds.map(nodeId=>requireNode(draft,nodeId).node);
    if(targets.some(node=>!isLinkedComponentInstance(node)||node.component.siteId!==draft.document.siteId))throw new Error('Csak az aktuális webhely kapcsolt példányai választhatók le együtt.');
    for(const node of targets)node.component=null;
    // Keep the entire selection, all layer IDs, content and style unchanged.
    bumpRevision(draft.document);
  }),
  'block.detach-library': (state,{nodeId}={}) => commit(state,{type:'block.detach-library',payload:{nodeId}},draft=>{
    const {node}=requireNode(draft,nodeId);
    if(!isLinkedComponentInstance(node))throw new Error('A kijelölt elem nem kapcsolt példány.');
    node.component=null;setSelection(draft,[nodeId],nodeId);bumpRevision(draft.document);
  }),
  'element.add': (state, { type, parentId, index, props = {}, style = {}, name, authored = false } = {}) => commit(state,{type:'element.add',payload:{type,parentId,index}},(draft)=>{if(!type)throw new Error('Element type is required');if(['component','custom'].includes(type))throw new Error('Válassz egy kész blokkot vagy egy saját kijelölésből mentett blokkot.');const page=requirePage(draft);const selectedParent=draft.selection.primaryId?getNode(page,draft.selection.primaryId):null;const parent=getNode(page,parentId??selectedParent?.id??page.rootId);if(!parent||parent.locked||!canContain(parent,type))throw new Error(parent?.locked?'Cannot add a child to a locked node':'Invalid parent for element');requireUnlockedAncestors(page,parent);authored=authored||type==='sticky'||AUTHORED_ONLY_CONTENT_TYPES.includes(type);const nodeProps=structuredClone(props);if(type==='richtext'&&!nodeProps.richText)nodeProps.richText=createEmptyRichText();if(isStructuredType(type)&&!authored)nodeProps.contentModel=normalizeElementContent(type,nodeProps.contentModel??createElementContent(type));if(!authored&&type==='badge')nodeProps.text=nodeProps.text==='Badge/Tag'?'Címke':(nodeProps.text??'Címke');if(!authored&&type==='quote'){nodeProps.text=nodeProps.text==='Quote'?'Ide írd az idézetet':(nodeProps.text??'Ide írd az idézetet');nodeProps.attribution=nodeProps.attribution??''}if(!authored&&type==='icon'){nodeProps.icon=nodeProps.icon??'star';nodeProps.label=nodeProps.label??'Csillag'}
if(type==='schedule')nodeProps.schedule=normalizeScheduleConfig(nodeProps.schedule??createDefaultScheduleConfig());
// Blank authored tables still need one real, editable rectangular cell.
if(authored&&type==='table'&&!Object.hasOwn(nodeProps,'rows'))nodeProps.rows=[['']];
if(!authored&&type==='divider')nodeProps.decoration=normalizeDividerStyle(nodeProps.decoration??defaultDividerStyle());
if(!authored&&type==='card')nodeProps.cardContent=normalizeCardContent(nodeProps.cardContent??defaultCardContent());
if(!authored&&type==='countdown')nodeProps.countdown=nodeProps.countdown??defaultCountdownContent();
if(!authored&&type==='social')nodeProps.socialLinks=nodeProps.socialLinks??defaultSocialLinks();
if(!authored&&type==='embed')nodeProps.embedContent=nodeProps.embedContent??defaultEmbedContent();
if(type==='code')nodeProps.codeSnippet=nodeProps.codeSnippet??defaultCodeSnippet();
const nodeStyle=structuredClone(style);
// Set only the initial display for new layout elements. Explicit caller styles
// and previously saved Page Models remain authoritative at every breakpoint.
if((type==='flex'||type==='grid')&&!Object.hasOwn(nodeStyle,'display'))nodeStyle.display=type;
if(!authored&&type==='spacer'&&!Object.hasOwn(nodeStyle,'height'))nodeStyle.height='64px';
const metadata=getElementContentProfileMetadata(type,{authored});
if(authored&&CONTENT_TYPES.includes(type))Object.assign(nodeProps,normalizeAuthoredElementContent({type,props:nodeProps},{}));const node=createNode(type,{props:nodeProps,style:nodeStyle,name:name??type,parentId:parent.id,metadata});page.nodes[node.id]=node;insertChild(parent,node.id,index);setSelection(draft,[node.id],node.id);bumpRevision(draft.document)}),
  'element.update': (state, { nodeId, patch = {} } = {}) => commit(state,{type:'element.update',payload:{nodeId,patch:structuredClone(patch)}},(draft)=>{const {page,node}=requireNode(draft,nodeId);if(!patch||typeof patch!=='object'||Array.isArray(patch)||['__proto__','prototype','constructor'].some(key=>Object.hasOwn(patch,key)))throw new Error('Invalid element patch');const safePatch={...patch};delete safePatch.id;delete safePatch.parentId;delete safePatch.children;Object.assign(node,structuredClone(safePatch));if('style' in safePatch || 'responsive' in safePatch)markRootAppearance(page,node);bumpRevision(draft.document)}),
  'element.content.set': (state, { nodeId, content = '' } = {}) => commit(state,{type:'element.content.set',payload:{nodeId,content:String(content)}},(draft)=>{const {node}=requireNode(draft,nodeId);if(node.type==='richtext')throw new Error('Use richtext.content.set for Rich Text');const value=String(content);const textTypes=new Set(['heading','text','button','link']);node.props={...node.props,...(textTypes.has(node.type)?{text:value,content:value}:{content:value})};bumpRevision(draft.document)}),
  'richtext.content.set': (state, { nodeId, document } = {}) => commit(state,{type:'richtext.content.set',payload:{nodeId,document:structuredClone(document)}},(draft)=>{const {node}=requireNode(draft,nodeId);if(node.type!=='richtext')throw new Error('richtext.content.set requires a Rich Text node');node.props={...node.props,richText:normalizeRichText(document)};bumpRevision(draft.document)}),
  'style.set': (state, { nodeId, patch = {} } = {}) => commit(state,{type:'style.set',payload:{nodeId,patch:structuredClone(patch)}},(draft)=>{const {page,node}=requireNode(draft,nodeId);const validated=validatedStylePatch(node,patch),parent=node.parentId?getNode(page,node.parentId):null;const registry=authoredRegistryForState(draft);assertBaseStyleLayoutContext(node,parent,validated,registry);trackInspectorStylePatch(node,'style',validated,registry);node.style={...node.style,...structuredClone(validated)};for(const [key,value] of Object.entries(validated))if(STRICT_DESIGN_STYLE_KEYS.includes(key)&&(value===undefined||value===null||value===''))delete node.style[key];markRootAppearance(page,node);bumpRevision(draft.document)}),
  'style.snapshot.apply': (state, { nodeId, snapshot } = {}) => commit(state,{type:'style.snapshot.apply',payload:{nodeId,snapshot:structuredClone(snapshot)}},(draft)=>{
    const {page,node}=requireNode(draft,nodeId),registry=authoredRegistryForState(draft),next=applyStyleSnapshot(node,snapshot,registry?{siteId:draft.document.siteId,registry}:undefined);
    // Reconcile Inspector markers for exactly the appearance fields replaced
    // by this command. A missing value resets its marker; copying a valid typed
    // field records the marker. Unmarked readable legacy CSS stays readable.
    const properties=new Map(listProperties({nodeType:node.type}).filter(property=>property.responsive).map(property=>[property.key,property]));
    for(const [scope,values] of [['style',next.style],...Object.entries(next.responsive)]){
      const patch={};
      for(const key of STYLE_SNAPSHOT_PROPERTIES){
        if(!Object.hasOwn(values,key)){patch[key]=undefined;continue}
        const property=properties.get(key);
        if(property){
          try{patch[key]=normalizeInspectorValue(property,values[key])===String(values[key]).trim()?values[key]:undefined}
          catch{patch[key]=undefined}
        }
      }
      trackInspectorStylePatch(node,scope,patch,registry);
    }
    node.style=next.style;node.responsive=next.responsive;markRootAppearance(page,node);bumpRevision(draft.document)
  }),
  'schedule.config.set': (state, { nodeId, patch = {} } = {}) => commit(state,{type:'schedule.config.set',payload:{nodeId,patch:structuredClone(patch)}},(draft)=>{const {node}=requireNode(draft,nodeId);if(node.type!=='schedule')throw new Error('schedule.config.set requires a Schedule node');const current=normalizeScheduleConfig(node.props?.schedule);node.props={...node.props,schedule:normalizeScheduleConfig({...current,...structuredClone(patch)})};bumpRevision(draft.document)}),
  'responsive.set': (state, { nodeId, device = 'desktop', patch = {} } = {}) => commit(state,{type:'responsive.set',payload:{nodeId,device,patch:structuredClone(patch)}},(draft)=>{const {page,node}=requireNode(draft,nodeId);const registry=authoredRegistryForState(draft);if(!(registry?.ids??['desktop','tablet','mobile']).includes(device))throw new Error(`Invalid responsive device: ${device}`);const validated=validatedStylePatch(node,patch),parent=node.parentId?getNode(page,node.parentId):null;assertLayoutContextPatch(node,parent,device,validated,registry);const entries=Object.entries(validated);trackInspectorStylePatch(node,device,validated,registry);const next={...(node.responsive[device]??{})};for(const [key,value] of entries){if(value===undefined||value===null||value==='')delete next[key];else next[key]=structuredClone(value)}node.responsive[device]=next;markRootAppearance(page,node);bumpRevision(draft.document)}),
  'element.visibility.set': (state, { nodeId, device = 'desktop', visible = true } = {}) => commit(state,{type:'element.visibility.set',payload:{nodeId,device,visible}},(draft)=>{const {page,node}=requireNode(draft,nodeId);const registry=authoredRegistryForState(draft);if(!(registry?.ids??VISIBILITY_DEVICES).includes(device))throw new Error(`Invalid responsive device: ${device}`);if(node.id===page.rootId)throw new Error('Root visibility is not editable');node.visibility={...normalizeVisibility(node.visibility,registry),[device]:Boolean(visible)};bumpRevision(draft.document)}),
  'element.lock.set': (state, { nodeId, locked = true } = {}) => commit(state,{type:'element.lock.set',payload:{nodeId,locked}},(draft)=>{const {node}=requireNode(draft,nodeId,{allowLocked:true});node.locked=Boolean(locked);bumpRevision(draft.document)}),
  'element.duplicate': (state, { nodeId, parentId, index } = {}) => commit(state,{type:'element.duplicate',payload:{nodeId,parentId,index}},(draft)=>{const page=requirePage(draft);const {node}=requireNode(draft,nodeId);if(node.id===page.rootId)throw new Error('Root cannot be duplicated');requireUnlockedSubtree(page,nodeId);const sourceIds=[...collectDescendants(page,nodeId)];const idMap=new Map(sourceIds.map((id)=>[id,createNode('custom').id]));const newRootId=idMap.get(nodeId);const targetParent=getNode(page,parentId??node.parentId??page.rootId);if(!targetParent||!canContain(targetParent,node.type))throw new Error('Invalid duplicate target');if(targetParent.locked)throw new Error(`Cannot duplicate into locked node: ${targetParent.id}`);requireUnlockedAncestors(page,targetParent);for(const sourceId of sourceIds){const source=page.nodes[sourceId];const copy=structuredClone(source);if(isLinkedComponentInstance(copy))copy.component=null;copy.id=idMap.get(sourceId);copy.parentId=sourceId===nodeId?targetParent.id:idMap.get(source.parentId);copy.children=source.children.map((childId)=>idMap.get(childId));copy.name=`${source.name} másolat`;page.nodes[copy.id]=copy}const copies=[...idMap.values()].map(id=>page.nodes[id]);remapInternalPageActionTargets(copies,idMap);remapDuplicateAnchors(copies,page.nodes);insertChild(targetParent,newRootId,index);setSelection(draft,[newRootId],newRootId);bumpRevision(draft.document)}),
  // Duplicate every independent selected subtree in its own parent, preserving
  // canvas order and remapping references across the entire selection at once.
  // Unlike repeated element.duplicate calls this is a single history entry.
  'element.duplicate-selection': (state, { nodeIds = state.selection.ids } = {}) => commit(state,{type:'element.duplicate-selection',payload:{nodeIds:[...nodeIds]}},(draft)=>{
    const page=requirePage(draft);
    const registry=authoredRegistryForState(draft),authoredContext=registry?bindAuthoredViewport(draft.document,{siteId:draft.document.siteId,pageId:page.id,expectedDocumentRevision:draft.document.revision,expectedPageRevision:page.revision}):undefined;const clipboard=createNodeClipboard(page,nodeIds,{siteId:draft.document.siteId,authoredContext});
    const {rootIds,nodes}=clipboard,sourceIds=Object.keys(nodes),rootSet=new Set(rootIds);
    for(const id of rootIds){
      const original=nodes[id],parent=requireUnlockedParent(page,original.parentId,'duplicate');
      if(!canContain(parent,original.type)||!parent.children.includes(id))throw Error('Érvénytelen duplikálási hely.');
    }
    const reserved=new Set(Object.keys(page.nodes));
    const idMap=new Map(sourceIds.map(id=>{
      let next;do{next=createNode(nodes[id].type).id}while(reserved.has(next));
      reserved.add(next);return [id,next];
    }));
    const copies=sourceIds.map(id=>{
      const copy=structuredClone(nodes[id]);
      copy.id=idMap.get(id);
      copy.parentId=rootSet.has(id)?copy.parentId:idMap.get(copy.parentId);
      copy.children=copy.children.map(child=>idMap.get(child));
      if(rootSet.has(id))copy.name=`${copy.name} másolat`;
      if(isLinkedComponentInstance(copy))copy.component=null;
      page.nodes[copy.id]=copy;
      return copy;
    });
    remapInternalPageActionTargets(copies,idMap);
    remapDuplicateAnchors(copies,page.nodes);
    for(const id of rootIds){
      const parent=page.nodes[nodes[id].parentId];
      insertChild(parent,idMap.get(id),parent.children.indexOf(id)+1);
    }
    const copiedRoots=rootIds.map(id=>idMap.get(id));
    const primary=draft.selection.primaryId;
    setSelection(draft,copiedRoots,rootSet.has(primary)?idMap.get(primary):copiedRoots.at(-1));
    bumpRevision(draft.document);
  }),
  'element.paste': (state, { clipboard, parentId, index } = {}) => commit(state,{type:'element.paste',payload:{pageId:clipboard?.pageId,rootIds:[...(clipboard?.rootIds??[])]}},(draft)=>{
    const page=requirePage(draft);
    const registry=authoredRegistryForState(draft),authoredContext=registry?bindAuthoredViewport(draft.document,{siteId:draft.document.siteId,pageId:page.id,expectedDocumentRevision:draft.document.revision,expectedPageRevision:page.revision}):undefined;if(!isNodeClipboardForPage(clipboard,page.id,draft.document.siteId,authoredContext))throw new Error('Az elemvágólap csak ugyanazon webhely oldalain használható.');
    const roots=[...new Set(clipboard.rootIds)];
    if(roots.length!==clipboard.rootIds.length)throw new Error('Az elemvágólap ismétlődő gyökereket tartalmaz.');
    const source=clipboard.nodes,sourceIds=Object.keys(source),reachable=new Set(),visiting=new Set();
    const visit=(id)=>{
      if(visiting.has(id))throw new Error('Az elemvágólap körkörös hierarchiát tartalmaz.');
      if(reachable.has(id))throw new Error('Az elemvágólap egy elemet többször hivatkozik.');
      const node=source[id];
      if(!node||node.id!==id||node.type==='root'||node.locked)throw new Error('Az elemvágólap érvénytelen vagy zárolt elemet tartalmaz.');
      visiting.add(id);reachable.add(id);
      for(const childId of node.children??[]){if(source[childId]?.parentId!==id)throw new Error('Az elemvágólap szülő-gyermek kapcsolata sérült.');visit(childId)}
      visiting.delete(id);
    };
    for(const id of roots){if(!source[id])throw new Error('Az elemvágólap gyökere hiányzik.');visit(id)}
    if(reachable.size!==sourceIds.length)throw new Error('Az elemvágólap árva elemet tartalmaz.');
    const targetParent=getNode(page,parentId??page.rootId);
    if(!targetParent||targetParent.locked)throw new Error('Érvénytelen vagy zárolt beillesztési hely.');
    requireUnlockedAncestors(page,targetParent);
    for(const id of roots)if(!canContain(targetParent,source[id].type))throw new Error('A kijelölt hely nem fogadja be a beillesztett elemeket.');
    const idMap=new Map(sourceIds.map(id=>{let next;do{next=createNode(source[id].type).id}while(page.nodes[next]);return[id,next]}));
    const copies=[];
    for(const sourceId of sourceIds){
      const original=source[sourceId],copy=structuredClone(original),root=roots.includes(sourceId);
      if(isLinkedComponentInstance(copy))copy.component=null;
      copy.id=idMap.get(sourceId);copy.parentId=root?targetParent.id:idMap.get(original.parentId);
      copy.children=(original.children??[]).map(id=>idMap.get(id));
      if(root)copy.name=`${copy.name} másolat`;
      page.nodes[copy.id]=copy;copies.push(copy);
    }
    for(let offset=0;offset<roots.length;offset++)insertChild(targetParent,idMap.get(roots[offset]),Number.isInteger(index)?index+offset:undefined);
    remapInternalPageActionTargets(copies,idMap);
    remapDuplicateAnchors(copies,page.nodes);
    const pastedRoots=roots.map(id=>idMap.get(id));setSelection(draft,pastedRoots,pastedRoots.at(-1));bumpRevision(draft.document);
  }),
  'element.delete': (state, { nodeId } = {}) => commit(state,{type:'element.delete',payload:{nodeId}},(draft)=>{const page=requirePage(draft);const {node}=requireNode(draft,nodeId);if(node.id===page.rootId)throw new Error('Root cannot be deleted');if(node.parentId)requireUnlockedParent(page,node.parentId,'remove');requireUnlockedSubtree(page,nodeId);const descendants=collectDescendants(page,nodeId);detachPageActionsTargeting(page,descendants);detachPageAnchorsTargeting(page,descendants);removeFromParent(page,nodeId);for(const id of descendants)delete page.nodes[id];draft.selection.ids=draft.selection.ids.filter((id)=>!descendants.has(id));if(descendants.has(draft.selection.primaryId))draft.selection.primaryId=draft.selection.ids.at(-1)??null;bumpRevision(draft.document)}),
  'hierarchy.group': (state, { nodeIds } = {}) => commit(state,{type:'hierarchy.group',payload:{nodeIds:[...(nodeIds??state.selection.ids)]}},(draft)=>{const page=requirePage(draft);const ids=[...new Set(Array.isArray(nodeIds)?nodeIds:draft.selection.ids)];if(ids.length<2)throw new Error('Group requires at least two nodes');const nodes=ids.map((id)=>{const node=getNode(page,id);if(!node)throw new Error(`Node not found: ${id}`);if(node.id===page.rootId)throw new Error('Root cannot be grouped');if(node.locked)throw new Error(`Node is locked: ${id}`);requireUnlockedAncestors(page,node);return node});const parentId=nodes[0].parentId;if(!parentId)throw new Error('Selected nodes must share a parent');const parent=getNode(page,parentId);if(!parent||!canContain(parent,'group'))throw new Error('Invalid group parent');if(parent.locked)throw new Error(`Cannot group children of locked node: ${parent.id}`);requireUnlockedAncestors(page,parent);if(nodes.some((node)=>node.parentId!==parentId))throw new Error('Selected nodes must share the same parent');const selected=new Set(ids);const orderedIds=parent.children.filter((id)=>selected.has(id));if(orderedIds.length!==ids.length)throw new Error('Invalid group selection');const firstIndex=parent.children.indexOf(orderedIds[0]);if(parent.children.slice(firstIndex,firstIndex+orderedIds.length).some((id)=>!selected.has(id)))throw new Error('Selected nodes must be contiguous to preserve layer order');const group=createNode('group',{name:'Csoport',parentId:parent.id,children:[...orderedIds]});page.nodes[group.id]=group;parent.children=parent.children.filter((id)=>!selected.has(id));insertChild(parent,group.id,firstIndex);for(const nodeId of orderedIds)page.nodes[nodeId].parentId=group.id;setSelection(draft,[group.id],group.id);bumpRevision(draft.document)}),
  'hierarchy.wrap': (state, { nodeIds } = {}) => commit(state,{type:'hierarchy.wrap',payload:{nodeIds:[...(nodeIds??state.selection.ids)]}},(draft)=>{const page=requirePage(draft);const ids=[...new Set(Array.isArray(nodeIds)?nodeIds:draft.selection.ids)];if(ids.length<2)throw new Error('Wrapping requires at least two nodes');const nodes=ids.map((id)=>{const node=getNode(page,id);if(!node)throw new Error(`Node not found: ${id}`);if(node.id===page.rootId)throw new Error('Root cannot be wrapped');if(node.locked)throw new Error(`Node is locked: ${id}`);requireUnlockedAncestors(page,node);return node});const parentId=nodes[0].parentId;if(!parentId)throw new Error('Selected nodes must share a parent');const parent=getNode(page,parentId);if(!parent||!canContain(parent,'container'))throw new Error('Invalid wrapper parent');if(parent.locked)throw new Error(`Cannot wrap children of locked node: ${parent.id}`);requireUnlockedAncestors(page,parent);if(nodes.some((node)=>node.parentId!==parentId))throw new Error('Selected nodes must share the same parent');const selected=new Set(ids);const orderedIds=parent.children.filter((id)=>selected.has(id));if(orderedIds.length!==ids.length)throw new Error('Invalid wrapper selection');const firstIndex=parent.children.indexOf(orderedIds[0]);if(parent.children.slice(firstIndex,firstIndex+orderedIds.length).some((id)=>!selected.has(id)))throw new Error('Selected nodes must be contiguous to preserve layer order');const wrapper=createNode('container',{name:'Wrapper',parentId:parent.id,children:[...orderedIds]});page.nodes[wrapper.id]=wrapper;parent.children=parent.children.filter((id)=>!selected.has(id));insertChild(parent,wrapper.id,firstIndex);for(const nodeId of orderedIds)page.nodes[nodeId].parentId=wrapper.id;setSelection(draft,[wrapper.id],wrapper.id);bumpRevision(draft.document)}),
  'hierarchy.rename': (state, { nodeIds, search, replace = '' } = {}) => commit(state,{type:'hierarchy.rename',payload:{nodeIds:[...(nodeIds??state.selection.ids)],search,replace}},(draft)=>{
    const page=requirePage(draft),ids=[...new Set(Array.isArray(nodeIds)?nodeIds:draft.selection.ids)];
    if(ids.length<2||ids.length>500)throw new Error('Bulk rename requires 2–500 selected layers');
    if(typeof search!=='string'||!search.trim()||search.length>160||typeof replace!=='string'||replace.length>160)throw new Error('Invalid bulk rename search or replacement');
    const targets=ids.map(id=>{const node=getNode(page,id);if(!node)throw new Error(`Node not found: ${id}`);if(node.id===page.rootId)throw new Error('Root cannot be renamed');requireNode(draft,id);return node});
    const changes=targets.map(node=>[node,node.name.split(search).join(replace).trim()]);
    if(changes.some(([node,name])=>!name||name.length>160))throw new Error('Bulk rename would create an empty or overlong layer name');
    if(changes.every(([node,name])=>name===node.name))throw new Error('Search text was not found in the selected layer names');
    for(const [node,name] of changes)node.name=name;
    setSelection(draft,ids,draft.selection.primaryId);bumpRevision(draft.document);
  }),
  'hierarchy.ungroup': (state, { nodeId } = {}) => commit(state,{type:'hierarchy.ungroup',payload:{nodeId:nodeId??state.selection.primaryId}},(draft)=>{const page=requirePage(draft);const targetId=nodeId??draft.selection.primaryId;if(!targetId)throw new Error('Ungroup requires a selected group');const group=getNode(page,targetId);if(!group)throw new Error(`Node not found: ${targetId}`);if(group.type!=='group')throw new Error('Ungroup requires a GROUP node');if(group.locked)throw new Error(`Node is locked: ${targetId}`);if(!group.parentId)throw new Error('Group has no parent');const parent=requireUnlockedParent(page,group.parentId,'ungroup');const childIds=[...group.children];const children=childIds.map((childId)=>{const child=getNode(page,childId);if(!child)throw new Error(`Node not found: ${childId}`);if(child.locked)throw new Error(`Node is locked: ${childId}`);return child});const groupIndex=parent.children.indexOf(group.id);if(groupIndex<0)throw new Error('Group is not present in its parent');const removedIds=new Set([group.id]);detachPageActionsTargeting(page,removedIds);detachPageAnchorsTargeting(page,removedIds);parent.children=parent.children.filter((id)=>id!==group.id);for(const child of children)child.parentId=parent.id;parent.children.splice(groupIndex,0,...childIds);delete page.nodes[group.id];setSelection(draft,childIds,childIds.at(-1)??null);bumpRevision(draft.document)}),
  // One undoable repair; no child or content is deleted or cloned. The
  // user explicitly moves all existing generic children after their Form.
  'hierarchy.extract-form-children': (state,{nodeId}={})=>commit(state,{type:'hierarchy.extract-form-children',payload:{nodeId}},draft=>{
    const {page,node}=requireNode(draft,nodeId);
    if(!isServiceFormNode(node)||!Array.isArray(node.children)||!node.children.length)throw Error('Nincs áthelyezhető oldalelem az űrlap alatt.');
    requireUnlockedSubtree(page,node.id);
    const parent=requireUnlockedParent(page,node.parentId,'repair Form');const index=parent.children.indexOf(node.id);if(index<0)throw Error('Érvénytelen űrlap elhelyezés.');
    const children=[...node.children];for(const childId of children){const child=getNode(page,childId);if(!child||child.parentId!==node.id||!canContain(parent,child.type))throw Error('A befogadó elem nem fogadja az űrlap gyermekelemeit.');}
    node.children=[];for(const [offset,childId] of children.entries()){page.nodes[childId].parentId=parent.id;insertChild(parent,childId,index+1+offset);}
    setSelection(draft,children,children[0]);bumpRevision(draft.document);
  }),
  'hierarchy.reparent': (state, { nodeId, parentId, index } = {}) => moveHierarchy(state,'hierarchy.reparent',nodeId,parentId,index),
  'hierarchy.reorder': (state, { nodeId, index } = {}) => moveHierarchy(state,'hierarchy.reorder',nodeId,getNode(requirePage(state),nodeId)?.parentId,index),
  'history.undo': (state) => moveHistory(state,true),
  'history.redo': (state) => moveHistory(state,false)
}));

export function beginTransaction(state,label='Transaction'){
  if(state.history.transaction)throw new Error('A history transaction is already active');
  state.history.transaction={label:String(label),before:snapshot(state),selectionBefore:structuredClone(state.selection),
    persistenceBefore:structuredClone(state.persistence),actions:[],startedAt:Date.now()};
  return state;
}
export function commitTransaction(state){
  const transaction=state.history.transaction;if(!transaction)throw new Error('No active history transaction');
  if(transaction.actions.length){
    // Build the complete history entry before changing either stack.
    assertValidEditorDocument(state.document,{registry:authoredRegistryForState(state)});
    const entry=makeHistoryEntry(state,transaction.before,{type:'transaction',label:transaction.label,actions:transaction.actions},transaction.selectionBefore);
    pushHistory(state,entry);
  }
  state.history.transaction=null;
  return state;
}
export function rollbackTransaction(state){
  const transaction=state.history.transaction;if(!transaction)throw new Error('No active history transaction');
  state.document=transaction.before;state.selection=transaction.selectionBefore;state.persistence=transaction.persistenceBefore;
  state.history.transaction=null;return state;
}
function dispatch(state,action,coalescing){
  try{
    if(!action||typeof action!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(action))||!Object.hasOwn(action,'type')||typeof action.type!=='string')throw new Error('Invalid command');
    if(!Object.hasOwn(commands,action.type))throw new Error(`Unknown command: ${action.type}`);
    if(state?.persistence?.authoredFrozen===true&&!['selection.set','selection.clear'].includes(action.type))throw new Error('A szerkesztett töréspontos oldal átmenetileg csak olvasható.');
    const payload=(Object.hasOwn(action,'payload')?action.payload:null)??{};
    if(typeof payload!=='object'||Array.isArray(payload)||![Object.prototype,null].includes(Object.getPrototypeOf(payload)))throw new Error('Invalid command payload');
    if(state.runtime.activeCommand)throw new Error('A command is already active');
    state.runtime.activeCommand=action.type;state.runtime.coalescing=coalescing;
    try{
      const result=commands[action.type](state,payload);
      state.runtime.lastError=null;return result;
    }finally{state.runtime.activeCommand=null;delete state.runtime.coalescing}
  }catch(error){state.runtime.lastError=error instanceof Error?error.message:String(error);throw error}
}
export function execute(state,action){return dispatch(state,action)}

/** Live typing reaches the model immediately; one short typing burst is one Undo. */
export function executeCoalesced(state,action,group,{interval=1200}={}){
  return dispatch(state,action,{group,interval});
}
export function executeBatch(state,actions,{label='Batch',atomic=true}={}){
  if(!Array.isArray(actions))throw new Error('actions must be an array');
  if(actions.length>MAX_BATCH_ACTIONS)throw new Error(`Maximum batch action count exceeded (${MAX_BATCH_ACTIONS})`);
  if(typeof atomic!=='boolean')throw new Error('Invalid atomic batch policy');
  beginTransaction(state,label);
  try{
    for(const action of actions)execute(state,action);
    return commitTransaction(state);
  }catch(error){
    if(atomic)rollbackTransaction(state);
    else{
      // Only successful model mutations are recorded; validation failure of
      // the last action has already restored its own document and selection.
      try{commitTransaction(state)}catch(commitError){rollbackTransaction(state);throw commitError}
    }
    throw error;
  }
}
