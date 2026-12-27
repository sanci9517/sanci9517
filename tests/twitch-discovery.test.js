import {normalizePowerUpAction,normalizePowerUpSettings,readManageablePowerUps,executePowerUpAction} from "../src/core/twitch-power-ups.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { readTwitchTenantCatalog, normalizeTwitchTenantCatalogQuery, TWITCH_TENANT_CATALOG_SCOPES, readTwitchDiscovery, readTwitchLiveDirectory, readTwitchChatCatalog, readTwitchPublicCatalog, normalizeTwitchPublicCatalogQuery, TWITCH_DISCOVERY_SCOPES, isTwitchDiscoveryKind, readTwitchCommunityInsight, normalizeTwitchCommunityInsightQuery, TWITCH_COMMUNITY_INSIGHTS_SCOPES } from "../src/core/twitch-discovery.ts";

const originalFetch = globalThis.fetch;
const input = { clientId: "read-client", accessToken: "private-token", broadcasterId: "12345" };
const date = "2026-12-05T19:03:00Z";
const iso = "2026-12-05T19:03:00.000Z";
const money = { value: 500, decimal_places: 2, currency: "EUR" };
const mappedMoney = { value: 500, decimalPlaces: 2, currency: "EUR" };
const emote = { id: "emotesv2_123abc", name: "sanciHi", format: ["static", "animated"], theme_mode: ["light", "dark"], scale: ["1.0", "2.0", "3.0"], tier: "1000", emote_type: "subscriptions", emote_set_id: "2", owner_id: "12345" };
const photo = "https://static-cdn.jtvnw.net/badges/v1/ab-cd/2";
const badge = { set_id: "subscriber", versions: [{ id: "12", title: "One year", image_url_2x: photo, click_url: "https://private.example" }] };
const game = { id: "14", name: "Example", box_art_url: "https://static-cdn.jtvnw.net/ttv-boxart/14-{width}x{height}.jpg", igdb_id: "987" };
const team = { broadcaster_id: "12345", id: "18", team_name: "sanci_team", team_display_name: "Sanci team", created_at: date, thumbnail_url: null, info: "<script>unsafe</script>" };
const search = { id: "15", broadcaster_login: "sanci", display_name: "Sanci", game_id: "14", game_name: "Example", is_live: true, title: "Live show", started_at: date };

function mock(t, data) {
  const calls = [];
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async (target, options) => {
    calls.push({url: new URL(String(target)), options});
    return Response.json(data);
  };
  return calls;
}
function assertRequest(calls, path, params = {}) {
  assert.equal(calls.length, 1);
  const {url, options} = calls[0];
  assert.equal(url.origin + url.pathname, `https://api.twitch.tv/helix${path}`);
  assert.deepEqual(Object.fromEntries(url.searchParams), params);
  assert.equal(options.method, "GET");
  assert.equal(options.headers.Authorization, "Bearer private-token");
  assert.equal(options.headers["Client-Id"], "read-client");
  assert.equal(options.redirect, "manual");
  assert.ok(options.signal instanceof AbortSignal);
}

test("capability allowlist and exact specialized user scope map", () => {
  assert.equal(isTwitchDiscoveryKind("channel-editors"), true);
  assert.equal(isTwitchDiscoveryKind("__proto__"), false);
  assert.equal(isTwitchDiscoveryKind("constructor"), false);
  assert.equal(TWITCH_DISCOVERY_SCOPES["channel-editors"], "channel:read:editors");
  assert.equal(TWITCH_DISCOVERY_SCOPES["user-emotes"], "user:read:emotes");
  assert.equal(TWITCH_DISCOVERY_SCOPES["charity"], "channel:read:charity");
  assert.equal(TWITCH_DISCOVERY_SCOPES["charity-donations"], "channel:read:charity");
  assert.equal(TWITCH_DISCOVERY_SCOPES["hype-train"], "channel:read:hype_train");
  assert.equal(TWITCH_DISCOVERY_SCOPES["followed-channels"], "user:read:follows");
  assert.equal(TWITCH_DISCOVERY_SCOPES["followed-streams"], "user:read:follows");
  assert.equal(TWITCH_DISCOVERY_SCOPES["search-channels"], null);
  assert.equal(TWITCH_DISCOVERY_SCOPES["bits-leaderboard"], "bits:read");
  assert.equal(TWITCH_DISCOVERY_SCOPES["custom-power-ups"], "bits:read");
  assert.equal(TWITCH_DISCOVERY_SCOPES["check-subscription"], "user:read:subscriptions");
  for (const kind of ["cheermotes", "streams", "users", "content-labels"]) assert.equal(TWITCH_DISCOVERY_SCOPES[kind], null);
});
for (const [kind, path, query, params, data] of [
  ["channel-emotes", "/chat/emotes", undefined, {broadcaster_id:"12345"}, emote],
  ["global-emotes", "/chat/emotes/global", undefined, {}, emote],
  ["user-emotes", "/chat/emotes/user", undefined, {user_id:"12345"}, emote],
  ["emote-sets", "/chat/emotes/set", "2", {emote_set_id:"2"}, emote],
  ["channel-badges", "/chat/badges", undefined, {broadcaster_id:"12345"}, badge],
  ["global-badges", "/chat/badges/global", undefined, {}, badge],
  ["chat-color", "/chat/color", undefined, {user_id:"12345"}, {user_id:"12345", user_name:"Sanci", color:"#9146FF"}],
  ["charity", "/charity/campaigns", undefined, {broadcaster_id:"12345"}, {id:"c-1", broadcaster_id:"12345", charity_name:"Charity", current_amount:money, target_amount:money}],
  ["charity-donations", "/charity/donations", undefined, {broadcaster_id:"12345", first:"20"}, {id:"d-1", campaign_id:"c-1", user_id:"999", user_name:"DONOR_PRIVATE", user_login:"donor_private", amount:money}],
  ["hype-train", "/hypetrain/status", undefined, {broadcaster_id:"12345"}, {current:null, all_time_high:null, shared_all_time_high:null}],
  ["channel-editors", "/channels/editors", undefined, {broadcaster_id:"12345"}, {user_id:"5", user_name:"Editor", created_at:date}],
  ["top-games", "/games/top", undefined, {first:"20"}, game],
  ["games", "/games", "14", {id:"14"}, game],
  ["search-channels", "/search/channels", "sanci +", {query:"sanci +", first:"20"}, search],
  ["channel-teams", "/teams/channel", undefined, {broadcaster_id:"12345"}, team],
  ["team", "/teams", "18", {id:"18"}, team],
  ["followed-channels", "/channels/followed", undefined, {user_id:"12345", first:"20"}, {broadcaster_id:"15", broadcaster_login:"friend", broadcaster_name:"Friend", followed_at:date}],
  ["followed-streams", "/streams/followed", undefined, {user_id:"12345", first:"20"}, {id:"16", user_id:"15", user_login:"friend", user_name:"Friend", game_name:"Fortnite", title:"Live", viewer_count:8, started_at:date}]
]) {
  test(`${kind}: exact GET request and minimized response`, async t => {
    const calls = mock(t, { data: [{...data, private_token:"UNSAFE_PRIVATE_FIELD"}] });
    const result = await readTwitchDiscovery({...input, kind, query});
    assertRequest(calls, path, params);
    assert.equal(result.items.length, 1);
    assert.equal(result.nextCursor, null);
    const serialized = JSON.stringify(result);
    assert.doesNotMatch(serialized, /UNSAFE_PRIVATE_FIELD|private-token|DONOR_PRIVATE|donor_private|unsafe|click_url|private.example/);
    if (kind.endsWith("emotes") || kind === "emote-sets") assert.equal(result.items[0].imageUrl, "https://static-cdn.jtvnw.net/emoticons/v2/emotesv2_123abc/static/dark/2.0");
    if (kind.endsWith("badges")) assert.deepEqual(result.items[0], {setId:"subscriber", versions:[{id:"12", title:"One year", imageUrl:photo}]});
    if (kind === "charity-donations") assert.deepEqual(result.items[0], {id:"d-1", campaignId:"c-1", amount:mappedMoney});
    if (kind === "channel-editors") assert.deepEqual(result.items[0], {id:"5", name:"Editor", createdAt:iso});
    if (kind === "games" || kind === "top-games") assert.equal(result.items[0].imageUrl, "https://static-cdn.jtvnw.net/ttv-boxart/14-320x440.jpg");
  });
}

test("only paginated endpoints accept bounded opaque cursors; IDs are repeated not concatenated", async t => {
  const calls = mock(t, {data:[emote], pagination:{cursor:"after +/="}});
  const page = await readTwitchDiscovery({...input, kind:"user-emotes", cursor:"opaque +/="});
  assert.equal(page.nextCursor, "after +/=");
  assertRequest(calls, "/chat/emotes/user", {user_id:"12345", after:"opaque +/="});
  globalThis.fetch = async (target) => {
    assert.deepEqual(new URL(String(target)).searchParams.getAll("emote_set_id"), ["2","3"]);
    return Response.json({data:[emote]});
  };
  await readTwitchDiscovery({...input, kind:"emote-sets", query:"2,3"});
});

test("invalid requests are rejected without touching Twitch", async t => {
  const calls = mock(t, {data:[]});
  for (const options of [
    {kind:"__proto__"}, {kind:"channel-editors", broadcasterId:"12345&user_id=9"},
    {kind:"channel-editors", query:"9"}, {kind:"chat-color", cursor:"abc"}, {kind:"search-channels", query:"\nabc"},
    {kind:"search-channels", query:"x"}, {kind:"team", query:"https://evil.example"}, {kind:"emote-sets", query:"2,2"},
    {kind:"emote-sets", query:Array.from({length:26},(_,n)=>String(n)).join(",")}, {kind:"top-games", cursor:"x".repeat(4097)}
  ]) await assert.rejects(readTwitchDiscovery({...input,...options}), {message:"TWITCH_DISCOVERY_INVALID_REQUEST"});
  assert.equal(calls.length, 0);
});

test("malformed and cross-owner provider data fail closed, unsafe image URLs omitted", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  for (const [kind, query, data] of [
    ["charity", undefined, [{id:"c-1", broadcaster_id:"9", charity_name:"Other", current_amount:money, target_amount:money}]],
    ["chat-color", undefined, [{user_id:"9", user_name:"Other", color:"#abcdef"}]],
    ["channel-teams", undefined, [{...team,broadcaster_id:"9"}]],
    ["games", "14", [{...game,id:"17"}]],
    ["team", "18", [{...team,id:"17"}]],
    ["emote-sets","3",[emote]],
    ["channel-emotes",undefined,[{...emote,id:"a/b"}]],
    ["charity-donations",undefined,[{id:"d",campaign_id:"c",amount:{...money,value:-1}}]],
    ["top-games",undefined,Array.from({length:21},()=>game)]
  ]) {
    globalThis.fetch = async () => Response.json({data});
    await assert.rejects(readTwitchDiscovery({...input,kind,query}), {message:"TWITCH_DISCOVERY_INVALID_RESPONSE"});
  }
  globalThis.fetch = async () => Response.json({data:[{...game, box_art_url:"https://static-cdn.jtvnw.net.evil.example/a"}]});
  const result = await readTwitchDiscovery({...input,kind:"top-games"});
  assert.equal(result.items[0].imageUrl, null);
  globalThis.fetch = async () => Response.json({data:[], pagination:{cursor:"unexpected"}});
  await assert.rejects(readTwitchDiscovery({...input,kind:"channel-editors"}), {message:"TWITCH_DISCOVERY_INVALID_RESPONSE"});
});

test("Hype Train projects active progress and aggregate record only, no contributor identities",async t=>{
  const record={level:5,total:50,achieved_at:date};
  const current={id:"train-1",broadcaster_user_id:"12345",level:2,total:20,progress:8,goal:15,started_at:date,expires_at:date,type:"regular",is_shared_train:false,top_contributions:[{user_id:"999",user_name:"DONOR_PRIVATE"}]};
  mock(t,{data:[{current,all_time_high:record,shared_all_time_high:null}]});
  const result=await readTwitchDiscovery({...input,kind:"hype-train"});
  assert.deepEqual(result.items,[{current:{id:"train-1",level:2,total:20,progress:8,goal:15,startedAt:iso,expiresAt:iso,type:"regular",shared:false},allTimeHigh:{level:5,total:50,achievedAt:iso},sharedAllTimeHigh:null}]);
});

test("provider errors, null chat colour and oversized/malformed data are safely handled", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  for (const [status, code] of [[400,"PROVIDER_REJECTED"],[401,"AUTHORIZATION_FAILED"],[403,"FORBIDDEN"],[404,"NOT_FOUND"],[429,"RATE_LIMITED"],[302,"UNAVAILABLE"],[503,"UNAVAILABLE"]]) {
    globalThis.fetch = async () => new Response("provider token secret", {status});
    await assert.rejects(readTwitchDiscovery({...input,kind:"top-games"}), {message:`TWITCH_DISCOVERY_${code}`});
  }
  globalThis.fetch = async () => { throw new Error("secret"); };
  await assert.rejects(readTwitchDiscovery({...input,kind:"top-games"}), {message:"TWITCH_DISCOVERY_UNAVAILABLE"});
  globalThis.fetch = async () => Response.json({data:null});
  assert.deepEqual(await readTwitchDiscovery({...input,kind:"chat-color"}), {items:[], nextCursor:null});
  globalThis.fetch = async () => new Response("x".repeat(4_194_305));
  await assert.rejects(readTwitchDiscovery({...input,kind:"top-games"}), {message:"TWITCH_DISCOVERY_INVALID_RESPONSE"});
  globalThis.fetch = async () => new Response("not json");
  await assert.rejects(readTwitchDiscovery({...input,kind:"top-games"}), {message:"TWITCH_DISCOVERY_INVALID_RESPONSE"});
});

const stream = { id:"16", user_id:"15", user_login:"friend", user_name:"Friend", game_name:"Fortnite", title:"Live", viewer_count:8, started_at:date };
const user = { id:"15", login:"friend", display_name:"Friend", broadcaster_type:"affiliate", created_at:date, profile_image_url:photo, email:"SECRET_EMAIL", view_count:1000 };
const subscription = { broadcaster_id:"15", broadcaster_login:"friend", broadcaster_name:"Friend", tier:"1000", is_gift:true, gifter_id:"123", gifter_login:"SECRET_GIFTER", gifter_name:"SECRET_GIFTER" };
const cheerImage = "https://d3aqoihi2n8ty8.cloudfront.net/actions/cheer/dark/static/1/2.png";
const cheer = { prefix:"Cheer", type:"global_first_party", order:1, last_updated:date, is_charitable:false, tiers:[{id:"1", min_bits:1, color:"#9146ff", can_cheer:true, show_in_bits_card:true, images:{dark:{static:{"2":cheerImage}}}}] };
const power = { broadcaster_id:"12345", id:"power-up-1", title:"Emote", prompt:"Say hi", bits:100, image:null, default_image:{url_2x:photo}, background_color:"#9146ff", is_enabled:true, is_user_input_required:true, max_per_stream_setting:{is_enabled:true,max_per_stream:8}, max_per_user_per_stream_setting:{is_enabled:false,max_per_user_per_stream:0}, global_cooldown_setting:{is_enabled:true,global_cooldown_seconds:120}, is_paused:false,is_in_stock:true,redemptions_redeemed_current_stream:null,cooldown_expires_at:null };
for (const [kind,path,query,params,data,expected] of [
  ["streams","/streams", "Friend",{user_login:"friend"},stream,{id:"16",userId:"15",login:"friend",name:"Friend",gameName:"Fortnite",title:"Live",viewerCount:8,startedAt:iso}],
  ["streams","/streams", undefined,{user_id:"12345"},{...stream,user_id:"12345"},{id:"16",userId:"12345",login:"friend",name:"Friend",gameName:"Fortnite",title:"Live",viewerCount:8,startedAt:iso}],
  ["users","/users","FRIEND",{login:"friend"},user,{id:"15",login:"friend",name:"Friend",broadcasterType:"affiliate",createdAt:iso,imageUrl:photo}],
  ["streams-by-id","/streams","15",{user_id:"15"},stream,{id:"16",userId:"15",login:"friend",name:"Friend",gameName:"Fortnite",title:"Live",viewerCount:8,startedAt:iso}],
  ["users-by-id","/users","15",{id:"15"},user,{id:"15",login:"friend",name:"Friend",broadcasterType:"affiliate",createdAt:iso,imageUrl:photo}],
  ["check-subscription","/subscriptions/user","15",{broadcaster_id:"15",user_id:"12345"},subscription,{subscribed:true,broadcasterId:"15",login:"friend",name:"Friend",tier:"1000",isGift:true}],
  ["content-labels","/content_classification_labels",undefined,{locale:"hu-HU"},{id:"MatureGame",name:"Játék",description:"Leírás\n második sor"},{id:"MatureGame",name:"Játék",description:"Leírás második sor"}],
  ["bits-leaderboard","/bits/leaderboard",undefined,{count:"20",period:"all"},{rank:1,score:123,user_name:"Friend",user_login:"friend",user_id:"15"},{rank:1,score:123,name:"Friend",login:"friend"}],
  ["cheermotes","/bits/cheermotes",undefined,{broadcaster_id:"12345"},cheer,{prefix:"Cheer",type:"global_first_party",order:1,lastUpdated:iso,isCharitable:false,tiers:[{id:"1",minBits:1,color:"#9146ff",canCheer:true,showInBitsCard:true,imageUrl:cheerImage}]}],
  ["custom-power-ups","/bits/custom_power_ups",undefined,{broadcaster_id:"12345"},power,{id:"power-up-1",title:"Emote",prompt:"Say hi",bits:100,imageUrl:photo,backgroundColor:"#9146ff",enabled:true,userInputRequired:true,maxPerStream:8,maxPerUserPerStream:null,cooldownSeconds:120,paused:false,inStock:true,redeemedCurrentStream:null,cooldownExpiresAt:null}]
]) test(`${kind}: bounded owner or explicit public lookup and minimized response (${query ?? "own/global"})`,async t => {
  const calls = mock(t,{data:[{...data,private_token:"SECRET_TOKEN"}]});
  const result = await readTwitchDiscovery({...input,kind,query});
  assertRequest(calls,path,params);
  assert.deepEqual(result,{items:[expected],nextCursor:null});
});

test("public lookups and subscription reject unsafe parameters or cross-query responses",async t=>{
  const calls = mock(t,{data:[]});
  for (const options of [{kind:"users"},{kind:"users",query:"https://example.com"},{kind:"streams",query:"friend&user_id=12"},{kind:"streams",query:"x".repeat(26)},{kind:"check-subscription"},{kind:"check-subscription",query:"friend"},{kind:"bits-leaderboard",query:"evil"},{kind:"content-labels",query:"en-US"},{kind:"custom-power-ups",query:"15"},{kind:"streams",cursor:"a"}]) await assert.rejects(readTwitchDiscovery({...input,...options}),{message:"TWITCH_DISCOVERY_INVALID_REQUEST"});
  assert.equal(calls.length,0);
  for (const [kind, query, data] of [["streams","enemy",[stream]],["streams",undefined,[stream]],["users","enemy",[user]],["check-subscription","16",[subscription]],["check-subscription","15",[]],["custom-power-ups",undefined,[{...power,broadcaster_id:"15"}]],["custom-power-ups",undefined,Array.from({length:51},()=>power)],["bits-leaderboard",undefined,Array.from({length:21},()=>({}))]]) {
    globalThis.fetch=async()=>Response.json({data});
    await assert.rejects(readTwitchDiscovery({...input,kind,query}),{message:"TWITCH_DISCOVERY_INVALID_RESPONSE"});
  }
  globalThis.fetch=async()=>Response.json({data:[]});
  for(const kind of ["streams","users"]) assert.deepEqual(await readTwitchDiscovery({...input,kind,query:"friend"}),{items:[],nextCursor:null});
});

test("numeric target discovery requires exact public ID, single result and no cursor",async t=>{
  const calls = mock(t,{data:[]});
  for (const kind of ["users-by-id","streams-by-id"]) {
    assert.equal(TWITCH_DISCOVERY_SCOPES[kind],null);
    for (const query of [undefined,"","friend","15&user_id=16","1".repeat(33)]) await assert.rejects(readTwitchDiscovery({...input,kind,query}),{message:"TWITCH_DISCOVERY_INVALID_REQUEST"});
    await assert.rejects(readTwitchDiscovery({...input,kind,query:"15",cursor:"more"}),{message:"TWITCH_DISCOVERY_INVALID_REQUEST"});
  }
  assert.equal(calls.length,0);
  for (const [kind,row] of [["users-by-id",user],["streams-by-id",stream]]) {
    globalThis.fetch=async()=>Response.json({data:[row]});
    await assert.rejects(readTwitchDiscovery({...input,kind,query:"16"}),{message:"TWITCH_DISCOVERY_INVALID_RESPONSE"});
    globalThis.fetch=async()=>Response.json({data:[row,row]});
    await assert.rejects(readTwitchDiscovery({...input,kind,query:"15"}),{message:"TWITCH_DISCOVERY_INVALID_RESPONSE"});
    globalThis.fetch=async()=>Response.json({data:[row],pagination:{cursor:"more"}});
    await assert.rejects(readTwitchDiscovery({...input,kind,query:"15"}),{message:"TWITCH_DISCOVERY_INVALID_RESPONSE"});
    globalThis.fetch=async()=>Response.json({data:[]});
    assert.deepEqual(await readTwitchDiscovery({...input,kind,query:"15"}),{items:[],nextCursor:null});
  }
});

test("subscription 404 is negative, forbidden and authorization failures remain errors",async t=>{
  t.after(()=>{globalThis.fetch=originalFetch;});
  const options={...input,kind:"check-subscription",query:"15"};
  globalThis.fetch=async()=>new Response("provider message",{status:404});
  assert.deepEqual(await readTwitchDiscovery(options),{items:[{subscribed:false}],nextCursor:null});
  for(const [status, code] of [[401,"AUTHORIZATION_FAILED"],[403,"FORBIDDEN"],[429,"RATE_LIMITED"]]) {
    globalThis.fetch=async()=>new Response("provider message",{status});
    await assert.rejects(readTwitchDiscovery(options),{message:`TWITCH_DISCOVERY_${code}`});
  }
});

test("Cheermotes omit internal entries and reject arbitrary CDN images",async t=>{
  const bad={...cheer,tiers:[{...cheer.tiers[0],images:{dark:{static:{"2":"https://d3aqoihi2n8ty8.cloudfront.net.evil.example/actions/cheer.png"}}}}]};
  mock(t,{data:[{type:"display_only"},bad]});
  const result=await readTwitchDiscovery({...input,kind:"cheermotes"});
  assert.equal(result.items.length,1);
  assert.equal(result.items[0].tiers[0].imageUrl,null);
});

// Official contracts: https://dev.twitch.tv/docs/api/reference/extensions
const extensionId="qwerty1234567890", released={id:extensionId,name:"Example overlay",author_name:"Example author",version:"2.1.0",state:"Released",summary:"One line",description:"First line\nSecond line",bits_enabled:false,can_install:true,configuration_location:"hosted",has_chat_support:true,request_identity_link:false,subscriptions_support_level:"optional",support_email:"PRIVATE@example.invalid",eula_tos_url:"https://example.invalid/path",views:{panel:{viewer_url:"https://untrusted.invalid/script.html"}},private_key:"PRIVATE_KEY"};
const extensionChannel={broadcaster_id:"15",broadcaster_name:"Example creator",game_name:"Example game",game_id:"14",title:"Live show",user_email:"PRIVATE@example.invalid"};
test("released extension exposes only validated public metadata, no new scope or external URL",async t=>{
  assert.equal(isTwitchDiscoveryKind("released-extension"),true);assert.equal(TWITCH_DISCOVERY_SCOPES["released-extension"],null);
  const calls=mock(t,{data:[released]});const result=await readTwitchDiscovery({...input,kind:"released-extension",query:extensionId});
  assertRequest(calls,"/extensions/released",{extension_id:extensionId});
  assert.deepEqual(result,{items:[{id:extensionId,name:"Example overlay",authorName:"Example author",version:"2.1.0",state:"Released",summary:"One line",description:"First line Second line",bitsEnabled:false,canInstall:true,configurationLocation:"hosted",chatSupport:true,requestsIdentityLink:false,subscriptionsSupport:"optional"}],nextCursor:null});
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE|example.invalid|untrusted.invalid|viewer_url/);
});
test("extension live channels use documented string cursor, bounded results and public fields",async t=>{
  assert.equal(isTwitchDiscoveryKind("extension-live-channels"),true);assert.equal(TWITCH_DISCOVERY_SCOPES["extension-live-channels"],null);
  const calls=mock(t,{data:[extensionChannel,{...extensionChannel,broadcaster_id:"16",game_id:"",game_name:"",title:""}],pagination:"after +/="});
  const result=await readTwitchDiscovery({...input,kind:"extension-live-channels",query:extensionId,cursor:"previous +/="});
  assertRequest(calls,"/extensions/live",{extension_id:extensionId,first:"20",after:"previous +/="});
  assert.deepEqual(result,{items:[{id:"15",name:"Example creator",gameId:"14",gameName:"Example game",title:"Live show"},{id:"16",name:"Example creator",gameId:null,gameName:"",title:""}],nextCursor:"after +/="});
  globalThis.fetch=async()=>Response.json({data:[],pagination:""});assert.deepEqual(await readTwitchDiscovery({...input,kind:"extension-live-channels",query:extensionId}),{items:[],nextCursor:null});
});
test("extension discovery rejects arbitrary paths/credentials, unreleased or mismatched identities and malformed pages",async t=>{
  const calls=mock(t,{data:[]});
  for(const payload of [{kind:"released-extension"},{kind:"released-extension",query:"https://other.invalid/extensions"},{kind:"released-extension",query:"id&client_id=other"},{kind:"released-extension",query:extensionId,cursor:"not-supported"},{kind:"extension-live-channels",query:"x".repeat(129)},{kind:"extension-live-channels",query:"some/thing"},{kind:"extension-live-channels",query:extensionId,cursor:"\r\n"},{kind:"extension-live-channels",query:extensionId,cursor:"x".repeat(4097)}]) await assert.rejects(readTwitchDiscovery({...input,...payload}),{message:"TWITCH_DISCOVERY_INVALID_REQUEST"});
  assert.equal(calls.length,0);
  for(const data of [[],[{...released,id:"another"}],[{...released,state:"Testing"}],[{...released,configuration_location:"unknown"}],[{...released,configuration_location:["hosted"]}],[{...released,subscriptions_support_level:["optional"]}],[{...released,bits_enabled:0}],[released,released]]){
    globalThis.fetch=async()=>Response.json({data});await assert.rejects(readTwitchDiscovery({...input,kind:"released-extension",query:extensionId}),{message:"TWITCH_DISCOVERY_INVALID_RESPONSE"});
  }
  for(const body of [{data:[extensionChannel],pagination:{cursor:"not-string"}},{data:[],pagination:"x".repeat(4097)},{data:[],pagination:"\nnot-valid"},{data:[extensionChannel,extensionChannel],pagination:""},{data:[{...extensionChannel,broadcaster_id:"foo"}],pagination:""},{data:Array.from({length:21},(_,i)=>({...extensionChannel,broadcaster_id:String(i+1)})),pagination:""}]){
    globalThis.fetch=async()=>Response.json(body);await assert.rejects(readTwitchDiscovery({...input,kind:"extension-live-channels",query:extensionId}),{message:"TWITCH_DISCOVERY_INVALID_RESPONSE"});
  }
  for(const [status,code] of [[401,"AUTHORIZATION_FAILED"],[403,"FORBIDDEN"],[404,"NOT_FOUND"],[429,"RATE_LIMITED"],[302,"UNAVAILABLE"],[500,"UNAVAILABLE"]]){
    globalThis.fetch=async()=>new Response("private diagnostics",{status});await assert.rejects(readTwitchDiscovery({...input,kind:"released-extension",query:extensionId}),{message:`TWITCH_DISCOVERY_${code}`});
  }
});

test("detailed Bits leaderboard supports historical PST dates, count, targeted rank and window metadata without donor IDs", async t => {
  const data = [
    {user_id:"41",user_name:"One",user_login:"one",rank:124,score:400},
    {user_id:"42",user_name:"Two",user_login:"two",rank:125,score:300},
    {user_id:"43",user_name:"Three",user_login:"three",rank:126,score:200}
  ];
  const calls = mock(t,{data,date_range:{started_at:"2026-02-01T08:00:00Z",ended_at:"2026-03-01T08:00:00Z"},total:3,token:"never project"});
  const result=await readTwitchDiscovery({...input,kind:"bits-leaderboard",leaderboard:{period:"month",count:"100",start:"2026-02-14",userId:"42"}});
  assertRequest(calls,"/bits/leaderboard",{count:"100",period:"month",started_at:"2026-02-14T08:00:00Z",user_id:"42"});
  assert.deepEqual(result,{items:data.map(({rank,score,user_name,user_login})=>({rank,score,name:user_name,login:user_login})),nextCursor:null,leaderboard:{period:"month",windowStart:"2026-02-01T08:00:00.000Z",windowEnd:"2026-03-01T08:00:00.000Z",returnedCount:3}});
  assert.doesNotMatch(JSON.stringify(result),/user_id|userId|never project/);
});

test("detailed Bits leaderboard validates every query filter before provider I/O and fails closed on malformed results", async t => {
  const calls=mock(t,{data:[]});
  for(const leaderboard of [
    null,[],{period:"today"},{period:"day"},{period:"day",start:"2026-02-29"},{period:"day",start:"2026-01-01T08:00:00Z"},
    {period:"all",start:"2026-01-01"},{count:"0"},{count:"101"},{count:"01"},{count:"1.2"},{count:20},{userId:"123&foo=1"},{userId:""},
    {broadcasterId:"99"}, {period:"month",start:"2026-13-01"}
  ]) await assert.rejects(readTwitchDiscovery({...input,kind:"bits-leaderboard",leaderboard}),{message:"TWITCH_DISCOVERY_INVALID_REQUEST"});
  for(const extra of [{kind:"users",query:"friend",leaderboard:{}},{kind:"bits-leaderboard",query:"42",leaderboard:{}},{kind:"bits-leaderboard",cursor:"opaque",leaderboard:{}}]) {
    await assert.rejects(readTwitchDiscovery({...input,...extra}),{message:"TWITCH_DISCOVERY_INVALID_REQUEST"});
  }
  assert.equal(calls.length,0);
  const a={user_id:"42",user_name:"A",user_login:"a",rank:1,score:500},ok={data:[a],date_range:{started_at:"",ended_at:""},total:1};
  for(const response of [
    {...ok,total:2}, {...ok,date_range:{}}, {...ok,date_range:{started_at:"2026-01-01T08:00:00Z",ended_at:""}},
    {...ok,data:[{...a,rank:0}]}, {...ok,data:[{...a,rank:21}]}, {...ok,data:[{...a,user_id:"x"}]}, {...ok,data:[a,a],total:2},
    {...ok,data:[{...a,rank:2},{...a,user_id:"43",rank:1}],total:2}, {...ok,pagination:{cursor:"not applicable"}}
  ]) {
    globalThis.fetch=async()=>Response.json(response);
    await assert.rejects(readTwitchDiscovery({...input,kind:"bits-leaderboard",leaderboard:{period:"all",count:"20"}}),{message:"TWITCH_DISCOVERY_INVALID_RESPONSE"});
  }
  globalThis.fetch=async()=>Response.json(ok);
  await assert.rejects(readTwitchDiscovery({...input,kind:"bits-leaderboard",leaderboard:{userId:"77"}}),{message:"TWITCH_DISCOVERY_INVALID_RESPONSE"});
  await assert.rejects(readTwitchDiscovery({...input,kind:"bits-leaderboard",leaderboard:{period:"day",start:"2026-01-01"}}),{message:"TWITCH_DISCOVERY_INVALID_RESPONSE"});
  assert.deepEqual((await readTwitchDiscovery({...input,kind:"bits-leaderboard",leaderboard:{count:"1"}})).leaderboard,{period:"all",windowStart:null,windowEnd:null,returnedCount:1});
  globalThis.fetch=async()=>Response.json({data:[],date_range:{started_at:"",ended_at:""},total:0});
  assert.deepEqual(await readTwitchDiscovery({...input,kind:"bits-leaderboard",leaderboard:{userId:"77"}}),{items:[],nextCursor:null,leaderboard:{period:"all",windowStart:null,windowEnd:null,returnedCount:0}});
});

const directoryStream={id:"42",user_id:"7",user_login:"test_user",user_name:"Test User",type:"live",game_id:"10",game_name:"Example",title:"Live show",viewer_count:42,started_at:date,language:"hu",tags:["Élő magyar adás"],privateToken:"not projected",thumbnail_url:"https://evil.example/secret"};
test("live directory supports repeated Twitch filters, targeted results beyond first, and both opaque pagination directions",async t=>{
  const second={...directoryStream,id:"43",user_id:"8",user_login:"another",game_id:"11",language:"en",tags:null};
  const calls=mock(t,{data:[directoryStream,second],pagination:{cursor:"next/opaque=="},extra:"hidden"});
  const filters={userIds:"7, 8",logins:"@Another, TEST_USER",gameIds:"10,11",languages:"HU,en",first:"1",type:"all",before:"previous%/opaque=="};
  const result=await readTwitchLiveDirectory({...input,filters});
  const {url,options}=calls[0];
  assert.equal(url.origin+url.pathname,"https://api.twitch.tv/helix/streams");
  assert.deepEqual(url.searchParams.getAll("user_id"),["7","8"]);
  assert.deepEqual(url.searchParams.getAll("user_login"),["another","test_user"]);
  assert.deepEqual(url.searchParams.getAll("game_id"),["10","11"]);
  assert.deepEqual(url.searchParams.getAll("language"),["hu","en"]);
  assert.equal(url.searchParams.get("type"),"all");assert.equal(url.searchParams.get("first"),"1");
  assert.equal(url.searchParams.get("before"),"previous%/opaque==");assert.equal(url.searchParams.has("after"),false);
  assert.equal(options.method,"GET");assert.equal(options.redirect,"manual");
  assert.equal(options.headers.Authorization,"Bearer private-token");
  assert.deepEqual(result,{items:[
    {id:"42",userId:"7",login:"test_user",name:"Test User",gameId:"10",gameName:"Example",title:"Live show",viewerCount:42,startedAt:iso,language:"hu",tags:["Élő magyar adás"]},
    {id:"43",userId:"8",login:"another",name:"Test User",gameId:"11",gameName:"Example",title:"Live show",viewerCount:42,startedAt:iso,language:"en",tags:[]}
  ],nextCursor:"next/opaque=="});
  assert.doesNotMatch(JSON.stringify(result),/not projected|evil\.example|hidden/);
  calls.length=0;
  await readTwitchLiveDirectory({...input,filters:{after:"next/opaque==",first:"100"}});
  assertRequest(calls,"/streams",{type:"live",first:"100",after:"next/opaque=="});
});

test("live directory fails closed on malformed filters, oversized and mismatching provider pages",async t=>{
  const calls=mock(t,{data:[]});
  for(const filters of [null,[],{broadcasterId:"99"},{userIds:"7,"},{userIds:"7,7"},{logins:"@Test,test"},{logins:"a&foo=evil"},{gameIds:"https://evil.example"},{languages:"hun"},{languages:"HU,hu"},{first:"101"},{first:"0"},{first:10},{type:"offline"},{type:""},{after:"a",before:"b"},{after:""},{after:"x".repeat(4097)},{logins:Array.from({length:101},(_,i)=>"u"+i).join(",")}]) {
    await assert.rejects(readTwitchLiveDirectory({...input,filters}),{message:"TWITCH_DISCOVERY_INVALID_REQUEST"});
  }
  assert.equal(calls.length,0);
  for(const [filters,rows] of [
    [{userIds:"8"},[directoryStream]],
    [{logins:"friend"},[directoryStream]],
    [{gameIds:"11"},[directoryStream]],
    [{languages:"en"},[directoryStream]],
    [{first:"1"},[directoryStream,{...directoryStream,id:"43",user_id:"8"}]],
    [{},[directoryStream,{...directoryStream,id:"43"}]],
    [{},[{...directoryStream,type:"offline"}]],
    [{},[{...directoryStream,language:"hun"}]],
    [{},[{...directoryStream,tags:[42]}]],
    [{},[{...directoryStream,viewer_count:-1}]]
  ]) {
    globalThis.fetch=async()=>Response.json({data:rows,pagination:{}});
    await assert.rejects(readTwitchLiveDirectory({...input,filters}),{message:"TWITCH_DISCOVERY_INVALID_RESPONSE"});
  }
  globalThis.fetch=async()=>Response.json({data:[],pagination:{cursor:"valid-following-page"}});
  assert.deepEqual(await readTwitchLiveDirectory({...input,filters:{}}),{items:[],nextCursor:"valid-following-page"});
});

test("live directory permits the official per-filter maximum without unbounded provider results",async t=>{
  const calls=mock(t,{data:[],pagination:{}});
  const ids=Array.from({length:100},(_,i)=>String(i+10));
  const names=Array.from({length:100},(_,i)=>"channel"+i);
  const languages=Array.from({length:100},(_,i)=>String.fromCharCode(97+Math.floor(i/26),97+(i%26)));
  await readTwitchLiveDirectory({...input,filters:{userIds:ids.join(","),logins:names.join(","),gameIds:ids.join(","),languages:languages.join(","),first:"100"}});
  assert.equal(calls.length,1);const url=calls[0].url;
  for(const [key,expected] of [["user_id",ids],["user_login",names],["game_id",ids],["language",languages]])assert.deepEqual(url.searchParams.getAll(key),expected);
});

test("chat catalog uses explicit public targets and owner-bound personal emotes with optional follower context",async t=>{
  const calls=mock(t,{data:[{...emote,owner_id:"77"}]});
  const result=await readTwitchChatCatalog({...input,filters:{resource:"channel-emotes",target:"77"}});
  assertRequest(calls,"/chat/emotes",{broadcaster_id:"77"});
  assert.equal(result.targetId,"77");assert.equal(result.items[0].kind,"emote");assert.equal(result.items[0].ownerId,"77");
  assert.deepEqual(result.items[0].formats,["static","animated"]);assert.ok(result.items[0].imageUrl.startsWith("https://static-cdn.jtvnw.net/"));
  calls.length=0;
  await readTwitchChatCatalog({...input,filters:{resource:"global-emotes"}});
  assertRequest(calls,"/chat/emotes/global",{});
  calls.length=0;
  await readTwitchChatCatalog({...input,filters:{resource:"emote-sets",ids:"2,other_set"}});
  assert.equal(calls[0].url.pathname,"/helix/chat/emotes/set");
  assert.deepEqual(calls[0].url.searchParams.getAll("emote_set_id"),["2","other_set"]);
  globalThis.fetch=async (target,options)=>{calls.push({url:new URL(String(target)),options});return Response.json({data:[{...emote,emote_type:"follower",owner_id:"77"}],pagination:{cursor:"next/opaque=="}});};
  calls.length=0;
  const personal=await readTwitchChatCatalog({...input,filters:{resource:"user-emotes",target:"77",after:"old/opaque=="}});
  assertRequest(calls,"/chat/emotes/user",{broadcaster_id:"77",user_id:"12345",after:"old/opaque=="});
  assert.equal(personal.nextCursor,"next/opaque==");assert.equal(personal.items[0].emoteType,"follower");
});

test("chat catalog flattens badge and Cheermote variants, excludes unsafe URLs and display-only entries, supports exact public color IDs",async t=>{
  const safe="https://static-cdn.jtvnw.net/badges/v1/test/1",safeCheer="https://d3aqoihi2n8ty8.cloudfront.net/actions/test/dark/static/2.gif";
  const badgeRows=[{set_id:"subscriber",versions:[{...badge.versions[0],image_url_1x:safe,image_url_2x:"https://evil.example/x",image_url_4x:"https://static-cdn.jtvnw.net/badges/v1/test/3",description:"A badge",click_url:"https://private.example",click_action:"visit_url"}]}];
  const calls=mock(t,{data:badgeRows});
  const badges=await readTwitchChatCatalog({...input,filters:{resource:"channel-badges",target:"88"}});
  assertRequest(calls,"/chat/badges",{broadcaster_id:"88"});
  assert.deepEqual(badges.items,[{kind:"badge",id:"12",name:"One year",setId:"subscriber",description:"A badge",images:{"1":safe,"4":"https://static-cdn.jtvnw.net/badges/v1/test/3"}}]);
  assert.doesNotMatch(JSON.stringify(badges),/evil|private|click_action/);
  calls.length=0;
  await readTwitchChatCatalog({...input,filters:{resource:"global-badges"}});
  assertRequest(calls,"/chat/badges/global",{});
  const cheerRows=[{...cheer,tiers:[{...cheer.tiers[0],images:{dark:{static:{"2":safeCheer,"3":"https://evil.example/x"},animated:{"2":safeCheer}},light:{animated:{"4":"https://static-cdn.jtvnw.net/actions/test.gif"}}}}]},{type:"display_only"}];
  globalThis.fetch=async(target,options)=>{calls.push({url:new URL(String(target)),options});return Response.json({data:cheerRows});};
  calls.length=0;
  const global=await readTwitchChatCatalog({...input,filters:{resource:"global-cheermotes"}});
  assertRequest(calls,"/bits/cheermotes",{});
  assert.equal(global.targetId,null);assert.equal(global.items.length,1);assert.equal(global.items[0].name,"Cheer1");
  assert.deepEqual(global.items[0].images,{dark:{static:{"2":safeCheer},animated:{"2":safeCheer}},light:{animated:{"4":"https://static-cdn.jtvnw.net/actions/test.gif"}}});
  calls.length=0;
  await readTwitchChatCatalog({...input,filters:{resource:"channel-cheermotes",target:"87"}});
  assertRequest(calls,"/bits/cheermotes",{broadcaster_id:"87"});
  globalThis.fetch=async(target,options)=>{calls.push({url:new URL(String(target)),options});return Response.json({data:[{user_id:"11",user_name:"One",user_login:"one",color:""},{user_id:"12",user_name:"Two",user_login:"two",color:"#9146FF"}]});};
  calls.length=0;
  const colors=await readTwitchChatCatalog({...input,filters:{resource:"chat-colors",ids:"11,12"}});
  assert.deepEqual(calls[0].url.searchParams.getAll("user_id"),["11","12"]);
  assert.deepEqual(colors.items,[{kind:"color",id:"11",name:"One",login:"one",color:null},{kind:"color",id:"12",name:"Two",login:"two",color:"#9146FF"}]);
});

test("chat catalog rejects invalid scope context, actor substitution, cursor, and mismatched resource rows before release",async t=>{
  const calls=mock(t,{data:[]});
  for(const filters of [null,{}, {resource:"unknown"},{resource:"user-emotes",userId:"88"},{resource:"global-emotes",target:"7"},{resource:"channel-emotes",target:"x"},{resource:"global-badges",after:"x"},{resource:"user-emotes",after:""},{resource:"chat-colors",ids:"1,1"},{resource:"chat-colors",ids:Array.from({length:101},(_,i)=>String(i)).join(",")},{resource:"emote-sets"},{resource:"emote-sets",ids:Array.from({length:26},(_,i)=>String(i)).join(",")}])await assert.rejects(readTwitchChatCatalog({...input,filters}),{message:"TWITCH_DISCOVERY_INVALID_REQUEST"});
  assert.equal(calls.length,0);
  for(const [filters,body] of [
    [{resource:"channel-emotes",target:"99"},{data:[emote]}],
    [{resource:"user-emotes",target:"99"},{data:[{...emote,emote_type:"follower"}]}],
    [{resource:"user-emotes"},{data:[{...emote,emote_type:"follower"}]}],
    [{resource:"emote-sets",ids:"3"},{data:[emote]}],
    [{resource:"global-emotes"},{data:[emote,emote]}],
    [{resource:"global-emotes"},{data:[],pagination:{cursor:"x"}}],
    [{resource:"global-cheermotes"},{data:[{...cheer,type:"channel_custom"}]}],
    [{resource:"chat-colors",ids:"1"},{data:[{user_id:"2",user_name:"X",user_login:"x",color:""}]}]
  ]){globalThis.fetch=async()=>Response.json(body);await assert.rejects(readTwitchChatCatalog({...input,filters}),{message:"TWITCH_DISCOVERY_INVALID_RESPONSE"});}
  globalThis.fetch=async()=>Response.json({data:null});
  assert.deepEqual(await readTwitchChatCatalog({...input,filters:{resource:"chat-colors"}}),{resource:"chat-colors",targetId:null,items:[],nextCursor:null});
});

test("public catalog batches exact channel IDs and projects public labels without token-specific delay",async t=>{
  const row={broadcaster_id:"71",broadcaster_login:"channel",broadcaster_name:"Channel",broadcaster_language:"hu",game_id:"14",game_name:"Game",title:"Title",delay:44,tags:["Hungarian"],content_classification_labels:["ProfanityVulgarity"],is_branded_content:true,email:"private"};
  const calls=mock(t,{data:[row]});
  const result=await readTwitchPublicCatalog({...input,filters:{resource:"channels",ids:"71, 72"}});
  assert.deepEqual(calls[0].url.searchParams.getAll("broadcaster_id"),["71","72"]);
  assert.equal(calls[0].url.pathname,"/helix/channels");assert.equal(result.items[0].id,"71");assert.equal(result.items[0].isBrandedContent,true);assert.doesNotMatch(JSON.stringify(result),/delay|email|private/);
  await assert.rejects(readTwitchPublicCatalog({...input,filters:{resource:"channels"}}),/INVALID_RESPONSE/);
  assert.equal(calls[1].url.searchParams.get("broadcaster_id"),input.broadcasterId);
});
test("public game catalog accepts mixed exact IDs, newline-separated names and IGDB IDs",async t=>{
  const calls=mock(t,{data:[game,{...game,id:"15",name:"Name, with comma",igdb_id:""}]});
  const result=await readTwitchPublicCatalog({...input,filters:{resource:"games",ids:"14",igdbIds:"987",names:"Name, with comma\nOther"}});
  assert.equal(calls[0].url.pathname,"/helix/games");assert.deepEqual(calls[0].url.searchParams.getAll("name"),["Name, with comma","Other"]);assert.equal(calls[0].url.searchParams.get("igdb_id"),"987");assert.equal(result.items[1].igdbId,null);
  await assert.rejects(readTwitchPublicCatalog({...input,filters:{resource:"games",ids:"27,28"}}),/INVALID_RESPONSE/);
  assert.equal(normalizeTwitchPublicCatalogQuery({resource:"games",ids:Array.from({length:100},(_,i)=>String(i+1)).join(","),names:"Excess"}),null);
});
test("public catalog exact page parameters and live-only guarantee",async t=>{
  const calls=mock(t,{data:[{...search,broadcaster_language:"hu",tags:["Hungarian"],thumbnail_url:photo}],pagination:{cursor:"next"}});
  const result=await readTwitchPublicCatalog({...input,filters:{resource:"search-channels",query:"Game & #",first:"1",liveOnly:"true",after:"a/="}});
  assertRequest(calls,"/search/channels",{query:"Game & #",live_only:"true",first:"1",after:"a/="});assert.equal(result.nextCursor,"next");assert.equal(result.items[0].live,true);
  globalThis.fetch=async()=>Response.json({data:[{...search,is_live:false,broadcaster_language:"hu",tags:[],thumbnail_url:photo}]});
  await assert.rejects(readTwitchPublicCatalog({...input,filters:{resource:"search-channels",query:"Game",liveOnly:"true"}}),/INVALID_RESPONSE/);
  globalThis.fetch=async(url)=>{assert.equal(new URL(url).pathname,"/helix/search/categories");return Response.json({data:[{id:"14",name:"Example",box_art_url:photo}],pagination:{}});};
  assert.equal((await readTwitchPublicCatalog({...input,filters:{resource:"search-categories",query:"E"}})).items[0].id,"14");
  globalThis.fetch=async(url)=>{assert.equal(new URL(url).pathname,"/helix/games/top");assert.equal(new URL(url).searchParams.get("first"),"100");return Response.json({data:[game],pagination:{cursor:"next"}});};
  assert.equal((await readTwitchPublicCatalog({...input,filters:{resource:"top-games",first:"100"}})).nextCursor,"next");
});
test("team catalog verifies named and exact ID results and projects full member rows without team HTML",async t=>{
  const calls=mock(t,{data:[{...team,updated_at:null,users:[{user_id:"15",user_login:"member",user_name:"Member"}]}]});
  const result=await readTwitchPublicCatalog({...input,filters:{resource:"team",teamName:"Sanci_Team"}});
  assertRequest(calls,"/teams",{name:"sanci_team"});assert.equal(result.items[0].memberCount,1);assert.equal(result.items[1].login,"member");assert.doesNotMatch(JSON.stringify(result),/script|unsafe/);
  await assert.rejects(readTwitchPublicCatalog({...input,filters:{resource:"team",target:"19"}}),/INVALID_RESPONSE/);
  assert.equal((await readTwitchPublicCatalog({...input,filters:{resource:"channel-teams"}})).items[0].broadcasterId,input.broadcasterId);
  await assert.rejects(readTwitchPublicCatalog({...input,filters:{resource:"channel-teams",target:"22"}}),/INVALID_RESPONSE/);
});
test("public catalog rejects wrong resource filters and provider failures without leaking diagnostics",async t=>{
  const invalid=[{resource:"channels",after:"cursor"},{resource:"games"},{resource:"team",target:"12",teamName:"two"},{resource:"search-channels",query:"foo",liveOnly:"1"},{resource:"search-categories",query:"\n"},{resource:"top-games",first:"101"},{resource:"team",teamName:"x&foo"},{resource:"channels",ids:"5,5"}];
  let calls=0;t.after(()=>globalThis.fetch=originalFetch);globalThis.fetch=async()=>{calls++;return new Response("secret",{status:429});};
  for(const filters of invalid)await assert.rejects(readTwitchPublicCatalog({...input,filters}),/INVALID_REQUEST/);
  assert.equal(calls,0);await assert.rejects(readTwitchPublicCatalog({...input,filters:{resource:"channels"}}),/RATE_LIMITED/);assert.equal(calls,1);
});

test("public user batch mixes exact logins and IDs, excludes private fields and rejects mismatched or duplicate results",async t=>{
  const row={id:"71",login:"example",display_name:"Example",broadcaster_type:"affiliate",created_at:"2020-01-01T00:00:00Z",profile_image_url:photo,email:"private@example.test",description:"private fixture"};
  const calls=mock(t,{data:[row,{...row,id:"72",login:"other"}]});
  const result=await readTwitchPublicCatalog({...input,filters:{resource:"users",ids:"72",logins:"EXAMPLE"}});
  assertRequest(calls,"/users",{id:"72",login:"example"});
  assert.equal(result.items.length,2);assert.equal(result.items[0].login,"example");
  assert.doesNotMatch(JSON.stringify(result),/email|private|description/);
  for(const filters of [{resource:"users"},{resource:"users",logins:"a,A"},{resource:"users",logins:"a&b"},{resource:"users",ids:"71",after:"cursor"},{resource:"users",ids:Array.from({length:100},(_,i)=>String(i+1)).join(","),logins:"a"}]){
    await assert.rejects(readTwitchPublicCatalog({...input,filters}),/INVALID_REQUEST/);
  }
  assert.equal(calls.length,1);
  await assert.rejects(readTwitchPublicCatalog({...input,filters:{resource:"users",ids:"99,100"}}),/INVALID_RESPONSE/);
  globalThis.fetch=async()=>Response.json({data:[row,row]});
  await assert.rejects(readTwitchPublicCatalog({...input,filters:{resource:"users",ids:"71",logins:"example"}}),/INVALID_RESPONSE/);
});


test("secondary community insight exact scoped read and donation campaign continuity, with per-hop fence", async t=>{
  assert.deepEqual(TWITCH_COMMUNITY_INSIGHTS_SCOPES,{"bits-leaderboard":"bits:read","custom-power-ups":"bits:read",charity:"channel:read:charity","charity-donations":"channel:read:charity","hype-train":"channel:read:hype_train"});
  for(const kind of Object.keys(TWITCH_COMMUNITY_INSIGHTS_SCOPES)){assert.deepEqual(normalizeTwitchCommunityInsightQuery(kind,undefined),{kind});assert.equal(!!normalizeTwitchCommunityInsightQuery(kind,"after +/="),kind==="charity-donations");}
  for(const bad of ["__proto__","constructor","streams","charity-donations "])assert.equal(normalizeTwitchCommunityInsightQuery(bad,undefined),null);
  for(const bad of ["","\x00","x".repeat(4097),null])assert.equal(normalizeTwitchCommunityInsightQuery("charity-donations",bad),null);
  t.after(()=>{globalThis.fetch=originalFetch;});
  let calls=[],fences=0,mode="ready",campaigns=0;
  globalThis.fetch=async (target,options)=>{
    const u=new URL(String(target));calls.push(u.pathname);assert.equal(options.method,"GET");assert.equal(options.headers.Authorization,"Bearer private-token");assert.equal(fences,calls.length);
    assert.equal(u.searchParams.get("broadcaster_id"),"12345");
    if(u.pathname.endsWith("/campaigns")){campaigns++;return Response.json({data:mode==="empty"?[]:[{id:mode==="changed"&&campaigns===2?"new-c":"c-1",broadcaster_id:"12345",charity_name:"Charity",current_amount:money,target_amount:money}]});}
    assert.deepEqual(Object.fromEntries(u.searchParams),{broadcaster_id:"12345",first:"20",after:"old +/="});const d={id:"d-1",campaign_id:mode==="foreign"?"c-2":"c-1",user_id:"999",user_name:"DONOR_PRIVATE",amount:money};return Response.json({data:mode==="duplicate"?[d,d]:[d],pagination:{cursor:mode==="repeated"?"old +/=":"new +/="}});
  };
  const get=()=>readTwitchCommunityInsight({...input,kind:"charity-donations",cursor:"old +/=",beforeProviderRead:async()=>{fences++;}});
  assert.deepEqual(await get(),{items:[{amount:mappedMoney}],nextCursor:"new +/=",campaignId:"c-1"});
  assert.deepEqual(calls,["/helix/charity/campaigns","/helix/charity/donations","/helix/charity/campaigns"]);
  for(const selected of ["changed","foreign","duplicate","repeated"]){mode=selected;calls=[];fences=0;campaigns=0;await assert.rejects(get(),{message:"TWITCH_DISCOVERY_INVALID_RESPONSE"});}
  mode="empty";calls=[];fences=0;campaigns=0;assert.deepEqual(await get(),{items:[],nextCursor:null,campaignId:null});assert.deepEqual(calls,["/helix/charity/campaigns"]);
});

test("tenant catalog admits seventeen exact kinds, with fixed actor and only bounded explicit public lookups",async t=>{
  assert.deepEqual(TWITCH_TENANT_CATALOG_SCOPES,{"content-labels":null,cheermotes:null,"global-emotes":null,"global-badges":null,"chat-color":null,"emote-sets":null,games:null,"top-games":null,"search-channels":null,"released-extension":null,"extension-live-channels":null,"channel-teams":null,team:null,"check-subscription":"user:read:subscriptions","own-profile":null,"followed-channels":"user:read:follows","followed-streams":"user:read:follows"});
  assert.deepEqual(normalizeTwitchTenantCatalogQuery("followed-streams","opaque/=="),{kind:"followed-streams",cursor:"opaque/=="});
  const calls=mock(t,{data:[]});
  for(const [kind,cursor] of [["users",undefined],["__proto__",undefined],["content-labels","next"],["cheermotes","next"],["global-emotes","next"],["global-badges","next"],["followed-channels",""],["followed-streams",null],["followed-streams","a".repeat(4097)],["followed-streams","\u0000"]]){
    assert.equal(normalizeTwitchTenantCatalogQuery(kind,cursor),null);
    await assert.rejects(readTwitchTenantCatalog({...input,kind,cursor}),{message:"TWITCH_DISCOVERY_INVALID_REQUEST"});
  }
  assert.equal(calls.length,0);
  for(const [kind,cursor,query] of [["chat-color",undefined,"99"],["own-profile",undefined,"99"],["channel-teams",undefined,"99"],["emote-sets",undefined,"1,2"],["games",undefined,"foo"],["team","next","99"],["top-games",undefined,"99"],["check-subscription",undefined,"-1"],["search-channels",undefined,"x"],["search-channels",undefined," x "],["search-channels",undefined,"abc\n"]]){
    assert.equal(normalizeTwitchTenantCatalogQuery(kind,cursor,query),null);await assert.rejects(readTwitchTenantCatalog({...input,kind,cursor,query}),/INVALID_REQUEST/);
  }
  assert.deepEqual(normalizeTwitchTenantCatalogQuery("released-extension",undefined,"ext-public"),{kind:"released-extension",query:"ext-public"});
  assert.deepEqual(normalizeTwitchTenantCatalogQuery("extension-live-channels","opaque/=","ext-public"),{kind:"extension-live-channels",cursor:"opaque/=",query:"ext-public"});
  for(const [kind,cursor,query] of [["released-extension",undefined,undefined],["released-extension","next","ext-public"],["released-extension",undefined,"https://evil.test"],["extension-live-channels",undefined,"a,b"],["extension-live-channels","", "ext-public"],["extension-live-channels",undefined," ext-public"]]){
    assert.equal(normalizeTwitchTenantCatalogQuery(kind,cursor,query),null);await assert.rejects(readTwitchTenantCatalog({...input,kind,cursor,query}),/INVALID_REQUEST/);
  }
  assert.deepEqual(normalizeTwitchTenantCatalogQuery("search-channels","opaque/=","example"),{kind:"search-channels",cursor:"opaque/=",query:"example"});assert.equal(calls.length,0);
  assert.deepEqual(await readTwitchTenantCatalog({...input,kind:"content-labels"}),{items:[],nextCursor:null});
  assertRequest(calls,"/content_classification_labels",{locale:"hu-HU"});
});

test("tenant global chat asset text-only catalog rejects duplicated asset IDs and badge versions",async t=>{
  const emoteRow={id:"123",name:"Sample",format:["static"],theme_mode:["dark"],scale:["1.0"],images:{url_1x:"https://evil.test"}};
  const badgeRow={set_id:"sample",versions:[{id:"1",title:"Sample",image_url_2x:"https://static-cdn.jtvnw.net/badges/v1/sample/2"}]};
  const calls=mock(t,{data:[emoteRow]});assert.deepEqual(await readTwitchTenantCatalog({...input,kind:"global-emotes"}),{items:[{id:"123",name:"Sample",formats:["static"]}],nextCursor:null});assertRequest(calls,"/chat/emotes/global",{});
  globalThis.fetch=async()=>Response.json({data:[badgeRow]});assert.deepEqual(await readTwitchTenantCatalog({...input,kind:"global-badges"}),{items:[{setId:"sample",versions:[{id:"1",title:"Sample"}]}],nextCursor:null});
  for(const [kind,data] of [["global-emotes",[emoteRow,emoteRow]],["global-badges",[badgeRow,badgeRow]],["global-badges",[{...badgeRow,versions:[...badgeRow.versions,...badgeRow.versions]}]]]){
    globalThis.fetch=async()=>Response.json({data});await assert.rejects(readTwitchTenantCatalog({...input,kind}),{message:"TWITCH_DISCOVERY_INVALID_RESPONSE"});
  }
});

test("tenant catalog omits Cheermote assets/internal types, follows are bounded and nonadvancing cursors rejected",async t=>{
  const calls=mock(t,{data:[cheer,{type:"display_only",internal_secret:"NEVER_EXPOSE"}]});
  const result=await readTwitchTenantCatalog({...input,kind:"cheermotes"});
  assertRequest(calls,"/bits/cheermotes",{broadcaster_id:"12345"});
  assert.deepEqual(result,{nextCursor:null,items:[{prefix:cheer.prefix,type:cheer.type,order:cheer.order,lastUpdated:iso,isCharitable:cheer.is_charitable,tiers:[{id:"1",minBits:1,canCheer:true,showInBitsCard:true}]}]});
  const followed={broadcaster_id:"15",broadcaster_login:"friend",broadcaster_name:"Friend",followed_at:date};
  const followedStream={id:"16",user_id:"15",user_login:"friend",user_name:"Friend",game_name:"Fortnite",title:"Live",viewer_count:8,started_at:date};
  const label={id:"MatureGame",name:"Játék",description:"Magyar leírás"};
  for(const [kind,data] of [["cheermotes",[cheer,cheer]],["cheermotes",[{...cheer,type:"unknown"}]],["cheermotes",[{...cheer,tiers:[{...cheer.tiers[0],min_bits:0}]}]],["content-labels",[label,label]],["followed-channels",[followed,followed]],["followed-streams",[followedStream,followedStream]],["followed-streams",[followedStream,{...followedStream,id:"17"}]],["followed-channels",Array.from({length:21},(_,i)=>({...followed,broadcaster_id:String(i+100)}))]]){
    globalThis.fetch=async()=>Response.json({data});
    await assert.rejects(readTwitchTenantCatalog({...input,kind}),{message:"TWITCH_DISCOVERY_INVALID_RESPONSE"});
  }
  for(const kind of ["followed-channels","followed-streams"]){
    globalThis.fetch=async()=>Response.json({data:kind==="followed-channels"?[followed]:[followedStream],pagination:{cursor:"same"}});
    await assert.rejects(readTwitchTenantCatalog({...input,kind,cursor:"same"}),{message:"TWITCH_DISCOVERY_INVALID_RESPONSE"});
  }
});

const manageableSettings={title:'Own',bits:100,prompt:'',backgroundColor:'#9147ff',enabled:false,userInputRequired:false,maxPerStream:null,maxPerUserPerStream:null,cooldownSeconds:null,paused:false};
const manageableRow={broadcaster_id:input.broadcasterId,id:'same-power',title:'Own',bits:100,prompt:'',background_color:'#9147FF',is_enabled:false,is_user_input_required:false,max_per_stream_setting:{is_enabled:false,max_per_stream:0},max_per_user_per_stream_setting:{is_enabled:false,max_per_user_per_stream:0},global_cooldown_setting:{is_enabled:false,global_cooldown_seconds:0},is_paused:false,private:'SECRET'};
test('Power-up request normalization has exact typed keys and distinct Bits limits, not local or channel points',()=>{
 assert.deepEqual(normalizePowerUpSettings(manageableSettings),manageableSettings);for(const n of [10,10000])assert.ok(normalizePowerUpSettings({...manageableSettings,bits:n}));for(const n of [9,10001,1.1,'100'])assert.equal(normalizePowerUpSettings({...manageableSettings,bits:n}),null);
 for(const patch of [{title:' '},{title:'a'.repeat(46)},{title:'\u0000'},{prompt:'x'.repeat(201)},{backgroundColor:'red'},{maxPerStream:0},{maxPerUserPerStream:-1},{cooldownSeconds:604801},{enabled:'true'},{userInputRequired:true},{extra:'unsafe'}])assert.equal(normalizePowerUpSettings({...manageableSettings,...patch}),null);
 assert.equal(normalizePowerUpAction({action:'create',settings:{...manageableSettings,paused:true}}),null);
 assert.equal(normalizePowerUpAction({action:'update',id:'same-power',expected:manageableSettings,settings:manageableSettings}),null);
 assert.equal(normalizePowerUpAction({action:'delete',id:'x?broadcaster_id=evil',expected:manageableSettings}),null);
 assert.equal(normalizePowerUpAction({action:'create',settings:manageableSettings,broadcasterId:'other'}),null);
});
test('Power-up helper performs exact own manageable GET and denies foreign, duplicate, malformed and oversized results',async t=>{
 const calls=mock(t,{data:[manageableRow]});let fenced=0;assert.deepEqual(await readManageablePowerUps({...input,beforeProviderRead:async()=>{fenced++;}}),{items:[{id:'same-power',...manageableSettings}]});assert.equal(fenced,1);assert.equal(calls[0].url.pathname,'/helix/bits/custom_power_ups');assert.deepEqual(Object.fromEntries(calls[0].url.searchParams),{broadcaster_id:input.broadcasterId,only_manageable_rewards:'true'});assert.equal(calls[0].options.redirect,'manual');
 for(const data of [[{...manageableRow,broadcaster_id:'999'}],[manageableRow,manageableRow],[{...manageableRow,bits:99999}],[{...manageableRow,is_enabled:1}],Array.from({length:51},(_,i)=>({...manageableRow,id:'id-'+i})),[{...manageableRow,max_per_stream_setting:{is_enabled:true,max_per_stream:0}}]]){globalThis.fetch=async()=>Response.json({data});await assert.rejects(readManageablePowerUps(input),/TWITCH_POWER_UPS_INVALID_RESPONSE/);}
 globalThis.fetch=async()=>Response.json({data:[{...manageableRow,private:'x'.repeat(600000)}]});await assert.rejects(readManageablePowerUps(input),/TWITCH_POWER_UPS_INVALID_RESPONSE/);
 globalThis.fetch=async()=>Response.json({data:[manageableRow],pagination:{cursor:'x'}});await assert.rejects(readManageablePowerUps(input),/TWITCH_POWER_UPS_INVALID_RESPONSE/);
});
test('Power-up write helper requires capability and provider confirms exact changed field payload; no retry on ambiguous response',async t=>{
 t.after(()=>{globalThis.fetch=originalFetch});const calls=[];let beforeReads=0,beforeWrites=0;const changed={...manageableSettings,prompt:'Say hello',userInputRequired:true};const action={action:'update',id:'same-power',expected:manageableSettings,settings:changed};
 globalThis.fetch=async(target,options)=>{calls.push({url:new URL(target),options});if(options.method==='GET')return Response.json({data:[manageableRow]});return Response.json({data:[{...manageableRow,prompt:changed.prompt,is_user_input_required:true}]});};
 await assert.rejects(executePowerUpAction(input,action),/TWITCH_POWER_UPS_INVALID_REQUEST/);assert.equal(calls.length,0);
 const ctx={...input,beforeProviderRead:async()=>{beforeReads++;},beforeProviderWrite:async()=>{beforeWrites++;}};assert.deepEqual(await executePowerUpAction(ctx,action),{ok:true,item:{id:'same-power',...changed}});assert.equal(beforeReads,1);assert.equal(beforeWrites,1);assert.deepEqual(JSON.parse(calls[1].options.body),{prompt:'Say hello',is_user_input_required:true});assert.deepEqual(Object.fromEntries(calls[1].url.searchParams),{broadcaster_id:input.broadcasterId,id:'same-power'});
 let attempts=0;globalThis.fetch=async(_target,opts)=>{if(opts.method==='GET')return Response.json({data:[manageableRow]});attempts++;return Response.json({data:[{...manageableRow,id:'foreign',prompt:'private'}]});};await assert.rejects(executePowerUpAction(ctx,action),/TWITCH_POWER_UPS_RESULT_UNCONFIRMED/);assert.equal(attempts,1);
 globalThis.fetch=async()=>Response.json({data:Array.from({length:50},(_,i)=>({...manageableRow,id:'id-'+i,title:'title-'+i}))});await assert.rejects(executePowerUpAction(ctx,{action:'create',settings:manageableSettings}),/TWITCH_POWER_UPS_CONFLICT/);assert.equal(beforeWrites,2);
});

test("own subscription check distinguishes active free trial, non-trial and legacy unknown without gifter identity",async t=>{
 t.after(()=>{globalThis.fetch=originalFetch;});
 const options={...input,kind:"check-subscription",query:"15"};
 for(const value of [true,false]){
  globalThis.fetch=async()=>Response.json({data:[{...subscription,is_free_trial:value}],pagination:{}});
  const result=await readTwitchDiscovery(options);assert.equal(result.items[0].isFreeTrial,value);assert.doesNotMatch(JSON.stringify(result),/SECRET_GIFTER/);
 }
 globalThis.fetch=async()=>Response.json({data:[subscription],pagination:{}});
 assert.equal(Object.hasOwn((await readTwitchDiscovery(options)).items[0],"isFreeTrial"),false);
 for(const v of ["false",null,1]){
  globalThis.fetch=async()=>Response.json({data:[{...subscription,is_free_trial:v}],pagination:{}});
  await assert.rejects(readTwitchDiscovery(options),/INVALID_RESPONSE/);
 }
});
