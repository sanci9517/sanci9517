const keyOf = value => String(value).trim().normalize("NFC").toLocaleLowerCase("hu-HU");

async function getData(path, options) {
  const response = await fetch(path, {cache:"no-store",credentials:"same-origin",...options});
  const payload = await response.json();
  if (!response.ok || !payload.ok) {
    const error = new Error(payload?.error?.message || "A mentett űrlapnézetek nem érhetők el.");
    error.status = response.status;
    error.current = payload?.data;
    throw error;
  }
  return payload.data;
}

export async function mountFormSavedViews({current, applyView, hasForm, isBusy, sessionEndpoint = "/api/auth/session", preferencesEndpoint = "/api/admin/ui-preferences"}) {
  const panel = document.getElementById("formSavedViews");
  if (!panel) return;
  const select = panel.querySelector("select");
  const name = panel.querySelector("input");
  const form = panel.querySelector("form");
  const apply = panel.querySelector("[data-form-view-apply]");
  const remove = panel.querySelector("[data-form-view-delete]");
  const output = panel.querySelector("[role=status]");
  const uri = preferencesEndpoint;
  let owner = "", views = [], pending = false;
  const say = message => { output.textContent = message; };
  function render(selected = "") {
    select.replaceChildren(new Option("Válassz mentett nézetet",""), ...views.map(view=>new Option(view.name,keyOf(view.name))));
    select.value = selected;
    select.disabled = pending || !views.length;
    name.disabled = pending || !owner;
    form.querySelector("button").disabled = pending || !owner;
    apply.disabled = remove.disabled = pending || !select.value;
  }
  function adopt(data) {
    if (!owner || data?.ownerUserId !== owner || !Number.isSafeInteger(data.revision)) {
      throw new Error("Megváltozott a munkamenet. Töltsd újra az oldalt.");
    }
    views = Array.isArray(data.formViews) ? data.formViews : [];
    return data.revision;
  }
  async function mutate(fn, onSaved) {
    if (!owner || pending) return;
    let selected = select.value;
    pending = true;
    render(selected);
    try {
      const baseRevision = adopt(await getData(uri));
      const change = fn(views);
      if (!change) return;
      const data = await getData(uri,{method:"PUT",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({ownerUserId:owner,baseRevision,formViews:change.views})});
      adopt(data);
      selected = change.selected;
      onSaved();
    } catch (error) {
      if (error.status === 409 && error.current?.ownerUserId === owner) {
        try { adopt(error.current); } catch { /* do not use unverified data */ }
        say("A nézetlista közben máshol megváltozott. Ellenőrizd a friss listát, és próbáld újra.");
      } else say(error.message || "Nem sikerült menteni a nézetet.");
    } finally { pending = false; render(selected); }
  }
  select.addEventListener("change",()=>render(select.value));
  apply.addEventListener("click",()=>{
    if (isBusy()) return say("Várd meg a beküldések betöltését.");
    const view = views.find(row=>keyOf(row.name)===select.value);
    if (!view) return;
    if (!hasForm(view.formId)) return say("Az ehhez tartozó űrlap már nem érhető el. A jelenlegi lista nem változott.");
    applyView(view);
    say("Szűrés betöltve: "+view.name+". A korábbi keresőszöveget töröltük.");
  });
  form.addEventListener("submit",event=>{
    event.preventDefault();
    if (isBusy()) return say("Várd meg a beküldések betöltését.");
    const label=name.value.trim(), value=current();
    if (!label || !hasForm(value.formId)) return say("Válassz űrlapot, és adj nevet a nézetnek.");
    const key=keyOf(label);
    mutate(latest=>{
      if (latest.some(item=>keyOf(item.name)===key)) { say("Ez a név már foglalt."); return null; }
      if (latest.length>=5) { say("Legfeljebb öt nézet menthető."); return null; }
      return {views:[...latest,{name:label,...value}],selected:key};
    },()=>{name.value="";say("A nézet mentve. A keresőszöveg nem került bele.");});
  });
  remove.addEventListener("click",()=>{
    const chosen=select.value;
    if (!chosen) return;
    mutate(latest=>({views:latest.filter(row=>keyOf(row.name)!==chosen),selected:""}),
      ()=>say("A mentett nézet törölve. A beküldések megmaradtak."));
  });
  panel.hidden = false;
  render();
  try {
    const session = await getData(sessionEndpoint);
    if (!session?.authenticated || !session.user?.id || !["admin","editor"].includes(session.user.role)) {
      throw new Error("Az űrlapnézetekhez szerkesztői hozzáférés szükséges.");
    }
    owner = session.user.id;
    adopt(await getData(uri));
    say("Az űrlap és az állapot menthető. A keresőszöveg és a beküldések adatai nem.");
  } catch (error) { owner=""; views=[]; say(error.message || "A nézetek nem tölthetők be."); }
  render();
}
