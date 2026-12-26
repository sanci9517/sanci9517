import {compileChatbotConfig} from "../src/core/chatbot-commands.ts";
import assert from "node:assert/strict";
import test from "node:test";
import {compileManagedKeywordGraph,decodeManagedKeywordGraph,resolveManagedKeywordRule,compileManagedCommandFlow,decodeManagedCommandFlow,resolveManagedCommandFlow,MANAGED_KEYWORD_GRAPH_LIMITS} from "../src/core/twitch-managed-bot-keyword-flow.ts";
import {managedKeywordReplyFromFlow} from "../src/core/twitch-managed-bot-keyword-replies.ts";
import {verifyTwitchChatbotEventSub,projectTwitchChatbotEventSub} from "../src/core/twitch-chatbot-eventsub.ts";

const now=Date.parse("2030-01-01T00:00:00Z"),callback="https://example.test/api/integrations/twitch/chatbot/webhook",secret="signed_chat_message_secret_32_chars";
const config={siteId:"site-default",channelId:"100",revision:7,botUserId:"200",automationUserIds:["900"]};
const binding={siteId:config.siteId,broadcasterId:config.channelId,botId:config.botUserId,subscriptionId:"sub-1",callback};
const condition=(id,variable="role.vip",operator="eq",value=true)=>({id,kind:"condition",variable,operator,value});
const next=(from,to,when)=>({from,to,when});
const reply=(id,text)=>({id,kind:"action",action:{kind:"chat.reply",text}});
const stop=id=>({id,kind:"stop"});
const chance=(id,percent)=>({id,kind:"chance",percent});
const graph=(overrides={})=>({schemaVersion:1,id:"greeting",enabled:true,trigger:{kind:"chat.keyword",reference:"Szia"},entry:"check",nodes:[condition("check"),reply("yes","Szia, {{user.display_name}}!"),reply("no","Üdv a chaten!")],edges:[next("check","yes","true"),next("check","no","false")],...overrides});
const staticFlow=(id="fallback",word="szia",text="Tartalék")=>({schemaVersion:1,id,enabled:true,trigger:{kind:"chat.keyword",reference:word},entry:"reply",nodes:[reply("reply",text)],edges:[]});

// Positive runtime fixtures are genuinely HMAC-verified projections rather
// than manually fabricated viewer IDs/roles from a draft preview payload.
async function projected({text="SZIA!",userId="300",displayName="Néző",messageId="msg-1",badges=[],sourceChannelId,when=now}={}){
 const raw=JSON.stringify({subscription:{id:binding.subscriptionId,type:"channel.chat.message",version:"1",status:"enabled",condition:{broadcaster_user_id:binding.broadcasterId,user_id:binding.botId},transport:{method:"webhook",callback}},event:{broadcaster_user_id:binding.broadcasterId,chatter_user_id:userId,chatter_user_name:displayName,chatter_user_login:"viewer",message_id:messageId,message:{text},badges:badges.map(set_id=>({set_id,id:"1",info:""})),...(sourceChannelId===undefined?{}:{source_broadcaster_user_id:sourceChannelId})}});
 const deliveryId="delivery-1",timestamp=new Date(when).toISOString();
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const signature=Buffer.from(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(deliveryId+timestamp+raw))).toString("hex");
 const req=new Request(callback,{method:"POST",headers:{"Twitch-Eventsub-Message-Id":deliveryId,"Twitch-Eventsub-Message-Timestamp":timestamp,"Twitch-Eventsub-Message-Signature":"sha256="+signature,"Twitch-Eventsub-Message-Type":"notification","Twitch-Eventsub-Subscription-Type":"channel.chat.message","Twitch-Eventsub-Subscription-Version":"1"},body:raw});
 return projectTwitchChatbotEventSub(await verifyTwitchChatbotEventSub(req,secret,when),binding);
}
async function event(options){const result=await projected(options);assert.equal(result.kind,"event");return result.event;}
const select=(rules,event,opts={})=>resolveManagedKeywordRule(rules,opts.prefix??"!",event,opts.config??config,opts.now??now);
function compiled(raw=graph()){const result=compileManagedKeywordGraph(raw,config);assert.ok(result);return result;}

// All branches validated, including nonselected branches. Compile and durable
// decode preserve exact tenant/revision/keyword binding and deep immutability.
test("managed keyword graph compiler normalizes and freezes exact activation snapshot",()=>{
 const raw=graph({trigger:{kind:"chat.keyword",reference:"SZABA\u0301LY"},nodes:[condition("check"),reply("yes","  Szia, {{user.display_name}}!  "),reply("no","Üdv!")]});
 const result=compiled(raw);
 assert.equal(result.id,"flow:greeting");assert.equal(result.keyword,"szabály");
 assert.equal(result.flow.siteId,config.siteId);assert.equal(result.flow.channelId,config.channelId);assert.equal(result.flow.revision,7);
 assert.equal(result.flow.nodes[1].action.text,"Szia, {{user.display_name}}!");
 assert.ok(Object.isFrozen(result.flow.edges[0]));assert.ok(Object.isFrozen(result.flow.nodes[1].action));
 raw.nodes[1].action.text="changed draft";
 assert.equal(result.flow.nodes[1].action.text,"Szia, {{user.display_name}}!");
 assert.deepEqual(decodeManagedKeywordGraph(JSON.parse(JSON.stringify(result)),config),result);
 for(const field of [{siteId:"other-site"},{channelId:"999"},{revision:8},{platform:"youtube"}])assert.equal(compileManagedKeywordGraph({...raw,...field},config),null);
 for(const field of [{id:"flow:foreign"},{keyword:"fake"},{flow:{...result.flow,siteId:"site-other"}},{flow:{...result.flow,revision:6}},{unexpected:true}])assert.equal(decodeManagedKeywordGraph({...result,...field},config),null);
 const unnormalized=JSON.parse(JSON.stringify(result));unnormalized.flow.nodes[1].action.text="  Szia! ";assert.equal(decodeManagedKeywordGraph(unnormalized,config),null);
 const unnormalizedKeyword=JSON.parse(JSON.stringify(result));unnormalizedKeyword.flow.trigger.reference="SZABÁLY";assert.equal(decodeManagedKeywordGraph(unnormalizedKeyword,config),null);
});

test("managed graph rejects hidden unsupported branches, action successors, duplicate labels, cycles and fanout",()=>{
 const invalid=[
  graph({trigger:{kind:"chat.command",reference:"hello"}}),graph({enabled:false}),graph({id:"x".repeat(124)}),
  graph({nodes:[condition("check","role.regular"),reply("yes","yes"),reply("no","no")]}),
  graph({nodes:[condition("check","message.text","contains","hello"),reply("yes","yes"),reply("no","no")]}),
  graph({nodes:[condition("check","points.balance","gt",10),reply("yes","yes"),reply("no","no")]}),
  graph({nodes:[condition("check"),reply("yes","yes"),{id:"no",kind:"action",action:{kind:"loyalty.credit",delta:10}}]}),
  graph({nodes:[condition("check"),reply("yes","yes"),{id:"no",kind:"action",action:{kind:"chat.announcement",text:"x",color:"primary"}}]}),
  graph({nodes:[condition("check"),reply("yes","yes"),{id:"no",kind:"delay",seconds:1}]}),
  graph({nodes:[condition("check"),reply("yes","yes"),reply("no","{{message.text}}")]}),
  graph({nodes:[condition("check"),reply("yes","yes"),reply("no","{{user.id}}")]}),
  graph({nodes:[condition("check"),reply("yes","yes"),reply("no","  /timeout someone 60")]}),
  graph({nodes:[condition("check"),reply("yes","yes"),reply("no","bad\u202econtrol")]}),
  graph({nodes:[condition("check"),reply("yes","yes"),reply("no","{{{user.display_name}}}")]}),
  graph({nodes:[condition("check"),reply("yes","yes"),reply("no","yes too")],edges:[next("check","yes","true"),next("check","no","true")]}),
  graph({nodes:[condition("check"),reply("yes","yes"),reply("no","no"),stop("stopped")],edges:[...graph().edges,next("yes","stopped","success")]}),
  graph({nodes:[condition("check"),reply("yes","yes")],edges:[next("check","yes","true"),next("check","check","false")]}),
  graph({nodes:[condition("check"),reply("yes","yes"),stop("no"),stop("unreachable")]}),
  graph({entry:"stop",nodes:[stop("stop")],edges:[]})
 ];
 for(const raw of invalid)assert.equal(compileManagedKeywordGraph(raw,config),null,JSON.stringify(raw));
 const original=compiled();
 assert.equal(decodeManagedKeywordGraph({...original,flow:{...original.flow,nodes:invalid[8].nodes}},config),null,"corrupt saved graph still checks every branch");
 const chain=length=>graph({entry:"n0",nodes:[...Array.from({length:length-1},(_,i)=>condition(`n${i}`)),reply(`n${length-1}`,"terminal")],edges:Array.from({length:length-1},(_,i)=>next(`n${i}`,`n${i+1}`,"true"))});
 assert.ok(compileManagedKeywordGraph(chain(MANAGED_KEYWORD_GRAPH_LIMITS.nodes),config));
 assert.equal(compileManagedKeywordGraph(chain(MANAGED_KEYWORD_GRAPH_LIMITS.nodes+1),config),null);
});

test("managed graph resolves only the selected branch using this signed chat event's badges and exact sender identity",async()=>{
 const result=compiled();
 assert.deepEqual(select([result],await event({badges:["vip"],displayName:"Nézo\u030b"})),{id:"flow:greeting",keyword:"szia",message:"Szia, Néző!"});
 assert.equal(select([result],await event({badges:["moderator"]})).message,"Üdv a chaten!");
 const owner=compiled(graph({nodes:[condition("check","role.owner"),reply("yes","Tulajdonos"),reply("no","Néző")]}));
 assert.equal(select([owner],await event({userId:"100"})).message,"Tulajdonos");
 assert.equal(select([owner],await event({badges:["broadcaster"]})).message,"Néző","owner is derived from exact broadcaster ID, not badge label");
 const subscriber=compiled(graph({nodes:[condition("check","role.subscriber","neq",false),reply("yes","Feliratkozó"),reply("no","Néző")]}));
 for(const badge of ["subscriber","founder"])assert.equal(select([subscriber],await event({badges:[badge]})).message,"Feliratkozó");
 assert.equal(select([subscriber],await event({badges:["vip"]})).message,"Néző");
 const moderator=compiled(graph({nodes:[condition("check","role.moderator"),reply("yes","Moderátor"),reply("no","Néző")]}));
 assert.equal(select([moderator],await event({badges:["moderator"]})).message,"Moderátor");
 assert.equal(select([moderator],await event({badges:[]})).message,"Néző","badges are not cached or promoted from a prior message");
});

test("managed graph chance branches select deterministically by signed message identity, including 0/100 boundaries",async()=>{
 const random=percent=>compiled(graph({nodes:[chance("check",percent),reply("yes","Eggyes"),reply("no","Kettes")]}));
 const current=await event({messageId:"stable-message-1"});
 assert.equal(select([random(0)],current).message,"Kettes");assert.equal(select([random(100)],current).message,"Eggyes");
 const fifty=random(50),first=select([fifty],current).message;
 assert.ok(["Eggyes","Kettes"].includes(first));assert.equal(select([fifty],current).message,first);
 // No persistent choice, receipt or event data is produced by this helper.
 assert.deepEqual(Object.keys(select([fifty],current)).sort(),["id","keyword","message"]);
});

test("saved rule order and command prefix retain precedence; stopped branch never falls through",async()=>{
 const stopped=compiled(graph({nodes:[condition("check"),reply("yes","VIP reply"),stop("no")]}));
 const fallback=managedKeywordReplyFromFlow(staticFlow());assert.ok(fallback);
 const v=await event({text:"Szia!"});assert.equal(select([stopped,fallback],v),undefined);
 assert.equal(select([fallback,stopped],v).message,"Tartalék");
 const hasBadge=await event({badges:["vip"]});assert.equal(select([stopped,fallback],hasBadge).message,"VIP reply");
 for(const text of ["!szia","  !unknown szia","sziaabc","aszia"])assert.equal(select([stopped,fallback],await event({text,badges:["vip"]})),undefined);
 const omitted=compiled(graph({nodes:[condition("check"),reply("yes","VIP only")],edges:[next("check","yes","true")]}));
 assert.equal(select([omitted,fallback],v),undefined);
});

test("managed literal and graph phrase rules share bounded Unicode matching, saved priority and exact tenant binding",async()=>{
 const phrase=compiled(graph({trigger:{kind:"chat.keyword",reference:"  NÉZŐI\u00a0 KÉRDÉS "}}));
 const fallback=managedKeywordReplyFromFlow(staticFlow("fallback","kérdés","Tartalék"));
 assert.equal(phrase.keyword,"nézői kérdés");assert.ok(decodeManagedKeywordGraph(JSON.parse(JSON.stringify(phrase)),config));
 const match=await event({text:"NÉZŐI KÉRDÉS!",badges:["vip"]});
 assert.equal(select([phrase,fallback],match).id,phrase.id);assert.equal(select([fallback,phrase],match).id,fallback.id);
 assert.equal(select([phrase,fallback],await event({text:"Nézői, kérdés"})).id,fallback.id);
 for(const text of ["nézői kérdések","nézői-kérdés","!nézői kérdés","nézői 🧩 kérdés","nezői kérdés"])assert.equal(select([phrase],await event({text,badges:["vip"]})),undefined,text);
 const peer={...config,siteId:"site-peer",channelId:"101"};assert.equal(select([phrase],match,{config:peer}),undefined);
 const peerRule=compileManagedKeywordGraph(graph({trigger:{kind:"chat.keyword",reference:"nézői kérdés"}}),peer);assert.ok(peerRule);assert.equal(peerRule.id,phrase.id);assert.equal(select([peerRule],match),undefined);
 const literal=managedKeywordReplyFromFlow(staticFlow("literal","Nézői kérdés","Szöveg"));assert.equal(literal.keyword,"nézői kérdés");assert.equal(select([literal],match).message,"Szöveg");
});
test("graph output never expands raw chat/user IDs, invalid display names, unsafe slash commands or oversized rendered replies",async()=>{
 const result=compiled(graph({entry:"reply",nodes:[reply("reply","{{user.display_name}}")],edges:[]}));
 assert.equal(select([result],await event({displayName:"ValódiNéző",text:"szia private chat body",userId:"55555"})).message,"ValódiNéző");
 for(const displayName of ["/ban someone","{bad}","\u202eBad","x".repeat(81)])assert.equal(select([result],await event({displayName})),undefined,displayName);
 const long=compiled(graph({entry:"reply",nodes:[reply("reply",`${"x".repeat(450)} {{user.display_name}}`)],edges:[]}));
 assert.equal(select([long],await event({displayName:"x".repeat(80)})),undefined);
 const stillSafe=compiled(graph({entry:"reply",nodes:[reply("reply","Szia!")],edges:[]}));
 assert.equal(select([stillSafe],await event({displayName:"\u202eBad"})).message,"Szia!","invalid unused display name need not suppress static reply");
});

test("managed graph helper rejects foreign, stale, synthetic-not-verified, automation/self and shared-chat inputs",async()=>{
 const result=compiled(),viewer=await event();
 assert.equal((await projected({userId:"200"})).kind,"ignored");
 assert.equal((await projected({sourceChannelId:"999"})).kind,"ignored");
 for(const change of [{verified:false},{siteId:"site-other"},{channelId:"999"},{sourceChannelId:"999"},{userId:"200"},{userId:"900"},{occurredAtMs:now+1},{occurredAtMs:now-60000},{badges:["bad badge"]}])
  assert.equal(select([result],{...viewer,...change}),undefined,JSON.stringify(change));
 assert.equal(select([result],viewer,{config:{...config,revision:8}}),undefined);
 assert.equal(select([result],await event({userId:"900"})),undefined);
});

test("managed keyword supports signed UTC minute windows and bounded canonical self-points conditions",async()=>{
 const timed=compiled(graph({nodes:[condition("check","clock.minute","gte",60),reply("yes","After 01:00 UTC"),reply("no","Before 01:00 UTC")]}));
 const v=await event();
 assert.equal(select([timed],v).message,"Before 01:00 UTC");
 // Same event's captured time, unaffected by dispatch delay.
 assert.equal(select([timed],await event({when:now+3600000}),{now:now+3600010}).message,"After 01:00 UTC");
 const raw=graph({nodes:[condition("check","points.balance","gte",6),reply("yes","Member reward info"),reply("no","Keep collecting points")]});
 const enabled={...config,loyaltyEnabled:true},reward=compileManagedKeywordGraph(raw,enabled);
 assert.ok(reward);assert.equal(compileManagedKeywordGraph(raw,config),null);assert.equal(decodeManagedKeywordGraph(reward,config),null);
 assert.ok(decodeManagedKeywordGraph(reward,enabled));
 for(const balance of [undefined,-1,1000001,Infinity,6.1])assert.equal(resolveManagedKeywordRule([reward],"!",v,enabled,now,balance),undefined);
 assert.equal(resolveManagedKeywordRule([reward],"!",v,enabled,now,5).message,"Keep collecting points");
 assert.equal(resolveManagedKeywordRule([reward],"!",v,enabled,now,6).message,"Member reward info");
 for(const bad of [condition("check","points.balance","gt",1000001),condition("check","clock.minute","gte",1440),condition("check","points.balance","contains",6)])assert.equal(compileManagedKeywordGraph(graph({nodes:[bad,reply("yes","yes"),reply("no","no")]}),enabled),null);
 assert.equal(compileManagedKeywordGraph(graph({nodes:[condition("check","points.balance","gte",6),reply("yes","{{points.balance}}"),reply("no","no")]}),enabled),null,"condition-only: no new raw balance interpolation");
});

test("managed command graph exact opt-in binds native aliases, deterministic chance and signed UTC minute; denies balance and cross-scope",async()=>{
 const normalized=compileChatbotConfig({...config,platform:"twitch",enabled:true,prefix:"!",commands:[{id:"greet",trigger:"hello",aliases:["hi"],enabled:true,replyMode:"none",template:null,actionRef:"flow:greeting"}]});
 assert.ok(normalized.ok);const c=normalized.config;
 const raw=graph({trigger:{kind:"chat.command",reference:"greet"},nodes:[condition("check","clock.minute","gte",60),reply("yes","After UTC"),reply("no","Before UTC")]});
 const timed=compileManagedCommandFlow(raw,c);assert.ok(timed);
 assert.deepEqual(decodeManagedCommandFlow(JSON.parse(JSON.stringify(timed)),c),timed);
 assert.equal(resolveManagedCommandFlow(timed,c,await event({text:"!hi"}),now),"Before UTC");
 assert.equal(resolveManagedCommandFlow(timed,c,await event({text:"!HELLO",when:now+3600000}),now+3600010),"After UTC");
 assert.equal(resolveManagedCommandFlow(timed,c,await event({text:"!unknown"}),now),undefined);
 assert.equal(resolveManagedCommandFlow(timed,c,{...await event({text:"!hi"}),siteId:"site-other"},now),undefined);
 const chanceRule=compileManagedCommandFlow({...raw,nodes:[chance("check",100),reply("yes","Yes"),stop("no")]},c);assert.ok(chanceRule);
 const same=await event({text:"!hi",messageId:"same"});assert.equal(resolveManagedCommandFlow(chanceRule,c,same,now),"Yes");assert.equal(resolveManagedCommandFlow(chanceRule,c,same,now+5),"Yes");
 assert.equal(compileManagedCommandFlow({...raw,nodes:[condition("check","points.balance","gte",1),reply("yes","yes"),reply("no","no")]},c),null);
 assert.equal(decodeManagedCommandFlow({...timed,commandId:"other"},c),null);
});
