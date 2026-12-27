import test from "node:test";
import assert from "node:assert/strict";
import { TWITCH_PERMISSION_GROUPS, TWITCH_PERMISSION_SCOPES, resolveTwitchPermissionSelection, describeTwitchPermissionCoverage } from "../src/core/twitch-permission-catalog.ts";
const readScopes = ["moderator:read:chat_messages","user:read:broadcast","user:read:blocked_users","channel:read:guest_star","moderator:read:shoutouts"];
const legacyScopes = ["channel:manage:schedule","channel:manage:broadcast","channel:edit:commercial","channel:read:ads","channel:manage:ads","clips:edit","channel:manage:clips","moderator:read:followers","moderator:read:chatters","user:write:chat","moderator:manage:chat_messages","moderator:manage:announcements","moderation:read","moderator:manage:banned_users","moderator:read:automod_settings","moderator:manage:automod_settings","moderator:read:shield_mode","moderator:manage:shield_mode","moderator:manage:warnings","channel:manage:moderators","channel:read:vips","channel:manage:vips","moderator:read:blocked_terms","moderator:manage:blocked_terms","moderator:read:unban_requests","moderator:manage:unban_requests","channel:read:subscriptions","channel:read:goals","channel:manage:polls","channel:manage:predictions","channel:manage:redemptions","moderator:read:chat_settings","moderator:manage:chat_settings","moderator:manage:automod","moderator:manage:shoutouts","moderator:manage:suspicious_users","user:read:moderated_channels","user:read:emotes","channel:read:charity","channel:read:hype_train","channel:read:editors","user:read:follows","user:manage:blocked_users","user:manage:chat_color","user:edit","channel:manage:videos","channel:manage:raids","bits:read","user:read:subscriptions","channel:manage:guest_star","channel:manage:extensions","user:manage:whispers"];
test("catalog covers every existing OAuth scope exactly once", () => {
  assert.equal(new Set(TWITCH_PERMISSION_SCOPES).size, TWITCH_PERMISSION_SCOPES.length);
  assert.deepEqual([...TWITCH_PERMISSION_SCOPES].sort(), [...legacyScopes, "channel:bot", "analytics:read:extensions", "analytics:read:games", "channel:read:redemptions", "channel:read:polls", "channel:read:predictions", "channel:manage:power_ups", ...readScopes].sort());
  assert.equal(TWITCH_PERMISSION_GROUPS.length, 14);
});
test("presets are bounded and avoid unrelated sensitive account permissions", () => {
  assert.deepEqual(resolveTwitchPermissionSelection({preset:"minimal"}), []);
  for (const preset of ["minimal", "streamer", "moderator", "insights"]) assert.ok(!resolveTwitchPermissionSelection({preset}).some(scope=>scope==="channel:bot"||scope.startsWith("analytics:")||["channel:read:redemptions","channel:read:polls","channel:read:predictions"].includes(scope)));
  assert.deepEqual(resolveTwitchPermissionSelection({preset:"custom",scopes:["channel:bot"]}), ["channel:bot"]);
  assert.deepEqual(resolveTwitchPermissionSelection({preset:"custom",scopes:["analytics:read:games"]}), ["analytics:read:games"]);
  const streamer=resolveTwitchPermissionSelection({preset:"streamer"});
  assert.ok(streamer.includes("channel:manage:broadcast"));
  assert.ok(!streamer.includes("user:manage:whispers"));
  assert.ok(!streamer.includes("moderator:manage:banned_users"));
  const moderator=resolveTwitchPermissionSelection({preset:"moderator"});
  assert.ok(moderator.includes("moderator:manage:banned_users"));
  assert.ok(!moderator.includes("channel:manage:ads"));
  assert.ok(resolveTwitchPermissionSelection({preset:"insights"}).every(scope => scope.includes(":read") || scope==="bits:read"));
});
test("read tools are explicitly opt-in and never require management grants", () => {
  const group = TWITCH_PERMISSION_GROUPS.find(group => group.id === "read-tools");
  assert.deepEqual(group.scopes, readScopes);
  for(const scope of readScopes) {
    assert.deepEqual(resolveTwitchPermissionSelection({preset:"custom",scopes:[scope]}),[scope]);
    for(const preset of ["minimal","streamer","moderator","insights"]) assert.ok(!resolveTwitchPermissionSelection({preset}).includes(scope));
  }
  assert.deepEqual(resolveTwitchPermissionSelection({preset:"custom",scopes:[...readScopes].reverse()}), readScopes);
});
test("custom selections reject arbitrary scopes, duplicates, malicious keys and ambiguous inputs", () => {
  assert.deepEqual(resolveTwitchPermissionSelection({preset:"custom",scopes:["user:write:chat"]}), ["user:write:chat"]);
  for(const payload of [null, [], {}, {preset:"constructor"}, {preset:"streamer",scopes:[]}, {preset:"custom",scopes:["*"]}, {preset:"custom",scopes:["user:write:chat","user:write:chat"]}, {preset:"custom",scopes:[3]}, {preset:"custom",scopes:[],secret:"x"}]) {
    assert.throws(()=>resolveTwitchPermissionSelection(payload), /TWITCH_PERMISSION_SELECTION_INVALID/);
  }
});
test("requested, granted and missing are distinct; a request is never treated as a grant", () => {
  const result=describeTwitchPermissionCoverage(["user:write:chat","moderator:read:chatters"], ["moderator:read:chatters"]);
  const chat=result.groups.find(group=>group.id==="chat");
  assert.deepEqual(chat.missing,["user:write:chat"]);
  assert.deepEqual(chat.granted,["moderator:read:chatters"]);
  assert.ok(!result.groups.some(group=>group.granted.includes("user:write:chat")));
});

test("Power-up write scope is separate and explicitly opt-in",()=>{const group=TWITCH_PERMISSION_GROUPS.find(g=>g.id==="power-ups");assert.deepEqual(group.scopes,["channel:manage:power_ups"]);for(const preset of ["minimal","streamer","moderator","insights"])assert.ok(!resolveTwitchPermissionSelection({preset}).includes(group.scopes[0]));assert.deepEqual(resolveTwitchPermissionSelection({preset:"custom",scopes:[group.scopes[0]]}),[group.scopes[0]]);});
