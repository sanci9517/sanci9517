(() => {
  const $ = (selector) => document.querySelector(selector);
  const grid = $("#providers");
  const tablist = $("#providerTabs");
  const status = $("#overviewStatus");
  const notice = $("#notice");
  let activeProvider = null;
  let twitchModuleNavigationController = null;
  const isTwitchAdmin = location.pathname === "/admin/twitch";
  if (isTwitchAdmin) { document.body.classList.add("stream-workspace"); document.body.dataset.v3Workspace="twitch"; }
  else if(document.querySelector("#connection-directory")){document.body.dataset.v3Workspace="connections";document.querySelector(".intro").classList.add("v3-workspace-head");}
  const compactTabs = matchMedia("(max-width: 620px)");
  const syncTabOrientation = () => tablist.setAttribute("aria-orientation", compactTabs.matches ? "vertical" : "horizontal");
  syncTabOrientation();
  compactTabs.addEventListener("change", syncTabOrientation);
  const labels = {
    twitch: { name: "Twitch", icon: "T", permissions: "Adásrend, adáscímkék, reklámütemezés és halasztás, hirdetésindítás, chatlista, chatbeállítások, chatüzenet-küldés és rögzítés, kiemelt bejelentés, tiltáskezelés, AutoMod, Shield Mode, figyelmeztetések, tiltott kifejezések, feloldási kérelmek, moderátor- és VIP-kezelés, szavazások, előrejelzések, csatornapont-jutalmak, beváltások, klipkészítés és statisztikák", value: "channel:manage:schedule · channel:manage:broadcast · channel:edit:commercial · channel:read:ads · channel:manage:ads · moderator:read:chatters · user:write:chat · moderator:manage:chat_messages · moderator:manage:announcements · moderation:read · moderator:manage:banned_users · moderator:read:automod_settings · moderator:manage:automod_settings · moderator:read:shield_mode · moderator:manage:shield_mode · moderator:manage:warnings · moderator:read:blocked_terms · moderator:manage:blocked_terms · moderator:read:unban_requests · moderator:manage:unban_requests · moderator:read:chat_settings · moderator:manage:chat_settings · channel:manage:moderators · channel:read:vips · channel:manage:vips · channel:manage:polls · channel:manage:predictions · channel:manage:redemptions · clips:edit · channel:manage:clips · moderator:read:followers · channel:read:subscriptions · channel:read:goals" },
    youtube: { name: "YouTube", icon: "▶", permissions: "Csatorna és tartalom csak olvasásra", value: "youtube.readonly" },
    tiktok: { name: "TikTok", icon: "♪", permissions: "Alap profil; videók csak engedélyezett scope mellett", value: "user.info.basic · opcionális video.list" }
  };
  const messages = {
    connected: "A platformfiók sikeresen csatlakozott.",
    denied: "A szolgáltatói engedélyezés megszakadt. Az eddigi kapcsolat változatlan.",
    invalid: "A kapcsolat indítási állapota lejárt vagy érvénytelen. Indíts új csatlakozást.",
    scope: "A platform nem adott meg minden szükséges jogosultságot. Az új hozzáférést nem mentettük.",
    "account-mismatch": "Másik YouTube-csatornát választottál. A meglévő kapcsolatot nem módosítottuk; válaszd a korábban csatlakoztatott csatornát.",
    "scope-upgrade": "A Twitch fiók csatlakozott. A kívánt AutoMod-, Shield Mode-, figyelmeztetési, statisztikai, chatlista-, chatbeállítási, moderátor- és VIP-kezelési, szavazási, előrejelzési, csatornapont-jutalom-, klipkészítési vagy adáskezelési műveletekhez engedélyezd a kért jogosultságokat.",
    "permission-mismatch": "A Twitch a választottól eltérő engedélyeket adott. A meglévő kapcsolat nem lett lecserélve; ellenőrizd a jogosultságokat.",
    "permission-reduction": "A meglévő engedélyek szűkítése külön visszavonási folyamatot igényel. A kapcsolat változatlan.",
    "account-mismatch": "Másik Twitch-fiókot választottál. A meglévő kapcsolat változatlan; fiókváltáshoz először ellenőrizd és válaszd le a meglévő fiókot.",
    error: "A kapcsolat nem jött létre. Ellenőrizd az alkalmazás beállításait, majd próbáld újra."
  };
  // Task IDs, not user-supplied scope strings, define exact permission handoffs.
  // Each nested array is an AND requirement; scopes within it are OR alternatives.
  // The first alternative is the least-privilege scope we preselect if none are stored.
  const workspaceTasks = [
    ["broadcast","stream","Adáscím és kategória módosítása",".twitch-broadcast","stream",[["channel:manage:broadcast"]],"write"],
    ["commercial","stream","Reklám indítása",".twitch-commercial","stream",[["channel:edit:commercial"]],"write"],
    ["ads-read","stream","Reklámütemezés megtekintése",".twitch-ads","stream",[["channel:read:ads"]],"read"],
    ["ads-snooze","stream","Reklám halasztása",".twitch-ads","stream",[["channel:read:ads"],["channel:manage:ads"]],"write"],
    ["guest-settings","stream","Vendégstream beállításainak megtekintése",".twitch-guest-star-read","read-tools",[["channel:read:guest_star","channel:manage:guest_star"]],"read","get-settings"],
    ["guest-session","stream","Vendégstream munkamenet megtekintése",".twitch-guest-star-read","read-tools",[["channel:read:guest_star","channel:manage:guest_star"]],"read","get-session"],
    ["guest-invites","stream","Vendégstream függő meghívásainak megtekintése",".twitch-guest-star-read","read-tools",[["channel:read:guest_star","channel:manage:guest_star"]],"read","get-invites"],
    ["raid","stream","Raid indítása vagy megszakítása",".twitch-account-extra-write","stream",[["channel:manage:raids"]],"write"],
    ["public-catalog","content","Nyilvános csatorna-, játék- és csapatkatalógus",".twitch-public-catalog",null,[],"read"],
    ["live-directory","content","Élő Twitch-adások keresése és szűrése",".twitch-live-directory",null,[],"read"],
    ["public-media","content","Nyilvános videók és klipek keresése",".twitch-public-media",null,[],"read"],
    ["library","content","Videók és klipek keresése",".twitch-content-library",null,[],"read"],
    ["create-clip","content","Klipkészítés élő adásból",".twitch-insights","content",[["clips:edit"]],"write"],
    ["vod-clip","content","Klipkészítés archív adásból",".twitch-insights","content",[["channel:manage:clips"]],"write"],
    ["markers-read","content","Adásmarkerek megtekintése",".twitch-account-extra-read","read-tools",[["user:read:broadcast","channel:manage:broadcast"]],"read","markers"],
    ["clip-downloads","content","Saját klipek letöltési linkjei",".twitch-account-extra-read","content",[["channel:manage:clips","editor:manage:clips"]],"read","clip-download-batch"],
    ["blocked-users-read","content","Blokkolt felhasználók listája",".twitch-account-extra-read","read-tools",[["user:read:blocked_users","user:manage:blocked_users"]],"read","blocked-users"],
    ["creator-goals","content","Creator Goals megtekintése",".twitch-insights","insights",[["channel:read:goals"]],"read"],
    ["chat-pinned-read","chat","Rögzített chatüzenet megtekintése",".twitch-chat-extra-read","read-tools",[["moderator:read:chat_messages","moderator:manage:chat_messages"]],"read","pinned"],
    ["public-chat-assets","chat","Nyilvános emote-ok, jelvények és chatszínek",".twitch-chat-assets",null,[],"read","channel-emotes"],
    ["user-emotes-catalog","chat","Saját elérhető és követői emote-ok",".twitch-chat-assets","chat",[["user:read:emotes"]],"read","user-emotes"],
    ["chatters","chat","Chat résztvevőinek listája",".twitch-chatters","chat",[["moderator:read:chatters"]],"read"],
    ["chat-send","chat","Nyilvános üzenet küldése",".twitch-chat-message","chat",[["user:write:chat"]],"write"],
    ["chat-pin","chat","Üzenet küldése és rögzítése",".twitch-chat-message","chat",[["user:write:chat"],["moderator:manage:chat_messages"]],"write"],
    ["chat-announce","chat","Kiemelt bejelentés küldése",".twitch-chat-announcement","chat",[["moderator:manage:announcements"]],"write"],
    ["chat-settings-read","chat","Chatkorlátozások megtekintése",".twitch-chat-settings","moderation",[["moderator:read:chat_settings","moderator:manage:chat_settings"]],"read"],
    ["chat-settings-write","chat","Chatkorlátozások módosítása",".twitch-chat-settings","moderation",[["moderator:manage:chat_settings"]],"write"],
    ["bans-read","moderation","Tiltáslista megtekintése",".twitch-moderation","moderation",[["moderation:read","moderator:manage:banned_users"]],"read"],
    ["bans-write","moderation","Tiltás, timeout és feloldás",".twitch-moderation","moderation",[["moderator:manage:banned_users"]],"write"],
    ["automod-read","moderation","AutoMod érzékenység megtekintése",".twitch-moderation-controls","moderation",[["moderator:read:automod_settings","moderator:manage:automod_settings"]],"read"],
    ["automod-write","moderation","AutoMod érzékenység beállítása",".twitch-moderation-controls","moderation",[["moderator:manage:automod_settings"]],"write"],
    ["automod-review","moderation","AutoMod üzenetek elbírálása",".twitch-automod-review","moderation",[["moderator:manage:automod"]],"write"],
    ["shield-read","moderation","Shield Mode állapot megtekintése",".twitch-moderation-controls","moderation",[["moderator:read:shield_mode","moderator:manage:shield_mode"]],"read"],
    ["shield-write","moderation","Shield Mode beállítása",".twitch-moderation-controls","moderation",[["moderator:manage:shield_mode"]],"write"],
    ["warn","moderation","Figyelmeztetés küldése",".twitch-moderation-controls","moderation",[["moderator:manage:warnings"]],"write"],
    ["terms-read","moderation","Tiltott kifejezések megtekintése",".twitch-blocked-terms","moderation",[["moderator:read:blocked_terms","moderator:manage:blocked_terms"]],"read"],
    ["terms-write","moderation","Tiltott kifejezések módosítása",".twitch-blocked-terms","moderation",[["moderator:manage:blocked_terms"]],"write"],
    ["unbans-read","moderation","Feloldási kérelmek megtekintése",".twitch-unban-requests","moderation",[["moderator:read:unban_requests","moderator:manage:unban_requests"]],"read"],
    ["unbans-write","moderation","Feloldási kérelmek elbírálása",".twitch-unban-requests","moderation",[["moderator:manage:unban_requests"]],"write"],
    ["moderators","moderation","Moderátorok kezelése",".twitch-channel-roles","roles",[["channel:manage:moderators"]],"write"],
    ["vips-read","moderation","VIP-lista megtekintése",".twitch-channel-roles","roles",[["channel:read:vips","channel:manage:vips"]],"read"],
    ["vips-write","moderation","VIP-ek kezelése",".twitch-channel-roles","roles",[["channel:manage:vips"]],"write"],
    ["bits-leaderboard","community","Bits toplista és időszaki rangsor",".twitch-bits-leaderboard","insights",[["bits:read"]],"read"],
    ["followers","community","Követők listája",".twitch-audience","insights",[["moderator:read:followers"]],"read"],
    ["subscribers","community","Feliratkozók listája",".twitch-audience","insights",[["channel:read:subscriptions"]],"read"],
    ["rewards-read","community","Twitch-jutalmak megtekintése",".twitch-channel-points","rewards-read",[["channel:read:redemptions","channel:manage:redemptions"]],"read"],
    ["rewards-write","community","Twitch-jutalmak és beváltások kezelése",".twitch-channel-points","interactions",[["channel:manage:redemptions"]],"write"],
    ["polls-read","interactions","Szavazás és előzmények megtekintése",".twitch-polls","interactions-read",[["channel:read:polls","channel:manage:polls"]],"read"],
    ["polls-write","interactions","Szavazás indítása és lezárása",".twitch-polls","interactions",[["channel:manage:polls"]],"write"],
    ["predictions-read","interactions","Előrejelzések megtekintése",".twitch-predictions","interactions-read",[["channel:read:predictions","channel:manage:predictions"]],"read"],
    ["predictions-write","interactions","Előrejelzések kezelése",".twitch-predictions","interactions",[["channel:manage:predictions"]],"write"],
    ["schedule-read","schedule","Twitch-menetrend megtekintése",".twitch-schedule",null,[],"read"],
    ["schedule-write","schedule","Twitch-menetrend módosítása",".twitch-schedule","stream",[["channel:manage:schedule"]],"write"],
    ["installed-extensions-read","advanced","Telepített Extensionök megtekintése",".twitch-user-extra-read","read-tools",[["user:read:broadcast","user:edit:broadcast","channel:manage:extensions"]],"read","installed-extensions"],
    ["extension-report","advanced","Saját Extension analitika",".twitch-developer-analytics","developer-analytics",[["analytics:read:extensions"]],"read"],
    ["game-report","advanced","Saját fejlesztői játék analitika",".twitch-developer-analytics","developer-analytics",[["analytics:read:games"]],"read"]
  ].map(([id,module,title,selector,group,requirements,kind,readKind])=>({id,module,title,selector,group,requirements,kind,readKind}));
  const missingTaskScopes = (task, granted) => task.requirements.filter(options=>!options.some(scope=>granted.includes(scope))).map(options=>options[0]);
  const taskPermissionHref = (task) => "/admin/integrations?"+new URLSearchParams({provider:"twitch",permission:task.group,task:task.id})+"#twitch-permission-title";
  const taskById = (id) => workspaceTasks.find(task=>task.id===id);
  const searchKey = value => String(value??"").normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("hu");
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
  const isTwitchThumbnail = (url) => url.protocol === "https:" && ["static-cdn.jtvnw.net", "clips-media-assets2.twitch.tv"].includes(url.hostname);
  const api = async (url, options) => {
    const response = await fetch(url, { credentials: "same-origin", cache: "no-store", ...options });
    let payload = {};
    try { payload = await response.json(); } catch {}
    if (!response.ok || payload?.ok === false) throw new Error(payload?.error?.code || `HTTP_${response.status}`);
    return payload && Object.hasOwn(payload, "data") ? payload.data : payload;
  };

  const verifiedNativeSource = source => typeof source?.id==="string"&&/^\d{1,32}$/u.test(source.id)?source.id:null;
  const twitchWriteAccessChanged = cause => ["TWITCH_CONNECTION_CHANGED","TWITCH_EXTRA_CONNECTION_CHANGED","TWITCH_WRITE_RESULT_ACCESS_CHANGED","SITE_ACCESS_DENIED","FORBIDDEN","UNAUTHORIZED","HTTP_401","HTTP_403","TWITCH_REAUTHORIZATION_REQUIRED","TWITCH_EXTRA_SCOPE_REQUIRED","TWITCH_POLL_SCOPE_REQUIRED","TWITCH_PREDICTION_SCOPE_REQUIRED","TWITCH_REDEMPTIONS_SCOPE_REQUIRED","TWITCH_MODERATION_SCOPE_REQUIRED","TWITCH_MODERATION_CONTROLS_SCOPE_REQUIRED","TWITCH_BLOCKED_TERMS_SCOPE_REQUIRED","TWITCH_UNBAN_REQUESTS_SCOPE_REQUIRED","TWITCH_CHANNEL_ROLES_SCOPE_REQUIRED","TWITCH_CHAT_MESSAGE_SCOPE_REQUIRED","TWITCH_CHAT_PIN_SCOPE_REQUIRED","TWITCH_CHAT_ANNOUNCEMENT_SCOPE_REQUIRED","TWITCH_COMMERCIAL_SCOPE_REQUIRED","TWITCH_ADS_SCOPE_REQUIRED","TWITCH_CLIP_SCOPE_REQUIRED","TWITCH_VOD_CLIP_SCOPE_REQUIRED","TWITCH_BROADCAST_SCOPE_REQUIRED","TWITCH_EVENTSUB_CONNECTION_CHANGED","TWITCH_AUTOMOD_REVIEW_AUTHORIZATION_FAILED","TWITCH_AUTOMOD_REVIEW_SCOPE_REQUIRED","TWITCH_SCHEDULE_SCOPE_REQUIRED","TWITCH_CHAT_SETTINGS_SCOPE_REQUIRED"].includes(cause?.message);
  const twitchWriteAccessMessage = cause => cause?.message === "TWITCH_WRITE_RESULT_ACCESS_CHANGED" ?
    "A művelet eredménye nem igazolható. Ne ismételd meg; ellenőrizd a Twitch állapotát és töltsd újra az oldalt." :
    "A Twitch-hozzáférés vagy a kapcsolt fiók megváltozott; töltsd újra az oldalt.";

  function renderTikTokVideoLibrary(card) {
    const panel = element("section", "tiktok-video-library twitch-insights");
    panel.setAttribute("aria-label", "Saját TikTok-videók");
    panel.append(element("h3", "", "Saját TikTok-videók"), element("p", "card-help", "Kérd le a kapcsolt fiók nyilvános videóit. A hivatkozás a Visual Editor TikTok elemébe illeszthető; ha csak videóazonosító van, válaszd a Beágyazás elemet TikTok platformmal. A lista nem tesz közzé semmit."));
    const status = element("p", "insights-status", "Még nincs betöltve."); status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    const list = element("ul", "tiktok-video-list"); list.setAttribute("aria-label", "TikTok-videók");
    const get = element("button", "action primary", "Videók betöltése"); get.type = "button";
    const more = element("button", "action", "Következő videók"); more.type = "button"; more.hidden = true;
    const editor = element("a", "action", "Visual Editor megnyitása"); editor.href = "/admin/editor";
    const controls = element("div","card-actions"); controls.append(get, more, editor);
    panel.append(controls,status,list); card.append(panel);
    let cursor = null, busy = false; const seen = new Set();
    function validLink(raw, id) { try { const u = new URL(raw); return u.protocol === "https:" && u.hostname === "www.tiktok.com" && !u.port && !u.username && !u.password && !u.search && !u.hash && /^\/@[A-Za-z0-9._]{1,24}\/video\/\d{1,24}$/u.test(u.pathname) && u.pathname.split("/")[3] === id ? u.href : null; } catch { return null; } }
    function makeRow(item) {
      if (!item || typeof item.id !== "string" || !/^\d{1,24}$/u.test(item.id) || typeof item.title !== "string" || seen.has(item.id)) return null;
      seen.add(item.id); const row = element("li", "tiktok-video-row"); const text = element("div", "insight-video-body"); text.append(element("strong", "", item.title || "TikTok-videó"));
      const date = new Date(item.publishedAt); if (Number.isFinite(date.valueOf())) text.append(element("time", "", new Intl.DateTimeFormat("hu-HU", { dateStyle: "medium" }).format(date)));
      if (Number.isSafeInteger(item.durationSeconds) && item.durationSeconds >= 0) text.append(element("span", "", `${item.durationSeconds} mp`));
      const link = validLink(item.shareUrl,item.id); const source = link || item.id;
      const code = element("code","",source); code.setAttribute("aria-label", "A Visual Editorba másolható videóhivatkozás vagy azonosító");
      const copy = element("button", "action", "Másolás az Editorhoz"); copy.type = "button";
      copy.addEventListener("click",async()=>{ try { await navigator.clipboard.writeText(source); status.textContent = "Kimásolva. Illeszd be a Visual Editor TikTok vagy TikTok-beágyazás elemének forrásmezőjébe."; } catch { status.textContent = "A böngésző nem engedte a másolást. Jelöld ki és másold a megjelenített hivatkozást vagy azonosítót."; }});
      row.append(text,code,copy);
      if (link) { const open = element("a","action","Megnézem a TikTokon"); open.href=link;open.target="_blank";open.rel="noopener noreferrer";open.referrerPolicy="no-referrer";row.append(open); }
      return row;
    }
    async function read(append) {
      if (busy || (append && cursor === null)) return; busy = true; get.disabled = true; more.disabled = true;
      if (!append) { list.replaceChildren(); seen.clear(); cursor=null; more.hidden=true; }
      status.textContent = "Videók betöltése…";
      try {
        const result = await api("/api/integrations/tiktok/videos" + (append ? "?cursor=" + encodeURIComponent(cursor) : ""));
        if (!panel.isConnected) return;
        if (!Array.isArray(result?.items) || result.items.length > 20 || (result.nextCursor !== null && (!Number.isSafeInteger(result.nextCursor) || result.nextCursor < 0 || append && result.nextCursor === cursor))) throw Error("TIKTOK_VIDEO_LIST_UNAVAILABLE");
        for (const item of result.items) { const row=makeRow(item); if (row) list.append(row); }
        cursor=result.nextCursor;more.hidden=cursor===null;
        status.textContent=seen.size ? `${seen.size} nyilvános videó. Válassz egyet, és másold a hivatkozását a szerkesztőbe.` : cursor===null ? "A kapcsolt fióknak nincs nyilvános videója." : "Ezen a lapon nincs megjeleníthető videó. További videók érhetők el.";
      } catch(cause) {
        if (!panel.isConnected) return; list.replaceChildren();seen.clear();cursor=null;more.hidden=true;
        status.textContent= cause?.message === "TIKTOK_VIDEO_RATE_LIMITED" ? "A TikTok most korlátozza a lekérést. Próbáld később." : cause?.message === "TIKTOK_VIDEO_SCOPE_REQUIRED" ? "A videólista jogosultsága nincs engedélyezve." : ["TIKTOK_CONNECTION_CHANGED","INTEGRATION_CONNECTION_NOT_FOUND","INTEGRATION_REAUTHORIZATION_REQUIRED","SITE_ACCESS_DENIED"].includes(cause?.message) ? "A kapcsolat vagy a jogosultság megváltozott. Ellenőrizd a kapcsolatot és töltsd újra az oldalt." : "A TikTok-videólista most nem érhető el. Nem jelenítünk meg korábbi vagy kitalált adatokat.";
      } finally { busy=false;get.disabled=false;more.disabled=false; }
    }
    get.addEventListener("click",()=>void read(false));more.addEventListener("click",()=>void read(true));
  }

  function renderProvider(provider, configured, schemaReady, connection, requestedScopes = [], permissionCatalog = null) {
    const definition = labels[provider];
    const card = element("article", "provider-card");
    card.setAttribute("aria-labelledby", `${provider}-title`);
    const head = element("div", "card-head");
    const ident = element("div", "provider-id");
    ident.append(element("span", "provider-icon", definition.icon));
    ident.append(element("h2", "provider-name", definition.name));
    ident.lastChild.id = `${provider}-title`;
    head.append(ident);
    const connected = Boolean(connection?.connected);
    const pending = provider === "twitch" && connection?.status === "revocation_pending";
    const expiresAt = provider === "twitch" && connected ? Date.parse(connection?.accessTokenExpiresAt || "") : Number.POSITIVE_INFINITY;
    const tokenExpired = provider === "twitch" && connected && (!Number.isFinite(expiresAt) || expiresAt <= Date.now());
    const active = connected && !pending && !tokenExpired;
    const pill = element("span", `pill ${active ? "connected" : pending || tokenExpired || !configured || !schemaReady ? "warn" : ""}`, pending ? "Leválasztás ellenőrzésre vár" : tokenExpired ? "Ellenőrzés szükséges" : active ? "Kapcsolva" : !schemaReady ? "Tárolásra vár" : !configured ? "Beállításra vár" : "Nincs kapcsolat");
    head.append(pill);
    card.append(head);

    const account = element("div", "account");
    if (pending) {
      account.append(element("strong", "", connection.account?.name || "Twitch"), element("p", "card-help", "A korábbi visszavonás eredménye bizonytalan. A helyi hozzáférés le van tiltva; előbb távolítsd el az alkalmazást a Twitch kapcsolatok oldalán."));
    } else if (tokenExpired) {
      account.append(element("strong", "", connection.account?.name || "Kapcsolt fiók"));
      account.append(element("span", "", "A Twitch hozzáférési token lejárt vagy az érvényességi ideje nem igazolható. A Kapcsolat ellenőrzése megkísérli a meglévő hozzáférés megújítását. Újraengedélyezés szükséges, ha a megújítás nem sikerül."));
      account.append(element("span", "", escapeDate(connection.lastValidatedAt)));
    } else if (active) {
      account.append(element("strong", "", connection.account?.name || "Kapcsolt fiók"));
      account.append(element("span", "", escapeDate(connection.lastValidatedAt)));
    } else if (!schemaReady && provider !== "twitch") account.textContent = "A titkos token-tárolási séma telepítése szükséges.";
    else if (!configured) account.textContent = "Az OAuth alkalmazás hitelesítői még nincsenek beállítva a Worker secretjei között.";
    else account.textContent = "Még nincs ehhez a webhelyhez kapcsolt platformfiók.";
    card.append(account);

    const scopes = element("div", "scopes");
    scopes.append(element("strong", "", active ? "Engedélyezett hozzáférés" : "Kért OAuth-jogosultságok"));
    const granted = Array.isArray(connection?.scopes) ? connection.scopes : [];
    const visibleScopes = connected ? granted : Array.isArray(requestedScopes) ? requestedScopes : [];
    const missingTwitchScopes = provider === "twitch" && active && Array.isArray(requestedScopes)
      ? requestedScopes.filter((scope) => typeof scope === "string" && !granted.includes(scope))
      : [];
    const description = element("p", "card-help", active ? "A provider által visszaadott, elmentett jogosultságok." : definition.permissions);
    scopes.append(description);
    const scopeList = element("ul");
    for (const scope of visibleScopes) if (typeof scope === "string") scopeList.append(element("li", "", scope));
    if (!scopeList.childNodes.length) scopeList.append(element("li", "", "A szolgáltató még nem adott vissza jogosultságlistát."));
    if(isTwitchAdmin){
      const details=element("details","scope-disclosure");details.append(element("summary","",`Technikai scope-lista · ${visibleScopes.filter(scope=>typeof scope==="string").length} tétel`),scopeList);scopes.append(details);
    }else scopes.append(scopeList);
    if (provider === "tiktok") {
      const videoAllowed = requestedScopes.includes("video.list");
      scopes.append(element("p", "card-help", videoAllowed && granted.includes("video.list") ? "A TikTok-videólista engedélyezve van." : videoAllowed ? "A videólista használatához adj újra engedélyt a kapcsolt TikTok-fiókra." : "A nyilvános videólista csak TikTok-app-jóváhagyás után kapcsolható be."));
      if (active && configured && schemaReady && videoAllowed && !granted.includes("video.list")) {
        const upgrade=element("a","action primary","TikTok-videók engedélyezése");upgrade.href="/api/integrations/tiktok/connect";scopes.append(upgrade);
      }
    }
    if (provider === "twitch" && active && (!granted.includes("moderator:read:followers") || !granted.includes("channel:read:subscriptions") || !granted.includes("channel:read:goals"))) {
      scopes.append(element("p", "card-help", "Az élő adat, a VOD-ok és a klipek ettől még elérhetők. A követő-, feliratkozói és Creator Goals adatokhoz csak a hiányzó olvasási jogosultságokat kell külön jóváhagyni."));
    }
    if (provider === "twitch" && active && !granted.includes("channel:manage:redemptions")) {
      scopes.append(element("p", "card-help", "A jutalmak és beváltások megtekintéséhez channel:read:redemptions vagy channel:manage:redemptions jogosultság kell; módosításhoz a Twitch channel:manage:redemptions engedélye szükséges."));
    }
    if (provider === "twitch" && active && missingTwitchScopes.length) {
      scopes.append(element("p", "card-help", permissionCatalog ? `${missingTwitchScopes.length} opcionális Twitch-jogosultság nincs megadva. Csak az általad használni kívánt funkciókhoz szükséges bővítés.` : `${missingTwitchScopes.length} kért Twitch-jogosultság hiányzik. A pontos engedélyeket a Twitch Management érintett modulfülén látod.`));
    }
    if (provider === "youtube") {
      const managementScope = "https://www.googleapis.com/auth/youtube.force-ssl";
      const readGranted = granted.includes("https://www.googleapis.com/auth/youtube.readonly");
      const writeGranted = granted.includes(managementScope);
      const summary = element("div", "account");
      summary.append(element("strong", "", "YouTube-jogosultságok"), element("p", "card-help", "Olvasás: " + (readGranted ? "megadva" : "hiányzik") + " · Szerkesztés: " + (writeGranted ? "megadva" : "hiányzik")));
      if (configured && schemaReady && connection && ["connected","reauthorization_required"].includes(connection.status)) {
        summary.append(element("p", "card-help", "A Google jóváhagyóoldalán válaszd ugyanazt a YouTube-csatornát. A meglévő kapcsolatot nem kell leválasztani; a szerkesztési engedély csak sikeres jóváhagyás után kerül mentésre."));
        const upgrade = element("a", "action primary", writeGranted ? "YouTube-jogosultságok újraengedélyezése" : "YouTube-jogosultságok bővítése");
        upgrade.href = "/api/integrations/youtube/connect?management=1";
        summary.append(upgrade);
      }
      scopes.append(summary);
    }
    card.append(scopes);

    const actions = element("div", "card-actions");
    const selectable = !pending && provider === "twitch" && !isTwitchAdmin && configured && schemaReady && [1, 2, 3, 4, 5, 6, 7].includes(permissionCatalog?.version) && Array.isArray(permissionCatalog.groups);
    if (selectable) {
      if (permissionCatalog.groups.some(group => group.id === "managed-bot" && group.scopes?.includes("channel:bot"))) {
        const channel = element("div", "account");
        channel.append(element("strong", "", "Központi chatbot · csatornaengedély"), element("p", "card-help", granted.includes("channel:bot") ? "A channel:bot engedély már meg van adva." : "A saját streamerfiókoddal engedélyezd a központi botot. A botfiók külön hitelesítése nem helyettesíti ezt."));
        if (!granted.includes("channel:bot")) {
          const grant = element("button", "action primary", "Chatbot csatornaengedély megadása"); grant.type = "button";
          grant.onclick = () => {
            const group = card.querySelector('[data-permission-group="managed-bot"]');
            if (!group) return;
            group.open = true;
            group.querySelector('button')?.click();
            const submit = card.querySelector('.twitch-permission-picker > button');
            if (submit) { submit.scrollIntoView({block:"center"}); submit.focus(); }
          };
          channel.append(grant);
        }
        if(granted.includes("channel:bot")){
          const setup=element("a","action","Központi bot moderátori beüzemelése");setup.href="/admin/chatbot#managed-moderator-panel";channel.append(setup);
        }
        card.insertBefore(channel, scopes);
      }
      renderTwitchPermissionPicker(card, permissionCatalog, granted, connected);
    }
    if (!pending && !selectable && !isTwitchAdmin && configured && schemaReady && !active) {
      const connect = element("a", "action primary", tokenExpired ? "Twitch-kapcsolat újraengedélyezése" : "Fiók csatlakoztatása");
      connect.href = `/api/integrations/${provider}/connect`;
      actions.append(connect);
    }
    if (pending && !isTwitchAdmin) {
      const external = element("a", "action", "Twitch kapcsolatok megnyitása");
      external.href = "https://www.twitch.tv/settings/connections"; external.target = "_blank"; external.rel = "noopener noreferrer";
      const finish = element("button", "action danger", "Helyi leválasztás lezárása"); finish.type = "button";
      finish.addEventListener("click", async () => {
        if (!window.confirm("Már eltávolítottad az alkalmazást a Twitch kapcsolatok oldalán? A helyi tokeneket végleg töröljük. Ez nem igazolja a Twitch visszavonását.")) return;
        window.dispatchEvent(new Event("twitch-context-invalidated"));
        finish.disabled = true;
        try { await api("/api/integrations/twitch/disconnect-reconcile", {method:"POST",headers:{"Content-Type":"application/json","Origin":location.origin},body:JSON.stringify({confirmedProviderRemoval:true,connectionId:connection.id})}); showNotice("A helyi kapcsolat törölve. A Twitch visszavonását nem ellenőriztük."); await load(); }
        catch { showNotice("A helyi lezárás nem sikerült, ellenőrizd újra az állapotot."); finish.disabled=false; }
      });
      actions.append(external,finish);
    }
    if (!isTwitchAdmin && active) {
      if (!selectable && provider === "twitch" && missingTwitchScopes.length) {
        const upgrade = element("a", "action primary", "Twitch API-jogosultságok frissítése");
        upgrade.href = "/api/integrations/twitch/connect";
        actions.append(upgrade);
      }
    }
    if (!isTwitchAdmin && (active || (tokenExpired && !pending && configured && schemaReady))) {
      const validate = element("button", "action", "Kapcsolat ellenőrzése");
      validate.type = "button";
      validate.addEventListener("click", async () => {
        if(provider==="twitch")window.dispatchEvent(new Event("twitch-context-invalidated"));
        validate.disabled = true;
        try { await api(`/api/integrations/${provider}/validation`, { method: "POST", headers: { "Origin": location.origin } }); showNotice(`${definition.name}: a kapcsolat ellenőrzése sikeres.`); await load(); }
        catch (cause) {
          const details = {
            TWITCH_TOKEN_VALIDATION_TIMEOUT: "A Twitch ellenőrzése időtúllépés miatt nem válaszolt. Próbáld később.",
            TWITCH_TOKEN_VALIDATION_UNAVAILABLE: "A Twitch ellenőrző szolgáltatása átmenetileg nem elérhető.",
            TWITCH_ACCESS_TOKEN_INVALID: "A hozzáférés már nem érvényes. Engedélyezd újra a kapcsolatot.",
            TWITCH_REFRESH_FAILED: "A token megújítása nem sikerült. Ellenőrizd a jogosultságokat.",
            TWITCH_REFRESH_CONCURRENCY_TIMEOUT: "Másik tokenfrissítés folyamatban van. Próbáld meg később.",
            TWITCH_TOKEN_IDENTITY_MISMATCH: "A tokenhez tartozó fiók nem egyezik a kapcsolt csatornával.",
            TWITCH_CONNECTION_CHANGED: "A kapcsolat állapota közben megváltozott. Töltsd újra az oldalt.",
            CSRF_ORIGIN_INVALID: "Az oldal munkamenete vagy eredete nem igazolható. Töltsd újra az oldalt.",
          };
          showNotice(`${definition.name}: ${Object.hasOwn(details,cause.message) ? details[cause.message] : "Az ellenőrzés nem sikerült; a pontos ok nem igazolható."} A kapcsolat ettől nem lett automatikusan leválasztva.`);
        }
        finally { validate.disabled = false; }
      });
      actions.append(validate);
    }
    if (!isTwitchAdmin && active) {
      const disconnect = element("button", "action danger", "Leválasztás");
      disconnect.type = "button";
      disconnect.addEventListener("click", async () => {
        if (!window.confirm(`Leválasztod a ${definition.name} fiókot? A provider hozzáférést visszavonjuk.`)) return;
        if(provider==="twitch")window.dispatchEvent(new Event("twitch-context-invalidated"));
        disconnect.disabled = true;
        try { await api(`/api/integrations/${provider}/disconnect`, { method: "POST", headers: { "Origin": location.origin } }); showNotice(`${definition.name}: a kapcsolat leválasztva.`); await load(); }
        catch { showNotice(`${definition.name}: a provider visszavonása nem sikerült; a kapcsolatot megőriztük.`); disconnect.disabled = false; await load(); }
      });
      actions.append(disconnect);
    }
    if (provider === "youtube" && active && document.body.dataset.youtubeStudioReady === "enabled") {
      const manage = element("a","action","YouTube Management megnyitása");
      manage.href="/admin/youtube";actions.append(manage);
    }
    if (provider === "twitch" && !isTwitchAdmin) {
      const manage = element("a", "action", "Twitch Management megnyitása");
      manage.href = "/admin/twitch";
      actions.append(manage);
      const bot = element("a", "action", "Chatbot Studio megnyitása");bot.href="/admin/chatbot";actions.append(bot);
    }
    if (isTwitchAdmin) {
      const connectionLink=element("a","action primary","Kapcsolat és jogosultságok kezelése");
      connectionLink.href="/admin/integrations?provider=twitch";
      actions.append(connectionLink);
    }
    if (!configured) card.append(element("p", "card-help", provider === "twitch"
      ? "Hiányzó secret: TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET vagy TWITCH_TOKEN_ENCRYPTION_KEY."
      : provider === "youtube" ? "Hiányzó secret: YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET vagy INTEGRATIONS_TOKEN_ENCRYPTION_KEY."
        : "Hiányzó secret: TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET vagy INTEGRATIONS_TOKEN_ENCRYPTION_KEY."));
    if (!schemaReady && provider !== "twitch") card.append(element("p", "card-help", "Az új OAuth-táblák még nincsenek telepítve. Adminisztratív aktiválás szükséges."));
    if (actions.childNodes.length) card.append(actions);
    if (!isTwitchAdmin && provider === "tiktok" && configured && schemaReady && active && granted.includes("video.list") && requestedScopes.includes("video.list")) renderTikTokVideoLibrary(card);
    if (isTwitchAdmin && provider === "twitch" && active) {
      renderTwitchChatters(card, granted.includes("moderator:read:chatters"));
      renderTwitchChatSettings(card, granted.includes("moderator:read:chat_settings") || granted.includes("moderator:manage:chat_settings"), granted.includes("moderator:manage:chat_settings"), connection.account);
      renderTwitchChatMessage(card, granted.includes("user:write:chat"), granted.includes("moderator:manage:chat_messages"), connection.account);
      renderTwitchChatAnnouncement(card, granted.includes("moderator:manage:announcements"), connection.account);
      renderTwitchModeration(card, granted.includes("moderation:read") || granted.includes("moderator:manage:banned_users"), granted.includes("moderator:manage:banned_users"), connection.account);
      renderTwitchModerationControls(card, granted, connection.account);
      renderAutoModReview(card, granted.includes("moderator:manage:automod"), connection.account);
      renderTwitchBlockedTerms(card, granted.includes("moderator:read:blocked_terms") || granted.includes("moderator:manage:blocked_terms"), granted.includes("moderator:manage:blocked_terms"), connection.account);
      renderTwitchUnbanRequests(card, granted.includes("moderator:read:unban_requests") || granted.includes("moderator:manage:unban_requests"), granted.includes("moderator:manage:unban_requests"), connection.account);
      renderTwitchChannelRoles(card, granted.includes("moderation:read") || granted.includes("channel:manage:moderators"), granted.includes("channel:read:vips") || granted.includes("channel:manage:vips"), granted.includes("channel:manage:moderators"), granted.includes("channel:manage:vips"), connection.account);
      renderTwitchSchedule(card, granted.includes("channel:manage:schedule"), connection.account);
      renderTwitchBroadcast(card, granted.includes("channel:manage:broadcast"), connection.account);
      renderTwitchCommercial(card, granted.includes("channel:edit:commercial"), connection.account);
      renderTwitchAds(card, granted.includes("channel:read:ads"), granted.includes("channel:manage:ads"), connection.account);
      renderTwitchPolls(card, granted.includes("channel:read:polls") || granted.includes("channel:manage:polls"), granted.includes("channel:manage:polls"), connection.account);
      renderTwitchPredictions(card, granted.includes("channel:read:predictions") || granted.includes("channel:manage:predictions"), granted.includes("channel:manage:predictions"), connection.account);
      renderTwitchChannelPoints(card, granted.includes("channel:read:redemptions") || granted.includes("channel:manage:redemptions"), granted.includes("channel:manage:redemptions"), connection.account);
      renderTwitchInsights(card, granted.includes("clips:edit"), granted.includes("channel:manage:clips"), connection.account);
      renderTwitchEventSub(card, connection.account);
      renderTwitchExtraTools(card, granted, connection.account);
    }
    if (isTwitchAdmin && provider === "twitch") renderTwitchManagementTabs(card, granted, active, missingTwitchScopes.length);
    return card;
  }

  function renderTwitchPermissionPicker(card, catalog, granted, connected) {
    const section = element("section", "twitch-permission-picker");
    section.setAttribute("aria-labelledby", "twitch-permission-title");
    const title = element("h3", "", "API-jogosultságok kiválasztása"); title.id = "twitch-permission-title";
    section.append(title, element("p", "card-help", connected ? "A meglévő engedélyek megmaradnak. Bővítéshez válassz csomagot vagy egyéni jogosultságokat; a szűkítés külön visszavonást igényel." : "Csak a használni kívánt funkciókhoz adj hozzáférést. A Twitch engedélyezőoldalán hagyhatod jóvá a választást."));
    const grantedSet = new Set(granted), controls = new Map(), chosen = new Set(granted), groupRows = [];
    const requestedGroup = new URLSearchParams(location.search).get("permission");
    const requestedTask = taskById(new URLSearchParams(location.search).get("task"));
    const targetTask = requestedTask?.group && requestedTask.group === requestedGroup ? requestedTask : null;
    const targetScopes = targetTask ? missingTaskScopes(targetTask,granted) : [];
    if(targetTask){
      const target=element("div","permission-task-banner");
      const supportedScopes=new Set(catalog.groups.flatMap(group=>Array.isArray(group.scopes)?group.scopes:[]));
      const canPrepare=targetScopes.every(scope=>supportedScopes.has(scope));
      const back=element("a","action","Vissza a Twitch feladathoz");back.href="/admin/twitch#twitch-"+targetTask.module;
      target.append(element("strong","",targetTask.title),element("p","card-help",!canPrepare?"A jelenlegi jogosultságkatalógus nem tartalmaz minden szükséges scope-ot. Automatikus előválasztás nem történt.":targetScopes.length?"Csak ehhez a feladathoz szükséges, még hiányzó jogosultságokat készítjük elő, a korábbi engedélyek megőrzésével. Ellenőrizd a kiválasztást, majd hagyd jóvá a Twitch-en.":"A feladathoz szükséges scope-ok már szerepelnek a tárolt kapcsolatban. A Twitch az aktuális jogosultságot és fiókszerepet külön ellenőrzi."),back);
      section.append(target);
    }
    const managedModeratorSetup=new URLSearchParams(location.search).get("setup")==="managed-bot-moderator";
    if(managedModeratorSetup){
      const instructions=element("p","card-help","Központi bot beüzemelése: a csatornaengedélyt és a moderátori szerepkör megadásához szükséges API-engedélyt választottuk ki. A meglévő engedélyeid megmaradnak. A Twitch jóváhagyás után a Chatbot oldalon engedélyezheted a bot moderátori szerepkörét.");
      const back=element("a","action","Vissza a chatbot beüzemeléséhez");back.href="/admin/chatbot#managed-moderator-panel";section.append(instructions,back);
    }
    const quick = element("div", "permission-presets"); quick.setAttribute("role", "group"); quick.setAttribute("aria-label", "Gyorsbeállítások");
    const status = element("p", "card-help"); status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    const connect = element("button", "action primary", connected ? "Jogosultságok újraengedélyezése" : "Folytatás a Twitch engedélyezéséhez"); connect.type = "button";
    const update = () => {
      for (const [scope, checkbox] of controls) checkbox.checked = chosen.has(scope);
      const known = [...chosen].filter(scope => controls.has(scope));
      const unavailable = [...grantedSet].some(scope => !controls.has(scope));
      connect.disabled = !known.length || unavailable;
      for (const {scopes, count} of groupRows) count.textContent = `${scopes.filter(scope=>chosen.has(scope)).length}/${scopes.length} kiválasztva`;
      status.textContent = unavailable ? "Korábban megadott, de nem kezelt scope található. A kapcsolat megőrzése érdekében a célzott bővítés most nem indítható." : `${known.length} kiválasztott · ${known.filter(scope => !grantedSet.has(scope)).length} új jogosultság. ${known.length ? "" : "Legalább egy dokumentált jogosultságot válassz."}`;
    };
    for (const [key,label] of [["minimal","Alap / meglévő"],["streamer","Streamer"],["moderator","Moderátor"],["insights","Statisztika"]]) {
      const preset = catalog.presets?.[key]; if (!Array.isArray(preset)) continue;
      const button = element("button", "action", label); button.type = "button";
      button.addEventListener("click", () => { chosen.clear(); for (const s of grantedSet) chosen.add(s); for (const group of catalog.groups) if (preset.includes(group.id)) for (const scope of group.scopes) if (controls.has(scope)) chosen.add(scope); update(); }); quick.append(button);
    }
    const searchLabel = element("label", "permission-search-label", "Jogosultság keresése");
    const search = element("input", "permission-search"); search.type = "search"; search.placeholder = "Funkció vagy scope…"; searchLabel.append(search);
    const reset = element("button", "action", "Új kiválasztások törlése"); reset.type="button";
    reset.addEventListener("click",()=>{chosen.clear(); for(const scope of grantedSet) chosen.add(scope); update();}); quick.append(reset);
    section.append(quick, searchLabel);
    const groups = element("div", "permission-groups");
    for (const group of catalog.groups) {
      if (!Array.isArray(group.scopes)) continue;
      const detail = element("details", "permission-group");
      detail.dataset.permissionGroup = group.id;
      detail.open = requestedGroup === group.id || targetScopes.some(scope=>group.scopes.includes(scope));
      const summary=element("summary", "", group.label); const count=element("span", "permission-count"); summary.append(count);
      detail.append(summary, element("p", "card-help", group.description));
      groupRows.push({detail,scopes:group.scopes,count,searchText:searchKey(`${group.label} ${group.description} ${group.scopes.join(" ")}`)});
      const all = element("button", "action", "Csoport kiválasztása"); all.type = "button";
      all.addEventListener("click", () => { for (const scope of group.scopes) if (controls.has(scope)) chosen.add(scope); update(); });
      const clear = element("button", "action", "Új engedélyek törlése ebből a csoportból"); clear.type="button";
      clear.addEventListener("click",()=>{for(const scope of group.scopes) if(!grantedSet.has(scope)) chosen.delete(scope);update();});
      const groupActions=element("div","permission-group-actions");groupActions.append(all,clear);detail.append(groupActions);
      for (const scope of group.scopes) {
        if (typeof scope !== "string" || controls.has(scope)) continue;
        const label = element("label", "permission-scope"); const checkbox = element("input"); checkbox.type = "checkbox"; checkbox.disabled = grantedSet.has(scope);
        checkbox.addEventListener("change", () => { if (checkbox.checked) chosen.add(scope); else if (!grantedSet.has(scope)) chosen.delete(scope); update(); });
        label.append(checkbox, element("span", "", scope + (grantedSet.has(scope) ? " · már megadva" : ""))); detail.append(label); controls.set(scope,checkbox);
      }
      groups.append(detail);
    }
    const noMatches=element("p","card-help","Nincs a keresésnek megfelelő jogosultságcsoport.");noMatches.hidden=true;
    search.addEventListener("input",()=>{const query=searchKey(search.value.trim());let visible=0;for(const row of groupRows){row.detail.hidden=Boolean(query&&!row.searchText.includes(query));if(!row.detail.hidden){visible++;if(query)row.detail.open=true;}}noMatches.hidden=visible!==0;});
    if(managedModeratorSetup){
      for(const scope of ["channel:bot","channel:manage:moderators"])if(controls.has(scope))chosen.add(scope);
    }else if(targetTask && targetScopes.every(scope=>controls.has(scope))){
      for(const scope of targetScopes)chosen.add(scope);
    }
    section.append(groups, noMatches, status, connect); card.append(section); update();
    connect.addEventListener("click", () => {
      if (connect.disabled) return;
      const selected = [...chosen].filter(scope=>controls.has(scope));
      if (!window.confirm(`${selected.length} kiválasztott Twitch API-jogosultság jóváhagyását kéred? A Twitch oldalán ellenőrizd a hozzáféréseket.`)) return;
      const target = new URLSearchParams({preset:"custom"}); for (const scope of selected) target.append("scope",scope);
      location.assign(`/api/integrations/twitch/connect?${target}`);
    });
  }

  function renderAutoModReview(card, hasScope, source) {
    const sourceId=verifiedNativeSource(source);hasScope=hasScope&&!!sourceId;
    const section=element("section","twitch-automod-review twitch-extra-tools");
    section.append(element("h3","","AutoMod · visszatartott üzenetek"),element("p","card-help","A Twitch által visszatartott üzenetek rövid ideig, titkosítva érhetők el. A döntés kézi; ez nem automatikus tiltás. Csak az aláírt, ehhez a csatornához tartozó eseményekből lehet döntést hozni."));
    const status=element("p","card-help",hasScope?"Állapot még nincs lekérve.":"Engedélyezd újra a Twitch-fiókot az AutoMod üzenetek kezeléséhez (moderator:manage:automod).");status.setAttribute("role","status");
    const refresh=element("button","action","AutoMod állapot és függő üzenetek");refresh.type="button";refresh.disabled=!hasScope;const rows=element("div","automod-review-rows");
    let busy=false,reviewLocked=false;
    const stateLabel={not_registered:"nincs kapcsolat",enabled:"engedélyezett",registering:"regisztrálás",webhook_callback_verification_pending:"Twitch ellenőrzésre vár",revoked:"visszavonva",uncertain:"bizonytalan",deleting:"leválasztás",held:"függőben",allowed:"engedélyezve",denied:"elutasítva",pending:"függőben",expired:"lejárt",deciding:"feldolgozás",resolved:"lezárva"};
    const label=v=>Object.hasOwn(stateLabel,v)?stateLabel[v]:v;
    const endpoint="/api/integrations/twitch/automod-review";
    const action=async(payload,confirmText)=>{
      if(busy||reviewLocked||!window.confirm(confirmText+" (Twitch ID: "+sourceId+")"))return;
      busy=true;refresh.disabled=true;rows.querySelectorAll("button").forEach(b=>b.disabled=true);
      try{
        await api(endpoint,{method:"POST",headers:{"Content-Type":"application/json","Origin":location.origin},body:JSON.stringify({...payload,confirmed:true,expectedBroadcasterId:sourceId})});
        status.textContent="A kérés feldolgozva; ellenőrizzük a tárolt állapotot.";
      }catch(e){
        // No stale item or unconfirmed decision remains actionable.
        reviewLocked=true;rows.replaceChildren();status.textContent="A művelet nem igazolt. Ne ismételd meg vakon; ellenőrizd a Twitch állapotát és töltsd újra az oldalt.";
      }finally{busy=false;if(!reviewLocked)await loadReview();}
    };
    async function loadReview(){if(busy||!hasScope||reviewLocked)return;busy=true;refresh.disabled=true;rows.querySelectorAll("button").forEach(b=>b.disabled=true);try{
      const data=await api(endpoint);rows.replaceChildren();if(!data.configured){status.textContent="A szolgáltatás még nincs beállítva.";return;}
      if(data.broadcasterId!==sourceId){reviewLocked=true;status.textContent="A kapcsolt Twitch-fiók megváltozott vagy nem ellenőrizhető; töltsd újra az oldalt.";return;}
      status.textContent=data.canReview?"Kézi döntésre kész. Frissíts a legutóbbi üzenetekhez.":data.scopeAvailable?"Előbb engedélyezd és igazold mindkét eseménykapcsolatot.":"A Twitch hozzáférés hiányzik; újraengedélyezés kell.";
      for(const [type,title] of [["automod.message.hold","Visszatartás érkezése"],["automod.message.update","Moderációs döntés frissítése"]]){
        const rec=data.subscriptions?.find(x=>x.type===type),line=element("div","automod-review-item");line.append(element("strong","",title+" · "+label(rec?.status||"not_registered")));
        for(const [op,title] of (rec&&rec.status!=="not_registered"?[["reconcile","Állapot ellenőrzése"],["unsubscribe","Leválasztás"]]:[["subscribe","Csatlakoztatás"]])){
          const b=element("button","action",title);b.type="button";b.disabled=!data.scopeAvailable;b.onclick=()=>action({action:op,type},"Megerősíted: "+type+" – "+title+"?");line.append(b);
        }rows.append(line);
      }
      const items=Array.isArray(data.items)?data.items:[];if(!items.length)rows.append(element("p","card-help","Nincs megjeleníthető visszatartott üzenet."));
      for(const item of items){const line=element("article","automod-review-item");const content=element("p","",item.text||"A szöveg lejárt vagy már nem érhető el.");line.append(element("strong","",label(item.status)),content,element("p","card-help",[item.reason,item.category,item.level!==undefined?"Szint: "+item.level:null].filter(Boolean).join(" · ")));
        if(item.canDecide&&data.canReview&&item.expiresAtMs>Date.now())for(const [decision,label] of [["ALLOW","Engedélyezés"],["DENY","Elutasítás"]]){const b=element("button","action",label);b.type="button";b.onclick=()=>action({action:"decide",reviewId:item.reviewId,decision},"Valódi Twitch AutoMod-döntés: "+label+"?");line.append(b);}rows.append(line);if(item.text&&Number.isFinite(item.expiresAtMs))setTimeout(()=>{content.textContent="A szöveg lejárt.";line.querySelectorAll("button").forEach(b=>b.remove());},Math.max(0,Math.min(120000,item.expiresAtMs-Date.now())));}
    }catch(e){rows.replaceChildren();status.textContent="Az állapot nem olvasható: "+e.message;if(twitchWriteAccessChanged(e))reviewLocked=true;}finally{busy=false;refresh.disabled=!hasScope||reviewLocked;}}
    refresh.onclick=loadReview;section.append(refresh,status,rows);card.append(section);
  }

  function renderTwitchManagementTabs(card, grantedScopes, active, missingScopes) {
    twitchModuleNavigationController?.abort();
    twitchModuleNavigationController = new AbortController();
    const movable = new Map();
    for (const selector of [".account", ".scopes", ".card-actions", ".twitch-authorization-diagnostic", ".twitch-chatters", ".twitch-chat-settings", ".twitch-chat-message", ".twitch-chat-announcement", ".twitch-moderation", ".twitch-moderation-controls", ".twitch-blocked-terms", ".twitch-unban-requests", ".twitch-channel-roles", ".twitch-broadcast", ".twitch-commercial", ".twitch-ads", ".twitch-schedule", ".twitch-polls", ".twitch-predictions", ".twitch-channel-points", ".twitch-audience", ".twitch-bits-leaderboard", ".twitch-power-up-management", ".twitch-insights", ".twitch-eventsub", ".twitch-chat-extra-read", ".twitch-chat-extra-write", ".twitch-chat-assets", ".twitch-moderation-extra-read", ".twitch-moderation-extra-write", ".twitch-automod-review", ".twitch-discovery", ".twitch-live-directory", ".twitch-public-catalog", ".twitch-public-media", ".twitch-content-library", ".twitch-account-extra-read", ".twitch-account-extra-write", ".twitch-account-block-management", ".twitch-vod-delete-management", ".twitch-channel-policy-read", ".twitch-channel-policy-write", ".twitch-guest-star-read", ".twitch-guest-star-write", ".twitch-user-extra-read", ".twitch-user-extra-write", ".twitch-whisper-write", ".twitch-developer-analytics"]) {
      const node = card.querySelector(selector);
      if (node) movable.set(selector, node);
    }
    const moduleTabs = element("div", "twitch-module-tabs");
    moduleTabs.setAttribute("role", "tablist");
    moduleTabs.setAttribute("aria-label", "Twitch Management modulok");
    moduleTabs.setAttribute("aria-orientation", "horizontal");
    const panels = element("div", "twitch-module-panels");
    const definitions = [
      { id: "overview", label: "Áttekintés", title: "Twitch-kapcsolat és jogosultságok", selectors: [".account", ".scopes", ".card-actions", ".twitch-authorization-diagnostic"] },
      { id: "stream", label: "Stream", title: "Élő adás kezelése", selectors: [".twitch-broadcast", ".twitch-commercial", ".twitch-ads", ".twitch-account-extra-write", ".twitch-channel-policy-read", ".twitch-channel-policy-write", ".twitch-guest-star-read", ".twitch-guest-star-write"] },
      { id: "content", label: "Tartalmak és analitika", title: "VOD-ok, klipek és csatornastatisztikák", selectors: [".twitch-content-library", ".twitch-public-media", ".twitch-insights", ".twitch-live-directory", ".twitch-public-catalog", ".twitch-discovery", ".twitch-account-extra-read", ".twitch-account-block-management", ".twitch-vod-delete-management"] },
      { id: "chat", label: "Chat és chatbot", title: "Chat és chatbot", selectors: [".twitch-chatters", ".twitch-chat-settings", ".twitch-chat-message", ".twitch-chat-announcement", ".twitch-chat-extra-read", ".twitch-chat-extra-write", ".twitch-chat-assets", ".twitch-whisper-write"], description: "A chatlista nem bizonyít nézést vagy nézési időt. A kézi Twitch-műveletek és a külön botfiók automatizációi külön jogosultságokat használnak. A bot parancsai és időzítői a Chatbot munkaterületen szerkeszthetők." },
      { id: "moderation", label: "Moderáció", title: "Moderációs központ", selectors: [".twitch-moderation", ".twitch-moderation-controls", ".twitch-blocked-terms", ".twitch-unban-requests", ".twitch-channel-roles", ".twitch-moderation-extra-read", ".twitch-moderation-extra-write", ".twitch-automod-review"], description: "A tiltások, AutoMod, Shield Mode, figyelmeztetések, tiltott kifejezések, feloldási kérelmek és csatornaszerepkörök közvetlenül a Twitchre hatnak. Minden módosításhoz célzott scope és megerősítés kell; bizonytalan eredménynél frissíts, ne ismételd meg." },
      { id: "community", label: "Közösség és pontok", title: "Közösség és jutalmak", selectors: [".twitch-audience", ".twitch-bits-leaderboard", ".twitch-channel-points", ".twitch-power-up-management"], description: "A látható jutalmak a Twitch natív Channel Points rendszeréhez tartoznak. A saját SANCI hűségpontok és jutalombolt a Chatbot munkaterületen kezelhetők; a két egyenleg nem keverhető." },
      { id: "interactions", label: "Interakciók", title: "Szavazások és előrejelzések", selectors: [".twitch-polls", ".twitch-predictions"] },
      { id: "games", label: "Játéktér és sorsolások", title: "Játéktér és nyereményjátékok", description: "A SANCI közösségi játéktér, jelentkezés, várólista és nyereményjáték külön kezelőfelületen érhető el. Csatornafeltétel csak igazolható jogosultsággal alkalmazható." },
      { id: "schedule", label: "Menetrend", title: "Twitch-menetrend", selectors: [".twitch-schedule"] },
      { id: "events", label: "Overlay és események", title: "Overlay és EventSub", selectors: [".twitch-eventsub"], description: "A natív webhookok és a chatbot eseménykapcsolatai külön kezelhetők. Az OBS böngészőforrás és az eseményindított automatizációk a Chatbot munkaterületen találhatók." },
      { id: "advanced", label: "Haladó és API", title: "Hivatalos Twitch-fejlesztői dokumentáció", selectors: [".twitch-developer-analytics", ".twitch-user-extra-read", ".twitch-user-extra-write"], state: "info", description: "A Helix-műveletek API-hozzáférést, scope-ot, fiókszerepet, monetizációs jogosultságot vagy fejlesztői/béta-hozzáférést igényelhetnek. A támogatott műveletek csak a fiók tényleges képességeivel jelenhetnek meg." }
    ];
    const controls = [];
    const tabPanels = [];
    for (const definition of definitions) {
      const tab = element("button", "twitch-module-tab", definition.label);
      tab.type = "button";
      tab.id = `twitch-module-${definition.id}-tab`;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-controls", `twitch-module-${definition.id}-panel`);
      tab.setAttribute("aria-selected", "false");
      tab.tabIndex = -1;
      const panel = element("section", "twitch-module-panel");
      panel.id = `twitch-module-${definition.id}-panel`;
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", tab.id);
      panel.tabIndex = 0;
      panel.hidden = true;
      panel.append(element("h3", "twitch-module-heading", definition.title));
      const firstSteps={overview:active?"Válassz egy feladatot a kezdőlapról vagy a menüből. Az eszközök a tényleges Twitch-jogosultság és fiókfeltételek szerint működnek.":"Először csatlakoztasd a saját Twitch-csatornádat. Ezután válassz feladatot; az eszközök csak a jóváhagyott hozzáférésekkel működnek.",stream:"Itt módosíthatod a stream címét, kategóriáját és adásbeállításait. A reklámfunkciók fiókjogosultságot igényelnek.",content:"Keresd ki a játékot vagy kategóriát név alapján; a klipek, videók és statisztikák a saját Twitch-fiókod adatai.",chat:"A kézi chatüzenetek itt küldhetők. Automatikus válaszhoz a külön chatbot beüzemelése szükséges.",moderation:"Kezdd a beállítások ellenőrzésével. Valós tiltást vagy AutoMod-döntést csak külön megerősítés után küldünk.",community:"A Twitch csatornapontok nem azonosak a SANCI saját hűségpontjaival.",interactions:"Szavazás vagy előrejelzés indítása előtt ellenőrizd a jogosultságot és az aktív kört.",games:"A várólista és a nyereményjáték a közösségi munkaterületen található.",schedule:"Itt a Twitch saját menetrendjét szerkesztheted.",events:"Az automatizációt a Chatbot munkaterületén próbáld ki, az eseménykapcsolatot külön engedélyezd.",advanced:"A speciális API-eszközök tapasztalt felhasználóknak készültek."};
      if(firstSteps[definition.id])panel.append(element("p","twitch-first-step",firstSteps[definition.id]));
      if(definition.id==="overview"){
        const start=element("div","twitch-start-card");
        start.append(element("strong","",active?"Twitch-fiók kapcsolva":"1. Csatlakoztasd a Twitch-fiókodat"),element("p","card-help",active?missingScopes?missingScopes+" opcionális vagy új hozzáférés hiányzik. Az érintett modul mutatja a pontos feltételt.":"A kért hozzáférések tárolt állapota rendben van.":"A kapcsolat nélkül a Twitch-fiók módosításai nem elérhetők."));
        const chatbot=element("a","action","Chatbot megnyitása");chatbot.href="/admin/chatbot#bot-overview";
        const community=element("a","action","Közösségi játéktér");community.href="/admin/community";
        if(!active){const connect=element("a","action primary","Twitch-fiók csatlakoztatása");connect.href="/admin/integrations?provider=twitch";start.append(connect);}
        start.append(chatbot,community);panel.append(start);
      }
      if (definition.selectors) for (const selector of definition.selectors) {
        const node = movable.get(selector);
        if (node) panel.append(node);
      }
      const tasks=workspaceTasks.filter(task=>task.module===definition.id);
      if(tasks.length){
        const directory=element("details","twitch-task-directory");directory.open=["chat","content"].includes(definition.id)||tasks.length<=8;
        directory.append(element("summary","",`Feladatok és engedélyek · ${tasks.length} művelet`),element("p","card-help","A jelzések a tárolt OAuth-jogosultságokra vonatkoznak. A Twitch külön ellenőrzi a fiókszerepet, a csatorna állapotát és az egyéb feltételeket. A navigáció nem indít Twitch-műveletet."));
        const list=element("ul","twitch-task-list");
        for(const task of tasks){
          const row=element("li","twitch-task-row");row.dataset.taskId=task.id;
          const missing=missingTaskScopes(task,grantedScopes),target=movable.get(task.selector);
          const info=element("div","twitch-task-info");
          info.append(element("strong","",task.title),element("small","",task.kind==="write"?"Módosítás":"Megtekintés"));
          row.append(info);
          const badge=element("span",`pill ${active&&target&&!missing.length?"connected":"warn"}`,!active?"Kapcsolat szükséges":!target?"Eszköz nem elérhető":missing.length?"Engedély szükséges":task.requirements.length?"Scope rendben":"Nincs külön scope");
          row.append(badge);
          const actions=element("div","twitch-task-actions");
          if(!active||missing.length){
            const consent=element("a","action",!active?"Csatlakozás":"Engedély kiválasztása");
            consent.href=task.group?taskPermissionHref(task):"/admin/integrations?provider=twitch";
            consent.setAttribute("aria-label",`${consent.textContent}: ${task.title}`);
            actions.append(consent);
          }
          if(target){
            const jump=element("button","action","Eszközhöz");jump.type="button";jump.setAttribute("aria-label",`Eszközhöz: ${task.title}`);
            jump.onclick=()=>{if(task.readKind){const select=target.querySelector("select");if(select&&!select.disabled&&Array.from(select.options).some(option=>option.value===task.readKind)){select.value=task.readKind;select.dispatchEvent(new Event("change"));}}const heading=target.querySelector("h3,h4")||target;heading.tabIndex=-1;heading.focus({preventScroll:true});heading.scrollIntoView({block:"start"});};
            actions.append(jump);
          }
          row.append(actions);list.append(row);
        }
        directory.append(list);panel.insertBefore(directory,panel.children[2]||null);
      }
      if (definition.description && !definition.state) panel.append(element("p", "card-help", definition.description));
      if (definition.selectors?.some(selector => selector.startsWith(".twitch-")) && !definition.selectors.some(selector => movable.has(selector))) {
        panel.append(element("p", "twitch-module-notice", "A Twitch-fiók csatlakoztatása és szükséges jogosultságainak jóváhagyása után jelennek meg az elérhető műveletek."));
      }
      if (definition.state) {
        const notice = element("div", `twitch-module-notice ${definition.state}`, definition.description);
        notice.setAttribute("role", "status");
        panel.append(notice);
        if (definition.id === "advanced") {
          const inventory = element("p", "card-help", "A 2026. decemberi forrásaudit 147 dokumentált Helix-műveletből 124-hez talált célzott adminútvonalat. Ez nem teljes paraméterlefedettség vagy éles provider-hitelesítés. A fejlesztői tulajdonhoz, app-szintű transporthoz és érzékeny adathoz kötött műveletek nem kapnak általános kezelőgombot. A bot EventSub-automatizáció tizenegy eseménytípust támogat.");
          panel.append(inventory);
          const scopeSummary = element("p", "card-help", grantedScopes.length ? `A Twitch-fiók ${grantedScopes.length} visszaigazolt jogosultsággal kapcsolódik.` : "Nincs visszaigazolt Twitch-jogosultság.");
          panel.append(scopeSummary);
          const links = element("ul", "twitch-doc-links");
          for (const [label, href] of [
            ["Helix API-referencia", "https://dev.twitch.tv/docs/api/reference/"],
            ["Helix API-útmutató", "https://dev.twitch.tv/docs/api/guide/"],
            ["Twitch API-dokumentáció", "https://dev.twitch.tv/docs/api/"],
            ["EventSub-referencia", "https://dev.twitch.tv/docs/eventsub/reference/"],
            ["EventSub-útmutató", "https://dev.twitch.tv/docs/eventsub/"],
            ["OAuth-jogosultságok", "https://dev.twitch.tv/docs/authentication/scopes/"],
            ["Twitch hitelesítés", "https://dev.twitch.tv/docs/authentication/"],
            ["Twitch Chat API", "https://dev.twitch.tv/docs/chat/"],
            ["Twitch Embed", "https://dev.twitch.tv/docs/embed/"],
            ["Twitch Extensions", "https://dev.twitch.tv/docs/extensions/"],
            ["Twitch Drops", "https://dev.twitch.tv/docs/drops/"],
            ["Video Broadcast", "https://dev.twitch.tv/docs/video-broadcast/"],
            ["Teljes Twitch fejlesztői dokumentáció", "https://dev.twitch.tv/docs/"]
          ]) {
            const item = element("li");
            const link = element("a", "", label);
            link.href = href; link.target = "_blank"; link.rel = "noopener noreferrer";
            item.append(link); links.append(item);
          }
          panel.append(links);
        }
      }
      if (isTwitchAdmin) {
        const destinations = {
          overview: [["Chatbot Studio","Parancsok, időzítők, folyamatok", "/admin/chatbot"],["Közösségi játéktér","Jelentkezések, sorsolás és nyereményjáték","/admin/community"]],
          chat: [["Parancsok","Válaszok, aliasok és feltételek","/admin/chatbot#bot-commands"],["Időzítők","Ütemezés és futásállapot","/admin/chatbot#bot-timers"],["Automatizáció","Vizualizált folyamatok","/admin/chatbot#bot-automation"]],
          moderation: [["Bot moderáció","Piszkozat, szimuláció és szabályok","/admin/chatbot#bot-moderation"]],
          community: [["SANCI pontok és jutalmak","Külön SANCI egyenleg és jutalombolt","/admin/chatbot#bot-points"],["Közösségi játéktér","Várólista és nyereményjáték","/admin/community"]],
          games: [["Közösségi játéktér megnyitása","Adminisztráció és körök","/admin/community"]],
          events: [["Bot eseménykapcsolatok","Esemény-feliratkozások","/admin/chatbot#bot-events"],["OBS és overlay","Böngészőforrás és riasztások","/admin/chatbot#bot-overlays"],["Diagnosztika","Helyi kapcsolati és futási állapot","/admin/chatbot#bot-health"]]
        };
        if (definition.id === "overview") {
          const metrics = element("div", "stream-summary");
          for (const [value,label] of [[String(grantedScopes.length),"Visszaigazolt scope"],[String(definitions.length),"Kezelési terület"],["OAuth","Közvetlen Twitch kapcsolat"]]) {
            const item=element("div","stream-stat");item.append(element("strong","",value),element("small","",label));metrics.append(item);
          }
          panel.insertBefore(metrics,panel.children[1]||null);
        }
        if (destinations[definition.id]) {
          const quick=element("div","stream-quick-grid");
          for (const [label,desc,href] of destinations[definition.id]) {
            const a=element("a","stream-quick");a.href=href;a.append(element("strong","",label),element("small","",desc));quick.append(a);
          }
          panel.insertBefore(quick,panel.children[definition.id==="overview"?2:1]||null);
        }
      }
      controls.push(tab); tabPanels.push(panel); moduleTabs.append(tab); panels.append(panel);
    }
    const overviewPanel=tabPanels[0];
    const launcher=element("section","twitch-launcher");launcher.setAttribute("aria-labelledby","twitch-launcher-title");
    const launcherHeading=element("h4","","Mit szeretnél csinálni?");launcherHeading.id="twitch-launcher-title";
    launcher.append(launcherHeading,element("p","card-help","A műveletek jogosultságát a saját fülükön külön látod."));
    const cards=element("div","twitch-launcher-grid");
    for(const [index,definition] of definitions.entries()){
      if(index===0)continue;
      const tasks=workspaceTasks.filter(task=>task.module===definition.id);
      const ready=active?tasks.filter(task=>movable.has(task.selector)&&!missingTaskScopes(task,grantedScopes).length).length:0;
      const shortcut=element("button","stream-quick twitch-launcher-card");shortcut.type="button";
      shortcut.append(element("strong","",definition.label),element("small","",definition.title));
      if(tasks.length)shortcut.append(element("span","twitch-launcher-meta",active?`${ready}/${tasks.length} feladat scope-feltétele teljesül`:"Twitch-kapcsolat szükséges"));
      shortcut.onclick=()=>{activate(index,false,true);const heading=tabPanels[index].querySelector(".twitch-module-heading");heading.tabIndex=-1;heading.focus({preventScroll:true});heading.scrollIntoView({block:"start"});};
      cards.append(shortcut);
    }
    launcher.append(cards);
    if(isTwitchAdmin){
      const tasks=element("section","v3-task-panel");
      tasks.append(element("h4","","Gyakori Twitch-feladatok"));
      const list=element("ul","v3-task-list");
      for(const [title,detail,view,selector] of [
        ["Csatornaadatok szerkesztése","Cím, kategória és címkék","stream",".twitch-broadcast"],
        ["Klipek és VOD","Saját csatornatartalmak","content",".twitch-content-library"],
        ["Stream Together","Vendégstream-beállítások","stream",".twitch-guest-star-read"],
        ["Natív moderáció","Twitch saját moderációs eszközei","moderation",".twitch-moderation"],
        ["Bővítmények","Telepített Twitch-bővítmények","advanced",".twitch-user-extra-read"]
      ]){
        const index=definitions.findIndex(item=>item.id===view);
        const row=element("li"),label=element("div"),target=movable.get(selector);
        label.append(element("strong","",title),element("small","",detail));
        const button=element("button",list.children.length?"":"v3-action-primary","Megnyitás");button.type="button";button.setAttribute("aria-label",title+" megnyitása");
        button.onclick=()=>{
          activate(index,false,true);
          const host=target||tabPanels[index];
          const disclosure=host.closest("details");if(disclosure)disclosure.open=true;
          const heading=host.querySelector("h3,h4,h5,legend")||host;
          heading.tabIndex=-1;heading.focus({preventScroll:true});heading.scrollIntoView({block:"start"});
        };
        row.append(label,button);list.append(row);
      }
      tasks.append(list);
      overviewPanel.insertBefore(tasks,overviewPanel.children[1]||null);
      const extras=element("details","v3-twitch-extra");
      extras.append(element("summary","","További Twitch-területek"));
      overviewPanel.append(extras);extras.append(launcher);
    }
    if(!isTwitchAdmin)overviewPanel.insertBefore(launcher,overviewPanel.querySelector(".account"));
    const activate = (index, focus = false, updateHistory = false) => {
      controls.forEach((tab, current) => {
        const selected = current === index;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        tabPanels[current].hidden = !selected;
      });
      const id = definitions[index]?.id || "overview";
      if (updateHistory && location.hash !== `#twitch-${id}`) history.pushState({ twitchModule: id }, "", `#twitch-${id}`);
      if (focus) controls[index]?.focus();
      if(moduleTabs.getAttribute("aria-orientation")==="horizontal"&&controls[index])controls[index].scrollIntoView({block:"nearest",inline:"nearest"});
    };
    controls.forEach((tab, index) => {
      tab.addEventListener("click", () => activate(index, false, true));
      tab.addEventListener("keydown", (event) => {
        let next = index;
        const vertical=moduleTabs.getAttribute("aria-orientation")==="vertical";
        if (event.key === (vertical?"ArrowDown":"ArrowRight")) next = (index + 1) % controls.length;
        else if (event.key === (vertical?"ArrowUp":"ArrowLeft")) next = (index - 1 + controls.length) % controls.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = controls.length - 1;
        else return;
        event.preventDefault(); activate(next, true, true);
      });
    });
    const activateFromLocation = () => {
      const key = location.hash.startsWith("#twitch-") ? location.hash.slice("#twitch-".length) : "overview";
      const index = definitions.findIndex((definition) => definition.id === key);
      activate(index < 0 ? 0 : index);
    };
    addEventListener("popstate", activateFromLocation, { signal: twitchModuleNavigationController.signal });
    addEventListener("hashchange", activateFromLocation, { signal: twitchModuleNavigationController.signal });
    if (isTwitchAdmin) {
      const rail=element("aside","stream-rail"), shell=element("div","stream-shell");
      const heading=element("div","stream-rail-title","TWITCH ESZKÖZTÁR");
      const label=element("label","stream-search-label","Eszköz keresése");
      const search=element("input","stream-search");search.type="search";search.placeholder="Pl. reklám, klip, AutoMod";search.id="twitch-tool-search";label.htmlFor=search.id;
      const results=element("div","stream-search-results");results.setAttribute("aria-live","polite");results.hidden=true;
      const entries=definitions.flatMap((d,i)=>[{i,label:d.label,node:tabPanels[i]},...Array.from(tabPanels[i].querySelectorAll("h3,h4,h5,legend, .stream-quick:not(.twitch-launcher-card) strong, .twitch-task-info strong")).map(n=>({i,label:n.textContent,node:n}))]);
      search.addEventListener("input",()=>{
        results.replaceChildren();const q=searchKey(search.value.trim());results.hidden=!q;if(!q)return;
        const found=entries.filter(e=>searchKey(e.label).includes(q)).slice(0,20);
        for(const entry of found){const b=element("button","",definitions[entry.i].label+" · "+entry.label);b.type="button";b.onclick=()=>{activate(entry.i,false,true);const detail=entry.node.closest("details");if(detail)detail.open=true;entry.node.tabIndex=-1;entry.node.focus({preventScroll:true});entry.node.scrollIntoView({block:"start"});};results.append(b);}
        if(!found.length)results.append(element("small","","Nincs találat."));
      });
      const orientation=()=>moduleTabs.setAttribute("aria-orientation",matchMedia("(max-width: 850px)").matches?"horizontal":"vertical");orientation();matchMedia("(max-width: 850px)").addEventListener("change",orientation,{signal:twitchModuleNavigationController.signal});
      rail.append(heading,label,search,results,moduleTabs);shell.append(rail,panels);card.append(shell);
    } else card.append(moduleTabs, panels);
    activateFromLocation();
  }

  function getProviderStatus(provider, configured, schemaReady, connection) {
    if(provider === "twitch" && connection?.status === "revocation_pending") return "Leválasztás ellenőrzésre vár";
    const connected = Boolean(connection?.connected);
    if (provider === "twitch" && connected) {
      const expiresAt = Date.parse(connection?.accessTokenExpiresAt || "");
      if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return "Ellenőrzés szükséges";
    }
    if (connected) return "Kapcsolva";
    if (!schemaReady && provider !== "twitch") return "Tárolásra vár";
    if (!configured) return "Beállításra vár";
    return "Nincs kapcsolat";
  }

  function renderProviderTabs(entries) {
    tablist.replaceChildren();
    grid.replaceChildren();
    const controls = [];
    const panels = [];
    entries.forEach(({ provider, configured, schemaReady, connection, requestedScopes, permissionCatalog }) => {
      const definition = labels[provider];
      const tab = element("button", "provider-tab");
      tab.type = "button";
      tab.id = `${provider}-tab`;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-controls", `${provider}-panel`);
      tab.setAttribute("aria-selected", "false");
      tab.tabIndex = -1;
      const icon = element("span", "provider-tab-icon", definition.icon);
      icon.setAttribute("aria-hidden", "true");
      const name = element("span", "provider-tab-name", definition.name);
      const providerStatus = getProviderStatus(provider, configured, schemaReady, connection);
      const state = element("span", "provider-tab-state", providerStatus);
      state.dataset.state = providerStatus === "Kapcsolva" ? "connected" : "";
      state.setAttribute("aria-hidden", "true");
      tab.setAttribute("aria-label", `${definition.name}: ${providerStatus}`);
      tab.append(icon, name, state);

      const panel = element("section", "provider-panel");
      panel.id = `${provider}-panel`;
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", tab.id);
      panel.tabIndex = 0;
      panel.hidden = true;
      panel.append(renderProvider(provider, configured, schemaReady, connection, requestedScopes, permissionCatalog));

      controls.push(tab);
      panels.push(panel);
      tablist.append(tab);
      grid.append(panel);
    });
    const activate = (index, focus = false) => {
      controls.forEach((tab, current) => {
        const selected = current === index;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
        panels[current].hidden = !selected;
      });
      activeProvider = entries[index]?.provider || null;
      if (focus) controls[index]?.focus();
    };
    const catalog=$("#connection-directory"), rows=$("#connection-rows");
    if(!isTwitchAdmin&&catalog&&rows){
      rows.replaceChildren();
      catalog.hidden=!entries.length;
      entries.forEach(({provider,configured,schemaReady,connection},index)=>{
        const condition=getProviderStatus(provider,configured,schemaReady,connection);
        const row=element("tr");
        const identity=element("td");
        identity.append(element("strong","",labels[provider].name),element("small","",typeof connection?.account?.name==="string"&&connection.account.name?connection.account.name:"Nincs mentett fióknév"));
        const state=element("td");
        const tone=condition==="Kapcsolva"?"good":condition==="Nincs kapcsolat"?"neutral":"warning";
        state.append(element("span","v3-state v3-state--"+tone,condition));
        const latest=element("td","",connection?.lastValidatedAt?escapeDate(connection.lastValidatedAt).replace(/^Utoljára ellenőrizve: /u,""):"—");
        const action=element("td");
        const button=element("button","",condition==="Kapcsolva"?"Részletek":"Kezelés");
        button.type="button";button.setAttribute("aria-label",labels[provider].name+" kapcsolat kezelése");
        button.onclick=()=>{
          activate(index);
          const target=panels[index];
          target.focus({preventScroll:true});target.scrollIntoView({block:"start"});
        };
        action.append(button);row.append(identity,state,latest,action);rows.append(row);
      });
    }
    controls.forEach((tab, index) => {
      tab.addEventListener("click", () => activate(index));
      tab.addEventListener("keydown", (event) => {
        let next = index;
        const nextKey = tablist.getAttribute("aria-orientation") === "vertical" ? "ArrowDown" : "ArrowRight";
        const previousKey = tablist.getAttribute("aria-orientation") === "vertical" ? "ArrowUp" : "ArrowLeft";
        if (event.key === nextKey) next = (index + 1) % controls.length;
        else if (event.key === previousKey) next = (index - 1 + controls.length) % controls.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = controls.length - 1;
        else return;
        event.preventDefault();
        activate(next, true);
      });
    });
    if (!entries.length) return;
    const queryProvider = new URLSearchParams(location.search).get("provider");
    const preferredProvider = [activeProvider, queryProvider, "twitch"].find((candidate) => entries.some((entry) => entry.provider === candidate));
    activate(entries.findIndex((entry) => entry.provider === preferredProvider));
  }

  function renderTwitchChatters(card, canRead) {
    const section = element("section", "twitch-chatters");
    section.setAttribute("aria-labelledby", "twitch-chatters-title");
    const heading = element("h3", "", "Csatlakozott Twitch-chatfelhasználók");
    heading.id = "twitch-chatters-title";
    const note = element("p", "card-help", "Ez a Twitch által visszaadott, chathez csatlakozott felhasználólista. Nem nézőlista, nem igazolja, hogy valaki nézi az adást, és nem mér nézési időt. A Twitch listája késhet.");
    const statusText = element("p", "chatters-status", "A lista adatvédelmi és API-terhelési okból nem töltődik be automatikusan.");
    statusText.setAttribute("role", "status");
    statusText.setAttribute("aria-live", "polite");
    const list = element("ul", "chatters-list");
    const actions = element("div", "chatters-actions");
    const load = element("button", "action primary", "Chatlista lekérése");
    load.type = "button";
    const more = element("button", "action", "További chatfelhasználók betöltése");
    more.type = "button";
    more.hidden = true;
    actions.append(load, more);
    section.append(heading, note, statusText, list, actions);
    if (!canRead) {
      statusText.textContent = "A Twitch-chatlista megtekintéséhez moderator:read:chatters jogosultság szükséges. A broadcaster vagy egy moderátor hagyhatja jóvá újracsatlakozáskor.";
      load.hidden = true;
      const reconnect = element("a", "action primary", "Twitch-chatlista engedélyezése");
      reconnect.href = taskPermissionHref(taskById("chatters"));
      actions.append(reconnect);
      card.append(section);
      return;
    }
    card.append(section);

    const maxRows = 500;
    let rows = 0;
    let total = 0;
    let cursor = null;
    let pending = false;
    const appendRows = (items) => {
      for (const user of items) {
        if (rows >= maxRows) break;
        const item = element("li", "chatters-entry");
        item.dataset.userId = user.id;
        item.append(element("span", "chatters-name", user.name), element("span", "card-help", `@${user.login}`));
        list.append(item);
        rows++;
      }
    };
    const updateStatus = () => {
      statusText.textContent = `A Twitch összesen ${total} chathez csatlakozott felhasználót jelzett; ${rows} név van betöltve. Ez nem nézőszám és nem nézési idő.`;
      more.hidden = !cursor || rows >= maxRows;
      if (rows >= maxRows && cursor) statusText.textContent += " A megjelenítés biztonsági korlátja 500 név; frissíts a lista elejéről.";
    };
    const loadPage = async (reset) => {
      if (pending) return;
      if (reset) { rows = 0; total = 0; cursor = null; list.replaceChildren(); }
      pending = true;
      load.disabled = true;
      more.disabled = true;
      load.textContent = reset && rows === 0 ? "Chatlista lekérése…" : "Chatlista frissítése…";
      if (!reset) more.textContent = "Betöltés…";
      statusText.textContent = "A Twitch chatlistájának lekérése…";
      try {
        const query = cursor ? `?${new URLSearchParams({ after: cursor })}` : "";
        const page = await api(`/api/integrations/twitch/chatters${query}`);
        if (!Array.isArray(page.items) || !Number.isSafeInteger(page.total) || !(page.nextCursor === null || typeof page.nextCursor === "string")) throw new Error("INVALID_CHATTER_PAGE");
        total = page.total;
        appendRows(page.items);
        cursor = page.nextCursor;
        load.textContent = "Chatlista frissítése";
        updateStatus();
      } catch (cause) {
        if (!rows) list.replaceChildren();
        cursor = null;
        load.textContent = "Chatlista lekérése";
        statusText.textContent = cause.message === "TWITCH_CHATTERS_SCOPE_REQUIRED" || cause.message === "TWITCH_REAUTHORIZATION_REQUIRED"
          ? "A Twitch nem adta meg a chatlista jogosultságát. Engedélyezd újra a kapcsolatot, majd próbáld ismét."
          : cause.message === "TWITCH_CHATTERS_FORBIDDEN"
            ? "A Twitch-fióknak a csatorna broadcasterének vagy moderátorának kell lennie, és a chatlista-jogosultságot is jóvá kell hagynia."
            : "A Twitch chatlistája most nem érhető el. Próbáld meg később; az adatokat nem mentettük el.";
      } finally {
        pending = false;
        load.disabled = false;
        more.disabled = false;
        more.hidden = !cursor || rows >= maxRows;
        more.textContent = "További chatfelhasználók betöltése";
      }
    };
    load.addEventListener("click", () => { void loadPage(true); });
    more.addEventListener("click", () => { void loadPage(false); });
  }

  function renderModerationIdentityLookup(section, config) {
    const panel=element("section","moderation-composer");panel.setAttribute("aria-label",config.label);
    panel.append(element("h4","",config.title),element("p","card-help","Pontos Twitch-fiók ellenőrzése a teljes lista áttöltése nélkül. A keresés nem módosít jogosultságot és nem tilt senkit."));
    const mode=element("select","broadcast-category");mode.setAttribute("aria-label",config.label+" keresési mód");
    for(const [value,title] of [["login","Twitch bejelentkezési név"],["id","Numerikus Twitch-azonosító"]]){const option=element("option","",title);option.value=value;mode.append(option);}
    const query=element("input","broadcast-title");query.type="text";query.maxLength=32;query.autocomplete="off";query.placeholder="@felhasználónév";query.setAttribute("aria-label",config.label+" keresett fiók");
    const button=element("button","action","Fiók ellenőrzése");button.type="button";
    const result=element("p","card-help");result.setAttribute("role","status");result.setAttribute("aria-live","polite");
    const prepare=element("button","action","Azonosító átvitele a szerkesztőbe");prepare.type="button";prepare.hidden=true;
    const controls=element("div","moderation-actions");controls.append(button,prepare);panel.append(mode,query,controls,result);section.append(panel);
    let nonce=0, selected=null;
    const invalidate=()=>{nonce++;selected=null;result.textContent="";prepare.hidden=true;button.disabled=!config.canRead();};
    query.oninput=invalidate;mode.onchange=()=>{query.value="";query.placeholder=mode.value==="login"?"@felhasználónév":"123456789";invalidate();};
    prepare.onclick=()=>{if(selected&&config.canManage()&&config.canPrepare())config.prepare(selected);};
    button.onclick=async()=>{
      if(!config.canRead()||button.disabled)return;
      const selection=++nonce;selected=null;prepare.hidden=true;button.disabled=true;
      const raw=query.value.trim(),login=mode.value==="login"?raw.replace(/^@/,"").toLowerCase():null;
      if(login!==null?!/^[a-z0-9_]{1,25}$/u.test(login):! /^[1-9][0-9]{0,31}$/u.test(raw)){result.textContent="Adj meg pontos Twitch-nevet vagy numerikus azonosítót.";button.disabled=false;return;}
      result.textContent="Fiók ellenőrzése…";
      try{
        let id=raw,display=raw;
        if(login!==null){
          const lookup=await api("/api/integrations/twitch/discovery?"+new URLSearchParams({kind:"users",query:login}));
          if(selection!==nonce)return;
          if(!Array.isArray(lookup?.items)||lookup.items.length>1)throw new Error("invalid");
          if(!lookup.items.length){result.textContent="Nincs ilyen pontos Twitch-bejelentkezési név.";return;}
          const user=lookup.items[0];
          if(typeof user.id!=="string"||! /^[1-9][0-9]{0,31}$/u.test(user.id)||String(user.login).toLowerCase()!==login)throw new Error("invalid");
          id=user.id;display="@"+login+" ("+id+")";
        }
        const data=await config.lookup(id);
        if(selection!==nonce)return;
        if(!Array.isArray(data?.items)||data.items.length>1||data.items.some(row=>row.id!==id)||data.nextCursor!==null)throw new Error("invalid");
        const row=data.items[0];selected=id;
        result.textContent=(row?"@"+row.login+" ("+id+")":display)+" · "+config.describe(row);
        prepare.hidden=!config.canManage()||!config.canPrepare();
      }catch{if(selection===nonce)result.textContent="A Twitch-fiók állapota nem igazolható. Nem készítünk elő műveletet.";}
      finally{if(selection===nonce)button.disabled=!config.canRead();}
    };
    return invalidate;
  }

  function renderTwitchModeration(card, canRead, canManage, source) {
    const sourceId=typeof source?.id==="string"&&/^\d{1,32}$/u.test(source.id)?source.id:null;
    canManage = canManage && !!sourceId;
    let sourceChanged=false;
    const section = element("section", "twitch-moderation");
    section.setAttribute("aria-labelledby", "twitch-moderation-title");
    const heading = element("h3", "", "Tiltások és timeoutok"); heading.id = "twitch-moderation-title";
    const note = element("p", "card-help", "A lista a Twitch chatmoderációs állapotát mutatja. A tiltás és feloldás azonnal érvényesül a csatornán. A Twitch moderator:manage:banned_users jogosultsága szükséges a módosításhoz.");
    const status = element("p", "moderation-status", "A tiltáslista nem töltődik be automatikusan.");
    status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    const list = element("div", "moderation-list");
    const reload = element("button", "action", "Tiltáslista frissítése"); reload.type = "button";
    const more = element("button", "action", "Korábbi tételek betöltése"); more.type = "button"; more.hidden = true;
    const actions = element("div", "moderation-actions"); actions.append(reload, more);
    section.append(heading, note, status, list, actions);
    if (!canRead) {
      status.textContent = "A tiltások megtekintéséhez moderation:read vagy moderator:manage:banned_users Twitch-jogosultság szükséges.";
      reload.hidden = true;
      const reconnect = element("a", "action primary", "Tiltáslista jogosultságának engedélyezése"); reconnect.href = taskPermissionHref(taskById("bans-read")); actions.append(reconnect);
      card.append(section); return;
    }
    const form = element("form", "moderation-composer"); form.setAttribute("aria-label", "Twitch-felhasználó tiltása vagy timeoutja");
    const userLabel = element("label", "broadcast-label", "Twitch felhasználóazonosító");
    const userId = element("input", "broadcast-title"); userId.inputMode = "numeric"; userId.pattern = "[0-9]{1,32}"; userId.required = true; userId.maxLength = 32; userId.autocomplete = "off"; userId.disabled = !canManage; userLabel.append(userId);
    const modeLabel = element("label", "broadcast-label", "Művelet");
    const mode = element("select", "broadcast-category"); mode.disabled = !canManage;
    for (const [value, label] of [["timeout", "Időkorlát (timeout)"], ["ban", "Végleges tiltás"]]) { const option = element("option", "", label); option.value = value; mode.append(option); }
    modeLabel.append(mode);
    const durationLabel = element("label", "broadcast-label", "Timeout hossza másodpercben (1–1 209 600)");
    const duration = element("input", "broadcast-title"); duration.type = "number"; duration.min = "1"; duration.max = "1209600"; duration.step = "1"; duration.value = "600"; duration.required = true; duration.disabled = !canManage; durationLabel.append(duration);
    const reasonLabel = element("label", "broadcast-label", "Indok (opcionális, legfeljebb 500 karakter)");
    const reason = element("textarea", "broadcast-tags"); reason.rows = 3; reason.maxLength = 500; reason.disabled = !canManage; reasonLabel.append(reason);
    const submit = element("button", "action danger", "Tiltás alkalmazása"); submit.type = "submit"; submit.disabled = !canManage;
    const composerHelp = element("p", "card-help", "Beküldés előtt megerősítést kérünk. Pontos Twitch-bejelentkezési névből az ellenőrző eszköz előkészítheti az azonosítót; sosem választ automatikusan fiókot.");
    const presets=element("div","permission-presets");presets.setAttribute("role","group");presets.setAttribute("aria-label","Timeout gyorsbeállítások");
    for(const [labelText,seconds] of [["1 perc",60],["10 perc",600],["1 óra",3600],["1 nap",86400]]){
      const button=element("button","action",labelText);button.type="button";button.onclick=()=>{if(!canManage||loading||writing||uncertain)return;mode.value="timeout";duration.value=String(seconds);durationLabel.hidden=false;duration.required=true;writeControls();};presets.append(button);
    }
    form.append(userLabel, modeLabel, durationLabel, presets,reasonLabel, composerHelp, submit);
    if (!canManage) {
      status.textContent = "A tiltások módosításához moderator:manage:banned_users szükséges. A broadcaster a Twitch-fiók újraengedélyezésekor adhatja meg.";
      const reconnect = element("a", "action primary", "Moderációs műveletek engedélyezése"); reconnect.href = taskPermissionHref(taskById("bans-write")); form.append(reconnect);
    }
    section.append(form);
    card.append(section);

    let cursor = null, loading = false, writing = false, uncertain = false;
    const rowButtons=[];
    const writeControls = () => { reload.disabled = sourceChanged || loading; more.disabled = sourceChanged || loading || writing; submit.disabled = !canManage || loading || writing || uncertain; userId.disabled = !canManage || loading || writing || uncertain; mode.disabled = !canManage || loading || writing || uncertain; duration.disabled = !canManage || loading || writing || uncertain || mode.value !== "timeout"; reason.disabled = !canManage || loading || writing || uncertain; for(const button of [...presets.querySelectorAll("button"),...rowButtons])button.disabled=!canManage||loading||writing||uncertain; };
    mode.addEventListener("change", () => { durationLabel.hidden = mode.value !== "timeout"; duration.required = mode.value === "timeout"; writeControls(); });
    const loadPage = async (append = false) => {
      if (sourceChanged || loading || writing) return;
      loading = true; reload.disabled = true; more.disabled = true; status.textContent = "A Twitch tiltáslista lekérése…";
      if (!append) { cursor = null; list.replaceChildren();rowButtons.length=0; }
      try {
        const query = append && cursor ? `?${new URLSearchParams({ after: cursor })}` : "";
        const result = await api(`/api/integrations/twitch/moderation-bans${query}`);
        if (!Array.isArray(result?.items) || !(result.nextCursor === null || typeof result.nextCursor === "string")) throw new Error("TWITCH_MODERATION_INVALID_RESPONSE");
        for (const ban of result.items) {
          if (!/^[0-9]{1,32}$/u.test(String(ban?.id || "")) || typeof ban.login !== "string" || typeof ban.name !== "string") continue;
          const article = element("article", "moderation-entry");
          article.append(element("strong", "", ban.name), element("span", "card-help", `@${ban.login} · ${ban.expiresAt ? `timeout eddig: ${ban.expiresAt}` : "végleges tiltás"}`));
          const created = element("time", "card-help", `Módosítva: ${ban.createdAt}`); article.append(created);
          if (canManage) {
            const unban = element("button", "action", "Feloldás"); unban.type = "button";rowButtons.push(unban);
            unban.addEventListener("click", async () => {
              if (!window.confirm(`Feloldod @${ban.login} Twitch-chattiltását vagy timeoutját?`)) return;
              await write({ action: "unban", userId: ban.id }, "A Twitch elfogadta a feloldást.");
            }); article.append(unban);
          }
          list.append(article);
        }
        cursor = result.nextCursor; more.hidden = !cursor; if(!append)uncertain = false;
        status.textContent = list.childElementCount ? "A Twitch tiltáslistája frissült. Az esetleges párhuzamos moderátori módosítások miatt a művelet előtt frissíts." : "A Twitch jelenleg nem adott vissza tiltást vagy timeoutot.";
      } catch {
        cursor = null; more.hidden = true; status.textContent = "A Twitch tiltáslistája nem érhető el. Ellenőrizd a jogosultságot és próbáld később.";
      } finally { loading = false; writeControls(); }
    };
    const write = async (payload, success) => {
      if (loading || writing || uncertain || !canManage) return;
      writing = true; writeControls(); status.textContent = "A Twitch moderációs művelet feldolgozása…";
      try {
        await api("/api/integrations/twitch/moderation-bans", { method: "POST", headers: { Origin: location.origin, "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, confirmed: true, expectedBroadcasterId:sourceId }) });
        writing = false; writeControls(); status.textContent = success; await loadPage(false);
      } catch (error) {
        if(twitchWriteAccessChanged(error)){sourceChanged=true;uncertain=true;list.replaceChildren();rowButtons.length=0;userId.value="";reason.value="";more.hidden=true;resetLookup(); status.textContent=twitchWriteAccessMessage(error);return;}
        if (error instanceof TypeError || error?.message === "TWITCH_MODERATION_RESULT_UNCONFIRMED" || error?.message === "TWITCH_MODERATION_UNAVAILABLE") uncertain = true;
        status.textContent = uncertain ? "A Twitch nem erősítette meg a művelet eredményét. Ne ismételd meg: frissítsd előbb a tiltáslistát." : error?.message === "TWITCH_REAUTHORIZATION_REQUIRED" ? "A Twitch-engedély lejárt vagy hiányzik. Engedélyezd újra a kapcsolatot." : "A Twitch elutasította vagy korlátozta a műveletet. Frissítsd a listát, majd ellenőrizd a Twitch kezelőfelületét.";
      } finally { writing = false; writeControls(); }
    };
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!canManage || loading || writing || uncertain || sourceChanged) return;
      const id = userId.value.trim(), timeoutSeconds = Number(duration.value), isTimeout = mode.value === "timeout";
      if (!/^[0-9]{1,32}$/u.test(id) || (isTimeout && (!Number.isSafeInteger(timeoutSeconds) || timeoutSeconds < 1 || timeoutSeconds > 1_209_600))) { status.textContent = "Adj meg érvényes Twitch-felhasználóazonosítót és a megadott időtartományba eső timeoutot."; return; }
      const label = isTimeout ? `${timeoutSeconds} másodperces timeout` : "végleges chattiltás";
      if (!window.confirm(`Biztosan alkalmazod a(z) ${label} műveletet a ${id} Twitch-felhasználóra?`)) return;
      await write({ action: "ban", ban: { userId: id, duration: isTimeout ? timeoutSeconds : null, reason: reason.value } }, "A Twitch elfogadta a moderációs műveletet.");
    });
    reload.addEventListener("click", () => { void loadPage(false); });
    more.addEventListener("click", () => { void loadPage(true); });
    const resetLookup=renderModerationIdentityLookup(section,{label:"Tiltásellenőrzés",title:"Pontos tiltásellenőrzés",canRead:()=>canRead&&!sourceChanged,canManage:()=>canManage&&!sourceChanged,canPrepare:()=>!loading&&!writing&&!uncertain,
      lookup:id=>api("/api/integrations/twitch/moderation-bans?"+new URLSearchParams({user_id:id})),
      describe:row=>row?(row.expiresAt?"Timeout lejárata: "+row.expiresAt:"Végleges tiltás"):"Nincs aktuális tiltás vagy timeout a Twitch válaszában.",
      prepare:id=>{userId.value=id;userId.focus();}});
    writeControls();
  }

  function renderTwitchModerationControls(card, granted, source) {
    const sourceId=typeof source?.id==="string"&&/^\d{1,32}$/u.test(source.id)?source.id:null;
    let sourceChanged=false;
    const section = element("section", "twitch-moderation-controls");
    section.setAttribute("aria-labelledby", "twitch-moderation-controls-title");
    const heading = element("h3", "", "AutoMod, Shield Mode és figyelmeztetések"); heading.id = "twitch-moderation-controls-title";
    const status = element("p", "moderation-controls-status", "A Twitch moderációs beállításai frissítésre várnak."); status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    const refresh = element("button", "action", "Moderációs állapot frissítése"); refresh.type = "button";
    const scopes = {
      automodRead: granted.includes("moderator:read:automod_settings") || granted.includes("moderator:manage:automod_settings"),
      automodManage: !!sourceId && granted.includes("moderator:manage:automod_settings"),
      shieldRead: granted.includes("moderator:read:shield_mode") || granted.includes("moderator:manage:shield_mode"),
      shieldManage: !!sourceId && granted.includes("moderator:manage:shield_mode"),
      warn: !!sourceId && granted.includes("moderator:manage:warnings")
    };
    const consent = (label,task) => { const link = element("a", "action primary", label); link.href = taskPermissionHref(taskById(task)); return link; };

    const automod = element("section", "moderation-controls-group");
    automod.append(element("h4", "", "AutoMod érzékenység"));
    automod.append(element("p", "card-help", "A Twitch AutoMod szűrési szintjei 0–4 közöttiek. Egyéni mód mentésekor mind a nyolc kategória értékét együtt küldjük, mert a Twitch a kihagyott kategóriákat nullára állítja."));
    const automodForm = element("form", "moderation-composer"); automodForm.setAttribute("aria-label", "Twitch AutoMod beállítások");
    const modeLabel = element("label", "broadcast-label", "Beállítási mód");
    const mode = element("select", "broadcast-category"); mode.setAttribute("aria-label", "AutoMod beállítási mód");
    for (const [value, label] of [["overall", "Egységes Twitch-szint"], ["custom", "Egyéni kategóriaszintek"]]) { const option = element("option", "", label); option.value = value; mode.append(option); }
    modeLabel.append(mode);
    const overallLabel = element("label", "broadcast-label", "AutoMod szint (0–4)");
    const overall = element("select", "broadcast-category"); overall.setAttribute("aria-label", "AutoMod szint (0–4)");
    addAutoModLevels(overall); overallLabel.append(overall);
    const categoryNames = [["aggression", "Agresszió"], ["bullying", "Zaklatás"], ["disability", "Fogyatékosság elleni gyűlölet"], ["misogyny", "Nőgyűlölet"], ["race_ethnicity_or_religion", "Faj, etnikum vagy vallás"], ["sex_based_terms", "Szexuális kifejezések"], ["sexuality_sex_or_gender", "Szexualitás, nem vagy identitás"], ["swearing", "Trágárság"]];
    const categories = new Map();
    const categoryFields = element("div", "moderation-controls-categories");
    for (const [key, label] of categoryNames) { const fieldLabel = element("label", "broadcast-label", label); const select = element("select", "broadcast-category"); select.setAttribute("aria-label", `AutoMod: ${label}`); addAutoModLevels(select); fieldLabel.append(select); categoryFields.append(fieldLabel); categories.set(key, select); }
    const saveAutoMod = element("button", "action primary", "AutoMod beállítások mentése"); saveAutoMod.type = "submit";
    automodForm.append(modeLabel, overallLabel, categoryFields, saveAutoMod);
    if (!scopes.automodRead) { automodForm.hidden = true; automod.append(consent("AutoMod megtekintésének engedélyezése","automod-read")); }
    else if (!scopes.automodManage) { saveAutoMod.disabled = true; automodForm.append(consent("AutoMod módosításának engedélyezése","automod-write")); }
    automod.append(automodForm);

    const shield = element("section", "moderation-controls-group"); shield.append(element("h4", "", "Shield Mode"));
    shield.append(element("p", "card-help", "A Shield Mode a Twitch felületén előre megadott védelmi felülírásokat kapcsolja be vagy ki."));
    const shieldState = element("p", "shield-mode-state", scopes.shieldRead ? "Állapot lekérésre vár." : "Az állapot olvasásához moderator:read:shield_mode szükséges."); shieldState.setAttribute("role", "status");
    const shieldToggle = element("button", "action danger", "Shield Mode aktiválása"); shieldToggle.type = "button"; shieldToggle.disabled = !scopes.shieldManage;
    if (!scopes.shieldRead) shield.append(consent("Shield Mode megtekintésének engedélyezése","shield-read"));
    else if (!scopes.shieldManage) shield.append(consent("Shield Mode módosításának engedélyezése","shield-write"));
    shield.append(shieldState, shieldToggle);

    const warning = element("section", "moderation-controls-group"); warning.append(element("h4", "", "Felhasználó figyelmeztetése"));
    warning.append(element("p", "card-help", "A figyelmeztetés addig megakadályozza a felhasználó chatelését, amíg vissza nem igazolja; egy újabb figyelmeztetés lecseréli az előzőt."));
    const warningForm = element("form", "moderation-composer"); warningForm.setAttribute("aria-label", "Twitch-felhasználó figyelmeztetése");
    const userLabel = element("label", "broadcast-label", "Twitch felhasználóazonosító"); const userId = element("input", "broadcast-title"); userId.inputMode = "numeric"; userId.pattern = "[0-9]{1,32}"; userId.maxLength = 32; userId.required = true; userId.autocomplete = "off"; userLabel.append(userId);
    const reasonLabel = element("label", "broadcast-label", "Indok (kötelező, legfeljebb 500 karakter)"); const reason = element("textarea", "broadcast-tags"); reason.rows = 3; reason.maxLength = 500; reason.required = true; reasonLabel.append(reason);
    const warn = element("button", "action danger", "Figyelmeztetés küldése"); warn.type = "submit"; warn.disabled = !scopes.warn;
    warningForm.append(userLabel, reasonLabel, warn);
    if (!scopes.warn) warningForm.append(consent("Figyelmeztetés küldésének engedélyezése","warn"));
    warning.append(warningForm);

    const doc = element("p", "card-help", "Az írási műveletek közvetlenül a Twitch-csatornán érvényesülnek; a válasz bizonytalansága esetén ne ismételd meg őket, hanem frissítsd az állapotot.");
    section.append(heading, status, refresh, automod, shield, warning, doc);
    card.append(section);

    let loading = false, writing = false, uncertain = false, currentShield = null;
    const setBusy = () => { refresh.disabled = sourceChanged || loading || writing; mode.disabled = loading || writing || uncertain || !scopes.automodManage; overall.disabled = loading || writing || uncertain || !scopes.automodManage; for (const select of categories.values()) select.disabled = loading || writing || uncertain || !scopes.automodManage; saveAutoMod.disabled = loading || writing || uncertain || !scopes.automodManage; shieldToggle.disabled = loading || writing || uncertain || !scopes.shieldManage || currentShield === null; userId.disabled = loading || writing || uncertain || !scopes.warn; reason.disabled = loading || writing || uncertain || !scopes.warn; warn.disabled = loading || writing || uncertain || !scopes.warn; };
    const load = async () => {
      if (sourceChanged || loading || writing) return;
      loading = true; status.textContent = "A Twitch moderációs beállításainak lekérése…"; setBusy();
      try {
        const result = await api("/api/integrations/twitch/moderation-controls");
        if (result?.automod) { mode.value = result.automod.overallLevel === null ? "custom" : "overall"; if (result.automod.overallLevel !== null) overall.value = String(result.automod.overallLevel); for (const [key, select] of categories) select.value = String(result.automod.categories[key]); }
        currentShield = typeof result?.shield?.active === "boolean" ? result.shield.active : null;
        shieldState.textContent = currentShield === null ? (scopes.shieldRead ? "A Shield Mode állapota nem érhető el." : "Az állapot olvasásához Twitch-jogosultság szükséges.") : `Shield Mode: ${currentShield ? "aktív" : "inaktív"}${result.shield.lastActivatedAt ? ` · legutóbb aktiválva: ${result.shield.lastActivatedAt}` : ""}`;
        shieldToggle.textContent = currentShield ? "Shield Mode kikapcsolása" : "Shield Mode aktiválása";
        shieldToggle.className = currentShield ? "action" : "action danger";
        uncertain = false; status.textContent = "A Twitch moderációs állapota frissült.";
      } catch (error) { currentShield = null; status.textContent = error?.message === "TWITCH_REAUTHORIZATION_REQUIRED" ? "A Twitch-engedély hiányzik vagy lejárt. Engedélyezd újra a kapcsolatot." : "A Twitch moderációs beállításai most nem érhetők el. Ellenőrizd a jogosultságokat és próbáld később."; }
      finally { loading = false; setBusy(); }
    };
    const write = async (payload, success) => {
      if (writing || loading || uncertain || sourceChanged) return;
      writing = true; setBusy(); status.textContent = "A Twitch moderációs módosítás feldolgozása…";
      try { await api("/api/integrations/twitch/moderation-controls", { method: "POST", headers: { Origin: location.origin, "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, confirmed: true, expectedBroadcasterId:sourceId }) }); status.textContent = success; writing = false; await load(); }
      catch (error) {
        if(twitchWriteAccessChanged(error)){sourceChanged=true;uncertain=true;currentShield=null;shieldState.textContent="A kapcsolat megváltozott.";userId.value="";reason.value=""; status.textContent=twitchWriteAccessMessage(error);return;}
         uncertain = error instanceof TypeError || error?.message === "TWITCH_MODERATION_CONTROLS_RESULT_UNCONFIRMED" || error?.message === "TWITCH_MODERATION_CONTROLS_UNAVAILABLE"; status.textContent = uncertain ? "A Twitch nem erősítette meg a módosítás eredményét. Ne ismételd meg; frissítsd előbb az állapotot." : error?.message === "TWITCH_REAUTHORIZATION_REQUIRED" ? "A Twitch-engedély hiányzik vagy lejárt. Engedélyezd újra a kapcsolatot." : "A Twitch elutasította vagy korlátozta a módosítást."; }
      finally { writing = false; setBusy(); }
    };
    mode.addEventListener("change", () => { overallLabel.hidden = mode.value !== "overall"; categoryFields.hidden = mode.value !== "custom"; });
    automodForm.addEventListener("submit", async event => { event.preventDefault(); if (!scopes.automodManage || uncertain || sourceChanged) return; const settings = mode.value === "overall" ? { overallLevel: Number(overall.value) } : { categories: Object.fromEntries([...categories].map(([key, select]) => [key, Number(select.value)])) }; if (!window.confirm("Mentsem a Twitch AutoMod összes megjelenített érzékenységi beállítását? Ez azonnal módosítja a Twitch csatornát.")) return; await write({ action: "automod-settings", settings }, "A Twitch elfogadta az AutoMod-beállításokat."); });
    shieldToggle.addEventListener("click", async () => { if (!scopes.shieldManage || currentShield === null || uncertain || sourceChanged) return; const active = !currentShield; if (!window.confirm(active ? "Bekapcsolod a Shield Mode-ot a Twitch-csatornán?" : "Kikapcsolod a Shield Mode-ot a Twitch-csatornán?")) return; await write({ action: "shield-mode", active }, "A Twitch elfogadta a Shield Mode módosítását."); });
    warningForm.addEventListener("submit", async event => { event.preventDefault(); if (!scopes.warn || uncertain || sourceChanged) return; const target = userId.value.trim(), text = reason.value.trim(); if (!/^[0-9]{1,32}$/u.test(target) || !text || [...text].length > 500) { status.textContent = "Adj meg érvényes Twitch-felhasználóazonosítót és 1–500 karakteres indokot."; return; } if (!window.confirm(`Figyelmezteted a ${target} Twitch-felhasználót? Ez megakadályozza a chatelését, amíg vissza nem igazolja, és felülírhat egy korábbi figyelmeztetést.`)) return; await write({ action: "warn", warning: { userId: target, reason: text } }, "A Twitch elfogadta a felhasználói figyelmeztetést."); });
    refresh.addEventListener("click", () => { void load(); });
    mode.dispatchEvent(new Event("change")); setBusy(); if (scopes.automodRead || scopes.shieldRead) void load();
  }

  function addAutoModLevels(select) { for (let level = 0; level <= 4; level++) { const option = element("option", "", `${level}${level === 0 ? " — Ki" : level === 1 ? " — Alacsony" : level === 4 ? " — Legmagasabb" : ""}`); option.value = String(level); select.append(option); } }

  function renderTwitchBlockedTerms(card, canRead, canManage, source) {
    const sourceId=typeof source?.id==="string"&&/^\d{1,32}$/u.test(source.id)?source.id:null;
    canManage = canManage && !!sourceId;
    let sourceChanged=false;
    const section = element("section", "twitch-blocked-terms");
    section.setAttribute("aria-labelledby", "twitch-blocked-terms-title");
    const heading = element("h3", "", "Tiltott kifejezések"); heading.id = "twitch-blocked-terms-title";
    const status = element("p", "blocked-terms-status", canRead ? "A tiltott kifejezések lekérésre várnak." : "A lista megtekintéséhez Twitch-jogosultság szükséges."); status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    const list = element("div", "blocked-terms-list");
    const refresh = element("button", "action", "Tiltott kifejezések frissítése"); refresh.type = "button"; refresh.disabled = !canRead;
    const more = element("button", "action", "Továbbiak betöltése"); more.type = "button"; more.hidden = true;
    const actions = element("div", "moderation-actions"); actions.append(refresh, more);
    const form = element("form", "moderation-composer blocked-terms-form"); form.setAttribute("aria-label", "Twitch tiltott kifejezés hozzáadása");
    const label = element("label", "broadcast-label", "Tiltott kifejezés"); const input = element("input", "broadcast-title"); input.maxLength = 500; input.required = true; input.autocomplete = "off"; label.append(input);
    const help = element("p", "card-help", "2–500 karakter. A Twitch helyettesítőkarakter-szabályai: legfeljebb egy * csak a kifejezés elején vagy végén.");
    const add = element("button", "action primary", "Kifejezés hozzáadása"); add.type = "submit"; add.disabled = !canManage; form.append(label, help, add);
    if (!canManage) form.hidden = true;
    if (!canRead) { const consent = element("a", "action primary", "Tiltott kifejezések megtekintésének engedélyezése"); consent.href = taskPermissionHref(taskById("terms-read")); actions.append(consent); }
    section.append(heading, element("p", "card-help", "A Twitch chatmoderációjának tiltott kifejezéseit kezeli. A módosítás azonnal hat a Twitch-csatornán."), status, list, actions, form); card.append(section);
    let cursor = null, loading = false, writing = false, uncertain = false;
    const setBusy = () => { refresh.disabled = !canRead || sourceChanged || loading || writing; more.disabled = loading || writing || uncertain; input.disabled = !canManage || loading || writing || uncertain; add.disabled = !canManage || loading || writing || uncertain; for (const button of list.querySelectorAll("button")) button.disabled = loading || writing || uncertain; };
    const loadPage = async (append = false) => {
      if (sourceChanged || !canRead || loading || writing) return;
      loading = true; if (!append) { cursor = null; list.replaceChildren(); } setBusy(); status.textContent = "A Twitch tiltott kifejezéseinek lekérése…";
      try {
        const query = new URLSearchParams(); if (append && cursor) query.set("after", cursor);
        const result = await api("/api/integrations/twitch/moderation-blocked-terms" + (query.size ? "?" + query : ""));
        if (!Array.isArray(result?.items) || !(result.nextCursor === null || typeof result.nextCursor === "string")) throw new Error("INVALID_RESPONSE");
        for (const term of result.items) {
          if (typeof term?.id !== "string" || typeof term.text !== "string") continue;
          const row = element("article", "moderation-entry blocked-term-entry"); row.append(element("strong", "", term.text), element("span", "card-help", term.expiresAt ? "Lejár: " + term.expiresAt : "Nincs lejárati idő"));
          if (canManage) { const remove = element("button", "action danger", "Eltávolítás"); remove.type = "button"; remove.addEventListener("click", async () => { if (!window.confirm("Eltávolítod a „" + term.text + "” kifejezést a Twitch tiltólistájáról?")) return; await mutate({ id: term.id, confirmed: true }, "DELETE"); }); row.append(remove); }
          list.append(row);
        }
        cursor = result.nextCursor; more.hidden = !cursor; uncertain = false; status.textContent = list.childElementCount ? "A Twitch tiltott kifejezéseinek listája frissült." : "A Twitch-lista nem tartalmaz tiltott kifejezést.";
      } catch (error) { more.hidden = true; status.textContent = error?.message === "TWITCH_REAUTHORIZATION_REQUIRED" ? "A Twitch-engedély hiányzik vagy lejárt. Engedélyezd újra a kapcsolatot." : "A tiltott kifejezések listája nem érhető el. Ellenőrizd a jogosultságot és próbáld később."; }
      finally { loading = false; setBusy(); }
    };
    const mutate = async (payload, method) => {
      if (!canManage || loading || writing || uncertain || sourceChanged) return;
      writing = true; setBusy(); status.textContent = "A Twitch tiltólistájának módosítása folyamatban…";
      try { await api("/api/integrations/twitch/moderation-blocked-terms", { method, headers: { Origin: location.origin, "Content-Type": "application/json" }, body: JSON.stringify({...payload,expectedBroadcasterId:sourceId}) }); status.textContent = "A Twitch elfogadta a tiltólista módosítását."; writing = false; await loadPage(false); }
      catch (error) {
        if(twitchWriteAccessChanged(error)){sourceChanged=true;uncertain=true;list.replaceChildren();input.value="";more.hidden=true; status.textContent=twitchWriteAccessMessage(error);return;}
         uncertain = error instanceof TypeError || error?.message === "TWITCH_BLOCKED_TERMS_RESULT_UNCONFIRMED" || error?.message === "TWITCH_BLOCKED_TERMS_UNAVAILABLE"; status.textContent = uncertain ? "A Twitch nem erősítette meg a művelet eredményét. Ne ismételd meg; frissítsd előbb a listát." : error?.message === "TWITCH_REAUTHORIZATION_REQUIRED" ? "A Twitch-engedély hiányzik vagy lejárt. Engedélyezd újra a kapcsolatot." : "A Twitch elutasította vagy korlátozta a módosítást."; }
      finally { writing = false; setBusy(); }
    };
    form.addEventListener("submit", async event => {
      event.preventDefault(); if (!canManage || uncertain || sourceChanged) return;
      const text = input.value.normalize("NFC").trim(), stars = [...text].filter(character => character === "*").length;
      const meaningfulLength = [...text].filter(character => character !== "*" && !/\s/u.test(character)).length;
      if (!text || [...text].length > 500 || /[\u0000-\u001f\u007f]/u.test(text) || stars > 1 || (stars === 1 && !text.startsWith("*") && !text.endsWith("*")) || meaningfulLength < (stars ? 3 : 2)) { status.textContent = stars ? "A helyettesítőkarakter csak egyszer, a kifejezés elején vagy végén használható; legalább 3 másik karakter kell." : "Adj meg legalább 2 érvényes, legfeljebb 500 karakteres kifejezést."; return; }
      if (!window.confirm("Hozzáadod a „" + text + "” kifejezést a Twitch tiltólistájához?")) return;
      await mutate({ text, confirmed: true }, "POST");
    });
    refresh.addEventListener("click", () => { if(!sourceChanged)void loadPage(false); }); more.addEventListener("click", () => { void loadPage(true); }); setBusy(); if (canRead) void loadPage(false);
  }

  function renderTwitchUnbanRequests(card, canRead, canManage, source) {
    const sourceId=typeof source?.id==="string"&&/^\d{1,32}$/u.test(source.id)?source.id:null;
    canManage = canManage && !!sourceId;
    let sourceChanged=false;
    const section = element("section", "twitch-unban-requests"); section.setAttribute("aria-labelledby", "twitch-unban-requests-title");
    const heading = element("h3", "", "Feloldási kérelmek"); heading.id = "twitch-unban-requests-title";
    const note = element("p", "card-help", "A Twitch chattiltás-feloldási kérelmeit jeleníti meg és a függő kérelmek jóváhagyását vagy elutasítását kezeli. A Twitch jóváhagyás után is függő állapotot adhat vissza, ha a feloldás nem sikerült.");
    const filterLabel = element("label", "broadcast-label", "Kérelmek állapota"); const filter = element("select", "broadcast-category");
    for (const [value, text] of [["pending", "Függő"], ["approved", "Jóváhagyott"], ["denied", "Elutasított"], ["acknowledged", "Visszaigazolt"], ["canceled", "Visszavont"]]) { const option = element("option", "", text); option.value = value; filter.append(option); } filterLabel.append(filter); filter.disabled = !canRead;
    const status = element("p", "unban-requests-status", canRead ? "A feloldási kérelmek lekérésre várnak." : "A kérelmek megtekintéséhez Twitch-jogosultság szükséges."); status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    const list = element("div", "unban-requests-list"); const refresh = element("button", "action", "Kérelmek frissítése"); refresh.type = "button"; refresh.disabled = !canRead; const more = element("button", "action", "További kérelmek betöltése"); more.type = "button"; more.hidden = true;
    const actions = element("div", "moderation-actions"); actions.append(refresh, more);
    if (!canRead) { const consent = element("a", "action primary", "Feloldási kérelmek engedélyezése"); consent.href = taskPermissionHref(taskById("unbans-read")); actions.append(consent); }
    section.append(heading, note, filterLabel, status, list, actions); card.append(section);
    let cursor = null, loading = false, writing = false, uncertain = false;
    const setBusy = () => { filter.disabled = !canRead || loading || writing || uncertain; refresh.disabled = !canRead || sourceChanged || loading || writing; more.disabled = loading || writing || uncertain; for (const button of list.querySelectorAll("button")) button.disabled = loading || writing || uncertain; };
    const loadPage = async (append = false) => {
      if (sourceChanged || !canRead || loading || writing) return;
      loading = true; if (!append) { cursor = null; list.replaceChildren(); } setBusy(); status.textContent = "A Twitch feloldási kérelmeinek lekérése…";
      try {
        const query = new URLSearchParams({ status: filter.value }); if (append && cursor) query.set("after", cursor);
        const result = await api("/api/integrations/twitch/unban-requests?" + query);
        if (!Array.isArray(result?.items) || !(result.nextCursor === null || typeof result.nextCursor === "string")) throw new Error("INVALID_RESPONSE");
        for (const request of result.items) {
          if (typeof request?.id !== "string" || typeof request.login !== "string" || typeof request.name !== "string" || typeof request.text !== "string") continue;
          const row = element("article", "unban-request-entry"); row.append(element("strong", "", request.name + " (@" + request.login + ")"), element("p", "", request.text), element("span", "card-help", "Állapot: " + request.status + " · " + request.createdAt));
          if (canManage && request.status === "pending") {
            const replyLabel = element("label", "broadcast-label", "Válasz a kérelmezőnek (nem kötelező, legfeljebb 500 karakter)");
            const reply = element("textarea", "unban-resolution-text"); reply.maxLength = 500; reply.rows = 3; reply.autocomplete = "off"; replyLabel.append(reply); row.append(replyLabel);
            for (const [resolution, label] of [["approved", "Kérelem jóváhagyása"], ["denied", "Kérelem elutasítása"]]) {
              const button = element("button", "action " + (resolution === "denied" ? "danger" : "primary"), label); button.type = "button";
              button.addEventListener("click", async () => {
                const resolutionText = reply.value.normalize("NFC").trim();
                if ([...resolutionText].length > 500 || /[\u0000-\u001f\u007f]/u.test(resolutionText)) { status.textContent = "A Twitch-válasz legfeljebb 500 karakteres, vezérlőkarakter nélküli szöveg lehet."; return; }
                if (!window.confirm((resolution === "approved" ? "Jóváhagyod" : "Elutasítod") + " @" + request.login + " feloldási kérelmét? A Twitch később is függőben tarthatja, ha a tiltás feloldása nem sikerül.")) return;
                await resolve({ id: request.id, status: resolution, resolutionText, confirmed: true });
              });
              row.append(button);
            }
          }
          list.append(row);
        }
        cursor = result.nextCursor; more.hidden = !cursor; uncertain = false; status.textContent = list.childElementCount ? "A Twitch feloldási kérelmei frissültek." : "Nincs ilyen állapotú feloldási kérelem.";
      } catch (error) { more.hidden = true; status.textContent = error?.message === "TWITCH_REAUTHORIZATION_REQUIRED" ? "A Twitch-engedély hiányzik vagy lejárt. Engedélyezd újra a kapcsolatot." : "A feloldási kérelmek most nem érhetők el. Ellenőrizd a jogosultságot és próbáld később."; }
      finally { loading = false; setBusy(); }
    };
    const resolve = async payload => {
      if (!canManage || loading || writing || uncertain || sourceChanged) return;
      writing = true; setBusy(); status.textContent = "A Twitch kérelem módosítása folyamatban…";
      try { const result = await api("/api/integrations/twitch/unban-requests", { method: "PATCH", headers: { Origin: location.origin, "Content-Type": "application/json" }, body: JSON.stringify({...payload,expectedBroadcasterId:sourceId}) }); const stillPending = result?.result?.status === "pending"; writing = false; await loadPage(false); if (stillPending) status.textContent = "A Twitch nem tudta még feloldani a tiltást; a kérelem függőben maradt. Frissítsd az állapotot."; }
      catch (error) {
        if(twitchWriteAccessChanged(error)){sourceChanged=true;uncertain=true;list.replaceChildren();more.hidden=true; status.textContent=twitchWriteAccessMessage(error);return;}
         uncertain = error instanceof TypeError || error?.message === "TWITCH_UNBAN_REQUESTS_RESULT_UNCONFIRMED" || error?.message === "TWITCH_UNBAN_REQUESTS_UNAVAILABLE"; status.textContent = uncertain ? "A Twitch nem erősítette meg a művelet eredményét. Ne ismételd meg; frissítsd előbb a kérelmeket." : error?.message === "TWITCH_REAUTHORIZATION_REQUIRED" ? "A Twitch-engedély hiányzik vagy lejárt. Engedélyezd újra a kapcsolatot." : "A Twitch elutasította vagy korlátozta a kérelmet."; }
      finally { writing = false; setBusy(); }
    };
    filter.addEventListener("change", () => { void loadPage(false); }); refresh.addEventListener("click", () => { if(!sourceChanged)void loadPage(false); }); more.addEventListener("click", () => { void loadPage(true); }); setBusy(); if (canRead) void loadPage(false);
  }

  function renderTwitchChannelRoles(card, canReadModerators, canReadVips, canManageModerators, canManageVips, source) {
    const sourceId=typeof source?.id==="string"&&/^\d{1,32}$/u.test(source.id)?source.id:null;
    canManageModerators=canManageModerators&&!!sourceId;canManageVips=canManageVips&&!!sourceId;
    let sourceChanged=false;
    const section = element("section", "twitch-channel-roles");
    section.setAttribute("aria-labelledby", "twitch-channel-roles-title");
    const heading = element("h3", "", "Moderátorok és VIP-ek"); heading.id = "twitch-channel-roles-title";
    const note = element("p", "card-help", "A Twitch aktuális csatornaszerepköreit jeleníti meg és a jóváhagyott jogosultság szerint módosítja. VIP helyek száma korlátozott; moderátort előbb el kell távolítani, mielőtt VIP lesz.");
    const label = element("label", "broadcast-label", "Lista");
    const kind = element("select", "broadcast-category");kind.setAttribute("aria-label","Lista");
    for (const [value, text, enabled] of [["moderators", "Moderátorok", canReadModerators], ["vips", "VIP-ek", canReadVips]]) {
      const option = element("option", "", enabled ? text : `${text} — hiányzó jogosultság`); option.value = value; option.disabled = !enabled; kind.append(option);
    }
    if (!canReadModerators && canReadVips) kind.value = "vips";
    label.append(kind);
    const status = element("p", "channel-roles-status", "A szerepkörlista lekérésre vár."); status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    const list = element("div", "channel-roles-list");
    const reload = element("button", "action", "Lista frissítése"); reload.type = "button";
    const more = element("button", "action", "További szerepkörök betöltése"); more.type = "button"; more.hidden = true;
    const actions = element("div", "moderation-actions"); actions.append(reload, more);
    const form = element("form", "moderation-composer channel-role-composer"); form.setAttribute("aria-label", "Twitch moderátor vagy VIP hozzáadása");
    const userLabel = element("label", "broadcast-label", "Twitch felhasználóazonosító");
    const userId = element("input", "broadcast-title"); userId.inputMode = "numeric"; userId.pattern = "[0-9]{1,32}"; userId.maxLength = 32; userId.required = true; userId.autocomplete = "off"; userLabel.append(userId);
    const add = element("button", "action primary", "Hozzáadás a listához"); add.type = "submit";
    const formHelp = element("p", "card-help", "Az ellenőrző eszköz pontos Twitch-bejelentkezési névből előkészítheti a szerkesztőt. A művelet a csatornán azonnal hat és megerősítést kér.");
    form.append(userLabel, formHelp, add);
    if (!canManageModerators && !canManageVips) form.hidden = true;
    section.append(heading, note, label, status, list, actions, form);
    card.append(section);
    let cursor = null, loading = false, writing = false, uncertain = false;
    const roleMutationButtons = [];
    const manageForKind = () => kind.value === "moderators" ? canManageModerators : canManageVips;
    const scopeForKind = () => !sourceChanged && (kind.value === "moderators" ? canReadModerators : canReadVips);
    const updateForm = () => {
      userLabel.firstChild.textContent = kind.value === "moderators" ? "Twitch felhasználóazonosító moderátorhoz" : "Twitch felhasználóazonosító VIP-hez";
      add.textContent = kind.value === "moderators" ? "Moderátor hozzáadása" : "VIP hozzáadása";
      add.disabled = !manageForKind() || loading || writing || uncertain;
      userId.disabled = !manageForKind() || loading || writing || uncertain;
      for (const button of roleMutationButtons) button.disabled = !manageForKind() || loading || writing || uncertain;
      reload.disabled = sourceChanged || loading || writing;
      more.disabled = sourceChanged || loading || writing;
      kind.disabled = sourceChanged || loading || writing;
    };
    const loadPage = async (append = false) => {
      if (sourceChanged || loading || writing || !scopeForKind()) return;
      loading = true; updateForm(); status.textContent = "A Twitch szerepkörlistájának lekérése…";
      if (!append) { cursor = null; list.replaceChildren(); roleMutationButtons.length = 0; }
      try {
        const query = new URLSearchParams({ kind: kind.value });
        if (append && cursor) query.set("after", cursor);
        const result = await api(`/api/integrations/twitch/channel-roles?${query}`);
        if (!Array.isArray(result?.items) || !(result.nextCursor === null || typeof result.nextCursor === "string")) throw new Error("TWITCH_CHANNEL_ROLES_INVALID_RESPONSE");
        for (const role of result.items) {
          if (!/^[0-9]{1,32}$/u.test(String(role?.id || "")) || typeof role.login !== "string" || typeof role.name !== "string") continue;
          const article = element("article", "moderation-entry");
          article.append(element("strong", "", role.name), element("span", "card-help", `@${role.login}`));
          if (manageForKind()) {
            const remove = element("button", "action danger", kind.value === "moderators" ? "Moderátor eltávolítása" : "VIP eltávolítása"); remove.type = "button";
            roleMutationButtons.push(remove);
            remove.addEventListener("click", async () => {
              const label = kind.value === "moderators" ? "moderátori" : "VIP";
              if (!window.confirm(`Eltávolítod @${role.login} Twitch ${label} jogosultságát? A módosítás azonnal érvénybe lép a csatornán.`)) return;
              await changeRole("remove", role.id);
            });
            article.append(remove);
          }
          list.append(article);
        }
        cursor = result.nextCursor; more.hidden = !cursor; if(!append)uncertain = false;
        status.textContent = list.childElementCount ? "A Twitch szerepkörlistája frissült." : "A Twitch nem adott vissza szerepkört ebben a listában.";
      } catch (error) {
        cursor = null; more.hidden = true;
        status.textContent = error?.message === "TWITCH_REAUTHORIZATION_REQUIRED" ? "A Twitch-engedély hiányzik vagy lejárt. Engedélyezd újra a kapcsolatot." : "A Twitch szerepkörlistája nem érhető el. Ellenőrizd a jogosultságot és próbáld később.";
      } finally { loading = false; updateForm(); }
    };
    const changeRole = async (operation, targetUserId) => {
      if (writing || loading || uncertain || !manageForKind()) return;
      writing = true; updateForm(); status.textContent = "A Twitch szerepkör-módosítás feldolgozása…";
      try {
        await api("/api/integrations/twitch/channel-roles", { method: operation === "add" ? "POST" : "DELETE", headers: { Origin: location.origin, "Content-Type": "application/json" }, body: JSON.stringify({ kind: kind.value, userId: targetUserId, confirmed: true, expectedBroadcasterId:sourceId }) });
        status.textContent = operation === "add" ? "A Twitch elfogadta a szerepkör hozzáadását." : "A Twitch elfogadta a szerepkör eltávolítását.";
        writing = false; updateForm(); await loadPage(false);
      } catch (error) {
        if(twitchWriteAccessChanged(error)){sourceChanged=true;uncertain=true;list.replaceChildren();roleMutationButtons.length=0;userId.value="";more.hidden=true;resetLookup(); status.textContent=twitchWriteAccessMessage(error);return;}
        uncertain = error instanceof TypeError || error?.message === "TWITCH_CHANNEL_ROLES_RESULT_UNCONFIRMED" || error?.message === "TWITCH_CHANNEL_ROLES_UNAVAILABLE";
        status.textContent = error?.message === "TWITCH_REAUTHORIZATION_REQUIRED" ? "A Twitch-engedély hiányzik vagy lejárt. Engedélyezd újra a kapcsolatot." : error?.message === "TWITCH_CHANNEL_ROLES_CONFLICT" ? (kind.value === "moderators" ? "A Twitch nem fogadta el a moderátori módosítást. Új moderátor esetén ellenőrizd, hogy VIP-e (előbb távolítsd el VIP-ként), illetve nem érte-e el a csatorna a moderátori korlátot." : "A Twitch nem fogadta el a VIP-módosítást. Ellenőrizd, hogy a felhasználó nem moderátor-e (előbb távolítsd el moderátorként), és maradt-e VIP-hely a csatornán.") : error?.message === "TWITCH_CHANNEL_ROLES_RATE_LIMITED" ? "A Twitch műveleti korlátja elérte a határt. Várj, majd frissítsd a listát." : uncertain ? "A Twitch nem erősítette meg a művelet eredményét. Ne ismételd meg: előbb frissítsd a szerepkörlistát." : "A Twitch elutasította a szerepkör-módosítást. Ellenőrizd a Twitch kezelőfelületét és a jogosultságokat.";
      } finally { writing = false; updateForm(); }
    };
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!manageForKind() || uncertain || sourceChanged) return;
      const targetUserId = userId.value.trim();
      if (!/^[0-9]{1,32}$/u.test(targetUserId)) { status.textContent = "Adj meg érvényes numerikus Twitch-felhasználóazonosítót."; return; }
      const role = kind.value === "moderators" ? "moderátornak" : "VIP-nek";
      if (!window.confirm(`Biztosan hozzáadod a ${targetUserId} Twitch-felhasználót ${role}? Ez a változás azonnal érvénybe lép a csatornán.`)) return;
      await changeRole("add", targetUserId);
    });
    const resetLookup=renderModerationIdentityLookup(section,{label:"Szerepkörellenőrzés",title:"Pontos szerepkörellenőrzés",canRead:scopeForKind,canManage:manageForKind,canPrepare:()=>!loading&&!writing&&!uncertain,
      lookup:id=>api("/api/integrations/twitch/channel-roles?"+new URLSearchParams({kind:kind.value,user_id:id})),
      describe:row=>row?(kind.value==="moderators"?"Jelenleg moderátor":"Jelenleg VIP"):"A keresett fiók nincs a kiválasztott Twitch-szerepkörlistában.",
      prepare:id=>{userId.value=id;userId.focus();}});
    if(!canReadModerators&&!canReadVips)resetLookup();
    kind.addEventListener("change", () => { resetLookup();void loadPage(false); });
    reload.addEventListener("click", () => { void loadPage(false); });
    more.addEventListener("click", () => { void loadPage(true); });
    updateForm();
    if (canReadModerators || canReadVips) void loadPage(false);
    else {
      status.textContent = "A moderátorlistához moderation:read vagy channel:manage:moderators, a VIP-listához channel:read:vips vagy channel:manage:vips Twitch-jogosultság szükséges.";
      reload.disabled = true;
      const reconnect = element("a", "action primary", "Szerepkör-jogosultságok engedélyezése"); reconnect.href = "/admin/integrations?provider=twitch&permission=roles#twitch-permission-title"; actions.append(reconnect);
    }
  }

  const twitchChatDropMessages = Object.freeze({"automod_held":"A Twitch moderációja visszatartotta az üzenetet.","unique_mode":"A Twitch az ismétlődő üzeneteket korlátozza.","msg_duplicate":"A Twitch az ismétlődő üzeneteket korlátozza.","msg_r9k":"A Twitch az ismétlődő üzeneteket korlátozza.","verified_account":"A Twitch ellenőrzött fiókot, e-mailt vagy telefonszámot kér.","banned_email_alias":"A Twitch ellenőrzött fiókot, e-mailt vagy telefonszámot kér.","banned_phone_alias":"A Twitch ellenőrzött fiókot, e-mailt vagy telefonszámot kér.","verified_phone_number":"A Twitch ellenőrzött fiókot, e-mailt vagy telefonszámot kér.","msg_verified_email":"A Twitch ellenőrzött fiókot, e-mailt vagy telefonszámot kér.","msg_verified_phone":"A Twitch ellenőrzött fiókot, e-mailt vagy telefonszámot kér.","user_banned":"A küldő fiók ki van tiltva a csatorna chatjéből.","msg_banned":"A küldő fiók ki van tiltva a csatorna chatjéből.","user_warned":"A Twitch moderációs figyelmeztetése miatt a küldés sikertelen.","user_timed_out":"A küldő fiók ideiglenesen el van némítva.","msg_timedout":"A küldő fiók ideiglenesen el van némítva.","emote_only_mode":"A chat csak emote-okat engedélyez.","msg_emoteonly":"A chat csak emote-okat engedélyez.","slow_mode":"A Twitch korlátozza a küldési gyakoriságot.","msg_slowmode":"A Twitch korlátozza a küldési gyakoriságot.","msg_ratelimit":"A Twitch korlátozza a küldési gyakoriságot.","followers_only_mode":"A chat csak megfelelő követési jogosultsággal enged üzenetet.","msg_followersonly":"A chat csak megfelelő követési jogosultsággal enged üzenetet.","msg_followersonly_followed":"A chat csak megfelelő követési jogosultsággal enged üzenetet.","msg_followersonly_zero":"A chat csak megfelelő követési jogosultsággal enged üzenetet.","subs_only_mode":"A chat csak feliratkozóknak engedélyezett.","msg_subsonly":"A chat csak feliratkozóknak engedélyezett.","channel_suspended":"A Twitch felfüggesztés miatt nem engedte a küldést.","msg_channel_suspended":"A Twitch felfüggesztés miatt nem engedte a küldést.","msg_suspended":"A Twitch felfüggesztés miatt nem engedte a küldést.","msg_bad_characters":"A Twitch nem engedélyezi az üzenet egyes karaktereit.","channel_settings":"A Twitch nem küldte el az üzenetet; ellenőrizd a chatbeállításokat és a moderációs jelzést.","msg_rejected":"A Twitch nem küldte el az üzenetet; ellenőrizd a chatbeállításokat és a moderációs jelzést."});
  function renderTwitchChatMessage(card, canSend, canPin, source) {
    const sourceId=verifiedNativeSource(source);canSend=canSend&&!!sourceId;canPin=canPin&&!!sourceId;
    const section = element("section", "twitch-chat-message");
    section.setAttribute("aria-labelledby", "twitch-chat-message-title");
    const heading = element("h3", "", "Üzenet küldése a Twitch-chatbe");
    heading.id = "twitch-chat-message-title";
    const note = element("p", "card-help", "Az üzenet a csatlakoztatott Twitch-broadcaster-fiók nevében, nyilvánosan jelenik meg a chatben. A küldő fiók a Twitch saját chatkorlátainak és moderációjának van alávetve. Aktív vagy nem ellenőrizhető Shared Chat esetén a küldés letiltott.");
    const status = element("p", "chat-message-status", "Az üzenetküldés csak beküldéskor hívja meg a Twitch API-t.");
    status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    const form = element("form", "chat-message-form");
    const label = element("label", "chat-message-field", "Üzenet");
    const input = element("textarea", "chat-message-input");
    input.name = "message"; input.required = true; input.maxLength = 500; input.rows = 3; input.disabled = !canSend;
    input.setAttribute("aria-describedby", "twitch-chat-message-help twitch-chat-message-status");
    label.append(input);
    const pinLabel = element("label", "chat-message-pin", "Üzenet küldése és rögzítése 20 percre");
    const pinInput = element("input");
    pinInput.type = "checkbox"; pinInput.name = "pin"; pinInput.disabled = !canSend || !canPin;
    pinInput.setAttribute("aria-describedby", "twitch-chat-pin-help");
    pinLabel.prepend(pinInput);
    const pinHelp = element("p", "card-help", canPin
      ? "A rögzítés külön Twitch-művelet: a korábban rögzített chatüzenetet lecserélheti. A Twitch engedélye üzenettörlésre is jogosíthatja ezt az alkalmazást, de ez a vezérlő csak rögzítést kér. Csak a Twitch által visszaigazolt küldés után jelezzük sikeresnek."
      : "A rögzítéshez moderator:manage:chat_messages jogosultság kell. A sima üzenetküldés ettől függetlenül használható.");
    pinHelp.id = "twitch-chat-pin-help";
    const help = element("p", "card-help", "Legfeljebb 500 karakter. A küldés Twitch-művelet, és nem vonható vissza innen.");
    help.id = "twitch-chat-message-help";
    status.id = "twitch-chat-message-status";
    const send = element("button", "action primary", "Üzenet elküldése");
    send.type = "submit"; send.disabled = !canSend;
    form.append(label, help, pinLabel, pinHelp, send);
    section.append(heading, note, status, form);
    if (!canSend) {
      status.textContent = "A Twitch chatüzenet-küldéshez user:write:chat jogosultság szükséges.";
      const reconnect = element("a", "action", "Chatüzenet-küldés engedélyezése");
      reconnect.href = taskPermissionHref(taskById("chat-send"));
      section.append(reconnect);
    }
    card.append(section);
    let pending = false;
    let uncertain = false;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const message = input.value;
      const pin = pinInput.checked;
      if (!canSend || pending || uncertain || !message.trim()) return;
      if (pin && !canPin) return;
      if (!window.confirm(pin ? `Elküldöd ezt a nyilvános Twitch-chatüzenetet, és rögzíted 20 percre? A korábbi rögzítést lecserélheti. (Twitch ID: ${sourceId})` : `Elküldöd ezt a nyilvános Twitch-chatüzenetet? (Twitch ID: ${sourceId})`)) return;
      pending = true; send.disabled = true; input.disabled = true; pinInput.disabled = true;
      status.textContent = "Üzenet küldése a Twitchnek…";
      try {
        const result = await api("/api/integrations/twitch/chat-message", { method: "POST", headers: { Origin: location.origin, "Content-Type": "application/json" }, body: JSON.stringify({ message, ...(pin ? { pin: true } : {}), confirmed:true, expectedBroadcasterId:sourceId }) });
        if (result.sent === true) {
          input.value = "";
          pinInput.checked = false;
          status.textContent = result.pinned === true ? "A Twitch visszaigazolta az üzenetet és a 20 perces rögzítést." : "A Twitch visszaigazolta az üzenetet.";
        } else {
          status.textContent = typeof result.dropCode === "string" && Object.hasOwn(twitchChatDropMessages, result.dropCode) ? twitchChatDropMessages[result.dropCode] : "A Twitch nem küldte el az üzenetet; ellenőrizd a chatbeállításokat és a moderációs jelzést.";
        }
      } catch (cause) {
        if (twitchWriteAccessChanged(cause)) { uncertain=true;input.value="";pinInput.checked=false;status.textContent=twitchWriteAccessMessage(cause);
        } else if (["TWITCH_SHARED_CHAT_ACTIVE","TWITCH_SHARED_CHAT_UNVERIFIED"].includes(cause.message)) {
          uncertain = true;
          status.textContent = cause.message==="TWITCH_SHARED_CHAT_ACTIVE" ? "A Shared Chat aktív: a Twitch több csatornára továbbítana. Nem történt küldés. Zárd le a közös chatet, majd frissítsd az oldalt." : "A közös chat állapota nem ellenőrizhető; a küldést biztonságból letiltottuk. Frissítsd az oldalt.";
        } else if (cause instanceof TypeError || cause.message === "TWITCH_CHAT_MESSAGE_RESULT_UNCONFIRMED") {
          uncertain = true;
          status.textContent = "Nem tudjuk, hogy a Twitch megkapta-e az üzenetet. Ne küldd el újra automatikusan; ellenőrizd a chatet, majd töltsd újra az oldalt.";
        } else if (cause.message === "TWITCH_CHAT_MESSAGE_SCOPE_REQUIRED" || cause.message === "TWITCH_CHAT_PIN_SCOPE_REQUIRED" || cause.message === "TWITCH_REAUTHORIZATION_REQUIRED") {
          status.textContent = cause.message === "TWITCH_CHAT_PIN_SCOPE_REQUIRED"
            ? "A Twitch nem adta meg a rögzítéshez szükséges moderator:manage:chat_messages jogosultságot. Engedélyezd újra a kapcsolatot."
            : "A Twitch nem adta meg az üzenetküldési jogosultságot. Engedélyezd újra a kapcsolatot.";
        } else if (cause.message === "TWITCH_CHAT_MESSAGE_RATE_LIMITED") {
          status.textContent = "A Twitch chat korlátozta az üzenetküldést. Várj a Twitch által előírt ideig, majd próbáld újra.";
        } else {
          status.textContent = "A Twitch elutasította az üzenetet. Ellenőrizd a csatornajogosultságot és az üzenetet.";
        }
      } finally {
        pending = false;
        input.disabled = !canSend || uncertain;
        send.disabled = !canSend || uncertain;
        pinInput.disabled = !canSend || !canPin || uncertain;
      }
    });
  }

  function renderTwitchChatAnnouncement(card, canAnnounce, source) {
    const sourceId=verifiedNativeSource(source);canAnnounce=canAnnounce&&!!sourceId;
    const section = element("section", "twitch-chat-announcement");
    section.setAttribute("aria-labelledby", "twitch-chat-announcement-title");
    const heading = element("h3", "", "Kiemelt bejelentés küldése");
    heading.id = "twitch-chat-announcement-title";
    const note = element("p", "card-help", "A bejelentés kiemelt üzenetként, nyilvánosan jelenik meg a Twitch-chatben. A Twitch 2 másodpercenként legfeljebb egy bejelentést enged; a 204-es siker azt jelenti, hogy elfogadta, de az AutoMod még visszatarthatja. Aktív vagy nem ellenőrizhető Shared Chat esetén a küldés letiltott.");
    const status = element("p", "chat-announcement-status", "A Twitch csak megerősítés után kapja meg a bejelentést.");
    status.id = "twitch-chat-announcement-status";
    status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    const form = element("form", "chat-announcement-form");
    const messageLabel = element("label", "chat-announcement-field", "Bejelentés");
    const message = element("textarea", "chat-announcement-input");
    message.name = "message"; message.required = true; message.maxLength = 1000; message.rows = 3; message.disabled = !canAnnounce;
    message.setAttribute("aria-describedby", "twitch-chat-announcement-help twitch-chat-announcement-status");
    messageLabel.append(message);
    const colorLabel = element("label", "chat-announcement-field", "Bejelentés színe");
    const color = element("select", "chat-announcement-color");
    color.name = "color"; color.disabled = !canAnnounce;
    for (const [value, label] of [["primary", "Alapértelmezett"], ["blue", "Kék"], ["green", "Zöld"], ["orange", "Narancs"], ["purple", "Lila"]]) {
      const option = element("option", "", label); option.value = value; color.append(option);
    }
    colorLabel.append(color);
    const help = element("p", "card-help", "Legfeljebb 500 karakter. A küldő fiók a Twitch saját moderációs és csatornajogosultsági szabályainak van alávetve.");
    help.id = "twitch-chat-announcement-help";
    const send = element("button", "action primary", "Kiemelt bejelentés küldése");
    send.type = "submit"; send.disabled = !canAnnounce;
    form.append(messageLabel, colorLabel, help, send);
    section.append(heading, note, status, form);
    if (!canAnnounce) {
      status.textContent = "A Twitch bejelentés-küldéshez moderator:manage:announcements jogosultság szükséges.";
      const reconnect = element("a", "action", "Bejelentés-küldés engedélyezése");
      reconnect.href = taskPermissionHref(taskById("chat-announce"));
      section.append(reconnect);
    }
    card.append(section);
    let pending = false;
    let uncertain = false;
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (!canAnnounce || pending || uncertain || !message.value.trim()) return;
      if ([...message.value.trim()].length > 500) { status.textContent = "A Twitch legfeljebb 500 Unicode-karakteres bejelentést enged."; message.focus(); return; }
      if (!window.confirm(`Ez a bejelentés nyilvánosan megjelenhet a Twitch-chatben. Biztosan elküldöd? (Twitch ID: ${sourceId})`)) return;
      pending = true; send.disabled = true; message.disabled = true; color.disabled = true;
      status.textContent = "Bejelentés küldése a Twitchnek…";
      try {
        const result = await api("/api/integrations/twitch/chat-announcement", {
          method: "POST", headers: { Origin: location.origin, "Content-Type": "application/json" },
          body: JSON.stringify({ message: message.value, color: color.value, confirmed:true, expectedBroadcasterId:sourceId })
        });
        if (result.sent === true) {
          message.value = "";
          status.textContent = "A Twitch elfogadta a bejelentést. Az AutoMod még visszatarthatja.";
        } else {
          status.textContent = "A Twitch nem erősítette meg a bejelentést. Ellenőrizd a chatet, mielőtt újra próbálkozol.";
        }
      } catch (cause) {
        if (twitchWriteAccessChanged(cause)) { uncertain=true;message.value="";status.textContent=twitchWriteAccessMessage(cause);
        } else if (["TWITCH_SHARED_CHAT_ACTIVE","TWITCH_SHARED_CHAT_UNVERIFIED"].includes(cause.message)) {
          uncertain = true;
          status.textContent = cause.message==="TWITCH_SHARED_CHAT_ACTIVE" ? "A Shared Chat aktív: a Twitch több csatornára továbbítana. Nem történt küldés. Zárd le a közös chatet, majd frissítsd az oldalt." : "A közös chat állapota nem ellenőrizhető; a küldést biztonságból letiltottuk. Frissítsd az oldalt.";
        } else if (cause instanceof TypeError || cause.message === "TWITCH_CHAT_ANNOUNCEMENT_RESULT_UNCONFIRMED") {
          uncertain = true;
          status.textContent = "Nem tudjuk, hogy a Twitch megkapta-e a bejelentést. Ne küldd el újra automatikusan; ellenőrizd a chatet, majd töltsd újra az oldalt.";
        } else if (cause.message === "TWITCH_CHAT_ANNOUNCEMENT_SCOPE_REQUIRED" || cause.message === "TWITCH_REAUTHORIZATION_REQUIRED") {
          status.textContent = "A Twitch nem adta meg a bejelentés-küldési jogosultságot. Engedélyezd újra a kapcsolatot.";
        } else if (cause.message === "TWITCH_CHAT_ANNOUNCEMENT_RATE_LIMITED") {
          status.textContent = "A Twitch korlátozza a bejelentések gyakoriságát. Várj a Twitch által előírt ideig, majd próbáld újra.";
        } else {
          status.textContent = "A Twitch elutasította a bejelentést. Ellenőrizd a csatornaszerepkört és az üzenetet.";
        }
      } finally {
        pending = false;
        message.disabled = !canAnnounce || uncertain;
        color.disabled = !canAnnounce || uncertain;
        send.disabled = !canAnnounce || uncertain;
      }
    });
  }

  // New read tools are user-initiated, not auto-polled, to preserve API and Worker quotas.
  const extraApi = (route, kind, query, after) => {
    const params = new URLSearchParams({ kind });
    if (query) params.set("query", query);
    if (after) params.set("after", after);
    return api(`/api/integrations/twitch/${route}?${params}`);
  };
  const extraError = cause => {
    const code = cause?.message || "";
    if (code === "TWITCH_EXTRA_SCOPE_REQUIRED" || code === "TWITCH_REAUTHORIZATION_REQUIRED") return "Hiányzó Twitch-hozzáférés. Engedélyezd újra a kapcsolatot.";
    if (code === "TWITCH_EXTRA_RATE_LIMITED") return "A Twitch ideiglenes kéréskorlátot jelzett. Próbáld meg később.";
    if (code === "TWITCH_EXTRA_INVALID_REQUEST") return "Ellenőrizd az adatokat és az azonosítókat.";
    if (code === "TWITCH_EXTRA_FORBIDDEN") return "A Twitch nem engedélyezi ezt a fiókkal vagy szerepkörrel.";
    if (code === "TWITCH_EXTRA_CONNECTION_CHANGED") return "A kapcsolt Twitch-fiók megváltozott. Töltsd újra az oldalt; a művelet nem indult el.";
    if (code === "TWITCH_EXTRA_CONFLICT") return "A Twitch ütközést jelzett, például már van függő raid. Ellenőrizd a Twitch állapotát.";
    return "A Twitch-művelet nem igazolható. Ellenőrizd az állapotot a Twitch felületén.";
  };
  const EXTRA_FIELD_LABELS = { id:"Azonosító", name:"Név", login:"Felhasználónév", title:"Cím", text:"Üzenet", messageId:"Üzenetazonosító", senderName:"Küldő", pinnedByName:"Rögzítette", startsAt:"Kezdet", endsAt:"Lejárat", createdAt:"Létrehozva", updatedAt:"Frissítve", sessionId:"Munkamenet", hostBroadcasterId:"Házigazda", participantBroadcasterIds:"Résztvevő csatornák", description:"Leírás", positionSeconds:"Pozíció (mp)", videoId:"Videóazonosító", viewerCount:"Nézőszám", isLive:"Élő", language:"Nyelv", amount:"Összeg", imageUrl:"Kép", level:"Szint", permitted:"AutoMod engedélyezné", status:"Állapot", color:"Szín", displayName:"Megjelenített név", broadcasterId:"Csatornaazonosító", channelId:"Csatornaazonosító", teamName:"Csapat", versions:"Változatok", formats:"Formátumok", scales:"Méretek", themes:"Témák", nextCursor:"Következő oldal", gameName:"Játék / kategória", gameId:"Játékazonosító", igdbId:"IGDB ID", tags:"Címkék", contentClassificationLabels:"Tartalombesorolás", isBrandedContent:"Márkázott tartalom", memberCount:"Csapattagok száma", live:"Élő" };
  function extraValue(parent, value, key = "") {
    if (value === null || value === undefined) { parent.append(element("span", "", "–")); return; }
    if (typeof value === "boolean") { parent.append(element("span", "", value ? "Igen" : "Nem")); return; }
    if (typeof value === "string" && /downloadUrl$/i.test(key)) {
      try { const url = new URL(value); if (url.protocol === "https:" && !url.username && !url.password && !url.port && !url.hash && ["production.assets.clips.twitchcdn.net","clips-media-assets2.twitch.tv"].includes(url.hostname)) { const a = element("a", "action", "Klip megnyitása / letöltése"); a.href = url.href; a.target = "_blank"; a.rel = "noopener noreferrer"; parent.append(a); return; } } catch {}
    }
    if (typeof value === "string" && key === "imageUrl") {
      try { const url = new URL(value); if (url.protocol === "https:" && url.hostname === "static-cdn.jtvnw.net" && !url.username && !url.password) { const image = element("img", "extra-twitch-image"); image.src = url.href; image.alt = "Twitch grafika"; image.loading = "lazy"; parent.append(image); return; } } catch {}
    }
    if (Array.isArray(value)) { const list = element("ul", "extra-twitch-list"); for (const item of value.slice(0,100)) { const li = element("li"); extraValue(li,item); list.append(li); } parent.append(list); return; }
    if (typeof value === "object") {
      if (typeof value.calendar === "string" && value.calendar.length <= 524288 && /^twitch-schedule-\d{1,32}\.ics$/.test(value.filename || "")) {
        const download = element("button","action","Menetrend letöltése (.ics)"); download.type = "button";
        download.addEventListener("click", () => { const url = URL.createObjectURL(new Blob([value.calendar],{type:"text/calendar;charset=utf-8"})); const link = document.createElement("a"); link.href=url; link.download=value.filename; link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000); });
        parent.append(download); return;
      }
      const fields = element("dl", "extra-twitch-fields");
      for (const [field, content] of Object.entries(value)) { const dt = element("dt", "", EXTRA_FIELD_LABELS[field] || field); const dd = element("dd"); extraValue(dd,content,field); fields.append(dt,dd); }
      parent.append(fields); return;
    }
    parent.append(element("span", "", String(value)));
  }
  function renderTwitchClipDownload(row, item) {
    row.append(element("strong", "", "Klip: " + item.clipId));
    for (const [field,label] of [["landscapeDownloadUrl","Fekvő változat letöltése"],["portraitDownloadUrl","Álló változat letöltése"]]) {
      let safe = null;
      try { const u=new URL(item[field]);if(u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash&&["production.assets.clips.twitchcdn.net","clips-media-assets2.twitch.tv"].includes(u.hostname))safe=u.href; } catch {}
      if (safe) { const a=element("a","action",label); a.href=safe;a.target="_blank";a.rel="noopener noreferrer";a.referrerPolicy="no-referrer"; row.append(a); }
      else row.append(element("p","card-help",label+": nem érhető el."));
    }
    row.append(element("p","card-help","Ideiglenes, nem megosztandó Twitch-linkek. Lejárat után kérd le újra."));
  }
  function renderTwitchMarker(row, item, card, granted) {
    const seconds=item.positionSeconds;
    const time=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,"0")).join(":");
    row.append(element("strong","","Jelölő · "+time),element("p","card-help",item.description||"Leírás nélkül"),element("p","card-help","Videó ID: "+item.videoId));
    const a=element("a","action","VOD megnyitása a jelölőnél");a.href="https://www.twitch.tv/videos/"+item.videoId+"?t="+seconds+"s";a.target="_blank";a.rel="noopener noreferrer";row.append(a);
    if(granted.includes("channel:manage:clips")){
      const prepare=element("button","action","VOD-klip előkészítése a jelölőből");prepare.type="button";
      const note=element("p","card-help");note.setAttribute("role","status");row.append(prepare,note);
      prepare.onclick=async()=>{if(prepare.disabled)return;prepare.disabled=true;note.textContent="A VOD ellenőrzése…";
        try{const data=await extraApi("content-library","videos",item.videoId);const vod=data?.items?.length===1?data.items[0]:null;if(!row.isConnected)return;if(vod?.id!==item.videoId||vod.type!=="archive"||!Number.isSafeInteger(vod.durationSeconds)||vod.durationSeconds<5||seconds>vod.durationSeconds)throw Error("TWITCH_EXTRA_INVALID_RESPONSE");
          const accepted=!card.dispatchEvent(new CustomEvent("twitch-prepare-vod",{cancelable:true,detail:{...vod,markerSeconds:seconds}}));note.textContent=accepted?"A VOD és jelölő előkészítve, a klipkérést külön indíthatod.":"A VOD-klip szerkesztője most nem fogad új előkészítést. Ellenőrizd a korábbi műveletet.";
        }catch(cause){if(row.isConnected)note.textContent=extraError(cause);}finally{prepare.disabled=false;}
      };
    }
  }
  function extraReadSection(card, className, title, route, choices, granted) {
    const section = element("section", className + " twitch-extra-tools"); section.append(element("h3", "", title));
    const form = element("form", "extra-twitch-form");
    const selectLabel = element("label", "", "Lekérdezés"); const select = element("select"); select.setAttribute("aria-label", title + " – választás"); selectLabel.append(select);
    for (const choice of choices) { const option = element("option", "", choice.label); option.value = choice.kind; select.append(option); }
    const queryLabel = element("label", "", "Keresés / azonosító"); const query = element("input"); query.type = "text"; query.maxLength = 1209; queryLabel.append(query);
    const read = element("button", "action", "Lekérdezés"); read.type = "submit";
    const more = element("button", "action", "Következő oldal"); more.type = "button"; more.hidden = true;
    const state = element("p", "card-help", "Válassz lekérdezést."); state.setAttribute("role", "status"); state.setAttribute("aria-live", "polite");
    const permission=element("a","action","Olvasási engedély megadása");permission.hidden=true;
    const result = element("div", "extra-twitch-results"); form.append(selectLabel, queryLabel, permission, read, more); section.append(form,state,result); card.append(section);
    let pending = false, cursor = null, lastKind = null, lastQuery = "";
    const current = () => choices.find(item => item.kind === select.value);
    const allowed = () => !current().scopes?.length || current().scopes.some(scope => granted.includes(scope));
    function sync() { const selected = current(); queryLabel.hidden = !selected.query; query.required = !!selected.query && !selected.queryOptional; query.placeholder = selected.query || ""; query.disabled = !selected.query || pending; read.disabled = pending || !allowed(); select.disabled = pending; more.disabled = pending || !allowed(); const task=workspaceTasks.find(item=>item.selector==="."+className&&(item.readKind===selected.kind||selected.kind==="clip-download"&&item.readKind==="clip-download-batch"));permission.hidden=allowed()||!task;if(!permission.hidden)permission.href=taskPermissionHref(task);else permission.removeAttribute("href");if (!allowed()) state.textContent = `Szükséges jogosultság: ${selected.scopes.join(" vagy ")}. Engedélyezd újra a Twitch-kapcsolatot.`; }
    select.addEventListener("change", () => { query.value = ""; cursor = null; more.hidden = true; result.replaceChildren(); state.textContent = "Lekérdezésre vár."; sync(); });
    query.addEventListener("input", () => { cursor = null; more.hidden = true; result.replaceChildren(); });
    async function load(next) {
      if (pending || !allowed()) return;
      const choice = current(), value = choice.query ? query.value.trim() : "";
      const downloads=route==="account-tools"&&["clip-download","clip-download-batch"].includes(choice.kind);
      const ids=downloads?(choice.kind==="clip-download-batch"?value.split(","):[value]):[];
      if(downloads&&(ids.length<1||ids.length>10||new Set(ids).size!==ids.length||ids.some(id=>!(/^[A-Za-z0-9_-]{1,120}$/u.test(id))))){state.textContent="Adj meg 1–10 különböző érvényes klipazonosítót, vesszővel elválasztva, szóköz nélkül.";return;}
      if (choice.query && !choice.queryOptional && !value) return;
      if (next && (!cursor || lastKind !== choice.kind || lastQuery !== value)) return;
      pending = true; sync(); result.replaceChildren(); state.textContent = "Lekérdezés folyamatban…";
      try {
        const data = await extraApi(route,choice.kind,value,next ? cursor : null);
        const items = data === null ? [] : Array.isArray(data?.items) ? data.items : [data];
        if(downloads&&(items.length>ids.length||items.some(item=>!ids.includes(item?.clipId))||new Set(items.map(item=>item.clipId)).size!==items.length))throw Error("TWITCH_EXTRA_INVALID_RESPONSE");
        result.replaceChildren(); for (const item of items.slice(0,200)) { const row = element("article", "extra-twitch-record");
          if(downloads)renderTwitchClipDownload(row,item);
          else if(route==="account-tools"&&choice.kind==="markers"){if(!/^\d{1,32}$/u.test(item?.videoId)||!Number.isSafeInteger(item.positionSeconds)||item.positionSeconds<0)throw Error("TWITCH_EXTRA_INVALID_RESPONSE");renderTwitchMarker(row,item,card,granted);}
          else if(route==="discovery"&&choice.kind==="check-subscription"){
            if(item?.subscribed===false)row.append(element("p","card-help","Nincs igazolt saját feliratkozás ezen a csatornán."));
            else{
              if(item?.subscribed!==true||item.broadcasterId!==value||typeof item.name!=="string"||typeof item.login!=="string"||!["1000","2000","3000"].includes(item.tier)||typeof item.isGift!=="boolean"||Object.hasOwn(item,"isFreeTrial")&&typeof item.isFreeTrial!=="boolean")throw Error("TWITCH_EXTRA_INVALID_RESPONSE");
              row.append(element("strong","",item.name),element("p","card-help","@"+item.login+" · "+Number(item.tier)/1000+". szint"),
                element("p","card-help",item.isGift?"Ajándék feliratkozás":"Nem ajándék feliratkozás"),
                element("p","card-help",item.isFreeTrial===true?"Ingyenes próbaidőszak aktív":item.isFreeTrial===false?"Nem próbaidőszak":"Próbaidőszak: nincs adat"));
            }
          }else extraValue(row,item); result.append(row); }
        cursor = typeof data?.nextCursor === "string" && data.nextCursor ? data.nextCursor : null; lastKind = choice.kind; lastQuery = value; more.hidden = !cursor;
        state.textContent = downloads ? `${items.length}/${ids.length} klip elérhető. ${ids.length-items.length ? "A hiányzó klipek nem találhatók vagy nem hozzáférhetők." : "A Twitch-linkek ideiglenesek."}` : items.length ? `${items.length} találat ezen az oldalon.${items.length > 200 ? " Az első 200 jelenik meg." : ""}` : "Nincs elérhető adat.";
      } catch (cause) { state.textContent = extraError(cause); result.replaceChildren(); cursor = null; more.hidden = true; }
      finally { pending = false; sync(); }
    }
    form.addEventListener("submit", event => { event.preventDefault(); void load(false); }); more.addEventListener("click", () => { void load(true); }); sync();
    if(route==="account-tools")card.addEventListener("twitch-prepare-content-tool",event=>{
      const detail=event.detail;if(pending||!detail||!["markers","clip-download","clip-download-batch"].includes(detail.kind)||typeof detail.id!=="string")return;
      const option=choices.find(choice=>choice.kind===detail.kind);if(!option||!option.scopes?.some(scope=>granted.includes(scope)))return;
      select.value=detail.kind;select.dispatchEvent(new Event("change"));query.value=detail.id;query.dispatchEvent(new Event("input"));state.textContent="A tartalom kiválasztva. Indítsd el a lekérdezést.";section.scrollIntoView({block:"start"});read.focus({preventScroll:true});
    });
  }
  // Exact public target identity, not a fuzzy match or an unverified copied ID.
  // Only a deliberate lookup performs reads; it never triggers the write.
  function renderTwitchChannelTarget(parent, sourceId, onChange) {
    const panel = element("div", "extra-twitch-record extra-twitch-inputs twitch-channel-target");
    const label = element("label", "", "Célcsatorna @felhasználóneve vagy Twitch ID-ja");
    const input = element("input"); input.type = "text"; input.maxLength = 32; input.autocomplete = "off"; input.spellcheck = false; input.placeholder = "@csatornanev vagy 123456"; label.append(input);
    const search = element("button", "action", "Célcsatorna ellenőrzése"); search.type = "button";
    const status = element("p", "card-help", "Keresd meg a pontos csatornát. Számjegyekből álló felhasználónévhez használd a @ előtagot."); status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    const profile = element("div", "extra-twitch-results"); panel.append(label, search, status, profile); parent.append(panel);
    let revision = 0, checking = false, disabled = false, verified = null;
    const query = () => {
      const value = input.value.trim();
      if (/^\d{1,32}$/u.test(value)) return {kind:"users-by-id", value};
      const login = value.replace(/^@/u, "");
      return /^[A-Za-z0-9_]{1,25}$/u.test(login) ? {kind:"users", value:login.toLowerCase()} : null;
    };
    const signature = selected => selected ? selected.kind + ":" + selected.value : "";
    const sync = () => { input.disabled = disabled; search.disabled = disabled || checking || !query(); };
    const isCurrent = (generation, key) => panel.isConnected && generation === revision && key === signature(query());
    function clear() {
      revision++; checking = false; verified = null; profile.replaceChildren();
      status.textContent = "A megadott pontos csatornát először ellenőrizd."; sync(); onChange();
    }
    async function lookup() {
      const selected = query(); if (!selected || disabled || checking) return;
      const generation = ++revision, key = signature(selected); checking = true; verified = null; profile.replaceChildren();
      status.textContent = "Twitch-profil ellenőrzése…"; sync(); onChange();
      try {
        const data = await extraApi("discovery", selected.kind, selected.value);
        if (!isCurrent(generation, key)) return;
        if (!Array.isArray(data?.items) || data.items.length > 1 || data.nextCursor != null) throw new Error("TWITCH_EXTRA_INVALID_RESPONSE");
        const user = data.items[0];
        if (!user) { status.textContent = "Nincs ilyen pontos Twitch-fiók."; return; }
        if (!/^\d{1,32}$/u.test(user.id) || typeof user.id !== "string" || typeof user.login !== "string" || !/^[A-Za-z0-9_]{1,25}$/u.test(user.login) || typeof user.name !== "string" || !user.name.trim() || user.name.length > 100 || (selected.kind === "users-by-id" ? selected.value !== user.id : selected.value !== user.login.toLowerCase())) throw new Error("TWITCH_EXTRA_INVALID_RESPONSE");
        if (user.id === sourceId) { status.textContent = "A saját csatornádat nem választhatod célcsatornának."; return; }
        profile.append(element("strong", "", user.name), element("p", "card-help", "@" + user.login + " · Twitch ID: " + user.id));
        if (typeof user.imageUrl === "string") extraValue(profile, user.imageUrl, "imageUrl");
        const link = element("a", "action", "Célcsatorna megnyitása Twitchen"); link.href = "https://www.twitch.tv/" + user.login.toLowerCase(); link.target = "_blank"; link.rel = "noopener noreferrer"; profile.append(link);
        const live = element("p", "card-help", "Élő adás ellenőrzése…"); profile.append(live);
        try {
          const stream = await extraApi("discovery", "streams-by-id", user.id);
          if (!isCurrent(generation, key)) return;
          if (!Array.isArray(stream?.items) || stream.items.length > 1 || stream.nextCursor != null) throw new Error("invalid");
          const row = stream.items[0];
          if (!row) live.textContent = "Nincs jelenleg elérhető nyilvános élő adás. Ez nem igazolja, hogy a csatorna offline.";
          else {
            if (row.userId !== user.id || !Number.isSafeInteger(row.viewerCount) || row.viewerCount < 0 || typeof row.title !== "string" || typeof row.gameName !== "string") throw new Error("invalid");
            live.textContent = "ÉLŐ · " + row.viewerCount.toLocaleString("hu-HU") + " néző az ellenőrzéskor" + (row.gameName ? " · " + row.gameName : "") + (row.title ? " · " + row.title : "");
          }
        } catch { if (!isCurrent(generation, key)) return; live.textContent = "Az élő adás állapota most nem ellenőrizhető; a profil azonosítása sikerült."; }
        if (!isCurrent(generation, key)) return;
        verified = {id:user.id, login:user.login, key}; status.textContent = "A pontos célcsatorna ellenőrizve. A végrehajtáshoz külön megerősítés kell.";
      } catch (cause) { if (isCurrent(generation,key)) status.textContent = extraError(cause); }
      finally { if (isCurrent(generation,key)) { checking = false; sync(); onChange(); } }
    }
    input.addEventListener("input", clear); search.addEventListener("click", () => void lookup());
    input.addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); void lookup(); } }); sync();
    return {input, setDisabled(value) { disabled = value; sync(); }, selected() { return !checking && verified && verified.key === signature(query()) ? verified : null; }, consume() { verified = null; status.textContent = "Új művelethez ellenőrizd ismét a célcsatornát."; sync(); }};
  }
  function extraWriteSection(card, className, title, route, choices, granted, source) {
    const section = element("section", className + " twitch-extra-tools"); section.append(element("h3", "", title));
    const form = element("form", "extra-twitch-form"); const selectLabel = element("label", "", "Művelet"); const select = element("select"); select.setAttribute("aria-label", title + " – választás"); selectLabel.append(select);
    for (const choice of choices) { const option = element("option", "", choice.label); option.value = choice.action; select.append(option); }
    const fields = element("div", "extra-twitch-inputs"); const submit = element("button", "action primary", "Végrehajtás"); submit.type = "submit";
    const state = element("p", "card-help", "Válassz műveletet."); state.setAttribute("role", "status"); state.setAttribute("aria-live", "polite"); const output = element("div", "extra-twitch-results");
    const permissions = element("a", "action", "A szükséges Twitch-jogosultság engedélyezése"); permissions.hidden = true;
    form.append(selectLabel, fields, submit, permissions); section.append(form,state,output); card.append(section);
    let pending = false, uncertain = false; let controls = [];
    const current = () => choices.find(item => item.action === select.value);
    const allowed = () => !current().scope || (Array.isArray(current().scope) ? current().scope.some(scope=>granted.includes(scope)) : granted.includes(current().scope));
    const targetAction = () => ["shoutout", "start-raid", "cancel-raid"].includes(current().action);
    const sourceKnown = () => typeof source?.id === "string" && /^\d{1,32}$/u.test(source.id);
    const targetControl = () => controls.find(([field]) => field.channelTarget)?.[2];
    function sync() { const unavailable = pending || uncertain || !allowed() || !sourceKnown(); select.disabled = pending || uncertain; submit.disabled = unavailable || Boolean(targetControl() && !targetControl().selected()); for (const [, input, picker] of controls) { if (picker) picker.setDisabled(unavailable); else input.disabled = unavailable; } permissions.hidden = !targetAction() || allowed(); if (!permissions.hidden) permissions.href = "/admin/integrations?provider=twitch&permission="+(current().action==="shoutout"?"chat":"stream")+"#twitch-permission-title"; if (!allowed()) state.textContent = `Szükséges jogosultság: ${current().scope}. Engedélyezd újra a Twitch-kapcsolatot.`; else if (!sourceKnown()) state.textContent = "A kapcsolt Twitch-fiók azonosítója nem érhető el. Töltsd újra az oldalt."; }
    function renderFields() {
      fields.replaceChildren(); controls = [];
      for (const field of current().fields || []) { if (field.channelTarget) { const picker = renderTwitchChannelTarget(fields, source?.id, sync); controls.push([field,picker.input,picker]); continue; } const label = element("label", "", field.label); let input;
        if (field.options) { input = element("select"); for (const [key,labelText] of field.options) { const opt = element("option", "", labelText); opt.value = key; input.append(opt); } }
        else if (field.multiline) { input = element("textarea"); input.rows = 3; input.maxLength = field.maxLength || 500; }
        else { input = element("input"); input.type = field.number ? "number" : "text"; if (field.number) { input.min = field.min; input.max = field.max; input.step = 1; } else input.maxLength = field.maxLength || 128; }
        input.required = !field.optional; label.append(input); fields.append(label); controls.push([field,input]); }
      state.textContent = current().note || "A művelet előtt megerősítés szükséges."; output.replaceChildren(); sync();
    }
    select.addEventListener("change",renderFields);
    form.addEventListener("submit", async event => {
      event.preventDefault(); if (pending || uncertain || !allowed() || !sourceKnown()) return;
      const choice = current(); let payload = {action:choice.action};
      const picker = targetControl(), target = picker?.selected(); if (picker && !target) return;
      for (const [field,input] of controls) { if (field.channelTarget) { payload[field.key] = target.id; continue; } if (field.optional && !field.includeEmpty && !input.value) continue; payload[field.key] = field.number ? Number(input.value) : field.boolean ? input.value === "true" : input.value; }
      if (choice.transform) payload = choice.transform(payload);
      payload.expectedBroadcasterId = source.id;
      if (payload.regenerateBrowserSources && !window.confirm("Az OBS böngészőforrások régi kulcsai érvénytelenné válnak. Biztosan újragenerálod őket?")) return;
      if (!choice.simulate) { const account = `a kapcsolt Twitch-fiókon (Twitch ID: ${source.id})`; if (!window.confirm(target ? `${choice.label}: @${target.login} (Twitch ID: ${target.id}) – biztosan végrehajtod ${account}?` : `${choice.label}: biztosan végrehajtod ${account}?`)) return; payload.confirmed = true; }
      pending = true; sync(); state.textContent = "Twitch-művelet folyamatban…"; output.replaceChildren();
      try { const data = await api(`/api/integrations/twitch/${route}`, {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
        if (targetAction() && (data?.ok !== true || (choice.action === "start-raid" && data.status !== "pending") || (choice.action === "cancel-raid" && data.status !== "canceled"))) throw new Error("TWITCH_EXTRA_RESULT_UNCONFIRMED");
        extraValue(output,data); state.textContent = choice.simulate ? "AutoMod-próba kész; a szöveget nem küldtük el a chatbe." : choice.action === "whisper" ? "A Twitch elfogadta a kérést; a privát üzenet kézbesítése nem igazolt." : "A Twitch visszaigazolta a műveletet. Frissítsd a kapcsolódó listát.";
        if (choice.action === "start-raid") { state.textContent = `A Twitch elfogadta a raid indítási kérését @${target.login} felé. A raid még függőben van: a Twitch-chatben indítható azonnal, vagy a 90 másodperces visszaszámlálás végén. A nézők átirányítása még nem igazolt.`; const cancel=element("button","action","Függő raid megszakításának előkészítése"); cancel.type="button"; cancel.onclick=()=>{if(pending||uncertain)return; select.value="cancel-raid"; renderFields(); submit.focus();}; output.append(cancel); }
        if (choice.action === "cancel-raid") state.textContent = "A Twitch visszaigazolta a függő raid megszakítását.";
        if (choice.action === "shoutout") state.textContent = `A Twitch visszaigazolta a shoutoutot @${target.login} felé. Új shoutout előtt tartsd be a Twitch várakozási idejét.`;
        if (picker) picker.consume();
      } catch (cause) { const stale = twitchWriteAccessChanged(cause); uncertain = stale || (!choice.simulate && (!cause?.message?.startsWith("TWITCH_EXTRA_") || ["TWITCH_EXTRA_RESULT_UNCONFIRMED","TWITCH_EXTRA_INVALID_RESPONSE","TWITCH_EXTRA_UNAVAILABLE","TWITCH_EXTRA_TIMEOUT"].includes(cause.message))); state.textContent = uncertain && !stale ? "Bizonytalan eredmény. Ne ismételd meg a műveletet; ellenőrizd Twitchen, majd töltsd újra ezt az oldalt." : stale && cause?.message !== "TWITCH_EXTRA_CONNECTION_CHANGED" ? twitchWriteAccessMessage(cause) : extraError(cause); }
      finally { pending = false; sync(); }
    }); renderFields();
  }
  function renderTwitchContentLibrary(card, granted) {
    const section=element("section","twitch-content-library twitch-extra-tools");section.append(element("h3","","Twitch tartalomtár"),element("p","card-help","A kapcsolt csatorna videói és klipjei, lapozható Twitch-adatok. A kliplistát a Twitch nézettség szerint rendezi (legfeljebb kb. 1000 találat egy szűrésben); további eredményekhez szűkítsd az időszakot."));
    const form=element("form","extra-twitch-form");
    function selection(label,choices){const l=element("label","",label),s=element("select");for(const [v,t] of choices){const o=element("option","",t);o.value=v;s.append(o);}l.append(s);return [l,s];}
    const [kindLabel,kind]=selection("Tartalomtípus",[["videos","Videók és VOD-ok"],["clips","Klipek"]]);
    const idLabel=element("label","","Pontos Twitch-azonosító (opcionális)"),idInput=element("input");idInput.type="text";idLabel.append(idInput);
    const [typeLabel,type]=selection("Videótípus",[["all","Minden videó"],["archive","Archív adások"],["highlight","Kiemelések"],["upload","Feltöltött videók"]]);
    const [periodLabel,period]=selection("Videó időszaka",[["all","Minden időszak"],["day","Ma"],["week","Egy hét"],["month","Egy hónap"]]);
    const [sortLabel,sort]=selection("Rendezés",[["time","Legfrissebb"],["views","Legnézettebb"],["trending","Felkapott"]]);
    const [featuredLabel,featured]=selection("Klipek kiemelése",[["","Minden klip"],["true","Csak kiemelt"],["false","Nem kiemeltek"]]);
    const startLabel=element("label","","Klip időszak kezdete (UTC)"),start=element("input");start.type="date";startLabel.append(start);
    const endLabel=element("label","","Klip időszak vége (UTC)"),end=element("input");end.type="date";endLabel.append(end);
    const quick=element("div","permission-presets");quick.setAttribute("role","group");quick.setAttribute("aria-label","Klip időszakának gyorsbeállítása");
    const day=offset=>new Date(Date.now()-offset*86400000).toISOString().slice(0,10);
    for(const [label,days] of [["Minden időszak",0],["7 nap",7],["30 nap",30],["90 nap",90]]){const b=element("button","action",label);b.type="button";b.onclick=()=>{start.value=days?day(days-1):"";end.value=days?day(0):"";clear();};quick.append(b);}
    start.max=end.max=day(0);start.min=end.min="2011-06-01";
    const read=element("button","action primary","Tartalmak betöltése");read.type="submit";
    const more=element("button","action","Következő oldal");more.type="button";more.hidden=true;
    const state=element("p","card-help","Válassz tartalomtípust és szűrőt.");state.setAttribute("role","status");state.setAttribute("aria-live","polite");const results=element("div","extra-twitch-results");
    const batch=element("button","action","Kijelölt klipek letöltésének előkészítése (0/10)");batch.type="button";batch.hidden=true;batch.disabled=true;
    const selectedClips=new Set();
    const syncBatch=()=>{batch.textContent="Kijelölt klipek letöltésének előkészítése ("+selectedClips.size+"/10)";batch.disabled=busy||!selectedClips.size;for(const check of results.querySelectorAll(".twitch-clip-selection"))check.disabled=busy||(!check.checked&&selectedClips.size>=10);};
    batch.onclick=()=>{if(!batch.disabled)card.dispatchEvent(new CustomEvent("twitch-prepare-content-tool",{detail:{kind:"clip-download-batch",id:[...selectedClips].join(",")}}));};
    const toolLinks=element("p","card-help","A kiválasztott tartalomból előkészíthető a klip, marker vagy letöltés. A műveletet a megfelelő meglévő eszközben kell külön elindítani.");
    form.append(kindLabel,idLabel,typeLabel,periodLabel,sortLabel,featuredLabel,startLabel,endLabel,quick,read,more);section.append(form,state,batch,results,toolLinks);card.append(section);
    let busy=false,cursor=null,previous="",page=1;
    const canVod=granted.includes("channel:manage:clips"),canMarkers=granted.some(s=>["channel:manage:broadcast","user:read:broadcast"].includes(s)),canDownload=granted.some(s=>["channel:manage:clips","editor:manage:clips"].includes(s)),canDelete=granted.includes("channel:manage:videos");
    function sync(){
      const video=kind.value==="videos",exact=Boolean(idInput.value);
      idInput.placeholder=video?"Videó ID vagy üres":"Klip ID vagy üres";idInput.pattern=video?"[0-9]{1,32}":"[A-Za-z0-9_-]{1,120}";idInput.maxLength=video?32:120;
      for(const [label,control] of [[typeLabel,type],[periodLabel,period],[sortLabel,sort],[featuredLabel,featured],[startLabel,start],[endLabel,end]]){const hidden=exact||(video?[featuredLabel,startLabel,endLabel].includes(label):[typeLabel,periodLabel,sortLabel].includes(label));label.hidden=hidden;control.disabled=busy||hidden;}
      quick.hidden=video||exact;for(const b of quick.children)b.disabled=busy||quick.hidden;
      const invalid=!video&&!exact&&(Boolean(start.value)!==Boolean(end.value)||Boolean(start.value&&end.value&&(start.value>end.value||(Date.parse(end.value)-Date.parse(start.value))/86400000>366)));
      read.disabled=busy||invalid;more.disabled=busy||invalid;kind.disabled=busy;idInput.disabled=busy;
      if(invalid)state.textContent="A klip időszak mindkét dátumát add meg, legfeljebb 366 napos tartományban.";
    }
    function clear(){cursor=null;more.hidden=true;page=1;selectedClips.clear();batch.hidden=true;results.replaceChildren();state.textContent="Lekérdezésre vár.";sync();syncBatch();}
    function action(row,label,fn){const b=element("button","action",label);b.type="button";b.onclick=fn;row.append(b);}
    async function load(next){
      if(busy||read.disabled||!form.checkValidity())return;
      const selected=kind.value,params=new URLSearchParams({kind:selected});if(idInput.value)params.set("query",idInput.value);
      else if(selected==="videos"){params.set("type",type.value);params.set("period",period.value);params.set("sort",sort.value);}
      else{if(featured.value)params.set("featured",featured.value);if(start.value&&end.value){params.set("start",start.value);params.set("end",end.value);}}
      const signature=params.toString();if(next&&(!cursor||signature!==previous))return;if(next)params.set("after",cursor);
      busy=true;selectedClips.clear();batch.hidden=true;sync();syncBatch();results.replaceChildren();state.textContent="Twitch tartalmak betöltése…";
      try{
        const data=await api("/api/integrations/twitch/content-library?"+params);const items=Array.isArray(data?.items)?data.items:[];
        for(const item of items){const row=element("article","extra-twitch-record");
          let image;try{const u=new URL(item.thumbnailUrl);if(u.protocol==="https:"&&["static-cdn.jtvnw.net","clips-media-assets.twitch.tv","clips-media-assets2.twitch.tv"].includes(u.hostname)&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash){image=element("img","extra-twitch-image");image.src=u.href;image.alt="Twitch tartalom előnézete";image.loading="lazy";}}catch{}
          if(image)row.append(image);row.append(element("strong","",item.title),element("p","card-help",item.viewCount.toLocaleString("hu-HU")+" megtekintés · "+item.durationSeconds+" mp · "+item.createdAt.slice(0,10)),element("p","card-help","ID: "+item.id));
          const validId=selected==="videos"?/^\d{1,32}$/.test(item.id):/^[A-Za-z0-9_-]{1,120}$/.test(item.id);
          if(validId){const link=element("a","action","Megnyitás Twitchen");link.href=selected==="videos"?"https://www.twitch.tv/videos/"+item.id:"https://clips.twitch.tv/"+item.id;link.target="_blank";link.rel="noopener noreferrer";row.append(link);}
          if(selected==="videos"){row.append(element("p","card-help",({archive:"Archív adás",highlight:"Kiemelés",upload:"Feltöltés",past_premiere:"Korábbi premier",premiere_upload:"Premier feltöltés"})[item.type]||item.type));
            if(validId&&item.type==="archive"&&canVod&&Number.isSafeInteger(item.durationSeconds)&&item.durationSeconds>=5)action(row,"VOD-klip előkészítése",()=>card.dispatchEvent(new CustomEvent("twitch-prepare-vod",{detail:item})));
            if(validId&&canDelete&&/^[1-9][0-9]{0,31}$/u.test(item.id)&&["archive","highlight","upload"].includes(item.type))action(row,"Törlés előkészítése",()=>window.dispatchEvent(new CustomEvent("twitch-vod-delete-target",{detail:{id:item.id}})));
            if(validId&&item.type==="archive"&&canMarkers)action(row,"Adásmarkerek előkészítése",()=>card.dispatchEvent(new CustomEvent("twitch-prepare-content-tool",{detail:{kind:"markers",id:item.id}})));
           }else{row.append(element("p","card-help",item.featured?"Kiemelt klip":"Nem kiemelt klip"));if(validId&&canDownload){
              action(row,"Klipletöltés előkészítése",()=>card.dispatchEvent(new CustomEvent("twitch-prepare-content-tool",{detail:{kind:"clip-download",id:item.id}})));
              const label=element("label","", "Kijelölés letöltéshez");const check=element("input","twitch-clip-selection");check.type="checkbox";check.setAttribute("aria-label","Klip kijelölése letöltéshez: "+item.id);label.prepend(check);row.append(label);
              check.onchange=()=>{if(check.checked&&selectedClips.size<10)selectedClips.add(item.id);else{check.checked=false;selectedClips.delete(item.id);}syncBatch();};batch.hidden=false;
            }
            if(item.vodId&&/^\d{1,32}$/.test(item.vodId)&&Number.isSafeInteger(item.vodOffset)&&item.vodOffset>=0){const vod=element("a","action","Eredeti VOD megnyitása");vod.href="https://www.twitch.tv/videos/"+item.vodId+"?t="+item.vodOffset+"s";vod.target="_blank";vod.rel="noopener noreferrer";row.append(vod);}}
          results.append(row);
        }
        page=next?page+1:1;previous=signature;cursor=typeof data?.nextCursor==="string"&&data.nextCursor&&!idInput.value?data.nextCursor:null;more.hidden=!cursor;state.textContent=items.length?page+". oldal · "+items.length+" találat.":cursor?"Üres oldal, van következő oldal.":"Nincs találat a kiválasztott szűrőkkel.";
      }catch(cause){cursor=null;more.hidden=true;state.textContent=extraError(cause);}finally{busy=false;sync();syncBatch();}
    }
    kind.addEventListener("change",()=>{idInput.value="";clear();});for(const input of [idInput,type,period,sort,featured,start,end])input.addEventListener("input",clear);
    form.addEventListener("submit",event=>{event.preventDefault();void load(false);});more.addEventListener("click",()=>void load(true));sync();
  }
  function renderTwitchDeveloperAnalytics(card, granted) {
    const section = element("section", "twitch-developer-analytics twitch-extra-tools");
    section.append(element("h3", "", "Fejlesztői CSV-riportok"), element("p", "card-help", "Saját fejlesztői tulajdonú játékok és Twitch Extensionök analitikája, nem általános csatornastatisztika. A Twitch az elérhető riportokat és a tulajdonosi hozzáférést ellenőrzi. Az adatok 1–2 napos késéssel érkezhetnek; játékriporthoz a Twitch legalább 5 órányi közvetítést ír elő az időszakban."));
    const choices = {extensions:{label:"Saját Twitch Extensionök",scope:"analytics:read:extensions"}, games:{label:"Saját regisztrált játékok",scope:"analytics:read:games"}};
    const form=element("form","extra-twitch-form"), kindLabel=element("label","","Riport típusa"), kind=element("select");
    for(const [key,choice] of Object.entries(choices)){const option=element("option","",choice.label);option.value=key;kind.append(option);} kindLabel.append(kind);
    const resourceLabel=element("label","","Fejlesztői erőforrás ID (opcionális)"), resource=element("input");resource.type="text"; resource.maxLength=128;resourceLabel.append(resource);
    const startLabel=element("label","","Időszak kezdete (UTC)"), start=element("input");start.type="date";startLabel.append(start);
    const endLabel=element("label","","Időszak vége (UTC)"), end=element("input");end.type="date";endLabel.append(end);
    const quick=element("div","permission-presets");quick.setAttribute("role","group");quick.setAttribute("aria-label","Riport időszakának gyorsbeállítása");
    const day = offset => new Date(Date.now() - offset*86400000).toISOString().slice(0,10);
    for(const [label,days] of [["Elérhető időszak",0],["7 nap",7],["30 nap",30],["90 nap",90]]){
      const b=element("button","action",label);b.type="button";b.onclick=()=>{start.value=days?day(days+1):"";end.value=days?day(2):"";clear();};quick.append(b);
    }
    const read=element("button","action primary","Riportok betöltése");read.type="submit";
    const more=element("button","action","Következő oldal");more.type="button";more.hidden=true;
    const state=element("p","card-help","Válassz riporttípust és időszakot.");state.setAttribute("role","status");state.setAttribute("aria-live","polite");
    const results=element("div","extra-twitch-results");
    const permissions=element("a","action","Fejlesztői analitika jogosultságai");permissions.href="/admin/integrations?provider=twitch&permission=developer-analytics#twitch-permission-title";
    const help=element("a","action","Twitch fejlesztői konzol");help.href="https://dev.twitch.tv/console";help.target="_blank";help.rel="noopener noreferrer";help.referrerPolicy="no-referrer";
    form.append(kindLabel,resourceLabel,startLabel,endLabel,quick,read,more);section.append(form,permissions,help,state,results);card.append(section);
    let busy=false,cursor=null,previous="",timers=[];
    const grantedHere=()=>granted.includes(choices[kind.value].scope);
    function sync(){
      const game=kind.value==="games";resource.pattern=game?"[0-9]{1,32}":"[A-Za-z0-9_-]{1,128}";resource.placeholder=game?"Játékazonosító vagy üres":"Extension ID vagy üres";resource.maxLength=game?32:128;
      start.min=game?day(365):"2018-01-31";start.max=day(1);end.min=start.min;end.max=day(1);
      const invalid=Boolean(start.value)!==Boolean(end.value)||Boolean(start.value&&end.value&&start.value>end.value);
      kind.disabled=busy;resource.disabled=busy;start.disabled=busy;end.disabled=busy;read.disabled=busy||!grantedHere()||invalid;more.disabled=busy||!grantedHere()||invalid;for(const b of quick.children)b.disabled=busy;
      permissions.hidden=grantedHere();permissions.href=taskPermissionHref(taskById(game?"game-report":"extension-report"));if(!grantedHere())state.textContent="A külön fejlesztői jogosultság hiányzik: "+choices[kind.value].scope;else if(invalid)state.textContent="Mindkét dátumot add meg megfelelő sorrendben, vagy hagyd üresen mindkettőt.";
    }
    function clearResults(){for(const timer of timers)clearTimeout(timer);timers=[];results.replaceChildren();}
    function clear(){cursor=null;more.hidden=true;clearResults();state.textContent="Lekérdezésre vár.";sync();}
    function safeReportLink(item,selected){
      try{const u=new URL(item.reportUrl);const valid=u.protocol==="https:"&&u.hostname==="twitch-piper-reports.s3-us-west-2.amazonaws.com"&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname.startsWith(selected==="games"?"/games/":"/dynamic/");const ttl=Date.parse(item.linkExpiresAt)-Date.now();if(!valid||!Number.isFinite(ttl)||ttl<=0||ttl>240000)return null;return {url:u.href,ttl};}catch{return null;}
    }
    async function load(next){
      if(busy||!grantedHere()||!form.checkValidity()||Boolean(start.value)!==Boolean(end.value)||start.value&&end.value&&start.value>end.value)return;
      const selected=kind.value,params=new URLSearchParams({kind:selected});if(resource.value)params.set("query",resource.value);if(start.value){params.set("start",start.value);params.set("end",end.value);}const signature=params.toString();
      if(next&&(!cursor||signature!==previous))return;if(next)params.set("after",cursor);
      busy=true;sync();clearResults();state.textContent="Riportok betöltése…";
      try{
        const data=await api("/api/integrations/twitch/developer-analytics?"+params);const items=Array.isArray(data?.items)?data.items:[];
        for(const item of items){const row=element("article","extra-twitch-record");row.append(element("strong","",item.resourceId),element("p","card-help",item.startedAt+" – "+item.endedAt+" (UTC)"));
          const safe=safeReportLink(item,selected);if(safe){const link=element("a","action","CSV-riport megnyitása / letöltése");link.href=safe.url;link.target="_blank";link.rel="noopener noreferrer";link.referrerPolicy="no-referrer";const note=element("p","card-help","Rövid ideig érvényes privát link. Ne oszd meg.");row.append(link,note);timers.push(setTimeout(()=>{link.removeAttribute("href");link.remove();note.textContent="A privát link lejárt. Kérd le újból a riportot.";},safe.ttl));}
          else row.append(element("p","card-help","Biztonságosan használható letöltési link nem érhető el. Ellenőrizd a riportot a Twitch fejlesztői konzolján."));
          results.append(row);}
        previous=signature;cursor=typeof data?.nextCursor==="string"&&data.nextCursor&&!resource.value?data.nextCursor:null;more.hidden=!cursor;state.textContent=items.length?items.length+" elérhető riport ezen az oldalon.":cursor?"Ez az oldal üres; további oldalak elérhetők.":"Nincs elérhető riport ehhez a fiókhoz és időszakhoz.";
      }catch(cause){cursor=null;more.hidden=true;state.textContent=extraError(cause);}finally{busy=false;sync();}
    }
    kind.addEventListener("change",()=>{resource.value="";start.value="";end.value="";clear();});
    for(const input of [resource,start,end])input.addEventListener("input",clear);
    form.addEventListener("submit",event=>{event.preventDefault();void load(false);});more.addEventListener("click",()=>void load(true));
    if(!granted.includes(choices.extensions.scope)&&granted.includes(choices.games.scope))kind.value="games";sync();
  }
  function renderTwitchAudience(card, granted) {
    const section = element("section", "twitch-audience twitch-extra-tools");
    section.append(element("h3", "", "Követők és feliratkozók"), element("p", "card-help", "A kapcsolt csatorna Twitch-közönsége, csak adminisztrátori használatra. Az adatok aktuális Twitch-lekérdezésből érkeznek, itt nincs automatikus mentés vagy export."));
    const form = element("form", "extra-twitch-form");
    const kindLabel = element("label", "", "Közönség típusa");
    const kind = element("select");
    const choices = {followers:{label:"Követők",scope:"moderator:read:followers"},subscribers:{label:"Feliratkozók",scope:"channel:read:subscriptions"}};
    for (const [value, choice] of Object.entries(choices)) { const option = element("option", "", choice.label); option.value = value; kind.append(option); }
    kindLabel.append(kind);
    const viewerLabel = element("label", "", "Twitch felhasználó ID (opcionális)");
    const viewer = element("input"); viewer.type = "text"; viewer.inputMode = "numeric"; viewer.pattern = "[0-9]{1,32}"; viewer.maxLength = 32; viewer.placeholder = "Üresen a teljes lista"; viewerLabel.append(viewer);
    const viewerHelp=element("p","card-help");
    const read = element("button", "action primary", "Közönség betöltése"); read.type = "submit";
    const more = element("button", "action", "Következő oldal"); more.type = "button"; more.hidden = true;
    const state = element("p", "card-help", "Válassz listát, majd töltsd be."); state.setAttribute("role", "status"); state.setAttribute("aria-live", "polite");
    const summary = element("div", "extra-twitch-results");
    const records = element("div", "extra-twitch-results");
    const link = element("a", "action", "Twitch-jogosultságok kezelése"); link.href = "/admin/integrations?provider=twitch&permission=insights#twitch-permission-title";
    form.append(kindLabel, viewerLabel, viewerHelp, read, more); section.append(form, link, state, summary, records); card.append(section);
    let busy = false, cursor = null, lastKind = "", lastQuery = "", page = 1;
    const allowed = () => granted.includes(choices[kind.value].scope);
    const ids=()=>viewer.value.trim().split(",").map(value=>value.trim());
    const valid=()=>!viewer.value.trim()||ids().every(value=>/^\d{1,32}$/u.test(value))&&new Set(ids()).size===ids().length&&ids().length<=(kind.value==="subscribers"?100:1);
    function sync() {
      const subs=kind.value==="subscribers";
      viewer.inputMode=subs?"text":"numeric";viewer.maxLength=subs?3400:32;
      if(subs)viewer.removeAttribute("pattern");else viewer.pattern="[0-9]{1,32}";
      viewer.placeholder=subs?"123, 456 vagy üres":"Üresen a teljes lista";
      viewerHelp.textContent=subs?"Legfeljebb 100 külön Twitch ID adható meg vesszővel elválasztva; üresen oldalanként 50 feliratkozót kérdezünk le.":"Egy pontos Twitch ID, vagy üresen a teljes lista.";
      kind.disabled = busy; viewer.disabled = busy; read.disabled = busy || !allowed() || !valid(); more.disabled = busy || !allowed() || !valid();
      if (!allowed()) state.textContent = "Ehhez a listához külön Twitch-engedély kell: " + choices[kind.value].scope;
      link.hidden = allowed(); link.href=taskPermissionHref(taskById(kind.value));
    }
    function clear() { cursor = null; more.hidden = true; summary.replaceChildren(); records.replaceChildren(); page = 1; state.textContent = "Lekérdezésre vár."; sync(); }
    async function load(next) {
      if (busy || !allowed() || !valid()) return;
      const selectedKind = kind.value, query = viewer.value.trim()?ids().join(","):"";
      if (next && (!cursor || lastKind !== selectedKind || lastQuery !== query)) return;
      busy = true; sync(); state.textContent = "Közönségadatok betöltése…"; records.replaceChildren(); summary.replaceChildren();
      try {
        const data = await extraApi("audience", selectedKind, query, next ? cursor : null);
        const items = data?.items,expected=query?query.split(","):null;
        if(!Array.isArray(items)||items.length>(expected?expected.length:50)||items.some(item=>typeof item?.userId!=="string"||!/^\d{1,32}$/u.test(item.userId)||expected&&!expected.includes(item.userId)||typeof item.userName!=="string"||typeof item.userLogin!=="string")||new Set(items.map(item=>item.userId)).size!==items.length||expected&&data.nextCursor!==null)throw Error("TWITCH_EXTRA_INVALID_RESPONSE");
        if(selectedKind==="subscribers"&&items.some(item=>![1,2,3].includes(item.tier)||typeof item.isGift!=="boolean"||Object.hasOwn(item,"isFreeTrial")&&typeof item.isFreeTrial!=="boolean"))throw Error("TWITCH_EXTRA_INVALID_RESPONSE");
        if (!(selectedKind==="subscribers"&&expected) && typeof data?.total === "number") summary.append(element("strong", "", choices[selectedKind].label + " összesen: " + data.total.toLocaleString("hu-HU")));
        if (!expected && typeof data?.points === "number") summary.append(element("p", "card-help", "Feliratkozói pontok: " + data.points.toLocaleString("hu-HU")));
        for (const item of items) {
          const row = element("article", "extra-twitch-record");
          row.append(element("strong", "", item.userName), element("p", "card-help", "@" + item.userLogin + " · Twitch ID: " + item.userId));
          if (selectedKind === "followers") {
            const followed = new Date(item.followedAt);
            if (Number.isFinite(followed.valueOf())) row.append(element("p", "card-help", "Követi a csatornát: " + new Intl.DateTimeFormat("hu-HU",{dateStyle:"medium",timeStyle:"short"}).format(followed)));
          } else {
            row.append(element("p", "card-help", item.tier + ". szint · " + (item.isGift ? "Ajándék feliratkozás" : "Nem ajándék feliratkozás")),
              element("p","card-help",item.isFreeTrial===true?"Ingyenes próbaidőszak aktív":item.isFreeTrial===false?"Nem próbaidőszak":"Próbaidőszak: nincs adat"));
          }
          records.append(row);
        }
        page = next ? page + 1 : 1; lastKind = selectedKind; lastQuery = query;
        cursor = typeof data?.nextCursor === "string" && data.nextCursor && !query ? data.nextCursor : null; more.hidden = !cursor;
        state.textContent = query ? (expected.length>1 ? items.length+"/"+expected.length+" feliratkozó megtalálható a Twitch válaszában. A hiányzók feliratkozása nem igazolt." : items.length ? "A megadott felhasználó megtalálható a listában." : "A megadott felhasználó nem található a listában.") : items.length ? page + ". oldal · " + items.length + " találat." : cursor ? "Ez az oldal üres; további találatok még lehetségesek." : "Ezen az oldalon nincs további találat.";
      } catch (cause) { cursor = null; more.hidden = true; state.textContent = extraError(cause); }
      finally { busy = false; sync(); }
    }
    kind.addEventListener("change", () => { viewer.value = ""; clear(); }); viewer.addEventListener("input", clear);
    form.addEventListener("submit", event => { event.preventDefault(); void load(false); });
    more.addEventListener("click", () => { void load(true); });
    if (!granted.includes(choices.followers.scope) && granted.includes(choices.subscribers.scope)) kind.value = "subscribers";
    sync();
  }
  function renderTwitchLiveDirectory(card, source) {
    const section=element("section","twitch-live-directory twitch-extra-tools");
    section.append(element("h3","","Élő adások böngészése"),element("p","card-help","A Twitch aktuálisan elérhető nyilvános élő adásai, nézőszám szerint. Az üres találat nem igazolja, hogy egy csatorna offline; lapozás közben a nézőszám és a sorrend változhat. Nem indít automatikus frissítést."));
    const categoryForm=element("form","extra-twitch-form"), categoryLabel=element("label","","Kategória neve"),categorySearch=element("input");
    categorySearch.type="search";categorySearch.maxLength=80;categorySearch.minLength=2;categorySearch.required=true;categoryLabel.append(categorySearch);
    const categoryButton=element("button","action","Kategóriák keresése");categoryButton.type="submit";
    const categoryState=element("p","card-help","Kategóriaazonosító kereséséhez írj be egy nevet.");categoryState.setAttribute("role","status");
    const categoryMatches=element("div","extra-twitch-results");categoryForm.append(categoryLabel,categoryButton,categoryState,categoryMatches);section.append(categoryForm);
    const form=element("form","extra-twitch-form");
    const fields=[
      ["logins","Csatornanevek (vesszővel elválasztva)","pl. twitch, twitchdev",/^[A-Za-z0-9_]{1,25}$/,value=>value.replace(/^@/,"").toLowerCase()],
      ["userIds","Twitch felhasználóazonosítók (vesszővel)","pl. 12345, 6789",/^\d{1,32}$/,value=>value],
      ["gameIds","Játék / kategória ID-k (vesszővel)","pl. 509658",/^\d{1,32}$/,value=>value],
      ["languages","Adás nyelve (kétbetűs kód, vagy other; vesszővel)","pl. hu, en",/^(?:[a-z]{2}|other)$/,value=>value.toLowerCase()]
    ].map(([key,title,placeholder,pattern,normalize])=>{
      const label=element("label","",title),input=element("input");input.type="text";input.maxLength=3600;input.autocomplete="off";input.spellcheck=false;input.placeholder=placeholder;label.append(input);form.append(label);return {key,input,pattern,normalize};
    });
    const firstLabel=element("label","","Oldalméret (1–100)"),first=element("input");first.type="number";first.min="1";first.max="100";first.step="1";first.value="20";first.required=true;firstLabel.append(first);
    const submit=element("button","action","Élő adások lekérdezése");submit.type="submit";
    const previous=element("button","action","Előző lap újralekérése");previous.type="button";previous.hidden=true;
    const next=element("button","action","Következő lap");next.type="button";next.hidden=true;
    const state=element("p","card-help","A szűrők opcionálisak; megadásuk nélkül a Twitch által visszaadott legnézettebb adások jelennek meg.");state.setAttribute("role","status");state.setAttribute("aria-live","polite");
    const results=element("div","extra-twitch-results");form.append(firstLabel,submit,previous,next);section.append(form,state,results);card.append(section);
    let busy=false,categoryBusy=false,history=[null],position=0,cursor=null;
    const parsedField=field=>field.input.value.trim()===""?[]:field.input.value.split(",").map(value=>field.normalize(value.trim()));
    const filtersValid=()=>fields.every(field=>{const values=parsedField(field);return values.length<=100&&new Set(values).size===values.length&&values.every(value=>field.pattern.test(value));})&&/^(?:[1-9]|[1-9]\d|100)$/.test(first.value);
    function sync(){
      for(const field of fields)field.input.disabled=busy;
      first.disabled=busy;submit.disabled=busy||!filtersValid();
      previous.hidden=position===0;previous.disabled=busy;next.hidden=!cursor;next.disabled=busy||position>=99;
      categorySearch.disabled=categoryBusy||busy;categoryButton.disabled=categoryBusy||busy||categorySearch.value.trim().length<2;
      for(const button of categoryMatches.querySelectorAll("button"))button.disabled=busy;
    }
    function clear(){history=[null];position=0;cursor=null;results.replaceChildren();state.textContent="A szűrők módosultak. Indíts új lekérdezést.";sync();}
    for(const field of fields)field.input.addEventListener("input",clear);first.addEventListener("input",clear);
    categorySearch.addEventListener("input",()=>{categoryMatches.replaceChildren();sync();});
    categoryForm.addEventListener("submit",async event=>{
      event.preventDefault();const query=categorySearch.value.trim();if(busy||categoryBusy||query.length<2||query.length>80)return;
      categoryBusy=true;categoryMatches.replaceChildren();sync();categoryState.textContent="Kategóriakeresés…";
      try{
        const data=await api("/api/integrations/twitch/categories?q="+encodeURIComponent(query));
        if(!section.isConnected)return;
        if(!Array.isArray(data?.items)||data.items.length>100||(source?.id&&data.broadcasterId!==source.id))throw new Error("TWITCH_EXTRA_INVALID_RESPONSE");
        for(const item of data.items){
          if(!/^\d{1,32}$/.test(String(item?.id||""))||typeof item.name!=="string")continue;
          const add=element("button","action",item.name+" · "+item.id+" hozzáadása");add.type="button";
          add.onclick=()=>{if(busy)return;const field=fields.find(field=>field.key==="gameIds"),ids=parsedField(field);if(ids.length>=100){categoryState.textContent="Legfeljebb 100 kategória választható.";return;}if(!ids.includes(item.id)){field.input.value=[...ids,item.id].join(", ");clear();}categoryState.textContent="Kategória hozzáadva. Az élő adásokat külön indíthatod.";};
          categoryMatches.append(add);
        }
        categoryState.textContent=categoryMatches.childElementCount?"A találatokból hozzáadhatsz egy vagy több kategóriát.":"Nincs kategóriatalálat.";
      }catch(cause){categoryState.textContent=extraError(cause);}
      finally{categoryBusy=false;sync();}
    });
    async function load(target,after){
      if(busy||!filtersValid())return;
      const params=new URLSearchParams({kind:"live-directory",first:first.value,type:"live"});
      for(const field of fields){const values=parsedField(field);if(values.length)params.set(field.key,values.join(","));}if(after)params.set("after",after);
      busy=true;cursor=null;results.replaceChildren();sync();state.textContent="Élő adások lekérdezése…";
      try{
        const data=await api("/api/integrations/twitch/discovery?"+params);if(!section.isConnected)return;
        if(!Array.isArray(data?.items)||data.items.length>200||data.items.some(item=>!item||!/^[A-Za-z0-9_]{1,25}$/.test(item.login)||typeof item.name!=="string"||typeof item.title!=="string"||typeof item.gameName!=="string"||typeof item.language!=="string"||!Number.isSafeInteger(item.viewerCount)||item.viewerCount<0||!Array.isArray(item.tags)||item.tags.some(tag=>typeof tag!=="string")||!Number.isFinite(Date.parse(item.startedAt))))throw new Error("TWITCH_EXTRA_INVALID_RESPONSE");
        const number=new Intl.NumberFormat("hu-HU"),date=new Intl.DateTimeFormat("hu-HU",{dateStyle:"medium",timeStyle:"short"});
        for(const item of data.items){
          const row=element("article","extra-twitch-record");
          row.append(element("strong","",item.name+" · @"+item.login),element("p","",item.title||"Cím nélkül"),element("p","card-help",(item.gameName||"Kategória nélkül")+" · "+item.language+" · "+number.format(item.viewerCount)+" néző"),element("p","card-help","Adás kezdete: "+date.format(new Date(item.startedAt))));
          if(item.tags.length)row.append(element("p","card-help","Címkék: "+item.tags.join(", ")));
          const link=element("a","action","Csatorna megnyitása Twitch-en");link.href="https://www.twitch.tv/"+encodeURIComponent(item.login.toLowerCase());link.target="_blank";link.rel="noopener noreferrer";row.append(link);results.append(row);
        }
        history=history.slice(0,target);history.push(after||null);position=target;
        cursor=typeof data.nextCursor==="string"&&data.nextCursor&&data.nextCursor!==after&&!history.includes(data.nextCursor)?data.nextCursor:null;
        state.textContent=data.items.length?"Lekért lap: "+(position+1)+" · "+number.format(data.items.length)+" élő adás. A határok változhatnak.":cursor?"Üres lap; a Twitch további találatokat jelez.":"Nincs találat a Twitch aktuális válaszában.";
      }catch(cause){state.textContent=extraError(cause);}
      finally{busy=false;sync();}
    }
    form.addEventListener("submit",event=>{event.preventDefault();void load(0,null);});
    previous.addEventListener("click",()=>{if(position>0)void load(position-1,history[position-1]);});
    next.addEventListener("click",()=>{if(cursor&&position<99)void load(position+1,cursor);});sync();
  }
  function renderTwitchBitsLeaderboard(card, granted) {
    const section=element("section","twitch-bits-leaderboard twitch-extra-tools");
    section.append(element("h3","","Bits toplista"),element("p","card-help","A kapcsolt Twitch-csatorna Bits-támogatóinak rangsora. A Twitch saját PST (UTC−08:00) szerinti napjából, hetéből, hónapjából vagy évéből számol. Felhasználóazonosító megadásakor akár a szomszédos helyezettek is megjelenhetnek. Ez nem bevételi kimutatás."));
    const form=element("form","extra-twitch-form"), periodLabel=element("label","","Időszak"),period=element("select");period.setAttribute("aria-label","Időszak");
    for(const [value,title] of [["all","Teljes időszak"],["day","Nap"],["week","Hét"],["month","Hónap"],["year","Év"]]){const option=element("option","",title);option.value=value;period.append(option);}periodLabel.append(period);
    const dateLabel=element("label","","Az időszak egy napja (Twitch PST)"),date=element("input");date.type="date";dateLabel.append(date);
    const countLabel=element("label","","Megjelenítendő helyezések (1–100)"),count=element("input");count.type="number";count.min="1";count.max="100";count.step="1";count.required=true;count.value="20";countLabel.append(count);
    const userLabel=element("label","","Twitch felhasználó ID-ja (opcionális)"),user=element("input");user.type="text";user.inputMode="numeric";user.maxLength=32;user.pattern="[0-9]{1,32}";user.autocomplete="off";userLabel.append(user);
    const permission=element("a","action","Bits olvasási engedély megadása");permission.href=taskPermissionHref(taskById("bits-leaderboard"));
    const submit=element("button","action","Bits toplista betöltése");submit.type="submit";
    const state=element("p","card-help","Válassz időszakot és töltsd be a toplistát.");state.setAttribute("role","status");state.setAttribute("aria-live","polite");
    const results=element("div","extra-twitch-results");form.append(periodLabel,dateLabel,countLabel,userLabel,permission,submit);section.append(form,state,results);card.append(section);
    const allowed=granted.includes("bits:read");let busy=false;
    const valid=()=>/^(?:[1-9]|[1-9]\d|100)$/.test(count.value)&&(user.value===""||/^\d{1,32}$/.test(user.value))&&(period.value==="all"||/^\d{4}-\d{2}-\d{2}$/.test(date.value));
    function sync(){
      dateLabel.hidden=period.value==="all";date.required=period.value!=="all";date.disabled=busy||!allowed||period.value==="all";
      permission.hidden=allowed;for(const input of [period,count,user])input.disabled=busy||!allowed;
      submit.disabled=busy||!allowed||!valid();
      if(!allowed)state.textContent="A Bits rangsor megtekintéséhez a bits:read olvasási scope szükséges.";
    }
    function clear(){results.replaceChildren();state.textContent="A szűrők módosultak. Töltsd be az új toplistát.";sync();}
    period.addEventListener("change",()=>{if(period.value==="all")date.value="";clear();});
    for(const input of [date,count,user])input.addEventListener("input",clear);
    form.addEventListener("submit",async event=>{
      event.preventDefault();if(busy||!allowed||!valid())return;
      const selectedPeriod=period.value,limit=Number(count.value),params=new URLSearchParams({kind:"bits-leaderboard",period:selectedPeriod,count:count.value});
      if(selectedPeriod!=="all")params.set("start",date.value);if(user.value)params.set("userId",user.value);
      busy=true;results.replaceChildren();sync();state.textContent="Bits toplista lekérdezése…";
      try{
        const data=await api("/api/integrations/twitch/discovery?"+params);if(!section.isConnected)return;
        const summary=data?.leaderboard,items=data?.items;
        if(!Array.isArray(items)||items.length>limit||summary?.period!==selectedPeriod||summary.returnedCount!==items.length||items.some(item=>!Number.isSafeInteger(item?.rank)||item.rank<1||!Number.isSafeInteger(item.score)||item.score<0||typeof item.name!=="string"||typeof item.login!=="string"))throw new Error("TWITCH_EXTRA_INVALID_RESPONSE");
        const number=new Intl.NumberFormat("hu-HU");
        if(selectedPeriod==="all"){
          if(summary.windowStart!==null||summary.windowEnd!==null)throw new Error("TWITCH_EXTRA_INVALID_RESPONSE");
        }else{
          const start=new Date(summary.windowStart),end=new Date(summary.windowEnd);
          if(typeof summary.windowStart!=="string"||typeof summary.windowEnd!=="string"||!Number.isFinite(+start)||!Number.isFinite(+end)||start>=end)throw new Error("TWITCH_EXTRA_INVALID_RESPONSE");
          const format=new Intl.DateTimeFormat("hu-HU",{dateStyle:"medium",timeStyle:"short",timeZone:"UTC"});
          results.append(element("p","card-help","Twitch riportablak (UTC): "+format.format(start)+" – "+format.format(end)));
        }
        for(const item of items){const row=element("article","extra-twitch-record");row.append(element("strong","",number.format(item.rank)+". "+item.name),element("p","card-help","@"+item.login+" · "+number.format(item.score)+" Bits"));results.append(row);}
        state.textContent=items.length?"Megjelenített helyezések: "+number.format(items.length)+".":"A Twitch nem adott vissza rangsorolt támogatót ehhez a szűrőhöz.";
      }catch(cause){if(section.isConnected){results.replaceChildren();state.textContent=extraError(cause);}}
      finally{busy=false;sync();}
    });
    sync();
  }

  function renderTwitchChatCatalog(card, granted, source) {
    const section=element("section","twitch-chat-assets twitch-extra-tools");
    section.append(element("h3","","Twitch emote-, jelvény- és chatszínkatalógus"),element("p","card-help","Nyilvános Twitch-adatok önálló lekérdezése. A saját elérhető emote-listához külön olvasási engedély kell. A követői emote-ok csak a Twitch által biztosított jogosultság esetén jelennek meg; a katalógus nem küld üzenetet vagy Bits-et."));
    const choices={"channel-emotes":"Csatorna emote-ok","global-emotes":"Globális emote-ok","user-emotes":"Saját elérhető emote-ok (követői opcióval)","emote-sets":"Emote-készletek","channel-badges":"Csatornajelvények","global-badges":"Globális jelvények","channel-cheermotes":"Csatorna és globális Cheermote-ok","global-cheermotes":"Csak globális Cheermote-ok","chat-colors":"Chatszínek"};
    const form=element("form","extra-twitch-form"),resourceLabel=element("label","","Katalógus"),resource=element("select");resource.setAttribute("aria-label","Katalógus");
    for(const [key,name] of Object.entries(choices)){const option=element("option","",name);option.value=key;resource.append(option);}resourceLabel.append(resource);
    const targetLabel=element("label","","Célcsatorna @felhasználóneve vagy Twitch ID-ja (opcionális)"),target=element("input");target.type="text";target.maxLength=32;target.autocomplete="off";target.spellcheck=false;target.placeholder="@csatorna vagy 12345";targetLabel.append(target);
    const lookup=element("button","action","Célcsatorna azonosítása");lookup.type="button";
    const targetState=element("p","card-help","Üresen a kapcsolt csatornához tartozó nyilvános elemek jelennek meg.");targetState.setAttribute("role","status");
    const idsLabel=element("label"),idsText=element("span","","Emote-készlet ID-k (vesszővel)"),ids=element("input");ids.type="text";ids.maxLength=3600;ids.autocomplete="off";idsLabel.append(idsText,ids);
    const permission=element("a","action","Saját emote-ok olvasási engedélye");permission.href=taskPermissionHref(taskById("user-emotes-catalog"));
    const submit=element("button","action","Katalógus betöltése");submit.type="submit";
    const more=element("button","action","Következő Twitch-oldal");more.type="button";more.hidden=true;
    const state=element("p","card-help","Válassz katalógust a lekérdezéshez.");state.setAttribute("role","status");state.setAttribute("aria-live","polite");
    form.append(resourceLabel,targetLabel,lookup,targetState,idsLabel,permission,submit,more);section.append(form,state);
    const options=element("div","extra-twitch-form"),filterLabel=element("label","","Keresés a lekért oldalon"),filter=element("input");filter.type="search";filter.maxLength=100;filterLabel.append(filter);
    const previewLabel=element("label","","Kép-előnézet (Twitch CDN)"),preview=element("input");preview.type="checkbox";previewLabel.append(preview);
    function selectField(label,values){const outer=element("label","",label),select=element("select");select.setAttribute("aria-label",label);for(const [v,t] of values){const option=element("option","",t);option.value=v;select.append(option);}outer.append(select);return {outer,select};}
    const theme=selectField("Kép háttér",[["dark","Sötét"],["light","Világos"]]),format=selectField("Képformátum",[["static","Statikus"],["animated","Animált"]]),size=selectField("Képméret",[]);
    const localStatus=element("p","card-help","");localStatus.setAttribute("role","status");
    const back=element("button","action","Előző megjelenítési lap");back.type="button";
    const next=element("button","action","Következő megjelenítési lap");next.type="button";
    options.append(filterLabel,previewLabel,theme.outer,format.outer,size.outer,localStatus,back,next);const controls=element("div");controls.append(options);section.append(controls);
    const results=element("div","extra-twitch-results");section.append(results);card.append(section);
    let busy=false,lookupBusy=false,verified=null,items=[],cursor=null,localPage=0,twitchPage=0,loaded=false;
    const isTarget=()=>["channel-emotes","channel-badges","channel-cheermotes","user-emotes"].includes(resource.value);
    const isIds=()=>["emote-sets","chat-colors"].includes(resource.value);
    const isPrivate=()=>resource.value==="user-emotes";
    const allowed=()=>!isPrivate()||granted.includes("user:read:emotes");
    const targetQuery=()=>{const value=target.value.trim();if(/^\d{1,32}$/.test(value))return {kind:"users-by-id",query:value};const login=value.replace(/^@/,"").toLowerCase();return /^[a-z0-9_]{1,25}$/.test(login)?{kind:"users",query:login}:null;};
    const parsedIds=()=>ids.value.trim()===""?[]:ids.value.split(",").map(value=>value.trim());
    const validIds=()=>{const list=parsedIds(),sets=resource.value==="emote-sets";return (!sets||list.length>=1)&&list.length<=(sets?25:100)&&new Set(list).size===list.length&&list.every(value=>(sets?/^[A-Za-z0-9._:-]{1,128}$/:/^\d{1,32}$/).test(value));};
    const eligible=()=>allowed()&&(!isTarget()||!target.value.trim()||!!verified)&&(!isIds()||validIds());
    function sync(){
      targetLabel.hidden=lookup.hidden=targetState.hidden=!isTarget();idsLabel.hidden=!isIds();idsText.textContent=resource.value==="chat-colors"?"Felhasználó ID-k (vesszővel; üresen saját)":"Emote-készlet ID-k (vesszővel; legfeljebb 25)";
      permission.hidden=allowed();resource.disabled=target.disabled=ids.disabled=busy||lookupBusy;lookup.disabled=busy||lookupBusy||!allowed()||!targetQuery();
      submit.disabled=busy||lookupBusy||!eligible();more.hidden=!cursor;more.disabled=busy||lookupBusy||!eligible();
      controls.hidden=!loaded;
      if(!allowed())state.textContent="A saját fiók elérhető emote-listájához user:read:emotes engedély szükséges.";
    }
    function clear(){items=[];cursor=null;localPage=0;twitchPage=0;loaded=false;results.replaceChildren();state.textContent="Változtak a lekérdezési feltételek. Töltsd be a katalógust.";sync();}
    function clearTarget(){verified=null;targetState.textContent=target.value.trim()?"Azonosítsd a célcsatornát a lekérdezés előtt.":isPrivate()?"Üresen nincs extra csatorna-követői emote-kérés.":"Üresen a kapcsolt saját csatorna nyilvános elemei jelennek meg.";clear();}
    resource.addEventListener("change",()=>{target.value="";ids.value="";filter.value="";preview.checked=false;clearTarget();});
    target.addEventListener("input",clearTarget);ids.addEventListener("input",clear);
    lookup.addEventListener("click",async()=>{
      const requested=targetQuery();if(busy||lookupBusy||!requested||!allowed())return;
      lookupBusy=true;verified=null;sync();targetState.textContent="Célcsatorna ellenőrzése…";
      try{
        const data=await extraApi("discovery",requested.kind,requested.query);if(!section.isConnected)return;
        const item=Array.isArray(data?.items)&&data.items.length===1?data.items[0]:null;
        if(!item||typeof item.id!=="string"||!/^\d{1,32}$/.test(item.id)||typeof item.login!=="string"||!/^[a-zA-Z0-9_]{1,25}$/.test(item.login)||typeof item.name!=="string"||
          (requested.kind==="users-by-id"?item.id!==requested.query:item.login.toLowerCase()!==requested.query)){targetState.textContent="Nem található pontos célcsatorna.";return;}
        verified={id:item.id,login:item.login,name:item.name};targetState.textContent="Azonosított csatorna: "+item.name+" · @"+item.login+" · "+item.id;
      }catch(cause){targetState.textContent=extraError(cause);}finally{lookupBusy=false;sync();}
    });
    function updateSize(){
      const kind=resource.value,values=kind.includes("badges")?["1","2","4"]:kind.includes("cheermotes")?["1","1.5","2","3","4"]:["1.0","2.0","3.0"];
      size.select.replaceChildren();for(const value of values){const option=element("option","",value+"×");option.value=value;size.select.append(option);}size.select.value=values.includes("2.0")?"2.0":"2";
      theme.outer.hidden=format.outer.hidden=kind.includes("badges")||kind==="chat-colors";size.outer.hidden=previewLabel.hidden=kind==="chat-colors";
    }
    function safePreview(url,cheer=false){
      if(typeof url!=="string")return null;
      try{const parsed=new URL(url);if(parsed.protocol==="https:"&&!parsed.username&&!parsed.password&&!parsed.port&&!parsed.search&&!parsed.hash&&(parsed.hostname==="static-cdn.jtvnw.net"||(cheer&&parsed.hostname==="d3aqoihi2n8ty8.cloudfront.net"&&parsed.pathname.startsWith("/actions/"))))return parsed.href;}catch{}return null;
    }
    function previewUrl(item){
      if(item.kind==="emote"&&/^[A-Za-z0-9_-]{1,128}$/.test(item.id)&&item.formats.includes(format.select.value)&&item.themes.includes(theme.select.value)&&item.scales.includes(size.select.value))return safePreview("https://static-cdn.jtvnw.net/emoticons/v2/"+item.id+"/"+format.select.value+"/"+theme.select.value+"/"+size.select.value);
      if(item.kind==="badge")return safePreview(item.images?.[size.select.value]);
      if(item.kind==="cheermote")return safePreview(item.images?.[theme.select.value]?.[format.select.value]?.[size.select.value],true);
      return null;
    }
    function draw(){
      if(!loaded)return;
      const needle=searchKey(filter.value.trim()),list=items.filter(item=>!needle||searchKey([item.name,item.id,item.setId,item.emoteSetId,item.emoteType,item.ownerId,item.type,item.login].join(" ")).includes(needle));
      const pageCount=Math.max(1,Math.ceil(list.length/24));localPage=Math.min(localPage,pageCount-1);
      results.replaceChildren();
      for(const item of list.slice(localPage*24,localPage*24+24)){
        const row=element("article","extra-twitch-record");row.append(element("strong","",item.name),element("p","card-help","Azonosító: "+item.id));
        if(item.kind==="emote"){
          row.append(element("p","card-help","Típus: "+(item.emoteType||"globális / nincs megadva")+(item.emoteSetId?" · Készlet: "+item.emoteSetId:"")+(item.ownerId?" · Tulajdonos: "+item.ownerId:"")));
          row.append(element("p","card-help","Formátum: "+item.formats.join(", ")+" · Háttér: "+item.themes.join(", ")+" · Méret: "+item.scales.join(", ")));
        }else if(item.kind==="badge")row.append(element("p","card-help","Készlet: "+item.setId),element("p","",item.description));
        else if(item.kind==="cheermote")row.append(element("p","card-help",item.minBits+" Bits · "+item.type+" · "+(item.canCheer?"Használható":"Nem használható")+(item.showInBitsCard?" · Bits-kártyán megjelenik":"")+(item.isCharitable?" · Jótékonysági":"")));
        else if(item.kind==="color")row.append(element("p","card-help","@"+item.login+" · "+(item.color||"Nincs beállított chatszín")));
        if(preview.checked&&item.kind!=="color"){
          const url=previewUrl(item);if(url){const img=element("img");img.src=url;img.alt=item.name;img.loading="lazy";img.referrerPolicy="no-referrer";img.width=56;img.height=56;row.append(img);}
          else row.append(element("p","card-help","A kiválasztott képváltozat nem elérhető."));
        }results.append(row);
      }
      localStatus.textContent=list.length?(localPage+1)+". / "+pageCount+" megjelenítési lap · "+list.length+" találat a lekért Twitch-oldalon.":"Nincs találat a lekért Twitch-oldalon.";
      back.hidden=localPage===0;next.hidden=localPage+1>=pageCount;
    }
    filter.addEventListener("input",()=>{localPage=0;draw();});
    for(const input of [preview,theme.select,format.select,size.select])input.addEventListener("change",draw);
    back.addEventListener("click",()=>{if(localPage>0){localPage--;draw();}});next.addEventListener("click",()=>{localPage++;draw();});
    async function load(nextPage){
      if(busy||lookupBusy||!eligible()||(nextPage&&!cursor))return;
      const selected=resource.value,params=new URLSearchParams({kind:"chat-catalog",resource:selected});
      if(isTarget()&&verified)params.set("target",verified.id);
      if(isIds()&&parsedIds().length)params.set("ids",parsedIds().join(","));
      if(nextPage)params.set("after",cursor);
      const previousCursor=cursor;busy=true;loaded=false;cursor=null;items=[];results.replaceChildren();sync();state.textContent="Twitch katalógus lekérdezése…";
      try{
        const data=await api("/api/integrations/twitch/discovery?"+params);if(!section.isConnected)return;
        const expectedTarget=isTarget()?(verified?.id||(isPrivate()?null:source?.id)):null;
        if(data?.resource!==selected||(expectedTarget!==undefined&&data.targetId!==expectedTarget)||!Array.isArray(data.items)||data.items.length>4096||data.items.some(item=>!item||typeof item.id!=="string"||typeof item.name!=="string"||!["emote","badge","cheermote","color"].includes(item.kind)||(item.kind==="emote"&&(!Array.isArray(item.formats)||!Array.isArray(item.themes)||!Array.isArray(item.scales)))))throw new Error("TWITCH_EXTRA_INVALID_RESPONSE");
        items=data.items;cursor=selected==="user-emotes"&&typeof data.nextCursor==="string"&&data.nextCursor!==previousCursor&&data.nextCursor?data.nextCursor:null;localPage=0;twitchPage=nextPage?twitchPage+1:1;
        if(!nextPage){filter.value="";preview.checked=false;updateSize();}
        loaded=true;state.textContent="Lekért Twitch-oldal: "+twitchPage+" · "+items.length+" elem. A képek csak külön előnézet-kérésre töltődnek.";draw();
      }catch(cause){state.textContent=extraError(cause);}finally{busy=false;sync();}
    }
    form.addEventListener("submit",event=>{event.preventDefault();void load(false);});more.addEventListener("click",()=>void load(true));sync();updateSize();
  }
  function renderTwitchPublicCatalog(card) {
    const section=element("section","twitch-public-catalog twitch-extra-tools");
    section.append(element("h3","","Twitch nyilvános csatorna-, játék- és csapatkatalógus"),element("p","card-help","Nyilvános Twitch-adatok kézi keresése, új jogosultság és módosítás nélkül. A csatorna adatai az utolsó adást is jelölhetik; nem igazolnak élő státuszt."));
    const form=element("form","extra-twitch-form"),select=element("select"),selection=element("label","","Katalógus");select.setAttribute("aria-label","Katalógus");selection.append(select);
    const choices={channels:"Csatorna részletes adatai",users:"Twitch-felhasználók pontos keresése",games:"Játék / kategória pontos keresése","top-games":"Legnépszerűbb kategóriák","search-categories":"Kategóriakeresés","search-channels":"Csatornakeresés",team:"Twitch-csapat és tagjai","channel-teams":"Csatorna csapatai"};
    for(const [key,title] of Object.entries(choices)){const option=element("option","",title);option.value=key;select.append(option);}
    const inputs=element("div","extra-twitch-inputs"),fields={};
    const field=(key,label,type,placeholder,max,resources)=>{const wrapper=element("label","",label),control=element(type==="textarea"?"textarea":"input");if(type!=="textarea")control.type=type;if(placeholder)control.placeholder=placeholder;if(max)control.maxLength=max;wrapper.append(control);inputs.append(wrapper);fields[key]={wrapper,control,resources};return control;};
    field("ids","Twitch ID-k vesszővel elválasztva (max. 100)","text","123, 456",3600,["channels","games","users"]);
    field("logins","Twitch loginnevek vesszővel elválasztva","text","sanci9517, twitch",2700,["users"]);
    field("igdbIds","IGDB játékazonosítók vesszővel elválasztva","text","1905, 987",3600,["games"]);
    field("names","Pontos játék- vagy kategórianevek (soronként egy)","textarea","Fortnite\nJust Chatting",4096,["games"]);
    field("query","Keresőkifejezés","text","Pl. Fortnite",256,["search-categories","search-channels"]);
    field("target","Twitch csapat- vagy csatornaazonosító","text","123456",32,["team","channel-teams"]);
    field("teamName","Csapat URL-neve (a csapatazonosító helyett)","text","livecoders",100,["team"]);
    const first=field("first","Találatok száma Twitch-oldalanként (1–100)","number","20",null,["top-games","search-categories","search-channels"]);first.min="1";first.max="100";first.step="1";first.value="20";
    const live=field("liveOnly","Csak élő csatornák","checkbox","",null,["search-channels"]);
    const submit=element("button","action","Katalógus betöltése");submit.type="submit";
    const next=element("button","action","Következő Twitch-oldal");next.type="button";next.hidden=true;
    const previews=element("label","","Képek betöltése a Twitch CDN-ről "),preview=element("input");preview.type="checkbox";previews.append(preview);
    const help=element("p","card-help","");const state=element("p","card-help","Válassz lekérdezést.");state.setAttribute("role","status");state.setAttribute("aria-live","polite");
    const results=element("div","extra-twitch-results"),local=element("div","extra-twitch-inputs"),previous=element("button","action","Előző találatok"),more=element("button","action","További találatok"),indicator=element("span","card-help");previous.type=more.type="button";local.append(previous,indicator,more);local.hidden=true;
    form.append(selection,inputs,help,submit,next);section.append(form,state,previews,results,local);card.append(section);
    let rows=[],offset=0,cursor=null,pending=false,lastSignature="";
    const params=()=>{const p=new URLSearchParams({kind:"public-catalog",resource:select.value});for(const [key,{control,resources}] of Object.entries(fields)){if(!resources.includes(select.value))continue;if(control.type==="checkbox"){p.set(key,String(control.checked));continue;}const value=control.value.trim();if(value)p.set(key,key==="names"?value.split(/\r?\n/u).map(x=>x.trim()).filter(Boolean).join("\n"):value);}return p;};
    function sync(){const resource=select.value;select.disabled=pending;submit.disabled=pending;next.disabled=pending;for(const {wrapper,control,resources} of Object.values(fields)){wrapper.hidden=!resources.includes(resource);control.disabled=pending||wrapper.hidden;}
      help.textContent=resource==="channels"?"Ha üresen hagyod az ID-kat, a saját kapcsolt csatornádat olvassuk be.":resource==="users"?"Add meg a pontos loginnevet vagy ID-t; együtt legfeljebb 100. E-mail és egyéb privát adatok nem jelennek meg.":resource==="games"?"A három mező összesen legfeljebb 100 külön azonosítót vagy nevet tartalmazhat.":resource==="team"?"Pontosan az egyik azonosítót vagy URL-nevet add meg; a listában a csapattagok is megjelennek.":resource==="channel-teams"?"Üres azonosítóval a saját csatornád csapatait olvasod be.":"A következő Twitch-oldal csak külön kattintásra töltődik be.";}
    function render(){results.replaceChildren();for(const item of rows.slice(offset,offset+20)){const a=element("article","extra-twitch-record"),{imageUrl,...metadata}=item;extraValue(a,metadata);if(preview.checked&&typeof imageUrl==="string"){try{const u=new URL(imageUrl);if(u.protocol==="https:"&&u.hostname==="static-cdn.jtvnw.net"&&!u.port&&!u.username&&!u.password&&!u.search&&!u.hash){const img=element("img","extra-twitch-image");img.src=u.href;img.alt="Twitch katalóguskép";img.loading="lazy";img.referrerPolicy="no-referrer";a.append(img);}}catch{}}results.append(a);}local.hidden=rows.length<=20;previous.disabled=offset===0;more.disabled=offset+20>=rows.length;indicator.textContent=rows.length?`${offset+1}–${Math.min(offset+20,rows.length)} / ${rows.length}`:"";}
    function reset(){rows=[];offset=0;cursor=null;lastSignature="";next.hidden=true;render();state.textContent="Lekérdezésre vár.";sync();}
    async function load(appendCursor){if(pending)return;const p=params(),signature=p.toString(),resource=select.value;if(appendCursor){if(!cursor||signature!==lastSignature)return;p.set("after",cursor);}pending=true;sync();state.textContent="Lekérdezés folyamatban…";try{const data=await api("/api/integrations/twitch/discovery?"+p);if(!section.isConnected)return;if(data?.resource!==resource||!Array.isArray(data.items)||data.items.length>4096||data.items.some(item=>!item||typeof item!=="object"||Array.isArray(item))||!(data.nextCursor===null||typeof data.nextCursor==="string"))throw new Error("TWITCH_EXTRA_INVALID_RESPONSE");rows=data.items;offset=0;cursor=data.nextCursor||null;lastSignature=signature;next.hidden=!cursor;render();state.textContent=rows.length?`${rows.length} találat ezen a Twitch-oldalon.`:"Nincs találat a megadott feltételekkel.";}catch(cause){if(!section.isConnected)return;rows=[];offset=0;cursor=null;next.hidden=true;render();state.textContent=extraError(cause);}finally{pending=false;sync();}}
    select.addEventListener("change",reset);for(const {control} of Object.values(fields))control.addEventListener("input",reset);
    form.addEventListener("submit",event=>{event.preventDefault();void load(false);});next.addEventListener("click",()=>void load(true));preview.addEventListener("change",render);previous.addEventListener("click",()=>{offset=Math.max(0,offset-20);render();});more.addEventListener("click",()=>{if(offset+20<rows.length){offset+=20;render();}});sync();
  }
  function renderTwitchPublicMedia(card) {
    const section=element("section","twitch-public-media twitch-extra-tools");
    section.append(element("h3","","Nyilvános Twitch-videók és klipek"),element("p","card-help","Kategória, csatorna vagy tartalomazonosítók alapján kereshető nyilvános Twitch-tartalom. Ez külön, csak olvasási eszköz: más csatorna tartalma nem módosítható és itt nincs letöltési művelet. A játék szerinti videólista legfeljebb 500, a kliplista szűrésenként kb. 1000 találatot fed le."));
    const form=element("form","extra-twitch-form"), fields={};
    function select(key,label,choices){const wrapper=element("label","",label),control=element("select");for(const [v,t] of choices){const option=element("option","",t);option.value=v;control.append(option);}wrapper.append(control);form.append(wrapper);fields[key]={wrapper,control};return control;}
    function input(key,label,type,max){const wrapper=element("label","",label),control=element(type==="textarea"?"textarea":"input");if(type!=="textarea")control.type=type;if(max)control.maxLength=max;wrapper.append(control);form.append(wrapper);fields[key]={wrapper,control};return control;}
    const resource=select("resource","Nyilvános tartalom típusa",[["videos","Videók és VOD-ok"],["clips","Klipek"]]);
    const targetKind=select("targetKind","Keresés módja",[["channel","Csatorna"],["game","Játék / kategória"],["ids","Pontos tartalomazonosítók"]]);
    const target=input("target","Pontos Twitch csatorna- vagy kategóriaazonosító","text",32);target.inputMode="numeric";target.pattern="[0-9]{1,32}";
    const lookupBox=element("div","extra-twitch-record extra-twitch-inputs");
    const lookupLabel=element("label","","Csatornanév (@login) vagy kategórianév"),lookupInput=element("input");lookupInput.type="search";lookupInput.maxLength=80;lookupInput.autocomplete="off";lookupLabel.append(lookupInput);
    const lookupButton=element("button","action","Twitch-azonosító keresése");lookupButton.type="button";
    const lookupStatus=element("p","card-help","Az azonosító keresése külön lépés.");lookupStatus.setAttribute("role","status");
    const matches=element("div","extra-twitch-results");lookupBox.append(lookupLabel,lookupButton,lookupStatus,matches);form.append(lookupBox);
    const ids=input("ids","Pontos tartalomazonosítók, vesszővel vagy új sorral (max. 100)","textarea",12300);ids.rows=3;
    const languages=input("languages","Videó nyelve (pl. hu, en, other; vesszővel)","text",179);
    const type=select("type","Nyilvános videótípus",[["all","Minden videó"],["archive","Archív adások"],["highlight","Kiemelések"],["upload","Feltöltések"]]);
    const period=select("period","Nyilvános videó időszaka",[["all","Minden időszak"],["day","Egy nap"],["week","Egy hét"],["month","Egy hónap"]]);
    const sort=select("sort","Nyilvános videók rendezése",[["time","Legfrissebb"],["views","Legnézettebb"],["trending","Felkapott"]]);
    const featured=select("featured","Nyilvános klipek kiemelése",[["","Minden klip"],["true","Csak kiemelt"],["false","Nem kiemelt"]]);
    const start=input("start","Nyilvános klip kezdődátuma (UTC)","date"),end=input("end","Nyilvános klip záródátuma (UTC)","date");
    start.min=end.min="2011-06-01";start.max=end.max=new Date().toISOString().slice(0,10);
    const first=input("first","Twitch-oldal találatai (1–100)","number");first.min="1";first.max="100";first.step="1";first.value="20";
    const loadButton=element("button","action primary","Nyilvános tartalom betöltése");loadButton.type="submit";
    const prev=element("button","action","Előző Twitch-oldal"),next=element("button","action","Következő Twitch-oldal");prev.type=next.type="button";
    const state=element("p","card-help","Válassz pontos azonosítót vagy keresd meg a Twitch-csatornát/kategóriát.");state.setAttribute("role","status");state.setAttribute("aria-live","polite");
    const previewLabel=element("label","","Képek betöltése a Twitch CDN-ről "),preview=element("input");preview.type="checkbox";previewLabel.append(preview);
    const results=element("div","extra-twitch-results"), local=element("div","extra-twitch-record");
    const localPrev=element("button","action","Előző 20 találat"),localNext=element("button","action","Következő 20 találat"),localState=element("span","card-help");localPrev.type=localNext.type="button";local.append(localPrev,localState,localNext);local.hidden=true;
    form.append(loadButton,prev,next);section.append(form,state,previewLabel,results,local);card.append(section);
    let busy=false,lookupBusy=false,rows=[],offset=0,cursor=null,history=[null],position=0,lastSignature="";
    const exact=()=>targetKind.value==="ids",videos=()=>resource.value==="videos";
    const mediaIds=()=>ids.value.trim().split(/[,\n]/u).map(x=>x.trim()).filter(Boolean);
    const langList=()=>languages.value.trim().split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);
    const validList=(list,pattern,max)=>list.length>0&&list.length<=max&&new Set(list).size===list.length&&list.every(item=>pattern.test(item));
    function valid(){
      if(exact())return validList(mediaIds(),videos()?/^\d{1,32}$/u:/^[A-Za-z0-9_-]{1,120}$/u,100);
      if(!/^\d{1,32}$/u.test(target.value)||!/^(?:[1-9]|[1-9]\d|100)$/u.test(first.value))return false;
      if(videos())return !languages.value.trim()||validList(langList(),/^(?:[a-z]{2}|other)$/u,30);
      return Boolean(start.value)===Boolean(end.value)&&(!start.value||start.value>=start.min&&start.value<=end.value&&end.value<=end.max&&(Date.parse(end.value)-Date.parse(start.value))/86400000<=366);
    }
    function sync(){
      const fixed=exact(),video=videos(),disabled=busy||lookupBusy;
      for(const [key,{wrapper,control}] of Object.entries(fields)){
        wrapper.hidden=key==="target"?fixed:key==="ids"?!fixed:["languages","type","period","sort"].includes(key)?fixed||!video:["featured","start","end"].includes(key)?fixed||video:key==="first"?fixed:false;
        control.disabled=disabled||wrapper.hidden;
      }
      lookupBox.hidden=fixed;lookupInput.disabled=disabled||fixed;lookupButton.disabled=disabled||fixed||lookupInput.value.trim().length<2;
      loadButton.disabled=disabled||!valid();prev.hidden=fixed||position===0;next.hidden=fixed||!cursor;prev.disabled=next.disabled=disabled||!valid();
    }
    function params(){
      const p=new URLSearchParams({kind:"public-media",resource:resource.value,targetKind:targetKind.value});
      if(exact())p.set("ids",mediaIds().join(","));
      else{
        p.set("target",target.value);p.set("first",first.value);
        if(videos()){if(langList().length)p.set("languages",langList().join(","));p.set("type",type.value);p.set("period",period.value);p.set("sort",sort.value);}
        else{if(featured.value)p.set("featured",featured.value);if(start.value){p.set("start",start.value);p.set("end",end.value);}}
      }
      return p;
    }
    function draw(){
      results.replaceChildren();
      for(const item of rows.slice(offset,offset+20)){
        const row=element("article","extra-twitch-record");
        row.append(element("strong","",item.title),element("p","card-help",item.broadcasterName+" · "+item.language+" · "+new Intl.NumberFormat("hu-HU").format(item.viewCount)+" megtekintés"),element("p","card-help",item.durationSeconds+" mp · "+item.createdAt.slice(0,10)+" · ID: "+item.id));
        row.append(element("p","card-help",videos()?({archive:"Archív adás",highlight:"Kiemelés",upload:"Feltöltés",past_premiere:"Korábbi premier",premiere_upload:"Premier feltöltés"})[item.type]||item.type:item.featured?"Kiemelt klip":"Nem kiemelt klip"));
        if(preview.checked&&typeof item.thumbnailUrl==="string"){try{const u=new URL(item.thumbnailUrl);if(u.protocol==="https:"&&["static-cdn.jtvnw.net","clips-media-assets.twitch.tv","clips-media-assets2.twitch.tv"].includes(u.hostname)&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash){const image=element("img","extra-twitch-image");image.src=u.href;image.alt="Twitch tartalom előnézete";image.loading="lazy";image.referrerPolicy="no-referrer";row.prepend(image);}}catch{}}
        const link=element("a","action","Nyilvános tartalom megnyitása Twitchen");link.href=videos()?"https://www.twitch.tv/videos/"+item.id:"https://clips.twitch.tv/"+item.id;link.target="_blank";link.rel="noopener noreferrer";link.referrerPolicy="no-referrer";row.append(link);
        if(!videos()&&typeof item.vodId==="string"&&/^\d{1,32}$/u.test(item.vodId)&&Number.isSafeInteger(item.vodOffset)&&item.vodOffset>=0){const vod=element("a","action","Eredeti nyilvános VOD");vod.href="https://www.twitch.tv/videos/"+item.vodId+"?t="+item.vodOffset+"s";vod.target="_blank";vod.rel="noopener noreferrer";row.append(vod);}
        results.append(row);
      }
      local.hidden=rows.length<=20;localPrev.disabled=offset===0;localNext.disabled=offset+20>=rows.length;localState.textContent=rows.length?(offset+1)+"–"+Math.min(offset+20,rows.length)+" / "+rows.length:"";
    }
    function reset(){rows=[];offset=0;cursor=null;history=[null];position=0;lastSignature="";draw();state.textContent="A szűrők módosultak. Indíts új lekérdezést.";sync();}
    function clearLookup(){matches.replaceChildren();lookupStatus.textContent="Az azonosító keresése külön lépés.";}
    lookupButton.onclick=async()=>{
      if(lookupButton.disabled)return;
      const game=targetKind.value==="game",query=lookupInput.value.trim().replace(/^@/u,""),p=new URLSearchParams({kind:"public-catalog",resource:game?"search-categories":"users"});
      if(game){if(query.length<2||query.length>80)return;p.set("query",query);p.set("first","20");}
      else{
        if(/^\d{1,32}$/u.test(query)&&!lookupInput.value.trim().startsWith("@"))p.set("ids",query);
        else if(/^[A-Za-z0-9_]{1,25}$/u.test(query))p.set("logins",query.toLowerCase());
        else{lookupStatus.textContent="Pontos Twitch loginnevet vagy numerikus ID-t adj meg.";return;}
      }
      lookupBusy=true;sync();matches.replaceChildren();lookupStatus.textContent="Azonosító keresése…";
      try{const data=await api("/api/integrations/twitch/discovery?"+p);if(!section.isConnected)return;if(data?.resource!==p.get("resource")||!Array.isArray(data.items)||data.items.length>20)throw Error("TWITCH_EXTRA_INVALID_RESPONSE");
        for(const item of data.items){if(typeof item?.id!=="string"||!/^\d{1,32}$/u.test(item.id)||typeof item.name!=="string")throw Error("TWITCH_EXTRA_INVALID_RESPONSE");const b=element("button","action",item.name+" (ID: "+item.id+")");b.type="button";b.onclick=()=>{target.value=item.id;reset();lookupStatus.textContent="Kiválasztva: "+item.name;target.focus();};matches.append(b);}
        lookupStatus.textContent=data.items.length?"Válaszd ki a pontos találatot.":"Nincs megfelelő találat.";
      }catch(cause){matches.replaceChildren();lookupStatus.textContent=extraError(cause);}finally{lookupBusy=false;sync();}
    };
    async function load(page,after){
      if(busy||lookupBusy||!valid())return;
      const p=params(),signature=p.toString();
      if(page>0&&signature!==lastSignature)return;
      if(after)p.set("after",after);
      const selectedResource=resource.value,selectedTarget=targetKind.value;
      busy=true;rows=[];offset=0;draw();sync();state.textContent="Nyilvános tartalmak lekérdezése…";
      try{
        const data=await api("/api/integrations/twitch/discovery?"+p);if(!section.isConnected)return;
        const expectedIds=exact()?mediaIds():[], limit=exact()?expectedIds.length:Number(first.value),idPattern=videos()?/^\d{1,32}$/u:/^[A-Za-z0-9_-]{1,120}$/u;
        if(data?.resource!==selectedResource||data.targetKind!==selectedTarget||data.target!==(exact()?null:target.value)||!Array.isArray(data.items)||data.items.length>limit||new Set(data.items.map(item=>item?.id)).size!==data.items.length||data.items.some(item=>!item||typeof item.id!=="string"||!idPattern.test(item.id)||exact()&&!expectedIds.includes(item.id)||typeof item.broadcasterId!=="string"||!/^\d{1,32}$/u.test(item.broadcasterId)||selectedTarget==="channel"&&item.broadcasterId!==target.value||!videos()&&selectedTarget==="game"&&item.gameId!==target.value||typeof item.title!=="string"||typeof item.broadcasterName!=="string"||!Number.isSafeInteger(item.viewCount)||item.viewCount<0||typeof item.durationSeconds!=="number"||!Number.isFinite(item.durationSeconds)||typeof item.createdAt!=="string"||!Number.isFinite(Date.parse(item.createdAt))||typeof item.language!=="string"||videos()&&!["archive","highlight","upload","past_premiere","premiere_upload"].includes(item.type)||!videos()&&typeof item.featured!=="boolean")||!(data.nextCursor===null||typeof data.nextCursor==="string"&&data.nextCursor.length<=4096)||exact()&&data.nextCursor!==null)throw Error("TWITCH_EXTRA_INVALID_RESPONSE");
        rows=data.items;position=page;lastSignature=signature;if(page===0)history=[null];else history[page]=after;
        cursor=typeof data.nextCursor==="string"&&data.nextCursor&&page<99&&!history.slice(0,page+1).includes(data.nextCursor)?data.nextCursor:null;history=history.slice(0,page+1);draw();
        state.textContent=exact()?rows.length+"/"+expectedIds.length+" elérhető nyilvános tartalom. A hiányzó találatok nem igazolják a törlést.":rows.length?(page+1)+". Twitch-oldal · "+rows.length+" találat.":cursor?"Üres Twitch-oldal; van következő oldal.":"Nincs találat a megadott szűrőkkel.";
      }catch(cause){rows=[];cursor=null;history=[null];position=0;draw();state.textContent=extraError(cause);}finally{busy=false;sync();}
    }
    targetKind.onchange=()=>{target.value="";ids.value="";lookupInput.value="";clearLookup();reset();};
    resource.onchange=()=>{ids.value="";reset();};
    for(const input of [target,ids,languages,type,period,sort,featured,start,end,first])input.addEventListener("input",reset);
    lookupInput.addEventListener("input",()=>{clearLookup();sync();});
    form.onsubmit=event=>{event.preventDefault();void load(0,null);};prev.onclick=()=>{if(position>0)void load(position-1,history[position-1]);};next.onclick=()=>{if(cursor&&position<99)void load(position+1,cursor);};
    preview.onchange=draw;localPrev.onclick=()=>{offset=Math.max(0,offset-20);draw();};localNext.onclick=()=>{if(offset+20<rows.length){offset+=20;draw();}};sync();
  }
  function renderTwitchExtraTools(card, granted, source) {
    renderTwitchContentLibrary(card, granted);
    renderTwitchPublicMedia(card);
    renderTwitchLiveDirectory(card, source);
    renderTwitchPublicCatalog(card);
    renderTwitchAudience(card, granted);
    renderTwitchBitsLeaderboard(card, granted);
    if(typeof window.mountTwitchPowerUpManagement==="function"){const host=element("section","twitch-power-up-management twitch-insights");card.append(host);window.mountTwitchPowerUpManagement(host,{enabled:true,initialScope:granted.includes("channel:manage:power_ups"),initialAccountId:verifiedNativeSource(source)});}
    renderTwitchDeveloperAnalytics(card, granted);
    const readablePins = ["moderator:read:chat_messages","moderator:manage:chat_messages"];
    const message = {key:"messageId",label:"Twitch üzenetazonosító"};
    const duration = {key:"durationSeconds",label:"Rögzítés időtartama (mp; üres = adás végéig)",number:true,min:30,max:1800,optional:true};
    const target = {key:"targetBroadcasterId",channelTarget:true}; const user = {key:"userId",label:"Twitch felhasználó ID-ja",maxLength:32};
    extraReadSection(card,"twitch-chat-extra-read","Rögzített üzenet és Shared Chat", "chat-actions",[
      {kind:"pinned",label:"Aktuális kiemelt üzenet",scopes:readablePins},{kind:"shared-session",label:"Shared Chat munkamenet"}
    ],granted);
    extraWriteSection(card,"twitch-chat-extra-write","Chatműveletek", "chat-actions",[
      {action:"pin",label:"Üzenet rögzítése",scope:readablePins[1],fields:[message,duration]}, {action:"update-pin",label:"Rögzítés idejének módosítása",scope:readablePins[1],fields:[message,duration]},
      {action:"unpin",label:"Rögzítés feloldása",scope:readablePins[1],fields:[message]}, {action:"delete-message",label:"Egy chatüzenet törlése",scope:readablePins[1],fields:[message]},
      {action:"clear-chat",label:"TELJES CHAT ÜRÍTÉSE",scope:readablePins[1],note:"Az összes törölhető chatüzenetet eltávolítja. A megerősítéshez írd be: CHAT TÖRLÉSE",fields:[{key:"confirmation",label:"Írd be pontosan: CHAT TÖRLÉSE",maxLength:20}]},
      {action:"shoutout",label:"Shoutout küldése",scope:"moderator:manage:shoutouts",note:"A saját csatornának élőben kell lennie. A Twitch 2 percenként, ugyanannak a célcsatornának 60 percenként enged új shoutoutot.",fields:[target]}
    ],granted,source);
    extraReadSection(card,"twitch-moderation-extra-read","Moderált csatornák", "moderation-extra",[{kind:"moderated-channels",label:"Moderált csatornák",scopes:["user:read:moderated_channels"]}],granted);
    extraWriteSection(card,"twitch-moderation-extra-write","AutoMod-próba és gyanús felhasználók", "moderation-extra",[
      {action:"check-automod",label:"AutoMod szöveg kipróbálása",scope:"moderation:read",simulate:true,note:"Csak szimuláció: a szöveg nem jelenik meg a chatben.",fields:[{key:"message",label:"Próbaszöveg",multiline:true,maxLength:500}]},
      {action:"suspicious-status",label:"Gyanús felhasználó állapota",scope:"moderator:manage:suspicious_users",fields:[user,{key:"status",label:"Twitch állapot",options:[["ACTIVE_MONITORING","Megfigyelés"],["RESTRICTED","Korlátozás"],["NO_TREATMENT","Feloldás"]]}]}
    ],granted,source);
    renderTwitchChatCatalog(card,granted,source);
    extraReadSection(card,"twitch-discovery","Csatornák, játékok, csapatok és közösségi adatok", "discovery",[
      {kind:"search-channels",label:"Csatornakeresés",query:"Csatornanév"},{kind:"top-games",label:"Legnézettebb játékok"},{kind:"games",label:"Játékadatok",query:"Játékazonosító"},
      {kind:"channel-teams",label:"Saját Twitch-csapatok"},{kind:"team",label:"Twitch-csapat",query:"Csapatazonosító"},{kind:"channel-editors",label:"Csatornaszerkesztők",scopes:["channel:read:editors"]},
      {kind:"followed-channels",label:"Követett csatornák",scopes:["user:read:follows"]},{kind:"followed-streams",label:"Követett élő adások",scopes:["user:read:follows"]},
      {kind:"charity",label:"Jótékonysági kampány",scopes:["channel:read:charity"]},{kind:"charity-donations",label:"Jótékonysági adományok",scopes:["channel:read:charity"]},
      {kind:"hype-train",label:"Hype Train állapot",scopes:["channel:read:hype_train"]},
      {kind:"custom-power-ups",label:"Egyéni Power-up (béta)",scopes:["bits:read","channel:manage:power_ups"]},
      {kind:"streams",label:"Élő adás keresése",query:"Twitch felhasználónév (üres = saját)",queryOptional:true},{kind:"users",label:"Nyilvános Twitch-profil keresése",query:"Felhasználónév"},
      {kind:"check-subscription",label:"Saját előfizetés ellenőrzése",query:"Célcsatorna Twitch ID-ja",scopes:["user:read:subscriptions"]},
      {kind:"content-labels",label:"Tartalombesorolási címkék"},{kind:"released-extension",label:"Kiadott Twitch Extension adatai",query:"Extension ID"},{kind:"extension-live-channels",label:"Extensiont használó élő csatornák",query:"Extension ID"}
    ],granted);
    extraReadSection(card,"twitch-account-extra-read","Markerek, klipletöltések, blokkolt felhasználók", "account-tools",[
      {kind:"markers",label:"Adásmarkerek",query:"Saját videóazonosító (opcionális)",queryOptional:true,scopes:["channel:manage:broadcast","user:read:broadcast"]}, {kind:"clip-download",label:"Klip letöltési linkje",query:"Klipazonosító",scopes:["channel:manage:clips","editor:manage:clips"]},
      {kind:"clip-download-batch",label:"Több klip letöltési linkje (max. 10)",query:"1–10 klipazonosító, vesszővel elválasztva",scopes:["channel:manage:clips","editor:manage:clips"]},
      {kind:"blocked-users",label:"Blokkolt felhasználók",scopes:["user:manage:blocked_users","user:read:blocked_users"]}, {kind:"icalendar",label:"Twitch-menetrend exportálása (.ics)"}
    ],granted);
    if(typeof window.mountTwitchAccountBlockManagement==="function"){const host=element("section","twitch-account-block-management");card.append(host);window.mountTwitchAccountBlockManagement(host,{enabled:true,initialScope:granted.includes("user:manage:blocked_users"),initialAccountId:verifiedNativeSource(source)});}
    if(typeof window.mountTwitchVodDeleteManagement==="function"){const host=element("section","twitch-vod-delete-management");card.append(host);window.mountTwitchVodDeleteManagement(host,{enabled:true,initialScope:granted.includes("channel:manage:videos"),initialAccountId:verifiedNativeSource(source)});}
    extraWriteSection(card,"twitch-account-extra-write","Fiók és csatornaműveletek", "account-tools",[
      {action:"chat-color",label:"Saját chatszín módosítása",scope:"user:manage:chat_color",fields:[{key:"color",label:"Twitch színnév vagy #RRGGBB",maxLength:32}]},
      {action:"update-description",label:"Saját profil leírása",scope:"user:edit",fields:[{key:"description",label:"Új leírás (üres = törlés)",maxLength:300,optional:true,includeEmpty:true}]},
      {action:"start-raid",label:"Raid indítása",scope:"channel:manage:raids",note:"A célcsatorna nyilvános élő állapota csak tájékoztató jellegű; a Twitch ellenőrzi, fogadhat-e raidet. A kérés a Twitch felületén elindítja a 90 másodperces visszaszámlálást.",fields:[target]},{action:"cancel-raid",label:"Függő raid megszakítása",scope:"channel:manage:raids",note:"Csak a még függőben lévő Twitch-raidet szakítja meg; a már lezajlott raidet nem vonja vissza."}
    ],granted,source);
    const policyScope = ["channel:manage:broadcast","user:edit:broadcast"];
    const bool = (key,label,optional=false) => ({key,label,boolean:true,optional,options:[...(optional?[["","Változatlan"]]:[]),["true","Igen"],["false","Nem"]]});
    const number = (key,label,min,max,optional=false) => ({key,label,number:true,min,max,optional});
    extraReadSection(card,"twitch-channel-policy-read","Csatorna nyelve, késleltetése és tartalombesorolása","channel-policy",[{kind:"settings",label:"Jelenlegi beállítások"}],granted);
    extraWriteSection(card,"twitch-channel-policy-write","Csatorna speciális beállításai","channel-policy",[
      {action:"set-language",label:"Adás nyelve",scope:policyScope,fields:[{key:"language",label:"Kétbetűs nyelvkód vagy other",maxLength:5}]},
      {action:"set-delay",label:"Adáskésleltetés (csak Partner)",scope:policyScope,fields:[number("delaySeconds","Késleltetés (másodperc)",0,900)]},
      {action:"set-label",label:"Tartalombesorolási címke",scope:policyScope,note:"Mindig a tényleges tartalomnak megfelelő címkézést válaszd. A MatureGame címkét a Twitch állítja.",fields:[{key:"labelId",label:"Címke",options:[["DebatedSocialIssuesAndPolitics","Vitatott társadalmi és politikai témák"],["DrugsIntoxication","Drogok és intoxikáció"],["SexualThemes","Szexuális témák"],["ViolentGraphic","Grafikus erőszak"],["Gambling","Szerencsejáték"],["ProfanityVulgarity","Trágár beszéd"]]},bool("enabled","Címke aktív")]},
      {action:"set-branded-content",label:"Márkázott tartalom jelölése",scope:policyScope,note:"Csak a valós szponzorált tartalomnak megfelelően állítsd be.",fields:[bool("enabled","Márkázott tartalom")]}
    ],granted,source);
    const guestScope="channel:manage:guest_star", guestRead=["channel:read:guest_star",guestScope];
    const session={key:"sessionId",label:"Aktív vendégstream munkamenet azonosítója",maxLength:128}, guest={key:"guestId",label:"Vendég Twitch ID-ja",maxLength:32}, slot={key:"slotId",label:"Slot azonosító",maxLength:32};
    extraReadSection(card,"twitch-guest-star-read","Stream Together / Guest Star (béta)","guest-star",[
      {kind:"get-settings",label:"Vendégstream beállításai",scopes:guestRead},{kind:"get-session",label:"Aktív munkamenet",scopes:guestRead},{kind:"get-invites",label:"Függő meghívások",query:"Aktív munkamenet azonosítója",scopes:guestRead}
    ],granted);
    extraWriteSection(card,"twitch-guest-star-write","Vendégstream kezelése (béta)","guest-star",[
      {action:"update-settings",label:"Vendégstream beállításainak módosítása",scope:guestScope,fields:[bool("isModeratorSendLiveEnabled","Moderátor élőbe kapcsolhat",true),number("slotCount","Slotok száma",1,6,true),bool("isBrowserSourceAudioEnabled","Böngészőforrás hangja",true),{key:"groupLayout",label:"Elrendezés",optional:true,options:[["","Változatlan"],["TILED","Rács"],["SCREENSHARE","Képernyőmegosztás"]]}, {key:"regenerateBrowserSources",label:"OBS-forráskulcsok újragenerálása (régi források érvénytelenek lesznek)",optional:true,boolean:true,options:[["","Nem változik"],["true","Újragenerálás"]]}]},
      {action:"create-session",label:"Vendégstream indítása",scope:guestScope},{action:"end-session",label:"Vendégstream befejezése",scope:guestScope,fields:[session]},
      {action:"send-invite",label:"Vendég meghívása",scope:guestScope,fields:[session,guest]},{action:"delete-invite",label:"Meghívás visszavonása",scope:guestScope,fields:[session,guest]},
      {action:"assign-slot",label:"Vendég slothoz rendelése",scope:guestScope,fields:[session,guest,slot]},
      {action:"move-slot",label:"Vendég áthelyezése",scope:guestScope,fields:[session,{key:"sourceSlotId",label:"Forrás slot",maxLength:32},{key:"destinationSlotId",label:"Cél slot",maxLength:32}]},
      {action:"delete-slot",label:"Vendég eltávolítása a slotból",scope:guestScope,fields:[session,guest,slot,bool("shouldReinviteGuest","Vendég újrameghívása",true)]},
      {action:"update-slot-settings",label:"Vendég hangja, videója és élő állapota",scope:guestScope,fields:[session,slot,bool("isAudioEnabled","Hang engedélyezése",true),bool("isVideoEnabled","Videó engedélyezése",true),bool("isLive","Élőbe kapcsolás",true)]}
    ],granted,source);
    const extensionScopes=["channel:manage:extensions","user:edit:broadcast"], extensionRead=[...extensionScopes,"user:read:broadcast"];
    if(typeof window.mountTwitchAuthorizationDiagnostic==="function"){const host=element("section","twitch-authorization-diagnostic");card.append(host);window.mountTwitchAuthorizationDiagnostic(host,{enabled:true,initialAccountId:verifiedNativeSource(source)});}
    extraReadSection(card,"twitch-user-extra-read","Twitch Extensionök","user-extras",[
      {kind:"installed-extensions",label:"Telepített Extensionök",scopes:extensionRead},{kind:"active-extensions",label:"Aktív Extension-slotok"}
    ],granted);
    const extFields=[{key:"kind",label:"Extension típusa",options:[["panel","Panel"],["overlay","Overlay"],["component","Component"]]},number("slot","Slot száma",1,3),{key:"expectedId",label:"Jelenleg aktív Extension ID-ja",maxLength:128},{key:"expectedVersion",label:"Jelenlegi verzió",maxLength:32},number("x","Component X pozíció (csak component)",0,2147483647,true),number("y","Component Y pozíció (csak component)",0,2147483647,true)];
    const extensionRequest = (p) => ({action:"update-extension",update:{kind:p.kind,slot:p.slot,expected:{id:p.expectedId,version:p.expectedVersion,...(p.kind==="component"?{x:p.x,y:p.y}:{})},operation:p.action==="deactivate-extension"?{type:"deactivate"}:{type:"replace",id:p.newId,version:p.newVersion}}});
    extraWriteSection(card,"twitch-user-extra-write","Aktív Extension-slot kezelése","user-extras",[
      {action:"deactivate-extension",label:"Aktív Extension kikapcsolása",scope:extensionScopes,note:"Előbb olvasd be az aktív slotokat, majd add meg az aktuális azonosítót és verziót.",fields:extFields,transform:extensionRequest},
      {action:"replace-extension",label:"Aktív Extension cseréje telepítettre",scope:extensionScopes,note:"Előbb listázd az aktív és telepített Extensionöket. A rendszer ellenőrzi a meglévő slotot és az új Extension jogosultságát.",fields:[...extFields,{key:"newId",label:"Telepített új Extension ID-ja",maxLength:128},{key:"newVersion",label:"Új Extension verziója",maxLength:32}],transform:extensionRequest}
    ],granted,source);
    if(typeof window.mountTwitchWhisperManagement==="function"){const host=element("section","twitch-whisper-write");card.append(host);window.mountTwitchWhisperManagement(host,{enabled:true,initialScope:granted.includes("user:manage:whispers"),initialAccountId:verifiedNativeSource(source)});}

  }

  function renderTwitchChatSettings(card, canRead, canManage, source) {
    const sourceId=verifiedNativeSource(source);canManage=canManage&&!!sourceId;
    const section = element("section", "twitch-chat-settings");
    section.setAttribute("aria-labelledby", "twitch-chat-settings-title");
    const heading = element("h3", "", "Twitch-chatbeállítások");
    heading.id = "twitch-chat-settings-title";
    const statusText = element("p", "chat-settings-status", "A Twitch chatbeállításai még nincsenek lekérve.");
    statusText.setAttribute("role", "status");
    statusText.setAttribute("aria-live", "polite");
    section.append(heading, statusText);
    if (!canRead) {
      statusText.textContent = "A megtekintéshez moderator:read:chat_settings vagy moderator:manage:chat_settings jogosultság kell.";
      const reconnect = element("a", "action primary", "Twitch-chatbeállítások engedélyezése");
      reconnect.href = taskPermissionHref(taskById("chat-settings-read"));
      section.append(reconnect);
      card.append(section);
      return;
    }

    const form = element("form", "chat-settings-form");
    const addToggle = (key, label) => {
      const wrapper = element("label", "chat-settings-check");
      const input = element("input");
      input.type = "checkbox"; input.name = key; input.disabled = !canManage;
      wrapper.append(input, element("span", "", label));
      form.append(wrapper);
      return input;
    };
    const addNumber = (key, label, min, max, suffix) => {
      const wrapper = element("label", "chat-settings-field");
      wrapper.append(element("span", "", label));
      const input = element("input");
      input.type = "number"; input.name = key; input.min = String(min); input.max = String(max); input.step = "1"; input.inputMode = "numeric"; input.disabled = !canManage;
      wrapper.append(input, element("span", "card-help", suffix));
      form.append(wrapper);
      return input;
    };
    const emote = addToggle("emoteMode", "Csak emote-ok");
    const follower = addToggle("followerMode", "Csak követők");
    const followerDuration = addNumber("followerModeDuration", "Követés szükséges ideje", 0, 129600, "perc (0 = bármennyi ideje követ)");
    const subscriber = addToggle("subscriberMode", "Csak feliratkozók");
    const slow = addToggle("slowMode", "Lassú mód");
    const slowWait = addNumber("slowModeWaitTime", "Üzenetküldési várakozás", 3, 120, "másodperc");
    const unique = addToggle("uniqueChatMode", "Egyedi üzenetek (ismétlésszűrés)");
    const delay = addToggle("nonModeratorChatDelay", "Nem moderátorok chatkésleltetése");
    const delayDuration = element("label", "chat-settings-field");
    delayDuration.append(element("span", "", "Késleltetés"));
    const delaySelect = element("select"); delaySelect.name = "nonModeratorChatDelayDuration"; delaySelect.disabled = !canManage;
    for (const [value, label] of [["2", "2 másodperc"], ["4", "4 másodperc"], ["6", "6 másodperc"]]) {
      const option = element("option", "", label); option.value = value; delaySelect.append(option);
    }
    delayDuration.append(delaySelect, element("span", "card-help", "A Twitch csak 2, 4 vagy 6 másodpercet enged."));
    form.append(delayDuration);
    const refresh = element("button", "action", "Beállítások frissítése"); refresh.type = "button";
    const save = element("button", "action primary", "Chatbeállítások mentése"); save.type = "submit"; save.disabled = true;
    const actions = element("div", "chat-settings-actions"); actions.append(refresh);
    if (canManage) actions.append(save);
    form.append(actions);
    if (!canManage) form.append(element("p", "card-help", "Ez a kapcsolat csak olvasási jogosultságú; módosításhoz moderator:manage:chat_settings engedélyezése szükséges."));
    section.append(form);
    card.append(section);

    let loaded = false;
    let sourceChanged = false;
    let delayAvailable = false;
    let requestPending = false;
    const setDependentState = () => {
      followerDuration.disabled = !canManage || !follower.checked;
      slowWait.disabled = !canManage || !slow.checked;
      delayDuration.hidden = !delayAvailable || !delay.checked;
      delaySelect.disabled = !canManage || !delay.checked;
    };
    const setForm = (settings) => {
      emote.checked = settings.emoteMode;
      follower.checked = settings.followerMode;
      followerDuration.value = String(settings.followerModeDuration ?? 0);
      subscriber.checked = settings.subscriberMode;
      slow.checked = settings.slowMode;
      slowWait.value = String(settings.slowModeWaitTime ?? 30);
      unique.checked = settings.uniqueChatMode;
      if (settings.nonModeratorChatDelay === null) {
        delayAvailable = false;
        delay.disabled = true; delay.checked = false; delayDuration.hidden = true;
      } else {
        delayAvailable = true;
        delay.disabled = !canManage;
        delay.checked = settings.nonModeratorChatDelay;
        if (settings.nonModeratorChatDelayDuration !== null) delaySelect.value = String(settings.nonModeratorChatDelayDuration);
      }
      loaded = true; save.disabled = !canManage;
      setDependentState();
    };
    const lockChanged = cause => {
      sourceChanged=true;loaded=false;
      for(const field of form.querySelectorAll("input,select")){if(field.type==="checkbox")field.checked=false;else field.value="";field.disabled=true;}
      statusText.textContent=twitchWriteAccessMessage(cause);
    };
    const loadSettings = async () => {
      if (requestPending||sourceChanged) return;
      requestPending = true; refresh.disabled = true; save.disabled = true;
      statusText.textContent = "Twitch-chatbeállítások lekérése…";
      try {
        const result = await api("/api/integrations/twitch/chat-settings");
        setForm(result.settings);
        statusText.textContent = "A beállítások a Twitch Helix API legutóbbi válaszából származnak.";
      } catch (cause) {
        loaded = false;
        if(twitchWriteAccessChanged(cause)){lockChanged(cause);return;}
        statusText.textContent = cause.message === "TWITCH_CHAT_SETTINGS_SCOPE_REQUIRED"
          ? "A Twitch nem adta meg a kért olvasási jogosultságot. Engedélyezd újra a kapcsolatot."
          : "A Twitch chatbeállításai most nem érhetők el. Próbálkozz később; az esetleges mentés eredményét friss lekérdezéssel ellenőrizd.";
      } finally { requestPending = false; refresh.disabled = sourceChanged; }
    };
    for (const input of [follower, slow, delay]) input.addEventListener("change", setDependentState);
    refresh.addEventListener("click", loadSettings);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!canManage || !loaded || sourceChanged || requestPending || !window.confirm(`Mented a Twitch-chat beállításait? (Twitch ID: ${sourceId})`)) return;
      const update = {
        emoteMode: emote.checked, followerMode: follower.checked,
        ...(follower.checked ? { followerModeDuration: Number(followerDuration.value) } : {}),
        subscriberMode: subscriber.checked, slowMode: slow.checked,
        ...(slow.checked ? { slowModeWaitTime: Number(slowWait.value) } : {}),
        uniqueChatMode: unique.checked,
        ...(delay.disabled ? {} : { nonModeratorChatDelay: delay.checked, ...(delay.checked ? { nonModeratorChatDelayDuration: Number(delaySelect.value) } : {}) })
      };
      requestPending = true; refresh.disabled = true; save.disabled = true;
      statusText.textContent = "Twitch-chatbeállítások mentése…";
      try {
        const result = await api("/api/integrations/twitch/chat-settings", { method: "PATCH", headers: { "Origin": location.origin, "Content-Type": "application/json" }, body: JSON.stringify({...update,confirmed:true,expectedBroadcasterId:sourceId}) });
        setForm(result.settings);
        statusText.textContent = "A Twitch visszaigazolta a chatbeállítások mentését.";
      } catch (cause) {
        if(twitchWriteAccessChanged(cause)){lockChanged(cause);}
        else if (cause.message === "TWITCH_CHAT_SETTINGS_RESULT_UNCONFIRMED") {
          statusText.textContent = "A Twitch nem erősítette meg a mentés eredményét. A módosítást ne küldd el újra; frissítsd az állapotot.";
        } else statusText.textContent = "A Twitch elutasította vagy nem tudta végrehajtani a módosítást. Ellenőrizd a jogosultságot, majd kérdezd le újra az aktuális állapotot.";
        loaded = false;
      } finally { requestPending = false; refresh.disabled = sourceChanged; save.disabled = sourceChanged || !loaded || !canManage; }
    });
    setDependentState();
    void loadSettings();
  }

  function renderTwitchSchedule(card, canManageSchedule, source) {
    const sourceId=verifiedNativeSource(source);canManageSchedule=canManageSchedule&&!!sourceId;
    const section = element("section", "twitch-schedule");
    section.setAttribute("aria-labelledby", "twitch-schedule-title");
    const heading = element("h3", "", "Twitch-menetrend kezelése");
    heading.id = "twitch-schedule-title";
    const statusText = element("p", "schedule-status", "Twitch-menetrend betöltése…");
    statusText.setAttribute("role", "status");
    statusText.setAttribute("aria-live", "polite");
    const list = element("div", "schedule-list");
    const loadMore = element("button", "action schedule-more", "További Twitch-menetrend betöltése");
    loadMore.type = "button";
    loadMore.hidden = true;
    section.append(heading, statusText);
    if (!canManageSchedule) {
      statusText.textContent = "A Twitch-menetrend csak olvasható; módosításához channel:manage:schedule engedélyezése szükséges.";
      const reconnect = element("a", "action primary", "Twitch-menetrend engedélyezése");
      reconnect.href = taskPermissionHref(taskById("schedule-write"));
      section.append(reconnect);
    }

    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Budapest";
    const toLocalInput = (date) => {
      const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
      return local.toISOString().slice(0, 16);
    };
    const parseLocalDateTime=value=>{const parsed=new Date(value);return Number.isNaN(parsed.valueOf())||toLocalInput(parsed)!==value?null:parsed;};
    const localDate = (offsetHours) => toLocalInput(new Date(Date.now() + offsetHours * 3_600_000));
    const zoneNote = element("p", "card-help", `Az időpontok a böngésző időzónájában jelennek meg: ${timezone}.`);
    const reload = element("button", "action", "Twitch-menetrend frissítése");
    reload.type = "button";
    const createForm = element("div", "schedule-composer");
    createForm.hidden = !canManageSchedule;
    createForm.setAttribute("aria-label", "Új Twitch-menetrend elem");
    const startLabel = element("label", "broadcast-label", "Kezdés dátuma és ideje");
    const start = element("input", "broadcast-title");
    start.type = "datetime-local"; start.required = true; start.value = localDate(24);
    start.setAttribute("aria-label", "Menetrend kezdési időpontja"); startLabel.append(start);
    const durationLabel = element("label", "broadcast-label", "Időtartam percben (30–1380)");
    const duration = element("input", "broadcast-title");
    duration.type = "number"; duration.min = "30"; duration.max = "1380"; duration.step = "1"; duration.value = "120";
    duration.setAttribute("aria-label", "Menetrend időtartama percben"); durationLabel.append(duration);
    const titleLabel = element("label", "broadcast-label", "Adás címe (opcionális)");
    const titleInput = element("input", "broadcast-title");
    titleInput.type = "text"; titleInput.maxLength = 140; titleInput.autocomplete = "off";
    titleInput.setAttribute("aria-label", "Menetrend adáscíme"); titleLabel.append(titleInput);
    const categoryLabel = element("label", "broadcast-label", "Twitch-kategória azonosítója (opcionális)");
    const categoryInput = element("input", "broadcast-title");
    categoryInput.type = "text"; categoryInput.inputMode = "numeric"; categoryInput.maxLength = 32; categoryInput.pattern = "[0-9]{1,32}";
    categoryInput.setAttribute("aria-label", "Menetrend Twitch-kategória azonosítója"); categoryLabel.append(categoryInput);
    const categorySearchLabel = element("label", "broadcast-label", "Kategória neve a Twitch-keresőben");
    const categorySearch = element("input", "broadcast-title"); categorySearch.type = "search"; categorySearch.maxLength = 80; categorySearch.setAttribute("aria-label", "Menetrend kategóriakeresés"); categorySearchLabel.append(categorySearch);
    const categorySearchButton = element("button", "action", "Twitch-kategóriák keresése"); categorySearchButton.type = "button";
    const categoryMatchesLabel = element("label", "broadcast-label", "Keresési találat kiválasztása");
    const categoryMatches = element("select", "broadcast-title"); categoryMatches.setAttribute("aria-label", "Menetrend kategóriatalálatok");
    categoryMatches.append(element("option", "", "Válassz kategóriát")); categoryMatches.firstChild.value = "";
    categoryMatchesLabel.append(categoryMatches);
    const recurringLabel = element("label", "schedule-check");
    const recurring = element("input"); recurring.type = "checkbox"; recurring.setAttribute("aria-label", "Hetente ismétlődő adás");
    recurringLabel.append(recurring, element("span", "", "Hetente ismétlődő adás"));
    const presets=element("div","permission-presets");presets.setAttribute("role","group");presets.setAttribute("aria-label","Adás gyorsbeállítások");
    for(const [name,minutes,weekly] of [["Rövid adás",60,false],["Szokásos adás",120,false],["Hosszú adás",240,false],["Heti adás",120,true]]){
      const button=element("button","action",name+" sablon");button.type="button";button.onclick=()=>{duration.value=String(minutes);recurring.checked=weekly;start.value=localDate(24);titleInput.focus();};presets.append(button);
    }
    const createHelp = element("p", "card-help", "Az ismétlődő elem hetente, ugyanazon a napon és időben jelenik meg. A Twitch egyszeri új adást csak Affiliate vagy Partner csatornán enged létrehozni.");
    const createButton = element("button", "action primary", "Menetrend elem létrehozása"); createButton.type = "button";
    createForm.append(presets,startLabel, durationLabel, titleLabel, categoryLabel, categorySearchLabel, categorySearchButton, categoryMatchesLabel, recurringLabel, createHelp, createButton);

    const vacation = element("div", "schedule-vacation");
    const vacationHeading = element("h4", "", "Távollét / Vacation Mode");
    const vacationState = element("p", "card-help", "A Twitch jelenlegi távolléti állapota betöltés alatt.");
    const vacationDates = element("div", "schedule-vacation-dates");
    const vacationStartLabel = element("label", "broadcast-label", "Távollét kezdete");
    const vacationStart = element("input", "broadcast-title"); vacationStart.type = "datetime-local"; vacationStart.value = localDate(48); vacationStart.setAttribute("aria-label", "Távollét kezdete"); vacationStartLabel.append(vacationStart);
    const vacationEndLabel = element("label", "broadcast-label", "Távollét vége");
    const vacationEnd = element("input", "broadcast-title"); vacationEnd.type = "datetime-local"; vacationEnd.value = localDate(72); vacationEnd.setAttribute("aria-label", "Távollét vége"); vacationEndLabel.append(vacationEnd);
    vacationDates.append(vacationStartLabel, vacationEndLabel);
    const vacationEnable = element("button", "action", "Távollét beállítása"); vacationEnable.type = "button";
    const vacationDisable = element("button", "action danger", "Távollét törlése"); vacationDisable.type = "button"; vacationDisable.hidden = true;
    vacationDates.hidden=!canManageSchedule;vacationEnable.hidden=!canManageSchedule;vacationDisable.hidden=true;
    const vacationPresets=element("div","permission-presets");vacationPresets.hidden=!canManageSchedule;vacationPresets.setAttribute("role","group");vacationPresets.setAttribute("aria-label","Távollét gyorsbeállítások");
    for(const [name,days] of [["3 nap",3],["1 hét",7],["2 hét",14]]){const button=element("button","action",name+" távollét");button.type="button";button.onclick=()=>{const begin=new Date(Date.now()+24*3600000);const finish=new Date(begin);finish.setDate(finish.getDate()+days);vacationStart.value=toLocalInput(begin);vacationEnd.value=toLocalInput(finish);};vacationPresets.append(button);}
    vacation.append(vacationHeading, vacationState, zoneNote.cloneNode(true), vacationPresets,vacationDates, vacationEnable, vacationDisable);

    const filters=element("div","schedule-composer");filters.setAttribute("role","group");filters.setAttribute("aria-label","Menetrend időszakszűrő");
    const fromDate=element("input","broadcast-title");fromDate.type="date";fromDate.setAttribute("aria-label","Menetrend megjelenítése ettől a naptól");
    const filterApply=element("button","action","Időszak megnyitása");filterApply.type="button";
    const filterPresets=element("div","permission-presets");
    for(const [labelText,days] of [["Közelgő adások",null],["Holnaptól",1],["Egy hét múlva",7]]){const btn=element("button","action",labelText);btn.type="button";btn.onclick=()=>{if(days===null)fromDate.value="";else{const date=new Date();date.setDate(date.getDate()+days);fromDate.value=toLocalInput(date).slice(0,10);}void applyFilter();};filterPresets.append(btn);}
    filters.append(element("p","card-help","A Twitch ettől a naptól kezdődő vagy folyamatban lévő adásokat listázza; a további napokat lapozással érheted el."),fromDate,filterApply,filterPresets);
    const lookup=element("details","schedule-composer");lookup.append(element("summary","","Pontos menetrendazonosító keresése"));
    const lookupId=element("input","broadcast-title");lookupId.type="text";lookupId.maxLength=258;lookupId.setAttribute("aria-label","Pontos Twitch-menetrendazonosító");
    const lookupButton=element("button","action","Menetrendazonosító keresése");lookupButton.type="button";
    const lookupResult=element("p","card-help");lookupResult.setAttribute("role","status");lookupResult.setAttribute("aria-live","polite");lookup.append(lookupId,lookupButton,lookupResult);
    let lookupBusy=false;
    lookupButton.onclick=async()=>{if(lookupBusy)return;
      const id=lookupId.value.trim();
      if(!/^[A-Za-z0-9_+/-]{1,256}={0,2}$/.test(id)){lookupResult.textContent="Érvényes Twitch-menetrendazonosító szükséges.";return;}
      lookupBusy=true;lookupButton.disabled=true;lookupResult.textContent="Menetrend elem keresése…";
      try{const response=await api("/api/integrations/twitch/schedule?"+new URLSearchParams({id}));const result=response?.schedule||response;
        if(lookupId.value.trim()!==id){lookupResult.textContent="A keresett azonosító megváltozott; indíts új keresést.";return;}
        if(!Array.isArray(result?.segments)||result.segments.length>1||result.segments.some(segment=>segment.id!==id)||result.cursor!==null)throw new Error("invalid");
        const row=result.segments[0];lookupResult.textContent=row?(row.title||"Cím nélküli Twitch-adás")+" · "+new Intl.DateTimeFormat("hu-HU",{dateStyle:"medium",timeStyle:"short",timeZone:timezone}).format(new Date(row.startAt)):"Nincs találat a kapcsolt csatornában.";
      }catch{lookupResult.textContent="A pontos menetrend elem nem érhető el.";}finally{lookupBusy=false;writeButtons();}
    };
    let activeStart=null,loading=false;
    const scheduleQuery=(cursor)=>{const query=new URLSearchParams();if(activeStart)query.set("start_time",activeStart);if(cursor)query.set("cursor",cursor);return query.size?"?"+query:"";};
    async function applyFilter(){if(loading||writing||writeUnknown)return;const value=fromDate.value?new Date(fromDate.value+"T00:00:00"):null;if(value&&Number.isNaN(value.valueOf())){statusText.textContent="Érvénytelen kezdőnap.";return;}activeStart=value?value.toISOString():null;await refreshSchedule();}
    filterApply.onclick=()=>void applyFilter();
    let writing = false;
    let writeUnknown = false, sourceChanged = false;
    let snapshot = { segments: [], vacation: null, hasMore: false, cursor: null };
    const writeButtons = () => {section.querySelectorAll("button:not([data-schedule-reload])").forEach(button => { button.disabled = loading || writing || sourceChanged || writeUnknown || (button===lookupButton&&lookupBusy) || button.dataset.scheduleDisabled === "true"; });reload.disabled=loading||writing||sourceChanged;};
    reload.dataset.scheduleReload = "true";
    const lockChanged = cause=>{
      sourceChanged=true;writeUnknown=true;snapshot={segments:[],vacation:null,hasMore:false,cursor:null};list.replaceChildren();vacationState.textContent="A kapcsolat megváltozott.";statusText.textContent=twitchWriteAccessMessage(cause);
    };
    const explain = (cause) => {
      if(twitchWriteAccessChanged(cause)) return twitchWriteAccessMessage(cause);
      if (cause?.message === "TWITCH_SCHEDULE_RESULT_UNCONFIRMED") return "A Twitch-módosítás eredménye nem igazolható. Nem ismételjük meg automatikusan; töltsd újra a menetrendet, ellenőrizd a Twitch-oldali állapotot, majd csak utána indíts új műveletet.";
      if (cause?.message === "TWITCH_SCHEDULE_FORBIDDEN") return "A Twitch elutasította ezt a műveletet. Egyszeri adáshoz Affiliate vagy Partner jogosultság kell; más műveletnél ellenőrizd a csatornajogosultságot.";
      if (cause?.message === "TWITCH_SCHEDULE_RECURRING_START_IMMUTABLE") return "Ismétlődő adás kezdési ideje nem módosítható. Módosítsd a következő alkalmat vagy hozd létre új ismétlődési szabállyal.";
      if (cause?.message === "TWITCH_SCHEDULE_RECURRING_EDIT_CONFIRM_REQUIRED") return "A teljes ismétlődő sorozat módosítását külön meg kell erősíteni.";
      if (cause?.message === "TWITCH_SCHEDULE_RECURRING_CANCEL_CONFIRM_REQUIRED") return "Az ismétlődő adás következő alkalmának lemondását külön meg kell erősíteni.";
      if (cause?.message === "TWITCH_SCHEDULE_STARTED") return "A már elkezdődött Twitch-adás időpontja nem módosítható.";
      if (cause?.message === "TWITCH_SCHEDULE_SCOPE_REQUIRED") return "A menetrend módosításához engedélyezd újra a channel:manage:schedule hozzáférést.";
      if (cause?.message === "TWITCH_REAUTHORIZATION_REQUIRED") return "A Twitch hozzáférés lejárt vagy újraengedélyezést igényel.";
      if (cause?.message === "TWITCH_SCHEDULE_RATE_LIMITED") return "A Twitch ideiglenesen korlátozta a menetrend műveletet. Próbáld később.";
      if (cause?.message === "TWITCH_SCHEDULE_INVALID_REQUEST") return "A Twitch nem fogadta el az adatokat. Ellenőrizd az időpontot, az időtartamot és a kategóriaazonosítót.";
      return "A Twitch-menetrend most nem érhető el. Ellenőrizd a kapcsolatot és próbáld később.";
    };
    const renderRows = () => {
      list.replaceChildren();
      let lastDay="";
      for (const segment of [...snapshot.segments].sort((a,b)=>Date.parse(a.startAt)-Date.parse(b.startAt))) {
        if (!/^[A-Za-z0-9_+/-]{1,256}={0,2}$/.test(String(segment?.id || ""))) continue;
        const row = element("article", "schedule-segment");
        row.append(element("strong", "", String(segment.title || "Cím nélküli Twitch-adás")));
        const startDate = new Date(segment.startAt);
        const endDate = segment.endAt===null?null:new Date(segment.endAt);
        const validDates = !Number.isNaN(startDate.valueOf()) && (endDate===null||!Number.isNaN(endDate.valueOf()));
        const time = validDates ? `${new Intl.DateTimeFormat("hu-HU", { dateStyle: "medium", timeStyle: "short", timeZone: timezone }).format(startDate)} – ${endDate?new Intl.DateTimeFormat("hu-HU", { timeStyle: "short", timeZone: timezone }).format(endDate):"időtartam nélkül"}` : "A Twitch nem adott érvényes időpontot.";
        if(validDates){const day=new Intl.DateTimeFormat("hu-HU",{dateStyle:"full",timeZone:timezone}).format(startDate);if(day!==lastDay){list.append(element("h4","card-help",day));lastDay=day;}}
        row.append(element("span", "card-help", `${time}${segment.isRecurring ? " · heti ismétlődés" : " · egyszeri adás"}${segment.categoryName ? ` · ${String(segment.categoryName)}` : ""}`));
        row.append(element("code","","ID: "+segment.id));
        if (segment.canceledUntil) row.append(element("span", "card-help", `Szüneteltetve eddig: ${new Intl.DateTimeFormat("hu-HU", { dateStyle: "medium", timeStyle: "short", timeZone: timezone }).format(new Date(segment.canceledUntil))}`));
        const edit = element("div", "schedule-edit");
        edit.hidden = !canManageSchedule;
        const editStartLabel = element("label", "broadcast-label", segment.isRecurring ? "Kezdés (ismétlődő sorozatnál nem módosítható)" : "Egyszeri adás új kezdése");
        const editStart = element("input", "broadcast-title"); editStart.type = "datetime-local"; const initialStart=validDates?toLocalInput(startDate):"";editStart.value=initialStart; editStart.disabled = Boolean(segment.isRecurring); editStart.setAttribute("aria-label", "Menetrend új kezdési időpontja"); editStartLabel.append(editStart);
        const editTitleLabel = element("label", "broadcast-label", "Adás címe");
        const editTitle = element("input", "broadcast-title"); editTitle.type = "text"; editTitle.maxLength = 140; editTitle.value = String(segment.title || ""); editTitle.setAttribute("aria-label", "Menetrend adáscímének módosítása"); editTitleLabel.append(editTitle);
        const editDurationLabel = element("label", "broadcast-label", "Időtartam percben");
        const editDuration = element("input", "broadcast-title"); editDuration.type = "number"; editDuration.min = "30"; editDuration.max = "1380"; editDuration.step = "1";
        const initialDuration=endDate?String(Math.round((endDate-startDate)/60_000)):"";editDuration.value=initialDuration; editDuration.setAttribute("aria-label", "Menetrend időtartamának módosítása"); editDurationLabel.append(editDuration);
        const editCategoryLabel = element("label", "broadcast-label", "Twitch-kategória azonosítója (üresen: kategória törlése)");
        const editCategory = element("input", "broadcast-title"); editCategory.type = "text"; editCategory.inputMode = "numeric"; editCategory.maxLength = 32; editCategory.value = String(segment.categoryId || ""); editCategory.setAttribute("aria-label", "Menetrend Twitch-kategóriájának módosítása"); editCategoryLabel.append(editCategory);
        const editHelp = segment.isRecurring ? element("p", "card-help", "Figyelem: a cím, kategória vagy időtartam módosítása a teljes heti ismétlődő sorozatra hat.") : null;
        const editButton = element("button", "action", "Menetrend elem mentése"); editButton.type = "button";
        editButton.addEventListener("click", async () => {
          const minutes=Number(editDuration.value),body={segmentId:segment.id};
          const category=editCategory.value.trim(),newTitle=editTitle.value.trim();
          if(newTitle!==String(segment.title||"")){if(!newTitle){statusText.textContent="Az új cím nem lehet üres.";return;}body.title=newTitle;}
          if(editDuration.value!==initialDuration){if(!Number.isInteger(minutes)||minutes<30||minutes>1380){statusText.textContent="Az időtartam 30–1380 perc lehet.";return;}body.duration=minutes;}
          if(category!==String(segment.categoryId||"")){if(category&&!/^\d{1,32}$/.test(category)){statusText.textContent="Érvénytelen kategóriaazonosító.";return;}body.categoryId=category||null;}
          if(!segment.isRecurring&&editStart.value!==initialStart){
            const date=parseLocalDateTime(editStart.value);if(!date||date.getTime()<=Date.now()+5*60000){statusText.textContent="Legalább öt perccel későbbi kezdést adj meg.";return;}body.startAt=date.toISOString();body.timezone=timezone;
          }
          if(Object.keys(body).length===1){statusText.textContent="Nem változott semmi a menetrend elemén.";return;}
          if(segment.isRecurring){if(!window.confirm("A Twitch szabálya szerint a módosítás a teljes heti ismétlődő sorozatra hat. Folytatod?"))return;body.confirmRecurringSeriesEdit=true;}
          else if(!window.confirm("Mentés a Twitch menetrendjébe?"))return;
          await write("PATCH", "/api/integrations/twitch/schedule", body, "A Twitch-menetrend frissült.");
        });
        const cancelButton = element("button", "action danger", segment.isRecurring ? "Következő heti alkalom lemondása" : "Egyszeri adás lemondása"); cancelButton.type = "button"; cancelButton.dataset.scheduleDisabled = String(Boolean(segment.canceledUntil));
        cancelButton.addEventListener("click", async () => {
          const warning = segment.isRecurring ? "A Twitch a következő esedékes alkalmat mondja le, akkor is, ha egy későbbi sort választottál ki. Ez nem törli a heti sorozatot. Folytatod?" : "Lemondod ezt az egyszeri adást?";
          if (!window.confirm(warning)) return;
          await write("PATCH", "/api/integrations/twitch/schedule", { segmentId: segment.id, isCanceled: true, ...(segment.isRecurring ? { confirmNextOccurrenceCancellation: true } : {}) }, "A Twitch-menetrend alkalmat lemondtuk.");
        });
        const deleteButton = element("button", "action danger", "Menetrend elem törlése"); deleteButton.type = "button";
        deleteButton.addEventListener("click", async () => {
          const series = segment.isRecurring ? " Ez a teljes heti ismétlődő sorozatot törli." : "";
          if (!window.confirm(`Törlöd ezt a Twitch-menetrend elemet?${series}`)) return;
          await write("DELETE", "/api/integrations/twitch/schedule", { segmentId: segment.id, confirmSeriesDeletion: true }, "A Twitch-menetrend elem törölve.");
        });
        edit.append(editStartLabel, editTitleLabel, editDurationLabel, editCategoryLabel);
        if (editHelp) edit.append(editHelp);
        edit.append(editButton, cancelButton, deleteButton);
        row.append(edit); list.append(row);
      }
      if (!snapshot.segments.length) list.append(element("p", "card-help", "Nincs a Twitch által listázott közelgő menetrendi elem."));
      loadMore.hidden = !snapshot.cursor;
      if (snapshot.vacation) {
        const begin = new Date(snapshot.vacation.startAt), finish = new Date(snapshot.vacation.endAt);
        vacationState.textContent = `Távollét aktív: ${new Intl.DateTimeFormat("hu-HU", { dateStyle: "medium", timeStyle: "short", timeZone: timezone }).format(begin)} – ${new Intl.DateTimeFormat("hu-HU", { dateStyle: "medium", timeStyle: "short", timeZone: timezone }).format(finish)} ${snapshot.vacation.timezone?"("+snapshot.vacation.timezone+")":"(a Twitch nem közöl forrás-időzónát)"}.`;
        vacationDisable.hidden = !canManageSchedule;
      } else {
        vacationState.textContent = "Nincs Twitch Vacation Mode időszak beállítva.";
        vacationDisable.hidden = true;
      }
    };
    async function refreshSchedule() {
      if(loading||sourceChanged)return false;loading=true;writeButtons();
      statusText.textContent = "Twitch-menetrend frissítése…";
      try {
        const result = await api("/api/integrations/twitch/schedule"+scheduleQuery());
        const next=result?.schedule||result;if(!Array.isArray(next?.segments)||(next.cursor!==null&&typeof next.cursor!=="string"))throw new Error("invalid");snapshot=next;
        writeUnknown = false;
        renderRows();
        statusText.textContent = "A Twitch-menetrend betöltve.";
        writeButtons();
        return true;
      } catch (cause) {
        if(twitchWriteAccessChanged(cause))lockChanged(cause);else statusText.textContent = explain(cause);
        return false;
      } finally { loading=false;writeButtons(); }
    }
    async function loadNextSchedulePage() {
      if (!snapshot.cursor || loadMore.disabled||loading||writing) return;loading=true;writeButtons();
      const currentCursor = snapshot.cursor;
      loadMore.disabled = true;
      statusText.textContent = "További Twitch-menetrend betöltése…";
      try {
        const result = await api("/api/integrations/twitch/schedule"+scheduleQuery(currentCursor));
        const next = result?.schedule || result;
        if(!Array.isArray(next?.segments)||next.cursor===currentCursor)throw new Error("invalid");
        const seen = new Set(snapshot.segments.map(item => item.id+"|"+item.startAt));
        snapshot.segments = [...snapshot.segments, ...next.segments.filter(item => !seen.has(item.id+"|"+item.startAt))];
        snapshot.cursor = next.cursor || null;
        snapshot.hasMore = Boolean(snapshot.cursor);
        renderRows();
        statusText.textContent = "A következő Twitch-menetrend oldal betöltve.";
      } catch (cause) { if(twitchWriteAccessChanged(cause))lockChanged(cause);else statusText.textContent = explain(cause); }
      finally { loading=false;writeButtons(); }
    }
    async function write(method, path, body, successMessage) {
      if (!canManageSchedule||loading||writing||sourceChanged||writeUnknown) return;
      writing = true; writeButtons();
      try {
        await api(path, { method, headers: { Origin: location.origin, "Content-Type": "application/json" }, body: JSON.stringify({...body,confirmed:true,expectedBroadcasterId:sourceId}) });
        const refreshed = await refreshSchedule();if(!refreshed)writeUnknown=true;
        statusText.textContent = refreshed ? successMessage : `${successMessage} A friss lista most nem tölthető be.`;
      } catch (cause) {
        if(twitchWriteAccessChanged(cause))lockChanged(cause);else{writeUnknown = cause?.message === "TWITCH_SCHEDULE_RESULT_UNCONFIRMED" || cause instanceof TypeError;statusText.textContent = explain(cause);}
      } finally { writing = false; writeButtons(); }
    }
    createButton.addEventListener("click", async () => {
      const startAt=parseLocalDateTime(start.value);
      const minutes = Number(duration.value);
      if (!startAt || startAt.getTime()<=Date.now()+5*60000 || !Number.isInteger(minutes) || minutes < 30 || minutes > 1380 || (categoryInput.value && !/^\d{1,32}$/.test(categoryInput.value))) {
        statusText.textContent = "Ellenőrizd a kezdési időpontot, a kategóriaazonosítót és a 30–1380 perc közötti időtartamot."; return;
      }
      const body = { startAt: startAt.toISOString(), timezone, duration: minutes, isRecurring: recurring.checked };
      if (titleInput.value.trim()) body.title = titleInput.value.trim();
      if (categoryInput.value) body.categoryId = categoryInput.value;
      if(!window.confirm(recurring.checked?"Létrehozod ezt a heti ismétlődő Twitch-adást?":"Létrehozod ezt az egyszeri Twitch-adást?"))return;
      await write("POST", "/api/integrations/twitch/schedule", body, "A menetrend elemet elküldtük a Twitchnek.");
    });
    categorySearchButton.addEventListener("click", async () => {
      const query = categorySearch.value.trim();
      if (query.length < 2 || query.length > 80) { statusText.textContent = "A kategóriakereséshez legalább 2 és legfeljebb 80 karakter szükséges."; return; }
      categorySearchButton.disabled = true;
      try {
        const result = await api(`/api/integrations/twitch/categories?q=${encodeURIComponent(query)}`);
        categoryMatches.replaceChildren();
        const placeholder = element("option", "", result.items.length ? "Válassz kategóriát" : "Nincs találat"); placeholder.value = ""; categoryMatches.append(placeholder);
        for (const item of result.items) {
          const option = element("option", "", String(item.name)); option.value = String(item.id); categoryMatches.append(option);
        }
        statusText.textContent = result.items.length ? `${result.items.length} Twitch-kategória találat.` : "Nincs Twitch-kategória találat.";
      } catch { statusText.textContent = "A Twitch kategóriakeresője most nem érhető el."; }
      finally { categorySearchButton.disabled = false; }
    });
    categoryMatches.addEventListener("change", () => { if (categoryMatches.value) categoryInput.value = categoryMatches.value; });
    vacationEnable.addEventListener("click", async () => {
      const startAt = parseLocalDateTime(vacationStart.value), endAt = parseLocalDateTime(vacationEnd.value);
      if (!startAt||!endAt||startAt.getTime()<=Date.now()+5*60000||endAt <= startAt) { statusText.textContent = "A távollét vége legyen a kezdés után."; return; }
      if(!window.confirm("Beállítod ezt a távolléti időszakot a Twitch menetrendjében?"))return;
      await write("POST", "/api/integrations/twitch/schedule-vacation", { enabled: true, startAt: startAt.toISOString(), endAt: endAt.toISOString(), timezone }, "A Twitch Vacation Mode időszakot beállítottuk.");
    });
    vacationDisable.addEventListener("click", async () => {
      if (!window.confirm("Törlöd a Twitch Vacation Mode jelenlegi időszakát?")) return;
      await write("POST", "/api/integrations/twitch/schedule-vacation", { enabled: false }, "A Twitch Vacation Mode időszakot töröltük.");
    });
    reload.addEventListener("click", refreshSchedule);
    loadMore.addEventListener("click", loadNextSchedulePage);
    section.append(zoneNote,filters,lookup,reload, list, loadMore, createForm, vacation);
    card.append(section);
    void refreshSchedule();
  }

  function renderTwitchBroadcast(card, canManageBroadcast, source) {
    const sourceId=verifiedNativeSource(source);canManageBroadcast=canManageBroadcast&&!!sourceId;
    const section = element("section", "twitch-broadcast");
    section.setAttribute("aria-labelledby", "twitch-broadcast-title");
    const heading = element("h3", "", "Élő adás beállításai");
    heading.id = "twitch-broadcast-title";
    const statusText = element("p", "broadcast-status", "Twitch-adásbeállítások betöltése…");
    statusText.setAttribute("role", "status");
    statusText.setAttribute("aria-live", "polite");
    section.append(heading, statusText);
    if (!canManageBroadcast) {
      statusText.textContent = "Az adásbeállítások módosításához külön channel:manage:broadcast engedély szükséges.";
      const reconnect = element("a", "action primary", "Twitch-adáskezelés engedélyezése");
      reconnect.href = taskPermissionHref(taskById("broadcast"));
      section.append(reconnect);
      card.append(section);
      return;
    }
    const titleLabel = element("label", "broadcast-label", "Élő adás címe");
    const title = element("input", "broadcast-title");
    title.type = "text";
    title.maxLength = 140;
    title.autocomplete = "off";
    title.setAttribute("aria-label", "Élő adás címe");
    const titleCount = element("span", "card-help", "0 / 140");
    const saveTitle = element("button", "action", "Cím mentése");
    saveTitle.type = "button";
    titleLabel.append(title, titleCount);
    section.append(titleLabel, saveTitle);
    title.addEventListener("input", () => { titleCount.textContent = `${title.value.length} / 140`; });
    saveTitle.addEventListener("click", async () => {
      if(sourceChanged)return;
      if (!title.value.trim()) { statusText.textContent = "A Twitch nem enged üres adáscímet. Adj meg legalább egy látható karaktert."; return; }
      if(!window.confirm(`Mented az adás címét? (Twitch ID: ${sourceId})`))return;
      saveTitle.disabled = true;
      try {
        await api("/api/integrations/twitch/broadcast", { method: "POST", headers: { "Origin": location.origin, "Content-Type": "application/json" }, body: JSON.stringify({ title: title.value, confirmed:true, expectedBroadcasterId:sourceId }) });
        await loadBroadcast();
        statusText.textContent = "A Twitch elfogadta az adáscím frissítését.";
      } catch (cause) {
        if(twitchWriteAccessChanged(cause))lockChanged(cause);
        else if (cause?.message === "TWITCH_BROADCAST_RESULT_UNCONFIRMED") {
          await loadBroadcast();
          statusText.textContent = "A mentés eredménye nem érkezett vissza a Twitch-től. Az aktuális címet és kategóriát frissítettük; ellenőrizd a címet mentés előtt az ismétléshez.";
        } else statusText.textContent = cause?.message === "TWITCH_REAUTHORIZATION_REQUIRED" ? "A Twitch-token frissítése szükséges. Engedélyezd újra az adáskezelést." : cause?.message === "TWITCH_BROADCAST_RATE_LIMITED" ? "A Twitch átmenetileg korlátozta a mentést. Próbáld meg később." : "Az adáscím nem frissült. Ellenőrizd a jogosultságot és próbáld újra.";
      } finally { saveTitle.disabled = sourceChanged; }
    });
    const categoryLabel = element("label", "broadcast-label", "Twitch-kategória keresése");
    const query = element("input", "broadcast-category-query");
    query.type = "search";
    query.maxLength = 80;
    query.autocomplete = "off";
    query.setAttribute("aria-label", "Twitch-kategória keresése");
    const search = element("button", "action", "Keresés");
    search.type = "button";
    const categories = element("select", "broadcast-category");
    categories.setAttribute("aria-label", "Twitch-kategória kiválasztása");
    const keep = element("option", "", "Kategória kiválasztása…");
    keep.value = "";
    const clear = element("option", "", "Kategória eltávolítása");
    clear.value = "0";
    categories.append(keep, clear);
    const saveCategory = element("button", "action", "Kategória mentése");
    saveCategory.type = "button";
    categoryLabel.append(query, search);
    section.append(categoryLabel, categories, saveCategory);
    const tagsLabel = element("label", "broadcast-label", "Twitch streamcímkék (vesszővel elválasztva)");
    const tags = element("input", "broadcast-tags");
    tags.type = "text";
    tags.maxLength = 269;
    tags.autocomplete = "off";
    tags.setAttribute("aria-label", "Twitch streamcímkék");
    const tagsHelp = element("p", "card-help", "Legfeljebb 10 címke, címkénként 25 karakterrel. Szóköz és írásjel nem használható; betű, szám és ékezet igen. Üres mező mentésével minden saját címke eltávolítható.");
    const saveTags = element("button", "action", "Streamcímkék mentése");
    saveTags.type = "button";
    let currentTags = [],sourceChanged=false;
    tagsLabel.append(tags);
    section.append(tagsLabel, tagsHelp, saveTags);
    const markerLabel = element("label", "broadcast-label", "Streamjelölő leírása (nem kötelező)");
    const markerDescription = element("textarea", "broadcast-marker-description");
    markerDescription.maxLength = 140;
    markerDescription.rows = 2;
    markerDescription.autocomplete = "off";
    markerDescription.setAttribute("aria-label", "Streamjelölő leírása");
    const markerHelp = element("p", "card-help", "Csak élő adás közben, a Twitch VOD-mentés bekapcsolásával hozható létre. A Twitch azonnal elhelyez egy jelölőt az aktuális adásban.");
    const createMarker = element("button", "action", "Streamjelölő létrehozása");
    createMarker.type = "button";
    let markerResultUnknown = false;
    const lockChanged=cause=>{
      sourceChanged=true;markerResultUnknown=true;currentTags=[];
      for(const field of [title,tags,query,markerDescription]){field.value="";field.disabled=true;}
      categories.replaceChildren(keep,clear);categories.disabled=true;
      for(const button of [saveTitle,saveCategory,saveTags,createMarker,search])button.disabled=true;
      statusText.textContent=twitchWriteAccessMessage(cause);
    };
    markerLabel.append(markerDescription);
    section.append(markerLabel, markerHelp, createMarker);
    const loadBroadcast = async () => {
      if(sourceChanged)return;
      try {
        const result = await api("/api/integrations/twitch/broadcast");
        title.value = result.channel.title;
        titleCount.textContent = `${title.value.length} / 140`;
        currentTags = Array.isArray(result.channel.tags) ? result.channel.tags.filter(tag => typeof tag === "string") : [];
        tags.value = currentTags.join(", ");
        statusText.textContent = result.channel.categoryName ? `Jelenlegi kategória: ${result.channel.categoryName}.` : "Jelenleg nincs Twitch-kategória beállítva.";
      } catch (cause) {
        if(twitchWriteAccessChanged(cause)){lockChanged(cause);return;}
        statusText.textContent = cause?.message === "TWITCH_REAUTHORIZATION_REQUIRED" ? "A Twitch-token újraengedélyezése szükséges az adásbeállításokhoz." : "Az aktuális Twitch-adásbeállítások most nem érhetők el.";
      }
    };
    search.addEventListener("click", async () => {
      if(sourceChanged)return;
      search.disabled = true;
      try {
        const result = await api(`/api/integrations/twitch/categories?q=${encodeURIComponent(query.value)}`);
        categories.replaceChildren(keep, clear);
        for (const item of Array.isArray(result.items) ? result.items : []) {
          if (!/^\d{1,32}$/.test(String(item?.id || "")) || typeof item.name !== "string") continue;
          const option = element("option", "", item.name);
          option.value = item.id;
          categories.append(option);
        }
        statusText.textContent = categories.options.length > 2 ? `Találat: ${categories.options.length - 2} Twitch-kategória.` : "Nincs kategória-találat.";
      } catch {
        statusText.textContent = "A kategóriakeresés nem sikerült. Legalább két karaktert adj meg, majd próbáld újra.";
      } finally { search.disabled = sourceChanged; }
    });
    saveCategory.addEventListener("click", async () => {
      if(sourceChanged)return;
      if (!categories.value) { statusText.textContent = "Válassz kategóriát, vagy válaszd a kategória eltávolítását."; return; }
      if(!window.confirm(`Mented az adás kategóriáját? (Twitch ID: ${sourceId})`))return;
      saveCategory.disabled = true;
      try {
        await api("/api/integrations/twitch/broadcast", { method: "POST", headers: { "Origin": location.origin, "Content-Type": "application/json" }, body: JSON.stringify({ categoryId: categories.value, confirmed:true, expectedBroadcasterId:sourceId }) });
        await loadBroadcast();
        statusText.textContent = categories.value === "0" ? "A Twitch-kategória eltávolítva." : "A Twitch-kategória frissítve.";
      } catch (cause) {
        if(twitchWriteAccessChanged(cause))lockChanged(cause);
        else if (cause?.message === "TWITCH_BROADCAST_RESULT_UNCONFIRMED") {
          await loadBroadcast();
          statusText.textContent = "A mentés eredménye nem érkezett vissza a Twitch-től. Az aktuális kategóriát frissítettük; ellenőrizd az értéket az ismétlés előtt.";
        } else statusText.textContent = cause?.message === "TWITCH_REAUTHORIZATION_REQUIRED" ? "A Twitch-token frissítése szükséges. Engedélyezd újra az adáskezelést." : cause?.message === "TWITCH_BROADCAST_RATE_LIMITED" ? "A Twitch átmenetileg korlátozta a mentést. Próbáld meg később." : "A Twitch-kategória nem frissült. Ellenőrizd a jogosultságot és próbáld újra.";
      } finally { saveCategory.disabled = sourceChanged; }
    });
    saveTags.addEventListener("click", async () => {
      if(sourceChanged)return;
      const raw = tags.value.trim();
      const nextTags = raw ? raw.split(",").map(tag => tag.trim()) : [];
      if (nextTags.some(tag => !tag)) { statusText.textContent = "A címkéket vesszővel válaszd el; ne hagyj üres címkét a felsorolásban."; return; }
      if (nextTags.length > 10 || nextTags.some(tag => [...tag].length > 25 || !/^[\p{L}\p{N}\p{M}]+$/u.test(tag.normalize("NFC")))) {
        statusText.textContent = "Szóköz és írásjel nélkül adható meg legfeljebb 10, egyenként maximum 25 betűből vagy számból álló címke.";
        return;
      }
      const normalized = nextTags.map(tag => tag.normalize("NFC"));
      if (new Set(normalized.map(tag => tag.toLowerCase())).size !== normalized.length) {
        statusText.textContent = "Ugyanaz a címke csak egyszer szerepelhet.";
        return;
      }
      if (!window.confirm(!normalized.length && currentTags.length ? `Eltávolítod az összes saját Twitch streamcímkét? (Twitch ID: ${sourceId})` : `Mented az adás címkéit? (Twitch ID: ${sourceId})`)) return;
      saveTags.disabled = true;
      try {
        await api("/api/integrations/twitch/broadcast", { method: "POST", headers: { "Origin": location.origin, "Content-Type": "application/json" }, body: JSON.stringify({ tags: normalized, confirmed:true, expectedBroadcasterId:sourceId }) });
        await loadBroadcast();
        statusText.textContent = normalized.length ? "A Twitch streamcímkéi frissültek." : "A Twitch streamcímkéi eltávolítva.";
      } catch (cause) {
        if(twitchWriteAccessChanged(cause))lockChanged(cause);
        else if (cause?.message === "TWITCH_BROADCAST_RESULT_UNCONFIRMED") {
          await loadBroadcast();
          statusText.textContent = "A mentés eredménye nem érkezett vissza a Twitch-től. Frissítettük az aktuális címkéket; ellenőrizd azokat az ismétlés előtt.";
        } else statusText.textContent = cause?.message === "TWITCH_REAUTHORIZATION_REQUIRED" ? "A Twitch-token frissítése szükséges. Engedélyezd újra az adáskezelést." : cause?.message === "TWITCH_BROADCAST_RATE_LIMITED" ? "A Twitch átmenetileg korlátozta a mentést. Próbáld meg később." : "A Twitch nem fogadta el a címkéket. Ellenőrizd a formátumot, a jogosultságot és az AutoMod szabályokat.";
      } finally { saveTags.disabled = sourceChanged; }
    });
    createMarker.addEventListener("click", async () => {
      if (createMarker.disabled || sourceChanged || markerResultUnknown || !window.confirm(`Létrehozod a streamjelölőt a Twitch-adásban? (Twitch ID: ${sourceId})`)) return;
      createMarker.disabled = true;
      try {
        const result = await api("/api/integrations/twitch/markers", {
          method: "POST",
          headers: { "Origin": location.origin, "Content-Type": "application/json" },
          body: JSON.stringify({...(markerDescription.value ? { description: markerDescription.value } : {}), confirmed:true, expectedBroadcasterId:sourceId})
        });
        const seconds = Number(result?.marker?.positionSeconds);
        if (!Number.isSafeInteger(seconds) || seconds < 0) throw new Error("TWITCH_MARKER_RESULT_UNCONFIRMED");
        const time = `${Math.floor(seconds / 3600) ? `${Math.floor(seconds / 3600)}:` : ""}${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
        statusText.textContent = `A Twitch streamjelölő létrejött az adás ${time} időpontjánál.`;
        markerDescription.value = "";
      } catch (cause) {
        if (twitchWriteAccessChanged(cause)) { lockChanged(cause);
        } else if (cause instanceof TypeError || cause?.message === "TWITCH_MARKER_RESULT_UNCONFIRMED") {
          markerResultUnknown = true;
          createMarker.disabled = true;
          statusText.textContent = "A Twitch-jelölő létrehozásának eredménye nem igazolható. Ne ismételd meg: előbb ellenőrizd az adás VOD-jában, hogy létrejött-e.";
        } else if (cause?.message === "TWITCH_MARKER_NOT_AVAILABLE") {
          statusText.textContent = "A Twitch nem enged jelölőt ehhez az adáshoz. Csak élő, VOD-mentéses adásnál működik; ismétlés vagy premier közben sem érhető el.";
        } else if (cause?.message === "TWITCH_REAUTHORIZATION_REQUIRED") {
          statusText.textContent = "A Twitch-token újraengedélyezése szükséges a streamjelölőhöz.";
        } else if (cause?.message === "TWITCH_BROADCAST_RATE_LIMITED") {
          statusText.textContent = "A Twitch ideiglenesen korlátozta a műveletet. Próbáld meg később.";
        } else {
          statusText.textContent = "A streamjelölőt nem sikerült létrehozni. Ellenőrizd a Twitch-kapcsolatot és a jogosultságokat.";
        }
      } finally {
        if (!markerResultUnknown) createMarker.disabled = false;
      }
    });
    card.append(section);
    void loadBroadcast();
  }

  function renderTwitchCommercial(card, canStartCommercial, source) {
    const sourceId=verifiedNativeSource(source);canStartCommercial=canStartCommercial&&!!sourceId;
    const section = element("section", "twitch-commercial");
    section.setAttribute("aria-labelledby", "twitch-commercial-title");
    const heading = element("h3", "", "Twitch-hirdetés indítása");
    heading.id = "twitch-commercial-title";
    const status = element("p", "broadcast-status", canStartCommercial ? "A Twitch aktuális hirdetési állapota csak indításkor derül ki." : "A hirdetésindításhoz channel:edit:commercial engedély szükséges.");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    section.append(heading, status);
    if (!canStartCommercial) {
      const reconnect = element("a", "action primary", "Hirdetéskezelés engedélyezése");
      reconnect.href = taskPermissionHref(taskById("commercial"));
      section.append(reconnect);
      card.append(section);
      return;
    }
    const lengthLabel = element("label", "broadcast-label", "Hirdetés hossza");
    const length = element("select", "broadcast-category");
    length.setAttribute("aria-label", "Twitch-hirdetés hossza másodpercben");
    for (const seconds of [30, 60, 90, 120, 150, 180]) {
      const option = element("option", "", `${seconds} másodperc`);
      option.value = String(seconds);
      length.append(option);
    }
    length.value = "30";
    lengthLabel.append(length);
    const disclosure = element("p", "card-help", "A Twitch csak Affiliate vagy Partner csatornán, élő adás közben engedi a hirdetésindítást. Az elfogadott hirdetés nem feltétlenül jelenik meg minden nézőnél; csak a csatorna broadcaster-fiókja indíthatja.");
    const confirmationLabel = element("label", "broadcast-label", "");
    const confirmation = element("input", "");
    confirmation.type = "checkbox";
    confirmation.setAttribute("aria-label", "Megerősítem a Twitch-hirdetés indítását");
    confirmationLabel.append(confirmation, document.createTextNode(" Tudomásul veszem, hogy a kiválasztott hosszúságú hirdetésindítási kérést most elküldöm a Twitchnek."));
    const start = element("button", "action", "Hirdetés indítása");
    start.type = "button";
    start.disabled = true;
    let resultUnknown = false;
    confirmation.addEventListener("change", () => { start.disabled = !confirmation.checked || resultUnknown; });
    section.append(lengthLabel, disclosure, confirmationLabel, start);
    start.addEventListener("click", async () => {
      if (!confirmation.checked || start.disabled || resultUnknown) return;
      start.disabled = true;
      try {
        const requestedLength = Number(length.value);
        const result = await api("/api/integrations/twitch/commercial", {
          method: "POST",
          headers: { "Origin": location.origin, "Content-Type": "application/json" },
          body: JSON.stringify({ length: requestedLength, confirmed: true, expectedBroadcasterId:sourceId })
        });
        const commercial = result?.commercial;
        if (!commercial || ![30, 60, 90, 120, 150, 180].includes(Number(commercial.length)) || !Number.isSafeInteger(Number(commercial.retryAfter)) || Number(commercial.retryAfter) < 0) throw new Error("TWITCH_COMMERCIAL_RESULT_UNCONFIRMED");
        const providerMessage = typeof commercial.message === "string" && commercial.message ? ` ${commercial.message}` : "";
        status.textContent = `A Twitch elfogadta a ${commercial.length} másodperces hirdetésindítási kérést. Nem feltétlenül minden néző kap hirdetést. Következő indítás legkorábban ${commercial.retryAfter} másodperc múlva.${providerMessage}`;
        confirmation.checked = false;
      } catch (cause) {
        if (twitchWriteAccessChanged(cause)) { resultUnknown=true;length.disabled=true;confirmation.disabled=true;confirmation.checked=false;status.textContent=twitchWriteAccessMessage(cause);
        } else if (cause instanceof TypeError || cause?.message === "TWITCH_COMMERCIAL_RESULT_UNCONFIRMED") {
          resultUnknown = true;
          length.disabled = true;
          confirmation.disabled = true;
          status.textContent = "A hirdetésindítás eredménye nem igazolható. Ne indítsd újra: ellenőrizd az élő adást vagy a Twitch kezelőfelületét.";
        } else if (cause?.message === "TWITCH_REAUTHORIZATION_REQUIRED") {
          status.textContent = "A Twitch-token újraengedélyezése szükséges a hirdetésindításhoz.";
        } else if (cause?.message === "TWITCH_COMMERCIAL_SCOPE_REQUIRED") {
          status.textContent = "A Twitch channel:edit:commercial engedélyét újraengedélyezéskor jóvá kell hagynod.";
        } else if (cause?.message === "TWITCH_COMMERCIAL_RATE_LIMITED") {
          status.textContent = "A Twitch hirdetésindítási várakozási ideje még nem telt le. Próbáld újra később.";
        } else {
          status.textContent = "A Twitch nem indította el a hirdetést. Lehet, hogy a csatorna nem élő, vagy nem Affiliate/Partner; ellenőrizd a Twitch-oldali jogosultságokat.";
        }
      } finally {
        if (!resultUnknown) start.disabled = !confirmation.checked;
      }
    });
    card.append(section);
  }

  function renderTwitchAds(card, canReadAds, canSnoozeAds, source) {
    const sourceId=verifiedNativeSource(source);canSnoozeAds=canSnoozeAds&&!!sourceId;
    const section = element("section", "twitch-ads");
    section.setAttribute("aria-labelledby", "twitch-ads-title");
    const heading = element("h3", "", "Reklámütemezés és halasztás");
    heading.id = "twitch-ads-title";
    const status = element("p", "ads-status", canReadAds ? "Ütemezés betöltése…" : "A reklámütemezés megtekintéséhez channel:read:ads jogosultság szükséges.");
    status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    const facts = element("div", "ads-facts");
    const reload = element("button", "action", "Reklámütemezés frissítése"); reload.type = "button"; reload.hidden = !canReadAds;
    const disclosure = element("p", "card-help", "A Twitch a következő automatikus középidős reklámot öt perccel halasztja el. Ehhez élő adás, következő ütemezett reklám és elérhető halasztás kell. A bizonytalan eredményű műveletet nem ismételjük meg automatikusan.");
    section.append(heading, status, facts, disclosure, reload);
    if (!canReadAds) {
      const reconnect = element("a", "action primary", "Reklámütemezés engedélyezése"); reconnect.href = taskPermissionHref(taskById("ads-read"));
      section.append(reconnect);
    }
    const confirmLabel = element("label", "broadcast-label", "");
    const confirm = element("input", ""); confirm.type = "checkbox";
    confirm.setAttribute("aria-label", "Megerősítem a következő Twitch-reklám ötperces halasztását");
    confirmLabel.append(confirm, document.createTextNode(" Megerősítem, hogy a következő automatikus reklámot öt perccel el akarom halasztani."));
    const snooze = element("button", "action", "Következő reklám halasztása 5 perccel"); snooze.type = "button";
    const snoozeForm = element("div", "ads-snooze");
    if (canSnoozeAds) {
      if(!canReadAds)snoozeForm.append(element("p","card-help","A halasztáshoz előbb a reklámütemezést is le kell kérned."));
      snoozeForm.append(confirmLabel, snooze);
    }
    else {
      const reconnect = element("a", "action primary", "Reklámhalasztás engedélyezése"); reconnect.href = taskPermissionHref(taskById("ads-snooze"));
      snoozeForm.append(element("p", "card-help", "A halasztáshoz külön channel:manage:ads engedély szükséges."), reconnect);
    }
    section.append(snoozeForm);
    let schedule = null, pending = false, resultUnknown = false, sourceChanged = false;
    const fmt = seconds => Number(seconds) > 0 ? new Intl.DateTimeFormat("hu-HU", { dateStyle: "medium", timeStyle: "short" }).format(new Date(Number(seconds) * 1000)) : "Nincs ütemezve";
    const sync = () => { snooze.disabled = !canSnoozeAds || !schedule || pending || sourceChanged || resultUnknown || !confirm.checked || schedule.snoozeCount < 1 || schedule.nextAdAt < 1; reload.disabled = pending || sourceChanged; };
    const render = value => {
      schedule = value;
      facts.replaceChildren();
      for (const [label, text] of [
        ["Következő reklám", fmt(value.nextAdAt)],
        ["Elérhető halasztások", String(value.snoozeCount)],
        ["Halasztás frissül", fmt(value.snoozeRefreshAt)],
        ["Reklámszünet", `${value.duration} másodperc`],
        ["Utolsó reklám", fmt(value.lastAdAt)],
        ["Reklámmentes idő", `${value.prerollFreeTime} másodperc`]
      ]) { const item = element("article", "ads-fact"); item.append(element("span", "", label), element("strong", "", text)); facts.append(item); }
      status.textContent = resultUnknown ? "A halasztás válasza bizonytalan. Frissítsd az ütemezést, és csak akkor folytasd, ha a Twitch visszaigazolta a halasztást." : value.nextAdAt > 0 ? "A Twitch reklámütemezése frissült." : "A Twitch most nem jelez következő reklámot (például mert a csatorna nem élő).";
      sync();
    };
    const load = async () => {
      if (!canReadAds || pending || sourceChanged) return;
      pending = true; sync(); status.textContent = "A Twitch reklámütemezése frissül…";
      try {
        const result = await api("/api/integrations/twitch/ads");
        const next = result?.schedule;
        if (!next || !["snoozeCount", "snoozeRefreshAt", "nextAdAt", "duration", "lastAdAt", "prerollFreeTime"].every(key => Number.isSafeInteger(Number(next[key])) && Number(next[key]) >= 0)) throw new Error("TWITCH_ADS_INVALID_RESPONSE");
        const verifiedSnooze = resultUnknown && schedule && next.snoozeCount < schedule.snoozeCount && next.nextAdAt !== schedule.nextAdAt;
        if (verifiedSnooze) resultUnknown = false;
        render(next);
      } catch (cause) {
        if(twitchWriteAccessChanged(cause)){sourceChanged=true;schedule=null;facts.replaceChildren();confirm.checked=false;status.textContent=twitchWriteAccessMessage(cause);return;}
        schedule=null;facts.replaceChildren();confirm.checked=false;
        status.textContent = cause?.message === "TWITCH_REAUTHORIZATION_REQUIRED" || cause?.message === "TWITCH_ADS_SCOPE_REQUIRED"
          ? "A Twitch channel:read:ads engedélyét újraengedélyezéskor jóvá kell hagynod."
          : "A Twitch reklámütemezése most nem kérdezhető le. Próbáld meg később.";
      } finally { pending = false; sync(); }
    };
    reload.addEventListener("click", () => { void load(); });
    confirm.addEventListener("change", sync);
    snooze.addEventListener("click", async () => {
      if (snooze.disabled || !schedule || !confirm.checked) return;
      const previous = schedule;
      pending = true; sync(); status.textContent = "A Twitch a reklám halasztását dolgozza fel…";
      try {
        const result = await api("/api/integrations/twitch/ads", { method: "POST", headers: { "Origin": location.origin, "Content-Type": "application/json" }, body: JSON.stringify({ confirmed: true, expectedBroadcasterId:sourceId }) });
        const next = result?.snooze;
        if (!next || !Number.isSafeInteger(Number(next.snoozeCount)) || !Number.isSafeInteger(Number(next.nextAdAt))) throw new Error("TWITCH_AD_SNOOZE_RESULT_UNCONFIRMED");
        resultUnknown = false; render({ ...previous, snoozeCount: Number(next.snoozeCount), snoozeRefreshAt: Number(next.snoozeRefreshAt), nextAdAt: Number(next.nextAdAt) });
        confirm.checked = false; sync(); status.textContent = "A Twitch visszaigazolta a következő reklám halasztását.";
      } catch (cause) {
        if(twitchWriteAccessChanged(cause)){sourceChanged=true;schedule=null;facts.replaceChildren();confirm.checked=false;status.textContent=twitchWriteAccessMessage(cause);return;}
        if (cause instanceof TypeError || cause?.message === "TWITCH_AD_SNOOZE_RESULT_UNCONFIRMED") { resultUnknown = true; confirm.checked = false; }
        status.textContent = resultUnknown ? "A halasztás válasza bizonytalan. Ne küldd el újra; frissítsd az ütemezést és ellenőrizd a Twitch kezelőfelületét." : cause?.message === "TWITCH_ADS_RATE_LIMITED" ? "Nincs most elérhető halasztás, vagy egy reklámművelet még feldolgozás alatt van." : cause?.message === "TWITCH_ADS_NOT_AVAILABLE" ? "A csatorna nem élő, vagy nincs halasztható reklám." : cause?.message === "TWITCH_ADS_SCOPE_REQUIRED" ? "A Twitch channel:manage:ads engedélyét újraengedélyezéskor jóvá kell hagynod." : "A Twitch nem fogadta el a halasztást. Ellenőrizd az élő adást és a rendelkezésre álló halasztásokat.";
      } finally { pending = false; sync(); }
    });
    card.append(section);
    void load();
  }

  function renderTwitchEventSub(card, source) {
    const sourceId=verifiedNativeSource(source);
    const section = element("section", "twitch-eventsub");
    section.setAttribute("aria-labelledby", "twitch-eventsub-title");
    const heading = element("h3", "", "EventSub-események és webhookok"); heading.id = "twitch-eventsub-title";
    const status = element("p", "eventsub-status", "Az alkalmazás EventSub-előfizetéseinek lekérdezése indul…");
    status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
    const list = element("div", "eventsub-list");
    const controls = element("div", "eventsub-controls");
    const confirmation = element("fieldset", "eventsub-confirmation"); confirmation.hidden = true;
    const confirmationTitle = element("legend", "", "EventSub-művelet megerősítése");
    const confirmationText = element("p", "eventsub-confirmation-text");
    const confirmationButtons = element("div", "eventsub-confirmation-actions");
    const confirmAction = element("button", "action primary", "Megerősítés"); confirmAction.type="button"; confirmAction.disabled=true;
    const cancelAction = element("button", "action", "Mégse"); cancelAction.type="button";
    confirmationButtons.append(confirmAction,cancelAction);confirmation.append(confirmationTitle,confirmationText,confirmationButtons);
    const eventHeading = element("h4", "", "Legutóbbi csatornaesemények");
    const events = element("div", "eventsub-list eventsub-events");
    const reload = element("button", "action eventsub-refresh", "EventSub-állapot frissítése"); reload.type = "button";
    const note = element("p", "card-help", "A kezelhető eseménytípusok: élő adás indul/leáll és csatornaadat frissül. A webhook HMAC-aláírást, időbélyeget, csatornatulajdonost és ismétlődő üzenetazonosítót ellenőriz. A chat-, feliratkozói, moderációs és WebSocket események külön jogosultsági modulok.");
    section.append(heading, status, controls, confirmation, list, eventHeading, events, reload, note); card.append(section);
    let loading = false, lastRequestedAt = 0, cooldownTimer = 0, webhookConfigured = false, incomplete = true, writeFence = false;
    let accessInvalidated = false, fresh = false, recoveryNotice = "", pendingConfirmation = null, snapshotVersion = 0, confirmationTimer = 0;
    function clearConfirmation(message) {
      const old = pendingConfirmation; pendingConfirmation = null;
      clearTimeout(confirmationTimer); confirmation.hidden = true; confirmAction.disabled = true;
      confirmationText.textContent = ""; confirmAction.textContent = "Megerősítés";
      if (message && old) status.textContent = message;
      syncControls();
    }
    function confirmationValid(p) {
      return !!p && p.snapshot === snapshotVersion && p.sourceId === sourceId && Date.now() <= p.expiresAt &&
        !loading && fresh && !accessInvalidated && !incomplete && webhookConfigured && !!sourceId &&
        (!writeFence || p.recovery) && controls.contains(p.action) && p.action.dataset.available==="true" &&
        section.isConnected && !section.closest("[hidden]");
    }
    cancelAction.addEventListener("click",()=>{
      const original=pendingConfirmation?.action;
      clearConfirmation("Művelet megszakítva. Nem küldtünk Twitch-kérést.");
      if(original?.isConnected&&!original.disabled&&!section.closest("[hidden]"))original.focus();
    });
    confirmAction.addEventListener("click",()=>{
      const p=pendingConfirmation;
      if (!confirmationValid(p)) { clearConfirmation("Az előnézet lejárt vagy az állapot megváltozott. Ellenőrizd újra a műveletet."); return; }
      clearConfirmation();
      void p.execute();
    });
    // The preview is never a durable consent or a reusable provider action.
    // Leaving the module, refreshing, switching accounts or losing the
    // session invalidates it. The server independently revalidates the
    // current tenant grant, exact broadcaster and correlation state.
    const previewObserver=new MutationObserver(()=>{
      if(pendingConfirmation&&(!section.isConnected||section.closest("[hidden]")))clearConfirmation("Az előnézet megszakadt. Nem küldtünk Twitch-kérést.");
      if(!section.isConnected)previewObserver.disconnect();
    });
    previewObserver.observe(card.closest("[role=tabpanel]")||card,{subtree:true,attributes:true,attributeFilter:["hidden"],childList:true});
    window.addEventListener("pagehide",()=>clearConfirmation(),{once:true});

    const eventTypes = ["stream.online", "stream.offline", "channel.update"];
    function syncControls() {
      controls.querySelectorAll("button").forEach(button => {
        button.disabled = !!pendingConfirmation || loading || !sourceId || !webhookConfigured || incomplete || !fresh || accessInvalidated ||
          button.dataset.available !== "true" || (writeFence && button.dataset.recovery !== "true");
      });
    }
    function updateReloadButton() {
      clearTimeout(cooldownTimer);
      const remaining = Math.max(0, 15_000 - (Date.now() - lastRequestedAt));
      reload.disabled = loading || remaining > 0;
      reload.textContent = remaining > 0 ? `EventSub-állapot frissítése (${Math.ceil(remaining / 1000)} mp múlva)` : "EventSub-állapot frissítése";
      if (!loading && remaining > 0) cooldownTimer = setTimeout(updateReloadButton, remaining + 20);
    }
    reload.addEventListener("click", () => { void load(); });
    async function load() {
      if (loading || Date.now() - lastRequestedAt < 15_000) return;
      clearConfirmation(); snapshotVersion++; loading = true; fresh = false; lastRequestedAt = Date.now(); syncControls(); updateReloadButton(); status.textContent = "Az EventSub állapot frissül…";
      try {
        const result = await api("/api/integrations/twitch/eventsub");
        const rows = result?.subscriptions;
        const blockedTypes=result?.blockedByOtherCallbackTypes;
        if (!Array.isArray(blockedTypes)||blockedTypes.length>3||new Set(blockedTypes).size!==blockedTypes.length||blockedTypes.some(type=>!["stream.online","stream.offline","channel.update"].includes(type)))throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
        if (!Array.isArray(rows) || rows.length > 2_000 || Number(result.total) !== rows.length ||
            !Number.isSafeInteger(Number(result.totalCost)) || Number(result.totalCost) < 0 || typeof result.truncated !== "boolean" ||
            result.transportScope !== "app_webhook_conduit") throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
        const allowedStatus = new Set(["enabled", "webhook_callback_verification_pending", "webhook_callback_verification_failed", "notification_failures_exceeded", "authorization_revoked", "moderator_removed", "guest_star_moderator_removed", "user_removed", "chat_user_banned", "version_removed", "beta_maintenance", "websocket_disconnected", "websocket_failed_ping_pong", "websocket_received_inbound_traffic", "websocket_connection_unused", "websocket_internal_error", "websocket_network_timeout", "websocket_network_error", "websocket_failed_to_reconnect", "conduit_deleted"]);
        for (const item of rows) {
          if (!item || typeof item !== "object" || typeof item.id !== "string" || !/^[A-Za-z0-9-]{1,80}$/u.test(item.id) ||
              !allowedStatus.has(item.status) || typeof item.type !== "string" || !/^[a-z][a-z0-9_.]{0,100}$/u.test(item.type) ||
              typeof item.version !== "string" || !/^\d{1,4}$/u.test(item.version) || !["webhook", "websocket", "conduit"].includes(item.transportMethod) ||
              item.managedByThisSite !== true || !Number.isSafeInteger(Number(item.cost)) || Number(item.cost) < 0 || typeof item.createdAt !== "string" || !Number.isFinite(Date.parse(item.createdAt))) throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
        }
        // The correlated first-site API projects one exact current action
        // per type. Missing/malformed projections never fall back to a
        // provider inventory write or allow manually entering an arbitrary ID.
        const correlated = result.historyCorrelated === true;
        const projection = result.correlationActions;
        const actions = new Map();
        if (projection !== undefined || (correlated && result.webhookConfigured === true)) {
          if (!correlated || !Array.isArray(projection) || projection.length !== eventTypes.length) throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
          for (const item of projection) {
            if (!item || !eventTypes.includes(item.type) || actions.has(item.type) ||
              !["create","delete","recover_create","reconcile_delete","blocked"].includes(item.action)) throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
            const exact = ["delete","recover_create","reconcile_delete"].includes(item.action);
            if (exact ? typeof item.subscriptionId !== "string" || !/^[A-Za-z0-9-]{1,80}$/u.test(item.subscriptionId) : item.subscriptionId !== undefined)
              throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
            actions.set(item.type,item);
          }
        }
        list.replaceChildren();
        controls.replaceChildren();
        webhookConfigured = result.webhookConfigured === true;
        incomplete = result.truncated;
        const supported = Array.isArray(result.supportedTypes) ? result.supportedTypes.filter(type => ["stream.online", "stream.offline", "channel.update"].includes(type)) : [];
        for (const type of supported) {
          const candidates = rows.filter(item => item.type === type && item.version === (type==="channel.update"?"2":"1") && item.transportMethod === "webhook" && ["enabled","webhook_callback_verification_pending"].includes(item.status));
          const existing = candidates.find(item => item.managedByThisSite === true);
          const exists = Boolean(existing);
          const ownedElsewhere = !exists && blockedTypes.includes(type);
          const projected = correlated ? actions.get(type) : null;
          const operation = correlated ? projected?.action ?? "blocked" : exists ? "delete" : ownedElsewhere ? "blocked" : "create";
          const recovery = operation === "recover_create" || operation === "reconcile_delete";
          const exactId = correlated ? projected?.subscriptionId : existing?.id;
          const available = recovery || (operation === "create" && !exists && !ownedElsewhere) ||
            (operation === "delete" && candidates.length === 1 && existing?.id === exactId);
          const actionLabel = operation === "recover_create" ? "létrehozás ellenőrzése" : operation === "reconcile_delete" ? "törlés ellenőrzése" :
            operation === "delete" ? "leállítása" : operation === "create" ? "bekapcsolása" : ownedElsewhere ? "másik végponthoz tartozik" : "zárolva";
          const action = element("button", "action", ownedElsewhere && operation === "blocked" ? `${type} másik végponthoz tartozik` : `${type} webhook ${actionLabel}`);
          action.type = "button";
          action.dataset.available = String(available);
          action.dataset.recovery = String(recovery);
          action.setAttribute("aria-label", `${type} webhook ${actionLabel}`);
          action.addEventListener("click", async () => {
            if (pendingConfirmation || loading || !fresh || action.disabled || accessInvalidated || (writeFence && !recovery) || incomplete ||
                !controls.contains(action) || !section.isConnected || section.closest("[hidden]")) return;
            if ((recovery || operation === "delete") && (typeof exactId !== "string" || !/^[A-Za-z0-9-]{1,80}$/u.test(exactId))) {
              status.textContent = "Az előfizetés azonosítója nem ellenőrizhető; nem történt módosítás."; return;
            }
            const prompt = operation === "recover_create"
              ? `Ellenőrzöd a ${type} webhook korábban bizonytalan létrehozását? Pontos előfizetés: ${exactId}. A Twitch előfizetést csak lekérdezzük; nem hozunk létre új webhookot.`
              : operation === "reconcile_delete"
              ? `Ellenőrzöd a ${type} webhook korábban bizonytalan törlését? Pontos előfizetés: ${exactId}. A Twitch előfizetést csak lekérdezzük; nem küldünk új törlést.`
              : operation === "delete"
              ? `Leállítod a ${type} Twitch-webhook előfizetést? A jövőbeni események nem érkeznek meg.`
              : `Bekapcsolod a ${type} Twitch-webhook előfizetést? A csatorna eseményei bekerülnek az admin eseménynaplójába.`;
            const accountLabel=typeof source?.name==="string"&&source.name.trim()?source.name.slice(0,120):sourceId;
            confirmationText.textContent = `${prompt} Csatorna: ${accountLabel} (Twitch ID: ${sourceId}).`;
            confirmAction.textContent = `${type} webhook – ${actionLabel} megerősítése`;
            pendingConfirmation={action,sourceId,snapshot:snapshotVersion,recovery,expiresAt:Date.now()+60_000,execute:executeConfirmed};
            confirmation.hidden=false; confirmAction.disabled=false; syncControls();
            confirmationTimer=setTimeout(()=>clearConfirmation("Az előnézet lejárt. Nem küldtünk Twitch-kérést."),60_001);
            confirmAction.focus();
          });
          async function executeConfirmed() {
            if (loading || !fresh || accessInvalidated || incomplete || !controls.contains(action) ||
                !section.isConnected || section.closest("[hidden]") || (writeFence&&!recovery))return;
            loading = true; fresh = false; recoveryNotice = ""; syncControls(); updateReloadButton();
            status.textContent = recovery ? `${type}: pontos Twitch-ellenőrzés folyamatban, új provider-módosítás nélkül…` : `${type} EventSub-művelet folyamatban…`;
            try {
              const body = operation === "delete" ? {id:exactId,confirmed:true,expectedBroadcasterId:sourceId} :
                {type,confirmed:true,expectedBroadcasterId:sourceId,
                 ...(recovery?{expectedSubscriptionId:exactId,...(operation==="recover_create"?{recoverCorrelation:true}:{reconcileDeletion:true})}:{})};
              const result = await api("/api/integrations/twitch/eventsub", { method: operation === "delete" ? "DELETE" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
              if (recovery) {
                if (result?.providerWrite !== false || (operation==="recover_create" ?
                    result.recovered!==true || result.subscription?.id!==exactId : result.reconciled!==true || result.subscriptionId!==exactId))
                  throw new Error("TWITCH_EVENTSUB_WRITE_UNCERTAIN");
                // Even when recovery succeeds, an earlier uncertain provider
                // write remains fenced for this page. The fresh status—not
                // client guesses—determines any future explicit action.
                recoveryNotice = operation === "recover_create" ? "A helyi webhook-kapcsolatot a pontos Twitch-azonosító igazolta; új webhook nem jött létre." :
                  "A Twitch pontos lekérdezése már nem tartalmazza az előfizetést; a helyi törlési állapot lezárult. Új törlést nem küldtünk.";
              }
              status.textContent = recoveryNotice || `${type}: a Twitch feldolgozta a webhook-előfizetési kérelmet.`;
              lastRequestedAt = 0; loading = false; updateReloadButton(); await load();
            } catch (cause) {
              if(twitchWriteAccessChanged(cause)){writeFence=true;accessInvalidated=true;list.replaceChildren();events.replaceChildren();status.textContent=twitchWriteAccessMessage(cause);
              }else if(cause instanceof TypeError||["TWITCH_EVENTSUB_WRITE_UNCERTAIN","TWITCH_EVENTSUB_ALREADY_EXISTS","TWITCH_EVENTSUB_CORRELATION_BLOCKED","TWITCH_EVENTSUB_SUBSCRIPTION_NOT_FOUND"].includes(cause?.message)){
                writeFence=true;
                status.textContent=recovery?"Az egyeztetés még nem igazolható. Nem küldtünk új létrehozási vagy törlési kérést. Frissítsd az állapotot, mielőtt újra ellenőriznéd.":cause.message==="TWITCH_EVENTSUB_WRITE_UNCERTAIN"?"A Twitch webhook-művelet eredménye bizonytalan. Ne ismételd meg: ellenőrizd a Twitch előfizetést és frissítsd az állapotot. Ha elérhető, a pontos egyeztetést válaszd.":cause.message==="TWITCH_EVENTSUB_ALREADY_EXISTS"?"Az előfizetés már létezik. Ellenőrizd a Twitch állapotát és töltsd újra az oldalt.":"Az előfizetés művelete nem igazolható; frissítsd az állapotot, ne ismételd meg a módosítást.";
              }else if (recovery) {
                status.textContent = "A Twitch pontos lekérdezése nem sikerült. Új módosítást nem küldtünk; frissítsd az állapotot.";
              }else {
                fresh=true;
                status.textContent = cause?.message === "TWITCH_EVENTSUB_NOT_CONFIGURED" ? "A webhook titkos kulcsa nincs beállítva a szerveren; előfizetés nem jött létre." : cause?.message === "TWITCH_EVENTSUB_CALLBACK_CONFLICT" ? "Ehhez az eseménytípushoz már más webhook-végpont tartozik. Előbb ellenőrizd azt a Twitch alkalmazás kezelőfelületén." : "A Twitch nem fogadta el a webhook-műveletet. Ellenőrizd az előfizetés állapotát, majd próbáld újra.";
              }
            } finally { loading = false; syncControls(); updateReloadButton(); }
          }
          controls.append(action);
        }
        for (const item of rows) {
          const entry = element("article", "eventsub-entry");
          entry.append(element("strong", "", item.type), element("span", "", `v${item.version} · ${item.transportMethod} · ${item.status} · ${item.managedByThisSite ? "az oldal kezeli" : "nem ez a modul kezeli"}`),
            element("span", "", `Költség: ${Number(item.cost)} · Létrehozva: ${new Intl.DateTimeFormat("hu-HU", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.createdAt))}`));
          list.append(entry);
        }
        events.replaceChildren();
        const eventRows = Array.isArray(result.events) ? result.events.slice(0, 50) : [];
        for (const item of eventRows) {
          if (!item || typeof item.id !== "string" || typeof item.type !== "string" || !["stream.online", "stream.offline", "channel.update"].includes(item.type) || typeof item.receivedAt !== "string") continue;
          const entry = element("article", "eventsub-entry");
          const detail = item.event && typeof item.event === "object" ? item.event : {};
          entry.append(element("strong", "", item.type), element("span", "", `${typeof detail.title === "string" ? detail.title : typeof detail.category_name === "string" ? detail.category_name : "Csatornaesemény"} · ${new Intl.DateTimeFormat("hu-HU", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.receivedAt))}`));
          events.append(entry);
        }
        status.textContent = result.truncated ? `Az első ${result.total} előfizetés látható; a Twitch oldaljelzője miatt a lista részleges.` : rows.length ? `Ezen a webhelyen ${rows.length} előfizetés (${rows.filter(item => item.status === "enabled").length} aktív).` : "Ezen a webhelyen nem található saját EventSub-előfizetés ehhez a csatornához.";
        if (recoveryNotice) status.textContent += " " + recoveryNotice;
        if (correlated) status.textContent += " Csak pontosan igazolható webhook-művelet engedélyezett. A létrehozás vagy törlés ellenőrzése nem küld új Twitch-módosítást; a zárolt állapot nem jelent újralétrehozási engedélyt.";
        if(writeFence)status.textContent+=" Korábbi bizonytalan vagy elavult művelet miatt új módosítás tiltva. Csak a friss állapot által felajánlott pontos egyeztetést válaszd.";
        if (result.truncated) status.textContent+=" A módosítás részleges listából nem engedélyezett.";
        if (!result.webhookConfigured) status.textContent += " A webhooktitok még nincs beállítva, ezért az előfizetésgombok tiltva vannak.";
        if (!eventRows.length) events.append(element("p", "card-help", "Még nincs rögzített csatornaesemény."));
        fresh = true;
      } catch (cause) {
        incomplete=true;list.replaceChildren();events.replaceChildren();
        if(twitchWriteAccessChanged(cause)){writeFence=true;accessInvalidated=true;}
        controls.querySelectorAll("button").forEach(button=>button.disabled=true);
        const message = cause?.message;
        status.textContent = message === "UNAUTHORIZED" ? "A munkamenet lejárt. Jelentkezz be újra." : message === "TWITCH_EVENTSUB_AUTHORIZATION_FAILED" ? "A Twitch alkalmazáshitelesítése nem sikerült. Ellenőrizd a Twitch API-kapcsolatot." : message === "TWITCH_EVENTSUB_RATE_LIMITED" ? "A Twitch API ideiglenes kéréskorlátot jelzett; próbáld meg később." : "Az EventSub állapota most nem kérdezhető le. Próbáld meg később.";
      } finally { loading = false; syncControls(); updateReloadButton(); }
    }
    void load();
  }

  function renderTwitchPolls(card, canReadPolls, canManagePolls, source) {
    const sourceId=typeof source?.id==="string"&&/^\d{1,32}$/u.test(source.id)?source.id:null;
    canManagePolls=canManagePolls&&!!sourceId;
    const section = element("section", "twitch-polls");
    section.setAttribute("aria-labelledby", "twitch-polls-title");
    const heading = element("h3", "", "Twitch-szavazások");
    heading.id = "twitch-polls-title";
    const message = element("p", "poll-status", "Twitch-szavazások betöltése…");
    message.setAttribute("role", "status"); message.setAttribute("aria-live", "polite");
    const list = element("div", "poll-list");
    const reload = element("button", "action", "Twitch-szavazások frissítése"); reload.type = "button";
    const more = element("button", "action", "Korábbi szavazások betöltése"); more.type = "button"; more.hidden = true;
    section.append(heading, message);
    if (!canReadPolls) {
      message.textContent = "A Twitch-szavazások megtekintéséhez és kezeléséhez channel:read:polls vagy channel:manage:polls engedélyezése szükséges.";
      const reconnect = element("a", "action primary", "Twitch-szavazások engedélyezése"); reconnect.href = taskPermissionHref(taskById("polls-read"));
      section.append(reconnect);reload.disabled=true;
    } else if(!canManagePolls) {
      const notice=element("p","card-help","Csak olvasható hozzáférés: indításhoz és lezáráshoz külön kezelési engedély szükséges.");
      const reconnect=element("a","action","Kezelési engedély megadása");reconnect.href=taskPermissionHref(taskById("polls-write"));section.append(notice,reconnect);
    }

    const form = element("div", "poll-composer"); form.hidden = !canManagePolls;
    form.setAttribute("aria-label", "Új Twitch-szavazás");
    const label = (text, control) => { const wrapper = element("label", "broadcast-label", text); wrapper.append(control); return wrapper; };
    const title = element("input", "broadcast-title"); title.type = "text"; title.maxLength = 60; title.autocomplete = "off";
    title.setAttribute("aria-label", "Twitch-szavazás kérdése");
    const titleLabel = label("Kérdés (legfeljebb 60 karakter)", title);
    const choices = element("div", "poll-choice-inputs");
    const makeChoice = (index) => { const input = element("input", "broadcast-title"); input.type = "text"; input.maxLength = 25; input.autocomplete = "off"; input.setAttribute("aria-label", `Twitch-szavazási válasz ${index + 1}`); return input; };
    choices.append(makeChoice(0), makeChoice(1));
    const choiceActions = element("div", "poll-actions");
    const addChoice = element("button", "action", "Válasz hozzáadása"); addChoice.type = "button";
    const removeChoice = element("button", "action", "Utolsó válasz törlése"); removeChoice.type = "button"; removeChoice.disabled = true;
    choiceActions.append(addChoice, removeChoice);
    const duration = element("input", "broadcast-title"); duration.type = "number"; duration.min = "15"; duration.max = "1800"; duration.step = "1"; duration.value = "300";
    duration.setAttribute("aria-label", "Twitch-szavazás időtartama másodpercben");
    const durationLabel = label("Időtartam (15–1800 másodperc)", duration);
    const points = element("input"); points.type = "checkbox"; points.setAttribute("aria-label", "Csatornapontos extra szavazás engedélyezése");
    const pointsLabel = element("label", "poll-points-toggle"); pointsLabel.append(points, element("span", "", "Többszöri szavazás csatornapontért"));
    const pointsCost = element("input", "broadcast-title"); pointsCost.type = "number"; pointsCost.min = "1"; pointsCost.max = "1000000"; pointsCost.step = "1"; pointsCost.value = "100"; pointsCost.disabled = true;
    pointsCost.setAttribute("aria-label", "Többletszavazat csatornapontköltsége");
    const pointsCostLabel = label("Költség egy extra szavazatért", pointsCost);
    const create = element("button", "action primary", "Szavazás indítása a Twitchen"); create.type = "button";
    form.append(titleLabel, choices, choiceActions, durationLabel, pointsLabel, pointsCostLabel, create);
    if (canManagePolls) section.append(form);
    section.append(reload, more, list);
    card.append(section);

    const filter=element("input","broadcast-title");filter.type="search";filter.maxLength=100;filter.setAttribute("aria-label","Szavazás szűrése a betöltött előzményekben");filter.placeholder="Keresés a betöltött előzményekben";
    const history=element("div","poll-actions");history.setAttribute("role","group");history.setAttribute("aria-label","Szavazás előzmények");
    const statusFilter=element("select","broadcast-title");statusFilter.setAttribute("aria-label","Szavazás állapotszűrő");
    for(const [value,name] of [["all","Minden állapot"],["active","Folyamatban"],["closed","Lezárt"]]){const option=element("option","",name);option.value=value;statusFilter.append(option);}
    history.append(filter,statusFilter); if(canReadPolls)section.insertBefore(history,list);
    const lookup=element("details","card-help");lookup.append(element("summary","","Pontos azonosító keresése"));
    const lookupId=element("input","broadcast-title");lookupId.type="text";lookupId.maxLength=36;lookupId.setAttribute("aria-label","Szavazás Twitch-azonosító");
    const lookupButton=element("button","action","Azonosító keresése");lookupButton.type="button";
    const lookupResult=element("p","card-help");lookupResult.setAttribute("role","status");lookupResult.setAttribute("aria-live","polite");lookup.append(lookupId,lookupButton,lookupResult);
    if(canReadPolls)section.insertBefore(lookup,list);
    lookupButton.onclick=async()=>{
      const id=lookupId.value.trim();
      if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/iu.test(id)){lookupResult.textContent="Érvényes Twitch-azonosító szükséges.";return;}
      lookupButton.disabled=true;lookupResult.textContent="Keresés…";
      try{const result=await api("/api/integrations/twitch/polls?id="+encodeURIComponent(id));
        if(!Array.isArray(result?.items)||result.items.length>1||result.items.some(item=>item.id!==id))throw new Error("invalid");
        const item=result.items[0];lookupResult.textContent=item?item.title+" · "+item.status+" · "+item.choices.map(x=>x.title).join(" / "):"Nincs találat a kapcsolt csatornában.";
      }catch{lookupResult.textContent="Nincs találat vagy a Twitch-adatok nem érhetők el.";}finally{lookupButton.disabled=false;}
    };
    const presetRow=element("div","permission-presets");presetRow.setAttribute("role","group");presetRow.setAttribute("aria-label","Szavazás sablonok");
    presetRow.append(element("p","card-help","Csak a szerkesztőt tölti ki; az indítás külön művelet."));
    for(const [name,question,options,seconds] of [["Gyors döntés","Folytassuk? ",["Igen","Nem"],60],["Következő játék","Melyik játékkal folytassuk?",["Akció","Stratégia","Közösségi"],180],["Visszajelzés","Tetszett a mai adás?",["Igen","Még fejlődhet"],120]] ){
      const button=element("button","action",name+" sablon");button.type="button";button.onclick=()=>{
        if(loading||writing||writeUnknown)return;
        title.value=question.trim();choices.replaceChildren(...options.map((value,i)=>{const control=makeChoice(i);control.value=value;return control;})); duration.value=String(seconds);
        points.checked=false;pointsCost.value="100";
        writeControls();title.focus();
      };presetRow.append(button);
    }
    if(canManagePolls)form.prepend(presetRow);

    let cursor = null, loading = false, writing = false, writeUnknown = false, sourceChanged=false, readReady=false;
    const known = new Map();
    const writeControls = () => {
      for(const b of presetRow.querySelectorAll("button"))b.disabled=loading||writing||writeUnknown;
      create.disabled = !readReady || loading || writing || writeUnknown || Array.from(known.values()).some(poll => poll.status === "ACTIVE");
      for (const button of section.querySelectorAll(".poll-end")) button.disabled = !readReady || loading || writing || writeUnknown;
      addChoice.disabled = choices.children.length >= 5 || loading || writing || writeUnknown;
      removeChoice.disabled = choices.children.length <= 2 || loading || writing || writeUnknown;
      for (const control of form.querySelectorAll("input")) control.disabled = loading || writing || writeUnknown || (control === pointsCost && !points.checked);
      reload.disabled = loading || !canReadPolls;
      more.disabled = loading;
    };
    const explain = (cause) => ({
      TWITCH_CONNECTION_CHANGED:"A kapcsolt Twitch-fiók megváltozott; töltsd újra az oldalt.",
      TWITCH_WRITE_RESULT_ACCESS_CHANGED:"A művelet eredménye nem igazolható. Ne ismételd meg; ellenőrizd a Twitch állapotát és töltsd újra az oldalt.",
      TWITCH_POLL_SCOPE_REQUIRED: "A Twitch-kapcsolat nem kapta meg a szükséges channel:read:polls vagy channel:manage:polls engedélyt.",
      TWITCH_REAUTHORIZATION_REQUIRED: "A Twitch-kapcsolat lejárt vagy az ellenőrzése nem sikerült. Csatlakozz újra, majd frissíts.",
      TWITCH_POLL_RATE_LIMITED: "A Twitch korlátozta a kéréseket. Próbáld meg később.",
      TWITCH_POLL_RESULT_UNCONFIRMED: "A Twitch kérését elküldtük, de az eredmény nem igazolható. Ne indítsd újra; frissítsd a listát az állapot ellenőrzéséhez.",
      TWITCH_POLL_NOT_ACTIVE: "Ez a szavazás már nem aktív. Frissítsd a listát.",
      TWITCH_POLL_PROVIDER_REJECTED: "A Twitch elutasította ezt a szavazást. Az adott csatorna jogosultsága vagy funkció-eligibilitása korlátozhatja a műveletet.",
      TWITCH_POLL_NOT_FOUND: "A Twitch nem találta ezt a szavazást. Frissítsd a listát.",
      TWITCH_POLL_INVALID_REQUEST: "Ellenőrizd a kérdést, a 2–5 különböző választ és az időtartamot.",
      TWITCH_POLL_TIMEOUT: "A Twitch nem válaszolt időben. Frissítsd a listát az állapot ellenőrzéséhez.",
      TWITCH_POLL_UNAVAILABLE: "A Twitch-szavazások most nem érhetők el. Próbáld meg később."
    }[cause?.message] || "A Twitch-szavazás művelete nem sikerült. Frissítsd az állapotot.");
    const write = async (path, body, successText) => {
      if(!canManagePolls||writing||writeUnknown||!readReady)return;
      writing = true; writeControls();
      try {
        const result = await api(path, { method: "POST", headers: { Origin: location.origin, "Content-Type": "application/json" }, body: JSON.stringify({...body,confirmed:true,expectedBroadcasterId:sourceId}) });
        if (result?.poll?.id) {
          known.set(result.poll.id, result.poll);
          renderRows();
        }
        message.textContent = successText;
        await load(false);
      } catch (cause) {
        if(twitchWriteAccessChanged(cause)){sourceChanged=true;writeUnknown=true;}
        if (cause?.message === "TWITCH_POLL_RESULT_UNCONFIRMED" || cause?.message === "TWITCH_POLL_TIMEOUT" || cause?.message === "TWITCH_POLL_UNAVAILABLE" || cause instanceof TypeError) writeUnknown = true;
        message.textContent = cause instanceof TypeError ? "A művelet eredménye nem igazolható. Ne ismételd meg; ellenőrizd a Twitch állapotát." : twitchWriteAccessChanged(cause) && cause?.message !== "TWITCH_CONNECTION_CHANGED" ? twitchWriteAccessMessage(cause) : explain(cause);
      } finally { writing = false; writeControls(); }
    };
    const renderRows = () => {
      list.replaceChildren();
      for (const poll of known.values()) {
        const active=poll.status==="ACTIVE";
        if((statusFilter.value==="active"&&!active)||(statusFilter.value==="closed"&&active)||!poll.title.toLocaleLowerCase("hu-HU").includes(filter.value.trim().toLocaleLowerCase("hu-HU")))continue;
        const article = element("article", "poll-entry");
        const statusText = ({ ACTIVE: "Fut", COMPLETED: "Lezárult", TERMINATED: "Lezárt", ARCHIVED: "Archivált", MODERATED: "Moderált", INVALID: "Érvénytelen" })[poll.status] || "Ismeretlen";
        const header = element("div", "poll-entry-head"); header.append(element("h4", "", poll.title), element("span", "pill", statusText)); article.append(header);
        const totalVotes = poll.choices.reduce((sum, choice) => sum + choice.votes, 0);
        const outcomes = element("ol", "poll-outcomes");
        for (const choice of poll.choices) {
          const item = element("li", "poll-outcome");
          const count = choice.votes;
          const share = totalVotes ? Math.round(count / totalVotes * 100) : 0;
          item.append(element("span", "poll-outcome-title", choice.title), element("span", "poll-outcome-count", `${count.toLocaleString("hu-HU")} szavazat · ${share}% (${choice.channelPointsVotes.toLocaleString("hu-HU")} csatornapontos)`));
          const progress = element("progress", "poll-progress"); progress.max = Math.max(totalVotes, 1); progress.value = count; progress.setAttribute("aria-label", `${choice.title}: ${share}%`); item.append(progress);
          outcomes.append(item);
        }
        article.append(outcomes);
        const details = element("p", "card-help", `${poll.duration} mp · ${poll.channelPointsVotingEnabled ? `extra csatornapontos szavazat: ${poll.channelPointsPerVote.toLocaleString("hu-HU")} pont` : "csatornapontos extra szavazás nélkül"}`);
        article.append(details);
        if (["ACTIVE","COMPLETED","TERMINATED"].includes(poll.status) && canManagePolls) {
          const actions = element("div", "poll-actions");
          for (const [status, text] of [["TERMINATED", "Lezárás és eredmény megjelenítése"], ["ARCHIVED", "Lezárás és archiválás"]]) {
            if(status==="TERMINATED"&&poll.status!=="ACTIVE")continue;
            const button = element("button", "action poll-end", poll.status==="ACTIVE"?text:"Lezárt szavazás archiválása"); button.type = "button";
            button.addEventListener("click", async () => {
              if (!window.confirm(status === "TERMINATED" ? "Lezárod ezt a Twitch-szavazást és megjeleníted az eredményt a chatben?" : "Lezárod és archiválod ezt a Twitch-szavazást? Az eredmény eltűnik a chatből.")) return;
              await write("/api/integrations/twitch/polls", { action: "end", id: poll.id, status }, status === "TERMINATED" ? "A szavazást lezártuk." : "A szavazást lezártuk és archiváltuk.");
            });
            actions.append(button);
          }
          article.append(actions);
        }
        const metadata=element("p","card-help");
        metadata.append(element("span","","Indítás: "+escapeDate(poll.startedAt).replace(/^Utoljára ellenőrizve: /,"")),element("code",""," · ID: "+poll.id));article.append(metadata);
        list.append(article);
      }
      if(!list.children.length&&known.size)list.append(element("p","card-help","Nincs találat a betöltött előzményekben."));
      writeControls();
    };
    const load = async (append = false) => {
      if (!canReadPolls || loading) return;
      loading = true; writeControls();
      if (!append) { cursor = null; readReady=false;message.textContent = "Twitch-szavazások frissítése…"; }
      try {
        const query = append && cursor ? `?after=${encodeURIComponent(cursor)}` : "";
        const result = await api(`/api/integrations/twitch/polls${query}`);
        if (!Array.isArray(result?.items) || (result.cursor !== null && typeof result.cursor !== "string")) throw new Error("TWITCH_POLL_INVALID_RESPONSE");
        if (!append) known.clear();
        for (const item of result.items) {
          if (!/^[0-9a-f-]{36}$/iu.test(String(item?.id || "")) || !Array.isArray(item?.choices) || item.choices.length < 2 || item.choices.length > 5) continue;
          known.set(item.id, item);
        }
        cursor = result.cursor;
        more.hidden = !cursor;
        if(!append){writeUnknown=sourceChanged;readReady=true;}
        renderRows();
        message.textContent = known.size ? `${known.size} Twitch-szavazás betöltve.` : "Még nincs Twitch-szavazás a csatornán.";
      } catch (cause) {
        if(twitchWriteAccessChanged(cause)){sourceChanged=true;writeUnknown=true;}
        message.textContent = twitchWriteAccessChanged(cause) ? twitchWriteAccessMessage(cause) : explain(cause);
      } finally { loading = false; writeControls(); }
    };
    addChoice.addEventListener("click", () => { if (choices.children.length < 5) { choices.append(makeChoice(choices.children.length)); writeControls(); } });
    removeChoice.addEventListener("click", () => { if (choices.children.length > 2) { choices.lastElementChild.remove(); writeControls(); } });
    points.addEventListener("change", () => { pointsCost.disabled = !points.checked; });
    create.addEventListener("click", async () => {
      const entries = Array.from(choices.querySelectorAll("input"), input => ({ title: input.value.trim() }));
      const durationValue = Number(duration.value), pointsValue = points.checked ? Number(pointsCost.value) : 0;
      if (!title.value.trim() || entries.length < 2 || entries.some(choice => !choice.title) || !Number.isInteger(durationValue) || durationValue < 15 || durationValue > 1800 ||
          (points.checked && (!Number.isInteger(pointsValue) || pointsValue < 1 || pointsValue > 1_000_000))) {
        message.textContent = explain({ message: "TWITCH_POLL_INVALID_REQUEST" }); return;
      }
      if(!sourceId||!window.confirm(`Elindítod ezt a Twitch-szavazást a kapcsolt Twitch-fiókon (Twitch ID: ${sourceId})?`))return;
      await write("/api/integrations/twitch/polls", { action: "create", title: title.value, choices: entries, duration: durationValue, channelPointsVotingEnabled: points.checked, channelPointsPerVote: pointsValue }, "A Twitch-szavazás elindult.");
    });
    filter.addEventListener("input",renderRows);statusFilter.addEventListener("change",renderRows);
    reload.addEventListener("click", () => load(false));
    more.addEventListener("click", () => load(true));
    if (canReadPolls) load(false);
  }

  function renderTwitchPredictions(card, canReadPredictions, canManagePredictions, source) {
    const sourceId=typeof source?.id==="string"&&/^\d{1,32}$/u.test(source.id)?source.id:null;
    canManagePredictions=canManagePredictions&&!!sourceId;
    const section = element("section", "twitch-predictions");
    section.setAttribute("aria-labelledby", "twitch-predictions-title");
    const heading = element("h3", "", "Twitch-előrejelzések"); heading.id = "twitch-predictions-title";
    const message = element("p", "prediction-status", "Twitch-előrejelzések betöltése…");
    message.setAttribute("role", "status"); message.setAttribute("aria-live", "polite");
    const list = element("div", "prediction-list");
    const reload = element("button", "action", "Twitch-előrejelzések frissítése"); reload.type = "button";
    const more = element("button", "action", "Korábbi előrejelzések betöltése"); more.type = "button"; more.hidden = true;
    section.append(heading, message);
    if (!canReadPredictions) {
      message.textContent = "Az előrejelzések megtekintéséhez és kezeléséhez channel:read:predictions vagy channel:manage:predictions engedélyezése szükséges.";
      const reconnect = element("a", "action primary", "Twitch-előrejelzések engedélyezése"); reconnect.href = taskPermissionHref(taskById("predictions-read"));
      section.append(reconnect);reload.disabled=true;
    } else if(!canManagePredictions) {
      const notice=element("p","card-help","Csak olvasható hozzáférés: indításhoz és lezáráshoz külön kezelési engedély szükséges.");
      const reconnect=element("a","action","Kezelési engedély megadása");reconnect.href=taskPermissionHref(taskById("predictions-write"));section.append(notice,reconnect);
    }

    const form = element("div", "prediction-composer"); form.hidden = !canManagePredictions;
    form.setAttribute("aria-label", "Új Twitch-előrejelzés");
    const label = (text, control) => { const wrapper = element("label", "broadcast-label", text); wrapper.append(control); return wrapper; };
    const title = element("input", "broadcast-title"); title.type = "text"; title.maxLength = 45; title.autocomplete = "off";
    title.setAttribute("aria-label", "Twitch-előrejelzés kérdése");
    const outcomes = element("div", "prediction-outcome-inputs");
    const makeOutcome = index => { const input = element("input", "broadcast-title"); input.type = "text"; input.maxLength = 25; input.autocomplete = "off"; input.setAttribute("aria-label", `Twitch-előrejelzés kimenete ${index + 1}`); return input; };
    outcomes.append(makeOutcome(0), makeOutcome(1));
    const outcomeActions = element("div", "prediction-actions");
    const addOutcome = element("button", "action", "Kimenet hozzáadása"); addOutcome.type = "button";
    const removeOutcome = element("button", "action", "Utolsó kimenet törlése"); removeOutcome.type = "button"; removeOutcome.disabled = true;
    outcomeActions.append(addOutcome, removeOutcome);
    const duration = element("input", "broadcast-title"); duration.type = "number"; duration.min = "1"; duration.max = "1800"; duration.step = "1"; duration.value = "300";
    duration.setAttribute("aria-label", "Twitch-előrejelzés időtartama másodpercben");
    const durationLabel = label("Időtartam (1–1800 másodperc)", duration);
    const create = element("button", "action primary", "Előrejelzés indítása a Twitchen"); create.type = "button";
    const eligibility = element("p", "card-help", "A Twitch-előrejelzések Affiliate vagy Partner csatornán érhetők el. A kimenetek Channel Points fogadást és nyereményt indítanak.");
    form.append(label("Kérdés (legfeljebb 45 karakter)", title), outcomes, outcomeActions, durationLabel, eligibility, create);
    if (canManagePredictions) section.append(form);
    section.append(reload, more, list);
    card.append(section);

    const filter=element("input","broadcast-title");filter.type="search";filter.maxLength=100;filter.setAttribute("aria-label","Előrejelzés szűrése a betöltött előzményekben");filter.placeholder="Keresés a betöltött előzményekben";
    const history=element("div","poll-actions");history.setAttribute("role","group");history.setAttribute("aria-label","Előrejelzés előzmények");
    const statusFilter=element("select","broadcast-title");statusFilter.setAttribute("aria-label","Előrejelzés állapotszűrő");
    for(const [value,name] of [["all","Minden állapot"],["active","Folyamatban"],["closed","Lezárt"]]){const option=element("option","",name);option.value=value;statusFilter.append(option);}
    history.append(filter,statusFilter); if(canReadPredictions)section.insertBefore(history,list);
    const lookup=element("details","card-help");lookup.append(element("summary","","Pontos azonosító keresése"));
    const lookupId=element("input","broadcast-title");lookupId.type="text";lookupId.maxLength=36;lookupId.setAttribute("aria-label","Előrejelzés Twitch-azonosító");
    const lookupButton=element("button","action","Azonosító keresése");lookupButton.type="button";
    const lookupResult=element("p","card-help");lookupResult.setAttribute("role","status");lookupResult.setAttribute("aria-live","polite");lookup.append(lookupId,lookupButton,lookupResult);
    if(canReadPredictions)section.insertBefore(lookup,list);
    lookupButton.onclick=async()=>{
      const id=lookupId.value.trim();
      if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/iu.test(id)){lookupResult.textContent="Érvényes Twitch-azonosító szükséges.";return;}
      lookupButton.disabled=true;lookupResult.textContent="Keresés…";
      try{const result=await api("/api/integrations/twitch/predictions?id="+encodeURIComponent(id));
        if(!Array.isArray(result?.items)||result.items.length>1||result.items.some(item=>item.id!==id))throw new Error("invalid");
        const item=result.items[0];lookupResult.textContent=item?item.title+" · "+item.status+" · "+item.outcomes.map(x=>x.title).join(" / "):"Nincs találat a kapcsolt csatornában.";
      }catch{lookupResult.textContent="Nincs találat vagy a Twitch-adatok nem érhetők el.";}finally{lookupButton.disabled=false;}
    };
    const presetRow=element("div","permission-presets");presetRow.setAttribute("role","group");presetRow.setAttribute("aria-label","Előrejelzés sablonok");
    presetRow.append(element("p","card-help","Csak a szerkesztőt tölti ki; az indítás külön művelet."));
    for(const [name,question,options,seconds] of [["Sikeres kihívás","Sikerül a kihívás?",["Igen","Nem"],120],["Következő kör","Mi lesz a következő kör eredménye?",["Győzelem","Vereség","Döntetlen"],180]] ){
      const button=element("button","action",name+" sablon");button.type="button";button.onclick=()=>{
        if(loading||writing||writeUnknown)return;
        title.value=question.trim();outcomes.replaceChildren(...options.map((value,i)=>{const control=makeOutcome(i);control.value=value;return control;})); duration.value=String(seconds);
        writeControls();title.focus();
      };presetRow.append(button);
    }
    if(canManagePredictions)form.prepend(presetRow);

    let cursor = null, loading = false, writing = false, writeUnknown = false, sourceChanged=false, readReady=false;
    const known = new Map();
    const writeControls = () => {
      for(const b of presetRow.querySelectorAll("button"))b.disabled=loading||writing||writeUnknown;
      create.disabled = !readReady || loading || writing || writeUnknown || Array.from(known.values()).some(prediction => ["ACTIVE","LOCKED"].includes(prediction.status));
      for (const button of section.querySelectorAll(".prediction-end")) button.disabled = !readReady || loading || writing || writeUnknown;
      addOutcome.disabled = outcomes.children.length >= 10 || loading || writing || writeUnknown;
      removeOutcome.disabled = outcomes.children.length <= 2 || loading || writing || writeUnknown;
      for (const control of form.querySelectorAll("input")) control.disabled = loading || writing || writeUnknown;
      reload.disabled = loading || !canReadPredictions; more.disabled = loading;
    };
    const explain = cause => ({
      TWITCH_CONNECTION_CHANGED:"A kapcsolt Twitch-fiók megváltozott; töltsd újra az oldalt.",
      TWITCH_WRITE_RESULT_ACCESS_CHANGED:"A művelet eredménye nem igazolható. Ne ismételd meg; ellenőrizd a Twitch állapotát és töltsd újra az oldalt.",
      TWITCH_PREDICTION_SCOPE_REQUIRED: "A kapcsolt Twitch-fiók nem kapta meg a szükséges channel:read:predictions vagy channel:manage:predictions engedélyt.",
      TWITCH_REAUTHORIZATION_REQUIRED: "A Twitch-hozzáférés lejárt vagy újraengedélyezés szükséges. Csatlakozz újra, majd frissíts.",
      TWITCH_PREDICTION_RATE_LIMITED: "A Twitch korlátozta az előrejelzés kéréseit. Próbáld később.",
      TWITCH_PREDICTION_RESULT_UNCONFIRMED: "A Twitch-módosítás eredménye nem igazolható. Ne ismételd meg; frissítsd a listát az állapot ellenőrzéséhez.",
      TWITCH_PREDICTION_INVALID_TRANSITION: "Az előrejelzés Twitch-oldali állapota közben megváltozott. Frissítsd az előrejelzéseket.",
      TWITCH_PREDICTION_OUTCOME_NOT_FOUND: "A nyertes kimenet már nem található a friss Twitch-állapotban. Frissítsd és válassz újra.",
      TWITCH_PREDICTION_NOT_FOUND: "A Twitch nem találta ezt az előrejelzést. Frissítsd a listát.",
      TWITCH_PREDICTION_PROVIDER_REJECTED: "A Twitch elutasította ezt a műveletet. Ellenőrizd a jogosultságot és hogy a csatorna Affiliate vagy Partner-e.",
      TWITCH_PREDICTION_INVALID_REQUEST: "Ellenőrizd a kérdést, a 2–10 különböző kimenetet és az 1–1800 másodperces időtartamot.",
      TWITCH_PREDICTION_TIMEOUT: "A Twitch nem válaszolt időben. Frissítsd a listát az állapot ellenőrzéséhez.",
      TWITCH_PREDICTION_UNAVAILABLE: "A Twitch-előrejelzések most nem érhetők el. Próbáld később."
    }[cause?.message] || "A Twitch-előrejelzés művelete nem sikerült. Frissítsd az állapotot.");
    const write = async (body, successText) => {
      if (!canManagePredictions || writing || writeUnknown || !readReady) return;
      writing = true; writeControls();
      try {
        const result = await api("/api/integrations/twitch/predictions", { method: "POST", headers: { Origin: location.origin, "Content-Type": "application/json" }, body: JSON.stringify({...body,confirmed:true,expectedBroadcasterId:sourceId}) });
        if (result?.prediction?.id) { known.set(result.prediction.id, result.prediction); renderRows(); }
        message.textContent = successText;
        await load(false);
      } catch (cause) {
        if(twitchWriteAccessChanged(cause)){sourceChanged=true;writeUnknown=true;}
        if (["TWITCH_PREDICTION_RESULT_UNCONFIRMED", "TWITCH_PREDICTION_TIMEOUT", "TWITCH_PREDICTION_UNAVAILABLE"].includes(cause?.message) || cause instanceof TypeError) writeUnknown = true;
        message.textContent = cause instanceof TypeError ? "A művelet eredménye nem igazolható. Ne ismételd meg; ellenőrizd a Twitch állapotát." : twitchWriteAccessChanged(cause) && cause?.message !== "TWITCH_CONNECTION_CHANGED" ? twitchWriteAccessMessage(cause) : explain(cause);
      } finally { writing = false; writeControls(); }
    };
    const renderRows = () => {
      list.replaceChildren();
      for (const prediction of known.values()) {
        const active=prediction.status==="ACTIVE"||prediction.status==="LOCKED";
        if((statusFilter.value==="active"&&!active)||(statusFilter.value==="closed"&&active)||!prediction.title.toLocaleLowerCase("hu-HU").includes(filter.value.trim().toLocaleLowerCase("hu-HU")))continue;
        const article = element("article", "prediction-entry");
        const statusText = ({ ACTIVE: "Fogadás nyitva", LOCKED: "Fogadás lezárva", RESOLVED: "Eredmény kihirdetve", CANCELED: "Visszatérítve" })[prediction.status] || "Ismeretlen";
        const header = element("div", "prediction-entry-head"); header.append(element("h4", "", prediction.title), element("span", "pill", statusText)); article.append(header);
        const results = element("ol", "prediction-outcomes");
        const totalPoints=prediction.outcomes.reduce((sum,outcome)=>sum+Number(outcome.channelPoints),0);
        for (const outcome of prediction.outcomes) {
          const item = element("li", "prediction-outcome");
          const winning = prediction.winningOutcomeId === outcome.id;
          item.append(element("span", "prediction-outcome-title", `${outcome.title}${winning ? " · Nyertes" : ""}`));
          item.append(element("span", "prediction-outcome-count", `${Number(outcome.users).toLocaleString("hu-HU")} résztvevő · ${Number(outcome.channelPoints).toLocaleString("hu-HU")} pont`));
          const share=totalPoints?Math.round(Number(outcome.channelPoints)/totalPoints*100):0;
          const progress=element("progress","poll-progress");progress.max=Math.max(totalPoints,1);progress.value=Number(outcome.channelPoints);progress.setAttribute("aria-label",outcome.title+": "+share+"% pontarány");item.append(progress);
          if (prediction.status === "LOCKED" && canManagePredictions) {
            const resolve = element("button", "action prediction-end", `${outcome.title} nyertesként kijelölése`); resolve.type = "button";
            resolve.addEventListener("click", async () => {
              if (!window.confirm(`A Twitch a kiválasztott kimenethez rendeli a nyertes pontokat. Eredmény: „${outcome.title}”. Biztosan kihirdeted?`)) return;
              await write({ action: "end", id: prediction.id, status: "RESOLVED", winningOutcomeId: outcome.id }, "Az előrejelzés eredményét kihirdettük.");
            });
            item.append(resolve);
          }
          results.append(item);
        }
        article.append(results, element("p", "card-help", `Időtartam: ${prediction.window} mp${prediction.lockedAt ? ` · lezárva: ${escapeDate(prediction.lockedAt).replace(/^Utoljára ellenőrizve: /, "")}` : ""}`));
        if (canManagePredictions && prediction.status === "ACTIVE") {
          const actions = element("div", "prediction-actions");
          const lock = element("button", "action prediction-end", "Fogadások lezárása"); lock.type = "button";
          lock.addEventListener("click", async () => { if (window.confirm("Lezárod a fogadásokat? Később nyertest kell választanod, vagy visszatérítheted a pontokat.")) await write({ action: "end", id: prediction.id, status: "LOCKED" }, "A fogadások lezárultak; a nyertes kijelöléséhez válaszd ki az eredményt."); });
          const cancel = element("button", "action danger prediction-end", "Előrejelzés megszakítása és visszatérítés"); cancel.type = "button";
          cancel.addEventListener("click", async () => { if (window.confirm("Megszakítod az előrejelzést? A Twitch visszatéríti a résztvevők Channel Points pontjait.")) await write({ action: "end", id: prediction.id, status: "CANCELED" }, "Az előrejelzést megszakítottuk és a Twitch visszatéríti a pontokat."); });
          actions.append(lock, cancel); article.append(actions);
        } else if (canManagePredictions && prediction.status === "LOCKED") {
          const cancel = element("button", "action danger prediction-end", "Megszakítás és visszatérítés"); cancel.type = "button";
          cancel.addEventListener("click", async () => { if (window.confirm("Megszakítod az előrejelzést? A Twitch visszatéríti a pontokat.")) await write({ action: "end", id: prediction.id, status: "CANCELED" }, "Az előrejelzést megszakítottuk és a Twitch visszatéríti a pontokat."); });
          article.append(cancel);
        }
        const metadata=element("p","card-help");
        metadata.append(element("span","","Indítás: "+escapeDate(prediction.createdAt).replace(/^Utoljára ellenőrizve: /,"")),element("code",""," · ID: "+prediction.id));article.append(metadata);
        list.append(article);
      }
      if(!list.children.length&&known.size)list.append(element("p","card-help","Nincs találat a betöltött előzményekben."));
      writeControls();
    };
    const load = async (append = false) => {
      if (!canReadPredictions || loading) return;
      loading = true; writeControls();
      if (!append) { cursor = null; readReady=false;message.textContent = "Twitch-előrejelzések frissítése…"; }
      try {
        const query = append && cursor ? `?after=${encodeURIComponent(cursor)}` : "";
        const result = await api(`/api/integrations/twitch/predictions${query}`);
        if (!Array.isArray(result?.items) || (result.cursor !== null && typeof result.cursor !== "string")) throw new Error("TWITCH_PREDICTION_INVALID_RESPONSE");
        if (!append) known.clear();
        for (const item of result.items) if (/^[0-9a-f-]{36}$/iu.test(String(item?.id || "")) && Array.isArray(item?.outcomes) && item.outcomes.length >= 2 && item.outcomes.length <= 10) known.set(item.id, item);
        cursor = result.cursor; more.hidden = !cursor; if(!append){writeUnknown=sourceChanged;readReady=true;} renderRows();
        message.textContent = known.size ? `${known.size} Twitch-előrejelzés betöltve.` : "Még nincs Twitch-előrejelzés a csatornán.";
      } catch (cause) {
        if(twitchWriteAccessChanged(cause)){sourceChanged=true;writeUnknown=true;}
        message.textContent = twitchWriteAccessChanged(cause) ? twitchWriteAccessMessage(cause) : explain(cause);
      } finally { loading = false; writeControls(); }
    };
    addOutcome.addEventListener("click", () => { if (outcomes.children.length < 10) { outcomes.append(makeOutcome(outcomes.children.length)); writeControls(); } });
    removeOutcome.addEventListener("click", () => { if (outcomes.children.length > 2) { outcomes.lastElementChild.remove(); writeControls(); } });
    create.addEventListener("click", async () => {
      const rows = Array.from(outcomes.querySelectorAll("input"), input => ({ title: input.value.trim() }));
      const windowSeconds = Number(duration.value);
      if (!title.value.trim() || rows.length < 2 || rows.some(outcome => !outcome.title) || !Number.isInteger(windowSeconds) || windowSeconds < 1 || windowSeconds > 1800) {
        message.textContent = explain({ message: "TWITCH_PREDICTION_INVALID_REQUEST" }); return;
      }
      if(!sourceId||!window.confirm(`Elindítod ezt a Twitch-előrejelzést a kapcsolt Twitch-fiókon (Twitch ID: ${sourceId})?`))return;
      await write({ action: "create", title: title.value, outcomes: rows, window: windowSeconds }, "A Twitch-előrejelzés elindult.");
    });
    filter.addEventListener("input",renderRows);statusFilter.addEventListener("change",renderRows);
    reload.addEventListener("click", () => load(false)); more.addEventListener("click", () => load(true));
    if (canReadPredictions) load(false);
  }

  function renderTwitchChannelPoints(card, canReadRedemptions, canManageRedemptions, source) {
    const sourceId=typeof source?.id==="string"&&/^\d{1,32}$/u.test(source.id)?source.id:null;
    canManageRedemptions=canManageRedemptions&&!!sourceId;
    const section = element("section", "twitch-channel-points");
    section.setAttribute("aria-labelledby", "twitch-channel-points-title");
    const heading = element("h3", "", "Twitch-csatornapont-jutalmak és beváltások"); heading.id = "twitch-channel-points-title";
    const message = element("p", "points-status", "Twitch-jutalmak betöltése…");
    message.setAttribute("role", "status"); message.setAttribute("aria-live", "polite");
    const reload = element("button", "action", "Twitch-jutalmak frissítése"); reload.type = "button";
    const list = element("div", "points-rewards");
    const form = element("form", "points-composer"); form.setAttribute("aria-label", "Twitch csatornapont-jutalom szerkesztése");
    const inputLabel = (labelText, control) => { const wrapper = element("label", "broadcast-label", labelText); wrapper.append(control); return wrapper; };
    const title = element("input", "broadcast-title"); title.type = "text"; title.maxLength = 45; title.required = true; title.autocomplete = "off"; title.setAttribute("aria-label", "Jutalom neve");
    const cost = element("input", "broadcast-title"); cost.type = "number"; cost.min = "1"; cost.max = "1000000000"; cost.step = "1"; cost.required = true; cost.value = "1000"; cost.setAttribute("aria-label", "Jutalom csatornapont-költsége");
    const prompt = element("textarea", "points-prompt"); prompt.maxLength = 2000; prompt.setAttribute("aria-label", "Jutalom leírása és kérdése");
    const color = element("input", "points-color"); color.type = "color"; color.value = "#9147ff"; color.setAttribute("aria-label", "Jutalom háttérszíne");
    const enabled = element("input"); enabled.type = "checkbox"; enabled.checked = true; enabled.setAttribute("aria-label", "Jutalom engedélyezése");
    const userInput = element("input"); userInput.type = "checkbox"; userInput.setAttribute("aria-label", "A nézőnek szöveget kell megadnia");
    const paused = element("input"); paused.type = "checkbox"; paused.disabled = true; paused.setAttribute("aria-label", "Beváltások szüneteltetése");
    const skipQueue = element("input"); skipQueue.type = "checkbox"; skipQueue.setAttribute("aria-label", "Beváltás automatikus teljesítése");
    const maxStreamEnabled = element("input"); maxStreamEnabled.type = "checkbox"; maxStreamEnabled.setAttribute("aria-label", "Adásonkénti beváltási korlát bekapcsolása");
    const maxStream = element("input", "broadcast-title"); maxStream.type = "number"; maxStream.min = "0"; maxStream.max = String(Number.MAX_SAFE_INTEGER); maxStream.step = "1"; maxStream.value = "1"; maxStream.setAttribute("aria-label", "Adásonkénti beváltási korlát");
    const maxUserEnabled = element("input"); maxUserEnabled.type = "checkbox"; maxUserEnabled.setAttribute("aria-label", "Nézőnkénti adásonkénti korlát bekapcsolása");
    const maxUser = element("input", "broadcast-title"); maxUser.type = "number"; maxUser.min = "0"; maxUser.max = String(Number.MAX_SAFE_INTEGER); maxUser.step = "1"; maxUser.value = "1"; maxUser.setAttribute("aria-label", "Nézőnkénti adásonkénti korlát");
    const cooldownEnabled = element("input"); cooldownEnabled.type = "checkbox"; cooldownEnabled.setAttribute("aria-label", "Globális lehűlési idő bekapcsolása");
    const cooldown = element("input", "broadcast-title"); cooldown.type = "number"; cooldown.min = "0"; cooldown.max = "86400"; cooldown.step = "1"; cooldown.value = "60"; cooldown.setAttribute("aria-label", "Globális lehűlési idő másodpercben");
    const check = (text, control) => { const wrapper = element("label", "points-check"); wrapper.append(control, element("span", "", text)); return wrapper; };
    const formHeading = element("h4", "", "Új jutalom");
    const save = element("button", "action primary", "Jutalom létrehozása"); save.type = "submit";
    const cancelEdit = element("button", "action", "Szerkesztés megszakítása"); cancelEdit.type = "button"; cancelEdit.hidden = true;
    const limitFields = element("div", "points-field-grid");
    limitFields.append(inputLabel("Adásonkénti beváltások maximuma", maxStream), inputLabel("Nézőnkénti adásonkénti maximum", maxUser), inputLabel("Globális lehűlés (másodperc)", cooldown));
    const presets=element("div","permission-presets");presets.setAttribute("role","group");presets.setAttribute("aria-label","Jutalom gyorsbeállítások");
    presets.append(element("p","card-help","A gyorsbeállítás csak a szerkesztőt tölti ki. Mentés előtt módosíthatod a költséget, korlátokat és címet."));
    for(const preset of [
      {label:"Hidratálás sablon",title:"Igyál egy pohár vizet",cost:500,prompt:"Tarts egy rövid ivószünetet.",color:"#00b5ad",cooldown:120,user:false,max:10},
      {label:"Nézői kérdés",title:"Kérdezz valamit",cost:1000,prompt:"Írd be a kérdésed!",color:"#9147ff",cooldown:60,user:true,max:10},
      {label:"Játékválasztás",title:"Válassz következő játékot",cost:5000,prompt:"Melyik játékot ajánlod?",color:"#e5a000",cooldown:300,user:true,max:3},
      {label:"Kiemelt üdvözlés",title:"Kiemelt üdvözlés",cost:750,prompt:"Kit üdvözöljek?",color:"#d946ef",cooldown:60,user:true,max:20}
    ]){
      const button=element("button","action",preset.label);button.type="button";button.addEventListener("click",()=>{
        if(writesLocked||writesBusy||editingRewardId)return;resetEditor();title.value=preset.title;cost.value=String(preset.cost);prompt.value=preset.prompt;color.value=preset.color;userInput.checked=preset.user;enabled.checked=true;
        maxStreamEnabled.checked=true;maxStream.value=String(preset.max);maxUserEnabled.checked=true;maxUser.value="1";cooldownEnabled.checked=true;cooldown.value=String(preset.cooldown);skipQueue.checked=false;title.focus();
      });presets.append(button);
    }
    form.append(formHeading, presets, inputLabel("Jutalom neve (legfeljebb 45 karakter)", title), inputLabel("Költség csatornapontban", cost),
      inputLabel("Leírás / nézői kérdés", prompt), inputLabel("Háttérszín", color), limitFields,
      check("Jutalom aktív", enabled), check("A nézőnek választ kell megadnia", userInput), check("Beváltási sor kihagyása / automatikus teljesítés", skipQueue),
      check("Beváltások szüneteltetése (csak szerkesztéskor)", paused), check("Adásonkénti korlát", maxStreamEnabled),
      check("Nézőnkénti adásonkénti korlát", maxUserEnabled), check("Globális lehűlés", cooldownEnabled), save, cancelEdit);

    const queueHeading = element("h4", "", "Beváltási sor");
    const queueStatus = element("select", "broadcast-title"); queueStatus.setAttribute("aria-label", "Beváltások állapota");
    for (const [value, label] of [["UNFULFILLED", "Függő beváltások"], ["FULFILLED", "Teljesített beváltások"], ["CANCELED", "Visszatérített beváltások"]]) { const option = element("option", "", label); option.value = value; queueStatus.append(option); }
    const queueSort = element("select", "broadcast-title"); queueSort.setAttribute("aria-label", "Beváltások sorrendje");
    for (const [value, label] of [["OLDEST", "Legrégebbi elöl"], ["NEWEST", "Legújabb elöl"]]) { const option = element("option", "", label); option.value = value; queueSort.append(option); }
    const queueList = element("div", "points-redemptions");
    const queueMore = element("button", "action", "További beváltások"); queueMore.type = "button"; queueMore.hidden = true;
    const queue = element("div", "points-queue"); queue.hidden=true;
    const queueNotice=element("p","card-help");queueNotice.setAttribute("role","status");queueNotice.setAttribute("aria-live","polite");
    const bulk=element("div","points-actions");bulk.hidden=true;bulk.setAttribute("role","group");bulk.setAttribute("aria-label","Kijelölt beváltások kezelése");
    const bulkCount=element("span","","0 kijelölve"),selectVisible=element("button","action","Látható függők kijelölése"),clearSelection=element("button","action","Kijelölés törlése"),fulfillSelected=element("button","action","Kijelöltek teljesítése"),refundSelected=element("button","action danger","Kijelöltek visszatérítése");
    for(const b of [selectVisible,clearSelection,fulfillSelected,refundSelected])b.type="button";
    bulk.append(bulkCount,selectVisible,clearSelection,fulfillSelected,refundSelected);
    queue.append(queueHeading, queueStatus, queueSort, queueNotice, bulk, queueList, queueMore);
    const help = element("p", "card-help", "A Twitch a jutalmakat csak annál az alkalmazásnál engedi módosítani, amelyik létrehozta. A más alkalmazás által létrehozott jutalmak megjelennek, de innen nem kezelhetők. A Twitch-csatorna legfeljebb 50 jutalmat tarthat; az API jutalomképet nem tölthet fel vagy módosíthat. A beváltás visszatérítése visszaadja a néző pontjait. A jutalom törlése a függő beváltások aszinkron teljesítését indíthatja el; előbb ellenőrizd a sort.");
    section.append(heading, message, help, reload);
    if (!canReadRedemptions) {
      message.textContent = "A Twitch csatornapont-jutalmak megtekintéséhez channel:read:redemptions vagy channel:manage:redemptions engedélyezése szükséges.";
      const reconnect = element("a", "action primary", "Csatornapont-jutalmak engedélyezése"); reconnect.href = taskPermissionHref(taskById("rewards-read")); section.append(reconnect);
      form.hidden = true; queue.hidden = true; reload.disabled = true;
    } else if (!canManageRedemptions) {
      message.textContent = "A Twitch-csatornapont adatai csak olvashatók. Jutalom módosításához vagy beváltás teljesítéséhez channel:manage:redemptions jogosultság szükséges.";
      form.hidden = true;
    }
    section.append(form, queue, list); card.append(section);

    let rewardItems = [];
    let activeRewardId = "";
    let editingRewardId = null;
    let redemptionCursor = null;
    let writesLocked = false, sourceChanged=false;
    let rewardLimitReached = false, writesBusy=false, queueBusy=false, queueGeneration=0;
    const selectedIds=new Set(),pendingEntries=new Map();
    const syncBulk=()=>{bulk.hidden=!canManageRedemptions||queueStatus.value!=="UNFULFILLED"||!activeRewardId;bulkCount.textContent=selectedIds.size+" kijelölve (max. 50)";const blocked=writesLocked||writesBusy||queueBusy;selectVisible.disabled=blocked||!pendingEntries.size;clearSelection.disabled=blocked||!selectedIds.size;fulfillSelected.disabled=refundSelected.disabled=blocked||!selectedIds.size;for(const [id,checkbox] of pendingEntries){checkbox.checked=selectedIds.has(id);checkbox.disabled=blocked||(!checkbox.checked&&selectedIds.size>=50);}};
    const writeControls = () => {
      section.querySelectorAll("form button, .points-redemptions button, .points-rewards button").forEach(button => {
        if (!button.hasAttribute("data-edit-control")) button.disabled = writesLocked || writesBusy; else button.disabled=writesBusy;
      });
      save.disabled = writesLocked || writesBusy || (rewardLimitReached && !editingRewardId);
      presets.hidden=editingRewardId!==null;queueStatus.disabled=queueSort.disabled=writesBusy;syncBulk();
    };
    const setStatus = value => { message.textContent = value; };
    const request = async (path, body) => {
      if(!sourceId||sourceChanged)throw new Error("TWITCH_CONNECTION_CHANGED");
      try{return await api(path,{method:"POST",headers:{"Content-Type":"application/json","Origin":location.origin},body:JSON.stringify({...body,confirmed:true,expectedBroadcasterId:sourceId})});}
      catch(cause){if(twitchWriteAccessChanged(cause)){sourceChanged=true;writesLocked=true;}else if(cause instanceof TypeError)writesLocked=true;throw cause;}
    };
    const resetEditor = () => {
      formHeading.textContent = "Új jutalom"; save.textContent = "Jutalom létrehozása"; cancelEdit.hidden = true; paused.disabled = true;
      form.reset(); color.value = "#9147ff"; cost.value = "1000"; maxStream.value = "1"; maxUser.value = "1"; cooldown.value = "60"; enabled.checked = true;
      editingRewardId = null;
      writeControls();
    };
    const loadQueue = async (append = false) => {
      if (!activeRewardId || !canReadRedemptions) { queueList.replaceChildren(); queueMore.hidden = true; return false; }
      if(append&&queueBusy)return false;
      const generation=++queueGeneration,requestedReward=activeRewardId;
      if (!append) {queueList.replaceChildren();redemptionCursor=null;selectedIds.clear();pendingEntries.clear();}
      queueBusy=true;queueMore.disabled=true;syncBulk();
      setStatus("Twitch-beváltások betöltése…");
      const query = new URLSearchParams({ rewardId: activeRewardId, status: queueStatus.value, sort: queueSort.value });
      if (append && redemptionCursor) query.set("after", redemptionCursor);
      try {
        const result = await api(`/api/integrations/twitch/channel-points?${query}`);
        if(generation!==queueGeneration||requestedReward!==activeRewardId)return false;
        const redemptions = result?.redemptions;
        if (!Array.isArray(redemptions?.items)) throw new Error("TWITCH_REDEMPTIONS_INVALID_RESPONSE");
        for (const item of redemptions.items) {
          if(pendingEntries.has(item.id)||queueList.querySelectorAll("article").length>=250)continue;
          const entry = element("article", "points-redemption");
          entry.append(element("strong", "", item.userName || item.userLogin), element("time", "", escapeDate(item.redeemedAt)), element("p", "", item.userInput || "Nem adott meg szöveget."), element("span", "", `${item.rewardCost.toLocaleString("hu-HU")} csatornapont · ${item.status}`));
          if (canManageRedemptions && item.status === "UNFULFILLED") {
            if(!/^[A-Za-z0-9_-]{1,64}$/.test(item.id))continue;
            const selection=element("input");selection.type="checkbox";selection.setAttribute("aria-label",`Beváltás kijelölése: ${item.userName||item.userLogin}`);
            const selectionLabel=element("label","points-check");selectionLabel.append(selection,element("span","","Kijelölés"));entry.append(selectionLabel);
            pendingEntries.set(item.id,selection);selection.onchange=()=>{if(selection.checked&&selectedIds.size<50)selectedIds.add(item.id);else selectedIds.delete(item.id);syncBulk();};
            const actions = element("div", "points-actions");
            for (const [status, label] of [["FULFILLED", "Beváltás teljesítése"], ["CANCELED", "Pontok visszatérítése"]]) {
              const button = element("button", status === "CANCELED" ? "action danger" : "action", label); button.type = "button";
              button.addEventListener("click", async () => {
                if(writesLocked||writesBusy||queueBusy||requestedReward!==activeRewardId)return;
                if (!window.confirm(status === "CANCELED" ? "Visszatéríted a beváltást? A Twitch visszaadja a nézőnek a pontjait." : "Teljesítettnek jelölöd ezt a beváltást?")) return;
                writesBusy=true;writeControls();
                try { await request("/api/integrations/twitch/channel-points", { action: "redemption-status", rewardId: requestedReward, redemptionId: item.id, status, confirm: true }); setStatus("A Twitch elfogadta a beváltás frissítését."); await loadQueue(false); }
                catch (error) { if (["TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED", "TWITCH_REDEMPTIONS_TIMEOUT", "TWITCH_REDEMPTIONS_UNAVAILABLE"].includes(error.message)) writesLocked = true; setStatus(sourceChanged ? twitchWriteAccessMessage(error) : writesLocked ? "A beváltás eredménye nem igazolható. Ne ismételd meg; frissítsd az állapotot, majd ellenőrizd a Twitch kezelőfelületét." : "A beváltást a Twitch nem fogadta el."); writeControls(); }
                finally{writesBusy=false;writeControls();}
              }); actions.append(button);
            }
            entry.append(actions);
          }
          queueList.append(entry);
        }
        redemptionCursor = typeof redemptions.cursor === "string" && redemptions.cursor ? redemptions.cursor : null;
        queueMore.hidden = !redemptionCursor || queueList.querySelectorAll("article").length>=250;
        setStatus(`A Twitch-jutalmak betöltve. ${rewardItems.length} jutalom látható.`);
        return true;
      } catch (cause) { if(generation===queueGeneration){if(twitchWriteAccessChanged(cause)){sourceChanged=true;writesLocked=true;setStatus(twitchWriteAccessMessage(cause));}else setStatus("A Twitch-beváltások nem érhetők el. Próbáld meg frissíteni a listát.");}return false; }
      finally{if(generation===queueGeneration){queueBusy=false;queueMore.disabled=false;writeControls();}}
    };
    selectVisible.onclick=()=>{if(writesLocked||writesBusy||queueBusy)return;for(const id of pendingEntries.keys()){if(selectedIds.size>=50)break;selectedIds.add(id);}syncBulk();};
    clearSelection.onclick=()=>{selectedIds.clear();syncBulk();};
    async function applyBulk(status){
      if(writesLocked||writesBusy||queueBusy||!canManageRedemptions||!activeRewardId||queueStatus.value!=="UNFULFILLED"||!selectedIds.size)return;
      const ids=[...selectedIds],rewardId=activeRewardId;
      if(!window.confirm(status==="CANCELED"?`${ids.length} kijelölt beváltás visszatérítése? A Twitch visszaadja a nézők pontjait.`:`${ids.length} kijelölt beváltás teljesítettnek jelölése?`))return;
      writesBusy=true;writeControls();queueNotice.textContent="Kijelölt beváltások feldolgozása…";
      try{
        const result=await request("/api/integrations/twitch/channel-points",{action:"redemption-bulk-status",rewardId,redemptionIds:ids,status,confirm:true});
        const data=result?.bulk;
        if(!data||!Array.isArray(data.updatedIds)||!Array.isArray(data.unconfirmedIds)||typeof data.complete!=="boolean")throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");
        const updated=new Set(data.updatedIds),unconfirmed=new Set(data.unconfirmedIds);
        if(updated.size!==data.updatedIds.length||unconfirmed.size!==data.unconfirmedIds.length||updated.size+unconfirmed.size!==ids.length||ids.some(id=>updated.has(id)===unconfirmed.has(id))||data.complete!==(unconfirmed.size===0))throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");
        if(!data.complete){writesLocked=true;queueNotice.textContent=`${updated.size} beváltást igazolt a Twitch, ${unconfirmed.size} állapotát nem. Ne ismételd meg a csoportműveletet; ellenőrizd a Twitch állapotát és frissíts.`;}
        else{queueNotice.textContent=`${updated.size} beváltás állapotát a Twitch visszaigazolta.`;if(activeRewardId===rewardId)await loadQueue(false);}
      }catch(error){
        if(!["TWITCH_REDEMPTION_NOT_PENDING","TWITCH_REDEMPTIONS_NOT_FOUND","TWITCH_REDEMPTIONS_NOT_MANAGEABLE","TWITCH_REDEMPTIONS_SCOPE_REQUIRED","TWITCH_REDEMPTIONS_PROVIDER_REJECTED","TWITCH_REDEMPTIONS_RATE_LIMITED"].includes(error.message))writesLocked=true;
        queueNotice.textContent=sourceChanged?twitchWriteAccessMessage(error):writesLocked?"A csoportművelet eredménye nem igazolható. Ne ismételd meg; ellenőrizd a Twitch felületét és frissíts.":"A csoportműveletet a Twitch nem fogadta el vagy a kijelölt beváltások állapota megváltozott. Frissítsd a sort.";
      }finally{writesBusy=false;writeControls();}
    }
    fulfillSelected.onclick=()=>void applyBulk("FULFILLED");refundSelected.onclick=()=>void applyBulk("CANCELED");
    const loadRewards = async () => {
      if (!canReadRedemptions) return;
      reload.disabled = true;
      try {
        const result = await api("/api/integrations/twitch/channel-points");
        if (!Array.isArray(result?.rewards) || result.rewards.length > 50) throw new Error("TWITCH_REDEMPTIONS_INVALID_RESPONSE");
        rewardItems = result.rewards; rewardLimitReached = result.total >= 50; list.replaceChildren();
        if (activeRewardId && !rewardItems.some(item => item.id === activeRewardId)) {
          activeRewardId = ""; queue.hidden = true; queueList.replaceChildren(); queueMore.hidden = true; selectedIds.clear();pendingEntries.clear();
          if (editingRewardId) resetEditor();
        }
        for (const item of rewardItems) {
          const entry = element("article", "points-reward");
          const state = [item.enabled ? "aktív" : "kikapcsolt", item.paused ? "szüneteltetett" : "elérhető", item.inStock ? "készleten" : "nincs készleten"].join(" · ");
          entry.append(element("h4", "", item.title), element("p", "", `${item.cost.toLocaleString("hu-HU")} pont · ${state}`), element("p", "", `Beváltások a jelenlegi adásban: ${item.redemptionsRedeemedCurrentStream ?? "nincs adat"}`));
          if (!item.manageable) entry.append(element("p", "card-help", "Ezt a jutalmat egy másik alkalmazás hozta létre; a Twitch nem engedi ennek az alkalmazásnak a módosítást."));
          else if (!canManageRedemptions) {
            const actions = element("div", "points-actions");
            const openQueue = element("button", "action", "Beváltások megtekintése"); openQueue.type = "button";
            openQueue.addEventListener("click", () => { if(writesBusy)return;queueNotice.textContent="";activeRewardId = item.id; queue.hidden = false; queueHeading.textContent = `Beváltási sor: ${item.title}`; loadQueue(false); });
            actions.append(openQueue); entry.append(actions);
          } else {
            const actions = element("div", "points-actions");
            const edit = element("button", "action", "Jutalom szerkesztése"); edit.type = "button"; edit.setAttribute("data-edit-control", "true");
            edit.addEventListener("click", () => {
              if(writesBusy)return;queueNotice.textContent="";activeRewardId = item.id; editingRewardId = item.id; formHeading.textContent = `Jutalom szerkesztése: ${item.title}`; save.textContent = "Jutalom mentése"; cancelEdit.hidden = false; paused.disabled = false;
              writeControls();
              title.value = item.title; cost.value = String(item.cost); prompt.value = item.prompt; color.value = item.backgroundColor.toLowerCase(); enabled.checked = item.enabled; userInput.checked = item.userInputRequired; paused.checked = item.paused; skipQueue.checked = item.skipRequestQueue;
              maxStreamEnabled.checked = item.maxPerStreamEnabled; maxStream.value = String(item.maxPerStream); maxUserEnabled.checked = item.maxPerUserPerStreamEnabled; maxUser.value = String(item.maxPerUserPerStream); cooldownEnabled.checked = item.globalCooldownEnabled; cooldown.value = String(item.globalCooldownSeconds);
              queue.hidden = false; queueHeading.textContent = `Beváltási sor: ${item.title}`; loadQueue(false); title.focus();
            });
            const openQueue = element("button", "action", "Beváltások megtekintése"); openQueue.type = "button";
            openQueue.addEventListener("click", () => { if(writesBusy)return;queueNotice.textContent="";activeRewardId = item.id; queue.hidden = false; queueHeading.textContent = `Beváltási sor: ${item.title}`; loadQueue(false); });
            const remove = element("button", "action danger", "Jutalom törlése"); remove.type = "button";
            remove.addEventListener("click", async () => {
              if(writesBusy||writesLocked)return;
              if (!window.confirm(`Törlöd a Twitch „${item.title}” jutalmat? Ez a Twitch-fiókban végleges művelet. A függő beváltások aszinkron teljesítését is elindíthatja.`)) return;
              writesBusy=true;writeControls();
              try { await request("/api/integrations/twitch/channel-points", { action: "delete", rewardId: item.id, confirm: true }); setStatus("A Twitch jutalmat törölte."); resetEditor(); activeRewardId = ""; queue.hidden = true; await loadRewards(); }
              catch (error) { if (["TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED", "TWITCH_REDEMPTIONS_TIMEOUT", "TWITCH_REDEMPTIONS_UNAVAILABLE"].includes(error.message)) writesLocked = true; setStatus(sourceChanged ? twitchWriteAccessMessage(error) : writesLocked ? "A törlés eredménye nem igazolható. Ne ismételd meg; frissítsd a listát és ellenőrizd a Twitch kezelőfelületét." : "A Twitch nem fogadta el a jutalom törlését."); writeControls(); }
              finally{writesBusy=false;writeControls();}
            });
            actions.append(edit, openQueue, remove); entry.append(actions);
          }
          list.append(entry);
        }
        setStatus(rewardLimitReached ? "A Twitch-jutalmak betöltve. A csatorna elérte az 50 jutalmas API-korlátot; meglévő, saját alkalmazású jutalom továbbra is szerkeszthető." : `A Twitch-jutalmak betöltve. ${result.total} jutalom látható.`);
        writeControls();return true;
      } catch (cause) { if(twitchWriteAccessChanged(cause)){sourceChanged=true;writesLocked=true;setStatus(twitchWriteAccessMessage(cause));writeControls();}else setStatus("A Twitch-jutalmak most nem érhetők el. Ellenőrizd a kapcsolatot és a jogosultságokat.");return false; }
      finally { reload.disabled = false; }
    };
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (!canManageRedemptions || writesLocked || writesBusy || (rewardLimitReached && !editingRewardId)) return;
      const settings = { title: title.value, cost: Number(cost.value), prompt: prompt.value, backgroundColor: color.value.toUpperCase(), enabled: enabled.checked,
        userInputRequired: userInput.checked, maxPerStreamEnabled: maxStreamEnabled.checked, maxPerStream: Number(maxStream.value),
        maxPerUserPerStreamEnabled: maxUserEnabled.checked, maxPerUserPerStream: Number(maxUser.value), globalCooldownEnabled: cooldownEnabled.checked,
        globalCooldownSeconds: Number(cooldown.value), paused: paused.checked, skipRequestQueue: skipQueue.checked };
      const editingId = editingRewardId;
      if(!sourceId||!window.confirm(`Biztosan ${editingId?"módosítod":"létrehozod"} ezt a jutalmat a kapcsolt Twitch-fiókon (Twitch ID: ${sourceId})?`))return;
      writesBusy=true;writeControls();
      try {
        await request("/api/integrations/twitch/channel-points", editingId ? { action: "update", rewardId: editingId, settings } : { action: "create", settings: { ...settings, paused: false } });
        setStatus(editingId ? "A Twitch-jutalom frissült." : "A Twitch-jutalom létrejött."); resetEditor(); await loadRewards();
      } catch (error) {
        if (["TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED", "TWITCH_REDEMPTIONS_TIMEOUT", "TWITCH_REDEMPTIONS_UNAVAILABLE"].includes(error.message)) writesLocked = true;
        setStatus(sourceChanged ? twitchWriteAccessMessage(error) : writesLocked ? "A módosítás eredménye nem igazolható. Ne küldd el újra; frissítsd a jutalmakat, és ellenőrizd a Twitch kezelőfelületét." : error.message === "TWITCH_REDEMPTIONS_NOT_MANAGEABLE" ? "Ezt a Twitch-jutalmat ez az alkalmazás nem kezelheti." : "A Twitch nem fogadta el a jutalom beállításait."); writeControls();
      } finally { writesBusy=false;writeControls(); }
    });
    cancelEdit.addEventListener("click", () => { resetEditor(); title.focus(); });
    reload.addEventListener("click", async () => {
      if(writesBusy)return;const wasLocked=writesLocked;const rewardsOk=await loadRewards();const queueOk=!activeRewardId||await loadQueue(false);
      if(wasLocked&&!sourceChanged&&rewardsOk&&queueOk){writesLocked=false;queueNotice.textContent="Állapot frissítve. Új írás előtt ellenőrizd a beváltásokat a Twitch kezelőfelületén is.";writeControls();}
    });
    queueStatus.addEventListener("change", () => loadQueue(false));
    queueSort.addEventListener("change", () => loadQueue(false));
    queueMore.addEventListener("click", () => loadQueue(true));
    if (canReadRedemptions) loadRewards();
  }

  function renderTwitchInsights(card, canCreateClips, canCreateVodClips, source) {
    const sourceId=verifiedNativeSource(source);canCreateClips=canCreateClips&&!!sourceId;canCreateVodClips=canCreateVodClips&&!!sourceId;
    const section = element("section", "twitch-insights");
    section.setAttribute("aria-labelledby", "twitch-insights-title");
    const title = element("h3", "", "Twitch-csatorna statisztikái, VOD-ok és klipek");
    title.id = "twitch-insights-title";
    section.append(title);
    const statusText = element("p", "insights-status", "Twitch-adatok betöltése…");
    statusText.setAttribute("role", "status");
    statusText.setAttribute("aria-live", "polite");
    const reconnect = element("a", "action primary", "Twitch-kapcsolat újraengedélyezése");
    reconnect.href = "/admin/integrations?provider=twitch&permission=insights#twitch-permission-title";
    reconnect.hidden = true;
    section.append(statusText, reconnect);
    const summary = element("dl", "insights-summary");
    const goalsHeading = element("h4", "", "Aktív Twitch-célok");
    const goals = element("div", "insights-goals");
    const videoHeading = element("h4", "", "Legutóbbi archív adások");
    const videos = element("div", "insights-videos");
    const clipsHeading = element("h4", "", "Legnézettebb Twitch-klippek");
    const clips = element("div", "insights-videos");
    const clipComposer = element("div", "clip-composer");
    const clipTitleLabel = element("label", "broadcast-label", "Új élő Twitch-klip címe (nem kötelező)");
    const clipTitle = element("input", "broadcast-title");
    clipTitle.type = "text";
    clipTitle.maxLength = 140;
    clipTitle.autocomplete = "off";
    clipTitle.setAttribute("aria-label", "Új élő Twitch-klip címe");
    clipTitleLabel.append(clipTitle);
    const clipDurationLabel = element("label", "broadcast-label", "Klip hossza másodpercben (5–60)");
    const clipDuration = element("input", "broadcast-title");
    clipDuration.type = "number";
    clipDuration.min = "5";
    clipDuration.max = "60";
    clipDuration.step = "0.1";
    clipDuration.value = "30";
    clipDuration.setAttribute("aria-label", "Klip hossza másodpercben");
    clipDurationLabel.append(clipDuration);
    const clipHelp = element("p", "card-help", "Klipet csak élő adásból lehet kérni. A Twitch feldolgozza és a rövid ideig érvényes szerkesztési hivatkozáson véglegesíthetővé teszi; a klipkérés visszavonása nem garantált.");
    const createClip = element("button", "action primary", "Élő klip készítése");
    createClip.type = "button";
    const clipResult = element("div", "clip-result");
    clipResult.setAttribute("role", "status");
    clipResult.setAttribute("aria-live", "polite");
    clipComposer.append(clipTitleLabel, clipDurationLabel, clipHelp, createClip, clipResult);
    const vodClipComposer = element("div", "clip-composer");
    const vodClipTitleLabel = element("label", "broadcast-label", "Új VOD-klip címe");
    const vodClipTitle = element("input", "broadcast-title");
    vodClipTitle.type = "text"; vodClipTitle.maxLength = 140; vodClipTitle.autocomplete = "off";
    vodClipTitle.setAttribute("aria-label", "Új VOD-klip címe");
    vodClipTitleLabel.append(vodClipTitle);
    const vodSelectorLabel = element("label", "broadcast-label", "Archív adás kiválasztása");
    const vodSelector = element("select", "broadcast-category");
    vodSelector.setAttribute("aria-label", "Archív adás kiválasztása kliphez");
    vodSelectorLabel.append(vodSelector);
    const vodClipDurationLabel = element("label", "broadcast-label", "VOD-klip hossza másodpercben (5–60)");
    const vodClipDuration = element("input", "broadcast-title");
    vodClipDuration.type = "number"; vodClipDuration.min = "5"; vodClipDuration.max = "60"; vodClipDuration.step = "0.1"; vodClipDuration.value = "30";
    vodClipDuration.setAttribute("aria-label", "VOD-klip hossza másodpercben");
    vodClipDurationLabel.append(vodClipDuration);
    const vodOffsetLabel = element("label", "broadcast-label", "VOD-klip végpontja másodpercben");
    const vodOffset = element("input", "broadcast-title");
    vodOffset.type = "number"; vodOffset.min = "5"; vodOffset.step = "1";
    vodOffset.setAttribute("aria-label", "VOD-klip végpontja másodpercben");
    vodOffsetLabel.append(vodOffset);
    const vodClipHelp = element("p", "card-help", "Az offset a klip VOD-on belüli végpontja. A Twitch 5–60 másodperces részletet készít a kiválasztott végpont előtt; az aszinkron klipkérés elveszett válasz esetén nem ismétlődik automatikusan.");
    const createVodClip = element("button", "action primary", "Klip készítése ebből a VOD-ból");
    createVodClip.type = "button";
    const vodClipResult = element("div", "clip-result");
    vodClipResult.setAttribute("role", "status"); vodClipResult.setAttribute("aria-live", "polite");
    vodClipComposer.append(vodClipTitleLabel, vodSelectorLabel, vodClipDurationLabel, vodOffsetLabel, vodClipHelp, createVodClip, vodClipResult);
    let vodClipResultUnknown = false, vodClipBusy = false, preparedVod = null;
    const refresh = element("button", "action", "Statisztika frissítése");
    refresh.type = "button";
    const renderData = (data) => {
      summary.replaceChildren();
      goals.replaceChildren();
      videos.replaceChildren();
      clips.replaceChildren();
      clipComposer.hidden = !canCreateClips || data?.live?.status !== "live";
      vodSelector.replaceChildren();
      const archiveItems = Array.isArray(data?.videos?.items) ? data.videos.items.filter(item => /^\d{1,32}$/.test(String(item?.id || "")) && Number.isSafeInteger(item?.durationSeconds) && item.durationSeconds >= 5) : [];
      if(preparedVod&&!archiveItems.some(item=>item.id===preparedVod.id))archiveItems.push(preparedVod);
      for (const item of archiveItems) {
        const option = element("option", "", `${String(item.title || "Cím nélküli VOD")} · ${String(item.duration || "")}`);
        option.value = item.id;
        option.dataset.durationSeconds = String(item.durationSeconds);
        vodSelector.append(option);
      }
      vodClipComposer.hidden = !canCreateVodClips || !archiveItems.length;
      if(preparedVod)vodSelector.value=preparedVod.id;
      const selectedVod = archiveItems[vodSelector.selectedIndex] || archiveItems[0];
      if (selectedVod) {
        const maximum = Math.floor(selectedVod.durationSeconds);
        vodOffset.max = String(maximum);
        if (!vodOffset.value || Number(vodOffset.value) > maximum) vodOffset.value = String(maximum);
        vodClipDuration.max = String(Math.min(60, maximum));
        if (Number(vodClipDuration.value) > Math.min(60, maximum)) vodClipDuration.value = String(Math.min(60, maximum));
        createVodClip.disabled = maximum < 5 || vodClipBusy || vodClipResultUnknown;
      }
      const liveValue = data?.live?.status === "live"
        ? `Élő · ${Number(data.live.viewerCount).toLocaleString("hu-HU")} néző a lekérdezéskor${data.live.title ? ` · ${data.live.title}` : ""}${data.live.category ? ` · ${data.live.category}` : ""}`
        : data?.live?.status === "not_listed" ? "Nincs a nyilvános élő adáslistában."
          : "Az élő nézőszám most nem kérdezhető le.";
      const pair = (label, value) => {
        const wrapper = element("div", "insight-metric");
        wrapper.append(element("dt", "", label), element("dd", "", value));
        summary.append(wrapper);
      };
      const aggregateFailure = (status) => {
        if (status === "permission_required") return "Külön Twitch-engedély szükséges.";
        if (status === "user_token_unavailable") return "A kapcsolt Twitch-fiók hozzáférési tokenje nem használható. Engedélyezd újra a kapcsolatot.";
        if (status === "authorization_failed") return "A Twitch elutasította az API-hitelesítést (401). Ellenőrizd a Twitch-kulcsokat és a kapcsolt fiókot; ha kell, engedélyezd újra a statisztikákat.";
        if (status === "access_denied") return "A Twitch megtagadta az adat-hozzáférést (403). Ellenőrizd a fiók jogosultságát és a kért Twitch-engedélyt.";
        if (status === "rate_limited") return "A Twitch átmenetileg korlátozta a lekérést (429). Próbáld meg később.";
        if (status === "invalid_response") return "A Twitch hibás adatválaszt adott; próbáld meg később.";
        return "A Twitch-adat most nem érhető el. Próbáld meg később.";
      };
      pair("Élő állapot", liveValue);
      if (data?.followers?.status === "available" && Number.isSafeInteger(data.followers.total)) {
        pair("Követők", Number(data.followers.total).toLocaleString("hu-HU"));
      } else if (data?.followers?.status === "permission_required") {
        pair("Követők", "Külön Twitch-engedély szükséges.");
      } else pair("Követők", aggregateFailure(data?.followers?.status));
      if (data?.subscriptions?.status === "available" && Number.isSafeInteger(data.subscriptions.total)) {
        pair("Feliratkozók", Number(data.subscriptions.total).toLocaleString("hu-HU"));
      } else if (data?.subscriptions?.status === "permission_required") {
        pair("Feliratkozók", "Külön Twitch-engedély szükséges.");
      } else pair("Feliratkozók", aggregateFailure(data?.subscriptions?.status));
      const goalItems = Array.isArray(data?.goals?.items) ? data.goals.items : [];
      if (!goalItems.length) {
        goals.append(element("p", "card-help", data?.goals?.status === "empty"
          ? "Nincs aktív Twitch-cél beállítva."
          : data?.goals?.status === "permission_required"
            ? "A célok megjelenítéséhez engedélyezd a channel:read:goals jogosultságot a Twitch-kapcsolatnál."
            : `A Twitch-célok most nem érhetők el. ${aggregateFailure(data?.goals?.status)}`));
      } else {
        for (const goal of goalItems) {
          if (!/^[A-Za-z0-9_-]{1,128}$/.test(String(goal?.id || "")) || !Number.isSafeInteger(goal?.currentAmount) ||
              !Number.isSafeInteger(goal?.targetAmount) || goal.targetAmount < 1) continue;
          const item = element("article", "insight-goal");
          const heading = element("strong", "", String(goal.description || "Twitch-cél"));
          const counts = element("span", "", `${Number(goal.currentAmount).toLocaleString("hu-HU")} / ${Number(goal.targetAmount).toLocaleString("hu-HU")}`);
          const progress = element("progress", "insight-goal-progress");
          progress.max = goal.targetAmount;
          progress.value = Math.min(goal.currentAmount, goal.targetAmount);
          progress.setAttribute("aria-label", `${String(goal.description || "Twitch-cél")}: ${counts.textContent}`);
          const type = element("span", "card-help", ({ follower: "Követői cél", subscription: "Előfizetői pontcél", subscription_count: "Feliratkozói cél", new_subscription: "Új előfizetői pontcél", new_subscription_count: "Új feliratkozói cél", new_bit: "Bits cél", new_cheerer: "Új Cheer cél" })[goal.type] || "Twitch-cél");
          item.append(heading, type, counts, progress);
          goals.append(item);
        }
        if (!goals.childNodes.length) goals.append(element("p", "card-help", "A Twitch-célok válasza nem tartalmaz megjeleníthető elemet."));
      }
      const items = Array.isArray(data?.videos?.items) ? data.videos.items : [];
      if (!items.length) {
        videos.append(element("p", "card-help", data?.videos?.status === "empty" ? "Még nincs nyilvánosan listázott archív adás." : "A VOD-lista most nem érhető el."));
      } else {
        const total = Number.isSafeInteger(data.videos.viewsTotal) ? Number(data.videos.viewsTotal).toLocaleString("hu-HU") : "—";
        pair(`Az utolsó ${items.length} VOD megtekintése`, total);
        for (const item of items) {
          if (!/^\d{1,32}$/.test(String(item?.id || ""))) continue;
          const article = element("article", "insight-video");
          const link = element("a", "insight-video-link");
          link.href = `https://www.twitch.tv/videos/${item.id}`;
          link.target = "_blank"; link.rel = "noopener noreferrer"; link.referrerPolicy = "no-referrer";
          if (typeof item.thumbnailUrl === "string") {
            try {
              const imageUrl = new URL(item.thumbnailUrl);
              if (isTwitchThumbnail(imageUrl)) {
                const image = element("img", "insight-video-thumb");
                image.src = imageUrl.href; image.alt = ""; image.loading = "lazy"; image.decoding = "async";
                link.append(image);
              }
            } catch {}
          }
          const body = element("span", "insight-video-body");
          body.append(element("strong", "", String(item.title || "Cím nélküli videó")));
          body.append(element("span", "", `${Number(item.views || 0).toLocaleString("hu-HU")} megtekintés · ${String(item.duration || "")}`));
          body.append(element("time", "", escapeDate(item.createdAt).replace(/^Utoljára ellenőrizve: /, "")));
          link.append(body); article.append(link); videos.append(article);
        }
      }
      const clipItems = Array.isArray(data?.clips?.items) ? data.clips.items : [];
      if (!clipItems.length) {
        clips.append(element("p", "card-help", data?.clips?.status === "empty"
          ? "Még nincs elérhető nyilvános Twitch-klip."
          : `A Twitch-kliplista most nem érhető el. ${aggregateFailure(data?.clips?.status)}`));
      } else {
        const total = Number.isSafeInteger(data.clips.viewsTotal) ? Number(data.clips.viewsTotal).toLocaleString("hu-HU") : "—";
        pair(`A kiemelt ${clipItems.length} klip megtekintése`, total);
        for (const item of clipItems) {
          if (!/^[A-Za-z0-9_-]{1,120}$/.test(String(item?.id || ""))) continue;
          const article = element("article", "insight-video");
          const link = element("a", "insight-video-link");
          link.href = `https://clips.twitch.tv/${encodeURIComponent(item.id)}`;
          link.target = "_blank"; link.rel = "noopener noreferrer"; link.referrerPolicy = "no-referrer";
          if (typeof item.thumbnailUrl === "string") {
            try {
              const imageUrl = new URL(item.thumbnailUrl);
              if (isTwitchThumbnail(imageUrl)) {
                const image = element("img", "insight-video-thumb");
                image.src = imageUrl.href; image.alt = ""; image.loading = "lazy"; image.decoding = "async";
                link.append(image);
              }
            } catch {}
          }
          const body = element("span", "insight-video-body");
          body.append(element("strong", "", String(item.title || "Cím nélküli klip")));
          body.append(element("span", "", `${Number(item.views || 0).toLocaleString("hu-HU")} megtekintés · ${Math.round(Number(item.durationSeconds) || 0)} mp`));
          body.append(element("time", "", escapeDate(item.createdAt).replace(/^Utoljára ellenőrizve: /, "")));
          link.append(body); article.append(link); clips.append(article);
        }
      }
      if (canCreateClips && data?.live?.status !== "live") {
        clipResult.textContent = "Klipkéréshez a Twitch nyilvános élő adást jelezzen. VOD-ból vágott klip külön, későbbi funkció.";
      } else if (data?.live?.status === "live") {
        clipResult.textContent = "A klipkérés a Twitch élő adásából indul; a Twitch a feldolgozást aszinkron végzi.";
      }
      const observed = data?.observedAt ? new Date(data.observedAt) : null;
      const diagnostics = data?.diagnostics;
      const attempted = diagnostics?.attemptedAt ? new Date(diagnostics.attemptedAt) : null;
      const formatTime = (date) => date && !Number.isNaN(date.valueOf())
        ? new Intl.DateTimeFormat("hu-HU", { dateStyle: "medium", timeStyle: "short" }).format(date)
        : "az időpont nem érhető el";
      const when = formatTime(observed);
      const attemptedWhen = formatTime(attempted);
      const appAuthMessages = {
        missing_client_id: "A Worker TWITCH_CLIENT_ID secretje hiányzik.",
        missing_client_secret: "A Worker TWITCH_CLIENT_SECRET secretje hiányzik.",
        invalid_configuration: "A Twitch alkalmazás beállítása hibás. Ellenőrizd a Worker titkos konfigurációját.",
        credentials_rejected: "A Twitch elutasította a szerveralkalmazás hitelesítőit. Ellenőrizd a Cloudflare Worker TWITCH_CLIENT_ID és TWITCH_CLIENT_SECRET secretjeit.",
        rate_limited: "A Twitch átmenetileg korlátozta az API-t (429). Próbáld meg később.",
        invalid_response: "A Twitch OAuth-végpont hibás választ adott.",
        unavailable: "A Twitch OAuth-végpont jelenleg nem érhető el.",
        ready: ""
      };
      const networkFailureMessages = {
        network_dns: "A Worker DNS/névfeloldási hibát kapott a Twitch kiszolgálónevéhez.",
        network_route: "A Worker hálózati útvonala a Twitch szolgáltatásához nem érhető el.",
        network_refused: "A Twitch kiszolgáló elutasította a Worker kapcsolatát.",
        network_reset: "A Twitch felé tartó Worker kapcsolat megszakadt.",
        network_tls: "A Worker nem tudott biztonságos TLS-kapcsolatot létrehozni a Twitch szolgáltatásával."
      };
      const transportFailureMessage = (detail, endpoint) => {
        if (detail === "network_timeout") return endpoint === "OAuth-végpont"
          ? "A Worker 4 másodpercen belül nem kapott választ a Twitch OAuth-végponttól."
          : "A Worker 4 másodpercen belül nem kapott választ a Twitch Helix API-tól.";
        if (detail === "network_error") return endpoint === "OAuth-végpont"
          ? "A Worker hálózati hibával nem érte el a Twitch OAuth-végpontot."
          : "A Worker hálózati hibával nem érte el a Twitch Helix API-t.";
        return networkFailureMessages[detail] || "";
      };
      const appAuthFailureMessages = {
        network_timeout: transportFailureMessage("network_timeout", "OAuth-végpont"),
        network_error: transportFailureMessage("network_error", "OAuth-végpont"),
        network_dns: networkFailureMessages.network_dns,
        network_route: networkFailureMessages.network_route,
        network_refused: networkFailureMessages.network_refused,
        network_reset: networkFailureMessages.network_reset,
        network_tls: networkFailureMessages.network_tls,
        invalid_json: "A Twitch OAuth-végpont nem JSON-választ adott.",
        invalid_token_response: "A Twitch OAuth-válaszból hiányzik az érvényes app-token adat."
      };
      const providerFailureMessages = {
        network_timeout: transportFailureMessage("network_timeout", "Helix API-tól"),
        network_error: transportFailureMessage("network_error", "Helix API-t"),
        network_dns: networkFailureMessages.network_dns,
        network_route: networkFailureMessages.network_route,
        network_refused: networkFailureMessages.network_refused,
        network_reset: networkFailureMessages.network_reset,
        network_tls: networkFailureMessages.network_tls,
        invalid_json: "A Twitch Helix API nem JSON-választ adott.",
        invalid_response: "A Twitch Helix API válasza nem felelt meg a várt adat-formátumnak.",
        request_budget_exhausted: "A Worker biztonsági lekérési kerete elfogyott; várj egy percet, majd frissíts újra."
      };
      const authFailure = diagnostics?.appAuthFailureDetail;
      const safeHttpFailure = typeof authFailure === "string" && /^http_[1-5]\d\d$/u.test(authFailure)
        ? `A Twitch OAuth HTTP ${authFailure.slice(5)} választ adott.` : "";
      const failedMetrics = Object.entries(diagnostics?.metrics || {})
        .filter(([, value]) => !["available", "empty", "live", "not_listed", "permission_required"].includes(value))
        .map(([name, value]) => {
          const label = ({ live: "Élő adat", videos: "VOD-ok", clips: "Klipek", followers: "Követők", subscriptions: "Feliratkozók", goals: "Twitch-célok" })[name] || "Twitch-adat";
          const detail = diagnostics?.providerFailureDetails?.[name];
          const providerHttpFailure = typeof detail === "string" && /^http_[1-5]\d\d$/u.test(detail)
            ? `A Twitch Helix API HTTP ${detail.slice(5)} választ adott.` : "";
          const appRefreshFailure = detail === "app_token_refresh_failed"
            ? appAuthFailureMessages[diagnostics?.appAuthFailureDetail] || "A Twitch alkalmazás-token frissítése nem sikerült." : "";
          return `${label}: ${providerFailureMessages[detail] || providerHttpFailure || appRefreshFailure || aggregateFailure(value)}`;
        });
      reconnect.hidden = ![data?.live?.status, data?.videos?.status, data?.clips?.status, data?.followers?.status, data?.subscriptions?.status, data?.goals?.status]
        .some(value => ["user_token_unavailable", "authorization_failed", "access_denied"].includes(value));
      if (diagnostics && diagnostics.status !== "ok") {
        const cause = appAuthMessages[diagnostics.appAuth] || "";
        const authDetail = appAuthFailureMessages[authFailure] || safeHttpFailure;
        const tokenFallback = diagnostics?.publicDataTokenSource === "connected_account"
          ? "Az élő adat, a VOD-ok és a klipek lekéréséhez a Twitch Helix API-t próbáltuk használni a csatlakoztatott Twitch-fiók tokenjével; ez nem jelenti azt, hogy az adatok lekérése sikerült."
          : "";
        const issues = [...(cause ? [cause] : []), ...(authDetail ? [authDetail] : []), ...(tokenFallback ? [tokenFallback] : []), ...failedMetrics];
        const detail = issues.length ? ` ${issues.join(" ")}` : "";
        statusText.textContent = data?.freshness === "stale"
          ? `Az adatfrissítés nem volt teljes (${attemptedWhen}). A korábbi adatok jelennek meg (${when}).${detail}`
          : `A Twitch-adatok lekérése ${diagnostics.status === "failed" ? "nem sikerült" : "részben sikerült"} (${attemptedWhen}).${detail}`;
      } else if (data?.freshness === "stale") {
        statusText.textContent = `Az adatok gyorsítótárazottak; utolsó frissítés: ${when}.`;
      } else {
        statusText.textContent = `Forrás: Twitch API · lekérdezve: ${when}.`;
      }
    };
    const refreshData = async (force = false) => {
      refresh.disabled = true;
      statusText.textContent = "Twitch-adatok betöltése…";
      try { renderData(await api(`/api/integrations/twitch/insights${force ? "?refresh=1" : ""}`)); }
      catch {
        summary.replaceChildren();
        clipComposer.hidden = true;
        goals.replaceChildren(element("p", "card-help", "A Twitch-célok most nem érhetők el. Próbáld meg később."));
        videos.replaceChildren(element("p", "card-help", "A csatorna adatai most nem érhetők el. Próbáld meg később."));
        clips.replaceChildren(element("p", "card-help", "A Twitch-kliplista most nem érhető el. Próbáld meg később."));
        statusText.textContent = "A Twitch-adatkérés nem sikerült.";
      }
      finally { refresh.disabled = false; }
    };
    refresh.addEventListener("click", () => refreshData(true));
    function appendClipVerification(box,clip){
      const verify=element("button","action","Klip elkészültének ellenőrzése");verify.type="button";
      const note=element("p","card-help","A klipkérés visszaigazolása nem bizonyítja, hogy a klip már elkészült.");note.setAttribute("role","status");
      const received=Date.now();box.append(verify,note);
      verify.onclick=async()=>{if(verify.disabled)return;verify.disabled=true;note.textContent="A Twitch kliplistájának ellenőrzése…";
        try{const data=await extraApi("content-library","clips",clip.id);if(!verify.isConnected)return;const items=data?.items;if(!Array.isArray(items)||items.length>1||items.some(i=>i?.id!==clip.id))throw Error("TWITCH_EXTRA_INVALID_RESPONSE");
          if(items.length===1){note.textContent="A klip létezését a Twitch adatlistája igazolta.";return;}
          note.textContent=Date.now()-received>=60000?"60 másodperc után sincs igazolt klip. Ellenőrizd a Twitch klipjeit; ne ismételd meg a kérést automatikusan.":"A klip még nem szerepel a Twitch listájában. Később ellenőrizd újra.";
        }catch(cause){if(verify.isConnected)note.textContent=extraError(cause);}finally{verify.disabled=false;}
      };
    }
    let clipResultUnknown = false;
    createClip.addEventListener("click", async () => {
      if (createClip.disabled || clipResultUnknown) return;
      const duration = Number(clipDuration.value);
      const titleValue = clipTitle.value.trim();
      if (!Number.isFinite(duration) || duration < 5 || duration > 60 || Math.abs(duration * 10 - Math.round(duration * 10)) > 1e-8) {
        clipResult.textContent = "A klip hossza 5 és 60 másodperc közötti, legfeljebb tizedmásodperces érték legyen.";
        clipDuration.focus();
        return;
      }
      if (titleValue.length > 140 || /[\u0000-\u001f\u007f]/u.test(titleValue)) {
        clipResult.textContent = "A cím legfeljebb 140 karakter lehet, vezérlőkarakter nélkül.";
        clipTitle.focus();
        return;
      }
      createClip.disabled = true;
      if (!window.confirm(`Klipkérést küldesz a jelenlegi élő adásból (${duration} másodperc)? A Twitch ezt aszinkron dolgozza fel, és egy elveszett válasz esetén a kérés duplikálódhat.`)) {
        createClip.disabled = false;
        return;
      }
      clipResult.textContent = "A Twitch klipkérés feldolgozás alatt…";
      const payload = { duration, ...(titleValue ? { title: titleValue } : {}), confirmed:true, expectedBroadcasterId:sourceId };
      try {
        const result = await api("/api/integrations/twitch/clips", {
          method: "POST",
          headers: { "Origin": location.origin, "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        const clip = result?.clip;
        if (!/^[A-Za-z0-9_-]{1,120}$/.test(String(clip?.id || "")) || clip?.url !== `https://clips.twitch.tv/${encodeURIComponent(clip.id)}` || clip?.duration !== duration) {
          throw new Error("TWITCH_CLIP_RESULT_UNCONFIRMED");
        }
        let editUrl=clip.url;
        try{const u=new URL(clip.editUrl);if(u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&((u.hostname==="clips.twitch.tv"&&u.pathname===`/${clip.id}/edit`)||(u.hostname==="www.twitch.tv"&&u.pathname.endsWith("/clip/"+clip.id)&&/^\/[A-Za-z0-9_]{1,25}\/clip\/[A-Za-z0-9_-]{1,120}$/u.test(u.pathname))))editUrl=u.href;}catch{}
        const link = element("a", "action", editUrl === clip.url ? "Klip megnyitása Twitch-en" : "Klip megnyitása és véglegesítése");
        link.href = editUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.referrerPolicy = "no-referrer";
        clipResult.replaceChildren(element("p", "card-help", "A Twitch elfogadta a klipkérést. A feldolgozás aszinkron; az edit hivatkozás legfeljebb 24 óráig vagy a klip közzétételéig érvényes."), link);
        appendClipVerification(clipResult,clip);
        clipTitle.value = "";
      } catch (cause) {
        if(twitchWriteAccessChanged(cause)){clipResultUnknown=true;clipTitle.value="";clipResult.textContent=twitchWriteAccessMessage(cause);
        } else if (cause instanceof TypeError || cause?.message === "TWITCH_CLIP_RESULT_UNCONFIRMED") {
          clipResultUnknown = true;
          createClip.disabled = true;
          clipResult.textContent = "A Twitch klipkérésének eredménye nem igazolható. Ne ismételd meg: előbb ellenőrizd a Twitch klipjeit; a klipkérés nem idempotens.";
        } else if (cause?.message === "TWITCH_REAUTHORIZATION_REQUIRED") {
          clipResult.textContent = "A Twitch-token újraengedélyezése szükséges klipkészítéshez.";
        } else if (cause?.message === "TWITCH_CLIP_RATE_LIMITED") {
          clipResult.textContent = "A Twitch korlátozta a klipkérést. Várj, mielőtt újra próbálkozol.";
        } else if (cause?.message === "TWITCH_CLIP_SCOPE_REQUIRED") {
          clipResult.textContent = "A kapcsolt Twitch-fiók nem adott clips:edit jogosultságot. Engedélyezd újra a kapcsolatot.";
        } else if (cause?.message === "TWITCH_CLIP_NOT_AVAILABLE") {
          clipResult.textContent = "A Twitch nem enged klipet ehhez a csatornához. Ellenőrizd, hogy az adás élő-e, a klipek engedélyezettek-e, és a követői/feliratkozói korlátozás nem zárja-e ki a fiókot.";
        } else if (cause?.message === "TWITCH_CLIP_REQUEST_REJECTED") {
          clipResult.textContent = "A Twitch elutasította a kérést vagy a címet (például AutoMod miatt). Módosítsd a címet, majd csak biztos elutasítás után próbáld újra.";
        } else {
          clipResult.textContent = "A klipkérés nem sikerült. Ellenőrizd a Twitch-kapcsolatot és a clips:edit jogosultságot.";
        }
      } finally {
        if (!clipResultUnknown) createClip.disabled = false;
      }
    });
    card.addEventListener("twitch-prepare-vod",event=>{
      const item=event.detail;if(!canCreateVodClips||vodClipBusy||vodClipResultUnknown||item?.type!=="archive"||!/^\d{1,32}$/.test(item.id)||!Number.isSafeInteger(item.durationSeconds)||item.durationSeconds<5)return;
      event.preventDefault();
      preparedVod={id:item.id,title:item.title,durationSeconds:item.durationSeconds,duration:item.durationSeconds+" mp"};
      if(![...vodSelector.options].some(option=>option.value===preparedVod.id)){const option=element("option","",item.title+" · "+item.durationSeconds+" mp");option.value=item.id;option.dataset.durationSeconds=String(item.durationSeconds);vodSelector.append(option);}
      vodSelector.value=item.id;vodSelector.dispatchEvent(new Event("change"));
      if(Number.isSafeInteger(item.markerSeconds)&&item.markerSeconds>=0&&item.markerSeconds<=item.durationSeconds){const d=Math.min(30,item.durationSeconds);vodClipDuration.value=String(d);vodOffset.value=String(Math.min(item.durationSeconds,Math.max(d,item.markerSeconds+Math.ceil(d/2))));vodOffset.dispatchEvent(new Event("input"));}
      vodClipComposer.hidden=false;createVodClip.disabled=false;vodClipResult.textContent="A VOD kiválasztva. Módosítsd a klip beállításait és indítsd el külön.";vodClipComposer.scrollIntoView({block:"start"});vodClipTitle.focus({preventScroll:true});
    });
    vodSelector.addEventListener("change", () => {
      const maximum = Number(vodSelector.selectedOptions[0]?.dataset.durationSeconds || 0);
      vodOffset.max = String(Math.floor(maximum));
      vodOffset.value = String(Math.floor(maximum));
      vodClipDuration.max = String(Math.min(60, Math.floor(maximum)));
      if (Number(vodClipDuration.value) > Number(vodClipDuration.max)) vodClipDuration.value = vodClipDuration.max;
    });
    vodOffset.addEventListener("input", () => {
      const offset = Number(vodOffset.value);
      vodClipDuration.max = String(Math.min(60, offset));
      if (Number(vodClipDuration.value) > Number(vodClipDuration.max)) vodClipDuration.value = vodClipDuration.max;
    });
    createVodClip.addEventListener("click", async () => {
      if (createVodClip.disabled || vodClipResultUnknown) return;
      const duration = Number(vodClipDuration.value);
      const offset = Number(vodOffset.value);
      const titleValue = vodClipTitle.value.trim();
      const selectedVod = vodSelector.selectedOptions[0];
      const videoId = selectedVod?.value || "";
      const videoDuration = Number(selectedVod?.dataset.durationSeconds || 0);
      if (!/^\d{1,32}$/.test(videoId) || !Number.isSafeInteger(offset) || offset < duration || offset > videoDuration ||
          !Number.isFinite(duration) || duration < 5 || duration > 60 || Math.abs(duration * 10 - Math.round(duration * 10)) > 1e-8) {
        vodClipResult.textContent = "Ellenőrizd a kiválasztott VOD-ot, a klip 5–60 másodperces hosszát és a VOD-on belüli végpontot.";
        vodOffset.focus(); return;
      }
      if (!titleValue || titleValue.length > 140 || /[\u0000-\u001f\u007f]/u.test(titleValue)) {
        vodClipResult.textContent = "A VOD-klip címét kötelező megadni, legfeljebb 140 karakterrel.";
        vodClipTitle.focus(); return;
      }
      if (!window.confirm(`Klipkérést küldesz a kiválasztott archív adásból (${duration} másodperc, végpont: ${offset}. mp)? A Twitch ezt aszinkron dolgozza fel.`)) return;
      createVodClip.disabled = true;vodClipBusy=true;
      vodClipResult.textContent = "A Twitch VOD-klipkérés feldolgozás alatt…";
      try {
        const result = await api("/api/integrations/twitch/vod-clips", { method: "POST", headers: { "Origin": location.origin, "Content-Type": "application/json" }, body: JSON.stringify({ vodId: videoId, title: titleValue, duration, vodOffset: offset, confirmed:true, expectedBroadcasterId:sourceId }) });
        const clip = result?.clip;
        const editUrlOkay = typeof clip?.editUrl === "string" && /^https:\/\/www\.twitch\.tv\/[A-Za-z0-9_]{1,25}\/clip\/[A-Za-z0-9_-]{1,120}$/u.test(clip.editUrl);
        if (!/^[A-Za-z0-9_-]{1,120}$/.test(String(clip?.id || "")) || !/^https:\/\/www\.twitch\.tv\/[A-Za-z0-9_]{1,25}\/clip\/[A-Za-z0-9_-]{1,120}$/u.test(String(clip?.url || "")) || clip?.vodId !== videoId || clip?.duration !== duration || clip?.vodOffset !== offset) throw new Error("TWITCH_VOD_CLIP_RESULT_UNCONFIRMED");
        const link = element("a", "action", "VOD-klip megnyitása Twitch-en");
        link.href = editUrlOkay ? clip.editUrl : clip.url; link.target = "_blank"; link.rel = "noopener noreferrer"; link.referrerPolicy = "no-referrer";
        vodClipResult.replaceChildren(element("p", "card-help", "A Twitch elfogadta a VOD-klipkérést. A feldolgozás aszinkron; az eredményt a Twitch klipjei között is ellenőrizheted."), link);
        appendClipVerification(vodClipResult,clip);
        vodClipTitle.value = "";
      } catch (cause) {
        if(twitchWriteAccessChanged(cause)){vodClipResultUnknown=true;vodClipTitle.value="";vodSelector.replaceChildren();vodClipResult.textContent=twitchWriteAccessMessage(cause);
        } else if (cause instanceof TypeError || cause?.message === "TWITCH_VOD_CLIP_RESULT_UNCONFIRMED") {
          vodClipResultUnknown = true; createVodClip.disabled = true;
          vodClipResult.textContent = "A VOD-klipkérés eredménye nem igazolható. Ne ismételd meg: előbb ellenőrizd a Twitch klipjeit.";
        } else if (cause?.message === "TWITCH_VOD_CLIP_SCOPE_REQUIRED") vodClipResult.textContent = "A kapcsolt fiók nem adott channel:manage:clips jogosultságot. Engedélyezd újra a Twitch-kapcsolatot.";
        else if (cause?.message === "TWITCH_REAUTHORIZATION_REQUIRED") vodClipResult.textContent = "A Twitch-token újraengedélyezése szükséges.";
        else if (cause?.message === "TWITCH_VOD_CLIP_RATE_LIMITED") vodClipResult.textContent = "A Twitch korlátozta a klipkérést. Várj az újrapróbálással.";
        else if (cause?.message === "TWITCH_VOD_CLIP_NOT_AVAILABLE") vodClipResult.textContent = "A kiválasztott VOD nem érhető el vagy nem ehhez a kapcsolt csatornához tartozik.";
        else if (cause?.message === "TWITCH_VOD_CLIP_REQUEST_REJECTED") vodClipResult.textContent = "A Twitch elutasította a kérést (például AutoMod vagy a VOD klipkorlátozása miatt). Ellenőrizd a VOD beállításait és a címet.";
        else vodClipResult.textContent = "A VOD-klip most nem készült el. Ellenőrizd a Twitch-kapcsolatot és a VOD jogosultságot.";
      } finally { vodClipBusy=false;if (!vodClipResultUnknown) createVodClip.disabled = false; }
    });
    section.append(summary, goalsHeading, goals, videoHeading, videos, vodClipComposer, clipsHeading, clips, clipComposer, refresh);
    card.append(section);
    void refreshData();
  }

  async function load() {
    window.dispatchEvent(new Event("twitch-context-invalidated"));
    status.textContent = "Kapcsolatok betöltése…";
    const catalog=$("#connection-directory"),rows=$("#connection-rows");
    if(catalog)catalog.hidden=true;if(rows)rows.replaceChildren();
    grid.replaceChildren();
    tablist.replaceChildren();
    try {
      const overview = await api("/api/integrations");
      const list = Array.isArray(overview.providers) ? overview.providers : [];
      const entries = [];
      for (const provider of ["twitch", "youtube", "tiktok"]) {
        if (isTwitchAdmin && provider !== "twitch") continue;
        const row = list.find((item) => item.provider === provider);
        if (row) entries.push({ provider, configured: Boolean(row.configured), schemaReady: provider === "twitch" || overview.schemaReady !== false, connection: row.connection, requestedScopes: row.requestedScopes, permissionCatalog: row.permissionCatalog });
      }
      renderProviderTabs(entries);
      if (!isTwitchAdmin && params.get("provider") === "twitch" && params.has("permission")) { const target=document.getElementById("twitch-permission-title"); if(target){target.tabIndex=-1;requestAnimationFrame(()=>{target.focus({preventScroll:true});target.scrollIntoView({block:"start"});});} }
      if (params.get("provider") === "twitch" && params.get("status") === "connected" && !list.find((item)=>item.provider==="twitch")?.permissionCatalog) {
        const twitch = list.find((item) => item.provider === "twitch");
        const scopes = Array.isArray(twitch?.connection?.scopes) ? twitch.connection.scopes : [];
      showNotice(scopes.includes("channel:manage:broadcast") && scopes.includes("channel:manage:polls") && scopes.includes("channel:manage:redemptions") && scopes.includes("clips:edit") && scopes.includes("moderator:read:followers") && scopes.includes("channel:read:subscriptions") && scopes.includes("channel:read:goals") ? messages.connected : messages["scope-upgrade"]);
      }
      status.textContent = list.length ? "A mentett kapcsolati állapot betöltve. A tokenértékeket a felület nem kapja meg." : "Nem érkezett provider státusz.";
    } catch (error) {
      status.textContent = error?.message === "UNAUTHORIZED" ? "A munkamenet lejárt." : "A kapcsolatállapotok most nem érhetők el. Próbáld újra.";
      const retry = element("button", "action", "Újrapróbálás");
      retry.type = "button"; retry.addEventListener("click", load); grid.append(retry);
    }
  }

  const params = new URLSearchParams(location.search);
  const provider = params.get("provider");
  const callbackStatus = params.get("status");
  if (isTwitchAdmin) {
    document.title = "Twitch Management · SANCI9517 Creator Control Center";
    $("#pageTitle").textContent = "Twitch-kezelés";
    document.querySelector(".intro").classList.add("v3-workspace-head");
    document.querySelector(".eyebrow").textContent = "TWITCH CSATORNAKEZELÉS";
    document.querySelector(".lede").textContent = "Élő adás, tartalmak, moderáció és közösségi funkciók egy helyen. A natív Twitch-eszközök és a SANCI automatizáció külön jogosultságokkal, közös kezelési logikával működnek.";
    tablist.hidden = true;
    document.querySelector(".setup").hidden = true;
    const currentNavigation = document.querySelector("nav [aria-current=page]");
    if (currentNavigation) {const integrations=element("a","","Integrációk");integrations.href="/admin/integrations";currentNavigation.replaceWith(integrations);}
    const twitchNav=document.querySelector('nav a[href="/admin/twitch"]');if(twitchNav){twitchNav.setAttribute("aria-current","page");twitchNav.textContent="Twitch Management";}
    const back=document.querySelector(".intro .back-link");if(back){back.textContent="← Összes integráció";back.href="/admin/integrations";}
  }
  if (provider && callbackStatus) showNotice(`${labels[provider]?.name || "Platform"}: ${messages[callbackStatus] || "A kapcsolatállapot frissült."}`);
  for (const name of ["twitch", "youtube", "tiktok"]) $(`#${name}Redirect`).textContent = `${location.origin}/api/integrations/${name}/callback`;
  $("#logout").addEventListener("click", async () => {
    try { await api("/api/auth/logout", { method: "POST", headers: { "Origin": location.origin }, keepalive: true }); } catch {}
    location.replace("/admin/login");
  });
  void load();
})();
