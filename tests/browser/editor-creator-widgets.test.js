import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument} from '../../public/editor-v2/core/schema.js?v=20261202-editor-widgets-v1';

// A real Editor/visitor page against an in-memory revision endpoint. Publication
// ownership, actual media bytes and malformed snapshots are covered separately
// by the SQLite-backed media API regression.
test('all eight creator widgets are insertable and editable, with media picker, draft isolation and public responsive links',async t=>{
  const initial=createDocument(),pageId=initial.activePageId,rootId=initial.pages[pageId].rootId;
  let draft=structuredClone(initial),published=structuredClone(initial),version=1;
  const posts=[],mediaMimes=[],root=resolve(import.meta.dirname,'../../public');
  const id='6b1c2e65-e46e-4764-b234-123456789abc';
  const assets=[{id,name:'Alkotói kép.png',mimeType:'image/png',sizeBytes:68,altText:'',previewUrl:'/api/admin/media?id='+id},{id:'00000000-0000-4000-8000-000000000002',name:'Videó.webm',mimeType:'video/webm',sizeBytes:68}];
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=','base64');
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),json=value=>{res.setHeader('content-type','application/json');return res.end(JSON.stringify(value))};
    if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'editor',email:'editor@example.test',displayName:'Editor',role:'admin'}}});
    if(url.pathname==='/api/admin/editor/preferences')return json({ok:true,data:{version:1,paletteFavoriteTypes:[]}});
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Teszt',content:draft,revision:version,isPublished:true}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:'published'},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/admin/media'&&url.searchParams.get('id')===id||url.pathname==='/media/'+id){res.setHeader('content-type','image/png');return res.end(png)}
    if(url.pathname==='/api/admin/media'){mediaMimes.push(url.searchParams.get('mime'));return json({ok:true,data:{assets,nextCursor:null}})}
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Teszt',content:published.pages[pageId]}});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Teszt'}});
    const path=url.pathname.startsWith('/p/')?'/visual-page.html':url.pathname,file=resolve(root,'.'+path);
    if(!file.startsWith(root+'/'))return res.writeHead(403).end();
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{return res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});
  const base=`http://127.0.0.1:${server.address().port}`,editor=await browser.newPage({viewport:{width:1366,height:900}}),viewer=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];
  for(const tab of [editor,viewer]){tab.setDefaultTimeout(12000);tab.on('pageerror',error=>errors.push(error.message));}
  await editor.goto(base+'/editor-v2/index.html');
  await editor.locator(`.node[data-node-id="${rootId}"] > .node-head`).waitFor();
  await editor.locator('.rail-btn[data-tab="elements"]').click();
  const canvas=type=>editor.locator(`.node[data-content-type="${type}"]`);
  const controls=editor.locator('.element-content-controls');
  const names={support:'Támogatás',community:'Közösség',gamecard:'Játékkártya',gamelist:'Játéklista',sponsor:'Sponsor',business:'Business Contact',about:'About Me','sanci-button':'Sanci Button'};
  const ids={};
  const select=async type=>{
    await canvas(type).evaluate(el=>el.click());
    if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
    await editor.locator('.inspector-tabs button').nth(1).click();
    await controls.waitFor();
    assert.equal(await controls.getAttribute('data-node-id'),ids[type]);
  };
  const text=async(label,value,scope=controls)=>{const input=scope.getByRole('textbox',{name:label,exact:true});await input.fill(value);await input.press('Tab');};
  const warning=controls.locator('.editor-publication-warning');
  const add=async label=>{await controls.getByRole('button',{name:label+' hozzáadása',exact:true}).click();return controls.locator('.content-repeater > fieldset').last();};
  const chooseImage=async (scope=controls)=>{
    await scope.getByRole('button',{name:'Médiatár megnyitása',exact:true}).click();
    const tiles=scope.locator('.editor-media-choice');await tiles.first().waitFor();
    assert.equal(await tiles.count(),1,'only the image MIME family is selectable');
    assert.equal(mediaMimes.at(-1),'image');
    await scope.getByRole('button',{name:'Alkotói kép.png kiválasztása'}).click();
  };
  for(const [type,name] of Object.entries(names)){
    // Real palette insertion, not a pre-populated model fixture.
    await editor.locator('#elementSearch').fill(type);
    const button=editor.locator('#elementList .element').filter({has:editor.getByText(name,{exact:true})});
    assert.equal(await button.isEnabled(),true,type+' is available');
    await button.click();await canvas(type).waitFor();ids[type]=await canvas(type).getAttribute('data-node-id');
    await select(type);
    assert.equal(await warning.isVisible(),true,type+' has actionable missing-content guidance');
    if(type==='support'){
      await editor.locator('#publish').click();
      await editor.locator('#inspectorBody [data-validation-kind="publication"]').waitFor();
      assert.equal(posts.length,0,'incomplete authored content blocks Publish before network persistence');
    }
    if(type==='support'||type==='community'){
      const row=await add(type==='support'?'Támogatási lehetőségek':'Közösségi hivatkozások');
      await text(type==='support'?'Lehetőség neve':'Közösség neve',type==='support'?'Támogass minket':'Csatlakozz',row);
      await text('Hivatkozás',type==='support'?'/p/support':'#join',row);
    }else if(type==='gamecard'){
      await text('Játék neve','Egyedi <img src=x onerror=alert(1)>');
      await text('Leírás','Kézzel szerkesztett játék.');await text('Műfaj','Stratégia');await text('Platform','PC');
      await chooseImage();assert.equal(await warning.isVisible(),true,'image requires authored alt');
      await text('Kép szöveges leírása','A játék borítója');
      await text('Hivatkozás felirata','Játssz');await text('Hivatkozás','/p/play');
      await controls.getByRole('combobox',{name:'Megnyitás',exact:true}).selectOption('_blank');
      assert.equal(await canvas(type).locator('.creator-widget-picture img').getAttribute('src'),'/api/admin/media?id='+id);
      assert.equal(await canvas(type).locator('.creator-widget-title img').count(),0,'malicious title is text');
    }else if(type==='gamelist'){
      await controls.getByRole('combobox',{name:'Oszlopok asztalon'}).selectOption('4');
      let row=await add('Játékok');await text('Játék neve','Első játék',row);await text('Platform','PC',row);
      await chooseImage(row);assert.equal(await warning.isVisible(),true);await text('Kép szöveges leírása','Játéklistakép',row);
      row=await add('Játékok');await text('Játék neve','Második játék',row);await text('Hivatkozás','/p/second',row);
      await row.getByRole('button',{name:'2. elem: Fel',exact:true}).click();
      assert.deepEqual(await canvas(type).locator('.creator-widget-entry-title').allTextContents(),['Második játék','Első játék']);
    }else if(type==='sponsor'){
      const row=await add('Szponzorok');await text('Szponzor neve','Teszt partner',row);await text('Hivatkozás','https://partner.example.test/',row);
      await chooseImage(row);await text('Kép szöveges leírása','Partner logó',row);
      await row.getByRole('combobox',{name:'Megnyitás',exact:true}).selectOption('_blank');
    }else if(type==='business'){
      await text('Leírás','Üzleti együttműködés.');await text('Hivatkozás','mailto:creator@example.test');
    }else if(type==='about'){
      await text('Leírás','A valódi bemutatkozás.');await chooseImage();await text('Kép szöveges leírása','Portré');
    }else{
      await text('Gomb felirata','Tovább a játékhoz');await text('Hivatkozás','/p/play');
      await controls.getByRole('combobox',{name:'Gomb megjelenése'}).selectOption('outline');
      await text('Hivatkozás','javascript:alert(1)');
      assert.equal(await controls.getByRole('textbox',{name:'Hivatkozás',exact:true}).getAttribute('aria-invalid'),'true');
      assert.equal(await canvas(type).locator('a').getAttribute('href'),'/p/play','invalid input cannot replace the last valid href');
      await controls.getByRole('textbox',{name:'Hivatkozás',exact:true}).press('Escape');
      assert.equal(await controls.getByRole('textbox',{name:'Hivatkozás',exact:true}).inputValue(),'/p/play');
      await canvas(type).locator('a').evaluate(link=>link.click());
      assert.ok(editor.url().includes('/editor-v2/index.html'),'canvas action click must not navigate away from editing');
    }
    assert.equal(await warning.isVisible(),false,type+' has enough valid content');
    assert.equal(await canvas(type).locator('.creator-widget-empty').count(),0);
  }
  assert.equal(posts.length,0,'typing/insertion is a draft edit, no implicit network Save/Publish');
  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
  assert.equal(posts.length,1);assert.equal(posts[0].publish,false);
  assert.equal(draft.pages[pageId].nodes[ids.sponsor].props.items[0].imageAssetId,id);
  assert.equal(draft.pages[pageId].nodes[ids.gamelist].props.items[1].imageAssetId,id);
  assert.equal(draft.pages[pageId].nodes[ids.about].props.imageAssetId,id);
  await viewer.goto(base+'/p/test');await viewer.waitForFunction(()=>document.querySelector('#page-title').textContent!=='Betöltés...');
  assert.equal(await viewer.locator('.creator-widget').count(),0,'Save does not publish any widget');
  await editor.reload();await canvas('gamecard').waitFor();await select('gamecard');
  assert.equal(await controls.getByRole('textbox',{name:'Kép szöveges leírása'}).inputValue(),'A játék borítója');
  assert.equal(await canvas('gamecard').locator('.creator-widget-picture img').getAttribute('src'),'/api/admin/media?id='+id);
  const readTracks=loc=>loc.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
  const gameGrid=canvas('gamelist').locator('.creator-widget-grid');
  await editor.locator('.canvas-device-btn[data-device="desktop"]').click();assert.equal(await readTracks(gameGrid),4);
  await editor.locator('.canvas-device-btn[data-device="tablet"]').click();assert.equal(await readTracks(gameGrid),2);
  await editor.locator('.canvas-device-btn[data-device="mobile"]').click();assert.equal(await readTracks(gameGrid),1);
  await editor.locator('.canvas-device-btn[data-device="desktop"]').click();
  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
  assert.equal(posts.length,2);assert.equal(posts[1].publish,true);
  await viewer.reload();const publicWidget=type=>viewer.locator(`.creator-widget-${type}`);
  await publicWidget('gamecard').waitFor();
  assert.equal(await viewer.locator('.creator-widget').count(),7);assert.equal(await publicWidget('button').count(),1);
  assert.equal(await publicWidget('gamecard').locator('img').getAttribute('src'),'/media/'+id);
  assert.equal(await publicWidget('gamecard').locator('img').getAttribute('alt'),'A játék borítója');
  assert.equal(await publicWidget('gamecard').locator('.creator-widget-title').textContent(),'Egyedi <img src=x onerror=alert(1)>');
  assert.equal(await publicWidget('gamecard').locator('a').getAttribute('href'),'/p/play');
  assert.equal(await publicWidget('gamecard').locator('a').getAttribute('rel'),'noopener noreferrer');
  assert.equal(await publicWidget('sponsor').locator('.creator-widget-disclosure').textContent(),'Szponzorált tartalom');
  assert.equal(await publicWidget('sponsor').locator('a').getAttribute('rel'),'noopener noreferrer sponsored');
  assert.equal(await publicWidget('support').locator('a').getAttribute('href'),'/p/support');
  assert.equal(await publicWidget('community').locator('a').getAttribute('href'),'#join');
  assert.equal(await publicWidget('business').locator('a').getAttribute('href'),'mailto:creator@example.test');
  assert.equal(await publicWidget('about').locator('p').textContent(),'A valódi bemutatkozás.');
  const publicButton=publicWidget('button').locator('a');assert.ok((await publicButton.getAttribute('class')).includes('creator-widget-action-outline'));
  for(const [width,columns] of [[1366,4],[820,2],[390,1]]){
    await viewer.setViewportSize({width,height:900});await viewer.reload();
    await publicWidget('gamelist').waitFor();assert.equal(await readTracks(publicWidget('gamelist').locator('.creator-widget-grid')),columns);
    assert.ok((await publicButton.boundingBox()).height>=44,'touch-friendly action');
  }
  await publicButton.click();await viewer.waitForURL(base+'/p/play');
  assert.deepEqual(errors,[]);
});
