import { mountFormSavedViews } from "./admin-form-saved-views.js?v=20261215-creator-inbox-v1";
const $ = id => document.getElementById(id);
const inbox = $("inbox");
const creatorScope = document.querySelector("main")?.dataset.creatorScope;
const scopedInbox = /^\/creator\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u.test(creatorScope ?? "") &&
  location.pathname === creatorScope + "/inbox";
const formsEndpoint = scopedInbox ? creatorScope + "/forms" : "/api/admin/forms";
const formSelect = $("formSelect");
const statusFilter = $("statusFilter");
const searchInput = $("searchInput");
const list = $("submissions");
const status = $("status");
const newSubmissionNotice = $("newSubmissionNotice");
const pageStatus = $("pageStatus");
const previousButton = $("previousPage");
const nextButton = $("nextPage");
const exportButton = $("exportButton");
const refreshButton = $("refreshButton");
const quickStatus = [...document.querySelectorAll("[data-inbox-status]")];
const resetFilters = $("inboxReset");
const STATUS_LABELS = { new: "Új", reviewed: "Átnézve", archived: "Archivált" };
const STATUS_ORDER = ["new", "reviewed", "archived"];
let forms = [];
let fieldLabels = new Map();
let cursors = [null];
let nextCursor = null;
let requestSequence = 0;
let searchTimer = 0;
let pending = false;
let noticeRequestSequence = 0;

function message(text, kind = "info") {
  status.textContent = text;
  status.dataset.kind = kind;
}

function notificationMessage(text, kind = "info", count = null) {
  if (newSubmissionNotice.textContent !== text) newSubmissionNotice.textContent = text;
  newSubmissionNotice.dataset.kind = kind;
  if (count === null) delete newSubmissionNotice.dataset.count;
  else newSubmissionNotice.dataset.count = String(count);
}

async function request(url, options = {}) {
  const response = await fetch(formsEndpoint + url, {
    cache: "no-store",
    credentials: "same-origin",
    headers: { Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}) },
    ...options
  });
  let body = {};
  try { body = await response.json(); } catch { /* a non-JSON error is handled below */ }
  if (!response.ok || body?.ok !== true) {
    const errorValue = body?.error?.message || body?.error?.code || body?.error || `HTTP ${response.status}`;
    throw new Error(typeof errorValue === "string" ? errorValue : JSON.stringify(errorValue));
  }
  return body.data;
}

function setBusy(value) {
  pending = value;
  inbox.setAttribute("aria-busy", String(value));
  list.setAttribute("aria-busy", String(value));
  formSelect.disabled = value || forms.length === 0;
  statusFilter.disabled = value || !formSelect.value;
  searchInput.disabled = value || !formSelect.value;
  exportButton.disabled = value || !formSelect.value;
  refreshButton.disabled = value || !formSelect.value;
  for (const control of quickStatus) {
    control.disabled = value || !formSelect.value;
    control.setAttribute("aria-pressed", String(control.dataset.inboxStatus === statusFilter.value));
  }
  resetFilters.disabled = value || !formSelect.value || (!statusFilter.value && !searchInput.value);
  previousButton.disabled = value || cursors.length < 2;
  nextButton.disabled = value || !nextCursor;
  for (const control of list.querySelectorAll(".row-actions select, .row-actions button")) control.disabled = value;
}

function option(label, value) {
  const item = document.createElement("option");
  item.value = value;
  item.textContent = label;
  return item;
}

function formatDate(value) {
  const raw = String(value || "");
  const date = new Date(raw.includes("T") ? raw : `${raw.replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime()) ? raw : new Intl.DateTimeFormat("hu-HU", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function readable(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try { return JSON.stringify(value, null, 2); } catch { return "—"; }
}

function appendValue(container, key, value) {
  const item = document.createElement("div");
  item.className = "value";
  const label = document.createElement("dt");
  label.textContent = fieldLabels.get(key) || key;
  const content = document.createElement("dd");
  content.textContent = readable(value);
  item.append(label, content);
  container.append(item);
}

function createSubmission(item, openId) {
  const article = document.createElement("article");
  article.className = "submission";
  article.dataset.submissionId = String(item.id || "");
  const disclosure = document.createElement("details");
  disclosure.className = "submission-disclosure";
  disclosure.name = "forms-inbox-submission";
  disclosure.open = article.dataset.submissionId === openId;
  const summary = document.createElement("summary");
  summary.className = "submission-summary";
  const summaryTitle = document.createElement("span");
  summaryTitle.className = "submission-summary-title";
  const summaryTime = document.createElement("small");
  summaryTime.textContent = formatDate(item.receivedAt);
  summaryTitle.append("Beküldés"+(item.id ? " · #"+String(item.id).slice(-6) : ""), summaryTime);
  const summaryState = document.createElement("span");
  summaryState.className = "submission-summary-state";
  const rowStatus = Object.hasOwn(STATUS_LABELS,item.status) ? item.status : "new";
  summaryState.dataset.state = rowStatus;
  summaryState.textContent = STATUS_LABELS[rowStatus];
  summary.append(summaryTitle,summaryState);
  const body = document.createElement("div");
  body.className = "submission-body";
  disclosure.append(summary,body);
  article.append(disclosure);


  const header = document.createElement("div");
  header.className = "submission-head";
  const heading = document.createElement("h2");
  heading.textContent = `${fieldLabels.get("email") || "Beküldés"} · ${formatDate(item.receivedAt)}`;
  const actions = document.createElement("div");
  actions.className = "row-actions";

  const statusLabel = document.createElement("label");
  const statusId = `submission-status-${String(item.id).replace(/[^a-zA-Z0-9_-]/g, "")}`;
  statusLabel.htmlFor = statusId;
  statusLabel.textContent = "Állapot";
  const select = document.createElement("select");
  select.id = statusId;
  select.setAttribute("aria-label", `Beküldés állapota – ${formatDate(item.receivedAt)}`);
  for (const value of STATUS_ORDER) select.append(option(STATUS_LABELS[value], value));
  select.value = STATUS_LABELS[item.status] ? item.status : "new";
  select.addEventListener("change", () => updateStatus(item, select));

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "button danger";
  remove.textContent = "Beküldés törlése";
  remove.setAttribute("aria-label", `Beküldés törlése – ${formatDate(item.receivedAt)}`);
  remove.addEventListener("click", () => deleteSubmission(item));
  actions.append(statusLabel, select, remove);
  header.append(heading, actions);
  body.append(header);

  const meta = document.createElement("div");
  meta.className = "meta";
  const version = document.createElement("span");
  version.textContent = `Séma: v${Number(item.formVersion) || 1}`;
  const page = document.createElement("span");
  page.textContent = `Állapot: ${STATUS_LABELS[item.status] || "Új"}`;
  meta.append(version, page);
  if (item.status === "reviewed" && item.reviewedAt) {
    const review = document.createElement("span");
    review.className = "review-meta";
    review.textContent = `Felülvizsgálva · ${formatDate(item.reviewedAt)}`;
    meta.append(review);
  }
  body.append(meta);

  const values = document.createElement("dl");
  values.className = "values";
  const entries = item.values && typeof item.values === "object" && !Array.isArray(item.values) ? Object.entries(item.values) : [];
  if (entries.length) for (const [key, value] of entries) appendValue(values, key, value);
  else appendValue(values, "Beküldött adatok", "Az adatok nem jeleníthetők meg.");
  body.append(values);

  if (item.consentAcceptedAt || item.consentText) {
    const details = document.createElement("details");
    details.className = "consent";
    const summary = document.createElement("summary");
    summary.textContent = `Hozzájárulás · v${Number(item.consentVersion) || 1}`;
    const consent = document.createElement("p");
    consent.textContent = item.consentText || "A hozzájárulási szöveg nem érhető el.";
    const accepted = document.createElement("p");
    accepted.textContent = `Elfogadva: ${formatDate(item.consentAcceptedAt)}`;
    details.append(summary, consent, accepted);
    body.append(details);
  }
  return article;
}

function renderItems(items) {
  const priorOpen = list.querySelector(".submission-disclosure[open]")?.closest(".submission")?.dataset.submissionId;
  list.replaceChildren();
  if (!items.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = searchInput.value.trim() || statusFilter.value ? "Nincs a keresésnek vagy szűrésnek megfelelő beküldés." : "Ehhez az űrlaphoz még nem érkezett beküldés.";
    list.append(empty);
    return;
  }
  for (const item of items) list.append(createSubmission(item, priorOpen));
}

async function loadForms() {
  setBusy(true);
  message("Űrlapok betöltése…");
  try {
    forms = await request("");
    forms = Array.isArray(forms) ? forms : [];
    formSelect.replaceChildren(option(forms.length ? "Válassz űrlapot" : "Nincs elérhető űrlap", ""));
    for (const form of forms) formSelect.append(option(`${form.name || "Névtelen űrlap"} · ${form.status === "published" ? "publikált" : form.status === "archived" ? "archivált" : "piszkozat"}`, form.id));
    formSelect.disabled = forms.length === 0;
    if (forms.length) {
      formSelect.value = forms[0].id;
      await loadFormDefinition(forms[0].id);
      await Promise.all([loadSubmissions(null), loadNewSubmissionCount()]);
    } else {
      message("Nincs elérhető űrlap.");
      notificationMessage("Nincs kiválasztott űrlap.", "info", 0);
      renderItems([]);
    }
  } catch (cause) {
    forms = [];
    message(`Az űrlaplista nem tölthető be: ${cause.message}`, "error");
    renderItems([]);
  } finally {
    setBusy(false);
  }
}

async function loadNewSubmissionCount() {
  const formId = formSelect.value;
  const sequence = ++noticeRequestSequence;
  if (!formId) {
    notificationMessage("Nincs kiválasztott űrlap.", "info", 0);
    return;
  }
  try {
    const data = await request(`?newCount=${encodeURIComponent(formId)}`);
    if (sequence !== noticeRequestSequence || formId !== formSelect.value) return;
    const count = Number(data?.count);
    if (!Number.isSafeInteger(count) || count < 0) throw new Error("Érvénytelen darabszám.");
    notificationMessage(count === 0 ? "Nincs új beküldés." : `${count} új beküldés vár átnézésre.`, "info", count);
  } catch {
    if (sequence === noticeRequestSequence && formId === formSelect.value) {
      notificationMessage("Az új beküldések darabszáma most nem frissíthető.", "error");
    }
  }
}

async function loadFormDefinition(formId) {
  fieldLabels = new Map();
  const form = await request(`?formId=${encodeURIComponent(formId)}`);
  for (const field of form?.definition?.fields || []) {
    if (typeof field?.id === "string" && typeof field?.label === "string") fieldLabels.set(field.id, field.label);
  }
}

async function loadSubmissions(cursor) {
  if (!formSelect.value) return;
  const sequence = ++requestSequence;
  setBusy(true);
  message("Beküldések betöltése…");
  pageStatus.textContent = "";
  try {
    const params = new URLSearchParams({ submissions: formSelect.value, limit: "50" });
    const query = searchInput.value.trim();
    const submissionStatus = statusFilter.value;
    if (submissionStatus) params.set("status", submissionStatus);
    if (query) params.set("q", query);
    if (cursor) params.set("before", cursor);
    const data = await request(`?${params}`);
    if (sequence !== requestSequence) return;
    const items = Array.isArray(data?.items) ? data.items : [];
    nextCursor = typeof data?.nextCursor === "string" ? data.nextCursor : null;
    renderItems(items);
    message(items.length ? `${items.length} beküldés betöltve.` : "Nincs megjeleníthető beküldés.");
    pageStatus.textContent = `${cursors.length}. oldal · időrendben, legújabb elöl`;
  } catch (cause) {
    if (sequence !== requestSequence) return;
    renderItems([]);
    nextCursor = null;
    message(`A beküldések nem tölthetők be: ${cause.message}`, "error");
  } finally {
    if (sequence === requestSequence) setBusy(false);
  }
}

async function updateStatus(item, select) {
  if (pending) return;
  const oldStatus = item.status;
  const nextStatus = select.value;
  setBusy(true);
  try {
    await request("", { method: "PATCH", body: JSON.stringify({ formId: formSelect.value, submissionId: item.id, status: nextStatus }) });
    item.status = nextStatus;
    await Promise.all([loadSubmissions(cursors.at(-1)), loadNewSubmissionCount()]);
    message("A beküldés állapota frissült.", "success");
    const restored = [...list.querySelectorAll(".submission")].find(node => node.dataset.submissionId === item.id);
    // Keep an explicit action usable with the keyboard even if this row left the filter.
    (restored?.querySelector(".submission-summary") || status).focus({preventScroll:true});
  } catch (cause) {
    select.value = oldStatus;
    message(`Az állapot nem menthető: ${cause.message}`, "error");
  } finally {
    setBusy(false);
  }
}

async function deleteSubmission(item) {
  if (pending || !window.confirm("Biztosan végleg törlöd ezt az űrlapbeküldést? A művelet nem vonható vissza.")) return;
  setBusy(true);
  try {
    await request("", { method: "DELETE", body: JSON.stringify({ formId: formSelect.value, submissionId: item.id }) });
    if (cursors.length > 1 && list.querySelectorAll(".submission").length === 1) cursors.pop();
    await Promise.all([loadSubmissions(cursors.at(-1)), loadNewSubmissionCount()]);
    message("A beküldés törölve.", "success");
  } catch (cause) {
    const reason = /FORBIDDEN|Admin role required/i.test(cause.message)
      ? "A beküldés törléséhez Admin jogosultság szükséges. Az üzenet változatlanul megmaradt."
      : `A beküldés nem törölhető: ${cause.message}`;
    message(reason, "error");
  } finally {
    setBusy(false);
  }
}

async function exportSubmissions() {
  if (pending || !formSelect.value) return;
  setBusy(true);
  message("Beküldések biztonságos CSV-exportja…");
  try {
    const query = searchInput.value.trim();
    const submissionStatus = statusFilter.value;
    const response = await fetch(formsEndpoint, {
      method: "POST",
      cache: "no-store",
      credentials: "same-origin",
      headers: { Accept: "text/csv", "Content-Type": "application/json" },
      body: JSON.stringify({ action: "export", formId: formSelect.value, ...(query ? { query } : {}), ...(submissionStatus ? { status: submissionStatus } : {}) })
    });
    if (!response.ok) {
      let body = {};
      try { body = await response.json(); } catch { /* report the HTTP status below */ }
      const reason = body?.error?.message || body?.error?.code || `HTTP ${response.status}`;
      throw new Error(typeof reason === "string" ? reason : JSON.stringify(reason));
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const selectedForm = forms.find(form => form.id === formSelect.value);
    const filenameBase = String(selectedForm?.name || "urlap").normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "urlap";
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${filenameBase}-${formSelect.value.slice(-8)}.csv`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
    const count = Number(response.headers.get("X-Export-Rows"));
    message(`${Number.isInteger(count) ? count : "A kiválasztott"} beküldés CSV-exportja elkészült. Az export admin naplóba került.`, "success");
  } catch (cause) {
    message(`A CSV-export nem készült el: ${cause.message}`, "error");
  } finally {
    setBusy(false);
  }
}

formSelect.addEventListener("change", async () => {
  clearTimeout(searchTimer);
  if (!formSelect.value) {
    notificationMessage("Nincs kiválasztott űrlap.", "info", 0);
    renderItems([]);
    return;
  }
  cursors = [null];
  nextCursor = null;
  pageStatus.textContent = "";
  renderItems([]);
  setBusy(true);
  try {
    await loadFormDefinition(formSelect.value);
    await Promise.all([loadSubmissions(null), loadNewSubmissionCount()]);
  } catch (cause) {
    message(`Az űrlap adatai nem tölthetők be: ${cause.message}`, "error");
    setBusy(false);
  }
});
searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  resetFilters.disabled = pending || (!statusFilter.value && !searchInput.value);
  searchTimer = setTimeout(() => { cursors = [null]; nextCursor = null; loadSubmissions(null); }, 250);
});
statusFilter.addEventListener("change", () => {
  clearTimeout(searchTimer);
  cursors = [null];
  nextCursor = null;
  pageStatus.textContent = "";
  loadSubmissions(null);
});
for (const control of quickStatus) control.addEventListener("click", () => {
  if (pending || statusFilter.value === control.dataset.inboxStatus) return;
  statusFilter.value = control.dataset.inboxStatus;
  statusFilter.dispatchEvent(new Event("change"));
});
resetFilters.addEventListener("click", () => {
  if (pending || !formSelect.value) return;
  searchInput.value = "";
  statusFilter.value = "";
  statusFilter.dispatchEvent(new Event("change"));
});
refreshButton.addEventListener("click", () => Promise.all([loadSubmissions(cursors.at(-1)), loadNewSubmissionCount()]));
exportButton.addEventListener("click", exportSubmissions);
previousButton.addEventListener("click", () => {
  if (cursors.length < 2 || pending) return;
  cursors.pop();
  loadSubmissions(cursors.at(-1));
});
nextButton.addEventListener("click", () => {
  if (!nextCursor || pending) return;
  cursors.push(nextCursor);
  loadSubmissions(nextCursor);
});

void loadForms().then(() => mountFormSavedViews({
  ...(scopedInbox ? {sessionEndpoint: creatorScope + "/session", preferencesEndpoint: creatorScope + "/ui-preferences"} : {}),
  current: () => ({formId:formSelect.value,status:statusFilter.value}),
  hasForm: id => forms.some(form => form.id === id),
  isBusy: () => pending,
  applyView: view => {
    clearTimeout(searchTimer);
    searchInput.value = "";
    statusFilter.value = view.status;
    formSelect.value = view.formId;
    formSelect.dispatchEvent(new Event("change"));
  }
}));
setInterval(() => {
  if (document.visibilityState === "visible") void loadNewSubmissionCount();
}, 60_000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void loadNewSubmissionCount();
});
