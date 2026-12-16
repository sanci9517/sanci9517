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
