import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,createPage,NODE_TYPES} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import {createEditorState} from '../../public/editor-v2/core/state.js?v=20261205-public-parity-v1';
import {execute} from '../../public/editor-v2/core/commands.js?v=20261205-public-parity-v1';

const root=resolve(process.env.EDITOR_TEST_PUBLIC_ROOT||resolve(import.meta.dirname,'../../public'));

test('selection never abandons an uncommitted Inspector or Canvas draft',async t=>{
  const model=createEditorState(createDocument()),pageId=model.document.activePageId;
  const parentId=model.document.pages[pageId].rootId;
  execute(model,{type:'element.add',payload:{type:NODE_TYPES.RICHTEXT,parentId}});
  const richId=model.selection.primaryId;
  execute(model,{type:'responsive.set',payload:{nodeId:richId,device:'desktop',patch:{width:'80px'}}});
  execute(model,{type:'richtext.content.set',payload:{nodeId:richId,document:{
    schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'text',text:'Base',marks:[]}]}]
  }}});
  execute(model,{type:'element.add',payload:{type:NODE_TYPES.HEADING,parentId,props:{text:'Target'}}});
  const targetId=model.selection.primaryId;
  execute(model,{type:'element.add',payload:{type:NODE_TYPES.VIDEO,parentId,props:{src:'/fixture.webm',controls:true,muted:false,autoplay:false,loop:false}}});
  const videoId=model.selection.primaryId;
  const fixture=structuredClone(model.document);
  const posts=[];
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({ok:true,data}))};
    if(url.pathname==='/api/admin/pages')return json(url.searchParams.get('archived')==='1'?[]:[{id:pageId,title:'Selection guard',slug:'selection',content:fixture,revision:1,isPublished:false}]);
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({page:{id:pageId,document:fixture,publishedRevisionId:null},revisions:[]});
      let body='';for await(const chunk of req)body+=chunk;
      posts.push(JSON.parse(body));return json({pageId,version:posts.length+1,revisionId:'r'+(posts.length+1)});
    }
    if(url.pathname.startsWith('/api/'))return json({});
    const file=resolve(root,'.'+url.pathname);
    if(!file.startsWith(root+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const base='http://127.0.0.1:'+server.address().port;
  const selector=id=>`.node[data-node-id="${id}"]`;
  const layer=id=>`.layer-row[data-node-id="${id}"]`;
  const cases=[
    {width:1366,mode:'inspector',action:'layer'},
    {width:1366,mode:'inspector',action:'canvas'},
    {width:1366,mode:'canvas',action:'drag'},
    {width:1366,mode:'canvas',action:'inline'},
    {width:390,mode:'inspector',action:'inline'},
    {width:390,mode:'inspector',action:'longpress'}
  ];
  for(const {width,mode,action} of cases)await t.test(`${width} ${mode} → ${action}`,async sub=>{
    const page=await browser.newPage({viewport:{width,height:850}});
    sub.after(()=>page.close());page.setDefaultTimeout(9000);
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    const postCount=posts.length;
    await page.goto(base+'/editor-v2/index.html');
    const node=page.locator(selector(richId));await node.waitFor();
    if(width>850)await page.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
    await node.evaluate(el=>el.click());
    if(mode==='inspector'){
      await page.evaluate(()=>window.sanciEditor?.openPanel?.('right'));
      await page.locator('.inspector-tabs button').nth(1).evaluate(el=>el.click());
    }else await node.locator('.canvas-edit-richtext').evaluate(el=>el.click());
    const source=mode==='inspector'?page.locator('.richtext-editor-surface'):node.locator('.richtext-inline-surface');
    await source.waitFor();
    const before=await source.evaluate(async(el,{richId,targetId,action})=>{
      const native=window.getSelection();
      el.focus();
      const text=document.createTreeWalker(el.querySelector('p'),NodeFilter.SHOW_TEXT).nextNode();
      const range=document.createRange();range.selectNodeContents(text);
      native.removeAllRanges();native.addRange(range);
      el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true,data:''}));
      text.nodeValue='Vé';
      el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true,inputType:'insertCompositionText',data:'Vé'}));
      const target=document.querySelector(`.node[data-node-id="${targetId}"]`);
      const row=document.querySelector(`.layer-row[data-node-id="${targetId}"]`);
      if(action==='layer')row.click();
      if(action==='canvas')target.click();
      if(action==='inline')target.querySelector('.canvas-edit-text').click();
      if(action==='drag')target.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'mouse',button:0,pointerId:11,clientX:32,clientY:32}));
      if(action==='longpress'){
        target.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch',pointerId:12,button:0}));
        await new Promise(done=>setTimeout(done,500));
        target.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerType:'touch',pointerId:12,button:0}));
      }
      const result={
        attached:el.isConnected,focused:document.activeElement===el,range:el.contains(native.anchorNode),
        selected:document.querySelector('#selection')?.textContent,
        canvasSelected:document.querySelector(`.node[data-node-id="${richId}"]`)?.classList.contains('selected'),
        targetSelected:target.classList.contains('selected'),
        mobileSelectHidden:document.querySelector('#mobileMultiSelectBar')?.hidden
      };
      // Some IMEs supply their final non-composing input after compositionend.
      el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'Végleges'}));
      text.nodeValue='Végleges';
      el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:false,inputType:'insertText',data:'Végleges'}));
      if(action==='drag')target.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:11,pointerType:'mouse'}));
      return result;
    },{richId,targetId,action});
    assert.deepEqual(before,{attached:true,focused:true,range:true,selected:`Kijelölés: ${richId}`,canvasSelected:true,targetSelected:false,mobileSelectHidden:true},
      'A blocked selection must not detach the source, disturb its focus/range, or partially select another node');
    await page.waitForFunction(id=>document.querySelector(`.node[data-node-id="${id}"] .richtext-content p`)?.textContent==='Végleges',richId);
    // Render through a public UI action to uncover a stale model selection even
    // when the blocked render initially left the old DOM selection visible.
    await page.locator('.canvas-device-btn[data-device="tablet"]').evaluate(el=>el.click());
    assert.match(await page.locator('#selection').textContent(),new RegExp(richId+'$'));
    assert.equal(await page.locator(layer(richId)).getAttribute('aria-selected'),'true');
    assert.equal(await page.locator(layer(targetId)).getAttribute('aria-selected'),'false');
    assert.equal(posts.length,postCount,'draft interactions must not persist to the server');
    // No additional history entry: undo returns the previous text in one step.
    await page.locator('#undo').evaluate(el=>el.click());
    assert.equal(await page.locator(selector(richId)+' .richtext-content p').textContent(),'Base');
    // A second Undo must be a no-op; one Redo must fully restore the draft.
    await page.locator('#undo').evaluate(el=>el.click());
    assert.equal(await page.locator(selector(richId)+' .richtext-content p').textContent(),'Base');
    assert.match(await page.locator('#selection').textContent(),new RegExp(richId+'$'));
    await page.locator('#redo').evaluate(el=>el.click());
    assert.equal(await page.locator(selector(richId)+' .richtext-content p').textContent(),'Végleges');
    await page.locator(layer(targetId)).evaluate(el=>el.click());
    assert.match(await page.locator('#selection').textContent(),new RegExp(targetId+'$'),'selection resumes after final IME input');
    assert.equal(posts.length,postCount);
    if(width>850)assert.equal(await page.locator(layer(targetId)).evaluate(el=>document.activeElement===el),true,'valid keyboard/layer selection restores focus');
    else{
      // The mobile edit button changes the target and opens its content panel
      // together, with both Canvas and Layers synchronized.
      await page.locator(selector(richId)+' .canvas-edit-richtext').evaluate(el=>el.click());
      await page.waitForFunction(()=>document.activeElement?.classList.contains('richtext-editor-surface'));
      assert.equal(await node.evaluate(el=>el.classList.contains('selected')),true);
      assert.equal(await page.locator(layer(richId)).getAttribute('aria-selected'),'true');
      assert.match(await page.locator('#selection').textContent(),new RegExp(richId+'$'));
    }
    assert.deepEqual(errors,[]);
  });
  for(const width of [1366,390])await t.test(`invalid typed width stays mounted at ${width}px, publication guidance does not trap selection`,async sub=>{
    const page=await browser.newPage({viewport:{width,height:850}});
    sub.after(()=>page.close());page.setDefaultTimeout(9000);
    const errors=[];page.on('pageerror',error=>errors.push(error.message));const postCount=posts.length;
    await page.goto(base+'/editor-v2/index.html');
    const node=page.locator(selector(richId));await node.waitFor();
    await node.evaluate(el=>el.click());
    await page.evaluate(()=>window.sanciEditor?.openPanel?.('right'));
    await page.locator('.inspector-tabs button').nth(0).evaluate(el=>el.click());
    const property=page.locator('[data-property-id="size.width"]');
    const group=property.locator('xpath=ancestor::section[contains(@class,"inspector-group")]');
    const title=group.locator('.inspector-group-title');
    if(await title.getAttribute('aria-expanded')==='false')await title.click();
    const field=property.locator('.dimension-controls input');
    await field.fill('-10');
    await field.evaluate(el=>el.dispatchEvent(new Event('change',{bubbles:true})));
    assert.equal(await field.getAttribute('aria-invalid'),'true');
    await page.locator(layer(targetId)).evaluate(el=>el.click());
    assert.equal(await field.inputValue(),'-10','a blocked selection preserves the invalid local text for correction');
    assert.equal(await field.getAttribute('aria-invalid'),'true');
    assert.equal(await page.locator(layer(richId)).getAttribute('aria-selected'),'true');
    assert.equal(await node.evaluate(el=>el.classList.contains('selected')),true);
    assert.match(await page.locator('#selection').textContent(),new RegExp(richId+'$'));
    assert.equal(posts.length,postCount);
    await field.fill('120');
    await field.evaluate(el=>el.dispatchEvent(new Event('change',{bubbles:true})));
    assert.equal(await field.getAttribute('aria-invalid'),'false');
    await page.locator(layer(targetId)).evaluate(el=>el.click());
    assert.match(await page.locator('#selection').textContent(),new RegExp(targetId+'$'),'selection resumes after correcting the draft');
    assert.equal(await node.evaluate(el=>el.style.width),'120px');

    await page.locator(selector(videoId)).evaluate(el=>el.click());
    await page.locator('.inspector-tabs button').nth(1).evaluate(el=>el.click());
    const controls=page.getByRole('checkbox',{name:'Lejátszóvezérlők megjelenítése'});
    await controls.uncheck();
    const warning=page.locator('.property-validation[data-validation-kind="publication"]');
    assert.match(await warning.textContent(),/vezérlői csak némítva/);
    await page.locator(layer(targetId)).evaluate(el=>el.click());
    assert.match(await page.locator('#selection').textContent(),new RegExp(targetId+'$'),'publish-only guidance does not invalidate draft navigation');
    await page.locator(selector(videoId)).evaluate(el=>el.click());
    assert.equal(await controls.isChecked(),false,'the recoverable draft edit was preserved');
    assert.match(await warning.textContent(),/vezérlői csak némítva/);
    assert.equal(posts.length,postCount);assert.deepEqual(errors,[]);
  });

});

test('Cancel or Escape from New Page invalidates a late page-picker response',async t=>{
  const first=createPage({id:'page-race-first',name:'Első oldal',slug:'elso'}),second=createPage({id:'page-race-second',name:'Második oldal',slug:'masodik'}),third=createPage({id:'page-race-third',name:'Harmadik oldal',slug:'harmadik'});
  const document=createDocument(first);document.siteId='site-page-load-race';document.pages[second.id]=second;document.pages[third.id]=third;
  let releaseSecondLoad,releaseThirdLoad,markSecondLoadStarted,markThirdLoadStarted;
  const secondLoadStarted=new Promise(resolve=>{markSecondLoadStarted=resolve});
  const thirdLoadStarted=new Promise(resolve=>{markThirdLoadStarted=resolve});
  const writes=[];
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify({ok:true,data}))};
    if(url.pathname==='/api/auth/session')return json({authenticated:true,user:{id:'qa-owner'}});
    if(url.pathname==='/api/admin/pages')return json(url.searchParams.get('archived')==='1'?[]:[first,second,third].map(page=>({id:page.id,title:page.name,slug:page.slug,content:document,revision:1,isPublished:false})));
    if(url.pathname==='/api/admin/editor-templates')return json({items:[]});
    if(url.pathname==='/api/admin/editor'&&req.method==='GET'){
      const pageId=url.searchParams.get('pageId');
      if(pageId===second.id){markSecondLoadStarted();await new Promise(resolve=>{releaseSecondLoad=resolve})}
      if(pageId===third.id){markThirdLoadStarted();await new Promise(resolve=>{releaseThirdLoad=resolve})}
      return json({page:{id:pageId,document:{...document,activePageId:pageId},publishedRevisionId:null},revisions:[]});
    }
    if(url.pathname==='/api/admin/editor'&&req.method==='PUT'){writes.push(req.method);return json({pageId:first.id,version:2,revisionId:'r2'})}
    if(url.pathname.startsWith('/api/'))return json({});
    const file=resolve(root,'.'+url.pathname);
    if(!file.startsWith(root+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{releaseSecondLoad?.();releaseThirdLoad?.();await browser.close();await new Promise(done=>server.close(done))});
  const page=await browser.newPage({viewport:{width:1366,height:850}}),errors=[];page.setDefaultTimeout(9000);page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/editor-v2/index.html?pageId='+first.id);
  await page.locator('#pageSelect').waitFor();await page.locator('.page-canvas').waitFor();
  await page.locator('#pageSelect').selectOption(second.id);await secondLoadStarted;
  await page.locator('#newPage').click();await page.locator('#newPageDialog[open]').waitFor();
  await page.locator('#cancelNewPage').click();assert.equal(await page.locator('#newPageDialog').evaluate(el=>el.open),false);
  releaseSecondLoad();await page.waitForTimeout(30);
  assert.equal(await page.locator('#pageSelect').inputValue(),first.id,'Cancel retains the original page selection');
  assert.equal(await page.locator('#pageSelect').evaluate(el=>el.value),first.id);
  await page.locator('#pageSelect').selectOption(third.id);await thirdLoadStarted;
  await page.locator('#newPage').click();await page.locator('#newPageDialog[open]').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#newPageDialog').evaluate(el=>el.open),false);
  releaseThirdLoad();await page.waitForTimeout(30);
  assert.equal(await page.locator('#pageSelect').inputValue(),first.id,'Escape also retains the original page after a late response');
  assert.deepEqual(writes,[],'cancelling New Page never saves or publishes');assert.deepEqual(errors,[]);
});
