import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';

// Exercise the actual production SQL in an isolated SQLite database. This is
// deliberately not a replacement for the Worker/session/browser acceptance.
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const route=read('../src/routes/auth/creator-schedule-publication.ts');
const reader=read('../src/core/schedule-read.ts');
const publish=route.match(/`(INSERT INTO site_settings[\s\S]*?)`/)[1].replace('${fence.sql}','?=1');
const unpublish=route.match(/`(DELETE FROM site_settings[\s\S]*?)`/)[1].replace('${fence.sql}','?=1');
const projection=reader.match(/const source = creatorPublished \? `([\s\S]*?)`/)[1];
const A='creator_alpha', B='creator_bravo';
const ID='1d084f6e-12f2-45f7-9154-007bdb0b1833';
const key=site=>'schedule-publication:'+site+':'+ID;
function fixture(fn){
  const db=new DatabaseSync(':memory:');
  try{
    db.exec(`CREATE TABLE schedule_items(id TEXT,site_id TEXT,title TEXT,platform TEXT,starts_at TEXT,ends_at TEXT,status TEXT,url TEXT,notes TEXT,PRIMARY KEY(site_id,id));
      CREATE TABLE site_settings(key TEXT PRIMARY KEY,value_json TEXT NOT NULL,updated_at TEXT DEFAULT CURRENT_TIMESTAMP);`);
    const insert=db.prepare('INSERT INTO schedule_items VALUES (?,?,?,?,?,?,?,?,?)');
    for(const site of [A,B])insert.run(ID,site,site+' draft','Twitch','2027-01-01T18:00',null,'scheduled','https://example.com/'+site,'private '+site);
    const set=(site,allowed=1)=>db.prepare(publish).run(key(site),ID,site,allowed).changes;
    const clear=(site,allowed=1)=>db.prepare(unpublish).run(key(site),allowed).changes;
    const view=site=>db.prepare(`SELECT id,title,platform,starts_at,ends_at,status,url,notes,NULL AS image_asset_id FROM ${projection} WHERE site_id=?`).all(site);
    fn({db,set,clear,view});
  }finally{db.close();}
}

test('publication is explicit and independent across tenants with colliding event IDs',()=>fixture(({set,view})=>{
  assert.deepEqual(view(A),[]);assert.deepEqual(view(B),[]);
  assert.equal(set(A),1);assert.equal(view(A)[0].title,A+' draft');assert.deepEqual(view(B),[]);
  assert.equal(set(B),1);assert.equal(view(B)[0].title,B+' draft');assert.equal(view(A)[0].title,A+' draft');
  for(const item of [...view(A),...view(B)]){assert.equal(item.notes,'');assert.equal(item.image_asset_id,null);}
  assert.match(reader,/creatorPublished\?"NULL AS image_asset_id"/);
}));

test('draft edits remain private until explicit republication',()=>fixture(({db,set,view})=>{
  set(A);const original=view(A);
  db.prepare('UPDATE schedule_items SET title=?,status=?,url=?,notes=? WHERE site_id=?').run('updated','cancelled','https://example.com/changed','new private note',A);
  assert.deepEqual(view(A),original);
  assert.equal(set(A),1);const item=view(A)[0];
  assert.equal(item.title,'updated');assert.equal(item.status,'cancelled');assert.equal(item.url,'https://example.com/changed');assert.equal(item.notes,'');
}));

test('failed mutation fence does not publish or withdraw either tenant',()=>fixture(({set,clear,view})=>{
  assert.equal(set(A,0),0);assert.deepEqual(view(A),[]);
  set(A);set(B);const beforeA=view(A),beforeB=view(B);
  assert.equal(clear(A,0),0);assert.equal(set(B,0),0);
  assert.deepEqual(view(A),beforeA);assert.deepEqual(view(B),beforeB);
  assert.equal(clear(A),1);assert.deepEqual(view(A),[]);assert.deepEqual(view(B),beforeB);
}));

test('deleted events and malformed snapshots are not visible even if a sidecar remains',()=>fixture(({db,set,view})=>{
  set(A);set(B);const beforeB=view(B);
  db.prepare('DELETE FROM schedule_items WHERE id=? AND site_id=?').run(ID,A);
  assert.deepEqual(view(A),[]);assert.deepEqual(view(B),beforeB);assert.equal(set(A),0);
  db.prepare('UPDATE site_settings SET value_json=? WHERE key=?').run('{malformed',key(B));
  assert.deepEqual(view(B),[]);
}));
