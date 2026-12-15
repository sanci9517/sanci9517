(() => {
  "use strict";

  // The dashboard already owns a complete shell. The Visual Editor is a
  // focused canvas and deliberately stays outside this Admin redesign.
  const route = location.pathname.replace(/\/$/u, "") || "/";
  if (route === "/admin/editor" || route.startsWith("/admin/editor/")) return;
  // Cross-module work belongs to its owning Admin page. The shared menu and
  // global search are the navigation; page content must not duplicate it with
  // related-workspace strips or links into another module.
  const pageMain = document.querySelector("main");
  // The server-rendered scope must match an explicitly shared workspace.
  // Never infer access from the URL or fall back to the root Admin APIs.
  const creatorMatch = route.match(/^(\/creator\/([a-z][a-z0-9]*(?:-[a-z0-9]+)*))(?:\/(?:inbox|brand|design|schedule|page-catalog|releases|menu|library|templates))?$/u);
  const creatorScope = creatorMatch && pageMain?.dataset.creatorScope === creatorMatch[1] &&
    creatorMatch[2].length >= 3 && creatorMatch[2].length <= 32 ? creatorMatch[1] : "";
  if (route.startsWith("/creator/") && !creatorScope) return;
  const homePath = creatorScope || "/admin";
  let creatorVerified = false;
  const removeCrossModuleLinks = () => {
    if (!pageMain) return;
    for (const link of pageMain.querySelectorAll("a[href]")) {
      let destination;
      try { destination = new URL(link.getAttribute("href"), location.origin); }
      catch { continue; }
      const targetPath = destination.pathname.replace(/\/$/u, "") || "/";
      const isAdminRoute = targetPath === "/admin" || targetPath.startsWith("/admin/");
      // A verified media usage record links to its concrete Editor page.
      // Keep that resource action, not generic cross-workspace navigation.
      const mediaReference = route === "/admin/media" && targetPath === "/admin/editor"
        && link.closest("dialog.v3-media-usage-dialog .media-usage")
        && destination.searchParams.getAll("pageId").length === 1
        && [...destination.searchParams.keys()].length === 1
        && Boolean(destination.searchParams.get("pageId")?.trim()) && !destination.hash;
      if (destination.origin === location.origin && isAdminRoute && targetPath !== route && !mediaReference) {
        link.remove();
      }
    }
  };
  removeCrossModuleLinks();
  if (pageMain && typeof MutationObserver !== "undefined") {
    const pageLinkObserver = new MutationObserver(removeCrossModuleLinks);
    pageLinkObserver.observe(pageMain, { childList: true, subtree: true });
    window.addEventListener("pagehide", () => pageLinkObserver.disconnect(), { once: true });
  }
  // Admin dialogs must follow the visual viewport when the on-screen keyboard
  // opens. The helper is injected before the existing-shell early return so it
  // also covers routes whose navigation shell is rendered by the page itself.
  if (!document.querySelector('script[data-admin-dialog-viewport]')) {
    const viewportBridge = document.createElement("script");
    viewportBridge.src = "/assets/admin-dialog-viewport.js?v=20261211-visual-viewport-v1";
    viewportBridge.dataset.adminDialogViewport = "";
    document.head.append(viewportBridge);
  }
  if (document.querySelector(".app-shell > .sidebar") || document.body.classList.contains("admin-shell-ready")) return;
  // The approved Admin baseline is light. The user's server-side preference
  // replaces this safe first-paint default as soon as the scoped record loads.
  document.documentElement.dataset.theme = "light";

  const main = document.querySelector("main");
  if (!main) return;

  const designSystem = document.createElement("link");
  designSystem.rel = "stylesheet";
  designSystem.href = "/admin-design-system.css?v=20261211-video-v1";
  document.head.append(designSystem);
  if (!document.querySelector('meta[name="theme-color"]')) {
    const themeColor = document.createElement("meta");
    themeColor.name = "theme-color";
    themeColor.content = "#f5f5f8";
    document.head.append(themeColor);
  }

  const canonicalGroups = [
    { title: "Áttekintés", icon: "home", links: [["Főoldal", "/admin"]] },
    { title: "Weboldal", icon: "web", links: [["Oldalak", "/admin/pages"], ["Arculat és elrendezés", "/admin/design"], ["Menükezelő", "/admin/pages?workspace=navigation"], ["Előnézet és kiadások", "/admin/pages?workspace=releases"], ["Űrlapok és megkeresések", "/admin/forms"], ["Visual Editor", "/admin/editor"]], planned: ["Lábléc", "SEO és nyelvek"], order: ["Oldalak", "Arculat és elrendezés", "Menükezelő", "Lábléc", "Előnézet és kiadások", "SEO és nyelvek", "Űrlapok és megkeresések", "Visual Editor"] },
    { title: "Tartalom", icon: "video", links: [["Médiatár", "/admin/media"], ["Sablonkönyvtár", "/admin/pages?workspace=templates"]], planned: ["Videók és klipek", "Napló és cikkek", "Tartalomnaptár", "Gyűjtemények"], order: ["Videók és klipek", "Napló és cikkek", "Tartalomnaptár", "Gyűjtemények", "Médiatár", "Sablonkönyvtár"] },
    { title: "Adás és csatornák", icon: "live", links: [["Adásrend", "/admin/schedule"], ["Twitch-kezelés", "/admin/twitch"], ["YouTube-kezelés", "/admin/youtube"], ["OBS és overlay", "/admin/chatbot#bot-overlays", true]], planned: ["Adásvezérlő", "Kick-kezelés", "TikTok-kezelés"], order: ["Adásvezérlő", "Adásrend", "Twitch-kezelés", "YouTube-kezelés", "Kick-kezelés", "TikTok-kezelés", "OBS és overlay"] },
    { title: "Chatbot", icon: "bot", links: [["Bot állapota és próba", "/admin/chatbot#bot-overview", true], ["Parancsok", "/admin/chatbot"], ["Időzítők", "/admin/chatbot#bot-timers", true], ["Moderáció és szűrők", "/admin/chatbot#bot-moderation", true], ["FAQ és kulcsszavak", "/admin/chatbot#cb-flow-faq", true], ["Botfiókok és csatornák", "/admin/chatbot#bot-setup-checks", true], ["Teszt, kiadások és napló", "/admin/chatbot#bot-health", true]], planned: [], order: ["Bot állapota és próba", "Parancsok", "Időzítők", "Moderáció és szűrők", "FAQ és kulcsszavak", "Botfiókok és csatornák", "Teszt, kiadások és napló"] },
    { title: "Közösség", icon: "team", links: [["Közös játék", "/admin/community"], ["Nyereményjáték", "/admin/community#nyeremenyjatek", true], ["Hűségpontok és jutalmak", "/admin/chatbot#bot-points", true]], planned: ["Események és Discord"], order: ["Közös játék", "Nyereményjáték", "Hűségpontok és jutalmak", "Események és Discord"] },
    { title: "Üzlet", icon: "web", links: [], planned: ["Termékek", "Rendelések", "Tagság és támogatás", "Partnerek és szponzoráció"], order: ["Termékek", "Rendelések", "Tagság és támogatás", "Partnerek és szponzoráció"] },
    { title: "Analitika", icon: "video", links: [], planned: ["Webhely és csatornák", "Mentett jelentések"], order: ["Webhely és csatornák", "Mentett jelentések"] },
    { title: "Működtetés", icon: "ops", links: [["Integrációk", "/admin/integrations"]], planned: ["Automatizációk", "Futási napló", "Értesítések", "AI segítség"], order: ["Integrációk", "Automatizációk", "Futási napló", "Értesítések", "AI segítség"] },
    { title: "Beállítások", icon: "ops", links: [], planned: ["Csapat és szerepkörök", "Webhelyeim", "Domain és közzététel", "Mentések és visszaállítás", "Biztonság és adatkezelés", "Választható modulok", "Súgó és tervezési jegyzetek"], order: ["Csapat és szerepkörök", "Webhelyeim", "Domain és közzététel", "Mentések és visszaállítás", "Biztonság és adatkezelés", "Választható modulok", "Súgó és tervezési jegyzetek"] },
  ];
  // Translate only implemented, site-bound destinations. No root Admin/API
  // fallback, no inferred entitlement, and no new provider authorization.
  const creatorDestinations = new Map([
    ["/admin", homePath],
    ["/admin/pages", homePath + "/page-catalog"],
    ["/admin/design", homePath + "/design"],
    ["/admin/pages?workspace=navigation", homePath + "/menu"],
    ["/admin/pages?workspace=releases", homePath + "/releases"],
    ["/admin/forms", homePath + "/inbox"],
    ["/admin/editor", homePath + "/editor"],
    ["/admin/media", homePath + "/library"],
    ["/admin/pages?workspace=templates", homePath + "/templates"],
    ["/admin/schedule", homePath + "/schedule"]
  ]);
  // Store the canonical Admin route identifiers, then resolve recent items
  // back to this Creator's path-bound destinations in the shared shell.
  const recentPreferenceRoutes = ["/admin", "/admin/design", "/admin/media", "/admin/forms", "/admin/schedule"];
  const creatorRecentRoutes = creatorScope
    ? new Map(recentPreferenceRoutes.flatMap(canonical => {
      const href = creatorDestinations.get(canonical);
      return href ? [[canonical, href]] : [];
    }))
    : null;
  const creatorRecentRouteForPath = creatorRecentRoutes
    ? new Map([...creatorRecentRoutes].map(([canonical, href]) => [href.split(/[?#]/u, 1)[0], canonical]))
    : null;
  const groups = creatorScope ? canonicalGroups.map(group => ({
    ...group,
    links: group.title === "Beállítások" ? [["Fiókbiztonság", homePath + "/security"]]
      : group.links.filter(([, href]) => creatorDestinations.has(href))
        .map(([title, href]) => [title, creatorDestinations.get(href)]),
    planned: [],
    order: group.title === "Beállítások" ? ["Fiókbiztonság"] : group.order
  })) : canonicalGroups;
  const path = route;
  const pageWorkspace=new URLSearchParams(location.search).get("workspace");
  const pageWorkspaces={navigation:"Menükezelő",templates:"Sablonkönyvtár",releases:"Előnézet és kiadások"};
  const pageWorkspaceActive=path==="/admin/pages"&&Object.hasOwn(pageWorkspaces,pageWorkspace);
  const activePath = pageWorkspaceActive ? path+"?workspace="+pageWorkspace : path === "/admin/integrations" && document.body.dataset.v3Workspace !== "connections" && new URLSearchParams(location.search).get("provider") === "twitch" ? "/admin/twitch" : path;
  const label = pageWorkspaceActive ? pageWorkspaces[pageWorkspace] : activePath === "/admin/twitch"
    ? "Twitch Management"
    : main.querySelector("h1")?.textContent?.trim() || document.title.split(/[·|]/u)[0].trim() || "Admin";
  let role = main.dataset.siteRole || "";
  let firstSiteSubviews = !role && document.body.dataset.tenantManagedChatbot !== "true";
  let availability=null;
  function activeDestination() {
    const hash=location.hash;
    if (creatorScope && path !== homePath) return path === homePath + "/brand" ? homePath + "/design" : path;
    if (creatorScope) return ["#pages","#media","#navigation"].includes(hash) ? creatorScope + hash : creatorScope;
    if(path==="/admin/chatbot"){
      if(hash==="#bot-commands")return path;
      if(groups.some(g=>g.links.some(([,href,local])=>href===path+hash&&(!local||firstSiteSubviews))))return path+hash;
    }
    if(path==="/admin/community"&&hash==="#nyeremenyjatek"&&firstSiteSubviews)return path+hash;
    return activePath;
  }
  function allowed(menuHref){
    if (creatorScope) return creatorVerified;
    if(!availability)return true;
    const dest=new URL(menuHref,location.origin).pathname;
    if(dest==="/admin/youtube")return availability.youtube===true;
    if(dest==="/admin/community")return availability.community===true;
    if(dest==="/admin/twitch")return availability.twitch===true;
    if(dest==="/admin/chatbot")return availability.chatbot===true;
    if(Array.isArray(availability.paths))return availability.paths.includes(dest);
    if(!availability.firstSite)return dest==="/admin";
    return true;
  }

  const skip = document.querySelector('a.skip-link, a.skip, a[href="#main"]') || (() => {
    const node = document.createElement("a");
    node.href = "#main";
    node.className = "admin-skip-link";
    node.textContent = "Ugrás a fő tartalomra";
    document.body.prepend(node);
    return node;
  })();
  skip.classList.add("admin-skip-link");
  if (!main.id) main.id = "main";

  const aside = document.createElement("aside");
  aside.className = "admin-sidebar";
  aside.id = "adminSidebar";
  aside.setAttribute("aria-label", creatorScope ? "Creator Studio navigáció" : "SANCI Studio navigáció");
  const brand = document.createElement("a");
  brand.className = "admin-brand";
  brand.href = homePath;
  brand.setAttribute("aria-label", creatorScope ? "Creator Studio – vezérlőpult" : "SANCI Studio – vezérlőpult");
  const brandMark = document.createElement("span");
  brandMark.className = "admin-brand-mark";
  brandMark.setAttribute("aria-hidden", "true");
  const logo = document.createElement("img");
  if (!creatorScope) logo.src = "/assets/sanci-v3/sanci-logo.webp";
  logo.alt = "";
  logo.width = 40;
  logo.height = 40;
  if (creatorScope) brandMark.textContent = "C";
  else brandMark.append(logo);
  const brandCopy = document.createElement("span");
  const brandName = document.createElement("strong");
  if (creatorScope) { brandCopy.style.minWidth = "0"; brandName.style.overflowWrap = "anywhere"; }
  brandName.textContent = creatorScope ? "Creator Studio" : "SANCI Studio";
  const brandCaption = document.createElement("small");
  brandCaption.textContent = "Alkotói kezelőpult";
  brandCopy.append(brandName, brandCaption);
  brand.append(brandMark, brandCopy);
  aside.append(brand);
  const drawerClose=document.createElement("button");
  drawerClose.type="button";drawerClose.className="admin-drawer-close";drawerClose.textContent="×";
  drawerClose.setAttribute("aria-label","Menü bezárása");
  aside.append(drawerClose);
  const siteBadge=document.createElement("div");
  siteBadge.className="admin-drawer-site";siteBadge.hidden=true;
  const siteCaption=document.createElement("small");siteCaption.textContent="Aktuális webhely";
  const siteName=document.createElement("strong");siteBadge.append(siteName,siteCaption);aside.append(siteBadge);


  const nav = document.createElement("nav");
  nav.className = "admin-nav";
  nav.setAttribute("aria-label", "Admin főmenü");
  function renderNavigation() {
    const items = role === "viewer"
      ? new Set(["/admin"])
      : role === "editor"
        ? new Set(["/admin", "/admin/editor", "/admin/pages", "/admin/schedule", "/admin/media", "/admin/forms"])
        : null;
    nav.replaceChildren();
  for (const group of groups) {
    const visibleLinks = group.links.filter(([, href, local]) => (!local || firstSiteSubviews) && allowed(href) && (!items || items.has(new URL(href,location.origin).pathname)));
    const missing=availability?.firstSite===true&&role==="admin"?group.links.filter(([,href])=>["/admin/youtube","/admin/community"].includes(new URL(href,location.origin).pathname)&&!allowed(href)).map(([title])=>title):[];
    const plannedItems = !creatorScope&&!items&&availability?.firstSite!==false ? [...(group.planned || []),...missing] : [];
    if (!visibleLinks.length && !plannedItems.length) continue;
    const section = document.createElement("section");
    section.className = "admin-nav-group";
    const addLink = (container, [title, href]) => {
      const link = document.createElement("a");
      link.href = href;
      link.textContent = title;
      if (href === activeDestination()) {
        link.setAttribute("aria-current", "page");
      }
      container.append(link);
    };
    if (visibleLinks.length + plannedItems.length > 1) {
      const disclosure = document.createElement("details");
      disclosure.className = "admin-nav-disclosure";
      disclosure.open = visibleLinks.some(([, href]) => href === activeDestination());
      const heading = document.createElement("summary");
      heading.textContent = group.title;
      heading.dataset.v3Icon = group.icon || "web";
      const links = document.createElement("div");
      links.className = "admin-nav-links";
      const ordered=group.order||[...visibleLinks.map(([title])=>title),...plannedItems];
      for (const title of ordered) {
        const item=visibleLinks.find(([name])=>name===title);
        if(item){addLink(links,item);continue;}
        if(!plannedItems.includes(title))continue;
        const planned = document.createElement("span");
        planned.className = "admin-nav-planned";
        const name = document.createElement("span");
        name.textContent = title;
        const status = document.createElement("small");
        status.textContent = missing.includes(title)?"Nem elérhető":"Fejlesztés alatt";
        planned.append(name, document.createTextNode(" "), status);
        links.append(planned);
      }
      disclosure.append(heading, links);
      section.append(disclosure);
    } else {
      addLink(section, visibleLinks[0]);
      section.firstElementChild.dataset.v3Icon = group.icon || "web";
    }
    nav.append(section);
  }
  }
  renderNavigation();
  function syncNavLocation() {
    const active=activeDestination();
    let current=null;
    for(const link of nav.querySelectorAll("a[href]")){
      if(link.getAttribute("href")===active){
        link.setAttribute("aria-current","page");current=link;
        const disclosure=link.closest("details");if(disclosure)disclosure.open=true;
      }else link.removeAttribute("aria-current");
    }
    if(creatorScope||path==="/admin/chatbot"||path==="/admin/community")crumbCurrent.textContent=current?.textContent?.trim()||label;
  }
  window.addEventListener("hashchange",syncNavLocation);
  window.addEventListener("popstate",syncNavLocation);
  window.addEventListener("sanci-admin-subview",syncNavLocation);
  aside.append(nav);
  // The shared Creator shell replaces the hidden Admin sidebar, so retain its
  // already-scoped logout control in the visible navigation. The Home script
  // wires this button to the path-bound Creator session endpoint.
  const creatorLogout=creatorScope?document.querySelector(".creator-home-shell-sentinel #logout"):null;
  if(creatorLogout)aside.append(creatorLogout);
  const sharedLogout = creatorScope && !creatorLogout ? document.createElement("button") : null;
  if (sharedLogout) {
    sharedLogout.type = "button";
    sharedLogout.className = "admin-public-link admin-creator-logout";
    sharedLogout.hidden = true;
    sharedLogout.textContent = "Kijelentkezés";
    sharedLogout.addEventListener("click", async () => {
      if (!creatorVerified || sharedLogout.disabled) return;
      sharedLogout.disabled = true;
      try {
        const response = await fetch(creatorScope + "/logout", {method:"POST", credentials:"same-origin", cache:"no-store"});
        if (!response.ok) throw new Error();
        location.replace("/admin/login");
      } catch {
        sharedLogout.disabled = false;
        sharedLogout.textContent = "A kijelentkezés nem sikerült. Próbáld újra.";
      }
    });
    aside.append(sharedLogout);
  }
  const preferencesDisclosure = document.createElement("details");
  preferencesDisclosure.className = "admin-preferences-disclosure";
  const preferencesHeading = document.createElement("summary");
  preferencesHeading.textContent = "Saját megjelenés";
  preferencesDisclosure.append(preferencesHeading);
  aside.append(preferencesDisclosure);
  if (creatorScope) preferencesDisclosure.hidden = true; // shown after the path-bound preference record is verified
  const publicLink = document.createElement("a");
  publicLink.className = "admin-public-link";
  publicLink.href = creatorScope ? "/" + creatorScope.slice("/creator/".length) : "/";
  publicLink.target = "_blank";
  publicLink.rel = "noopener noreferrer";
  publicLink.textContent = "Publikus webhely megtekintése ↗";
  aside.append(publicLink);

  const backdrop = document.createElement("button");
  backdrop.className = "admin-backdrop";
  backdrop.type = "button";
  backdrop.tabIndex = -1;
  backdrop.setAttribute("aria-label", "Navigáció bezárása");

  const bar = document.createElement("header");
  bar.className = "admin-shell-bar";
  const menuButton = document.createElement("button");
  menuButton.className = "admin-menu-toggle";
  menuButton.type = "button";
  menuButton.textContent = "☰";
  menuButton.setAttribute("aria-label", "Navigáció megnyitása");
  menuButton.setAttribute("aria-controls", aside.id);
  menuButton.setAttribute("aria-expanded", "false");
  const breadcrumb = document.createElement("div");
  breadcrumb.className = "admin-breadcrumb";
  const crumbRoot = document.createElement("a");
  crumbRoot.href = homePath;
  crumbRoot.textContent = "Főoldal";
  crumbRoot.setAttribute("aria-label", "Vissza a jogosult munkaterület főoldalára");
  const crumbCurrent = document.createElement("strong");
  crumbCurrent.textContent = label;
  crumbCurrent.setAttribute("aria-current", "page");
  breadcrumb.append(crumbRoot, crumbCurrent);
  const actions = document.createElement("div");
  actions.className = "admin-shell-actions";
  bar.append(menuButton, breadcrumb, actions);

  // Keep page-specific draft/publish actions with their own workspace content.
  // The global toolbar should stay compact on narrow screens and contain only
  // cross-workspace controls.
  const pageActions = document.createElement("div");
  pageActions.className = "admin-page-actions";
  pageActions.setAttribute("aria-label", "Munkaterület műveletei");

  const searchButton = document.createElement("button");
  searchButton.className = "admin-search-trigger";
  searchButton.type = "button";
  searchButton.setAttribute("aria-haspopup", "dialog");
  searchButton.setAttribute("aria-controls", "adminSearchDialog");
  searchButton.setAttribute("aria-expanded", "false");
  searchButton.setAttribute("aria-label", "Keresés a munkaterületek között");
  const searchIcon = document.createElement("span");
  searchIcon.setAttribute("aria-hidden", "true");
  searchIcon.textContent = "⌕";
  const searchLabel = document.createElement("span");
  searchLabel.className = "admin-search-label";
  searchLabel.textContent = "Keresés";
  const searchShortcut = document.createElement("kbd");
  searchShortcut.className = "admin-search-shortcut";
  searchShortcut.textContent = "Ctrl K";
  searchButton.append(searchIcon, searchLabel, searchShortcut);

  // Theme and experience are presentation preferences only. The server resolves
  // the current tenant from this request's host/session; never persist them locally.
  const themeToggle = document.createElement("button");
  themeToggle.className = "admin-theme-toggle";
  themeToggle.id = "adminThemeToggle";
  themeToggle.type = "button";
  themeToggle.disabled = true;
  themeToggle.setAttribute("aria-label", "Téma betöltése…");
  const themeIcon = document.createElement("span");
  themeIcon.setAttribute("aria-hidden", "true");
  themeIcon.textContent = "◐";
  const themeLabel = document.createElement("span");
  themeLabel.className = "admin-theme-label";
  themeLabel.textContent = "Téma betöltése";
  themeToggle.append(themeIcon, themeLabel);
  const experienceLabel = document.createElement("label");
  experienceLabel.className = "admin-experience-control";
  const experienceCaption = document.createElement("span");
  experienceCaption.textContent = "Felület";
  const experienceSelect = document.createElement("select");
  experienceSelect.id = "adminExperience";
  experienceSelect.setAttribute("aria-label", "Adminfelület részletessége");
  experienceSelect.disabled = true;
  for (const [value, text] of [["beginner", "Kezdő"], ["advanced", "Haladó"], ["pro", "Pro"]]) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = text;
    experienceSelect.append(option);
  }
  const experienceStatus = document.createElement("span");
  experienceStatus.className = "admin-experience-status";
  experienceStatus.setAttribute("role", "status");
  experienceStatus.setAttribute("aria-live", "polite");
  experienceStatus.textContent = "Nézet betöltése…";
  experienceLabel.append(experienceCaption, experienceSelect);
  preferencesDisclosure.append(experienceLabel, experienceStatus);
  actions.append(searchButton, themeToggle);
  if (creatorScope) { themeToggle.hidden = true; searchButton.disabled = true; }

  // Preserve actual controls (and their existing listeners) while replacing
  // only the inconsistent legacy page headers/navigation.
  for (const oldHeader of [...document.querySelectorAll("body > header")]) {
    const candidates = [...oldHeader.querySelectorAll("button, [data-admin-shell-action], a[target='_blank']")];
    for (const node of candidates) {
      if (node.matches("#save, #publish, [data-admin-page-action]")) pageActions.append(node);
      else actions.append(node);
    }
    oldHeader.remove();
  }
  if (pageActions.childElementCount && pageMain) pageMain.prepend(pageActions);
  document.body.prepend(aside, backdrop, bar);
  document.body.classList.add("admin-shell-ready");

  // Search only the links already exposed by this role-filtered navigation.
  // It is a shortcut to existing workspaces, never a second permission model.
  const searchAliases = {
    "/admin": "kezdolap vezérlőpult áttekintés dashboard home",
    "/admin/design": "brand kit arculat dizajn megjelenes szinek",
    "/admin/media": "mediatár kepek fajlok feltoltes eszkozok",
    "/admin/forms": "urlap bekuldesek bejovo valaszok inbox",
    "/admin/schedule": "adasrend stream naptar utemezes",
    "/admin/twitch": "twitch elo adas csatorna",
    "/admin/chatbot": "chatbot parancs idozito moderacio",
    "/admin/community": "kozosseg tagok jutalmak",
    "/admin/integrations": "integraciok kapcsolatok oauth",
    "/admin/youtube": "youtube videok studio tartalom"
  };
  const normalizeSearch = (value) => String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/gu, "")
    .toLocaleLowerCase("hu-HU")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  const buildSearchIndex=()=>[...nav.querySelectorAll("a[href]")].flatMap((link) => {
    const url = new URL(link.href, location.origin);
    if (url.origin !== location.origin) return [];
    const title = link.textContent.trim();
    const group = link.closest(".admin-nav-group")?.querySelector("h2, summary")?.textContent?.trim() || "Admin";
    return [{ href: `${url.pathname}${url.search}${url.hash}`, title, group,
      terms: normalizeSearch(`${title} ${group} ${url.pathname} ${searchAliases[url.pathname] || ""}`) }];
  });
  // Only link directly to controls with stable native anchors or an existing
  // hash-aware tab. A search result never submits a form or changes provider state.
  const anchoredTasks = [
    ["/admin/media", "mediaUploadPanel", "Fájl feltöltése", "kep media upload"],
    ["/admin/schedule", "edit-title", "Új adás felvétele", "adasrend idopont stream musor"],
    ["/admin/forms", "inbox", "Beérkező űrlapok", "uzenet ajanlatkeres megkereses inbox"],
    ["/admin/design", "controls", "Webhely arculatának szerkesztése", "brand kit szin betutipus"]
  ];
  const buildTaskSearchIndex=()=>anchoredTasks.filter(([path])=>searchIndex.some(item=>item.href===path))
    .map(([path,target,title,aliases])=>({href:path+"#"+target,title,group:"Feladat · "+searchIndex.find(item=>item.href===path).title,terms:normalizeSearch(title+" "+aliases)}));
  let searchIndex=buildSearchIndex(),taskSearchIndex=buildTaskSearchIndex();
  syncNavLocation();
  const searchDialog = document.createElement("dialog");
  searchDialog.className = "admin-search-dialog";
  searchDialog.id = "adminSearchDialog";
  searchDialog.setAttribute("aria-labelledby", "adminSearchTitle");
  const searchHeading = document.createElement("h2");
  searchHeading.id = "adminSearchTitle";
  searchHeading.textContent = "Ugrás egy munkaterületre";
  const searchSection = document.createElement("p");
  searchSection.id = "adminSearchSection";
  searchSection.className = "admin-search-section";
  searchSection.setAttribute("aria-hidden", "true");
  const searchDescription = document.createElement("p");
  searchDescription.className = "admin-search-description";
  searchDescription.textContent = "Az ezen a fiókon elérhető adminoldalak és feladatok között keres.";
  const searchInput = document.createElement("input");
  searchInput.id = "adminSearchInput";
  searchInput.type = "search";
  searchInput.autocomplete = "off";
  searchInput.placeholder = "Például: fájl feltöltése vagy új adás";
  searchInput.setAttribute("role", "combobox");
  searchInput.setAttribute("aria-label", "Admin-oldalak keresése");
  searchInput.setAttribute("aria-autocomplete", "list");
  searchInput.setAttribute("aria-controls", "adminSearchResults");
  searchInput.setAttribute("aria-expanded", "true");
  const searchResults = document.createElement("div");
  searchResults.className = "admin-search-results";
  searchResults.id = "adminSearchResults";
  searchResults.setAttribute("role", "listbox");
  searchResults.setAttribute("aria-label", "Elérhető Admin-oldalak");
  const searchStatus = document.createElement("p");
  searchStatus.className = "admin-search-status";
  searchStatus.setAttribute("role", "status");
  searchStatus.setAttribute("aria-live", "polite");
  const searchFooter = document.createElement("p");
  searchFooter.className = "admin-search-footer";
  searchFooter.textContent = "↑ ↓ választás · Enter megnyitás · Esc bezárás";
  searchDialog.append(searchHeading, searchDescription, searchInput, searchSection, searchResults, searchStatus, searchFooter);
  document.body.append(searchDialog);
  let matchingSearchItems = [];
  let activeSearchIndex = -1;
  const syncActiveSearchResult = () => {
    const options = [...searchResults.querySelectorAll('[role="option"]')];
    options.forEach((option, index) => option.setAttribute("aria-selected", String(index === activeSearchIndex)));
    if (activeSearchIndex >= 0 && options[activeSearchIndex]) {
      searchInput.setAttribute("aria-activedescendant", options[activeSearchIndex].id);
      options[activeSearchIndex].scrollIntoView({ block: "nearest" });
    } else {
      searchInput.removeAttribute("aria-activedescendant");
    }
  };
  const renderSearchResults = () => {
    const tokens = normalizeSearch(searchInput.value).split(/\s+/u).filter(Boolean);
    const byPath = new Map(searchIndex.filter(item=>!/[?#]/u.test(item.href)).map(item => [item.href,item]));
    if (creatorRecentRoutes) {
      for (const [canonical, href] of creatorRecentRoutes) {
        const item = searchIndex.find(candidate => candidate.href === href);
        if (item) byPath.set(canonical, item);
      }
    }
    const currentRecentPath = creatorRecentRouteForPath?.get(route) || route;
    const recentItems = (preferences?.recentRoutes || [])
      .filter(path => path !== currentRecentPath)
      .map(path => byPath.get(path))
      .filter(Boolean)
      .slice(0, 5);
    matchingSearchItems = tokens.length
      ? [...searchIndex, ...taskSearchIndex].filter((item) => tokens.every((token) => item.terms.includes(token)))
        .map((item) => ({ item, rank: tokens.filter(token => normalizeSearch(item.title).includes(token)).length }))
        .sort((a, b) => b.rank - a.rank).map(({ item }) => item)
      : recentItems;
    activeSearchIndex = matchingSearchItems.length ? 0 : -1;
    searchResults.replaceChildren();
    searchSection.textContent = tokens.length ? "Találatok" : "Legutóbbi munkaterületek";
    if (!tokens.length) {
      searchStatus.textContent = recentItems.length
        ? `${recentItems.length} korábban megnyitott munkaterület.`
        : recentRoutesAvailable
          ? "Itt jelennek meg a nemrég megnyitott, számodra elérhető munkaterületek."
          : "A közelmúlt most nem érhető el. A keresés és a teljes jogosult menü továbbra is használható.";
      searchInput.removeAttribute("aria-activedescendant");
    } else if (!matchingSearchItems.length) {
      searchStatus.textContent = "Nincs ilyen nevű, ezen az oldalon elérhető munkaterület.";
      searchInput.removeAttribute("aria-activedescendant");
      return;
    } else {
      searchStatus.textContent = `${matchingSearchItems.length} találat`;
    }
    matchingSearchItems.forEach((item, index) => {
      const option = document.createElement("a");
      option.className = "admin-search-result";
      option.id = `adminSearchResult${index}`;
      option.href = item.href;
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", String(index === activeSearchIndex));
      const name = document.createElement("span");
      name.className = "admin-search-result-title";
      name.textContent = item.title;
      const context = document.createElement("small");
      context.textContent = tokens.length ? item.group : "Legutóbb megnyitott";
      option.append(name, context);
      option.addEventListener("mouseenter", () => {
        activeSearchIndex = index;
        syncActiveSearchResult();
      });
      option.addEventListener("click", () => searchDialog.close());
      searchResults.append(option);
    });
    syncActiveSearchResult();
  };
  const openSearch = () => {
    if (creatorScope && !creatorVerified) return;
    if (searchDialog.open) {
      searchInput.focus();
      return;
    }
    renderSearchResults();
    searchDialog.showModal();
    searchButton.setAttribute("aria-expanded", "true");
    requestAnimationFrame(() => searchInput.focus());
  };
  searchButton.addEventListener("click", openSearch);
  searchInput.addEventListener("input", renderSearchResults);
  searchInput.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && searchDialog.open) {
      event.preventDefault();
      searchDialog.close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!matchingSearchItems.length) return;
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      activeSearchIndex = (activeSearchIndex + delta + matchingSearchItems.length) % matchingSearchItems.length;
      syncActiveSearchResult();
    } else if (event.key === "Enter" && activeSearchIndex >= 0) {
      event.preventDefault();
      searchResults.querySelectorAll('[role="option"]')[activeSearchIndex]?.click();
    }
  });
  searchDialog.addEventListener("close", () => {
    searchButton.setAttribute("aria-expanded", "false");
    searchInput.value = "";
    renderSearchResults();
    if (document.visibilityState === "visible" && searchButton.isConnected) searchButton.focus();
  });

  const mobileViewport = window.matchMedia("(max-width: 900px)");
  const setOpen = (open) => {
    const mobile = mobileViewport.matches;
    aside.classList.toggle("is-open", open);
    backdrop.classList.toggle("is-visible", open);
    menuButton.setAttribute("aria-expanded", String(open));
    menuButton.setAttribute("aria-label", open ? "Navigáció bezárása" : "Navigáció megnyitása");
    document.body.classList.toggle("admin-nav-open", open);
    aside.inert = mobile && !open;
    // The drawer is the active mobile layer. Hide the page, header actions,
    // and skip link from keyboard and assistive-technology navigation until it closes.
    main.inert = mobile && open;
    bar.inert = mobile && open;
    skip.inert = mobile && open;
  };
  menuButton.addEventListener("click", () => {
    const open = menuButton.getAttribute("aria-expanded") !== "true";
    setOpen(open);
    if (open) {
      requestAnimationFrame(() => {
        if (menuButton.getAttribute("aria-expanded") === "true") aside.querySelector("a")?.focus();
      });
    }
  });
  const closeAndFocus=()=>{setOpen(false);menuButton.focus();};
  backdrop.addEventListener("click",closeAndFocus);
  drawerClose.addEventListener("click",closeAndFocus);
  aside.addEventListener("click", (event) => {
    const link=event.target.closest("a");if(!link)return;
    const wasOpen=menuButton.getAttribute("aria-expanded")==="true";
    setOpen(false);
    if(wasOpen&&(link.target==="_blank"||new URL(link.href).pathname===location.pathname))menuButton.focus();
  });
  document.addEventListener("keydown", (event) => {
    if (!event.repeat && (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLocaleLowerCase("en-US") === "k") {
      event.preventDefault();
      openSearch();
      return;
    }
    const open = menuButton.getAttribute("aria-expanded") === "true";
    const mobile = mobileViewport.matches;
    if (event.key === "Escape" && open) {
      setOpen(false);
      menuButton.focus();
    } else if (event.key === "Tab" && open && mobile) {
      const focusable = [...aside.querySelectorAll("a[href], button:not(:disabled), summary")].filter(node => node.getClientRects().length && !node.closest("[hidden]") && ![...aside.querySelectorAll("details:not([open])")].some(details=>details.contains(node)&&details.firstElementChild!==node));
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && (document.activeElement === first || !aside.contains(document.activeElement))) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !aside.contains(document.activeElement))) {
        event.preventDefault();
        first?.focus();
      }
    }
  });
  // Mobile address-bar and keyboard height changes must not dismiss the menu.
  // Only crossing the desktop breakpoint changes its interaction mode.
  const closeDrawerOnDesktop = () => setOpen(false);
  if (typeof mobileViewport.addEventListener === "function") {
    mobileViewport.addEventListener("change", closeDrawerOnDesktop);
  } else {
    // Safari versions before MediaQueryList.addEventListener use addListener.
    mobileViewport.addListener(closeDrawerOnDesktop);
  }
  setOpen(false);

  const experienceLevels = new Set(["beginner", "advanced", "pro"]);
  const themeLevels = new Set(["light", "dark"]);
  let preferences = null;
  let recentRouteWrite = Promise.resolve();
  let recentRoutesAvailable = false;
  const readJson = async (response) => {
    const result = await response.json().catch(() => null);
    if (response.status === 401) {
      location.replace("/admin/login");
      throw new Error("A munkamenet lejárt.");
    }
    return result;
  };
  const applyExperience = (experience) => {
    if (!experienceLevels.has(experience)) return false;
    document.body.dataset.adminExperience = experience;
    experienceSelect.value = experience;
    return true;
  };
  const applyTheme = (theme) => {
    if (!themeLevels.has(theme)) return false;
    document.documentElement.dataset.theme = theme;
    themeToggle.setAttribute("aria-label", theme === "light" ? "Sötét téma bekapcsolása" : "Világos téma bekapcsolása");
    themeToggle.setAttribute("aria-pressed", String(theme === "dark"));
    themeIcon.textContent = theme === "light" ? "☾" : "☼";
    themeLabel.textContent = theme === "light" ? "Sötét mód" : "Világos mód";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === "light" ? "#f5f5f8" : "#101216";
    return true;
  };
  const applyPreferences = (data) => {
    if (!themeLevels.has(data?.theme) || !experienceLevels.has(data?.experience) || !Array.isArray(data?.focusModules) ||
        !Array.isArray(data?.recentRoutes) ||
        !Number.isSafeInteger(data?.revision) || data.revision < 0) return false;
    preferences = { ...preferences, theme: data.theme, experience: data.experience,
      focusModules: [...data.focusModules], recentRoutes: data.recentRoutes.filter(path => creatorRecentRoutes?.has(path) || searchIndex.some(item => new URL(item.href, location.origin).pathname === path)), revision: data.revision };
    applyTheme(preferences.theme);
    applyExperience(preferences.experience);
    return true;
  };
  const applyCreatorBrand = (value) => {
    if (!creatorScope || !creatorVerified || typeof value?.name !== "string" ||
        !value.name.trim() || value.name.length > 64) return;
    brandName.textContent = value.name;
    siteName.textContent = value.name;
    siteBadge.hidden = true; // the workspace name is already in the brand block
    brand.setAttribute("aria-label", value.name + " – vezérlőpult");
    const fallback = () => { brandMark.textContent = Array.from(value.name.trim())[0].toUpperCase(); };
    fallback();
    if (typeof value.logoId === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/u.test(value.logoId)) {
      const current = logo.cloneNode();
      current.addEventListener("error", () => { if (brandMark.contains(current)) fallback(); },{once:true});
      current.src = creatorScope + "/media?id=" + value.logoId;
      brandMark.replaceChildren(current);
    }
  };
  if (creatorScope && path === creatorScope + "/brand")
    window.addEventListener("creator-admin-brand-saved", event => applyCreatorBrand(event.detail));
  const loadExperience = async () => {
    try {
      if (creatorScope) {
        const response = await fetch(creatorScope + "/session", {
          credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" }
        });
        if (response.status === 401 || response.status === 403) {
          location.replace("/admin/login");
          return;
        }
        const session = await response.json().catch(() => null);
        const user = session?.data?.user;
        if (!response.ok || session?.ok !== true || session.data.authenticated !== true ||
            user?.role !== "admin" || typeof user.id !== "string" || !user.id) {
          throw new Error("A saját munkatér nem igazolható.");
        }
        role = "admin";
        creatorVerified = true;
        if (sharedLogout) sharedLogout.hidden = false;
        if (typeof user.displayName === "string" && user.displayName.trim()) {
          siteName.textContent = user.displayName;
          siteBadge.hidden = false;
        }
        applyCreatorBrand(session.data.branding);
        renderNavigation();
        syncNavLocation();
        searchIndex = buildSearchIndex();
        taskSearchIndex = buildTaskSearchIndex();
        searchButton.disabled = false;
        const fallbackSecurity = document.getElementById("creator-security-fallback");
        if (fallbackSecurity) fallbackSecurity.hidden = true;
        // Use the same preference schema and storage with the path-bound
        // server authorization adapter, never the default site's API.
        try {
          const prefResponse = await fetch(creatorScope + "/ui-preferences", {
            credentials:"same-origin",cache:"no-store",headers:{Accept:"application/json"}
          });
          const result = await readJson(prefResponse);
          if (!prefResponse.ok || result?.ok !== true || result.data?.ownerUserId !== user.id)
            throw new Error("A saját megjelenítés nem igazolható.");
          preferences = {ownerUserId:user.id};
          if (!applyPreferences(result.data)) throw new Error("Érvénytelen megjelenítési beállítás.");
          preferences.recentRoutes = result.data.recentRoutes.filter(path => creatorRecentRoutes?.has(path));
          recentRoutesAvailable = true;
          themeToggle.hidden = false;
          preferencesDisclosure.hidden = false;
          themeToggle.disabled = false;
          experienceSelect.disabled = false;
          experienceStatus.textContent = "A saját fiókod és webhelyed megjelenítése.";
        } catch {
          preferences = null;
          const notice = document.getElementById("creator-navigation-status");
          if (notice) notice.textContent = "A saját megjelenítés most nem érhető el. A navigáció továbbra is használható.";
        }
        recentRouteWrite = recordRecentRoute(user.id);
        return;
      }
      const sessionResponse = await fetch("/api/auth/session", {
        credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json", "X-SANCI-Admin-Navigation":"1" }
      });
      const session = await readJson(sessionResponse);
      const ownerUserId = session?.ok === true && session.data?.authenticated === true
        ? session.data.user?.id
        : null;
      if (typeof ownerUserId !== "string" || !ownerUserId) {
        location.replace("/admin/login");
        throw new Error("A munkamenet nem igazolható.");
      }

      const verified=session?.data?.navigation;
      if(verified&&typeof verified.firstSite==="boolean"){
        availability=verified;
        role=["admin","editor","viewer"].includes(session.data.user.role)?session.data.user.role:"viewer";
        firstSiteSubviews=verified.firstSite&&role==="admin";
        if(typeof verified.siteName==="string"&&verified.siteName.trim()){
          siteName.textContent=verified.siteName;siteBadge.hidden=false;
        }
        if(!verified.firstSite){
          logo.remove();brandMark.textContent="C";brandName.textContent="Creator Studio";
          brand.setAttribute("aria-label","Creator Studio – vezérlőpult");
        }
        const openGroups=new Set([...nav.querySelectorAll("details[open] > summary")].map(node=>node.textContent));
        const activeNav=nav.contains(document.activeElement)?document.activeElement:null;
        renderNavigation();syncNavLocation();
        for(const summary of nav.querySelectorAll("details > summary"))if(openGroups.has(summary.textContent))summary.parentElement.open=true;
        if(activeNav){
          const focused=[...nav.querySelectorAll("a[href], summary")].find(node=>node.tagName===activeNav.tagName&&node.textContent===activeNav.textContent);
          (focused||brand).focus({preventScroll:true});
        }
        searchIndex=buildSearchIndex();taskSearchIndex=buildTaskSearchIndex();
        if(searchDialog.open)renderSearchResults();
      }
      const preferenceResponse = await fetch("/api/admin/ui-preferences", {
        credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" }
      });
      const preferenceResult = await readJson(preferenceResponse);
      const data = preferenceResult?.data;
      if (!preferenceResponse.ok || preferenceResult?.ok !== true || data?.ownerUserId !== ownerUserId) {
        throw new Error("A személyes nézet nem igazolható ehhez a munkaterülethez.");
      }
      if (!themeLevels.has(data.theme) || !experienceLevels.has(data.experience) || !Array.isArray(data.focusModules) || !Array.isArray(data.recentRoutes) ||
          !Number.isSafeInteger(data.revision) || data.revision < 0) {
        throw new Error("A mentett felületbeállítás érvénytelen.");
      }
      preferences = { ownerUserId, theme: data.theme, experience: data.experience, focusModules: [...data.focusModules],
        recentRoutes: data.recentRoutes.filter(path => searchIndex.some(item => new URL(item.href, location.origin).pathname === path)), revision: data.revision };
      recentRoutesAvailable = true;
      applyTheme(preferences.theme);
      applyExperience(preferences.experience);
      themeToggle.disabled = false;
      experienceSelect.disabled = false;
      experienceStatus.classList.remove("is-visible");
      experienceStatus.textContent = "A megjelenés változik; minden jogosult funkció elérhető marad.";
      recentRouteWrite = recordRecentRoute(ownerUserId);
    } catch (error) {
      experienceSelect.disabled = true;
      themeToggle.disabled = true;
      if (creatorScope) {
        creatorVerified = false;
        if (sharedLogout) sharedLogout.hidden = true;
        const fallbackSecurity = document.getElementById("creator-security-fallback");
        if (fallbackSecurity) fallbackSecurity.hidden = false;
        searchButton.disabled = true;
        renderNavigation();
        searchIndex = buildSearchIndex();
        taskSearchIndex = buildTaskSearchIndex();
        const notice = document.getElementById("creator-navigation-status");
        if (notice) notice.textContent = "A saját navigáció nem igazolható. Frissítsd az oldalt.";
      }
      experienceStatus.classList.add("is-visible");
      experienceStatus.textContent = error instanceof Error
        ? error.message
        : "A személyes nézet most nem tölthető be.";
    }
  };
  const recordRecentRoute = async ownerUserId => {
    const preferencePath = creatorRecentRouteForPath?.get(route) || route;
    if (!preferences || preferences.ownerUserId !== ownerUserId || !searchIndex.some(item => new URL(item.href, location.origin).pathname === route) ||
        creatorScope && !creatorRecentRoutes?.has(preferencePath)) return;
    try {
      const response = await fetch(creatorScope ? creatorScope + "/ui-preferences" : "/api/admin/ui-preferences", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { Accept: "application/json", "Content-Type": "application/json", Origin: location.origin },
        body: JSON.stringify({ ownerUserId, path: preferencePath })
      });
      const result = await readJson(response);
      if (!response.ok || result?.ok !== true || result.data?.ownerUserId !== ownerUserId || !applyPreferences(result.data)) {
        throw new Error("A legutóbbi munkaterület nem igazolható ehhez a fiókhoz.");
      }
      recentRoutesAvailable = true;
    } catch {
      recentRoutesAvailable = false;
    }
    if (searchDialog.open && !searchInput.value) renderSearchResults();
  };
  const savePreferences = async (patch, pendingMessage, successMessage) => {
    // Let the page-visit write settle first so its revision bump cannot make an
    // otherwise valid theme/experience change appear stale to this tab.
    await recentRouteWrite;
    if (!preferences) return;
    const previous = { ...preferences, focusModules: [...preferences.focusModules], recentRoutes: [...preferences.recentRoutes] };
    const next = { ...previous, ...patch };
    if (!themeLevels.has(next.theme) || !experienceLevels.has(next.experience)) return;
    experienceSelect.disabled = true;
    themeToggle.disabled = true;
    experienceStatus.textContent = pendingMessage;
    try {
      const response = await fetch(creatorScope ? creatorScope + "/ui-preferences" : "/api/admin/ui-preferences", {
        method: "PUT",
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json", "Content-Type": "application/json", Origin: location.origin },
        body: JSON.stringify({
          ownerUserId: preferences.ownerUserId,
          baseRevision: preferences.revision,
          theme: next.theme,
          experience: next.experience,
          focusModules: next.focusModules
        })
      });
      const result = await readJson(response);
      if (result?.data?.ownerUserId && result.data.ownerUserId !== preferences.ownerUserId) {
        preferences = null;
        delete document.body.dataset.adminExperience;
        applyTheme("light");
        experienceStatus.classList.add("is-visible");
        experienceStatus.textContent = "A fiók vagy a munkaterület közben megváltozott. Töltsd újra az oldalt a saját beállításaid betöltéséhez.";
        return;
      }
      if (!response.ok || result?.ok !== true || result.data?.ownerUserId !== preferences.ownerUserId) {
        if (response.status === 409 && (result?.error?.code === "PREFERENCES_OWNER_CHANGED" ||
            (result?.data?.ownerUserId && result.data.ownerUserId !== preferences.ownerUserId))) {
          preferences = null;
          delete document.body.dataset.adminExperience;
          applyTheme("light");
          experienceStatus.classList.add("is-visible");
          experienceStatus.textContent = "A fiók vagy a munkaterület közben megváltozott. Töltsd újra az oldalt a saját beállításaid betöltéséhez.";
          return;
        }
        if (response.status === 409 && result?.data?.ownerUserId === preferences.ownerUserId &&
            applyPreferences(result.data)) {
          experienceStatus.classList.add("is-visible");
          experienceStatus.textContent = "A beállítás közben egy másik munkamenetben megváltozott. A legfrissebb mentett téma és nézet látható; ellenőrizd, mielőtt újra váltasz.";
        } else {
          throw new Error(result?.error?.message || "A beállítás nem menthető.");
        }
        return;
      }
      if (result.data.ownerUserId !== preferences.ownerUserId || !applyPreferences(result.data)) {
        throw new Error("A szerver érvénytelen vagy másik fiókhoz tartozó beállítást adott vissza.");
      }
      experienceStatus.classList.remove("is-visible");
      experienceStatus.textContent = successMessage;
    } catch (error) {
      preferences = previous;
      applyTheme(preferences.theme);
      applyExperience(preferences.experience);
      experienceStatus.classList.add("is-visible");
      experienceStatus.textContent = error instanceof Error ? error.message : "A beállítás nem menthető.";
    } finally {
      experienceSelect.disabled = preferences === null;
      themeToggle.disabled = preferences === null;
    }
  };
  experienceSelect.addEventListener("change", () => {
    if (!preferences || !experienceLevels.has(experienceSelect.value)) return;
    void savePreferences({ experience: experienceSelect.value }, "Nézet mentése…", "Nézet mentve ehhez a fiókhoz és munkaterülethez.");
  });
  themeToggle.addEventListener("click", () => {
    if (!preferences) return;
    const theme = preferences.theme === "light" ? "dark" : "light";
    void savePreferences({ theme }, "Téma mentése…", "Téma mentve ehhez a fiókhoz és munkaterülethez.");
  });
  void loadExperience();
})();
