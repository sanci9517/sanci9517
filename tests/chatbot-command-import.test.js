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
    [preview('nightbot', [nb()], draft([{ id: 'x', trigger: 'weird space' }])), 'INVALID_DRAFT']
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
