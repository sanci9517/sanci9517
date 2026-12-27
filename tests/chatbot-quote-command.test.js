import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compileDraft,emptyDraft,simulateDraft} from '../src/core/chatbot-workspace.ts';
import {readQuoteCommandEvidence,quoteCommandEvidenceValid,quoteCommandFinalFence} from '../src/core/chatbot-quote-command-context.ts';
import {checkChatbotCommandArgumentPolicy} from '../src/core/chatbot-commands.ts';
const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',peer='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const identity={siteId:'site-default',channelId:'100',botUserId:'200'};
const base={id:'quote',trigger:'quote',enabled:true,template:'{{random.choice}}',globalCooldownSeconds:5,userCooldownSeconds:15,quoteBinding:{quotes:[{quoteId:id,revision:1}],discloseToChat:true}};
const draft=c=>({...emptyDraft,commands:[c]});
test('quote command compiler accepts only exact own revision references, no public catalogue, arbitrary text, args or executable actions',()=>{
 const result=compileDraft(draft(base),identity,1);assert.equal(result.ok,true);
 assert.equal(checkChatbotCommandArgumentPolicy(result.commands.commands[0],{trigger:'quote',args:[],argsText:''}),true);
 assert.equal(checkChatbotCommandArgumentPolicy(result.commands.commands[0],{trigger:'quote',args:['viewer'],argsText:'viewer'}),false);
 for(const bad of [{template:'hello'},{template:'{{args.text}}'},{publicListed:true},{pointsCost:1},{globalCooldownSeconds:0},{userCooldownSeconds:0},{aliases:['q']},{replyPool:['one','two']},{quoteBinding:{quotes:[{quoteId:id,revision:1}],discloseToChat:false}},{quoteBinding:{quotes:[{quoteId:id,revision:0}],discloseToChat:true}},{quoteBinding:{quotes:[{quoteId:id,revision:1},{quoteId:id,revision:2}],discloseToChat:true}},{quoteBinding:{quotes:[{quoteId:id,revision:1,text:'SECRET'}],discloseToChat:true}}])assert.equal(compileDraft(draft({...base,...bad}),identity,1).ok,false,JSON.stringify(bad));
 const simulation=simulateDraft(draft({...base,enabled:true}),identity.siteId,1,'!quote',[],'unknown');assert.equal(simulation.command.status,'ready');assert.equal(simulation.command.intent.message,'Minta idézet (csak szimuláció).');
});
test('quote evidence requires current exact selected revisions and issued tenant-specific proof, no database when gated off',async()=>{
 const c=compileDraft(draft(base),identity,1).commands.commands[0];let reads=0;
 const env={SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',CREATOR_QUOTE_LIBRARY_READY:'enabled',TWITCH_MANAGED_BOT_QUOTE_COMMAND_READY:'enabled',DB:{prepare(sql){reads++;assert.match(sql,/q.state='active'/);return {bind(site,...args){assert.equal(site,identity.siteId);assert.deepEqual(args,[id,1]);return {all:async()=>({results:[{quote_id:id,revision:1,quote_text:'Alpha'}]})}}}}}};
 assert.equal(await readQuoteCommandEvidence({...env,TWITCH_MANAGED_BOT_QUOTE_COMMAND_READY:undefined},identity.siteId,c),undefined);assert.equal(reads,0);
 const proof=await readQuoteCommandEvidence(env,identity.siteId,c);assert.equal(proof.text,'Alpha');assert.equal(quoteCommandEvidenceValid(proof,identity.siteId,c),true);assert.equal(quoteCommandEvidenceValid({...proof},identity.siteId,c),false);assert.equal(quoteCommandEvidenceValid(proof,'site-other',c),false);assert.equal(quoteCommandEvidenceValid(proof,identity.siteId,c,'private'),false);
 assert.equal(await readQuoteCommandEvidence(env,identity.siteId,c,'private'),undefined);const privateProof=await readQuoteCommandEvidence({...env,TWITCH_PRIVATE_BOT_QUOTE_COMMAND_READY:'enabled'},identity.siteId,c,'private');assert.equal(quoteCommandEvidenceValid(privateProof,identity.siteId,c,'private'),true);assert.equal(quoteCommandEvidenceValid(privateProof,identity.siteId,c),false);
 assert.equal(quoteCommandFinalFence(proof,identity.siteId,c).args.at(-1),'Alpha');
 assert.equal(quoteCommandFinalFence(proof,identity.siteId,{...c,quoteBinding:{quotes:[{quoteId:peer,revision:1}],discloseToChat:true}}).sql,'0');
});
