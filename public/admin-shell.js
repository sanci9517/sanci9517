(() => {
  "use strict";

  // The dashboard already owns a complete shell. The Visual Editor is a
  // focused canvas and deliberately stays outside this Admin redesign.
  const route = location.pathname.replace(/\/$/u, "") || "/";
  if (route === "/admin/editor" || route.startsWith("/admin/editor/")) return;
  if (document.querySelector(".app-shell > .sidebar") || document.body.classList.contains("admin-shell-ready")) return;
  // The approved Admin baseline is light. The user's server-side preference
  // replaces this safe first-paint default as soon as the scoped record loads.
  document.documentElement.dataset.theme = "light";

  const main = document.querySelector("main");
  if (!main) return;

  const designSystem = document.createElement("link");
  designSystem.rel = "stylesheet";
  designSystem.href = "/admin-design-system.css?v=20261210-admin-redesign-6";
  document.head.append(designSystem);
  if (!document.querySelector('meta[name="theme-color"]')) {
    const themeColor = document.createElement("meta");
    themeColor.name = "theme-color";
    themeColor.content = "#f5f5f8";
    document.head.append(themeColor);
  }

  const groups = [
    { title: "Áttekintés", links: [["Főoldal", "/admin"]] },
    { title: "Weboldal", links: [["Visual Editor", "/admin/editor"], ["Brand Kit", "/admin/design"], ["Médiatár", "/admin/media"], ["Űrlapok", "/admin/forms"]] },
    { title: "Tartalom", links: [["YouTube Management", "/admin/youtube"]] },
    { title: "Élő adás", links: [["Adásrend", "/admin/schedule"], ["Twitch Management", "/admin/twitch"]] },
    { title: "Chatbot", links: [["Chatbot Studio", "/admin/chatbot"]] },
    { title: "Közösség", links: [["Közösség", "/admin/community"]] },
    { title: "Üzlet", links: [] },
    { title: "Analitika", links: [] },
    { title: "Automatizálás", links: [] },
    { title: "Integrációk", links: [["Integrációk", "/admin/integrations"]] },
    { title: "Beállítások", links: [] },
  ];
  const path = route;
  const activePath = path === "/admin/integrations" && new URLSearchParams(location.search).get("provider") === "twitch" ? "/admin/twitch" : path;
  const label = activePath === "/admin/twitch"
    ? "Twitch Management"
    : main.querySelector("h1")?.textContent?.trim() || document.title.split(/[·|]/u)[0].trim() || "Admin";
  const role = main.dataset.siteRole || "";
  const items = role === "viewer"
    ? new Set(["/admin"])
    : role === "editor"
      ? new Set(["/admin", "/admin/editor", "/admin/schedule", "/admin/media", "/admin/forms"])
      : null;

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
  aside.setAttribute("aria-label", "Creator Platform navigáció");
  const brand = document.createElement("a");
  brand.className = "admin-brand";
  brand.href = "/admin";
  brand.setAttribute("aria-label", "Creator Platform – vezérlőpult");
  const brandMark = document.createElement("span");
  brandMark.className = "admin-brand-mark";
  brandMark.setAttribute("aria-hidden", "true");
  brandMark.textContent = "S";
  const brandCopy = document.createElement("span");
  const brandName = document.createElement("strong");
  brandName.textContent = "Creator Platform";
  const brandCaption = document.createElement("small");
  brandCaption.textContent = "Alkotói munkaterület";
  brandCopy.append(brandName, brandCaption);
  brand.append(brandMark, brandCopy);
  aside.append(brand);

  const nav = document.createElement("nav");
  nav.className = "admin-nav";
  nav.setAttribute("aria-label", "Admin főmenü");
  for (const group of groups) {
    const section = document.createElement("section");
    section.className = "admin-nav-group";
    const heading = document.createElement("h2");
    heading.textContent = group.title;
    section.append(heading);
    for (const [title, href] of group.links) {
      if (items && !items.has(href)) continue;
      const link = document.createElement("a");
      link.href = href;
      link.textContent = title;
      if (href === activePath) {
        link.setAttribute("aria-current", "page");
      }
      section.append(link);
    }
    if (section.querySelector("a")) nav.append(section);
  }
  aside.append(nav);
  const publicLink = document.createElement("a");
  publicLink.className = "admin-public-link";
  publicLink.href = "/";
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
  crumbRoot.href = "/admin";
  crumbRoot.textContent = "Főoldal";
  crumbRoot.setAttribute("aria-label", "Vissza a jogosult munkaterület főoldalára");
  const crumbCurrent = document.createElement("strong");
  crumbCurrent.textContent = label;
  crumbCurrent.setAttribute("aria-current", "page");
  breadcrumb.append(crumbRoot, crumbCurrent);
  const actions = document.createElement("div");
  actions.className = "admin-shell-actions";
  bar.append(menuButton, breadcrumb, actions);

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
  actions.append(themeToggle, experienceLabel, experienceStatus);

  // Preserve actual controls (and their existing listeners) while replacing
  // only the inconsistent legacy page headers/navigation.
  for (const oldHeader of [...document.querySelectorAll("body > header")]) {
    const candidates = [...oldHeader.querySelectorAll("button, [data-admin-shell-action], a[target='_blank']")];
    for (const node of candidates) actions.append(node);
    oldHeader.remove();
  }
  document.body.prepend(aside, backdrop, bar);
  document.body.classList.add("admin-shell-ready");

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
  backdrop.addEventListener("click", () => { setOpen(false); menuButton.focus(); });
  aside.addEventListener("click", (event) => {
    if (event.target.closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    const open = menuButton.getAttribute("aria-expanded") === "true";
    const mobile = mobileViewport.matches;
    if (event.key === "Escape" && open) {
      setOpen(false);
      menuButton.focus();
    } else if (event.key === "Tab" && open && mobile) {
      const focusable = [...aside.querySelectorAll("a[href], button:not(:disabled)")].filter((node) => !node.hidden);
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
  window.addEventListener("resize", () => setOpen(false), {passive:true});
  const closeDrawerOnDesktop = (event) => {
    if (!event.matches && menuButton.getAttribute("aria-expanded") === "true") setOpen(false);
  };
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
        !Number.isSafeInteger(data?.revision) || data.revision < 0) return false;
    preferences = { ...preferences, theme: data.theme, experience: data.experience,
      focusModules: [...data.focusModules], revision: data.revision };
    applyTheme(preferences.theme);
    applyExperience(preferences.experience);
    return true;
  };
  const loadExperience = async () => {
    try {
      const sessionResponse = await fetch("/api/auth/session", {
        credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" }
      });
      const session = await readJson(sessionResponse);
      const ownerUserId = session?.ok === true && session.data?.authenticated === true
        ? session.data.user?.id
        : null;
      if (typeof ownerUserId !== "string" || !ownerUserId) {
        location.replace("/admin/login");
        throw new Error("A munkamenet nem igazolható.");
      }

      const preferenceResponse = await fetch("/api/admin/ui-preferences", {
        credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" }
      });
      const preferenceResult = await readJson(preferenceResponse);
      const data = preferenceResult?.data;
      if (!preferenceResponse.ok || preferenceResult?.ok !== true || data?.ownerUserId !== ownerUserId) {
        throw new Error("A személyes nézet nem igazolható ehhez a munkaterülethez.");
      }
      if (!themeLevels.has(data.theme) || !experienceLevels.has(data.experience) || !Array.isArray(data.focusModules) ||
          !Number.isSafeInteger(data.revision) || data.revision < 0) {
        throw new Error("A mentett felületbeállítás érvénytelen.");
      }
      preferences = { ownerUserId, theme: data.theme, experience: data.experience, focusModules: [...data.focusModules], revision: data.revision };
      applyTheme(preferences.theme);
      applyExperience(preferences.experience);
      themeToggle.disabled = false;
      experienceSelect.disabled = false;
      experienceStatus.classList.remove("is-visible");
      experienceStatus.textContent = "A megjelenés változik; minden jogosult funkció elérhető marad.";
    } catch (error) {
      experienceSelect.disabled = true;
      themeToggle.disabled = true;
      experienceStatus.classList.add("is-visible");
      experienceStatus.textContent = error instanceof Error
        ? error.message
        : "A személyes nézet most nem tölthető be.";
    }
  };
  const savePreferences = async (patch, pendingMessage, successMessage) => {
    if (!preferences) return;
    const previous = { ...preferences, focusModules: [...preferences.focusModules] };
    const next = { ...previous, ...patch };
    if (!themeLevels.has(next.theme) || !experienceLevels.has(next.experience)) return;
    experienceSelect.disabled = true;
    themeToggle.disabled = true;
    experienceStatus.textContent = pendingMessage;
    try {
      const response = await fetch("/api/admin/ui-preferences", {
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
