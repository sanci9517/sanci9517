import assert from "node:assert/strict";
import test from "node:test";
import { getFormFieldGroupActionState, planFormFieldGroupAction, compareFormDefinitions, getFormConditionError, FORM_PALETTE_TYPES, appendFormPaletteField, getFormPaletteDefinitionActionState, getFormPaletteActionState, invokeFormPaletteAction } from "../public/editor-v2/ui/forms-inspector.js";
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

const groupDefinition = () => ({...legacyDefinition(), schemaVersion: 12, submitLabel:"Küldés", fields:[
  {id:"topic", type:"select", label:"Téma", required:false, options:["A","B"], defaultValue:"B"},
  {id:"independent", type:"checkbox", label:"Másik mező", required:false},
  {id:"details", type:"textarea", label:"Részletek", required:true, maxLength:240, condition:{fieldId:"topic",equals:"B"}},
  {id:"outside", type:"text", label:"Nem másolt függő", required:false, condition:{fieldId:"topic",equals:"A"}},
  {id:"topic-copy", type:"text", label:"Korábbi ütköző azonosító", required:false}
]});

test("Form group duplication is a bounded pure plan, copies typed options and remaps only copied dependencies",()=>{
  const def=groupDefinition(), original=structuredClone(def);
  assert.equal(getFormFieldGroupActionState(def,["details","topic"],"duplicate").enabled,true);
  const copy=planFormFieldGroupAction(def,["details","topic"],"duplicate");
  assert.deepEqual(copy.selectedIds,["topic-copy2","details-copy"]);
  assert.deepEqual(copy.fields.map(field=>field.id),["topic","independent","details","topic-copy2","details-copy","outside","topic-copy"]);
  assert.deepEqual(copy.fields[3].options,["A","B"]); assert.equal(copy.fields[3].defaultValue,"B");
  assert.equal(copy.fields[3].label,"Téma (másolat)");
  assert.deepEqual(copy.fields[4].condition,{fieldId:"topic-copy2",equals:"B"});
  assert.deepEqual(copy.fields[5].condition,{fieldId:"topic",equals:"A"},"uncopied dependent stays attached to original source");
  assert.deepEqual(def,original,"no implicit mutation before applying the plan");
  copy.fields[3].options[0]="C"; assert.deepEqual(def.fields[0].options,["A","B"],"copied nested values do not alias original");
  const duplicated=planFormFieldGroupAction(def,["topic","details"],"duplicate");
  const restored={...def,fields:duplicated.fields};
  const result=normalizeFormDefinition(restored); assert.equal(result.ok,true);
  assert.equal(normalizeFormSubmission(result.value,{values:{topic:"A","topic-copy2":"B","details-copy":"Másolat"},consentAccepted:true}).ok,true);
  assert.equal(normalizeFormSubmission(result.value,{values:{topic:"A","topic-copy2":"B"},consentAccepted:true}).code,"FORM_FIELD_REQUIRED");
  assert.deepEqual(planFormFieldGroupAction(def,["details"],"duplicate").fields.find(f=>f.id==="details-copy").condition,{fieldId:"topic",equals:"B"});
  assert.deepEqual(planFormFieldGroupAction(def,["topic"],"duplicate").fields.find(f=>f.id==="details").condition,{fieldId:"topic",equals:"B"});
});

test("Form group reorder preserves relative order and conditional IDs, group deletion previews only actual dependent impacts",()=>{
  const def=groupDefinition(), original=structuredClone(def);
  const selected=["topic","details","outside"];
  const up=planFormFieldGroupAction(def,selected,"up");
  assert.deepEqual(up.fields.map(f=>f.id),["topic","details","outside","independent","topic-copy"]);
  assert.equal(getFormFieldGroupActionState({...def,fields:up.fields},selected,"up").enabled,false);
  const down=planFormFieldGroupAction(def,selected,"down");
  assert.deepEqual(down.fields.map(f=>f.id),["independent","topic","topic-copy","details","outside"]);
  assert.deepEqual(down.selectedIds,selected);
  assert.equal(normalizeFormDefinition({...def,fields:down.fields}).ok,true);
  assert.equal(getFormFieldGroupActionState(def,["topic","details"],"delete").dependentCount,1);
  const deletion=planFormFieldGroupAction(def,["topic","details"],"delete");
  assert.deepEqual(deletion.fields.map(f=>f.id),["independent","outside","topic-copy"]);
  assert.deepEqual(deletion.clearedConditions,["outside"]);
  assert.equal(Object.hasOwn(deletion.fields[1],"condition"),false);
  assert.equal(normalizeFormDefinition({...def,fields:deletion.fields}).ok,true);
  assert.equal(planFormFieldGroupAction(def,def.fields.map(f=>f.id),"delete"),null);
  assert.deepEqual(def,original);
});

test("Form group actions reject stale or ambiguous IDs, malformed references, capacity overflow and disabled uploads atomically",()=>{
  const def=groupDefinition();
  for(const ids of [[],["missing"],["topic","topic"],"topic",["topic","tenant-B-only"]]) {
    for(const action of ["duplicate","up","down","delete"]) assert.equal(planFormFieldGroupAction(def,ids,action),null);
  }
  const collision=structuredClone(def); collision.fields[1].id="topic";
  assert.equal(planFormFieldGroupAction(collision,["topic"],"duplicate"),null);
  const malformed=structuredClone(def); malformed.fields[2].condition.fieldId="missing";
  assert.equal(planFormFieldGroupAction(malformed,["details"],"duplicate"),null);
  const disabled={...def,fields:[...def.fields,{id:"upload1",type:"file",label:"Fájl",required:false}]};
  assert.equal(planFormFieldGroupAction(disabled,["upload1"],"duplicate"),null);
  const fileCopy=planFormFieldGroupAction(disabled,["upload1"],"duplicate",{fileUploadsEnabled:true});
  assert.equal(normalizeFormDefinition({...disabled,fields:fileCopy.fields}).ok,true);
  const fileCap={...disabled,fields:[...disabled.fields,{id:"upload2",type:"file",label:"Második",required:false},{id:"upload3",type:"file",label:"Harmadik",required:false}]};
  assert.equal(planFormFieldGroupAction(fileCap,["upload1"],"duplicate",{fileUploadsEnabled:true}),null);
  const full=legacyDefinition(); while(full.fields.length<24) assert.ok(appendFormPaletteField(full,"input"));
  const original=structuredClone(full);
  assert.equal(planFormFieldGroupAction(full,["field-2"],"duplicate"),null); assert.deepEqual(full,original);
  const long={...legacyDefinition(),fields:[{id:"a".repeat(40),type:"text",label:"á".repeat(120),required:false}]};
  const copy=planFormFieldGroupAction(long,[long.fields[0].id],"duplicate");
  assert.equal(copy.selectedIds[0].length,40); assert.equal(copy.fields[1].label.length,120);
  assert.equal(normalizeFormDefinition({...long,fields:copy.fields}).ok,true);
  // Two independently loaded definitions may share logical field IDs; a local
  // plan does not acquire or mutate another form's data.
  const other=groupDefinition(); other.name="Másik webhely";other.fields[0].label="Másik webhely témája";
  const otherOriginal=structuredClone(other); const planned=planFormFieldGroupAction(def,["topic"],"duplicate");
  assert.ok(planned); assert.deepEqual(other,otherOriginal);
});

test("group field plans remap every condition edge and clear a dependent whole group rather than silently broadening it",()=>{
  const def={...legacyDefinition(),schemaVersion:13,fields:[
    {id:"topic",type:"select",label:"Téma",required:false,options:["A","B"]},
    {id:"flag",type:"checkbox",label:"Jelölés",required:false},
    {id:"target",type:"text",label:"Cél",required:false,conditionGroup:{mode:"all",rules:[{fieldId:"topic",equals:"A"},{fieldId:"flag",equals:true}]}},
    {id:"other",type:"text",label:"Másik",required:false,conditionGroup:{mode:"any",rules:[{fieldId:"topic",equals:"B"},{fieldId:"flag",equals:false}]}}
  ]};
  const before=structuredClone(def),plan=planFormFieldGroupAction(def,["topic","target"],"duplicate");
  assert.deepEqual(plan.fields.find(f=>f.id==="target-copy").conditionGroup.rules,[{fieldId:"topic-copy",equals:"A"},{fieldId:"flag",equals:true}]);
  assert.deepEqual(plan.fields.find(f=>f.id==="other").conditionGroup,def.fields[3].conditionGroup);assert.deepEqual(def,before);
  assert.equal(normalizeFormDefinition({...def,fields:plan.fields}).ok,true);
  const reordered=planFormFieldGroupAction(def,["target","other"],"up");assert.equal(normalizeFormDefinition({...def,fields:reordered.fields}).ok,true);
  assert.equal(getFormFieldGroupActionState(def,["flag"],"delete").dependentCount,2);
  const deleted=planFormFieldGroupAction(def,["flag"],"delete");assert.deepEqual(deleted.clearedConditions,["target","other"]);assert.ok(deleted.fields.every(f=>!Object.hasOwn(f,"conditionGroup")));
  assert.equal(normalizeFormDefinition({...def,fields:deleted.fields}).ok,true);
  const groupInvalid=structuredClone(def);groupInvalid.fields[2].conditionGroup.rules[1].equals="true";
  assert.equal(getFormConditionError(groupInvalid).code,normalizeFormDefinition(groupInvalid).code);
  assert.ok(compareFormDefinitions(def,groupInvalid).some(change=>change.label.includes("feltételcsoport")));
});

test("v14 field copying and dependency remapping retain the exact negative predicate",()=>{
  const def={...legacyDefinition(),schemaVersion:14,fields:[
    {id:"topic",type:"select",label:"Téma",required:false,options:["A","B"]},
    {id:"target",type:"text",label:"Cél",required:false,condition:{fieldId:"topic",equals:"A",operator:"not_equals"}}
  ]};
  const before=structuredClone(def),plan=planFormFieldGroupAction(def,["topic","target"],"duplicate");
  assert.ok(plan);
  assert.deepEqual(plan.fields.find(f=>f.id==="target-copy").condition,{fieldId:"topic-copy",equals:"A",operator:"not_equals"});
  assert.deepEqual(def,before);
  assert.equal(normalizeFormDefinition({...def,fields:plan.fields}).ok,true);
  assert.deepEqual(planFormFieldGroupAction(def,["topic"],"delete").clearedConditions,["target"]);
});
