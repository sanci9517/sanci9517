import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compileDraft,emptyDraft,simulateDraft} from '../src/core/chatbot-workspace.ts';
import {checkChatbotCommandArgumentPolicy,projectPublicChatbotCommands} from '../src/core/chatbot-commands.ts';
import {pointDropStatusTarget,pointDropStatusReady,readPointDropStatusEvidence,pointDropStatusEvidenceValid,pointDropStatusFinalFence} from '../src/core/chatbot-point-drop-status-context.ts';
import {readFileSync} from 'node:fs';
const identity={siteId:'site-default',channelId:'100',botUserId:'200'};
const base={id:'drop-status',trigger:'dropstatus',enabled:true,template:'{{pointdrop.status}}',replyMode:'reply',globalCooldownSeconds:5,userCooldownSeconds:15,roles:{anyOf:['owner','moderator'],allOf:[],noneOf:[],ownerBypass:false},pointDropStatusDisclosure:true};
const draft=c=>({...emptyDraft,commands:[c]});
test('fixed point-drop chat status requires exact disclosure, owner/mod roles, privacy and cooldown',()=>{
 const r=compileDraft(draft(base),identity,1);assert.equal(r.ok,true,JSON.stringify(r));const c=r.commands.commands[0];assert.ok(pointDropStatusTarget(c));
 assert.ok(checkChatbotCommandArgumentPolicy(c,{trigger:'dropstatus',args:[],argsText:''}));assert.equal(checkChatbotCommandArgumentPolicy(c,{trigger:'dropstatus',args:['s'],argsText:'s'}),false);assert.deepEqual(projectPublicChatbotCommands(r.commands),[]);
 for(const bad of [{template:'hello'},{template:'{{pointdrop.status}} {{user.id}}'},{pointDropStatusDisclosure:false},{pointDropStatusDisclosure:undefined},{publicListed:true},{pointsCost:1},{replyMode:'chat'},{globalCooldownSeconds:4},{userCooldownSeconds:14},{aliases:['other']},{roles:{anyOf:['viewer'],allOf:[],noneOf:[],ownerBypass:false}},{roles:{anyOf:['owner'],allOf:[],noneOf:[],ownerBypass:true}},{replyPool:['one','two']}])assert.equal(compileDraft(draft({...base,...bad}),identity,1).ok,false,JSON.stringify(bad));
 const sim=simulateDraft(draft(base),identity.siteId,1,'!dropstatus',['moderator'],'unknown');assert.equal(sim.command.status,'ready');assert.match(sim.command.intent.message,/Minta ponteső/);
 assert.equal(compileDraft(draft({...base,roles:{anyOf:['owner'],allOf:[],noneOf:[],ownerBypass:false}}),identity,1).ok,true);
 const vars=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8')).vars;assert.ok(!Object.hasOwn(vars,'TWITCH_MANAGED_BOT_POINT_DROP_STATUS_READY'));
});
test('fresh issued aggregate proof exact session and count, no raw fields and no read if flag absent',async()=>{
 const c=compileDraft(draft(base),identity,1).commands.commands[0],now=Date.now(),a={registration:{siteId:identity.siteId,channelConnectionId:'connection-a',channelUserId:'100',botUserId:'200',attemptId:'a'.repeat(32),version:4,channelGeneration:'c',operatorGeneration:'o'},activationVersion:1,draftRevision:2,config:{prefix:'!'},loyalty:{dailyCap:5}};
 const raw={session_id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',amount:3,max_claims:5,claimed:2,audience:'viewer',claim_trigger:'ponteso',ends_at_ms:now+60000};
 let reads=0,rows=[raw];const env={SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',CREATOR_POINT_DROP_DRAFT_READY:'enabled',TWITCH_MANAGED_BOT_POINT_DROP_READY:'enabled',TWITCH_MANAGED_BOT_POINT_DROP_STATUS_READY:'enabled',TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY:'enabled',TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY:'enabled',DB:{prepare(sql){reads++;return {bind(){return this;},async first(){return {n:10}},async all(){return {results:rows}}};}}};
 assert.equal(await readPointDropStatusEvidence({...env,TWITCH_MANAGED_BOT_POINT_DROP_STATUS_READY:undefined},a,c,now),undefined);assert.equal(reads,0);assert.ok(pointDropStatusReady(env,identity.siteId));
 const proof=await readPointDropStatusEvidence(env,a,c,now);assert.match(proof.text,/!ponteso.*3 pont\/fő.*2\/5.*6 pont/u);assert.ok(pointDropStatusEvidenceValid(proof,a,c,now));assert.equal(pointDropStatusEvidenceValid({...proof},a,c,now),false);assert.equal(pointDropStatusEvidenceValid(proof,{...a,activationVersion:2},c,now),false);
 const f=pointDropStatusFinalFence(proof,a,c,now);assert.match(f.sql,/cl.session_id=s.session_id/);assert.equal(f.args.at(-1),2);assert.equal(pointDropStatusFinalFence(proof,a,c,now+16000).sql,'0');
 rows=[];const empty=await readPointDropStatusEvidence(env,a,c,now);assert.equal(empty.text,'Nincs aktív ponteső.');assert.match(pointDropStatusFinalFence(empty,a,c,now).sql,/NOT EXISTS/);
 rows=[{...raw,claimed:99}];assert.equal(await readPointDropStatusEvidence(env,a,c,now),undefined);
});
