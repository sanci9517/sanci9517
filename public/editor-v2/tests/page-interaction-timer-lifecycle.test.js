import assert from 'node:assert/strict';
import test from 'node:test';
import { initContentInteractions, emitAcceptedPublicFormSubmission } from '../core/authored-content.js?v=20261216-safe-svg-v1';

function timerFixture() {
  const callbacks = [];
  const panels = [0, 1].map(index => ({ id: `tabs-panel-${index}`, hidden: index !== 0, closest: selector => selector === '.creator-tabs' ? group : null }));
  const tabs = [0, 1].map(index => {
    const attributes = { 'aria-controls': panels[index].id, 'aria-selected': String(index === 0) };
    return {
      tabIndex: index === 0 ? 0 : -1,
      closest: selector => selector === '.creator-tabs' ? group : null,
      setAttribute: (name, value) => { attributes[name] = value; },
      getAttribute: name => attributes[name]
    };
  });
  const group = {
    closest: selector => selector === '[data-page-node-id]' ? target : null,
    querySelectorAll: selector => selector === '[role="tab"]' ? tabs : selector === '[role="tabpanel"]' ? panels : [],
    querySelector: selector => panels.find(panel => selector === `[id="${panel.id}"]`) ?? null
  };
  const target = {
    dataset: { pageNodeId: 'tabs_target', contentType: 'tabs' },
    querySelectorAll: selector => selector === '.creator-tabs [role="tab"]' ? tabs : [],
    querySelector: selector => selector === '.creator-tabs' ? group : null
  };
  const trigger = {
    isConnected: true,
    dataset: {
      pageAction: 'select-tab',
      pageActionEvent: 'timer',
      pageActionTarget: 'tabs_target',
      pageActionIndex: '1',
      pageActionDelayMs: '3000'
    }
  };
  let triggerHidden = false;
  let triggerVisibility = 'visible';
  trigger.getClientRects = () => triggerHidden ? [] : [{}];
  trigger.closest = selector => selector === '[hidden],[inert],[aria-hidden="true"]' && triggerHidden ? {} : null;
  const document = {
    hidden: false,
    addEventListener() {}
  };
  const view = {
    document,
    location: { href: 'https://example.test/p/home' },
    addEventListener() {},
    getComputedStyle() { return { display: 'block', visibility: triggerVisibility }; },
    clearTimeout() {},
    setTimeout(callback, delay) { callbacks.push({ callback, delay }); return callbacks.length; }
  };
  let triggerInRoot = true;
  const root = {
    dataset: {},
    isConnected: true,
    ownerDocument: Object.assign(document,{defaultView:view}),
    closest: () => null,
    contains: element => element === trigger ? triggerInRoot : element === target,
    addEventListener() {},
    querySelector: selector => selector === '[data-page-node-id="tabs_target"]' ? target : null,
    querySelectorAll: selector => {
      if (selector === '[data-page-node-id]') return [target];
      if (selector === '[data-page-action-event="load"]') return [];
      if (selector === '[data-page-action-event="timer"]') return [trigger];
      return [];
    }
  };
  return { root, trigger, tabs, panels, callbacks, detachTrigger: () => { triggerInRoot = false; trigger.isConnected = false; }, hideTrigger: () => { triggerHidden = true; }, obscureTrigger: () => { triggerVisibility = 'hidden'; } };
}

test('EDT-039 pending timer is revoked when its authored trigger is detached', () => {
  const fixture = timerFixture();
  initContentInteractions(fixture.root);
  assert.equal(fixture.callbacks.length, 1);
  assert.equal(fixture.callbacks[0].delay, 3000);
  assert.equal(fixture.tabs[0].getAttribute('aria-selected'), 'true');
  assert.equal(fixture.tabs[1].getAttribute('aria-selected'), 'false');

  fixture.detachTrigger();
  fixture.callbacks[0].callback();

  assert.equal(fixture.tabs[0].getAttribute('aria-selected'), 'true', 'a stale timer cannot act through a detached button');
  assert.equal(fixture.tabs[1].getAttribute('aria-selected'), 'false');
  assert.equal(fixture.panels[0].hidden, false);
  assert.equal(fixture.panels[1].hidden, true);
});

test('EDT-039 timer still applies while its authored trigger remains in the page', () => {
  const fixture = timerFixture();
  initContentInteractions(fixture.root);
  fixture.callbacks[0].callback();
  assert.equal(fixture.tabs[0].getAttribute('aria-selected'), 'false');
  assert.equal(fixture.tabs[1].getAttribute('aria-selected'), 'true');
  assert.equal(fixture.panels[0].hidden, true);
  assert.equal(fixture.panels[1].hidden, false);
});

test('EDT-039 pending timer is revoked when its authored action changes before expiry', () => {
  const fixture = timerFixture();
  initContentInteractions(fixture.root);
  fixture.trigger.dataset.pageActionIndex = '0';
  fixture.callbacks[0].callback();
  assert.equal(fixture.tabs[0].getAttribute('aria-selected'), 'true');
  assert.equal(fixture.tabs[1].getAttribute('aria-selected'), 'false');
  assert.equal(fixture.panels[0].hidden, false);
  assert.equal(fixture.panels[1].hidden, true);
});

test('EDT-039 pending timer is revoked when its authored trigger becomes hidden', () => {
  const fixture = timerFixture();
  initContentInteractions(fixture.root);
  fixture.hideTrigger();
  fixture.callbacks[0].callback();
  assert.equal(fixture.tabs[0].getAttribute('aria-selected'), 'true');
  assert.equal(fixture.tabs[1].getAttribute('aria-selected'), 'false');
  assert.equal(fixture.panels[0].hidden, false);
  assert.equal(fixture.panels[1].hidden, true);
});

test('EDT-039 pending timer is revoked when its authored trigger is visually hidden', () => {
  const fixture = timerFixture();
  initContentInteractions(fixture.root);
  fixture.obscureTrigger();
  fixture.callbacks[0].callback();
  assert.equal(fixture.tabs[0].getAttribute('aria-selected'), 'true');
  assert.equal(fixture.tabs[1].getAttribute('aria-selected'), 'false');
  assert.equal(fixture.panels[0].hidden, false);
  assert.equal(fixture.panels[1].hidden, true);
});

function formActionFixture(action,{foreign=false}={}){
  const listeners=new Map(),details=[{open:true,hasAttribute:key=>key==='name'},{open:false,hasAttribute:key=>key==='name'}];
  const secondDetails=[{open:false,hasAttribute:()=>false}],secondGroup={closest:()=>secondTarget,querySelectorAll:selector=>selector===':scope > details'?secondDetails:[]},secondTarget={dataset:{pageNodeId:'second',contentType:'accordion'},querySelector:selector=>selector==='.creator-accordion'?secondGroup:null};
  const scrolls=[];
  const target={dataset:{pageNodeId:'result',contentType:action==='select-carousel-slide'?'carousel':'accordion'},querySelector:selector=>selector==='.creator-accordion'?group:selector==='.creator-carousel[role="region"]'?track:null};
  const owner=foreign?{dataset:{pageNodeId:'other'}}:target;
  const group={closest:()=>owner,querySelectorAll:selector=>selector===':scope > details'?details:[]};
  const track={closest:()=>owner,dataset:{},offsetWidth:100,scrollLeft:0,getBoundingClientRect:()=>({left:0,right:100,width:100}),querySelectorAll:selector=>selector===':scope > figure'?[{getBoundingClientRect:()=>({left:0,right:100})},{getBoundingClientRect:()=>({left:100,right:200})}]:[],scrollTo:value=>scrolls.push(value)};
  const source={dataset:{pageNodeId:'source',contentType:'form',pageActionEvent:'submit',pageAction:action,pageActionTarget:'result',pageActionIndex:'1'}};
  const form={matches:selector=>selector==='.creator-public-form form[data-public-form-runtime="1"]',closest:selector=>selector==='.creator-public-form form[data-public-form-runtime="1"]'?form:selector==='[data-page-node-id][data-page-action]'?source:null,dispatchEvent:event=>listeners.get(event.type)?.({target:form})};
  const root={dataset:{},ownerDocument:{},closest:()=>null,contains:value=>[form,source,target,secondTarget].includes(value),querySelectorAll:()=>[],querySelector:selector=>selector==='[data-page-node-id="result"]'?target:selector==='[data-page-node-id="second"]'?secondTarget:null,addEventListener:(type,fn)=>listeners.set(type,fn)};
  initContentInteractions(root);
  return {form,source,details,secondDetails,scrolls,synthetic:()=>form.dispatchEvent({type:'creator:form-submission-succeeded'})};
}

test('EDT-039 accepted Form result reveals a direct authored disclosure once; forged success and unsafe action are inert',()=>{
  const f=formActionFixture('open-disclosure');f.synthetic();assert.deepEqual(f.details.map(x=>x.open),[true,false]);
  assert.equal(emitAcceptedPublicFormSubmission(f.form),true);assert.deepEqual(f.details.map(x=>x.open),[false,true]);
  f.details[1].open=false;f.synthetic();assert.equal(f.details[1].open,false,'accepted event token consumed');
  f.source.dataset.pageAction='toggle-disclosure';emitAcceptedPublicFormSubmission(f.form);assert.equal(f.details[1].open,false,'stale mutated markup cannot toggle a result');
  const other=formActionFixture('open-disclosure',{foreign:true});emitAcceptedPublicFormSubmission(other.form);assert.deepEqual(other.details.map(x=>x.open),[true,false],'nested foreign disclosure never selected');
});

test('EDT-039 accepted Form result selects a direct authored carousel slide without nested/forged target',()=>{
  const f=formActionFixture('select-carousel-slide');f.synthetic();assert.deepEqual(f.scrolls,[]);
  emitAcceptedPublicFormSubmission(f.form);assert.deepEqual(f.scrolls,[{left:100,behavior:'smooth'}]);
  f.synthetic();assert.equal(f.scrolls.length,1);
  const foreign=formActionFixture('select-carousel-slide',{foreign:true});emitAcceptedPublicFormSubmission(foreign.form);assert.deepEqual(foreign.scrolls,[]);
});

test('accepted form sequences run ordered safe results once and reject forged payloads before any step',()=>{
 const f=formActionFixture('sequence');
 delete f.source.dataset.pageActionTarget;delete f.source.dataset.pageActionIndex;
 const records=[{schemaVersion:1,event:'submit',action:'open-disclosure',targetId:'result',itemIndex:1},{schemaVersion:1,event:'submit',action:'open-disclosure',targetId:'second',itemIndex:0}];
 f.source.dataset.pageActionSequence=JSON.stringify(records);
 f.synthetic();assert.deepEqual(f.details.map(x=>x.open),[true,false]);assert.equal(f.secondDetails[0].open,false);
 assert.equal(emitAcceptedPublicFormSubmission(f.form),true);
 assert.deepEqual(f.details.map(x=>x.open),[false,true]);assert.equal(f.secondDetails[0].open,true);
 f.details[1].open=false;f.secondDetails[0].open=false;f.synthetic();
 assert.equal(f.details[1].open,false);assert.equal(f.secondDetails[0].open,false);
 for(const bad of [{...records[1],action:'toggle-disclosure'},{...records[1],targetId:'missing'},{...records[1],event:'click'}]){
  f.source.dataset.pageActionSequence=JSON.stringify([records[0],bad]);emitAcceptedPublicFormSubmission(f.form);
  assert.equal(f.details[1].open,false);assert.equal(f.secondDetails[0].open,false);
 }
});
