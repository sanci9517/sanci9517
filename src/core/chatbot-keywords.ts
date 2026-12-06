/** Bounded literal chat keyword matching; never accept arbitrary regular expressions.
 * NFC + Unicode lowercase; letters/numbers/marks, underscore and hyphen are
 * word characters. Punctuation/emoji separate words. Accents remain significant.
 */
const WORD = /[\p{L}\p{N}\p{M}_-]+/gu;
const LITERAL = /^[\p{L}\p{N}][\p{L}\p{N}\p{M}_-]*$/u;
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
export const CHATBOT_KEYWORD_MAX_CODEPOINTS = 40;
export const CHATBOT_KEYWORD_COOLDOWN_MS = 60_000;
export function normalizeChatbotKeyword(value:unknown):string|null {
  if (typeof value !== "string" || value.length > 256 || CONTROL.test(value)) return null;
  const normalized=value.trim().normalize("NFC").toLowerCase().normalize("NFC");
  if (![...normalized].length || [...normalized].length>CHATBOT_KEYWORD_MAX_CODEPOINTS || !LITERAL.test(normalized) || /[_-]$/u.test(normalized)) return null;
  return normalized;
}
/** Compute ephemeral words once per bounded authenticated chat message. Do not retain them. */
export function chatbotKeywordWords(value:unknown):ReadonlySet<string> {
  if (typeof value !== "string" || value.length > 1000 || [...value].length > 500 || CONTROL.test(value)) return new Set();
  const normalized=value.normalize("NFC").toLowerCase().normalize("NFC");
  const words=new Set<string>();
  for(const match of normalized.matchAll(WORD)) {const word=normalizeChatbotKeyword(match[0]);if(word)words.add(word);}
  return words;
}
