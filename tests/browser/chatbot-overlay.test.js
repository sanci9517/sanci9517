import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID,createHash } from "node:crypto";
import { chromium } from "playwright";

const origin = "https://creator.test";
const token = "cbov1_" + "b".repeat(64);
const base = new URL("../../public/", import.meta.url);
const defaults = { sound: "off", tts: false, muted: false, volume: 35, durationMs: 5000, locale: "hu-HU" };
const config = { ...defaults, sound: "chime", tts: true, durationMs: 3000, volume: 40 };
const mime = { "chatbot-overlay.html": "text/html", "chatbot-overlay.js": "text/javascript", "chatbot-overlay.css": "text/css", "assets/chatbot-overlay-visual.css": "text/css", "editor-v2/core/site-motion-policy.js":"text/javascript","assets/chatbot-overlay-labels.js":"text/javascript" };
const payload = (events, settings = defaults) => ({ ok: true, events, settings, pollAfterMs: 2000 });

async function browserFixture(t) {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined, args: ["--no-sandbox"] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 200 }, reducedMotion: "reduce" });
  const errors = [], calls = [], others = [], mediaCalls = [], reportCalls=[],ttsClaimCalls=[],testReceiptCalls=[];
  page.on("pageerror", e => errors.push(e.message));
  // Chromium is real; hardware output, OBS CEF and local speech availability are
  // intentionally mocked. This proves browser orchestration, not audible OBS.
  await page.addInitScript(() => {
    window.__speech = []; window.__chimes = []; window.__cancels = 0;
    Object.defineProperty(window, "speechSynthesis", { configurable: true, value: {
      getVoices: () => [{ lang: "hu-HU", localService: false, name: "remote forbidden" }, { lang: "hu-HU", localService: true, name: "local hu" }],
      speak: utterance => window.__speech.push({ text: utterance.text, voice: utterance.voice.name, volume: utterance.volume }),
      cancel: () => { window.__cancels++; }
    } });
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    window.AudioContext = class {
      state = "running"; currentTime = 0; destination = {};
      createOscillator() {
        return { frequency: { value: 0 }, connect() {}, disconnect() {}, start() { window.__chimes.push(this.frequency.value); }, stop() {} };
      }
      createGain() {
        return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {} };
      }
      async close() {}
    };
  });
  let handle = async () => ({ status: 200, json: payload([]) }), mediaHandle=async()=>({status:404}),ttsHandle=async()=>({status:404});
  await page.route("**/*", async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin) { others.push(req.url()); return route.abort(); }
    if (url.pathname === "/api/public/chatbot-overlay") {
      calls.push({ method: req.method(), url: req.url(), headers: req.headers() });
      return route.fulfill(await handle(calls.length));
    }
    if(url.pathname==="/api/public/chatbot-overlay-tts-claim"){ttsClaimCalls.push({url:req.url(),headers:req.headers(),method:req.method(),body:req.postDataJSON()});return route.fulfill(await ttsHandle(ttsClaimCalls.length));}
    if(url.pathname==="/api/public/chatbot-overlay-test-receipt"){testReceiptCalls.push({url:req.url(),headers:req.headers(),method:req.method(),body:req.postDataJSON()});return route.fulfill({status:204});}
    if(url.pathname==="/api/public/chatbot-overlay-media-report"){reportCalls.push({url:req.url(),headers:req.headers(),method:req.method(),body:req.postDataJSON()});return route.fulfill({status:204});}
    if(url.pathname==="/api/public/chatbot-overlay-media"){mediaCalls.push({url:req.url(),headers:req.headers(),method:req.method()});return route.fulfill(await mediaHandle(mediaCalls.length));}
    const filename = url.pathname === "/overlay/chatbot" ? "chatbot-overlay.html" : url.pathname.slice(1);
    if (!mime[filename]) return route.fulfill({ status: 404, body: "not found" });
    return route.fulfill({ status: 200, body: await readFile(new URL(filename, base), "utf8"), contentType: mime[filename],
      headers: filename.endsWith(".html") ? { "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; media-src blob:; frame-ancestors 'none'" } : {} });
  });
  const navigate = suffix => page.goto(origin + "/overlay/chatbot" + (suffix ?? "#" + token));
  return { page, errors, calls, others, mediaCalls,reportCalls,ttsClaimCalls,testReceiptCalls,navigate, respond: fn => { handle = fn; },respondMedia:fn=>{mediaHandle=fn;},respondTts:fn=>{ttsHandle=fn;} };
}
const voiceHint=(grantId,locale,name)=>({voiceLocale:locale,voiceMatch:name?createHash("sha256").update(JSON.stringify(["tts-voice-v1",grantId,locale,name])).digest("hex"):null});
const event = (kind, occurredAtMs, expiresAtMs, details) => ({ id: randomUUID(), kind, occurredAtMs, expiresAtMs, ...(details ? { details } : {}) });

test("OBS browser source serializes alerts, skips expired and invalid IDs, filters unsafe markup, reconnects and deduplicates including reload", async t => {
  const { page, errors, calls, others, navigate, respond } = await browserFixture(t);
  const now = Date.now();
  await page.clock.install({ time: new Date(now) });
  const first = event("follow", now - 100, now + 60000, { text: "Köszönjük!", amount: 12 });
  const second = event("raid", now - 80, now + 60000, { text: "<img src='https://evil.test/image' onerror=alert(1)>" });
  const expiredBeforePlayback = event("cheer", now - 70, now + 1800);
  const mixed = [second, first, expiredBeforePlayback, first, event("sub", now - 10000, now - 1), { ...event("custom", now - 50, now + 60000), id: "arbitrary" }];
  const reconnect = event("resub", now - 10, now + 60000, { text: "Újra itt!" });
  respond(async count => {
    if (count === 1) return { status: 200, json: payload(mixed, config) };
    if (count === 2) return { status: 503, json: { ok: false } };
    return { status: 200, json: payload([first, second, reconnect], config) };
  });
  await navigate();
  await page.locator("#alert").waitFor({ state: "visible" });
  assert.equal(await page.locator("#message").textContent(), "Új követés!");
  assert.equal(await page.locator("#detail").textContent(), "Köszönjük!");
  assert.equal(await page.locator("#amount").textContent(), "12");
  await page.clock.runFor(450);
  assert.deepEqual(await page.evaluate(() => window.__speech), [{ text: "Új követés! Köszönjük! 12", voice: "local hu", volume: 0.4 }]);
  assert.deepEqual(await page.evaluate(() => window.__chimes), [660, 880]);
  const unavailable = page.waitForResponse(r => r.url().endsWith("/api/public/chatbot-overlay") && r.status() === 503);
  await page.clock.runFor(2900);
  await unavailable; await page.waitForTimeout(30);
  assert.equal(await page.locator("#message").textContent(), "Raid érkezett!");
  assert.equal(await page.locator("#detail").isVisible(), false);
  assert.equal(await page.locator("img,iframe,a,audio").count(), 0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.clock.runFor(3500);
  await page.locator("#alert").waitFor({ state: "hidden" });
  assert.equal(calls.length, 2);
  assert.deepEqual((await page.evaluate(() => window.__speech)).map(x => x.text), ["Új követés! Köszönjük! 12", "Raid érkezett!"]);
  const recovered = page.waitForResponse(r => r.url().endsWith("/api/public/chatbot-overlay") && r.status() === 200);
  await page.clock.runFor(3500); await recovered;
  await page.locator("#alert").waitFor({ state: "visible" });
  assert.equal(await page.locator("#message").textContent(), "Megújított feliratkozás!");
  await page.clock.runFor(500);
  assert.equal((await page.evaluate(() => window.__speech)).at(-1).text, "Megújított feliratkozás! Újra itt!");
  const reload = page.waitForResponse(r => r.url().endsWith("/api/public/chatbot-overlay") && r.status() === 200);
  await page.reload(); await reload; await page.waitForTimeout(30);
  await page.clock.runFor(1200);
  assert.equal(await page.locator("#alert").isVisible(), false);
  assert.deepEqual(await page.evaluate(() => window.__speech), []);
  const storage = await page.evaluate(() => JSON.stringify(sessionStorage));
  assert.doesNotMatch(storage, /cbov1_|Köszönjük|Újra itt/);
  for (const call of calls) {
    assert.equal(call.method, "GET");
    assert.equal(call.url, origin + "/api/public/chatbot-overlay");
    assert.equal(call.headers.authorization, "Bearer " + token);
    assert.equal(call.headers.cookie, undefined);
  }
  assert.deepEqual(others, []); assert.deepEqual(errors, []);
});

test("OBS audio is off by default, mute and local-only voice rules fail silent, 429 honors backoff, revoked token stops polling", async t => {
  const { page, errors, calls, navigate, respond } = await browserFixture(t);
  const now = Date.now();
  await page.clock.install({ time: new Date(now) });
  const first = event("custom", now - 100, now + 60000);
  const second = event("online", now - 50, now + 60000);
  const third = event("offline", now - 40, now + 60000);
  respond(async n => {
    if (n === 1) return { status: 200, json: payload([first], defaults) };
    if (n === 2) return { status: 429, headers: { "Retry-After": "8" }, json: { ok: false } };
    if (n === 3) return { status: 200, json: payload([second], { ...config, muted: true }) };
    if (n === 4) return { status: 200, json: payload([third], { ...config, sound: "off", locale: "en-US", durationMs: 10000 }) };
    return { status: 404, json: { ok: false } };
  });
  await navigate();
  await page.locator("#alert").waitFor({ state: "visible" });
  assert.equal(await page.locator("#message").textContent(), "SANCI overlay teszt");
  const limited = page.waitForResponse(r => r.url().endsWith("/api/public/chatbot-overlay") && r.status() === 429);
  await page.clock.runFor(3100); await limited; await page.waitForTimeout(30);
  await page.clock.runFor(5500);
  assert.equal(calls.length, 2);
  assert.equal(await page.locator("#alert").isVisible(), false);
  const resumed = page.waitForResponse(r => r.url().endsWith("/api/public/chatbot-overlay") && r.status() === 200);
  await page.clock.runFor(2900); await resumed;
  await page.locator("#alert").waitFor({ state: "visible" });
  assert.equal(await page.locator("#message").textContent(), "Elindult a közvetítés!");
  const english = page.waitForResponse(r => r.url().endsWith("/api/public/chatbot-overlay") && r.status() === 200);
  await page.clock.runFor(3800); await english;
  await page.locator("#alert").waitFor({ state: "visible" });
  assert.equal(await page.locator("#message").textContent(), "Stream ended!");
  // No matching local English voice: no fallback to remote/default service.
  assert.deepEqual(await page.evaluate(() => window.__speech), []);
  assert.deepEqual(await page.evaluate(() => window.__chimes), []);
  const revoked = page.waitForResponse(r => r.url().endsWith("/api/public/chatbot-overlay") && r.status() === 404);
  await page.clock.runFor(4000);
  await revoked;
  assert.equal(calls.length, 5);
  await page.locator("#alert").waitFor({ state: "hidden" });
  await page.clock.runFor(60000);
  assert.equal(calls.length, 5);
  assert.deepEqual(errors, []);
});

test("OBS source refuses tokens in query and invalid fragments without a network API call", async t => {
  const { page, calls, navigate, errors } = await browserFixture(t);
  await navigate("?token=" + token);
  await page.waitForTimeout(100);
  await navigate("#not-an-overlay-token");
  await page.waitForTimeout(100);
  await navigate("?secret=1#" + token);
  await page.waitForTimeout(100);
  assert.equal(calls.length, 0);
  assert.equal(await page.locator("#alert").isVisible(), false);
  assert.deepEqual(errors, []);
});

test("live mute cancels active speech and retained alerts do not restart audio", async t => {
  const { page, calls, navigate, respond } = await browserFixture(t);
  const now = Date.now();
  await page.clock.install({ time: new Date(now) });
  const a = event("sub", now - 100, now + 60000, { text: "Köszönjük!" });
  const b = event("reward", now - 90, now + 60000);
  respond(async n => ({ status: 200, json: payload([a, b], { ...config, durationMs: 10000, muted: n >= 2 }) }));
  await navigate();
  await page.locator("#alert").waitFor({ state: "visible" });
  await page.clock.runFor(450);
  assert.equal((await page.evaluate(() => window.__speech)).length, 1);
  const cancels = await page.evaluate(() => window.__cancels);
  const resp = page.waitForResponse(r => r.url().endsWith("/api/public/chatbot-overlay"));
  await page.clock.runFor(3000); await resp;
  await page.waitForFunction(count => window.__cancels > count, cancels);
  assert.equal(await page.locator("#message").textContent(), "Feliratkozás!");
  await page.clock.runFor(7000);
  assert.equal(await page.locator("#message").textContent(), "Jutalom beváltva!");
  assert.equal((await page.evaluate(() => window.__speech)).length, 1);
  assert.equal((await page.evaluate(() => window.__chimes)).length, 2);
  assert.ok(calls.length >= 2);
});

test("OBS shows only aggregate queue state, keeps snapshot across unsampled polls and clears on revoked token",async t=>{
  const {page,navigate,respond,calls,errors}=await browserFixture(t);
  respond(async n=>n===1?{status:200,json:{...payload([]),community:{game:{state:"open",capacity:4,count:6,seatedCount:4,waitlistCount:2,availableSlots:0,privateName:"PRIVATE_VIEWER"},giveaway:{state:"open",count:5}}}}:n===2?{status:200,json:payload([])}:{status:404,json:{ok:false}});
  await navigate();await page.locator("#community-state").waitFor();assert.match(await page.locator("#community-state").innerText(),/0 szabad · 4\/4 játékos · 2 várakozó/);assert.doesNotMatch(await page.locator("#community-state").innerText(),/PRIVATE_VIEWER/);
  await page.waitForFunction(()=>document.querySelector("#community-state")?.textContent.includes("5 jelentkező"));
  await page.waitForTimeout(3300);assert.ok(calls.length>=2);assert.ok(await page.locator("#community-state").isVisible());
  await page.locator("#community-state").waitFor({state:"hidden",timeout:6000});assert.ok(calls.length>=3);assert.deepEqual(errors,[]);
});

test("OBS source reuses published motion policy, halves native amplitude and preserves alert lifecycle under static/reduced",async t=>{
 const {page,navigate,respond,calls,errors}=await browserFixture(t);
 await page.emulateMedia({reducedMotion:"no-preference"});
 await page.addInitScript(()=>{globalThis.motionFrames=[];const native=Element.prototype.animate;Element.prototype.animate=function(frames,options){if(this.id==='alert')globalThis.motionFrames.push({frames,options});return native.call(this,frames,options)}});
 const now=Date.now();await page.clock.install({time:new Date(now)});
 const a=event("follow",now-100,now+60000),b=event("raid",now-90,now+60000),c=event("sub",now-80,now+60000),d=event("reward",now-70,now+60000);
 respond(async n=>({status:200,json:{...payload(n===1?[a]:n===2?[b]:n===3?[c]:n===4?[d]:[],{...defaults,durationMs:3000}),motionPolicy:n===1?"subtle":n===2?"static":"system"}}));
 await navigate();await page.locator("#alert").waitFor({state:"visible"});assert.equal(await page.locator("#message").textContent(),"Új követés!");
 const frames=()=>page.evaluate(()=>globalThis.motionFrames);
 assert.deepEqual(await frames(),[{frames:[{opacity:.5,transform:"translateY(6px)"},{opacity:1,transform:"translateY(0px)"}],options:{duration:350,easing:"ease-out"}}]);
 const next=()=>page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay")&&r.status()===200);
 let response=next();await page.clock.runFor(3200);await response;await page.waitForFunction(()=>document.querySelector("#message").textContent==="Raid érkezett!");
 assert.equal(await page.locator("html").getAttribute("data-creator-motion-policy"),"static");assert.equal((await frames()).length,1);assert.equal(await page.locator("#alert").isVisible(),true);
 response=next();await page.clock.runFor(3200);await response;await page.waitForFunction(()=>document.querySelector("#message").textContent==="Feliratkozás!");
 assert.equal((await frames()).length,2);assert.deepEqual((await frames())[1].frames[0],{opacity:0,transform:"translateY(12px)"});
 await page.emulateMedia({reducedMotion:"reduce"});response=next();await page.clock.runFor(3200);await response;await page.waitForFunction(()=>document.querySelector("#message").textContent==="Jutalom beváltva!");
 assert.equal((await frames()).length,2);assert.equal(await page.locator("#alert").isVisible(),true);assert.ok(calls.length>=4);assert.deepEqual(errors,[]);
});


test("adaptive source resolves only local bounded processor availability and leaves alerts functional",async t=>{
 const {page,navigate,respond,errors,others}=await browserFixture(t);
 await page.emulateMedia({reducedMotion:"no-preference"});
 await page.addInitScript(()=>{Object.defineProperty(navigator,'hardwareConcurrency',{value:2,configurable:true});globalThis.nativeCalls=0;const native=Element.prototype.animate;Element.prototype.animate=function(...args){if(this.id==='alert')globalThis.nativeCalls++;return native.apply(this,args)}});
 const now=Date.now();respond(async()=>({status:200,json:{...payload([event("follow",now-100,now+60000)]),motionPolicy:"adaptive"}}));
 await navigate();await page.locator("#alert").waitFor({state:"visible"});
 assert.equal(await page.locator("#message").textContent(),"Új követés!");
 assert.equal(await page.locator("html").getAttribute("data-creator-motion-policy"),"static");
 assert.equal(await page.evaluate(()=>globalThis.nativeCalls),0);assert.deepEqual(errors,[]);assert.deepEqual(others,[]);
});

test("OBS point drop only renders a bounded aggregate, countdown, revocation and expiry fail closed",async t=>{
 const {page,errors,calls,navigate,respond}=await browserFixture(t);
 await page.clock.install({time:new Date()});
 const projection={command:"!ponteso",amount:3,maxClaims:10,claimed:2,audience:"subscriber",remainingMs:9000};
 respond(async n=>({status:200,json:{...payload([]),...(n===1?{pointDrop:projection}:n===2?{}:n===3?{pointDrop:{...projection,command:"<script>"}}:n===4?{pointDrop:{...projection,remainingMs:1200}}:n===5?{pointDrop:{...projection,remainingMs:60000}}:{pointDrop:null})}}));
 await navigate();const card=page.locator("#point-drop-state");await card.waitFor({state:"visible"});
 assert.match(await card.textContent(),/!ponteso.*3 pont\/fő.*2\/10.*6 pont.*feliratkozóknak/u);
 await page.clock.runFor(1500);assert.match(await card.textContent(),/8 mp/u);
 let poll=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay"));await page.clock.runFor(1800);await poll;assert.equal(await card.isVisible(),true);
 poll=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay"));await page.clock.runFor(3100);await poll;await card.waitFor({state:"hidden"});
 poll=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay"));await page.clock.runFor(3100);await poll;await card.waitFor({state:"visible"});await page.clock.runFor(1600);assert.equal(await card.isVisible(),false);
 poll=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay"));await page.clock.runFor(1600);await poll;await card.waitFor({state:"visible"});
 poll=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay"));await page.clock.runFor(3100);await poll;await card.waitFor({state:"hidden"});
 assert.ok(calls.every(c=>c.method==="GET"&&c.headers.authorization==="Bearer "+token));assert.deepEqual(errors,[]);
});

test("OBS quiz question and result projections expire, revoke and reject leaked answer key",async t=>{
 const {page,errors,calls,navigate,respond}=await browserFixture(t);await page.clock.install({time:new Date()});
 const q={mode:"question",question:"Melyik?",options:["Piros","Kék"],answerCount:3,correctIndex:null,counts:null,remainingMs:9000,validForMs:9000};
 const r={...q,mode:"results",correctIndex:1,counts:[1,2],remainingMs:0,validForMs:1000};
 respond(async n=>({status:200,json:{...payload([]),...(n===1?{quiz:q}:n===2?{}:n===3?{quiz:{...q,correctIndex:1}}:n===4?{quiz:r}:n===5?{quiz:q}:{quiz:null})}}));
 await navigate();const card=page.locator("#quiz-state");await card.waitFor({state:"visible"});assert.match(await card.textContent(),/Melyik.*Piros.*Kék.*3 válasz/u);assert.doesNotMatch(await card.textContent(),/helyes/);
 const poll=async(ms)=>{const wait=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay"));await page.clock.runFor(ms);await wait;};
 await poll(3100);assert.equal(await card.isVisible(),true);await poll(3100);await card.waitFor({state:"hidden"});
 await poll(3100);await card.waitFor({state:"visible"});assert.match(await card.textContent(),/Kék · 2 · helyes/);await page.clock.runFor(1300);assert.equal(await card.isVisible(),false);
 await poll(1800);await card.waitFor({state:"visible"});await poll(3100);await card.waitFor({state:"hidden"});assert.ok(calls.every(c=>c.method==="GET"&&c.headers.authorization==="Bearer "+token));assert.deepEqual(errors,[]);
});

test("OBS giveaway result is anonymous, sampled, expiry and revoke fail closed",async t=>{
 const {page,errors,calls,navigate,respond}=await browserFixture(t);await page.clock.install({time:new Date()});
 const q={title:"Saját sorsolás",drawNumber:1,eligibleCount:3,remainingCount:2,validForMs:9000};
 respond(async n=>({status:200,json:{...payload([]),...(n===1?{giveawayResult:q}:n===2?{}:n===3?{giveawayResult:{...q,login:"private"}}:n===4?{giveawayResult:{...q,validForMs:1000}}:n===5?{giveawayResult:q}:{giveawayResult:null})}}));
 await navigate();const card=page.locator("#giveaway-result-state");await card.waitFor({state:"visible"});assert.match(await card.textContent(),/Saját sorsolás.*1. húzás.*3 jelentkező.*2 még nem kiválasztott/u);
 const poll=async(ms)=>{const wait=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay"));await page.clock.runFor(ms);await wait;};
 await poll(3100);assert.equal(await card.isVisible(),true);await poll(3100);await card.waitFor({state:"hidden"});
 await poll(3100);await card.waitFor({state:"visible"});await page.clock.runFor(1300);assert.equal(await card.isVisible(),false);
 await poll(1800);await card.waitFor({state:"visible"});await poll(3100);await card.waitFor({state:"hidden"});assert.ok(calls.every(c=>c.method==="GET"&&c.headers.authorization==="Bearer "+token));assert.deepEqual(errors,[]);
});

test("OBS poll question and result projections expire, revoke and reject leaked viewer identity",async t=>{
 const {page,errors,calls,navigate,respond}=await browserFixture(t);await page.clock.install({time:new Date()});
 const q={mode:"question",question:"Melyik?",options:["Piros","Kék"],voteCount:3,counts:null,remainingMs:9000,validForMs:9000};
 const r={...q,mode:"results",counts:[1,2],remainingMs:0,validForMs:1000};
 respond(async n=>({status:200,json:{...payload([]),...(n===1?{poll:q}:n===2?{}:n===3?{poll:{...q,viewerId:"private"}}:n===4?{poll:r}:n===5?{poll:q}:{poll:null})}}));
 await navigate();const card=page.locator("#poll-state");await card.waitFor({state:"visible"});assert.match(await card.textContent(),/Melyik.*Piros.*Kék.*3 szavazat/u);assert.doesNotMatch(await card.textContent(),/helyes/);
 const poll=async(ms)=>{const wait=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay"));await page.clock.runFor(ms);await wait;};
 await poll(3100);assert.equal(await card.isVisible(),true);await poll(3100);await card.waitFor({state:"hidden"});
 await poll(3100);await card.waitFor({state:"visible"});assert.match(await card.textContent(),/Kék · 2/);await page.clock.runFor(1300);assert.equal(await card.isVisible(),false);
 await poll(1800);await card.waitFor({state:"visible"});await poll(3100);await card.waitFor({state:"hidden"});assert.ok(calls.every(c=>c.method==="GET"&&c.headers.authorization==="Bearer "+token));assert.deepEqual(errors,[]);
});

test("OBS simultaneous poll and community widgets are collision-free at desktop and mobile widths",async t=>{
 const {page,errors,navigate,respond}=await browserFixture(t);
 const poll={mode:"question",question:"Kedvenc játék?",options:["A","B"],voteCount:3,counts:null,remainingMs:600000,validForMs:20000};
 const quiz={mode:"question",question:"Melyik?",options:["Piros","Kék"],answerCount:3,correctIndex:null,counts:null,remainingMs:90000,validForMs:20000};
 respond(async()=>({status:200,json:{...payload([]),poll,quiz,community:{game:{state:"open",capacity:4,count:6,seatedCount:4,waitlistCount:2,availableSlots:0}},giveawayResult:{title:"Sorsolás",drawNumber:1,eligibleCount:3,remainingCount:2,validForMs:20000}}}));
 await page.setViewportSize({width:1280,height:720});await navigate();await page.locator("#poll-state").waitFor({state:"visible"});
 for(const size of [{width:1280,height:720},{width:375,height:812}]){
  await page.setViewportSize(size);
  const boxes=await page.locator("aside:not([hidden])").evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom};}));
  assert.equal(boxes.length,4);for(let i=0;i<boxes.length;i++){const a=boxes[i];assert.ok(a.left>=0&&a.right<=size.width+1);for(const b of boxes.slice(i+1))assert.ok(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,"overlapping cards");}
 }
 assert.deepEqual(errors,[]);
});

test("OBS media preparation only shows bounded status, no native player; expiry and revoke clear",async t=>{
 const {page,errors,calls,navigate,respond}=await browserFixture(t);await page.clock.install({time:new Date()});
 const q={state:"prepared",version:1,expiresInMs:9000};respond(async n=>({status:200,json:{...payload([]),...(n===1?{mediaOBS:q}:n===2?{}:n===3?{mediaOBS:{...q,token:"private"}}:n===4?{mediaOBS:{...q,expiresInMs:1000}}:{mediaOBS:null})}}));
 await navigate();const card=page.locator("#media-obs-state");await card.waitFor({state:"visible"});assert.equal(await card.textContent(),"Saját média előkészítve");assert.equal(await page.locator("audio,video").count(),0);
 const poll=async(ms)=>{const wait=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay"));await page.clock.runFor(ms);await wait;};
 await poll(3100);assert.ok(await card.isVisible());await poll(3100);await card.waitFor({state:"hidden"});await poll(3100);await card.waitFor({state:"visible"});await page.clock.runFor(1300);assert.equal(await card.isVisible(),false);assert.ok(calls.every(c=>c.method==="GET"&&c.headers.authorization==="Bearer "+token));assert.deepEqual(errors,[]);
});

test("OBS desired transport status is separate from actual playback and expires",async t=>{
 const {page,errors,calls,navigate,respond}=await browserFixture(t);await page.clock.install({time:new Date()});
 const q={state:"playing",version:1,transportVersion:1,positionMs:0,volume:35,mediaKind:"audio",expiresInMs:7000};respond(async n=>({status:200,json:{...payload([]),...(n===1?{mediaOBS:q}:n===2?{mediaOBS:{...q,state:"paused",transportVersion:2}}:n===3?{mediaOBS:{...q,private:"forbidden"}}:{mediaOBS:null})}}));
 await navigate();const card=page.locator("#media-obs-state");await card.waitFor({state:"visible"});assert.equal(await card.textContent(),"Saját média · indítás kért");assert.equal(await page.locator("audio,video").count(),0);
 const poll=async(ms)=>{const wait=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay"));await page.clock.runFor(ms);await wait;};
 await poll(3100);await page.waitForFunction(()=>document.querySelector("#media-obs-state")?.textContent==="Saját média · szünet kért");assert.equal(await card.textContent(),"Saját média · szünet kért");await poll(3100);await card.waitFor({state:"hidden"});assert.deepEqual(errors,[]);
});


test("OBS exact opted-in native media: one bearer fetch, no automatic next, pause/resume and revocation clear",async t=>{
 const {page,errors,others,mediaCalls,navigate,respond,respondMedia}=await browserFixture(t);await page.clock.install({time:new Date()});
 // A user-owned synthetic silent PCM fixture, never audible in the test.
 const wav=Buffer.alloc(44+16000*2);wav.write("RIFF",0);wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(wav.length-44,40);
 await page.addInitScript(()=>{window.__mediaOps=[];HTMLMediaElement.prototype.play=function(){window.__mediaOps.push(["play",this.volume]);return Promise.resolve()};HTMLMediaElement.prototype.pause=function(){window.__mediaOps.push(["pause",this.volume])};});
 respondMedia(async()=>({status:200,body:wav,headers:{"Content-Type":"audio/wav","Content-Length":String(wav.length)}}));
 const q={state:"playing",version:1,transportVersion:1,positionMs:0,volume:35,mediaKind:"audio",expiresInMs:7000,streamReady:true,action:"start"};
 respond(async n=>({status:200,json:{...payload([]),mediaOBS:n===1?{state:"prepared",version:1,expiresInMs:9000}:n===2||n===3?q:n===4?{...q,state:"paused",action:"pause",transportVersion:2}:n===5?{...q,action:"resume",transportVersion:3,volume:20}:null}}));
 await navigate();const card=page.locator("#media-obs-state");await card.waitFor({state:"visible"});assert.equal(mediaCalls.length,0);
 const poll=async()=>{const wait=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay"));await page.clock.runFor(3100);await wait;};
 await poll();await page.waitForFunction(()=>window.__mediaOps.some(x=>x[0]==="play"));assert.equal(mediaCalls.length,1);assert.equal(await page.locator("audio").count(),1);assert.equal(await page.locator("audio").getAttribute("autoplay"),null);
 await poll();assert.equal(mediaCalls.length,1);assert.equal(await page.evaluate(()=>window.__mediaOps.filter(x=>x[0]==="play").length),1);
 await poll();await page.waitForFunction(()=>window.__mediaOps.some(x=>x[0]==="pause"));assert.equal(mediaCalls.length,1);
 await poll();await page.waitForFunction(()=>window.__mediaOps.filter(x=>x[0]==="play").length===2);assert.equal(await page.locator("audio").evaluate(el=>el.volume),0.2);assert.equal(mediaCalls.length,1);
 await poll();await card.waitFor({state:"hidden"});assert.equal(await page.locator("audio,video").count(),0);assert.equal(mediaCalls.length,1);
 assert.equal(mediaCalls[0].method,"GET");assert.equal(mediaCalls[0].url,origin+"/api/public/chatbot-overlay-media?obsVersion=1&transportVersion=1");assert.equal(mediaCalls[0].headers.authorization,"Bearer "+token);assert.equal(mediaCalls[0].headers.cookie,undefined);assert.deepEqual(errors,[]);assert.deepEqual(others,[]);
});

test("OBS media malformed stream is not retried on repeated or volume-only snapshots, next explicit start may retry",async t=>{
 const {page,errors,mediaCalls,navigate,respond,respondMedia}=await browserFixture(t);await page.clock.install({time:new Date()});
 respondMedia(async()=>({status:200,body:"bad bytes",headers:{"Content-Type":"text/html","Content-Length":"9"}}));
 const q={state:"playing",version:1,transportVersion:1,positionMs:0,volume:35,mediaKind:"audio",expiresInMs:7000,streamReady:true,action:"start"};
 respond(async n=>({status:200,json:{...payload([]),mediaOBS:n===1||n===2?q:n===3?{...q,action:"volume",transportVersion:2}:n===4?{...q,action:"resume",transportVersion:3}:null}}));
 await navigate();const card=page.locator("#media-obs-state");await card.waitFor({state:"visible"});await page.waitForFunction(()=>document.querySelector("#media-obs-state").textContent.includes("nem elérhető"));assert.equal(mediaCalls.length,1);
 const poll=async()=>{const wait=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay"));await page.clock.runFor(3100);await wait;};
 await poll();await poll();assert.equal(mediaCalls.length,1);assert.equal(await page.locator("audio,video").count(),0);
 await poll();await page.waitForFunction(()=>document.querySelector("#media-obs-state").textContent.includes("nem elérhető"));assert.equal(mediaCalls.length,2);await poll();await card.waitFor({state:"hidden"});assert.equal(await page.locator("audio,video").count(),0);assert.deepEqual(errors,[]);
});


test("OBS browser observations are separately ready, native-event driven, exact and stopped on withdrawal",async t=>{
 const {page,errors,others,reportCalls,navigate,respond,respondMedia}=await browserFixture(t);
 // Explicit polling steps must own the observation clock; real CI wall
 // time between three 3.1s poll steps must not consume the 12s heartbeat.
 const now=Date.now();await page.clock.install({time:new Date(now)});await page.clock.pauseAt(new Date(now+60000));
 // A response notification precedes JSON handling and the next poll timer.
 // Observe that exact timer scheduling in the disposable fixture, then
 // advance the paused clock; never depend on network/CPU speed.
 await page.addInitScript(()=>{window.__obsPollSchedules=0;const set=window.setTimeout;window.setTimeout=function(fn,...args){if(typeof fn==="function"&&fn.name==="poll")window.__obsPollSchedules++;return set.call(window,fn,...args);};});
 const scheduled=async expected=>{for(let i=0;i<200;i++){if(await page.evaluate(()=>window.__obsPollSchedules)>=expected)return;await new Promise(r=>setTimeout(r,10));}throw Error("Next OBS poll timer was not scheduled");};
 const wav=Buffer.alloc(44+16000*2);wav.write("RIFF",0);wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(wav.length-44,40);
 await page.addInitScript(()=>{HTMLMediaElement.prototype.play=function(){this.dispatchEvent(new Event('playing'));return Promise.resolve()};HTMLMediaElement.prototype.pause=function(){this.dispatchEvent(new Event('pause'))};});respondMedia(async()=>({status:200,body:wav,headers:{"Content-Type":"audio/wav","Content-Length":String(wav.length)}}));
 const q={state:"playing",version:1,transportVersion:1,positionMs:0,volume:35,mediaKind:"audio",expiresInMs:7000,streamReady:true,action:"start",reportReady:true};
 respond(async n=>({status:200,json:{...payload([]),mediaOBS:n===1?{state:"prepared",version:1,expiresInMs:9000}:n>=2&&n<=6?q:n===7?{...q,state:"paused",action:"pause",transportVersion:2}:null}}));
 await navigate();await page.locator("#media-obs-state").waitFor({state:"visible"});await scheduled(1);assert.equal(reportCalls.length,0);
 const poll=async()=>{const before=await page.evaluate(()=>window.__obsPollSchedules);const wait=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay"));await page.clock.runFor(3100);await wait;await scheduled(before+1);};
 const started=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay-media-report"));await poll();await started;assert.equal(reportCalls.length,1);assert.equal(reportCalls[0].body.state,"playing");assert.equal(reportCalls[0].body.transportVersion,1);await poll();await poll();await poll();assert.equal(reportCalls.length,1);
 const heartbeat=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay-media-report"));await poll();await heartbeat;assert.equal(reportCalls.length,2);assert.equal(reportCalls[1].body.transportVersion,1);
 const paused=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay-media-report"));await poll();await paused;assert.equal(reportCalls.length,3);assert.equal(reportCalls[2].body.state,"paused");assert.equal(reportCalls[2].body.transportVersion,2);
 await poll();await page.locator("#media-obs-state").waitFor({state:"hidden"});await page.clock.runFor(30000);assert.equal(reportCalls.length,3);
 for(const c of reportCalls){assert.equal(c.method,"POST");assert.equal(c.url,origin+"/api/public/chatbot-overlay-media-report");assert.equal(c.headers.authorization,"Bearer "+token);assert.equal(c.headers.cookie,undefined);assert.deepEqual(Object.keys(c.body).sort(),["obsVersion","positionMs","reportNonce","state","transportVersion"]);}
 assert.notEqual(reportCalls[0].body.reportNonce,reportCalls[1].body.reportNonce);assert.deepEqual(errors,[]);assert.deepEqual(others,[]);
});


test("TTS explicit one-shot claim uses only local voice, no repeat, and clears on withdrawal",async t=>{
 const {page,errors,others,ttsClaimCalls,navigate,respond,respondTts}=await browserFixture(t);await page.clock.install({time:new Date()});const grantId=randomUUID(),q={grantId,grantVersion:1,claimed:false,validForMs:7000,...voiceHint(grantId,"hu-HU","local hu")};
 respond(async n=>({status:200,json:{...payload([]),ttsSpeech:n===1?q:n===2?{...q,claimed:true}:null}}));respondTts(async()=>({status:200,json:{ok:true,grantId,grantVersion:1,text:'Saját jóváhagyott minta',locale:'hu-HU',voiceName:'local hu',rate:100,pitch:100,volume:50,validForMs:30000}}));
 await navigate();await page.waitForFunction(()=>window.__speech.length===1);assert.deepEqual(await page.evaluate(()=>window.__speech),[{text:'Saját jóváhagyott minta',voice:'local hu',volume:0.35}]);assert.equal(ttsClaimCalls.length,1);const c=ttsClaimCalls[0];assert.equal(c.method,'POST');assert.equal(c.headers.authorization,'Bearer '+token);assert.equal(c.headers.cookie,undefined);assert.deepEqual(Object.keys(c.body).sort(),['claimNonce','grantId','grantVersion']);
 const poll=async()=>{const wait=page.waitForResponse(r=>r.url().endsWith('/api/public/chatbot-overlay'));await page.clock.runFor(3100);await wait;};await poll();assert.equal(ttsClaimCalls.length,1);const before=await page.evaluate(()=>window.__cancels);await poll();await page.waitForFunction(n=>window.__cancels>n,before);await page.clock.runFor(10000);assert.equal(ttsClaimCalls.length,1);assert.deepEqual(errors,[]);assert.deepEqual(others,[]);
});

test("TTS grant does not claim when muted or only remote voice is available",async t=>{
 const {page,ttsClaimCalls,navigate,respond}=await browserFixture(t);await page.clock.install({time:new Date()});const q={grantId:randomUUID(),grantVersion:1,claimed:false,validForMs:7000,voiceLocale:"hu-HU",voiceMatch:null};await page.addInitScript(()=>{window.speechSynthesis.getVoices=()=>[{lang:'hu-HU',name:'remote only',localService:false}];});respond(async n=>({status:200,json:{...payload([],{...defaults,muted:n===1}),ttsSpeech:q}}));await navigate();await page.clock.runFor(10000);assert.equal(ttsClaimCalls.length,0);assert.deepEqual(await page.evaluate(()=>window.__speech),[]);
});
test("TTS desired pause and resume affect only the same active local utterance, never replay",async t=>{
 const {page,errors,others,ttsClaimCalls,navigate,respond,respondTts}=await browserFixture(t);await page.clock.install({time:new Date()});
 await page.addInitScript(()=>{window.__pauses=0;window.__resumes=0;window.speechSynthesis.pause=()=>{window.__pauses++;};window.speechSynthesis.resume=()=>{window.__resumes++;};});
 const grantId=randomUUID(),q={grantId,grantVersion:1,claimed:false,validForMs:7000,...voiceHint(grantId,"hu-HU","local hu"),transportVersion:0,desiredState:'playing'};
 respond(async n=>({status:200,json:{...payload([]),ttsSpeech:n===1?q:n===2||n===3?{...q,claimed:true,transportVersion:1,desiredState:'paused'}:n===4?{...q,claimed:true,transportVersion:2}:n===5?{...q,claimed:true,transportVersion:1,desiredState:'paused'}:null}}));
 respondTts(async()=>({status:200,json:{ok:true,grantId,grantVersion:1,text:'Saját jóváhagyott minta',locale:'hu-HU',voiceName:'local hu',rate:100,pitch:100,volume:50,validForMs:30000}}));
 await navigate();await page.waitForFunction(()=>window.__speech.length===1);const poll=async()=>{const wait=page.waitForResponse(r=>r.url().endsWith('/api/public/chatbot-overlay'));await page.clock.runFor(3100);await wait;};
 await poll();await page.waitForFunction(()=>window.__pauses===1);await poll();assert.equal(await page.evaluate(()=>window.__pauses),1);
 await poll();await page.waitForFunction(()=>window.__resumes===1);const before=await page.evaluate(()=>window.__cancels);await poll();await page.waitForFunction(n=>window.__cancels>n,before);await poll();
 assert.equal(ttsClaimCalls.length,1);assert.equal(await page.evaluate(()=>window.__speech.length),1);assert.equal(await page.evaluate(()=>window.__resumes),1);assert.deepEqual(errors,[]);assert.deepEqual(others,[]);
});

test("TTS matching local language and named voice are checked before the one-shot private claim",async t=>{
 const {page,errors,others,ttsClaimCalls,navigate,respond,respondTts}=await browserFixture(t);await page.clock.install({time:new Date()});
 const grantId=randomUUID(),q={grantId,grantVersion:1,claimed:false,validForMs:7000,...voiceHint(grantId,"hu-HU","local hu")};
 await page.addInitScript(()=>{window.__voices=[{lang:"en-US",name:"local hu",localService:true},{lang:"hu-HU",name:"other local hu",localService:true},{lang:"hu-HU",name:"local hu",localService:false}];window.speechSynthesis.getVoices=()=>window.__voices;});
 respond(async()=>({status:200,json:{...payload([]),ttsSpeech:q}}));respondTts(async()=>({status:200,json:{ok:true,grantId,grantVersion:1,text:"Próba",locale:"hu-HU",voiceName:"local hu",rate:100,pitch:100,volume:50,validForMs:7000}}));
 await navigate();await page.clock.runFor(6500);assert.equal(ttsClaimCalls.length,0);assert.deepEqual(await page.evaluate(()=>window.__speech),[]);
 await page.evaluate(()=>window.__voices.push({lang:"hu-HU",name:"local hu",localService:true}));
 // Advance the virtual clock only until the request starts. A full multi-second
 // jump can expire the fetch watchdog while real WebCrypto is still resolving.
 const wait=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay-tts-claim"));
 for(let i=0;i<20&&ttsClaimCalls.length===0;i++)await page.clock.runFor(200);
 await wait;
 for(let i=0;i<100&&!(await page.evaluate(()=>window.__speech.length===1));i++)await new Promise(r=>setTimeout(r,20));
 assert.equal(await page.evaluate(()=>window.__speech.length),1);
 assert.deepEqual(await page.evaluate(()=>window.__speech),[{text:"Próba",voice:"local hu",volume:0.35}]);assert.equal(ttsClaimCalls.length,1);assert.deepEqual(Object.keys(ttsClaimCalls[0].body).sort(),["claimNonce","grantId","grantVersion"]);assert.deepEqual(others,[]);assert.deepEqual(errors,[]);
});
test("TTS refuses mismatched claim response voice or legacy projection without replay",async t=>{
 const {page,errors,ttsClaimCalls,navigate,respond,respondTts}=await browserFixture(t);await page.clock.install({time:new Date()});
 const grantId=randomUUID(),old={grantId,grantVersion:1,claimed:false,validForMs:7000},q={...old,...voiceHint(grantId,"hu-HU","local hu")};
 respond(async n=>({status:200,json:{...payload([]),ttsSpeech:n===1?old:q}}));respondTts(async()=>({status:200,json:{ok:true,grantId,grantVersion:1,text:"Próba",locale:"hu-HU",voiceName:"",rate:100,pitch:100,volume:50,validForMs:7000}}));
 await navigate();assert.equal(ttsClaimCalls.length,0);const wait=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay-tts-claim"));await page.clock.runFor(3100);await wait;await page.clock.runFor(10000);assert.equal(ttsClaimCalls.length,1);assert.deepEqual(await page.evaluate(()=>window.__speech),[]);assert.deepEqual(errors,[]);
});
test("OBS manual subathon uses only sampled time projection, local decay, pause and expiry",async t=>{
 const {page,errors,calls,others,navigate,respond,mediaCalls,ttsClaimCalls}=await browserFixture(t);
 await page.clock.install({time:new Date()});
 const projection={version:1,state:"running",remainingMs:60000,clockVersion:1,expiresInMs:15000};
 respond(async n=>({status:200,json:{...payload([]),...(n===1?{subathon:projection}:n===2?{subathon:{...projection,state:"paused",remainingMs:57000,clockVersion:2,expiresInMs:4000}}:{})}}));
 await navigate();const card=page.locator("#subathon-state");await card.waitFor({state:"visible"});assert.match(await card.textContent(),/00:01:00|00:00:59/);
 const second=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay")&&r.status()===200);await page.clock.runFor(3100);await second;await card.getByText(/szünetel/u).waitFor();const paused=await card.textContent();
 await page.clock.runFor(2000);assert.equal(await card.textContent(),paused);await page.clock.runFor(2200);await card.waitFor({state:"hidden"});assert.ok(calls.length>=2);
 assert.deepEqual(mediaCalls,[]);assert.deepEqual(ttsClaimCalls,[]);assert.deepEqual(others,[]);assert.deepEqual(errors,[]);
 assert.deepEqual(await page.evaluate(()=>window.__speech),[]);
});

test("managed OBS test is a separate silent synthetic signal, no fake provider detail, real event prioritized, reload dedup", async t=>{
 const {page,errors,navigate,respond,testReceiptCalls}=await browserFixture(t);const now=Date.now();await page.clock.install({time:new Date(now)});
 const testSignal=event("managed-test",now-100,now-100+60000),real=event("follow",now-50,now+60000),fake=event("managed-test",now-200,now-200+60000,{text:"Paid viewer",amount:10});
 respond(async()=>({status:200,json:payload([testSignal,real,fake],config)}));
 await navigate();await page.locator("#alert").waitFor({state:"visible"});assert.equal(await page.locator("#message").textContent(),"Új követés!");
 await page.clock.runFor(3100);assert.equal(await page.locator("#message").textContent(),"TESZT – OBS jelzés");assert.equal(await page.locator("#detail").isVisible(),false);assert.equal(await page.locator("#amount").isVisible(),false);
 await page.clock.runFor(600);assert.equal((await page.evaluate(()=>window.__speech)).length,1);assert.deepEqual(await page.evaluate(()=>window.__chimes),[660,880]);
 await page.clock.runFor(3000);assert.equal(await page.locator("#alert").isVisible(),false);await page.reload();await page.clock.runFor(300);assert.equal(await page.locator("#alert").isVisible(),false);assert.deepEqual(errors,[]);assert.deepEqual(testReceiptCalls,[]);
});

test("only a visible advertised synthetic browser test reports one display, no retry after reload and no real alert receipt",async t=>{
 const {page,errors,navigate,respond,testReceiptCalls}=await browserFixture(t);const now=Date.now();await page.clock.install({time:new Date(now)});
 const testSignal={...event("managed-test",now-100,now-100+60000),displayReceipt:true},real={...event("follow",now-50,now+60000),displayReceipt:true};
 respond(async()=>({status:200,json:payload([testSignal,real],config)}));await navigate();await page.locator("#alert").waitFor({state:"visible"});assert.equal(await page.locator("#message").textContent(),"Új követés!");await page.clock.runFor(2500);assert.deepEqual(testReceiptCalls,[]);
 await page.clock.runFor(700);assert.equal(await page.locator("#message").textContent(),"TESZT – OBS jelzés");await page.clock.runFor(100);
 assert.equal(testReceiptCalls.length,1);assert.equal(testReceiptCalls[0].method,"POST");assert.equal(testReceiptCalls[0].headers.authorization,"Bearer "+token);assert.deepEqual(testReceiptCalls[0].body,{eventId:testSignal.id});assert.ok(!testReceiptCalls[0].headers.cookie);
 await page.clock.runFor(7000);await page.reload();await page.clock.runFor(4000);assert.equal(testReceiptCalls.length,1);assert.deepEqual(errors,[]);
});

test("OBS signed raid projection renders exact source display name and viewer count once",async t=>{
 const {page,errors,calls,navigate,respond}=await browserFixture(t);const now=Date.now();
 await page.clock.install({time:new Date(now)});
 const raid=event("raid",now,now+30000,{text:"Raid fixture",amount:41});
 respond(async()=>({status:200,json:payload([raid,raid],config)}));
 await navigate();await page.locator("#alert").waitFor({state:"visible"});
 assert.equal(await page.locator("#message").textContent(),"Raid érkezett!");
 assert.equal(await page.locator("#detail").textContent(),"Raid fixture");
 assert.equal(await page.locator("#amount").textContent(),"41");
 await page.clock.runFor(450);assert.deepEqual((await page.evaluate(()=>window.__speech)).map(x=>x.text),["Raid érkezett! Raid fixture 41"]);
 await page.clock.runFor(6000);await page.locator("#alert").waitFor({state:"hidden"});
 assert.ok(calls.length>=2);assert.equal((await page.evaluate(()=>window.__speech)).length,1);assert.deepEqual(errors,[]);
});

test("OBS visual opt-in presets preserve default, 520x300 compact fit and fallback on expired invalid projection",async t=>{
 const {page,errors,navigate,respond}=await browserFixture(t);await page.setViewportSize({width:520,height:300});
 const now=Date.now();await page.clock.install({time:new Date(now)});
 const raid=event("raid",now,now+30000,{text:"Raid fixture",amount:50});
 respond(async count=>({status:200,json:{...payload([raid],defaults),...(count===2?{visual:{preset:"compact-contrast",validForMs:20000}}:count===3?{visual:{preset:"<style>",validForMs:20000}}:{})}}));
 await navigate();await page.locator("#alert").waitFor({state:"visible"});
 const base=await page.locator("#message").evaluate(el=>parseFloat(getComputedStyle(el).fontSize));assert.equal(await page.locator("#alert").getAttribute("data-visual-preset"),null);
 const sampled=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay")&&r.status()===200);
 await page.clock.runFor(3000);await sampled;await page.locator("#alert[data-visual-preset='compact-contrast']").waitFor({state:"visible"});
 const large=await page.locator("#message").evaluate(el=>parseFloat(getComputedStyle(el).fontSize));assert.ok(large>base);
 const size=await page.locator("#alert").boundingBox();assert.ok(size.width<=440&&size.y+size.height<=300);
 assert.equal(await page.locator("#amount").textContent(),"50");assert.equal(await page.locator("#detail").textContent(),"Raid fixture");
 const next=page.waitForResponse(r=>r.url().endsWith("/api/public/chatbot-overlay")&&r.status()===200);
 await page.clock.runFor(3000);await next;await page.waitForFunction(()=>!document.getElementById("alert").hasAttribute("data-visual-preset"));assert.equal(await page.locator("#message").evaluate(el=>parseFloat(getComputedStyle(el).fontSize)),base);
 assert.equal(await page.locator("#alert").isVisible(),false);assert.deepEqual(errors,[]);
});

test("OBS large high-contrast preserves 520x300 viewport with long details and expires to original",async t=>{
 const {page,errors,navigate,respond}=await browserFixture(t);await page.setViewportSize({width:520,height:300});
 const now=Date.now();await page.clock.install({time:new Date(now)});
 const eventLong=event("resub",now,now+30000,{text:"Hosszú biztonságos név ".repeat(5).trim(),amount:123456});
 respond(async count=>({status:200,json:{...payload([eventLong],defaults),...(count===1?{visual:{preset:"large-contrast",validForMs:1000}}:{})}}));
 await navigate();await page.locator("#alert[data-visual-preset='large-contrast']").waitFor({state:"visible"});
 const card=await page.locator("#alert").boundingBox();assert.ok(card.width<=440&&card.y+card.height<=300,JSON.stringify(card));
 assert.equal(await page.locator("#amount").textContent(),"123 456");
 const readable=await page.locator("#message").evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
 await page.clock.runFor(1100);await page.waitForFunction(()=>!document.getElementById("alert").hasAttribute("data-visual-preset"));
 assert.equal(await page.locator("#alert").isVisible(),true);assert.ok((await page.locator("#message").evaluate(el=>parseFloat(getComputedStyle(el).fontSize)))<readable);assert.deepEqual(errors,[]);
});
