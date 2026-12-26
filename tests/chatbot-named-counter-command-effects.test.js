import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
const migration=name=>readFileSync(new URL('../scripts/pending/'+name+'.sql',import.meta.url),'utf8');
const sites=[['site-default','100','attempt-a'],['site-other','101','attempt-b']],now=1_800_000_000_000;
const nonce=i=>i.toString(16).padStart(64,'0');
const command=(operation='add',argument=2)=>({id:'counter',trigger:'wins',template:'Számláló módosítva.',enabled:true,pointsCost:0,availability:'always',replyMode:'chat',actionRef:'named-counter:mutate',counterMutation:{counterId:'wins',operation,argument,confirmed:true}});
function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT);
 CREATE TABLE twitch_managed_bot_registrations(attempt_id TEXT PRIMARY KEY);
 CREATE TABLE twitch_managed_chatbot_command_activations(site_id TEXT PRIMARY KEY,attempt_id TEXT,activation_version INTEGER,draft_revision INTEGER,channel_user_id TEXT,paused INTEGER,activated_at_ms INTEGER,compiled_commands_json TEXT);
 CREATE TABLE twitch_managed_chatbot_command_receipts(nonce TEXT UNIQUE,site_id TEXT,channel_user_id TEXT,user_id TEXT,attempt_id TEXT,activation_version INTEGER,draft_revision INTEGER,command_id TEXT,state TEXT,occurred_at_ms INTEGER,reserved_at_ms INTEGER,lease_until_ms INTEGER);
 `);
 for(const [i,[site,ch,attempt]] of sites.entries()){
  db.prepare("INSERT INTO sites VALUES(?,'active')").run(site);db.prepare('INSERT INTO twitch_managed_bot_registrations VALUES(?)').run(attempt);
  db.prepare('INSERT INTO twitch_managed_chatbot_command_activations VALUES(?,?,1,1,?,0,?,?)').run(site,attempt,ch,now-1000,JSON.stringify({commands:[command()]}));
 }
 db.exec(migration('0082_chatbot_named_integer_counters'));db.exec(migration('0083_chatbot_named_counter_command_effects'));db.exec(migration('0083_chatbot_named_counter_command_effects'));
 for(const [i,[site]] of sites.entries())db.prepare("INSERT INTO chatbot_named_counter_history VALUES(?,'wins',1,?,'owner','create',?,NULL,?,0,?)").run(site,(i?'b':'a').repeat(36),i?20:0,i?20:0,now-1000);
 const reserve=(i,n,user=sites[i][1],state='reserved')=>{const [site,ch,attempt]=sites[i];db.prepare("INSERT INTO twitch_managed_chatbot_command_receipts VALUES(?,?,?,?,?,1,1,'counter',?,?,?,?)").run(nonce(n),site,ch,user,attempt,state,now,now,now+30000);};
 const effect=(i,n,previousRevision=1,previousValue=i?20:0,patch={})=>{const [site,ch,attempt]=sites[i],v={receipt_nonce:nonce(n),site_id:site,channel_user_id:ch,attempt_id:attempt,activation_version:1,draft_revision:1,command_id:'counter',counter_id:'wins',operation:'add',argument:2,previous_revision:previousRevision,previous_value:previousValue,result_revision:previousRevision+1,result_value:previousValue+2,applied_at_ms:now+1,...patch};return db.prepare('INSERT INTO chatbot_named_counter_command_effects VALUES('+Object.keys(v).map(()=>'?').join(',')+') RETURNING result_revision,result_value').get(...Object.values(v));};
 const latest=i=>db.prepare("SELECT revision,value,archived FROM chatbot_named_counter_history WHERE site_id=? AND counter_id='wins' ORDER BY revision DESC LIMIT 1").get(sites[i][0]);
 const state=n=>db.prepare('SELECT state FROM twitch_managed_chatbot_command_receipts WHERE nonce=?').get(nonce(n)).state;
 return {db,reserve,effect,latest,state};
}
test('exact signed-counter effect and managed send claim commit atomically, tenants isolate same counter ID and nonce is immutable',t=>{
 const f=fixture(t);
 f.reserve(0,1);f.reserve(1,2);
 assert.deepEqual({...f.effect(0,1)},{result_revision:2,result_value:2});
 assert.deepEqual({...f.effect(1,2)},{result_revision:2,result_value:22});
 assert.deepEqual({...f.latest(0)},{revision:2,value:2,archived:0});assert.deepEqual({...f.latest(1)},{revision:2,value:22,archived:0});
 assert.equal(f.state(1),'sending');assert.equal(f.state(2),'sending');
 assert.throws(()=>f.effect(0,1),/invalid_named_counter_command_effect/);
 assert.throws(()=>f.db.prepare('UPDATE chatbot_named_counter_command_effects SET result_value=99').run(),/immutable_named_counter_command_effect/);
 assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM chatbot_named_counter_command_effects').get().n,2);
 f.db.prepare('DELETE FROM twitch_managed_chatbot_command_receipts WHERE nonce=?').run(nonce(1));
 assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM chatbot_named_counter_command_effects').get().n,1);
 assert.equal(f.latest(0).value,2,'bounded receipt cleanup cannot undo counter effect');
});
test('wrong actor, tenant, active release, stale revision, archive, lease and argument fail without mutation or claim',t=>{
 const f=fixture(t);
 f.reserve(0,3,'999');assert.throws(()=>f.effect(0,3));assert.equal(f.state(3),'reserved');
 f.reserve(1,4);assert.throws(()=>f.effect(0,4));assert.equal(f.state(4),'reserved');
 f.reserve(0,5);assert.throws(()=>f.effect(0,5,1,0,{argument:3,result_value:3}));assert.throws(()=>f.effect(0,5,1,0,{applied_at_ms:now+30000}));assert.equal(f.state(5),'reserved');
 f.reserve(0,6);f.effect(0,6);assert.throws(()=>f.effect(0,5));assert.equal(f.state(5),'reserved');
 f.db.prepare("UPDATE twitch_managed_chatbot_command_activations SET paused=1 WHERE site_id=?").run(sites[0][0]);
 assert.throws(()=>f.effect(0,5,2,2));assert.equal(f.state(5),'reserved');
 f.db.prepare("UPDATE twitch_managed_chatbot_command_activations SET paused=0,compiled_commands_json=? WHERE site_id=?").run(JSON.stringify({commands:[{...command(),counterMutation:{...command().counterMutation,confirmed:false}}]}),sites[0][0]);
 assert.throws(()=>f.effect(0,5,2,2));assert.equal(f.latest(0).value,2);
});
test('existing 0082 quota failure rolls back effect receipt and receipt claim',t=>{
 const f=fixture(t);f.reserve(0,7);
 f.db.prepare("INSERT INTO chatbot_named_counter_quota VALUES('site:site-default','minute',?,20)").run(Math.floor(now/60000));
 assert.throws(()=>f.effect(0,7),/invalid_named_counter_transition/);
 assert.equal(f.state(7),'reserved');assert.equal(f.latest(0).value,0);
 assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM chatbot_named_counter_command_effects').get().n,0);
});

test('canonical signed mutation requires exact owner-only fixed target and explicit confirmation',async()=>{
 const {compileChatbotConfig}=await import('../src/core/chatbot-commands.ts');
 const {counterMutationTarget}=await import('../src/core/chatbot-counter-command-mutation.ts');
 const owner={...command(),roles:{anyOf:['owner'],allOf:[],noneOf:[],ownerBypass:false}};
 const compile=c=>compileChatbotConfig({siteId:'site-default',platform:'twitch',channelId:'100',botUserId:'200',revision:1,enabled:true,prefix:'!',commands:[c]});
 const result=compile(owner);assert.ok(result.ok);assert.deepEqual(counterMutationTarget(result.config.commands[0]),owner.counterMutation);
 for(const bad of [{roles:undefined},{roles:{anyOf:['moderator']}},{counterMutation:{...owner.counterMutation,confirmed:false}},{counterMutation:{...owner.counterMutation,argument:0}},{counterMutation:{...owner.counterMutation,operation:'reset',argument:1}},{counterMutation:{...owner.counterMutation,counterId:'foreign/target'}},{actionRef:null},{template:'{{counter.value}}'},{publicListed:true},{pointsCost:1},{aliases:['other']},{availability:'live'},{trigger:'wins add'}])assert.equal(compile({...owner,...bad}).ok,false,JSON.stringify(bad));
});

test('owner counter mutation is not a timer or action-flow dependency and cannot run in generic preview as an actual effect',async()=>{
 const {compileDraft,emptyDraft,simulateDraft}=await import('../src/core/chatbot-workspace.ts');
 const owner={...command(),roles:{anyOf:['owner'],allOf:[],noneOf:[],ownerBypass:false}};
 const draft={...structuredClone(emptyDraft),commands:[owner]};
 const identity={siteId:'site-default',channelId:'100',botUserId:'200'};
 assert.equal(compileDraft(draft,identity,1).ok,true);
 const timer={id:'timer',enabled:false,timezone:'UTC',schedule:{kind:'interval',anchorAt:now,intervalSeconds:60},rotation:{mode:'sequential',items:[{id:'one',kind:'command',value:owner.id}]}};
 const bad=compileDraft({...draft,timers:[timer]},identity,1);assert.equal(bad.ok,false);assert.ok(bad.errors.includes('COUNTER_DISCLOSURE_DEPENDENCY_UNSUPPORTED'));
 const flow={schemaVersion:1,id:'flow',enabled:false,trigger:{kind:'chat.command',reference:owner.id},entry:'leaf',nodes:[{id:'leaf',kind:'stop'}],edges:[]};
 const badFlow=compileDraft({...draft,flows:[flow]},identity,1);assert.equal(badFlow.ok,false);assert.ok(badFlow.errors.includes('COUNTER_DISCLOSURE_DEPENDENCY_UNSUPPORTED'));
 const simulated=simulateDraft(draft,'site-default',1,'!wins',['broadcaster'],'unknown',now);assert.equal(simulated.ok,true);assert.equal(simulated.simulationOnly,true);
});
