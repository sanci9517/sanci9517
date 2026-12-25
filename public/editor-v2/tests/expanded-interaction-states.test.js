import test from 'node:test';
import assert from 'node:assert/strict';
import {createDocument} from '../core/schema.js?v=20261203-editor-pro-authoring-v1';
import {createEditorState,activePage} from '../core/state.js?v=20261205-studio-tools-v1';
import {execute} from '../core/commands.js?v=20261205-studio-tools-v1';
import {STATE_IDS,listNodeStates,normalizeStatePatch,buildStateStyles,hasStateStyles,validateStateStyles} from '../core/state-styles.js?v=20261205-studio-tools-v1';
import {contentTag,contentAttributes,getPublicationContentGuidance,validateElementContent,normalizeElementContent} from '../core/authored-content.js';
import {assertValidEditorDocument} from '../core/validation.js?v=20261205-studio-tools-v1';
import {createNodeClipboard} from '../core/node-clipboard.js?v=20261203-editor-save-workspace-v1';
import {captureEditorBlock} from '../core/editor-blocks.js?v=20261205-studio-tools-v1';
import {validateLibrarySnapshot} from '../core/component-instances.js?v=20261205-studio-tools-v1';

const baseline=['hover','focus-visible'];
const authored=(type,props={})=>({type,props,metadata:{contentVersion:1}});
const make=()=>{const doc=createDocument();doc.siteId='state-test-site';return createEditorState(doc)};
function add(state,type,props={},extra={}){execute(state,{type:'element.add',payload:{type,authored:true,parentId:activePage(state).rootId,props,...extra}});return state.selection.primaryId}
function style(state,nodeId,mode,device,patch){execute(state,{type:'states.set',payload:{nodeId,state:mode,device,patch}})}

test('new state choices follow native element semantics, not an arbitrary focusable wrapper',()=>{
  assert.deepEqual(STATE_IDS,['expanded','collapsed','hover','active','focus-visible','loading','submitting','success','error','selected','disabled','checked','unknown','live','not_listed','fresh','stale','unavailable','media-error','ready','empty']);
  for(const type of ['root','text','heading','form','tabs','carousel','card','section','checkbox','radio','input','modal','dropdown'])assert.deepEqual(listNodeStates({type}),baseline,type);
  assert.deepEqual(listNodeStates({type:'image'}),[...baseline,'media-error']);
  assert.deepEqual(listNodeStates(authored('button')), [...baseline,'active','disabled']);
  assert.deepEqual(listNodeStates(authored('link',{href:''})),baseline);
  assert.deepEqual(listNodeStates(authored('link',{href:'https://example.test/'})),[...baseline,'active']);
  assert.deepEqual(listNodeStates(authored('link',{href:'javascript:alert(1)'})),baseline);
  assert.deepEqual(listNodeStates({type:'button',props:{url:'#target'}}),[...baseline,'active']);
  assert.deepEqual(listNodeStates({type:'button'}),baseline);
  assert.deepEqual(listNodeStates({...authored('button'),accessibility:{decorative:true}}),baseline);
  for(const type of ['accordion','dropdown','modal'])assert.deepEqual(listNodeStates(authored(type)),[...baseline,'expanded','collapsed']);
  assert.deepEqual(listNodeStates({type:'accordion',props:{contentModel:{version:1}}}),[...baseline,'expanded','collapsed']);
  for(const [node,mode] of [[authored('text'),'active'],[authored('button'),'expanded'],[authored('form'),'checked'],[authored('link'),'disabled'],[authored('link'),'active']])assert.throws(()=>normalizeStatePatch(node,mode,'desktop',{color:'#123456'}),/Érvénytelen állapot/);
});

test('active and expanded use strictly typed responsive state styles, and malformed states never render',()=>{
  const state=make(),button=add(state,'button',{text:'Action'}),accordion=add(state,'accordion');
  style(state,button,'active','desktop',{backgroundColor:'#123456',scale:'0.95'});
  style(state,button,'active','tablet',{backgroundColor:'#654321'});
  style(state,accordion,'expanded','desktop',{backgroundColor:'#345678',borderRadius:'14px'});
  style(state,accordion,'expanded','tablet',{backgroundColor:'#654789'});
  const page=()=>activePage(state),btn=()=>page().nodes[button],acc=()=>page().nodes[accordion];
  const css=buildStateStyles(page(),'mobile');
  assert.match(css,/:where\(button:not\(:disabled\),a\[href\]\):active:where\(:not\(\[data-creator-touch-input\]\)\)/);
  assert.match(css,/:where\(\[data-creator-pointer-active="1"\]\):where\(:not\(\[data-editor-state\]\)\)/,'touch press state is transient and independent from Page Model state');
  assert.match(css,/:has\(> :where\(\.creator-accordion\) > :where\(details\)\[open\]/);
  assert.match(css,/\[data-editor-state="active"\]/);assert.match(css,/\[data-editor-state="expanded"\]/);
  assert.match(css,/background-color:#654321!important/);assert.match(css,/background-color:#654789!important/);
  assert.match(css,/@media \(prefers-reduced-motion: no-preference\).*scale:0.95!important/);
  style(state,accordion,'expanded','tablet',{backgroundColor:undefined});assert.match(buildStateStyles(page(),'mobile'),/background-color:#345678!important/);
  execute(state,{type:'history.undo'});assert.equal(acc().states.expanded.tablet.backgroundColor,'#654789');
  execute(state,{type:'history.redo'});assert.equal(acc().states.expanded.tablet.backgroundColor,undefined);
  for(const [node,mode] of [[btn(),'active'],[acc(),'expanded']]){
    const id=node.id;assert.equal(hasStateStyles(node,mode,'mobile'),true);
    for(const malformed of [{desktop:{color:'red;display:none'}},{desktop:['#fff']},{desktop:{width:'0px'}},{color:'#fff'},{custom:{color:'#fff'}},null]){
      const clone=structuredClone(node);clone.states[mode]=malformed;assert.throws(()=>validateStateStyles(clone));
      assert.equal(buildStateStyles({nodes:{[id]:clone}},'desktop'),'');
    }
  }
  const arbitrary={...btn(),type:'text'};assert.throws(()=>validateStateStyles(arbitrary));assert.equal(buildStateStyles({nodes:{[button]:arbitrary}},'desktop'),'');
  assert.doesNotThrow(()=>assertValidEditorDocument(state.document));
});

test('link edits can preserve dormant active data without ever styling an inert div',()=>{
  const state=make(),link=add(state,'link',{text:'Link',href:'/p/test'});style(state,link,'active','desktop',{color:'#aabbcc'});
  const get=()=>activePage(state).nodes[link];
  execute(state,{type:'element.update',payload:{nodeId:link,patch:{props:{...get().props,href:''}}}});
  assert.equal(get().states.active.desktop.color,'#aabbcc');assert.deepEqual(listNodeStates(get()),baseline);
  assert.equal(buildStateStyles(activePage(state),'desktop'),'');assert.equal(hasStateStyles(get(),'active'),false);
  execute(state,{type:'element.update',payload:{nodeId:link,patch:{props:{...get().props,href:'/p/test'}}}});
  assert.equal(hasStateStyles(get(),'active'),true);assert.match(buildStateStyles(activePage(state),'desktop'),/color:#aabbcc!important/);
});

test('subtree duplicate, clipboard and canonical component snapshots retain new state styles without copying runtime flags',()=>{
  const state=make(),section=add(state,'section'),button=add(state,'button',{text:'Copy me'},{parentId:section}),accordion=add(state,'accordion',{}, {parentId:section});
  style(state,button,'active','tablet',{backgroundColor:'#253648',scale:'0.95'});style(state,accordion,'expanded','desktop',{backgroundColor:'#345678'});
  const page=()=>activePage(state),original=()=>[page().nodes[button].states,page().nodes[accordion].states];
  const clip=createNodeClipboard(page(),[section],{siteId:state.document.siteId});
  const verify=copyId=>{const [btn,acc]=page().nodes[copyId].children.map(id=>page().nodes[id]);assert.notEqual(btn.id,button);assert.notEqual(acc.id,accordion);assert.deepEqual([btn.states,acc.states],original());assert.equal(btn.metadata.stateVersion,1);assert.equal(acc.metadata.stateVersion,1)};
  execute(state,{type:'element.duplicate',payload:{nodeId:section}});verify(state.selection.primaryId);
  execute(state,{type:'element.paste',payload:{clipboard:clip,parentId:page().rootId}});verify(state.selection.primaryId);
  const snapshot=captureEditorBlock(state.document,section);
  const canonical=validateLibrarySnapshot(snapshot,state.document.siteId);assert.deepEqual(canonical.clipboard.nodes[button].states,original()[0]);assert.deepEqual(canonical.clipboard.nodes[accordion].states,original()[1]);
  assert.doesNotThrow(()=>assertValidEditorDocument(state.document));
});

const formLifecycle=['loading','submitting','success','error'];
const boundFormProps={formId:'11111111-1111-4111-8111-111111111111',formBindingVersion:1};
test('bound Form-only lifecycle styles are typed, responsive, explicit in preview and fail closed for inactive bindings',()=>{
  const state=make(),form=add(state,'form',boundFormProps),second=add(state,'form',boundFormProps),text=add(state,'text');
  const page=()=>activePage(state),node=()=>page().nodes[form];
  assert.deepEqual(listNodeStates(node()),[...baseline,...formLifecycle,'checked']);
  for(const candidate of [authored('form'),authored('form',{...boundFormProps,formId:'-'.repeat(36)}),authored('form',{...boundFormProps,formBindingVersion:2}),{...authored('form',boundFormProps),accessibility:{decorative:true}},authored('text',boundFormProps)]){
    assert.deepEqual(listNodeStates(candidate),baseline);assert.throws(()=>normalizeStatePatch(candidate,'success','desktop',{color:'#123456'}));
  }
  for(const [index,mode] of formLifecycle.entries()){
    style(state,form,mode,'desktop',{backgroundColor:'#12345'+index,scale:'0.95'});
    style(state,form,mode,'tablet',{backgroundColor:'#34567'+index});
    assert.equal(hasStateStyles(node(),mode,'mobile'),true);
  }
  style(state,form,'hover','desktop',{backgroundColor:'#abcdef'});
  style(state,form,'focus-visible','desktop',{backgroundColor:'#abcdef'});
  const css=buildStateStyles(page(),'mobile');
  for(const [index,mode] of formLifecycle.entries()){
    assert.match(css,new RegExp(`\\[data-editor-state="${mode}"\\]`));
    assert.ok(css.includes(`.creator-state-enabled[data-node-id="${form}"]:not([data-editor-state]):has(> :where(.creator-public-form)[data-creator-form-state="${mode}"])`));
    assert.ok(css.includes('background-color:#34567'+index+'!important'));
    assert.ok(css.indexOf(`[data-editor-state="${mode}"]`)>css.indexOf('[data-editor-state="focus-visible"]'));
  }
  assert.ok(!css.includes(`[data-node-id="${second}"]`),'same form binding cannot leak to a second node');
  assert.ok(!css.includes(`[data-node-id="${text}"]`));
  assert.match(css,/@media \(prefers-reduced-motion: no-preference\).*scale:0.95!important/);
  assert.doesNotThrow(()=>assertValidEditorDocument(state.document));
  const snap=captureEditorBlock(state.document,form);const canonical=validateLibrarySnapshot(snap,state.document.siteId);
  assert.deepEqual(canonical.clipboard.nodes[form].states,node().states);
  assert.equal(Object.hasOwn(canonical.clipboard.nodes[form],'creatorFormState'),false);
  for(const mode of formLifecycle){
    const clone=structuredClone(node());clone.states={[mode]:{desktop:{backgroundColor:'red;display:none'}}};
    assert.throws(()=>validateStateStyles(clone));assert.equal(buildStateStyles({nodes:{[form]:clone}},'desktop'),'');
    const unrelated={...clone,type:'text'};assert.throws(()=>validateStateStyles(unrelated));assert.equal(buildStateStyles({nodes:{[form]:unrelated}},'desktop'),'');
  }
  execute(state,{type:'element.update',payload:{nodeId:form,patch:{props:{...node().props,formId:''}}}});
  assert.deepEqual(listNodeStates(node()),baseline);assert.equal(hasStateStyles(node(),'success'),false);assert.doesNotThrow(()=>validateStateStyles(node()));
  execute(state,{type:'history.undo'});assert.equal(hasStateStyles(node(),'success'),true);
});


test('native disabled buttons preserve destinations but strip all live actions, and selected states scope exactly to actual tab controls',()=>{
  const state=make(),button=add(state,'button',{text:'Coming soon',href:'/future',target:'_blank'}),tabs=add(state,'tabs',{items:[{title:'A',text:'One'},{title:'B',text:'Two'}]}),text=add(state,'text');
  const page=()=>activePage(state),btn=()=>page().nodes[button];
  assert.deepEqual(listNodeStates(page().nodes[tabs]),[...baseline,'selected']);
  style(state,button,'disabled','desktop',{backgroundColor:'#123456',scale:'0.95'});style(state,button,'disabled','tablet',{backgroundColor:'#654321'});
  style(state,tabs,'selected','desktop',{backgroundColor:'#234567'});style(state,tabs,'selected','mobile',{backgroundColor:'#345678'});
  assert.throws(()=>style(state,text,'selected','desktop',{color:'#123456'}));assert.throws(()=>style(state,tabs,'disabled','desktop',{color:'#123456'}));
  assert.throws(()=>style(state,button,'disabled','desktop',{width:'0px'}));
  assert.equal(contentTag(btn()),'a');assert.equal(contentAttributes(btn(),{pageNodes:page().nodes}).href,'/future');
  execute(state,{type:'content.properties.set',payload:{nodeId:button,patch:{disabled:true}}});
  assert.equal(contentTag(btn()),'button');assert.equal(contentAttributes(btn(),{pageNodes:page().nodes}).disabled,'');assert.equal(contentAttributes(btn(),{pageNodes:page().nodes}).href,undefined);assert.equal(contentAttributes(btn()).target,undefined);assert.equal(btn().props.href,'/future');
  assert.equal(getPublicationContentGuidance(btn(),{pageNodes:page().nodes}),null);
  const placeholder={...btn(),props:{text:'Future',disabled:true}};assert.equal(getPublicationContentGuidance(placeholder),null);
  assert.equal(getPublicationContentGuidance({...placeholder,props:{...placeholder.props,disabled:false}})?.fieldKey,'href');
  assert.throws(()=>validateElementContent({...btn(),props:{...btn().props,disabled:'true'}}));
  const css=buildStateStyles(page(),'mobile');assert.match(css,/button:disabled,\[data-preview-native-disabled="1"\]/);assert.match(css,/background-color:#654321!important/);assert.match(css,/background-color:#345678!important/);
  assert.ok(css.includes(`data-node-id="${tabs}"]:not([data-editor-state]) > :where(.creator-tabs) > [role=tablist] > [role=tab][aria-selected="true"]`));
  assert.ok(!css.includes(`data-node-id="${text}"]`));assert.doesNotThrow(()=>assertValidEditorDocument(state.document));
  execute(state,{type:'history.undo'});assert.equal(contentTag(btn()),'a');execute(state,{type:'history.redo'});assert.equal(contentTag(btn()),'button');
  execute(state,{type:'content.properties.set',payload:{nodeId:button,patch:{disabled:false}}});assert.equal(contentTag(btn()),'a');assert.equal(contentAttributes(btn()).href,'/future');
  const legacy={type:'button',props:{text:'Legacy',url:'/legacy',newWindow:true}};
  const promoted={...legacy,metadata:{contentVersion:1},props:normalizeElementContent(legacy,{disabled:true})};
  assert.equal(promoted.props.href,'/legacy');assert.equal(promoted.props.target,'_blank');assert.equal(contentAttributes(promoted).href,undefined);
  const reenabled={...promoted,props:normalizeElementContent(promoted,{disabled:false})};assert.equal(contentAttributes(reenabled).href,'/legacy');assert.equal(contentAttributes(reenabled).rel,'noopener noreferrer');
});


test('provider-derived appearances are available only for typed valid Twitch bindings and follow their exact own observation state',()=>{
 const state=make(),stream=add(state,'live',{channelLogin:'fixture'}),viewer=add(state,'streamcount',{channelLogin:'fixture'}),followers=add(state,'followers',{channelLogin:'fixture'}),unbound=add(state,'subs'),text=add(state,'text');
 const page=()=>activePage(state),streamStates=['unknown','loading','stale','unavailable','live','not_listed'],aggregateStates=['unknown','loading','stale','unavailable','fresh'];
 for(const id of [stream,viewer])assert.deepEqual(listNodeStates(page().nodes[id]),[...baseline,...streamStates]);
 assert.deepEqual(listNodeStates(page().nodes[followers]),[...baseline,...aggregateStates]);assert.deepEqual(listNodeStates(page().nodes[unbound]),baseline);assert.deepEqual(listNodeStates(page().nodes[text]),baseline);
 for(const [index,mode] of streamStates.entries())style(state,stream,mode,'desktop',{backgroundColor:'#12345'+index,scale:'0.95'});
 style(state,stream,'live','tablet',{backgroundColor:'#654321'});style(state,followers,'fresh','desktop',{backgroundColor:'#345678'});
 for(const [id,mode] of [[stream,'fresh'],[followers,'live'],[followers,'not_listed'],[unbound,'unavailable'],[text,'loading']])assert.throws(()=>style(state,id,mode,'desktop',{backgroundColor:'#123456'}));
 assert.throws(()=>style(state,stream,'live','desktop',{backgroundColor:'red;display:none'}));
 const css=buildStateStyles(page(),'mobile');assert.ok(css.includes(`data-node-id="${stream}"]:not([data-editor-state]) > .creator-live-widget[data-creator-live-type="live"][data-creator-live-node="${stream}"][data-creator-live-state="live"]`));
 assert.ok(css.includes(`data-node-id="${stream}"][data-editor-state="live"] > :where(.creator-content-host) > .creator-live-widget[data-creator-live-type="live"][data-creator-live-node="${stream}"]`));
 assert.match(css,/background-color:#654321!important/);assert.match(css,/@media \(prefers-reduced-motion: no-preference\)/);assert.ok(!css.includes(`data-node-id="${viewer}"`));
 assert.doesNotThrow(()=>assertValidEditorDocument(state.document));
 const malformed=structuredClone(page().nodes[stream]);malformed.states.live.desktop.color='red;display:none';assert.throws(()=>validateStateStyles(malformed));
 const rebound=structuredClone(page().nodes[stream]);rebound.props.channelLogin='';assert.doesNotThrow(()=>validateStateStyles(rebound));assert.equal(buildStateStyles({nodes:{[stream]:rebound}},'desktop'),'');assert.equal(hasStateStyles(rebound,'live'),false);
 const restored=structuredClone(rebound);restored.props.channelLogin='other';assert.equal(hasStateStyles(restored,'live'),true);
 const snapshot=captureEditorBlock(state.document,stream);assert.deepEqual(validateLibrarySnapshot(snapshot,state.document.siteId).clipboard.nodes[stream].states,page().nodes[stream].states);
});

test('native authored media error is typed, responsive and scoped; no fake failure for unrelated widgets',()=>{
 const state=make(),image=add(state,'image',{src:'https://example.test/image.png',alt:'Picture'}),video=add(state,'video',{src:'https://example.test/movie.mp4'}),audio=add(state,'audio',{src:'https://example.test/sound.mp3'}),gallery=add(state,'gallery'),page=()=>activePage(state);
 for(const id of [image,video,audio]){
  assert.deepEqual(listNodeStates(page().nodes[id]),[...baseline,'media-error']);
  style(state,id,'media-error','desktop',{backgroundColor:'#123456',scale:'0.95'});style(state,id,'media-error','tablet',{backgroundColor:'#654321'});
  assert.equal(hasStateStyles(page().nodes[id],'media-error','mobile'),true);
  const invalid=structuredClone(page().nodes[id]);invalid.states['media-error'].desktop.width='0px';assert.throws(()=>validateStateStyles(invalid));
  const flat=structuredClone(page().nodes[id]);flat.states['media-error']={color:'#123456'};assert.throws(()=>validateStateStyles(flat));
 }
 assert.throws(()=>normalizeStatePatch({type:'gallery'},'media-error','desktop',{backgroundColor:'#123456'}));
 const css=buildStateStyles(page(),'mobile');assert.ok(css.includes(`data-node-id="${image}"]:not([data-editor-state])[data-creator-media-state="error"]`));assert.ok(css.includes(`data-node-id="${image}"][data-editor-state="media-error"]`));assert.match(css,/background-color:#654321!important/);assert.match(css,/@media \(prefers-reduced-motion: no-preference\).*scale:0.95!important/);assert.ok(!css.includes(`data-node-id="${gallery}"`));
 assert.doesNotThrow(()=>assertValidEditorDocument(state.document));
 const snap=captureEditorBlock(state.document,image);assert.deepEqual(validateLibrarySnapshot(snap,state.document.siteId).clipboard.nodes[image].states,page().nodes[image].states);
 const decorative={...page().nodes[image],accessibility:{decorative:true}};assert.equal(hasStateStyles(decorative,'media-error'),false);assert.equal(buildStateStyles({nodes:{[image]:decorative}},'desktop'),'');
 execute(state,{type:'history.undo'});assert.equal(page().nodes[audio].states['media-error'].tablet.backgroundColor,undefined);execute(state,{type:'history.redo'});assert.equal(page().nodes[audio].states['media-error'].tablet.backgroundColor,'#654321');
});


test('native checked form labels have typed responsive styles scoped to bound forms only',()=>{
 const state=make(),form=add(state,'form',boundFormProps),second=add(state,'form',boundFormProps),text=add(state,'text'),page=()=>activePage(state),node=()=>page().nodes[form];
 style(state,form,'checked','desktop',{backgroundColor:'#123456',scale:'0.95'});style(state,form,'checked','tablet',{backgroundColor:'#654321'});
 assert.equal(hasStateStyles(node(),'checked','mobile'),true);assert.throws(()=>style(state,text,'checked','desktop',{backgroundColor:'#123456'}));assert.throws(()=>normalizeStatePatch(authored('form'),'checked','desktop',{backgroundColor:'#123456'}));
 const css=buildStateStyles(page(),'mobile');for(const selector of ['creator-form-checkbox','creator-form-radio-option','creator-form-checkbox-option','creator-form-consent'])assert.ok(css.includes(`label.${selector}:has(> input:is([type="checkbox"],[type="radio"]):checked)`));
 assert.ok(css.includes(`data-node-id="${form}"]:not([data-editor-state]) > :where(.creator-public-form) > :where(form.creator-form)`));assert.ok(css.includes(`data-node-id="${form}"][data-editor-state="checked"] > :where(.creator-content-host) > :where(.creator-form-preview) > :where(.creator-form-appearance-preview)`));assert.ok(!css.includes(`data-node-id="${second}"`));assert.match(css,/background-color:#654321!important/);assert.match(css,/@media \(prefers-reduced-motion: no-preference\).*scale:0.95!important/);
 for(const malformed of [{desktop:{width:'0px'}},{color:'#fff'},{desktop:{color:'red;display:none'}}]){const n=structuredClone(node());n.states.checked=malformed;assert.throws(()=>validateStateStyles(n));assert.equal(buildStateStyles({nodes:{[form]:n}},'desktop'),'');}
 assert.doesNotThrow(()=>assertValidEditorDocument(state.document));const snap=captureEditorBlock(state.document,form);assert.deepEqual(validateLibrarySnapshot(snap,state.document.siteId).clipboard.nodes[form].states,node().states);
 execute(state,{type:'history.undo'});assert.equal(node().states.checked.tablet.backgroundColor,undefined);execute(state,{type:'history.redo'});assert.equal(node().states.checked.tablet.backgroundColor,'#654321');
 execute(state,{type:'element.update',payload:{nodeId:form,patch:{props:{...node().props,formId:''}}}});assert.equal(hasStateStyles(node(),'checked'),false);assert.equal(buildStateStyles({nodes:{[form]:node()}},'desktop'),'');assert.doesNotThrow(()=>validateStateStyles(node()));
});

test('YouTube state appearances are native widget-specific, mode-safe and responsive',()=>{
 const state=make(),feed=add(state,'youtubefeed'),counter=add(state,'youtubefeed',{displayMode:'subscribers'});
 const page=()=>activePage(state);
 assert.deepEqual(listNodeStates(page().nodes[feed]),[...baseline,'loading','ready','empty','unavailable']);
 assert.deepEqual(listNodeStates(page().nodes[counter]),[...baseline,'loading','fresh','stale','unavailable']);
 assert.deepEqual(listNodeStates({type:'youtubefeed',props:{displayMode:'videos'}}),baseline);
 assert.throws(()=>normalizeStatePatch(page().nodes[feed],'fresh','desktop',{backgroundColor:'#225588'}));
 style(state,feed,'empty','desktop',{backgroundColor:'#225588'});style(state,feed,'ready','mobile',{backgroundColor:'#885522'});
 style(state,counter,'stale','desktop',{backgroundColor:'#558822'});style(state,counter,'loading','tablet',{backgroundColor:'#996633'});
 const css=buildStateStyles(page(),'mobile');assert.ok(css.includes(`.creator-youtube-feed[data-creator-youtube-feed][data-youtube-feed-node="${feed}"][data-youtube-state="empty"]`));assert.ok(css.includes(`.creator-youtube-counter[data-creator-youtube-counter][data-youtube-counter-node="${counter}"][data-youtube-counter-state="stale"]`));assert.match(css,/background-color:#225588!important/);assert.match(css,/background-color:#996633!important/);
 assert.equal(hasStateStyles(page().nodes[feed],'empty','mobile'),true);assert.equal(hasStateStyles(page().nodes[counter],'empty','desktop'),false);
 const switched=structuredClone(page().nodes[feed]);switched.props.displayMode='subscribers';
 assert.doesNotThrow(()=>validateStateStyles(switched));assert.equal(hasStateStyles(switched,'empty','desktop'),false);assert.equal(buildStateStyles({nodes:{[feed]:switched}},'desktop'),'');
 const invalid=structuredClone(page().nodes[feed]);invalid.states.empty.desktop.backgroundColor='red;display:none';assert.throws(()=>validateStateStyles(invalid));
 const foreign={...page().nodes[feed],type:'text'};assert.throws(()=>validateStateStyles(foreign));assert.equal(buildStateStyles({nodes:{[feed]:foreign}},'desktop'),'');
 execute(state,{type:'history.undo'});assert.equal(hasStateStyles(page().nodes[counter],'loading','tablet'),false);execute(state,{type:'history.redo'});assert.equal(hasStateStyles(page().nodes[counter],'loading','tablet'),true);
});

test('collapsed disclosure is available only on native mounted groups and has explicit responsive appearance',()=>{
 const state=make(),accordion=add(state,'accordion'),dropdown=add(state,'dropdown'),modal=add(state,'modal');
 for(const id of [accordion,dropdown,modal])style(state,id,'collapsed','desktop',{backgroundColor:'#225588',scale:'0.95'});
 style(state,accordion,'collapsed','tablet',{backgroundColor:'#884422'});
 const page=()=>activePage(state),css=buildStateStyles(page(),'mobile');
 assert.ok(css.includes(':has(> :where(.creator-accordion) > :where(details):not([open])'));
 assert.ok(css.includes(':where(:not(:has(> :where(.creator-accordion) > :where(details)[open]'));
 assert.ok(css.includes('> :where(.creator-modal) > :where(dialog.creator-modal-dialog):not([open])'));
 assert.ok(css.includes(`[data-node-id="${accordion}"][data-editor-state="collapsed"]:where(:has(`));
 assert.match(css,/background-color:#884422!important/);assert.match(css,/@media \(prefers-reduced-motion: no-preference\).*scale:0.95!important/);
 assert.equal(hasStateStyles(page().nodes[accordion],'collapsed','mobile'),true);
 assert.throws(()=>normalizeStatePatch(authored('text'),'collapsed','desktop',{backgroundColor:'#225588'}));
 const invalid=structuredClone(page().nodes[accordion]);invalid.states.collapsed.desktop.backgroundColor='red;display:none';assert.throws(()=>validateStateStyles(invalid));
 const legacy={...page().nodes[accordion],metadata:{stateVersion:1},props:{contentModel:{version:1}}};
 assert.match(buildStateStyles({nodes:{[accordion]:legacy}},'desktop'),/visual-structured-accordion/);
 const decorative={...page().nodes[accordion],accessibility:{decorative:true}};assert.equal(buildStateStyles({nodes:{[accordion]:decorative}},'desktop'),'');
 execute(state,{type:'history.undo'});assert.equal(page().nodes[accordion].states.collapsed.tablet.backgroundColor,undefined);execute(state,{type:'history.redo'});assert.equal(page().nodes[accordion].states.collapsed.tablet.backgroundColor,'#884422');
});


test('gallery and carousel media failure styles target native items only and preview real image items',()=>{
 const state=make(),page=()=>activePage(state),ids=['gallery','carousel'].map(type=>add(state,type,{ariaLabel:'Pictures',items:[{src:'https://example.test/a.png',alt:'First'},{src:'https://example.test/b.png',alt:'Second'}]}));
 for(const id of ids){
  const node=page().nodes[id];assert.ok(listNodeStates(node).includes('media-error'));
  style(state,id,'media-error','desktop',{backgroundColor:'#123456',scale:'0.95'});
  style(state,id,'media-error','tablet',{backgroundColor:'#654321'});
  assert.equal(hasStateStyles(page().nodes[id],'media-error','mobile'),true);
  const css=buildStateStyles({nodes:{[id]:page().nodes[id]}},'mobile');
  assert.ok(css.includes('creator-'+node.type+') > figure:not([data-creator-media-decorative="1"])[data-creator-media-state="error"]'));
  assert.ok(css.includes('figure:not([data-creator-media-decorative="1"]):has('));assert.ok(!css.includes('.creator-carousel-thumbnail'));assert.ok(!css.includes('.creator-lightbox'));
  assert.ok(!css.includes(`data-node-id="${id}"]:not([data-editor-state])[data-creator-media-state="error"]`));
  assert.match(css,/background-color:#654321!important/);
  const bad=structuredClone(page().nodes[id]);bad.states['media-error'].desktop.width='0px';assert.throws(()=>validateStateStyles(bad));
  const decorative={...page().nodes[id],accessibility:{decorative:true}};assert.equal(buildStateStyles({nodes:{[id]:decorative}},'mobile'),'');
 }
 const legacy={type:'carousel',id:'legacy',props:{contentModel:{version:1,items:[]}},metadata:{stateVersion:1},states:{'media-error':{desktop:{backgroundColor:'#123456'}}}};
 assert.ok(listNodeStates(legacy).includes('media-error'));assert.ok(buildStateStyles({nodes:{legacy}}).includes('.visual-structured-carousel) > :where(.visual-carousel-track) > article.visual-carousel-slide[data-creator-media-state="error"]'));
 assert.doesNotThrow(()=>assertValidEditorDocument(state.document));
});

test('schedule states are typed, responsive and scoped to valid schedule nodes and actual observations',()=>{
 const state=make(),page=()=>activePage(state);
 execute(state,{type:'element.add',payload:{type:'schedule',parentId:page().rootId,props:{schedule:{version:1,mode:'week'}}}});
 const id=state.selection.primaryId,node=()=>page().nodes[id];
 assert.deepEqual(listNodeStates(node()),[...baseline,'loading','ready','empty','unavailable']);
 for(const mode of ['loading','ready','empty','unavailable'])style(state,id,mode,'desktop',{backgroundColor:'#225588'});
 style(state,id,'empty','tablet',{backgroundColor:'#654321'});
 const css=buildStateStyles(page(),'mobile');
 assert.ok(css.includes('[data-creator-schedule-state="empty"]'));assert.ok(css.includes('.schedule-preview-host)[data-creator-schedule-state="empty"]'));
 assert.match(css,/background-color:#654321!important/);
 assert.equal(listNodeStates({...node(),props:{schedule:{version:99}}}).includes('ready'),false);
 assert.equal(buildStateStyles({nodes:{[id]:{...node(),props:{schedule:{version:99}}}}}),'');
 assert.throws(()=>normalizeStatePatch({type:'text'},'ready','desktop',{backgroundColor:'#123456'}));
 assert.doesNotThrow(()=>assertValidEditorDocument(state.document));
});
