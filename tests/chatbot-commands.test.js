import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  compileChatbotConfig, evaluateChatbotCommand, normalizeChatbotPrefix,
  normalizeChatbotTrigger, normalizeChatbotCommandName, parseChatbotCommand, renderChatbotTemplate, sampleChatbotEntertainmentVariables, formatChatbotHumanUptime
} from '../src/core/chatbot-commands.ts';

const now = 1_800_000_000_000;
const config = (command = {}, overrides = {}) => ({
  siteId: 'site-1', platform: 'twitch', channelId: '123', botUserId: '456',
  revision: 1, enabled: true,
  commands: [{ id: 'help', trigger: 'Help', aliases: ['h'], template: 'Üdv!', ...command }],
  ...overrides
});
const event = (overrides = {}) => ({
  verified: true, siteId: 'site-1', platform: 'twitch', channelId: '123',
  messageId: '7c90a-evt', userId: '789', text: '!help', badges: [],
  displayName: 'Árvíztűrő', occurredAtMs: now,
  ...overrides
});
const state = (overrides = {}) => ({
  nowMs: now, liveStatus: 'offline', remainingMessageBudget: 20,
  ...overrides
});
const decide = (command, e = {}, ctx = {}, conf = {}) => evaluateChatbotCommand(config(command, conf), event(e), state(ctx));
function isReason(decision, status, reason) {
  assert.equal(decision.status, status);
  assert.equal(decision.reason, reason);
}
function invalid(raw, expectedCode) {
  const result = compileChatbotConfig(raw);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(issue => issue.code === expectedCode), JSON.stringify(result));
  assert.ok(result.errors.every(issue => Object.keys(issue).sort().join(',') === 'code,path'));
}

test('CB-02 config normalizes ASCII trigger/aliases, metadata, optional defaults and JSON roundtrip', () => {
  const raw = config({ trigger: ' !HELP ', aliases: ['?'], template: 'Hello' });
  invalid(raw, 'INVALID_ALIAS');
  const result = compileChatbotConfig(config({
    trigger: '#HELP', aliases: ['Hi', '#Szia'], category: ' Social ', tags: [' Hungarian ', 'Chat']
  }, { prefix: '#', enabled: undefined }));
  assert.equal(result.ok, true);
  assert.deepEqual(result.config, {
    siteId: 'site-1', platform: 'twitch', channelId: '123', botUserId: '456', revision: 1,
    enabled: false, prefix: '#', automationUserIds: [], commands: [{
      id: 'help', trigger: 'help', aliases: ['hi', 'szia'], category: 'Social', tags: ['Hungarian', 'Chat'],
      enabled: true, availability: 'always', roles: { anyOf: [], allOf: [], noneOf: [], ownerBypass: false },
      globalCooldownSeconds: 0, userCooldownSeconds: 0, pointsCost: 0,
      replyMode: 'chat', template: 'Üdv!', actionRef: null, locale: 'hu'
    }]
  });
  assert.deepEqual(compileChatbotConfig(JSON.parse(JSON.stringify(result.config))), result);
});

test('CB-02 strict config rejects invalid fields, token/ID collisions and unsafe syntax', () => {
  for (const [override, code] of [
    [{ platform: 'youtube' }, 'INVALID_PLATFORM'], [{ botUserId: '123' }, 'INVALID_BOT_IDENTITY'],
    [{ siteId: '' }, 'INVALID_SITE'], [{ revision: -1 }, 'INVALID_REVISION'],
    [{ prefix: '/' }, 'INVALID_PREFIX'], [{ prefix: '!!' }, 'INVALID_PREFIX'],
    [{ enabled: 1 }, 'INVALID_ENABLED'], [{ automationUserIds: ['abc'] }, 'INVALID_AUTOMATION_USERS'],
    [{ commands: Array(201).fill({}) }, 'INVALID_COMMANDS'], [{ unknown: true }, 'INVALID_CONFIG']
  ]) invalid(config({}, override), code);
  for (const [override, code] of [
    [{ trigger: 'hel p' }, 'INVALID_SUBCOMMAND'], [{ trigger: 'three token route too deep' }, 'INVALID_TRIGGER'], [{ trigger: 'K' }, 'INVALID_TRIGGER'],
    [{ trigger: 'x'.repeat(33) }, 'INVALID_TRIGGER'], [{ trigger: 'hé' }, 'INVALID_TRIGGER'],
    [{ aliases: ['HELP'] }, 'TRIGGER_CONFLICT'], [{ aliases: ['a', '!A'] }, 'TRIGGER_CONFLICT'],
    [{ aliases: Array.from({ length: 11 }, (_, i) => String(i)) }, 'INVALID_ALIASES'],
    [{ globalCooldownSeconds: -1 }, 'INVALID_COOLDOWN'], [{ userCooldownSeconds: 86401 }, 'INVALID_COOLDOWN'],
    [{ pointsCost: 1.5 }, 'INVALID_POINTS_COST'], [{ pointsCost: 1000001 }, 'INVALID_POINTS_COST'],
    [{ roles: { anyOf: ['admin'] } }, 'INVALID_ROLES'], [{ roles: { allOf: ['vip'], noneOf: ['vip'] } }, 'INVALID_ROLES'],
    [{ roles: { anyOf: ['vip', 'subscriber'], noneOf: ['vip', 'subscriber'] } }, 'INVALID_ROLES'],
    [{ roles: { anyOf: ['vip', 'vip'] } }, 'INVALID_ROLES'],
    [{ roles: { ownerBypass: 'true' } }, 'INVALID_ROLES'],
    [{ availability: 'scheduled' }, 'INVALID_AVAILABILITY'], [{ tags: ['a', 'A'] }, 'INVALID_TAGS'],
    [{ locale: 'invalid' }, 'INVALID_LOCALE'], [{ actionRef: 'https://x.test' }, 'INVALID_ACTION_REF'],
    [{ replyMode: 'whisper' }, 'INVALID_REPLY_MODE'], [{ template: '{{env.TWITCH_SECRET}}' }, 'INVALID_TEMPLATE'],
    [{ template: '{{user.constructor}}' }, 'INVALID_TEMPLATE'], [{ template: 'hi }}' }, 'INVALID_TEMPLATE'],
    [{ template: '{{args[10]}}' }, 'INVALID_TEMPLATE'], [{ template: '{{' }, 'INVALID_TEMPLATE'],
    [{ template: 'a'.repeat(501) }, 'INVALID_TEMPLATE'], [{ template: '{{args.text}}'.repeat(25) }, 'INVALID_TEMPLATE'],
    [{ template: null }, 'MISSING_REPLY_TEMPLATE'], [{ replyMode: 'none' }, 'INVALID_ACTION_ONLY_COMMAND'],
    [{ customCode: 'alert(1)' }, 'INVALID_COMMAND']
  ]) invalid(config(override), code);
  invalid(config({}, { commands: [
    { id: 'a', trigger: 'one', template: 'a', enabled: false, aliases: ['h'] },
    { id: 'b', trigger: '!H', template: 'b' }
  ] }), 'TRIGGER_CONFLICT');
  invalid(config({}, { commands: [
    { id: 'same', trigger: 'one', template: 'a' }, { id: 'same', trigger: 'two', template: 'b' }
  ] }), 'DUPLICATE_ID');
});

test('CB-02 parser recognizes only exact prefix-bearing ASCII token, case-insensitive', () => {
  assert.equal(normalizeChatbotPrefix('！'), null);
  assert.equal(normalizeChatbotPrefix('!'), '!');
  assert.equal(normalizeChatbotTrigger('!HeLp'), 'help');
  for (const raw of ['help', 'hey !help', '!!help', '!help?', '!hé', '!K', '！help', '!help\narg', '\u0000!help']) {
    assert.equal(parseChatbotCommand(raw), null, JSON.stringify(raw));
  }
  assert.deepEqual(parseChatbotCommand('  !HeLp  café  one  '), { trigger: 'help', args: ['café', 'one'], argsText: 'café  one' });
  assert.deepEqual(parseChatbotCommand('#a-b _x', '#'), { trigger: 'a-b', args: ['_x'], argsText: '_x' });
  assert.equal(parseChatbotCommand('!help 1 2 3 4 5 6 7 8 9 10 11').args.length, 10);
  isReason(decide({}, { text: '!helper' }), 'ignored', 'COMMAND_UNKNOWN');
  isReason(decide({}, { text: '!help?' }), 'ignored', 'NO_COMMAND');
  assert.equal(decide({}, { text: '!h' }).status, 'ready');
  assert.equal(decide({ trigger: 'k' }, { text: '!K' }).status, 'ignored');
});

test('CB-02 role predicates are independent attributed badges, no moderator/member hierarchy', () => {
  const access = { roles: { allOf: ['subscriber'], anyOf: ['vip', 'moderator'], noneOf: ['founder'] } };
  isReason(decide(access, { badges: ['vip'] }), 'blocked', 'ROLE_DENIED');
  isReason(decide(access, { badges: ['moderator'] }), 'blocked', 'ROLE_DENIED');
  isReason(decide(access, { badges: ['subscriber'] }), 'blocked', 'ROLE_DENIED');
  isReason(decide(access, { badges: ['vip', 'subscriber', 'founder'] }), 'blocked', 'ROLE_DENIED');
  assert.equal(decide(access, { badges: ['vip', 'subscriber'] }).status, 'ready');
  assert.equal(decide(access, { badges: ['moderator', 'subscriber'] }).status, 'ready');
  isReason(decide(access, { userId: '123', badges: [] }), 'blocked', 'ROLE_DENIED');
  assert.equal(decide({ roles: { ...access.roles, ownerBypass: true } }, { userId: '123' }).status, 'ready');
  isReason(decide({ roles: { allOf: ['owner'] } }, { badges: ['broadcaster', 'owner', 'admin'] }), 'blocked', 'ROLE_DENIED');
  assert.equal(decide({ roles: { allOf: ['owner'] } }, { userId: '123' }).status, 'ready');
  assert.equal(decide({ roles: { allOf: ['viewer'] } }, { badges: ['moderator'] }).status, 'ready');
});

test('CB-02 tenant boundaries, verification, shared chat, automation exclusions and freshness', () => {
  for (const [e, reason] of [
    [{ verified: false }, 'UNVERIFIED_EVENT'], [{ siteId: 'site-2' }, 'SCOPE_MISMATCH'],
    [{ channelId: '321' }, 'SCOPE_MISMATCH'], [{ platform: 'kick' }, 'SCOPE_MISMATCH'],
    [{ sourceChannelId: '321' }, 'SHARED_CHAT_EXTERNAL'], [{ sourceChannelId: '???' }, 'EVENT_INVALID'],
    [{ userId: '456' }, 'BOT_LOOP'], [{ userId: 'robot' }, 'EVENT_INVALID'],
    [{ messageId: '' }, 'EVENT_INVALID'], [{ badges: ['invalid badge'] }, 'EVENT_INVALID'],
    [{ occurredAtMs: now - 600001 }, 'EVENT_STALE'], [{ occurredAtMs: now + 5001 }, 'EVENT_STALE']
  ]) isReason(decide({}, e), 'ignored', reason);
  isReason(decide({}, { userId: '987' }, {}, { automationUserIds: ['987'] }), 'ignored', 'BOT_LOOP');
  assert.equal(decide({}, { sourceChannelId: '123' }).status, 'ready');
  assert.equal(decide({}, { sourceChannelId: null }).status, 'ready');
});

test('CB-02 paused and disabled bots, live/offline gates and unknown live state', () => {
  isReason(decide({}, {}, {}, { enabled: false }), 'blocked', 'BOT_PAUSED');
  isReason(decide({ enabled: false }), 'blocked', 'COMMAND_DISABLED');
  for (const [availability, liveStatus] of [['live', 'offline'], ['offline', 'live'], ['offline', 'unknown'], ['live', 'unknown']]) {
    isReason(decide({ availability }, {}, { liveStatus }), 'blocked', 'AVAILABILITY_DENIED');
  }
  assert.equal(decide({ availability: 'live' }, {}, { liveStatus: 'live' }).status, 'ready');
  assert.equal(decide({ availability: 'offline' }).status, 'ready');
  assert.equal(decide({ availability: 'always' }, {}, { liveStatus: 'unknown' }).status, 'ready');
});

test('CB-02 finite budget, cooldown and points state produce explicit decisions, no side effects', () => {
  isReason(decide({}, {}, { remainingMessageBudget: undefined }), 'blocked', 'BUDGET_UNKNOWN');
  isReason(decide({}, {}, { remainingMessageBudget: -1 }), 'blocked', 'BUDGET_UNKNOWN');
  isReason(decide({}, {}, { remainingMessageBudget: 0 }), 'blocked', 'BUDGET_EXHAUSTED');
  isReason(decide({}, {}, { nowMs: NaN }), 'blocked', 'STATE_INVALID');
  const cooldown = { globalCooldownSeconds: 10, userCooldownSeconds: 20 };
  assert.deepEqual(decide(cooldown, {}, { globalLastRunAtMs: now - 1000 }), { status: 'blocked', reason: 'GLOBAL_COOLDOWN', commandId: 'help', retryAtMs: now + 9000 });
  assert.deepEqual(decide(cooldown, {}, { globalLastRunAtMs: now - 1000, userLastRunAtMs: now - 2000 }), { status: 'blocked', reason: 'USER_COOLDOWN', commandId: 'help', retryAtMs: now + 18000 });
  isReason(decide(cooldown, {}, { globalLastRunAtMs: now + 1 }), 'blocked', 'STATE_INVALID');
  isReason(decide(cooldown, {}, { userLastRunAtMs: NaN }), 'blocked', 'STATE_INVALID');
  assert.equal(decide(cooldown, {}, { globalLastRunAtMs: now - 10000, userLastRunAtMs: now - 20000 }).status, 'ready');
  isReason(decide({ pointsCost: 10 }), 'blocked', 'POINTS_UNAVAILABLE');
  isReason(decide({ pointsCost: 10 }, {}, { pointsBalance: 9 }), 'blocked', 'POINTS_INSUFFICIENT');
  isReason(decide({ pointsCost: 10, template: '{{clock.utc_date_hu}}' }, {}, { pointsBalance: 9 }), 'blocked', 'POINTS_INSUFFICIENT');
  assert.equal(decide({ pointsCost: 10, template: '{{clock.utc_date_en}}' }, {}, { pointsBalance: 10 }).intent.message, 'January 15, 2027');
  const c = { pointsCost: 10, globalCooldownSeconds: 10, userCooldownSeconds: 20, replyMode: 'reply', actionRef: 'action:welcome' };
  const source = state({ pointsBalance: 10 });
  const sourceCopy = structuredClone(source);
  assert.deepEqual(evaluateChatbotCommand(config(c), event(), source), { status: 'ready', intent: {
    siteId: 'site-1', platform: 'twitch', channelId: '123', botUserId: '456', revision: 1,
    commandId: 'help', messageId: '7c90a-evt', userId: '789', pointsCost: 10,
    globalCooldownSeconds: 10, userCooldownSeconds: 20, replyMode: 'reply', message: 'Üdv!', actionRef: 'action:welcome'
  } });
  assert.deepEqual(source, sourceCopy);
});

test('CB-02 allowlisted, typed template variables and nonrecursive plain text substitution', () => {
  const template = '{{user.display_name}} @ {{channel.name}} ~ {{stream.game}} {{stream.uptime}} | {{args[0]}} / {{args.text}} | {{site.url}} | {{points.balance}} | {{command.count}} | {{schedule.next}} | {{random.choice}}';
  const variables = { 'channel.name': 'SANCI', 'stream.game': 'Music', 'stream.uptime': 30, 'site.url': 'https://example.test/', 'command.count': 4, 'schedule.next': 'Holnap', 'random.choice': 'sárga' };
  const result = decide({ template }, { text: '!help {{points.balance}} <img>', displayName: 'Péter' }, { variables, pointsBalance: 12 });
  assert.equal(result.status, 'ready');
  assert.equal(result.intent.message, 'Péter @ SANCI ~ Music 30 | {{points.balance}} / {{points.balance}} <img> | https://example.test/ | 12 | 4 | Holnap | sárga');
  assert.deepEqual(renderChatbotTemplate('{{args[0]}}', event(), parseChatbotCommand('!h abc'), state()), { ok: true, message: 'abc' });
  for (const [name, vars] of [
    ['site.url', { 'site.url': 'javascript:alert(1)' }], ['site.url', { 'site.url': 'https://user:pass@example.test' }],
    ['site.url', { 'site.url': 'http://example.test' }], ['stream.uptime', { 'stream.uptime': '30' }],
    ['command.count', { 'command.count': -1 }], ['stream.game', { 'stream.game': '\nunsafe' }],
    ['random.choice', { 'random.choice': 'x'.repeat(121) }], ['channel.name', Object.create({ 'channel.name': 'proto' })]
  ]) isReason(decide({ template: `{{${name}}}` }, {}, { variables: vars }), 'blocked', 'TEMPLATE_VARIABLE_UNAVAILABLE');
  isReason(decide({ template: '{{args[1]}}' }, { text: '!help onlyone' }), 'blocked', 'TEMPLATE_VARIABLE_UNAVAILABLE');
  isReason(decide({ template: '{{user.display_name}}' }, { displayName: undefined }), 'blocked', 'TEMPLATE_VARIABLE_UNAVAILABLE');
});

test('English human uptime uses only the trusted numeric stream duration with correct units',()=>{
 assert.equal(formatChatbotHumanUptime(0,'en'),'0 seconds');assert.equal(formatChatbotHumanUptime(1,'en'),'1 second');
 assert.equal(formatChatbotHumanUptime(3661,'en'),'1 hour 1 minute 1 second');assert.equal(formatChatbotHumanUptime(7200,'en'),'2 hours');
 assert.equal(formatChatbotHumanUptime('3600','en'),null);assert.equal(formatChatbotHumanUptime(-1,'en'),null);
 const message='{{stream.uptime_human_en}}',vars={'stream.uptime':3661};
 assert.equal(decide({template:message},{},{variables:vars,liveStatus:'live'}).intent.message,'1 hour 1 minute 1 second');
 assert.equal(decide({template:message},{},{variables:{'stream.uptime_human_en':'forged'},liveStatus:'live'}).reason,'TEMPLATE_VARIABLE_UNAVAILABLE');
});

test('CB-02 output is bounded and slash commands are not synthesized; explicit action only', () => {
  isReason(decide({ template: '{{args.text}}' }, { text: '!help /ban someone' }), 'blocked', 'REPLY_INVALID');
  isReason(decide({ template: '/ban someone' }), 'blocked', 'REPLY_INVALID');
  isReason(decide({ template: 'x'.repeat(499) + '{{args[0]}}' }, { text: '!help ab' }), 'blocked', 'REPLY_INVALID');
  const precise = decide({ template: '😀'.repeat(499) + '{{args[0]}}' }, { text: '!help 😀' });
  assert.equal(precise.status, 'ready');
  assert.equal([...precise.intent.message].length, 500);
  isReason(decide({ template: '{{args.text}}' }), 'blocked', 'REPLY_INVALID');
  const action = decide({ replyMode: 'none', actionRef: 'action:raffle', template: null }, {}, { remainingMessageBudget: 0 });
  assert.equal(action.status, 'ready');
  assert.equal(action.intent.actionRef, 'action:raffle');
  assert.equal(action.intent.replyMode, 'none');
  assert.equal(Object.hasOwn(action.intent, 'message'), false);
  isReason(evaluateChatbotCommand(config({ trigger: '!' }), event(), state()), 'blocked', 'CONFIG_INVALID');
});

test('INT-011 optional typed positional policy validates before action, preserves legacy and requires bounded exact values',()=>{
 const argumentPolicy={fields:[{kind:'integer',required:true,min:-5,max:20},{kind:'choice',required:true,values:['piros','kék']},{kind:'word',required:false,maxLength:6}]};
 const command={argumentPolicy,template:'Választás: {{args[0]}} {{args[1]}}'};
 const compiled=compileChatbotConfig(config(command));assert.ok(compiled.ok);assert.deepEqual(compiled.config.commands[0].argumentPolicy,argumentPolicy);
 assert.deepEqual(compileChatbotConfig(JSON.parse(JSON.stringify(compiled.config))),compiled);
 assert.equal(decide(command,{text:'!h -5 kék'}).intent.message,'Választás: -5 kék');
 assert.equal(decide(command,{text:'!help 20 piros árvíz'}).status,'ready');
 isReason(decide({...command,pointsCost:10},{text:'!help 21 kék'},{pointsBalance:20}),'blocked','ARGUMENT_POLICY_DENIED');
 assert.equal(decide({...command,pointsCost:10},{text:'!help 20 kék'},{pointsBalance:20}).intent.pointsCost,10);
 for(const text of ['!help','!help 3','!help 21 kék','!help -6 piros','!help 0.1 kék','!help 001 piros','!help -0 kék','!help 4 KÉK','!help 4 kék hosszabb','!help 4 kék /mod','!help 4 kék extra foo','!help 4 kék a b c d e f g h i j'])isReason(decide(command,{text}),'blocked','ARGUMENT_POLICY_DENIED');
 isReason(decide({...command,roles:{anyOf:['vip']}},{text:'!help 0 piros'}),'blocked','ROLE_DENIED');
 isReason(decide(command,{siteId:'site-2',text:'!help 0 piros'}),'ignored','SCOPE_MISMATCH');
 isReason(decide(command,{sourceChannelId:'999',text:'!help 0 piros'}),'ignored','SHARED_CHAT_EXTERNAL');
 assert.equal(decide({template:'{{args[0]}}'},{text:'!help legacy'}).intent.message,'legacy');
 assert.equal(decide({argumentPolicy:{fields:[]}},{}).status,'ready');
 isReason(decide({argumentPolicy:{fields:[]}},{text:'!help extra'}),'blocked','ARGUMENT_POLICY_DENIED');
});
test('INT-011 invalid/unknown argument policies cannot compile or silently downgrade to legacy',()=>{
 const word={kind:'word',required:true,maxLength:10},choice={kind:'choice',required:true,values:['piros','kék']};
 for(const argumentPolicy of [null,{},[],{fields:[],extra:true},{fields:[{...word,maxLength:81}]},{fields:[{...word,required:'yes'}]},{fields:[{...word,required:false},word]},{fields:[...Array(11).fill(word)]},{fields:[{...word,regex:'.*'}]},{fields:[{kind:'integer',required:true,min:-1000001,max:0}]},{fields:[{kind:'integer',required:true,min:1,max:0}]},{fields:[{...choice,values:['a','a']}]},{fields:[{...choice,values:['é','e\u0301']}]},{fields:[{...choice,values:['a b','a']}]},{fields:[{...choice,values:['a,b','a']}]},{fields:[{...choice,values:['/mod','a']}]}])invalid(config({argumentPolicy}),'INVALID_ARGUMENT_POLICY');
 for(const changes of [{template:'{{args[1]}}'},{template:'{{random.choice}}'},{template:'{{args[0]}}',argumentPolicy:{fields:[{...word,required:false}]}},{actionRef:'queue'},{template:null,replyMode:'none',actionRef:'queue'}])invalid(config({argumentPolicy:{fields:[word]},...changes}),'INVALID_ARGUMENT_POLICY');
});


test('exact two- and three-token subcommands preserve parser behavior and never fall back to a parent route',()=>{
 const commands=[{id:'rules',trigger:'!Info Rules',template:'Rules for {{user.display_name}}',roles:{anyOf:['moderator']},globalCooldownSeconds:15,replyMode:'reply'},{id:'faq',trigger:'info faq',template:'FAQ',enabled:false},{id:'parent',trigger:'info set',template:'Parent'},{id:'nested',trigger:'info set rules',template:'Nested {{command.invoked}}'},{id:'legacy',trigger:'legacy',aliases:['l'],template:'Legacy {{args.text}}'}];
 const raw=config({}, {commands}),compiled=compileChatbotConfig(raw);assert.ok(compiled.ok);assert.deepEqual(compileChatbotConfig(JSON.parse(JSON.stringify(compiled.config))),compiled);assert.equal(compiled.config.commands[0].trigger,'info rules');
 const run=(text,extra={},ctx={})=>evaluateChatbotCommand(raw,event({text,badges:['moderator'],...extra}),state(ctx));
 assert.equal(run('  !INFO  RULES  ').intent.message,'Rules for Árvíztűrő');assert.equal(run('!info rules').intent.commandId,'rules');assert.equal(run('!l one two').intent.message,'Legacy one two');
 assert.equal(run('!info set').intent.message,'Parent');assert.equal(run('!info set rules').intent.message,'Nested info set rules');
 for(const t of ['!info','!info other','!info rules tail','!info set other','!info set rules tail','!info rul','!info RULES!','!info K','!info\u00a0rules','!info\u00a0anything rules','!info set rules too deep'])isReason(run(t),'ignored','COMMAND_UNKNOWN');
 assert.equal(normalizeChatbotCommandName('!INFO set rules'),'info set rules');assert.equal(normalizeChatbotCommandName('info set rules too deep'),null);
 isReason(run('!info rules',{badges:[]}),'blocked','ROLE_DENIED');isReason(run('!info rules',{}, {globalLastRunAtMs:now-100}),'blocked','GLOBAL_COOLDOWN');isReason(run('!info faq'),'blocked','COMMAND_DISABLED');isReason(run('!info rules',{siteId:'separate'}),'ignored','SCOPE_MISMATCH');
 const custom=config({}, {prefix:'#',commands:[{id:'a',trigger:'#manual view',template:'Custom'}]});assert.equal(evaluateChatbotCommand(custom,event({text:'#MANUAL VIEW'}),state()).intent.message,'Custom');
});
test('two-token typed subcommand validates only its own positional tail and a longer exact child wins first',()=>{
 const policy={fields:[{kind:'choice',required:true,values:['blue','red']},{kind:'integer',required:true,min:1,max:5}]};
 const raw=config({}, {commands:[{id:'vote',trigger:'info vote',template:'Vote {{args[0]}} · {{args[1]}}',argumentPolicy:policy,roles:{anyOf:['moderator']},globalCooldownSeconds:15},{id:'status',trigger:'info vote status',template:'Status'}]});
 assert.ok(compileChatbotConfig(raw).ok);
 const run=(text,badges=['moderator'])=>evaluateChatbotCommand(raw,event({text,badges}),state());
 assert.equal(run('!INFO VOTE blue 3').intent.message,'Vote blue · 3');
 isReason(run('!info vote'),'blocked','ARGUMENT_POLICY_DENIED');
 isReason(run('!info vote red 6'),'blocked','ARGUMENT_POLICY_DENIED');
 isReason(run('!info vote red 2 extra'),'blocked','ARGUMENT_POLICY_DENIED');
 isReason(run('!info vote purple 2'),'blocked','ARGUMENT_POLICY_DENIED');
 isReason(run('!info vote blue 3',[]),'blocked','ROLE_DENIED');
 assert.equal(run('!info vote status').intent.message,'Status');
 isReason(run('!info vote status extra'),'ignored','COMMAND_UNKNOWN');
 for(const command of [
  {trigger:'info vote',template:'{{args.text}}',argumentPolicy:policy},
  {trigger:'info vote',template:'{{args[0]}}',argumentPolicy:{fields:[{kind:'word',required:false,maxLength:8}]}},
  {trigger:'info vote',template:'{{args[0]}} {{args[1]}} {{args[2]}} {{args[3]}}',argumentPolicy:{fields:[{kind:'word',required:true,maxLength:8},{kind:'word',required:true,maxLength:8},{kind:'word',required:true,maxLength:8},{kind:'word',required:true,maxLength:8}]}},
  {trigger:'info vote advanced',template:'{{args[0]}}',argumentPolicy:{fields:[{kind:'word',required:true,maxLength:8}]}}
 ])assert.equal(compileChatbotConfig(config({}, {commands:[{id:'bad',...command}]})).ok,false);
});
test('subcommand family collisions and unsafe capability shapes fail closed regardless of order or enabled flag',()=>{
 const sub={id:'a',trigger:'info rules',template:'Rules',enabled:false};
 for(const other of [{id:'b',trigger:'INFO',template:'Root'},{id:'b',trigger:'unrelated',aliases:['info'],template:'Alias'},{id:'b',trigger:'INFO RULES',template:'Duplicate'}])for(const commands of [[sub,other],[other,sub]])invalid(config({}, {commands}),'TRIGGER_CONFLICT');
 for(const change of [{aliases:['other']},{pointsCost:1},{actionRef:'do-something'},{argumentPolicy:{fields:[]}},{template:'{{args.text}}'},{template:'{{args[0]}}'},{template:'{{random.choice}}'}])invalid(config({}, {commands:[{...sub,...change}]}),'INVALID_SUBCOMMAND');
 invalid(config({}, {commands:[{...sub,trigger:'info K'}]}),'INVALID_TRIGGER');invalid(config({}, {commands:[{...sub,trigger:'info\u00a0rules'}]}),'INVALID_TRIGGER');
 invalid(config({}, {commands:[{...sub,trigger:'info rules advanced extra'}]}),'INVALID_TRIGGER');
 const nested={...sub,id:'b',trigger:'info rules advanced'};assert.equal(compileChatbotConfig(config({}, {commands:[sub,nested]})).ok,true);
 for(const commands of [[nested,{id:'root',trigger:'info',template:'Root'}],[{id:'root',trigger:'info',template:'Root'},nested]])invalid(config({}, {commands}),'TRIGGER_CONFLICT');
 for(const change of [{aliases:['other']},{argumentPolicy:{fields:[]}},{pointsCost:1},{actionRef:'do-something'},{template:'{{args.text}}'}])invalid(config({}, {commands:[{...nested,...change}]}),'INVALID_SUBCOMMAND');
});

test('typed parent rejects exact child tokens in every registration order while legacy public compounds stay compatible',()=>{
 const overlaps=[
  {field:{kind:'word',required:true,maxLength:20},child:'status'},
  {field:{kind:'choice',required:true,values:['status','open']},child:'status'},
  {field:{kind:'integer',required:true,min:1,max:9},child:'3'}
 ];
 for(const {field,child} of overlaps){
  const parent={id:'typed-parent',trigger:'info vote',template:'Vote {{args[0]}}',argumentPolicy:{fields:[field]}};
  const exactChild={id:'exact-child',trigger:'info vote '+child,template:'Status',enabled:false,roles:{anyOf:['moderator']}};
  for(const commands of [[parent,exactChild],[exactChild,parent]]){
   const raw=config({}, {commands});invalid(raw,'TRIGGER_CONFLICT');
   isReason(evaluateChatbotCommand(raw,event({text:'!info vote '+child,badges:['moderator']}),state()),'blocked','CONFIG_INVALID');
  }
 }
 const listedLegacy=compileChatbotConfig(config({}, {commands:[
  {id:'listed-parent',trigger:'info set',template:'Parent',publicListed:true},
  {id:'listed-child',trigger:'info set rules',template:'Child',publicListed:true}
 ]}));
 assert.equal(listedLegacy.ok,true,JSON.stringify(listedLegacy));
 const listedTyped=compileChatbotConfig(config({}, {commands:[
  {id:'listed-typed',trigger:'info vote',template:'Vote {{args[0]}}',publicListed:true,argumentPolicy:{fields:[{kind:'choice',required:true,values:['blue','red']}]}}
 ]}));
 assert.equal(listedTyped.ok,false,'typed compound replies remain nonpublic');
});


test('INT-011 BR-03 safe sender roles, full argument count and ASCII mention are event-local',()=>{
 const t={template:'{{user.roles}} | {{args.count}} | {{args.mention}}'};
 const good=decide(t,{text:'!help @Mixed_Name one two',badges:['vip','subscriber','vip','admin']},{variables:{'user.roles':'owner','args.count':999,'args.mention':'forged'}});
 assert.equal(good.status,'ready');assert.equal(good.intent.message,'viewer, subscriber, vip | 3 | mixed_name');
 const ordinary=decide({template:'{{user.roles}} / {{args.count}}'},{text:'!help'});assert.equal(ordinary.intent.message,'viewer / 0');
 const owner=decide({template:'{{user.roles}}'},{userId:'123',badges:['moderator','founder']});assert.equal(owner.intent.message,'viewer, owner, moderator, founder');
 const overTen=decide({template:'{{args.count}}'},{text:'!help 1 2 3 4 5 6 7 8 9 10 11'});assert.equal(overTen.intent.message,'11');
 for(const text of ['!help','!help name','!help @bad-name','!help @@a','!help @K','!help @'+ 'a'.repeat(26),'!help plain @name'])isReason(decide(t,{text}),'blocked','TEMPLATE_VARIABLE_UNAVAILABLE');
 for(const e of [{verified:false},{siteId:'other'},{sourceChannelId:'999'}])assert.notEqual(decide(t,{...e,text:'!help @viewer'}).status,'ready');
 for(const template of ['{{args.count}}','{{args.mention}}'])invalid(config({trigger:'info rules',aliases:[],template}),'INVALID_SUBCOMMAND');
 invalid(config({template:'{{args.mention}}',argumentPolicy:{fields:[{kind:'word',required:false,maxLength:26}]}}),'INVALID_ARGUMENT_POLICY');
 assert.equal(decide({template:'{{args.mention}}',argumentPolicy:{fields:[{kind:'word',required:true,maxLength:26}]}},{text:'!help @VIEWER'}).intent.message,'viewer');
});

test('signed identity variables preserve exact decimal IDs, canonical login and actual invoked alias or subcommand',()=>{
 const template='{{user.login}} | {{user.id}} | {{channel.id}} | {{command.invoked}}';
 const good=decide({template},{text:'!H',login:'Mixed_Name',userId:'900719925474099300001'},{variables:{'user.login':'forged','user.id':'1','channel.id':'2','command.invoked':'forged'}});
 assert.equal(good.intent.message,'mixed_name | 900719925474099300001 | 123 | h');
 for(const login of [undefined,'','@name','K','wrong name','x'.repeat(26)])assert.equal(decide({template},{login}).reason,'TEMPLATE_VARIABLE_UNAVAILABLE');
 assert.equal(decide({template},{login:'viewer',userId:'000102'}).reason,'TEMPLATE_VARIABLE_UNAVAILABLE');
 assert.notEqual(decide({template},{login:'viewer',verified:false}).status,'ready');
 assert.notEqual(decide({template},{login:'viewer',channelId:'999'}).status,'ready');
 const sub=decide({template,trigger:'info rules',aliases:[]},{text:'!INFO RULES',login:'viewer'});
 assert.equal(sub.intent.message,'viewer | 789 | 123 | info rules');
});

test('signed command clock uses exact occurrence timestamp, UTC and Budapest DST rather than processing time or provided variables',()=>{
 const template='{{clock.utc_date}} | {{clock.utc_time}} | {{clock.utc_iso}} | {{clock.unix_seconds}} | {{clock.budapest_date}} | {{clock.budapest_time}}';
 const at=Date.parse('2026-03-29T01:30:00.123Z');
 const result=decide({template},{occurredAtMs:at},{nowMs:at+2500,variables:{'clock.utc_time':'forged','clock.budapest_time':'invalid'}});
 assert.equal(result.intent.message,'2026-03-29 | 01:30:00 | 2026-03-29T01:30:00.123Z | 1774747800 | 2026-03-29 | 03:30:00');
 const before=Date.parse('2026-03-29T00:59:59Z'),after=Date.parse('2026-03-29T01:00:00Z');
 assert.equal(decide({template:'{{clock.budapest_time}}'},{occurredAtMs:before},{nowMs:before}).intent.message,'01:59:59');
 assert.equal(decide({template:'{{clock.budapest_time}}'},{occurredAtMs:after},{nowMs:after}).intent.message,'03:00:00');
 const fall1=Date.parse('2026-10-25T00:30:00Z'),fall2=Date.parse('2026-10-25T01:30:00Z');
 for(const time of [fall1,fall2])assert.equal(decide({template:'{{clock.budapest_time}}'},{occurredAtMs:time},{nowMs:time}).intent.message,'02:30:00');
 const midnight=Date.parse('2026-12-25T23:59:59Z');
 assert.equal(decide({template:'{{clock.utc_date}} / {{clock.budapest_date}}'},{occurredAtMs:midnight},{nowMs:midnight}).intent.message,'2026-12-25 / 2026-12-26');
 assert.equal(decide({template},{occurredAtMs:undefined},{nowMs:at,variables:{'clock.utc_date':'forged'}}).reason,'TEMPLATE_VARIABLE_UNAVAILABLE');
 assert.equal(decide({template},{occurredAtMs:at-600001},{nowMs:at}).reason,'EVENT_STALE');
 assert.notEqual(decide({template},{occurredAtMs:at,sourceChannelId:'999'},{nowMs:at}).status,'ready');
 invalid(config({template:'{{clock.time[arbitrary]}}'}),'INVALID_TEMPLATE');
});

test('BR-03 fixed Hungarian and English clock formats keep the signed UTC and Budapest event time',()=>{
 const at=Date.parse('2026-03-29T01:30:00.123Z');
 const names=['clock.utc_date_hu','clock.utc_time_hu','clock.utc_date_en','clock.utc_time_en','clock.budapest_date_hu','clock.budapest_time_hu','clock.budapest_date_en','clock.budapest_time_en'];
 const template=names.map(name=>'{{'+name+'}}').join(' | ');
 const result=decide({template},{occurredAtMs:at},{nowMs:at+9000,variables:Object.fromEntries(names.map(name=>[name,'forged']))});
 assert.equal(result.status,'ready');
 assert.equal(result.intent.message,'2026. március 29. | 01:30:00 | March 29, 2026 | 01:30:00 AM | 2026. március 29. | 03:30:00 | March 29, 2026 | 03:30:00 AM');
 const before=Date.parse('2026-03-29T00:59:59Z'),after=Date.parse('2026-03-29T01:00:00Z');
 assert.equal(decide({template:'{{clock.budapest_time_hu}} / {{clock.budapest_time_en}}'},{occurredAtMs:before},{nowMs:before}).intent.message,'01:59:59 / 01:59:59 AM');
 assert.equal(decide({template:'{{clock.budapest_time_hu}} / {{clock.budapest_time_en}}'},{occurredAtMs:after},{nowMs:after}).intent.message,'03:00:00 / 03:00:00 AM');
 assert.equal(decide({template},{occurredAtMs:undefined},{nowMs:at}).reason,'TEMPLATE_VARIABLE_UNAVAILABLE');
 assert.equal(decide({template},{occurredAtMs:at-600001},{nowMs:at}).reason,'EVENT_STALE');
 invalid(config({template:'{{clock.utc_date_fr}}'}),'INVALID_TEMPLATE');
});

test('BR-02 public command visibility is explicit, strict, and private by default',()=>{
  assert.equal(compileChatbotConfig(config()).config.commands[0].publicListed,undefined);
  assert.equal(compileChatbotConfig(config({publicListed:false})).config.commands[0].publicListed,undefined);
  const a=compileChatbotConfig(config({publicListed:true}));assert.equal(a.config.commands[0].publicListed,true);
  assert.deepEqual(compileChatbotConfig(JSON.parse(JSON.stringify(a.config))),a);
  invalid(config({publicListed:'true'}),'INVALID_PUBLIC_LISTING');
});

test('public projection excludes hidden, restricted, paid, action-only and paused configuration; never exposes template or ID',async()=>{
 const {projectPublicChatbotCommands}=await import('../src/routes/public/chatbot-commands.ts');
 const mk=(id,fields={})=>({id,trigger:id,template:'SECRET_'+id,publicListed:true,...fields});
 const c=compileChatbotConfig(config({}, {commands:[mk('open',{aliases:['alias']}),mk('hidden',{publicListed:false}),mk('paid',{pointsCost:1}),mk('restricted',{roles:{anyOf:['moderator']}}),mk('disabled',{enabled:false}),mk('action',{template:null,replyMode:'none',actionRef:'flow:private'}),mk('bypass',{roles:{ownerBypass:true}})]}));assert.equal(c.ok,true,JSON.stringify(c));
 assert.deepEqual(projectPublicChatbotCommands(c.config),[{name:'!open',aliases:['!alias'],availability:'always',globalCooldownSeconds:0,userCooldownSeconds:0}]);
 assert.deepEqual(projectPublicChatbotCommands({...c.config,enabled:false}),[]);
});

test('dynamic public command names derive from exact evaluated opt-in config, not context or draft',()=>{
 const mk=(id,fields={})=>({id,trigger:id,template:'SECRET_'+id,publicListed:true,...fields});
 const commands=[{id:'help',trigger:'help',template:'Parancsok: {{commands.public}}'},mk('zeta'),mk('alpha',{aliases:['privatealias']}),mk('hidden',{publicListed:false}),mk('paid',{pointsCost:1}),mk('restricted',{roles:{anyOf:['moderator']}}),mk('disabled',{enabled:false}),mk('action',{template:null,replyMode:'none',actionRef:'flow:private'}),mk('owner',{roles:{ownerBypass:true}})];
 const raw=config({}, {commands});
 const d=evaluateChatbotCommand(raw,event(),state({variables:{'commands.public':'FORGED'}}));assert.equal(d.status,'ready');assert.equal(d.intent.message,'Parancsok: !alpha, !zeta');
 assert.equal(evaluateChatbotCommand(raw,event({siteId:'foreign'}),state()).reason,'SCOPE_MISMATCH');
 const c=evaluateChatbotCommand(config({template:'{{commands.public}}'}),event(),state({variables:{'commands.public':'FORGED'}}));assert.equal(c.intent.message,'Nincs nyilvános parancs.');
 assert.equal(renderChatbotTemplate('{{commands.public}}',event(),{trigger:'help',argsText:'',args:[]},state({variables:{'commands.public':'FORGED'}})).reason,'TEMPLATE_VARIABLE_UNAVAILABLE');
 const long=Array.from({length:80},(_,i)=>mk('name_'+String(i).padStart(3,'0')+'_'+('x'.repeat(20))));
 const bounded=evaluateChatbotCommand(config({},{commands:[commands[0],...long]}),event(),state());assert.equal(bounded.status,'ready');assert.ok([...bounded.intent.message].length<=500);assert.match(bounded.intent.message,/… \(\+\d+\)$/u);assert.ok(!bounded.intent.message.includes('SECRET'));
});


test('BR-03 calculations bind actual argument data, reject injected values and keep random inclusive',()=>{
 const vars={"math.add":"999","math.div":"99","text.repeat":"fake","random.number":2};
 let d=decide({template:'{{math.add}} {{math.sub}} {{math.mul}} {{math.div}}'},{text:'!help 5 2'},{variables:vars});
 assert.equal(d.status,'ready');assert.equal(d.intent.message,'7 3 10 2.5');
 d=decide({template:'{{text.repeat}}'},{text:'!help 3 abc'},{variables:vars});assert.equal(d.intent.message,'abcabcabc');
 d=decide({template:'{{text.repeat}}'},{text:'!help 2 {{math.add}}'},{variables:vars});assert.equal(d.intent.message,'{{math.add}}{{math.add}}');
 d=decide({template:'{{random.number}} {{random.number}}'},{text:'!help -2 2'},{variables:vars});assert.equal(d.intent.message,'2 2');
 for(const [template,text,value] of [['{{math.div}}','!help 5 0',0],['{{random.number}}','!help 1 5',6],['{{random.number}}','!help 1 1000001',3],['{{text.repeat}}','!help 6 a',1],['{{math.mul}}','!help 1000000000 2',1]])assert.notEqual(decide({template},{text},{variables:{'random.number':value}}).status,'ready');
 const parsed=parseChatbotCommand('!help 5 7'),names=new Set(['random.number']);let words=[4294967295,2];assert.deepEqual(sampleChatbotEntertainmentVariables(parsed,names,()=>words.shift()),{'random.number':7});
 assert.deepEqual(sampleChatbotEntertainmentVariables(parsed,names,()=>4294967295),{});
 assert.deepEqual(sampleChatbotEntertainmentVariables(parseChatbotCommand('!help -2 -2'),names,()=>0),{'random.number':-2});
 for(const template of ['{{random.number}}','{{math.add}}','{{text.repeat}}'])invalid(config({trigger:'help calc',aliases:[],template}), 'INVALID_SUBCOMMAND');
 const integer={kind:'integer',required:true,min:-100,max:100};
 assert.equal(compileChatbotConfig(config({template:'{{math.add}}',argumentPolicy:{fields:[integer,integer]}})).ok,true);
 invalid(config({template:'{{math.add}}',argumentPolicy:{fields:[integer]}}),'INVALID_ARGUMENT_POLICY');
 invalid(config({template:'{{text.repeat}}',argumentPolicy:{fields:[integer,integer]}}),'INVALID_ARGUMENT_POLICY');
});


test('BR-03 scalar transforms use verified literal arguments, never URL access or executable output',()=>{
 let d=decide({template:'{{math.round}}'},{text:'!help -1.005 2'},{variables:{'math.round':'FORGED'}});assert.equal(d.intent.message,'-1.01');
 d=decide({template:'{{text.url_encode}}'},{text:'!help Szia világ? a+b'});assert.equal(d.intent.message,'Szia%20vil%C3%A1g%3F%20a%2Bb');
 d=decide({template:'{{text.url_decode}}'},{text:'!help %7B%7Bmath.add%7D%7D'},{variables:{'math.add':'FORGED'}});assert.equal(d.intent.message,'{{math.add}}');
 for(const [template,text] of [['{{math.round}}','!help 1 7'],['{{text.url_decode}}','!help %0A'],['{{text.url_decode}}','!help %2Fban%20user'],['{{text.url_decode}}','!help %C0%AF'],['{{text.url_encode}}','!help']])assert.notEqual(decide({template},{text}).status,'ready');
 for(const template of ['{{math.round}}','{{text.url_encode}}','{{text.url_decode}}'])invalid(config({trigger:'help extra',aliases:[],template}),'INVALID_SUBCOMMAND');
 const word={kind:'word',required:true,maxLength:18},precision={kind:'integer',required:true,min:0,max:6};
 assert.ok(compileChatbotConfig(config({template:'{{math.round}}',argumentPolicy:{fields:[word,precision]}})).ok);
 for(const fields of [[word],[word,{...precision,max:7}],[{...word,maxLength:19},precision]])invalid(config({template:'{{math.round}}',argumentPolicy:{fields}}),'INVALID_ARGUMENT_POLICY');
 for(const template of ['{{text.url_encode}}','{{text.url_decode}}'])invalid(config({template,argumentPolicy:{fields:[word]}}),'INVALID_ARGUMENT_POLICY');
});

test('BR-02/03 fixed creator reply pool selects only configured literal once and requires no viewer arguments',()=>{
 const pool=['Első idézet <img src=x>','Második idézet','Harmadik'],command={template:'{{random.choice}}',replyPool:pool};
 const c=compileChatbotConfig(config(command));assert.ok(c.ok);assert.deepEqual(c.config.commands[0].replyPool,pool);assert.deepEqual(compileChatbotConfig(JSON.parse(JSON.stringify(c.config))),c);
 const parsed=parseChatbotCommand('!help'),names=new Set(['random.choice']);let words=[4294967295,2];
 assert.deepEqual(sampleChatbotEntertainmentVariables(parsed,names,()=>words.shift(),pool),{'random.choice':'Harmadik'});
 assert.deepEqual(sampleChatbotEntertainmentVariables(parsed,names,()=>4294967295,pool),{});
 assert.deepEqual(sampleChatbotEntertainmentVariables(parseChatbotCommand('!help injected | text'),names,()=>0,pool),{});
 const chosen=decide(command,{}, {variables:{'random.choice':pool[0]}});assert.equal(chosen.status,'ready');assert.equal(chosen.intent.message,pool[0]);
 assert.equal(decide(command,{text:'!h'},{variables:{'random.choice':pool[1]}}).intent.message,pool[1]);
 assert.equal(decide(command,{text:'!help other'},{variables:{'random.choice':pool[0]}}).reason,'ARGUMENT_POLICY_DENIED');
 assert.equal(decide(command,{}, {variables:{'random.choice':'foreign pool'}}).reason,'TEMPLATE_VARIABLE_UNAVAILABLE');
 assert.equal(decide(command).reason,'TEMPLATE_VARIABLE_UNAVAILABLE');
 for(const bad of [[],['one'],['A','a'],['a','/ban'],['a','{{other}}'],['a','bad\nline'],['a',' padded'],['a','e\u0301'],['a','x'.repeat(121)],Array.from({length:21},(_,i)=>'item '+i)])invalid(config({...command,replyPool:bad}),'INVALID_REPLY_POOL');
 for(const bad of [{pointsCost:1},{template:'{{random.choice}} extra'},{actionRef:'flow:other'},{publicListed:true},{timeTarget:'2030-01-01T00:00:00Z'},{argumentPolicy:{fields:[]}},{trigger:'help extra',aliases:[]}])invalid(config({...command,...bad}),'INVALID_REPLY_POOL');
 assert.deepEqual(sampleChatbotEntertainmentVariables(parseChatbotCommand('!help pizza | burger'),names,()=>0),{'random.choice':'pizza'});
});
