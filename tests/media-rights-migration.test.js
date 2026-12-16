import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

test("0076 adds bounded asset provenance without changing existing ownership or content", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("CREATE TABLE media(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,alt_text TEXT NOT NULL DEFAULT '')");
    db.exec("INSERT INTO media(id,site_id) VALUES('existing','site-a')");
    db.exec(readFileSync(new URL("../scripts/pending/0076_media_rights_metadata.sql", import.meta.url), "utf8"));
    assert.deepEqual({ ...db.prepare("SELECT id,site_id,source_url,license,rights_holder FROM media").get() }, {
      id: "existing", site_id: "site-a", source_url: "", license: "", rights_holder: ""
    });
    db.prepare("UPDATE media SET source_url=?,license=?,rights_holder=? WHERE id=?").run("https://source.example/image", "CC BY 4.0", "Creator", "existing");
    assert.throws(() => db.prepare("UPDATE media SET source_url=? WHERE id=?").run("javascript:alert(1)", "existing"), /INVALID_MEDIA_RIGHTS_METADATA/);
    assert.throws(() => db.prepare("UPDATE media SET license=? WHERE id=?").run("L".repeat(121), "existing"), /INVALID_MEDIA_RIGHTS_METADATA/);
    assert.equal(db.prepare("SELECT source_url,license,rights_holder FROM media WHERE id='existing'").get().source_url, "https://source.example/image");
  } finally { db.close(); }
});

test("0077 adds unknown-by-default rights lifecycle fields and rejects invalid dates or states", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("CREATE TABLE media(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,alt_text TEXT NOT NULL DEFAULT '',rights_holder TEXT NOT NULL DEFAULT '',license TEXT NOT NULL DEFAULT '')");
    db.exec("INSERT INTO media(id,site_id,rights_holder,license) VALUES('existing','site-a','Creator','Own original')");
    db.exec(readFileSync(new URL("../scripts/pending/0077_media_rights_lifecycle.sql", import.meta.url), "utf8"));
    assert.deepEqual({ ...db.prepare("SELECT id,site_id,rights_holder,license,rights_expires_on,rights_consent_status FROM media").get() }, {
      id: "existing", site_id: "site-a", rights_holder: "Creator", license: "Own original", rights_expires_on: "", rights_consent_status: "unknown"
    });
    db.prepare("UPDATE media SET rights_expires_on=?,rights_consent_status=? WHERE id=?").run("2028-02-29", "granted", "existing");
    assert.throws(() => db.prepare("UPDATE media SET rights_expires_on=? WHERE id=?").run("2027-02-29", "existing"), /INVALID_MEDIA_RIGHTS_LIFECYCLE/);
    assert.throws(() => db.prepare("UPDATE media SET rights_consent_status=? WHERE id=?").run("unverified", "existing"), /INVALID_MEDIA_RIGHTS_LIFECYCLE/);
    assert.throws(() => db.prepare("INSERT INTO media(id,site_id,rights_expires_on) VALUES('bad','site-a','2026-13-01')").run(), /INVALID_MEDIA_RIGHTS_LIFECYCLE/);
    assert.equal(db.prepare("SELECT rights_expires_on,rights_consent_status FROM media WHERE id='existing'").get().rights_expires_on, "2028-02-29");
  } finally { db.close(); }
});

test("0078 adds an optional asset caption without changing existing media metadata", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("CREATE TABLE media(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,alt_text TEXT NOT NULL DEFAULT '',rights_holder TEXT NOT NULL DEFAULT '',license TEXT NOT NULL DEFAULT '',rights_expires_on TEXT NOT NULL DEFAULT '',rights_consent_status TEXT NOT NULL DEFAULT 'unknown')");
    db.exec("INSERT INTO media(id,site_id,alt_text) VALUES('existing','site-a','Leírás')");
    db.exec(readFileSync(new URL("../scripts/pending/0078_media_asset_caption.sql", import.meta.url), "utf8"));
    assert.deepEqual({ ...db.prepare("SELECT id,site_id,alt_text,caption FROM media").get() }, {
      id: "existing", site_id: "site-a", alt_text: "Leírás", caption: ""
    });
    db.prepare("UPDATE media SET caption=? WHERE id=?").run("Képaláírás", "existing");
    assert.throws(() => db.prepare("UPDATE media SET caption=? WHERE id=?").run("C".repeat(501), "existing"), /INVALID_MEDIA_CAPTION/);
    db.prepare("UPDATE media SET caption='' WHERE id='existing'").run();
    assert.equal(db.prepare("SELECT rights_consent_status FROM media WHERE id='existing'").get().rights_consent_status, "unknown");
  } finally { db.close(); }
});
