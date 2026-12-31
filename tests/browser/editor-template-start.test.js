import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright';
import { createDocument, createNode, NODE_TYPES } from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import { createSavedTemplateTransfer,validateSavedTemplateTransfer } from '../../public/editor-v2/core/component-instances.js';
import { assertValidEditorDocument } from '../../public/editor-v2/core/validation.js?v=20261205-public-parity-v1';

test('EDT-041 previews and cancels safely, then creates a remapped draft without publishing', async t => {
  const original = createDocument();
  // The real authenticated Editor route returns this server-verified scope.
  original.siteId = 'site-default';
  const originalId = original.activePageId;
  const originalPage = original.pages[originalId];
  const rootNode = originalPage.nodes[originalPage.rootId];
  const existingTextNode = createNode(NODE_TYPES.TEXT, {
    name: 'Meglévő tartalom', parentId: rootNode.id, props: { text: 'Publikált szöveg' }
  });
  originalPage.nodes[existingTextNode.id] = existingTextNode;
  rootNode.children.push(existingTextNode.id);
  originalPage.slug = 'existing-home'; originalPage.name = 'Meglévő oldal'; originalPage.status = 'published';
  const originalPublishedBytes = JSON.stringify(original);
  const documents = new Map([[originalId, original]]),publishedDocuments=new Map([[originalId,structuredClone(original)]]);
  const pages = new Map([[originalId, { id: originalId, slug: 'existing-home', title: 'Meglévő oldal', revision: 1, isPublished: true, publishedRevisionVersion: 1 }]]);
  const archivedPages=[];
  const pageCreates = [], pageDeletes = [], editorWrites = [], templateWrites = [], templateResponses=[], preferenceWrites=[];
  const editorPageReads=[];let sessionUserId='alice';
  const editorPreferences={templateFavoriteIds:[],recentTemplateIds:[],revisions:{paletteFavoriteTypes:0,templateFavoriteIds:0,recentTemplateIds:0,workspace:0,layerTreeByPage:0}};
  const savedTemplates = new Map(), savedTemplateDocuments = new Map();
  let failArchivedTemplateList=false;
  let blockNextEditorWrite = false, releaseEditorWrite = null, onEditorWriteCaptured = null;
  let blockNextPageCreate = false, releasePageCreate = null, onPageCreateCaptured = null;
  const root = resolve(import.meta.dirname, '../../public');
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const json = (data, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)); };
    if (url.pathname === '/api/auth/session') return json({ok:true,data:{authenticated:true,user:{id:sessionUserId}}});
    if(url.pathname==='/api/admin/editor/preferences'&&req.method==='GET')return json({ok:true,data:structuredClone(editorPreferences)});
    if(url.pathname==='/api/admin/editor/preferences'&&req.method==='PUT'){
      let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);preferenceWrites.push(body);
      if(body.ownerUserId!=='alice')return json({ok:false,error:{code:'PREFERENCES_OWNER_CHANGED'}},409);
      for(const field of ['templateFavoriteIds','recentTemplateIds'])if(Object.hasOwn(body,field)){
        if(body.baseRevisions?.[field]!==editorPreferences.revisions[field])return json({ok:false,error:{code:'PREFERENCES_CONFLICT'},data:{revisions:editorPreferences.revisions}},409);
        editorPreferences[field]=body[field];editorPreferences.revisions[field]++;
      }
      return json({ok:true,data:structuredClone(editorPreferences)});
    }
    if (url.pathname === '/api/admin/editor-templates' && req.method === 'GET') {
      if(url.searchParams.get('expectedOwnerId')!=='alice'||url.searchParams.get('expectedSiteId')!=='site-default')return json({ok:false,error:{code:'SITE_ACCESS_DENIED',message:'wrong scope'}},403);
      const id=url.searchParams.get('id');
      if(id){const item=savedTemplates.get(id),document=savedTemplateDocuments.get(id);if(item&&document&&url.searchParams.get('export')==='1'){const transferScope=url.searchParams.get('portable')==='1'?'portable':'site';return json({ok:true,data:{id,siteId:item.siteId,revision:item.revision,transferScope,manifest:createSavedTemplateTransfer({...item,document},'site-default',transferScope)}})}return item&&document?json({ok:true,data:{...item,document}}):json({ok:false,error:{code:'TEMPLATE_NOT_FOUND',message:'not found'}},404)}
      const archived=url.searchParams.get('archived')==='1';if(archived&&failArchivedTemplateList)return json({ok:false,error:{code:'TEMPORARY_UNAVAILABLE',message:'Az archív sablonok most nem érhetők el.'}},503);return json({ok:true,data:{items:[...savedTemplates.values()].filter(item=>Boolean(item.archivedAt)===archived)}});
    }
    if (url.pathname === '/api/admin/editor-templates' && req.method === 'POST') {
      let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);templateWrites.push(body);
      if(body.expectedOwnerId!=='alice'||body.expectedSiteId!=='site-default')return json({ok:false,error:{code:'SITE_ACCESS_DENIED'}},403);
      if(body.action==='import'){
        const manifest=validateSavedTemplateTransfer(body.manifest,'site-default');if(manifest.transferScope==='portable')manifest.document.siteId='site-default';const id=body.manifest.transferScope==='portable'?'f40b20e1-dced-4914-ba59-d336257b29ed':'e21b20e1-dced-4914-ba59-d336257b29ed',now=new Date().toISOString();
        const item={id,siteId:'site-default',visibilityScope:'user',name:body.name,description:manifest.description,category:manifest.category,templateVersion:1,revision:1,schemaVersion:1,createdAt:now,updatedAt:now,archivedAt:null};
        savedTemplates.set(id,item);savedTemplateDocuments.set(id,manifest.document);return json({ok:true,data:item});
      }
      if(body.action!=='create'){
        const item=savedTemplates.get(body.id);if(!item)return json({ok:false,error:{code:'TEMPLATE_NOT_FOUND'}},404);
        if(item.revision!==body.expectedRevision)return json({ok:false,error:{code:'TEMPLATE_REVISION_CONFLICT',message:'stale'}},409);
        if(body.action==='duplicate'||body.action==='share'){
          if(body.action==='share'&&item.visibilityScope!=='user')return json({ok:false,error:{code:'TEMPLATE_SOURCE_NOT_PRIVATE'}},409);
          const id=body.action==='share'?'fe4dbfa2-31cc-485a-a012-4db52a22a450':'c82d64c6-595f-4d7b-b1b3-5fc08a7b0ce7',now=new Date().toISOString();
          const copy={...item,id,visibilityScope:body.action==='share'?'site':'user',name:body.name,templateVersion:1,revision:1,createdAt:now,updatedAt:now,archivedAt:null};
          savedTemplates.set(id,copy);savedTemplateDocuments.set(id,structuredClone(savedTemplateDocuments.get(item.id)));
          const response={ok:true,data:{id,sourceId:item.id,siteId:copy.siteId,visibilityScope:copy.visibilityScope,name:copy.name,description:copy.description,category:copy.category,templateVersion:1,revision:1,schemaVersion:copy.schemaVersion,createdAt:now,updatedAt:now,archivedAt:null}};templateResponses.push(response.data);return json(response);
        }
        item.revision++;
        if(body.action==='rename')item.name=body.name;
        if(body.action==='metadata'){item.name=body.name;item.description=body.description;item.category=body.category;}
        if(body.action==='archive')item.archivedAt=new Date().toISOString();
        if(body.action==='restore')item.archivedAt=null;
        if(body.action==='update'){
          const source=documents.get(body.sourcePageId);if(!source)return json({ok:false,error:{code:'TEMPLATE_SOURCE_NOT_FOUND'}},404);
          item.templateVersion++;item.schemaVersion=source.schemaVersion;savedTemplateDocuments.set(item.id,structuredClone(source));
        }
        item.updatedAt=new Date().toISOString();return json({ok:true,data:{id:item.id,siteId:item.siteId,name:item.name,description:item.description,category:item.category,visibilityScope:item.visibilityScope,revision:item.revision,templateVersion:item.templateVersion,updatedAt:item.updatedAt,archivedAt:item.archivedAt}});
      }
      const source=documents.get(body.sourcePageId);if(!source)return json({ok:false,error:{code:'TEMPLATE_SOURCE_NOT_FOUND'}},404);
      const id='a4bf0e8a-b2d0-41fb-b3d4-0b2f3dd093e3',item={id,siteId:'site-default',visibilityScope:body.visibilityScope,name:body.name,description:body.description,category:body.category,templateVersion:1,revision:1,schemaVersion:source.schemaVersion,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),archivedAt:null};
      savedTemplates.set(id,item);savedTemplateDocuments.set(id,structuredClone(source));return json({ok:true,data:item});
    }
    if (url.pathname === '/api/admin/pages' && req.method === 'GET') {
      // Intentionally model an intermediary/browser cache that would keep a
      // previously valid page list unless the Editor asks for a fresh read.
      res.setHeader('cache-control', 'public, max-age=3600');
      return json({ ok: true, data: url.searchParams.get('archived') === '1' ? archivedPages : [...pages.values()] });
    }
    if (url.pathname === '/api/admin/pages' && req.method === 'POST') {
      let raw = ''; for await (const chunk of req) raw += chunk;
      const body = JSON.parse(raw); pageCreates.push(body);
      if ([...pages.values()].some(page => page.slug === body.slug)) return json({ ok: false, error: { code: 'SLUG_EXISTS', message: 'Slug already exists' } }, 409);
      if(blockNextPageCreate){blockNextPageCreate=false;await new Promise(resolve=>{releasePageCreate=resolve;onPageCreateCaptured?.()});}
      if(body.expectedOwnerUserId!==sessionUserId)return json({ok:false,error:{code:'EDITOR_ACCOUNT_CHANGED',message:'A fiók a kérés közben megváltozott. Nem történt oldalírás.'}},409);
      assert.doesNotThrow(() => assertValidEditorDocument(body.document));
      const page = body.document.pages[body.id];
      documents.set(body.id, structuredClone(body.document));
      pages.set(body.id, { id: body.id, slug: body.slug, title: body.title, revision: 1, isPublished: false, publishedRevisionVersion: 0 });
      return json({ ok: true, data: { id: body.id, slug: body.slug, title: body.title, content: body.document, isPublished: false, version: 1 } });
    }
    if (url.pathname === '/api/admin/pages' && req.method === 'DELETE') {
      let raw = ''; for await (const chunk of req) raw += chunk;
      const body = JSON.parse(raw); pageDeletes.push(body.id); pages.delete(body.id); documents.delete(body.id);
      return json({ ok: true, data: { id: body.id, deleted: true } });
    }
    if (url.pathname === '/api/admin/editor' && req.method === 'GET') {
      const id = url.searchParams.get('pageId'), document = documents.get(id);editorPageReads.push(id);
      return document ? json({ ok: true, data: { page: { id, document, publishedRevisionId: id === originalId ? 'published-1' : null }, revisions: [{ id: 'revision-1', version: 1 }] } }) : json({ ok: false, error: { message: 'Page not found' } }, 404);
    }
    if (url.pathname === '/api/admin/editor' && req.method === 'POST') {
      let raw = ''; for await (const chunk of req) raw += chunk;
      const body=JSON.parse(raw);editorWrites.push(body);onEditorWriteCaptured?.();
      if (blockNextEditorWrite) {
        blockNextEditorWrite = false;
        await new Promise(resolveWrite => { releaseEditorWrite = resolveWrite; });
      }
      documents.set(body.pageId,structuredClone(body.document));
      if(body.publish===true)publishedDocuments.set(body.pageId,structuredClone(body.document));
      const version=Number(body.expectedVersion||1)+1;
      return json({ ok: true, data: { pageId: body.pageId, version, revisionId: `revision-${version}` } });
    }
    if (url.pathname.startsWith('/api/')) return json({ ok: true, data: { items: [], tokens: {}, siteName: 'Test' } });
    const path = url.pathname.startsWith('/p/') ? '/visual-page.html' : url.pathname;
    const file = resolve(root, `.${path}`);
    if (!file.startsWith(`${root}/`)) return res.writeHead(403).end();
    try { res.setHeader('content-type', { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[extname(file)] || 'application/octet-stream'); res.end(await readFile(file)); }
    catch { res.writeHead(404).end(); }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || (process.env.CI ? undefined : '/usr/bin/chromium'), args: ['--no-sandbox'] });
  t.after(async () => { await browser.close(); await new Promise(done => server.close(done)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const editor = await browser.newPage(), errors = [];
  editor.on('pageerror', error => errors.push(error.message));
  editor.setDefaultTimeout(10000);
  await editor.goto(`${base}/editor-v2/index.html`);
  await editor.waitForFunction(() => document.querySelector('#saveStatus')?.textContent === 'Mentve');
  const existingText = editor.locator(`.plain-text-editor[data-text-node-id="${existingTextNode.id}"]`);
  await editor.locator(`.node[data-node-id="${existingTextNode.id}"]`).click();
  if (!await editor.locator('#inspectorBody').isVisible()) await editor.locator('#openInspector').click();
  await editor.locator('.inspector-tabs button').nth(1).click();
  await existingText.fill('Nem mentett helyi módosítás');
  await editor.waitForFunction(() => document.querySelector('#saveStatus')?.textContent?.includes('Nem mentett módosítás'));

  const dialog = editor.locator('#newPageDialog');
  const ensurePagesPanelVisible = async () => {
    const panel = editor.locator('#leftPanelPages');
    if (!await panel.isVisible()) await editor.locator('#editorMenu').click();
    if (!await panel.isVisible()) await editor.locator('#leftTabPages').click();
    await panel.waitFor({ state: 'visible' });
  };
  const assertTemplateStartBlocked = async button => {
    await button.click();
    await editor.waitForFunction(() => document.querySelector('#saveStatus')?.textContent?.includes('Előbb mentsd az aktuális módosításokat'));
    assert.equal(await dialog.evaluate(element => element.open), false,
      'template start must not open over an unsaved page draft');
    assert.equal(await existingText.inputValue(), 'Nem mentett helyi módosítás',
      'the dirty Editor control remains intact after a blocked template start');
    assert.match(await editor.locator(`.node[data-node-id="${existingTextNode.id}"]`).innerText(), /Nem mentett helyi módosítás/,
      'the Canvas keeps the same unsaved content');
    assert.equal(pageCreates.length, 0, 'a blocked template start does not create a page');
    assert.equal(editorWrites.length, 0, 'a blocked template start does not Save or Publish the active page');
  };
  await assertTemplateStartBlocked(editor.locator('#newPage'));
  await ensurePagesPanelVisible();
  await assertTemplateStartBlocked(editor.locator('#newPagePanel'));

  blockNextEditorWrite = true;
  const saveRequestStarted = new Promise(resolveSave => { onEditorWriteCaptured = resolveSave; });
  await editor.locator('#save').click();
  await saveRequestStarted;
  onEditorWriteCaptured = null;
  assert.equal(editorWrites.length, 1, 'the explicit recovery Save is pending');
  assert.equal(editorWrites[0].publish, false, 'the recovery Save is not a Publish');
  await editor.locator('#newPage').click();
  await editor.waitForFunction(() => document.querySelector('#saveStatus')?.textContent?.includes('Várd meg az aktuális mentés végét'));
  assert.equal(await dialog.evaluate(element => element.open), false,
    'template start also remains closed while the explicit Save is in flight');
  assert.equal(pageCreates.length, 0, 'a pending Save cannot be replaced by page creation');
  assert.equal(editorWrites.length, 1, 'a pending Save does not start another Save or Publish');
  releaseEditorWrite?.();
  await editor.waitForFunction(() => document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  editorWrites.length = 0;

  await editor.locator('#newPage').click();
  await editor.waitForFunction(() => document.querySelector('#newPageDialog')?.open === true,
    'template dialog opens after its asynchronous saved-template refresh finishes');
  assert.equal(await dialog.evaluate(element => element.open), true);
  assert.equal(await editor.locator('#newPageTemplates [role="radio"][aria-checked="true"]').getAttribute('data-template-id'), 'blank-page');
  await editor.locator('#cancelNewPage').click();
  assert.equal(pageCreates.length, 0, 'cancel performs no write');
  assert.equal(JSON.stringify(publishedDocuments.get(originalId)), originalPublishedBytes, 'cancel leaves published bytes untouched');

  await editor.locator('#newPage').click();
  assert.equal(await editor.locator('#newPageTemplates [role="radio"]').count(), 42,
    'the first creator keeps the 12 shared starters and its 30 site-specific native templates');
  await editor.locator('#newPageTemplateCategory').selectOption('full');
  assert.equal(await editor.locator('#newPageTemplates [role="radio"]:visible').count(),9);
  assert.equal(await editor.locator('#createNewPage').isDisabled(),true,'hidden selection cannot create a draft');
  await editor.locator('#newPageTemplateSearch').fill('szponzor egyuttmukodes');
  assert.equal(await editor.locator('#newPageTemplates [role="radio"]:visible').count(),1);
  await editor.locator('[data-template-id="creator-partners"]').click();
  assert.equal(await editor.locator('#createNewPage').isEnabled(),true);
  assert.match(await editor.locator('#newPagePreviewContent').innerText(),/Médiacsomag/);
  await editor.locator('#newPageTemplateSearch').fill('nincs-ilyen');
  assert.equal(await editor.locator('#createNewPage').isDisabled(),true);
  assert.match(await editor.locator('#newPageTemplateResults').innerText(),/Nincs találat/);
  await editor.locator('#newPageTemplateSearch').fill('');
  await editor.locator('#newPageTemplateCategory').selectOption('all');

  await editor.locator('[data-template-id="creator-portal"]').click();
  assert.equal(await editor.locator('#newPagePreviewTitle').textContent(), 'Teljes streamer főoldal');
  assert.match(await editor.locator('#newPagePreviewContent').innerText(), /Élő menetrend/);
  assert.equal(pageCreates.length, 0, 'preview does not create a draft');
  await editor.locator('[data-template-id="creator-home"]').click();
  assert.equal(await editor.locator('#newPagePreviewTitle').textContent(), 'Creator bemutatkozás');
  assert.match(await editor.locator('#newPagePreviewContent').innerText(), /Játék\. Kikapcsolódás\. Közösség\./);
  await editor.locator('#newPageTemplateFavorite').click();
  await editor.waitForFunction(()=>document.querySelector('#newPageTemplateFavorite')?.getAttribute('aria-pressed')==='true');
  await editor.waitForFunction(async()=>{const response=await fetch('/api/admin/editor/preferences'),payload=await response.json();return payload.data?.templateFavoriteIds?.[0]==='factory:creator-home'});
  assert.deepEqual(editorPreferences.templateFavoriteIds,['factory:creator-home'],'favorite preference is stored against the authenticated account in the server fixture');
  assert.equal(await editor.evaluate(()=>Object.keys(localStorage).some(key=>/template(?:favorite|recent)|recentTemplate/u.test(key))),false,'template favorites and history do not use browser-local persistence');
  await editor.locator('#newPageTemplateView').selectOption('favorites');
  assert.equal(await editor.locator('#newPageTemplates [role="radio"]:visible').count(),1,'favorite view shows only this account’s starred template');
  assert.equal(await editor.locator('#newPageTemplates [role="radio"]:visible').first().getAttribute('data-template-id'),'creator-home');
  await editor.locator('#newPageTemplateView').selectOption('all');
  await editor.locator('[data-template-id="creator-schedule"]').click();
  assert.equal(await editor.locator('#newPagePreviewTitle').textContent(), 'Stream menetrend');
  assert.match(await editor.locator('#newPagePreviewContent').innerText(), /A sablon nem tartalmaz kitalált dátumot/);
  await editor.locator('[data-template-id="creator-home"]').click();
  assert.equal(await editor.locator('#newPagePreviewTitle').textContent(), 'Creator bemutatkozás');
  assert.match(await editor.locator('#newPagePreviewContent').innerText(), /Játék\. Kikapcsolódás\. Közösség\./);
  await editor.locator('[data-template-id="creator-schedule"]').click();
  await editor.locator('#newPageName').fill('SANCI9517 bemutatkozás');
  assert.equal(await editor.locator('#newPageSlug').inputValue(), 'sanci9517-bemutatkozas', 'the suggested slug follows the edited title');
  await editor.locator('#newPageSlug').fill('existing-home');
  await editor.locator('#createNewPage').click();
  await editor.locator('#newPageError').waitFor({ state: 'visible' });
  assert.equal(await dialog.evaluate(element => element.open), true, 'slug conflict does not close the flow or discard the preview');
  assert.match(await editor.locator('#newPageError').textContent(), /Slug already exists/);
  assert.equal(await editor.locator('#newPageTemplates [aria-checked="true"]').getAttribute('data-template-id'), 'creator-schedule');
  assert.equal(JSON.stringify(publishedDocuments.get(originalId)), originalPublishedBytes, 'a rejected slug does not touch existing live content');
  await editor.locator('#newPageSlug').fill('creator-menetrend');
  await editor.locator('#createNewPage').click();
  await editor.waitForFunction(() => document.querySelector('#saveStatus')?.textContent.includes('Új piszkozat megnyitva'));
  await editor.waitForFunction(async()=>{const response=await fetch('/api/admin/editor/preferences'),payload=await response.json();return payload.data?.recentTemplateIds?.[0]==='factory:creator-schedule'});
  assert.deepEqual(editorPreferences.recentTemplateIds,['factory:creator-schedule']);
  assert.equal(pageCreates.length, 2, 'one rejected attempt and one explicit retry are issued');
  const body = pageCreates[1], page = body.document.pages[body.id], nodes = Object.values(page.nodes), nodeIds = nodes.map(node => node.id);
  assert.equal(body.expectedOwnerUserId,'alice','new drafts are conditionally created for the account that opened the Editor');
  assert.equal(body.slug, 'creator-menetrend');
  assert.equal(body.document.activePageId, body.id);
  assert.equal(new Set(nodeIds).size, nodeIds.length);
  assert.equal(page.status, 'draft');
  assert.equal(body.isPublished, false, 'UI explicitly requests a draft, never publication');
  assert.equal(pages.get(body.id).isPublished, false);
  assert.equal(editorWrites.length, 0, 'creating a template draft does not call Save or Publish');
  assert.equal(JSON.stringify(publishedDocuments.get(originalId)), originalPublishedBytes, 'the existing live page was not changed');
  await editor.locator('#newPage').click();
  await editor.locator('#newPageTemplateView').selectOption('recent');
  assert.equal(await editor.locator('#newPageTemplates [role="radio"]:visible').count(),1,'recent view restores this account’s last applied template');
  assert.equal(await editor.locator('#newPageTemplates [role="radio"]:visible').first().getAttribute('data-template-id'),'creator-schedule');
  await editor.locator('#cancelNewPage').click();
  assert.equal(page.settings.templateId, 'creator-schedule');
  assert.ok(nodes.some(node => node.props?.text === 'Következő adások'), 'the selected schedule template is in the active canvas document');
  assert.ok(nodes.some(node => node.props?.text === 'Írd ide a napot és az időpontot.'), 'schedule cards contain editable prompts instead of invented times');
  assert.ok(nodes.every(node => !JSON.stringify(node.props || {}).includes('http') && !Object.hasOwn(node.props || {}, 'assetId')), 'schedule content assumes no unverified channel URLs or private media');
  await ensurePagesPanelVisible();
  editor.once('dialog', prompt => prompt.accept());
  await editor.locator('.page-row').filter({ hasText: 'SANCI9517 bemutatkozás' }).locator('.page-delete').click();
  await editor.waitForFunction(() => document.querySelectorAll('#pageSelect option').length === 1);
  assert.equal(await editor.locator('.page-row').filter({ hasText: 'SANCI9517 bemutatkozás' }).count(),0,
    'a cacheable stale catalogue response cannot leave the deleted page row visible');
  assert.deepEqual(pageDeletes, [body.id], 'the created draft can be rolled back through the existing explicit delete confirmation');
  assert.equal(pages.has(body.id), false);
  assert.equal(JSON.stringify(publishedDocuments.get(originalId)), originalPublishedBytes, 'rollback preserves the pre-existing published page byte-for-byte');
  assert.equal(editorWrites.length, 0, 'rollback and new-page creation do not merge Save or Publish');
  // A complete page follows the same isolated creation path. Test the chooser
  // at mobile width as well as the actual composed Page Model accepted by POST.
  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  mobile.on('pageerror',error=>errors.push(error.message));
  await mobile.goto(`${base}/editor-v2/index.html`);
  await mobile.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Mentve');
  await mobile.locator('#editorMenu').click();
  await mobile.locator('#newPagePanel').click();
  assert.equal(await mobile.locator('#newPageTemplateSearch').inputValue(),'');
  await mobile.locator('#newPageTemplateCategory').selectOption('full');
  await mobile.locator('[data-template-id="creator-portal"]').click();
  await mobile.locator('#newPageName').fill('Teljes streamer oldal');
  blockNextPageCreate=true;
  const captured=new Promise(resolve=>{onPageCreateCaptured=resolve});
  await mobile.locator('#createNewPage').click();
  await captured;
  try {
    assert.equal(await mobile.locator('#newPageTemplateSearch').isDisabled(),true);
    assert.equal(await mobile.locator('#newPageTemplateCategory').isDisabled(),true);
    assert.equal(await mobile.locator('#cancelNewPage').isDisabled(),true);
    assert.equal(await mobile.locator('[data-template-id="creator-portal"]').isDisabled(),true);
    await mobile.keyboard.press('Escape');
    assert.equal(await mobile.locator('#newPageDialog').evaluate(element=>element.open),true);
    assert.equal(pageCreates.length,3,'a pending creation cannot be submitted twice');
  } finally {releasePageCreate?.()}
  await mobile.waitForFunction(() => document.querySelector('#saveStatus')?.textContent.includes('Új piszkozat megnyitva'));
  assert.equal(pageCreates.length,3);
  const portal=pageCreates[2],portalPage=portal.document.pages[portal.id];
  assert.equal(portalPage.settings.templateId,'creator-portal');
  assert.equal(portalPage.nodes[portalPage.rootId].children.length,5);
  assert.equal(Object.values(portalPage.nodes).filter(node=>node.type==='heading'&&node.props.level===1).length,1);
  assert.ok(Object.values(portalPage.nodes).some(node=>node.type==='schedule'&&node.dataBindings.schedule.source==='schedule_items'));
  assert.equal(portalPage.status,'draft');
  assert.equal(pages.get(portal.id).isPublished,false);
  assert.equal(editorWrites.length,0);
  assert.equal(JSON.stringify(publishedDocuments.get(originalId)),originalPublishedBytes);

  // Save the current server-saved page as site-shared, then apply it through
  // the chooser as a detached draft. This exercises the real app JS in Chromium.
  await editor.locator('#pageSelect').selectOption(originalId);
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Mentve');
  await ensurePagesPanelVisible();
  await editor.locator('#savePageAsTemplate').click();
  const saveTemplateDialog=editor.locator('#saveEditorTemplateDialog');
  assert.equal(await saveTemplateDialog.evaluate(element=>element.open),true);
  await editor.locator('#saveEditorTemplateName').fill('Közös creator sablon');
  await editor.locator('#saveEditorTemplateDescription').fill('Webhelyi, leválasztott induló oldal.');
  await editor.locator('#saveEditorTemplateScope').selectOption('site');
  await editor.locator('#saveEditorTemplateCategory').selectOption('creator');
  await editor.locator('#createEditorTemplate').click();
  await saveTemplateDialog.waitFor({state:'hidden'});
  assert.equal(templateWrites.length,1);
  assert.equal(templateWrites[0].category,'creator');
  assert.deepEqual({action:templateWrites[0].action,owner:templateWrites[0].expectedOwnerId,site:templateWrites[0].expectedSiteId,source:templateWrites[0].sourcePageId,scope:templateWrites[0].visibilityScope},
    {action:'create',owner:'alice',site:'site-default',source:originalId,scope:'site'});
  await editor.locator('#newPage').click();
  await editor.waitForFunction(() => document.querySelector('#newPageTemplateView')?.value === 'all');
  assert.equal(await editor.locator('#newPageTemplateView').inputValue(),'all','reopening the chooser resets the previous recent-only filter');
  await editor.locator('#newPageTemplateCategory').selectOption('custom');
  const savedCard=editor.locator('[data-template-id="saved:a4bf0e8a-b2d0-41fb-b3d4-0b2f3dd093e3"]');
  await savedCard.waitFor({state:'visible'});
  assert.match(await savedCard.innerText(),/Közös creator sablon/);
  await editor.locator('#manageSavedEditorTemplates').click();
  failArchivedTemplateList=true;
  await editor.locator('#toggleArchivedEditorTemplates').click();
  await editor.locator('#editorTemplateManagementError').waitFor({state:'visible'});
  assert.doesNotMatch(await editor.locator('#editorTemplateManagementStatus').innerText(),/folyamatban/,'an archive-list failure clears the loading state');
  assert.match(await editor.locator('#editorTemplateManagementError').innerText(),/nem érhetők el/);
  failArchivedTemplateList=false;
  await editor.locator('#toggleArchivedEditorTemplates').click();
  await editor.waitForFunction(()=>document.querySelector('#editorTemplateManagementStatus')?.textContent==='Nincs archivált sablon.');
  assert.equal(await editor.locator('#editorTemplateManagementError').isVisible(),false,'retry clears the previous archive error');
  await editor.locator('#toggleArchivedEditorTemplates').click();
  let managedTemplate=editor.locator('#editorTemplateManagementList li').filter({hasText:'Közös creator sablon'});
  assert.match(await managedTemplate.innerText(),/Webhelyi megosztás/);
  editor.once('dialog',async dialog=>{assert.equal(dialog.type(),'confirm');assert.match(dialog.message(),/publikált webhely nem változik/);await dialog.accept()});
  await managedTemplate.getByRole('button',{name:'Közös creator sablon frissítése az aktuális mentett oldalból'}).click();
  await editor.waitForFunction(()=>document.querySelector('#editorTemplateManagementStatus')?.textContent.includes('A sablon új verziója elmentve'));
  assert.deepEqual({action:templateWrites[1].action,revision:templateWrites[1].expectedRevision,owner:templateWrites[1].expectedOwnerId,site:templateWrites[1].expectedSiteId,source:templateWrites[1].sourcePageId},
    {action:'update',revision:1,owner:'alice',site:'site-default',source:originalId});
  assert.equal(savedTemplates.get('a4bf0e8a-b2d0-41fb-b3d4-0b2f3dd093e3').templateVersion,2);
  assert.equal(editorWrites.length,0,'template versioning does not Save or Publish the current page');
  const sourceRevisionBeforeCopy=savedTemplates.get('a4bf0e8a-b2d0-41fb-b3d4-0b2f3dd093e3').revision;
  await managedTemplate.getByRole('button',{name:'Közös creator sablon saját másolat készítése'}).click();
  await managedTemplate.locator('.editor-template-rename-form input').fill('Az én creator kezdőlapom');
  await managedTemplate.getByRole('button',{name:'Másolat mentése'}).click();
  await editor.waitForFunction(()=>document.querySelector('#editorTemplateManagementStatus')?.textContent.includes('Elkészült a saját, privát sablonmásolat')||document.querySelector('#editorTemplateManagementError')?.hidden===false);
  assert.equal(await editor.locator('#editorTemplateManagementError').isVisible(),false,`template copy failed: ${await editor.locator('#editorTemplateManagementError').textContent()}; request ${JSON.stringify(templateWrites.at(-1))}; response ${JSON.stringify(templateResponses.at(-1))}`);
  assert.deepEqual({action:templateWrites[2].action,source:templateWrites[2].id,revision:templateWrites[2].expectedRevision,name:templateWrites[2].name,owner:templateWrites[2].expectedOwnerId,site:templateWrites[2].expectedSiteId},
    {action:'duplicate',source:'a4bf0e8a-b2d0-41fb-b3d4-0b2f3dd093e3',revision:2,name:'Az én creator kezdőlapom',owner:'alice',site:'site-default'});
  const privateCopy=savedTemplates.get('c82d64c6-595f-4d7b-b1b3-5fc08a7b0ce7');
  assert.deepEqual({visibilityScope:privateCopy.visibilityScope,templateVersion:privateCopy.templateVersion,revision:privateCopy.revision},{visibilityScope:'user',templateVersion:1,revision:1});
  assert.equal(savedTemplates.get('a4bf0e8a-b2d0-41fb-b3d4-0b2f3dd093e3').revision,sourceRevisionBeforeCopy,'copying leaves the shared template revision unchanged');
  assert.equal(editorWrites.length,0,'template duplication never saves or publishes the current page');
  managedTemplate=editor.locator('#editorTemplateManagementList li').filter({hasText:'Közös creator sablon'});
  await managedTemplate.getByRole('button',{name:'Közös creator sablon átnevezése'}).click();
  await managedTemplate.locator('.editor-template-rename-form input').fill('Creator indulósablon');
  await managedTemplate.getByRole('button',{name:'Név mentése'}).click();
  await editor.waitForFunction(()=>document.querySelector('#editorTemplateManagementStatus')?.textContent.includes('A sablon neve elmentve'));
  assert.deepEqual({action:templateWrites[3].action,revision:templateWrites[3].expectedRevision,owner:templateWrites[3].expectedOwnerId,site:templateWrites[3].expectedSiteId,name:templateWrites[3].name},{action:'rename',revision:2,owner:'alice',site:'site-default',name:'Creator indulósablon'});
  managedTemplate=editor.locator('#editorTemplateManagementList li').filter({hasText:'Creator indulósablon'});
  const templateSnapshotBeforeMetadata=JSON.stringify(savedTemplateDocuments.get('a4bf0e8a-b2d0-41fb-b3d4-0b2f3dd093e3'));
  await managedTemplate.getByRole('button',{name:'Creator indulósablon adatainak szerkesztése'}).click();
  const metadata=managedTemplate.locator('.editor-template-metadata');
  await metadata.getByLabel('Leírás').fill('Eseménykampány · teszt');
  await metadata.getByLabel('Kategória').selectOption('campaign');
  await metadata.getByRole('button',{name:'Mégse'}).click();
  assert.equal(templateWrites.length,4,'metadata cancellation sends no write');
  await managedTemplate.getByRole('button',{name:'Creator indulósablon adatainak szerkesztése'}).click();
  await metadata.getByLabel('Leírás').fill('Eseménykampány · teszt');
  await metadata.getByLabel('Kategória').selectOption('campaign');
  await metadata.getByRole('button',{name:'Adatok mentése'}).click();
  await editor.waitForFunction(()=>document.querySelector('#editorTemplateManagementStatus')?.textContent.includes('A sablon adatai elmentve'));
  assert.deepEqual(templateWrites[4],{action:'metadata',id:'a4bf0e8a-b2d0-41fb-b3d4-0b2f3dd093e3',expectedRevision:3,name:'Creator indulósablon',description:'Eseménykampány · teszt',category:'campaign',expectedOwnerId:'alice',expectedSiteId:'site-default'});
  assert.equal(JSON.stringify(savedTemplateDocuments.get('a4bf0e8a-b2d0-41fb-b3d4-0b2f3dd093e3')),templateSnapshotBeforeMetadata);
  assert.equal(savedTemplates.get('a4bf0e8a-b2d0-41fb-b3d4-0b2f3dd093e3').templateVersion,2);
  assert.match(await managedTemplate.innerText(),/Eseménykampány/);
  await editor.locator('#newPageTemplateCategory').selectOption('custom:campaign');
  assert.equal(await editor.locator('#newPageTemplates [role="radio"]:visible').count(),1);
  assert.match(await savedCard.innerText(),/Kampány/);
  await editor.locator('#newPageTemplateSearch').fill('esemenykampany');
  assert.equal(await editor.locator('#newPageTemplates [role="radio"]:visible').count(),1);
  await editor.locator('#newPageTemplateSearch').fill('');
  await editor.locator('#newPageTemplateCategory').selectOption('custom');
  assert.equal(editorWrites.length,0,'metadata edits do not save or publish the page');
  // Keep a valid page-start selected: a library action must not bubble to
  // the containing form and accidentally create a page.
  await savedCard.click();
  const createsBeforeShare=pageCreates.length, privateBytesBefore=JSON.stringify(privateCopy);
  const ownRow=editor.locator('#editorTemplateManagementList li').filter({hasText:'Az én creator kezdőlapom'});
  assert.equal(await managedTemplate.getByRole('button',{name:'Creator indulósablon megosztott másolat készítése'}).count(),0);
  await ownRow.getByRole('button',{name:'Az én creator kezdőlapom megosztott másolat készítése'}).click();
  assert.match(await ownRow.locator('.editor-template-rename-form').innerText(),/Nem lesz nyilvános/);
  await ownRow.getByRole('button',{name:'Mégse'}).click();
  assert.equal(templateWrites.length,5,'cancel never shares');
  await ownRow.getByRole('button',{name:'Az én creator kezdőlapom megosztott másolat készítése'}).click();
  await ownRow.locator('.editor-template-rename-form input').fill('Csapat creator kezdőlap');
  await ownRow.locator('.editor-template-rename-form input').press('Enter');
  await editor.waitForFunction(()=>document.querySelector('#editorTemplateManagementStatus')?.textContent.includes('Megosztott webhelyi sablonmásolat készült'));
  assert.deepEqual(templateWrites[5],{action:'share',id:'c82d64c6-595f-4d7b-b1b3-5fc08a7b0ce7',expectedRevision:1,name:'Csapat creator kezdőlap',expectedOwnerId:'alice',expectedSiteId:'site-default'});
  assert.equal(savedTemplates.get('fe4dbfa2-31cc-485a-a012-4db52a22a450').visibilityScope,'site');
  assert.equal(JSON.stringify(privateCopy),privateBytesBefore);
  assert.equal(pageCreates.length,createsBeforeShare,'template share with a selected starter does not submit page creation');
  assert.equal(editorWrites.length,0);
  assert.equal(JSON.stringify(publishedDocuments.get(originalId)),originalPublishedBytes);
  editor.on('dialog',async dialog=>{assert.equal(dialog.type(),'confirm');await dialog.accept()});
  await managedTemplate.getByRole('button',{name:'Creator indulósablon archiválása'}).click();
  await editor.waitForFunction(()=>document.querySelector('#editorTemplateManagementStatus')?.textContent.includes('archívumba került'));
  await editor.locator('#toggleArchivedEditorTemplates').click();
  assert.match(await managedTemplate.innerText(),/Creator indulósablon/);
  assert.equal(await managedTemplate.getByRole('button',{name:'Creator indulósablon visszaállítása'}).count(),1);
  await managedTemplate.getByRole('button',{name:'Creator indulósablon visszaállítása'}).click();
  await editor.waitForFunction(()=>document.querySelector('#editorTemplateManagementStatus')?.textContent.includes('visszaállt az aktív könyvtárba'));
  await editor.locator('#toggleArchivedEditorTemplates').click();
  assert.match(await editor.locator('#newPageTemplates').innerText(),/Creator indulósablon/);
  const transferWritesBefore=templateWrites.length,transferCreatesBefore=pageCreates.length;
  const downloadPromise=editor.waitForEvent('download');
  await managedTemplate.getByRole('button',{name:'Creator indulósablon webhelyi JSON exportálása'}).click();
  const download=await downloadPromise,manifest=JSON.parse(await readFile(await download.path(),'utf8'));assert.match(download.suggestedFilename(),/^youfreely-sablon-[a-f0-9]{8}\.json$/);
  assert.equal(manifest.format,'sanci-editor-page-template');assert.equal(manifest.siteId,'site-default');assert.equal(manifest.name,'Creator indulósablon');
  assert.ok(!JSON.stringify(manifest).includes(originalId));assert.ok(!JSON.stringify(manifest).includes('a4bf0e8a-b2d0-41fb-b3d4-0b2f3dd093e3'));
  await editor.waitForFunction(()=>document.querySelector('#editorTemplateManagementStatus')?.textContent.includes('letöltése elindult'));
  const transfer=editor.locator('#savedEditorTemplateTransfer'),file=transfer.getByLabel('Sablon JSON-fájl');
  const invalid={...manifest,siteId:'site-b'};
  await file.setInputFiles({name:'foreign.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(invalid))});
  await editor.waitForFunction(()=>document.querySelector('#savedEditorTemplateTransfer [role="status"]')?.textContent.includes('másik webhelyhez'));
  assert.equal(await transfer.getByRole('button',{name:'Importálás privát sablonként'}).isDisabled(),true);
  assert.equal(templateWrites.length,transferWritesBefore);
  await file.setInputFiles({name:'own.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(manifest))});
  await editor.waitForFunction(()=>document.querySelector('#savedEditorTemplateTransfer [role="status"]')?.textContent.includes('Ellenőrzött webhelyi sablonfájl'));
  await transfer.getByLabel('Új privát sablon neve').fill('Fájlból importált privát sablon');
  await transfer.getByLabel('Új privát sablon neve').press('Enter');
  await editor.waitForFunction(()=>document.querySelector('#editorTemplateManagementStatus')?.textContent.includes('importálása elkészült'));
  assert.equal(templateWrites.length,transferWritesBefore+1);assert.equal(templateWrites.at(-1).action,'import');assert.equal(templateWrites.at(-1).expectedSiteId,'site-default');
  assert.equal(savedTemplates.get('e21b20e1-dced-4914-ba59-d336257b29ed').visibilityScope,'user');
  assert.equal(pageCreates.length,transferCreatesBefore);assert.equal(editorWrites.length,0);
  assert.ok(await editor.locator('#newPageTemplates').innerText().then(text=>text.includes('Fájlból importált privát sablon')));
  const portableDownloadPromise=editor.waitForEvent('download');
  await managedTemplate.getByRole('button',{name:'Creator indulósablon másik webhelyen megosztható JSON exportálása'}).click();
  const portableDownload=await portableDownloadPromise,portableManifest=JSON.parse(await readFile(await portableDownload.path(),'utf8'));assert.match(portableDownload.suggestedFilename(),/^youfreely-sablon-[a-f0-9]{8}-megoszthato\.json$/);
  assert.equal(portableManifest.transferScope,'portable');assert.equal(portableManifest.siteId,'*');assert.equal(portableManifest.document.siteId,'*');assert.ok(!JSON.stringify(portableManifest).includes('site-default'));
  await file.setInputFiles({name:'shared.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(portableManifest))});
  await editor.waitForFunction(()=>document.querySelector('#savedEditorTemplateTransfer [role="status"]')?.textContent.includes('megosztható, másik webhelyen is használható'));
  await transfer.getByLabel('Új privát sablon neve').fill('Megosztható fájlból importált');await transfer.getByLabel('Új privát sablon neve').press('Enter');
  await editor.waitForFunction(()=>document.querySelector('#editorTemplateManagementStatus')?.textContent.includes('importálása elkészült'));
  assert.equal(templateWrites.length,transferWritesBefore+2);assert.equal(templateWrites.at(-1).manifest.transferScope,'portable');
  assert.equal(savedTemplates.get('f40b20e1-dced-4914-ba59-d336257b29ed').visibilityScope,'user');assert.equal(savedTemplateDocuments.get('f40b20e1-dced-4914-ba59-d336257b29ed').siteId,'site-default');
  assert.equal(pageCreates.length,transferCreatesBefore);assert.equal(editorWrites.length,0,'portable template transfer does not Save or Publish a page');
  await savedCard.click();
  await editor.locator('#newPageName').fill('Sablonból létrehozott oldal');
  await editor.locator('#newPageSlug').fill('sablonbol-letrehozott-oldal');
  await editor.locator('#createNewPage').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.includes('Új piszkozat megnyitva'));
  assert.equal(pageCreates.length,4);
  const detached=pageCreates[3],detachedPage=detached.document.pages[detached.id];
  assert.equal(detached.document.siteId,'site-default');assert.equal(detached.isPublished,false);assert.equal(detachedPage.status,'draft');
  assert.equal(detachedPage.name,'Sablonból létrehozott oldal');
  assert.equal(detachedPage.settings.templateId,'saved:a4bf0e8a-b2d0-41fb-b3d4-0b2f3dd093e3@2');
  const sourceIds=new Set(Object.keys(originalPage.nodes));
  assert.ok(Object.keys(detachedPage.nodes).every(id=>!sourceIds.has(id)),'saved templates remap every node into an independent draft');
  assert.equal(editorWrites.length,0,'template saving and application never Save or Publish the source page');
  assert.equal(JSON.stringify(publishedDocuments.get(originalId)),originalPublishedBytes,'the source published page remains byte-for-byte unchanged');
  for(let i=pages.size;i<9;i++)pages.set(`capacity-${i}`,{id:`capacity-${i}`,slug:`capacity-${i}`,title:`Kapacitás ${i}`,revision:1,isPublished:false,publishedRevisionVersion:0});
  archivedPages.push({id:'capacity-archived',slug:'capacity-archived',title:'Archivált kapacitás',revision:1,isPublished:false,publishedRevisionVersion:0});
  await editor.reload();await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Mentve');
  await editor.locator('#newPage').click();await editor.locator('#newPageDialog[open]').waitFor();
  assert.equal(await editor.locator('#createNewPage').isDisabled(),false,'the owner Editor remains available at ten rows');
  await editor.locator('#newPageName').fill('Tulajdonosi SANCI-piszkozat');
  await editor.locator('#newPageSlug').fill('tulajdonosi-sanci-piszkozat');
  await editor.locator('#createNewPage').click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.includes('Új piszkozat megnyitva'));
  assert.equal(pageCreates.length,5,'the owner can create a new draft above the Creator cap');
  assert.equal(pageCreates[4].isPublished,false);
  assert.equal(JSON.stringify(publishedDocuments.get(originalId)),originalPublishedBytes);
  // A second tab can switch the shared browser account while the create
  // request is in flight. The former tenant's template content must not be
  // written into the newly authenticated account's page list.
  await editor.locator('#newPage').click();
  await editor.locator('#newPageName').fill('Fiókváltás közben létrehozott piszkozat');
  await editor.locator('#newPageSlug').fill('fiokvaltas-kozben-letrehozott-piszkozat');
  blockNextPageCreate=true;
  const switchedCreateCaptured=new Promise(resolve=>{onPageCreateCaptured=resolve});
  await editor.locator('#createNewPage').click();
  await switchedCreateCaptured;
  const switchedPageId=pageCreates.at(-1).id;
  assert.equal(pageCreates.at(-1).expectedOwnerUserId,'alice');
  sessionUserId='bob';releasePageCreate?.();
  await editor.waitForFunction(()=>document.querySelector('#revisionConflictTitle')?.textContent==='Fiók megváltozott');
  assert.equal(pageCreates.length,6);
  assert.equal(pages.has(switchedPageId),false,'the server rejects an in-flight create after its authenticated owner changes');
  assert.equal(editorPageReads.includes(switchedPageId),false,'the response from the former account is not opened after a session change');
  assert.equal(await editor.locator('.editor-app').evaluate(element=>element.classList.contains('account-context-changed')),true);
  assert.equal(JSON.stringify(publishedDocuments.get(originalId)),originalPublishedBytes,'the account-change fence does not publish or alter the existing live page');
  assert.equal(editorWrites.length,0,'the account-change fence never merges Save or Publish');
  assert.deepEqual(errors, [], `no browser errors: ${errors.join('; ')}`);
});
