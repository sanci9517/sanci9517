import {MULTIPLE_FORM_CONDITIONS_SCHEMA_VERSION,NEGATED_FORM_CONDITIONS_SCHEMA_VERSION,canNegateFormCondition,MAX_FORM_CONDITION_RULES,getFormConditionError,hasFormCondition,formConditionRules,validFormConditionSource as validConditionSource,validFormConditionValue as validConditionValue,formFieldDependsOn,clearFormFieldCondition,remapFormFieldConditions,evaluateFormFieldVisibility} from "../core/form-conditions.js?v=20261222-res013-font-registry-v2";
export {getFormConditionError};
const FIELD_TYPES = Object.freeze([
  ["text", "Rövid szöveg"], ["email", "E-mail"], ["tel", "Telefonszám"], ["url", "Webcím"], ["number", "Szám"], ["textarea", "Hosszú szöveg"],
  ["select", "Legördülő választás"], ["radio", "Választógombok"], ["checkbox_group", "Több válasz (jelölőnégyzetek)"], ["date", "Dátum"], ["datetime", "Dátum és idő"], ["checkbox", "Jelölőnégyzet"], ["slider", "Csúszka"], ["file", "Fájl csatolása"]
]);
// Real palette actions are scoped to a canonical Form draft. They never create Page Model field nodes.
export const FORM_PALETTE_TYPES = Object.freeze(["input", "textarea", "checkbox", "radio", "select", "slider", "file", "submit"]);
const FORM_PALETTE_LABELS = Object.freeze({input: "Rövid szöveg", textarea: "Hosszú szöveg", checkbox: "Jelölőnégyzet", radio: "Választógombok", select: "Legördülő választás", slider: "Csúszka", file: "Fájl csatolása", submit: "Küldés gomb"});
const conditionChoices = source => source?.type === "checkbox" ? [["true", "Bejelölve"], ["false", "Nincs bejelölve"]] :
  (source?.options || []).map(value => [value, value]);
const ruleOperator = rule => rule?.operator === "not_equals" ? "not_equals" : "equals";
const conditionOperators = source => canNegateFormCondition(source) ? ["equals","not_equals"] : ["equals"];
const operatorLabel = (source,operator) => source?.type === "checkbox_group"
  ? (operator === "not_equals" ? "Nem szerepel a kiválasztottak között" : "Szerepel a kiválasztottak között")
  : (operator === "not_equals" ? "Nem egyenlő" : "Egyenlő");
const makeConditionRule = (source,value,operator="equals") => ({fieldId:source.id,equals:source.type==="checkbox"?value==="true":value,...(operator==="not_equals"&&canNegateFormCondition(source)?{operator}:{})});
const FORM_HISTORY_PROPERTIES = Object.freeze({ schemaVersion: "Sémaverzió", name: "Űrlap neve", retentionDays: "Megőrzési idő (nap)", successMessage: "Sikerüzenet", errorMessage: "Hibaüzenet", submitLabel: "Küldés gomb felirata" });
const FORM_HISTORY_FIELD_PROPERTIES = Object.freeze({ type: "típus", label: "címke", required: "kötelező", helpText: "súgó", options: "választások", maxLength: "maximális karakterszám", minLength: "minimális karakterszám", min: "minimum", max: "maximum", step: "lépésköz", minDate: "legkorábbi dátum", maxDate: "legkésőbbi dátum", condition: "megjelenési feltétel", conditionGroup: "feltételcsoport", defaultValue: "alapérték" });
const canonicalHistoryValue = value => Array.isArray(value) ? value.map(canonicalHistoryValue)
  : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonicalHistoryValue(value[key])])) : value;
const historyFingerprint = value => JSON.stringify(canonicalHistoryValue(value));
const historyValueText = value => value === undefined ? "—" : Array.isArray(value) ? value.map(historyValueText).join(" · ")
  : typeof value === "boolean" ? (value ? "Igen" : "Nem") : value && typeof value === "object" ? JSON.stringify(value) : String(value);
const sameHistoryContext = (left, right) => typeof left?.ownerId === "string" && Boolean(left.ownerId) &&
  typeof left?.siteId === "string" && Boolean(left.siteId) && left.ownerId === right?.ownerId && left.siteId === right?.siteId;

// Specific typed definition differences, not a generic JSON/string HTML diff.
// Compare values structurally, preserve authored option/field ordering, and
// report both sides as plain text in the Inspector.
export function compareFormDefinitions(current, historical) {
  const changes = [];
  const add = (label, before, after) => {
    if (historyFingerprint(before) !== historyFingerprint(after)) changes.push({ label, before: historyValueText(before), after: historyValueText(after) });
  };
  for (const [key, label] of Object.entries(FORM_HISTORY_PROPERTIES)) add(label, current[key], historical[key]);
  for (const [key, label] of [["text", "Hozzájárulás szövege"], ["version", "Hozzájárulás verziója"], ["privacyUrl", "Adatkezelési hivatkozás"]]) add(label, current.consent?.[key], historical.consent?.[key]);
  const currentFields = current.fields || [];
  const historicFields = historical.fields || [];
  add("Mezők sorrendje (azonosítók)", currentFields.map(field => field.id), historicFields.map(field => field.id));
  const currentById = new Map(currentFields.map(field => [field.id, field]));
  const historyById = new Map(historicFields.map(field => [field.id, field]));
  for (const id of new Set([...currentById.keys(), ...historyById.keys()])) {
    const before = currentById.get(id), after = historyById.get(id);
    if (!before || !after) { add(`Mező (${id})`, before, after); continue; }
    for (const [key, label] of Object.entries(FORM_HISTORY_FIELD_PROPERTIES)) add(`Mező (${id}) · ${label}`, before[key], after[key]);
  }
  return changes;
}
const DEFAULT_SUBMIT_LABEL = "Küldés";
let formsInspectorSequence = 0;
const inspectorControllers = new WeakMap();
const pendingFormOperations = new WeakMap();
const unavailable = reason => ({enabled: false, reason});
export function getFormPaletteActionState(panel, type) {
  return inspectorControllers.get(panel)?.actionState(type) ?? unavailable("Válassz ki egy hozzárendelt, szerkeszthető űrlapblokkot, majd nyisd meg a Tartalom fület.");
}
export function invokeFormPaletteAction(panel, type) {
  return inspectorControllers.get(panel)?.invoke(type) ?? false;
}
export function disposeFormsInspector(panel) {
  inspectorControllers.get(panel)?.dispose();
  inspectorControllers.delete(panel);
}
export function getFormPaletteDefinitionActionState(definition, type, {fileUploadsEnabled = false} = {}) {
  if (!FORM_PALETTE_TYPES.includes(type)) return unavailable("Ismeretlen űrlapművelet.");
  if (!definition || !Array.isArray(definition.fields)) return unavailable("Válassz ki egy hozzárendelt űrlapot.");
  if (type !== "submit" && definition.fields.length >= 24) return unavailable("Egy űrlapon legfeljebb 24 mező lehet.");
  if (type === "file" && !fileUploadsEnabled) return unavailable("A fájlmező-kiszolgálás nincs aktiválva.");
  if (type === "file" && definition.fields.filter(field => field.type === "file").length >= 3) return unavailable("Egy űrlapon legfeljebb három fájlmező használható.");
  return {enabled: true, reason: type === "submit" ? "A meglévő beküldőgomb feliratának szerkesztése (űrlaponként egy)." : `${FORM_PALETTE_LABELS[type]} mező hozzáadása az űrlap piszkozatához.`};
}
// All starter metadata uses the server contract's existing types and limits.
export function appendFormPaletteField(definition, type, {fileUploadsEnabled = false, label} = {}) {
  if (type === "submit" || !getFormPaletteDefinitionActionState(definition, type, {fileUploadsEnabled}).enabled) return null;
  const existingIds = new Set(definition.fields.map(field => field.id));
  let suffix = definition.fields.length + 1;
  while (existingIds.has(`field-${suffix}`)) suffix += 1;
  const field = {id: `field-${suffix}`, type: type === "input" ? "text" : type, label: label || FORM_PALETTE_LABELS[type], required: false};
  if (type === "input") field.maxLength = 500;
  if (type === "textarea") field.maxLength = 2_000;
  if (type === "radio" || type === "select") field.options = ["Első választás", "Második választás"];
  if (type === "slider") {
    Object.assign(field, {min: 0, max: 100, step: 1});
    definition.schemaVersion = Math.max(definition.schemaVersion || 1, 3);
  }
  if (type === "file") definition.schemaVersion = Math.max(definition.schemaVersion || 1, 10);
  definition.fields.push(field);
  return field;
}
// Group operations are pure, bounded plans against the selected local schema.
// IDs are stable references for conditions and submitted values; moving or copying
// fields never rewrites another definition, an existing submission or a revision.
const FORM_GROUP_ACTIONS = Object.freeze(["duplicate", "up", "down", "delete"]);
const formFieldId = /^[a-z][a-z0-9_-]{0,39}$/;
const resolveFieldGroup = (definition, fieldIds) => {
  const fields = definition?.fields;
  if (!Array.isArray(fields) || fields.length < 1 || fields.length > 24 || !Array.isArray(fieldIds) || !fieldIds.length || fieldIds.length > fields.length) return null;
  const ids = new Set();
  for (const field of fields) {
    if (!field || typeof field !== "object" || typeof field.id !== "string" || !formFieldId.test(field.id) || ids.has(field.id) ||
        typeof field.label !== "string" || !FIELD_TYPES.some(([type]) => type === field.type)) return null;
    ids.add(field.id);
  }
  const selection = new Set(fieldIds);
  if (selection.size !== fieldIds.length || [...selection].some(id => !ids.has(id))) return null;
  return { fields, ids, selection, chosen: fields.filter(field => selection.has(field.id)) };
};
const moveFieldGroup = (fields, selection, direction) => {
  const result = [...fields];
  // Each contiguous selected group moves by one unselected neighbour. The
  // selected/unselected relative orders are unchanged, including boundary groups.
  if (direction === "up") {
    for (let i = 1; i < result.length; i++) {
      if (selection.has(result[i].id) && !selection.has(result[i - 1].id)) [result[i - 1], result[i]] = [result[i], result[i - 1]];
    }
  } else {
    for (let i = result.length - 2; i >= 0; i--) {
      if (selection.has(result[i].id) && !selection.has(result[i + 1].id)) [result[i], result[i + 1]] = [result[i + 1], result[i]];
    }
  }
  return result;
};
export function getFormFieldGroupActionState(definition, fieldIds, action, {fileUploadsEnabled = false} = {}) {
  if (!FORM_GROUP_ACTIONS.includes(action)) return unavailable("Ismeretlen mezőcsoport-művelet.");
  const group = resolveFieldGroup(definition, fieldIds);
  if (!group || getFormConditionError(definition)) return unavailable("Jelölj ki meglévő mezőket; az azonosítóknak és feltételeknek érvényesnek kell lenniük.");
  const { fields, selection, chosen } = group;
  if (action === "duplicate") {
    if (fields.length + chosen.length > 24) return unavailable("A másolás meghaladná a 24 mezős korlátot.");
    const chosenFiles = chosen.filter(field => field.type === "file").length;
    if (chosenFiles && !fileUploadsEnabled) return unavailable("A fájlmező-kiszolgálás nincs aktiválva.");
    if (fields.filter(field => field.type === "file").length + chosenFiles > 3) return unavailable("A másolás meghaladná a három fájlmezős korlátot.");
  }
  if (action === "delete" && chosen.length === fields.length) return unavailable("Legalább egy mezőnek meg kell maradnia.");
  if (action === "up" || action === "down") {
    const moved = moveFieldGroup(fields, selection, action);
    if (moved.every((field, index) => field === fields[index])) return unavailable(action === "up" ? "A kijelölt mezők már az elején vannak." : "A kijelölt mezők már a végén vannak.");
  }
  const dependentCount = action === "delete"
    ? fields.filter(field => !selection.has(field.id) && formFieldDependsOn(field,selection)).length : 0;
  const reason = action === "duplicate" ? "Helyi másolat új mezőazonosítókkal; a kijelölt feltételforrás másolatára mutató feltételek átvezetve."
    : action === "delete" ? `Csak a helyi piszkozatból töröl. ${dependentCount ? `${dependentCount} megmaradó mező feltételét is törli.` : "A többi mező feltétele változatlan."}`
    : "A kijelölt mezők relatív sorrendjét megőrző helyi mozgatás.";
  return {enabled: true, reason, selectedCount: chosen.length, dependentCount};
}
export function planFormFieldGroupAction(definition, fieldIds, action, options = {}) {
  if (!getFormFieldGroupActionState(definition, fieldIds, action, options).enabled) return null;
  const { fields, ids, selection, chosen } = resolveFieldGroup(definition, fieldIds);
  if (action === "up" || action === "down") return {fields: moveFieldGroup(fields, selection, action), selectedIds: chosen.map(field => field.id), clearedConditions: []};
  if (action === "delete") {
    const clearedConditions = [];
    const next = fields.filter(field => !selection.has(field.id)).map(field => {
      if (!formFieldDependsOn(field,selection)) return field;
      const remaining = {...field}; clearFormFieldCondition(remaining); clearedConditions.push(field.id); return remaining;
    });
    return {fields: next, selectedIds: [], clearedConditions};
  }
  const remap = new Map();
  for (const field of chosen) {
    let suffix = "-copy", serial = 1, id = field.id.slice(0, 40 - suffix.length) + suffix;
    while (ids.has(id)) { suffix = `-copy${++serial}`; id = field.id.slice(0, 40 - suffix.length) + suffix; }
    ids.add(id); remap.set(field.id, id);
  }
  let copies;
  try {
    copies = chosen.map(field => {
      const copy = structuredClone(field);
      copy.id = remap.get(field.id);
      const labelSuffix = " (másolat)";
      copy.label = field.label.slice(0, 120 - labelSuffix.length).replace(/[\uD800-\uDBFF]$/, "").trimEnd() + labelSuffix;
      remapFormFieldConditions(copy,remap);
      return copy;
    });
  } catch { return null; }
  const after = fields.lastIndexOf(chosen[chosen.length - 1]) + 1;
  return {fields: [...fields.slice(0, after), ...copies, ...fields.slice(after)], selectedIds: copies.map(field => field.id), clearedConditions: []};
}
const clone = value => structuredClone(value);
const DEFAULT_ERROR_MESSAGE = "A beküldést most nem tudtuk fogadni. Ellenőrizd az adatokat, majd próbáld újra.";
const validDateValue = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !value.startsWith("0000") && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const validDateTimeValue = value => {
  const match = typeof value === "string" && /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(value);
  return Boolean(match && validDateValue(match[1]) && Number(match[2]) <= 23 && Number(match[3]) <= 59);
};
const validPrivacyNoticeUrl = value => {
  if (typeof value !== "string" || !value || value.length > 2_048) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.hash;
  } catch {
    return false;
  }
};
const defaultDefinition = () => ({
  schemaVersion: 8, name: "Kapcsolat", fields: [
    { id: "email", type: "email", label: "E-mail-cím", required: true, maxLength: 254 },
    { id: "message", type: "textarea", label: "Üzenet", required: true, maxLength: 2_000 }
  ],
  consent: { text: "Az üzenet elküldésével hozzájárulok a megkeresésem kezeléséhez.", version: "privacy-v1" },
  successMessage: "Köszönöm, az üzenet megérkezett.", errorMessage: DEFAULT_ERROR_MESSAGE, retentionDays: 30
});

async function requestJson(url, options = {}, fetcher = fetch) {
  const response = await fetcher(url, { credentials: "same-origin", cache: "no-store", ...options });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.ok !== true) throw new Error(payload?.error?.message || "Az űrlapkezelő most nem érhető el.");
  return payload.data;
}

function control(tag, label, value, { type = "text", maxLength = 240 } = {}) {
  const wrapper = document.createElement("label");
  wrapper.className = "form-inspector-field";
  const caption = document.createElement("span"); caption.textContent = label;
  const input = document.createElement(tag);
  input.setAttribute("aria-label", label);
  if (tag === "input") { input.type = type; input.maxLength = maxLength; }
  input.value = String(value ?? ""); wrapper.append(caption, input);
  return { wrapper, input };
}

export function renderFormsInspector(node, { onSelect = () => {}, onPropsChange = () => {}, fileUploadsEnabled = false, locked = false, draftSessions = new Map(), onPaletteStateChange = () => {}, onPreviewDefinition = () => {}, onDraftStateChange = () => {}, fetcher = fetch } = {}) {
  const formRequest = (url, options = {}) => requestJson(url, options, fetcher);
  const root = document.createElement("section"); root.className = "forms-inspector";
  const conditionDescriptionPrefix = `form-condition-help-${++formsInspectorSequence}`;
  const heading = document.createElement("h3"); heading.textContent = "Űrlap és beküldések";
  const explanation = document.createElement("p");
  explanation.className = "content-field-help";
  explanation.textContent = "Az űrlap piszkozatának mentése és publikálása külön történik az oldal Save/Publish műveleteitől.";
  const accessibleName = control("input", "Űrlapblokk elérhető neve", node.props?.ariaLabel || "", { maxLength: 160 });
  accessibleName.input.dataset.inspectorCommand = "element.update";
  accessibleName.input.dataset.inspectorKey = "props.ariaLabel";
  accessibleName.input.addEventListener("input", () => {
    if (!locked) onPropsChange({ ariaLabel: accessibleName.input.value }, {
      render: false,
      typingGroup: `form-accessible-name:${node.id || "selected"}`
    });
  });
  const accessibleNameHelp = document.createElement("small");
  accessibleNameHelp.className = "content-field-help";
  accessibleNameHelp.textContent = "A nyilvános űrlaprégió képernyőolvasó-neve. Üresen hagyva a réteg neve jelenik meg.";
  accessibleName.wrapper.append(accessibleNameHelp);
  const status = document.createElement("p"); status.className = "form-inspector-status";
  status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
  const selectorLabel = document.createElement("label"); selectorLabel.className = "form-inspector-field";
  const selectorCaption = document.createElement("span"); selectorCaption.textContent = "Hozzárendelt űrlap";
  const selector = document.createElement("select"); selector.setAttribute("aria-label", "Hozzárendelt űrlap");
  selectorLabel.append(selectorCaption, selector);
  const create = document.createElement("button"); create.type = "button"; create.textContent = "Új űrlap létrehozása";
  const editor = document.createElement("div"); editor.className = "form-inspector-editor";
  const preview = document.createElement("section"); preview.className = "form-inspector-preview"; preview.hidden = true;
  root.append(heading, explanation, accessibleName.wrapper, selectorLabel, create, status, editor, preview);

  let items = [];
  let selected = null;
  let expectedVersion = 0;
  let dirty = false;
  let saving = false;
  let hasConstraintNotice = false;
  let canUploadFiles = fileUploadsEnabled === true;
  let selectionGeneration = 0;
  let loading = true;
  let disposed = false;
  let paletteNotificationPending = false;
  let draftEntry = null;
  let serverDefinition = null;
  let restoredConflict = false;
  // Selection is deliberately ephemeral, tied to these field *objects* rather
  // than globally meaningful IDs. Reload/remount, account changes and history
  // restore replace the definition objects and never inherit a field selection.
  let fieldGroupSelection = new Set();
  let refreshFieldGroups = () => {};
  // One pending mutation per canonical form for every panel sharing this session store.
  // Keep the lock outside the dirty map so publishing an already-saved definition
  // never masquerades as a dirty local draft.
  let pendingOperations = pendingFormOperations.get(draftSessions);
  if (!pendingOperations) { pendingOperations = new Map(); pendingFormOperations.set(draftSessions, pendingOperations); }
  const beginFormOperation = id => {
    if (pendingOperations.has(id)) return null;
    let finish;
    const pending = new Promise(resolve => { finish = resolve; });
    pendingOperations.set(id, pending);
    return () => { if (pendingOperations.get(id) === pending) pendingOperations.delete(id); finish(); };
  };
  const notifyPaletteState = () => {
    // Coalesce typing/status changes; the caller can redraw the independent palette after mount.
    if (disposed || paletteNotificationPending) return;
    paletteNotificationPending = true;
    queueMicrotask(() => {
      paletteNotificationPending = false;
      if (disposed || !root.isConnected) return;
      refreshQuickActions();
      onPaletteStateChange();
    });
  };
  const notifyDefinition = ({committed = false} = {}) => {
    // A committed service mutation is still relevant to the caller's session even
    // if this panel was removed while the request was in flight.
    if (disposed && !committed || !selected) return;
    const metadata = {formId: selected.id, dirty, currentVersion: expectedVersion, publishedVersion: selected.publishedVersion, status: selected.status, fileUploadsEnabled: canUploadFiles};
    onPreviewDefinition(clone(selected.definition), metadata);
    onDraftStateChange(metadata);
    notifyPaletteState();
  };
  const clearOwnDraft = formId => {
    if (draftEntry && draftSessions.get(formId) === draftEntry) draftSessions.delete(formId);
    draftEntry = null;
  };
  const discardOwnDraft = formId => {
    clearOwnDraft(formId);
    if (disposed || !formId) return;
    if (serverDefinition && selected?.id === formId) {
      onPreviewDefinition(clone(serverDefinition), {formId, dirty: false, currentVersion: selected.currentVersion, publishedVersion: selected.publishedVersion, status: selected.status, fileUploadsEnabled: canUploadFiles});
    }
    onDraftStateChange({formId, dirty: false});
  };
  const captureDraft = () => {
    if (disposed || !selected) return;
    draftEntry = {definition: clone(selected.definition), expectedVersion, historyContext: selected.historyContext};
    draftSessions.set(selected.id, draftEntry);
  };
  const applyLockedState = () => {
    if (!locked) return;
    for (const control of root.querySelectorAll("input,select,textarea,button")) control.disabled = true;
  };
  const actionState = type => {
    if (locked) return unavailable("A kijelölt űrlapblokk zárolt, ezért csak olvasható.");
    if (disposed || !root.isConnected) return unavailable("Az űrlapszerkesztő nincs megnyitva.");
    if (loading) return {...unavailable("Az űrlap betöltése folyamatban van."), loading: true};
    if (saving) return {...unavailable("Az űrlap mentése folyamatban van."), busy: true};
    if (restoredConflict) return unavailable("Az űrlap szerververziója megváltozott; frissítsd a helyi piszkozatot.");
    if (!selected || selected.status === "archived") return unavailable("Válassz ki egy hozzárendelt, szerkeszthető űrlapot.");
    if (pendingOperations.has(selected.id)) return {...unavailable("Az űrlap mentése folyamatban van."), busy: true};
    return getFormPaletteDefinitionActionState(selected.definition, type, {fileUploadsEnabled: canUploadFiles});
  };
  const groupEditorState = () => {
    const state = actionState("submit");
    if (!state.enabled) return state;
    if (!sameHistoryContext(selected.historyContext, selected.historyContext)) return unavailable("A fiók és a webhely hatóköre nem igazolt. Töltsd újra az űrlapot.");
    return state;
  };
  const focusFieldControl = (fieldId, controlName) => {
    const card = Array.from(editor.querySelectorAll("fieldset[data-form-field-id]")).find(candidate => candidate.dataset.formFieldId === fieldId);
    const target = Array.from(card?.querySelectorAll("[aria-label]") || []).find(control => control.getAttribute("aria-label") === controlName);
    target?.focus();
  };
  const refreshQuickActions = () => {
    for (const button of editor.querySelectorAll("button[data-form-palette-action]")) {
      const state = actionState(button.dataset.formPaletteAction);
      button.disabled = !state.enabled;
      button.title = state.reason;
    }
    refreshFieldGroups();
  };
  const invoke = (type, options = {}) => {
    const state = actionState(type);
    if (!state.enabled) { announce(state.reason); return false; }
    if (type === "submit") {
      editor.querySelector('[data-form-submit-label]')?.focus();
      announce("Módosítsd a meglévő beküldőgomb feliratát. Ez nem új mező és nem küld adatot.");
      return true;
    }
    const field = appendFormPaletteField(selected.definition, type, {fileUploadsEnabled: canUploadFiles, ...options});
    if (!field) return false;
    markDirty(); renderEditor(); focusFieldControl(field.id, "Mezőcímke");
    if (fieldConstraintsValid()) announce(`${field.label} mező hozzáadva a helyi űrlappiszkozathoz. Az űrlapot külön kell menteni és publikálni.`);
    return true;
  };
  inspectorControllers.set(root, {actionState, invoke, dispose: () => { disposed = true; ++selectionGeneration; }});

  const announce = text => { status.textContent = text; };
  const setLoading = active => {
    loading = active;
    create.disabled = active || saving || locked;
    editor.inert = active || saving;
    if (active || saving) editor.setAttribute("aria-busy", "true");
    else editor.removeAttribute("aria-busy");
    refreshQuickActions();
    notifyPaletteState();
  };
  const setSaving = (active, message = "Az űrlap piszkozatának mentése folyamatban…") => {
    saving = active;
    selector.disabled = active || locked;
    create.disabled = active || loading || locked;
    editor.inert = active || loading;
    if (active) {
      editor.setAttribute("aria-busy", "true");
      announce(message);
    } else if (!loading) editor.removeAttribute("aria-busy");
    refreshQuickActions();
    applyLockedState();
    notifyPaletteState();
  };
  const defaultValueValid = field => {
    if (!Object.hasOwn(field, "defaultValue")) return true;
    if (field.type === "file") return false;
    const value = field.defaultValue;
    if (field.type === "checkbox") return typeof value === "boolean" && (!field.required || value === true);
    if (field.type === "checkbox_group") return Array.isArray(value) && value.length <= 20 &&
      value.every(item => typeof item === "string" && field.options?.includes(item)) && new Set(value).size === value.length &&
      (!field.required || value.length > 0);
    if (field.type === "select" || field.type === "radio") return typeof value === "string" && field.options?.includes(value);
    if (field.type === "number" || field.type === "slider") {
      if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > 1_000_000_000_000) return false;
      if (field.min !== undefined && value < field.min || field.max !== undefined && value > field.max) return false;
      if (field.type === "slider" && (field.step <= 0 || Math.abs((value - field.min) / field.step - Math.round((value - field.min) / field.step)) > 1e-8)) return false;
      return true;
    }
    if (typeof value !== "string" || !value.trim()) return false;
    const maxLength = field.maxLength ?? (field.type === "email" ? 254 : field.type === "url" ? 2_048 : field.type === "tel" ? 40 : 4_000);
    if (value.length > maxLength || field.minLength !== undefined && value.trim().length < field.minLength) return false;
    if (field.required && !value.trim()) return false;
    if (field.type === "email") return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    if (field.type === "url") {
      try { const url = new URL(value); return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password; }
      catch { return false; }
    }
    if (field.type === "date") return validDateValue(value) &&
      (field.minDate === undefined || value >= field.minDate) && (field.maxDate === undefined || value <= field.maxDate);
    if (field.type === "datetime") return validDateTimeValue(value) &&
      (field.minDate === undefined || value >= field.minDate) && (field.maxDate === undefined || value <= field.maxDate);
    return true;
  };
  const fieldConstraintsValid = () => {
    const definition = selected?.definition;
    const hasBoundedText = (value, maxLength) => typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
    if (!definition || !hasBoundedText(definition.name, 100) || !hasBoundedText(definition.consent?.text, 2_000) || !hasBoundedText(definition.consent?.version, 64) ||
        !hasBoundedText(definition.successMessage, 240) || !Number.isInteger(definition.retentionDays) ||
        definition.retentionDays < 1 || definition.retentionDays > 365 ||
        definition.consent?.privacyUrl !== undefined && definition.consent.privacyUrl !== "" && !validPrivacyNoticeUrl(definition.consent.privacyUrl)) return false;
    if (!Array.isArray(definition.fields) || definition.fields.length < 1 || definition.fields.length > 24 || definition.fields.filter(field => field.type === "file").length > 3) return false;
    if (definition.submitLabel !== undefined && (definition.schemaVersion < 12 || !hasBoundedText(definition.submitLabel, 120))) return false;
    const errorMessage = selected?.definition.errorMessage;
    if (errorMessage !== undefined && (typeof errorMessage !== "string" || !errorMessage.trim() || errorMessage.length > 240)) return false;
    if (getFormConditionError(definition)) return false;
    const ids = new Set();
    return definition.fields.every(field => {
      if (!hasBoundedText(field.label, 120) || typeof field.required !== "boolean" ||
          typeof field.id !== "string" || !/^[a-z][a-z0-9_-]{0,39}$/.test(field.id) || ids.has(field.id)) return false;
      ids.add(field.id);
      if (!FIELD_TYPES.some(([type]) => type === field.type) || field.type === "file" && !canUploadFiles) return false;
      if (field.type === "slider") {
        const steps = (field.max - field.min) / field.step;
        if (![field.min, field.max, field.step].every(Number.isFinite) || Math.abs(field.min) > 1e12 || Math.abs(field.max) > 1e12 || field.max <= field.min || field.step <= 0 || !Number.isFinite(steps) || steps > 1e6 || Math.abs(steps - Math.round(steps)) > 1e-8) return false;
      }
      if (!defaultValueValid(field)) return false;
      if (["select", "radio", "checkbox_group"].includes(field.type) &&
          (!Array.isArray(field.options) || field.options.length < 1 || field.options.length > 20 ||
           field.options.some(option => typeof option !== "string" || !option.trim() || option.trim().length > 120) ||
           new Set(field.options.map(option => option.trim())).size !== field.options.length)) return false;
      if (field.type === "number" && !(
        (field.min === undefined || (Number.isFinite(field.min) && Math.abs(field.min) <= 1_000_000_000_000)) &&
        (field.max === undefined || (Number.isFinite(field.max) && Math.abs(field.max) <= 1_000_000_000_000)) &&
        (field.min === undefined || field.max === undefined || field.min <= field.max))) return false;
      if (field.type === "date" || field.type === "datetime") {
        const validBound = field.type === "date" ? validDateValue : validDateTimeValue;
        if ((field.minDate !== undefined && !validBound(field.minDate)) ||
            (field.maxDate !== undefined && !validBound(field.maxDate)) ||
            (field.minDate !== undefined && field.maxDate !== undefined && field.maxDate < field.minDate)) return false;
      } else if (field.minDate !== undefined || field.maxDate !== undefined) return false;
      if (field.minLength === undefined) return true;
      const effectiveMaxLength = field.maxLength ?? (field.type === "email" ? 254 : field.type === "textarea" ? 4_000 : field.type === "tel" ? 40 : 500);
      return ["text", "email", "tel", "url", "textarea"].includes(field.type) &&
        Number.isInteger(field.minLength) && field.minLength >= 1 && field.minLength <= effectiveMaxLength;
    });
  };
  const expectedScope = () => sameHistoryContext(selected?.historyContext, selected?.historyContext)
    ? { expectedOwnerId: selected.historyContext.ownerId, expectedSiteId: selected.historyContext.siteId } : {};
  const jsonCall = (action, definition) => formRequest("/api/admin/forms", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, formId: selected.id, expectedVersion, definition,
      ...expectedScope() })
  });
  const markDirty = () => {
    if (locked || disposed) return;
    dirty = true;
    const constraintsValid = fieldConstraintsValid();
    saveButton.disabled = !selected || selected.status === "archived" || restoredConflict || !constraintsValid;
    if (!constraintsValid) {
      announce(getFormConditionError(selected.definition) ? "Érvénytelen mezőfeltétel. Válassz nem feltételes forrást és létező választást, vagy töröld a feltételt." : "Ellenőrizd az űrlap nevét, az adatkezelési szöveg/verziót és HTTPS-hivatkozást, a gombfeliratot, az üzeneteket, a megőrzési időt és a mezőkorlátokat; a minimális karakterszám nem lehet nagyobb a maximumnál, az üzenetek nem lehetnek üresek, és a megőrzés 1–365 nap.");
      hasConstraintNotice = true;
    } else if (hasConstraintNotice) { announce(""); hasConstraintNotice = false; }
    publishButton.disabled = true;
    captureDraft();
    renderPreview();
    notifyDefinition();
  };
  const saveButton = document.createElement("button"); saveButton.type = "button"; saveButton.textContent = "Űrlap piszkozat mentése"; saveButton.disabled = true;
  const publishButton = document.createElement("button"); publishButton.type = "button"; publishButton.textContent = "Űrlap publikálása"; publishButton.disabled = true;
  const archiveButton = document.createElement("button"); archiveButton.type = "button"; archiveButton.textContent = "Űrlap archiválása"; archiveButton.disabled = true;

  function renderHistoryPanel() {
    const section = document.createElement("section"); section.className = "form-inspector-history form-inspector-inbox";
    if (!sameHistoryContext(selected?.historyContext, selected?.historyContext)) { section.hidden = true; return section; }
    const title = document.createElement("h4"); title.textContent = "Űrlap verzióelőzményei";
    const help = document.createElement("p"); help.className = "content-field-help";
    help.textContent = "Hasonlítsd össze egy korábbi mentést a jelenlegi helyi űrlappiszkozattal. A visszatöltés nem menti és nem publikálja az űrlapot vagy az oldalt.";
    const open = document.createElement("button"); open.type = "button"; open.textContent = "Verzióelőzmények betöltése";
    const historyStatus = document.createElement("p"); historyStatus.setAttribute("role", "status"); historyStatus.setAttribute("aria-live", "polite");
    const list = document.createElement("div"); list.className = "form-inspector-history-list form-inspector-inbox-items";
    const more = document.createElement("button"); more.type = "button"; more.textContent = "Korábbi űrlapverziók"; more.hidden = true;
    const comparison = document.createElement("section"); comparison.className = "form-inspector-submission"; comparison.hidden = true; comparison.setAttribute("aria-label", "Űrlapverzió összehasonlítása");
    section.append(title, help, open, historyStatus, list, more, comparison);
    const form = selected, currentVersion = expectedVersion, generation = selectionGeneration;
    const context = {...form.historyContext};
    const attached = () => !locked && !disposed && section.isConnected && selected === form && generation === selectionGeneration && expectedVersion === currentVersion;
    const active = () => attached() && !loading && !saving;
    const unchangedServer = value => value?.id === form.id && value.currentVersion === currentVersion &&
      value.publishedVersion === form.publishedVersion && value.status === form.status && sameHistoryContext(value.historyContext, context);
    const url = extra => `/api/admin/forms?${new URLSearchParams({formId: form.id, expectedOwnerId: context.ownerId, expectedSiteId: context.siteId, ...extra})}`;
    const staleMessage = "Az űrlap vagy a megnyitott fiók időközben megváltozott. Frissítsd az űrlapszerkesztőt; a helyi módosítások nem vesztek el.";
    let busy = false, before = null;
    const versionButtons = () => [...list.querySelectorAll("button")];
    const setBusy = value => {
      busy = value; open.disabled = value; more.disabled = value;
      for (const button of versionButtons()) button.disabled = value;
      for (const button of comparison.querySelectorAll("button")) button.disabled = value || button.dataset.unavailable === "true";
      if (value) section.setAttribute("aria-busy", "true"); else section.removeAttribute("aria-busy");
    };
    const compare = async version => {
      if (!active() || busy) return;
      setBusy(true); historyStatus.textContent = `v${version} betöltése…`; comparison.hidden = true; comparison.replaceChildren();
      try {
        const source = await formRequest(url({revision: String(version)}));
        if (!active()) return;
        if (!unchangedServer(source) || source.version !== version || !Array.isArray(source.definition?.fields)) { historyStatus.textContent = staleMessage; return; }
        const localFingerprint = historyFingerprint(form.definition);
        const sourceFingerprint = historyFingerprint(source.definition);
        const changes = compareFormDefinitions(form.definition, source.definition);
        const heading = document.createElement("h5"); heading.textContent = `Helyi piszkozat ↔ v${version}`;
        const summary = document.createElement("p"); summary.textContent = changes.length ? `${changes.length} eltérés. A bal érték a jelenlegi helyi, a jobb a kiválasztott verzió.` : "Nincs eltérés a két űrlapséma között.";
        const details = document.createElement("dl");
        for (const change of changes) {
          const label = document.createElement("dt"); label.textContent = change.label;
          const value = document.createElement("dd"); value.textContent = `Helyi: ${change.before} → v${version}: ${change.after}`;
          details.append(label, value);
        }
        const restore = document.createElement("button"); restore.type = "button"; restore.textContent = `v${version} visszatöltése a helyi piszkozatba`;
        const unavailable = !changes.length || restoredConflict || form.status === "archived" || source.definition.fields.some(field => field.type === "file") && !canUploadFiles;
        restore.dataset.unavailable = String(unavailable);
        if (unavailable && changes.length) {
          const note = document.createElement("p"); note.className = "content-field-help";
          note.textContent = "A visszatöltés jelenleg nem lehetséges (archivált űrlap, mentési ütközés vagy nem elérhető fájlfeltöltés).";
          comparison.append(heading, summary, details, note, restore);
        } else comparison.append(heading, summary, details, restore);
        restore.onclick = async () => {
          if (!active() || busy || restore.dataset.unavailable === "true") return;
          if (localFingerprint !== historyFingerprint(form.definition)) { historyStatus.textContent = "A helyi piszkozat megváltozott. Előbb hasonlítsd össze újra a verziót."; return; }
          if (!confirm(`A v${version} korábbi űrlapséma helyettesítse a jelenlegi helyi piszkozatot? A helyi módosítások felülíródhatnak. Mentés és publikálás nem történik.`)) return;
          setBusy(true);
          try {
            // Revalidate authorization and canonical snapshot after explicit
            // confirmation; an in-flight response must never replace a new
            // selection or local edit.
            const fresh = await formRequest(url({revision: String(version)}));
            if (!active()) return;
            if (!unchangedServer(fresh) || fresh.version !== version || historyFingerprint(fresh.definition) !== sourceFingerprint || localFingerprint !== historyFingerprint(form.definition)) {
              historyStatus.textContent = staleMessage; return;
            }
            form.definition = clone(fresh.definition);
            dirty = historyFingerprint(form.definition) !== historyFingerprint(serverDefinition);
            if (!dirty) clearOwnDraft(form.id);
            hasConstraintNotice = false;
            renderEditor();
            if (dirty) markDirty(); else notifyDefinition();
            if (!hasConstraintNotice) announce(dirty ? `v${version} a helyi űrlappiszkozatba visszatöltve. Külön Save szükséges az új mentéshez; a publikált változat nem módosult.` : `v${version} megfelel a szerveren mentett piszkozatnak. A nem mentett helyi eltérések megszűntek; a publikált változat nem módosult.`);
            // Native confirmation can disconnect the original control. Return
            // focus to the new draft's Save control or name field.
            if (saveButton.disabled) editor.querySelector('[aria-label="Űrlap neve"]')?.focus(); else saveButton.focus();
          } catch (error) { if (active()) historyStatus.textContent = error.message; }
          finally { if (attached()) setBusy(false); }
        };
        comparison.hidden = false; historyStatus.textContent = `v${version} összehasonlítása kész.`;
      } catch (error) { if (active()) historyStatus.textContent = error.message; }
      finally { if (attached()) setBusy(false); }
    };
    const load = async reset => {
      if (!active() || busy) return;
      if (reset) { before = null; list.replaceChildren(); comparison.hidden = true; comparison.replaceChildren(); }
      setBusy(true); historyStatus.textContent = "Verzióelőzmények betöltése…";
      try {
        const result = await formRequest(url({history: "1", ...(!reset && before !== null ? {beforeVersion: String(before)} : {})}));
        if (!active()) return;
        if (!unchangedServer(result) || !Array.isArray(result.items)) { historyStatus.textContent = staleMessage; more.hidden = true; return; }
        for (const item of result.items) {
          if (!Number.isSafeInteger(item.version) || item.version < 1 || item.version > currentVersion) continue;
          const button = document.createElement("button"); button.type = "button";
          const states = [item.version === currentVersion ? "mentett piszkozat" : "", item.version === form.publishedVersion ? "élő" : ""].filter(Boolean).join(" · ");
          const date = new Date(String(item.createdAt).replace(" ", "T") + (/Z$|[+-]\d{2}:?\d{2}$/.test(item.createdAt) ? "" : "Z"));
          button.textContent = `v${item.version}${states ? ` · ${states}` : ""} · ${Number.isFinite(date.getTime()) ? date.toLocaleString("hu-HU") : ""} · ${item.ownRevision ? "Saját mentés" : "Korábbi mentés"}`;
          button.setAttribute("aria-label", `v${item.version} összehasonlítása`);
          button.onclick = () => compare(item.version); list.append(button);
        }
        before = Number.isSafeInteger(result.nextBeforeVersion) && result.nextBeforeVersion > 0 ? result.nextBeforeVersion : null;
        more.hidden = before === null;
        historyStatus.textContent = result.items.length ? `${result.items.length} mentett verzió betöltve.` : "Nincs több mentett verzió.";
      } catch (error) { if (active()) historyStatus.textContent = error.message; }
      finally { if (attached()) setBusy(false); }
    };
    open.onclick = () => load(true); more.onclick = () => load(false);
    return section;
  }

  function renderEditor() {
    refreshFieldGroups = () => {};
    fieldGroupSelection = new Set((selected?.definition?.fields || []).filter(field => fieldGroupSelection.has(field)));
    editor.replaceChildren();
    renderPreview();
    saveButton.disabled = !selected || selected.status === "archived" || !dirty || restoredConflict || !fieldConstraintsValid();
    publishButton.disabled = !selected || selected.status === "archived" || dirty || !fieldConstraintsValid() || selected.publishedVersion === expectedVersion ||
      !validPrivacyNoticeUrl(selected.definition.consent.privacyUrl);
    archiveButton.disabled = !selected || selected.status === "archived";
    if (!selected) {
      const hint = document.createElement("p"); hint.textContent = "Hozz létre új űrlapot, vagy válassz a listából. A Page Modelbe csak az űrlapazonosító kerül.";
      editor.append(hint); applyLockedState(); return;
    }
    const definition = selected.definition;
    const name = control("input", "Űrlap neve", definition.name, { maxLength: 100 });
    name.input.oninput = () => { definition.name = name.input.value; markDirty(); };
    editor.append(name.wrapper);
    const stateLine = document.createElement("p"); stateLine.textContent = `Állapot: ${selected.status} · piszkozat v${expectedVersion}` +
      (selected.publishedVersion ? ` · élő v${selected.publishedVersion}` : " · még nincs publikálva");
    editor.append(stateLine, renderHistoryPanel());
    const fieldHeading = document.createElement("h4"); fieldHeading.textContent = "Mezők"; editor.append(fieldHeading);
    if (restoredConflict) {
      const warning = document.createElement("p"); warning.setAttribute("role", "alert");
      warning.textContent = "A szerveren újabb űrlapverzió található. A helyi piszkozat megmaradt, de mentés előtt az ütközést fel kell oldani.";
      const reload = document.createElement("button"); reload.type = "button"; reload.textContent = "Helyi piszkozat elvetése és frissítés";
      reload.onclick = async () => {
        if (locked || disposed) return;
        if (!confirm("Elveted a helyi űrlappiszkozatot és betöltöd a szerveren mentett verziót?")) return;
        discardOwnDraft(selected.id); dirty = false; restoredConflict = false;
        selected.definition = clone(serverDefinition); expectedVersion = Number(selected.currentVersion);
        renderEditor(); notifyDefinition();
        try { await selectForm(selected.id); } catch (error) { announce(error.message); }
      };
      editor.append(warning, reload);
    }
    const quickActions = document.createElement("div"); quickActions.className = "form-inspector-quick-actions";
    quickActions.setAttribute("role", "group"); quickActions.setAttribute("aria-label", "Űrlapmező gyors hozzáadása");
    for (const type of FORM_PALETTE_TYPES) {
      const button = document.createElement("button"); button.type = "button"; button.dataset.formPaletteAction = type;
      button.textContent = type === "submit" ? "Küldés gomb feliratának szerkesztése" : `${FORM_PALETTE_LABELS[type]} hozzáadása`;
      button.onclick = () => invoke(type); quickActions.append(button);
    }
    editor.append(quickActions);
    const showGroupControls = sameHistoryContext(selected.historyContext, selected.historyContext);
    const groupPanel = document.createElement("section"); groupPanel.className = "form-inspector-group-actions";
    groupPanel.setAttribute("role", "group"); groupPanel.setAttribute("aria-label", "Kijelölt űrlapmezők műveletei");
    const groupHelp = document.createElement("p"); groupHelp.className = "content-field-help";
    groupHelp.textContent = "Jelölj ki mezőket a sorok jelölőnégyzeteivel; másoláskor a kijelölt feltételforrás és függő mező másolata összekapcsolódik. A műveletek csak a helyi piszkozatot változtatják.";
    const groupCount = document.createElement("p"); groupCount.setAttribute("role", "status"); groupCount.setAttribute("aria-live", "polite");
    const selectionActions = document.createElement("div"); selectionActions.className = "form-inspector-field-order-actions";
    const selectAllFields = document.createElement("button"); selectAllFields.type = "button"; selectAllFields.textContent = "Összes mező kijelölése";
    const clearSelection = document.createElement("button"); clearSelection.type = "button"; clearSelection.textContent = "Kijelölés megszüntetése";
    selectionActions.append(selectAllFields, clearSelection);
    const groupActions = document.createElement("div"); groupActions.className = "form-inspector-field-order-actions";
    const groupButtons = new Map(), fieldSelectionControls = [];
    const activeGroup = () => groupPanel.isConnected && editor.contains(groupPanel) && selected?.definition === definition;
    const currentGroupIds = () => definition.fields.filter(field => fieldGroupSelection.has(field)).map(field => field.id);
    const groupActionState = (ids, action, constraintsValid = fieldConstraintsValid()) => {
      const state = groupEditorState();
      if (!state.enabled) return state;
      if (action === "duplicate" && !constraintsValid) return unavailable("Másolás előtt javítsd az űrlap érvénytelen mezőit és beállításait.");
      return getFormFieldGroupActionState(definition, ids, action, {fileUploadsEnabled: canUploadFiles});
    };
    const runGroupAction = (ids, action, {focusGroup = true} = {}) => {
      if (!activeGroup()) return;
      const state = groupActionState(ids, action);
      if (!state.enabled) { announce(state.reason); return; }
      if (action === "delete") {
        const impact = state.dependentCount ? ` ${state.dependentCount} megmaradó mező feltétele is törlődik (${definition.fields.filter(field => !ids.includes(field.id) && formFieldDependsOn(field,new Set(ids))).map(field => field.label).join(", ")}).` : "";
        if (!confirm(`Törlöd a kijelölt ${state.selectedCount} mezőt a helyi űrlappiszkozatból?${impact} Ez nem menti és nem publikálja az űrlapot.`)) return;
        if (!activeGroup() || !groupActionState(ids, action).enabled) return;
      }
      const plan = planFormFieldGroupAction(definition, ids, action, {fileUploadsEnabled: canUploadFiles});
      if (!plan) { announce("A kijelölt mezők művelete nem hajtható végre."); return; }
      definition.fields = plan.fields;
      fieldGroupSelection = new Set(definition.fields.filter(field => plan.selectedIds.includes(field.id)));
      markDirty(); renderEditor();
      if (action === "duplicate") focusFieldControl(plan.selectedIds[0], "Mezőcímke");
      else if (focusGroup) {
        const nextButton = editor.querySelector(`button[data-form-group-action="${action}"]`);
        if (nextButton && !nextButton.disabled) nextButton.focus();
        else if (action === "delete") editor.querySelector('button[data-form-group-select-all]')?.focus();
        else if (plan.selectedIds.length) focusFieldControl(plan.selectedIds[0], "Mezőcímke");
      }
      if (fieldConstraintsValid()) announce(action === "duplicate" ? `${plan.selectedIds.length} mező másolva a helyi piszkozatba. Az űrlapot külön kell menteni és publikálni.`
        : action === "delete" ? `${ids.length} mező törölve a helyi piszkozatból.${plan.clearedConditions.length ? ` ${plan.clearedConditions.length} megmaradó mező feltétele törölve.` : ""} Az űrlapot külön kell menteni és publikálni.`
        : "A kijelölt mezők sorrendje módosult a helyi piszkozatban. Az űrlapot külön kell menteni és publikálni.");
    };
    selectAllFields.dataset.formGroupSelectAll = "true";
    selectAllFields.onclick = () => {
      if (!activeGroup() || !groupEditorState().enabled) return;
      fieldGroupSelection = new Set(definition.fields); refreshFieldGroups();
      if (selectAllFields.disabled) clearSelection.focus();
    };
    clearSelection.onclick = () => {
      if (!activeGroup() || !groupEditorState().enabled) return;
      fieldGroupSelection.clear(); refreshFieldGroups();
      if (clearSelection.disabled) selectAllFields.focus();
    };
    for (const [action, label] of [["duplicate", "Kijelölt mezők másolása"], ["up", "Kijelölt mezők feljebb"], ["down", "Kijelölt mezők lejjebb"], ["delete", "Kijelölt mezők törlése"]]) {
      const button = document.createElement("button"); button.type = "button"; button.textContent = label; button.dataset.formGroupAction = action;
      button.onclick = () => runGroupAction(currentGroupIds(), action);
      groupButtons.set(action, button); groupActions.append(button);
    }
    groupPanel.append(groupHelp, groupCount, selectionActions, groupActions); if (showGroupControls) editor.append(groupPanel);
    refreshFieldGroups = () => {
      const ids = currentGroupIds(), constraintsValid = fieldConstraintsValid(), base = groupEditorState();
      const countText = `${ids.length} / ${definition.fields.length} mező kijelölve.` + (!base.enabled ? ` ${base.reason}` : "");
      if (groupCount.textContent !== countText) groupCount.textContent = countText;
      selectAllFields.disabled = !base.enabled || ids.length === definition.fields.length;
      clearSelection.disabled = !base.enabled || !ids.length;
      for (const [action, button] of groupButtons) {
        const state = groupActionState(ids, action, constraintsValid);
        button.disabled = !state.enabled; button.title = state.reason;
      }
      for (const {field, checkbox, caption, duplicate} of fieldSelectionControls) {
        const label = `${field.label} (${field.id})`;
        checkbox.checked = fieldGroupSelection.has(field); checkbox.disabled = !base.enabled;
        checkbox.setAttribute("aria-label", `Mező kijelölése: ${label}`); caption.textContent = `Kijelölés: ${label}`;
        const state = groupActionState([field.id], "duplicate", constraintsValid);
        duplicate.disabled = !state.enabled; duplicate.title = state.reason; duplicate.setAttribute("aria-label", `Mező másolása: ${label}`);
      }
    };
    const refreshConditionControls = [];
    const refreshConditions = () => { for (const refresh of refreshConditionControls) refresh(); };
    definition.fields.forEach((field, index) => {
      const card = document.createElement("fieldset"); card.className = "form-inspector-field-card";
      card.dataset.formFieldId = field.id;
      const legend = document.createElement("legend"); legend.textContent = `Mező ${index + 1}`; card.append(legend);
      const selectionLabel = document.createElement("label"); selectionLabel.className = "form-inspector-checkbox form-inspector-field-selection";
      const selectionCheckbox = document.createElement("input"); selectionCheckbox.type = "checkbox"; selectionCheckbox.dataset.formFieldSelection = "true";
      const selectionCaption = document.createElement("span");
      selectionLabel.append(selectionCheckbox, selectionCaption); if (showGroupControls) card.append(selectionLabel);
      selectionCheckbox.onchange = () => {
        if (!activeGroup() || !groupEditorState().enabled || !definition.fields.includes(field)) { selectionCheckbox.checked = fieldGroupSelection.has(field); return; }
        if (selectionCheckbox.checked) fieldGroupSelection.add(field); else fieldGroupSelection.delete(field);
        refreshFieldGroups();
      };
      const idInput = control("input", "Belső mezőazonosító", field.id, { maxLength: 40 });
      idInput.input.onchange = () => {
        const previousId = field.id;
        const nextId = idInput.input.value.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "-").replace(/^[^a-z]+/, "field-").slice(0, 40);
        // Keep dependency identities unambiguous. Standalone duplicate IDs can
        // still be corrected in the local draft, but may not hijack a source.
        const hasDependency = definition.fields.some(candidate =>
          formFieldDependsOn(candidate,new Set([previousId,nextId])));
        if (hasDependency && (!nextId || definition.fields.some(candidate => candidate !== field && candidate.id === nextId))) {
          idInput.input.value = previousId;
          announce("A feltételforrás mezőazonosítójának egyedinek és nem üresnek kell lennie.");
          return;
        }
        field.id = nextId;
        idInput.input.value = field.id; card.dataset.formFieldId = field.id;
        for (const candidate of definition.fields) remapFormFieldConditions(candidate,new Map([[previousId,field.id]]));
        refreshConditions(); markDirty();
      };
      const labelInput = control("input", "Mezőcímke", field.label, { maxLength: 120 });
      labelInput.input.oninput = () => { field.label = labelInput.input.value; refreshConditions(); markDirty(); };
      const typeLabel = document.createElement("label"); typeLabel.className = "form-inspector-field";
      const typeCaption = document.createElement("span"); typeCaption.textContent = "Mezőtípus";
      const type = document.createElement("select"); type.setAttribute("aria-label", "Mezőtípus");
      for (const [value, title] of FIELD_TYPES) {
        if (value === "file" && !canUploadFiles && field.type !== "file") continue;
        const option = document.createElement("option"); option.value = value; option.textContent = title;
        if (value === "file" && !canUploadFiles) option.disabled = true;
        type.append(option);
      }
      type.value = field.type;
      type.onchange = () => {
        const focusFieldId = field.id;
        const previousType = field.type;
        const groupDependents=definition.fields.filter(candidate=>(candidate.conditionGroup||candidate.condition?.operator==="not_equals")&&formFieldDependsOn(candidate,new Set([field.id])));
        if(previousType!==type.value&&groupDependents.length&&(!groupEditorState().enabled||!confirm(`A mezőtípus megváltoztatása ${groupDependents.length} feltételt/feltételcsoportot töröl a helyi piszkozatból. Folytatod?`))){type.value=previousType;return;}
        let invalidatedConditions = false;
        field.type = type.value;
        if (field.type === "file" && definition.fields.filter(candidate => candidate !== field && candidate.type === "file").length >= 3) {
          field.type = previousType; type.value = previousType;
          announce("Egy űrlapon legfeljebb három fájlmező használható.");
          return;
        }
        if (previousType !== field.type) delete field.defaultValue;
        if (previousType !== field.type && (previousType === "date" || previousType === "datetime" || field.type === "date" || field.type === "datetime")) {
          delete field.minDate; delete field.maxDate;
        }
        if (field.type === "slider") {
          if (previousType === "number") { delete field.min; delete field.max; }
          definition.schemaVersion = Math.max(definition.schemaVersion || 1, 3);
          field.min ??= 0; field.max ??= 100; field.step ??= 1;
        } else if (previousType === "slider" || previousType === "number") {
          delete field.min; delete field.max; delete field.step;
        }
        if (previousType !== field.type) {
          const dependent = definition.fields.filter(candidate => formFieldDependsOn(candidate,new Set([field.id])));
          for (const candidate of dependent) clearFormFieldCondition(candidate);
          invalidatedConditions = dependent.length > 0;
        }
        if ((field.type === "select" || field.type === "radio" || field.type === "checkbox_group") && !field.options?.length) field.options = ["Első választás"];
        if (field.type === "checkbox_group") definition.schemaVersion = Math.max(definition.schemaVersion || 1, 6);
        if (field.type === "datetime") definition.schemaVersion = Math.max(definition.schemaVersion || 1, 7);
        if (field.type === "file") definition.schemaVersion = Math.max(definition.schemaVersion || 1, 10);
        if (field.type !== "select" && field.type !== "radio" && field.type !== "checkbox_group") delete field.options;
        if (["text", "email", "tel", "url", "textarea"].includes(field.type)) {
          const limit = field.type === "url" ? 2_048 : field.type === "tel" ? 40 : field.type === "email" ? 254 : 4_000;
          const fallback = field.type === "url" ? 2_048 : field.type === "textarea" ? 2_000 : field.type === "email" ? 254 : field.type === "tel" ? 40 : 500;
          field.maxLength = Math.max(1, Math.min(limit, field.maxLength ?? fallback));
        } else { delete field.maxLength; delete field.minLength; }
        renderEditor(); markDirty();
        if (invalidatedConditions) announce("A feltétel forrásának típusa megváltozott; az érintett mezők feltételeit újra be kell állítani.");
        focusFieldControl(focusFieldId, "Mezőtípus");
      };
      typeLabel.append(typeCaption, type);
      if (field.type === "file") {
        const uploadPolicy = document.createElement("small"); uploadPolicy.className = "form-inspector-preview-notice";
        uploadPolicy.setAttribute("role", "note");
        uploadPolicy.textContent = canUploadFiles
          ? "Egy fájl, legfeljebb 5 MiB; JPEG, PNG, WebP vagy PDF. A fájlt a beküldéshez privát tárba továbbítjuk, az előnézet nem tölt fel és nem mutat fájltartalmat."
          : "A fájlmező-kiszolgálás jelenleg nincs aktiválva; ezt a mezőt most nem lehet menteni vagy publikálni.";
        typeLabel.append(uploadPolicy);
      }
      const requiredLabel = document.createElement("label"); requiredLabel.className = "form-inspector-checkbox";
      const required = document.createElement("input"); required.type = "checkbox"; required.checked = field.required; required.setAttribute("aria-label", "Kötelező mező");
      required.onchange = () => { field.required = required.checked; markDirty(); };
      requiredLabel.append(required, document.createTextNode("Kötelező"));
      const helpInput = control("input", "Súgó a mezőhöz", field.helpText || "", { maxLength: 240 });
      helpInput.input.oninput = () => { field.helpText = helpInput.input.value; markDirty(); };
      const maxTextLength = field.type === "email" ? 254 : field.type === "url" ? 2_048 : field.type === "tel" ? 40 : 4_000;
      const defaultTextLength = field.type === "email" ? 254 : field.type === "textarea" ? 2_000 : field.type === "url" ? 2_048 : field.type === "tel" ? 40 : 500;
      const lengthInput = control("input", "Maximális karakterszám", Math.min(field.maxLength ?? defaultTextLength, maxTextLength), { type: "number", maxLength: 4 });
      lengthInput.input.min = "1"; lengthInput.input.max = String(maxTextLength);
      card.append(idInput.wrapper, labelInput.wrapper, typeLabel, requiredLabel, helpInput.wrapper);
      if (["text", "email", "tel", "url", "textarea"].includes(field.type)) {
        const minimumTextLength = control("input", "Minimális karakterszám", field.minLength ?? "", { type: "number", maxLength: 4 });
        minimumTextLength.input.min = "1";
        const updateMinimumLengthBound = () => {
          const effectiveMax = field.maxLength ?? (field.type === "email" ? 254 : field.type === "textarea" ? 4_000 : field.type === "tel" ? 40 : 500);
          minimumTextLength.input.max = String(Math.min(effectiveMax, maxTextLength));
        };
        updateMinimumLengthBound();
        lengthInput.input.onchange = () => {
          field.maxLength = Math.max(1, Math.min(maxTextLength, Number(lengthInput.input.value) || defaultTextLength));
          lengthInput.input.value = String(field.maxLength); updateMinimumLengthBound(); markDirty();
        };
        minimumTextLength.input.onchange = () => {
          if (minimumTextLength.input.value === "") delete field.minLength;
          else field.minLength = Number(minimumTextLength.input.value);
          if (field.minLength !== undefined) definition.schemaVersion = Math.max(definition.schemaVersion || 1, 5);
          markDirty();
        };
        card.append(lengthInput.wrapper, minimumTextLength.wrapper);
      }
      let defaultEnabledInput = null;
      let defaultValueEditor = null;
      if (field.type === "select" || field.type === "radio" || field.type === "checkbox_group") {
        const optionsInput = control("textarea", "Választások (soronként egy)", (field.options || []).join("\n"), { maxLength: 2_400 });
        optionsInput.input.rows = 4;
        optionsInput.input.oninput = () => {
          field.options = optionsInput.input.value.split("\n").map(value => value.trim()).filter(Boolean).slice(0, 20);
          if (Object.hasOwn(field, "defaultValue")) {
            if (field.type === "checkbox_group") {
              field.defaultValue = field.defaultValue.filter(value => field.options.includes(value));
              if (!field.defaultValue.length) delete field.defaultValue;
            } else if (!field.options.includes(field.defaultValue)) delete field.defaultValue;
            if (!Object.hasOwn(field, "defaultValue") && defaultEnabledInput) {
              defaultEnabledInput.checked = false;
              defaultPrivacyHint.hidden = true;
            }
          }
          // Choice inputs must reflect the current option list, even when
          // an existing default remains valid after an option is added.
          if (defaultEnabledInput?.checked || defaultValueEditor) renderDefaultEditor();
          refreshConditions(); markDirty();
        };
        card.append(optionsInput.wrapper);
      }
      const defaultSetting = document.createElement("div"); defaultSetting.className = "form-inspector-default";
      const defaultToggleLabel = document.createElement("label"); defaultToggleLabel.className = "form-inspector-checkbox";
      defaultEnabledInput = document.createElement("input"); defaultEnabledInput.type = "checkbox";
      defaultEnabledInput.checked = Object.hasOwn(field, "defaultValue");
      defaultEnabledInput.setAttribute("aria-label", "Alapérték beállítása");
      defaultToggleLabel.append(defaultEnabledInput, document.createTextNode("Alapérték megadása"));
      const defaultPrivacyHint = document.createElement("p"); defaultPrivacyHint.className = "form-inspector-status";
      defaultPrivacyHint.textContent = "Az érték minden látogatónak megjelenik a publikált űrlapon, és az üresen hagyott mező válaszaként is bekerül a beküldésbe.";
      defaultPrivacyHint.hidden = !defaultEnabledInput.checked;
      const renderDefaultEditor = () => {
        defaultValueEditor?.remove(); defaultValueEditor = null;
        if (!defaultEnabledInput.checked) return;
        const current = field.defaultValue;
        if (["select", "radio"].includes(field.type)) {
          const defaultControl = control("select", "Alapérték", current ?? "");
          const empty = document.createElement("option"); empty.value = ""; empty.textContent = "Válassz…"; defaultControl.input.append(empty);
          for (const value of field.options || []) { const option = document.createElement("option"); option.value = value; option.textContent = value; defaultControl.input.append(option); }
          defaultControl.input.value = typeof current === "string" ? current : "";
          defaultControl.input.onchange = () => { field.defaultValue = defaultControl.input.value; markDirty(); renderPreview(); };
          defaultValueEditor = defaultControl.wrapper;
        } else if (field.type === "checkbox_group") {
          const group = document.createElement("fieldset"); group.className = "form-inspector-field-card";
          const legend = document.createElement("legend"); legend.textContent = "Alapérték"; group.append(legend);
          for (const value of field.options || []) {
            const choice = document.createElement("label"); choice.className = "form-inspector-checkbox";
            const input = document.createElement("input"); input.type = "checkbox"; input.setAttribute("aria-label", `Alapérték: ${value}`);
            input.checked = Array.isArray(current) && current.includes(value);
            input.onchange = () => {
              const next = new Set(Array.isArray(field.defaultValue) ? field.defaultValue : []);
              if (input.checked) next.add(value); else next.delete(value);
              field.defaultValue = (field.options || []).filter(option => next.has(option)); markDirty(); renderPreview();
            };
            choice.append(input, document.createTextNode(value)); group.append(choice);
          }
          defaultValueEditor = group;
        } else {
          const isBoolean = field.type === "checkbox";
          const typeName = isBoolean ? "checkbox" : ["number", "slider"].includes(field.type) ? "number" : ({ email: "email", tel: "tel", url: "url", date: "date", datetime: "datetime-local" })[field.type] || "text";
          const initial = isBoolean ? false : ["number", "slider"].includes(field.type)
            ? (field.type === "slider" ? field.min : Math.max(field.min ?? -1_000_000_000_000, Math.min(field.max ?? 1_000_000_000_000, 0))) : "";
          const defaultControl = control("input", "Alapérték", isBoolean ? "" : current ?? initial, { type: typeName, maxLength: field.type === "url" ? 2048 : field.type === "email" ? 254 : field.type === "tel" ? 40 : 4000 });
          if (isBoolean) defaultControl.input.checked = current === true;
          if (field.type === "number") {
            defaultControl.input.step = "any";
            if (Number.isFinite(field.min)) defaultControl.input.min = String(field.min);
            if (Number.isFinite(field.max)) defaultControl.input.max = String(field.max);
          }
          if (field.type === "slider") {
            defaultControl.input.step = String(field.step); defaultControl.input.min = String(field.min); defaultControl.input.max = String(field.max);
          }
          if (field.type === "date" || field.type === "datetime") {
            if (typeof field.minDate === "string") defaultControl.input.min = field.minDate;
            if (typeof field.maxDate === "string") defaultControl.input.max = field.maxDate;
          }
          defaultControl.input.oninput = () => {
            field.defaultValue = isBoolean ? defaultControl.input.checked : typeName === "number"
              ? defaultControl.input.value === "" ? Number.NaN : Number(defaultControl.input.value) : defaultControl.input.value;
            markDirty();
          };
          defaultControl.input.onchange = () => renderPreview();
          defaultValueEditor = defaultControl.wrapper;
        }
        defaultSetting.append(defaultValueEditor);
      };
      defaultEnabledInput.onchange = () => {
        defaultPrivacyHint.hidden = !defaultEnabledInput.checked;
        if (defaultEnabledInput.checked) {
          definition.schemaVersion = Math.max(definition.schemaVersion || 1, 9);
          field.defaultValue = field.type === "checkbox" ? false : field.type === "checkbox_group" ? [] : ["number", "slider"].includes(field.type) ?
            (field.type === "slider" ? field.min : Math.max(field.min ?? -1_000_000_000_000, Math.min(field.max ?? 1_000_000_000_000, 0))) : "";
          renderDefaultEditor();
          markDirty();
          defaultValueEditor?.querySelector("[aria-label]")?.focus();
        } else { delete field.defaultValue; renderDefaultEditor(); markDirty(); }
      };
      defaultSetting.append(defaultToggleLabel);
      defaultSetting.append(defaultPrivacyHint);
      if (defaultEnabledInput.checked) renderDefaultEditor();
      if (field.type !== "file") card.append(defaultSetting);
      if (field.type === "slider") {
        const minInput = control("input", "Csúszka minimumértéke", field.min ?? 0, { type: "number", maxLength: 16 });
        const maxInput = control("input", "Csúszka maximumértéke", field.max ?? 100, { type: "number", maxLength: 16 });
        const stepInput = control("input", "Csúszka lépésköze", field.step ?? 1, { type: "number", maxLength: 16 });
        for (const input of [minInput.input, maxInput.input, stepInput.input]) input.step = "any";
        minInput.input.onchange = () => { field.min = minInput.input.value === "" ? NaN : Number(minInput.input.value); markDirty(); };
        maxInput.input.onchange = () => { field.max = maxInput.input.value === "" ? NaN : Number(maxInput.input.value); markDirty(); };
        stepInput.input.onchange = () => { field.step = stepInput.input.value === "" ? NaN : Number(stepInput.input.value); markDirty(); };
        card.append(minInput.wrapper, maxInput.wrapper, stepInput.wrapper);
      } else if (field.type === "number") {
        const minInput = control("input", "Szám minimumértéke", field.min ?? "", { type: "number", maxLength: 16 });
        const maxInput = control("input", "Szám maximumértéke", field.max ?? "", { type: "number", maxLength: 16 });
        for (const input of [minInput.input, maxInput.input]) {
          input.step = "any"; input.min = "-1000000000000"; input.max = "1000000000000";
        }
        minInput.input.onchange = () => {
          if (minInput.input.value === "") delete field.min;
          else field.min = Number(minInput.input.value);
          if (minInput.input.value !== "" || maxInput.input.value !== "") definition.schemaVersion = Math.max(definition.schemaVersion || 1, 4);
          markDirty();
        };
        maxInput.input.onchange = () => {
          if (maxInput.input.value === "") delete field.max;
          else field.max = Number(maxInput.input.value);
          if (minInput.input.value !== "" || maxInput.input.value !== "") definition.schemaVersion = Math.max(definition.schemaVersion || 1, 4);
          markDirty();
        };
        card.append(minInput.wrapper, maxInput.wrapper);
      } else if (field.type === "date" || field.type === "datetime") {
        const boundType = field.type === "date" ? "date" : "datetime-local";
        const boundLabel = field.type === "date" ? "Dátum" : "Dátum és idő";
        const minInput = control("input", `${boundLabel} minimuma`, field.minDate ?? "", { type: boundType });
        const maxInput = control("input", `${boundLabel} maximuma`, field.maxDate ?? "", { type: boundType });
        const updateBounds = () => {
          if (minInput.input.value === "") delete field.minDate;
          else field.minDate = minInput.input.value;
          if (maxInput.input.value === "") delete field.maxDate;
          else field.maxDate = maxInput.input.value;
          if (field.minDate !== undefined || field.maxDate !== undefined) definition.schemaVersion = Math.max(definition.schemaVersion || 1, 11);
          const defaultDateInput = defaultValueEditor?.querySelector(`input[type="${boundType}"]`);
          if (defaultDateInput) {
            if (field.minDate === undefined) defaultDateInput.removeAttribute("min");
            else defaultDateInput.min = field.minDate;
            if (field.maxDate === undefined) defaultDateInput.removeAttribute("max");
            else defaultDateInput.max = field.maxDate;
          }
          markDirty();
        };
        minInput.input.onchange = updateBounds;
        maxInput.input.onchange = updateBounds;
        card.append(minInput.wrapper, maxInput.wrapper);
      }
      const conditionLabel = document.createElement("label"); conditionLabel.className = "form-inspector-field";
      const conditionCaption = document.createElement("span"); conditionCaption.textContent = "Feltételes megjelenítés";
      const conditionSource = document.createElement("select"); conditionSource.setAttribute("aria-label", "Feltétel forrása");
      const conditionValue = document.createElement("select"); conditionValue.setAttribute("aria-label", "Feltétel értéke");
      const conditionOperator = control("select","Feltétel operátora","");
      const conditionHelp = document.createElement("small"); conditionHelp.className = "form-inspector-preview-notice";
      const conditionHelpId = `${conditionDescriptionPrefix}-${index}`;
      conditionHelp.id = conditionHelpId;
      conditionSource.setAttribute("aria-describedby", conditionHelpId);
      conditionValue.setAttribute("aria-describedby", conditionHelpId);
      conditionOperator.input.setAttribute("aria-describedby",conditionHelpId);
      const conditionGroupPanel = document.createElement("section"); conditionGroupPanel.className = "form-inspector-condition-group";
      conditionGroupPanel.setAttribute("role","group"); conditionGroupPanel.setAttribute("aria-label","Több feltétel szerkesztése");
      const conditionGroupAttached = () => selected?.definition === definition && card.isConnected && editor.contains(card) && groupEditorState().enabled;
      const sourceCandidates = () => definition.fields.some(candidate => candidate !== field && formFieldDependsOn(candidate,new Set([field.id]))) ? []
        : definition.fields.filter(candidate => validConditionSource(field,candidate) && formFieldId.test(candidate.id) && definition.fields.filter(other=>other.id===candidate.id).length===1);
      const sameRule = (left,right) => left?.fieldId===right?.fieldId && left?.equals===right?.equals && ruleOperator(left)===ruleOperator(right);
      const availableRuleChoices = (source,rules,operator="equals") => source&&conditionOperators(source).includes(operator)
        ? conditionChoices(source).filter(([value]) => !rules.some(rule=>sameRule(rule,makeConditionRule(source,value,operator)))) : [];
      const nextSourceRule = (source,rules,preferred="equals") => {
        for(const operator of [preferred,...conditionOperators(source).filter(value=>value!==preferred)]){
          const option=availableRuleChoices(source,rules,operator)[0];
          if(option)return makeConditionRule(source,option[0],operator);
        }
        return null;
      };
      const nextRule = (rules) => {
        const candidates=sourceCandidates().sort((a,b)=>Number(rules.some(rule=>rule?.fieldId===a.id))-Number(rules.some(rule=>rule?.fieldId===b.id)));
        for(const source of candidates){
          // Keep the existing equality-first defaults until no equality is available.
          const candidate=nextSourceRule(source,rules);
          if(candidate)return candidate;
        }
        return null;
      };
      const groupRuleCommit = (mode,rules,focusName) => {
        if(!conditionGroupAttached())return;
        clearFormFieldCondition(field);
        if(rules.length===1){field.condition=rules[0];definition.schemaVersion=Math.max(definition.schemaVersion||1,2);}
        else if(rules.length>=2){field.conditionGroup={mode,rules};definition.schemaVersion=Math.max(definition.schemaVersion||1,MULTIPLE_FORM_CONDITIONS_SCHEMA_VERSION);}
        if(rules.some(rule=>rule?.operator==="not_equals"))definition.schemaVersion=Math.max(definition.schemaVersion||1,NEGATED_FORM_CONDITIONS_SCHEMA_VERSION);
        markDirty();renderEditor();if(focusName)focusFieldControl(field.id,focusName);
      };
      const appendOption = (select,value,title) => {const option=document.createElement("option");option.value=value;option.textContent=title;select.append(option);};
      const refreshGroupConditions = () => {
        conditionGroupPanel.replaceChildren();
        const group=field.conditionGroup;
        conditionLabel.hidden=Boolean(group);conditionLabel.style.display=group?"none":"";
        if(!showGroupControls)return;
        const rules=formConditionRules(field),candidate=nextRule(rules);
        if(group){
          const modeLabel=document.createElement("label");modeLabel.className="form-inspector-field";
          const modeCaption=document.createElement("span");modeCaption.textContent="Megjelenítés szabálya";
          const mode=document.createElement("select");mode.setAttribute("aria-label","Feltételcsoport módja");
          appendOption(mode,"all","Minden feltétel teljesül (ÉS)");appendOption(mode,"any","Bármelyik feltétel teljesül (VAGY)");mode.value=group.mode;
          mode.onchange=()=>{if(["all","any"].includes(mode.value))groupRuleCommit(mode.value,structuredClone(rules),"Feltételcsoport módja");};
          modeLabel.append(modeCaption,mode);conditionGroupPanel.append(modeLabel);
          rules.forEach((rule,ruleIndex)=>{
            const otherRules=rules.filter((_,index)=>index!==ruleIndex),row=document.createElement("div");row.className="form-inspector-condition-rule";
            const sourceControl=control("select",`Feltétel ${ruleIndex+1} forrása`,"");
            // control() uses generic labeled native controls; values are IDs, never code.
            const sources=sourceCandidates().filter(source=>source.id===rule?.fieldId||nextSourceRule(source,otherRules));
            for(const source of sources)appendOption(sourceControl.input,source.id,`${source.label} (${source.id})`);
            const currentSource=sources.find(source=>source.id===rule?.fieldId);
            if(!currentSource)appendOption(sourceControl.input,rule?.fieldId||"","Érvénytelen forrás — válassz újat");
            sourceControl.input.value=rule?.fieldId||"";
            sourceControl.input.setAttribute("aria-invalid",String(!currentSource));
            const operatorControl=control("select",`Feltétel ${ruleIndex+1} operátora`,"");
            const currentOperator=ruleOperator(rule);
            const operators=conditionOperators(currentSource);
            for(const operator of operators){
              appendOption(operatorControl.input,operator,operatorLabel(currentSource,operator));
              // Never silently change the target value when switching operators.
              operatorControl.input.lastElementChild.disabled=operator!==currentOperator&&
                !availableRuleChoices(currentSource,otherRules,operator).some(([value])=>value===String(rule?.equals));
            }
            if(!operators.includes(currentOperator))appendOption(operatorControl.input,currentOperator,"Érvénytelen operátor");
            operatorControl.input.value=currentOperator;
            operatorControl.input.disabled=!currentSource||(!canNegateFormCondition(currentSource)&&currentOperator!=="not_equals");
            const valueControl=control("select",`Feltétel ${ruleIndex+1} értéke`,"");
            const choices=currentSource?availableRuleChoices(currentSource,otherRules,currentOperator):[];
            for(const [value,title] of choices)appendOption(valueControl.input,value,title);
            const validValue=currentSource&&choices.some(([value])=>value===String(rule?.equals))&&validConditionValue(currentSource,rule?.equals);
            if(!validValue)appendOption(valueControl.input,"","Érvénytelen választás — válassz újat");
            valueControl.input.value=validValue?String(rule.equals):"";valueControl.input.disabled=!currentSource;
            valueControl.input.setAttribute("aria-invalid",String(!validValue));
            sourceControl.input.onchange=()=>{
              const source=sourceCandidates().find(candidate=>candidate.id===sourceControl.input.value),candidate=source&&nextSourceRule(source,otherRules,currentOperator);
              if(!candidate)return;const next=structuredClone(rules);next[ruleIndex]=candidate;
              groupRuleCommit(group.mode,next,`Feltétel ${ruleIndex+1} értéke`);
            };
            operatorControl.input.onchange=()=>{
              const operator=operatorControl.input.value;
              if(!currentSource||!availableRuleChoices(currentSource,otherRules,operator).some(([value])=>value===String(rule?.equals)))return;
              const next=structuredClone(rules);next[ruleIndex]=makeConditionRule(currentSource,String(rule.equals),operator);
              groupRuleCommit(group.mode,next,`Feltétel ${ruleIndex+1} operátora`);
            };
            valueControl.input.onchange=()=>{
              if(!currentSource||!choices.some(([value])=>value===valueControl.input.value))return;
              const candidate=makeConditionRule(currentSource,valueControl.input.value,currentOperator);
              if(!validConditionValue(currentSource,candidate.equals)||otherRules.some(other=>sameRule(other,candidate)))return;
              const next=structuredClone(rules);next[ruleIndex]=candidate;groupRuleCommit(group.mode,next,`Feltétel ${ruleIndex+1} értéke`);
            };
            const removeRule=document.createElement("button");removeRule.type="button";removeRule.textContent=`${ruleIndex+1}. feltétel törlése`;
            removeRule.setAttribute("aria-label",`Feltétel ${ruleIndex+1} törlése`);removeRule.onclick=()=>groupRuleCommit(group.mode,structuredClone(otherRules),otherRules.length===1?"Feltétel forrása":"Feltételcsoport módja");
            row.append(sourceControl.wrapper,operatorControl.wrapper,valueControl.wrapper,removeRule);conditionGroupPanel.append(row);
          });
        }
        const addRule=document.createElement("button");addRule.type="button";addRule.textContent="További feltétel hozzáadása";addRule.setAttribute("aria-label",`${field.label}: További feltétel hozzáadása`);
        addRule.disabled=!rules.length||rules.length>=MAX_FORM_CONDITION_RULES||!candidate||Boolean(getFormConditionError(definition))||locked||restoredConflict||selected.status==="archived";
        addRule.title=`Legfeljebb ${MAX_FORM_CONDITION_RULES} különböző feltétel; előbb állíts be egy feltételt.`;
        addRule.onclick=()=>{if(!addRule.disabled&&candidate)groupRuleCommit(group?.mode||"all",[...structuredClone(rules),candidate],`Feltétel ${rules.length+1} forrása`);};
        conditionGroupPanel.append(addRule);
      };
      const refreshCondition = () => {
        const usedAsSource = definition.fields.some(candidate => candidate !== field && formFieldDependsOn(candidate,new Set([field.id])));
        const sources = usedAsSource ? [] : definition.fields.filter(candidate =>
          validConditionSource(field, candidate) && /^[a-z][a-z0-9_-]{0,39}$/.test(candidate.id) &&
          definition.fields.filter(other => other.id === candidate.id).length === 1);
        conditionSource.replaceChildren();
        const noCondition = document.createElement("option"); noCondition.value = ""; noCondition.textContent = "Mindig látható"; conditionSource.append(noCondition);
        for (const candidate of sources) {
          const option = document.createElement("option"); option.value = candidate.id; option.textContent = `${candidate.label} (${candidate.id})`; conditionSource.append(option);
        }
        const invalidSource = Boolean(field.condition && !sources.some(candidate => candidate.id === field.condition.fieldId));
        if (invalidSource) {
          const invalid = document.createElement("option"); invalid.value = field.condition.fieldId; invalid.textContent = "Érvénytelen forrás — válassz újat vagy töröld a feltételt"; conditionSource.append(invalid);
        }
        conditionSource.value = field.condition?.fieldId || "";
        conditionSource.disabled = usedAsSource && !field.condition;
        conditionSource.setAttribute("aria-invalid", String(invalidSource));

        conditionValue.replaceChildren();
        const source = sources.find(candidate => candidate.id === field.condition?.fieldId);
        conditionValue.disabled = !source;
        const operator=ruleOperator(field.condition);
        conditionOperator.wrapper.hidden=!showGroupControls||Boolean(field.conditionGroup)||!source||(!canNegateFormCondition(source)&&operator!=="not_equals");
        conditionOperator.wrapper.style.display=conditionOperator.wrapper.hidden?"none":"";
        conditionOperator.input.replaceChildren();
        for(const option of conditionOperators(source))appendOption(conditionOperator.input,option,operatorLabel(source,option));
        if(!conditionOperators(source).includes(operator))appendOption(conditionOperator.input,operator,"Érvénytelen operátor");
        conditionOperator.input.value=operator;
        // Loading/saving uses the editor-wide inert state, not a persistent
        // disabled bit on this control: selectForm renders before loading ends.
        conditionOperator.input.disabled=conditionOperator.wrapper.hidden||locked||restoredConflict||selected.status==="archived";
        const choices = source ? conditionChoices(source) : [];
        for (const [value, label] of choices) {
          const option = document.createElement("option"); option.value = value; option.textContent = label; conditionValue.append(option);
        }
        const current = field.condition?.equals;
        const invalidValue = Boolean(source && !validConditionValue(source, current));
        if (invalidValue) {
          const invalid = document.createElement("option");
          // The placeholder has no real choice value and cannot become a rule.
          invalid.value = ""; invalid.textContent = "Korábbi választás — válassz érvényes értéket"; invalid.disabled = true;
          conditionValue.append(invalid); conditionValue.value = "";
        } else if (current !== undefined && source) conditionValue.value = String(current);
        conditionValue.setAttribute("aria-invalid", String(invalidValue));
        conditionHelp.textContent = usedAsSource
          ? "Ez a mező más mezők feltételforrása. Előbb töröld vagy válaszd át az érintett feltételeket, ha ezt a mezőt feltételessé szeretnéd tenni."
          : "Csak a saját űrlap egy nem feltételes választó- vagy jelölőmezője lehet forrás. A rejtett mező értéke nem küldhető be."+
            (showGroupControls?" A nem egyenlő feltételhez érvényes választás kell; a nem kiválasztott csoportopció üres, opcionális csoportnál is teljesül.":"");
        refreshGroupConditions();
      };
      refreshConditionControls.push(refreshCondition);
      conditionSource.onchange = () => {
        if (field.conditionGroup || field.condition?.operator==="not_equals"&&!conditionGroupAttached()) return;
        if (!conditionSource.value) delete field.condition;
        else {
          const source = definition.fields.find(candidate => candidate.id === conditionSource.value);
          if (!validConditionSource(field, source) ||
              definition.fields.some(candidate => candidate !== field && formFieldDependsOn(candidate,new Set([field.id])))) {
            refreshCondition(); return;
          }
          definition.schemaVersion = Math.max(definition.schemaVersion || 1, 2);
          field.condition = makeConditionRule(source,source.type === "checkbox" ? "true" : (source.options?.[0] || ""),ruleOperator(field.condition));
        }
        markDirty(); renderEditor(); focusFieldControl(field.id, "Feltétel forrása");
      };
      conditionOperator.input.onchange = () => {
        const source = sourceCandidates().find(candidate=>candidate.id===field.condition?.fieldId);
        if(!conditionGroupAttached()||field.conditionGroup||!source||!validConditionValue(source,field.condition?.equals)||!conditionOperators(source).includes(conditionOperator.input.value))return;
        groupRuleCommit("all",[makeConditionRule(source,String(field.condition.equals),conditionOperator.input.value)],"Feltétel operátora");
      };
      conditionValue.onchange = () => {
        if (field.conditionGroup || field.condition?.operator==="not_equals"&&!conditionGroupAttached()) return;
        const source = definition.fields.find(candidate => candidate.id === conditionSource.value);
        if (!validConditionSource(field, source)) return;
        const value = source.type === "checkbox" ? conditionValue.value === "true" : conditionValue.value;
        if (!validConditionValue(source, value)) { refreshCondition(); return; }
        field.condition = makeConditionRule(source,String(value),ruleOperator(field.condition));
        definition.schemaVersion = Math.max(definition.schemaVersion || 1, 2);
        refreshCondition(); markDirty();
      };
      refreshCondition();
      conditionLabel.append(conditionCaption, conditionSource, conditionValue);
      card.append(conditionLabel); if(showGroupControls)card.append(conditionOperator.wrapper); card.append(conditionHelp); if(showGroupControls)card.append(conditionGroupPanel);
      const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "Mező törlése"; remove.setAttribute("aria-label", `Mező törlése: ${field.label}`);
      remove.disabled = definition.fields.length <= 1;
      const orderActions = document.createElement("div"); orderActions.className = "form-inspector-field-order-actions";
      const moveUp = document.createElement("button"); moveUp.type = "button"; moveUp.textContent = "↑";
      moveUp.setAttribute("aria-label", `Mező feljebb: ${field.label}`); moveUp.title = "Mező feljebb"; moveUp.disabled = index === 0;
      moveUp.onclick = () => {
        const from = definition.fields.indexOf(field);
        if (from <= 0) return;
        definition.fields.splice(from - 1, 0, definition.fields.splice(from, 1)[0]);
        markDirty(); renderEditor(); focusFieldControl(field.id, from === 1 ? `Mező lejjebb: ${field.label}` : `Mező feljebb: ${field.label}`);
      };
      const moveDown = document.createElement("button"); moveDown.type = "button"; moveDown.textContent = "↓";
      moveDown.setAttribute("aria-label", `Mező lejjebb: ${field.label}`); moveDown.title = "Mező lejjebb"; moveDown.disabled = index === definition.fields.length - 1;
      moveDown.onclick = () => {
        const from = definition.fields.indexOf(field);
        if (from < 0 || from >= definition.fields.length - 1) return;
        definition.fields.splice(from + 1, 0, definition.fields.splice(from, 1)[0]);
        markDirty(); renderEditor(); focusFieldControl(field.id, from === definition.fields.length - 2 ? `Mező feljebb: ${field.label}` : `Mező lejjebb: ${field.label}`);
      };
      const duplicateField = document.createElement("button"); duplicateField.type = "button"; duplicateField.textContent = "Mező másolása";
      duplicateField.onclick = () => { if (card.isConnected && editor.contains(card) && definition.fields.includes(field)) runGroupAction([field.id], "duplicate", {focusGroup: false}); };
      fieldSelectionControls.push({field, checkbox: selectionCheckbox, caption: selectionCaption, duplicate: duplicateField});
      orderActions.append(moveUp, moveDown); if (showGroupControls) orderActions.append(duplicateField);
      remove.onclick = () => {
        const dependent = definition.fields.filter(candidate => formFieldDependsOn(candidate,new Set([field.id])));
        if(dependent.some(candidate=>candidate.conditionGroup||candidate.condition?.operator==="not_equals")&&(!groupEditorState().enabled||!confirm(`A mező törlése ${dependent.length} megmaradó mező teljes feltételét/feltételcsoportját törli a helyi piszkozatból. Folytatod?`)))return;
        for (const candidate of dependent) clearFormFieldCondition(candidate);
        definition.fields.splice(index, 1); markDirty(); renderEditor();
        if (dependent.length) announce("A törölt feltételforrás miatt az érintett feltételes mezők feltételei törlődtek.");
        const focusTarget = definition.fields[Math.min(index, definition.fields.length - 1)];
        if (focusTarget) focusFieldControl(focusTarget.id, "Mezőcímke");
      };
      card.append(orderActions, remove); editor.append(card);
    });
    const addField = document.createElement("button"); addField.type = "button"; addField.textContent = "Mező hozzáadása";
    addField.dataset.formPaletteAction = "input";
    addField.onclick = () => invoke("input", {label: "Új mező"});
    editor.append(addField);
    renderPreview();
    const consent = control("textarea", "Adatkezelési hozzájárulás szövege", definition.consent.text, { maxLength: 2_000 });
    consent.input.rows = 4; consent.input.oninput = () => { definition.consent.text = consent.input.value; markDirty(); };
    const consentVersion = control("input", "Adatkezelési tájékoztató verziója", definition.consent.version, { maxLength: 64 });
    consentVersion.input.oninput = () => { definition.consent.version = consentVersion.input.value; markDirty(); };
    const privacyUrl = control("input", "Adatkezelési tájékoztató HTTPS hivatkozása", definition.consent.privacyUrl || "", { maxLength: 2_048 });
    privacyUrl.input.type = "url";
    const privacyHint = document.createElement("p"); privacyHint.className = "form-inspector-status";
    privacyHint.setAttribute("role", "status"); privacyHint.setAttribute("aria-live", "polite");
    const refreshPrivacyHint = () => {
      privacyHint.textContent = validPrivacyNoticeUrl(definition.consent.privacyUrl)
        ? "A HTTPS tájékoztató hivatkozás érvényes. Mentsd a piszkozatot a publikálás előtt."
        : "Publikáláshoz érvényes HTTPS-címet adj meg felhasználónév, jelszó és URL-töredék nélkül.";
      privacyHint.hidden = validPrivacyNoticeUrl(definition.consent.privacyUrl);
    };
    refreshPrivacyHint();
    privacyUrl.input.oninput = () => { definition.consent.privacyUrl = privacyUrl.input.value; markDirty(); refreshPrivacyHint(); };
    editor.append(privacyHint);
    const submitLabel = control("input", "Küldés gomb felirata", definition.submitLabel ?? DEFAULT_SUBMIT_LABEL, {maxLength: 120});
    submitLabel.input.dataset.formSubmitLabel = "true";
    submitLabel.input.oninput = () => {
      definition.schemaVersion = Math.max(definition.schemaVersion || 1, 12);
      definition.submitLabel = submitLabel.input.value;
      markDirty();
    };
    editor.append(submitLabel.wrapper);
    const success = control("input", "Sikeres beküldés üzenete", definition.successMessage, { maxLength: 240 });
    success.input.oninput = () => { definition.successMessage = success.input.value; markDirty(); };
    const failure = control("input", "Sikertelen beküldés üzenete", definition.errorMessage || DEFAULT_ERROR_MESSAGE, { maxLength: 240 });
    failure.input.oninput = () => {
      definition.schemaVersion = Math.max(definition.schemaVersion || 1, 8);
      definition.errorMessage = failure.input.value;
      markDirty();
    };
    const retention = control("input", "Beküldések megőrzése (nap)", definition.retentionDays, { type: "number", maxLength: 3 });
    retention.input.min = "1"; retention.input.max = "365";
    retention.input.onchange = () => { definition.retentionDays = Math.max(1, Math.min(365, Number(retention.input.value) || 30)); retention.input.value = String(definition.retentionDays); markDirty(); };
    const inbox = document.createElement("details"); inbox.className = "form-inspector-inbox";
    const inboxSummary = document.createElement("summary"); inboxSummary.textContent = "Beküldések kezelése";
    const form = selected, generation = selectionGeneration, context = {...form.historyContext};
    const scopeKnown = sameHistoryContext(context, context);
    const scoped = { expectedOwnerId: context.ownerId, expectedSiteId: context.siteId };
    const attached = () => !locked && !disposed && inbox.isConnected && selected === form && generation === selectionGeneration && sameHistoryContext(form.historyContext, context);
    const active = () => attached() && !loading && !saving && Boolean(form.publishedVersion);
    const inboxHelp = document.createElement("p"); inboxHelp.textContent = !scopeKnown
      ? "A fiók és a webhely hatóköre nem igazolt. Töltsd újra az űrlapot."
      : form.publishedVersion
        ? "Csak a még megőrzött beküldések láthatók. Keresés, állapotszűrés és állapotváltozás a webhely jogosultságai szerint; nem módosítja az űrlap vagy az oldal piszkozatát."
        : "A beküldési lista csak az űrlap első publikálása után érhető el.";
    const inboxSearch = document.createElement("input"); inboxSearch.type = "search";
    inboxSearch.setAttribute("aria-label", "Beküldések keresése"); inboxSearch.maxLength = 100;
    const filterLabel = document.createElement("label"); filterLabel.textContent = "Állapotszűrő";
    const inboxFilter = document.createElement("select"); inboxFilter.setAttribute("aria-label", "Beküldések állapotszűrője");
    const statuses = [["new", "Új"], ["reviewed", "Átnézve"], ["archived", "Archiválva"]];
    for (const [value, label] of [["", "Minden állapot"], ...statuses]) {
      const option = document.createElement("option"); option.value = value; option.textContent = label; inboxFilter.append(option);
    }
    filterLabel.append(inboxFilter);
    const inboxSearchButton = document.createElement("button"); inboxSearchButton.type = "button"; inboxSearchButton.textContent = "Keresés";
    const inboxStatus = document.createElement("p"); inboxStatus.setAttribute("role", "status"); inboxStatus.setAttribute("aria-live", "polite");
    const inboxItems = document.createElement("div"); inboxItems.className = "form-inspector-inbox-items";
    const inboxMore = document.createElement("button"); inboxMore.type = "button"; inboxMore.textContent = "További beküldések"; inboxMore.hidden = true;
    let inboxCursor = null, inboxBusy = false, appliedFilter = null;
    const statusControls = [];
    const filterValues = () => ({ q: inboxSearch.value.trim(), status: inboxFilter.value });
    const filterChanged = () => !appliedFilter || appliedFilter.q !== filterValues().q || appliedFilter.status !== filterValues().status;
    const refreshInboxControls = () => {
      const unavailable = locked || disposed || !scopeKnown || !form.publishedVersion || inboxBusy;
      inboxSearch.disabled = inboxSearchButton.disabled = inboxFilter.disabled = unavailable;
      inboxMore.disabled = unavailable || !inboxCursor || filterChanged();
      for (const item of statusControls) {
        item.select.disabled = unavailable || filterChanged() || item.original === "archived";
        item.save.disabled = item.select.disabled || item.select.value === item.original;
      }
    };
    const setInboxBusy = busy => {
      inboxBusy = busy;
      if (busy) inbox.setAttribute("aria-busy", "true"); else inbox.removeAttribute("aria-busy");
      refreshInboxControls();
    };
    const clearInbox = () => { inboxCursor = null; inboxMore.hidden = true; statusControls.length = 0; inboxItems.replaceChildren(); };
    const sameResponseContext = result => result?.formId === form.id && sameHistoryContext(result.historyContext, context);
    const staleMessage = "A megnyitott űrlap vagy fiók megváltozott. Töltsd újra az űrlapszerkesztőt.";
    const loadInbox = async (reset = true) => {
      if (!active() || inboxBusy || !reset && (!inboxCursor || filterChanged())) return;
      if (reset) { clearInbox(); appliedFilter = filterValues(); }
      setInboxBusy(true);
      inboxStatus.textContent = "Beküldések betöltése…";
      // Pagination always reuses the filter that produced its cursor.
      const params = new URLSearchParams({ submissions: form.id, limit: "50", ...scoped });
      if (appliedFilter.q) params.set("q", appliedFilter.q);
      if (appliedFilter.status) params.set("status", appliedFilter.status);
      if (!reset && inboxCursor) params.set("before", inboxCursor);
      try {
        const result = await formRequest(`/api/admin/forms?${params}`);
        if (!attached()) return;
        if (!sameResponseContext(result)) { clearInbox(); throw new Error(staleMessage); }
        const entries = Array.isArray(result.items) ? result.items : [];
        for (const submission of entries) {
          const card = document.createElement("article"); card.className = "form-inspector-submission";
          const heading = document.createElement("h5");
          heading.textContent = `Beküldés · ${new Date(submission.receivedAt).toLocaleString("hu-HU")}`; card.append(heading);
          const values = submission.values && typeof submission.values === "object" ? submission.values : {};
          const uploads = Array.isArray(submission.uploads) ? submission.uploads : [];
          const list = document.createElement("dl");
          for (const field of Array.isArray(submission.fields) ? submission.fields : []) {
            if (!Object.hasOwn(values, field.id)) continue;
            const term = document.createElement("dt"); term.textContent = field.label;
            const fieldValue = values[field.id];
            const value = document.createElement("dd");
            // The API projects historical field id/label only; the validated
            // upload metadata is the definitive attachment discriminator.
            const attachment = uploads.find(file => file.fieldId === field.id && Array.isArray(fieldValue) && fieldValue.length === 1 && file.uploadId === fieldValue[0]);
            if (attachment && typeof attachment.displayName === "string" && typeof attachment.uploadId === "string" && Number.isFinite(attachment.sizeBytes)) {
              const params = new URLSearchParams({ uploadId: attachment.uploadId, formId: form.id, submissionId: submission.id, ...scoped });
              const link = document.createElement("a"); link.href = `/api/admin/form-uploads?${params}`;
              link.download = attachment.displayName;
              link.textContent = `${attachment.displayName} · ${(attachment.sizeBytes / 1024).toFixed(0)} KiB`;
              value.append(link);
            } else if (field.type === "file" || uploads.some(file => file.fieldId === field.id)) {
              value.textContent = "A csatolmány nem érhető el.";
            } else {
              const displayValue = typeof fieldValue === "boolean" ? (fieldValue ? "Igen" : "Nem")
                : Array.isArray(fieldValue) ? fieldValue.join(", ") : String(fieldValue ?? "");
              value.textContent = displayValue;
            }
            list.append(term, value);
          }
          card.append(list);
          const consentText = document.createElement("p"); consentText.textContent = `Hozzájárulás rögzítve: ${submission.consentVersion} · ${new Date(submission.consentAcceptedAt).toLocaleString("hu-HU")}`; card.append(consentText);
          if (submission.status === "reviewed" && submission.reviewedAt) {
            const review = document.createElement("p"); review.textContent = `Felülvizsgálva · ${new Date(submission.reviewedAt).toLocaleString("hu-HU")}`; card.append(review);
          }
          const statusLabel = document.createElement("label"); statusLabel.textContent = "Állapot";
          const statusSelect = document.createElement("select"); statusSelect.setAttribute("aria-label", "Beküldés állapota");
          for (const [value, label] of statuses) {
            const option = document.createElement("option"); option.value = value; option.textContent = label; statusSelect.append(option);
          }
          statusSelect.value = submission.status;
          const statusSave = document.createElement("button"); statusSave.type = "button"; statusSave.textContent = "Állapot mentése";
          statusControls.push({ select: statusSelect, save: statusSave, original: submission.status });
          statusSelect.onchange = refreshInboxControls;
          statusSave.onclick = async () => {
            const newStatus = statusSelect.value;
            if (!active() || inboxBusy || filterChanged() || submission.status === "archived" || newStatus === submission.status) return;
            setInboxBusy(true);
            try {
              const result = await formRequest("/api/admin/forms", { method: "PATCH", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ formId: form.id, submissionId: submission.id, status: newStatus, expectedStatus: submission.status, ...scoped }) });
              if (!attached()) return;
              if (!sameResponseContext(result) || result.id !== submission.id || result.status !== newStatus) { clearInbox(); throw new Error(staleMessage); }
              // Refresh from page one: the row may have left the status filter.
              setInboxBusy(false); await loadInbox(true);
            } catch (error) { if (attached()) { clearInbox(); inboxStatus.textContent = `${error.message} Frissítsd a listát.`; } }
            finally { if (attached()) setInboxBusy(false); }
          };
          statusLabel.append(statusSelect); card.append(statusLabel, statusSave); inboxItems.append(card);
        }
        inboxCursor = typeof result.nextCursor === "string" && result.nextCursor ? result.nextCursor : null;
        inboxMore.hidden = !inboxCursor;
        const count = inboxItems.childElementCount;
        inboxStatus.textContent = count ? `${count} beküldés betöltve.` : "Nincs a keresésnek vagy szűrésnek megfelelő beküldés.";
      } catch (error) {
        if (attached()) { clearInbox(); inboxStatus.textContent = error.message; }
      } finally { if (attached()) setInboxBusy(false); }
    };
    inboxSearchButton.onclick = () => loadInbox(true);
    inboxSearch.onkeydown = event => { if (event.key === "Enter") { event.preventDefault(); loadInbox(true); } };
    inboxSearch.oninput = () => {
      refreshInboxControls();
      if (appliedFilter && filterChanged()) inboxStatus.textContent = "A módosított kereséshez nyomd meg a Keresés gombot.";
    };
    inboxFilter.onchange = () => loadInbox(true);
    inboxMore.onclick = () => loadInbox(false);
    inbox.append(inboxSummary, inboxHelp, inboxSearch, filterLabel, inboxSearchButton, inboxStatus, inboxItems, inboxMore);
    refreshInboxControls();
    editor.append(consent.wrapper, consentVersion.wrapper, privacyUrl.wrapper, success.wrapper, failure.wrapper, retention.wrapper, saveButton, publishButton, archiveButton, inbox);
    refreshQuickActions();
    applyLockedState();
    notifyPaletteState();
    if (saving) {
      editor.inert = true;
      editor.setAttribute("aria-busy", "true");
    }
  }

  function renderPreview() {
    preview.replaceChildren();
    preview.hidden = !selected;
    if (!selected) return;

    const title = document.createElement("h4"); title.textContent = "Űrlap előnézete";
    const notice = document.createElement("p");
    notice.className = "form-inspector-preview-notice";
    notice.textContent = "Csak megjelenítés. Az előnézet nem küld adatot és nem publikál.";
    const name = document.createElement("p");
    name.className = "form-inspector-preview-name";
    name.textContent = String(selected.definition?.name || "Űrlap");
    const fields = document.createElement("fieldset");
    fields.className = "form-inspector-preview-fields";
    fields.disabled = true;
    const legend = document.createElement("legend"); legend.textContent = "Mezők"; fields.append(legend);

    const previewFields = Array.isArray(selected.definition?.fields) ? selected.definition.fields.slice(0, 24) : [];
    for (const [index, field] of previewFields.entries()) {
      if (!field || typeof field !== "object" || Array.isArray(field)) continue;
      const label = String(field.label || "Mező");
      const wrapper = document.createElement("div"); wrapper.className = "form-inspector-preview-field";
    const conditionRules = formConditionRules(field);
    const conditionLabel = hasFormCondition(field) ? ` · Csak akkor jelenik meg${field.conditionGroup ? ` (${field.conditionGroup.mode === "any" ? "bármelyik" : "mind"})` : ""}: ${conditionRules.map(rule => `${String(previewFields.find(candidate => candidate?.id === rule?.fieldId)?.label || rule?.fieldId || "?")} ${rule?.operator==="not_equals"?"≠":"="} ${String(rule?.equals)}`).join(" · ")} · Kezdetben ${evaluateFormFieldVisibility(selected.definition,field,source=>source.defaultValue)?"látható":"rejtett"}` : "";
    const minLengthLabel = Number.isInteger(field.minLength) ? ` · Minimum ${field.minLength} karakter` : "";
    const caption = document.createElement("span"); caption.textContent = `${label}${field.required === true ? " · Kötelező" : ""}${minLengthLabel}${conditionLabel}`;
      wrapper.append(caption);
      const type = String(field.type || "text");
      const descriptionTargets = [];
      const descriptionIds = [];
      const maxLength = Number.isInteger(field.maxLength)
        ? Math.max(1, Math.min(field.type === "email" ? 254 : 4_000, field.maxLength))
        : field.type === "email" ? 254 : 500;
      if (type === "file") {
        const control = document.createElement("input"); control.type = "file"; control.disabled = true;
        control.accept = "image/jpeg,image/png,image/webp,application/pdf";
        control.setAttribute("aria-label", label); descriptionTargets.push(control);
        const help = document.createElement("small"); help.id = `form-preview-file-help-${index}`;
        help.textContent = "Inaktív előnézet · legfeljebb 5 MiB · nincs fájl-előnézet";
        descriptionIds.push(help.id);
        wrapper.append(control, help);
      } else if (type === "textarea") {
        const control = document.createElement("textarea"); control.rows = 3; control.maxLength = maxLength;
        if (Number.isInteger(field.minLength)) control.minLength = field.minLength;
        if (typeof field.defaultValue === "string") control.defaultValue = field.defaultValue;
        control.setAttribute("aria-label", label); control.placeholder = label; descriptionTargets.push(control); wrapper.append(control);
      } else if (type === "select") {
        const control = document.createElement("select"); control.setAttribute("aria-label", label);
        descriptionTargets.push(control);
        const placeholder = document.createElement("option"); placeholder.value = ""; placeholder.textContent = "Válassz…"; control.append(placeholder);
        for (const [optionIndex, value] of (Array.isArray(field.options) ? field.options : []).slice(0, 20).entries()) {
          const option = document.createElement("option"); option.value = String(optionIndex); option.textContent = String(value);
          option.defaultSelected = option.selected = field.defaultValue === value; control.append(option);
        }
        const placeholderOption = control.options[0];
        if (placeholderOption) placeholderOption.defaultSelected = placeholderOption.selected = !Object.hasOwn(field, "defaultValue");
        wrapper.append(control);
      } else if (type === "radio" || type === "checkbox_group") {
        const choices = document.createElement("fieldset"); choices.className = "form-inspector-preview-choices";
        descriptionTargets.push(choices);
        const choiceLegend = document.createElement("legend"); choiceLegend.textContent = label; choices.append(choiceLegend);
        for (const [optionIndex, value] of (Array.isArray(field.options) ? field.options : []).slice(0, 20).entries()) {
          const choiceLabel = document.createElement("label");
          const control = document.createElement("input"); control.type = type === "radio" ? "radio" : "checkbox"; control.name = `form-preview-${index}`; control.value = String(optionIndex);
          control.setAttribute("aria-label", `${label}: ${String(value)}`); descriptionTargets.push(control);
          control.defaultChecked = control.checked = type === "radio" ? field.defaultValue === value : Array.isArray(field.defaultValue) && field.defaultValue.includes(value);
          choiceLabel.append(control, document.createTextNode(String(value))); choices.append(choiceLabel);
        }
        wrapper.append(choices);
      } else {
        const control = document.createElement("input");
        control.type = ({ email: "email", tel: "tel", url: "url", number: "number", date: "date", datetime: "datetime-local", checkbox: "checkbox", slider: "range" })[type] || "text";
        control.setAttribute("aria-label", label); descriptionTargets.push(control);
        if (["text", "email", "tel", "url"].includes(type) && Number.isInteger(field.minLength)) control.minLength = field.minLength;
        if (type === "datetime") control.step = "60";
        if (type === "date" || type === "datetime") {
          if (typeof field.minDate === "string") control.min = field.minDate;
          if (typeof field.maxDate === "string") control.max = field.maxDate;
        }
        if (type === "slider") {
          control.min = String(field.min ?? 0); control.max = String(field.max ?? 100); control.step = String(field.step ?? 1);
          control.value = String(field.defaultValue ?? (Number(field.min ?? 0) + Number(field.max ?? 100)) / 2);
        } else if (type === "number") {
          if (Number.isFinite(field.min)) control.min = String(field.min);
          if (Number.isFinite(field.max)) control.max = String(field.max);
          control.step = "any";
        }
        if (type === "checkbox") control.defaultChecked = control.checked = field.defaultValue === true;
        else if (type === "number" && typeof field.defaultValue === "number") control.defaultValue = String(field.defaultValue);
        else if (type !== "slider" && typeof field.defaultValue === "string") control.defaultValue = field.defaultValue;
        else if (type === "slider" && typeof field.defaultValue === "number") control.defaultValue = String(field.defaultValue);
        if (control.type !== "checkbox" && type !== "slider") { control.maxLength = maxLength; control.placeholder = label; }
        wrapper.append(control);
      }
      if (field.helpText) {
        const help = document.createElement("small"); help.id = `form-preview-field-help-${index}`;
        help.textContent = String(field.helpText); descriptionIds.push(help.id); wrapper.append(help);
      }
      if (descriptionIds.length) for (const target of descriptionTargets) {
        const existing = new Set((target.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean));
        for (const id of descriptionIds) existing.add(id);
        target.setAttribute("aria-describedby", [...existing].join(" "));
      }
      fields.append(wrapper);
    }

    const consentText = String(selected.definition?.consent?.text || "");
    const consent = document.createElement("label"); consent.className = "form-inspector-preview-consent";
    const consentCheckbox = document.createElement("input");
    consentCheckbox.type = "checkbox";
    consentCheckbox.required = true;
    consentCheckbox.disabled = true;
    const consentCopy = document.createElement("span"); consentCopy.textContent = consentText;
    consent.append(consentCheckbox, consentCopy);
    const privacyUrl = selected.definition?.consent?.privacyUrl;
    const privacyLink = validPrivacyNoticeUrl(privacyUrl) ? document.createElement("a") : null;
    if (privacyLink) {
      privacyLink.className = "form-inspector-preview-privacy-link";
      privacyLink.href = privacyUrl;
      privacyLink.target = "_blank";
      privacyLink.rel = "noopener noreferrer";
      privacyLink.textContent = "Adatkezelési tájékoztató (új lapon nyílik meg)";
    }
    const submit = document.createElement("button"); submit.type = "button"; submit.disabled = true; submit.textContent = `${selected.definition?.submitLabel || DEFAULT_SUBMIT_LABEL} (inaktív előnézet)`;
    preview.append(title, notice, name, fields);
    if (consentText) preview.append(consent);
    if (privacyLink) preview.append(privacyLink);
    preview.append(submit);
  }

  async function loadList(selectId = node.props?.formId || "") {
    if (disposed) return;
    setLoading(true);
    const requestGeneration = ++selectionGeneration;
    try {
      const result = await formRequest("/api/admin/forms");
      if (disposed || requestGeneration !== selectionGeneration) return;
      items = Array.isArray(result) ? result : [];
      selector.replaceChildren();
      const empty = document.createElement("option"); empty.value = ""; empty.textContent = "Válassz űrlapot…"; selector.append(empty);
      for (const item of items) {
        const option = document.createElement("option"); option.value = item.id;
        option.textContent = `${item.name} · ${item.status}`;
        option.disabled = item.status === "archived";
        selector.append(option);
      }
      selector.value = items.some(item => item.id === selectId && item.status !== "archived") ? selectId : "";
      if (selector.value) await selectForm(selector.value);
      else { selected = null; dirty = false; expectedVersion = 0; canUploadFiles = false; renderEditor(); }
    } finally {
      if (!disposed && requestGeneration === selectionGeneration) setLoading(false);
    }
  }

  async function selectForm(id) {
    if (disposed) return;
    const previousId = selected?.id;
    if (dirty && previousId !== id && !confirm("Elveted a nem mentett űrlapmódosításokat?")) {
      selector.value = previousId || "";
      return;
    }
    const requestGeneration = ++selectionGeneration;
    setLoading(true);
    try {
      if (!id) {
        if (previousId) discardOwnDraft(previousId);
        selected = null; expectedVersion = 0; dirty = false; canUploadFiles = false; restoredConflict = false;
        serverDefinition = null;
        renderEditor(); if (!locked) onSelect(""); return;
      }
      // A detached inspector may finish Save, Publish or Archive. Wait for the
      // in-flight canonical operation before loading its new revision/status.
      while (pendingOperations.has(id)) await pendingOperations.get(id);
      if (disposed || requestGeneration !== selectionGeneration) return;
      let value;
      try { value = await formRequest(`/api/admin/forms?formId=${encodeURIComponent(id)}`); }
      catch (error) {
        if (disposed || requestGeneration !== selectionGeneration) return;
        selector.value = previousId || "";
        throw error;
      }
      if (disposed || requestGeneration !== selectionGeneration) return;
      if (previousId && previousId !== id) {
        discardOwnDraft(previousId);
      }
      selected = { ...value, definition: clone(value.definition) };
      serverDefinition = clone(value.definition);
      canUploadFiles = value.fileUploadsEnabled === true;
      expectedVersion = Number(value.currentVersion);
      dirty = false; restoredConflict = false;
      draftEntry = draftSessions.get(id) || null;
      if (draftEntry?.historyContext && !sameHistoryContext(draftEntry.historyContext, value.historyContext)) {
        // A draft from another signed-in actor/site is not a transferable
        // private form snapshot, even if an identifier collides.
        clearOwnDraft(id);
        announce("A megnyitott fiók vagy webhely megváltozott; a korábbi fiók piszkozatát nem töltöttük be.");
      }
      if (draftEntry) {
        selected.definition = clone(draftEntry.definition);
        dirty = true;
        restoredConflict = Number(draftEntry.expectedVersion) !== expectedVersion || value.status === "archived";
        expectedVersion = Number(draftEntry.expectedVersion);
        announce(restoredConflict ? "A helyi űrlappiszkozat mentési ütközés miatt nem menthető." : "Nem mentett helyi űrlappiszkozat visszaállítva.");
      }
      renderEditor(); notifyDefinition();
      if (!locked) onSelect(id);
    } finally {
      if (!disposed && requestGeneration === selectionGeneration) setLoading(false);
    }
  }

  selector.onchange = () => { if (!locked && !disposed) selectForm(selector.value).catch(error => announce(error.message)); };
  create.onclick = async () => {
    if (saving || loading || locked || disposed) return;
    if (dirty && !confirm("Elveted a nem mentett űrlapmódosításokat az új űrlap létrehozása előtt?")) return;
    setSaving(true, "Az új űrlap létrehozása folyamatban…");
    try {
      const created = await formRequest("/api/admin/forms", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", definition: defaultDefinition() }) });
      if (selected && dirty) { discardOwnDraft(selected.id); dirty = false; }
      announce("Az űrlap piszkozatként létrejött. Az oldal külön mentése szükséges a hozzárendeléshez.");
      await loadList(created.id);
    } catch (error) { announce(error.message); }
    finally { setSaving(false); }
  };
  saveButton.onclick = async () => {
    if (locked || disposed || !selected || !dirty || saving || loading || restoredConflict || !fieldConstraintsValid()) return;
    const previousFocus = editor.contains(document.activeElement) ? document.activeElement : null;
    let saveCommitted = false;
    const finishOperation = beginFormOperation(selected.id);
    if (!finishOperation) return;
    setSaving(true);
    try {
      const saved = await jsonCall("save", selected.definition);
      saveCommitted = true;
      clearOwnDraft(selected.id);
      expectedVersion = Number(saved.currentVersion); selected.currentVersion = expectedVersion; selected.status = saved.status; dirty = false;
      serverDefinition = clone(selected.definition);
      notifyDefinition({committed: true});
      finishOperation();
      saveButton.disabled = true;
      publishButton.disabled = selected.status === "archived" || !fieldConstraintsValid() || selected.publishedVersion === expectedVersion ||
        !validPrivacyNoticeUrl(selected.definition.consent.privacyUrl);
      await loadList(selected.id);
      announce(`Űrlap piszkozat mentve: v${expectedVersion}. Az oldal Save és Publish továbbra külön művelet.`);
    } catch (error) { announce(error.message); saveButton.disabled = !fieldConstraintsValid() || restoredConflict; }
    finally {
      setSaving(false);
      if (previousFocus?.isConnected) previousFocus.focus();
      finishOperation();
      if (saveCommitted) saveButton.disabled = true;
    }
  };
  publishButton.onclick = async () => {
    if (locked || disposed || !selected || dirty || saving || loading || selected.status === "archived" || !fieldConstraintsValid()) return;
    if (!validPrivacyNoticeUrl(selected.definition.consent.privacyUrl)) {
      announce("Publikálás előtt adj meg érvényes HTTPS adatkezelési tájékoztató hivatkozást felhasználónév, jelszó és URL-töredék nélkül."); return;
    }
    const targetFormId = selected.id;
    const publishVersion = expectedVersion;
    const finishOperation = beginFormOperation(targetFormId);
    if (!finishOperation) return;
    publishButton.disabled = true;
    setSaving(true, "Az űrlap publikálása folyamatban…");
    try {
      const published = await formRequest("/api/admin/forms", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "publish", formId: targetFormId, expectedVersion: publishVersion, ...expectedScope() }) });
      if (selected?.id !== targetFormId) return;
      selected.status = "published"; selected.publishedVersion = published.publishedVersion;
      notifyDefinition({committed: true});
      finishOperation();
      await loadList(targetFormId);
      announce(`Űrlap v${published.publishedVersion} publikálva. Az oldal saját Publish művelete még szükséges.`);
    } catch (error) { announce(error.message); publishButton.disabled = false; }
    finally { finishOperation(); setSaving(false); }
  };
  archiveButton.onclick = async () => {
    if (locked || disposed || !selected || dirty || saving || loading || !confirm("Archiválod ezt az űrlapot? A publikált oldalak beküldése leáll.")) return;
    const targetFormId = selected.id;
    const archiveVersion = expectedVersion;
    const finishOperation = beginFormOperation(targetFormId);
    if (!finishOperation) return;
    archiveButton.disabled = true;
    setSaving(true, "Az űrlap archiválása folyamatban…");
    try {
      await formRequest("/api/admin/forms", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "archive", formId: targetFormId, expectedVersion: archiveVersion, ...expectedScope() }) });
      if (selected?.id !== targetFormId) return;
      announce("Az űrlap archiválva; új beküldés nem fogadható.");
      onPreviewDefinition(null, {formId: targetFormId, dirty: false, status: "archived"});
      finishOperation();
      selected = null; serverDefinition = null; await loadList("");
    } catch (error) { announce(error.message); archiveButton.disabled = false; }
    finally { finishOperation(); setSaving(false); }
  };

  renderEditor();
  loadList().catch(error => announce(error.message));
  return root;
}
