import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument} from '../../public/editor-v2/core/schema.js';
import {createEditorState,activePage} from '../../public/editor-v2/core/state.js';
import {execute} from '../../public/editor-v2/core/commands.js';
const publicDir=resolve(import.meta.dirname,'../../public');
test('fluid typography and layout are edited with typed controls and computed at simulated and public viewport widths',async t=>{
  const model=createEditorState(createDocument()),p=activePage(model),pageId=p.id;
  model.document.siteId='fluid-site';
  execute(model,{type:'element.add',payload:{type:'text',parentId:p.rootId,authored:true}});
  const id=model.selection.primaryId;
  execute(model,{type:'element.content.set',payload:{nodeId:id,content:'Fluid brand typography'}});
  execute(model,{type:'responsive.set',payload:{nodeId:id,device:'desktop',patch:{fontSize:'20px',width:'200px'}}});
  let draft=structuredClone(model.document),published=structuredClone(draft),version=1;
  const posts=[],errors=[];
  const server=createServer(async(req,res)=>{
    const u=new URL(req.url,'http://localhost');const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(u.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'effects-user',role:'editor'}}});
    if(u.pathname==='/api/admin/pages')return json({ok:true,data:u.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Effects',content:draft,revision:version,isPublished:true}]});
    if(u.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{ownerUserId:'effects-user',page:{id:pageId,version,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);assert.equal(request.expectedVersion,version);draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{ownerUserId:'effects-user',pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
    }
    if(u.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Effects',description:'',content:published.pages[pageId]}});
    if(u.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(u.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(u.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Effects fixture'}});
    const file=resolve(publicDir,'.'+(u.pathname==='/p/test'?'/visual-page.html':u.pathname));
    if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done));});
  const editor=await browser.newPage({viewport:{width:1366,height:900}}),viewer=await browser.newPage({viewport:{width:390,height:900}});
  editor.setDefaultTimeout(15000);editor.on('pageerror',error=>errors.push(error.message));viewer.on('pageerror',error=>errors.push(error.message));
  const base='http://127.0.0.1:'+server.address().port;
  await editor.goto(base+'/editor-v2/index.html');await viewer.goto(base+'/p/test');
  const canvas=editor.locator(`.node[data-node-id="${id}"]`),publicNode=viewer.locator(`.visual-editor-node[data-node-id="${id}"]`);
  const typography='clamp(2rem, calc(1rem + 3vw), 4rem)',width='min(80vw, 600px)',height='max(80px, 10vw)';
  const visual=locator=>locator.evaluate(el=>({fontSize:parseFloat(getComputedStyle(el).fontSize),width:parseFloat(getComputedStyle(el).width),minHeight:parseFloat(getComputedStyle(el).minHeight)||0}));
  const same=(actual,expected,key)=>assert.ok(Math.abs(actual-expected)<.1,`${key}: ${actual} != ${expected}`);
  const inspector=editor.locator('#inspectorBody');
  const choose=async device=>{
    await editor.locator(`.canvas-device-btn[data-device="${device}"]`).click();await canvas.evaluate(el=>el.click());
    if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
    await editor.locator('.inspector-tabs button').first().click();
  };
  const open=async key=>{
    const f=inspector.locator(`[data-property-id="${key}"]`);
    const title=f.locator('xpath=ancestor::section[1]').locator(':scope > .inspector-group-title');
    if(await title.getAttribute('aria-expanded')==='false')await title.click();
    return f;
  };
  const setFormula=async (field,mode,terms,viewport)=>{
    const form=field.locator('.typed-fluid-controls');
    if(!(await form.evaluate(el=>el.open)))await form.locator('summary').click();
    await form.locator(`[data-fluid-mode="${mode}"]`).click();
    for(const [index,[number,unit]] of terms.entries()){
      await form.locator(`[data-fluid-number="${index}"]`).fill(String(number));
      await form.locator(`[data-fluid-unit="${index}"]`).selectOption(unit);
    }
    if(mode==='clamp'){
      await form.locator('[data-fluid-viewport-toggle]').setChecked(viewport!==undefined);
      if(viewport!==undefined)await form.locator('[data-fluid-viewport]').fill(String(viewport));
    }
    return form;
  };
  const initial=await visual(publicNode);
  await choose('desktop');
  const f=await open('typography.fontSize');
  const numeric=f.locator('.dimension-controls input[type=number]');
  assert.equal(await numeric.getAttribute('max'),'512');
  await numeric.fill('999999');await numeric.press('Tab');
  assert.equal(await numeric.getAttribute('aria-invalid'),'true');
  same((await visual(canvas)).fontSize,20,'oversized direct font input must not mutate Canvas');
  let form=await setFormula(f,'clamp',[[4,'rem'],[1,'rem'],[2,'rem']],3);
  await form.locator('[data-fluid-apply]').click();
  assert.equal(await form.locator('[data-fluid-number="0"]').getAttribute('aria-invalid'),'true');
  assert.equal((await visual(canvas)).fontSize,20,'invalid formula never reaches model or canvas');
  await form.locator('[data-fluid-number="0"]').fill('2');await form.locator('[data-fluid-number="2"]').fill('4');
  await form.locator('[data-fluid-apply]').click();
  same((await visual(canvas)).fontSize,59.2,'desktop font size at simulated 1440 px, not editor window 1366 px');
  const w=await open('size.width');form=await setFormula(w,'min',[[80,'vw'],[600,'px']]);await form.locator('[data-fluid-apply]').click();
  same((await visual(canvas)).width,600,'desktop fluid width');
  const h=await open('size.minHeight');form=await setFormula(h,'max',[[80,'px'],[10,'vw']]);await form.locator('[data-fluid-apply]').click();
  same((await visual(canvas)).minHeight,144,'desktop minimum height');
  await editor.locator('#undo').click();assert.notEqual((await visual(canvas)).minHeight,144);
  await editor.locator('#redo').click();same((await visual(canvas)).minHeight,144,'redo height');
  const maxWidth=await open('size.maxWidth');await maxWidth.locator('.dimension-controls select').selectOption('fit-content');
  assert.equal(await canvas.evaluate(el=>el.style.maxWidth),'fit-content');
  await editor.locator('#undo').click();
  await choose('tablet');const tablet=await visual(canvas);
  same(tablet.fontSize,39.04,'inherited tablet size');same(tablet.width,600,'tablet width');same(tablet.minHeight,80,'tablet min height');
  await choose('mobile');const mobile=await visual(canvas);
  same(mobile.fontSize,32,'inherited mobile size');same(mobile.width,312,'mobile width');same(mobile.minHeight,80,'mobile min height');
  await open('typography.fontSize');await f.locator('.dimension-controls select').selectOption('px');
  await f.locator('.dimension-controls input[type="number"]').fill('22');await f.locator('.dimension-controls input[type="number"]').press('Tab');
  same((await visual(canvas)).fontSize,22,'mobile fixed override');
  await inspector.locator('.property-reset[data-property-key="fontSize"]').click();
  same((await visual(canvas)).fontSize,32,'mobile responsive reset returns to formula');
  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(draft.pages[pageId].nodes[id].responsive.desktop.fontSize,typography);assert.equal(draft.pages[pageId].nodes[id].responsive.desktop.width,width);assert.equal(draft.pages[pageId].nodes[id].responsive.desktop.minHeight,height);
  assert.equal(draft.pages[pageId].nodes[id].responsive.mobile.fontSize,undefined);
  assert.equal(published.pages[pageId].nodes[id].responsive.desktop.fontSize,'20px');
  await viewer.reload();assert.deepEqual(await visual(publicNode),initial);
  await editor.reload({waitUntil:'domcontentloaded'});await choose('desktop');
  await open('typography.fontSize');assert.equal(await f.locator('[data-fluid-number="0"]').inputValue(),'2');assert.equal(await f.locator('[data-fluid-viewport]').inputValue(),'3');
  await open('size.width');assert.equal(await w.locator('[data-fluid-number="0"]').inputValue(),'80');
  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Publikálva'));
  await viewer.reload();
  for(const [device,screen] of [['mobile',390],['tablet',768],['desktop',1440]]){
    await choose(device);await viewer.setViewportSize({width:screen,height:900});await viewer.reload();
    const a=await visual(canvas),b=await visual(publicNode);for(const key of Object.keys(a))same(a[key],b[key],device+' '+key);
  }
  await choose('mobile');await editor.locator('#canvasViewportMenu > summary#canvasMode').click();
  await editor.locator('#canvasWidth').fill('600');await editor.locator('#canvasWidth').press('Enter');
  await viewer.setViewportSize({width:600,height:900});await viewer.reload();
  const custom=await visual(canvas),publicCustom=await visual(publicNode);
  same(custom.fontSize,34,'custom 600 px viewport');for(const key of Object.keys(custom))same(custom[key],publicCustom[key],'custom '+key);
  assert.ok((await publicNode.evaluate(el=>el.style.fontSize)).includes('vw'),'published style retains native viewport terms');
  assert.deepEqual(posts.map(post=>Boolean(post.publish)),[false,true]);assert.deepEqual(errors,[]);
});

test('container-responsive layouts measure nearest named wrapper at one shared viewport and separately publish',async t=>{
 const model=createEditorState(createDocument()),p=activePage(model),pageId=p.id;
 model.document.siteId='fluid-site';
 const fixture=[];
 for(const width of [320,700,320]){
  execute(model,{type:'element.add',payload:{type:'container',parentId:p.rootId,authored:true}});const outer=model.selection.primaryId;
  execute(model,{type:'responsive.set',payload:{nodeId:outer,device:'desktop',patch:{width:width+'px',maxWidth:'100%',display:'block'}}});
  execute(model,{type:'element.add',payload:{type:'grid',parentId:outer,authored:true}});const inner=model.selection.primaryId;
  execute(model,{type:'responsive.set',payload:{nodeId:inner,device:'desktop',patch:{display:'grid',gridTemplateColumns:'repeat(3, minmax(0, 1fr))',width:'100%'}}});
  for(let i=0;i<3;i++){execute(model,{type:'element.add',payload:{type:'text',parentId:inner,authored:true}});execute(model,{type:'element.content.set',payload:{nodeId:model.selection.primaryId,content:'Elem '+i}});}
  fixture.push({outer,inner,width});
 }
  let draft=structuredClone(model.document),published=structuredClone(draft),version=1;
  const posts=[],errors=[];
  const server=createServer(async(req,res)=>{
    const u=new URL(req.url,'http://localhost');const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(u.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'effects-user',role:'editor'}}});
    if(u.pathname==='/api/admin/pages')return json({ok:true,data:u.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Effects',content:draft,revision:version,isPublished:true}]});
    if(u.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{ownerUserId:'effects-user',page:{id:pageId,version,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);assert.equal(request.expectedVersion,version);draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{ownerUserId:'effects-user',pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
    }
    if(u.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Effects',description:'',content:published.pages[pageId]}});
    if(u.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(u.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(u.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Effects fixture'}});
    const file=resolve(publicDir,'.'+(u.pathname==='/p/test'?'/visual-page.html':u.pathname));
    if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done));});
  const editor=await browser.newPage({viewport:{width:1366,height:900}}),viewer=await browser.newPage({viewport:{width:1366,height:900}});
  editor.setDefaultTimeout(15000);editor.on('pageerror',error=>errors.push(error.message));viewer.on('pageerror',error=>errors.push(error.message));
  const base='http://127.0.0.1:'+server.address().port;
  await editor.goto(base+'/editor-v2/index.html');await viewer.goto(base+'/p/test');

 const canvas=id=>editor.locator('.node[data-node-id="'+id+'"]'),view=id=>viewer.locator('.visual-editor-node[data-node-id="'+id+'"]');
 const measure=el=>el.evaluate(n=>({width:n.getBoundingClientRect().width,display:getComputedStyle(n).display,direction:getComputedStyle(n).flexDirection,columns:getComputedStyle(n).gridTemplateColumns}));
 const select=async(id)=>{await canvas(id).evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('.inspector-tabs button').first().click();};
 const control=label=>editor.getByLabel(label,{exact:true});
 for(const f of fixture){
  await select(f.outer);if(f!==fixture[2])await control('A gyermekek ezt a konténert mérjék').check();
  await select(f.inner);await control('Szülő konténer szélességhatára').selectOption('480');await control('Elrendezés keskeny konténerben').selectOption('stack');
 }
 assert.equal((await measure(canvas(fixture[0].inner))).display,'flex');assert.equal((await measure(canvas(fixture[0].inner))).direction,'column');
 assert.equal((await measure(canvas(fixture[1].inner))).display,'grid');assert.equal((await measure(canvas(fixture[1].inner))).columns.split(' ').length,3);assert.equal((await measure(canvas(fixture[2].inner))).columns.split(' ').length,3,'no measuring ancestor: normal layout remains');
 await select(fixture[0].inner);
 const helpButton=editor.getByRole('button',{name:'Szülő konténer szélességhatára magyarázata',exact:true});
 const helpId=await helpButton.getAttribute('aria-controls');assert.ok(helpId);
 const help=editor.locator('#'+helpId);assert.equal(await help.isVisible(),false);assert.equal(await helpButton.getAttribute('aria-expanded'),'false');
 await helpButton.focus();await helpButton.press('Enter');assert.equal(await help.isVisible(),true);assert.match(await help.textContent(),/belső szélessége/);
 await helpButton.press('Space');assert.equal(await help.isVisible(),false);assert.equal(await helpButton.getAttribute('aria-expanded'),'false');
 assert.equal(posts.length,0,'help disclosure does not save or publish');
 await select(fixture[0].inner);await control('Elrendezés keskeny konténerben').selectOption('grid2');
 assert.equal((await measure(canvas(fixture[0].inner))).columns.split(' ').length,2);
 await editor.locator('#undo').click();assert.equal((await measure(canvas(fixture[0].inner))).display,'flex');await editor.locator('#redo').click();assert.equal((await measure(canvas(fixture[0].inner))).columns.split(' ').length,2);
 await editor.getByRole('button',{name:'Konténerszabály visszaállítása'}).click();assert.equal((await measure(canvas(fixture[0].inner))).columns.split(' ').length,3);await editor.locator('#undo').click();assert.equal((await measure(canvas(fixture[0].inner))).columns.split(' ').length,2);

 await select(fixture[0].inner);await editor.getByRole('button',{name:'Konténerszabály másolása',exact:true}).click();
 await select(fixture[1].inner);await editor.getByRole('button',{name:'Konténerszabály beillesztése',exact:true}).click();
 assert.equal(await canvas(fixture[1].inner).getAttribute('data-creator-container-rule'),'480-grid2');
 await editor.locator('#undo').click();assert.equal(await canvas(fixture[1].inner).getAttribute('data-creator-container-rule'),'480-stack');
 await editor.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
 await editor.locator('.layer-row[data-node-id="'+fixture[0].inner+'"]').click();await editor.locator('.layer-row[data-node-id="'+fixture[1].inner+'"]').click({modifiers:['Control']});
 const batch=editor.locator('.multi-inspector .container-responsive-inspector');await batch.waitFor();
 assert.equal(await batch.getByLabel('Közös elrendezés keskeny konténerben',{exact:true}).inputValue(),'');
 await batch.getByLabel('Közös konténer-szélességhatár',{exact:true}).selectOption('640');
 assert.equal(await canvas(fixture[0].inner).getAttribute('data-creator-container-rule'),'640-grid2');assert.equal(await canvas(fixture[1].inner).getAttribute('data-creator-container-rule'),'640-stack');
 await editor.locator('#undo').click();assert.equal(await canvas(fixture[0].inner).getAttribute('data-creator-container-rule'),'480-grid2');assert.equal(await canvas(fixture[1].inner).getAttribute('data-creator-container-rule'),'480-stack');
 await batch.getByRole('button',{name:'Konténerszabály beillesztése',exact:true}).click();assert.equal(await canvas(fixture[1].inner).getAttribute('data-creator-container-rule'),'480-grid2');
 await editor.locator('#undo').click();assert.equal(await canvas(fixture[1].inner).getAttribute('data-creator-container-rule'),'480-stack');
 await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
 assert.equal(posts.at(-1).publish,false);assert.equal(draft.pages[pageId].nodes[fixture[0].inner].metadata.containerResponsive.mode,'grid2');
 await viewer.reload();assert.equal((await measure(view(fixture[0].inner))).columns.split(' ').length,3);
 await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
 assert.equal(posts.at(-1).publish,true);
 for(const width of [1366,768,390]){await viewer.setViewportSize({width,height:900});await viewer.reload();
  const narrow=await measure(view(fixture[0].inner)),wide=await measure(view(fixture[1].inner));
  assert.equal(narrow.columns.split(' ').length,2);if(width>=768)assert.equal(wide.display,'grid');else assert.equal(wide.display,'flex');assert.equal((await measure(view(fixture[2].inner))).display,'grid','unmeasured container always uses viewport layout');
 }
 assert.deepEqual(errors,[]);
});
