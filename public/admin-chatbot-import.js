/**
 * Local, side-effect-free command migration preview (INT-011).
 * Nightbot custom commands: https://api-docs.nightbot.tv/#get-custom-commands
 * Nightbot alias chaining / user levels: https://docs.nightbot.tv/commands/commands
 * StreamElements local list format is documented in our UI, based on the
 * options in https://docs.streamelements.com/chatbot/commands/default/command;
 * this is NOT a claimed official StreamElements export schema.
 * This module never executes provider variables, reads credentials, accesses
 * the network, mutates the current draft or enables an imported command.
 */
import { normalizeCommandArgumentPolicy, argumentPolicyTemplateCompatible, normalizeChatbotReplyPool } from "./admin-chatbot-arguments.js?v=15-portable-v4";

export const MAX_CHATBOT_IMPORT_BYTES = 65536;
const MAX_COMMANDS = 200;
const MAX_ALIASES = 10;
const MAX_COOLDOWN = 86400;
const MAX_TEMPLATE_CHARS = 2000;
const MAX_TEMPLATE_VARIABLES = 24;
const MAX_CHAT_CHARS = 500;
// The workspace caps canonical, serialized drafts at 65536 chars. Leave
// space for server normalization of pre-existing partial editor records.
const MAX_PROJECTED_DRAFT_CHARS = 64512;
const TOKEN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/u;
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u;
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
const RESERVED = new Set(["kor", "kilep", "sor", "nyeremeny", "visszavon", "pont", "jutalmak", "bevalt", "bevált"]);
const NB_FIELDS = new Set(["_id", "createdAt", "updatedAt", "count", "name", "message", "coolDown", "userLevel", "alias", "enabled"]);
const SE_FIELDS = new Set(["_id", "id", "channel", "channelId", "createdAt", "updatedAt", "count", "command", "response", "accessLevel", "cooldown", "userCooldown", "aliases", "cost", "type", "onlineOnly", "offlineOnly", "enabled"]);
const SOURCES = new Set(["nightbot", "streamelements"]);
const PREFIX = /^[!?.#$%&*+:-]$/u;
const BRAND = { nightbot: "Nightbot", streamelements: "StreamElements" };
const ROLE_WARNING = "A szolgáltatói jogosultsági szintek nem azonosak. Csak az egyértelmű Twitch-szerepkör és a tulajdonos engedélyezett; aktiválás előtt ellenőrizd.";
const COUNT_WARNING = "A másik bot használati számlálója nem kerül át.";
const ARG_WARNING = "A nézői argumentumok szétválasztása eltérhet. Ha egy szükséges argumentum hiányzik, SANCI nem küld választ; ellenőrizd szimulációban.";
const CONTEXT_WARNING = "A csatorna/játék csak friss, hitelesített saját csatornaadatból érhető el. Ha nincs ilyen adat, SANCI nem küld találgatáson alapuló választ.";
const ENABLE_WARNING = "Biztonsági okból kikapcsolt parancsként kerül a piszkozatba.";
const REASONS = {
  row: "A rekord nem érvényes parancsobjektum.",
  trigger: "A parancs neve nem alakítható át pontos, ! előtagú ASCII parancssá.",
  aliases: "Az aliasoknak legfeljebb 10 különálló, pontos parancsnévnek kell lenniük.",
  reserved: "A parancs vagy alias a SANCI egyik beépített funkciójának fenntartott neve.",
  conflicting: "A parancs vagy alias ütközik egy meglévő piszkozatbeli paranccsal/aliasszal.",
  duplicated: "A fájlban ugyanaz a parancs- vagy aliasnév többször szerepel; az ütköző rekordok kimaradnak.",
  nbAlias: "A Nightbot másik parancsot meghívó aliasai nem azonosak a SANCI alternatív parancsneveivel; kézzel kell újraépíteni.",
  fields: "Ismeretlen beállítást tartalmaz. A működés vagy jogosultság nem változtatható meg észrevétlenül; kézi ellenőrzés szükséges.",
  roles: "A jogosultsági szint hiányzik vagy nem alakítható át biztonságosan Twitch-szerepkörré (például Regular vagy Super Moderator).",
  cooldown: "A cooldown hiányzik vagy érvénytelen. 0–86 400 közötti egész másodpercet adj meg; nem történik automatikus átváltás.",
  types: "Ez a válaszmód nem támogatott (például suttogás vagy megemlítés); nem alakítható nyilvános üzenetté.",
  availability: "Az élő/offline feltételek érvénytelenek vagy ellentmondanak egymásnak.",
  cost: "A külső hűségpontok és a SANCI pontok nem azonosak; az ilyen költségű parancsot kézzel kell beállítani.",
  template: "A válasz hiányzik, túl hosszú vagy nem megengedett vezérlőkaraktert tartalmaz.",
  action: "Chatművelet vagy másik parancs közvetlen hívása nem importálható egyszerű szöveges válaszként.",
  external: "Külső API-hívás, kódfuttatás vagy más állapotváltoztató szolgáltatói változó nem importálható.",
  variable: "Nem támogatott vagy eltérően működő változó szerepel a válaszban (például számláló-, célzott felhasználó- vagy külső adat). Kézzel alakítsd át.",
  capacity: "A piszkozat elérte a 200 parancsos korlátot.",
  draftSize: "A parancs hozzáadásával a piszkozat túl nagy lenne. Importálj kisebb csomagot vagy szabadíts fel helyet."
};

const own = (value, key) => Object.hasOwn(value, key);
const record = value => value !== null && typeof value === "object" && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const inRange = (value, max) => Number.isSafeInteger(value) && value >= 0 && value <= max;
const failure = (code, message) => ({ ok: false, code, message });

// Deliberately mirrors the exact-token ASCII/case behavior of
// src/core/chatbot-commands.ts, without folding Unicode confusables.
function token(value, prefix = "!", requirePrefix = false) {
  if (typeof value !== "string" || value.length > 64 || CONTROL.test(value)) return null;
  const clean = value.trim();
  if (requirePrefix && !clean.startsWith(prefix)) return null;
  const bare = clean.startsWith(prefix) ? clean.slice(1) : clean;
  return TOKEN.test(bare) ? bare.toLowerCase() : null;
}

// New compound routes are deliberately not portable in V1–V3.
// Occupied family roots still block importing a legacy parent/alias, while
// unrelated rows remain importable; no projected command loses its selector.
function compoundToken(value,prefix){
  if(typeof value!=="string"||value.length>66||CONTROL.test(value))return null;
  const clean=value.trim(),bare=clean.startsWith(prefix)?clean.slice(1):clean,parts=bare.split(/ +/u);
  return parts.length===2&&parts.every(p=>TOKEN.test(p))?parts.join(" ").toLowerCase():null;
}
function addOccupiedCommand(c,prefix,singles,families,compounds){
  const compound=compoundToken(c.trigger,prefix),aliases=c.aliases??[];
  if(compound){const root=compound.split(" ",1)[0];if(aliases.length||singles.has(root)||compounds.has(compound))return false;families.add(root);compounds.add(compound);return true;}
  for(const name of [c.trigger,...aliases]){const n=token(name,prefix);if(!n||singles.has(n)||families.has(n))return false;singles.add(n);}
  return true;
}

function readRole(source, level, warnings) {
  const roles = source === "nightbot"
    ? new Map([["everyone", []], ["subscriber", ["subscriber"]], ["twitch_vip", ["vip"]], ["moderator", ["moderator"]], ["owner", ["owner"]]])
    : new Map([[100, []], [250, ["subscriber"]], [400, ["vip"]], [500, ["moderator"]]]);
  if (!roles.has(level)) return null;
  const anyOf = roles.get(level);
  const ownerBypass = anyOf.length > 0 && anyOf[0] !== "owner";
  if (source === "streamelements" || ownerBypass) warnings.push(ROLE_WARNING);
  return { anyOf: [...anyOf], allOf: [], noneOf: [], ownerBypass };
}

/** Only variables actually supplied by the deployed command evaluator are
 * converted. Usage counters and uptime differ in format/window from the
 * foreign providers and are not mapped. Source semantics:
 * https://docs.nightbot.tv/variables/arguments
 * https://docs.nightbot.tv/variables/query
 * https://docs.nightbot.tv/variables/user
 * https://docs.nightbot.tv/variables/channel
 * https://docs.streamelements.com/chatbot/variables/args
 * https://docs.streamelements.com/chatbot/variables/sender
 * https://docs.streamelements.com/chatbot/variables/channel
 */
function convertTemplate(source, value, availability, warnings) {
  if (typeof value !== "string" || value.length > MAX_TEMPLATE_CHARS * 2 || CONTROL.test(value) || !value.trim() || [...value.normalize("NFC")].length > MAX_TEMPLATE_CHARS) return { error: REASONS.template };
  const message = value.normalize("NFC");
  // Native SANCI placeholders in a foreign provider response are ambiguous:
  // never turn literal foreign text into newly executable substitutions.
  if (message.includes("{{") || message.includes("}}")) return { error: REASONS.variable };
  if (/^[/.]/u.test(message.trim()) || /^![A-Za-z0-9_-]+(?:\s|$)/u.test(message.trim())) return { error: REASONS.action };
  if (/\$[({]\s*(?:urlfetch|customapi|eval|redeem|setgame|settitle|ai)(?:\b|[)}])/iu.test(message)) return { error: REASONS.external };
  let markers = 0, staticLength = 0, prior = 0, hasArgs = false, missingArgs = false, hasContext = false;
  let output = "";
  // Walk only flat, fully delimited tokens. A nested or unterminated token
  // remains in the literal span and is rejected, never partially executed.
  const expression = /\$\(([^()]*)\)|\$\{([^{}]*)\}/gu;
  for (const match of message.matchAll(expression)) {
    const literal = message.slice(prior, match.index);
    if (/\$[({]/u.test(literal) || /[\\$]$/u.test(literal)) return { error: REASONS.variable };
    output += literal;
    staticLength += [...literal].length;
    if (++markers > MAX_TEMPLATE_VARIABLES) return { error: REASONS.template };
    const name = match[1] ?? match[2];
    let target;
    if (source === "nightbot") {
      if (match[1] === undefined) return { error: REASONS.variable };
      if (name === "user") target = "user.display_name";
      else if (name === "channel") target = "channel.name";
      else if (name === "query") target = "args.text";
      else if (/^[1-9]$/u.test(name)) target = `args[${Number(name) - 1}]`;
    } else {
      if (name === "sender" || name === "source") target = "user.display_name";
      else if (name === "channel" || name === "channel.name") target = "channel.name";
      // Foreign command can expose the configured category when offline.
      // SANCI only provides a fresh live category, so preserve semantics
      // only for commands already restricted to online streams.
      else if ((name === "game" || name === "channel.game") && availability === "live") target = "stream.game";
      else if (name === "1:") target = "args.text";
      else if (/^(?:[1-9]|10)$/u.test(name)) target = `args[${Number(name) - 1}]`;
      // StreamElements $(user) may target the first argument rather than
      // the sender; never silently replace it with a different user.
    }
    if (!target) return { error: REASONS.variable };
    if (target === "channel.name" || target === "stream.game") hasContext = true;
    if (target.startsWith("args")) {
      hasArgs = true;
      missingArgs ||= target !== "args.text";
      // A raw argument must not become the beginning of a chat message:
      // StreamElements strips leading slash/dot, but SANCI arguments don't.
      if (!output.trim()) return { error: REASONS.action };
      // URL encoding semantics differ by provider. Require rebuilding any
      // argument directly inside a URL rather than importing a broken link.
      if (/https?:\/\/[^\s]*$/iu.test(output)) return { error: REASONS.variable };
    }
    output += `{{${target}}}`;
    prior = match.index + match[0].length;
  }
  const tail = message.slice(prior);
  if (/\$[({]/u.test(tail)) return { error: REASONS.variable };
  output += tail;
  staticLength += [...tail].length;
  if (staticLength > MAX_CHAT_CHARS || [...output].length > MAX_TEMPLATE_CHARS || !output.trim()) return { error: REASONS.template };
  if (hasArgs && (source === "streamelements" || missingArgs)) warnings.push(ARG_WARNING);
  if (hasContext) warnings.push(CONTEXT_WARNING);
  return { template: output };
}

function providerRow(source, item, trigger, aliases, warnings) {
  if (!record(item)) return { error: REASONS.row };
  if (!trigger) return { error: REASONS.trigger };
  if (aliases === null) return { error: REASONS.aliases };
  const isNb = source === "nightbot";
  if (Object.keys(item).some(key => !(isNb ? NB_FIELDS : SE_FIELDS).has(key))) return { error: REASONS.fields };
  if (own(item, "enabled") && typeof item.enabled !== "boolean") return { error: REASONS.fields };
  if (own(item, "count")) {
    if (!inRange(item.count, Number.MAX_SAFE_INTEGER)) return { error: REASONS.fields };
    if (item.count > 0) warnings.push(COUNT_WARNING);
  }
  // Nightbot's alias field means command chaining, not another trigger for
  // the same message. Do not copy the alias response as a standalone reply.
  if (isNb && own(item, "alias") && item.alias !== "" && item.alias !== null) return { error: REASONS.nbAlias };
  const roles = readRole(source, isNb ? item.userLevel : item.accessLevel, warnings);
  if (roles === null) return { error: REASONS.roles };
  const globalCooldownSeconds = isNb ? item.coolDown : item.cooldown;
  const userCooldownSeconds = isNb ? 0 : item.userCooldown;
  if (!inRange(globalCooldownSeconds, MAX_COOLDOWN) || !inRange(userCooldownSeconds, MAX_COOLDOWN)) return { error: REASONS.cooldown };
  let replyMode = "chat", availability = "always";
  if (!isNb) {
    if (own(item, "cost") && item.cost !== 0) return { error: REASONS.cost };
    if (own(item, "type")) {
      if (item.type === "reply") replyMode = "reply";
      else if (item.type !== "say") return { error: REASONS.types };
    }
    if (["onlineOnly", "offlineOnly"].some(key => own(item, key) && typeof item[key] !== "boolean") || (item.onlineOnly && item.offlineOnly)) return { error: REASONS.availability };
    if (item.onlineOnly) availability = "live";
    if (item.offlineOnly) availability = "offline";
  }
  const converted = convertTemplate(source, isNb ? item.message : item.response, availability, warnings);
  if (converted.error) return converted;
  return { command: {
    // ID assigned from validated ASCII trigger, never a provider identifier.
    trigger, aliases: [...aliases], category: BRAND[source], tags: ["import"], enabled: false,
    availability, roles, globalCooldownSeconds, userCooldownSeconds, pointsCost: 0,
    replyMode, template: converted.template, actionRef: null, locale: "hu"
  } };
}

/**
 * @param {"nightbot"|"streamelements"} source
 * @param {string} text UTF-8 JSON content from a user-selected file
 * @param {{prefix?:string, commands:Array<object>}} draft current local draft
 * @returns {{ok:true, source:string,commands:Array<object>,rows:Array<object>,counts:{ready:number,skipped:number},warnings:string[]}|{ok:false,code:string,message:string}}
 * Call again with the latest draft when applying; this function is a preview
 * and cannot reserve a name against a subsequently edited draft.
 */
export function previewChatbotCommandImport(source, text, draft) {
  if (!SOURCES.has(source)) return failure("INVALID_SOURCE", "Válassz Nightbot vagy StreamElements forrást.");
  if (typeof text !== "string" || text.length > MAX_CHATBOT_IMPORT_BYTES || new TextEncoder().encode(text).byteLength > MAX_CHATBOT_IMPORT_BYTES) return failure("FILE_TOO_LARGE", "Legfeljebb 64 KiB méretű JSON-fájl használható.");
  let payload;
  try { payload = JSON.parse(text.replace(/^\uFEFF/u, "")); }
  catch { return failure("INVALID_JSON", "A fájl nem érvényes JSON. Ellenőrizd a formátumot."); }
  let items, warnings = [];
  if (Array.isArray(payload)) items = payload;
  else if (record(payload) && Array.isArray(payload.commands)) {
    const rootFields = source === "nightbot" ? ["commands", "status", "_total"] : ["commands"];
    if (Object.keys(payload).some(key => !rootFields.includes(key)) || (own(payload, "status") && payload.status !== 200)) return failure("INVALID_FILE_SHAPE", "A fájl nem támogatott parancslista. Csak egyéni parancsokat tartalmazó JSON-listát válassz, belépési adatok nélkül.");
    items = payload.commands;
    if (own(payload, "_total")) {
      if (!inRange(payload._total, Number.MAX_SAFE_INTEGER) || payload._total < items.length) return failure("INVALID_FILE_SHAPE", "A fájl parancslistája és a megadott elemszám nem egyezik.");
      if (payload._total > items.length) warnings.push("A Nightbot szerint további rekordok is vannak. Csak a fájlban található parancsok kerülnek feldolgozásra.");
    }
  } else return failure("INVALID_FILE_SHAPE", "Nem található benne parancslista. A várt JSON egy lista vagy egy commands tömböt tartalmazó objektum.");
  if (items.length > MAX_COMMANDS) return failure("TOO_MANY_COMMANDS", "Egy fájlban legfeljebb 200 parancs dolgozható fel.");
  if (!record(draft) || !Array.isArray(draft.commands) || draft.commands.length > MAX_COMMANDS || (draft.prefix !== undefined && (typeof draft.prefix !== "string" || !PREFIX.test(draft.prefix)))) return failure("INVALID_DRAFT", "Az aktuális piszkozat érvénytelen; javítsd a parancsok listáját az import előtt.");
  const prefix = draft.prefix ?? "!";
  if (prefix !== "!") return failure("PREFIX_MISMATCH", "A migráció ! előtagú parancsokat kezel. A piszkozat eltérő előtagját nem változtatjuk meg automatikusan.");
  const existingTokens = new Set(), existingIds = new Set(),familyRoots=new Set(),compoundNames=new Set();
  for (const item of draft.commands) {
    if (!record(item) || typeof item.id !== "string" || !SAFE_ID.test(item.id) || existingIds.has(item.id) || (item.aliases !== undefined && (!Array.isArray(item.aliases) || item.aliases.length > MAX_ALIASES))) return failure("INVALID_DRAFT", "Az aktuális piszkozat parancsai vagy aliasai érvénytelenek. Javítsd őket az import előtt.");
    existingIds.add(item.id);
    if(!addOccupiedCommand(item,prefix,existingTokens,familyRoots,compoundNames))return failure("INVALID_DRAFT", "Az aktuális piszkozat érvénytelen vagy ütköző parancsnevet tartalmaz. Javítsd az import előtt.");
  }
  for(const root of familyRoots)existingTokens.add(root);
  // Preflight every valid trigger/alias, so a collision within the import is
  // never decided according to ordering (all conflicting rows are skipped).
  const seen = new Map();
  const candidates = items.map((item, index) => {
    const trigger = record(item) ? token(source === "nightbot" ? item.name : item.command, "!", source === "nightbot") : null;
    let aliases = [];
    if (source === "streamelements" && record(item) && own(item, "aliases")) {
      aliases = Array.isArray(item.aliases) && item.aliases.length <= MAX_ALIASES ? item.aliases.map(alias => token(alias)) : null;
      if (aliases && aliases.some(alias => alias === null)) aliases = null;
    }
    const names = [trigger, ...(aliases ?? [])].filter(Boolean);
    for (const name of names) seen.set(name, (seen.get(name) ?? 0) + 1);
    return { item, index, trigger, aliases, names };
  });
  const commands = [], rows = [];
  let projectedLength;
  try {
    // Account for canonical defaults inserted by the server into pre-existing
    // partial editor records, not just the raw JSON textarea length.
    const projectedExisting = draft.commands.map(command => ({
      aliases: [], category: "", tags: [], enabled: true, availability: "always",
      globalCooldownSeconds: 0, userCooldownSeconds: 0, pointsCost: 0,
      replyMode: "chat", template: null, actionRef: null, locale: "hu", ...command,
      roles: { anyOf: [], allOf: [], noneOf: [], ownerBypass: false, ...(command.roles ?? {}) }
    }));
    projectedLength = JSON.stringify({ ...draft, prefix, commands: projectedExisting }).length;
  }
  catch { return failure("INVALID_DRAFT", "A piszkozat nem érvényes JSON-szerkezet."); }
  for (const { item, index, trigger, aliases, names } of candidates) {
    const rowWarnings = [];
    const row = { index, trigger: trigger ? `!${trigger}` : `#${index + 1}`, status: "skipped", reason: "", warnings: rowWarnings };
    let reason;
    if (names.some(name => RESERVED.has(name))) reason = REASONS.reserved;
    else if (names.some(name => existingTokens.has(name))) reason = REASONS.conflicting;
    else if (names.some(name => seen.get(name) > 1)) reason = REASONS.duplicated;
    else {
      const result = providerRow(source, item, trigger, aliases, rowWarnings);
      if (result.error) reason = result.error;
      else if (draft.commands.length + commands.length >= MAX_COMMANDS) reason = REASONS.capacity;
      else {
        let id = `import-${source}-${trigger}`, suffix = 2;
        while (existingIds.has(id)) id = `import-${source}-${trigger}-${suffix++}`;
        const command = { id, ...result.command };
        // New records are already canonical; separators add one character.
        const nextLength = projectedLength + JSON.stringify(command).length + (draft.commands.length + commands.length ? 1 : 0);
        if (nextLength > MAX_PROJECTED_DRAFT_CHARS) reason = REASONS.draftSize;
        else {
          projectedLength = nextLength;
          existingIds.add(id);
          commands.push(command);
          row.status = "ready";
          reason = "Hozzáadható a piszkozathoz; ellenőrzésig kikapcsolva marad.";
          rowWarnings.push(ENABLE_WARNING);
        }
      }
    }
    row.reason = reason;
    rows.push(row);
  }
  return { ok: true, source, commands, rows, counts: { ready: commands.length, skipped: rows.length - commands.length }, warnings };
}

/** P1.2 portable projection. Versioned format, explicit allowlists and local
 * dependency references. Never an account backup: grants, identities, viewer
 * lists, balances, release/runtime state, privileged actions and unknown
 * fields are not copied. All additions are disabled and require separate
 * normal save/activation; server compiler remains authoritative. */
const PORTABLE_FORMAT = "sanci-chatbot-portable";
const PORTABLE_VERSIONS = [1,2,3,4];
const PORTABLE_COMMAND_KEYS = ["trigger","aliases","category","tags","availability","roles","globalCooldownSeconds","userCooldownSeconds","replyMode","template","locale"];
const PORTABLE_ROLES = ["viewer","owner","moderator","subscriber","vip","founder"];
const PORTABLE_MOD_ROLES = ["broadcaster","moderator","subscriber","vip","regular"];
const PORTABLE_VARIABLES = new Set(["clock.utc_date","clock.utc_time","clock.utc_iso","clock.unix_seconds","clock.budapest_date","clock.budapest_time","clock.utc_date_hu","clock.utc_time_hu","clock.utc_date_en","clock.utc_time_en","clock.budapest_date_hu","clock.budapest_time_hu","clock.budapest_date_en","clock.budapest_time_en","time.until","time.since","user.display_name","user.roles","user.login","user.id","channel.id","command.invoked","commands.public","args.text","args.count","args.mention","channel.name","channel.followers","channel.subscribers","site.url","schedule.next","command.count","stream.game","stream.title","stream.category_id","stream.uptime","stream.uptime_human","stream.uptime_human_en","random.choice","random.dice","random.number","math.add","math.sub","math.mul","math.div","text.repeat","math.round","text.url_encode","text.url_decode",...Array.from({length:10},(_,i)=>"args["+i+"]")]);
const PORTABLE_RULE_FIELDS = {
  caps:{minLetters:[3,500],minPercent:[50,100]},repetition:{minRun:[3,500]},symbol:{minCharacters:[3,500],minPercent:[50,100]},emote:{minEmotes:[2,500]},
  flood:{windowSeconds:[2,300],minMessages:[2,101]},duplicate:{windowSeconds:[2,300],minMessages:[2,101]},long:{maxCharacters:[1,500]}
};
const PORTABLE_TIMER_KEYS=["timezone","schedule","startAt","endAt","livePolicy","quietHours","activity","cooldownSeconds","maxLatenessSeconds","priority","rotation"];
const WORKSPACE_FLOW_LIMIT=40;
const PORTABLE_LIMITS = {commands:200,timers:30,faqs:WORKSPACE_FLOW_LIMIT,rules:32};
const PORTABLE_CONTROL = /[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;
const PORTABLE_SECRET = /(?:\b(?:oauth|bearer)\s*[:= ]\s*[A-Za-z0-9._~+\/-]{8,}|(?:[?&]|\b)(?:access[_-]?token|refresh[_-]?token|client[_-]?secret|api[_-]?key|password|token|secret)\s*[:=]\s*[^\s&]+|https?:\/\/[^\s/@]+:[^\s/@]+@)/iu;
const pOwn = (v, keys) => record(v) && Object.keys(v).every(k => keys.includes(k));
const pExact = (v, keys) => pOwn(v,keys) && keys.every(k=>own(v,k));
const pInt=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const pTime=v=>pInt(v,Date.UTC(2000,0,1),Date.UTC(2101,0,1)-1);
const pMinute=v=>pInt(v,0,1439);
const pText=(v,min,max)=>typeof v==="string"&&v.length<=max*2&&!PORTABLE_CONTROL.test(v)&&!PORTABLE_SECRET.test(v)&&[...v.normalize("NFC")].length>=min&&[...v.normalize("NFC")].length<=max?v.normalize("NFC"):null;
function pRoles(v,allowed){
  if(v===undefined)return [];
  return Array.isArray(v)&&v.length<=allowed.length&&v.every(r=>allowed.includes(r))&&new Set(v).size===v.length?v.slice():null;
}
function pTemplate(value,variables,limit=24){
  const text=pText(value,1,2000);if(!text||!text.trim()||/^[/.]/u.test(text.trim())||/\$[({]/u.test(text))return null;
  let pos=0,staticSize=0,names=[];
  while(pos<text.length){const start=text.indexOf("{{",pos),stray=text.indexOf("}}",pos);
    if(stray>=0&&(start<0||stray<start))return null;
    if(start<0){staticSize+=[...text.slice(pos)].length;break;}
    staticSize+=[...text.slice(pos,start)].length;
    const end=text.indexOf("}}",start+2),name=text.slice(start+2,end).trim();
    if(end<0||!variables.has(name)||names.length>=limit)return null;
    names.push(name);pos=end+2;
  }
  return staticSize<=500?{text,names}:null;
}
function pCommand(raw,prefix,source,version){
  const keys=version>=4?[...PORTABLE_COMMAND_KEYS,"argumentPolicy","replyPool"]:version>=2?[...PORTABLE_COMMAND_KEYS,"argumentPolicy"]:PORTABLE_COMMAND_KEYS;
  if(source?!pOwn(raw,[...keys,"id","enabled","pointsCost","actionRef","publicListed"]):!pExact(raw,keys))return null;
  if(source&&(typeof raw.id!=="string"||!SAFE_ID.test(raw.id)||raw.enabled!==undefined&&typeof raw.enabled!=="boolean"||raw.pointsCost!==undefined&&raw.pointsCost!==0||raw.actionRef!=null||raw.publicListed!==undefined&&typeof raw.publicListed!=="boolean"))return null;
  const trigger=token(raw.trigger,prefix),aliases=raw.aliases===undefined?[]:Array.isArray(raw.aliases)&&raw.aliases.length<=10?raw.aliases.map(t=>token(t,prefix)):null;
  if(!trigger||!aliases||aliases.some(x=>!x)||new Set([trigger,...aliases]).size!==aliases.length+1||prefix==="!"&&[trigger,...aliases].some(n=>RESERVED.has(n)))return null;
  const category=pText(raw.category===undefined?"":raw.category,0,64)?.trim(), tags=raw.tags===undefined?[]:raw.tags;
  if(category===undefined||!Array.isArray(tags)||tags.length>8)return null;
  const cleanTags=tags.map(t=>pText(t,1,32)?.trim());if(cleanTags.some(t=>!t)||new Set(cleanTags.map(t=>t.toLowerCase())).size!==cleanTags.length)return null;
  const role=raw.roles===undefined?{}:raw.roles,roleKeys=["anyOf","allOf","noneOf","ownerBypass"];
  if((source?!pOwn(role,roleKeys):!pExact(role,roleKeys))||role.ownerBypass!==undefined&&typeof role.ownerBypass!=="boolean")return null;
  const anyOf=pRoles(role.anyOf,PORTABLE_ROLES),allOf=pRoles(role.allOf,PORTABLE_ROLES),noneOf=pRoles(role.noneOf,PORTABLE_ROLES);
  if(!anyOf||!allOf||!noneOf||allOf.some(r=>noneOf.includes(r))||anyOf.length&&anyOf.every(r=>noneOf.includes(r)))return null;
  const availability=raw.availability===undefined?"always":raw.availability,replyMode=raw.replyMode===undefined?"chat":raw.replyMode,globalCooldownSeconds=raw.globalCooldownSeconds===undefined?0:raw.globalCooldownSeconds,userCooldownSeconds=raw.userCooldownSeconds===undefined?0:raw.userCooldownSeconds,locale=raw.locale===undefined?"hu":raw.locale,template=pTemplate(raw.template,PORTABLE_VARIABLES);
  if(!["always","live","offline"].includes(availability)||!["chat","reply"].includes(replyMode)||!inRange(globalCooldownSeconds,86400)||!inRange(userCooldownSeconds,86400)||typeof locale!=="string"||! /^[a-z]{2}(?:-[A-Z]{2})?$/u.test(locale)||!template||availability==="offline"&&template.names.some(n=>n.startsWith("stream.")))return null;
  if(template.names.some(n=>n==="time.until"||n==="time.since")&&(template.names.some(n=>n!=="time.until"&&n!=="time.since")||availability!=="always"))return null;
  // V2 explicitly declares the argument contract: null = legacy free input,
  // object = exact typed contract (including zero permitted fields). A source
  // record with an explicitly malformed policy must never become legacy.
  let argumentPolicy=null;
  if(version>=2&&own(raw,"argumentPolicy")&&(source||raw.argumentPolicy!==null)){
    argumentPolicy=normalizeCommandArgumentPolicy(raw.argumentPolicy);
    if(!argumentPolicy||!argumentPolicyTemplateCompatible(argumentPolicy,template.names)||
       argumentPolicy.fields.some(f=>f.kind==="choice"&&f.values.some(v=>!pText(v,1,40))))return null;
  }
  // V4 explicitly distinguishes no fixed pool (null) from bounded literal
  // owner content. A malformed source or imported pool must not downgrade
  // into an argument-based random choice.
  let replyPool=null;
  if(version>=4&&own(raw,"replyPool")&&(source||raw.replyPool!==null)){
    replyPool=normalizeChatbotReplyPool(raw.replyPool);
    if(!replyPool||raw.template!=="{{random.choice}}"||argumentPolicy!==null||raw.publicListed===true)return null;
  }
  return {trigger,aliases,category,tags:cleanTags,availability,roles:{anyOf,allOf,noneOf,ownerBypass:role.ownerBypass===true},globalCooldownSeconds,userCooldownSeconds,replyMode,template:template.text,locale,...(version>=2?{argumentPolicy}:{}),...(version>=4?{replyPool}:{})};
}
function pSchedule(v,source){
  if(!record(v))return null;
  if(v.kind==="interval"&&pExact(v,source?["kind","anchorAt","intervalSeconds"]:["kind","intervalSeconds"])&&(!source||pTime(v.anchorAt))&&pInt(v.intervalSeconds,60,604800))return {kind:"interval",intervalSeconds:v.intervalSeconds};
  if(v.kind==="weekly"&&pExact(v,["kind","weekdays","minuteOfDay"])&&Array.isArray(v.weekdays)&&v.weekdays.length>=1&&v.weekdays.length<=7&&v.weekdays.every(n=>pInt(n,0,6))&&new Set(v.weekdays).size===v.weekdays.length&&pMinute(v.minuteOfDay))return {kind:"weekly",weekdays:v.weekdays.slice().sort((a,b)=>a-b),minuteOfDay:v.minuteOfDay};
  if(v.kind==="once"&&pExact(v,["kind","localDate","minuteOfDay"])&&typeof v.localDate==="string"&&/^\d{4}-\d{2}-\d{2}$/u.test(v.localDate)&&pMinute(v.minuteOfDay)){
    const d=new Date(v.localDate+"T00:00:00.000Z");if(Number.isFinite(d.getTime())&&pTime(d.getTime())&&d.toISOString().slice(0,10)===v.localDate)return {kind:"once",localDate:v.localDate,minuteOfDay:v.minuteOfDay};
  }
  return null;
}
function pTimerCommand(c,live){
  return c&&c.argumentPolicy==null&&c.replyPool==null&&!c.roles.anyOf.length&&!c.roles.allOf.length&&!c.roles.noneOf.length&&!c.roles.ownerBypass&&c.replyMode==="chat"&&c.globalCooldownSeconds===0&&c.userCooldownSeconds===0&&
    (c.availability==="always"||live===(c.availability==="live"?"live-only":"offline-only"))&&!!pTemplate(c.template,new Set());
}
function pTimer(raw,commands,source){
  if(source?!pOwn(raw,[...PORTABLE_TIMER_KEYS,"id","revision","enabled","channelId","gameIds"]):!pExact(raw,PORTABLE_TIMER_KEYS))return null;
  if(source&&(typeof raw.id!=="string"||!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/u.test(raw.id)||typeof raw.enabled!=="boolean"||raw.channelId!=null||raw.gameIds!==undefined&&(!Array.isArray(raw.gameIds)||raw.gameIds.length)))return null;
  const timezone=raw.timezone;if(typeof timezone!=="string"||! /^[A-Za-z][A-Za-z0-9_+./-]{0,79}$/u.test(timezone))return null;
  try{new Intl.DateTimeFormat("en",{timeZone:timezone});}catch{return null;}
  const schedule=pSchedule(raw.schedule,source),startAt=raw.startAt??null,endAt=raw.endAt??null,livePolicy=raw.livePolicy===undefined?"always":raw.livePolicy;
  if(!schedule||startAt!==null&&!pTime(startAt)||endAt!==null&&!pTime(endAt)||startAt!==null&&endAt!==null&&startAt>=endAt||!["always","live-only","offline-only"].includes(livePolicy))return null;
  const q=raw.quietHours??null,a=raw.activity??null;
  if(q!==null&&(!pExact(q,["startMinute","endMinute"])||!pMinute(q.startMinute)||!pMinute(q.endMinute)||q.startMinute===q.endMinute)||a!==null&&(!pExact(a,["windowSeconds","minMessages","minContributors"])||!pInt(a.windowSeconds,60,3600)||!inRange(a.minMessages,10000)||!inRange(a.minContributors,10000)))return null;
  const cooldownSeconds=raw.cooldownSeconds===undefined?0:raw.cooldownSeconds,maxLatenessSeconds=raw.maxLatenessSeconds===undefined?180:raw.maxLatenessSeconds,priority=raw.priority===undefined?0:raw.priority,rotation=raw.rotation;
  if(!inRange(cooldownSeconds,604800)||!inRange(maxLatenessSeconds,3600)||!inRange(priority,100)||!pExact(rotation,["mode","items"])||!["sequential","random","weighted"].includes(rotation.mode)||!Array.isArray(rotation.items)||!pInt(rotation.items.length,1,20))return null;
  const items=[],ids=new Set();
  for(const item of rotation.items){
    if((source?!pOwn(item,["id","kind","value","weight"]):!pExact(item,["kind","value","weight"]))||source&&(typeof item.id!=="string"||!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/u.test(item.id)||ids.has(item.id)))return null;
    if(source)ids.add(item.id);
    const weight=item.weight===undefined?1:item.weight;if(!pInt(weight,1,100)||rotation.mode!=="weighted"&&weight!==1)return null;
    if(item.kind==="text"){const text=pTemplate(item.value,new Set())?.text.trim();if(!text)return null;items.push({kind:"text",value:text,weight});}
    else if(item.kind==="command"){const c=commands.get(item.value);if(!pTimerCommand(c,livePolicy))return null;items.push({kind:"command",value:c.trigger,weight});}
    else return null;
  }
  return {timezone,schedule,startAt,endAt,livePolicy,quietHours:q===null?null:{startMinute:q.startMinute,endMinute:q.endMinute},activity:a===null||!a.minMessages&&!a.minContributors?null:{windowSeconds:a.windowSeconds,minMessages:a.minMessages,minContributors:a.minContributors},cooldownSeconds,maxLatenessSeconds,priority,rotation:{mode:rotation.mode,items}};
}
function pKeyword(raw){
  const value=pText(raw,1,256);if(!value||raw.length>256)return null;
  const keyword=value.trim().normalize("NFC").toLowerCase().normalize("NFC").replace(/\p{Zs}+/gu," ");
  const words=keyword.split(" ");
  return [...keyword].length<=40&&words.length<=5&&words.every(w=>/^[\p{L}\p{N}][\p{L}\p{N}\p{M}_-]*$/u.test(w)&&! /[_-]$/u.test(w))?keyword:null;
}
function pFaq(v,source){
  let raw=v;
  if(source){
    if(!pOwn(v,["schemaVersion","id","revision","enabled","trigger","entry","nodes","edges"])||v.schemaVersion!==1||typeof v.enabled!=="boolean"||!pExact(v.trigger,["kind","reference"])||v.trigger.kind!=="chat.keyword"||!Array.isArray(v.nodes)||v.nodes.length!==1||!Array.isArray(v.edges)||v.edges.length||!pExact(v.nodes[0],["id","kind","action"])||v.nodes[0].id!==v.entry||v.nodes[0].kind!=="action"||!pExact(v.nodes[0].action,["kind","text"])||v.nodes[0].action.kind!=="chat.reply")return null;
    raw={keyword:v.trigger.reference,message:v.nodes[0].action.text};
  }
  if(!pExact(raw,["keyword","message"]))return null;
  const keyword=pKeyword(raw.keyword),message=typeof raw.message==="string"&&!/[{}]/u.test(raw.message.replaceAll("{{user.display_name}}",""))?pTemplate(raw.message,new Set(["user.display_name"]),16)?.text:null;
  return keyword&&message&&[...message].length<=500?{keyword,message}:null;
}

// V3 is the bounded managed keyword graph subset, not a generic flow backup.
// The manifest is closed: node IDs are package-local, and no external command,
// timer, viewer, provider, overlay or paid-state dependency is accepted.
const PORTABLE_FLOW_KEYS=["trigger","dependencies","entry","nodes","edges"];
const pFlowId=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/u.test(v)&&!["__proto__","prototype","constructor"].includes(v);
const PORTABLE_FLOW_ROLES=new Set(["role.owner","role.moderator","role.vip","role.subscriber"]);
const PORTABLE_FLOW_OPS=new Set(["eq","neq","lt","lte","gt","gte"]);
const PORTABLE_FLOW_REPLY=new Set(["user.display_name"]);
function pFlow(v,source){
  if(source){
    if(!pOwn(v,["schemaVersion","id","revision","enabled","trigger","entry","nodes","edges"])||v.schemaVersion!==1||!pFlowId(v.id)||v.id.length>123||typeof v.enabled!=="boolean"||own(v,"revision")&&!pInt(v.revision,1,Number.MAX_SAFE_INTEGER))return null;
  }else if(!pExact(v,PORTABLE_FLOW_KEYS))return null;
  if(!pExact(v.trigger,["kind","reference"])||v.trigger.kind!=="chat.keyword")return null;
  const keyword=pKeyword(v.trigger.reference);
  if(!keyword||!source&&keyword!==v.trigger.reference||!pFlowId(v.entry)||!Array.isArray(v.nodes)||!pInt(v.nodes.length,1,16)||!Array.isArray(v.edges)||v.edges.length>16)return null;
  const ids=new Map(),nodes=[],edges=[],outgoing=new Map();let actions=0;
  for(const [i,n] of v.nodes.entries()){
    if(!record(n)||!pFlowId(n.id)||ids.has(n.id))return null;
    const id="node-"+(i+1);
    if(!source&&n.id!==id)return null;
    ids.set(n.id,id);
    outgoing.set(id,[]);
    if(n.kind==="condition"){
      if(!pExact(n,["id","kind","variable","operator","value"]))return null;
      if(PORTABLE_FLOW_ROLES.has(n.variable)){
        if(typeof n.value!=="boolean"||!["eq","neq"].includes(n.operator))return null;
      }else if(n.variable!=="clock.minute"||!pMinute(n.value)||!PORTABLE_FLOW_OPS.has(n.operator))return null;
      nodes.push({id,kind:n.kind,variable:n.variable,operator:n.operator,value:n.value});
    }else if(n.kind==="chance"){
      if(!pExact(n,["id","kind","percent"])||!pInt(n.percent,0,100))return null;
      nodes.push({id,kind:n.kind,percent:n.percent});
    }else if(n.kind==="stop"){
      if(!pExact(n,["id","kind"]))return null;
      nodes.push({id,kind:n.kind});
    }else if(n.kind==="action"){
      if(++actions>8||!pExact(n,["id","kind","action"])||!pExact(n.action,["kind","text"])||n.action.kind!=="chat.reply")return null;
      const raw=n.action.text;
      if(typeof raw!=="string"||raw.length>1000||[...raw].length>500||/[{}]/u.test(raw.replaceAll("{{user.display_name}}",""))||!pTemplate(raw,PORTABLE_FLOW_REPLY,16))return null;
      // Preserve source text exactly, including intentional whitespace. The
      // managed planner applies its own canonical Twitch text rules at release.
      nodes.push({id,kind:n.kind,action:{kind:"chat.reply",text:raw}});
    }else return null;
  }
  if(!actions||!ids.has(v.entry))return null;
  const dependencies={nodes:nodes.map(n=>n.id),external:[]};
  if(!source&&(!pExact(v.dependencies,["nodes","external"])||!Array.isArray(v.dependencies.nodes)||v.dependencies.nodes.length!==dependencies.nodes.length||!v.dependencies.nodes.every((n,i)=>n===dependencies.nodes[i])||!Array.isArray(v.dependencies.external)||v.dependencies.external.length!==0))return null;
  const entry=ids.get(v.entry),byId=new Map(nodes.map(n=>[n.id,n])),labels=new Set();
  for(const e of v.edges){
    if(!pExact(e,["from","to","when"])||!ids.has(e.from)||!ids.has(e.to)||!["true","false"].includes(e.when))return null;
    const from=ids.get(e.from),to=ids.get(e.to),fromNode=byId.get(from),label=from+":"+e.when;
    if(!["condition","chance"].includes(fromNode.kind)||labels.has(label))return null;
    labels.add(label);outgoing.get(from).push(to);edges.push({from,to,when:e.when});
  }
  // Match the compiler's total branch budget and reject cycles, unreachable
  // nodes, dangling references and ambiguous transition labels. Never prune
  // an unsupported branch or reinterpret a partial graph as a literal FAQ.
  if(1+[...outgoing.values()].reduce((sum,list)=>sum+Math.max(0,list.length-1),0)>8)return null;
  const visiting=new Set(),visited=new Set();
  function visit(id){
    if(visiting.has(id))return false;
    if(visited.has(id))return true;
    visiting.add(id);
    for(const to of outgoing.get(id))if(!visit(to))return false;
    visiting.delete(id);visited.add(id);return true;
  }
  if(!visit(entry)||visited.size!==nodes.length)return null;
  return {trigger:{kind:"chat.keyword",reference:keyword},dependencies,entry,nodes,edges};
}
function pRule(v,source){
  if(!record(v)||!own(PORTABLE_RULE_FIELDS,v.kind))return null;
  const fields=PORTABLE_RULE_FIELDS[v.kind],keys=["kind","exemptRoles",...Object.keys(fields)];
  if(source?!pOwn(v,[...keys,"id","enabled","action","steps"]):!pExact(v,keys))return null;
  if(source&&(typeof v.id!=="string"||!SAFE_ID.test(v.id)||typeof v.enabled!=="boolean"||!pExact(v.action,["kind"])||v.action.kind!=="warn"||v.steps!==undefined&&(!Array.isArray(v.steps)||v.steps.length)))return null;
  const exemptRoles=pRoles(v.exemptRoles,PORTABLE_MOD_ROLES);if(!exemptRoles)return null;
  const row={kind:v.kind,exemptRoles};
  for(const [key,[min,max]] of Object.entries(fields)){if(!pInt(v[key],min,max))return null;row[key]=v[key];}
  return row;
}
function portableDraftShape(v){
  return record(v)&&typeof v.prefix==="string"&&PREFIX.test(v.prefix)&&Array.isArray(v.commands)&&v.commands.length<=200&&Array.isArray(v.timers)&&v.timers.length<=30&&Array.isArray(v.flows)&&v.flows.length<=WORKSPACE_FLOW_LIMIT&&record(v.moderation)&&Array.isArray(v.moderation.rules)&&v.moderation.rules.length<=32;
}
function portableResult(rows){const ready=rows.filter(r=>r.status==="ready").length;return {ready,skipped:rows.length-ready};}
function pRow(kind,index,good,reason,label=""){return {kind,index,status:good?"ready":"skipped",reason,label};}
const PORTABLE_SKIP="Nem hordozható, ismeretlen vagy jogosultságfüggő konfiguráció; kézi beállítás szükséges.";
const PORTABLE_COLLISION="Ütközés a csomagban vagy a célpiszkozatban; a rekord kimarad.";
const PORTABLE_DEPENDENCY="A hivatkozott csomagbeli parancs nem vihető át biztonságosan; az időzítő kimarad.";
function pCommands(input,prefix,source,occupied,rows,version){
  const projected=input.map(v=>pCommand(v,prefix,source,version)),seen=new Map(),ids=new Map();
  // Count tokens/IDs even in unsupported records: an invalid duplicate must
  // not decide which of two identically named entries survives.
  for(const v of input){
    if(!record(v))continue;
    for(const n of [v.trigger,...(Array.isArray(v.aliases)&&v.aliases.length<=10?v.aliases:[])]){const k=token(n,prefix)??compoundToken(n,prefix)?.split(" ",1)[0];if(k)seen.set(k,(seen.get(k)??0)+1);}
    if(source&&typeof v.id==="string")ids.set(v.id,(ids.get(v.id)??0)+1);
  }
  const commands=[];
  projected.forEach((v,i)=>{
    const label=v?v.trigger:"",collision=v&&([v.trigger,...v.aliases].some(n=>seen.get(n)!==1||occupied.has(n))||source&&ids.get(input[i].id)!==1);
    if(!v||collision){rows.push(pRow("commands",i,false,collision?PORTABLE_COLLISION:record(input[i])&&compoundToken(input[i].trigger,prefix)?"Az alparancs V1–V4 csomagban nem hordozható; kézzel kell létrehozni.":version<4&&record(input[i])&&own(input[i],"replyPool")?"A rögzített válaszlistához V4-csomag szükséges.":version===1&&record(input[i])&&own(input[i],"argumentPolicy")?"Nem hordozható a V1-ben: a típusos paraméterfeltételhez V2-csomag szükséges.":PORTABLE_SKIP,label));return;}
    commands.push({row:v,index:i,sourceId:source?input[i].id:v.trigger});rows.push(pRow("commands",i,true,v.replyPool?"Átvihető; "+v.replyPool.length+" rögzített saját válasz megmarad.":v.argumentPolicy?"Átvihető; a típusos paraméterfeltétel megmarad.":"Átvihető",label));
  });
  return commands;
}
/** Export a local, inspectable bundle. It intentionally omits original IDs
 * (including timer anchor/revision), allow/regular lists, mode and state. */
export function chatbotPortableExportVersion(draft){
  // Remain interoperable with old V1 consumers when no typed contract exists.
  // Never downgrade a typed (including malformed) source record by choosing V1.
  if(Array.isArray(draft?.commands)&&draft.commands.some(c=>record(c)&&own(c,"replyPool")))return 4;
  if(Array.isArray(draft?.flows)&&draft.flows.some(f=>!pFaq(f,true)&&pFlow(f,true)))return 3;
  return Array.isArray(draft?.commands)&&draft.commands.some(c=>record(c)&&own(c,"argumentPolicy"))?2:1;
}
export function createChatbotPortableBundle(draft,options={version:1}){
  if(!options||typeof options!=="object"||Array.isArray(options)||Object.keys(options).length!==1||!own(options,"version")||!PORTABLE_VERSIONS.includes(options.version))return failure("INVALID_PORTABLE_VERSION","Csak az 1-es, 2-es, 3-as és 4-es csomagverzió támogatott.");
  const version=options.version;
  if(!portableDraftShape(draft))return failure("INVALID_DRAFT","A helyi piszkozat szerkezete nem ellenőrizhető.");
  const rows=[],commands=pCommands(draft.commands,draft.prefix,true,new Set(),rows,version),byId=new Map(commands.map(c=>[c.sourceId,c.row]));
  const timers=[],faqs=[],flows=[],rules=[];
  draft.timers.forEach((v,i)=>{const row=pTimer(v,byId,true);rows.push(pRow("timers",i,!!row,row?"Átvihető; az intervallum új kezdőpontot kap.":PORTABLE_DEPENDENCY));if(row)timers.push(row);});
  const keywordCount=new Map(),sourceFlowIds=new Map();
  for(const f of draft.flows){
    const k=f?.trigger?.kind==="chat.keyword"?pKeyword(f.trigger.reference):null;
    if(k)keywordCount.set(k,(keywordCount.get(k)??0)+1);
    if(record(f)&&typeof f.id==="string")sourceFlowIds.set(f.id,(sourceFlowIds.get(f.id)??0)+1);
  }
  if(version>=3){
    // V3 keeps literal and conditional keywords in ONE ordered sequence:
    // separating the two would silently reorder first-match precedence.
    draft.flows.forEach((f,i)=>{
      const row=pFlow(f,true),k=row?.trigger.reference,valid=row&&keywordCount.get(k)===1&&sourceFlowIds.get(f.id)===1;
      rows.push(pRow("flows",i,!!valid,valid?"Átvihető, teljes helyi gráf; új azonosítókkal.":row?PORTABLE_COLLISION:PORTABLE_SKIP,k??""));
      if(valid)flows.push(row);
    });
  }else{
    draft.flows.map(v=>pFaq(v,true)).forEach((v,i)=>{
      const valid=v&&keywordCount.get(v.keyword)===1;
      rows.push(pRow("faqs",i,!!valid,valid?"Átvihető":v?PORTABLE_COLLISION:pFlow(draft.flows[i],true)?"Nem hordozható V1/V2-ben: a teljes gráfhoz V3 szükséges.":PORTABLE_SKIP,v?.keyword??""));
      if(valid)faqs.push(v);
    });
  }
  draft.moderation.rules.forEach((v,i)=>{const row=pRule(v,true);rows.push(pRow("rules",i,!!row,row?"Átvihető; kizárólag figyelmeztető szabály.":PORTABLE_SKIP,row?.kind??""));if(row)rules.push(row);});
  const bundle={format:PORTABLE_FORMAT,version,prefix:draft.prefix,commands:commands.map(c=>c.row),timers,...(version>=3?{flows}:{faqs}),rules};
  const text=JSON.stringify(bundle);if(new TextEncoder().encode(text).byteLength>MAX_CHATBOT_IMPORT_BYTES)return failure("FILE_TOO_LARGE","A hordozható csomag meghaladja a 64 KiB-os korlátot.");
  return {ok:true,version,bundle,text,rows,counts:portableResult(rows)};
}
function pId(base,ids){let id=base,n=2;while(ids.has(id))id=base+"-"+n++;ids.add(id);return id;}
/** Strict import is append-only. Every dependency resolves to a successfully
 * imported command from this exact bundle, never an existing target command.
 * New item/flow IDs and timer anchors are target-local, not copied state. */
export function previewChatbotPortableImport(text,draft,now=Date.now()){
  if(typeof text!=="string"||text.length>MAX_CHATBOT_IMPORT_BYTES||new TextEncoder().encode(text).byteLength>MAX_CHATBOT_IMPORT_BYTES)return failure("FILE_TOO_LARGE","Legfeljebb 64 KiB méretű JSON-csomag használható.");
  let bundle;try{bundle=JSON.parse(text.replace(/^\uFEFF/u,""));}catch{return failure("INVALID_JSON","Érvénytelen JSON-csomag.");}
  const v3=record(bundle)&&(bundle.version===3||bundle.version===4),limits=v3?{commands:200,timers:30,flows:WORKSPACE_FLOW_LIMIT,rules:32}:PORTABLE_LIMITS;
  if(!pExact(bundle,["format","version","prefix",...Object.keys(limits)])||bundle.format!==PORTABLE_FORMAT||!PORTABLE_VERSIONS.includes(bundle.version)||typeof bundle.prefix!=="string"||!PREFIX.test(bundle.prefix)||Object.entries(limits).some(([k,max])=>!Array.isArray(bundle[k])||bundle[k].length>max))return failure("INVALID_PORTABLE_BUNDLE","Csak az 1-es, 2-es, 3-as és 4-es verziójú, hordozható SANCI-csomag támogatott; a régi teljes konfiguráció nem importálható automatikus cserével.");
  if(!portableDraftShape(draft)||!pTime(now))return failure("INVALID_DRAFT","A célpiszkozat szerkezete vagy ideje nem ellenőrizhető.");
  if(bundle.prefix!==draft.prefix)return failure("PREFIX_MISMATCH","A csomag és a célpiszkozat parancselőtagja eltér. Nem módosítjuk automatikusan.");
  const occupied=new Set(),commandIds=new Set(),timerIds=new Set(),flowIds=new Set(),ruleIds=new Set(),familyRoots=new Set(),compoundNames=new Set();
  for(const c of draft.commands){
    if(!record(c)||typeof c.id!=="string"||!SAFE_ID.test(c.id)||commandIds.has(c.id)||c.aliases!==undefined&&(!Array.isArray(c.aliases)||c.aliases.length>10))return failure("INVALID_DRAFT","A célpiszkozat parancslistája nem ellenőrizhető.");
    commandIds.add(c.id);
    if(!addOccupiedCommand(c,draft.prefix,occupied,familyRoots,compoundNames))return failure("INVALID_DRAFT","A célpiszkozat ütköző parancsot vagy aliast tartalmaz.");
  }
  for(const root of familyRoots)occupied.add(root);
  for(const [items,set] of [[draft.timers,timerIds],[draft.flows,flowIds],[draft.moderation.rules,ruleIds]])for(const v of items){if(!record(v)||typeof v.id!=="string"||!SAFE_ID.test(v.id)||set.has(v.id))return failure("INVALID_DRAFT","A célpiszkozat modulazonosítói nem ellenőrizhetők.");set.add(v.id);}
  // Reserve any pre-existing dependency references, even dangling or disabled.
  // Import may not silently satisfy them by producing an accidental matching ID.
  for(const t of draft.timers)if(Array.isArray(t.rotation?.items))for(const item of t.rotation.items)if(item?.kind==="command"&&typeof item.value==="string")commandIds.add(item.value);
  for(const f of draft.flows)if(f.trigger?.kind==="chat.command"&&typeof f.trigger.reference==="string")commandIds.add(f.trigger.reference);else if(f.trigger?.kind==="timer"&&typeof f.trigger.reference==="string")timerIds.add(f.trigger.reference);
  for(const id of commandIds)if(id.startsWith("flow:"))flowIds.add(id.slice(5));
  // Full target scope is untouched. Check every proposed addition against
  // the existing bounded draft and server limits; capacity never overwrites.
  const additions={commands:[],timers:[],flows:[],rules:[]},rows=[],byTrigger=new Map(),targetKeywords=new Set();
  let projectedLength,draftSnapshot;try{draftSnapshot=JSON.stringify(draft);projectedLength=draftSnapshot.length;}catch{return failure("INVALID_DRAFT","A célpiszkozat nem érvényes JSON.");}
  const capacity=(kind,old,limit,value)=>old.length+additions[kind].length<limit&&projectedLength+JSON.stringify(value).length+256<=MAX_PROJECTED_DRAFT_CHARS;
  const append=(kind,v)=>{additions[kind].push(v);projectedLength+=JSON.stringify(v).length+256;};
  for(const c of pCommands(bundle.commands,bundle.prefix,false,occupied,rows,bundle.version)){
    const {argumentPolicy,replyPool,...fields}=c.row;
    const cmd={id:pId("portable-command-"+c.row.trigger,commandIds),...fields,...(argumentPolicy?{argumentPolicy}:{}),...(replyPool?{replyPool}:{}),enabled:false,pointsCost:0,actionRef:null};
    if(!capacity("commands",draft.commands,200,cmd)){const row=rows.find(r=>r.kind==="commands"&&r.index===c.index);row.status="skipped";row.reason=REASONS.capacity;continue;}
    append("commands",cmd);byTrigger.set(c.row.trigger,{...c.row,id:cmd.id});
  }
  // Existing timers with portable equivalent content are not duplicated by
  // repeated imports. Compare shapes without source IDs or interval anchor.
  const targetCommands=new Map(draft.commands.flatMap(c=>{const row=pCommand(c,draft.prefix,true,4);return row?[[c.id,row]]:[];}));
  const timerSignatures=new Set(draft.timers.flatMap(t=>{const row=pTimer(t,targetCommands,true);return row?[JSON.stringify(row)]:[];}));
  bundle.timers.forEach((v,i)=>{
    const row=pTimer(v,byTrigger,false);if(!row){rows.push(pRow("timers",i,false,PORTABLE_DEPENDENCY));return;}
    const signature=JSON.stringify(row);if(timerSignatures.has(signature)){rows.push(pRow("timers",i,false,PORTABLE_COLLISION));return;}
    const id=pId("portable-timer-"+(i+1),timerIds),schedule=row.schedule.kind==="interval"?{...row.schedule,anchorAt:now}:row.schedule;
    const timer={id,...row,enabled:false,schedule,rotation:{mode:row.rotation.mode,items:row.rotation.items.map((item,k)=>({id:"item-"+(k+1),...item,value:item.kind==="command"?byTrigger.get(item.value).id:item.value}))}};
    if(!capacity("timers",draft.timers,30,timer)){rows.push(pRow("timers",i,false,REASONS.capacity));return;}
    append("timers",timer);timerSignatures.add(signature);rows.push(pRow("timers",i,true,"Átvehető, letiltva; csak csomagbeli parancsra hivatkozhat."));
  });
  for(const f of draft.flows){if(f?.trigger?.kind==="chat.keyword"){const k=pKeyword(f.trigger.reference);if(k)targetKeywords.add(k);}}
  if(v3){
    const counts=new Map();
    for(const v of bundle.flows){
      const k=v?.trigger?.kind==="chat.keyword"?pKeyword(v.trigger.reference):null;
      if(k)counts.set(k,(counts.get(k)??0)+1);
    }
    bundle.flows.forEach((v,i)=>{
      const row=pFlow(v,false),k=row?.trigger.reference;
      if(!row||counts.get(k)!==1||targetKeywords.has(k)){
        rows.push(pRow("flows",i,false,row?PORTABLE_COLLISION:PORTABLE_SKIP,k??""));return;
      }
      const {dependencies:_dependencies,...graph}=row;
      const flow={schemaVersion:1,id:pId("portable-flow-"+(i+1),flowIds),enabled:false,...graph};
      if(!capacity("flows",draft.flows,WORKSPACE_FLOW_LIMIT,flow)){rows.push(pRow("flows",i,false,REASONS.capacity,k));return;}
      append("flows",flow);targetKeywords.add(k);
      rows.push(pRow("flows",i,true,"Átvihető, letiltva; teljes gráf, minden hivatkozás helyi.",k));
    });
  }else{
    const fq=bundle.faqs.map(v=>pFaq(v,false)),counts=new Map();
    for(const v of bundle.faqs){const k=pKeyword(v?.keyword);if(k)counts.set(k,(counts.get(k)??0)+1);}
    fq.forEach((v,i)=>{
      if(!v||targetKeywords.has(v.keyword)||counts.get(v.keyword)!==1){rows.push(pRow("faqs",i,false,v?PORTABLE_COLLISION:PORTABLE_SKIP,v?.keyword??""));return;}
      const id=pId("portable-faq-"+(i+1),flowIds),entry="entry",flow={schemaVersion:1,id,enabled:false,trigger:{kind:"chat.keyword",reference:v.keyword},entry,nodes:[{id:entry,kind:"action",action:{kind:"chat.reply",text:v.message}}],edges:[]};
      if(!capacity("flows",draft.flows,WORKSPACE_FLOW_LIMIT,flow)){rows.push(pRow("faqs",i,false,REASONS.capacity,v.keyword));return;}
      append("flows",flow);targetKeywords.add(v.keyword);rows.push(pRow("faqs",i,true,"Átvihető, letiltva.",v.keyword));
    });
  }
  const signatures=new Set(draft.moderation.rules.flatMap(r=>{const row=pRule(r,true);return row?[JSON.stringify(row)]:[];}));
  bundle.rules.forEach((v,i)=>{
    const row=pRule(v,false),signature=row&&JSON.stringify(row);
    if(!row||signatures.has(signature)){rows.push(pRow("rules",i,false,row?PORTABLE_COLLISION:PORTABLE_SKIP));return;}
    const rule={id:pId("portable-rule-"+(i+1),ruleIds),...row,enabled:false,action:{kind:"warn"},steps:[]};
    if(!capacity("rules",draft.moderation.rules,32,rule)){rows.push(pRow("rules",i,false,REASONS.capacity));return;}
    append("rules",rule);signatures.add(signature);rows.push(pRow("rules",i,true,"Átvihető, letiltva; a moderációs mód és a kivétellisták változatlanok.",row.kind));
  });
  portablePreviews.set(additions,{draftSnapshot,additionsSnapshot:JSON.stringify(additions)});
  return {ok:true,version:bundle.version,additions,rows,counts:portableResult(rows)};
}
const portablePreviews=new WeakMap();
/** Call only after a fresh exact draft/file/revision fence in the UI.
 * Locally recheck the approved projection and exact target draft, too:
 * no direct/unpreviewed, cloned, modified or stale additions may pass. */
export function appendChatbotPortableDraft(draft,additions){
  if(!portableDraftShape(draft)||!pExact(additions,["commands","timers","flows","rules"])||Object.values(additions).some(rows=>!Array.isArray(rows)||rows.some(row=>!row||row.enabled!==false)))return null;
  const proof=portablePreviews.get(additions);
  try{if(!proof||JSON.stringify(draft)!==proof.draftSnapshot||JSON.stringify(additions)!==proof.additionsSnapshot)return null;}catch{return null;}
  const next={...draft,commands:[...draft.commands,...additions.commands],timers:[...draft.timers,...additions.timers],flows:[...draft.flows,...additions.flows],moderation:{...draft.moderation,rules:[...draft.moderation.rules,...additions.rules]}};
  if(!portableDraftShape(next)||JSON.stringify(next).length>MAX_PROJECTED_DRAFT_CHARS)return null;
  portablePreviews.delete(additions);
  return next;
}
