import test from 'node:test';
import assert from 'node:assert/strict';
import {chatbotChoiceOptions,sampleChatbotEntertainmentVariables,parseChatbotCommand,renderChatbotTemplate} from '../src/core/chatbot-commands.ts';
import {emptyDraft,simulateDraft} from '../src/core/chatbot-workspace.ts';
const names=new Set(['random.choice','random.dice']);
test('bounded choices permit multiword Unicode text but reject biased, invalid and slash options',()=>{
 assert.deepEqual(chatbotChoiceOptions('pizza | jó hamburger | 🍕'),['pizza','jó hamburger','🍕']);
 for(const v of ['one','a||b','a | A','a | /ban','a | b\u202e','a | '+ 'x'.repeat(121),Array.from({length:11},(_,i)=>'option'+i).join('|')])assert.equal(chatbotChoiceOptions(v),null);
});
test('unbiased bounded sampling, no random operation for static templates',()=>{
 const parsed=parseChatbotCommand('!choose a | b | c');let words=[4294967295,4,0];assert.deepEqual(sampleChatbotEntertainmentVariables(parsed,names,()=>words.shift()),{'random.choice':'b','random.dice':1});
 assert.deepEqual(sampleChatbotEntertainmentVariables(parsed,names,()=>4294967295),{});
 assert.deepEqual(sampleChatbotEntertainmentVariables(parsed,new Set(),()=>assert.fail()),{});
});
test('dice and choice render typed, nonrecursive and bounded values; simulation is deterministic',()=>{
 const event={displayName:'test'},parsed=parseChatbotCommand('!choose x | y');
 const ctx={nowMs:1,liveStatus:'unknown',variables:{'random.dice':6,'random.choice':'{{random.dice}}'}};
 assert.deepEqual(renderChatbotTemplate('{{random.choice}} {{random.dice}}',event,parsed,ctx),{ok:true,message:'{{random.dice}} 6'});
 assert.equal(renderChatbotTemplate('{{random.dice}}',event,parsed,{...ctx,variables:{'random.dice':7}}).ok,false);
 const draft={...emptyDraft,commands:[{id:'choice',trigger:'choose',template:'{{random.choice}} / {{random.dice}}',enabled:true}]};
 const r=simulateDraft(draft,'site-default',1,'!choose x | y',[],'unknown',1700000000000);
 assert.equal(r.command.intent.message,'x / 4');assert.equal(r.simulationOnly,true);
 assert.equal(simulateDraft(draft,'site-default',1,'!choose x',[],'unknown',1700000000000).command.status,'blocked');
});

test('calculation simulation is explicitly synthetic, deterministic, and never invents missing args',()=>{
 const draft={...emptyDraft,commands:[{id:'calc',trigger:'calc',template:'{{random.number}} {{math.div}}',enabled:true},{id:'repeat',trigger:'repeat',template:'{{text.repeat}}',enabled:true}]};
 for(let i=0;i<5;i++){const r=simulateDraft(draft,'site-default',1,'!calc 2 4',[],'unknown',1700000000000);assert.equal(r.command.intent.message,'2 0.5');assert.equal(r.simulationOnly,true);}
 assert.equal(simulateDraft(draft,'site-default',1,'!calc 4 2',[],'unknown',1700000000000).command.status,'blocked');
 assert.equal(simulateDraft(draft,'site-default',1,'!calc 2',[],'unknown',1700000000000).command.status,'blocked');
 assert.equal(simulateDraft(draft,'site-default',1,'!repeat 2 a',[],'unknown',1700000000000).command.intent.message,'aa');
});
