import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';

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
    if(url.pathname==='/api/public/pages')return json({ok:true,data:{id:pageId,slug:'test',title:'Teszt',content:(url.searchParams.get('preview')==='1'?draft:published).pages[pageId]}});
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
  const names={support:'Támogatás',community:'Közösség',gamecard:'Játékkártya',gamelist:'Játéklista',sponsor:'Sponsor',business:'Business Contact',about:'About Me','sanci-button':'Youfreely gomb'};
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
      assert.equal(await canvas(type).locator('.creator-widget-grid').count(),1,'legacy/default sponsor layout remains grid');
      for(let index=2;index<=8;index++){
        const partner=await add('Szponzorok');await text('Szponzor neve','Teszt partner '+index,partner);
        await text('Hivatkozás','/p/partner-'+index,partner);
      }
      await controls.getByRole('combobox',{name:'Szponzorsáv elrendezése'}).selectOption('strip');
      assert.equal(await canvas(type).locator('[data-sponsor-layout="strip"]').count(),1);
      await controls.getByRole('combobox',{name:'Sáv kártyaszélessége'}).selectOption('wide');
      await controls.getByRole('combobox',{name:'Sáv mozgásának sebessége'}).selectOption('fast');
      await controls.getByRole('combobox',{name:'Sáv kezdeti mozgásiránya'}).selectOption('right');
      await controls.getByRole('combobox',{name:'Szponzorsáv elrendezése'}).selectOption('marquee');
      const editorTrack=canvas(type).locator('.creator-sponsor-viewport');
      assert.equal(await editorTrack.locator('a').count(),8,'editor uses one real list');
      assert.equal(await canvas(type).locator('[data-sponsor-toggle]').count(),0,'editor canvas never autoplays');
      await editor.waitForTimeout(300);assert.equal(await editorTrack.evaluate(el=>el.scrollLeft),0);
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
  assert.equal(draft.pages[pageId].nodes[ids.sponsor].props.sponsorLayout,'marquee');
  assert.equal(draft.pages[pageId].nodes[ids.sponsor].props.sponsorMotionSpeed,'fast');
  assert.equal(draft.pages[pageId].nodes[ids.sponsor].props.sponsorMotionDirection,'right');
  assert.equal(draft.pages[pageId].nodes[ids.sponsor].props.sponsorCardWidth,'wide');
  assert.equal(draft.pages[pageId].nodes[ids.gamelist].props.items[1].imageAssetId,id);
  assert.equal(draft.pages[pageId].nodes[ids.about].props.imageAssetId,id);
  await viewer.goto(base+'/p/test');await viewer.waitForFunction(()=>document.querySelector('#page-title').textContent!=='Betöltés...');
  assert.equal(await viewer.locator('.creator-widget').count(),0,'Save does not publish any widget');
  await editor.reload();await canvas('sponsor').waitFor();await select('sponsor');
  assert.equal(await controls.getByRole('combobox',{name:'Szponzorsáv elrendezése'}).inputValue(),'marquee');
  assert.equal(await controls.getByRole('combobox',{name:'Sáv kártyaszélessége'}).inputValue(),'wide');
  assert.equal(await controls.getByRole('combobox',{name:'Sáv mozgásának sebessége'}).inputValue(),'fast');
  assert.equal(await controls.getByRole('combobox',{name:'Sáv kezdeti mozgásiránya'}).inputValue(),'right');
  await select('gamecard');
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
  const sponsor=publicWidget('sponsor'),track=sponsor.locator('.creator-sponsor-viewport'),toggle=sponsor.locator('[data-sponsor-toggle]');
  assert.equal(await sponsor.locator('a').first().getAttribute('rel'),'noopener noreferrer sponsored');
  assert.equal(await sponsor.locator('a').count(),8,'a moving strip cannot clone focusable links');
  assert.equal(await sponsor.locator('img').count(),1);
  assert.equal(await sponsor.locator('img').getAttribute('src'),'/media/'+id);
  assert.equal(await sponsor.locator('img').getAttribute('alt'),'Partner logó');
  await sponsor.evaluate(el=>el.scrollIntoView({block:'center'}));await viewer.mouse.move(0,0);
  await toggle.waitFor({state:'visible'});
  const scrollLeft=()=>track.evaluate(el=>el.scrollLeft);
  const maxScroll=await track.evaluate(el=>el.scrollWidth-el.clientWidth);
  assert.ok(maxScroll>100,'the responsive single list really overflows horizontally');
  assert.equal(await track.locator('ul').evaluate(el=>getComputedStyle(el).display),'flex');
  assert.equal(await track.evaluate(el=>getComputedStyle(el).overflowX),'auto');
  const start=await scrollLeft();assert.ok(start>100,'right initial direction starts near the list end');
  await viewer.waitForFunction(({start})=>document.querySelector('.creator-sponsor-viewport').scrollLeft<start-8,{start});
  await track.hover();const hovered=await scrollLeft();await viewer.waitForTimeout(300);assert.equal(await scrollLeft(),hovered,'mouse hover stops automatic motion');
  await viewer.mouse.move(0,0);
  await viewer.waitForFunction(({hovered})=>document.querySelector('.creator-sponsor-viewport').scrollLeft<hovered-6,{hovered});
  // Operate the real keyboard-accessible pause button; stopping must freeze
  // the scrolling position, while focus on the list stops it persistently.
  await toggle.focus();await toggle.press('Enter');
  assert.match(await toggle.textContent(),/indítása/);
  let stopped=await scrollLeft();await viewer.waitForTimeout(350);assert.equal(await scrollLeft(),stopped);
  await toggle.press('Enter');await viewer.waitForFunction(({stopped})=>document.querySelector('.creator-sponsor-viewport').scrollLeft<stopped-6,{stopped});
  await track.focus();assert.match(await toggle.textContent(),/indítása/);
  stopped=await scrollLeft();await viewer.waitForTimeout(350);assert.equal(await scrollLeft(),stopped);
  await sponsor.locator('[data-sponsor-prev]').focus();await sponsor.locator('[data-sponsor-prev]').press('Enter');
  await viewer.waitForFunction(({stopped})=>document.querySelector('.creator-sponsor-viewport').scrollLeft<stopped-20,{stopped});
  // Refresh-free responsive replacement must activate the new DOM as well.
  const oldTrack=await track.elementHandle();
  await viewer.setViewportSize({width:390,height:900});await viewer.waitForFunction(old=>!old.isConnected,oldTrack);await oldTrack.dispose();
  await viewer.waitForFunction(()=>document.querySelector('.creator-sponsor-track')?.getBoundingClientRect().width>document.querySelector('.creator-sponsor-viewport')?.clientWidth);
  await toggle.waitFor({state:'visible'});assert.match(await toggle.textContent(),/indítása/);
  assert.equal(await sponsor.locator('a').count(),8);
  assert.ok(await sponsor.locator('[data-sponsor-prev]').evaluate(el=>el.getBoundingClientRect().height>=44),'mobile controls are touch friendly');
  await viewer.emulateMedia({reducedMotion:'reduce'});
  await sponsor.locator('.creator-sponsor-status').waitFor({state:'visible'});
  assert.equal(await toggle.isVisible(),false,'reduced motion preference suppresses the autoplay control');
  const nextButton=sponsor.locator('[data-sponsor-next]');
  const previousButton=sponsor.locator('[data-sponsor-prev]');
  const manualButton=await nextButton.isEnabled()?nextButton:previousButton;
  stopped=await scrollLeft();await viewer.waitForTimeout(350);assert.equal(await scrollLeft(),stopped);
  await manualButton.focus();await manualButton.press('Enter');
  await viewer.waitForFunction(({stopped})=>Math.abs(document.querySelector('.creator-sponsor-viewport').scrollLeft-stopped)>20,{stopped});
  await viewer.emulateMedia({reducedMotion:'no-preference'});
  // Reduced-motion at first load does not jump to the end or autoplay, even
  // though the authored initial direction points right.
  const reduced=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce'});
  reduced.setDefaultTimeout(12000);reduced.on('pageerror',error=>errors.push(error.message));
  await reduced.goto(base+'/p/test');
  const reducedSponsor=reduced.locator('.creator-widget-sponsor'),reducedTrack=reducedSponsor.locator('.creator-sponsor-viewport');
  await reducedSponsor.evaluate(el=>el.scrollIntoView({block:'center'}));
  await reducedSponsor.locator('.creator-sponsor-status').waitFor({state:'visible'});
  await reduced.waitForTimeout(350);assert.equal(await reducedTrack.evaluate(el=>el.scrollLeft),0);
  await reducedSponsor.locator('[data-sponsor-next]').focus();await reducedSponsor.locator('[data-sponsor-next]').press('Enter');
  await reduced.waitForFunction(()=>document.querySelector('.creator-sponsor-viewport').scrollLeft>20);
  assert.equal(await reducedSponsor.locator('.creator-widget-entry-link').count(),8);
  await reduced.close();
  // Switch the existing sponsor through the real Inspector to the seamless
  // loop, retaining the already published bounce behavior until Publish.
  await select('sponsor');
  await controls.getByRole('combobox',{name:'Szponzorsáv elrendezése'}).selectOption('loop');
  await controls.getByRole('combobox',{name:'Sáv kártyaköze'}).selectOption('wide');
  await controls.getByRole('combobox',{name:'Körbefutó sáv szélső áttűnése'}).selectOption('soft');
  const editorLoop=canvas('sponsor').locator('.creator-sponsor-loop-rail');
  assert.equal(await editorLoop.locator('a').count(),8);assert.equal(await editorLoop.locator('.creator-sponsor-repeat').count(),0);
  assert.equal(await editorLoop.evaluate(el=>getComputedStyle(el).animationName),'none');
  assert.equal(await editorLoop.evaluate(el=>getComputedStyle(el).columnGap),'24px');
  await editor.locator('#save').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Mentve'));
  assert.equal(posts.at(-1).publish,false);
  assert.equal(draft.pages[pageId].nodes[ids.sponsor].props.sponsorLayout,'loop');
  assert.equal(draft.pages[pageId].nodes[ids.sponsor].props.sponsorMotionGap,'wide');
  assert.equal(draft.pages[pageId].nodes[ids.sponsor].props.sponsorEdgeFade,'soft');
  await viewer.reload();await publicWidget('sponsor').waitFor();
  assert.equal(await sponsor.locator('[data-sponsor-layout="marquee"]').count(),1,'Save leaves the published bounce layout alone');
  await editor.reload();await canvas('sponsor').waitFor();await select('sponsor');
  assert.equal(await controls.getByRole('combobox',{name:'Szponzorsáv elrendezése'}).inputValue(),'loop');
  assert.equal(await controls.getByRole('combobox',{name:'Sáv kártyaköze'}).inputValue(),'wide');
  assert.equal(await controls.getByRole('combobox',{name:'Körbefutó sáv szélső áttűnése'}).inputValue(),'soft');
  await editor.locator('#publish').click();await editor.waitForFunction(()=>document.querySelector('#saveStatus').textContent.startsWith('Publikálva'));
  assert.equal(posts.at(-1).publish,true);
  await viewer.setViewportSize({width:1366,height:900});await viewer.reload();
  await sponsor.evaluate(el=>el.scrollIntoView({block:'center'}));await viewer.mouse.move(0,0);
  const rail=sponsor.locator('.creator-sponsor-loop-rail'),repeat=rail.locator('.creator-sponsor-repeat');
  await repeat.waitFor({state:'attached'});
  await viewer.waitForFunction(()=>document.querySelector('.creator-sponsor-loop-rail')?.getAnimations()[0]?.playState==='running');
  assert.equal(await rail.locator('a').count(),8,'decorative repeat never duplicates real links');
  assert.equal(await repeat.locator('li').count(),8);assert.equal(await repeat.getAttribute('aria-hidden'),'true');
  assert.equal(await repeat.evaluate(el=>el.inert),true);assert.equal(await repeat.locator('[tabindex],a,[id]').count(),0);
  assert.equal(await repeat.locator('img').getAttribute('alt'),'');
  assert.equal(await rail.locator('ul:not(.creator-sponsor-repeat) img').getAttribute('src'),'/media/'+id);
  assert.equal(await rail.evaluate(el=>getComputedStyle(el).animationDirection),'reverse');
  assert.equal(await track.evaluate(el=>getComputedStyle(el).overflowX),'hidden');
  assert.notEqual(await track.evaluate(el=>getComputedStyle(el).maskImage),'none');
  const movement=async()=>rail.evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).m41);
  const firstPosition=await movement();await viewer.waitForTimeout(300);
  assert.ok(await movement()>firstPosition+5,'rightward loop progresses rather than bouncing');
  await track.hover();const hoverPosition=await movement();await viewer.waitForTimeout(300);assert.ok(Math.abs(await movement()-hoverPosition)<1,'hover freezes animation');
  await viewer.mouse.move(0,0);
  // Seek across the actual CSS animation period. Equivalent first cards must
  // occupy virtually the same coordinate on either side of the loop seam.
  const seam=await rail.evaluate(el=>{
    const animation=el.getAnimations()[0],duration=animation.effect.getTiming().duration;
    const [original,duplicate]=el.children;
    animation.pause();animation.currentTime=duration-1;
    const before=original.firstElementChild.getBoundingClientRect().left;
    animation.currentTime=duration+1;
    const after=duplicate.firstElementChild.getBoundingClientRect().left;
    const period=parseFloat(el.style.getPropertyValue('--creator-sponsor-period'));
    const measured=duplicate.getBoundingClientRect().left-original.getBoundingClientRect().left;
    return {before,after,period,measured,duration};
  });
  assert.ok(Math.abs(seam.before-seam.after)<2,'the actual wrap has no visual jump');
  assert.ok(Math.abs(seam.period-seam.measured)<1,'animation travels exactly one group plus gap');
  assert.ok(Math.abs(seam.duration-seam.period/80*1000)<2,'speed is pixels per second');
  await toggle.focus();await toggle.press('Enter');
  assert.match(await toggle.textContent(),/indítása/);assert.equal(await repeat.count(),0);
  assert.equal(await track.evaluate(el=>getComputedStyle(el).overflowX),'auto');
  const nativeLeft=await track.evaluate(el=>el.scrollLeft);
  await viewer.waitForTimeout(300);assert.equal(await track.evaluate(el=>el.scrollLeft),nativeLeft);
  await toggle.press('Enter');await repeat.waitFor({state:'attached'});
  // A real canonical anchor remains keyboard operable; focusing it makes the
  // single native list stationary and scrolls that link into view.
  const lastLink=rail.locator('a').last();await lastLink.focus();assert.match(await toggle.textContent(),/indítása/);
  assert.equal(await repeat.count(),0);assert.equal(await lastLink.evaluate(el=>document.activeElement===el),true);
  assert.equal(await lastLink.getAttribute('href'),'/p/partner-8');
  const oldLoop=await track.elementHandle();await viewer.setViewportSize({width:390,height:900});
  await viewer.waitForFunction(old=>!old.isConnected,oldLoop);await oldLoop.dispose();
  await toggle.waitFor({state:'visible'});assert.match(await toggle.textContent(),/indítása/);assert.equal(await repeat.count(),0);
  await toggle.press('Enter');await repeat.waitFor({state:'attached'});
  await viewer.emulateMedia({reducedMotion:'reduce'});await sponsor.locator('.creator-sponsor-status').waitFor({state:'visible'});
  assert.equal(await repeat.count(),0);assert.equal(await toggle.isVisible(),false);assert.equal(await rail.evaluate(el=>getComputedStyle(el).animationName),'none');
  const leftBefore=await track.evaluate(el=>el.scrollLeft);
  const stepButton=await sponsor.locator('[data-sponsor-prev]').isEnabled()?sponsor.locator('[data-sponsor-prev]'):sponsor.locator('[data-sponsor-next]');
  await stepButton.focus();await stepButton.press('Enter');
  await viewer.waitForFunction(left=>Math.abs(document.querySelector('.creator-sponsor-viewport').scrollLeft-left)>10,leftBefore);
  await viewer.emulateMedia({reducedMotion:'no-preference'});
  // The actual public renderer receives a single real sponsor. It must remain
  // static, non-cloned and usable even when configured to loop.
  const manySponsorProps=structuredClone(published.pages[pageId].nodes[ids.sponsor].props);
  published.pages[pageId].nodes[ids.sponsor].props.items=manySponsorProps.items.slice(0,1);
  await viewer.reload();await rail.waitFor();await viewer.waitForTimeout(200);
  assert.equal(await repeat.count(),0);assert.equal(await rail.locator('a').count(),1);
  assert.equal(await rail.evaluate(el=>getComputedStyle(el).animationName),'none');assert.equal(await toggle.isVisible(),false);
  published.pages[pageId].nodes[ids.sponsor].props={...manySponsorProps,sponsorMotionDirection:'left',sponsorEdgeFade:'none'};
  await viewer.reload();await sponsor.evaluate(el=>el.scrollIntoView({block:'center'}));await viewer.mouse.move(0,0);
  await repeat.waitFor({state:'attached'});await viewer.waitForFunction(()=>document.querySelector('.creator-sponsor-loop-rail')?.getAnimations()[0]?.playState==='running');
  assert.equal(await rail.evaluate(el=>getComputedStyle(el).animationDirection),'normal');
  const leftStart=await movement();await viewer.waitForTimeout(300);assert.ok(await movement()<leftStart-5,'leftward loop moves in the opposite direction');
  const reducedLoop=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce'});
  await reducedLoop.goto(base+'/p/test');await reducedLoop.locator('.creator-widget-sponsor').evaluate(el=>el.scrollIntoView({block:'center'}));
  await reducedLoop.locator('.creator-sponsor-status').waitFor({state:'visible'});
  assert.equal(await reducedLoop.locator('.creator-sponsor-repeat').count(),0);
  assert.equal(await reducedLoop.locator('.creator-sponsor-loop-rail').evaluate(el=>getComputedStyle(el).animationName),'none');
  await reducedLoop.close();
  published.pages[pageId].nodes[ids.sponsor].props=manySponsorProps;
  await viewer.reload();await publicWidget('sponsor').waitFor();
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
  // Real full renderer and all page styles, not isolated CSS/markup. Keep
  // the change in the local fixture only and exercise both preview widths.
  const invitation={...manySponsorProps,title:'Szponzoráció',sponsorPurpose:'invitation',sponsorLayout:'loop',ctaLabel:'Kapcsolat',href:'/p/contact',sponsorMotionSpeed:'fast'};
  draft.pages[pageId].nodes[ids.sponsor].props=invitation;
  const beforePreviewPosts=posts.length;
  for(const [width,device,touch] of [[1366,'desktop',false],[390,'mobile',true]]){
    const context=await browser.newContext({viewport:{width,height:900},hasTouch:touch,isMobile:touch,reducedMotion:'no-preference'});
    const tab=await context.newPage();tab.setDefaultTimeout(12000);
    await tab.goto(base+'/p/test?preview=1&embed=1&device='+device+'&width='+width+'&height=900');
    const strip=tab.locator('.creator-sponsor-invitation'),toggle=strip.locator('button[data-invitation-toggle]'),rail=strip.locator('.creator-invitation-rail');
    await toggle.waitFor({state:'visible'});await strip.scrollIntoViewIfNeeded();await tab.mouse.move(0,0);
    await tab.waitForFunction(()=>document.querySelector('[data-invitation-toggle]')?.disabled===false);
    assert.ok((await toggle.boundingBox()).height>=44);
    assert.equal(await rail.evaluate(el=>getComputedStyle(el).animationPlayState),'running');
    assert.equal(await strip.getByRole('link',{name:'Kapcsolat'}).getAttribute('href'),'/p/contact');
    if(touch)await toggle.tap();else{await toggle.focus();await toggle.press('Space');}
    assert.equal(await toggle.getAttribute('aria-pressed'),'true');
    assert.match(await toggle.textContent(),/Sáv folytatása/);
    assert.equal(await rail.evaluate(el=>getComputedStyle(el).animationPlayState),'paused');
    const manual=strip.getByRole('group',{name:'Szponzorsáv kézi görgetése'}),viewport=strip.locator('.creator-invitation-window');
    assert.equal(await manual.isVisible(),true);
    assert.equal(await viewport.evaluate(el=>getComputedStyle(el).overflowX),'auto');
    assert.ok(await viewport.evaluate(el=>el.scrollWidth>el.clientWidth));
    const scrollRight=manual.getByRole('button',{name:'Sáv jobbra'}),scrollLeft=manual.getByRole('button',{name:'Sáv balra'});
    await scrollRight.focus();assert.equal(await scrollRight.evaluate(el=>el===document.activeElement),true);
    await scrollRight.press('Space');
    assert.ok(await viewport.evaluate(el=>el.scrollLeft>0),'paused strip scrolls with the keyboard');
    await scrollLeft.focus();await scrollLeft.press('Enter');
    assert.equal(await viewport.evaluate(el=>el.scrollLeft),0);
    if(touch)await toggle.tap();else await toggle.press('Enter');
    assert.equal(await toggle.getAttribute('aria-pressed'),'false');
    assert.equal(await manual.isHidden(),true);
    await tab.mouse.move(0,0);
    assert.equal(await rail.evaluate(el=>getComputedStyle(el).animationPlayState),'running');
    await tab.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await rail.evaluate(el=>getComputedStyle(el).animationName),'none');
    assert.equal(await toggle.isVisible(),false);
    await context.close();
  }
  assert.equal(posts.length,beforePreviewPosts,'preview checks never persist or publish');
  assert.equal(published.pages[pageId].nodes[ids.sponsor].props.sponsorPurpose,manySponsorProps.sponsorPurpose);
  await publicButton.click();await viewer.waitForURL(base+'/p/play');
  assert.deepEqual(errors,[]);
});

