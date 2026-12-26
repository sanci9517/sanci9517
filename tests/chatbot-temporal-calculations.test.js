import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeChatbotTimeTarget,renderChatbotTemporal} from '../public/admin-chatbot-arguments.js';
import {compileChatbotConfig,evaluateChatbotCommand} from '../src/core/chatbot-commands.ts';
import {compileDraft,emptyDraft} from '../src/core/chatbot-workspace.ts';
const now=Date.parse('2026-03-29T01:30:00Z'),identity={siteId:'site-default',channelId:'100',botUserId:'200'};
const compile=cmd=>compileChatbotConfig({...identity,platform:'twitch',revision:1,enabled:true,prefix:'!',commands:[{id:'date',trigger:'date',template:'{{time.until}}',...cmd}]});
const evt=text=>({verified:true,siteId:identity.siteId,platform:'twitch',channelId:identity.channelId,userId:'300',messageId:'m',text,badges:[],occurredAtMs:now});
const ctx={nowMs:now+1000,liveStatus:'unknown',remainingMessageBudget:1};
test('explicit offset and civil date validation, no local DST guesses or rollover',()=>{
 assert.equal(normalizeChatbotTimeTarget('2026-03-29T03:30+02:00'),'2026-03-29T01:30:00Z');
 assert.equal(normalizeChatbotTimeTarget('2000-02-29T23:59:59Z'),'2000-02-29T23:59:59Z');
 for(const bad of ['2026-02-29T00:00Z','2026-04-31T00:00Z','2026-03-29T02:30','2026-03-29T24:00Z','2026-03-29T03:30-00:00','2026-03-29T03:30+14:30','2026-03-29T03:30:60Z','2026-03-29T03:30Z extra','1970-01-01T00:00+01:00','2100-02-29T00:00Z'])assert.equal(normalizeChatbotTimeTarget(bad),null,bad);
});
test('bounded event clock countdown and elapsed, explicit past/future status',()=>{
 assert.equal(renderChatbotTemporal('time.until',now,'2026-03-30T01:30Z'),'1 nap');
 assert.equal(renderChatbotTemporal('time.since',now,'2026-03-28T00:29:30Z'),'1 nap 1 óra 30 mp');
 assert.equal(renderChatbotTemporal('time.until',now,'2026-03-28T00:00Z'),'lejárt');
 assert.equal(renderChatbotTemporal('time.since',now,'2026-03-30T00:00Z'),'még nem kezdődött');
 assert.equal(renderChatbotTemporal('time.until',now,'2026-03-29T01:30Z'),'0 mp');
 assert.equal(renderChatbotTemporal('time.until',now+999,'2026-03-29T01:30:01Z'),'1 mp');
 assert.equal(renderChatbotTemporal('time.since',now+999,'2026-03-29T01:30Z'),'0 mp');
 assert.equal(renderChatbotTemporal('time.until',undefined,'2026-03-30T01:30Z'),null);
});
test('fixed target canonical command or explicit argument; missing signed timestamp no processing-time fallback',()=>{
 const dynamic=compile({});assert.ok(dynamic.ok);const fixed=compile({timeTarget:'2026-03-30T03:30+02:00'});assert.ok(fixed.ok);
 assert.equal(fixed.config.commands[0].timeTarget,'2026-03-30T01:30:00Z');
 assert.equal(evaluateChatbotCommand(dynamic.config,evt('!date 2026-03-30T01:30Z'),ctx).intent.message,'1 nap');
 assert.equal(evaluateChatbotCommand(fixed.config,evt('!date'),ctx).intent.message,'1 nap');
 for(const [config,event] of [[dynamic.config,evt('!date')],[fixed.config,evt('!date 2026-03-31T01:30Z')],[fixed.config,{...evt('!date'),occurredAtMs:undefined}],[dynamic.config,evt('!date 2026-03-29T02:30')]])assert.notEqual(evaluateChatbotCommand(config,event,ctx).status,'ready');
 for(const bad of [{pointsCost:1},{actionRef:'action'},{trigger:'date next'},{availability:'live'},{argumentPolicy:{fields:[]}},{timeTarget:'invalid'},{template:'{{time.until}} {{args.text}}'},{template:'plain',timeTarget:'2026-03-30T01:30Z'}])assert.equal(compile(bad).ok,false);
 const draft={...structuredClone(emptyDraft),commands:fixed.config.commands};assert.equal(compileDraft(draft,identity,1).ok,true);
 const timer={id:'timer',enabled:false,timezone:'UTC',schedule:{kind:'interval',anchorAt:now,intervalSeconds:60},rotation:{mode:'sequential',items:[{id:'one',kind:'command',value:'date'}]}};
 assert.ok(compileDraft({...draft,timers:[timer]},identity,1).errors.includes('TEMPORAL_DEPENDENCY_UNSUPPORTED'));
});
