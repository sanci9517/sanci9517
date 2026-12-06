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
  const existingTokens = new Set(), existingIds = new Set();
  for (const item of draft.commands) {
    if (!record(item) || typeof item.id !== "string" || !SAFE_ID.test(item.id) || existingIds.has(item.id) || (item.aliases !== undefined && (!Array.isArray(item.aliases) || item.aliases.length > MAX_ALIASES))) return failure("INVALID_DRAFT", "Az aktuális piszkozat parancsai vagy aliasai érvénytelenek. Javítsd őket az import előtt.");
    existingIds.add(item.id);
    for (const value of [item.trigger, ...(item.aliases ?? [])]) {
      const normalized = token(value, prefix);
      if (!normalized || existingTokens.has(normalized)) return failure("INVALID_DRAFT", "Az aktuális piszkozat érvénytelen vagy ütköző parancsnevet tartalmaz. Javítsd az import előtt.");
      existingTokens.add(normalized);
    }
  }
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
