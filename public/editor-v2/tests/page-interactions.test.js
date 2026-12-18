import test from 'node:test';
import assert from 'node:assert/strict';
import { createDocument, validateDocument } from '../core/schema.js?v=20261202-editor-advanced-v1';
import { createEditorState } from '../core/state.js?v=20261205-studio-tools-v1';
import { execute } from '../core/commands.js?v=20261205-studio-tools-v1';
import { normalizePageInteractions, pageActionEventsForSource, pageInteractionAttributes, safePageInteraction, relativeTabIndex, DISCLOSURE_GROUP_ACTIONS, canTargetDisclosureGroup, applyDisclosureGroupAction,readClickSequence,createPageSequenceRunner,PAGE_STEP_WAIT_MS,canTargetPageVisibility,applyPageVisibility } from '../core/page-interactions.js';
import { contentAttributes, getPublicationContentGuidance, validatePageForPublication, initContentInteractions } from '../core/authored-content.js?v=20261218-page-action-target-type-guards-v1';
import { renderPageInteractionControls } from '../ui/page-interaction-controls.js';

class ElementStub {
  constructor(tagName) { this.tagName = tagName.toUpperCase(); this.dataset = {}; this.children = []; this.attributes = {}; this.disabled = false; this.value = ''; }
  append(...children) { for (const child of children) { if (!child || typeof child !== 'object') continue; child.parentElement = this; this.children.push(child); } }
  replaceChildren(...children) { for (const child of this.children) child.parentElement = null; this.children = []; this.append(...children); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  remove() { if (!this.parentElement) return; this.parentElement.children = this.parentElement.children.filter(child => child !== this); this.parentElement = null; }
  querySelectorAll(selector) {
    const matches = element => selector === '[data-page-interaction-dynamic]' ? element.dataset?.pageInteractionDynamic != null :
      selector === '[data-page-interaction-field]' ? element.dataset?.pageInteractionField != null : false;
    const result = [];
    const visit = parent => { for (const child of parent.children || []) { if (matches(child)) result.push(child); visit(child); } };
    visit(this); return result;
  }
}

function fixture() {
  const document = createDocument();
  const page = document.pages[document.activePageId];
  const root = page.nodes[page.rootId];
  const source = { id: 'button_one', type: 'button', parentId: root.id, children: [], props: {}, metadata: { contentVersion: 1 }, interactions: [] };
  const target = { id: 'tabs_one', type: 'tabs', parentId: root.id, children: [], props: { items: [{ title: 'Első' }, { title: 'Második' }] }, metadata: { contentVersion: 1 }, interactions: [] };
  const disclosure = { id: 'details_one', type: 'accordion', parentId: root.id, children: [], props: { items: [{ title: 'Első' }] }, metadata: { contentVersion: 1 }, interactions: [] };
  const form = { id: 'form_one', type: 'form', parentId: root.id, children: [], props: { formId: '00000000-0000-4000-8000-000000000123', formBindingVersion: 1 }, metadata: { contentVersion: 1 }, interactions: [] };
  page.nodes[source.id] = source; page.nodes[target.id] = target; page.nodes[disclosure.id] = disclosure; page.nodes[form.id] = form;
  root.children.push(source.id, target.id, disclosure.id, form.id);
  return { document, page, source, target, disclosure, form };
}

test('Page Action registry normalizes only the supported same-page typed action schemas', () => {
  const { page, source, target, disclosure } = fixture();
  assert.deepEqual(normalizePageInteractions([{ schemaVersion: 1, event: 'click', action: 'select-tab', targetId: target.id, itemIndex: 1 }], source, page.nodes), [
    { schemaVersion: 1, event: 'click', action: 'select-tab', targetId: target.id, itemIndex: 1 }
  ]);
  assert.deepEqual(normalizePageInteractions([{ schemaVersion: 1, event: 'focus', action: 'select-tab', targetId: target.id, itemIndex: 1 }], source, page.nodes), [
    { schemaVersion: 1, event: 'focus', action: 'select-tab', targetId: target.id, itemIndex: 1 }
  ], 'keyboard focus is a typed, same-page trigger for the same safe action allowlist');
  assert.deepEqual(normalizePageInteractions([{ schemaVersion: 1, event: 'hover', action: 'select-tab', targetId: target.id, itemIndex: 1 }], source, page.nodes), [
    { schemaVersion: 1, event: 'hover', action: 'select-tab', targetId: target.id, itemIndex: 1 }
  ], 'hover is limited to the reversible, same-page tab-selection action');
  assert.deepEqual(normalizePageInteractions([{ schemaVersion: 1, event: 'load', action: 'select-tab', targetId: target.id, itemIndex: 1 }], source, page.nodes), [
    { schemaVersion: 1, event: 'load', action: 'select-tab', targetId: target.id, itemIndex: 1 }
  ], 'page-load actions are limited to selecting one same-page tab');
  assert.deepEqual(normalizePageInteractions([{ schemaVersion: 1, event: 'timer', action: 'select-tab', targetId: target.id, itemIndex: 1, delayMs: 5000 }], source, page.nodes), [
    { schemaVersion: 1, event: 'timer', action: 'select-tab', targetId: target.id, itemIndex: 1, delayMs: 5000 }
  ], 'timed actions use a finite delay and only select a same-page tab');
  assert.deepEqual(normalizePageInteractions([{ schemaVersion: 1, event: 'click', action: 'toggle-disclosure', targetId: disclosure.id, itemIndex: 0 }], source, page.nodes), [
    { schemaVersion: 1, event: 'click', action: 'toggle-disclosure', targetId: disclosure.id, itemIndex: 0 }
  ]);
  assert.deepEqual(normalizePageInteractions([{ schemaVersion: 1, event: 'click', action: 'open-disclosure', targetId: disclosure.id, itemIndex: 0 }], source, page.nodes), [
    { schemaVersion: 1, event: 'click', action: 'open-disclosure', targetId: disclosure.id, itemIndex: 0 }
  ], 'open is an explicit, idempotent same-page action for native disclosures');
  assert.deepEqual(normalizePageInteractions([{ schemaVersion: 1, event: 'focus', action: 'close-disclosure', targetId: disclosure.id, itemIndex: 0 }], source, page.nodes), [
    { schemaVersion: 1, event: 'focus', action: 'close-disclosure', targetId: disclosure.id, itemIndex: 0 }
  ], 'close is an explicit, keyboard-operable same-page action for native disclosures');
  assert.deepEqual(normalizePageInteractions([{ schemaVersion: 1, event: 'click', action: 'scroll-to', targetId: target.id }], source, page.nodes), [
    { schemaVersion: 1, event: 'click', action: 'scroll-to', targetId: target.id }
  ]);
  assert.deepEqual(normalizePageInteractions(undefined, source, page.nodes), []);
});

test('Page Action registry rejects scripts, selectors, foreign/missing nodes, type confusion, invalid indexes and link hijacking', () => {
  const { page, source, target, disclosure } = fixture();
  const action = (patch = {}) => ({ schemaVersion: 1, event: 'click', action: 'scroll-to', targetId: target.id, ...patch });
  for (const invalid of [
    action({ action: 'javascript', code: 'alert(1)' }),
    action({ targetId: '#anything' }),
    action({ targetId: 'not_on_this_page' }),
    action({ targetId: source.id }),
    action({ selector: 'body' }),
    action({ event: 'hover' }),
    action({ event: 'load' }),
    { schemaVersion: 1, event: 'load', action: 'scroll-to', targetId: target.id },
    { schemaVersion: 1, event: 'timer', action: 'select-tab', targetId: target.id, itemIndex: 1 },
    { schemaVersion: 1, event: 'timer', action: 'select-tab', targetId: target.id, itemIndex: 1, delayMs: 1234 },
    { schemaVersion: 1, event: 'timer', action: 'select-tab', targetId: target.id, itemIndex: 1, delayMs: 5000, code: 'alert(1)' },
    { schemaVersion: 1, event: 'click', action: 'select-tab', targetId: target.id, itemIndex: 1, delayMs: 5000 },
    { schemaVersion: 1, event: 'timer', action: 'scroll-to', targetId: target.id, delayMs: 5000 },
    { schemaVersion: 1, event: 'click', action: 'select-tab', targetId: target.id, itemIndex: 2 },
    { schemaVersion: 1, event: 'click', action: 'toggle-disclosure', targetId: target.id, itemIndex: 0 },
    { schemaVersion: 1, event: 'hover', action: 'open-disclosure', targetId: disclosure.id, itemIndex: 0 },
    { schemaVersion: 1, event: 'load', action: 'close-disclosure', targetId: disclosure.id, itemIndex: 0 }
  ]) assert.throws(() => normalizePageInteractions([invalid], source, page.nodes));
  assert.throws(() => normalizePageInteractions([action({ event: 'hover', action: 'scroll-to' })], source, page.nodes), /nem támogatott/,
    'hover cannot unexpectedly scroll the page while the pointer moves');
  assert.throws(() => normalizePageInteractions([{ schemaVersion: 1, event: 'hover', action: 'toggle-disclosure', targetId: disclosure.id, itemIndex: 0 }], source, page.nodes), /nem támogatott/,
    'hover cannot silently toggle a disclosure that would stay open after pointer exit');
  assert.throws(() => normalizePageInteractions([action(), action()], source, page.nodes));
  source.props.href = '/p/home';
  assert.throws(() => normalizePageInteractions([action()], source, page.nodes));
});

test('EDT-039 permits submit only on a bound Form for safe same-page result actions', () => {
  const { page, source, target, disclosure, form } = fixture();
  const submitToTabs = { schemaVersion: 1, event: 'submit', action: 'select-tab', targetId: target.id, itemIndex: 1 };
  assert.deepEqual(pageActionEventsForSource(form, 'select-tab'), ['submit']);
  assert.deepEqual(pageActionEventsForSource(form, 'scroll-to'), ['submit']);
  assert.deepEqual(pageActionEventsForSource(form, 'open-disclosure'), ['submit']);
  assert.deepEqual(pageActionEventsForSource(form, 'close-disclosure'), [], 'submit cannot close a result disclosure');
  assert.deepEqual(pageActionEventsForSource(form, 'toggle-disclosure'), [], 'submit cannot toggle a result disclosure');
  assert.deepEqual(normalizePageInteractions([submitToTabs], form, page.nodes), [submitToTabs]);
  assert.deepEqual(pageInteractionAttributes({ ...form, interactions: [submitToTabs] }, page.nodes), {
    'data-page-action': 'select-tab', 'data-page-action-event': 'submit', 'data-page-action-target': target.id, 'data-page-action-index': '1'
  });

  const unboundForm = { ...form, props: { formBindingVersion: 1 } };
  const unsupportedFormVersion = { ...form, props: { ...form.props, formBindingVersion: 2 } };
  assert.throws(() => normalizePageInteractions([{ ...submitToTabs, event: 'click' }], form, page.nodes), /nem támogatott/,
    'a Form source accepts submit only, never button events');
  assert.throws(() => normalizePageInteractions([submitToTabs], source, page.nodes), /nem támogatott/,
    'a Button source cannot opt into the submit trigger');
  const openResult={...submitToTabs, action:'open-disclosure', targetId:disclosure.id,itemIndex:0};
  assert.deepEqual(normalizePageInteractions([openResult],form,page.nodes),[openResult]);
  for(const action of ['close-disclosure','toggle-disclosure'])assert.throws(()=>normalizePageInteractions([{...openResult,action}],form,page.nodes),/nem támogatott/);
  for(const patch of [{itemIndex:1},{targetId:target.id},{targetId:'foreign_site_disclosure'},{event:'focus'},{script:'alert(1)'}])assert.throws(()=>normalizePageInteractions([{...openResult,...patch}],form,page.nodes));
  assert.throws(()=>normalizePageInteractions([openResult],form,{...page.nodes,[disclosure.id]:{...disclosure,metadata:{}}}),/nem használható/,'legacy target is not offered for the new Form action');
  const dropdown={...disclosure,type:'dropdown'};assert.deepEqual(normalizePageInteractions([openResult],form,{...page.nodes,[disclosure.id]:dropdown}),[openResult]);
  assert.throws(() => normalizePageInteractions([submitToTabs], unboundForm, page.nodes), /nem támogatott/,
    'an unbound Form cannot claim a submit trigger');
  assert.throws(() => normalizePageInteractions([submitToTabs], unsupportedFormVersion, page.nodes), /nem támogatott/,
    'only the versioned Form binding supports the submit trigger');
});

test('EDT-039 Form interaction controls expose only submit-compatible allowlisted actions', () => {
  const { page, form, target, disclosure } = fixture();
  const previous = globalThis.document;
  globalThis.document = { createElement: tagName => new ElementStub(tagName) };
  try {
    let applied;
    const panel = renderPageInteractionControls(form, page, value => { applied = value; });
    const actionField = panel.children.find(child => child.dataset?.pageInteractionField === 'action');
    const eventField = panel.children.find(child => child.dataset?.pageInteractionField === 'event');
    const actionSelect = actionField.children.find(child => child.tagName === 'SELECT');
    const eventSelect = eventField.children.find(child => child.tagName === 'SELECT');
    assert.deepEqual(actionSelect.children.map(option => option.value), ['', 'scroll-to', 'jump-to-anchor', 'select-tab', 'select-carousel-slide', 'open-disclosure', 'show-element'],
      'Form controls offer only existing actions that can present a same-page result');
    assert.deepEqual(eventSelect.children.map(option => option.value), ['submit']);
    assert.equal(eventSelect.value, 'submit');

    actionSelect.value = 'select-tab';
    actionSelect.onchange();
    assert.deepEqual(applied, [{ schemaVersion: 1, event: 'submit', action: 'select-tab', targetId: target.id, itemIndex: 0 }],
      'choosing a Form action records the typed submit trigger and an existing same-page target');
    assert.deepEqual(eventField.children.find(child => child.tagName === 'SELECT').children.map(option => option.value), ['submit']);
    actionSelect.value='open-disclosure';actionSelect.onchange();
    assert.deepEqual(applied,[{schemaVersion:1,event:'submit',action:'open-disclosure',targetId:disclosure.id,itemIndex:0}]);
  } finally {
    if (previous === undefined) delete globalThis.document; else globalThis.document = previous;
  }
});

test('a target cannot receive competing automatic load/timer defaults from multiple buttons', () => {
  const { document, page, source, target } = fixture();
  const second = { id: 'button_two', type: 'button', parentId: page.rootId, children: [], props: {}, metadata: { contentVersion: 1 }, interactions: [] };
  page.nodes[second.id] = second;
  page.nodes[page.rootId].children.push(second.id);

  source.interactions = [{ schemaVersion: 1, event: 'timer', action: 'select-tab', targetId: target.id, itemIndex: 1, delayMs: 5000 }];
  second.interactions = [{ schemaVersion: 1, event: 'load', action: 'select-tab', targetId: target.id, itemIndex: 0 }];
  assert.match(validateDocument(document).join('\n'), /invalid page interaction.*automatikus oldalinterakció/,
    'two valid but conflicting page defaults must not be silently resolved by DOM order');

  second.interactions = [{ schemaVersion: 1, event: 'click', action: 'select-tab', targetId: target.id, itemIndex: 0 }];
  assert.deepEqual(validateDocument(document), [], 'explicit user actions may still share a target with one automatic default');
});

test('invalid persisted page actions fail Page Model validation and are omitted from rendered attributes', () => {
  const { document, page, source, target, disclosure } = fixture();
  source.interactions = [{ schemaVersion: 1, event: 'click', action: 'run-code', targetId: target.id, code: '<script>bad()</script>' }];
  assert.match(validateDocument(document).join('\n'), /invalid page interaction/);
  assert.equal(safePageInteraction(source, page.nodes), null);
  assert.deepEqual(pageInteractionAttributes(source, page.nodes), {});
  assert.equal(contentAttributes(source, { pageNodes: page.nodes })['data-page-action'], undefined);
  source.interactions = [{ schemaVersion: 1, event: 'click', action: 'select-tab', targetId: target.id, itemIndex: 0 }];
  assert.deepEqual(validateDocument(document), [], 'the Page Model accepts the declared same-page action');
  assert.equal(contentAttributes(source, { pageNodes: page.nodes })['data-page-action'], 'select-tab');
  assert.equal(contentAttributes(source, { pageNodes: page.nodes })['data-page-action-event'], 'click');
  assert.equal(contentAttributes(source, { pageNodes: page.nodes })['data-page-action-target'], target.id);
  source.interactions[0] = { schemaVersion: 1, event: 'timer', action: 'select-tab', targetId: target.id, itemIndex: 1, delayMs: 5000 };
  assert.equal(pageInteractionAttributes(source, page.nodes)['data-page-action-delay-ms'], '5000');
  source.interactions[0] = { schemaVersion: 1, event: 'focus', action: 'select-tab', targetId: target.id, itemIndex: 1 };
  assert.equal(pageInteractionAttributes(source, page.nodes)['data-page-action-event'], 'focus');
  source.interactions[0] = { ...source.interactions[0], event: 'hover', action: 'select-tab', itemIndex: 1 };
  assert.equal(contentAttributes(source, { pageNodes: page.nodes })['data-page-action-event'], 'hover');
  source.interactions[0].action = 'scroll-to';
  assert.equal(safePageInteraction(source, page.nodes), null, 'an event/action mismatch is ignored even when persisted data is malformed');
  source.interactions[0] = { schemaVersion: 1, event: 'click', action: 'open-disclosure', targetId: disclosure.id, itemIndex: 0 };
  assert.equal(pageInteractionAttributes(source, page.nodes)['data-page-action'], 'open-disclosure');
  source.interactions[0] = { schemaVersion: 1, event: 'focus', action: 'close-disclosure', targetId: disclosure.id, itemIndex: 0 };
  assert.equal(pageInteractionAttributes(source, page.nodes)['data-page-action-event'], 'focus');
  source.interactions[0] = { ...source.interactions[0], targetId: target.id };
  assert.equal(safePageInteraction(source, page.nodes), null, 'explicit disclosure actions reject a target of the wrong type');
  source.interactions[0] = { schemaVersion: 1, event: 'click', action: 'select-tab', targetId: target.id, itemIndex: 0 };
  source.props = { text: 'Tovább', href: '' };
  assert.equal(getPublicationContentGuidance(source, { pageNodes: page.nodes }), null, 'the declared action satisfies button publication guidance');
  assert.doesNotThrow(() => validatePageForPublication(page), 'an action button can publish without a fake destination URL');
  source.interactions[0].targetId = 'foreign_node';
  assert.match(getPublicationContentGuidance(source, { pageNodes: page.nodes }).message, /hivatkozási célt/,
    'an invalid action cannot bypass the required navigation/publication guard');
});

test('EDT-039 runtime refuses a select-tab action whose rendered target is not an owned Tabs node',()=>{
  const listeners=new Map(),attributes={'aria-selected':'false'},panel={hidden:true};
  const target={dataset:{pageNodeId:'target_text',contentType:'text'},querySelector:selector=>selector==='.creator-tabs'?group:null,querySelectorAll:selector=>selector==='.creator-tabs [role="tab"]'?[tab]:[],closest:()=>null};
  const group={closest:selector=>selector==='[data-page-node-id]'?target:null,querySelectorAll:selector=>selector==='[role="tab"]'?[tab]:selector==='[role="tabpanel"]'?[panel]:[]};
  const tab={disabled:false,closest:selector=>selector==='.creator-tabs'?group:selector==='[data-page-node-id]'?target:null,setAttribute:(name,value)=>{attributes[name]=String(value)},getAttribute:name=>attributes[name]??null};
  const source={dataset:{pageNodeId:'source_button',pageAction:'select-tab',pageActionEvent:'click',pageActionTarget:'target_text',pageActionIndex:'0'}};
  const root={dataset:{},ownerDocument:{},closest:()=>null,contains:value=>value===source||value===target,querySelector:selector=>selector==='[data-page-node-id="target_text"]'?target:null,querySelectorAll:()=>[],addEventListener:(type,listener)=>listeners.set(type,listener)};
  initContentInteractions(root);
  let prevented=false;
  listeners.get('click')({target:{closest:selector=>selector==='[data-page-action]'?source:null},preventDefault:()=>{prevented=true}});
  assert.equal(attributes['aria-selected'],'false','malformed text markup cannot expose or select a nested tab');
  assert.equal(panel.hidden,true);
  assert.equal(prevented,false,'rejected markup does not consume the native click');
});

test('EDT-039 runtime refuses carousel and disclosure actions on a wrongly typed rendered target',()=>{
  for(const [action,targetType] of [['select-carousel-slide','text'],['open-disclosure','text']]){
    const listeners=new Map();let nestedWidgetLookups=0,prevented=false;
    const target={dataset:{pageNodeId:'wrong_target',contentType:targetType},querySelector(){nestedWidgetLookups++;return null}};
    const source={dataset:{pageNodeId:'source_button',pageAction:action,pageActionEvent:'click',pageActionTarget:'wrong_target',pageActionIndex:'0'}};
    const root={dataset:{},ownerDocument:{},closest:()=>null,contains:value=>value===source||value===target,querySelector:selector=>selector==='[data-page-node-id="wrong_target"]'?target:null,querySelectorAll:()=>[],addEventListener:(type,listener)=>listeners.set(type,listener)};
    initContentInteractions(root);
    listeners.get('click')({target:{closest:selector=>selector==='[data-page-action]'?source:null},preventDefault:()=>{prevented=true}});
    assert.equal(nestedWidgetLookups,0,`${action}: the runtime rejects a target type before querying component markup`);
    assert.equal(prevented,false,`${action}: rejected markup preserves the native click`);
  }
});

test('only the Editor recovery loader may open invalid persisted page actions', () => {
  const { document, source, target } = fixture();
  source.interactions = [{ schemaVersion: 9, event: 'load', action: 'run-code', targetId: target.id, code: 'alert(1)' }];
  assert.throws(() => createEditorState(document), /invalid page interaction/, 'normal Editor state creation remains strict');
  const recoveryState = createEditorState(document, { allowInvalidPageInteractions: true });
  assert.deepEqual(recoveryState.document.pages[document.activePageId].nodes[source.id].interactions, source.interactions,
    'recovery loading preserves the unsupported value rather than mutating the draft');
  const malformedStructure = structuredClone(document);
  malformedStructure.pages[document.activePageId].nodes[source.id].children = 'invalid';
  assert.throws(() => createEditorState(malformedStructure, { allowInvalidPageInteractions: true }), /children must be an array/,
    'the recovery option does not bypass unrelated Page Model validation');
  assert.throws(() => normalizePageInteractions(source.interactions, source, document.pages[document.activePageId].nodes), /nem támogatott/,
    'the runtime schema continues to reject the legacy action');
});

test('deleting a page-action target subtree detaches dependent actions and Undo restores both', () => {
  const state = createEditorState(createDocument());
  const rootId = state.document.pages[state.document.activePageId].rootId;
  const nodes = () => state.document.pages[state.document.activePageId].nodes;

  execute(state, { type: 'element.add', payload: { type: 'button', parentId: rootId, name: 'Lap megnyitása' } });
  const sourceId = state.selection.primaryId;
  execute(state, { type: 'content.properties.set', payload: { nodeId: sourceId, patch: { text: 'Második lap', href: '' } } });
  execute(state, { type: 'element.add', payload: { type: 'section', parentId: rootId, name: 'Törölhető szekció' } });
  const sectionId = state.selection.primaryId;
  execute(state, { type: 'element.add', payload: { type: 'tabs', parentId: sectionId, name: 'Célfülek' } });
  const tabsId = state.selection.primaryId;
  execute(state, { type: 'content.properties.set', payload: { nodeId: tabsId, patch: { items: [{ title: 'Első' }, { title: 'Második' }] } } });
  execute(state, { type: 'element.update', payload: { nodeId: sourceId, patch: { interactions: [{ schemaVersion: 1, event: 'click', action: 'select-tab', targetId: tabsId, itemIndex: 1 }] } } });

  execute(state, { type: 'element.delete', payload: { nodeId: sectionId } });
  assert.equal(nodes()[sectionId], undefined);
  assert.equal(nodes()[tabsId], undefined, 'deleting a parent removes its entire target subtree');
  assert.deepEqual(nodes()[sourceId].interactions, [], 'surviving buttons no longer keep an invalid Page Action target');
  assert.deepEqual(validateDocument(state.document), [], 'deletion leaves the persisted document valid');

  execute(state, { type: 'history.undo' });
  const restored = state.document.pages[state.document.activePageId].nodes;
  assert.ok(restored[sectionId]);
  assert.ok(restored[tabsId]);
  assert.deepEqual(restored[sourceId].interactions, [{ schemaVersion: 1, event: 'click', action: 'select-tab', targetId: tabsId, itemIndex: 1 }], 'Undo restores the target and its action from one snapshot');

  execute(state, { type: 'history.redo' });
  const redone = state.document.pages[state.document.activePageId].nodes;
  assert.equal(redone[tabsId], undefined);
  assert.deepEqual(redone[sourceId].interactions, [], 'Redo repeats the valid deletion and dependent-action cleanup');
});

test('carousel selection is a typed indexed click/focus and bound Form submit action restricted to authored carousel targets', () => {
  const { page, source, target, form } = fixture();
  const carousel = {id:'carousel_one',type:'carousel',props:{items:[{alt:'Első kép'},{caption:'Második kép'}]},metadata:{contentVersion:1},children:[]};
  page.nodes[carousel.id]=carousel;
  const action={schemaVersion:1,event:'click',action:'select-carousel-slide',targetId:carousel.id,itemIndex:1};
  assert.deepEqual(normalizePageInteractions([action],source,page.nodes),[action]);
  assert.deepEqual(normalizePageInteractions([{...action,event:'focus'}],source,page.nodes),[{...action,event:'focus'}]);
  assert.deepEqual(pageInteractionAttributes({...source,interactions:[action]},page.nodes),{
    'data-page-action':'select-carousel-slide','data-page-action-event':'click','data-page-action-target':carousel.id,'data-page-action-index':'1'
  });
  for (const patch of [{itemIndex:-1},{itemIndex:2},{itemIndex:1.5},{targetId:target.id},{event:'hover'},{event:'load'},{event:'timer',delayMs:3000},{action:'constructor'},{code:'alert(1)'}])
    assert.throws(()=>normalizePageInteractions([{...action,...patch}],source,page.nodes));
  const formAction={...action,event:'submit'};
  assert.deepEqual(normalizePageInteractions([formAction],form,page.nodes),[formAction]);
  assert.throws(()=>normalizePageInteractions([formAction],{...form,props:{}},page.nodes));
  assert.throws(()=>normalizePageInteractions([formAction],source,page.nodes));
  assert.throws(()=>normalizePageInteractions([{...formAction,itemIndex:9}],form,page.nodes));
  carousel.metadata={};
  assert.throws(()=>normalizePageInteractions([action],source,page.nodes));
  const persistedLegacyTabs={...target,metadata:{}};
  const legacyNodes={...page.nodes,[target.id]:persistedLegacyTabs};
  const legacyTabAction={...action,action:'select-tab',targetId:target.id};
  assert.deepEqual(normalizePageInteractions([legacyTabAction],source,legacyNodes),[legacyTabAction],
    'existing versionless tab targets retain their previous persisted validation contract');
  carousel.metadata={contentVersion:1};
  const previous=globalThis.document;globalThis.document={createElement:tagName=>new ElementStub(tagName)};
  try{
    let applied;
    const panel=renderPageInteractionControls({...source,interactions:[action]},page,value=>{applied=value});
    const selector=panel.querySelectorAll('[data-page-interaction-field]').find(el=>el.dataset.pageInteractionField==='Kiválasztott dia')?.children.find(el=>el.tagName==='SELECT');
    assert.ok(selector,'the Inspector exposes the typed slide picker');
    assert.equal(selector.value,'1');
    assert.deepEqual(selector.children.map(option=>option.textContent),['Első kép','Második kép']);
    selector.value='0';selector.onchange();
    assert.deepEqual(applied,[{...action,itemIndex:0}]);
  }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous}
});

test('typed anchor jump validates an exact same-page authored accessible target, not user-provided hash or selector',()=>{
  const {page,source,form,target}=fixture();
  const heading={id:'heading_one',type:'heading',metadata:{contentVersion:1},accessibility:{id:'details-heading'},props:{text:'További információ'},children:[]};
  const duplicate={id:'duplicate',type:'text',metadata:{contentVersion:1},accessibility:{anchorId:'details-heading'},props:{text:'Duplicate'},children:[]};
  page.nodes[heading.id]=heading;
  const action={schemaVersion:1,event:'click',action:'jump-to-anchor',targetId:heading.id};
  assert.deepEqual(normalizePageInteractions([action],source,page.nodes),[action]);
  assert.deepEqual(pageActionEventsForSource(source,'jump-to-anchor'),['click']);
  assert.deepEqual(pageActionEventsForSource(form,'jump-to-anchor'),['submit']);
  assert.deepEqual(normalizePageInteractions([{...action,event:'submit'}],form,page.nodes),[{...action,event:'submit'}]);
  assert.deepEqual(pageInteractionAttributes({...source,interactions:[action]},page.nodes),{
    'data-page-action':'jump-to-anchor','data-page-action-event':'click','data-page-action-target':heading.id
  },'the persisted action references the stable node ID, not a mutable hash');
  for(const patch of [{event:'focus'},{event:'hover'},{event:'load'},{event:'timer',delayMs:3000},{event:'submit'},{anchor:'details-heading'},{href:'https://example.com'},{targetId:target.id},{targetId:'foreign'}])
    assert.throws(()=>normalizePageInteractions([{...action,...patch}],source,page.nodes));
  for(const accessibility of [{},{id:'invalid hash'},{id:'content-canvas'},{id:'details-heading',decorative:true}]){
    heading.accessibility=accessibility;
    assert.throws(()=>normalizePageInteractions([action],source,page.nodes));
  }
  heading.accessibility={id:'details-heading'};page.nodes[duplicate.id]=duplicate;
  assert.throws(()=>normalizePageInteractions([action],source,page.nodes),'ambiguous legacy anchor rejected');
  delete page.nodes[duplicate.id];
  heading.type='button';
  assert.throws(()=>normalizePageInteractions([action],source,page.nodes),'target must not be a focus-triggering button');
  heading.type='heading';heading.metadata={};
  assert.throws(()=>normalizePageInteractions([action],source,page.nodes),'versionless target is not guaranteed to have the authored runtime identity');
  heading.metadata={contentVersion:1};
  heading.accessibility={id:'renamed-heading'};
  assert.deepEqual(normalizePageInteractions([action],source,page.nodes),[action],'renaming the anchor preserves the action reference');
  heading.accessibility={anchorId:'legacy-effective-id',id:'dormant-id'};
  assert.deepEqual(normalizePageInteractions([action],source,page.nodes),[action],'safe effective legacy alias is accepted on an authored target');
  const previous=globalThis.document;globalThis.document={createElement:tagName=>new ElementStub(tagName)};
  try{
    let applied;
    const panel=renderPageInteractionControls({...source,interactions:[action]},page,value=>{applied=value});
    const selector=panel.querySelectorAll('[data-page-interaction-field]').find(el=>el.dataset.pageInteractionField==='Cél elem')?.children.find(el=>el.tagName==='SELECT');
    assert.ok(selector);
    assert.deepEqual(selector.children.map(option=>option.value),[heading.id],'only eligible anchored target is offered');
    assert.match(selector.children[0].textContent,/#legacy-effective-id/);
    const actionSelect=panel.children.find(child=>child.dataset.pageInteractionField==='action').children.find(child=>child.tagName==='SELECT');
    actionSelect.value='scroll-to';actionSelect.onchange();
    assert.equal(applied[0].action,'scroll-to','legacy non-hash scrolling still works');
  }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous}
});

test('native versionless Rich Text is an anchor target without conversion or broadening other actions',()=>{
  const {page,source,form}=fixture();
  const rich={id:'legacy_rich',type:'richtext',name:'Meglévő Rich Text',accessibility:{id:'rich-anchor'},props:{richText:{type:'richtext-document',schemaVersion:1,blocks:[{type:'paragraph',children:[{type:'text',text:'Szöveg',marks:[]}]}]}},children:[]};
  page.nodes[rich.id]=rich;
  const before=structuredClone(rich);
  const action={schemaVersion:1,event:'click',action:'jump-to-anchor',targetId:rich.id};
  assert.deepEqual(normalizePageInteractions([action],source,page.nodes),[action]);
  assert.deepEqual(normalizePageInteractions([{...action,event:'submit'}],form,page.nodes),[{...action,event:'submit'}]);
  assert.equal(pageInteractionAttributes({...source,interactions:[action]},page.nodes)['data-page-action-target'],rich.id);
  const previous=globalThis.document;globalThis.document={createElement:tagName=>new ElementStub(tagName)};
  try{
    const panel=renderPageInteractionControls({...source,interactions:[action]},page,()=>{});
    const options=()=>panel.querySelectorAll('[data-page-interaction-field]').find(el=>el.dataset.pageInteractionField==='Cél elem')?.children.find(el=>el.tagName==='SELECT')?.children||[];
    assert.deepEqual(options().map(option=>option.value),[rich.id]);
    assert.match(options()[0].textContent,/#rich-anchor/);
    const actionSelect=panel.children.find(child=>child.dataset.pageInteractionField==='action').children.find(child=>child.tagName==='SELECT');
    actionSelect.value='scroll-to';actionSelect.onchange();
    assert.ok(!options().some(option=>option.value===rich.id),'legacy Rich Text is not exposed for unrelated actions');
  }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous}
  assert.deepEqual(rich,before,'reading and selecting never upgrades or mutates existing Rich Text');
  for(const accessibility of [{},{id:'content-canvas'},{id:'rich-anchor',decorative:true}]){rich.accessibility=accessibility;assert.throws(()=>normalizePageInteractions([action],source,page.nodes));}
  rich.accessibility={anchorId:'legacy-rich',id:'dormant'};
  assert.deepEqual(normalizePageInteractions([action],source,page.nodes),[action]);
  page.nodes.duplicate={id:'duplicate',type:'text',accessibility:{id:'legacy-rich'}};
  assert.throws(()=>normalizePageInteractions([action],source,page.nodes));
  delete page.nodes.duplicate;
  rich.metadata={contentVersion:99};assert.throws(()=>normalizePageInteractions([action],source,page.nodes));
});

test('Inspector dynamically clears missing-target guidance and skips empty indexed targets',()=>{
  const {page,source,target}=fixture();
  const emptyTabs={...target,id:'empty_tabs',name:'Üres',props:{items:[]}};
  page.nodes={empty_tabs:emptyTabs,...page.nodes};
  const previous=globalThis.document;globalThis.document={createElement:tagName=>new ElementStub(tagName)};
  try{
    let applied;
    const panel=renderPageInteractionControls(source,page,value=>{applied=value});
    const actionSelect=panel.children.find(child=>child.dataset.pageInteractionField==='action').children.find(child=>child.tagName==='SELECT');
    actionSelect.value='jump-to-anchor';actionSelect.onchange();
    assert.ok(panel.children.some(child=>child.textContent?.includes('egyedi oldalbeli azonosítót')));
    assert.equal(applied,undefined,'no unavailable target can be persisted by selecting an action');
    actionSelect.value='select-tab';actionSelect.onchange();
    assert.equal(panel.children.some(child=>child.textContent?.includes('egyedi oldalbeli azonosítót')),false,'switching actions removes obsolete guidance');
    assert.equal(applied[0].targetId,target.id,'empty indexed target cannot be auto-selected');
  }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous}
});

test('custom carousel navigation is index-free, click-only, same-page and authored-target-only', () => {
  const { page, source, target, form } = fixture();
  const carousel={id:'carousel_custom',type:'carousel',props:{items:[{alt:'Első kép'},{alt:'Második kép'}]},metadata:{contentVersion:1},children:[]};
  page.nodes[carousel.id]=carousel;
  const actions=['carousel-previous','carousel-next','carousel-first','carousel-last'];
  for(const action of actions){
    const record={schemaVersion:1,event:'click',action,targetId:carousel.id};
    assert.deepEqual(normalizePageInteractions([record],source,page.nodes),[record]);
    assert.deepEqual(pageActionEventsForSource(source,action),['click']);
    assert.deepEqual(pageActionEventsForSource(form,action),[]);
    assert.deepEqual(pageInteractionAttributes({...source,interactions:[record]},page.nodes),{
      'data-page-action':action,'data-page-action-event':'click','data-page-action-target':carousel.id
    });
    for(const patch of [{event:'focus'},{event:'hover'},{event:'load'},{event:'timer',delayMs:3000},{event:'submit'},{targetId:target.id},{targetId:'other_site'},{targetId:source.id},{itemIndex:0},{selector:'.carousel'},{code:'bad()'}]){
      assert.throws(()=>normalizePageInteractions([{...record,...patch}],source,page.nodes));
    }
    assert.throws(()=>normalizePageInteractions([record],{...source,props:{href:'/p/home'}},page.nodes));
    assert.throws(()=>normalizePageInteractions([{...record,event:'submit'}],form,page.nodes));
    assert.throws(()=>normalizePageInteractions([record],source,{...page.nodes,[carousel.id]:{...carousel,metadata:{}}}));
    const resized={...carousel,props:{items:[{alt:'Egyetlen kép'}]}};
    assert.deepEqual(normalizePageInteractions([record],source,{...page.nodes,[carousel.id]:resized}),[record],
      'the relative reference stays valid when the target shrinks to one item');
  }
  const previous=globalThis.document;globalThis.document={createElement:tagName=>new ElementStub(tagName)};
  try{
    let applied;
    const panel=renderPageInteractionControls(source,page,value=>{applied=value});
    const selector=panel.querySelectorAll('[data-page-interaction-field]').find(el=>el.dataset.pageInteractionField==='action').children.find(el=>el.tagName==='SELECT');
    for(const action of actions)assert.ok(selector.children.some(option=>option.value===action));
    selector.value='carousel-next';selector.onchange();
    assert.deepEqual(applied,[{schemaVersion:1,event:'click',action:'carousel-next',targetId:carousel.id}]);
    assert.equal(panel.querySelectorAll('[data-page-interaction-field]').some(el=>el.dataset.pageInteractionField==='Kiválasztott dia'),false);
    assert.deepEqual(panel.querySelectorAll('[data-page-interaction-field]').find(el=>el.dataset.pageInteractionField==='event').children.find(el=>el.tagName==='SELECT').children.map(option=>option.value),['click']);
  }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous}
});

test('relative tab controls are click-only, index-free, same-page and wrap safely',()=>{
 const {page,source,target,form,disclosure}=fixture();
 for(const action of ['tab-previous','tab-next','tab-first','tab-last']){
  const record={schemaVersion:1,event:'click',action,targetId:target.id};
  assert.deepEqual(normalizePageInteractions([record],source,page.nodes),[record]);
  assert.deepEqual(pageActionEventsForSource(source,action),['click']);
  assert.deepEqual(pageActionEventsForSource(form,action),[]);
  assert.deepEqual(pageInteractionAttributes({...source,interactions:[record]},page.nodes),{'data-page-action':action,'data-page-action-event':'click','data-page-action-target':target.id});
  for(const patch of [{event:'focus'},{event:'submit'},{event:'timer',delayMs:3000},{itemIndex:0},{targetId:disclosure.id},{targetId:'foreign_site'}])assert.throws(()=>normalizePageInteractions([{...record,...patch}],source,page.nodes));
  assert.throws(()=>normalizePageInteractions([record],source,{...page.nodes,[target.id]:{...target,metadata:{}}}));
 }
 assert.equal(relativeTabIndex('tab-next',2,3),0);
 assert.equal(relativeTabIndex('tab-previous',0,3),2);
 assert.equal(relativeTabIndex('tab-first',2,3),0);
 assert.equal(relativeTabIndex('tab-last',0,3),2);
 assert.equal(relativeTabIndex('tab-next',-1,3),0);
 assert.equal(relativeTabIndex('tab-next',0,0),-1);
 assert.equal(relativeTabIndex('constructor',0,3),-1);
 const previous=globalThis.document;globalThis.document={createElement:tagName=>new ElementStub(tagName)};
 try{
  let applied;
  const panel=renderPageInteractionControls(source,page,value=>{applied=value});
  const select=panel.querySelectorAll('[data-page-interaction-field]').find(el=>el.dataset.pageInteractionField==='action').children.find(el=>el.tagName==='SELECT');
  for(const action of ['tab-previous','tab-next','tab-first','tab-last'])assert.ok(select.children.some(option=>option.value===action));
  select.value='tab-next';select.onchange();
  assert.deepEqual(applied,[{schemaVersion:1,event:'click',action:'tab-next',targetId:target.id}]);
  assert.equal(panel.querySelectorAll('[data-page-interaction-field]').some(el=>el.dataset.pageInteractionField==='Kiválasztott fül'),false);
 }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous}
});

test('whole disclosure actions are click-only, index-free, same-page and compatible with exclusive groups',()=>{
 const {source,page,disclosure,form,target}=fixture();
 disclosure.props.items.push({title:'Második'});
 for(const action of DISCLOSURE_GROUP_ACTIONS){
  const record={schemaVersion:1,event:'click',action,targetId:disclosure.id};
  assert.deepEqual(normalizePageInteractions([record],source,page.nodes),[record]);
  assert.equal(pageInteractionAttributes({...source,interactions:[record]},page.nodes)['data-page-action-index'],undefined);
  for(const patch of [{itemIndex:0},{event:'focus'},{event:'hover'},{event:'timer',delayMs:3000},{targetId:target.id}]){
   assert.throws(()=>normalizePageInteractions([{...record,...patch}],source,page.nodes));
  }
  assert.throws(()=>normalizePageInteractions([{...record,event:'submit'}],form,page.nodes));
 }
 disclosure.props.singleOpen=true;
 assert.equal(canTargetDisclosureGroup('open-all-disclosures',disclosure),false);
 assert.equal(canTargetDisclosureGroup('toggle-all-disclosures',disclosure),false);
 assert.equal(canTargetDisclosureGroup('close-all-disclosures',disclosure),true);
 assert.throws(()=>normalizePageInteractions([{schemaVersion:1,event:'click',action:'open-all-disclosures',targetId:disclosure.id}],source,page.nodes));
 assert.doesNotThrow(()=>normalizePageInteractions([{schemaVersion:1,event:'click',action:'close-all-disclosures',targetId:disclosure.id}],source,page.nodes));
 disclosure.props.items=[];
 assert.equal(canTargetDisclosureGroup('close-all-disclosures',disclosure),false);
});
test('whole disclosure runtime is idempotent and restores focus before closing focused content',()=>{
 let focused=0;const active={};const document={activeElement:active};const summary={focus:()=>focused++};
 const items=[{open:false,hasAttribute:()=>false},{open:true,hasAttribute:()=>false,ownerDocument:document,contains:el=>el===active,querySelector:()=>summary}];
 assert.equal(applyDisclosureGroupAction('open-all-disclosures',items),true);
 assert.deepEqual(items.map(i=>i.open),[true,true]);
 assert.equal(applyDisclosureGroupAction('open-all-disclosures',items),true);
 assert.equal(applyDisclosureGroupAction('toggle-all-disclosures',items),true);
 assert.deepEqual(items.map(i=>i.open),[false,false]);assert.equal(focused,1);
 assert.equal(applyDisclosureGroupAction('toggle-all-disclosures',items),true);
 assert.deepEqual(items.map(i=>i.open),[true,true]);
 assert.equal(applyDisclosureGroupAction('close-all-disclosures',items),true);
 assert.equal(applyDisclosureGroupAction('close-all-disclosures',items),true);
 assert.deepEqual(items.map(i=>i.open),[false,false]);
 const exclusive=[{open:true,hasAttribute:()=>true},{open:false,hasAttribute:()=>true}];
 for(const action of ['open-all-disclosures','toggle-all-disclosures'])assert.equal(applyDisclosureGroupAction(action,exclusive),false);
 assert.deepEqual(exclusive.map(i=>i.open),[true,false]);
 assert.equal(applyDisclosureGroupAction('close-all-disclosures',exclusive),true);
 assert.deepEqual(exclusive.map(i=>i.open),[false,false]);
 assert.equal(applyDisclosureGroupAction('close-all-disclosures',[]),false);
});

test('ordered click sequences are bounded, distinct-target, click-only and retain the legacy attributes for a single action',()=>{
 const {source,target,disclosure,page,form}=fixture();
 const a={schemaVersion:1,event:'click',action:'select-tab',targetId:target.id,itemIndex:1};
 const b={schemaVersion:1,event:'click',action:'open-all-disclosures',targetId:disclosure.id};
 const records=[a,b];assert.deepEqual(normalizePageInteractions(records,source,page.nodes),records);
 const attrs=pageInteractionAttributes({...source,interactions:records},page.nodes);
 assert.equal(attrs['data-page-action'],'sequence');assert.deepEqual(readClickSequence(attrs['data-page-action-sequence']),records);
 assert.equal(attrs['data-page-action-target'],undefined);
 assert.equal(pageInteractionAttributes({...source,interactions:[a]},page.nodes)['data-page-action'],'select-tab');
 for(const bad of [[a,a],[a,{...b,event:'focus'}],[{...a,action:'scroll-to',itemIndex:undefined},b],[a,{...b,script:'alert(1)'}],Array(6).fill(a)]){
  assert.throws(()=>normalizePageInteractions(bad,source,page.nodes));assert.equal(readClickSequence(JSON.stringify(bad)),null);
 }
 assert.throws(()=>normalizePageInteractions(records,form,page.nodes));
 assert.deepEqual(normalizePageInteractions([a,{schemaVersion:1,event:'click',action:'scroll-to',targetId:disclosure.id}],source,page.nodes),[a,{schemaVersion:1,event:'click',action:'scroll-to',targetId:disclosure.id}]);
 assert.equal(readClickSequence('invalid'),null);
});

test('sequence inspector edits ordered click steps only on explicit application',()=>{
 const {source,target,disclosure,page}=fixture();
 source.interactions=[{schemaVersion:1,event:'click',action:'select-tab',targetId:target.id,itemIndex:1},{schemaVersion:1,event:'click',action:'open-all-disclosures',targetId:disclosure.id}];
 const previous=globalThis.document;globalThis.document={createElement:tag=>new ElementStub(tag)};
 try{
  const saved=[],panel=renderPageInteractionControls(source,page,records=>saved.push(records));
  const descendants=element=>[element,...element.children.flatMap(descendants)];
  const button=action=>descendants(panel).find(el=>el.dataset.sequenceAction===action&&!el.disabled);
  assert.equal(descendants(panel).filter(el=>el.dataset.sequenceStep!==undefined).length,2);
  const pending=()=>descendants(panel).find(el=>el.dataset.sequencePending==='1').textContent;
  assert.equal(pending(),'');
  button('down').onclick();assert.equal(saved.length,0);assert.match(pending(),/még nincs alkalmazva/);
  button('save').onclick();assert.equal(saved[0][0].targetId,disclosure.id);assert.equal(pending(),'');
  button('remove').onclick();assert.equal(saved.length,1);
  button('save').onclick();assert.equal(saved[1].length,1);
  button('add').onclick();assert.equal(descendants(panel).filter(el=>el.dataset.sequenceStep!==undefined).length,2);
  button('cancel').onclick();assert.equal(descendants(panel).filter(el=>el.dataset.sequenceStep!==undefined).length,1);assert.equal(pending(),'');
  const locked=renderPageInteractionControls(source,page,()=>assert.fail('locked save'),true);
  assert.ok(descendants(locked).filter(el=>el.dataset.sequenceAction).every(el=>el.disabled));
 }finally{globalThis.document=previous}
});

test('form sequences only allow approved submit result actions and remain ordered',()=>{
 const {form,source,page,target,disclosure}=fixture();
 const records=[{schemaVersion:1,event:'submit',action:'select-tab',targetId:target.id,itemIndex:1},{schemaVersion:1,event:'submit',action:'open-disclosure',targetId:disclosure.id,itemIndex:0}];
 assert.deepEqual(normalizePageInteractions(records,form,page.nodes),records);
 const attrs=pageInteractionAttributes({...form,interactions:records},page.nodes);
 assert.equal(attrs['data-page-action-event'],'submit');assert.deepEqual(readClickSequence(attrs['data-page-action-sequence'],'submit'),records);
 assert.equal(readClickSequence(attrs['data-page-action-sequence']),null);
 for(const action of ['close-disclosure','toggle-disclosure','open-all-disclosures','tab-next']){
  const forged=[records[0],{...records[1],action}];assert.throws(()=>normalizePageInteractions(forged,form,page.nodes));assert.equal(readClickSequence(JSON.stringify(forged),'submit'),null);
 }
 assert.throws(()=>normalizePageInteractions(records,source,page.nodes));
 assert.throws(()=>normalizePageInteractions(records,{...form,props:{}},page.nodes));
 assert.throws(()=>normalizePageInteractions([records[0],{...records[1],event:'click'}],form,page.nodes));
 const previous=globalThis.document;globalThis.document={createElement:tag=>new ElementStub(tag)};
 try{
  const saved=[],panel=renderPageInteractionControls({...form,interactions:records},page,v=>saved.push(v));
  const descendants=element=>[element,...element.children.flatMap(descendants)];
  assert.equal(descendants(panel).filter(el=>el.dataset.sequenceStep!==undefined).length,2);
  descendants(panel).find(el=>el.dataset.sequenceAction==='save').onclick();assert.deepEqual(saved,[records]);
  for(const field of descendants(panel).filter(el=>el.dataset.pageInteractionField?.startsWith('Művelet '))){
   const values=field.children[1].children.map(el=>el.value);assert.ok(values.includes('open-disclosure'));assert.ok(!values.includes('toggle-disclosure'));
  }
 }finally{globalThis.document=previous}
});

test('step waiting and conditions are typed, bounded and compatible with a single advanced action',()=>{
 const {source,target,disclosure,page,form}=fixture();
 const a={schemaVersion:1,event:'click',action:'select-tab',targetId:target.id,itemIndex:1,waitMs:500,condition:'if-not-selected'};
 const b={schemaVersion:1,event:'click',action:'open-disclosure',targetId:disclosure.id,itemIndex:0,waitMs:2000,condition:'if-closed'};
 for(const records of [[a],[a,b]]){
  assert.deepEqual(normalizePageInteractions(records,source,page.nodes),records);
  const attrs=pageInteractionAttributes({...source,interactions:records},page.nodes);
  assert.equal(attrs['data-page-action'],'sequence');assert.deepEqual(readClickSequence(attrs['data-page-action-sequence']),records);
 }
 const submit=[a,b].map(record=>({...record,event:'submit'}));
 assert.deepEqual(normalizePageInteractions(submit,form,page.nodes),submit);
 assert.deepEqual(readClickSequence(JSON.stringify(submit),'submit'),submit);
 for(const patch of [{waitMs:0},{waitMs:750},{waitMs:'500'},{condition:'if-open'},{event:'focus'},{delayMs:3000}]){
  const bad={...a,...patch};assert.throws(()=>normalizePageInteractions([bad],source,page.nodes));assert.equal(readClickSequence(JSON.stringify([bad])),null);
 }
 const extra={...target,id:'third'};page.nodes.third=extra;
 const tooLong=[{...a,waitMs:5000},{...b,waitMs:5000},{...a,targetId:'third',waitMs:250}];
 assert.throws(()=>normalizePageInteractions(tooLong,source,page.nodes),/10 másodperc/);assert.equal(readClickSequence(JSON.stringify(tooLong)),null);
});
test('sequence runner preserves step order, rejects stale callbacks and stops on failure',()=>{
 const callbacks=[],canceled=[],executed=[];let valid=true;
 const runner=createPageSequenceRunner({schedule:(fn,delay)=>{callbacks.push({fn,delay});return callbacks.length},cancel:id=>canceled.push(id),valid:()=>valid,execute:(_,record)=>{executed.push(record.id);return record.id!=='fail'}});
 const records=[{id:'one'},{id:'two',waitMs:500},{id:'three'}];
 assert.equal(runner.start({},records),true);assert.deepEqual(executed,['one']);assert.equal(callbacks[0].delay,500);
 callbacks[0].fn();assert.deepEqual(executed,['one','two','three']);
 runner.start({},[{id:'old',waitMs:500}]);runner.start({},[{id:'new',waitMs:1000}]);
 assert.ok(canceled.includes(2));callbacks[1].fn();assert.deepEqual(executed,['one','two','three']);
 callbacks[2].fn();assert.equal(executed.at(-1),'new');
 runner.start({},[{id:'stale',waitMs:250}]);valid=false;callbacks[3].fn();assert.equal(executed.at(-1),'new');valid=true;
 runner.start({},[{id:'fail'},{id:'unreachable'}]);assert.equal(executed.at(-1),'fail');
 runner.start({},[{id:'stopped',waitMs:500}]);runner.stop();callbacks[4].fn();assert.equal(executed.at(-1),'fail');
});
test('sequence editor exposes step delay and condition and preserves them when changing the item',()=>{
 const {source,target,disclosure,page}=fixture();
 source.interactions=[{schemaVersion:1,event:'click',action:'select-tab',targetId:target.id,itemIndex:0,waitMs:500,condition:'if-not-selected'}];
 const previous=globalThis.document;globalThis.document={createElement:tag=>new ElementStub(tag)};
 try{
  const saved=[],panel=renderPageInteractionControls(source,page,v=>saved.push(v));
  const descendants=element=>[element,...element.children.flatMap(descendants)];
  const field=label=>descendants(panel).find(el=>el.dataset.pageInteractionField===label).children[1];
  assert.deepEqual(field('Várakozás 1').children.map(el=>el.value),['',...PAGE_STEP_WAIT_MS.map(String)]);
  field('Várakozás 1').value='1000';field('Várakozás 1').onchange();
  field('Rész 1').value='1';field('Rész 1').onchange();
  descendants(panel).find(el=>el.dataset.sequenceAction==='save').onclick();
  assert.deepEqual(saved[0],[{...source.interactions[0],itemIndex:1,waitMs:1000}]);
 }finally{globalThis.document=previous}
});

test('visibility actions target independent authored content and never overwrite saved responsive visibility',()=>{
 const {source,target,disclosure,page,form}=fixture();
 const a={schemaVersion:1,event:'click',action:'hide-element',targetId:target.id};
 assert.deepEqual(normalizePageInteractions([a],source,page.nodes),[a]);
 assert.throws(()=>normalizePageInteractions([{...a,event:'submit'}],form,page.nodes));
 assert.doesNotThrow(()=>normalizePageInteractions([{...a,event:'submit',action:'show-element'}],form,page.nodes));
 assert.equal(canTargetPageVisibility('hide-element',target,{...source,parentId:target.id},page.nodes),false);
 assert.equal(canTargetPageVisibility('hide-element',form,source,page.nodes),false);
 assert.equal(canTargetPageVisibility('hide-element',{...target,metadata:{}},source,page.nodes),false);
 let display='flex',priority='important',responsiveHidden=false;const overrides=new WeakMap(),active={},document={activeElement:active};
 const trigger={focus:()=>{document.activeElement=trigger}};
 const host={dataset:{contentType:'section'},hidden:false,ownerDocument:document,contains:el=>el===active,
  closest:()=>host.hidden||responsiveHidden?host:null,getClientRects:()=>host.hidden||responsiveHidden?[]:[{}],
  style:{getPropertyValue:()=>display,getPropertyPriority:()=>priority,setProperty:(_,value,p)=>{display=value;priority=p},removeProperty:()=>{display='';priority=''}}};
 assert.equal(applyPageVisibility('hide-element',host,trigger,overrides),true);
 assert.equal(document.activeElement,trigger);assert.equal(host.hidden,true);assert.equal(display,'none');
 assert.equal(applyPageVisibility('hide-element',host,trigger,overrides),true);
 assert.equal(applyPageVisibility('show-element',host,trigger,overrides),true);
 assert.equal(host.hidden,false);assert.equal(display,'flex');assert.equal(priority,'important');
 responsiveHidden=true;
 assert.equal(applyPageVisibility('show-element',host,trigger,overrides),false);assert.equal(host.hidden,false);assert.equal(display,'flex');
 responsiveHidden=false;assert.equal(applyPageVisibility('toggle-element',host,trigger,overrides),true);assert.equal(host.hidden,true);
 assert.equal(applyPageVisibility('toggle-element',host,trigger,overrides),true);assert.equal(host.hidden,false);
});
test('interaction recipes populate valid drafts without committing until apply',()=>{
 const {source,target,disclosure,page}=fixture();
 source.interactions=[{schemaVersion:1,event:'click',action:'select-tab',targetId:target.id,itemIndex:0},{schemaVersion:1,event:'click',action:'open-disclosure',targetId:disclosure.id,itemIndex:0}];
 const previous=globalThis.document;globalThis.document={createElement:tag=>new ElementStub(tag)};
 try{
  const saved=[],panel=renderPageInteractionControls(source,page,v=>saved.push(v));
  const descendants=element=>[element,...element.children.flatMap(descendants)];
  const recipe=descendants(panel).find(el=>el.dataset.sequenceRecipe==='select-tab:wait');
  assert.ok(recipe);recipe.onclick();assert.equal(saved.length,0);
  assert.equal(descendants(panel).filter(el=>el.dataset.sequenceStep!==undefined).length,1);
  descendants(panel).find(el=>el.dataset.sequenceAction==='save').onclick();
  assert.equal(saved[0][0].waitMs,500);assert.equal(saved[0][0].action,'select-tab');
  const conditional=descendants(panel).find(el=>el.dataset.sequenceRecipe==='open-disclosure:condition');
  conditional.onclick();descendants(panel).find(el=>el.dataset.sequenceAction==='save').onclick();
  assert.equal(saved[1][0].condition,'if-closed');
 }finally{globalThis.document=previous}
});
