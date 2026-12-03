(() => {
  const $ = (selector) => document.querySelector(selector);
  const grid = $("#providers");
  const status = $("#overviewStatus");
  const notice = $("#notice");
  const labels = {
    twitch: { name: "Twitch", icon: "T", permissions: "Csatorna- és adásrend-hozzáférés", value: "channel:manage:schedule" },
    youtube: { name: "YouTube", icon: "▶", permissions: "Csatorna és tartalom csak olvasásra", value: "youtube.readonly" },
    tiktok: { name: "TikTok", icon: "♪", permissions: "Alap profil; videók csak engedélyezett scope mellett", value: "user.info.basic · opcionális video.list" }
  };
  const messages = {
    connected: "A platformfiók sikeresen csatlakozott.",
    denied: "A szolgáltatói engedélyezés megszakadt. Az eddigi kapcsolat változatlan.",
    invalid: "A kapcsolat indítási állapota lejárt vagy érvénytelen. Indíts új csatlakozást.",
    scope: "A platform nem adott meg minden szükséges, csak olvasási jogosultságot. A fiók nem lett elmentve.",
    error: "A kapcsolat nem jött létre. Ellenőrizd az alkalmazás beállításait, majd próbáld újra."
  };
  const escapeDate = (value) => {
    if (!value) return "Még nem volt ellenőrizve.";
    const date = new Date(value);
    return Number.isNaN(date.valueOf()) ? "A dátum nem érhető el." : `Utoljára ellenőrizve: ${new Intl.DateTimeFormat("hu-HU", { dateStyle: "medium", timeStyle: "short" }).format(date)}.`;
  };
  const showNotice = (message) => { notice.textContent = message; notice.hidden = false; };
  const element = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  };
  const api = async (url, options) => {
    const response = await fetch(url, { credentials: "same-origin", cache: "no-store", ...options });
    let payload = {};
    try { payload = await response.json(); } catch {}
    if (!response.ok || payload?.ok === false) throw new Error(payload?.error?.code || `HTTP_${response.status}`);
    return payload?.data ?? payload;
  };

  function renderProvider(provider, configured, schemaReady, connection, requestedScopes = []) {
    const definition = labels[provider];
    const card = element("article", "provider-card");
    card.setAttribute("aria-labelledby", `${provider}-title`);
    const head = element("div", "card-head");
    const ident = element("div", "provider-id");
    ident.append(element("span", "provider-icon", definition.icon));
    ident.append(element("h2", "provider-name", definition.name));
    ident.lastChild.id = `${provider}-title`;
    head.append(ident);
    const active = Boolean(connection?.connected);
    const pill = element("span", `pill ${active ? "connected" : !configured || !schemaReady ? "warn" : ""}`, active ? "Kapcsolva" : !schemaReady ? "Tárolásra vár" : !configured ? "Beállításra vár" : "Nincs kapcsolat");
    head.append(pill);
    card.append(head);

    const account = element("div", "account");
    if (active) {
      account.append(element("strong", "", connection.account?.name || "Kapcsolt fiók"));
      account.append(element("span", "", escapeDate(connection.lastValidatedAt)));
    } else if (!schemaReady && provider !== "twitch") account.textContent = "A titkos token-tárolási séma telepítése szükséges.";
    else if (!configured) account.textContent = "Az OAuth alkalmazás hitelesítői még nincsenek beállítva a Worker secretjei között.";
    else account.textContent = "Még nincs ehhez a webhelyhez kapcsolt platformfiók.";
    card.append(account);

    const scopes = element("div", "scopes");
    scopes.append(element("strong", "", active ? "Engedélyezett hozzáférés" : "Kért OAuth-jogosultságok"));
    const granted = Array.isArray(connection?.scopes) ? connection.scopes : [];
    const visibleScopes = active ? granted : Array.isArray(requestedScopes) ? requestedScopes : [];
    const description = element("p", "card-help", active ? "A provider által visszaadott, elmentett jogosultságok." : definition.permissions);
    scopes.append(description);
    const scopeList = element("ul");
    for (const scope of visibleScopes) if (typeof scope === "string") scopeList.append(element("li", "", scope));
    if (!scopeList.childNodes.length) scopeList.append(element("li", "", "A szolgáltató még nem adott vissza jogosultságlistát."));
    scopes.append(scopeList);
    if (provider === "tiktok" && granted.includes("video.list")) scopes.append(element("p", "card-help", "A TikTok videólista-hozzáférés meg lett adva."));
    else if (provider === "tiktok") scopes.append(element("p", "card-help", "Videók nem érhetők el addig, amíg TikTok nem hagyja jóvá a video.list scope-ot."));
    card.append(scopes);

    const actions = element("div", "card-actions");
    if (configured && schemaReady && !active) {
      const connect = element("a", "action primary", "Fiók csatlakoztatása");
      connect.href = `/api/integrations/${provider}/connect`;
      actions.append(connect);
    }
    if (active) {
      const validate = element("button", "action", "Kapcsolat ellenőrzése");
      validate.type = "button";
      validate.addEventListener("click", async () => {
        validate.disabled = true;
        try { await api(`/api/integrations/${provider}/validation`, { method: "POST", headers: { "Origin": location.origin } }); showNotice(`${definition.name}: a kapcsolat ellenőrzése sikeres.`); await load(); }
        catch { showNotice(`${definition.name}: az ellenőrzés nem sikerült. A kapcsolat ettől nem lett automatikusan leválasztva.`); }
        finally { validate.disabled = false; }
      });
      actions.append(validate);
      const disconnect = element("button", "action danger", "Leválasztás");
      disconnect.type = "button";
      disconnect.addEventListener("click", async () => {
        if (!window.confirm(`Leválasztod a ${definition.name} fiókot? A provider hozzáférést visszavonjuk.`)) return;
        disconnect.disabled = true;
        try { await api(`/api/integrations/${provider}/disconnect`, { method: "POST", headers: { "Origin": location.origin } }); showNotice(`${definition.name}: a kapcsolat leválasztva.`); await load(); }
        catch { showNotice(`${definition.name}: a provider visszavonása nem sikerült; a kapcsolatot megőriztük.`); disconnect.disabled = false; }
      });
      actions.append(disconnect);
    }
    if (!configured) card.append(element("p", "card-help", provider === "twitch"
      ? "Hiányzó secret: TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET vagy TWITCH_TOKEN_ENCRYPTION_KEY."
      : provider === "youtube" ? "Hiányzó secret: YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET vagy INTEGRATIONS_TOKEN_ENCRYPTION_KEY."
        : "Hiányzó secret: TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET vagy INTEGRATIONS_TOKEN_ENCRYPTION_KEY."));
    if (!schemaReady && provider !== "twitch") card.append(element("p", "card-help", "Az új OAuth-táblák még nincsenek telepítve. Adminisztratív aktiválás szükséges."));
    if (actions.childNodes.length) card.append(actions);
    return card;
  }

  async function load() {
    status.textContent = "Kapcsolatok ellenőrzése…";
    grid.replaceChildren();
    try {
      const overview = await api("/api/integrations");
      const list = Array.isArray(overview.providers) ? overview.providers : [];
      for (const provider of ["twitch", "youtube", "tiktok"]) {
        const row = list.find((item) => item.provider === provider);
        if (row) grid.append(renderProvider(provider, Boolean(row.configured), provider === "twitch" || overview.schemaReady !== false, row.connection, row.requestedScopes));
      }
      status.textContent = list.length ? "A kapcsolatok szerveroldali állapot alapján jelennek meg. A tokenértékeket a felület nem kapja meg." : "Nem érkezett provider státusz.";
    } catch (error) {
      status.textContent = error?.message === "UNAUTHORIZED" ? "A munkamenet lejárt." : "A kapcsolatállapotok most nem érhetők el. Próbáld újra.";
      const retry = element("button", "action", "Újrapróbálás");
      retry.type = "button"; retry.addEventListener("click", load); grid.append(retry);
    }
  }

  const params = new URLSearchParams(location.search);
  const provider = params.get("provider");
  const callbackStatus = params.get("status");
  if (provider && callbackStatus) showNotice(`${labels[provider]?.name || "Platform"}: ${messages[callbackStatus] || "A kapcsolatállapot frissült."}`);
  for (const name of ["twitch", "youtube", "tiktok"]) $(`#${name}Redirect`).textContent = `${location.origin}/api/integrations/${name}/callback`;
  $("#logout").addEventListener("click", async () => {
    try { await api("/api/auth/logout", { method: "POST", headers: { "Origin": location.origin }, keepalive: true }); } catch {}
    location.replace("/admin/login");
  });
  void load();
})();
