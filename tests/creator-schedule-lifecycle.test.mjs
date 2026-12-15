import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
const route=readFileSync(new URL('../src/routes/admin/schedule.ts',import.meta.url),'utf8');
const state=route.match(/const SCHEDULE_PUBLICATION_STATE = `([\s\S]*?)`;/)[1];
const cleanup=route.match(/"(DELETE FROM site_settings WHERE key IN \(\?,\?\) AND changes\(\)=1)"/)[1];
const A='creator_a',B='creator_b',id='1d084f6e-12f2-45f7-9154-007bdb0b1833';
const key=(site,prefix='schedule-publication:')=>prefix+site+':'+id;
const data={title:'Adás',platform:'Twitch',startsAt:'2026-12-25T18:00',endsAt:null,status:'scheduled',url:null};
function fixture(fn){const db=new DatabaseSync(':memory:');try{
 db.exec(`CREATE TABLE schedule_items(id TEXT,site_id TEXT,title TEXT,platform TEXT,starts_at TEXT,ends_at TEXT,status TEXT,url TEXT,notes TEXT,PRIMARY KEY(site_id,id));CREATE TABLE site_settings(key TEXT PRIMARY KEY,value_json TEXT);CREATE TABLE audit_log(id TEXT);`);
 for(const site of [A,B])db.prepare('INSERT INTO schedule_items VALUES (?,?,?,?,?,?,?,?,?)').run(id,site,data.title,data.platform,data.startsAt,data.endsAt,data.status,data.url,'private');
 const put=(site,value=JSON.stringify(data),prefix)=>db.prepare('INSERT INTO site_settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json').run(key(site,prefix),value);
 const get=site=>db.prepare(`SELECT ${state} AS publication_state FROM schedule_items e WHERE e.site_id=?`).get(site)?.publication_state;
 const remove=(site,allowed)=>{db.exec('BEGIN');try{db.prepare('DELETE FROM schedule_items WHERE site_id=? AND id=? AND ?=1').run(site,id,allowed);db.prepare('INSERT INTO audit_log SELECT ? WHERE changes()=1').run(site);const result=db.prepare(cleanup).run(key(site,'schedule-artwork:'),key(site));db.exec('COMMIT');return result.changes;}catch(e){db.exec('ROLLBACK');throw e;}};
 fn({db,put,get,remove});}finally{db.close();}}
test('private, current and changed states are independently scoped',()=>fixture(({db,put,get})=>{assert.equal(get(A),'private');put(A);put(B);assert.equal(get(A),'published');db.prepare('UPDATE schedule_items SET title=? WHERE site_id=?').run('New title',A);assert.equal(get(A),'modified');assert.equal(get(B),'published');put(A,JSON.stringify({...data,title:'New title'}));assert.equal(get(A),'published');}));
test('private notes and artwork do not mark a public snapshot stale',()=>fixture(({db,put,get})=>{put(A);db.prepare('UPDATE schedule_items SET notes=? WHERE site_id=?').run('Private edit',A);put(A,'{}','schedule-artwork:');assert.equal(get(A),'published');}));
test('nullable fields and invalid JSON are distinguished',()=>fixture(({db,put,get})=>{put(A);assert.equal(get(A),'published');db.prepare('UPDATE schedule_items SET url=? WHERE site_id=?').run('https://example.com',A);assert.equal(get(A),'modified');put(A,'{bad');assert.equal(get(A),'invalid');put(A,'{}');assert.equal(get(A),'invalid');put(A,JSON.stringify({...data,url:42}));assert.equal(get(A),'invalid');}));
test('deletion removes both own sidecars, even if artwork is absent',()=>fixture(({db,put,get,remove})=>{put(A);put(B);put(B,'{}','schedule-artwork:');assert.equal(remove(A,1),1);assert.equal(get(A),undefined);assert.equal(get(B),'published');assert.equal(remove(B,1),2);assert.equal(db.prepare('SELECT count(*) n FROM site_settings').get().n,0);}));
test('denied deletion never clears either tenant sidecar',()=>fixture(({db,put,get,remove})=>{put(A);put(B);put(A,'{}','schedule-artwork:');assert.equal(remove(A,0),0);assert.equal(get(A),'published');assert.equal(get(B),'published');assert.equal(db.prepare('SELECT count(*) n FROM site_settings').get().n,3);assert.equal(db.prepare('SELECT count(*) n FROM audit_log').get().n,0);}));
