import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';

const bundle=process.env.COMMUNITY_WORKER_BUNDLE;
test('real Worker and D1: two rehearsal workflows, public isolation and guarded Admin assets',{skip:!bundle},async t=>{
 const origin='https://sanci9517-streamer-brand.sandor-bogadi95.workers.dev';
 const token='only-an-isolated-qa-session';
 const hash=createHash('sha256').update(token).digest('base64url');
 const mf=new Miniflare(convertV4MiniflareOptions({
  compatibilityDate:'2026-09-08',modules:true,script:(await readFile(bundle,'utf8')).split('\n//# sourceMappingURL=')[0],
  d1Databases:['DB'],r2Buckets:['MEDIA'],
  bindings:{SITE_MEMBERSHIP_ENFORCEMENT:'enabled',COMMUNITY_PARTICIPATION_ENABLED:'enabled'},
  serviceBindings:{ASSETS:async request=>{
   const pathname=new URL(request.url).pathname;
   if(!['/admin-community.html','/admin-home.html'].includes(pathname))return new Response('Not found',{status:404});
   return new Response(await readFile(new URL('../public'+pathname,import.meta.url)),{headers:{'Content-Type':'text/html'}});
  }}
 }));
 t.after(async()=>await mf.dispose());
 const db=await mf.getD1Database('DB');
 const seed=`
 CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE sessions(user_id TEXT,token_hash TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
 INSERT INTO sites VALUES('site-default','SANCI próba','active');
 INSERT INTO users VALUES('qa','browser-test@example.invalid','QA','admin',1);
 INSERT INTO site_memberships VALUES('qa','site-default','admin','active');
 INSERT INTO sessions VALUES('qa','${hash}','${new Date(Date.now()+3600000).toISOString()}');
 `+(await readFile(new URL('../scripts/pending/0041_community_participation.sql',import.meta.url),'utf8'))+'\n'+(await readFile(new URL('../scripts/pending/0042_twitch_eventsub_delivery_log.sql',import.meta.url),'utf8'))+'\n'+(await readFile(new URL('../scripts/pending/0047_community_chatbot.sql',import.meta.url),'utf8'));
 for(const piece of seed.replace(/^\s*--[^\n]*$/gm,'').split(';')){
  const statement=piece.trim();if(statement)await db.prepare(statement).run();
 }
 async function hit(url,body=undefined,{authenticated=true,cross=false}={}){
  const headers=new Headers(authenticated?{Cookie:'sanci9517_session='+token}:{});
  if(body!==undefined){headers.set('Content-Type','application/json');headers.set('Origin',cross?'https://outside.test':origin);}
  return mf.dispatchFetch(origin+url,{headers,redirect:'manual',...(body===undefined?{}:{method:'POST',body:JSON.stringify(body)})});
 }
 const admin='/admin/community';
 assert.equal((await hit(admin,undefined,{authenticated:false})).status,302);
 assert.equal((await hit('/admin-community.html')).status,410);
 assert.match(await (await hit(admin)).text(),/Twitch|Próbakör|Próbamód/);
 assert.match(await (await hit('/admin')).text(),/href="\/admin\/community"/);
 const game='/api/admin/community-participation?kind=game&mode=test';
 const prize='/api/admin/community-participation?kind=giveaway&mode=test';
 const pub=kind=>'/api/public/community-participation?kind='+kind;
 const action=async(url,payload)=>{
  const response=await hit(url,payload);
  const parsed=await response.json();assert.equal(response.status,200,JSON.stringify(parsed));return parsed.data;
 };
 assert.equal((await hit(game,{action:'create',title:'Külső'}, {cross:true})).status,403);
 const g=await action(game,{action:'create',title:'Próbakör',capacity:1});
 await action(game,{action:'open',roundId:g.id});
 for(const slot of [1,1,2])await action(game,{action:'rehearse',command:'!kor',roundId:g.id,slot});
 let queue=(await (await hit(game)).json()).data;
 assert.deepEqual(queue.queue,{capacity:1,seatedCount:1,waitlistCount:1,availableSlots:0});
 const first={action:'next',roundId:g.id,expectedNextLogin:queue.entries[0].login,expectedNextJoinedAt:queue.entries[0].joined_at};
 assert.equal((await action(game,first)).login,'proba_1');
 assert.equal((await hit(game,first)).status,409);
 queue=(await (await hit(game)).json()).data;
 const next=queue.entries.find(e=>e.status==='waiting');
 assert.equal((await action(game,{action:'next',roundId:g.id,expectedNextLogin:next.login,expectedNextJoinedAt:next.joined_at})).login,'proba_2');
 await action(game,{action:'close',roundId:g.id});
 assert.equal((await (await hit(pub('game'),undefined,{authenticated:false})).json()).data,null);

 const p=await action(prize,{action:'create',title:'Próba nyeremény',rules:'Tesztfeltételek',deadline:new Date(Date.now()+3600000).toISOString()});
 await action(prize,{action:'open',roundId:p.id});
 for(const slot of [1,2])await action(prize,{action:'rehearse',command:'!nyeremeny',roundId:p.id,slot});
 await action(prize,{action:'close',roundId:p.id});
 await action(prize,{action:'draw',roundId:p.id,expectedDraws:0});
 assert.equal((await hit(prize,{action:'draw',roundId:p.id,expectedDraws:0})).status,409);
 await action(prize,{action:'draw',roundId:p.id,expectedDraws:1});
 const state=(await (await hit(prize)).json()).data;
 assert.equal(state.entries.length,2);
 assert.equal(state.draws.length,2);
 assert.notEqual(state.draws[0].login,state.draws[1].login);
 assert.equal((await hit(prize,{action:'publish',roundId:p.id,expectedDrawId:state.draws[0].id})).status,409);
 assert.equal((await (await hit(pub('giveaway'),undefined,{authenticated:false})).json()).data,null);
});
