import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveSharedMotionTimeline,createSharedMotionPreview,SHARED_MOTION_ZOOMS,planSharedMotionRetiming} from '../core/shared-motion-timeline.js';
import {defaultMotionKeyframes,neutralMotionFrame,patchMotionKeyframes,retimeMotionFrame} from '../core/motion-keyframes.js';
const timeline=(duration,delay)=>({...defaultMotionKeyframes(),duration,delay,easing:'linear',frames:[{...neutralMotionFrame(0),x:12,opacity:.5},{...neutralMotionFrame(35),x:8,opacity:.8},neutralMotionFrame(100)]});
const node=(id,parentId,value=null,children=[])=>({id,name:'Name '+id,type:'text',parentId,children,metadata:value?patchMotionKeyframes({id,type:'text'},'desktop',value):{}});
function fixture(){
 const root={id:'root',type:'root',children:['a','group','c'],metadata:{}},group=node('group','root',null,['b']);
 return {id:'same-page',rootId:'root',nodes:{root,a:node('a','root',timeline(600,150)),group,b:node('b','group',timeline(800,0)),c:node('c','root',timeline(2000,1000))}};
}
const derive=(page,ids=['b','a'],device='desktop',other={})=>deriveSharedMotionTimeline({page,selection:{ids,primaryId:ids[0]},device,...other});
test('shared motion visual timeline derives a deterministic hierarchy order, absolute markers and maximum end time without model changes',()=>{
 const page=fixture(),before=structuredClone(page),plan=derive(page);
 assert.equal(plan.reason,'');assert.equal(plan.duration,800);assert.deepEqual(plan.rows.map(row=>row.id),['a','b']);
 assert.deepEqual(plan.rows.map(row=>[row.start,row.end]),[[150,750],[0,800]]);
 assert.deepEqual(plan.rows[0].markers,[{offset:0,time:150},{offset:35,time:360},{offset:100,time:750}]);
 assert.deepEqual(plan.rows[1].markers,[{offset:0,time:0},{offset:35,time:280},{offset:100,time:800}]);
 assert.deepEqual(plan.rows[0].activeTracks,['Átlátszóság ×','X · px']);assert.deepEqual(derive(page,['c','b','a']).rows.map(row=>row.id),['a','b','c']);
 assert.equal(derive(page,['c','b','a']).duration,3000);assert.deepEqual(derive(page,['a','b'],'mobile').rows.map(row=>[row.source,row.inherited]),[['desktop',true],['desktop',true]]);
 plan.rows[0].timeline.frames[0].x=0;assert.deepEqual(page,before,'preview plan is detached from Page Model');
 assert.deepEqual(SHARED_MOTION_ZOOMS,[1,2,4,8]);
});
test('shared motion timeline rejects missing/hidden/unconfigured or corrupt targets, duplicate IDs, responsive off and unbounded selections',()=>{
 const page=fixture();
 for(const ids of [['a'],['a','a'],['a','missing'],['a','root'],['a','group'],Array.from({length:65},(_,i)=>'n'+i)])assert.ok(derive(page,ids).reason);
 assert.match(derive(page,['a','b'],'desktop',{isVisible:id=>id==='a'}).reason,/láthatónak/);
 page.nodes.b.metadata=patchMotionKeyframes(page.nodes.b,'mobile',null);
 assert.ok(derive(page,['a','b'],'mobile').reason);
 page.nodes.b.metadata.motionKeyframes.desktop.frames[0].x=1000;assert.ok(derive(page).reason);
 const invalid=fixture();invalid.nodes.group.children=[];assert.ok(derive(invalid).reason);
 const cycle=fixture();cycle.nodes.group.parentId='b';cycle.nodes.b.children=['group'];assert.ok(derive(cycle).reason);
});
test('shared row retiming emits only atomic scoped offset commands and rejects changed or locked rows',()=>{
 const page=fixture(),before=structuredClone(page),model=derive(page,['a','b'],'mobile'),context={page,selection:{ids:['b','a']},device:'mobile'};
 const staged=new Map(model.rows.map(row=>[row.id,retimeMotionFrame(row.timeline,1,row.id==='a'?45:65)]));
 const result=planSharedMotionRetiming(model,context,staged,{canEditNode:()=>true});
 assert.equal(result.reason,'');assert.deepEqual(result.actions.map(a=>[a.type,a.payload.nodeId,a.payload.device,a.payload.value.frames[1].offset]),[['motion.keyframes.set','a','mobile',45],['motion.keyframes.set','b','mobile',65]]);
 assert.deepEqual(page,before);assert.equal(model.rows[0].timeline.frames[1].offset,35);
 assert.ok(planSharedMotionRetiming(model,context,staged,{canEditNode:id=>id==='a'}).reason);
 assert.ok(planSharedMotionRetiming(model,{...context,device:'tablet'},staged,{canEditNode:()=>true}).reason);
 assert.ok(planSharedMotionRetiming(model,{...context,selection:{ids:['a','c']}},staged,{canEditNode:()=>true}).reason);
 const changed=fixture();changed.nodes.a.metadata.motionKeyframes.desktop.frames[1].offset=40;
 assert.ok(planSharedMotionRetiming(model,{...context,page:changed},staged,{canEditNode:()=>true}).reason);
 for(const edit of [v=>v.duration=500,v=>v.frames[1].x=5,v=>v.frames[1].offset=100,v=>v.frames[0].offset=1]){
  const bad=new Map(staged),value=structuredClone(bad.get('b'));edit(value);bad.set('b',value);const plan=planSharedMotionRetiming(model,context,bad,{canEditNode:()=>true});assert.ok(plan.reason);assert.deepEqual(plan.actions,[]);
 }
 assert.deepEqual(page,before);
});

function clockHarness({failedId=null}={}){
 let time=0,serial=0,allowed=true,current=true;
 const scheduled=new Map(),outputs=[],animations=[],elements=new Map(['a','b','c'].map(id=>[id,{id,isConnected:true}]));
 const controller=createSharedMotionPreview({requestFrame:callback=>{const id=++serial;scheduled.set(id,callback);return id;},cancelFrame:id=>scheduled.delete(id),now:()=>time,canRun:()=>allowed,isCurrent:()=>current,onChange:state=>outputs.push(state),
 playTrack:(element,timeline)=>{
  if(element.id===failedId)return null;
  const animation={element,timeline,currentTime:null,paused:0,cancelled:0,pause(){this.paused++},cancel(){this.cancelled++}};
  animations.push(animation);return animation;
 }});
 return {controller,elements,animations,outputs,scheduled,getElement:id=>elements.get(id),advance(ms){time+=ms;const callbacks=[...scheduled.values()];scheduled.clear();for(const callback of callbacks)callback();},allowed(value){allowed=value},current(value){current=value}};
}
test('shared local clock keeps every native effect on identical absolute time, pause, seek, resume, finish and stop',()=>{
 const page=fixture(),before=structuredClone(page),plan=derive(page),h=clockHarness();
 assert.equal(h.controller.start(plan,h.getElement),true);assert.equal(h.scheduled.size,1);assert.deepEqual(h.animations.map(a=>[a.currentTime,a.paused,a.timeline.delay]),[[0,1,150],[0,1,0]]);
 h.advance(125);assert.deepEqual(h.animations.map(a=>a.currentTime),[125,125]);assert.equal(h.controller.snapshot().mode,'playing');
 h.controller.togglePause();assert.equal(h.scheduled.size,0);assert.equal(h.controller.snapshot().mode,'paused');
 h.advance(75);assert.deepEqual(h.animations.map(a=>a.currentTime),[125,125]);
 h.controller.seek(360);assert.deepEqual(h.animations.map(a=>a.currentTime),[360,360]);
 h.controller.togglePause();h.advance(100);assert.deepEqual(h.animations.map(a=>a.currentTime),[460,460]);
 h.advance(1000);assert.equal(h.controller.snapshot().mode,'ended');assert.equal(h.controller.snapshot().time,800);assert.equal(h.scheduled.size,0);assert.deepEqual(h.animations.map(a=>a.cancelled),[1,1]);
 assert.equal(h.controller.start(plan,h.getElement,{time:300,play:false}),true);assert.equal(h.controller.snapshot().mode,'paused');assert.deepEqual(h.animations.slice(-2).map(a=>a.currentTime),[300,300]);assert.equal(h.scheduled.size,0);
 h.controller.stop();assert.equal(h.controller.snapshot().time,0);assert.deepEqual(h.animations.slice(-2).map(a=>a.cancelled),[1,1]);assert.deepEqual(page,before);
});
test('shared clock fail-closes all effects on unavailable target, failed effect, reduced-motion or stale context (colliding IDs)',()=>{
 const page=fixture(),plan=derive(page);
 for(const mode of ['missing','duplicate','failed','reduced']){
  const h=clockHarness({failedId:mode==='failed'?'b':null});
  if(mode==='missing')h.elements.get('b').isConnected=false;
  if(mode==='duplicate')h.elements.set('b',h.elements.get('a'));
  if(mode==='reduced')h.allowed(false);
  assert.equal(h.controller.start(plan,h.getElement),false);assert.equal(h.controller.active,false);assert.equal(h.scheduled.size,0);
  assert.ok(h.animations.every(a=>a.cancelled===1));assert.equal(h.controller.snapshot().mode,'error');
 }
 for(const change of ['selection','page-with-same-ids','device','disconnected','reduced']){
  const h=clockHarness();h.controller.start(plan,h.getElement);
  if(change==='disconnected')h.elements.get('a').isConnected=false;
  else if(change==='reduced')h.allowed(false);else h.current(false);
  h.advance(40);assert.equal(h.controller.active,false);assert.equal(h.scheduled.size,0);assert.ok(h.animations.every(a=>a.cancelled===1));
 }
 const h=clockHarness();h.controller.start(plan,h.getElement,{time:300,play:false});h.current(false);assert.equal(h.controller.togglePause(),false);assert.ok(h.animations.every(a=>a.cancelled===1));
 const other=fixture();other.nodes.a.metadata=patchMotionKeyframes(other.nodes.a,'desktop',timeline(120,0));
 const A=clockHarness(),B=clockHarness();A.controller.start(plan,A.getElement);B.controller.start(derive(other),B.getElement,{time:55,play:false});A.advance(330);assert.deepEqual(B.animations.map(a=>a.currentTime),[55,55]);assert.equal(A.controller.snapshot().time,330);
 A.controller.dispose();B.controller.dispose();assert.equal(A.scheduled.size,0);assert.equal(B.scheduled.size,0);
});
test('neutral rows participate in duration and markers without creating meaningless animations',()=>{
 const page=fixture();page.nodes.b.metadata=patchMotionKeyframes(page.nodes.b,'desktop',{...timeline(800,0),frames:[neutralMotionFrame(0),neutralMotionFrame(100)]});
 const plan=derive(page),h=clockHarness();assert.deepEqual(plan.rows[1].activeTracks,[]);assert.equal(plan.duration,800);assert.equal(h.controller.start(plan,h.getElement),true);assert.equal(h.animations.length,1);h.controller.stop();
});

test('shared timeline actual UI controller exposes bounded zoom, accessible marker seek, transport and visibility cancellation',async t=>{
 const {createSharedMotionTimeline}=await import('../ui/shared-motion-timeline.js');
 class Surface{
  constructor(tag=''){this.tagName=tag;this.children=[];this.dataset={};this.style={};this.attrs={};this.listeners=new Map();this.isConnected=false;this.value='';this.textContent='';this.disabled=false;this.clientWidth=250;this.scrollLeft=0;}
  setAttribute(name,value){this.attrs[name]=String(value);}
  addEventListener(name,fn){this.listeners.set(name,fn);}
  removeEventListener(name,fn){if(this.listeners.get(name)===fn)this.listeners.delete(name);}
  fire(name){this.listeners.get(name)?.({target:this});}
  connect(value){this.isConnected=value;for(const child of this.children)child.connect(value);}
  append(...children){for(const child of children){this.children.push(child);child.connect(this.isConnected);}}
  replaceChildren(...children){for(const child of this.children)child.connect(false);this.children=[];this.append(...children);}
 }
 const document=new Surface('document'),body=new Surface('body'),view=new Surface('window');
 body.connect(true);document.hidden=false;document.defaultView=view;document.createElement=tag=>new Surface(tag);
 view.matchMedia=()=>({matches:false});view.getComputedStyle=()=>({opacity:'1',transform:'none',display:'block',visibility:'visible'});
 const animations=[],elements=new Map(['a','b'].map(id=>{
  const target=new Surface('div');target.ownerDocument=document;target.connect(true);target.dataset={nodeId:id,device:'desktop'};
  target.animate=(frames,options)=>{const a={id,frames,options,currentTime:null,paused:0,cancelled:0,pause(){this.paused++},cancel(){this.cancelled++}};animations.push(a);return a;};return[id,target];
 }));
 let rafId=0;const frames=new Map(),origRaf=globalThis.requestAnimationFrame,origCancel=globalThis.cancelAnimationFrame;
 globalThis.requestAnimationFrame=cb=>{frames.set(++rafId,cb);return rafId};globalThis.cancelAnimationFrame=id=>frames.delete(id);
 t.after(()=>{if(origRaf===undefined)delete globalThis.requestAnimationFrame;else globalThis.requestAnimationFrame=origRaf;if(origCancel===undefined)delete globalThis.cancelAnimationFrame;else globalThis.cancelAnimationFrame=origCancel;});
 let current=fixture(),reduced=false,before=0,locked=false,key='tenant-a';const applied=[];
 const panel=createSharedMotionTimeline({document,getContext:()=>({page:current,selection:{ids:['b','a']},device:'desktop',scopeKey:key}),getElement:id=>elements.get(id),prefersReducedMotion:()=>reduced,onBeforePreview:()=>before++,canEditNode:id=>!locked||id==='a',onApplyRetiming(actions){applied.push(actions);current=structuredClone(current);for(const action of actions){const {nodeId,device,value}=action.payload;current.nodes[nodeId].metadata=patchMotionKeyframes(current.nodes[nodeId],device,value);}return true}});
 body.append(panel.element);await new Promise(r=>queueMicrotask(r));
 const walk=(el,fn,out=[])=>{if(fn(el))out.push(el);for(const child of el.children)walk(child,fn,out);return out;},one=(key,value)=>walk(panel.element,el=>el.dataset[key]===value)[0];
 const play=one('sharedMotionAction','play'),pause=one('sharedMotionAction','pause'),stop=one('sharedMotionAction','stop'),seek=one('sharedMotionSeek','1'),zoom=one('sharedMotionZoom','1'),marker=one('sharedMotionMarker','1'),tracks=one('sharedMotionTracks','1');
 assert.equal(play.disabled,false);assert.equal(seek.max,'800');assert.equal(seek.attrs['aria-label'],'Közös lejátszási pozíció');assert.deepEqual(walk(panel.element,e=>Boolean(e.dataset.sharedMotionTrack)).map(e=>e.dataset.sharedMotionTrack),['a','b']);
 assert.equal(animations.length,0);assert.deepEqual(zoom.children.map(option=>option.value),['1','2','4','8']);zoom.value='8';zoom.fire('change');assert.equal(tracks.style.width,'2000px');assert.equal(tracks.style.maxWidth,'none');zoom.value='99';zoom.fire('change');assert.equal(tracks.style.width,'250px');
 const chosen=marker.children.find(option=>option.textContent.includes('Name a · 35% · 360 ms'));assert.ok(chosen);
 marker.value=chosen.value;marker.fire('change');assert.equal(before,1);assert.deepEqual(animations.map(a=>[a.currentTime,a.paused,a.options.fill]),[[360,1,'none'],[360,1,'none']]);assert.equal(seek.value,'360');assert.equal(pause.textContent,'Folytatás');assert.equal(marker.value,'');
 pause.fire('click');assert.equal(frames.size,1);pause.fire('click');assert.equal(frames.size,0);
 stop.fire('click');assert.equal(seek.value,'0');assert.ok(animations.every(a=>a.cancelled===1));assert.equal(stop.disabled,true);
 play.fire('click');assert.equal(frames.size,1);document.hidden=true;document.fire('visibilitychange');assert.equal(play.disabled,true);assert.equal(frames.size,0);document.hidden=false;document.fire('visibilitychange');assert.equal(play.disabled,false);
 reduced=true;panel.refresh();assert.equal(play.disabled,true);assert.equal(seek.disabled,true);reduced=false;panel.refresh();
 seek.value='300';seek.fire('input');assert.equal(seek.value,'300');current=fixture();pause.fire('click');assert.ok(animations.slice(-2).every(a=>a.cancelled===1),'same logical IDs on a different page object cannot continue');
 panel.refresh();
 const apply=one('sharedMotionRetimeAction','apply'),cancel=one('sharedMotionRetimeAction','cancel');
 const field=(id,type)=>walk(walk(panel.element,e=>e.dataset.sharedMotionTrack===id)[0],e=>e.dataset[type]==='1')[0];
 let first=field('a','sharedMotionRetimeSlider'),second=field('b','sharedMotionRetimeNumber');
 assert.equal(first.disabled,false);assert.equal(first.min,'1');assert.equal(first.max,'99');
 first.value='45';first.fire('input');second.value='65';second.fire('change');
 assert.equal(play.disabled,true);assert.equal(apply.disabled,false);assert.equal(current.nodes.a.metadata.motionKeyframes.desktop.frames[1].offset,35);
 cancel.fire('click');assert.equal(first.value,'35');assert.equal(second.value,'35');assert.deepEqual(applied,[]);
 first.value='45';first.fire('input');second.value='65';second.fire('change');locked=true;apply.fire('click');assert.deepEqual(applied,[]);
 locked=false;apply.fire('click');assert.equal(applied.length,1);assert.deepEqual(applied[0].map(a=>[a.payload.nodeId,a.payload.value.frames[1].offset]),[['a',45],['b',65]]);
 assert.equal(current.nodes.a.metadata.motionKeyframes.desktop.frames[1].offset,45);assert.equal(current.nodes.b.metadata.motionKeyframes.desktop.frames[1].offset,65);assert.equal(play.disabled,false);
 const propose=one('sharedMotionSequenceAction','preview'),seqApply=one('sharedMotionSequenceAction','apply'),seqCancel=one('sharedMotionSequenceAction','cancel'),gap=one('sharedMotionSequenceGap','1'),sequenceRows=one('sharedMotionSequenceRows','1');
 gap.value='80';gap.fire('input');propose.fire('click');assert.equal(seqApply.disabled,false);assert.equal(play.disabled,true);
 assert.match(sequenceRows.children[1].textContent,/830 ms/);assert.equal(current.nodes.b.metadata.motionKeyframes.desktop.delay,0);assert.equal(applied.length,1);
 seqCancel.fire('click');assert.equal(play.disabled,false);assert.equal(sequenceRows.children.length,0);
 propose.fire('click');locked=true;seqApply.fire('click');assert.equal(applied.length,1);locked=false;seqApply.fire('click');assert.equal(applied.length,2);
 assert.equal(current.nodes.b.metadata.motionKeyframes.desktop.delay,830);assert.equal(current.nodes.b.metadata.motionKeyframes.desktop.frames[1].offset,65);

 first=field('a','sharedMotionRetimeSlider');first.value='50';first.fire('input');key='tenant-b';apply.fire('click');assert.equal(applied.length,2,'same logical IDs on another account cannot apply stale row');
 panel.dispose();assert.equal(document.listeners.has('visibilitychange'),false);assert.equal(view.listeners.has('pagehide'),false);assert.equal(frames.size,0);
});

test('repeat-aware shared timeline exposes absolute forward/reverse markers and the full finite duration',()=>{
 const page=fixture(),value={...timeline(500,150),playback:{iterations:3,direction:'alternate'}};
 value.frames[0].segment={easing:'ease-in'};
 page.nodes.a.metadata=patchMotionKeyframes(page.nodes.a,'desktop',value);
 const before=structuredClone(page),plan=derive(page),row=plan.rows[0];
 assert.equal(plan.duration,1650);assert.equal(row.end,1650);
 assert.deepEqual(row.markers.map(m=>[m.offset,m.time,m.iteration]),[[0,150,1],[35,325,1],[100,650,2],[35,975,2],[0,1150,3],[35,1325,3],[100,1650,3]]);
 assert.equal(new Set(row.markers.map(m=>m.time)).size,row.markers.length);
 const h=clockHarness();
 assert.equal(h.controller.start(plan,h.getElement,{time:975,play:false}),true);
 assert.equal(h.animations[0].currentTime,975);assert.equal(h.animations[1].currentTime,975);
 h.controller.togglePause();h.advance(1000);
 assert.equal(h.controller.snapshot().mode,'ended');assert.equal(h.controller.snapshot().time,1650);
 assert.ok(h.animations.every(a=>a.cancelled===1));assert.deepEqual(page,before);
});

test('shared multi-node marker seek derives exact updated authored offset without writing the other row',async()=>{
 const {retimeMotionFrame}=await import('../core/motion-keyframes.js');
 const page=fixture(),before=structuredClone(page),original=page.nodes.a.metadata.motionKeyframes.desktop;
 page.nodes.a.metadata=patchMotionKeyframes(page.nodes.a,'desktop',retimeMotionFrame(original,1,65));
 const plan=derive(page),row=plan.rows.find(row=>row.id==='a');
 assert.deepEqual(row.markers,[{offset:0,time:150},{offset:65,time:540},{offset:100,time:750}]);
 assert.deepEqual(page.nodes.b,before.nodes.b);assert.equal(before.nodes.a.metadata.motionKeyframes.desktop.frames[1].offset,35);
 const h=clockHarness();assert.equal(h.controller.start(plan,h.getElement,{time:540,play:false}),true);
 assert.deepEqual(h.animations.map(a=>a.currentTime),[540,540]);h.controller.stop();
});

test('finite on-load sequence plans exact effective durations, row order and gap without modifying content or other scopes',async()=>{
 const {planSharedMotionSequence}=await import('../core/shared-motion-timeline.js');
 const page=fixture();page.nodes.a.metadata=patchMotionKeyframes(page.nodes.a,'desktop',{...timeline(600,150),playback:{iterations:1,direction:'normal',speed:2}});const model=derive(page,['b','a'],'mobile'),context={page,selection:{ids:['b','a']},device:'mobile'},before=structuredClone(page);
 const result=planSharedMotionSequence(model,context,80,{canEditNode:()=>true});
 assert.equal(result.reason,'');assert.deepEqual(result.rows.map(r=>[r.id,r.start,r.end]),[['a',150,450],['b',530,1330]]);assert.deepEqual(result.actions.map(a=>[a.payload.nodeId,a.payload.device,a.payload.value.delay]),[['b','mobile',530]]);
 assert.deepEqual(result.actions[0].payload.value.frames,page.nodes.b.metadata.motionKeyframes.desktop.frames);assert.deepEqual(page,before);
 for(const gap of [-1,201,.5,NaN])assert.ok(planSharedMotionSequence(model,context,gap,{canEditNode:()=>true}).reason);
 assert.ok(planSharedMotionSequence(model,context,80,{canEditNode:id=>id==='b'}).reason);
 assert.ok(planSharedMotionSequence(model,{...context,device:'desktop'},80,{canEditNode:()=>true}).reason);
 const changed=structuredClone(page);changed.nodes.a.metadata.motionKeyframes.desktop.delay=200;assert.ok(planSharedMotionSequence(model,{...context,page:changed},80,{canEditNode:()=>true}).reason);
 const all=derive(page,['a','b','c'],'mobile');assert.match(planSharedMotionSequence(all,{page,selection:{ids:['a','b','c']},device:'mobile'},200,{canEditNode:()=>true}).reason,/1000 ms/);
 const mixed=fixture();mixed.nodes.b.metadata.motionKeyframes.desktop.trigger='in-view';const mixedModel=derive(mixed);assert.match(planSharedMotionSequence(mixedModel,{page:mixed,selection:{ids:['a','b']},device:'desktop'},0,{canEditNode:()=>true}).reason,/triggere/);
});

test('causal chain planning is explicit device scoped, rejects unsafe references and remaps page copies without changing timelines',async()=>{
 const {planSharedMotionChain}=await import('../core/shared-motion-timeline.js');
 const {patchPageMotionChain,resolvePageMotionChain,remapPageMotionChains,validatePageMotionKeyframes}=await import('../core/motion-keyframes.js');
 const page=fixture(),model=derive(page,['b','a'],'mobile'),context={page,selection:{ids:['b','a']},device:'mobile'};
 const proposal=planSharedMotionChain(model,context,{canEditNode:()=>true});assert.deepEqual(proposal.ids,['a','b']);
 assert.equal(planSharedMotionChain(model,context,{canEditNode:id=>id==='a'}).reason.length>0,true);
 page.metadata=patchPageMotionChain(page,'mobile',proposal.ids);validatePageMotionKeyframes(page);
 assert.deepEqual(resolvePageMotionChain(page,'desktop'),{ids:[],valid:true});assert.deepEqual(resolvePageMotionChain(page,'mobile'),{ids:['a','b'],valid:true});
 assert.equal(planSharedMotionChain(model,context,{canEditNode:()=>true}).already,true);
 assert.deepEqual(remapPageMotionChains(page,new Map([['a','a2'],['b','b2']])),{version:1,mobile:['a2','b2']});
 assert.throws(()=>remapPageMotionChains(page,new Map([['a','a2']])),/másolható/);
 for(const ids of [['a','a'],['a','missing'],['a','root'],['a'],['a','group'],['a','b','c','a']])assert.throws(()=>patchPageMotionChain(page,'mobile',ids));
 const broken=structuredClone(page);delete broken.nodes.b;assert.throws(()=>validatePageMotionKeyframes(broken));assert.equal(resolvePageMotionChain(broken,'mobile').valid,false);
 const mixed=structuredClone(page);mixed.nodes.b.metadata.motionKeyframes.desktop.trigger='in-view';assert.throws(()=>validatePageMotionKeyframes(mixed));
 assert.deepEqual(patchPageMotionChain(page,'mobile',null),{});
 const before=structuredClone(page.nodes);patchPageMotionChain(page,'desktop',['a','b']);assert.deepEqual(page.nodes,before);
});

test('manual causal preview plays sequentially on actual fulfillment and never advances when cancelled or stale',async()=>{
 const {createMotionChainPreview}=await import('../core/shared-motion-timeline.js');const page=fixture(),rows=derive(page).rows;
 let allowed=true;const elements=new Map(rows.map(row=>[row.id,{isConnected:true,id:row.id}])),starts=[],ends=[];
 const playTrack=(el)=>{let resolve,reject;const finished=new Promise((yes,no)=>{resolve=yes;reject=no;});starts.push(el.id);ends.push({resolve,reject});return {finished,cancel(){reject(new Error('cancel'));}}};
 const preview=createMotionChainPreview({canRun:()=>allowed,playTrack});
 assert.equal(preview.start(rows,id=>elements.get(id)),true);assert.deepEqual(starts,['a']);ends[0].resolve();await Promise.resolve();assert.deepEqual(starts,['a','b']);ends[1].resolve();await Promise.resolve();assert.equal(preview.active,false);
 preview.start(rows,id=>elements.get(id));preview.stop();await Promise.resolve();assert.deepEqual(starts,['a','b','a']);
 preview.start(rows,id=>elements.get(id));allowed=false;ends[3].resolve();await Promise.resolve();assert.equal(preview.active,false);assert.deepEqual(starts,['a','b','a','a']);
});

test('shared filter lanes refuse absolute delay without throwing and retain a causal safe alternative',async()=>{
 const {planSharedMotionSequence,planSharedMotionChain}=await import('../core/shared-motion-timeline.js');const {getMotionTimelinePreset}=await import('../core/motion-keyframes.js');
 const page=fixture();page.nodes.a.metadata=patchMotionKeyframes(page.nodes.a,'desktop',timeline(600,0));page.nodes.b.type='icon';page.nodes.b.metadata=patchMotionKeyframes(page.nodes.b,'desktop',getMotionTimelinePreset('glow-pulse'));
 const model=derive(page),context={page,selection:{ids:['a','b']},device:'desktop'},before=structuredClone(page);
 assert.deepEqual(model.rows[1].activeTracks,['Képi effekt · px']);const sequence=planSharedMotionSequence(model,context,0,{canEditNode:()=>true});assert.deepEqual(sequence.actions,[]);assert.match(sequence.reason,/nem késleltethető/);
 assert.equal(planSharedMotionChain(model,context,{canEditNode:()=>true}).reason,'');assert.deepEqual(page,before);
});
