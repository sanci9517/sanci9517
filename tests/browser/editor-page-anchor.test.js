import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument} from '../../public/editor-v2/core/schema.js';
import {createEditorState,activePage} from '../../public/editor-v2/core/state.js';
import {execute} from '../../public/editor-v2/core/commands.js';

test('EDT-039 typed anchor jumps save as draft, preview, publish, and support focus, hash history and reduced motion',async t=>{
  const doc=createDocument(),oldId=doc.activePageId,pageId=crypto.randomUUID();
  doc.pages[pageId]={...doc.pages[oldId],id:pageId};delete doc.pages[oldId];doc.activePageId=pageId;
  const state=createEditorState(doc),rootId=activePage(state).rootId;
  const add=(type,name,patch,style={})=>{
    execute(state,{type:'element.add',payload:{type,parentId:rootId,name,style}});
    const id=state.selection.primaryId;
    execute(state,{type:'content.properties.set',payload:{nodeId:id,patch}});
    return id;
  };
  const button=add('button','Első horgonygomb',{text:'Első cél',href:''});
  const secondButton=add('button','Második horgonygomb',{text:'Második cél',href:''});
  const heading=add('heading','Első cél címsor',{text:'Első horgony tartalma',level:'2'},{margin:'1000px 0 0'});
  const secondHeading=add('heading','Második cél címsor',{text:'Második horgony tartalma',level:'2'},{margin:'800px 0 0'});
  add('text','Lábléctér',{text:'További oldal tartalom'},{minHeight:'800px'});
  execute(state,{type:'accessibility.set',payload:{nodeId:heading,patch:{id:'first-anchor'}}});
  execute(state,{type:'accessibility.set',payload:{nodeId:secondHeading,patch:{id:'second-anchor'}}});
  execute(state,{type:'element.visibility.set',payload:{nodeId:secondHeading,device:'mobile',visible:false}});
  activePage(state).nodes[secondButton].interactions=[{schemaVersion:1,event:'click',action:'jump-to-anchor',targetId:secondHeading}];
  let draft=structuredClone(state.document),published=structuredClone(draft),revision=1,posts=[],pageReads=0;
  let formPostOutcome='failure',formPosts=0;
  const formId=crypto.randomUUID(),formDefinition={schemaVersion:4,name:'Kapcsolat',fields:[{id:'email',type:'email',label:'E-mail',required:true,maxLength:254}],consent:{text:'Elfogadom az adatkezelési szabályokat.',version:'privacy-v1',privacyUrl:'https://creator.test/privacy'},successMessage:'Köszönjük.',retentionDays:30};
  const publicRoot=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),json=(data,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json');return res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+revision,version:revision}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const payload=JSON.parse(body);posts.push(payload);draft=structuredClone(payload.document);revision++;
      if(payload.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version:revision,revisionId:'revision-'+revision}});
    }
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'anchor',title:'Anchor',revision,isPublished:true}]});
    if(url.pathname==='/api/public/pages'){pageReads++;return json({ok:true,data:{id:pageId,slug:'anchor',title:'Anchor',content:(url.searchParams.get('preview')==='1'?draft:published).pages[pageId]}})}
    if(url.pathname==='/api/public/forms'){
      if(req.method==='GET')return json({ok:true,data:{id:formId,name:formDefinition.name,version:1,definition:formDefinition}});
      formPosts++;for await(const _ of req){}
      return formPostOutcome==='success'?json({ok:true,data:{submitted:true,message:formDefinition.successMessage}}):json({ok:false,error:{message:'failure'}},503);
    }
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/public/presentation')return json({ok:true,data:{tokens:{}}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{}});
    const path=resolve(publicRoot,'.'+(url.pathname.startsWith('/p/')?'/visual-page.html':url.pathname));
    if(!path.startsWith(publicRoot+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(path)]||'application/octet-stream');res.end(await readFile(path))}
    catch{return res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(process.env.CI?undefined:'/usr/bin/chromium'),args:['--no-sandbox']});
  t.after(async()=>{server.closeAllConnections();await browser.close();await new Promise(done=>server.close(done))});
  const base='http://127.0.0.1:'+server.address().port,editor=await browser.newPage(),live=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];
  editor.on('pageerror',error=>errors.push('editor: '+error.message));live.on('pageerror',error=>errors.push('public: '+error.message));
  editor.setDefaultTimeout(10000);live.setDefaultTimeout(10000);
  await live.addInitScript(()=>{
    window.__anchorScrolls=[];
    const scroll=Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView=function(options){if(this.id)window.__anchorScrolls.push([this.id,options?.behavior]);return scroll.call(this,options)};
  });
  await live.emulateMedia({reducedMotion:'reduce'});
  const initialUrl=base+'/p/anchor?campaign=kept&creator-tab=unrelated%3A1';
  await live.goto(initialUrl);await editor.goto(base+'/editor-v2/index.html');
  const editorNode=id=>editor.locator(`.node[data-node-id="${id}"]`),liveNode=id=>live.locator(`[data-page-node-id="${id}"]`);
  const selectButton=async()=>{
    await editorNode(button).waitFor({state:'attached'});await editorNode(button).evaluate(el=>el.click());
    if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
    await editor.locator('.inspector-tabs button').nth(1).click();
  };
  await selectButton();
  const controls=editor.locator('.page-interaction-inspector');
  await controls.getByLabel('Művelet').selectOption('jump-to-anchor');
  assert.deepEqual(await controls.getByLabel('Kiváltó esemény').locator('option').evaluateAll(options=>options.map(option=>option.value)),['click']);
  const targetControl=controls.getByLabel('Cél elem');
  assert.deepEqual(await targetControl.locator('option').evaluateAll(options=>options.map(option=>option.value)),[heading,secondHeading]);
  assert.match(await targetControl.locator('option').first().textContent(),/#first-anchor/);
  await targetControl.selectOption(heading);
  await editor.locator('#save').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Mentve'));
  const action={schemaVersion:1,event:'click',action:'jump-to-anchor',targetId:heading};
  assert.deepEqual(posts.at(-1).document.pages[pageId].nodes[button].interactions,[action]);
  assert.equal(posts.at(-1).publish,false);
  await live.reload();assert.equal(await liveNode(button).getAttribute('data-page-action'),null,'Save did not alter public output');
  await editor.reload();await selectButton();
  assert.equal(await controls.getByLabel('Művelet').inputValue(),'jump-to-anchor');
  const popup=editor.waitForEvent('popup');await editor.locator('#preview').click();
  const preview=await popup;preview.setDefaultTimeout(10000);
  const frame=preview.frameLocator('.preview-viewport'),previewNode=id=>frame.locator(`[data-page-node-id="${id}"]`);
  await previewNode(button).waitFor();
  assert.equal(await previewNode(button).getAttribute('data-page-action'),'jump-to-anchor');
  await previewNode(button).press('Enter');
  assert.equal(await previewNode(heading).evaluate(el=>document.activeElement===el),true);
  assert.equal(await previewNode(heading).evaluate(()=>location.hash),'#first-anchor');
  assert.equal(new URL(editor.url()).hash,'','preview does not rewrite the editor URL');
  await preview.close();
  await editor.locator('#publish').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  assert.equal(posts.at(-1).publish,true);
  await live.reload();await liveNode(button).waitFor();
  const readsBeforeJump=pageReads;
  await liveNode(button).focus();
  assert.equal(new URL(live.url()).hash,'','mere focus never jumps or rewrites history');
  await liveNode(button).press('Enter');
  assert.equal(new URL(live.url()).hash,'#first-anchor');
  assert.equal(new URL(live.url()).searchParams.get('campaign'),'kept');
  assert.equal(new URL(live.url()).searchParams.get('creator-tab'),'unrelated:1');
  assert.equal(await liveNode(heading).evaluate(el=>document.activeElement===el),true);
  assert.equal(await liveNode(heading).getAttribute('tabindex'),'-1','a temporary focus target is not a permanent Tab stop');
  assert.ok(await liveNode(heading).evaluate(el=>el.getBoundingClientRect().top>=document.querySelector('.site-header').getBoundingClientRect().bottom),'sticky header does not obscure the jumped heading');
  assert.deepEqual(await live.evaluate(()=>window.__anchorScrolls.filter(([id])=>id==='first-anchor').at(-1)),['first-anchor','instant']);
  assert.equal(pageReads,readsBeforeJump,'hash jump never navigates or refetches the page');
  await liveNode(secondButton).press('Enter');
  assert.equal(await liveNode(heading).getAttribute('tabindex'),null,'temporary tabindex removed after focus leaves');
  assert.equal(new URL(live.url()).hash,'#second-anchor');
  assert.equal(await liveNode(secondHeading).evaluate(el=>document.activeElement===el),true);
  await live.goBack();await live.waitForFunction(()=>location.hash==='#first-anchor'&&document.activeElement?.id==='first-anchor');
  await live.goForward();await live.waitForFunction(()=>location.hash==='#second-anchor'&&document.activeElement?.id==='second-anchor');
  assert.equal(pageReads,readsBeforeJump,'same-page Back/Forward never refetches the page');
  const direct=await browser.newPage();
  await direct.goto(initialUrl+'#first-anchor');
  await direct.waitForFunction(()=>document.activeElement?.id==='first-anchor','',{timeout:10000});
  assert.equal(await direct.locator('#first-anchor').evaluate(el=>el.getBoundingClientRect().top>=document.querySelector('.site-header').getBoundingClientRect().bottom),true,'async page render restores a direct authored hash');
  await direct.close();
  const narrow=await browser.newPage({viewport:{width:390,height:844}});
  await narrow.goto(initialUrl+'#second-anchor');
  await narrow.locator('#first-anchor').waitFor();
  assert.equal(await narrow.locator('#second-anchor').count(),0,'hidden breakpoint never focuses an absent anchor');
  await narrow.setViewportSize({width:1280,height:800});
  await narrow.waitForFunction(()=>document.activeElement?.id==='second-anchor');
  assert.equal(new URL(narrow.url()).hash,'#second-anchor','the requested anchor is resolved when a visible breakpoint renders it');
  await narrow.close();
  // DOM duplicates and a hidden destination cannot accidentally navigate/focus.
  await liveNode(heading).evaluate(el=>{const dup=document.createElement('span');dup.id=el.id;document.body.append(dup)});
  await liveNode(button).press('Enter');
  assert.equal(new URL(live.url()).hash,'#second-anchor');
  await live.evaluate(()=>document.querySelector('body > #first-anchor')?.remove());
  await liveNode(heading).evaluate(el=>el.hidden=true);
  await liveNode(button).press('Enter');
  assert.equal(new URL(live.url()).hash,'#second-anchor');
  await liveNode(heading).evaluate(el=>el.hidden=false);
  await live.emulateMedia({reducedMotion:'no-preference'});
  await liveNode(button).press('Enter');
  assert.equal(new URL(live.url()).hash,'#first-anchor');
  assert.deepEqual(await live.evaluate(()=>window.__anchorScrolls.filter(([id])=>id==='first-anchor').at(-1)),['first-anchor','smooth']);
  await live.waitForFunction(()=>{
    const heading=document.getElementById('first-anchor'),header=document.querySelector('.site-header');
    return heading.getBoundingClientRect().top>=header.getBoundingClientRect().bottom&&heading.getBoundingClientRect().top<150;
  });
  // A bound form must wait for actual successful acceptance, not a local
  // submit event, a forged event, or an unsuccessful HTTP result.
  const formState=createEditorState(structuredClone(published));
  execute(formState,{type:'element.add',payload:{type:'form',parentId:rootId,authored:true,props:{formId,formBindingVersion:1}}});
  const formNode=formState.selection.primaryId;
  activePage(formState).nodes[formNode].interactions=[{...action,event:'submit'}];
  published=structuredClone(formState.document);
  await live.goto(base+'/p/anchor?campaign=form');
  const form=liveNode(formNode).locator('form[data-public-form-runtime="1"]');
  await form.waitFor();
  await form.evaluate(el=>el.dispatchEvent(new CustomEvent('creator:form-submission-succeeded',{bubbles:true})));
  assert.equal(new URL(live.url()).hash,'');
  await form.getByRole('button',{name:'Küldés'}).click();
  assert.equal(formPosts,0,'invalid required field does not submit');
  await form.getByLabel('E-mail').fill('visitor@example.com');
  await form.getByRole('checkbox',{name:'Elfogadom az adatkezelési szabályokat.'}).check();
  await form.getByRole('button',{name:'Küldés'}).click();
  await form.getByRole('button',{name:'Küldés'}).waitFor();
  await live.waitForFunction(()=>!document.querySelector('form[data-public-form-runtime="1"] button[type="submit"]')?.disabled);
  assert.equal(formPosts,1);assert.equal(new URL(live.url()).hash,'','failed HTTP request does not trigger a jump');
  formPostOutcome='success';
  await form.getByRole('button',{name:'Küldés'}).click();
  await live.waitForFunction(()=>location.hash==='#first-anchor'&&document.activeElement?.id==='first-anchor');
  assert.equal(formPosts,2);
  assert.deepEqual(errors,[]);
});
