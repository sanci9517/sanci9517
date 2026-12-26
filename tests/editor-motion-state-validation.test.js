import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditorState} from '../public/editor-v2/core/state.js';
import {execute} from '../public/editor-v2/core/commands.js';
import {defaultMotionKeyframes,defaultClickMotionKeyframes} from '../public/editor-v2/core/motion-keyframes.js';
import {validateDraftStructure,validatePublishDocument} from '../src/core/editor-validation.ts';
test('typed motion and state metadata are validated at both draft and publication boundaries',()=>{
 const state=createEditorState();
 execute(state,{type:'element.add',payload:{type:'heading'}});
 const id=state.document.activePageId,nodeId=state.selection.primaryId;
 execute(state,{type:'motion.keyframes.set',payload:{nodeId,device:'desktop',value:defaultMotionKeyframes()}});
 const check=(edit,expected)=>{
  const doc=structuredClone(state.document),node=doc.pages[id].nodes[nodeId];
  edit(node,doc.pages[id]);
  const before=structuredClone(doc);
  assert.equal(validateDraftStructure(doc,id),expected);
  assert.equal(validatePublishDocument(doc,id),expected);
  assert.deepEqual(doc,before);
 };
 check(()=>{},null);
 check(node=>node.metadata.motionKeyframes.desktop.frames.at(-1).scale=1.1,'INVALID_MOTION_KEYFRAMES');
 check(node=>node.metadata.motionKeyframes.desktop.frames[0].x='0;display:none','INVALID_MOTION_KEYFRAMES');
 check(node=>{node.metadata.stateVersion=1;node.states={hover:{desktop:{color:'red;display:none'}}}},'INVALID_EDITOR_CONTENT');
 check(node=>{node.metadata.stateVersion=1;node.states={expanded:{desktop:{width:'0px'}}}},'INVALID_EDITOR_CONTENT');
});

test('native Form state styles pass typed Save and Publish validation, unrelated or unsafe lifecycle states do not',()=>{
 const state=createEditorState();
 execute(state,{type:'element.add',payload:{type:'form',authored:true,props:{formId:'11111111-1111-4111-8111-111111111111',formBindingVersion:1,ariaLabel:'Kapcsolat'}}});
 const id=state.document.activePageId,nodeId=state.selection.primaryId;
 for(const lifecycle of ['loading','submitting','success','error','checked'])execute(state,{type:'states.set',payload:{nodeId,state:lifecycle,device:'desktop',patch:{backgroundColor:'#123456',scale:'0.95'}}});
 const check=(edit,expected)=>{
  const doc=structuredClone(state.document),node=doc.pages[id].nodes[nodeId];edit(node);
  const before=structuredClone(doc);assert.equal(validateDraftStructure(doc,id),expected);assert.equal(validatePublishDocument(doc,id),expected);assert.deepEqual(doc,before);
 };
 check(()=>{},null);
 check(node=>node.states.success.desktop.color='red;display:none','INVALID_EDITOR_CONTENT');
 check(node=>node.states.error.desktop.width='0px','INVALID_EDITOR_CONTENT');
 check(node=>node.states.loading={color:'#fff'},'INVALID_EDITOR_CONTENT');
 check(node=>node.states.checked.desktop.width='0px','INVALID_EDITOR_CONTENT');
 check(node=>node.states.checked={color:'#fff'},'INVALID_EDITOR_CONTENT');
 check(node=>node.type='text','INVALID_EDITOR_CONTENT');
});

test('scroll-progress ranges pass typed Save and Publish validation, unsafe or malformed ranges do not',()=>{
 const state=createEditorState();
 execute(state,{type:'element.add',payload:{type:'heading'}});
 const id=state.document.activePageId,nodeId=state.selection.primaryId;
 const timeline={...defaultMotionKeyframes(),trigger:'scroll-progress',scrollRange:{start:90,end:20}};
 execute(state,{type:'motion.keyframes.set',payload:{nodeId,device:'desktop',value:timeline}});
 const check=(edit,expected)=>{
  const doc=structuredClone(state.document),value=doc.pages[id].nodes[nodeId].metadata.motionKeyframes.desktop;edit(value);
  const before=structuredClone(doc);
  assert.equal(validateDraftStructure(doc,id),expected);assert.equal(validatePublishDocument(doc,id),expected);
  assert.deepEqual(doc,before);
 };
 check(()=>{},null);
 for(const edit of [t=>delete t.scrollRange,t=>t.scrollRange.end=95,t=>t.scrollRange.start=101,t=>t.scrollRange.raw='url(x)',t=>t.delay=1,t=>t.frames[0].opacity=0])
  check(edit,'INVALID_MOTION_KEYFRAMES');
});

test('viewport replay and mapped custom Bézier curves pass Save and Publish and reject all malformed fields',()=>{
 const state=createEditorState();
 execute(state,{type:'element.add',payload:{type:'heading'}});
 const id=state.document.activePageId,nodeId=state.selection.primaryId;
 const timeline={...defaultMotionKeyframes(),trigger:'in-view-replay',easing:'custom',curve:{x1:.2,y1:.3,x2:.7,y2:.9}};
 execute(state,{type:'motion.keyframes.set',payload:{nodeId,device:'desktop',value:timeline}});
 const check=(edit,expected)=>{
  const doc=structuredClone(state.document),value=doc.pages[id].nodes[nodeId].metadata.motionKeyframes.desktop;edit(value);
  const before=structuredClone(doc);assert.equal(validateDraftStructure(doc,id),expected);assert.equal(validatePublishDocument(doc,id),expected);assert.deepEqual(doc,before);
 };
 check(()=>{},null);
 for(const edit of [t=>delete t.curve,t=>t.curve.x1=-1,t=>t.curve.y2=2,t=>t.curve.x2='0.5)',t=>t.curve.raw='script',t=>t.easing='linear',t=>t.replayCount=9,t=>t.easing='steps(100)'])check(edit,'INVALID_MOTION_KEYFRAMES');
});

test('typed segment curves and bounded finite playback round-trip at both draft and publish boundaries; unsafe metadata fails closed',()=>{
 const state=createEditorState();
 execute(state,{type:'element.add',payload:{type:'heading'}});
 const id=state.document.activePageId,nodeId=state.selection.primaryId;
 const timeline={...defaultMotionKeyframes(),duration:600,playback:{iterations:3,direction:'alternate'}};
 timeline.frames[0].segment={easing:'custom',curve:{x1:.25,y1:.05,x2:.75,y2:.95}};
 execute(state,{type:'motion.keyframes.set',payload:{nodeId,device:'desktop',value:timeline}});
 const check=(edit,expected)=>{
  const doc=structuredClone(state.document),value=doc.pages[id].nodes[nodeId].metadata.motionKeyframes.desktop;edit(value);
  const before=structuredClone(doc);assert.equal(validateDraftStructure(doc,id),expected);assert.equal(validatePublishDocument(doc,id),expected);assert.deepEqual(doc,before);
 };
 check(()=>{},null);
 for(const edit of [t=>t.frames[0].segment.easing='steps(8)',t=>delete t.frames[0].segment.curve,t=>t.frames[0].segment.curve.x1=2,t=>t.frames.at(-1).segment={easing:'linear'},t=>t.playback.iterations=5,t=>t.playback.iterations='3',t=>t.playback.direction='reverse',t=>t.playback.extra='raw',t=>t.duration=800,t=>{t.trigger='scroll-progress';t.scrollRange={start:90,end:20}}])check(edit,'INVALID_MOTION_KEYFRAMES');
});


test('native disabled and selected tab design are accepted only in the correct typed authoring context',()=>{
 const state=createEditorState(),parentId=state.document.pages[state.document.activePageId].rootId;
 execute(state,{type:'element.add',payload:{type:'button',parentId,authored:true,props:{text:'Future',disabled:true}}});const button=state.selection.primaryId;
 execute(state,{type:'element.add',payload:{type:'tabs',parentId,authored:true,props:{items:[{title:'First',text:'One'},{title:'Second',text:'Two'}]}}});const tabs=state.selection.primaryId;
 execute(state,{type:'states.set',payload:{nodeId:button,state:'disabled',device:'desktop',patch:{backgroundColor:'#123456'}}});
 execute(state,{type:'states.set',payload:{nodeId:tabs,state:'selected',device:'tablet',patch:{backgroundColor:'#654321'}}});
 const id=state.document.activePageId;
 const check=(edit,draftExpected,publishExpected=draftExpected)=>{const doc=structuredClone(state.document),nodes=doc.pages[id].nodes;edit(nodes[button],nodes[tabs]);const before=structuredClone(doc);assert.equal(validateDraftStructure(doc,id),draftExpected);assert.equal(validatePublishDocument(doc,id),publishExpected);assert.deepEqual(doc,before);};
 check(()=>{},null);
 check(b=>b.props.disabled=false,null,'INCOMPLETE_EDITOR_CONTENT');
 check(b=>{b.props.disabled='true';b.props.href='/future'},null,'INVALID_EDITOR_CONTENT');
 check(b=>b.states.disabled.desktop.width='0px','INVALID_EDITOR_CONTENT');
 check((b,t)=>t.states.selected.tablet.backgroundColor='red;display:none','INVALID_EDITOR_CONTENT');
 check((b,t)=>t.states.disabled=t.states.selected,'INVALID_EDITOR_CONTENT');
});


test('provider-backed state values and types are validated at actual Save and Publish boundaries',()=>{
 const state=createEditorState(),parentId=state.document.pages[state.document.activePageId].rootId;
 execute(state,{type:'element.add',payload:{type:'live',parentId,authored:true,props:{channelLogin:'fixture'}}});const live=state.selection.primaryId;
 execute(state,{type:'element.add',payload:{type:'followers',parentId,authored:true,props:{channelLogin:'fixture'}}});const followers=state.selection.primaryId;
 execute(state,{type:'states.set',payload:{nodeId:live,state:'live',device:'desktop',patch:{backgroundColor:'#123456'}}});execute(state,{type:'states.set',payload:{nodeId:followers,state:'fresh',device:'mobile',patch:{color:'#345678'}}});
 const id=state.document.activePageId;
 const check=(edit,expected,publishExpected=expected)=>{const doc=structuredClone(state.document),nodes=doc.pages[id].nodes;edit(nodes[live],nodes[followers]);const saved=structuredClone(doc);assert.equal(validateDraftStructure(doc,id),expected);assert.equal(validatePublishDocument(doc,id),publishExpected);assert.deepEqual(doc,saved);};
 check(()=>{},null);check(l=>l.states.live.desktop.color='red;display:none','INVALID_EDITOR_CONTENT');check((l,f)=>f.states.live=f.states.fresh,'INVALID_EDITOR_CONTENT');check(l=>l.states.fresh=l.states.live,'INVALID_EDITOR_CONTENT');check(l=>l.type='text','INVALID_EDITOR_CONTENT');check(l=>l.props.channelLogin='',null,'INCOMPLETE_EDITOR_CONTENT');
});

test('native media-error style validation accepts typed media only and rejects arbitrary state CSS',()=>{
 const state=createEditorState(),parentId=state.document.pages[state.document.activePageId].rootId;
 execute(state,{type:'element.add',payload:{type:'image',parentId,authored:true,props:{src:'https://example.test/picture.png',alt:'Example'}}});const image=state.selection.primaryId;
 execute(state,{type:'states.set',payload:{nodeId:image,state:'media-error',device:'desktop',patch:{backgroundColor:'#123456'}}});const id=state.document.activePageId;
 const check=(edit,expected)=>{const doc=structuredClone(state.document),node=doc.pages[id].nodes[image];edit(node);const before=structuredClone(doc);assert.equal(validateDraftStructure(doc,id),expected);assert.equal(validatePublishDocument(doc,id),expected);assert.deepEqual(doc,before);};
 check(()=>{},null);check(n=>n.states['media-error'].desktop.backgroundColor='red;display:none','INVALID_EDITOR_CONTENT');check(n=>n.states['media-error']={color:'#123456'},'INVALID_EDITOR_CONTENT');check(n=>n.type='text','INVALID_EDITOR_CONTENT');
});

test('native click keyframe feedback is valid only on real button/link type with visible finite time limits',()=>{
 const state=createEditorState(),parentId=state.document.pages[state.document.activePageId].rootId;
 execute(state,{type:'element.add',payload:{type:'button',parentId,authored:true,props:{text:'Action',href:'/test'}}});const id=state.selection.primaryId;
 execute(state,{type:'motion.keyframes.set',payload:{nodeId:id,device:'desktop',value:defaultClickMotionKeyframes()}});
 const pageId=state.document.activePageId,check=(edit,expected)=>{const doc=structuredClone(state.document);edit(doc.pages[pageId].nodes[id]);const before=structuredClone(doc);assert.equal(validateDraftStructure(doc,pageId),expected);assert.equal(validatePublishDocument(doc,pageId),expected);assert.deepEqual(doc,before);};
 check(()=>{},null);check(n=>{n.type='heading';n.props={text:'Action',level:'2'}},'INVALID_MOTION_KEYFRAMES');
 for(const edit of [v=>v.delay=1,v=>v.duration=801,v=>v.frames[1].opacity=.5,v=>v.frames[1].scale=.8,v=>v.playback={iterations:2,direction:'normal'}])check(n=>edit(n.metadata.motionKeyframes.desktop),'INVALID_MOTION_KEYFRAMES');
});
test('segmented text animation names are non-executable typed plain text choices and excluded from foreign widgets',()=>{
 const state=createEditorState(),parentId=state.document.pages[state.document.activePageId].rootId;
 execute(state,{type:'element.add',payload:{type:'heading',parentId,authored:true,props:{text:'Readable words',level:'2'}}});const id=state.selection.primaryId;
 execute(state,{type:'responsive.set',payload:{nodeId:id,device:'desktop',patch:{animationName:'sanci-entry-word-reveal'}}});
 execute(state,{type:'responsive.set',payload:{nodeId:id,device:'mobile',patch:{animationName:'sanci-entry-character-reveal'}}});
 execute(state,{type:'responsive.set',payload:{nodeId:id,device:'tablet',patch:{animationName:'sanci-entry-line-reveal'}}});
 const pageId=state.document.activePageId,doc=structuredClone(state.document);assert.equal(validateDraftStructure(doc,pageId),null);assert.equal(validatePublishDocument(doc,pageId),null);
 const wrong=structuredClone(doc);wrong.pages[pageId].nodes[id].type='button';wrong.pages[pageId].nodes[id].props={text:'Readable words',href:'/test',target:'_self'};assert.equal(validateDraftStructure(wrong,pageId),'INVALID_INSPECTOR_STYLE');assert.equal(validatePublishDocument(wrong,pageId),'INVALID_INSPECTOR_STYLE');
 const bad=structuredClone(doc);bad.pages[pageId].nodes[id].responsive.mobile.animationName='sanci-entry-character-reveal;display:none';assert.equal(validateDraftStructure(bad,pageId),null,'repairable draft style is not executable');assert.equal(validatePublishDocument(bad,pageId),'INVALID_INSPECTOR_STYLE');
});
test('schedule observed styles are supported by typed Editor validation without arbitrary CSS or foreign widget states',()=>{
 const state=createEditorState(),parentId=state.document.pages[state.document.activePageId].rootId;
 execute(state,{type:'element.add',payload:{type:'schedule',parentId,props:{schedule:{version:1,mode:'week'}}}});const id=state.selection.primaryId;
 for(const mode of ['loading','ready','empty','unavailable'])execute(state,{type:'states.set',payload:{nodeId:id,state:mode,device:'desktop',patch:{backgroundColor:'#225588'}}});
 const pageId=state.document.activePageId,check=(edit,expected)=>{const doc=structuredClone(state.document);edit(doc.pages[pageId].nodes[id]);const before=structuredClone(doc);assert.equal(validateDraftStructure(doc,pageId),expected);assert.equal(validatePublishDocument(doc,pageId),expected);assert.deepEqual(doc,before);};
 check(()=>{},null);check(n=>n.states.empty.desktop.backgroundColor='red;display:none','INVALID_EDITOR_CONTENT');check(n=>n.type='text','INVALID_EDITOR_CONTENT');const bad=structuredClone(state.document);bad.pages[pageId].nodes[id].props.schedule.version=99;assert.equal(validateDraftStructure(bad,pageId),null,'invalid domain config is draft-editable');assert.equal(validatePublishDocument(bad,pageId),'INVALID_SCHEDULE_CONFIG');
});
test('collection media-error accepts typed authored and structured items, not untyped foreign nodes',()=>{
 const state=createEditorState(),parentId=state.document.pages[state.document.activePageId].rootId,ids=[];
 for(const type of ['gallery','carousel']){
  execute(state,{type:'element.add',payload:{type,parentId,authored:true,props:{ariaLabel:'Pictures',items:[{src:'https://example.test/one.png',alt:'Picture'}]}}});
  ids.push(state.selection.primaryId);execute(state,{type:'states.set',payload:{nodeId:ids.at(-1),state:'media-error',device:'desktop',patch:{backgroundColor:'#123456'}}});
 }
 const pageId=state.document.activePageId,check=(edit,expected)=>{const doc=structuredClone(state.document);edit(doc.pages[pageId].nodes);const before=structuredClone(doc);assert.equal(validateDraftStructure(doc,pageId),expected);assert.equal(validatePublishDocument(doc,pageId),expected);assert.deepEqual(doc,before);};
 check(()=>{},null);check(n=>n[ids[0]].states['media-error'].desktop.backgroundColor='red;display:none','INVALID_EDITOR_CONTENT');check(n=>n[ids[1]].type='text','INVALID_EDITOR_CONTENT');check(n=>n[ids[1]].metadata.contentVersion=undefined,'INVALID_EDITOR_CONTENT');
});
test('collapsed styles are typed for native disclosures and rejected for foreign widget types or untrusted CSS',()=>{
 const state=createEditorState(),parentId=state.document.pages[state.document.activePageId].rootId,ids=[];
 for(const type of ['accordion','dropdown','modal']){
  execute(state,{type:'element.add',payload:{type,parentId,authored:true,props:type==='modal'?{triggerText:'Open modal',title:'Modal',description:'Modal content',closeText:'Close'}:{ariaLabel:'Details',items:[{title:'First disclosure',text:'First panel'},{title:'Second disclosure',text:'Second panel'}]}}});
  const id=state.selection.primaryId;ids.push(id);execute(state,{type:'states.set',payload:{nodeId:id,state:'collapsed',device:'desktop',patch:{backgroundColor:'#225588'}}});
 }
 const pageId=state.document.activePageId,check=(edit,expected)=>{const doc=structuredClone(state.document);edit(doc.pages[pageId].nodes);const before=structuredClone(doc);assert.equal(validateDraftStructure(doc,pageId),expected);assert.equal(validatePublishDocument(doc,pageId),expected);assert.deepEqual(doc,before);};
 check(()=>{},null);check(n=>n[ids[0]].states.collapsed.desktop.backgroundColor='red;display:none','INVALID_EDITOR_CONTENT');check(n=>n[ids[1]].states.collapsed={color:'#123456'},'INVALID_EDITOR_CONTENT');check(n=>n[ids[2]].type='text','INVALID_EDITOR_CONTENT');
});

test('historical service Form children stay draft-recoverable but cannot be newly published, including hidden Forms',()=>{
 const state=createEditorState(),pageId=state.document.activePageId,root=state.document.pages[pageId].rootId;
 execute(state,{type:'element.add',payload:{type:'form',parentId:root,authored:true,props:{formId:'11111111-1111-4111-8111-111111111111',formBindingVersion:1,ariaLabel:'Kapcsolat'}}});const form=state.selection.primaryId;
 execute(state,{type:'element.add',payload:{type:'text',parentId:root,props:{text:'Preserve me'}}});const child=state.selection.primaryId;
 const original=structuredClone(state.document);const old=structuredClone(original),page=old.pages[pageId];page.nodes[root].children=page.nodes[root].children.filter(id=>id!==child);page.nodes[form].children=[child];page.nodes[child].parentId=form;
 assert.equal(validateDraftStructure(old,pageId),null);assert.equal(validatePublishDocument(old,pageId),'INCOMPLETE_EDITOR_CONTENT');
 assert.equal(validatePublishDocument(old,pageId,{allowHistoricalServiceFormChildren:true}),null,'existing published SANCI reader must not disappear due new admission guard');
 page.nodes[form].visibility={desktop:false,tablet:false,mobile:false};assert.equal(validatePublishDocument(old,pageId),'INCOMPLETE_EDITOR_CONTENT');
 state.document=old;execute(state,{type:'hierarchy.extract-form-children',payload:{nodeId:form}});assert.equal(validateDraftStructure(state.document,pageId),null);assert.equal(validatePublishDocument(state.document,pageId),null);
 assert.equal(state.document.pages[pageId].nodes[child].props.text,'Preserve me');
});


test('native dialog motion uses typed authored values and rejects forged CSS on publication',()=>{
 const state=createEditorState(),pageId=state.document.activePageId,parentId=state.document.pages[pageId].rootId;
 execute(state,{type:'element.add',payload:{type:'modal',parentId,authored:true,props:{triggerText:'Open',title:'Dialog',description:'Content',closeText:'Close',dialogMotion:'rise'}}});const id=state.selection.primaryId;
 assert.equal(validateDraftStructure(state.document,pageId),null);assert.equal(validatePublishDocument(state.document,pageId),null);
 const forged=structuredClone(state.document);forged.pages[pageId].nodes[id].props.dialogMotion='rise;display:none';
 assert.notEqual(validatePublishDocument(forged,pageId),null);assert.equal(state.document.pages[pageId].nodes[id].props.dialogMotion,'rise');
});


test('native tab panel motion allows only finite typed options on authored tabs',()=>{
 const state=createEditorState(),pageId=state.document.activePageId,parentId=state.document.pages[pageId].rootId;
 execute(state,{type:'element.add',payload:{type:'tabs',parentId,authored:true,props:{ariaLabel:'Tabs',items:[{title:'First',text:'A'},{title:'Second',text:'B'}],tabPanelMotion:'rise'}}});const id=state.selection.primaryId;
 assert.equal(validateDraftStructure(state.document,pageId),null);assert.equal(validatePublishDocument(state.document,pageId),null);
 const forged=structuredClone(state.document);forged.pages[pageId].nodes[id].props.tabPanelMotion='rise;display:none';
 assert.notEqual(validatePublishDocument(forged,pageId),null);assert.equal(state.document.pages[pageId].nodes[id].props.tabPanelMotion,'rise');
});

test('native disclosure motion validates only finite typed options for accordion and dropdown',()=>{
 const state=createEditorState(),pageId=state.document.activePageId,parentId=state.document.pages[pageId].rootId,ids=[];
 for(const type of ['accordion','dropdown']){execute(state,{type:'element.add',payload:{type,parentId,authored:true,props:{ariaLabel:'Details',items:[{title:'First',text:'A'},{title:'Second',text:'B'}],disclosurePanelMotion:'fade'}}});ids.push(state.selection.primaryId);}
 assert.equal(validateDraftStructure(state.document,pageId),null);assert.equal(validatePublishDocument(state.document,pageId),null);
 for(const id of ids){const forged=structuredClone(state.document);forged.pages[pageId].nodes[id].props.disclosurePanelMotion='arbitrary-css';assert.notEqual(validatePublishDocument(forged,pageId),null);}
});


test('native outline icon appearance is typed and arbitrary SVG/CSS inputs cannot publish',()=>{
 const state=createEditorState(),pageId=state.document.activePageId,parentId=state.document.pages[pageId].rootId;
 execute(state,{type:'element.add',payload:{type:'icon',parentId,authored:true,props:{icon:'heart',ariaLabel:'Heart',iconVariant:'outline',iconStrokeWidth:'1.5'}}});const id=state.selection.primaryId;
 assert.equal(validateDraftStructure(state.document,pageId),null);assert.equal(validatePublishDocument(state.document,pageId),null);
 for(const [key,value] of [['iconVariant','<svg onload=evil>'],['iconStrokeWidth','1;display:none']]){const bad=structuredClone(state.document);bad.pages[pageId].nodes[id].props[key]=value;assert.notEqual(validatePublishDocument(bad,pageId),null);}
});

test('SVG line draw accepts only the native icon motion type at save and publication',()=>{
 const state=createEditorState(),pageId=state.document.activePageId,parentId=state.document.pages[pageId].rootId;
 execute(state,{type:'element.add',payload:{type:'icon',parentId,authored:true,props:{icon:'heart',ariaLabel:'Heart',iconVariant:'outline'}}});const id=state.selection.primaryId;
 const node=state.document.pages[pageId].nodes[id];for(const name of ['sanci-entry-svg-draw','sanci-entry-svg-morph','sanci-entry-svg-arc','sanci-entry-svg-orbit']){node.responsive.desktop.animationName=name;assert.equal(validateDraftStructure(state.document,pageId),null);assert.equal(validatePublishDocument(state.document,pageId),null);}
 execute(state,{type:'element.add',payload:{type:'heading',parentId,authored:true}});const heading=state.document.pages[pageId].nodes[state.selection.primaryId];
 for(const name of ['sanci-entry-svg-draw','sanci-entry-svg-morph','sanci-entry-svg-arc','sanci-entry-svg-orbit']){heading.responsive.desktop.animationName=name;assert.notEqual(validateDraftStructure(state.document,pageId),null);assert.notEqual(validatePublishDocument(state.document,pageId),null);}
});

test('typed damped global and segment spring timing is accepted by save and publish, arbitrary easing is rejected',()=>{
 const state=createEditorState();execute(state,{type:'element.add',payload:{type:'heading'}});const pageId=state.document.activePageId,id=state.selection.primaryId;
 const timeline=defaultMotionKeyframes();timeline.easing='spring-soft';timeline.frames[0].segment={easing:'spring-snap'};
 execute(state,{type:'motion.keyframes.set',payload:{nodeId:id,device:'desktop',value:timeline}});
 assert.equal(validateDraftStructure(state.document,pageId),null);assert.equal(validatePublishDocument(state.document,pageId),null);
 for(const edit of [v=>v.easing='linear(0,5,1)',v=>v.frames[0].segment={easing:'spring-snap',curve:{x1:0,y1:0,x2:1,y2:1}},v=>v.frames[0].segment.easing='spring-custom']){
  const forged=structuredClone(state.document);edit(forged.pages[pageId].nodes[id].metadata.motionKeyframes.desktop);assert.notEqual(validateDraftStructure(forged,pageId),null);assert.notEqual(validatePublishDocument(forged,pageId),null);
 }
});

test('page transitions and native divider shapes reject foreign markup and invalid bounds on Save/Publish',()=>{
 const state=createEditorState();const pageId=state.document.activePageId;
 execute(state,{type:'page.view-transition.set',payload:{value:'nav-fade'}});
 execute(state,{type:'element.add',payload:{type:'divider'}});
 const legacy=state.selection.primaryId;
 execute(state,{type:'element.update',payload:{nodeId:legacy,patch:{props:{decoration:{version:1,thickness:2,color:'#345678',lineStyle:'dashed',shape:'wave',shapeHeight:80,shapeFlip:true}}}}});
 execute(state,{type:'element.add',payload:{type:'divider',parentId:state.document.pages[pageId].rootId,authored:true,props:{shape:'ridge',shapeColor:'#123456',shapeHeight:60,shapeFlip:false}}});
 const modern=state.selection.primaryId;
 assert.equal(validateDraftStructure(state.document,pageId),null);assert.equal(validatePublishDocument(state.document,pageId),null);
 for(const forge of [p=>p.metadata.viewTransition='url(x)',p=>p.nodes[legacy].props.decoration.shape='<svg>',p=>p.nodes[legacy].props.decoration.shapeHeight=161,p=>p.nodes[legacy].props.decoration.shapeFlip='true',p=>p.nodes[modern].props.shapeColor='url(x)',p=>p.nodes[modern].props.shapeHeight=8.5]){
   const doc=structuredClone(state.document);forge(doc.pages[pageId]);assert.notEqual(validateDraftStructure(doc,pageId),null,"draft "+forge);assert.notEqual(validatePublishDocument(doc,pageId),null,"publish "+forge);
 }
});

test('container-responsive rules respect native layout admission and exact Save/Publish validation',()=>{
 const state=createEditorState();const pageId=state.document.activePageId;
 execute(state,{type:'element.add',payload:{type:'grid'}});const nodeId=state.selection.primaryId;
 const value={version:1,measure:true,threshold:480,mode:'stack'};
 execute(state,{type:'container.responsive.set',payload:{nodeId,value}});
 assert.equal(validateDraftStructure(state.document,pageId),null);assert.equal(validatePublishDocument(state.document,pageId),null);
 for(const edit of [n=>n.metadata.containerResponsive.threshold=481,n=>n.metadata.containerResponsive.mode='unsafe',n=>n.metadata.containerResponsive.extra={css:'display:none'},n=>n.type='image']){
 const doc=structuredClone(state.document);edit(doc.pages[pageId].nodes[nodeId]);assert.notEqual(validateDraftStructure(doc,pageId),null);assert.notEqual(validatePublishDocument(doc,pageId),null);
 }
});

test('Sticky release motion passes typed Save and Publish only on Sticky elements; unsafe scroll range rejects atomically',()=>{
 const state=createEditorState();
 execute(state,{type:'element.add',payload:{type:'sticky',authored:true}});
 const id=state.document.activePageId,nodeId=state.selection.primaryId;
 const timeline={...defaultMotionKeyframes(),trigger:'sticky-release',scrollRange:{start:90,end:0}};
 execute(state,{type:'motion.keyframes.set',payload:{nodeId,device:'desktop',value:timeline}});
 const check=(edit,expected)=>{const doc=structuredClone(state.document),node=doc.pages[id].nodes[nodeId];edit(node,node.metadata.motionKeyframes.desktop);const before=structuredClone(doc);assert.equal(validateDraftStructure(doc,id),expected);assert.equal(validatePublishDocument(doc,id),expected);assert.deepEqual(doc,before)};
 check(()=>{},null);
 check(node=>node.type='container','INVALID_MOTION_KEYFRAMES');
 check((_,v)=>v.scrollRange.end=95,'INVALID_MOTION_KEYFRAMES');
 check((_,v)=>v.delay=100,'INVALID_MOTION_KEYFRAMES');
 check((_,v)=>v.frames[0].opacity=0,'INVALID_MOTION_KEYFRAMES');
});

test('page-local causal chains reject missing foreign references, duplicate or unsafe triggers at draft and publish and preserve locked command boundaries',async()=>{
 const state=createEditorState();const pageId=state.document.activePageId,ids=[];
 for(let i=0;i<2;i++){execute(state,{type:'element.add',payload:{type:'heading',parentId:state.document.pages[pageId].rootId}});const nodeId=state.selection.primaryId;ids.push(nodeId);execute(state,{type:'motion.keyframes.set',payload:{nodeId,device:'desktop',value:defaultMotionKeyframes()}});}
 execute(state,{type:'page.motion-chain.set',payload:{device:'mobile',ids}});
 assert.equal(validateDraftStructure(state.document,pageId),null);assert.equal(validatePublishDocument(state.document,pageId),null);
 for(const edit of [p=>p.metadata.motionChains.mobile[1]='foreign-node',p=>p.metadata.motionChains.mobile[1]=ids[0],p=>p.metadata.motionChains.mobile.push(p.rootId),p=>p.metadata.motionChains.mobile.push('javascript:'),p=>p.metadata.motionChains.extra=['x','y'],p=>p.metadata.motionChains.version=2,p=>p.nodes[ids[1]].metadata.motionKeyframes.desktop.trigger='in-view']){
  const doc=structuredClone(state.document);edit(doc.pages[pageId]);assert.equal(validateDraftStructure(doc,pageId),'INVALID_MOTION_KEYFRAMES');assert.equal(validatePublishDocument(doc,pageId),'INVALID_MOTION_KEYFRAMES');
 }
 const before=structuredClone(state.document);assert.throws(()=>execute(state,{type:'element.delete',payload:{nodeId:ids[1]}}),/eseménylánc/i);assert.deepEqual(state.document,before);
 assert.throws(()=>execute(state,{type:'motion.keyframes.set',payload:{nodeId:ids[1],device:'mobile',value:null}}),/eseménylánc/i);
 execute(state,{type:'element.lock.set',payload:{nodeId:ids[1],locked:true}});
 assert.throws(()=>execute(state,{type:'page.motion-chain.set',payload:{device:'mobile',ids:null}}),/locked/i);
 execute(state,{type:'element.lock.set',payload:{nodeId:ids[1],locked:false}});
 execute(state,{type:'page.motion-chain.set',payload:{device:'mobile',ids:null}});
 assert.equal(state.document.pages[pageId].metadata.motionChains,undefined);
 execute(state,{type:'element.delete',payload:{nodeId:ids[1]}});
 assert.equal(validateDraftStructure(state.document,pageId),null);
});

test('finite perspective and tilt passes shared Save/Publish validation on supported visual nodes only',async()=>{
 const {getMotionTimelinePreset}=await import('../public/editor-v2/core/motion-keyframes.js');const state=createEditorState();execute(state,{type:'element.add',payload:{type:'heading'}});
 const id=state.document.activePageId,nodeId=state.selection.primaryId;execute(state,{type:'motion.keyframes.set',payload:{nodeId,device:'tablet',value:getMotionTimelinePreset('depth-tilt')}});
 const check=(edit,expected)=>{const doc=structuredClone(state.document),node=doc.pages[id].nodes[nodeId],timeline=node.metadata.motionKeyframes.tablet;edit(node,timeline);const before=structuredClone(doc);assert.equal(validateDraftStructure(doc,id),expected);assert.equal(validatePublishDocument(doc,id),expected);assert.deepEqual(doc,before);};
 check(()=>{},null);for(const edit of [(n,v)=>v.depth.perspective=999,(n,v)=>v.depth.axis='z',(n,v)=>v.depth.extra='url(x)',(n,v)=>v.frames[1].tilt=90,(n,v)=>v.frames.at(-1).tilt=1,(n,v)=>delete v.frames[0].tilt,(n,v)=>v.trigger='on-click',(n,v)=>{v.trigger='scroll-progress';v.scrollRange={start:90,end:20}},(n,v)=>delete v.depth])check(edit,'INVALID_MOTION_KEYFRAMES');
});

test('finite hover validates neutral endpoints, visible bounded feedback and supported node types at Save/Publish',async()=>{
 const {defaultHoverMotionKeyframes}=await import('../public/editor-v2/core/motion-keyframes.js');const state=createEditorState();execute(state,{type:'element.add',payload:{type:'heading'}});
 const id=state.document.activePageId,nodeId=state.selection.primaryId;execute(state,{type:'motion.keyframes.set',payload:{nodeId,device:'desktop',value:defaultHoverMotionKeyframes(true)}});
 const check=(edit,expected)=>{const doc=structuredClone(state.document),node=doc.pages[id].nodes[nodeId],timeline=node.metadata.motionKeyframes.desktop;edit(node,timeline);const before=structuredClone(doc);assert.equal(validateDraftStructure(doc,id),expected);assert.equal(validatePublishDocument(doc,id),expected);assert.deepEqual(doc,before);};
 check(()=>{},null);for(const edit of [(n,v)=>v.duration=801,(n,v)=>v.delay=1,(n,v)=>v.playback={iterations:2,direction:'normal'},(n,v)=>v.frames[0].x=1,(n,v)=>v.frames[1].opacity=.95,(n,v)=>v.frames[1].x=17,(n,v)=>v.frames[1].scale=1.11,(n,v)=>v.frames[1].rotate=6,(n,v)=>v.frames[1].tilt=9,(n,v)=>v.frames.at(-1).tilt=1,(n,v)=>n.type='iframe',(n,v)=>n.type='button'])check(edit,'INVALID_MOTION_KEYFRAMES');
 check((n,v)=>{delete v.depth;for(const f of v.frames)delete f.tilt;n.type='button'},null);
});

test('finite decoration is rejected outside image/icon or when forged filter data exceeds the bounds',async()=>{
 const {getMotionTimelinePreset}=await import('../public/editor-v2/core/motion-keyframes.js');const state=createEditorState();execute(state,{type:'element.add',payload:{type:'icon'}});
 const id=state.document.activePageId,nodeId=state.selection.primaryId;execute(state,{type:'motion.keyframes.set',payload:{nodeId,device:'desktop',value:getMotionTimelinePreset('glow-pulse')}});
 const check=(edit,expected)=>{const doc=structuredClone(state.document),node=doc.pages[id].nodes[nodeId],timeline=node.metadata.motionKeyframes.desktop;edit(node,timeline);const before=structuredClone(doc);assert.equal(validateDraftStructure(doc,id),expected);assert.equal(validatePublishDocument(doc,id),expected);assert.deepEqual(doc,before);};
 check(()=>{},null);for(const edit of [(n,v)=>v.duration=801,(n,v)=>v.delay=1,(n,v)=>v.playback={iterations:1,direction:'normal'},(n,v)=>v.frames[1].strength=4,(n,v)=>v.frames[2].strength=1,(n,v)=>v.decoration.color='url(https://evil.invalid)',(n,v)=>v.decoration.extra=1,(n,v)=>v.trigger='in-view-replay',(n,v)=>v.depth={axis:'x',perspective:1400},(n,v)=>n.type='heading',(n,v)=>n.type='iframe'])check(edit,'INVALID_MOTION_KEYFRAMES');
});

test('gradient drift passes Save/Publish only for typed versioned passive spacer, rejects forged axis and node conversion',async()=>{
 const {getMotionTimelinePreset}=await import('../public/editor-v2/core/motion-keyframes.js');const state=createEditorState();execute(state,{type:'element.add',payload:{type:'spacer'}});
 const id=state.document.activePageId,nodeId=state.selection.primaryId;execute(state,{type:'motion.keyframes.set',payload:{nodeId,device:'desktop',value:getMotionTimelinePreset('gradient-drift')}});
 const check=(edit,expected)=>{const doc=structuredClone(state.document),node=doc.pages[id].nodes[nodeId],timeline=node.metadata.motionKeyframes.desktop;edit(node,timeline);const before=structuredClone(doc);assert.equal(validateDraftStructure(doc,id),expected);assert.equal(validatePublishDocument(doc,id),expected);assert.deepEqual(doc,before);};
 check(()=>{},null);for(const edit of [(n,v)=>v.decoration.axis='url(evil)',(n,v)=>v.decoration.color='#fff',(n,v)=>v.frames[1].strength=4,(n,v)=>v.frames.at(-1).strength=1,(n,v)=>v.delay=100,(n,v)=>v.trigger='on-hover',(n,v)=>n.type='icon',(n,v)=>n.type='divider',(n,v)=>delete n.metadata.spacerVersion])check(edit,'INVALID_MOTION_KEYFRAMES');
});

test('color pulse Save/Publish accepts safe versioned spacer, rejects invalid or oscillating colors and node conversion',async()=>{
 const {getMotionTimelinePreset}=await import('../public/editor-v2/core/motion-keyframes.js');const state=createEditorState();execute(state,{type:'element.add',payload:{type:'spacer'}});
 const id=state.document.activePageId,nodeId=state.selection.primaryId;execute(state,{type:'motion.keyframes.set',payload:{nodeId,device:'desktop',value:getMotionTimelinePreset('color-pulse')}});
 const check=(edit,expected)=>{const doc=structuredClone(state.document),node=doc.pages[id].nodes[nodeId],timeline=node.metadata.motionKeyframes.desktop;edit(node,timeline);const before=structuredClone(doc);assert.equal(validateDraftStructure(doc,id),expected);assert.equal(validatePublishDocument(doc,id),expected);assert.deepEqual(doc,before);};
 check(()=>{},null);for(const edit of [(n,v)=>v.decoration.color='url(evil)',(n,v)=>v.duration=399,(n,v)=>v.frames[0].strength=.25,(n,v)=>v.frames[1].opacity=.7,(n,v)=>v.frames[1].strength=4,(n,v)=>v.frames.splice(2,0,{...v.frames[1],offset:60,strength:1},{...v.frames[1],offset:80,strength:2}),(n,v)=>v.trigger='on-hover',(n,v)=>n.type='icon',(n,v)=>delete n.metadata.spacerVersion])check(edit,'INVALID_MOTION_KEYFRAMES');
});

test('animation pivot passes Save/Publish only for typed visual anchors and real finite transforms',async()=>{
 const {getMotionTimelinePreset}=await import('../public/editor-v2/core/motion-keyframes.js');const state=createEditorState();execute(state,{type:'element.add',payload:{type:'heading'}});
 const id=state.document.activePageId,nodeId=state.selection.primaryId;execute(state,{type:'motion.keyframes.set',payload:{nodeId,device:'desktop',value:getMotionTimelinePreset('corner-pivot')}});
 const check=(edit,expected)=>{const doc=structuredClone(state.document),node=doc.pages[id].nodes[nodeId],timeline=node.metadata.motionKeyframes.desktop;edit(node,timeline);const before=structuredClone(doc);assert.equal(validateDraftStructure(doc,id),expected);assert.equal(validatePublishDocument(doc,id),expected);assert.deepEqual(doc,before);};
 check(()=>{},null);check((n,v)=>v.origin={x:100,y:50},null);
 for(const edit of [(n,v)=>v.origin.x=25,(n,v)=>v.origin.y='0',(n,v)=>v.origin.css='center',(n,v)=>v.origin=null,(n,v)=>v.trigger='on-hover',(n,v)=>v.trigger='in-view-replay',(n,v)=>{for(const f of v.frames){f.rotate=0;f.scale=1}},(n,v)=>n.type='button',(n,v)=>n.type='iframe'])check(edit,'INVALID_MOTION_KEYFRAMES');
});

test('horizontal scroll validates both Save/Publish and denies forged bounds or nonvisual controls',async()=>{
 const {getMotionTimelinePreset}=await import('../public/editor-v2/core/motion-keyframes.js');const state=createEditorState();execute(state,{type:'element.add',payload:{type:'heading'}});
 const id=state.document.activePageId,nodeId=state.selection.primaryId;execute(state,{type:'motion.keyframes.set',payload:{nodeId,device:'desktop',value:getMotionTimelinePreset('horizontal-drift')}});
 const check=(edit,expected)=>{const doc=structuredClone(state.document),node=doc.pages[id].nodes[nodeId],timeline=node.metadata.motionKeyframes.desktop;edit(node,timeline);const before=structuredClone(doc);assert.equal(validateDraftStructure(doc,id),expected);assert.equal(validatePublishDocument(doc,id),expected);assert.deepEqual(doc,before);};
 check(()=>{},null);for(const edit of [(n,v)=>v.scrollRange.start=10,(n,v)=>v.delay=50,(n,v)=>v.frames[0].opacity=0,(n,v)=>v.playback={iterations:2,direction:'normal'},(n,v)=>n.type='button',(n,v)=>n.type='iframe'])check(edit,'INVALID_MOTION_KEYFRAMES');
});
