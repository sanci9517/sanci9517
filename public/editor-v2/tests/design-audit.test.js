import test from 'node:test';
import assert from 'node:assert/strict';
import {createNode,createPage} from '../core/schema.js';
import {createEditorState,activePage,markSaved} from '../core/state.js';
import {auditPageDesign,DESIGN_AUDIT_LIMITS} from '../core/design-audit.js';

const add=(page,type,overrides={},parentId=page.rootId)=>{
  const node=createNode(type,{parentId,...overrides});page.nodes[node.id]=node;page.nodes[parentId].children.push(node.id);return node;
};
const authored=(page,type,props={},extra={})=>add(page,type,{props,metadata:{contentVersion:1},...extra});
const find=(report,node,code)=>report.issues.find(issue=>issue.nodeId===node?.id&&issue.code===code);
const richText=(...blocks)=>({schemaVersion:1,type:'richtext-document',blocks});
const run=(text,link)=>({type:'text',text,marks:[],...(link?{link:{href:link}}:{})});
const heading=(level,...children)=>({type:'heading',level,children});

test('canonical effective anchor precedence, duplicate IDs and device visibility; no external probes or source URLs in reports',()=>{
  const page=createPage();
  const group=add(page,'section',{visibility:{desktop:true,tablet:true,mobile:false}});
  const target=add(page,'heading',{props:{text:'Target',level:1},accessibility:{anchorId:'legacy-target',id:'dormant-alias'}},group.id);
  const correct=authored(page,'link',{text:'Target',href:'#legacy-target'});
  const dormant=authored(page,'link',{text:'Old target',href:'#dormant-alias'});
  const encoded=authored(page,'link',{text:'Encoded',href:'#legacy%2Dtarget'});
  const external=authored(page,'link',{text:'External',href:'https://example.test/private?token=never-show#absent'});
  const reserved=authored(page,'link',{text:'Shell',href:'#page-title'});
  const top=authored(page,'link',{text:'Top',href:'#top'});
  const generated=authored(page,'link',{text:'Widget',href:'#creator-widget-generated'});
  const rich=add(page,'richtext',{props:{richText:richText({type:'paragraph',children:[run('Missing','#absent'),run('Correct','#legacy-target')]},{type:'bulleted-list',items:[[run('Also missing','#absent')]]})}});
  const dup1=add(page,'text',{accessibility:{id:'shared-id'}}),dup2=add(page,'text',{visibility:false,accessibility:{id:'shared-id'}});
  const report=auditPageDesign(page);
  assert.deepEqual(find(report,correct,'hidden-anchor-target').devices,['mobile']);
  assert.deepEqual(find(report,encoded,'hidden-anchor-target').devices,['mobile']);
  assert.ok(find(report,dormant,'missing-anchor'));assert.ok(find(report,rich,'missing-anchor'));assert.ok(find(report,rich,'hidden-anchor-target'));
  for(const node of [external,reserved,top,generated])assert.equal(find(report,node,'missing-anchor'),undefined);
  for(const node of [dup1,dup2])assert.equal(find(report,node,'duplicate-anchor').severity,'error');
  assert.ok(find(report,group,'responsive-hidden'));assert.equal(find(report,target,'responsive-hidden'),undefined);
  assert.equal(JSON.stringify(report).includes('never-show'),false);assert.equal(JSON.stringify(report).includes('dormant-alias'),false);
  assert.deepEqual(auditPageDesign(page),report);
});

test('malformed same-page anchor links are reported separately from valid missing targets',()=>{
  const page=createPage();
  const malformed=authored(page,'link',{text:'Hibás cél',href:'#rossz horgony'});
  const malformedRoute=authored(page,'link',{text:'Hibás belső útvonal cél',href:'/p/cel#rossz horgony'});
  const missing=authored(page,'link',{text:'Még nem létező cél',href:'#kesobbi-fejezet'});
  const encoded=authored(page,'link',{text:'Kódolt cél',href:'#kesobbi%2Dfejezet'});
  const report=auditPageDesign(page);
  assert.equal(find(report,malformed,'invalid-anchor-link').severity,'warning');
  assert.equal(find(report,malformed,'missing-anchor'),undefined,'malformed identifiers do not masquerade as missing valid targets');
  assert.equal(find(report,malformedRoute,'invalid-anchor-link').severity,'warning','malformed fragments on internal routes are surfaced too');
  assert.equal(find(report,missing,'missing-anchor').severity,'warning','a valid but unresolved target remains visible');
  assert.equal(find(report,encoded,'missing-anchor').severity,'warning','encoded valid IDs use the same unresolved-target check');
  assert.doesNotMatch(JSON.stringify(report),/rossz horgony/,'raw malformed hrefs are not repeated in diagnostics');
});

test('cross-page route anchors are checked against a complete tenant draft catalog without exposing URL data',()=>{
  const source=createPage({id:'source-page',name:'Forrás',slug:'forras'}),targetPage=createPage({id:'target-page',name:'Cél',slug:'cel'});
  const target=authored(targetPage,'heading',{text:'Fejezet',level:'2'},{accessibility:{id:'shared-anchor'}});
  const valid=authored(source,'link',{text:'Fejezet',href:'/p/cel?view=draft#shared-anchor'});
  const validPageOnly=authored(source,'link',{text:'Céloldal',href:'/p/cel?view=draft'});
  const missingAnchor=authored(source,'button',{text:'Hiányzó fejezet',href:'/p/cel#missing-anchor'});
  const missingPage=add(source,'richtext',{props:{richText:richText({type:'paragraph',children:[run('Másik oldal','/p/ghost?token=private#intro')]})}});
  const missingPageOnly=authored(source,'link',{text:'Hiányzó céloldal',href:'/p/ghost?token=private'});
  const catalog=[{id:source.id,slug:source.slug,title:source.name,page:source},{id:targetPage.id,slug:targetPage.slug,title:targetPage.name,page:targetPage}];
  const before=JSON.stringify([source,targetPage]),report=auditPageDesign(source,{pageCatalog:catalog});
  assert.equal(report.complete,true);
  assert.equal(find(report,valid,'missing-route-anchor'),undefined);
  assert.equal(find(report,validPageOnly,'missing-route-page'),undefined,'a canonical page-only route resolves without requiring an anchor');
  assert.ok(find(report,missingAnchor,'missing-route-anchor'));
  assert.ok(find(report,missingPage,'missing-route-page'));
  assert.ok(find(report,missingPageOnly,'missing-route-page'),'page-only routes are checked against the tenant page catalog');
  assert.equal(JSON.stringify(report).includes('token=private'),false,'private query details are not copied into diagnostics');
  assert.equal(JSON.stringify([source,targetPage]),before,'cross-page validation is read-only');
  const duplicateAnchor=authored(targetPage,'heading',{text:'Másik fejezet',level:'3'},{accessibility:{id:'shared-anchor'}});
  const ambiguousAnchor=auditPageDesign(source,{pageCatalog:catalog});
  assert.equal(find(ambiguousAnchor,valid,'ambiguous-route-anchor').severity,'error');
  assert.equal(find(auditPageDesign(targetPage),duplicateAnchor,'duplicate-anchor').severity,'error');
  const duplicate={...targetPage,id:'duplicate-page',nodes:structuredClone(targetPage.nodes)};
  const ambiguous=auditPageDesign(source,{pageCatalog:[...catalog,{id:duplicate.id,slug:targetPage.slug,title:'Duplikált útvonal',page:duplicate}]});
  assert.equal(find(ambiguous,valid,'ambiguous-route-page').severity,'error');
  const incomplete=auditPageDesign(source,{pageCatalog:catalog.slice(1)});
  assert.equal(incomplete.complete,false);
  assert.ok(incomplete.issues.some(issue=>issue.code==='route-catalog-unavailable'));
  assert.equal(incomplete.issues.some(issue=>['missing-route-anchor','missing-route-page'].includes(issue.code)),false,'an incomplete catalog cannot produce partial missing-target findings');
});

test('publication guidance, legacy media fallback and actual control names distinguish warnings from errors',()=>{
  const page=createPage(),missingAlt=authored(page,'image',{src:'https://example.test/picture.png'});
  const missingSource=authored(page,'image',{src:''});
  const decorative=authored(page,'image',{src:'https://example.test/art.png',decorative:true,alt:''});
  const legacyMissing=add(page,'image',{props:{src:'https://example.test/img.png'}});
  const legacyNumeric=add(page,'image',{props:{src:'https://example.test/img.png',alt:42}});
  const legacyDecorative=add(page,'image',{props:{src:'https://example.test/img.png',decorative:true}});
  const legacyNoSource=add(page,'image',{props:{src:'/api/admin/media?id=private'}});
  const video=add(page,'video',{props:{src:''}});
  const nameless=add(page,'link',{props:{href:'/p/example',text:''}});
  const named=add(page,'link',{props:{href:'/p/example',text:''},accessibility:{label:'Cím'}});
  const nonControl=add(page,'button',{props:{text:''}});
  const emptyLabel=authored(page,'button',{text:'',href:'/p/example'});
  const explicitH1=authored(page,'heading',{level:'1',text:'Főcím'});
  const report=auditPageDesign(page);
  assert.equal(find(report,missingAlt,'image-alt').severity,'error');
  assert.equal(find(report,missingSource,'missing-media').severity,'error');
  assert.equal(find(report,legacyMissing,'image-alt').severity,'warning');
  assert.ok(find(report,legacyNoSource,'missing-media'));assert.ok(find(report,video,'missing-media'));
  assert.equal(find(report,nameless,'missing-accessible-name').severity,'warning');
  assert.equal(find(report,emptyLabel,'publication-content').field,'text');
  for(const n of [decorative,legacyNumeric,legacyDecorative,named,nonControl,explicitH1])assert.equal(report.issues.some(issue=>issue.nodeId===n.id),false,n.type+' unexpectedly flagged');
  assert.equal(report.issues.some(issue=>issue.code==='missing-h1'),false);
});

test('heading sequence uses model reading order, Rich Text headings and per-device visibility; H1 findings are advisory',()=>{
  const page=createPage();
  const desktop=authored(page,'heading',{level:'1',text:'Asztali'},{visibility:{desktop:true,tablet:true,mobile:false}});
  const mobile=authored(page,'heading',{level:'1',text:'Mobil'},{visibility:{desktop:false,tablet:false,mobile:true}});
  const skip=add(page,'richtext',{props:{richText:richText(heading(3,run('H3')),heading(4,run('H4')))}});
  const duplicate=add(page,'heading',{props:{level:1,text:'Második H1'},visibility:{desktop:true,tablet:false,mobile:false}});
  const up=authored(page,'heading',{level:'2',text:'H2'});
  const report=auditPageDesign(page);
  assert.deepEqual(find(report,skip,'heading-order').devices,['desktop','tablet','mobile']);
  assert.deepEqual(find(report,duplicate,'multiple-h1').devices,['desktop']);
  assert.ok(!find(report,desktop,'multiple-h1')&&!find(report,mobile,'multiple-h1'));
  assert.equal(find(report,up,'heading-order'),undefined);
  assert.equal(report.issues.some(issue=>issue.code==='missing-h1'),false);
  mobile.visibility=false;
  const second=auditPageDesign(page).issues.find(issue=>issue.code==='missing-h1');
  assert.deepEqual(second.devices,['mobile']);assert.equal(second.severity,'info');assert.equal(second.nodeId,null);
});

test('typed anchor jumps use canonical admission, hidden targets warn, and empty headings are detected',()=>{
  const page=createPage();
  const target=authored(page,'heading',{text:'Target',level:'2'},{accessibility:{id:'target'},visibility:{desktop:true,tablet:true,mobile:false}});
  const source=authored(page,'button',{text:'Jump',href:''},{interactions:[{schemaVersion:1,event:'click',action:'jump-to-anchor',targetId:target.id}]});
  const invalid=authored(page,'button',{text:'Broken',href:''},{interactions:[{schemaVersion:1,event:'click',action:'jump-to-anchor',targetId:'missing-node'}]});
  const empty=add(page,'heading',{props:{text:'  ',level:3}});
  const rich=add(page,'richtext',{props:{richText:richText(heading(3,run('   ')))}});
  const report=auditPageDesign(page);
  assert.deepEqual(find(report,source,'hidden-action-target').devices,['mobile']);
  assert.equal(find(report,invalid,'invalid-page-action').severity,'error');
  assert.equal(find(report,empty,'empty-heading').severity,'warning');
  assert.equal(find(report,rich,'empty-heading').severity,'warning');
});

test('only actual model visibility and fixed minimum width/solid contrast risks are flagged',()=>{
  const page=createPage(),parent=add(page,'section',{visibility:{desktop:false,tablet:false,mobile:false}});
  const hiddenChild=add(page,'text',{style:{minWidth:'1000px',color:'#777',backgroundColor:'#888'}},parent.id);
  const min=add(page,'text',{style:{minWidth:'100px'},responsive:{desktop:{minWidth:'100px'},tablet:{minWidth:'600px'}}});
  const shrinkable=add(page,'text',{style:{width:'2000px',maxWidth:'100%'}});
  const contrast=add(page,'text',{style:{color:'#ccc',backgroundColor:'#ddd'}});
  const uncertain=add(page,'text',{style:{color:'#ccc',backgroundColor:'#ddd',backgroundImage:'url(https://example.test/asset.png)'}});
  const translucent=add(page,'text',{style:{color:'#cccc',backgroundColor:'#ddd'}});
  const report=auditPageDesign(page,{viewportWidths:{desktop:1440,tablet:768,mobile:650}});
  assert.ok(find(report,parent,'responsive-hidden'));assert.equal(report.issues.some(issue=>issue.nodeId===hiddenChild.id),false);
  assert.equal(find(report,min,'min-width-risk'),undefined);
  assert.ok(find(report,contrast,'solid-contrast-risk'));
  for(const node of [shrinkable,uncertain,translucent])assert.equal(report.issues.some(issue=>issue.nodeId===node.id),false);
  assert.deepEqual(find(auditPageDesign(page),min,'min-width-risk').devices,['mobile']);
});

test('read-only current draft and explicit dynamic/unsupported scope; no history, selection or persistence mutations',()=>{
  const page=createPage();authored(page,'heading',{text:'Heading',level:'1'});
  const dynamic=add(page,'link',{props:{text:'Dynamic',href:'#unknown'},dataBindings:{href:{source:'widget'}}});
  const state=createEditorState({...{schemaVersion:1,type:'sanci-page-document',siteId:null,activePageId:page.id,pages:{[page.id]:page},metadata:{},revision:0}});
  markSaved(state);const before=structuredClone(state);
  const report=auditPageDesign(activePage(state));
  assert.ok(find(report,dynamic,'bound-content-not-checked'));assert.equal(find(report,dynamic,'missing-anchor'),undefined);
  assert.deepEqual(state,before);
  const unsupported=add(page,'future-widget');const issue=find(auditPageDesign(page),unsupported,'unsupported-public-node');
  assert.equal(issue.severity,'error');
});

test('bounds and invalid hierarchy fail closed, never report a partial scan as complete',()=>{
  const page=createPage();
  for(let n=0;n<250;n++)add(page,'image',{props:{src:'https://example.test/image.png'}});
  const report=auditPageDesign(page);
  assert.equal(report.issues.length,DESIGN_AUDIT_LIMITS.issueRows);assert.ok(report.truncated);assert.equal(report.counts.warning,250);assert.equal(report.checkedNodeCount,250);assert.equal(report.complete,true);
  const broken=structuredClone(page);broken.nodes[broken.rootId].children.push('missing');
  const invalid=auditPageDesign(broken);assert.equal(invalid.complete,false);assert.equal(invalid.issues[0].code,'invalid-hierarchy');
  const large=createPage();add(large,'text',{props:{text:'x'.repeat(DESIGN_AUDIT_LIMITS.modelChars)}});
  const over=auditPageDesign(large);assert.equal(over.complete,false);assert.equal(over.issues[0].code,'model-too-large');
  const richPage=createPage();add(richPage,'richtext',{props:{richText:richText({type:'paragraph',children:Array.from({length:DESIGN_AUDIT_LIMITS.richTextParts+1},()=>run('x'))})}});
  const partial=auditPageDesign(richPage);assert.equal(partial.complete,false);assert.ok(partial.issues.some(issue=>issue.code==='richtext-limit'));assert.ok(!partial.issues.some(issue=>issue.code==='missing-h1'));
});

test('model audit points out device-specific non-scrollable snap axes and dense grid reading order',()=>{
  const page=createPage();
  const grid=add(page,'grid',{style:{display:'grid',gridAutoFlow:'row dense',overflow:'hidden',scrollSnapType:'x proximity'},
    responsive:{desktop:{overflowX:'auto'},tablet:{overflowX:'clip',gridAutoFlow:'row'}}});
  const report=auditPageDesign(page);
  assert.deepEqual(find(report,grid,'scroll-snap-no-scroll').devices,['tablet','mobile']);
  assert.deepEqual(find(report,grid,'dense-grid-reading-order').devices,['desktop']);
  const implicit=add(page,'container',{style:{overflowX:'visible',overflowY:'auto',scrollSnapType:'x mandatory'}});
  assert.equal(find(auditPageDesign(page),implicit,'scroll-snap-no-scroll'),undefined,'native implicit auto axis does not warn');
});

test("bound form readiness diagnostics identify the actionable layer without mutating the page",()=>{
 const page=createPage();const formId="12345678-1234-4234-8234-123456789abc";const node=authored(page,"form",{formId,formBindingVersion:1});const before=structuredClone(page);
 const run=readiness=>auditPageDesign(page,{getFormReadiness:()=>readiness});
 assert.ok(find(run(undefined),node,"form-readiness-unverified"));
 assert.ok(find(run({formStatus:"draft",currentVersion:1,publishedVersion:null}),node,"form-not-published"));
 assert.ok(find(run({formStatus:"published",currentVersion:2,publishedVersion:1}),node,"form-draft-ahead"));
 assert.equal(find(run({formStatus:"published",currentVersion:1,publishedVersion:1}),node,"form-not-published"),undefined);
 assert.deepEqual(page,before);
});


test('motion design diagnostics are responsive, bounded and do not claim measured performance',()=>{
 const page=createPage();authored(page,'heading',{text:'Cím',level:'1'});
 const parent=add(page,'section',{style:{animationName:'sanci-entry-rise'}});
 const child=add(page,'text',{props:{text:'Nested'},style:{animationName:'sanci-entry-scale'},responsive:{tablet:{animationName:'none'},mobile:{}}},parent.id);
 const rapid=add(page,'text',{props:{text:'Rapid'},metadata:{motionKeyframes:{version:1,desktop:{trigger:'on-load',duration:320,delay:0,easing:'linear',frames:[0,25,50,75,100].map((offset,i)=>({offset,opacity:i%2?0:1,x:0,y:0,scale:1,rotate:0}))}}}});
 const video=authored(page,'video',{src:'https://example.test/a.webm',autoplay:true,muted:true},{style:{height:'auto'}});
 const stable=authored(page,'video',{src:'https://example.test/b.webm',autoplay:true,muted:true},{style:{height:'280px'}});
 for(let i=0;i<8;i++)add(page,'text',{props:{text:'Motion'},style:{animationName:'sanci-entry-fade'},visibility:{desktop:false,tablet:false,mobile:true}});
 for(let i=0;i<5;i++)authored(page,'lottie',{assetId:'11111111-1111-4111-8111-111111111111',ariaLabel:'Vektor',playMode:'manual'},{visibility:{desktop:true,tablet:true,mobile:false}});
 for(let i=0;i<3;i++)authored(page,'rive',{assetId:'22222222-2222-4222-8222-222222222222',stateMachine:'MainStateMachine',ariaLabel:'Állapotgép',frameRatio:'square'},{visibility:{desktop:true,tablet:true,mobile:false}});
 const before=JSON.stringify(page),report=auditPageDesign(page);
 assert.deepEqual(find(report,child,'nested-motion-risk').devices,['desktop']);
 assert.ok(find(report,rapid,'rapid-opacity-risk'));
 assert.ok(find(report,video,'motion-layout-shift-risk'));assert.equal(find(report,stable,'motion-layout-shift-risk'),undefined);
 const budget=report.issues.find(i=>i.code==='motion-work-budget');assert.deepEqual(budget.devices,['mobile']);assert.match(budget.message,/nem teljesítménymérés/);
 const vectors=report.issues.find(i=>i.code==='lottie-render-budget');assert.deepEqual(vectors.devices,['desktop','tablet']);const riveBudget=report.issues.find(i=>i.code==='rive-render-budget');assert.deepEqual(riveBudget.devices,['desktop','tablet']);
 assert.equal(JSON.stringify(page),before);
 // Hidden descendants and a manual click-only keyframe never increase automatic work.
 const hidden=add(page,'section',{visibility:{desktop:false,tablet:false,mobile:false}});
 for(let i=0;i<20;i++)add(page,'text',{style:{animationName:'sanci-entry-rise'}},hidden.id);
 assert.deepEqual(auditPageDesign(page).issues.find(i=>i.code==='motion-work-budget').devices,['mobile']);
});

test('motion design diagnostics use authored effective speed, not only nominal duration',()=>{
 const page=createPage(),frames=[0,25,50,75,100].map((offset,i)=>({offset,opacity:i%2?0:1,x:0,y:0,scale:1,rotate:0}));
 const motion=(speed)=>({version:1,desktop:{trigger:'on-load',duration:640,delay:0,easing:'linear',playback:{iterations:1,direction:'normal',speed},frames:structuredClone(frames)}});
 const fast=add(page,'text',{props:{text:'Fast'},metadata:{motionKeyframes:motion(2)}}),slow=add(page,'text',{props:{text:'Slow'},metadata:{motionKeyframes:motion(.5)}});
 const report=auditPageDesign(page);assert.ok(find(report,fast,'rapid-opacity-risk'));assert.equal(find(report,slow,'rapid-opacity-risk'),undefined);
});


test('finite mouse-hover feedback does not count as automatic page motion',async()=>{
 const {defaultHoverMotionKeyframes}=await import('../core/motion-keyframes.js');const page=createPage();
 for(let i=0;i<20;i++)add(page,'heading',{props:{text:'Hover'},metadata:{motionKeyframes:{version:1,desktop:defaultHoverMotionKeyframes(true)}}});
 assert.equal(auditPageDesign(page).issues.some(i=>i.code==='motion-work-budget'||i.code==='rapid-opacity-risk'),false);
});

test('filter audit counts potential paint work separately and honors the explicit mobile override',async()=>{
 const {getMotionTimelinePreset}=await import('../core/motion-keyframes.js');const page=createPage();
 for(let i=0;i<2;i++)add(page,'icon',{metadata:{motionKeyframes:{version:1,desktop:getMotionTimelinePreset('glow-pulse'),mobile:i===0?null:getMotionTimelinePreset('blur-reveal')}}});
 const before=JSON.stringify(page),report=auditPageDesign(page),issue=report.issues.find(i=>i.code==='motion-filter-budget');
 assert.deepEqual(issue.devices,['tablet']);assert.match(issue.message,/nem mért teljesítményérték/);assert.equal(JSON.stringify(page),before);
});

test('paint audit shares the same possible budget between filters and passive gradient',async()=>{
 const {getMotionTimelinePreset}=await import('../core/motion-keyframes.js');const page=createPage();
 add(page,'icon',{metadata:{motionKeyframes:{version:1,desktop:getMotionTimelinePreset('glow-pulse'),mobile:null}}});
 for(let i=0;i<2;i++)add(page,'spacer',{metadata:{spacerVersion:1,motionKeyframes:{version:1,desktop:getMotionTimelinePreset('gradient-drift'),mobile:i===0?null:getMotionTimelinePreset('gradient-drift')}}});
 const before=JSON.stringify(page),issue=auditPageDesign(page).issues.find(i=>i.code==='motion-filter-budget');assert.deepEqual(issue.devices,['desktop','tablet']);assert.match(issue.message,/dekoratív festési effekt/);assert.equal(JSON.stringify(page),before);
});

test('paint audit shares the same possible budget between color, gradient and filter effects',async()=>{
 const {getMotionTimelinePreset}=await import('../core/motion-keyframes.js');const page=createPage();
 add(page,'icon',{metadata:{motionKeyframes:{version:1,desktop:getMotionTimelinePreset('glow-pulse'),mobile:null}}});
 for(const preset of ['gradient-drift','color-pulse'])add(page,'spacer',{metadata:{spacerVersion:1,motionKeyframes:{version:1,desktop:getMotionTimelinePreset(preset),mobile:preset==='gradient-drift'?null:getMotionTimelinePreset(preset)}}});
 const before=JSON.stringify(page),issue=auditPageDesign(page).issues.find(i=>i.code==='motion-filter-budget');assert.deepEqual(issue.devices,['desktop','tablet']);assert.match(issue.message,/dekoratív festési effekt/);assert.equal(JSON.stringify(page),before);
});
