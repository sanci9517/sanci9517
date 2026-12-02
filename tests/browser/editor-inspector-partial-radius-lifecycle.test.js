import {capabilityFixtureProps} from './helpers/editor-capability-fixture.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {NODE_TYPES,createDocument} from '../../public/editor-v2/core/schema.js?v=20261202-editor-widgets-v1';
import {createEditorState,activePage} from '../../public/editor-v2/core/state.js?v=20261202-editor-widgets-v1';
import {execute} from '../../public/editor-v2/core/commands.js?v=20261202-editor-widgets-v1';
import {getElementCapability} from '../../public/editor-v2/core/capability-matrix.js?v=20261202-editor-widgets-v1';
import {plainTextToRichText} from '../../public/editor-v2/core/richtext-engine.js?v=20261202-editor-widgets-v1';

const publicDir=resolve(import.meta.dirname,'../../public');
const editablePartialTypeCount=Object.values(NODE_TYPES).filter(type=>type!==NODE_TYPES.ROOT&&getElementCapability(type).status==='PARTIAL').length;

test('all PARTIAL types preserve mobile all-corner radius through Save, Publish and inheritance reset',async t=>{
  const model=createEditorState(createDocument());
  const page=activePage(model),pageId=page.id,rootId=page.rootId;
  const nodes=[{type:NODE_TYPES.ROOT,id:rootId}];
  const authoredTypes=new Set(['heading','text','richtext','link','button']);
  for(const type of Object.values(NODE_TYPES)){
    if(type===NODE_TYPES.ROOT||getElementCapability(type).status!=='PARTIAL')continue;
    execute(model,{type:'element.add',payload:{type,parentId:rootId,props:capabilityFixtureProps(type),authored:authoredTypes.has(type)}});
    const id=model.selection.primaryId;
    if(type==='richtext')execute(model,{type:'richtext.content.set',payload:{nodeId:id,document:plainTextToRichText('Lekerekítés próba')}});
    else if(authoredTypes.has(type))execute(model,{type:'element.content.set',payload:{nodeId:id,content:'Lekerekítés próba'}});
    if(type==='button'||type==='link')execute(model,{type:'content.properties.set',payload:{nodeId:id,patch:{href:'https://example.com'}}});
    nodes.push({type,id});
  }
  let draft=structuredClone(model.document),published=structuredClone(draft),version=1;
  const editableNodes=nodes.filter(({type})=>type!=='root');
  assert.equal(editableNodes.length,editablePartialTypeCount,'fixture includes all editable non-root PARTIAL types');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'inspector-partial-radius',title:'Inspector radius fixture',content:draft,revision:version,isPublished:false}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'inspector-partial-radius',title:'Inspector radius fixture',description:'',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Inspector test'}});
    const file=resolve(publicDir,'.'+(url.pathname==='/p/test'?'/visual-page.html':url.pathname));
    if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const editor=await browser.newPage({viewport:{width:1366,height:900}});
  const viewer=await browser.newPage({viewport:{width:1366,height:900}});
  editor.setDefaultTimeout(30000);
  const errors=[];editor.on('pageerror',error=>errors.push(error.message));
  await editor.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
  await viewer.goto(`http://127.0.0.1:${server.address().port}/p/test`);
  if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
  const inspector=editor.locator('#inspectorBody');
  const publicNode=id=>viewer.locator(`.visual-editor-node[data-node-id="${id}"]`);

  await editor.locator('.canvas-device-btn[data-device="mobile"]').click();
  await viewer.setViewportSize({width:390,height:900});
  await viewer.reload();
  const mobileBaseline=Object.fromEntries(await Promise.all(editableNodes.map(async({id})=>[id,await publicNode(id).evaluate(el=>getComputedStyle(el).borderTopLeftRadius)])));
  const values=editableNodes.map((_,index)=>String(8+(index%5)*2));
  for(const [index,{type,id}] of editableNodes.entries()){
    const canvasNode=editor.locator(`.node[data-node-id="${id}"]`);
    await canvasNode.evaluate(el=>el.click());
    await editor.locator('.inspector-tabs button').first().click();
    const field=inspector.locator('[data-property-id="radius.all"]');
    assert.equal(await field.getAttribute('data-property-command'),'responsive.set',`${type}: all-corner radius command`);
    assert.equal(await field.getAttribute('data-property-key'),'borderRadius',`${type}: all-corner radius model key`);
    const group=field.locator('xpath=ancestor::section[1]'),title=group.locator(':scope > .inspector-group-title');
    if(await title.getAttribute('aria-expanded')==='false')await title.click();
    const input=field.locator('.dimension-controls input[type="number"]');
    await input.fill(values[index]);await input.press('Tab');
    assert.equal(await canvasNode.evaluate(el=>getComputedStyle(el).borderTopLeftRadius),`${values[index]}px`,`${type}: mobile radius edit reaches Canvas`);
  }
  await editor.locator('#save').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
  for(const [index,{type,id}] of editableNodes.entries()){
    assert.equal(draft.pages[pageId].nodes[id].responsive.mobile.borderRadius,`${values[index]}px`,`${type}: Save stores mobile all-corner radius`);
    assert.equal(published.pages[pageId].nodes[id].responsive.mobile?.borderRadius,undefined,`${type}: Save leaves mobile radius unpublished`);
  }
  await viewer.reload();
  for(const {type,id} of editableNodes)assert.equal(await publicNode(id).evaluate(el=>getComputedStyle(el).borderTopLeftRadius),mobileBaseline[id],`${type}: draft Save leaves public mobile radius unchanged`);
  await editor.reload({waitUntil:'domcontentloaded'});
  await editor.locator('.canvas-device-btn[data-device="mobile"]').click();
  for(const [index,{type,id}] of editableNodes.entries()){
    await editor.locator(`.node[data-node-id="${id}"]`).evaluate(el=>el.click());
    await editor.locator('.inspector-tabs button').first().click();
    assert.equal(await inspector.locator('[data-property-id="radius.all"] input[type="number"]').inputValue(),values[index],`${type}: radius survives Editor reload`);
  }
  await editor.locator('#publish').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
  await viewer.reload();
  for(const [index,{type,id}] of editableNodes.entries())assert.equal(await publicNode(id).evaluate(el=>getComputedStyle(el).borderTopLeftRadius),`${values[index]}px`,`${type}: explicit Publish applies mobile radius`);

  await viewer.setViewportSize({width:1366,height:900});
  await viewer.reload();
  const desktopBaseline=Object.fromEntries(await Promise.all(editableNodes.map(async({id})=>[id,await publicNode(id).evaluate(el=>getComputedStyle(el).borderTopLeftRadius)])));
  await editor.locator('.canvas-device-btn[data-device="desktop"]').click();
  const desktopCanvasBaseline={};
  for(const {id} of editableNodes){
    const canvasNode=editor.locator(`.node[data-node-id="${id}"]`);
    await canvasNode.evaluate(el=>el.click());
    desktopCanvasBaseline[id]=await canvasNode.evaluate(el=>getComputedStyle(el).borderTopLeftRadius);
  }
  await editor.locator('.canvas-device-btn[data-device="mobile"]').click();
  await viewer.setViewportSize({width:390,height:900});
  await viewer.reload();
  for(const {type,id} of editableNodes){
    const canvasNode=editor.locator(`.node[data-node-id="${id}"]`);
    await canvasNode.evaluate(el=>el.click());
    await editor.locator('.inspector-tabs button').first().click();
    const field=inspector.locator('[data-property-id="radius.all"]');
    const group=field.locator('xpath=ancestor::section[1]'),title=group.locator(':scope > .inspector-group-title');
    if(await title.getAttribute('aria-expanded')==='false')await title.click();
    const reset=group.locator('.property-reset[data-property-key="borderRadius"]');
    assert.equal(await reset.count(),1,`${type}: mobile radius inheritance reset exists`);
    await reset.click();
    assert.equal(await canvasNode.evaluate(el=>getComputedStyle(el).borderTopLeftRadius),desktopCanvasBaseline[id],`${type}: reset restores inherited desktop Canvas radius`);
  }
  await editor.locator('#save').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
  for(const {type,id} of editableNodes){
    assert.equal(draft.pages[pageId].nodes[id].responsive.mobile.borderRadius,undefined,`${type}: reset Save removes mobile radius override`);
    assert.equal(published.pages[pageId].nodes[id].responsive.mobile.borderRadius,`${values[editableNodes.findIndex(node=>node.id===id)]}px`,`${type}: reset Save preserves public mobile radius`);
  }
  await viewer.reload();
  for(const [index,{type,id}] of editableNodes.entries())assert.equal(await publicNode(id).evaluate(el=>getComputedStyle(el).borderTopLeftRadius),`${values[index]}px`,`${type}: radius reset Save leaves public mobile CSS unchanged`);
  await editor.locator('#publish').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
  await viewer.reload();
  for(const {type,id} of editableNodes){
    assert.equal(await publicNode(id).evaluate(el=>getComputedStyle(el).borderTopLeftRadius),desktopBaseline[id],`${type}: reset Publish restores desktop radius on mobile`);
    assert.equal(published.pages[pageId].nodes[id].responsive.mobile.borderRadius,undefined,`${type}: reset Publish removes public mobile radius override`);
  }
  await viewer.setViewportSize({width:1366,height:900});
  await viewer.reload();
  for(const {type,id} of editableNodes)assert.equal(await publicNode(id).evaluate(el=>getComputedStyle(el).borderTopLeftRadius),desktopBaseline[id],`${type}: mobile reset Publish preserves desktop radius`);

  // Repeat the complete lifecycle for the four independent corner fields.
  const individualCorners=[
    {id:'radius.topLeft',key:'borderTopLeftRadius',css:'borderTopLeftRadius'},
    {id:'radius.topRight',key:'borderTopRightRadius',css:'borderTopRightRadius'},
    {id:'radius.bottomRight',key:'borderBottomRightRadius',css:'borderBottomRightRadius'},
    {id:'radius.bottomLeft',key:'borderBottomLeftRadius',css:'borderBottomLeftRadius'}
  ];
  const readCorners=el=>{const css=getComputedStyle(el);return{borderTopLeftRadius:css.borderTopLeftRadius,borderTopRightRadius:css.borderTopRightRadius,borderBottomRightRadius:css.borderBottomRightRadius,borderBottomLeftRadius:css.borderBottomLeftRadius}};
  const desktopPublicCorners=Object.fromEntries(await Promise.all(editableNodes.map(async({id})=>[id,await publicNode(id).evaluate(readCorners)])));
  await viewer.setViewportSize({width:390,height:900});
  await viewer.reload();
  const mobileCornerBaseline=Object.fromEntries(await Promise.all(editableNodes.map(async({id})=>[id,await publicNode(id).evaluate(readCorners)])));
  const cornerValues=Object.fromEntries(editableNodes.map(({id},index)=>[id,individualCorners.map((_,cornerIndex)=>String(4+((index+cornerIndex*2)%7)*2))]));
  for(const {type,id} of editableNodes){
    const canvasNode=editor.locator(`.node[data-node-id="${id}"]`);
    await canvasNode.evaluate(el=>el.click());
    await editor.locator('.inspector-tabs button').first().click();
    const group=inspector.locator('.inspector-group').filter({hasText:'Lekerekítés'});
    const title=group.locator(':scope > .inspector-group-title');
    if(await title.getAttribute('aria-expanded')==='false')await title.click();
    for(const [cornerIndex,property] of individualCorners.entries()){
      const field=inspector.locator(`[data-property-id="${property.id}"]`);
      assert.equal(await field.getAttribute('data-property-command'),'responsive.set',`${type}/${property.id}: responsive command`);
      assert.equal(await field.getAttribute('data-property-key'),property.key,`${type}/${property.id}: Page Model key`);
      const input=field.locator('.dimension-controls input[type="number"]');
      await input.fill(cornerValues[id][cornerIndex]);await input.press('Tab');
      assert.equal(await canvasNode.evaluate((el,key)=>getComputedStyle(el)[key],property.css),`${cornerValues[id][cornerIndex]}px`,`${type}/${property.id}: mobile corner reaches Canvas`);
    }
  }
  await editor.locator('#save').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
  for(const {type,id} of editableNodes){
    for(const [cornerIndex,property] of individualCorners.entries()){
      assert.equal(draft.pages[pageId].nodes[id].responsive.mobile[property.key],`${cornerValues[id][cornerIndex]}px`,`${type}/${property.id}: Save stores mobile corner`);
      assert.equal(published.pages[pageId].nodes[id].responsive.mobile?.[property.key],undefined,`${type}/${property.id}: Save remains draft-only`);
    }
  }
  await viewer.reload();
  for(const {type,id} of editableNodes)assert.deepEqual(await publicNode(id).evaluate(readCorners),mobileCornerBaseline[id],`${type}: draft Save preserves public mobile corners`);
  await editor.reload({waitUntil:'domcontentloaded'});
  await editor.locator('.canvas-device-btn[data-device="mobile"]').click();
  for(const {type,id} of editableNodes){
    await editor.locator(`.node[data-node-id="${id}"]`).evaluate(el=>el.click());
    await editor.locator('.inspector-tabs button').first().click();
    for(const [cornerIndex,property] of individualCorners.entries())assert.equal(await inspector.locator(`[data-property-id="${property.id}"] input[type="number"]`).inputValue(),cornerValues[id][cornerIndex],`${type}/${property.id}: Editor reload restores corner`);
  }
  await editor.locator('#publish').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
  await viewer.reload();
  for(const {type,id} of editableNodes){
    const expected=Object.fromEntries(individualCorners.map(({css},index)=>[css,`${cornerValues[id][index]}px`]));
    assert.deepEqual(await publicNode(id).evaluate(readCorners),expected,`${type}: explicit Publish applies all four mobile corners`);
  }
  await viewer.setViewportSize({width:1366,height:900});
  await viewer.reload();
  for(const {type,id} of editableNodes)assert.deepEqual(await publicNode(id).evaluate(readCorners),desktopPublicCorners[id],`${type}: mobile Publish preserves desktop corner CSS`);
  await editor.locator('.canvas-device-btn[data-device="desktop"]').click();
  const resetDesktopCanvas=Object.fromEntries(await Promise.all(editableNodes.map(async({id})=>[id,await editor.locator(`.node[data-node-id="${id}"]`).evaluate(readCorners)])));
  await editor.locator('.canvas-device-btn[data-device="mobile"]').click();
  await viewer.setViewportSize({width:390,height:900});
  await viewer.reload();
  for(const {type,id} of editableNodes){
    const canvasNode=editor.locator(`.node[data-node-id="${id}"]`);
    await canvasNode.evaluate(el=>el.click());
    await editor.locator('.inspector-tabs button').first().click();
    const group=inspector.locator('.inspector-group').filter({hasText:'Lekerekítés'});
    const title=group.locator(':scope > .inspector-group-title');
    if(await title.getAttribute('aria-expanded')==='false')await title.click();
    for(const property of individualCorners){
      const reset=group.locator(`.property-reset[data-property-key="${property.key}"]`);
      assert.equal(await reset.count(),1,`${type}/${property.id}: mobile inheritance reset exists`);
      assert.equal(await reset.getAttribute('data-property-command'),'responsive.set',`${type}/${property.id}: reset uses responsive command`);
      await reset.click();
    }
    assert.deepEqual(await canvasNode.evaluate(readCorners),resetDesktopCanvas[id],`${type}: corner reset restores desktop Canvas values`);
  }
  await editor.locator('#save').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
  for(const {type,id} of editableNodes)for(const [cornerIndex,property] of individualCorners.entries()){
    assert.equal(draft.pages[pageId].nodes[id].responsive.mobile[property.key],undefined,`${type}/${property.id}: reset Save removes draft override`);
    assert.equal(published.pages[pageId].nodes[id].responsive.mobile[property.key],`${cornerValues[id][cornerIndex]}px`,`${type}/${property.id}: reset Save retains public override`);
  }
  await viewer.reload();
  for(const {type,id} of editableNodes){
    const expected=Object.fromEntries(individualCorners.map(({css},index)=>[css,`${cornerValues[id][index]}px`]));
    assert.deepEqual(await publicNode(id).evaluate(readCorners),expected,`${type}: reset Save leaves mobile public corners in place`);
  }
  await editor.locator('#publish').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
  await viewer.reload();
  for(const {type,id} of editableNodes){
    assert.deepEqual(await publicNode(id).evaluate(readCorners),desktopPublicCorners[id],`${type}: reset Publish restores inherited public corners`);
    for(const property of individualCorners)assert.equal(published.pages[pageId].nodes[id].responsive.mobile[property.key],undefined,`${type}/${property.id}: reset Publish removes public override`);
  }
  await viewer.setViewportSize({width:1366,height:900});
  await viewer.reload();
  for(const {type,id} of editableNodes)assert.deepEqual(await publicNode(id).evaluate(readCorners),desktopPublicCorners[id],`${type}: mobile reset Publish preserves desktop public corners`);

  // The complete radius group has five independent responsive routes. Cover
  // tablet across every PARTIAL type, including the composed all+corner CSS,
  // draft/reload/Publish separation, mobile inheritance, and tablet reset.
  const tabletAllValues=editableNodes.map((_,index)=>`${14+(index%5)*2}px`);
  const tabletCornerValues=Object.fromEntries(editableNodes.map(({id},index)=>[
    id,individualCorners.map((_,cornerIndex)=>`${6+((index+cornerIndex*3)%6)*2}px`)
  ]));
  await editor.locator('.canvas-device-btn[data-device="desktop"]').click();
  const tabletDesktopCanvas=Object.fromEntries(await Promise.all(editableNodes.map(async({id})=>[
    id,await editor.locator(`.node[data-node-id="${id}"]`).evaluate(readCorners)
  ])));
  await editor.locator('.canvas-device-btn[data-device="tablet"]').click();
  await viewer.setViewportSize({width:768,height:900});await viewer.reload();
  const tabletCornerBaseline=Object.fromEntries(await Promise.all(editableNodes.map(async({id})=>[id,await publicNode(id).evaluate(readCorners)])));
  for(const [index,{type,id}] of editableNodes.entries()){
    const canvasNode=editor.locator(`.node[data-node-id="${id}"]`);
    await canvasNode.evaluate(el=>el.click());await editor.locator('.inspector-tabs button').first().click();
    const group=inspector.locator('.inspector-group').filter({hasText:'Lekerekítés'}),title=group.locator(':scope > .inspector-group-title');
    if(await title.getAttribute('aria-expanded')==='false')await title.click();
    const all=inspector.locator('[data-property-id="radius.all"]');
    assert.equal(await all.getAttribute('data-property-command'),'responsive.set',`${type}: tablet all-corner radius uses responsive command`);
    assert.equal(await all.getAttribute('data-property-key'),'borderRadius',`${type}: tablet all-corner radius uses the Page Model key`);
    const allInput=all.locator('.dimension-controls input[type="number"]');
    await allInput.fill(tabletAllValues[index].slice(0,-2));await allInput.press('Tab');
    for(const [cornerIndex,property] of individualCorners.entries()){
      const field=inspector.locator(`[data-property-id="${property.id}"]`);
      assert.equal(await field.getAttribute('data-property-command'),'responsive.set',`${type}/${property.id}: tablet corner uses responsive command`);
      assert.equal(await field.getAttribute('data-property-key'),property.key,`${type}/${property.id}: tablet corner uses Page Model key`);
      const input=field.locator('.dimension-controls input[type="number"]');
      await input.fill(tabletCornerValues[id][cornerIndex].slice(0,-2));await input.press('Tab');
    }
    assert.deepEqual(await canvasNode.evaluate(readCorners),Object.fromEntries(individualCorners.map(({css},cornerIndex)=>[css,tabletCornerValues[id][cornerIndex]])),`${type}: tablet all+corner overrides compose in the Canvas`);
  }
  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
  for(const [index,{type,id}] of editableNodes.entries()){
    assert.equal(draft.pages[pageId].nodes[id].responsive.tablet.borderRadius,tabletAllValues[index],`${type}: tablet Save stores all-corner radius`);
    assert.equal(published.pages[pageId].nodes[id].responsive.tablet?.borderRadius,undefined,`${type}: tablet all-corner Save remains unpublished`);
    for(const [cornerIndex,property] of individualCorners.entries()){
      assert.equal(draft.pages[pageId].nodes[id].responsive.tablet[property.key],tabletCornerValues[id][cornerIndex],`${type}/${property.id}: tablet Save stores independent corner`);
      assert.equal(published.pages[pageId].nodes[id].responsive.tablet?.[property.key],undefined,`${type}/${property.id}: tablet corner Save remains unpublished`);
    }
  }
  await viewer.reload();
  for(const {type,id} of editableNodes)assert.deepEqual(await publicNode(id).evaluate(readCorners),tabletCornerBaseline[id],`${type}: draft tablet Save preserves public radius`);
  await editor.reload({waitUntil:'domcontentloaded'});await editor.locator('.canvas-device-btn[data-device="tablet"]').click();
  for(const [index,{type,id}] of editableNodes.entries()){
    await editor.locator(`.node[data-node-id="${id}"]`).evaluate(el=>el.click());await editor.locator('.inspector-tabs button').first().click();
    const radiusGroup=inspector.locator('.inspector-group').filter({hasText:'Lekerekítés'}),radiusTitle=radiusGroup.locator(':scope > .inspector-group-title');
    if(await radiusTitle.getAttribute('aria-expanded')==='false')await radiusTitle.click();
    assert.equal(await inspector.locator('[data-property-id="radius.all"] input[type="number"]').inputValue(),tabletAllValues[index].slice(0,-2),`${type}: tablet all-corner radius survives Editor reload`);
    for(const [cornerIndex,property] of individualCorners.entries())assert.equal(await inspector.locator(`[data-property-id="${property.id}"] input[type="number"]`).inputValue(),tabletCornerValues[id][cornerIndex].slice(0,-2),`${type}/${property.id}: tablet corner survives Editor reload`);
  }
  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
  await viewer.reload();
  for(const {type,id} of editableNodes){
    const expected=Object.fromEntries(individualCorners.map(({css},index)=>[css,tabletCornerValues[id][index]]));
    assert.deepEqual(await publicNode(id).evaluate(readCorners),expected,`${type}: tablet Publish renders all independent corners`);
    assert.equal(published.pages[pageId].nodes[id].responsive.tablet.borderRadius,tabletAllValues[editableNodes.findIndex(node=>node.id===id)],`${type}: tablet Publish stores all-corner radius`);
  }
  await viewer.setViewportSize({width:390,height:900});await viewer.reload();
  for(const {type,id} of editableNodes)assert.deepEqual(await publicNode(id).evaluate(readCorners),Object.fromEntries(individualCorners.map(({css},index)=>[css,tabletCornerValues[id][index]])),`${type}: mobile inherits published tablet corners`);
  await viewer.setViewportSize({width:1366,height:900});await viewer.reload();
  for(const {type,id} of editableNodes)assert.deepEqual(await publicNode(id).evaluate(readCorners),desktopPublicCorners[id],`${type}: tablet Publish preserves desktop corners`);

  await editor.locator('.canvas-device-btn[data-device="tablet"]').click();
  for(const {type,id} of editableNodes){
    const canvasNode=editor.locator(`.node[data-node-id="${id}"]`);
    await canvasNode.evaluate(el=>el.click());await editor.locator('.inspector-tabs button').first().click();
    const group=inspector.locator('.inspector-group').filter({hasText:'Lekerekítés'}),title=group.locator(':scope > .inspector-group-title');
    if(await title.getAttribute('aria-expanded')==='false')await title.click();
    for(const property of individualCorners){
      const reset=group.locator(`.property-reset[data-property-key="${property.key}"]`);
      assert.equal(await reset.count(),1,`${type}/${property.id}: tablet reset is available`);
      assert.equal(await reset.getAttribute('data-property-command'),'responsive.set',`${type}/${property.id}: tablet reset uses responsive command`);
      await reset.click();
    }
    const allReset=group.locator('.property-reset[data-property-key="borderRadius"]');
    assert.equal(await allReset.count(),1,`${type}: tablet all-corner reset is available`);
    await allReset.click();
    assert.deepEqual(await canvasNode.evaluate(readCorners),tabletDesktopCanvas[id],`${type}: resetting tablet all/corner fields restores desktop Canvas values`);
  }
  const finalTabletNode=editableNodes.at(-1);
  await editor.locator('#undo').click();
  assert.equal(await editor.locator(`.node[data-node-id="${finalTabletNode.id}"]`).evaluate(el=>getComputedStyle(el).borderBottomLeftRadius),tabletAllValues.at(-1),`${finalTabletNode.type}: Undo restores the final tablet all-corner radius reset`);
  await editor.locator('#redo').click();
  assert.deepEqual(await editor.locator(`.node[data-node-id="${finalTabletNode.id}"]`).evaluate(readCorners),tabletDesktopCanvas[finalTabletNode.id],`${finalTabletNode.type}: Redo restores desktop radius inheritance`);
  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
  for(const {type,id} of editableNodes){
    assert.equal(draft.pages[pageId].nodes[id].responsive.tablet.borderRadius,undefined,`${type}: tablet reset Save removes all-corner override`);
    assert.equal(published.pages[pageId].nodes[id].responsive.tablet.borderRadius,tabletAllValues[editableNodes.findIndex(node=>node.id===id)],`${type}: tablet reset Save preserves published all-corner value`);
    for(const property of individualCorners){
      assert.equal(draft.pages[pageId].nodes[id].responsive.tablet[property.key],undefined,`${type}/${property.id}: tablet reset Save removes override`);
      assert.equal(published.pages[pageId].nodes[id].responsive.tablet[property.key],tabletCornerValues[id][individualCorners.indexOf(property)],`${type}/${property.id}: tablet reset Save preserves published value`);
    }
  }
  await viewer.setViewportSize({width:768,height:900});await viewer.reload();
  for(const {type,id} of editableNodes)assert.deepEqual(await publicNode(id).evaluate(readCorners),Object.fromEntries(individualCorners.map(({css},index)=>[css,tabletCornerValues[id][index]])),`${type}: tablet reset Save leaves public corners unchanged`);
  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
  await viewer.reload();
  for(const {type,id} of editableNodes)assert.deepEqual(await publicNode(id).evaluate(readCorners),desktopPublicCorners[id],`${type}: tablet reset Publish restores desktop radius`);
  await viewer.setViewportSize({width:390,height:900});await viewer.reload();
  for(const {type,id} of editableNodes)assert.deepEqual(await publicNode(id).evaluate(readCorners),desktopPublicCorners[id],`${type}: tablet reset Publish restores mobile desktop inheritance`);
  assert.deepEqual(errors,[],'radius lifecycle must not produce Editor page errors');
});
