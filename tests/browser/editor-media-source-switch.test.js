import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import {createEditorState,activePage} from '../../public/editor-v2/core/state.js?v=20261205-public-parity-v1';
import {execute} from '../../public/editor-v2/core/commands.js?v=20261205-public-parity-v1';
const assetId='6b1c2e65-e46e-4764-b234-123456789abc';
const candidateAssetId='7b1c2e65-e46e-4764-b234-123456789abc';
const types=['image','gallery','carousel','video'];
const target=(document,pageId,ids,type)=>{const props=document.pages[pageId].nodes[ids[type]].props;return ['gallery','carousel'].includes(type)?props.items[0]:props;};
const keys=type=>type==='video'?['poster','posterAssetId']:['src','assetId'];
async function fixture(t,width){
 const state=createEditorState(createDocument()),pageId=state.document.activePageId,rootId=activePage(state).rootId,ids={};state.document.siteId='site-test';
 const first={src:'/fixture-old.svg',assetId,alt:'Saját képleírás',caption:'Megőrzött képaláírás',fit:'contain',focalX:23,focalY:67};
 const second={src:'/fixture-second.svg',alt:'Másik elem',caption:'Másik felirat',fit:'cover',focalX:50,focalY:50};
 for(const type of types){
  execute(state,{type:'element.add',payload:{type,parentId:rootId,style:{width:'320px'}}});ids[type]=state.selection.primaryId;
  const props=type==='image'?first:type==='video'?{src:'/fixture.webm',poster:'/fixture-old.svg',posterAssetId:assetId,controls:true,muted:true}:{items:[first,second]};
  execute(state,{type:'content.properties.set',payload:{nodeId:ids[type],patch:structuredClone(props)}});
 }
 let draft=structuredClone(state.document),published=structuredClone(draft),version=1,rejectNextSave=null;
 const original=structuredClone(draft),posts=[],writeAttempts=[],requests=[],errors=[],root=resolve(import.meta.dirname,'../../public');
 const video=await readFile(new URL('../fixtures/editor-sample.webm',import.meta.url));
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');requests.push({path:url.pathname,method:req.method});
  const json=(body,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(body));};
  if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'alice'}}});
  if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.has('archived')?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:version,isPublished:true}]});
  if(url.pathname==='/api/admin/editor'){
   if(req.method==='GET')return json({ok:true,data:{ownerUserId:'alice',page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
   let body='';for await(const chunk of req)body+=chunk;const saved=JSON.parse(body);writeAttempts.push(saved);
   if(rejectNextSave){const rejection=rejectNextSave;rejectNextSave=null;return json({ok:false,error:{message:rejection.message,code:rejection.code}},rejection.status);}
   posts.push(saved);draft=structuredClone(saved.document);version++;
   if(saved.publish)published=structuredClone(draft);
   return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(saved.publish)}});
  }
  if(url.pathname==='/api/public/pages'){
   // Exercise delayed public hydration after document.load, with no draft writes.
   await new Promise(resolve=>setTimeout(resolve,200));
   return json({ok:true,data:{id:pageId,slug:'test',title:'Test',content:published.pages[pageId]}});
  }
  if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
  if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
  if(url.pathname==='/api/admin/media'&&!url.searchParams.has('id'))return json({ok:true,data:{assets:[{id:assetId,name:'Közös kép.png',mimeType:'image/png',altText:'Médiatár leírás',caption:'Médiatár képaláírás',previewUrl:'/api/admin/media?id='+assetId},{id:candidateAssetId,name:'Képváltozat.png',mimeType:'image/png',altText:'',caption:'',previewUrl:'/api/admin/media?id='+candidateAssetId}],nextCursor:null}});
  if(url.pathname==='/api/admin/media'&&req.method==='HEAD'){res.writeHead(200,{'content-type':'image/png'});return res.end();}
  if(url.pathname.endsWith('.svg')||url.pathname.startsWith('/media/')||url.pathname==='/api/admin/media'){
   res.writeHead(200,{'content-type':'image/svg+xml'});return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4" fill="purple"/></svg>');
  }
  if(url.pathname==='/fixture.webm'){res.writeHead(200,{'content-type':'video/webm'});return res.end(video);}
  if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
  const file=resolve(root,'.'+(url.pathname==='/p/test'?'/visual-page.html':url.pathname));if(!file.startsWith(root+'/'))return res.writeHead(403).end();
  try{const contents=await readFile(file);res.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream'});res.end(contents);}catch{res.writeHead(404).end();}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(async()=>{await browser.close();await new Promise(done=>server.close(done));});
 const base='http://127.0.0.1:'+server.address().port;
 const editor=await browser.newPage({viewport:{width,height:900}}),live=await browser.newPage({viewport:{width,height:900}});
 for(const page of [editor,live]){page.setDefaultTimeout(8000);page.setDefaultNavigationTimeout(20000);page.on('pageerror',e=>errors.push(e.message));}
 await editor.goto(base+'/editor-v2/index.html');await live.goto(base+'/p/test');
 const node=(page,type)=>page.locator(`.creator-node[data-node-id="${ids[type]}"]`);
 const media=(page,type)=>['gallery','carousel'].includes(type)?node(page,type).locator(`.creator-${type}>figure`).first().locator('img'):node(page,type).locator(type==='video'?'video':'img');
 const source=async(page,type)=>{
  // Public loading is asynchronous after document.load; wait for the authored
  // node, not for the expected source (an intentionally cleared source is valid).
  if(page===live)await node(page,type).waitFor({state:'attached'});
  return (await media(page,type).count())?(await media(page,type).getAttribute(type==='video'?'poster':'src')||''):'';
 };
 const select=async type=>{await node(editor,type).evaluate(el=>el.click());if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();await editor.locator('.inspector-tabs button').nth(1).click();};
 const scope=type=>['gallery','carousel'].includes(type)?editor.locator('.content-repeater fieldset').first():editor.locator('.element-content-controls');
 const field=type=>scope(type).getByRole('textbox',{name:type==='video'?'Külső borítókép címe':'Külső média címe',exact:true});
 const picker=type=>scope(type).locator(`[data-content-key="${keys(type)[1]}"]`);
 const choose=async type=>{await picker(type).getByRole('button',{name:'Médiatár megnyitása'}).click();await picker(type).getByRole('button',{name:'Közös kép.png kiválasztása'}).click();};
 const save=async publish=>{await editor.locator(publish?'#publish':'#save').click();try{await editor.waitForFunction(pub=>document.querySelector('#saveStatus').textContent.startsWith(pub?'Publikálva':'Mentve'),publish);}catch(error){throw new Error(await editor.locator('#saveStatus').textContent(),{cause:error});}};
 return {editor,live,source,select,field,picker,choose,save,node,media,scope,errors,posts,writeAttempts,requests,original,ids,pageId,draft:()=>draft,rejectNextSave:(status=403,code=null,message='A szerkesztői hozzáférést visszavonták.')=>{rejectNextSave={status,code,message}}};
}

for(const width of [390,1366])test(`authored image/gallery/carousel/poster source changes preserve editing and Save/Publish at ${width}px`,async t=>{
 const f=await fixture(t,width);
 for(const type of types){
  await f.select(type);assert.equal(await f.field(type).inputValue(),'/fixture-old.svg');
  assert.equal(await f.source(f.editor,type),'/api/admin/media?id='+assetId);
  await f.picker(type).getByRole('button',{name:'Kép eltávolítása',exact:true}).click();
  assert.equal(await f.source(f.editor,type),'','clearing a persisted dual source cannot resurrect its URL');
  assert.equal(await f.field(type).inputValue(),'');
  assert.equal(await f.picker(type).getByRole('button',{name:'Médiatár megnyitása'}).evaluate(el=>el===document.activeElement),true);
  await f.editor.keyboard.press('Control+z');
  assert.equal(await f.field(type).inputValue(),'/fixture-old.svg');assert.equal(await f.source(f.editor,type),'/api/admin/media?id='+assetId);
  await f.choose(type);assert.equal(await f.field(type).inputValue(),'','asset selection synchronizes the existing URL control');
  await f.field(type).fill('javascript:alert(1)');assert.equal(await f.field(type).getAttribute('aria-invalid'),'true');
  assert.equal(await f.source(f.editor,type),'/api/admin/media?id='+assetId,'invalid input cannot clear a valid reference');
  await f.field(type).press('Escape');assert.equal(await f.field(type).inputValue(),'','Escape restores the companion-updated committed value');
  const url=`/fixture-${width}-${type}.svg`;
  await f.field(type).evaluate((el,url)=>{
   window.__mediaSourceInput=el;el.focus();el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
   el.value='/unfinished';el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true,inputType:'insertCompositionText',data:'/unfinished'}));
   window.__finishMediaComposition=()=>{
    el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:url}));el.value=url;el.setSelectionRange(url.length,url.length);
    el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:false,inputType:'insertText',data:url}));
   };
  },url);
  assert.equal(await f.source(f.editor,type),'/api/admin/media?id='+assetId,'unfinished IME must not change a reference');
  await f.editor.evaluate(()=>window.__finishMediaComposition());
  await f.editor.waitForFunction(()=>window.__mediaSourceInput.getAttribute('aria-invalid')!=='true'&&document.querySelector('.element-content-controls .editor-media-selected')===null);
  assert.equal(await f.source(f.editor,type),url);
  assert.equal(await f.field(type).evaluate(el=>el===window.__mediaSourceInput&&el===document.activeElement&&el.selectionStart===el.value.length),true,'URL updates keep the DOM node, caret and focus');
  await f.editor.keyboard.press('Control+z');assert.equal(await f.source(f.editor,type),'/api/admin/media?id='+assetId,'one Undo restores the entire source pair');
  await f.editor.keyboard.press('Control+Shift+z');assert.equal(await f.source(f.editor,type),url);
  assert.equal(f.posts.length,0,'source edits never auto-save or publish');
 }
 await f.save(false);const draft=f.posts.at(-1).document;
 for(const type of types){
  const props=target(draft,f.pageId,f.ids,type),[src,id]=keys(type);assert.equal(props[id],'');assert.equal(props[src],`/fixture-${width}-${type}.svg`);
  if(type==='video')assert.equal(props.src,'/fixture.webm');else{assert.equal(props.alt,'Saját képleírás');assert.equal(props.caption,'Megőrzött képaláírás');}
  if(['gallery','carousel'].includes(type))assert.deepEqual(draft.pages[f.pageId].nodes[f.ids[type]].props.items[1],f.original.pages[f.pageId].nodes[f.ids[type]].props.items[1]);
  await f.live.reload();assert.equal(await f.source(f.live,type),'/media/'+assetId,'Save must leave the published reference intact');
 }
 await f.editor.reload();
 for(const type of types){await f.select(type);assert.equal(await f.field(type).inputValue(),`/fixture-${width}-${type}.svg`);}
 await f.save(true);await f.live.reload();
 for(const type of types)assert.equal(await f.source(f.live,type),`/fixture-${width}-${type}.svg`);
 for(const type of types){await f.select(type);await f.choose(type);await f.picker(type).getByRole('button',{name:'Kép eltávolítása',exact:true}).click();assert.equal(await f.source(f.editor,type),'');}
 await f.save(false);await f.live.reload();
 for(const type of types)assert.equal(await f.source(f.live,type),`/fixture-${width}-${type}.svg`,'removing a draft reference cannot publish');
 const saves=f.posts.length;await f.editor.locator('#publish').click();
 await f.editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.includes('forrás'));
 assert.equal(f.posts.length,saves,'missing image sources still block publication');
 await f.live.reload();for(const type of types)assert.equal(await f.source(f.live,type),`/fixture-${width}-${type}.svg`);
 for(const type of ['image','gallery','carousel']){await f.select(type);await f.field(type).fill(`/fixture-repaired-${type}.svg`);}
 await f.save(true);await f.live.reload();
 assert.equal(await f.source(f.live,'video'),'');
 for(const type of ['image','gallery','carousel'])assert.equal(await f.source(f.live,type),`/fixture-repaired-${type}.svg`);
 const unexpectedRequests=f.requests.filter(r=>!(r.method==='GET'||(r.method==='POST'&&r.path==='/api/admin/editor')||(r.method==='PUT'&&r.path==='/api/admin/editor/preferences')||(r.method==='HEAD'&&r.path==='/api/admin/media')));
 assert.deepEqual(unexpectedRequests,[],'no file-deletion/upload calls; replacement verification is metadata-only HEAD');assert.deepEqual(f.errors,[]);
});

test('shared Media Picker fills only blank authored image descriptions and keeps Save separate from Publish',async t=>{
 const f=await fixture(t,390);
 for(const type of ['image','gallery','carousel']){
  await f.select(type);
  const row=f.scope(type);
  const alt=row.locator('[data-content-key="alt"] input, [data-content-key="alt"] textarea').first();
  const caption=row.locator('[data-content-key="caption"] input, [data-content-key="caption"] textarea').first();
  await alt.fill('');await caption.fill('');
  await f.choose(type);
  assert.equal(await alt.inputValue(),'Médiatár leírás','the asset alt text fills an empty authored field');
  assert.equal(await caption.inputValue(),'Médiatár képaláírás','the asset caption fills an empty authored field');
 }
 assert.equal(f.posts.length,0,'metadata prefill is a draft edit only');
 for(const type of ['image','gallery','carousel']){
  await f.select(type);const responsiveImage=f.scope(type);
  for(const key of ['tabletAssetId','mobileAssetId']){
   const picker=responsiveImage.locator(`[data-content-key="${key}"]`);
   await picker.getByRole('button',{name:'Médiatár megnyitása'}).click();
   await picker.getByRole('button',{name:'Közös kép.png kiválasztása'}).click();
   assert.equal(await picker.locator('.editor-media-selected').count(),1,`${type} ${key} shows its independent tenant Media Library selection`);
  }
 }
 await f.select('image');
 const variants=f.scope('image').locator('[data-content-key="responsiveAssets"]');
 await variants.getByRole('button',{name:'Képváltozatok hozzáadása'}).click();
 const variant=variants.locator(':scope > fieldset').first();
 await variant.getByRole('button',{name:/Médiatár megnyitása/}).click();
 await variant.getByRole('button',{name:/Képváltozat\.png kiválasztása/}).click();
 await variant.locator('input[type="range"]').evaluate(el=>{el.value='960';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))});
 assert.equal(await variant.locator('output').textContent(),'960px','the width descriptor is explained in pixels');
 await f.scope('image').locator('[data-content-key="sizes"] select').selectOption('(max-width: 640px) 100vw, 50vw');
 assert.equal(await f.media(f.editor,'image').getAttribute('srcset'),'/api/admin/media?id='+candidateAssetId+' 960w','Editor preview uses the private asset route for responsive candidates');
 for(const type of ['gallery','carousel']){
  await f.select(type);
  const item=f.scope(type),itemVariants=item.locator('[data-content-key="responsiveAssets"]');
  await itemVariants.getByRole('button',{name:'Képváltozatok hozzáadása'}).click();
  const itemVariant=itemVariants.locator(':scope > fieldset').first();
  await itemVariant.getByRole('button',{name:/Médiatár megnyitása/}).click();
  await itemVariant.getByRole('button',{name:/Képváltozat\.png kiválasztása/}).click();
  await itemVariant.locator('input[type="range"]').evaluate(el=>{el.value='640';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))});
  await item.locator('[data-content-key="sizes"] select').selectOption('(max-width: 640px) 100vw, 50vw');
  assert.equal(await f.media(f.editor,type).getAttribute('srcset'),'/api/admin/media?id='+candidateAssetId+' 640w',type+' row preview uses private tenant media candidates');
 }
 await f.save(false);
 assert.deepEqual(target(f.posts.at(-1).document,f.pageId,f.ids,'image').responsiveAssets,[{assetId:candidateAssetId,width:960}]);
 assert.equal(target(f.posts.at(-1).document,f.pageId,f.ids,'image').sizes,'(max-width: 640px) 100vw, 50vw');
 for(const type of ['gallery','carousel']){
  assert.deepEqual(target(f.posts.at(-1).document,f.pageId,f.ids,type).responsiveAssets,[{assetId:candidateAssetId,width:640}],type+' keeps candidates on its own image row');
  assert.equal(target(f.posts.at(-1).document,f.pageId,f.ids,type).sizes,'(max-width: 640px) 100vw, 50vw',type+' saves its layout size profile');
 }
 for(const type of ['image','gallery','carousel'])for(const key of ['tabletAssetId','mobileAssetId'])assert.equal(target(f.posts.at(-1).document,f.pageId,f.ids,type)[key],assetId,`${type} ${key} is saved in the draft`);
 await f.editor.reload();
 for(const type of ['image','gallery','carousel']){
  await f.select(type);
  const row=f.scope(type);
  assert.equal(await row.locator('[data-content-key="alt"] input, [data-content-key="alt"] textarea').first().inputValue(),'Médiatár leírás');
  assert.equal(await row.locator('[data-content-key="caption"] input, [data-content-key="caption"] textarea').first().inputValue(),'Médiatár képaláírás');
  assert.equal(await f.media(f.live,type).getAttribute('alt'),'Saját képleírás','draft metadata does not alter the published image');
  assert.equal(await f.node(f.live,type).locator('figcaption').first().textContent(),'Megőrzött képaláírás','draft metadata does not alter the published caption');
 }
 assert.equal(f.posts.at(-1).publish,false,'Save remains a draft-only operation');
 await f.editor.reload();
 for(const type of ['image','gallery','carousel'])for(const key of ['tabletAssetId','mobileAssetId'])assert.equal(target(f.draft(),f.pageId,f.ids,type)[key],assetId,`${type} ${key} survives Editor reload`);
 assert.equal(await f.node(f.live,'image').locator('picture source').count(),0,'saved art-direction remains private until separate Publish');
 assert.equal(await f.media(f.live,'image').getAttribute('srcset'),null,'a saved srcset candidate stays private until Publish');
 await f.save(true);await f.live.reload();
 assert.equal(await f.media(f.live,'image').getAttribute('srcset'),'/media/'+candidateAssetId+' 960w','separate Publish activates the width candidate on the public image');
 assert.equal(await f.media(f.live,'image').getAttribute('sizes'),'(max-width: 640px) 100vw, 50vw','the selected layout size profile reaches the published page');
 for(const type of ['gallery','carousel']){
  assert.equal(await f.media(f.live,type).getAttribute('srcset'),'/media/'+candidateAssetId+' 640w',type+' candidates reach the public renderer after separate Publish');
  assert.equal(await f.media(f.live,type).getAttribute('sizes'),'(max-width: 640px) 100vw, 50vw',type+' layout profile reaches the public renderer');
 }
 for(const type of ['image','gallery','carousel']){
  assert.equal(await f.media(f.live,type).getAttribute('alt'),'Médiatár leírás');
  assert.equal(await f.node(f.live,type).locator('figcaption').first().textContent(),'Médiatár képaláírás');
 }
 const publishedResponsive=f.node(f.live,'image').locator('picture');
 assert.equal(await publishedResponsive.locator('source[data-responsive-device=tablet]').getAttribute('srcset'),'/media/'+assetId);
 assert.equal(await publishedResponsive.locator('source[data-responsive-device=mobile]').getAttribute('srcset'),'/media/'+assetId);
 const publishedGalleryResponsive=f.node(f.live,'gallery').locator('figure').first().locator('picture');
 assert.equal(await publishedGalleryResponsive.locator('source[data-responsive-device=tablet]').getAttribute('srcset'),'/media/'+assetId);
 assert.equal(await publishedGalleryResponsive.locator('source[data-responsive-device=mobile]').getAttribute('srcset'),'/media/'+assetId);
 const publishedCarouselResponsive=f.node(f.live,'carousel').locator('figure').first().locator('picture');
 assert.equal(await publishedCarouselResponsive.locator('source[data-responsive-device=tablet]').getAttribute('srcset'),'/media/'+assetId);
 assert.equal(await publishedCarouselResponsive.locator('source[data-responsive-device=mobile]').getAttribute('srcset'),'/media/'+assetId);
 assert.equal(f.posts.at(-1).publish,true,'the selected metadata reaches the public page only after separate Publish');
 for(const type of ['image','gallery','carousel']){
  await f.select(type);
  await f.scope(type).locator('[data-content-key="decorative"] input[type="checkbox"]').check();
  assert.equal(await f.media(f.editor,type).getAttribute('alt'),'','explicitly decorative media is omitted from assistive image text');
 }
 const publishedBeforeDecorativeDraft=f.posts.length;
 await f.save(false);
 assert.equal(f.posts.length,publishedBeforeDecorativeDraft+1);
 for(const type of ['image','gallery','carousel']){
  assert.equal(target(f.posts.at(-1).document,f.pageId,f.ids,type).decorative,true,`${type} decorative state is saved in the draft`);
  assert.equal(await f.media(f.live,type).getAttribute('alt'),'Médiatár leírás','saving decorative state does not change the published image');
 }
 await f.editor.reload();
 for(const type of ['image','gallery','carousel']){
  await f.select(type);
  assert.equal(await f.scope(type).locator('[data-content-key="decorative"] input[type="checkbox"]').isChecked(),true,`${type} decorative choice survives Editor reload`);
 }
 await f.save(true);await f.live.reload();
 for(const type of ['image','gallery','carousel'])assert.equal(await f.media(f.live,type).getAttribute('alt'),'','separate Publish applies the intentional empty alt');
 assert.deepEqual(f.errors,[]);
});

test('media reference replacement can target only selected layers while retaining the page-wide mode',async t=>{
 const f=await fixture(t,1366);
 await f.editor.evaluate(()=>window.sanciEditor?.showLeftTab?.('layers',{save:false}));
 await f.editor.locator(`#layersTree .layer-row[data-node-id="${f.ids.image}"]`).click();
 await f.editor.locator('#layerWorkControls > summary').click();
 const replacement=f.editor.locator('.page-media-reference-replacement');
 await replacement.waitFor({state:'visible'});
 await replacement.locator('summary').click();
 await replacement.getByLabel('Média-hivatkozás csere hatóköre').selectOption('selection');
 assert.equal(await replacement.getByLabel('Cserélendő médiaazonosító').isDisabled(),false,await replacement.locator('[data-media-replacement-status]').textContent());
 await replacement.getByLabel('Cserélendő médiaazonosító').selectOption(assetId);
 assert.equal(await replacement.locator('.media-reference-location').count(),1,'the impact list contains references from the selected image only');
 await replacement.locator('.page-media-replacement-picker').getByRole('button',{name:'Médiatár megnyitása'}).click();
 await replacement.getByRole('button',{name:'Képváltozat.png kiválasztása'}).click();
 await replacement.locator('input[type="checkbox"]').check();
 assert.equal(f.posts.length,0,'choosing a replacement and reviewing selection scope do not save or publish');
 await replacement.getByRole('button',{name:'Hivatkozások cseréje a piszkozatban'}).click();
 try{await f.editor.waitForFunction(()=>document.querySelector('[data-media-replacement-status]')?.textContent.includes('cserélve a piszkozatban'));}
 catch(error){throw new Error(await replacement.locator('[data-media-replacement-status]').textContent(),{cause:error})}
 await f.save(false);
 const saved=f.posts.at(-1).document.pages[f.pageId];
 assert.equal(saved.nodes[f.ids.image].props.assetId,candidateAssetId,'the selected image changes');
 assert.equal(saved.nodes[f.ids.gallery].props.items[0].assetId,assetId,'an unselected gallery reference remains unchanged');
 assert.equal(saved.nodes[f.ids.carousel].props.items[0].assetId,assetId,'an unselected carousel reference remains unchanged');
 assert.equal(saved.nodes[f.ids.video].props.posterAssetId,assetId,'an unselected video poster remains unchanged');
 assert.deepEqual(f.errors,[]);
});

test('failed source commits preserve companion controls and the next edit starts from the last successful row',async t=>{
 const f=await fixture(t,1366);
 const results=await f.editor.evaluate(async({document:original,pageId,ids})=>{
  const {renderElementContentControls}=await import('/editor-v2/ui/element-content-controls.js?v=20261218-caption-vtt-upload-fallback-v1');const results=[];
  for(const type of ['image','gallery','carousel','video'])for(const mode of ['false','throw']){
   const node=structuredClone(original.pages[pageId].nodes[ids[type]]),before=structuredClone(node.props);let reject=true,lastPatch;
   const root=renderElementContentControls(node,{pending:()=>{},apply:patch=>{
    if(reject){if(mode==='throw')throw new Error('Fixture commit rejected');return false;}
    lastPatch=structuredClone(patch);Object.assign(node.props,patch);return true;
   }});window.document.body.append(root);
   const row=['gallery','carousel'].includes(type)?root.querySelector('fieldset'):root;
   const key=type==='video'?'poster':'src',id=type==='video'?'posterAssetId':'assetId';
   const input=row.querySelector(`[data-content-key="${key}"] input`),picker=row.querySelector(`[data-content-key="${id}"]`);
   picker.querySelector('.editor-media-selection button').click();
   const clearRejected=Boolean(picker.querySelector('.editor-media-selected'))&&input.value==='/fixture-old.svg';
   input.value='/fixture-next.svg';input.dispatchEvent(new InputEvent('input',{bubbles:true}));
   const inputRejected=input.getAttribute('aria-invalid')==='true'&&Boolean(picker.querySelector('.editor-media-selected'));
   input.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
   const restored=input.value==='/fixture-old.svg';reject=false;
   input.value='/fixture-next.svg';input.dispatchEvent(new InputEvent('input',{bubbles:true}));
   const value=['gallery','carousel'].includes(type)?node.props.items[0]:node.props;
   results.push({type,mode,clearRejected,inputRejected,restored,source:value[key],id:value[id],preview:!!picker.querySelector('.editor-media-selected'),
    secondPreserved:!before.items||JSON.stringify(before.items[1])===JSON.stringify(node.props.items[1]),patchKeys:Object.keys(lastPatch)});root.remove();
  }return results;
 },{document:f.original,pageId:f.pageId,ids:f.ids});
 for(const result of results){
  assert.equal(result.clearRejected,true,JSON.stringify(result));assert.equal(result.inputRejected,true);assert.equal(result.restored,true);
  assert.equal(result.source,'/fixture-next.svg');assert.equal(result.id,'');assert.equal(result.preview,false);assert.equal(result.secondPreserved,true);
  assert.deepEqual(result.patchKeys,['gallery','carousel'].includes(result.type)?['items']:[result.type==='video'?'poster':'src',result.type==='video'?'posterAssetId':'assetId']);
 }
 assert.equal(f.posts.length,0);assert.deepEqual(f.errors,[]);
});

test('a revoked editor Save keeps the local draft dirty and never changes the published page',async t=>{
 const f=await fixture(t,390);
 await f.select('image');
 const imageField=f.field('image');await imageField.fill('/revoked-membership-draft.svg');
 const previousDraft=structuredClone(f.draft()),previousPublished=await f.source(f.live,'image');
 f.rejectNextSave(403,'SITE_ACCESS_DENIED','Nincs megfelelő jogosultság ezen a webhelyen.');await f.editor.locator('#save').click();
 await f.editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentési hiba'));
 assert.equal(f.writeAttempts.length,1);assert.equal(f.writeAttempts[0].publish,false,'the rejected request is a Save, never a Publish');
 assert.equal(await imageField.inputValue(),'/revoked-membership-draft.svg','the unsaved local edit remains in the open Inspector');
 assert.deepEqual(f.draft(),previousDraft,'a denied Save leaves the server-side draft untouched');
 await f.live.reload();assert.equal(await f.source(f.live,'image'),previousPublished,'a denied Save cannot change public content');
 await f.save(false);
 assert.equal(f.posts.length,1,'the retained dirty document can be saved after access is restored');
 assert.equal(target(f.posts[0].document,f.pageId,f.ids,'image').src,'/revoked-membership-draft.svg');
 await f.live.reload();assert.equal(await f.source(f.live,'image'),previousPublished,'a successful Save still does not Publish');
 assert.deepEqual(f.errors,[]);
});

test('a revision conflict offers an export before explicitly discarding the dirty local draft',async t=>{
 const f=await fixture(t,390);
 await f.select('image');
 const imageField=f.field('image');await imageField.fill('/revision-conflict-local-draft.svg');
 const previousDraft=structuredClone(f.draft()),previousPublished=await f.source(f.live,'image');
 f.rejectNextSave(409,'REVISION_CONFLICT','A szerveren újabb oldalverzió található.');
 await f.editor.locator('#save').click();
 await f.editor.locator('#revisionConflict').waitFor({state:'visible'});
 assert.match(await f.editor.locator('#saveStatus').textContent(),/Verzióütközés.*helyi változat megőrizve/);
 assert.match(await f.editor.locator('#revisionConflictMessage').textContent(),/helyi módosításaid megmaradtak.*külön piszkozatként.*töltsd le a JSON-t/);
 assert.equal(await imageField.inputValue(),'/revision-conflict-local-draft.svg','the conflicted local Inspector value remains visible');
 assert.deepEqual(f.draft(),previousDraft,'a conflict response does not replace the server draft');
 assert.equal(f.posts.length,0,'the rejected stale write is not recorded as a successful save');
 await f.live.reload();assert.equal(await f.source(f.live,'image'),previousPublished,'a conflict cannot publish local content');

 await f.editor.evaluate(()=>{
  const originalClick=HTMLAnchorElement.prototype.click;
  window.__editorConflictExport=null;
  HTMLAnchorElement.prototype.click=function(){
   if(this.download?.includes('-draft-conflict-')){
    const filename=this.download,href=this.href;
    void fetch(href).then(response=>response.text()).then(text=>{window.__editorConflictExport={filename,text}});
    return;
   }
   return originalClick.call(this);
  };
 });
 await f.editor.getByRole('button',{name:'Helyi változat letöltése'}).click();
 await f.editor.waitForFunction(()=>Boolean(window.__editorConflictExport));
 const captured=await f.editor.evaluate(()=>window.__editorConflictExport);
 assert.match(captured.filename,/^sanci9517-[a-z0-9-]+-draft-conflict-.*\.json$/,'conflict export uses a safe, recognizable recovery filename');
 const exported=JSON.parse(captured.text);
 assert.equal(exported.format,'sanci9517-editor-conflict-draft');
 assert.equal(exported.pageId,f.pageId);
 assert.equal(exported.document.pages[f.pageId].nodes[f.ids.image].props.src,'/revision-conflict-local-draft.svg');

 f.editor.once('dialog',dialog=>dialog.accept());
 await f.editor.getByRole('button',{name:'Friss szerververzió betöltése'}).click();
 await f.editor.waitForFunction(()=>document.querySelector('#revisionConflict')?.hidden===true);
 await f.select('image');
 assert.equal(await f.field('image').inputValue(),'/fixture-old.svg','only explicit confirmation replaces the local draft with the latest server copy');
 assert.deepEqual(f.errors,[]);
});
