import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';

const root=resolve(import.meta.dirname,'../../public');
test('Inspector Media picker reaches older images and keeps filtered pages distinct on mobile and desktop',async t=>{
  const id=index=>`00000000-0000-4000-8000-${String(index).padStart(12,'0')}`;
  const all=Array.from({length:120},(_,i)=>({id:id(119-i),name:`asset-${119-i}.png`,altText:`Picture ${119-i}`,caption:i===119?'Képaláírás a médiatárból':'',
    ...(i===0?{license:'CC BY 4.0',sourceUrl:'https://example.test/source',rightsHolder:'<img src=x onerror=alert(1)>',rightsExpiresOn:'2027-01-31',rightsConsentStatus:'granted'}:{}),
    mimeType:'image/png',createdAt:'2026-10-21 10:00:00',previewUrl:'/api/admin/media?id='+id(119-i)}));
  const requests=[],metadataRequests=[];let failAudioPage=true,failTemporarySearch=true;
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/'){
      res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><body><div id="fixture"></div></body></html>');return;
    }
    if(url.pathname==='/api/admin/media'&&!url.searchParams.has('id')){
      requests.push({method:req.method,before:url.searchParams.get('before'),q:url.searchParams.get('q'),mime:url.searchParams.get('mime')});
      if(url.searchParams.get('mime')==='video'){
        const videos=[
          {id:'unsupported-video',name:'unsupported.mp4',altText:'',mimeType:'video/mp4',previewUrl:'/media/unsupported-video'},
          {id:'supported-video',name:'supported.webm',altText:'',mimeType:'video/webm',previewUrl:'/media/supported-video'}
        ];
        const before=url.searchParams.get('before');
        const page=before?videos.slice(1):videos.slice(0,1);
        res.setHeader('Content-Type','application/json');
        res.end(JSON.stringify({ok:true,data:{assets:page,nextCursor:before?null:'unsupported-video'}}));return;
      }
      if(url.searchParams.get('mime')==='audio'){
        const before=url.searchParams.get('before');
        if(!before){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,data:{assets:[{id:'first-audio',name:'first.mp3',mimeType:'audio/mpeg',previewUrl:'/media/first-audio'}],nextCursor:'first-audio'}}));return;}
        if(failAudioPage){failAudioPage=false;res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:false,error:{message:'A következő Médiatár-oldal most nem érhető el.'}}));return;}
        res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,data:{assets:[{id:'older-audio',name:'older.mp3',mimeType:'audio/mpeg',previewUrl:'/media/older-audio'}],nextCursor:null}}));return;
      }
      const q=(url.searchParams.get('q')||'').toLowerCase();
      if(q==='temporary-error'&&failTemporarySearch){failTemporarySearch=false;res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:false,error:{message:'A Médiatár keresése átmenetileg nem érhető el.'}}));return;}
      if(q==='temporary-error'){
        res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,data:{assets:[{id:'recovered-search',name:'recovered.png',mimeType:'image/png',previewUrl:'/media/recovered-search'}],nextCursor:null}}));return;
      }
      const before=url.searchParams.get('before');
      const filtered=all.filter(x=>x.name.toLowerCase().includes(q));
      const start=before?filtered.findIndex(x=>x.id===before)+1:0;
      const offset=before&&start===0?filtered.length:start;
      const page=filtered.slice(offset,offset+50);
      const nextCursor=filtered.length>offset+50?page.at(-1).id:null;
      res.setHeader('Content-Type','application/json');
      res.end(JSON.stringify({ok:true,data:{assets:page,nextCursor}}));return;
    }
    if(url.pathname==='/api/admin/media'&&url.searchParams.has('id')){
      if(req.method==='HEAD'){
        const id=url.searchParams.get('id');metadataRequests.push(id);
        const missing=['missing-video','missing-audio'].includes(id);
        res.writeHead(missing?404:200,{'Cache-Control':'private, no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff'});res.end();return;
      }
      if(url.searchParams.get('id')==='missing-selected'){
        res.writeHead(404,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:false,error:{code:'MEDIA_NOT_FOUND'}}));return;
      }
      res.setHeader('Content-Type','image/svg+xml');
      res.end('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4" fill="purple"/></svg>');return;
    }
    const file=resolve(root,'.'+url.pathname);
    if(!file.startsWith(root+'/')){res.writeHead(403).end();return}
    try{res.setHeader('Content-Type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const base='http://127.0.0.1:'+server.address().port;
  for(const width of [390,1366]){
    failAudioPage=true;failTemporarySearch=true;
    const page=await browser.newPage({viewport:{width,height:850}});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base+'/');
    await page.evaluate(async()=>{
      const {mediaAssetPicker}=await import('/editor-v2/ui/element-content-controls.js?v=20261218-caption-vtt-upload-fallback-v1');
      window.__choices=[];window.__outerEscapeCount=0;
      document.addEventListener('keydown',event=>{if(event.key==='Escape')window.__outerEscapeCount++});
      const picker=mediaAssetPicker('',(assetId,asset)=>{window.__choices.push({id:assetId,alt:asset?.altText||'',license:asset?.license||''});return true});
      document.getElementById('fixture').append(picker);
    });
    const savedMediaLabels=await page.evaluate(async()=>{
      const {mediaAssetPicker}=await import('/editor-v2/ui/element-content-controls.js?v=20261218-caption-vtt-upload-fallback-v1');
      const lottie=mediaAssetPicker('00000000-0000-4000-8000-000000000121',()=>true,{mimes:['application/json'],selectedKind:'animation'});
      const rive=mediaAssetPicker('00000000-0000-4000-8000-000000000122',()=>true,{mimes:['application/octet-stream'],selectedKind:'rive'});
      return [lottie.querySelector('.editor-media-selected')?.getAttribute('aria-label'),lottie.querySelector('button')?.textContent,
        rive.querySelector('.editor-media-selected')?.getAttribute('aria-label'),rive.querySelector('button')?.textContent];
    });
    assert.deepEqual(savedMediaLabels,['Kiválasztott Lottie animáció','Lottie animáció eltávolítása','Kiválasztott Rive állapotgép','Rive állapotgép eltávolítása'],
      'persisted Rive and Lottie references keep distinct, accessible media labels');
    const picker=page.locator('.editor-media-picker'),choices=picker.locator('.editor-media-choice');
    await picker.getByRole('button',{name:'Médiatár megnyitása'}).click();
    await page.waitForFunction(()=>document.querySelectorAll('.editor-media-choice').length===50);
    assert.equal(await choices.count(),50,`initial page at ${width}px`);
    assert.equal(await picker.getByRole('region',{name:'Médiatár találatok'}).getAttribute('aria-busy'),'false',
      'loaded asset results expose a settled state to assistive technology');
    await picker.getByRole('button',{name:'További médiafájl betöltése'}).click();
    await page.waitForFunction(()=>document.querySelectorAll('.editor-media-choice').length===100);
    assert.equal(await choices.nth(50).evaluate(el=>document.activeElement===el),true,
      'load-more keyboard focus moves to first newly appended tile');
    await choices.nth(50).press('Tab');
    assert.equal(await choices.nth(51).evaluate(el=>document.activeElement===el),true,
      'Tab reaches another newly appended tile without moving backwards');
    await picker.getByRole('button',{name:'További médiafájl betöltése'}).click();
    await page.waitForFunction(()=>document.querySelectorAll('.editor-media-choice').length===120);
    assert.equal(await choices.nth(100).evaluate(el=>document.activeElement===el),true,
      'last page hides load-more only after focus has moved to a valid new tile');
    assert.equal(await picker.getByRole('button',{name:'További médiafájl betöltése'}).isVisible(),false);
    const unique=await choices.evaluateAll(elements=>new Set(elements.map(el=>el.getAttribute('aria-label'))).size);
    assert.equal(unique,120,'no duplicate choices across pages with matching timestamps');
    assert.match(await choices.last().getAttribute('aria-label'),/^asset-0\.png kiválasztása/,'oldest image is reachable');
    assert.equal(await choices.last().locator('.editor-media-caption').textContent(),'Képaláírás a médiatárból','asset caption is shown in the shared Editor picker');
    assert.match(await choices.last().getAttribute('aria-label'),/képaláírás: Képaláírás a médiatárból/,'caption is included in the accessible asset choice name');
    const rights=choices.first().locator('.editor-media-rights');
    assert.match(await rights.textContent(),/Licenc: CC BY 4\.0 · Jogtulajdonos: <img src=x onerror=alert\(1\)> · Forrás: https:\/\/example\.test\/source · rögzített hozzájárulás: megadva · Jog lejárata: 2027-01-31 · Nyilvántartott adat, nem ellenőrzés\./,
      'the shared picker shows recorded rights details and does not imply they were verified');
    assert.equal(await rights.locator('img').count(),0,'rights metadata is rendered as text and cannot inject markup');
    assert.equal(await choices.first().getAttribute('aria-label'),'asset-119.png kiválasztása','rights metadata preserves the established media selection name');
    assert.equal(await choices.first().getAttribute('aria-describedby'),await rights.getAttribute('id'),'rights context is associated with the choice as an accessible description');
    const tileWidth=await choices.first().evaluate(el=>({scroll:el.scrollWidth,client:el.clientWidth}));
    assert.ok(tileWidth.scroll<=tileWidth.client+1,`rights text stays within its tile at ${width}px`);
    await choices.first().click();
    assert.deepEqual(await page.evaluate(()=>window.__choices),[{id:id(119),alt:'Picture 119',license:'CC BY 4.0'}],
      'rights details remain informational and do not block normal media selection');
    await picker.getByRole('button',{name:'Médiatár megnyitása'}).click();
    await page.evaluate(()=>{window.__choices=[]});
    await page.waitForFunction(()=>document.querySelectorAll('.editor-media-choice').length===50);
    await choices.last().press('Escape');
    assert.equal(await picker.getByRole('button',{name:'Médiatár megnyitása'}).evaluate(el=>document.activeElement===el),true,
      'Escape from an asset choice returns focus to the picker opener');
    assert.equal(await page.evaluate(()=>window.__outerEscapeCount),0,
      'Escape should not bubble to the global Editor mobile sheet handler');
    await picker.getByRole('button',{name:'Médiatár megnyitása'}).click();
    await page.waitForFunction(()=>document.querySelectorAll('.editor-media-choice').length===50);
    const search=picker.getByRole('searchbox',{name:'Keresés a Médiatárban'});
    await search.focus();await search.press('Escape');
    assert.equal(await picker.getByRole('button',{name:'Médiatár megnyitása'}).evaluate(el=>document.activeElement===el),true,
      'Escape from the search box closes the picker, preserving the Editor sheet');
    assert.equal(await page.evaluate(()=>window.__outerEscapeCount),0);
    await picker.getByRole('button',{name:'Médiatár megnyitása'}).click();
    await page.waitForFunction(()=>document.querySelectorAll('.editor-media-choice').length===50);
    await search.fill('asset-11');
    await page.waitForFunction(()=>document.querySelectorAll('.editor-media-choice').length===11);
    assert.match(await picker.locator('[role=status]').textContent(),/11 médiafájl betöltve a kereséshez/,
      'search result status explains that the count belongs to the active query');
    assert.equal(await picker.getByRole('button',{name:'További médiafájl betöltése'}).isVisible(),false);
    await picker.getByRole('button',{name:'asset-119.png kiválasztása'}).click();
    const results=await page.evaluate(()=>window.__choices);
    assert.deepEqual(results,[{id:id(119),alt:'Picture 119',license:'CC BY 4.0'}]);
    assert.equal(await picker.getByRole('button',{name:'Médiatár megnyitása'}).evaluate(el=>document.activeElement===el),true,
      'selection returns keyboard focus to the opener');
    assert.equal(await picker.locator('.editor-media-selected').getAttribute('src'),'/api/admin/media?id='+id(119));
    await picker.getByRole('button',{name:'Médiatár megnyitása'}).click();
    const searchStatus=picker.locator('[role="status"]');
    await search.fill('missing');
    await page.waitForFunction(()=>document.querySelector('.editor-media-current')?.getAttribute('aria-busy')==='false'&&document.querySelector('.editor-media-current')?.parentElement?.querySelector('[role="status"]')?.textContent.startsWith('Nincs találat.'));
    assert.equal(await searchStatus.textContent(),'Nincs találat. Tölts fel médiafájlt az Admin → Médiatár oldalon.',
      'an unrestricted image picker reports no search matches rather than an unsupported MIME type');
    await search.fill('temporary-error');
    await searchStatus.getByText('A Médiatár keresése átmenetileg nem érhető el.').waitFor();
    assert.equal(await picker.locator('[role="region"]').getAttribute('aria-busy'),'false');
    assert.equal(await picker.locator('.editor-media-choice').count(),0,'a failed new search clears old results');
    await search.fill('temporary-error');
    await picker.getByRole('button',{name:'recovered.png kiválasztása'}).waitFor();
    assert.equal(await picker.locator('[role="status"]').textContent(),'1 médiafájl betöltve a kereséshez',
      'a failed search can be retried without reopening the picker');
    await page.evaluate(async()=>{
      const {mediaAssetPicker}=await import('/editor-v2/ui/element-content-controls.js?v=20261218-caption-vtt-upload-fallback-v1');
      window.__videoChoices=[];
      document.getElementById('fixture').append(mediaAssetPicker('',assetId=>{window.__videoChoices.push(assetId);return true},{mimes:['video/webm']}));
    });
    const videoPicker=page.locator('.editor-media-picker').nth(1);
    await videoPicker.getByRole('button',{name:'Médiatár megnyitása'}).click();
    await page.waitForFunction(()=>document.querySelectorAll('.editor-media-picker')[1]?.querySelector('[role="region"]')?.getAttribute('aria-busy')==='false');
    assert.equal(await videoPicker.locator('.editor-media-choice').count(),0,'unsupported MIME files stay out of a type-restricted picker');
    assert.match(await videoPicker.locator('[role="status"]').textContent(),/nincs támogatott médiafájl.*további fájlokat/i,
      'an empty filtered page explains that more media can be loaded');
    await videoPicker.getByRole('button',{name:'További médiafájl betöltése'}).click();
    await videoPicker.getByRole('button',{name:'supported.webm kiválasztása'}).waitFor();
    assert.equal(await videoPicker.locator('[role="status"]').textContent(),'1 médiafájl betöltve',
      'the result count includes only visible files, not filtered-out MIME types');
    await videoPicker.getByRole('button',{name:'supported.webm kiválasztása'}).click();
    assert.deepEqual(await page.evaluate(()=>window.__videoChoices),['supported-video']);
    await page.evaluate(async()=>{
      const {mediaAssetPicker}=await import('/editor-v2/ui/element-content-controls.js?v=20261218-caption-vtt-upload-fallback-v1');
      window.__audioChoices=[];
      document.getElementById('fixture').append(mediaAssetPicker('',assetId=>{window.__audioChoices.push(assetId);return true},{mimes:['audio/mpeg']}));
    });
    const audioPicker=page.locator('.editor-media-picker').nth(2),audioRegion=audioPicker.getByRole('region',{name:'Médiatár találatok'});
    await audioPicker.getByRole('button',{name:'Médiatár megnyitása'}).click();
    await audioPicker.getByRole('button',{name:'first.mp3 kiválasztása'}).waitFor();
    await audioPicker.getByRole('button',{name:'További médiafájl betöltése'}).click();
    await page.getByText('A következő Médiatár-oldal most nem érhető el.').waitFor();
    assert.equal(await audioRegion.getAttribute('aria-busy'),'false','a failed page returns the result region to a settled state');
    assert.equal(await audioPicker.locator('.editor-media-choice').count(),1,'failed pagination preserves already loaded choices');
    const retry=audioPicker.getByRole('button',{name:'További médiafájl betöltése'});
    assert.equal(await retry.isEnabled(),true,'a failed cursor page remains retryable');
    assert.equal(await retry.evaluate(el=>document.activeElement===el),true,'failure returns focus to the retry control');
    await retry.click();
    await audioPicker.getByRole('button',{name:'older.mp3 kiválasztása'}).waitFor();
    assert.equal(await audioPicker.locator('.editor-media-choice').count(),2,'retry appends the missing page once');
    assert.equal(await audioPicker.getByRole('button',{name:'További médiafájl betöltése'}).isVisible(),false);
    await audioPicker.getByRole('button',{name:'older.mp3 kiválasztása'}).click();
    assert.deepEqual(await page.evaluate(()=>window.__audioChoices),['older-audio']);
    await page.evaluate(async()=>{
      const {mediaAssetPicker}=await import('/editor-v2/ui/element-content-controls.js?v=20261218-caption-vtt-upload-fallback-v1');
      window.__recoveredSelection=[];
      document.getElementById('fixture').append(mediaAssetPicker('missing-selected',assetId=>{window.__recoveredSelection.push(assetId);return true}));
    });
    const stalePicker=page.locator('.editor-media-picker').nth(3),stalePreview=stalePicker.locator('.editor-media-selected');
    await stalePicker.getByText('A kiválasztott médiafájl nem érhető el. Válassz új fájlt, vagy távolítsd el a kapcsolatot.').waitFor();
    assert.equal(await stalePicker.locator('.editor-media-selection').getAttribute('class'),'editor-media-selection is-unavailable',
      'an inaccessible saved asset is announced without dropping its repair controls');
    assert.equal(await stalePreview.getAttribute('alt'),'A kiválasztott kép nem érhető el.');
    const staleClear=stalePicker.getByRole('button',{name:'Kép eltávolítása'});
    assert.equal(await staleClear.isEnabled(),true,'a stale media reference remains explicitly removable');
    await staleClear.click();
    assert.equal(await page.locator('.editor-media-selection.is-unavailable').count(),0,
      'clearing a stale selection removes its unavailable state');
    assert.deepEqual(await page.evaluate(()=>window.__recoveredSelection),['']);
    await stalePicker.getByRole('button',{name:'Médiatár megnyitása'}).click();
    await stalePicker.getByRole('button',{name:'asset-119.png kiválasztása'}).click();
    assert.equal(await stalePicker.locator('.editor-media-selection.is-unavailable').count(),0,
      'choosing a replacement asset clears stale preview state');
    await page.evaluate(async()=>{
      const {mediaAssetPicker}=await import('/editor-v2/ui/element-content-controls.js?v=20261218-caption-vtt-upload-fallback-v1');
      window.__recoveredVideo=[];window.__recoveredAudio=[];
      document.getElementById('fixture').append(
        mediaAssetPicker('missing-video',assetId=>{window.__recoveredVideo.push(assetId);return true},{selectedKind:'video',mimes:['video/webm']}),
        mediaAssetPicker('missing-audio',assetId=>{window.__recoveredAudio.push(assetId);return true},{selectedKind:'audio',mimes:['audio/mpeg']})
      );
    });
    const videoStale=page.locator('.editor-media-picker').nth(4),audioStale=page.locator('.editor-media-picker').nth(5);
    const unavailableMessage='A kiválasztott médiafájl nem érhető el. Válassz új fájlt, vagy távolítsd el a kapcsolatot.';
    await videoStale.getByText(unavailableMessage).waitFor();
    await audioStale.getByText(unavailableMessage).waitFor();
    assert.equal(await videoStale.locator('.editor-media-selected').getAttribute('aria-label'),'A kiválasztott médiafájl nem érhető el.');
    assert.equal(await audioStale.locator('.editor-media-selected').getAttribute('aria-label'),'A kiválasztott médiafájl nem érhető el.');
    assert.deepEqual(await page.evaluate(()=>[window.__recoveredVideo,window.__recoveredAudio]),[[],[]],
      'metadata discovery never changes a draft selection');
    await videoStale.getByRole('button',{name:'Videó eltávolítása'}).click();
    assert.equal(await videoStale.locator('.editor-media-selection.is-unavailable').count(),0);
    assert.deepEqual(await page.evaluate(()=>window.__recoveredVideo),[''],
      'a missing video can be removed explicitly');
    await videoStale.getByRole('button',{name:'Médiatár megnyitása'}).click();
    await videoStale.getByRole('button',{name:'További médiafájl betöltése'}).click();
    await videoStale.getByRole('button',{name:'supported.webm kiválasztása'}).click();
    assert.equal(await videoStale.locator('.editor-media-selection.is-unavailable').count(),0,
      'an active video replaces the stale video without retaining its warning');
    assert.equal(await videoStale.getByText(unavailableMessage,{exact:true}).count(),0,
      'the stale unavailable message is cleared after video recovery');
    await audioStale.getByRole('button',{name:'Hang eltávolítása'}).click();
    assert.equal(await audioStale.locator('.editor-media-selection.is-unavailable').count(),0);
    assert.deepEqual(await page.evaluate(()=>window.__recoveredAudio),[''],
      'a missing audio can be removed explicitly');
    await audioStale.getByRole('button',{name:'Médiatár megnyitása'}).click();
    await audioStale.getByRole('button',{name:'first.mp3 kiválasztása'}).click();
    assert.equal(await audioStale.locator('.editor-media-selection.is-unavailable').count(),0,
      'an active audio replaces the stale audio without retaining its warning');
    assert.equal(await audioStale.getByText(unavailableMessage,{exact:true}).count(),0,
      'the stale unavailable message is cleared after audio recovery');
    await page.evaluate(async({firstId,secondId})=>{
      const {mediaAssetPicker,setMediaAssetPickerSelection}=await import('/editor-v2/ui/element-content-controls.js?v=20261218-caption-vtt-upload-fallback-v1');
      window.__externalSelectionCalls=[];
      const picker=mediaAssetPicker(firstId,id=>{window.__externalSelectionCalls.push(id);return true});
      document.getElementById('fixture').append(picker);
      window.__syncMediaSelection=id=>setMediaAssetPickerSelection(picker,id);
      window.__mediaSelectionIds={firstId,secondId};
    },{firstId:id(119),secondId:id(118)});
    const synchronizedPicker=page.locator('.editor-media-picker').nth(6);
    await synchronizedPicker.getByRole('button',{name:'Médiatár megnyitása'}).click();
    await page.waitForFunction(()=>document.querySelectorAll('.editor-media-picker')[6]?.querySelector('[role="region"]')?.getAttribute('aria-busy')==='false');
    await page.evaluate(()=>window.__syncMediaSelection(window.__mediaSelectionIds.secondId));
    assert.equal(await synchronizedPicker.locator('.editor-media-current').isHidden(),true,
      'external Page Model changes close the picker after model synchronization');
    assert.equal(await synchronizedPicker.locator('.editor-media-selected').getAttribute('src'),
      '/api/admin/media?id='+id(118),'the mounted preview follows the current Page Model asset');
    assert.deepEqual(await page.evaluate(()=>window.__externalSelectionCalls),[],
      'external Page Model synchronization updates the view without emitting an authoring command');
    await page.evaluate(()=>window.__syncMediaSelection(''));
    assert.equal(await synchronizedPicker.locator('.editor-media-selected').count(),0,
      'external Page Model clearing removes the stale selection preview');
    assert.deepEqual(await page.evaluate(()=>window.__externalSelectionCalls),[],
      'external clearing remains a view update and never emits a media-selection callback');
    assert.deepEqual(errors,[],`no uncaught picker error at ${width}px`);
    await page.close();
  }
  assert.equal(requests.filter(x=>x.before!==null&&x.mime===null).length,4,'every image page 2 and 3 uses a cursor rather than repeating page 1');
  assert.ok(requests.every(x=>x.method==='GET'),'asset browsing never sends a Save, Publish or upload request');
  assert.deepEqual(metadataRequests.filter(id=>['missing-video','missing-audio'].includes(id)),
    ['missing-video','missing-audio','missing-video','missing-audio'],
    'restored playable IDs are checked once per picker at each responsive viewport');
});

test('Editor Media picker reports upload progress, supports cancel, and retries explicitly on mobile and desktop',async t=>{
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/creator/tina/editor'){
      res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><head><link rel="stylesheet" href="/editor-v2/editor-refresh.css?v=20261217-picker-upload-progress-v1"></head><body><div id="fixture"></div></body></html>');return;
    }
    if(url.pathname==='/creator/tina/media'&&req.method==='HEAD'){res.writeHead(200,{'Cache-Control':'private, no-store'});res.end();return}
    if(url.pathname==='/creator/tina/media'&&req.method==='GET'){
      res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'private, no-store'});res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf5sAAAAASUVORK5CYII=','base64'));return;
    }
    const file=resolve(root,'.'+url.pathname);
    if(!file.startsWith(root+'/')){res.writeHead(403).end();return}
    try{res.setHeader('Content-Type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  for(const width of [390,1366]){
    const page=await browser.newPage({viewport:{width,height:850}});page.setDefaultTimeout(7000);
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.goto('http://127.0.0.1:'+server.address().port+'/creator/tina/editor');
    await page.evaluate(async()=>{
      window.__uploadBehaviors=[{kind:'pending'},{kind:'response',status:403,payload:{ok:false,error:{message:'A feltöltéshez szerkesztői jogosultság kell.'}}},{kind:'response',status:429,payload:{ok:false,error:{message:'Túl sok feltöltés. Várj az újrapróbálással.'}}},{kind:'response',status:201,payload:{ok:true,data:{id:'00000000-0000-4000-8000-000000000001',name:'retry.png',mimeType:'image/png',altText:'',caption:''}}},{kind:'pending'},{kind:'pending'}];
      window.__uploadLog=[];window.__selectedAssets=[];
      class ControlledUploadXHR{
        constructor(){this.upload={};this.status=0;this.response=null;this.headers={};this.timeout=0;this.responseType=''}
        open(method,url){this.method=method;this.url=url}
        setRequestHeader(name,value){this.headers[name.toLowerCase()]=value}
        send(file){
          const behavior=window.__uploadBehaviors.shift();this.file=file;this.behavior=behavior;
          window.__uploadLog.push({method:this.method,url:this.url,headers:this.headers,name:file.name,size:file.size});
          this.upload.onprogress?.({lengthComputable:true,loaded:40,total:100});
          if(behavior.kind==='pending'){window.__pendingUpload=this;return}
          setTimeout(()=>{if(this.aborted)return;this.status=behavior.status;this.response=behavior.payload;this.onload?.()},30);
        }
        abort(){this.aborted=true;this.onabort?.()}
      }
      window.XMLHttpRequest=ControlledUploadXHR;
      const {mediaAssetPicker}=await import('/editor-v2/ui/element-content-controls.js?v=20261218-caption-vtt-upload-fallback-v1');
      const picker=mediaAssetPicker('',(assetId,asset)=>{window.__selectedAssets.push({assetId,name:asset?.name});return true},{mimes:['image/png']});
      window.__picker=picker;
      document.querySelector('#fixture').append(picker);
    });
    const picker=page.locator('.editor-media-picker'),input=picker.getByLabel('Feltöltés a saját médiatárba');
    await input.setInputFiles({name:'cancel.png',mimeType:'image/png',buffer:Buffer.from('png')});
    const progress=picker.getByRole('progressbar',{name:'Médiafeltöltés előrehaladása'});
    await assert.doesNotReject(()=>progress.waitFor());
    await page.waitForFunction(()=>document.querySelector('.editor-media-picker [role="status"]')?.textContent==='Feltöltés: 40%');
    assert.equal(await progress.evaluate(element=>element.value),40,`upload percentage is exposed on ${width}px`);
    assert.equal(await picker.getByRole('button',{name:'Feltöltés megszakítása'}).isVisible(),true);
    assert.equal(await input.isDisabled(),true,'the file input cannot start a second concurrent upload');
    if(width===390)assert.ok(await picker.getByRole('button',{name:'Feltöltés megszakítása'}).evaluate(element=>element.getBoundingClientRect().height>=44),'mobile upload actions retain touch-sized targets');
    await picker.getByRole('button',{name:'Feltöltés megszakítása'}).click();
    await page.getByText(/A feltöltést megszakítottad/).waitFor();
    assert.equal(await picker.getByRole('button',{name:'Feltöltés újrapróbálása'}).isVisible(),false,'an aborted request is never retried automatically');
    assert.equal(await input.evaluate(element=>document.activeElement===element),true,'cancel restores focus to the upload input');
    await input.setInputFiles({name:'forbidden.png',mimeType:'image/png',buffer:Buffer.from('png')});
    await page.getByText('A feltöltéshez szerkesztői jogosultság kell.').waitFor();
    assert.equal(await picker.getByRole('button',{name:'Feltöltés újrapróbálása'}).isVisible(),false,'authorization failures are not offered as retryable');
    await input.setInputFiles({name:'retry.png',mimeType:'image/png',buffer:Buffer.from('png')});
    await page.getByText('Túl sok feltöltés. Várj az újrapróbálással.').waitFor();
    const retry=picker.getByRole('button',{name:'Feltöltés újrapróbálása'});
    assert.equal(await retry.isVisible(),true,'retry is offered only after a retryable server failure');
    assert.match(await retry.getAttribute('title'),/ellenőrizd a Médiatárat/i,'ambiguous failures warn about duplicate delivery before retry');
    await retry.click();
    await page.getByText('Feltöltve: retry.png').waitFor();
    assert.equal(await progress.evaluate(element=>element.value),100,'the progress bar reaches complete only after a valid persisted-asset response');
    assert.equal(await picker.locator('.editor-media-selection img').getAttribute('alt'),'Kiválasztott kép');
    assert.deepEqual(await page.evaluate(()=>window.__selectedAssets),[{assetId:'00000000-0000-4000-8000-000000000001',name:'retry.png'}]);
    assert.equal(await page.evaluate(()=>window.__uploadLog.length),4,'retry is explicit after a cancellation and a transient server failure; forbidden retries are omitted');
    const uploadLog=await page.evaluate(()=>window.__uploadLog);
    assert.ok(uploadLog.every(request=>request.method==='POST'&&request.url.startsWith('/creator/tina/media?name=')),`all requests remain tenant-scoped at ${width}px`);
    assert.ok(uploadLog.every(request=>request.headers['content-type']==='image/png'));
    await input.setInputFiles({name:'late-upload.png',mimeType:'image/png',buffer:Buffer.from('png')});
    await page.waitForFunction(()=>document.querySelector('.editor-media-picker [role="status"]')?.textContent==='Feltöltés: 40%');
    await page.evaluate(async()=>{
      const {setMediaAssetPickerSelection}=await import('/editor-v2/ui/element-content-controls.js?v=20261218-caption-vtt-upload-fallback-v1');
      setMediaAssetPickerSelection(window.__picker,'00000000-0000-4000-8000-000000000002');
    });
    await page.evaluate(()=>{
      const xhr=window.__pendingUpload;xhr.status=201;
      xhr.response={ok:true,data:{id:'00000000-0000-4000-8000-000000000003',name:'late-upload.png',mimeType:'image/png',altText:'',caption:''}};
      xhr.onload();
    });
    await page.getByText('A fájl feltöltődött a Médiatárba, de a mező közben megváltozott; válaszd ki a fájlt a Médiatárból.').waitFor();
    assert.match(await picker.locator('.editor-media-selection img').getAttribute('src'),/id=00000000-0000-4000-8000-000000000002$/,'a late success cannot replace the newer Inspector asset selection');
    assert.deepEqual(await page.evaluate(()=>window.__selectedAssets),[{assetId:'00000000-0000-4000-8000-000000000001',name:'retry.png'}],'the stale upload completion does not invoke the Page Model selection callback');
    assert.equal(await page.evaluate(()=>window.__uploadLog.length),5,'the completed upload remains tenant-scoped and is not silently repeated');
    await input.setInputFiles({name:'obsolete-failure.png',mimeType:'image/png',buffer:Buffer.from('png')});
    await page.waitForFunction(()=>document.querySelector('.editor-media-picker [role="status"]')?.textContent==='Feltöltés: 40%');
    await page.evaluate(async()=>{
      const {setMediaAssetPickerSelection}=await import('/editor-v2/ui/element-content-controls.js?v=20261218-caption-vtt-upload-fallback-v1');
      setMediaAssetPickerSelection(window.__picker,'00000000-0000-4000-8000-000000000004');
    });
    await page.evaluate(()=>{
      const xhr=window.__pendingUpload;xhr.status=429;
      xhr.response={ok:false,error:{message:'Túl sok feltöltés. Várj az újrapróbálással.'}};xhr.onload();
    });
    await page.getByText('Médiatár-kép kiválasztva.').waitFor();
    assert.match(await picker.locator('.editor-media-selection img').getAttribute('src'),/id=00000000-0000-4000-8000-000000000004$/,'a late failure cannot replace the newer Inspector selection status or preview');
    assert.equal(await picker.getByRole('button',{name:'Feltöltés újrapróbálása'}).isVisible(),false,'a stale retryable failure cannot resurrect a retry button after the selection has discarded its file');
    assert.equal(await page.evaluate(()=>window.__uploadLog.length),6,'selection changes do not trigger another upload');
    assert.deepEqual(errors,[]);
    await page.close();
  }
});

test('shared Media Picker combines site taxonomy filters with search MIME and fresh pagination',async t=>{
  const id=index=>`00000000-0000-4000-8000-${String(index).padStart(12,'0')}`;
  const folder=id(701),otherFolder=id(702),tag=id(703),collection=id(704),selected=id(799);
  const assets=[
    {id:id(719),name:'match-first.png',mimeType:'image/png',folderId:folder,tagIds:[tag],collectionIds:[collection]},
    {id:id(718),name:'match-second.png',mimeType:'image/png',folderId:folder,tagIds:[tag],collectionIds:[collection]},
    {id:id(717),name:'match-third.png',mimeType:'image/png',folderId:folder,tagIds:[tag],collectionIds:[collection]},
    {id:id(716),name:'match-other.png',mimeType:'image/png',folderId:otherFolder,tagIds:[],collectionIds:[]},
    {id:id(715),name:'match-root.png',mimeType:'image/png',folderId:null,tagIds:[],collectionIds:[]},
    {id:id(714),name:'match-song.wav',mimeType:'audio/wav',folderId:folder,tagIds:[tag],collectionIds:[collection]},
    {id:id(713),name:'slow-obsolete.png',mimeType:'image/png',folderId:folder,tagIds:[],collectionIds:[]},
    {id:id(712),name:'slow-current.png',mimeType:'image/png',folderId:otherFolder,tagIds:[],collectionIds:[]}
  ];
  const listRequests=[],methods=[];let organizationCalls=0,failOrganization=true,removedFolder=false;
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');methods.push(req.method);
    const json=(value,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(value));};
    if(url.pathname==='/'){res.writeHead(200,{'content-type':'text/html'});return res.end('<!doctype html><html><head><link rel="stylesheet" href="/editor-v2/editor-refresh.css?v=20261203-editor-components-responsive-v2"></head><body><main id="fixture" style="width:min(360px,100%)"></main></body></html>');}
    if(url.pathname==='/api/admin/media'&&url.searchParams.get('organization')==='1'){
      organizationCalls++;
      if(failOrganization){failOrganization=false;return json({ok:false,error:{message:'Offline taxonomy'}},503);}
      return json({ok:true,data:{folders:[...(!removedFolder?[{id:folder,name:'Stream képek'}]:[]),{id:otherFolder,name:'Egyéb képek'},{id:'invalid',name:'Invalid group'}],tags:[{id:tag,name:'Fortnite'}],collections:[{id:collection,name:'Kedvencek'}]}});
    }
    if(url.pathname==='/api/admin/media'&&!url.searchParams.has('id')){
      const filters=Object.fromEntries(url.searchParams);listRequests.push(filters);
      if(removedFolder&&filters.folderId===folder)return json({ok:false,error:{message:'A szűrő már nem elérhető.'}},400);
      let items=assets.filter(asset=>(!filters.mime||asset.mimeType.startsWith(filters.mime+'/'))&&(!filters.folderId||(filters.folderId==='root'?asset.folderId===null:asset.folderId===filters.folderId))&&(!filters.tagId||asset.tagIds.includes(filters.tagId))&&(!filters.collectionId||asset.collectionIds.includes(filters.collectionId))&&(!filters.q||asset.name.includes(filters.q)));
      if(filters.q==='slow'&&!filters.folderId)await new Promise(done=>setTimeout(done,450));
      if(filters.before)items=items.slice(items.findIndex(item=>item.id===filters.before)+1);
      const page=items.slice(0,2);return json({ok:true,data:{assets:page.map(asset=>({...asset,previewUrl:'/api/admin/media?id='+asset.id})),nextCursor:items.length>2?page.at(-1).id:null}});
    }
    if(url.pathname==='/api/admin/media'){res.writeHead(200,{'content-type':'image/svg+xml'});return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"/>');}
    const target=resolve(root,'.'+url.pathname);if(!target.startsWith(root+'/'))return res.writeHead(403).end();
    try{const body=await readFile(target);res.writeHead(200,{'content-type':{'.js':'text/javascript','.css':'text/css'}[extname(target)]||'application/octet-stream'});res.end(body);}catch{if(!res.headersSent)res.writeHead(404);res.end();}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done));});
  for(const width of [390,1366]){
    failOrganization=true;removedFolder=false;
    const page=await browser.newPage({viewport:{width,height:900}}),errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.goto('http://127.0.0.1:'+server.address().port);
    await page.evaluate(async selected=>{
      const {mediaAssetPicker}=await import('/editor-v2/ui/element-content-controls.js?v=20261218-caption-vtt-upload-fallback-v1');window.__taxonomyChoices=[];
      document.getElementById('fixture').append(mediaAssetPicker(selected,id=>{window.__taxonomyChoices.push(id);return true},{mimes:['image/png']}));
    },selected);
    const picker=page.locator('.editor-media-picker'),choices=picker.locator('.editor-media-choice'),summary=picker.locator('summary');
    const folderFilter=picker.getByRole('combobox',{name:'Mappa szűrő'}),tagFilter=picker.getByRole('combobox',{name:'Címke szűrő'}),collectionFilter=picker.getByRole('combobox',{name:'Gyűjtemény szűrő'});
    const opener=()=>picker.getByRole('button',{name:'Médiatár megnyitása',exact:true});
    const beforeOrganization=organizationCalls;
    await opener().click();await choices.first().waitFor();
    assert.equal(organizationCalls,beforeOrganization,'ordinary picker opening does not fetch unused taxonomy');
    await summary.click();await picker.getByText('A médiatár rendezési adatai nem tölthetők be.').waitFor();
    assert.equal(await folderFilter.isDisabled(),true);
    assert.ok(await choices.count()>0,'a taxonomy error does not disable ordinary media browsing');
    await picker.getByRole('button',{name:'Rendezési adatok újrapróbálása'}).click();await picker.getByText('A rendezési adatok betöltve.',{exact:true}).waitFor();
    assert.deepEqual(await folderFilter.locator('option').allTextContents(),['Minden mappa','Gyökér · mappa nélkül','Stream képek','Egyéb képek'],'invalid group data never appears as a selectable taxonomy ID');
    await folderFilter.selectOption(folder);await picker.getByRole('button',{name:'match-first.png kiválasztása'}).waitFor();
    await tagFilter.selectOption(tag);await picker.getByRole('button',{name:'match-first.png kiválasztása'}).waitFor();
    await collectionFilter.selectOption(collection);await picker.getByRole('button',{name:'match-first.png kiválasztása'}).waitFor();
    assert.match(await summary.textContent(),/3 aktív/);
    const search=picker.getByRole('searchbox',{name:'Keresés a Médiatárban'});
    await search.fill('match');assert.equal(await choices.count(),0,'changing search immediately removes stale selectable tiles');
    await picker.getByRole('button',{name:'match-second.png kiválasztása'}).waitFor();
    await picker.getByRole('button',{name:'További médiafájl betöltése'}).click();await picker.getByRole('button',{name:'match-third.png kiválasztása'}).waitFor();
    assert.deepEqual(await choices.allTextContents(),['match-first.png','match-second.png','match-third.png']);
    assert.deepEqual(listRequests.at(-1),{limit:'50',q:'match',before:id(718),folderId:folder,tagId:tag,collectionId:collection,mime:'image'},'pagination uses exact query, taxonomy and MIME for the current result set');
    await folderFilter.selectOption('root');await picker.getByText('Nincs a szűrőknek megfelelő médiafájl. Módosítsd vagy töröld a szűrőket.').waitFor();
    assert.equal(listRequests.at(-1).before,undefined,'new filter never carries a previous result-set cursor');
    assert.equal(listRequests.at(-1).folderId,'root');
    const reset=picker.getByRole('button',{name:'Média szűrők törlése'});await reset.click();
    assert.equal(await summary.evaluate(el=>document.activeElement===el),true,'reset restores keyboard focus to the taxonomy summary');
    assert.equal(await search.inputValue(),'match','taxonomy reset leaves the ordinary query intact');
    assert.deepEqual(await Promise.all([folderFilter.inputValue(),tagFilter.inputValue(),collectionFilter.inputValue()]),['','','']);
    await picker.getByRole('button',{name:'match-first.png kiválasztása'}).waitFor();
    assert.equal(listRequests.at(-1).folderId,undefined);assert.equal(listRequests.at(-1).tagId,undefined);assert.equal(listRequests.at(-1).collectionId,undefined);
    const requestStart=listRequests.length;await search.fill('slow');
    const slowRequest=()=>listRequests.slice(requestStart).some(request=>request.q==='slow'&&!request.folderId);
    for(let i=0;i<100&&!slowRequest();i++)await new Promise(done=>setTimeout(done,10));
    assert.ok(slowRequest(),'the race fixture receives a stale unfiltered request before the filter changes');
    await folderFilter.selectOption(otherFolder);await picker.getByRole('button',{name:'slow-current.png kiválasztása'}).waitFor();
    await page.waitForTimeout(500);
    assert.equal(await choices.count(),1,'late unfiltered search cannot replace newer filtered results');
    assert.equal(await choices.first().textContent(),'slow-current.png');
    assert.deepEqual(await page.evaluate(()=>window.__taxonomyChoices),[],'browsing never updates the Page Model');
    assert.equal(await picker.locator('.editor-media-selected').getAttribute('src'),'/api/admin/media?id='+selected);
    await picker.getByRole('button',{name:'slow-current.png kiválasztása'}).click();
    assert.deepEqual(await page.evaluate(()=>window.__taxonomyChoices),[id(712)]);
    assert.equal(await opener().evaluate(el=>document.activeElement===el),true);
    await opener().click();await picker.getByText('A rendezési adatok betöltve.',{exact:true}).waitFor();
    assert.equal(await folderFilter.inputValue(),otherFolder,'reopened picker preserves its mounted filter');
    await folderFilter.selectOption(folder);await picker.getByRole('button',{name:'slow-obsolete.png kiválasztása'}).waitFor();
    await summary.click();removedFolder=true;const deletedFilterRequests=listRequests.length;await summary.click();
    await picker.getByText('Egy korábbi szűrő már nem érhető el. Válassz másikat vagy töröld a szűrőket.',{exact:true}).waitFor();
    assert.equal(await choices.count(),0,'removed taxonomy invalidates old results');
    assert.equal(listRequests.length,deletedFilterRequests,'confirmed unavailable taxonomy does not request a known-invalid group');
    assert.equal(await folderFilter.inputValue(),folder,'removed taxonomy is not silently cleared and broadened');
    await reset.click();await picker.getByRole('button',{name:'slow-current.png kiválasztása'}).waitFor();
    assert.equal(await folderFilter.inputValue(),'');
    assert.deepEqual(await page.evaluate(()=>window.__taxonomyChoices),[id(712)],'filter maintenance remains display-only');
    await search.press('Escape');assert.equal(await opener().evaluate(el=>document.activeElement===el),true);
    assert.deepEqual(errors,[]);await page.close();
  }
  assert.ok(methods.every(method=>method==='GET'),'taxonomy discovery and filtering use only authenticated read requests');
});

test('page media replacement uses the real picker, explicit confirmation, active HEAD fence and one draft-only Undo',async t=>{
  const old='00000000-0000-4000-8000-000000000101',replacement='00000000-0000-4000-8000-000000000202';
  const requests=[];let pendingHead=null,headMode='delay';
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l5sAAAAASUVORK5CYII=','base64');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    if(url.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><html><body><main id="fixture"></main></body></html>');return;}
    if(url.pathname==='/api/admin/media'){
      requests.push({method:req.method,id:url.searchParams.get('id'),mime:url.searchParams.get('mime')});
      if(req.method==='HEAD'){
        const finish=()=>{res.writeHead(headMode==='missing'?404:200,{'Content-Type':'image/png','Cache-Control':'private, no-store'});res.end();};
        if(headMode==='delay'){pendingHead=finish;return;}finish();return;
      }
      if(url.searchParams.has('id')){res.writeHead(200,{'Content-Type':'image/png'});res.end(png);return;}
      res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:true,data:{assets:[{id:replacement,name:'Eredeti helyett.png',mimeType:'image/png',archivedAt:null,previewUrl:'/api/admin/media?id='+replacement}],nextCursor:null}}));return;
    }
    const file=resolve(root,'.'+url.pathname);if(!file.startsWith(root+'/')){res.writeHead(403);res.end();return;}
    try{const content=await readFile(file);res.writeHead(200,{'Content-Type':extname(file)==='.js'?'text/javascript':'application/octet-stream'});res.end(content);}
    catch{res.writeHead(404);res.end();}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  let browser;t.after(async()=>{if(pendingHead)pendingHead();await browser?.close();await new Promise(done=>server.close(done));});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:390,height:844}});page.setDefaultTimeout(5000);const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(async({old})=>{
    const {createDocument,createNode}=await import('/editor-v2/core/schema.js');const {createEditorState}=await import('/editor-v2/core/state.js');const {execute}=await import('/editor-v2/core/commands.js');
    const {renderMediaReferenceReplacement}=await import('/editor-v2/ui/media-reference-replacement.js');
    const documentModel=createDocument();documentModel.siteId='site-a';const model=documentModel.pages[documentModel.activePageId];
    for(const text of ['Első kép','Második kép']){const node=createNode('image',{name:text,parentId:model.rootId,metadata:{contentVersion:1},props:{assetId:old,alt:text,src:''}});model.nodes[node.id]=node;model.nodes[model.rootId].children.push(node.id);}
    window.__mediaState=createEditorState(documentModel);window.__account='account-a';window.__applyCount=0;
    window.__mediaController=renderMediaReferenceReplacement({getDocument:()=>window.__mediaState.document,getAccountScope:()=>window.__account,onApply:payload=>{window.__applyCount++;execute(window.__mediaState,{type:'media.references.replace',payload});window.__mediaController.refresh();return true;}});
    window.__getMedia=()=>Object.values(window.__mediaState.document.pages[window.__mediaState.document.activePageId].nodes).filter(node=>node.type==='image').map(node=>({id:node.props.assetId,alt:node.props.alt}));
    window.__undoMedia=()=>{execute(window.__mediaState,{type:'history.undo'});window.__mediaController.refresh();};
    document.getElementById('fixture').append(window.__mediaController.element);
  },{old});
  const panel=page.locator('.page-media-reference-replacement'),status=panel.locator('[data-media-replacement-status]'),source=panel.getByRole('combobox',{name:'Cserélendő médiaazonosító'}),apply=panel.getByRole('button',{name:'Hivatkozások cseréje a piszkozatban'}),confirm=panel.getByRole('checkbox');
  await panel.getByText('Média-hivatkozások cseréje',{exact:true}).click();
  assert.equal(requests.length,0,'opening the impact report does not call the registry');
  const choose=async()=>{await source.selectOption(old);assert.equal(await panel.locator('[aria-label="Érintett média-hivatkozások"] li').count(),2);await panel.getByRole('button',{name:'Médiatár megnyitása'}).click();await panel.getByRole('button',{name:'Eredeti helyett.png kiválasztása'}).click();assert.equal(await apply.isDisabled(),true);await confirm.check();};
  const search=panel.getByRole('searchbox',{name:'Médiaforrás keresése'});
  await search.fill('<img src=x>');
  assert.equal(await source.isDisabled(),true);
  assert.equal(await panel.locator('.media-reference-location').count(),0);
  await search.fill('\u0301');
  assert.equal(await source.isDisabled(),true);
  await search.fill('elso masodik');
  assert.equal(await source.isDisabled(),true);
  await search.fill('assetId MASODIK');
  assert.match(await source.locator('option').last().textContent(),/Második kép/);
  await search.fill('MÁSODIK');
  assert.match(await source.locator('option').last().textContent(),/Második kép/);
  assert.equal(requests.length,0,'search is local to the draft');
  await choose();assert.equal(requests.filter(r=>r.method==='HEAD').length,0,'choosing a file is not a mutation or a verification write');
  await apply.click();await page.waitForFunction(()=>document.querySelector('.page-media-reference-replacement').getAttribute('aria-busy')==='true');
  for(let i=0;i<50&&!pendingHead;i++)await new Promise(done=>setTimeout(done,10));assert.ok(pendingHead);
  await page.evaluate(()=>{window.__account='account-b';window.__mediaController.refresh();});
  assert.equal(await panel.getAttribute('aria-busy'),'false','switching account unlocks the panel without waiting for the old HEAD');
  headMode='present';pendingHead();pendingHead=null;
  await page.waitForFunction(()=>document.querySelector('.page-media-reference-replacement').getAttribute('aria-busy')==='false');
  assert.equal(await page.evaluate(()=>window.__applyCount),0,'an account switch during HEAD prevents the stale apply');
  assert.equal(await panel.locator('[aria-label="Cserélendő médiaazonosító"]').inputValue(),'');assert.deepEqual(await page.evaluate(()=>window.__getMedia()),[{id:old,alt:'Első kép'},{id:old,alt:'Második kép'}]);
  await page.evaluate(()=>{window.__account='account-a';window.__mediaController.refresh();});
  assert.equal(await search.inputValue(),'','account changes clear the query');
  await search.fill('props.assetId');
  await choose();
  await search.fill('nincs ilyen kép');
  assert.equal(await confirm.isChecked(),false);
  assert.equal(await apply.isDisabled(),true);
  assert.equal(await panel.locator('[aria-label="Cserélendő médiaazonosító"]').inputValue(),'');
  await search.fill(old.slice(-8));
  await choose();
  const cancel=panel.getByRole('button',{name:'Ellenőrzés megszakítása'});
  // Simulate a transport that returns a valid response even after abort.
  await page.evaluate(()=>{
    const native=window.fetch;
    window.fetch=(url,options)=>{
      if(options?.method!=='HEAD')return native(url,options);
      window.fetch=native;
      window.__verificationSignal=options.signal;
      return new Promise(resolve=>{window.__releaseHead=()=>resolve(new Response(null,{headers:{'Content-Type':'image/png'}}));});
    };
  });
  await apply.click();await cancel.click();
  assert.equal(await page.evaluate(()=>window.__verificationSignal.aborted),true);
  assert.equal(await confirm.evaluate(el=>document.activeElement===el),true);
  assert.equal(await confirm.isChecked(),false);
  await status.getByText(/megszakítva/).waitFor();
  headMode='delay';await confirm.check();await apply.click();
  await page.evaluate(()=>window.__releaseHead());
  assert.equal(await panel.getAttribute('aria-busy'),'true','late response cannot release a newer verification');
  assert.equal(await page.evaluate(()=>window.__applyCount),0);
  await panel.locator(':scope > summary').focus();
  await status.getByText(/túl sokáig tartott/).waitFor({timeout:22000});
  assert.equal(await confirm.isChecked(),false);
  assert.equal(await apply.isDisabled(),true);
  assert.equal(await panel.locator(':scope > summary').evaluate(el=>document.activeElement===el),true,'timeout does not steal focus');
  assert.equal(await page.evaluate(()=>window.__applyCount),0,'timeout leaves the draft unchanged');
  assert.ok(pendingHead);pendingHead();pendingHead=null;
  headMode='missing';await confirm.check();await apply.click();await status.getByText(/nem ellenőrizhető ezen a webhelyen/).waitFor();
  assert.equal(await page.evaluate(()=>window.__applyCount),0);assert.equal(await confirm.isChecked(),false);assert.equal(await source.inputValue(),old,'failed verification keeps the current draft choice');
  headMode='present';await confirm.check();await apply.click();await status.getByText(/cserélve a piszkozatban/).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.__getMedia()),[{id:replacement,alt:'Első kép'},{id:replacement,alt:'Második kép'}]);assert.equal(await page.evaluate(()=>window.__applyCount),1);
  await page.evaluate(()=>window.__undoMedia());assert.deepEqual(await page.evaluate(()=>window.__getMedia()),[{id:old,alt:'Első kép'},{id:old,alt:'Második kép'}]);
  assert.ok(requests.every(request=>['GET','HEAD'].includes(request.method)),'replacement never saves, publishes, uploads or alters registry records');
  assert.deepEqual(errors,[]);
});

for(const width of [390,768,1366])test(`page media usage navigator opens the exact authored row and responsive field, and clears stale account scope without a page write at ${width}px`,async t=>{
  const {createDocument,createNode,createPage}=await import('../../public/editor-v2/core/schema.js');
  const old='00000000-0000-4000-8000-000000000101',other='00000000-0000-4000-8000-000000000202';
  const fixturePage=createPage({id:'usage-page',name:'Usage map',slug:'usage'}),draft=createDocument(fixturePage);draft.siteId='site-a';draft.revision=1;fixturePage.revision=1;
  const add=(type,patch,parentId=fixturePage.rootId)=>{const node=createNode(type,{...patch,parentId});fixturePage.nodes[node.id]=node;fixturePage.nodes[parentId].children.push(node.id);return node};
  const parent=add('container',{name:'Képcsoport'});
  const gallery=add('gallery',{name:'Képek',metadata:{contentVersion:1},props:{items:[{assetId:other,alt:'First'},{assetId:old,alt:'Second'}]}},parent.id);
  const background=add('container',{name:'Mobil háttér',responsive:{mobile:{backgroundAssetId:old}}});
  // createDocument clones the supplied page; install the complete fixture.
  draft.pages[fixturePage.id]=fixturePage;
  let owner='account-a';const writes=[];const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l5sAAAAASUVORK5CYII=','base64');
  const fixture=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),json=(data,status=200)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(data))};
    if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:owner,displayName:'Test',role:'owner'}}});
    if(url.pathname==='/api/admin/editor/preferences')return json({ok:true,data:{ownerUserId:owner,paletteFavoriteTypes:[]}});
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.has('archived')?[]:[{id:fixturePage.id,slug:'usage',title:'Usage map',content:draft,revision:1,isPublished:false}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method!=='GET'){writes.push(req.method);return json({ok:false,error:{code:'UNEXPECTED_WRITE'}},500);}
      return json({ok:true,data:{ownerUserId:owner,page:{id:fixturePage.id,version:1,document:draft,parentPageId:null,isPublished:false},revisions:[{id:'r1',version:1}]}});
    }
    if(url.pathname==='/api/admin/media'||url.pathname.startsWith('/media/')){
      if(!['GET','HEAD'].includes(req.method)){writes.push(req.method);return json({ok:false,error:{code:'UNEXPECTED_WRITE'}},500);}
      if(url.pathname==='/api/admin/media'&&!url.searchParams.has('id'))return json({ok:true,data:{assets:[],nextCursor:null}});
      res.writeHead(200,{'content-type':'image/png','cache-control':'private, no-store'});return res.end(req.method==='HEAD'?undefined:png);
    }
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{items:[],tokens:{},siteName:'Usage map'}});
    const file=resolve(root,'.'+url.pathname);if(!file.startsWith(root+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
  });
  await new Promise(done=>fixture.listen(0,'127.0.0.1',done));
  let browser;t.after(async()=>{await browser?.close();fixture.closeAllConnections();await new Promise(done=>fixture.close(done));});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width,height:900},hasTouch:width<1024}),errors=[];page.setDefaultTimeout(8000);page.on('pageerror',error=>errors.push(error.message));
  await page.goto(`http://127.0.0.1:${fixture.address().port}/editor-v2/index.html?pageId=${fixturePage.id}`);
  await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Mentve');
  const layers=page.locator('.rail-btn[data-tab="layers"]');
  if(!await layers.isVisible())await page.locator('#editorMenu').click();
  await layers.click();
  await page.locator('#layerWorkControls > summary').click();
  const panel=page.locator('.page-media-reference-replacement');await panel.locator(':scope > summary').click();
  const source=panel.getByRole('combobox',{name:'Cserélendő médiaazonosító'});
  const search=panel.getByRole('searchbox',{name:'Médiaforrás keresése'});
  await search.fill('mobil képek');
  assert.equal(await source.isDisabled(),true,'words from unrelated references cannot combine');
  await search.fill('hatter  MOBIL 0202');
  assert.equal(await source.isDisabled(),true,'the ID must belong to the same source');
  await search.fill('hatter  MOBIL 0101');
  await search.press('Enter');
  assert.equal(await source.inputValue(),old);
  assert.equal(await source.evaluate(el=>document.activeElement===el),true);
  assert.equal(await panel.locator('.media-reference-location').count(),2,'a single matching layer still shows all affected locations');
  const row=panel.locator('.media-reference-location').filter({hasText:'props.items[2].assetId'});
  assert.match(await row.innerText(),/Képcsoport \[1\] › Képek \[1\]/);assert.match(await row.innerText(),/2\. elem · Médiafájl/);
  const revision=await page.locator('#revision').textContent();
  const jump=async location=>{
    const button=location.getByRole('button',{name:/Ugrás a mezőhöz/});
    if(width<1024)await button.tap();
    else await button.click();
  };
  await jump(row);
  await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Médiahasználati hely megnyitva.');
  assert.equal(await page.locator('#inspectorTabContent').getAttribute('aria-selected'),'true');
  assert.equal(await page.locator(`#layersTree .layer-row[data-node-id="${gallery.id}"]`).getAttribute('aria-selected'),'true');
  const repeater=page.locator('#inspectorBody .element-content-controls .content-repeater[data-content-key="items"]');
  assert.equal(await repeater.evaluate(el=>el.open),true);
  const exactField=repeater.locator(':scope > fieldset').nth(1).locator('[data-inspector-key="props.items[].assetId"] button[aria-controls]');
  assert.equal(await exactField.evaluate(el=>document.activeElement===el),true,'focus is on the second repeated item, not the first picker');
  if(width<1024){
    await page.locator('#editorMenu').click();
    if(!await search.isVisible())await layers.click();
  }
  // Mobile closes the Layers drawer when navigation opens the Inspector.
  await row.getByRole('button',{name:/Ugrás a mezőhöz/}).evaluate(el=>{window.__staleMediaJump=el;});
  const backgroundRow=panel.locator('.media-reference-location').filter({hasText:'responsive.mobile.backgroundAssetId'});
  assert.match(await backgroundRow.innerText(),/Háttérkép · Mobil felülírás/);
  await jump(backgroundRow);
  await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Médiahasználati hely megnyitva.');
  assert.equal(await page.locator('#inspectorTabDesign').getAttribute('aria-selected'),'true');
  assert.equal(await page.locator('.device-btn[data-device="mobile"]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator(`#layersTree .layer-row[data-node-id="${background.id}"]`).getAttribute('aria-selected'),'true');
  assert.equal(await page.locator('#inspectorBody [data-property-id="background.image"] .editor-media-picker button[aria-controls]').evaluate(el=>document.activeElement===el),true);
  assert.equal(await page.locator('#revision').textContent(),revision,'selection and breakpoint changes do not edit the page');
  if(!await page.locator('.more-actions').evaluate(el=>el.open))await page.locator('.more-actions > summary').click();
  if(!await page.locator('#nodeClipboardMenu').evaluate(el=>el.open))await page.locator('#nodeClipboardMenu > summary').click();
  await page.locator('#copyNodes').click();
  assert.equal(await page.locator('#pasteNodes').isDisabled(),false,'the active account can paste its own copied layer before the identity changes');
  owner='account-b';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await page.waitForFunction(()=>document.querySelector('.page-media-reference-replacement [aria-label="Cserélendő médiaazonosító"]')?.disabled);
  assert.equal(await page.locator('#pasteNodes').isDisabled(),true,'account change clears the previous account layer clipboard');
  // Inspect the closed drawer as well: hidden controls must not retain old account data.
  assert.equal(await panel.locator('[aria-label="Cserélendő médiaazonosító"]').inputValue(),'');
  assert.equal(await panel.locator('input[type=search]').inputValue(),'');
  assert.equal(await panel.locator('.media-reference-navigate').count(),0,'account change removes old locations');
  owner='account-a';await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await page.waitForFunction(()=>document.querySelector('#pasteNodes')?.disabled===true,'clipboard must not reappear when the original account is active again');
  await page.evaluate(()=>window.__staleMediaJump.click());
  assert.equal(await page.locator('#inspectorTabDesign').getAttribute('aria-selected'),'true','detached old-account action cannot navigate');
  assert.deepEqual(writes,[],'no page or media writes, Save or Publish during navigation');assert.deepEqual(errors,[]);
});
