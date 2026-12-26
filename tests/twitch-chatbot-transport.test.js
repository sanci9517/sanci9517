import test from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { verifyTwitchChatbotEventSub, projectTwitchChatbotEventSub, sealTwitchChatbotNotification, openTwitchChatbotNotification } from "../src/core/twitch-chatbot-eventsub.ts";
import { hasTwitchChatbotGrant, sendTwitchChatbotMessage } from "../src/core/twitch-chatbot-sender.ts";

const SECRET = "a".repeat(64);
const NOW = Date.parse("2026-12-06T12:34:56.789Z");
const binding = { siteId: "site-1", subscriptionId: "sub-1", broadcasterId: "123", botId: "456", callback: "https://example.test/eventsub/site-1" };
function body(options = {}) {
  return {
    subscription: {
      id: binding.subscriptionId, status: "enabled", type: "channel.chat.message", version: "1",
      condition: { broadcaster_user_id: binding.broadcasterId, user_id: binding.botId },
      transport: { method: "webhook", callback: binding.callback }, ...options.subscription
    },
    event: {
      broadcaster_user_id: binding.broadcasterId, chatter_user_id: "789", chatter_user_name: "Tesztelő",
      message_id: "message-1", message: { text: "!parancs e\u0301", fragments: [{ text: "private-fragment" }] },
      badges: [{ set_id: "subscriber", info: "private-info" }, { set_id: "vip" }, { set_id: "subscriber" }],
      source_broadcaster_user_id: null, source_message_id: null, ...options.event
    }
  };
}
function signed(payload, opts = {}) {
  const raw = typeof payload === "string" ? payload : JSON.stringify(payload);
  const timestamp = opts.timestamp ?? "2026-12-06T12:34:56.789123456Z", id = opts.deliveryId ?? "delivery-1";
  const headers = {
    "Twitch-Eventsub-Message-Id": id, "Twitch-Eventsub-Message-Timestamp": timestamp,
    "Twitch-Eventsub-Message-Type": opts.kind ?? "notification",
    "Twitch-Eventsub-Subscription-Type": "channel.chat.message",
    "Twitch-Eventsub-Subscription-Version": "1",
    "Twitch-Eventsub-Message-Signature": "sha256=" + createHmac("sha256", SECRET).update(id + timestamp + raw).digest("hex"),
    ...opts.headers
  };
  return new Request(binding.callback, { method: "POST", headers, body: opts.rawReplacement ?? raw });
}
const verify = (payload, opts) => verifyTwitchChatbotEventSub(signed(payload, opts), SECRET, NOW);
const project = async (payload, opts) => projectTwitchChatbotEventSub(await verify(payload, opts), binding);

test("verifies the actual signed bytes, projects bounded fields only and binds both identities and callback", async () => {
  const verified = await verify(JSON.stringify(body(), null, 2));
  assert.equal(verified.deliveryId, "delivery-1");
  assert.equal(verified.occurredAtMs, NOW);
  const projected = projectTwitchChatbotEventSub(verified, binding);
  assert.equal(projected.kind, "event");
  assert.deepEqual(projected.event, {
    verified: true, siteId: "site-1", platform: "twitch", channelId: "123", messageId: "message-1", userId: "789",
    text: "!parancs é", badges: ["subscriber", "vip"], sourceChannelId: null, displayName: "Tesztelő", occurredAtMs: NOW
  });
  assert.doesNotMatch(JSON.stringify(verified), /private-fragment|private-info|rawBody/);
  assert.throws(() => projectTwitchChatbotEventSub({ ...verified }, binding), /BINDING_MISMATCH/);
  for (const field of ["subscriptionId", "broadcasterId", "botId", "callback"])
    assert.throws(() => projectTwitchChatbotEventSub(verified, { ...binding, [field]: "other" }), /BINDING_MISMATCH/);
  assert.throws(() => projectTwitchChatbotEventSub(verified, { ...binding, siteId: "" }), /BINDING_MISMATCH/);
});
test("opaque Twitch delivery headers authenticate exact bytes and use stable safe dedup keys", async () => {
  const padded = "Ab_-".repeat(10) + "AAA=";
  const signedWith = { deliveryId: padded };
  const first = await verify(body(), signedWith);
  const expected = "twitch-opaque-v1-" + createHash("sha256").update(padded).digest("hex");
  assert.equal(first.deliveryId, expected);
  assert.equal((await project(body(), signedWith)).deliveryId, expected);
  assert.equal((await verify(body(), signedWith)).deliveryId, expected);
  assert.notEqual((await verify(body(), {deliveryId: padded.slice(0,-1)})).deliveryId, expected);
  assert.notEqual((await verify(body(), {deliveryId: expected})).deliveryId, expected);
  assert.match((await verify(body(), {deliveryId: "opaque/+="})).deliveryId, /^[A-Za-z0-9_-]{1,128}$/);
  await assert.rejects(verify(body(), {...signedWith, headers:{"Twitch-Eventsub-Message-Id":padded.slice(0,-1)}}), /SIGNATURE_INVALID/);
  await assert.rejects(verify(body(), {deliveryId:"id,id2"}), /INVALID_MESSAGE/);
  await assert.rejects(verify(body(), {deliveryId:"x".repeat(513)}), /INVALID_MESSAGE/);
  const challenge = {subscription:{...body().subscription,status:"webhook_callback_verification_pending"},challenge:"challenge"};
  assert.equal((await verify(challenge,{...signedWith,kind:"webhook_callback_verification"})).deliveryId, expected);
  const revoked = {subscription:{...body().subscription,status:"notification_failures_exceeded"}};
  assert.equal((await verify(revoked,{...signedWith,kind:"revocation"})).deliveryId, expected);
});
test("rejects signatures, invalid calendars, future/old deliveries and bytes changed after signing", async () => {
  await assert.rejects(verify(body(), { rawReplacement: JSON.stringify(body()) + " " }), /SIGNATURE_INVALID/);
  await assert.rejects(verify(body(), { headers: { "Twitch-Eventsub-Message-Signature": "sha256=" + "0".repeat(64) } }), /SIGNATURE_INVALID/);
  await assert.rejects(verify(body(), { timestamp: "2026-12-06T12:24:56.788Z" }), /STALE_MESSAGE/);
  await assert.rejects(verify(body(), { timestamp: "2026-12-06T12:35:26.790Z" }), /STALE_MESSAGE/);
  await assert.rejects(verify(body(), { timestamp: "2026-11-31T12:34:56.789Z" }), /INVALID_MESSAGE/);
  await assert.rejects(verify(body(), { headers: { "Twitch-Eventsub-Message-Id": "id,id2" } }), /INVALID_MESSAGE/);
});
test("limits declared and streamed body and text length, validates exact subscription shape", async () => {
  await assert.rejects(verify(body(), { headers: { "Content-Length": "65537" } }), /BODY_TOO_LARGE/);
  await assert.rejects(verify("a".repeat(65537)), /BODY_TOO_LARGE/);
  await assert.rejects(verify(body({ event: { message: { text: "😀".repeat(501) } } })), /INVALID_MESSAGE/);
  await assert.rejects(verify(body({ event: { broadcaster_user_id: "999" } })), /INVALID_MESSAGE/);
  await assert.rejects(verify(body({ subscription: { type: "stream.online" } })), /INVALID_MESSAGE/);
  await assert.rejects(verify(body(), { headers: { "Twitch-Eventsub-Subscription-Version": "2" } }), /INVALID_MESSAGE/);
  await assert.rejects(verify(body({ subscription: { version: "2" } })), /INVALID_MESSAGE/);
  await assert.rejects(verify(body({ subscription: { transport: { method: "websocket", callback: binding.callback } } })), /INVALID_MESSAGE/);
  await assert.rejects(verify(body({ event: { source_message_id: "source-message" } })), /INVALID_MESSAGE/);
});
test("suppresses bot echoes and cross-channel shared chat before giving automation the event", async () => {
  assert.equal((await project(body({ event: { chatter_user_id: binding.botId } }))).reason, "bot_loop");
  const shared = await project(body({ event: { source_broadcaster_user_id: "234", source_message_id: "source-message" } }));
  assert.equal(shared.reason, "shared_chat");
  assert.equal("event" in shared, false);
  assert.doesNotMatch(JSON.stringify(shared), /parancs/);
  assert.equal((await project(body({ event: { source_broadcaster_user_id: binding.broadcasterId } }))).kind, "event");
});
test("challenge and revocation are signed, state-specific and strictly binding-scoped", async () => {
  const challenge = { subscription: { ...body().subscription, status: "webhook_callback_verification_pending" }, challenge: "challenge/+A=" };
  assert.equal((await project(challenge, { kind: "webhook_callback_verification" })).challenge, challenge.challenge);
  await assert.rejects(verify(challenge), /INVALID_MESSAGE/);
  await assert.rejects(verify({ ...challenge, subscription: body().subscription }, { kind: "webhook_callback_verification" }), /INVALID_MESSAGE/);
  const revoked = { subscription: { ...body().subscription, status: "chat_user_banned" } };
  assert.equal((await project(revoked, { kind: "revocation" })).reason, "chat_user_banned");
  assert.throws(() => projectTwitchChatbotEventSub(awaitableNotVerified(), binding), /BINDING_MISMATCH/);
  await assert.rejects(verify({ subscription: body().subscription }, { kind: "revocation" }), /INVALID_MESSAGE/);
  await assert.rejects(verify(revoked, { kind: "revocation", headers: { "Twitch-Eventsub-Message-Signature": "sha256=" + "0".repeat(64) } }), /SIGNATURE_INVALID/);
});
function awaitableNotVerified() { return { kind: "notification" }; }

const send = {
  broadcasterId: "123", botId: "456", clientId: "client-abc", accessToken: "secret-app-token",
  botScopes: ["user:read:chat", "user:write:chat", "user:bot"], broadcasterScopes: ["channel:bot"],
  message: " Sziasztok e\u0301! ", replyParentMessageId: "msg-parent"
};
test("scope validation follows Twitch app-token rules and fails closed before dispatch", async () => {
  assert.equal(hasTwitchChatbotGrant(send, "read"), true);
  assert.equal(hasTwitchChatbotGrant(send, "write"), true);
  assert.equal(hasTwitchChatbotGrant({ ...send, botScopes: ["user:bot", "user:write:chat"] }, "read"), false);
  assert.equal(hasTwitchChatbotGrant({ ...send, broadcasterScopes: [], botIsModerator: true }, "write"), true);
  assert.equal(hasTwitchChatbotGrant({ ...send, broadcasterScopes: [], botId: send.broadcasterId }, "write"), true);
  for (const override of [
    { botId: "not-an-id" }, { message: "😀".repeat(501) }, { replyParentMessageId: "bad\nreply" },
    { accessToken: "bad\nheader" }, { botScopes: ["user:write:chat"] }, { broadcasterScopes: [] }
  ]) {
    const result = await sendTwitchChatbotMessage({ ...send, ...override }, () => assert.fail("provider must not be called"));
    assert.equal(result.status, "rejected");
  }
});
test("uses a single fixed source-only app-token POST with separate bot identity and exact reply", async () => {
  let count = 0;
  const result = await sendTwitchChatbotMessage(send, async (url, init) => {
    count++;
    assert.equal(url, "https://api.twitch.tv/helix/chat/messages");
    assert.equal(init.method, "POST");
    assert.equal(init.redirect, "manual");
    assert.equal(init.headers.Authorization, "Bearer secret-app-token");
    assert.deepEqual(JSON.parse(init.body), {
      broadcaster_id: "123", sender_id: "456", message: "Sziasztok é!", for_source_only: true, reply_parent_message_id: "msg-parent"
    });
    return Response.json({ data: [{ message_id: "m-1", is_sent: true, drop_reason: null, provider_secret: "never return" }] });
  });
  assert.equal(count, 1);
  assert.deepEqual(result, { status: "sent", messageId: "m-1" });
});
test("classifies provider drops, 429, authentication, and uncertain results without retry or private provider text", async () => {
  const scenarios = [
    [() => Response.json({ data: [{ is_sent: false, drop_reason: { code: "automod_held", message: "private-provider-text" } }] }), { status: "dropped", dropCode: "automod_held" }],
    ...["user_banned", "user_warned", "user_timed_out", "emote_only_mode", "slow_mode", "followers_only_mode", "subs_only_mode"].map(code => [
      () => Response.json({ data: [{ is_sent: false, drop_reason: { code, message: "private-provider-text" } }] }),
      { status: "dropped", dropCode: code }
    ]),
    [() => Response.json({ data: [{ is_sent: false, drop_reason: { code: "private-provider-text" } }] }), { status: "dropped", dropCode: "msg_rejected" }],
    [() => new Response("private-provider-text", { status: 429, headers: { "Retry-After": "30" } }), { status: "rate_limited", retryAfterSeconds: 30 }],
    [() => new Response("private-provider-text", { status: 401 }), { status: "rejected", code: "authorization_failed" }],
    [() => new Response("private-provider-text", { status: 403 }), { status: "rejected", code: "forbidden" }],
    [() => new Response("private-provider-text", { status: 503 }), { status: "uncertain" }],
    [() => new Response("private-provider-text", { status: 307, headers: { Location: "https://example.test" } }), { status: "uncertain" }],
    [() => Response.json({ data: [{ is_sent: true, message_id: "" }] }), { status: "uncertain" }],
    [() => new Response("a".repeat(16385)), { status: "uncertain" }],
    [() => { throw new Error("transport failure private-provider-text"); }, { status: "uncertain" }]
  ];
  for (const [response, expected] of scenarios) {
    let count = 0;
    const result = await sendTwitchChatbotMessage(send, async () => { count++; return response(); });
    assert.equal(count, 1);
    assert.deepEqual(result, expected);
    assert.doesNotMatch(JSON.stringify(result), /secret-app-token|private-provider-text/);
  }
});

test("only complete signed typed fragments project emote counts, never fragment content offsets",async()=>{
 const msg={text:"Kappa Kappa",fragments:[{type:"emote",text:"Kappa",emote:{id:"25"}},{type:"text",text:" "},{type:"emote",text:"Kappa",emote:{id:"25"}}]};
 const good=await project(body({event:{message:msg}}));assert.equal(good.event.emoteCount,2);
 const invalid=await project(body({event:{message:{...msg,fragments:[{type:"emote",text:"Kappa",emote:{id:"25"}}]}}}));assert.equal(invalid.event.emoteCount,undefined);
 const malformed=await project(body({event:{message:{...msg,fragments:[{type:"emote",text:msg.text}]}}}));assert.equal(malformed.event.emoteCount,undefined);
});


test("mention proof survives authenticated sealed inbox recovery and old envelopes fail closed",async()=>{
 const {encryptIntegrationToken}=await import('../src/core/integration-crypto.ts');
 const {evaluateChatbotCommand}=await import('../src/core/chatbot-commands.ts');
 const b={...binding,revision:1,acceptedAtMs:NOW,expiresAtMs:NOW+90000};
 const config={siteId:binding.siteId,platform:'twitch',channelId:binding.broadcasterId,botUserId:binding.botId,revision:1,enabled:true,prefix:'!',commands:[{id:'one',trigger:'parancs',template:'{{args.mention}}'}]};
 const decide=e=>evaluateChatbotCommand(config,e,{nowMs:NOW,liveStatus:'offline',remainingMessageBudget:1});
 for(const [text,expected] of [['!parancs @Mixed_Name',true],['!parancs @K',false]]){
  const message=await verify(body({event:{message:{text}}}));const direct=projectTwitchChatbotEventSub(message,b);assert.equal(direct.event.firstMentionAscii,expected);
  const sealed=await sealTwitchChatbotNotification(message,b,SECRET);
  const reopened=projectTwitchChatbotEventSub(await openTwitchChatbotNotification(sealed,b,SECRET,NOW+1),b);assert.deepEqual(reopened.event,direct.event);
  assert.equal(decide(reopened.event).status,expected?'ready':'blocked');
  await assert.rejects(openTwitchChatbotNotification(sealed,{...b,siteId:'another-site'},SECRET,NOW+1));
 }
 const original=await verify(body({event:{message:{text:'!parancs @K'}}}));const previous=JSON.parse(JSON.stringify(original));delete previous.notification.firstMentionAscii;
 const oldKey=JSON.stringify(['sanci:chatbot-inbox:v1',SECRET,b.siteId,b.subscriptionId,b.broadcasterId,b.botId,b.callback,b.revision,b.acceptedAtMs,b.expiresAtMs]);
 const old=await encryptIntegrationToken(oldKey,JSON.stringify(previous));const opened=projectTwitchChatbotEventSub(await openTwitchChatbotNotification(old,b,SECRET,NOW+1),b);
 assert.equal(opened.event.firstMentionAscii,false);assert.equal(decide(opened.event).status,'blocked');
});
