import test from "node:test";
import assert from "node:assert/strict";
import {normalizeChatbotTimer} from "../src/core/chatbot-timers.ts";
import {managedTimerSupported,managedTimerNeedsStream,renderManagedTimerText,managedTimerStreamFinalFence} from "../src/core/twitch-managed-bot-timer-capability.ts";
const now=Date.parse("2030-01-01T00:00:00Z");
const base={id:"test-timer",enabled:true,revision:1,timezone:"UTC",schedule:{kind:"interval",anchorAt:now,intervalSeconds:60},rotation:{mode:"sequential",items:[{id:"one",kind:"text",value:"Hello!"}]}};
const timer=(overrides={})=>{const t=normalizeChatbotTimer({...base,...overrides});assert.ok(t);return t;};
const text=value=>({rotation:{mode:"sequential",items:[{id:"one",kind:"text",value}]}});
const stream={liveState:"live",observedAt:now,gameId:"123",gameName:"Fortnite",startedAt:new Date(now-5401000).toISOString()};
test("managed timer admission permits only normalized stream policies and fixed supported text variables",()=>{
 for(const t of [timer(),timer({livePolicy:"live-only"}),timer({livePolicy:"offline-only"}),timer({gameIds:["123"]}),timer({...text("{{stream.game}} · {{stream.uptime}} · {{stream.uptime_human}}"),livePolicy:"live-only"})])assert.equal(managedTimerSupported(t),true);
 for(const t of [timer({gameIds:["123"],livePolicy:"offline-only"}),timer({activity:{windowSeconds:60,minMessages:1,minContributors:0}}),timer({...text("{{stream.game}}"),livePolicy:"offline-only"}),timer({rotation:{mode:"sequential",items:[{id:"one",kind:"command",value:"hello"}]}}),...["{{user.display_name}}","{{channel.name}}","{{command.count}}","{{stream.game}} {{broken}}","{{stream.game","}}","/moderation"].map(v=>timer(text(v)))])assert.equal(managedTimerSupported(t),false);
 assert.equal(normalizeChatbotTimer({...base,gameIds:["0"]}),null);
 assert.equal(managedTimerNeedsStream(timer(),"Hello!"),false);assert.equal(managedTimerNeedsStream(timer(),"{{stream.game}}"),true);
});
test("managed fixed stream substitutions fail closed and use a single sample without reinterpretation",()=>{
 const tpl="{{stream.game}} · {{stream.uptime}} · {{ stream.uptime_human }}";
 assert.equal(renderManagedTimerText(tpl,stream,now+1),"Fortnite · 5401 · 1 óra 30 perc 1 mp");
 assert.equal(renderManagedTimerText(tpl,stream,now+20000),"Fortnite · 5401 · 1 óra 30 perc 1 mp");
 for(const bad of [undefined,{...stream,liveState:"unknown"},{...stream,liveState:"offline"},{...stream,gameName:null},{...stream,startedAt:"yesterday"},{...stream,startedAt:new Date(now+1000).toISOString()},{...stream,gameName:"a".repeat(500)}])assert.equal(renderManagedTimerText(tpl,bad,now+1),null);
 assert.equal(renderManagedTimerText(tpl,stream,now+30000),null);
 assert.equal(renderManagedTimerText("{{stream.game}}",{...stream,gameName:"/mod test"},now+1),null);
 assert.equal(renderManagedTimerText("Game: {{stream.game}}",{...stream,gameName:"{{user.display_name}}"},now+1),"Game: {{user.display_name}}");
 assert.equal(renderManagedTimerText("Hello!",undefined,now), "Hello!");
 assert.equal(managedTimerStreamFinalFence(timer({gameIds:["999"]}),"Hello!",stream,"site-default","100",now).sql,"0");
 assert.equal(managedTimerStreamFinalFence(timer({livePolicy:"live-only"}),"Hello!",undefined,"site-default","100",now).sql,"0");
});
