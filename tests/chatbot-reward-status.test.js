import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compileDraft,emptyDraft,simulateDraft} from '../src/core/chatbot-workspace.ts';
import {checkChatbotCommandArgumentPolicy,projectPublicChatbotCommands} from '../src/core/chatbot-commands.ts';
import {rewardStatusTarget,readRewardStatusEvidence,rewardStatusEvidenceValid,rewardStatusFinalFence} from '../src/core/chatbot-reward-status-context.ts';
const identity={siteId:'site-default',channelId:'100',botUserId:'200'};
const base={id:'own-status',trigger:'ownstatus',enabled:true,template:'{{reward.status}}',replyMode:'reply',globalCooldownSeconds:5,userCooldownSeconds:15,rewardStatusDisclosure:true};
const draft=c=>({...emptyDraft,commands:[c]});
test('own status requires explicit exact typed disclosure and voluntary exact invocation',()=>{
 const r=compileDraft(draft(base),identity,1);assert.equal(r.ok,true,JSON.stringify(r));const c=r.commands.commands[0];assert.ok(rewardStatusTarget(c));
 assert.ok(checkChatbotCommandArgumentPolicy(c,{trigger:'ownstatus',args:[],argsText:''}));assert.equal(checkChatbotCommandArgumentPolicy(c,{trigger:'ownstatus',args:['s'],argsText:'s'}),false);assert.deepEqual(projectPublicChatbotCommands(r.commands),[]);
 for(const bad of [{template:'hello'},{template:'{{reward.status}} {{user.id}}'},{rewardStatusDisclosure:false},{rewardStatusDisclosure:undefined},{publicListed:true},{pointsCost:1},{replyMode:'chat'},{globalCooldownSeconds:4},{userCooldownSeconds:14},{aliases:['other']},{roles:{anyOf:['viewer'],allOf:[],noneOf:[],ownerBypass:false}},{roles:{anyOf:[],allOf:[],noneOf:[],ownerBypass:true}},{replyPool:['one','two']},{pointDropStatusDisclosure:true}])assert.equal(compileDraft(draft({...base,...bad}),identity,1).ok,false,JSON.stringify(bad));
 const sim=simulateDraft(draft(base),identity.siteId,1,'!ownstatus',[],'unknown');assert.equal(sim.command.status,'ready');assert.match(sim.command.intent.message,/Saját utolsó 2/);
});
test('proof exact viewer, message, activation, bounded ordered snapshot and no data leak',async()=>{
 const c=compileDraft(draft(base),identity,1).commands.commands[0],now=Date.now(),a={registration:{siteId:identity.siteId,channelConnectionId:'connection-a',channelUserId:'100',botUserId:'200',attemptId:'a'.repeat(32),version:4,channelGeneration:'c',operatorGeneration:'o'},activationVersion:1,draftRevision:2,viewerRewards:true,loyalty:{dailyCap:5}};
 let reads=0,rows=[['private-id',1,'reserved',now-200],['other-id',2,'fulfilled',now-300]],args=[];
 const env={SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',TWITCH_MANAGED_BOT_REWARD_STATUS_READY:'enabled',TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY:'enabled',DB:{prepare(sql){reads++;return {bind(...v){args=v;return this;},async first(){return sql.includes('json_group_array')?{snapshot:JSON.stringify(rows)}:{ready:1}}};}}};
 assert.equal(await readRewardStatusEvidence({...env,TWITCH_MANAGED_BOT_REWARD_STATUS_READY:undefined},a,c,'300','mid',now),undefined);assert.equal(reads,0);
 const proof=await readRewardStatusEvidence(env,a,c,'300','mid',now);assert.deepEqual(args,['site-default','300']);assert.match(proof.text,/Saját utolsó 2 beváltásod: 1 függőben.*1 teljesítve/u);assert.doesNotMatch(proof.text,/private-id|other-id/);assert.ok(rewardStatusEvidenceValid(proof,a,c,'300','mid',now));assert.equal(rewardStatusEvidenceValid({...proof},a,c,'300','mid',now),false);assert.equal(rewardStatusEvidenceValid(proof,a,c,'301','mid',now),false);assert.equal(rewardStatusEvidenceValid(proof,a,c,'300','other',now),false);assert.equal(rewardStatusEvidenceValid(proof,{...a,activationVersion:2},c,'300','mid',now),false);
 const f=rewardStatusFinalFence(proof,a,c,'300','mid',now);assert.match(f.sql,/INDEXED BY chatbot_reward_self_status_recent.*LIMIT 20/);assert.deepEqual(f.args,['site-default','300',JSON.stringify(rows)]);assert.equal(rewardStatusFinalFence(proof,a,c,'300','mid',now+16000).sql,'0');
 rows=[];assert.equal((await readRewardStatusEvidence(env,a,c,'300','mid',now)).text,'Nincs saját beváltásod.');
 rows=[['id',1,'bad',now]];assert.equal(await readRewardStatusEvidence(env,a,c,'300','mid',now),undefined);
});
