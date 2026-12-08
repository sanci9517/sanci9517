import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { chromium } from 'playwright';
import { createDocument } from '../../public/editor-v2/core/schema.js?v=20261202-editor-advanced-v1';
import { createEditorState, activePage } from '../../public/editor-v2/core/state.js?v=20261205-public-parity-v1';
import { execute } from '../../public/editor-v2/core/commands.js?v=20261205-public-parity-v1';

const formId = '11111111-1111-4111-8111-111111111111';
const token = 'pending-upload-token-opaque-01';
const uploadId = '22222222-2222-4222-8222-222222222222';
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

async function fixture(t, { conditional = false, fileFieldCount = 1, fileHelpText = '' } = {}) {
  const definition = {
    schemaVersion: 10, name: 'Kapcsolat',
    fields: [
      ...(conditional ? [{ id: 'include', type: 'checkbox', label: 'Csatolok fájlt', required: false }] : []),
      ...Array.from({ length: fileFieldCount }, (_, index) => ({ id: index ? `attachment-${index + 1}` : 'attachment', type: 'file', label: index ? `Csatolmány ${index + 1}` : 'Csatolmány', required: true, ...(fileHelpText && index === 0 ? { helpText: fileHelpText } : {}), ...(conditional ? { condition: { fieldId: 'include', equals: true } } : {}) }))
    ],
    consent: { text: 'Elfogadom az adatkezelést.', version: 'privacy-v1' },
    successMessage: 'Sikeres beküldés.', retentionDays: 30
  };
  const document = createDocument(), generatedPageId = document.activePageId, pageId = crypto.randomUUID();
  document.pages[pageId] = { ...document.pages[generatedPageId], id: pageId };
  delete document.pages[generatedPageId]; document.activePageId = pageId;
  const model = createEditorState(document), rootId = activePage(model).rootId;
  execute(model, { type: 'element.add', payload: { type: 'form', parentId: rootId, name: 'Kapcsolat', authored: true, props: { formId, formBindingVersion: 1, ariaLabel: 'Kapcsolatfelvételi űrlap' } } });
  const content = structuredClone(activePage(model));
  const uploads = [], deletes = [], submissions = [];
  let submitStatus = 503, holdSubmit = false, failNextUpload = false, resolveSubmitStarted, releasePending, formReads = 0;
  const publicRoot = resolve(import.meta.dirname, '../../public');
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const json = (data, status = 200) => { response.statusCode = status; response.setHeader('content-type', 'application/json; charset=utf-8'); response.end(JSON.stringify(data)); };
    if (url.pathname === '/api/public/pages') return json({ ok: true, data: { id: pageId, slug: 'upload-test', title: 'Teszt', description: '', content } });
    if (url.pathname === '/api/public/navigation') return json({ ok: true, data: { items: [] } });
    if (url.pathname === '/api/public/presentation') return json({ ok: true, data: { tokens: {} } });
    if (url.pathname === '/api/public/forms' && request.method === 'GET') { formReads++; return json({ ok: true, data: { id: formId, version: 1, definition } }); }
    if (url.pathname === '/api/public/forms/uploads' && request.method === 'POST') {
      assert.equal(request.headers['x-form-version'],'1');
      let body = Buffer.alloc(0); for await (const chunk of request) body = Buffer.concat([body, chunk]);
      uploads.push({ url, host: request.headers.host, contentType: request.headers['content-type'], body });
      if (failNextUpload) { failNextUpload = false; return json({ ok: false }, 503); }
      return json({ ok: true, data: { uploadId, uploadToken: token, displayName: 'safe-file.png', mimeType: 'image/png', sizeBytes: png.length } }, 201);
    }
    if (url.pathname === '/api/public/forms/uploads' && request.method === 'DELETE') {
      deletes.push({ url, token: request.headers['x-form-upload-token'] }); return json({ ok: true, data: { deleted: true } });
    }
    if (url.pathname === '/api/public/forms' && request.method === 'POST') {
      assert.equal(request.headers['x-form-version'],'1');
      let body = ''; for await (const chunk of request) body += chunk;
      submissions.push({ body: JSON.parse(body), key: request.headers['idempotency-key'] });
      resolveSubmitStarted?.(); resolveSubmitStarted = undefined;
      if (holdSubmit) await new Promise(resolveSubmit => { releasePending = resolveSubmit; });
      if (submitStatus !== 200) return json({ ok: false }, submitStatus);
      return json({ ok: true, data: { submitted: true, message: 'Sikeres beküldés.' } });
    }
    if (url.pathname.startsWith('/api/')) return json({ ok: true, data: {} });
    const assetPath = url.pathname === '/p/upload-test' ? '/visual-page.html' : url.pathname;
    const file = resolve(publicRoot, '.' + assetPath);
    if (!file.startsWith(publicRoot + '/')) return response.writeHead(403).end();
    try { response.setHeader('content-type', ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' })[extname(file)] || 'application/octet-stream'); response.end(await readFile(file)); }
    catch { response.writeHead(404).end(); }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined), args: ['--no-sandbox'] });
  t.after(async () => { await browser.close(); await new Promise(done => server.close(done)); });
  const page = await browser.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', error => { throw error; });
  return { page, base: `http://127.0.0.1:${server.address().port}`, uploads, deletes, submissions, formReads: () => formReads, setSubmitStatus: value => { submitStatus = value; }, failNextUpload: () => { failNextUpload = true; },
    setHoldSubmit: value => { holdSubmit = value; }, waitSubmitStarted: () => new Promise(resolveWait => { resolveSubmitStarted = resolveWait; }), releaseSubmit: () => releasePending?.() };
}

async function prepareSubmission(page) {
  await page.getByLabel('Elfogadom az adatkezelést.').check();
  return page.getByRole('button', { name: 'Küldés' });
}

test('public file fields retain both authored help and upload instructions in their accessible description', async t => {
  const fileHelpText = 'Csak a kérelmedhez tartozó dokumentumot válaszd ki. <img src=x onerror=alert(1)>';
  const f = await fixture(t, { fileHelpText }); await f.page.goto(f.base + '/p/upload-test');
  const region = f.page.getByRole('region', { name: 'Kapcsolatfelvételi űrlap' });
  const input = region.getByLabel('Csatolmány', { exact: true });
  const describedBy = (await input.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
  assert.equal(describedBy.length, 2, 'the file input describes both author guidance and upload status');
  const [helpId, statusId] = describedBy;
  const help = region.locator(`#${helpId}`);
  const status = region.locator(`#${statusId}`);
  assert.equal(await help.textContent(), fileHelpText);
  assert.equal(await help.locator('img').count(), 0, 'untrusted field-help text is not rendered as markup');
  assert.match(await status.textContent(), /5 MiB.*JPEG, PNG, WebP vagy PDF/);
  assert.equal(await input.getAttribute('aria-describedby'), `${helpId} ${statusId}`,
    'rendering the upload instructions must not replace the authored help reference');
  assert.equal(f.uploads.length, 0, 'accessible file-field rendering does not start an upload');
  assert.equal(f.submissions.length, 0, 'accessible file-field rendering does not submit the form');
});

test('transient file upload failure can be retried with the same selected file', async t => {
  const f = await fixture(t); await f.page.goto(f.base + '/p/upload-test');
  const region = f.page.getByRole('region', { name: 'Kapcsolatfelvételi űrlap' });
  await region.getByLabel('Csatolmány', { exact: true }).setInputFiles({ name: 'picture.png', mimeType: 'image/png', buffer: png });
  const submit = await prepareSubmission(f.page);
  f.failNextUpload();
  await submit.click();
  await region.getByRole('status').filter({ hasText: 'A fájl feltöltése nem sikerült' }).waitFor();
  assert.equal(f.uploads.length, 1, 'first request reached the upload service and failed once');
  assert.equal(f.submissions.length, 0, 'a form is not submitted without a successful upload');

  f.setSubmitStatus(200);
  await submit.click();
  await region.getByRole('status').filter({ hasText: 'Sikeres beküldés.' }).waitFor();
  assert.equal(f.uploads.length, 2, 'retry starts a fresh upload for the unchanged selected file');
  assert.equal(f.submissions.length, 1, 'the form submits once the upload succeeds');
  assert.deepEqual(f.submissions[0].body.uploads, [{ fieldId: 'attachment', uploadId, uploadToken: token }]);
});

test('file field uploads same-origin on submit, posts opaque reference, and reuses pending upload on retry', async t => {
  const f = await fixture(t); await f.page.goto(f.base + '/p/upload-test');
  const region = f.page.getByRole('region', { name: 'Kapcsolatfelvételi űrlap' });
  const input = region.getByLabel('Csatolmány', { exact: true });
  assert.equal(await input.getAttribute('accept'), 'image/jpeg,image/png,image/webp,application/pdf');
  assert.equal(await input.getAttribute('multiple'), null, 'one file is allowed per field');
  assert.equal(await region.locator('img,iframe,object,embed').count(), 0, 'selected files are never previewed inline');
  await input.setInputFiles({ name: 'picture.png', mimeType: 'image/png', buffer: png });
  const submit = await prepareSubmission(f.page);
  await submit.click();
  await region.getByRole('status').filter({ hasText: 'nem tudtuk fogadni' }).waitFor();
  assert.equal(f.uploads.length, 1);
  assert.match(f.uploads[0].contentType, /^multipart\/form-data; boundary=/);
  const uploadUrl = f.uploads[0].url;
  assert.equal(f.uploads[0].host, new URL(f.base).host, 'upload is same origin');
  assert.equal(uploadUrl.searchParams.get('formId'), formId);
  assert.equal(uploadUrl.searchParams.get('pageId')?.length, 36);
  assert.equal(uploadUrl.searchParams.get('fieldId'), 'attachment');
  assert.equal(f.submissions[0].body.values.attachment[0], uploadId);
  assert.deepEqual(f.submissions[0].body.uploads, [{ fieldId: 'attachment', uploadId, uploadToken: token }]);
  assert.equal(await f.page.locator('body').innerText().then(text => text.includes(token)), false, 'bearer token is never rendered');
  f.setSubmitStatus(200);
  await submit.click();
  await region.getByRole('status').filter({ hasText: 'Sikeres beküldés.' }).waitFor();
  assert.equal(f.uploads.length, 1, 'retry reuses the existing pending upload');
  assert.equal(f.submissions.length, 2);
  assert.deepEqual(f.submissions[1].body.uploads, f.submissions[0].body.uploads);
  assert.equal(f.submissions[1].key, f.submissions[0].key, 'unchanged payload keeps its idempotency key');
  assert.equal(await input.inputValue(), '', 'a successful submission clears the file input');
  assert.equal(await region.locator('.creator-form-upload-status').textContent(),
    'Egy fájl, legfeljebb 5 MiB. JPEG, PNG, WebP vagy PDF. A fájl nem jelenik meg előnézetként.',
    'a consumed upload no longer appears pending after the form resets');
});

test('changing a conditional file field discards its pending upload with token in header, not URL', async t => {
  const f = await fixture(t, { conditional: true }); await f.page.goto(f.base + '/p/upload-test');
  const region = f.page.getByRole('region', { name: 'Kapcsolatfelvételi űrlap' });
  await region.getByLabel('Csatolok fájlt').check();
  const input = region.getByLabel('Csatolmány', { exact: true });
  await input.setInputFiles({ name: 'picture.png', mimeType: 'image/png', buffer: png });
  await (await prepareSubmission(f.page)).click();
  await region.getByRole('status').filter({ hasText: 'nem tudtuk fogadni' }).waitFor();
  await region.getByLabel('Csatolok fájlt').uncheck();
  await f.page.waitForFunction(() => document.querySelector('[data-public-form-id]')?.textContent.includes('függő feltöltés törölve'));
  assert.equal(f.deletes.length, 1);
  assert.equal(f.deletes[0].url.searchParams.get('uploadId'), uploadId);
  assert.equal(f.deletes[0].url.searchParams.has('uploadToken'), false);
  assert.equal(f.deletes[0].token, token);
});

test('local validation rejects unsupported and oversized files before any upload', async t => {
  const f = await fixture(t); await f.page.goto(f.base + '/p/upload-test');
  const region = f.page.getByRole('region', { name: 'Kapcsolatfelvételi űrlap' }), input = region.getByLabel('Csatolmány');
  await input.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await (await prepareSubmission(f.page)).click();
  assert.equal(f.uploads.length, 0);
  assert.match(await region.getByRole('alert').innerText(), /Csatolmány: A fájltípus nem támogatott\./u,
    'the accessible error summary must explain the local file-type restriction, not just say the value is invalid');
  await input.setInputFiles({ name: 'large.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(5 * 1024 * 1024 + 1, 0) });
  await region.getByRole('button', { name: 'Küldés' }).click();
  assert.equal(f.uploads.length, 0);
  assert.match(await region.getByRole('alert').innerText(), /Csatolmány: A fájl mérete 1 bájt és 5 MiB között lehet\./u,
    'the accessible error summary must state the existing safe size bounds');
});

test('required privacy consent is checked before any file is uploaded', async t => {
  const f = await fixture(t); await f.page.goto(f.base + '/p/upload-test');
  const region = f.page.getByRole('region', { name: 'Kapcsolatfelvételi űrlap' });
  await region.getByLabel('Csatolmány', { exact: true }).setInputFiles({ name: 'picture.png', mimeType: 'image/png', buffer: png });
  await region.getByRole('button', { name: 'Küldés' }).click();
  assert.equal(f.uploads.length, 0, 'consent must be present before the browser starts a private upload');
  assert.equal(f.submissions.length, 0, 'invalid forms must not submit');
  assert.equal(await region.getByLabel('Elfogadom az adatkezelést.').isChecked(), false);
});

test('client refuses more than three selected files before starting any upload', async t => {
  const f = await fixture(t, { fileFieldCount: 4 }); await f.page.goto(f.base + '/p/upload-test');
  const region = f.page.getByRole('region', { name: 'Kapcsolatfelvételi űrlap' });
  for (let index = 1; index <= 4; index++) {
    await region.getByLabel(index === 1 ? 'Csatolmány' : `Csatolmány ${index}`, { exact: true }).setInputFiles({ name: `picture-${index}.png`, mimeType: 'image/png', buffer: png });
  }
  await (await prepareSubmission(f.page)).click();
  assert.equal(f.uploads.length, 0);
  assert.equal(f.submissions.length, 0);
  await region.getByRole('status').filter({ hasText: 'legfeljebb három fájl' }).waitFor();
});

test('form submit lock blocks duplicate sends while file is attached and submit is in flight', async t => {
  const f = await fixture(t); f.setSubmitStatus(200); f.setHoldSubmit(true);
  await f.page.goto(f.base + '/p/upload-test');
  const region = f.page.getByRole('region', { name: 'Kapcsolatfelvételi űrlap' });
  await region.getByLabel('Csatolmány').setInputFiles({ name: 'picture.png', mimeType: 'image/png', buffer: png });
  const submit = await prepareSubmission(f.page), started = f.waitSubmitStarted();
  await submit.click(); await started;
  assert.equal(f.uploads.length, 1); assert.equal(f.submissions.length, 1);
  await region.locator('form').evaluate(form => form.requestSubmit());
  assert.equal(f.submissions.length, 1, 'second submit is rejected while original request is pending');
  f.releaseSubmit(); await region.getByRole('status').filter({ hasText: 'Sikeres beküldés.' }).waitFor();
});

test('draft preview does not render upload controls or call forms endpoints', async t => {
  const f = await fixture(t); await f.page.goto(f.base + '/p/upload-test?preview=1&embed=1');
  await f.page.waitForTimeout(300);
  assert.match(await f.page.locator('body').innerText(), /előnézet|űrlap|404/i, 'page renderer loaded preview shell');
  await f.page.getByRole('note').filter({ hasText: 'előnézetben ki van kapcsolva' }).waitFor({ timeout: 3000 });
  assert.equal(await f.page.locator('input[type="file"]').count(), 0);
  assert.equal(f.formReads(), 0); assert.equal(f.uploads.length, 0); assert.equal(f.submissions.length, 0);
});
