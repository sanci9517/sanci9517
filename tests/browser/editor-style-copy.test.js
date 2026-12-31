import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {createDocument} from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';

const root=resolve(import.meta.dirname,'../../public');

test('copy appearance between text elements preserves content and geometry through draft, responsive preview and Publish',async t=>{
  const original=createDocument();
  const pageId=original.activePageId;
  let draft=structuredClone(original),published=null,version=1;
  const posts=[];let namedPresets=[],namedRevision=0,stylePresets=[],styleRevision=0,responsiveStylePresets=[],responsiveStyleRevision=0,presetFavorites=[],presetRecents=[],favoriteRevision=0,recentRevision=0;const presetWrites=[],styleWrites=[],responsiveStyleWrites=[],shortcutWrites=[];
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const json=data=>{res.setHeader('content-type','application/json');res.end(JSON.stringify(data))};
    if(url.pathname==='/api/admin/pages')return json({ok:true,data:url.searchParams.get('archived')==='1'?[]:[{id:pageId,slug:'test',title:'Test',content:draft,revision:version,isPublished:Boolean(published)}]});
    if(url.pathname==='/api/admin/editor'){
      if(req.method==='GET')return json({ok:true,data:{page:{id:pageId,document:draft,publishedRevisionId:published?'published':null},revisions:[{id:'revision-'+version,version}]}});
      let body='';for await(const chunk of req)body+=chunk;
      const request=JSON.parse(body);posts.push(request);draft=structuredClone(request.document);version++;
      if(request.publish)published=structuredClone(draft);
      return json({ok:true,data:{pageId,version,revisionId:'revision-'+version,published:Boolean(request.publish)}});
    }
    if(url.pathname==='/api/public/pages')return json(published?{ok:true,data:{id:pageId,slug:'test',title:'Test',content:published.pages[pageId]}}:{ok:false});
    if(url.pathname==='/api/public/navigation')return json({ok:true,data:{items:[]}});
    if(url.pathname==='/api/auth/session')return json({ok:true,data:{authenticated:true,user:{id:'style-copy-user'}}});
    if(url.pathname==='/api/admin/editor/preferences'){
      if(req.method==='PUT'){let body='';for await(const chunk of req)body+=chunk;const patch=JSON.parse(body);const style=Object.hasOwn(patch,'namedStylePresets'),responsive=Object.hasOwn(patch,'namedResponsiveStylePresets'),favorite=Object.hasOwn(patch,'namedPresetFavoriteIds'),recent=Object.hasOwn(patch,'namedPresetRecentIds'),field=favorite?'namedPresetFavoriteIds':recent?'namedPresetRecentIds':responsive?'namedResponsiveStylePresets':style?'namedStylePresets':'namedPropertyGroupPresets';if(patch.ownerUserId!=='style-copy-user'||patch.baseRevisions?.[field]!==(favorite?favoriteRevision:recent?recentRevision:responsive?responsiveStyleRevision:style?styleRevision:namedRevision)){res.statusCode=409;return json({ok:false,error:{code:'PREFERENCES_CONFLICT'}})}if(favorite){presetFavorites=structuredClone(patch[field]);favoriteRevision++;shortcutWrites.push(patch)}else if(recent){presetRecents=structuredClone(patch[field]);recentRevision++;shortcutWrites.push(patch)}else if(responsive){responsiveStylePresets=structuredClone(patch[field]);responsiveStyleRevision++;responsiveStyleWrites.push(patch)}else if(style){stylePresets=structuredClone(patch[field]);styleRevision++;styleWrites.push(patch)}else{namedPresets=structuredClone(patch[field]);namedRevision++;presetWrites.push(patch)}}
      return json({ok:true,data:{ownerUserId:'style-copy-user',paletteFavoriteTypes:[],namedPropertyGroupPresets:namedPresets,namedStylePresets:stylePresets,namedResponsiveStylePresets:responsiveStylePresets,namedPresetFavoriteIds:presetFavorites,namedPresetRecentIds:presetRecents,revisions:{namedPropertyGroupPresets:namedRevision,namedStylePresets:styleRevision,namedResponsiveStylePresets:responsiveStyleRevision,namedPresetFavoriteIds:favoriteRevision,namedPresetRecentIds:recentRevision}}});
    }
    if(url.pathname==='/api/integrations/twitch/connection')return json({ok:true,data:{connected:false}});
    if(url.pathname.startsWith('/api/'))return json({ok:true,data:{siteName:'Test'}});
    const asset=url.pathname==='/p/test'?'/visual-page.html':url.pathname;
    const file=resolve(root,'.'+asset);
    if(!file.startsWith(root+'/')){res.writeHead(403).end();return}
    try{res.setHeader('content-type',{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file))}
    catch{res.writeHead(404).end()}
  });
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
  t.after(async()=>{await browser.close();await new Promise(done=>server.close(done))});

  const tab=await browser.newPage({viewport:{width:1366,height:900}});
  // This lifecycle also opens several Inspector groups and applies a multi-field
  // style snapshot. Keep enough room for the browser runner under suite load.
  tab.setDefaultTimeout(15000);
  const errors=[];tab.on('pageerror',error=>errors.push(error.message));
  await tab.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html`);
  await tab.locator('.rail-btn[data-tab="elements"]').click();
  await tab.locator('.element-group-title').filter({hasText:'Szöveg'}).click();
  await tab.locator('#elementList .element').filter({hasText:'Heading'}).click();
  const sourceId=await tab.locator('.node[data-node-id]').last().getAttribute('data-node-id');
  await tab.locator('#elementList .element').filter({hasText:'Szöveg'}).click();
  const targetId=await tab.locator('.node[data-node-id]').last().getAttribute('data-node-id');
  assert.notEqual(sourceId,targetId);
  await tab.locator('#openInspector').click();

  const ensureGroupOpen=async name=>{
    const title=tab.locator('.inspector-group-title').filter({hasText:name});
    await title.waitFor();
    const group=title.locator('..');
    if(!(await group.evaluate(el=>el.classList.contains('is-open'))))await title.click();
  };
  const editColor=async(id,value)=>{
    const field=tab.locator(`.typed-inspector-field[data-property-id="${id}"]`);
    await field.locator('input[type="text"]').fill(value);
    await field.locator('input[type="text"]').press('Tab');
  };
  const editDimension=async(id,value,unit='px')=>{
    const field=tab.locator(`.typed-inspector-field[data-property-id="${id}"]`);
    await field.locator('.dimension-controls select').selectOption(unit);
    await field.locator('input[type="number"]').fill(value);
    await field.locator('input[type="number"]').press('Tab');
  };

  await ensureGroupOpen('Geometria');
  await editDimension('size.width','360');
  await tab.locator(`.node[data-node-id="${sourceId}"]`).click();

  await ensureGroupOpen('Háttér');
  await editColor('background.color','#19375b');
  await ensureGroupOpen('Térközök');
  for(const [side,value] of [['Felül','12px'],['Jobb','20px'],['Alul','12px'],['Bal','20px']]){
    const field=tab.locator('.typed-inspector-field[data-property-id="spacing.padding"]');
    const input=field.getByRole('spinbutton',{name:`Belső térköz – ${side} értéke`});
    await input.fill(value.replace('px',''));await input.press('Tab');
  }
  await ensureGroupOpen('Szegély');
  await editDimension('border.width','2');
  const borderStyle=tab.locator('.typed-inspector-field[data-property-id="border.style"] select');
  await borderStyle.selectOption('solid');
  await editColor('border.color','#aabbcc');
  await ensureGroupOpen('Lekerekítés');
  await editDimension('radius.all','14');
  await ensureGroupOpen('Árnyék');
  await tab.locator('.typed-inspector-field[data-property-id="shadow.box"] select:not(.property-token-picker)').selectOption('0 2px 8px #0003');
  await ensureGroupOpen('Tipográfia');
  await editDimension('typography.fontSize','30');
  await tab.locator('.typed-inspector-field[data-property-id="typography.fontWeight"] select').selectOption('700');
  await tab.locator('.typed-inspector-field[data-property-id="typography.textTransform"] select').selectOption('uppercase');

  const originalCanvasColor=await tab.locator(`.node[data-node-id="${sourceId}"]`).evaluate(el=>getComputedStyle(el).backgroundColor);
  const invalidColor=tab.locator('.typed-inspector-field[data-property-id="background.color"] input[type="text"]');
  await invalidColor.fill('not-a-color');await invalidColor.press('Tab');
  assert.match(await tab.locator('.typed-inspector-field[data-property-id="background.color"] .property-validation').textContent(),/HEX/i);
  assert.equal(await tab.locator(`.node[data-node-id="${sourceId}"]`).evaluate(el=>getComputedStyle(el).backgroundColor),originalCanvasColor,'invalid color must not reach the model or canvas');
  const safeGroup=tab.locator('#inspectorGroupCopy');await safeGroup.locator(':scope > summary').click();
  await safeGroup.locator('#inspectorGroupCopySelect').selectOption('background');
  assert.match(await tab.locator('.typed-inspector-field[data-property-id="background.color"] .property-validation').textContent(),/HEX/i,'switching clipboard group must preserve pending invalid Inspector input');
  assert.equal(await invalidColor.inputValue(),'not-a-color');
  await safeGroup.locator('#inspectorGroupCopyButton').click();
  assert.match(await safeGroup.locator('#inspectorGroupCopyReceipt').textContent(),/Nincs másolt csoport/,'copy cannot bypass the pending invalid field');
  await safeGroup.locator(':scope > summary').click();

  await editColor('background.color','#19375b');

  await tab.locator('.canvas-device-btn[data-device="mobile"]').click();
  await ensureGroupOpen('Háttér');
  await editColor('background.color','#284e72');
  await ensureGroupOpen('Tipográfia');
  await editDimension('typography.fontSize','22');
  await tab.locator(`.node[data-node-id="${sourceId}"]`).click();
  await ensureGroupOpen('Háttér');
  const backgroundGroup=tab.locator('.inspector-group').filter({has:tab.locator('.typed-inspector-field[data-property-id="background.color"]')});
  const resetBackground=backgroundGroup.locator('button.property-reset');
  assert.equal(await resetBackground.count(),1,'a mobile-only value should offer a clear inheritance reset');
  await resetBackground.click();
  assert.equal(await tab.locator(`.node[data-node-id="${sourceId}"]`).evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(25, 55, 91)');
  assert.equal(await tab.locator('.typed-inspector-field[data-property-id="background.color"] .responsive-origin').textContent(),'Örökölt · Asztali','responsive origin must identify the inherited desktop source after reset');
  await editColor('background.color','#284e72');
  // The new clipboard applies only the chosen group to the explicitly selected
  // authored target scope, without importing unrelated background or geometry.
  const groupClip=tab.locator('#inspectorGroupCopy');
  await groupClip.locator(':scope > summary').click();
  await groupClip.locator('#inspectorGroupCopySelect').selectOption('typography');
  await groupClip.locator('#inspectorGroupCopyButton').click();
  assert.match(await groupClip.locator('#inspectorGroupCopyReceipt').textContent(),/Tipográfia.*Mobil/);
  const library=groupClip.locator('#inspectorNamedPropertyPresets');await library.locator(':scope > summary').click();
  await library.locator('#propertyPresetLibraryName').fill('Saját 22-es címsor');
  await library.locator('#saveNamedPropertyGroupPreset').click();
  await library.locator('#namedPropertyGroupPresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  assert.equal(namedPresets.length,1);assert.equal(namedPresets[0].group,'typography');
  assert.equal(namedPresets[0].entries.find(entry=>entry.key==='fontSize').value,'22px');
  assert.equal(presetWrites.length,1);assert.equal(posts.length,0);
  const styleLibrary=tab.locator('#inspectorNamedStylePresets');
  const styleImmediate=await styleLibrary.evaluate(el=>{el.querySelector('#stylePresetLibraryName').dataset.disclosureIdentity='kept';el.querySelector(':scope > summary').click();return {open:el.open,source:[...el.querySelectorAll('small')].find(x=>x.textContent.startsWith('Forrás:'))?.textContent}});
  assert.equal(styleImmediate.open,true);assert.match(styleImmediate.source,/· [1-9][0-9]* menthető mező/);
  await styleLibrary.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));assert.equal(await styleLibrary.locator('#stylePresetLibraryName').getAttribute('data-disclosure-identity'),'kept','native open must not replace the input after the toggle event');
  await styleLibrary.locator('#stylePresetLibraryName').fill('Mobil sötét megjelenés');
  await styleLibrary.locator('#saveNamedStylePreset').click();
  await styleLibrary.locator('#namedStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  assert.equal(stylePresets.length,1);assert.equal(stylePresets[0].version,1);assert.equal(styleWrites.length,1);assert.equal(presetWrites.length,1);
  const ownStyle=Object.fromEntries(stylePresets[0].entries.map(x=>[x.key,x.value]));
  assert.equal(ownStyle.fontSize,'22px');assert.equal(ownStyle.backgroundColor,'#284e72');assert.equal(ownStyle.borderWidth,'2px');assert.equal(ownStyle.borderRadius,'14px');assert.equal(ownStyle.width,undefined);assert.equal(ownStyle.padding,undefined);
  assert.equal(posts.length,0,'personal style capture never writes Page Model');
  const responsiveLibrary=tab.locator('#inspectorNamedResponsiveStylePresets');
  const responsiveImmediate=await responsiveLibrary.evaluate(el=>{el.querySelector('#responsiveStylePresetLibrarySelect').dataset.disclosureIdentity='kept';el.querySelector(':scope > summary').click();return {open:el.open,source:el.querySelector('#responsiveStyleSourceStatus').textContent}});
  assert.equal(responsiveImmediate.open,true);assert.match(responsiveImmediate.source,/3 forrás töréspont/);await responsiveLibrary.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));assert.equal(await responsiveLibrary.locator('#responsiveStylePresetLibrarySelect').getAttribute('data-disclosure-identity'),'kept','same native control after delayed toggle');
  await responsiveLibrary.locator('#responsiveStylePresetLibraryName').fill('Eltérő asztali és mobil');
  await responsiveLibrary.locator('#saveNamedResponsiveStylePreset').click();await responsiveLibrary.locator('#responsiveStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  assert.equal(responsiveStylePresets.length,1);assert.equal(responsiveStyleWrites.length,1);assert.equal(posts.length,0);
  const ownResponsive=responsiveStylePresets[0],valueAt=(kind,key)=>[...ownResponsive.shared,...ownResponsive.scopes.find(s=>s.kind===kind).entries].find(e=>e.key===key)?.value;
  assert.equal(valueAt('desktop','fontSize'),'30px');assert.equal(valueAt('tablet','fontSize'),'30px');assert.equal(valueAt('mobile','fontSize'),'22px');assert.equal(valueAt('mobile','backgroundColor'),'#284e72');assert.equal(valueAt('desktop','backgroundColor'),'#19375b');assert.equal(valueAt('desktop','width'),undefined);assert.equal(valueAt('desktop','padding'),undefined);
  const responsiveTransfer=responsiveLibrary.locator('#namedResponsiveStylePresetTransfer');await responsiveTransfer.locator(':scope > summary').click();
  const responsiveDownload=tab.waitForEvent('download');await responsiveTransfer.locator('#exportNamedResponsiveStylePresets').click();
  const responsiveFile=await responsiveDownload;assert.equal(responsiveFile.suggestedFilename(),'youfreely-tobbnezetes-mintak.json');const responsiveExport=JSON.parse(await readFile(await responsiveFile.path(),'utf8'));assert.deepEqual(responsiveExport.items,responsiveStylePresets);assert.equal(responsiveExport.kind,'youfreely-named-responsive-style-presets');
  const mismatch={...ownResponsive,id:'responsive-style-mismatch',label:'Eltérő küszöb',scopes:ownResponsive.scopes.map(s=>s.kind==='mobile'?{...s,maxWidth:699}:s)};
  await responsiveTransfer.locator('#importNamedResponsiveStylePresetsFile').setInputFiles({name:'mismatch.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...responsiveExport,items:[mismatch]}))});
  await responsiveTransfer.locator('#namedResponsiveStylePresetImportPreview').filter({hasText:'Eltérő küszöb'}).waitFor();assert.equal(responsiveStyleWrites.length,1);
  await responsiveTransfer.locator('#applyNamedResponsiveStylePresetsImport').click();await responsiveLibrary.locator('#responsiveStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  assert.match(await responsiveLibrary.locator('#responsiveStyleTargetStatus').textContent(),/nem egyezik/);assert.equal(await responsiveLibrary.locator('#applyNamedResponsiveStylePreset').isDisabled(),true);
  tab.once('dialog',d=>d.accept());await responsiveLibrary.locator('#deleteNamedResponsiveStylePreset').click();await responsiveLibrary.locator('#responsiveStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();assert.equal(responsiveStylePresets.length,1);assert.deepEqual(responsiveStylePresets,responsiveExport.items);
  const catalog=tab.locator('#inspectorNamedPresetCatalog');
  if(!await catalog.evaluate(el=>el.open))await catalog.locator(':scope > summary').click();
  assert.equal(await catalog.locator('.named-preset-catalog-row').count(),3,'three own libraries are searchable in a single catalog');
  await catalog.locator('#namedPresetCatalogSearch').fill('eltero');
  assert.equal(await catalog.locator('.named-preset-catalog-row').count(),1);
  const favoriteRow=catalog.locator('.named-preset-catalog-row');assert.match(await favoriteRow.innerText(),/Eltérő asztali és mobil/);
  const favWrite=tab.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/admin/editor/preferences')&&Object.hasOwn(r.request().postDataJSON(),'namedPresetFavoriteIds'));
  await favoriteRow.locator('[data-preset-favorite]').click();assert.equal((await favWrite).status(),200);
  assert.deepEqual(presetFavorites,[responsiveStylePresets[0].id]);assert.equal(posts.length,0);
  await catalog.locator('#namedPresetCatalogSearch').fill('');await catalog.locator('#namedPresetCatalogFavoritesOnly').check();assert.equal(await catalog.locator('.named-preset-catalog-row').count(),1);
  const unfavoriteWrite=tab.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/admin/editor/preferences')&&Object.hasOwn(r.request().postDataJSON(),'namedPresetFavoriteIds'));
  await catalog.locator('[data-preset-favorite]').click();assert.equal((await unfavoriteWrite).status(),200);
  await catalog.locator('#namedPresetCatalogStatus').filter({hasText:'0/3 minta'}).waitFor();
  await tab.waitForFunction(()=>document.activeElement?.id==='namedPresetCatalogFavoritesOnly');
  await catalog.locator('#namedPresetCatalogFavoritesOnly').uncheck();await catalog.locator('#namedPresetCatalogKind').selectOption('responsive');
  const restoreFav=tab.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/admin/editor/preferences')&&Object.hasOwn(r.request().postDataJSON(),'namedPresetFavoriteIds'));
  await catalog.locator('[data-preset-favorite]').click();assert.equal((await restoreFav).status(),200);await catalog.locator('[data-preset-favorite][aria-pressed="true"]:enabled').waitFor();await catalog.locator('#namedPresetCatalogFavoritesOnly').check();
  await catalog.locator('.named-preset-catalog-jump').click();await responsiveLibrary.locator('#responsiveStylePresetLibrarySelect').waitFor({state:'visible'});
  assert.equal(await responsiveLibrary.locator('#responsiveStylePresetLibrarySelect').inputValue(),responsiveStylePresets[0].id);assert.deepEqual(presetRecents,[],'opening a preview is not an application');
  // The jump schedules focus via requestAnimationFrame; finish the real jump
  // before changing filters in a catalog that remounts on each filter action.
  await tab.waitForFunction(()=>document.activeElement?.id==='responsiveStylePresetLibrarySelect');
  await catalog.locator('#namedPresetCatalogFavoritesOnly').uncheck();
  await tab.waitForFunction(()=>document.querySelector('#namedPresetCatalogFavoritesOnly')?.checked===false);
  await catalog.locator('#namedPresetCatalogKind').selectOption('style');
  await tab.waitForFunction(()=>document.querySelector('#namedPresetCatalogKind')?.value==='style');
  await catalog.locator('.named-preset-catalog-row[data-preset-id="'+stylePresets[0].id+'"]').waitFor();assert.equal(await catalog.locator('.named-preset-catalog-row').count(),1);await catalog.locator('#namedPresetCatalogKind').selectOption('all');await catalog.locator(':scope > summary').click();
  const styleTransfer=styleLibrary.locator('#namedStylePresetTransfer');await styleTransfer.locator(':scope > summary').click();
  const styleDownload=tab.waitForEvent('download');await styleTransfer.locator('#exportNamedStylePresets').click();
  const styleFile=await styleDownload;assert.equal(styleFile.suggestedFilename(),'youfreely-megjelenesmintak.json');const styleExport=JSON.parse(await readFile(await styleFile.path(),'utf8'));assert.equal(styleExport.kind,'youfreely-named-style-presets');assert.deepEqual(styleExport.items,stylePresets);
  const externalStyle={...styleExport,items:[{...styleExport.items[0],id:'style-external',label:'Importált megjelenés'}]},styleInput=styleTransfer.locator('#importNamedStylePresetsFile');
  await styleInput.setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...styleExport,kind:'youfreely-named-property-group-presets'}))});
  await styleLibrary.locator('#namedStylePresetStatus').filter({hasText:'nem tartalmaz támogatott'}).waitFor();
  await styleInput.setInputFiles({name:'duplicate.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(styleExport))});await styleLibrary.locator('#namedStylePresetStatus').filter({hasText:'Már létezik'}).waitFor();
  assert.equal(await styleTransfer.locator('#applyNamedStylePresetsImport').isDisabled(),true);
  await styleInput.setInputFiles({name:'external.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(externalStyle))});
  await styleTransfer.locator('#namedStylePresetImportPreview').filter({hasText:'Importált megjelenés'}).waitFor();
  assert.equal(styleWrites.length,1);await styleTransfer.locator('#applyNamedStylePresetsImport').click();
  await styleLibrary.locator('#namedStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();assert.equal(stylePresets.length,2);assert.notEqual(stylePresets[1].id,'style-external');assert.equal(stylePresets[1].label,'Importált megjelenés');
  tab.once('dialog',d=>d.accept());await styleLibrary.locator('#deleteNamedStylePreset').click();
  await styleLibrary.locator('#namedStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();assert.deepEqual(stylePresets,styleExport.items);
  const transfer=library.locator('#namedPropertyPresetTransfer');await transfer.locator(':scope > summary').click();
  const download=tab.waitForEvent('download');await transfer.locator('#exportNamedPropertyPresets').click();
  const savedFile=await download;
  assert.equal(savedFile.suggestedFilename(),'youfreely-tulajdonsagmintak.json');
  const exported=JSON.parse(await readFile(await savedFile.path(),'utf8'));
  assert.equal(exported.kind,'youfreely-named-property-group-presets');
  assert.deepEqual(exported.items,namedPresets);
  const external={...exported,items:[{...exported.items[0],id:'property-external',label:'Importált címsor'}]};
  const inputFile=transfer.locator('#importNamedPropertyPresetsFile');
  await inputFile.setInputFiles({name:'too-long.json',mimeType:'application/json',buffer:Buffer.alloc(6600,32)});
  await library.locator('#namedPropertyGroupPresetStatus').filter({hasText:'túl hosszú'}).waitFor();
  assert.equal(presetWrites.length,1);
  await inputFile.setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"kind":"wrong"}')});
  await library.locator('#namedPropertyGroupPresetStatus').filter({hasText:'nem tartalmaz támogatott'}).waitFor();
  assert.equal(presetWrites.length,1);
  await inputFile.setInputFiles({name:'duplicate.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))});
  await library.locator('#namedPropertyGroupPresetStatus').filter({hasText:'Már létezik'}).waitFor();
  assert.equal(await transfer.locator('#applyNamedPropertyPresetsImport').isDisabled(),true);
  await inputFile.setInputFiles({name:'external.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(external))});
  await transfer.locator('#namedPropertyPresetImportPreview').filter({hasText:'Importált címsor'}).waitFor();
  assert.equal(presetWrites.length,1,'preview must not write account preferences');
  await transfer.locator('#applyNamedPropertyPresetsImport').click();
  await library.locator('#namedPropertyGroupPresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  assert.equal(namedPresets.length,2);assert.equal(namedPresets[1].label,'Importált címsor');assert.notEqual(namedPresets[1].id,'property-external');
  tab.once('dialog',dialog=>dialog.accept());await library.locator('#deleteNamedPropertyGroupPreset').click();
  await library.locator('#namedPropertyGroupPresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  assert.equal(namedPresets.length,1);assert.equal(namedPresets[0].label,'Saját 22-es címsor');
  assert.equal(posts.length,0);


  await tab.locator(`.node[data-node-id="${targetId}"]`).click();
  const actual=(id,property)=>tab.locator(`.node[data-node-id="${id}"]`).evaluate((el,key)=>getComputedStyle(el)[key],property);
  const targetBg=await actual(targetId,'backgroundColor'),targetWidth=await actual(targetId,'width'),targetBefore=await actual(targetId,'fontSize');
  const targetPad=await actual(targetId,'paddingTop'),targetBorder=await actual(targetId,'borderWidth');
  if(!await styleLibrary.evaluate(el=>el.open))await styleLibrary.locator(':scope > summary').click();
  const styleDiff=styleLibrary.locator('#namedStylePresetPatchPreview');await styleDiff.locator(':scope > summary').click();
  assert.match(await styleDiff.locator('[data-preview-property-id="typography.fontSize"]').textContent(),/22px/);
  assert.match(await styleDiff.locator('[data-preview-property-id="background.color"]').textContent(),/#284e72/i);
  assert.equal(await styleDiff.locator('[data-preview-property-id="size.width"]').count(),0);
  await styleLibrary.locator('#applyNamedStylePreset').click();
  assert.equal(await actual(targetId,'fontSize'),'22px');assert.equal(await actual(targetId,'backgroundColor'),'rgb(40, 78, 114)');assert.equal(await actual(targetId,'borderWidth'),'2px');
  assert.equal(await actual(targetId,'width'),targetWidth);assert.equal(await actual(targetId,'paddingTop'),targetPad);
  await tab.locator('#undo').click();assert.equal(await actual(targetId,'fontSize'),targetBefore);assert.equal(await actual(targetId,'backgroundColor'),targetBg);assert.equal(await actual(targetId,'borderWidth'),targetBorder);
  await tab.locator('#redo').click();assert.equal(await actual(targetId,'backgroundColor'),'rgb(40, 78, 114)');await tab.locator('#undo').click();
  assert.equal(styleWrites.length,3);assert.equal(posts.length,0);
  const beforeAll={};
  for(const scope of ['desktop','tablet','mobile']){
   await tab.locator('.canvas-device-btn[data-device="'+scope+'"]').click();beforeAll[scope]={font:await actual(targetId,'fontSize'),color:await actual(targetId,'backgroundColor'),width:await actual(targetId,'width')};
  }
  const allScopes=styleLibrary.locator('#namedStylePresetAllScopes');
  const allReceipt=await allScopes.evaluate(el=>{el.open=true;return el.querySelector('#namedStyleAllScopesStatus').textContent});
  assert.match(allReceipt,/3 töréspont/,'all-scope target preview is ready before the native toggle event');
  await allScopes.locator('#namedStyleAllScopesStatus').filter({hasText:'3 töréspont'}).waitFor();
  assert.equal(await allScopes.locator(':scope > section').count(),3);
  tab.once('dialog',d=>d.dismiss());await allScopes.locator('#applyNamedStylePresetAllScopes').click();assert.equal(await actual(targetId,'fontSize'),beforeAll.mobile.font);
  tab.once('dialog',d=>d.accept());await allScopes.locator('#applyNamedStylePresetAllScopes').click();
  for(const scope of ['desktop','tablet','mobile']){
   await tab.locator('.canvas-device-btn[data-device="'+scope+'"]').click();assert.equal(await actual(targetId,'fontSize'),'22px');assert.equal(await actual(targetId,'backgroundColor'),'rgb(40, 78, 114)');assert.equal(await actual(targetId,'width'),beforeAll[scope].width);
  }
  await tab.locator('#undo').click();
  for(const scope of ['desktop','tablet','mobile']){
   await tab.locator('.canvas-device-btn[data-device="'+scope+'"]').click();assert.equal(await actual(targetId,'fontSize'),beforeAll[scope].font);assert.equal(await actual(targetId,'backgroundColor'),beforeAll[scope].color);
  }
  assert.equal(styleWrites.length,3);assert.equal(posts.length,0);
  if(await allScopes.evaluate(el=>el.open))await allScopes.locator(':scope > summary').click();
  if(!await responsiveLibrary.evaluate(el=>el.open))await responsiveLibrary.locator(':scope > summary').click();
  await responsiveLibrary.locator('#responsiveStyleTargetStatus').filter({hasText:'3 cél töréspont'}).waitFor();
  const responsivePreview=responsiveLibrary.locator('#responsiveStyleTargetPreview');await responsivePreview.locator(':scope > summary').click();assert.equal(await responsivePreview.locator(':scope > section').count(),3);
  tab.once('dialog',d=>d.dismiss());await responsiveLibrary.locator('#applyNamedResponsiveStylePreset').click();assert.equal(await actual(targetId,'fontSize'),beforeAll.mobile.font);
  const recentWrite=tab.waitForResponse(r=>r.request().method()==='PUT'&&r.url().includes('/api/admin/editor/preferences')&&Object.hasOwn(r.request().postDataJSON(),'namedPresetRecentIds'));
  tab.once('dialog',d=>d.accept());await responsiveLibrary.locator('#applyNamedResponsiveStylePreset').click();
  assert.equal((await recentWrite).status(),200);assert.equal(presetRecents[0],responsiveStylePresets[0].id);
  for(const scope of ['desktop','tablet','mobile']){
   await tab.locator('.canvas-device-btn[data-device="'+scope+'"]').click();assert.equal(await actual(targetId,'fontSize'),scope==='mobile'?'22px':'30px');assert.equal(await actual(targetId,'backgroundColor'),scope==='mobile'?'rgb(40, 78, 114)':'rgb(25, 55, 91)');assert.equal(await actual(targetId,'width'),beforeAll[scope].width);
  }
  await tab.locator('#undo').click();
  for(const scope of ['desktop','tablet','mobile']){await tab.locator('.canvas-device-btn[data-device="'+scope+'"]').click();assert.equal(await actual(targetId,'fontSize'),beforeAll[scope].font);assert.equal(await actual(targetId,'backgroundColor'),beforeAll[scope].color)}
  assert.equal(responsiveStyleWrites.length,3);assert.equal(posts.length,0);
  if(await responsiveLibrary.evaluate(el=>el.open))await responsiveLibrary.locator(':scope > summary').click();
  await tab.setViewportSize({width:390,height:844});
  if(!await styleLibrary.isVisible())await tab.locator('#openInspector').click();
  if(!await styleLibrary.evaluate(el=>el.open))await styleLibrary.locator(':scope > summary').click();
  if(!await allScopes.evaluate(el=>el.open))await allScopes.locator(':scope > summary').click();
  for(const control of ['#stylePresetLibrarySelect','#stylePresetLibraryName','#applyNamedStylePreset','#applyNamedStylePresetAllScopes']){
   const targetControl=styleLibrary.locator(control);await targetControl.waitFor({state:'visible'});const box=await targetControl.boundingBox();assert.ok(box&&box.height>=44&&box.x>=0&&box.x+box.width<=391,control+' style preset touch target fits mobile');
  }
  if(!await responsiveLibrary.evaluate(el=>el.open)){
   const immediate=await responsiveLibrary.evaluate(el=>{const select=el.querySelector('#responsiveStylePresetLibrarySelect');select.dataset.mobileDisclosureIdentity='kept';el.querySelector(':scope > summary').click();return {open:el.open,receipt:el.querySelector('#responsiveStyleTargetStatus').textContent,height:select.getBoundingClientRect().height}});
   assert.equal(immediate.open,true);assert.match(immediate.receipt,/3 cél töréspont/);assert.ok(immediate.height>=44);
   await responsiveLibrary.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));assert.equal(await responsiveLibrary.locator('#responsiveStylePresetLibrarySelect').getAttribute('data-mobile-disclosure-identity'),'kept');
  }
  for(const control of ['#responsiveStylePresetLibrarySelect','#responsiveStylePresetLibraryName','#applyNamedResponsiveStylePreset']){
   const targetControl=responsiveLibrary.locator(control);await targetControl.waitFor({state:'visible'});const box=await targetControl.boundingBox();assert.ok(box&&box.height>=44&&box.x>=0&&box.x+box.width<=391,control+' responsive style touch target fits mobile');
  }
  if(await responsiveLibrary.evaluate(el=>el.open))await responsiveLibrary.locator(':scope > summary').click();
  if(!await catalog.evaluate(el=>el.open))await catalog.locator(':scope > summary').click();
  for(const control of ['#namedPresetCatalogSearch','.named-preset-catalog-jump','.named-preset-catalog-favorite']){const field=catalog.locator(control).first();await field.waitFor({state:'visible'});const box=await field.boundingBox();assert.ok(box&&box.height>=44&&box.x>=0&&box.x+box.width<=391,control+' catalog touch control fits mobile');}
  if(await catalog.evaluate(el=>el.open))await catalog.locator(':scope > summary').click();
  await tab.setViewportSize({width:1366,height:900});
  assert.equal(await groupClip.locator('#inspectorGroupPasteButton').isEnabled(),true);
  const clipDiff=groupClip.locator('#inspectorGroupPatchPreview');await clipDiff.locator(':scope > summary').click();
  assert.match(await clipDiff.locator('[data-preview-property-id="typography.fontSize"]').textContent(),/22px.*Új saját érték/);
  assert.equal(await clipDiff.locator('[data-preview-property-id="background.color"]').count(),0);
  await groupClip.locator('#inspectorGroupPasteButton').click();
  assert.equal(await actual(targetId,'fontSize'),'22px');
  assert.equal(await actual(targetId,'fontWeight'),'700');
  assert.equal(await actual(targetId,'backgroundColor'),targetBg);
  assert.equal(await actual(targetId,'width'),targetWidth);
  await tab.locator('#undo').click();
  assert.equal(await actual(targetId,'fontSize'),targetBefore);
  const namedDiff=library.locator('#namedPropertyPresetPatchPreview');await namedDiff.locator(':scope > summary').click();
  assert.match(await namedDiff.locator('[data-preview-property-id="typography.fontSize"]').textContent(),/22px/);
  assert.equal(await namedDiff.locator('[data-preview-property-id="background.color"]').count(),0);
  await library.locator('#applyNamedPropertyGroupPreset').click();
  assert.equal(await actual(targetId,'fontSize'),'22px');assert.equal(await actual(targetId,'backgroundColor'),targetBg);
  await tab.locator('#undo').click();assert.equal(await actual(targetId,'fontSize'),targetBefore);
  await tab.locator('#redo').click();
  assert.equal(await actual(targetId,'fontSize'),'22px');
  await tab.locator('#undo').click();
  await tab.locator('.canvas-device-btn[data-device="desktop"]').click();
  const desktopBefore=await actual(targetId,'fontSize');
  assert.match(await groupClip.locator('#inspectorGroupCopyReceipt').textContent(),/cél: Asztali/);
  await groupClip.locator('#inspectorGroupPasteButton').click();
  assert.equal(await actual(targetId,'fontSize'),'22px');
  await tab.locator('#undo').click();
  assert.equal(await actual(targetId,'fontSize'),desktopBefore);
  const sourceDesktopBefore=await actual(sourceId,'fontSize');
  await tab.locator(`.node[data-node-id="${sourceId}"]`).click();
  await tab.locator(`.node[data-node-id="${targetId}"]`).click({modifiers:['Control']});
  const groupBatch=tab.locator('#inspectorGroupPasteMultiple');
  assert.equal(await groupBatch.isEnabled(),true);
  await groupBatch.click();
  assert.equal(await actual(sourceId,'fontSize'),'22px');assert.equal(await actual(targetId,'fontSize'),'22px');
  await tab.locator('#undo').click();
  assert.equal(await actual(sourceId,'fontSize'),sourceDesktopBefore);assert.equal(await actual(targetId,'fontSize'),desktopBefore);
  const presetMulti=tab.locator('#inspectorNamedPropertyMultiApply');
  await presetMulti.locator(':scope > summary').click();
  assert.match(await presetMulti.locator('#namedPropertyPresetMultiStatus').textContent(),/2\/2 alkalmazható elem/);
  const multiPreview=presetMulti.locator('#namedPropertyPresetMultiPreview');await multiPreview.locator(':scope > summary').click();
  assert.equal(await multiPreview.locator(':scope > section').count(),2);
  assert.equal(await presetMulti.locator('#applyNamedPropertyPresetMultiple').isEnabled(),true);
  const presetWriteCount=presetWrites.length;
  await presetMulti.locator('#applyNamedPropertyPresetMultiple').click();
  assert.equal(await actual(sourceId,'fontSize'),'22px');assert.equal(await actual(targetId,'fontSize'),'22px');
  await tab.locator('#undo').click();
  assert.equal(await actual(sourceId,'fontSize'),sourceDesktopBefore);assert.equal(await actual(targetId,'fontSize'),desktopBefore);
  assert.equal(presetWrites.length,presetWriteCount,'applying a personal preset must not write preference library');
  const styleMulti=tab.locator('#inspectorNamedStyleMultiApply');
  const synchronousReceipt=await styleMulti.evaluate(el=>{el.open=true;return el.querySelector('#namedStylePresetMultiStatus').textContent});
  assert.match(synchronousReceipt,/2\/2 alkalmazható elem/,'opening the native disclosure is synchronously ready, even before toggle event');
  await styleMulti.locator('#namedStylePresetMultiStatus').filter({hasText:'2/2 alkalmazható elem'}).waitFor();
  assert.match(await styleMulti.locator('#namedStylePresetMultiStatus').textContent(),/2\/2 alkalmazható elem/);
  const styleMultiPreview=styleMulti.locator('#namedStylePresetMultiPreview');await styleMultiPreview.locator(':scope > summary').click();
  assert.equal(await styleMultiPreview.locator(':scope > section').count(),2);
  const sourceDesktopBg=await actual(sourceId,'backgroundColor'),targetDesktopBg=await actual(targetId,'backgroundColor'),sourceDesktopWidth=await actual(sourceId,'width'),targetDesktopWidth=await actual(targetId,'width');
  await styleMulti.locator('#applyNamedStylePresetMultiple').click();
  assert.equal(await actual(sourceId,'fontSize'),'22px');assert.equal(await actual(targetId,'fontSize'),'22px');assert.equal(await actual(sourceId,'backgroundColor'),'rgb(40, 78, 114)');assert.equal(await actual(targetId,'backgroundColor'),'rgb(40, 78, 114)');
  assert.equal(await actual(sourceId,'width'),sourceDesktopWidth);assert.equal(await actual(targetId,'width'),targetDesktopWidth);
  await tab.locator('#undo').click();assert.equal(await actual(sourceId,'fontSize'),sourceDesktopBefore);assert.equal(await actual(targetId,'fontSize'),desktopBefore);assert.equal(await actual(sourceId,'backgroundColor'),sourceDesktopBg);assert.equal(await actual(targetId,'backgroundColor'),targetDesktopBg);assert.equal(styleWrites.length,3);
  const responsiveMulti=tab.locator('#inspectorNamedResponsiveStyleMultiApply');
  const multiReadiness=await responsiveMulti.evaluate(el=>{el.open=true;return el.querySelector('#namedResponsiveStyleMultiStatus').textContent});assert.match(multiReadiness,/2\/2 alkalmazható elem/);
  await responsiveMulti.locator('#namedResponsiveStyleMultiSelect').selectOption(responsiveStylePresets[0].id);
  const responsiveMultiPreview=responsiveMulti.locator('#namedResponsiveStyleMultiPreview');await responsiveMultiPreview.locator(':scope > summary').click();assert.equal(await responsiveMultiPreview.locator('[data-target-node]').count(),2);const responsiveDetail=responsiveMultiPreview.locator('[data-target-node]').first();const responsiveScopeRead=await responsiveDetail.evaluate(el=>{const before=el.querySelectorAll('[data-preview-property-id]').length;el.querySelector(':scope > summary').click();return {before,open:el.open,scopes:el.querySelectorAll(':scope > section').length,fields:el.querySelectorAll('[data-preview-property-id]').length}});assert.equal(responsiveScopeRead.before,0,'field rows remain lazy before user opens target');assert.equal(responsiveScopeRead.open,true);assert.equal(responsiveScopeRead.scopes,3);assert.ok(responsiveScopeRead.fields>0,'field diff is ready within the native click task');
  const ownBefore={};for(const device of ['desktop','tablet','mobile']){await tab.locator('.canvas-device-btn[data-device="'+device+'"]').click();ownBefore[device]=await Promise.all([sourceId,targetId].map(async id=>[await actual(id,'fontSize'),await actual(id,'backgroundColor'),await actual(id,'width')]))}
  const multiResponsiveApply=responsiveMulti.locator('#applyNamedResponsiveStylePresetMultiple');tab.once('dialog',d=>d.dismiss());await multiResponsiveApply.click();assert.equal(await actual(targetId,'fontSize'),ownBefore.mobile[1][0]);
  tab.once('dialog',d=>d.accept());await multiResponsiveApply.click();
  for(const device of ['desktop','tablet','mobile']){await tab.locator('.canvas-device-btn[data-device="'+device+'"]').click();for(const [i,id] of [sourceId,targetId].entries()){assert.equal(await actual(id,'fontSize'),device==='mobile'?'22px':'30px');assert.equal(await actual(id,'backgroundColor'),device==='mobile'?'rgb(40, 78, 114)':'rgb(25, 55, 91)');assert.equal(await actual(id,'width'),ownBefore[device][i][2])}}
  await tab.locator('#undo').click();for(const device of ['desktop','tablet','mobile']){await tab.locator('.canvas-device-btn[data-device="'+device+'"]').click();for(const [i,id] of [sourceId,targetId].entries()){assert.equal(await actual(id,'fontSize'),ownBefore[device][i][0]);assert.equal(await actual(id,'backgroundColor'),ownBefore[device][i][1])}}
  assert.equal(posts.length,0);assert.equal(responsiveStyleWrites.length,3);await tab.locator('.canvas-device-btn[data-device="desktop"]').click();
  await tab.setViewportSize({width:390,height:844});
  if(!await presetMulti.isVisible())await tab.locator('#openInspector').click();
  if(!await presetMulti.evaluate(el=>el.open))await presetMulti.locator(':scope > summary').click();
  for(const control of ['#propertyPresetMultiSelect','#applyNamedPropertyPresetMultiple']){
   const targetControl=tab.locator(control);await targetControl.waitFor({state:'visible'});const box=await targetControl.boundingBox();assert.ok(box&&box.height>=44&&box.x>=0&&box.x+box.width<=391,control+' multi-preset touch target fits mobile');
  }
  if(!await styleMulti.evaluate(el=>el.open))await styleMulti.locator(':scope > summary').click();
  for(const control of ['#stylePresetMultiSelect','#applyNamedStylePresetMultiple']){const targetControl=styleMulti.locator(control);await targetControl.waitFor({state:'visible'});const box=await targetControl.boundingBox();assert.ok(box&&box.height>=44&&box.x>=0&&box.x+box.width<=391,control+' style multi touch target fits mobile');}
  if(!await responsiveMulti.evaluate(el=>el.open))await responsiveMulti.locator(':scope > summary').click();
  for(const control of ['#namedResponsiveStyleMultiSelect','#applyNamedResponsiveStylePresetMultiple']){const field=responsiveMulti.locator(control);await field.waitFor({state:'visible'});const box=await field.boundingBox();assert.ok(box&&box.height>=44&&box.x>=0&&box.x+box.width<=391,control+' multi responsive touch size');}
  await tab.setViewportSize({width:1366,height:900});

  // Incompatible/locked target must disable the whole batch, not partially
  // change another selected element behind the user's back.
  await tab.locator('.rail-btn[data-tab="layers"]').click();
  const targetRow=tab.locator(`#layersTree .layer-row[data-node-id="${targetId}"]`),sourceRow=tab.locator(`#layersTree .layer-row[data-node-id="${sourceId}"]`);
  await targetRow.click();await tab.locator('.inspector-lock-toggle').check();
  const lockedAll=tab.locator('#namedStylePresetAllScopes');
  if(!await styleLibrary.evaluate(el=>el.open))await styleLibrary.locator(':scope > summary').click();
  if(!await lockedAll.evaluate(el=>el.open))await lockedAll.locator(':scope > summary').click();
  assert.equal(await lockedAll.locator('#applyNamedStylePresetAllScopes').isDisabled(),true);
  if(await lockedAll.evaluate(el=>el.open))await lockedAll.locator(':scope > summary').click();
  if(!await responsiveLibrary.evaluate(el=>el.open))await responsiveLibrary.locator(':scope > summary').click();
  await responsiveLibrary.locator('#responsiveStyleTargetStatus').filter({hasText:'Zárolt vagy csak olvasható'}).waitFor();
  assert.equal(await responsiveLibrary.locator('#applyNamedResponsiveStylePreset').isDisabled(),true);
  if(await responsiveLibrary.evaluate(el=>el.open))await responsiveLibrary.locator(':scope > summary').click();
  await sourceRow.click();await targetRow.click({modifiers:['Control']});
  const lockedMulti=tab.locator('#inspectorNamedPropertyMultiApply');
  if(!await lockedMulti.evaluate(el=>el.open))await lockedMulti.locator(':scope > summary').click();
  assert.match(await lockedMulti.locator('#namedPropertyPresetMultiStatus').textContent(),/1\/2 alkalmazható elem/);
  assert.equal(await lockedMulti.locator('#applyNamedPropertyPresetMultiple').isDisabled(),true);
  const lockedStyleMulti=tab.locator('#inspectorNamedStyleMultiApply');if(!await lockedStyleMulti.evaluate(el=>el.open))await lockedStyleMulti.locator(':scope > summary').click();
  assert.match(await lockedStyleMulti.locator('#namedStylePresetMultiStatus').textContent(),/1\/2 alkalmazható elem/);assert.equal(await lockedStyleMulti.locator('#applyNamedStylePresetMultiple').isDisabled(),true);
  assert.match(await responsiveMulti.locator('#namedResponsiveStyleMultiStatus').textContent(),/1\/2 alkalmazható elem/);assert.equal(await responsiveMulti.locator('#applyNamedResponsiveStylePresetMultiple').isDisabled(),true);
  assert.equal(await actual(sourceId,'fontSize'),sourceDesktopBefore);assert.equal(await actual(targetId,'fontSize'),desktopBefore);
  await tab.locator('#undo').click();
  await sourceRow.click();await targetRow.click({modifiers:['Control']});
  assert.equal(await lockedMulti.locator('#applyNamedPropertyPresetMultiple').isEnabled(),true);

  assert.equal(posts.length,0,'clipboard only changes draft until explicit Save');
  await tab.locator('.canvas-device-btn[data-device="mobile"]').click();
  await tab.locator('.rail-btn[data-tab="layers"]').click();
  await tab.locator(`#layersTree .layer-row[data-node-id="${sourceId}"]`).click({modifiers:[]});
  assert.equal(await tab.locator('.multi-inspector').count(),0,'layer navigation restores a single selection after batch Undo');
  await tab.getByRole('button',{name:'Megjelenés másolása'}).click();
  assert.match(await tab.locator('#saveStatus').textContent(),/Megjelenés másolva/);
  await tab.locator(`.node[data-node-id="${targetId}"]`).click();
  const paste=tab.getByRole('button',{name:'Másolt stílus alkalmazása'});
  assert.equal(await paste.isEnabled(),true);
  assert.equal(await paste.getAttribute('data-inspector-command'),'style.snapshot.apply');
  const pasteKeys=JSON.parse(await paste.getAttribute('data-inspector-keys'));
  assert.ok(pasteKeys.includes('style.backgroundColor'));
  assert.ok(pasteKeys.includes('responsive.mobile.fontSize'));
  assert.equal(pasteKeys.includes('style.width'),false,'appearance paste does not target geometry');
  await paste.click();
  const readNode=async(id,key)=>tab.locator(`.node[data-node-id="${id}"]`).evaluate((el,property)=>getComputedStyle(el)[property],key);
  assert.equal(await readNode(targetId,'backgroundColor'),'rgb(40, 78, 114)');
  assert.equal(await readNode(targetId,'paddingTop'),'12px');
  assert.equal(await readNode(targetId,'paddingLeft'),'20px');
  assert.equal(await readNode(targetId,'borderWidth'),'2px');
  assert.equal(await readNode(targetId,'borderStyle'),'solid');
  assert.equal(await readNode(targetId,'borderColor'),'rgb(170, 187, 204)');
  assert.equal(await readNode(targetId,'borderRadius'),'14px');
  assert.equal(await readNode(targetId,'boxShadow'),'rgba(0, 0, 0, 0.2) 0px 2px 8px 0px');
  assert.equal(await readNode(targetId,'fontSize'),'22px');
  assert.equal(await readNode(targetId,'fontWeight'),'700');
  assert.equal(await readNode(targetId,'textTransform'),'uppercase');
  assert.equal(await readNode(targetId,'width'),'360px','copying appearance must preserve the target element geometry');

  await tab.locator('#undo').click();
  assert.notEqual(await readNode(targetId,'backgroundColor'),'rgb(40, 78, 114)');
  await tab.locator('#redo').click();
  assert.equal(await readNode(targetId,'backgroundColor'),'rgb(40, 78, 114)');
  await tab.setViewportSize({width:390,height:844});
  const actionBounds=await tab.locator('.style-copy-actions button').evaluateAll(buttons=>buttons.map(button=>{const rect=button.getBoundingClientRect();return {left:rect.left,right:rect.right,width:rect.width,height:rect.height}}));
  assert.equal(actionBounds.length,2);
  const groupDetails=tab.locator('#inspectorGroupCopy');
  if(!await groupDetails.evaluate(el=>el.open))await groupDetails.locator(':scope > summary').click();
  for(const control of ['#inspectorGroupCopySelect','#inspectorGroupCopyButton','#inspectorGroupPasteButton']){
   const targetControl=tab.locator(control);await targetControl.waitFor({state:'visible'});const box=await targetControl.boundingBox();assert.ok(box&&box.height>=44&&box.x>=0&&box.x+box.width<=391,control+' touch target remains within Inspector');
  }

  assert.ok(actionBounds.every(rect=>rect.width>=40&&rect.height>=44&&rect.left>=0&&rect.right<=390),'style actions must remain readable and tappable in the mobile Inspector');
  const mobileLibrary=tab.locator('#inspectorNamedPropertyPresets');if(!await mobileLibrary.evaluate(el=>el.open))await mobileLibrary.locator(':scope > summary').click();
  const mobileTransfer=mobileLibrary.locator('#namedPropertyPresetTransfer');if(!await mobileTransfer.evaluate(el=>el.open))await mobileTransfer.locator(':scope > summary').click();
  for(const control of ['#replaceNamedPropertyGroupPreset','#exportNamedPropertyPresets','#importNamedPropertyPresetsFile','#applyNamedPropertyPresetsImport','#cancelNamedPropertyPresetsImport']){
   const targetControl=tab.locator(control);await targetControl.waitFor({state:'visible'});const box=await targetControl.boundingBox();assert.ok(box&&box.height>=44&&box.x>=0&&box.x+box.width<=391,control+' portable preset control fits mobile');
  }
  await tab.setViewportSize({width:1366,height:900});
  await tab.locator('#save').click();
  await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(posts.at(-1).publish,false);
  assert.equal(published,null,'draft Save must not publish copied styles');

  await tab.reload();
  await tab.locator(`.node[data-node-id="${targetId}"]`).waitFor();
  await tab.locator(`.node[data-node-id="${targetId}"]`).click();
  if(!await tab.locator('#inspectorTabDesign').isVisible())await tab.locator('#openInspector').click();
  const recoveredGroup=tab.locator('#inspectorGroupCopy');if(!await recoveredGroup.evaluate(el=>el.open))await recoveredGroup.locator(':scope > summary').click();
  const recoveredLibrary=tab.locator('#inspectorNamedPropertyPresets');if(!await recoveredLibrary.evaluate(el=>el.open))await recoveredLibrary.locator(':scope > summary').click();
  await recoveredLibrary.locator('#propertyPresetLibrarySelect option').filter({hasText:'Saját 22-es címsor'}).waitFor({state:'attached'});
  const recoveredStyle=tab.locator('#inspectorNamedStylePresets');
  if(!await recoveredStyle.evaluate(el=>el.open))await recoveredStyle.locator(':scope > summary').click();
  await recoveredStyle.locator('#stylePresetLibrarySelect option').filter({hasText:'Mobil sötét megjelenés'}).waitFor({state:'attached'});
  const originalStyleId=stylePresets[0].id;
  const recoveredResponsive=tab.locator('#inspectorNamedResponsiveStylePresets');if(!await recoveredResponsive.evaluate(el=>el.open))await recoveredResponsive.locator(':scope > summary').click();
  await recoveredResponsive.locator('#responsiveStylePresetLibrarySelect option').filter({hasText:'Eltérő asztali és mobil'}).waitFor({state:'attached'});
  const originalResponsiveId=responsiveStylePresets[0].id;
  const recoveredCatalog=tab.locator('#inspectorNamedPresetCatalog');if(!await recoveredCatalog.evaluate(el=>el.open))await recoveredCatalog.locator(':scope > summary').click();
  await recoveredCatalog.locator('#namedPresetCatalogFavoritesOnly').check();assert.equal(await recoveredCatalog.locator('.named-preset-catalog-row').count(),1);assert.equal(await recoveredCatalog.locator('[data-preset-favorite]').getAttribute('aria-pressed'),'true');
  await recoveredCatalog.locator('#namedPresetCatalogFavoritesOnly').uncheck();await recoveredCatalog.locator('#namedPresetCatalogSort').selectOption('recent');assert.ok(presetRecents.length);assert.equal(await recoveredCatalog.locator('.named-preset-catalog-row').first().getAttribute('data-preset-id'),presetRecents[0]);
  await recoveredCatalog.locator(':scope > summary').click();
  await recoveredResponsive.locator('#responsiveStylePresetLibraryName').fill('Többnézetes másolat');await recoveredResponsive.locator('#duplicateNamedResponsiveStylePreset').click();
  await recoveredResponsive.locator('#responsiveStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();assert.equal(responsiveStylePresets.length,2);
  await recoveredResponsive.locator('#responsiveStylePresetLibraryName').fill('Átnevezett többnézetes');await recoveredResponsive.locator('#renameNamedResponsiveStylePreset').click();
  await recoveredResponsive.locator('#responsiveStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();assert.equal(responsiveStylePresets[1].label,'Átnevezett többnézetes');
  const responsiveCloneId=responsiveStylePresets[1].id;tab.once('dialog',d=>d.accept());await recoveredResponsive.locator('#replaceNamedResponsiveStylePreset').click();
  await recoveredResponsive.locator('#responsiveStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();assert.equal(responsiveStylePresets[1].id,responsiveCloneId);assert.equal(responsiveStylePresets[0].id,originalResponsiveId);
  tab.once('dialog',d=>d.accept());await recoveredResponsive.locator('#deleteNamedResponsiveStylePreset').click();
  await recoveredResponsive.locator('#responsiveStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();assert.equal(responsiveStylePresets.length,1);assert.equal(responsiveStylePresets[0].id,originalResponsiveId);
  const responsiveBeforeConflict=structuredClone(responsiveStylePresets),responsiveBeforeWrites=responsiveStyleWrites.length;responsiveStyleRevision++;
  await recoveredResponsive.locator('#responsiveStylePresetLibraryName').fill('Ütköző többnézetes');await recoveredResponsive.locator('#renameNamedResponsiveStylePreset').click();
  await recoveredResponsive.locator('#responsiveStylePresetStatus').filter({hasText:'Másik munkamenet'}).waitFor();assert.deepEqual(responsiveStylePresets,responsiveBeforeConflict);assert.equal(responsiveStyleWrites.length,responsiveBeforeWrites);assert.equal(await recoveredResponsive.locator('#applyNamedResponsiveStylePreset').isDisabled(),true);
  await recoveredStyle.locator('#stylePresetLibraryName').fill('Sötét másolat');await recoveredStyle.locator('#duplicateNamedStylePreset').click();
  await recoveredStyle.locator('#namedStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();assert.equal(stylePresets.length,2);
  await recoveredStyle.locator('#stylePresetLibraryName').fill('Átnevezett megjelenés');await recoveredStyle.locator('#renameNamedStylePreset').click();
  await recoveredStyle.locator('#namedStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();assert.equal(stylePresets[1].label,'Átnevezett megjelenés');
  const cloneId=stylePresets[1].id;tab.once('dialog',d=>d.accept());await recoveredStyle.locator('#replaceNamedStylePreset').click();
  await recoveredStyle.locator('#namedStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();assert.equal(stylePresets[1].id,cloneId);assert.equal(stylePresets[0].id,originalStyleId);
  tab.once('dialog',d=>d.accept());await recoveredStyle.locator('#deleteNamedStylePreset').click();
  await recoveredStyle.locator('#namedStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();assert.equal(stylePresets.length,1);assert.equal(stylePresets[0].id,originalStyleId);
  const beforeStyleConflict=structuredClone(stylePresets),beforeStyleWriteCount=styleWrites.length;
  styleRevision++; // A second tab changes the account's own library revision.
  await recoveredStyle.locator('#stylePresetLibraryName').fill('Ütköző mentés');await recoveredStyle.locator('#renameNamedStylePreset').click();
  await recoveredStyle.locator('#namedStylePresetStatus').filter({hasText:'Másik munkamenet'}).waitFor();
  assert.deepEqual(stylePresets,beforeStyleConflict);assert.equal(styleWrites.length,beforeStyleWriteCount);assert.equal(await recoveredStyle.locator('#applyNamedStylePreset').isDisabled(),true);
  const beforeReplaceId=namedPresets[0].id,oldFontSize=namedPresets[0].entries.find(entry=>entry.key==='fontSize').value;
  const currentFontSize=await tab.locator(`.node[data-node-id="${targetId}"]`).evaluate(el=>getComputedStyle(el).fontSize);
  tab.once('dialog',dialog=>dialog.accept());
  await recoveredLibrary.locator('#replaceNamedPropertyGroupPreset').click();
  await recoveredLibrary.locator('#namedPropertyGroupPresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  assert.equal(namedPresets[0].id,beforeReplaceId);assert.equal(namedPresets[0].label,'Saját 22-es címsor');
  assert.equal(namedPresets[0].entries.find(entry=>entry.key==='fontSize').value,currentFontSize);
  assert.notEqual(currentFontSize,oldFontSize);

  await recoveredLibrary.locator('#propertyPresetLibraryName').fill('Címsor módosítva');await recoveredLibrary.locator('#renameNamedPropertyGroupPreset').click();
  await recoveredLibrary.locator('#namedPropertyGroupPresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  assert.equal(namedPresets[0].label,'Címsor módosítva');
  await recoveredLibrary.locator('#propertyPresetLibraryName').fill('Címsor másolat');await recoveredLibrary.locator('#duplicateNamedPropertyGroupPreset').click();
  await recoveredLibrary.locator('#namedPropertyGroupPresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  assert.equal(namedPresets.length,2);
  tab.once('dialog',dialog=>dialog.accept());await recoveredLibrary.locator('#deleteNamedPropertyGroupPreset').click();
  await recoveredLibrary.locator('#namedPropertyGroupPresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  assert.equal(namedPresets.length,1);assert.equal(namedPresets[0].label,'Címsor módosítva');
  const finalTransfer=recoveredLibrary.locator('#namedPropertyPresetTransfer');
  if(!await finalTransfer.evaluate(el=>el.open))await finalTransfer.locator(':scope > summary').click();
  const conflictFile={kind:exported.kind,version:1,items:[{...namedPresets[0],id:'property-conflict',label:'Ütköző import'}]};
  await finalTransfer.locator('#importNamedPropertyPresetsFile').setInputFiles({name:'conflict.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(conflictFile))});
  await finalTransfer.locator('#namedPropertyPresetImportPreview').filter({hasText:'Ütköző import'}).waitFor();
  const writesBeforeConflict=presetWrites.length;
  namedRevision+=1; // concurrent same-account update after preview
  await finalTransfer.locator('#applyNamedPropertyPresetsImport').click();
  await recoveredLibrary.locator('#namedPropertyGroupPresetStatus').filter({hasText:'Másik munkamenet módosította'}).waitFor();
  assert.equal(namedPresets[0].label,'Címsor módosítva','stale import must not overwrite the stored preset');assert.equal(presetWrites.length,writesBeforeConflict);assert.equal(namedPresets.length,1);
  assert.equal(await recoveredLibrary.locator('#saveNamedPropertyGroupPreset').isDisabled(),true);


  assert.equal(await readNode(targetId,'backgroundColor'),'rgb(25, 55, 91)');
  assert.equal(await readNode(targetId,'width'),'360px');
  await tab.locator('#publish').click();
  await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Publikálva');
  assert.equal(posts.at(-1).publish,true);

  const publicTab=await browser.newPage({viewport:{width:1366,height:900}});
  await publicTab.goto(`http://127.0.0.1:${server.address().port}/p/test`);
  const publicText=publicTab.locator('.visual-text').filter({hasText:'Szöveg'});
  await publicText.waitFor();
  assert.equal(await publicText.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(25, 55, 91)');
  assert.equal(await publicText.evaluate(el=>getComputedStyle(el).paddingLeft),'20px');
  assert.equal(await publicText.evaluate(el=>getComputedStyle(el).fontSize),'30px');
  await publicTab.setViewportSize({width:390,height:844});
  await publicTab.waitForFunction(()=>getComputedStyle(document.querySelector('.visual-text')).backgroundColor==='rgb(40, 78, 114)');
  assert.equal(await publicText.evaluate(el=>getComputedStyle(el).fontSize),'22px');
  assert.equal(await publicText.evaluate(el=>getComputedStyle(el).paddingLeft),'20px','unmodified mobile spacing inherits the copied desktop value');
  assert.deepEqual(errors,[]);
});
