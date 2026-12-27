import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {validMediaCatalogueAction,readMediaCatalogue,mutateMediaCatalogue} from '../src/core/community-media-request-catalog.ts';
import {communityMediaReviewRoute} from '../src/routes/admin/community-media-request-review.ts';
import {validMediaReviewAction} from '../src/core/community-media-request-review.ts';
import {communityMediaCatalogueRoute} from '../src/routes/admin/community-media-request-catalog.ts';
import {tenantAdministrationAllowed} from '../src/core/tenant-admin-boundary.ts';
import {generateTenantSessionToken,hashTenantSessionToken} from '../src/core/auth/session.ts';
const path='/api/admin/community/media-request-catalog',id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',external='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',make=(args={})=>({action:'bind',assetId:id,expectedVersion:0,requestId:crypto.randomUUID(),alias:'intro',title:'Own silent fixture',declaredSeconds:10,rightsConfirmed:true,...args});
const migration=name=>readFileSync(new URL('../scripts/pending/'+name+'.sql',import.meta.url),'utf8');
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
 db.exec(migration('0054_twitch_managed_bot_registration'));db.exec(migration('0116_community_media_request_catalog'));db.exec("CREATE TABLE twitch_managed_chatbot_command_receipts(site_id TEXT,channel_user_id TEXT,message_id TEXT,delivery_id TEXT,nonce TEXT,user_id TEXT,attempt_id TEXT,activation_version INTEGER,draft_revision INTEGER,command_id TEXT,occurred_at_ms INTEGER,state TEXT,lease_until_ms INTEGER)");db.exec(migration('0117_community_media_requests'));db.exec(migration('0118_community_media_request_reviews'));
 db.exec(`CREATE TABLE media(id TEXT,site_id TEXT,object_key TEXT,mime_type TEXT,size_bytes INTEGER,original_name TEXT,rights_consent_status TEXT,rights_expires_on TEXT,source_url TEXT,license TEXT,rights_holder TEXT,archived_at TEXT,created_at TEXT,PRIMARY KEY(site_id,id));`);
 const heads=[],objects=new Map();for(const site of ['site-default','site-other']){
 const key='sites/'+site+'/media/'+id;db.prepare("INSERT INTO media VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run(id,site,key,'audio/wav',44,site+' silent fixture','granted','','','Own upload','Creator',null,'2026-01-01');objects.set(key,{etag:'abc123',size:44,httpMetadata:{contentType:'audio/wav'}});
 }
 db.prepare("INSERT INTO media VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run(external,'site-default','sites/site-default/media/'+external,'audio/wav',44,'Blocked external','granted','','https://example.test/track','License','Creator',null,'2026-01-01');
 const token={};for(const [host,who,site] of [['a','a','site-default'],['b','b','site-other'],['a','c','site-default']]){token[who]=generateTenantSessionToken();const hash=await hashTenantSessionToken(token[who],site,new Request('https://'+host+'.test'));db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(who,who,hash,'2999-01-01');}
 let beforeWrite=null,writes=0;
 const env={CREATOR_MEDIA_REQUEST_CATALOG_READY:'enabled',CREATOR_MEDIA_REQUEST_CHAT_READY:'enabled',CREATOR_MEDIA_REQUEST_REVIEW_READY:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'a.test':'site-default','b.test':'site-other'}),MEDIA:{async head(key){heads.push(key);return objects.get(key)||null;},async get(){throw Error("no media download");},async put(){throw Error("no media write");}},DB:{prepare(sql){const stmt=db.prepare(sql);let params;return{bind(...p){params=p;return this;},async first(){if(sql.startsWith('INSERT INTO community_media_request_catalog')||sql.startsWith('INSERT INTO community_media_request_reviews')){writes++;if(beforeWrite){const f=beforeWrite;beforeWrite=null;f();}}return stmt.get(...params)??null;},async all(){return {results:stmt.all(...params)};},async run(){return {meta:{changes:Number(stmt.run(...params).changes)}};}};}}};
 const req=(host,who=host,body,options={})=>{const origin='https://'+host+'.test',site=options.site??(host==='a'?'site-default':'site-other');return (options.review?communityMediaReviewRoute:communityMediaCatalogueRoute)(new Request(origin+(options.review?"/api/admin/community/media-request-review":path)+(options.query??''),{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+token[who],...(body!==undefined?{'Origin':options.origin??origin,'Content-Type':'application/json','Sec-Fetch-Site':options.fetchSite??'same-origin'}:{})},...(body!==undefined?{body:options.raw??JSON.stringify(body)}:{})}),env,site);};
 return {db,env,req,token,heads,objects,get writes(){return writes;},race(fn){beforeWrite=fn;}};
}


const data=async r=>{assert.equal(r.status,200,await r.clone().text());assert.equal(r.headers.get('Cache-Control'),'no-store');return r.json();};
const authorized=(context,a)=>({confirm:true,context,...a});
test('media catalogue allows exact explicit own asset attestation, no URL or playback',async()=>{
 assert.ok(validMediaCatalogueAction(make()));for(const bad of [{rightsConfirmed:false},{assetId:'bad'},{alias:'https://test'},{declaredSeconds:601},{url:'https://example.test/track'},{action:'play'},{source:'external'},{title:'{{secret}}'}])assert.equal(validMediaCatalogueAction(make(bad)),false);
 const disabled={DB:{prepare(){throw Error('disabled cannot read');}},MEDIA:{head(){throw Error('disabled cannot head');}}};assert.equal((await readMediaCatalogue(disabled,'site-default',{})).code,'disabled');assert.equal((await mutateMediaCatalogue(disabled,'site-default',{},make())).code,'disabled');
});
test('media catalogue two Creator current permissions, no content get, immutable rights and explicit revoke',async t=>{
 const f=await fixture(t),{env,db,req,heads}=f;assert.equal(tenantAdministrationAllowed(env,'site-other',path,'GET'),true);assert.equal(tenantAdministrationAllowed(env,'site-other',path,'POST'),true);
 const a=await data(await req('a')),b=await data(await req('b'));assert.notEqual(a.context,b.context);assert.deepEqual(a.media.map(m=>m.assetId),[id]);assert.deepEqual(a.catalog,[]);assert.deepEqual(heads,[]);
 assert.equal((await req('a','c',authorized(a.context,make()))).status,403);assert.equal((await req('a','a',authorized(b.context,make()))).status,403);assert.equal((await req('a','a',authorized(a.context,make({assetId:external})))).status,409);assert.deepEqual(heads,[]);
 const shared=crypto.randomUUID(),ar=await data(await req('a','a',authorized(a.context,make({requestId:shared})))),br=await data(await req('b','b',authorized(b.context,make({requestId:shared,title:'Peer own'}))));
 assert.equal(ar.entry.version,1);assert.equal(br.entry.assetId,ar.entry.assetId);assert.notEqual(br.entry.title,ar.entry.title);assert.deepEqual(heads,['sites/site-default/media/'+id,'sites/site-other/media/'+id]);assert.doesNotMatch(JSON.stringify(ar),/object_key|object_etag|rights_hash|sites\//);
 assert.equal((await req('a','a',authorized(a.context,make({requestId:shared})))).status,409);assert.deepEqual((await data(await req('a'))).catalog,[ar.entry]);
 db.exec("UPDATE media SET rights_consent_status='revoked' WHERE site_id='site-default'");assert.equal((await data(await req('a'))).catalog[0].metadataCurrent,false);assert.equal((await req('a','a',authorized(a.context,make({expectedVersion:1})))).status,409);
 const revoke={action:'revoke',assetId:id,expectedVersion:1,requestId:crypto.randomUUID()};assert.equal((await data(await req('a','a',authorized(a.context,revoke)))).entry.state,'revoked');assert.equal((await data(await req('b'))).catalog[0].state,'bound');
 assert.throws(()=>db.exec("UPDATE community_media_request_catalog SET title='tamper'"),/media_catalog_immutable/);assert.throws(()=>db.exec("DELETE FROM community_media_request_catalog"),/media_catalog_immutable/);
});
test('media catalogue refuses missing/mismatched R2 HEAD and rights or actor change in final claim',async t=>{
 const f=await fixture(t),{db,req,objects}=f;const a=await data(await req('a')),key='sites/site-default/media/'+id;objects.get(key).size=45;assert.equal((await req('a','a',authorized(a.context,make()))).status,409);objects.get(key).size=44;
 f.race(()=>db.exec("UPDATE media SET rights_consent_status='revoked' WHERE site_id='site-default' AND id='"+id+"'"));assert.equal((await req('a','a',authorized(a.context,make()))).status,409);db.exec("UPDATE media SET rights_consent_status='granted' WHERE site_id='site-default' AND id='"+id+"'");
 f.race(()=>db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-default' AND user_id='a'"));assert.equal((await req('a','a',authorized(a.context,make()))).status,403);db.exec("UPDATE site_memberships SET role='admin' WHERE site_id='site-default' AND user_id='a'");
 assert.equal(db.prepare('SELECT count(*) n FROM community_media_request_catalog').get().n,0);
 db.exec("DROP TRIGGER community_media_request_catalog_guard");db.exec("CREATE TRIGGER community_media_request_catalog_guard BEFORE INSERT ON community_media_request_catalog BEGIN SELECT 1; END");assert.equal((await req('a','a')).status,503);
});

test('managed media request fixed disabled authoring, no URL or paid variants',async()=>{
 const {previewMediaRequestCommands}=await import('../public/admin-chatbot-community.js'),{managedMediaRequestTarget,mediaRequestAlias}=await import('../src/core/community-media-request-chat.ts'),{compileDraft,emptyDraft,syntheticIdentity}=await import('../src/core/chatbot-workspace.ts');
 const p=previewMediaRequestCommands(structuredClone(emptyDraft));assert.equal(p.ok,true);assert.equal(p.ready,1);const c=compileDraft({...structuredClone(emptyDraft),commands:p.rows.map(x=>x.command)},syntheticIdentity('site-default'),1);assert.equal(c.ok,true,JSON.stringify(c));const cmd=c.draft.commands[0];assert.ok(managedMediaRequestTarget(cmd));assert.equal(cmd.enabled,false);
 for(const bad of [{pointsCost:1},{publicListed:true},{aliases:['other']},{template:'Other'},{roles:{anyOf:['subscriber'],allOf:[],noneOf:[],ownerBypass:false}}])assert.equal(managedMediaRequestTarget({...cmd,...bad}),false);
 assert.equal(mediaRequestAlias('intro'), 'intro');for(const v of ['https://example.test/track','abc def','','a','@user','A-B','i\n'])assert.equal(mediaRequestAlias(v),null);
 assert.equal(previewMediaRequestCommands({...structuredClone(emptyDraft),commands:[{id:'collision',trigger:'other',aliases:['media']}]}).ready,0);assert.equal(previewMediaRequestCommands({...structuredClone(emptyDraft),prefix:'?'}).ok,false);
});

test('private review of exact pending own request, approve/cancel, peer isolation and no playback',async t=>{
 const f=await fixture(t),{env,db,req,heads}=f;const a=await data(await req('a')),b=await data(await req('b'));await data(await req('a','a',authorized(a.context,make())));await data(await req('b','b',authorized(b.context,make())));
 const rId='cccccccc-cccc-cccc-cccc-cccccccccccc',now=Date.now();for(const site of ['site-default','site-other']){
 db.prepare("INSERT INTO twitch_managed_chatbot_command_receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run(site,'100','message','delivery','nonce','310','attempt',1,1,'cmd',now,'reserved',now+15000);
 db.prepare("INSERT INTO community_media_requests VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(site,rId,id,1,'310','message','delivery','nonce','100','attempt',1,1,'cmd',now,now,now+3600000);
 }
 const review={review:true},ar=await data(await req('a','a',undefined,review)),br=await data(await req('b','b',undefined,review));assert.notEqual(ar.context,br.context);assert.equal(ar.requests[0].state,'pending');assert.equal(ar.requests[0].requesterId,'310');
 const a1={action:'approve',requestId:rId,reviewId:crypto.randomUUID(),expectedVersion:0};assert.ok(validMediaReviewAction(a1));assert.equal(validMediaReviewAction({...a1,action:'play'}),false);assert.equal((await req('a','a',authorized(br.context,a1),review)).status,403);
 assert.equal((await data(await req('a','a',authorized(ar.context,a1),review))).state,'approved');assert.equal((await data(await req('b','b',undefined,review))).requests[0].state,'pending');
 assert.equal((await req('a','a',authorized(ar.context,a1),review)).status,409);
 db.exec("UPDATE media SET rights_consent_status='revoked' WHERE site_id='site-other'");assert.equal((await req('b','b',authorized(br.context,{...a1,reviewId:crypto.randomUUID()}),review)).status,409);
 const rejected=await data(await req('b','b',authorized(br.context,{action:'reject',requestId:rId,reviewId:crypto.randomUUID(),expectedVersion:0}),review));assert.equal(rejected.state,'rejected');
 const cancelled=await data(await req('a','a',authorized(ar.context,{action:'cancel',requestId:rId,reviewId:crypto.randomUUID(),expectedVersion:1}),review));assert.equal(cancelled.state,'cancelled');assert.equal((await data(await req('a','a',undefined,review))).requests[0].state,'cancelled');
 assert.throws(()=>db.exec("UPDATE community_media_request_reviews SET state='approved'"),/media_review_immutable/);assert.equal(heads.length,3);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});
