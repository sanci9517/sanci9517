import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {hashSessionToken} from '../src/core/auth/session.ts';
import {adminCommunityRoute,publicCommunityRoute} from '../src/routes/admin/community-participation.ts';
import {acceptVerifiedCommunityChat} from '../src/core/community-twitch-bridge.ts';
import {insertRound,openRound,reopenGameRound,receiveParticipant,nextPlayer,closeRound,drawWinner,publishWinner,fetchPublicState,fetchAdminState,auditedDrawIndex,maintainCommunityRetention} from '../src/core/community-participation.ts';

const site='site-default', site2='other', host='https://local.test', now=Date.now();
function setup(t){
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
 sql.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE sessions(user_id TEXT,token_hash TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
 INSERT INTO sites VALUES('site-default','active'),('other','active');
 INSERT INTO users VALUES('a','admin@test','Admin','admin',1),('e','editor@test','Editor','editor',1);
 INSERT INTO site_memberships VALUES('a','site-default','admin','active'),('e','site-default','editor','active');`);
 for(const name of ['0041_community_participation.sql','0042_twitch_eventsub_delivery_log.sql','0047_community_chatbot.sql']){
  const migration=readFileSync(new URL('../scripts/pending/'+name,import.meta.url),'utf8');
  sql.exec(migration);sql.exec(migration);
 }
 let lane=Promise.resolve();
 const adapter={prepare(query){
  const stmt=sql.prepare(query);let params=[];
  return {bind(...args){params=args;return this},async first(){return stmt.get(...params)??null},async run(){
   const data=stmt.run(...params);return {meta:{changes:data.changes},results:[]}
  },async all(){
   if(!stmt.columns().length){const r=stmt.run(...params);return {results:[],meta:{changes:r.changes}}}
   const results=stmt.all(...params);return {results,meta:{changes:/^(UPDATE|INSERT|DELETE)/i.test(query.trim())?sql.prepare('SELECT changes() n').get().n:0}}
  }};
 },batch(statements){
  const task=lane.then(async()=>{
   sql.exec('BEGIN');try{const results=[];for(const stmt of statements)results.push(await stmt.all());sql.exec('COMMIT');return results}
   catch(e){sql.exec('ROLLBACK');throw e}
  });
  lane=task.catch(()=>{});return task;
 }};
 sql.exec(`CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,broadcaster_id TEXT NOT NULL,status TEXT NOT NULL);
  INSERT INTO site_twitch_connections VALUES('owner','site-default','400','connected');`);
 sql.exec(readFileSync(new URL('../scripts/pending/0043_chatbot_foundation.sql',import.meta.url),'utf8'));
 sql.exec(`INSERT INTO chatbot_configs(site_id,draft_revision,draft_json,active_revision,active_json,paused,updated_at)
  VALUES ('site-default',1,'{}',1,'{}',0,0);
  INSERT INTO chatbot_subscriptions VALUES ('site-default','sub-1','400','456','https://local.test/api/integrations/twitch/chatbot/webhook','enabled',0);
  INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,
   refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at)
  VALUES ('bot-conn','site-default','a','400','456','bot','secret','iv','secret','iv','[]','2099-01-01','connected','2026-12-06');`);
 const env={DB:adapter,SITE_MEMBERSHIP_ENFORCEMENT:'enabled',TWITCH_CHATBOT_EVENTSUB_SECRET:'local-signed-secret',
   COMMUNITY_PARTICIPATION_ENABLED:'enabled',COMMUNITY_CHAT_INGRESS_READY:'enabled',
   COMMUNITY_TWITCH_BROADCASTER_ID:'400',COMMUNITY_GIVEAWAYS_ENABLED:'enabled'};
 return {env,sql,db:adapter};
}
async function request(env,kind,mode,payload,token='owner',origin=host){
 const headers=new Headers();
 if(token)headers.set('Cookie','sanci9517_session='+token);
 if(payload!==undefined){headers.set('Content-Type','application/json');headers.set('Origin',origin)}
 return adminCommunityRoute(new Request(host+'/api/admin/community-participation?kind='+kind+'&mode='+mode,
  {headers,...(payload===undefined?{}:{method:'POST',body:JSON.stringify(payload)})}),env,site);
}
async function signIn(sql){
 const insert=sql.prepare('INSERT INTO sessions VALUES(?,?,?)');
 insert.run('a',await hashSessionToken('owner'),new Date(now+3600000).toISOString());
 insert.run('e',await hashSessionToken('editor'),new Date(now+3600000).toISOString());
}
function ev(command,id,at,receipt='m'+at, extra={}){
 return {site,command,id,login:'viewer_'+id,at,now:at,rehearsal:false,receipt,...extra};
}
test('queue is scoped, FIFO, deduplicated and leaves no public names',async t=>{
 const {db}=setup(t);
 await insertRound(db,site,'g','a','game',false,'Queue','',now+50000,now);
 await insertRound(db,site2,'other-game','a','game',false,'Other','',null,now);
 await insertRound(db,site,'test','a','game',true,'Rehearsal','',null,now);
 assert.equal(await receiveParticipant(db,ev('!kor','early',now+1)),false);
 assert.equal(await openRound(db,site,'g',now+2),true);
 assert.equal(await openRound(db,site,'test',now+2),true);
 assert.equal(await receiveParticipant(db,ev('!kor','1',now+3)),true);
 assert.equal(await receiveParticipant(db,ev('!kor','1',now+3)),false);
 assert.equal(await receiveParticipant(db,ev('!kor','1',now+4)),false);
 assert.equal(await receiveParticipant(db,ev('!kor','2',now+5)),true);
 assert.equal(await receiveParticipant(db,ev('!kilep','1',now+6)),true);
 assert.equal(await receiveParticipant(db,ev('!kor','1',now+7)),true);
 assert.equal(await receiveParticipant(db,ev('!kor','3',now+8,'rehearsal',{rehearsal:true})),true);
 assert.equal(await receiveParticipant(db,ev('!kilep','5',now+9)),true);
 assert.equal(await receiveParticipant(db,ev('!kor','5',now+8,'older-late',{now:now+10})),false);
 assert.equal(await nextPlayer(db,site2,'g'),null);
 assert.equal(await nextPlayer(db,site,'g'),'viewer_2');
 assert.equal(await nextPlayer(db,site,'g'),'viewer_1');
 assert.equal(await nextPlayer(db,site,'g'),null);
 const p=await fetchPublicState(db,site,'game',now+10);
 assert.deepEqual(p,{title:'Queue',rules:'',deadline:now+50000,state:'open',count:0,requiredRole:'all',capacity:500,seatedCount:0,waitlistCount:0,availableSlots:500,winner:null});
 assert.equal(await closeRound(db,site,'g',now+11),true);
 assert.equal(await receiveParticipant(db,ev('!kor','4',now+12)),false);
});
test('draws retain all entries, exclude all past winners, and require separate public release',async t=>{
 const {db}=setup(t);
 await insertRound(db,site,'p','a','giveaway',false,'Prize','Rules',now+1000,now);
 await openRound(db,site,'p',now+1);
 for(let i=2;i<5;i++)assert.equal(await receiveParticipant(db,ev('!nyeremeny',''+i,now+i)),true);
 assert.equal(await receiveParticipant(db,ev('!visszavon','4',now+5)),true);
 assert.equal(await drawWinner(db,site,'p','a',now+6,0),false);
 assert.equal(await closeRound(db,site,'p',now+7),true);
 assert.equal(await drawWinner(db,site,'p','a',now+8,0),true);
 assert.equal(await drawWinner(db,site,'p','a',now+9,0),false,'a duplicate draw request cannot redraw');
 assert.equal((await fetchPublicState(db,site,'giveaway',now+9)).winner,null);
 assert.equal(await publishWinner(db,site,'p',now+10,(await fetchAdminState(db,site,'giveaway',false,now+10)).draws[0].id,'a'),true);
 const first=(await fetchPublicState(db,site,'giveaway',now+11)).winner;
 const firstDraw=(await fetchAdminState(db,site,'giveaway',false,now+11)).draws[0];
 assert.equal(await publishWinner(db,site,'p',now+11,firstDraw.id,'a'),false);
 assert.equal(firstDraw.algorithm,'sha256-rejection-v1');
 assert.equal(firstDraw.candidate_count,2);
 assert.equal(firstDraw.selected_index,await auditedDrawIndex(firstDraw.seed,firstDraw.snapshot_digest,firstDraw.candidate_digest,1,2));
 assert.match(first,/viewer_[23]/);
 assert.equal(await drawWinner(db,site,'p','a',now+12,1),true);
 assert.equal((await fetchPublicState(db,site,'giveaway',now+13)).winner,first);
 assert.equal(await publishWinner(db,site,'p',now+14,(await fetchAdminState(db,site,'giveaway',false,now+14)).draws[0].id,'a'),true);
 assert.notEqual((await fetchPublicState(db,site,'giveaway',now+15)).winner,first);
 assert.equal(await drawWinner(db,site,'p','a',now+16,2),false);
 const a=await fetchAdminState(db,site,'giveaway',false,now+17);
 assert.equal(a.entries.length,3);assert.equal(a.draws.length,2);
});
test('admin requires a site-admin session, same-origin writes, and separate rehearsal data',async t=>{
 const {env,sql}=setup(t);await signIn(sql);
 assert.equal((await request(env,'game','test',undefined,null)).status,401);
 assert.equal((await request(env,'game','test',undefined,'editor')).status,403);
 assert.equal((await request(env,'game','test',{action:'create',title:'a'},'owner','https://other.test')).status,403);
 assert.equal((await request(env,'game','test',{action:'create',title:'a'.repeat(9000)})).status,400);
 assert.equal((await request(env,'giveaway','test',{action:'create',title:'a'})).status,400);
 const saved=await request(env,'game','test',{action:'create',title:'Test'});
 const id=(await saved.json()).data.id;
 assert.equal((await request(env,'game','test',{action:'open',roundId:id})).status,200);
 assert.equal((await request(env,'game','test',{action:'rehearse',command:'!kor',roundId:id,slot:1})).status,200);
 assert.equal((await request(env,'game','live',{action:'close',roundId:id})).status,404);
 const publicRes=await publicCommunityRoute(new Request(host+'/api/public/community-participation?kind=game'),env,site);
 assert.equal((await publicRes.json()).data,null);
 assert.equal((await publicCommunityRoute(new Request(host+'/api/public/community-participation?kind=game'),env,site2)).status,404);
 const live=await (await request(env,'game','live',{action:'create',title:'Real'})).json();
 const disabled={...env,COMMUNITY_CHAT_INGRESS_READY:'off'};
 assert.equal((await request(disabled,'game','live',{action:'open',roundId:live.data.id})).status,409);
});
test('chat bridge accepts only approved channel, recent recognized commands and enabled live scope',async t=>{
 const {db,env}=setup(t);
 await insertRound(db,site,'g','a','game',false,'Queue','',now+10000,now-10);
 await openRound(db,site,'g',now-5);
 const event={broadcasterId:'400',chatterId:'599',chatterLogin:'Viewer599',messageId:'e1',text:'  !KOR  ',occurredAt:now};
 for(const [which,override] of [[site2,{}],[site,{broadcasterId:'999'}],[site,{text:'!kor extra'}],[site,{occurredAt:now-600001}],[site,{chatterId:'400'}]]){
  assert.equal(await acceptVerifiedCommunityChat(env,which,{...event,...override},now),false);
 }
 assert.equal(await acceptVerifiedCommunityChat({...env,COMMUNITY_CHAT_INGRESS_READY:'disabled'},site,event,now),false);
 assert.equal(await acceptVerifiedCommunityChat(env,site,event,now),true);
 assert.equal(await acceptVerifiedCommunityChat(env,site,event,now),false);
 assert.equal((await fetchPublicState(db,site,'game',now)).count,1);
});

test('concurrent final seats, leave/next promotion and replay are bounded and FIFO',async t=>{
 const {db}=setup(t);
 await insertRound(db,site,'bounded','a','game',false,'Queue','',now+50000,now,{capacity:2,required_role:'all'});
 await openRound(db,site,'bounded',now+1);
 assert.equal(await receiveParticipant(db,ev('!kor','one',now+2)),true);
 assert.deepEqual(await Promise.all([
  receiveParticipant(db,ev('!kor','three',now+3,'three')),
  receiveParticipant(db,ev('!kor','two',now+3,'two'))
 ]),[true,true]);
 assert.equal(await receiveParticipant(db,ev('!kor','two',now+4,'two')),false);
 let state=await fetchAdminState(db,site,'game',false,now+5);
 assert.deepEqual(state.queue,{capacity:2,seatedCount:2,waitlistCount:1,availableSlots:0});
 assert.deepEqual(state.entries.map(e=>[e.login,e.placement,e.queuePosition]),[
  ['viewer_one','seat',1],['viewer_three','seat',2],['viewer_two','waitlist',3]]);
 assert.equal(await receiveParticipant(db,ev('!kilep','one',now+5)),true);
 state=await fetchAdminState(db,site,'game',false,now+6);
 assert.deepEqual(state.queue,{capacity:2,seatedCount:2,waitlistCount:0,availableSlots:0});
 assert.equal(state.entries.find(e=>e.login==='viewer_two').placement,'seat');
 const expected={login:'viewer_three',joinedAt:now+3};
 assert.equal(await nextPlayer(db,site,'bounded',expected),'viewer_three');
 assert.equal(await nextPlayer(db,site,'bounded',expected),null,'next retry cannot call another person');
 assert.deepEqual((await fetchAdminState(db,site,'game',false,now+7)).queue,{capacity:2,seatedCount:1,waitlistCount:0,availableSlots:1});
});
test('reopen preserves earlier entries, rejects stale events and never opens two same-kind rounds',async t=>{
 const {db}=setup(t);
 await insertRound(db,site,'g','a','game',false,'G','',now+1000,now,{capacity:1,required_role:'all'});
 await openRound(db,site,'g',now+1);await receiveParticipant(db,ev('!kor','one',now+2));
 await closeRound(db,site,'g',now+3);
 assert.equal(await reopenGameRound(db,site2,'g',now+4,now+2000),false);
 assert.equal(await reopenGameRound(db,site,'g',now+4,now+2000),true);
 assert.equal(await receiveParticipant(db,ev('!kor','stale',now+3,'old',{now:now+5})),false);
 assert.equal(await receiveParticipant(db,ev('!kor','new',now+5)),true);
 assert.equal((await fetchPublicState(db,site,'game',now+6)).waitlistCount,1);
 await closeRound(db,site,'g',now+7);
 await insertRound(db,site,'g2','a','game',false,'New','',now+2000,now+8);await openRound(db,site,'g2',now+9);
 assert.equal(await reopenGameRound(db,site,'g',now+10,now+2000),false);
 await insertRound(db,site,'p','a','giveaway',false,'Prize','Rules',now+2000,now);await openRound(db,site,'p',now+1);
 await closeRound(db,site,'p',now+3);
 assert.equal(await reopenGameRound(db,site,'p',now+10,now+2000),false);
});
test('snapshot is immutable, concurrent draw/reveal deduplicates, audit recomputes from frozen rows',async t=>{
 const {db,sql}=setup(t);
 await insertRound(db,site,'snap','a','giveaway',false,'Prize','Rules',now+1000,now);
 await openRound(db,site,'snap',now+1);
 for(const id of ['one','two','three'])await receiveParticipant(db,ev('!nyeremeny',id,now+2,'entry-'+id));
 await receiveParticipant(db,ev('!visszavon','two',now+3));
 assert.equal(await closeRound(db,site,'snap',now+4),true);
 const frozen=sql.prepare('SELECT participant_id,login,joined_at FROM community_giveaway_snapshot_entries ORDER BY participant_id').all();
 assert.deepEqual(frozen.map(e=>e.participant_id),['one','three']);
 assert.equal(await receiveParticipant(db,ev('!visszavon','one',now+5)),false);
 // A manual change outside the domain must not alter the already frozen candidate set.
 sql.exec("UPDATE community_entries SET status='left',login='changed' WHERE participant_id='one'");
 const draws=await Promise.all([drawWinner(db,site,'snap','a',now+6,0),drawWinner(db,site,'snap','a',now+6,0)]);
 assert.equal(draws.filter(Boolean).length,1);
 const first=(await fetchAdminState(db,site,'giveaway',false,now+7)).draws[0];
 const digest=async rows=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(rows)))).toString('hex');
 assert.equal(first.snapshot_digest,await digest(frozen.map(e=>[e.participant_id,e.login,e.joined_at])));
 assert.equal(first.candidate_digest,await digest(frozen.map(e=>e.participant_id)));
 assert.equal(first.login,frozen[first.selected_index].login);
 assert.equal((await fetchPublicState(db,site,'giveaway',now+7)).count,2);
 assert.equal(await publishWinner(db,site2,'snap',now+8,first.id,'foreign'),false);
 const reveals=await Promise.all([publishWinner(db,site,'snap',now+8,first.id,'a'),publishWinner(db,site,'snap',now+8,first.id,'b')]);
 assert.equal(reveals.filter(Boolean).length,1);
 assert.equal((await fetchPublicState(db,site,'giveaway',now+9)).winner,first.login);
 assert.equal(sql.prepare('SELECT published_by FROM community_giveaway_draw_audit').get().published_by,'a');
 await maintainCommunityRetention(db,site,now+31*24*60*60*1000);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM community_giveaway_draw_audit').get().n,0);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM community_giveaway_snapshot_entries').get().n,0);
 assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM community_rounds').get().n,0);
});
test('admin validates role/capacity, requires next expectations and live reopen confirmation',async t=>{
 const {env,sql}=setup(t);await signIn(sql);
 assert.equal((await request(env,'game','test',{action:'create',title:'Bad capacity',capacity:501})).status,400);
 assert.equal((await request(env,'game','test',{action:'create',title:'Bad role',requiredRole:'admin'})).status,400);
 const saved=await (await request(env,'game','test',{action:'create',title:'Restricted',capacity:1,requiredRole:'vip'})).json();
 const roundId=saved.data.id;
 await request(env,'game','test',{action:'open',roundId});
 const rejected=await (await request(env,'game','test',{action:'rehearse',command:'!kor',roundId,slot:1})).json();
 assert.equal(rejected.data.applied,false);
 const accepted=await (await request(env,'game','test',{action:'rehearse',command:'!kor',roundId,slot:2,role:'vip'})).json();
 assert.equal(accepted.data.applied,true);
 assert.equal((await request(env,'game','test',{action:'next',roundId})).status,400);
 const state=(await (await request(env,'game','test')).json()).data;
 assert.equal((await request(env,'game','test',{action:'next',roundId,expectedNextLogin:state.entries[0].login,expectedNextJoinedAt:state.entries[0].joined_at})).status,200);
 const live=(await (await request(env,'game','live',{action:'create',title:'Live'})).json()).data.id;
 await request(env,'game','live',{action:'open',roundId:live});
 await request(env,'game','live',{action:'close',roundId:live});
 assert.equal((await request(env,'game','live',{action:'reopen',roundId:live})).status,409);
 assert.equal((await request(env,'game','live',{action:'reopen',roundId:live,confirmed:true})).status,200);
});

test('public readiness requires current signed bot binding even when legacy ID is configured',async t=>{
 const {db,env,sql}=setup(t);
 await insertRound(db,site,'g','a','game',false,'Queue','',now+50000,now-1000);
 await openRound(db,site,'g',now-500);
 const request=new Request(host+'/api/public/community-participation?kind=game');
 const read=async flags=>(await (await publicCommunityRoute(request,{...env,...flags},site)).json()).data;
 assert.equal((await read({COMMUNITY_TWITCH_BROADCASTER_ID:undefined})).state,'open');
 sql.exec("UPDATE chatbot_configs SET paused=1");
 assert.equal((await read({})).state,'paused');
 sql.exec("UPDATE chatbot_configs SET paused=0");
 assert.equal((await read({TWITCH_CHATBOT_EVENTSUB_SECRET:undefined})).state,'paused');
 assert.equal((await read({COMMUNITY_TWITCH_BROADCASTER_ID:'999'})).state,'paused');
 assert.equal((await read({})).streamState,'unknown');
});

test('targeted community queue proof matches only current exact own viewer projection and fails upon rank/role/round epoch changes',async t=>{
 const {db,sql}=setup(t);
 const {readTargetedCommunityQueue,targetedCommunityQueueFence}=await import('../src/core/community-participation.ts');
 await insertRound(db,site,'target','a','game',false,'private title','private rules',now+50000,now,{capacity:1,required_role:'subscriber'});
 await insertRound(db,site2,'peer','a','game',false,'Other','',null,now);
 await openRound(db,site,'target',now+1);await openRound(db,site2,'peer',now+1);
 sql.prepare("INSERT INTO community_entries VALUES('target','1','other-hidden','waiting',?,?)").run(now+2,now+2);
 sql.prepare("INSERT INTO community_entries VALUES('target','2','viewer-hidden','waiting',?,?)").run(now+3,now+3);
 const at=now+4,read=(siteId=site,round='target',badges=['subscriber'])=>readTargetedCommunityQueue(db,siteId,'400',round,'2',badges,at);
 assert.equal(await read(site2),null);assert.equal(await read(site,'peer'),null);assert.equal(await read(site,'target',[]),null);
 const proof=await read();assert.equal(proof.state.position,2);assert.equal(proof.state.queue.waitlistCount,1);
 assert.doesNotMatch(JSON.stringify(proof),/other-hidden|viewer-hidden|private title|private rules/);
 const matches=async p=>{const fence=targetedCommunityQueueFence(p,at);return !!await db.prepare("SELECT 1 WHERE "+fence.sql).bind(...fence.args).first();};
 assert.equal(await matches(proof),true);assert.equal(await matches({...proof}),false);
 sql.prepare("UPDATE community_entries SET status='called' WHERE round_id='target' AND participant_id='1'").run();
 assert.equal(await matches(proof),false);
 const next=await read();assert.equal(next.state.position,1);assert.equal(await matches(next),true);
 sql.prepare("UPDATE community_round_options SET required_role='vip' WHERE round_id='target'").run();
 assert.equal(await matches(next),false);assert.equal(await read(),null);
 const vip=await read(site,'target',['vip']);assert.equal(await matches(vip),true);
 sql.prepare("UPDATE community_rounds SET opened_at=opened_at+1 WHERE id='target'").run();
 assert.equal(await matches(vip),false);
 await closeRound(db,site,'target',at+1);
 assert.equal(await matches(vip),false);assert.equal(await read(site,'target',['vip']),null);
});
