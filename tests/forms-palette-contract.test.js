import assert from "node:assert/strict";
import test from "node:test";
import { compareFormDefinitions, getFormConditionError, FORM_PALETTE_TYPES, appendFormPaletteField, getFormPaletteDefinitionActionState, getFormPaletteActionState, invokeFormPaletteAction } from "../public/editor-v2/ui/forms-inspector.js";
import { FORM_SUBMIT_LABEL_SCHEMA_VERSION, DEFAULT_FORM_SUBMIT_LABEL, normalizeFormDefinition, normalizeFormSubmission } from "../src/core/forms-contract.ts";

const legacyDefinition = () => ({
  schemaVersion: 1, name: "Kapcsolat",
  fields: [{id: "field-2", type: "text", label: "Név", required: false, maxLength: 100}],
  consent: {text: "Elfogadom.", version: "privacy-v1", privacyUrl: "https://creator.test/privacy"},
  successMessage: "Köszönjük.", retentionDays: 30
});

test("all seven contextual field starters are valid, unique canonical Forms fields", () => {
  assert.deepEqual(FORM_PALETTE_TYPES, ["input", "textarea", "checkbox", "radio", "select", "slider", "file", "submit"]);
  const def = legacyDefinition();
  for (const type of FORM_PALETTE_TYPES.filter(type => type !== "submit")) {
    assert.equal(getFormPaletteDefinitionActionState(def, type, {fileUploadsEnabled: true}).enabled, true);
    const field = appendFormPaletteField(def, type, {fileUploadsEnabled: true});
    assert.equal(field.type, type === "input" ? "text" : type);
    assert.equal(field.required, false);
    assert.equal(normalizeFormDefinition(def).ok, true, `Starter ${type} conforms to the real form contract`);
  }
  assert.equal(def.fields[1].id, "field-3", "ID generation avoids collisions with imported IDs");
  assert.equal(new Set(def.fields.map(field => field.id)).size, def.fields.length);
  assert.equal(def.schemaVersion, 10);
  assert.equal(appendFormPaletteField(def, "submit", {fileUploadsEnabled: true}), null);
  assert.equal(def.fields.length, 8);
  assert.equal(getFormPaletteActionState(null, "input").enabled, false);
  assert.equal(invokeFormPaletteAction(null, "input"), false);
  const saved = normalizeFormDefinition(def);
  assert.equal(saved.ok, true);
  assert.equal(normalizeFormSubmission(saved.value, {values: {"field-2": "név"}, consentAccepted: true}).ok, true);
  assert.equal(normalizeFormSubmission(saved.value, {values: {submit: "not a field"}, consentAccepted: true}).code, "UNKNOWN_FORM_FIELD");
});

test("contextual starter insertion enforces total and upload caps without changing an unavailable definition", () => {
  const def = legacyDefinition();
  const original = structuredClone(def);
  assert.equal(appendFormPaletteField(def, "file"), null);
  assert.equal(appendFormPaletteField(def, "unknown"), null);
  assert.deepEqual(def, original);
  for (let i = 0; i < 3; i++) assert.ok(appendFormPaletteField(def, "file", {fileUploadsEnabled: true}));
  assert.equal(getFormPaletteDefinitionActionState(def, "file", {fileUploadsEnabled: true}).enabled, false);
  assert.equal(appendFormPaletteField(def, "file", {fileUploadsEnabled: true}), null);
  while (def.fields.length < 24) assert.ok(appendFormPaletteField(def, "input"));
  assert.equal(new Set(def.fields.map(field => field.id)).size, 24);
  const capped = structuredClone(def);
  assert.equal(appendFormPaletteField(def, "textarea"), null);
  assert.equal(getFormPaletteDefinitionActionState(def, "submit").enabled, true, "the one real submit label remains editable at the cap");
  assert.deepEqual(def, capped);
  assert.equal(normalizeFormDefinition(def).ok, true);
  def.fields[1].id = def.fields[0].id;
  assert.equal(normalizeFormDefinition(def).code, "INVALID_FORM_FIELD_ID");
});

test("v12 submit label remains bounded plain metadata, never a submitted field or forced legacy migration", () => {
  assert.equal(DEFAULT_FORM_SUBMIT_LABEL, "Küldés");
  for (let schemaVersion = 1; schemaVersion <= FORM_SUBMIT_LABEL_SCHEMA_VERSION; schemaVersion++) {
    const normalized = normalizeFormDefinition({...legacyDefinition(), schemaVersion});
    assert.equal(normalized.ok, true);
    assert.equal(Object.hasOwn(normalized.value, "submitLabel"), false);
  }
  assert.equal(normalizeFormDefinition({...legacyDefinition(), submitLabel: "Küldd el"}).code, "FORM_SUBMIT_LABEL_SCHEMA_VERSION_REQUIRED");
  const def = {...legacyDefinition(), schemaVersion: FORM_SUBMIT_LABEL_SCHEMA_VERSION};
  for (const submitLabel of [null, "", "  ", 3, "x".repeat(121), ["Küldés"]]) {
    assert.equal(normalizeFormDefinition({...def, submitLabel}).code, "INVALID_FORM_SUBMIT_LABEL");
  }
  const normalized = normalizeFormDefinition({...def, submitLabel: "  <img src=x onerror=alert(1)> Küldd el   "});
  assert.equal(normalized.ok, true);
  assert.equal(normalized.value.submitLabel, "<img src=x onerror=alert(1)> Küldd el");
  assert.equal(normalized.value.fields.length, 1);
  assert.equal(normalizeFormDefinition({...normalized.value, fields: [...normalized.value.fields, {id: "submit", type: "submit", label: "Gomb", required: false}]}).code, "UNSUPPORTED_FORM_FIELD_TYPE");
  assert.equal(normalizeFormSubmission(normalized.value, {values: {}, consentAccepted: true}).ok, true);
  assert.equal(normalizeFormSubmission(normalized.value, {values: {submitLabel: "fake data"}, consentAccepted: true}).code, "UNKNOWN_FORM_FIELD");
});

test("conditional authoring rejects stale or nested rules exactly like the server, regardless of field order", () => {
  const definition = {...legacyDefinition(), schemaVersion: 6, fields: [
    {id:"topic", type:"select", label:"Téma", required:false, options:["A", "B"]},
    {id:"more", type:"checkbox", label:"Többet kérek", required:false},
    {id:"details", type:"text", label:"Részletek", required:true, condition:{fieldId:"topic", equals:"B"}},
    {id:"callback", type:"textarea", label:"Visszahívás", required:false, condition:{fieldId:"more", equals:true}}
  ]};
  const expectError = (definition, code) => {
    for (const fields of [definition.fields, [...definition.fields].reverse()]) {
      const candidate = {...definition, fields};
      assert.equal(getFormConditionError(candidate)?.code, code);
      assert.equal(normalizeFormDefinition(candidate).code, code);
    }
  };
  for (const fields of [definition.fields, [...definition.fields].reverse()]) {
    const candidate = {...definition, fields};
    assert.equal(getFormConditionError(candidate), null);
    const normalized = normalizeFormDefinition(candidate);
    assert.equal(normalized.ok, true);
    assert.equal(normalizeFormSubmission(normalized.value, {values:{topic:"A", more:false}, consentAccepted:true}).ok, true);
    assert.equal(normalizeFormSubmission(normalized.value, {values:{topic:"B", more:false}, consentAccepted:true}).code, "FORM_FIELD_REQUIRED");
  }
  const stale = structuredClone(definition);
  stale.fields.find(field => field.id === "topic").options = ["A", "C"];
  expectError(stale, "INVALID_FORM_CONDITION_VALUE");
  const wrongBoolean = structuredClone(definition);
  wrongBoolean.fields.find(field => field.id === "callback").condition.equals = "true";
  expectError(wrongBoolean, "INVALID_FORM_CONDITION_VALUE");
  const chain = structuredClone(definition);
  chain.fields.find(field => field.id === "more").condition = {fieldId:"topic", equals:"A"};
  expectError(chain, "INVALID_FORM_CONDITION_SOURCE");
  const cycle = structuredClone(chain);
  cycle.fields.find(field => field.id === "topic").condition = {fieldId:"more", equals:true};
  expectError(cycle, "INVALID_FORM_CONDITION_SOURCE");
  const missing = structuredClone(definition);
  missing.fields.find(field => field.id === "details").condition.fieldId = "missing";
  expectError(missing, "INVALID_FORM_CONDITION_SOURCE");
});


test("Form revision diff compares typed settings, consent, field identities, order, options, constraints and defaults without mutating",()=>{
  const current={...legacyDefinition(),schemaVersion:12,submitLabel:"Küldés",fields:[{id:"choice",type:"select",label:"Téma",required:false,options:["A","B"],defaultValue:"B"},{id:"text",type:"text",label:"Szöveg",required:false,condition:{fieldId:"choice",equals:"A"}},{id:"remove",type:"checkbox",label:"Törölt",required:false}]};
  const source=structuredClone(current);
  source.name="<img onerror=alert(1)>";
  source.retentionDays=60;
  source.consent={...source.consent,version:"privacy-v2"};
  source.fields[0].options.reverse(); source.fields[0].defaultValue="A";
  source.fields[1].condition={equals:"A",fieldId:"choice"};
  source.fields[1].required=true;
  source.fields.reverse(); source.fields.shift(); source.fields.push({id:"add",type:"email",label:"E-mail",required:true});
  const snapshot=structuredClone(source),original=structuredClone(current);
  const changes=compareFormDefinitions(current,source);
  assert.ok(changes.some(row=>row.label==="Űrlap neve"&&row.after===source.name));
  assert.ok(changes.some(row=>row.label==="Hozzájárulás verziója"));
  assert.ok(changes.some(row=>row.label==="Mező (choice) · választások"));
  assert.ok(changes.some(row=>row.label==="Mező (choice) · alapérték"));
  assert.ok(changes.some(row=>row.label==="Mező (text) · kötelező"));
  assert.ok(changes.some(row=>row.label==="Mező (remove)"&&row.after==="—"));
  assert.ok(changes.some(row=>row.label==="Mező (add)"&&row.before==="—"));
  assert.ok(changes.some(row=>row.label==="Mezők sorrendje (azonosítók)"));
  assert.ok(!changes.some(row=>row.label.includes("megjelenési feltétel")),"object property order is irrelevant");
  assert.deepEqual(compareFormDefinitions(source,snapshot),[]);
  assert.deepEqual(source,snapshot); assert.deepEqual(current,original);
});
