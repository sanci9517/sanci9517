import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const worker = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
const gate = readFileSync(new URL("../src/core/auth/admin-tenant-gate.ts", import.meta.url), "utf8");
const route = readFileSync(new URL("../src/routes/integrations/social.ts", import.meta.url), "utf8");
const twitchOauth = readFileSync(new URL("../src/core/twitch-oauth.ts", import.meta.url), "utf8");
const page = readFileSync(new URL("../public/admin-integrations.html", import.meta.url), "utf8");
const ui = readFileSync(new URL("../public/admin-integrations.js", import.meta.url), "utf8");
const home = readFileSync(new URL("../public/admin-home.html", import.meta.url), "utf8");
const editor = readFileSync(new URL("../public/editor-v2/index.html", import.meta.url), "utf8");
const editorApp = readFileSync(new URL("../public/editor-v2/app.js", import.meta.url), "utf8");
const actionCatalog = readFileSync(new URL("../public/editor-v2/ui/action-catalog.js", import.meta.url), "utf8");

test("the integrations center is a protected admin entry with all provider actions behind Worker routes", () => {
  assert.match(worker, /pathname === "\/admin\/integrations"/);
  assert.match(worker, /requireSiteAdminAccess\(request, env, siteId\)/);
  assert.match(worker, /env\.ASSETS\.fetch\(assetRequest\("\/admin-integrations\.html", request\)\)/);
  assert.match(worker, /"\/admin-integrations\.html"/);
  assert.match(worker, /pathname === "\/api\/integrations"/);
  assert.match(worker, /twitch\|youtube\|tiktok/);
  assert.match(worker, /connect\|callback\|connection\|validation\|disconnect\|insights\|broadcast\|categories\|markers\|clips\|vod-clips\|schedule\|schedule-vacation/);
  assert.match(gate, /pathname === "\/admin\/integrations"\) return "admin"/);
  assert.match(gate, /pathname === "\/api\/integrations" \|\| pathname\.startsWith\("\/api\/integrations\/"\)\) return "admin"/);
  assert.match(route, /const sameOrigin = \(request: Request\): boolean => request\.headers\.get\("origin"\) === new URL\(request\.url\)\.origin/u);
  assert.equal((route.match(/if \(!sameOrigin\(request\)\) return error\("CSRF_ORIGIN_INVALID", 403\)/g) || []).length, 7,
    "validation, disconnect, broadcaster updates, marker, schedule and clip creation require exact-origin protection");
  assert.match(route, /callbackRedirect\(request, provider, "invalid"\)/);
  assert.match(route, /INTEGRATION_SCOPES_INSUFFICIENT[^\n]*"scope"/);
  assert.match(route, /TWITCH_FOLLOWER_READ_SCOPE/);
  assert.match(route, /TWITCH_GOALS_READ_SCOPE/);
  assert.match(route, /TWITCH_BROADCAST_MANAGE_SCOPE/);
  assert.match(route, /readTwitchBroadcastInfo/);
  assert.match(route, /searchTwitchCategories/);
  assert.match(route, /updateTwitchBroadcast/);
  assert.match(route, /createTwitchStreamMarker/);
  assert.match(route, /createTwitchClip/);
  assert.match(route, /createTwitchVodClip/);
  assert.match(route, /readTwitchChannelSchedule/);
  assert.match(route, /createTwitchScheduleSegment/);
  assert.match(route, /updateTwitchScheduleSegment/);
  assert.match(route, /deleteTwitchScheduleSegment/);
  assert.match(route, /updateTwitchScheduleVacation/);
  assert.match(ui, /Twitch-menetrend kezelése/);
  assert.match(ui, /Hetente ismétlődő adás/);
  assert.match(route, /TWITCH_CLIP_FROM_VOD_SCOPE/);
  assert.match(twitchOauth, /TWITCH_CLIP_FROM_VOD_SCOPE/);
  assert.match(route, /integration\.twitch\.vod_clip\.create_requested/);
  assert.match(route, /TWITCH_CLIP_EDIT_SCOPE/);
  assert.match(route, /integration\.twitch\.clip\.create_requested/);
  assert.match(route, /normalizeTwitchBroadcastUpdate/);
  assert.match(route, /\["tags"\]/);
  assert.match(route, /integration\.twitch\.marker\.create_requested/);
  assert.match(route, /integration\.twitch\.broadcast\.update_requested/);
  assert.match(route, /requireSiteAdminAccess/);
  assert.match(route, /getValidTwitchAccessToken/);
  assert.match(route, /assertTwitchConnectionOwnership/);
  assert.match(ui, /\/api\/integrations\/twitch\/insights/);
  assert.match(ui, /moderator:read:followers/);
  assert.match(ui, /Twitch-statisztikák engedélyezése/);
  assert.match(ui, /channel:read:subscriptions/);
  assert.match(ui, /channel:read:goals/);
  assert.match(ui, /channel:manage:broadcast/);
  assert.match(ui, /clips:edit/);
  assert.match(ui, /channel:manage:clips/);
  assert.match(ui, /Twitch VOD-klipkészítés engedélyezése/);
  assert.match(ui, /Klip készítése ebből a VOD-ból/);
  assert.match(ui, /Twitch klipkészítés engedélyezése/);
  assert.match(ui, /Twitch-adáskezelés engedélyezése/);
  assert.match(ui, /Élő adás beállításai/);
  assert.match(ui, /Twitch streamcímkék/);
  assert.match(ui, /Legfeljebb 10 címke/);
  assert.match(ui, /Aktív Twitch-célok/);
  assert.match(ui, /authorization_failed/);
  assert.match(ui, /access_denied/);
  assert.match(ui, /rate_limited/);
  assert.match(ui, /invalid_response/);
  assert.match(ui, /scope: "A platform nem adott meg minden szükséges/);
  assert.doesNotMatch(route, /searchParams\.set\("error"/);
});

test("the admin surface discloses requested and granted scopes without rendering or requesting token values", () => {
  assert.match(page, /<script src="\/admin-integrations\.js\?v=20261204-integrations-provider-tabs-1" defer><\/script>/,
    "the provider tab interaction must bypass the stale Admin script URL from the last release");
  assert.match(page, /id="providerTabs" class="provider-tabs" role="tablist" aria-label="Platformintegrációk"/);
  assert.match(ui, /setAttribute\("aria-selected", String\(selected\)\)/);
  assert.match(ui, /const nextKey = tablist\.getAttribute\("aria-orientation"\) === "vertical" \? "ArrowDown" : "ArrowRight"/);
  assert.match(ui, /setAttribute\("aria-orientation", compactTabs\.matches \? "vertical" : "horizontal"\)/);
  for (const id of ["twitch", "youtube", "tiktok"]) assert.match(page, new RegExp(`id="${id}Redirect"`));
  assert.match(page, /TWITCH_CLIENT_SECRET/);
  assert.match(page, /YOUTUBE_CLIENT_SECRET/);
  assert.match(page, /TIKTOK_CLIENT_SECRET/);
  assert.match(page, /INTEGRATIONS_TOKEN_ENCRYPTION_KEY/);
  assert.match(ui, /requestedScopes/);
  assert.match(ui, /accessTokenExpiresAt/);
  assert.match(ui, /Újraengedélyezés szükséges/);
  assert.match(ui, /Twitch hozzáférési token lejárt/);
  assert.match(ui, /publicDataTokenSource === "connected_account"/);
  assert.match(ui, /providerFailureMessages\[detail\]/);
  assert.match(ui, /detail === "app_token_refresh_failed"/,
    "app-token renewal failures are attributed to OAuth instead of Helix transport");
  assert.match(ui, /request_budget_exhausted/);
  assert.match(ui, /Engedélyezett hozzáférés/);
  assert.match(ui, /Kért OAuth-jogosultságok/);
  assert.match(ui, /A tokenértékeket a felület nem kapja meg/);
  assert.match(ui, /node\.textContent/);
  assert.doesNotMatch(ui, /\.innerHTML\s*=|insertAdjacentHTML\s*\(/);
  assert.doesNotMatch(ui, /\b(?:access_token|refresh_token|client_secret)\s*:/);
  assert.match(ui, /provider === "twitch" \|\| overview\.schemaReady !== false/);
  assert.match(ui, /configured && schemaReady && !active/);
  assert.match(ui, /video\.list/);
});

test("admin navigation and Editor command palette open one separate integration-management destination", () => {
  assert.match(home, /href="\/admin\/integrations"[^>]*>.*Integrációk/s);
  assert.doesNotMatch(editor, /twitchConnection|Integrációk kezelése/);
  assert.doesNotMatch(actionCatalog, /Integrációk kezelése/);
  assert.match(home, /href="\/admin\/integrations"[^>]*>.*Integrációk/s);
  assert.match(editorApp, /renderPalette\(\);Promise\.all\(\[loadPages\(\),loadPaletteFavorites\(\)\]\)/);
  assert.doesNotMatch(editorApp, /loadTwitchConnection|api\('\/api\/integrations\//);
  assert.match(editor, /app\.js\?v=20261203-integrations-admin-center-v1/);
  for (const file of ["ui/shell.js", "ui/action-help.js", "ui/command-palette.js"]) {
    const source = readFileSync(new URL(`../public/editor-v2/${file}`, import.meta.url), "utf8");
    assert.match(source, /action-catalog\.js\?v=20261203-integrations-center-v1/, `${file} requests the refreshed Editor action`);
  }
});
