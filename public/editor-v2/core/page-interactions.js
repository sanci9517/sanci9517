import {effectiveAnchorId} from './accessibility.js?v=20261203-editor-functional-batch-v1';

// A deliberately small, declarative page-action registry. Page actions are
// saved with the Page Model; they are not JavaScript and cannot invoke the
// separate server-side automation/workflow engine.
export const PAGE_ANCHOR_TARGET_TYPES = Object.freeze(['heading','text','richtext','quote','image','section','container','row','columns','flex','grid','stack','group','slot','card','panel','footer','navbar','menu','sidebar','absolute','sticky','overlay','component','custom','tabs','accordion','dropdown','table','list','gallery','carousel']);
const RESERVED_ANCHOR_IDS = new Set(['content-canvas','page-title','page-description','public-menu']);
export function isPageActionAnchorId(id) {
  return typeof id==='string' && /^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(id) && !RESERVED_ANCHOR_IDS.has(id);
}
// Reference a node, not an arbitrary selector or URL. Renaming a target ID
// keeps its Page Action connected; legacy duplicate IDs remain ineligible.
export function pageActionAnchorForTarget(target, nodes) {
  // Native Rich Text predates authored contentVersion and has its own public renderer.
  // Admit only that known legacy representation, not arbitrary versionless widgets.
  const legacyRichText=target?.type==='richtext'&&target.metadata?.contentVersion==null;
  if((target?.metadata?.contentVersion!==1&&!legacyRichText)||!PAGE_ANCHOR_TARGET_TYPES.includes(target.type)||target.accessibility?.decorative===true)return '';
  const anchor=effectiveAnchorId(target);
  if(!isPageActionAnchorId(anchor)||Object.values(nodes??{}).some(other=>other?.id!==target.id&&effectiveAnchorId(other)===anchor))return '';
  return anchor;
}
// Relative navigation never persists a slide index: reordering or removing
// slides cannot leave an obsolete index in the action. It is click-only,
// including keyboard-generated native button activation, not focus/hover.
export const CAROUSEL_NAVIGATION_ACTIONS = Object.freeze({
  'carousel-previous': -1, 'carousel-next': 1,
  'carousel-first': 'first', 'carousel-last': 'last'
});
export const TAB_NAVIGATION_ACTIONS = Object.freeze({
  'tab-previous': -1, 'tab-next': 1, 'tab-first': 'first', 'tab-last': 'last'
});
// Relative actions remain valid when the author inserts or reorders tabs.
export function relativeTabIndex(action, selectedIndex, count) {
  if(!Object.hasOwn(TAB_NAVIGATION_ACTIONS,action)||!Number.isInteger(count)||count<1||count>40)return -1;
  const mode=TAB_NAVIGATION_ACTIONS[action];
  if(mode==='first')return 0;
  if(mode==='last')return count-1;
  if(!Number.isInteger(selectedIndex)||selectedIndex<0||selectedIndex>=count)return mode===1?0:count-1;
  return (selectedIndex+mode+count)%count;
}
export const DISCLOSURE_GROUP_ACTIONS=Object.freeze(['open-all-disclosures','close-all-disclosures','toggle-all-disclosures']);
export function canTargetDisclosureGroup(action,target){
  return DISCLOSURE_GROUP_ACTIONS.includes(action)&&['accordion','dropdown'].includes(target?.type)&&target.metadata?.contentVersion===1&&Array.isArray(target.props?.items)&&target.props.items.length>=1&&target.props.items.length<=40&&(action==='close-all-disclosures'||target.props.singleOpen!==true);
}
// A click-only group operation must be scoped to direct details children.
// Exclusive groups may only be closed as a whole; never violate native name.
export function applyDisclosureGroupAction(action,items){
  if(!DISCLOSURE_GROUP_ACTIONS.includes(action)||!Array.isArray(items)||items.length<1||items.length>40||items.some(item=>typeof item?.open!=='boolean'))return false;
  if(action!=='close-all-disclosures'&&items.some(item=>item.hasAttribute('name')))return false;
  const open=action==='open-all-disclosures'||action==='toggle-all-disclosures'&&!items.every(item=>item.open);
  for(const item of items){
    if(!open&&item.open&&item.contains?.(item.ownerDocument?.activeElement)){
      const summary=item.querySelector?.(':scope > summary');if(summary&&item.ownerDocument.activeElement!==summary)summary.focus?.({preventScroll:true});
    }
    item.open=open;
  }
  return true;
}
export const PAGE_VISIBILITY_ACTIONS=Object.freeze(['show-element','hide-element','toggle-element']);
export const PAGE_VISIBILITY_TARGET_TYPES=Object.freeze(['section','container','row','columns','flex','grid','stack','group','slot','card','panel','heading','text','richtext','quote','image','icon','list','table','gallery','carousel','tabs','accordion','dropdown']);
export function canTargetPageVisibility(action,target,source,nodes){
  if(!PAGE_VISIBILITY_ACTIONS.includes(action)||!PAGE_VISIBILITY_TARGET_TYPES.includes(target?.type)||target.metadata?.contentVersion!==1||target.id===source?.id)return false;
  // Never hide or reveal the trigger's own ancestors. Bound the traversal
  // even when an imported model contains a cycle.
  const seen=new Set();let parent=source?.parentId;
  while(parent){if(parent===target.id||seen.has(parent))return false;seen.add(parent);parent=nodes?.[parent]?.parentId}
  return true;
}
export function applyPageVisibility(action,target,source,overrides){
  if(!PAGE_VISIBILITY_ACTIONS.includes(action)||!PAGE_VISIBILITY_TARGET_TYPES.includes(target?.dataset?.contentType)||!target.style||target===source||target.contains(source))return false;
  const previous=overrides.get(target);
  const show=action==='show-element'||action==='toggle-element'&&Boolean(previous);
  if(show){
    // Never reveal responsive, author-hidden, inert or foreign hidden content.
    // Restore only the temporary override made by this runtime.
    if(!previous)return !target.closest('[hidden],[inert],[aria-hidden="true"]')&&target.getClientRects().length>0;
    target.hidden=previous.hidden;
    if(previous.display)target.style.setProperty('display',previous.display,previous.priority);else target.style.removeProperty('display');
    overrides.delete(target);return true;
  }
  if(previous)return true;
  if(target.closest('[hidden],[inert],[aria-hidden="true"]')||!target.getClientRects().length)return false;
  const active=target.ownerDocument?.activeElement;
  if(active&&target.contains(active)){
    source.focus?.({preventScroll:true});
    if(target.contains(target.ownerDocument?.activeElement))return false;
  }
  overrides.set(target,{hidden:target.hidden,display:target.style.getPropertyValue('display'),priority:target.style.getPropertyPriority('display')});
  target.hidden=true;target.style.setProperty('display','none','important');return true;
}
export const PAGE_ACTIONS = Object.freeze({
  // A successful Form submission may continue with a safe same-page result
  // action. These are editor/schema capabilities; execution still belongs to
  // the public form lifecycle and must not run for invalid or failed posts.
  'scroll-to': Object.freeze({ label: 'Ugrás egy elemhez', events: Object.freeze(['click', 'focus']), formEvents: Object.freeze(['submit']), targetTypes: null, indexKey: null }),
  'jump-to-anchor': Object.freeze({ label: 'Ugrás azonosítós horgonyhoz', events: Object.freeze(['click']), formEvents: Object.freeze(['submit']), targetTypes: PAGE_ANCHOR_TARGET_TYPES, indexKey: null }),
  'select-tab': Object.freeze({ label: 'Fül kiválasztása', events: Object.freeze(['click', 'focus', 'hover', 'load', 'timer']), formEvents: Object.freeze(['submit']), targetTypes: Object.freeze(['tabs']), indexKey: 'itemIndex' }),
  'tab-previous': Object.freeze({ label: 'Előző fül', events: Object.freeze(['click']), targetTypes: Object.freeze(['tabs']), indexKey: null }),
  'tab-next': Object.freeze({ label: 'Következő fül', events: Object.freeze(['click']), targetTypes: Object.freeze(['tabs']), indexKey: null }),
  'tab-first': Object.freeze({ label: 'Első fül', events: Object.freeze(['click']), targetTypes: Object.freeze(['tabs']), indexKey: null }),
  'tab-last': Object.freeze({ label: 'Utolsó fül', events: Object.freeze(['click']), targetTypes: Object.freeze(['tabs']), indexKey: null }),
  'select-carousel-slide': Object.freeze({ label: 'Dia kiválasztása', events: Object.freeze(['click', 'focus']), formEvents: Object.freeze(['submit']), targetTypes: Object.freeze(['carousel']), indexKey: 'itemIndex' }),
  'carousel-previous': Object.freeze({ label: 'Előző dia', events: Object.freeze(['click']), targetTypes: Object.freeze(['carousel']), indexKey: null }),
  'carousel-next': Object.freeze({ label: 'Következő dia', events: Object.freeze(['click']), targetTypes: Object.freeze(['carousel']), indexKey: null }),
  'carousel-first': Object.freeze({ label: 'Első dia', events: Object.freeze(['click']), targetTypes: Object.freeze(['carousel']), indexKey: null }),
  'carousel-last': Object.freeze({ label: 'Utolsó dia', events: Object.freeze(['click']), targetTypes: Object.freeze(['carousel']), indexKey: null }),
  'open-disclosure': Object.freeze({ label: 'Lenyitható rész megnyitása', events: Object.freeze(['click', 'focus']), formEvents: Object.freeze(['submit']), targetTypes: Object.freeze(['accordion', 'dropdown']), indexKey: 'itemIndex' }),
  'close-disclosure': Object.freeze({ label: 'Lenyitható rész bezárása', events: Object.freeze(['click', 'focus']), targetTypes: Object.freeze(['accordion', 'dropdown']), indexKey: 'itemIndex' }),
  'toggle-disclosure': Object.freeze({ label: 'Lenyitható rész váltása', events: Object.freeze(['click', 'focus']), targetTypes: Object.freeze(['accordion', 'dropdown']), indexKey: 'itemIndex' }),
  'open-all-disclosures': Object.freeze({label:'Összes rész megnyitása',events:Object.freeze(['click']),targetTypes:Object.freeze(['accordion','dropdown']),indexKey:null}),
  'close-all-disclosures': Object.freeze({label:'Összes rész bezárása',events:Object.freeze(['click']),targetTypes:Object.freeze(['accordion','dropdown']),indexKey:null}),
  'toggle-all-disclosures': Object.freeze({label:'Összes rész nyitása / bezárása',events:Object.freeze(['click']),targetTypes:Object.freeze(['accordion','dropdown']),indexKey:null}),
  'show-element':Object.freeze({label:'Elem megjelenítése',events:Object.freeze(['click']),formEvents:Object.freeze(['submit']),targetTypes:PAGE_VISIBILITY_TARGET_TYPES,indexKey:null}),
  'hide-element':Object.freeze({label:'Elem elrejtése',events:Object.freeze(['click']),targetTypes:PAGE_VISIBILITY_TARGET_TYPES,indexKey:null}),
  'toggle-element':Object.freeze({label:'Elem láthatóságának váltása',events:Object.freeze(['click']),targetTypes:PAGE_VISIBILITY_TARGET_TYPES,indexKey:null})
});
export const PAGE_ACTION_EVENTS = Object.freeze(['click', 'focus', 'hover', 'load', 'timer', 'submit']);
export const PAGE_ACTION_MAX_PER_NODE = 5;
export const PAGE_ACTION_TIMER_DELAYS_MS = Object.freeze([3000, 5000, 10000]);
export const PAGE_STEP_WAIT_MS=Object.freeze([250,500,1000,2000,3000,5000]);
export const PAGE_SEQUENCE_MAX_WAIT_MS=10000;
export function pageStepConditions(action){
  if(['open-disclosure','close-disclosure','toggle-disclosure'].includes(action))return ['if-open','if-closed'];
  if(action==='select-tab')return ['if-selected','if-not-selected'];
  return [];
}
function validateStepOptions(record,normalized){
  if(Object.hasOwn(record,'waitMs')){
    if(!['click','submit'].includes(record.event)||!PAGE_STEP_WAIT_MS.includes(record.waitMs))invalid('A lépés várakozási ideje nem támogatott.');
    normalized.waitMs=record.waitMs;
  }
  if(Object.hasOwn(record,'condition')){
    if(!['click','submit'].includes(record.event)||!pageStepConditions(record.action).includes(record.condition))invalid('A lépés feltétele nem támogatott.');
    normalized.condition=record.condition;
  }
}
// Root-scoped bounded runner. A newer sequence replaces the older one;
// stale callbacks cannot apply steps, even if an environment races clearTimeout.
export function createPageSequenceRunner({schedule,cancel,valid,execute}){
  let active=null;
  const stop=()=>{const previous=active;active=null;if(previous?.timer!=null)cancel(previous.timer)};
  const start=(source,records,context={})=>{
    stop();
    const entry={source,records,context,index:0,timer:null};active=entry;
    const advance=()=>{
      if(active!==entry)return false;
      if(!valid(entry)){stop();return false}
      if(entry.index>=records.length){stop();return true}
      const record=records[entry.index++];
      const run=()=>{
        if(active!==entry)return false;
        entry.timer=null;
        if(!valid(entry)){stop();return false}
        try{if(!execute(entry,record)){stop();return false}}
        catch{stop();return false}
        return advance();
      };
      if(record.waitMs){entry.timer=schedule(run,record.waitMs);return true}
      return run();
    };
    return advance();
  };
  return {start,stop};
}

const ID = /^[A-Za-z0-9_-]{1,120}$/;
const actionDefinition = action => typeof action === 'string' && Object.hasOwn(PAGE_ACTIONS, action) ? PAGE_ACTIONS[action] : null;
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const itemCount = node => Array.isArray(node?.props?.items) ? Math.min(node.props.items.length, 40) : 0;
const isBoundForm = node => node?.type === 'form' && node.metadata?.contentVersion === 1 &&
  /^[0-9a-f-]{36}$/i.test(String(node.props?.formId || '')) && node.props?.formBindingVersion === 1;

export function pageActionEventsForSource(sourceNode, action) {
  const definition = actionDefinition(action);
  if (!definition || sourceNode?.metadata?.contentVersion !== 1) return [];
  if (sourceNode.type === 'form') return isBoundForm(sourceNode) ? definition.formEvents ?? [] : [];
  if (sourceNode.type === 'button') return definition.events;
  return [];
}

function invalid(message) { throw new TypeError(message); }

export function normalizePageInteractions(value, sourceNode, nodes) {
  const interactions = value == null ? [] : value;
  if (!Array.isArray(interactions)) invalid('Az oldalinterakciók listája érvénytelen.');
  if (interactions.length > PAGE_ACTION_MAX_PER_NODE) invalid('Legfeljebb öt oldalinterakció állítható be.');
  if (interactions.length === 0) return [];
  if(interactions.length>1){
    const event=sourceNode?.type==='button'?'click':sourceNode?.type==='form'&&isBoundForm(sourceNode)?'submit':null;
    if(!event||interactions.some(record=>record?.event!==event))invalid('Műveletsor csak kattintásra vagy sikeres űrlapbeküldésre állítható be.');
    const normalized=interactions.map(record=>normalizePageInteractions([record],sourceNode,nodes)[0]);
    assertClickSequence(normalized);
    return normalized;
  }
  const record = interactions[0];
  if (!isRecord(record)) invalid('Az oldalinterakció formátuma érvénytelen.');
  const definition = actionDefinition(record.action);
  if (record.schemaVersion !== 1 || !definition || !PAGE_ACTION_EVENTS.includes(record.event) || !pageActionEventsForSource(sourceNode, record.action).includes(record.event)) {
    invalid('Az oldalinterakció nem támogatott.');
  }
  if (sourceNode.type === 'button' && typeof sourceNode.props?.href === 'string' && sourceNode.props.href.trim()) {
    invalid('A navigációs hivatkozást töröld, mielőtt oldalinterakciót állítasz be.');
  }
  const targetId = record.targetId;
  if (typeof targetId !== 'string' || !ID.test(targetId) || targetId === sourceNode.id) {
    invalid('Az oldalinterakció célja érvénytelen.');
  }
  const target = nodes?.[targetId];
  if (!isRecord(target) || target.id !== targetId || target.type === 'root') {
    invalid('Az oldalinterakció célja nem található ezen az oldalon.');
  }
  // New Form result actions require an authored target with the actual public
  // runtime identity. Keep the existing persisted legacy button contract.
  const requiresAuthoredTarget = record.action === 'select-carousel-slide' || Object.hasOwn(CAROUSEL_NAVIGATION_ACTIONS, record.action) || Object.hasOwn(TAB_NAVIGATION_ACTIONS, record.action) ||
    record.event === 'submit' && record.action === 'open-disclosure';
  if (definition.targetTypes && (!definition.targetTypes.includes(target.type) || requiresAuthoredTarget && target.metadata?.contentVersion !== 1)) {
    invalid('A kiválasztott művelet nem használható ezen az elemen.');
  }
  if(PAGE_VISIBILITY_ACTIONS.includes(record.action)&&!canTargetPageVisibility(record.action,target,sourceNode,nodes))invalid('A láthatósági művelethez független, támogatott szerkesztett cél szükséges.');
  if(DISCLOSURE_GROUP_ACTIONS.includes(record.action)&&!canTargetDisclosureGroup(record.action,target))invalid('A teljes csoport művelete nem használható: a lenyitható csoport legyen szerkeszthető, nem üres, és nyitáshoz engedje a több nyitott részt.');
  if (record.action === 'jump-to-anchor' && !pageActionAnchorForTarget(target, nodes)) {
    invalid('A horgony céljának egyedi, látható oldalbeli azonosítóra van szüksége.');
  }
  const normalized = { schemaVersion: 1, event: record.event, action: record.action, targetId };
  if (definition.indexKey) {
    const index = record[definition.indexKey];
    if (!Number.isInteger(index) || index < 0 || index >= itemCount(target)) {
      invalid('Az oldalinterakció célzott eleme nem található.');
    }
    normalized[definition.indexKey] = index;
  }
  if (record.event === 'timer') {
    if (!PAGE_ACTION_TIMER_DELAYS_MS.includes(record.delayMs)) invalid('Az oldalinterakció időzítése nem támogatott.');
    normalized.delayMs = record.delayMs;
  }
  // Load and timer actions are page-level defaults for one target. The runtime
  // intentionally gives a deep link / load baseline precedence and keeps only
  // one timer per target; accepting competing defaults here would make which
  // button wins depend on document order. Reject that ambiguous model early.
  if (record.event === 'load' || record.event === 'timer') {
    const competingDefault = Object.values(nodes ?? {}).some(other => {
      if (!isRecord(other) || other.id === sourceNode.id || !Array.isArray(other.interactions) || other.interactions.length !== 1) return false;
      if (other.type !== 'button' || other.metadata?.contentVersion !== 1 || (typeof other.props?.href === 'string' && other.props.href.trim())) return false;
      const peer = other.interactions[0];
      const peerDefinition = isRecord(peer) ? actionDefinition(peer.action) : null;
      if (!isRecord(peer) || peer.schemaVersion !== 1 || peer.targetId !== targetId ||
          (peer.event !== 'load' && peer.event !== 'timer') || !peerDefinition?.events.includes(peer.event) ||
          (peerDefinition.targetTypes && !peerDefinition.targetTypes.includes(target.type))) return false;
      if (peerDefinition.indexKey && (!Number.isInteger(peer[peerDefinition.indexKey]) || peer[peerDefinition.indexKey] < 0 || peer[peerDefinition.indexKey] >= itemCount(target))) return false;
      if (peer.event === 'timer' && !PAGE_ACTION_TIMER_DELAYS_MS.includes(peer.delayMs)) return false;
      const peerAllowed = new Set(['schemaVersion', 'event', 'action', 'targetId', ...(peerDefinition.indexKey ? [peerDefinition.indexKey] : []), ...(peer.event === 'timer' ? ['delayMs'] : [])]);
      return Object.keys(peer).every(key => peerAllowed.has(key));
    });
    if (competingDefault) invalid('Egy cél elemhez csak egy automatikus oldalinterakció állítható be.');
  }
  validateStepOptions(record,normalized);
  const allowed = new Set(['schemaVersion', 'event', 'action', 'targetId','waitMs','condition', ...(definition.indexKey ? [definition.indexKey] : []), ...(record.event === 'timer' ? ['delayMs'] : [])]);
  if (Object.keys(record).some(key => !allowed.has(key))) invalid('Az oldalinterakció tiltott mezőt tartalmaz.');
  return [normalized];
}

// Distinct targets prevent contradictory or repeated state changes. A
// navigation action may only finish the sequence, preserving URL/focus order.
function assertClickSequence(records){
  if(records.reduce((sum,record)=>sum+(record.waitMs||0),0)>PAGE_SEQUENCE_MAX_WAIT_MS)invalid('A műveletsor összes várakozása legfeljebb 10 másodperc lehet.');
  const targets=new Set();
  for(let i=0;i<records.length;i++){
    const record=records[i];
    if(targets.has(record.targetId))invalid('A műveletsorban egy cél csak egyszer szerepelhet.');
    targets.add(record.targetId);
    if(['scroll-to','jump-to-anchor'].includes(record.action)&&i!==records.length-1)invalid('Az ugrás a műveletsor utolsó lépése legyen.');
  }
}
// DOM attributes are untrusted: validate the entire payload before running
// any step. Runtime target ownership/visibility is checked by the controller.
export function readClickSequence(raw,event='click'){
  if(!['click','submit'].includes(event))return null;
  if(typeof raw!=='string'||raw.length>4096)return null;
  try{
    const records=JSON.parse(raw);
    if(!Array.isArray(records)||records.length<1||records.length>PAGE_ACTION_MAX_PER_NODE)return null;
    if(records.length===1&&!Object.hasOwn(records[0]??{},'waitMs')&&!Object.hasOwn(records[0]??{},'condition'))return null;
    for(const record of records){
      const def=actionDefinition(record?.action);
      if(!isRecord(record)||record.schemaVersion!==1||record.event!==event||!(event==='submit'?def?.formEvents:def?.events)?.includes(event)||typeof record.targetId!=='string'||!ID.test(record.targetId))return null;
      const keys=['schemaVersion','event','action','targetId',...(def.indexKey?[def.indexKey]:[]),...(Object.hasOwn(record,'waitMs')?['waitMs']:[]),...(Object.hasOwn(record,'condition')?['condition']:[])];
      validateStepOptions(record,{});
      if(Object.keys(record).length!==keys.length||keys.some(key=>!Object.hasOwn(record,key)))return null;
      if(def.indexKey&&(!Number.isInteger(record[def.indexKey])||record[def.indexKey]<0||record[def.indexKey]>=40))return null;
    }
    assertClickSequence(records);return records;
  }catch{return null}
}
export function safePageInteraction(node, nodes) {
  try { return normalizePageInteractions(node?.interactions, node, nodes)[0] ?? null; }
  catch { return null; }
}

export function pageInteractionAttributes(node, nodes) {
  let actions;try{actions=normalizePageInteractions(node?.interactions,node,nodes)}catch{return {}}
  if(actions.length>1||actions[0]?.waitMs||actions[0]?.condition)return {'data-page-action':'sequence','data-page-action-event':actions[0].event,'data-page-action-sequence':JSON.stringify(actions)};
  const action=actions[0];
  if (!action) return {};
  return {
    'data-page-action': action.action,
    'data-page-action-event': action.event,
    'data-page-action-target': action.targetId,
    ...(Number.isInteger(action.itemIndex) ? { 'data-page-action-index': String(action.itemIndex) } : {}),
    ...(PAGE_ACTION_TIMER_DELAYS_MS.includes(action.delayMs) ? { 'data-page-action-delay-ms': String(action.delayMs) } : {})
  };
}
