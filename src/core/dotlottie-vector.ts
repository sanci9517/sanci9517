import { LOTTIE_VECTOR_LIMITS, parseLottieVector } from "../../public/editor-v2/core/lottie-vector.js";

// Import a strict single-animation subset of dotLottie v2; never store the
// archive, extract files onto disk or use the package's runtime configuration.
export const DOTLOTTIE_MIME = "application/zip+dotlottie";
export const DOTLOTTIE_MAX_BYTES = 128 * 1024;
const MANIFEST_MAX = 4096;
const invalid = (): never => { throw new TypeError("UNSUPPORTED_DOTLOTTIE_VECTOR"); };
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const idPattern = /^[A-Za-z0-9][A-Za-z0-9._ -]{0,79}$/;
const pathPattern = /^a\/[A-Za-z0-9][A-Za-z0-9._ -]{0,79}\.json$/;
const archiveMimes = new Set([DOTLOTTIE_MIME, "application/zip", "application/x-zip-compressed", "application/octet-stream"]);
export const dotLottieUploadMime = (mime: string | undefined | null) => !mime || archiveMimes.has(mime);

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

type Entry = { name: string; method: number; flags: number; crc: number; packed: number; size: number; offset: number; start: number; end: number };
async function expand(input: Uint8Array, entry: Entry): Promise<Uint8Array> {
  const compressed = input.subarray(entry.start, entry.end);
  let data: Uint8Array;
  if (entry.method === 0) {
    if (entry.packed !== entry.size) invalid();
    data = compressed;
  } else {
    // Do not trust the header's uncompressed size: enforce it while decoding.
    const source = new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(compressed); controller.close(); } });
    const reader = source.pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    data = new Uint8Array(entry.size);
    let written = 0;
    try {
      while (true) {
        const next = await reader.read();
        if (next.done) break;
        if (next.value.byteLength > data.byteLength - written) {
          await reader.cancel().catch(() => {});
          invalid();
        }
        data.set(next.value, written);
        written += next.value.byteLength;
      }
      if (written !== entry.size) invalid();
    } finally { reader.releaseLock(); }
  }
  if (crc32(data) !== entry.crc) invalid();
  return data;
}
function record(value: unknown, allowed: string[], required: string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  const v = value as Record<string, unknown>;
  if (Object.keys(v).some(k => !allowed.includes(k)) || required.some(k => !Object.hasOwn(v,k))) invalid();
  return v;
}

export async function importDotLottieVector(input: Uint8Array): Promise<Uint8Array> {
  if (input.length < 22 || input.length > DOTLOTTIE_MAX_BYTES) invalid();
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  const u16 = (p: number) => view.getUint16(p, true);
  const u32 = (p: number) => view.getUint32(p, true);
  // Exactly two files, optionally one explicit empty a/ directory, and a
  // contiguous central directory ending in a fixed EOCD.
  // Reject comments, extra fields, descriptors, ZIP64, encryption and overlays.
  const end = input.length - 22;
  const count=u16(end+10);
  if (u32(end) !== 0x06054b50 || u16(end+4) || u16(end+6) || u16(end+8) !== count || ![2,3].includes(count) || u16(end+20)) invalid();
  const directorySize = u32(end+12), directory = u32(end+16);
  if (directory < 60 || directory > end || directorySize !== end-directory) invalid();
  let p = directory;
  const entries = new Map<string, Entry>();
  for (let i=0; i<count; i++) {
    if (end-p < 46 || u32(p) !== 0x02014b50) invalid();
    const requiredVersion = u16(p+6), flags = u16(p+8), method = u16(p+10), crc = u32(p+16), packed = u32(p+20), size = u32(p+24);
    const nameLength = u16(p+28), extra = u16(p+30), comment = u16(p+32), disk = u16(p+34), offset = u32(p+42);
    // Only UTF-8 and Deflate compression-level bits (not data descriptors).
    if (requiredVersion < 10 || requiredVersion > 20 || (method===8 && requiredVersion!==20) || (flags & ~(0x0800 | (method===8?0x0006:0))) !== 0 || ![0,8].includes(method) || extra || comment || disk || nameLength < 1 || nameLength > 88 || end-p-46 < nameLength) invalid();
    const nameBytes = input.subarray(p+46,p+46+nameLength);
    if (!nameBytes.every(b=>b>=0x20 && b<=0x7e)) invalid();
    const name=decoder.decode(nameBytes);
    const isDirectory=name==="a/";
    if ((!isDirectory && name !== "manifest.json" && !pathPattern.test(name)) || entries.has(name) || size > (name === "manifest.json"?MANIFEST_MAX:LOTTIE_VECTOR_LIMITS.bytes)) invalid();
    if (isDirectory ? method!==0 || packed!==0 || size!==0 || crc!==0 : !packed || !size) invalid();
    // No directory/symlink/special-file entries even if their names match.
    const external = u32(p+38), unixType = (external >>> 16) & 0xf000;
    if (isDirectory ? (unixType!==0 && unixType!==0x4000) : (external&0x10) || (unixType!==0 && unixType!==0x8000)) invalid();
    if (offset > directory-30 || u32(offset)!==0x04034b50 || u16(offset+4)!==requiredVersion || u16(offset+6)!==flags || u16(offset+8)!==method || u32(offset+14)!==crc || u32(offset+18)!==packed || u32(offset+22)!==size || u16(offset+26)!==nameLength || u16(offset+28)!==0) invalid();
    const start = offset+30+nameLength;
    if (start>directory || packed>directory-start || !nameBytes.every((b,j)=>b===input[offset+30+j])) invalid();
    entries.set(name,{name,method,flags,crc,packed,size,offset,start,end:start+packed});
    p += 46+nameLength;
  }
  if (p!==end) invalid();
  const ordered=[...entries.values()].sort((a,b)=>a.offset-b.offset);
  if (ordered[0].offset!==0 || ordered.at(-1)?.end!==directory || ordered.some((entry,i)=>i>0&&ordered[i-1].end!==entry.offset)) invalid();
  if (count===3 && !entries.has("a/")) invalid();
  const manifestEntry=entries.get("manifest.json");
  if (!manifestEntry) return invalid();
  const manifest=record(JSON.parse(decoder.decode(await expand(input,manifestEntry))),["version","generator","animations","initial","themes","stateMachines"],["version","animations"]);
  if (manifest.version!=="2" || !Array.isArray(manifest.animations) || manifest.animations.length!==1) invalid();
  if (Object.hasOwn(manifest,"generator") && (typeof manifest.generator!=="string" || manifest.generator.length>160 || /[\x00-\x1f\x7f]/.test(manifest.generator))) invalid();
  for (const key of ["themes","stateMachines"]) if (Object.hasOwn(manifest,key) && (!Array.isArray(manifest[key]) || manifest[key].length!==0)) invalid();
  const animation=record((manifest.animations as unknown[])[0],["id","themes"],["id"]);
  if (typeof animation.id!=="string" || !idPattern.test(animation.id) || Object.hasOwn(animation,"themes") && (!Array.isArray(animation.themes)||animation.themes.length!==0)) invalid();
  if (Object.hasOwn(manifest,"initial")) {
    const initial=record(manifest.initial,["animation"],["animation"]);
    if (initial.animation!==animation.id) invalid();
  }
  const vector=entries.get(`a/${animation.id}.json`);
  if (!vector) return invalid();
  return new TextEncoder().encode(JSON.stringify(parseLottieVector(await expand(input,vector))));
}
