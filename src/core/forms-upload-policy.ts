/**
 * Conservative content policy for the planned first-party Forms upload path.
 *
 * This module validates bytes before they are accepted for private storage. It
 * deliberately does not create object keys, authorize a form, or expose a
 * download route; those decisions belong to the bound Worker request path.
 */
export const MAX_FORM_UPLOAD_BYTES = 5 * 1024 * 1024;
export const FORM_UPLOAD_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf"
] as const;

export type FormUploadMimeType = typeof FORM_UPLOAD_MIME_TYPES[number];
export type FormUploadValidation =
  | { ok: true; value: { mimeType: FormUploadMimeType; sizeBytes: number; displayName: string } }
  | { ok: false; code: "INVALID_FILE" | "FILE_TOO_LARGE" | "UNSUPPORTED_FILE_TYPE" | "FILE_TYPE_MISMATCH" | "INVALID_FILE_NAME" };

const MIME_SET: ReadonlySet<string> = new Set(FORM_UPLOAD_MIME_TYPES);
const UTF8_CONTROLS_AND_BIDI = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;

/** Keep only a bounded display label; callers must generate storage keys independently. */
export function normalizeFormUploadDisplayName(input: unknown): string | null {
  if (typeof input !== "string") return null;
  let name = input.normalize("NFC").split(/[\\/]/u).at(-1) ?? "";
  name = name.replace(UTF8_CONTROLS_AND_BIDI, "").trim().replace(/[. ]+$/u, "");
  if (!name || name === "." || name === "..") return null;
  return Array.from(name).slice(0, 120).join("") || null;
}

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  return bytes.length >= signature.length && signature.every((byte, index) => bytes[index] === byte);
}

function endsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  const start = bytes.length - signature.length;
  return start >= 0 && signature.every((byte, index) => bytes[start + index] === byte);
}

function detectedMimeType(bytes: Uint8Array): FormUploadMimeType | null {
  if (bytes.length >= 6 && startsWith(bytes, [0xff, 0xd8, 0xff]) && endsWith(bytes, [0xff, 0xd9])) return "image/jpeg";
  if (bytes.length >= 33 && startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) &&
      bytes[8] === 0 && bytes[9] === 0 && bytes[10] === 0 && bytes[11] === 13 &&
      bytes[12] === 0x49 && bytes[13] === 0x48 && bytes[14] === 0x44 && bytes[15] === 0x52 &&
      (bytes[16] !== 0 || bytes[17] !== 0 || bytes[18] !== 0 || bytes[19] !== 0) &&
      (bytes[20] !== 0 || bytes[21] !== 0 || bytes[22] !== 0 || bytes[23] !== 0) &&
      bytes[24] >= 1 && bytes[24] <= 16 && bytes[25] <= 6) return "image/png";
  if (bytes.length >= 11 && startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]) &&
      bytes.subarray(Math.max(0, bytes.length - 1_024)).some((byte, index, tail) =>
        tail[index] === 0x25 && tail[index + 1] === 0x25 && tail[index + 2] === 0x45 &&
        tail[index + 3] === 0x4f && tail[index + 4] === 0x46)) return "application/pdf";
  if (bytes.length >= 20 && startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    const riffSize = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true);
    const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
    if (riffSize + 8 === bytes.byteLength && ["VP8 ", "VP8L", "VP8X"].includes(chunk)) return "image/webp";
  }
  return null;
}

/** Validate the declared media type against bytes and return metadata only. */
export function validateFormUpload(
  bytes: unknown,
  declaredMimeType: unknown,
  originalName: unknown
): FormUploadValidation {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) return { ok: false, code: "INVALID_FILE" };
  if (bytes.byteLength > MAX_FORM_UPLOAD_BYTES) return { ok: false, code: "FILE_TOO_LARGE" };
  if (typeof declaredMimeType !== "string" || !MIME_SET.has(declaredMimeType.trim().toLowerCase())) {
    return { ok: false, code: "UNSUPPORTED_FILE_TYPE" };
  }
  const detected = detectedMimeType(bytes);
  if (!detected || detected !== declaredMimeType.trim().toLowerCase()) {
    return { ok: false, code: "FILE_TYPE_MISMATCH" };
  }
  const displayName = normalizeFormUploadDisplayName(originalName);
  if (!displayName) return { ok: false, code: "INVALID_FILE_NAME" };
  return {
    ok: true,
    value: { mimeType: detected, sizeBytes: bytes.byteLength, displayName }
  };
}
