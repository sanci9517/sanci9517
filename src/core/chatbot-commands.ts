/**
 * CB-02: deterministic chatbot command configuration and decision engine.
 *
 * The ingress caller MUST authenticate the EventSub signature, freshness, and
 * subscription/site binding before constructing a verified event. A "ready"
 * result is an intent, never permission to send: persistence must atomically
 * recheck the active revision, deduplication, cooldown, budget, kill switch and
 * point reservation before creating an outbox entry.
 */
import {validQuoteText,validQuoteId} from "./community-quote-library";
import {CHATBOT_COMMAND_CLOCK_VARIABLES,chatbotCommandClockVariable,resolveChatbotCommandClock} from "./chatbot-command-clock";
import {CHATBOT_CALCULATION_VARIABLES,isChatbotCalculationVariable,chatbotRandomRange,renderChatbotCalculation} from "./chatbot-calculations";
import {exactChatbotStreamTitle} from "./chatbot-stream-title";
import {SELF_FOLLOW_AGE_VARIABLE,formatSelfFollowAge} from "./chatbot-followage";
import {CHATBOT_TEMPORAL_VARIABLES,normalizeChatbotTimeTarget,renderChatbotTemporal,commandPositionalDefault,normalizeCommandArgumentPolicy,argumentPolicyTemplateCompatible,isChatbotSubcommandArgumentPolicy,checkCommandArgumentPolicy,subcommandArgumentAcceptsRouteToken,normalizeChatbotReplyPool,type CommandArgumentPolicy} from "../../public/admin-chatbot-arguments.js";
const MAX_COMMANDS = 200;
const MAX_ALIASES = 10;
const MAX_ARGUMENTS = 10;
const MAX_TEMPLATE_CHARS = 2000;
const MAX_TEMPLATE_VARIABLES = 24;
const MAX_COOLDOWN_SECONDS = 86400;
const MAX_POINTS_COST = 1_000_000;
const MAX_MESSAGE_CODEPOINTS = 500;
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
const PROVIDER_ID = /^\d{1,32}$/u;
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u;
const TOKEN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/u;
const PREFIX = /^[!?.#$%&*+:-]$/u;
const LOCALE = /^[a-z]{2}(?:-[A-Z]{2})?$/u;

export type ChatbotRole = "viewer" | "owner" | "moderator" | "subscriber" | "vip" | "founder";
export type ChatbotRolePredicate = {
  anyOf: ChatbotRole[];
  allOf: ChatbotRole[];
  noneOf: ChatbotRole[];
  ownerBypass: boolean;
};
export type ChatbotAvailability = "always" | "live" | "offline";
export type ChatbotReplyMode = "chat" | "reply" | "none";

export type ChatbotCommand = {
  id: string;
  trigger: string;
  aliases: string[];
  category: string;
  tags: string[];
  enabled: boolean;
  availability: ChatbotAvailability;
  roles: ChatbotRolePredicate;
  globalCooldownSeconds: number;
  userCooldownSeconds: number;
  pointsCost: number;
  replyMode: ChatbotReplyMode;
  template: string | null;
  /** Resolved by a separate server-side allowlist, never executed by this module. */
  actionRef: string | null;
  locale: string;
  /** Optional, exact positional policy. Absence preserves legacy free-form input. */
  argumentPolicy?: CommandArgumentPolicy;
  /** Explicit opt-in; absent or false is private. Published only from a separately activated release. */
  publicListed?: true;
  /** Explicit command-local disclosure of a single tenant-owned integer; never inferred from chat input. */
  counterBinding?: {counterId:string;discloseToChat:true};
  /** Explicit owner-only fixed operation; the signed managed runtime is separately gated. */
  counterMutation?: {counterId:string;operation:"add"|"sub"|"set"|"reset";argument:number|null;confirmed:true};
  /** Optional canonical UTC target for event-local time.until/time.since. */
  timeTarget?:string;
  /** Explicit self-only follow duration disclosure on an individually configured reply. */
  followAgeDisclosure?:true;
  /** Immutable command-local literal reply pool; never uses viewer input. */
  replyPool?:string[];
  /** Explicit quote revisions disclosed to chat; no quote text is copied. */
  quoteBinding?:{quotes:{quoteId:string;revision:number}[];discloseToChat:true};
  /** Explicit fixed aggregate status disclosure, managed owner/mod reply only. */
  pointDropStatusDisclosure?:true;
  rewardStatusDisclosure?:true;
};
export type ChatbotConfig = {
  siteId: string;
  platform: "twitch";
  channelId: string;
  botUserId: string;
  revision: number;
  enabled: boolean;
  prefix: string;
  automationUserIds: string[];
  commands: ChatbotCommand[];
};

export type ChatbotConfigIssue = { code: string; path: string };
export type ChatbotConfigResult =
  | { ok: true; config: ChatbotConfig }
  | { ok: false; errors: ChatbotConfigIssue[] };

export type ChatbotCommandEvent = {
  verified: boolean;
  siteId: string;
  platform: "twitch";
  channelId: string;
  messageId: string;
  userId: string;
  text: string;
  badges: string[];
  sourceChannelId?: string | null;
  displayName?: string;
  /** Canonical login bound to the signed Twitch chat message, never a display-name guess. */
  login?: string;
  /** Signed ingress records whether the original mention was ASCII before NFC. */
  firstMentionAscii?: boolean;
  occurredAtMs?: number;
};

/** Explicitly opted-in cached public Twitch aggregates; no per-chat provider lookup. */
export const CHATBOT_PUBLIC_AGGREGATE_VARIABLES=["channel.followers","channel.subscribers"] as const;
export type ChatbotPublicAggregateVariable=typeof CHATBOT_PUBLIC_AGGREGATE_VARIABLES[number];
export function chatbotPublicAggregateVariables(names:ReadonlySet<string>):ChatbotPublicAggregateVariable[]{return CHATBOT_PUBLIC_AGGREGATE_VARIABLES.filter(n=>names.has(n));}

type ProvidedVariableName =
  | "channel.name" | "stream.game" | "stream.title" | "stream.category_id" | "stream.uptime" | "site.url"
  | "command.count" | "schedule.next" | "random.choice" | "random.dice" | "random.number" | ChatbotPublicAggregateVariable | "counter.value" | "user.follow_age" | "pointdrop.status" | "reward.status";
export type ChatbotTemplateVariables = Partial<Record<ProvidedVariableName, string | number>>;

export type ChatbotDecisionContext = {
  nowMs: number;
  liveStatus: "live" | "offline" | "unknown";
  globalLastRunAtMs?: number | null;
  userLastRunAtMs?: number | null;
  remainingMessageBudget?: number;
  pointsBalance?: number;
  variables?: ChatbotTemplateVariables;
};
export type ChatbotParsedCommand = { trigger: string; args: string[]; argsText: string };

/** The policy is rechecked in canonical evaluation; callers can reject an
 * invalid input earlier without resolving any provider-dependent variables. */
export function checkChatbotCommandArgumentPolicy(command:ChatbotCommand,parsed:ChatbotParsedCommand):boolean{
 if(chatbotSubcommand(command.trigger)){
  if(command.argumentPolicy===undefined)return parsed.argsText==="";
  if(!isChatbotSubcommandArgumentPolicy(command.trigger,command.template,command.argumentPolicy))return false;
 }
 return (!(command.followAgeDisclosure||command.replyPool||command.quoteBinding||command.pointDropStatusDisclosure||command.rewardStatusDisclosure)||parsed.argsText==="")&&(command.argumentPolicy===undefined||checkCommandArgumentPolicy(command.argumentPolicy,parsed.argsText).ok);
}


export type ChatbotIntent = {
  siteId: string;
  platform: "twitch";
  channelId: string;
  botUserId: string;
  revision: number;
  commandId: string;
  messageId: string;
  userId: string;
  pointsCost: number;
  globalCooldownSeconds: number;
  userCooldownSeconds: number;
  replyMode: ChatbotReplyMode;
  message?: string;
  actionRef?: string;
};
export type ChatbotDecision =
  | { status: "ignored" | "blocked"; reason: string; commandId?: string; retryAtMs?: number }
  | { status: "ready"; intent: ChatbotIntent };

const ROLES = new Set<ChatbotRole>(["viewer", "owner", "moderator", "subscriber", "vip", "founder"]);
const BADGE_ROLES = new Set<ChatbotRole>(["moderator", "subscriber", "vip", "founder"]);
const KNOWN_VARIABLES = new Set([
  ...CHATBOT_COMMAND_CLOCK_VARIABLES, ...CHATBOT_CALCULATION_VARIABLES, ...CHATBOT_TEMPORAL_VARIABLES, ...CHATBOT_PUBLIC_AGGREGATE_VARIABLES, "counter.value","pointdrop.status","reward.status",SELF_FOLLOW_AGE_VARIABLE,
  "user.display_name", "user.roles", "user.login", "user.id", "channel.id", "command.invoked", "channel.name", "args.text", "args.count", "args.mention", "stream.game", "stream.title", "stream.category_id", "stream.uptime", "stream.uptime_human", "stream.uptime_human_en",
  "site.url", "points.balance", "command.count", "commands.public", "schedule.next", "random.choice", "random.dice"
]);

/** Anonymous metadata only. In particular no reply templates, internal IDs,
 * tags, action bindings, roles, points data, provider credentials or drafts. */
export function projectPublicChatbotCommands(config:ChatbotConfig){
 if(!config.enabled)return [];
 return config.commands.filter(c=>c.publicListed===true&&!c.followAgeDisclosure&&!c.replyPool&&!c.quoteBinding&&!c.pointDropStatusDisclosure&&!c.rewardStatusDisclosure&&c.enabled&&c.pointsCost===0&&c.actionRef===null&&
  c.template!==null&&(c.replyMode==="chat"||c.replyMode==="reply")&&!c.roles.ownerBypass&&
  !c.roles.anyOf.length&&!c.roles.allOf.length&&!c.roles.noneOf.length)
  .map(c=>({name:config.prefix+c.trigger,aliases:c.aliases.map(a=>config.prefix+a),
   availability:c.availability,globalCooldownSeconds:c.globalCooldownSeconds,userCooldownSeconds:c.userCooldownSeconds}))
  .sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
}
/** Bounded canonical names only, sharing the exact opt-in public projection.
 * A caller-supplied variables dictionary cannot override it. The enclosing
 * evaluator still binds the immutable config to the authenticated event. */
export function renderPublicChatbotCommandNames(config:ChatbotConfig):string{
 const names=projectPublicChatbotCommands(config).map(c=>c.name);
 if(!names.length)return "Nincs nyilvános parancs.";
 const limit=350; // leave room for a short enclosing chat reply
 let text="";
 for(let i=0;i<names.length;i++){
  const next=text?text+", "+names[i]:names[i];
  const rest=names.length-i-1;
  const suffix=rest?" … (+"+rest+")":"";
  if([...next+suffix].length>limit)return text+" … (+"+(names.length-i)+")";
  text=next;
 }
 return text;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every(key => keys.includes(key));
}
function safeText(value: unknown, min: number, max: number): string | null {
  if (typeof value !== "string" || value.length > max * 2 || CONTROL.test(value)) return null;
  const normalized = value.normalize("NFC");
  const size = [...normalized].length;
  return size >= min && size <= max ? normalized : null;
}
function intInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}
function optionalInt(value: unknown, fallback: number, max: number): number | null {
  if (value === undefined) return fallback;
  return intInRange(value, 0, max) ? value : null;
}

/** Config tokens are optional-prefix ASCII names, never arbitrary regex or URL. */
export function normalizeChatbotPrefix(value: unknown): string | null {
  return typeof value === "string" && PREFIX.test(value) ? value : null;
}
export function normalizeChatbotTrigger(value: unknown, prefix = "!"): string | null {
  if (typeof value !== "string" || !normalizeChatbotPrefix(prefix) || value.length > 64 || CONTROL.test(value)) return null;
  // Validate raw ASCII before any Unicode canonical folding (e.g. K → K).
  const clean = value.trim();
  const bare = clean.startsWith(prefix) ? clean.slice(prefix.length) : clean;
  return TOKEN.test(bare) ? bare.toLowerCase() : null;
}

/** A command name can be a single legacy token or an exact route of at most
 * three tokens. Only ASCII spaces separate the tokens; no Unicode
 * confusables are folded. */
export function normalizeChatbotCommandName(value:unknown,prefix="!"):string|null {
  const simple=normalizeChatbotTrigger(value,prefix);if(simple!==null)return simple;
  if(typeof value!=="string"||!normalizeChatbotPrefix(prefix)||value.length>100||CONTROL.test(value))return null;
  const clean=value.trim(),bare=clean.startsWith(prefix)?clean.slice(prefix.length):clean;
  const parts=bare.split(/ +/u);return parts.length>=2&&parts.length<=3&&parts.every(p=>TOKEN.test(p))?parts.join(" ").toLowerCase():null;
}
export function chatbotCommandRoot(trigger:string):string{return trigger.split(" ",1)[0]!;}
export function chatbotSubcommand(trigger:string):boolean{return trigger.includes(" ");}

/** Recognizes exactly one complete, prefix-bearing token, not a substring. */
export function parseChatbotCommand(value: unknown, prefix = "!"): ChatbotParsedCommand | null {
  if (!normalizeChatbotPrefix(prefix)) return null;
  if (typeof value !== "string" || safeText(value, 1, MAX_MESSAGE_CODEPOINTS) === null) return null;
  // Match the source token, not its Unicode-normalized equivalent.
  const text = value.trim();
  if (!text.startsWith(prefix)) return null;
  const match = /^(\S+)(?:\s+([\s\S]*))?$/u.exec(text);
  if (!match || !match[1].startsWith(prefix)) return null;
  const bare = match[1].slice(prefix.length);
  if (!TOKEN.test(bare)) return null;
  const argsText = (match[2] ?? "").normalize("NFC").trim();
  return { trigger: bare.toLowerCase(), args: argsText ? argsText.split(/\s+/u).slice(0, MAX_ARGUMENTS) : [], argsText };
}

/** One exact resolver for private/managed execution and synthetic preview.
 * Keep the legacy first-token parser contract. A compound route consumes its
 * exact two- or three-token path, and never accepts an extra token, alias or
 * a fallback parent. */
export function resolveChatbotCommand(config:ChatbotConfig,text:unknown):{parsed:ChatbotParsedCommand;command:ChatbotCommand|undefined}|null {
  const parsed=parseChatbotCommand(text,config.prefix);if(!parsed)return null;
  const legacy=config.commands.find(c=>c.trigger===parsed.trigger||c.aliases.includes(parsed.trigger));
  if(legacy)return {parsed,command:legacy};
  const parts=(text as string).trim().split(/ +/u);
  if(parts.length<2||parts[0].toLowerCase()!==config.prefix+parsed.trigger)return {parsed,command:undefined};
  const routes=config.commands.filter(c=>chatbotSubcommand(c.trigger)).map(command=>({command,route:command.trigger.split(" ")}))
    .filter(({route})=>route.length<=parts.length&&route.length<=3&&parts.slice(0,route.length).every((part,index)=>part.toLowerCase()===(index===0?config.prefix:"")+route[index]))
    .sort((a,b)=>b.route.length-a.route.length);
  const selected=routes[0];if(!selected||parts.slice(0,selected.route.length).some((part,index)=>!TOKEN.test(index===0?part.slice(config.prefix.length):part)))return {parsed,command:undefined};
  const tail=parts.slice(selected.route.length),argsText=tail.join(" ").normalize("NFC");
  if(tail.length&&!selected.command.argumentPolicy)return {parsed,command:undefined};
  return {parsed:{trigger:selected.command.trigger,args:argsText?argsText.split(/\s+/u).slice(0,MAX_ARGUMENTS):[],argsText},command:selected.command};
}

type TemplatePart = { literal: string } | { variable: string };
function parseTemplate(template: string): TemplatePart[] | null {
  const clean = safeText(template, 1, MAX_TEMPLATE_CHARS);
  if (clean === null || !clean.trim()) return null;
  const parts: TemplatePart[] = [];
  let pos = 0, variables = 0;
  while (pos < clean.length) {
    const start = clean.indexOf("{{", pos);
    const strayClose = clean.indexOf("}}", pos);
    if (strayClose !== -1 && (start === -1 || strayClose < start)) return null;
    if (start === -1) {
      parts.push({ literal: clean.slice(pos) });
      break;
    }
    if (start > pos) parts.push({ literal: clean.slice(pos, start) });
    const close = clean.indexOf("}}", start + 2);
    if (close === -1) return null;
    const variable = clean.slice(start + 2, close).trim();
    if (!(KNOWN_VARIABLES.has(variable) || /^args\[[0-9]\]$/u.test(variable))) return null;
    if (++variables > MAX_TEMPLATE_VARIABLES) return null;
    parts.push({ variable });
    pos = close + 2;
  }
  // Reject a template that already exceeds Twitch's limit even if every
  // dynamic variable expands to an empty string.
  const staticSize = parts.reduce((total, part) => total + ("literal" in part ? [...part.literal].length : 0), 0);
  return staticSize <= MAX_MESSAGE_CODEPOINTS ? parts : null;
}

/** Extract variable dependencies with the very same bounded parser used by the renderer. */
export function chatbotTemplateVariableNames(template: string | null): ReadonlySet<string> {
  const parts = template === null ? null : parseTemplate(template);
  return new Set(parts?.flatMap(part => "variable" in part ? [part.variable] : []) ?? []);
}

/** Viewer-supplied choice list, not executable expression syntax. Reject
 * empty, duplicate, overlong and unsafe choices rather than silently biasing
 * the sample. The runtime samples only once and reuses the result per intent. */
export function chatbotChoiceOptions(argsText:unknown):readonly string[]|null {
  if(typeof argsText!=="string"||safeText(argsText,1,MAX_MESSAGE_CODEPOINTS)===null)return null;
  const items=argsText.split("|").map(s=>s.trim().normalize("NFC"));
  if(items.length<2||items.length>10||items.some(s=>safeText(s,1,120)===null||s.startsWith("/")))return null;
  if(new Set(items.map(s=>s.toLowerCase())).size!==items.length)return null;
  return Object.freeze(items);
}
export function sampleChatbotEntertainmentVariables(parsed:ChatbotParsedCommand,names:ReadonlySet<string>,randomWord:()=>number=()=>crypto.getRandomValues(new Uint32Array(1))[0],fixedPool?:readonly string[]):ChatbotTemplateVariables {
  const values:ChatbotTemplateVariables={};
  // Rejection sampling avoids modulo bias, bounded even if RNG is broken.
  function sample(size:number):number|undefined {
    const limit=2**32-(2**32%size);
    for(let i=0;i<16;i++){const n=randomWord();if(!Number.isSafeInteger(n)||n<0||n>=2**32)return;if(n<limit)return n%size;}
  }
  try{
    if(names.has("random.choice")){const options=fixedPool!==undefined?(parsed.argsText===""?normalizeChatbotReplyPool(fixedPool):null):chatbotChoiceOptions(parsed.argsText);if(options){const i=sample(options.length);if(i!==undefined)values["random.choice"]=options[i];}}
    if(names.has("random.dice")){const i=sample(6);if(i!==undefined)values["random.dice"]=i+1;}
    if(names.has("random.number")){const range=chatbotRandomRange(parsed.argsText);if(range){const i=sample(range.size);if(i!==undefined)values["random.number"]=range.min+i;}}
  }catch{return {};}
  return values;
}
/** A deterministic, explicitly synthetic preview. Never pass these examples to live commands. */
export function simulationChatbotVariables(liveStatus: ChatbotDecisionContext["liveStatus"]): ChatbotTemplateVariables {
  return { "channel.name": "TesztCsatorna", "channel.followers": 1234, "channel.subscribers": 56, "counter.value": 7, "user.follow_age":259200, "site.url": "https://example.test/", "command.count": 3, "schedule.next": "2030. 01. 05. 18:00 (Budapest) · Tesztadás",
    ...(liveStatus === "live" ? { "stream.game": "Tesztjáték", "stream.title": "Tesztadás címe", "stream.category_id": "123", "stream.uptime": 5400 } : {}) };
}

function readRoleList(value: unknown): ChatbotRole[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > ROLES.size || value.some(role => typeof role !== "string" || !ROLES.has(role as ChatbotRole))) return null;
  const roles = value as ChatbotRole[];
  return new Set(roles).size === roles.length ? [...roles] : null;
}
function readRolePredicate(value: unknown): ChatbotRolePredicate | null {
  if (value === undefined) return { anyOf: [], allOf: [], noneOf: [], ownerBypass: false };
  if (!isRecord(value) || !hasOnlyKeys(value, ["anyOf", "allOf", "noneOf", "ownerBypass"])) return null;
  const anyOf = readRoleList(value.anyOf), allOf = readRoleList(value.allOf), noneOf = readRoleList(value.noneOf);
  if (anyOf === null || allOf === null || noneOf === null || (value.ownerBypass !== undefined && typeof value.ownerBypass !== "boolean")) return null;
  if (allOf.some(role => noneOf.includes(role)) || (anyOf.length > 0 && anyOf.every(role => noneOf.includes(role)))) return null;
  return { anyOf, allOf, noneOf, ownerBypass: value.ownerBypass === true };
}
function readTags(value: unknown): string[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 8) return null;
  const tags = value.map(tag => safeText(tag, 1, 32)?.trim() ?? "");
  return tags.every(Boolean) && new Set(tags.map(tag => tag.toLowerCase())).size === tags.length ? tags : null;
}
const CONFIG_KEYS = ["siteId", "platform", "channelId", "botUserId", "revision", "enabled", "prefix", "automationUserIds", "commands"];
const COMMAND_KEYS = [
  "id", "trigger", "aliases", "category", "tags", "enabled", "availability", "roles",
  "globalCooldownSeconds", "userCooldownSeconds", "pointsCost", "replyMode", "template", "actionRef", "locale", "argumentPolicy", "publicListed", "counterBinding", "counterMutation", "timeTarget", "followAgeDisclosure", "replyPool", "quoteBinding", "pointDropStatusDisclosure", "rewardStatusDisclosure"
];

/**
 * Strict, versioned, JSON-compatible config normalization. The normalized
 * output can be serialized and compiled again with exactly the same shape.
 * All validation issues are bounded, path-only diagnostics (no raw user data).
 */
export function compileChatbotConfig(raw: unknown): ChatbotConfigResult {
  const errors: ChatbotConfigIssue[] = [];
  const fail = (code: string, path: string) => {
    if (errors.length < 256) errors.push({ code, path });
  };
  if (!isRecord(raw) || !hasOnlyKeys(raw, CONFIG_KEYS)) return { ok: false, errors: [{ code: "INVALID_CONFIG", path: "$" }] };
  if (typeof raw.siteId !== "string" || !SAFE_ID.test(raw.siteId)) fail("INVALID_SITE", "siteId");
  if (raw.platform !== "twitch") fail("INVALID_PLATFORM", "platform");
  if (typeof raw.channelId !== "string" || !PROVIDER_ID.test(raw.channelId)) fail("INVALID_CHANNEL", "channelId");
  if (typeof raw.botUserId !== "string" || !PROVIDER_ID.test(raw.botUserId) || raw.botUserId === raw.channelId) fail("INVALID_BOT_IDENTITY", "botUserId");
  if (!intInRange(raw.revision, 1, Number.MAX_SAFE_INTEGER)) fail("INVALID_REVISION", "revision");
  if (raw.enabled !== undefined && typeof raw.enabled !== "boolean") fail("INVALID_ENABLED", "enabled");
  const prefix = normalizeChatbotPrefix(raw.prefix === undefined ? "!" : raw.prefix);
  if (prefix === null) fail("INVALID_PREFIX", "prefix");

  let automationUserIds: string[] = [];
  if (raw.automationUserIds !== undefined) {
    if (!Array.isArray(raw.automationUserIds) || raw.automationUserIds.length > 100 ||
        raw.automationUserIds.some(id => typeof id !== "string" || !PROVIDER_ID.test(id)) ||
        new Set(raw.automationUserIds).size !== raw.automationUserIds.length) fail("INVALID_AUTOMATION_USERS", "automationUserIds");
    else automationUserIds = [...raw.automationUserIds];
  }

  if (!Array.isArray(raw.commands) || raw.commands.length > MAX_COMMANDS) {
    fail("INVALID_COMMANDS", "commands");
    return { ok: false, errors };
  }
  const commands: ChatbotCommand[] = [];
  const commandIds = new Set<string>(), commandTokens = new Set<string>(), subcommandRoots=new Set<string>();

  for (const [index, item] of raw.commands.entries()) {
    const path = `commands[${index}]`;
    const before = errors.length;
    if (!isRecord(item) || !hasOnlyKeys(item, COMMAND_KEYS)) { fail("INVALID_COMMAND", path); continue; }
    const id = typeof item.id === "string" && SAFE_ID.test(item.id) ? item.id : null;
    if (id === null) fail("INVALID_ID", path + ".id");
    else if (commandIds.has(id)) fail("DUPLICATE_ID", path + ".id");
    else commandIds.add(id);

    const trigger = prefix && normalizeChatbotCommandName(item.trigger, prefix);
    if (!trigger) fail("INVALID_TRIGGER", path + ".trigger");
    else if(commandTokens.has(trigger)||subcommandRoots.has(trigger)||chatbotSubcommand(trigger)&&commandTokens.has(chatbotCommandRoot(trigger)))fail("TRIGGER_CONFLICT",path+".trigger");
    else {commandTokens.add(trigger);if(chatbotSubcommand(trigger))subcommandRoots.add(chatbotCommandRoot(trigger));}

    const aliases: string[] = [];
    if (item.aliases !== undefined) {
      if (!Array.isArray(item.aliases) || item.aliases.length > MAX_ALIASES) fail("INVALID_ALIASES", path + ".aliases");
      else for (const [ai, aliasInput] of item.aliases.entries()) {
        const alias = prefix && normalizeChatbotTrigger(aliasInput, prefix);
        const ap = `${path}.aliases[${ai}]`;
        if (!alias) fail("INVALID_ALIAS", ap);
        else if (commandTokens.has(alias)||subcommandRoots.has(alias)) fail("TRIGGER_CONFLICT", ap);
        else { commandTokens.add(alias); aliases.push(alias); }
      }
    }

    const category = item.category === undefined ? "" : safeText(item.category, 0, 64)?.trim();
    if (category === undefined || category === null) fail("INVALID_CATEGORY", path + ".category");
    const tags = readTags(item.tags);
    if (tags === null) fail("INVALID_TAGS", path + ".tags");
    if (item.enabled !== undefined && typeof item.enabled !== "boolean") fail("INVALID_ENABLED", path + ".enabled");
    const availability = item.availability === undefined ? "always" : item.availability;
    if (availability !== "always" && availability !== "live" && availability !== "offline") fail("INVALID_AVAILABILITY", path + ".availability");
    const roles = readRolePredicate(item.roles);
    if (roles === null) fail("INVALID_ROLES", path + ".roles");
    const globalCooldownSeconds = optionalInt(item.globalCooldownSeconds, 0, MAX_COOLDOWN_SECONDS);
    const userCooldownSeconds = optionalInt(item.userCooldownSeconds, 0, MAX_COOLDOWN_SECONDS);
    const pointsCost = optionalInt(item.pointsCost, 0, MAX_POINTS_COST);
    if (globalCooldownSeconds === null) fail("INVALID_COOLDOWN", path + ".globalCooldownSeconds");
    if (userCooldownSeconds === null) fail("INVALID_COOLDOWN", path + ".userCooldownSeconds");
    if (pointsCost === null) fail("INVALID_POINTS_COST", path + ".pointsCost");
    const replyMode = item.replyMode === undefined ? "chat" : item.replyMode;
    if (replyMode !== "chat" && replyMode !== "reply" && replyMode !== "none") fail("INVALID_REPLY_MODE", path + ".replyMode");
    let template: string | null = null;
    if (item.template !== undefined && item.template !== null) {
      if (typeof item.template !== "string" || parseTemplate(item.template) === null) fail("INVALID_TEMPLATE", path + ".template");
      else template = item.template.normalize("NFC");
    }
    let actionRef: string | null = null;
    if (item.actionRef !== undefined && item.actionRef !== null) {
      if (typeof item.actionRef !== "string" || !SAFE_ID.test(item.actionRef)) fail("INVALID_ACTION_REF", path + ".actionRef");
      else actionRef = item.actionRef;
    }
    if ((replyMode === "chat" || replyMode === "reply") && template === null) fail("MISSING_REPLY_TEMPLATE", path + ".template");
    if (replyMode === "none" && (template !== null || actionRef === null)) fail("INVALID_ACTION_ONLY_COMMAND", path + ".replyMode");
    if(chatbotPublicAggregateVariables(chatbotTemplateVariableNames(template)).length&&(pointsCost!==0||actionRef!==null||replyMode==="none"))fail("INVALID_PUBLIC_AGGREGATE_COMMAND",path+".template");
    const argumentPolicy=item.argumentPolicy===undefined?undefined:normalizeCommandArgumentPolicy(item.argumentPolicy);
    if(item.argumentPolicy!==undefined&&(!argumentPolicy||actionRef!==null||replyMode==="none"||template===null||
        (!argumentPolicyTemplateCompatible(argumentPolicy,chatbotTemplateVariableNames(template))||pointsCost!==0&&argumentPolicy.fields.some(f=>f.defaultValue!==undefined))))fail("INVALID_ARGUMENT_POLICY",path+".argumentPolicy");
    // Compound commands remain exact, free, aliasless replies. The only new
    // form is a two-token route with a bounded typed positional policy.
    if(trigger&&chatbotSubcommand(trigger)){
      const names=[...chatbotTemplateVariableNames(template)];
      const typed= item.argumentPolicy!==undefined&&isChatbotSubcommandArgumentPolicy(trigger,template,argumentPolicy);
      const legacyUnsafe= item.argumentPolicy===undefined&&names.some(n=>n.startsWith("args.")||n.startsWith("args[")||n==="random.choice"||isChatbotCalculationVariable(n));
      if(aliases.length!==0||pointsCost!==0||actionRef!==null||replyMode==="none"||item.publicListed===true&&typed||item.argumentPolicy!==undefined&&!typed||legacyUnsafe)fail("INVALID_SUBCOMMAND",path+".trigger");
    }
    const counterNames=chatbotTemplateVariableNames(template);
    let counterBinding:ChatbotCommand["counterBinding"];
    if(counterNames.has("counter.value")||item.counterBinding!==undefined){
      const b=item.counterBinding;
      if(!isRecord(b)||Object.keys(b).length!==2||!hasOnlyKeys(b,["counterId","discloseToChat"])||typeof b.counterId!=="string"||!(/^[a-z][a-z0-9_-]{0,39}$/u.test(b.counterId))||["constructor","prototype","__proto__"].includes(b.counterId)||b.discloseToChat!==true||!counterNames.has("counter.value")||counterNames.size!==1||pointsCost!==0||actionRef!==null||replyMode==="none"||availability!=="always"||item.publicListed===true||item.argumentPolicy!==undefined||!trigger||chatbotSubcommand(trigger))fail("INVALID_COUNTER_DISCLOSURE",path+".counterBinding");
      else counterBinding={counterId:b.counterId,discloseToChat:true};
    }
    let counterMutation:ChatbotCommand["counterMutation"];
    if(item.counterMutation!==undefined||actionRef==="named-counter:mutate"){
      const m=item.counterMutation;
      const validId=isRecord(m)&&typeof m.counterId==="string"&&/^[a-z][a-z0-9_-]{0,39}$/u.test(m.counterId)&&!["constructor","prototype","__proto__"].includes(m.counterId);
      const validOp=isRecord(m)&&(m.operation==="add"||m.operation==="sub"||m.operation==="set"||m.operation==="reset");
      const validArg=isRecord(m)&&(m.operation==="reset"?m.argument===null:m.operation==="set"?intInRange(m.argument,-1000000000,1000000000):intInRange(m.argument,1,1000000));
      if(!isRecord(m)||Object.keys(m).length!==4||!hasOnlyKeys(m,["counterId","operation","argument","confirmed"])||!validId||!validOp||!validArg||m.confirmed!==true||
        actionRef!=="named-counter:mutate"||template!=="Számláló módosítva."||replyMode!=="chat"||availability!=="always"||pointsCost!==0||counterBinding||item.publicListed===true||item.argumentPolicy!==undefined||
        aliases.length!==0||!trigger||chatbotSubcommand(trigger)||!roles||roles.ownerBypass||roles.anyOf.length!==1||roles.anyOf[0]!=="owner"||roles.allOf.length||roles.noneOf.length)fail("INVALID_COUNTER_MUTATION",path+".counterMutation");
      else counterMutation={counterId:m.counterId as string,operation:m.operation as "add"|"sub"|"set"|"reset",argument:m.argument as number|null,confirmed:true};
    }
    const followNames=chatbotTemplateVariableNames(template),followAge=followNames.has(SELF_FOLLOW_AGE_VARIABLE);
    if((followAge||item.followAgeDisclosure!==undefined)&&(!followAge||item.followAgeDisclosure!==true||followNames.size!==1||pointsCost!==0||actionRef!==null||replyMode!=="reply"||availability!=="always"||item.publicListed===true||item.argumentPolicy!==undefined||counterBinding||counterMutation||item.timeTarget!==undefined||!trigger||chatbotSubcommand(trigger)||aliases.length!==0||globalCooldownSeconds===null||globalCooldownSeconds<10||userCooldownSeconds===null||userCooldownSeconds<60))fail("INVALID_SELF_FOLLOWAGE_DISCLOSURE",path+".followAgeDisclosure");
    const replyPool=item.replyPool===undefined?undefined:normalizeChatbotReplyPool(item.replyPool);
    if(item.replyPool!==undefined&&(!replyPool||template!=="{{random.choice}}"||pointsCost!==0||actionRef!==null||replyMode==="none"||item.publicListed===true||item.argumentPolicy!==undefined||counterBinding||counterMutation||item.timeTarget!==undefined||item.followAgeDisclosure!==undefined||!trigger||chatbotSubcommand(trigger)))fail("INVALID_REPLY_POOL",path+".replyPool");
    let quoteBinding:ChatbotCommand["quoteBinding"];
    if(item.quoteBinding!==undefined){
      const b=item.quoteBinding;
      if(!isRecord(b)||Object.keys(b).length!==2||!hasOnlyKeys(b,["quotes","discloseToChat"])||b.discloseToChat!==true||!Array.isArray(b.quotes)||b.quotes.length<1||b.quotes.length>20||
        !b.quotes.every(q=>isRecord(q)&&Object.keys(q).length===2&&hasOnlyKeys(q,["quoteId","revision"])&&validQuoteId(q.quoteId)&&intInRange(q.revision,1,2147483647))||
        new Set(b.quotes.map(q=>q.quoteId)).size!==b.quotes.length||template!=="{{random.choice}}"||pointsCost!==0||actionRef!==null||replyMode==="none"||availability!=="always"||
        item.publicListed===true||item.argumentPolicy!==undefined||counterBinding||counterMutation||item.replyPool!==undefined||item.timeTarget!==undefined||item.followAgeDisclosure!==undefined||!trigger||chatbotSubcommand(trigger)||aliases.length!==0||
        globalCooldownSeconds===null||globalCooldownSeconds<5||userCooldownSeconds===null||userCooldownSeconds<15)fail("INVALID_QUOTE_DISCLOSURE",path+".quoteBinding");
      else quoteBinding={quotes:b.quotes.map(q=>({quoteId:q.quoteId,revision:q.revision})),discloseToChat:true};
    }
    const temporalNames=chatbotTemplateVariableNames(template);
    const needsTemporal=CHATBOT_TEMPORAL_VARIABLES.some(name=>temporalNames.has(name));
    const timeTarget=item.timeTarget===undefined?undefined:normalizeChatbotTimeTarget(item.timeTarget);
    if((needsTemporal||item.timeTarget!==undefined)&&(!needsTemporal||item.timeTarget!==undefined&&!timeTarget||[...temporalNames].some(n=>!(CHATBOT_TEMPORAL_VARIABLES as readonly string[]).includes(n))||pointsCost!==0||actionRef!==null||replyMode==="none"||availability!=="always"||item.argumentPolicy!==undefined||counterBinding||counterMutation||!trigger||chatbotSubcommand(trigger)))fail("INVALID_TEMPORAL_COMMAND",path+".timeTarget");
    const pointDropStatus=chatbotTemplateVariableNames(template).has("pointdrop.status");
    if((pointDropStatus||item.pointDropStatusDisclosure!==undefined)&&(!pointDropStatus||item.pointDropStatusDisclosure!==true||template!=="{{pointdrop.status}}"||pointsCost!==0||actionRef!==null||replyMode!=="reply"||availability!=="always"||item.publicListed===true||item.argumentPolicy!==undefined||counterBinding||counterMutation||item.replyPool!==undefined||item.quoteBinding!==undefined||item.timeTarget!==undefined||item.followAgeDisclosure!==undefined||!trigger||chatbotSubcommand(trigger)||aliases.length!==0||!roles||roles.ownerBypass||!roles.anyOf.includes("owner")||roles.anyOf.some(x=>x!=="owner"&&x!=="moderator")||roles.allOf.length||roles.noneOf.length||globalCooldownSeconds===null||globalCooldownSeconds<5||userCooldownSeconds===null||userCooldownSeconds<15))fail("INVALID_POINT_DROP_STATUS_DISCLOSURE",path+".pointDropStatusDisclosure");
    const rewardStatus=chatbotTemplateVariableNames(template).has("reward.status");
    if((rewardStatus||item.rewardStatusDisclosure!==undefined)&&(!rewardStatus||item.rewardStatusDisclosure!==true||template!=="{{reward.status}}"||pointsCost!==0||actionRef!==null||replyMode!=="reply"||availability!=="always"||item.publicListed===true||item.argumentPolicy!==undefined||counterBinding||counterMutation||item.replyPool!==undefined||item.quoteBinding!==undefined||item.timeTarget!==undefined||item.followAgeDisclosure!==undefined||item.pointDropStatusDisclosure!==undefined||!trigger||chatbotSubcommand(trigger)||aliases.length!==0||!roles||roles.ownerBypass||roles.anyOf.length||roles.allOf.length||roles.noneOf.length||globalCooldownSeconds===null||globalCooldownSeconds<5||userCooldownSeconds===null||userCooldownSeconds<15))fail("INVALID_REWARD_STATUS_DISCLOSURE",path+".rewardStatusDisclosure");
    if (item.publicListed !== undefined && typeof item.publicListed !== "boolean") fail("INVALID_PUBLIC_LISTING", path + ".publicListed");
    const locale = item.locale === undefined ? "hu" : item.locale;
    if (typeof locale !== "string" || !LOCALE.test(locale)) fail("INVALID_LOCALE", path + ".locale");

    if (errors.length === before && errors.length < 256) {
      commands.push({
        id: id!, trigger: trigger!, aliases, category: category!, tags: tags!, enabled: item.enabled !== false,
        availability: availability as ChatbotAvailability, roles: roles!,
        globalCooldownSeconds: globalCooldownSeconds!, userCooldownSeconds: userCooldownSeconds!, pointsCost: pointsCost!,
        replyMode: replyMode as ChatbotReplyMode, template, actionRef, locale: locale as string, ...(argumentPolicy?{argumentPolicy}:{}), ...(item.publicListed===true?{publicListed:true as const}:{}), ...(counterBinding?{counterBinding}:{}), ...(counterMutation?{counterMutation}:{}), ...(timeTarget?{timeTarget}:{}), ...(followAge?{followAgeDisclosure:true as const}:{}), ...(replyPool?{replyPool}:{}), ...(quoteBinding?{quoteBinding}:{}), ...(pointDropStatus?{pointDropStatusDisclosure:true as const}:{}), ...(rewardStatus?{rewardStatusDisclosure:true as const}:{})
      });
    }
  }
  for(const parent of commands){
    if(!parent.argumentPolicy)continue;
    const route=parent.trigger.split(" ");
    if(route.length!==2)continue;
    const child=commands.find(command=>{
      const childRoute=command.trigger.split(" ");
      return childRoute.length===3&&childRoute[0]===route[0]&&childRoute[1]===route[1]&&subcommandArgumentAcceptsRouteToken(parent.argumentPolicy,childRoute[2]);
    });
    if(child){const index=commands.indexOf(parent);fail("TRIGGER_CONFLICT",`commands[${index}].trigger`);}
  }
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    config: {
      siteId: raw.siteId as string, platform: "twitch", channelId: raw.channelId as string, botUserId: raw.botUserId as string,
      revision: raw.revision as number, enabled: raw.enabled === true, prefix: prefix!, automationUserIds, commands
    }
  };
}

function eventRoles(event: ChatbotCommandEvent, channelId: string): Set<ChatbotRole> {
  const roles = new Set<ChatbotRole>(["viewer"]);
  if (event.userId === channelId) roles.add("owner");
  for (const badge of event.badges) if (BADGE_ROLES.has(badge as ChatbotRole)) roles.add(badge as ChatbotRole);
  return roles;
}
function rolesMatch(predicate: ChatbotRolePredicate, roles: Set<ChatbotRole>): boolean {
  if (predicate.ownerBypass && roles.has("owner")) return true;
  return predicate.allOf.every(role => roles.has(role)) &&
    (predicate.anyOf.length === 0 || predicate.anyOf.some(role => roles.has(role))) &&
    predicate.noneOf.every(role => !roles.has(role));
}

export function formatChatbotHumanUptime(value:unknown,language:"hu"|"en"="hu"):string|null {
  if(!intInRange(value,0,Number.MAX_SAFE_INTEGER))return null;
  const hours=Math.floor(value/3600),minutes=Math.floor((value%3600)/60),seconds=value%60;
  if(language==="en"){
    const unit=(n:number,singular:string)=>n===1?`1 ${singular}`:`${n} ${singular}s`;
    return [hours?unit(hours,"hour"):"",minutes?unit(minutes,"minute"):"",seconds?unit(seconds,"second"):""].filter(Boolean).join(" ")||"0 seconds";
  }
  return [hours?hours+" óra":"",minutes?minutes+" perc":"",seconds||!hours&&!minutes?seconds+" mp":""].filter(Boolean).join(" ");
}

function templateValue(name: string, event: ChatbotCommandEvent, parsed: ChatbotParsedCommand, ctx: ChatbotDecisionContext, config?:ChatbotConfig,timeTarget?:string,argumentPolicy?:CommandArgumentPolicy): string | null {
  if((CHATBOT_TEMPORAL_VARIABLES as readonly string[]).includes(name))return timeTarget&&parsed.argsText!==""?null:renderChatbotTemporal(name,event.occurredAtMs,timeTarget??parsed.argsText);
  if(name==="commands.public")return config&&config.siteId===event.siteId&&config.channelId===event.channelId&&config.platform===event.platform?renderPublicChatbotCommandNames(config):null;
  if (chatbotCommandClockVariable(name)) return resolveChatbotCommandClock(name,event.occurredAtMs);
  if (name === "user.display_name") return safeText(event.displayName, 1, 80);
  if (name === "user.login") return typeof event.login === "string" && /^[A-Za-z0-9_]{1,25}$/u.test(event.login) ? event.login.toLowerCase() : null;
  if (name === "user.id" || name === "channel.id") { const id=name==="user.id"?event.userId:event.channelId; return typeof id==="string"&&/^[1-9]\d{0,31}$/u.test(id)?id:null; }
  if (name === "command.invoked") return normalizeChatbotCommandName(parsed.trigger)===parsed.trigger ? parsed.trigger : null;
  if (name === "user.roles") {
    // These are the same verified Twitch roles as the permission predicate,
    // not raw badge metadata or application/tenant administrator privileges.
    const roles = eventRoles(event, event.channelId);
    return [...ROLES].filter(role => roles.has(role)).join(", ");
  }
  if (name === "args.text") return parsed.argsText;
  if (name === "args.count") return String(parsed.argsText ? parsed.argsText.split(/\s+/u).length : 0);
  if (name === "args.mention") {
    // A literal first @login, never a lookup or a claim that the user exists.
    const first = typeof event.text === "string" ? event.text.trim().split(/\s+/u)[1] : undefined;
    return event.firstMentionAscii !== false && typeof first === "string" && first === parsed.args[0] && /^@[A-Za-z0-9_]{1,25}$/u.test(first) ? first.slice(1).toLowerCase() : null;
  }
  const index = /^args\[([0-9])\]$/u.exec(name);
  if (index) return parsed.args[Number(index[1])] ?? commandPositionalDefault(argumentPolicy,Number(index[1]));
  if (name === "points.balance") return intInRange(ctx.pointsBalance, 0, Number.MAX_SAFE_INTEGER) ? String(ctx.pointsBalance) : null;
  // Only own properties of the trusted context variable dictionary can be
  // substituted. The template is never an object-path expression evaluator.
  const variables = ctx.variables;
  if (name === "stream.uptime_human" || name === "stream.uptime_human_en") {
    const n = variables && Object.hasOwn(variables,"stream.uptime") ? variables["stream.uptime"] : undefined;
    return formatChatbotHumanUptime(n,name==="stream.uptime_human_en"?"en":"hu");
  }
  const value = variables && Object.hasOwn(variables, name) ? variables[name as ProvidedVariableName] : undefined;
  if (name === "stream.title") return ctx.liveStatus === "live" ? exactChatbotStreamTitle(value) : null;
  if (name === "stream.category_id") return ctx.liveStatus === "live" && typeof value === "string" && /^[1-9]\d{0,31}$/u.test(value) ? value : null;
  if (name === "random.dice") return intInRange(value,1,6) ? String(value) : null;
  if (name === "random.number") {const range=chatbotRandomRange(parsed.argsText);return range&&intInRange(value,range.min,range.max)?String(value):null;}
  if(isChatbotCalculationVariable(name))return renderChatbotCalculation(name,parsed.argsText);
  if(name===SELF_FOLLOW_AGE_VARIABLE)return formatSelfFollowAge(value);
  if(name==="counter.value")return intInRange(value,-1000000000,1000000000)?String(value):null;
  if(name==="channel.followers"||name==="channel.subscribers")return intInRange(value,0,Number.MAX_SAFE_INTEGER)?String(value):null;
  if (name === "command.count" || name === "stream.uptime") {
    return intInRange(value, 0, Number.MAX_SAFE_INTEGER) ? String(value) : null;
  }
  if (name === "site.url") {
    const text = safeText(value, 1, 300);
    if (text === null) return null;
    try {
      const url = new URL(text);
      if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return null;
      return text;
    } catch { return null; }
  }
  const max = name === "channel.name" ? 80 : name === "schedule.next" ? 200 : 120;
  return safeText(value, 1, max);
}
type TemplateRenderResult = { ok: true; message: string } | { ok: false; reason: "TEMPLATE_INVALID" | "TEMPLATE_VARIABLE_UNAVAILABLE" | "REPLY_INVALID" };
/** Single substitution pass. User text that contains {{...}} stays literal. */
export function renderChatbotTemplate(template: string, event: ChatbotCommandEvent, parsed: ChatbotParsedCommand, ctx: ChatbotDecisionContext, config?:ChatbotConfig,timeTarget?:string,argumentPolicy?:CommandArgumentPolicy): TemplateRenderResult {
  const parts = parseTemplate(template);
  if (parts === null) return { ok: false, reason: "TEMPLATE_INVALID" };
  let output = "";
  for (const part of parts) {
    const chunk = "literal" in part ? part.literal : templateValue(part.variable, event, parsed, ctx,config,timeTarget,argumentPolicy);
    if (chunk === null) return { ok: false, reason: "TEMPLATE_VARIABLE_UNAVAILABLE" };
    output += chunk;
    if (output.length > MAX_MESSAGE_CODEPOINTS * 2) return { ok: false, reason: "REPLY_INVALID" };
  }
  const message = safeText(output, 1, MAX_MESSAGE_CODEPOINTS)?.trim();
  // Never synthesize a slash-prefixed chat command from a user-controlled
  // replacement; real provider actions require explicit capability adapters.
  if (!message || message.startsWith("/")) return { ok: false, reason: "REPLY_INVALID" };
  return { ok: true, message };
}

/**
 * Evaluate a command against an authenticated, normalized event and read-only
 * trusted state. Fail closed for unknown live/budget/points data; cooldown
 * timestamps denote prior successful OR atomically reserved runs. The caller
 * must still enforce all transactional and provider permission constraints.
 */
export function evaluateChatbotCommand(rawConfig: unknown, event: ChatbotCommandEvent, ctx: ChatbotDecisionContext): ChatbotDecision {
  if (!event || event.verified !== true) return { status: "ignored", reason: "UNVERIFIED_EVENT" };
  const compiled = compileChatbotConfig(rawConfig);
  if (!compiled.ok) return { status: "blocked", reason: "CONFIG_INVALID" };
  const config = compiled.config;
  if (event.siteId !== config.siteId || event.platform !== config.platform || event.channelId !== config.channelId) {
    return { status: "ignored", reason: "SCOPE_MISMATCH" };
  }
  if (typeof event.userId !== "string" || !PROVIDER_ID.test(event.userId) ||
      typeof event.messageId !== "string" || !SAFE_ID.test(event.messageId) ||
      !Array.isArray(event.badges) || event.badges.length > 50 ||
      event.badges.some(badge => typeof badge !== "string" || !/^[A-Za-z0-9_-]{1,64}$/u.test(badge))) {
    return { status: "ignored", reason: "EVENT_INVALID" };
  }
  if (event.sourceChannelId !== undefined && event.sourceChannelId !== null) {
    if (typeof event.sourceChannelId !== "string" || !PROVIDER_ID.test(event.sourceChannelId)) return { status: "ignored", reason: "EVENT_INVALID" };
    if (event.sourceChannelId !== config.channelId) return { status: "ignored", reason: "SHARED_CHAT_EXTERNAL" };
  }
  if (event.userId === config.botUserId || config.automationUserIds.includes(event.userId)) return { status: "ignored", reason: "BOT_LOOP" };
  if (!ctx || !intInRange(ctx.nowMs, 0, Number.MAX_SAFE_INTEGER - MAX_COOLDOWN_SECONDS * 1000)) return { status: "blocked", reason: "STATE_INVALID" };
  if (event.occurredAtMs !== undefined) {
    if (!intInRange(event.occurredAtMs, 0, Number.MAX_SAFE_INTEGER) || event.occurredAtMs > ctx.nowMs + 5000 || event.occurredAtMs < ctx.nowMs - 600000) {
      return { status: "ignored", reason: "EVENT_STALE" };
    }
  }
  const resolved=resolveChatbotCommand(config,event.text);
  if(!resolved)return {status:"ignored",reason:"NO_COMMAND"};
  const {parsed,command}=resolved;
  if (!command) return { status: "ignored", reason: "COMMAND_UNKNOWN" };
  const blocked = (reason: string, retryAtMs?: number): ChatbotDecision => ({
    status: "blocked", reason, commandId: command.id, ...(retryAtMs === undefined ? {} : { retryAtMs })
  });
  if (!config.enabled) return blocked("BOT_PAUSED");
  if (!command.enabled) return blocked("COMMAND_DISABLED");
  if (!rolesMatch(command.roles, eventRoles(event, config.channelId))) return blocked("ROLE_DENIED");
  if (command.availability !== "always" && ctx.liveStatus !== command.availability) return blocked("AVAILABILITY_DENIED");
  if(!checkChatbotCommandArgumentPolicy(command,parsed))return blocked("ARGUMENT_POLICY_DENIED");
  if (command.replyMode !== "none") {
    if (!intInRange(ctx.remainingMessageBudget, 0, Number.MAX_SAFE_INTEGER)) return blocked("BUDGET_UNKNOWN");
    if (ctx.remainingMessageBudget === 0) return blocked("BUDGET_EXHAUSTED");
  }
  let retryAtMs = 0, cooldownReason = "";
  for (const [seconds, lastRun, reason] of [
    [command.globalCooldownSeconds, ctx.globalLastRunAtMs, "GLOBAL_COOLDOWN"],
    [command.userCooldownSeconds, ctx.userLastRunAtMs, "USER_COOLDOWN"]
  ] as const) {
    if (seconds === 0 || lastRun === undefined || lastRun === null) continue;
    if (!intInRange(lastRun, 0, ctx.nowMs)) return blocked("STATE_INVALID");
    const until = lastRun + seconds * 1000;
    if (until > ctx.nowMs && until > retryAtMs) { retryAtMs = until; cooldownReason = reason; }
  }
  if (retryAtMs > 0) return blocked(cooldownReason, retryAtMs);
  if (command.pointsCost > 0) {
    if (!intInRange(ctx.pointsBalance, 0, Number.MAX_SAFE_INTEGER)) return blocked("POINTS_UNAVAILABLE");
    if (ctx.pointsBalance < command.pointsCost) return blocked("POINTS_INSUFFICIENT");
  }

  let message: string | undefined;
  if (command.template !== null && command.replyMode !== "none") {
    if(command.rewardStatusDisclosure&&(typeof ctx.variables?.["reward.status"]!=="string"||!validQuoteText(ctx.variables["reward.status"])))return blocked("TEMPLATE_VARIABLE_UNAVAILABLE");
    if(command.pointDropStatusDisclosure&&(typeof ctx.variables?.["pointdrop.status"]!=="string"||!validQuoteText(ctx.variables["pointdrop.status"])))return blocked("TEMPLATE_VARIABLE_UNAVAILABLE");
    if(command.quoteBinding&&!validQuoteText(ctx.variables?.["random.choice"]))return blocked("TEMPLATE_VARIABLE_UNAVAILABLE");
    if(command.replyPool&&(typeof ctx.variables?.["random.choice"]!=="string"||!command.replyPool.includes(ctx.variables?.["random.choice"] as string)))return blocked("TEMPLATE_VARIABLE_UNAVAILABLE");
    const rendered = renderChatbotTemplate(command.template, event, parsed, ctx,config,command.timeTarget,command.argumentPolicy);
    if (!rendered.ok) return blocked(rendered.reason);
    message = rendered.message;
  }
  return {
    status: "ready",
    intent: {
      siteId: config.siteId, platform: config.platform, channelId: config.channelId, botUserId: config.botUserId,
      revision: config.revision, commandId: command.id, messageId: event.messageId, userId: event.userId,
      pointsCost: command.pointsCost, globalCooldownSeconds: command.globalCooldownSeconds,
      userCooldownSeconds: command.userCooldownSeconds, replyMode: command.replyMode,
      ...(message === undefined ? {} : { message }),
      ...(command.actionRef === null ? {} : { actionRef: command.actionRef })
    }
  };
}
