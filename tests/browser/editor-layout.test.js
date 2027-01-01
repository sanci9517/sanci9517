import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve, extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument,createPage} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';

const root=resolve(import.meta.dirname,'../..','public');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const widths=process.env.EDITOR_LAYOUT_WIDTHS?.split(',').map(Number).filter(Number.isFinite)||[1920,1600,1440,1366,1280,1100,1024,900,768,430,390,360,320,280,240,200];
const scales=[1,1.25,1.5];
const actionable='.topbar button,.topbar summary,.topbar select,.canvas-toolbar button,.mobile-bottom-bar button,.dock:not(.closed) button,.dock:not(.closed) input,.dock:not(.closed) select,.dock:not(.closed) textarea';

function server(){return createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  // Geometry-only empty shell: a *confirmed* anonymous session may use
  // anonymous device settings. An indeterminate {} session must stay blocked.
  if(pathname==='/api/auth/session'||pathname==='/api/admin/pages'){
    res.setHeader('content-type','application/json');
    res.end(JSON.stringify({ok:true,data:pathname==='/api/auth/session'?{authenticated:false,user:null}:[]}));return
  }
  if(pathname.startsWith('/api/')){res.setHeader('content-type','application/json');res.end('{}');return}
  const file=resolve(root,'.'+(pathname==='/'?'/editor-v2/index.html':pathname));
  if(!file.startsWith(root+'/')){res.writeHead(403).end();return}
  try{const body=await readFile(file);res.setHeader('content-type',mime[extname(file)]||'application/octet-stream');res.end(body)}
  catch{res.writeHead(404).end()}
})}

async function audit(page,label){
  const issues=await page.evaluate(selector=>{
    const errors=[];
    const visible=el=>{if(el.matches('.dock-resizer'))return false;/* Resize handles intentionally overlay dock edges. */const s=getComputedStyle(el);const r=el.getBoundingClientRect();if(s.visibility==='hidden'||s.display==='none'||r.width<=0||r.height<=0||!el.getClientRects().length)return false;const menu=el.closest('.more-actions-menu,.canvas-alignment-popover');const scroller=el.closest('.dock-content,.tool-rail,.more-actions-menu,.canvas-alignment-popover');if(scroller){const c=scroller.getBoundingClientRect();if(r.bottom<=c.top||r.top>=c.bottom||r.right<=c.left||r.left>=c.right)return false;if(menu&&(r.top<c.top||r.bottom>c.bottom||r.left<c.left||r.right>c.right))return false}return true};
    const sheetOpen=innerWidth<=1024 && document.querySelector('.workspace')?.matches('.left-open,.right-open');
    const menuOpen=innerWidth<=1024 && document.querySelector('.more-actions')?.open;
    const moreMenu=document.querySelector('.more-actions[open] .more-actions-menu');
    const coveredByMoreMenu=el=>{if(!moreMenu||el.closest('.more-actions-menu'))return false;const r=el.getBoundingClientRect(),c=moreMenu.getBoundingClientRect();return Math.min(r.right,c.right)-Math.max(r.left,c.left)>2&&Math.min(r.bottom,c.bottom)-Math.max(r.top,c.top)>2};
    const alignmentOpen=document.querySelector('.canvas-alignment-menu')?.open;
    // An open mobile drawer intentionally covers the canvas and its toolbar.
    // An open More popup also takes pointer priority over controls under its
    // painted bounds. Keep auditing its own actions, and skip only covered
    // background controls until the popup closes.
    const nodes=[...document.querySelectorAll(selector)].filter(el=>visible(el)&&!((sheetOpen||menuOpen||alignmentOpen)&&el.closest('.canvas-toolbar'))&&!coveredByMoreMenu(el));
    for(const id of ['save','publish'])if(!visible(document.getElementById(id)))errors.push(`${id} not visible`);
    const boxes=nodes.map(el=>{const box=el.getBoundingClientRect(),clip=el.closest('.dock-content,.tool-rail,.more-actions-menu,.canvas-alignment-popover')?.getBoundingClientRect();const r=clip?{left:Math.max(box.left,clip.left),right:Math.min(box.right,clip.right),top:Math.max(box.top,clip.top),bottom:Math.min(box.bottom,clip.bottom),width:Math.max(0,Math.min(box.right,clip.right)-Math.max(box.left,clip.left)),height:Math.max(0,Math.min(box.bottom,clip.bottom)-Math.max(box.top,clip.top))}:box;if(clip){r.x=r.left;r.y=r.top}return {id:el.id||el.textContent.trim().slice(0,25),el,r}});
    const width=document.documentElement.clientWidth;
    if(document.documentElement.scrollWidth>width+1)errors.push(`document horizontal overflow ${document.documentElement.scrollWidth}>${width}`);
    for(const {id,el,r} of boxes){
      if(r.left<-1||r.right>width+1||r.top<-1||r.bottom>innerHeight+1)errors.push(`${id} outside viewport`);
      if(innerWidth<=1024 && el.closest('.topbar,.mobile-bottom-bar') && (r.width<43||r.height<43))errors.push(`${id||el.tagName} touch target <44px (${r.width.toFixed(1)}×${r.height.toFixed(1)} at ${r.x.toFixed(1)},${r.y.toFixed(1)})`);
      const parent=el.closest('.topbar,.canvas-toolbar,.mobile-bottom-bar');
      const p=parent?.getBoundingClientRect();
      if(p&&!el.closest('.more-actions-menu,.canvas-alignment-popover')&&(r.left<p.left-1||r.right>p.right+1||r.top<p.top-1||r.bottom>p.bottom+1))errors.push(`${id} clipped by ${parent.className}`);
      const scroller=el.closest('.dock-content,.canvas-alignment-popover');
      const s=scroller?.getBoundingClientRect();
      if(s&&(r.left<s.left-1||r.right>s.right+1||r.top<s.top-1||r.bottom>s.bottom+1))errors.push(`${id} clipped by ${scroller.className} scroll viewport`);
      const center=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      if(!el.contains(center)&&!center?.contains(el)){const blocker=center?.getBoundingClientRect();errors.push(`${id} blocked at center by ${center?.id||center?.className||center?.tagName} (target ${JSON.stringify({x:r.x,y:r.y,width:r.width,height:r.height})}; blocker ${blocker&&JSON.stringify({x:blocker.x,y:blocker.y,width:blocker.width,height:blocker.height})})`)}
    }
    for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
      const a=boxes[i],b=boxes[j];
      // The fixed mobile action bar intentionally overlays the scrollable canvas,
      // but interactive shell controls must never overlap one another.
      if(Math.min(a.r.right,b.r.right)-Math.max(a.r.left,b.r.left)>2 && Math.min(a.r.bottom,b.r.bottom)-Math.max(a.r.top,b.r.top)>2)
        errors.push(`${a.id} overlaps ${b.id}`);
    }
    return errors;
  },actionable);
  const diagnostics=issues.length?await page.evaluate(()=>{
    const target=document.querySelector('#navigationPublish');
    const nodes=[target,document.querySelector('#leftDock'),document.querySelector('#leftPanelNavigation'),document.querySelector('.mobile-bottom-bar')].filter(Boolean);
    return nodes.map(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {id:el.id||el.className,rect:{top:r.top,bottom:r.bottom,height:r.height},overflowY:s.overflowY,position:s.position,bottom:s.bottom,display:s.display}});
  }):[];
  assert.deepEqual(issues,[],label+': '+issues.join('; ')+(diagnostics.length?` | geometry ${JSON.stringify(diagnostics)}`:''));
}

async function auditAlignmentMenu(page,label){
  // Wait for the real account decision; never force-enable the controls.
  await page.waitForFunction(()=>document.documentElement.dataset.editorBoot==='ready');
  for(const id of ['canvasGridToggle','canvasSnapToggle','canvasGuidesToggle','canvasAspectLockToggle','resetCanvasAlignment']){
    const control=page.locator('#'+id);await control.scrollIntoViewIfNeeded();
    assert.equal(await control.isEnabled(),true,`${id} becomes available after verified anonymous account state at ${label}`);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const geometry=await control.evaluate(el=>{const r=el.getBoundingClientRect(),menu=el.closest('.canvas-alignment-popover').getBoundingClientRect(),bar=document.querySelector('.mobile-bottom-bar'),barRect=bar&&getComputedStyle(bar).display!=='none'?bar.getBoundingClientRect():null,hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {viewport:{width:innerWidth,height:innerHeight},control:{left:r.left,right:r.right,top:r.top,bottom:r.bottom},menu:{left:menu.left,right:menu.right,top:menu.top,bottom:menu.bottom},bar:barRect&&{top:barRect.top},reachable:!!hit&&(hit===el||el.contains(hit))}});
    assert.ok(geometry.control.left>=geometry.menu.left-1&&geometry.control.right<=geometry.menu.right+1&&geometry.control.top>=geometry.menu.top-1&&geometry.control.bottom<=geometry.menu.bottom+1,`${id} remains inside the scrollable alignment menu at ${label}: ${JSON.stringify(geometry)}`);
    assert.ok(geometry.control.left>=-1&&geometry.control.right<=geometry.viewport.width+1&&geometry.control.top>=-1&&geometry.control.bottom<=geometry.viewport.height+1,`${id} stays inside the viewport at ${label}: ${JSON.stringify(geometry)}`);
    assert.equal(geometry.reachable,true,`${id} remains pointer reachable at ${label}: ${JSON.stringify(geometry)}`);
    if(geometry.bar)assert.ok(geometry.menu.bottom<=geometry.bar.top-1,`alignment menu stays above the fixed mobile bar at ${label}: ${JSON.stringify(geometry)}`);
    if(id!=='resetCanvasAlignment'){
      const before=await control.getAttribute('aria-pressed');
      await control.click();
      assert.notEqual(await control.getAttribute('aria-pressed'),before,`${id} changes its setting through a real pointer interaction at ${label}`);
    }else{
      await control.click();
      assert.equal(await page.locator('#canvasGridToggle').getAttribute('aria-pressed'),'false','reset restores the disabled grid default');
      assert.equal(await page.locator('#canvasSnapToggle').getAttribute('aria-pressed'),'true','reset restores the enabled snap default');
      assert.equal(await page.locator('#canvasGuidesToggle').getAttribute('aria-pressed'),'true','reset restores the enabled guide default');
      assert.equal(await page.locator('#canvasAspectLockToggle').getAttribute('aria-pressed'),'false','reset releases the session-only ratio lock');
    }
  }
}

test('D-035 mobile toolbar and drawer CSS keeps bottom spacing coupled to the safe-area inset',async()=>{
  // Chromium cannot synthesize a non-zero iOS safe-area inset. Keep the
  // production CSS contract here and leave physical-device confirmation to
  // the consolidated full-Editor acceptance pass.
  const css=await readFile(resolve(root,'editor-v2/editor-refresh.css'),'utf8');
  assert.match(css,/\.canvas-alignment-menu:not\(\[open\]\)\s+\.canvas-alignment-popover\s*\{[^}]*display:\s*none/s,
    'closed alignment settings do not reserve or expose their interactive controls');
  assert.match(css,/\.mobile-bottom-bar\s*\{[^}]*bottom:\s*calc\(8px\s*\+\s*env\(safe-area-inset-bottom,\s*0px\)\)/s,
    'the fixed action bar reserves the OS bottom safe area');
  assert.match(css,/\.left-dock:not\(\.closed\),\s*\.right-dock:not\(\.closed\)\s*\{[^}]*bottom:\s*calc\(124px\s*\+\s*env\(safe-area-inset-bottom,\s*0px\)\)/s,
    'the mobile drawer and inspector stop above the action bar and safe area');
  assert.match(css,/\.mobile-backdrop\s*\{[^}]*inset:\s*0\s+0\s+calc\(124px\s*\+\s*env\(safe-area-inset-bottom,\s*0px\)\)/s,
    'the modal scrim stops at the same safe-area boundary as the drawer');
  assert.match(css,/@media\s*\(max-width:\s*360px\)[\s\S]*?\.left-dock:not\(\.closed\),\s*\.right-dock:not\(\.closed\)\s*\{[^}]*bottom:\s*calc\(158px\s*\+\s*env\(safe-area-inset-bottom,\s*0px\)\)/s,
    'the extra-narrow drawer reflow retains the safe-area offset');
});

test('D-035 mobile touch viewports keep toolbar, Inspector, and scrim controls reachable',async t=>{
  const http=server();await new Promise(r=>http.listen(0,'127.0.0.1',r));
  let browser;
  t.after(async()=>{try{await browser?.close()}finally{http.closeAllConnections();await new Promise(r=>http.close(r))}});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  const base=`http://127.0.0.1:${http.address().port}/editor-v2/index.html`;
  for(const viewport of [{width:390,height:844},{width:320,height:568}]){
    const context=await browser.newContext({viewport,isMobile:true,hasTouch:true});
    const page=await context.newPage();
    try{
      await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForSelector('#editorMenu');await page.waitForFunction(()=>document.documentElement.dataset.editorBoot==='ready');
      assert.equal(await page.evaluate(()=>matchMedia('(pointer: coarse)').matches),true,
        `${viewport.width}×${viewport.height} runs as a touch device`);
      await audit(page,`${viewport.width}×${viewport.height} touch / closed`);
      await page.locator('#canvasAlignmentMenu').tap();
      await page.waitForFunction(()=>document.querySelector('.canvas-alignment-menu')?.open&&document.querySelector('.canvas-alignment-popover')?.style.position==='fixed');
      await auditAlignmentMenu(page,`${viewport.width}×${viewport.height} touch`);
      await page.locator('#canvasAlignmentMenu').tap();
      await page.locator('#openInspector').tap();
      const geometry=await page.evaluate(()=>{
        const rect=selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {top:r.top,bottom:r.bottom}};
        return {dock:rect('#rightDock'),bar:rect('.mobile-bottom-bar'),scrim:rect('.mobile-backdrop')};
      });
      assert.ok(geometry.dock.bottom<=geometry.bar.top,
        `${viewport.width}×${viewport.height} Inspector ends above the fixed toolbar: ${JSON.stringify(geometry)}`);
      assert.ok(geometry.scrim.bottom<=geometry.bar.top,
        `${viewport.width}×${viewport.height} modal scrim ends above the fixed toolbar: ${JSON.stringify(geometry)}`);
      await audit(page,`${viewport.width}×${viewport.height} touch / Inspector sheet`);
      await page.locator('.more-actions > summary').tap();
      await page.waitForFunction(()=>document.querySelector('#rightDock')?.classList.contains('closed'));
      const menuGeometry=await page.evaluate(()=>{
        const menu=document.querySelector('.more-actions-menu').getBoundingClientRect();
        const bar=document.querySelector('.mobile-bottom-bar').getBoundingClientRect();
        return {menuBottom:menu.bottom,barTop:bar.top,gap:bar.top-menu.bottom};
      });
      assert.ok(menuGeometry.gap>=7,
        `${viewport.width}×${viewport.height} overflow menu stays above the multi-row bottom actions: ${JSON.stringify(menuGeometry)}`);
      await audit(page,`${viewport.width}×${viewport.height} touch / overflow menu`);
    }finally{await context.close()}
  }
});

test('UI-08 Hungarian palette aliases and multi-word search keep Carousel keyboard selectable',async t=>{
  const document=createDocument(createPage({name:'Palette search',slug:'palette-search'})),pageId=document.activePageId;
  const http=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost'),json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:false,user:null}});
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:[{id:pageId,slug:'palette-search',title:'Palette search',revision:1,isPublished:true}]});
    if(url.pathname==='/api/admin/editor')return json({ok:true,data:{page:{id:pageId,document,publishedRevisionId:'published'},revisions:[{id:'revision-1',version:1}]}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{}});
    const file=resolve(root,'.'+url.pathname);
    if(!file.startsWith(root+'/'))return res.writeHead(403).end();
    try{const body=await readFile(file);res.setHeader('content-type',mime[extname(file)]||'application/octet-stream');res.end(body)}catch{return res.writeHead(404).end()}
  });
  await new Promise(r=>http.listen(0,'127.0.0.1',r));
  let browser;const writes=[];
  t.after(async()=>{try{await browser?.close()}finally{http.closeAllConnections();await new Promise(r=>http.close(r))}});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1366,height:900}});page.setDefaultTimeout(10000);
  page.on('request',request=>{if(request.method()!=='GET')writes.push(`${request.method()} ${request.url()}`)});
  await page.goto(`http://127.0.0.1:${http.address().port}/editor-v2/index.html`,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.documentElement.dataset.editorBoot==='ready');
  await page.locator('#leftTabElements').click();
  const search=page.locator('#elementSearch'),carousel=page.locator('#elementList [data-palette-add-type="carousel"]');
  await search.fill('képlapozó');
  await carousel.waitFor({state:'visible'});
  assert.equal(await carousel.isEnabled(),true,`the Hungarian alias resolves to the supported Carousel insert action: ${await carousel.evaluate(el=>el.outerHTML)}`);
  assert.match(await carousel.locator('.element-capability').textContent(),/Részleges/,'the alias result retains its exact capability badge');

  await search.fill('carousel lapozható');
  assert.equal(await carousel.count(),1,'multi-word search still requires every term to match the catalogue entry');
  await search.fill('qa-08-nincs-talalat-20261231');
  await page.locator('#elementList .element-search-empty').waitFor({state:'visible'});
  assert.match(await page.locator('#elementList .element-search-empty').textContent(),/Nincs találat/,'unknown aliases keep the localized empty state');

  await search.fill('képlapozó');
  await carousel.waitFor({state:'visible'});
  await search.focus();
  let reached=false;
  for(let i=0;i<24;i++){
    await page.keyboard.press('Tab');
    reached=await page.evaluate(()=>document.activeElement?.dataset?.paletteAddType==='carousel');
    if(reached)break;
  }
  assert.equal(reached,true,'keyboard Tab can reach the filtered Carousel result');
  await page.keyboard.press('Enter');
  await page.locator('.node[data-content-type="carousel"]').waitFor({state:'attached'});
  assert.deepEqual(writes,[],'palette insertion remains local; the regression does not Save or Publish');
});

test('Editor shell has no inaccessible or overlapping controls across widths and effective zoom',async t=>{
  const http=server();await new Promise(r=>http.listen(0,'127.0.0.1',r));
  let browser;
  t.after(async()=>{try{await browser?.close()}finally{http.closeAllConnections();await new Promise(r=>http.close(r))}});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  const base=`http://127.0.0.1:${http.address().port}/editor-v2/index.html`;
  for(const width of widths)for(const zoom of scales){
    const effective=Math.floor(width/zoom);
    const page=await browser.newPage({viewport:{width:effective,height:900},deviceScaleFactor:1});
    await page.goto(base,{waitUntil:'domcontentloaded'});
    await page.waitForSelector('#editorMenu');await page.waitForFunction(()=>document.documentElement.dataset.editorBoot==='ready');
    await page.locator('#pageSelect').evaluate(el=>{el.innerHTML='<option>Rendkívül hosszú magyar oldalcím és állapotjelzés</option>'});
    await page.locator('#saveStatus').evaluate(el=>{el.textContent='A mentés folyamatban, kérjük várj a visszajelzésre'});
    await audit(page,`${width}px/${zoom*100}% closed`);
    if(width===200&&zoom===1.5){
      const narrowCanvasActions=await page.evaluate(()=>{
        const toolbar=document.querySelector('.canvas-toolbar .center-tools');
        const bar=document.querySelector('.mobile-bottom-bar');
        const controls=['mobileCanvasFocus','mobileZoomOut','mobileZoomIn'].map(id=>{
          const el=document.getElementById(id),r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
          return {id,visible:getComputedStyle(el).display!=='none'&&r.width>0&&r.height>0,reachable:!!hit&&(hit===el||el.contains(hit)),width:r.width,height:r.height};
        });
        return {centerTools:getComputedStyle(toolbar).display,barColumns:getComputedStyle(bar).gridTemplateColumns.split(' ').length,controls};
      });
      assert.equal(narrowCanvasActions.centerTools,'none','extreme effective-width zoom removes the overflowing duplicate toolbar group');
      assert.ok(narrowCanvasActions.controls.every(control=>control.visible&&control.reachable&&control.width>=44&&control.height>=44),`focus and zoom remain reachable from the narrow mobile action bar: ${JSON.stringify(narrowCanvasActions)}`);
    }
    if(effective>=1025){
      const rail=await page.locator('.tool-rail').evaluate(el=>({
        width:el.getBoundingClientRect().width,
        buttons:[...el.querySelectorAll('.rail-btn')].map(button=>{
          const rect=button.getBoundingClientRect(),label=button.querySelector('small');
          return {width:rect.width,height:rect.height,title:button.title,label:label?.textContent.trim(),
            labelWidth:label?.getBoundingClientRect().width,labelScrollWidth:label?.scrollWidth};
        })
      }));
      assert.equal(rail.width,60,width+'px desktop tool rail matches the compact 60px design token: '+JSON.stringify(rail));
      assert.equal(rail.buttons.length,5,width+'px desktop keeps all five editor tools');
      for(const button of rail.buttons){
        assert.ok(button.width>=44&&button.height>=44,width+'px tool target remains at least 44px: '+JSON.stringify(button));
        assert.ok(button.label,width+'px tab keeps its visible accessible label: '+JSON.stringify(button));
        assert.ok(button.labelScrollWidth<=button.labelWidth+1,width+'px tool label fits inside its compact target: '+JSON.stringify(button));
      }
    }
    if(zoom===1&&[1920,390,320].includes(width)){
      await page.locator('#canvasAlignmentMenu').click();
      await page.waitForFunction(()=>document.querySelector('.canvas-alignment-menu')?.open&&document.querySelector('.canvas-alignment-popover')?.style.position==='fixed');
      await auditAlignmentMenu(page,`${width}px desktop/tablet alignment`);
      await page.locator('#canvasAlignmentMenu').click();
    }
    if(zoom===1&&[1440,768,390].includes(width))await page.screenshot({path:`/tmp/editor-issue42-${width}-closed.png`,fullPage:true});
    if(zoom===1){
      await page.locator('#editorMenu').click();
      if(effective<=360){
        await page.locator('.dock-heading .panel-subtitle').first().evaluate(el=>{
          el.textContent='A munkaterület részletes oldalszerkezetének és minden kiválasztott elemének hosszú, magyar nyelvű súgóleírása, amely keskeny telefonon és nagyított nézetben sem takarhatja el az első használható panelműveletet.';
        });
        const compactHeader=await page.evaluate(()=>{
          const subtitle=document.querySelector('.dock-heading .panel-subtitle');
          const action=document.querySelector('#newPagePanel');
          const style=getComputedStyle(subtitle),lineHeight=parseFloat(style.lineHeight);
          const sr=subtitle.getBoundingClientRect(),ar=action.getBoundingClientRect();
          const hit=document.elementFromPoint(ar.left+ar.width/2,ar.top+ar.height/2);
          return {display:style.display,lineClamp:style.webkitLineClamp,boxOrient:style.webkitBoxOrient,lineHeight,subtitleHeight:sr.height,subtitleScrollHeight:subtitle.scrollHeight,
            actionRect:{left:ar.left,right:ar.right,top:ar.top,bottom:ar.bottom},actionReachable:!!hit&&(hit===action||action.contains(hit)),
            headerBottom:document.querySelector('.dock-heading').getBoundingClientRect().bottom};
        });
        assert.equal(compactHeader.lineClamp,'2',`${width}px mobile panel description uses the two-line clamp: ${JSON.stringify(compactHeader)}`);
        assert.equal(compactHeader.boxOrient,'vertical',`${width}px mobile panel description clamps vertically`);
        assert.ok(compactHeader.subtitleHeight<=compactHeader.lineHeight*2+1,`${width}px keeps panel help to two lines: ${JSON.stringify(compactHeader)}`);
        assert.ok(compactHeader.headerBottom<compactHeader.actionRect.top+1,`${width}px heading does not cover its first action`);
        assert.ok(compactHeader.actionReachable,`${width}px first panel action remains pointer reachable: ${JSON.stringify(compactHeader)}`);
      }
      if([1440,768,390].includes(width)){
        await page.locator('#pageList').evaluate(el=>{
          const row=document.createElement('div');row.className='page-row';
          row.innerHTML='<button class="page-row-select"><span class="page-icon">▧</span><strong>Rendkívül hosszú magyar gyermekoldal címe</strong><small class="page-meta">ÉLŐ · MÓDOSÍTOTT PISZKOZAT · Szülő: Nagyon hosszú szülőoldal</small></button><div class="page-row-actions"><button class="page-order">↑</button><button class="page-order">↓</button><button class="page-edit">✎</button><button>Szülő</button><button class="page-duplicate">⧉</button><button>Archiválás</button><button class="page-delete">×</button></div>';
          el.append(row);el.style.minHeight='1500px';
        });
        const scrolled=await page.locator('.dock-content[data-content=pages]').evaluate(el=>{el.scrollTop=250;return el.scrollTop});
        assert.ok(scrolled>0,`${width}px dock must scroll independently`);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollTop),0);
        await page.locator('.dock-content[data-content=pages]').evaluate(el=>{el.scrollTop=0});
      }
      await audit(page,`${width}px left open`);
      await page.locator('.rail-btn[data-tab="navigation"]').click();
      if(effective<=360)await page.locator('#navigationPublish').scrollIntoViewIfNeeded();
      await audit(page,`${width}px navigation`);
      await page.locator('.rail-btn[data-tab="layers"]').click();
      await audit(page,`${width}px layers`);
      if(width===1440){
        const resized=await page.evaluate(()=>{
          const root=document.documentElement;const before=parseFloat(getComputedStyle(root).getPropertyValue('--left-dock-width'));
          window.sanciEditor.resizeDock('left',100,before);
          window.dispatchEvent(new PointerEvent('pointermove',{clientX:150}));
          window.dispatchEvent(new PointerEvent('pointerup'));
          return parseFloat(getComputedStyle(root).getPropertyValue('--left-dock-width'))-before;
        });
        assert.equal(resized,50,'desktop dock resize must change panel width');
        await audit(page,'1440px resized dock');
      }
      await page.locator('#openInspector').click();
      if([1440,768,390].includes(width))await page.locator('#inspectorBody').evaluate(el=>{el.innerHTML='<div class="inspector-selection"><b>Rendkívül hosszú kijelölt elem neve</b></div><label class="field"><span>Hosszú magyar Inspector mezőfelirat</span><input aria-label="Inspector próba" value="Minta"></label><div class="inspector-actions"><button class="danger-action">Kijelölt elem törlése</button></div>'});
      await audit(page,`${width}px inspector`);
      if(effective<=1024)await page.waitForFunction(()=>document.activeElement===document.querySelector('#rightDock [data-collapse]'),null,{timeout:5000});
      const moreActions=page.locator('.more-actions > summary');
      await moreActions.focus();
      assert.equal(await moreActions.evaluate(el=>el===document.activeElement),true,`${width}px keyboard overflow trigger receives focus`);
      await moreActions.press('Space');
      await page.locator('.more-actions[open]').waitFor({state:'attached',timeout:5000});
      await page.waitForTimeout(30);
      await audit(page,`${width}px overflow menu`);
      if(width<=320){
        const menu=await page.locator('.more-actions-menu').boundingBox();
        const geometry=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,focused:document.activeElement?.matches('.more-actions > summary')}));
        assert.ok(menu.x>=-1&&menu.x+menu.width<=geometry.width+1,`${width}px keyboard-open menu remains inside the viewport: ${JSON.stringify({menu,geometry})}`);
        assert.ok(geometry.scrollWidth<=geometry.width+1,`${width}px keyboard-open menu adds no horizontal scrolling: ${JSON.stringify({menu,geometry})}`);
        assert.equal(geometry.focused,true,`${width}px Space leaves keyboard focus on the menu trigger`);
        await page.keyboard.press('Escape');
        await page.locator('.more-actions[open]').waitFor({state:'detached',timeout:5000});
        assert.equal(await page.evaluate(()=>document.activeElement?.matches('.more-actions > summary')),true,`${width}px Escape closes the menu and restores trigger focus`);
        await audit(page,`${width}px overflow menu closed by Escape`);
      }
      if([1440,768,390].includes(width))await page.screenshot({path:`/tmp/editor-issue42-${width}.png`,fullPage:true});
    }
    await page.close();
  }
});

test('mobile inspector is a bottom sheet with focus restoration and single publish dispatch',async t=>{
  const http=server();await new Promise(r=>http.listen(0,'127.0.0.1',r));
  let browser;
  t.after(async()=>{try{await browser?.close()}finally{http.closeAllConnections();await new Promise(r=>http.close(r))}});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:390,height:850}});
  await page.goto(`http://127.0.0.1:${http.address().port}/editor-v2/index.html`,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#editorMenu');await page.waitForFunction(()=>document.documentElement.dataset.editorBoot==='ready');
  const inspectorButton=page.locator('#openInspector');
  await inspectorButton.click();
  assert.equal(await inspectorButton.getAttribute('aria-expanded'),'true');
  assert.equal(await page.locator('#rightDock').getAttribute('aria-hidden'),'false');
  const sheet=await page.locator('#rightDock').boundingBox();
  const work=await page.locator('.workspace').boundingBox();
  assert.ok(sheet.y > work.y+30,'mobile sheet should preserve a visible canvas strip');
  assert.ok(sheet.height < work.height-72,'sheet must not swallow the whole editing workspace');
  assert.equal(await page.locator('.canvas-area').evaluate(el=>el.inert),true);
  await page.keyboard.press('Escape');
  assert.equal(await inspectorButton.getAttribute('aria-expanded'),'false');
  assert.equal(await page.locator('#rightDock').getAttribute('aria-hidden'),'true');
  assert.equal(await page.locator('.canvas-area').evaluate(el=>el.inert),false);
  assert.equal(await page.evaluate(()=>document.activeElement?.id),'openInspector','return keyboard focus to panel opener');
  await page.locator('#editorMenu').click();
  assert.equal(await page.locator('#editorMenu').getAttribute('aria-expanded'),'true');
  await page.locator('#openInspector').click();
  assert.equal(await page.locator('#leftDock').getAttribute('aria-hidden'),'true','only one mobile drawer can be open');
  assert.equal(await page.locator('#rightDock').getAttribute('aria-hidden'),'false');
  // Direct mobile publish has its own app.js handler; a synthetic click must
  // not also trigger a click on the desktop publish button.
  const forwarded=await page.evaluate(()=>{
    let count=0;document.querySelector('#publish').addEventListener('click',()=>count++);
    const mobile=document.querySelector('#mobilePublish');
    mobile.disabled=false;
    mobile.click();
    return count;
  });
  assert.equal(forwarded,0,'one mobile click must never also dispatch desktop publish');
});

test('More menu stays out of the header flow on desktop and remains bounded on narrow screens',async t=>{
  const http=server();await new Promise(r=>http.listen(0,'127.0.0.1',r));
  let browser;
  t.after(async()=>{try{await browser?.close()}finally{http.closeAllConnections();await new Promise(r=>http.close(r))}});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:2560,height:855}});
  await page.goto(`http://127.0.0.1:${http.address().port}/editor-v2/index.html`,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#editorMenu');await page.waitForFunction(()=>document.documentElement.dataset.editorBoot==='ready');
  const before=await page.evaluate(()=>({header:document.querySelector('.topbar').getBoundingClientRect().height,canvas:document.querySelector('.canvas-area').getBoundingClientRect().height}));
  await page.locator('.more-actions > summary').click();
  await page.locator('#nodeClipboardMenu > summary').click();
  const expanded=await page.evaluate(()=>({header:document.querySelector('.topbar').getBoundingClientRect().height,canvas:document.querySelector('.canvas-area').getBoundingClientRect().height,menu:(()=>{const r=document.querySelector('.more-actions-menu').getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height}})()}));
  assert.ok(Math.abs(expanded.header-before.header)<=1,`opening More and its clipboard group must not expand the desktop header: ${JSON.stringify({before,expanded})}`);
  assert.ok(Math.abs(expanded.canvas-before.canvas)<=1,`opening More must not shrink or move the desktop canvas: ${JSON.stringify({before,expanded})}`);

  await page.locator('.more-actions > summary').click();
  await page.setViewportSize({width:280,height:640});
  await page.locator('.more-actions > summary').focus();
  await page.keyboard.press('Space');
  await page.locator('.more-actions[open]').waitFor({state:'attached'});
  const narrow=await page.evaluate(()=>{const menu=document.querySelector('.more-actions-menu'),r=menu.getBoundingClientRect();return {width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,menu:{left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:r.height,clientHeight:menu.clientHeight,scrollHeight:menu.scrollHeight},focused:document.activeElement?.matches('.more-actions > summary')}});
  assert.ok(narrow.menu.left>=-1&&narrow.menu.right<=narrow.width+1,`narrow More menu stays within the viewport: ${JSON.stringify(narrow)}`);
  assert.ok(narrow.menu.top>=-1&&narrow.menu.bottom<=narrow.height+1,`narrow More menu stays within the viewport height: ${JSON.stringify(narrow)}`);
  assert.ok(narrow.scrollWidth<=narrow.width+1,`narrow More menu adds no horizontal overflow: ${JSON.stringify(narrow)}`);
  assert.ok(narrow.menu.scrollHeight>narrow.menu.clientHeight,`narrow More menu scrolls instead of growing the header: ${JSON.stringify(narrow)}`);
  assert.equal(narrow.focused,true,'Space keeps focus on the More trigger');
  await page.keyboard.press('Escape');
  await page.locator('.more-actions[open]').waitFor({state:'detached'});
  assert.equal(await page.evaluate(()=>document.activeElement?.matches('.more-actions > summary')),true,'Escape closes More and restores trigger focus');
});

test('Editor shell remains usable at an effective 200% zoom and short viewport',async t=>{
  const http=server();await new Promise(r=>http.listen(0,'127.0.0.1',r));
  let browser;
  t.after(async()=>{try{await browser?.close()}finally{http.closeAllConnections();await new Promise(r=>http.close(r))}});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  // A 1440×900 CSS-pixel desktop at 200% page zoom exposes a 720×450
  // effective viewport. This exercises the real responsive shell and the
  // lowest planned vertical space without pretending device scale is zoom.
  const page=await browser.newPage({viewport:{width:720,height:450},deviceScaleFactor:1});
  await page.goto(`http://127.0.0.1:${http.address().port}/editor-v2/index.html`,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#editorMenu');await page.waitForFunction(()=>document.documentElement.dataset.editorBoot==='ready');
  assert.equal(await page.evaluate(()=>[innerWidth,innerHeight].join('×')),'720×450','effective viewport represents 200% zoom of the desktop baseline');
  const shortViewportControls=await page.evaluate(()=>({centerTools:getComputedStyle(document.querySelector('.canvas-toolbar .center-tools')).display,zoomOut:getComputedStyle(document.querySelector('#mobileZoomOut')).display,zoom:getComputedStyle(document.querySelector('#mobileZoom')).display,zoomIn:getComputedStyle(document.querySelector('#mobileZoomIn')).display}));
  assert.deepEqual(shortViewportControls,{centerTools:'none',zoomOut:'flex',zoom:'grid',zoomIn:'flex'},'short high-zoom viewports keep a reachable single zoom control group in the fixed action bar');
  const shortViewportActionBar=await page.evaluate(()=>{const bar=document.querySelector('.mobile-bottom-bar'),controls=['mobileUndo','mobileRedo','mobileCanvasFocus','mobileFit','mobileZoomOut','mobileZoom','mobileZoomIn','mobilePreview'];return {columns:getComputedStyle(bar).gridTemplateColumns.split(' ').length,controls:controls.map(id=>{const el=document.getElementById(id),r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {id,visible:getComputedStyle(el).display!=='none'&&r.width>0&&r.height>0,reachable:!!hit&&(hit===el||el.contains(hit))}})}});
  assert.equal(shortViewportActionBar.columns,8,'all eight quick actions fit on one row at a 720px effective viewport');
  assert.ok(shortViewportActionBar.controls.every(control=>control.visible&&control.reachable),`all short-viewport quick actions remain visible and hit-testable: ${JSON.stringify(shortViewportActionBar)}`);
  await page.setViewportSize({width:320,height:450});
  const narrowActionBar=await page.evaluate(()=>{const bar=document.querySelector('.mobile-bottom-bar'),controls=['mobileUndo','mobileRedo','mobileCanvasFocus','mobileFit','mobileZoomOut','mobileZoom','mobileZoomIn','mobilePreview'];return {columns:getComputedStyle(bar).gridTemplateColumns.split(' ').length,overflow:bar.scrollWidth>bar.clientWidth,controls:controls.map(id=>{const el=document.getElementById(id),r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {id,visible:getComputedStyle(el).display!=='none'&&r.width>0&&r.height>0,reachable:!!hit&&(hit===el||el.contains(hit))}})}});
  assert.equal(narrowActionBar.columns,4,'a 320px short viewport preserves comfortable quick-action columns');
  assert.equal(narrowActionBar.overflow,false,'the mobile quick-action bar does not overflow a narrow viewport');
  assert.ok(narrowActionBar.controls.every(control=>control.visible&&control.reachable),`all narrow-viewport quick actions remain hit-testable: ${JSON.stringify(narrowActionBar)}`);
  await page.setViewportSize({width:720,height:450});
  const shortViewportSeparation=await page.evaluate(()=>{const toolbar=document.querySelector('.canvas-toolbar');return {toolbarBottom:toolbar.getBoundingClientRect().bottom,actionBarTop:document.querySelector('.mobile-bottom-bar').getBoundingClientRect().top,rows:getComputedStyle(toolbar).gridTemplateRows,children:[...toolbar.children].map(el=>({id:el.id,className:el.className,top:el.getBoundingClientRect().top,bottom:el.getBoundingClientRect().bottom,gridColumn:getComputedStyle(el).gridColumn}))}});
  assert.ok(shortViewportSeparation.toolbarBottom<shortViewportSeparation.actionBarTop,`short high-zoom controls stay above the fixed mobile bar: ${JSON.stringify(shortViewportSeparation)}`);
  await audit(page,'200% effective zoom / closed shell');
  await page.locator('#canvasMode').click();
  await page.waitForFunction(()=>document.querySelector('#canvasViewportMenu').open&&document.querySelector('.canvas-viewport-controls').style.position==='fixed');
  for(const id of ['canvasWidth','applyCanvasWidth','resetCanvasWidth']){
    const control=page.locator('#'+id);await control.scrollIntoViewIfNeeded();
    const geometry=await control.evaluate(el=>{const r=el.getBoundingClientRect(),p=el.closest('.canvas-viewport-controls').getBoundingClientRect(),bar=document.querySelector('.mobile-bottom-bar').getBoundingClientRect();return {inside:r.left>=p.left&&r.right<=p.right+1&&r.top>=p.top-1&&r.bottom<=p.bottom+1,noActionBar:r.bottom<=bar.top+1,visible:document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===el}});
    assert.deepEqual(geometry,{inside:true,noActionBar:true,visible:true},id+' remains reachable at 200% zoom');
  }
  await page.locator('#canvasWidth').focus();await page.keyboard.press('Escape');assert.equal(await page.locator('#canvasViewportMenu').getAttribute('open'),null);assert.equal(await page.evaluate(()=>document.activeElement?.id),'canvasMode');
  await page.locator('#canvasAlignmentMenu').click();
  await page.waitForFunction(()=>document.querySelector('.canvas-alignment-menu')?.open&&document.querySelector('.canvas-alignment-popover')?.style.position==='fixed');
  await auditAlignmentMenu(page,'720×450 / 200% effective zoom');
  await page.locator('#canvasAlignmentMenu').click();
  await page.locator('#editorMenu').click();
  await audit(page,'200% effective zoom / navigation drawer');
  const rail=page.locator('.tool-rail');
  for(const id of ['leftTabPages','leftTabElements','leftTabLayers','leftTabSchedule','leftTabNavigation']){
    const tab=page.locator('#'+id);await tab.scrollIntoViewIfNeeded();
    const reachability=await tab.evaluate(el=>{const rail=el.closest('.tool-rail'),r=el.getBoundingClientRect(),c=rail.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {scrollTop:rail.scrollTop,inside:r.top>=c.top&&r.bottom<=c.bottom,hit:!!hit&&(hit===el||el.contains(hit))}});
    assert.ok(reachability.inside&&reachability.hit,`${id} remains reachable within the scrollable rail: ${JSON.stringify(reachability)}`);
  }
  assert.ok(await rail.evaluate(el=>el.scrollHeight<=el.clientHeight||['auto','scroll'].includes(getComputedStyle(el).overflowY)),'200% zoom rail must fit its actions or expose scroll overflow');
  await page.locator('.rail-btn[data-tab="layers"]').click();
  await audit(page,'200% effective zoom / layers drawer');
  await page.locator('#openInspector').click();
  await audit(page,'200% effective zoom / Inspector drawer');
  await page.locator('.more-actions > summary').click();
  await audit(page,'200% effective zoom / overflow actions');
  const menu=page.locator('.more-actions-menu');
  assert.ok(await menu.evaluate(el=>el.scrollHeight>el.clientHeight),'the bounded overflow menu remains scrollable at 200% zoom');
  await page.locator('#openWorkspaceAppearance').scrollIntoViewIfNeeded();
  assert.equal(await page.locator('#openWorkspaceAppearance').evaluate(el=>{const r=el.getBoundingClientRect(),c=el.closest('.more-actions-menu').getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return r.top>=c.top&&r.bottom<=c.bottom&&el.contains(hit)}),true,'the last visible overflow action scrolls fully into the menu viewport and remains hit-testable');
  await audit(page,'200% effective zoom / overflow action scrolled to end');
  assert.equal(await page.locator('#save').count(),1,'the explicit Save action remains in the shell');
  assert.equal(await page.locator('#publish').count(),1,'the separate Publish action remains in the shell');
});
