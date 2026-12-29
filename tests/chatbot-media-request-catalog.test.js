import {test} from 'node:test';
import {validMediaNowPlayingAction,readMediaNowPlayingMetadata} from '../src/core/community-media-now-playing.ts';
import {validMediaOBSReport,mediaOBSReportRoute} from '../src/core/community-media-obs-report.ts';
import {communityMediaQueuePublicRoute} from '../src/routes/admin/community-media-queue-public.ts';
import {validMediaQueuePublicAction,readMediaQueuePublicMetadata} from '../src/core/community-media-queue-public.ts';
import {communityMediaPriorityRoute} from '../src/routes/admin/community-media-queue-priority.ts';
import {validMediaPriorityAction} from '../src/core/community-media-queue-priority.ts';
import {mediaOBSStreamRoute} from '../src/core/community-media-obs-stream.ts';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {validMediaCatalogueAction,readMediaCatalogue,mutateMediaCatalogue} from '../src/core/community-media-request-catalog.ts';
import {parsePrivateMediaRange,servePrivatePlaybackMedia} from '../src/core/community-media-playback-stream.ts';
import {communityMediaTransportRoute} from '../src/routes/admin/community-media-obs-transport.ts';
import {validMediaTransportAction} from '../src/core/community-media-obs-transport.ts';
import {communityMediaOBSRoute} from '../src/routes/admin/community-media-obs-grant.ts';
import {validMediaOBSAction} from '../src/core/community-media-obs-grant.ts';
import {communityMediaPlaybackRoute} from '../src/routes/admin/community-media-playback.ts';
import {validMediaPlaybackAction,readPermittedPlaybackAsset} from '../src/core/community-media-playback.ts';
import {managedLifecycleActor} from '../src/core/twitch-managed-bot-admin-authorization.ts';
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
 db.exec(migration('0054_twitch_managed_bot_registration'));db.exec(migration('0116_community_media_request_catalog'));db.exec("CREATE TABLE twitch_managed_chatbot_command_receipts(site_id TEXT,channel_user_id TEXT,message_id TEXT,delivery_id TEXT,nonce TEXT,user_id TEXT,attempt_id TEXT,activation_version INTEGER,draft_revision INTEGER,command_id TEXT,occurred_at_ms INTEGER,state TEXT,lease_until_ms INTEGER)");db.exec(migration('0117_community_media_requests'));db.exec(migration('0118_community_media_request_reviews'));db.exec(migration('0119_community_media_playback_grants'));db.exec(migration('0120_community_media_playback_usage'));db.exec("CREATE TABLE chatbot_overlay_tokens(site_id TEXT,overlay_id TEXT,token_hash TEXT,enabled INTEGER,expires_at_ms INTEGER,revoked_at_ms INTEGER,rate_window_start_ms INTEGER,rate_count INTEGER,PRIMARY KEY(site_id,overlay_id))");db.exec(migration('0121_community_media_obs_grants'));db.exec(migration('0122_community_media_obs_transport'));db.exec(migration('0123_community_media_queue_priorities'));db.exec(migration('0124_community_media_queue_public_grants'));
 db.exec(`CREATE TABLE media(id TEXT,site_id TEXT,object_key TEXT,mime_type TEXT,size_bytes INTEGER,original_name TEXT,rights_consent_status TEXT,rights_expires_on TEXT,source_url TEXT,license TEXT,rights_holder TEXT,archived_at TEXT,created_at TEXT,PRIMARY KEY(site_id,id));`);
 const heads=[],gets=[],objects=new Map();for(const site of ['site-default','site-other']){
 const key='sites/'+site+'/media/'+id;db.prepare("INSERT INTO media VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run(id,site,key,'audio/wav',44,site+' silent fixture','granted','','','Own upload','Creator',null,'2026-01-01');objects.set(key,{etag:'abc123',size:44,httpMetadata:{contentType:'audio/wav'}});
 }
 db.prepare("INSERT INTO media VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run(external,'site-default','sites/site-default/media/'+external,'audio/wav',44,'Blocked external','granted','','https://example.test/track','License','Creator',null,'2026-01-01');
 const token={};for(const [host,who,site] of [['a','a','site-default'],['b','b','site-other'],['a','c','site-default']]){token[who]=generateTenantSessionToken();const hash=await hashTenantSessionToken(token[who],site,new Request('https://'+host+'.test'));db.prepare('INSERT INTO sessions VALUES (?,?,?,?)').run(who,who,hash,'2999-01-01');}
 let beforeWrite=null,writes=0;
 const env={CREATOR_MEDIA_REQUEST_CATALOG_READY:'enabled',CREATOR_MEDIA_REQUEST_CHAT_READY:'enabled',CREATOR_MEDIA_REQUEST_REVIEW_READY:'enabled',CREATOR_MEDIA_PLAYBACK_GRANT_READY:'enabled',CREATOR_MEDIA_PLAYBACK_STREAM_READY:'enabled',CREATOR_MEDIA_OBS_GRANT_READY:'enabled',CREATOR_MEDIA_OBS_TRANSPORT_READY:'enabled',CREATOR_MEDIA_QUEUE_PRIORITY_READY:'enabled',CREATOR_MEDIA_QUEUE_PUBLIC_READY:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'a.test':'site-default','b.test':'site-other'}),MEDIA:{async head(key){heads.push(key);return objects.get(key)||null;},async get(key,options){gets.push({key,options});const obj=objects.get(key);if(!obj||options.onlyIf?.etagMatches!==obj.etag)return null;const length=options.range?.length??obj.size;return {...obj,range:options.range,body:new ReadableStream({start(c){c.enqueue(new Uint8Array(length));c.close();}})};},async put(){throw Error("no media write");}},DB:{prepare(sql){const stmt=db.prepare(sql);let params;return{bind(...p){params=p;return this;},async first(){if(sql.startsWith('INSERT INTO community_media_request_catalog')||sql.startsWith('INSERT INTO community_media_request_reviews')||sql.startsWith('INSERT INTO community_media_playback_grants')||sql.startsWith('INSERT INTO community_media_obs_grants')||sql.startsWith('INSERT INTO community_media_obs_transport')){writes++;if(beforeWrite){const f=beforeWrite;beforeWrite=null;f();}}return stmt.get(...params)??null;},async all(){return {results:stmt.all(...params)};},async run(){return {meta:{changes:Number(stmt.run(...params).changes)}};}};}}};
 const req=(host,who=host,body,options={})=>{const origin='https://'+host+'.test',site=options.site??(host==='a'?'site-default':'site-other');return (options.publicQueue?communityMediaQueuePublicRoute:options.priority?communityMediaPriorityRoute:options.transport?communityMediaTransportRoute:options.obs?communityMediaOBSRoute:options.playback?communityMediaPlaybackRoute:options.review?communityMediaReviewRoute:communityMediaCatalogueRoute)(new Request(origin+(options.publicQueue?'/api/admin/community/media-queue-public':options.priority?'/api/admin/community/media-queue-priority':options.transport?'/api/admin/community/media-obs-transport':options.obs?'/api/admin/community/media-obs':options.playback?'/api/admin/community/media-playback':options.review?"/api/admin/community/media-request-review":path)+(options.query??''),{method:body===undefined?'GET':'POST',headers:{Cookie:'sanci9517_session='+token[who],...(body!==undefined?{'Origin':options.origin??origin,'Content-Type':'application/json','Sec-Fetch-Site':options.fetchSite??'same-origin'}:{})},...(body!==undefined?{body:options.raw??JSON.stringify(body)}:{})}),env,site);};
 return {db,env,req,token,heads,gets,objects,get writes(){return writes;},race(fn){beforeWrite=fn;}};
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
 const review={review:true},ar=await data(await req('a','a',undefined,review)),br=await data(await req('b','b',undefined,review));assert.notEqual(ar.context,br.context);assert.ok(ar.sampledAt>=now&&ar.sampledAt<=Date.now());assert.ok(br.sampledAt>=now&&br.sampledAt<=Date.now());assert.deepEqual(Object.keys(ar).sort(),["code","context","requests","sampledAt"]);assert.equal(ar.requests[0].state,'pending');assert.equal(ar.requests[0].requesterId,'310');
 const a1={action:'approve',requestId:rId,reviewId:crypto.randomUUID(),expectedVersion:0};assert.ok(validMediaReviewAction(a1));assert.equal(validMediaReviewAction({...a1,action:'play'}),false);assert.equal((await req('a','a',authorized(br.context,a1),review)).status,403);
 assert.equal((await data(await req('a','a',authorized(ar.context,a1),review))).state,'approved');assert.equal((await data(await req('b','b',undefined,review))).requests[0].state,'pending');
 assert.equal((await req('a','a',authorized(ar.context,a1),review)).status,409);
 db.exec("UPDATE media SET rights_consent_status='revoked' WHERE site_id='site-other'");assert.equal((await req('b','b',authorized(br.context,{...a1,reviewId:crypto.randomUUID()}),review)).status,409);
 const rejected=await data(await req('b','b',authorized(br.context,{action:'reject',requestId:rId,reviewId:crypto.randomUUID(),expectedVersion:0}),review));assert.equal(rejected.state,'rejected');
 const cancelled=await data(await req('a','a',authorized(ar.context,{action:'cancel',requestId:rId,reviewId:crypto.randomUUID(),expectedVersion:1}),review));assert.equal(cancelled.state,'cancelled');assert.equal((await data(await req('a','a',undefined,review))).requests[0].state,'cancelled');
 assert.throws(()=>db.exec("UPDATE community_media_request_reviews SET state='approved'"),/media_review_immutable/);assert.equal(heads.length,3);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('private playback preparation exact approved request, same actor session, HEAD only and revoke',async t=>{
 const f=await fixture(t),{env,db,req,heads,token,objects}=f;const a=await data(await req('a')),b=await data(await req('b'));await data(await req('a','a',authorized(a.context,make())));await data(await req('b','b',authorized(b.context,make())));
 const rId='cccccccc-cccc-cccc-cccc-cccccccccccc',now=Date.now();for(const site of ['site-default','site-other']){
 db.prepare("INSERT INTO twitch_managed_chatbot_command_receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run(site,'100','message','delivery','nonce','310','attempt',1,1,'cmd',now,'reserved',now+15000);
 db.prepare("INSERT INTO community_media_requests VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(site,rId,id,1,'310','message','delivery','nonce','100','attempt',1,1,'cmd',now,now,now+3600000);
 }
 const review={review:true},playback={playback:true},ar=await data(await req('a','a',undefined,review)),br=await data(await req('b','b',undefined,review));
 for(const [h,c] of [['a',ar.context],['b',br.context]])await data(await req(h,h,authorized(c,{action:'approve',requestId:rId,reviewId:crypto.randomUUID(),expectedVersion:0}),review));
 const ap=await data(await req('a','a',undefined,playback)),bp=await data(await req('b','b',undefined,playback));assert.notEqual(ap.context,bp.context);assert.equal(ap.grant,null);assert.equal(ap.requests.length,1);
 const prep={action:'prepare',requestId:rId,expectedVersion:0,requestNonce:crypto.randomUUID(),rightsConfirmed:true};assert.ok(validMediaPlaybackAction(prep));assert.equal(validMediaPlaybackAction({...prep,rightsConfirmed:false}),false);assert.equal(validMediaPlaybackAction({...prep,action:'play'}),false);assert.equal((await req('a','a',authorized(bp.context,prep),playback)).status,403);
 const result=await data(await req('a','a',authorized(ap.context,prep),playback));assert.equal(result.grant.state,'prepared');assert.equal(result.grant.canLoad,true);assert.doesNotMatch(JSON.stringify(result),/object_key|object_etag|rights_hash|sites\//);
 assert.equal((await data(await req('a','c',undefined,playback))).grant.canLoad,false);assert.equal((await data(await req('b','b',undefined,playback))).grant,null);
 const proof=await managedLifecycleActor(new Request('https://a.test/api/admin/community/media-playback',{headers:{Cookie:'sanci9517_session='+token.a}}),env,'site-default','a',true);assert.ok(proof?.host);
 const other=await managedLifecycleActor(new Request('https://a.test/api/admin/community/media-playback',{headers:{Cookie:'sanci9517_session='+token.c}}),env,'site-default','c',true);assert.ok(other?.host);
 const asset=await readPermittedPlaybackAsset(env,'site-default',proof,1);assert.equal(asset.objectKey,'sites/site-default/media/'+id);assert.equal(await readPermittedPlaybackAsset(env,'site-default',other,1),null);assert.equal(await readPermittedPlaybackAsset(env,'site-default',proof,1,result.grant.expiresAtMs),null);
 assert.equal((await req('a','a',authorized(ap.context,{...prep,expectedVersion:1,requestNonce:crypto.randomUUID()}),playback)).status,409);
 db.exec("UPDATE media SET rights_consent_status='revoked' WHERE site_id='site-default'");assert.equal(await readPermittedPlaybackAsset(env,'site-default',proof,1),null);
 const revoke={action:'revoke',requestId:rId,expectedVersion:1,requestNonce:crypto.randomUUID()};assert.equal((await data(await req('a','a',authorized(ap.context,revoke),playback))).grant.state,'revoked');assert.equal(await readPermittedPlaybackAsset(env,'site-default',proof,2),null);assert.equal(heads.length,5);
 assert.throws(()=>db.exec("UPDATE community_media_playback_grants SET state='prepared'"),/media_playback_immutable/);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('private bounded exact media Range parsing',()=>{
 assert.deepEqual(parsePrivateMediaRange(null,44),{offset:0,length:44,partial:false});
 assert.deepEqual(parsePrivateMediaRange('bytes=0-9',44),{offset:0,length:10,partial:true});
 assert.deepEqual(parsePrivateMediaRange('bytes=-10',44),{offset:34,length:10,partial:true});
 assert.deepEqual(parsePrivateMediaRange('bytes=1-',52428800),{offset:1,length:4194304,partial:true});
 for(const r of ['bytes=44-','bytes=2-1','bytes=0-1,4-5','bytes=-0','bytes=-','items=0-1','bytes=1e2-','bytes= 0-1'])assert.equal(parsePrivateMediaRange(r,44),null);
});
test('private media stream exact actor session, conditional Range, quota, revoke and no unauthorized fetch',async t=>{
 const f=await fixture(t),{env,db,req,heads,gets,token,objects}=f;const a=await data(await req('a'));await data(await req('a','a',authorized(a.context,make())));
 const rId='cccccccc-cccc-cccc-cccc-cccccccccccc',now=Date.now();db.prepare("INSERT INTO twitch_managed_chatbot_command_receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run('site-default','100','message','delivery','nonce','310','attempt',1,1,'cmd',now,'reserved',now+15000);db.prepare("INSERT INTO community_media_requests VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run('site-default',rId,id,1,'310','message','delivery','nonce','100','attempt',1,1,'cmd',now,now,now+3600000);
 const review={review:true},playback={playback:true},ar=await data(await req('a','a',undefined,review));await data(await req('a','a',authorized(ar.context,{action:'approve',requestId:rId,reviewId:crypto.randomUUID(),expectedVersion:0}),review));
 const ap=await data(await req('a','a',undefined,playback));const prep={action:'prepare',requestId:rId,expectedVersion:0,requestNonce:crypto.randomUUID(),rightsConfirmed:true};await data(await req('a','a',authorized(ap.context,prep),playback));
 const proof=await managedLifecycleActor(new Request('https://a.test/api/admin/community/media-playback-file?version=1',{headers:{Cookie:'sanci9517_session='+token.a}}),env,'site-default','a',true),other=await managedLifecycleActor(new Request('https://a.test/api/admin/community/media-playback-file?version=1',{headers:{Cookie:'sanci9517_session='+token.c}}),env,'site-default','c',true);
 const get=(actor=proof,range=null,method='GET',version=1)=>servePrivatePlaybackMedia(new Request('https://a.test/api/admin/community/media-playback-file?version='+version,{method,headers:range?{Range:range}:{}}),env,'site-default',actor,version);
 assert.equal((await get(other)).status,404);assert.equal((await get(proof,'bytes=44-')).status,416);assert.deepEqual(gets,[]);
 const h=await get(proof,null,'HEAD');assert.equal(h.status,200);assert.equal(h.headers.get('Content-Length'),'44');assert.deepEqual(gets,[]);
 const partial=await get(proof,'bytes=0-9');assert.equal(partial.status,206);assert.equal(partial.headers.get('Content-Range'),'bytes 0-9/44');assert.equal(partial.headers.get('Cross-Origin-Resource-Policy'),'same-origin');assert.equal((await partial.arrayBuffer()).byteLength,10);assert.equal(gets.length,1);assert.equal(gets[0].options.onlyIf.etagMatches,'abc123');
 const full=await get();assert.equal(full.status,200);assert.equal((await full.arrayBuffer()).byteLength,44);
 const key='sites/site-default/media/'+id;objects.get(key).etag='changed';assert.equal((await get()).status,404);objects.get(key).etag='abc123';
 db.exec("UPDATE media SET rights_consent_status='revoked' WHERE site_id='site-default'");assert.equal((await get()).status,404);db.exec("UPDATE media SET rights_consent_status='granted' WHERE site_id='site-default'");
 const usage=db.prepare("SELECT * FROM community_media_playback_usage WHERE site_id='site-default'").all();assert.equal(usage.length,4);for(let n=usage.length;n<120;n++)db.prepare("INSERT INTO community_media_playback_usage VALUES(?,?,?,?,?,?)").run('site-default',1,crypto.randomUUID(),usage[0].actor_context_hash,0,Date.now());
 assert.equal((await get()).status,429);
 await data(await req('a','a',authorized(ap.context,{action:'revoke',requestId:rId,expectedVersion:1,requestNonce:crypto.randomUUID()}),playback));assert.equal((await get()).status,404);assert.equal(gets.length,3);
});

test('separate OBS preparation binds exact private version, existing token and initiating actor without exposing credentials',async t=>{
 const f=await fixture(t),{env,db,req,heads,gets}=f;const a=await data(await req('a'));await data(await req('a','a',authorized(a.context,make())));
 const rId='cccccccc-cccc-cccc-cccc-cccccccccccc',now=Date.now();db.prepare("INSERT INTO twitch_managed_chatbot_command_receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run('site-default','100','message','delivery','nonce','310','attempt',1,1,'cmd',now,'reserved',now+15000);db.prepare("INSERT INTO community_media_requests VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run('site-default',rId,id,1,'310','message','delivery','nonce','100','attempt',1,1,'cmd',now,now,now+3600000);
 const review={review:true},playback={playback:true},obs={obs:true},ar=await data(await req('a','a',undefined,review));await data(await req('a','a',authorized(ar.context,{action:'approve',requestId:rId,reviewId:crypto.randomUUID(),expectedVersion:0}),review));
 const ap=await data(await req('a','a',undefined,playback));const prep={action:'prepare',requestId:rId,expectedVersion:0,requestNonce:crypto.randomUUID(),rightsConfirmed:true};await data(await req('a','a',authorized(ap.context,prep),playback));
 const before=await data(await req('a','a',undefined,obs));assert.equal(before.privateVersion,1);assert.equal(before.tokenReady,false);const action={action:'prepare',privateVersion:1,expectedVersion:0,requestNonce:crypto.randomUUID(),rightsConfirmed:true};assert.ok(validMediaOBSAction(action));assert.equal(validMediaOBSAction({...action,token:'secret'}),false);assert.equal((await req('a','a',authorized(before.context,action),obs)).status,409);
 db.prepare("INSERT INTO chatbot_overlay_tokens VALUES(?,?,?,?,?,?,?,?)").run('site-default','main','a'.repeat(64),1,now+600000,null,0,0);
 const own=await data(await req('a','a',undefined,obs)),peer=await data(await req('b','b',undefined,obs));assert.notEqual(own.context,peer.context);assert.equal(own.tokenReady,true);assert.equal((await req('a','a',authorized(peer.context,action),obs)).status,403);
 assert.equal((await req('a','c',authorized(own.context,action),obs)).status,403);const g=await data(await req('a','a',authorized(own.context,action),obs));assert.equal(g.grant.state,'prepared');assert.equal(g.grant.visible,true);assert.doesNotMatch(JSON.stringify(g),/token_hash|actor_session|object_key|aaaaaaa{10}/);
 assert.equal((await data(await req('a','c',undefined,obs))).grant.visible,false);assert.equal((await data(await req('b','b',undefined,obs))).grant,null);
 db.exec("UPDATE chatbot_overlay_tokens SET token_hash='"+'b'.repeat(64)+"' WHERE site_id='site-default'");assert.equal((await data(await req('a','a',undefined,obs))).grant.visible,false);
 const revoke={action:'revoke',expectedVersion:1,requestNonce:crypto.randomUUID()};assert.equal((await data(await req('a','a',authorized(own.context,revoke),obs))).grant.state,'revoked');assert.equal(gets.length,0);assert.equal(heads.length,3);
});

test('OBS desired transport exact latest grant, start/pause/volume/resume/skip and emergency stop without actual playback',async t=>{
 const f=await fixture(t),{env,db,req,gets}=f;const a=await data(await req('a'));await data(await req('a','a',authorized(a.context,make())));
 const rId='cccccccc-cccc-cccc-cccc-cccccccccccc',now=Date.now();db.prepare("INSERT INTO twitch_managed_chatbot_command_receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run('site-default','100','message','delivery','nonce','310','attempt',1,1,'cmd',now,'reserved',now+15000);db.prepare("INSERT INTO community_media_requests VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run('site-default',rId,id,1,'310','message','delivery','nonce','100','attempt',1,1,'cmd',now,now,now+3600000);
 const review={review:true},playback={playback:true},obs={obs:true},transport={transport:true},ar=await data(await req('a','a',undefined,review));await data(await req('a','a',authorized(ar.context,{action:'approve',requestId:rId,reviewId:crypto.randomUUID(),expectedVersion:0}),review));
 const ap=await data(await req('a','a',undefined,playback));await data(await req('a','a',authorized(ap.context,{action:'prepare',requestId:rId,expectedVersion:0,requestNonce:crypto.randomUUID(),rightsConfirmed:true}),playback));
 db.prepare("INSERT INTO chatbot_overlay_tokens VALUES(?,?,?,?,?,?,?,?)").run('site-default','main','a'.repeat(64),1,now+600000,null,0,0);
 const ao=await data(await req('a','a',undefined,obs));await data(await req('a','a',authorized(ao.context,{action:'prepare',privateVersion:1,expectedVersion:0,requestNonce:crypto.randomUUID(),rightsConfirmed:true}),obs));
 const tr=await data(await req('a','a',undefined,transport)),peer=await data(await req('b','b',undefined,transport));assert.equal(tr.eligibleVersion,1);assert.equal(tr.transport,null);assert.equal(peer.eligibleVersion,null);
 const op=(action,expectedVersion,v)=>({action,obsVersion:1,expectedVersion,requestNonce:crypto.randomUUID(),...(v===undefined?{}:{volume:v})}),post=(x,ctx=tr.context)=>req('a','a',authorized(ctx,x),transport);
 assert.ok(validMediaTransportAction(op('start',0,35)));assert.equal(validMediaTransportAction(op('start',0,101)),false);assert.equal((await post(op('start',0,35),peer.context)).status,403);
 assert.equal((await data(await post(op('start',0,35)))).transport.state,'playing');assert.equal((await post(op('start',1,35))).status,409);
 assert.equal((await data(await post(op('pause',1)))).transport.state,'paused');assert.equal((await data(await post(op('volume',2,20)))).transport.volume,20);assert.equal((await data(await post(op('resume',3)))).transport.state,'playing');
 await data(await req('a','a',authorized(ao.context,{action:'revoke',expectedVersion:1,requestNonce:crypto.randomUUID()}),obs));
 assert.equal((await post(op('pause',4))).status,409);assert.equal((await data(await post(op('stop',4)))).transport.state,'stopped');assert.equal(gets.length,0);
 assert.throws(()=>db.exec("UPDATE community_media_obs_transport SET state='playing'"),/media_transport_immutable/);
});


test('OBS private stream route rejects unready, unsafe origin, methods and query before storage',async()=>{
 const env={CREATOR_MEDIA_REQUEST_CATALOG_READY:'enabled',CREATOR_MEDIA_REQUEST_CHAT_READY:'enabled',CREATOR_MEDIA_REQUEST_REVIEW_READY:'enabled',CREATOR_MEDIA_PLAYBACK_GRANT_READY:'enabled',CREATOR_MEDIA_PLAYBACK_STREAM_READY:'enabled',CREATOR_MEDIA_OBS_GRANT_READY:'enabled',CREATOR_MEDIA_OBS_TRANSPORT_READY:'enabled',CREATOR_MEDIA_OBS_STREAM_READY:'enabled',DB:{prepare(){throw Error('must not read storage');}}};
 const url='https://a.test/api/public/chatbot-overlay-media?obsVersion=1&transportVersion=1';
 for(const [u,init,e] of [[url,{}, {...env,CREATOR_MEDIA_OBS_STREAM_READY:undefined}],[url,{method:'HEAD'},env],[url,{headers:{Origin:'https://b.test'}},env],[url,{headers:{'Sec-Fetch-Site':'cross-site'}},env],[url,{headers:{Range:'bytes=0-9'}},env],[url+'&token=secret',{},env],[url+'&obsVersion=2',{},env],[url.replace('obsVersion=1','obsVersion=01'),{},env]]){
 const r=await mediaOBSStreamRoute(new Request(u,init),e,'site-default');assert.equal(r.status,404);assert.equal(r.headers.get('Cache-Control'),'private, no-store, max-age=0');assert.equal(await r.text(),'');}
});


test('approved own queue priority is bounded, explicit, CAS, and never starts playback',async t=>{
 const {db,req,gets}=await fixture(t);const a=await data(await req('a'));await data(await req('a','a',authorized(a.context,make())));
 const ids=['cccccccc-cccc-cccc-cccc-cccccccccccc','dddddddd-dddd-dddd-dddd-dddddddddddd'],now=Date.now();
 for(let i=0;i<ids.length;i++){
 const v='31'+i,msg='msg'+i,del='del'+i,nonce='nonce'+i;db.prepare("INSERT INTO twitch_managed_chatbot_command_receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run('site-default','100',msg,del,nonce,v,'attempt',1,1,'cmd',now,'reserved',now+15000);db.prepare("INSERT INTO community_media_requests VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run('site-default',ids[i],id,1,v,msg,del,nonce,'100','attempt',1,1,'cmd',now,now,now+3600000);
 const review={review:true},r=await data(await req('a','a',undefined,review));await data(await req('a','a',authorized(r.context,{action:'approve',requestId:ids[i],reviewId:crypto.randomUUID(),expectedVersion:0}),review));}
 const priority={priority:true},first=await data(await req('a','a',undefined,priority)),peer=await data(await req('b','b',undefined,priority));assert.deepEqual(first.queue.map(x=>x.requestId),ids);assert.deepEqual(peer.queue,[]);assert.doesNotMatch(JSON.stringify(first),/viewer|actor|object_key/);
 const action={requestId:ids[1],catalogVersion:1,expectedVersion:0,priority:5,requestNonce:crypto.randomUUID()};assert.ok(validMediaPriorityAction(action));assert.equal(validMediaPriorityAction({...action,priority:11}),false);assert.equal((await req('a','a',authorized(peer.context,action),priority)).status,403);
 assert.equal((await data(await req('a','a',authorized(first.context,action),priority))).priority,5);assert.equal((await req('a','a',authorized(first.context,{...action,requestNonce:crypto.randomUUID()}),priority)).status,409);assert.deepEqual((await data(await req('a','a',undefined,priority))).queue.map(x=>x.requestId),[ids[1],ids[0]]);
 const r=await data(await req('a','a',undefined,{review:true}));await data(await req('a','a',authorized(r.context,{action:'cancel',requestId:ids[1],reviewId:crypto.randomUUID(),expectedVersion:1}),{review:true}));assert.deepEqual((await data(await req('a','a',undefined,priority))).queue.map(x=>x.requestId),[ids[0]]);assert.equal((await req('a','a',authorized(first.context,{...action,expectedVersion:1,priority:8,requestNonce:crypto.randomUUID()}),priority)).status,409);assert.equal(gets.length,0);assert.throws(()=>db.exec("UPDATE community_media_queue_priorities SET priority=9"),/media_priority_immutable/);
});


test('public metadata consent selects exact approved own title and fails closed on revoke or priority drift',async t=>{
 const {env,db,req,gets}=await fixture(t);const a=await data(await req('a'));await data(await req('a','a',authorized(a.context,make())));const rId='cccccccc-cccc-cccc-cccc-cccccccccccc',now=Date.now();db.prepare("INSERT INTO twitch_managed_chatbot_command_receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run('site-default','100','message','delivery','nonce','310','attempt',1,1,'cmd',now,'reserved',now+15000);db.prepare("INSERT INTO community_media_requests VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run('site-default',rId,id,1,'310','message','delivery','nonce','100','attempt',1,1,'cmd',now,now,now+3600000);
 const review={review:true},r=await data(await req('a','a',undefined,review));await data(await req('a','a',authorized(r.context,{action:'approve',requestId:rId,reviewId:crypto.randomUUID(),expectedVersion:0}),review));
 const opt={publicQueue:true},own=await data(await req('a','a',undefined,opt)),peer=await data(await req('b','b',undefined,opt));assert.equal(await readMediaQueuePublicMetadata(env,'site-default'),null);const action={action:'publish',expectedVersion:0,requestNonce:crypto.randomUUID(),selected:[{requestId:rId,catalogVersion:1,version:0}],metadataConfirmed:true};assert.ok(validMediaQueuePublicAction(action));assert.equal(validMediaQueuePublicAction({...action,metadataConfirmed:false}),false);assert.equal((await req('a','a',authorized(peer.context,action),opt)).status,403);
 assert.equal((await data(await req('a','a',authorized(own.context,action),opt))).grant.state,'visible');const pub=await readMediaQueuePublicMetadata(env,'site-default');assert.deepEqual(pub.titles,['Own silent fixture']);assert.deepEqual(Object.keys(pub).sort(),['titles','validForMs']);assert.equal(await readMediaQueuePublicMetadata(env,'site-other'),null);
 const priority={priority:true},p=await data(await req('a','a',undefined,priority));await data(await req('a','a',authorized(p.context,{requestId:rId,catalogVersion:1,expectedVersion:0,priority:3,requestNonce:crypto.randomUUID()}),priority));assert.equal(await readMediaQueuePublicMetadata(env,'site-default'),null);
 const updated={...action,expectedVersion:1,selected:[{requestId:rId,catalogVersion:1,version:1}],requestNonce:crypto.randomUUID()};assert.equal((await data(await req('a','a',authorized(own.context,updated),opt))).grant.state,'visible');assert.ok(await readMediaQueuePublicMetadata(env,'site-default'));assert.equal((await data(await req('a','a',authorized(own.context,{action:'revoke',expectedVersion:2,requestNonce:crypto.randomUUID()}),opt))).grant.state,'revoked');assert.equal(await readMediaQueuePublicMetadata(env,'site-default'),null);assert.equal(gets.length,0);
});


test('OBS report input is exact, bounded, and unavailable in a default deployment',async()=>{
 const v={obsVersion:1,transportVersion:1,reportNonce:crypto.randomUUID(),state:'playing',positionMs:0};assert.ok(validMediaOBSReport(v));for(const bad of [{...v,title:'private'},{...v,positionMs:600001},{...v,state:'confirmed audio'},{...v,obsVersion:0}])assert.equal(validMediaOBSReport(bad),false);const r=await mediaOBSReportRoute(new Request('https://a.test/api/public/chatbot-overlay-media-report',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://a.test'},body:JSON.stringify(v)}),{},'site-default');assert.equal(r.status,404);assert.equal(await r.text(),'');
});


test('now playing public title requires exact separately confirmed media grant',async()=>{
 const v={action:'publish',expectedVersion:0,obsVersion:1,privateVersion:1,requestNonce:crypto.randomUUID(),titleConfirmed:true};assert.ok(validMediaNowPlayingAction(v));for(const bad of [{...v,titleConfirmed:false},{...v,viewerId:'123'},{...v,privateVersion:0}])assert.equal(validMediaNowPlayingAction(bad),false);assert.equal(await readMediaNowPlayingMetadata({},'site-default'),null);
});


test('media review exact source time, pending/approved/live FIFO groups, expired/right status and read-only bounded sample',async t=>{
 const f=await fixture(t),{db,req,heads,gets}=f;const a=await data(await req('a'));await data(await req('a','a',authorized(a.context,make())));const baseline=Date.now();
 const specs=[[3,3700000,'pending'],[2,180000,'approved'],[1,120000,'pending'],[4,100000,'rejected']];const key=i=>'aaaaaaaa-aaaa-aaaa-aaaa-'+String(i).padStart(12,'0');
 for(const [i,age,state] of specs){const time=baseline-age,viewer=String(310+i),msg='message-'+i,delivery='delivery-'+i,nonce='nonce-'+i;db.prepare("INSERT INTO twitch_managed_chatbot_command_receipts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run('site-default','100',msg,delivery,nonce,viewer,'attempt',1,1,'cmd',time,'reserved',time+15000);db.prepare("INSERT INTO community_media_requests VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run('site-default',key(i),id,1,viewer,msg,delivery,nonce,'100','attempt',1,1,'cmd',time,time,time+3600000);if(state!=='pending')db.prepare("INSERT INTO community_media_request_reviews VALUES(?,?,1,?,?,?,?)").run('site-default',key(i),state,'a',crypto.randomUUID(),baseline);}
 db.exec("UPDATE media SET rights_consent_status='revoked' WHERE site_id='site-default'");const before=JSON.stringify(db.prepare('SELECT * FROM community_media_request_reviews').all()),writes=f.writes,headCount=heads.length;const r=await data(await req('a','a',undefined,{review:true}));assert.ok(r.sampledAt>=baseline&&r.sampledAt<=Date.now());assert.deepEqual(r.requests.map(x=>x.requestId),[1,2,3,4].map(key));assert.deepEqual(r.requests.map(x=>x.expired),[false,false,true,false]);assert.ok(r.requests.every(x=>x.metadataCurrent===false&&x.expired===(x.expiresAtMs<=r.sampledAt)));assert.deepEqual((await data(await req('b','b',undefined,{review:true}))).requests,[]);assert.equal(JSON.stringify(db.prepare('SELECT * FROM community_media_request_reviews').all()),before);assert.equal(f.writes,writes);assert.equal(heads.length,headCount);assert.deepEqual(gets,[]);
});
