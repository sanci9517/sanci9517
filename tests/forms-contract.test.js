import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_FORM_ERROR_MESSAGE, FORM_DATE_BOUNDS_SCHEMA_VERSION, FORM_DEFAULT_VALUE_SCHEMA_VERSION, FORM_ERROR_MESSAGE_SCHEMA_VERSION, FORM_FILE_UPLOAD_SCHEMA_VERSION, FORM_SUBMIT_LABEL_SCHEMA_VERSION, MULTIPLE_FORM_CONDITIONS_SCHEMA_VERSION, NEGATED_FORM_CONDITIONS_SCHEMA_VERSION, MAX_FORM_UPLOADS_PER_SUBMISSION, normalizeFormDefinition, normalizeFormSubmission } from "../src/core/forms-contract.ts";

const validDefinition = () => ({
  schemaVersion: 1,
  name: "Kapcsolat",
  fields: [
    { id: "email", type: "email", label: "E-mail-cím", required: true, maxLength: 254 },
    { id: "message", type: "textarea", label: "Üzenet", required: true, maxLength: 2_000 },
    { id: "topic", type: "select", label: "Téma", required: false, options: ["Együttműködés", "Egyéb"] },
    { id: "updates", type: "checkbox", label: "Kérek értesítést", required: false }
  ],
  consent: { text: "Az üzenet elküldésével hozzájárulok a megkeresés kezeléséhez.", version: "privacy-2026-01" },
  successMessage: "Köszönöm, az üzenet megérkezett.",
  retentionDays: 30
});

function definition() {
  const result = normalizeFormDefinition(validDefinition());
  assert.equal(result.ok, true);
  return result.value;
}

test("form definitions normalize only versioned, bounded first-party fields", () => {
  const result = normalizeFormDefinition(validDefinition());
  assert.equal(result.ok, true);
  assert.equal(result.value.schemaVersion, 1);
  assert.equal(result.value.fields.length, 4);
  assert.equal(result.value.consent.version, "privacy-2026-01");
  assert.equal(result.value.retentionDays, 30);
});

test("Forms v8 adds a bounded generic failure message without changing legacy definitions", () => {
  for (let schemaVersion = 1; schemaVersion < FORM_ERROR_MESSAGE_SCHEMA_VERSION; schemaVersion += 1) {
    const legacy = validDefinition();
    legacy.schemaVersion = schemaVersion;
    const normalized = normalizeFormDefinition(legacy);
    assert.equal(normalized.ok, true, `v${schemaVersion} remains readable`);
    assert.equal(Object.hasOwn(normalized.value, "errorMessage"), false,
      `normalizing v${schemaVersion} must not inject a v8-only property that breaks a draft-only edit`);
  }

  const needsVersion = validDefinition();
  needsVersion.errorMessage = "Most nem sikerült.";
  assert.equal(normalizeFormDefinition(needsVersion).code, "FORM_ERROR_MESSAGE_SCHEMA_VERSION_REQUIRED");

  const v8 = validDefinition();
  v8.schemaVersion = FORM_ERROR_MESSAGE_SCHEMA_VERSION;
  v8.errorMessage = "  <img src=x onerror=alert(1)> Nem sikerült.  ";
  const normalized = normalizeFormDefinition(v8);
  assert.equal(normalized.ok, true);
  assert.equal(normalized.value.errorMessage, "<img src=x onerror=alert(1)> Nem sikerült.",
    "the setting remains plain data for textContent rendering rather than HTML");

  const defaulted = validDefinition();
  defaulted.schemaVersion = FORM_ERROR_MESSAGE_SCHEMA_VERSION;
  assert.equal(normalizeFormDefinition(defaulted).value.errorMessage, DEFAULT_FORM_ERROR_MESSAGE);

  for (const invalid of ["", "  ", "x".repeat(241), 42, null]) {
    const malformed = structuredClone(v8);
    malformed.errorMessage = invalid;
    assert.equal(normalizeFormDefinition(malformed).code, "INVALID_FORM_ERROR_MESSAGE");
  }
});

test("legacy email field lengths normalize to the address limit without rejecting the saved form", () => {
  const legacy = validDefinition();
  legacy.fields[0].maxLength = 4_000;
  const result = normalizeFormDefinition(legacy);
  assert.equal(result.ok, true, "an existing form with a larger email limit remains readable");
  assert.equal(result.value.fields[0].maxLength, 254, "the normalized field cannot advertise an impossible address limit");
});

test("Forms v9 accepts validated per-type defaults and preserves v1-v8 definitions unchanged", () => {
  for (let schemaVersion = 1; schemaVersion < FORM_DEFAULT_VALUE_SCHEMA_VERSION; schemaVersion += 1) {
    const legacy = validDefinition();
    legacy.schemaVersion = schemaVersion;
    const normalized = normalizeFormDefinition(legacy);
    assert.equal(normalized.ok, true, `v${schemaVersion} remains readable`);
    assert.equal(Object.hasOwn(normalized.value.fields[0], "defaultValue"), false,
      `legacy defaults are not backfilled during an unrelated edit`);
  }
  const requiresV9 = validDefinition();
  requiresV9.fields[0].defaultValue = "creator@example.com";
  assert.equal(normalizeFormDefinition(requiresV9).code, "FORM_FIELD_DEFAULT_SCHEMA_VERSION_REQUIRED");

  const v9 = validDefinition();
  v9.schemaVersion = FORM_DEFAULT_VALUE_SCHEMA_VERSION;
  v9.fields[0].defaultValue = " creator@example.com ";
  v9.fields[1].defaultValue = "  Előre kitöltött üzenet  ";
  v9.fields[2].defaultValue = "Egyéb";
  v9.fields[3].defaultValue = false;
  const normalized = normalizeFormDefinition(v9);
  assert.equal(normalized.ok, true);
  assert.equal(normalized.value.fields[0].defaultValue, "creator@example.com");
  assert.equal(normalized.value.fields[1].defaultValue, "Előre kitöltött üzenet");
  assert.equal(normalized.value.fields[2].defaultValue, "Egyéb");
  assert.equal(normalized.value.fields[3].defaultValue, false, "false is a valid explicit checkbox default");
});

test("Forms defaults use submission validation and reject mismatched or invalid values", () => {
  const cases = [
    { type: "email", defaultValue: 123 }, { type: "email", defaultValue: "not-an-email" },
    { type: "email", defaultValue: "x".repeat(255) + "@example.com" },
    { type: "url", defaultValue: "javascript:alert(1)" }, { type: "date", defaultValue: "2026-02-30" },
    { type: "datetime", defaultValue: "2026-02-30T09:00" }, { type: "number", defaultValue: "12", min: 0, max: 10 },
    { type: "number", defaultValue: 1_000_000_000_001, min: 0, max: 10 },
    { type: "select", defaultValue: "Nem létező választás", options: ["Egyéb"] },
    { type: "checkbox", defaultValue: "true" },
    { type: "checkbox_group", defaultValue: ["Egyéb", "Egyéb"], options: ["Egyéb"] }
  ];
  for (const candidate of cases) {
    const value = validDefinition();
    value.schemaVersion = FORM_DEFAULT_VALUE_SCHEMA_VERSION;
    value.fields = [{
      id: "sample", type: candidate.type, label: "Minta", required: false,
      ...(candidate.options ? { options: candidate.options } : {}),
      ...(candidate.min !== undefined ? { min: candidate.min } : {}),
      ...(candidate.max !== undefined ? { max: candidate.max } : {}),
      ...(["text", "email", "tel", "url", "textarea"].includes(candidate.type) ? { maxLength: candidate.type === "email" ? 254 : 500 } : {}),
      defaultValue: candidate.defaultValue
    }];
    assert.equal(normalizeFormDefinition(value).code, "INVALID_FORM_FIELD_DEFAULT", `${candidate.type} default ${JSON.stringify(candidate.defaultValue)}`);
  }
  const minimum = validDefinition();
  minimum.schemaVersion = FORM_DEFAULT_VALUE_SCHEMA_VERSION;
  minimum.fields[1].minLength = 4;
  minimum.fields[1].defaultValue = "Hi";
  assert.equal(normalizeFormDefinition(minimum).code, "INVALID_FORM_FIELD_DEFAULT");
  const groupNeedsV6 = validDefinition();
  groupNeedsV6.schemaVersion = FORM_DEFAULT_VALUE_SCHEMA_VERSION;
  groupNeedsV6.fields[2].type = "checkbox_group";
  groupNeedsV6.fields[2].defaultValue = ["Egyéb"];
  assert.equal(normalizeFormDefinition(groupNeedsV6).ok, true);
});

test("submission defaults apply only to omitted fields, including conditional values", () => {
  const raw = validDefinition();
  raw.schemaVersion = FORM_DEFAULT_VALUE_SCHEMA_VERSION;
  raw.fields = [
    { id: "source", type: "checkbox", label: "Részleteket kérek", required: false, defaultValue: true },
    { id: "details", type: "text", label: "Részletek", required: false, maxLength: 100, condition: { fieldId: "source", equals: true }, defaultValue: "előre kitöltve" },
    { id: "choice", type: "select", label: "Téma", required: false, options: ["Együttműködés", "Egyéb"], defaultValue: "Egyéb" },
    { id: "many", type: "checkbox_group", label: "Több", required: false, options: ["A", "B"], defaultValue: ["B"] }
  ];
  const normalized = normalizeFormDefinition(raw);
  assert.equal(normalized.ok, true);
  const omitted = normalizeFormSubmission(normalized.value, { values: {}, consentAccepted: true });
  assert.equal(omitted.ok, true);
  assert.deepEqual(omitted.value.values, { source: true, details: "előre kitöltve", choice: "Egyéb", many: ["B"] });

  const explicit = normalizeFormSubmission(normalized.value, {
    values: { source: true, details: "", choice: "", many: [] }, consentAccepted: true
  });
  assert.equal(explicit.ok, true);
  assert.deepEqual(explicit.value.values, { source: true, many: [] },
    "explicit empty choices are not overwritten, while an explicit empty checkbox group remains an array");

  const hidden = structuredClone(raw);
  hidden.fields[0].defaultValue = false;
  const hiddenDefinition = normalizeFormDefinition(hidden);
  assert.equal(hiddenDefinition.ok, true);
  const hiddenSubmission = normalizeFormSubmission(hiddenDefinition.value, { values: {}, consentAccepted: true });
  assert.equal(hiddenSubmission.ok, true);
  assert.deepEqual(hiddenSubmission.value.values, { source: false, choice: "Egyéb", many: ["B"] }, "the hidden conditional default is omitted while independent defaults still apply");

  const hiddenExplicit = normalizeFormSubmission(hiddenDefinition.value, {
    values: { source: false, details: "forged" }, consentAccepted: true
  });
  assert.equal(hiddenExplicit.ok, false);
  assert.equal(hiddenExplicit.code, "HIDDEN_FORM_FIELD_SUBMITTED", "a hidden default cannot make a forged value acceptable");
});

test("unsupported versions, field types, duplicate IDs, and external actions fail closed", () => {
  const cases = [
    value => { value.schemaVersion = NEGATED_FORM_CONDITIONS_SCHEMA_VERSION + 1; },
    value => { value.fields[0].type = "file"; },
    value => { value.fields[1].id = "email"; },
    value => { value.action = "https://attacker.test/collect"; },
    value => { value.fields[0].action = "mailto:attacker@example.test"; }
  ];
  for (const mutate of cases) {
    const value = validDefinition();
    mutate(value);
    const result = normalizeFormDefinition(value);
    assert.equal(result.ok, false);
  }
});

test("Forms v10 introduces bounded file fields without changing older definitions", () => {
  const v9 = validDefinition();
  v9.schemaVersion = FORM_DEFAULT_VALUE_SCHEMA_VERSION;
  v9.fields.push({ id: "attachment", type: "file", label: "Csatolmány", required: false });
  assert.equal(normalizeFormDefinition(v9).code, "FORM_FILE_UPLOAD_SCHEMA_VERSION_REQUIRED");

  const v10 = validDefinition();
  v10.schemaVersion = FORM_FILE_UPLOAD_SCHEMA_VERSION;
  v10.fields.push({ id: "attachment", type: "file", label: "Csatolmány", required: false, helpText: "JPEG, PNG, WebP vagy PDF." });
  const normalized = normalizeFormDefinition(v10);
  assert.equal(normalized.ok, true);
  assert.equal(normalized.value.schemaVersion, 10);
  assert.equal(normalized.value.fields.at(-1).type, "file");

  const tooMany = structuredClone(v10);
  tooMany.fields.push(
    { id: "attachment2", type: "file", label: "Második", required: false },
    { id: "attachment3", type: "file", label: "Harmadik", required: false },
    { id: "attachment4", type: "file", label: "Negyedik", required: false }
  );
  assert.equal(normalizeFormDefinition(tooMany).code, "TOO_MANY_FORM_FILE_FIELDS");

  const invalidDefault = structuredClone(v10);
  invalidDefault.fields.at(-1).defaultValue = "10000000-0000-4000-8000-000000000001";
  assert.equal(normalizeFormDefinition(invalidDefault).code, "INVALID_FORM_FIELD_DEFAULT");
});

test("Forms v11 adds inclusive, versioned date and local date-time bounds", () => {
  const legacy = validDefinition();
  legacy.fields = [{ id: "meeting", type: "date", label: "Időpont", required: false, minDate: "2026-01-01" }];
  assert.equal(normalizeFormDefinition(legacy).code, "FORM_DATE_BOUNDS_SCHEMA_VERSION_REQUIRED");

  const input = validDefinition();
  input.schemaVersion = FORM_DATE_BOUNDS_SCHEMA_VERSION;
  input.fields = [
    { id: "day", type: "date", label: "Nap", required: false, minDate: "2024-02-29", maxDate: "2026-12-31" },
    { id: "meeting", type: "datetime", label: "Időpont", required: false, minDate: "2026-12-01T09:00", maxDate: "2026-12-01T17:00" }
  ];
  const normalized = normalizeFormDefinition(input);
  assert.equal(normalized.ok, true);
  assert.deepEqual(normalized.value.fields.map(field => [field.minDate, field.maxDate]), [
    ["2024-02-29", "2026-12-31"], ["2026-12-01T09:00", "2026-12-01T17:00"]
  ]);

  const cases = [
    value => { value.schemaVersion = FORM_FILE_UPLOAD_SCHEMA_VERSION; },
    value => { value.fields[0].minDate = "2026-02-29"; },
    value => { value.fields[0].maxDate = "2024-01-01"; },
    value => { value.fields[1].minDate = "2026-12-01T25:00"; },
    value => { value.fields[1].minDate = "2026-12-01T18:00"; },
    value => { value.fields[0].minDate = "2024-01-01"; value.fields[0].type = "text"; value.fields[0].maxLength = 100; }
  ];
  for (const mutate of cases) {
    const invalid = structuredClone(input);
    mutate(invalid);
    assert.equal(normalizeFormDefinition(invalid).ok, false);
  }

  const outOfRangeDefault = structuredClone(input);
  outOfRangeDefault.fields[1].defaultValue = "2026-12-01T18:00";
  assert.equal(normalizeFormDefinition(outOfRangeDefault).code, "INVALID_FORM_FIELD_DEFAULT");
});

test("date and local date-time submissions enforce inclusive bounds on the server", () => {
  const input = validDefinition();
  input.schemaVersion = FORM_DATE_BOUNDS_SCHEMA_VERSION;
  input.fields = [
    { id: "day", type: "date", label: "Nap", required: false, minDate: "2024-02-29", maxDate: "2026-12-31" },
    { id: "meeting", type: "datetime", label: "Időpont", required: false, minDate: "2026-12-01T09:00", maxDate: "2026-12-01T17:00" }
  ];
  const normalized = normalizeFormDefinition(input);
  assert.equal(normalized.ok, true);
  const inclusive = normalizeFormSubmission(normalized.value, { values: {
    day: "2024-02-29", meeting: "2026-12-01T17:00"
  }, consentAccepted: true });
  assert.equal(inclusive.ok, true, "boundaries themselves are valid submissions");

  for (const [fieldId, value, code] of [
    ["day", "2024-02-28", "FORM_DATE_OUT_OF_RANGE"],
    ["day", "2027-01-01", "FORM_DATE_OUT_OF_RANGE"],
    ["meeting", "2026-12-01T08:59", "FORM_DATETIME_OUT_OF_RANGE"],
    ["meeting", "2026-12-01T17:01", "FORM_DATETIME_OUT_OF_RANGE"]
  ]) {
    const result = normalizeFormSubmission(normalized.value, { values: { [fieldId]: value }, consentAccepted: true });
    assert.equal(result.ok, false);
    assert.equal(result.code, code);
    assert.equal(result.fieldId, fieldId);
  }
});

test("Forms file submissions bind unique opaque upload tokens to the exact file field IDs", () => {
  const input = validDefinition();
  input.schemaVersion = FORM_FILE_UPLOAD_SCHEMA_VERSION;
  input.fields.push(
    { id: "resume", type: "file", label: "Önéletrajz", required: true },
    { id: "portfolio", type: "file", label: "Portfólió", required: false }
  );
  const normalizedDefinition = normalizeFormDefinition(input);
  assert.equal(normalizedDefinition.ok, true);
  const resumeId = "10000000-0000-4000-8000-000000000001";
  const portfolioId = "10000000-0000-4000-8000-000000000002";
  const resumeToken = "A".repeat(43);
  const portfolioToken = "B".repeat(43);
  const valid = normalizeFormSubmission(normalizedDefinition.value, {
    values: { email: "creator@example.com", message: "Szia", resume: [resumeId], portfolio: [portfolioId] },
    uploads: [
      { fieldId: "resume", uploadId: resumeId, uploadToken: resumeToken },
      { fieldId: "portfolio", uploadId: portfolioId, uploadToken: portfolioToken }
    ],
    consentAccepted: true
  });
  assert.equal(valid.ok, true);
  assert.deepEqual(valid.value.values.resume, [resumeId]);
  assert.deepEqual(valid.value.values.portfolio, [portfolioId]);
  assert.doesNotMatch(JSON.stringify(valid.value), /uploadToken/,
    "bearer tokens are validation input and never enter submission data");

  const missingToken = normalizeFormSubmission(normalizedDefinition.value, {
    values: { email: "creator@example.com", message: "Szia", resume: [resumeId] }, consentAccepted: true
  });
  assert.equal(missingToken.code, "INVALID_FORM_UPLOADS");
  const mismatchedField = normalizeFormSubmission(normalizedDefinition.value, {
    values: { email: "creator@example.com", message: "Szia", resume: [resumeId] },
    uploads: [{ fieldId: "portfolio", uploadId: resumeId, uploadToken: resumeToken }], consentAccepted: true
  });
  assert.equal(mismatchedField.code, "INVALID_FORM_UPLOADS");
  const duplicateId = normalizeFormSubmission(normalizedDefinition.value, {
    values: { email: "creator@example.com", message: "Szia", resume: [resumeId], portfolio: [resumeId] },
    uploads: [
      { fieldId: "resume", uploadId: resumeId, uploadToken: resumeToken },
      { fieldId: "portfolio", uploadId: resumeId, uploadToken: portfolioToken }
    ], consentAccepted: true
  });
  assert.equal(duplicateId.code, "INVALID_FORM_UPLOADS");
  const missingRequired = normalizeFormSubmission(normalizedDefinition.value, {
    values: { email: "creator@example.com", message: "Szia" }, consentAccepted: true
  });
  assert.deepEqual({ code: missingRequired.code, fieldId: missingRequired.fieldId }, { code: "FORM_FIELD_REQUIRED", fieldId: "resume" });
  assert.equal(MAX_FORM_UPLOADS_PER_SUBMISSION, 3);
  const fourFiles = structuredClone(normalizedDefinition.value);
  fourFiles.fields = Array.from({ length: 4 }, (_, index) => ({ id: `file${index}`, type: "file", label: `Fájl ${index}`, required: false }));
  const tooMany = normalizeFormSubmission(fourFiles, { values: {
    file0: ["10000000-0000-4000-8000-000000000001"], file1: ["10000000-0000-4000-8000-000000000002"],
    file2: ["10000000-0000-4000-8000-000000000003"], file3: ["10000000-0000-4000-8000-000000000004"]
  }, uploads: [
    { fieldId: "file0", uploadId: "10000000-0000-4000-8000-000000000001", uploadToken: resumeToken },
    { fieldId: "file1", uploadId: "10000000-0000-4000-8000-000000000002", uploadToken: portfolioToken },
    { fieldId: "file2", uploadId: "10000000-0000-4000-8000-000000000003", uploadToken: resumeToken },
    { fieldId: "file3", uploadId: "10000000-0000-4000-8000-000000000004", uploadToken: portfolioToken }
  ], consentAccepted: true });
  assert.equal(tooMany.code, "INVALID_FORM_UPLOADS");
});

test("Forms v5 minimum length is bounded, string-only, backward-compatible, and enforced server-side", () => {
  const legacy = validDefinition();
  assert.equal(normalizeFormDefinition(legacy).ok, true, "legacy definitions remain unchanged without minimum lengths");
  const requiresVersion = structuredClone(legacy);
  requiresVersion.fields[1].minLength = 3;
  assert.equal(normalizeFormDefinition(requiresVersion).code, "FORM_FIELD_MIN_LENGTH_SCHEMA_VERSION_REQUIRED");

  const input = structuredClone(legacy);
  input.schemaVersion = 5;
  input.fields[1].minLength = 3;
  const normalized = normalizeFormDefinition(input);
  assert.equal(normalized.ok, true);
  assert.equal(normalized.value.fields[1].minLength, 3);

  for (const minLength of [0, -1, 2.5, 2_001]) {
    const invalid = structuredClone(input);
    invalid.fields[1].minLength = minLength;
    assert.equal(normalizeFormDefinition(invalid).code, "INVALID_FORM_FIELD_MIN_LENGTH");
  }
  const impossibleEmail = structuredClone(input);
  impossibleEmail.fields[0].minLength = 255;
  assert.equal(normalizeFormDefinition(impossibleEmail).code, "INVALID_FORM_FIELD_MIN_LENGTH",
    "the minimum cannot exceed the normalized email limit");
  for (const [id, type, extra] of [
    ["choice", "select", { options: ["A"] }], ["check", "checkbox", {}], ["day", "date", {}], ["count", "number", {}],
    ["range", "slider", { min: 0, max: 10, step: 1 }]
  ]) {
    const invalid = structuredClone(input);
    invalid.fields.push({ id, type, label: "Mező", required: false, minLength: 2, ...extra });
    assert.equal(normalizeFormDefinition(invalid).code, "INVALID_FORM_FIELD_MIN_LENGTH", `${type} cannot use minLength`);
  }

  const short = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "  ok " }, consentAccepted: true
  });
  assert.deepEqual({ ok: short.ok, code: short.code, fieldId: short.fieldId }, {
    ok: false, code: "FORM_FIELD_TOO_SHORT", fieldId: "message"
  }, "the server checks the trimmed value rather than trusting browser validation");
  const boundary = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "  okay " }, consentAccepted: true
  });
  assert.equal(boundary.ok, true);
  assert.equal(boundary.value.values.message, "okay");
});

test("Forms v6 checkbox groups are bounded, multi-valued, and backward-compatible", () => {
  const legacy = validDefinition();
  assert.equal(normalizeFormDefinition(legacy).ok, true, "v1 definitions keep working without multi-choice fields");
  const input = validDefinition(); input.schemaVersion = 6;
  input.fields.push({ id: "topics", type: "checkbox_group", label: "Érdeklődési kör", required: true, options: ["Partner", "Együttműködés", "Egyéb"] });
  const normalized = normalizeFormDefinition(input);
  assert.equal(normalized.ok, true);
  assert.equal(normalized.value.schemaVersion, 6);
  assert.deepEqual(normalized.value.fields.at(-1).options, ["Partner", "Együttműködés", "Egyéb"]);

  const accepted = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "Szia", topics: [" Partner ", "Egyéb"] }, consentAccepted: true
  });
  assert.equal(accepted.ok, true);
  assert.deepEqual(accepted.value.values.topics, ["Partner", "Egyéb"]);

  for (const [topics, code] of [
    [[], "FORM_FIELD_REQUIRED"],
    [["Partner", "Partner"], "INVALID_FORM_OPTION"],
    [["Partner", "Nincs ilyen"], "INVALID_FORM_OPTION"],
    [["Partner", 1], "INVALID_FORM_FIELD_VALUE"],
    ["Partner", "INVALID_FORM_FIELD_VALUE"]
  ]) {
    const rejected = normalizeFormSubmission(normalized.value, {
      values: { email: "creator@example.com", message: "Szia", topics }, consentAccepted: true
    });
    assert.equal(rejected.ok, false);
    assert.equal(rejected.code, code);
    assert.equal(rejected.fieldId, "topics");
  }

  const legacyVersion = structuredClone(input); legacyVersion.schemaVersion = 5;
  assert.equal(normalizeFormDefinition(legacyVersion).code, "FORM_CHECKBOX_GROUP_SCHEMA_VERSION_REQUIRED");
  for (const options of [[], Array.from({ length: 21 }, (_, i) => `V${i}`), ["A", " A "]]) {
    const invalid = structuredClone(input); invalid.fields.at(-1).options = options;
    assert.equal(normalizeFormDefinition(invalid).code, "INVALID_FORM_FIELD_OPTIONS");
  }
});

test("Forms v6 checkbox groups can drive a single-choice conditional field without hidden-value forgery", () => {
  const input = validDefinition(); input.schemaVersion = 6;
  input.fields.push(
    { id: "topics", type: "checkbox_group", label: "Érdeklődési kör", required: false, options: ["Partner", "Egyéb"] },
    { id: "details", type: "text", label: "Részletek", required: true, maxLength: 120, condition: { fieldId: "topics", equals: "Egyéb" } }
  );
  const normalized = normalizeFormDefinition(input);
  assert.equal(normalized.ok, true);
  const shown = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "Szia", topics: ["Egyéb"], details: "Részletes kérés" }, consentAccepted: true
  });
  assert.equal(shown.ok, true);
  const hidden = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "Szia", topics: ["Partner"], details: "Rejtett" }, consentAccepted: true
  });
  assert.deepEqual({ ok: hidden.ok, code: hidden.code, fieldId: hidden.fieldId }, { ok: false, code: "HIDDEN_FORM_FIELD_SUBMITTED", fieldId: "details" });
  const omittedOptional = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "Szia" }, consentAccepted: true
  });
  assert.equal(omittedOptional.ok, true, "an unselected optional group leaves its conditional target hidden");
});

test("conditional Forms fields evaluate the same normalized choice value that submission validation stores", () => {
  const input = validDefinition(); input.schemaVersion = 6;
  input.fields.push(
    { id: "topics", type: "checkbox_group", label: "Érdeklődési kör", required: false, options: ["Partner", "Egyéb"] },
    { id: "details", type: "text", label: "Részletek", required: true, condition: { fieldId: "topics", equals: "Egyéb" } }
  );
  const normalized = normalizeFormDefinition(input);
  assert.equal(normalized.ok, true);
  const result = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "Szia", topics: [" Egyéb "], details: "Részletes kérés" },
    consentAccepted: true
  });
  assert.equal(result.ok, true, "a conditional check must use the trimmed checkbox-group option value");
  assert.deepEqual(result.value.values.topics, ["Egyéb"]);
  assert.equal(result.value.values.details, "Részletes kérés");

  const singleChoice = validDefinition(); singleChoice.schemaVersion = 2;
  singleChoice.fields.push({ id: "details", type: "text", label: "Részletek", required: true,
    condition: { fieldId: "topic", equals: "Egyéb" } });
  const normalizedSingleChoice = normalizeFormDefinition(singleChoice);
  assert.equal(normalizedSingleChoice.ok, true);
  const singleChoiceResult = normalizeFormSubmission(normalizedSingleChoice.value, {
    values: { email: "creator@example.com", message: "Szia", topic: " Egyéb ", details: "Részletes kérés" },
    consentAccepted: true
  });
  assert.equal(singleChoiceResult.ok, true, "select/radio conditions use the trimmed value accepted by field validation");
  assert.equal(singleChoiceResult.value.values.topic, "Egyéb");
  assert.equal(singleChoiceResult.value.values.details, "Részletes kérés");
});

test("conditional Forms v2 fields preserve v1 and validate choice/checkbox sources", () => {
  const v1 = validDefinition();
  assert.equal(normalizeFormDefinition(v1).ok, true, "existing v1 forms keep their schema and behavior");
  const v1WithCondition = structuredClone(v1);
  v1WithCondition.fields.push({ id: "details", type: "text", label: "Részletek", required: false, condition: { fieldId: "topic", equals: "Egyéb" } });
  assert.equal(normalizeFormDefinition(v1WithCondition).code, "INVALID_FORM_FIELD_CONDITION",
    "conditional fields are opt-in to the v2 contract");

  const input = validDefinition();
  input.schemaVersion = 2;
  input.fields.push(
    { id: "details", type: "text", label: "Részletek", required: true, maxLength: 120, condition: { fieldId: "topic", equals: "Egyéb" } },
    { id: "callback", type: "text", label: "Visszahívás részletei", required: true, maxLength: 120, condition: { fieldId: "updates", equals: true } }
  );
  const normalized = normalizeFormDefinition(input);
  assert.equal(normalized.ok, true);
  assert.equal(normalized.value.schemaVersion, 2);
  assert.deepEqual(normalized.value.fields.slice(-2).map(field => field.condition), [
    { fieldId: "topic", equals: "Egyéb" }, { fieldId: "updates", equals: true }
  ]);

  const invalid = [];
  const unknownSource = structuredClone(input); unknownSource.fields.at(-2).condition.fieldId = "missing"; invalid.push(unknownSource);
  const selfSource = structuredClone(input); selfSource.fields.at(-2).condition.fieldId = "details"; invalid.push(selfSource);
  const invalidChoice = structuredClone(input); invalidChoice.fields.at(-2).condition.equals = "Nincs ilyen választás"; invalid.push(invalidChoice);
  const wrongCheckboxValue = structuredClone(input); wrongCheckboxValue.fields.at(-1).condition.equals = "true"; invalid.push(wrongCheckboxValue);
  const nonChoiceSource = structuredClone(input); nonChoiceSource.fields.at(-2).condition.fieldId = "email"; invalid.push(nonChoiceSource);
  const chainedSource = structuredClone(input);
  chainedSource.fields.at(-1).condition.fieldId = "details";
  chainedSource.fields.at(-1).condition.equals = "nyitott";
  invalid.push(chainedSource);
  for (const value of invalid) assert.equal(normalizeFormDefinition(value).ok, false);
});

test("conditional values skip hidden required fields, accept visible values, and reject forged hidden input", () => {
  const input = validDefinition();
  input.schemaVersion = 2;
  input.fields.push(
    { id: "details", type: "text", label: "Részletek", required: true, condition: { fieldId: "topic", equals: "Egyéb" } },
    { id: "callback", type: "text", label: "Visszahívás részletei", required: true, condition: { fieldId: "updates", equals: true } }
  );
  const normalized = normalizeFormDefinition(input);
  assert.equal(normalized.ok, true);
  const hidden = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "Szia", topic: "Együttműködés", updates: false }, consentAccepted: true
  });
  assert.equal(hidden.ok, true, "hidden required fields do not block the submission");
  assert.equal(Object.hasOwn(hidden.value.values, "details"), false);
  assert.equal(Object.hasOwn(hidden.value.values, "callback"), false);

  const visible = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "Szia", topic: "Egyéb", details: "Bővebben", updates: true, callback: "Este" }, consentAccepted: true
  });
  assert.equal(visible.ok, true);
  assert.equal(visible.value.values.details, "Bővebben");
  assert.equal(visible.value.values.callback, "Este");

  for (const hiddenValue of ["", "hamisított", false]) {
    const forged = normalizeFormSubmission(normalized.value, {
      values: { email: "creator@example.com", message: "Szia", topic: "Együttműködés", details: hiddenValue }, consentAccepted: true
    });
    assert.equal(forged.ok, false);
    assert.equal(forged.code, "HIDDEN_FORM_FIELD_SUBMITTED");
    assert.equal(forged.fieldId, "details");
  }

  const uncheckedDefinition = structuredClone(input);
  uncheckedDefinition.fields.at(-1).condition.equals = false;
  const normalizedUnchecked = normalizeFormDefinition(uncheckedDefinition);
  assert.equal(normalizedUnchecked.ok, true);
  const uncheckedOmitted = normalizeFormSubmission(normalizedUnchecked.value, {
    values: { email: "creator@example.com", message: "Szia", topic: "Együttműködés", callback: "Elérhető vagyok" }, consentAccepted: true
  });
  assert.equal(uncheckedOmitted.ok, true, "an omitted optional checkbox is treated as unchecked for visibility");
  assert.equal(uncheckedOmitted.value.values.callback, "Elérhető vagyok");
});

test("consent wording and a bounded retention period are required in the schema", () => {
  for (const mutate of [
    value => { value.consent.text = " "; },
    value => { value.consent.version = " "; },
    value => { value.consent.privacyUrl = "javascript:alert(1)"; },
    value => { value.retentionDays = 366; }
  ]) {
    const value = validDefinition();
    mutate(value);
    assert.equal(normalizeFormDefinition(value).ok, false);
  }
});

test("privacy notice URLs must be clean HTTPS links while draft forms may omit one", () => {
  const allowed = validDefinition();
  allowed.consent.privacyUrl = "https://creator.test/privacy?lang=hu";
  const normalized = normalizeFormDefinition(allowed);
  assert.equal(normalized.ok, true);
  assert.equal(normalized.value.consent.privacyUrl, allowed.consent.privacyUrl);

  for (const privacyUrl of [
    "http://creator.test/privacy",
    "https://user:password@creator.test/privacy",
    "https://creator.test/privacy#section",
    "//creator.test/privacy",
    "javascript:alert(1)",
    "https://"
  ]) {
    const invalid = validDefinition();
    invalid.consent.privacyUrl = privacyUrl;
    assert.equal(normalizeFormDefinition(invalid).ok, false, `${privacyUrl} must not be accepted`);
  }

  const draftWithoutNotice = normalizeFormDefinition(validDefinition());
  assert.equal(draftWithoutNotice.ok, true, "a draft can be saved before the privacy page is published");
  assert.equal(Object.hasOwn(draftWithoutNotice.value.consent, "privacyUrl"), false);
});

test("valid submissions are allowlisted, normalized, and capture explicit consent", () => {
  const result = normalizeFormSubmission(definition(), {
    values: { email: "  creator@example.com ", message: "  Szia!  ", topic: "Egyéb", updates: false },
    consentAccepted: true
  });
  assert.deepEqual(result, {
    ok: true,
    value: { values: { email: "creator@example.com", message: "Szia!", topic: "Egyéb", updates: false }, consentAccepted: true, spam: false }
  });
});

test("consent, required values, field types, formats, options, and unknown keys are validated", () => {
  const cases = [
    [{ values: { email: "creator@example.com", message: "Szia" } }, "FORM_CONSENT_REQUIRED"],
    [{ values: { email: "creator@example.com", message: " " }, consentAccepted: true }, "FORM_FIELD_REQUIRED"],
    [{ values: { email: "not-an-email", message: "Szia" }, consentAccepted: true }, "INVALID_FORM_EMAIL"],
    [{ values: { email: "creator@example.com", message: "Szia", topic: "Unknown" }, consentAccepted: true }, "INVALID_FORM_OPTION"],
    [{ values: { email: "creator@example.com", message: "Szia", surprise: "x" }, consentAccepted: true }, "UNKNOWN_FORM_FIELD"],
    [{ values: { email: "creator@example.com", message: "Szia", updates: "yes" }, consentAccepted: true }, "INVALID_FORM_FIELD_VALUE"]
  ];
  for (const [payload, code] of cases) {
    const result = normalizeFormSubmission(definition(), payload);
    assert.equal(result.ok, false);
    assert.equal(result.code, code);
  }
});

test("email values enforce address length, dot-atom, and DNS label boundaries", () => {
  const current = definition();
  current.fields[0].maxLength = 4_000;
  const valid = normalizeFormSubmission(current, {
    values: { email: "creator+clips@example.com", message: "Szia" }, consentAccepted: true
  });
  assert.equal(valid.ok, true);

  const tooLong = `${"a".repeat(64)}@${"a".repeat(63)}.${"b".repeat(63)}.${"c".repeat(59)}.de`;
  assert.equal(tooLong.length, 255);
  for (const email of [
    tooLong,
    ".creator@example.com",
    "creator.@example.com",
    "creator..name@example.com",
    "creator@-example.com",
    "creator@example-.com",
    "creator@example..com",
    "creator@localhost"
  ]) {
    const result = normalizeFormSubmission(current, {
      values: { email, message: "Szia" }, consentAccepted: true
    });
    assert.equal(result.ok, false, `invalid address accepted: ${email}`);
    assert.equal(result.code, email.length > 254 ? "FORM_FIELD_TOO_LONG" : "INVALID_FORM_EMAIL");
  }
});

test("required checkboxes must be checked; an absent optional checkbox remains absent", () => {
  const requiredCheckbox = definition();
  requiredCheckbox.fields[3].required = true;
  const rejected = normalizeFormSubmission(requiredCheckbox, {
    values: { email: "creator@example.com", message: "Szia", updates: false },
    consentAccepted: true
  });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.code, "FORM_FIELD_REQUIRED");
  assert.equal(rejected.fieldId, "updates");

  const optional = normalizeFormSubmission(definition(), {
    values: { email: "creator@example.com", message: "Szia" },
    consentAccepted: true
  });
  assert.equal(optional.ok, true);
  assert.equal(Object.hasOwn(optional.value.values, "updates"), false);
});

test("honeypot signals spam without persisting its value or changing the truthful result", () => {
  const result = normalizeFormSubmission(definition(), {
    values: { email: "robot@example.com", message: "Request" },
    consentAccepted: true,
    website: "https://bot.invalid"
  });
  assert.equal(result.ok, true);
  assert.equal(result.value.spam, true);
  assert.equal(Object.hasOwn(result.value, "website"), false);
});


test("radio submissions stay within options and date fields require a real ISO calendar date", () => {
  const input = validDefinition();
  input.fields.push(
    { id: "contact", type: "radio", label: "Kapcsolat módja", required: true, options: ["E-mail", "Telefon"] },
    { id: "event-date", type: "date", label: "Időpont", required: true }
  );
  const normalized = normalizeFormDefinition(input);
  assert.equal(normalized.ok, true);
  const result = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "Szia", contact: "Telefon", "event-date": "2024-02-29" },
    consentAccepted: true
  });
  assert.equal(result.ok, true);
  assert.equal(result.value.values.contact, "Telefon");
  assert.equal(result.value.values["event-date"], "2024-02-29");
  for (const [id, value, code] of [
    ["contact", "Fax", "INVALID_FORM_OPTION"],
    ["event-date", "2025-02-29", "INVALID_FORM_DATE"],
    ["event-date", "2024-2-09", "INVALID_FORM_DATE"],
    ["event-date", "0000-12-31", "INVALID_FORM_DATE"]
  ]) {
    const rejected = normalizeFormSubmission(normalized.value, {
      values: { email: "creator@example.com", message: "Szia", contact: "Telefon", "event-date": "2024-03-01", [id]: value },
      consentAccepted: true
    });
    assert.equal(rejected.ok, false);
    assert.equal(rejected.code, code);
    assert.equal(rejected.fieldId, id);
  }
});


test("Forms v7 datetime fields preserve local wall time and validate calendar and clock bounds server-side", () => {
  const legacy = validDefinition();
  legacy.fields.push({ id: "meeting", type: "datetime", label: "Időpont", required: true });
  assert.equal(normalizeFormDefinition(legacy).code, "FORM_DATETIME_SCHEMA_VERSION_REQUIRED");

  const input = structuredClone(legacy);
  input.schemaVersion = 7;
  const normalized = normalizeFormDefinition(input);
  assert.equal(normalized.ok, true);
  assert.equal(normalized.value.schemaVersion, 7);
  const valid = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "Szia", meeting: "2024-02-29T23:59" }, consentAccepted: true
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.value.values.meeting, "2024-02-29T23:59", "local wall time is kept as entered without UTC conversion");

  const required = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "Szia" }, consentAccepted: true
  });
  assert.deepEqual({ ok: required.ok, code: required.code, fieldId: required.fieldId }, {
    ok: false, code: "FORM_FIELD_REQUIRED", fieldId: "meeting"
  });
  for (const value of ["2025-02-29T12:30", "2024-02-29T24:00", "2024-02-29T12:60", "2024-02-29T12:30Z", "2024-02-29 12:30", "2024-2-09T12:30"]) {
    const rejected = normalizeFormSubmission(normalized.value, {
      values: { email: "creator@example.com", message: "Szia", meeting: value }, consentAccepted: true
    });
    assert.equal(rejected.ok, false, `invalid local date-time accepted: ${value}`);
    assert.equal(rejected.code, "INVALID_FORM_DATETIME");
    assert.equal(rejected.fieldId, "meeting");
  }
});

test("URL fields accept safe absolute HTTP(S) values and reject non-web or credentialed URLs", () => {
  const input = validDefinition();
  input.fields.push({ id: "website", type: "url", label: "Weboldal", required: false, maxLength: 2_048 });
  const normalized = normalizeFormDefinition(input);
  assert.equal(normalized.ok, true);
  const tooLongDefinition = validDefinition();
  tooLongDefinition.fields.push({ id: "website", type: "url", label: "Weboldal", required: false, maxLength: 2_049 });
  assert.equal(normalizeFormDefinition(tooLongDefinition).code, "INVALID_FORM_FIELD_LENGTH",
    "URL length limits cannot exceed the platform's 2048-character URL contract");
  const accepted = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "Szia", website: "https://creator.test/portfolio?clip=1" },
    consentAccepted: true
  });
  assert.equal(accepted.ok, true);
  assert.equal(accepted.value.values.website, "https://creator.test/portfolio?clip=1");
  const oversized = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "Szia", website: `https://creator.test/${"a".repeat(2_048)}` }, consentAccepted: true
  });
  assert.equal(oversized.ok, false);
  assert.equal(oversized.code, "FORM_FIELD_TOO_LONG");
  for (const website of ["javascript:alert(1)", "data:text/html,hi", "ftp://creator.test/file", "//creator.test/path", "https://user:pass@creator.test", "https://"]) {
    const rejected = normalizeFormSubmission(normalized.value, {
      values: { email: "creator@example.com", message: "Szia", website }, consentAccepted: true
    });
    assert.equal(rejected.ok, false, website);
    assert.equal(rejected.code, "INVALID_FORM_URL", website);
    assert.equal(rejected.fieldId, "website");
  }
});

test("telephone fields accept bounded international formatting and reject malformed values", () => {
  const input = validDefinition();
  input.fields.push({ id: "phone", type: "tel", label: "Telefonszám", required: false, maxLength: 40 });
  const normalized = normalizeFormDefinition(input);
  assert.equal(normalized.ok, true);
  const tooLongDefinition = validDefinition();
  tooLongDefinition.fields.push({ id: "phone", type: "tel", label: "Telefonszám", required: false, maxLength: 41 });
  assert.equal(normalizeFormDefinition(tooLongDefinition).code, "INVALID_FORM_FIELD_LENGTH");

  const accepted = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "Szia", phone: " +36 (30) 123-4567 " },
    consentAccepted: true
  });
  assert.equal(accepted.ok, true);
  assert.equal(accepted.value.values.phone, "+36 (30) 123-4567");
  const oversized = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "Szia", phone: `+${"1".repeat(40)}` },
    consentAccepted: true
  });
  assert.equal(oversized.ok, false);
  assert.equal(oversized.code, "FORM_FIELD_TOO_LONG");
  for (const phone of ["555-CALL", "++36301234567", "+36) (30", "---"]) {
    const rejected = normalizeFormSubmission(normalized.value, {
      values: { email: "creator@example.com", message: "Szia", phone },
      consentAccepted: true
    });
    assert.equal(rejected.ok, false, phone);
    assert.equal(rejected.code, "INVALID_FORM_PHONE", phone);
    assert.equal(rejected.fieldId, "phone");
  }
});

test("number fields accept finite bounded numeric values and reject malformed or unsafe values", () => {
  const input = validDefinition();
  input.fields.push({ id: "viewers", type: "number", label: "Nézőszám", required: false });
  const normalized = normalizeFormDefinition(input);
  assert.equal(normalized.ok, true);
  const invalidDefinition = validDefinition();
  invalidDefinition.fields.push({ id: "viewers", type: "number", label: "Nézőszám", required: false, maxLength: 12 });
  assert.equal(normalizeFormDefinition(invalidDefinition).code, "INVALID_FORM_FIELD_LENGTH", "numbers use a numeric bound instead of a character limit");
  const accepted = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "Szia", viewers: "1.25e2" }, consentAccepted: true
  });
  assert.equal(accepted.ok, true);
  assert.equal(accepted.value.values.viewers, 125);
  assert.equal(typeof accepted.value.values.viewers, "number");
  const zero = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "Szia", viewers: 0 }, consentAccepted: true
  });
  assert.equal(zero.ok, true);
  assert.equal(zero.value.values.viewers, 0);
  const emptyOptional = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "Szia", viewers: "" }, consentAccepted: true
  });
  assert.equal(emptyOptional.ok, true);
  assert.equal(Object.hasOwn(emptyOptional.value.values, "viewers"), false, "empty optional numeric fields are omitted, not coerced to zero");
  for (const value of ["", "0x10", "Infinity", "1e999", "1".repeat(65), 1_000_000_000_001, Number.NaN]) {
    if (value === "") continue; // Empty optional fields are omitted by the shared submission contract.
    const rejected = normalizeFormSubmission(normalized.value, {
      values: { email: "creator@example.com", message: "Szia", viewers: value }, consentAccepted: true
    });
    assert.equal(rejected.ok, false, String(value));
    assert.equal(rejected.code, "INVALID_FORM_NUMBER", String(value));
    assert.equal(rejected.fieldId, "viewers");
  }
  const required = structuredClone(normalized.value);
  required.fields.at(-1).required = true;
  const missing = normalizeFormSubmission(required, {
    values: { email: "creator@example.com", message: "Szia" }, consentAccepted: true
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.code, "FORM_FIELD_REQUIRED");
  assert.equal(missing.fieldId, "viewers");
});

test("number field min/max use schema v4 and are enforced again by the server", () => {
  const input = validDefinition();
  input.schemaVersion = 4;
  input.fields.push({ id: "viewers", type: "number", label: "Nézőszám", required: false, min: 1.5, max: 250 });
  const normalized = normalizeFormDefinition(input);
  assert.equal(normalized.ok, true);
  assert.deepEqual({ min: normalized.value.fields.at(-1).min, max: normalized.value.fields.at(-1).max }, { min: 1.5, max: 250 });

  for (const [value, code] of [[1.49, "FORM_NUMBER_OUT_OF_RANGE"], [250.01, "FORM_NUMBER_OUT_OF_RANGE"], ["nope", "INVALID_FORM_NUMBER"]]) {
    const result = normalizeFormSubmission(normalized.value, {
      values: { email: "creator@example.com", message: "Szia", viewers: value }, consentAccepted: true
    });
    assert.equal(result.ok, false, String(value));
    assert.equal(result.code, code, String(value));
    assert.equal(result.fieldId, "viewers");
  }

  const backwardsCompatibility = validDefinition();
  backwardsCompatibility.fields.push({ id: "viewers", type: "number", label: "Nézőszám", required: false });
  assert.equal(normalizeFormDefinition(backwardsCompatibility).ok, true, "unbounded legacy number fields stay valid");
  backwardsCompatibility.fields.at(-1).min = 1;
  assert.equal(normalizeFormDefinition(backwardsCompatibility).code, "FORM_NUMBER_SCHEMA_VERSION_REQUIRED");

  const invalidBounds = structuredClone(input);
  invalidBounds.fields.at(-1).min = 251;
  assert.equal(normalizeFormDefinition(invalidBounds).code, "INVALID_FORM_FIELD_RANGE");
  const nonFiniteBound = structuredClone(input);
  nonFiniteBound.fields.at(-1).max = Number.POSITIVE_INFINITY;
  assert.equal(normalizeFormDefinition(nonFiniteBound).code, "INVALID_FORM_FIELD_RANGE");

  const newerSchema = structuredClone(input);
  newerSchema.schemaVersion = 5;
  assert.equal(normalizeFormDefinition(newerSchema).ok, true,
    "a newer Forms version retains the existing v4 numeric-bound contract");
});

test("slider fields enforce a versioned finite range and normalize only in-range step-aligned values", () => {
  const input = validDefinition();
  input.schemaVersion = 3;
  input.fields.push({ id: "intensity", type: "slider", label: "Intenzitás", required: true, min: -1, max: 1, step: 0.25 });
  const normalized = normalizeFormDefinition(input);
  assert.equal(normalized.ok, true);
  assert.deepEqual(normalized.value.fields.at(-1), {
    id: "intensity", type: "slider", label: "Intenzitás", required: true, min: -1, max: 1, step: 0.25
  });

  for (const [value, expected] of [["-1", -1], ["0.5", 0.5], [1, 1]]) {
    const accepted = normalizeFormSubmission(normalized.value, {
      values: { email: "creator@example.com", message: "Szia", intensity: value }, consentAccepted: true
    });
    assert.equal(accepted.ok, true, String(value));
    assert.equal(accepted.value.values.intensity, expected);
    assert.equal(typeof accepted.value.values.intensity, "number");
  }

  for (const [value, code] of [["1.25", "FORM_SLIDER_OUT_OF_RANGE"], ["0.3", "FORM_SLIDER_INVALID_STEP"]]) {
    const rejected = normalizeFormSubmission(normalized.value, {
      values: { email: "creator@example.com", message: "Szia", intensity: value }, consentAccepted: true
    });
    assert.equal(rejected.ok, false, value);
    assert.equal(rejected.code, code, value);
    assert.equal(rejected.fieldId, "intensity");
  }

  const missing = normalizeFormSubmission(normalized.value, {
    values: { email: "creator@example.com", message: "Szia" }, consentAccepted: true
  });
  assert.equal(missing.code, "FORM_FIELD_REQUIRED");
  assert.equal(missing.fieldId, "intensity");

  const invalidDefinitions = [
    value => { value.fields.push({ id: "intensity", type: "slider", label: "Intenzitás", required: false, min: 0, max: 10, step: 0 }); },
    value => { value.fields.push({ id: "intensity", type: "slider", label: "Intenzitás", required: false, min: 10, max: 10, step: 1 }); },
    value => { value.fields.push({ id: "intensity", type: "slider", label: "Intenzitás", required: false, min: 0, max: 10, step: 3 }); },
    value => { value.fields.push({ id: "intensity", type: "slider", label: "Intenzitás", required: false, min: 0, max: 1_000_001, step: 1 }); },
    value => { value.fields.push({ id: "intensity", type: "slider", label: "Intenzitás", required: false, min: 0, max: 10, step: 1, maxLength: 12 }); },
    value => { value.fields.push({ id: "other", type: "text", label: "Másik mező", required: false, maxLength: 120, min: 0 }); }
  ];
  for (const mutate of invalidDefinitions) {
    const invalid = validDefinition(); invalid.schemaVersion = 3; mutate(invalid);
    assert.equal(normalizeFormDefinition(invalid).ok, false);
  }
  const oldVersion = validDefinition();
  oldVersion.fields.push({ id: "intensity", type: "slider", label: "Intenzitás", required: false, min: 0, max: 10, step: 1 });
  assert.equal(normalizeFormDefinition(oldVersion).code, "FORM_SLIDER_SCHEMA_VERSION_REQUIRED");
});

test("radio and date definitions reject irrelevant limits and option metadata", () => {
  for (const mutate of [
    value => { value.fields.push({ id: "contact", type: "radio", label: "Kapcsolat", required: false, options: ["A"], maxLength: 12 }); },
    value => { value.fields.push({ id: "event-date", type: "date", label: "Dátum", required: false, maxLength: 12 }); },
    value => { value.fields.push({ id: "event-date", type: "date", label: "Dátum", required: false, options: ["A"] }); }
  ]) {
    const value = validDefinition(); mutate(value);
    assert.equal(normalizeFormDefinition(value).ok, false);
  }
});

const multipleConditionsDefinition=()=>({...validDefinition(),schemaVersion:MULTIPLE_FORM_CONDITIONS_SCHEMA_VERSION,fields:[
  {id:"details",type:"textarea",label:"Részletek",required:true,maxLength:500,conditionGroup:{mode:"all",rules:[{fieldId:"topic",equals:"A"},{fieldId:"agree",equals:true},{fieldId:"interests",equals:"B"}]}},
  {id:"attachment",type:"file",label:"Csatolmány",required:false,conditionGroup:{mode:"any",rules:[{fieldId:"topic",equals:"A"},{fieldId:"interests",equals:"B"}]}},
  {id:"topic",type:"select",label:"Téma",required:false,options:["A","B"],defaultValue:"B"},
  {id:"agree",type:"checkbox",label:"Jelölés",required:false,defaultValue:false},
  {id:"interests",type:"checkbox_group",label:"Érdeklődés",required:false,options:["A","B"],defaultValue:["A"]},
  {id:"legacy",type:"text",label:"Régi feltétel",required:false,condition:{fieldId:"agree",equals:true}}
]});

test("v13 supports bounded typed ALL and ANY without changing v2–v12 descriptors or field order",()=>{
  const raw=multipleConditionsDefinition();
  assert.equal(normalizeFormDefinition({...raw,schemaVersion:12}).code,"FORM_MULTIPLE_CONDITIONS_SCHEMA_VERSION_REQUIRED");
  for(const fields of [raw.fields,[...raw.fields].reverse()]){
    const result=normalizeFormDefinition({...raw,fields});assert.equal(result.ok,true);
    const def=result.value;
    assert.deepEqual(def.fields.find(f=>f.id==="legacy").condition,{fieldId:"agree",equals:true});
    const submit=values=>normalizeFormSubmission(def,{values,consentAccepted:true});
    assert.equal(submit({}).ok,true,"omitted sources evaluate explicit defaults; hidden required targets skipped");
    assert.equal(submit({topic:" A ",agree:true,interests:[" B "]}).code,"FORM_FIELD_REQUIRED");
    const visible=submit({topic:" A ",agree:true,interests:[" B "],details:"Előnézet"});
    assert.equal(visible.ok,true);assert.equal(visible.value.values.details,"Előnézet");
    assert.equal(submit({topic:"A",agree:false,interests:["B"],details:"forged"}).code,"HIDDEN_FORM_FIELD_SUBMITTED");
    assert.equal(submit({topic:"B",agree:true,interests:["A"],details:"forged"}).code,"HIDDEN_FORM_FIELD_SUBMITTED");
    const uploadId="10000000-0000-4000-8000-000000000001",ref={fieldId:"attachment",uploadId,uploadToken:"a".repeat(32)};
    for(const values of [{},{attachment:[uploadId]}])assert.equal(normalizeFormSubmission(def,{values,consentAccepted:true,uploads:[ref]}).code,"HIDDEN_FORM_FIELD_SUBMITTED","a hidden upload ID or token alone cannot reach attachment lookup");
    assert.equal(normalizeFormSubmission(def,{values:{topic:"A",attachment:[uploadId]},consentAccepted:true,uploads:[ref]}).ok,true,"ANY matches its first rule");
    assert.equal(normalizeFormSubmission(def,{values:{interests:[" B "],attachment:[uploadId]},consentAccepted:true,uploads:[ref]}).ok,true,"ANY matches its second rule");
    assert.equal(normalizeFormSubmission(def,{values:{attachment:[uploadId]},consentAccepted:true},{allowStoredFileIds:true}).code,"HIDDEN_FORM_FIELD_SUBMITTED");
  }
});

test("v13 rejects malformed, mixed, duplicate, stale and chained condition groups regardless of order",()=>{
  const cases=[
    [f=>f[0].conditionGroup.mode="xor","INVALID_FORM_FIELD_CONDITION_GROUP"],
    [f=>f[0].conditionGroup.rules=[],"INVALID_FORM_FIELD_CONDITION_GROUP"],
    [f=>f[0].conditionGroup.rules.push(...f[0].conditionGroup.rules),"INVALID_FORM_FIELD_CONDITION_GROUP"],
    [f=>f[0].condition={fieldId:"topic",equals:"A"},"INVALID_FORM_FIELD_CONDITION_GROUP"],
    [f=>f[0].conditionGroup.action="https://bad.test","INVALID_FORM_FIELD_CONDITION_GROUP"],
    [f=>f[0].conditionGroup.rules[1].equals="true","INVALID_FORM_CONDITION_VALUE"],
    [f=>f[0].conditionGroup.rules[2].equals="not-an-option","INVALID_FORM_CONDITION_VALUE"],
    [f=>f[0].conditionGroup.rules[1].fieldId="foreign-form-field","INVALID_FORM_CONDITION_SOURCE"],
    [f=>f[0].conditionGroup.rules[1].fieldId="attachment","INVALID_FORM_CONDITION_SOURCE"],
    [f=>f[0].conditionGroup.rules[1]={...f[0].conditionGroup.rules[0]},"DUPLICATE_FORM_CONDITION_RULE"],
    [f=>f[2].condition={fieldId:"agree",equals:true},"INVALID_FORM_CONDITION_SOURCE"],
    [f=>f[0].conditionGroup.rules[0].predicate="eval()","INVALID_FORM_FIELD_CONDITION"]
  ];
  for(const [mutate,code] of cases){const def=multipleConditionsDefinition();mutate(def.fields);assert.equal(normalizeFormDefinition(def).code,code);assert.equal(normalizeFormDefinition({...def,fields:[...def.fields].reverse()}).code,code);}
  const def=multipleConditionsDefinition();def.fields[0].conditionGroup={mode:"all",rules:[{fieldId:"interests",equals:"A"},{fieldId:"interests",equals:"B"}]};
  const normalized=normalizeFormDefinition(def);assert.equal(normalized.ok,true,"distinct same-source options are valid typed rules");
  assert.equal(normalizeFormSubmission(normalized.value,{values:{interests:["A","B"]},consentAccepted:true}).code,"FORM_FIELD_REQUIRED");
});

test("v14 choice negation is explicit and fail-closed on missing, foreign, malformed or duplicate choices",()=>{
  const raw={...multipleConditionsDefinition(),schemaVersion:14,fields:[
    {id:"target",type:"text",label:"Érvényes eltérő választás",required:true,condition:{fieldId:"topic",equals:"A",operator:"not_equals"}},
    {id:"attachment",type:"file",label:"Fájl",required:false,conditionGroup:{mode:"all",rules:[{fieldId:"topic",equals:"A",operator:"not_equals"},{fieldId:"checked",equals:"D",operator:"not_equals"}]}},
    {id:"topic",type:"radio",label:"Téma",required:false,options:["A","B","C"]},
    {id:"checked",type:"checkbox_group",label:"Válaszok",required:false,options:["C","D"]},
    {id:"flag",type:"checkbox",label:"Jelölés",required:false},
    {id:"legacy",type:"text",label:"Régi",required:false,condition:{fieldId:"flag",equals:false}}
  ]};
  assert.equal(normalizeFormDefinition({...raw,schemaVersion:13}).code,"FORM_NEGATED_CONDITIONS_SCHEMA_VERSION_REQUIRED");
  for(const fields of [raw.fields,[...raw.fields].reverse()]){
    const normalized=normalizeFormDefinition({...raw,fields});assert.equal(normalized.ok,true);
    const def=normalized.value;
    assert.deepEqual(def.fields.find(f=>f.id==="target").condition,raw.fields[0].condition);
    assert.deepEqual(def.fields.find(f=>f.id==="attachment").conditionGroup,raw.fields[1].conditionGroup);
    assert.deepEqual(def.fields.find(f=>f.id==="legacy").condition,raw.fields.at(-1).condition);
    const submit=(values,uploads=[])=>normalizeFormSubmission(def,{values,uploads,consentAccepted:true});
    assert.equal(submit({}).ok,true,"absent single-choice source never becomes a negative match");
    assert.equal(submit({topic:""}).ok,true,"blank optional single-choice source hides the target");
    assert.equal(submit({topic:"A",target:"forged"}).ok,false);
    assert.equal(submit({topic:"B"}).code,"FORM_FIELD_REQUIRED");
    assert.equal(submit({topic:" B ",target:"visible"}).ok,true);
    for(const topic of ["unknown",42,["B"],null,""]){
      assert.equal(submit({topic,target:"forged"}).ok,false,JSON.stringify(topic));
    }
    const uploadId="10000000-0000-4000-8000-000000000001",ref={fieldId:"attachment",uploadId,uploadToken:"a".repeat(32)};
    for(const checked of [["D"],["C","C"],["unknown"],"C",null]){
      assert.equal(submit({topic:"B",target:"valid",checked,attachment:[uploadId]},[ref]).ok,false);
    }
    for(const checked of [[],[" C "],undefined]){
      const values={topic:"B",target:"valid",attachment:[uploadId],...(checked===undefined?{}:{checked})};
      assert.equal(submit(values,[ref]).ok,true,"an empty optional group is a real absence of the excluded choice");
    }
  }
  for(const [mutate,code] of [
    [v=>v.fields[0].condition.operator="equals","INVALID_FORM_CONDITION_OPERATOR"],
    [v=>v.fields[0].condition.operator="eval()","INVALID_FORM_CONDITION_OPERATOR"],
    [v=>v.fields[0].condition={fieldId:"flag",equals:true,operator:"not_equals"},"INVALID_FORM_CONDITION_OPERATOR"],
    [v=>v.fields[0].condition.equals="stale","INVALID_FORM_CONDITION_VALUE"],
    [v=>v.fields[1].conditionGroup.rules.push({...v.fields[1].conditionGroup.rules[0]}),"DUPLICATE_FORM_CONDITION_RULE"]
  ]){
    const value=structuredClone(raw);mutate(value);assert.equal(normalizeFormDefinition(value).code,code);
  }
  const both=structuredClone(raw);both.fields[1].conditionGroup.rules[0]={fieldId:"checked",equals:"D"};
  // Positive and negative predicates over the same choice are distinct rules.
  assert.equal(normalizeFormDefinition(both).ok,true);
  const requiredGroup=structuredClone(raw);requiredGroup.fields.find(f=>f.id==="checked").required=true;
  const required=normalizeFormDefinition(requiredGroup);assert.equal(required.ok,true);
  const requiredValues={topic:"B",target:"valid",checked:[]};
  assert.equal(normalizeFormSubmission(required.value,{values:requiredValues,consentAccepted:true}).code,"FORM_FIELD_REQUIRED");
});
