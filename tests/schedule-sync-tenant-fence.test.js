import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {syncCanonicalTwitchSchedule} from '../src/core/schedule/sync.ts';
const window={startAt:'2027-01-01T00:00:00Z',endAt:'2027-02-01T00:00:00Z'};
const snapshot=id=>({broadcasterId:id,broadcasterLogin:'creator',segments:[{id:'provider-segment',startAt:'2027-01-02T18:00:00Z',endAt:'2027-01-02T20:00:00Z',title:'New provider data',categoryId:null,categoryName:null,canceledUntil:null,isRecurring:false}]});
function fixture(t){
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
 sql.exec(readFileSync(new URL('../migrations/0001_initial_schema.sql',import.meta.url),'utf8'));
 sql.exec(readFileSync(new URL('../migrations/0013_schedule_source_sync.sql',import.meta.url),'utf8'));
 sql.exec("ALTER TABLE schedule_items ADD COLUMN site_id TEXT NOT NULL DEFAULT 'site-default'");
 const db={prepare(q){const stmt=sql.prepare(q);let params=[];return{bind(...p){params=p;return this;},async run(){return{meta:{changes:Number(stmt.run(...params).changes)}};},async all(){return {results:stmt.all(...params)};}}},async batch(stmts){return Promise.all(stmts.map(s=>s.run()));}};
 return {sql,db};
}
test('legacy sync identity collision never overwrites a foreign-site row',async t=>{
 const {sql,db}=fixture(t);
 sql.exec("INSERT INTO schedule_items(id,site_id,title,platform,starts_at,source,source_account_id,source_id) VALUES ('foreign','other','Foreign only','Twitch','2027-01-02','twitch','123','provider-segment')");
 await assert.rejects(syncCanonicalTwitchSchedule(db,window,async()=>snapshot('123'),'123','site-default'),/SCHEDULE_SOURCE_SITE_CONFLICT/);
 assert.equal(sql.prepare("SELECT title FROM schedule_items WHERE id='foreign'").get().title,'Foreign only');
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM schedule_items WHERE site_id='site-default'").get().n,0);
});
test('mismatched response broadcaster closes original lock without changing foreign lock or events',async t=>{
 const {sql,db}=fixture(t);
 sql.exec("INSERT INTO schedule_sync_state(id,source,source_account_id,status) VALUES ('foreign-lock','twitch','456','running')");
 await assert.rejects(syncCanonicalTwitchSchedule(db,window,async()=>snapshot('456'),'123','site-default'),/SCHEDULE_SOURCE_IDENTITY_MISMATCH/);
 assert.equal(sql.prepare("SELECT status FROM schedule_sync_state WHERE source_account_id='456'").get().status,'running');
 assert.equal(sql.prepare("SELECT status FROM schedule_sync_state WHERE source_account_id='123'").get().status,'failed');
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM schedule_items').get().n,0);
});
test('canonical own sync still imports and updates its exact segment',async t=>{
 const {sql,db}=fixture(t);
 assert.equal((await syncCanonicalTwitchSchedule(db,window,async()=>snapshot('123'),'123','site-default')).upsertedCount,1);
 assert.equal((await syncCanonicalTwitchSchedule(db,window,async()=>snapshot('123'),'123','site-default')).upsertedCount,1);
 assert.equal(sql.prepare("SELECT COUNT(*) n FROM schedule_items WHERE site_id='site-default'").get().n,1);
});

test('secondary tenant cannot claim a global source lock yet',async t=>{
 const {sql,db}=fixture(t);
 let called=false;
 await assert.rejects(syncCanonicalTwitchSchedule(db,window,async()=>{called=true;return snapshot('123');},'123','other'),/SCHEDULE_SYNC_TENANT_NOT_READY/);
 assert.equal(called,false);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM schedule_sync_state').get().n,0);
});
