import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { editorPreferencesRoute } from '../src/routes/admin/editor-preferences.ts';
import { hashSessionToken, hashTenantSessionToken } from '../src/core/auth/session.ts';

async function fixture(t, { barrierConcurrentPreferenceReads = false, beforePreferenceWrite = null, beforePreferenceRead = null } = {}) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);
    CREATE TABLE sites(id TEXT PRIMARY KEY,slug TEXT,name TEXT,status TEXT);
    CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
    CREATE TABLE site_memberships(site_id TEXT,user_id TEXT,role TEXT,status TEXT,PRIMARY KEY(site_id,user_id));
    CREATE TABLE editor_preferences(user_id TEXT PRIMARY KEY,preferences_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE);
    CREATE TABLE editor_revisions(id TEXT PRIMARY KEY,page_id TEXT,version INTEGER,document_json TEXT);
  `);
  const tokens = new Map();
  let preferenceReadCount = 0;
  let releasePreferenceReads;
  const preferenceReadBarrier = new Promise(resolve => { releasePreferenceReads = resolve; });
  for (const [id, role, legacyRole] of [['user-a', 'editor', 'admin'], ['user-b', 'editor', 'editor'], ['viewer', 'viewer', 'viewer']]) {
    const token = `session-${id}`;
    tokens.set(id, token);
    db.prepare('INSERT INTO users VALUES (?,?,?,?,1)').run(id, `${id}@example.test`, id, legacyRole);
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(await hashSessionToken(token), id, '2999-01-01T00:00:00.000Z');
  }
  db.exec("INSERT INTO sites VALUES ('site-default','default','Default','active')");
  db.exec("INSERT INTO site_memberships VALUES ('site-default','user-a','editor','active'),('site-default','user-b','editor','active'),('site-default','viewer','viewer','active')");
  db.exec("INSERT INTO sites VALUES ('site-second','second','Second','active'); INSERT INTO site_memberships VALUES ('site-second','user-b','editor','active')");
  const env = {
    SITE_MEMBERSHIP_ENFORCEMENT: 'enabled',
    DB: {
      prepare(sql) {
        const statement = db.prepare(sql.replace(/\?\d+/gu, '?'));
        let values = [];
        return {
          bind(...args) { values = args; return this; },
          async first() {
            if (beforePreferenceRead && sql.includes('SELECT preferences_json, updated_at FROM editor_preferences')) beforePreferenceRead(db);
            const row = statement.get(...values) ?? null;
            if (barrierConcurrentPreferenceReads && sql.includes('SELECT preferences_json FROM editor_preferences') && preferenceReadCount < 2) {
              preferenceReadCount += 1;
              if (preferenceReadCount === 2) releasePreferenceReads();
              await preferenceReadBarrier;
            }
            return row;
          },
          async run() { if (beforePreferenceWrite && sql.includes("INSERT INTO editor_preferences")) beforePreferenceWrite(db); return { meta: { changes: Number(statement.run(...values).changes) } }; }
        };
      }
    }
  };
  const request = (method, userId, body) => new Request('https://example.test/api/admin/editor/preferences', {
    method,
    headers: {
      ...(userId ? { Cookie: `sanci9517_session=${tokens.get(userId)}` } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
    },
    ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) })
  });
  const call = (method = 'GET', userId = 'user-a', body) => {
    const payload = method === 'PUT' && body && typeof body === 'object' && !Array.isArray(body) && !Object.hasOwn(body, 'ownerUserId')
      ? { ownerUserId: userId, ...body } : body;
    return editorPreferencesRoute(request(method, userId, payload), env, 'site-default');
  };
  return { db, env, request, call };
}

test('editor favorites persist only under the authenticated user account and round-trip through D1', async t => {
  const f = await fixture(t);
  const first = await f.call('GET');
  assert.equal(first.status, 200);
  assert.match(first.headers.get('Cache-Control'), /no-store/u);
  assert.deepEqual((await first.json()).data.paletteFavoriteTypes, []);
  assert.deepEqual((await (await f.call('GET')).json()).data.revisions, { paletteFavoriteTypes: 0, templateFavoriteIds: 0, recentTemplateIds: 0, workspace: 0, layerTreeByPage: 0, canvasAlignment: 0, customDevicePresets: 0, namedMotionPresets: 0, inspectorFavoritePropertyIds: 0, inspectorRecentPropertyIds: 0, namedPropertyGroupPresets: 0, namedStylePresets: 0, namedResponsiveStylePresets: 0, namedPresetFavoriteIds: 0, namedPresetRecentIds: 0, namedLayoutPresets: 0, componentFavoriteRefs: 0, componentRecentRefs: 0 });

  const saved = await f.call('PUT', 'user-a', { paletteFavoriteTypes: ['heading', 'text', 'heading'], baseRevisions: { paletteFavoriteTypes: 0 } });
  assert.equal(saved.status, 200);
  assert.deepEqual((await saved.json()).data.paletteFavoriteTypes, ['heading', 'text']);
  assert.deepEqual((await (await f.call('GET')).json()).data.paletteFavoriteTypes, ['heading', 'text']);
  assert.deepEqual((await (await f.call('GET', 'user-b')).json()).data.paletteFavoriteTypes, [],
    'a second authorized account cannot read the first account preferences');

  await f.call('PUT', 'user-b', { paletteFavoriteTypes: ['divider'], baseRevisions: { paletteFavoriteTypes: 0 } });
  assert.deepEqual((await (await f.call('GET')).json()).data.paletteFavoriteTypes, ['heading', 'text']);
  assert.deepEqual((await (await f.call('GET', 'user-b')).json()).data.paletteFavoriteTypes, ['divider']);
  assert.deepEqual(f.db.prepare('SELECT user_id FROM editor_preferences ORDER BY user_id').all().map(row => row.user_id), ['user-a', 'user-b']);
});

test('account workspace settings round-trip independently from page content and palette favorites', async t => {
  const f = await fixture(t);
  const workspace = {
    version: 1,
    appearance: {
      version: 2, layout: 'custom', theme: 'aurora', colorMode: 'light', density: 'compact', accent: '#8fa7ff',
      dockOrder: 'canvas-right-left', panelMode: 'tabbed', panelSide: 'left',
      floatingPosition: { left: { x: 24, y: 41 }, right: { x: 999, y: -8 } },
      dockTree: { id: 'root', kind: 'split', axis: 'horizontal', ratio: 0.38, children: [
        { id: 'left', kind: 'panel', side: 'left' },
        { id: 'right-split', kind: 'split', axis: 'horizontal', ratio: 0.72, children: [
          { id: 'canvas', kind: 'canvas' }, { id: 'right', kind: 'panel', side: 'right' }
        ] }
      ] },
      profiles: [{ name: 'Local-only profile must not sync' }]
    },
    dock: { leftOpen: true, rightOpen: true, leftTab: 'layers', leftTabOrder: ['navigation', 'pages'], inspectorTab: 'content', panelActive: 'right', leftWidth: 444.4, rightWidth: 281 },
    viewport: { device: 'tablet', zoom: 0.82 }
  };
  const saved = await f.call('PUT', 'user-a', { workspace, baseRevisions: { workspace: 0 } });
  assert.equal(saved.status, 200);
  const savedBody = (await saved.json()).data;
  assert.deepEqual(savedBody.workspace.viewport, { device: 'tablet', zoom: 0.82 });
  assert.deepEqual(savedBody.workspace.dock.leftTabOrder, ['navigation', 'pages', 'elements', 'layers', 'schedule']);
  assert.equal(savedBody.workspace.dock.leftWidth, 444);
  assert.equal(savedBody.workspace.appearance.colorMode, 'light', 'the account workspace stores the separate light/dark/system mode');
  assert.deepEqual(savedBody.workspace.appearance.floatingPosition, { left: { x: 24, y: 41 }, right: { x: 600, y: 0 } });
  assert.equal('profiles' in savedBody.workspace.appearance, false, 'personal profile names stay local to the device');
  assert.deepEqual((await (await f.call('GET', 'user-a')).json()).data.workspace, savedBody.workspace);

  await f.call('PUT', 'user-a', { paletteFavoriteTypes: ['heading'], baseRevisions: { paletteFavoriteTypes: 0 } });
  const merged = (await (await f.call('GET', 'user-a')).json()).data;
  assert.deepEqual(merged.paletteFavoriteTypes, ['heading']);
  assert.deepEqual(merged.workspace, savedBody.workspace, 'patching favorites does not erase workspace state');

  const other = (await (await f.call('GET', 'user-b')).json()).data;
  assert.equal(other.workspace, null, 'workspace preferences are scoped to the authenticated account');
  assert.deepEqual(other.paletteFavoriteTypes, []);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_preferences').get().n, 1);
});

test('path-bound Creator Editor preferences keep their workspace state separate from Admin UI preferences', async t => {
  const f = await fixture(t);
  f.db.exec("CREATE TABLE admin_ui_preferences(user_id TEXT,site_id TEXT,preferences_json TEXT,revision INTEGER,updated_at TEXT)");
  f.db.prepare("INSERT INTO sites VALUES ('creator_alpha','alpha','Alpha Studio','active')").run();
  f.db.prepare("INSERT INTO site_memberships VALUES ('creator_alpha','user-a','admin','active')").run();
  const creator = {
    user: { id: 'user-a', role: 'admin' },
    fence: { sql: "EXISTS(SELECT 1 FROM site_memberships WHERE site_id=? AND user_id=? AND role='admin' AND status='active')", args: ['creator_alpha','user-a'] },
    denial: async () => null
  };
  const workspace = {
    version: 1,
    appearance: { version: 2, layout: 'custom', theme: 'graphite', colorMode: 'dark', density: 'comfortable', accent: '#5b8cff', dockOrder: 'left-canvas-right', panelMode: 'separate', panelSide: 'right', floatingPosition: { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } }, profiles: [] },
    dock: { leftOpen: false, rightOpen: true, leftTab: 'elements', leftTabOrder: ['pages','elements','layers','schedule','navigation'], inspectorTab: 'content', panelActive: 'right', leftWidth: 310, rightWidth: 352 },
    viewport: { device: 'desktop', zoom: 1, widths: { desktop: 1440, tablet: 768, mobile: 390 } }
  };
  const request = (method, body) => new Request('https://example.test/creator/alpha/editor-preferences', {
    method,
    headers: method === 'PUT' ? { Origin: 'https://example.test', 'Sec-Fetch-Site': 'same-origin', 'Content-Type': 'application/json' } : {},
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const initial = await editorPreferencesRoute(request('GET'), f.env, 'creator_alpha', creator);
  assert.equal(initial.status, 200);
  const saved = await editorPreferencesRoute(request('PUT', { ownerUserId:'user-a', workspace, baseRevisions:{workspace:0} }), f.env, 'creator_alpha', creator);
  assert.equal(saved.status, 200, JSON.stringify(await saved.clone().json()));
  assert.deepEqual((await saved.json()).data.workspace.viewport, workspace.viewport);
  const shortcuts=await editorPreferencesRoute(request('PUT',{ownerUserId:'user-a',inspectorFavoritePropertyIds:['size.width'],inspectorRecentPropertyIds:['typography.fontSize'],baseRevisions:{inspectorFavoritePropertyIds:0,inspectorRecentPropertyIds:0}}),f.env,'creator_alpha',creator);
  assert.equal(shortcuts.status,200);
  assert.deepEqual((await shortcuts.json()).data.inspectorFavoritePropertyIds,['size.width']);
  f.db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id='creator_alpha' AND user_id='user-a'").run();
  const deniedShortcuts=await editorPreferencesRoute(request('PUT',{ownerUserId:'user-a',inspectorFavoritePropertyIds:[],baseRevisions:{inspectorFavoritePropertyIds:1}}),f.env,'creator_alpha',{...creator,denial:async()=>new Response(null,{status:403})});
  assert.equal(deniedShortcuts.status,403);
  f.db.prepare("UPDATE site_memberships SET status='active' WHERE site_id='creator_alpha' AND user_id='user-a'").run();
  assert.deepEqual((await (await editorPreferencesRoute(request('GET'),f.env,'creator_alpha',creator)).json()).data.inspectorFavoritePropertyIds,['size.width']);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_preferences').get().n, 1);
  const revoked = await editorPreferencesRoute(request('PUT', { ownerUserId:'user-a', paletteFavoriteTypes:['heading'], baseRevisions:{paletteFavoriteTypes:0} }), f.env, 'creator_alpha', {
    ...creator, denial: async () => new Response(null, { status: 403 })
  });
  assert.equal(revoked.status, 403, 'revoked Creator sessions cannot update Editor workspace state');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM admin_ui_preferences').get().n, 0, 'Editor state never enters the Admin UI preference record');
});

test('collapsed layer state persists per account and page without entering the Page Model', async t => {
  const f = await fixture(t);
  const tree = { 'page-one': ['section-a', 'group-b'], 'page-two': ['section-c'] };
  const saved = await f.call('PUT', 'user-a', { layerTreeByPage: tree, baseRevisions: { layerTreeByPage: 0 } });
  assert.equal(saved.status, 200);
  assert.deepEqual((await saved.json()).data.layerTreeByPage, tree);
  assert.equal((await (await f.call('GET', 'user-a')).json()).data.revisions.layerTreeByPage, 1);
  assert.deepEqual((await (await f.call('GET', 'user-a')).json()).data.layerTreeByPage, tree,
    'a reload from the authenticated preference endpoint restores the page-keyed tree state');
  assert.deepEqual((await (await f.call('GET', 'user-b')).json()).data.layerTreeByPage, {},
    'a second authenticated user cannot read another account’s collapsed layers');
  const cleared = await f.call('PUT', 'user-a', { layerTreeByPage: { 'page-one': [], 'page-two': ['section-c'] }, baseRevisions: { layerTreeByPage: 1 } });
  assert.equal(cleared.status, 200, JSON.stringify(await cleared.clone().json()));
  assert.deepEqual((await (await f.call('GET', 'user-a')).json()).data.layerTreeByPage, { 'page-one': [], 'page-two': ['section-c'] },
    'an empty page array clears that page while preserving other page states');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_revisions').get().n, 0,
    'tree navigation state is stored in account preferences, never in editor page revisions');
});

test('layer-tree preference inputs reject unsafe IDs, excess pages and stale revisions without mutation', async t => {
  const f = await fixture(t);
  for (const layerTreeByPage of [
    { '../page': ['section'] },
    { 'page-one': ['<script>'] },
    Object.fromEntries(Array.from({ length: 25 }, (_, index) => [`page-${index}`, []])),
    { 'page-one': Array.from({ length: 97 }, (_, index) => `node-${index}`) }
  ]) {
    const invalid = await f.call('PUT', 'user-a', { layerTreeByPage, baseRevisions: { layerTreeByPage: 0 } });
    assert.equal(invalid.status, 400);
  }
  const first = await f.call('PUT', 'user-a', { layerTreeByPage: { 'page-one': ['section-a'] }, baseRevisions: { layerTreeByPage: 0 } });
  const stale = await f.call('PUT', 'user-a', { layerTreeByPage: { 'page-one': ['section-b'] }, baseRevisions: { layerTreeByPage: 0 } });
  assert.equal(first.status, 200);
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).error.code, 'PREFERENCES_CONFLICT');
  assert.deepEqual((await (await f.call('GET', 'user-a')).json()).data.layerTreeByPage, { 'page-one': ['section-a'] });
});

test('preference writes reject a stale editor owner after the authenticated account changes', async t => {
  const f = await fixture(t);
  const response = await f.call('PUT', 'user-b', {
    ownerUserId: 'user-a',
    workspace: { version: 1, appearance: { theme: 'aurora' }, dock: {}, viewport: { device: 'desktop', zoom: 1 } },
    baseRevisions: { workspace: 0 }
  });
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error.code, 'PREFERENCES_OWNER_CHANGED');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_preferences').get().n, 0,
    'an editor loaded for one account cannot store its stale workspace under a different account session');
});

test('preference writes from an older client without an owner identity fail closed', async t => {
  const f = await fixture(t);
  const response = await editorPreferencesRoute(f.request('PUT', 'user-a', {
    paletteFavoriteTypes: ['heading'], baseRevisions: { paletteFavoriteTypes: 0 }
  }), f.env, 'site-default');
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error.code, 'PREFERENCES_OWNER_CHANGED');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_preferences').get().n, 0,
    'legacy open tabs without the owner binding cannot write preferences to whichever account is currently signed in');
});

test('concurrent account preference writes preserve independent workspace and palette updates', async t => {
  const f = await fixture(t, { barrierConcurrentPreferenceReads: true });
  f.db.prepare('INSERT INTO editor_preferences(user_id, preferences_json) VALUES (?, ?)').run('user-a', JSON.stringify({
    version: 1,
    paletteFavoriteTypes: ['divider'],
    workspace: {
      version: 1,
      appearance: { version: 2, layout: 'canvas', theme: 'graphite' },
      dock: { leftOpen: false, rightOpen: false, leftTab: 'pages' },
      viewport: { device: 'desktop', zoom: 1 }
    }
  }));
  const workspace = {
    version: 1,
    appearance: { theme: 'aurora', layout: 'canvas' },
    dock: { leftOpen: true, leftTab: 'layers' },
    viewport: { device: 'desktop', zoom: 1 }
  };
  const [workspaceResponse, favoritesResponse] = await Promise.all([
    f.call('PUT', 'user-a', { workspace, baseRevisions: { workspace: 0 } }),
    f.call('PUT', 'user-a', { paletteFavoriteTypes: ['heading', 'text'], baseRevisions: { paletteFavoriteTypes: 0 } })
  ]);
  assert.equal(workspaceResponse.status, 200);
  assert.equal(favoritesResponse.status, 200);
  const stored = (await (await f.call('GET', 'user-a')).json()).data;
  assert.deepEqual(stored.workspace.appearance, {
    layout: 'canvas', theme: 'aurora', colorMode: 'dark', density: 'comfortable', accent: '#5b8cff', dockOrder: 'left-canvas-right',
    panelMode: 'separate', panelSide: 'right', floatingPosition: { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } }
  });
  assert.deepEqual(stored.paletteFavoriteTypes, ['heading', 'text']);
  assert.deepEqual(stored.revisions, { paletteFavoriteTypes: 1, templateFavoriteIds: 0, recentTemplateIds: 0, workspace: 1, layerTreeByPage: 0, canvasAlignment: 0, customDevicePresets: 0, namedMotionPresets: 0, inspectorFavoritePropertyIds: 0, inspectorRecentPropertyIds: 0, namedPropertyGroupPresets: 0, namedStylePresets: 0, namedResponsiveStylePresets: 0, namedPresetFavoriteIds: 0, namedPresetRecentIds: 0, namedLayoutPresets: 0, componentFavoriteRefs: 0, componentRecentRefs: 0 });
});

test('template favorites and recents persist per account with bounded, revision-guarded independent lists', async t => {
  const f = await fixture(t);
  const favorites = ['factory:creator-home', 'saved:123e4567-e89b-42d3-a456-426614174000', 'factory:creator-home'];
  const recent = ['saved:123e4567-e89b-42d3-a456-426614174000', 'factory:creator-home'];
  const saved = await f.call('PUT', 'user-a', { templateFavoriteIds: favorites, recentTemplateIds: recent, baseRevisions: { templateFavoriteIds: 0, recentTemplateIds: 0 } });
  assert.equal(saved.status, 200);
  const body = (await saved.json()).data;
  assert.deepEqual(body.templateFavoriteIds, favorites.slice(0, 2));
  assert.deepEqual(body.recentTemplateIds, recent);
  assert.deepEqual(body.revisions, { paletteFavoriteTypes: 0, templateFavoriteIds: 1, recentTemplateIds: 1, workspace: 0, layerTreeByPage: 0, canvasAlignment: 0, customDevicePresets: 0, namedMotionPresets: 0, inspectorFavoritePropertyIds: 0, inspectorRecentPropertyIds: 0, namedPropertyGroupPresets: 0, namedStylePresets: 0, namedResponsiveStylePresets: 0, namedPresetFavoriteIds: 0, namedPresetRecentIds: 0, namedLayoutPresets: 0, componentFavoriteRefs: 0, componentRecentRefs: 0 });
  assert.deepEqual((await (await f.call('GET', 'user-a')).json()).data.templateFavoriteIds, favorites.slice(0, 2));
  assert.deepEqual((await (await f.call('GET', 'user-b')).json()).data.templateFavoriteIds, [], 'template favorites never cross accounts');
  assert.deepEqual((await (await f.call('GET', 'user-b')).json()).data.recentTemplateIds, [], 'template recents never cross accounts');

  const [first, stale] = await Promise.all([
    f.call('PUT', 'user-a', { templateFavoriteIds: ['factory:creator-schedule'], baseRevisions: { templateFavoriteIds: 1 } }),
    f.call('PUT', 'user-a', { templateFavoriteIds: ['factory:creator-home'], baseRevisions: { templateFavoriteIds: 1 } })
  ]);
  assert.deepEqual([first.status, stale.status].sort(), [200, 409]);
  const conflict = first.status === 409 ? await first.json() : await stale.json();
  assert.equal(conflict.error.code, 'PREFERENCES_CONFLICT');
  assert.equal(conflict.data.revisions.templateFavoriteIds, 2);
  assert.deepEqual((await (await f.call('GET', 'user-a')).json()).data.recentTemplateIds, recent,
    'saving favorites cannot replace the independently revised recent-template list');
});

test('template preference writes reject malformed, foreign, oversized and unbounded IDs before mutation', async t => {
  const f = await fixture(t);
  const invalid = [
    { templateFavoriteIds: ['saved:bad id'], baseRevisions: { templateFavoriteIds: 0 } },
    { recentTemplateIds: ['javascript:alert(1)'], baseRevisions: { recentTemplateIds: 0 } },
    { templateFavoriteIds: Array.from({ length: 65 }, (_, index) => `factory:template-${index}`), baseRevisions: { templateFavoriteIds: 0 } },
    { recentTemplateIds: Array.from({ length: 13 }, (_, index) => `factory:template-${index}`), baseRevisions: { recentTemplateIds: 0 } },
    { templateFavoriteIds: ['factory:valid'], baseRevisions: { paletteFavoriteTypes: 0 } }
  ];
  for (const body of invalid) assert.equal((await f.call('PUT', 'user-a', body)).status, body.baseRevisions.paletteFavoriteTypes !== undefined ? 428 : 400);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_preferences').get().n, 0);
});

test('same-field stale workspace writes return a conflict and preserve the first committed value', async t => {
  const f = await fixture(t);
  const workspace = theme => ({ version: 1, appearance: { theme }, dock: {}, viewport: {} });
  const [first, stale] = await Promise.all([
    f.call('PUT', 'user-a', { workspace: workspace('aurora'), baseRevisions: { workspace: 0 } }),
    f.call('PUT', 'user-a', { workspace: workspace('ocean'), baseRevisions: { workspace: 0 } })
  ]);
  assert.deepEqual([first.status, stale.status].sort(), [200, 409]);
  const conflict = first.status === 409 ? await first.json() : await stale.json();
  assert.equal(conflict.error.code, 'PREFERENCES_CONFLICT');
  assert.equal(conflict.data.revisions.workspace, 1);
  const stored = (await (await f.call('GET')).json()).data;
  assert.equal(stored.revisions.workspace, 1);
  assert.equal(['aurora', 'ocean'].includes(stored.workspace.appearance.theme), true);
  assert.equal(stored.workspace.appearance.theme, conflict.data.workspace.appearance.theme,
    'the conflict payload and stored state identify the winner without silently accepting the stale update');
});

test('same-field stale palette favorite writes return a conflict rather than replacing a newer list', async t => {
  const f = await fixture(t);
  const first = await f.call('PUT', 'user-a', { paletteFavoriteTypes: ['heading'], baseRevisions: { paletteFavoriteTypes: 0 } });
  const stale = await f.call('PUT', 'user-a', { paletteFavoriteTypes: ['divider'], baseRevisions: { paletteFavoriteTypes: 0 } });
  assert.equal(first.status, 200);
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).data.revisions.paletteFavoriteTypes, 1);
  const stored = (await (await f.call('GET')).json()).data;
  assert.deepEqual(stored.paletteFavoriteTypes, ['heading']);
  assert.equal(stored.revisions.paletteFavoriteTypes, 1);
});

test('a write without its field revision is rejected before storage changes', async t => {
  const f = await fixture(t);
  const response = await f.call('PUT', 'user-a', { workspace: { version: 1, appearance: {}, dock: {}, viewport: {} } });
  assert.equal(response.status, 428);
  assert.equal((await response.json()).error.code, 'PREFERENCES_REVISION_REQUIRED');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_preferences').get().n, 0);
});

test('workspace account preference payload rejects unsafe or malformed state without mutation', async t => {
  const f = await fixture(t);
  const valid = { version: 1, appearance: {}, dock: {}, viewport: {} };
  const invalid = [
    { workspace: { ...valid, pageModel: { overwrite: true } } },
    { workspace: { ...valid, viewport: { zoom: 99 } } },
    { workspace: { ...valid, dock: { inspectorTab: 'script' } } },
    { workspace: { ...valid, appearance: { theme: 'url(javascript:alert(1))' } } },
    { workspace: { ...valid, appearance: { colorMode: 'url(javascript:alert(1))' } } },
    { workspace: { ...valid, appearance: { dockTree: { id: 'canvas', kind: 'canvas' } } } },
    { workspace: { ...valid, appearance: { floatingPosition: { left: { x: 'url(1)' } } } } }
  ];
  for (const body of invalid) assert.equal((await f.call('PUT', 'user-a', body)).status, 400);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_preferences').get().n, 0);
});

test('preference writes reject identity injection, invalid fields, unsafe IDs and oversized payloads without mutation', async t => {
  const f = await fixture(t);
  for (const body of [
    { userId: 'user-b', paletteFavoriteTypes: ['heading'] },
    { paletteFavoriteTypes: ['javascript:alert(1)'] },
    { paletteFavoriteTypes: ['A'.repeat(49)] },
    { paletteFavoriteTypes: Array.from({ length: 33 }, (_, index) => `type-${index}`) },
    { paletteFavoriteTypes: [], pageModel: { overwrite: true } }
  ]) {
    assert.equal((await f.call('PUT', 'user-a', body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await f.call('PUT', 'user-a', 'x'.repeat(9000))).status, 413);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_preferences').get().n, 0);
});

test('preference route denies anonymous and viewer access and returns safe defaults for malformed legacy JSON', async t => {
  const f = await fixture(t);
  assert.equal((await f.call('GET', null)).status, 401);
  assert.equal((await f.call('PUT', 'viewer', { paletteFavoriteTypes: ['heading'] })).status, 403);
  f.db.prepare('INSERT INTO editor_preferences(user_id,preferences_json) VALUES (?,?)').run('user-a', '{bad json');
  assert.deepEqual((await (await f.call('GET')).json()).data.paletteFavoriteTypes, []);
  const repaired = await f.call('PUT', 'user-a', { paletteFavoriteTypes: ['heading'], baseRevisions: { paletteFavoriteTypes: 0 } });
  assert.equal(repaired.status, 200, 'a valid preference update repairs malformed legacy JSON safely');
  assert.deepEqual((await (await f.call('GET')).json()).data, {
    version: 1,
    paletteFavoriteTypes: ['heading'],
    templateFavoriteIds: [],
    recentTemplateIds: [],
    workspace: null,
    layerTreeByPage: {},
    canvasAlignment: null, customDevicePresets: [], namedMotionPresets: [], inspectorFavoritePropertyIds: [], inspectorRecentPropertyIds: [], namedPropertyGroupPresets: [], namedStylePresets: [], namedResponsiveStylePresets: [], namedPresetFavoriteIds: [], namedPresetRecentIds: [], namedLayoutPresets: [], componentFavoriteRefs: [], componentRecentRefs: [], ownerUserId: 'user-a',
    revisions: { paletteFavoriteTypes: 1, templateFavoriteIds: 0, recentTemplateIds: 0, workspace: 0, layerTreeByPage: 0, canvasAlignment: 0, customDevicePresets: 0, namedMotionPresets: 0, inspectorFavoritePropertyIds: 0, inspectorRecentPropertyIds: 0, namedPropertyGroupPresets: 0, namedStylePresets: 0, namedResponsiveStylePresets: 0, namedPresetFavoriteIds: 0, namedPresetRecentIds: 0, namedLayoutPresets: 0, componentFavoriteRefs: 0, componentRecentRefs: 0 },
    updatedAt: f.db.prepare('SELECT updated_at FROM editor_preferences WHERE user_id = ?').get('user-a').updated_at
  });
  assert.doesNotThrow(() => JSON.parse(f.db.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id = ?').get('user-a').preferences_json));
  assert.equal((await f.call('DELETE')).status, 405);
});

test('preference storage errors fail closed with a no-store unavailable response', async t => {
  const f = await fixture(t);
  f.db.exec('DROP TABLE editor_preferences');
  assert.equal((await f.call('GET')).status, 503);
  assert.equal((await f.call('PUT', 'user-a', { paletteFavoriteTypes: ['heading'], baseRevisions: { paletteFavoriteTypes: 0 } })).status, 503);
});

test('custom breakpoint widths round-trip as account-only preferences; invalid sizes are atomic and isolated', async t => {
  const f=await fixture(t);
  const workspace={version:1,appearance:{},dock:{},viewport:{device:'tablet',zoom:0.8,widths:{desktop:1920,tablet:820,mobile:430}}};
  const a=await f.call('PUT','user-a',{workspace,baseRevisions:{workspace:0}});
  assert.equal(a.status,200);
  const saved=(await a.json()).data;
  assert.deepEqual(saved.workspace.viewport,workspace.viewport);
  assert.deepEqual((await (await f.call('GET','user-a')).json()).data.workspace.viewport,workspace.viewport);
  const before=f.db.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').get('user-a').preferences_json;
  for(const widths of [{desktop:700},{tablet:901},{mobile:701},{mobile:239},{desktop:2561},{mobile:'430'},{tablet:800.5},{wide:1200},null,[]]){
    const rejected=await f.call('PUT','user-a',{workspace:{...workspace,viewport:{...workspace.viewport,widths}},baseRevisions:{workspace:1}});
    assert.equal(rejected.status,400,JSON.stringify(widths));
    assert.equal(f.db.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').get('user-a').preferences_json,before);
  }
  assert.equal((await (await f.call('GET','user-b')).json()).data.workspace,null);
  const b=await f.call('PUT','user-b',{workspace:{...workspace,viewport:{device:'mobile',zoom:1,widths:{mobile:390}}},baseRevisions:{workspace:0}});
  assert.equal(b.status,200);
  assert.deepEqual((await b.json()).data.workspace.viewport.widths,{desktop:1440,tablet:768,mobile:390});
  const stored=(await (await f.call('GET','user-a')).json()).data;
  assert.deepEqual(stored.workspace.viewport.widths,workspace.viewport.widths);
});

test('custom device presets persist per creator account with bounded validation and revision conflicts',async t=>{
 const f=await fixture(t);
 const a=[{id:'custom-iphone-mini',label:'Saját telefon',width:375,height:812},{id:'custom-stream-tablet',label:'Stream tablet',width:1024,height:768}];
 const save=(userId,customDevicePresets,revision)=>f.call('PUT',userId,{customDevicePresets,baseRevisions:{customDevicePresets:revision}});
 const first=await save('user-a',a,0);assert.equal(first.status,200);
 const firstData=(await first.json()).data;assert.deepEqual(firstData.customDevicePresets,a);assert.equal(firstData.revisions.customDevicePresets,1);
 assert.deepEqual((await (await f.call('GET','user-a')).json()).data.customDevicePresets,a);
 assert.deepEqual((await (await f.call('GET','user-b')).json()).data.customDevicePresets,[],'custom screen profiles never cross creator accounts');
 assert.equal((await save('user-a',a,0)).status,409,'stale same-field updates cannot overwrite a newer preset list');
 const before=f.db.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').get('user-a').preferences_json;
 const invalid=[
  [{...a[0],id:'built-in'}],[{...a[0],label:'bad\nname'}],[{...a[0],width:239}],
  [{...a[0],width:'375'}],[a[0],{...a[1],label:'SAJÁT TELEFON'}],Array.from({length:13},(_,i)=>({id:`custom-${i}`,label:`Preset ${i}`,width:375,height:812}))
 ];
 for(const presets of invalid){const response=await save('user-a',presets,1);assert.equal(response.status,400,JSON.stringify(presets));assert.equal(f.db.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').get('user-a').preferences_json,before,'invalid lists are rejected atomically')}
 const b=await save('user-b',[{id:'custom-user-b',label:'Másik fiók',width:412,height:915}],0);assert.equal(b.status,200);
 assert.equal((await (await f.call('GET','user-a')).json()).data.customDevicePresets.length,2);
 assert.equal((await (await f.call('GET','user-b')).json()).data.customDevicePresets[0].label,'Másik fiók');
});

const defaultAlignment={version:1,gridVisible:false,snapEnabled:true,guidesVisible:true,gridSpacing:8};
const alignmentA={...defaultAlignment,gridVisible:true,snapEnabled:false,gridSpacing:16};
const alignmentB={...defaultAlignment,guidesVisible:false,gridSpacing:24};
test('canvas alignment account preferences are owner-verified, versioned, and independent across sites, users and Page Model',async t=>{
  const f=await fixture(t);
  const callSite=(method,userId,siteId,body)=>editorPreferencesRoute(f.request(method,userId,body),f.env,siteId);
  const importAlignment=(ownerUserId,canvasAlignment,revision)=>({ownerUserId,canvasAlignment,baseRevisions:{canvasAlignment:revision}});
  const init=(await (await f.call()).json()).data;assert.equal(init.canvasAlignment,null);assert.equal(init.revisions.canvasAlignment,0);assert.equal(init.ownerUserId,'user-a');
  assert.equal((await callSite('GET','user-a','site-second')).status,403);
  const [a,b]=await Promise.all([f.call('PUT','user-a',importAlignment('user-a',alignmentA,0)),callSite('PUT','user-b','site-second',importAlignment('user-b',alignmentB,0))]);
  assert.equal(a.status,200);assert.equal(b.status,200);
  assert.deepEqual((await a.json()).data.canvasAlignment,alignmentA);assert.deepEqual((await b.json()).data.canvasAlignment,alignmentB);
  const [own,other]=await Promise.all([f.call('GET','user-a'),callSite('GET','user-b','site-second')]);assert.equal((await own.json()).data.ownerUserId,'user-a');assert.equal((await other.json()).data.ownerUserId,'user-b');
  const stale=await f.call('PUT','user-a',importAlignment('user-a',alignmentB,0));assert.equal(stale.status,409);assert.equal((await stale.json()).data.revisions.canvasAlignment,1);
  const switched=await f.call('PUT','user-b',importAlignment('user-a',alignmentA,1));assert.equal(switched.status,409);assert.equal((await switched.json()).error.code,'PREFERENCES_OWNER_CHANGED');
  const favorite=f.call('PUT','user-a',{paletteFavoriteTypes:['text'],baseRevisions:{paletteFavoriteTypes:0}});
  const reset=f.call('PUT','user-a',importAlignment('user-a',defaultAlignment,1));assert.equal((await favorite).status,200);assert.equal((await reset).status,200);
  const latest=(await (await f.call()).json()).data;assert.deepEqual(latest.canvasAlignment,defaultAlignment);assert.deepEqual(latest.paletteFavoriteTypes,['text']);assert.equal(latest.revisions.canvasAlignment,2);
  assert.deepEqual((await (await callSite('GET','user-b','site-second')).json()).data.canvasAlignment,alignmentB);
  for(const canvasAlignment of [null,{...alignmentA,version:2},{...alignmentA,gridVisible:'true'},{...alignmentA,gridSpacing:3},{...alignmentA,gridSpacing:65},{...alignmentA,gridSpacing:8.5},{...alignmentA,pageId:'forged'},{version:1}])assert.equal((await f.call('PUT','user-a',importAlignment('user-a',canvasAlignment,2))).status,400);
  assert.deepEqual((await (await f.call()).json()).data.canvasAlignment,defaultAlignment);assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_revisions').get().n,0);
  f.db.exec("UPDATE site_memberships SET status='inactive' WHERE user_id='user-b' AND site_id='site-second'");
  assert.equal((await callSite('PUT','user-b','site-second',importAlignment('user-b',defaultAlignment,1))).status,403);assert.equal((await callSite('GET','user-b','site-second')).status,403);
});
test('preference write SQL fence rejects mid-flight role/session revocation atomically',async t=>{
  const f=await fixture(t,{beforePreferenceWrite:db=>db.exec("UPDATE site_memberships SET role='viewer' WHERE user_id='user-a' AND site_id='site-default'")});
  const result=await f.call('PUT','user-a',{canvasAlignment:alignmentA,baseRevisions:{canvasAlignment:0}});
  assert.equal(result.status,403);assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_preferences').get().n,0);
});
test('preference write SQL fence rejects mid-flight deleted session atomically',async t=>{
  const f=await fixture(t,{beforePreferenceWrite:db=>db.exec("DELETE FROM sessions WHERE user_id='user-a'")});
  const result=await f.call('PUT','user-a',{canvasAlignment:alignmentA,baseRevisions:{canvasAlignment:0}});
  assert.equal(result.status,401);assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_preferences').get().n,0);
});

async function strictSiteFixture(t,options={}){
  const f=await fixture(t,options);
  f.env.SITE_TENANT_ADMIN_ENABLED='enabled';f.env.SITE_HOST_BINDINGS=JSON.stringify({'first.test':'site-default','second.test':'site-second'});
  f.db.exec("INSERT INTO site_domains VALUES ('first.test','site-default','verified','2026-01-01'),('second.test','site-second','verified','2026-01-01'); INSERT INTO site_memberships VALUES ('site-second','user-a','editor','active')");
  const tokenA='v2.'+'A'.repeat(43),tokenB='v2.'+'B'.repeat(43);
  const request=(host,method,token,body)=>new Request('https://'+host+'/api/admin/editor/preferences',{method,headers:{Cookie:'sanci9517_session='+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  for(const [id,host,siteId,token] of [['user-a','first.test','site-default',tokenA],['user-b','second.test','site-second',tokenB]]){
    const hash=await hashTenantSessionToken(token,siteId,request(host,'GET',token));assert.ok(hash);
    f.db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(hash,id,'2999-01-01T00:00:00.000Z');
  }
  const route=(host,siteId,token,method='GET',body)=>editorPreferencesRoute(request(host,method,token,body),f.env,siteId);
  return {...f,route,tokenA,tokenB};
}
test('strict preference route rejects copied and forged tenant-host sessions with real v2 session hashes',async t=>{
  const f=await strictSiteFixture(t),payload=(id,value)=>({ownerUserId:id,canvasAlignment:value,baseRevisions:{canvasAlignment:0}});
  assert.equal((await f.route('first.test','site-default',f.tokenA,'PUT',payload('user-a',alignmentA))).status,200);
  assert.equal((await f.route('second.test','site-second',f.tokenB,'PUT',payload('user-b',alignmentB))).status,200);
  for(const [host,siteId,token] of [['second.test','site-second',f.tokenA],['first.test','site-default',f.tokenB],['forged.test','site-default',f.tokenA],['first.test','site-second',f.tokenA],['second.test','site-second','session-user-a']]){
    assert.equal((await f.route(host,siteId,token)).status,401);
    assert.equal((await f.route(host,siteId,token,'PUT',payload('user-a',defaultAlignment))).status,401);
  }
  assert.deepEqual((await (await f.route('first.test','site-default',f.tokenA)).json()).data.canvasAlignment,alignmentA);
  assert.deepEqual((await (await f.route('second.test','site-second',f.tokenB)).json()).data.canvasAlignment,alignmentB);
});
test('strict preference SQL fence rejects verification withdrawn from host mid-flight',async t=>{
  const f=await strictSiteFixture(t,{beforePreferenceWrite:db=>db.exec("UPDATE site_domains SET status='pending' WHERE hostname='second.test'")});
  const result=await f.route('second.test','site-second',f.tokenB,'PUT',{ownerUserId:'user-b',canvasAlignment:alignmentB,baseRevisions:{canvasAlignment:0}});
  assert.equal(result.status,403);assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_preferences').get().n,0);
});

test('all eighteen preference fields round-trip together, commute independently, and reject partial stale multi-field writes', async t => {
  const f = await fixture(t);
  const oldWorkspace={version:1,appearance:{theme:'ocean'},dock:{},viewport:{device:'tablet',zoom:0.8,widths:{desktop:1440,tablet:900,mobile:390}}};
  const {defaultMotionKeyframes}=await import('../public/editor-v2/core/motion-keyframes.js');
  const firstWrites = {
    paletteFavoriteTypes: ['text'], templateFavoriteIds: ['factory:creator-home'],
    recentTemplateIds: ['saved:same-logical-id'], workspace: oldWorkspace,
    layerTreeByPage: {'same-page-id':['same-node-id']}, canvasAlignment: alignmentA,
    customDevicePresets:[{id:'custom-user-a-device',label:'Creator A phone',width:393,height:852}],
    namedMotionPresets:[{id:'motion-user-a',label:'Creator A motion',timeline:defaultMotionKeyframes()}],
    inspectorFavoritePropertyIds:['size.width'],inspectorRecentPropertyIds:['typography.fontSize'],
    namedPropertyGroupPresets:[{id:'property-type',label:'Címsor',group:'typography',entries:[{id:'typography.fontSize',key:'fontSize',value:'32px'}]}],
    namedStylePresets:[{id:'style-combined',label:'Megjelenés',version:1,entries:[{id:'typography.fontSize',key:'fontSize',value:'32px'},{id:'background.color',key:'backgroundColor',value:'#123456'}]}],
    namedResponsiveStylePresets:[{id:'responsive-style-combined',label:'Reszponzív',version:1,shared:[{id:'background.color',key:'backgroundColor',value:'#123456'}],scopes:[{kind:'desktop',maxWidth:null,entries:[{id:'typography.fontSize',key:'fontSize',value:'32px'}]},{kind:'tablet',maxWidth:900,entries:[{id:'typography.fontSize',key:'fontSize',value:'24px'}]},{kind:'mobile',maxWidth:700,entries:[{id:'typography.fontSize',key:'fontSize',value:'18px'}]}]}],
    namedPresetFavoriteIds:['property-type','style-combined'],namedPresetRecentIds:['responsive-style-combined'],
    namedLayoutPresets:[{id:'layout-combined',label:'Elrendezés',version:1,shared:[{id:'layout.display',key:'display',value:'flex'}],scopes:[{kind:'desktop',maxWidth:null,entries:[{id:'flex.direction',key:'flexDirection',value:'row'}]},{kind:'tablet',maxWidth:900,entries:[{id:'flex.direction',key:'flexDirection',value:'row'}]},{kind:'mobile',maxWidth:700,entries:[{id:'flex.direction',key:'flexDirection',value:'column'}]}]}],
    componentFavoriteRefs:[{siteId:'site-default',componentId:'81000000-0000-4000-8000-000000000001'}],componentRecentRefs:[{siteId:'creator-peer',componentId:'81000000-0000-4000-8000-000000000002'}]
  };
  // Preserve data from both the original account alignment release and the
  // later independent template favorite release; no field may disappear.
  const values = Object.entries(firstWrites);
  const concurrent = await Promise.all(values.map(([field, value]) => f.call('PUT', 'user-a', {[field]: value, baseRevisions:{[field]:0}})));
  assert.deepEqual(concurrent.map(response=>response.status),values.map(()=>200));
  const read = (await (await f.call()).json()).data;
  assert.equal(read.ownerUserId, 'user-a');
  assert.deepEqual(read.revisions, Object.fromEntries(values.map(([field])=>[field,1])));
  for(const [field,value] of values) {
    if(field==='workspace')assert.deepEqual(read.workspace.viewport,value.viewport);
    else assert.deepEqual(read[field],value);
  }
  const rejected = await f.call('PUT','user-a',{canvasAlignment:alignmentB,templateFavoriteIds:['factory:other'],baseRevisions:{canvasAlignment:0,templateFavoriteIds:1}});
  assert.equal(rejected.status,409);
  const conflict=(await rejected.json()).data;
  assert.equal(conflict.ownerUserId,'user-a');
  assert.deepEqual(conflict.revisions,read.revisions);
  assert.deepEqual(conflict.templateFavoriteIds,firstWrites.templateFavoriteIds);
  assert.deepEqual(conflict.canvasAlignment,firstWrites.canvasAlignment);
  const b = await f.call('PUT','user-b',{canvasAlignment:alignmentB,templateFavoriteIds:['saved:same-logical-id'],layerTreeByPage:{'same-page-id':[]},baseRevisions:{canvasAlignment:0,templateFavoriteIds:0,layerTreeByPage:0}});
  assert.equal(b.status,200);
  const other=(await b.json()).data;
  assert.equal(other.ownerUserId,'user-b');
  assert.deepEqual(other.canvasAlignment,alignmentB);assert.deepEqual(other.templateFavoriteIds,['saved:same-logical-id']);
  assert.deepEqual(other.layerTreeByPage,{'same-page-id':[]});
  assert.deepEqual((await (await f.call()).json()).data.canvasAlignment,alignmentA);
  assert.deepEqual((await (await f.call()).json()).data.layerTreeByPage,firstWrites.layerTreeByPage);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_revisions').get().n,0);
});

test('workspace replacement clears old optional viewport widths/dock metadata and keeps all independently revised atomics', async t => {
  const f=await fixture(t);
  const workspace={version:1,appearance:{theme:'aurora'},dock:{},viewport:{device:'desktop',zoom:1,widths:{desktop:1440,tablet:850,mobile:390}}};
  const initial=await f.call('PUT','user-a',{workspace,canvasAlignment:alignmentA,templateFavoriteIds:['factory:creator-home'],baseRevisions:{workspace:0,canvasAlignment:0,templateFavoriteIds:0}});
  assert.equal(initial.status,200);
  const row=f.db.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').get('user-a');
  const stored=JSON.parse(row.preferences_json);
  stored.workspace.appearance.legacyUnknown='should disappear';
  stored.workspace.viewport.legacyUnknown='should disappear';
  f.db.prepare('UPDATE editor_preferences SET preferences_json=? WHERE user_id=?').run(JSON.stringify(stored),'user-a');
  const replacement={version:1,appearance:{theme:'ocean'},dock:{},viewport:{device:'mobile',zoom:0.75}};
  const response=await f.call('PUT','user-a',{workspace:replacement,baseRevisions:{workspace:1}});
  assert.equal(response.status,200);
  const raw=JSON.parse(f.db.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').get('user-a').preferences_json);
  assert.deepEqual(raw.workspace.viewport,replacement.viewport);
  assert.equal(raw.workspace.appearance.legacyUnknown,undefined);
  assert.equal(raw.revisions.workspace,2);
  assert.equal(raw.revisions.canvasAlignment,1);
  assert.equal(raw.revisions.templateFavoriteIds,1);
  assert.deepEqual(raw.templateFavoriteIds,['factory:creator-home']);
  assert.deepEqual(raw.canvasAlignment,alignmentA);
});

test('read fence does not return preference data after membership revocation at final lookup', async t=>{
  const f=await fixture(t,{beforePreferenceRead:db=>db.exec("UPDATE site_memberships SET role='viewer' WHERE user_id='user-a' AND site_id='site-default'")});
  f.db.prepare('INSERT INTO editor_preferences(user_id,preferences_json) VALUES (?,?)').run('user-a',JSON.stringify({version:1,canvasAlignment:alignmentA,templateFavoriteIds:['saved:private'],revisions:{canvasAlignment:1,templateFavoriteIds:1}}));
  const response=await f.call();
  assert.equal(response.status,403);
  const body=await response.json();
  assert.equal(Object.hasOwn(body,'data'),false);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_preferences').get().n,1);
});

test('preference write rejects the last safe revision rather than producing an unsafe successor',async t=>{
  const f=await fixture(t);
  const response=await f.call('PUT','user-a',{canvasAlignment:alignmentA,baseRevisions:{canvasAlignment:Number.MAX_SAFE_INTEGER}});
  assert.equal(response.status,428);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_preferences').get().n,0);
});


test('named motion presets are private per account, strict data-only and revision fenced',async t=>{
 const f=await fixture(t);const {defaultMotionKeyframes}=await import('../public/editor-v2/core/motion-keyframes.js');
 const a=[{id:'motion-a',label:'Saját animáció',timeline:defaultMotionKeyframes()}];
 const save=(userId,namedMotionPresets,revision)=>f.call('PUT',userId,{namedMotionPresets,baseRevisions:{namedMotionPresets:revision}});
 const first=await save('user-a',a,0);assert.equal(first.status,200);const data=(await first.json()).data;assert.deepEqual(data.namedMotionPresets,a);assert.equal(data.revisions.namedMotionPresets,1);
 assert.deepEqual((await (await f.call('GET','user-b')).json()).data.namedMotionPresets,[]);
 assert.equal((await save('user-a',[],0)).status,409);
 const before=f.db.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').get('user-a').preferences_json;
 const invalid=[[{...a[0],nodeId:'foreign'}],[{...a[0],timeline:{...a[0].timeline,script:'alert(1)'}}],[{...a[0],label:'bad\nname'}],[a[0],{...a[0],id:'motion-b',label:'SAJÁT ANIMÁCIÓ'}],Array.from({length:9},(_,i)=>({id:`motion-${i}`,label:`Preset ${i}`,timeline:defaultMotionKeyframes()}))];
 for(const row of invalid){const r=await save('user-a',row,1);assert.equal(r.status,400,JSON.stringify(row));assert.equal(f.db.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').get('user-a').preferences_json,before);}
 assert.equal((await save('user-b',[{id:'motion-b',label:'Másik',timeline:defaultMotionKeyframes()}],0)).status,200);
 assert.equal((await save('user-a',[],1)).status,200);assert.deepEqual((await (await f.call('GET','user-a')).json()).data.namedMotionPresets,[]);assert.equal((await (await f.call('GET','user-b')).json()).data.namedMotionPresets[0].label,'Másik');
});

test('Inspector shortcuts are canonical scoped identifiers with independent revision fences', async t => {
  const f = await fixture(t);
  const favorite = 'inspectorFavoritePropertyIds', recent = 'inspectorRecentPropertyIds';
  const put = (field, ids, revision=0, user='user-a') => f.call('PUT', user, {[field]:ids,baseRevisions:{[field]:revision}});
  const get = async (user='user-a') => (await (await f.call('GET',user)).json()).data;
  assert.deepEqual((await get())[favorite], []);
  assert.deepEqual((await get())[recent], []);
  for(const ids of [['size.width','size.width'],['not.a.property'],[{id:'size.width',value:42}], 'size.width'])
    assert.equal((await put(favorite,ids)).status,400);
  assert.equal((await put(favorite,['size.width','typography.fontSize'])).status,200);
  assert.equal((await put(recent,['typography.fontSize','size.width'])).status,200);
  assert.equal((await put(favorite,[],0)).status,409);
  assert.equal((await put(recent,['size.width'],1)).status,200);
  const a=await get();
  assert.deepEqual(a[favorite],['size.width','typography.fontSize']);
  assert.deepEqual(a[recent],['size.width']);
  assert.equal(a.revisions[favorite],1);
  assert.equal(a.revisions[recent],2);
  assert.deepEqual((await get('user-b'))[favorite],[]);
  assert.deepEqual((await get('user-b'))[recent],[]);
  assert.equal((await f.call('PUT','user-b',{ownerUserId:'user-a',[favorite]:['size.width'],baseRevisions:{[favorite]:1}})).status,409);
  assert.equal(f.db.prepare('SELECT count(*) n FROM editor_revisions').get().n,0);
  assert.equal(f.db.prepare('SELECT count(*) n FROM editor_preferences').get().n,1);
});

test('portable named property-group presets use strict typed values and independent account revision fences',async t=>{
 const f=await fixture(t),field='namedPropertyGroupPresets',preset={id:'property-heading',label:'Címsor',group:'typography',entries:[{id:'typography.fontSize',key:'fontSize',value:'32px'},{id:'typography.color',key:'color',value:'#123456'}]};
 const put=(items,rev=0,user='user-a')=>f.call('PUT',user,{[field]:items,baseRevisions:{[field]:rev}});
 const read=async user=>(await (await f.call('GET',user)).json()).data;
 assert.deepEqual((await read('user-a'))[field],[]);
 for(const value of [
  [{...preset,entries:[{id:'typography.fontSize',key:'fontSize',value:'url(/private)'}]}],
  [{...preset,entries:[{id:'typography.fontFamily',key:'fontFamily',value:'media:11111111-1111-4111-8111-111111111111'}]}],
  [{...preset,entries:[{id:'typography.color',key:'color',value:'var(--creator-colors-primary, #000000)'}]}],
  [{...preset,group:'background',entries:[{id:'background.image',key:'backgroundAssetId',value:'11111111-1111-4111-8111-111111111111'}]}],
  [{...preset,entries:[{id:'typography.fontSize',key:'color',value:'32px'}]}],
  [preset,{...preset,id:'property-other',label:'CÍMSOR'}],
  [{...preset,sourcePageId:'private'}]
 ])assert.equal((await put(value)).status,400);
 assert.equal((await put([preset])).status,200);
 assert.equal((await put([],0)).status,409);
 assert.equal((await f.call('PUT','user-a',{inspectorFavoritePropertyIds:['size.width'],baseRevisions:{inspectorFavoritePropertyIds:0}})).status,200);
 const a=await read('user-a');assert.deepEqual(a[field],[preset]);assert.equal(a.revisions[field],1);assert.equal(a.revisions.inspectorFavoritePropertyIds,1);
 assert.deepEqual((await read('user-b'))[field],[]);
 assert.equal((await f.call('PUT','user-b',{ownerUserId:'user-a',[field]:[],baseRevisions:{[field]:1}})).status,409);
 assert.equal((await put([{...preset,label:'Új név'}],1)).status,200);
 assert.equal((await put([],2)).status,200);assert.deepEqual((await read('user-a'))[field],[]);
 assert.equal(f.db.prepare('SELECT count(*) n FROM editor_revisions').get().n,0);
});

test('named whole appearance library is typed, independent of property groups and owner-CAS scoped',async t=>{
 const f=await fixture(t),field='namedStylePresets',preset={id:'style-heading',label:'Saját megjelenés',version:1,entries:[{id:'typography.fontSize',key:'fontSize',value:'32px'},{id:'background.color',key:'backgroundColor',value:'#123456'},{id:'border.width',key:'borderWidth',value:'2px'}]};
 const put=(items,rev=0,user='user-a')=>f.call('PUT',user,{[field]:items,baseRevisions:{[field]:rev}});
 const read=async user=>(await (await f.call('GET',user)).json()).data;
 assert.deepEqual((await read('user-a'))[field],[]);
 for(const entry of [{id:'size.width',key:'width',value:'400px'},{id:'spacing.padding',key:'padding',value:'20px'},{id:'background.image',key:'backgroundAssetId',value:'11111111-1111-4111-8111-111111111111'},{id:'typography.fontFamily',key:'fontFamily',value:'media:11111111-1111-4111-8111-111111111111'},{id:'typography.color',key:'color',value:'var(--creator-colors-primary, #000000)'},{id:'background.gradient',key:'backgroundImage',value:'url(https://example.com/image.jpg)'}])
  assert.equal((await put([{...preset,entries:[entry]}])).status,400);
 for(const invalid of [[{...preset,version:2}],[{...preset,sourcePageId:'private'}],[preset,{...preset,id:'style-second',label:'SAJÁT MEGJELENÉS'}],[{...preset,entries:[...preset.entries,preset.entries[0]]}]])assert.equal((await put(invalid)).status,400);
 assert.equal((await put([preset])).status,200);
 assert.equal((await put([],0)).status,409);
 const group={id:'property-private',label:'Tipó',group:'typography',entries:[preset.entries[0]]};
 assert.equal((await f.call('PUT','user-a',{namedPropertyGroupPresets:[group],baseRevisions:{namedPropertyGroupPresets:0}})).status,200);
 const a=await read('user-a');assert.deepEqual(a[field],[preset]);assert.deepEqual(a.namedPropertyGroupPresets,[group]);assert.equal(a.revisions[field],1);assert.equal(a.revisions.namedPropertyGroupPresets,1);
 assert.deepEqual((await read('user-b'))[field],[]);
 assert.equal((await f.call('PUT','user-b',{ownerUserId:'user-a',[field]:[],baseRevisions:{[field]:1}})).status,409);
 assert.equal((await put([{...preset,label:'Új név'}],1)).status,200);
 assert.equal((await put([],2)).status,200);assert.deepEqual((await read('user-a')).namedPropertyGroupPresets,[group]);assert.equal(f.db.prepare('SELECT count(*) n FROM editor_revisions').get().n,0);
});

test('named responsive style library is independent, exact typed scope signature, own account CAS',async t=>{
 const f=await fixture(t),field='namedResponsiveStylePresets',preset={id:'responsive-style-heading',label:'Saját responsive',version:1,shared:[{id:'background.color',key:'backgroundColor',value:'#123456'}],scopes:[{kind:'desktop',maxWidth:null,entries:[{id:'typography.fontSize',key:'fontSize',value:'32px'}]},{kind:'tablet',maxWidth:900,entries:[{id:'typography.fontSize',key:'fontSize',value:'24px'}]},{kind:'mobile',maxWidth:700,entries:[{id:'typography.fontSize',key:'fontSize',value:'18px'}]}]};
 const put=(items,rev=0,user='user-a')=>f.call('PUT',user,{[field]:items,baseRevisions:{[field]:rev}}),read=async user=>(await (await f.call('GET',user)).json()).data;
 assert.deepEqual((await read('user-a'))[field],[]);
 for(const invalid of [{...preset,sourcePageId:'private'},{...preset,shared:[{id:'size.width',key:'width',value:'300px'}]},{...preset,scopes:[...preset.scopes,{kind:'custom',maxWidth:480,id:'bp_81000000-0000-4000-8000-000000000001',entries:[]}]},{...preset,scopes:preset.scopes.map(s=>s.kind==='mobile'?{...s,maxWidth:901}:s)}])assert.equal((await put([invalid])).status,400);
 assert.equal((await put([preset])).status,200);assert.equal((await put([],0)).status,409);
 const style={id:'style-other',label:'Megjelenés',version:1,entries:[preset.shared[0]]};
 assert.equal((await f.call('PUT','user-a',{namedStylePresets:[style],baseRevisions:{namedStylePresets:0}})).status,200);
 const a=await read('user-a');assert.deepEqual(a[field],[preset]);assert.deepEqual(a.namedStylePresets,[style]);assert.equal(a.revisions[field],1);assert.equal(a.revisions.namedStylePresets,1);
 assert.deepEqual((await read('user-b'))[field],[]);assert.equal((await f.call('PUT','user-b',{ownerUserId:'user-a',[field]:[],baseRevisions:{[field]:1}})).status,409);
 assert.equal(f.db.prepare('SELECT count(*) n FROM editor_revisions').get().n,0);
});

test('named preset shortcut IDs are private typed lookup-only independent preference fields',async t=>{
 const f=await fixture(t),favorite='namedPresetFavoriteIds',recent='namedPresetRecentIds';
 const put=(field,items,rev=0,user='user-a')=>f.call('PUT',user,{[field]:items,baseRevisions:{[field]:rev}}),read=async user=>(await (await f.call('GET',user)).json()).data;
 for(const invalid of [['node-private'],['https://example.com'],['style-valid','style-valid'],[{id:'style-valid'}],Array.from({length:33},(_,i)=>'style-'+i)])assert.equal((await put(favorite,invalid)).status,400);
 assert.equal((await put(recent,Array.from({length:13},(_,i)=>'style-'+i))).status,400);
 assert.equal((await put(favorite,['property-one','style-two','responsive-style-three'])).status,200);assert.equal((await put(recent,['responsive-style-three'])).status,200);
 assert.equal((await put(favorite,[],0)).status,409);
 const a=await read('user-a');assert.deepEqual(a[favorite],['property-one','style-two','responsive-style-three']);assert.deepEqual(a[recent],['responsive-style-three']);assert.equal(a.revisions[favorite],1);assert.equal(a.revisions[recent],1);
 const b=await read('user-b');assert.deepEqual(b[favorite],[]);assert.deepEqual(b[recent],[]);
 assert.equal((await f.call('PUT','user-b',{ownerUserId:'user-a',[favorite]:[],baseRevisions:{[favorite]:1}})).status,409);
 assert.equal(f.db.prepare('SELECT count(*) n FROM editor_revisions').get().n,0);
});

test('private named layout recipes only accept typed container scope values, own CAS and independent shortcuts',async t=>{
 const f=await fixture(t),field='namedLayoutPresets',preset={id:'layout-own',label:'Saját rács',version:1,shared:[{id:'layout.display',key:'display',value:'grid'}],scopes:[{kind:'desktop',maxWidth:null,entries:[{id:'grid.columns',key:'gridTemplateColumns',value:'repeat(3, minmax(0, 1fr))'}]},{kind:'tablet',maxWidth:900,entries:[{id:'grid.columns',key:'gridTemplateColumns',value:'repeat(2, minmax(0, 1fr))'}]},{kind:'mobile',maxWidth:700,entries:[{id:'grid.columns',key:'gridTemplateColumns',value:'1fr'}]}]};
 const put=(items,rev=0,user='user-a')=>f.call('PUT',user,{[field]:items,baseRevisions:{[field]:rev}}),read=async user=>(await (await f.call('GET',user)).json()).data;
 assert.deepEqual((await read('user-a'))[field],[]);
 for(const invalid of [{...preset,sourcePageId:'private'},{...preset,shared:[{id:'layout.display',key:'display',value:'none'}]},{...preset,shared:[...preset.shared,{id:'size.width',key:'width',value:'400px'}]},{...preset,shared:[...preset.shared,{id:'grid.column',key:'gridColumn',value:'2'}]},{...preset,scopes:preset.scopes.map(s=>s.kind==='mobile'?{...s,entries:[{id:'flex.direction',key:'flexDirection',value:'column'}]}:s)}])assert.equal((await put([invalid])).status,400);
 assert.equal((await put([preset])).status,200);assert.equal((await put([],0)).status,409);
 assert.equal((await f.call('PUT','user-a',{namedPresetFavoriteIds:['layout-own'],baseRevisions:{namedPresetFavoriteIds:0}})).status,200);
 const a=await read('user-a');assert.deepEqual(a[field],[preset]);assert.deepEqual(a.namedPresetFavoriteIds,['layout-own']);assert.equal(a.revisions[field],1);assert.equal(a.revisions.namedPresetFavoriteIds,1);
 assert.deepEqual((await read('user-b'))[field],[]);assert.equal((await f.call('PUT','user-b',{ownerUserId:'user-a',[field]:[],baseRevisions:{[field]:1}})).status,409);
 assert.equal(f.db.prepare('SELECT count(*) n FROM editor_revisions').get().n,0);
});

test('component favorite and recent references are private typed separate CAS fields, with no site/model mutation',async t=>{
 const f=await fixture(t),favorite='componentFavoriteRefs',recent='componentRecentRefs',id='81000000-0000-4000-8000-000000000001',a={siteId:'site-default',componentId:id},b={siteId:'creator-peer',componentId:id};
 const get=async(user='user-a')=>(await (await f.call('GET',user)).json()).data;
 for(const invalid of [[{...a,name:'private name'}],[{...a,siteId:'https://example.com'}],[{...a,componentId:'bad'}],[a,{...a,componentId:id.toUpperCase()}],Array.from({length:33},(_,i)=>({siteId:'s'+i,componentId:id}))])assert.equal((await f.call('PUT','user-a',{[favorite]:invalid,baseRevisions:{[favorite]:0}})).status,400);
 assert.equal((await f.call('PUT','user-a',{[favorite]:[a,b],baseRevisions:{[favorite]:0}})).status,200);
 assert.equal((await f.call('PUT','user-a',{[recent]:[b,a],baseRevisions:{[recent]:0}})).status,200);
 assert.equal((await f.call('PUT','user-a',{[favorite]:[],baseRevisions:{[favorite]:0}})).status,409);
 const own=await get();assert.deepEqual(own[favorite],[a,b]);assert.deepEqual(own[recent],[b,a]);assert.equal(own.revisions[favorite],1);assert.equal(own.revisions[recent],1);
 assert.deepEqual((await get('user-b'))[favorite],[]);assert.deepEqual((await get('user-b'))[recent],[]);
 assert.equal((await f.call('PUT','user-b',{ownerUserId:'user-a',[favorite]:[],baseRevisions:{[favorite]:1}})).status,409);
 assert.equal(f.db.prepare('SELECT count(*) n FROM editor_revisions').get().n,0);
});
