import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { mediaFontFaceRule, normalizeMediaFontFace } from "../public/editor-v2/core/font-registry.js";

const name = "0079_media_font_face_descriptors.sql";
const path = `scripts/pending/${name}`;
const sql = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("0079 is exact-hash-pinned after its verified additive production apply", () => {
  const ledger = JSON.parse(readFileSync(new URL("../scripts/d1/manual-migrations.json", import.meta.url), "utf8"));
  const entry = ledger.find(row => row.name === name);
  assert.deepEqual(entry, { name, path, sha256: createHash("sha256").update(sql).digest("hex") });
  assert.equal(JSON.parse(readFileSync(new URL("../scripts/d1/review-only-candidates.json", import.meta.url), "utf8")).some(row => row.name === name), false);
  assert.equal(readdirSync(new URL("../migrations/", import.meta.url)).includes(name), false);
  assert.doesNotMatch(sql, /\b(?:DROP\s+(?:TABLE|INDEX|TRIGGER)|DELETE\s+FROM|UPDATE\s+[a-z_]+\s+SET)\b/i);
});

test("0079 gives existing fonts a safe static default and fences descriptor writes", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("CREATE TABLE media(id TEXT PRIMARY KEY,mime_type TEXT NOT NULL); INSERT INTO media VALUES('existing','font/woff2'),('image','image/png');");
    db.exec(sql);
    assert.deepEqual({ ...db.prepare("SELECT font_weight,font_style FROM media WHERE id='existing'").get() }, { font_weight: "400", font_style: "normal" });
    db.prepare("UPDATE media SET font_weight=?,font_style=? WHERE id='existing'").run("300 700", "italic");
    for (const weight of ["0", "1001", "700 300", "400 400", "400  700", "400;url(x)"]) assert.throws(() => db.prepare("UPDATE media SET font_weight=? WHERE id='existing'").run(weight), /INVALID_MEDIA_FONT_FACE/);
    for (const style of ["oblique", "normal;url(x)"]) assert.throws(() => db.prepare("UPDATE media SET font_style=? WHERE id='existing'").run(style), /INVALID_MEDIA_FONT_FACE/);
    assert.throws(() => db.prepare("UPDATE media SET font_style='italic' WHERE id='image'").run(), /INVALID_MEDIA_FONT_FACE/);
    assert.deepEqual({ ...db.prepare("SELECT font_weight,font_style FROM media WHERE id='existing'").get() }, { font_weight: "300 700", font_style: "italic" });
  } finally { db.close(); }
});

test("font face output accepts only numeric weight descriptors and the two supported styles", () => {
  const id="f1234567-89ab-4cde-8fab-0123456789ab";
  assert.deepEqual(normalizeMediaFontFace({fontWeight:"300 700",fontStyle:"italic"}),{fontWeight:"300 700",fontStyle:"italic"});
  assert.deepEqual(normalizeMediaFontFace({fontWeight:"700 300;url(x)",fontStyle:"italic;url(x)"}),{fontWeight:"400",fontStyle:"normal"});
  assert.match(mediaFontFaceRule(id,"/published-media/"+id,{fontWeight:"300 700",fontStyle:"italic"}),/font-style:italic;font-weight:300 700/);
  assert.equal(mediaFontFaceRule(id,'/published-media/'+id+'";color:red;/*',{fontWeight:"400"}),"");
});
