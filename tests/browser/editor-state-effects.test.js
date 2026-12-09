import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument} from '../../public/editor-v2/core/schema.js?v=20261203-editor-pro-authoring-v1';
import {createEditorState,activePage} from '../../public/editor-v2/core/state.js?v=20261205-public-parity-v1';
import {execute} from '../../public/editor-v2/core/commands.js?v=20261205-public-parity-v1';

test('expanded interactive effects edit, inherit, reset and publish with motion and touch safeguards',async t=>{
  const model=createEditorState(createDocument()),page=activePage(model),pageId=page.id,rootId=page.rootId;
  execute(model,{type:'element.add',payload:{type:'text',parentId:rootId,props:{text:'Interactive brand effects'},style:{width:'240px',height:'100px',backgroundColor:'#eef2ff',color:'#112233',borderRadius:'4px'}}});
  const id=model.selection.primaryId;
  execute(model,{type:'responsive.set',payload:{nodeId:id,device:'desktop',patch:{translate:'none',scale:'1',rotate:'0deg',textDecoration:'underline',transition:'none'}}});
  execute(model,{type:'states.set',payload:{nodeId:id,state:'hover',device:'desktop',patch:{filter:'brightness(.75)',translate:'0px 8px',borderRadius:'8px'}}});
  let draft=structuredClone(model.document),published=structuredClone(draft),version=1;
  const posts=[],errors=[],publicDir=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const u=new URL(req.url,'http://localhost');const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(u.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'state-user',role:'editor'}}});
    if(u.pathname==='/api/admin/pages')return json({ok:true,data:u.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'State effects',content:draft,revision:version,isPublished:true}]});
    if(u.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{ownerUserId:'state-user',page:{id:pageId,version,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);assert.equal(request.expectedVersion,version);draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{ownerUserId:'state-user',pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
    }
    if(u.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'State effects',description:'',content:published.pages[pageId]}});
    if(u.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(u.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'State fixture'}});
    const file=resolve(publicDir,'.'+(u.pathname==='/p/test'?'/visual-page.html':u.pathname));
    if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done));});
  const editor=await browser.newPage({viewport:{width:1366,height:900}}),viewer=await browser.newPage({viewport:{width:768,height:900}});
  for(const window of [editor,viewer]){window.setDefaultTimeout(15000);window.on('pageerror',error=>errors.push(error.message));}
  const base='http://127.0.0.1:'+server.address().port;
  await editor.goto(base+'/editor-v2/index.html');await viewer.goto(base+'/p/test');
  const canvas=editor.locator(`.node[data-node-id="${id}"]`),publicNode=viewer.locator(`.visual-editor-node[data-node-id="${id}"]`);
  const visual=async(locator,keys)=>locator.evaluate((el,keys)=>{const cs=getComputedStyle(el);return Object.fromEntries(keys.map(key=>[key,cs[key]]))},keys);
  const select=async(mode='hover')=>{
    await editor.locator('.canvas-device-btn[data-device="tablet"]').click();await canvas.evaluate(el=>el.click());
    if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
    await editor.locator('.inspector-tabs button').nth(2).click();
    const group=editor.locator('.inspector-group-title').filter({hasText:/^Interaktív állapotok(?:\s*\d+)?$/}).locator('..'),title=group.locator(':scope > .inspector-group-title');
    if(await title.getAttribute('aria-expanded')==='false')await title.click();
    await group.getByLabel('Állapot előnézete',{exact:true}).selectOption(mode);return group;
  };
  const group=await select();
  assert.equal(await group.locator('[data-state-property]').count(),26,'all typed state properties are mounted for text');
  const values={fontStyle:'italic',textShadow:'0 2px 8px #0006',textDecorationThickness:'3px',textUnderlineOffset:'6px',borderRadius:'24px',borderTopLeftRadius:'4px',borderTopRightRadius:'8px',borderBottomRightRadius:'12px',borderBottomLeftRadius:'16px',filter:'saturate(1.5)',backdropFilter:'blur(8px)',mixBlendMode:'multiply',backgroundBlendMode:'soft-light',isolation:'isolate',transformOrigin:'0% 0%',translate:'0px -8px'};
  const expected={fontStyle:'italic',textShadow:'rgba(0, 0, 0, 0.4) 0px 2px 8px',textDecorationThickness:'3px',textUnderlineOffset:'6px',borderRadius:'4px 8px 12px 16px',borderTopLeftRadius:'4px',borderTopRightRadius:'8px',borderBottomRightRadius:'12px',borderBottomLeftRadius:'16px',filter:'saturate(1.5)',backdropFilter:'blur(8px)',mixBlendMode:'multiply',backgroundBlendMode:'soft-light',isolation:'isolate',transformOrigin:'0px 0px',translate:'0px -8px'};
  const keys=Object.keys(values);
  const edit=async(key,value)=>{
    const field=group.locator(`[data-state-property="${key}"]`);assert.equal(await field.getAttribute('data-property-command'),'states.set',key);
    if(key.startsWith('border')){const number=field.locator('.dimension-controls input[type="number"]');await number.fill(value.slice(0,-2));await number.press('Tab');}
    else await field.locator('select:not(.property-token-picker)').selectOption(value);
  };
  for(const [key,value] of Object.entries(values))await edit(key,value);
  assert.equal(await canvas.getAttribute('data-editor-state'),'hover');
  assert.deepEqual(await visual(canvas,keys),expected,'all sixteen controls reach the explicit tablet Canvas state');
  const reset=group.locator('.property-reset[data-property-key="translate"][data-property-command="states.set"]');
  await reset.click();assert.equal((await visual(canvas,['translate'])).translate,'0px 8px','resets inherit wider authored state');
  await editor.locator('#undo').click();assert.equal((await visual(canvas,['translate'])).translate,'0px -8px');
  await editor.locator('#redo').click();assert.equal((await visual(canvas,['translate'])).translate,'0px 8px');
  await editor.locator('#undo').click();
  const save=async publish=>{await editor.locator(publish?'#publish':'#save').click();await editor.waitForFunction(publish=>document.querySelector('#saveStatus').textContent.startsWith(publish?'Publikálva':'Mentve'),publish);assert.equal(posts.at(-1).publish,publish)};
  await save(false);
  assert.deepEqual(draft.pages[pageId].nodes[id].states.hover.tablet,values);
  await publicNode.hover();assert.equal((await visual(publicNode,['filter'])).filter,'brightness(0.75)','Save leaves live state untouched');
  await editor.reload({waitUntil:'domcontentloaded'});await select();
  assert.deepEqual(await visual(canvas,keys),expected,'all state effects survive draft reload');
  await save(true);await viewer.reload();await publicNode.hover();
  assert.deepEqual(await visual(publicNode,keys),expected,'actual mouse hover matches the published Canvas preview');

  // Native keyboard focus later wins over actual simultaneous hover. The
  // Editor preview is isolated from other real mouse/focus states.
  const statePicker=group.getByLabel('Állapot előnézete',{exact:true});await statePicker.selectOption('focus-visible');
  await edit('filter','grayscale(1)');await edit('translate','0px 8px');await edit('textDecorationThickness','6px');
  assert.equal((await visual(canvas,['filter'])).filter,'grayscale(1)');
  assert.equal((await visual(canvas,['mixBlendMode'])).mixBlendMode,'normal','explicit focus preview does not leak actual hover effect');
  await save(true);await viewer.reload();await publicNode.hover();await viewer.keyboard.press('Tab');await publicNode.focus();
  assert.equal(await publicNode.evaluate(el=>el.matches(':focus-visible')),true);
  assert.deepEqual(await visual(publicNode,['filter','translate','textDecorationThickness']),{filter:'grayscale(1)',translate:'0px 8px',textDecorationThickness:'6px'});
  assert.equal(await publicNode.getAttribute('tabindex'),'0');
  await viewer.emulateMedia({reducedMotion:'reduce'});assert.deepEqual(await visual(publicNode,['filter','translate','textDecorationThickness']),{filter:'grayscale(1)',translate:'none',textDecorationThickness:'6px'},'reduced motion silences state translation but retains static visual/focus cues');
  await editor.emulateMedia({reducedMotion:'reduce'});assert.deepEqual(await visual(canvas,['filter','translate','textDecorationThickness']),{filter:'grayscale(1)',translate:'none',textDecorationThickness:'6px'},'same reduced-motion policy in Canvas');
  await viewer.emulateMedia({reducedMotion:'no-preference'});await viewer.setViewportSize({width:390,height:900});await viewer.reload();await publicNode.hover();
  assert.deepEqual(await visual(publicNode,keys),expected,'mobile inherits tablet hover values');

  const touch=await browser.newPage({viewport:{width:390,height:900},hasTouch:true});touch.setDefaultTimeout(15000);touch.on('pageerror',error=>errors.push(error.message));await touch.goto(base+'/p/test');
  const touchNode=touch.locator(`.visual-editor-node[data-node-id="${id}"]`);
  assert.equal(await touch.evaluate(()=>matchMedia('(hover: none)').matches),true);await touchNode.tap();
  assert.equal((await visual(touchNode,['mixBlendMode'])).mixBlendMode,'normal','touch tap does not leave mouse-only hover style stuck');
  await touchNode.evaluate(el=>el.setAttribute('data-editor-state','hover'));
  assert.equal((await visual(touchNode,['mixBlendMode'])).mixBlendMode,'multiply','forced Editor state rule remains available even without mouse hover');
  assert.deepEqual(errors,[]);
});
