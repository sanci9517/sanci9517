import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/index.ts';
import { hashSessionToken } from '../src/core/auth/session.ts';
import { resolvePublishedPageRedirect } from '../src/core/page-redirects.ts';
import { publicPagesRoute } from '../src/routes/public/pages.ts';
import { normalizeEditorDocument } from '../src/core/page-model.ts';
import { publicNavigationRoute } from '../src/routes/public/navigation.ts';
import { sitemapRoute } from '../src/routes/public/seo.ts';
import { SANCI_BRAND_PATHS } from '../src/routes/public/sanci-brand.ts';

// The route is exercised under Node here; the extractor's platform HTML parser
// is separately covered in workerd by web013-html-anchor-extractor.test.js.
if (typeof globalThis.HTMLRewriter === 'undefined') {
  globalThis.HTMLRewriter = class TestHTMLRewriter {
    handlers = new Map();
    on(selector, handler) { this.handlers.set(selector, handler); return this; }
    transform(response) {
      const handler = this.handlers.get('a[href]');
      const body = new ReadableStream({
        async start(controller) {
          const html = await response.text();
          const markup = html
            .replace(/<!--[\s\S]*?-->/g, '')
            .replace(/<(script|style|textarea|title)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
          const anchors = /<a\b[^>]*?\s+href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
          let match;
          while (handler && (match = anchors.exec(markup)) !== null) {
            const href = match[1] ?? match[2] ?? match[3];
            handler.element({ getAttribute(name) { return name === 'href' ? href : null; } });
          }
          controller.enqueue(new TextEncoder().encode(html));
          controller.close();
        },
      });
      return new Response(body);
    }
  };
}

const origin = 'https://example.test';
const shell = readFileSync(new URL('../public/visual-page.html', import.meta.url), 'utf8');
const document = (id, nodes = {}) => JSON.stringify({
  type: 'sanci-page-document', schemaVersion: 1, activePageId: id,
  pages: { [id]: { id, rootId: 'root', nodes: { root: { id: 'root', type: 'root', children: Object.keys(nodes), props: {} }, ...nodes } } }
});

async function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
    INSERT INTO sites VALUES ('site-default','Sanci9517','active'),('other-site','Other site','active');
    CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
    INSERT INTO site_domains VALUES ('example.test','site-default','verified','2026-10-17'),('other.example.test','other-site','verified','2026-10-17');
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);
    CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT,slug TEXT,title TEXT,description TEXT,
      content_json TEXT,published_content_json TEXT,is_published INTEGER,published_slug TEXT,
      published_title TEXT,published_description TEXT,sort_order INTEGER,updated_at TEXT,published_at TEXT,archived_at TEXT);
    CREATE TABLE site_navigation(site_id TEXT PRIMARY KEY,published_json TEXT);
    CREATE TABLE page_slug_redirects(site_id TEXT,from_slug TEXT,page_id TEXT);
  `);
  for (const role of ['editor', 'viewer']) {
    db.prepare('INSERT INTO users VALUES (?,?,?,?,1)').run(role, `${role}@example.test`, role, role);
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(await hashSessionToken(role), role, '2999-01-01');
  }
  const richText = '<a href="/p/new?from=page&amp;source=web">Current</a>' +
    '<a href="/p/old">Old alias</a><a class="cta" href="/p/missing">Broken</a>' +
    '<a href="&#47;p&#47;missing-numeric">Numeric-reference broken</a>' +
    '<a href="&#47;p/missing-decimal-no-semicolon">Decimal reference without semicolon</a>' +
    '<a href="&#x2F;p&#x2F;missing-hex">Hex-reference broken</a>' +
    '<a href="&#x2Fp/missing-hex-no-semicolon">Hex reference without semicolon</a>' +
    '<a href="&#X2F;p&#X2F;missing-uppercase-hex">Uppercase hex-reference broken</a>' +
    '<a href="&sol;p&sol;missing-named">Named-reference broken</a>' +
    '<a href="/p/new&quest;source=entity">Named query-reference internal</a>' +
    '<a href="/p/new&num;entity-fragment">Named fragment-reference internal</a>' +
    '<a href="/p/source&sol;&period;&period;&sol;new">Named dot-segment path resolves to a published page</a>' +
    '<a href="/p/source&sol;&percnt;2e&percnt;2e&sol;new">Named percent-encoded dot-segment resolves to a published page</a>' +
    '<a href="/p/source&bsol;..&bsol;new">Named backslash path resolves to a published page</a>' +
    '<a href="https&colon;//example.test/p/new">Named same-origin scheme delimiter resolves to a published page</a>' +
    '<a href="/p/new&AMP;quest;literal-path">Case-insensitive ampersand reference</a>' +
    '<a href="&SOL;p&SOL;missing-wrong-case">Unrecognized named reference</a>' +
    '<a href="&#0;://example.test/p/invalid-null">Invalid-null reference</a>' +
    '<a href="&#xD800;/p/invalid-surrogate">Invalid-surrogate reference</a>' +
    '<a href="&#x110000;://example.test/p/invalid-out-of-range">Invalid-out-of-range reference</a>' +
    '<a href="&#999999999999999999999;://example.test/p/invalid-unsafe-integer">Invalid-unsafe-integer reference</a>' +
    '<a data-href="/p/ghost">No real link</a>' +
    '<!-- <a href="/p/comment-only">not a rendered link</a> -->' +
    '<script>const fakeAnchor = "<a href=/p/script-only>";</script>';
  const structuredRichText = { type: 'richtext-document', schemaVersion: 1, blocks: [
    { type: 'paragraph', children: [
      { type: 'text', text: 'Current', marks: [], link: { href: 'https://example.test/p/new?from=richtext' } },
      { type: 'text', text: 'Missing', marks: [], link: { href: '/p/missing-rich' } },
      { type: 'text', text: 'Missing absolute', marks: [], link: { href: 'https://example.test/p/missing-absolute' } },
      { type: 'text', text: 'Foreign', marks: [], link: { href: 'https://other.example.test/p/foreign' } },
      { type: 'text', text: 'Protocol relative foreign', marks: [], link: { href: '//other.example.test/p/protocol-relative' } },
      { type: 'text', text: 'Credentials', marks: [], link: { href: 'https://user:pass@example.test/p/credential-trap' } },
      { type: 'text', text: 'Scheme downgrade', marks: [], link: { href: 'http://example.test/p/downgrade' } },
      { type: 'text', text: 'Script scheme', marks: [], link: { href: 'javascript:alert(1)' } }
    ] },
    { type: 'bulleted-list', items: [[
      { type: 'text', text: 'Old', marks: [], link: { href: '/p/old' } }
    ]] },
    { type: 'table', rows: [{cells:[{header:true,children:[{type:'text',text:'Reference',marks:[]}]},{header:false,children:[{type:'text',text:'Missing table link',marks:[],link:{href:'/p/missing-table'}}]}]}] }
  ] };
  let homePublished = document('home', {
    content: { id: 'content', props: { html: richText, url: 'https://example.test/p/foreign' } },
    structured: { id: 'structured', type: 'richtext', props: { richText: structuredRichText } }
  });
  const homePublishedDocument=JSON.parse(homePublished);
  homePublishedDocument.pages.home.metadata={title:'Live & <Now>',description:'Published "safe" & useful',canonical:'',openGraph:{title:'Megosztás & <barátok>',description:'Nézd meg & oszd tovább'}};
  homePublished=JSON.stringify(homePublishedDocument);
  const homeDraft = document('home', { content: { id: 'content', props: { href: '/p/draft-secret' } } });
  const rows = [
    ['home', 'site-default', 'youtube-draft', 'Draft secret', 'Draft description', homeDraft, homePublished, 1, 'youtube', 'Live & <Now>', 'Published "safe" & useful', null],
    ['target', 'site-default', 'new', 'New', 'New description', document('target'), document('target'), 1, 'new', 'New', 'New description', null],
    ['draft', 'site-default', 'draft-only', 'Draft', 'Draft', document('draft'), null, 0, null, null, null, null],
    ['archived', 'site-default', 'archived', 'Archived', 'Archived', document('archived'), document('archived'), 1, 'archived', 'Archived', 'Archived', '2026-10-01'],
    ['foreign', 'other-site', 'foreign', 'Foreign', 'Foreign', document('foreign'), document('foreign'), 1, 'foreign', 'Foreign', 'Foreign', null],
    ['overlap', 'other-site', 'youtube', 'Other YouTube', 'Other', document('overlap'), document('overlap'), 1, 'youtube', 'Other YouTube', 'Other', null]
  ];
  const insert = db.prepare(`INSERT INTO pages(id,site_id,slug,title,description,content_json,published_content_json,
    is_published,published_slug,published_title,published_description,archived_at,sort_order,updated_at,published_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0,'2026-10-17','2026-10-17')`);
  for (const row of rows) insert.run(...row);
  db.prepare('INSERT INTO page_slug_redirects VALUES (?,?,?)').run('site-default', 'old', 'target');
  db.prepare('INSERT INTO page_slug_redirects VALUES (?,?,?)').run('other-site', 'foreign-old', 'foreign');
  db.prepare('INSERT INTO site_navigation VALUES (?,?)').run('site-default', JSON.stringify({ schemaVersion: 1, items: [
    { id: 'good', type: 'page', pageId: 'home', label: 'Home' },
    { id: 'gone', type: 'page', pageId: 'absent', label: 'Gone' },
    { id: 'other', type: 'page', pageId: 'foreign', label: 'Foreign' },
    { id: 'hidden', type: 'page', pageId: 'draft', label: 'Draft' },
    { id: 'archive', type: 'page', pageId: 'archived', label: 'Archive' },
    { id: 'old-url', type: 'external', url: 'https://example.test/p/old', label: 'Old URL' },
    { id: 'foreign-url', type: 'external', url: 'https://example.test/p/foreign-old', label: 'Foreign alias' },
    { id: 'outside', type: 'external', url: 'https://other.example.test/p/ghost', label: 'Other site' }
  ] }));
  const env = {
    SITE_HOST_BINDINGS: JSON.stringify({ 'example.test': 'site-default', 'other.example.test': 'other-site' }),
    DB: { prepare(sql) {
      const statement = db.prepare(sql.replace(/\?\d+/g, '?'));
      let values = [];
      return { bind(...args) { values = args; return this; },
        async first() { return statement.get(...values) ?? null; },
        async all() { return { results: statement.all(...values) }; } };
    } },
    ASSETS: { async fetch() { return new Response(shell, { headers: { 'Content-Type': 'text/html' } }); } }
  };
  const fetch = (path, role) => worker.fetch(new Request(origin + path, {
    headers: role ? { Cookie: `sanci9517_session=${role}` } : {}
  }), env, {});
  return { db, env, fetch };
}

test('published HTML exposes only published SEO metadata, escaped for HTML', async t => {
  const { fetch } = await fixture(t);
  const response = await fetch('/p/youtube?source=test');
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /<title>Live &amp; &lt;Now&gt;<\/title>/);
  assert.match(html, /<meta name="description" content="Published &quot;safe&quot; &amp; useful">/);
  assert.match(html, /<link rel="canonical" href="https:\/\/example\.test\/p\/youtube">/);
  assert.doesNotMatch(html, /<meta property="og:title" content="Live &amp; &lt;Now&gt;">/);
  assert.match(html, /<meta property="og:title" content="Megosztás &amp; &lt;barátok&gt;">/);
  assert.match(html, /<meta property="og:description" content="Nézd meg &amp; oszd tovább">/);
  assert.match(html, /<meta property="og:url" content="https:\/\/example\.test\/p\/youtube">/);
  assert.doesNotMatch(html, /Draft secret|youtube-draft|source=test/);
});

test('legacy Admin and Editor HTML entrypoints fail closed before the asset binding', async t => {
  const { env, fetch } = await fixture(t);
  const assetRequests = [];
  env.ASSETS.fetch = async request => {
    assetRequests.push(new URL(request.url).pathname);
    return new Response(shell, { headers: { 'Content-Type': 'text/html' } });
  };
  const retired = [
    '/admin-media', '/admin-schedule', '/admin-design', '/admin-login', '/admin-home',
    '/admin-media.html', '/admin-schedule.html', '/admin-design.html', '/admin-login.html', '/admin-home.html',
    '/admin.html', '/admin/home', '/editor-v2', '/editor-v2/index.html'
  ];
  for (const path of retired) {
    const response = await fetch(path);
    assert.equal(response.status, 410, `${path} must not expose a backing asset`);
    assert.equal(await response.text(), 'Gone');
  }
  assert.deepEqual(assetRequests, [], 'retired aliases must be denied before ASSETS.fetch');
});

test('preview and error HTML are noindex without canonical or social URL', async t => {
  const { fetch } = await fixture(t);
  const preview = await fetch('/p/youtube-draft?preview=1', 'editor');
  const previewHtml = await preview.text();
  assert.equal(preview.status, 200);
  assert.match(previewHtml, /<title>Draft secret<\/title>/);
  assert.match(previewHtml, /<meta name="robots" content="noindex,nofollow">/);
  assert.doesNotMatch(previewHtml, /rel="canonical"|property="og:url"/);
  assert.equal(preview.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  for (const path of ['/p/youtube-draft?preview=1', '/p/missing']) {
    const response = await fetch(path);
    const html = await response.text();
    assert.equal(response.status, path.includes('preview') ? 401 : 404);
    assert.match(html, /noindex,nofollow/);
    assert.doesNotMatch(html, /rel="canonical"|property="og:url"/);
    assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  }
});

test('old published URLs redirect once; sitemap and robots exclude draft, archive and foreign pages', async t => {
  const { fetch } = await fixture(t);
  const redirect = await fetch('/p/old?ref=bookmark');
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.get('Location'), '/p/new?ref=bookmark');
  assert.equal((await fetch('/p/foreign-old')).status, 404, 'another site’s alias must never redirect here');
  const sitemap = await fetch('/sitemap.xml');
  const xml = await sitemap.text();
  assert.equal(sitemap.status, 200);
  assert.match(xml, /https:\/\/example\.test\/p\/youtube/);
  assert.match(xml, /https:\/\/example\.test\/p\/new/);
  assert.doesNotMatch(xml, /draft-only|archived|foreign|\/p\/old/);
  const robots = await fetch('/robots.txt');
  assert.match(await robots.text(), /Disallow: \/admin\nDisallow: \/api\/\nSitemap: https:\/\/example\.test\/sitemap\.xml/);
});

test('platform sitemap lists only current published Creator URLs', async t => {
  const {db,env}=await fixture(t);
  db.exec(`
    ALTER TABLE sites ADD COLUMN slug TEXT;
    ALTER TABLE pages ADD COLUMN published_revision_id TEXT;
    CREATE TABLE editor_revisions(id TEXT PRIMARY KEY,page_id TEXT);
    CREATE TABLE audit_log(entity_id TEXT,action TEXT);
    INSERT INTO sites VALUES ('creator_own','Studio','active','studio'),('creator_inactive','Offline','inactive','offline'),('creator_unregistered','Other','active','unregistered');
    INSERT INTO audit_log VALUES ('creator_own','creator.register'),('creator_inactive','creator.register');
  `);
  const add=(id,site,slug,published,archived,revision)=>{
    db.prepare(`INSERT INTO pages(id,site_id,slug,published_slug,is_published,archived_at,published_content_json,published_revision_id)
      VALUES (?,?,?, ?,?,?,?,?)`).run(id,site,'private-draft-name',slug,published,archived,published?'{}':null,revision);
    if(revision)db.prepare('INSERT INTO editor_revisions VALUES (?,?)').run(revision,id);
  };
  add('own-home','creator_own','kezdolap',1,null,'rev-home');
  add('own-live','creator_own','kapcsolat',1,null,'rev-live');
  add('own-draft','creator_own','never-public',0,null,null);
  add('own-archived','creator_own','archived-creator',1,'2026-10-01','rev-archive');
  add('own-unbound','creator_own','unbound-creator',1,null,null);
  add('offline-home','creator_inactive','kezdolap',1,null,'rev-offline');
  add('unregistered-home','creator_unregistered','kezdolap',1,null,'rev-unregistered');
  const creatorEnv={...env,CREATOR_SIGNUP_ORIGIN:origin};
  const response=await sitemapRoute(new Request(origin+'/sitemap.xml'),creatorEnv);
  assert.equal(response.status,200);
  const xml=await response.text();
  assert.ok(xml.includes('<loc>'+origin+'/studio</loc>'));
  assert.ok(xml.includes('<loc>'+origin+'/studio/kapcsolat</loc>'));
  assert.doesNotMatch(xml,/private-draft-name|never-public|archived-creator|unbound-creator|studio\/kezdolap|\/offline|\/unregistered/);
  const otherHost=await sitemapRoute(new Request('https://other.example.test/sitemap.xml'),creatorEnv,'other-site');
  assert.doesNotMatch(await otherHost.text(),/\/studio/);
});

test('sitemap includes published pages beyond the former 1000-page cutoff', async t => {
  const { db, fetch } = await fixture(t);
  const insert = db.prepare(`INSERT INTO pages(id,site_id,slug,title,description,content_json,published_content_json,
    is_published,published_slug,published_title,published_description,archived_at,sort_order,updated_at,published_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0,'2026-10-17','2026-10-17')`);
  for (let i = 0; i < 1001; i++) {
    const slug = `extra-${String(i).padStart(4, '0')}`;
    insert.run(slug, 'site-default', slug, slug, '', '{}', '{}', 1, slug, slug, '', null);
  }
  const response = await fetch('/sitemap.xml');
  const xml = await response.text();
  assert.equal(response.status, 200);
  assert.match(xml, /\/p\/extra-0000<\/loc>/);
  assert.match(xml, /\/p\/extra-1000<\/loc>/);
  const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => new URL(match[1]).pathname);
  assert.equal(locs.filter(path => path.startsWith('/p/')).length, 1003, 'all D1-published routes including the second batch survive');
  assert.equal(locs.filter(path => path === '/').length, 1, 'root is listed exactly once');
  assert.deepEqual(locs.filter(path => !path.startsWith('/p/')).sort(), [...SANCI_BRAND_PATHS].sort(), 'exact canonical static routes are indexed separately');
  for (const path of ['/twitch/', '/adasrend/', '/shop/aszi-pluss/']) assert.ok(locs.includes(path), path);
  for (const path of ['/tervezoi/', '/integraciok/', '/shop/probakosar/', '/videok/']) assert.ok(!locs.includes(path), path);
});

test('public URL services keep explicit site identities separate', async t => {
  const { db, env, fetch } = await fixture(t);
  assert.equal((await fetch('/p/foreign')).status, 404);
  assert.equal(await resolvePublishedPageRedirect(env, 'foreign-old'), null);
  assert.equal(await resolvePublishedPageRedirect(env, 'foreign-old', 'other-site'), 'foreign');
  const foreignPage = await publicPagesRoute(new Request(origin + '/api/public/pages?slug=foreign'), env, 'other-site');
  assert.equal(foreignPage.status, 200);
  assert.equal((await foreignPage.json()).data.title, 'Foreign');
  const foreignSitemap = await sitemapRoute(new Request(origin + '/sitemap.xml'), env, 'other-site');
  const xml = await foreignSitemap.text();
  assert.match(xml, /\/p\/foreign<\/loc>/);
  assert.doesNotMatch(xml, /\/p\/new/);
  assert.doesNotMatch(xml, /\/shop\/aszi-pluss\//);
  db.prepare('INSERT INTO site_navigation VALUES (?,?)').run('other-site', JSON.stringify({ schemaVersion: 1, items: [
    { id: 'foreign-nav', type: 'page', pageId: 'foreign', label: 'Foreign', children: [] }
  ] }));
  const navigation = await publicNavigationRoute(env, 'other-site');
  assert.equal((await navigation.json()).data.items[0].href, '/p/foreign');
});

test('public Editor page delivery rejects oversized canonical and legacy trees before returning content', async t => {
  const { db, env } = await fixture(t);
  const canonical = JSON.parse(document('target'));
  canonical.pages.target.nodes.root.children = Array(100_000).fill('root');
  const serialized = JSON.stringify(canonical);
  db.prepare("UPDATE pages SET content_json=?,published_content_json=? WHERE id='target'").run(serialized, serialized);

  const published = await publicPagesRoute(new Request(origin + '/api/public/pages?slug=new'), env, 'site-default');
  assert.equal(published.status, 409);
  assert.equal((await published.json()).error.code, 'PAGE_NOT_CANONICAL');
  const publishedList = await publicPagesRoute(new Request(origin + '/api/public/pages'), env, 'site-default');
  assert.equal((await publishedList.json()).data.some(page => page.id === 'target'), false,
    'public list omits malformed Page Models instead of handing their child arrays to the renderer');

  const preview = await publicPagesRoute(new Request(origin + '/api/public/pages?slug=new&preview=1', {
    headers: { Cookie: 'sanci9517_session=editor' }
  }), env, 'site-default');
  assert.equal(preview.status, 409);
  assert.equal((await preview.json()).error.code, 'PAGE_NOT_CANONICAL');

  const legacy = { type: 'sanci-document', pages: [{ id: 'target', root: { children: Array(1000).fill({ type: 'text' }) } }] };
  assert.equal(normalizeEditorDocument(legacy, 'target'), null,
    'oversized legacy child arrays are rejected before recursive conversion');
});

test('shared Page Model normalization enforces the public hierarchy depth limit on canonical and legacy content', () => {
  const canonicalAtLimit = JSON.parse(document('target'));
  let canonicalParent = canonicalAtLimit.pages.target.nodes.root;
  for (let index = 1; index <= 128; index++) {
    const id = `node-${index}`;
    canonicalParent.children = [id];
    canonicalAtLimit.pages.target.nodes[id] = { id, type: 'section', children: [], props: {} };
    canonicalParent = canonicalAtLimit.pages.target.nodes[id];
  }
  assert.ok(normalizeEditorDocument(canonicalAtLimit, 'target'), 'depth 128 remains accepted');
  const canonicalTooDeep = structuredClone(canonicalAtLimit);
  const finalCanonicalId = 'node-129';
  canonicalTooDeep.pages.target.nodes['node-128'].children = [finalCanonicalId];
  canonicalTooDeep.pages.target.nodes[finalCanonicalId] = { id: finalCanonicalId, type: 'section', children: [], props: {} };
  assert.equal(normalizeEditorDocument(canonicalTooDeep, 'target'), null, 'depth 129 is rejected');

  const legacyAtLimit = { type: 'sanci-document', pages: [{ id: 'target', root: { children: [] } }] };
  let legacyParent = legacyAtLimit.pages[0].root;
  for (let index = 1; index <= 128; index++) {
    const child = { type: 'section', children: [] };
    legacyParent.children = [child];
    legacyParent = child;
  }
  assert.ok(normalizeEditorDocument(legacyAtLimit, 'target'), 'legacy depth 128 remains accepted');
  legacyParent.children = [{ type: 'section', children: [] }];
  assert.equal(normalizeEditorDocument(legacyAtLimit, 'target'), null,
    'legacy depth 129 is rejected before recursive conversion');
});

test('Worker serves only verified host/site pairs and isolates overlapping public slugs', async t => {
  const { db, env, fetch } = await fixture(t);
  const bootstrapEnv = { ...env, SITE_HOST_BINDINGS: undefined };
  assert.equal((await worker.fetch(new Request('https://sanci9517-streamer-brand.sandor-bogadi95.workers.dev/p/youtube'), bootstrapEnv, {})).status, 200,
    'current Worker hostname keeps the existing single-site route before the pending migration');
  const attemptedBootstrapRemap = { ...env, SITE_HOST_BINDINGS: JSON.stringify({ 'sanci9517-streamer-brand.sandor-bogadi95.workers.dev': 'other-site' }) };
  assert.equal((await worker.fetch(new Request('https://sanci9517-streamer-brand.sandor-bogadi95.workers.dev/p/youtube'), attemptedBootstrapRemap, {})).status,421,
    'an explicit conflicting bootstrap binding fails closed instead of silently choosing a tenant');
  assert.match(await (await fetch('/p/youtube')).text(), /Live &amp; &lt;Now&gt;/);
  const foreign = await worker.fetch(new Request('https://other.example.test/p/youtube'), env, {});
  assert.equal(foreign.status, 200);
  assert.match(await foreign.text(), /Other YouTube/);
  const foreignAlias = await worker.fetch(new Request('https://other.example.test/p/foreign-old'), env, {});
  assert.equal(foreignAlias.status, 308);
  assert.equal(foreignAlias.headers.get('Location'), '/p/foreign');
  const settings = await worker.fetch(new Request('https://other.example.test/api/public/site-settings'), env, {});
  assert.equal((await settings.json()).siteName, 'Other site');
  assert.equal((await worker.fetch(new Request('https://other.example.test/api/admin/pages'), env, {})).status, 403);
  assert.equal((await worker.fetch(new Request('https://other.example.test/p/youtube?preview=1', { headers: { Cookie: 'sanci9517_session=editor' } }), env, {})).status, 403);
  assert.equal((await worker.fetch(new Request('https://other.example.test/api/public/pages?slug=youtube&preview=1', { headers: { Cookie: 'sanci9517_session=editor' } }), env, {})).status, 403);
  assert.equal((await worker.fetch(new Request('https://unknown.example.test/p/youtube', { headers: { 'X-Forwarded-Host': 'example.test' } }), env, {})).status, 421);
  const wrongBinding = { ...env, SITE_HOST_BINDINGS: JSON.stringify({ 'other.example.test': 'site-default' }) };
  assert.equal((await worker.fetch(new Request('https://other.example.test/p/youtube'), wrongBinding, {})).status, 421);
  db.prepare("UPDATE site_domains SET status='revoked' WHERE hostname='other.example.test'").run();
  assert.equal((await worker.fetch(new Request('https://other.example.test/p/youtube'), env, {})).status, 421);
  db.prepare("UPDATE site_domains SET status='verified',verified_at=NULL WHERE hostname='other.example.test'").run();
  assert.equal((await worker.fetch(new Request('https://other.example.test/p/youtube'), env, {})).status, 421);
  db.prepare("UPDATE site_domains SET verified_at='2026-10-17'").run();
  db.prepare("UPDATE sites SET status='archived' WHERE id='other-site'").run();
  assert.equal((await worker.fetch(new Request('https://other.example.test/p/youtube'), env, {})).status, 421);
});

test('authenticated link report checks published rich text, redirects and site-scoped navigation', async t => {
  const { fetch } = await fixture(t);
  assert.equal((await fetch('/api/admin/link-report')).status, 401);
  assert.equal((await fetch('/api/admin/link-report', 'viewer')).status, 403);
  const response = await fetch('/api/admin/link-report', 'editor');
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Cache-Control'), /no-store/);
  assert.equal(body.data.checkedContentLinks, 22, 'only same-origin internal page links count as checked, including HTML entity-encoded paths, query/fragment delimiters, and URL-normalized named references');
  assert.deepEqual(body.data.contentFindings.map(item => item.href), ['https://example.test/p/foreign', '/p/missing', '/p/missing-numeric', '/p/missing-decimal-no-semicolon', '/p/missing-hex', '/p/missing-hex-no-semicolon', '/p/missing-uppercase-hex', '/p/missing-named', '/p/new&quest;literal-path', '/p/missing-rich', 'https://example.test/p/missing-absolute', '/p/missing-table']);
  assert.equal(body.data.contentFindings.some(item => /invalid-(?:null|surrogate|out-of-range|unsafe-integer)/.test(item.href)), false,
    'invalid numeric code points must not turn non-URL text into same-origin page findings');
  assert.equal(body.data.contentFindings.some(item => /protocol-relative|credential-trap|downgrade|javascript:/i.test(item.href)), false,
    'the report must not misclassify cross-origin, credentialed, scheme-downgrade or script URLs as this site’s page links');
  assert.deepEqual(body.data.redirectedContentLinks.map(item => [item.href, item.targetPageId]), [['/p/old', 'target'], ['/p/old', 'target']]);
  assert.deepEqual(body.data.navigationUrlFindings.map(item => [item.itemId, item.href]), [['foreign-url', 'https://example.test/p/foreign-old']]);
  assert.deepEqual(body.data.redirectedNavigationLinks.map(item => [item.itemId, item.targetPageId]), [['old-url', 'target']]);
  assert.deepEqual(body.data.findings.map(item => [item.itemId, item.reason]), [
    ['gone', 'PAGE_NOT_FOUND'], ['other', 'PAGE_NOT_FOUND'], ['hidden', 'PAGE_NOT_PUBLISHED'], ['archive', 'PAGE_ARCHIVED']
  ]);
  assert.equal(body.data.missingPublishedContentPages, 0);
  assert.equal(body.data.unparseablePublishedPages, 0);
  assert.equal(body.data.unsupportedPublishedDocuments, 0);
});

test('preview HTML binds current saved draft, strips static cache validators, and stale iframe cannot boot public renderer',async t=>{
 const {db,env,fetch}=await fixture(t),requests=[];
 env.ASSETS.fetch=async request=>{requests.push(request);return new Response(shell,{headers:{'Content-Type':'text/html','ETag':'"static-sentinel"','Last-Modified':'Wed, 01 Jan 2025 00:00:00 GMT','Vary':'Accept-Encoding','Cache-Control':'public, max-age=3600','Content-Security-Policy':"default-src 'self'; frame-ancestors 'self' https://foreign.test"}});};
 const url='/p/youtube-draft?preview=1&pageId=home';
 const response=await worker.fetch(new Request(origin+url,{headers:{Cookie:'sanci9517_session=editor','If-None-Match':'"static-sentinel"','If-Modified-Since':'Wed, 01 Jan 2025 00:00:00 GMT',Range:'bytes=0-9'} }),env,{});
 assert.equal(response.status,200);const html=await response.text();
 const binding=html.match(/<meta name="sanci-draft-binding" content="([a-f0-9]{64})">/)?.[1];assert.match(binding,/^[a-f0-9]{64}$/);assert.match(html,/<meta name="sanci-draft-page-id" content="home">/);
 assert.equal(response.headers.get('X-Robots-Tag'),'noindex, nofollow');assert.equal(response.headers.get('Referrer-Policy'),'no-referrer');assert.equal(response.headers.get('X-Frame-Options'),'SAMEORIGIN');assert.match(response.headers.get('Content-Security-Policy'),/frame-ancestors 'self' https:\/\/foreign\.test, frame-ancestors 'self'/);assert.match(response.headers.get('Vary'),/Accept-Encoding.*Cookie/);assert.match(response.headers.get('Cache-Control'),/private, no-store/);
 for(const header of ['ETag','Last-Modified'])assert.equal(response.headers.get(header),null);
 for(const header of ['If-None-Match','If-Modified-Since','Range','Cookie'])assert.equal(requests[0].headers.get(header),null,header);
 assert.doesNotMatch(html,/rel="canonical"|property="og:url"/);
 const bound=url+'&binding='+binding+'&embed=1&device=mobile&width=390';assert.equal((await fetch(bound,'editor')).status,200);
 db.prepare('UPDATE pages SET content_json=? WHERE id=?').run(document('home',{changed:{id:'changed',props:{text:'New secret draft'}}}),'home');
 const stale=await fetch(bound,'editor'),staleHtml=await stale.text();assert.equal(stale.status,409);assert.match(staleHtml,/piszkozat megváltozott/);assert.doesNotMatch(staleHtml,/<script|sanci-draft-binding|New secret draft/);assert.equal(stale.headers.get('X-Robots-Tag'),'noindex, nofollow');assert.match(stale.headers.get('Cache-Control'),/private, no-store/);
 const unbound=await fetch(bound);assert.equal(unbound.status,401);assert.doesNotMatch(await unbound.text(),/Draft secret|sanci-draft-binding|<script/);
 const publicPage=await fetch('/p/youtube');assert.equal(publicPage.status,200);assert.doesNotMatch(await publicPage.text(),/sanci-draft-binding|New secret draft/);
 const publicApi=await fetch('/api/public/pages?slug=youtube');assert.equal(publicApi.status,200);assert.doesNotMatch(await publicApi.text(),/preview.*binding|New secret draft/);
 db.prepare('UPDATE pages SET slug=? WHERE id=?').run('home','home');
 const root=await fetch('/?preview=1','editor');assert.equal(root.status,200);assert.match(await root.text(),/sanci-draft-binding/);assert.equal(root.headers.get('X-Robots-Tag'),'noindex, nofollow');
 const rootAnonymous=await fetch('/?preview=1');assert.equal(rootAnonymous.status,401);assert.doesNotMatch(await rootAnonymous.text(),/<script|Draft secret/);
 const foreign=await worker.fetch(new Request('https://other.example.test/p/youtube?preview=1',{headers:{Cookie:'sanci9517_session=editor'}}),env,{});assert.equal(foreign.status,403);assert.equal(foreign.headers.get('X-Robots-Tag'),'noindex, nofollow');assert.equal(foreign.headers.get('Referrer-Policy'),'no-referrer');
});

test('draft preview service failures return inert private errors, not a public shell',async t=>{
 const {env,fetch}=await fixture(t);
 env.ASSETS.fetch=async()=>{throw new Error('test asset failure');};
 const missingAsset=await fetch('/p/youtube-draft?preview=1','editor');
 assert.equal(missingAsset.status,503);assert.match(missingAsset.headers.get('Cache-Control'),/private, no-store/);assert.doesNotMatch(await missingAsset.text(),/<script|Draft secret/);
 env.DB.prepare=()=>{throw new Error('test host resolution failure');};
 for(const path of ['/p/youtube-draft?preview=1','/api/public/pages?slug=youtube-draft&preview=1','/api/public/presentation?preview=1']){
  const failed=await fetch(path,'editor');
  assert.equal(failed.status,503);assert.equal(failed.headers.get('X-Robots-Tag'),'noindex, nofollow');assert.match(failed.headers.get('Cache-Control'),/private, no-store/);assert.doesNotMatch(await failed.text(),/<script|Draft secret/);
 }
});
