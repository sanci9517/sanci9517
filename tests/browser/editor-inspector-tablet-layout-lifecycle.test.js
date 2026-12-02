import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import {createEditorState} from '../../public/editor-v2/core/state.js?v=20261202-persistent-components-v1';
import {execute} from '../../public/editor-v2/core/commands.js?v=20261202-persistent-components-v1';

test('tablet Inspector layout, sizing, spacing, and position fields save and publish independently',async t=>{
  const model=createEditorState(createDocument()),pageId=model.document.activePageId;
  const rootId=model.document.pages[pageId].rootId;
  execute(model,{type:'element.add',payload:{type:'grid',parentId:rootId}});
  const gridId=model.selection.primaryId;
  execute(model,{type:'style.set',payload:{nodeId:gridId,patch:{display:'grid',gridTemplateColumns:'repeat(2, minmax(0, 1fr))',gridTemplateRows:'repeat(2, minmax(0, 100px))'}}});
  execute(model,{type:'element.add',payload:{type:'text',parentId:gridId,props:{text:'Tablet Grid child'}}});
  const gridChildId=model.selection.primaryId;
  execute(model,{type:'element.add',payload:{type:'flex',parentId:rootId}});
  const flexId=model.selection.primaryId;
  execute(model,{type:'style.set',payload:{nodeId:flexId,patch:{display:'flex',flexDirection:'row'}}});
  execute(model,{type:'element.add',payload:{type:'text',parentId:flexId,props:{text:'Tablet Flex child'}}});
  const flexChildId=model.selection.primaryId;
  const radiusNodeIds={};
  for(const [id,label] of [['radius.all','all'],['radius.topLeft','top left'],['radius.topRight','top right'],['radius.bottomRight','bottom right'],['radius.bottomLeft','bottom left']]){
    execute(model,{type:'element.add',payload:{type:'text',parentId:rootId,props:{text:`Tablet ${label} radius`}}});
    const nodeId=model.selection.primaryId;radiusNodeIds[id]=nodeId;
    execute(model,{type:'style.set',payload:{nodeId,patch:{backgroundColor:'#e2e8f0',borderStyle:'solid',borderWidth:'1px'}}});
  }
  let draft=structuredClone(model.document),published=structuredClone(draft),revision=1;
  const posts=[],errors=[],root=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'test',title:'Test',content:draft,revision,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+revision,version:revision}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);revision++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version:revision,revisionId:'revision-'+revision}});
    }
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Test',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
    const asset=url.pathname==='/p/test'?'/visual-page.html':url.pathname,file=resolve(root,'.'+asset);
    if(!file.startsWith(root+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const base=`http://127.0.0.1:${server.address().port}`;
  const editor=await browser.newPage({viewport:{width:1366,height:900}}),publicPage=await browser.newPage({viewport:{width:1366,height:900}});
  for(const page of [editor,publicPage]){page.setDefaultTimeout(10000);page.setDefaultNavigationTimeout(15000);page.on('pageerror',error=>errors.push(error.message))}
  const canvas=id=>editor.locator(`.node[data-node-id="${id}"]`),live=id=>publicPage.locator(`[data-node-id="${id}"]`);
  const css=(page,id,key)=>page===editor?canvas(id).evaluate((el,property)=>getComputedStyle(el)[property],key):live(id).evaluate((el,property)=>getComputedStyle(el)[property],key);
  const select=async id=>{const node=canvas(id);if(!await node.evaluate(el=>el.classList.contains('selected')))await node.evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click()};
  const activate=async device=>{
    const button=editor.locator(`.canvas-device-btn[data-device="${device}"]`);
    if(!await button.evaluate(el=>el.classList.contains('active')))await button.click();
    const width={desktop:1366,tablet:768,mobile:390}[device];await publicPage.setViewportSize({width,height:900});
    await publicPage.waitForFunction(({width,ids})=>window.innerWidth===width&&ids.every(id=>document.querySelector(`[data-node-id="${id}"]`)),{width,ids:[flexChildId,gridChildId,...Object.values(radiusNodeIds)]});
  };
  const openField=async(propertyId,group,nodeId)=>{
    await select(nodeId);await editor.locator('.inspector-tabs button').first().click();
    const control=editor.locator(`[data-property-id="${propertyId}"]`);
    const groupSection=control.locator('xpath=ancestor::section[contains(@class,"inspector-group")]');
    assert.equal(await groupSection.count(),1,`${propertyId}: Inspector control belongs to a rendered group`);
    const heading=groupSection.locator('.inspector-group-title');if(await heading.getAttribute('aria-expanded')==='false')await heading.click();
    return control;
  };
  const properties=[
    {id:'flex.basis',key:'flexBasis',group:'Flex',node:flexChildId,css:'flexBasis',value:'42%',edit:async field=>{await field.locator('.dimension-controls select:not(.property-token-picker)').selectOption('%');const input=field.locator('.dimension-controls input[type="number"]');await input.fill('42');await input.press('Tab')},verify:async field=>{assert.equal(await field.locator('.dimension-controls input[type="number"]').inputValue(),'42');assert.equal(await field.locator('.dimension-controls select:not(.property-token-picker)').inputValue(),'%')}},
    {id:'flex.grow',key:'flexGrow',group:'Flex',node:flexChildId,css:'flexGrow',value:'2.5',edit:async field=>{const input=field.locator('input[type="number"]');await input.fill('2.5');await input.press('Tab')},verify:async field=>assert.equal(await field.locator('input[type="number"]').inputValue(),'2.5')},
    {id:'flex.shrink',key:'flexShrink',group:'Flex',node:flexChildId,css:'flexShrink',value:'0.5',edit:async field=>{const input=field.locator('input[type="number"]');await input.fill('0.5');await input.press('Tab')},verify:async field=>assert.equal(await field.locator('input[type="number"]').inputValue(),'0.5')},
    {id:'flex.alignSelf',key:'alignSelf',group:'Flex',node:flexChildId,css:'alignSelf',value:'center',edit:field=>field.locator('select:not(.property-token-picker)').selectOption('center'),verify:async field=>assert.equal(await field.locator('select:not(.property-token-picker)').inputValue(),'center')},
    {id:'radius.all',key:'borderRadius',group:'Lekerekítés',node:radiusNodeIds['radius.all'],css:'borderRadius',value:'20px',edit:async field=>{const input=field.locator('.dimension-controls input[type="number"]');await input.fill('20');await input.press('Tab')},verify:async field=>assert.equal(await field.locator('.dimension-controls input[type="number"]').inputValue(),'20')},
    {id:'radius.topLeft',key:'borderTopLeftRadius',group:'Lekerekítés',node:radiusNodeIds['radius.topLeft'],css:'borderTopLeftRadius',value:'12px',edit:async field=>{const input=field.locator('.dimension-controls input[type="number"]');await input.fill('12');await input.press('Tab')},verify:async field=>assert.equal(await field.locator('.dimension-controls input[type="number"]').inputValue(),'12')},
    {id:'radius.topRight',key:'borderTopRightRadius',group:'Lekerekítés',node:radiusNodeIds['radius.topRight'],css:'borderTopRightRadius',value:'16px',edit:async field=>{const input=field.locator('.dimension-controls input[type="number"]');await input.fill('16');await input.press('Tab')},verify:async field=>assert.equal(await field.locator('.dimension-controls input[type="number"]').inputValue(),'16')},
    {id:'radius.bottomRight',key:'borderBottomRightRadius',group:'Lekerekítés',node:radiusNodeIds['radius.bottomRight'],css:'borderBottomRightRadius',value:'18px',edit:async field=>{const input=field.locator('.dimension-controls input[type="number"]');await input.fill('18');await input.press('Tab')},verify:async field=>assert.equal(await field.locator('.dimension-controls input[type="number"]').inputValue(),'18')},
    {id:'radius.bottomLeft',key:'borderBottomLeftRadius',group:'Lekerekítés',node:radiusNodeIds['radius.bottomLeft'],css:'borderBottomLeftRadius',value:'22px',edit:async field=>{const input=field.locator('.dimension-controls input[type="number"]');await input.fill('22');await input.press('Tab')},verify:async field=>assert.equal(await field.locator('.dimension-controls input[type="number"]').inputValue(),'22')},
    {id:'size.aspectRatio',key:'aspectRatio',group:'Méret',node:gridId,css:'aspectRatio',value:'4 / 3',edit:field=>field.locator('select:not(.property-token-picker)').selectOption('4 / 3'),verify:async field=>assert.equal(await field.locator('select:not(.property-token-picker)').inputValue(),'4 / 3')},
    {id:'size.width',key:'width',group:'Geometria',node:gridId,css:'width',value:'320px',edit:async field=>{await field.locator('.dimension-controls select:not(.property-token-picker)').selectOption('px');const input=field.locator('.dimension-controls input[type="number"]');await input.fill('320');await input.press('Tab')},verify:async field=>{assert.equal(await field.locator('.dimension-controls input[type="number"]').inputValue(),'320');assert.equal(await field.locator('.dimension-controls select:not(.property-token-picker)').inputValue(),'px')}},
    {id:'size.height',key:'height',group:'Geometria',node:gridId,css:'height',value:'180px',edit:async field=>{await field.locator('.dimension-controls select:not(.property-token-picker)').selectOption('px');const input=field.locator('.dimension-controls input[type="number"]');await input.fill('180');await input.press('Tab')},verify:async field=>assert.equal(await field.locator('.dimension-controls input[type="number"]').inputValue(),'180')},
    {id:'size.minWidth',key:'minWidth',group:'Méret',node:gridId,css:'minWidth',value:'240px',edit:async field=>{await field.locator('.dimension-controls select:not(.property-token-picker)').selectOption('px');const input=field.locator('.dimension-controls input[type="number"]');await input.fill('240');await input.press('Tab')},verify:async field=>{assert.equal(await field.locator('.dimension-controls input[type="number"]').inputValue(),'240');assert.equal(await field.locator('.dimension-controls select:not(.property-token-picker)').inputValue(),'px')}},
    {id:'size.maxWidth',key:'maxWidth',group:'Méret',node:gridId,css:'maxWidth',value:'500px',edit:async field=>{await field.locator('.dimension-controls select:not(.property-token-picker)').selectOption('px');const input=field.locator('.dimension-controls input[type="number"]');await input.fill('500');await input.press('Tab')},verify:async field=>assert.equal(await field.locator('.dimension-controls input[type="number"]').inputValue(),'500')},
    {id:'size.minHeight',key:'minHeight',group:'Méret',node:gridId,css:'minHeight',value:'160px',edit:async field=>{await field.locator('.dimension-controls select:not(.property-token-picker)').selectOption('px');const input=field.locator('.dimension-controls input[type="number"]');await input.fill('160');await input.press('Tab')},verify:async field=>assert.equal(await field.locator('.dimension-controls input[type="number"]').inputValue(),'160')},
    {id:'size.maxHeight',key:'maxHeight',group:'Méret',node:gridId,css:'maxHeight',value:'360px',edit:async field=>{await field.locator('.dimension-controls select:not(.property-token-picker)').selectOption('px');const input=field.locator('.dimension-controls input[type="number"]');await input.fill('360');await input.press('Tab')},verify:async field=>assert.equal(await field.locator('.dimension-controls input[type="number"]').inputValue(),'360')},
    {id:'spacing.padding',key:'padding',group:'Térközök',node:gridId,css:'paddingTop',value:'12px',storedValue:'12px 0 0 0',edit:async field=>{const input=field.locator('.typed-box-side input[type="number"]').first();await input.fill('12');await input.press('Tab')},verify:async field=>assert.equal(await field.locator('.typed-box-side input[type="number"]').first().inputValue(),'12')},
    {id:'spacing.margin',key:'margin',group:'Térközök',node:gridId,css:'marginTop',value:'8px',storedValue:'8px 0 0 0',edit:async field=>{const input=field.locator('.typed-box-side input[type="number"]').first();await input.fill('8');await input.press('Tab')},verify:async field=>assert.equal(await field.locator('.typed-box-side input[type="number"]').first().inputValue(),'8')},
    {id:'layout.overflow',key:'overflow',group:'Elrendezés',node:gridId,css:'overflow',value:'hidden',edit:field=>field.locator('select:not(.property-token-picker)').selectOption('hidden'),verify:async field=>assert.equal(await field.locator('select:not(.property-token-picker)').inputValue(),'hidden')},
    {id:'position.position',key:'position',group:'Geometria',node:gridId,css:'position',value:'relative',edit:field=>field.locator('select:not(.property-token-picker)').selectOption('relative'),verify:async field=>assert.equal(await field.locator('select:not(.property-token-picker)').inputValue(),'relative')},
    {id:'position.x',key:'x',group:'Geometria',node:gridId,css:'left',value:'22px',edit:async field=>{await field.locator('.dimension-controls select:not(.property-token-picker)').selectOption('px');const input=field.locator('.dimension-controls input[type="number"]');await input.fill('22');await input.press('Tab')},verify:async field=>assert.equal(await field.locator('.dimension-controls input[type="number"]').inputValue(),'22')},
    {id:'position.y',key:'y',group:'Geometria',node:gridId,css:'top',value:'14px',edit:async field=>{await field.locator('.dimension-controls select:not(.property-token-picker)').selectOption('px');const input=field.locator('.dimension-controls input[type="number"]');await input.fill('14');await input.press('Tab')},verify:async field=>assert.equal(await field.locator('.dimension-controls input[type="number"]').inputValue(),'14')},
    {id:'position.zIndex',key:'zIndex',group:'Pozíció',node:gridId,css:'zIndex',value:'7',edit:async field=>{const input=field.locator('input[type="number"]');await input.fill('7');await input.press('Tab')},verify:async field=>assert.equal(await field.locator('input[type="number"]').inputValue(),'7')},
    {id:'grid.row',key:'gridRow',group:'Grid-gyermek',node:gridChildId,css:'gridRowStart',value:'3',edit:field=>field.locator('select:not(.property-token-picker)').selectOption('3'),verify:async field=>assert.equal(await field.locator('select:not(.property-token-picker)').inputValue(),'3')},
    {id:'grid.column',key:'gridColumn',group:'Grid-gyermek',node:gridChildId,css:'gridColumnStart',value:'2',edit:field=>field.locator('select:not(.property-token-picker)').selectOption('2'),verify:async field=>assert.equal(await field.locator('select:not(.property-token-picker)').inputValue(),'2')},
    {id:'flex.direction',key:'flexDirection',group:'Flex',node:flexId,css:'flexDirection',value:'column',edit:field=>field.locator('select:not(.property-token-picker)').selectOption('column'),verify:async field=>assert.equal(await field.locator('select:not(.property-token-picker)').inputValue(),'column')},
    {id:'flex.justify',key:'justifyContent',group:'Flex',node:flexId,css:'justifyContent',value:'center',edit:field=>field.locator('select:not(.property-token-picker)').selectOption('center'),verify:async field=>assert.equal(await field.locator('select:not(.property-token-picker)').inputValue(),'center')},
    {id:'flex.align',key:'alignItems',group:'Flex',node:flexId,css:'alignItems',value:'flex-end',edit:field=>field.locator('select:not(.property-token-picker)').selectOption('flex-end'),verify:async field=>assert.equal(await field.locator('select:not(.property-token-picker)').inputValue(),'flex-end')},
    {id:'flex.wrap',key:'flexWrap',group:'Flex',node:flexId,css:'flexWrap',value:'wrap',edit:field=>field.locator('select:not(.property-token-picker)').selectOption('wrap'),verify:async field=>assert.equal(await field.locator('select:not(.property-token-picker)').inputValue(),'wrap')},
    {id:'flex.gap',key:'gap',group:'Flex',node:flexId,css:'gap',value:'12px',edit:async field=>{const input=field.locator('.dimension-controls input[type="number"]');await input.fill('12');await input.press('Tab')},verify:async field=>{assert.equal(await field.locator('.dimension-controls input[type="number"]').inputValue(),'12');assert.equal(await field.locator('.dimension-controls select:not(.property-token-picker)').inputValue(),'px')}},
    {id:'grid.columns',key:'gridTemplateColumns',group:'Grid',node:gridId,css:'gridTemplateColumns',value:'repeat(3, minmax(0, 1fr))',cssMatches:value=>value.trim().split(/\s+/).length===3,edit:field=>field.locator('select:not(.property-token-picker)').selectOption('repeat(3, minmax(0, 1fr))'),verify:async field=>assert.equal(await field.locator('select:not(.property-token-picker)').inputValue(),'repeat(3, minmax(0, 1fr))')},
    {id:'grid.rows',key:'gridTemplateRows',group:'Grid',node:gridId,css:'gridTemplateRows',value:'repeat(3, minmax(0, 1fr))',cssMatches:value=>value.trim().split(/\s+/).length===3,edit:field=>field.locator('select:not(.property-token-picker)').selectOption('repeat(3, minmax(0, 1fr))'),verify:async field=>assert.equal(await field.locator('select:not(.property-token-picker)').inputValue(),'repeat(3, minmax(0, 1fr))')},
    {id:'grid.rowGap',key:'rowGap',group:'Grid',node:gridId,css:'rowGap',value:'18px',edit:async field=>{const input=field.locator('.dimension-controls input[type="number"]');await input.fill('18');await input.press('Tab')},verify:async field=>{assert.equal(await field.locator('.dimension-controls input[type="number"]').inputValue(),'18');assert.equal(await field.locator('.dimension-controls select:not(.property-token-picker)').inputValue(),'px')}},
    {id:'grid.columnGap',key:'columnGap',group:'Grid',node:gridId,css:'columnGap',value:'24px',edit:async field=>{const input=field.locator('.dimension-controls input[type="number"]');await input.fill('24');await input.press('Tab')},verify:async field=>{assert.equal(await field.locator('.dimension-controls input[type="number"]').inputValue(),'24');assert.equal(await field.locator('.dimension-controls select:not(.property-token-picker)').inputValue(),'px')}}
  ];
  await editor.goto(base+'/editor-v2/index.html');
  await select(flexChildId);await publicPage.goto(base+'/p/test');
  const desktopBaseline=Object.fromEntries(await Promise.all(properties.map(async property=>[property.id,{canvas:await css(editor,property.node,property.css),public:await css(publicPage,property.node,property.css)}])));
  await activate('tablet');
  const tabletCanvasBaseline=Object.fromEntries(await Promise.all(properties.map(async property=>[property.id,await css(editor,property.node,property.css)])));
  const tabletPublishedBaseline=Object.fromEntries(await Promise.all(properties.map(async property=>[property.id,await css(publicPage,property.node,property.css)])));
  for(const property of properties){
    const field=await openField(property.id,property.group,property.node);
    assert.equal(await field.getAttribute('data-property-command'),'responsive.set',`${property.id}: tablet command route`);
    assert.equal(await field.getAttribute('data-property-key'),property.key,`${property.id}: tablet Page Model key`);
    await property.edit(field);
    const canvasValue=await css(editor,property.node,property.css);
    assert.ok(property.cssMatches?property.cssMatches(canvasValue):canvasValue===property.value,`${property.id}: edit reaches tablet Canvas CSS (got ${canvasValue})`);
    if(property.id==='flex.grow'){
      const input=field.locator('input[type="number"]');
      await input.fill('-1');await input.press('Tab');
      assert.equal(await field.locator('.property-validation').textContent(),'A szám a megengedett tartományon kívül van.','invalid Flex grow reports a field-level validation error');
      assert.equal(await css(editor,property.node,property.css),'2.5','invalid Flex grow does not mutate Canvas CSS');
      await input.fill('2.5');await input.press('Tab');
      assert.equal(await field.locator('.property-validation').textContent(),'','corrected Flex grow clears validation feedback');
    }
    assert.equal(await css(publicPage,property.node,property.css),tabletPublishedBaseline[property.id],`${property.id}: edit remains unpublished`);
  }
  await editor.locator('#undo').click();
  assert.equal(await css(editor,gridId,'columnGap'),tabletCanvasBaseline['grid.columnGap'],'Undo restores the inherited tablet Grid column gap');
  await editor.locator('#redo').click();
  assert.equal(await css(editor,gridId,'columnGap'),'24px','Redo restores the tablet Grid column gap');
  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.at(-1).publish,false,'tablet child layout Save remains draft-only');
  for(const property of properties)assert.equal(posts.at(-1).document.pages[pageId].nodes[property.node].responsive.tablet[property.key],property.storedValue??property.value,`${property.id}: tablet value is stored in Page Model`);
  await editor.reload({waitUntil:'domcontentloaded'});await activate('tablet');
  for(const property of properties){const field=await openField(property.id,property.group,property.node);await property.verify(field);const value=await css(editor,property.node,property.css);assert.ok(property.cssMatches?property.cssMatches(value):value===property.value,`${property.id}: tablet value survives Editor reload (got ${value})`)}
  await publicPage.reload({waitUntil:'domcontentloaded'});
  for(const property of properties)assert.equal(await css(publicPage,property.node,property.css),tabletPublishedBaseline[property.id],`${property.id}: draft Save leaves public tablet layout unchanged`);
  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  assert.equal(posts.at(-1).publish,true,'tablet child layout requires explicit Publish');
  await publicPage.reload({waitUntil:'domcontentloaded'});
  for(const property of properties){const publicValue=await css(publicPage,property.node,property.css);assert.ok(property.cssMatches?property.cssMatches(publicValue):publicValue===property.value,`${property.id}: explicit Publish updates public tablet layout (got ${publicValue})`)}
  await activate('desktop');await publicPage.reload({waitUntil:'domcontentloaded'});
  for(const property of properties){
    assert.equal(await css(editor,property.node,property.css),desktopBaseline[property.id].canvas,`${property.id}: tablet override preserves desktop Canvas layout`);
    assert.equal(await css(publicPage,property.node,property.css),desktopBaseline[property.id].public,`${property.id}: tablet Publish preserves desktop public layout`);
  }
  await activate('tablet');
  await openField('flex.gap','Flex',flexId);
  const flexGapReset=editor.locator('.property-reset[title^="tablet nézet"][data-property-key="gap"]').filter({hasText:'Öröklés visszaállítása'});
  assert.equal(await flexGapReset.count(),1,'tablet Flex gap exposes its own reset-to-inheritance action');
  assert.equal(await flexGapReset.getAttribute('data-property-command'),'responsive.set');
  assert.equal(await flexGapReset.getAttribute('data-property-key'),'gap');
  await flexGapReset.click();
  assert.equal(await css(editor,flexId,'gap'),desktopBaseline['flex.gap'].canvas,'reset restores the inherited desktop Flex gap on Canvas');
  assert.equal(await css(publicPage,flexId,'gap'),'12px','reset remains unpublished until explicit Publish');
  await editor.locator('#undo').click();assert.equal(await css(editor,flexId,'gap'),'12px','Undo restores the tablet-only Flex gap');
  await editor.locator('#redo').click();assert.equal(await css(editor,flexId,'gap'),desktopBaseline['flex.gap'].canvas,'Redo restores inherited Flex gap');
  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.at(-1).publish,false,'responsive reset draft Save does not Publish');
  assert.equal(posts.at(-1).document.pages[pageId].nodes[flexId].responsive.tablet.gap,undefined,'reset removes the tablet override from the Page Model');
  await publicPage.reload({waitUntil:'domcontentloaded'});assert.equal(await css(publicPage,flexId,'gap'),'12px','public Flex gap stays published through draft reset Save');
  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  await publicPage.reload({waitUntil:'domcontentloaded'});assert.equal(await css(publicPage,flexId,'gap'),desktopBaseline['flex.gap'].public,'explicit Publish updates public CSS to the inherited Flex gap');
  await activate('tablet');
  const displayField=await openField('layout.display','Elrendezés',flexId);
  assert.equal(await displayField.getAttribute('data-property-command'),'responsive.set');
  assert.equal(await displayField.getAttribute('data-property-key'),'display');
  await displayField.locator('select:not(.property-token-picker)').selectOption('grid');
  assert.equal(await css(editor,flexId,'display'),'grid','tablet display switches the Flex container to Grid on Canvas');
  assert.equal(await editor.locator('[data-property-id="grid.columns"]').count(),1,'tablet display switch reveals the Grid Inspector group');
  assert.equal(await editor.locator('[data-property-id="flex.direction"]').count(),0,'tablet display switch hides irrelevant Flex controls');
  await editor.locator('#undo').click();assert.equal(await css(editor,flexId,'display'),'flex','Undo restores tablet Flex display');
  await editor.locator('#redo').click();assert.equal(await css(editor,flexId,'display'),'grid','Redo restores tablet Grid display');
  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.at(-1).publish,false);
  assert.equal(posts.at(-1).document.pages[pageId].nodes[flexId].responsive.tablet.display,'grid');
  await editor.reload({waitUntil:'domcontentloaded'});await activate('tablet');
  assert.equal(await css(editor,flexId,'display'),'grid','tablet display survives Editor reload');
  await publicPage.reload({waitUntil:'domcontentloaded'});assert.equal(await css(publicPage,flexId,'display'),'flex','draft display change remains unpublished');
  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  await publicPage.reload({waitUntil:'domcontentloaded'});assert.equal(await css(publicPage,flexId,'display'),'grid','explicit Publish updates tablet display');
  await activate('desktop');await publicPage.reload({waitUntil:'domcontentloaded'});
  assert.equal(await css(editor,flexId,'display'),'flex','tablet display override preserves desktop Canvas');
  assert.equal(await css(publicPage,flexId,'display'),'flex','tablet display Publish preserves desktop public layout');
  await activate('tablet');
  await openField('layout.display','Elrendezés',flexId);
  const tabletDisplayReset=editor.locator('.property-reset[title^="tablet nézet"][data-property-key="display"]');
  assert.equal(await tabletDisplayReset.count(),1,'tablet display exposes reset-to-inheritance');
  assert.equal(await tabletDisplayReset.getAttribute('data-property-command'),'responsive.set');
  await tabletDisplayReset.click();assert.equal(await css(editor,flexId,'display'),'flex','reset restores inherited Flex display on Canvas');
  assert.equal(await css(publicPage,flexId,'display'),'grid','display reset remains unpublished');
  await editor.locator('#undo').click();assert.equal(await css(editor,flexId,'display'),'grid','Undo restores tablet Grid display');
  await editor.locator('#redo').click();assert.equal(await css(editor,flexId,'display'),'flex','Redo restores inherited Flex display');
  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.at(-1).document.pages[pageId].nodes[flexId].responsive.tablet.display,undefined,'display reset removes the tablet Page Model override');
  await publicPage.reload({waitUntil:'domcontentloaded'});assert.equal(await css(publicPage,flexId,'display'),'grid','public Grid remains until reset is explicitly published');
  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  await publicPage.reload({waitUntil:'domcontentloaded'});assert.equal(await css(publicPage,flexId,'display'),'flex','Publish restores inherited public Flex display');
  assert.deepEqual(errors,[]);
});
