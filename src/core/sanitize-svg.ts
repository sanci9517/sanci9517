const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const MAX_SVG_BYTES = 512 * 1024;
const MAX_ELEMENTS = 5_000;
const MAX_DEPTH = 32;
const SVG_NS = "http://www.w3.org/2000/svg";

const ELEMENTS = new Set(["svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "title", "desc"]);
const ATTRIBUTES = new Set([
  "xmlns", "width", "height", "viewBox", "x", "y", "cx", "cy", "r", "rx", "ry", "x1", "y1", "x2", "y2",
  "points", "d", "fill", "fill-rule", "fill-opacity", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin",
  "stroke-miterlimit", "stroke-dasharray", "stroke-dashoffset", "stroke-opacity", "opacity", "transform"
]);
const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const LIST = /^[\s,+\-\d.eE]+$/;
const PATH = /^[\s,0-9+\-.eE MmLlHhVvCcSsQqTtAaZz]*$/;
const COLORS = new Set(["none", "currentColor", "black", "white", "red", "green", "blue", "gray", "grey", "orange", "purple", "yellow", "navy", "teal", "lime", "silver", "maroon", "fuchsia", "aqua"]);

function escapeText(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function decodeXmlText(value: string): string | null {
  let valid = true;
  const entityPattern = /&(?:amp|lt|gt|quot|apos|#(?:\d+|x[0-9a-f]+));/gi;
  if (value.replace(entityPattern,"").includes("&")) return null;
  const decoded = value.replace(entityPattern, entity => {
    const named: Record<string,string> = { "&amp;":"&", "&lt;":"<", "&gt;":">", "&quot;":'"', "&apos;":"'" };
    if (named[entity]) return named[entity];
    const hex = /^&#x([0-9a-f]+);$/i.exec(entity);
    const decimal = /^&#(\d+);$/.exec(entity);
    const point = hex ? Number.parseInt(hex[1],16) : decimal ? Number.parseInt(decimal[1],10) : NaN;
    if (!Number.isInteger(point) || point < 0x20 && ![9,10,13].includes(point) || point > 0x10ffff || point >= 0xd800 && point <= 0xdfff) {
      valid = false;
      return "";
    }
    return String.fromCodePoint(point);
  });
  if (!valid || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(decoded)) return null;
  return decoded;
}

function validNumber(value: string, min = -1_000_000, max = 1_000_000): boolean {
  if (!NUMBER.test(value)) return false;
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max;
}

function validColor(value: string): boolean {
  return COLORS.has(value) || /^#[0-9a-f]{3}(?:[0-9a-f]{3}|[0-9a-f]{5})?$/i.test(value);
}

function validTransform(value: string): boolean {
  if (!value) return false;
  const expression = /(matrix|translate|scale|rotate)\(([^()]*)\)/gy;
  let at = 0;
  while (at < value.length) {
    while (/\s|,/.test(value[at] || "")) at++;
    expression.lastIndex = at;
    const match = expression.exec(value);
    if (!match) return false;
    const numbers = match[2].trim().split(/[\s,]+/);
    if (!numbers.length || numbers.some(number => !validNumber(number))) return false;
    const expected = match[1] === "matrix" ? [6] : match[1] === "translate" || match[1] === "scale" ? [1,2] : [1,3];
    if (!expected.includes(numbers.length)) return false;
    at = expression.lastIndex;
  }
  return true;
}

function validAttribute(name: string, value: string): boolean {
  if (!ATTRIBUTES.has(name) || /[<>\u0000-\u001f\u007f]/.test(value)) return false;
  if (name === "xmlns") return value === SVG_NS;
  if (["width", "height"].includes(name)) {
    const raw = value.endsWith("px") ? value.slice(0,-2) : value;
    return validNumber(raw, 0.000001, 8192);
  }
  if (name === "viewBox") {
    if (!LIST.test(value)) return false;
    const numbers = value.trim().split(/[\s,]+/);
    return numbers.length === 4 && numbers.every(n => validNumber(n)) && Number(numbers[2]) > 0 && Number(numbers[3]) > 0 && Number(numbers[2]) <= 8192 && Number(numbers[3]) <= 8192;
  }
  if (["fill", "stroke"].includes(name)) return validColor(value);
  if (["fill-rule"].includes(name)) return value === "nonzero" || value === "evenodd";
  if (["stroke-linecap"].includes(name)) return ["butt", "round", "square"].includes(value);
  if (["stroke-linejoin"].includes(name)) return ["miter", "round", "bevel"].includes(value);
  if (["opacity", "fill-opacity", "stroke-opacity"].includes(name)) return validNumber(value,0,1);
  if (name === "stroke-width" || name === "stroke-miterlimit") return validNumber(value,0,1024);
  if (name === "stroke-dashoffset") return validNumber(value);
  if (name === "stroke-dasharray") return value === "none" || LIST.test(value) && value.trim().split(/[\s,]+/).every(n=>validNumber(n,0,1_000_000));
  if (name === "d") return value.length <= 200_000 && PATH.test(value);
  if (name === "points") return value.length <= 100_000 && LIST.test(value) && value.trim().split(/[\s,]+/).every(n=>validNumber(n));
  if (name === "transform") return validTransform(value);
  return ["x","y","cx","cy","r","rx","ry","x1","y1","x2","y2"].includes(name) && validNumber(value);
}

function parseAttributes(source: string): Map<string,string> | null {
  const attributes = new Map<string,string>();
  let rest = source;
  while (rest.trim()) {
    const match = /^\s+([A-Za-z][A-Za-z0-9-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(rest);
    if (!match || attributes.has(match[1])) return null;
    const value = decodeXmlText(match[2] ?? match[3] ?? "");
    if (value === null || !validAttribute(match[1],value)) return null;
    attributes.set(match[1],value);
    rest = rest.slice(match[0].length);
  }
  return attributes;
}

/** Returns a canonical, restricted SVG image or null. No browser/DOM parser is
 * used in Workers: the accepted XML subset contains no script, CSS, URL,
 * namespace alias, external resource, entity declaration, or active element. */
export function sanitizeSvg(input: Uint8Array): Uint8Array | null {
  if (!input.length || input.length > MAX_SVG_BYTES) return null;
  let source: string;
  try { source = decoder.decode(input); } catch { return null; }
  if (source.charCodeAt(0) === 0xfeff) return null;
  source = source.trim();
  if (!/^<svg(?:\s|>)/.test(source) || /<!|<\?|\]\]>/.test(source)) return null;
  const output: string[] = [];
  const stack: string[] = [];
  const token = /<([^<>]+)>/g;
  let cursor = 0, count = 0, rootSeen = false, rootClosed = false;
  let textOnly: string | null = null;
  for (let match; (match = token.exec(source));) {
    const text = source.slice(cursor,match.index);
    cursor = token.lastIndex;
    if (textOnly) {
      const decoded = decodeXmlText(text);
      if (decoded === null) return null;
      output.push(escapeText(decoded));
      const closingText = /^\s*\/\s*([A-Za-z][A-Za-z0-9]*)\s*$/.exec(match[1]);
      if (!closingText || closingText[1] !== textOnly) return null;
    } else if (text.trim()) return null;
    const body = match[1];
    const closing = /^\s*\/\s*([A-Za-z][A-Za-z0-9]*)\s*$/.exec(body);
    if (closing) {
      const name = closing[1];
      if (stack.at(-1) !== name || !ELEMENTS.has(name)) return null;
      if (name === "title" || name === "desc") textOnly = null;
      stack.pop();
      output.push(`</${name}>`);
      if (!stack.length) rootClosed = true;
      continue;
    }
    const open = /^\s*([A-Za-z][A-Za-z0-9]*)([\s\S]*?)(\/?)\s*$/.exec(body);
    if (!open) return null;
    const name = open[1], attrs = parseAttributes(open[2]);
    const selfClosing = open[3] === "/";
    if (!attrs || !ELEMENTS.has(name) || rootClosed || ++count > MAX_ELEMENTS || stack.length >= MAX_DEPTH) return null;
    if (!rootSeen) {
      if (name !== "svg" || stack.length || attrs.get("xmlns") !== SVG_NS || !attrs.has("viewBox")) return null;
      rootSeen = true;
    } else if (name === "svg" || !stack.length || ["title","desc"].includes(name) && textOnly) return null;
    if ((name === "title" || name === "desc") && (selfClosing || textOnly || stack.at(-1) === "title" || stack.at(-1) === "desc")) return null;
    if (attrs.has("xmlns") && name !== "svg") return null;
    if (name === "path" && !attrs.has("d") || name === "circle" && (!attrs.has("r") || !attrs.has("cx") || !attrs.has("cy")) || name === "rect" && (!attrs.has("width") || !attrs.has("height")) || name === "ellipse" && (!attrs.has("rx") || !attrs.has("ry"))) return null;
    const serialized = [...attrs].sort(([a],[b])=>a.localeCompare(b)).map(([key,value])=>` ${key}="${escapeText(value).replaceAll('"',"&quot;")}"`).join("");
    output.push(`<${name}${serialized}${selfClosing?"/":""}>`);
    if (!selfClosing) {
      stack.push(name);
      if (name === "title" || name === "desc") textOnly = name;
    } else if (!stack.length) rootClosed = true;
  }
  if (cursor < source.length && source.slice(cursor).trim()) return null;
  if (!rootSeen || !rootClosed || stack.length || textOnly) return null;
  return encoder.encode(output.join(""));
}
