import {exerciseComposition} from './helpers/composition.js';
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
import {safeMediaUrl} from '../../public/editor-v2/core/element-content.js';
import './d06-media-archive-save-publish.test.js';

test('legacy and authored media share guarded source, caption, and Save/Publish behavior',async t=>{
  const model=createEditorState(createDocument());
  const pageId=model.document.activePageId,rootId=activePage(model).rootId,ids={};
  const corrupt={toString:'not callable',valueOf:'not callable'};
  const originalCorrupt={};
  const entries=[
    ['badImage','image','//untrusted.invalid/track.png'],
    ['badVideo','video','https://user:pass@untrusted.invalid/private.mp4'],
    ['badAudio','audio','relative/sound.mp3'],
    ['goodImage','image','/fixture.svg'],
    ['goodVideo','video','/fixture.webm'],
    ['goodAudio','audio','/fixture.webm'],
    ['corruptImage','image',corrupt],['corruptVideo','video',corrupt],['corruptAudio','audio',corrupt]
  ];
  for(const [key,type,src] of entries){
    const props={src,alt:'Tesztkép',...(key.startsWith('corrupt')?{assetId:corrupt,...(type==='image'?{alt:corrupt}:type==='video'?{poster:corrupt,posterAssetId:corrupt}:{})}:{})};
    execute(model,{type:'element.add',payload:{type,parentId:rootId,props}});
    ids[key]=model.selection.primaryId;
    if(key.startsWith('corrupt'))originalCorrupt[key]=structuredClone(activePage(model).nodes[ids[key]].props);
  }
  execute(model,{type:'element.add',payload:{type:'video',parentId:rootId,props:{src:'/fixture.webm',poster:'javascript:alert(1)'}}});
  ids.badPoster=model.selection.primaryId;
  execute(model,{type:'element.add',payload:{type:'image',parentId:rootId,props:{src:'',alt:''}}});
  ids.libraryImage=model.selection.primaryId;
  execute(model,{type:'element.add',payload:{type:'image',parentId:rootId,props:{src:'/fixture.svg',alt:'Responsive kép',tabletAssetId:'00000000-0000-4000-8000-000000000123',mobileAssetId:'00000000-0000-4000-8000-000000000124'}}});
  ids.responsiveImage=model.selection.primaryId;
  const mediaId='00000000-0000-4000-8000-000000000123',videoMediaId='00000000-0000-4000-8000-000000000124',captionMediaId='00000000-0000-4000-8000-000000000127';
  const audioMediaId='00000000-0000-4000-8000-000000000125',unavailablePosterId='00000000-0000-4000-8000-000000000126';
  execute(model,{type:'element.add',payload:{type:'video',parentId:rootId,props:{src:'/fixture.webm',assetId:videoMediaId}}});
  ids.libraryVideo=model.selection.primaryId;
  execute(model,{type:'element.add',payload:{type:'video',parentId:rootId}});
  ids.authoredVideo=model.selection.primaryId;
  execute(model,{type:'content.properties.set',payload:{nodeId:ids.authoredVideo,patch:{src:'/fixture.webm',controls:true}}});
  execute(model,{type:'element.add',payload:{type:'audio',parentId:rootId}});
  ids.authoredAudio=model.selection.primaryId;
  execute(model,{type:'content.properties.set',payload:{nodeId:ids.authoredAudio,patch:{src:'/fixture.webm',controls:true}}});
  execute(model,{type:'element.add',payload:{type:'video',parentId:rootId,props:{src:'/fixture.webm',poster:'/fixture.svg',posterAssetId:unavailablePosterId,controls:true,muted:false,autoplay:false,loop:false}}});
  ids.unavailablePoster=model.selection.primaryId;
  execute(model,{type:'element.add',payload:{type:'audio',parentId:rootId,props:{src:'/fixture.webm',assetId:audioMediaId}}});
  ids.libraryAudio=model.selection.primaryId;
  assert.equal(safeMediaUrl('//untrusted.invalid/track.png'),'');
  assert.equal(safeMediaUrl('https://user:pass@untrusted.invalid/private.mp4'),'');
  assert.equal(safeMediaUrl('relative/sound.mp3'),'');
  assert.equal(safeMediaUrl('/fixture.svg'),'/fixture.svg');

  let draft=structuredClone(model.document),published=structuredClone(draft),revision=1;
  const posts=[],errors=[],externalRequests=[];
  const publicDir=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'test',title:'Test',content:draft,revision,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+revision,version:revision}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);
      draft=structuredClone(request.document);revision++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version:revision,revisionId:'revision-'+revision,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/admin/media'&&!url.searchParams.has('id')){
      const playable=url.searchParams.get('mime');
      const asset=playable==='video'?{id:videoMediaId,name:'bemutatkozas.webm',mimeType:'video/webm',altText:'Bemutatkozó videó',previewUrl:'/api/admin/media?id='+videoMediaId}:playable==='audio'?{id:audioMediaId,name:'hangminta.wav',mimeType:'audio/wav',altText:'',previewUrl:'/api/admin/media?id='+audioMediaId}:playable==='text/vtt'?{id:captionMediaId,name:'felirat.vtt',mimeType:'text/vtt',altText:'',previewUrl:'/api/admin/media?id='+captionMediaId}:{id:mediaId,name:'saját-kép.png',mimeType:'image/png',altText:'Médiatárból választott kép',previewUrl:'/api/admin/media?id='+mediaId};
      return json({ok:true,data:{assets:[asset],nextCursor:null}});
    }
    if(url.pathname==='/api/admin/media'&&url.searchParams.get('id')===unavailablePosterId){res.statusCode=404;return json({ok:false,error:{message:'Media asset is unavailable'}})}
    if((url.pathname==='/api/admin/media'&&(url.searchParams.get('id')===mediaId||url.searchParams.get('id')===videoMediaId||url.searchParams.get('id')===audioMediaId||url.searchParams.get('id')===captionMediaId))||url.pathname==='/media/'+mediaId||url.pathname==='/media/'+videoMediaId||url.pathname==='/media/'+audioMediaId||url.pathname==='/media/'+captionMediaId){
      if(url.searchParams.get('id')===captionMediaId||url.pathname==='/media/'+captionMediaId){res.setHeader('content-type','text/vtt');return res.end('WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nTesztfelirat\n')}
      const isAudio=url.searchParams.get('id')===audioMediaId||url.pathname==='/media/'+audioMediaId;
      res.setHeader('content-type',isAudio?'audio/wav':'image/svg+xml');
      return res.end(isAudio?Buffer.alloc(16):'<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="#56f"/></svg>');
    }
    if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:false,user:null}});
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Test',description:'',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
    const target=resolve(publicDir,'.'+(url.pathname==='/p/test'?'/visual-page.html':url.pathname));
    if(!target.startsWith(publicDir+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.js':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml'}[extname(target)]||'application/octet-stream');res.end(await readFile(target))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const base='http://127.0.0.1:'+server.address().port;
  const editor=await browser.newPage({viewport:{width:1366,height:900}});
  const viewer=await browser.newPage({viewport:{width:1440,height:900}});
  for(const [name,page] of [['editor',editor],['public',viewer]]){
    // Keep the browser assertions strict while allowing the serial full-suite
    // run enough time to schedule locator work after long preceding cases.
    page.setDefaultTimeout(15000);
    page.setDefaultNavigationTimeout(30000);
    page.on('pageerror',error=>errors.push(name+': '+error.message));
    page.on('request',request=>{if(request.url().includes('untrusted.invalid'))externalRequests.push(request.url())});
  }
  const canvasNode=id=>editor.locator(`.node[data-node-id="${id}"]`);
  const publishedNode=id=>viewer.locator(`[data-node-id="${id}"]`);

  await editor.goto(base+'/editor-v2/index.html');
  await viewer.goto(base+'/p/test');
  await canvasNode(ids.goodImage).waitFor();
  await publishedNode(ids.goodImage).waitFor();
  const responsiveImage=publishedNode(ids.responsiveImage);
  assert.equal(await responsiveImage.evaluate(el=>el.tagName.toLowerCase()),'picture','caption-free legacy images keep art direction on the native picture element');
  assert.equal(await responsiveImage.locator('source[data-responsive-device=tablet]').getAttribute('srcset'),'/media/00000000-0000-4000-8000-000000000123');
  assert.equal(await responsiveImage.locator('source[data-responsive-device=mobile]').getAttribute('srcset'),'/media/00000000-0000-4000-8000-000000000124');
  if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
  for(const [key,label] of [['libraryVideo','Videó'],['libraryAudio','Hang']]){
    await canvasNode(ids[key]).evaluate(el=>el.click());
    await editor.getByRole('tab',{name:'Tartalom és szöveg'}).click();
    const picker=editor.locator('.legacy-media-inspector .editor-media-picker').first();
    const selected=picker.locator('.editor-media-selected');
    assert.equal(await selected.evaluate(el=>el.tagName),'SPAN',`${label}: an existing media ID must not be previewed as a broken image`);
    assert.equal(await selected.getAttribute('aria-label'),`Kiválasztott ${label.toLowerCase()}`,`${label}: existing selection must retain its media kind`);
    assert.equal(await picker.locator('.editor-media-selection button').textContent(),`${label} eltávolítása`,`${label}: removal action must name its actual media kind`);
    const source=editor.locator('.legacy-media-inspector').getByRole('textbox',{name:`${label} URL`,exact:true});
    const tag=key==='libraryVideo'?'video':'audio',asset=key==='libraryVideo'?videoMediaId:audioMediaId;
    assert.equal(await source.inputValue(),'/fixture.webm','persisted dual-source value is shown without a write');
    await picker.locator('.editor-media-selection button').click();
    assert.equal(await source.inputValue(),'','explicit clear removes stored URL as well as asset ID');
    assert.equal(await canvasNode(ids[key]).locator(`.media-preview ${tag}`).count(),0,'stale external source cannot revive on Canvas');
    await editor.keyboard.press('Control+z');
    assert.equal(await source.inputValue(),'/fixture.webm','one Undo restores both legacy source fields');
    assert.equal(await canvasNode(ids[key]).locator(`.media-preview ${tag}`).getAttribute('src'),'/api/admin/media?id='+asset);
    assert.equal(posts.length,0,'legacy source commands do not call Save or Publish');
  }
  for(const [key,mediaType] of [['badImage','img'],['badVideo','video'],['badAudio','audio']]){
    assert.equal(await canvasNode(ids[key]).locator('.media-preview '+mediaType).count(),0,key+' rejected on Editor Canvas');
    assert.equal(await publishedNode(ids[key]).locator(mediaType).count(),0,key+' rejected in public DOM');
    assert.equal(await publishedNode(ids[key]).count(),1,'legacy placeholder survives for '+key);
  }
  for(const [key,mediaType] of [['goodImage','img'],['goodVideo','video'],['goodAudio','audio']]){
    assert.equal(await canvasNode(ids[key]).locator('.media-preview '+mediaType).count(),1,key+' rendered on Canvas');
    assert.equal(await publishedNode(ids[key]).evaluate(el=>el.tagName.toLowerCase()),mediaType,key+' rendered publicly as the media element itself');
  }
  assert.deepEqual(externalRequests,[],'invalid external media never makes a network request');

  // Inspectors for legacy media must allow repair rather than displaying a
  // generic "missing detailed editor" message.
  await canvasNode(ids.badImage).evaluate(el=>el.click());
  if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
  await editor.getByRole('tab',{name:'Tartalom és szöveg'}).click();
  const inspector=editor.locator('.legacy-media-inspector');
  await inspector.waitFor();
  const assertDescribes=async(control,message,name)=>{
    const ids=(await control.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean);
    const id=await message.getAttribute('id');
    assert.ok(id&&ids.includes(id),`${name} points to its validation message`);
    assert.equal(ids.filter(value=>value===id).length,1,`${name} references the validation message exactly once`);
    assert.equal(await control.evaluate((element,id)=>document.getElementById(id)?.getAttribute('role')==='status',id),true,`${name} resolves to a live status message`);
  };
  for(const width of [390,1366]){
    await editor.setViewportSize({width,height:900});
    for(const [key,type,label] of [['corruptImage','image','Kép URL'],['corruptVideo','video','Videó URL'],['corruptAudio','audio','Hang URL']]){
      await canvasNode(ids[key]).evaluate(el=>el.click());
      if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
      await editor.getByRole('tab',{name:'Tartalom és szöveg'}).click();
      assert.equal(await canvasNode(ids[key]).evaluate(el=>el.classList.contains('selected')),true,`${width}px: persisted warning does not prevent selecting ${key}`);
      const storedWarning=inspector.locator('.legacy-media-type-warning');await storedWarning.waitFor();
      assert.equal(await storedWarning.getAttribute('data-validation-kind'),'stored');
      const mediaPickerAccessibility=await inspector.locator('.editor-media-picker').evaluateAll(pickers=>pickers.map(picker=>({role:picker.getAttribute('role'),labelledBy:picker.getAttribute('aria-labelledby'),labelText:document.getElementById(picker.getAttribute('aria-labelledby'))?.textContent.trim()})));
      const expectedPickerLabels=type==='image'?['Kép a Médiatárból','Tablet kép a Médiatárból','Mobil kép a Médiatárból']:type==='video'?['Videó a Médiatárból','Videó borítóképe a Médiatárból','Videó felirata a Médiatárból']:['Hang a Médiatárból','Hang átirata / felirata a Médiatárból'];
      assert.deepEqual(mediaPickerAccessibility.map(item=>item.labelText),expectedPickerLabels,`${type}: each media picker is named by a visible field label`);
      assert.ok(mediaPickerAccessibility.every(item=>item.role==='group'&&item.labelledBy),`${type}: each media picker exposes its named group semantics`);
      await assertDescribes(inspector.getByRole('textbox',{name:label,exact:true}),storedWarning,`${type} source`);
      await assertDescribes(inspector.locator('.editor-media-picker').first().getByRole('button',{name:'Médiatár megnyitása'}),storedWarning,`${type} media picker`);
      if(type==='image')await assertDescribes(inspector.getByRole('textbox',{name:'Kép leírása (alt)'}),storedWarning,'image alt');
      if(type==='video')await assertDescribes(inspector.getByRole('textbox',{name:'Videó borítókép URL'}),storedWarning,'video poster');
      const expectedRoutes=(type==='image'
        ?['src','assetId','tabletAssetId','mobileAssetId','alt','caption','objectFit','ratio','ratioCustom','ratioTabletCustom','ratioMobileCustom','focalX','focalY','loading','decorative']
        :type==='video'
          ?['src','assetId','controls','loop','muted','autoplay','poster','posterAssetId','captionsAssetId','captionsLanguage']
          :['src','assetId','controls','loop','captionsAssetId','captionsLanguage']).map(key=>'props.'+key);
      const renderedRoutes=await inspector.locator('[data-inspector-command="element.update"]').evaluateAll(controls=>controls.map(control=>control.dataset.inspectorKey));
      assert.deepEqual(renderedRoutes,expectedRoutes,type+' Inspector fields expose their exact Page Model routes');
      const source=inspector.getByRole('textbox',{name:label,exact:true});
      assert.equal(await source.inputValue(),'','malformed source must not be coerced into an input');
      if(type==='image')assert.equal(await inspector.getByRole('textbox',{name:'Kép leírása (alt)'}).inputValue(),'');
      if(type==='video')assert.equal(await inspector.getByRole('textbox',{name:'Videó borítókép URL'}).inputValue(),'');
      assert.equal(await canvasNode(ids[key]).locator('.media-preview '+(type==='image'?'img':type)).count(),0);
      await source.fill(type==='image'?'/fixture.svg':'/fixture.webm');await source.press('Tab');
      await canvasNode(ids[key]).locator('.media-preview '+(type==='image'?'img':type)).waitFor({state:'attached'});
      await editor.keyboard.press('Control+z');
      assert.equal(await source.inputValue(),'','Undo restores malformed stored data safely');
      await editor.keyboard.press('Control+Shift+z');assert.match(await source.inputValue(),/^\/fixture\./);
      await editor.keyboard.press('Control+z');assert.equal(await source.inputValue(),'');
      assert.equal(posts.length,0,'inspection and command edits never auto-save/publish');
    }
  }
  await canvasNode(ids.badImage).evaluate(el=>el.click());
  assert.deepEqual(errors,[],'all malformed legacy media Inspectors must remain usable');
  const invalidSource=inspector.getByRole('textbox',{name:'Kép URL'});
  const invalidSourceWarning=inspector.locator('.property-validation[role="status"]:not(:empty)');
  assert.equal(await invalidSourceWarning.count(),1,'invalid URL is explained to the editor user');
  let invalidSourceWarningId=await invalidSourceWarning.getAttribute('id');
  await assertDescribes(invalidSource,invalidSourceWarning,'invalid image URL');
  assert.equal(posts.length,0,'selecting and inspecting the node cannot persist or publish');
  // A genuinely uncommitted invalid candidate must still prevent selection;
  // unlike the pre-existing warning, dismissing it needs an explicit Escape.
  await invalidSource.fill('//untrusted.invalid/transient.png');
  assert.equal(await invalidSource.getAttribute('aria-invalid'),'true');
  await canvasNode(ids.goodImage).evaluate(el=>el.click());
  assert.equal(await canvasNode(ids.badImage).evaluate(el=>el.classList.contains('selected')),true,'invalid transient media input blocks a selection change');
  assert.equal(await invalidSource.inputValue(),'//untrusted.invalid/transient.png','failed selection retains the pending candidate');
  await invalidSource.press('Escape');
  assert.equal(await invalidSource.inputValue(),'//untrusted.invalid/track.png','Escape restores the stored value without changing the model');
  assert.equal(await invalidSource.getAttribute('aria-invalid'),null);
  await canvasNode(ids.goodImage).evaluate(el=>el.click());
  assert.equal(await canvasNode(ids.goodImage).evaluate(el=>el.classList.contains('selected')),true,'the stored warning alone no longer blocks selection');
  await canvasNode(ids.badImage).evaluate(el=>el.click());
  await invalidSourceWarning.waitFor();
  assert.equal(await invalidSourceWarning.getAttribute('data-validation-kind'),'stored');
  invalidSourceWarningId=await invalidSourceWarning.getAttribute('id');
  await inspector.getByRole('textbox',{name:'Kép URL'}).fill('/fixture.svg');
  await inspector.getByRole('textbox',{name:'Kép URL'}).press('Tab');
  await canvasNode(ids.badImage).locator('.media-preview img').waitFor();
  assert.equal(await inspector.locator('.property-validation[role="status"]:not(:empty)').count(),0,'warning disappears once URL is repaired');
  assert.ok(!(await invalidSource.getAttribute('aria-describedby')||'').split(/\s+/).includes(invalidSourceWarningId),'resolved warnings are removed from the field description relationship');
  await canvasNode(ids.badPoster).evaluate(el=>el.click());
  await editor.getByRole('tab',{name:'Tartalom és szöveg'}).click();
  const posterField=inspector.getByRole('textbox',{name:'Videó borítókép URL'});
  const posterWarning=inspector.locator('.property-validation[role="status"]:not(:empty)');
  assert.equal(await posterWarning.count(),1,'unsafe video poster URL receives a warning');
  const posterWarningId=await posterWarning.getAttribute('id');
  await assertDescribes(posterField,posterWarning,'unsafe video poster URL');
  const posterPicker=inspector.locator('.editor-media-picker').nth(1).getByRole('button',{name:'Médiatár megnyitása'});
  await assertDescribes(posterPicker,posterWarning,'unsafe video poster media picker');
  await posterField.fill('/fixture.svg');await posterField.press('Tab');
  await canvasNode(ids.badPoster).locator('.media-preview video').waitFor();
  assert.equal(await inspector.locator('.property-validation[role="status"]:not(:empty)').count(),0,'poster warning clears after a valid repair');
  assert.ok(!(await posterField.getAttribute('aria-describedby')||'').split(/\s+/).includes(posterWarningId),'repaired poster field no longer references stale warning');
  await posterPicker.click();await inspector.getByRole('button',{name:'saját-kép.png kiválasztása'}).click();
  assert.equal(await posterField.inputValue(),'','asset poster selection clears the external poster URL');
  assert.equal(await canvasNode(ids.badPoster).locator('.media-preview video').getAttribute('poster'),'/api/admin/media?id='+mediaId);
  await editor.keyboard.press('Control+z');assert.equal(await posterField.inputValue(),'/fixture.svg','one Undo restores the previous poster URL');
  assert.equal(await canvasNode(ids.badPoster).locator('.media-preview video').getAttribute('poster'),'/fixture.svg');
  await canvasNode(ids.goodVideo).evaluate(el=>el.click());
  await editor.getByRole('tab',{name:'Tartalom és szöveg'}).click();
  const controlsField=inspector.getByRole('checkbox',{name:'Lejátszóvezérlők megjelenítése'});
  const mutedField=inspector.getByRole('checkbox',{name:'Videó némítása'});
  const autoplayField=inspector.getByRole('checkbox',{name:'Automatikus videóindítás (csak némítva)'});
  await controlsField.uncheck();
  const controlsWarning=inspector.getByText(/videó vezérlői csak némítva induló háttérvideónál rejthetők el/i);
  await controlsWarning.waitFor();
  assert.match(await controlsWarning.textContent(),/vezérlői csak némítva induló háttérvideónál rejthetők el/i);
  assert.equal(await controlsWarning.getAttribute('data-validation-kind'),'publication','draft Save can preserve a recoverable playback choice');
  const controlsWarningId=await controlsWarning.getAttribute('id');
  assert.ok((await controlsField.getAttribute('aria-describedby')||'').split(/\s+/).includes(controlsWarningId),'hidden foreground controls warning is associated with its checkbox');
  await autoplayField.check();
  const autoplayWarning=inspector.getByText(/automatikus videóindítás csak némítva publikálható/i);
  assert.match(await autoplayWarning.textContent(),/automatikus videóindítás csak némítva publikálható/i,'unmuted autoplay has an explicit warning');
  await mutedField.check();
  assert.equal(await inspector.locator('.property-validation[role="status"]:not(:empty)').count(),0,'muted autoplay is a valid controls-free background-video mode');
  await controlsField.check();
  await autoplayField.uncheck();
  await mutedField.uncheck();
  assert.equal(await inspector.locator('.property-validation[role="status"]:not(:empty)').count(),0,'restoring visible controls clears playback warnings');
  const editablePoster=inspector.getByRole('textbox',{name:'Videó borítókép URL'});
  await editablePoster.fill('javascript:alert(1)');await editablePoster.press('Tab');
  assert.equal(await editablePoster.getAttribute('aria-invalid'),'true','new unsafe poster URL is rejected by the Inspector');
  assert.equal(posts.length,0,'rejected unsafe poster remains a local invalid draft and cannot reach the Save API');
  assert.equal(await canvasNode(ids.goodVideo).locator('.media-preview video').getAttribute('poster'),null,'rejected unsafe URL never reaches the Canvas');
  await editablePoster.fill('/fixture.svg');await editablePoster.press('Tab');
  assert.equal(await editablePoster.getAttribute('aria-invalid'),null,'safe poster repair clears the invalid draft state');
  assert.equal(await canvasNode(ids.goodVideo).locator('.media-preview video').getAttribute('poster'),'/fixture.svg','safe poster repair reaches the Canvas');
  await editablePoster.fill('');await editablePoster.press('Tab');
  await canvasNode(ids.goodAudio).evaluate(el=>el.click());
  await editor.getByRole('tab',{name:'Tartalom és szöveg'}).click();
  const editableSource=inspector.getByRole('textbox',{name:'Hang URL'});
  await editableSource.fill('javascript:alert(1)');await editableSource.press('Tab');
  assert.equal(await editableSource.getAttribute('aria-invalid'),'true','new unsafe media source URL is rejected by the Inspector');
  assert.equal(await canvasNode(ids.goodAudio).locator('.media-preview audio').getAttribute('src'),'/fixture.webm','rejected source URL never reaches the Canvas');
  assert.equal(posts.length,0,'rejected unsafe media URLs cannot reach the Save API');
  await editableSource.fill('/fixture.webm?repaired=1');await editableSource.press('Tab');
  assert.equal(await editableSource.getAttribute('aria-invalid'),null,'safe source repair clears the invalid draft state');
  assert.equal(await canvasNode(ids.goodAudio).locator('.media-preview audio').getAttribute('src'),'/fixture.webm?repaired=1','safe source repair reaches the Canvas');
  await editableSource.fill('/fixture.webm');await editableSource.press('Tab');
  await canvasNode(ids.badImage).evaluate(el=>el.click());
  await editor.getByRole('tab',{name:'Tartalom és szöveg'}).click();
  await inspector.getByRole('textbox',{name:'Kép leírása (alt)'}).fill('Javított képleírás');
  await inspector.getByRole('textbox',{name:'Kép leírása (alt)'}).press('Tab');
  await inspector.getByRole('textbox',{name:'Képaláírás (opcionális)'}).fill('A javított kép képaláírása');
  await inspector.getByRole('textbox',{name:'Képaláírás (opcionális)'}).press('Tab');
  await inspector.getByRole('combobox',{name:'Kép illesztése'}).selectOption('contain');
  assert.equal(await canvasNode(ids.badImage).locator('img').getAttribute('alt'),'Javított képleírás');
  assert.equal(await canvasNode(ids.badImage).locator('figcaption').textContent(),'A javított kép képaláírása');
  assert.equal(await canvasNode(ids.badImage).locator('img').evaluate(el=>getComputedStyle(el).objectFit),'contain');
  assert.equal(await publishedNode(ids.badImage).locator('img').count(),0,'public site unchanged before Save and Publish');

  for(const width of [390,1366]){
    await editor.setViewportSize({width,height:900});
    for(const [key,label,tag,attribute,before,final] of [
      ['badImage','Kép URL','img','src','/fixture.svg','/fixture.svg?ime=1'],
      ['badImage','Kép leírása (alt)','img','alt','Javított képleírás','Végleges képleírás'],
      ['badImage','Képaláírás (opcionális)','figcaption',undefined,'A javított kép képaláírása','Végleges képaláírás'],
      ['goodVideo','Videó URL','video','src','/fixture.webm','/fixture.webm?ime=1'],
      ['goodVideo','Videó borítókép URL','video','poster','/fixture.svg','/fixture.svg?ime=2'],
      ['goodAudio','Hang URL','audio','src','/fixture.webm','/fixture.webm?ime=1']
    ]){
      await canvasNode(ids[key]).evaluate(el=>el.click());
      if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
      const input=inspector.getByRole('textbox',{name:label,exact:true});
      if(attribute==='poster'){await input.fill(before);await input.press('Tab');}
      await exerciseComposition({page:editor,input,selector:`.node[data-node-id="${ids[key]}"] .media-preview ${tag}`,attribute,before,final,posts,restart:true,attemptBlocked:async()=>{
        if(key==='badImage'){
          const fit=inspector.getByRole('combobox',{name:'Kép illesztése'});await fit.selectOption('fill');assert.equal(await fit.inputValue(),'contain');
          const decorative=inspector.getByRole('checkbox',{name:'Csak díszítő kép'});await decorative.click();assert.equal(await decorative.isChecked(),false);
          const range=inspector.getByRole('slider',{name:'Kivágás vízszintesen'}),oldValue=await range.inputValue();
          await range.evaluate(el=>{el.value='13';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));});
          assert.equal(await range.inputValue(),oldValue);assert.equal(await range.locator('..').locator('output').textContent(),oldValue+'%');
        }else{
          const controls=inspector.getByRole('checkbox',{name:'Lejátszóvezérlők megjelenítése'});await controls.click();assert.equal(await controls.isChecked(),true);
        }
        if(key!=='goodAudio'){
          await inspector.getByRole('button',{name:'Médiatár megnyitása'}).first().click();
          await inspector.getByRole('button',{name:key==='goodVideo'?'bemutatkozas.webm kiválasztása':'saját-kép.png kiválasztása'}).click();
          assert.equal(await inspector.locator('.editor-media-selected').count(),0,'a pending composition blocks media-library selection');
          await inspector.getByRole('button',{name:'Médiatár bezárása'}).first().click();
        }
      },otherInput:key==='badImage'?inspector.getByRole('textbox',{name:label==='Kép URL'?'Kép leírása (alt)':'Kép URL',exact:true}):key==='goodVideo'?inspector.getByRole('textbox',{name:label==='Videó URL'?'Videó borítókép URL':'Videó URL',exact:true}):undefined}).catch(error=>{assert.equal(posts.length,0,'unfinished legacy media composition cannot reach the Editor API');error.message=`${width}px ${key}.${label}: ${error.message}`;throw error;});
      await input.fill(attribute==='poster'?'':before);await input.press('Tab');
    }
  }
  await canvasNode(ids.badImage).evaluate(el=>el.click());
  await editor.locator('#save').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
  assert.equal(posts.at(-1).publish,false,'Save only persists the draft');
  for(const [key,props] of Object.entries(originalCorrupt))assert.deepEqual(posts.at(-1).document.pages[pageId].nodes[ids[key]].props,props,'opening the Inspector must not silently normalize persisted '+key);
  await viewer.reload();
  assert.equal(await publishedNode(ids.badImage).locator('img').count(),0,'Save never updates the published invalid media');

  await editor.locator('#publish').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
  assert.equal(posts.at(-1).publish,true);
  await viewer.reload();
  const repaired=publishedNode(ids.badImage);
  await repaired.waitFor();
  assert.equal(await repaired.evaluate(el=>el.tagName.toLowerCase()),'figure');
  assert.match(await repaired.locator('img').getAttribute('src'),/\/fixture\.svg$/);
  assert.equal(await repaired.locator('img').getAttribute('alt'),'Javított képleírás');
  assert.equal(await repaired.locator('figcaption').textContent(),'A javított kép képaláírása');
  assert.equal(await repaired.locator('img').evaluate(el=>getComputedStyle(el).objectFit),'contain');
  const publishedPoster=publishedNode(ids.badPoster);
  assert.equal(await publishedPoster.evaluate(el=>el.tagName.toLowerCase()),'video');
  assert.equal(await publishedPoster.evaluate(el=>new URL(el.getAttribute('poster'),location.href).pathname),'/fixture.svg','the repaired legacy poster is published only with the explicit Publish action');

  // A draft may keep a poster asset reference after that image has been
  // archived or removed. Recovery must clear only poster fields, preserve the
  // playable video settings, and still honor the separate Save/Publish edge.
  const stalePosterNode=canvasNode(ids.unavailablePoster),publishedStalePoster=publishedNode(ids.unavailablePoster);
  const publicBeforePosterRecovery=await publishedStalePoster.evaluate(el=>({tag:el.tagName.toLowerCase(),src:el.matches('video')?el.getAttribute('src'):el.querySelector('video')?.getAttribute('src')??null,poster:el.matches('video')?el.getAttribute('poster'):el.querySelector('video')?.getAttribute('poster')??null}));
  await stalePosterNode.evaluate(el=>el.click());
  await editor.getByRole('tab',{name:'Tartalom és szöveg'}).click();
  const stalePosterPicker=inspector.locator('.editor-media-picker').nth(1);
  await stalePosterPicker.locator('.editor-media-selection.is-unavailable').waitFor();
  assert.match(await stalePosterPicker.locator('[role="status"]').textContent(),/nem érhető el/,
    'an archived or deleted video poster is announced as unavailable');
  const beforePosterRecovery=posts.length;
  await stalePosterPicker.getByRole('button',{name:'Kép eltávolítása'}).click();
  assert.equal(posts.length,beforePosterRecovery,'clearing an unavailable poster never auto-saves or publishes');
  const recoveredCanvasVideo=stalePosterNode.locator('.media-preview video');
  assert.equal(await recoveredCanvasVideo.getAttribute('poster'),null,'explicit poster clear removes the stale private preview');
  assert.equal(await recoveredCanvasVideo.getAttribute('src'),'/fixture.webm','poster repair preserves the independent playable video source');
  await editor.locator('#save').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
  assert.equal(posts.at(-1).publish,false,'poster recovery persists as a draft before the separate Publish');
  const savedPosterVideo=posts.at(-1).document.pages[pageId].nodes[ids.unavailablePoster].props;
  assert.deepEqual({poster:savedPosterVideo.poster,posterAssetId:savedPosterVideo.posterAssetId,src:savedPosterVideo.src,assetId:savedPosterVideo.assetId??'',controls:savedPosterVideo.controls},
    {poster:'',posterAssetId:'',src:'/fixture.webm',assetId:'',controls:true},'Save clears only the unavailable poster fields and preserves video source/control settings');
  await viewer.reload();
  assert.deepEqual(await publishedStalePoster.evaluate(el=>({tag:el.tagName.toLowerCase(),src:el.matches('video')?el.getAttribute('src'):el.querySelector('video')?.getAttribute('src')??null,poster:el.matches('video')?el.getAttribute('poster'):el.querySelector('video')?.getAttribute('poster')??null})),
    publicBeforePosterRecovery,'draft Save leaves the previous published poster state unchanged');
  await editor.reload();
  await stalePosterNode.evaluate(el=>el.click());
  await editor.getByRole('tab',{name:'Tartalom és szöveg'}).click();
  const restoredPosterInspector=editor.locator('.legacy-media-inspector'),restoredPosterPicker=restoredPosterInspector.locator('.editor-media-picker').nth(1);
  assert.equal(await restoredPosterPicker.locator('.editor-media-selected').count(),0,'Editor reload restores the cleared poster asset reference');
  assert.equal(await restoredPosterInspector.getByRole('textbox',{name:'Videó URL'}).inputValue(),'/fixture.webm','poster recovery reload retains the independent video source');
  assert.equal(await restoredPosterInspector.getByRole('checkbox',{name:'Lejátszóvezérlők megjelenítése'}).isChecked(),true,'poster recovery reload retains native controls');
  assert.equal(await posts.length,beforePosterRecovery+1,'only explicit Save has run before poster Publish');
  await editor.locator('#publish').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
  assert.equal(posts.at(-1).publish,true,'only the separate Publish removes the archived poster from public output');
  await viewer.reload();
  const recoveredPublicMarkup=await publishedStalePoster.evaluate(el=>el.outerHTML);
  assert.equal(await publishedStalePoster.evaluate(el=>el.matches('video')||el.querySelector('video')!==null),true,`poster recovery keeps a playable public video: ${recoveredPublicMarkup}`);
  assert.equal(await publishedStalePoster.getAttribute('poster'),null,'the explicitly published poster recovery removes the unavailable public poster');
  assert.equal(await publishedStalePoster.evaluate(el=>new URL(el.getAttribute('src'),location.href).pathname),'/fixture.webm','published poster recovery preserves the playable public video');

  // The existing R2 image picker must also work for legacy image nodes.
  // Library selection updates only the draft and uses the private Admin route
  // while editing; public output becomes available only after Publish.
  await canvasNode(ids.libraryImage).evaluate(el=>el.click());
  await inspector.getByRole('button',{name:'Médiatár megnyitása'}).first().click();
  await inspector.getByRole('button',{name:'saját-kép.png kiválasztása'}).click();
  const draftAsset=canvasNode(ids.libraryImage).locator('.media-preview img');
  await draftAsset.waitFor();
  assert.match(await draftAsset.getAttribute('src'),/\/api\/admin\/media\?id=00000000-0000-4000-8000-000000000123$/);
  assert.equal(await draftAsset.getAttribute('alt'),'Médiatárból választott kép','picker transfers asset alt text to empty legacy alt');
  assert.equal(await publishedNode(ids.libraryImage).evaluate(el=>el.tagName.toLowerCase()),'div','asset selection never auto-publishes');
  await exerciseComposition({page:editor,input:inspector.getByRole('textbox',{name:'Kép URL',exact:true}),selector:`.node[data-node-id="${ids.libraryImage}"] .media-preview img`,attribute:'src',before:'/api/admin/media?id='+mediaId,final:'/fixture.svg?asset-ime',posts});
  assert.equal(await inspector.locator('.editor-media-selected').count(),0,'IME source finalization clears the obsolete picker selection');
  await inspector.getByRole('button',{name:'Médiatár megnyitása'}).first().click();await inspector.getByRole('button',{name:'saját-kép.png kiválasztása'}).click();

  await editor.locator('#save').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
  assert.equal(posts.at(-1).publish,false);
  assert.equal(draft.pages[pageId].nodes[ids.libraryImage].props.assetId,mediaId);
  await viewer.reload();
  assert.equal(await publishedNode(ids.libraryImage).evaluate(el=>el.tagName.toLowerCase()),'div','saved image remains private until Publish');

  await editor.locator('#publish').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
  assert.equal(posts.at(-1).publish,true);
  await viewer.reload();
  const publishedAsset=publishedNode(ids.libraryImage);
  await publishedAsset.waitFor();
  assert.equal(await publishedAsset.evaluate(el=>el.tagName.toLowerCase()),'img');
  assert.match(await publishedAsset.getAttribute('src'),/\/media\/00000000-0000-4000-8000-000000000123$/);
  assert.equal(await publishedAsset.getAttribute('alt'),'Médiatárból választott kép');

  await viewer.setViewportSize({width:390,height:820});
  await editor.locator('.canvas-device-btn[data-device="mobile"]').click();
  for(const [key,mediaType] of [['badVideo','video'],['badAudio','audio']]){
    assert.equal(await canvasNode(ids[key]).locator('.media-preview '+mediaType).count(),0,'invalid '+key+' still hidden in mobile Editor');
    assert.equal(await publishedNode(ids[key]).locator(mediaType).count(),0,'invalid '+key+' still hidden on mobile public');
  }
  assert.equal(await publishedNode(ids.badImage).evaluate(el=>el.tagName.toLowerCase()),'figure','captioned repaired image visible in mobile public');
  assert.equal(await canvasNode(ids.badImage).locator('img').count(),1,'repaired image visible in mobile Canvas');
  assert.equal(await publishedNode(ids.libraryImage).evaluate(el=>el.tagName.toLowerCase()),'img','R2 library image visible publicly on mobile');
  assert.match(await canvasNode(ids.libraryImage).locator('img').getAttribute('src'),/\/api\/admin\/media\?id=/);

  // A manual source URL can replace a previously selected media-library asset;
  // the obsolete asset ID must not silently override the Inspector input.
  await canvasNode(ids.libraryImage).evaluate(el=>el.click());
  await inspector.getByRole('textbox',{name:'Kép URL'}).fill('/fixture.svg');
  await inspector.getByRole('textbox',{name:'Kép URL'}).press('Tab');
  assert.equal((await canvasNode(ids.libraryImage).locator('img').getAttribute('src')).endsWith('/fixture.svg'),true);
  assert.equal(draft.pages[pageId].nodes[ids.libraryImage].props.assetId,mediaId,'unsaved manual source cannot mutate the saved revision');
  assert.equal(await inspector.locator('.editor-media-selected').count(),0,'a live source edit synchronizes the Picker view');
  // Both legacy playback blocks have functional Inspector controls. Their
  // Canvas preview and public markup must honor exactly the same flags, except
  // that autoplay is always suppressed on the Editor Canvas.
  await viewer.setViewportSize({width:1440,height:900});
  await canvasNode(ids.goodVideo).evaluate(el=>el.click());
  const videoInspector=editor.locator('.legacy-media-inspector');
  await videoInspector.getByRole('checkbox',{name:'Lejátszóvezérlők megjelenítése'}).uncheck();
  await videoInspector.getByRole('checkbox',{name:'Folyamatos ismétlés'}).check();
  await videoInspector.getByRole('checkbox',{name:'Videó némítása'}).check();
  await videoInspector.getByRole('checkbox',{name:'Automatikus videóindítás (csak némítva)'}).check();
  await videoInspector.getByRole('button',{name:'Médiatár megnyitása'}).first().click();
  await videoInspector.getByRole('button',{name:'bemutatkozas.webm kiválasztása'}).click();
  assert.match(await canvasNode(ids.goodVideo).locator('video').getAttribute('src'),/\/api\/admin\/media\?id=00000000-0000-4000-8000-000000000124$/,'video picker uses its private editor source');
  await videoInspector.getByRole('button',{name:'Médiatár megnyitása'}).nth(1).click();
  await videoInspector.getByRole('button',{name:'saját-kép.png kiválasztása'}).click();
  await videoInspector.getByRole('button',{name:'Médiatár megnyitása'}).nth(2).click();
  await videoInspector.getByRole('button',{name:'felirat.vtt kiválasztása'}).click();
  await videoInspector.getByRole('textbox',{name:'Felirat nyelve (BCP 47)'}).fill('hu');
  const moviePreview=canvasNode(ids.goodVideo).locator('video');
  assert.equal(await moviePreview.evaluate(el=>el.controls),true,'the Editor keeps muted autoplay media manually controllable while suppressing automatic playback');
  assert.equal(await moviePreview.evaluate(el=>el.loop),true);
  assert.equal(await moviePreview.evaluate(el=>el.muted),true);
  assert.equal(await moviePreview.evaluate(el=>el.autoplay),false,'Canvas never autoplays while editing');
  assert.match(await moviePreview.getAttribute('poster'),/\/api\/admin\/media\?id=00000000-0000-4000-8000-000000000123$/);
  assert.equal(await moviePreview.locator('track').getAttribute('src'),'/api/admin/media?id='+captionMediaId,'Editor preview loads captions through its authenticated tenant media route');
  assert.equal(await moviePreview.locator('track').getAttribute('srclang'),'hu');
  assert.equal(await publishedNode(ids.goodVideo).locator('track').count(),0,'a draft caption track does not change public output before Publish');
  assert.equal(await publishedNode(ids.goodVideo).getAttribute('poster'),null,'unsaved new poster never appears publicly');
  assert.equal(await publishedNode(ids.goodVideo).evaluate(el=>el.controls),true,'published controls unchanged before Save');

  await canvasNode(ids.goodAudio).evaluate(el=>el.click());
  const audioInspector=editor.locator('.legacy-media-inspector');
  await audioInspector.getByRole('checkbox',{name:'Lejátszóvezérlők megjelenítése'}).uncheck();
  await audioInspector.getByRole('checkbox',{name:'Folyamatos ismétlés'}).check();
  const soundPreview=canvasNode(ids.goodAudio).locator('audio');
  assert.equal(await soundPreview.evaluate(el=>el.controls),false);
  assert.equal(await soundPreview.evaluate(el=>el.loop),true);
  const audioPicker=audioInspector.getByRole('button',{name:'Médiatár megnyitása'}).first();
  await audioPicker.click();
  await audioInspector.getByRole('button',{name:'hangminta.wav kiválasztása'}).click();
  const audioControlsWarning=audioInspector.getByText(/hanglejátszó vezérlőit nem rejtheted el/i);
  assert.equal(await audioControlsWarning.getAttribute('data-validation-kind'),'publication','audio playback constraint is enforced by Publish, not destructive draft Save');
  assert.equal(await audioInspector.getByRole('textbox',{name:'Hang URL'}).inputValue(),'','selecting an audio asset clears the previous URL source');
  assert.equal(await soundPreview.getAttribute('src'),'/api/admin/media?id='+audioMediaId,'audio selection previews through the authenticated media route');
  assert.equal(await publishedNode(ids.goodAudio).evaluate(el=>new URL(el.getAttribute('src'),location.href).pathname),'/fixture.webm','audio media selection remains draft-only before Save');
  const legacyAudioCaptionPicker=audioInspector.locator('.editor-media-picker').nth(1);
  await legacyAudioCaptionPicker.getByRole('button',{name:'Médiatár megnyitása'}).click();
  await legacyAudioCaptionPicker.getByRole('button',{name:'felirat.vtt kiválasztása'}).click();
  await audioInspector.getByRole('textbox',{name:'Felirat nyelve (BCP 47)'}).fill('en-US');
  assert.equal(await soundPreview.locator('track').getAttribute('src'),'/api/admin/media?id='+captionMediaId,'legacy Audio previews its VTT transcript through the private route');
  assert.equal(await publishedNode(ids.goodAudio).locator('track').count(),0,'legacy Audio transcript remains private before Save and Publish');

  await canvasNode(ids.authoredVideo).evaluate(el=>el.click());
  const authoredCaptionField=editor.locator('.content-schema-field[data-content-key="captionsAssetId"]');
  await authoredCaptionField.waitFor();
  await authoredCaptionField.locator('.editor-media-picker').getByRole('button',{name:'Médiatár megnyitása'}).click();
  await authoredCaptionField.getByRole('button',{name:'felirat.vtt kiválasztása'}).click();
  const authoredLanguage=editor.locator('.content-schema-field[data-content-key="captionsLanguage"] input');
  await authoredLanguage.fill('hu');await authoredLanguage.press('Tab');
  assert.equal(await canvasNode(ids.authoredVideo).locator('video track').getAttribute('src'),'/api/admin/media?id='+captionMediaId,'authored video previews the selected VTT through the private route');
  assert.equal(await publishedNode(ids.authoredVideo).locator('track').count(),0,'authored captions remain private before Save and Publish');
  await canvasNode(ids.authoredAudio).evaluate(el=>el.click());
  const authoredAudioField=editor.locator('.content-schema-field[data-content-key="captionsAssetId"]');
  await authoredAudioField.locator('.editor-media-picker').getByRole('button',{name:'Médiatár megnyitása'}).click();
  await authoredAudioField.getByRole('button',{name:'felirat.vtt kiválasztása'}).click();
  await editor.locator('.content-schema-field[data-content-key="captionsLanguage"] input').fill('en-US');
  assert.equal(await canvasNode(ids.authoredAudio).locator('audio track').getAttribute('src'),'/api/admin/media?id='+captionMediaId,'authored Audio previews its VTT transcript through the private route');
  assert.equal(await publishedNode(ids.authoredAudio).locator('track').count(),0,'authored Audio transcript remains private before Save and Publish');

  await editor.locator('#save').click();
  try{await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'),undefined,{timeout:5000})}
  catch(error){throw new Error(`audio Save did not complete: status=${await editor.locator('#saveStatus').textContent()}; requests=${posts.length}; pageErrors=${errors.join(' | ')}`,{cause:error})}
  assert.equal(posts.at(-1).publish,false,'playback controls do not auto-publish');
  assert.equal(draft.pages[pageId].nodes[ids.goodAudio].props.assetId,audioMediaId,'Save persists the selected audio asset ID');
  assert.equal(draft.pages[pageId].nodes[ids.goodAudio].props.src,'','Save clears the superseded audio URL');
  assert.equal(draft.pages[pageId].nodes[ids.goodAudio].props.controls,false,'Save preserves an incomplete-but-recoverable audio playback draft');
  assert.equal(draft.pages[pageId].nodes[ids.goodVideo].props.captionsAssetId,captionMediaId,'Save persists the selected VTT ID with the video draft');
  assert.equal(draft.pages[pageId].nodes[ids.goodVideo].props.captionsLanguage,'hu','Save persists the selected caption language');
  assert.equal(draft.pages[pageId].nodes[ids.authoredVideo].props.captionsAssetId,captionMediaId,'Save persists the authored Video VTT asset reference');
  assert.equal(draft.pages[pageId].nodes[ids.authoredVideo].props.captionsLanguage,'hu','Save persists the authored Video BCP 47 language');
  assert.equal(draft.pages[pageId].nodes[ids.goodAudio].props.captionsAssetId,captionMediaId,'Save persists the legacy Audio transcript VTT');
  assert.equal(draft.pages[pageId].nodes[ids.goodAudio].props.captionsLanguage,'en-US','Save persists the legacy Audio transcript language');
  assert.equal(draft.pages[pageId].nodes[ids.authoredAudio].props.captionsAssetId,captionMediaId,'Save persists the authored Audio transcript VTT');
  assert.equal(draft.pages[pageId].nodes[ids.authoredAudio].props.captionsLanguage,'en-US','Save persists the authored Audio transcript language');
  await viewer.reload();
  assert.equal(await publishedNode(ids.goodVideo).getAttribute('poster'),null,'Save keeps old public video');
  assert.equal(await publishedNode(ids.goodVideo).locator('track').count(),0,'Save does not publish the caption track');
  assert.equal(await publishedNode(ids.goodAudio).evaluate(el=>new URL(el.getAttribute('src'),location.href).pathname),'/fixture.webm','Save does not expose a private audio asset');
  assert.equal(await publishedNode(ids.goodAudio).evaluate(el=>el.controls),true,'Save keeps old public audio');
  assert.equal(await publishedNode(ids.authoredAudio).locator('track').count(),0,'Save does not publish the authored Audio transcript');
  await editor.reload();
  await canvasNode(ids.goodVideo).evaluate(el=>el.click());
  const reloadedVideoInspector=editor.locator('.legacy-media-inspector'),videoPosterPicker=reloadedVideoInspector.locator('.editor-media-picker').nth(1);
  assert.equal(await reloadedVideoInspector.getByRole('textbox',{name:'Videó borítókép URL'}).inputValue(),'','the selected video poster keeps its companion URL empty after Editor reload');
  assert.equal(await videoPosterPicker.locator('img.editor-media-selected').getAttribute('src'),'/api/admin/media?id='+mediaId,'the image-kind video-poster selection is restored after Editor reload');
  assert.equal(await videoPosterPicker.getByRole('button',{name:'Kép eltávolítása'}).count(),1,'the restored video poster has its accessible image removal action');
  assert.equal(await canvasNode(ids.goodVideo).locator('video').evaluate(el=>new URL(el.getAttribute('poster'),location.href).pathname),'/api/admin/media','the reloaded Canvas uses the authenticated poster route');
  assert.equal(await publishedNode(ids.goodVideo).getAttribute('poster'),null,'the saved video poster remains private until Publish');
  assert.equal(await reloadedVideoInspector.getByRole('textbox',{name:'Felirat nyelve (BCP 47)'}).inputValue(),'hu','the caption language survives Editor reload');
  assert.equal(await reloadedVideoInspector.locator('.editor-media-picker').nth(2).locator('.editor-media-selected').getAttribute('aria-label'),'Kiválasztott felirat','the selected WebVTT asset is restored after Editor reload');
  assert.equal(await canvasNode(ids.goodVideo).locator('video track').getAttribute('src'),'/api/admin/media?id='+captionMediaId,'reloaded Canvas retains its private caption preview route');
  await canvasNode(ids.authoredVideo).evaluate(el=>el.click());
  const authoredVideoField=editor.locator('.content-schema-field[data-content-key="captionsAssetId"]');
  assert.equal(await authoredVideoField.locator('.editor-media-selected').getAttribute('aria-label'),'Kiválasztott felirat','authored WebVTT selection survives Editor reload');
  assert.equal(await editor.locator('.content-schema-field[data-content-key="captionsLanguage"] input').inputValue(),'hu','authored BCP 47 language survives Editor reload');
  assert.equal(await canvasNode(ids.authoredVideo).locator('video track').getAttribute('src'),'/api/admin/media?id='+captionMediaId,'reloaded authored Canvas retains its private caption preview route');
  await canvasNode(ids.authoredAudio).evaluate(el=>el.click());
  assert.equal(await editor.locator('.content-schema-field[data-content-key="captionsAssetId"] .editor-media-selected').getAttribute('aria-label'),'Kiválasztott felirat','authored Audio VTT selection survives Editor reload');
  assert.equal(await editor.locator('.content-schema-field[data-content-key="captionsLanguage"] input').inputValue(),'en-US','authored Audio transcript language survives Editor reload');
  assert.equal(await canvasNode(ids.authoredAudio).locator('audio track').getAttribute('src'),'/api/admin/media?id='+captionMediaId,'reloaded authored Audio keeps the private transcript route');
  await canvasNode(ids.goodAudio).evaluate(el=>el.click());
  assert.equal(await editor.locator('.legacy-media-inspector').getByRole('textbox',{name:'Hang URL'}).inputValue(),'','the audio asset ID and empty companion URL survive Editor reload');
  assert.equal(await editor.locator('.legacy-media-inspector').getByLabel('Kiválasztott hang').getAttribute('aria-label'),'Kiválasztott hang','the audio picker restores its selected media kind after reload');
  const publishControls=editor.locator('.legacy-media-inspector').getByRole('checkbox',{name:'Lejátszóvezérlők megjelenítése'});
  assert.equal(await publishControls.isChecked(),false,'the saved draft retains its unsupported playback choice until the user repairs it');
  await publishControls.check();
  assert.equal(await editor.locator('.legacy-media-inspector').getByRole('textbox',{name:'Felirat nyelve (BCP 47)'}).inputValue(),'en-US','legacy Audio transcript language survives Editor reload');
  assert.equal(await editor.locator('.property-validation[data-validation-kind="publication"]').count(),0,'restoring native audio controls clears the Publish-only warning');
  await editor.locator('#publish').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
  await viewer.reload();
  assert.equal(await publishedNode(ids.goodVideo).locator('track').evaluate(el=>new URL(el.getAttribute('src'),location.href).pathname),'/media/'+captionMediaId,'separate Publish exposes the VTT track through the public media route');
  assert.equal(await publishedNode(ids.authoredVideo).locator('video track').evaluate(el=>new URL(el.getAttribute('src'),location.href).pathname),'/media/'+captionMediaId,'separate Publish exposes the authored Video VTT track through the public media route');
  try{
    await viewer.waitForFunction(id=>document.querySelector(`[data-node-id="${id}"] track`),ids.goodAudio,{timeout:15000});
  }catch(error){
    const rendered=await publishedNode(ids.goodAudio).evaluate(el=>el.outerHTML);
    throw new Error(`published legacy Audio transcript did not render; publishedProps=${JSON.stringify(published.pages[pageId].nodes[ids.goodAudio]?.props)}; rendered=${rendered}`,{cause:error});
  }
  const publishedLegacyAudio=await publishedNode(ids.goodAudio).evaluate(el=>({html:el.outerHTML,track:el.querySelector('track')?.getAttribute('src')||''}));
  assert.ok(publishedLegacyAudio.track,`separate Publish exposes the legacy Audio transcript; rendered=${publishedLegacyAudio.html}`);
  assert.equal(new URL(publishedLegacyAudio.track,base).pathname,'/media/'+captionMediaId,
    'separate Publish exposes the legacy Audio transcript through the public media route');
  assert.equal(await publishedNode(ids.authoredAudio).locator('audio track').evaluate(el=>new URL(el.getAttribute('src'),location.href).pathname),'/media/'+captionMediaId,'separate Publish exposes the authored Audio transcript through the public media route');
  assert.equal(await publishedNode(ids.goodVideo).locator('track').getAttribute('srclang'),'hu');
  assert.equal(posts.at(-1).publish,true);
  const publishedMovie=publishedNode(ids.goodVideo),publishedSound=publishedNode(ids.goodAudio);
  assert.equal(await publishedMovie.getAttribute('controls'),null);
  assert.equal(await publishedMovie.getAttribute('loop'),'');
  assert.equal(await publishedMovie.getAttribute('muted'),'');
  assert.equal(await publishedMovie.getAttribute('autoplay'),'','public autoplay only on muted video');
  assert.match(await publishedMovie.getAttribute('poster'),/\/media\/00000000-0000-4000-8000-000000000123$/);
  assert.equal(await publishedSound.getAttribute('controls'),'','published audio keeps usable native playback controls');
  assert.equal(await publishedSound.getAttribute('loop'),'');
  assert.equal(await publishedSound.evaluate(el=>new URL(el.getAttribute('src'),location.href).pathname),'/media/'+audioMediaId,'only the separate Publish exposes the selected audio asset on the public page');
  assert.equal(await viewer.evaluate(async id=>(await fetch('/media/'+id)).headers.get('content-type'),audioMediaId),'audio/wav','the public media route serves the selected audio asset with its audio MIME type');
  await editor.evaluate(id=>{window.__reducedMotionVideoNode=document.querySelector('[data-node-id="'+id+'"] video')},ids.goodVideo);
  await editor.emulateMedia({reducedMotion:'reduce'});
  await editor.waitForFunction(id=>{const video=document.querySelector('[data-node-id="'+id+'"] video');return video instanceof HTMLVideoElement&&video.controls&&!video.autoplay},ids.goodVideo);
  assert.equal(await editor.evaluate(id=>document.querySelector('[data-node-id="'+id+'"] video')===window.__reducedMotionVideoNode,ids.goodVideo),true,'changing the Editor motion preference updates playback without replacing its Canvas node');
  await editor.emulateMedia({reducedMotion:'no-preference'});
  await editor.waitForFunction(id=>{const video=document.querySelector('[data-node-id="'+id+'"] video');return video instanceof HTMLVideoElement&&video.controls&&!video.autoplay},ids.goodVideo);
  await viewer.evaluate(id=>{window.__reducedMotionVideoNode=document.querySelector('[data-node-id="'+id+'"]')},ids.goodVideo);
  await viewer.emulateMedia({reducedMotion:'reduce'});
  await viewer.waitForFunction(id=>{const video=document.querySelector('[data-node-id="'+id+'"]');return video instanceof HTMLVideoElement&&video.controls&&!video.autoplay},ids.goodVideo);
  assert.equal(await publishedNode(ids.goodVideo).evaluate(el=>el.controls),true,'changing to reduced motion while the page is open restores native playback controls');
  assert.equal(await publishedNode(ids.goodVideo).evaluate(el=>el.autoplay),false,'reduced motion stops automatic video playback');
  assert.equal(await viewer.evaluate(id=>document.querySelector('[data-node-id="'+id+'"]')===window.__reducedMotionVideoNode,ids.goodVideo),true,'changing public motion preference leaves the rendered page and its interactions intact');
  await viewer.emulateMedia({reducedMotion:'no-preference'});
  await viewer.waitForFunction(id=>{const video=document.querySelector('[data-node-id="'+id+'"]');return video instanceof HTMLVideoElement&&!video.controls&&video.autoplay},ids.goodVideo);
  await canvasNode(ids.goodAudio).evaluate(el=>el.click());
  const savedAudioInspector=editor.locator('.legacy-media-inspector'),audioUrl=savedAudioInspector.getByRole('textbox',{name:'Hang URL'});
  await audioUrl.fill('/fixture.webm?manual=1');await audioUrl.press('Tab');
  assert.equal(await audioUrl.inputValue(),'/fixture.webm?manual=1','manual audio URL replaces the selected library source');
  assert.equal(await savedAudioInspector.locator('.editor-media-picker').first().locator('.editor-media-selected').count(),0,'manual audio URL clears the stale audio picker selection');
  assert.equal(await soundPreview.getAttribute('src'),'/fixture.webm?manual=1','manual audio source reaches the Editor Canvas');
  assert.equal(await draft.pages[pageId].nodes[ids.goodAudio].props.assetId,audioMediaId,'unsaved manual override does not mutate the persisted draft');
  assert.equal(await publishedSound.evaluate(el=>new URL(el.getAttribute('src'),location.href).pathname),'/media/'+audioMediaId,'manual source remains private to the unsaved Editor draft');
  await editor.locator('#save').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
  assert.equal(posts.at(-1).publish,false,'manual media-source replacement is saved without publishing');
  assert.equal(draft.pages[pageId].nodes[ids.goodAudio].props.assetId,'','Save clears the obsolete library asset ID');
  assert.equal(draft.pages[pageId].nodes[ids.goodAudio].props.src,'/fixture.webm?manual=1');
  assert.equal(await publishedSound.evaluate(el=>new URL(el.getAttribute('src'),location.href).pathname),'/media/'+audioMediaId,'Save leaves the prior published audio unchanged');
  await editor.reload();
  await canvasNode(ids.goodAudio).evaluate(el=>el.click());
  const reloadedAudioInspector=editor.locator('.legacy-media-inspector');
  assert.equal(await reloadedAudioInspector.getByRole('textbox',{name:'Hang URL'}).inputValue(),'/fixture.webm?manual=1','the manual audio URL survives Editor reload');
  assert.equal(await reloadedAudioInspector.locator('.editor-media-picker').first().locator('.editor-media-selected').count(),0,'reload does not restore the superseded audio asset ID');
  await editor.locator('#publish').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
  assert.equal(posts.at(-1).publish,true,'the manual audio source reaches public output only through separate Publish');
  await viewer.reload();
  assert.equal(await publishedNode(ids.goodAudio).evaluate(el=>new URL(el.getAttribute('src'),location.href).pathname),'/fixture.webm','explicit Publish exposes the manual audio URL');
  await viewer.setViewportSize({width:390,height:820});
  assert.equal(await publishedMovie.getAttribute('poster')!==null,true,'mobile public poster is preserved');
  assert.equal(await publishedSound.getAttribute('loop'),'','mobile audio still loops');

  // The legacy image needs the same crop/focal/loading/decorative controls
  // on Editor Canvas and the published page, at mobile and desktop widths.
  await canvasNode(ids.badImage).evaluate(el=>el.click());
  const imageInspector=editor.locator('.legacy-media-inspector');
  await imageInspector.getByRole('combobox',{name:'Kép illesztése'}).selectOption('cover');
  await imageInspector.getByRole('combobox',{name:'Képarány'}).selectOption('1 / 1');
  for(const [name,value] of [['Egyedi képarány','720:580'],['Egyedi képarány tableten','4:3'],['Egyedi képarány mobilon','3:4']]){
    const field=imageInspector.getByRole('textbox',{name,exact:true});
    await field.fill(value);await field.press('Tab');
  }
  for(const [name,value] of [['Kivágás vízszintesen','25'],['Kivágás függőlegesen','80']]){
    await imageInspector.getByRole('slider',{name}).evaluate((el,next)=>{
      el.value=next;
      el.dispatchEvent(new Event('input',{bubbles:true}));
      el.dispatchEvent(new Event('change',{bubbles:true}));
    },value);
  }
  await imageInspector.getByRole('combobox',{name:'Kép betöltése'}).selectOption('eager');
  await imageInspector.getByRole('checkbox',{name:'Csak díszítő kép'}).check();
  const croppedCanvas=canvasNode(ids.badImage).locator('img');
  assert.equal(await croppedCanvas.evaluate(el=>getComputedStyle(el).objectFit),'cover');
  assert.equal(await croppedCanvas.evaluate(el=>getComputedStyle(el).objectPosition),'25% 80%');
  assert.equal(await croppedCanvas.evaluate(el=>getComputedStyle(el).aspectRatio),'720 / 580');
  assert.equal(await croppedCanvas.getAttribute('loading'),'eager');
  assert.equal(await croppedCanvas.getAttribute('alt'),'','decorative image has no accessible alt');
  assert.equal(await croppedCanvas.getAttribute('role'),'presentation');
  assert.equal(await publishedNode(ids.badImage).locator('img').evaluate(el=>getComputedStyle(el).objectFit),'contain','public crop remains unchanged before Save');

  await editor.locator('#save').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
  assert.equal(posts.at(-1).publish,false);
  assert.equal(draft.pages[pageId].nodes[ids.badImage].props.alt,'Javított képleírás','decorative mode does not delete the authored alt text');
  assert.equal(draft.pages[pageId].nodes[ids.badImage].props.ratioCustom,'720 / 580');
  await viewer.reload();
  assert.equal(await publishedNode(ids.badImage).locator('img').getAttribute('role'),null,'Save does not publish decorative mode');
  assert.equal(await publishedNode(ids.badImage).locator('img').getAttribute('loading'),'lazy');
  await editor.locator('#publish').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
  assert.equal(posts.at(-1).publish,true);
  await viewer.reload();
  for(const [width,ratio] of [[390,'3 / 4'],[768,'4 / 3'],[1440,'720 / 580']]){
    await viewer.setViewportSize({width,height:820});
    // A viewport change starts a fresh async Page Model render. Wait for its
    // attached, restyled image rather than sampling a node being replaced.
    await viewer.waitForFunction(({id,ratio})=>{
      const img=document.querySelector('[data-node-id="'+id+'"] img');
      if(!(img instanceof HTMLImageElement)||!img.isConnected)return false;
      const css=getComputedStyle(img);
      return css.objectFit==='cover'&&css.objectPosition==='25% 80%'&&css.aspectRatio===ratio;
    },{id:ids.badImage,ratio});
    const image=publishedNode(ids.badImage).locator('img');
    assert.equal(await image.evaluate(el=>el.style.objectFit),'cover');
    assert.equal(await image.evaluate(el=>el.style.objectPosition),'25% 80%');
    assert.equal(await image.evaluate(el=>el.style.aspectRatio),ratio);
    assert.equal(await image.getAttribute('loading'),'eager');
    assert.equal(await image.getAttribute('alt'),'');
    assert.equal(await image.getAttribute('role'),'presentation');
  }
  // Turning decorative mode off restores the stored alt without retyping.
  await imageInspector.getByRole('checkbox',{name:'Csak díszítő kép'}).uncheck();
  assert.equal(await canvasNode(ids.badImage).locator('img').getAttribute('alt'),'Javított képleírás');

  assert.deepEqual(externalRequests,[],'invalid media are blocked at all viewport sizes');
  const recovery=await editor.evaluate(async()=>{
    const {renderLegacyMediaInspector}=await import('/editor-v2/ui/legacy-media-inspector.js?v=20261218-video-captions-track-v1&responsive-assets=v1');const results=[];
    const playbackNodes=[
      {id:'historic-playback',type:'audio',props:{src:'/historic.mp3',controls:false}},
      {id:'versioned-playback',type:'audio',metadata:{editorContentVersion:1},props:{src:'/new.mp3',controls:false}}
    ];
    const playbackWarnings=playbackNodes.map(node=>{
      const root=renderLegacyMediaInspector(node,()=>true);document.querySelector('#inspectorBody').append(root);
      const warnings=root.querySelectorAll('[data-validation-kind="publication"]');
      const count=warnings.length;root.remove();return count;
    });
    for(const type of ['image','video','audio'])for(const mode of ['false','throw']){
      const assetId='00000000-0000-4000-8000-000000000123';
      const original={src:'/fixture.webm',assetId,alt:'Saját alt',caption:'Saját felirat',poster:'/fixture.svg',posterAssetId:assetId,controls:true,unknown:{preserve:'unchanged'}};
      const node={id:'legacy-recovery',type,props:structuredClone(original)};let allow=false,accepted,guard;
      const root=renderLegacyMediaInspector(node,next=>{if(!allow){if(mode==='throw')throw Error('Fixture rejection');return false;}accepted=structuredClone(next);return true;},{pending:fn=>{guard=fn;}});
      document.querySelector('#inspectorBody').append(root);
      const source=root.querySelector('input[aria-label="'+({image:'Kép URL',video:'Videó URL',audio:'Hang URL'}[type])+'"]');
      source.focus();source.value='/fixture-next.webm';source.dispatchEvent(new InputEvent('input',{bubbles:true}));
      const rejected=source.hasAttribute('aria-invalid')&&!guard()&&!accepted&&!!root.querySelector('.editor-media-selected');
      source.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));const escaped=source.value===original.src&&guard();
      allow=true;source.value='/fixture-next.webm';source.dispatchEvent(new Event('change',{bubbles:true}));
      const sourcePickerClear=!root.querySelector('.editor-media-picker').querySelector('.editor-media-selected');
      let fresh=accepted.src==='/fixture-next.webm'&&accepted.assetId===''&&JSON.stringify(accepted.unknown)===JSON.stringify(original.unknown)&&guard();
      if(type==='image'){
        const alt=root.querySelector('[aria-label="Kép leírása (alt)"]');alt.focus();alt.value='Új alt';alt.dispatchEvent(new InputEvent('input',{bubbles:true}));
        fresh=fresh&&accepted.alt==='Új alt'&&accepted.src==='/fixture-next.webm'&&accepted.caption===original.caption;
      }else if(type==='video'){
        const poster=root.querySelector('[aria-label="Videó borítókép URL"]');poster.focus();poster.value='/fixture-next.svg';poster.dispatchEvent(new InputEvent('input',{bubbles:true}));
        fresh=fresh&&accepted.poster==='/fixture-next.svg'&&accepted.posterAssetId===''&&accepted.src==='/fixture-next.webm'&&!root.querySelector('.editor-media-selected');
      }
      const unchanged=JSON.stringify(node.props)===JSON.stringify(original);root.remove();
      const locked=renderLegacyMediaInspector({...node,locked:true},()=>{throw Error('Locked legacy media changed');});document.querySelector('#inspectorBody').append(locked);
      const lockedSafe=[...locked.querySelectorAll('input,select,button')].every(el=>el.disabled);locked.remove();
      results.push({type,mode,rejected,escaped,sourcePickerClear,fresh,unchanged,lockedSafe});
    }return {results,playbackWarnings};
  });
  assert.deepEqual(recovery.playbackWarnings,[0,1],'new playback rules match the server profile gate without mislabeling historical unversioned media');
  for(const result of recovery.results)for(const key of ['rejected','escaped','sourcePickerClear','fresh','unchanged','lockedSafe'])assert.equal(result[key],true,JSON.stringify(result));
  assert.deepEqual(errors,[]);
});

test('legacy media source edits atomically switch URL and asset ID without stale companion fields',async t=>{
  const imageId='00000000-0000-4000-8000-000000000323',videoId='00000000-0000-4000-8000-000000000324',audioId='00000000-0000-4000-8000-000000000325';
  const publicDir=resolve(import.meta.dirname,'../../public');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/'){res.setHeader('content-type','text/html');return res.end('<!doctype html><html><body></body></html>');}
    if(url.pathname==='/api/admin/media'&&!url.searchParams.has('id')){
      const mime=url.searchParams.get('mime');
      const asset=mime==='video'?{id:videoId,name:'sample.webm',mimeType:'video/webm'}:mime==='audio'?{id:audioId,name:'sample.wav',mimeType:'audio/wav'}:{id:imageId,name:'sample.png',mimeType:'image/png',altText:'Médiatár leírása',caption:'Médiatár képaláírása'};
      res.setHeader('content-type','application/json');return res.end(JSON.stringify({ok:true,data:{assets:[{...asset,previewUrl:'/api/admin/media?id='+asset.id}],nextCursor:null}}));
    }
    if(url.pathname==='/api/admin/media'){res.setHeader('content-type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');}
    const file=resolve(publicDir,'.'+url.pathname);if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',extname(file)==='.js'?'text/javascript':'application/octet-stream');res.end(await readFile(file));}catch{res.writeHead(404).end();}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done));});
  const page=await browser.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:'+server.address().port);
  for(const [type,srcKey,idKey,id,assetName] of [
    ['image','src','assetId',imageId,'sample.png'],['video','src','assetId',videoId,'sample.webm'],['audio','src','assetId',audioId,'sample.wav'],['video','poster','posterAssetId',imageId,'sample.png']
  ]){
    await page.evaluate(async({type,srcKey,idKey,id})=>{
      const {renderLegacyMediaInspector}=await import('/editor-v2/ui/legacy-media-inspector.js?v=20261218-video-captions-track-v1&responsive-assets=v1');
      const old='/fixture-old.svg';
      const props={src:'/independent-source.webm',poster:'/independent-poster.svg',alt:'',caption:'Megőrzött képaláírás',controls:true,[srcKey]:old,[idKey]:id};
      window.__currentMediaProps=structuredClone(props);window.__mediaCommits=[];window.__rejectMedia=false;
      const node={type,props};
      const root=renderLegacyMediaInspector(node,next=>{
        if(window.__rejectMedia)return false;
        window.__mediaCommits.push(structuredClone(next));window.__currentMediaProps=structuredClone(next);return true;
      });
      document.body.replaceChildren(root);
    },{type,srcKey,idKey,id});
    const field=page.locator(`[data-inspector-key="props.${srcKey}"] input`);
    const picker=page.locator(`[data-inspector-key="props.${idKey}"]`);
    const choose=async()=>{await picker.getByRole('button',{name:'Médiatár megnyitása'}).click();await picker.getByRole('button',{name:assetName+' kiválasztása'}).click();};
    const clear=async()=>picker.locator('.editor-media-selection button').click();
    const model=()=>page.evaluate(()=>window.__currentMediaProps);
    assert.equal(await field.inputValue(),'/fixture-old.svg');
    await page.evaluate(()=>window.__rejectMedia=true);
    await clear();assert.equal((await model())[idKey],id,'a rejected clear keeps the selected asset');assert.equal(await field.inputValue(),'/fixture-old.svg');
    await page.evaluate(()=>window.__rejectMedia=false);
    await clear();assert.equal((await model())[idKey],'');assert.equal((await model())[srcKey],'','clearing an asset cannot revive the older URL');assert.equal(await field.inputValue(),'','the mounted companion field reflects the accepted pair');
    await field.fill('/next-source.svg');assert.equal((await model())[srcKey],'/next-source.svg');
    await choose();assert.equal((await model())[idKey],id);assert.equal((await model())[srcKey],'','choosing an asset clears the paired URL');assert.equal(await field.inputValue(),'');
    if(type==='image'){
      const alt=page.getByRole('textbox',{name:'Kép leírása (alt)'});assert.equal(await alt.inputValue(),'Médiatár leírása');
      await alt.press('Escape');assert.equal(await alt.inputValue(),'Médiatár leírása','Escape restores imported alt, not the pre-selection value');
    }
    await field.fill('javascript:alert(1)');assert.equal(await field.getAttribute('aria-invalid'),'true');assert.equal((await model())[idKey],id);
    await field.press('Escape');assert.equal(await field.inputValue(),'','Escape restores the synchronized committed URL');
    await field.fill('/repaired.svg');assert.equal((await model())[idKey],'');assert.equal((await model())[srcKey],'/repaired.svg');assert.equal(await picker.locator('.editor-media-selected').count(),0);
    const props=await model();if(srcKey==='poster')assert.equal(props.src,'/independent-source.webm');else assert.equal(props.poster,'/independent-poster.svg');
    assert.equal(props.caption,'Megőrzött képaláírás');assert.equal(props.controls,true);
    assert.equal(await page.evaluate(()=>window.__mediaCommits.length),4,'every accepted source edit remains a single model command');
  }
  await page.evaluate(async()=>{
    const {renderLegacyMediaInspector}=await import('/editor-v2/ui/legacy-media-inspector.js?v=20261218-video-captions-track-v1&responsive-assets=v1');
    const props={src:'',assetId:'',alt:'',caption:''};window.__currentMediaProps=structuredClone(props);
    const root=renderLegacyMediaInspector({id:'blank-legacy-image',type:'image',props},next=>{window.__currentMediaProps=structuredClone(next);return true;});document.body.replaceChildren(root);
  });
  const blankLegacy=page.locator('.legacy-media-inspector'),blankPicker=blankLegacy.locator('[data-inspector-key="props.assetId"]');
  await blankPicker.getByRole('button',{name:'Médiatár megnyitása'}).click();await blankPicker.getByRole('button',{name:'sample.png kiválasztása'}).click();
  const blankLegacyProps=await page.evaluate(()=>window.__currentMediaProps);
  assert.equal(blankLegacyProps.alt,'Médiatár leírása');
  assert.equal(blankLegacyProps.caption,'Médiatár képaláírása','the legacy image picker also prefills an empty caption');
  for(const [device,key] of [['tablet','tabletAssetId'],['mobile','mobileAssetId']]){
    const picker=blankLegacy.locator(`[data-inspector-key="props.${key}"]`);
    await picker.getByRole('button',{name:'Médiatár megnyitása'}).click();
    await picker.getByRole('button',{name:'sample.png kiválasztása'}).click();
    assert.equal((await page.evaluate(()=>window.__currentMediaProps))[key],imageId,`${device} art-direction keeps its own Media Library selection`);
  }
  assert.deepEqual(errors,[]);
});
