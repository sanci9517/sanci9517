import assert from "node:assert/strict";
import test from "node:test";
import { FORM_UPLOAD_MIME_TYPES, MAX_FORM_UPLOAD_BYTES, normalizeFormUploadDisplayName, validateFormUpload } from "../src/core/forms-upload-policy.ts";

function png() {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  bytes.set([0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 8);
  bytes.set([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0], 16);
  return bytes;
}

function webp() {
  const bytes = new Uint8Array(20);
  bytes.set([0x52, 0x49, 0x46, 0x46, 12, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);
  return bytes;
}

const pdf = () => new TextEncoder().encode("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF");
const jpeg = () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);

test("upload MIME allowlist is narrow and recognizes declared types only from matching signatures", () => {
  assert.deepEqual(FORM_UPLOAD_MIME_TYPES, ["image/jpeg", "image/png", "image/webp", "application/pdf"]);
  for (const [bytes, mime, name] of [
    [jpeg(), "image/jpeg", "portrait.jpg"],
    [png(), "image/png", "portrait.png"],
    [webp(), "image/webp", "portrait.webp"],
    [pdf(), "application/pdf", "brief.pdf"]
  ]) {
    const result = validateFormUpload(bytes, mime, name);
    assert.equal(result.ok, true, mime);
    assert.equal(result.value.mimeType, mime);
    assert.equal(result.value.sizeBytes, bytes.byteLength);
    assert.equal(Object.hasOwn(result.value, "bytes"), false, "validation returns metadata only");
  }
});

test("unknown or mismatched declared MIME types fail closed", () => {
  assert.equal(validateFormUpload(pdf(), "text/html", "x.html").code, "UNSUPPORTED_FILE_TYPE");
  assert.equal(validateFormUpload(pdf(), "image/png", "x.png").code, "FILE_TYPE_MISMATCH");
  assert.equal(validateFormUpload(new TextEncoder().encode("<svg onload=alert(1)>"), "image/svg+xml", "x.svg").code,
    "UNSUPPORTED_FILE_TYPE");
  assert.equal(validateFormUpload(new TextEncoder().encode("MZ\x00\x00"), "application/pdf", "x.pdf").code,
    "FILE_TYPE_MISMATCH");
});

test("empty, truncated and structurally impossible signatures are rejected", () => {
  assert.equal(validateFormUpload(new Uint8Array(), "image/png", "x.png").code, "INVALID_FILE");
  assert.equal(validateFormUpload(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), "image/png", "x.png").code,
    "FILE_TYPE_MISMATCH");
  assert.equal(validateFormUpload(new TextEncoder().encode("%PDF-1.7"), "application/pdf", "x.pdf").code,
    "FILE_TYPE_MISMATCH");
  const impossible = webp();
  impossible[4] = 0xff;
  assert.equal(validateFormUpload(impossible, "image/webp", "x.webp").code, "FILE_TYPE_MISMATCH");
  assert.equal(validateFormUpload([1, 2, 3], "image/jpeg", "x.jpg").code, "INVALID_FILE");
});

test("file size is bounded inclusively at 5 MiB", () => {
  const max = new Uint8Array(MAX_FORM_UPLOAD_BYTES);
  max.set(new TextEncoder().encode("%PDF-1.7\n"));
  max.set(new TextEncoder().encode("%%EOF"), max.length - 5);
  const accepted = validateFormUpload(max, "application/pdf", "large.pdf");
  assert.equal(accepted.ok, true);
  assert.equal(accepted.value.sizeBytes, 5 * 1024 * 1024);
  const tooLarge = new Uint8Array(MAX_FORM_UPLOAD_BYTES + 1);
  assert.equal(validateFormUpload(tooLarge, "application/pdf", "large.pdf").code, "FILE_TOO_LARGE");
});

test("display names are Unicode-normalized, path-free, control-free and length-bounded", () => {
  assert.equal(normalizeFormUploadDisplayName("../../alkotás.pdf"), "alkotás.pdf");
  assert.equal(normalizeFormUploadDisplayName("C:\\fakepath\\fájl.pdf"), "fájl.pdf");
  assert.equal(normalizeFormUploadDisplayName("  e\u0301\\bad\u0000\u202Ename.pdf  "), "badname.pdf");
  assert.equal(normalizeFormUploadDisplayName("x".repeat(121)), "x".repeat(120));
  assert.equal(normalizeFormUploadDisplayName("../.."), null);
  assert.equal(normalizeFormUploadDisplayName(null), null);
  assert.equal(validateFormUpload(pdf(), "application/pdf", "../../proposal.pdf").value.displayName, "proposal.pdf");
});
