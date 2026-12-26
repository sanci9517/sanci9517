import assert from "node:assert/strict";
import {test} from "node:test";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {compileChatbotConfig,evaluateChatbotCommand,simulationChatbotVariables} from "../src/core/chatbot-commands.ts";
import {namedCounterCommandReady,namedCounterCommandTarget,readNamedCounterCommandEvidence,namedCounterCommandFinalFence} from "../src/core/chatbot-counter-command-context.ts";
const A="site-default",B="site-other",counterId="wins",now=Date.now();
const withBinding={id:"wins",trigger:"wins",template:"Pont: {{counter.value}}",counterBinding:{counterId,discloseToChat:true}};
const compile=(site=A,command=withBinding)=>compileChatbotConfig({siteId:site,channelId:site===A?"100":"200",botUserId:"101",platform:"twitch",revision:1,enabled:true,prefix:"!",commands:[command]});
function fixture(t){
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 db.exec("CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT);INSERT INTO sites VALUES('site-default','active'),('site-other','active');");
 db.exec(readFileSync(new URL("../scripts/pending/0082_chatbot_named_integer_counters.sql",import.meta.url),"utf8"));
 const create=db.prepare("INSERT INTO chatbot_named_counter_history VALUES(?,?,1,?,'owner','create',?,NULL,?,0,?)");
 create.run(A,counterId,"a".repeat(36),0,0,now);create.run(B,counterId,"b".repeat(36),-3,-3,now);
 let reads=0;
 const env={DB:{prepare(sql){const stmt=db.prepare(sql);return {bind(...args){return {async first(){reads++;return stmt.get(...args)??null;}}}}}},SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",SITE_TENANT_ADMIN_ENABLED:"enabled",TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled",TWITCH_MANAGED_BOT_NAMED_COUNTER_READY:"enabled",TWITCH_MANAGED_BOT_NAMED_COUNTER_COMMAND_READ_READY:"enabled"};
 const command=compile().config.commands[0];
 const fence=(e,site=A,c=command)=>{const f=namedCounterCommandFinalFence(e,site,c);return !!db.prepare("SELECT 1 WHERE "+f.sql).get(...f.args);};
 const edit=(site,revision,op,value,previous,archived,requestId)=>db.prepare("INSERT INTO chatbot_named_counter_history VALUES(?,?,?,?, 'owner',?,?,?, ?,?,?)").run(site,counterId,revision,requestId,op,op==="set"?value:null,previous,value,archived,now+revision);
 return {db,env,command,fence,edit,reads:()=>reads};
}
test("counter template requires exact command-bound explicit disclosure; rejects unsupported combinations",()=>{
 const c=compile();assert.equal(c.ok,true);assert.equal(namedCounterCommandTarget(c.config.commands[0]),counterId);
 for(const bad of [{counterBinding:undefined},{counterBinding:{counterId,discloseToChat:false}},{counterBinding:{counterId,discloseToChat:true,siteId:B}},{counterBinding:{counterId:"../foreign",discloseToChat:true}},{template:"plain"},{template:"{{counter.value}} {{channel.followers}}"},{pointsCost:1},{actionRef:"local"},{availability:"live"},{publicListed:true},{trigger:"count wins"},{argumentPolicy:{} }]){
  assert.equal(compile(A,{...withBinding,...bad}).ok,false,JSON.stringify(bad));
 }
 const e={verified:true,siteId:A,platform:"twitch",channelId:"100",messageId:"msg",userId:"102",text:"!wins",badges:[]};
 const run=variables=>evaluateChatbotCommand(c.config,e,{nowMs:now,liveStatus:"unknown",variables,remainingMessageBudget:1});
 assert.notEqual(run({}).status,"ready");assert.notEqual(run({"counter.value":1.5}).status,"ready");
 assert.equal(run({"counter.value":0}).intent.message,"Pont: 0");assert.equal(run({"counter.value":-3}).intent.message,"Pont: -3");
 assert.equal(run(simulationChatbotVariables("unknown")).intent.message,"Pont: 7");
});
test("one indexed latest-row lookup, separate tenant counters, exact final revision fence",async t=>{
 const f=fixture(t),a=await readNamedCounterCommandEvidence(f.env,A,f.command),b=await readNamedCounterCommandEvidence(f.env,B,compile(B).config.commands[0]);
 assert.equal(f.reads(),2);assert.equal(a.value,0);assert.equal(b.value,-3);
 assert.ok(f.fence(a));assert.ok(f.fence(b,B));assert.ok(!f.fence(a,B));assert.ok(!f.fence({...a}));assert.ok(!f.fence(undefined));assert.ok(!f.fence(a,A,{...f.command,id:"different"}));
 f.edit(A,2,"set",0,0,0,"c".repeat(36));assert.ok(!f.fence(a),"same value new revision cancels prior proof");
 const a2=await readNamedCounterCommandEvidence(f.env,A,f.command);assert.equal(a2.revision,2);assert.ok(f.fence(a2));
 f.edit(A,3,"archive",0,0,1,"d".repeat(36));assert.ok(!f.fence(a2));assert.equal(await readNamedCounterCommandEvidence(f.env,A,f.command),undefined);assert.ok(f.fence(b,B));
});
test("absent readiness, wrong site, archive/missing state never fabricate a counter; no read before gate",async t=>{
 const f=fixture(t),env={...f.env,TWITCH_MANAGED_BOT_NAMED_COUNTER_COMMAND_READ_READY:"disabled"};assert.equal(namedCounterCommandReady(env,A),false);
 assert.equal(await readNamedCounterCommandEvidence(env,A,f.command),undefined);assert.equal(f.reads(),0);
 assert.equal(await readNamedCounterCommandEvidence(f.env,A,{...f.command,counterBinding:{counterId:"missing",discloseToChat:true}}),undefined);
 assert.equal(await readNamedCounterCommandEvidence(f.env,"unknown",f.command),undefined);
 f.db.exec("UPDATE sites SET status='archived' WHERE id='site-default'");assert.equal(await readNamedCounterCommandEvidence(f.env,A,f.command),undefined);
});

import {validNamedCounterCommandReadStageProof} from '../scripts/d1/named-counter-command-read-stage-proof.mjs';
test('exact named counter read readiness proof rejects expanded scope or active disclosure',()=>{const p=JSON.parse(readFileSync(new URL('../scripts/d1/named-counter-command-read-stage-acceptance.json',import.meta.url),'utf8'));assert.equal(validNamedCounterCommandReadStageProof(p),true);for(const bad of [{draftBindings:1},{managedActiveBindings:1},{actualDisclosureActivated:true},{explicitCounterDisclosureRequired:false},{managedOnly:false},{readOnly:false},{counterRows:1},{extra:true}])assert.equal(validNamedCounterCommandReadStageProof({...p,...bad}),false);});
