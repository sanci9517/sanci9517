import test from "node:test";
import assert from "node:assert/strict";
import {compileChatbotConfig} from "../src/core/chatbot-commands.ts";
import {normalizeChatbotTimer} from "../src/core/chatbot-timers.ts";
import {managedTimerSupported,resolveManagedTimerRotationItem,managedTimerNeedsStream,renderManagedTimerText,managedTimerStreamFinalFence} from "../src/core/twitch-managed-bot-timer-capability.ts";
const now=Date.parse("2030-01-01T00:00:00Z");
const base={id:"test-timer",enabled:true,revision:1,timezone:"UTC",schedule:{kind:"interval",anchorAt:now,intervalSeconds:60},rotation:{mode:"sequential",items:[{id:"one",kind:"text",value:"Hello!"}]}};
const timer=(overrides={})=>{const t=normalizeChatbotTimer({...base,...overrides});assert.ok(t);return t;};
const text=value=>({rotation:{mode:"sequential",items:[{id:"one",kind:"text",value}]}});
const stream={liveState:"live",observedAt:now,gameId:"123",gameName:"Fortnite",startedAt:new Date(now-5401000).toISOString()};
test("managed timer admission permits only normalized stream policies and fixed supported text variables",()=>{
 for(const t of [timer(),timer(text("{{site.url}} {{channel.name}} {{schedule.next}}")),timer({...text("{{site.url}} {{channel.name}} {{schedule.next}}"),livePolicy:"offline-only"}),timer({livePolicy:"live-only"}),timer({livePolicy:"offline-only"}),timer({gameIds:["123"]}),timer({...text("{{stream.game}} · {{stream.uptime}} · {{stream.uptime_human}} · {{stream.uptime_human_en}}"),livePolicy:"live-only"})])assert.equal(managedTimerSupported(t),true);
 for(const t of [timer({gameIds:["123"],livePolicy:"offline-only"}),timer({activity:{windowSeconds:60,minMessages:1,minContributors:0}}),timer({...text("{{stream.game}}"),livePolicy:"offline-only"}),timer({rotation:{mode:"sequential",items:[{id:"one",kind:"command",value:"hello"}]}}),...["{{user.display_name}}","{{command.count}}","{{stream.game}} {{broken}}","{{stream.game","}}","/moderation"].map(v=>timer(text(v)))])assert.equal(managedTimerSupported(t),false);
 assert.equal(managedTimerSupported(timer(text("{{clock.utc_time}}"))),false);
 assert.equal(normalizeChatbotTimer({...base,gameIds:["0"]}),null);
 assert.equal(managedTimerNeedsStream(timer(),"Hello!"),false);assert.equal(managedTimerNeedsStream(timer(),"{{stream.game}}"),true);
});
test("managed fixed stream substitutions fail closed and use a single sample without reinterpretation",()=>{
 const tpl="{{stream.game}} · {{stream.uptime}} · {{ stream.uptime_human }} · {{stream.uptime_human_en}}";
 assert.equal(renderManagedTimerText(tpl,stream,now+1),"Fortnite · 5401 · 1 óra 30 perc 1 mp · 1 hour 30 minutes 1 second");
 assert.equal(renderManagedTimerText(tpl,stream,now+20000),"Fortnite · 5401 · 1 óra 30 perc 1 mp · 1 hour 30 minutes 1 second");
 for(const bad of [undefined,{...stream,liveState:"unknown"},{...stream,liveState:"offline"},{...stream,gameName:null},{...stream,startedAt:"yesterday"},{...stream,startedAt:new Date(now+1000).toISOString()},{...stream,gameName:"a".repeat(500)}])assert.equal(renderManagedTimerText(tpl,bad,now+1),null);
 assert.equal(renderManagedTimerText(tpl,stream,now+30000),null);
 assert.equal(renderManagedTimerText("{{stream.game}}",{...stream,gameName:"/mod test"},now+1),null);
 assert.equal(renderManagedTimerText("Game: {{stream.game}}",{...stream,gameName:"{{user.display_name}}"},now+1),"Game: {{user.display_name}}");
 assert.equal(renderManagedTimerText("Hello!",undefined,now), "Hello!");
 assert.equal(managedTimerStreamFinalFence(timer({gameIds:["999"]}),"Hello!",stream,"site-default","100",now).sql,"0");
 assert.equal(managedTimerStreamFinalFence(timer({livePolicy:"live-only"}),"Hello!",undefined,"site-default","100",now).sql,"0");
});


const reference=(id="command-id",overrides={})=>timer({channelId:"100",rotation:{mode:"sequential",items:[{id:"rotation-id",kind:"command",value:id}]},...overrides});
const config=(changes={},overrides={})=>{
 const result=compileChatbotConfig({siteId:"site-default",platform:"twitch",channelId:"100",botUserId:"200",revision:1,enabled:true,prefix:"!",commands:[{id:"command-id",trigger:"hello",aliases:["hi"],template:"Reusable answer!",...changes}],...overrides});
 assert.equal(result.ok,true,JSON.stringify(result));return result.config;
};
test("timer command references resolve exact ID and revision, with only compatible stream policies",()=>{
 const c=config(),t=reference(),item=t.rotation.items[0];
 assert.equal(managedTimerSupported(t,c),true);
 assert.deepEqual(resolveManagedTimerRotationItem(t,item,c),{itemId:"rotation-id",commandId:"command-id",message:"Reusable answer!"});
 for(const id of ["hello","hi","unknown"])assert.equal(managedTimerSupported(reference(id),c),false);
 for(const overrides of [{revision:2},{channelId:"999"},{enabled:false},{commands:[]}])assert.equal(managedTimerSupported(t,config({},overrides)),false);
 for(const [availability,livePolicy,expected] of [
  ["always","live-only",true],["always","offline-only",true],["live","live-only",true],["offline","offline-only",true],
  ["live","always",false],["live","offline-only",false],["offline","always",false],["offline","live-only",false],
 ])assert.equal(managedTimerSupported(reference("command-id",{livePolicy}),config({availability})),expected);
 const dynamic=config({availability:"live",template:"Currently {{stream.game}} · {{stream.uptime}}" }),live=reference("command-id",{livePolicy:"live-only"});
 assert.equal(managedTimerSupported(live,dynamic),true);
 const resolved=resolveManagedTimerRotationItem(live,live.rotation.items[0],dynamic);
 assert.equal(renderManagedTimerText(resolved.message,stream,now+1),"Currently Fortnite · 5401");
 assert.equal(managedTimerSupported(reference("command-id",{livePolicy:"offline-only"}),config({template:"{{stream.game}}"})),false);
 assert.equal(managedTimerSupported(reference(),config({template:"{{clock.budapest_time}}"})),false);
 assert.equal(renderManagedTimerText("{{clock.utc_iso}}",undefined,now),null);
});
test("managed timer references never bypass native command permissions, cooldowns or contextual requirements",()=>{
 const t=reference();
 for(const changes of [
  {enabled:false},{roles:{anyOf:["moderator"]}},{roles:{allOf:["subscriber"]}},{roles:{noneOf:["vip"]}},{roles:{ownerBypass:true}},
  {argumentPolicy:{fields:[{kind:"word",required:false,maxLength:8}]}},{pointsCost:1},{globalCooldownSeconds:1},{userCooldownSeconds:1},{actionRef:"special"},{replyMode:"reply"},{replyMode:"none",template:null,actionRef:"special"},
 ...["{{user.display_name}}","{{user.roles}}","{{user.login}}","{{user.id}}","{{channel.id}}","{{command.invoked}}","{{stream.title}}","{{stream.category_id}}","{{args.text}}","{{args.count}}","{{args.mention}}","{{command.count}}","{{random.dice}}","{{random.number}}","{{math.add}}","{{math.div}}","{{text.repeat}}","{{math.round}}","{{text.url_encode}}","{{text.url_decode}}","{{channel.followers}}","{{channel.subscribers}}","{{clock.utc_date_hu}}","{{clock.utc_time_hu}}","{{clock.utc_date_en}}","{{clock.utc_time_en}}","{{clock.budapest_date_hu}}","{{clock.budapest_time_hu}}","{{clock.budapest_date_en}}","{{clock.budapest_time_en}}","/moderation"].map(template=>({template})),
 ])assert.equal(managedTimerSupported(t,config(changes)),false,JSON.stringify(changes));
});


test("managed activity timer capability has an independent schema gate and bounded thresholds",()=>{
 const t=timer({activity:{windowSeconds:120,minMessages:3,minContributors:2}});
 assert.equal(managedTimerSupported(t),false);
 assert.equal(managedTimerSupported(t,undefined,true),true);
 assert.equal(managedTimerSupported(timer({activity:{windowSeconds:120,minMessages:2001,minContributors:1}}),undefined,true),false);
 assert.equal(managedTimerSupported(timer({activity:{windowSeconds:120,minMessages:1,minContributors:2001}}),undefined,true),false);
});

test("tenant-owned variables render independently of stream state and never reinterpret substitutions",()=>{
 const tpl="{{channel.name}} {{site.url}} {{schedule.next}}",vars={"channel.name":"creator","site.url":"https://creator.test/","schedule.next":"Nincs meghirdetett Twitch-adás."};
 assert.equal(managedTimerNeedsStream(timer(),tpl),false);
 assert.equal(renderManagedTimerText(tpl,undefined,now,vars),"creator https://creator.test/ Nincs meghirdetett Twitch-adás.");
 assert.equal(renderManagedTimerText(tpl,undefined,now,{"channel.name":"creator"}),null);
 assert.equal(renderManagedTimerText(tpl,undefined,now),null);
 assert.equal(renderManagedTimerText("{{schedule.next}}",undefined,now,{"schedule.next":"{{channel.name}}"}),"{{channel.name}}");
 assert.equal(renderManagedTimerText("{{schedule.next}}",undefined,now,{"schedule.next":"/mod unsafe"}),null);
 assert.equal(renderManagedTimerText(tpl+" {{stream.game}}",undefined,now,vars),null);
 assert.equal(renderManagedTimerText(tpl+" {{stream.game}}",stream,now,vars),"creator https://creator.test/ Nincs meghirdetett Twitch-adás. Fortnite");
 assert.equal(managedTimerSupported(reference("command-id",{livePolicy:"offline-only"}),config({template:tpl})),true);
});

test('exact title timer admission requires fresh lossless live sample and uses a single bounded contradiction fence',()=>{
 const title=' Exact Title ',t=timer({titleEquals:title});
 assert.equal(managedTimerSupported(t),true);assert.equal(managedTimerNeedsStream(t,'Hello!'),true);assert.equal(managedTimerSupported(timer({titleEquals:title,livePolicy:'offline-only'})),false);
 for(const s of [stream,{...stream,titleExact:title.trim()},{...stream,titleExact:title,liveState:'offline'},{...stream,titleExact:title,observedAt:now-30000}])assert.equal(managedTimerStreamFinalFence(t,'Hello!',s,'site-default','100',now).sql,'0');
 const both=managedTimerStreamFinalFence(timer({titleEquals:title,gameIds:['123']}),'{{stream.game}}',{...stream,titleExact:title},'site-default','100',now);
 assert.match(both.sql,/\$\.title/);assert.match(both.sql,/\$\.category_id/);assert.deepEqual(both.args.slice(-2),[title,'123']);assert.equal(both.args.length,7);
});

test("named counter disclosure is command-only and timer reference fails closed",()=>{
 const c=config({template:"{{counter.value}}",counterBinding:{counterId:"wins",discloseToChat:true}});
 assert.equal(managedTimerSupported(reference(),c),false);
 assert.equal(managedTimerSupported(timer(text("{{counter.value}}"))),false);
 assert.equal(resolveManagedTimerRotationItem(reference(),reference().rotation.items[0],c),null);
});
