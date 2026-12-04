import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {hashSessionToken} from '../src/core/auth/session.ts';
import {adminCommunityRoute,publicCommunityRoute} from '../src/routes/admin/community-participation.ts';
import {acceptVerifiedCommunityChat} from '../src/core/community-twitch-bridge.ts';
import {insertRound,openRound,receiveParticipant,nextPlayer,closeRound,drawWinner,publishWinner,fetchPublicState,fetchAdminState} from '../src/core/community-participation.ts';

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
 const migration=readFileSync(new URL('../scripts/pending/0041_community_participation.sql',import.meta.url),'utf8');
 sql.exec(migration);sql.exec(migration);
 const adapter={prepare(query){
  const stmt=sql.prepare(query);let params=[];
  return {bind(...args){params=args;return this},async first(){return stmt.get(...params)??null},async run(){
   const data=stmt.run(...params);return {meta:{changes:data.changes},results:[]}
  },async all(){
   if(!stmt.columns().length){const r=stmt.run(...params);return {results:[],meta:{changes:r.changes}}}
   const results=stmt.all(...params);return {results,meta:{changes:/^(UPDATE|INSERT|DELETE)/i.test(query.trim())?sql.prepare('SELECT changes() n').get().n:0}}
  }};
 },async batch(statements){
  sql.exec('BEGIN');try{const results=[];for(const stmt of statements)results.push(await stmt.all());sql.exec('COMMIT');return results}
  catch(e){sql.exec('ROLLBACK');throw e}
 }};
 const env={DB:adapter,SITE_MEMBERSHIP_ENFORCEMENT:'enabled',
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
 assert.deepEqual(p,{title:'Queue',rules:'',deadline:now+50000,state:'open',count:0,winner:null});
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
 assert.equal(await publishWinner(db,site,'p',now+10,(await fetchAdminState(db,site,'giveaway',false,now+10)).draws[0].id),true);
 const first=(await fetchPublicState(db,site,'giveaway',now+11)).winner;
 assert.match(first,/viewer_[23]/);
 assert.equal(await drawWinner(db,site,'p','a',now+12,1),true);
 assert.equal((await fetchPublicState(db,site,'giveaway',now+13)).winner,first);
 assert.equal(await publishWinner(db,site,'p',now+14,(await fetchAdminState(db,site,'giveaway',false,now+14)).draws[0].id),true);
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
