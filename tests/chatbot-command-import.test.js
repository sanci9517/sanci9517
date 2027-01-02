import { test } from 'node:test';
import assert from 'node:assert/strict';
import { previewChatbotCommandImport, MAX_CHATBOT_IMPORT_BYTES } from '../public/admin-chatbot-import.js';
import { compileChatbotConfig, evaluateChatbotCommand } from '../src/core/chatbot-commands.ts';

const draft = (commands = [], extra = {}) => ({ prefix: '!', commands, ...extra });
const nb = (name = '!hello', extra = {}) => ({ name, message: 'Szia, $(user)!', coolDown: 30, userLevel: 'everyone', ...extra });
const se = (command = 'hello', extra = {}) => ({ command, response: 'Szia, $(sender)!', accessLevel: 100, cooldown: 5, userCooldown: 10, aliases: [], ...extra });
const preview = (source, items, current = draft()) => previewChatbotCommandImport(source, JSON.stringify(items), current);
const config = commands => ({ siteId: 'site-1', platform: 'twitch', channelId: '12', botUserId: '34', revision: 1, prefix: '!', enabled: true, commands });
const event = (text, badges = [], userId = '56') => ({ verified: true, siteId: 'site-1', platform: 'twitch', channelId: '12', userId, displayName: 'Néző', messageId: 'event-1', text, badges, occurredAtMs: 1800000000000 });
const context = { nowMs: 1800000000000, liveStatus: 'live', remainingMessageBudget: 10, variables: { 'channel.name': 'sanci', 'stream.game': 'Super Mario 64' } };
function assertValidCommands(commands) {
  const compiled = compileChatbotConfig(config(commands));
  assert.equal(compiled.ok, true, JSON.stringify(compiled));
  assert.deepEqual(compiled.config.commands, commands);
}
function assertSkipped(result, reasonPattern) {
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.commands.length, 0);
  assert.ok(result.rows.length > 0);
  for (const row of result.rows) {
    assert.equal(row.status, 'skipped');
    if (reasonPattern) assert.match(row.reason, reasonPattern);
  }
}

test('INT-011 Nightbot official custom-command JSON wrapper, canonical fields and disabled-by-default', () => {
  const input = { status: 200, _total: 2, commands: [nb('!HeLLo', { _id: 'foreign-identifier', count: 42, createdAt: '2021-01-01', updatedAt: '2021-01-02', message: 'Szia $(user), $(channel) nézője! $(query) $(1)' }), nb('!socials', { message: 'https://example.test/links', userLevel: 'owner' })] };
  const current = draft();
  const before = JSON.stringify(current);
  const result = preview('nightbot', input, current);
  assert.equal(result.ok, true);
  assert.deepEqual(result.counts, { ready: 2, skipped: 0 });
  assert.equal(JSON.stringify(current), before);
  assert.deepEqual(result.commands[0], {
    id: 'import-nightbot-hello', trigger: 'hello', aliases: [], category: 'Nightbot', tags: ['import'], enabled: false,
    availability: 'always', roles: { anyOf: [], allOf: [], noneOf: [], ownerBypass: false }, globalCooldownSeconds: 30,
    userCooldownSeconds: 0, pointsCost: 0, replyMode: 'chat', template: 'Szia {{user.display_name}}, {{channel.name}} nézője! {{args.text}} {{args[0]}}', actionRef: null, locale: 'hu'
  });
  assert.deepEqual(result.commands[1].roles, { anyOf: ['owner'], allOf: [], noneOf: [], ownerBypass: false });
  assert.ok(result.rows[0].warnings.some(w => w.includes('számlálója')));
  assert.ok(result.rows[0].warnings.some(w => w.includes('hitelesített')));
  assert.equal(result.rows[0].trigger, '!hello');
  assertValidCommands(result.commands);
  assert.equal(evaluateChatbotCommand(config(result.commands), event('!hello x'), context).status, 'blocked');
});

test('INT-011 StreamElements local list: aliases, global/user cooldown, trusted context and reply/availability preserved', () => {
  const result = preview('streamelements', [se('!Game', {
    aliases: ['!Playing', 'Category'], cooldown: 7, userCooldown: 19, onlineOnly: true, type: 'reply', cost: 0,
    response: '$(sender) — ${channel.name} aktuális játéka: $(game). ${source} ${1:} első: $(1) ${10}'
  })]);
  assert.equal(result.ok, true);
  assert.equal(result.counts.ready, 1);
  const [command] = result.commands;
  assert.equal(command.trigger, 'game');
  assert.deepEqual(command.aliases, ['playing', 'category']);
  assert.equal(command.globalCooldownSeconds, 7);
  assert.equal(command.userCooldownSeconds, 19);
  assert.equal(command.availability, 'live');
  assert.equal(command.replyMode, 'reply');
  assert.equal(command.template, '{{user.display_name}} — {{channel.name}} aktuális játéka: {{stream.game}}. {{user.display_name}} {{args.text}} első: {{args[0]}} {{args[9]}}');
  assert.equal(command.enabled, false);
  assertValidCommands(result.commands);
  const decision = evaluateChatbotCommand(config([{ ...command, enabled: true }]), event('!playing a b c d e f g h i j'), context);
  assert.equal(decision.status, 'ready', JSON.stringify(decision));
});

test('INT-011 skips all colliding import rows, existing draft aliases, and reserved names; independent safe row survives', () => {
  const existing = [{ id: 'previous', trigger: '!existing', aliases: ['!existingAlias'], template: 'Old' }];
  const current = draft(existing);
  const input = [
    se('existingAlias'), se('new', { aliases: ['existing'] }), se('one', { aliases: ['!shared'] }), se('Shared'),
    se('dup', { aliases: ['!DUP'] }), se('kor'), se('bothelp', { aliases: ['pont'] }), se('clear')
  ];
  const result = preview('streamelements', input, current);
  assert.equal(result.ok, true);
  assert.deepEqual(result.counts, { ready: 1, skipped: 7 });
  assert.deepEqual(result.commands.map(c => c.trigger), ['clear']);
  assert.match(result.rows[0].reason, /meglévő/);
  assert.match(result.rows[1].reason, /meglévő/);
  assert.match(result.rows[2].reason, /többször/);
  assert.match(result.rows[3].reason, /többször/);
  assert.match(result.rows[4].reason, /többször/);
  assert.match(result.rows[5].reason, /fenntartott/);
  assert.match(result.rows[6].reason, /fenntartott/);
  assert.equal(compileChatbotConfig(config([...existing, ...result.commands])).ok, true);
});

test('INT-011 never converts Nightbot alias chaining, no-prefix strings, unsafe token patterns, or unresolved variables', () => {
  for (const [extra, expected] of [
    [{ alias: '!links' }, /aliasai/],
    [{ name: 'hello' }, /ASCII/],
    [{ name: '!hello world' }, /ASCII/],
    [{ name: '!Key' }, /ASCII/],
    [{ name: '!hello\u202e' }, /ASCII/],
    [{ name: '!hello.*' }, /ASCII/],
    [{ message: 'Szia $(count)' }, /változó/],
    [{ message: '$(urlfetch https://example.test/secret?token=redacted)' }, /Külső API/],
    [{ message: '$(eval $(user))' }, /Külső API/],
    [{ message: '$(twitch $(channel))' }, /változó/],
    [{ message: 'Szia $(user' }, /változó/],
    [{ message: 'Szia $(1|guest)' }, /változó/],
    [{ message: 'Szia ${user}' }, /változó/],
    [{ message: '{{site.url}}' }, /változó/],
    [{ message: ' /me greetings' }, /Chatművelet/],
    [{ message: '.timeout viewer' }, /Chatművelet/],
    [{ message: '!moderate viewer' }, /Chatművelet/],
    [{ message: '$(query)' }, /Chatművelet/],
    [{ message: 'https://example.test/$(query)' }, /változó/],
    [{ message: 'newline\nhere' }, /vezérlőkarakter/],
    [{ message: '😀'.repeat(501) }, /túl hosszú/]
  ]) {
    assertSkipped(preview('nightbot', [nb('!hello', extra)]), expected);
  }
});

test('INT-011 skips StreamElements target user, external APIs, semantic mismatches, whisper, and external point costs', () => {
  for (const [extra, expected] of [
    [{ response: 'Hello $(user)' }, /változó/],
    [{ response: '${customapi https://example.test}' }, /Külső API/],
    [{ response: '$(redeem whatever)' }, /Külső API/],
    [{ response: '$(ai Surprise me)' }, /Külső API/],
    [{ response: 'Game: $(game)' }, /változó/],
    [{ response: 'Time: $(uptime)', onlineOnly: true }, /változó/],
    [{ response: 'Count: $(count)' }, /változó/],
    [{ response: '$(sender.points)' }, /változó/],
    [{ response: 'Hi ${1 username}' }, /változó/],
    [{ response: 'Hi $(1:2)' }, /változó/],
    [{ response: 'Hi $(0)' }, /változó/],
    [{ response: 'Hi $(channel other)' }, /változó/],
    [{ type: 'whisper' }, /válaszmód/],
    [{ type: 'mention' }, /válaszmód/],
    [{ cost: 10 }, /hűségpontok/],
    [{ onlineOnly: true, offlineOnly: true }, /élő\/offline/],
    [{ aliases: Array.from({length: 11}, (_, i) => `a${i}`) }, /aliasoknak/],
    [{ aliases: ['a', '#b'] }, /aliasoknak/],
    [{ regex: true }, /Ismeretlen beállítást/]
  ]) {
    assertSkipped(preview('streamelements', [se('hello', extra)]), expected);
  }
});

test('INT-011 role migration never broadens unknown provider levels into viewer permissions', () => {
  for (const level of ['regular', 'supermoderator', null, 'admin', 'Everyone']) {
    assertSkipped(preview('nightbot', [nb('!hello', { userLevel: level })]), /jogosultsági/);
  }
  for (const level of [300, 1000, 0, '500', null, 1500]) {
    assertSkipped(preview('streamelements', [se('hello', { accessLevel: level })]), /jogosultsági/);
  }
  for (const [source, item, role] of [
    ['nightbot', nb('!hello', { userLevel: 'moderator' }), 'moderator'],
    ['nightbot', nb('!hello', { userLevel: 'subscriber' }), 'subscriber'],
    ['nightbot', nb('!hello', { userLevel: 'twitch_vip' }), 'vip'],
    ['streamelements', se('hello', { accessLevel: 500 }), 'moderator'],
    ['streamelements', se('hello', { accessLevel: 400 }), 'vip'],
    ['streamelements', se('hello', { accessLevel: 250 }), 'subscriber']
  ]) {
    const result = preview(source, [item]);
    assert.equal(result.counts.ready, 1);
    const c = result.commands[0];
    assert.deepEqual(c.roles.anyOf, [role]);
    assert.equal(c.roles.ownerBypass, true);
    assert.ok(result.rows[0].warnings.some(w => w.includes('jogosultsági')));
    assertValidCommands([c]);
    // Explicit hypothetical activation to exercise the real evaluator. The
    // importer itself never activates or executes anything.
    const enabled = config([{ ...c, enabled: true }]);
    assert.notEqual(evaluateChatbotCommand(enabled, event('!hello'), context).status, 'ready');
    assert.equal(evaluateChatbotCommand(enabled, event('!hello', [role]), context).status, 'ready');
    assert.equal(evaluateChatbotCommand(enabled, event('!hello', [], '12'), context).status, 'ready');
  }
});

test('INT-011 malformed files, oversized UTF-8 bytes/count, unknown envelopes and invalid current draft fail closed', () => {
  const failures = [
    [previewChatbotCommandImport('bad-source', '[]', draft()), 'INVALID_SOURCE'],
    [previewChatbotCommandImport('nightbot', '{', draft()), 'INVALID_JSON'],
    [preview('nightbot', { commands: [], status: 401 }), 'INVALID_FILE_SHAPE'],
    [preview('streamelements', { commands: [], accessToken: 'do-not-echo' }), 'INVALID_FILE_SHAPE'],
    [preview('nightbot', { commands: [nb()], _total: 0, status: 200 }), 'INVALID_FILE_SHAPE'],
    [preview('nightbot', null), 'INVALID_FILE_SHAPE'],
    [preview('nightbot', Array.from({ length: 201 }, (_, i) => nb(`!item${i}`))), 'TOO_MANY_COMMANDS'],
    [previewChatbotCommandImport('nightbot', '😀'.repeat(MAX_CHATBOT_IMPORT_BYTES / 4 + 1), draft()), 'FILE_TOO_LARGE'],
    [preview('nightbot', [nb()], draft([], { prefix: '?' })), 'PREFIX_MISMATCH'],
    [preview('nightbot', [nb()], draft([], { prefix: null })), 'INVALID_DRAFT'],
    [preview('nightbot', [nb()], draft([{ id: 'same', trigger: 'x' }, { id: 'same', trigger: 'y' }])), 'INVALID_DRAFT'],
    [preview('nightbot', [nb()], draft([{ id: 'x', trigger: 'x', aliases: ['!X'] }])), 'INVALID_DRAFT'],
    [preview('nightbot', [nb()], draft([{ id: 'x', trigger: 'weird three words' }])), 'INVALID_DRAFT']
  ];
  for (const [result, code] of failures) {
    assert.equal(result.ok, false, JSON.stringify(result));
    assert.equal(result.code, code);
    assert.ok(!JSON.stringify(result).includes('do-not-echo'));
  }
  const partial = preview('nightbot', { status: 200, _total: 3, commands: [nb()] });
  assert.equal(partial.ok, true);
  assert.equal(partial.warnings.length, 1);
  assert.equal(previewChatbotCommandImport('nightbot', '\ufeff[]', draft()).ok, true);
});

test('INT-011 cooldowns are exact bounded seconds (no string coercion, clamping or silently missing fields)', () => {
  for (const value of [-1, 0.5, '30', 86401, null]) {
    assertSkipped(preview('nightbot', [nb('!hello', { coolDown: value })]), /cooldown/);
    assertSkipped(preview('streamelements', [se('hello', { userCooldown: value })]), /cooldown/);
  }
  assertSkipped(preview('streamelements', [{ command: 'hello', response: 'hello', accessLevel: 100, cooldown: 1 }]), /cooldown/);
  const result = preview('streamelements', [se('hello', { cooldown: 0, userCooldown: 86400 })]);
  assert.equal(result.counts.ready, 1);
  assertValidCommands(result.commands);
});

test('INT-011 template/count/size bounds remain compiler-compatible; IDs never clobber the current draft', () => {
  assertSkipped(preview('nightbot', [nb('!hello', { message: '$(user) '.repeat(25) })]), /túl hosszú/);
  const exact = preview('nightbot', [nb('!hello', { message: '😀'.repeat(500) })]);
  assert.equal(exact.counts.ready, 1);
  assertValidCommands(exact.commands);
  const got = preview('nightbot', [nb()], draft([{ id: 'import-nightbot-hello', trigger: 'different', template: 'Old' }]));
  assert.equal(got.commands[0].id, 'import-nightbot-hello-2');
  const bigDraft = draft([], { additionalData: 'x'.repeat(64500) });
  assertSkipped(preview('nightbot', [nb()], bigDraft), /túl nagy/);
  const full = draft(Array.from({ length: 200 }, (_, i) => ({ id: `existing-${i}`, trigger: `x${i}`, template: 'Old' })));
  assertSkipped(preview('nightbot', [nb()], full), /200 parancsos/);
});

test('INT-011 untrusted additional fields and malformed payloads do not echo private data or pollute prototypes', () => {
  const raw = '[{"name":"!hello","message":"normal","coolDown":1,"userLevel":"everyone","__proto__":{"accessToken":"do-not-echo","polluted":true}},{"name":"!hello2","message":"normal","coolDown":1,"userLevel":"everyone","secret":"do-not-echo"},null,{"name":"do-not-echo HTML<script>"}]';
  const result = previewChatbotCommandImport('nightbot', raw, draft());
  assertSkipped(result);
  assert.equal({}.polluted, undefined);
  assert.ok(!JSON.stringify(result).includes('do-not-echo'));
  assert.ok(!JSON.stringify(result).includes('<script>'));
});

test('P1.2 portable v1 export/import preserves bounded rules, FAQ and command-timer dependencies without identities or state', async()=>{
 const {createChatbotPortableBundle,previewChatbotPortableImport,appendChatbotPortableDraft}=await import('../public/admin-chatbot-import.js');
 const {compileDraft,syntheticIdentity,emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const at=Date.UTC(2030,0,1),rebase=at+86400000;
 const raw={...structuredClone(emptyDraft),commands:[
  {id:'private-source-command',trigger:'hello',template:'Szia',aliases:['greetings'],category:'Közösség',tags:['gyors'],enabled:true,globalCooldownSeconds:0},
  {id:'private-role-command',trigger:'roles',template:'Szia {{user.display_name}}',roles:{allOf:['subscriber'],noneOf:['vip']},replyMode:'reply'},
  {id:'private-points',trigger:'payday',template:'Pont',pointsCost:1},
  {id:'secret-field',trigger:'secreturl',template:'https://example.test/?access_token=secret-123456'}
 ],timers:[
  {id:'private-timer',enabled:true,timezone:'Europe/Budapest',schedule:{kind:'interval',anchorAt:at,intervalSeconds:1800},livePolicy:'always',quietHours:{startMinute:30,endMinute:60},activity:{windowSeconds:300,minMessages:5,minContributors:2},rotation:{mode:'weighted',items:[{id:'secret-item-id',kind:'command',value:'private-source-command',weight:2},{id:'private-item',kind:'text',value:'Szia időzítő',weight:3}]}},
  {id:'private-weekly',enabled:false,timezone:'UTC',schedule:{kind:'weekly',weekdays:[4,0],minuteOfDay:750},rotation:{mode:'sequential',items:[{id:'private-weekly-item',kind:'text',value:'Heti'}]}},
  {id:'private-dangling',enabled:false,timezone:'UTC',schedule:{kind:'interval',anchorAt:at,intervalSeconds:60},rotation:{mode:'sequential',items:[{id:'paid-item',kind:'command',value:'private-points'}]}},
 ],flows:[
  {schemaVersion:1,id:'private-flow',enabled:true,trigger:{kind:'chat.keyword',reference:'mikor adás'},entry:'private-node',nodes:[{id:'private-node',kind:'action',action:{kind:'chat.reply',text:'Szia {{user.display_name}}'}}],edges:[]},
  {schemaVersion:1,id:'private-complex-flow',enabled:true,trigger:{kind:'chat.keyword',reference:'egyéb'},entry:'private-other-node',nodes:[{id:'private-other-node',kind:'action',action:{kind:'overlay.emit',overlayId:'secret-overlay',event:'custom',text:'Éles'}}],edges:[]}
 ],moderation:{mode:'enforce',allowUserIds:['987654321'],regularUserIds:['876543210'],rules:[
  {id:'private-rule',kind:'caps',enabled:true,exemptRoles:['moderator','regular'],action:{kind:'warn'},steps:[],minLetters:4,minPercent:80},
  {id:'private-enforce-rule',kind:'long',enabled:true,exemptRoles:[],action:{kind:'timeout',durationSeconds:300},steps:[],maxCharacters:100},
 ]}};
 const source=compileDraft(raw,syntheticIdentity('tenant-a'),8);assert.ok(source.ok,JSON.stringify(source));const before=structuredClone(source.draft);
 const exported=createChatbotPortableBundle(source.draft);assert.ok(exported.ok,JSON.stringify(exported));assert.deepEqual(exported.counts,{ready:6,skipped:5});assert.deepEqual(source.draft,before);
 assert.doesNotMatch(exported.text,/private-|secret-|987654321|876543210|allowUserIds|regularUserIds|siteId|channelId|botUserId|revision|anchorAt|pointsCost|actionRef|enabled|overlayId|secreturl/);
 assert.equal(exported.bundle.timers[0].rotation.items[0].value,'hello');assert.equal(exported.bundle.version,1);assert.deepEqual(exported.bundle.timers[1].schedule.weekdays,[0,4]);
 const target={...structuredClone(emptyDraft),moderation:{mode:'dry-run',allowUserIds:['111111'],regularUserIds:['222222'],rules:[]},timers:[{id:'existing-timer',enabled:false,timezone:'UTC',schedule:{kind:'interval',anchorAt:at,intervalSeconds:600},rotation:{mode:'sequential',items:[{id:'existing-item',kind:'command',value:'portable-command-hello'}]}}]};
 const targetBefore=structuredClone(target);
 const preview=previewChatbotPortableImport(exported.text,target,rebase);assert.ok(preview.ok,JSON.stringify(preview));assert.deepEqual(preview.counts,{ready:6,skipped:0});assert.deepEqual(target,targetBefore);
 for(const rows of Object.values(preview.additions))assert.ok(rows.every(r=>r.enabled===false));
 assert.equal(preview.additions.commands[0].id,'portable-command-hello-2');assert.equal(preview.additions.timers[0].rotation.items[0].value,'portable-command-hello-2');assert.equal(preview.additions.timers[0].schedule.anchorAt,rebase);assert.equal(preview.additions.flows[0].trigger.reference,'mikor adás');
 const appended=appendChatbotPortableDraft(target,preview.additions);assert.ok(appended);assert.deepEqual(appended.timers[0],targetBefore.timers[0]);assert.deepEqual(appended.moderation.allowUserIds,['111111']);assert.deepEqual(appended.moderation.regularUserIds,['222222']);assert.equal(appended.moderation.mode,'dry-run');assert.deepEqual(appended.loyalty,targetBefore.loyalty);
 const verified=compileDraft(appended,syntheticIdentity('tenant-b'),2);assert.ok(verified.ok,JSON.stringify(verified));
 const repeated=previewChatbotPortableImport(exported.text,verified.draft,rebase);assert.ok(repeated.ok);assert.deepEqual(repeated.counts,{ready:0,skipped:6});
 // Portable dependency is never rebound to an unrelated existing target
 // command with an identical name. Other independent rows still import.
 const collision=previewChatbotPortableImport(exported.text,{...target,commands:[{id:'dest-hello',trigger:'hello',template:'wrong'}]},rebase);
 assert.ok(collision.ok);assert.equal(collision.additions.timers.length,1);assert.match(collision.rows.find(r=>r.kind==='timers'&&r.index===0).reason,/hivatkozott/);assert.equal(collision.additions.commands.length,1);
});

test('P1.2 portable v1 rejects unknown schema, privileged rows, secret-bearing templates and collisions fail closed',async()=>{
 const {createChatbotPortableBundle,previewChatbotPortableImport,appendChatbotPortableDraft}=await import('../public/admin-chatbot-import.js');
 const {emptyDraft}=await import('../src/core/chatbot-workspace.ts');const d=structuredClone(emptyDraft),now=Date.UTC(2030,0,1);
 const good=createChatbotPortableBundle({...d,commands:[{id:'safe',trigger:'safe',template:'Hello'}]});assert.ok(good.ok);const envelope=good.bundle;
 for(const invalid of [{...envelope,version:3},{...envelope,version:4},{...envelope,accessToken:'secret'},{...envelope,prefix:'?'},d])assert.equal(previewChatbotPortableImport(JSON.stringify(invalid),d,now).ok,false);
 for(const row of [{...envelope.commands[0],enabled:true},{...envelope.commands[0],pointsCost:2},{...envelope.commands[0],template:'Bearer 1234567890123456789'},{...envelope.commands[0],roles:{anyOf:['admin']}},{...envelope.commands[0],template:'$(urlfetch example.test)'},{...envelope.commands[0],template:'{{points.balance}}'}]){
  const r=previewChatbotPortableImport(JSON.stringify({...envelope,commands:[row]}),d,now);assert.ok(r.ok);assert.equal(r.counts.ready,0);
 }
 const dup=previewChatbotPortableImport(JSON.stringify({...envelope,commands:[...envelope.commands,{...envelope.commands[0],trigger:'different',aliases:['safe']}]}),d,now);assert.ok(dup.ok);assert.deepEqual(dup.counts,{ready:0,skipped:2});
 assert.equal(appendChatbotPortableDraft(d,{commands:[{enabled:true}],timers:[],flows:[],rules:[]}),null);
});

test('typed command policy is explicitly excluded from V1 portable projection, never degrades to a free-input command',async()=>{
 const {createChatbotPortableBundle,previewChatbotPortableImport}=await import('../public/admin-chatbot-import.js');
 const {emptyDraft,compileDraft,syntheticIdentity}=await import('../src/core/chatbot-workspace.ts');
 const d=structuredClone(emptyDraft),raw={...d,commands:[{id:'safe',trigger:'safe',template:'Hello'},{id:'typed',trigger:'typed',template:'Typed {{args[0]}}',argumentPolicy:{fields:[{kind:'choice',required:true,values:['secret-choice','other']}]} }]};
 const c=compileDraft(raw,syntheticIdentity('site-a'),1);assert.ok(c.ok);
 const out=createChatbotPortableBundle(c.draft);assert.ok(out.ok);assert.deepEqual(out.counts,{ready:1,skipped:1});assert.equal(out.rows.find(r=>r.kind==='commands'&&r.index===1).status,'skipped');assert.match(out.rows.find(r=>r.kind==='commands'&&r.index===1).reason,/Nem hordozható/);assert.doesNotMatch(out.text,/secret-choice|typed|argumentPolicy/);
 const malicious={...out.bundle,commands:[{...out.bundle.commands[0],argumentPolicy:raw.commands[1].argumentPolicy}]},preview=previewChatbotPortableImport(JSON.stringify(malicious),d);
 assert.ok(preview.ok);assert.equal(preview.counts.ready,0);
});


test('P1.2 portable v2 retains exact typed policies, legacy null rows and target-local disabled additions without privileged content',async()=>{
 const {createChatbotPortableBundle,chatbotPortableExportVersion,previewChatbotPortableImport,appendChatbotPortableDraft}=await import('../public/admin-chatbot-import.js');
 const {checkCommandArgumentPolicy}=await import('../public/admin-chatbot-arguments.js');
 const {emptyDraft,compileDraft,syntheticIdentity}=await import('../src/core/chatbot-workspace.ts');
 const at=Date.UTC(2030,0,1),legacy=structuredClone(emptyDraft);
 const policy={fields:[{kind:'choice',required:true,values:['piros','kék']},{kind:'integer',required:true,min:-2,max:9},{kind:'word',required:false,maxLength:8}]};
 const fixed={fields:[]};
 const raw={...legacy,commands:[
  {id:'private-source-typed',trigger:'color',aliases:['colour'],template:'{{args[0]}}: {{args[1]}}',argumentPolicy:policy,roles:{allOf:['subscriber'],noneOf:['vip']},enabled:true},
  {id:'private-source-fixed',trigger:'fixed',template:'No args',argumentPolicy:fixed,enabled:true},
  {id:'private-source-legacy',trigger:'legacy',template:'Ordinary',enabled:true},
  {id:'private-paid',trigger:'paid',template:'Paid {{args[0]}}',pointsCost:1,argumentPolicy:{fields:[{kind:'integer',required:true,min:0,max:1}]}},
  {id:'private-choice',trigger:'secretchoice',template:'Hi',argumentPolicy:{fields:[{kind:'choice',required:true,values:['token=PRIVATE_VALUE','other']}]}},
 ],moderation:{...legacy.moderation,allowUserIds:['11111111'],regularUserIds:['22222222']},timers:[
  {id:'private-normal-timer',enabled:false,timezone:'UTC',schedule:{kind:'interval',anchorAt:at,intervalSeconds:600},rotation:{mode:'sequential',items:[{id:'private-item',kind:'command',value:'private-source-legacy'}]}},
 ]};
 const compiled=compileDraft(raw,syntheticIdentity('tenant-a'),4);assert.ok(compiled.ok,JSON.stringify(compiled));
 const source=compiled.draft,target={...structuredClone(emptyDraft),commands:[{id:'portable-command-color',trigger:'target',template:'Private tenant B',enabled:false}],moderation:{...legacy.moderation,allowUserIds:['33333333']}};
 const before=structuredClone(source),beforeTarget=structuredClone(target);
 assert.equal(chatbotPortableExportVersion(legacy),1);assert.equal(chatbotPortableExportVersion(source),2);
 assert.equal(chatbotPortableExportVersion({...legacy,commands:[{argumentPolicy:null}]}),2);
 const exported=createChatbotPortableBundle(source,{version:2});assert.ok(exported.ok,JSON.stringify(exported));assert.equal(exported.version,2);assert.equal(exported.bundle.version,2);
 assert.deepEqual(exported.counts,{ready:4,skipped:2});assert.deepEqual(exported.bundle.commands.map(c=>c.argumentPolicy),[policy,fixed,null]);
 assert.doesNotMatch(exported.text,/private-|PRIVATE_VALUE|secretchoice|11111111|22222222|siteId|channelId|pointsCost|actionRef|enabled/);assert.deepEqual(source,before);
 const imported=previewChatbotPortableImport(exported.text,target,at);assert.ok(imported.ok,JSON.stringify(imported));assert.equal(imported.version,2);assert.deepEqual(imported.counts,{ready:4,skipped:0});assert.deepEqual(target,beforeTarget);
 const [typed,zero,plain]=imported.additions.commands;
 assert.equal(typed.id,'portable-command-color-2');assert.deepEqual(typed.argumentPolicy,policy);assert.deepEqual(zero.argumentPolicy,fixed);assert.equal(Object.hasOwn(plain,'argumentPolicy'),false);
 assert.deepEqual(typed.roles,source.commands[0].roles);assert.ok(imported.additions.commands.every(c=>c.enabled===false&&c.pointsCost===0&&c.actionRef===null));
 assert.equal(imported.additions.timers[0].rotation.items[0].value,plain.id);
 const next=appendChatbotPortableDraft(target,imported.additions);assert.ok(next);assert.equal(appendChatbotPortableDraft(target,imported.additions),null);
 assert.deepEqual(next.moderation,target.moderation);assert.deepEqual(next.commands[0],target.commands[0]);
 const saved=compileDraft(next,syntheticIdentity('tenant-b'),2);assert.ok(saved.ok,JSON.stringify(saved));
 const savedPolicy=saved.draft.commands.find(c=>c.trigger==='color').argumentPolicy;assert.deepEqual(savedPolicy,policy);
 for(const sample of ['piros 5','kék -2 abc','piros 10','blue 5','piros','piros 6 abc extra'])assert.deepEqual(checkCommandArgumentPolicy(savedPolicy,sample),checkCommandArgumentPolicy(policy,sample));
 assert.equal(checkCommandArgumentPolicy(savedPolicy,'piros 5').ok,true);assert.equal(checkCommandArgumentPolicy(savedPolicy,'piros 10').ok,false);
 assert.equal(checkCommandArgumentPolicy(saved.draft.commands.find(c=>c.trigger==='fixed').argumentPolicy,'extra').ok,false);
 assert.deepEqual(previewChatbotPortableImport(exported.text,saved.draft,at).counts,{ready:0,skipped:4});
});

test('portable v2 rejects malformed typed contracts and timer bypass, V1 stays strict, stale and altered additions cannot append',async()=>{
 const {createChatbotPortableBundle,previewChatbotPortableImport,appendChatbotPortableDraft}=await import('../public/admin-chatbot-import.js');
 const {emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const at=Date.UTC(2030,0,1),target=structuredClone(emptyDraft),typed={id:'typed-source',trigger:'typed',template:'No extra',argumentPolicy:{fields:[]}},safe={id:'plain-source',trigger:'safe',template:'Safe'};
 const makeTimer=(id,commandId)=>({id,enabled:false,timezone:'UTC',schedule:{kind:'interval',anchorAt:at,intervalSeconds:600},rotation:{mode:'sequential',items:[{id:'item',kind:'command',value:commandId}]}});
 const exported=createChatbotPortableBundle({...target,commands:[typed,safe],timers:[makeTimer('bad','typed-source'),makeTimer('good','plain-source')]},{version:2});
 assert.ok(exported.ok);assert.deepEqual(exported.counts,{ready:3,skipped:1});assert.equal(exported.bundle.timers.length,1);assert.match(exported.rows.find(r=>r.kind==='timers'&&r.index===0).reason,/hivatkozott/);
 const row=exported.bundle.commands[0],bundle=exported.bundle;
 const {argumentPolicy:ignored,...missing}=row;
 const invalidRows=[missing,{...row,argumentPolicy:{fields:[],unknown:true}},{...row,argumentPolicy:{fields:[{kind:'word',required:true,maxLength:81}]}},{...row,argumentPolicy:{fields:[{kind:'word',required:false,maxLength:4},{kind:'word',required:true,maxLength:4}]}},{...row,template:'{{args[0]}}'},{...row,template:'{{random.choice}}'},{...row,argumentPolicy:{fields:[]},pointsCost:1},{...row,argumentPolicy:{fields:[{kind:'choice',required:true,values:['access_token=PRIVATE_VALUE','allowed']}]}},{...row,argumentPolicy:{fields:[{kind:'choice',required:true,values:['x','y'],owner:'secret'}]}}];
 for(const invalid of invalidRows){
  const res=previewChatbotPortableImport(JSON.stringify({...bundle,commands:[invalid],timers:[]}),target,at);
  assert.ok(res.ok);assert.equal(res.counts.ready,0);assert.doesNotMatch(JSON.stringify(res),/PRIVATE_VALUE|secret/);
 }
 assert.equal(createChatbotPortableBundle({...target,commands:[{...typed,argumentPolicy:null}]},{version:2}).counts.ready,0);
 assert.equal(createChatbotPortableBundle(target,{version:'2'}).ok,false);
 assert.equal(createChatbotPortableBundle(target,{version:99}).ok,false);
 // V1 must never ignore a V2 field, and a V2 relabelled V1 payload must
 // never treat a missing explicit argument contract as free input.
 assert.equal(previewChatbotPortableImport(JSON.stringify({...bundle,version:1,timers:[]}),target,at).counts.ready,0);
 assert.equal(previewChatbotPortableImport(JSON.stringify({...bundle,commands:[missing],timers:[]}),target,at).counts.ready,0);
 const forged=structuredClone(bundle);forged.timers[0].rotation.items[0].value='typed';
 const p=previewChatbotPortableImport(JSON.stringify(forged),target,at);assert.ok(p.ok);assert.equal(p.additions.commands.length,2);assert.equal(p.additions.timers.length,0);
 const malformed=p.additions;assert.equal(appendChatbotPortableDraft(target,structuredClone(malformed)),null);
 const changed={...target,commands:[{id:'tenant-b',trigger:'another',template:'changed'}]};
 assert.equal(appendChatbotPortableDraft(changed,malformed),null);
 delete malformed.commands[0].argumentPolicy;assert.equal(appendChatbotPortableDraft(target,malformed),null);
 // Reject any unpreviewed additions, including otherwise plausible disabled config.
 assert.equal(appendChatbotPortableDraft(target,{commands:[{...safe,enabled:false}],timers:[],flows:[],rules:[]}),null);
 const exact=previewChatbotPortableImport(exported.text,target,at);assert.ok(exact.ok);assert.ok(appendChatbotPortableDraft(target,exact.additions));
});

const portableGraph=()=>({schemaVersion:1,id:'private-graph-id',enabled:true,trigger:{kind:'chat.keyword',reference:'hello'},entry:'private-role-node',nodes:[
 {id:'private-role-node',kind:'condition',variable:'role.moderator',operator:'eq',value:true},
 {id:'private-chance-node',kind:'chance',percent:100},
 {id:'private-clock-node',kind:'condition',variable:'clock.minute',operator:'gte',value:720},
 {id:'private-positive-node',kind:'action',action:{kind:'chat.reply',text:'Hi {{user.display_name}}'}},
 {id:'private-negative-node',kind:'action',action:{kind:'chat.reply',text:'Members only'}},
 {id:'private-stop-node',kind:'stop'}
],edges:[
 {from:'private-role-node',to:'private-chance-node',when:'true'},
 {from:'private-role-node',to:'private-negative-node',when:'false'},
 {from:'private-chance-node',to:'private-clock-node',when:'true'},
 {from:'private-chance-node',to:'private-stop-node',when:'false'},
 {from:'private-clock-node',to:'private-positive-node',when:'true'},
 {from:'private-clock-node',to:'private-stop-node',when:'false'}
]});

test('P1.2 portable v3 remaps a closed managed graph, preserves mixed flow priority, typed dependencies and two-tenant disabled-only draft',async()=>{
 const {createChatbotPortableBundle,chatbotPortableExportVersion,previewChatbotPortableImport,appendChatbotPortableDraft}=await import('../public/admin-chatbot-import.js');
 const {emptyDraft,compileDraft,syntheticIdentity}=await import('../src/core/chatbot-workspace.ts');
 const {compileManagedKeywordGraph,resolveManagedKeywordRule}=await import('../src/core/twitch-managed-bot-keyword-flow.ts');
 const now=Date.UTC(2030,0,1,13),sourceFlow=portableGraph(),literal={schemaVersion:1,id:'private-literal-id',enabled:true,trigger:{kind:'chat.keyword',reference:'hello world'},entry:'private-entry',nodes:[{id:'private-entry',kind:'action',action:{kind:'chat.reply',text:'Literal response'}}],edges:[]};
 const typed={id:'private-typed',trigger:'typed',template:'Value {{args[0]}}',argumentPolicy:{fields:[{kind:'integer',required:true,min:1,max:4}]}};
 const plain={id:'private-plain',trigger:'plain',template:'Plain'},timer={id:'private-timer',enabled:true,timezone:'UTC',schedule:{kind:'interval',intervalSeconds:600,anchorAt:now},rotation:{mode:'sequential',items:[{id:'private-item',kind:'command',value:plain.id}]}};
 const a=compileDraft({...structuredClone(emptyDraft),commands:[typed,plain],timers:[timer,{...timer,id:'private-typed-timer',rotation:{mode:'sequential',items:[{id:'private-typed-item',kind:'command',value:typed.id}]}}],flows:[sourceFlow,literal],moderation:{...emptyDraft.moderation,allowUserIds:['135792468']}},syntheticIdentity('tenant-a'),3);
 assert.ok(a.ok,JSON.stringify(a));const before=structuredClone(a.draft);
 assert.equal(chatbotPortableExportVersion(a.draft),3);
 const old=createChatbotPortableBundle(a.draft,{version:2});assert.ok(old.ok);assert.equal(old.bundle.faqs.length,1);assert.equal(old.rows.find(r=>r.kind==='faqs'&&r.index===0).status,'skipped');assert.match(old.rows.find(r=>r.kind==='faqs'&&r.index===0).reason,/V3/);
 const exported=createChatbotPortableBundle(a.draft,{version:3});assert.ok(exported.ok,JSON.stringify(exported));assert.deepEqual(exported.counts,{ready:5,skipped:1});assert.deepEqual(a.draft,before);
 assert.equal(Object.hasOwn(exported.bundle,'faqs'),false);assert.equal(exported.bundle.commands[0].argumentPolicy.fields[0].max,4);
 assert.deepEqual(exported.bundle.flows.map(f=>f.trigger.reference),['hello','hello world']);
 assert.doesNotMatch(exported.text,/private-|tenant-a|135792468|siteId|channelId|botUserId|revision|anchorAt|pointsCost|actionRef|enabled/);
 const graph=exported.bundle.flows[0],localIds=sourceFlow.nodes.map((_,i)=>'node-'+(i+1));
 assert.deepEqual(graph.dependencies,{nodes:localIds,external:[]});assert.deepEqual(graph.nodes.map(n=>n.id),localIds);
 const remap=new Map(sourceFlow.nodes.map((n,i)=>[n.id,localIds[i]]));
 assert.equal(graph.entry,remap.get(sourceFlow.entry));assert.deepEqual(graph.edges,sourceFlow.edges.map(e=>({from:remap.get(e.from),to:remap.get(e.to),when:e.when})));
 const target={...structuredClone(emptyDraft),commands:[{id:'portable-command-plain',trigger:'target',template:'Tenant B only',enabled:false}],flows:[{...literal,id:'portable-flow-1',trigger:{kind:'chat.keyword',reference:'unrelated'}}],moderation:{...emptyDraft.moderation,allowUserIds:['246813579']}};
 const targetBefore=structuredClone(target),p=previewChatbotPortableImport(exported.text,target,now+60000);
 assert.ok(p.ok,JSON.stringify(p));assert.deepEqual(p.counts,{ready:5,skipped:0});assert.deepEqual(target,targetBefore);
 for(const rows of Object.values(p.additions))assert.ok(rows.every(r=>r.enabled===false));
 assert.equal(p.additions.flows[0].id,'portable-flow-1-2');assert.equal(p.additions.timers[0].rotation.items[0].value,'portable-command-plain-2');assert.deepEqual(p.additions.commands[0].argumentPolicy,typed.argumentPolicy);
 const {dependencies,...projection}=graph;assert.deepEqual(p.additions.flows[0],{schemaVersion:1,id:'portable-flow-1-2',enabled:false,...projection});
 const next=appendChatbotPortableDraft(target,p.additions);assert.ok(next);assert.equal(appendChatbotPortableDraft(target,p.additions),null);assert.deepEqual(next.flows[0],targetBefore.flows[0]);assert.deepEqual(next.moderation,targetBefore.moderation);assert.deepEqual(a.draft,before);
 const b=compileDraft(next,syntheticIdentity('tenant-b'),9);assert.ok(b.ok,JSON.stringify(b));
 assert.deepEqual(previewChatbotPortableImport(exported.text,b.draft,now).counts,{ready:0,skipped:5});
 // Dry evaluation only; ordinary compiler confirms both remapped flows preserve
 // first-match priority and every approved branch after deliberate activation.
 function evaluate(draft,siteId,revision,flows,minute,badges){
  const binding={...syntheticIdentity(siteId),revision,automationUserIds:[],loyaltyEnabled:false};
  const graphs=flows.map(f=>compileManagedKeywordGraph({...f,enabled:true},binding));assert.ok(graphs.every(Boolean));
  const at=Date.UTC(2030,0,1)+minute*60000,evt={verified:true,platform:'twitch',siteId,channelId:binding.channelId,sourceChannelId:null,userId:'888',messageId:'occurred-1',occurredAtMs:at,badges,displayName:'Test viewer',text:'hello world'};
  return resolveManagedKeywordRule(graphs,draft.prefix,evt,binding,at)?.message;
 }
 for(const [minute,badges,expected] of [[780,['moderator'],'Hi Test viewer'],[300,['moderator'],undefined],[780,[],'Members only']]){
  assert.equal(evaluate(a.draft,'tenant-a',3,a.draft.flows,minute,badges),expected);
  assert.equal(evaluate(b.draft,'tenant-b',9,b.draft.flows.slice(1),minute,badges),expected);
 }
 const conflict=previewChatbotPortableImport(exported.text,{...target,commands:[{id:'other',trigger:'plain',template:'Wrong target'}],flows:[{...literal,trigger:{kind:'chat.keyword',reference:'hello'}}]},now);
 assert.ok(conflict.ok);assert.deepEqual(conflict.counts,{ready:2,skipped:3});assert.equal(conflict.additions.timers.length,0);assert.equal(conflict.additions.flows.length,1);assert.equal(conflict.additions.flows[0].trigger.reference,'hello world');
});

test('portable v3 rejects a whole graph on malformed manifest, branch/ID collision, paid/provider/action dependency or stale proof; old envelopes remain strict',async()=>{
 const {createChatbotPortableBundle,chatbotPortableExportVersion,previewChatbotPortableImport,appendChatbotPortableDraft}=await import('../public/admin-chatbot-import.js');
 const {emptyDraft}=await import('../src/core/chatbot-workspace.ts');const draft=structuredClone(emptyDraft),now=Date.UTC(2030,0,1),source=portableGraph(),exported=createChatbotPortableBundle({...draft,flows:[source]},{version:3});
 assert.ok(exported.ok);const envelope=exported.bundle,good=envelope.flows[0],mutate=fn=>{const f=structuredClone(good);fn(f);return f;};
 for(const fn of [
  f=>f.dependencies.external.push({kind:'command',reference:'elsewhere'}),
  f=>f.dependencies.nodes.pop(),f=>f.dependencies.nodes.reverse(),f=>f.dependencies.extra='identity',
  f=>f.entry='missing',f=>f.nodes[1].id=f.nodes[0].id,f=>f.nodes[1].id='source-node',
  f=>f.edges[0].to='missing',f=>f.edges[0].to=f.entry,f=>f.edges.push({...f.edges[0],to:'node-4'}),
  f=>f.edges.splice(1,1),f=>f.edges.push({from:'node-4',to:'node-5',when:'success'}),
  f=>f.nodes[0].variable='points.balance',f=>{f.nodes[0].variable='user.id';f.nodes[0].value='123456';},
  f=>{f.nodes[3].action={kind:'overlay.emit',overlayId:'secret-overlay',event:'custom'};},
  f=>{f.nodes[3].action.text='{{points.balance}}';},f=>{f.nodes[3].action.text='/ban x';},f=>{f.nodes[3].action.text='token=do-not-echo';},
  f=>{f.nodes[1].percent=101;},f=>{f.nodes[2].value=1440;},f=>{f.nodes[0].operator='contains';},
  f=>{f.trigger={kind:'chat.command',reference:'elsewhere'};},f=>{f.trigger={kind:'timer',reference:'elsewhere'};},
  f=>{f.enabled=true;},f=>{f.siteId='private-site';},f=>{f.nodes[5].kind='delay';f.nodes[5].seconds=30;},
 ]){
  const bad=mutate(fn),r=previewChatbotPortableImport(JSON.stringify({...envelope,flows:[bad]}),draft,now);
  assert.ok(r.ok);assert.deepEqual(r.counts,{ready:0,skipped:1},JSON.stringify(bad));assert.deepEqual(r.additions.flows,[]);assert.doesNotMatch(JSON.stringify(r),/do-not-echo|secret-overlay|private-site/);
 }
 const dup=previewChatbotPortableImport(JSON.stringify({...envelope,flows:[good,{...good,dependencies:{nodes:[],external:[]}}]}),draft,now);
 assert.deepEqual(dup.counts,{ready:0,skipped:2});
 for(const bad of [{...envelope,faqs:[]},{...envelope,version:2},{...envelope,version:1},{...envelope,version:5},{...envelope,flows:Array(41).fill(good)}])assert.equal(previewChatbotPortableImport(JSON.stringify(bad),draft,now).ok,false);
 const sourceUnsupported=structuredClone(source);sourceUnsupported.nodes[0].variable='points.balance';sourceUnsupported.nodes[0].value=100;
 const unsupported=createChatbotPortableBundle({...draft,flows:[sourceUnsupported]},{version:3});assert.deepEqual(unsupported.counts,{ready:0,skipped:1});
 assert.equal(chatbotPortableExportVersion({...draft,flows:[sourceUnsupported]}),1);
 const duplicateSource=createChatbotPortableBundle({...draft,flows:[source,{...source,trigger:{kind:'chat.keyword',reference:'different'}}]},{version:3});assert.deepEqual(duplicateSource.counts,{ready:0,skipped:2});
 for(const changed of [{...draft,flows:[{...source,trigger:{kind:'chat.keyword',reference:'other'}}]},{...draft,moderation:{...draft.moderation,allowUserIds:['222']}}]){
  const p=previewChatbotPortableImport(exported.text,draft,now);assert.equal(appendChatbotPortableDraft(changed,p.additions),null);
 }
 const p=previewChatbotPortableImport(exported.text,draft,now);assert.equal(appendChatbotPortableDraft(draft,structuredClone(p.additions)),null);p.additions.flows[0].edges.pop();assert.equal(appendChatbotPortableDraft(draft,p.additions),null);
 assert.ok(appendChatbotPortableDraft(draft,previewChatbotPortableImport(exported.text,draft,now).additions));
});


test('subcommand family reserved in legacy and portable import; V1–V4 export explicitly skips compound without losing its selector', async()=>{
 const {createChatbotPortableBundle,previewChatbotPortableImport}=await import('../public/admin-chatbot-import.js');
 const {emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const commands=[{id:'a',trigger:'info rules',template:'Rules',enabled:true},{id:'b',trigger:'info faq',template:'FAQ',enabled:true},{id:'typed',trigger:'info vote',template:'Vote {{args[0]}}',argumentPolicy:{fields:[{kind:'word',required:true,maxLength:20}]},enabled:true}];
 const target={...structuredClone(emptyDraft),commands};
 const legacy=preview('nightbot',[nb('!info'),nb('!unrelated')],target);assert.ok(legacy.ok);assert.equal(legacy.counts.ready,1);assert.equal(legacy.commands[0].trigger,'unrelated');
 for(const version of [1,2,3,4]){
  const sample=createChatbotPortableBundle({...target,commands:[...commands,{id:'independent',trigger:'unrelated',template:'Other',enabled:true}]},{version});assert.ok(sample.ok);assert.equal(sample.bundle.commands.length,1);assert.equal(sample.bundle.commands[0].trigger,'unrelated');assert.ok(sample.rows.filter(r=>r.kind==='commands'&&r.status==='skipped').every(r=>/alparancs/i.test(r.reason)));
  const source=createChatbotPortableBundle({...structuredClone(emptyDraft),commands:[{id:'root',trigger:'info',template:'Root'},{id:'another',trigger:'another',template:'Other'}]},{version});assert.ok(source.ok);const previewed=previewChatbotPortableImport(JSON.stringify(source.bundle),target);assert.ok(previewed.ok);assert.deepEqual(previewed.additions.commands.map(c=>c.trigger),['another']);
 }
});


test('event-local command variables survive disabled-only portable import and do not rewrite another tenant',async()=>{
 const {createChatbotPortableBundle,previewChatbotPortableImport,appendChatbotPortableDraft}=await import('../public/admin-chatbot-import.js');
 const {emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const template='{{user.roles}} {{args.count}} {{args.mention}} {{user.login}} {{user.id}} {{channel.id}} {{command.invoked}} {{commands.public}} {{clock.utc_iso}} {{clock.budapest_date}}';
 const out=createChatbotPortableBundle({...structuredClone(emptyDraft),commands:[{id:'source',trigger:'mention',template,enabled:true}]});assert.ok(out.ok);assert.equal(out.bundle.commands.length,1);
 const target={...structuredClone(emptyDraft),commands:[{id:'other',trigger:'other',template:'Private response',enabled:true}]};const before=structuredClone(target);
 const preview=previewChatbotPortableImport(out.text,target,Date.UTC(2030,0,1));assert.ok(preview.ok);assert.equal(preview.additions.commands[0].template,template);assert.equal(preview.additions.commands[0].enabled,false);
 const appended=appendChatbotPortableDraft(target,preview.additions);assert.ok(appended);assert.deepEqual(target,before);assert.deepEqual(appended.commands[0],before.commands[0]);
});

test('BR-03 localized clock variables round trip through disabled portable import without runtime state',async()=>{
 const {createChatbotPortableBundle,previewChatbotPortableImport,appendChatbotPortableDraft}=await import('../public/admin-chatbot-import.js');const {emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const names=['clock.utc_date_hu','clock.utc_time_hu','clock.utc_date_en','clock.utc_time_en','clock.budapest_date_hu','clock.budapest_time_hu','clock.budapest_date_en','clock.budapest_time_en'];
 const template=names.map(name=>'{{'+name+'}}').join(' | '),source={...structuredClone(emptyDraft),commands:[{id:'source',trigger:'time',template,enabled:true} ]};
 const exported=createChatbotPortableBundle(source);assert.ok(exported.ok,JSON.stringify(exported));
 const target={...structuredClone(emptyDraft),commands:[{id:'private',trigger:'private',template:'Private response',enabled:true}]},before=structuredClone(target);
 const preview=previewChatbotPortableImport(exported.text,target,Date.UTC(2030,0,1));assert.ok(preview.ok);assert.equal(preview.additions.commands[0].template,template);assert.equal(preview.additions.commands[0].enabled,false);
 const appended=appendChatbotPortableDraft(target,preview.additions);assert.ok(appended);assert.deepEqual(target,before);assert.equal(appended.commands.at(-1).template,template);assert.equal(appended.commands.at(-1).enabled,false);
});


test('fresh live-context variables, including English human uptime, round trip through a disabled portable draft',async()=>{
 const {createChatbotPortableBundle,previewChatbotPortableImport,appendChatbotPortableDraft}=await import('../public/admin-chatbot-import.js');const {emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const template='{{stream.title}} · {{stream.category_id}} · {{stream.uptime_human_en}}';const out=createChatbotPortableBundle({...structuredClone(emptyDraft),commands:[{id:'source',trigger:'stream',template,availability:'live',enabled:true}]});assert.ok(out.ok);assert.equal(out.bundle.commands.length,1);
 const target={...structuredClone(emptyDraft),commands:[{id:'owner',trigger:'private',template:'Private response',enabled:true}]},before=structuredClone(target);
 const preview=previewChatbotPortableImport(out.text,target,Date.UTC(2030,0,1));assert.ok(preview.ok);assert.equal(preview.additions.commands[0].template,template);assert.equal(preview.additions.commands[0].enabled,false);assert.equal(preview.additions.commands[0].availability,'live');
 const appended=appendChatbotPortableDraft(target,preview.additions);assert.ok(appended);assert.deepEqual(target,before);assert.deepEqual(appended.commands[0],before.commands[0]);
});

test("forty-flow workspace and portable capacity preserve existing 20, accept 40, reject 41",async()=>{
 const {compileDraft,syntheticIdentity,emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const {createChatbotPortableBundle,previewChatbotPortableImport,appendChatbotPortableDraft}=await import('../public/admin-chatbot-import.js');
 const make=i=>({schemaVersion:1,id:'flow-'+i,enabled:true,trigger:{kind:'chat.keyword',reference:'word'+i},entry:'reply',nodes:[{id:'reply',kind:'action',action:{kind:'chat.reply',text:'Reply '+i}}],edges:[]});
 const full={...structuredClone(emptyDraft),flows:Array.from({length:40},(_,i)=>make(i))},identity=syntheticIdentity('site-capacity');
 assert.ok(compileDraft(full,identity,2).ok);assert.equal(compileDraft({...full,flows:[...full.flows,make(40)]},identity,2).ok,false);
 for(const version of [1,2,3]){
  const exported=createChatbotPortableBundle(full,{version});assert.ok(exported.ok,JSON.stringify(exported));assert.equal(exported.counts.ready,40);
  const target={...structuredClone(emptyDraft),flows:full.flows.slice(0,20)},before=structuredClone(target);
  const preview=previewChatbotPortableImport(exported.text,target,Date.UTC(2030,0,1));assert.ok(preview.ok,JSON.stringify(preview));assert.equal(preview.counts.ready,20);assert.equal(preview.counts.skipped,20);
  const appended=appendChatbotPortableDraft(target,preview.additions);assert.equal(appended.flows.length,40);assert.deepEqual(appended.flows.slice(0,20),before.flows);assert.ok(appended.flows.slice(20).every(f=>!f.enabled));assert.deepEqual(target,before);
  assert.ok(compileDraft(appended,identity,3).ok);
  const overflow=previewChatbotPortableImport(createChatbotPortableBundle({...full,flows:[make(50)]},{version}).text,appended,Date.UTC(2030,0,1));assert.ok(overflow.ok);assert.equal(overflow.counts.ready,0);
 }
});

test('portable bundles never transfer public-list consent into another tenant',async()=>{
 const {createChatbotPortableBundle,previewChatbotPortableImport}=await import('../public/admin-chatbot-import.js');
 const {emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const source={...structuredClone(emptyDraft),commands:[{id:'source',trigger:'help',template:'Hello',enabled:true,publicListed:true}]};
 for(const version of [1,2,3]){
  const out=createChatbotPortableBundle(source,{version});assert.ok(out.ok);assert.equal(out.bundle.commands.length,1);assert.equal(Object.hasOwn(out.bundle.commands[0],'publicListed'),false);
  const target=structuredClone(emptyDraft),p=previewChatbotPortableImport(out.text,target,Date.UTC(2030,0,1));assert.ok(p.ok);assert.equal(p.additions.commands[0].enabled,false);assert.equal(Object.hasOwn(p.additions.commands[0],'publicListed'),false);
 }
});


test('BR-03 local calculation variable templates and typed input survive disabled portable import',async()=>{
 const {createChatbotPortableBundle,previewChatbotPortableImport,appendChatbotPortableDraft}=await import('../public/admin-chatbot-import.js');const {emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const names=['random.number','math.add','math.sub','math.mul','math.div','text.repeat'];
 const commands=names.map((name,i)=>({id:'calc'+i,trigger:'calc'+i,template:'{{'+name+'}}',enabled:true,...(name==='text.repeat'?{}:{argumentPolicy:{fields:[{kind:'integer',required:true,min:-100,max:100},{kind:'integer',required:true,min:-100,max:100}]}})}));
 const source={...structuredClone(emptyDraft),commands};const out=createChatbotPortableBundle(source,{version:2});assert.ok(out.ok);assert.equal(out.bundle.commands.length,6);
 const target={...structuredClone(emptyDraft),commands:[{id:'owner',trigger:'private',template:'Private response',enabled:true}]},before=structuredClone(target);
 const preview=previewChatbotPortableImport(out.text,target,Date.UTC(2030,0,1));assert.ok(preview.ok);assert.equal(preview.additions.commands.length,6);assert.ok(preview.additions.commands.every(c=>!c.enabled));
 assert.deepEqual(preview.additions.commands.map(c=>c.template),commands.map(c=>c.template));assert.deepEqual(preview.additions.commands[0].argumentPolicy,commands[0].argumentPolicy);
 const appended=appendChatbotPortableDraft(target,preview.additions);assert.ok(appended);assert.deepEqual(target,before);assert.deepEqual(appended.commands[0],before.commands[0]);
});


test('scalar rounding and URL component transforms preserve disabled portable draft semantics',async()=>{
 const {createChatbotPortableBundle,previewChatbotPortableImport,appendChatbotPortableDraft}=await import('../public/admin-chatbot-import.js');const {emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const names=['math.round','text.url_encode','text.url_decode'];
 const commands=names.map((name,i)=>({id:'scalar'+i,trigger:'scalar'+i,template:'{{'+name+'}}',enabled:true,...(i===0?{argumentPolicy:{fields:[{kind:'word',required:true,maxLength:18},{kind:'integer',required:true,min:0,max:6}]}}:{})}));
 const out=createChatbotPortableBundle({...structuredClone(emptyDraft),commands},{version:2});assert.ok(out.ok);assert.equal(out.bundle.commands.length,3);
 const target={...structuredClone(emptyDraft),commands:[{id:'owner',trigger:'private',template:'Private response',enabled:true}]},before=structuredClone(target);
 const preview=previewChatbotPortableImport(out.text,target,Date.UTC(2030,0,1));assert.ok(preview.ok);assert.equal(preview.additions.commands.length,3);assert.ok(preview.additions.commands.every(c=>!c.enabled));
 assert.deepEqual(preview.additions.commands.map(c=>c.template),commands.map(c=>c.template));assert.deepEqual(preview.additions.commands[0].argumentPolicy,commands[0].argumentPolicy);
 const appended=appendChatbotPortableDraft(target,preview.additions);assert.ok(appended);assert.deepEqual(target,before);assert.deepEqual(appended.commands[0],before.commands[0]);
});


test('public aggregate variables survive portable disabled draft, no stored counters or publication consent exported',async()=>{
 const {createChatbotPortableBundle,previewChatbotPortableImport,appendChatbotPortableDraft}=await import('../public/admin-chatbot-import.js');const {emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const template='Követő: {{channel.followers}} · Feliratkozó: {{channel.subscribers}}';const source={...structuredClone(emptyDraft),commands:[{id:'src',trigger:'audience',template,enabled:true}]};
 const out=createChatbotPortableBundle(source);assert.ok(out.ok);assert.equal(out.bundle.commands.length,1);
 const target={...structuredClone(emptyDraft),commands:[{id:'owner',trigger:'private',template:'Private response',enabled:true}]},before=structuredClone(target);
 const preview=previewChatbotPortableImport(out.text,target,Date.UTC(2030,0,1));assert.ok(preview.ok);assert.equal(preview.additions.commands[0].template,template);assert.equal(preview.additions.commands[0].enabled,false);
 const appended=appendChatbotPortableDraft(target,preview.additions);assert.ok(appended);assert.deepEqual(target,before);assert.deepEqual(appended.commands[0],before.commands[0]);
 assert.doesNotMatch(out.text,/observedAt|validUntil|automaticConsent|scopesJson|generation|connectionId/);
});

test('named counter command bindings and disclosure do not cross site portable bundle boundaries',async()=>{
 const {emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const {createChatbotPortableBundle,previewChatbotPortableImport}=await import('../public/admin-chatbot-import.js');
 const source={...structuredClone(emptyDraft),commands:[{id:'bound',trigger:'wins',template:'{{counter.value}}',enabled:true,counterBinding:{counterId:'private_wins',discloseToChat:true}},{id:'free',trigger:'hello',template:'Szia!',enabled:true}]};
 for(const version of [1,2,3]){
  const result=createChatbotPortableBundle(source,{version});assert.equal(result.ok,true);assert.equal(result.bundle.commands.length,1);assert.equal(result.bundle.commands[0].trigger,'hello');
  assert.doesNotMatch(JSON.stringify(result.bundle),/private_wins|discloseToChat|counter\.value/);
  const forged={...result.bundle,commands:[{...result.bundle.commands[0],template:'{{counter.value}}',counterBinding:{counterId:'private_wins',discloseToChat:true}}]};
  const preview=previewChatbotPortableImport(JSON.stringify(forged),structuredClone(emptyDraft));assert.equal(preview.ok,true);assert.equal(preview.commands?.length??preview.additions?.commands?.length,0);
 }
});

test('owner-only named counter mutation cannot be exported or imported across sites',async()=>{
 const {emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const {createChatbotPortableBundle,previewChatbotPortableImport}=await import('../public/admin-chatbot-import.js');
 const command={id:'mut',trigger:'wins',template:'Számláló módosítva.',enabled:false,actionRef:'named-counter:mutate',roles:{anyOf:['owner'],allOf:[],noneOf:[],ownerBypass:false},counterMutation:{counterId:'private_wins',operation:'add',argument:2,confirmed:true}};
 const source={...structuredClone(emptyDraft),commands:[command,{id:'free',trigger:'hello',template:'Szia!',enabled:true}]};
 for(const version of [1,2,3]){
  const result=createChatbotPortableBundle(source,{version});assert.equal(result.ok,true);assert.equal(result.bundle.commands.length,1);assert.doesNotMatch(JSON.stringify(result.bundle),/private_wins|counterMutation|named-counter:mutate/);
  const forged={...result.bundle,commands:[{...result.bundle.commands[0],counterMutation:command.counterMutation}]};const preview=previewChatbotPortableImport(JSON.stringify(forged),structuredClone(emptyDraft));assert.equal(preview.ok,true);assert.equal(preview.additions.commands.length,0);
 }
});

test('temporal literal-argument command portable disabled, fixed UTC target excluded rather than silently changed',async()=>{
 const {emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const {createChatbotPortableBundle,previewChatbotPortableImport}=await import('../public/admin-chatbot-import.js');
 const source={...structuredClone(emptyDraft),commands:[{id:'dynamic',trigger:'date',template:'Hátra: {{time.until}}',enabled:true},{id:'fixed',trigger:'event',template:'Hátra: {{time.until}}',enabled:true,timeTarget:'2027-01-01T00:00:00Z'}]};
 for(const version of [1,2,3]){
  const result=createChatbotPortableBundle(source,{version});assert.equal(result.ok,true);assert.equal(result.bundle.commands.length,1);assert.equal(result.bundle.commands[0].trigger,'date');assert.doesNotMatch(result.text,/timeTarget|2027-01-01/);
  const preview=previewChatbotPortableImport(result.text,structuredClone(emptyDraft));assert.equal(preview.ok,true);assert.equal(preview.additions.commands[0].enabled,false);
 }
});

test('portable module loads the same argument-policy dialect as both admin shells',async()=>{
 const fs=await import('node:fs/promises');
 const sources=await Promise.all(['public/admin-chatbot-import.js','public/admin-chatbot.js','public/assets/admin-tenant-chatbot.js'].map(x=>fs.readFile(new URL('../'+x,import.meta.url),'utf8')));
 for(const source of sources)assert.match(source,/admin-chatbot-arguments\.js\?v=15-portable-v4/);
});

test('portable v2/v3 preserve explicit bounded typed fallback and reject malformed defaults',async()=>{
 const {emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const {createChatbotPortableBundle,previewChatbotPortableImport}=await import('../public/admin-chatbot-import.js');
 const policy={fields:[{kind:'integer',required:false,min:0,max:10,defaultValue:'7'}]};
 const source={...structuredClone(emptyDraft),commands:[{id:'one',trigger:'one',template:'Value {{args[0]}}',enabled:true,argumentPolicy:policy}]};
 for(const version of [2,3]){
  const result=createChatbotPortableBundle(source,{version});assert.ok(result.ok);assert.deepEqual(result.bundle.commands[0].argumentPolicy,policy);
  const preview=previewChatbotPortableImport(result.text,structuredClone(emptyDraft));assert.ok(preview.ok);assert.deepEqual(preview.additions.commands[0].argumentPolicy,policy);assert.equal(preview.additions.commands[0].enabled,false);
  const forged=structuredClone(result.bundle);forged.commands[0].argumentPolicy.fields[0].defaultValue='99';
  const denied=previewChatbotPortableImport(JSON.stringify(forged),structuredClone(emptyDraft));assert.ok(denied.ok);assert.equal(denied.additions.commands.length,0);
 }
 const old=createChatbotPortableBundle(source,{version:1});assert.ok(old.ok);assert.equal(old.bundle.commands.length,0);
});

test('managed welcome is not silently exported or imported as a keyword graph',async()=>{
 const {emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const {createChatbotPortableBundle,previewChatbotPortableImport}=await import('../public/admin-chatbot-import.js');
 const welcome={schemaVersion:1,id:'welcome',enabled:true,trigger:{kind:'chat.welcome'},entry:'reply',nodes:[{id:'reply',kind:'action',action:{kind:'chat.reply',text:'Hi'}}],edges:[]};
 for(const version of [1,2,3]){
  const r=createChatbotPortableBundle({...structuredClone(emptyDraft),flows:[welcome]},{version});assert.ok(r.ok);
  assert.equal((version===3?r.bundle.flows:r.bundle.faqs).length,0);assert.doesNotMatch(r.text,/chat\.welcome/);
  assert.ok(r.rows.some(row=>row.status==='skipped'));
 }
 const source={...welcome,trigger:{kind:'chat.keyword',reference:'hello'}};
 const exported=createChatbotPortableBundle({...structuredClone(emptyDraft),flows:[source]},{version:3});assert.ok(exported.ok);
 const forged=structuredClone(exported.bundle);forged.flows[0].trigger={kind:'chat.welcome'};
 const denied=previewChatbotPortableImport(JSON.stringify(forged),structuredClone(emptyDraft));assert.ok(denied.ok);assert.equal(denied.additions.flows.length,0);
});

test('grouped literal keywords are not silently downgraded in portable bundles',async()=>{
 const {emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const {createChatbotPortableBundle,previewChatbotPortableImport}=await import('../public/admin-chatbot-import.js');
 const group={schemaVersion:1,id:'group',enabled:true,trigger:{kind:'chat.keyword.any',reference:'szia | hello'},entry:'reply',nodes:[{id:'reply',kind:'action',action:{kind:'chat.reply',text:'Hi'}}],edges:[]};
 for(const version of [1,2,3]){
  const r=createChatbotPortableBundle({...structuredClone(emptyDraft),flows:[group]},{version});assert.ok(r.ok);
  assert.equal((version===3?r.bundle.flows:r.bundle.faqs).length,0);assert.doesNotMatch(r.text,/chat\.keyword\.any/);assert.ok(r.rows.some(row=>row.status==='skipped'));
 }
 const source={...group,trigger:{kind:'chat.keyword',reference:'hello'}};
 const exported=createChatbotPortableBundle({...structuredClone(emptyDraft),flows:[source]},{version:3});assert.ok(exported.ok);
 const forged=structuredClone(exported.bundle);forged.flows[0].trigger={kind:'chat.keyword.any',reference:'szia | hello'};
 const denied=previewChatbotPortableImport(JSON.stringify(forged),structuredClone(emptyDraft));assert.ok(denied.ok);assert.equal(denied.additions.flows.length,0);
});

test('fixed reply pool is explicitly excluded from portable V1–V3, not silently converted to viewer-supplied random choice',async()=>{
 const {createChatbotPortableBundle}=await import('../public/admin-chatbot-import.js');const {emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const draft={...structuredClone(emptyDraft),commands:[{id:'pool',trigger:'quote',template:'{{random.choice}}',replyPool:['Private owner quote A','Private owner quote B'],enabled:false},{id:'other',trigger:'other',template:'Other',enabled:false}]};
 for(const version of [1,2,3]){const result=createChatbotPortableBundle(draft,{version});assert.ok(result.ok);assert.deepEqual(result.bundle.commands.map(c=>c.trigger),['other']);assert.match(result.rows.find(r=>r.kind==='commands'&&r.status==='skipped').reason,/válaszlist/);assert.doesNotMatch(JSON.stringify(result.bundle),/Private owner quote/);}
});

test('portable V4 preserves the exact fixed reply pool, typed policy and ordered graphs as disabled local additions',async()=>{
 const {emptyDraft,compileDraft,syntheticIdentity}=await import('../src/core/chatbot-workspace.ts');
 const {createChatbotPortableBundle,chatbotPortableExportVersion,previewChatbotPortableImport,appendChatbotPortableDraft}=await import('../public/admin-chatbot-import.js');
 const pool=['Quote A <img src=x>','Quote B'],policy={fields:[{kind:'integer',required:true,min:1,max:10}]},graph=portableGraph();
 const source={...structuredClone(emptyDraft),commands:[{id:'quote',trigger:'quote',template:'{{random.choice}}',replyPool:pool,enabled:true},{id:'typed',trigger:'typed',template:'{{args[0]}}',argumentPolicy:policy,enabled:true}],flows:[graph]};
 assert.equal(chatbotPortableExportVersion(source),4);
 const exported=createChatbotPortableBundle(source,{version:4});assert.ok(exported.ok);assert.equal(exported.version,4);assert.deepEqual(exported.bundle.commands[0].replyPool,pool);assert.equal(exported.bundle.commands[0].argumentPolicy,null);
 assert.equal(exported.bundle.commands[1].replyPool,null);assert.deepEqual(exported.bundle.commands[1].argumentPolicy,policy);assert.equal(exported.bundle.flows.length,1);assert.doesNotMatch(exported.text,/"id":"quote"|siteId|accessToken/);
 const target={...structuredClone(emptyDraft),commands:[{id:'local',trigger:'local',template:'Local existing',enabled:true}]},original=JSON.stringify(target);
 const preview=previewChatbotPortableImport(exported.text,target,Date.UTC(2030,0,1));assert.ok(preview.ok);assert.equal(preview.counts.ready,3);assert.equal(JSON.stringify(target),original);
 const merged=appendChatbotPortableDraft(target,preview.additions);assert.ok(merged);assert.deepEqual(merged.commands[0],target.commands[0]);assert.deepEqual(merged.commands[1].replyPool,pool);assert.equal(merged.commands[1].enabled,false);assert.notEqual(merged.commands[1].id,'quote');assert.equal(merged.commands[2].replyPool,undefined);assert.deepEqual(merged.commands[2].argumentPolicy,policy);assert.ok(merged.flows.every(f=>!f.enabled));
 assert.ok(compileDraft(merged,syntheticIdentity('target'),1).ok);
 assert.equal(appendChatbotPortableDraft({...target,prefix:'?'},preview.additions),null);
 for(const mutate of [r=>delete r.replyPool,r=>{r.replyPool=['one'];},r=>{r.replyPool=['A','a'];},r=>{r.replyPool=['a','/command'];},r=>{r.replyPool=['a','{{args.text}}'];},r=>{r.argumentPolicy=policy;},r=>{r.template='Other';},r=>{r.privateSecret='do-not-echo';}]){
  const bad=structuredClone(exported.bundle);mutate(bad.commands[0]);const p=previewChatbotPortableImport(JSON.stringify(bad),target);assert.ok(p.ok);assert.equal(p.additions.commands.length,1);assert.equal(p.additions.commands[0].trigger,'typed');assert.doesNotMatch(JSON.stringify(p),/do-not-echo/);
 }
 const malformed={...source,commands:[{...source.commands[0],replyPool:null}]};assert.equal(chatbotPortableExportVersion(malformed),4);assert.deepEqual(createChatbotPortableBundle(malformed,{version:4}).bundle.commands,[]);
 const timer={id:'pool-timer',enabled:false,timezone:'Europe/Budapest',schedule:{kind:'interval',anchorAt:Date.UTC(2030,0,1),intervalSeconds:600},startAt:null,endAt:null,livePolicy:'always',channelId:null,gameIds:[],quietHours:null,activity:null,cooldownSeconds:0,maxLatenessSeconds:60,priority:0,rotation:{mode:'sequential',items:[{id:'i',kind:'command',value:'quote',weight:1}]}};
 const withTimer=createChatbotPortableBundle({...source,timers:[timer]},{version:4});assert.ok(withTimer.ok);assert.equal(withTimer.bundle.timers.length,0);assert.match(withTimer.rows.find(r=>r.kind==='timers').reason,/hivatkozott/);
 const ordinary={...structuredClone(emptyDraft),commands:[source.commands[1]]};assert.equal(chatbotPortableExportVersion(ordinary),2);assert.equal(createChatbotPortableBundle(ordinary,{version:2}).bundle.commands[0].replyPool,undefined);
});
