import test from 'node:test';
import assert from 'node:assert/strict';
import {compileDraft,emptyDraft} from '../src/core/chatbot-workspace.ts';
import {compileManagedWelcomeRule,decodeManagedWelcomeRule,resolveManagedWelcome,MANAGED_WELCOME_RECEIPT_ID,MANAGED_WELCOME_GLOBAL_COOLDOWN_SECONDS,MANAGED_WELCOME_USER_COOLDOWN_SECONDS} from '../src/core/twitch-managed-bot-welcome.ts';
import {serializeManagedCommandConfig,decodeManagedCommandConfig} from '../src/core/twitch-managed-bot-keyword-replies.ts';
const identity={siteId:'site-default',channelId:'100',botUserId:'200'},now=Date.parse('2026-12-26T14:00:00Z');
const flow=(patch={})=>({schemaVersion:1,id:'welcome',enabled:true,trigger:{kind:'chat.welcome'},entry:'reply',nodes:[{id:'reply',kind:'action',action:{kind:'chat.reply',text:'Üdv a chatben!'}}],edges:[],...patch});
const config=compileDraft({...emptyDraft,flows:[flow()]},identity,1);
assert.ok(config.ok);
const binding=config.commands;
const event=(patch={})=>({verified:true,...identity,platform:'twitch',userId:'300',messageId:'message-1',sourceChannelId:null,displayName:'Viewer',text:'Hello',badges:[],occurredAtMs:now,...patch});
test('BR05 rolling welcome is exact one-literal graph and versioned managed snapshot, no first-ever claim',()=>{
 const rule=compileManagedWelcomeRule(flow(),binding);assert.deepEqual(rule,{id:'flow:welcome',message:'Üdv a chatben!'});
 assert.deepEqual(decodeManagedWelcomeRule(rule),rule);
 for(const bad of [{enabled:false},{trigger:{kind:'chat.welcome',reference:'fake'}},{siteId:'other'},{id:'invalid space'},{nodes:[{id:'reply',kind:'action',action:{kind:'chat.reply',text:'{{user.display_name}}'}}]},{nodes:[{id:'reply',kind:'action',action:{kind:'chat.reply',text:'/ban someone'}}]}, {edges:[{from:'reply',to:'reply',when:'success'}]}])assert.equal(compileManagedWelcomeRule(flow(bad),binding),null);
 assert.equal(decodeManagedWelcomeRule({...rule,firstEver:true}),null);
 const old=serializeManagedCommandConfig(binding,[]);assert.ok(!old.includes('managedWelcomeV1'));assert.equal(decodeManagedCommandConfig(JSON.parse(old)).welcomeRule,undefined);
 const withRule=serializeManagedCommandConfig(binding,[],null,null,false,false,null,[],[],rule);assert.deepEqual(decodeManagedCommandConfig(JSON.parse(withRule)).welcomeRule,rule);
 const parsed=JSON.parse(withRule);parsed.commands.push({id:MANAGED_WELCOME_RECEIPT_ID,trigger:'test',template:'literal',enabled:false});assert.equal(decodeManagedCommandConfig(parsed),null);
 assert.equal(MANAGED_WELCOME_USER_COOLDOWN_SECONDS,24*60*60);assert.equal(MANAGED_WELCOME_GLOBAL_COOLDOWN_SECONDS,60);
});
test('BR05 welcome only eligible signed same-tenant ordinary viewer chat; no commands, spam scope or expired event',()=>{
 const rule=compileManagedWelcomeRule(flow(),binding);
 assert.equal(resolveManagedWelcome(rule,binding,event(),now),'Üdv a chatben!');
 for(const bad of [{verified:false},{siteId:'other'},{channelId:'101'},{sourceChannelId:'101'},{userId:'100'},{userId:'200'},{userId:'not-native'},{text:' !unknown'},{text:'/ban'},{text:'  '},{occurredAtMs:now-60000},{occurredAtMs:now+1},{messageId:'mixed space'}])assert.equal(resolveManagedWelcome(rule,binding,event(bad),now),undefined);
 assert.equal(resolveManagedWelcome(rule,{...binding,automationUserIds:['300']},event(),now),undefined);
 assert.equal(resolveManagedWelcome(undefined,binding,event(),now),undefined);
});

test('private legacy flow runtime cannot dispatch managed welcome',async()=>{
 const {createChatbotFlowRun}=await import('../src/core/chatbot-flow-runtime.ts');
 const db={prepare(){throw Error('must not read or write');}};
 const r=await createChatbotFlowRun(db,{verified:true,siteId:'site-default',platform:'twitch',channelId:'100',flowId:'welcome',occurrenceId:'message-1',occurredAtMs:now,expectedRevision:1,trigger:{kind:'chat.welcome'}},now);
 assert.deepEqual(r,{status:'blocked',reason:'MANAGED_WELCOME_ONLY'});
});
