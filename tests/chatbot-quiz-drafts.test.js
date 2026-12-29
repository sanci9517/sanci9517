import {communityQuizOverlayRoute} from "../src/routes/admin/community-quiz-overlay.ts";
import {readQuizOverlay} from "../src/core/community-quiz-public.ts";
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {validQuizPlan,validQuizAction,readQuizDrafts,mutateQuizDraft} from '../src/core/community-quiz-drafts.ts';
import {communityQuizDraftRoute} from '../src/routes/admin/community-quiz-drafts.ts';
import {communityQuizSessionRoute} from '../src/routes/admin/community-quiz-sessions.ts';
import {communityQuizPublicRoute} from '../src/routes/admin/community-quiz-public.ts';
import {readQuizPublic,validQuizPublicAction} from '../src/core/community-quiz-public.ts';
import {validQuizSessionAction,readQuizSessions,mutateQuizSession} from '../src/core/community-quiz-sessions.ts';
import {managedLifecycleActor} from '../src/core/twitch-managed-bot-admin-authorization.ts';
import {tenantAdministrationAllowed} from '../src/core/tenant-admin-boundary.ts';
import {generateTenantSessionToken,hashTenantSessionToken} from '../src/core/auth/session.ts';
const path='/api/admin/community/quiz-drafts',id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',plan={question:'Melyik a piros?',options:['Piros','Kék','Zöld'],correctIndex:0,durationSeconds:45};
const create=(args={})=>({operation:'create',quizId:id,expectedRevision:0,requestId:crypto.randomUUID(),plan,...args});
const migration=name=>readFileSync(new URL('../scripts/pending/'+name+'.sql',import.meta.url),'utf8');

test('quiz draft is a bounded risk-free plan with no score, reward, money, live operation or arbitrary answer',()=>{
 assert.ok(validQuizPlan(plan));assert.ok(validQuizAction(create()));
 for(const bad of [{question:'{{secret}}'},{question:'line\nnext'},{options:['same','SAME']},{options:['only']},{options:['1','2','3','4','5']},{correctIndex:3},{correctIndex:-1},{durationSeconds:14},{durationSeconds:121},{points:10},{wager:1},{rewardId:'x'}])assert.equal(validQuizPlan({...plan,...bad}),false,JSON.stringify(bad));
 for(const bad of [{operation:'open'},{operation:'answer'},{expectedRevision:1},{quizId:'bad'},{owner:'other'}])assert.equal(validQuizAction(create(bad)),false);
 assert.ok(validQuizAction({operation:'cancel',quizId:id,expectedRevision:1,requestId:crypto.randomUUID()}));
 const env={DB:{prepare(){throw Error('disabled cannot read/write');}}};assert.equal(validQuizAction(create({operation:'cancel',expectedRevision:1})),false);
 return Promise.all([readQuizDrafts(env,'site-default',{}),mutateQuizDraft(env,'site-default',{},create())]).then(r=>assert.deepEqual(r,[{code:'disabled'},{code:'disabled'}]));
});
async function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT,token_hash TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(site_id TEXT,user_id TEXT,role TEXT,status TEXT,PRIMARY KEY(site_id,user_id));
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,broadcaster_id TEXT,broadcaster_login TEXT,status TEXT,updated_at TEXT,scopes_json TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,access_token_expires_at TEXT,refresh_lock_token TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT);
 INSERT INTO sites VALUES('site-default','First','active'),('site-other','Other','active');
 INSERT INTO site_domains VALUES('a.test','site-default','verified','2026-01-01'),('b.test','site-other','verified','2026-01-01');
 INSERT INTO users VALUES('a','a@test','A','viewer',1),('b','b@test','B','viewer',1),('c','c@test','C','viewer',1);
 INSERT INTO site_memberships VALUES('site-default','a','admin','active'),('site-other','b','admin','active'),('site-default','c','admin','active');
 INSERT INTO site_twitch_connections VALUES('conn-a','site-default','100','a','connected','2026-01-01','["channel:bot"]','SECRET-A','iv','2999-01-01',NULL,'refresh','refreshiv'),('conn-b','site-other','100','b','connected','2026-01-01','["channel:bot"]','SECRET-B','iv','2999-01-01',NULL,'refresh','refreshiv');`);
 db.exec(migration('0054_twitch_managed_bot_registration'));db.exec(migration('0101_community_quiz_drafts'));db.exec(migration('0102_community_quiz_sessions'));db.exec(migration('0103_community_quiz_answers'));db.exec(migration('0104_community_quiz_public_grants'));db.exec(migration('0105_community_quiz_overlay_grants'));
 const token={};for(const [host,who,site] of [['a','a','site-default'],['b','b','site-other'],['a','c','site-default']]){token[who]=generateTenantSessionToken();const hash=await hashTenantSessionToken(token[who],site,new Request('https://'+host+'.test'));db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(who,who,hash,'2999-01-01');}
 let beforeWrite=null,writes=0;
 const env={CREATOR_QUIZ_DRAFT_READY:'enabled',CREATOR_QUIZ_SESSION_READY:'enabled',CREATOR_QUIZ_ANSWER_READY:'enabled',CREATOR_QUIZ_PUBLIC_READY:'enabled',CREATOR_QUIZ_OVERLAY_READY:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'a.test':'site-default','b.test':'site-other'}),DB:{prepare(sql){const stmt=db.prepare(sql);let params;return{bind(...p){params=p;return this;},async first(){if(sql.startsWith('INSERT INTO community_quiz_draft_revisions')||sql.startsWith('INSERT INTO community_quiz_sessions')||sql.startsWith('UPDATE community_quiz_sessions')||sql.startsWith('INSERT INTO community_quiz_public_grants')){writes++;if(beforeWrite){const f=beforeWrite;beforeWrite=null;f();}}return stmt.get(...params)??null;},async all(){return {results:stmt.all(...params)};},async run(){return {meta:{changes:Number(stmt.run(...params).changes)}};}};}}};
 const req=(host,who=host,body,options={})=>{const origin='https://'+host+'.test',site=options.site??(host==='a'?'site-default':'site-other');return (options.overlay?communityQuizOverlayRoute:options.public?communityQuizPublicRoute:options.session?communityQuizSessionRoute:communityQuizDraftRoute)(new Request(origin+(options.overlay?'/api/admin/community/quiz-overlay':options.public?'/api/admin/community/quiz-public':options.session?'/api/admin/community/quiz-sessions':path)+(options.query??''),{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+token[who],...(body!==undefined?{'Origin':options.origin??origin,'Content-Type':'application/json','Sec-Fetch-Site':options.fetchSite??'same-origin'}:{})},...(body!==undefined?{body:options.raw??JSON.stringify(body)}:{})}),env,site);};
 return {db,env,req,token,get writes(){return writes;},race(fn){beforeWrite=fn;}};
}
const data=async r=>{assert.equal(r.status,200,await r.clone().text());assert.equal(r.headers.get('Cache-Control'),'no-store');return r.json();};
const authorized=(context,a)=>({confirm:true,context,...a});
test('private two-Creator quiz drafts: exact own revisions, context, no provider or score effects',async t=>{
 const f=await fixture(t),{env,db,req}=f;assert.equal(tenantAdministrationAllowed(env,'site-other',path,'GET'),true);assert.equal(tenantAdministrationAllowed(env,'site-other',path,'POST'),true);
 const a=await data(await req('a')),b=await data(await req('b'));assert.notEqual(a.context,b.context);assert.deepEqual(a.drafts,[]);assert.equal(f.writes,0);
 const requestId=crypto.randomUUID(),c=create({requestId});
 const ar=await data(await req('a','a',authorized(a.context,c)));const br=await data(await req('b','b',authorized(b.context,create({requestId,plan:{...plan,question:'Másik kérdés'}}))));
 assert.equal(ar.draft.quizId,br.draft.quizId);assert.equal(ar.draft.correctIndex,0);assert.notEqual(ar.draft.question,br.draft.question);assert.doesNotMatch(JSON.stringify(ar),/SECRET|conn-a|channel_generation|actor_id/);
 assert.equal((await req('a','c',authorized(a.context,create({operation:'revise',expectedRevision:1})))).status,403);
 assert.equal((await req('a','a',authorized(b.context,create({operation:'revise',expectedRevision:1})))).status,403);
 const revise=create({operation:'revise',expectedRevision:1,plan:{...plan,correctIndex:2}});const updated=await data(await req('a','a',authorized(a.context,revise)));assert.equal(updated.draft.revision,2);assert.equal(updated.draft.correctIndex,2);assert.equal((await req('a','a',authorized(a.context,revise))).status,409);
 assert.equal((await data(await req('b'))).drafts[0].revision,1);
 db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext='changed' WHERE site_id='site-default'").run();assert.equal((await data(await req('a'))).drafts[0].bindingCurrent,false);
 assert.equal((await req('a','a',authorized(a.context,create({operation:'revise',expectedRevision:2})))).status,409);
 const cancel={operation:'cancel',quizId:id,expectedRevision:2,requestId:crypto.randomUUID()};assert.equal((await data(await req('a','a',authorized(a.context,cancel)))).draft.state,'cancelled');
 assert.equal(db.prepare("SELECT count(*) n FROM community_quiz_draft_revisions WHERE site_id='site-default'").get().n,3);
 assert.throws(()=>db.exec("UPDATE community_quiz_draft_revisions SET question='bad'"),/quiz_immutable/);assert.throws(()=>db.exec("DELETE FROM community_quiz_draft_revisions"),/quiz_immutable/);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});
test('quiz source readiness, exact schema, actor/host races, bounded authoring and no public input',async t=>{
 const f=await fixture(t),{db,env,req}=f;const a=await data(await req('a'));
 assert.equal((await req('a','b')).status,401);assert.equal((await req('a','a',undefined,{query:'?site=other'})).status,404);
 assert.equal((await req('a','a',authorized(a.context,create()),{origin:'https://b.test'})).status,403);
 assert.equal((await req('a','a',authorized(a.context,create({plan:{...plan,wager:10}})))).status,400);
 env.CREATOR_QUIZ_DRAFT_READY='disabled';assert.equal((await req('a','a')).status,503);assert.equal(f.writes,0);env.CREATOR_QUIZ_DRAFT_READY='enabled';
 f.race(()=>db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-default' AND user_id='a'"));assert.equal((await req('a','a',authorized(a.context,create()))).status,403);db.exec("UPDATE site_memberships SET role='admin' WHERE site_id='site-default' AND user_id='a'");
 f.race(()=>db.exec("UPDATE site_domains SET status='revoked' WHERE hostname='a.test'"));assert.equal((await req('a','a',authorized(a.context,create()))).status,403);db.exec("UPDATE site_domains SET status='verified' WHERE hostname='a.test'");
 assert.equal(db.prepare("SELECT count(*) n FROM community_quiz_draft_revisions").get().n,0);
 for(let i=0;i<10;i++)await data(await req('a','a',authorized(a.context,create({quizId:crypto.randomUUID()}))));
 assert.equal((await req('a','a',authorized(a.context,create({quizId:crypto.randomUUID()})))).status,429);
 db.exec("DROP TRIGGER community_quiz_draft_transition");db.exec("CREATE TRIGGER community_quiz_draft_transition BEFORE INSERT ON community_quiz_draft_revisions BEGIN SELECT 1; END");assert.equal((await req('a','a')).status,503);assert.equal(db.prepare('SELECT count(*) n FROM community_quiz_draft_revisions').get().n,10);
});

test('quiz session explicit start/close exact latest draft, two tenants, no answer disclosure or score',async t=>{
 const f=await fixture(t),{db,env,req}=f,session=true,sessionPath='/api/admin/community/quiz-sessions';
 assert.equal(tenantAdministrationAllowed(env,'site-other',sessionPath,'GET'),true);assert.equal(tenantAdministrationAllowed(env,'site-other',sessionPath,'POST'),true);
 const a=await data(await req('a')),b=await data(await req('b'));await data(await req('a','a',authorized(a.context,create())));await data(await req('b','b',authorized(b.context,create({plan:{...plan,question:'Másik kérdés'}}))));
 const a0=await data(await req('a','a',undefined,{session})),b0=await data(await req('b','b',undefined,{session}));assert.notEqual(a0.context,a.context);assert.notEqual(a0.context,b0.context);assert.doesNotMatch(JSON.stringify(a0),/correctIndex|SECRET|conn-a|channel_generation/);
 const post=(host,context,action)=>req(host,host,authorized(context,action),{session});
 const sId='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',requestId=crypto.randomUUID(),start={action:'start',sessionId:sId,quizId:id,quizRevision:1,requestId};assert.ok(validQuizSessionAction(start));
 for(const bad of [{action:'answer'},{question:'different'},{points:10},{quizRevision:0}])assert.equal(validQuizSessionAction({...start,...bad}),false);
 assert.equal((await post('a',b0.context,start)).status,403);assert.equal((await post('a',a0.context,{...start,quizRevision:2})).status,409);
 const a1=await data(await post('a',a0.context,start)),b1=await data(await post('b',b0.context,start));assert.equal(a1.session.sessionId,b1.session.sessionId);assert.notEqual(a1.session.question,b1.session.question);assert.equal(a1.session.closesAtMs-a1.session.openedAtMs,45000);assert.doesNotMatch(JSON.stringify(a1),/correctIndex|answer|SECRET/);
 assert.equal((await post('a',a0.context,{...start,sessionId:crypto.randomUUID(),requestId:crypto.randomUUID()})).status,409);
 const proof=await managedLifecycleActor(new Request('https://a.test'+sessionPath,{headers:{Cookie:'sanci9517_session='+f.token.a}}),env,'site-default','a',true);assert.ok(proof?.host);
 const after=a1.session.closesAtMs+10,expired=await readQuizSessions(env,'site-default',proof,after);assert.equal(expired.sessions[0].state,'expired');
 db.exec("UPDATE site_twitch_connections SET access_token_ciphertext='changed' WHERE site_id='site-default'");assert.equal((await data(await req('a','a',undefined,{session}))).sessions[0].bindingCurrent,false);
 const close={action:'close',sessionId:sId,expectedVersion:1,requestId:crypto.randomUUID()};const closed=await mutateQuizSession(env,'site-default',proof,close,after);assert.equal(closed.code,'ok');assert.equal(closed.session.state,'closed');assert.equal(closed.session.closedAtMs,a1.session.closesAtMs);
 assert.equal((await post('a',a0.context,close)).status,409);assert.equal((await data(await req('b','b',undefined,{session}))).sessions[0].state,'open');
 assert.throws(()=>db.exec("UPDATE community_quiz_sessions SET state='open',version=1,closed_at_ms=NULL,closed_by=NULL,close_request_id=NULL WHERE site_id='site-default'"),/quiz_session_invalid_close/);
 assert.throws(()=>db.exec("DELETE FROM community_quiz_sessions"),/quiz_session_immutable/);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});
test('quiz session stale revision and final actor/host/schema revocation fail closed',async t=>{
 const f=await fixture(t),{db,env,req}=f,session=true;const a=await data(await req('a'));await data(await req('a','a',authorized(a.context,create())));
 const ctx=(await data(await req('a','a',undefined,{session}))).context;
 const start=rev=>({action:'start',sessionId:crypto.randomUUID(),quizId:id,quizRevision:rev,requestId:crypto.randomUUID()});
 const post=(a)=>req('a','a',authorized(ctx,a),{session});await data(await req('a','a',authorized(a.context,create({operation:'revise',expectedRevision:1,plan:{...plan,durationSeconds:30}}))));
 assert.equal((await post(start(1))).status,409);env.CREATOR_QUIZ_SESSION_READY='disabled';assert.equal((await req('a','a',undefined,{session})).status,503);assert.equal((await post(start(2))).status,503);env.CREATOR_QUIZ_SESSION_READY='enabled';
 f.race(()=>db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-default' AND user_id='a'"));assert.equal((await post(start(2))).status,403);db.exec("UPDATE site_memberships SET role='admin' WHERE site_id='site-default' AND user_id='a'");
 f.race(()=>db.exec("UPDATE site_domains SET status='revoked' WHERE hostname='a.test'"));assert.equal((await post(start(2))).status,403);db.exec("UPDATE site_domains SET status='verified' WHERE hostname='a.test'");assert.equal(db.prepare('SELECT count(*) n FROM community_quiz_sessions').get().n,0);
 const s=(await data(await post(start(2)))).session;assert.equal(s.closesAtMs-s.openedAtMs,30000);
 db.exec("DROP TRIGGER community_quiz_session_close_guard");db.exec("CREATE TRIGGER community_quiz_session_close_guard BEFORE UPDATE ON community_quiz_sessions BEGIN SELECT 1; END");assert.equal((await req('a','a',undefined,{session})).status,503);assert.equal((await post({action:'close',sessionId:s.sessionId,expectedVersion:1,requestId:crypto.randomUUID()})).status,503);
 assert.equal(db.prepare('SELECT state FROM community_quiz_sessions').get().state,'open');
});

test('quiz chat templates are fixed, disabled, zero-cost, no role or public catalogue and exact argument',async()=>{
 const {previewQuizCommands}=await import('../public/admin-chatbot-community.js'),{managedQuizTarget,quizAnswerOption}=await import('../src/core/community-quiz-chat.ts'),{compileDraft,emptyDraft,syntheticIdentity}=await import('../src/core/chatbot-workspace.ts');
 const p=previewQuizCommands(structuredClone(emptyDraft));assert.equal(p.ok,true);assert.equal(p.ready,2);assert.ok(p.rows.every(x=>!x.command.enabled&&x.command.pointsCost===0));
 const c=compileDraft({...structuredClone(emptyDraft),commands:p.rows.map(x=>x.command)},syntheticIdentity('site-default'),1);assert.equal(c.ok,true,JSON.stringify(c));assert.deepEqual(c.draft.commands.map(managedQuizTarget),['question','answer']);
 for(const cmd of c.draft.commands){for(const bad of [{pointsCost:1},{publicListed:true},{aliases:['other']},{template:'Other'},{roles:{anyOf:['subscriber'],allOf:[],noneOf:[],ownerBypass:false}}])assert.equal(managedQuizTarget({...cmd,...bad}),null);}
 assert.equal(quizAnswerOption('question',''),-1);assert.equal(quizAnswerOption('question','a'),null);assert.equal(quizAnswerOption('answer','d'),3);for(const s of ['','AA','A B','0','A\n','E'])assert.equal(quizAnswerOption('answer',s),null);
 assert.equal(previewQuizCommands({...structuredClone(emptyDraft),commands:[{id:'collision',trigger:'other',aliases:['kviz']}] }).ready,1);assert.equal(previewQuizCommands({...structuredClone(emptyDraft),prefix:'?'}).ok,false);
});

test('quiz aggregate projection withholds answer key and distribution until explicit close',async()=>{
 const {projectQuizResult}=await import('../src/core/community-quiz-results.ts'),now=Date.now(),base={session_id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',quiz_id:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',quiz_revision:1,state:'open',opened_at_ms:now-1000,closes_at_ms:now+29000,closed_at_ms:null,question:'Question',options_json:'["A","B"]',answer_count:2,correct_index:null,count0:null,count1:null,count2:null,count3:null};
 const open=projectQuizResult(base,now);assert.equal(open.answerCount,2);assert.equal(open.state,'open');assert.equal(open.correctIndex,null);assert.equal(open.counts,null);assert.equal(projectQuizResult(base,now+30000).state,'expired');
 assert.equal(projectQuizResult({...base,correct_index:1},now),null);assert.equal(projectQuizResult({...base,count0:2},now),null);
 const closed={...base,state:'closed',closed_at_ms:now,correct_index:1,count0:1,count1:1,count2:0,count3:0};assert.deepEqual(projectQuizResult(closed,now).counts,[1,1]);assert.equal(projectQuizResult(closed,now).correctIndex,1);
 for(const bad of [{count0:0},{count2:1},{correct_index:2},{answer_count:501},{closed_at_ms:now+1},{count1:null}])assert.equal(projectQuizResult({...closed,...bad},now),null);
});

test('quiz public consent separately gates exact question and closed result, revoke has no fallback',async t=>{
 const f=await fixture(t),{env,db,req}=f,session=true,pub={public:true},scope={hostSiteId:'site-default',hostname:'a.test',requiresVerifiedDomain:true};
 const d=await data(await req('a'));await data(await req('a','a',authorized(d.context,create())));
 const sx=(await data(await req('a','a',undefined,{session}))).context,sessionId='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
 await data(await req('a','a',authorized(sx,{action:'start',sessionId,quizId:id,quizRevision:1,requestId:crypto.randomUUID()}),{session}));
 const a=await data(await req('a','a',undefined,pub)),b=await data(await req('b','b',undefined,pub));assert.notEqual(a.context,b.context);assert.equal(a.grant,null);assert.equal(await readQuizPublic(env,'site-default',scope),null);
 const show=(action,version,expectedGrantVersion)=>({action,sessionId,sessionVersion:version,expectedGrantVersion,requestId:crypto.randomUUID()});
 const post=(x,ctx=a.context)=>req('a','a',authorized(ctx,x),pub);
 assert.ok(validQuizPublicAction(show('showQuestion',1,0)));assert.equal(validQuizPublicAction(show('showResults',1,0)),false);
 assert.equal((await post(show('showQuestion',1,0),b.context)).status,403);assert.equal((await post(show('showResults',2,0))).status,409);
 const grant=(await data(await post(show('showQuestion',1,0)))).grant;assert.equal(grant.state,'question');assert.equal(grant.visible,true);
 const question=await readQuizPublic(env,'site-default',scope);assert.equal(question.mode,'question');assert.equal(question.correctIndex,null);assert.equal(question.counts,null);assert.equal(question.question,plan.question);assert.doesNotMatch(JSON.stringify(question),/sessionId|quizId|actor|viewer/);assert.equal(await readQuizPublic(env,'site-other',{...scope,hostSiteId:'site-other',hostname:'b.test'}),null);
 assert.equal((await post(show('showQuestion',1,0))).status,409);
 await data(await req('a','a',authorized(sx,{action:'close',sessionId,expectedVersion:1,requestId:crypto.randomUUID()}),{session}));assert.equal(await readQuizPublic(env,'site-default',scope),null);
 const resultGrant=(await data(await post(show('showResults',2,1)))).grant;assert.equal(resultGrant.version,2);const closed=await readQuizPublic(env,'site-default',scope);assert.equal(closed.mode,'results');assert.equal(closed.correctIndex,0);assert.deepEqual(closed.counts,[0,0,0]);
 db.exec("UPDATE site_domains SET status='revoked' WHERE hostname='a.test'");assert.equal(await readQuizPublic(env,'site-default',scope),null);db.exec("UPDATE site_domains SET status='verified' WHERE hostname='a.test'");
 const revoke={action:'revoke',sessionId,expectedGrantVersion:2,requestId:crypto.randomUUID()};assert.equal((await data(await post(revoke))).grant.state,'revoked');assert.equal(await readQuizPublic(env,'site-default',scope),null);assert.equal((await post(revoke)).status,409);
 assert.equal(db.prepare('SELECT count(*) n FROM community_quiz_public_grants').get().n,3);assert.throws(()=>db.exec("UPDATE community_quiz_public_grants SET state='question'"),/quiz_public_immutable/);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('quiz OBS is independent of public consent, exact tenant and no fallback',async t=>{
 const {env,db,req}=await fixture(t),session=true,pub={public:true},obs={overlay:true},scope={hostSiteId:'site-default',hostname:'a.test',requiresVerifiedDomain:true};
 const d=await data(await req('a'));await data(await req('a','a',authorized(d.context,create())));
 const sx=(await data(await req('a','a',undefined,{session}))).context,sessionId='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
 await data(await req('a','a',authorized(sx,{action:'start',sessionId,quizId:id,quizRevision:1,requestId:crypto.randomUUID()}),{session}));
 const a=await data(await req('a','a',undefined,obs)),b=await data(await req('a','a',undefined,pub));assert.notEqual(a.context,b.context);
 const show=(action,sessionVersion,expectedGrantVersion)=>({action,sessionId,sessionVersion,expectedGrantVersion,requestId:crypto.randomUUID()});
 assert.equal(await readQuizOverlay(env,'site-default'),null);
 assert.equal((await req('a','a',authorized(b.context,show('showQuestion',1,0)),obs)).status,403);
 await data(await req('a','a',authorized(a.context,show('showQuestion',1,0)),obs));const q=await readQuizOverlay(env,'site-default');assert.equal(q.mode,'question');assert.equal(q.correctIndex,null);assert.equal(q.counts,null);assert.equal(await readQuizPublic(env,'site-default',scope),null);assert.equal(await readQuizOverlay(env,'site-other'),null);
 await data(await req('a','a',authorized(b.context,show('showQuestion',1,0)),pub));
 await data(await req('a','a',authorized(a.context,{action:'revoke',sessionId,expectedGrantVersion:1,requestId:crypto.randomUUID()}),obs));assert.equal(await readQuizOverlay(env,'site-default'),null);assert.equal((await readQuizPublic(env,'site-default',scope)).mode,'question');
 await data(await req('a','a',authorized(sx,{action:'close',sessionId,expectedVersion:1,requestId:crypto.randomUUID()}),{session}));
 await data(await req('a','a',authorized(a.context,show('showResults',2,2)),obs));const r=await readQuizOverlay(env,'site-default');assert.equal(r.mode,'results');assert.equal(r.correctIndex,0);assert.deepEqual(r.counts,[0,0,0]);assert.equal(await readQuizPublic(env,'site-default',scope),null);
 assert.doesNotMatch(JSON.stringify(r),/sessionId|quizId|actor|viewer/);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('quiz exact bounded sampled own current drafts: ordered tie, read-only and future timestamp refusal',async t=>{
 const f=await fixture(t),{env,req,token}=f;const proof=await managedLifecycleActor(new Request('https://a.test'+path,{headers:{Cookie:'sanci9517_session='+token.a}}),env,'site-default','a',true);assert.ok(proof?.host);
 const at=Date.now()-1000,other='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';for(const key of [other,id])assert.equal((await mutateQuizDraft(env,'site-default',proof,create({quizId:key}),at)).code,'ok');
 const before=f.writes,sample=await readQuizDrafts(env,'site-default',proof,at+1);assert.equal(sample.sampledAt,at+1);assert.deepEqual(sample.drafts.map(r=>r.quizId),[id,other]);assert.ok(sample.drafts.every(r=>r.bindingCurrent&&r.updatedAtMs===at));assert.equal(f.writes,before);
 assert.deepEqual(await readQuizDrafts(env,'site-default',proof,at-1),{code:'storage_unavailable'});assert.deepEqual((await data(await req('b'))).drafts,[]);
 assert.equal((await mutateQuizDraft(env,'site-default',proof,{operation:'cancel',quizId:id,expectedRevision:1,requestId:crypto.randomUUID()},at+2)).code,'ok');const ended=await readQuizDrafts(env,'site-default',proof,at+3);assert.equal(ended.drafts[0].state,'cancelled');assert.equal(ended.drafts[0].bindingCurrent,false);
});
