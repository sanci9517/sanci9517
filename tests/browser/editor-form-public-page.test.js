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
const formDefinition = {
  schemaVersion: 4, name: 'Kapcsolat',
  fields: [
    { id: 'email', type: 'email', label: 'E-mail', required: true, maxLength: 254 },
    { id: 'message', type: 'textarea', label: 'Üzenet', required: true, maxLength: 2000 },
    { id: 'topic', type: 'select', label: 'Téma', required: true, options: ['Együttműködés', 'Egyéb'] },
    { id: 'updates', type: 'checkbox', label: 'Kérek híreket', required: false },
    { id: 'contact', type: 'radio', label: 'Kapcsolat módja', required: true, options: ['E-mail', 'Telefon'] },
    { id: 'event-date', type: 'date', label: 'Időpont', required: true },
    { id: 'phone', type: 'tel', label: 'Telefonszám', required: false, maxLength: 40 },
    { id: 'viewers', type: 'number', label: 'Nézőszám', required: false, min: 0, max: 500 },
    { id: 'intensity', type: 'slider', label: 'Intenzitás', required: true, min: 0, max: 10, step: 0.5 },
    { id: 'website', type: 'url', label: 'Weboldal', required: false, maxLength: 2048 }
  ],
  consent: { text: 'Elfogadom az adatkezelési <szabályokat>.', version: 'privacy-v1', privacyUrl: 'https://creator.test/privacy' },
  successMessage: 'Köszönöm a megkeresést.', retentionDays: 30
};

async function fixture(t, { withSubmitInteraction = false, submitAction = null, definitionOverride = null, touch = false, multipleForms = false, stateStyles = false } = {}) {
  let activeDefinition = definitionOverride || formDefinition;
  let activeVersion = 1;
  const document = createDocument();
  const generatedPageId = document.activePageId;
  const pageId = crypto.randomUUID();
  document.pages[pageId] = { ...document.pages[generatedPageId], id: pageId };
  delete document.pages[generatedPageId];
  document.activePageId = pageId;
  const model = createEditorState(document);
  const rootId = activePage(model).rootId;
  execute(model, { type: 'element.add', payload: { type: 'form', parentId: rootId, name: 'Kapcsolatfelvétel', authored: true, props: { formId, formBindingVersion: 1, ariaLabel: 'Írj a Sanci9517-nek' } } });
  const formNodeId = model.selection.primaryId;
  const applyFormStates=nodeId=>{
    if(!stateStyles)return;
    for(const [state,color] of Object.entries({loading:'#123456',submitting:'#234567',success:'#345678',error:'#456789',hover:'#abcdef'})){
      execute(model,{type:'states.set',payload:{nodeId,state,device:'desktop',patch:{backgroundColor:color,...(state==='submitting'?{scale:'0.95'}:{})}}});
    }
  };
  applyFormStates(formNodeId);
  if (multipleForms) {
    execute(model, { type: 'element.add', payload: { type: 'form', parentId: rootId, name: 'Második kapcsolatfelvétel', authored: true, props: { formId, formBindingVersion: 1, ariaLabel: 'Második kapcsolatfelvétel' } } });
    applyFormStates(model.selection.primaryId);
  }
  let tabsId = null;
  if (withSubmitInteraction) {
    execute(model, { type: 'element.add', payload: { type: 'tabs', parentId: rootId, name: 'Következő lépés' } });
    tabsId = model.selection.primaryId;
    execute(model, { type: 'content.properties.set', payload: { nodeId: tabsId, patch: { ariaLabel: 'Következő lépés', items: [{ title: 'Első', text: 'Első lépés' }, { title: 'Második', text: 'Második lépés' }] } } });
    activePage(model).nodes[formNodeId].interactions = [{ schemaVersion: 1, event: 'submit', action: 'select-tab', targetId: tabsId, itemIndex: 1 }];
  }
  let resultTargetId = null;
  if (submitAction) {
    const type=submitAction==='select-carousel-slide'?'carousel':'accordion';
    execute(model,{type:'element.add',payload:{type,parentId:rootId,name:'Sikeres beküldés eredménye'}});
    resultTargetId=model.selection.primaryId;
    const patch=type==='carousel'?{ariaLabel:'Eredményképek',slidePicker:true,items:[{src:'/first.jpg',alt:'Első kép'},{src:'/second.jpg',alt:'Második kép'}]}:{ariaLabel:'Eredményrészletek',singleOpen:true,openFirst:true,items:[{title:'Első rész',text:'Első tartalom'},{title:'Eredmény',text:'Sikeres beküldés'}]};
    execute(model,{type:'content.properties.set',payload:{nodeId:resultTargetId,patch}});
    execute(model,{type:'element.update',payload:{nodeId:formNodeId,patch:{interactions:[{schemaVersion:1,event:'submit',action:submitAction,targetId:resultTargetId,itemIndex:1}]}}});
  }
  const publishedPage = structuredClone(activePage(model));
  const draftPage = structuredClone(publishedPage);
  let formGetCount = 0;
  let formReadOutcome = 'success';
  const submissions = [];
  const submissionKeys = [];
  const submissionVersions = [];
  const acceptedSubmissions = new Map();
  let submissionOutcome = 'success';
  let resolveSubmissionStarted;
  let releasePendingSubmission;
  const publicRoot = resolve(import.meta.dirname, '../../public');
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const json = (data, status = 200) => { response.statusCode = status; response.setHeader('content-type', 'application/json; charset=utf-8'); response.end(JSON.stringify(data)); };
    if (url.pathname === '/api/public/pages') {
      const content = url.searchParams.get('preview') === '1' ? draftPage : publishedPage;
      return json({ ok: true, data: { id: pageId, slug: 'forms-test', title: 'Tesztoldal', description: '', content } });
    }
    if (url.pathname === '/api/public/navigation') return json({ ok: true, data: { items: [] } });
    if (url.pathname === '/api/public/presentation') return json({ ok: true, data: { tokens: {} } });
    if (url.pathname === '/api/public/forms') {
      if (request.method === 'GET') { formGetCount++; if(formReadOutcome==='failure')return json({ok:false,error:{message:'private failure detail'}},503); return json({ ok: true, data: { id: formId, name: activeDefinition.name, version: activeVersion, definition: activeDefinition } }); }
      if (request.method === 'POST') {
        let body = ''; for await (const chunk of request) body += chunk;
        const values = JSON.parse(body), key = request.headers['idempotency-key'];
        submissions.push(values); submissionKeys.push(key); submissionVersions.push(request.headers['x-form-version']);
        if(request.headers['x-form-version']!==String(activeVersion))return json({ok:false,error:{code:'FORM_PUBLICATION_CHANGED'}},409);
        resolveSubmissionStarted?.(); resolveSubmissionStarted = undefined;
        if (submissionOutcome === 'failure-400') {
          return json({ ok: false, error: { message: 'Sensitive internal validation details must never reach the visitor.' } }, 400);
        }
        if (submissionOutcome === 'failure-409') {
          return json({ ok: false, error: { message: 'Sensitive internal conflict detail must never reach the visitor.' } }, 409);
        }
        if (submissionOutcome === 'malformed-success') return json({ok:true,data:{submitted:false,message:'Do not display this as a success'}});
        if (submissionOutcome === 'delayed-success') await new Promise(resolve => { releasePendingSubmission = resolve; });
        if (submissionOutcome === 'accepted-response-lost') {
          if (!acceptedSubmissions.has(key)) {
            acceptedSubmissions.set(key, values);
            return json({ ok: false, error: { message: 'A válasz elveszett.' } }, 503);
          }
          if (JSON.stringify(acceptedSubmissions.get(key)) !== JSON.stringify(values)) {
            return json({ ok: false, error: { code: 'IDEMPOTENCY_KEY_REUSED' } }, 409);
          }
          return json({ ok: true, data: { submitted: true, message: activeDefinition.successMessage } });
        }
        if (!['success', 'delayed-success'].includes(submissionOutcome)) {
          const status = submissionOutcome === 'failure-429' ? 429 : 503;
          return json({ ok: false, error: { message: 'Sensitive internal service detail must never reach the visitor.' } }, status);
        }
        acceptedSubmissions.set(key, values);
        return json({ ok: true, data: { submitted: true, message: activeDefinition.successMessage } });
      }
    }
    if (url.pathname.startsWith('/api/')) return json({ ok: true, data: {} });
    const assetPath = url.pathname === '/p/forms-test' ? '/visual-page.html' : url.pathname;
    const file = resolve(publicRoot, '.' + assetPath);
    if (!file.startsWith(publicRoot + '/')) return response.writeHead(403).end();
    try {
      response.setHeader('content-type', ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' })[extname(file)] || 'application/octet-stream');
      response.end(await readFile(file));
    } catch { response.writeHead(404).end(); }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  let browser;
  t.after(async () => { try { await browser?.close(); } finally { server.closeAllConnections(); await new Promise(done => server.close(done)); } });
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined), args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, ...(touch ? { isMobile: true, hasTouch: true } : {}) });
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => { throw error; });
  return { page, base: `http://127.0.0.1:${server.address().port}`, submissions, submissionKeys, submissionVersions,
    acceptedSubmissionCount: () => acceptedSubmissions.size, getFormReads: () => formGetCount, tabsId, resultTargetId, formNodeId,
    setSubmissionOutcome: outcome => { submissionOutcome = outcome; },
    setFormReadOutcome: outcome => { formReadOutcome = outcome; },
    publishForm: definition => { activeDefinition=definition;activeVersion++; },
    waitForSubmissionStart: () => new Promise(resolve => { resolveSubmissionStarted = resolve; }),
    releaseSubmission: () => releasePendingSubmission?.() };
}

test('a stale open browser cannot silently agree to the new published consent policy', async t => {
  const original = {...formDefinition,fields:[{id:'message',type:'text',label:'Üzenet',required:true,maxLength:100}],consent:{text:'Régi adatkezelési feltételek.',version:'old'}};
  const f = await fixture(t,{definitionOverride:original});
  await f.page.goto(f.base+'/p/forms-test');
  const region = f.page.getByRole('region',{name:'Írj a Sanci9517-nek'});
  await region.getByLabel('Üzenet').fill('Ne veszítsük el a beírt üzenetet.');
  await region.getByLabel('Régi adatkezelési feltételek.').check();
  f.publishForm({...original,consent:{text:'Új adatkezelési feltételek.',version:'new'}});
  await region.getByRole('button',{name:'Küldés'}).click();
  await region.getByRole('status').filter({hasText:'frissítsd az oldalt'}).waitFor();
  assert.equal(f.acceptedSubmissionCount(),0);
  assert.deepEqual(f.submissionVersions,['1']);
  assert.equal(await region.getByLabel('Üzenet').inputValue(),'Ne veszítsük el a beírt üzenetet.');
  await f.page.reload();
  await region.getByLabel('Üzenet').fill('Új hozzájárulás szerinti üzenet.');
  const consent=region.getByLabel('Új adatkezelési feltételek.');
  assert.equal(await consent.isChecked(),false,'the newly published consent always needs a new explicit check');
  await consent.check();
  await region.getByRole('button',{name:'Küldés'}).click();
  await region.getByRole('status').filter({hasText:original.successMessage}).waitFor();
  assert.deepEqual(f.submissionVersions,['1','2']);
  assert.equal(f.acceptedSubmissionCount(),1);
});

test('multiple public forms keep field IDs and accessible group labels scoped to each form instance', async t => {
  const f = await fixture(t, { multipleForms: true });
  await f.page.goto(f.base + '/p/forms-test');

  const firstRegion = f.page.getByRole('region', { name: 'Írj a Sanci9517-nek' });
  const secondRegion = f.page.getByRole('region', { name: 'Második kapcsolatfelvétel' });
  await firstRegion.waitFor();
  await secondRegion.waitFor();
  await f.page.waitForFunction(() => document.querySelectorAll('form[data-public-form-runtime="1"]').length === 2);

  const associations = await f.page.locator('form[data-public-form-runtime="1"]').evaluateAll(forms => {
    const ids = forms.flatMap(form => [...form.querySelectorAll('[id]')].map(element => element.id));
    const radioGroups = forms.map(form => {
      const group = form.querySelector('.creator-form-radio-group');
      const labelId = group?.getAttribute('aria-labelledby');
      const localCaption = labelId ? group?.querySelector(`[id="${CSS.escape(labelId)}"]`) : null;
      return { labelId, belongsToGroup: Boolean(localCaption), documentResolvesToLocalCaption: Boolean(localCaption && document.getElementById(labelId) === localCaption) };
    });
    return { ids, duplicates: ids.filter((id, index) => ids.indexOf(id) !== index), uniqueIds: new Set(ids).size === ids.length, radioGroups };
  });
  assert.equal(associations.uniqueIds, true, `each rendered form instance needs document-unique field/caption IDs: ${associations.duplicates.join(', ')}`);
  assert.deepEqual(associations.radioGroups.map(group => group.belongsToGroup), [true, true], 'each radio group name must point to its own caption');
  assert.deepEqual(associations.radioGroups.map(group => group.documentResolvesToLocalCaption), [true, true], 'aria-labelledby must resolve to each group’s own caption across the whole page');

  const firstChoice = firstRegion.getByRole('radio', { name: 'Telefon', exact: true });
  const secondChoice = secondRegion.getByRole('radio', { name: 'E-mail', exact: true });
  await firstChoice.check();
  await secondChoice.check();
  assert.equal(await firstChoice.isChecked(), true, 'a choice in another form must not clear this form');
  assert.equal(await secondChoice.isChecked(), true);
});

test('public form renders only data, enforces browser consent and submits first-party values', async t => {
  const f = await fixture(t);
  await f.page.goto(f.base + '/p/forms-test');
  const region = f.page.getByRole('region', { name: 'Írj a Sanci9517-nek' });
  await region.waitFor();
  await region.getByRole('textbox', { name: 'E-mail', exact: true }).fill('creator@example.test');
  await f.page.getByLabel('Üzenet', { exact: true }).fill('Szia, együttműködnék.');
  await f.page.getByLabel('Téma', { exact: true }).selectOption('Együttműködés');
  await f.page.getByLabel('Kérek híreket', { exact: true }).check();
  assert.equal(await region.getByRole('group', { name: 'Kapcsolat módja' }).count(), 1, 'radio choices expose an accessible group name');
  await region.getByLabel('Telefon', { exact: true }).check();
  const eventDate = region.getByLabel('Időpont', { exact: true });
  assert.equal(await eventDate.getAttribute('type'), 'date', 'date fields use the native date input');
  await eventDate.fill('2024-02-29');
  const phone = region.getByLabel('Telefonszám', { exact: true });
  assert.equal(await phone.getAttribute('type'), 'tel', 'phone fields use the native telephone input');
  assert.equal(await phone.getAttribute('autocomplete'), 'tel', 'phone fields opt into the browser telephone autofill');
  assert.equal(await phone.getAttribute('maxlength'), '40', 'phone fields preserve the server-side bounded length');
  await phone.fill('+36 (30) 123-4567');
  const viewers = region.getByLabel('Nézőszám', { exact: true });
  assert.equal(await viewers.getAttribute('type'), 'number', 'number fields use the native numeric input');
  assert.equal(await viewers.getAttribute('step'), 'any', 'number fields accept decimal values without an implicit integer-only constraint');
  assert.equal(await viewers.getAttribute('min'), '0', 'number fields expose the schema minimum to native validation');
  assert.equal(await viewers.getAttribute('max'), '500', 'number fields expose the schema maximum to native validation');
  await viewers.fill('125.5');
  const intensity = region.getByLabel('Intenzitás', { exact: true });
  assert.equal(await intensity.getAttribute('type'), 'range', 'slider fields use a native accessible range control');
  assert.equal(await intensity.getAttribute('min'), '0');
  assert.equal(await intensity.getAttribute('max'), '10');
  assert.equal(await intensity.getAttribute('step'), '0.5');
  const intensityOutput = region.locator('.creator-form-slider-value');
  assert.equal(await intensityOutput.getAttribute('for'), await intensity.getAttribute('id'), 'the current value is associated with the range input');
  assert.equal(await intensityOutput.textContent(), '5', 'the range starts at the midpoint of its configured bounds');
  await intensity.evaluate(element => { element.value = '6.5'; element.dispatchEvent(new Event('input', { bubbles: true })); });
  assert.equal(await intensityOutput.textContent(), '6.5', 'the visible output follows user changes without HTML interpretation');
  const website = region.getByLabel('Weboldal', { exact: true });
  assert.equal(await website.getAttribute('type'), 'url', 'URL fields use native browser URL validation');
  assert.equal(await website.getAttribute('maxlength'), '2048');
  await website.fill('https://creator.test/portfolio');
  assert.equal(await region.locator('img,script,b').count(), 0, 'form copy is rendered as text, not interpreted markup');
  assert.equal(await region.locator('.creator-form-consent a').count(), 0, 'privacy link is not nested in the checkbox label');
  const privacyLink = region.getByRole('link', { name: 'Adatkezelési tájékoztató' });
  assert.equal(await privacyLink.getAttribute('href'), 'https://creator.test/privacy');
  assert.deepEqual((await privacyLink.getAttribute('rel')).split(/\s+/).sort(), ['noopener', 'noreferrer'],
    'the external privacy destination must not get an opener or the submitting page URL as referrer');
  await viewers.fill('501');
  await region.getByLabel('Elfogadom az adatkezelési <szabályokat>.').check();
  await region.getByRole('button', { name: 'Küldés' }).click();
  assert.equal(f.submissions.length, 0, 'native numeric bounds prevent an out-of-range public submission');
  assert.match(await region.getByRole('alert').textContent(), /Nézőszám/);
  await viewers.fill('125.5');
  await region.getByLabel('Elfogadom az adatkezelési <szabályokat>.').uncheck();
  await region.getByRole('button', { name: 'Küldés' }).click();
  assert.equal(f.submissions.length, 0, 'required consent blocks a public submit');
  await region.getByLabel('Elfogadom az adatkezelési <szabályokat>.').check();
  await region.getByRole('button', { name: 'Küldés' }).click();
  await region.getByRole('status').filter({ hasText: 'Köszönöm a megkeresést.' }).waitFor();
  assert.equal(f.submissions.length, 1);
  assert.deepEqual(f.submissions[0], {
    values: { email: 'creator@example.test', message: 'Szia, együttműködnék.', topic: 'Együttműködés', updates: true, contact: 'Telefon', 'event-date': '2024-02-29', phone: '+36 (30) 123-4567', viewers: '125.5', intensity: '6.5', website: 'https://creator.test/portfolio' },
    consentAccepted: true,
    website: ''
  });
  assert.equal(f.getFormReads(), 1);
});

test('public Forms number bounds use numeric rather than date-specific validation copy', async t => {
  const definitionOverride = {
    ...structuredClone(formDefinition),
    fields: [{ id: 'viewers', type: 'number', label: 'Nézőszám', required: true, min: 1, max: 10 }],
  };
  const f = await fixture(t, { definitionOverride });
  await f.page.goto(f.base + '/p/forms-test');
  const region = f.page.getByRole('region', { name: 'Írj a Sanci9517-nek' });
  await region.waitFor();
  const viewers = region.getByLabel('Nézőszám', { exact: true });
  await viewers.fill('0');
  await region.getByLabel('Elfogadom az adatkezelési <szabályokat>.').check();
  await region.getByRole('button', { name: 'Küldés' }).click();
  assert.equal(f.submissions.length, 0, 'a value below minimum never reaches the submission endpoint');
  assert.match(await region.getByRole('alert').textContent(), /nem lehet kisebb a megadott minimumnál/u);
  assert.doesNotMatch(await region.getByRole('alert').textContent(), /korábbi/u);

  await viewers.fill('11');
  await region.getByRole('button', { name: 'Küldés' }).click();
  assert.equal(f.submissions.length, 0, 'a value above maximum never reaches the submission endpoint');
  assert.match(await region.getByRole('alert').textContent(), /nem lehet nagyobb a megadott maximumnál/u);
  assert.doesNotMatch(await region.getByRole('alert').textContent(), /későbbi/u);
});

test('EDT-019 public Forms wraps long touch-only radio, checkbox-group and consent copy without overflow', async t => {
  const longOption = 'Érdekelnek a közösségi eseményekről, fejlesztési hírekről és új videókról szóló értesítések.';
  const longCheckboxOption = 'Kérem a személyes értesítéseket az összes nyilvános élő adásról és visszanézhető tartalomról'.replaceAll(' ', '');
  const longRadioOption = longCheckboxOption;
  const definitionOverride = {
    ...structuredClone(formDefinition),
    schemaVersion: 6,
    fields: [
      ...formDefinition.fields,
      { id: 'update-channel', type: 'radio', label: 'Értesítési mód', required: false, options: [longRadioOption] },
      { id: 'updates-topics', type: 'checkbox_group', label: 'Érdeklődési területek', required: false, options: [longOption, longCheckboxOption] },
    ],
  };
  const f = await fixture(t, { touch: true, definitionOverride });
  await f.page.goto(f.base + '/p/forms-test');
  const region = f.page.getByRole('region', { name: 'Írj a Sanci9517-nek' });
  await region.waitFor();
  await f.page.evaluate(() => {
    window.__formPointerTypes = [];
    document.addEventListener('pointerdown', event => window.__formPointerTypes.push(event.pointerType), true);
  });

  const email = region.getByRole('textbox', { name: 'E-mail', exact: true });
  await email.tap();
  assert.equal(await email.evaluate(element => document.activeElement === element), true, 'touch reaches the labeled email control');
  await email.fill('creator@example.test');
  await region.getByLabel('Üzenet', { exact: true }).fill('Szia');
  await region.getByLabel('Téma', { exact: true }).selectOption('Együttműködés');
  await region.getByLabel('Időpont', { exact: true }).fill('2026-12-01');
  await region.getByRole('group', { name: 'Kapcsolat módja' }).getByLabel('Telefon', { exact: true }).tap();
  assert.equal(await region.getByLabel('Telefon', { exact: true }).isChecked(), true, 'the radio option activates by touch');
  const radioGroup = region.getByRole('group', { name: 'Értesítési mód' });
  const longRadioInput = radioGroup.getByLabel(longRadioOption, { exact: true });
  await longRadioInput.tap();
  assert.equal(await longRadioInput.isChecked(), true, 'the long radio option activates by touch');
  const checkboxGroup = region.getByRole('group', { name: 'Érdeklődési területek' });
  const longOptionInput = checkboxGroup.getByLabel(`Érdeklődési területek: ${longOption}`);
  await longOptionInput.tap();
  assert.equal(await longOptionInput.isChecked(), true, 'the checkbox-group option activates by touch');
  const longCheckboxInput = checkboxGroup.getByLabel(`Érdeklődési területek: ${longCheckboxOption}`);
  await longCheckboxInput.tap();
  assert.equal(await longCheckboxInput.isChecked(), true, 'the unbroken checkbox-group option activates by touch');
  const consent = region.getByLabel('Elfogadom az adatkezelési <szabályokat>.');
  await consent.tap();
  assert.equal(await consent.isChecked(), true, 'the consent target activates by touch');
  await region.getByRole('button', { name: 'Küldés' }).tap();
  await region.getByRole('status').filter({ hasText: 'Köszönöm a megkeresést.' }).waitFor();

  const consentLabelWidth = await consent.evaluate(input => {
    const label = input.closest('.creator-form-consent');
    const text = label?.querySelector('span');
    return { clientWidth: label?.clientWidth, scrollWidth: label?.scrollWidth, textWidth: text?.clientWidth, textScrollWidth: text?.scrollWidth };
  });
  const longOptionWidth = await longOptionInput.evaluate(input => {
    const text = input.parentElement.querySelector('span');
    return { clientWidth: input.parentElement.clientWidth, scrollWidth: input.parentElement.scrollWidth, textWidth: text.clientWidth, textScrollWidth: text.scrollWidth };
  });
  const longCheckboxOptionWidth = await longCheckboxInput.evaluate(input => {
    const text = input.parentElement.querySelector('span');
    return { clientWidth: input.parentElement.clientWidth, scrollWidth: input.parentElement.scrollWidth, textWidth: text.clientWidth, textScrollWidth: text.scrollWidth };
  });
  const longRadioOptionWidth = await longRadioInput.evaluate(input => {
    const text = input.parentElement.querySelector('span');
    return { clientWidth: input.parentElement.clientWidth, scrollWidth: input.parentElement.scrollWidth, textWidth: text.clientWidth, textScrollWidth: text.scrollWidth };
  });
  const layout = await f.page.evaluate(() => ({
    viewportWidth: document.documentElement.clientWidth,
    documentWidth: document.documentElement.scrollWidth,
    pointerTypes: window.__formPointerTypes,
  }));
  assert.ok(consentLabelWidth.textWidth > 0 && consentLabelWidth.textScrollWidth <= consentLabelWidth.textWidth,
    `the consent copy fits its touch label without clipping: ${JSON.stringify(consentLabelWidth)}`);
  assert.ok(longOptionWidth.textWidth > 0 && longOptionWidth.textScrollWidth <= longOptionWidth.textWidth,
    `the long checkbox-group copy wraps inside its touch target: ${JSON.stringify(longOptionWidth)}`);
  assert.ok(longCheckboxOptionWidth.textWidth > 0 && longCheckboxOptionWidth.textScrollWidth <= longCheckboxOptionWidth.textWidth,
    `the unbroken checkbox-group copy wraps inside its touch target: ${JSON.stringify(longCheckboxOptionWidth)}`);
  assert.ok(longRadioOptionWidth.textWidth > 0 && longRadioOptionWidth.textScrollWidth <= longRadioOptionWidth.textWidth,
    `the long radio option copy wraps inside its touch target: ${JSON.stringify(longRadioOptionWidth)}`);
  assert.ok(layout.documentWidth <= layout.viewportWidth, `the touch form does not force horizontal page scrolling: ${JSON.stringify(layout)}`);
  assert.ok(layout.pointerTypes.includes('touch'), 'the flow exercised real emulated touch pointer events');
  assert.equal(f.submissions.length, 1, 'touch submission is sent once');
  assert.equal(f.submissions[0].values.consentAccepted, undefined, 'consent remains a separate top-level request contract');
  assert.deepEqual(f.submissions[0].values['updates-topics'], [longOption, longCheckboxOption], 'both wrapped checkbox values reach the submission contract');
  assert.equal(f.submissions[0].consentAccepted, true, 'the server receives the explicit consent decision');
});

test('public form uses the configured generic message for retryable failures as inert accessible text', async t => {
  const failureMessage = '<img src=x onerror=alert(1)> Kérjük, próbáld később újra.';
  const definitionOverride = { ...structuredClone(formDefinition), schemaVersion: 8, errorMessage: failureMessage };
  const f = await fixture(t, { definitionOverride });
  await f.page.goto(f.base + '/p/forms-test');
  const region = f.page.getByRole('region', { name: 'Írj a Sanci9517-nek' });
  await region.waitFor();
  await region.getByRole('textbox', { name: 'E-mail', exact: true }).fill('creator@example.test');
  await region.getByLabel('Üzenet', { exact: true }).fill('Próbaüzenet.');
  await region.getByLabel('Téma', { exact: true }).selectOption('Együttműködés');
  await region.getByRole('group', { name: 'Kapcsolat módja' }).getByLabel('E-mail', { exact: true }).check();
  await region.getByLabel('Időpont').fill('2024-02-29');
  await region.getByLabel('Elfogadom az adatkezelési <szabályokat>.').check();

  for (const outcome of ['failure-503', 'failure-429']) {
    f.setSubmissionOutcome(outcome);
    await region.getByRole('button', { name: 'Küldés' }).click();
    const status = region.locator('p.creator-form-status[role="status"]');
    await status.filter({ hasText: 'Kérjük, próbáld később újra.' }).waitFor();
    assert.equal(await status.textContent(), failureMessage, `${outcome} uses only the configured generic copy`);
    assert.equal(await status.locator('img').count(), 0, 'configured copy is never interpreted as markup');
    assert.equal(await status.textContent().then(text => text.includes('Sensitive internal service detail')), false,
      'server diagnostics never reach the public page');
  }
  f.setSubmissionOutcome('failure-400');
  await region.getByRole('button', { name: 'Küldés' }).click();
  const validationStatus = region.locator('p.creator-form-status[role="status"]');
  await validationStatus.getByText('A beküldés egy vagy több mezőjét ellenőrizd, majd próbáld újra.', { exact: true }).waitFor();
  assert.equal(await validationStatus.locator('img').count(), 0, 'field-validation failures remain inert status text');
  assert.equal(await validationStatus.textContent().then(text => text.includes(failureMessage)), false,
    'the generic retry message does not replace actionable field-validation feedback');
  assert.equal(await validationStatus.textContent().then(text => text.includes('Sensitive internal validation details')), false,
    'validation diagnostics never reach the public page');
  f.setSubmissionOutcome('failure-409');
  await region.getByRole('button', { name: 'Küldés' }).click();
  const conflictStatus = region.locator('p.creator-form-status[role="status"]');
  await conflictStatus.getByText('A beküldési adatok megváltoztak. Küldd el újra az űrlapot.', { exact: true }).waitFor();
  assert.equal(await conflictStatus.textContent().then(text => text.includes(failureMessage)), false,
    'conflicts keep their dedicated safe recovery instruction');
  assert.equal(await conflictStatus.textContent().then(text => text.includes('Sensitive internal conflict detail')), false);
  assert.equal(f.submissions.length, 4);

  await f.page.route('**/api/public/forms?*', route => route.request().method() === 'POST' ? route.abort() : route.continue());
  await region.getByRole('button', { name: 'Küldés' }).click();
  await region.locator('p.creator-form-status[role="status"]').filter({ hasText: 'Kérjük, próbáld később újra.' }).waitFor();
  assert.equal(await region.locator('p.creator-form-status[role="status"]').textContent(), failureMessage,
    'network exceptions use the same configured generic copy');
  assert.equal(await region.locator('p.creator-form-status[role="status"] img').count(), 0);
});

test('public Forms v9 initializes per-type defaults and native reset restores them', async t => {
  const definition = {
    schemaVersion: 9,
    name: 'Előre kitöltött megkeresés',
    fields: [
      { id: 'source', type: 'checkbox', label: 'Részleteket kérek', required: false, defaultValue: true },
      { id: 'details', type: 'text', label: 'Részletek', required: false, maxLength: 120, condition: { fieldId: 'source', equals: true }, defaultValue: 'Előre kitöltött kérdés' },
      { id: 'topic', type: 'select', label: 'Téma', required: false, options: ['Együttműködés', 'Egyéb'], defaultValue: 'Egyéb' },
      { id: 'interests', type: 'checkbox_group', label: 'Érdeklődés', required: false, options: ['A', 'B'], defaultValue: ['B'] },
      { id: 'channel', type: 'radio', label: 'Csatorna', required: false, options: ['Discord', 'E-mail'], defaultValue: 'Discord' },
      { id: 'meeting', type: 'datetime', label: 'Időpont', required: false, defaultValue: '2026-12-01T10:30' },
      { id: 'viewers', type: 'number', label: 'Nézőszám', required: false, min: 0, max: 100, defaultValue: 12.5 },
      { id: 'intensity', type: 'slider', label: 'Intenzitás', required: false, min: 0, max: 10, step: 0.5, defaultValue: 6.5 },
      { id: 'updates', type: 'checkbox', label: 'Kérek híreket', required: false, defaultValue: false }
    ],
    consent: { text: 'Elfogadom.', version: 'privacy-v1' }, successMessage: 'Köszönöm.', retentionDays: 30
  };
  const f = await fixture(t, { definitionOverride: definition });
  await f.page.goto(f.base + '/p/forms-test');
  const region = f.page.getByRole('region', { name: 'Írj a Sanci9517-nek' });
  await region.waitFor();
  assert.equal(await region.getByLabel('Részleteket kérek').isChecked(), true);
  assert.equal(await region.getByRole('textbox', { name: 'Részletek' }).inputValue(), 'Előre kitöltött kérdés');
  assert.equal(await region.getByLabel('Téma').inputValue(), 'Egyéb');
  assert.equal(await region.getByRole('group', { name: 'Érdeklődés' }).getByLabel('Érdeklődés: B').isChecked(), true);
  assert.equal(await region.getByRole('group', { name: 'Csatorna' }).getByLabel('Discord').isChecked(), true);
  assert.equal(await region.getByLabel('Időpont').inputValue(), '2026-12-01T10:30');
  assert.equal(await region.getByLabel('Nézőszám').inputValue(), '12.5');
  assert.equal(await region.getByRole('slider', { name: 'Intenzitás' }).inputValue(), '6.5');
  assert.equal(await region.getByLabel('Kérek híreket').isChecked(), false, 'false is a real checkbox default');

  await region.getByLabel('Elfogadom.').check();
  await region.getByRole('button', { name: 'Küldés' }).click();
  await region.getByRole('status').filter({ hasText: 'Köszönöm.' }).waitFor();
  assert.deepEqual(f.submissions[0].values, {
    source: true, details: 'Előre kitöltött kérdés', topic: 'Egyéb', interests: ['B'], channel: 'Discord',
    meeting: '2026-12-01T10:30', viewers: '12.5', intensity: '6.5', updates: false
  });
  assert.equal(await region.getByLabel('Részleteket kérek').isChecked(), true, 'form.reset restores the checkbox default after a successful submit');
  assert.equal(await region.getByRole('textbox', { name: 'Részletek' }).inputValue(), 'Előre kitöltött kérdés', 'form.reset restores the conditional text default');
  assert.equal(await region.getByLabel('Téma').inputValue(), 'Egyéb');
  assert.equal(await region.getByRole('group', { name: 'Érdeklődés' }).getByLabel('Érdeklődés: B').isChecked(), true);
  assert.equal(await region.getByRole('group', { name: 'Csatorna' }).getByLabel('Discord').isChecked(), true);
  assert.equal(await region.getByLabel('Időpont').inputValue(), '2026-12-01T10:30');
  assert.equal(await region.getByLabel('Nézőszám').inputValue(), '12.5');
  assert.equal(await region.getByRole('slider', { name: 'Intenzitás' }).inputValue(), '6.5');
  assert.equal(await region.getByLabel('Kérek híreket').isChecked(), false);
});

test('public Forms v11 date and local date-time controls enforce accessible inclusive bounds', async t => {
  const definition = structuredClone(formDefinition);
  definition.schemaVersion = 11;
  definition.fields = [
    { id: 'day', type: 'date', label: 'Nap', required: true, minDate: '2024-02-29', maxDate: '2026-12-31' },
    { id: 'meeting', type: 'datetime', label: 'Időpont', required: true, minDate: '2026-12-01T09:00', maxDate: '2026-12-01T17:00' }
  ];
  const f = await fixture(t, { definitionOverride: definition });
  await f.page.goto(f.base + '/p/forms-test');
  const region = f.page.getByRole('region', { name: 'Írj a Sanci9517-nek' });
  await region.waitFor();
  const input = region.getByLabel('Időpont', { exact: true });
  assert.equal(await input.getAttribute('type'), 'datetime-local');
  assert.equal(await input.getAttribute('step'), '60', 'the control advertises the minute-precision contract');
  assert.equal(await input.getAttribute('min'), '2026-12-01T09:00');
  assert.equal(await input.getAttribute('max'), '2026-12-01T17:00');
  const date = region.getByLabel('Nap', { exact: true });
  assert.equal(await date.getAttribute('min'), '2024-02-29');
  assert.equal(await date.getAttribute('max'), '2026-12-31');
  await region.getByLabel('Elfogadom az adatkezelési <szabályokat>.').check();
  await date.fill('2024-02-28');
  await input.fill('2026-12-01T08:59');
  await region.getByRole('button', { name: 'Küldés' }).click();
  assert.equal(f.submissions.length, 0, 'both range-underflow values are blocked before transport');
  assert.match(await region.getByRole('alert').textContent(), /Nap:.*minimum.*Időpont:.*minimum/u);
  assert.match(await region.getByRole('alert').textContent(), /Nap:.*korábbi.*Időpont:.*korábbi/u,
    'date and date-time bounds keep their calendar-specific wording');
  await date.fill('2024-02-29');
  await input.fill('2026-12-01T17:01');
  await region.getByRole('button', { name: 'Küldés' }).click();
  assert.equal(f.submissions.length, 0, 'range-overflow values do not reach the public Forms endpoint');
  assert.match(await region.getByRole('alert').textContent(), /Időpont:.*maximum/u);
  await input.fill('2026-12-01T09:00');
  await region.getByRole('button', { name: 'Küldés' }).click();
  await region.getByRole('status').filter({ hasText: 'Köszönöm a megkeresést.' }).waitFor();
  assert.deepEqual(f.submissions[0], { values: { day: '2024-02-29', meeting: '2026-12-01T09:00' }, consentAccepted: true, website: '' });
});

test('public checkbox groups enforce one-or-more selection, support conditional fields, and submit arrays', async t => {
  const definition = structuredClone(formDefinition);
  definition.schemaVersion = 6;
  definition.fields.push(
    { id: 'interests', type: 'checkbox_group', label: 'Érdeklődési körök', required: true, helpText: 'Többet is választhatsz.', options: ['Együttműködés', 'Szponzoráció', 'Egyéb'] },
    { id: 'details', type: 'text', label: 'Egyéb részletei', required: true, maxLength: 120, condition: { fieldId: 'interests', equals: 'Egyéb' } }
  );
  const f = await fixture(t, { definitionOverride: definition });
  await f.page.goto(f.base + '/p/forms-test');
  const region = f.page.getByRole('region', { name: 'Írj a Sanci9517-nek' });
  await region.waitFor();
  await region.getByRole('textbox', { name: 'E-mail', exact: true }).fill('creator@example.test');
  await region.getByLabel('Üzenet', { exact: true }).fill('Szia');
  await region.getByLabel('Téma', { exact: true }).selectOption('Együttműködés');
  await region.getByLabel('Telefon', { exact: true }).check();
  await region.getByLabel('Időpont', { exact: true }).fill('2024-02-29');
  await region.getByLabel('Elfogadom az adatkezelési <szabályokat>.').check();

  const group = region.getByRole('group', { name: 'Érdeklődési körök' });
  assert.equal(await group.count(), 1, 'a multi-choice field has an accessible group name');
  assert.match(await group.textContent(), /Többet is választhatsz/);
  const help = group.locator('small').filter({ hasText: 'Többet is választhatsz.' });
  assert.equal(await help.count(), 1, 'the authored group help is rendered once as inert text');
  const helpId = await help.getAttribute('id');
  assert.ok((await group.getAttribute('aria-describedby') || '').split(/\s+/).includes(helpId),
    'the group itself references its authored help, not only its individual checkboxes');
  await region.getByRole('button', { name: 'Küldés' }).click();
  assert.equal(f.submissions.length, 0, 'required group validity accepts any selected option, not just the first checkbox');
  assert.match(await region.getByRole('alert').textContent(), /legalább egy lehetőséget/);
  assert.equal(await group.getByLabel('Érdeklődési körök: Együttműködés').getAttribute('aria-invalid'), 'true');
  const groupErrorId = await group.getAttribute('id') + '-error';
  assert.ok((await group.getAttribute('aria-describedby') || '').split(/\s+/).includes(groupErrorId),
    'required-group validation is described at the group as well as each option');

  await group.getByLabel('Érdeklődési körök: Együttműködés').check();
  assert.ok((await group.getAttribute('aria-describedby') || '').split(/\s+/).includes(helpId),
    'clearing the required error retains the authored group help association');
  assert.ok(!(await group.getAttribute('aria-describedby') || '').split(/\s+/).includes(groupErrorId),
    'clearing the required error removes only the error association');
  await group.getByLabel('Érdeklődési körök: Egyéb').check();
  const details = region.getByLabel('Egyéb részletei', { exact: true });
  assert.equal(await details.isVisible(), true, 'selecting a group option reveals its conditional field');
  await details.fill('Egyedi igény');
  await group.getByLabel('Érdeklődési körök: Egyéb').uncheck();
  assert.equal(await details.isVisible(), false, 'unselecting the source option hides the dependent field');
  assert.equal(await details.isDisabled(), true);
  assert.equal(await details.inputValue(), '', 'hidden target content is cleared');
  await group.getByLabel('Érdeklődési körök: Egyéb').check();
  await region.getByRole('button', { name: 'Küldés' }).click();
  assert.equal(f.submissions.length, 0, 'a visible required dependent field still blocks submission');
  await details.fill('Egyedi igény');
  await region.getByRole('button', { name: 'Küldés' }).click();
  await region.getByRole('status').filter({ hasText: 'Köszönöm a megkeresést.' }).waitFor();
  assert.deepEqual(f.submissions[0].values.interests, ['Együttműködés', 'Egyéb']);
  assert.equal(f.submissions[0].values.details, 'Egyedi igény');
  assert.equal(f.submissions.length, 1);
});

test('legacy email field limits render with the shared 254-character ceiling', async t => {
  const legacyDefinition = structuredClone(formDefinition);
  legacyDefinition.fields[0].maxLength = 4_000;
  const f = await fixture(t, { definitionOverride: legacyDefinition });
  await f.page.goto(f.base + '/p/forms-test');
  const email = f.page.getByRole('textbox', { name: 'E-mail', exact: true });
  await email.waitFor();

  assert.equal(await email.getAttribute('maxlength'), '254',
    'a legacy schema cannot advertise values that the server will reject');
  await email.fill('a'.repeat(300));
  assert.equal(await email.inputValue().then(value => value.length), 254,
    'native input truncation matches the server validation limit');
  assert.equal(f.submissions.length, 0, 'the length correction does not auto-submit');
});

test('public Forms v5 minimum length blocks short text accessibly until the value is corrected', async t => {
  const minLengthDefinition = structuredClone(formDefinition);
  minLengthDefinition.schemaVersion = 5;
  for (const field of minLengthDefinition.fields) field.required = false;
  minLengthDefinition.fields[0].required = true;
  minLengthDefinition.fields[1].required = true;
  minLengthDefinition.fields[1].minLength = 10;
  const f = await fixture(t, { definitionOverride: minLengthDefinition });
  await f.page.goto(f.base + '/p/forms-test');
  const region = f.page.getByRole('region', { name: 'Írj a Sanci9517-nek' });
  await region.waitFor();
  await region.getByRole('textbox', { name: 'E-mail', exact: true }).fill('creator@example.test');
  const message = region.getByLabel('Üzenet', { exact: true });
  assert.equal(await message.getAttribute('minlength'), '10');
  await message.fill('  rövid  ');
  const consent = region.getByLabel('Elfogadom az adatkezelési <szabályokat>.');
  await consent.check();
  assert.equal(await consent.evaluate(element => element.validity.valid), true);
  await region.getByRole('button', { name: 'Küldés' }).click();
  const summary = region.getByRole('alert');
  await summary.waitFor();
  assert.match(await summary.innerText(), /Üzenet:.*legalább 10 karakter/,
    'client validation checks the trimmed minimum and announces it accessibly');
  assert.equal(await message.getAttribute('aria-invalid'), 'true');
  assert.equal(f.submissions.length, 0, 'too-short content never reaches the first-party submit endpoint');

  await message.fill('Együttműködés');
  await summary.getByRole('link', { name: /^Üzenet:/ }).waitFor({ state: 'detached' });
  await region.getByRole('button', { name: 'Küldés' }).click();
  assert.equal(await summary.count(),0,'all corrected fields clear the visible summary');
  assert.equal(f.submissions.length, 1, 'corrected v5 should submit');
  await region.getByRole('status').filter({ hasText: 'Köszönöm a megkeresést.' }).waitFor();
  assert.equal(f.submissions.length, 1);
  assert.equal(f.submissions[0].values.message, 'Együttműködés');
});

test('conditional public fields clear hidden values, skip hidden requirements, and return to required validation when shown', async t => {
  const conditionalDefinition = structuredClone(formDefinition);
  conditionalDefinition.schemaVersion = 3;
  conditionalDefinition.fields.push(
    { id: 'details', type: 'text', label: 'Részletek', required: true, condition: { fieldId: 'topic', equals: 'Egyéb' } },
    { id: 'alternative-contact', type: 'radio', label: 'Másik elérhetőség', required: false, options: ['Hang', 'Chat'], condition: { fieldId: 'topic', equals: 'Egyéb' } }
  );
  const f = await fixture(t, { definitionOverride: conditionalDefinition });
  await f.page.goto(f.base + '/p/forms-test');
  const region = f.page.getByRole('region', { name: 'Írj a Sanci9517-nek' });
  await region.waitFor();
  const topic = region.getByLabel('Téma', { exact: true });
  const details = region.getByLabel('Részletek', { exact: true });
  const detailsWrapper = details.locator('xpath=ancestor::*[contains(concat(" ", normalize-space(@class), " "), " creator-form-field ")]');

  await topic.selectOption('Egyéb');
  assert.equal(await detailsWrapper.isVisible(), true, 'the matching source option reveals its field');
  await details.fill('Ezt az adatot nem szabad rejtve beküldeni');
  // Keep a DOM locator for the field after hiding: hidden groups are correctly
  // removed from the accessibility tree, so getByRole cannot inspect their
  // preserved option schema while conditional visibility is off.
  const conditionalRadios = region.locator('.creator-form-radio-group').filter({ hasText: 'Másik elérhetőség' });
  await conditionalRadios.locator('input[type=radio]').nth(1).check();
  await topic.selectOption('Együttműködés');
  assert.equal(await detailsWrapper.isVisible(), false);
  assert.equal(await details.isDisabled(), true, 'a hidden control cannot receive focus or submission');
  assert.equal(await details.inputValue(), '', 'hiding a field clears its previously entered value');
  assert.equal(await conditionalRadios.locator('input').nth(1).getAttribute('value'), 'Chat', 'hiding a radio target preserves its schema option value');

  await region.getByRole('textbox', { name: 'E-mail', exact: true }).fill('creator@example.test');
  await region.getByLabel('Üzenet', { exact: true }).fill('Szia');
  await region.getByLabel('Kérek híreket', { exact: true }).check();
  await region.getByRole('group', { name: 'Kapcsolat módja' }).getByLabel('Telefon', { exact: true }).check();
  await region.getByLabel('Időpont', { exact: true }).fill('2024-02-29');
  await region.getByLabel('Elfogadom az adatkezelési <szabályokat>.').check();
  assert.equal(await region.locator('form').evaluate(form => form.checkValidity()), true, 'a hidden required field does not invalidate the visible form');
  await region.getByRole('button', { name: 'Küldés' }).click();
  await region.getByRole('status').filter({ hasText: 'Köszönöm a megkeresést.' }).waitFor();
  assert.equal(f.submissions.length, 1);
  assert.equal(Object.hasOwn(f.submissions[0].values, 'details'), false, 'hidden values are omitted from the request payload');

  await topic.selectOption('Egyéb');
  assert.equal(await detailsWrapper.isVisible(), true);
  assert.equal(await details.inputValue(), '', 'a previously hidden value stays cleared when the field is shown again');
  assert.equal(await conditionalRadios.locator('input').nth(1).getAttribute('value'), 'Chat');
  await conditionalRadios.locator('input[type=radio]').nth(1).check();
  await region.getByRole('textbox', { name: 'E-mail', exact: true }).fill('creator@example.test');
  await region.getByLabel('Üzenet', { exact: true }).fill('Szia');
  await region.getByRole('group', { name: 'Kapcsolat módja' }).getByLabel('Telefon', { exact: true }).check();
  await region.getByLabel('Időpont', { exact: true }).fill('2024-02-29');
  await region.getByLabel('Elfogadom az adatkezelési <szabályokat>.').check();
  await region.getByRole('button', { name: 'Küldés' }).click();
  await region.getByRole('alert').getByRole('link', { name: /Részletek:.*kitöltése kötelező/ }).waitFor();
  assert.equal(f.submissions.length, 1, 'a shown required field blocks submission until completed');
});

test('conditional public fields reapply configured defaults after hidden values are cleared', async t => {
  const definition = structuredClone(formDefinition);
  definition.schemaVersion = 9;
  definition.fields.push(
    { id: 'details', type: 'text', label: 'Részletek', required: true, maxLength: 120, condition: { fieldId: 'topic', equals: 'Egyéb' }, defaultValue: 'Alapértelmezett részlet' },
    { id: 'channel', type: 'select', label: 'Választott csatorna', required: false, options: ['Discord', 'E-mail'], condition: { fieldId: 'topic', equals: 'Egyéb' }, defaultValue: 'E-mail' },
    { id: 'contact-method', type: 'radio', label: 'Másik elérhetőség', required: false, options: ['Hang', 'Chat'], condition: { fieldId: 'topic', equals: 'Egyéb' }, defaultValue: 'Chat' },
    { id: 'interests', type: 'checkbox_group', label: 'Érdeklődés', required: false, options: ['Közösség', 'Esemény'], condition: { fieldId: 'topic', equals: 'Egyéb' }, defaultValue: ['Esemény'] },
    { id: 'notify', type: 'checkbox', label: 'Külön értesítést kérek', required: false, condition: { fieldId: 'topic', equals: 'Egyéb' }, defaultValue: true },
    { id: 'size', type: 'number', label: 'Közösség mérete', required: false, min: 0, max: 100, condition: { fieldId: 'topic', equals: 'Egyéb' }, defaultValue: 12.5 },
    { id: 'priority', type: 'slider', label: 'Prioritás', required: false, min: 0, max: 10, step: 0.5, condition: { fieldId: 'topic', equals: 'Egyéb' }, defaultValue: 7.5 },
    { id: 'priority-default-midpoint', type: 'slider', label: 'Alapértelmezett prioritás', required: false, min: 0, max: 10, step: 1, condition: { fieldId: 'topic', equals: 'Egyéb' } }
  );
  const f = await fixture(t, { definitionOverride: definition });
  await f.page.goto(f.base + '/p/forms-test');
  const region = f.page.getByRole('region', { name: 'Írj a Sanci9517-nek' });
  await region.waitFor();
  const topic = region.getByLabel('Téma', { exact: true });
  const details = region.getByLabel('Részletek', { exact: true });
  assert.equal(await details.isVisible(), false, 'conditional fields start hidden when their source does not match');
  assert.equal(await details.inputValue(), '', 'hidden field values are not kept in the DOM');

  await topic.selectOption('Egyéb');
  assert.equal(await details.inputValue(), 'Alapértelmezett részlet');
  assert.equal(await region.getByLabel('Választott csatorna').inputValue(), 'E-mail');
  assert.equal(await region.getByRole('group', { name: 'Másik elérhetőség' }).getByLabel('Chat').isChecked(), true);
  assert.equal(await region.getByRole('group', { name: 'Érdeklődés' }).getByLabel('Érdeklődés: Esemény').isChecked(), true);
  assert.equal(await region.getByLabel('Külön értesítést kérek').isChecked(), true);
  assert.equal(await region.getByLabel('Közösség mérete').inputValue(), '12.5');
  assert.equal(await region.getByRole('slider', { name: 'Prioritás', exact: true }).inputValue(), '7.5');
  assert.equal(await region.getByLabel('Prioritás aktuális értéke', { exact: true }).textContent(), '7.5');
  assert.equal(await region.getByRole('slider', { name: 'Alapértelmezett prioritás' }).inputValue(), '5', 'a slider without a configured default starts at its canonical midpoint');
  assert.equal(await region.getByLabel('Alapértelmezett prioritás aktuális értéke', { exact: true }).textContent(), '5');

  await details.fill('Csak az első megjelenésre szóló szöveg');
  await region.getByLabel('Választott csatorna').selectOption('Discord');
  await region.getByRole('group', { name: 'Másik elérhetőség' }).getByLabel('Hang').check();
  await region.getByRole('group', { name: 'Érdeklődés' }).getByLabel('Érdeklődés: Közösség').check();
  await region.getByLabel('Külön értesítést kérek').uncheck();
  await region.getByLabel('Közösség mérete').fill('50');
  await region.getByRole('slider', { name: 'Prioritás', exact: true }).fill('3.5');
  await region.getByRole('slider', { name: 'Alapértelmezett prioritás' }).fill('2');
  await topic.selectOption('Együttműködés');
  assert.equal(await details.inputValue(), '', 'hiding the field still clears visitor-entered PII');

  await topic.selectOption('Egyéb');
  assert.equal(await details.inputValue(), 'Alapértelmezett részlet', 'the configured text default returns after a privacy-clearing hide');
  assert.equal(await region.getByLabel('Választott csatorna').inputValue(), 'E-mail');
  assert.equal(await region.getByRole('group', { name: 'Másik elérhetőség' }).getByLabel('Chat').isChecked(), true);
  assert.equal(await region.getByRole('group', { name: 'Érdeklődés' }).getByLabel('Érdeklődés: Esemény').isChecked(), true);
  assert.equal(await region.getByLabel('Külön értesítést kérek').isChecked(), true);
  assert.equal(await region.getByLabel('Közösség mérete').inputValue(), '12.5');
  assert.equal(await region.getByRole('slider', { name: 'Prioritás', exact: true }).inputValue(), '7.5');
  assert.equal(await region.getByLabel('Prioritás aktuális értéke', { exact: true }).textContent(), '7.5');
  assert.equal(await region.getByRole('slider', { name: 'Alapértelmezett prioritás' }).inputValue(), '5', 'a slider midpoint is restored after the hidden value is discarded');
  assert.equal(await region.getByLabel('Alapértelmezett prioritás aktuális értéke', { exact: true }).textContent(), '5');

  await region.getByRole('textbox', { name: 'E-mail', exact: true }).fill('creator@example.test');
  await region.getByLabel('Üzenet', { exact: true }).fill('Szia');
  await region.getByRole('group', { name: 'Kapcsolat módja' }).getByLabel('Telefon', { exact: true }).check();
  await region.getByLabel('Időpont', { exact: true }).fill('2024-02-29');
  await region.getByLabel('Elfogadom az adatkezelési <szabályokat>.').check();
  await region.getByRole('button', { name: 'Küldés' }).click();
  await region.getByRole('status').filter({ hasText: 'Köszönöm a megkeresést.' }).waitFor();
  assert.equal(f.submissions.length, 1);
  assert.deepEqual({
    details: f.submissions[0].values.details,
    channel: f.submissions[0].values.channel,
    contactMethod: f.submissions[0].values['contact-method'],
    interests: f.submissions[0].values.interests,
    notify: f.submissions[0].values.notify,
    size: f.submissions[0].values.size,
    priority: f.submissions[0].values.priority,
    priorityDefaultMidpoint: f.submissions[0].values['priority-default-midpoint']
  }, {
    details: 'Alapértelmezett részlet', channel: 'E-mail', contactMethod: 'Chat', interests: ['Esemény'],
    notify: true, size: '12.5', priority: '7.5', priorityDefaultMidpoint: '5'
  }, 'the public submission uses the visible defaults, not empty values or the discarded hidden edits');
});

test('invalid public form exposes a focused accessible error summary and field associations without submitting', async t => {
  const f = await fixture(t);
  await f.page.goto(f.base + '/p/forms-test');
  const region = f.page.getByRole('region', { name: 'Írj a Sanci9517-nek' });
  await region.waitFor();
  await region.getByRole('button', { name: 'Küldés' }).click();

  const summary = region.getByRole('alert');
  await summary.waitFor();
  assert.match(await summary.innerText(), /E-mail:.*kitöltése kötelező/);
  assert.match(await summary.innerText(), /Üzenet:.*kitöltése kötelező/);
  assert.match(await summary.innerText(), /Adatkezelési hozzájárulás:.*el kell fogadnod/);
  assert.equal(f.submissions.length, 0, 'client validation prevents a request');

  const email = region.getByRole('textbox', { name: 'E-mail', exact: true });
  assert.equal(await email.getAttribute('aria-invalid'), 'true');
  const describedBy = (await email.getAttribute('aria-describedby')).split(/\s+/);
  const errorId = describedBy.find(id => id.endsWith('-error'));
  assert.ok(errorId, 'the inline error is referenced by the invalid field');
  assert.equal(await region.locator(`#${errorId}`).innerText(), 'A(z) „E-mail” mező kitöltése kötelező.');

  await summary.getByRole('link', { name: /^E-mail:/ }).click();
  assert.equal(await email.evaluate(element => document.activeElement === element), true, 'summary navigation focuses the corresponding field');

  await email.fill('not-an-email');
  await summary.getByRole('link', { name: /adj meg érvényes e-mail címet/ }).waitFor();
  assert.equal(await email.getAttribute('aria-invalid'), 'true');
  await email.fill('creator@example.test');
  await summary.getByRole('link', { name: /^E-mail:/ }).waitFor({ state: 'detached' });
  assert.equal(await email.getAttribute('aria-invalid'), null, 'corrected fields clear their inline and ARIA error state');
  const consent=region.getByLabel('Elfogadom az adatkezelési <szabályokat>.');
  await consent.check();
  assert.equal(await summary.getByRole('link',{name:/^Adatkezelési hozzájárulás:/}).count(),0,'accepted consent removes the false validation error');
  assert.equal(await consent.getAttribute('aria-invalid'),null);
  assert.equal(f.submissions.length, 0, 'validation announcements do not submit the form');
});

test('single checkbox help text is visible and included in its accessible description', async t => {
  const definition = structuredClone(formDefinition);
  const helpText = 'Bármikor leiratkozhatsz. <img src=x onerror="document.body.dataset.xss=1">';
  const updatesField = definition.fields.find(field => field.id === 'updates');
  updatesField.helpText = helpText;
  updatesField.required = true;
  const f = await fixture(t, { definitionOverride: definition });
  await f.page.goto(f.base + '/p/forms-test');
  const region = f.page.getByRole('region', { name: 'Írj a Sanci9517-nek' });
  const checkbox = region.getByRole('checkbox', { name: 'Kérek híreket' });
  const describedBy = (await checkbox.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
  assert.ok(describedBy.length > 0, 'the checkbox references its help text');
  const help = region.locator(`#${describedBy[0]}`);
  assert.equal(await help.count(), 1);
  assert.equal(await help.isVisible(), true);
  assert.equal(await help.textContent(), helpText, 'HTML-like help remains a text node');
  assert.equal(await help.locator('img').count(), 0, 'help content cannot inject markup');
  assert.equal(await f.page.locator('body').getAttribute('data-xss'), null);
  assert.equal(f.submissions.length, 0, 'rendering field help does not submit the form');

  await region.getByRole('button', { name: 'Küldés' }).click();
  assert.equal(f.submissions.length, 0, 'the required checkbox remains protected by client validation');
  const invalidDescription = (await checkbox.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
  assert.ok(invalidDescription.includes(describedBy[0]), 'validation preserves the field help relationship');
  const errorId = invalidDescription.find(id => id.endsWith('-error'));
  assert.ok(errorId, 'the invalid checkbox also references its inline error');
  await checkbox.check();
  assert.equal(await checkbox.getAttribute('aria-invalid'), null, 'the corrected checkbox clears its invalid state');
  assert.deepEqual((await checkbox.getAttribute('aria-describedby')).split(/\s+/).filter(Boolean), describedBy,
    'correcting the field removes only the error description and keeps its configured help');
  assert.equal(f.submissions.length, 0, 'field validation changes do not submit automatically');
});

test('EDT-039 Form actions run only after an accepted public submission', async t => {
  const f = await fixture(t, { withSubmitInteraction: true });
  await f.page.goto(f.base + '/p/forms-test');
  const region = f.page.getByRole('region', { name: 'Írj a Sanci9517-nek' });
  const tabs = f.page.locator(`[data-page-node-id="${f.tabsId}"]`);
  const tab = index => tabs.getByRole('tab').nth(index);
  await region.waitFor();
  assert.equal(await tab(0).getAttribute('aria-selected'), 'true');
  await region.locator('form').evaluate(form => {
    form.dispatchEvent(new CustomEvent('creator:form-submission-succeeded', { bubbles: true }));
  });
  assert.equal(await tab(0).getAttribute('aria-selected'), 'true', 'an untrusted public custom event cannot impersonate an accepted service response');
  await region.getByRole('button', { name: 'Küldés' }).click();
  assert.equal(f.submissions.length, 0, 'invalid native values never reach the service or action runner');
  assert.equal(await tab(0).getAttribute('aria-selected'), 'true');

  await region.getByRole('textbox', { name: 'E-mail', exact: true }).fill('creator@example.test');
  await region.getByLabel('Üzenet', { exact: true }).fill('Szia');
  await region.getByLabel('Téma', { exact: true }).selectOption('Együttműködés');
  await region.getByLabel('Telefon', { exact: true }).check();
  await region.getByLabel('Időpont', { exact: true }).fill('2024-02-29');
  await region.getByLabel('Elfogadom az adatkezelési <szabályokat>.').check();

  f.setSubmissionOutcome('failure');
  await region.getByRole('button', { name: 'Küldés' }).click();
  await region.getByRole('status').filter({ hasText: 'nem tudtuk fogadni' }).waitFor();
  assert.equal(f.submissions.length, 1);
  assert.equal(await tab(0).getAttribute('aria-selected'), 'true', 'a rejected service response does not run the configured action');

  f.setSubmissionOutcome('success');
  await region.getByRole('button', { name: 'Küldés' }).click();
  await region.getByRole('status').filter({ hasText: 'Köszönöm a megkeresést.' }).waitFor();
  await tab(1).waitFor({ state: 'visible' });
  assert.equal(await tab(1).getAttribute('aria-selected'), 'true', 'the existing safe same-page action runs after the accepted response');
  assert.equal(f.submissions.length, 2);
  assert.equal(f.submissionKeys[0], f.submissionKeys[1], 'a retry after an ambiguous failure reuses the logical submission key');
});

for(const submitAction of ['open-disclosure','select-carousel-slide'])test(`EDT-039 Form success ${submitAction} runs only for an accepted response`,async t=>{
  const f=await fixture(t,{submitAction,definitionOverride:{...formDefinition,fields:[{id:'message',type:'text',required:true,label:'Üzenet',maxLength:100}]}});
  await f.page.goto(f.base+'/p/forms-test');
  const region=f.page.getByRole('region',{name:'Írj a Sanci9517-nek'}),target=f.page.locator(`[data-page-node-id="${f.resultTargetId}"]`);
  await region.locator('form').waitFor();await target.waitFor();
  const readResult=()=>submitAction==='open-disclosure'?target.locator('.creator-accordion > details').evaluateAll(items=>items.map(item=>item.open)):target.locator('[data-carousel-status]').textContent();
  const initial=submitAction==='open-disclosure'?[true,false]:'1 / 2';
  assert.deepEqual(await readResult(),initial);
  await region.locator('form').evaluate(form=>form.dispatchEvent(new CustomEvent('creator:form-submission-succeeded',{bubbles:true})));
  assert.deepEqual(await readResult(),initial,'synthetic success must not trigger the result action');
  await region.getByRole('button',{name:'Küldés'}).click();assert.equal(f.submissions.length,0);assert.deepEqual(await readResult(),initial);
  await region.getByLabel('Üzenet').fill('Ellenőrzött teszt');
  await region.getByRole('button',{name:'Küldés'}).click();assert.equal(f.submissions.length,0,'required privacy consent cannot be bypassed');assert.deepEqual(await readResult(),initial);
  await region.getByLabel('Elfogadom az adatkezelési <szabályokat>.').check();
  f.setSubmissionOutcome('failure');await region.getByRole('button',{name:'Küldés'}).click();
  await region.getByRole('status').filter({hasText:'nem tudtuk fogadni'}).waitFor();assert.deepEqual(await readResult(),initial);
  f.setSubmissionOutcome('success');await region.getByRole('button',{name:'Küldés'}).click();
  await region.getByRole('status').filter({hasText:'Köszönöm a megkeresést.'}).waitFor();
  await f.page.waitForFunction(({targetId,submitAction})=>{const target=document.querySelector(`[data-page-node-id="${targetId}"]`);return submitAction==='open-disclosure'?Array.from(target.querySelectorAll('.creator-accordion > details')).map(item=>item.open).join(',')==='false,true':target.querySelector('[data-carousel-status]')?.textContent==='2 / 2'},{targetId:f.resultTargetId,submitAction});
  assert.deepEqual(await readResult(),submitAction==='open-disclosure'?[false,true]:'2 / 2');assert.equal(f.submissions.length,2);assert.ok(f.submissions.every(submission=>submission.consentAccepted===true));
});

test('a retry after the server accepts but its response is lost reuses the key; edits start a new submission', async t => {
  const f = await fixture(t);
  await f.page.goto(f.base + '/p/forms-test');
  const region = f.page.getByRole('region', { name: 'Írj a Sanci9517-nek' });
  await region.waitFor();
  await region.getByRole('textbox', { name: 'E-mail', exact: true }).fill('creator@example.test');
  await region.getByLabel('Üzenet', { exact: true }).fill('Első üzenet');
  await region.getByLabel('Téma', { exact: true }).selectOption('Együttműködés');
  await region.getByLabel('Telefon', { exact: true }).check();
  await region.getByLabel('Időpont', { exact: true }).fill('2024-02-29');
  await region.getByLabel('Elfogadom az adatkezelési <szabályokat>.').check();

  f.setSubmissionOutcome('accepted-response-lost');
  await region.getByRole('button', { name: 'Küldés' }).click();
  await region.getByRole('status').filter({ hasText: 'nem tudtuk fogadni' }).waitFor();
  const firstKey = f.submissionKeys[0];
  assert.match(firstKey, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.equal(f.acceptedSubmissionCount(), 1, 'the simulated server accepted the request before the client saw a failure');

  await region.getByRole('button', { name: 'Küldés' }).click();
  await region.getByRole('status').filter({ hasText: 'Köszönöm a megkeresést.' }).waitFor();
  assert.equal(f.submissionKeys[1], firstKey);
  assert.equal(f.acceptedSubmissionCount(), 1, 'same-key retry resolves to the already accepted submission');

  await region.getByRole('textbox', { name: 'E-mail', exact: true }).fill('creator@example.test');
  await region.getByLabel('Üzenet', { exact: true }).fill('Második üzenet');
  await region.getByLabel('Téma', { exact: true }).selectOption('Együttműködés');
  await region.getByLabel('Telefon', { exact: true }).check();
  await region.getByLabel('Időpont', { exact: true }).fill('2024-02-29');
  await region.getByLabel('Elfogadom az adatkezelési <szabályokat>.').check();
  f.setSubmissionOutcome('success');
  await region.getByRole('button', { name: 'Küldés' }).click();
  await region.getByRole('status').filter({ hasText: 'Köszönöm a megkeresést.' }).waitFor();
  assert.notEqual(f.submissionKeys[2], firstKey, 'a successful submit or payload edit must never reuse the previous key');
  assert.equal(f.acceptedSubmissionCount(), 2, 'edited content is a distinct deliberate submission');
});

test('in-flight submission locks fields and ignores duplicate submit events until the response settles', async t => {
  const f = await fixture(t);
  await f.page.goto(f.base + '/p/forms-test');
  const region = f.page.getByRole('region', { name: 'Írj a Sanci9517-nek' });
  await region.waitFor();
  await region.getByRole('textbox', { name: 'E-mail', exact: true }).fill('creator@example.test');
  await region.getByLabel('Üzenet', { exact: true }).fill('A beküldés alatt rögzített üzenet');
  await region.getByLabel('Téma', { exact: true }).selectOption('Együttműködés');
  await region.getByLabel('Telefon', { exact: true }).check();
  await region.getByLabel('Időpont', { exact: true }).fill('2024-02-29');
  await region.getByLabel('Intenzitás', { exact: true }).evaluate(element => { element.value = '5'; element.dispatchEvent(new Event('input', { bubbles: true })); });
  await region.getByLabel('Elfogadom az adatkezelési <szabályokat>.').check();

  f.setSubmissionOutcome('delayed-success');
  const started = f.waitForSubmissionStart();
  await region.getByRole('button', { name: 'Küldés' }).click();
  await started;
  assert.equal(f.submissions.length, 1);
  assert.equal(await region.getByRole('textbox', { name: 'E-mail', exact: true }).isDisabled(), true,
    'users cannot edit values after the request snapshot is sent');
  assert.equal(await region.getByRole('button', { name: 'Küldés' }).isDisabled(), true);
  await region.locator('form').evaluate(form => form.requestSubmit());
  assert.equal(f.submissions.length, 1, 'a second submit event cannot race the pending request');

  f.releaseSubmission();
  await region.getByRole('status').filter({ hasText: 'Köszönöm a megkeresést.' }).waitFor();
  assert.equal(await region.getByRole('textbox', { name: 'E-mail', exact: true }).isDisabled(), false,
    'controls are restored after the response settles');
});

test('draft preview displays an inert form notice and never reads or submits the public form API', async t => {
  const f = await fixture(t);
  await f.page.goto(f.base + '/p/forms-test?preview=1&embed=1');
  await f.page.getByRole('note').filter({ hasText: 'beküldése előnézetben ki van kapcsolva' }).waitFor();
  assert.equal(f.getFormReads(), 0);
  assert.equal(await f.page.locator('.creator-public-form form').count(), 0);
  assert.equal(await f.submissions.length, 0);
});


test('EDT-019 public form loading can retry with no leaked provider detail',async t=>{
  const f=await fixture(t);f.setFormReadOutcome('failure');
  await f.page.goto(f.base+'/p/forms-test');
  const region=f.page.getByRole('region',{name:'Írj a Sanci9517-nek'}),retry=region.getByRole('button',{name:'Űrlap újrapróbálása'});
  await retry.waitFor();assert.doesNotMatch(await region.innerText(),/private failure detail/);
  assert.equal(f.submissions.length,0);assert.equal(f.getFormReads(),1);
  f.setFormReadOutcome('success');await retry.click();await region.getByRole('textbox',{name:'E-mail',exact:true}).waitFor();
  assert.equal(f.getFormReads(),2);assert.equal(await region.getAttribute('aria-busy'),null);
});

test('EDT-026 breakpoint changes retain the same public form input and in-flight submission',async t=>{
  const f=await fixture(t,{multipleForms:true});await f.page.goto(f.base+'/p/forms-test');
  const first=f.page.getByRole('region',{name:'Írj a Sanci9517-nek'}),second=f.page.getByRole('region',{name:'Második kapcsolatfelvétel'});
  await second.getByRole('textbox',{name:'E-mail',exact:true}).fill('second@example.test');
  const email=first.getByRole('textbox',{name:'E-mail',exact:true});await email.fill('creator@example.test');
  await first.getByLabel('Üzenet',{exact:true}).fill('Megmaradó üzenet');await first.getByLabel('Téma',{exact:true}).selectOption('Együttműködés');
  await first.getByLabel('Telefon',{exact:true}).check();await first.getByLabel('Időpont',{exact:true}).fill('2026-12-03');
  await first.getByLabel('Elfogadom az adatkezelési <szabályokat>.').check();await email.focus();
  await first.evaluate(mount=>{window.__priorFormMount=mount});
  await f.page.setViewportSize({width:980,height:850});await f.page.waitForFunction(()=>!window.__priorFormMount.isConnected&&document.querySelector('.creator-public-form input[type=email]')===document.activeElement);
  assert.equal(await email.inputValue(),'creator@example.test');assert.equal(await second.getByRole('textbox',{name:'E-mail',exact:true}).inputValue(),'second@example.test');
  assert.equal(f.getFormReads(),2);assert.equal(await first.getByLabel('Üzenet',{exact:true}).inputValue(),'Megmaradó üzenet');
  f.setSubmissionOutcome('delayed-success');const started=f.waitForSubmissionStart();await first.getByRole('button',{name:'Küldés'}).click();await started;
  assert.equal(await first.locator('form').getAttribute('aria-busy'),'true');
  await first.evaluate(mount=>{window.__priorFormMount=mount});
  await f.page.setViewportSize({width:768,height:850});await f.page.waitForFunction(()=>!window.__priorFormMount.isConnected&&document.querySelector('.creator-public-form form')?.getAttribute('aria-busy')==='true');
  assert.equal(await first.getByRole('button',{name:'Küldés'}).isDisabled(),true);assert.equal(f.getFormReads(),2);
  await first.locator('form').evaluate(form=>form.requestSubmit());assert.equal(f.submissions.length,1);
  f.releaseSubmission();await first.getByRole('status').filter({hasText:'Köszönöm a megkeresést.'}).waitFor();
  assert.equal(await first.locator('form').getAttribute('aria-busy'),null);assert.equal(await first.getByRole('alert').count(),0);
  assert.equal(await second.getByRole('textbox',{name:'E-mail',exact:true}).inputValue(),'second@example.test');assert.equal(f.submissions.length,1);
});

test('EDT-019 shared FORM input rules block whitespace, non-web URLs and malformed contact values before POST',async t=>{
  const f=await fixture(t);await f.page.goto(f.base+'/p/forms-test');
  const region=f.page.getByRole('region',{name:'Írj a Sanci9517-nek'}),email=region.getByRole('textbox',{name:'E-mail',exact:true});
  await email.fill('local@example');await region.getByLabel('Üzenet',{exact:true}).fill('   ');
  await region.getByLabel('Téma',{exact:true}).selectOption('Együttműködés');await region.getByLabel('Telefon',{exact:true}).check();
  await region.getByLabel('Időpont',{exact:true}).fill('2026-12-03');await region.getByLabel('Telefonszám',{exact:true}).fill('++36');
  const website=region.getByLabel('Weboldal',{exact:true});await website.fill('ftp://example.test/file');
  await region.getByLabel('Elfogadom az adatkezelési <szabályokat>.').check();await region.getByRole('button',{name:'Küldés'}).click();
  const summary=region.getByRole('alert');await summary.waitFor();const copy=await summary.innerText();
  assert.match(copy,/E-mail:.*érvényes e-mail/);assert.match(copy,/Üzenet:.*kitöltése kötelező/);assert.match(copy,/Telefonszám:.*érvényes telefonszám/);assert.match(copy,/Weboldal:.*HTTP vagy HTTPS/);assert.equal(f.submissions.length,0);
  await email.fill('local@example.test');await region.getByLabel('Üzenet',{exact:true}).fill('Érvényes szöveg');await region.getByLabel('Telefonszám',{exact:true}).fill('+36 (30) 1234567');
  await website.fill('https://user:pass@example.test/');assert.equal(await website.getAttribute('aria-invalid'),'true');
  await website.fill('https://example.test/');await summary.waitFor({state:'hidden'});
  await region.getByRole('button',{name:'Küldés'}).click();await region.getByRole('status').filter({hasText:'Köszönöm a megkeresést.'}).waitFor();assert.equal(f.submissions.length,1);
});


test('EDT-039 Form lifecycle styles are authentic, responsive, reduced-motion safe and isolated even for the same binding',async t=>{
  const definition={...formDefinition,fields:[{id:'message',type:'text',label:'Üzenet',required:true,maxLength:100}],consent:{text:'Elfogadom.',version:'privacy-v1'}};
  const f=await fixture(t,{multipleForms:true,stateStyles:true,definitionOverride:definition});
  await f.page.emulateMedia({reducedMotion:'reduce'});
  let releaseLoad;const loadGate=new Promise(resolve=>{releaseLoad=resolve});let reads=0;
  await f.page.route('**/api/public/forms?*',async route=>{
    if(route.request().method()==='GET'&&++reads===1){await loadGate;return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({ok:false,error:{message:'private load detail'}})})}
    return route.continue();
  });
  const waitState=async(mount,state,color)=>{
    await f.page.waitForFunction(({label,state,color})=>{
      const region=[...document.querySelectorAll('.creator-public-form')].find(item=>item.getAttribute('aria-label')===label);
      if(!region||region.getAttribute('data-creator-form-state')!==state)return false;
      return !color||getComputedStyle(region.parentElement).backgroundColor===color;
    },{label:await mount.getAttribute('aria-label'),state,color});
  };
  await f.page.goto(f.base+'/p/forms-test');
  await f.page.waitForFunction(()=>document.querySelectorAll('.creator-public-form[data-creator-form-state="loading"]').length===1&&document.querySelectorAll('.creator-public-form form').length===1);
  const loadingLabel=await f.page.locator('.creator-public-form[data-creator-form-state="loading"]').getAttribute('aria-label');
  const first=f.page.getByRole('region',{name:loadingLabel}),second=f.page.getByRole('region',{name:loadingLabel==='Írj a Sanci9517-nek'?'Második kapcsolatfelvétel':'Írj a Sanci9517-nek'});
  await waitState(first,'loading','rgb(18, 52, 86)');
  await second.getByRole('textbox',{name:'Üzenet',exact:true}).waitFor();await waitState(second,null);
  releaseLoad();const retry=first.getByRole('button',{name:'Űrlap újrapróbálása'});await retry.waitFor();
  await waitState(first,'error','rgb(69, 103, 137)');assert.doesNotMatch(await first.innerText(),/private load detail/);
  await waitState(second,null);await retry.click();await first.getByRole('textbox',{name:'Üzenet',exact:true}).waitFor();await waitState(first,null);
  await first.getByRole('button',{name:'Küldés'}).click();await waitState(first,'error','rgb(69, 103, 137)');assert.equal(f.submissions.length,0);
  const message=first.getByRole('textbox',{name:'Üzenet',exact:true});await message.fill('Első űrlap');await first.getByLabel('Elfogadom.').check();await waitState(first,null);
  await second.getByRole('textbox',{name:'Üzenet',exact:true}).fill('Második változatlan');
  f.setSubmissionOutcome('delayed-success');const started=f.waitForSubmissionStart();await first.getByRole('button',{name:'Küldés'}).click();await started;
  await waitState(first,'submitting','rgb(35, 69, 103)');await waitState(second,null);
  assert.equal(await first.evaluate(el=>getComputedStyle(el.parentElement).scale),'none','reduced motion suppresses the state scale');
  await first.evaluate(mount=>{window.__stateOldMount=mount});
  await f.page.setViewportSize({width:980,height:850});await f.page.waitForFunction(()=>!window.__stateOldMount.isConnected);
  await waitState(first,'submitting','rgb(35, 69, 103)');assert.equal(f.submissions.length,1);
  f.releaseSubmission();await waitState(first,'success','rgb(52, 86, 120)');await waitState(second,null);
  assert.equal(await second.getByRole('textbox',{name:'Üzenet',exact:true}).inputValue(),'Második változatlan');
  await message.fill('Új beküldés');await first.getByLabel('Elfogadom.').check();await waitState(first,null);
  f.setSubmissionOutcome('malformed-success');await first.getByRole('button',{name:'Küldés'}).click();await waitState(first,'error','rgb(69, 103, 137)');
  assert.equal(f.acceptedSubmissionCount(),1);assert.doesNotMatch(await first.innerText(),/Do not display this as a success/);await waitState(second,null);
  const readsBefore=f.getFormReads(),submissionsBefore=f.submissions.length;
  await f.page.goto(f.base+'/p/forms-test?preview=1&embed=1');
  await f.page.getByRole('note').filter({hasText:'beküldése előnézetben ki van kapcsolva'}).first().waitFor();
  assert.equal(await f.page.locator('[data-creator-form-state]').count(),0);assert.equal(await f.page.locator('.creator-public-form form').count(),0);
  assert.equal(f.getFormReads(),readsBefore);assert.equal(f.submissions.length,submissionsBefore);
});

test('v13 public ALL/ANY visibility uses defaults, clears hidden edits and never submits disabled required targets',async t=>{
 const definition={...formDefinition,schemaVersion:13,fields:[
  {id:'topic',type:'select',label:'Téma',required:false,options:['A','B'],defaultValue:'B'},
  {id:'flag',type:'checkbox',label:'Jelölés',required:false,defaultValue:false},
  {id:'interests',type:'checkbox_group',label:'Érdeklődés',required:false,options:['C','D'],defaultValue:['C']},
  {id:'details',type:'text',label:'Mind teljesül',required:true,conditionGroup:{mode:'all',rules:[{fieldId:'topic',equals:'A'},{fieldId:'flag',equals:true}]}},
  {id:'extra',type:'text',label:'Egy teljesül',required:true,defaultValue:'Alapérték',conditionGroup:{mode:'any',rules:[{fieldId:'flag',equals:true},{fieldId:'interests',equals:'D'}]}}
 ]};
 const f=await fixture(t,{definitionOverride:definition,touch:true});await f.page.goto(f.base+'/p/forms-test');
 const region=f.page.getByRole('region',{name:'Írj a Sanci9517-nek'}),topic=region.getByLabel('Téma',{exact:true}),flag=region.getByLabel('Jelölés',{exact:true}),choice=region.getByLabel('Érdeklődés: D'),all=region.getByLabel('Mind teljesül',{exact:true}),any=region.getByLabel('Egy teljesül',{exact:true});
 await topic.waitFor();assert.equal(await all.isVisible(),false);assert.equal(await any.isVisible(),false);assert.equal(await all.isDisabled(),true);assert.equal(await any.inputValue(),'');
 await choice.check();assert.equal(await any.isVisible(),true);assert.equal(await any.inputValue(),'Alapérték');await any.fill('Csak látható állapotban');
 await topic.selectOption('A');assert.equal(await all.isVisible(),false);await flag.check();assert.equal(await all.isVisible(),true);await all.fill('Két feltétel');
 await flag.uncheck();assert.equal(await all.isVisible(),false);assert.equal(await all.inputValue(),'');assert.equal(await any.isVisible(),true);assert.equal(await any.inputValue(),'Csak látható állapotban');
 await choice.uncheck();assert.equal(await any.isVisible(),false);assert.equal(await any.inputValue(),'');await region.getByLabel('Elfogadom az adatkezelési <szabályokat>.').check();
 assert.equal(await region.locator('form').evaluate(form=>form.checkValidity()),true);
 await region.getByRole('button',{name:'Küldés'}).click();await region.getByRole('status').filter({hasText:'Köszönöm a megkeresést.'}).waitFor();
 assert.deepEqual(f.submissions[0].values,{topic:'A',flag:false,interests:['C']});
});

test('v14 public negative choice predicates keep unselected single choices hidden and empty optional groups explicit',async t=>{
 const definition={...formDefinition,schemaVersion:14,fields:[
  {id:'topic',type:'select',label:'Téma',required:false,options:['A','B']},
  {id:'choices',type:'checkbox_group',label:'Válaszok',required:false,options:['C','D']},
  {id:'details',type:'text',label:'Eltérő téma',required:true,condition:{fieldId:'topic',equals:'A',operator:'not_equals'}},
  {id:'other',type:'text',label:'Nincs kizárt opció',required:true,defaultValue:'Kezdő',condition:{fieldId:'choices',equals:'D',operator:'not_equals'}}
 ]};
 const f=await fixture(t,{definitionOverride:definition,touch:true});await f.page.goto(f.base+'/p/forms-test');
 const region=f.page.getByRole('region',{name:'Írj a Sanci9517-nek'}),topic=region.getByLabel('Téma',{exact:true}),choice=region.getByLabel('Válaszok: D'),details=region.getByLabel('Eltérő téma',{exact:true}),other=region.getByLabel('Nincs kizárt opció',{exact:true});
 await topic.waitFor();assert.equal(await topic.inputValue(),'');assert.equal(await details.isVisible(),false);assert.equal(await details.isDisabled(),true);
 assert.equal(await other.isVisible(),true);assert.equal(await other.inputValue(),'Kezdő');
 await topic.selectOption('B');assert.equal(await details.isVisible(),true);await details.fill('Látható mező');
 await topic.selectOption('A');assert.equal(await details.isVisible(),false);assert.equal(await details.inputValue(),'');
 await other.fill('Nem kerülhet rejtett válaszként mentésre');await choice.check();assert.equal(await other.isVisible(),false);assert.equal(await other.inputValue(),'');
 await choice.uncheck();assert.equal(await other.isVisible(),true);assert.equal(await other.inputValue(),'Kezdő');
 await choice.check();await region.getByLabel('Elfogadom az adatkezelési <szabályokat>.').check();
 assert.equal(await region.locator('form').evaluate(form=>form.checkValidity()),true);
 await region.getByRole('button',{name:'Küldés'}).click();await region.getByRole('status').filter({hasText:'Köszönöm a megkeresést.'}).waitFor();
 assert.deepEqual(f.submissions[0].values,{topic:'A',choices:['D']});
});
