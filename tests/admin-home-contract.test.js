import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const worker = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
const dashboard = readFileSync(new URL("../public/admin-home.html", import.meta.url), "utf8");
const adminDesignSystem = readFileSync(new URL("../public/admin-design-system.css", import.meta.url), "utf8");
const loginPage = readFileSync(new URL("../public/admin-login.html", import.meta.url), "utf8");
const adminSettingsRoute = readFileSync(new URL("../src/routes/admin/settings.ts", import.meta.url), "utf8");
const adminPagesRoute = readFileSync(new URL("../src/routes/admin/pages.ts", import.meta.url), "utf8");
const adminScheduleRoute = readFileSync(new URL("../src/routes/admin/schedule.ts", import.meta.url), "utf8");
const scheduleAccess = readFileSync(new URL("../src/core/auth/schedule-editor-access.ts", import.meta.url), "utf8");
const pageLifecycleAccess = readFileSync(new URL('../src/core/auth/page-lifecycle-access.ts', import.meta.url), 'utf8');
const adminEditorRoute = readFileSync(new URL("../src/routes/admin/editor.ts", import.meta.url), "utf8");
const adminUiPreferencesRoute = readFileSync(new URL("../src/routes/admin/ui-preferences.ts", import.meta.url), "utf8");
const luminance = hex => {
  const rgb = hex.slice(1).match(/.{2}/g).map(value => parseInt(value, 16) / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
};
const contrast = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + .05) / (lo + .05); };

test("Admin and Editor pages authenticate before serving assets and their APIs enforce roles", () => {
  const adminStart = worker.indexOf('if (pathname === "/admin") {');
  const editorStart = worker.indexOf('if (pathname === "/admin/editor") {');
  assert.ok(adminStart >= 0 && editorStart > adminStart, "Admin and Editor routes must exist in the expected order");
  const adminRouteBlock = worker.slice(adminStart, editorStart);
  const editorRouteBlock = worker.slice(editorStart);
  assert.ok(adminRouteBlock.includes("const user = await getAuthenticatedUser(request, env);"));
  assert.ok(adminRouteBlock.includes('if (!user) return Response.redirect(new URL("/admin/login", request.url).toString(), 302);'));
  const dashboardFetch = adminRouteBlock.indexOf('const page = await env.ASSETS.fetch(assetRequest("/admin-home.html", request));');
  assert.ok(dashboardFetch > adminRouteBlock.indexOf('if (!user) return Response.redirect('), "first-site dashboard asset must be served after authentication");
  assert.ok(adminRouteBlock.includes('const security=primarySecurityReady(url,env,siteId);'));
  assert.ok(adminRouteBlock.includes('if(!showCommunity&&!showYoutube&&!owner&&!security)return page;'));
  assert.match(adminRouteBlock, /if\(security\)rewrite\.on\('#pageTitle'[\s\S]*?href="\/admin\/security"/);
  assert.ok(adminRouteBlock.includes('const transformed=rewrite.transform(page);'));
  assert.ok(adminRouteBlock.includes("if(owner)rewrite.on('#pageTitle'"));
  assert.ok(adminRouteBlock.includes("privatePage.headers.set('Cache-Control','private, no-store')"));
  assert.ok(adminRouteBlock.includes('return privatePage;'));
  assert.match(adminRouteBlock, /const showYoutube=await homeYoutubeAllowed\(request,env,siteId\);/);
  assert.match(adminRouteBlock, /const showCommunity=await homeCommunityAllowed\(request,env,siteId\);/);
  assert.match(worker, /youtube:admin&&await homeYoutubeAllowed\(request,env,siteId\)/);
  assert.match(worker, /community:admin&&firstSite&&await homeCommunityAllowed\(request,env,siteId\)/);
  assert.match(worker, /const homeYoutubeAllowed=[^\n]+youtubeStudioReadAllowed\(env,siteId\)&&!\(await requireSiteAdminAccess\(request,env,siteId\) instanceof Response\)/);
  assert.match(worker, /const homeCommunityAllowed=[^\n]+communityEnabled\(env,siteId\)&&!\(await communityAdminAccess\(request,env,siteId\) instanceof Response\)/);
  assert.match(adminRouteBlock, /if\(showYoutube\)rewrite\.on\([\s\S]*?element\.replace\('<a class="nav-item" href="\/admin\/youtube"/);
  assert.match(worker, /if\(pathname==="\/admin\/youtube"\)\{[\s\S]*?youtubeStudioReadAllowed\(env,siteId\)[\s\S]*?requireSiteAdminAccess\(request,env,siteId\)[\s\S]*?tenantAdminAsset\(request,env,"\/admin-youtube-studio\.html"\)/);
  assert.ok(editorRouteBlock.includes("const user = await getAuthenticatedUser(request, env);"));
  assert.ok(editorRouteBlock.includes('if (!user) return Response.redirect(new URL("/admin/login", request.url).toString(), 302);'));
  assert.ok(editorRouteBlock.includes('return env.ASSETS.fetch(assetRequest("/editor-v2/index.html", request));'));
  assert.ok(adminSettingsRoute.includes('requireSiteGrant(request, env, siteId, "admin")'));
  assert.ok(adminSettingsRoute.includes('if (!hasRole(legacyUser, "admin")) return error("FORBIDDEN", 403, "Admin role required");'));
  // The schedule page is a real, role-gated Admin route, not a stale link.
  const scheduleStart = worker.indexOf('if (pathname === "/admin/schedule") {');
  const mediaStart = worker.indexOf('if (pathname === "/admin/media") {');
  assert.ok(scheduleStart >= 0 && mediaStart > scheduleStart, "schedule route must exist before media");
  const scheduleBlock = worker.slice(scheduleStart, mediaStart);
  assert.ok(scheduleBlock.includes("const user = await getAuthenticatedUser(request, env);"));
  assert.ok(scheduleBlock.includes('env.SITE_MEMBERSHIP_ENFORCEMENT !== "enabled" && !hasRole(user, "editor")'),
    "global role check applies only when the site grant gate is disabled");
  assert.ok(worker.includes('enforceAdminTenantGate(request, env, siteId, pathname)'));
  assert.ok(scheduleAccess.includes('requireSiteGrant(request,env,siteId,"editor")'));
  assert.ok(scheduleBlock.includes('assetRequest("/admin-schedule.html", request)'));
  assert.ok(worker.includes('adminPagesRoute(request, env, siteId)'));
  assert.ok(adminPagesRoute.includes('pageLifecycleAccess(request,env,siteId)')&&pageLifecycleAccess.includes("requireSiteGrant(request,env,siteId,'editor')"));
  assert.ok(pageLifecycleAccess.includes("hasRole(actor,'editor')"));
  assert.ok(adminScheduleRoute.includes('requireScheduleEditorAccess(request,env,siteId)'));
  assert.ok(scheduleAccess.includes('requireSiteGrant(request,env,siteId,"editor")'),
    "Schedule must apply the active site's editor membership gate");
  assert.ok(scheduleAccess.includes('if(siteId!==DEFAULT_SITE_ID)'),
    "legacy global editor role is restricted to the original site");
  assert.ok(worker.includes('adminEditorRoute(request, env, siteId)'));
  assert.ok(adminEditorRoute.includes('pageLifecycleAccess(request,env,siteId)')&&pageLifecycleAccess.includes("requireSiteGrant(request,env,siteId,'editor')"));
  assert.ok(pageLifecycleAccess.includes("hasRole(actor,'editor')"));
  assert.match(worker, /if \(pathname === "\/admin\/integrations" \|\| pathname === "\/admin\/twitch"\) \{[\s\S]*?requireSiteAdminAccess\(request, env, siteId\)[\s\S]*?tenantAdminAsset\(request,env,"\/admin-integrations\.html"\)/,
    "integrations and Twitch Management must be served only through authenticated Admin routes");
});

test("login confirms the new session before navigating to Admin and avoids a redirect loop", () => {
  assert.match(loginPage, /async function waitForAuthenticatedSession\(\)/);
  assert.match(loginPage, /fetch\("\/api\/auth\/session", \{[\s\S]*?credentials: "same-origin",[\s\S]*?cache: "no-store"/);
  assert.match(loginPage, /attempt < 3/);
  assert.match(loginPage, /payload\?\.data\?\.authenticated === true/);
  assert.match(loginPage, /A belépés sikerült, de a munkamenet nem igazolható/);
  assert.match(loginPage, /window\.location\.replace\("\/admin"\)/);
});

test("canonical Visual Editor v2 route remains available separately", () => {
  assert.match(
    worker,
    /if \(pathname === "\/admin\/editor"\) \{\s*const user = await getAuthenticatedUser\(request, env\);\s*if \(!user\) return Response\.redirect\(new URL\("\/admin\/login", request\.url\)\.toString\(\), 302\);\s*return env\.ASSETS\.fetch\(assetRequest\("\/editor-v2\/index\.html", request\)\);/
  );
});

test("dashboard reads real canonical APIs instead of hard-coded creator metrics", () => {
  assert.match(dashboard, /normalizeMenuSearch = \(value\) => String\(value \|\| ""\)[\s\S]*?normalize\("NFD"\)[\s\S]*?toLocaleLowerCase\("hu-HU"\)/);
  assert.match(dashboard, /event\.ctrlKey \|\| event\.metaKey[\s\S]*?event\.key\.toLocaleLowerCase\("en-US"\) === "k"/);
  assert.match(dashboard, /terms: link\.dataset\.navLabel \|\| link\.textContent/);
  assert.match(dashboard, /normalizeMenuSearch\(item\.dataset\.capabilitySearch \+ " " \+ item\.textContent\)/);
  for (const endpoint of [
    "/api/auth/session",
    "/api/admin/settings",
    "/api/admin/pages?meta=1",
    "/api/admin/schedule",
    "/api/admin/ui-preferences"
  ]) {
    assert.ok(dashboard.includes(endpoint), `missing dashboard data source: ${endpoint}`);
  }
  assert.match(dashboard, /Promise\.allSettled/);
  assert.match(dashboard, /A következő időpont itt jelenik meg/i);
  assert.match(dashboard, /Integrációk kezelése/);
  assert.doesNotMatch(dashboard, /\/api\/integrations\/twitch\/connection|twitchResult/,
    "the general dashboard must not call the admin-only integration API or show a false provider failure to editors/viewers");
  assert.match(dashboard, /Twitch, YouTube és TikTok kapcsolatokat az Integrációk oldalon/);
  assert.match(worker, /if \(pathname === "\/api\/admin\/ui-preferences"\) return adminUiPreferencesRoute\(request, env, siteId\)/);
  assert.match(adminUiPreferencesRoute, /requireSiteGrant\(request, env, siteId, "viewer"\)/);
});

test("dashboard routes its Forms capability to the authenticated submission inbox", () => {
  assert.match(dashboard, /<a class="capability-cta" href="\/admin\/forms">Űrlapbeküldések megnyitása<\/a>/);
  assert.match(worker, /if \(pathname === "\/admin\/forms"\) \{[\s\S]*?getAuthenticatedUser\(request, env\)[\s\S]*?assetRequest\("\/admin-forms\.html", request\)/);
});

test("dashboard offers a red-accented light/dark theme toggle", () => {
  assert.match(dashboard, /id="themeToggle"/);
  assert.match(dashboard, /data-theme="light"/);
  assert.doesNotMatch(dashboard, /localStorage|sanci9517-admin-theme/);
  assert.match(dashboard, /api\("\/api\/admin\/ui-preferences"[\s\S]*?theme:next/);
  assert.match(dashboard, /ownerUserId:homePreferencesOwner[\s\S]*?baseRevision:current\.revision/);
  assert.match(dashboard, /homePreferences = \{ theme:data\.theme/);
  assert.match(adminDesignSystem, /--admin-accent: #ff7b83/);
  assert.match(adminDesignSystem, /--admin-accent-fill: #b42332/);
  assert.match(adminDesignSystem, /html\.admin-home-ready\[data-theme="light"\]/);
});


test("Admin red accents and primary action labels meet contrast on dark and light surfaces", () => {
  const darkAccent = "#ff7b83", darkFill = "#b42332", darkBg = "#101216";
  const lightAccent = "#a51e2b", lightFill = "#a51e2b", lightBg = "#ffffff";
  assert.ok(contrast(darkAccent, darkBg) >= 4.5, "dark-mode red text is AA contrast");
  assert.ok(contrast(darkFill, "#ffffff") >= 4.5, "dark-mode white CTA text is AA contrast");
  assert.ok(contrast(lightAccent, lightBg) >= 4.5, "light-mode red text is AA contrast");
  assert.ok(contrast(lightFill, "#ffffff") >= 4.5, "light-mode white CTA text is AA contrast");
  assert.match(adminDesignSystem, /--admin-accent-fill-hover: #981e2c/);
  assert.match(adminDesignSystem, /body\.admin-shell-ready \{[^}]*--accent: var\(--admin-accent\)/s);
  assert.doesNotMatch(adminDesignSystem, /#9480ee|#c2a1ff|#6f5bc7|#6552bb/i);
  assert.match(adminDesignSystem, /html\.admin-home-ready[^\n]*--accent: var\(--admin-accent\)/);
  assert.match(dashboard, /theme-color" content="#f5f5f8"/);
  assert.match(dashboard, /selected === "dark" \? "#101216" : "#f5f5f8"/);
});

test("dashboard keeps planned Creator OS areas discoverable", () => {
  for (const area of ["Weboldal", "Tartalom", "Adás és csatornák", "Chatbot", "Közösség", "Üzlet", "Analitika", "Működtetés", "Beállítások", "Mentett jelentések", "Automatizációk", "AI segítség"]) {
    assert.ok(dashboard.includes(area), `missing planned module: ${area}`);
  }
});

test("mobile users can open and close the same capability search", () => {
  assert.match(dashboard, /id="mobileSearch"[^>]*aria-expanded="false"[^>]*aria-controls="searchWrap"/);
  assert.match(dashboard, /id="searchWrap"/);
  assert.match(dashboard, /@media \(max-width: 600px\)[\s\S]*?\.search-wrap \{ display: none; \}/);
  assert.match(adminDesignSystem, /html\.admin-home-ready \.topbar \.search-wrap\.mobile-search-open \{[^}]*position: fixed/);
  assert.doesNotMatch(dashboard, /\.search-wrap\.mobile-search-open\s*\{[^}]*position:\s*absolute/);
  assert.equal((dashboard.match(/\.search-wrap\.mobile-search-open\s*\{/g) || []).length, 2,
    "page-local rules only control visibility and input height; shared design system owns its fixed mobile position");
  assert.match(dashboard, /mobileSearch\.addEventListener\("click"/);
  assert.match(dashboard, /if \(event\.key === "Escape"\)\s*\{\s*if \(navigationOpen\) closeSidebar\(true\);\s*closeMobileSearch\(true\);/);
  assert.match(dashboard, /if \(restoreFocus && wasOpen && window\.matchMedia\("\(max-width: 600px\)"\)\.matches\)\s*\{\s*mobileSearch\.focus\(\);/);
  assert.match(dashboard, /else \{ closeHomeSearchResults\(\); mobileSearch\.focus\(\); \}/);
});

test("dashboard visually separates surfaces and navigation groups", () => {
  assert.match(dashboard, /\.nav-label\s*\{[^}]*border-top:\s*1px solid var\(--line\)/);
  assert.match(dashboard, /\.metric-card\s*\{\s*border-top:\s*3px solid var\(--accent-strong\)/);
  assert.match(dashboard, /\.panel,\s*\.module-card\s*\{[^}]*border:\s*1px solid var\(--line-strong\)/);
  assert.match(dashboard, /\.action-card\s*\{[^}]*border:\s*1px solid var\(--line\)/);
});

test("dashboard keeps the Creator Platform capability map outside the visible Home overview", () => {
  assert.match(dashboard, /<h2>Gyors műveletek<\/h2>/);
  assert.match(dashboard, /aria-label="Gyors műveletek"/);
  assert.match(dashboard, /href="\/admin\/pages" data-nav-label="Oldalak/u);
  assert.match(dashboard, /Adásrend frissítése/);
  assert.match(dashboard, /Publikus oldal ellenőrzése/);
  assert.match(dashboard, /id="platformCapabilities"/);
  assert.match(dashboard, /<details class="capability-directory" id="capabilityDirectory">/);
  assert.match(dashboard, /id="capabilityEmpty"/);
  assert.match(dashboard, /if \(query\) directory\.open = true/);
  assert.match(dashboard, /capabilityCards\.forEach/);
  assert.match(dashboard, /href="#platformCapabilities">Teljes funkciótérkép <span/);
  assert.match(dashboard, /Egy alkotói platform\. Minden munkafolyamat/);
  assert.equal((dashboard.match(/class="capability-card"/g) || []).length, 24);
  for (const capability of ["Weboldal és CMS", "Visual Editor v2", "Design Studio", "Média- és erőforráskönyvtár", "Adásrend és játékprofilok", "Stream Studio és OBS", "VOD, klipek és Shorts", "Publikálási központ", "Twitch-integráció", "YouTube és TikTok", "Közösségi központ", "Közönség és e-mail", "Analitika és riportok", "AI Creator Copilot", "Webshop, merch és tagság", "Automatizálás és workflow", "Csapatok és több webhely", "Biztonság és helyreállítás", "Nyelvek, SEO és hozzáférhetőség", "Fejlesztői eszközök és piactér", "Dinamikus adatok és adatbinding", "Űrlapok és interakciók", "Publikálás és verziókezelés", "Tartalommodellek és bővíthető blokkok"]) {
    assert.ok(dashboard.includes(capability), "missing capability: " + capability);
  }
  assert.doesNotMatch(dashboard, /class="catalog-card"/);
  assert.match(dashboard, /A „Tervezett” és „Későbbi” elemek nem aktív funkciók/);
  assert.match(dashboard, /<header class="topbar">[\s\S]*?id="mobileMenu"[\s\S]*?id="mobileSearch"[\s\S]*?<\/header>/);
  assert.doesNotMatch(dashboard, /home-mobile-bar|<nav[^>]*aria-label="Gyors navigáció"/);
  assert.match(dashboard, /\{ id:"live", title:"Élő adás és adásrend", href:"\/admin\/schedule"/,
    "the personalized tile catalog keeps the canonical schedule route as its destination");
  assert.match(adminDesignSystem, /html\.admin-home-ready :is\([^\n]*#platformCapabilities[^\n]*\)\s*\{\s*display:\s*none !important;/,
    "cross-module quick access, task paths, catalog and module tools are not shown on the Home page");
  assert.match(adminDesignSystem, /html\.admin-home-ready \.v3-secondary \.ops-grid \{ display: none !important; \}/);
});

test("dashboard uses task-first alignment and the shared graphite/red/grey design system", () => {
  assert.match(adminDesignSystem, /html\.admin-home-ready \.section-heading \{ justify-content: space-between; text-align: left; \}/);
  assert.match(adminDesignSystem, /html\.admin-home-ready \.metric-card \{ text-align: left;/);
  assert.match(adminDesignSystem, /html\.admin-home-ready \.panel-header \{ align-items: flex-start; flex-direction: row; text-align: left; \}/);
  for (const token of ["--admin-bg: #101216", "--admin-surface: #1c1f26", "--admin-raised: #252832", "--admin-border: #343843", "--admin-text: #f4f4f7", "--admin-muted: #a8abb6", "--admin-accent: #ff7b83", "--admin-accent-fill: #b42332", "--admin-accent-foreground: #fff"]) {
    assert.ok(adminDesignSystem.includes(token), `missing design token ${token}`);
  }
  assert.match(dashboard, /\.btn,\.small-btn,\.logout,\.icon-action,\.theme-toggle,\.action-copy a,\.capability-cta \{ display:inline-flex; align-items:center; justify-content:center/);
  assert.match(dashboard, /\.nav-item \{ justify-content:flex-start; text-align:left; \}/);
  assert.match(dashboard, /document\.querySelectorAll\("\[data-capability-search\]"\)/);
  assert.ok(dashboard.includes(".mobile-menu { place-items:center; text-align:center; }"));
  assert.match(adminDesignSystem, /html\.admin-home-ready \.mobile-search \{ display: grid;/);
  assert.match(adminDesignSystem, /inset: calc\(70px \+ env\(safe-area-inset-top\)\) 12px auto/);
  assert.doesNotMatch(adminDesignSystem, /home-mobile-bar|admin-mobile-bar|inset: auto 0 0/);
});

test("dashboard includes responsive, keyboard and reduced-motion affordances", () => {
  assert.match(dashboard, /@media \(max-width: 900px\)/);
  assert.match(dashboard, /@media \(max-width: 600px\)/);
  assert.match(dashboard, /prefers-reduced-motion: reduce/);
  assert.match(dashboard, /:focus-visible/);
  assert.match(dashboard, /aria-label="Admin navigáció"/);
  assert.match(dashboard, /aria-live="polite"/);
});

test("future modules are visibly disabled rather than presented as implemented", () => {
  assert.match(dashboard, /href="\/admin\/media" data-nav-label="Média erőforrások/);
  assert.match(dashboard, /<details class="v3-nav-group" data-planned-group hidden><summary[^>]*>Üzlet<\/summary>/);
  assert.match(dashboard, /<span class="nav-item v3-planned-nav" data-planned-only hidden>Mentett jelentések <small>Fejlesztés alatt<\/small><\/span>/);
  assert.match(dashboard, /const showPlanned = homeSearchRole === "admin"/);
  assert.match(dashboard, /group\.hasAttribute\("data-planned-group"\)[\s\S]*?\? !showPlanned/);
  assert.match(dashboard, /for \(const planned of sidebar\.querySelectorAll\("\[data-planned-only\]"\)\) planned\.hidden = !showPlanned/);
});

test("every dashboard link targets the canonical Admin, Editor, public site, or an existing section", () => {
  const destinations = [...dashboard.matchAll(/\bhref="([^"]+)"/g)].map((match) => match[1]);
  const allowed = new Set(["/admin", "/admin/editor", "/admin/pages", "/admin/pages?workspace=navigation", "/admin/pages?workspace=templates", "/admin/pages?workspace=releases", "/admin/design", "/admin/media", "/admin/schedule", "/admin/forms", "/admin/integrations", "/admin/twitch", "/admin/chatbot", "/admin/chatbot#bot-overlays", "/admin/chatbot#bot-overview", "/admin/chatbot#bot-timers", "/admin/chatbot#bot-moderation", "/admin/chatbot#cb-flow-faq", "/admin/chatbot#bot-setup-checks", "/admin/chatbot#bot-health", "/admin/chatbot#bot-points", "/admin/twitch#twitch-stream", "/admin/chatbot#bot-commands", "/admin/chatbot#bot-simulator", "/admin/schedule#edit-title", "/admin/integrations?provider=twitch", "/admin/integrations?provider=youtube", "/admin/integrations?provider=tiktok", "/admin-design-system.css?v=20261211-video-v1", "/assets/admin-home-v3.css?v=20261231-platform-brand-v2", "/", "/schedule/", "#homePreferencePanel", "#platformCapabilities"]);
  assert.ok(destinations.length > 0, "dashboard must contain navigable destinations");
  for (const destination of destinations) {
    assert.ok(allowed.has(destination), `unexpected dashboard destination: ${destination}`);
  }
  assert.ok(destinations.includes("/admin"), "canonical Admin home link must exist");
  assert.ok(destinations.includes("/admin/editor"), "canonical Editor link must exist");
  assert.ok(destinations.includes("/admin/integrations"), "Admin integration center must be discoverable");
  assert.ok(destinations.includes("/admin/twitch"), "Twitch Management has a dedicated Admin navigation destination");
  assert.ok(destinations.includes("/admin/chatbot"), "Chatbot Studio has its own canonical navigation");
  assert.match(worker, /pathname === "\/admin\/chatbot"/);
  assert.ok(destinations.includes("/"), "public site link must exist");
  assert.ok(destinations.includes("#platformCapabilities"), "capability map anchor must exist");
  assert.doesNotMatch(dashboard, /href="\/admin\/home"/, "legacy Admin alias must not be linked from the dashboard");
});

test("every enabled sidebar destination is a canonical, authenticated Admin route", () => {
  const nav = dashboard.match(/<nav class="nav-list"[\s\S]*?<\/nav>/)?.[0];
  assert.ok(nav, "Admin sidebar navigation must exist");
  const videoOrder = ["Weboldal","Tartalom","Adás és csatornák","Chatbot","Közösség","Üzlet","Analitika","Működtetés","Beállítások"];
  assert.deepEqual([...nav.matchAll(/<summary[^>]*>([^<]+)<\/summary>/g)].map(m=>m[1]),videoOrder);
  for (const [marker,label] of [["data-youtube-module","YouTube-kezelés"],["data-community-module","Közös játék"],["data-giveaway-module","Nyereményjáték"]]) {
    assert.ok(nav.includes(marker+" hidden>"+label),"provider availability is decided server-side, not bypassed by the menu");
  }
  assert.equal((nav.match(/class="nav-item(?: v3-planned-nav)?"/g)||[]).length,51,"50 v3 entries plus the explicitly separate planned footer");


  const destinations = [...nav.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(destinations.length > 0, "sidebar must expose at least one active destination");
  for (const destination of destinations) {
    assert.ok(
      ["/admin", "/admin/editor", "/admin/pages", "/admin/pages?workspace=navigation", "/admin/pages?workspace=templates", "/admin/pages?workspace=releases", "/admin/design", "/admin/media", "/admin/schedule", "/admin/integrations", "/admin/twitch", "/admin/chatbot", "/admin/chatbot#bot-overlays", "/admin/chatbot#bot-overview", "/admin/chatbot#bot-timers", "/admin/chatbot#bot-moderation", "/admin/chatbot#cb-flow-faq", "/admin/chatbot#bot-setup-checks", "/admin/chatbot#bot-health", "/admin/chatbot#bot-points", "/admin/forms"].includes(destination),
      `unexpected active sidebar destination: ${destination}`
    );
  }

  const activeControls = [...nav.matchAll(/<a\b([^>]*)>/g)].map((match) => match[1]);
  assert.ok(activeControls.every((attrs) => /class="nav-item"/.test(attrs)));
  assert.ok(nav.includes('href="/admin" aria-current="page"'));
  assert.match(nav, /href="\/admin\/editor"/);
  assert.match(nav, /href="\/admin\/twitch" data-nav-label="Twitch Management/);
  assert.match(nav, /href="\/admin\/chatbot" data-nav-label="Chatbot Studio/);
  assert.match(nav, /href="\/admin\/integrations" data-nav-label="Integrációk/);
  assert.match(nav, /href="\/admin\/media" data-nav-label="Média erőforrások/);
  assert.doesNotMatch(nav, /<button\b(?![^>]*\bdisabled\b)[^>]*data-nav-label=/);
});

test("closing mobile navigation with Escape or backdrop restores toggle focus", () => {
  assert.match(dashboard, /function closeSidebar\(restoreFocus = false\)/);
  assert.match(dashboard, /if \(restoreFocus && wasOpen && mobileNavigation\.matches\) mobileMenu\.focus\(\);/);
  assert.match(dashboard, /backdrop\.addEventListener\("click", \(\) => closeSidebar\(true\)\)/);
  assert.match(dashboard, /if \(event\.key === "Escape"\)\s*\{\s*if \(navigationOpen\) closeSidebar\(true\);\s*closeMobileSearch\(true\);/);
});

test("mobile dashboard sidebar is inert while closed and traps keyboard focus while open", () => {
  assert.match(dashboard, /sidebar\.inert = mobileNavigation\.matches;/);
  assert.match(dashboard, /sidebar\.inert = mobileNavigation\.matches && !open;/);
  assert.match(dashboard, /mainContent\.inert = mobileNavigation\.matches && open;/);
  assert.match(dashboard, /requestAnimationFrame\(\(\) => sidebar\.querySelector\("a\[href\]:not\(\[hidden\]\)"\)\?\.focus\(\)\)/);
  assert.match(dashboard, /event\.key === "Tab" && navigationOpen && mobileNavigation\.matches/);
  assert.match(dashboard, /event\.shiftKey && \(document\.activeElement === first \|\| !sidebar\.contains\(document\.activeElement\)\)/);
  assert.match(dashboard, /else if \(!event\.shiftKey && \(document\.activeElement === last \|\| !sidebar\.contains\(document\.activeElement\)\)\)/);
  assert.match(dashboard, /window\.addEventListener\("resize"/);
  assert.match(dashboard, /body\.home-nav-open \{ overflow: hidden; \}/);
});


test("Admin home keeps its short dashboard and platform theme while hiding cross-module shortcut sections", () => {
  for (const fragment of [
    "hero-panel",
    "Youfreely műszerfal",
    "Mai áttekintés",
    "Gyorselérés",
    "KÖVETKEZŐ ADÁS",
    "Gyors műveletek",
    "id=\"welcomeName\"",
    "id=\"heroSystemState\"",
    "id=\"platformCapabilities\"",
    "home-preference-panel",
    "Kezdő",
    "Haladó",
    "Profi",
    "workspaceGrid",
    "workspace-card-primary",
    "focusModules",
    "home-experience",
    "mobile-search",
    "prefers-reduced-motion:reduce"
  ]) {
    assert.ok(dashboard.includes(fragment), "missing full Admin redesign feature: " + fragment);
  }
  assert.match(dashboard, /class="v3-page-heading"[\s\S]*?id="pageTitle">Youfreely műszerfal[\s\S]*?class="v3-dashboard"/);
  assert.match(dashboard, /function loadDashboard\(\)[\s\S]*?Promise\.allSettled/);
  assert.match(dashboard, /if \(\$\("welcomeName"\)\) \$\("welcomeName"\)\.textContent/);
  assert.match(dashboard, /id="heroSystemState"/);
  assert.equal((dashboard.match(/class="capability-card"/g) || []).length, 24);
  assert.match(dashboard, /api\("\/api\/admin\/ui-preferences"\)/);
  assert.match(dashboard, /ownerUserId:userId, baseRevision:homePreferences.revision/);
  assert.match(dashboard, /<span class="v3-connection-badge" data-state="unknown"/u,
    "Home presents provider connection state as read-only, not as a second module link");
  assert.doesNotMatch(dashboard, /class="v3-connection-badge" href=/u);
  assert.match(dashboard, /void loadHomeConnections\(user\.role==="admin"\)/u,
    "admin dashboard refreshes its current connection summary from the existing read-only API");
  assert.match(dashboard, /A nézet a főoldali kártyákat és az információ sűrűségét szabja testre\. Nem változtatja meg a funkciókat, a menüt vagy a jogosultságokat\./);
  assert.match(dashboard, /@media\(prefers-reduced-motion:reduce\)/);
  assert.doesNotMatch(dashboard, /home-secondary-tool|refreshLinkReport|admin-link-report\.js/u,
    "page health reporting belongs to the Pages module, not the Home dashboard");
  assert.match(adminDesignSystem, /html\.admin-home-ready :is\([^\n]*#homeTaskPaths[^\n]*\)\s*\{\s*display:\s*none !important;/);
});

test('Home search offers only available site routes and known task anchors without modifying the main menu', () => {
  assert.match(dashboard, /role="combobox" aria-autocomplete="list" aria-controls="homeSearchList"/u);
  assert.match(dashboard, /a\.nav-item\[href\]:not\(\[hidden\]\)/u);
  assert.match(dashboard, /homeSearchTasks\.filter\(\(\[href\]\) => routes\.has\(href\)\)/u);
  assert.match(dashboard, /"\/admin\/media", "mediaUploadPanel"/u);
  assert.match(dashboard, /tokens\.every\(token => terms\.includes\(token\)\)/u);
  assert.doesNotMatch(dashboard, /querySelectorAll\("\[data-nav-label\]"\)[\s\S]*?item\.hidden = !matches/u);
});
