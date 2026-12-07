import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const migrationName='0066_editor_site_template_library.sql';
const migrationPath=`scripts/pending/${migrationName}`;
const sql=readFileSync(new URL(`../${migrationPath}`,import.meta.url),'utf8');
const hash=createHash('sha256').update(sql).digest('hex');

test('0066 is the exact hash-pinned applied manual schema; 0065 remains reserved for Twitch loyalty',()=>{
 const candidates=JSON.parse(readFileSync(new URL('../scripts/d1/review-only-candidates.json',import.meta.url),'utf8'));
 const applied=JSON.parse(readFileSync(new URL('../scripts/d1/manual-migrations.json',import.meta.url),'utf8'));
 assert.deepEqual(applied.find(x=>x.name===migrationName),{name:migrationName,path:migrationPath,sha256:hash});
 assert.ok(!candidates.some(x=>x.name===migrationName));
 assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(migrationName));
 assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).some(name=>name.startsWith('0066_')));
 assert.ok(!/\b(?:DROP\s+(?:TABLE|INDEX|TRIGGER)|ALTER\s+TABLE|DELETE\s+FROM|TRUNCATE)\b/i.test(sql));
 assert.match(sql,/CREATE TABLE IF NOT EXISTS editor_templates/);
 assert.match(sql,/site_id TEXT NOT NULL REFERENCES sites\(id\)/);
 assert.match(sql,/owner_user_id TEXT NOT NULL REFERENCES users\(id\)/);
 assert.match(sql,/visibility_scope TEXT NOT NULL DEFAULT 'user'/);
});

test('0066 schema enforces isolated user/site template names and valid serialized snapshots',t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec('PRAGMA foreign_keys=ON; CREATE TABLE sites(id TEXT PRIMARY KEY); CREATE TABLE users(id TEXT PRIMARY KEY);');
 db.exec("INSERT INTO sites VALUES('site-a'),('site-b'); INSERT INTO users VALUES('alice'),('bob');");
 db.exec(sql);
 const insert=db.prepare(`INSERT INTO editor_templates(id,site_id,owner_user_id,visibility_scope,name,category,schema_version,template_json,created_by,updated_by) VALUES(?,?,?,?,?,'page',1,'{}',?,?)`);
 const put=(id,site,user,scope,name)=>insert.run(id,site,user,scope,name,user,user);
 put('11111111-1111-4111-8111-111111111111','site-a','alice','user','Private');
 put('22222222-2222-4222-8222-222222222222','site-a','bob','user','Private');
 put('33333333-3333-4333-8333-333333333333','site-b','alice','user','Private');
 put('44444444-4444-4444-8444-444444444444','site-a','alice','site','Shared');
 assert.throws(()=>put('55555555-5555-4555-8555-555555555555','site-a','alice','user','Private'),/UNIQUE constraint failed/);
 assert.throws(()=>put('66666666-6666-4666-8666-666666666666','site-a','bob','site','Shared'),/UNIQUE constraint failed/);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM editor_templates WHERE site_id='site-a' AND owner_user_id='alice'").get().n,2);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM editor_templates WHERE site_id='site-b'").get().n,1);
 assert.throws(()=>db.prepare(`INSERT INTO editor_templates(id,site_id,owner_user_id,visibility_scope,name,category,schema_version,template_json,created_by,updated_by) VALUES('77777777-7777-4777-8777-777777777777','site-a','alice','public','x','page',1,'{}','alice','alice')`).run(),/CHECK constraint failed/);
 assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
});
