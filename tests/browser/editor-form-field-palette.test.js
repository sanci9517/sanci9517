import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";

const formId = "11111111-1111-4111-8111-111111111111";
const initial = {
  schemaVersion: 1, name: "Kapcsolat",
  fields: [{id: "field-2", type: "text", label: "Név", required: false, maxLength: 100}],
  consent: {text: "Elfogadom.", version: "privacy-v1", privacyUrl: "https://creator.test/privacy"},
  successMessage: "Köszönjük.", retentionDays: 30
};

test("all contextual form controls operate on one draft, retain focus and preserve canonical sessions across remount", async t => {
  const actions = [];
  let storedDefinition = structuredClone(initial), version = 1, publishedVersion = null, uploadsEnabled = false;
  let holdSave = false, releaseSave, signalSave;
  const saveStarted = new Promise(resolve => {signalSave = resolve;});
  const saveGate = new Promise(resolve => {releaseSave = resolve;});
  const source = await readFile(resolve(import.meta.dirname, "../../public/editor-v2/ui/forms-inspector.js"));
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    const json = (data, status = 200) => {response.writeHead(status, {"content-type":"application/json"}); response.end(JSON.stringify({ok: status === 200, data}));};
    if (url.pathname === "/") {response.writeHead(200, {"content-type":"text/html"}); return response.end("<!doctype html><body></body>");}
    if (url.pathname === "/core/form-conditions.js") {response.writeHead(200,{"content-type":"application/javascript"});return response.end(await readFile(resolve(import.meta.dirname,"../../public/editor-v2/core/form-conditions.js")));}
    if (url.pathname === "/forms-inspector.js") {response.writeHead(200, {"content-type":"application/javascript"}); return response.end(source);}
    if (url.pathname === "/api/admin/forms" && request.method === "GET") {
      const metadata = {id: formId, name: storedDefinition.name, currentVersion: version, publishedVersion, status: publishedVersion ? "published" : "draft"};
      return url.searchParams.has("formId") ? json({...metadata, definition: storedDefinition, fileUploadsEnabled: uploadsEnabled}) : json([metadata]);
    }
    if (url.pathname === "/api/admin/forms" && request.method === "POST") {
      const chunks = []; for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      actions.push(body);
      assert.equal(body.formId, formId);
      assert.equal(body.expectedVersion, version);
      if (body.action === "save") {
        if (holdSave) { signalSave(); await saveGate; }
        storedDefinition = body.definition; version++;
        return json({id:formId,currentVersion:version,status: publishedVersion ? "published" : "draft"});
      }
      if (body.action === "publish") { assert.equal(body.definition, undefined); publishedVersion = version; return json({id:formId,publishedVersion:version,status:"published"}); }
    }
    return json(null,404);
  });
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  const browser = await chromium.launch({headless:true, executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium", args:["--no-sandbox"]});
  t.after(async () => {releaseSave(); await browser.close(); await new Promise(resolve => server.close(resolve));});
  const page = await browser.newPage();
  const errors = []; page.on("pageerror",error => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(async formId => {
    const {renderFormsInspector, disposeFormsInspector, getFormPaletteActionState, invokeFormPaletteAction} = await import("/forms-inspector.js");
    const sessions = new Map(), previews = new Map(), events = [];
    let root = null, node = null, paletteChanges = 0;
    const mount = (bound = true) => {
      if (root) { disposeFormsInspector(root); root.remove(); }
      node = {id: "form-node", props: bound ? {formId,formBindingVersion:1} : {}};
      root = renderFormsInspector(node,{draftSessions: sessions,
        onSelect(id) { node.props = id ? {formId:id,formBindingVersion:1} : {}; },
        onPaletteStateChange() { paletteChanges++; },
        onDraftStateChange(event) {events.push(event);},
        onPreviewDefinition(definition,meta) {previews.set(meta.formId,{definition,meta});}
      });
      document.body.append(root);
    };
    window.fixture = {mount, state: type => getFormPaletteActionState(root,type), invoke: type => invokeFormPaletteAction(root,type),
      snapshot: () => ({binding: node.props, fields: previews.get(formId)?.definition?.fields, preview: previews.get(formId), dirty: sessions.has(formId), events, paletteChanges})};
    mount(false);
  },formId);
  const paletteState = type => page.evaluate(type => window.fixture.state(type),type);
  const invoke = type => page.evaluate(type => window.fixture.invoke(type),type);
  const snapshot = () => page.evaluate(() => window.fixture.snapshot());
  const fieldCards = page.locator("fieldset[data-form-field-id]");
  const save = page.getByRole("button", {name: "Űrlap piszkozat mentése"});
  const publish = page.getByRole("button", {name: "Űrlap publikálása"});
  await page.getByLabel("Hozzárendelt űrlap").locator(`option[value='${formId}']`).waitFor({state:"attached"});
  assert.equal((await paletteState("input")).enabled,false);
  assert.equal(await invoke("input"),false);
  await page.getByLabel("Hozzárendelt űrlap").selectOption(formId);
  await page.waitForFunction(() => window.fixture.state("input").enabled);
  assert.equal(await fieldCards.count(),1);
  assert.equal((await paletteState("file")).enabled,false);
  assert.equal(await invoke("file"),false);
  assert.equal(await page.getByRole("button",{name:"Fájl csatolása hozzáadása"}).isDisabled(),true);
  assert.equal(await invoke("submit"),true);
  const submitLabel = page.getByLabel("Küldés gomb felirata");
  assert.equal(await submitLabel.evaluate(el => document.activeElement === el),true);
  assert.equal(await submitLabel.inputValue(),"Küldés");
  assert.equal((await snapshot()).dirty,false,"focusing the real existing submit setting is not a fake insertion");
  assert.equal(await fieldCards.count(),1);
  await page.getByRole("button",{name:"Rövid szöveg hozzáadása"}).click();
  for (const type of ["textarea","checkbox","radio","select","slider"]) assert.equal(await invoke(type),true);
  assert.equal(await fieldCards.last().getByLabel("Mezőcímke").evaluate(el => el === document.activeElement),true);
  const types = await fieldCards.evaluateAll(cards => cards.map(card => card.querySelector('[aria-label="Mezőtípus"]').value));
  assert.deepEqual(types,["text","text","textarea","checkbox","radio","select","slider"]);
  assert.deepEqual((await snapshot()).binding,{formId,formBindingVersion:1});
  assert.deepEqual(actions,[]);
  assert.equal(await publish.isDisabled(),true);
  assert.equal(await save.isEnabled(),true);
  // New invalid values survive local rendering but cannot reach Save.
  const radioCard = fieldCards.nth(4);
  await radioCard.getByLabel("Választások (soronként egy)").fill("Azonos\nAzonos");
  assert.equal(await save.isDisabled(),true);
  assert.equal(await invoke("input"),true);
  assert.equal(await save.isDisabled(),true,"a quick action re-render cannot bypass previous invalid values");
  await radioCard.getByLabel("Választások (soronként egy)").fill("Első\nMásodik");
  const slider = fieldCards.nth(6);
  await slider.getByLabel("Csúszka lépésköze").fill("3"); await slider.getByLabel("Csúszka lépésköze").blur();
  assert.equal(await save.isDisabled(),true);
  await slider.getByLabel("Csúszka lépésköze").fill("5"); await slider.getByLabel("Csúszka lépésköze").blur();
  assert.equal(await save.isEnabled(),true);
  await submitLabel.fill(""); assert.equal(await save.isDisabled(),true);
  await submitLabel.fill("<img src=x onerror=alert(1)> Elküldöm");
  assert.equal(await page.locator(".form-inspector-preview").getByRole("button",{name:/Elküldöm/}).isDisabled(),true);
  assert.equal(await page.locator(".form-inspector-preview img").count(),0);
  const beforeRemount = (await snapshot()).preview.definition;
  uploadsEnabled = true;
  await page.evaluate(() => window.fixture.mount());
  await page.waitForFunction(() => window.fixture.state("file").enabled);
  assert.deepEqual((await snapshot()).preview.definition,beforeRemount,"selecting a second bound node or switching Inspector tabs preserves unsaved fields and configuration");
  assert.equal(await submitLabel.inputValue(),beforeRemount.submitLabel);
  assert.deepEqual(actions,[]);
  assert.equal(await invoke("file"),true);
  assert.equal(await invoke("file"),true);
  assert.equal(await invoke("file"),true);
  assert.equal(await invoke("file"),false);
  assert.equal((await paletteState("file")).enabled,false);
  assert.equal(await page.getByRole("button",{name:"Fájl csatolása hozzáadása"}).isDisabled(),true);
  while (await fieldCards.count() < 24) assert.equal(await invoke("input"),true);
  assert.equal(await invoke("input"),false);
  assert.equal(await invoke("submit"),true);
  assert.equal(await fieldCards.count(),24);
  assert.equal(new Set((await snapshot()).preview.definition.fields.map(f=>f.id)).size,24);
  // Duplicate IDs are rejected in the actual inspector before any route call.
  const firstId = await fieldCards.first().getByLabel("Belső mezőazonosító").inputValue();
  const secondId = await fieldCards.nth(1).getByLabel("Belső mezőazonosító").inputValue();
  await fieldCards.nth(1).getByLabel("Belső mezőazonosító").fill(firstId); await fieldCards.nth(1).getByLabel("Belső mezőazonosító").blur();
  assert.equal(await save.isDisabled(),true);
  await fieldCards.nth(1).getByLabel("Belső mezőazonosító").fill(secondId); await fieldCards.nth(1).getByLabel("Belső mezőazonosító").blur();
  assert.equal(await save.isEnabled(),true);
  assert.deepEqual(actions,[]);
  // Remount during a Save; the next inspector must wait for the pending session, not restore a stale draft.
  holdSave = true;
  await save.click(); await saveStarted;
  assert.equal((await paletteState("submit")).enabled,false);
  await page.evaluate(() => window.fixture.mount());
  assert.equal((await paletteState("submit")).loading,true);
  releaseSave();
  await page.waitForFunction(() => window.fixture.state("submit").enabled);
  assert.equal(await save.isDisabled(),true);
  assert.equal((await snapshot()).dirty,false);
  assert.equal(version,2); assert.equal(publishedVersion,null);
  assert.equal(storedDefinition.schemaVersion,12);
  assert.equal(storedDefinition.fields.length,24);
  assert.equal(storedDefinition.submitLabel,beforeRemount.submitLabel);
  assert.deepEqual(actions.map(action=>action.action),["save"]);
  await publish.click();
  await page.waitForFunction(() => window.fixture.snapshot().preview.meta.publishedVersion === 2);
  assert.deepEqual(actions.map(action=>action.action),["save","publish"]);
  assert.equal(publishedVersion,2);
  assert.deepEqual((await snapshot()).binding,{formId,formBindingVersion:1});
  await page.evaluate(() => window.fixture.mount());
  await page.waitForFunction(() => window.fixture.state("submit").enabled);
  assert.deepEqual((await snapshot()).preview.definition,storedDefinition);
  assert.deepEqual(errors,[]);
});

test("Visual Editor palette opens Content across tabs and keeps canonical draft state outside Page Model", async t => {
  const {createDocument, createPage} = await import("../../public/editor-v2/core/schema.js");
  const {extname} = await import("node:path");
  const pageId = "aaaaaaaa-1111-4111-8111-111111111111";
  let draftDocument = createDocument(createPage({id:pageId,name:"Palette form",slug:"palette-form"}));
  let pageVersion = 1, formVersion = 1, publishedVersion = null, publishedDocument = null, definition = structuredClone(initial);
  const pageActions = [], formActions = [];
  const publicRoot = resolve(import.meta.dirname,"../../public");
  const server = createServer(async (request,response) => {
    const url = new URL(request.url,"http://localhost");
    const json = (data,status=200) => {response.writeHead(status,{"content-type":"application/json"}); response.end(JSON.stringify({ok:status===200,data}));};
    const readJson = async () => {const chunks=[]; for await(const chunk of request)chunks.push(chunk); return JSON.parse(Buffer.concat(chunks).toString("utf8"));};
    if(url.pathname==="/api/auth/session")return json({authenticated:true,user:{id:"palette-user",role:"admin"}});
    if(url.pathname==="/api/admin/pages")return json(url.searchParams.get("archived")==="1"?[]:[{id:pageId,slug:"palette-form",title:"Palette form",content:draftDocument,revision:pageVersion,isPublished:Boolean(publishedDocument)}]);
    if(url.pathname==="/api/admin/editor"){
      if(request.method==="GET")return json({page:{id:pageId,document:draftDocument,publishedRevisionId:publishedDocument?`rev-${pageVersion}`:null},revisions:[{id:`rev-${pageVersion}`,version:pageVersion}]});
      const body=await readJson(); pageActions.push(body); draftDocument=body.document; pageVersion++; if(body.publish===true)publishedDocument=structuredClone(body.document);
      return json({pageId,version:pageVersion,revisionId:`rev-${pageVersion}`});
    }
    if(url.pathname==="/api/admin/forms"){
      if(request.method==="GET"){
        const meta={id:formId,name:definition.name,status:publishedVersion?"published":"draft",currentVersion:formVersion,publishedVersion};
        return json(url.searchParams.has("formId")?{...meta,definition,fileUploadsEnabled:true}:[meta]);
      }
      const body=await readJson(); formActions.push(body);
      assert.equal(body.formId,formId); assert.equal(body.expectedVersion,formVersion);
      if(body.action==="save"){definition=body.definition;formVersion++;return json({id:formId,currentVersion:formVersion,status:"draft"});}
      if(body.action==="publish"){publishedVersion=formVersion;return json({id:formId,publishedVersion,status:"published"});}
      return json({},400);
    }
    if(url.pathname==="/api/public/pages")return publishedDocument?json({id:pageId,slug:"palette-form",title:"Palette form",description:"",content:publishedDocument.pages[pageId]}):json({},404);
    if(url.pathname==="/api/public/forms"){
      const bound=publishedDocument&&Object.values(publishedDocument.pages[pageId].nodes).some(node=>node.type==="form"&&node.props.formId===formId&&node.props.formBindingVersion===1);
      if(!bound||!publishedVersion||url.searchParams.get("formId")!==formId||url.searchParams.get("pageId")!==pageId)return json({},404);
      return json({id:formId,name:definition.name,version:publishedVersion,definition});
    }
    if(url.pathname==="/api/public/navigation")return json({items:[]});
    if(url.pathname==="/api/public/presentation")return json({tokens:{}});
    if(url.pathname.startsWith("/api/"))return json({});
    const asset=url.pathname==="/p/palette-form"?"/visual-page.html":url.pathname;
    const file=resolve(publicRoot,`.${asset}`);
    if(!file.startsWith(`${publicRoot}/`))return response.writeHead(403).end();
    try{response.setHeader("content-type",({".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8"})[extname(file)]||"application/octet-stream");response.end(await readFile(file));}catch{response.writeHead(404).end();}
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});
  t.after(async()=>{await browser.close();await new Promise(resolve=>server.close(resolve));});
  const editor=await browser.newPage({viewport:{width:1366,height:900}});editor.setDefaultTimeout(10000);
  const errors=[];editor.on("pageerror",error=>errors.push(error.message));
  await editor.goto(`http://127.0.0.1:${server.address().port}/editor-v2/index.html?pageId=${pageId}`);
  await editor.waitForFunction(()=>document.querySelector("#saveStatus")?.textContent==="Mentve");
  await editor.locator("#leftTabElements").click();
  await editor.locator("#elementSearch").fill("Form");
  await editor.locator("#elementList .element").filter({hasText:"Form"}).first().click();
  const node=editor.locator('.page-canvas .node[data-content-type="form"]').first();
  await node.waitFor();await node.click();
  if(await editor.locator("#rightDock").evaluate(el=>el.classList.contains("closed")))await editor.locator("#openInspector").click();
  await editor.locator("#inspectorTabContent").click();
  await editor.locator("#elementSearch").fill("Input");
  const palette=type=>editor.locator(`[data-contextual-form-type="${type}"]`).first();
  assert.equal(await palette("input").isDisabled(),true,"unbound Form cannot create standalone controls");
  await editor.getByRole("combobox",{name:"Hozzárendelt űrlap"}).selectOption(formId);
  await editor.waitForFunction(()=>!document.querySelector('[data-contextual-form-type="input"]')?.disabled);
  await editor.locator("#inspectorTabDesign").click();
  await palette("input").click();
  const cards=editor.locator(".forms-inspector fieldset[data-form-field-id]");
  await editor.waitForFunction(()=>document.querySelectorAll(".forms-inspector fieldset[data-form-field-id]").length===2);
  assert.equal(await cards.last().getByLabel("Mezőcímke").evaluate(el=>el===document.activeElement),true);
  await cards.last().getByLabel("Mezőcímke").fill("Streamer név");
  await editor.locator("#inspectorTabAdvanced").click();
  await editor.locator("#elementSearch").fill("Textarea");
  await palette("textarea").click();
  await editor.waitForFunction(()=>document.querySelectorAll(".forms-inspector fieldset[data-form-field-id]").length===3);
  assert.equal(await cards.nth(1).getByLabel("Mezőcímke").inputValue(),"Streamer név");
  await editor.locator("#inspectorTabDesign").click();
  await editor.locator("#elementSearch").fill("Submit");
  await palette("submit").click();
  const label=editor.getByLabel("Küldés gomb felirata");await label.waitFor();
  await editor.waitForFunction(()=>document.activeElement?.dataset.formSubmitLabel==="true");
  await label.fill("Elküldöm");
  const preview=node.locator(".creator-form-appearance-preview");
  assert.match(await preview.textContent(),/Streamer név/);
  assert.match(await preview.textContent(),/Elküldöm/);
  assert.equal(await preview.getAttribute("inert"),"");
  assert.equal(await preview.locator("form").count(),0,"Canvas mirrors, not a second submitting form");
  assert.deepEqual(formActions,[]);assert.deepEqual(pageActions,[]);
  await editor.locator("#save").click();
  await editor.waitForFunction(()=>document.querySelector("#saveStatus")?.textContent?.startsWith("Mentve"));
  assert.equal(pageActions.length,1);
  const savedForm=Object.values(pageActions[0].document.pages[pageId].nodes).find(node=>node.type==="form");
  assert.equal(savedForm.props.formId,formId);
  assert.equal(savedForm.props.formBindingVersion,1);
  assert.equal(savedForm.props.fields,undefined);
  assert.equal(savedForm.props.submitLabel,undefined);
  assert.equal(Object.values(pageActions[0].document.pages[pageId].nodes).some(node=>["input","textarea","submit"].includes(node.type)),false);
  assert.deepEqual(formActions,[]);
  await editor.locator("#inspectorTabContent").click();
  await cards.last().waitFor();
  assert.equal(await cards.count(),3);assert.equal(await label.inputValue(),"Elküldöm");
  await editor.getByRole("button",{name:"Űrlap piszkozat mentése"}).click();
  await editor.getByRole("status").filter({hasText:/Űrlap piszkozat mentve/}).waitFor();
  assert.equal(definition.submitLabel,"Elküldöm");assert.equal(definition.fields.length,3);
  await editor.getByRole("button",{name:"Űrlap publikálása"}).click();
  await editor.getByRole("status").filter({hasText:/Űrlap v2 publikálva/}).waitFor();
  assert.deepEqual(formActions.map(body=>body.action),["save","publish"]);
  assert.equal(pageActions.length,1);
  const pagePublish=editor.waitForResponse(response=>new URL(response.url()).pathname==="/api/admin/editor"&&response.request().method()==="POST");
  await editor.locator("#publish").click();
  assert.equal((await pagePublish).status(),200);
  assert.equal(pageActions.length,2);
  assert.equal(pageActions[1].publish,true);
  const publicPage=await browser.newPage({viewport:{width:390,height:844}});
  publicPage.setDefaultTimeout(10000);
  await publicPage.goto(`http://127.0.0.1:${server.address().port}/p/palette-form`);
  await publicPage.getByRole("button",{name:"Elküldöm",exact:true}).waitFor();
  assert.equal(await publicPage.getByLabel("Streamer név").isEnabled(),true);
  assert.equal(await publicPage.getByRole("button",{name:"Elküldöm",exact:true}).isEnabled(),true,"custom submit text renders on the real published first-party form");
  await editor.locator("#inspectorTabDesign").click();
  await editor.locator(".inspector-lock-toggle").check();
  await editor.locator("#elementSearch").fill("Input");
  assert.equal(await palette("input").isDisabled(),true);
  await editor.locator("#inspectorTabContent").click();
  await cards.last().waitFor();
  assert.equal(await cards.last().getByLabel("Mezőcímke").isDisabled(),true,"controls created asynchronously stay locked");
  assert.equal(await label.isDisabled(),true);
  assert.equal(await editor.getByRole("button",{name:"Rövid szöveg hozzáadása"}).isDisabled(),true);
  assert.deepEqual(errors,[]);
});

test("conditional field editing preserves source identity, choice defaults and explicit Save/Publish boundaries", async t => {
  let version = 1, publishedVersion = 1;
  let storedDefinition = {...structuredClone(initial), schemaVersion: 9, fields: [
    {id:"topic", type:"select", label:"Téma", required:false, options:["A","B"], defaultValue:"A"},
    {id:"other", type:"radio", label:"Másik forrás", required:false, options:["Igen","Nem"]},
    {id:"multi", type:"checkbox_group", label:"Több válasz", required:false, options:["X","Y"], defaultValue:["X"]},
    {id:"details", type:"text", label:"Részletek", required:true, condition:{fieldId:"topic", equals:"B"}}
  ]};
  const original = structuredClone(storedDefinition);
  let liveDefinition = structuredClone(storedDefinition);
  const actions = [];
  const source = await readFile(resolve(import.meta.dirname, "../../public/editor-v2/ui/forms-inspector.js"));
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    const json = (data, status=200) => { response.writeHead(status, {"content-type":"application/json"}); response.end(JSON.stringify({ok:status===200,data})); };
    if (url.pathname === "/") { response.writeHead(200, {"content-type":"text/html"}); return response.end("<!doctype html><body></body>"); }
    if (url.pathname === "/core/form-conditions.js") {response.writeHead(200,{"content-type":"application/javascript"});return response.end(await readFile(resolve(import.meta.dirname,"../../public/editor-v2/core/form-conditions.js")));}
    if (url.pathname === "/forms-inspector.js") { response.writeHead(200, {"content-type":"application/javascript"}); return response.end(source); }
    if (url.pathname === "/api/admin/forms" && request.method === "GET") {
      const metadata = {id:formId,name:storedDefinition.name,currentVersion:version,publishedVersion,status:"published"};
      return url.searchParams.has("formId") ? json({...metadata, definition:storedDefinition}) : json([metadata]);
    }
    if (url.pathname === "/api/admin/forms" && request.method === "POST") {
      const chunks=[]; for await (const chunk of request) chunks.push(chunk);
      const body=JSON.parse(Buffer.concat(chunks).toString("utf8"));
      actions.push(body.action);
      if (body.formId !== formId || body.expectedVersion !== version) return json(null,409);
      if (body.action === "save") { storedDefinition=body.definition; version++; return json({id:formId,currentVersion:version,status:"published"}); }
      if (body.action === "publish") { publishedVersion=version; liveDefinition=structuredClone(storedDefinition); return json({id:formId,publishedVersion,status:"published"}); }
    }
    return json(null,404);
  });
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  let browser;
  t.after(async () => { await browser?.close(); await new Promise(resolve => server.close(resolve)); });
  browser = await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH || "/usr/bin/chromium",args:["--no-sandbox"]});
  const page = await browser.newPage();
  const errors=[]; page.on("pageerror",error=>errors.push(error.message));
  const mount = async () => {
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.evaluate(async formId => {
      const {renderFormsInspector}=await import("/forms-inspector.js");
      const node={id:"form-node",props:{formId,formBindingVersion:1}};
      window.formNode=node;
      document.body.append(renderFormsInspector(node));
    }, formId);
    await page.locator("fieldset[data-form-field-id]").last().waitFor();
  };
  await mount();
  const card = id => page.locator(`fieldset[data-form-field-id="${id}"]`);
  const details = card("details"), multi = card("multi");
  const sourceEditor = field => field.getByLabel("Feltétel forrása");
  const valueEditor = field => field.getByLabel("Feltétel értéke");
  const save = page.getByRole("button",{name:"Űrlap piszkozat mentése"});
  const publish = page.getByRole("button",{name:"Űrlap publikálása"});
  assert.equal(await sourceEditor(card("topic")).isDisabled(),true,"an in-use source cannot be made conditional");
  const helpId=await sourceEditor(card("topic")).getAttribute("aria-describedby");
  assert.match(await page.locator(`#${helpId}`).textContent(),/más mezők feltételforrása/);

  await card("topic").getByLabel("Mezőcímke").fill("Új téma");
  const renamedOption=sourceEditor(details).locator('option[value="topic"]');
  assert.match(await renamedOption.textContent(),/Új téma/);
  const idInput=card("topic").getByLabel("Belső mezőazonosító");
  await idInput.fill("category"); await idInput.blur();
  const category=card("category");
  assert.equal(await sourceEditor(details).inputValue(),"category","dependent dropdown follows renamed source");
  assert.equal(await valueEditor(details).inputValue(),"B","renaming preserves the rule's value");
  await category.getByLabel("Belső mezőazonosító").fill("other");
  await category.getByLabel("Belső mezőazonosító").blur();
  assert.equal(await category.getByLabel("Belső mezőazonosító").inputValue(),"category","a colliding source ID does not hijack dependent rules");
  assert.equal(await sourceEditor(details).inputValue(),"category");

  const options=category.getByLabel("Választások (soronként egy)");
  await options.fill("A\nB\nC");
  assert.equal(await options.evaluate(element=>element===document.activeElement),true,"rebuilding dependent defaults never steals option typing focus");
  assert.equal(await category.getByLabel("Alapérték",{exact:true}).inputValue(),"A","retained default preserves selection");
  await category.getByLabel("Alapérték",{exact:true}).selectOption("C");
  await options.fill("A\nC");
  assert.equal(await valueEditor(details).getAttribute("aria-invalid"),"true");
  assert.equal(await valueEditor(details).inputValue(),"","removed referenced choice gets invalid placeholder, never automatic replacement");
  assert.equal(await save.isDisabled(),true);
  assert.equal(await publish.isDisabled(),true);
  assert.deepEqual(actions,[]);
  await page.getByRole("status").filter({hasText:"Érvénytelen mezőfeltétel"}).waitFor();
  await valueEditor(details).selectOption("C");
  assert.equal(await valueEditor(details).getAttribute("aria-invalid"),"false");
  assert.equal(await save.isEnabled(),true);
  assert.equal(await category.getByLabel("Alapérték",{exact:true}).inputValue(),"C");

  await multi.getByLabel("Választások (soronként egy)").fill("X\nZ");
  assert.equal(await multi.getByLabel("Alapérték: X",{exact:true}).isChecked(),true);
  assert.equal(await multi.getByLabel("Alapérték: Y",{exact:true}).count(),0);
  await multi.getByLabel("Alapérték: Z",{exact:true}).check();
  await multi.getByLabel("Választások (soronként egy)").fill("Z");
  assert.equal(await multi.getByLabel("Alapérték: X",{exact:true}).count(),0);
  assert.equal(await multi.getByLabel("Alapérték: Z",{exact:true}).isChecked(),true);

  await sourceEditor(details).selectOption("");
  assert.equal(await sourceEditor(category).isEnabled(),true,"removing dependents unlocks conditional authoring");
  await sourceEditor(category).selectOption("other");
  assert.equal(await sourceEditor(details).locator('option[value="category"]').count(),0,"conditional choice fields cannot be chained");
  await sourceEditor(category).selectOption("");
  await sourceEditor(details).selectOption("category");
  await valueEditor(details).selectOption("C");
  assert.equal(await sourceEditor(category).isDisabled(),true);
  assert.equal(await page.locator(".form-inspector-preview").getByLabel("Új téma").locator("option:checked").textContent(),"C");
  assert.equal(await page.locator(".form-inspector-preview").getByLabel("Több válasz: Z").isChecked(),true);
  assert.deepEqual(actions,[]);
  assert.deepEqual(liveDefinition,original);
  await save.click();
  await page.getByRole("status").filter({hasText:"Űrlap piszkozat mentve: v2"}).waitFor();
  assert.deepEqual(actions,["save"]);
  assert.equal(publishedVersion,1);
  assert.deepEqual(liveDefinition,original,"Save never changes the published form");
  assert.deepEqual(storedDefinition.fields.find(field=>field.id==="details").condition,{fieldId:"category",equals:"C"});
  assert.deepEqual(storedDefinition.fields.find(field=>field.id==="multi").defaultValue,["Z"]);
  await mount();
  assert.equal(await sourceEditor(details).inputValue(),"category");
  assert.equal(await valueEditor(details).inputValue(),"C");
  assert.equal(await category.getByLabel("Alapérték",{exact:true}).inputValue(),"C");
  assert.equal(await multi.getByLabel("Alapérték: Z",{exact:true}).isChecked(),true);
  assert.equal(await save.isDisabled(),true);
  assert.equal(await publish.isEnabled(),true);
  await publish.click();
  await page.getByRole("status").filter({hasText:"Űrlap v2 publikálva"}).waitFor();
  assert.deepEqual(actions,["save","publish"]); assert.equal(publishedVersion,2);
  assert.deepEqual(liveDefinition,storedDefinition);
  assert.deepEqual(await page.evaluate(()=>window.formNode.props),{formId,formBindingVersion:1},"Form actions do not alter the page binding");
  assert.deepEqual(errors,[]);
});
