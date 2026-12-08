import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { editorPreferencesRoute } from '../src/routes/admin/editor-preferences.ts';
import { hashSessionToken } from '../src/core/auth/session.ts';

async function fixture(t, { barrierConcurrentPreferenceReads = false } = {}) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);
    CREATE TABLE sites(id TEXT PRIMARY KEY,slug TEXT,name TEXT,status TEXT);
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
  const env = {
    SITE_MEMBERSHIP_ENFORCEMENT: 'enabled',
    DB: {
      prepare(sql) {
        const statement = db.prepare(sql.replace(/\?\d+/gu, '?'));
        let values = [];
        return {
          bind(...args) { values = args; return this; },
          async first() {
            const row = statement.get(...values) ?? null;
            if (barrierConcurrentPreferenceReads && sql.includes('SELECT preferences_json FROM editor_preferences') && preferenceReadCount < 2) {
              preferenceReadCount += 1;
              if (preferenceReadCount === 2) releasePreferenceReads();
              await preferenceReadBarrier;
            }
            return row;
          },
          async run() { return { meta: { changes: Number(statement.run(...values).changes) } }; }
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
  assert.deepEqual((await (await f.call('GET')).json()).data.revisions, { paletteFavoriteTypes: 0, templateFavoriteIds: 0, recentTemplateIds: 0, workspace: 0, layerTreeByPage: 0 });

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
      version: 2, layout: 'custom', theme: 'aurora', density: 'compact', accent: '#8fa7ff',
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
    layout: 'canvas', theme: 'aurora', density: 'comfortable', accent: '#5b8cff', dockOrder: 'left-canvas-right',
    panelMode: 'separate', panelSide: 'right', floatingPosition: { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } }
  });
  assert.deepEqual(stored.paletteFavoriteTypes, ['heading', 'text']);
  assert.deepEqual(stored.revisions, { paletteFavoriteTypes: 1, templateFavoriteIds: 0, recentTemplateIds: 0, workspace: 1, layerTreeByPage: 0 });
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
  assert.deepEqual(body.revisions, { paletteFavoriteTypes: 0, templateFavoriteIds: 1, recentTemplateIds: 1, workspace: 0, layerTreeByPage: 0 });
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
    revisions: { paletteFavoriteTypes: 1, templateFavoriteIds: 0, recentTemplateIds: 0, workspace: 0, layerTreeByPage: 0 },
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
