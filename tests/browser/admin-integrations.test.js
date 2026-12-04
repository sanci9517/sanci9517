import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";

const publicRoot = resolve(import.meta.dirname, "../../public");

test("the integrations admin center scopes actions, status and provider errors without exposing secrets", async t => {
  const html = await readFile(resolve(publicRoot, "admin-integrations.html"), "utf8");
  const css = await readFile(resolve(publicRoot, "admin-integrations.css"), "utf8");
  const jsPath = resolve(publicRoot, "admin-integrations.js");
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium", args: ["--no-sandbox"] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const dialogs = [];
  const networkStub = `
    window.__integrationCalls = [];
    window.__clipCalls = 0;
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
        { provider: "twitch", configured: true, requestedScopes: ["channel:manage:schedule", "channel:manage:broadcast", "clips:edit", "channel:manage:clips", "moderator:read:followers", "channel:read:subscriptions", "channel:read:goals"], connection: {
          connected: true, status: "connected", account: { id: "channel", name: "<img src=x onerror=alert(1)>" },
          scopes: ["channel:manage:schedule", "channel:manage:broadcast", "clips:edit", "channel:manage:clips"], lastValidatedAt: "2026-12-03T03:00:00.000Z", accessTokenExpiresAt: "2026-12-05T00:00:00.000Z" } },
        { provider: "youtube", configured: false, requestedScopes: ["https://www.googleapis.com/auth/youtube.readonly"], connection: null },
        { provider: "tiktok", configured: true, requestedScopes: ["user.info.basic"], connection: null }
      ] } });
      if (url.pathname === '/api/integrations/twitch/broadcast' && (init.method || 'GET') === 'GET') return json({ ok: true, data: { channel: { title: 'Current title', categoryId: '509658', categoryName: 'Just Chatting', tags: ['Gaming', 'Árvíztűrő'] } } });
      if (url.pathname === '/api/integrations/twitch/categories' && (init.method || 'GET') === 'GET') return json({ ok: true, data: { items: [{ id: '509658', name: '<img src=x onerror=alert(1)> Just Chatting' }] } });
      if (url.pathname === '/api/integrations/twitch/broadcast' && init.method === 'POST') return json({ ok: true, data: { updated: Object.keys(JSON.parse(init.body)) } });
      if (url.pathname === '/api/integrations/twitch/markers' && init.method === 'POST') {
        if (window.__holdMarker) await new Promise(resolve => { window.__resolveMarker = resolve; });
        return json({ ok: true, data: { marker: { id: 'marker-123', createdAt: '2026-12-04T11:00:00.000Z', positionSeconds: 321, description: JSON.parse(init.body).description || '' } } });
      }
      if (url.pathname === '/api/integrations/twitch/clips' && init.method === 'POST') {
        window.__clipCalls++;
        if (window.__holdClip) await new Promise(resolve => { window.__resolveClip = resolve; });
        if (window.__failClip) return json({ ok: false, error: { code: 'TWITCH_CLIP_RESULT_UNCONFIRMED' } }, 502);
        return json({ ok: true, data: { clip: { id: 'FreshClip-123', url: 'https://clips.twitch.tv/FreshClip-123', editUrl: 'https://clips.twitch.tv/FreshClip-123/edit', duration: Number(JSON.parse(init.body).duration) } } });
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
  page.on("dialog", async dialog => { dialogs.push(dialog.message()); await dialog.accept(); });
  const testPage = html.replace(/<link rel="stylesheet"[^>]*>/u, `<style>${css}</style>`)
    .replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u, "");
  await page.route("https://creator.example.test/**", route => route.fulfill({ status: 200, contentType: "text/html", body: testPage }));
  await page.goto("https://creator.example.test/admin/integrations");
  await page.evaluate(networkStub);
  await page.addScriptTag({ path: jsPath });
  await page.getByRole("heading", { level: 1, name: "Integrációk" }).waitFor();
  await page.getByRole("heading", { level: 3, name: "Élő adás beállításai" }).waitFor();
  await page.getByText("A tokenértékeket a felület nem kapja meg.").waitFor();
  assert.equal(await page.getByRole("heading", { level: 2, name: "YouTube" }).count(), 1);
  assert.equal(await page.getByText("Kért OAuth-jogosultságok", { exact: true }).count(), 2);
  assert.equal(await page.locator('a[href="/api/integrations/youtube/connect"]').count(), 0, "missing credentials disable OAuth");
  assert.equal(await page.locator('a[href="/api/integrations/tiktok/connect"]').count(), 0, "uninstalled schema disables OAuth without a false connected state");
  assert.equal(await page.getByRole("link", { name: "Twitch-statisztikák engedélyezése" }).innerText(), "Twitch-statisztikák engedélyezése", "re-consent grants missing read scopes without disconnecting the account");
  assert.equal(await page.getByRole("link", { name: "Twitch klipkészítés engedélyezése" }).count(), 0, "clip controls appear only after clips:edit consent");
  assert.equal(await page.getByRole("textbox", { name: "Élő adás címe" }).inputValue(), "Current title");
  await page.getByRole("textbox", { name: "Élő adás címe" }).fill("   ");
  await page.getByRole("button", { name: "Cím mentése" }).click();
  await page.getByText("A Twitch nem enged üres adáscímet. Adj meg legalább egy látható karaktert.").waitFor();
  assert.equal(await page.evaluate(() => window.__integrationCalls.filter(call => call.path === "/api/integrations/twitch/broadcast" && call.method === "POST").length), 0, "blank titles never reach the provider route");
  await page.getByRole("textbox", { name: "Élő adás címe" }).fill("Current title");
  await page.getByRole("button", { name: "Cím mentése" }).click();
  await page.getByText("A Twitch elfogadta az adáscím frissítését.").waitFor();
  await page.getByRole("searchbox", { name: "Twitch-kategória keresése" }).fill("Just Chatting");
  await page.getByRole("button", { name: "Keresés" }).click();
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
  assert.deepEqual(dialogs, ["Eltávolítod az összes saját Twitch streamcímkét?"]);
  await page.getByText("A Twitch streamcímkéi eltávolítva.").waitFor();
  const broadcastWrites = await page.evaluate(() => window.__integrationCalls.filter(call => call.path === "/api/integrations/twitch/broadcast" && call.method === "POST"));
  assert.deepEqual(broadcastWrites.map(call => JSON.parse(call.body)), [{ title: "Current title" }, { categoryId: "509658" }, { categoryId: "0" }, { tags: ["Gaming", "Árvíztűrő"] }, { tags: [] }]);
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
  assert.deepEqual(JSON.parse(markerWrites[0].body), { description: "  Highlight  " });
  assert.equal(markerWrites[0].origin, "https://creator.example.test");
  await page.evaluate(() => { window.__holdMarker = false; window.__resolveMarker(); });
  await page.getByText("A Twitch streamjelölő létrejött az adás 05:21 időpontjánál.").waitFor();
  assert.equal(await page.getByRole("button", { name: "Streamjelölő létrehozása" }).isEnabled(), true);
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
  assert.deepEqual(JSON.parse(clipWrites[0].body), { duration: 45.5, title: "Kiemelt pillanat" });
  assert.equal(clipWrites[0].origin, "https://creator.example.test");
  assert.equal(dialogs.filter(message => message.includes("Klipkérést küldesz" )).length, 1, "clip creation is an explicit confirmation");
  await page.evaluate(() => { window.__holdClip = false; window.__resolveClip(); });
  await page.getByRole("link", { name: "Klip megnyitása és véglegesítése" }).waitFor();
  assert.equal(await page.locator(".clip-result a").getAttribute("href"), "https://clips.twitch.tv/FreshClip-123/edit");
  assert.equal(await page.locator(".clip-result a").getAttribute("rel"), "noopener noreferrer");
  assert.equal(await page.getByRole("combobox", { name: "Archív adás kiválasztása kliphez" }).locator("option").count(), 1);
  assert.equal(await page.getByRole("spinbutton", { name: "VOD-klip végpontja másodpercben" }).inputValue(), "3720");
  await page.getByRole("textbox", { name: "Új VOD-klip címe" }).fill("VOD highlight");
  await page.getByRole("button", { name: "Klip készítése ebből a VOD-ból" }).click();
  await page.getByRole("link", { name: "VOD-klip megnyitása Twitch-en" }).waitFor();
  const vodClipWrites = await page.evaluate(() => window.__integrationCalls.filter(call => call.path === "/api/integrations/twitch/vod-clips" && call.method === "POST"));
  assert.equal(vodClipWrites.length, 1);
  assert.deepEqual(JSON.parse(vodClipWrites[0].body), { vodId: "123456789", title: "VOD highlight", duration: 30, vodOffset: 3720 });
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
  assert.equal(await page.locator(".twitch-insights a[href='/api/integrations/twitch/connect']").isVisible(), false);
  assert.equal(await page.getByRole("heading", { level: 4, name: "Aktív Twitch-célok" }).count(), 1);
  assert.match(await page.locator(".twitch-insights .insights-goals").innerText(), /channel:read:goals/u,
    "the UI explains that Creator Goals need the provider-granted read scope");
  await page.evaluate(() => {
    window.__insightsPayload.goals = { status: "available", items: [{ id: "goal-123", type: "follower", description: "<img src=x onerror=alert(1)> cél", currentAmount: 12, targetAmount: 50, createdAt: "2026-12-03T09:00:00.000Z" }] };
    window.__insightsPayload.diagnostics.metrics.goals = "available";
  });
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
  assert.equal(await page.locator(".twitch-insights a[href='/api/integrations/twitch/connect']").innerText(), "Twitch-kapcsolat újraengedélyezése",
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

  assert.match(await page.locator("#providers").innerText(), /Tárolásra vár/);
  assert.match(await page.locator("#providers").innerText(), /INTEGRATIONS_TOKEN_ENCRYPTION_KEY/);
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
  assert.equal(await page.locator(".twitch-insights a[href='/api/integrations/twitch/connect']").innerText(), "Twitch-kapcsolat újraengedélyezése",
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

  await page.getByRole("button", { name: "Kapcsolat ellenőrzése" }).click();
  await page.getByText("Twitch: az ellenőrzés nem sikerült. A kapcsolat ettől nem lett automatikusan leválasztva.").waitFor();
  assert.equal((await page.evaluate(() => window.__integrationCalls.find(call => call.method === "POST")?.origin)), await page.evaluate(() => location.origin));
  assert.equal(await page.getByText("<img src=x onerror=alert(1)>", { exact: true }).count(), 1);
  assert.equal(await page.locator("#providers img").count(), 0, "a failed refresh removes prior Twitch thumbnails with the stale VOD and clip rows");
  assert.equal(dialogs.filter(message => message.includes("Leválasztod a")).length, 0, "failed validation never silently disconnects the account");

  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "the provider center is usable on a phone-width viewport");
});
