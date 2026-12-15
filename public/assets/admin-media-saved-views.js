const keyOf = value => String(value).trim().normalize("NFC").toLocaleLowerCase("hu-HU");
const maxViews = 5;

async function preferenceRequest(path, init) {
  const response = await fetch(path, {credentials: "same-origin", cache: "no-store", ...init});
  const payload = await response.json();
  if (!response.ok || !payload.ok) {
    const error = new Error(payload?.error?.message || "A mentett nézetek nem érhetők el.");
    error.status = response.status;
    error.current = payload?.data;
    throw error;
  }
  return payload.data;
}

export async function mountMediaSavedViews({ controls, refresh, sessionEndpoint = "/api/auth/session", preferencesEndpoint = "/api/admin/ui-preferences" }) {
  const root = document.getElementById("mediaSavedViews");
  if (!root || Object.values(controls).some(control => !control)) return;
  const selector = root.querySelector("select");
  const name = root.querySelector("input");
  const apply = root.querySelector("[data-media-view-apply]");
  const clear = root.querySelector("[data-media-view-clear]");
  const save = root.querySelector("[data-media-view-save]");
  const remove = root.querySelector("[data-media-view-delete]");
  const status = root.querySelector("[role=status]");
  const uri = preferencesEndpoint;
  const defaultFilters = {query:"", state:"active", folderId:"", tagId:"", collectionId:""};
  let owner = "", views = [], pending = false;
  const filters = () => Object.fromEntries(Object.entries(controls).map(([field, control]) => [field, control.value.trim()]));
  const announce = (message) => { status.textContent = message; };
  function render(selected = "") {
    selector.replaceChildren(new Option("Válassz mentett nézetet", ""), ...views.map(view => new Option(view.name, keyOf(view.name))));
    selector.value = selected;
    selector.disabled = pending || !views.length;
    name.disabled = save.disabled = pending || !owner;
    apply.disabled = remove.disabled = pending || !selector.value;
  }
  const adopt = data => {
    if (!owner || data?.ownerUserId !== owner || !Number.isSafeInteger(data.revision)) throw new Error("A munkamenet megváltozott. Töltsd újra az oldalt.");
    views = Array.isArray(data.mediaViews) ? data.mediaViews : [];
    return data.revision;
  };
  const setFilters = values => {
    const unavailable = [];
    for (const [field, control] of Object.entries(controls)) {
      if (field !== "query" && !Array.from(control.options).some(option => option.value === values[field])) {
        unavailable.push(field);
        continue;
      }
    }
    // Do not silently broaden a view after a saved folder, tag or collection disappears.
    if (unavailable.length) return false;
    for (const [field, control] of Object.entries(controls)) control.value = values[field];
    refresh();
    return true;
  };
  async function changeViews(mutation, done) {
    if (pending || !owner) return;
    const selected = selector.value;
    pending = true;
    render(selected);
    let nextSelection = selected;
    try {
      // Re-read the shared revision; history and theme may have changed since page load.
      const baseRevision = adopt(await preferenceRequest(uri));
      const change = mutation(views);
      if (!change) return;
      const saved = await preferenceRequest(uri, { method: "PUT",
        headers: {"Content-Type":"application/json"},
        body: JSON.stringify({ownerUserId:owner,baseRevision,mediaViews:change.views}) });
      adopt(saved);
      nextSelection = change.selected;
      announce(done);
    } catch (error) {
      if (error.status === 409 && error.current?.ownerUserId === owner) {
        try { adopt(error.current); } catch { /* do not use unverified data */ }
        announce("A nézetek közben máshol megváltoztak. Ellenőrizd a friss listát, és próbáld újra.");
      } else {
        announce(error.message || "A mentés nem sikerült.");
      }
    } finally { pending = false; render(nextSelection); }
  }
  selector.addEventListener("change", () => { const selected = selector.value; render(selected); });
  apply.addEventListener("click", () => {
    const view = views.find(row => keyOf(row.name) === selector.value);
    if (!view) return;
    if (!setFilters(view)) return announce("A mentett nézet egyik mappája, címkéje vagy gyűjteménye nem érhető el. A jelenlegi szűrés nem változott.");
    announce("Betöltve: " + view.name);
  });
  clear.addEventListener("click", () => {
    setFilters(defaultFilters);
    render();
    announce("A szűrők alaphelyzetben. A mentett nézetek megmaradtak.");
  });
  root.querySelector("form").addEventListener("submit", event => {
    event.preventDefault();
    const label = name.value.trim();
    const current = filters();
    if (!label || current.query.length > 80) return announce("Adj nevet a nézetnek; a keresőkifejezés legfeljebb 80 karakter legyen.");
    const key = keyOf(label);
    changeViews(latest => {
      const index = latest.findIndex(view => keyOf(view.name) === key);
      if (index >= 0) { announce("Ez a név már foglalt. Adj másik nevet, vagy előbb töröld a régi nézetet."); return null; }
      if (latest.length >= maxViews) { announce("Legfeljebb öt nézet menthető."); return null; }
      return {views:[...latest, {name:label,...current}], selected:key};
    }, "A nézet mentve. Ez nem módosít médiafájlt.");
  });
  remove.addEventListener("click", () => {
    const toRemove = selector.value;
    if (!toRemove) return;
    changeViews(latest => ({views:latest.filter(view => keyOf(view.name) !== toRemove),selected:""}), "A mentett nézet törölve. A médiafájlok megmaradtak.");
  });
  root.hidden = false;
  render();
  try {
    const session = await preferenceRequest(sessionEndpoint);
    if (!session?.authenticated || !session.user?.id) throw new Error("A mentett nézetekhez jelentkezz be.");
    owner = session.user.id;
    adopt(await preferenceRequest(uri));
    announce(views.length ? "A nézetek a fiókodhoz és ehhez a webhelyhez tartoznak." : "Nevezd el és mentsd el a jelenlegi szűrőket.");
  } catch (error) { owner = ""; views = []; announce(error.message || "A mentett nézetek nem tölthetők be."); }
  render();
}
