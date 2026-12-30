import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {migrationName,migrationPath,migrationSha256,guard,oldGuardSha,newGuardSha,schemaSql,countsSql,hashSchema,verifyHistoryObservations,validProductionHistoryProof,exactHistoryDDL,guardedHistoryMarker} from '../scripts/d1/authored-breakpoint-history-release-proof.mjs';
const sha=raw=>createHash('sha256').update(raw).digest('hex');
const migration=readFileSync(migrationPath,'utf8');
test('real local Workerd D1 batch is atomic for exact DDL; failed DDL rolls back; marked proof rejects drift', {timeout:90000},async t=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'',d1Databases:{DB:'p2-migration-preflight-only'}}));t.after(()=>mf.dispose());const DB=await mf.getD1Database('DB');
 for(const s of ['CREATE TABLE sites(id TEXT PRIMARY KEY)','CREATE TABLE users(id TEXT PRIMARY KEY)','CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE)',readFileSync('migrations/0002_editor_platform.sql','utf8').match(/CREATE TABLE IF NOT EXISTS editor_components \([\s\S]*?\n\);/)[0]])await DB.prepare(s).run();
 await DB.prepare("INSERT INTO sites VALUES('site-a'),('site-b')").run();
 for(const filename of ['0034_editor_components_site_registry.sql','0073_editor_component_revision_history.sql']){
 const body=readFileSync('scripts/pending/'+filename,'utf8').split('\n').filter(line=>!line.trimStart().startsWith('--')).join('\n').trim();for(const stmt of body.split(/\n(?=(?:CREATE|ALTER)\s)/).map(s=>s.replace(/(?:\n--[^\n]*)+\s*$/,'').trim()).filter(Boolean))await DB.prepare(stmt).run();}
 await DB.batch(Array.from({length:94},(_,i)=>DB.prepare('INSERT INTO d1_migrations(name) VALUES(?)').bind(i===1?'0073_editor_component_revision_history.sql':'synthetic-'+i+'.sql')));
 const sample=async()=>({schema:hashSchema((await DB.prepare(schemaSql).all()).results),counts:await DB.prepare(countsSql).first()});
 const snapshot=(site,name)=>JSON.stringify({format:'sanci-editor-detached-block',version:1,name,clipboard:{siteId:site}});
 await DB.prepare('INSERT INTO editor_components(id,name,component_json,site_id,revision) VALUES(?,?,?,?,1)').bind('component-a','A',snapshot('site-a','A'),'site-a').run();
 await DB.prepare('INSERT INTO editor_components(id,name,component_json,site_id,revision) VALUES(?,?,?,?,1)').bind('component-b','B',snapshot('site-b','B'),'site-b').run();
 const before=await sample();assert.equal(before.schema[guard].sha256,oldGuardSha);assert.equal(before.counts.historyRows,2);
 const original=async()=>({masters:(await DB.prepare('SELECT * FROM editor_components ORDER BY id').all()).results,history:(await DB.prepare('SELECT * FROM editor_component_revisions ORDER BY component_id,revision').all()).results});
 const originalRows=await original(),ddl=exactHistoryDDL(migration);assert.equal(ddl.length,2);assert.throws(()=>exactHistoryDDL(migration+' '));
 // Intentionally invalid second statement in isolated fixture must roll back DROP.
 await assert.rejects(DB.batch([DB.prepare(ddl[0]),DB.prepare('CREATE TRIGGER broken')]));
 assert.deepEqual(await sample(),before);assert.deepEqual(await original(),originalRows);
 const out=await DB.batch(ddl.map(sql=>DB.prepare(sql)));assert.equal(out.length,2);assert.ok(out.every(o=>o.success));const after=await sample();assert.equal(after.schema[guard].sha256,newGuardSha);assert.equal(after.counts.marker,0);assert.deepEqual(await original(),originalRows);
 const schemaRows=(await DB.prepare(schemaSql).all()).results,marker=guardedHistoryMarker({before,schemaRows,counts:after.counts});
 // Stale observation cannot insert a marker. Then exact fresh sample succeeds.
 assert.throws(()=>guardedHistoryMarker({before,schemaRows,counts:{...after.counts,masterRows:after.counts.masterRows+1}}));
 const stale=guardedHistoryMarker({before:{...before,counts:{...before.counts,masterRows:before.counts.masterRows+1}},schemaRows,counts:{...after.counts,masterRows:after.counts.masterRows+1}});
 assert.equal((await DB.prepare(stale.sql).bind(...stale.params).run()).meta.changes,0);
 assert.equal((await DB.prepare(marker.sql).bind(...marker.params).run()).meta.changes,1);
 assert.equal((await DB.prepare(marker.sql).bind(...marker.params).run()).meta.changes,0);
 const marked=await sample();assert.equal(marked.counts.marker,1);assert.equal(marked.counts.ledgerRows,95);assert.deepEqual(await original(),originalRows);
 assert.equal(verifyHistoryObservations({before,after,marked}),true);
 assert.throws(()=>verifyHistoryObservations({before,after,marked:{...marked,counts:{...marked.counts,masterRows:marked.counts.masterRows+1}}}));
 // Local synthetic proof shape only, no production proof file or pin.
 const receipt={version:1,stage:'production-0143-only',sourceCommit:'a'.repeat(40),migrationSha256,ownerApprovalVerified:true,atomicBatchVerified:true,recoveryPointVerified:true,approvedBackupVerified:true,observedAt:'2026-12-29T00:00:00.000Z',before,after,marked};
 const raw=JSON.stringify(receipt);assert.equal(validProductionHistoryProof(raw,null),false);assert.equal(validProductionHistoryProof(raw,sha(raw)),true);assert.equal(validProductionHistoryProof(raw+' ',sha(raw)),false);receipt.atomicBatchVerified=false;const negative=JSON.stringify(receipt);assert.equal(validProductionHistoryProof(negative,sha(negative)),false);
});
