/** Bounded literal chat keyword/phrase matching; never accept arbitrary regular
 * expressions. NFC + Unicode lowercase; letters/numbers/marks, underscore and
 * hyphen are word characters. Accents remain significant. A phrase requires
 * consecutive valid whole words separated ONLY by Unicode space characters;
 * punctuation, emoji or an invalid token cannot bridge a multiword trigger.
 */
const WORD = /[\p{L}\p{N}\p{M}_-]+/gu;
const LITERAL = /^[\p{L}\p{N}][\p{L}\p{N}\p{M}_-]*$/u;
const SPACES = /^\p{Zs}+$/u;
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;
export const CHATBOT_KEYWORD_MAX_CODEPOINTS = 40;
export const CHATBOT_KEYWORD_MAX_WORDS = 5;
export const CHATBOT_KEYWORD_COOLDOWN_MS = 60_000;
const normalizedText=(value:string)=>value.normalize("NFC").toLowerCase().normalize("NFC");
const validWord=(word:string)=>LITERAL.test(word)&&! /[_-]$/u.test(word)&&[...word].length<=CHATBOT_KEYWORD_MAX_CODEPOINTS;
export function normalizeChatbotKeyword(value:unknown):string|null {
  if (typeof value !== "string" || value.length > 256 || CONTROL.test(value)) return null;
  const normalized=normalizedText(value.trim()).replace(/\p{Zs}+/gu," ");
  const words=normalized.split(" ");
  if (!normalized || [...normalized].length>CHATBOT_KEYWORD_MAX_CODEPOINTS || words.length>CHATBOT_KEYWORD_MAX_WORDS || !words.every(validWord)) return null;
  return normalized;
}
/** One bounded literal OR-group; pipe is a separator, never a regex.
 * Each phrase is independently NFC-normalized and exact whole-word matched. */
export function normalizeChatbotKeywordAliases(value:unknown):readonly string[]|null {
 if(typeof value!=="string"||value.length>1024||CONTROL.test(value))return null;
 const parts=value.split("|");if(parts.length<2||parts.length>8)return null;
 const phrases=parts.map(normalizeChatbotKeyword);
 if(phrases.some(p=>p===null)||new Set(phrases).size!==phrases.length)return null;
 return Object.freeze(phrases as string[]);
}
function tokens(value:unknown):{text:string;words:{word:string;start:number;end:number;valid:boolean}[]}|null {
  if (typeof value !== "string" || value.length > 1000 || [...value].length > 500 || CONTROL.test(value)) return null;
  const text=normalizedText(value);
  return {text,words:Array.from(text.matchAll(WORD),m=>({word:m[0],start:m.index,end:m.index+m[0].length,valid:validWord(m[0])}))};
}
/** Compute ephemeral whole words once per bounded authenticated chat message. Do not retain them. */
export function chatbotKeywordWords(value:unknown):ReadonlySet<string> {
  const parsed=tokens(value);return new Set(parsed?.words.filter(x=>x.valid).map(x=>x.word)??[]);
}
/** Also find contiguous literal phrases. At most five candidates per token,
 * every candidate ≤40 code points; an invalid/overlong token breaks a phrase.
 * Order of configured rules, not candidate order or phrase length, decides the
 * first match. No raw text or match candidates are persisted. */
export function chatbotKeywordCandidates(value:unknown):ReadonlySet<string> {
  const parsed=tokens(value),result=new Set<string>();if(!parsed)return result;
  const {text,words}=parsed;
  for(let i=0;i<words.length;i++){
    const first=words[i];if(!first.valid)continue;
    let candidate=first.word;result.add(candidate);
    for(let j=i+1;j<words.length&&j-i<CHATBOT_KEYWORD_MAX_WORDS;j++){
      const current=words[j];if(!current.valid||!SPACES.test(text.slice(words[j-1].end,current.start)))break;
      candidate+=" "+current.word;if([...candidate].length>CHATBOT_KEYWORD_MAX_CODEPOINTS)break;
      result.add(candidate);
    }
  }
  return result;
}
