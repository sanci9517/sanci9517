const labels = { folder: "Mappa", tag: "Címke", collection: "Gyűjtemény" };

function makeSelect(labelText, multiple = false) {
  const label = document.createElement("label");
  label.className = "media-organization-field";
  label.append(document.createTextNode(labelText));
  const select = document.createElement("select");
  select.multiple = multiple;
  select.setAttribute("aria-label", labelText);
  label.append(select);
  return { label, select };
}

function option(value, text, selected = false) {
  const item = document.createElement("option");
  item.value = value;
  item.textContent = text;
  item.selected = selected;
  return item;
}

export function mountMediaOrganization({ api, onChanged }) {
  const panel = document.getElementById("mediaOrganization");
  const folderFilter = document.getElementById("mediaFolderFilter");
  const tagFilter = document.getElementById("mediaTagFilter");
  const collectionFilter = document.getElementById("mediaCollectionFilter");
  const form = document.getElementById("mediaOrganizationForm");
  const dialog = document.getElementById("mediaOrganizationDialog"), open = document.getElementById("mediaOrganizationNew");
  const cancel = document.getElementById("mediaOrganizationCancel"), feedback = document.getElementById("mediaOrganizationDialogStatus");
  let creating = false;
  open.addEventListener("click", () => {
    if (creating || acting || loading || dialog.open || actionDialog.open) return;
    form.reset(); feedback.textContent = ""; feedback.removeAttribute("data-kind");
    dialog.showModal(); form.elements.namedItem("kind").focus();
  });
  cancel.addEventListener("click", () => { if (!creating) dialog.close(); });
  dialog.addEventListener("cancel", event => { if (creating) event.preventDefault(); });
  dialog.addEventListener("close", () => open.focus());
  const itemsList = document.getElementById("mediaOrganizationItems");
  const status = document.getElementById("mediaOrganizationStatus");
  const state = { folders: [], tags: [], collections: [] };
  let loading = false, activeKind = "", action = null, acting = false;
  const kindBar = document.getElementById("mediaOrganizationKinds");
  const actionDialog = document.getElementById("mediaOrganizationAction");
  const actionForm = document.getElementById("mediaOrganizationActionForm");
  const actionName = document.getElementById("mediaOrganizationActionName");
  const actionNameLabel = document.getElementById("mediaOrganizationActionNameLabel");
  const actionStatus = document.getElementById("mediaOrganizationActionStatus");
  const actionCancel = document.getElementById("mediaOrganizationActionCancel");
  const actionSubmit = document.getElementById("mediaOrganizationActionSubmit");
  function openAction(kind, item, mode, trigger) {
    if (acting || creating || loading || dialog.open || actionDialog.open) return;
    action = { kind, item, mode, trigger };
    const rename = mode === "rename";
    document.getElementById("mediaOrganizationActionTitle").textContent = rename ? labels[kind] + " átnevezése" : labels[kind] + " törlése";
    document.getElementById("mediaOrganizationActionScope").textContent = rename ? "Jelenlegi név: " + item.name : item.name + " · " + (kind === "folder" ? "A fájlok a gyökérmappába kerülnek." : "Csak a rendezési tagság szűnik meg.") + " Az R2-ben lévő fájlok megmaradnak.";
    actionNameLabel.textContent = labels[kind] + " új neve: " + item.name;
    actionName.hidden = actionNameLabel.hidden = !rename;
    actionName.disabled = !rename; actionName.required = rename;
    actionName.value = rename ? item.name : "";
    actionSubmit.textContent = rename ? "Név mentése" : "Törlés megerősítése";
    actionStatus.textContent = ""; actionStatus.removeAttribute("data-kind");
    actionDialog.showModal(); (rename ? actionName : actionCancel).focus();
  }
  actionCancel.addEventListener("click", () => { if (!acting) actionDialog.close(); });
  actionDialog.addEventListener("cancel", event => { if (acting) event.preventDefault(); });
  actionDialog.addEventListener("close", () => {
    const trigger = action?.trigger; action = null; actionName.value = ""; actionStatus.textContent = "";
    if (trigger?.isConnected) trigger.focus(); else open.focus();
  });
  actionForm.addEventListener("submit", async event => {
    event.preventDefault(); if (!action || !actionDialog.open || acting || creating) return;
    const { kind, item, mode } = action, rename = mode === "rename";
    const name = actionName.value.trim();
    if (rename && !name) { actionStatus.textContent = "Adj meg egy nevet."; actionStatus.dataset.kind = "error"; return; }
    if (rename && name === item.name) { actionStatus.textContent = "A név nem változott."; return; }
    acting = actionSubmit.disabled = actionCancel.disabled = actionName.disabled = true;
    actionStatus.textContent = "Mentés…"; actionStatus.removeAttribute("data-kind");
    let accepted = false;
    try {
      if (rename) await api("/api/admin/media?organization=1", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, id: item.id, name }) });
      else await api("/api/admin/media?" + new URLSearchParams({ organization: "1", kind, id: item.id }), { method: "DELETE" });
      accepted = true; actionDialog.close();
      await reload(); await onChanged();
      status.textContent = rename ? labels[kind] + " átnevezve." : labels[kind] + " törölve; a fájlok megmaradtak.";
      status.dataset.kind = "ok";
    } catch (error) {
      const target = accepted ? status : actionStatus;
      target.textContent = accepted ? "A módosítás megtörtént, de a frissítés sikertelen. Töltsd újra a listát." : error instanceof Error ? error.message : "A módosítás sikertelen.";
      target.dataset.kind = "error";
    } finally { acting = actionSubmit.disabled = actionCancel.disabled = false; actionName.disabled = !rename; }
  });
  function renderKinds() {
    const choices = [["", "Összes"], ["folder", "Mappák"], ["tag", "Címkék"], ["collection", "Gyűjtemények"]];
    const buttons = choices.map(([kind, label]) => {
      const button = document.createElement("button"); button.type = "button";
      const count = kind ? state[kind+"s"].length : Object.values(state).reduce((sum, items) => sum + items.length, 0);
      button.textContent = label + " (" + count + ")"; button.setAttribute("aria-label", label);
      button.setAttribute("aria-pressed", String(activeKind === kind)); button.dataset.kind = kind;
      button.addEventListener("click", () => { activeKind = kind; for (const b of kindBar.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.kind === kind)); renderItems(); });
      return button;
    });
    kindBar.replaceChildren(...buttons);
  }

  function fill(select, items, emptyLabel, selected = "") {
    const options = [option("", emptyLabel, !selected), ...items.map(item => option(item.id, item.name, item.id === selected))];
    select.replaceChildren(...options);
  }

  function updateFilters() {
    fill(folderFilter, state.folders, "Minden mappa");
    folderFilter.add(option("root", "Gyökér · mappa nélkül"));
    fill(tagFilter, state.tags, "Minden címke");
    fill(collectionFilter, state.collections, "Minden gyűjtemény");
  }

  function renderItems() {
    const rows = [];
    for (const kind of Object.keys(labels)) {
      if (activeKind && activeKind !== kind) continue;
      for (const item of state[kind + "s"]) {
        const row = document.createElement("li"); row.className = "media-organization-item";
        const title = document.createElement("span");
        title.textContent = labels[kind] + " · " + item.name + " · " + (item.asset_count ?? item.assetCount ?? 0) + " médiafájl";
        const actions = document.createElement("div"); actions.className = "media-organization-row-actions";
        const rename = document.createElement("button"); rename.type = "button"; rename.textContent = "Átnevezés";
        rename.setAttribute("aria-label", labels[kind] + " átnevezése: " + item.name);
        rename.setAttribute("aria-haspopup", "dialog");
        const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "Törlés";
        remove.setAttribute("aria-label", labels[kind] + " törlése: " + item.name);
        remove.setAttribute("aria-haspopup", "dialog");
        rename.addEventListener("click", () => openAction(kind, item, "rename", rename));
        remove.addEventListener("click", () => openAction(kind, item, "delete", remove));
        actions.append(rename, remove); row.append(title, actions); rows.push(row);
      }
    }
    if (!rows.length) { const empty = document.createElement("li"); empty.textContent = "Nincs rendezési elem ebben a nézetben."; rows.push(empty); }
    itemsList.replaceChildren(...rows);
  }

  async function reload({ preserveFilters = true } = {}) {
    if (loading) return;
    loading = true;
    const selected = preserveFilters ? [folderFilter.value, tagFilter.value, collectionFilter.value] : ["", "", ""];
    try {
      const result = await api("/api/admin/media?organization=1");
      for (const key of Object.keys(state)) state[key] = Array.isArray(result[key]) ? result[key] : [];
      updateFilters();
      renderKinds();
      renderItems();
      [folderFilter, tagFilter, collectionFilter].forEach((control, index) => {
        if (selected[index] && [...control.options].some(item => item.value === selected[index])) control.value = selected[index];
      });
      status.textContent = "Mappák, címkék és gyűjtemények betöltve.";
      status.dataset.kind = "ok";
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : "A médiatár rendezési adatai nem tölthetők be.";
      status.dataset.kind = "error";
      throw error;
    } finally {
      loading = false;
    }
  }

  for (const filter of [folderFilter, tagFilter, collectionFilter]) filter.addEventListener("change", onChanged);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!dialog.open || creating) return;
    const kind = form.elements.namedItem("kind").value;
    const name = form.elements.namedItem("name").value;
    const button = form.querySelector("button[type=submit]");
    creating = button.disabled = cancel.disabled = true; feedback.textContent = "Létrehozás…"; feedback.removeAttribute("data-kind");
    let created = false;
    try {
      await api("/api/admin/media?organization=1", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, name })
      });
      created = true; dialog.close();
      await reload();
      status.textContent = `${labels[kind]} létrehozva.`;
      status.dataset.kind = "ok";
      onChanged();
    } catch (error) {
      const target = created ? status : feedback;
      target.textContent = created ? "Az elem létrejött, de a listát nem sikerült frissíteni." : error instanceof Error ? error.message : "A rendezési elem létrehozása sikertelen.";
      target.dataset.kind = "error";
    } finally { creating = button.disabled = cancel.disabled = false; }
  });

  return {
    state,
    reload,
    filters() {
      return { folderId: folderFilter.value, tagId: tagFilter.value, collectionId: collectionFilter.value };
    }
  };
}

export function appendAssetOrganization(details, asset, groups, api, onChanged) {
  const section = document.createElement("section");
  section.className = "media-organization-controls";
  section.setAttribute("aria-label", asset.name + " rendezése");
  const folder = makeSelect(asset.name + " mappája");
  folder.select.append(option("", "Gyökér", !asset.folderId), ...groups.folders.map(item => option(item.id, item.name, item.id === asset.folderId)));
  folder.select.addEventListener("change", async () => {
    folder.select.disabled = true;
    try { await api("/api/admin/media?id=" + encodeURIComponent(asset.id), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ folderId: folder.select.value || null }) }); onChanged(); }
    catch (error) { folder.select.value = asset.folderId || ""; sectionStatus.textContent = error.message; sectionStatus.dataset.kind = "error"; }
    finally { folder.select.disabled = false; }
  });

  const tags = makeSelect(asset.name + " címkéi", true);
  tags.select.size = Math.min(4, Math.max(2, groups.tags.length));
  tags.select.append(...groups.tags.map(item => option(item.id, item.name, (asset.tagIds || []).includes(item.id))));
  const saveTags = document.createElement("button"); saveTags.type = "button"; saveTags.textContent = "Címkék mentése";
  saveTags.addEventListener("click", () => saveSet(tags.select, "tagIds", saveTags));

  const collections = makeSelect(asset.name + " gyűjteményei", true);
  collections.select.size = Math.min(4, Math.max(2, groups.collections.length));
  collections.select.append(...groups.collections.map(item => option(item.id, item.name, (asset.collectionIds || []).includes(item.id))));
  const saveCollections = document.createElement("button"); saveCollections.type = "button"; saveCollections.textContent = "Gyűjtemények mentése";
  saveCollections.addEventListener("click", () => saveSet(collections.select, "collectionIds", saveCollections));

  const sectionStatus = document.createElement("small"); sectionStatus.setAttribute("role", "status");
  async function saveSet(select, field, button) {
    button.disabled = true;
    try { await api("/api/admin/media?id=" + encodeURIComponent(asset.id), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [field]: [...select.selectedOptions].map(item => item.value) }) }); sectionStatus.textContent = "Mentve."; sectionStatus.dataset.kind = "ok"; onChanged(); }
    catch (error) { sectionStatus.textContent = error instanceof Error ? error.message : "A módosítás mentése sikertelen."; sectionStatus.dataset.kind = "error"; }
    finally { button.disabled = false; }
  }
  section.append(folder.label, tags.label, saveTags, collections.label, saveCollections, sectionStatus);
  details.append(section);
}
