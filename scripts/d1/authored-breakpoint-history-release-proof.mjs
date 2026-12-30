// Read-only proof contract, no database/network runner. This module cannot
// establish that an observation came from production. The deploy gate also
// requires a code-reviewed exact digest pin of independently observed proof.
import {createHash} from 'node:crypto';
export const migrationName='0143_editor_component_authored_breakpoint_history.sql';
export const migrationPath='scripts/pending/'+migrationName;
export const migrationSha256='6739cc94545622984e6aab98131fa20b45c3070b236378ca57362b336d538e58';
export const guard='editor_component_history_insert_guard';
export const oldGuardSha='67646a46723f6c204700e6eac8f41374715fd60902b69a1d29911bfdbe35d5ee';
export const newGuardSha='afee9dd298625c80c83bf89626c02639f6562c6611617effbca2b7a7bb299046';
const unchangedTriggers={
 editor_component_history_capture_baseline:'d5fb957b2908bd4f2444f4b502c6740867bc1523e50b2950c7f763843e21db7b',
 editor_component_history_capture_change:'5b5142da3b391427a66d93698c3a10c3c91fbeb198540aa4eebab13bfdf41a61',
 editor_component_history_capture_create:'f075a6341eaf0ffc9669ca724c10a345e40b27c3dd185131564da91f05480d46',
 editor_component_history_master_insert_guard:'c6865e3195fa68f814dbd3892b2a49924abee7eafa0641725778cc385a9e13ce',
 editor_component_history_master_no_delete:'c51dd964f63eae09bc0b893de739091a4df898fbca7955f268fd6ebf18563fb4',
 editor_component_history_no_delete:'e9c1bf7f662ee222a23af805c86f629bc86fc9a6d6d2eb18f56484108a9ce36d',
 editor_component_history_no_update:'912908fc8c2825d5519e765b39e12850b726adba05d0b92b6b7763fcd997bf8c'
};
export const schemaSql="SELECT name,type,sql FROM sqlite_master WHERE tbl_name IN ('editor_components','editor_component_revisions') AND sql IS NOT NULL ORDER BY name";
export const countsSql=`SELECT
 (SELECT COUNT(*) FROM d1_migrations) AS ledgerRows,
 (SELECT COUNT(*) FROM d1_migrations WHERE name='0073_editor_component_revision_history.sql') AS priorMarker,
 (SELECT COUNT(*) FROM d1_migrations WHERE name='${migrationName}') AS marker,
 (SELECT COUNT(*) FROM editor_components) AS masterRows,
 (SELECT COUNT(*) FROM editor_components WHERE site_id IS NOT NULL) AS scopedMasters,
 (SELECT COALESCE(SUM(length(CAST(component_json AS BLOB))),0) FROM editor_components) AS masterBytes,
 (SELECT COUNT(*) FROM editor_components WHERE CASE WHEN json_valid(component_json) THEN json_extract(component_json,'$.version')=2 ELSE 0 END) AS v2Masters,
 (SELECT COUNT(*) FROM editor_component_revisions) AS historyRows,
 (SELECT COALESCE(SUM(snapshot_bytes),0) FROM editor_component_revisions) AS historyBytes,
 (SELECT COUNT(*) FROM editor_component_revisions WHERE json_extract(snapshot_json,'$.version')=2) AS v2History,
 (SELECT COUNT(*) FROM editor_component_revisions WHERE snapshot_bytes<>length(CAST(snapshot_json AS BLOB))) AS historyByteMismatch,
 (SELECT COUNT(*) FROM pragma_foreign_key_check('editor_component_revisions')) AS historyFkErrors`;
const sha=v=>createHash('sha256').update(v).digest('hex');
const SHA=/^[a-f0-9]{64}$/,GIT=/^[a-f0-9]{40}$/;
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
function fields(v,keys){return plain(v)&&Object.keys(v).sort().join('|')===[...keys].sort().join('|')}
const requiredObjects={editor_components:'table',editor_component_revisions:'table',idx_editor_component_revisions_component:'index',idx_editor_component_revisions_site_bytes:'index',idx_editor_components_site_archive_updated:'index',[guard]:'trigger',...Object.fromEntries(Object.keys(unchangedTriggers).map(k=>[k,'trigger']))};
const countKeys=['ledgerRows','priorMarker','marker','masterRows','scopedMasters','masterBytes','v2Masters','historyRows','historyBytes','v2History','historyByteMismatch','historyFkErrors'];
const fail=()=>{throw Error('0143 exact history readiness observation mismatch');};
export function hashSchema(rows){if(!Array.isArray(rows)||rows.length>30)return fail();const out={};for(const r of rows){if(!fields(r,['name','type','sql'])||typeof r.name!=='string'||!/^([a-z][a-z0-9_]{0,100})$/.test(r.name)||Object.hasOwn(out,r.name)||Object.hasOwn(Object.prototype,r.name)||!['table','index','trigger'].includes(r.type)||typeof r.sql!=='string'||r.sql.length>30000)return fail();out[r.name]={type:r.type,sha256:sha(r.sql)};}return out;}
function checkSample(s,stage){if(!fields(s,['schema','counts'])||!plain(s.schema)||Object.keys(s.schema).length!==Object.keys(requiredObjects).length||!fields(s.counts,countKeys))return fail();for(const [name,type] of Object.entries(requiredObjects)){const x=s.schema[name];if(!fields(x,['type','sha256'])||x.type!==type||!SHA.test(x.sha256))return fail();}for(const [name,hash] of Object.entries(unchangedTriggers))if(s.schema[name].sha256!==hash)return fail();if(s.schema[guard].sha256!==(stage==='before'?oldGuardSha:newGuardSha))return fail();for(const n of Object.values(s.counts))if(!Number.isSafeInteger(n)||n<0)return fail();const c=s.counts;if(c.ledgerRows!==(stage==='marked'?95:94)||c.marker!==(stage==='marked'?1:0)||c.priorMarker!==1||c.v2Masters!==0||c.v2History!==0||c.historyByteMismatch!==0||c.historyFkErrors!==0||c.scopedMasters>c.masterRows)return fail();}
export function verifyHistoryTransition(before,after){checkSample(before,'before');checkSample(after,'after');for(const name of Object.keys(requiredObjects))if(name!==guard&&before.schema[name].sha256!==after.schema[name].sha256)return fail();for(const key of countKeys)if(before.counts[key]!==after.counts[key])return fail();return true;}
export function verifyHistoryObservations({before,after,marked}){verifyHistoryTransition(before,after);checkSample(marked,'marked');for(const name of Object.keys(requiredObjects))if(after.schema[name].sha256!==marked.schema[name].sha256)return fail();for(const key of countKeys)if(!['ledgerRows','marker'].includes(key)&&after.counts[key]!==marked.counts[key])return fail();return true;}
/** Strict receipt structure only. Provenance is deliberately external: no
 * production proof file exists until genuine independent live postflight and
 * exact owner action-time authorization. Synthetic samples cannot pass pin. */
export function validProductionHistoryProof(raw,pinnedSha){try{if(typeof raw!=='string'||!SHA.test(pinnedSha??'')||sha(raw)!==pinnedSha)return false;const p=JSON.parse(raw);if(!fields(p,['version','stage','sourceCommit','migrationSha256','ownerApprovalVerified','atomicBatchVerified','recoveryPointVerified','approvedBackupVerified','observedAt','before','after','marked'])||p.version!==1||p.stage!=='production-0143-only'||!GIT.test(p.sourceCommit)||p.migrationSha256!==migrationSha256||p.ownerApprovalVerified!==true||p.atomicBatchVerified!==true||p.recoveryPointVerified!==true||p.approvedBackupVerified!==true||typeof p.observedAt!=='string'||!Number.isFinite(Date.parse(p.observedAt))||new Date(p.observedAt).toISOString()!==p.observedAt)return false;return verifyHistoryObservations(p);}catch{return false;}}
/** Separate exact DDL statements for an atomic batch; no execution. */
export function exactHistoryDDL(raw){if(typeof raw!=='string'||sha(raw)!==migrationSha256)return fail();const body=raw.replace(/--[^\n]*/g,'').trim(),drop='DROP TRIGGER '+guard+';',create=body.slice(drop.length).trim();if(!body.startsWith(drop)||!create.startsWith('CREATE TRIGGER IF NOT EXISTS '+guard+'\n')||!create.endsWith('END;'))return fail();return [drop,create];}

/** Exact marker-only conditional insert plan, AFTER independently verified atomic
 * DDL and only while V2 admission is OFF. One result change required. */
export function guardedHistoryMarker({before,schemaRows,counts}){
 const schema=hashSchema(schemaRows);verifyHistoryTransition(before,{schema,counts});
 const compareCounts=countKeys.map(k=>"c."+k+" IS json_extract(?, '$."+k+"')").join(' AND ');
 const condition="(SELECT COUNT(*) FROM sqlite_master WHERE tbl_name IN ('editor_components','editor_component_revisions') AND sql IS NOT NULL)=CAST(? AS INTEGER) AND NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM sqlite_master m WHERE m.name=json_extract(j.value,'$.name') AND m.type=json_extract(j.value,'$.type') AND m.sql=json_extract(j.value,'$.sql')))";
 return {sql:"WITH c AS ("+countsSql+") INSERT INTO d1_migrations(name) SELECT ? FROM c WHERE "+compareCounts+" AND "+condition,params:[migrationName,...countKeys.map(()=>JSON.stringify(counts)),String(schemaRows.length),JSON.stringify(schemaRows)]};
}
