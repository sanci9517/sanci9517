import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";

const publicRoot = resolve(import.meta.dirname, "../../public");

test("the integrations admin center scopes actions, status and provider errors without exposing secrets", async t => {
  const html = await readFile(resolve(publicRoot, "admin-integrations.html"), "utf8");
  const css = (await Promise.all(["admin-integrations.css","admin-stream-workspace.css","assets/admin-v3-provider-workspaces.css","assets/admin-v3-catalogs.css"].map(file=>readFile(resolve(publicRoot,file),"utf8")))).join("\n");
  const jsPath = resolve(publicRoot, "admin-integrations.js");
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium", args: ["--no-sandbox"] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const dialogs = [];
  let dismissNextDialog = false;
  const networkStub = `
    window.__integrationCalls = [];
    window.__extraCalls = [];
    window.__clipCalls = 0;
    window.__scheduleWrites = [];
    window.__adsCalls = [];
    window.__eventsubCalls = 0;
    window.__eventsubWrites = [];
    window.__ads = { snoozeCount: 2, snoozeRefreshAt: 1700000100, nextAdAt: 1700000200, duration: 90, lastAdAt: 1700000000, prerollFreeTime: 75 };
    window.__pollWrites = [];
    window.__predictionWrites = [];
    window.__pointWrites = [];
    window.__chatSettingsWrites = [];
    window.__chattersCalls = [];
    window.__chattersLoadCount = 0;
    window.__chatMessageCalls = [];
    window.__chatMessageUnconfirmed = false;
    window.__announcementCalls = [];
    window.__announcementUnconfirmed = false;
    window.__moderationCalls = [];
    window.__moderationControlCalls = [];
    window.__channelRoleCalls = [];
    window.__blockedTermCalls = [];
    window.__blockedTerms = [{ id: 'term-1', text: '<img src=x onerror=alert(1)>', expiresAt: null }];
    window.__unbanRequestCalls = [];
    window.__chatSettings = { emoteMode: false, followerMode: true, followerModeDuration: 0, subscriberMode: false, slowMode: true, slowModeWaitTime: 30, uniqueChatMode: false, nonModeratorChatDelay: true, nonModeratorChatDelayDuration: 4 };
    window.__pointReward = { id: '1a2b3c4d-1234-5678-9abc-123456789abc', title: 'Hydrate', cost: 1000, prompt: '', backgroundColor: '#9147FF', enabled: true, userInputRequired: false, maxPerStreamEnabled: false, maxPerStream: 0, maxPerUserPerStreamEnabled: false, maxPerUserPerStream: 0, globalCooldownEnabled: false, globalCooldownSeconds: 0, paused: false, skipRequestQueue: false, manageable: true, inStock: true, redemptionsRedeemedCurrentStream: 1, cooldownExpiresAt: null };
    window.__pointRedemptions = [{ id: '987654321', userName: 'ViewerOne', userLogin: 'viewerone', userInput: '<img src=viewer onerror=alert(1)>', status: 'UNFULFILLED', redeemedAt: '2026-12-05T02:00:00.000Z', rewardId: '1a2b3c4d-1234-5678-9abc-123456789abc', rewardTitle: 'Hydrate', rewardCost: 1000 }];
    window.__predictionItems = [{ id: 'd6676d5c-e302-42d2-bfc4-100fb48f0656', title: 'Sikerül a menet?', status: 'ACTIVE', window: 300, createdAt: '2026-12-04T18:00:00.000Z', endedAt: null, lockedAt: null, winningOutcomeId: null, outcomes: [
      { id: '021e9234-5893-49b4-982e-cfe9a0aaddd9', title: 'Igen', users: 3, channelPoints: 120 },
      { id: 'ded84c26-13cb-4b48-8cb5-5bae3ec3a66e', title: 'Nem', users: 2, channelPoints: 40 }
    ] }];
    window.__pollItems = [{ id: 'ed961efd-8a3f-4cf5-a9d0-e616c590cd2a', title: 'Melyik legyen?', status: 'ACTIVE', duration: 300, startedAt: '2026-12-04T18:00:00.000Z', endedAt: null, channelPointsVotingEnabled: true, channelPointsPerVote: 100, choices: [
      { id: '4c123012-1351-4f33-84b7-43856e7a0f47', title: 'Első', votes: 4, channelPointsVotes: 2 },
      { id: '279087e3-54a7-467e-bcd0-c1393fcea4f0', title: 'Második', votes: 3, channelPointsVotes: 1 }
    ] }];
    window.__schedulePayload = { segments: [
      { id: 'weekly-123', startAt: '2026-12-05T18:00:00.000Z', endAt: '2026-12-05T20:00:00.000Z', title: 'Heti stream', canceledUntil: null, categoryId: '509658', categoryName: 'Just Chatting', isRecurring: true },
      { id: 'once-456', startAt: '2026-12-07T18:00:00.000Z', endAt: '2026-12-07T20:00:00.000Z', title: 'Egyedi adás', canceledUntil: null, categoryId: null, categoryName: null, isRecurring: false }
    ], vacation: null, hasMore: true, cursor: 'opaque-page-token' };
    window.__insightsPayload = {
      freshness: 'fresh', observedAt: '2026-12-03T03:00:00.000Z',
      diagnostics: { status: 'ok', attemptedAt: '2026-12-03T03:00:00.000Z', appAuth: 'ready', appAuthFailureDetail: null, metrics: { live: 'live', videos: 'available', clips: 'available', followers: 'permission_required', subscriptions: 'permission_required', goals: 'permission_required' } },
      live: { status: 'live', viewerCount: 1234, title: '<svg onload=alert(1)> élő cím', category: 'Just Chatting', startedAt: null },
      videos: { status: 'available', viewsTotal: 42, items: [{ id: '123456789', title: '<img src=x onerror=alert(1)> VOD', url: 'https://www.twitch.tv/videos/123456789', thumbnailUrl: 'https://static-cdn.jtvnw.net/thumb-320x180.jpg', views: 42, duration: '1h2m', durationSeconds: 3720, createdAt: '2026-12-02T03:00:00.000Z' }] },
      clips: { status: 'available', viewsTotal: 51, items: [{ id: 'PopularClip-123', title: '<img src=x onerror=alert(1)> klip', url: 'https://clips.twitch.tv/PopularClip-123', thumbnailUrl: 'https://clips-media-assets2.twitch.tv/clip-thumb-480x272.jpg', views: 51, durationSeconds: 18.4, createdAt: '2026-12-02T04:00:00.000Z', creator_name: 'Private Clip Maker' }] },
      followers: { status: 'permission_required', total: null },
      subscriptions: { status: 'permission_required', total: null },
      goals: { status: 'permission_required', items: [] }
    };
    window.fetch = async (input, init = {}) => {
      const url = new URL(typeof input === 'string' ? input : input.url, 'https://creator.example.test');
      window.__integrationCalls.push({ method: init.method || 'GET', path: url.pathname, query: url.search, origin: init.headers?.Origin || init.headers?.origin || null, body: init.body || null });
      const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
      if (url.pathname === '/api/integrations' && (init.method || 'GET') === 'GET') return json({ ok: true, data: { schemaReady: false, providers: [
        { provider: "twitch", configured: true, requestedScopes: ["channel:manage:schedule", "channel:manage:broadcast", "channel:edit:commercial", "channel:read:ads", "channel:manage:ads", "channel:manage:polls", "channel:manage:predictions", "channel:manage:redemptions", "clips:edit", "channel:manage:clips", "moderator:read:chatters", "user:write:chat", "moderator:manage:chat_messages", "moderator:read:followers", "channel:read:subscriptions", "channel:read:goals", "moderation:read", "moderator:manage:banned_users", "moderator:read:automod_settings", "moderator:manage:automod_settings", "moderator:manage:automod", "moderator:read:shield_mode", "moderator:manage:shield_mode", "moderator:manage:warnings", "moderator:read:blocked_terms", "moderator:manage:blocked_terms", "moderator:read:unban_requests", "moderator:manage:unban_requests", "channel:manage:moderators", "channel:read:vips", "channel:manage:vips"], connection: {
          connected: true, status: "connected", account: { id: "12345", name: "<img src=x onerror=alert(1)>" },
          scopes: ["channel:manage:schedule", "channel:manage:broadcast", "channel:edit:commercial", "channel:read:ads", "channel:manage:ads", "channel:manage:polls", "channel:manage:predictions", "channel:manage:redemptions", "clips:edit", "channel:manage:clips", "moderator:read:chatters", "user:write:chat", "moderator:manage:chat_messages", "moderator:manage:announcements", "moderator:read:chat_settings", "moderator:manage:chat_settings", "moderation:read", "moderator:manage:banned_users", "moderator:read:automod_settings", "moderator:manage:automod_settings", "moderator:manage:automod", "moderator:read:shield_mode", "moderator:manage:shield_mode", "moderator:manage:warnings", "moderator:read:blocked_terms", "moderator:manage:blocked_terms", "moderator:read:unban_requests", "moderator:manage:unban_requests", "channel:manage:moderators", "channel:read:vips", "channel:manage:vips"], lastValidatedAt: "2026-12-03T03:00:00.000Z", accessTokenExpiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() } },
        { provider: "youtube", configured: false, requestedScopes: ["https://www.googleapis.com/auth/youtube.readonly"], connection: null },
        { provider: "tiktok", configured: true, requestedScopes: ["user.info.basic"], connection: null }
      ] } });
      if (url.pathname === '/api/integrations/twitch/chat-actions') {
        window.__extraCalls.push({method: init.method || 'GET', query:url.search, body:init.body ? JSON.parse(init.body) : null});
        if (init.method === 'POST') return json({ok:false,error:{code:'TWITCH_EXTRA_RESULT_UNCONFIRMED'}},502);
        return json({ok:true,data:url.searchParams.get('kind') === 'pinned' ? null : {sessionId:'<img src=extra onerror=alert(1)>', participantBroadcasterIds:['123']}});
      }
      if (url.pathname === '/api/integrations/twitch/broadcast' && (init.method || 'GET') === 'GET') return json({ ok: true, data: { channel: { title: 'Current title', categoryId: '509658', categoryName: 'Just Chatting', tags: ['Gaming', 'Árvíztűrő'] } } });
      if (url.pathname === '/api/integrations/twitch/chatters' && (init.method || 'GET') === 'GET') {
        window.__chattersCalls.push(url.search);
        const pageNumber = window.__chattersLoadCount++;
        if (url.searchParams.get('after') === 'next/opaque==') return json({ ok: true, data: { items: [{ id: '9003', login: 'third_user', name: 'Third User' }], total: 3, nextCursor: null } });
        const name = pageNumber > 1 ? 'Refreshed User' : '<img src=x onerror=alert(1)>';
        return json({ ok: true, data: { items: [{ id: '9001', login: 'viewer_one', name }, { id: '9002', login: 'viewer_two', name: 'Second User' }], total: 3, nextCursor: 'next/opaque==' } });
      }
      if (url.pathname === '/api/integrations/twitch/chat-announcement' && init.method === 'POST') {
        window.__announcementCalls.push({ body: JSON.parse(init.body), origin: init.headers?.Origin || null });
        return window.__announcementUnconfirmed
          ? json({ ok: false, error: { code: 'TWITCH_CHAT_ANNOUNCEMENT_RESULT_UNCONFIRMED' } }, 502)
          : json({ ok: true, data: { sent: true, color: JSON.parse(init.body).color } });
      }
      if (url.pathname === '/api/integrations/twitch/chat-message' && init.method === 'POST') {
        window.__chatMessageCalls.push({ body: JSON.parse(init.body), origin: init.headers?.Origin || null });
        return window.__chatMessageUnconfirmed
          ? json({ ok: false, error: { code: 'TWITCH_CHAT_MESSAGE_RESULT_UNCONFIRMED' } }, 502)
          : json({ ok: true, data: { sent: true, messageId: 'message-123', dropCode: null, pinned: JSON.parse(init.body).pin === true } });
      }
      if (url.pathname === '/api/integrations/twitch/moderation-bans' && (init.method || 'GET') === 'GET') {
        window.__moderationCalls.push({ method: 'GET', query: url.search, body: null });
        return json({ ok: true, data: { items: [{ id: '9001', login: 'viewer_one', name: '<img src=x onerror=alert(1)>', createdAt: '2026-12-01T10:00:00Z', expiresAt: null }], nextCursor: null } });
      }
      if (url.pathname === '/api/integrations/twitch/moderation-bans' && init.method === 'POST') {
        window.__moderationCalls.push({ method: 'POST', query: url.search, body: JSON.parse(init.body), origin: init.headers?.Origin || null });
        if(window.__moderationAccessChanged)return json({ok:false,error:{code:'TWITCH_WRITE_RESULT_ACCESS_CHANGED'}},409);
        return json({ ok: true, data: { ban: { userId: '9002', createdAt: '2026-12-05T08:00:00Z', endTime: null } } });
      }
      if (url.pathname === '/api/integrations/twitch/moderation-blocked-terms') {
        const method = init.method || 'GET';
        window.__blockedTermCalls.push({ method, query: url.search, body: init.body ? JSON.parse(init.body) : null, origin: init.headers?.Origin || null });
        if (method === 'POST') { const body = JSON.parse(init.body); window.__blockedTerms = [{ id: 'term-2', text: body.text, expiresAt: null }]; return json({ ok: true, data: { term: { id: 'term-2' } } }); }
        if (method === 'DELETE') { window.__blockedTerms = []; return json({ ok: true, data: { removed: true } }); }
        return json({ ok: true, data: { items: window.__blockedTerms, nextCursor: null } });
      }
      if (url.pathname === '/api/integrations/twitch/unban-requests') {
        const method = init.method || 'GET';
        window.__unbanRequestCalls.push({ method, query: url.search, body: init.body ? JSON.parse(init.body) : null, origin: init.headers?.Origin || null });
        if (method === 'PATCH') { const body = JSON.parse(init.body); window.__pendingUnbanStatus = body.status; return json({ ok: true, data: { result: { id: body.id, status: body.status } } }); }
        const status = url.searchParams.get('status') || 'pending';
        return json({ ok: true, data: { items: status === 'pending' && window.__pendingUnbanStatus ? [] : [{ id: 'request-1', userId: '9008', login: 'viewer_unban', name: '<img src=x onerror=alert(1)>', text: 'please reconsider', status, createdAt: '2026-12-01T10:00:00Z' }], nextCursor: null } });
      }
      if (url.pathname === '/api/integrations/twitch/automod-review') {
        if (init.method === 'POST') { window.__reviewDecision=JSON.parse(init.body); return json({ok:true,data:{status:'allowed'}}); }
        return json({ok:true,data:{configured:true,broadcasterId:window.__reviewSource||"12345",scopeAvailable:true,canReview:true,subscriptions:[{type:'automod.message.hold',status:'enabled'},{type:'automod.message.update',status:'enabled'}],items:window.__reviewDecision?[]:[{reviewId:'c3dddddd-dddd-4ddd-8ddd-dddddddddddd',status:'pending',text:'<img src=x onerror=alert(1)>',reason:'automod',category:'aggression',level:2,canDecide:true,expiresAtMs:Date.now()+120000}]}});
      }
      if (url.pathname === '/api/integrations/twitch/moderation-controls' && (init.method || 'GET') === 'GET') return json({ ok: true, data: { automod: { overallLevel: 2, categories: { aggression: 1, bullying: 2, disability: 2, misogyny: 2, race_ethnicity_or_religion: 2, sex_based_terms: 2, sexuality_sex_or_gender: 2, swearing: 1 } }, shield: { active: false, lastActivatedAt: null } } });
      if (url.pathname === '/api/integrations/twitch/moderation-controls' && init.method === 'POST') {
        const request = JSON.parse(init.body); window.__moderationControlCalls.push({ request, origin: init.headers?.Origin || null });
        if (request.action === 'shield-mode') return json({ ok: true, data: { updated: true, active: request.active } });
        return json({ ok: true, data: request.action === 'warn' ? { warned: true } : { updated: true } });
      }
      if (url.pathname === '/api/integrations/twitch/channel-roles') {
        const method = init.method || 'GET';
        window.__channelRoleCalls.push({ method, query: url.search, body: init.body ? JSON.parse(init.body) : null, origin: init.headers?.Origin || null });
        if (method !== 'GET') return json({ ok: true, data: { changed: true } });
        const label = url.searchParams.get('kind') === 'vips' ? 'VIP User' : 'Moderator User';
        return json({ ok: true, data: { items: [{ id: '7001', login: 'role_user', name: label }], nextCursor: null } });
      }
      if (url.pathname === '/api/integrations/twitch/chat-settings' && (init.method || 'GET') === 'GET') return json({ ok: true, data: { settings: window.__chatSettings } });
      if (url.pathname === '/api/integrations/twitch/chat-settings' && init.method === 'PATCH') {
        const request = JSON.parse(init.body); window.__chatSettingsWrites.push({ request, origin: init.headers?.Origin || null });
        window.__chatSettings = { ...window.__chatSettings, ...request };
        return json({ ok: true, data: { settings: window.__chatSettings } });
      }
      if (url.pathname === '/api/integrations/twitch/schedule' && (init.method || 'GET') === 'GET') {
        if (url.searchParams.get('cursor')) return json({ ok: true, data: { schedule: { segments: [{ id: 'next-123', startAt: '2026-12-06T18:00:00.000Z', endAt: '2026-12-06T20:00:00.000Z', title: 'Következő heti adás', canceledUntil: null, categoryId: null, categoryName: null, isRecurring: true }], vacation: null, hasMore: false, cursor: null } } });
        return json({ ok: true, data: { schedule: window.__schedulePayload } });
      }
      if (url.pathname === '/api/integrations/twitch/schedule' && ['POST', 'PATCH', 'DELETE'].includes(init.method)) {
        const request = JSON.parse(init.body);
        window.__scheduleWrites.push({ method: init.method, request, origin: init.headers?.Origin || null });
        if (window.__failScheduleWrite) return json({ ok: false, error: { code: 'TWITCH_SCHEDULE_RESULT_UNCONFIRMED' } }, 502);
        if (init.method === 'POST') window.__schedulePayload.segments.push({ id: 'created-456', startAt: request.startAt, endAt: new Date(Date.parse(request.startAt) + request.duration * 60000).toISOString(), title: request.title || 'Cím nélküli Twitch-adás', canceledUntil: null, categoryId: request.categoryId || null, categoryName: request.categoryId ? 'Just Chatting' : null, isRecurring: request.isRecurring });
        if (init.method === 'PATCH') window.__schedulePayload.segments = window.__schedulePayload.segments.map(item => item.id === request.segmentId ? { ...item, title: request.title ?? item.title, startAt: request.startAt || item.startAt, categoryId: request.categoryId === null ? null : request.categoryId || item.categoryId, categoryName: request.categoryId === null ? null : item.categoryName, canceledUntil: request.isCanceled ? item.endAt : item.canceledUntil, endAt: new Date(Date.parse(request.startAt || item.startAt) + (request.duration || Math.round((Date.parse(item.endAt) - Date.parse(item.startAt)) / 60000)) * 60000).toISOString() } : item);
        if (init.method === 'DELETE') window.__schedulePayload.segments = window.__schedulePayload.segments.filter(item => item.id !== request.segmentId);
        return json({ ok: true, data: { updated: true } });
      }
      if (url.pathname === '/api/integrations/twitch/schedule-vacation' && init.method === 'POST') {
        const request = JSON.parse(init.body);
        window.__scheduleWrites.push({ method: 'VACATION', request, origin: init.headers?.Origin || null });
        window.__schedulePayload.vacation = request.enabled ? { startAt: request.startAt, endAt: request.endAt, timezone: request.timezone } : null;
        return json({ ok: true, data: { vacationUpdated: request.enabled } });
      }
      if (url.pathname === '/api/integrations/twitch/polls' && (init.method || 'GET') === 'GET') {
        const items = url.searchParams.has('after') ? [] : window.__pollItems;
        return json({ ok: true, data: { items, cursor: null } });
      }
      if (url.pathname === '/api/integrations/twitch/polls' && init.method === 'POST') {
        const request = JSON.parse(init.body);
        window.__pollWrites.push({ request, origin: init.headers?.Origin || null });
        if (window.__failPollWrite) return json({ ok: false, error: { code: 'TWITCH_POLL_RESULT_UNCONFIRMED' } }, 502);
        if (request.action === 'end') {
          window.__pollItems = window.__pollItems.map(poll => poll.id === request.id ? { ...poll, status: request.status, endedAt: '2026-12-04T18:05:00.000Z' } : poll);
          return json({ ok: true, data: { poll: window.__pollItems.find(poll => poll.id === request.id) } });
        }
        const poll = { id: 'a49c13d7-05ea-4af4-8e44-11a1b76a8c91', ...request, status: 'ACTIVE', startedAt: '2026-12-04T18:10:00.000Z', endedAt: null, choices: request.choices.map((choice, index) => ({ id: 'c49c13d7-05ea-4af4-8e44-11a1b76a8c9' + index, title: choice.title, votes: 0, channelPointsVotes: 0 })) };
        window.__pollItems.unshift(poll);
        return json({ ok: true, data: { poll } });
      }
      if (url.pathname === '/api/integrations/twitch/predictions' && (init.method || 'GET') === 'GET') {
        const items = url.searchParams.has('after') ? [] : window.__predictionItems;
        return json({ ok: true, data: { items, cursor: null } });
      }
      if (url.pathname === '/api/integrations/twitch/predictions' && init.method === 'POST') {
        const request = JSON.parse(init.body);
        window.__predictionWrites.push({ request, origin: init.headers?.Origin || null });
        if (window.__failPredictionWrite) return json({ ok: false, error: { code: 'TWITCH_PREDICTION_RESULT_UNCONFIRMED' } }, 502);
        if (request.action === 'end') {
          window.__predictionItems = window.__predictionItems.map(item => item.id === request.id ? { ...item, status: request.status, winningOutcomeId: request.winningOutcomeId || null, lockedAt: request.status === 'LOCKED' ? '2026-12-04T18:05:00.000Z' : item.lockedAt, endedAt: request.status === 'LOCKED' ? null : '2026-12-04T18:05:00.000Z' } : item);
          return json({ ok: true, data: { prediction: window.__predictionItems.find(item => item.id === request.id) } });
        }
        const prediction = { id: 'a49c13d7-05ea-4af4-8e44-11a1b76a8c91', title: request.title, window: request.window, status: 'ACTIVE', createdAt: '2026-12-04T18:10:00.000Z', endedAt: null, lockedAt: null, winningOutcomeId: null, outcomes: request.outcomes.map((outcome, index) => ({ id: index === 0 ? 'c49c13d7-05ea-4af4-8e44-11a1b76a8c90' : 'c49c13d7-05ea-4af4-8e44-11a1b76a8c91', title: outcome.title, users: 0, channelPoints: 0 })) };
        window.__predictionItems.unshift(prediction);
        return json({ ok: true, data: { prediction } });
      }
      if (url.pathname === '/api/integrations/twitch/channel-points' && (init.method || 'GET') === 'GET') {
        if (url.searchParams.has('rewardId')) return json({ ok: true, data: { redemptions: { items: window.__pointRedemptions, cursor: null } } });
        const rewards = window.__pointRewards || (window.__pointReward ? [window.__pointReward] : []);
        return json({ ok: true, data: { rewards, total: rewards.length } });
      }
      if (url.pathname === '/api/integrations/twitch/channel-points' && init.method === 'POST') {
        const request = JSON.parse(init.body); window.__pointWrites.push({ request, origin: init.headers?.Origin || null });
        if (request.action === 'redemption-status') window.__pointRedemptions = window.__pointRedemptions.map(item => item.id === request.redemptionId ? { ...item, status: request.status } : item);
        if (request.action === 'delete') window.__pointReward = null;
        if (request.action === 'create') window.__pointReward = { id: 'new-reward-123', ...request.settings, manageable: true, inStock: true, redemptionsRedeemedCurrentStream: 0, cooldownExpiresAt: null };
        if (request.action === 'update') window.__pointReward = { ...window.__pointReward, ...request.settings };
        return json({ ok: true, data: { reward: window.__pointReward, deleted: request.action === 'delete', redemption: window.__pointRedemptions[0] } });
      }
      if (url.pathname === '/api/integrations/twitch/categories' && (init.method || 'GET') === 'GET') return json({ ok: true, data: { items: [{ id: '509658', name: '<img src=x onerror=alert(1)> Just Chatting' }] } });
      if (url.pathname === '/api/integrations/twitch/broadcast' && init.method === 'POST') return json({ ok: true, data: { updated: Object.keys(JSON.parse(init.body)) } });
      if (url.pathname === '/api/integrations/twitch/commercial' && init.method === 'POST') {
        window.__commercialCalls = (window.__commercialCalls || []).concat([{ body: JSON.parse(init.body), origin: init.headers?.Origin || null }]);
        if (window.__commercialUnconfirmed) return json({ ok: false, error: { code: 'TWITCH_COMMERCIAL_RESULT_UNCONFIRMED' } }, 502);
        return json({ ok: true, data: { commercial: { length: JSON.parse(init.body).length, message: 'Commercial started', retryAfter: 300 } } });
      }
      if (url.pathname === '/api/integrations/twitch/ads') {
        window.__adsCalls.push({ method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null, origin: init.headers?.Origin || null });
        if (init.method === 'POST' && window.__adsUnconfirmed) return json({ ok: false, error: { code: 'TWITCH_AD_SNOOZE_RESULT_UNCONFIRMED' } }, 502);
        if (init.method === 'POST') {
          window.__ads = { ...window.__ads, snoozeCount: 1, snoozeRefreshAt: 1700000500, nextAdAt: 1700000800 };
          return json({ ok: true, data: { snooze: { snoozeCount: 1, snoozeRefreshAt: 1700000500, nextAdAt: 1700000800 } } });
        }
        return json({ ok: true, data: { schedule: window.__ads } });
      }
      if (url.pathname === '/api/integrations/twitch/eventsub') {
        if ((init.method || 'GET') !== 'GET') { window.__eventsubWrites.push({ method: init.method, body: init.body ? JSON.parse(init.body) : null }); if(window.__eventsubUncertain)return json({ok:false,error:{code:"TWITCH_EVENTSUB_WRITE_UNCERTAIN"}},502); return json({ ok: true, data: { created: true } }); }
        window.__eventsubCalls++;
        return json({ ok: true, data: { transportScope: 'app_webhook_conduit', total: 1, totalCost: 1, blockedByOtherCallbackTypes:["stream.offline"], truncated: false, webhookConfigured: true, supportedTypes: ['stream.online','stream.offline','channel.update'], historyCorrelated:false,historyScope:'stored_site_channel_receipts',historyLimit:50,events: [{id:'private-receipt-id',type:'channel.update',occurredAt:'2026-12-05T18:00:00.000Z',receivedAt:'2026-12-05T18:00:01.000Z',event:{broadcasterId:'12345',title:'Visible channel detail',broadcasterName:'DO_NOT_RENDER_IDENTITY'}}], subscriptions: [
          { id: 'eventsub-browser-id', type: 'stream.online', version: '1', status: 'enabled', transportMethod: 'webhook', managedByThisSite: true, createdAt: '2026-12-05T18:00:00.000Z', cost: 1, batchingEnabled: false },
        ] } });
      }
      if (url.pathname === '/api/integrations/twitch/markers' && init.method === 'POST') {
        if (window.__holdMarker) await new Promise(resolve => { window.__resolveMarker = resolve; });
        return json({ ok: true, data: { marker: { id: 'marker-123', createdAt: '2026-12-04T11:00:00.000Z', positionSeconds: 321, description: JSON.parse(init.body).description || '' } } });
      }
      if (url.pathname === '/api/integrations/twitch/content-library') {
        const id=url.searchParams.get('query');
        if(url.searchParams.get('kind')==='clips' && ['FreshClip-123','ArchiveMoment-123'].includes(id))return json({ok:true,data:{items:window.__verifiedClip?[{id}]:[],nextCursor:null}});
        return json({ok:true,data:{items:[],nextCursor:null}});
      }
      if (url.pathname === '/api/integrations/twitch/clips' && init.method === 'POST') {
        window.__clipCalls++;
        if (window.__holdClip) await new Promise(resolve => { window.__resolveClip = resolve; });
        if (window.__failClip) return json({ ok: false, error: { code: 'TWITCH_CLIP_RESULT_UNCONFIRMED' } }, 502);
        return json({ ok: true, data: { clip: { id: 'FreshClip-123', url: 'https://clips.twitch.tv/FreshClip-123', editUrl: 'https://www.twitch.tv/sanci9517/clip/FreshClip-123', duration: Number(JSON.parse(init.body).duration) } } });
      }
      if (url.pathname === '/api/integrations/twitch/vod-clips' && init.method === 'POST') {
        window.__vodClipCalls = (window.__vodClipCalls || 0) + 1;
        if (window.__failVodClip) return json({ ok: false, error: { code: 'TWITCH_VOD_CLIP_RESULT_UNCONFIRMED' } }, 502);
        const request = JSON.parse(init.body);
        return json({ ok: true, data: { clip: { id: 'ArchiveMoment-123', url: 'https://www.twitch.tv/sanci9517/clip/ArchiveMoment-123', editUrl: 'https://www.twitch.tv/sanci9517/clip/ArchiveMoment-123', vodId: request.vodId, duration: request.duration, vodOffset: request.vodOffset } } });
      }
      if (url.pathname === '/api/integrations/twitch/insights' && (init.method || 'GET') === 'GET') {
        if (window.__failInsights) return json({ ok: false, error: { code: 'TWITCH_INSIGHTS_UNAVAILABLE' } }, 503);
        return json({ ok: true, data: window.__insightsPayload });
      }
      if (url.pathname.startsWith('/api/integrations/') && init.method === 'POST') return json({ ok: false, error: { code: 'PROVIDER_OFFLINE' } }, 502);
      if (url.pathname === '/api/auth/logout') return new Response(null, { status: 204 });
      return json({ ok: false, error: { code: 'NOT_FOUND' } }, 404);
    };
  `;
  page.on("dialog", async dialog => { dialogs.push(dialog.message()); if (dismissNextDialog) { dismissNextDialog = false; await dialog.dismiss(); } else await dialog.accept(); });
  const testPage = html.replace(/<link rel="stylesheet"[^>]*>/gu, "").replace("</head>",`<style>${css}</style></head>`)
    .replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u, "");
  await page.route("https://creator.example.test/**", route => route.fulfill({ status: 200, contentType: "text/html", body: testPage }));
  await page.goto("https://creator.example.test/admin/integrations");
  await page.evaluate(networkStub);
  await page.addScriptTag({path:resolve(publicRoot,"assets/admin-native-eventsub-review.js")});
  await page.addScriptTag({ path: jsPath });
  await page.getByRole("heading", { level: 1, name: "Integrációk" }).waitFor();
  const providerTabs = page.locator("#providerTabs [role=tab]");
  await page.waitForFunction(() => document.querySelectorAll("#providerTabs [role=tab]").length === 3, null, { timeout: 5000 }).catch(async cause => {
    const state = await page.evaluate(() => ({ status: document.querySelector("#overviewStatus")?.textContent, calls: window.__integrationCalls?.map(call => call.path), cards: document.querySelectorAll("#providers > *").length }));
    throw new Error(`Provider bootstrap did not render all tabs: ${JSON.stringify(state)}; ${cause.message}`);
  });
  assert.equal(await providerTabs.count(), 3, "all three providers are switchable in one integrations center");
  assert.equal(await page.locator(".twitch-module-tabs").count(),0,"connection center never mounts native Twitch tools");
  assert.equal(await page.locator(".twitch-chatters,.twitch-broadcast,.twitch-moderation,.twitch-insights").count(),0);
  assert.equal(await page.getByRole("link",{name:"Twitch Management megnyitása"}).getAttribute("href"),"/admin/twitch");
  assert.equal(await page.getByRole("link",{name:"Chatbot Studio megnyitása"}).getAttribute("href"),"/admin/chatbot");
  assert.equal(await page.evaluate(()=>window.__integrationCalls.every(c=>c.path==="/api/integrations"||c.path.endsWith("/connection"))),true,"connection page does not load native API data");
  assert.equal(await page.locator("#twitch-tab").getAttribute("aria-selected"), "true");
  assert.equal(await page.locator("#twitch-panel").isVisible(), true);
  assert.equal(await page.locator("#youtube-panel").isVisible(), false);
  await page.locator("#twitch-tab").focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.locator("#youtube-tab").getAttribute("aria-selected"), "true", "arrow keys move the selected provider tab");
  assert.equal(await page.locator("#youtube-panel").isVisible(), true);
  await page.keyboard.press("End");
  assert.equal(await page.locator("#tiktok-tab").getAttribute("aria-selected"), "true", "End moves to the final provider tab");
  await page.keyboard.press("Home");
  assert.equal(await page.locator("#twitch-tab").getAttribute("aria-selected"), "true", "Home returns to the first provider tab");
  await page.locator("#youtube-tab").click();
  assert.equal(await page.getByRole("heading", { level: 2, name: "YouTube" }).isVisible(), true);
  await page.locator("#tiktok-tab").click();
  assert.equal(await page.getByRole("heading", { level: 2, name: "TikTok" }).isVisible(), true);
  await page.locator("#twitch-tab").click();
  assert.equal(await page.locator("#youtube-panel h2").count(), 1, "the inactive provider panel remains mounted while hidden");
  assert.equal(await page.getByText("Kért OAuth-jogosultságok", { exact: true }).count(), 2);
  assert.equal(await page.locator('a[href="/api/integrations/youtube/connect"]').count(), 0, "missing credentials disable OAuth");
  assert.equal(await page.locator('a[href="/api/integrations/tiktok/connect"]').count(), 0, "uninstalled schema disables OAuth without a false connected state");
  assert.equal(await page.getByRole("link", { name: "Twitch API-jogosultságok frissítése" }).count(), 1, "one re-consent action grants all missing requested scopes without disconnecting the account");
  assert.match(await page.locator("#twitch-panel .scopes").innerText(), /3 kért Twitch-jogosultság hiányzik/u, "the Twitch overview summarizes missing scopes while each feature tab names the precise permission");
  assert.match(await page.locator("#tiktok-panel").innerText(), /Tárolásra vár/);
  assert.match(await page.locator("#youtube-panel").innerText(), /INTEGRATIONS_TOKEN_ENCRYPTION_KEY/);
  await page.getByRole("button", { name: "Kapcsolat ellenőrzése" }).click();
  await page.getByText("Twitch: Az ellenőrzés nem sikerült; a pontos ok nem igazolható. A kapcsolat ettől nem lett automatikusan leválasztva.").waitFor();
  assert.equal((await page.evaluate(() => window.__integrationCalls.find(call => call.method === "POST")?.origin)), await page.evaluate(() => location.origin));
  assert.equal(await page.locator("#twitch-panel").getByText("<img src=x onerror=alert(1)>", { exact: true }).count(), 1);
  assert.equal(await page.locator("#connection-rows").getByText("<img src=x onerror=alert(1)>", { exact: true }).count(), 1);
  assert.equal(await page.locator("#connection-rows img").count(), 0);
  assert.equal(await page.locator("#providers img").count(), 0, "a failed refresh removes prior Twitch thumbnails with the stale VOD and clip rows");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => document.querySelector("#providerTabs")?.getAttribute("aria-orientation") === "vertical");
  assert.equal(await page.locator("#providerTabs").getAttribute("aria-orientation"), "vertical", "provider navigation follows the stacked mobile tabs");
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "the provider center is usable on a phone-width viewport");
  assert.equal(await page.locator("#providerTabs").evaluate(node => node.scrollWidth <= node.clientWidth), true, "provider tabs wrap without horizontal scrolling on a phone");
  await page.waitForFunction(() => document.querySelector("#providerTabs")?.getAttribute("aria-orientation") === "vertical");
  assert.equal(await page.locator("#providerTabs").getAttribute("aria-orientation"), "vertical", "the mobile tablist exposes its stacked orientation");
  await page.locator("#twitch-tab").focus();
  await page.keyboard.press("ArrowDown");
  assert.equal(await page.locator("#youtube-tab").getAttribute("aria-selected"), "true", "mobile vertical tabs use ArrowDown and ArrowUp");
  await page.keyboard.press("ArrowUp");
  assert.equal(await page.locator("#twitch-tab").getAttribute("aria-selected"), "true");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.waitForFunction(() => document.querySelector("#providerTabs")?.getAttribute("aria-orientation") === "horizontal");
  assert.equal(await page.locator("#providerTabs").getAttribute("aria-orientation"), "horizontal", "provider navigation returns to horizontal on desktop");
  await page.goto("https://creator.example.test/admin/twitch");
  await page.evaluate(networkStub);
  await page.addScriptTag({path:resolve(publicRoot,"assets/admin-native-eventsub-review.js")});
  await page.addScriptTag({path:jsPath});
  await page.getByRole("heading",{level:1,name:"Twitch-kezelés"}).waitFor();
  await page.locator("#twitch-module-overview-tab").waitFor();
  assert.equal(await page.locator("#providerTabs").isHidden(),true);
  assert.equal(await page.getByRole("link",{name:"Kapcsolat és jogosultságok kezelése"}).getAttribute("href"),"/admin/integrations?provider=twitch");
  assert.equal(await page.getByRole("button",{name:"Kapcsolat ellenőrzése"}).count(),0);
  assert.equal(await page.getByRole("button",{name:"Leválasztás"}).count(),0);
  assert.equal(await page.locator('a[href="/api/integrations/twitch/connect"]').count(),0);
  const moduleTabs = page.locator(".twitch-module-tabs [role=tab]");
  assert.equal(await moduleTabs.count(), 11, "Twitch capabilities are organized in focused admin modules");
  assert.equal(await page.locator("#twitch-module-overview-tab").getAttribute("aria-selected"), "true");
  await page.locator("#twitch-module-moderation-tab").click();
  await page.locator('.twitch-blocked-terms').waitFor();
  await page.getByRole('heading', { level: 3, name: 'Tiltott kifejezések' }).waitFor();
  await page.locator('.blocked-term-entry').first().waitFor();
  assert.equal(await page.locator('.blocked-term-entry img').count(), 0, 'blocked phrases are rendered as text, never HTML');
  await page.getByRole('textbox', { name: 'Tiltott kifejezés' }).fill('*ab');
  await page.getByRole('button', { name: 'Kifejezés hozzáadása' }).click();
  await page.getByText(/legalább 3 másik karakter/u).waitFor();
  assert.equal(await page.evaluate(() => window.__blockedTermCalls.some(call => call.method === 'POST')), false, 'invalid Twitch wildcard terms are stopped before network submission');
  await page.getByRole('textbox', { name: 'Tiltott kifejezés' }).fill('safe phrase');
  await page.getByRole('button', { name: 'Kifejezés hozzáadása' }).click();
  await page.waitForFunction(() => window.__blockedTermCalls.some(call => call.method === 'POST'));
  assert.deepEqual(await page.evaluate(() => window.__blockedTermCalls.find(call => call.method === 'POST').body), { text: 'safe phrase', confirmed: true, expectedBroadcasterId: "12345" });
  assert.equal(await page.evaluate(() => window.__blockedTermCalls.find(call => call.method === 'POST').origin), await page.evaluate(() => location.origin));
  assert.match(dialogs.at(-1), /Twitch tiltólistájához/u);
  await page.locator('.blocked-term-entry button').click();
  await page.waitForFunction(() => window.__blockedTermCalls.some(call => call.method === 'DELETE'));
  assert.deepEqual(await page.evaluate(() => window.__blockedTermCalls.find(call => call.method === 'DELETE').body), { id: 'term-2', confirmed: true, expectedBroadcasterId: "12345" });
  await page.locator('.unban-request-entry').first().waitFor();
  assert.equal(await page.locator('.unban-request-entry img').count(), 0, 'unban request names and messages are rendered as text');
  assert.equal(await page.locator('.unban-request-entry').innerText().then(text => text.includes('<img src=x onerror=alert(1)>')), true);
  await page.getByLabel('Válasz a kérelmezőnek (nem kötelező, legfeljebb 500 karakter)').fill('Köszönöm a kérelmet.');
  await page.getByRole('button', { name: 'Kérelem jóváhagyása' }).click();
  await page.waitForFunction(() => window.__unbanRequestCalls.some(call => call.method === 'PATCH'));
  assert.deepEqual(await page.evaluate(() => window.__unbanRequestCalls.find(call => call.method === 'PATCH').body), { id: 'request-1', status: 'approved', resolutionText: 'Köszönöm a kérelmet.', confirmed: true, expectedBroadcasterId: "12345" });
  assert.match(dialogs.at(-1), /feloldási kérelmét/u);
  assert.equal(await page.evaluate(() => window.__unbanRequestCalls.find(call => call.method === 'PATCH').origin), await page.evaluate(() => location.origin));
  await page.getByLabel('Kérelmek állapota').selectOption('approved');
  await page.locator('.unban-request-entry').first().waitFor();

  await page.locator("#twitch-module-chat-tab").click();
  const extraRead = page.locator(".twitch-chat-extra-read");
  const extraWrite = page.locator(".twitch-chat-extra-write");
  await extraRead.waitFor();
  assert.equal(await page.evaluate(() => window.__extraCalls.length),0,'expanded reads are never auto-polled');
  await extraRead.getByRole("button",{name:"Lekérdezés"}).click();
  await extraRead.getByText("Nincs elérhető adat.").waitFor();
  await extraRead.locator("select").selectOption("shared-session");
  await extraRead.getByRole("button",{name:"Lekérdezés"}).click();
  await extraRead.getByText("<img src=extra onerror=alert(1)>",{exact:true}).waitFor();
  assert.equal(await extraRead.locator(".extra-twitch-results img").count(),0);
  await extraWrite.locator("select").selectOption("shoutout");
  assert.equal(await extraWrite.getByRole("button",{name:"Végrehajtás"}).isDisabled(),true,"missing shoutout grant disables the operation");
  await extraWrite.locator("select").selectOption("delete-message");
  await extraWrite.locator("input").fill("message-123");
  dismissNextDialog = true;
  await extraWrite.getByRole("button",{name:"Végrehajtás"}).click();
  assert.equal(await page.evaluate(() => window.__extraCalls.filter(c=>c.method==="POST").length),0);
  await extraWrite.getByRole("button",{name:"Végrehajtás"}).click();
  await page.waitForFunction(() => window.__extraCalls.some(c=>c.method==="POST"));
  await extraWrite.getByText(/Bizonytalan eredmény/u).waitFor();
  assert.equal(await extraWrite.getByRole("button",{name:"Végrehajtás"}).isDisabled(),true,"uncertain write cannot be repeated");
  assert.deepEqual(await page.evaluate(() => window.__extraCalls.find(c=>c.method==="POST").body),{action:"delete-message",messageId:"message-123",confirmed:true,expectedBroadcasterId:"12345"});

  assert.equal(await page.getByRole("button", { name: "Chatlista lekérése" }).count(), 1);
  assert.equal(await page.evaluate(() => window.__chattersCalls.length), 0, "chatters load only after an explicit admin action");
  await page.getByRole("button", { name: "Chatlista lekérése" }).click();
  await page.getByRole("status").filter({ hasText: "3 chathez csatlakozott felhasználót" }).waitFor();
  assert.equal(await page.locator(".chatters-entry").count(), 2);
  assert.equal(await page.locator(".chatters-entry img").count(), 0, "provider display names render as text, never HTML");
  assert.match(await page.locator(".twitch-chatters").innerText(), /nem nézőlista/iu);
  assert.equal(await page.evaluate(() => window.__chattersCalls[0]), "", "the first bounded page has no browser-controlled identity or page-size parameters");
  await page.getByRole("button", { name: "További chatfelhasználók betöltése" }).click();
  await page.getByText("Third User").waitFor();
  assert.equal(await page.locator(".chatters-entry").count(), 3);
  assert.equal(await page.evaluate(() => window.__chattersCalls[1]), "?after=next%2Fopaque%3D%3D", "opaque provider cursors are passed through URL encoding");
  await page.getByRole("button", { name: "Chatlista frissítése" }).click();
  await page.getByText("Refreshed User").waitFor();
  assert.equal(await page.locator(".chatters-entry").count(), 2, "refresh starts a new bounded page instead of appending stale rows");
  assert.equal(await page.evaluate(() => window.__chattersCalls.length), 3);
  await page.getByRole("heading", { level: 3, name: "Twitch-chatbeállítások" }).waitFor();
  await page.getByRole("status").filter({ hasText: "A beállítások a Twitch Helix API legutóbbi válaszából származnak." }).waitFor();
  assert.equal(await page.getByRole("checkbox", { name: "Csak követők" }).isChecked(), true);
  assert.equal(await page.getByRole("spinbutton", { name: "Követés szükséges ideje" }).inputValue(), "0");
  await page.getByRole("checkbox", { name: "Nem moderátorok chatkésleltetése" }).uncheck();
  assert.equal(await page.locator('select[name="nonModeratorChatDelayDuration"]').isVisible(), false);
  await page.getByRole("checkbox", { name: "Nem moderátorok chatkésleltetése" }).check();
  assert.equal(await page.locator('select[name="nonModeratorChatDelayDuration"]').isVisible(), true);
  await page.getByRole("checkbox", { name: "Csak emote-ok" }).check();
  await page.getByRole("checkbox", { name: "Csak követők" }).uncheck();
  await page.getByRole("button", { name: "Chatbeállítások mentése" }).click();
  await page.getByRole("status").filter({ hasText: "A Twitch visszaigazolta a chatbeállítások mentését." }).waitFor();
  const chatWrite = await page.evaluate(() => window.__chatSettingsWrites.at(-1));
  assert.deepEqual(chatWrite.request, { emoteMode: true, followerMode: false, subscriberMode: false, slowMode: true, slowModeWaitTime: 30, uniqueChatMode: false, nonModeratorChatDelay: true, nonModeratorChatDelayDuration: 4, confirmed:true, expectedBroadcasterId:"12345" });
  assert.equal(chatWrite.origin, "https://creator.example.test", "chat settings write uses the same-origin CSRF guard");
  const messageBox = page.getByRole("textbox", { name: "Üzenet", exact: true });
  await messageBox.fill("Szia, chat!");
  await page.getByRole("button", { name: "Üzenet elküldése" }).click();
  await page.getByRole("status").filter({ hasText: "A Twitch visszaigazolta az üzenetet." }).waitFor();
  const sentChatMessage = await page.evaluate(() => window.__chatMessageCalls.at(-1));
  assert.deepEqual(sentChatMessage.body, { message: "Szia, chat!", confirmed:true, expectedBroadcasterId:"12345" });
  assert.equal(sentChatMessage.origin, "https://creator.example.test", "chat send is same-origin");
  const pinControl = page.getByRole("checkbox", { name: "Üzenet küldése és rögzítése 20 percre" });
  await pinControl.check();
  await messageBox.fill("Szia, chat!");
  await page.getByRole("button", { name: "Üzenet elküldése" }).click();
  await page.getByRole("status").filter({ hasText: "A Twitch visszaigazolta az üzenetet és a 20 perces rögzítést." }).waitFor();
  assert.match(dialogs.at(-1), /20 percre/u);
  const pinnedChatMessage = await page.evaluate(() => window.__chatMessageCalls.at(-1));
  assert.deepEqual(pinnedChatMessage.body, { message: "Szia, chat!", pin: true, confirmed:true, expectedBroadcasterId:"12345" });
  await pinControl.check();
  await messageBox.fill("Ne rögzítsd");
  dismissNextDialog = true;
  await page.getByRole("button", { name: "Üzenet elküldése" }).click();
  assert.match(dialogs.at(-1), /20 percre/u);
  assert.equal(await page.evaluate(() => window.__chatMessageCalls.length), 2, "canceling the irreversible pin confirmation sends nothing");
  await pinControl.uncheck();
  await messageBox.fill("Ezt ne küldje újra automatikusan");
  await page.evaluate(() => { window.__chatMessageUnconfirmed = true; });
  await page.getByRole("button", { name: "Üzenet elküldése" }).click();
  await page.locator(".chat-message-status").filter({ hasText: "Ne küldd el újra automatikusan" }).waitFor();
  assert.equal(await page.evaluate(() => window.__chatMessageCalls.length), 3, "ambiguous sends are never automatically retried");
  assert.equal(await page.getByRole("button", { name: "Üzenet elküldése" }).isDisabled(), true);

  const announcement = page.getByRole("textbox", { name: "Bejelentés" });
  await announcement.fill("a".repeat(501));
  await page.getByRole("button", { name: "Kiemelt bejelentés küldése", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "legfeljebb 500 Unicode-karakteres" }).waitFor();
  assert.equal(await page.evaluate(() => window.__announcementCalls.length), 0, "oversize messages are explained and never sent");
  await announcement.fill("Öt perc múlva indulunk!");
  await page.getByRole("combobox", { name: "Bejelentés színe" }).selectOption("purple");
  await page.getByRole("button", { name: "Kiemelt bejelentés küldése", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "A Twitch elfogadta a bejelentést" }).waitFor();
  const sentAnnouncement = await page.evaluate(() => window.__announcementCalls.at(-1));
  assert.deepEqual(sentAnnouncement.body, { message: "Öt perc múlva indulunk!", color: "purple", confirmed:true, expectedBroadcasterId:"12345" });
  assert.equal(sentAnnouncement.origin, "https://creator.example.test", "announcement send is same-origin");
  assert.ok(dialogs.some(message => /nyilvánosan megjelenhet/u.test(message)), "the irreversible public announcement is explicitly confirmed");
  await announcement.fill("Kimenetele bizonytalan");
  await page.evaluate(() => { window.__announcementUnconfirmed = true; });
  await page.getByRole("button", { name: "Kiemelt bejelentés küldése", exact: true }).click();
  await page.locator(".chat-announcement-status").filter({ hasText: "Ne küldd el újra automatikusan" }).waitFor();
  assert.equal(await page.evaluate(() => window.__announcementCalls.length), 2, "ambiguous announcements are never automatically retried");
  assert.equal(await page.getByRole("button", { name: "Kiemelt bejelentés küldése", exact: true }).isDisabled(), true);

  await page.locator("#twitch-module-schedule-tab").click();
  assert.equal(new URL(page.url()).hash, "#twitch-schedule", "a module tab can be bookmarked directly");
  await page.getByRole("textbox", { name: "Menetrend adáscíme" }).fill("Függő Twitch-vázlat");
  await page.getByRole("heading", { level: 3, name: "Twitch-menetrend kezelése" }).waitFor();
  await page.getByText("Heti stream", { exact: true }).waitFor();
  await page.locator("#twitch-module-stream-tab").click();
  assert.equal(await page.getByRole("textbox", { name: "Élő adás címe" }).inputValue(), "Current title");
  await page.locator("#twitch-module-schedule-tab").click();
  assert.equal(await page.getByRole("textbox", { name: "Menetrend adáscíme" }).inputValue(), "Függő Twitch-vázlat");
  await page.getByText("Heti stream", { exact: true }).waitFor();
  await page.locator("#twitch-module-community-tab").click();
  await page.getByRole("heading", { level: 3, name: "Twitch-csatornapont-jutalmak és beváltások" }).waitFor();
  assert.match(await page.locator("#twitch-module-community-panel").innerText(), /A saját SANCI hűségpontok és jutalombolt/u, "first-party points are distinguished from Twitch native Channel Points");
  await page.getByText("Hydrate", { exact: true }).waitFor();
  const rewardRow = page.locator(".points-reward").filter({ hasText: "Hydrate" });
  await rewardRow.getByRole("button", { name: "Beváltások megtekintése" }).click();
  await page.getByText("ViewerOne", { exact: true }).waitFor();
  assert.equal(await page.locator(".points-redemption img").count(), 0, "viewer-provided text is never interpreted as HTML");
  await rewardRow.getByRole("button", { name: "Jutalom szerkesztése" }).click();
  await page.getByRole("textbox", { name: "Jutalom neve" }).fill("Hidratálás");
  await page.getByRole("spinbutton", { name: "Jutalom csatornapont-költsége" }).fill("1500");
  await page.getByRole("button", { name: "Jutalom mentése" }).click();
  await page.getByText("Hidratálás", { exact: true }).waitFor();
  const rewardUpdate = await page.evaluate(() => window.__pointWrites.at(-1));
  assert.equal(rewardUpdate.request.action, "update");
  assert.equal(rewardUpdate.request.confirmed,true);assert.equal(rewardUpdate.request.expectedBroadcasterId,"12345");
  assert.equal(rewardUpdate.request.settings.title, "Hidratálás");
  assert.equal(rewardUpdate.request.settings.cost, 1500);
  assert.equal(rewardUpdate.origin, "https://creator.example.test");
  await page.locator(".points-redemption").getByRole("button", { name: "Beváltás teljesítése" }).click();
  assert.match(dialogs.at(-1), /Teljesítettnek jelölöd/u);
  const redemptionWrite = await page.evaluate(() => window.__pointWrites.at(-1));
  assert.deepEqual(redemptionWrite.request, { action: "redemption-status", rewardId: "1a2b3c4d-1234-5678-9abc-123456789abc", redemptionId: "987654321", status: "FULFILLED", confirm: true, confirmed:true, expectedBroadcasterId:"12345" });
  assert.equal(redemptionWrite.origin, "https://creator.example.test");
  await page.getByRole("textbox", { name: "Jutalom neve" }).fill("Közösségi ötlet");
  await page.getByRole("spinbutton", { name: "Jutalom csatornapont-költsége" }).fill("2000");
  await page.getByRole("button", { name: "Jutalom létrehozása" }).click();
  await page.getByText("Közösségi ötlet", { exact: true }).waitFor();
  const rewardCreate = await page.evaluate(() => window.__pointWrites.at(-1));
  assert.equal(rewardCreate.request.action, "create");
  assert.equal(rewardCreate.request.confirmed,true);assert.equal(rewardCreate.request.expectedBroadcasterId,"12345");
  assert.equal(rewardCreate.request.settings.title, "Közösségi ötlet");
  assert.equal(rewardCreate.request.settings.cost, 2000);
  await page.evaluate(() => { window.__pointRewards = Array.from({ length: 50 }, (_, index) => ({ ...window.__pointReward, id: `reward-${index}`, title: `Reward ${index}` })); });
  await page.getByRole("button", { name: "Twitch-jutalmak frissítése" }).click();
  await page.getByText(/elérte az 50 jutalmas API-korlát/u).waitFor();
  assert.equal(await page.getByRole("button", { name: "Jutalom létrehozása" }).isDisabled(), true, "the UI observes Twitch's 50-reward limit while still allowing edits");
  assert.equal(await page.getByRole("button", { name: "Jutalom mentése" }).count(), 0);
  await page.locator(".points-reward").filter({ hasText: "Reward 0" }).getByRole("button", { name: "Jutalom szerkesztése" }).click();
  assert.equal(await page.getByRole("button", { name: "Jutalom mentése" }).isDisabled(), false, "app-owned rewards remain editable at the channel limit");
  await page.locator("#twitch-module-interactions-tab").click();
  await page.getByText("Melyik legyen?", { exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Szavazás indítása a Twitchen" }).isDisabled(), true, "a creator cannot start a second poll while Twitch reports one active");
  await page.getByRole("heading", { level: 3, name: "Twitch-előrejelzések" }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Előrejelzés indítása a Twitchen" }).isDisabled(), true, "a creator cannot start a second prediction while Twitch reports one active");
  await page.getByRole("button", { name: "Fogadások lezárása" }).click();
  assert.match(dialogs.at(-1), /Lezárod a fogadásokat/u);
  assert.deepEqual(await page.evaluate(() => window.__predictionWrites.at(-1)), { request: { action: "end", id: "d6676d5c-e302-42d2-bfc4-100fb48f0656", status: "LOCKED", confirmed:true, expectedBroadcasterId:"12345" }, origin: "https://creator.example.test" });
  await page.getByRole("button", { name: "Igen nyertesként kijelölése" }).click();
  assert.deepEqual(await page.evaluate(() => window.__predictionWrites.at(-1).request), { action: "end", id: "d6676d5c-e302-42d2-bfc4-100fb48f0656", status: "RESOLVED", winningOutcomeId: "021e9234-5893-49b4-982e-cfe9a0aaddd9", confirmed:true, expectedBroadcasterId:"12345" });
  await page.locator(".prediction-entry").getByText("Eredmény kihirdetve", { exact: true }).waitFor();
  assert.match(await page.locator(".prediction-entry").innerText(), /Eredmény kihirdetve/u);
  await page.getByRole("textbox", { name: "Twitch-előrejelzés kérdése" }).fill("Sikerül ez a teszt?");
  await page.getByRole("textbox", { name: "Twitch-előrejelzés kimenete 1" }).fill("Igen");
  await page.getByRole("textbox", { name: "Twitch-előrejelzés kimenete 2" }).fill("Nem");
  await page.getByRole("spinbutton", { name: "Twitch-előrejelzés időtartama másodpercben" }).fill("120");
  await page.getByRole("button", { name: "Előrejelzés indítása a Twitchen" }).click();
  assert.deepEqual(await page.evaluate(() => window.__predictionWrites.at(-1)), { request: { action: "create", title: "Sikerül ez a teszt?", outcomes: [{ title: "Igen" }, { title: "Nem" }], window: 120, confirmed:true, expectedBroadcasterId:"12345" }, origin: "https://creator.example.test" });
  await page.getByText("Sikerül ez a teszt?", { exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Előrejelzés indítása a Twitchen" }).isDisabled(), true);
  await page.getByRole("button", { name: "Előrejelzés megszakítása és visszatérítés" }).click();
  assert.match(dialogs.at(-1), /visszatéríti/u);
  assert.deepEqual(await page.evaluate(() => window.__predictionWrites.at(-1).request), { action: "end", id: "a49c13d7-05ea-4af4-8e44-11a1b76a8c91", status: "CANCELED", confirmed:true, expectedBroadcasterId:"12345" });
  await page.getByRole("button", { name: "Lezárás és eredmény megjelenítése" }).click();
  assert.deepEqual(dialogs.at(-1), "Lezárod ezt a Twitch-szavazást és megjeleníted az eredményt a chatben?");
  assert.deepEqual(await page.evaluate(() => window.__pollWrites.at(-1)), { request: { action: "end", id: "ed961efd-8a3f-4cf5-a9d0-e616c590cd2a", status: "TERMINATED", confirmed:true, expectedBroadcasterId:"12345" }, origin: "https://creator.example.test" });
  await page.getByRole("button", { name: "Szavazás indítása a Twitchen" }).and(page.locator("button:enabled")).waitFor();
  assert.equal(await page.getByRole("button", { name: "Szavazás indítása a Twitchen" }).isDisabled(), false);
  await page.getByRole("textbox", { name: "Twitch-szavazás kérdése" }).fill("Indítsunk egy új kört?");
  await page.getByRole("textbox", { name: "Twitch-szavazási válasz 1" }).fill("Igen");
  await page.getByRole("textbox", { name: "Twitch-szavazási válasz 2" }).fill("Nem");
  await page.getByRole("spinbutton", { name: "Twitch-szavazás időtartama másodpercben" }).fill("600");
  await page.getByRole("checkbox", { name: "Csatornapontos extra szavazás engedélyezése" }).check();
  await page.getByRole("spinbutton", { name: "Többletszavazat csatornapontköltsége" }).fill("500");
  await page.getByRole("button", { name: "Szavazás indítása a Twitchen" }).click();
  assert.deepEqual(await page.evaluate(() => window.__pollWrites.at(-1)), { request: { action: "create", title: "Indítsunk egy új kört?", choices: [{ title: "Igen" }, { title: "Nem" }], duration: 600, channelPointsVotingEnabled: true, channelPointsPerVote: 500, confirmed:true, expectedBroadcasterId:"12345" }, origin: "https://creator.example.test" });
  await page.getByText("Indítsunk egy új kört?", { exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Szavazás indítása a Twitchen" }).isDisabled(), true);
  await page.evaluate(() => { window.__failPollWrite = true; });
  await page.getByRole("button", { name: "Lezárás és archiválás" }).click();
  await page.locator(".poll-status").filter({ hasText: /nem igazolható/u }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Twitch-szavazások frissítése" }).isDisabled(), false);
  const pollWriteCount = await page.evaluate(() => window.__pollWrites.length);
  assert.equal(pollWriteCount, 3, "an ambiguous poll mutation is sent once and never retried automatically");
  assert.match(await page.locator(".poll-status").innerText(), /nem igazolható/u);
  await page.getByRole("button", { name: "Twitch-szavazások frissítése" }).click();
  await page.getByText(/Twitch-szavazás betöltve/u).waitFor();
  await page.locator("#twitch-module-schedule-tab").click();
  await page.getByRole("button", { name: "További Twitch-menetrend betöltése" }).waitFor();
  await page.getByText(/teljes heti ismétlődő sorozatra hat/u).waitFor();
  const futureTime = await page.evaluate(() => { const date = new Date(Date.now() + 48 * 60 * 60 * 1000); return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); });
  await page.getByRole("textbox", { name: "Menetrend kezdési időpontja" }).fill(futureTime);
  await page.getByRole("textbox", { name: "Menetrend adáscíme" }).fill("Következő stream");
  await page.getByRole("searchbox", { name: "Menetrend kategóriakeresés" }).fill("Just Chatting");
  await page.getByRole("button", { name: "Twitch-kategóriák keresése" }).click();
  const scheduleCategory = page.getByRole("combobox", { name: "Menetrend kategóriatalálatok" });
  await scheduleCategory.locator('option[value="509658"]').waitFor({ state: "attached" });
  await scheduleCategory.selectOption("509658");
  assert.equal(await page.getByRole("textbox", { name: "Menetrend Twitch-kategória azonosítója" }).inputValue(), "509658");
  await page.getByRole("button", { name: "Menetrend elem létrehozása" }).click();
  await page.getByText("A menetrend elemet elküldtük a Twitchnek.").waitFor();
  const createdSchedule = await page.evaluate(() => window.__scheduleWrites.find(item => item.method === "POST"));
  assert.equal(createdSchedule.origin, "https://creator.example.test");
  assert.deepEqual({ ...createdSchedule.request, startAt: "future" }, { startAt: "future", timezone: await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Budapest"), duration: 120, isRecurring: false, title: "Következő stream", categoryId: "509658", confirmed:true, expectedBroadcasterId:"12345" });
  assert.doesNotMatch(JSON.stringify(createdSchedule), /broadcasterId|broadcaster_id|accessToken/u);
  await page.getByRole("textbox", { name: "Menetrend adáscímének módosítása" }).first().fill("Heti stream frissítve");
  await page.getByRole("textbox", { name: "Menetrend Twitch-kategóriájának módosítása" }).first().fill("12345");
  await page.getByRole("button", { name: "Menetrend elem mentése" }).first().click();
  assert.ok(dialogs.some(message => /teljes heti ismétlődő sorozatra hat/u.test(message)), "editing a recurring Twitch segment requires acknowledgement");
  const schedulePatch = await page.evaluate(() => window.__scheduleWrites.find(item => item.method === "PATCH"));
  assert.equal(schedulePatch.request.categoryId, "12345", "the Admin can edit the scheduled category without broadening the Twitch scope");
  // The recurring PATCH refresh replaces all row inputs. Wait for the new
  // snapshot and enabled controls before filling the one-off edit, so the
  // input is not discarded by that in-flight refresh.
  await page.getByText("Heti stream frissítve", { exact: true }).waitFor();
  const oneOffRow = page.locator("article.schedule-segment").filter({ hasText: "Egyedi adás" });
  const oneOffSave = oneOffRow.getByRole("button", { name: "Menetrend elem mentése" });
  await oneOffSave.and(page.locator("button:enabled")).waitFor();
  const oneOffInput = oneOffRow.getByRole("textbox", { name: "Menetrend új kezdési időpontja" });
  const newTime = await page.evaluate(current => { const date = new Date(Math.max(Date.now() + 72 * 60 * 60 * 1000, new Date(current).getTime() + 24 * 60 * 60 * 1000)); return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }, await oneOffInput.inputValue());
  await oneOffInput.fill(newTime);
  assert.equal(await oneOffInput.inputValue(), newTime);
  await oneOffSave.click();
  const reschedule = await page.evaluate(() => window.__scheduleWrites.filter(item => item.method === "PATCH").at(-1));
  assert.equal(reschedule.request.segmentId, "once-456");
  assert.equal(reschedule.request.startAt, await page.evaluate(value => new Date(value).toISOString(), newTime));
  assert.ok(reschedule.request.timezone, "the one-off reschedule sends the browser's IANA timezone");
  await page.getByRole("button", { name: "Következő heti alkalom lemondása" }).first().click();
  const cancel = await page.evaluate(() => window.__scheduleWrites.filter(item => item.method === "PATCH").at(-1));
  assert.deepEqual(cancel.request, { segmentId: "weekly-123", isCanceled: true, confirmNextOccurrenceCancellation: true, confirmed:true, expectedBroadcasterId:"12345" });
  assert.ok(dialogs.some(message => /következő esedékes alkalmat mondja le/u.test(message)), "the UI explains Twitch's recurring-occurrence behavior before cancellation");
  await page.getByText("A Twitch-menetrend alkalmat lemondtuk.", { exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Következő heti alkalom lemondása" }).first().isDisabled(), true,
    "a canceled schedule occurrence stays unavailable after the mutation refreshes the button states");
  await page.getByRole("button", { name: "További Twitch-menetrend betöltése" }).click();
  await page.getByText("Következő heti adás", { exact: true }).waitFor();
  const nextPageCall = await page.evaluate(() => window.__integrationCalls.find(call => call.path === "/api/integrations/twitch/schedule" && call.query.includes("cursor=")));
  assert.match(nextPageCall.query, /cursor=opaque-page-token/u);
  await page.getByRole("button", { name: "Menetrend elem törlése" }).first().click();
  assert.ok(dialogs.some(message => /teljes heti ismétlődő sorozatot törli/u.test(message)), "deleting a recurring Twitch segment explains whole-series deletion");
  const deleteSchedule = await page.evaluate(() => window.__scheduleWrites.find(item => item.method === "DELETE"));
  assert.deepEqual(deleteSchedule.request, { segmentId: "weekly-123", confirmSeriesDeletion: true, confirmed:true, expectedBroadcasterId:"12345" });
  await page.getByRole("button", { name: "Távollét beállítása" }).click();
  await page.getByText(/Távollét aktív/u).waitFor();
  await page.getByRole("button", { name: "Távollét törlése" }).click();
  const vacationWrites = await page.evaluate(() => window.__scheduleWrites.filter(item => item.method === "VACATION"));
  assert.equal(vacationWrites.length, 2);
  assert.equal(vacationWrites[0].request.enabled, true);
  assert.deepEqual(vacationWrites[1].request, { enabled: false, confirmed:true, expectedBroadcasterId:"12345" });
  await page.evaluate(() => { window.__failScheduleWrite = true; });
  await page.getByRole("button", { name: "Menetrend elem létrehozása" }).click();
  await page.getByText(/Nem ismételjük meg automatikusan/u).waitFor();
  assert.equal(await page.getByRole("button", { name: "Menetrend elem létrehozása" }).isDisabled(), true,
    "an unconfirmed schedule mutation stays locked until a safe GET refresh");
  await page.getByRole("button", { name: "Twitch-menetrend frissítése" }).click();
  await page.getByText("A Twitch-menetrend betöltve.").waitFor();
  assert.equal(await page.getByRole("button", { name: "Menetrend elem létrehozása" }).isDisabled(), false);
  await page.locator("#twitch-module-stream-tab").click();
  await page.getByRole("textbox", { name: "Élő adás címe" }).fill("   ");
  await page.getByRole("button", { name: "Cím mentése" }).click();
  await page.getByText("A Twitch nem enged üres adáscímet. Adj meg legalább egy látható karaktert.").waitFor();
  assert.equal(await page.evaluate(() => window.__integrationCalls.filter(call => call.path === "/api/integrations/twitch/broadcast" && call.method === "POST").length), 0, "blank titles never reach the provider route");
  await page.getByRole("textbox", { name: "Élő adás címe" }).fill("Current title");
  await page.getByRole("button", { name: "Cím mentése" }).click();
  await page.getByText("A Twitch elfogadta az adáscím frissítését.").waitFor();
  await page.getByRole("searchbox", { name: "Twitch-kategória keresése" }).fill("Just Chatting");
  await page.getByRole("button", { name: "Keresés", exact: true }).click();
  const category = page.getByRole("combobox", { name: "Twitch-kategória kiválasztása" });
  await category.locator('option[value="509658"]').waitFor({ state: "attached" });
  assert.equal(await category.locator('option[value="509658"]').textContent(), "<img src=x onerror=alert(1)> Just Chatting");
  await category.selectOption("509658");
  await page.getByRole("button", { name: "Kategória mentése" }).click();
  await page.getByText("A Twitch-kategória frissítve.").waitFor();
  await category.selectOption("0");
  await page.getByRole("button", { name: "Kategória mentése" }).click();
  await page.getByText("A Twitch-kategória eltávolítva.").waitFor();
  const tagWritesBeforeInvalid = await page.evaluate(() => window.__integrationCalls.filter(call => call.path === "/api/integrations/twitch/broadcast" && call.method === "POST").length);
  await page.getByRole("textbox", { name: "Twitch streamcímkék" }).fill("Bad Tag");
  await page.getByRole("button", { name: "Streamcímkék mentése" }).click();
  await page.getByText(/Szóköz és írásjel nélkül/u).waitFor();
  assert.equal(await page.evaluate(() => window.__integrationCalls.filter(call => call.path === "/api/integrations/twitch/broadcast" && call.method === "POST").length), tagWritesBeforeInvalid, "invalid client input is rejected before fetch");
  await page.getByRole("textbox", { name: "Twitch streamcímkék" }).fill("Gaming, Árvíztűrő");
  await page.getByRole("button", { name: "Streamcímkék mentése" }).click();
  await page.getByText("A Twitch streamcímkéi frissültek.").waitFor();
  await page.getByRole("textbox", { name: "Twitch streamcímkék" }).fill("");
  await page.getByRole("button", { name: "Streamcímkék mentése" }).click();
  assert.equal(dialogs.at(-1), "Eltávolítod az összes saját Twitch streamcímkét? (Twitch ID: 12345)");
  await page.getByText("A Twitch streamcímkéi eltávolítva.").waitFor();
  const broadcastWrites = await page.evaluate(() => window.__integrationCalls.filter(call => call.path === "/api/integrations/twitch/broadcast" && call.method === "POST"));
  assert.deepEqual(broadcastWrites.map(call => JSON.parse(call.body)), [{ title: "Current title" }, { categoryId: "509658" }, { categoryId: "0" }, { tags: ["Gaming", "Árvíztűrő"] }, { tags: [] }].map(body=>({...body,confirmed:true,expectedBroadcasterId:"12345"})));
  assert.match(await page.getByText(/Csak élő adás közben/u).textContent(), /VOD-mentés/u);
  await page.getByRole("textbox", { name: "Streamjelölő leírása" }).fill("  Highlight  ");
  await page.evaluate(() => {
    window.__holdMarker = true;
    const button = [...document.querySelectorAll("button")].find(item => item.textContent === "Streamjelölő létrehozása");
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  const markerWrites = await page.evaluate(() => window.__integrationCalls.filter(call => call.path === "/api/integrations/twitch/markers" && call.method === "POST"));
  assert.equal(markerWrites.length, 1, "a pending marker operation cannot be double-submitted");
  assert.deepEqual(JSON.parse(markerWrites[0].body), { description: "  Highlight  ", confirmed:true, expectedBroadcasterId:"12345" });
  assert.equal(markerWrites[0].origin, "https://creator.example.test");
  await page.evaluate(() => { window.__holdMarker = false; window.__resolveMarker(); });
  await page.getByText("A Twitch streamjelölő létrejött az adás 05:21 időpontjánál.").waitFor();
  assert.equal(await page.getByRole("button", { name: "Streamjelölő létrehozása" }).isEnabled(), true);
  const commercialButton = page.getByRole("button", { name: "Hirdetés indítása" });
  const commercialConfirm = page.getByRole("checkbox", { name: "Megerősítem a Twitch-hirdetés indítását" });
  assert.equal(await commercialButton.isDisabled(), true, "no live advertisement can be started before its explicit confirmation");
  assert.equal(await page.evaluate(() => window.__commercialCalls?.length || 0), 0);
  await page.getByRole("combobox", { name: "Twitch-hirdetés hossza másodpercben" }).selectOption("60");
  await commercialConfirm.check();
  await commercialButton.click();
  await page.getByText(/A Twitch elfogadta a 60 másodperces hirdetésindítási kérést.*Nem feltétlenül minden néző kap hirdetést/u).waitFor();
  const firstCommercial = await page.evaluate(() => window.__commercialCalls[0]);
  assert.deepEqual(firstCommercial.body, { length: 60, confirmed: true, expectedBroadcasterId:"12345" });
  assert.equal(firstCommercial.origin, "https://creator.example.test");
  await page.evaluate(() => { window.__commercialUnconfirmed = true; });
  await commercialConfirm.check();
  await commercialButton.click();
  await page.getByText(/A hirdetésindítás eredménye nem igazolható/u).waitFor();
  assert.equal(await commercialButton.isDisabled(), true, "the non-idempotent ad action locks after an ambiguous result rather than allowing a blind repeat");
  assert.equal(await page.evaluate(() => window.__commercialCalls.length), 2);
  const adSnoozeButton = page.getByRole("button", { name: "Következő reklám halasztása 5 perccel" });
  const adSnoozeConfirm = page.getByRole("checkbox", { name: "Megerősítem a következő Twitch-reklám ötperces halasztását" });
  await page.getByText("Reklámütemezés és halasztás").waitFor();
  await page.getByText("Elérhető halasztások").waitFor();
  assert.equal(await adSnoozeButton.isDisabled(), true, "ad snooze requires explicit confirmation");
  assert.equal(await page.evaluate(() => window.__adsCalls.filter(call => call.method === "POST").length), 0);
  await adSnoozeConfirm.check();
  assert.equal(await adSnoozeButton.isEnabled(), true);
  await adSnoozeButton.click();
  await page.getByText("A Twitch visszaigazolta a következő reklám halasztását.").waitFor();
  const adSnoozeCall = await page.evaluate(() => window.__adsCalls.find(call => call.method === "POST"));
  assert.deepEqual(adSnoozeCall.body, { confirmed: true, expectedBroadcasterId:"12345" });
  assert.equal(adSnoozeCall.origin, "https://creator.example.test");
  await page.evaluate(() => { window.__adsUnconfirmed = true; });
  await adSnoozeConfirm.check();
  await adSnoozeButton.click();
  await page.getByText(/A halasztás válasza bizonytalan/u).waitFor();
  await page.getByRole("button", { name: "Reklámütemezés frissítése" }).click();
  await page.getByText(/A halasztás válasza bizonytalan/u).waitFor();
  assert.equal(await adSnoozeButton.isDisabled(), true, "a refresh does not unlock a retry unless Twitch confirms changed schedule state");
  assert.equal(await page.evaluate(() => window.__adsCalls.filter(call => call.method === "POST").length), 2);
  await page.locator("#twitch-module-content-tab").click();
  await page.getByRole("textbox", { name: "Új élő Twitch-klip címe" }).fill("  Kiemelt pillanat  ");
  await page.getByRole("spinbutton", { name: "Klip hossza másodpercben", exact: true }).fill("45.5");
  await page.evaluate(() => {
    window.__holdClip = true;
    const button = [...document.querySelectorAll("button")].find(item => item.textContent === "Élő klip készítése");
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await page.waitForFunction(() => window.__resolveClip);
  const clipWrites = await page.evaluate(() => window.__integrationCalls.filter(call => call.path === "/api/integrations/twitch/clips" && call.method === "POST"));
  assert.equal(clipWrites.length, 1, "the live clip control cannot submit the same pending action twice");
  assert.deepEqual(JSON.parse(clipWrites[0].body), { duration: 45.5, title: "Kiemelt pillanat", confirmed:true, expectedBroadcasterId:"12345" });
  assert.equal(clipWrites[0].origin, "https://creator.example.test");
  assert.equal(dialogs.filter(message => message.includes("Klipkérést küldesz" )).length, 1, "clip creation is an explicit confirmation");
  await page.evaluate(() => { window.__holdClip = false; window.__resolveClip(); });
  await page.getByRole("link", { name: "Klip megnyitása és véglegesítése" }).waitFor();
  assert.equal(await page.locator(".clip-result a").getAttribute("href"), "https://www.twitch.tv/sanci9517/clip/FreshClip-123");
  assert.equal(await page.locator(".clip-result a").getAttribute("rel"), "noopener noreferrer");
  assert.equal(await page.evaluate(()=>window.__integrationCalls.filter(c=>c.path==="/api/integrations/twitch/content-library").length),0,"clip reconciliation never polls automatically");
  const verifyClip=page.locator(".clip-composer").filter({has:page.getByRole("button",{name:"Élő klip készítése"})}).getByRole("button",{name:"Klip elkészültének ellenőrzése"});
  await verifyClip.click();
  await page.getByText(/A klip még nem szerepel a Twitch listájában/u).waitFor();
  await page.evaluate(()=>{window.__verifiedClip=true;});
  await verifyClip.click();
  await page.getByText("A klip létezését a Twitch adatlistája igazolta.").waitFor();
  assert.equal(await page.evaluate(()=>window.__clipCalls),1,"reconciliation performs read only");

  assert.equal(await page.getByRole("combobox", { name: "Archív adás kiválasztása kliphez" }).locator("option").count(), 1);
  assert.equal(await page.getByRole("spinbutton", { name: "VOD-klip végpontja másodpercben" }).inputValue(), "3720");
  await page.getByRole("textbox", { name: "Új VOD-klip címe" }).fill("VOD highlight");
  await page.getByRole("button", { name: "Klip készítése ebből a VOD-ból" }).click();
  await page.getByRole("link", { name: "VOD-klip megnyitása Twitch-en" }).waitFor();
  const vodClipWrites = await page.evaluate(() => window.__integrationCalls.filter(call => call.path === "/api/integrations/twitch/vod-clips" && call.method === "POST"));
  assert.equal(vodClipWrites.length, 1);
  assert.deepEqual(JSON.parse(vodClipWrites[0].body), { vodId: "123456789", title: "VOD highlight", duration: 30, vodOffset: 3720, confirmed:true, expectedBroadcasterId:"12345" });
  assert.equal(vodClipWrites[0].origin, "https://creator.example.test");
  assert.equal(await page.locator(".clip-result a").filter({ hasText: "VOD-klip" }).getAttribute("href"), "https://www.twitch.tv/sanci9517/clip/ArchiveMoment-123");
  assert.equal(dialogs.filter(message => message.includes("Klipkérést küldesz a kiválasztott archív adásból")).length, 1,
    "VOD clip creation requires a clear one-time confirmation");
  await page.evaluate(() => { window.__failVodClip = true; });
  await page.getByRole("textbox", { name: "Új VOD-klip címe" }).fill("Ismeretlen eredmény");
  await page.getByRole("button", { name: "Klip készítése ebből a VOD-ból" }).click();
  await page.getByText(/VOD-klipkérés eredménye nem igazolható/u).waitFor();
  assert.equal(await page.getByRole("button", { name: "Klip készítése ebből a VOD-ból" }).isDisabled(), true,
    "an unconfirmed VOD clip request is locked rather than duplicated");
  assert.equal(await page.evaluate(() => window.__vodClipCalls), 2);
  await page.evaluate(() => { window.__failClip = true; });
  await page.getByRole("textbox", { name: "Új élő Twitch-klip címe" }).fill("Második pillanat");
  await page.getByRole("button", { name: "Élő klip készítése" }).click();
  await page.getByText(/A Twitch klipkérésének eredménye nem igazolható/u).waitFor();
  assert.equal(await page.getByRole("button", { name: "Élő klip készítése" }).isDisabled(), true,
    "an unconfirmed async Twitch write is locked until the admin reloads and verifies Twitch instead of retrying blindly");
  assert.equal(await page.evaluate(() => window.__clipCalls), 2);
  const vodTitles = page.locator(".twitch-insights .insights-videos").nth(0).locator(".insight-video strong");
  const clipTitles = page.locator(".twitch-insights .insights-videos").nth(1).locator(".insight-video strong");
  await vodTitles.waitFor();
  assert.match(await page.locator(".twitch-insights .insights-summary dd").first().textContent(), /<svg onload=alert\(1\)> élő cím/);
  assert.equal(await vodTitles.textContent(), "<img src=x onerror=alert(1)> VOD");
  await page.getByRole("heading", { level: 4, name: "Legnézettebb Twitch-klippek" }).waitFor();
  assert.equal(await clipTitles.textContent(), "<img src=x onerror=alert(1)> klip");
  assert.equal(await page.locator('a[href="https://clips.twitch.tv/PopularClip-123"]').getAttribute("rel"), "noopener noreferrer");
  assert.doesNotMatch(await page.locator(".twitch-insights").innerText(), /Private Clip Maker/u);
  assert.match(await page.locator("#providers").innerText(), /1234 néző a lekérdezéskor/);
  assert.match(await page.locator("#providers").innerText(), /Külön Twitch-engedély szükséges/);
  assert.match(await page.locator(".twitch-insights .insights-status").innerText(), /Twitch API.*lekérdezve/u);
  assert.equal(await page.locator(".twitch-insights a[href='/admin/integrations?provider=twitch&permission=insights#twitch-permission-title']").isVisible(), false);
  assert.equal(await page.getByRole("heading", { level: 4, name: "Aktív Twitch-célok" }).count(), 1);
  assert.match(await page.locator(".twitch-insights .insights-goals").innerText(), /channel:read:goals/u,
    "the UI explains that Creator Goals need the provider-granted read scope");
  await page.evaluate(() => {
    window.__insightsPayload.goals = { status: "available", items: [{ id: "goal-123", type: "follower", description: "<img src=x onerror=alert(1)> cél", currentAmount: 12, targetAmount: 50, createdAt: "2026-12-03T09:00:00.000Z" }] };
    window.__insightsPayload.diagnostics.metrics.goals = "available";
  });
  await page.locator("#twitch-module-content-tab").click();
  await page.getByRole("button", { name: "Statisztika frissítése" }).click();
  assert.equal(await page.locator(".insights-goals .insight-goal strong").textContent(), "<img src=x onerror=alert(1)> cél");
  assert.equal(await page.locator(".insights-goals img").count(), 0, "goal descriptions are text, never parsed as markup");
  assert.equal(await page.locator(".insights-goals progress").getAttribute("max"), "50");
  assert.equal(await page.locator(".insights-goals progress").getAttribute("value"), "12");
  assert.match(await page.locator(".insights-goals progress").getAttribute("aria-label"), /12 \/ 50/u);
  assert.equal(await page.locator(".twitch-insights .insight-video").count(), 2,
    "manual refresh replaces existing VOD and clip rows instead of appending duplicate clips");
  await page.evaluate(() => {
    window.__insightsPayload.goals = { status: "permission_required", items: [] };
    window.__insightsPayload.diagnostics.metrics.goals = "permission_required";
  });
  assert.equal(await page.locator(".twitch-insights .insight-metric dt").allTextContents().then(labels => labels.includes("Feliratkozók")), true,
    "the admin insight panel exposes an explicit subscription total row even while the provider scope is pending");
  assert.equal(await page.locator("#providers img").count(), 2, "only the current fixed Twitch CDN thumbnails are rendered as images");
  assert.equal(await page.locator("#providers img").first().getAttribute("src"), "https://static-cdn.jtvnw.net/thumb-320x180.jpg");
  assert.equal(await page.locator("#providers img").nth(1).getAttribute("src"), "https://clips-media-assets2.twitch.tv/clip-thumb-480x272.jpg");
  assert.equal(await page.evaluate(() => window.__integrationCalls.find(call => call.path === "/api/integrations/twitch/insights")?.query), "",
    "initial insight rendering uses the normal cache-friendly read");
  assert.equal(await page.locator("#providers svg").count(), 0, "provider text is never interpreted as markup");
  assert.equal(await page.locator('a[href="https://www.twitch.tv/videos/123456789"]').getAttribute("rel"), "noopener noreferrer");
  await page.evaluate(() => {
    window.__insightsPayload.diagnostics = { ...window.__insightsPayload.diagnostics, status: "partial", appAuth: "unavailable", appAuthFailureDetail: "network_error", publicDataTokenSource: "connected_account" };
  });
  await page.getByRole("button", { name: "Statisztika frissítése" }).click();
  await page.getByText("Az élő adat, a VOD-ok és a klipek lekéréséhez a Twitch Helix API-t próbáltuk használni a csatlakoztatott Twitch-fiók tokenjével; ez nem jelenti azt, hogy az adatok lekérése sikerült.").waitFor();
  assert.match(await page.locator(".twitch-insights").innerText(), /1234 néző/u, "usable public metrics remain visible during app OAuth transport failure");
  assert.match(await page.locator(".twitch-insights .insights-status").innerText(), /részben sikerült/u);

  await page.evaluate(() => { window.__insightsPayload = {
    freshness: "unavailable", observedAt: null,
    diagnostics: { status: "failed", attemptedAt: "2026-12-04T04:00:00.000Z", appAuth: "unavailable", appAuthFailureDetail: "network_error", publicDataTokenSource: "connected_account", providerFailureDetails: { live: "network_error", videos: "network_error", clips: "network_error", followers: "network_error", subscriptions: "network_error", goals: "network_error" }, metrics: { live: "unavailable", videos: "unavailable", clips: "unavailable", followers: "unavailable", subscriptions: "unavailable", goals: "unavailable" } },
    live: { status: "unavailable" }, videos: { status: "unavailable", items: [] }, clips: { status: "unavailable", items: [] },
    followers: { status: "unavailable", total: null }, subscriptions: { status: "unavailable", total: null }, goals: { status: "unavailable", items: [] }
  }; });
  await page.getByRole("button", { name: "Statisztika frissítése" }).click();
  await page.getByText("Élő adat: A Worker hálózati hibával nem érte el a Twitch Helix API-t.").waitFor();
  assert.match(await page.locator(".twitch-insights .insights-status").innerText(), /Twitch Helix API-t próbáltuk használni/u,
    "diagnostics state that the user token was attempted, not that upstream metrics were successfully read");
  assert.doesNotMatch(await page.locator(".twitch-insights .insights-status").innerText(), /tokenjével olvastuk/u);

  for (const [detail, message] of [
    ["network_dns", "A Worker DNS/névfeloldási hibát kapott a Twitch kiszolgálónevéhez."],
    ["network_route", "A Worker hálózati útvonala a Twitch szolgáltatásához nem érhető el."],
    ["network_refused", "A Twitch kiszolgáló elutasította a Worker kapcsolatát."],
    ["network_reset", "A Twitch felé tartó Worker kapcsolat megszakadt."],
    ["network_tls", "A Worker nem tudott biztonságos TLS-kapcsolatot létrehozni a Twitch szolgáltatásával."],
    ["network_timeout", "A Worker 4 másodpercen belül nem kapott választ a Twitch Helix API-tól."]
  ]) {
    await page.evaluate(detail => {
      const metrics = { live: "unavailable", videos: "unavailable", clips: "unavailable", followers: "unavailable", subscriptions: "unavailable", goals: "unavailable" };
      window.__insightsPayload = {
        freshness: "unavailable", observedAt: null,
        diagnostics: { status: "failed", attemptedAt: "2026-12-04T04:03:00.000Z", appAuth: "unavailable", appAuthFailureDetail: detail, publicDataTokenSource: "connected_account",
          providerFailureDetails: Object.fromEntries(Object.keys(metrics).map(name => [name, detail])), metrics },
        live: { status: "unavailable" }, videos: { status: "unavailable", items: [] }, clips: { status: "unavailable", items: [] },
        followers: { status: "unavailable", total: null }, subscriptions: { status: "unavailable", total: null }, goals: { status: "unavailable", items: [] }
      };
    }, detail);
    await page.getByRole("button", { name: "Statisztika frissítése" }).click();
    await page.getByText(message).waitFor();
    assert.doesNotMatch(await page.locator(".twitch-insights .insights-status").innerText(), /private-token|ECONN|EAI_|ERR_TLS|UND_ERR/u,
      "transport details are allowlisted human-readable categories, never raw runtime error text");
  }

  await page.evaluate(() => { window.__insightsPayload = {
    freshness: "unavailable", observedAt: null,
    diagnostics: { status: "failed", attemptedAt: "2026-12-04T04:01:00.000Z", appAuth: "unavailable", appAuthFailureDetail: "network_error", publicDataTokenSource: "connected_account", providerFailureDetails: { live: "http_401" }, metrics: { live: "authorization_failed", videos: "empty", clips: "empty", followers: "permission_required", subscriptions: "permission_required", goals: "permission_required" } },
    live: { status: "authorization_failed" }, videos: { status: "empty", items: [] }, clips: { status: "empty", items: [] },
    followers: { status: "permission_required", total: null }, subscriptions: { status: "permission_required", total: null }, goals: { status: "permission_required", items: [] }
  }; });
  await page.getByRole("button", { name: "Statisztika frissítése" }).click();
  await page.getByText("Élő adat: A Twitch Helix API HTTP 401 választ adott.").waitFor();
  assert.equal(await page.locator(".twitch-insights a[href='/admin/integrations?provider=twitch&permission=insights#twitch-permission-title']").innerText(), "Twitch-kapcsolat újraengedélyezése",
    "a public Helix 401 restores an actionable reconnect link even when follower scopes are not granted");

  await page.evaluate(() => { window.__insightsPayload = {
    freshness: "unavailable", observedAt: null,
    diagnostics: { status: "failed", attemptedAt: "2026-12-04T04:02:00.000Z", appAuth: "unavailable", appAuthFailureDetail: "network_error", publicDataTokenSource: "app", providerFailureDetails: { live: "app_token_refresh_failed" }, metrics: { live: "unavailable", videos: "empty", clips: "empty", followers: "permission_required", subscriptions: "permission_required", goals: "permission_required" } },
    live: { status: "unavailable" }, videos: { status: "empty", items: [] }, clips: { status: "empty", items: [] },
    followers: { status: "permission_required", total: null }, subscriptions: { status: "permission_required", total: null }, goals: { status: "permission_required", items: [] }
  }; });
  await page.getByRole("button", { name: "Statisztika frissítése" }).click();
  await page.getByText("Élő adat: A Worker hálózati hibával nem érte el a Twitch OAuth-végpontot.").waitFor();
  const retryMessage = await page.locator(".twitch-insights .insights-status").innerText();
  assert.match(retryMessage, /Twitch OAuth-végpontot/u, "a failed app-token renewal is attributed to OAuth");
  assert.doesNotMatch(retryMessage, /Twitch Helix API-tól/u, "an OAuth renewal outage is not misattributed to the Helix transport");

  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

  await page.evaluate(() => {
    window.__insightsPayload.subscriptions = { status: "access_denied", total: null };
    window.__insightsPayload.goals = { status: "permission_required", items: [] };
    window.__insightsPayload.diagnostics = { status: "partial", attemptedAt: "2026-12-03T04:00:00.000Z", appAuth: "ready", appAuthFailureDetail: null, metrics: { live: "not_listed", videos: "empty", clips: "empty", followers: "available", subscriptions: "access_denied", goals: "permission_required" } };
  });
  await page.getByRole("button", { name: "Statisztika frissítése" }).click();
  assert.equal(await page.evaluate(() => window.__integrationCalls.filter(call => call.path === "/api/integrations/twitch/insights").at(-1)?.query), "?refresh=1",
    "the explicit refresh button requests a fresh Twitch snapshot");
  await page.locator(".twitch-insights .insight-metric dd", { hasText: /A Twitch megtagadta az adat-hozzáférést \(403\)/u }).waitFor();
  assert.equal(await page.locator(".twitch-insights a[href='/admin/integrations?provider=twitch&permission=insights#twitch-permission-title']").innerText(), "Twitch-kapcsolat újraengedélyezése",
    "an expired or denied user token gives the admin a direct re-consent action");
  assert.doesNotMatch(await page.locator(".twitch-insights").innerText(), /provider-private-detail|user-token-secret|app-token/u);

  await page.evaluate(() => { window.__insightsPayload = {
    freshness: "unavailable", observedAt: null,
    diagnostics: { status: "failed", attemptedAt: "2026-12-03T05:00:00.000Z", appAuth: "unavailable", appAuthFailureDetail: "http_302", metrics: { live: "unavailable", videos: "unavailable", clips: "unavailable", followers: "user_token_unavailable", subscriptions: "user_token_unavailable", goals: "user_token_unavailable" } },
    live: { status: "unavailable" }, videos: { status: "unavailable", items: [] }, clips: { status: "unavailable", items: [] },
    followers: { status: "user_token_unavailable", total: null }, subscriptions: { status: "user_token_unavailable", total: null }, goals: { status: "user_token_unavailable", items: [] }
  }; });
  await page.getByRole("button", { name: "Statisztika frissítése" }).click();
  await page.getByText(/A Twitch OAuth HTTP 302 választ adott/u).waitFor();
  assert.match(await page.locator(".twitch-insights .insights-status").innerText(), /A Twitch-adatok lekérése nem sikerült \(2026/u);
  assert.doesNotMatch(await page.locator(".twitch-insights").innerText(), /route-secret|fixture-secret|app-token|user-token-secret|provider-private-detail/u,
    "only safe status categories are shown; no OAuth secret or upstream body is exposed");

  await page.evaluate(() => { window.__failInsights = true; });
  await page.getByRole("button", { name: "Statisztika frissítése" }).click();
  await page.getByText("A Twitch-adatkérés nem sikerült.").waitFor();
  assert.equal(await page.locator(".twitch-insights .insight-video").count(), 0, "a failed refresh clears old VOD and clip rows instead of presenting stale rows as new data");

  await page.goto("https://creator.example.test/admin/twitch?test=moderation#twitch-moderation");
  await page.evaluate(networkStub);
  await page.addScriptTag({path:resolve(publicRoot,"assets/admin-native-eventsub-review.js")});
  await page.addScriptTag({ path: jsPath });
  await page.getByRole("heading", { level: 1, name: "Twitch-kezelés" }).waitFor();
  assert.equal(await page.locator("#providerTabs").isHidden(), true, "the dedicated Twitch destination hides unrelated provider navigation");
  assert.equal(await page.locator(".setup").isHidden(), true, "the Twitch module does not repeat the multi-provider credential directory");
  assert.equal(await page.locator("#providers [role=tab]").count(), 11, "the dedicated route provides all Twitch module tabs");
  assert.equal(await page.locator("#twitch-module-moderation-tab").getAttribute("aria-selected"), "true", "a deep link opens the requested module");
  await page.locator(".twitch-moderation-controls").waitFor();
  await page.getByLabel("AutoMod szint (0–4)").selectOption("3");
  await page.getByRole("button", { name: "AutoMod beállítások mentése" }).click();
  await page.waitForFunction(() => window.__moderationControlCalls.some(call => call.request.action === "automod-settings"));
  assert.deepEqual(await page.evaluate(() => window.__moderationControlCalls.find(call => call.request.action === "automod-settings").request.settings), { overallLevel: 3 });
  assert.equal(await page.evaluate(() => window.__moderationControlCalls.at(-1).origin), await page.evaluate(() => location.origin));
  await page.getByLabel("AutoMod beállítási mód").selectOption("custom");
  await page.getByLabel("AutoMod: Agresszió").selectOption("4");
  await page.getByRole("button", { name: "AutoMod beállítások mentése" }).click();
  await page.waitForFunction(() => window.__moderationControlCalls.filter(call => call.request.action === "automod-settings").length === 2);
  assert.deepEqual(await page.evaluate(() => window.__moderationControlCalls.filter(call => call.request.action === "automod-settings")[1].request.settings), { categories: { aggression: 4, bullying: 2, disability: 2, misogyny: 2, race_ethnicity_or_religion: 2, sex_based_terms: 2, sexuality_sex_or_gender: 2, swearing: 1 } }, "custom AutoMod updates send every category because Twitch resets omitted categories");
  await page.getByRole("button", { name: "Shield Mode aktiválása" }).click();
  await page.waitForFunction(() => window.__moderationControlCalls.some(call => call.request.action === "shield-mode"));
  assert.equal(dialogs.at(-1), "Bekapcsolod a Shield Mode-ot a Twitch-csatornán?");
  assert.deepEqual(await page.evaluate(() => window.__moderationControlCalls.find(call => call.request.action === "shield-mode").request), { action: "shield-mode", active: true, confirmed: true, expectedBroadcasterId: "12345" });
  await page.locator('[aria-label="Twitch-felhasználó figyelmeztetése"] input').fill("9009");
  await page.getByLabel("Indok (kötelező, legfeljebb 500 karakter)").fill("moderation rule");
  await page.getByRole("button", { name: "Figyelmeztetés küldése", exact: true }).click();
  await page.waitForFunction(() => window.__moderationControlCalls.some(call => call.request.action === "warn"));
  assert.match(dialogs.at(-1), /felülírhat egy korábbi figyelmeztetést/u);
  assert.deepEqual(await page.evaluate(() => window.__moderationControlCalls.find(call => call.request.action === "warn").request), { action: "warn", warning: { userId: "9009", reason: "moderation rule" }, confirmed: true, expectedBroadcasterId: "12345" });
  await page.getByRole("button", { name: "Tiltáslista frissítése" }).click();
  await page.locator(".moderation-entry").first().waitFor();
  assert.equal(await page.locator(".moderation-entry img").count(), 0, "provider usernames render as text, never HTML");
  const banUserId = page.locator(".twitch-moderation").getByLabel("Twitch felhasználóazonosító");
  await banUserId.fill("9002");
  await page.locator(".twitch-moderation").getByLabel("Művelet").selectOption("ban");
  await page.getByLabel("Indok (opcionális, legfeljebb 500 karakter)").fill("moderation rule");
  await page.getByRole("button", { name: "Tiltás alkalmazása" }).click();
  await page.waitForFunction(() => window.__moderationCalls.some(call => call.method === "POST"));
  assert.equal(dialogs.at(-1), "Biztosan alkalmazod a(z) végleges chattiltás műveletet a 9002 Twitch-felhasználóra?");
  assert.deepEqual(await page.evaluate(() => window.__moderationCalls.find(call => call.method === "POST").body), { action: "ban", ban: { userId: "9002", duration: null, reason: "moderation rule" }, confirmed: true, expectedBroadcasterId: "12345" });
  await page.locator(".twitch-moderation").getByLabel("Művelet").selectOption("timeout");
  assert.equal(await page.getByLabel("Timeout hossza másodpercben (1–1 209 600)").isEnabled(), true, "selecting timeout enables its required duration field");
  await page.getByLabel("Timeout hossza másodpercben (1–1 209 600)").fill("300");
  await page.getByRole("button", { name: "Tiltás alkalmazása" }).click();
  await page.waitForFunction(() => window.__moderationCalls.filter(call => call.method === "POST").length === 2);
  assert.equal(dialogs.at(-1), "Biztosan alkalmazod a(z) 300 másodperces timeout műveletet a 9002 Twitch-felhasználóra?");
  assert.deepEqual(await page.evaluate(() => window.__moderationCalls.filter(call => call.method === "POST")[1].body), { action: "ban", ban: { userId: "9002", duration: 300, reason: "moderation rule" }, confirmed: true, expectedBroadcasterId: "12345" });
  await page.locator(".twitch-moderation .moderation-entry button").click();
  await page.waitForFunction(() => window.__moderationCalls.filter(call => call.method === "POST").length === 3);
  assert.equal(dialogs.at(-1), "Feloldod @viewer_one Twitch-chattiltását vagy timeoutját?");
  assert.deepEqual(await page.evaluate(() => window.__moderationCalls.filter(call => call.method === "POST")[2].body), { action: "unban", userId: "9001", confirmed: true, expectedBroadcasterId: "12345" });
  await page.locator(".twitch-moderation .moderation-entry button:enabled").waitFor();
  await page.evaluate(()=>{window.__moderationAccessChanged=true;});
  await page.locator(".twitch-moderation .moderation-entry button").click();
  await page.waitForFunction(()=>document.querySelector(".moderation-status")?.textContent.includes("A művelet eredménye nem igazolható"));
  assert.equal(await page.locator(".twitch-moderation .moderation-entry").count(),0,"post-effect access loss clears previous channel rows");
  assert.equal(await page.getByRole("button",{name:"Tiltás alkalmazása"}).isDisabled(),true);
  assert.equal(await page.getByRole("button",{name:"Tiltáslista frissítése"}).isDisabled(),true);
  const fencedCounts=await page.evaluate(()=>window.__moderationCalls.length);
  await page.getByRole("button",{name:"Tiltáslista frissítése"}).evaluate(b=>b.dispatchEvent(new MouseEvent("click",{bubbles:true})));
  assert.equal(await page.evaluate(()=>window.__moderationCalls.length),fencedCounts,"old card cannot refresh or re-enable writes after access drift");
  await page.locator(".twitch-channel-roles").getByRole("button", { name: "Lista frissítése" }).click();
  await page.getByText("Moderator User", { exact: true }).waitFor();
  await page.getByLabel("Twitch felhasználóazonosító moderátorhoz").fill("7002");
  const moderatorReadCount=await page.evaluate(()=>window.__channelRoleCalls.filter(call=>call.method==="GET"&&call.query.includes("kind=moderators")).length);
  await page.getByRole("button", { name: "Moderátor hozzáadása" }).click();
  await page.waitForFunction(() => window.__channelRoleCalls.some(call => call.method === "POST"));
  await page.waitForFunction(count=>window.__channelRoleCalls.filter(call=>call.method==="GET"&&call.query.includes("kind=moderators")).length>count,moderatorReadCount);
  await page.getByText("Moderator User", { exact: true }).waitFor();
  await page.waitForFunction(()=>{const list=document.querySelector(".channel-roles-list");return list?.querySelectorAll(".moderation-entry button:enabled").length===1;});
  assert.equal(dialogs.at(-1), "Biztosan hozzáadod a 7002 Twitch-felhasználót moderátornak? Ez a változás azonnal érvénybe lép a csatornán.");
  assert.deepEqual(await page.evaluate(() => window.__channelRoleCalls.find(call => call.method === "POST").body), { kind: "moderators", userId: "7002", confirmed: true, expectedBroadcasterId: "12345" });
  assert.equal(await page.locator(".channel-roles-list .moderation-entry button").count(), 1, "the broadcaster can remove a listed moderator with its manage scope");
  await page.locator(".channel-roles-list .moderation-entry button").click();
  await page.waitForFunction(() => window.__channelRoleCalls.some(call => call.method === "DELETE"));
  assert.match(dialogs.at(-1), /Eltávolítod @role_user Twitch moderátori jogosultságát/u);
  assert.deepEqual(await page.evaluate(() => window.__channelRoleCalls.find(call => call.method === "DELETE").body), { kind: "moderators", userId: "7001", confirmed: true, expectedBroadcasterId: "12345" });
  await page.getByLabel("Lista", { exact: true }).selectOption("vips");
  await page.getByText("VIP User", { exact: true }).waitFor();
  assert.equal(await page.locator(".channel-roles-list img").count(), 0, "moderator and VIP names render as text rather than HTML");
  await page.getByLabel("Twitch felhasználóazonosító VIP-hez").fill("7003");
  const vipReadCount=await page.evaluate(()=>window.__channelRoleCalls.filter(call=>call.method==="GET"&&call.query.includes("kind=vips")).length);
  await page.getByRole("button", { name: "VIP hozzáadása" }).click();
  await page.waitForFunction(() => window.__channelRoleCalls.filter(call => call.method === "POST").length === 2);
  await page.waitForFunction(count=>window.__channelRoleCalls.filter(call=>call.method==="GET"&&call.query.includes("kind=vips")).length>count,vipReadCount);
  await page.getByText("VIP User", { exact: true }).waitFor();
  await page.waitForFunction(()=>{const list=document.querySelector(".channel-roles-list");return list?.querySelectorAll(".moderation-entry button:enabled").length===1;});
  assert.deepEqual(await page.evaluate(() => window.__channelRoleCalls.filter(call => call.method === "POST")[1].body), { kind: "vips", userId: "7003", confirmed: true, expectedBroadcasterId: "12345" });
  assert.equal(await page.locator(".channel-roles-list .moderation-entry button").count(), 1, "VIP removal is shown only when the VIP manage scope is granted");
  await page.locator(".channel-roles-list .moderation-entry button").click();
  await page.waitForFunction(() => window.__channelRoleCalls.filter(call => call.method === "DELETE").length === 2);
  assert.deepEqual(await page.evaluate(() => window.__channelRoleCalls.filter(call => call.method === "DELETE")[1].body), { kind: "vips", userId: "7001", confirmed: true, expectedBroadcasterId: "12345" });
  assert.equal(await page.evaluate(() => window.__channelRoleCalls.some(call => call.query.includes("kind=moderators")) && window.__channelRoleCalls.some(call => call.query.includes("kind=vips"))), true);
  await page.locator('.twitch-blocked-terms').waitFor();
  await page.locator('.blocked-term-entry').first().waitFor();
  assert.equal(await page.locator('.blocked-term-entry img').count(), 0, 'blocked phrases are rendered as text, never HTML');
  await page.getByRole('textbox', { name: 'Tiltott kifejezés' }).fill('safe phrase');
  await page.getByRole('button', { name: 'Kifejezés hozzáadása' }).click();
  await page.waitForFunction(() => window.__blockedTermCalls.some(call => call.method === 'POST'));
  assert.deepEqual(await page.evaluate(() => window.__blockedTermCalls.find(call => call.method === 'POST').body), { text: 'safe phrase', confirmed: true, expectedBroadcasterId: "12345" });
  assert.equal(await page.evaluate(() => window.__blockedTermCalls.find(call => call.method === 'POST').origin), await page.evaluate(() => location.origin));
  assert.match(dialogs.at(-1), /Twitch tiltólistájához/u);
  await page.locator('.blocked-term-entry button').click();
  await page.waitForFunction(() => window.__blockedTermCalls.some(call => call.method === 'DELETE'));
  assert.deepEqual(await page.evaluate(() => window.__blockedTermCalls.find(call => call.method === 'DELETE').body), { id: 'term-2', confirmed: true, expectedBroadcasterId: "12345" });
  await page.locator('.unban-request-entry').first().waitFor();
  assert.equal(await page.locator('.unban-request-entry img').count(), 0, 'unban request names and messages are rendered as text');
  assert.equal(await page.locator('.unban-request-entry').innerText().then(text => text.includes('<img src=x onerror=alert(1)>')), true);
  await page.getByRole('button', { name: 'Kérelem jóváhagyása' }).click();
  await page.waitForFunction(() => window.__unbanRequestCalls.some(call => call.method === 'PATCH'));
  assert.deepEqual(await page.evaluate(() => window.__unbanRequestCalls.find(call => call.method === 'PATCH').body), { id: 'request-1', status: 'approved', resolutionText: '', confirmed: true, expectedBroadcasterId: "12345" });
  assert.match(dialogs.at(-1), /feloldási kérelmét/u);
  assert.equal(await page.evaluate(() => window.__unbanRequestCalls.find(call => call.method === 'PATCH').origin), await page.evaluate(() => location.origin));
  await page.getByLabel('Kérelmek állapota').selectOption('approved');
  await page.locator('.unban-request-entry').first().waitFor();

  await page.locator("#twitch-module-chat-tab").click();
  await page.getByText(/chatlista nem bizonyít nézést vagy nézési időt/u).waitFor();
  assert.match(await page.locator("#twitch-module-chat-panel").innerText(), /A kézi Twitch-műveletek és a külön botfiók automatizációi külön jogosultságokat használnak/u, "unfinished EventSub and bot automation are not presented as implemented");
  await page.locator("#twitch-module-events-tab").click();
  await page.getByText("stream.online", { exact: true }).waitFor();
  assert.equal(await page.locator(".native-eventsub-review .native-eventsub-results").first().locator("article").count(), 1, "the Twitch EventSub review inventory displays only its own subscription status");
  const eventReview=page.locator(".native-eventsub-review"),eventSearch=eventReview.getByRole("searchbox",{name:"Keresés a látható EventSub leltárban és előzményben"}),reviewRows=eventReview.locator(".native-eventsub-results article");
  assert.equal(await reviewRows.count(),2,"the read-only reviewer shows one own subscription and one stored history receipt");
  await eventSearch.fill("visible channel detail");assert.equal(await reviewRows.count(),1,"the local search finds a detail already shown in the own history projection");
  await eventSearch.fill("DO_NOT_RENDER_IDENTITY");assert.equal(await reviewRows.count(),0,"the local search cannot reveal an identity field omitted from the projection");
  await eventSearch.fill("private-receipt-id");assert.equal(await reviewRows.count(),0,"the local search does not expose the hidden receipt identifier");
  await eventSearch.fill("stream.online");assert.equal(await reviewRows.count(),1,"the local search composes with the subscription projection");
  assert.equal(await page.evaluate(()=>window.__eventsubCalls),1,"review search is local and does not refresh or mutate Twitch");
  await eventSearch.fill("");
  assert.match(await page.locator("#twitch-module-events-panel").innerText(), /stream\.offline másik végponthoz tartozik/u, "subscriptions owned by a different callback are identified");
  const foreignEventSubAction = page.getByRole("button", { name: "stream.offline webhook másik végponthoz tartozik" });
  assert.equal(await foreignEventSubAction.isDisabled(), true, "a webhook pointing elsewhere cannot be stopped or duplicated from this site");
  assert.equal(await page.evaluate(() => window.__eventsubCalls), 1, "EventSub status is fetched once and not polled");
  const eventSubRefresh = page.locator(".eventsub-refresh");
  assert.equal(await eventSubRefresh.isDisabled(), true, "the refresh button enforces its cooldown after a provider request");
  await eventSubRefresh.evaluate(button => button.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  assert.equal(await page.evaluate(() => window.__eventsubCalls), 1, "even a synthetic click cannot bypass the EventSub request cooldown");
  await page.getByRole("button", { name: "channel.update webhook bekapcsolása" }).click();
  const eventSubConfirm=page.locator(".eventsub-confirmation");
  assert.match(await eventSubConfirm.innerText(), /Bekapcsolod a channel\.update Twitch-webhook előfizetést/u, "EventSub subscribe is explicitly previewed");
  assert.equal(await page.evaluate(()=>window.__eventsubWrites.length),0,"preview sends no provider mutation");
  await eventSubConfirm.getByRole("button",{name:"channel.update webhook – bekapcsolása megerősítése"}).click();
  await page.waitForFunction(() => window.__eventsubWrites.length === 1);
  assert.deepEqual(await page.evaluate(() => window.__eventsubWrites[0]), { method: "POST", body: { type: "channel.update", confirmed: true, expectedBroadcasterId:"12345" } });
  await page.getByRole("button", { name: "stream.online webhook leállítása" }).click();
  assert.match(await eventSubConfirm.innerText(), /Leállítod a stream\.online Twitch-webhook előfizetést/u, "EventSub unsubscribe is explicitly previewed");
  assert.equal(await page.evaluate(()=>window.__eventsubWrites.length),1);
  await eventSubConfirm.getByRole("button",{name:"stream.online webhook – leállítása megerősítése"}).click();
  await page.waitForFunction(() => window.__eventsubWrites.length === 2);
  assert.deepEqual(await page.evaluate(() => window.__eventsubWrites[1]), { method: "DELETE", body: { id: "eventsub-browser-id", confirmed: true, expectedBroadcasterId:"12345" } });
  await page.waitForFunction(() => window.__eventsubCalls === 3);
  assert.equal(await page.evaluate(() => window.__eventsubCalls), 3, "successful EventSub changes refresh subscription and recent-event state");
  await page.evaluate(()=>{window.__eventsubUncertain=true;});
  await page.getByRole("button",{name:"channel.update webhook bekapcsolása"}).click();
  await eventSubConfirm.getByRole("button",{name:"channel.update webhook – bekapcsolása megerősítése"}).click();
  await page.getByText(/A Twitch webhook-művelet eredménye bizonytalan/u).waitFor();
  assert.equal(await page.locator(".eventsub-controls button:disabled").count(),3,"uncertain EventSub mutation fences subsequent writes");
  await page.getByRole("button",{name:"channel.update webhook bekapcsolása"}).evaluate(b=>b.dispatchEvent(new MouseEvent("click",{bubbles:true})));
  assert.equal(await page.evaluate(()=>window.__eventsubWrites.length),3,"uncertain writes are never retried, even by synthetic click");
  assert.equal(await foreignEventSubAction.isDisabled(), true, "a completed action cannot re-enable a foreign-callback control");
  assert.equal(await page.locator(".eventsub-entry img").count(), 0, "provider-controlled subscription fields render as text");
  await page.locator("#twitch-module-stream-tab").click();
  await page.locator("#twitch-module-chat-tab").click();
  await page.goBack();
  await page.waitForFunction(() => document.querySelector("#twitch-module-stream-tab")?.getAttribute("aria-selected") === "true");
  await page.goForward();
  await page.waitForFunction(() => document.querySelector("#twitch-module-chat-tab")?.getAttribute("aria-selected") === "true");
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "the Twitch tab strip remains within a mobile viewport");
  await page.locator("#twitch-tool-search").fill("Játéktér");
  await page.locator(".stream-search-results button").first().click();
  assert.equal(await page.locator("a.stream-quick[href='/admin/community']").filter({visible:true}).count()>0,true);
  await page.locator("#twitch-tool-search").fill("");
  await page.locator("#twitch-module-content-tab").click();
  const extensions=page.locator(".twitch-discovery select");
  assert.equal(await extensions.locator("option[value='released-extension']").count(),1);
  assert.equal(await extensions.locator("option[value='extension-live-channels']").count(),1);
  await page.locator("#twitch-module-moderation-tab").click();
  const review=page.locator(".twitch-automod-review");
  assert.equal(await page.evaluate(()=>window.__integrationCalls.filter(x=>x.path.endsWith("/automod-review")).length),0,"private review is not auto-fetched");
  await review.getByRole("button",{name:"AutoMod állapot és függő üzenetek"}).click();
  await review.getByText("<img src=x onerror=alert(1)>",{exact:true}).waitFor();assert.equal(await review.locator("img").count(),0);
  dismissNextDialog=true;await review.getByRole("button",{name:"Engedélyezés",exact:true}).click();assert.equal(await page.evaluate(()=>window.__reviewDecision),undefined);
  await review.getByRole("button",{name:"Engedélyezés",exact:true}).click();await page.waitForFunction(()=>window.__reviewDecision);
  assert.deepEqual(await page.evaluate(()=>window.__reviewDecision),{action:"decide",reviewId:"c3dddddd-dddd-4ddd-8ddd-dddddddddddd",decision:"ALLOW",confirmed:true,expectedBroadcasterId:"12345"});
  await review.getByText("Nincs megjeleníthető visszatartott üzenet.",{exact:true}).waitFor();
  await page.evaluate(()=>{window.__reviewSource="777";window.__reviewDecision=null;});
  await review.getByRole("button",{name:"AutoMod állapot és függő üzenetek"}).click();
  await review.getByText(/kapcsolt Twitch-fiók megváltozott/u).waitFor();
  assert.equal(await review.getByText("<img src=x onerror=alert(1)>",{exact:true}).count(),0);
  assert.equal(await review.getByRole("button",{name:"Engedélyezés",exact:true}).count(),0);
  assert.equal(await review.getByRole("button",{name:"AutoMod állapot és függő üzenetek"}).isDisabled(),true);



});

test("first-site native EventSub recovery is explicit, exact-ID, mobile-safe and never replays provider mutations", async t => {
  const html = await readFile(resolve(publicRoot,"admin-integrations.html"),"utf8");
  const css = await readFile(resolve(publicRoot,"admin-integrations.css"),"utf8")+"\n"+await readFile(resolve(publicRoot,"admin-stream-workspace.css"),"utf8");
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.clock.install({time:new Date()});
  const dialogs=[];
  page.on("dialog",async dialog=>{dialogs.push(dialog.message());await dialog.dismiss();});
  const fixture=html.replace(/<link rel="stylesheet"[^>]*>/gu,"").replace("</head>",`<style>${css}</style></head>`).replace(/<script[^>]*><\/script>/gu,"");
  await page.route("https://creator.example.test/**",r=>r.fulfill({status:200,contentType:"text/html",body:fixture}));
  await page.goto("https://creator.example.test/admin/twitch");
  await page.evaluate(()=>{
    window.__native={online:"new",offline:"pending",writes:[],reads:0,offlineFailure:true,invalid:false,roleChanged:false};
    const sub=(type,id)=>({id,type,version:"1",status:"enabled",transportMethod:"webhook",managedByThisSite:true,createdAt:"2026-12-05T18:00:00.000Z",cost:1,batchingEnabled:false});
    window.fetch=async (input,init={})=>{
      const path=new URL(typeof input==="string"?input:input.url,location.origin).pathname;
      const json=(data,status=200)=>new Response(JSON.stringify(status===200?{ok:true,data}:{ok:false,error:{code:data}}),{status,headers:{"Content-Type":"application/json"}});
      const s=window.__native;
      if(path==="/api/integrations")return json({schemaReady:true,providers:[{provider:"twitch",configured:true,requestedScopes:[],connection:{connected:true,status:"connected",account:{id:"12345",name:"Creator A"},scopes:[],accessTokenExpiresAt:new Date(Date.now()+3600000).toISOString()}}]});
      if(path==="/api/integrations/twitch/eventsub"){
        if((init.method||"GET")==="GET"){
          s.reads++;
          const subscriptions=s.online==="ready"?[sub("stream.online","new-proof-id")]:[];
          const online=s.online==="new"?{type:"stream.online",action:"create"}:s.online==="challenge"?{type:"stream.online",action:"recover_create",subscriptionId:"new-proof-id"}:{type:"stream.online",action:"delete",subscriptionId:"new-proof-id"};
          const offline=s.offline==="pending"?{type:"stream.offline",action:"reconcile_delete",subscriptionId:"pending-delete-id"}:{type:"stream.offline",action:"blocked"};
          return json({transportScope:"app_webhook_conduit",total:subscriptions.length,totalCost:subscriptions.length,blockedByOtherCallbackTypes:[],truncated:false,webhookConfigured:true,
            supportedTypes:["stream.online","stream.offline","channel.update"],historyCorrelated:true,historyScope:"stored_correlated_current_grant_receipts",historyLimit:50,events:[],subscriptions,
            correlationActions:s.invalid?[online,offline,{type:"channel.update",action:"recover_create",subscriptionId:"<img src=x onerror=alert(1)>"}]:[online,offline,{type:"channel.update",action:"blocked"}]});
        }
        const body=JSON.parse(init.body);s.writes.push({method:init.method,body});
        if(s.roleChanged)return json("TWITCH_EVENTSUB_CONNECTION_CHANGED",409);
        if(body.recoverCorrelation===true){s.online="ready";return json({recovered:true,subscription:sub("stream.online","new-proof-id"),providerWrite:false});}
        if(body.reconcileDeletion===true){
          if(s.offlineFailure)return json("TWITCH_EVENTSUB_CORRELATION_BLOCKED",409);
          s.offline="deleted";return json({reconciled:true,subscriptionId:"pending-delete-id",providerWrite:false});
        }
        if(body.type==="stream.online"){s.online="challenge";return json("TWITCH_EVENTSUB_WRITE_UNCERTAIN",502);}
        return json("UNEXPECTED_WRITE",400);
      }
      return json("NOT_FOUND",404);
    };
  });
  await page.addScriptTag({path:resolve(publicRoot,"assets/admin-native-eventsub-review.js")});
  await page.addScriptTag({path:resolve(publicRoot,"admin-integrations.js")});
  await page.locator("#twitch-module-events-tab").click();
  const panel=page.locator(".twitch-eventsub");
  const create=panel.getByRole("button",{name:"stream.online webhook bekapcsolása"});
  const recover=panel.getByRole("button",{name:"stream.online webhook létrehozás ellenőrzése"});
  const reconcile=panel.getByRole("button",{name:"stream.offline webhook törlés ellenőrzése"});
  const reload=panel.getByRole("button",{name:/^EventSub-állapot frissítése/u});
  await create.waitFor();
  assert.equal(await reconcile.isEnabled(),true);
  assert.equal(await panel.getByRole("button",{name:"channel.update webhook zárolva"}).isDisabled(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal(await panel.locator(".eventsub-controls").evaluate(node=>node.scrollWidth<=node.clientWidth),true);
  const confirmation=panel.locator(".eventsub-confirmation");
  const confirmButton=confirmation.locator("button.primary");
  await create.click();
  assert.match(await confirmation.innerText(),/Csatorna: Creator A \(Twitch ID: 12345\)/u);
  assert.equal(await page.evaluate(()=>window.__native.writes.length),0);
  assert.equal(await reconcile.isDisabled(),true,"another event cannot replace the exact pending action");
  await page.clock.fastForward(61000);
  assert.equal(await confirmation.isHidden(),true);
  await confirmButton.evaluate(b=>b.dispatchEvent(new MouseEvent("click",{bubbles:true})));
  assert.equal(await page.evaluate(()=>window.__native.writes.length),0,"expired confirmation cannot send");
  assert.equal(await create.isDisabled(),true,"expired snapshot cannot re-open a write preview");
  await reload.click();await create.waitFor();await page.waitForFunction(()=>!document.querySelector('.eventsub-controls button').disabled);
  await create.click();
  await page.locator("#twitch-module-stream-tab").click();
  await page.locator("#twitch-module-events-tab").click();
  assert.equal(await confirmation.isHidden(),true,"leaving the module cancels the preview");
  assert.equal(await create.isDisabled(),true,"closed private read snapshot must be refreshed");
  await page.clock.fastForward(16000);await reload.click();await page.waitForFunction(()=>!document.querySelector('.eventsub-controls button').disabled);
  await create.click();
  await page.clock.fastForward(16000);await reload.click();
  assert.equal(await confirmation.isHidden(),true,"refresh invalidates previous preview");
  await create.click();
  await confirmButton.click();
  await panel.getByText(/A Twitch webhook-művelet eredménye bizonytalan/u).waitFor();
  assert.equal(await reconcile.isDisabled(),true,"an uncertain write requires a fresh projection, even for existing recovery");
  await reconcile.evaluate(b=>b.dispatchEvent(new MouseEvent("click",{bubbles:true})));
  assert.equal(await page.evaluate(()=>window.__native.writes.length),1);
  await page.clock.fastForward(16000);await reload.click();await recover.waitFor();
  assert.equal(await recover.isEnabled(),true);assert.equal(await reconcile.isEnabled(),true);
  await recover.click();
  assert.equal(await page.evaluate(()=>window.__native.writes.length),1);
  assert.match(await confirmation.innerText(),/Pontos előfizetés: new-proof-id.*nem hozunk létre új webhookot/u);
  await confirmation.getByRole("button",{name:"Mégse"}).click();
  assert.equal(await page.evaluate(()=>window.__native.writes.length),1);
  await recover.click();await confirmButton.click();
  await panel.getByText(/A helyi webhook-kapcsolatot a pontos Twitch-azonosító igazolta/u).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.__native.writes[1]),{method:"POST",body:{type:"stream.online",confirmed:true,expectedBroadcasterId:"12345",expectedSubscriptionId:"new-proof-id",recoverCorrelation:true}});
  assert.equal(await panel.getByRole("button",{name:"stream.online webhook leállítása"}).isDisabled(),true,"prior uncertainty still fences provider writes");
  // A non-absent provider result never re-enables normal delete and needs fresh GET before another explicit check.
  await reconcile.click();
  assert.match(await confirmation.innerText(),/Pontos előfizetés: pending-delete-id.*nem küldünk új törlést/u);
  await confirmButton.click();
  await panel.getByText(/Az egyeztetés még nem igazolható/u).waitFor();
  assert.equal(await reconcile.isDisabled(),true);
  await reconcile.evaluate(b=>b.dispatchEvent(new MouseEvent("click",{bubbles:true})));
  assert.equal(await page.evaluate(()=>window.__native.writes.length),3);
  await page.evaluate(()=>{window.__native.offlineFailure=false;window.__native.oldButton=document.querySelector('[aria-label="stream.offline webhook törlés ellenőrzése"]');});
  await page.clock.fastForward(16000);await reload.click();await reconcile.waitFor();await page.waitForFunction(()=>!document.querySelector('[aria-label="stream.offline webhook törlés ellenőrzése"]').disabled);
  await page.evaluate(()=>window.__native.oldButton.dispatchEvent(new MouseEvent("click",{bubbles:true})));
  assert.equal(await page.evaluate(()=>window.__native.writes.length),3,"detached stale recovery control cannot run");
  await reconcile.click();await confirmButton.click();
  await panel.getByText(/a helyi törlési állapot lezárult/u).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.__native.writes[3]),{method:"POST",body:{type:"stream.offline",confirmed:true,expectedBroadcasterId:"12345",expectedSubscriptionId:"pending-delete-id",reconcileDeletion:true}});
  assert.equal(await panel.getByRole("button",{name:"stream.offline webhook zárolva"}).isDisabled(),true);
  assert.equal(await panel.getByRole("button",{name:"stream.offline webhook bekapcsolása"}).count(),0);
  assert.deepEqual(await page.evaluate(()=>window.__native.writes.map(w=>[w.method,Boolean(w.body.recoverCorrelation||w.body.reconcileDeletion)])),[["POST",false],["POST",true],["POST",true],["POST",true]]);
  // Invalid/missing action evidence fails closed, including forged provider-controlled IDs.
  await page.evaluate(()=>{window.__native.invalid=true;});
  await page.clock.fastForward(16000);await reload.click();
  await panel.getByText(/Az EventSub állapota most nem kérdezhető le/u).waitFor();
  assert.equal(await panel.locator(".eventsub-controls button:disabled").count(),3);
  assert.equal(await panel.locator("img").count(),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  // A grant changing between exact preview and request fails closed at the
  // server and locks every control, without a new provider retry.
  await page.evaluate(()=>{window.__native.invalid=false;window.__native.offline="pending";});
  await page.clock.fastForward(16000);await reload.click();await reconcile.waitFor();
  await reconcile.click();
  await page.evaluate(()=>{window.__native.roleChanged=true;});
  await confirmButton.click();
  await panel.getByText(/kapcsolat|jogosultság/u).first().waitFor();
  await page.waitForFunction(()=>document.querySelectorAll(".eventsub-controls button:disabled").length===3);
  assert.equal(await page.evaluate(()=>window.__native.writes.length),5);
  await confirmButton.evaluate(b=>b.dispatchEvent(new MouseEvent("click",{bubbles:true})));
  assert.equal(await page.evaluate(()=>window.__native.writes.length),5);
  assert.equal(dialogs.length,0,"native EventSub never requires a blocking browser dialog");
});


test('integration setup stays compact until requested and opens with the keyboard on mobile', async t => {
  const html=await readFile(new URL('../../public/admin-integrations.html',import.meta.url),'utf8');
  const css=await readFile(new URL('../../public/admin-integrations.css',import.meta.url),'utf8');
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:320,height:800}});
  await page.setContent(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/giu,''));
  await page.addStyleTag({content:css});
  const setup=page.locator('details.setup'), summary=setup.locator('summary');
  assert.equal(await setup.getAttribute('open'),null);
  assert.equal(await page.locator('#twitchRedirect').isVisible(),false);
  await summary.focus();
  await page.keyboard.press('Enter');
  assert.notEqual(await setup.getAttribute('open'),null);
  assert.equal(await page.locator('#twitchRedirect').isVisible(),true);
  for (const width of [320,390,1280]) {
    await page.setViewportSize({width,height:800});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`page fits ${width}px`);
  }
  await summary.focus();
  await page.keyboard.press('Space');
  assert.equal(await setup.getAttribute('open'),null);
});
