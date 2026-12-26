import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeChatbotKeywordAliases,chatbotKeywordCandidates} from '../src/core/chatbot-keywords.ts';
import {compileDraft,emptyDraft} from '../src/core/chatbot-workspace.ts';
import {managedKeywordAliasesFromFlow,managedKeywordReplyFromFlow,serializeManagedCommandConfig,decodeManagedCommandConfig} from '../src/core/twitch-managed-bot-keyword-replies.ts';
import {resolveManagedKeywordRule} from '../src/core/twitch-managed-bot-keyword-flow.ts';
const id={siteId:'site-default',channelId:'100',botUserId:'200'},now=Date.parse('2026-12-27T00:00:00Z');
const flow=(id,kind,reference,text)=>({schemaVersion:1,id,enabled:true,trigger:{kind,reference},entry:'reply',nodes:[{id:'reply',kind:'action',action:{kind:'chat.reply',text}}],edges:[]});
const group=flow('group','chat.keyword.any',' SZIA | Jo\u0301 este\u0301t | hello ','Welcome!');
const single=flow('single','chat.keyword','szia','Hi!');
const compiled=compileDraft({...emptyDraft,flows:[group,single]},id,1);assert.ok(compiled.ok);
const binding={...compiled.commands,loyaltyEnabled:false};
const event=(text)=>({verified:true,...id,platform:'twitch',userId:'300',messageId:'message-1',sourceChannelId:null,displayName:'Viewer',text,badges:[],occurredAtMs:now});
test('BR05 literal grouped keyword aliases normalize NFC, preserve accent distinctions, reject ambiguity and invalid regex',()=>{
 assert.deepEqual(normalizeChatbotKeywordAliases(group.trigger.reference),['szia','jó estét','hello']);
 for(const bad of ['one','one | ONE','one |','| two','one | .+','one | /ban','one | two\nthree','one |  two  | two','one | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9','one | '+('a'.repeat(41))])assert.equal(normalizeChatbotKeywordAliases(bad),null,bad);
 assert.equal(compiled.draft.flows[0].trigger.reference,'szia | jó estét | hello');
 assert.ok(chatbotKeywordCandidates('Jó estét!').has('jó estét'));
 assert.ok(!chatbotKeywordCandidates('Jó, estét').has('jó estét'));
});
test('BR05 alias-group and literal rules preserve saved order in immutable V3, old envelopes stay strict',()=>{
 const g=managedKeywordAliasesFromFlow(compiled.draft.flows[0]),s=managedKeywordReplyFromFlow(compiled.draft.flows[1]);assert.ok(g&&s);assert.deepEqual(g.aliases,['szia','jó estét','hello']);
 const clean=compiled.commands;const v1=serializeManagedCommandConfig(clean,[s]);assert.ok(v1.includes('managedKeywordRepliesV1'));assert.equal(decodeManagedCommandConfig(JSON.parse(v1)).keywordReplies.length,1);
 const v3=serializeManagedCommandConfig(clean,[s,g]);assert.ok(v3.includes('managedKeywordRulesV3'));const decoded=decodeManagedCommandConfig(JSON.parse(v3));assert.deepEqual(decoded.keywordReplies,[s,g]);
 assert.equal(resolveManagedKeywordRule(decoded.keywordReplies,'!',event('SZIA hello'),binding,now).message,'Hi!');
 assert.equal(resolveManagedKeywordRule([g,s],'!',event('SZIA hello'),binding,now).message,'Welcome!');
 assert.equal(resolveManagedKeywordRule([g],'!',event('Jó estét!'),binding,now).message,'Welcome!');
 for(const msg of ['!szia','sziasztok','Jó, estét','jo estet','helloworld'])assert.equal(resolveManagedKeywordRule([g],'!',event(msg),binding,now),undefined,msg);
 const forged=JSON.parse(v3);forged.managedKeywordRulesV3[1].aliases.push('más');assert.equal(decodeManagedCommandConfig(forged),null);
 const wrong=JSON.parse(v3);wrong.managedKeywordRepliesV1=wrong.managedKeywordRulesV3;delete wrong.managedKeywordRulesV3;assert.equal(decodeManagedCommandConfig(wrong),null);
 assert.equal(managedKeywordAliasesFromFlow({...group,nodes:[{id:'reply',kind:'action',action:{kind:'chat.reply',text:'{{user.display_name}}'}}]}),null);
});
test('private legacy flow runtime cannot dispatch managed alias-group trigger',async()=>{
 const {createChatbotFlowRun}=await import('../src/core/chatbot-flow-runtime.ts');
 const r=await createChatbotFlowRun({prepare(){throw Error('must not access DB');}},{verified:true,siteId:'site-default',channelId:'100',flowId:'group',occurrenceId:'message-1',occurredAtMs:now,expectedRevision:1,trigger:{kind:'chat.keyword.any',reference:'szia | hello'}},now);
 assert.deepEqual(r,{status:'blocked',reason:'MANAGED_KEYWORD_ALIASES_ONLY'});
});
