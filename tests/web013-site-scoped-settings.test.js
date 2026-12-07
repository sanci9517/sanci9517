import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { hashSessionToken } from '../src/core/auth/session.ts';
import { adminSettingsRoute } from '../src/routes/admin/settings.ts';
import { publicSiteSettingsRoute } from '../src/routes/public/site-settings.ts';

const migration = readFileSync(new URL('../scripts/pending/0027_site_scoped_settings.sql', import.meta.url), 'utf8');

async function fixture(t, { installed = true, enabled = true } = {}) {
  const db = new DatabaseSync(':memory:');
  let beforeRun = null;
  t.after(() => db.close());
  db.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT NOT NULL);
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);
    CREATE TABLE site_memberships(site_id TEXT,user_id TEXT,role TEXT,status TEXT,PRIMARY KEY(site_id,user_id));
    CREATE TABLE site_settings(key TEXT PRIMARY KEY,value_json TEXT,updated_at TEXT);
    CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
    CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT,title TEXT);
    INSERT INTO sites VALUES ('site-default','active'),('another','active');
    INSERT INTO users VALUES ('admin','admin@example.test','Owner','admin',1),
      ('viewer','viewer@example.test','Viewer','viewer',1);
    INSERT INTO site_settings VALUES ('site','{"siteName":"Existing brand","tagline":"Legacy"}','2026-10-16');
    INSERT INTO pages VALUES ('old-page','site-default','Untouched');
    INSERT INTO site_memberships VALUES ('site-default','admin','admin','active'),('site-default','viewer','viewer','active');
  `);
  if (installed) db.exec(migration);
  for (const name of ['admin','viewer']) {
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(await hashSessionToken(name),name,'2999-01-01T00:00:00.000Z');
  }
  const env = {
    SITE_MEMBERSHIP_ENFORCEMENT:'enabled',
    ...(enabled ? { SITE_SCOPED_SETTINGS_ENABLED:'enabled' } : {}),
    DB: {
      prepare(sql) {
        const stmt = db.prepare(sql);
        let args = [];
        return {
          bind(...v) { args = v; return this; },
          async first() { return stmt.get(...args) ?? null; },
          run() { if (beforeRun) { const hook=beforeRun; beforeRun=null; hook(sql,args); } return { meta: { changes: Number(stmt.run(...args).changes) } }; }
        };
      },
      async batch(statements) {
        db.exec('BEGIN');
        try { const r=statements.map(s=>s.run()); db.exec('COMMIT'); return r; }
        catch(e) {db.exec('ROLLBACK'); throw e;}
      }
    }
  };
  const get = (id='admin',siteId='site-default',siteName='Sanci9517') => adminSettingsRoute(new Request('https://example.test/api/admin/settings',
    { headers: id ? { Cookie:`sanci9517_session=${id}` } : {} }),env,siteId,siteName);
  const put = (settings,id='admin',siteId='site-default',siteName='Sanci9517') => adminSettingsRoute(new Request('https://example.test/api/admin/settings',
    { method:'PUT',headers:{'Content-Type':'application/json',...(id?{Cookie:`sanci9517_session=${id}`}:{})},body:JSON.stringify(settings) }),env,siteId,siteName);
  return {db,env,get,put,setBeforeRun(hook){beforeRun=hook;}};
}

test('additive migration copies legacy default settings and leaves all existing data', async t => {
  const {db}=await fixture(t);
  const original=db.prepare('SELECT key,value_json,updated_at FROM site_settings').get();
  const seeded=db.prepare("SELECT site_id,key,value_json,updated_at FROM site_scoped_settings WHERE site_id='site-default'").get();
  assert.equal(seeded.key,original.key);
  assert.equal(seeded.value_json,original.value_json);
  assert.equal(seeded.updated_at,original.updated_at);
  assert.deepEqual(db.prepare('SELECT id,site_id,title FROM pages').all().map(x=>({...x})),[
    {id:'old-page',site_id:'site-default',title:'Untouched'}
  ]);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('public scoped settings remain isolated and never leak default-site branding', async t => {
  const {db,env}=await fixture(t);
  const def=await publicSiteSettingsRoute(env,'site-default','Sanci9517');
  assert.deepEqual(await def.json(),{siteName:'Existing brand',tagline:'Legacy'});
  const other=await publicSiteSettingsRoute(env,'another','Other creator');
  assert.deepEqual(await other.json(),{siteName:'Other creator',tagline:''});
  db.prepare("INSERT INTO site_scoped_settings(site_id,key,value_json) VALUES ('another','site',?)")
    .run(JSON.stringify({siteName:'Other brand',tagline:'Custom'}));
  assert.deepEqual(await (await publicSiteSettingsRoute(env,'another','Other creator')).json(),
    {siteName:'Other brand',tagline:'Custom'});
  assert.equal((await (await publicSiteSettingsRoute(env,'site-default')).json()).siteName,'Existing brand');
});

test('authenticated settings writes update only tenant storage and do not auto-publish pages', async t => {
  const {db,env,get,put}=await fixture(t);
  assert.equal((await get()).status,200);
  assert.equal((await put({siteName:'My new site',tagline:'Updated'})).status,200);
  assert.deepEqual((await (await get()).json()).data,{siteName:'My new site',tagline:'Updated'});
  assert.deepEqual(await (await publicSiteSettingsRoute(env,'site-default')).json(),
    {siteName:'My new site',tagline:'Updated'});
  assert.equal(JSON.parse(db.prepare("SELECT value_json FROM site_settings WHERE key='site'").get().value_json).siteName,
    'Existing brand');
  assert.equal(db.prepare("SELECT title FROM pages WHERE id='old-page'").get().title,'Untouched');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n,1);
  assert.equal((await put({siteName:'Denied',tagline:''},'viewer')).status,403);
  assert.equal((await put({siteName:'',tagline:'Invalid'})).status,400);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n,1);
});

test('settings update and audit are fenced against membership revocation at commit time', async t => {
  const {db,get,put,setBeforeRun}=await fixture(t);
  const before=db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-default' AND key='site'").get();
  setBeforeRun(()=>db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default' AND user_id='admin'").run());
  const response=await put({siteName:'Must not leak',tagline:'Denied'});
  assert.equal(response.status,403);
  assert.deepEqual(db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-default' AND key='site'").get(),before);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n,0);
  assert.equal((await get()).status,403);
});

test('enabled mode fails closed on missing schema while disabled mode keeps legacy behavior', async t => {
  const missing=await fixture(t,{installed:false,enabled:true});
  const pub=await publicSiteSettingsRoute(missing.env,'site-default','Sanci9517');
  assert.equal(pub.status,503);
  assert.equal((await missing.get()).status,503);
  assert.equal((await missing.put({siteName:'No',tagline:'Not saved'})).status,503);
  const legacy=await fixture(t,{installed:false,enabled:false});
  assert.equal((await legacy.get()).status,200);
  assert.equal((await legacy.put({siteName:'Legacy works',tagline:'Default'})).status,200);
  assert.equal((await (await publicSiteSettingsRoute(legacy.env,'another','Other')).json()).siteName,'Other');
  assert.equal(JSON.parse(legacy.db.prepare("SELECT value_json FROM site_settings WHERE key='site'").get().value_json).siteName,
    'Legacy works');
});

test('admin settings use actual site membership, isolate writes and reject cross-tenant grants', async t => {
  const {db,get,put}=await fixture(t);
  assert.equal((await get('admin','another','Other creator')).status,403,
    'global admin must not inherit permissions on another site');
  db.prepare("INSERT INTO site_memberships VALUES ('another','admin','viewer','active')").run();
  assert.equal((await get('admin','another','Other creator')).status,403,
    'a viewer grant must not inherit the global admin role');
  db.prepare("UPDATE site_memberships SET role='admin' WHERE site_id='another' AND user_id='admin'").run();
  const empty=await get('admin','another','Other creator');
  assert.equal(empty.status,200);
  assert.deepEqual((await empty.json()).data,{siteName:'Other creator',tagline:''});
  const saved=await put({siteName:'Other brand',tagline:'Isolated'},'admin','another','Other creator');
  assert.equal(saved.status,200);
  assert.deepEqual((await (await get('admin','another','Other creator')).json()).data,
    {siteName:'Other brand',tagline:'Isolated'});
  assert.deepEqual((await (await get('admin')).json()).data,
    {siteName:'Existing brand',tagline:'Legacy'});
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE entity_id='another'").get().n,1);
  db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id='another' AND user_id='admin'").run();
  assert.equal((await get('admin','another','Other creator')).status,403);
  assert.equal((await put({siteName:'No write',tagline:''},'admin','another')).status,403);
  assert.equal(db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='another'").get().value_json,
    JSON.stringify({siteName:'Other brand',tagline:'Isolated'}));
});

test('tenant role is authoritative even when legacy users.role is lower', async t => {
  const {db,get}=await fixture(t);
  db.prepare("INSERT INTO site_memberships VALUES ('another','viewer','admin','active')").run();
  const allowed=await get('viewer','another','Second creator');
  assert.equal(allowed.status,200);
  assert.equal((await allowed.json()).data.siteName,'Second creator');
  assert.equal((await get('viewer')).status,403);
  db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id='another' AND user_id='viewer'").run();
  assert.equal((await get('viewer','another')).status,403);
});

test('tenant membership schema failure denies access instead of using global admin role', async t => {
  const {db,get}=await fixture(t);
  db.exec('DROP TABLE site_memberships');
  const response=await get('admin');
  assert.equal(response.status,503);
  assert.equal((await response.json()).error.code,'SITE_ACCESS_UNAVAILABLE');
});
