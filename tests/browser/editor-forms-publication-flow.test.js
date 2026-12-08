import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { chromium } from 'playwright';
import { createDocument, createPage } from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';

const pageId = 'aaaaaaaa-1111-4111-8111-111111111111';
const formId = '22222222-2222-4222-8222-222222222222';

test('Editor Form selection and edit → explicit Form Save → Form Publish → page Save/Publish → public submission remain separate', async t => {
  const document = createDocument(createPage({ id: pageId, name: 'Űrlap próba', slug: 'form-flow' }));

  let draftDocument = structuredClone(document);
  let publishedDocument = null;
  let publishedPageRevisionId = null;
  let pageVersion = 1;
  const pageActions = [];
  let formDefinition = {
    schemaVersion: 8,
    name: 'Kapcsolat',
    fields: [
      { id: 'email', type: 'email', label: 'E-mail', required: true, maxLength: 254 },
      { id: 'message', type: 'textarea', label: 'Üzenet', required: true, maxLength: 500 },
      { id: 'attachment', type: 'file', label: 'Csatolmány', required: true }
    ],
    consent: { text: 'Elfogadom az adatkezelési tájékoztatót.', version: 'privacy-v1', privacyUrl: 'https://creator.test/privacy' },
    successMessage: 'Köszönjük a megkeresést.',
    retentionDays: 30
  };
  let formVersion = 1;
  let publishedFormVersion = null;
  let publishedFormDefinition = null;
  let formStatus = 'draft';
  const formActions = [];
  const publicPageReads = [];
  const publicFormReads = [];
  const uploads = [];
  const submissions = [];
  const uploadId = '33333333-3333-4333-8333-333333333333';
  const uploadToken = 'opaque-upload-token-that-must-not-render';
  const replacementUploadId = '44444444-4444-4444-8444-444444444444';
  const replacementUploadToken = 'opaque-replacement-upload-token';
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const root = resolve(import.meta.dirname, '../../public');

  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const json = (body, status = 200) => {
      response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
      response.end(JSON.stringify(body));
    };
    if (url.pathname === '/api/auth/session') return json({ ok: true, data: { authenticated: true, user: { id: 'flow-user', role: 'admin' } } });
    if (url.pathname === '/api/admin/pages') {
      if (url.searchParams.get('archived') === '1') return json({ ok: true, data: [] });
      return json({ ok: true, data: [{ id: pageId, slug: 'form-flow', title: 'Űrlap próba', content: draftDocument, revision: pageVersion, isPublished: Boolean(publishedDocument), publishedRevisionId: publishedDocument ? `revision-${pageVersion}` : null }] });
    }
    if (url.pathname === '/api/admin/editor' && request.method === 'GET') {
      return json({ ok: true, data: { page: { id: pageId, document: draftDocument, publishedRevisionId: publishedDocument ? `revision-${pageVersion}` : null }, revisions: [{ id: `revision-${pageVersion}`, version: pageVersion }] } });
    }
    if (url.pathname === '/api/admin/editor' && request.method === 'POST') {
      const body = await readJson(request);
      assert.equal(body.pageId, pageId);
      assert.equal(body.expectedVersion, pageVersion);
      pageActions.push({ publish: body.publish, document: body.document });
      draftDocument = body.document;
      pageVersion += 1;
      if (body.publish === true) {
        publishedDocument = structuredClone(body.document);
        publishedPageRevisionId = `revision-${pageVersion}`;
      }
      return json({ ok: true, data: { pageId, version: pageVersion, revisionId: `revision-${pageVersion}` } });
    }
    if (url.pathname === '/api/admin/forms' && request.method === 'GET' && !url.searchParams.has('formId')) {
      return json({ ok: true, data: [{ id: formId, name: formDefinition.name, status: formStatus, currentVersion: formVersion, publishedVersion: publishedFormVersion }] });
    }
    if (url.pathname === '/api/admin/forms' && request.method === 'GET' && url.searchParams.get('formId') === formId) {
      return json({ ok: true, data: { id: formId, name: formDefinition.name, status: formStatus, currentVersion: formVersion, publishedVersion: publishedFormVersion, definition: formDefinition, fileUploadsEnabled: true } });
    }
    if (url.pathname === '/api/admin/forms' && request.method === 'POST') {
      const body = await readJson(request);
      formActions.push(body.action);
      assert.equal(body.formId, formId);
      assert.equal(body.expectedVersion, formVersion);
      if (body.action === 'save') {
        formDefinition = body.definition;
        formVersion += 1;
        return json({ ok: true, data: { id: formId, status: formStatus, currentVersion: formVersion } });
      }
      if (body.action === 'publish') {
        assert.equal(body.definition, undefined, 'publishing does not create a second implicit Save');
        publishedFormVersion = formVersion;
        publishedFormDefinition = structuredClone(formDefinition);
        formStatus = 'published';
        return json({ ok: true, data: { id: formId, status: formStatus, publishedVersion: publishedFormVersion } });
      }
      return json({ ok: false, error: { message: 'Unexpected Forms action' } }, 400);
    }
    if (url.pathname === '/api/public/pages') {
      publicPageReads.push({ slug: url.searchParams.get('slug'), published: Boolean(publishedDocument), method: request.method });
      if (!publishedDocument) return json({ ok: false, error: { message: 'Not found' } }, 404);
      return json({ ok: true, data: { id: pageId, slug: 'form-flow', title: 'Űrlap próba', description: '', content: publishedDocument.pages[pageId] } });
    }
    if (url.pathname === '/api/public/navigation') return json({ ok: true, data: { items: [] } });
    if (url.pathname === '/api/public/presentation') return json({ ok: true, data: { tokens: {} } });
    if (url.pathname === '/api/public/forms') {
      publicFormReads.push({ method: request.method, pageId: url.searchParams.get('pageId') });
      const publishedFormNode = publishedDocument && Object.values(publishedDocument.pages?.[pageId]?.nodes || {}).find(node => node.type === 'form' && node.props?.formId === formId && node.props?.formBindingVersion === 1);
      const isBoundAndPublic = Boolean(publishedDocument && publishedFormNode && formStatus === 'published' && publishedFormDefinition && publishedFormVersion);
      if (!isBoundAndPublic) return json({ ok: false, error: { message: 'Not found' } }, 404);
      if (request.method === 'GET') return json({ ok: true, data: { id: formId, name: publishedFormDefinition.name, version: publishedFormVersion, definition: publishedFormDefinition, fileUploadsEnabled: true } });
      if (request.method === 'POST') {
        if (request.headers['x-form-version'] !== String(publishedFormVersion)) return json({ ok: false, error: { code: 'FORM_PUBLICATION_CHANGED', message: 'Form publication changed' } }, 409);
        const body = await readJson(request);
        if (body.consentAccepted !== true) return json({ ok: false, error: { message: 'Consent is required' } }, 400);
        const uploadsMatchCurrentRevision = (body.uploads || []).every(reference => uploads.some(upload =>
          upload.id === reference.uploadId && upload.token === reference.uploadToken &&
          upload.formId === formId && upload.formVersion === publishedFormVersion && upload.pageId === pageId && upload.revisionId === publishedPageRevisionId
        ));
        if (!uploadsMatchCurrentRevision) return json({ ok: false, error: { message: 'Upload does not belong to the current published revision' } }, 404);
        const reference = body.uploads?.[0];
        const submittedUpload = uploads.find(upload => upload.id === reference?.uploadId && upload.token === reference?.uploadToken);
        assert.ok(submittedUpload, 'a successful submission references a minted upload');
        assert.deepEqual(body.values.attachment, [submittedUpload.id]);
        assert.deepEqual(body.uploads, [{ fieldId: 'attachment', uploadId: submittedUpload.id, uploadToken: submittedUpload.token }]);
        submittedUpload.submissionId = `submission-${submissions.length + 1}`;
        submissions.push({
          ...body,
          acceptedConsentText: publishedFormDefinition.consent.text,
          acceptedConsentVersion: publishedFormDefinition.consent.version,
          acceptedConsentAt: new Date().toISOString(),
          formVersion: publishedFormVersion,
          pageId,
          pageRevisionId: publishedPageRevisionId
        });
        return json({ ok: true, data: { submitted: true, message: publishedFormDefinition.successMessage } });
      }
    }
    if (url.pathname === '/api/public/forms/uploads' && request.method === 'POST') {
      const body = await readMultipartFile(request);
      const publishedFormNode = publishedDocument && Object.values(publishedDocument.pages?.[pageId]?.nodes || {}).find(node => node.type === 'form' && node.props?.formId === formId && node.props?.formBindingVersion === 1);
      const isBoundAndPublic = Boolean(publishedDocument && publishedFormNode && formStatus === 'published' && publishedFormDefinition && publishedFormVersion);
      if (!isBoundAndPublic || url.searchParams.get('formId') !== formId || url.searchParams.get('pageId') !== pageId || url.searchParams.get('fieldId') !== 'attachment') {
        return json({ ok: false, error: { message: 'Not found' } }, 404);
      }
      if (request.headers['x-form-version'] !== String(publishedFormVersion)) return json({ ok: false, error: { code: 'FORM_PUBLICATION_CHANGED', message: 'Form publication changed' } }, 409);
      const nextUpload = uploads.length === 0
        ? { id: uploadId, token: uploadToken }
        : uploads.length === 1
          ? { id: replacementUploadId, token: replacementUploadToken }
          : { id: '55555555-5555-4555-8555-555555555555', token: 'opaque-v2-upload-token' };
      uploads.push({
        id: nextUpload.id,
        token: nextUpload.token,
        formVersion: publishedFormVersion,
        revisionId: publishedPageRevisionId,
        formId: url.searchParams.get('formId'), pageId: url.searchParams.get('pageId'), fieldId: url.searchParams.get('fieldId'),
        contentType: request.headers['content-type'], origin: request.headers.origin, ...body
      });
      return json({ ok: true, data: { uploadId: nextUpload.id, uploadToken: nextUpload.token, displayName: 'csatolmany.png', mimeType: 'image/png', sizeBytes: png.length } }, 201);
    }
    if (url.pathname.startsWith('/api/')) return json({ ok: true, data: {} });
    const asset = url.pathname === '/p/form-flow' ? '/visual-page.html' : url.pathname;
    const file = resolve(root, `.${asset}`);
    if (!file.startsWith(`${root}/`)) return response.writeHead(403).end();
    try {
      response.setHeader('content-type', ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' })[extname(file)] || 'application/octet-stream');
      response.end(await readFile(file));
    } catch { response.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined), args: ['--no-sandbox'] });
  t.after(async () => { await browser.close(); await new Promise(resolve => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const editor = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  editor.setDefaultTimeout(10000);
  editor.on('pageerror', error => { throw error; });
  await editor.goto(`${base}/editor-v2/index.html?pageId=${pageId}`);
  await editor.waitForFunction(() => document.querySelector('#saveStatus')?.textContent === 'Mentve');

  await editor.locator('#leftTabElements').click();
  await editor.locator('#elementSearch').fill('Form');
  await editor.locator('#elementList .element').filter({ hasText: 'Form' }).first().click();
  const insertedNode = editor.locator('.page-canvas .node[data-content-type="form"]').first();
  await insertedNode.waitFor();
  await insertedNode.click();
  if (await editor.locator('#rightDock').evaluate(element => element.classList.contains('closed'))) await editor.locator('#openInspector').click();
  await editor.locator('#inspectorTabContent').click();
  await editor.getByRole('combobox', { name: 'Hozzárendelt űrlap' }).selectOption(formId);
  await editor.getByRole('textbox', { name: 'Űrlapblokk elérhető neve' }).fill('Kapcsolatfelvétel');
  await editor.getByRole('textbox', { name: 'Űrlap neve' }).fill('Új kapcsolat');
  await editor.getByRole('button', { name: 'Űrlap piszkozat mentése' }).click();
  await editor.getByRole('status').filter({ hasText: /Űrlap piszkozat mentve/ }).waitFor();

  assert.deepEqual(formActions, ['save'], 'Form Save sends only the explicit form save action');
  assert.equal(publishedFormVersion, null, 'Form Save leaves the form unpublished');
  assert.equal(pageActions.length, 0, 'Form Save does not invoke page Save or page Publish');
  assert.equal(publishedDocument, null, 'Form Save does not publish the page snapshot');
  assert.equal(await editor.getByRole('combobox', { name: 'Hozzárendelt űrlap' }).inputValue(), formId, 'the saved form remains selected in the Inspector');
  assert.equal(await editor.getByRole('textbox', { name: 'Űrlapblokk elérhető neve' }).inputValue(), 'Kapcsolatfelvétel');

  await editor.getByRole('button', { name: 'Űrlap publikálása' }).click();
  await editor.getByRole('status').filter({ hasText: /Űrlap publikálva|publikálva/ }).waitFor();
  assert.deepEqual(formActions, ['save', 'publish'], 'Form Publish is its own action after Save');
  assert.equal(publishedFormVersion, formVersion);
  assert.equal(pageActions.length, 0, 'Form Publish does not invoke page Publish');
  assert.equal(publishedDocument, null, 'Form Publish does not create a published page snapshot');
  assert.equal(publicFormReads.length, 0, 'an unpublished page cannot expose the now-published form');

  await editor.locator('#save').click();
  await editor.waitForFunction(() => document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(pageActions.length, 1);
  assert.equal(pageActions[0].publish, false, 'page Save is explicitly draft-only');
  assert.equal(publishedDocument, null, 'page Save does not expose a public page');
  const savedFormNode = Object.values(pageActions[0].document.pages[pageId].nodes).find(node => node.type === 'form');
  assert.equal(savedFormNode?.props?.formId, formId, 'the selected form binding is stored by explicit page Save');
  assert.equal(savedFormNode?.props?.ariaLabel, 'Kapcsolatfelvétel', 'the accessible name is stored in the Page Model');

  const beforePublicVisit = publicFormReads.length;
  const publicPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  publicPage.setDefaultTimeout(10000);
  const publicErrors = [];
  publicPage.on('pageerror', error => publicErrors.push(error.message));
  publicPage.on('console', message => { if (message.type() === 'error') publicErrors.push(message.text()); });
  await publicPage.goto(`${base}/p/form-flow`);
  assert.equal(publicFormReads.length, beforePublicVisit, 'the draft-only page does not load a public form');

  const pagePublishResponse = editor.waitForResponse(response => {
    const request = response.request();
    return new URL(response.url()).pathname === '/api/admin/editor' && request.method() === 'POST';
  });
  await editor.locator('#publish').click();
  assert.equal((await pagePublishResponse).status(), 200, 'the page Publish request completes before its snapshot is exposed');
  assert.equal(pageActions.length, 2, `page Publish should reach the page API; status: ${await editor.locator('#saveStatus').textContent()}`);
  assert.equal(pageActions.length, 2);
  assert.equal(pageActions[1].publish, true, 'page publication is an explicit, separate action');
  assert.ok(publishedDocument, 'the page snapshot becomes public only after page Publish');
  assert.equal(formActions.length, 2, 'page Publish does not repeat either Forms lifecycle action');

  await publicPage.reload();
  await publicPage.locator('[data-public-form-id]').waitFor();
  assert.equal(await publicPage.locator('[data-public-form-id]').count(), 1, `public renderer should mount the bound form; pageReads=${JSON.stringify(publicPageReads)} formReads=${JSON.stringify(publicFormReads)} errors=${JSON.stringify(publicErrors)} html=${await publicPage.locator('#content-canvas').innerHTML()}`);
  const region = publicPage.getByRole('region', { name: 'Kapcsolatfelvétel' });
  await region.waitFor();
  assert.equal(publicFormReads.at(-1)?.method, 'GET', 'the public renderer loads the published and bound form');
  await region.getByRole('textbox', { name: 'E-mail', exact: true }).fill('viewer@example.test');
  await region.getByRole('textbox', { name: 'Üzenet', exact: true }).fill('Együttműködési ajánlat');
  await region.getByLabel('Csatolmány', { exact: true }).setInputFiles({ name: 'csatolmany.png', mimeType: 'image/png', buffer: png });
  await region.getByRole('checkbox', { name: /Elfogadom az adatkezelési tájékoztatót/ }).check();
  await region.getByRole('button', { name: 'Küldés' }).click();
  await region.getByRole('status').filter({ hasText: 'Köszönjük a megkeresést.' }).waitFor();
  assert.equal(submissions.length, 1, 'the public form sends one submission');
  assert.deepEqual(submissions[0].values, { email: 'viewer@example.test', message: 'Együttműködési ajánlat', attachment: [uploadId] });
  assert.equal(uploads.length, 1, 'the bound public Form uploads one file before submission');
  assert.equal(uploads[0].formId, formId);
  assert.equal(uploads[0].pageId, pageId);
  assert.equal(uploads[0].fieldId, 'attachment');
  assert.match(uploads[0].contentType, /^multipart\/form-data; boundary=/);
  assert.equal(uploads[0].origin, base, 'the private upload is first-party same-origin');
  assert.equal(uploads[0].filename, 'csatolmany.png');
  assert.deepEqual(uploads[0].bytes, png);
  assert.equal((await publicPage.locator('body').innerHTML()).includes(uploadToken), false, 'the bearer upload token never enters the public DOM');
  assert.equal(submissions[0].consentAccepted, true);
  assert.equal(publicFormReads.at(-1)?.method, 'POST');
  assert.deepEqual(publicFormReads.map(read => read.pageId), Array(publicFormReads.length).fill(pageId), 'all public reads, upload and submission stay scoped to the published page binding');

  // An already-published Form remains on its immutable v1 definition while a
  // creator authors consent and metadata for v2. Neither Form Save nor page
  // Save may change what visitors currently see; only Form Publish advances
  // the public contract and the submission's consent snapshot.
  await insertedNode.click();
  await editor.locator('#inspectorTabContent').click();
  await editor.getByRole('textbox', { name: 'Űrlap neve' }).fill('Kapcsolat v2');
  await editor.getByRole('textbox', { name: 'Adatkezelési hozzájárulás szövege' }).fill('Hozzájárulok az új adatkezelési feltételekhez.');
  await editor.getByRole('textbox', { name: 'Adatkezelési tájékoztató verziója' }).fill('privacy-v2');
  await editor.getByRole('textbox', { name: 'Adatkezelési tájékoztató HTTPS hivatkozása' }).fill('https://creator.test/privacy-v2');
  const pageActionsBeforeFormEdit = pageActions.length;
  await editor.getByRole('button', { name: 'Űrlap piszkozat mentése' }).click();
  await editor.getByRole('status').filter({ hasText: /Űrlap piszkozat mentve/ }).waitFor();
  assert.deepEqual(formActions, ['save', 'publish', 'save'], 'editing a published Form creates a separate draft Save');
  assert.equal(publishedFormVersion, 2, 'saving the new definition does not advance the published version');
  assert.equal(publishedFormDefinition.name, 'Új kapcsolat', 'the published metadata remains on the v1 snapshot');
  assert.equal(publishedFormDefinition.consent.version, 'privacy-v1');
  assert.equal(pageActions.length, pageActionsBeforeFormEdit, 'Form Save does not implicitly save or publish the page');
  let publishedV1 = await publicRequest(publicPage, { method: 'GET', formId, pageId });
  assert.equal(publishedV1.status, 200);
  assert.equal(publishedV1.body.data.name, 'Új kapcsolat');
  assert.equal(publishedV1.body.data.definition.consent.text, 'Elfogadom az adatkezelési tájékoztatót.');
  assert.equal(publishedV1.body.data.definition.consent.version, 'privacy-v1');
  assert.equal(publishedV1.body.data.definition.consent.privacyUrl, 'https://creator.test/privacy');

  await editor.getByRole('button', { name: 'Űrlap publikálása' }).click();
  await editor.getByRole('status').filter({ hasText: /Űrlap publikálva|publikálva/ }).waitFor();
  assert.deepEqual(formActions, ['save', 'publish', 'save', 'publish']);
  assert.equal(publishedFormVersion, formVersion, 'only explicit Form Publish advances to v2');
  assert.equal(pageActions.length, pageActionsBeforeFormEdit, 'Form Publish does not publish the page');
  publishedV1 = await publicRequest(publicPage, { method: 'GET', formId, pageId });
  assert.equal(publishedV1.status, 200);
  assert.equal(publishedV1.body.data.name, 'Kapcsolat v2');
  assert.equal(publishedV1.body.data.version, 3);
  assert.equal(publishedV1.body.data.definition.consent.text, 'Hozzájárulok az új adatkezelési feltételekhez.');
  assert.equal(publishedV1.body.data.definition.consent.version, 'privacy-v2');
  assert.equal(publishedV1.body.data.definition.consent.privacyUrl, 'https://creator.test/privacy-v2');

  await publicPage.reload();
  const v2Region = publicPage.getByRole('region', { name: 'Kapcsolatfelvétel' });
  await v2Region.waitFor();
  assert.equal(await v2Region.getByRole('checkbox', { name: /Hozzájárulok az új adatkezelési feltételekhez/ }).count(), 1,
    'the public form renders the explicitly published v2 consent text');
  assert.equal(await v2Region.getByRole('link', { name: 'Adatkezelési tájékoztató' }).getAttribute('href'),
    'https://creator.test/privacy-v2');
  await v2Region.getByRole('textbox', { name: 'E-mail', exact: true }).fill('v2-viewer@example.test');
  await v2Region.getByRole('textbox', { name: 'Üzenet', exact: true }).fill('Új adatkezelési verzió elfogadása');
  await v2Region.getByLabel('Csatolmány', { exact: true }).setInputFiles({ name: 'csatolmany.png', mimeType: 'image/png', buffer: png });
  const requestsBeforeUncheckedSubmit = publicFormReads.length;
  await v2Region.getByRole('button', { name: 'Küldés' }).click();
  assert.equal(publicFormReads.length, requestsBeforeUncheckedSubmit, 'unchecked required consent blocks submission in the browser');
  assert.equal(submissions.length, 1, 'missing v2 consent creates no submission');
  const missingConsent = await publicRequest(publicPage, {
    method: 'SUBMIT', formId, pageId, loadedVersion: 3, uploadId: replacementUploadId, uploadToken: replacementUploadToken, consentAccepted: false
  });
  assert.equal(missingConsent.status, 400, 'the server rejects a crafted submission without required consent');
  assert.equal(submissions.length, 1, 'server-side consent rejection does not persist a submission');
  assert.equal(uploads.length, 1, 'server-side consent rejection does not create another upload');
  await v2Region.getByRole('checkbox', { name: /Hozzájárulok az új adatkezelési feltételekhez/ }).check();
  await v2Region.getByRole('button', { name: 'Küldés' }).click();
  await v2Region.getByRole('status').filter({ hasText: 'Köszönjük a megkeresést.' }).waitFor();
  assert.equal(submissions.length, 2, 'the accepted v2 form creates one new submission');
  assert.deepEqual(submissions[1].values, { email: 'v2-viewer@example.test', message: 'Új adatkezelési verzió elfogadása', attachment: [replacementUploadId] });
  assert.equal(submissions[1].consentAccepted, true);
  assert.equal(submissions[1].acceptedConsentText, 'Hozzájárulok az új adatkezelési feltételekhez.');
  assert.equal(submissions[1].acceptedConsentVersion, 'privacy-v2', 'the server-side snapshot records the published version, not client input');
  assert.ok(Number.isFinite(Date.parse(submissions[1].acceptedConsentAt)), 'the accepted consent snapshot records a server timestamp');
  assert.equal(submissions[1].formVersion, 3);
  assert.equal(submissions[1].pageId, pageId);
  assert.equal(submissions[1].pageRevisionId, publishedPageRevisionId);
  const v2Upload = uploads.at(-1);
  assert.equal(v2Upload.formVersion, 3);
  assert.equal(v2Upload.submissionId, 'submission-2', 'accepted consent consumes only the current v2 upload');
  assert.deepEqual(publicFormReads.map(read => read.pageId), Array(publicFormReads.length).fill(pageId), 'v2 reads and submission remain scoped to the published page binding');

  // The Editor's page Save remains a draft-only removal; only page Publish revokes the live binding.
  await insertedNode.click();
  const deleteConfirmation=editor.waitForEvent('dialog').then(dialog=>dialog.accept());
  await editor.keyboard.press('Delete');await deleteConfirmation;
  await editor.waitForFunction(() => document.querySelectorAll('.page-canvas .node[data-content-type="form"]').length === 0);
  await editor.locator('#save').click();
  await editor.waitForFunction(() => document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(pageActions.at(-1)?.publish, false, 'removing the Form and saving the page does not alter its public snapshot');
  assert.ok(Object.values(publishedDocument.pages[pageId].nodes).some(node => node.type === 'form'));
  assert.equal((await publicRequest(publicPage, { method: 'GET', formId, pageId })).status, 200,
    'the existing public Form remains available until an explicit page Publish');

  await publishPage(editor);
  assert.equal(pageActions.at(-1)?.publish, true, 'Form removal reaches the public snapshot only through explicit page Publish');
  assert.equal(Object.values(publishedDocument.pages[pageId].nodes).some(node => node.type === 'form'), false);
  assert.equal((await publicRequest(publicPage, { method: 'GET', formId, pageId })).status, 404, 'public Form GET is denied after its page binding is unpublished');
  assert.equal((await publicRequest(publicPage, { method: 'UPLOAD', formId, pageId, loadedVersion: 3, png })).status, 404, 'public upload is denied after its page binding is unpublished');
  assert.equal((await publicRequest(publicPage, { method: 'SUBMIT', formId, pageId, loadedVersion: 3, uploadId, uploadToken })).status, 404,
    'public submission is denied after its page binding is unpublished');
  assert.equal(uploads.length, 2, 'a revoked page binding cannot create another pending upload');
  assert.equal(submissions.length, 2, 'a revoked page binding cannot create another submission');

  await editor.locator('#leftTabElements').click();
  await editor.locator('#elementSearch').fill('Form');
  await editor.locator('#elementList .element').filter({ hasText: 'Form' }).first().click();
  const replacementNode = editor.locator('.page-canvas .node[data-content-type="form"]').first();
  await replacementNode.waitFor();
  await replacementNode.click();
  if (await editor.locator('#rightDock').evaluate(element => element.classList.contains('closed'))) await editor.locator('#openInspector').click();
  await editor.locator('#inspectorTabContent').click();
  await editor.getByRole('combobox', { name: 'Hozzárendelt űrlap' }).selectOption(formId);
  await editor.locator('#save').click();
  await editor.waitForFunction(() => document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
  assert.equal(pageActions.at(-1)?.publish, false, 're-adding a Form through the Editor is still a page-draft save');
  assert.equal(Object.values(publishedDocument.pages[pageId].nodes).some(node => node.type === 'form'), false,
    're-adding a Form does not silently change the published snapshot');
  assert.equal((await publicRequest(publicPage, { method: 'GET', formId, pageId })).status, 404,
    'the prior public snapshot remains unchanged until page Publish');

  await publishPage(editor);
  assert.equal(pageActions.at(-1)?.publish, true);
  assert.ok(Object.values(publishedDocument.pages[pageId].nodes).some(node => node.type === 'form'));
  await publicPage.reload();
  assert.equal((await publicRequest(publicPage, { method: 'GET', formId, pageId })).status, 200, 'the re-published binding exposes the Form again');
  assert.equal((await publicRequest(publicPage, { method: 'SUBMIT', formId, pageId, loadedVersion: 3, uploadId, uploadToken })).status, 404,
    'an upload token minted for the old page revision stays invalid after re-publication');
  assert.equal(submissions.length, 2, 'the old-revision token does not create a submission');
  assert.equal(uploads.length, 2, 'the stale token is rejected without creating a replacement upload');

  const freshUpload = await publicRequest(publicPage, { method: 'UPLOAD', formId, pageId, loadedVersion: 3, png });
  assert.equal(freshUpload.status, 201, 'the re-published Form can create a fresh upload');
  assert.equal(freshUpload.body.data.uploadId, '55555555-5555-4555-8555-555555555555');
  assert.equal(freshUpload.body.data.uploadToken, 'opaque-v2-upload-token');
  assert.equal((await publicRequest(publicPage, {
    method: 'SUBMIT', formId, pageId, loadedVersion: 3, uploadId: freshUpload.body.data.uploadId, uploadToken: freshUpload.body.data.uploadToken
  })).status, 200, 'a current-revision upload is accepted after explicit page re-publication');
  assert.equal(uploads.length, 3);
  assert.equal(submissions.length, 3);
  assert.notEqual(uploads[0].revisionId, uploads[2].revisionId, 'the first and re-published uploads are bound to different explicit page revisions');
});

async function publishPage(editor) {
  const response = editor.waitForResponse(candidate => new URL(candidate.url()).pathname === '/api/admin/editor' && candidate.request().method() === 'POST');
  await editor.locator('#publish').click();
  assert.equal((await response).status(), 200, 'explicit page Publish completes before changing the public snapshot');
}

async function publicRequest(page, { method, formId, pageId, png, uploadId, uploadToken, loadedVersion, consentAccepted = true }) {
  return page.evaluate(async ({ method, formId, pageId, bytes, uploadId, uploadToken, loadedVersion, consentAccepted }) => {
    const formUrl = `/api/public/forms?formId=${encodeURIComponent(formId)}&pageId=${encodeURIComponent(pageId)}`;
    let response;
    if (method === 'GET') {
      response = await fetch(formUrl);
    } else if (method === 'UPLOAD') {
      const data = new FormData();
      data.append('file', new Blob([new Uint8Array(bytes)], { type: 'image/png' }), 'revocation.png');
      response = await fetch(`/api/public/forms/uploads?formId=${formId}&pageId=${pageId}&fieldId=attachment`, { method: 'POST', headers: { 'X-Form-Version': String(loadedVersion) }, body: data });
    } else {
      response = await fetch(formUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'X-Form-Version': String(loadedVersion) },
        body: JSON.stringify({
          values: { email: 'viewer@example.test', message: 'Revision regression', attachment: [uploadId] },
          consentAccepted,
          uploads: [{ fieldId: 'attachment', uploadId, uploadToken }]
        })
      });
    }
    return { status: response.status, body: await response.json().catch(() => null) };
  }, { method, formId, pageId, bytes: png ? [...png] : [], uploadId, uploadToken, loadedVersion, consentAccepted });
}

async function readJson(request) {
  let body = '';
  for await (const chunk of request) body += chunk;
  return JSON.parse(body || '{}');
}

async function readMultipartFile(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const body = Buffer.concat(chunks);
  const boundary = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(request.headers['content-type'] || '');
  assert.ok(boundary, 'upload has a multipart boundary');
  const marker = Buffer.from(`--${boundary[1] || boundary[2]}\r\n`);
  const headerEnd = body.indexOf(Buffer.from('\r\n\r\n'));
  assert.ok(body.subarray(0, marker.length).equals(marker), 'exactly the first multipart part begins at the expected boundary');
  assert.ok(headerEnd > marker.length, 'multipart headers are present');
  const headers = body.subarray(marker.length, headerEnd).toString('utf8');
  const filename = /filename="([^"]+)"/i.exec(headers)?.[1];
  const bytesStart = headerEnd + 4;
  const footer = Buffer.from(`\r\n--${boundary[1] || boundary[2]}--\r\n`);
  const footerStart = body.lastIndexOf(footer);
  assert.ok(footerStart >= bytesStart, 'multipart body has a terminating boundary');
  return { filename, bytes: body.subarray(bytesStart, footerStart) };
}
