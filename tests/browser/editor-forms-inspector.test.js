import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";

const formId = "11111111-1111-4111-8111-111111111111";
const definition = {
  schemaVersion: 1,
  name: "Kapcsolat",
  fields: [
    { id: "email", type: "email", label: 'E-mail "creator"', required: true, maxLength: 254 },
    { id: "field-2", type: "text", label: "Név", required: true, maxLength: 120 },
    { id: "field-3", type: "textarea", label: "Üzenet", required: false, maxLength: 500 }
  ],
  consent: { text: "Elfogadom.", version: "privacy-v1", privacyUrl: "http://creator.test/privacy" },
  successMessage: "Köszönjük.", retentionDays: 30
};

test("Forms Inspector preserves field focus and keeps form Save/Publish independent from the page", async t => {
  let currentVersion = 1;
  let publishedVersion = null;
  let formStatus = "draft";
  let uploadsEnabled = false;
  let storedDefinition = structuredClone(definition);
  const formActions = [];
  let releasePublish;
  let signalPublish;
  let releaseArchive;
  let signalArchive;
  const publishStarted = new Promise(resolve => { signalPublish = resolve; });
  const publishGate = new Promise(resolve => { releasePublish = resolve; });
  const archiveStarted = new Promise(resolve => { signalArchive = resolve; });
  const archiveGate = new Promise(resolve => { releaseArchive = resolve; });
  const pageDraft = { props: { formId, formBindingVersion: 1 } };
  const publishedPageSnapshot = { props: {} };
  const publicRoot = resolve(import.meta.dirname, "../../public");
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    response.setHeader("Access-Control-Allow-Origin", "*");
    const json = payload => { response.setHeader("Content-Type", "application/json; charset=utf-8"); response.end(JSON.stringify(payload)); };
    if (url.pathname === "/") { response.setHeader("Content-Type", "text/html; charset=utf-8"); return response.end("<!doctype html><html><body></body></html>"); }
    if (url.pathname === "/editor-v2/core/form-conditions.js") {
      response.setHeader("Content-Type", "text/javascript");
      return response.end(await readFile(resolve(import.meta.dirname, "../../public/editor-v2/core/form-conditions.js")));
    }
    if (url.pathname === "/editor-v2/ui/forms-inspector.js") {
      response.setHeader("Content-Type", "text/javascript; charset=utf-8");
      return response.end(await readFile(resolve(publicRoot, "editor-v2/ui/forms-inspector.js")));
    }
    if (url.pathname === "/api/admin/forms" && request.method === "GET" && !url.searchParams.has("formId")) {
      return json({ ok: true, data: [{ id: formId, name: storedDefinition.name, status: formStatus, currentVersion, publishedVersion }] });
    }
    if (url.pathname === "/api/admin/forms" && request.method === "GET" && url.searchParams.get("formId") === formId) {
      return json({ ok: true, data: { id: formId, name: storedDefinition.name, status: formStatus, currentVersion, publishedVersion, fileUploadsEnabled: uploadsEnabled, definition: storedDefinition } });
    }
    if (url.pathname === "/api/admin/forms" && request.method === "POST") {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      formActions.push(body.action);
      if (body.action === "save") {
        assert.equal(body.expectedVersion, currentVersion);
        storedDefinition = body.definition;
        currentVersion += 1;
        return json({ ok: true, data: { id: formId, status: formStatus, currentVersion } });
      }
      if (body.action === "publish") {
        assert.equal(body.expectedVersion, currentVersion);
        assert.match(storedDefinition.consent.privacyUrl, /^https:\/\//);
        signalPublish(); await publishGate;
        publishedVersion = currentVersion;
        formStatus = "published";
        return json({ ok: true, data: { id: formId, status: formStatus, publishedVersion } });
      }
      if (body.action === "archive") {
        assert.equal(body.expectedVersion, currentVersion);
        signalArchive(); await archiveGate;
        formStatus = "archived";
        return json({ ok: true, data: { id: formId, status: formStatus } });
      }
    }
    response.writeHead(404).end();
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium", args: ["--no-sandbox"] });
  t.after(async () => { releasePublish(); releaseArchive(); await browser.close(); await new Promise(resolve => server.close(resolve)); });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const base = `http://127.0.0.1:${server.address().port}`;
  const selected = await page.evaluate(async ({ base, formId, draft, published }) => {
    const { renderFormsInspector } = await import(`${base}/editor-v2/ui/forms-inspector.js`);
    const node = { id: "form-node", props: { formId, formBindingVersion: 1 } };
    let selectionChanges = 0;
    let nodePropChanges = 0;
    const root = renderFormsInspector(node, { onPropsChange(props) {
      node.props = { ...node.props, ...props };
      draft.props = { ...draft.props, ...props };
      nodePropChanges += 1;
    }, onSelect(id) {
      selectionChanges += 1;
      if (id) { draft.props.formId = id; draft.props.formBindingVersion = 1; }
      else delete draft.props.formId;
    } });
    document.body.append(root);
    await new Promise(resolve => {
      const observer = new MutationObserver(() => {
        if (root.querySelector('[aria-label="Űrlap neve"]')) { observer.disconnect(); resolve(); }
      });
      observer.observe(root, { childList: true, subtree: true });
      if (root.querySelector('[aria-label="Űrlap neve"]')) { observer.disconnect(); resolve(); }
    });
    window.__formInspectorState = { node, draft, get nodePropChanges() { return nodePropChanges; } };
    return { selectionChanges, draft, published };
  }, { base, formId, draft: pageDraft, published: publishedPageSnapshot });
  assert.equal(selected.selectionChanges, 1);
  assert.deepEqual(selected.draft.props, { formId, formBindingVersion: 1 });
  assert.deepEqual(selected.published.props, {});

  const accessibleName = page.getByRole("textbox", { name: "Űrlapblokk elérhető neve" });
  assert.equal(await accessibleName.getAttribute("maxlength"), "160");
  assert.equal(await accessibleName.getAttribute("data-inspector-key"), "props.ariaLabel");
  await accessibleName.fill("Kapcsolatfelvételi űrlap");
  assert.deepEqual(await page.evaluate(() => window.__formInspectorState.draft.props), {
    formId, formBindingVersion: 1, ariaLabel: "Kapcsolatfelvételi űrlap"
  }, "the accessible name is authored in the page draft's props.ariaLabel");
  assert.equal(await page.evaluate(() => window.__formInspectorState.node.props.ariaLabel), "Kapcsolatfelvételi űrlap");
  assert.ok(await page.evaluate(() => window.__formInspectorState.nodePropChanges) > 0);
  assert.deepEqual(formActions, [], "editing the block accessible name does not save or publish the form");
  assert.deepEqual(selected.published.props, {}, "editing the accessible name does not publish the page");

  const preview = page.locator(".form-inspector-preview");
  const assertPreviewHelpIsDescribed = async (target, text) => {
    const help = preview.locator(".form-inspector-preview-field small").filter({ hasText: text }).last();
    const id = await help.getAttribute("id");
    const ids = (await target.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
    assert.ok(id, "preview help has an ID for assistive-technology references");
    assert.ok(ids.includes(id), `${await target.getAttribute("aria-label")} references its visible help copy`);
    assert.equal(await page.locator(`#${id}`).textContent(), text, "described-by points to the rendered text, not markup");
  };
  await preview.waitFor({ state: "visible" });
  assert.equal(await preview.getByRole("heading", { name: "Űrlap előnézete" }).count(), 1);
  assert.match(await preview.locator(".form-inspector-preview-notice").textContent(), /nem küld adatot és nem publikál/);
  assert.equal(await preview.locator("form").count(), 0, "the preview has no form or submit lifecycle");
  const publish = page.getByRole("button", { name: "Űrlap publikálása" });
  assert.equal(await publish.isDisabled(), true, "an HTTP privacy notice URL cannot be published before any edits");
  assert.match(await page.getByRole("status").filter({ hasText: "Publikáláshoz érvényes HTTPS-címet" }).textContent(), /érvényes HTTPS/,
    "the Inspector explains why the legacy HTTP notice must be corrected");
  assert.deepEqual(await preview.locator("input, select, textarea, button").evaluateAll(elements => elements.map(element => element.matches(":disabled"))),
    [true, true, true, true, true], "every preview control, including required consent, is inert");
  assert.equal(await preview.getByLabel('E-mail "creator"').getAttribute("type"), "email");
  assert.equal(await preview.getByLabel("Üzenet").evaluate(element => element.tagName), "TEXTAREA");
  assert.match(await preview.locator(".form-inspector-preview-consent").textContent(), /Elfogadom/);
  const consentPreview = preview.getByRole("checkbox", { name: "Elfogadom." });
  assert.equal(await consentPreview.isDisabled(), true, "the required consent control is visible but inert in the Inspector");
  assert.equal(await consentPreview.getAttribute("required"), "", "the preview shows consent as a required public-form field");
  assert.equal(await preview.getByRole("link", { name: /Adatkezelési tájékoztató/ }).count(), 0,
    "an invalid legacy HTTP privacy notice is not offered as a preview link");

  const cards = page.locator(".form-inspector-field-card");
  const fieldIds = () => cards.evaluateAll(elements => elements.map(element => element.dataset.formFieldId));
  assert.equal(await cards.nth(0).getByRole("button", { name: 'Mező feljebb: E-mail "creator"' }).isDisabled(), true,
    "the first field cannot move above the start of the ordered schema");
  const fieldHelpText = 'Kizárólag kapcsolattartásra használjuk. <img src=x onerror=alert(1)>';
  const fieldHelp = cards.nth(0).getByLabel("Súgó a mezőhöz");
  await fieldHelp.fill(fieldHelpText);
  const helpPreview = preview.locator(".form-inspector-preview-field").first().locator("small");
  assert.equal(await helpPreview.textContent(), fieldHelpText, "help copy appears in the live draft preview as text");
  assert.equal(await helpPreview.locator("img").count(), 0, "Inspector help copy is inert text, never markup");
  await assertPreviewHelpIsDescribed(preview.getByLabel('E-mail "creator"'), fieldHelpText);
  await cards.nth(2).getByLabel("Súgó a mezőhöz").fill("Az üzenetben ne küldj jelszót.");
  await assertPreviewHelpIsDescribed(preview.getByLabel("Üzenet"), "Az üzenetben ne küldj jelszót.");
  assert.deepEqual(formActions, [], "editing field help does not implicitly save or publish the form");
  assert.equal(publishedVersion, null);
  assert.equal(await cards.nth(2).getByRole("button", { name: "Mező lejjebb: Üzenet" }).isDisabled(), true,
    "the last field cannot move beyond the schema boundary");
  await cards.nth(0).getByRole("button", { name: 'Mező lejjebb: E-mail "creator"' }).click();
  assert.deepEqual(await fieldIds(), ["field-2", "email", "field-3"], "moving down changes only the draft field order");
  assert.equal(await cards.nth(1).getByRole("button", { name: 'Mező lejjebb: E-mail "creator"' }).evaluate(element => element === document.activeElement), true,
    "re-rendering after move preserves focus on the moved field action");
  await cards.nth(1).getByRole("button", { name: 'Mező feljebb: E-mail "creator"' }).click();
  assert.deepEqual(await fieldIds(), ["email", "field-2", "field-3"], "the up action reverses the ordered move");
  assert.equal(await cards.nth(0).getByRole("button", { name: 'Mező lejjebb: E-mail "creator"' }).evaluate(element => element === document.activeElement), true,
    "a move to the first row focuses its enabled opposite-direction action");
  await cards.nth(0).getByRole("button", { name: 'Mező lejjebb: E-mail "creator"' }).click();
  await cards.nth(1).getByRole("button", { name: 'Mező lejjebb: E-mail "creator"' }).click();
  assert.deepEqual(await fieldIds(), ["field-2", "field-3", "email"], "moving to the final row preserves the order");
  assert.equal(await cards.nth(2).getByRole("button", { name: 'Mező feljebb: E-mail "creator"' }).evaluate(element => element === document.activeElement), true,
    "a move to the final row focuses its enabled opposite-direction action");
  await cards.nth(2).getByRole("button", { name: 'Mező feljebb: E-mail "creator"' }).click();
  await cards.nth(1).getByRole("button", { name: 'Mező feljebb: E-mail "creator"' }).click();
  assert.deepEqual(await fieldIds(), ["email", "field-2", "field-3"]);
  assert.deepEqual(formActions, [], "reordering never saves or publishes implicitly");
  assert.equal(publishedVersion, null);

  const firstFieldType = cards.nth(0).getByLabel("Mezőtípus");
  await firstFieldType.selectOption("select");
  assert.equal(await cards.nth(0).getByLabel("Mezőtípus").evaluate(element => element === document.activeElement), true,
    "changing a field type should return focus to its replacement type selector");
  assert.equal(await cards.nth(0).getByLabel("Választások (soronként egy)").count(), 1,
    "select fields should retain their type-specific option editor after rerender");
  assert.equal(await preview.getByLabel('E-mail "creator"').evaluate(element => element.tagName), "SELECT",
    "the preview updates from unsaved draft field types");
  await assertPreviewHelpIsDescribed(preview.getByLabel('E-mail "creator"'), fieldHelpText);
  assert.equal(await preview.getByLabel('E-mail "creator"').isDisabled(), true);
  assert.equal(await preview.getByLabel('E-mail "creator"').locator("option").nth(1).textContent(), "Első választás");

  const conditionalField = cards.nth(2);
  await conditionalField.getByLabel("Feltétel forrása").selectOption("email");
  assert.equal(await conditionalField.getByLabel("Feltétel értéke").inputValue(), "Első választás");
  assert.match(await preview.locator(".form-inspector-preview-field").nth(2).textContent(), /Csak akkor jelenik meg: E-mail "creator" = Első választás/);
  assert.equal(await page.getByRole("button", { name: "Űrlap publikálása" }).isDisabled(), true,
    "a new conditional rule remains an unsaved form draft");
  await cards.nth(0).getByLabel("Mezőtípus").selectOption("checkbox");
  assert.equal(await page.locator(".form-inspector-field-card").nth(2).getByLabel("Feltétel forrása").inputValue(), "",
    "changing a source into an unsupported type clears dependent rules instead of leaving an invalid schema");
  await page.getByRole("status").filter({ hasText: "mezők feltételeit újra be kell állítani" }).waitFor();
  await cards.nth(0).getByLabel("Mezőtípus").selectOption("select");
  await page.locator(".form-inspector-field-card").nth(2).getByLabel("Feltétel forrása").selectOption("email");
  await cards.nth(2).getByLabel("Feltétel értéke").selectOption("Első választás");

  await cards.nth(1).getByLabel("Mezőtípus").selectOption("radio");
  const radioOptions = cards.nth(1).getByLabel("Választások (soronként egy)");
  assert.equal(await radioOptions.count(), 1, "radio fields share the bounded option editor");
  await radioOptions.fill("<img src=x onerror=alert(1)>\nDiscord");
  assert.equal(await cards.nth(1).getByLabel("Maximális karakterszám").count(), 0, "radio options do not expose text length");
  assert.deepEqual(await preview.getByRole("group", { name: "Név" }).getByRole("radio").evaluateAll(elements => elements.map(element => element.matches(":disabled"))),
    [true, true], "radio options are visible but cannot be selected or submitted");
  assert.equal(await preview.locator("img").count(), 0, "untrusted form option text is rendered as text, never as HTML");
  assert.equal(await preview.locator(".form-inspector-preview-choices").textContent().then(text => text.includes("<img src=x onerror=alert(1)>")), true);
  await cards.nth(1).getByLabel("Súgó a mezőhöz").fill("Válassz egy csatornát.");
  const radioPreview = preview.getByRole("group", { name: "Név" });
  await assertPreviewHelpIsDescribed(radioPreview, "Válassz egy csatornát.");
  for (const control of await radioPreview.getByRole("radio").all()) await assertPreviewHelpIsDescribed(control, "Válassz egy csatornát.");
  await cards.nth(2).getByLabel("Mezőtípus").selectOption("url");
  assert.equal(await cards.nth(2).getByLabel("Mezőtípus").evaluate(element => element === document.activeElement), true,
    "changing to a URL field preserves focus on its type control");
  assert.equal(await cards.nth(2).getByLabel("Maximális karakterszám").count(), 1,
    "URL fields expose the bounded length control");
  assert.equal(await cards.nth(2).getByLabel("Maximális karakterszám").getAttribute("max"), "2048",
    "the Inspector caps URLs at the same limit as the server contract");
  await cards.nth(2).getByLabel("Mezőtípus").selectOption("email");
  const emailLength = cards.nth(2).getByLabel("Maximális karakterszám");
  assert.equal(await emailLength.getAttribute("max"), "254",
    "the email Inspector cannot configure a length above the address standard");
  await emailLength.fill("4000");
  await emailLength.press("Tab");
  assert.equal(await cards.nth(2).getByLabel("Maximális karakterszám").inputValue(), "254",
    "the Inspector clamps legacy or manually entered email limits");
  assert.equal(await preview.getByLabel("Üzenet").getAttribute("maxlength"), "254",
    "the inert preview uses the same email length contract");
  await cards.nth(2).getByLabel("Mezőtípus").selectOption("tel");
  assert.equal(await cards.nth(2).getByLabel("Mezőtípus").evaluate(element => element === document.activeElement), true,
    "changing to a telephone field preserves focus on its type control");
  assert.equal(await cards.nth(2).getByLabel("Maximális karakterszám").getAttribute("max"), "40",
    "the Inspector caps telephone values to the same limit as the server contract");
  assert.equal(await cards.nth(2).getByLabel("Maximális karakterszám").inputValue(), "40",
    "switching from the longer URL limit clamps the stored field length instead of creating a save-invalid definition");
  assert.equal(await preview.getByLabel("Üzenet").getAttribute("type"), "tel");
  await cards.nth(2).getByLabel("Mezőtípus").selectOption("date");
  assert.equal(await cards.nth(2).getByLabel("Maximális karakterszám").count(), 0, "date fields do not expose text length");
  assert.equal(await cards.nth(2).getByLabel("Választások (soronként egy)").count(), 0, "date fields clear irrelevant choices");
  assert.equal(await preview.getByLabel("Üzenet").getAttribute("type"), "date");
  await cards.nth(2).getByLabel("Mezőtípus").selectOption("number");
  assert.equal(await cards.nth(2).getByLabel("Maximális karakterszám").count(), 0, "number fields do not expose a text-only length limit");
  assert.equal(await preview.getByLabel("Üzenet").getAttribute("type"), "number", "the inert draft preview follows the numeric field type");
  assert.equal(await preview.getByLabel("Üzenet").isDisabled(), true, "the numeric preview remains inert and cannot submit data");
  await cards.nth(2).getByLabel("Mezőtípus").selectOption("slider");
  const slider = cards.nth(2);
  assert.equal(await slider.getByLabel("Csúszka minimumértéke").inputValue(), "0");
  assert.equal(await slider.getByLabel("Csúszka maximumértéke").inputValue(), "100");
  assert.equal(await slider.getByLabel("Csúszka lépésköze").inputValue(), "1");
  await slider.getByLabel("Csúszka minimumértéke").fill("0");
  await slider.getByLabel("Csúszka maximumértéke").fill("20");
  const stepInput = slider.getByLabel("Csúszka lépésköze");
  await stepInput.fill("2");
  await stepInput.press("Tab", { timeout: 1_000 });
  const sliderPreview = preview.getByLabel("Üzenet");
  assert.equal(await sliderPreview.getAttribute("type"), "range");
  assert.equal(await sliderPreview.getAttribute("min"), "0");
  assert.equal(await sliderPreview.getAttribute("max"), "20");
  assert.equal(await sliderPreview.getAttribute("step"), "2");
  assert.equal(await sliderPreview.isDisabled(), true, "the slider preview remains inert");
  assert.deepEqual(formActions, [], "editing and previewing slider settings never saves or publishes implicitly");
  assert.equal(publishedVersion, null);
  assert.equal(await preview.getByLabel("Üzenet").isDisabled(), true);
  await cards.nth(1).getByRole("button", { name: "Mező törlése: Név" }).click();
  assert.equal(await cards.nth(1).getByLabel("Mezőcímke").evaluate(element => element === document.activeElement), true,
    "removing a row should focus the next field at the same position");
  await page.getByRole("button", { name: "Mező hozzáadása" }).click();
  assert.equal(await cards.nth(2).getByLabel("Mezőcímke").evaluate(element => element === document.activeElement), true,
    "adding a row should focus its new label control");
  assert.deepEqual(await cards.evaluateAll(elements => elements.map(element => element.dataset.formFieldId)),
    ["email", "field-3", "field-4"], "new field IDs remain unique after removing a row");
  await cards.nth(2).getByRole("button", { name: "Mező törlése: Új mező" }).click();
  assert.equal(await cards.nth(1).getByLabel("Mezőcímke").evaluate(element => element === document.activeElement), true,
    "removing the last row should focus the preceding field");
  assert.deepEqual(formActions, [], "editing field structure must not save or publish implicitly");
  assert.equal(publishedVersion, null);
  assert.deepEqual(pageDraft.props, { formId, formBindingVersion: 1 }, "Inspector edits do not mutate the page draft");
  assert.deepEqual(publishedPageSnapshot.props, {}, "Inspector edits do not mutate the published page snapshot");

  assert.equal(await publish.isDisabled(), true, "an HTTP privacy notice URL cannot be published");
  const lifecycleSave = page.getByRole("button", { name: "Űrlap piszkozat mentése" });
  const formNameInput = page.getByLabel("Űrlap neve");
  await formNameInput.fill("   ");
  assert.equal(await lifecycleSave.isDisabled(), true, "a blank form name is rejected before the server request");
  await formNameInput.fill(definition.name);
  const consentText = page.getByLabel("Adatkezelési hozzájárulás szövege");
  await consentText.fill("   ");
  assert.equal(await lifecycleSave.isDisabled(), true, "blank consent copy is rejected before the server request");
  await page.getByRole("status").filter({ hasText: "adatkezelési szöveg/verzió" }).waitFor();
  assert.deepEqual(formActions, [], "invalid consent copy never sends a save request");
  await consentText.fill(definition.consent.text);
  const firstFieldLabel = page.locator(".form-inspector-field-card").first().getByLabel("Mezőcímke");
  await firstFieldLabel.fill("   ");
  assert.equal(await lifecycleSave.isDisabled(), true, "a blank field label is rejected before the server request");
  await firstFieldLabel.fill(definition.fields[0].label);
  const consentVersion = page.getByLabel("Adatkezelési tájékoztató verziója");
  await consentVersion.fill("");
  assert.equal(await lifecycleSave.isDisabled(), true, "a missing consent version is rejected before the server request");
  await consentVersion.fill(definition.consent.version);
  const successMessage = page.getByLabel("Sikeres beküldés üzenete");
  await successMessage.fill(" ");
  assert.equal(await lifecycleSave.isDisabled(), true, "blank success copy is rejected before the server request");
  assert.deepEqual(formActions, [], "all invalid lifecycle values are blocked client-side");
  await successMessage.fill(definition.successMessage);
  assert.equal(await lifecycleSave.isDisabled(), true, "an invalid legacy privacy link still blocks Save until it is corrected");
  await page.getByLabel("Adatkezelési tájékoztató HTTPS hivatkozása").fill("https://creator.test/privacy");
  const privacyPreviewLink = preview.getByRole("link", { name: "Adatkezelési tájékoztató (új lapon nyílik meg)" });
  assert.equal(await privacyPreviewLink.getAttribute("href"), "https://creator.test/privacy",
    "the inactive Editor preview reflects the draft's valid published notice destination");
  assert.equal(await privacyPreviewLink.getAttribute("target"), "_blank");
  assert.deepEqual((await privacyPreviewLink.getAttribute("rel")).split(/\s+/).sort(), ["noopener", "noreferrer"],
    "opening the notice in a new tab cannot expose the Editor window through window.opener");
  await page.context().route("https://creator.test/**", route => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Privacy fixture</title>" }));
  const privacyPagePromise = page.context().waitForEvent("page");
  await privacyPreviewLink.click();
  const privacyPage = await privacyPagePromise;
  await privacyPage.waitForLoadState();
  assert.equal(new URL(privacyPage.url()).pathname, "/privacy", "the preview link opens only the authored privacy notice");
  await privacyPage.close();
  assert.deepEqual(formActions, [], "viewing the privacy notice never saves or publishes a form");
  assert.equal(publishedVersion, null, "viewing the privacy notice cannot publish a draft");
  assert.deepEqual(publishedPageSnapshot.props, {}, "Form preview interactions cannot publish the page");
  assert.equal(await lifecycleSave.isDisabled(), false, "restoring valid schema data re-enables explicit Save");
  assert.equal(await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).isDisabled(), false);
  assert.equal(await publish.isDisabled(), true, "editing the definition must be saved before it can be published");
  const retention = page.getByLabel("Beküldések megőrzése (nap)");
  await retention.fill("366");
  await retention.press("Tab");
  assert.equal(await retention.inputValue(), "365", "the visible retention control reflects the clamped model value");
  assert.equal(await lifecycleSave.isDisabled(), false, "a clamped valid retention value can be explicitly saved");
  assert.deepEqual(formActions, [], "clamping retention never saves implicitly");
  assert.equal(publishedVersion, null, "clamping retention never publishes implicitly");
  assert.deepEqual(pageDraft.props, { formId, formBindingVersion: 1 });
  assert.deepEqual(publishedPageSnapshot.props, {});
  await retention.fill("");
  await retention.press("Tab");
  assert.equal(await retention.inputValue(), "30", "clearing retention restores the default in the visible control");
  await retention.fill("366");
  await retention.press("Tab");
  assert.equal(await retention.inputValue(), "365");
  await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).click();
  await page.getByRole("status").filter({ hasText: "Űrlap piszkozat mentve: v2" }).waitFor();
  assert.equal(storedDefinition.retentionDays, 365, "Save persists the same normalized retention value shown in the control");
  assert.equal(storedDefinition.fields.find(field => field.id === "email").helpText, fieldHelpText,
    "explicit Save preserves the field help with the versioned form definition");
  assert.deepEqual(storedDefinition.fields.map(field => field.type), ["select", "slider"]);
  assert.deepEqual(storedDefinition.fields.map(field => field.id), ["email", "field-3"],
    "the saved field order persists through explicit save after reordering");
  assert.equal(storedDefinition.schemaVersion, 3);
  assert.deepEqual({ min: storedDefinition.fields[1].min, max: storedDefinition.fields[1].max, step: storedDefinition.fields[1].step }, { min: 0, max: 20, step: 2 });
  assert.deepEqual(storedDefinition.fields[1].condition, { fieldId: "email", equals: "Első választás" });
  assert.deepEqual(formActions, ["save"]);
  assert.equal(publishedVersion, null, "Save updates only the form draft");
  assert.deepEqual(pageDraft.props, { formId, formBindingVersion: 1 });
  assert.deepEqual(publishedPageSnapshot.props, {}, "saving the form does not publish the page");

  assert.equal(await page.getByRole("button", { name: "Űrlap publikálása" }).isDisabled(), false);
  await page.getByRole("button", { name: "Űrlap publikálása" }).click();
  await publishStarted;
  assert.equal(await page.getByLabel("Hozzárendelt űrlap").isDisabled(), true,
    "the active form cannot be changed while its Publish response is pending");
  assert.equal(await page.getByRole("button", { name: "Új űrlap létrehozása" }).isDisabled(), true);
  assert.equal(await page.locator(".form-inspector-editor").evaluate(element => element.inert), true,
    "the selected form remains a stable request snapshot until Publish settles");
  assert.equal(await page.locator(".form-inspector-editor").getAttribute("aria-busy"), "true");
  releasePublish();
  await page.getByRole("status").filter({ hasText: "Űrlap v2 publikálva" }).waitFor();
  assert.deepEqual(formActions, ["save", "publish"]);
  assert.equal(publishedVersion, 2);
  assert.deepEqual(pageDraft.props, { formId, formBindingVersion: 1 });
  assert.deepEqual(publishedPageSnapshot.props, {}, "publishing a form still does not publish the page");

  await page.getByRole("button", { name: "Mező hozzáadása" }).click();
  const boundedNumber = cards.nth(2);
  await boundedNumber.getByLabel("Mezőtípus").selectOption("number");
  const minimum = boundedNumber.getByLabel("Szám minimumértéke");
  const maximum = boundedNumber.getByLabel("Szám maximumértéke");
  await minimum.fill("2.5");
  await maximum.fill("9");
  await maximum.press("Tab", { timeout: 1_000 });
  assert.equal(await preview.getByLabel("Új mező").getAttribute("min"), "2.5");
  assert.equal(await preview.getByLabel("Új mező").getAttribute("max"), "9");
  assert.equal(await preview.getByLabel("Új mező").getAttribute("step"), "any");
  assert.equal(await preview.getByLabel("Új mező").isDisabled(), true, "the preview remains inert with numeric bounds");
  await minimum.fill("10");
  await minimum.press("Tab", { timeout: 1_000 });
  assert.equal(await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).isDisabled(), true,
    "inverted minimum and maximum cannot be saved");
  await minimum.fill("3");
  await minimum.press("Tab", { timeout: 1_000 });
  const save = page.getByRole("button", { name: "Űrlap piszkozat mentése" });
  assert.equal(await save.isDisabled(), false);
  await save.click();
  await page.getByRole("status").filter({ hasText: "Űrlap piszkozat mentve: v3" }).waitFor();
  assert.equal(storedDefinition.schemaVersion, 4);
  assert.deepEqual({ min: storedDefinition.fields[2].min, max: storedDefinition.fields[2].max }, { min: 3, max: 9 });
  assert.deepEqual(formActions, ["save", "publish", "save"]);
  assert.equal(publishedVersion, 2, "saving new numeric constraints does not publish them");

  await page.getByRole("button", { name: "Mező hozzáadása" }).click();
  const minLengthField = cards.nth(3);
  const minimumLength = minLengthField.getByLabel("Minimális karakterszám");
  const maximumLength = minLengthField.getByLabel("Maximális karakterszám");
  await minimumLength.fill("3"); await minimumLength.press("Tab", { timeout: 1_000 });
  assert.equal(await preview.getByRole("textbox", { name: "Új mező" }).getAttribute("minlength"), "3",
    "the inert preview reflects the minimum configured in the Inspector");
  await maximumLength.fill("2"); await maximumLength.press("Tab", { timeout: 1_000 });
  assert.equal(await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).isDisabled(), true,
    "a minimum above the field's maximum cannot be saved");
  assert.match(await page.getByRole("status").textContent(), /minimális karakterszám.*nem lehet nagyobb/);
  await maximumLength.fill("120"); await maximumLength.press("Tab", { timeout: 1_000 });
  assert.equal(await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).isDisabled(), false);
  await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).click();
  await page.getByRole("status").filter({ hasText: "Űrlap piszkozat mentve: v4" }).waitFor();
  assert.equal(storedDefinition.schemaVersion, 5, "minLength upgrades Forms to schema v5 without downgrades");
  assert.equal(storedDefinition.fields.find(field => field.minLength === 3).maxLength, 120);
  assert.deepEqual(formActions, ["save", "publish", "save", "save"]);
  assert.equal(publishedVersion, 2, "saving minimum-length rules leaves the published form version untouched");

  await page.getByRole("button", { name: "Mező hozzáadása" }).click();
  const checkboxGroup = cards.nth(4);
  const checkboxGroupId = await checkboxGroup.getAttribute("data-form-field-id");
  await checkboxGroup.getByLabel("Mezőtípus").selectOption("checkbox_group");
  await checkboxGroup.getByLabel("Súgó a mezőhöz").fill("Több válasz is megadható.");
  const choices = checkboxGroup.getByLabel("Választások (soronként egy)");
  await choices.fill("Kampány\nKözösség\nEgyéb"); await choices.press("Tab", { timeout: 1_000 });
  assert.equal(storedDefinition.schemaVersion, 5, "editing a new multi-choice field does not auto-save");
  assert.deepEqual(await preview.getByRole("group", { name: "Új mező" }).getByRole("checkbox").evaluateAll(elements => elements.map(element => element.matches(":disabled"))),
    [true, true, true], "checkbox-group preview shows all options as inert controls");
  const checkboxGroupPreview = preview.getByRole("group", { name: "Új mező" });
  await assertPreviewHelpIsDescribed(checkboxGroupPreview, "Több válasz is megadható.");
  for (const control of await checkboxGroupPreview.getByRole("checkbox").all()) await assertPreviewHelpIsDescribed(control, "Több válasz is megadható.");
  assert.equal(await preview.getByRole("group", { name: "Új mező" }).getByText("Egyéb").count(), 1,
    "untrusted option labels are displayed as text in the accessible preview");
  await page.getByRole("button", { name: "Mező hozzáadása" }).click();
  const dependentField = cards.nth(5);
  await dependentField.getByLabel("Feltétel forrása").selectOption(checkboxGroupId);
  await dependentField.getByLabel("Feltétel értéke").selectOption("Közösség");
  assert.match(await preview.locator(".form-inspector-preview-field").nth(5).textContent(), /Csak akkor jelenik meg: Új mező = Közösség/);
  const finalSave = page.getByRole("button", { name: "Űrlap piszkozat mentése" });
  assert.equal(await finalSave.isDisabled(), false);
  await finalSave.click();
  await page.getByRole("status").filter({ hasText: "Űrlap piszkozat mentve: v5" }).waitFor();
  assert.equal(storedDefinition.schemaVersion, 6, "checkbox groups upgrade the form to the additive v6 schema");
  assert.deepEqual(storedDefinition.fields[4].options, ["Kampány", "Közösség", "Egyéb"]);
  assert.deepEqual(storedDefinition.fields[5].condition, { fieldId: checkboxGroupId, equals: "Közösség" });
  assert.deepEqual(formActions, ["save", "publish", "save", "save", "save"]);
  assert.equal(publishedVersion, 2, "saving checkbox group options never publishes them implicitly");

  await page.getByRole("button", { name: "Mező hozzáadása" }).click();
  const dateTimeField = cards.nth(6);
  await dateTimeField.getByLabel("Mezőtípus").selectOption("datetime");
  assert.equal(await preview.locator('input[type="datetime-local"]').count(), 1,
    "the inert Editor preview uses the browser's local date-time control");
  assert.equal(await preview.locator('input[type="datetime-local"]').isDisabled(), true,
    "the date-time preview cannot submit data");
  assert.equal(storedDefinition.schemaVersion, 6, "selecting date-time stays in the draft until Save");
  await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).click();
  await page.getByRole("status").filter({ hasText: "Űrlap piszkozat mentve: v6" }).waitFor();
  assert.equal(storedDefinition.schemaVersion, 7, "date-time uses the additive v7 schema");
  assert.equal(storedDefinition.fields[6].type, "datetime");
  assert.deepEqual(formActions, ["save", "publish", "save", "save", "save", "save"]);
  assert.equal(publishedVersion, 2, "saving date-time never publishes the form or page implicitly");

  const dateMinimum = dateTimeField.getByLabel("Dátum és idő minimuma");
  const dateMaximum = dateTimeField.getByLabel("Dátum és idő maximuma");
  await dateMinimum.fill("2027-01-01T09:00"); await dateMinimum.press("Tab", { timeout: 1_000 });
  await dateMaximum.fill("2027-01-31T17:00"); await dateMaximum.press("Tab", { timeout: 1_000 });
  const datePreview = preview.locator('input[type="datetime-local"]');
  assert.equal(await datePreview.getAttribute("min"), "2027-01-01T09:00");
  assert.equal(await datePreview.getAttribute("max"), "2027-01-31T17:00");
  await dateMaximum.fill("2027-01-01T08:00"); await dateMaximum.press("Tab", { timeout: 1_000 });
  assert.equal(await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).isDisabled(), true,
    "an inverted local date-time range cannot be saved");
  await dateMaximum.fill("2027-01-31T17:00"); await dateMaximum.press("Tab", { timeout: 1_000 });
  await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).click();
  await page.getByRole("status").filter({ hasText: "Űrlap piszkozat mentve: v7" }).waitFor();
  assert.equal(storedDefinition.schemaVersion, 11, "date-time bounds upgrade additively to the v11 schema");
  assert.deepEqual({ minDate: storedDefinition.fields[6].minDate, maxDate: storedDefinition.fields[6].maxDate },
    { minDate: "2027-01-01T09:00", maxDate: "2027-01-31T17:00" });
  assert.equal(publishedVersion, 2, "saving date-time bounds leaves the published form and page unchanged");

  const failureMessage = page.getByLabel("Sikertelen beküldés üzenete");
  assert.equal(await failureMessage.inputValue(), "A beküldést most nem tudtuk fogadni. Ellenőrizd az adatokat, majd próbáld újra.",
    "legacy definitions show the stable generic default without being upgraded on read");
  await failureMessage.fill("   ");
  assert.equal(await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).isDisabled(), true,
    "an empty versioned failure message cannot be saved");
  await failureMessage.fill("<img src=x onerror=alert(1)> Kérjük, próbáld később újra.");
  assert.equal(storedDefinition.schemaVersion, 11, "editing the failure copy stays in the v11 draft until Save");
  assert.equal(await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).isDisabled(), false);
  await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).click();
  await page.getByRole("status").filter({ hasText: "Űrlap piszkozat mentve: v8" }).waitFor();
  assert.equal(storedDefinition.schemaVersion, 11);
  assert.equal(storedDefinition.errorMessage, "<img src=x onerror=alert(1)> Kérjük, próbáld később újra.");
  assert.deepEqual(formActions, ["save", "publish", "save", "save", "save", "save", "save", "save"]);
  assert.equal(publishedVersion, 2, "saving the new error message does not publish the form");

  const defaultField = cards.nth(6);
  const defaultToggle = defaultField.getByLabel("Alapérték beállítása");
  await defaultToggle.check();
  assert.match(await defaultField.locator(".form-inspector-status").textContent(), /minden látogatónak megjelenik a publikált űrlapon.*beküldésbe/u,
    "the Inspector warns that a default becomes public authored content and a stored response value");
  assert.equal(await defaultField.locator(".form-inspector-status").isVisible(), true);
  assert.equal(await defaultField.getByRole("textbox", { name: "Alapérték" }).getAttribute("type"), "datetime-local",
    "date-time defaults use the same native local-time editor control");
  const dateDefault = defaultField.getByRole("textbox", { name: "Alapérték" });
  assert.equal(await dateDefault.getAttribute("min"), "2027-01-01T09:00");
  assert.equal(await dateDefault.getAttribute("max"), "2027-01-31T17:00");
  await dateDefault.fill("2027-02-01T10:30");
  assert.equal(await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).isDisabled(), true,
    "an authored date-time default outside its range cannot be saved");
  await dateDefault.fill("2027-01-02T10:30");
  assert.equal(await preview.locator('input[type="datetime-local"]').inputValue(), "2027-01-02T10:30",
    "the inert preview reflects the unsaved default without submitting");
  assert.equal(await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).isDisabled(), false);
  await dateMinimum.fill("2027-01-03T09:00"); await dateMinimum.press("Tab", { timeout: 1_000 });
  assert.equal(await dateDefault.getAttribute("min"), "2027-01-03T09:00",
    "changing date-time bounds updates an already-open authored-default control immediately");
  assert.equal(await dateDefault.evaluate(input => input.validity.rangeUnderflow), true,
    "the default editor's native validity follows the latest minimum");
  assert.equal(await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).isDisabled(), true,
    "an authored default made out of range by a new minimum cannot be saved");
  await dateMinimum.fill("2027-01-01T09:00"); await dateMinimum.press("Tab", { timeout: 1_000 });
  assert.equal(await dateDefault.evaluate(input => input.validity.rangeUnderflow), false,
    "removing the newly introduced underflow restores native validity");
  await dateMaximum.fill("2027-01-02T10:00"); await dateMaximum.press("Tab", { timeout: 1_000 });
  assert.equal(await dateDefault.getAttribute("max"), "2027-01-02T10:00",
    "changing the maximum updates the default control without recreating it");
  assert.equal(await dateDefault.evaluate(input => input.validity.rangeOverflow), true,
    "the default editor's native validity follows the latest maximum");
  assert.equal(await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).isDisabled(), true);
  await dateMaximum.fill("2027-01-31T17:00"); await dateMaximum.press("Tab", { timeout: 1_000 });
  assert.equal(await dateDefault.evaluate(input => input.validity.rangeOverflow), false);
  assert.equal(await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).isDisabled(), false);
  await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).click();
  await page.getByRole("status").filter({ hasText: "Űrlap piszkozat mentve: v9" }).waitFor();
  assert.equal(storedDefinition.schemaVersion, 11, "date bounds remain versioned when a default is added later");
  assert.equal(storedDefinition.fields[6].defaultValue, "2027-01-02T10:30");
  assert.equal(publishedVersion, 2, "saving a default never publishes the form or the page");
  assert.deepEqual(pageDraft.props, { formId, formBindingVersion: 1 });
  assert.deepEqual(publishedPageSnapshot.props, {}, "the Page Model stays independently unpublished");

  assert.equal(await cards.nth(6).getByLabel("Mezőtípus").locator('option[value="file"]').count(), 0,
    "file uploads remain unavailable while the server reports the migration as pending");
  uploadsEnabled = true;
  const selector = page.getByLabel("Hozzárendelt űrlap");
  await selector.selectOption("");
  await selector.selectOption(formId);
  await page.waitForFunction(() => document.querySelector('.form-inspector-field-card [aria-label="Mezőtípus"] option[value="file"]'));
  const uploadField = cards.nth(6);
  assert.equal(await uploadField.getByLabel("Mezőtípus").locator('option[value="file"]').count(), 1,
    "the Editor reveals file fields only after the selected-form capability check succeeds");
  await uploadField.getByLabel("Mezőtípus").selectOption("file");
  await uploadField.getByLabel("Súgó a mezőhöz").fill("PDF vagy kép csatolható.");
  assert.equal(storedDefinition.schemaVersion, 11, "selecting the file type still only edits the local draft");
  assert.equal(await preview.locator('input[type="file"]').count(), 1);
  assert.equal(await preview.locator('input[type="file"]').getAttribute("accept"), "image/jpeg,image/png,image/webp,application/pdf");
  assert.equal(await preview.locator('input[type="file"]').isDisabled(), true, "the Editor preview never uploads a file");
  const filePreview = preview.locator('input[type="file"]');
  await assertPreviewHelpIsDescribed(filePreview, "PDF vagy kép csatolható.");
  const fileDescriptionIds = (await filePreview.getAttribute("aria-describedby")).split(/\s+/).filter(Boolean);
  let hasFilePolicyDescription = false;
  for (const id of fileDescriptionIds) {
    if (/Inaktív előnézet.*legfeljebb 5 MiB/.test(await page.locator(`#${id}`).textContent())) hasFilePolicyDescription = true;
  }
  assert.ok(hasFilePolicyDescription, "the file preview retains its static upload limits alongside authored help");
  assert.match(await uploadField.locator(".form-inspector-preview-notice").filter({ hasText: "legfeljebb 5 MiB" }).textContent(), /legfeljebb 5 MiB.*privát tárba/);
  await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).click();
  await page.getByRole("status").filter({ hasText: "Űrlap piszkozat mentve: v10" }).waitFor();
  assert.equal(storedDefinition.schemaVersion, 11);
  assert.equal(storedDefinition.fields[6].type, "file");
  assert.equal(Object.hasOwn(storedDefinition.fields[6], "minDate"), false, "saving a non-date field removes incompatible date bounds");
  assert.equal(Object.hasOwn(storedDefinition.fields[6], "maxDate"), false);
  assert.equal(Object.hasOwn(storedDefinition.fields[6], "defaultValue"), false);
  assert.equal(formActions.at(-1), "save");
  assert.equal(publishedVersion, 2, "saving the file field does not publish the Form or page");
  assert.deepEqual(pageDraft.props, { formId, formBindingVersion: 1 }, "the Page Model remains unchanged by Form Save");
  assert.deepEqual(publishedPageSnapshot.props, {}, "the published page remains unchanged by Form Save");

  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Űrlap archiválása" }).click();
  await archiveStarted;
  assert.equal(await page.getByLabel("Hozzárendelt űrlap").isDisabled(), true,
    "the active form cannot be changed while its Archive response is pending");
  assert.equal(await page.getByRole("button", { name: "Új űrlap létrehozása" }).isDisabled(), true);
  assert.equal(await page.locator(".form-inspector-editor").evaluate(element => element.inert), true);
  assert.equal(await page.locator(".form-inspector-editor").getAttribute("aria-busy"), "true",
    "the Editor exposes the pending archive state accessibly");
  releaseArchive();
  await page.getByRole("status").filter({ hasText: "Az űrlap archiválva" }).waitFor();
  assert.equal(await page.getByLabel("Hozzárendelt űrlap").inputValue(), "");
  assert.equal(formActions.at(-1), "archive");
  assert.equal(formActions.filter(action => action === "publish").length, 1);
});

test("Forms Inspector displays inbox values with historical labels as text", async t => {
  const context = {ownerId:"editor-one",siteId:"site-one"};
  const requests = [], writes = [];
  let badContext = false;
  const fileId = "a1111111-1111-4111-8111-111111111111";
  const historical = {
    id: "22222222-2222-4222-8222-222222222222", formId, formVersion: 1, pageId: "home", pageRevisionId: "rev-1",
    status: "new", receivedAt: "2026-11-30T12:00:00.000Z", consentVersion: "privacy-v1",
    consentAcceptedAt: "2026-11-30T12:00:00.000Z",
    fields: [{ id: "email", label: "Régi <img src=x onerror=alert(1)>" }, { id: "message", label: "Korábbi kérdés" }, {id:"file",label:"Régi csatolmány"}],
    values: { email: "creator@example.test", message: "Régi beküldés", file:[fileId] },
    uploads:[{fieldId:"file",uploadId:fileId,displayName:"portfolio.pdf",sizeBytes:2048}]
  };
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    response.setHeader("Access-Control-Allow-Origin", "*");
    const json = payload => { response.setHeader("Content-Type", "application/json; charset=utf-8"); response.end(JSON.stringify(payload)); };
    if (url.pathname === "/") { response.setHeader("Content-Type", "text/html; charset=utf-8"); return response.end("<!doctype html><html><body></body></html>"); }
    if (url.pathname === "/editor-v2/core/form-conditions.js") {
      response.setHeader("Content-Type", "text/javascript");
      return response.end(await readFile(resolve(import.meta.dirname, "../../public/editor-v2/core/form-conditions.js")));
    }
    if (url.pathname === "/editor-v2/ui/forms-inspector.js") {
      response.setHeader("Content-Type", "text/javascript; charset=utf-8");
      return response.end(await readFile(resolve(import.meta.dirname, "../../public/editor-v2/ui/forms-inspector.js")));
    }
    if (url.pathname === "/api/admin/forms" && request.method === "GET" && url.searchParams.has("submissions")) {
      requests.push(Object.fromEntries(url.searchParams));
      const filter=url.searchParams.get("status"),before=url.searchParams.get("before"),q=url.searchParams.get("q");
      const items=filter&&filter!==historical.status?[]:q==="none"?[]:before?[{...historical,id:"b1111111-1111-4111-8111-111111111111",values:{message:"Második oldal"}}]:[historical];
      return json({ ok: true, data: { formId,historyContext:badContext?{ownerId:"another-account",siteId:context.siteId}:context,items, nextCursor: items.length&&!before?"next-page":null } });
    }
    if (url.pathname === "/api/admin/forms" && request.method === "PATCH") {
      const chunks=[];for await(const chunk of request)chunks.push(chunk);
      const body=JSON.parse(Buffer.concat(chunks).toString());writes.push(body);historical.status=body.status;
      return json({ok:true,data:{id:body.submissionId,status:body.status,formId,historyContext:context}});
    }
    if (url.pathname === "/api/admin/forms" && request.method === "GET" && !url.searchParams.has("formId")) {
      return json({ ok: true, data: [{ id: formId, name: "Kapcsolat", status: "published", currentVersion: 2, publishedVersion: 1 }] });
    }
    if (url.pathname === "/api/admin/forms" && request.method === "GET" && url.searchParams.get("formId") === formId) {
      return json({ ok: true, data: {
        id: formId, name: "Kapcsolat", status: "published", currentVersion: 2, publishedVersion: 1,historyContext:context,
        definition: { ...structuredClone(definition), fields: [
          { id: "email", type: "email", label: "Current email", required: true, maxLength: 254 },
          { id: "message", type: "textarea", label: "Current message", required: true, maxLength: 500 }
        ] }
      } });
    }
    response.writeHead(404).end();
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium", args: ["--no-sandbox"] });
  t.after(async () => { await browser.close(); await new Promise(resolve => server.close(resolve)); });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(async ({ base, formId }) => {
    const { renderFormsInspector } = await import(`${base}/editor-v2/ui/forms-inspector.js`);
    document.body.append(renderFormsInspector({ props: { formId, formBindingVersion: 1 } }, {}));
  }, { base: `http://127.0.0.1:${server.address().port}`, formId });
  await page.getByText("Beküldések kezelése").click();
  await page.getByRole("button", { name: "Keresés" }).click();
  const inbox = page.locator(".form-inspector-inbox-items");
  await inbox.getByText("Régi beküldés").waitFor();
  assert.deepEqual(await inbox.locator("dt").allTextContents(), ["Régi <img src=x onerror=alert(1)>", "Korábbi kérdés", "Régi csatolmány"]);
  assert.deepEqual(await inbox.locator("dd").allTextContents(), ["creator@example.test", "Régi beküldés", "portfolio.pdf · 2 KiB"]);
  assert.equal(await inbox.locator("img").count(), 0, "historical field labels are displayed as text, never parsed as HTML");
  assert.equal(await inbox.getByText("Current email").count(), 0, "current draft labels cannot relabel old submission values");
  const href=await inbox.getByRole("link",{name:"portfolio.pdf · 2 KiB"}).getAttribute("href");
  assert.deepEqual(Object.fromEntries(new URL(href,"https://creator.test").searchParams),{uploadId:fileId,formId,submissionId:historical.id,expectedOwnerId:context.ownerId,expectedSiteId:context.siteId});
  assert.deepEqual(requests[0],{submissions:formId,limit:"50",expectedOwnerId:context.ownerId,expectedSiteId:context.siteId});
  const textSearch=page.getByLabel("Beküldések keresése"),filter=page.getByLabel("Beküldések állapotszűrője"),more=page.getByRole("button",{name:"További beküldések"});
  await textSearch.fill("needle");assert.equal(await more.isDisabled(),true,"editing the search invalidates More until the query is applied");
  await filter.selectOption("new");await inbox.getByText("Régi beküldés").waitFor();
  assert.deepEqual(requests.at(-1),{...requests[0],q:"needle",status:"new"});
  await more.click();await inbox.getByText("Második oldal").waitFor();assert.deepEqual(requests.at(-1),{...requests[0],q:"needle",status:"new",before:"next-page"});
  const first=inbox.locator("article").first();await first.getByLabel("Beküldés állapota").selectOption("reviewed");await first.getByRole("button",{name:"Állapot mentése"}).click();
  await page.getByText("Nincs a keresésnek vagy szűrésnek megfelelő beküldés.").waitFor();
  assert.deepEqual(writes,[{formId,submissionId:historical.id,status:"reviewed",expectedStatus:"new",expectedOwnerId:context.ownerId,expectedSiteId:context.siteId}]);
  assert.deepEqual(requests.at(-1),{...requests[0],q:"needle",status:"new"},"reviewing an item reloads the applied filter from page one");
  await filter.selectOption("reviewed");await inbox.getByText("Régi beküldés").waitFor();
  assert.equal(await page.getByRole("button",{name:"Űrlap piszkozat mentése"}).isDisabled(),true,"inbox review does not modify form draft");
  badContext=true;await page.getByRole("button",{name:"Keresés"}).click();await page.getByText("A megnyitott űrlap vagy fiók megváltozott. Töltsd újra az űrlapszerkesztőt.").waitFor();
  assert.equal(await inbox.locator("article").count(),0,"mismatched account response never renders private data");
  assert.equal(await more.isVisible(),false);
});

test("Forms Inspector locks the selected draft while Save is pending and restores edits after failure", async t => {
  let currentVersion = 1;
  let savedName = definition.name;
  let saveRequests = 0;
  let releaseFirstSave;
  let signalFirstSave;
  const firstSaveReceived = new Promise(resolve => { signalFirstSave = resolve; });
  const firstSaveGate = new Promise(resolve => { releaseFirstSave = resolve; });
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    const json = (payload, status = 200) => {
      response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      response.end(JSON.stringify(payload));
    };
    if (url.pathname === "/") { response.setHeader("Content-Type", "text/html; charset=utf-8"); return response.end("<!doctype html><html><body></body></html>"); }
    if (url.pathname === "/editor-v2/core/form-conditions.js") {
      response.setHeader("Content-Type", "text/javascript");
      return response.end(await readFile(resolve(import.meta.dirname, "../../public/editor-v2/core/form-conditions.js")));
    }
    if (url.pathname === "/editor-v2/ui/forms-inspector.js") {
      response.setHeader("Content-Type", "text/javascript; charset=utf-8");
      return response.end(await readFile(resolve(import.meta.dirname, "../../public/editor-v2/ui/forms-inspector.js")));
    }
    if (url.pathname === "/api/admin/forms" && request.method === "GET" && !url.searchParams.has("formId")) {
      return json({ ok: true, data: [{ id: formId, name: savedName, status: "draft", currentVersion, publishedVersion: null }] });
    }
    if (url.pathname === "/api/admin/forms" && request.method === "GET" && url.searchParams.get("formId") === formId) {
      return json({ ok: true, data: { id: formId, name: savedName, status: "draft", currentVersion, publishedVersion: null,
        definition: { ...structuredClone(definition), name: savedName, consent: { ...definition.consent, privacyUrl: "https://creator.test/privacy" } } } });
    }
    if (url.pathname === "/api/admin/forms" && request.method === "POST") {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      assert.equal(body.action, "save");
      assert.equal(body.expectedVersion, currentVersion);
      saveRequests += 1;
      if (saveRequests === 1) {
        signalFirstSave();
        await firstSaveGate;
        return json({ ok: false, error: { message: "Ideiglenes mentési hiba." } }, 503);
      }
      savedName = body.definition.name;
      currentVersion += 1;
      return json({ ok: true, data: { id: formId, status: "draft", currentVersion } });
    }
    response.writeHead(404).end();
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium", args: ["--no-sandbox"] });
  t.after(async () => { releaseFirstSave(); await browser.close(); await new Promise(resolve => server.close(resolve)); });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(async ({ base, formId }) => {
    const { renderFormsInspector } = await import(`${base}/editor-v2/ui/forms-inspector.js`);
    document.body.append(renderFormsInspector({ props: { formId, formBindingVersion: 1 } }, {}));
  }, { base: `http://127.0.0.1:${server.address().port}`, formId });

  const formName = page.getByLabel("Űrlap neve");
  await formName.fill("Megőrzendő piszkozat");
  const save = page.getByRole("button", { name: "Űrlap piszkozat mentése" });
  await save.click();
  await firstSaveReceived;

  assert.equal(await page.getByLabel("Hozzárendelt űrlap").isDisabled(), true,
    "changing the selected form while its save is pending could otherwise apply the response to the wrong form");
  assert.equal(await page.getByRole("button", { name: "Új űrlap létrehozása" }).isDisabled(), true);
  assert.equal(await page.locator(".form-inspector-editor").evaluate(element => element.inert), true,
    "the complete editor subtree is non-interactive for the in-flight request snapshot");
  assert.equal(await page.locator(".form-inspector-editor").getAttribute("aria-busy"), "true",
    "assistive technology can identify the pending save state");

  releaseFirstSave();
  await page.getByRole("status").filter({ hasText: "Ideiglenes mentési hiba." }).waitFor();
  assert.equal(await page.locator(".form-inspector-editor").evaluate(element => element.inert), false,
    "a failed request restores editor controls");
  assert.equal(await page.locator(".form-inspector-editor").getAttribute("aria-busy"), null);
  assert.equal(await formName.inputValue(), "Megőrzendő piszkozat", "a failed request keeps the unsaved value");
  assert.equal(await page.getByLabel("Hozzárendelt űrlap").isDisabled(), false);
  assert.equal(await page.getByRole("button", { name: "Új űrlap létrehozása" }).isDisabled(), false);
  assert.equal(await save.isDisabled(), false, "the retained draft can be retried");

  await save.click();
  await page.getByRole("status").filter({ hasText: "Űrlap piszkozat mentve: v2" }).waitFor();
  assert.equal(savedName, "Megőrzendő piszkozat");
  assert.equal(saveRequests, 2);
});

test("consent-policy preview follows the draft while public Forms changes only after explicit Form Publish", async t => {
  const consentV1 = { text: "A régi adatkezelési tájékoztatót elfogadom.", version: "privacy-v1", privacyUrl: "https://creator.test/privacy-v1" };
  const consentV2 = { text: "Az új adatkezelési tájékoztatót elfogadom.", version: "privacy-v2", privacyUrl: "https://creator.test/privacy-v2" };
  let currentVersion = 1;
  let publishedVersion = 1;
  let formStatus = "published";
  let draftDefinition = { ...structuredClone(definition), consent: structuredClone(consentV1) };
  let publishedDefinition = structuredClone(draftDefinition);
  const formActions = [];
  const pageDraft = { props: { formId, formBindingVersion: 1 } };
  const publishedPage = { props: { formId, formBindingVersion: 1 } };
  const publicRoot = resolve(import.meta.dirname, "../../public");
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    const json = payload => { response.setHeader("Content-Type", "application/json; charset=utf-8"); response.end(JSON.stringify(payload)); };
    if (url.pathname === "/") { response.setHeader("Content-Type", "text/html; charset=utf-8"); return response.end("<!doctype html><html><body></body></html>"); }
    if (url.pathname === "/editor-v2/core/form-conditions.js") {
      response.setHeader("Content-Type", "text/javascript");
      return response.end(await readFile(resolve(import.meta.dirname, "../../public/editor-v2/core/form-conditions.js")));
    }
    if (url.pathname === "/editor-v2/ui/forms-inspector.js") {
      response.setHeader("Content-Type", "text/javascript; charset=utf-8");
      return response.end(await readFile(resolve(publicRoot, "editor-v2/ui/forms-inspector.js")));
    }
    if (url.pathname === "/api/admin/forms" && request.method === "GET" && !url.searchParams.has("formId")) {
      return json({ ok: true, data: [{ id: formId, name: draftDefinition.name, status: formStatus, currentVersion, publishedVersion }] });
    }
    if (url.pathname === "/api/admin/forms" && request.method === "GET" && url.searchParams.get("formId") === formId) {
      return json({ ok: true, data: { id: formId, name: draftDefinition.name, status: formStatus, currentVersion, publishedVersion,
        definition: draftDefinition, fileUploadsEnabled: false } });
    }
    if (url.pathname === "/api/admin/forms" && request.method === "POST") {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      formActions.push(body.action);
      assert.equal(body.expectedVersion, currentVersion);
      if (body.action === "save") {
        draftDefinition = body.definition;
        currentVersion += 1;
        return json({ ok: true, data: { id: formId, status: formStatus, currentVersion } });
      }
      if (body.action === "publish") {
        assert.equal(body.definition, undefined, "Form Publish must not implicitly resubmit a draft definition");
        publishedVersion = currentVersion;
        publishedDefinition = structuredClone(draftDefinition);
        formStatus = "published";
        return json({ ok: true, data: { id: formId, status: formStatus, publishedVersion } });
      }
      return json({ ok: false, error: { message: "Unexpected Forms action" } });
    }
    if (url.pathname === "/api/public/forms" && request.method === "GET") {
      return json({ ok: true, data: { id: formId, name: publishedDefinition.name, version: publishedVersion, definition: publishedDefinition } });
    }
    response.writeHead(404).end();
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium", args: ["--no-sandbox"] });
  t.after(async () => { await browser.close(); await new Promise(resolve => server.close(resolve)); });
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const base = `http://127.0.0.1:${server.address().port}`;
  await page.evaluate(async ({ base, formId, pageDraft, publishedPage }) => {
    const { renderFormsInspector } = await import(`${base}/editor-v2/ui/forms-inspector.js`);
    const root = renderFormsInspector({ props: { formId, formBindingVersion: 1 } }, {
      onPropsChange(props) { pageDraft.props = { ...pageDraft.props, ...props }; }
    });
    document.body.append(root);
    window.__formPageSnapshots = { pageDraft, publishedPage };
  }, { base, formId, pageDraft, publishedPage });

  const consentText = page.getByLabel("Adatkezelési hozzájárulás szövege");
  await consentText.waitFor();
  await consentText.fill(consentV2.text);
  await page.getByLabel("Adatkezelési tájékoztató verziója").fill(consentV2.version);
  await page.getByLabel("Adatkezelési tájékoztató HTTPS hivatkozása").fill(consentV2.privacyUrl);

  const preview = page.locator(".form-inspector-preview");
  const draftConsent = preview.getByRole("checkbox", { name: consentV2.text, exact: true });
  assert.equal(await draftConsent.isDisabled(), true, "draft consent is visible but cannot be accepted in the Inspector");
  assert.equal(await draftConsent.getAttribute("required"), "", "the preview preserves the public required-consent contract");
  const draftPrivacy = preview.getByRole("link", { name: /Adatkezelési tájékoztató/ });
  assert.equal(await draftPrivacy.getAttribute("href"), consentV2.privacyUrl, "the draft preview follows the edited privacy destination");
  assert.equal(await draftPrivacy.getAttribute("rel"), "noopener noreferrer");
  assert.equal(await preview.locator("form").count(), 0, "the live draft preview has no submission lifecycle");

  const readPublicPolicy = () => page.evaluate(async formId => {
    const response = await fetch(`/api/public/forms?formId=${encodeURIComponent(formId)}`);
    return { status: response.status, payload: await response.json() };
  }, formId);
  const beforeSave = await readPublicPolicy();
  assert.equal(beforeSave.status, 200);
  assert.equal(beforeSave.payload.data.version, 1);
  assert.deepEqual(beforeSave.payload.data.definition.consent, consentV1, "typing in the Inspector does not publish privacy policy");
  assert.deepEqual(formActions, []);

  await page.getByRole("button", { name: "Űrlap piszkozat mentése" }).click();
  await page.getByRole("status").filter({ hasText: "Űrlap piszkozat mentve: v2" }).waitFor();
  assert.deepEqual(formActions, ["save"]);
  assert.equal(currentVersion, 2);
  assert.equal(publishedVersion, 1, "Form Save advances only the draft version");
  const afterSave = await readPublicPolicy();
  assert.equal(afterSave.payload.data.version, 1);
  assert.deepEqual(afterSave.payload.data.definition.consent, consentV1, "public readers retain the prior published consent after Save");

  await page.getByRole("button", { name: "Űrlap publikálása" }).click();
  await page.getByRole("status").filter({ hasText: /Űrlap publikálva|publikálva/ }).waitFor();
  assert.deepEqual(formActions, ["save", "publish"], "Form Publish is explicit and does not send an implicit second Save");
  assert.equal(publishedVersion, 2);
  const afterPublish = await readPublicPolicy();
  assert.equal(afterPublish.payload.data.version, 2);
  assert.deepEqual(afterPublish.payload.data.definition.consent, consentV2, "public readers receive the new policy only after Form Publish");
  assert.deepEqual(await page.evaluate(() => window.__formPageSnapshots), {
    pageDraft: { props: { formId, formBindingVersion: 1 } },
    publishedPage: { props: { formId, formBindingVersion: 1 } }
  }, "editing consent leaves both the page draft and published page snapshot untouched");
});

test("Forms Inspector locks selection while creating a form and restores it when creation fails", async t => {
  const secondFormId = "22222222-2222-4222-8222-222222222222";
  const createdFormId = "33333333-3333-4333-8333-333333333333";
  const makeForm = (id, name) => ({
    id, name, status: "draft", currentVersion: 1, publishedVersion: null,
    definition: { ...structuredClone(definition), name, consent: { ...definition.consent, privacyUrl: "https://creator.test/privacy" } }
  });
  const forms = [makeForm(formId, "Kapcsolat"), makeForm(secondFormId, "Másik űrlap"), makeForm(createdFormId, "Új kapcsolat")];
  const createActions = [];
  let created = false;
  let releaseFailedCreate;
  let releaseSuccessfulCreate;
  let signalFailedCreate;
  let signalSuccessfulCreate;
  const failedCreateReceived = new Promise(resolve => { signalFailedCreate = resolve; });
  const successfulCreateReceived = new Promise(resolve => { signalSuccessfulCreate = resolve; });
  const failedCreateGate = new Promise(resolve => { releaseFailedCreate = resolve; });
  const successfulCreateGate = new Promise(resolve => { releaseSuccessfulCreate = resolve; });
  const publicRoot = resolve(import.meta.dirname, "../../public");
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    const json = (payload, status = 200) => {
      response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      response.end(JSON.stringify(payload));
    };
    if (url.pathname === "/") { response.setHeader("Content-Type", "text/html; charset=utf-8"); return response.end("<!doctype html><html><body></body></html>"); }
    if (url.pathname === "/editor-v2/core/form-conditions.js") {
      response.setHeader("Content-Type", "text/javascript");
      return response.end(await readFile(resolve(import.meta.dirname, "../../public/editor-v2/core/form-conditions.js")));
    }
    if (url.pathname === "/editor-v2/ui/forms-inspector.js") {
      response.setHeader("Content-Type", "text/javascript; charset=utf-8");
      return response.end(await readFile(resolve(publicRoot, "editor-v2/ui/forms-inspector.js")));
    }
    if (url.pathname === "/api/admin/forms" && request.method === "GET" && !url.searchParams.has("formId")) {
      return json({ ok: true, data: forms.filter(form => form.id !== createdFormId || created).map(({ id, name, status, currentVersion, publishedVersion }) => ({ id, name, status, currentVersion, publishedVersion })) });
    }
    if (url.pathname === "/api/admin/forms" && request.method === "GET" && url.searchParams.has("formId")) {
      const selected = forms.find(form => form.id === url.searchParams.get("formId") && (form.id !== createdFormId || created));
      return selected ? json({ ok: true, data: selected }) : json({ ok: false, error: { message: "Not found" } }, 404);
    }
    if (url.pathname === "/api/admin/forms" && request.method === "POST") {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      createActions.push(body.action);
      assert.equal(body.action, "create");
      if (createActions.length === 1) {
        signalFailedCreate();
        await failedCreateGate;
        return json({ ok: false, error: { message: "Ideiglenes létrehozási hiba." } }, 503);
      }
      signalSuccessfulCreate();
      await successfulCreateGate;
      created = true;
      return json({ ok: true, data: { id: createdFormId } });
    }
    response.writeHead(404).end();
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium", args: ["--no-sandbox"] });
  t.after(async () => {
    releaseFailedCreate(); releaseSuccessfulCreate();
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  });
  const page = await browser.newPage();
  const base = `http://127.0.0.1:${server.address().port}`;
  await page.goto(`${base}/`);
  await page.evaluate(async ({ base, formId }) => {
    const { renderFormsInspector } = await import(`${base}/editor-v2/ui/forms-inspector.js`);
    const node = { props: { formId, formBindingVersion: 1 } };
    window.formNode = node;
    window.formSelectionEvents = [];
    document.body.append(renderFormsInspector(node, { onSelect(id) {
      window.formSelectionEvents.push(id);
      if (id) { node.props.formId = id; node.props.formBindingVersion = 1; }
      else delete node.props.formId;
    } }));
  }, { base, formId });

  await page.getByLabel("Űrlap neve").waitFor();
  const selector = page.getByLabel("Hozzárendelt űrlap");
  const create = page.getByRole("button", { name: "Új űrlap létrehozása" });
  await create.click();
  await failedCreateReceived;
  assert.equal(await selector.isDisabled(), true,
    "the active form cannot be changed while form creation is pending");
  assert.equal(await create.isDisabled(), true, "a duplicate create action is blocked while the first request is pending");
  assert.equal(await page.locator(".form-inspector-editor").evaluate(element => element.inert), true,
    "the active Editor is locked to the create request lifecycle");
  assert.equal(await page.locator(".form-inspector-editor").getAttribute("aria-busy"), "true");
  assert.match(await page.getByRole("status").filter({ hasText: "létrehozása folyamatban" }).textContent(), /létrehozása folyamatban/,
    "the accessible status describes creation rather than draft save");

  releaseFailedCreate();
  await page.getByRole("status").filter({ hasText: "Ideiglenes létrehozási hiba." }).waitFor();
  assert.equal(await selector.inputValue(), formId, "a failed create keeps the active form selected");
  assert.equal(await page.getByLabel("Űrlap neve").inputValue(), "Kapcsolat");
  assert.equal(await selector.isDisabled(), false, "a failed request restores form selection");
  assert.equal(await create.isDisabled(), false, "a failed request permits retry");
  assert.equal(await page.locator(".form-inspector-editor").evaluate(element => element.inert), false);
  assert.equal(await page.locator(".form-inspector-editor").getAttribute("aria-busy"), null);
  assert.deepEqual(await page.evaluate(() => window.formSelectionEvents), [formId], "failure does not change the page's form binding");

  await create.click();
  await successfulCreateReceived;
  assert.equal(await selector.isDisabled(), true, "the retry also protects the current form while pending");
  assert.equal(await page.locator(".form-inspector-editor").evaluate(element => element.inert), true);
  releaseSuccessfulCreate();
  await page.getByRole("status").filter({ hasText: "Az űrlap piszkozatként létrejött" }).waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll("input")].some(input => input.value === "Új kapcsolat"),
    null, { timeout: 1_000 });
  assert.equal(await selector.inputValue(), createdFormId, "the successful create selects the created form after refreshing the list");
  assert.equal(await page.getByLabel("Űrlap neve").inputValue(), "Új kapcsolat");
  assert.deepEqual(await page.evaluate(() => window.formSelectionEvents), [formId, createdFormId],
    "the pending request cannot publish an intermediate stale selection to the page draft");
  assert.deepEqual(await page.evaluate(() => window.formNode.props), { formId: createdFormId, formBindingVersion: 1 });
  assert.deepEqual(createActions, ["create", "create"]);
});

test("Forms Inspector ignores an older selection response after a faster later selection", async t => {
  const ids = [formId, "22222222-2222-4222-8222-222222222222", "33333333-3333-4333-8333-333333333333", "44444444-4444-4444-8444-444444444444"];
  const definitions = ids.slice(0, 3).map((id, index) => ({
    id,
    name: `Kapcsolat ${index + 1}`,
    status: "draft",
    currentVersion: 1,
    publishedVersion: null,
    definition: {
      ...structuredClone(definition),
      name: `Kapcsolat ${index + 1}`,
      consent: { ...definition.consent, privacyUrl: "https://creator.test/privacy" }
    }
  }));
  let releaseSecond;
  let releaseThird;
  let signalSecond;
  let signalThird;
  const secondReceived = new Promise(resolve => { signalSecond = resolve; });
  const thirdReceived = new Promise(resolve => { signalThird = resolve; });
  const secondGate = new Promise(resolve => { releaseSecond = resolve; });
  const thirdGate = new Promise(resolve => { releaseThird = resolve; });
  const publicRoot = resolve(import.meta.dirname, "../../public");
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    response.setHeader("Access-Control-Allow-Origin", "*");
    const json = payload => { response.setHeader("Content-Type", "application/json; charset=utf-8"); response.end(JSON.stringify(payload)); };
    if (url.pathname === "/") { response.setHeader("Content-Type", "text/html; charset=utf-8"); return response.end("<!doctype html><html><body></body></html>"); }
    if (url.pathname === "/editor-v2/core/form-conditions.js") {
      response.setHeader("Content-Type", "text/javascript");
      return response.end(await readFile(resolve(import.meta.dirname, "../../public/editor-v2/core/form-conditions.js")));
    }
    if (url.pathname === "/editor-v2/ui/forms-inspector.js") {
      response.setHeader("Content-Type", "text/javascript; charset=utf-8");
      return response.end(await readFile(resolve(publicRoot, "editor-v2/ui/forms-inspector.js")));
    }
    if (url.pathname === "/api/admin/forms" && request.method === "GET" && !url.searchParams.has("formId")) {
      return json({ ok: true, data: [
        ...definitions.map(({ id, name, status, currentVersion, publishedVersion }) => ({ id, name, status, currentVersion, publishedVersion })),
        { id: ids[3], name: "Kapcsolat 4", status: "draft", currentVersion: 1, publishedVersion: null }
      ] });
    }
    if (url.pathname === "/api/admin/forms" && request.method === "GET") {
      const id = url.searchParams.get("formId");
      if (id === ids[3]) return json({ ok: false, error: { message: "Not found" } });
      const selected = definitions.find(item => item.id === id);
      if (id === ids[1]) { signalSecond(); await secondGate; }
      if (id === ids[2]) { signalThird(); await thirdGate; }
      return selected ? json({ ok: true, data: selected }) : json({ ok: false, error: { message: "Not found" } });
    }
    response.writeHead(404).end();
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium", args: ["--no-sandbox"] });
  t.after(async () => {
    releaseSecond(); releaseThird();
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(async ({ base, ids }) => {
    const { renderFormsInspector } = await import(`${base}/editor-v2/ui/forms-inspector.js`);
    const node = { props: { formId: ids[0], formBindingVersion: 1 } };
    window.formNode = node;
    window.formSelectionEvents = [];
    document.body.append(renderFormsInspector(node, { onSelect(id) {
      window.formSelectionEvents.push(id);
      if (id) { node.props.formId = id; node.props.formBindingVersion = 1; }
      else delete node.props.formId;
    } }));
  }, { base: `http://127.0.0.1:${server.address().port}`, ids });
  await page.getByLabel("Űrlap neve").waitFor();
  const selector = page.getByLabel("Hozzárendelt űrlap");
  await selector.selectOption(ids[1]);
  await secondReceived;
  await selector.selectOption(ids[2]);
  await thirdReceived;

  releaseThird();
  await page.getByLabel("Űrlap neve").waitFor();
  await page.waitForFunction(id => window.formNode.props.formId === id, ids[2]);
  assert.equal(await selector.inputValue(), ids[2]);
  assert.equal(await page.getByLabel("Űrlap neve").inputValue(), "Kapcsolat 3");

  const staleResponse = page.waitForResponse(response => response.url().includes(`formId=${ids[1]}`));
  releaseSecond();
  await staleResponse;
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0)));
  assert.equal(await selector.inputValue(), ids[2], "the selector keeps the latest user choice");
  assert.equal(await page.getByLabel("Űrlap neve").inputValue(), "Kapcsolat 3", "a stale response cannot replace the active form editor");
  assert.equal(await page.evaluate(() => window.formNode.props.formId), ids[2], "the page draft binding follows only the latest selection");
  assert.deepEqual(await page.evaluate(() => window.formSelectionEvents), [ids[0], ids[2]], "the older response never publishes a stale binding callback");

  await selector.selectOption(ids[3]);
  await page.getByRole("status").filter({ hasText: "Not found" }).waitFor();
  assert.equal(await selector.inputValue(), ids[2], "a failed current selection restores the selector to the still-active form");
  assert.equal(await page.getByLabel("Űrlap neve").inputValue(), "Kapcsolat 3");
  assert.equal(await page.evaluate(() => window.formNode.props.formId), ids[2]);
});

test("Form revision history compares literal authored values and restores only the local scoped draft", async t => {
  const scope={ownerId:"editor-one",siteId:"site-one"};
  const historyContext=()=>({...scope});
  const original={...structuredClone(definition),name:"Korábbi <img onerror=alert(1)>",consent:{text:"Régi tájékoztató",version:"v1",privacyUrl:"https://creator.test/privacy-v1"}};
  let stored={...structuredClone(definition),name:"Jelenlegi űrlap",consent:{text:"Új tájékoztató",version:"v2",privacyUrl:"https://creator.test/privacy-v2"}};
  let currentVersion=2,publishedVersion=1;
  const revisions=new Map([[1,structuredClone(original)],[2,structuredClone(stored)]]);
  const actions=[];
  let pendingRead=null,signalRead=null,hold=false;
  const readStarted=new Promise(resolveRead=>{signalRead=resolveRead});
  const publicRoot=resolve(import.meta.dirname,"../../public");
  const metadata=()=>({id:formId,status:"published",currentVersion,publishedVersion,historyContext:historyContext()});
  const server=createServer(async(request,response)=>{
    const url=new URL(request.url,"http://localhost");
    const json=data=>{response.setHeader("Content-Type","application/json");response.end(JSON.stringify({ok:true,data}));};
    if(url.pathname==="/"){response.setHeader("Content-Type","text/html");return response.end('<!doctype html><html><head><link rel="stylesheet" href="/editor-v2/editor-refresh.css"></head><body></body></html>');}
    if(url.pathname==="/editor-v2/core/form-conditions.js"){response.setHeader("Content-Type","text/javascript");return response.end(await readFile(resolve(import.meta.dirname,"../../public/editor-v2/core/form-conditions.js")));}
    if(url.pathname==="/editor-v2/ui/forms-inspector.js"){response.setHeader("Content-Type","text/javascript");return response.end(await readFile(resolve(publicRoot,"editor-v2/ui/forms-inspector.js")));}
    if(url.pathname==="/editor-v2/editor-refresh.css"){response.setHeader("Content-Type","text/css");return response.end(await readFile(resolve(publicRoot,"editor-v2/editor-refresh.css")));}
    if(url.pathname==="/api/admin/forms"&&request.method==="GET"){
      if(!url.searchParams.has("formId"))return json([{...metadata(),name:stored.name}]);
      if(url.searchParams.has("history")||url.searchParams.has("revision")){
        assert.equal(url.searchParams.get("expectedOwnerId"),scope.ownerId);
        assert.equal(url.searchParams.get("expectedSiteId"),scope.siteId);
        if(url.searchParams.has("history"))return json({...metadata(),items:[...revisions.keys()].reverse().map(version=>({version,createdAt:"2026-12-01 10:00:00",ownRevision:version===2})),nextBeforeVersion:null});
        if(hold){hold=false;await new Promise(resolveRead=>{pendingRead=resolveRead;signalRead()});}
        const version=Number(url.searchParams.get("revision"));
        return json({...metadata(),version,createdAt:"2026-12-01 10:00:00",ownRevision:false,definition:revisions.get(version)});
      }
      return json({...metadata(),name:stored.name,definition:stored,fileUploadsEnabled:false});
    }
    if(url.pathname==="/api/admin/forms"&&request.method==="POST"){
      const chunks=[];for await(const chunk of request)chunks.push(chunk);
      const body=JSON.parse(Buffer.concat(chunks).toString());actions.push(body);
      assert.equal(body.expectedVersion,currentVersion);
      assert.equal(body.expectedOwnerId,scope.ownerId);assert.equal(body.expectedSiteId,scope.siteId);
      if(body.action==="save"){
        stored=structuredClone(body.definition);revisions.set(++currentVersion,stored);return json(metadata());
      }
      if(body.action==="publish"){publishedVersion=currentVersion;return json(metadata());}
    }
    response.writeHead(404).end();
  });
  await new Promise(resolveServer=>server.listen(0,"127.0.0.1",resolveServer));
  t.after(()=>{if(pendingRead)pendingRead();server.closeAllConnections();server.close()});
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(async({formId})=>{
    const {renderFormsInspector,disposeFormsInspector}=await import("/editor-v2/ui/forms-inspector.js");
    const node={id:"node-one",props:{formId,formBindingVersion:1}},draftSessions=new Map();let panel;
    window.mountFormInspector=()=>{if(panel){disposeFormsInspector(panel);panel.remove()}panel=renderFormsInspector(node,{draftSessions});document.body.append(panel)};
    window.mountFormInspector();
  },{formId});
  const name=page.getByRole("textbox",{name:"Űrlap neve",exact:true});
  const history=page.locator(".form-inspector-history");
  const open=history.getByRole("button",{name:"Verzióelőzmények betöltése"});
  const compare=history.getByRole("button",{name:"v1 összehasonlítása"});
  const restore=history.getByRole("button",{name:"v1 visszatöltése a helyi piszkozatba"});
  const saveButton=page.getByRole("button",{name:"Űrlap piszkozat mentése"});
  const publishButton=page.getByRole("button",{name:"Űrlap publikálása"});
  await open.waitFor({state:"visible"});
  assert.equal(await history.getByRole("region",{name:"Űrlapverzió összehasonlítása"}).isVisible(),false);
  await open.click();await compare.click();await restore.waitFor({state:"visible"});
  assert.match(await history.locator("dd").first().textContent(),/Korábbi <img onerror=alert\(1\)>/);
  assert.equal(await history.locator("img").count(),0,"history values are text, not markup");
  assert.equal(await saveButton.isDisabled(),true);
  await name.fill("Közben szerkesztett");
  await restore.click();assert.match(await history.getByRole("status").textContent(),/változott/);assert.equal(await name.inputValue(),"Közben szerkesztett");
  await compare.click();await restore.waitFor({state:"visible"});
  page.once("dialog",dialog=>dialog.dismiss());await restore.click();assert.equal(await name.inputValue(),"Közben szerkesztett");
  hold=true;page.once("dialog",dialog=>dialog.accept());await restore.click();await readStarted;
  await name.fill("Változtatás friss ellenőrzés alatt");pendingRead();pendingRead=null;
  await history.getByRole("status").filter({hasText:"időközben"}).waitFor();
  assert.equal(await name.inputValue(),"Változtatás friss ellenőrzés alatt");
  await compare.click();await restore.waitFor({state:"visible"});page.once("dialog",dialog=>dialog.accept());await restore.click();
  await page.waitForFunction(()=>document.querySelector('[aria-label="Űrlap neve"]')?.value.includes("Korábbi"));
  assert.equal(await name.inputValue(),original.name);assert.equal(await publishButton.isDisabled(),true);
  assert.equal(await saveButton.isEnabled(),true);assert.deepEqual(actions,[],"history and local reload never save or publish");
  await page.evaluate(()=>window.mountFormInspector());await page.waitForFunction(()=>document.querySelector('[aria-label="Űrlap neve"]')?.value.includes("Korábbi"));
  assert.equal(await name.inputValue(),original.name,"same scope remount preserves restored unsaved draft");
  await saveButton.click();await page.getByRole("status").filter({hasText:"v3"}).waitFor();
  assert.equal(currentVersion,3);assert.equal(publishedVersion,1);assert.equal(actions.length,1);assert.equal(actions[0].action,"save");
  assert.deepEqual(revisions.get(1),original,"old history unchanged");assert.deepEqual(stored,original);
  await publishButton.click();await page.getByRole("status").filter({hasText:"v3 publikálva"}).waitFor();
  assert.equal(publishedVersion,3);assert.deepEqual(actions.map(action=>action.action),["save","publish"]);
});

test("Scoped Form group editing preserves stable references, clears only confirmed dependencies and separates Save/Publish", async t => {
  const original={...structuredClone(definition),schemaVersion:12,submitLabel:"Küldés",fields:[
    {id:"topic",type:"select",label:"Téma",required:false,options:["A","B"],defaultValue:"B"},
    {id:"details",type:"textarea",label:"Részletek",required:true,maxLength:240,condition:{fieldId:"topic",equals:"B"}},
    {id:"outside",type:"text",label:"Másik függő",required:false,condition:{fieldId:"topic",equals:"A"}},
    {id:"alone",type:"checkbox",label:"<img src=x onerror=alert(1)>",required:false}
  ],consent:{...definition.consent,privacyUrl:"https://creator.test/privacy"}};
  let scope={ownerId:"editor-one",siteId:"site-one"},stored=structuredClone(original);
  let currentVersion=1,publishedVersion=1;
  const actions=[];
  const publicRoot=resolve(import.meta.dirname,"../../public");
  const metadata=()=>({id:formId,name:stored.name,status:"published",currentVersion,publishedVersion,historyContext:{...scope}});
  const server=createServer(async(request,response)=>{
    const url=new URL(request.url,"http://localhost");
    const json=data=>{response.setHeader("Content-Type","application/json");response.end(JSON.stringify({ok:true,data}));};
    if(url.pathname==="/"){response.setHeader("Content-Type","text/html");return response.end('<!doctype html><html><head><link rel="stylesheet" href="/editor-v2/editor-refresh.css"></head><body></body></html>');}
    if(url.pathname==="/editor-v2/core/form-conditions.js"){response.setHeader("Content-Type","text/javascript");return response.end(await readFile(resolve(import.meta.dirname,"../../public/editor-v2/core/form-conditions.js")));}
    if(url.pathname==="/editor-v2/ui/forms-inspector.js"){response.setHeader("Content-Type","text/javascript");return response.end(await readFile(resolve(publicRoot,"editor-v2/ui/forms-inspector.js")));}
    if(url.pathname==="/editor-v2/editor-refresh.css"){response.setHeader("Content-Type","text/css");return response.end(await readFile(resolve(publicRoot,"editor-v2/editor-refresh.css")));}
    if(url.pathname==="/api/admin/forms"&&request.method==="GET"){
      if(!url.searchParams.has("formId"))return json([metadata()]);
      return json({...metadata(),definition:stored,fileUploadsEnabled:false});
    }
    if(url.pathname==="/api/admin/forms"&&request.method==="POST"){
      const chunks=[];for await(const chunk of request)chunks.push(chunk);
      const body=JSON.parse(Buffer.concat(chunks).toString());actions.push(body);
      assert.equal(body.expectedVersion,currentVersion);assert.equal(body.expectedOwnerId,scope.ownerId);assert.equal(body.expectedSiteId,scope.siteId);
      if(body.action==="save"){stored=structuredClone(body.definition);currentVersion++;return json(metadata());}
      if(body.action==="publish"){publishedVersion=currentVersion;return json(metadata());}
    }
    response.writeHead(404).end();
  });
  await new Promise(resolveServer=>server.listen(0,"127.0.0.1",resolveServer));
  t.after(()=>{server.closeAllConnections();server.close()});
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(async({formId})=>{
    const {renderFormsInspector,disposeFormsInspector}=await import("/editor-v2/ui/forms-inspector.js");
    const node={id:"node-one",props:{formId,formBindingVersion:1}},draftSessions=new Map();let panel;
    window.mountFormGroup=(locked=false)=>{if(panel){disposeFormsInspector(panel);panel.remove()}panel=renderFormsInspector(node,{draftSessions,locked});document.body.append(panel)};
    window.mountFormGroup();
  },{formId});
  const group=page.getByRole("group",{name:"Kijelölt űrlapmezők műveletei"});
  const cards=page.locator(".form-inspector-field-card");
  const card=id=>page.locator(`[data-form-field-id="${id}"]`);
  const selection=id=>card(id).locator('[data-form-field-selection]');
  const order=()=>cards.evaluateAll(elements=>elements.map(element=>element.dataset.formFieldId));
  const copy=group.getByRole("button",{name:"Kijelölt mezők másolása"});
  const down=group.getByRole("button",{name:"Kijelölt mezők lejjebb"});
  const remove=group.getByRole("button",{name:"Kijelölt mezők törlése"});
  const saveButton=page.getByRole("button",{name:"Űrlap piszkozat mentése"});
  const publishButton=page.getByRole("button",{name:"Űrlap publikálása"});
  await group.waitFor({state:"visible"});await page.waitForFunction(()=>!document.querySelector('[data-form-field-selection]')?.disabled);
  assert.equal(await copy.isDisabled(),true);assert.equal(await remove.isDisabled(),true);
  assert.equal(await card("alone").locator("img").count(),0,"labels are literal text");
  const controlSizes=await group.locator("button").evaluateAll(buttons=>buttons.map(button=>button.getBoundingClientRect().height));
  assert.ok(controlSizes.every(height=>height>=44),"mobile group controls keep 44px touch targets");
  await selection("topic").check();await selection("details").check();
  assert.match(await group.getByRole("status").textContent(),/2 \/ 4/);
  await copy.click();
  assert.deepEqual(await order(),["topic","details","topic-copy","details-copy","outside","alone"]);
  assert.equal(await card("details-copy").getByLabel("Feltétel forrása").inputValue(),"topic-copy");
  assert.equal(await card("outside").getByLabel("Feltétel forrása").inputValue(),"topic");
  assert.equal(await card("topic-copy").getByLabel("Mezőcímke").evaluate(element=>document.activeElement===element),true);
  assert.equal(await selection("topic-copy").isChecked(),true); assert.equal(await selection("details-copy").isChecked(),true);
  assert.deepEqual(actions,[]);assert.equal(await publishButton.isDisabled(),true);assert.equal(await saveButton.isEnabled(),true);
  await down.click();assert.deepEqual(await order(),["topic","details","outside","topic-copy","details-copy","alone"]);
  await group.getByRole("button",{name:"Összes mező kijelölése"}).click();assert.equal(await remove.isDisabled(),true,"cannot delete every field");
  await group.getByRole("button",{name:"Kijelölés megszüntetése"}).click();await selection("topic-copy").check();
  let confirmation="";page.once("dialog",dialog=>{confirmation=dialog.message();dialog.dismiss()});await remove.click();
  assert.match(confirmation,/1 megmaradó mező feltétele/);assert.equal((await order()).length,6);
  page.once("dialog",dialog=>dialog.accept());await remove.click();
  assert.deepEqual(await order(),["topic","details","outside","details-copy","alone"]);
  assert.equal(await card("details-copy").getByLabel("Feltétel forrása").inputValue(),"");
  assert.equal(await card("outside").getByLabel("Feltétel forrása").inputValue(),"topic");assert.deepEqual(actions,[]);
  assert.equal(await page.locator(".form-inspector-preview form").count(),0);
  await saveButton.click();await page.getByRole("status").filter({hasText:"Űrlap piszkozat mentve: v2"}).waitFor();
  assert.equal(currentVersion,2);assert.equal(publishedVersion,1);assert.deepEqual(actions.map(action=>action.action),["save"]);
  assert.equal(stored.fields.find(field=>field.id==="details-copy").condition,undefined);
  await publishButton.click();await page.getByRole("status").filter({hasText:"Űrlap v2 publikálva"}).waitFor();
  assert.equal(publishedVersion,2);assert.deepEqual(actions.map(action=>action.action),["save","publish"]);
  // Direct copy makes a dirty draft, but a second account with colliding form
  // and field IDs must never inherit either selection or private unsaved data.
  await card("topic").getByRole("button",{name:"Mező másolása: Téma (topic)"}).click();
  assert.equal((await order()).length,6);assert.equal(await publishButton.isDisabled(),true);
  scope={ownerId:"editor-two",siteId:"site-two"};stored={...structuredClone(original),name:"Másik webhely űrlapja"};currentVersion=1;publishedVersion=1;
  await page.evaluate(()=>window.mountFormGroup());await page.waitForFunction(()=>document.querySelector('[aria-label="Űrlap neve"]')?.value==="Másik webhely űrlapja");
  assert.deepEqual(await order(),["topic","details","outside","alone"]);
  assert.match(await group.getByRole("status").textContent(),/0 \/ 4/);assert.equal(await saveButton.isDisabled(),true);
  await page.evaluate(()=>window.mountFormGroup(true));await page.waitForFunction(()=>Boolean(document.querySelector('[data-form-field-selection]')));
  assert.equal(await selection("topic").isDisabled(),true);assert.equal(await copy.isDisabled(),true);
  assert.deepEqual(actions.map(action=>action.action),["save","publish"]);
});

test("Scoped Forms authoring converts one rule into bounded AND/OR groups, rewires a source ID, saves and publishes separately",async t=>{
  const original={...structuredClone(definition),schemaVersion:12,consent:{...definition.consent,privacyUrl:"https://creator.test/privacy"},fields:[
    {id:"topic",type:"select",label:"Téma",required:false,options:["A","B"],defaultValue:"B"},
    {id:"flag",type:"checkbox",label:"Jelölés",required:false,defaultValue:false},
    {id:"details",type:"text",label:"Részletek",required:true,condition:{fieldId:"topic",equals:"A"}}
  ]};
  const scope={ownerId:"v13-editor",siteId:"v13-site"};let stored=structuredClone(original),version=1,publishedVersion=1;
  const actions=[];const publicRoot=resolve(import.meta.dirname,"../../public");let browser;
  const metadata=()=>({id:formId,name:stored.name,status:"published",currentVersion:version,publishedVersion,historyContext:{...scope}});
  const server=createServer(async(request,response)=>{
    const url=new URL(request.url,"http://localhost"),json=data=>{response.setHeader("Content-Type","application/json");response.end(JSON.stringify({ok:true,data}));};
    if(url.pathname==="/"){response.setHeader("Content-Type","text/html");return response.end('<!doctype html><html><head><link rel="stylesheet" href="/editor-v2/editor-refresh.css"></head><body></body></html>');}
    if(["/editor-v2/ui/forms-inspector.js","/editor-v2/core/form-conditions.js","/editor-v2/editor-refresh.css"].includes(url.pathname)){
      response.setHeader("Content-Type",url.pathname.endsWith(".css")?"text/css":"text/javascript");return response.end(await readFile(resolve(publicRoot,'.'+url.pathname)));
    }
    if(url.pathname==="/api/admin/forms"&&request.method==="GET")return json(url.searchParams.has("formId")?{...metadata(),definition:stored,fileUploadsEnabled:false}:[metadata()]);
    if(url.pathname==="/api/admin/forms"&&request.method==="POST"){
      const chunks=[];for await(const chunk of request)chunks.push(chunk);const body=JSON.parse(Buffer.concat(chunks).toString());actions.push(body);
      assert.equal(body.expectedOwnerId,scope.ownerId);assert.equal(body.expectedSiteId,scope.siteId);assert.equal(body.expectedVersion,version);
      if(body.action==="save"){stored=structuredClone(body.definition);version++;return json(metadata());}
      if(body.action==="publish"){publishedVersion=version;return json(metadata());}
    }
    response.writeHead(404).end();
  });
  await new Promise(resolveServer=>server.listen(0,"127.0.0.1",resolveServer));
  t.after(async()=>{try{await browser?.close()}finally{server.closeAllConnections();server.close()}});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(async({formId})=>{
    const {renderFormsInspector,disposeFormsInspector}=await import("/editor-v2/ui/forms-inspector.js");let panel;const node={id:"node-one",props:{formId,formBindingVersion:1}},draftSessions=new Map();
    window.mountConditions=(locked=false)=>{if(panel){disposeFormsInspector(panel);panel.remove()}panel=renderFormsInspector(node,{locked,draftSessions});document.body.append(panel)};window.mountConditions();
  },{formId});
  const field=id=>page.locator(`[data-form-field-id="${id}"]`),details=field("details"),controls=details.getByRole("group",{name:"Több feltétel szerkesztése"});
  const add=controls.getByRole("button",{name:"Részletek: További feltétel hozzáadása"});await add.waitFor();await page.waitForFunction(()=>!document.querySelector('.forms-inspector [aria-busy="true"]'));
  assert.equal(await add.isEnabled(),true);assert.ok((await add.boundingBox()).height>=44);
  await add.click();const mode=controls.getByLabel("Feltételcsoport módja");assert.equal(await mode.inputValue(),"all");
  assert.equal(await controls.getByLabel("Feltétel 1 forrása").inputValue(),"topic");assert.equal(await controls.getByLabel("Feltétel 2 forrása").inputValue(),"flag");
  await mode.selectOption("any");await controls.getByLabel("Feltétel 2 értéke").selectOption("false");
  await field("flag").getByLabel("Belső mezőazonosító").fill("verified");await field("flag").getByLabel("Belső mezőazonosító").press("Tab");
  assert.equal(await controls.getByLabel("Feltétel 2 forrása").inputValue(),"verified");
  const preview=page.locator(".form-inspector-preview");assert.match(await preview.textContent(),/bármelyik.*Kezdetben látható/);
  const saveButton=page.getByRole("button",{name:"Űrlap piszkozat mentése"}),publishButton=page.getByRole("button",{name:"Űrlap publikálása"});
  assert.equal(await publishButton.isDisabled(),true);assert.deepEqual(actions,[]);
  await saveButton.click();await page.getByRole("status").filter({hasText:"Űrlap piszkozat mentve: v2"}).waitFor();
  assert.equal(version,2);assert.equal(publishedVersion,1);assert.equal(stored.schemaVersion,13);
  assert.deepEqual(stored.fields.at(-1).conditionGroup,{mode:"any",rules:[{fieldId:"topic",equals:"A"},{fieldId:"verified",equals:false}]});assert.equal(Object.hasOwn(stored.fields.at(-1),"condition"),false);
  await publishButton.click();await page.getByRole("status").filter({hasText:"Űrlap v2 publikálva"}).waitFor();assert.deepEqual(actions.map(action=>action.action),["save","publish"]);
  await controls.getByRole("button",{name:"Feltétel 2 törlése"}).click();assert.equal(await details.getByLabel("Feltétel forrása",{exact:true}).inputValue(),"topic");assert.equal(await publishButton.isDisabled(),true);
  await page.evaluate(()=>window.mountConditions(true));await add.waitFor();assert.equal(await add.isDisabled(),true);
  assert.equal(actions.length,2,"local group edit, removal and locked remount never issue a mutation");

  // Extend the same verified legacy -> v13 workflow with a v14 predicate.
  // Remount the scoped draft; no new Save/Publish is implied.
  await page.evaluate(()=>window.mountConditions());
  const singleOperator=details.getByLabel("Feltétel operátora",{exact:true});
  await singleOperator.waitFor();assert.equal(await singleOperator.inputValue(),"equals");
  await singleOperator.selectOption("not_equals");
  assert.match(await preview.textContent(),/Téma ≠ A.*Kezdetben látható/);
  assert.equal(await publishButton.isDisabled(),true);assert.equal(actions.length,2);
  await add.click();
  const firstOperator=controls.getByLabel("Feltétel 1 operátora");
  assert.equal(await firstOperator.inputValue(),"not_equals");
  assert.equal(await controls.getByLabel("Feltétel 2 operátora").isDisabled(),true,"Boolean checkbox uses the existing checked/unchecked choice");
  await firstOperator.selectOption("equals");assert.equal(await firstOperator.inputValue(),"equals");
  await firstOperator.selectOption("not_equals");
  assert.equal(await firstOperator.inputValue(),"not_equals");
  await controls.getByLabel("Feltétel 1 értéke").selectOption("B");
  assert.equal(await firstOperator.inputValue(),"not_equals","changing a value keeps its authored predicate");
  await saveButton.click();await page.getByRole("status").filter({hasText:"Űrlap piszkozat mentve: v3"}).waitFor();
  assert.equal(version,3);assert.equal(publishedVersion,2);assert.equal(stored.schemaVersion,14);
  assert.deepEqual(stored.fields.at(-1).conditionGroup.rules,[{fieldId:"topic",equals:"B",operator:"not_equals"},{fieldId:"verified",equals:true}]);
  await publishButton.click();await page.getByRole("status").filter({hasText:"Űrlap v3 publikálva"}).waitFor();
  assert.deepEqual(actions.map(action=>action.action),["save","publish","save","publish"]);
  await controls.getByRole("button",{name:"Feltétel 2 törlése"}).click();
  assert.equal(await singleOperator.inputValue(),"not_equals","collapsing a group preserves the operator");
  assert.equal(await publishButton.isDisabled(),true);
  await page.evaluate(()=>window.mountConditions(true));await singleOperator.waitFor();assert.equal(await singleOperator.isDisabled(),true);
  assert.equal(actions.length,4);
});
