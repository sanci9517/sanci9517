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
test('gradient stops, shadow layers and native brand effects persist, inherit, undo and publish with public parity',async t=>{
  const model=createEditorState(createDocument()),p=activePage(model),pageId=p.id;
  model.document.siteId='effects-site';
  execute(model,{type:'element.add',payload:{type:'text',parentId:p.rootId,authored:true}});
  const id=model.selection.primaryId;
  execute(model,{type:'element.content.set',payload:{nodeId:id,content:'Custom effects'}});
  execute(model,{type:'responsive.set',payload:{nodeId:id,device:'desktop',patch:{backgroundImage:'linear-gradient(135deg, #7047eb 0%, #17b8a6 100%)',boxShadow:'0 2px 8px #0003',textDecoration:'underline',backgroundColor:'#00112280'}}});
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
  const visual=locator=>locator.evaluate(el=>({backgroundImage:getComputedStyle(el).backgroundImage,boxShadow:getComputedStyle(el).boxShadow}));
  const baseline=await visual(publicNode);
  const select=async()=>{
    await editor.locator('.canvas-device-btn[data-device="mobile"]').click();await canvas.evaluate(el=>el.click());
    if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
    await editor.locator('.inspector-tabs button').first().click();
  };
  const inspector=editor.locator('#inspectorBody');
  const open=async key=>{
    const f=inspector.locator(`[data-property-id="${key}"]`);
    const title=f.locator('xpath=ancestor::section[1]').locator(':scope > .inspector-group-title');
    if(await title.getAttribute('aria-expanded')==='false')await title.click();
    return f;
  };
  const set=async (input,value)=>{await input.fill(value);await input.press('Tab');};
  const nativeEffects=locator=>locator.evaluate(el=>{
    const css=getComputedStyle(el);
    return Object.fromEntries(['transformOrigin','translate','backdropFilter','mixBlendMode','backgroundBlendMode','isolation','textDecorationThickness','textUnderlineOffset','filter','aspectRatio'].map(key=>[key,css[key]]));
  });
  const advancedChoices=[
    ['transform.origin','0% 0%'],['transform.translate','0px -8px'],['filter.backdrop','blur(12px) saturate(1.4)'],
    ['filter.mixBlend','multiply'],['background.blend','soft-light'],['filter.isolation','isolate'],
    ['typography.decorationThickness','3px'],['typography.underlineOffset','6px'],['filter.effect','saturate(1.5)'],['size.aspectRatio','9 / 16']
  ];
  const baselineAdvanced=await nativeEffects(publicNode);
  await select();
  for(const [key,value] of advancedChoices){
    const field=await open(key);await field.locator('select:not(.property-token-picker)').selectOption(value);
    assert.equal(await field.locator('select:not(.property-token-picker)').inputValue(),value,key);
  }
  const advanced=await nativeEffects(canvas);
  assert.deepEqual(advanced,{transformOrigin:'0px 0px',translate:'0px -8px',backdropFilter:'blur(12px) saturate(1.4)',mixBlendMode:'multiply',backgroundBlendMode:'soft-light',isolation:'isolate',textDecorationThickness:'3px',textUnderlineOffset:'6px',filter:'saturate(1.5)',aspectRatio:'9 / 16'});
  await editor.locator('#undo').click();assert.equal((await nativeEffects(canvas)).aspectRatio,baselineAdvanced.aspectRatio);
  await editor.locator('#redo').click();assert.deepEqual(await nativeEffects(canvas),advanced);
  const g=await open('background.gradient');
  await g.locator('.typed-gradient-controls summary').click();
  await set(g.locator('[data-gradient-angle]'),'45');
  await g.getByRole('button',{name:'Színpont hozzáadása'}).click();
  await set(g.locator('[data-gradient-color="1"]'),'#abcdef80');
  await set(g.locator('[data-gradient-position="1"]'),'40');
  const gradient='linear-gradient(45deg, #7047eb 0%, #abcdef80 40%, #17b8a6 100%)';
  assert.equal(await g.locator('select').inputValue(),gradient);
  const valid=await visual(canvas);
  await set(g.locator('[data-gradient-position="1"]'),'101');
  assert.equal(await g.locator('[data-gradient-position="1"]').getAttribute('aria-invalid'),'true');
  assert.deepEqual(await visual(canvas),valid,'invalid gradient position does not change canvas');
  await set(g.locator('[data-gradient-position="1"]'),'40');
  assert.equal(await g.locator('[data-gradient-position="1"]').getAttribute('aria-invalid'),'false');
  const sh=await open('shadow.box');
  await sh.locator('.typed-shadow-controls summary').click();
  await sh.getByRole('button',{name:'Árnyékréteg hozzáadása'}).click();
  await set(sh.locator('[data-shadow-part="x"]'),'8');
  await set(sh.locator('[data-shadow-part="color"]'),'#12345678');
  await sh.locator('[data-shadow-part="inset"]').check();
  await sh.getByRole('button',{name:'Árnyékréteg előre'}).click();
  const stack='inset 8px 8px 24px 0 #12345678, 0 2px 8px 0 #0003';
  assert.equal(await sh.locator('select:not(.property-token-picker)').inputValue(),stack);
  const edited=await visual(canvas);
  assert.notDeepEqual(edited,baseline);
  await editor.locator('#undo').click();
  assert.notEqual((await visual(canvas)).boxShadow,edited.boxShadow);
  await editor.locator('#redo').click();
  assert.deepEqual(await visual(canvas),edited);
  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(draft.pages[pageId].nodes[id].responsive.mobile.backgroundImage,gradient);
  assert.equal(draft.pages[pageId].nodes[id].responsive.mobile.boxShadow,stack);
  assert.equal(published.pages[pageId].nodes[id].responsive.mobile.boxShadow,undefined);
  assert.equal(draft.pages[pageId].nodes[id].responsive.mobile.backdropFilter,'blur(12px) saturate(1.4)');
  assert.equal(published.pages[pageId].nodes[id].responsive.mobile.backdropFilter,undefined);
  await viewer.reload();assert.deepEqual(await visual(publicNode),baseline);assert.deepEqual(await nativeEffects(publicNode),baselineAdvanced);
  await editor.reload({waitUntil:'domcontentloaded'});await select();await open('background.gradient');
  assert.equal(await g.locator('[data-gradient-angle]').inputValue(),'45');
  for(const [key,value] of advancedChoices){
    const field=await open(key);assert.equal(await field.locator('select:not(.property-token-picker)').inputValue(),value,key);
  }
  assert.deepEqual(await nativeEffects(canvas),advanced);
  assert.equal(await g.locator('[data-gradient-color="1"]').inputValue(),'#abcdef80');
  await open('shadow.box');assert.equal(await sh.locator('[data-shadow-layer]').count(),2);
  assert.equal(await sh.locator('[data-shadow-part="x"]').inputValue(),'8');
  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Publikálva'));
  await viewer.reload();assert.deepEqual(await visual(publicNode),edited);assert.deepEqual(await nativeEffects(publicNode),advanced);
  await open('filter.backdrop');await inspector.locator('.property-reset[data-property-key="backdropFilter"]').click();
  assert.equal((await nativeEffects(canvas)).backdropFilter,baselineAdvanced.backdropFilter);
  await open('shadow.box');await inspector.locator('.property-reset[data-property-key="boxShadow"]').click();
  assert.equal((await visual(canvas)).boxShadow,baseline.boxShadow);
  assert.deepEqual(posts.map(post=>Boolean(post.publish)),[false,true]);
  assert.deepEqual(errors,[]);
});
