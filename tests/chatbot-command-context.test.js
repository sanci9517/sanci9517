import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {compileChatbotConfig,evaluateChatbotCommand,chatbotTemplateVariableNames,simulationChatbotVariables} from '../src/core/chatbot-commands.ts';
import {readChatbotCommandContext,handleChatbotCommand} from '../src/core/chatbot-runtime.ts';
import {saveDraft,compileDraft,emptyDraft,syntheticIdentity} from '../src/core/chatbot-workspace.ts';
const fixed=Date.parse('2026-12-06T09:00:00Z'),iso=(n)=>new Date(n).toISOString();
const siteId='site-default';
const sub={subscription_id:'sub',broadcaster_id:'100',bot_id:'101',callback:'https://example.test/api/integrations/twitch/chatbot/webhook',status:'enabled',updated_at:fixed};
const evt={verified:true,siteId,platform:'twitch',channelId:'100',sourceChannelId:null,messageId:'msg-new',userId:'102',text:'!hello',badges:[],displayName:'TesztNéző',occurredAtMs:fixed};
function fixture(t,initialNow=fixed){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);INSERT INTO sites VALUES('site-default','Sanci','active'),('other','Other','active');
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,broadcaster_id TEXT,broadcaster_login TEXT,status TEXT,last_validated_at TEXT);
 CREATE TABLE schedule_items(id TEXT,site_id TEXT,title TEXT,platform TEXT,starts_at TEXT,status TEXT);
 CREATE TABLE twitch_eventsub_events(site_id TEXT,broadcaster_id TEXT,event_type TEXT,event_json TEXT,occurred_at TEXT,received_at TEXT);`);
 db.exec(readFileSync(new URL('../scripts/pending/0043_chatbot_foundation.sql',import.meta.url),'utf8'));
 db.exec(readFileSync(new URL('../scripts/pending/0044_chatbot_automation.sql',import.meta.url),'utf8'));
 db.prepare('INSERT INTO site_domains VALUES(?,?,?,?)').run('example.test',siteId,'verified',iso(initialNow));
 db.prepare('INSERT INTO site_domains VALUES(?,?,?,?)').run('other.test','other','verified',iso(initialNow));
 db.prepare('INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?)').run('channel-site-default',siteId,'100','sanci9517','connected',iso(initialNow-1000));
 db.prepare('INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?)').run('channel-other','other','200','otheruser','connected',iso(initialNow-1000));
 db.exec("INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at) VALUES('bot-site-default','site-default','admin','100','101','fixture','fake','fake','fake','fake','[]','2999-01-01','connected','2026-01-01')");
 db.prepare('INSERT INTO chatbot_subscriptions VALUES(?,?,?,?,?,?,?)').run(siteId,sub.subscription_id,sub.broadcaster_id,sub.bot_id,sub.callback,sub.status,initialNow);
 let statements=0;
 const env={SITE_HOST_BINDINGS:JSON.stringify({'example.test':siteId,'other.test':'other'}),DB:{prepare(sql){statements++;const s=db.prepare(sql);let params=[];return {bind(...args){params=args;return this;},async first(){return s.get(...params)??null;},async all(){return {results:s.all(...params)};},async run(){if(/RETURNING/i.test(sql)){const results=s.all(...params);return {results,meta:{changes:results.length}};}return {results:[],meta:{changes:Number(s.run(...params).changes)}};}};},async batch(stmts){db.exec('BEGIN');try{const results=[];for(const stmt of stmts)results.push(await stmt.run());db.exec('COMMIT');return results;}catch(e){db.exec('ROLLBACK');throw e;}}}};
 const evidence=(id,type,offset=-1000,category='9',target=siteId,broadcaster='100')=>db.prepare('INSERT INTO twitch_eventsub_events VALUES(?,?,?,?,?,?)').run(target,broadcaster,type,JSON.stringify({id,category_id:category}),iso(initialNow+offset),iso(initialNow+offset));
 const sent=(site,message,status,age,revision=1,id='hello',receipt=true)=>{const at=initialNow-age;db.prepare('INSERT INTO chatbot_outbox VALUES(?,?,?,?,?,?,?)').run(site,message,revision,id,'102',at,status);if(receipt)db.prepare('INSERT INTO chatbot_receipts VALUES(?,?,?,?,?)').run(site,message,'d'+message,'n'+message,at);};
 return {db,env,evidence,sent,statements:()=>statements};
}
function config(template,overrides={}){
 const compiled=compileChatbotConfig({siteId,channelId:'100',botUserId:'101',platform:'twitch',revision:1,enabled:true,prefix:'!',commands:[{id:'hello',trigger:'hello',template,...overrides}]});
 assert.equal(compiled.ok,true);return compiled.config;
}
const sample=(overrides={})=>({state:'fresh',streamStatus:'live',observedAt:iso(fixed-5000),viewerCount:3,streamGameId:'9',streamCategory:'Zene',streamStartedAt:iso(fixed-5400000),...overrides});
const read=(f,c,options={})=>readChatbotCommandContext(f.env,evt,sub,c.commands[0],1,{now:()=>fixed,read:async()=>sample(),...options});
const evaluate=(c,ctx)=>evaluateChatbotCommand(c,evt,{nowMs:fixed,remainingMessageBudget:1,...ctx});
test('reads only requested runtime dependencies and reuses a single scoped stream sample',async t=>{
 const f=fixture(t),c=config('{{ channel.name }} | {{stream.game}} | {{stream.uptime}} | {{site.url}} | {{command.count}}');
 f.sent(siteId,'ok','sent',1000);f.sent(siteId,'old','sent',8*86400000);f.sent(siteId,'failure','dropped',1000);f.sent(siteId,'uncertain','uncertain',1000);f.sent('other','foreign','sent',1000);f.sent(siteId,'revision','sent',1000,2);f.sent(siteId,'timer:one','sent',1000);f.sent(siteId,'orphan','sent',1000,1,'hello',false);
 f.evidence('foreign-change','channel.update',-1000,'42','other','200');
 let calls=0;
 const context=await read(f,c,{read:async(env,site,broadcaster)=>{assert.equal(site,siteId);assert.equal(broadcaster,'100');calls++;return sample();}});
 assert.equal(evaluate(c,context).intent.message,'sanci9517 | Zene | 5400 | https://example.test/ | 1');
 assert.equal(await context.stillValid(),true);assert.equal(calls,1);
 f.evidence('changed','channel.update',-1000,'10');assert.equal(await context.stillValid(),false);assert.equal(calls,1);
 const count=f.statements();const staticCommand=config('Szia');const plain=await read(f,staticCommand,{read:()=>assert.fail('static template must not read Twitch')});assert.equal(evaluate(staticCommand,plain).intent.message,'Szia');assert.equal(f.statements(),count);
});
test('offline, stale, future, missing and contradictory stream context never fabricates variables',async t=>{
 const f=fixture(t),c=config('{{stream.game}} {{stream.uptime}} {{stream.uptime_human_en}}');
 for(const r of [sample({state:'stale'}),sample({observedAt:iso(fixed+1000)}),sample({observedAt:iso(fixed-30000)}),sample({streamStatus:'not_listed'}),sample({streamGameId:undefined}),sample({streamStartedAt:iso(fixed+5000)})]){
  const context=await read(f,c,{read:async()=>r});assert.equal(evaluate(c,context).reason,'TEMPLATE_VARIABLE_UNAVAILABLE');
 }
 f.evidence('offline','stream.offline',-1000);assert.equal(evaluate(c,await read(f,c)).reason,'TEMPLATE_VARIABLE_UNAVAILABLE');
 const offline=config('Offline',{availability:'offline'});assert.equal(evaluate(offline,await read(f,offline,{read:async()=>sample({streamStatus:'not_listed'})})).status,'ready');
 f.evidence('online','stream.online',-500);assert.equal(evaluate(offline,await read(f,offline,{read:async()=>sample({streamStatus:'not_listed'})})).reason,'AVAILABILITY_DENIED');
});
test('URL and channel variables require still-current tenant grant and validated identity',async t=>{
 const f=fixture(t),c=config('{{site.url}} {{channel.name}}');
 const context=await read(f,c);assert.equal(evaluate(c,context).intent.message,'https://example.test/ sanci9517');
 for(const callback of ['https://other.test/api/integrations/twitch/chatbot/webhook','https://bad.test/api/integrations/twitch/chatbot/webhook','https://example.test:444/api/integrations/twitch/chatbot/webhook','https://example.test/admin','https://example.test/api/integrations/twitch/chatbot/webhook?secret=x']){
  const out=await readChatbotCommandContext(f.env,evt,{...sub,callback},c.commands[0],1,{now:()=>fixed});assert.equal(evaluate(c,out).reason,'TEMPLATE_VARIABLE_UNAVAILABLE');
 }
 f.db.exec("UPDATE site_domains SET status='revoked' WHERE site_id='site-default'");assert.equal(await context.stillValid(),false);assert.equal(evaluate(c,await read(f,c)).reason,'TEMPLATE_VARIABLE_UNAVAILABLE');
 f.db.exec("UPDATE site_domains SET status='verified' WHERE site_id='site-default'");
 f.db.prepare('UPDATE site_twitch_connections SET last_validated_at=? WHERE site_id=?').run(iso(fixed-3600001),siteId);assert.equal(evaluate(c,await read(f,c)).reason,'TEMPLATE_VARIABLE_UNAVAILABLE');
 f.db.prepare('UPDATE site_twitch_connections SET last_validated_at=?,broadcaster_id=? WHERE site_id=?').run(iso(fixed-1000),'200',siteId);assert.equal(evaluate(c,await read(f,c)).reason,'TEMPLATE_VARIABLE_UNAVAILABLE');
});
test('valid template variable dependencies and deterministic preview remain separate from real data',()=>{
 assert.deepEqual([...chatbotTemplateVariableNames('{{stream.game}} {{ stream.uptime }} {{stream.game}}')],['stream.game','stream.uptime']);
 assert.equal(chatbotTemplateVariableNames('{{bad.untrusted}}').size,0);
 const c=config('{{channel.name}} {{stream.game}} {{stream.uptime}}');const preview=simulationChatbotVariables('live');
 assert.equal(evaluate(c,{variables:preview,liveStatus:'live'}).intent.message,'TesztCsatorna Tesztjáték 5400');
 assert.equal(evaluate(c,{variables:simulationChatbotVariables('offline'),liveStatus:'offline'}).reason,'TEMPLATE_VARIABLE_UNAVAILABLE');
 assert.equal(evaluate(c,{variables:simulationChatbotVariables('unknown'),liveStatus:'unknown'}).reason,'TEMPLATE_VARIABLE_UNAVAILABLE');
});
test('actual reservation uses variable context, and explicit free points balance is not a fabricated zero',async t=>{
 const now=Date.now(),f=fixture(t,now),draft={...emptyDraft,commands:[{id:'hello',trigger:'hello',template:'{{channel.name}}: {{points.balance}}',enabled:true}],loyalty:{enabled:true,award:1,dailyCap:50,minIntervalSeconds:60}};
 const compiled=compileDraft(draft,syntheticIdentity(siteId),1);assert.equal(compiled.ok,true);await saveDraft(f.env,siteId,0,compiled.draft);f.db.exec('UPDATE chatbot_configs SET active_revision=draft_revision,active_json=draft_json,paused=0');
 f.db.prepare("INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms,actor_id,reason) VALUES(?,'twitch','102','adjust:seed','adjust',5,5,?,'admin','fixture')").run(siteId,now);
 assert.equal(typeof await handleChatbotCommand(f.env,{...evt,occurredAtMs:now},'delivery-new',{...sub,updated_at:now}),'function');
 assert.equal(f.db.prepare('SELECT count(*) n FROM chatbot_outbox').get().n,1);
 const disabled=compileDraft({...draft,loyalty:emptyDraft.loyalty},syntheticIdentity(siteId),2);assert.equal(disabled.ok,true);await saveDraft(f.env,siteId,1,disabled.draft);f.db.exec('UPDATE chatbot_configs SET active_revision=draft_revision,active_json=draft_json,paused=0');
 assert.equal(await handleChatbotCommand(f.env,{...evt,occurredAtMs:now,messageId:'disabled'},'delivery-disabled',{...sub,updated_at:now}),undefined);
 assert.equal(f.db.prepare('SELECT count(*) n FROM chatbot_outbox').get().n,1);
});

test('live human uptime uses same verified stream and invalidation fence',async t=>{
 const f=fixture(t),c=config('{{stream.uptime_human}} | {{stream.uptime_human_en}}');const ctx=await read(f,c);
 assert.equal(evaluate(c,ctx).intent.message,'1 óra 30 perc | 1 hour 30 minutes');assert.equal(await ctx.stillValid(),true);
 f.evidence('offline','stream.offline',-1000);assert.equal(await ctx.stillValid(),false);
 assert.equal(evaluate(c,await read(f,c,{read:async()=>sample({state:'stale'})})).reason,'TEMPLATE_VARIABLE_UNAVAILABLE');
});
test('next scheduled Twitch stream is site-scoped, time-zone aware and rechecked',async t=>{
 const f=fixture(t),c=config('Következő: {{schedule.next}}');
 const add=f.db.prepare('INSERT INTO schedule_items VALUES(?,?,?,?,?,?)');
 add.run('foreign','other','SECRET','twitch','2026-12-06T09:10:00Z','scheduled');
 add.run('past',siteId,'Past','twitch','2026-12-06T09:30','scheduled');
 add.run('cancel',siteId,'Cancelled','twitch','2026-12-06T09:15:00Z','cancelled');
 add.run('youtube',siteId,'YouTube','youtube','2026-12-06T09:20:00Z','scheduled');
 add.run('later',siteId,'Later','twitch','2026-12-06T13:00:00Z','scheduled');
 add.run('first',siteId,'Fortnite','Twitch','2026-12-06T11:00','scheduled');
 const ctx=await read(f,c,{read:()=>assert.fail('schedule must not call Twitch')});
 assert.match(evaluate(c,ctx).intent.message,/11:00.*Fortnite/);assert.equal(await ctx.stillValid(),true);
 f.db.exec("UPDATE schedule_items SET status='cancelled' WHERE id='first'");
 assert.equal(await ctx.stillValid(),false);assert.match(evaluate(c,await read(f,c)).intent.message,/Later/);
 f.db.exec("UPDATE schedule_items SET status='cancelled' WHERE id='later'");
 assert.match(evaluate(c,await read(f,c)).intent.message,/Nincs meghirdetett/);
});
test('live entertainment uses parsed command, verified event and no provider or DB reads',async t=>{
 const f=fixture(t),c=config('{{random.choice}} {{random.dice}}'),text='!hello pizza | burger';
 const parsed={trigger:'hello',args:['pizza','|','burger'],argsText:'pizza | burger'};
 const event={...evt,text};
 const noRead=()=>assert.fail('entertainment needs no provider read');
 const before=f.statements(),ctx=await readChatbotCommandContext(f.env,event,sub,c.commands[0],1,{parsed,read:noRead,now:()=>fixed});
 const out=evaluateChatbotCommand(c,event,{nowMs:fixed,remainingMessageBudget:1,...ctx});
 assert.match(out.intent.message,/^(pizza|burger) [1-6]$/);assert.equal(await ctx.stillValid(),true);assert.equal(f.statements(),before);
 const rejected=await readChatbotCommandContext(f.env,{...event,verified:false},sub,c.commands[0],1,{parsed,read:noRead,now:()=>fixed});
 assert.deepEqual(rejected.variables,{});
});


test('current title and category ID are exact bounded live variables, with a combined signed contradiction fence',async t=>{
 const {chatbotCommandStreamFinalFence}=await import('../src/core/chatbot-stream-context.ts');
 const f=fixture(t),c=config('Adás: {{stream.title}} · {{stream.category_id}}');const live=sample({streamTitleExact:'Fortnite • élő'});
 const ctx=await read(f,c,{read:async()=>live});assert.equal(evaluate(c,ctx).intent.message,'Adás: Fortnite • élő · 9');assert.equal(await ctx.stillValid(),true);
 const check=()=>{const fence=chatbotCommandStreamFinalFence(ctx.streamEvidence,c.commands[0],siteId,'100',fixed);assert.ok(fence.args.length<=7);return !!f.db.prepare('SELECT 1 WHERE '+fence.sql).get(...fence.args);};assert.equal(check(),true);
 f.db.prepare('INSERT INTO twitch_eventsub_events VALUES(?,?,?,?,?,?)').run('other','100','channel.update',JSON.stringify({title:'Foreign',category_id:'99'}),iso(fixed-500),iso(fixed-500));assert.equal(check(),true);
 f.db.prepare('INSERT INTO twitch_eventsub_events VALUES(?,?,?,?,?,?)').run(siteId,'100','channel.update',JSON.stringify({title:'Changed',category_id:'9'}),iso(fixed-10000),iso(fixed-100));assert.equal(check(),false,'late received title change is fenced');
 for(const r of [sample({streamTitleExact:undefined}),sample({streamTitleExact:'bad\nline'}),sample({streamTitleExact:'ok',streamGameId:'0'}),sample({streamTitleExact:'ok',state:'stale'}),sample({streamTitleExact:'ok',streamStatus:'not_listed'})])assert.equal(evaluate(c,await read(f,c,{read:async()=>r})).reason,'TEMPLATE_VARIABLE_UNAVAILABLE');
 assert.equal(evaluate(c,{variables:{'stream.title':'fake','stream.category_id':'9'},liveStatus:'offline'}).reason,'TEMPLATE_VARIABLE_UNAVAILABLE');
 assert.equal(evaluate(c,{variables:simulationChatbotVariables('live'),liveStatus:'live'}).intent.message,'Adás: Tesztadás címe · 123');
 const category=config('{{stream.category_id}}'),categoryContext=await read(f,category,{read:async()=>live});const fence=chatbotCommandStreamFinalFence(categoryContext.streamEvidence,category.commands[0],siteId,'100',fixed);assert.ok(f.db.prepare('SELECT 1 WHERE '+fence.sql).get(...fence.args));
 f.db.prepare('INSERT INTO twitch_eventsub_events VALUES(?,?,?,?,?,?)').run(siteId,'100','channel.update',JSON.stringify({title:'Fortnite • élő',category_id:'10'}),iso(fixed-10000),iso(fixed-100));assert.equal(f.db.prepare('SELECT 1 WHERE '+fence.sql).get(...fence.args),undefined);
});


test('BR-03 local calculation context uses signed private input only without database or provider reads',async t=>{
 const f=fixture(t),c=config('{{random.number}} {{random.number}} {{math.add}} {{math.sub}} {{math.mul}} {{math.div}}');
 const parsed={trigger:'hello',args:['2','4'],argsText:'2 4'},event={...evt,text:'!hello 2 4'};
 const noRead=()=>assert.fail('local computation must not query provider');const before=f.statements();
 const ctx=await readChatbotCommandContext(f.env,event,sub,c.commands[0],1,{parsed,read:noRead,now:()=>fixed});
 const result=evaluateChatbotCommand(c,event,{nowMs:fixed,remainingMessageBudget:1,...ctx});assert.equal(result.status,'ready');
 assert.match(result.intent.message,/^([2-4]) \1 6 -2 8 0\.5$/u);assert.equal(f.statements(),before);
 const rejected=await readChatbotCommandContext(f.env,{...event,verified:false},sub,c.commands[0],1,{parsed,read:noRead,now:()=>fixed});assert.deepEqual(rejected.variables,{});
});
