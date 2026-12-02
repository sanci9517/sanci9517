/**
 * DSN-010/011 registry: review-only, resumable additive D1 installation.
 * This emitter performs no network, DDL, or ledger mutation itself.
 * ALTER TABLE ADD COLUMN is deliberately NOT replayed. Each step must receive
 * a fresh SELECT-only `state` result of `missing` before executing exactly once.
 * `ready` means verify/skip; any other result blocks further statements.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

export const MIGRATION_NAME = "0034_editor_components_site_registry.sql";
export const CANDIDATE_SHA256 = "e773e8594bc8f7e7556d7623f3e89d8cffd909d93fc40b2b01ebc91549ca57ad";
const source = new URL("../../scripts/pending/0034_editor_components_site_registry.sql", import.meta.url);
const INDEX = "idx_editor_components_site_archive_updated";
const columnExists = name => `EXISTS(SELECT 1 FROM pragma_table_info('editor_components') WHERE name='${name}')`;
const exactSite = `EXISTS(SELECT 1 FROM pragma_table_info('editor_components') WHERE cid=5 AND name='site_id' AND type='TEXT' AND "notnull"=0 AND dflt_value IS NULL) AND EXISTS(SELECT 1 FROM pragma_foreign_key_list('editor_components') WHERE "table"='sites' AND "from"='site_id' AND "to"='id' AND on_delete='RESTRICT')`;
const exactRevision = `EXISTS(SELECT 1 FROM pragma_table_info('editor_components') WHERE cid=6 AND name='revision' AND type='INTEGER' AND "notnull"=1 AND dflt_value='1') AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='editor_components' AND instr(sql,'revision INTEGER NOT NULL DEFAULT 1 CHECK (typeof(revision)=''integer'' AND revision BETWEEN 1 AND 2147483647)')>0)`;
const exactArchive = `EXISTS(SELECT 1 FROM pragma_table_info('editor_components') WHERE cid=7 AND name='archived_at' AND type='TEXT' AND "notnull"=0 AND dflt_value IS NULL)`;
const indexExists = `EXISTS(SELECT 1 FROM sqlite_master WHERE type='index' AND name='${INDEX}')`;
const exactIndex = `EXISTS(SELECT 1 FROM sqlite_master WHERE type='index' AND name='${INDEX}' AND tbl_name='editor_components') AND (SELECT group_concat(name,',') FROM (SELECT name FROM pragma_index_info('${INDEX}') ORDER BY seqno))='site_id,archived_at,updated_at,id' AND (SELECT COUNT(*) FROM pragma_index_xinfo('${INDEX}') WHERE "key"=1 AND "desc"=1 AND name='updated_at')=1 AND (SELECT COUNT(*) FROM pragma_index_xinfo('${INDEX}') WHERE "key"=1 AND "desc"=1)=1`;
const originalColumns = `(SELECT group_concat(name,',') FROM (SELECT name FROM pragma_table_info('editor_components') WHERE cid<5 ORDER BY cid))='id,name,component_json,created_by,updated_at'`;
const stateSql = (exists, exact, missingCondition) => `SELECT CASE WHEN COALESCE((${originalColumns}),0)=0 THEN 'invalid' WHEN NOT (${exists}) AND (${missingCondition}) THEN 'missing' WHEN (${exact}) THEN 'ready' ELSE 'invalid' END AS state;`;
const columnCount = n => `(SELECT COUNT(*) FROM pragma_table_info('editor_components'))=${n}`;

export function build0034ReleasePlan() {
  const migration = readFileSync(source, "utf8");
  if (createHash("sha256").update(migration).digest("hex") !== CANDIDATE_SHA256) throw new Error("DSN-010/011 0034 candidate hash changed; independent review required");
  const statements = migration.split("\n").filter(line=>!line.trimStart().startsWith("--")).join("\n").split(";").map(s=>s.trim()).filter(Boolean);
  const expected = [
    "ALTER TABLE editor_components ADD COLUMN site_id TEXT REFERENCES sites(id) ON DELETE RESTRICT",
    "ALTER TABLE editor_components ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK (typeof(revision)='integer' AND revision BETWEEN 1 AND 2147483647)",
    "ALTER TABLE editor_components ADD COLUMN archived_at TEXT",
    `CREATE INDEX ${INDEX}\n  ON editor_components(site_id,archived_at,updated_at DESC,id)`
  ];
  if(JSON.stringify(statements)!==JSON.stringify(expected)) throw new Error("0034 must remain the four exact additive statements");
  const preflight = `SELECT (SELECT COUNT(*) FROM d1_migrations) AS ledger_rows,
    (SELECT name FROM d1_migrations ORDER BY id DESC LIMIT 1) AS ledger_latest,
    (SELECT COUNT(*) FROM editor_components) AS component_rows,
    (SELECT COUNT(*) FROM sites) AS sites,
    (${originalColumns}) AS original_columns_ready,
    (SELECT COUNT(*) FROM pragma_foreign_key_check) AS foreign_key_violations;`;
  const steps = [
    {object: "site_id",stateSql:stateSql(columnExists("site_id"), exactSite, columnCount(5))},
    {object: "revision",stateSql:stateSql(columnExists("revision"), exactRevision, `${columnCount(6)} AND (${exactSite})`)},
    {object: "archived_at",stateSql:stateSql(columnExists("archived_at"), exactArchive, `${columnCount(7)} AND (${exactSite}) AND (${exactRevision})`)},
    {object: INDEX,stateSql:stateSql(indexExists, exactIndex, `${columnCount(8)} AND (${exactSite}) AND (${exactRevision}) AND (${exactArchive})`)}
  ].map((step,index)=>({...step,sql:statements[index]+";"}));
  // The marker is the only activation. Legacy records deliberately keep NULL
  // scope, initial revision and NULL archive timestamp. It is not safe to
  // assign them to the currently observed site's identity by inference.
  const activation = `INSERT INTO d1_migrations(name) SELECT '${MIGRATION_NAME}'
    WHERE (SELECT COUNT(*) FROM d1_migrations)=39
      AND (SELECT name FROM d1_migrations ORDER BY id DESC LIMIT 1)='0033_forms_submission_uploads.sql'
      AND NOT EXISTS(SELECT 1 FROM d1_migrations WHERE name='${MIGRATION_NAME}')
      AND (${originalColumns})
      AND (SELECT COUNT(*) FROM pragma_table_info('editor_components'))=8
      AND (${exactSite}) AND (${exactRevision}) AND (${exactArchive}) AND (${exactIndex})
      AND NOT EXISTS(SELECT 1 FROM editor_components WHERE site_id IS NOT NULL OR revision<>1 OR archived_at IS NOT NULL)
      AND NOT EXISTS(SELECT 1 FROM pragma_foreign_key_check);`;
  const postflight = `SELECT (SELECT COUNT(*) FROM d1_migrations) AS ledger_rows,
    (SELECT name FROM d1_migrations ORDER BY id DESC LIMIT 1) AS ledger_latest,
    (SELECT COUNT(*) FROM d1_migrations WHERE name='${MIGRATION_NAME}') AS marker_rows,
    (SELECT COUNT(*) FROM editor_components) AS component_rows,
    (SELECT COUNT(*) FROM editor_components WHERE site_id IS NOT NULL OR revision<>1 OR archived_at IS NOT NULL) AS assigned_or_modified_legacy_rows,
    (SELECT COUNT(*) FROM pragma_foreign_key_check) AS foreign_key_violations,
    (${exactSite}) AS site_ready, (${exactRevision}) AS revision_ready, (${exactArchive}) AS archive_ready, (${exactIndex}) AS index_ready;`;
  return {migrationName:MIGRATION_NAME,sha256:CANDIDATE_SHA256,mode:"sequential-select-guarded-additive",preflight,steps,activation,postflight};
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  if(process.argv.length!==3||process.argv[2]!=="--print"){
    process.stderr.write("Usage: node tests/review/prepare-0034-release.mjs --print\n");process.exitCode=2;
  }else process.stdout.write(JSON.stringify(build0034ReleasePlan(),null,2)+"\n");
}
