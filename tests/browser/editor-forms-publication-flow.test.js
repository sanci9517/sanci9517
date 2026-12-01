import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { chromium } from 'playwright';
import { createDocument, createPage } from '../../public/editor-v2/core/schema.js';

const pageId = 'aaaaaaaa-1111-4111-8111-111111111111';
const formId = '22222222-2222-4222-8222-222222222222';

test('Editor Form selection and edit → explicit Form Save → Form Publish → page Save/Publish → public submission remain separate', async t => {
  const document = createDocument(createPage({ id: pageId, name: 'Űrlap próba', slug: 'form-flow' }));

  let draftDocument = structuredClone(document);
  let publishedDocument = null;
  let pageVersion = 1;
  const pageActions = [];
  let formDefinition = {
    schemaVersion: 1,
    name: 'Kapcsolat',
    fields: [
      { id: 'email', type: 'email', label: 'E-mail', required: true, maxLength: 254 },
      { id: 'message', type: 'textarea', label: 'Üzenet', required: true, maxLength: 500 }
    ],
    consent: { text: 'Elfogadom az adatkezelési tájékoztatót.', version: 'privacy-v1', privacyUrl: 'https://creator.test/privacy' },
    successMessage: 'Köszönjük a megkeresést.',
    retentionDays: 30
  };
  let formVersion = 1;
  let publishedFormVersion = null;
  let formStatus = 'draft';
  const formActions = [];
  const publicPageReads = [];
  const publicFormReads = [];
  const submissions = [];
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
      if (body.publish === true) publishedDocument = structuredClone(body.document);
      return json({ ok: true, data: { pageId, version: pageVersion, revisionId: `revision-${pageVersion}` } });
    }
    if (url.pathname === '/api/admin/forms' && request.method === 'GET' && !url.searchParams.has('formId')) {
      return json({ ok: true, data: [{ id: formId, name: formDefinition.name, status: formStatus, currentVersion: formVersion, publishedVersion: publishedFormVersion }] });
    }
    if (url.pathname === '/api/admin/forms' && request.method === 'GET' && url.searchParams.get('formId') === formId) {
      return json({ ok: true, data: { id: formId, name: formDefinition.name, status: formStatus, currentVersion: formVersion, publishedVersion: publishedFormVersion, definition: formDefinition, fileUploadsEnabled: false } });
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
      const isBoundAndPublic = Boolean(publishedDocument && publishedFormNode && formStatus === 'published' && publishedFormVersion === formVersion);
      if (!isBoundAndPublic) return json({ ok: false, error: { message: 'Not found' } }, 404);
      if (request.method === 'GET') return json({ ok: true, data: { id: formId, name: formDefinition.name, version: publishedFormVersion, definition: formDefinition } });
      if (request.method === 'POST') {
        const body = await readJson(request);
        submissions.push(body);
        assert.equal(body.consentAccepted, true);
        return json({ ok: true, data: { submitted: true, message: formDefinition.successMessage } });
      }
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
  await publicPage.waitForTimeout(250);
  assert.equal(await publicPage.locator('[data-public-form-id]').count(), 1, `public renderer should mount the bound form; pageReads=${JSON.stringify(publicPageReads)} formReads=${JSON.stringify(publicFormReads)} errors=${JSON.stringify(publicErrors)} html=${await publicPage.locator('#content-canvas').innerHTML()}`);
  const region = publicPage.getByRole('region', { name: 'Kapcsolatfelvétel' });
  await region.waitFor();
  assert.equal(publicFormReads.at(-1)?.method, 'GET', 'the public renderer loads the published and bound form');
  await region.getByRole('textbox', { name: 'E-mail', exact: true }).fill('viewer@example.test');
  await region.getByRole('textbox', { name: 'Üzenet', exact: true }).fill('Együttműködési ajánlat');
  await region.getByRole('checkbox', { name: /Elfogadom az adatkezelési tájékoztatót/ }).check();
  await region.getByRole('button', { name: 'Küldés' }).click();
  await region.getByRole('status').filter({ hasText: 'Köszönjük a megkeresést.' }).waitFor();
  assert.equal(submissions.length, 1, 'the public form sends one submission');
  assert.deepEqual(submissions[0].values, { email: 'viewer@example.test', message: 'Együttműködési ajánlat' });
  assert.equal(submissions[0].consentAccepted, true);
  assert.equal(publicFormReads.at(-1)?.method, 'POST');
});

async function readJson(request) {
  let body = '';
  for await (const chunk of request) body += chunk;
  return JSON.parse(body || '{}');
}
