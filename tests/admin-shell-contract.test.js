import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

test('all routed Admin subpages use the shared shell while dashboard and full-screen editor retain their specialized workspaces', async () => {
  const pages = ['admin-tenant-home.html','admin-integrations.html','admin-chatbot.html','admin-media.html','admin-schedule.html','admin-forms.html','admin-design.html','admin-community.html','admin-pages.html','admin-tenant-twitch.html','admin-tenant-chatbot.html','admin-youtube-studio.html'];
  for (const page of pages) {
    const html = await read(`public/${page}`);
    assert.match(html, /\/admin-shell\.css\?v=20261215-creator-recent-routes-v1/u, `${page} shell css`);
    const scriptVersion='20261229-youfreely-brand-v1';
    assert.ok(html.includes('/admin-shell.js?v='+scriptVersion+'"'), `${page} shell script`);
  }
  const home = await read('public/admin-home.html');
  assert.match(home, /class="sidebar"/u);
  assert.match(home, /admin-shell\.js\?v=20261229-youfreely-brand-v1/u, 'the existing Home shell also applies the route-content boundary without replacing its navigation');
  for (const page of ['admin-tenant-twitch.html','admin-tenant-chatbot.html']) {
    const html = await read(`public/${page}`);
    assert.match(html, /<main[^>]*data-site-role="admin"/u, `${page} role comes from its admin-only route`);
  }
  const editor = await read('public/editor-v2/index.html');
  assert.doesNotMatch(editor, /admin-shell\.js/u);
  assert.match(home, /Folytatás a legutóbbi munkaterületekből/u, 'Home offers a compact recent-workspace continuation area');
  assert.match(home, /#sidebar \.nav-item\[href\]/u, 'recent routes render only when still present in the role-filtered navigation');
  assert.match(home, /homeRecentRouteWrite = recordHomeRecentRoute\(user\)/u, 'Home route history is serialized with preference updates');
  assert.doesNotMatch(home, /localStorage|sessionStorage/u, 'recent workspaces remain on the existing server-side preference');
  assert.doesNotMatch(home, /home-secondary-tool|refreshLinkReport|admin-link-report\.js/u,
    'the Home page does not mix in the Pages health-report feature');
  const pagesHtml = await read('public/admin-pages.html');
  assert.match(pagesHtml, /<details class="v3-page-link-report">[\s\S]*?id="refreshLinkReport"[\s\S]*?id="linkReportFindings"/u,
    'the read-only link health report belongs to the page-management workspace');
  assert.match(pagesHtml, /admin-link-report\.js\?v=20261211-v3-pages-v1/u,
    'Pages loads the existing link-report controller');
});

test('shared navigation only links to Admin routes implemented in the Worker and preserves capability-specific page ownership', async () => {
  const [shell, shellCss, worker] = await Promise.all([read('public/admin-shell.js'), read('public/admin-shell.css'), read('src/index.ts')]);
  for (const group of ['Áttekintés','Weboldal','Tartalom','Adás és csatornák','Chatbot','Közösség','Üzlet','Analitika','Működtetés','Beállítások']) {
    assert.ok(shell.includes(`title: "${group}"`), `navigation registry includes display group ${group}`);
  }
  for (const path of ['/admin','/admin/editor','/admin/design','/admin/media','/admin/forms','/admin/schedule','/admin/twitch','/admin/chatbot','/admin/community','/admin/integrations','/admin/youtube']) {
    assert.ok(shell.includes(`"${path}"`), `navigation includes ${path}`);
    if (path !== '/admin' && path !== '/admin/editor') assert.ok(worker.includes(`"${path}"`) || worker.includes(`=== "${path}"`) || worker.includes(`=== "${path}" ||`), `Worker route exists for ${path}`);
  }
  assert.match(shell, /role === "viewer"[\s\S]*?new Set\(\["\/admin"\]\)/u);
  assert.match(shell, /role === "editor"[\s\S]*?"\/admin\/forms"/u);
  assert.match(shell, /visibleLinks\.length \+ plannedItems\.length > 1[\s\S]*?document\.createElement\("details"\)[\s\S]*?disclosure\.open = visibleLinks\.some/u,
    'multi-route menu groups can collapse and the group containing the current route opens on entry');
  assert.ok(shell.includes('targetPath !== route') && shell.includes('link.remove()'),
    'page content only keeps in-module Admin links or a concrete record action; the shared navigation owns cross-module movement');
  assert.match(shell, /route === "\/admin\/media" && targetPath === "\/admin\/editor"[\s\S]*?link\.closest\("dialog\.v3-media-usage-dialog \.media-usage"\)[\s\S]*?destination\.searchParams\.getAll\("pageId"\)\.length === 1[\s\S]*?targetPath !== route && !mediaReference/u,
    'only a concrete media usage link in the usage dialog bypasses the generic navigation fence');
  assert.match(shell, /pageMain\.querySelectorAll\("a\[href\]"\)[\s\S]*?targetPath === "\/admin" \|\| targetPath\.startsWith\("\/admin\/"\)[\s\S]*?destination\.origin === location\.origin/u,
    'absolute and relative same-origin Admin links are filtered without treating /administrator as an Admin route');
  assert.doesNotMatch(shell, /relatedWorkspaces|admin-related|Kapcsolódó munkaterületek/u,
    'the shell no longer adds cross-module shortcut strips to every page');
  assert.ok(shell.indexOf('removeCrossModuleLinks();') < shell.indexOf('document.querySelector(".app-shell > .sidebar")'),
    'the content boundary also applies to the dedicated Home dashboard before the shared-shell early return');
  assert.ok(shell.includes('querySelectorAll("a[href], button:not(:disabled), summary")'),
    'mobile drawer focus management includes native disclosure controls');
  assert.match(shell, /if \(route === "\/admin\/editor" \|\| route\.startsWith\("\/admin\/editor\/"\)\) return;/u,
    'the complete Visual Editor route bypasses the shared Admin redesign before asset injection');
  assert.ok(shell.indexOf('if (route === "/admin/editor"') < shell.indexOf('/assets/admin-dialog-viewport.js'),
    'the Visual Editor is excluded before the mobile dialog helper is injected');
  assert.match(shell, /\/assets\/admin-dialog-viewport\.js\?v=20261211-visual-viewport-v1/u,
    'routed Admin pages load the mobile keyboard-aware dialog helper');
  assert.doesNotMatch(shell, /admin-mobile-bar|mobileBar/u, "shared shell does not inject bottom navigation");
  assert.match(shell, /className = "admin-menu-toggle"/u, "mobile navigation stays in the sticky top shell bar");
  assert.match(shell, /node\.matches\("#save, #publish, \[data-admin-page-action\]"\)\) pageActions\.append\(node\)/u,
    'page-specific save and publish controls stay with their content instead of overflowing the global toolbar');
  assert.match(shellCss, /\.admin-page-actions\s*\{[^}]*flex-wrap:\s*wrap/u,
    'page actions wrap in their workspace at narrow widths');
  assert.match(shell, /className = "admin-preferences-disclosure"[\s\S]*?Saját megjelenés/u,
    'personal display density controls live in an on-demand rail disclosure, not the global toolbar');
  assert.match(shell, /preferencesDisclosure\.append\(experienceLabel, experienceStatus\)[\s\S]*?actions\.append\(searchButton, themeToggle\)/u,
    'the mobile/desktop global toolbar keeps only route search and theme actions before existing page actions');
  assert.match(shellCss, /@media \(max-width: 560px\)\s*\{\s*\.admin-shell-bar\s*\{\s*align-items:\s*center;\s*flex-wrap:\s*nowrap;/u,
    'the approved mobile shell keeps the menu, breadcrumb and global actions on one row');
  assert.match(shell, /aria-current/u);
  assert.match(shell, /Escape/u);
  assert.match(shell, /event\.key === "Tab"[\s\S]*?aside\.contains\(document\.activeElement\)/u);
  assert.match(shell, /main\.inert = mobile && open;[\s\S]*?bar\.inert = mobile && open;[\s\S]*?skip\.inert = mobile && open;/u,
    'the mobile drawer hides all background controls from keyboard and assistive-technology navigation');
  assert.match(shell, /\/api\/auth\/session[\s\S]*?\/api\/admin\/ui-preferences/u, 'profile loads authenticated identity before the tenant-scoped preference');
  assert.match(shell, /data\?\.ownerUserId !== ownerUserId/u, 'profile fails closed on identity mismatch');
  assert.match(shell, /themeToggle\.id = "adminThemeToggle"/u, 'every routed Admin module exposes the shared theme control');
  assert.match(shell, /buildSearchIndex=\(\)=>\[\.\.\.nav\.querySelectorAll\("a\[href\]"\)\]/u, 'global search is derived only from the visible, role-filtered navigation');
  assert.match(shell, /event\.ctrlKey \|\| event\.metaKey[\s\S]*?event\.key\.toLocaleLowerCase\("en-US"\) === "k"/u, 'the global palette has the Ctrl/Cmd+K shortcut');
  assert.match(shell, /normalize\("NFD"\)[\s\S]*?toLocaleLowerCase\("hu-HU"\)/u, 'search normalizes Hungarian accented input');
  assert.match(shell, /role", "combobox"[\s\S]*?aria-controls", "adminSearchResults"/u, 'the search control exposes accessible combobox/listbox semantics');
  assert.match(shell, /data\?\.theme/u, 'theme is loaded from the server-side user and tenant preference');
  assert.match(shell, /baseRevision: preferences\.revision,[\s\S]*?theme: next\.theme,[\s\S]*?focusModules: next\.focusModules/u, 'theme, experience and focus modules persist together with optimistic revision checks');
  assert.doesNotMatch(shell, /localStorage|sessionStorage/u, 'preferences remain server-backed');
  assert.match(shell, /if \(route === "\/admin\/editor" \|\| route\.startsWith\("\/admin\/editor\/"\)\) return;/u,
    'the complete Visual Editor route bypasses profile injection');
  assert.match(shellCss, /admin-theme-toggle/u);
  assert.match(shellCss, /background: var\(--admin-surface\)/u, 'the shared shell uses theme tokens rather than fixed dark surfaces');
});

test('all routed Admin modules inherit the graphite/red palette while the Visual Editor keeps its own workspace', async () => {
  const design = await read('public/admin-design-system.css');
  assert.match(design, /body\.admin-shell-ready\s*\{[^}]*--bg: var\(--admin-bg\)[^}]*--accent: var\(--admin-accent\)/u);
  assert.match(design, /body\.admin-shell-ready \.provider-card\s*\{[^}]*background: var\(--admin-surface\)/u);
  assert.match(design, /body\.admin-shell-ready \.action\.primary\s*\{[^}]*background: var\(--admin-accent-fill\); color: var\(--admin-accent-foreground\)/u);
  assert.match(design, /--admin-accent-fill: #b42332/u);
  assert.match(design, /--admin-bg: #101216/u);
  assert.match(design, /--admin-border: #343843/u);
  assert.doesNotMatch(design, /#9480ee|#6f5bc7|#b48cff|#d5b5ff/iu);
});

test('shared Admin design system provides accessible controls, compact data tables and responsive top tabs without touching the Editor', async () => {
  const [design, shell, editor] = await Promise.all([
    read('public/admin-design-system.css'),
    read('public/admin-shell.js'),
    read('public/editor-v2/index.html')
  ]);
  assert.match(design, /body\.admin-shell-ready :is\(input, select, textarea\):focus-visible\s*\{[^}]*box-shadow: 0 0 0 3px var\(--admin-accent-soft\)/u);
  assert.match(design, /body\.admin-shell-ready :is\(\.panel, \.bot-panel, \.tool-panel, \.bot-card,[\s\S]*?\.item-list article\)\s*\{/u,
    'Twitch and chatbot data panels share the Admin surfaces');
  assert.match(design, /body\.admin-shell-ready :is\(\.bot-section-nav, \.tenant-bot-nav, \[role="tablist"\], \.tabs, \.twitch-tabs\)\s*\{[^}]*overflow-x: auto/su);
  assert.match(design, /body\.admin-shell-ready tbody tr \+ tr\s*\{[^}]*border-top: 1px solid var\(--admin-border\)/u);
  assert.match(design, /@media \(prefers-reduced-motion: reduce\)\s*\{\s*body\.admin-shell-ready/su);
  assert.match(design, /@media \(forced-colors: active\)\s*\{\s*body\.admin-shell-ready/su);
  assert.match(shell, /designSystem\.href = "\/admin-design-system\.css\?v=20261211-video-v1"/u);
  assert.match(await read('public/admin-shell.css'), /\.admin-nav-disclosure > summary/u, 'the grouped navigation has an explicit, touch-sized disclosure affordance');
  assert.doesNotMatch(shell, /admin-mobile-bar|admin-bottom-nav/u);
  assert.doesNotMatch(editor, /admin-design-system\.css|admin-shell\.css|admin-shell\.js/u);
});

test('direct task search anchors are backed by actual Admin controls, and shortcuts inherit the role-filtered menu', async () => {
  const shell=await read('public/admin-shell.js');
  const mappings=[
    ['/admin/media','mediaUploadPanel','public/admin-media.html'],
    ['/admin/schedule','edit-title','public/admin-schedule.html'],
    ['/admin/forms','inbox','public/admin-forms.html'],
    ['/admin/design','controls','public/admin-design.html']
  ];
  for (const [route,id,path] of mappings) {
    assert.ok(shell.includes(`["${route}", "${id}",`));
    assert.ok((await read(path)).includes(`id="${id}"`), path);
  }
  assert.match(shell,/anchoredTasks\.filter\(\(\[path\]\)=>searchIndex\.some\(item=>item\.href===path\)\)/u);
  assert.doesNotMatch(shell,/relatedWorkspaces|admin-related/u,
    'global search remains the role-filtered route/task navigator; module content does not repeat its cross-page shortcuts');
  const media=await read('public/assets/admin-media-workspace.js');
  assert.match(media,/location\.hash\.slice\(1\)/u);
  assert.match(media,/addEventListener\('hashchange'/u);
});

test('path-bound Creator Home projects only audited own-site routes from the shared navigation', async () => {
  const shell=await read('public/admin-shell.js');
  const begin=shell.indexOf('  const pageMain = document.querySelector("main");');
  const end=shell.indexOf('  const removeCrossModuleLinks',begin);
  const startGroups=shell.indexOf('  const canonicalGroups = [');
  const endGroups=shell.indexOf('  const path = route;',startGroups);
  assert.ok(begin>=0&&end>begin&&startGroups>end&&endGroups>startGroups);
  // Execute the actual navigation projection with a minimal document fixture.
  // This is a unit check, not a substitute for the real Worker/browser test.
  const projection=new Function('route','document',shell.slice(begin,end)+shell.slice(startGroups,endGroups)+
    'return {creatorScope,homePath,links:groups.flatMap(g=>g.links),planned:groups.flatMap(g=>g.planned||[])};');
  const run=(route,scope)=>projection(route,{querySelector:()=>({dataset:{creatorScope:scope}})});
  for(const scope of ['/creator/alpha','/creator/bravo','/creator/abc-def']){
    const result=run(scope,scope);
    assert.deepEqual(result.links.map(([,href])=>href),[scope,scope+'/page-catalog',scope+'/design',scope+'/menu',scope+'/releases',scope+'/inbox',scope+'/editor',scope+'/library',scope+'/templates',scope+'/schedule',scope+'/security']);
    assert.deepEqual(result.planned,[]);
    assert.deepEqual(run(scope+'/inbox',scope),result);
    assert.deepEqual(run(scope+'/brand',scope),result);
    assert.deepEqual(run(scope+'/design',scope),result);
    assert.deepEqual(run(scope+'/schedule',scope),result);
    assert.deepEqual(run(scope+'/page-catalog',scope),result);
    assert.deepEqual(run(scope+'/releases',scope),result);
    assert.deepEqual(run(scope+'/menu',scope),result);
    assert.deepEqual(run(scope+'/library',scope),result);
    assert.deepEqual(run(scope+'/templates',scope),result);
  }
  for(const [route,scope] of [['/creator/alpha','/creator/bravo'],['/creator/alpha/editor','/creator/alpha/editor'],
    ['/creator/ab','/creator/ab'],['/creator/a--b','/creator/a--b'],['/creator/alpha',undefined]])
    assert.equal(run(route,scope),undefined);
  const normal=run('/admin/media',undefined);
  assert.ok(normal.links.some(([,href])=>href==='/admin/twitch'));
  assert.ok(normal.links.some(([,href])=>href==='/admin/youtube'));
  assert.match(shell,/if \(creatorScope && !creatorVerified\) return;/u);
});

test('Youfreely product naming is separate from the verified personal site and authored content', async () => {
  const pages = ['admin-home.html','admin-login.html','admin-tenant-home.html','admin-integrations.html','admin-chatbot.html','admin-media.html','admin-schedule.html','admin-forms.html','admin-design.html','admin-community.html','admin-pages.html','admin-tenant-twitch.html','admin-tenant-chatbot.html','admin-youtube-studio.html'];
  for(const name of pages){const html=await read('public/'+name);assert.match(html,/<title>[^<]*Youfreely[^<]*<\/title>/u,name);assert.doesNotMatch(html,/<title>[^<]*(?:SANCI9517|Sanci9517|Creator Platform)[^<]*<\/title>/u,name)}
  const shell=await read('public/admin-shell.js');assert.doesNotMatch(shell,/sanci-logo\.webp/u,'generic shell must not load a personal brand before tenancy verification');assert.match(shell,/brandName\.textContent = "Youfreely"/u);assert.match(shell,/brandCaption\.textContent = "Youfreely · Alkotói kezelőpult"/u,'explicit scoped admin brand keeps a platform caption');
  const editor=await read('public/editor-v2/index.html');assert.match(editor,/<title>Youfreely Visual Editor<\/title>/u);assert.match(editor,/<strong>Youfreely<\/strong>/u);assert.match(editor,/youfreely-brand=v1/u);
  const home=await read('public/admin-home.html');assert.match(home,/id="pageTitle">Youfreely műszerfal/u,'the platform dashboard title is neutral');assert.match(home,/<span class="v3-hero-mark" aria-hidden="true">Y<\/span>/u,'platform hero uses the existing Youfreely mark');assert.doesNotMatch(home,/v3-hero-mark" src="\/assets\/sanci-v3\/sanci-logo\.webp"/u,'platform dashboard must not load a personal mark');const homeCss=await read('public/assets/admin-home-v3.css');assert.doesNotMatch(homeCss,/sanci-logo\.webp/u,'no hidden personal hero image request');assert.match(home,/id="sitePreviewName">Saját webhely/u,'generic initial site data is neutral');
  const account=await read('src/routes/auth/creator-workspace.ts');assert.match(account,/identifier==='sanci9517'/u,'legacy login identifier is not renamed by presentation');
});
