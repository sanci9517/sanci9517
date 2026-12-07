import test from "node:test";
import assert from "node:assert/strict";
import {
  TWITCH_ACCOUNT_READ_SCOPES,
  TWITCH_ACCOUNT_WRITE_SCOPES,
  normalizeTwitchAccountAction,
  readTwitchAccountTools,
  executeTwitchAccountAction
} from "../src/core/twitch-account-tools.ts";

const ctx = { clientId: "test-client", accessToken: "test-user-token", broadcasterId: "12345" };
const originalFetch = globalThis.fetch;
const body = data => Response.json({ data });
const noContent = () => new Response(null, { status: 204 });
const timestamp = "2026-12-06T08:13:52Z";
const marker = { id: "98765", created_at: timestamp, description: "Árvíztűrő tükörfúrógép", position_seconds: 321, URL: "https://private.example/secret" };
const video = { id: "23456", user_id: ctx.broadcasterId, type: "archive", description: "not projected" };
const error = suffix => ({ message: "TWITCH_ACCOUNT_TOOLS_" + suffix });

function mock(t, ...responses) {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    const url = new URL(String(target));
    assert.equal(url.origin, "https://api.twitch.tv");
    assert.equal(init.redirect, "manual");
    assert.equal(init.headers["Client-Id"], ctx.clientId);
    assert.equal(init.headers.Authorization, "Bearer " + ctx.accessToken);
    assert.ok(init.signal instanceof AbortSignal);
    assert.equal(init.body, undefined);
    calls.push({ method: init.method, path: url.pathname, params: Object.fromEntries(url.searchParams) });
    assert.ok(responses.length, "unexpected retry");
    const result = responses.shift();
    if (result instanceof Error) throw result;
    return result;
  };
  return calls;
}

test("scope maps are explicit, with alternate scopes represented as OR choices", () => {
  assert.deepEqual(TWITCH_ACCOUNT_READ_SCOPES, {
    markers: ["user:read:broadcast", "channel:manage:broadcast"],
    "clip-download": ["channel:manage:clips", "editor:manage:clips"],
    "clip-download-batch": ["channel:manage:clips", "editor:manage:clips"],
    "blocked-users": ["user:read:blocked_users", "user:manage:blocked_users"]
  });
  assert.deepEqual(TWITCH_ACCOUNT_WRITE_SCOPES, {
    "block-user": "user:manage:blocked_users",
    "unblock-user": "user:manage:blocked_users",
    "chat-color": "user:manage:chat_color",
    "update-description": "user:edit",
    "delete-video": "channel:manage:videos",
    "start-raid": "channel:manage:raids",
    "cancel-raid": "channel:manage:raids"
  });
});

test("actions require strictly typed, bounded fields without caller supplied broadcaster, token or options", () => {
  assert.deepEqual(normalizeTwitchAccountAction({ action: "block-user", userId: "456" }), { action: "block-user", userId: "456" });
  assert.deepEqual(normalizeTwitchAccountAction({ action: "chat-color", color: "#Abc123" }), { action: "chat-color", color: "#Abc123" });
  assert.deepEqual(normalizeTwitchAccountAction({ action: "chat-color", color: "sea_green" }), { action: "chat-color", color: "sea_green" });
  assert.deepEqual(normalizeTwitchAccountAction({ action: "update-description", description: "" }), { action: "update-description", description: "" });
  assert.deepEqual(normalizeTwitchAccountAction({ action: "update-description", description: "e\u0301 & 🙂" }), { action: "update-description", description: "é & 🙂" });
  assert.equal(normalizeTwitchAccountAction({ action: "update-description", description: "🙂".repeat(300) }).description, "🙂".repeat(300));
  assert.deepEqual(normalizeTwitchAccountAction({ action: "delete-video", videoId: "23456" }), { action: "delete-video", videoId: "23456" });
  assert.deepEqual(normalizeTwitchAccountAction({ action: "cancel-raid" }), { action: "cancel-raid" });
  for (const action of [
    null, [], "start-raid", {},
    { action: "block-user", userId: 456 },
    { action: "block-user", userId: "1&target_user_id=999" },
    { action: "block-user", userId: "456", broadcasterId: "999" },
    { action: "unblock-user", userId: "1".repeat(33) },
    { action: "chat-color", color: "pink" },
    { action: "chat-color", color: "#123" },
    { action: "chat-color", color: "red", userId: "999" },
    { action: "update-description", description: "\n" },
    { action: "update-description", description: "x".repeat(301) },
    { action: "update-description", description: "<".repeat(76) },
    { action: "delete-video", videoId: ["23456", "23457"] },
    { action: "delete-video", videoId: "23456", all: true },
    { action: "start-raid", targetBroadcasterId: "999", fromBroadcasterId: "2" },
    { action: "cancel-raid", broadcasterId: "999" },
    { action: "arbitrary", target: "https://evil.example" }
  ]) assert.equal(normalizeTwitchAccountAction(action), null);
});

test("blocked-user list uses connection owner, pagination and bounded fields only", async t => {
  const calls = mock(t, Response.json({
    data: [{ user_id: "55", user_login: "blocked_user", display_name: "Blocked_User", email: "private@example.test" }],
    pagination: { cursor: "opaque=secret?&" }, private: "never projected"
  }));
  assert.deepEqual(await readTwitchAccountTools({ ...ctx, kind: "blocked-users", cursor: "previous=+" }), {
    items: [{ id: "55", login: "blocked_user", name: "Blocked_User" }],
    nextCursor: "opaque=secret?&"
  });
  assert.deepEqual(calls, [{ method: "GET", path: "/helix/users/blocks", params: {
    broadcaster_id: "12345", first: "50", after: "previous=+"
  } }]);
});

test("markers include editor-created markers but omit editor identities and nested URL, with cursor", async t => {
  const calls = mock(t, Response.json({
    data: [{ user_id: "777", user_name: "private editor", videos: [{ video_id: "23456", markers: [marker] }] }],
    pagination: { cursor: "next" }
  }),body([video]));
  assert.deepEqual(await readTwitchAccountTools({ ...ctx, kind: "markers" }), {
    items: [{ id: "98765", videoId: "23456", positionSeconds: 321, description: marker.description, createdAt: timestamp }],
    nextCursor: "next"
  });
  assert.deepEqual(calls, [{ method: "GET", path: "/helix/streams/markers", params: { user_id: "12345", first: "50" } },{method:"GET",path:"/helix/videos",params:{id:video.id}}]);
});

test("video marker query verifies owner and uses only the documented exclusive video_id filter", async t => {
  const calls = mock(t, body([video]), body([{ user_id: "12345", videos: [{ video_id: video.id, markers: [marker] }] }]));
  assert.equal((await readTwitchAccountTools({ ...ctx, kind: "markers", query: video.id, cursor: "more" })).items.length, 1);
  assert.deepEqual(calls, [
    { method: "GET", path: "/helix/videos", params: { id: video.id } },
    { method: "GET", path: "/helix/streams/markers", params: { video_id: video.id, first: "50", after: "more" } }
  ]);
});

test("clip download accepts only the own broadcaster/editor and a single clip ID; temporary URLs are not fetched", async t => {
  const download = "https://production.assets.clips.twitchcdn.net/A/B.mp4?token=short-term&sig=x";
  const calls = mock(t, body([{id:"HappyClip-abc",broadcaster_id:ctx.broadcasterId}]), body([{ clip_id: "HappyClip-abc", landscape_download_url: download, portrait_download_url: null, private: "ignored" }]));
  assert.deepEqual(await readTwitchAccountTools({ ...ctx, kind: "clip-download", query: "HappyClip-abc" }), {
    items: [{ clipId: "HappyClip-abc", landscapeDownloadUrl: download, portraitDownloadUrl: null }], nextCursor: null
  });
  assert.deepEqual(calls, [{method:"GET",path:"/helix/clips",params:{id:"HappyClip-abc"}},{ method: "GET", path: "/helix/clips/downloads", params: { broadcaster_id: "12345", editor_id: "12345", clip_id: "HappyClip-abc" } }]);
});

test("reject malformed read responses, unsafe CDN impersonation and mismatched clip IDs", async t => {
  const unsafe = [
    "https://production.assets.clips.twitchcdn.net.evil.example/f.mp4",
    "https://production.assets.clips.twitchcdn.net@evil.example/f.mp4",
    "https://private:secret@production.assets.clips.twitchcdn.net/f.mp4",
    "http://production.assets.clips.twitchcdn.net/f.mp4",
    "javascript:alert(1)"
  ];
  const ownedClip=()=>body([{id:"clip",broadcaster_id:ctx.broadcasterId}]);
  const calls = mock(t, ...unsafe.flatMap(url => [ownedClip(),body([{ clip_id: "clip", landscape_download_url: url, portrait_download_url: null }])]),
    ownedClip(),body([{ clip_id: "other", landscape_download_url: null, portrait_download_url: null }]),
    body([{ user_id: "44", user_login: "x\u0000", display_name: "name" }]),
    body([{ user_id: "44", videos: [{ video_id: "23456", markers: [{ ...marker, position_seconds: -1 }] }] }]),
    Response.json({ data: [], pagination: { cursor: 9 } })
  );
  for (const _ of [...unsafe, "mismatched-id"]) await assert.rejects(readTwitchAccountTools({ ...ctx, kind: "clip-download", query: "clip" }), error("INVALID_RESPONSE"));
  await assert.rejects(readTwitchAccountTools({ ...ctx, kind: "blocked-users" }), error("INVALID_RESPONSE"));
  await assert.rejects(readTwitchAccountTools({ ...ctx, kind: "markers" }), error("INVALID_RESPONSE"));
  await assert.rejects(readTwitchAccountTools({ ...ctx, kind: "blocked-users" }), error("INVALID_RESPONSE"));
  assert.equal(calls.length, (unsafe.length + 1)*2+3);
});

test("only fixed mutation endpoints and own identity; URL encoding preserves intended description", async t => {
  const desc = "Szia, <Twitch> & 🙂?";
  const calls = mock(t, noContent(), noContent(), noContent(), body([{ id: "12345", description: desc, email: "secret@example.test" }]), body([{ id: "12345", description: "" }]));
  assert.deepEqual(await executeTwitchAccountAction({ ...ctx, action: { action: "block-user", userId: "456" } }), { ok: true });
  assert.deepEqual(await executeTwitchAccountAction({ ...ctx, action: { action: "unblock-user", userId: "456" } }), { ok: true });
  assert.deepEqual(await executeTwitchAccountAction({ ...ctx, action: { action: "chat-color", color: "#AB0123" } }), { ok: true });
  assert.deepEqual(await executeTwitchAccountAction({ ...ctx, action: { action: "update-description", description: desc } }), { ok: true, description: desc });
  assert.deepEqual(await executeTwitchAccountAction({ ...ctx, action: { action: "update-description", description: "" } }), { ok: true, description: "" });
  assert.deepEqual(calls, [
    { method: "PUT", path: "/helix/users/blocks", params: { target_user_id: "456" } },
    { method: "DELETE", path: "/helix/users/blocks", params: { target_user_id: "456" } },
    { method: "PUT", path: "/helix/chat/color", params: { user_id: ctx.broadcasterId, color: "#AB0123" } },
    { method: "PUT", path: "/helix/users", params: { description: desc } },
    { method: "PUT", path: "/helix/users", params: { description: "" } }
  ]);
});

test("delete one verified own VOD archive only; missing rows, wrong ID, wrong owner, highlights, uploads reject without deletion", async t => {
  const calls = mock(t,
    body([video]), body([video.id]),
    body([]), body([{ ...video, id: "different" }]), body([{ ...video, user_id: "999" }]),
    body([{ ...video, type: "highlight" }]), body([{ ...video, type: "upload" }]),
    body([{ ...video, user_id: "999" }]));
  const input = { ...ctx, action: { action: "delete-video", videoId: video.id } };
  assert.deepEqual(await executeTwitchAccountAction(input), { ok: true, videoId: video.id });
  for (let i = 0; i < 5; i++) await assert.rejects(executeTwitchAccountAction(input), error("FORBIDDEN"));
  await assert.rejects(readTwitchAccountTools({ ...ctx, kind: "markers", query: video.id }), error("FORBIDDEN"));
  assert.equal(calls.length, 8);
  assert.equal(calls.filter(call => call.method === "DELETE").length, 1);
  assert.deepEqual(calls[0], { method: "GET", path: "/helix/videos", params: { id: video.id } });
  assert.deepEqual(calls[1], { method: "DELETE", path: "/helix/videos", params: { id: video.id } });
  assert.ok(calls.slice(2).every(call => call.method === "GET"));
});

test("raids only start pending and cancel own broadcaster's pending raid", async t => {
  const calls = mock(t, body([{ created_at: timestamp, is_mature: true, private: "ignored" }]), noContent());
  assert.deepEqual(await executeTwitchAccountAction({ ...ctx, action: { action: "start-raid", targetBroadcasterId: "456" } }), { ok: true, status: "pending", createdAt: timestamp });
  assert.deepEqual(await executeTwitchAccountAction({ ...ctx, action: { action: "cancel-raid" } }), { ok: true, status: "canceled" });
  assert.deepEqual(calls, [
    { method: "POST", path: "/helix/raids", params: { from_broadcaster_id: ctx.broadcasterId, to_broadcaster_id: "456" } },
    { method: "DELETE", path: "/helix/raids", params: { broadcaster_id: ctx.broadcasterId } }
  ]);
});

test("unsafe read inputs, forged identities, self-block and self-raid never contact Twitch", async t => {
  const calls = mock(t);
  for (const query of [
    { kind: "foo" }, { kind: "blocked-users", query: "999" }, { kind: "markers", query: "123&x=1" },
    { kind: "clip-download", query: "a,b" }, { kind: "clip-download", query: "x", cursor: "next" },
    { kind: "markers", cursor: "a\u0000b" }, { kind: "blocked-users", cursor: "a".repeat(4097) },
    { kind: "markers", broadcasterId: "invalid" }, { kind: "markers", accessToken: "a\nb" }
  ]) await assert.rejects(readTwitchAccountTools({ ...ctx, ...query }), error("INVALID_REQUEST"));
  for (const action of [
    { action: "block-user", userId: ctx.broadcasterId }, { action: "unblock-user", userId: ctx.broadcasterId },
    { action: "start-raid", targetBroadcasterId: ctx.broadcasterId }, { action: "delete-video", videoId: "all" },
    { action: "cancel-raid", broadcasterId: "999" }
  ]) await assert.rejects(executeTwitchAccountAction({ ...ctx, action }), error("INVALID_REQUEST"));
  assert.equal(calls.length, 0);
});

test("failures remain bounded, and uncertain writes are never automatically retried", async t => {
  const errors = [[400, "PROVIDER_REJECTED"], [401, "AUTHORIZATION_FAILED"], [403, "FORBIDDEN"], [404, "NOT_FOUND"], [409, "CONFLICT"], [429, "RATE_LIMITED"], [500, "RESULT_UNCONFIRMED"], [302, "RESULT_UNCONFIRMED"]];
  const calls = mock(t, ...errors.map(([status]) => new Response("sensitive provider error", { status })), new Error("transport uncertain"), body([{ id: "999", description: "secret" }]), body([video]), body([]), body([{ created_at: "invalid" }]));
  for (const [, expected] of errors) await assert.rejects(executeTwitchAccountAction({ ...ctx, action: { action: "cancel-raid" } }), error(expected));
  await assert.rejects(executeTwitchAccountAction({ ...ctx, action: { action: "cancel-raid" } }), error("RESULT_UNCONFIRMED"));
  await assert.rejects(executeTwitchAccountAction({ ...ctx, action: { action: "update-description", description: "hi" } }), error("RESULT_UNCONFIRMED"));
  await assert.rejects(executeTwitchAccountAction({ ...ctx, action: { action: "delete-video", videoId: video.id } }), error("RESULT_UNCONFIRMED"));
  await assert.rejects(executeTwitchAccountAction({ ...ctx, action: { action: "start-raid", targetBroadcasterId: "456" } }), error("RESULT_UNCONFIRMED"));
  assert.equal(calls.length, errors.length + 5);
});

test("public iCalendar returns owner-bound downloadable calendar, stripping external content while preserving recurring times", async t => {
  const { readTwitchChannelICalendar } = await import("../src/core/twitch-account-tools.ts");
  t.after(() => { globalThis.fetch = originalFetch; });
  let calls = 0;
  const title = "Árvíztűrő tükörfúrógép ".repeat(5);
  globalThis.fetch = async (target, init) => {
    calls++;
    assert.equal(String(target), "https://api.twitch.tv/helix/schedule/icalendar?broadcaster_id=12345");
    assert.equal(init.method, "GET");
    assert.deepEqual(init.headers, { Accept: "text/calendar" });
    assert.equal(init.redirect, "manual");
    assert.ok(init.signal instanceof AbortSignal);
    return new Response([
      "BEGIN:VCALENDAR", "PRODID:-//twitch.tv//StreamSchedule//1.0", "VERSION:2.0", "CALSCALE:GREGORIAN", "METHOD:REQUEST", "X-WR-CALNAME:Sanci",
      "BEGIN:VTIMEZONE", "TZID:/Europe/Budapest", "BEGIN:STANDARD", "DTSTART:20261025T030000", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0100", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD", "END:VTIMEZONE",
      "BEGIN:VEVENT", "UID:event-1", "DTSTAMP:20261206T081352Z", "DTSTART;TZID=/Europe/Budapest:20261207T200000", "DTEND;TZID=/Europe/Budapest:20261207T220000",
      "SUMMARY:" + title.slice(0, 40), " " + title.slice(40),
      "DESCRIPTION:Stream\\nKategória", "CATEGORIES:Gaming", "RRULE:FREQ=WEEKLY;BYDAY=MO", "EXDATE;TZID=/Europe/Budapest:20261214T200000",
      "ATTACH:https://evil.example/track", "URL:https://evil.example/track", "ORGANIZER:mailto:owner@example.test", "ATTENDEE:mailto:secret@example.test",
      "X-ALT-DESC;FMTTYPE=text/html:<script>alert(1)</script>", "BEGIN:VALARM", "ACTION:EMAIL", "ATTACH:https://evil.example/track", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR", ""
    ].join("\r\n"), { headers: { "Content-Type": "text/calendar" } });
  };
  const result = await readTwitchChannelICalendar({ broadcasterId: ctx.broadcasterId });
  assert.equal(result.filename, "twitch-schedule-12345.ics");
  assert.doesNotMatch(result.calendar, /evil\.example|secret@example|ATTENDEE|ORGANIZER|VALARM|METHOD|X-ALT-DESC|<script>/u);
  const unfolded = result.calendar.replace(/\r\n /g, "");
  assert.ok(unfolded.includes("SUMMARY:" + title));
  assert.ok(unfolded.includes("DTSTART;TZID=/Europe/Budapest:20261207T200000"));
  assert.ok(unfolded.includes("EXDATE;TZID=/Europe/Budapest:20261214T200000"));
  assert.ok(unfolded.includes("RRULE:FREQ=WEEKLY;BYDAY=MO"));
  assert.ok(unfolded.includes("BEGIN:VTIMEZONE"));
  assert.ok(result.calendar.split("\r\n").every(line => new TextEncoder().encode(line).byteLength <= 75));
  assert.equal(calls, 1);
});

test("iCalendar invalid identities, redirects, malformed bodies, excessive response size and invalid UTF-8 fail closed", async t => {
  const { readTwitchChannelICalendar } = await import("../src/core/twitch-account-tools.ts");
  t.after(() => { globalThis.fetch = originalFetch; });
  let calls = 0;
  const read = () => readTwitchChannelICalendar({ broadcasterId: ctx.broadcasterId });
  globalThis.fetch = async () => { calls++; throw new Error("should not be called"); };
  await assert.rejects(readTwitchChannelICalendar({ broadcasterId: "123&x=1" }), error("INVALID_REQUEST"));
  assert.equal(calls, 0);
  globalThis.fetch = async () => { calls++; return Response.redirect("https://evil.example", 302); };
  await assert.rejects(read(), error("UNAVAILABLE"));
  const bad = [
    "<html>fake response</html>",
    "BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nEND:VCALENDAR\n",
    "BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nUID:1\nDTSTAMP:20261206T081352Z\nDTSTART;ALTREP=evil:20261207T200000\nDTEND:20261207T220000\nEND:VEVENT\nEND:VCALENDAR\n",
    "BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nUID:1\nDTSTAMP:wrong\nDTSTART:20261207T200000\nDTEND:20261207T220000\nEND:VEVENT\nEND:VCALENDAR\n",
    "BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nEND:VEVENT\nEND:VCALENDAR\n",
    "BEGIN:VCALENDAR\nVERSION:2.0\nSUMMARY:x\u0000y\nEND:VCALENDAR\n",
    "BEGIN:VCALENDAR\nVERSION:2.0\nNAME:" + "a".repeat(524288) + "\nEND:VCALENDAR\n"
  ];
  for (const data of bad) {
    globalThis.fetch = async () => { calls++; return new Response(data); };
    await assert.rejects(read(), error("INVALID_RESPONSE"));
  }
  globalThis.fetch = async () => { calls++; return new Response(Uint8Array.from([0xff])); };
  await assert.rejects(read(), error("INVALID_RESPONSE"));
  assert.equal(calls, bad.length + 2);
});

test("clip download batch uses repeated IDs, provider filtering, stable order and no URL fetch", async t => {
  const calls=[];
  t.after(()=>{globalThis.fetch=originalFetch;});
  let response=body([
    {clip_id:"c",landscape_download_url:null,portrait_download_url:"https://production.assets.clips.twitchcdn.net/clip.mp4?sig=temporary"},
    {clip_id:"a",landscape_download_url:null,portrait_download_url:null,token:"never returned"}
  ]);
  globalThis.fetch=async (target,init)=>{
    const u=new URL(String(target));calls.push(u);
    assert.equal(u.origin,"https://api.twitch.tv");
    if(u.pathname==="/helix/clips"){
      assert.deepEqual(u.searchParams.getAll("id"),["a","b","c"]);
      return body([{id:"a",broadcaster_id:ctx.broadcasterId},{id:"b",broadcaster_id:"999"},{id:"c",broadcaster_id:ctx.broadcasterId}]);
    }
    assert.equal(u.pathname,"/helix/clips/downloads");
    assert.equal(u.searchParams.get("broadcaster_id"),ctx.broadcasterId);assert.equal(u.searchParams.get("editor_id"),ctx.broadcasterId);
    assert.equal(init.method,"GET");assert.equal(init.redirect,"manual");
    assert.deepEqual(u.searchParams.getAll("clip_id"),["a","c"],"never request temporary URLs for peer clips");
    return response;
  };
  const read=()=>readTwitchAccountTools({...ctx,kind:"clip-download-batch",query:"a,b,c"});
  const result=await read();
  assert.deepEqual(result.items.map(x=>x.clipId),["a","c"]);assert.equal(result.nextCursor,null);assert.doesNotMatch(JSON.stringify(result),/never returned/);
  response=body([{clip_id:"a",landscape_download_url:null,portrait_download_url:null},{clip_id:"a",landscape_download_url:null,portrait_download_url:null}]);
  await assert.rejects(read(),error("INVALID_RESPONSE"));
  response=body([{clip_id:"foreign",landscape_download_url:null,portrait_download_url:null}]);
  await assert.rejects(read(),error("INVALID_RESPONSE"));
  for(const query of ["","a,a","a, b","a,",Array.from({length:11},(_,i)=>"id"+i).join(","),"a&clip_id=b"])
    await assert.rejects(readTwitchAccountTools({...ctx,kind:"clip-download-batch",query}),error("INVALID_REQUEST"));
  await assert.rejects(readTwitchAccountTools({...ctx,kind:"clip-download-batch",query:"a,b,c",cursor:"not-allowed"}),error("INVALID_REQUEST"));
  assert.equal(calls.length,6);
});

test("marker page sorts across editor groups, rejects duplicates, mixed video and looping cursor",async t=>{
  const group=(user,videoId,marks)=>({user_id:user,videos:[{video_id:videoId,markers:marks}]});
  const first={...marker,id:"first",position_seconds:3};
  const calls=mock(t,body([group("1",video.id,[marker]),group("2",video.id,[first])]),body([video]),
    body([group("1",video.id,[marker]),group("2",video.id,[marker])]),
    body([group("1",video.id,[marker]),group("2","999",[first])]),
    Response.json({data:[],pagination:{cursor:"same"}}));
  const read=cursor=>readTwitchAccountTools({...ctx,kind:"markers",cursor});
  assert.deepEqual((await read()).items.map(x=>x.id),["first",marker.id]);
  await assert.rejects(read(),error("INVALID_RESPONSE"));
  await assert.rejects(read(),error("INVALID_RESPONSE"));
  await assert.rejects(read("same"),error("INVALID_RESPONSE"));
  assert.equal(calls.length,5);
});
