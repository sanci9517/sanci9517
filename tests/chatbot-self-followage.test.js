import test from 'node:test';
import assert from 'node:assert/strict';
import {selfFollowAgeSeconds,formatSelfFollowAge} from '../src/core/chatbot-followage.ts';
import {compileChatbotConfig,evaluateChatbotCommand} from '../src/core/chatbot-commands.ts';
import {compileDraft,emptyDraft} from '../src/core/chatbot-workspace.ts';
import {createChatbotPortableBundle,previewChatbotPortableImport} from '../public/admin-chatbot-import.js';
const now=Date.parse('2026-12-27T01:00:00Z'),identity={siteId:'site-default',channelId:'100',botUserId:'200'};
const command={id:'followage',trigger:'followage',template:'Követési időd: {{user.follow_age}}',followAgeDisclosure:true,replyMode:'reply',globalCooldownSeconds:10,userCooldownSeconds:60};
const compile=patch=>compileChatbotConfig({...identity,platform:'twitch',revision:1,enabled:true,prefix:'!',commands:[{...command,...patch}]});
const evt=text=>({verified:true,...identity,platform:'twitch',userId:'300',messageId:'m',text,badges:[],occurredAtMs:now});
const ctx={nowMs:now,liveStatus:'unknown',remainingMessageBudget:1};
test('self follow age uses strict signed UTC instant duration, bounded Hungarian rendering',()=>{
 assert.equal(selfFollowAgeSeconds('2026-12-23T23:50:00Z',now),3*86400+4200);
 assert.equal(formatSelfFollowAge(3*86400+4200),'3 nap 1 óra 10 perc');
 assert.equal(formatSelfFollowAge(59),'0 perc');
 assert.equal(selfFollowAgeSeconds('2026-12-27T00:59:59.000000001Z',now),0);
 for(const bad of [null,'','2026-02-29T00:00:00Z','2026-04-31T00:00:00Z','2026-12-27T01:00:00.000000001Z','2026-12-27T01:00:01Z','2026-12-26T01:00:00+00:00','2026-12-26T01:00Z','2026-12-26T01:00:60Z','0001-01-01T00:00:00Z'])assert.equal(selfFollowAgeSeconds(bad,now),null,String(bad));
 for(const bad of [undefined,null,NaN,-1,1.1,'100',4_200_000_001])assert.equal(formatSelfFollowAge(bad),null);
 assert.equal(selfFollowAgeSeconds('2026-12-27T01:00:00Z',undefined),null);
});
test('self-only command requires explicit disclosure and exact free reply shape; no arguments or fabricated missing value',()=>{
 const valid=compile({});assert.ok(valid.ok,JSON.stringify(valid));
 assert.deepEqual(compileChatbotConfig(JSON.parse(JSON.stringify(valid.config))),valid);
 const c=valid.config;
 const positive=evaluateChatbotCommand(c,evt('!followage'),{...ctx,variables:{'user.follow_age':259200}});
 assert.equal(positive.status,'ready');assert.equal(positive.intent.message,'Követési időd: 3 nap');
 for(const [text,variables] of [['!followage @other',{'user.follow_age':259200}],['!followage',{}],['!followage',{'user.follow_age':'3 nap'}]])assert.notEqual(evaluateChatbotCommand(c,evt(text),{...ctx,variables}).status,'ready');
 for(const bad of [{followAgeDisclosure:undefined},{followAgeDisclosure:false},{template:'literal'},{template:'{{user.follow_age}} {{args[0]}}'},{pointsCost:1},{actionRef:'action'},{trigger:'followage other'},{aliases:['follow']},{replyMode:'chat'},{availability:'live'},{globalCooldownSeconds:9},{userCooldownSeconds:59},{publicListed:true},{argumentPolicy:{fields:[]}}])assert.equal(compile(bad).ok,false,JSON.stringify(bad));
 const draft={...structuredClone(emptyDraft),commands:c.commands};assert.equal(compileDraft(draft,identity,1).ok,true);
 const timer={id:'timer',enabled:false,timezone:'UTC',schedule:{kind:'interval',anchorAt:now,intervalSeconds:60},rotation:{mode:'sequential',items:[{id:'one',kind:'command',value:'followage'}]}};
 const flow={schemaVersion:1,id:'flow',enabled:false,trigger:{kind:'chat.command',reference:'followage'},entry:'reply',nodes:[{id:'reply',kind:'action',action:{kind:'chat.reply',text:'Hi'}}],edges:[]};
 for(const patch of [{timers:[timer]},{flows:[flow]}])assert.ok(compileDraft({...draft,...patch},identity,1).errors.includes('SELF_FOLLOWAGE_DEPENDENCY_UNSUPPORTED'));
});
test('explicit self follow disclosure is excluded from all portable command formats',()=>{
 const draft={...structuredClone(emptyDraft),commands:[command]};
 for(const version of [1,2,3]){
  const r=createChatbotPortableBundle(draft,{version});assert.ok(r.ok,JSON.stringify(r));assert.equal(r.bundle.commands.length,0);assert.doesNotMatch(r.text,/follow_age|followAgeDisclosure/);
 }
 const clean=createChatbotPortableBundle({...draft,commands:[{id:'plain',trigger:'plain',template:'Plain'}]},{version:3});assert.ok(clean.ok);
 clean.bundle.commands[0].template='{{user.follow_age}}';clean.bundle.commands[0].followAgeDisclosure=true;
 const denied=previewChatbotPortableImport(JSON.stringify(clean.bundle),structuredClone(emptyDraft));assert.ok(!denied.ok||!denied.additions.commands.length);
});
