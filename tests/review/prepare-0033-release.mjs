/**
 * WEB-020 Forms uploads: review-only, resumable production D1 installation.
 * Emits standalone, idempotent statements; it never connects to Cloudflare.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

export const MIGRATION_NAME = "0033_forms_submission_uploads.sql";
export const CANDIDATE_SHA256 = "405e28c18c9112724b9f82acad0d11cc8add423be1457d69dd1735771237b3f8";
export const EXPECTED_OBJECTS = Object.freeze([
  "idx_form_submissions_upload_scope", "idx_pages_upload_scope", "form_submission_uploads",
  "idx_form_submission_uploads_pending_expiry", "idx_form_submission_uploads_submission"
]);

const sourceUrl = new URL("../../scripts/pending/0033_forms_submission_uploads.sql", import.meta.url);

function normalizedSource() {
  const source = readFileSync(sourceUrl, "utf8");
  if (createHash("sha256").update(source).digest("hex") !== CANDIDATE_SHA256) {
    throw new Error("WEB-020 0033 candidate SHA-256 changed; independent review required");
  }
  const body = source.split("\n").filter(line => !line.trimStart().startsWith("--")).join("\n");
  const statements = body.split(";").map(statement => statement.trim()).filter(Boolean);
  if (statements.length !== EXPECTED_OBJECTS.length || statements.some(statement =>
    !/^CREATE (?:TABLE|(?:UNIQUE )?INDEX)\b/i.test(statement) ||
    /^\s*(?:DROP|DELETE|ALTER|UPDATE|INSERT|REPLACE)\b/im.test(statement))) {
    throw new Error("WEB-020 0033 candidate must remain five additive CREATE statements");
  }
  const actualNames = statements.map(statement => statement.match(/^CREATE (?:TABLE|(?:UNIQUE )?INDEX)\s+(?:IF NOT EXISTS\s+)?([a-z0-9_]+)/i)?.[1]);
  if (JSON.stringify(actualNames) !== JSON.stringify(EXPECTED_OBJECTS)) {
    throw new Error("WEB-020 0033 candidate object set/order changed; independent review required");
  }
  return statements.map(expected => ({
    expected,
    idempotent: expected
      .replace(/^CREATE TABLE\s+/i, "CREATE TABLE IF NOT EXISTS ")
      .replace(/^CREATE UNIQUE INDEX\s+/i, "CREATE UNIQUE INDEX IF NOT EXISTS ")
      .replace(/^CREATE INDEX\s+/i, "CREATE INDEX IF NOT EXISTS ")
  }));
}

/** Returns exact idempotent CREATEs followed by a guarded 0033 ledger activation. */
export function build0033ReleaseStatements() {
  const statements = normalizedSource();
  const activation = [
    `INSERT INTO d1_migrations(name) SELECT '${MIGRATION_NAME}'`,
    "WHERE (SELECT COUNT(*) FROM d1_migrations)=38",
    " AND (SELECT name FROM d1_migrations ORDER BY id DESC LIMIT 1)='0032_forms_service.sql'",
    ` AND NOT EXISTS(SELECT 1 FROM d1_migrations WHERE name='${MIGRATION_NAME}')`,
    ...statements.map(({ expected, idempotent }) => {
      const name = idempotent.match(/^CREATE (?:TABLE|(?:UNIQUE )?INDEX) IF NOT EXISTS\s+([a-z0-9_]+)/i)[1];
      return ` AND EXISTS(SELECT 1 FROM sqlite_master WHERE name='${name}' AND sql='${expected.replace(/'/g, "''")}')`;
    }),
    " AND NOT EXISTS(SELECT 1 FROM pragma_foreign_key_check)",
    ";"
  ].join("\n");
  return [...statements.map(({ idempotent }) => idempotent), activation];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3 || process.argv[2] !== "--print") {
    process.stderr.write("Usage: node tests/review/prepare-0033-release.mjs --print (sequential idempotent D1 statement plan)\n");
    process.exitCode = 2;
  } else {
    process.stdout.write(JSON.stringify({ mode: "sequential-idempotent", statements: build0033ReleaseStatements().map(sql => ({ sql })) }, null, 2) + "\n");
  }
}
