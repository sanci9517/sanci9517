import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { adminEditorComponentsRoute } from "../src/routes/admin/editor-components.ts";
import { hashSessionToken, hashTenantSessionToken, generateTenantSessionToken } from "../src/core/auth/session.ts";
import { createDocument, createNode, createPage } from "../public/editor-v2/core/schema.js";
import { captureEditorBlock } from "../public/editor-v2/core/editor-blocks.js";
import { validateLibrarySnapshot,validateStoredLibrarySnapshot } from "../public/editor-v2/core/component-instances.js";
import { MIGRATION_NAME } from "./review/prepare-0034-release.mjs";

const migration = readFileSync(new URL(`../scripts/pending/${MIGRATION_NAME}`,import.meta.url),"utf8");
const historyName="0073_editor_component_revision_history.sql";
const historyMigration=readFileSync(new URL(`../scripts/pending/${historyName}`,import.meta.url),"utf8");
const legacyDDL = readFileSync(new URL("../migrations/0002_editor_platform.sql",import.meta.url),"utf8").match(/CREATE TABLE IF NOT EXISTS editor_components \([\s\S]*?\n\);/)[0];
const memberships = readFileSync(new URL("../scripts/pending/0026_site_memberships.sql",import.meta.url),"utf8");
const legacyId = "99999999-9999-4999-8999-999999999999";
const mediaA="11111111-1111-4111-8111-111111111111",mediaB="22222222-2222-4222-8222-222222222222",mediaArchived="33333333-3333-4333-8333-333333333333",mediaWrongMime="44444444-4444-4444-8444-444444444444";
const formA="aaaaaaaa-1111-4111-8111-111111111111",formB="bbbbbbbb-2222-4222-8222-222222222222",formArchived="cccccccc-3333-4333-8333-333333333333";
const base="https://creator.test/api/admin/editor-components";
const snapshot = (siteId="site-a", {name="Reusable creator block",type="text",props={text:"Streamer details"}}={}) => {
  const page=createPage({id:"library-source",name:"Source",slug:"source"});
  const node=createNode(type,{name,parentId:page.rootId,props,metadata:{contentVersion:1}});
  page.nodes[node.id]=node;page.nodes[page.rootId].children=[node.id];
  const document=createDocument(page,{modern:true});document.siteId=siteId;
  return captureEditorBlock(document,node.id,{siteId});
};
const rootNode = value=>value.clipboard.nodes[value.clipboard.rootIds[0]];

async function fixture(t,{stage="ready",historyStage="disabled",familyStage=false}={}) {
  const db=new DatabaseSync(":memory:");t.after(()=>db.close());
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT NOT NULL,name TEXT NOT NULL);
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
    CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
    CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE);
    CREATE TABLE media(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,mime_type TEXT NOT NULL,archived_at TEXT);
    CREATE TABLE forms(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,status TEXT NOT NULL);
    CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
    CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT,slug TEXT);
    INSERT INTO sites VALUES('site-a','active','A'),('site-b','active','B'),('site-default','active','First creator'),('site-archived','archived','Closed');
    INSERT INTO users VALUES('alice','alice@example.test','Alice','admin',1),('bob','bob@example.test','Bob','viewer',1),('both','both@example.test','Both','editor',1),('no-grant','none@example.test','None','admin',1),('inactive','inactive@example.test','Inactive','admin',0);
    ${legacyDDL}
    INSERT INTO editor_components(id,name,component_json,created_by) VALUES('${legacyId}','legacy owner record','{"legacy":true}','alice');
    INSERT INTO media VALUES('${mediaA}','site-a','image/png',NULL),('${mediaB}','site-b','image/png',NULL),('${mediaArchived}','site-a','image/png','2026-07-01'),('${mediaWrongMime}','site-a','audio/mpeg',NULL);
    INSERT INTO forms VALUES('${formA}','site-a','draft'),('${formB}','site-b','published'),('${formArchived}','site-a','archived');
    INSERT INTO site_domains VALUES('a.creator.test','site-a','verified','2026-01-01'),('b.creator.test','site-b','verified','2026-01-01');`);
  db.exec(memberships);
  if(familyStage){
    const ddl=readFileSync(new URL('../scripts/pending/0027_site_scoped_settings.sql',import.meta.url),'utf8').match(/CREATE TABLE site_scoped_settings \([\s\S]*?\n\);/)[0];db.exec(ddl);
    const insert=db.prepare("INSERT INTO site_scoped_settings(site_id,key,value_json) VALUES(?,'site',?)");
    insert.run('site-a',JSON.stringify({siteName:'A',tagline:'Original',presentation:{revision:7,opaque:'keep'},adminName:'Admin A',adminBrandRevision:4}));
    insert.run('site-b',JSON.stringify({siteName:'B',tagline:'Peer'}));
  }

  db.exec(`INSERT INTO site_memberships(site_id,user_id,role) VALUES('site-a','alice','editor'),('site-b','alice','viewer'),('site-b','bob','editor'),('site-a','both','editor'),('site-b','both','editor'),('site-archived','both','admin'),('site-a','inactive','admin');`);
  for(const id of ["alice","bob","both","no-grant","inactive"])db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(await hashSessionToken(id),id,"2999-01-01T00:00:00.000Z");
  if(stage==="partial")db.exec("ALTER TABLE editor_components ADD COLUMN site_id TEXT REFERENCES sites(id) ON DELETE RESTRICT");
  if(stage==="ready"||stage==="unmarked")db.exec(migration);
  if(stage==="ready")db.prepare("INSERT INTO d1_migrations(name) VALUES(?)").run(MIGRATION_NAME);
  if(historyStage==='marked'||historyStage==='unmarked')db.exec(historyMigration);
  if(historyStage==='partial-marked')db.exec(historyMigration.split('CREATE TRIGGER IF NOT EXISTS editor_component_history_capture_change')[0]);
  if(historyStage==='marked'||historyStage==='partial-marked')db.prepare('INSERT INTO d1_migrations(name) VALUES(?)').run(historyName);
  const binding={
    beforeBatch:null,afterRead:null,
    prepare(sql){
      const statement=db.prepare(sql);let params=[];
      const result={bind(...values){params=values;return result;},async first(){const row=statement.get(...params)??null;if(binding.afterRead)binding.afterRead(sql);return row;},async all(){const results=statement.all(...params);if(binding.afterRead)binding.afterRead(sql);return {results};},async run(){return result._run();},_run(){return {meta:{changes:Number(statement.run(...params).changes)}};}};
      return result;
    },async batch(statements){
      if(binding.beforeBatch){const hook=binding.beforeBatch;binding.beforeBatch=null;hook();}
      db.exec("BEGIN");try{const results=statements.map(statement=>statement._run());db.exec("COMMIT");return results;}catch(error){db.exec("ROLLBACK");throw error;}
    }
  };
  const env={DB:binding,SITE_MEMBERSHIP_ENFORCEMENT:"disabled",SITE_SCOPED_SETTINGS_ENABLED:familyStage?"enabled":"disabled"}; // this registry never falls back to global legacy roles
  const request = async ({siteId="site-a",user="alice",body,query={},headers={},method=body===undefined?"GET":"POST",rawBody,origin=new URL(base).origin,token=user}={}) => {
    const context={expectedOwnerId:user,expectedSiteId:siteId};
    const url=new URL("/api/admin/editor-components",origin);if(method==="GET"||Object.keys(query).length)for(const[k,v]of Object.entries({...method==="GET"?context:{},...query}))if(v!==null)url.searchParams.append(k,String(v));
    const reqHeaders={...(user?{Cookie:`sanci9517_session=${token}`}:{}),...(method==="POST"?{Origin:origin,"Content-Type":"application/json"}:{}),...headers};
    const req=new Request(url,{method,headers:reqHeaders,...(method==="POST"?{body:rawBody??JSON.stringify({...context,...body})}:{})});
    return adminEditorComponentsRoute(req,env,siteId);
  };
  return {db,env,binding,request};
}
async function data(response){assert.equal(response.headers.get("Cache-Control"),"no-store");assert.equal(response.status,200);const payload=await response.json();assert.equal(payload.ok,true);return payload.data;}
async function rejects(response,status,code){assert.equal(response.status,status,`Expected ${code}`);const payload=await response.json();assert.equal(payload.ok,false);assert.equal(payload.error.code,code);return payload;}

test("component library requires authenticated editor site grant and exact expected owner/site",async t=>{
  const {request,db}=await fixture(t);
  await rejects(await request({user:""}),401,"UNAUTHORIZED");
  await rejects(await request({user:"inactive"}),401,"UNAUTHORIZED");
  await rejects(await request({user:"no-grant"}),403,"SITE_ACCESS_DENIED");
  await rejects(await request({user:"alice",siteId:"site-b"}),403,"SITE_ACCESS_DENIED");
  await rejects(await request({user:"alice",siteId:"site-b",body:{action:"create",snapshot:snapshot("site-b")}}),403,"SITE_ACCESS_DENIED");
  await rejects(await request({user:"both",siteId:"site-archived"}),403,"SITE_ACCESS_DENIED");
  await rejects(await request({query:{expectedOwnerId:"old-account"}}),409,"COMPONENT_OWNER_CHANGED");
  await rejects(await request({query:{expectedOwnerId:null}}),409,"COMPONENT_OWNER_CHANGED");
  await rejects(await request({user:"both",query:{expectedSiteId:"site-b"}}),409,"COMPONENT_SITE_CHANGED");
  await rejects(await request({body:{action:"create",expectedOwnerId:"bob",snapshot:snapshot()}}),409,"COMPONENT_OWNER_CHANGED");
  await rejects(await request({user:"both",body:{action:"create",expectedSiteId:"site-b",snapshot:snapshot()}}),409,"COMPONENT_SITE_CHANGED");
  await rejects(await request({body:{action:"create",snapshot:snapshot()},headers:{Origin:"https://attacker.test"}}),403,"INVALID_ORIGIN");
  await rejects(await request({body:{action:"create",snapshot:snapshot()},headers:{"Content-Type":"text/plain"}}),415,"INVALID_CONTENT_TYPE");
  await rejects(await request({query:{siteId:"site-b"}}),400,"INVALID_COMPONENT_QUERY");
  await rejects(await request({method:"DELETE"}),405,"METHOD_NOT_ALLOWED");
  assert.deepEqual(await data(await request({siteId:"site-b",user:"bob"})),{items:[]},"site editor grant—not the legacy global viewer role—authorizes this route");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_components").get().n,1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,0);
});

test("missing/partial/unmarked or malformed registry schema is unavailable with no accidental activation",async t=>{
  for(const stage of ["legacy","partial","unmarked"]){
    const {request,db}=await fixture(t,{stage});
    await rejects(await request(),503,"COMPONENT_LIBRARY_UNAVAILABLE");
    await rejects(await request({body:{action:"create",snapshot:snapshot()}}),503,"COMPONENT_LIBRARY_UNAVAILABLE");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_components").get().n,1);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM d1_migrations").get().n,0);
  }
  const {request,db}=await fixture(t);
  db.exec("DROP INDEX idx_editor_components_site_archive_updated; CREATE INDEX idx_editor_components_site_archive_updated ON editor_components(id)");
  await rejects(await request(),503,"COMPONENT_LIBRARY_UNAVAILABLE");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_components").get().n,1);
});

test("site-scoped create/detail/list/rename/update/archive uses CAS, metadata-only list and no legacy leakage",async t=>{
  const {request,db,binding}=await fixture(t);
  const source=snapshot(),created=await data(await request({body:{action:"create",snapshot:source}}));
  assert.equal(created.revision,1);assert.equal(created.archivedAt,null);assert.equal(created.snapshot.clipboard.pageId,"library-snapshot");
  assert.deepEqual(created.snapshot,validateLibrarySnapshot(source,"site-a"));
  const other=await data(await request({siteId:"site-b",user:"bob",body:{action:"create",snapshot:snapshot("site-b",{name:"Other site"})}}));
  const list=await data(await request());assert.equal(list.items.length,1);
  assert.deepEqual(list.items,[{id:created.id,name:created.name,revision:1,updatedAt:created.updatedAt,archivedAt:null}]);
  assert.equal((await data(await request({query:{id:created.id}}))).id,created.id);
  await rejects(await request({query:{id:other.id}}),404,"COMPONENT_NOT_FOUND");
  await rejects(await request({siteId:"site-b",user:"bob",query:{id:created.id}}),404,"COMPONENT_NOT_FOUND");
  await rejects(await request({query:{id:legacyId}}),404,"COMPONENT_NOT_FOUND");
  await rejects(await request({body:{action:"rename",id:other.id,expectedRevision:1,name:"cross-site"}}),404,"COMPONENT_NOT_FOUND");
  await rejects(await request({body:{action:"archive",id:legacyId,expectedRevision:1}}),404,"COMPONENT_NOT_FOUND");
  const renamed=await data(await request({body:{action:"rename",id:created.id,expectedRevision:1,name:"  New name  "}}));
  assert.equal(renamed.revision,2);assert.equal(renamed.name,"New name");assert.equal(renamed.snapshot.name,"New name");
  await rejects(await request({body:{action:"update",id:created.id,expectedRevision:1,snapshot:source}}),409,"COMPONENT_REVISION_CONFLICT");
  await rejects(await request({body:{action:"update",id:created.id,snapshot:source}}),428,"COMPONENT_REVISION_REQUIRED");
  const changed=structuredClone(renamed.snapshot);rootNode(changed).props.text="Changed";
  const updated=await data(await request({body:{action:"update",id:created.id,expectedRevision:2,snapshot:changed}}));
  assert.equal(updated.revision,3);assert.equal(rootNode(updated.snapshot).props.text,"Changed");
  assert.equal((await data(await request({query:{id:created.id}}))).revision,3);
  const auditsBefore=db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n;
  binding.beforeBatch=()=>db.prepare("UPDATE editor_components SET revision=4 WHERE id=?").run(created.id);
  await rejects(await request({body:{action:"rename",id:created.id,expectedRevision:3,name:"Race"}}),409,"COMPONENT_REVISION_CONFLICT");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,auditsBefore,"stale conditional mutation cannot log false success");
  const archived=await data(await request({body:{action:"archive",id:created.id,expectedRevision:4}}));
  assert.equal(archived.revision,5);assert.ok(Date.parse(archived.archivedAt));assert.equal(archived.snapshot,undefined);
  await rejects(await request({query:{id:created.id}}),404,"COMPONENT_NOT_FOUND");
  await rejects(await request({body:{action:"update",id:created.id,expectedRevision:5,snapshot:source}}),404,"COMPONENT_NOT_FOUND");
  assert.deepEqual(await data(await request()),{items:[]});
  const retained=db.prepare("SELECT site_id,revision,name,component_json,archived_at FROM editor_components WHERE id=?").get(created.id);
  assert.equal(retained.site_id,"site-a");assert.equal(retained.revision,5);assert.equal(JSON.parse(retained.component_json).name,"New name");assert.ok(retained.archived_at);
  assert.equal(db.prepare("SELECT site_id FROM editor_components WHERE id=?").get(legacyId).site_id,null);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_components").get().n,3);
  assert.deepEqual(db.prepare("SELECT action FROM audit_log WHERE entity_id=? ORDER BY rowid").all(created.id).map(row=>row.action),["editor-component.create","editor-component.rename","editor-component.update","editor-component.archive"]);
});

test("snapshot shape, site scope, UTF-8 limits and malformed stored data fail closed",async t=>{
  const {request,db}=await fixture(t);
  const rejectsSnapshot=async value=>rejects(await request({body:{action:"create",snapshot:value}}),400,"INVALID_COMPONENT_SNAPSHOT");
  await rejectsSnapshot(snapshot("site-b"));
  for(const modify of [
    value=>{value.version=2;}, value=>{value.clipboard.rootIds.push(value.clipboard.rootIds[0]);},
    value=>{rootNode(value).children=[rootNode(value).id];}, value=>{rootNode(value).props.rawHtml="<script>alert(1)</script>";},
    value=>{rootNode(value).dataBindings.private={token:"secret"};}, value=>{rootNode(value).metadata.customCode="alert(1)";},
    value=>{rootNode(value).style.backgroundImage="url(https://attacker.test/x)";}, value=>{value.name="";}
  ]){const value=snapshot();modify(value);await rejectsSnapshot(value);}
  const giant=snapshot();giant.unexpected="á".repeat(80_100);
  await rejects(await request({body:{action:"create",snapshot:giant}}),413,"COMPONENT_SNAPSHOT_TOO_LARGE");
  await rejects(await request({rawBody:"x".repeat(164_001),method:"POST"}),413,"REQUEST_TOO_LARGE");
  await rejects(await request({rawBody:"{",method:"POST"}),400,"INVALID_JSON");
  await rejects(await request({body:{action:"create",siteId:"site-b",snapshot:snapshot()}}),400,"INVALID_COMPONENT_ACTION");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_components").get().n,1);
  const created=await data(await request({body:{action:"create",snapshot:snapshot()}}));
  db.prepare("UPDATE editor_components SET component_json=? WHERE id=?").run("malformed stored bytes",created.id);
  await rejects(await request({query:{id:created.id}}),503,"COMPONENT_LIBRARY_UNAVAILABLE");
  await rejects(await request({body:{action:"rename",id:created.id,expectedRevision:1,name:"Changed"}}),503,"COMPONENT_LIBRARY_UNAVAILABLE");
  assert.equal(db.prepare("SELECT component_json FROM editor_components WHERE id=?").get(created.id).component_json,"malformed stored bytes");
});

test("site-owned active media and nonarchived form dependencies are verified by the actual component route",async t=>{
  const {request,db}=await fixture(t);
  const image = id=>snapshot("site-a",{type:"image",props:{assetId:id,src:`/media/${id}`,alt:"Image"},name:"Image"});
  const form = id=>snapshot("site-a",{type:"form",props:{formId:id,formBindingVersion:1},name:"Form"});
  const acceptedMedia=await data(await request({body:{action:"create",snapshot:image(mediaA)}}));
  const acceptedForm=await data(await request({body:{action:"create",snapshot:form(formA)}}));
  const foreignMedia = snapshot("site-a",{type:"image",props:{src:`https://b.creator.test/media/${mediaB}`,alt:"Other tenant media"},name:"Foreign media"});
  for(const value of [image(mediaB),image(mediaArchived),image(mediaWrongMime),form(formB),form(formArchived),foreignMedia])await rejects(await request({body:{action:"create",snapshot:value}}),409,"COMPONENT_DEPENDENCY_UNAVAILABLE");
  await rejects(await request({body:{action:"update",id:acceptedMedia.id,expectedRevision:1,snapshot:image(mediaB)}}),409,"COMPONENT_DEPENDENCY_UNAVAILABLE");
  assert.equal((await data(await request({query:{id:acceptedMedia.id}}))).revision,1);
  assert.equal((await data(await request({query:{id:acceptedForm.id}}))).revision,1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_components WHERE site_id='site-a'").get().n,2);
});

test("atomic active and total storage caps apply per site, retain archived data and leave other sites independent",async t=>{
  const {request,db,binding}=await fixture(t);
  const source=validateLibrarySnapshot(snapshot(),"site-a"),serialized=JSON.stringify(source);
  const put=db.prepare("INSERT INTO editor_components(id,name,component_json,site_id,revision,updated_at,archived_at) VALUES(?,?,?,'site-a',1,?,?)");
  const seed = archived=>{const id=crypto.randomUUID();put.run(id,source.name,serialized,"2026-12-02T00:00:00.000Z",archived?"2026-12-02T00:00:00.000Z":null);return id;};
  let first;
  for(let i=0;i<99;i++){const id=seed(false);if(i===0)first=id;}
  binding.beforeBatch=()=>seed(false);
  await rejects(await request({body:{action:"create",snapshot:source}}),409,"COMPONENT_LIBRARY_LIMIT");
  assert.equal((await data(await request())).items.length,100);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,0,"capacity failure is not logged as creation");
  await data(await request({body:{action:"archive",id:first,expectedRevision:1}}));
  await data(await request({body:{action:"create",snapshot:source}}));
  for(let i=0;i<99;i++)seed(true);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_components WHERE site_id='site-a'").get().n,200);
  const active=(await data(await request())).items[0];
  await data(await request({body:{action:"archive",id:active.id,expectedRevision:active.revision}}));
  await rejects(await request({body:{action:"create",snapshot:source}}),409,"COMPONENT_LIBRARY_LIMIT");
  await data(await request({siteId:"site-b",user:"bob",body:{action:"create",snapshot:snapshot("site-b")}}));
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_components WHERE site_id='site-a'").get().n,200);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_components WHERE site_id='site-b'").get().n,1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_components WHERE site_id IS NULL").get().n,1);
});

test('archived registry is explicit, site-scoped, metadata-only list; restoration preserves identity and bytes as a new revision',async t=>{
  const {request,db,binding}=await fixture(t);
  const a=await data(await request({body:{action:'create',snapshot:snapshot()}}));
  const b=await data(await request({siteId:'site-b',user:'bob',body:{action:'create',snapshot:snapshot('site-b')}}));
  const archived=await data(await request({body:{action:'archive',id:a.id,expectedRevision:1}}));
  await data(await request({siteId:'site-b',user:'bob',body:{action:'archive',id:b.id,expectedRevision:1}}));
  const retained=db.prepare('SELECT component_json,created_by FROM editor_components WHERE id=?').get(a.id);
  assert.deepEqual(await data(await request()),{items:[]});
  assert.deepEqual(await data(await request({query:{archived:'1'}})),{items:[archived]});
  assert.equal((await data(await request({query:{archived:'1',id:a.id}}))).snapshot.name,a.name);
  await rejects(await request({query:{id:a.id}}),404,'COMPONENT_NOT_FOUND');
  await rejects(await request({query:{archived:'1',id:b.id}}),404,'COMPONENT_NOT_FOUND');
  await rejects(await request({query:{archived:'1',id:legacyId}}),404,'COMPONENT_NOT_FOUND');
  await rejects(await request({query:{archived:'0'}}),400,'INVALID_COMPONENT_QUERY');
  await rejects(await request({user:'no-grant',query:{archived:'1'}}),403,'SITE_ACCESS_DENIED');
  await rejects(await request({body:{action:'restore',id:b.id,expectedRevision:2}}),404,'COMPONENT_NOT_FOUND');
  await rejects(await request({body:{action:'restore',id:a.id,expectedRevision:1}}),409,'COMPONENT_REVISION_CONFLICT');
  await rejects(await request({body:{action:'restore',id:a.id,expectedRevision:2,snapshot:snapshot()}}),400,'INVALID_COMPONENT_ACTION');
  // Simulate another session changing the archive after the route has read it.
  binding.beforeBatch=()=>db.prepare('UPDATE editor_components SET revision=3 WHERE id=?').run(a.id);
  await rejects(await request({body:{action:'restore',id:a.id,expectedRevision:2}}),409,'COMPONENT_REVISION_CONFLICT');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE entity_id=? AND action='editor-component.restore'").get(a.id).n,0);
  const restored=await data(await request({body:{action:'restore',id:a.id,expectedRevision:3}}));
  assert.equal(restored.id,a.id);assert.equal(restored.revision,4);assert.equal(restored.archivedAt,null);assert.deepEqual(restored.snapshot,a.snapshot);
  assert.deepEqual(db.prepare('SELECT component_json,created_by FROM editor_components WHERE id=?').get(a.id),retained);
  assert.deepEqual(await data(await request({query:{archived:'1'}})),{items:[]});
  await rejects(await request({query:{archived:'1',id:a.id}}),404,'COMPONENT_NOT_FOUND');
  await rejects(await request({body:{action:'restore',id:a.id,expectedRevision:4}}),404,'COMPONENT_NOT_FOUND');
  assert.deepEqual(db.prepare('SELECT action FROM audit_log WHERE entity_id=? ORDER BY rowid').all(a.id).map(r=>r.action),['editor-component.create','editor-component.archive','editor-component.restore']);
});

test('restore revalidates archived media/form dependencies, rejects malformed rows and reserves an active slot atomically',async t=>{
  const {request,db,binding}=await fixture(t);
  const image=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{type:'image',name:'Image',props:{assetId:mediaA,src:'/media/'+mediaA,alt:'Image'}})}}));
  const form=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{type:'form',name:'Form',props:{formId:formA,formBindingVersion:1}})}}));
  for(const entry of [image,form])await data(await request({body:{action:'archive',id:entry.id,expectedRevision:1}}));
  db.prepare("UPDATE media SET archived_at='2026-12-01' WHERE id=?").run(mediaA);
  db.prepare("UPDATE forms SET status='archived' WHERE id=?").run(formA);
  for(const entry of [image,form])await rejects(await request({body:{action:'restore',id:entry.id,expectedRevision:2}}),409,'COMPONENT_DEPENDENCY_UNAVAILABLE');
  db.prepare('UPDATE editor_components SET component_json=? WHERE id=?').run('corrupt',form.id);
  await rejects(await request({query:{archived:'1',id:form.id}}),503,'COMPONENT_LIBRARY_UNAVAILABLE');
  await rejects(await request({body:{action:'restore',id:form.id,expectedRevision:2}}),503,'COMPONENT_LIBRARY_UNAVAILABLE');
  db.prepare('UPDATE media SET archived_at=NULL WHERE id=?').run(mediaA);
  const source=validateLibrarySnapshot(snapshot(),'site-a'),stamp='2026-12-02T00:00:00.000Z';
  const insert=db.prepare("INSERT INTO editor_components(id,name,component_json,site_id,revision,updated_at,archived_at) VALUES(?,?,?,'site-a',1,?,NULL)");
  const seed=()=>{const id=crypto.randomUUID();insert.run(id,source.name,JSON.stringify(source),stamp);return id;};
  for(let i=0;i<99;i++)seed();
  let extra;binding.beforeBatch=()=>{extra=seed()};
  await rejects(await request({body:{action:'restore',id:image.id,expectedRevision:2}}),409,'COMPONENT_LIBRARY_LIMIT');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_components WHERE site_id='site-a' AND archived_at IS NULL").get().n,100);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='editor-component.restore'").get().n,0);
  await data(await request({body:{action:'archive',id:extra,expectedRevision:1}}));
  const restored=await data(await request({body:{action:'restore',id:image.id,expectedRevision:2}}));
  assert.equal(restored.revision,3);assert.equal(restored.archivedAt,null);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_components WHERE site_id='site-a' AND archived_at IS NULL").get().n,100);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='editor-component.restore'").get().n,1);
});


test("component mutations recheck active local editor grants inside the write batch for every tenant and action",async t=>{
  // The registry has always required explicit membership, even when the global
  // membership-enforcement switch is disabled. A legacy global admin must not
  // retain permission to mutate the first creator's shared library after revoke.
  for(const [siteId,user] of [["site-a","alice"],["site-b","bob"],["site-default","alice"]]) {
    await t.test(siteId,async t=>{
      const {request,db,binding}=await fixture(t);
      const creator={siteId,user};
      const source=snapshot(siteId);
      // A second unrelated tenant may have the same logical component content.
      // Its records and audit must remain intact throughout every rejected race.
      const otherSite=siteId==="site-a"?"site-b":"site-a";
      const otherUser=otherSite==="site-a"?"alice":"bob";
      await data(await request({siteId:otherSite,user:otherUser,body:{action:"create",snapshot:snapshot(otherSite)}}));
      const active=await data(await request({...creator,body:{action:"create",snapshot:source}}));
      const archived=await data(await request({...creator,body:{action:"create",snapshot:source}}));
      await data(await request({...creator,body:{action:"archive",id:archived.id,expectedRevision:1}}));
      const role=db.prepare("SELECT role FROM site_memberships WHERE site_id=? AND user_id=?").get(siteId,user).role;
      const actions=[
        [{action:"create",snapshot:source},()=>db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id=? AND user_id=?").run(siteId,user)],
        [{action:"update",id:active.id,expectedRevision:1,snapshot:source},()=>db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id=?").run(siteId,user)],
        [{action:"rename",id:active.id,expectedRevision:1,name:"Must not change"},()=>db.prepare("DELETE FROM site_memberships WHERE site_id=? AND user_id=?").run(siteId,user)],
        [{action:"archive",id:active.id,expectedRevision:1},()=>db.prepare("UPDATE users SET is_active=0 WHERE id=?").run(user)],
        [{action:"restore",id:archived.id,expectedRevision:2},()=>db.prepare("UPDATE sites SET status='archived' WHERE id=?").run(siteId)]
      ];
      for(const [body,revoke] of actions){
        const beforeRows=db.prepare("SELECT * FROM editor_components ORDER BY id").all();
        const beforeAudits=db.prepare("SELECT * FROM audit_log ORDER BY id").all();
        binding.beforeBatch=revoke;
        await rejects(await request({...creator,body}),403,"SITE_ACCESS_DENIED");
        assert.deepEqual(db.prepare("SELECT * FROM editor_components ORDER BY id").all(),beforeRows,`${body.action} after authorization change must not mutate library`);
        assert.deepEqual(db.prepare("SELECT * FROM audit_log ORDER BY id").all(),beforeAudits,`${body.action} after authorization change must not emit a success audit`);
        db.prepare("INSERT INTO site_memberships(site_id,user_id,role,status) VALUES(?,?,?,'active') ON CONFLICT(site_id,user_id) DO UPDATE SET role=excluded.role,status='active'").run(siteId,user,role);
        db.prepare("UPDATE users SET is_active=1 WHERE id=?").run(user);
        db.prepare("UPDATE sites SET status='active' WHERE id=?").run(siteId);
      }
      // Reinstated membership is sufficient; rejected actions didn't advance CAS.
      assert.equal((await data(await request({...creator,body:{action:"rename",id:active.id,expectedRevision:1,name:"Restored permission"}}))).revision,2);
      assert.equal((await data(await request({...creator,body:{action:"restore",id:archived.id,expectedRevision:2}}))).revision,3);
    });
  }
});

test("component lifecycle fences the exact initiating session in each mutation, including the first creator",async t=>{
 for(const [siteId,user] of [["site-a","alice"],["site-b","bob"],["site-default","alice"]])await t.test(siteId,async t=>{
  const {request,db,binding}=await fixture(t),context={siteId,user},source=snapshot(siteId);
  const call=body=>request({...context,body});
  const otherSite=siteId==="site-b"?"site-a":"site-b",otherUser=otherSite==="site-a"?"alice":"bob";
  await data(await request({siteId:otherSite,user:otherUser,body:{action:"create",snapshot:snapshot(otherSite)}}));
  const active=await data(await call({action:"create",snapshot:source}));
  const archived=await data(await call({action:"create",snapshot:source}));
  await data(await call({action:"archive",id:archived.id,expectedRevision:1}));
  const hash=await hashSessionToken(user),otherHash=await hashSessionToken(user+"-independent-session");
  db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(otherHash,user,"2999-01-01");
  const state=()=>({components:db.prepare("SELECT * FROM editor_components ORDER BY id").all(),audit:db.prepare("SELECT * FROM audit_log ORDER BY id").all()});
  const before=state();
  const races=[
   ["logout while another session remains valid",()=>db.prepare("DELETE FROM sessions WHERE token_hash=?").run(hash)],
   ["expiry",()=>db.prepare("UPDATE sessions SET expires_at='2000-01-01' WHERE token_hash=?").run(hash)],
   ["session reassigned to another actor",()=>db.prepare("UPDATE sessions SET user_id=? WHERE token_hash=?").run(user==="alice"?"bob":"alice",hash)]
  ];
  const actions=[
   {action:"create",snapshot:source},
   {action:"update",id:active.id,expectedRevision:1,snapshot:source},
   {action:"rename",id:active.id,expectedRevision:1,name:"Must not update"},
   {action:"archive",id:active.id,expectedRevision:1},
   {action:"restore",id:archived.id,expectedRevision:2}
  ];
  for(const body of actions)for(const [race,trigger] of races){
   db.prepare("INSERT INTO sessions VALUES(?,?,?) ON CONFLICT(token_hash) DO UPDATE SET user_id=excluded.user_id,expires_at=excluded.expires_at").run(hash,user,"2999-01-01");
   binding.beforeBatch=trigger;
   await rejects(await call(body),401,"UNAUTHORIZED");
   assert.deepEqual(state(),before,`${body.action}: ${race} cannot mutate either tenant or emit audit`);
  }
  db.prepare("INSERT INTO sessions VALUES(?,?,?) ON CONFLICT(token_hash) DO UPDATE SET user_id=excluded.user_id,expires_at=excluded.expires_at").run(hash,user,"2999-01-01");
  assert.equal((await data(await call({action:"rename",id:active.id,expectedRevision:1,name:"Authorized rename"}))).revision,2);
  assert.equal((await data(await call({action:"restore",id:archived.id,expectedRevision:2}))).revision,3);
 });
});

test("active and archived component list/detail reads deny in-flight session or role loss",async t=>{
 const {db,binding,request}=await fixture(t);
 const active=await data(await request({body:{action:"create",snapshot:snapshot()}}));
 const archive=await data(await request({body:{action:"create",snapshot:snapshot()}}));
 await data(await request({body:{action:"archive",id:archive.id,expectedRevision:1}}));
 const hash=await hashSessionToken("alice");
 for(const query of [{},{id:active.id},{archived:"1"},{archived:"1",id:archive.id}])for(const [trigger,status,code] of [
  [()=>db.prepare("DELETE FROM sessions WHERE token_hash=?").run(hash),401,"UNAUTHORIZED"],
  [()=>db.prepare("UPDATE sessions SET expires_at='2000-01-01' WHERE token_hash=?").run(hash),401,"UNAUTHORIZED"],
  [()=>db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id='site-a' AND user_id='alice'").run(),403,"SITE_ACCESS_DENIED"]
 ]){
  db.prepare("INSERT INTO sessions VALUES(?,?,?) ON CONFLICT(token_hash) DO UPDATE SET expires_at=excluded.expires_at").run(hash,"alice","2999-01-01");
  db.prepare("UPDATE site_memberships SET role='editor' WHERE site_id='site-a' AND user_id='alice'").run();
  binding.afterRead=sql=>{if(/FROM editor_components WHERE site_id=\?/.test(sql)){binding.afterRead=null;trigger();}};
  await rejects(await request({query}),status,code);
 }
});

test("tenant-bound component cookies reject copied/forged hosts and recheck verified domain at read and write",async t=>{
 const {db,env,binding,request}=await fixture(t);
 Object.assign(env,{SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_HOST_BINDINGS:JSON.stringify({"a.creator.test":"site-a","b.creator.test":"site-b"})});
 const token=generateTenantSessionToken(),origin="https://a.creator.test",bOrigin="https://b.creator.test";
 const hash=await hashTenantSessionToken(token,"site-a",new Request(origin));
 // The actor is an editor of BOTH sites, so only the exact host-bound session
 // prevents the copied cookie from authenticating on the second tenant.
 db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(hash,"both","2999-01-01");
 const context={token,origin,user:"both"};
 const entry=await data(await request({...context,body:{action:"create",snapshot:snapshot()}}));
 await rejects(await request({...context,siteId:"site-b",origin:bOrigin}),401,"UNAUTHORIZED");
 await rejects(await request({...context,origin:bOrigin}),401,"UNAUTHORIZED");
 await rejects(await request({...context,origin:"https://spoof.creator.test"}),401,"UNAUTHORIZED");
 const state=()=>({rows:db.prepare("SELECT * FROM editor_components ORDER BY id").all(),audit:db.prepare("SELECT * FROM audit_log ORDER BY id").all()});
 const before=state();
 const reassign=()=>db.prepare("UPDATE site_domains SET site_id='site-b' WHERE hostname='a.creator.test'").run();
 const restore=()=>db.prepare("UPDATE site_domains SET site_id='site-a' WHERE hostname='a.creator.test'").run();
 binding.beforeBatch=reassign;
 await rejects(await request({...context,body:{action:"rename",id:entry.id,expectedRevision:1,name:"Denied"}}),403,"SITE_ACCESS_DENIED");
 assert.deepEqual(state(),before);
 restore();
 binding.afterRead=sql=>{if(/FROM editor_components WHERE site_id=\?/.test(sql)){binding.afterRead=null;reassign();}};
 await rejects(await request({...context,query:{id:entry.id}}),403,"SITE_ACCESS_DENIED");
 restore();
 assert.equal((await data(await request({...context,query:{id:entry.id}}))).id,entry.id);
});

// A portable checkpoint is an explicit manual backup, not an immutable
// server history record. Its validated payload is bound to the preview/CAS.
test('component checkpoint export, preview and restore are same-site and monotonic; other rows/pages stay unchanged',async t=>{
 const {request,db,binding}=await fixture(t);
 const a=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Közös név',props:{text:'Korábbi tartalom'}})}}));
 const b=await data(await request({siteId:'site-b',user:'bob',body:{action:'create',snapshot:snapshot('site-b',{name:'Közös név',props:{text:'Másik tenant'}})}}));
 db.prepare('INSERT INTO pages VALUES(?,?,?)').run('site-a-page','site-a','local');db.prepare('INSERT INTO pages VALUES(?,?,?)').run('site-b-page','site-b','local');
 const otherBefore=db.prepare('SELECT * FROM editor_components WHERE id=?').get(b.id),pagesBefore=db.prepare('SELECT * FROM pages ORDER BY id').all();
 await rejects(await request({siteId:'site-b',user:'bob',query:{id:a.id,checkpoint:1}}),404,'COMPONENT_NOT_FOUND');
 await rejects(await request({query:{checkpoint:1}}),400,'INVALID_COMPONENT_QUERY');
 const exported=await data(await request({query:{id:a.id,checkpoint:1}}));
 assert.equal(exported.id,a.id);assert.equal(exported.revision,1);
 const point=exported.checkpoint;assert.deepEqual(Object.keys(point).sort(),['componentId','format','siteId','snapshot','sourceRevision','version']);
 assert.equal(point.componentId,a.id);assert.equal(point.sourceRevision,1);assert.equal(point.siteId,'site-a');assert.equal(rootNode(point.snapshot).props.text,'Korábbi tartalom');
 assert.ok(!JSON.stringify(point).includes('alice'));assert.equal(point.snapshot.clipboard.pageId,'library-snapshot');
 const replacement=snapshot('site-a',{name:'Új név',props:{text:'Új tartalom'}});
 await data(await request({body:{action:'update',id:a.id,expectedRevision:1,snapshot:replacement}}));
 const body={action:'checkpoint-preview',id:a.id,expectedRevision:2,checkpoint:point};
 const beforePreview=db.prepare('SELECT * FROM editor_components ORDER BY id').all(),auditBefore=db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n;
 await rejects(await request({siteId:'site-b',user:'bob',body:{...body,id:b.id,expectedRevision:1}}),400,'INVALID_COMPONENT_CHECKPOINT');
 await rejects(await request({user:'both',siteId:'site-b',body}),404,'COMPONENT_NOT_FOUND');
 await rejects(await request({body:{...body,expectedRevision:1}}),409,'COMPONENT_REVISION_CONFLICT');
 const preview=await data(await request({body}));assert.equal(preview.id,a.id);assert.equal(preview.sourceRevision,1);assert.equal(preview.currentRevision,2);assert.equal(preview.automaticPageChanges,0);assert.equal(preview.comparison.nameChanged,true);assert.equal(preview.comparison.contentChanged,true);assert.equal(preview.comparison.structureChanged,false);assert.equal(preview.comparison.styleChanged,false);assert.deepEqual(preview.dependencyCounts,{media:0,forms:0});assert.match(preview.previewToken,/^[0-9a-f]{64}$/);
 assert.deepEqual(db.prepare('SELECT * FROM editor_components ORDER BY id').all(),beforePreview);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n,auditBefore);
 const restore={...body,action:'checkpoint-restore',previewToken:preview.previewToken};
 await rejects(await request({body:{...restore,previewToken:'0'.repeat(64)}}),409,'COMPONENT_CHECKPOINT_PREVIEW_REQUIRED');
 const edited=structuredClone(point);rootNode(edited.snapshot).props.text='Modified after preview';await rejects(await request({body:{...restore,checkpoint:edited}}),409,'COMPONENT_CHECKPOINT_PREVIEW_REQUIRED');
 await rejects(await request({user:'both',body:restore}),409,'COMPONENT_CHECKPOINT_PREVIEW_REQUIRED','another site editor cannot replay Alice’s preview');
 const secondSession='alice-independent-session';db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await hashSessionToken(secondSession),'alice','2999-01-01');
 await rejects(await request({token:secondSession,body:restore}),409,'COMPONENT_CHECKPOINT_PREVIEW_REQUIRED');
 binding.beforeBatch=()=>db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id='site-a' AND user_id='alice'").run();await rejects(await request({body:restore}),403,'SITE_ACCESS_DENIED');
 assert.deepEqual(db.prepare('SELECT * FROM editor_components ORDER BY id').all(),beforePreview);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n,auditBefore);
 db.prepare("UPDATE site_memberships SET role='editor' WHERE site_id='site-a' AND user_id='alice'").run();
 const restored=await data(await request({body:restore}));assert.equal(restored.id,a.id);assert.equal(restored.revision,3);assert.equal(restored.restoredFromRevision,1);assert.deepEqual(restored.snapshot,point.snapshot);assert.equal(restored.name,'Közös név');
 assert.deepEqual(db.prepare('SELECT * FROM editor_components WHERE id=?').get(b.id),otherBefore);assert.deepEqual(db.prepare('SELECT * FROM pages ORDER BY id').all(),pagesBefore);
 const audit=db.prepare("SELECT action,metadata_json FROM audit_log WHERE entity_id=? ORDER BY rowid DESC LIMIT 1").get(a.id);assert.equal(audit.action,'editor-component.checkpoint-restore');assert.deepEqual(JSON.parse(audit.metadata_json),{siteId:'site-a',revision:3,restoredFromRevision:1});
 await rejects(await request({body:restore}),409,'COMPONENT_REVISION_CONFLICT');
 await data(await request({body:{action:'archive',id:a.id,expectedRevision:3}}));await rejects(await request({query:{id:a.id,checkpoint:1}}),404,'COMPONENT_NOT_FOUND');
 const archived=await data(await request({query:{id:a.id,archived:1,checkpoint:1}}));assert.equal(archived.checkpoint.sourceRevision,4);
 await rejects(await request({body:{...body,expectedRevision:4}}),404,'COMPONENT_NOT_FOUND');
});

test('checkpoint dependency and initiating session changes fail closed at actual rollback commit',async t=>{
 const {request,db,binding}=await fixture(t);
 const imageSnapshot=snapshot('site-a',{name:'Image',type:'image',props:{src:`https://a.creator.test/media/${mediaA}`,alt:'Kép'}});
 const image=await data(await request({body:{action:'create',snapshot:imageSnapshot}}));
 const point=(await data(await request({query:{id:image.id,checkpoint:1}}))).checkpoint;
 await data(await request({body:{action:'update',id:image.id,expectedRevision:1,snapshot:snapshot()}}));
 const body={action:'checkpoint-preview',id:image.id,expectedRevision:2,checkpoint:point};
 const preview=await data(await request({body}));assert.deepEqual(preview.dependencyCounts,{media:1,forms:0});
 const restore={...body,action:'checkpoint-restore',previewToken:preview.previewToken};
 const before=db.prepare('SELECT * FROM editor_components WHERE id=?').get(image.id),auditBefore=db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n;
 await rejects(await request({body:{...body,checkpoint:{...point,ownerUserId:'alice'}}}),400,'INVALID_COMPONENT_CHECKPOINT');
 const foreign=structuredClone(point);rootNode(foreign.snapshot).props.src=`https://b.creator.test/media/${mediaB}`;await rejects(await request({body:{...body,checkpoint:foreign}}),409,'COMPONENT_DEPENDENCY_UNAVAILABLE');
 const future=structuredClone(point);future.sourceRevision=2;await rejects(await request({body:{...body,checkpoint:future}}),400,'INVALID_COMPONENT_CHECKPOINT');
 const other=structuredClone(point);other.componentId=crypto.randomUUID();await rejects(await request({body:{...body,checkpoint:other}}),400,'INVALID_COMPONENT_CHECKPOINT');
 binding.beforeBatch=()=>db.prepare("UPDATE media SET archived_at='2026-12-08' WHERE id=?").run(mediaA);await rejects(await request({body:restore}),409,'COMPONENT_DEPENDENCY_UNAVAILABLE');
 db.prepare('UPDATE media SET archived_at=NULL WHERE id=?').run(mediaA);
 binding.beforeBatch=()=>db.prepare("UPDATE media SET mime_type='audio/mpeg' WHERE id=?").run(mediaA);await rejects(await request({body:restore}),409,'COMPONENT_DEPENDENCY_UNAVAILABLE');
 db.prepare("UPDATE media SET mime_type='image/png' WHERE id=?").run(mediaA);
 binding.beforeBatch=()=>db.prepare("UPDATE site_domains SET status='pending' WHERE hostname='a.creator.test'").run();await rejects(await request({body:restore}),409,'COMPONENT_DEPENDENCY_UNAVAILABLE');
 db.prepare("UPDATE site_domains SET status='verified' WHERE hostname='a.creator.test'").run();
 const initiating=await hashSessionToken('alice');binding.beforeBatch=()=>db.prepare("UPDATE sessions SET expires_at='2000-01-01' WHERE token_hash=?").run(initiating);await rejects(await request({body:restore}),401,'UNAUTHORIZED');
 assert.deepEqual(db.prepare('SELECT * FROM editor_components WHERE id=?').get(image.id),before);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n,auditBefore);
 db.prepare("UPDATE sessions SET expires_at='2999-01-01' WHERE token_hash=?").run(initiating);
 const form=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{type:'form',name:'Form',props:{formId:formA,formBindingVersion:1}})}}));
 const formPoint=(await data(await request({query:{id:form.id,checkpoint:1}}))).checkpoint;
 await data(await request({body:{action:'update',id:form.id,expectedRevision:1,snapshot:snapshot()}}));
 const formBody={action:'checkpoint-preview',id:form.id,expectedRevision:2,checkpoint:formPoint};const formPreview=await data(await request({body:formBody}));assert.deepEqual(formPreview.dependencyCounts,{media:0,forms:1});
 binding.beforeBatch=()=>db.prepare("UPDATE forms SET status='archived' WHERE id=?").run(formA);await rejects(await request({body:{...formBody,action:'checkpoint-restore',previewToken:formPreview.previewToken}}),409,'COMPONENT_DEPENDENCY_UNAVAILABLE');
 assert.equal(db.prepare('SELECT revision FROM editor_components WHERE id=?').get(form.id).revision,2);
});

test('history candidate remains optional until marked; partial marked schema blocks every registry mutation, not checkpoint reads',async t=>{
 for(const historyStage of ['disabled','unmarked','partial-marked'])await t.test(historyStage,async t=>{
   const {request,db}=await fixture(t,{historyStage});
   if(historyStage==='partial-marked'){
    await rejects(await request({body:{action:'create',snapshot:snapshot()}}),503,'COMPONENT_HISTORY_UNAVAILABLE');
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM editor_components WHERE site_id IS NOT NULL').get().n,0);return;
   }
   const a=await data(await request({body:{action:'create',snapshot:snapshot()}}));assert.equal(a.historyAvailable,false);
   await data(await request({body:{action:'rename',id:a.id,expectedRevision:1,name:'Preactivation'}}));
   await rejects(await request({query:{id:a.id,history:1}}),503,'COMPONENT_HISTORY_UNAVAILABLE');
   const file=await data(await request({query:{id:a.id,checkpoint:1}}));assert.equal(file.checkpoint.sourceRevision,2);
   if(historyStage==='unmarked'){
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM editor_component_revisions').get().n,0);
    // No backfill when the ready marker is finally applied. On next mutation,
    // preserve the actual current version and then the new one atomically.
    db.prepare('INSERT INTO d1_migrations(name) VALUES(?)').run(historyName);
    const empty=await data(await request({query:{id:a.id,history:1}}));assert.deepEqual(empty.items,[]);assert.equal(empty.historyStart,null);
    await data(await request({body:{action:'rename',id:a.id,expectedRevision:2,name:'After activation'}}));
    const list=await data(await request({query:{id:a.id,history:1}}));assert.deepEqual(list.items.map(v=>[v.revision,v.captureKind,v.name]),[[3,'change','After activation'],[2,'baseline','Preactivation']]);assert.equal(list.historyStart,2);
    await rejects(await request({body:{action:'history-preview',id:a.id,expectedRevision:3,sourceRevision:1}}),404,'COMPONENT_HISTORY_NOT_FOUND');
   }
 });
});

test('automatic component history captures each mutation, isolated same-name tenants, and restores server history as a new immutable version',async t=>{
 const {request,db,binding}=await fixture(t,{historyStage:'marked'});
 const a=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Közös',props:{text:'Első'}})}}));
 const b=await data(await request({siteId:'site-b',user:'bob',body:{action:'create',snapshot:snapshot('site-b',{name:'Közös',props:{text:'Másik'}})}}));
 assert.equal(a.historyAvailable,true);db.exec("INSERT INTO pages VALUES('a','site-a','local'),('b','site-b','local')");
 const pages=db.prepare('SELECT * FROM pages ORDER BY id').all(),otherBefore=db.prepare('SELECT * FROM editor_component_revisions WHERE site_id=?').all('site-b');
 const first=await data(await request({query:{id:a.id,history:1}}));assert.deepEqual(first.items.map(v=>[v.revision,v.captureKind,v.name]),[[1,'create','Közös']]);assert.equal(first.historyStart,1);assert.equal(first.remainingVersions,99);assert.equal(Object.hasOwn(first.items[0],'snapshot'),false);
 await rejects(await request({siteId:'site-b',user:'bob',query:{id:a.id,history:1}}),404,'COMPONENT_NOT_FOUND');
 await rejects(await request({query:{id:a.id,history:1,checkpoint:1}}),400,'INVALID_COMPONENT_QUERY');
 await data(await request({body:{action:'rename',id:a.id,expectedRevision:1,name:'Második'}}));
 await data(await request({body:{action:'update',id:a.id,expectedRevision:2,snapshot:snapshot('site-a',{name:'Harmadik',props:{text:'Új'}})}}));
 await data(await request({body:{action:'archive',id:a.id,expectedRevision:3}}));
 await rejects(await request({query:{id:a.id,history:1}}),404,'COMPONENT_NOT_FOUND');
 const archived=await data(await request({query:{id:a.id,archived:1,history:1}}));assert.equal(archived.items[0].captureKind,'archive');
 await data(await request({body:{action:'restore',id:a.id,expectedRevision:4}}));
 const list=await data(await request({query:{id:a.id,history:1}}));assert.deepEqual(list.items.map(v=>[v.revision,v.captureKind]),[[5,'restore'],[4,'archive'],[3,'change'],[2,'change'],[1,'create']]);
 const before=db.prepare('SELECT * FROM editor_component_revisions WHERE site_id=? ORDER BY revision').all('site-a'),auditCount=db.prepare('SELECT COUNT(*) n FROM audit_log').get().n;
 const body={action:'history-preview',id:a.id,expectedRevision:5,sourceRevision:1};
 await rejects(await request({siteId:'site-b',user:'bob',body:{...body,id:b.id,expectedRevision:1}}),400,'INVALID_COMPONENT_HISTORY_REVISION');
 await rejects(await request({siteId:'site-b',user:'both',body}),404,'COMPONENT_NOT_FOUND');
 await rejects(await request({body:{...body,expectedRevision:4}}),409,'COMPONENT_REVISION_CONFLICT');
 const preview=await data(await request({body}));assert.equal(preview.sourceName,'Közös');assert.equal(preview.comparison.contentChanged,true);assert.equal(preview.automaticPageChanges,0);assert.equal(preview.sourceRevision,1);
 assert.deepEqual(db.prepare('SELECT * FROM editor_component_revisions WHERE site_id=? ORDER BY revision').all('site-a'),before);assert.equal(db.prepare('SELECT COUNT(*) n FROM audit_log').get().n,auditCount);
 const restore={...body,action:'history-restore',previewToken:preview.previewToken};
 await rejects(await request({body:{...restore,sourceRevision:2}}),409,'COMPONENT_CHECKPOINT_PREVIEW_REQUIRED');
 await rejects(await request({user:'both',body:restore}),409,'COMPONENT_CHECKPOINT_PREVIEW_REQUIRED');
 binding.beforeBatch=()=>db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id='site-a' AND user_id='alice'").run();await rejects(await request({body:restore}),403,'SITE_ACCESS_DENIED');
 db.prepare("UPDATE site_memberships SET role='editor' WHERE site_id='site-a' AND user_id='alice'").run();
 binding.beforeBatch=()=>db.prepare("DELETE FROM d1_migrations WHERE name=?").run(historyName);await rejects(await request({body:restore}),503,'COMPONENT_HISTORY_UNAVAILABLE');
 db.prepare('INSERT INTO d1_migrations(name) VALUES(?)').run(historyName);
 assert.deepEqual(db.prepare('SELECT * FROM editor_component_revisions WHERE site_id=? ORDER BY revision').all('site-a'),before);assert.equal(db.prepare('SELECT COUNT(*) n FROM audit_log').get().n,auditCount);
 const restored=await data(await request({body:restore}));assert.equal(restored.id,a.id);assert.equal(restored.revision,6);assert.deepEqual(restored.snapshot,a.snapshot);assert.equal(restored.restoredFromRevision,1);
 const after=db.prepare('SELECT * FROM editor_component_revisions WHERE site_id=? ORDER BY revision').all('site-a');assert.deepEqual(after.slice(0,5),before);assert.equal(after[5].revision,6);assert.equal(after[5].snapshot_json,before[0].snapshot_json);
 assert.deepEqual(db.prepare('SELECT * FROM pages ORDER BY id').all(),pages);assert.deepEqual(db.prepare('SELECT * FROM editor_component_revisions WHERE site_id=?').all('site-b'),otherBefore);
 assert.equal(db.prepare('SELECT action FROM audit_log ORDER BY rowid DESC LIMIT 1').get().action,'editor-component.history-restore');
 await rejects(await request({body:restore}),409,'COMPONENT_REVISION_CONFLICT');
});

test('history snapshot immutability, exact row provenance, quota and dependency races hold in the same SQL transaction',async t=>{
 const {request,db,binding}=await fixture(t,{historyStage:'marked'});
 const a=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Media',type:'image',props:{assetId:mediaA,alt:'Kép'}})}}));
 const old=db.prepare('SELECT * FROM editor_component_revisions WHERE component_id=?').get(a.id);
 assert.throws(()=>db.prepare('UPDATE editor_component_revisions SET name=? WHERE component_id=?').run('forged',a.id),/COMPONENT_HISTORY_IMMUTABLE/);
 assert.throws(()=>db.prepare('DELETE FROM editor_component_revisions WHERE component_id=?').run(a.id),/COMPONENT_HISTORY_IMMUTABLE/);
 assert.throws(()=>db.prepare('INSERT OR REPLACE INTO editor_component_revisions SELECT * FROM editor_component_revisions WHERE component_id=?').run(a.id),/COMPONENT_HISTORY_INVALID/);
 assert.throws(()=>db.prepare('DELETE FROM editor_components WHERE id=?').run(a.id),/COMPONENT_HISTORY_IMMUTABLE/);
 assert.throws(()=>db.prepare("UPDATE editor_components SET site_id='site-b',revision=2 WHERE id=?").run(a.id),/COMPONENT_HISTORY_INVALID/);
 assert.throws(()=>db.prepare('UPDATE editor_components SET revision=3 WHERE id=?').run(a.id),/COMPONENT_HISTORY_INVALID/);
 await data(await request({body:{action:'update',id:a.id,expectedRevision:1,snapshot:snapshot()}}));
 const body={action:'history-preview',id:a.id,expectedRevision:2,sourceRevision:1};const preview=await data(await request({body}));assert.equal(preview.dependencyCounts.media,1);
 const restore={...body,action:'history-restore',previewToken:preview.previewToken};
 binding.beforeBatch=()=>db.prepare("UPDATE media SET archived_at='2026-12-08' WHERE id=?").run(mediaA);await rejects(await request({body:restore}),409,'COMPONENT_DEPENDENCY_UNAVAILABLE');
 db.prepare('UPDATE media SET archived_at=NULL WHERE id=?').run(mediaA);
 const session=await hashSessionToken('alice');binding.beforeBatch=()=>db.prepare("UPDATE sessions SET expires_at='2000-01-01' WHERE token_hash=?").run(session);await rejects(await request({body:restore}),401,'UNAUTHORIZED');db.prepare("UPDATE sessions SET expires_at='2999-01-01' WHERE token_hash=?").run(session);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM editor_component_revisions WHERE component_id=?').get(a.id).n,2);
 const fill=db.prepare('UPDATE editor_components SET revision=revision+1,updated_at=? WHERE id=?');for(let i=3;i<=100;i++)fill.run('2026-12-08T10:00:00Z',a.id);
 const state=db.prepare('SELECT * FROM editor_components WHERE id=?').get(a.id),audit=db.prepare('SELECT COUNT(*) n FROM audit_log').get().n;
 await rejects(await request({body:{action:'rename',id:a.id,expectedRevision:100,name:'Limit'}}),409,'COMPONENT_HISTORY_LIMIT');
 assert.deepEqual(db.prepare('SELECT * FROM editor_components WHERE id=?').get(a.id),state);assert.equal(db.prepare('SELECT COUNT(*) n FROM editor_component_revisions WHERE component_id=?').get(a.id).n,100);assert.equal(db.prepare('SELECT COUNT(*) n FROM audit_log').get().n,audit);assert.deepEqual(db.prepare('SELECT * FROM editor_component_revisions WHERE component_id=? AND revision=1').get(a.id),old);
});

test('fresh checkpoint read used by batch refresh fences dependency, revision and session changes at its final SELECT',async t=>{
 const {request,db,binding}=await fixture(t);
 const a=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{type:'image',name:'Shared title',props:{assetId:mediaA,alt:'A'}})}}));
 const b=await data(await request({siteId:'site-b',user:'bob',body:{action:'create',snapshot:snapshot('site-b',{type:'image',name:'Shared title',props:{assetId:mediaB,alt:'B'}})}}));
 const query={id:a.id,checkpoint:1},auditBefore=db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n;
 assert.equal((await data(await request({query}))).checkpoint.sourceRevision,1);
 await rejects(await request({siteId:'site-b',user:'bob',query}),404,'COMPONENT_NOT_FOUND');
 const race=fn=>binding.afterRead=sql=>{if(/SELECT id,mime_type FROM media WHERE site_id=\? AND archived_at IS NULL AND mime_type IN/.test(sql)){binding.afterRead=null;fn();}};
 race(()=>db.prepare("UPDATE media SET archived_at='2026-12-08' WHERE id=?").run(mediaA));
 await rejects(await request({query}),409,'COMPONENT_DEPENDENCY_UNAVAILABLE');
 assert.equal((await data(await request({siteId:'site-b',user:'bob',query:{id:b.id,checkpoint:1}}))).checkpoint.sourceRevision,1);
 db.prepare('UPDATE media SET archived_at=NULL WHERE id=?').run(mediaA);
 race(()=>db.prepare('UPDATE editor_components SET revision=revision+1 WHERE id=?').run(a.id));
 await rejects(await request({query}),409,'COMPONENT_REVISION_CONFLICT');
 assert.equal((await data(await request({query}))).checkpoint.sourceRevision,2);
 const initiating=await hashSessionToken('alice');race(()=>db.prepare("UPDATE sessions SET expires_at='2000-01-01' WHERE token_hash=?").run(initiating));
 await rejects(await request({query}),401,'UNAUTHORIZED');
 db.prepare("UPDATE sessions SET expires_at='2999-01-01' WHERE token_hash=?").run(initiating);
 race(()=>db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id='site-a' AND user_id='alice'").run());
 await rejects(await request({query}),403,'SITE_ACCESS_DENIED');
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n,auditBefore,'the read path never writes a registry/audit row');
});

test('recorded historical checkpoint export is read-only, scoped, exactly versioned and meets the final dependency/session fence',async t=>{
 const {request,db,binding}=await fixture(t,{historyStage:'marked'});
 const a=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Same name',type:'image',props:{assetId:mediaA,alt:'A old'}})}}));
 const b=await data(await request({siteId:'site-b',user:'bob',body:{action:'create',snapshot:snapshot('site-b',{name:'Same name',type:'image',props:{assetId:mediaB,alt:'B old'}})}}));
 await data(await request({body:{action:'update',id:a.id,expectedRevision:1,snapshot:snapshot('site-a',{name:'A new'})}}));
 await data(await request({siteId:'site-b',user:'bob',body:{action:'update',id:b.id,expectedRevision:1,snapshot:snapshot('site-b',{name:'B new'})}}));
 const query={id:a.id,checkpoint:1,sourceRevision:1,expectedRevision:2};
 const before=db.prepare('SELECT * FROM editor_component_revisions ORDER BY site_id,revision').all(),auditBefore=db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n;
 const exported=await data(await request({query}));
 assert.deepEqual(exported,{id:a.id,revision:2,checkpoint:{format:'sanci-editor-component-checkpoint',version:1,siteId:'site-a',componentId:a.id,sourceRevision:1,snapshot:a.snapshot}});
 const other=await data(await request({siteId:'site-b',user:'bob',query:{...query,id:b.id}}));
 assert.deepEqual(other.checkpoint.snapshot,b.snapshot);
 await rejects(await request({siteId:'site-b',user:'both',query}),404,'COMPONENT_NOT_FOUND');
 await rejects(await request({siteId:'site-a',user:'bob',query}),403,'SITE_ACCESS_DENIED');
 for(const bad of [{...query,sourceRevision:0},{...query,sourceRevision:'01'},{...query,sourceRevision:2},{...query,sourceRevision:undefined},{...query,checkpoint:undefined}]){
  const cleaned=Object.fromEntries(Object.entries(bad).filter(([,v])=>v!==undefined));
  await rejects(await request({query:cleaned}),400,'INVALID_COMPONENT_HISTORY_REVISION');
 }
 await rejects(await request({query:{...query,expectedRevision:3}}),409,'COMPONENT_REVISION_CONFLICT');
 const race=fn=>binding.afterRead=sql=>{if(/SELECT id,mime_type FROM media WHERE site_id=\? AND archived_at IS NULL AND mime_type IN/.test(sql)){binding.afterRead=null;fn();}};
 race(()=>db.prepare("UPDATE media SET archived_at='2026-12-08' WHERE id=?").run(mediaA));
 await rejects(await request({query}),409,'COMPONENT_DEPENDENCY_UNAVAILABLE');
 db.prepare('UPDATE media SET archived_at=NULL WHERE id=?').run(mediaA);
 const initiating=await hashSessionToken('alice');
 race(()=>db.prepare("UPDATE sessions SET expires_at='2000-01-01' WHERE token_hash=?").run(initiating));await rejects(await request({query}),401,'UNAUTHORIZED');
 db.prepare("UPDATE sessions SET expires_at='2999-01-01' WHERE token_hash=?").run(initiating);
 race(()=>db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id='site-a' AND user_id='alice'").run());await rejects(await request({query}),403,'SITE_ACCESS_DENIED');
 db.prepare("UPDATE site_memberships SET role='editor' WHERE site_id='site-a' AND user_id='alice'").run();
 assert.deepEqual(db.prepare('SELECT * FROM editor_component_revisions ORDER BY site_id,revision').all(),before);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n,auditBefore);
 race(()=>db.prepare("UPDATE editor_components SET revision=revision+1,updated_at='2026-12-08T10:00:00Z' WHERE id=?").run(a.id));await rejects(await request({query}),409,'COMPONENT_REVISION_CONFLICT');
 await data(await request({body:{action:'archive',id:a.id,expectedRevision:3}}));
 const archived=await data(await request({query:{...query,archived:1,expectedRevision:4}}));
 assert.deepEqual(archived.checkpoint.snapshot,a.snapshot);
});

// Scope the usage fixture to the same current page/revision metadata queried by
// the existing editor; no production schema or historical document reads added.
function usageFixture(db){
 db.exec(`ALTER TABLE pages ADD COLUMN title TEXT NOT NULL DEFAULT '';
  ALTER TABLE pages ADD COLUMN content_json TEXT NOT NULL DEFAULT '{}';
  ALTER TABLE pages ADD COLUMN published_content_json TEXT;
  ALTER TABLE pages ADD COLUMN archived_at TEXT;
  ALTER TABLE pages ADD COLUMN is_published INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE pages ADD COLUMN published_revision_id TEXT;
  CREATE TABLE editor_revisions(id TEXT PRIMARY KEY,page_id TEXT NOT NULL,version INTEGER NOT NULL,document_json TEXT NOT NULL,UNIQUE(page_id,version));`);
 return ({siteId='site-a',pageId,title=`Page ${pageId}`,draft,published=null,live=false,archived=false,draftVersion=3,publishedVersion=2})=>{
  const publishedId=published!==null?`pub-${pageId}`:null;
  db.prepare('INSERT INTO pages(id,site_id,slug,title,content_json,published_content_json,archived_at,is_published,published_revision_id) VALUES(?,?,?,?,?,?,?,?,?)').run(pageId,siteId,'same-slug',title,draft,published,archived?'2026-01-01T00:00:00Z':null,Number(live),publishedId);
  if(publishedId!==null)db.prepare('INSERT INTO editor_revisions VALUES(?,?,?,?)').run(publishedId,pageId,publishedVersion,published);
  if(draftVersion)db.prepare('INSERT INTO editor_revisions VALUES(?,?,?,?)').run(`draft-${pageId}`,pageId,draftVersion,draft);
 };
}
function usageDocument(siteId,pageId,pins=[],{nested=false,text='RAW_PRIVATE_PAGE_TEXT',badShape=false}={}){
 const page=createPage({id:pageId,name:`Page ${pageId}`,slug:'same-slug'});
 let outer=page.rootId;
 for(const [index,pin] of pins.entries()){
  const id=`pin-${index}`,childId=`body-${index}`;
  const component={version:1,kind:'pinned-instance',libraryId:pin.libraryId,siteId:pin.siteId??siteId,revision:pin.revision??1,baseline:'fp1:1:1111111111111111'};
  if(pin.modern){component.version=2;component.sourceMap={source:childId};}
  const node=createNode('custom',{id,name:`Saved pin ${index}`,parentId:outer,children:[childId],metadata:{contentVersion:1,detachedBlockVersion:1,blockKind:'selection'},component});
  const body=createNode('text',{id:childId,parentId:id,props:{text}});
  if(nested&&index<pins.length-1){body.type='container';body.children=[];}
  page.nodes[id]=node;page.nodes[childId]=body;page.nodes[outer].children.push(id);
  if(nested)outer=childId;
 }
 const copy=createNode('text',{id:'detached-copy',parentId:page.rootId,name:'Independent copy',props:{text:`Arbitrary metadata/text is not a pin: ${text}`}});page.nodes[copy.id]=copy;page.nodes[page.rootId].children.push(copy.id);
 if(badShape)page.nodes[page.rootId].children.push('nonexistent');
 const document=createDocument(page,{modern:true});document.siteId=siteId;return JSON.stringify(document);
}

test('site-wide usage scans saved reachable pins (draft/live/retained/archived), bounded keysets, no history/raw/other-tenant details or writes',async t=>{
 const {db,request}=await fixture(t);const insert=usageFixture(db);
 const master=await data(await request({body:{action:'create',snapshot:snapshot()}}));
 const other=await data(await request({user:'bob',siteId:'site-b',body:{action:'create',snapshot:snapshot('site-b')}}));
 const usage={id:master.id,usage:'1',expectedRevision:1};
 const pin={libraryId:master.id};
 insert({siteId:'site-b',pageId:'a00-foreign',title:'OTHER TENANT SECRET',draft:usageDocument('site-b','a00-foreign',[{...pin,siteId:'site-a'}])});
 insert({siteId:'site-b',pageId:'z99-foreign',title:'SECOND TENANT SECRET',draft:usageDocument('site-b','z99-foreign',[{libraryId:other.id}])});
 insert({pageId:'a01',draft:usageDocument('site-a','a01',[pin,{...pin,revision:2,modern:true}],{nested:true}),published:usageDocument('site-a','a01',[{...pin,revision:1}]),live:true});
 insert({pageId:'a02',draft:usageDocument('site-a','a02',[],{text:master.id}),published:usageDocument('site-a','a02',[pin])});
 insert({pageId:'a03',draft:usageDocument('site-a','a03',[pin]),published:usageDocument('site-a','a03',[pin]),archived:true});
 insert({pageId:'a04',draft:usageDocument('site-a','a04',[pin,{libraryId:other.id,siteId:'site-b'}])});
 insert({pageId:'a05',draft:'{"malformed":true}'});
 insert({pageId:'a06',draft:usageDocument('site-b','a06',[pin])});
 insert({pageId:'a07',draft:usageDocument('site-a','a07',[pin],{badShape:true})});
 insert({pageId:'a08',draft:usageDocument('site-a','a08',[],{text:'ő'.repeat(100000)})});
 insert({pageId:'a09',draft:usageDocument('site-a','a09',[{...pin,revision:3}])});
 insert({pageId:'a10',draft:usageDocument('site-a','a10',[],{text:master.id})});
 insert({pageId:'a11',draft:usageDocument('site-a','a11',[]),live:true});
 db.prepare('INSERT INTO editor_revisions VALUES(?,?,?,?)').run('history-only','a10',1,usageDocument('site-a','a10',[pin]));
 const before=db.prepare('SELECT total_changes() n').get().n;
 const first=await data(await request({query:usage}));
 assert.equal(first.scannedPages,8);assert.equal(first.nextAfterPageId,'a08');assert.equal(first.incompleteSnapshots,5);
 assert.deepEqual(first.items.map(page=>page.pageId),['a01','a02','a03','a04','a05','a06','a07','a08']);
 assert.deepEqual(first.items[0].draft,{complete:true,items:[{nodeId:'pin-0',name:'Saved pin 0',revision:1,nested:false},{nodeId:'pin-1',name:'Saved pin 1',revision:2,nested:true}]});
 assert.equal(first.items[0].publishedState,'live');assert.equal(first.items[0].draftVersion,3);assert.equal(first.items[0].publishedVersion,2);
 assert.equal(first.items[1].publishedState,'retained');assert.equal(first.items[1].draft.items.length,0);assert.equal(first.items[1].published.items.length,1);
 assert.equal(first.items[2].archived,true);assert.equal(first.items[2].publishedState,'retained');
 for(const page of first.items.slice(3))assert.deepEqual(page.draft,{complete:false,items:[]});
 assert.doesNotMatch(JSON.stringify(first),/RAW_PRIVATE_PAGE_TEXT|OTHER TENANT SECRET|SECOND TENANT SECRET|a00-foreign|z99-foreign|sourceMap|baseline|clipboard/);
 const second=await data(await request({query:{...usage,usageAfter:first.nextAfterPageId}}));
 assert.equal(second.scannedPages,3);assert.equal(second.nextAfterPageId,null);assert.equal(second.incompleteSnapshots,1);
 assert.deepEqual(second.items.map(page=>page.pageId),['a09','a11']);assert.equal(second.items[0].draft.items[0].revision,3);assert.deepEqual(second.items[1].published,{complete:false,items:[]});
 assert.equal(db.prepare('SELECT total_changes() n').get().n,before,'usage/validation are read-only');
 await rejects(await request({query:{...usage,usageAfter:'a00-foreign'}}),409,'COMPONENT_USAGE_CURSOR_CHANGED');
 await rejects(await request({user:'bob',siteId:'site-b',query:usage}),404,'COMPONENT_NOT_FOUND');
 await rejects(await request({user:'alice',siteId:'site-b',query:usage}),403,'SITE_ACCESS_DENIED');
 await rejects(await request({query:{...usage,expectedOwnerId:'bob'}}),409,'COMPONENT_OWNER_CHANGED');
 await rejects(await request({query:{...usage,expectedSiteId:'site-b'}}),409,'COMPONENT_SITE_CHANGED');
 await rejects(await request({query:{...usage,expectedRevision:null}}),400,'INVALID_COMPONENT_QUERY');
 await rejects(await request({query:{...usage,checkpoint:1}}),400,'INVALID_COMPONENT_QUERY');
 await rejects(await request({query:{...usage,history:1}}),400,'INVALID_COMPONENT_QUERY');
 await rejects(await request({query:{...usage,usageAfter:'../a01'}}),400,'INVALID_COMPONENT_QUERY');
 const archived=await data(await request({body:{action:'archive',id:master.id,expectedRevision:1}}));
 await rejects(await request({query:usage}),404,'COMPONENT_NOT_FOUND');
 await rejects(await request({query:{...usage,archived:1}}),409,'COMPONENT_REVISION_CONFLICT');
 const archiveReport=await data(await request({query:{...usage,archived:1,expectedRevision:archived.revision}}));assert.equal(archiveReport.archived,true);assert.equal(archiveReport.items[0].draft.items.length,2);
});

test('usage final fences discard all private scan results when initiating session, role, master or cursor changes',async t=>{
 const {db,binding,request}=await fixture(t);const insert=usageFixture(db);
 const master=await data(await request({body:{action:'create',snapshot:snapshot()}}));
 for(const pageId of ['a','b','c'])insert({pageId,draft:usageDocument('site-a',pageId,[{libraryId:master.id}])});
 const usage={id:master.id,usage:'1',expectedRevision:master.revision};
 const readRace=fn=>binding.afterRead=sql=>{if(sql.includes('FROM pages p WHERE p.site_id=')){binding.afterRead=null;fn();}};
 const token=await hashSessionToken('alice');
 readRace(()=>db.prepare('DELETE FROM sessions WHERE token_hash=?').run(token));
 const revoked=await rejects(await request({query:usage}),401,'UNAUTHORIZED');assert.doesNotMatch(JSON.stringify(revoked),/Saved pin|pageId/);
 db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(token,'alice','2999-01-01T00:00:00Z');
 readRace(()=>db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-a' AND user_id='alice'"));
 await rejects(await request({query:usage}),403,'SITE_ACCESS_DENIED');
 db.exec("UPDATE site_memberships SET role='editor' WHERE site_id='site-a' AND user_id='alice'");
 readRace(()=>db.prepare('DELETE FROM pages WHERE id=?').run('a'));
 await rejects(await request({query:{...usage,usageAfter:'a'}}),409,'COMPONENT_USAGE_CURSOR_CHANGED');
 readRace(()=>db.prepare('UPDATE editor_components SET revision=revision+1 WHERE id=?').run(master.id));
 await rejects(await request({query:usage}),409,'COMPONENT_REVISION_CONFLICT');
 assert.equal(binding.afterRead,null);
 const current=await data(await request({query:{...usage,expectedRevision:master.revision+1}}));assert.equal(current.scannedPages,2);
});

test('usage scan binds tenant cookie to the initiating verified host even for a two-site editor',async t=>{
 const {db,env,binding,request}=await fixture(t);const insert=usageFixture(db);
 Object.assign(env,{SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'a.creator.test':'site-a','b.creator.test':'site-b'})});
 const token=generateTenantSessionToken(),origin='https://a.creator.test',ctx={token,origin,user:'both'};
 const hash=await hashTenantSessionToken(token,'site-a',new Request(origin));db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash,'both','2999-01-01');
 const master=await data(await request({...ctx,body:{action:'create',snapshot:snapshot()}}));
 insert({pageId:'a01',draft:usageDocument('site-a','a01',[{libraryId:master.id}])});
 const query={id:master.id,usage:'1',expectedRevision:1};
 assert.equal((await data(await request({...ctx,query}))).items[0].pageId,'a01');
 await rejects(await request({...ctx,siteId:'site-b',origin:'https://b.creator.test',query}),401,'UNAUTHORIZED');
 binding.afterRead=sql=>{if(sql.includes('FROM pages p WHERE p.site_id=')){binding.afterRead=null;db.exec("UPDATE site_domains SET site_id='site-b' WHERE hostname='a.creator.test'");}};
 const denied=await rejects(await request({...ctx,query}),403,'SITE_ACCESS_DENIED');assert.doesNotMatch(JSON.stringify(denied),/Saved pin|pageId/);
});

test('usage UI validates scoped bounded result shapes and drops unrecognized node/page payloads',async t=>{
 const {validateComponentUsageResponse}=await import('../public/editor-v2/ui/component-usage.js');
 const target={ownerId:'alice',siteId:'site-a',componentId:'11111111-1111-4111-8111-111111111111',componentRevision:2,archived:false};
 const pin={nodeId:'pin',name:'Saved pin',revision:1,nested:false,privateBlob:'secret'};
 const item={pageId:'p1',slug:'same-slug',title:'A page',archived:false,draftVersion:3,publishedVersion:2,publishedState:'live',draft:{complete:true,items:[pin]},published:{complete:true,items:[]},rawPage:{text:'secret'}};
 const response={id:target.componentId,siteId:target.siteId,currentRevision:target.componentRevision,archived:false,scannedPages:8,incompleteSnapshots:0,items:[item],nextAfterPageId:'p8'};
 assert.doesNotMatch(JSON.stringify(validateComponentUsageResponse(response,target)),/secret|rawPage|privateBlob/);
 for(const transform of [r=>r.siteId='site-b',r=>r.currentRevision=3,r=>r.archived=true,r=>r.scannedPages=9,r=>r.nextAfterPageId='p0',r=>r.items.push(r.items[0]),r=>r.items[0].draft.items.push(r.items[0].draft.items[0]),r=>r.items[0].draft.complete=false,r=>r.incompleteSnapshots=1,r=>r.items[0].draft.items[0].name='\0secret']){
  const invalid=structuredClone(response);transform(invalid);assert.throws(()=>validateComponentUsageResponse(invalid,target),/INVALID_RESPONSE/);
 }
 assert.throws(()=>validateComponentUsageResponse(response,target,'p1'),/INVALID_RESPONSE/,'cursor cannot repeat a page');
});

test('historical component usage scans only retained, same-site recorded revisions with bounded compound cursor and no writes',async t=>{
 const {db,request}=await fixture(t);const insert=usageFixture(db);
 const master=await data(await request({body:{action:'create',snapshot:snapshot()}}));
 const other=await data(await request({user:'bob',siteId:'site-b',body:{action:'create',snapshot:snapshot('site-b')}}));
 const pin={libraryId:master.id},usage={id:master.id,usage:'history',expectedRevision:master.revision};
 const put=(pageId,version,document)=>db.prepare('INSERT INTO editor_revisions VALUES(?,?,?,?)').run(`revision-${pageId}-${version}`,pageId,version,document);
 for(const row of [{pageId:'a01'},{pageId:'a02',archived:true},{pageId:'a03'},{pageId:'a00-foreign',siteId:'site-b',title:'OTHER TENANT SECRET'},{pageId:'z99-foreign',siteId:'site-b',title:'SECOND TENANT SECRET'}])insert({...row,draft:usageDocument(row.siteId??'site-a',row.pageId,row.pageId==='a03'?[pin]:[]),draftVersion:0});
 put('a00-foreign',1,usageDocument('site-b','a00-foreign',[{...pin,siteId:'site-a'}]));
 put('z99-foreign',1,usageDocument('site-b','z99-foreign',[{libraryId:other.id}]));
 put('a01',1,usageDocument('site-a','a01',[pin]));
 put('a01',2,usageDocument('site-a','a01',[],{text:master.id}));
 put('a01',3,usageDocument('site-a','a01',[pin,{...pin,revision:2,modern:true}],{nested:true}));
 put('a01',4,'{"malformed":true}');
 put('a01',5,usageDocument('site-b','a01',[pin]));
 put('a01',6,usageDocument('site-a','a01',[],{text:'ő'.repeat(100000)}));
 put('a01',7,usageDocument('site-a','a01',[{libraryId:other.id}]));
 put('a01',8,usageDocument('site-a','a01',[]));
 put('a01',9,usageDocument('site-a','a01',[{...pin,revision:3}]));
 put('a01',10,usageDocument('site-a','a01',[pin,{libraryId:other.id,siteId:'site-b'}]));
 put('a02',1,usageDocument('site-a','a02',[pin]));
 const before=db.prepare('SELECT total_changes() n').get().n;
 const first=await data(await request({query:usage}));
 assert.equal(first.mode,'history');assert.equal(first.scannedRevisions,8);assert.equal(first.incompleteSnapshots,3);assert.deepEqual(first.nextAfter,{pageId:'a01',version:8});
 assert.deepEqual(first.items.map(r=>[r.pageId,r.version]),[['a01',1],['a01',3],['a01',4],['a01',5],['a01',6]]);
 assert.equal(first.items[1].snapshot.items.length,2);assert.equal(first.items[1].snapshot.items[1].nested,true);assert.equal(first.items[1].snapshot.items[1].revision,2);
 for(const row of first.items.slice(2))assert.deepEqual(row.snapshot,{complete:false,items:[]});
 assert.doesNotMatch(JSON.stringify(first),/RAW_PRIVATE_PAGE_TEXT|OTHER TENANT SECRET|SECOND TENANT SECRET|a00-foreign|z99-foreign|sourceMap|baseline|clipboard|documentJson|revisionId|draftVersion|publishedState/);
 const second=await data(await request({query:{...usage,usageAfter:first.nextAfter.pageId,usageAfterRevision:first.nextAfter.version}}));
 assert.deepEqual(second.items.map(r=>[r.pageId,r.version,r.archived]),[['a01',9,false],['a01',10,false],['a02',1,true]]);assert.equal(second.scannedRevisions,3);assert.equal(second.incompleteSnapshots,1);assert.equal(second.nextAfter,null);
 assert.equal(second.items[0].snapshot.items[0].revision,3);assert.equal(second.items[1].snapshot.complete,false);
 const foreignUsage={id:other.id,usage:'history',expectedRevision:other.revision};
 const otherReport=await data(await request({user:'bob',siteId:'site-b',query:foreignUsage}));assert.deepEqual(otherReport.items.map(r=>[r.pageId,r.snapshot.complete]),[['a00-foreign',false],['z99-foreign',true]]);assert.ok(otherReport.items.every(r=>!['a01','a02','a03'].includes(r.pageId)),'the site-b report must not include site-a page ids');assert.doesNotMatch(JSON.stringify(otherReport),/RAW_PRIVATE_PAGE_TEXT/);
 await rejects(await request({user:'bob',siteId:'site-b',query:{...foreignUsage,usageAfter:'a01',usageAfterRevision:8}}),409,'COMPONENT_USAGE_CURSOR_CHANGED');
 assert.equal(db.prepare('SELECT total_changes() n').get().n,before);
 // The current report omits historical-only usage and includes a current
 // draft with no recorded revision; the new report does the opposite.
 const current=await data(await request({query:{...usage,usage:'1'}}));assert.deepEqual(current.items.map(r=>r.pageId),['a03']);
 await rejects(await request({query:{...usage,usageAfter:'a00-foreign',usageAfterRevision:1}}),409,'COMPONENT_USAGE_CURSOR_CHANGED');
 await rejects(await request({query:{...usage,usageAfter:'a01',usageAfterRevision:99}}),409,'COMPONENT_USAGE_CURSOR_CHANGED');
 for(const query of [{usageAfter:'a01'},{usageAfterRevision:1},{usageAfter:'a01',usageAfterRevision:0},{usageAfter:'a01',usageAfterRevision:'1.0'},{usageAfter:'a01',usageAfterRevision:2147483648},{usage:'1',usageAfter:'a01',usageAfterRevision:1},{checkpoint:1},{history:1},{sourceRevision:1},{expectedRevision:null}])await rejects(await request({query:{...usage,...query}}),400,'INVALID_COMPONENT_QUERY');
 await rejects(await request({query:{...usage,expectedRevision:2}}),409,'COMPONENT_REVISION_CONFLICT');
 await rejects(await request({query:{...usage,expectedOwnerId:'bob'}}),409,'COMPONENT_OWNER_CHANGED');
 await rejects(await request({query:{...usage,expectedSiteId:'site-b'}}),409,'COMPONENT_SITE_CHANGED');
 await rejects(await request({user:'bob',siteId:'site-b',query:usage}),404,'COMPONENT_NOT_FOUND');
 await rejects(await request({user:'alice',siteId:'site-b',query:usage}),403,'SITE_ACCESS_DENIED');
 const archived=await data(await request({body:{action:'archive',id:master.id,expectedRevision:1}}));
 await rejects(await request({query:usage}),404,'COMPONENT_NOT_FOUND');
 const archivedReport=await data(await request({query:{...usage,archived:1,expectedRevision:archived.revision}}));assert.equal(archivedReport.archived,true);assert.equal(archivedReport.items[0].version,1);
});

test('historical component usage fails closed on in-flight session/role/master/cursor/revision scope changes',async t=>{
 const {db,binding,request}=await fixture(t);const insert=usageFixture(db);
 const master=await data(await request({body:{action:'create',snapshot:snapshot()}}));
 for(const pageId of ['a','b','c'])insert({pageId,draft:usageDocument('site-a',pageId,[{libraryId:master.id}])});
 const usage={id:master.id,usage:'history',expectedRevision:master.revision};
 const readRace=fn=>binding.afterRead=sql=>{if(sql.includes('WITH usage_pages AS MATERIALIZED')){binding.afterRead=null;fn();}};
 const token=await hashSessionToken('alice');
 readRace(()=>db.prepare('DELETE FROM sessions WHERE token_hash=?').run(token));const revoked=await rejects(await request({query:usage}),401,'UNAUTHORIZED');assert.doesNotMatch(JSON.stringify(revoked),/Saved pin|pageId/);
 db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(token,'alice','2999-01-01T00:00:00Z');
 readRace(()=>db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-a' AND user_id='alice'"));await rejects(await request({query:usage}),403,'SITE_ACCESS_DENIED');
 db.exec("UPDATE site_memberships SET role='editor' WHERE site_id='site-a' AND user_id='alice'");
 readRace(()=>db.exec("UPDATE pages SET site_id='site-b' WHERE id='b'"));await rejects(await request({query:usage}),409,'COMPONENT_USAGE_CURSOR_CHANGED');
 db.exec("UPDATE pages SET site_id='site-a' WHERE id='b'");
 readRace(()=>db.prepare('DELETE FROM editor_revisions WHERE page_id=?').run('a'));await rejects(await request({query:{...usage,usageAfter:'a',usageAfterRevision:3}}),409,'COMPONENT_USAGE_CURSOR_CHANGED');
 readRace(()=>db.prepare("UPDATE editor_components SET component_json=component_json || ' ' WHERE id=?").run(master.id));await rejects(await request({query:usage}),409,'COMPONENT_REVISION_CONFLICT');
 db.prepare('UPDATE editor_components SET component_json=trim(component_json) WHERE id=?').run(master.id);
 readRace(()=>db.prepare('UPDATE editor_components SET revision=revision+1 WHERE id=?').run(master.id));await rejects(await request({query:usage}),409,'COMPONENT_REVISION_CONFLICT');
 assert.equal(binding.afterRead,null);
 const current=await data(await request({query:{...usage,expectedRevision:master.revision+1}}));assert.equal(current.scannedRevisions,2);
});

test('historical component usage rechecks exact verified host and rejects copied tenant cookie',async t=>{
 const {db,env,binding,request}=await fixture(t);const insert=usageFixture(db);
 Object.assign(env,{SITE_TENANT_ADMIN_ENABLED:'enabled',SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'a.creator.test':'site-a','b.creator.test':'site-b'})});
 const token=generateTenantSessionToken(),origin='https://a.creator.test',ctx={token,origin,user:'both'};
 const hash=await hashTenantSessionToken(token,'site-a',new Request(origin));db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash,'both','2999-01-01');
 const master=await data(await request({...ctx,body:{action:'create',snapshot:snapshot()}}));insert({pageId:'a01',draft:usageDocument('site-a','a01',[{libraryId:master.id}])});
 const query={id:master.id,usage:'history',expectedRevision:1};assert.equal((await data(await request({...ctx,query}))).items[0].pageId,'a01');
 await rejects(await request({...ctx,siteId:'site-b',origin:'https://b.creator.test',query}),401,'UNAUTHORIZED');
 binding.afterRead=sql=>{if(sql.includes('WITH usage_pages AS MATERIALIZED')){binding.afterRead=null;db.exec("UPDATE site_domains SET site_id='site-b' WHERE hostname='a.creator.test'");}};
 const denied=await rejects(await request({...ctx,query}),403,'SITE_ACCESS_DENIED');assert.doesNotMatch(JSON.stringify(denied),/Saved pin|pageId/);
});

test('historical usage UI enforces bounded scoped ordered revision keys, accurate counts and no raw payload',async t=>{
 const {validateComponentHistoricalUsageResponse,validateComponentUsageResponse}=await import('../public/editor-v2/ui/component-usage.js');
 const target={ownerId:'alice',siteId:'site-a',componentId:'11111111-1111-4111-8111-111111111111',componentRevision:2,archived:false};
 const pin={nodeId:'pin',name:'Saved pin',revision:1,nested:false,privateBlob:'secret'};
 const item={pageId:'p1',version:1,slug:'same-slug',title:'A page',archived:false,snapshot:{complete:true,items:[pin]},rawPage:{text:'secret'}};
 const response={id:target.componentId,siteId:target.siteId,currentRevision:target.componentRevision,archived:false,mode:'history',scannedRevisions:8,incompleteSnapshots:1,items:[item,{...item,version:2,snapshot:{complete:false,items:[]}}],nextAfter:{pageId:'p1',version:8}};
 const clean=validateComponentHistoricalUsageResponse(response,target);assert.doesNotMatch(JSON.stringify(clean),/secret|rawPage|privateBlob/);assert.deepEqual(clean.nextAfter,{pageId:'p1',version:8});assert.throws(()=>validateComponentUsageResponse(response,target),/INVALID_RESPONSE/);
 const corrupt=[r=>r.siteId='site-b',r=>r.currentRevision=3,r=>r.archived=true,r=>r.mode='current',r=>r.scannedRevisions=9,r=>r.nextAfter.version=1,r=>r.items[1].version=1,r=>r.items[0].snapshot.items.push(r.items[0].snapshot.items[0]),r=>r.items[0].snapshot.complete=false,r=>r.incompleteSnapshots=0,r=>r.items[0].snapshot.items[0].name='\0secret'];
 for(const transform of corrupt){const invalid=structuredClone(response);transform(invalid);assert.throws(()=>validateComponentHistoricalUsageResponse(invalid,target),/INVALID_RESPONSE/);}
 assert.throws(()=>validateComponentHistoricalUsageResponse(response,target,{pageId:'p1',version:1}),/INVALID_RESPONSE/);
});

test('portable component exchange is read-only at source, scoped to the destination grant and independently fenced at read/write',async t=>{
 const {db,binding,request}=await fixture(t,{historyStage:'marked'});
 db.exec("INSERT INTO pages VALUES('source-page','site-a','source'),('destination-page','site-b','destination')");
 const created=await data(await request({body:{action:'create',snapshot:snapshot()}}));
 const sourceBefore=db.prepare('SELECT * FROM editor_components WHERE id=?').get(created.id),pagesBefore=db.prepare('SELECT * FROM pages ORDER BY id').all(),auditBefore=db.prepare('SELECT * FROM audit_log').all();
 const query={id:created.id,portable:'1',expectedRevision:1};
 await rejects(await request({query:{...query,expectedRevision:2}}),409,'COMPONENT_REVISION_CONFLICT');
 await rejects(await request({query:{...query,expectedRevision:null}}),400,'INVALID_COMPONENT_QUERY');
 await rejects(await request({query:{...query,checkpoint:'1'}}),400,'INVALID_COMPONENT_QUERY');
 await rejects(await request({query:{...query,archived:'1'}}),400,'INVALID_COMPONENT_QUERY');
 await rejects(await request({siteId:'site-b',user:'bob',query}),404,'COMPONENT_NOT_FOUND');
 await rejects(await request({siteId:'site-a',user:'bob',query}),403,'SITE_ACCESS_DENIED');
 const exported=await data(await request({query}));const manifest=exported.manifest;
 assert.equal(exported.id,created.id);assert.equal(exported.revision,1);assert.equal(manifest.snapshot.clipboard.siteId,'*');
 const raw=JSON.stringify(manifest);assert.equal(raw.includes('site-a'),false);assert.equal(raw.includes(created.id),false);assert.equal(raw.includes(created.snapshot.clipboard.rootIds[0]),false);
 assert.deepEqual(db.prepare('SELECT * FROM editor_components WHERE id=?').get(created.id),sourceBefore);
 assert.deepEqual(db.prepare('SELECT * FROM audit_log').all(),auditBefore,'GET must be read only');
 const revoke=()=>db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-a' AND user_id='alice'");
 const restoreSource=()=>db.exec("UPDATE site_memberships SET role='editor' WHERE site_id='site-a' AND user_id='alice'");
 binding.afterRead=sql=>{if(/FROM editor_components WHERE site_id=\? AND id=\?/.test(sql)){binding.afterRead=null;revoke();}};
 await rejects(await request({query}),403,'SITE_ACCESS_DENIED');restoreSource();
 const sourceSession=await hashSessionToken('alice');binding.afterRead=sql=>{if(/FROM editor_components WHERE site_id=\? AND id=\?/.test(sql)){binding.afterRead=null;db.prepare("UPDATE sessions SET expires_at='2000-01-01' WHERE token_hash=?").run(sourceSession)}};
 await rejects(await request({query}),401,'UNAUTHORIZED');db.prepare("UPDATE sessions SET expires_at='2999-01-01' WHERE token_hash=?").run(sourceSession);
 const destination={siteId:'site-b',user:'bob'},body={action:'portable-import',manifest};
 await rejects(await request({siteId:'site-b',user:'alice',body}),403,'SITE_ACCESS_DENIED');
 await rejects(await request({...destination,body:{action:'create',snapshot:manifest.snapshot}}),400,'INVALID_COMPONENT_SNAPSHOT');
 const forged=structuredClone(manifest);rootNode(forged.snapshot).style.background='https://invalid.example/a.png';
 await rejects(await request({...destination,body:{action:'portable-import',manifest:forged}}),400,'INVALID_PORTABLE_COMPONENT');
 await rejects(await request({...destination,body:{...body,id:created.id}}),400,'INVALID_COMPONENT_ACTION');
 binding.beforeBatch=()=>db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-b' AND user_id='bob'");
 await rejects(await request({...destination,body}),403,'SITE_ACCESS_DENIED');db.exec("UPDATE site_memberships SET role='editor' WHERE site_id='site-b' AND user_id='bob'");
 const destSession=await hashSessionToken('bob');binding.beforeBatch=()=>db.prepare("UPDATE sessions SET expires_at='2000-01-01' WHERE token_hash=?").run(destSession);
 await rejects(await request({...destination,body}),401,'UNAUTHORIZED');db.prepare("UPDATE sessions SET expires_at='2999-01-01' WHERE token_hash=?").run(destSession);
 assert.deepEqual(db.prepare('SELECT * FROM audit_log').all(),auditBefore);assert.deepEqual(await data(await request(destination)),{items:[]});
 const imported=await data(await request({...destination,body}));assert.notEqual(imported.id,created.id);assert.equal(imported.revision,1);assert.equal(imported.snapshot.clipboard.siteId,'site-b');
 assert.notEqual(imported.snapshot.clipboard.rootIds[0],created.snapshot.clipboard.rootIds[0]);assert.notEqual(imported.snapshot.clipboard.rootIds[0],manifest.snapshot.clipboard.rootIds[0]);assert.deepEqual(rootNode(imported.snapshot).props,rootNode(created.snapshot).props);
 assert.deepEqual(db.prepare('SELECT * FROM editor_components WHERE id=?').get(created.id),sourceBefore);assert.deepEqual(db.prepare('SELECT * FROM pages ORDER BY id').all(),pagesBefore);
 assert.deepEqual(db.prepare('SELECT action,metadata_json FROM audit_log WHERE entity_id=?').all(imported.id).map(r=>[r.action,JSON.parse(r.metadata_json)]),[['editor-component.portable-import',{siteId:'site-b',revision:1}]]);
 const history=await data(await request({...destination,query:{id:imported.id,history:'1'}}));assert.equal(history.items[0].revision,1);
 const dependent=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{type:'image',props:{assetId:mediaA,alt:'Owned asset'}})}}));
 await rejects(await request({query:{id:dependent.id,portable:'1',expectedRevision:1}}),400,'INVALID_PORTABLE_COMPONENT');
 const racing=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Racing component'})}}));
 binding.afterRead=sql=>{if(/FROM editor_components WHERE site_id=\? AND id=\?/.test(sql)){binding.afterRead=null;db.prepare('UPDATE editor_components SET revision=revision+1 WHERE id=?').run(racing.id)}};
 await rejects(await request({query:{...query,id:racing.id}}),409,'COMPONENT_REVISION_CONFLICT');
 await data(await request({body:{action:'archive',id:created.id,expectedRevision:1}}));
 await rejects(await request({query}),404,'COMPONENT_NOT_FOUND');
});

test("component creation and portable import acknowledge a verified insert when D1 reports auxiliary changes",async t=>{
 const {db,binding,request}=await fixture(t,{historyStage:"marked"});
 const original=binding.batch.bind(binding);
 binding.batch=async statements=>{const result=await original(statements);if(result[0]?.meta?.changes===1)result[0].meta.changes=2;return result;};
 const created=await data(await request({body:{action:"create",snapshot:snapshot()}}));
 assert.equal(created.revision,1);
 const {manifest}=await data(await request({query:{id:created.id,portable:"1",expectedRevision:1}}));
 const imported=await data(await request({siteId:"site-b",user:"bob",body:{action:"portable-import",manifest}}));
 assert.notEqual(imported.id,created.id);
 for(const siteId of ["site-a","site-b"])assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_components WHERE site_id=?").get(siteId).n,1);
});

test('local explicitly enabled authored scope V2 component store, checkpoint and site isolation',async t=>{
 const mode=process.env.YOUFREELY_LOCAL_AUTHORED_FIXTURE;if(!['1','freeze'].includes(mode))return t.skip('isolated fixture only, production remains OFF');const {AUTHORED_BREAKPOINTS_READY,AUTHORED_BREAKPOINTS_READ_READY}=await import('../src/core/authored-breakpoint-security.ts');assert.equal(AUTHORED_BREAKPOINTS_READY,mode==='1');assert.equal(AUTHORED_BREAKPOINTS_READ_READY,true);const {authoredBreakpointId,DEFAULT_AUTHORED_BREAKPOINTS}=await import('../public/editor-v2/core/authored-breakpoint-registry.js');const {request,db}=await fixture(t,{historyStage:'marked'}),custom=authoredBreakpointId('81000000-0000-4000-8000-000000000001'),page=createPage({id:'scope-component',name:'Page'});page.settings.authoredBreakpoints={version:1,scopes:[...DEFAULT_AUTHORED_BREAKPOINTS.scopes.map(item=>({...item})),{id:custom,label:'Small',maxWidth:480}]};const node=createNode('heading',{id:'head-one',parentId:page.rootId,props:{text:'Master',level:2},responsive:{desktop:{},tablet:{},mobile:{},[custom]:{color:'#abcdef'}}});page.nodes[node.id]=node;page.nodes[page.rootId].children=[node.id];const document=createDocument(page);document.siteId='site-a';const snap=captureEditorBlock(document,node.id);if(mode==='freeze'){db.exec(readFileSync(new URL('../scripts/pending/0143_editor_component_authored_breakpoint_history.sql',import.meta.url),'utf8'));db.prepare("INSERT INTO d1_migrations(name) VALUES('0143_editor_component_authored_breakpoint_history.sql')").run();const id='81100000-0000-4000-8000-000000000001';db.prepare("INSERT INTO editor_components(id,name,component_json,created_by,site_id,revision,updated_at,archived_at) VALUES(?,?,?,'alice','site-a',1,?,NULL)").run(id,snap.name,JSON.stringify(validateStoredLibrarySnapshot(snap,'site-a',true)),'2026-12-29T12:00:00Z');const before=db.prepare("SELECT component_json,revision,archived_at FROM editor_components WHERE id=?").get(id);assert.equal((await data(await request({query:{id}}))).snapshot.version,2);await rejects(await request({body:{action:'create',snapshot:snap}}),400,'INVALID_COMPONENT_SNAPSHOT');await rejects(await request({body:{action:'update',id,expectedRevision:1,snapshot:snapshot()}}),503,'COMPONENT_HISTORY_UNAVAILABLE');await rejects(await request({body:{action:'archive',id,expectedRevision:1}}),503,'COMPONENT_HISTORY_UNAVAILABLE');await rejects(await request({siteId:'site-b',user:'bob',query:{id}}),404,'COMPONENT_NOT_FOUND');assert.deepEqual(db.prepare("SELECT component_json,revision,archived_at FROM editor_components WHERE id=?").get(id),before);assert.equal(db.prepare("SELECT COUNT(*) n FROM editor_component_revisions WHERE component_id=?").get(id).n,1);return;}await rejects(await request({body:{action:'create',snapshot:snap}}),503,'COMPONENT_HISTORY_UNAVAILABLE');assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_components WHERE site_id='site-a'").get().n,0);db.exec(readFileSync(new URL('../scripts/pending/0143_editor_component_authored_breakpoint_history.sql',import.meta.url),'utf8'));db.prepare("INSERT INTO d1_migrations(name) VALUES('0143_editor_component_authored_breakpoint_history.sql')").run();const created=await data(await request({body:{action:'create',snapshot:snap}}));assert.equal(created.snapshot.version,2);assert.equal(rootNode(created.snapshot).responsive[custom].color,'#abcdef');assert.equal(created.snapshot.clipboard.pageId,'library-snapshot');await rejects(await request({siteId:'site-b',user:'bob',query:{id:created.id}}),404,'COMPONENT_NOT_FOUND');const checkpoint=(await data(await request({query:{id:created.id,checkpoint:1}}))).checkpoint;assert.equal(checkpoint.version,2);assert.deepEqual(checkpoint.snapshot,created.snapshot);const renamed=await data(await request({body:{action:'rename',id:created.id,expectedRevision:1,name:'Renamed V2'}}));assert.equal(renamed.revision,2);assert.equal(rootNode(renamed.snapshot).responsive[custom].color,'#abcdef');assert.equal((await data(await request({query:{id:created.id}}))).snapshot.version,2);
});

test('site family catalogue is shared within one site, private across sites and CAS-fenced without snapshot or settings overwrites',async t=>{
 const {request,db,env,binding}=await fixture(t,{familyStage:true,historyStage:'marked'});
 const read=async opts=>{const response=await request({...opts,query:{families:1,...opts?.query}});assert.equal(response.status,200,await response.clone().text());assert.equal(response.headers.get('Cache-Control'),'private, no-store');return (await response.json()).data.registry};
 const save=(families,expectedRevision=0,opts={})=>request({...opts,body:{action:'family-registry-save',families,expectedRevision,...opts.body}});
 const uuid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const first=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Small'})}})),second=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Large'})}})),foreign=await data(await request({siteId:'site-b',user:'bob',body:{action:'create',snapshot:snapshot('site-b',{name:'Foreign'})}}));
 const axes=[{id:uuid(2),label:'Méret',values:[{id:uuid(3),label:'Kicsi'},{id:uuid(4),label:'Nagy'}]}];
 const member=(componentId,valueId)=>({componentId,coordinates:[{axisId:axes[0].id,valueId}]});
 const family={id:uuid(1),name:'CTA',axes,members:[member(first.id,uuid(3)),member(second.id,uuid(4))]};
 const originalRows=db.prepare('SELECT id,component_json,revision FROM editor_components ORDER BY id').all(),originalHistory=db.prepare('SELECT count(*) n FROM editor_component_revisions').get().n;
 assert.deepEqual(await read(),{version:1,revision:0,families:[]});
 assert.deepEqual(await read({siteId:'site-b',user:'bob'}),{version:1,revision:0,families:[]});
 await rejects(await request({siteId:'site-a',user:'bob',query:{families:1}}),403,'SITE_ACCESS_DENIED');
 await rejects(await request({query:{families:1,id:first.id}}),400,'INVALID_COMPONENT_QUERY');
 await rejects(await save([{...family,members:[member(foreign.id,uuid(3))]}]),409,'COMPONENT_FAMILY_MEMBER_UNAVAILABLE');
 await rejects(await save([{...family,members:[member(first.id,uuid(3)),member(second.id,uuid(3))]}]),400,'INVALID_COMPONENT_FAMILIES');
 const saved=await save([family]);assert.equal(saved.status,200,await saved.clone().text());assert.deepEqual((await saved.json()).data.registry,{version:1,revision:1,families:[family]});
 assert.deepEqual(await read({user:'both'}),{version:1,revision:1,families:[family]});
 assert.deepEqual(await read({siteId:'site-b',user:'both'}),{version:1,revision:0,families:[]});
 await rejects(await save([],0),409,'COMPONENT_FAMILIES_CONFLICT');
 const settings=JSON.parse(db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-a'").get().value_json);
 assert.deepEqual(settings.presentation,{revision:7,opaque:'keep'});assert.equal(settings.siteName,'A');assert.equal(settings.adminName,'Admin A');assert.deepEqual(settings.editorComponentFamilies,{version:1,revision:1,families:[family]});
 const {scopedSettingsUpsert}=await import('../src/core/site-scoped-settings.ts');await scopedSettingsUpsert(env,'site-a',{siteName:'New A',tagline:'Retained'}).run();
 assert.deepEqual(await read(),{version:1,revision:1,families:[family]});assert.equal(JSON.parse(db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-a'").get().value_json).siteName,'New A');
 const {publicSiteSettingsRoute}=await import('../src/routes/public/site-settings.ts');const publicSettings=await publicSiteSettingsRoute(env,'site-a','A');assert.equal(publicSettings.status,200);assert.deepEqual(await publicSettings.json(),{siteName:'New A',tagline:'Retained'});
 assert.deepEqual(db.prepare('SELECT id,component_json,revision FROM editor_components ORDER BY id').all(),originalRows);assert.equal(db.prepare('SELECT count(*) n FROM editor_component_revisions').get().n,originalHistory);
 const audit=db.prepare("SELECT count(*) n FROM audit_log WHERE action='editor-component.families.save'").get().n;assert.equal(audit,1);
 // Membership revoked at the actual SQL write boundary, not just preflight.
 binding.beforeBatch=()=>db.prepare("DELETE FROM site_memberships WHERE site_id='site-a' AND user_id='alice'").run();
 await rejects(await save([],1),403,'SITE_ACCESS_DENIED');assert.deepEqual(await read({user:'both'}),{version:1,revision:1,families:[family]});
 // A concurrent archive makes the new manifest inadmissible inside SQL.
 binding.beforeBatch=()=>db.prepare("UPDATE editor_components SET archived_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE id=?").run(second.id);
 await rejects(await save([family],1,{user:'both'}),409,'COMPONENT_FAMILY_MEMBER_UNAVAILABLE');
 assert.deepEqual(await read({user:'both'}),{version:1,revision:1,families:[family]});
 // Existing archived tuple may remain inert while another label changes;
 // attaching it to a new tuple/family is still explicitly rejected.
 const changedTuple={...family,members:[family.members[0],member(second.id,uuid(3))]}; // duplicate is independently invalid
 await rejects(await save([changedTuple],1,{user:'both'}),400,'INVALID_COMPONENT_FAMILIES');
 const reassigned={...family,members:[member(second.id,uuid(3))]};await rejects(await save([reassigned],1,{user:'both'}),409,'COMPONENT_FAMILY_MEMBER_UNAVAILABLE');
 const renamed={...family,name:'CTA retained archived'};assert.equal((await save([renamed],1,{user:'both'})).status,200);
 const cleaned={...renamed,members:[renamed.members[0]]};assert.equal((await save([cleaned],2,{user:'both'})).status,200);
 assert.equal(db.prepare("SELECT count(*) n FROM audit_log WHERE action='editor-component.families.save'").get().n,3);
});
test('family registry fails closed on malformed stored data and initializes absent site row only with owned active references',async t=>{
 const {request,db}=await fixture(t,{familyStage:true});
 db.prepare("UPDATE site_scoped_settings SET value_json=json_set(value_json,'$.editorComponentFamilies',json('null')) WHERE site_id='site-a'").run();
 await rejects(await request({query:{families:1}}),503,'COMPONENT_FAMILIES_UNAVAILABLE');
 await rejects(await request({body:{action:'family-registry-save',expectedRevision:0,families:[]}}),503,'COMPONENT_FAMILIES_UNAVAILABLE');
 db.prepare("DELETE FROM site_scoped_settings WHERE site_id='site-a'").run();
 const r=await request({body:{action:'family-registry-save',expectedRevision:0,families:[]}});assert.equal(r.status,200,await r.clone().text());
 assert.deepEqual(JSON.parse(db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-a'").get().value_json),{editorComponentFamilies:{version:1,revision:1,families:[]}});
});

test('family-specific checkpoint atomically binds exact catalogue, active source and target revisions with existing dependency fence',async t=>{
 const {db,binding,request}=await fixture(t,{familyStage:true,historyStage:'marked'});
 const uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const first=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Small'})}})),second=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Large'})}})),foreign=await data(await request({siteId:'site-b',user:'bob',body:{action:'create',snapshot:snapshot('site-b',{name:'Foreign'})}}));
 const axis={id:uid(2),label:'Size',values:[{id:uid(3),label:'Small'},{id:uid(4),label:'Large'}]};
 const a={componentId:first.id,coordinates:[{axisId:axis.id,valueId:uid(3)}]},b={componentId:second.id,coordinates:[{axisId:axis.id,valueId:uid(4)}]};
 const family={id:uid(1),name:'CTA',axes:[axis],members:[a,b]};
 const save=(families,expectedRevision)=>request({body:{action:'family-registry-save',families,expectedRevision}});
 assert.equal((await save([family],0)).status,200);
 const query={id:second.id,checkpoint:1,familyId:family.id,familyRevision:1,familySourceId:first.id,familySourceRevision:1,familyTargetRevision:1};
 const counts=()=>db.prepare('SELECT (SELECT COUNT(*) FROM editor_components) AS masters,(SELECT COUNT(*) FROM editor_component_revisions) AS revisions,(SELECT COUNT(*) FROM audit_log) AS audit').get();
 const before=counts();
 const read=await data(await request({query}));
 assert.equal(read.checkpoint.componentId,second.id);
 assert.deepEqual(read.familySelection,{familyId:family.id,catalogRevision:1,source:{componentId:first.id,masterRevision:1,coordinates:a.coordinates},target:{componentId:second.id,masterRevision:1,coordinates:b.coordinates}});
 assert.deepEqual(counts(),before,'checkpoint is read-only');
 await rejects(await request({query:{...query,familySourceRevision:null}}),400,'INVALID_COMPONENT_QUERY');
 await rejects(await request({query:{...query,checkpoint:null}}),400,'INVALID_COMPONENT_QUERY');
 await rejects(await request({query:{...query,archived:1}}),400,'INVALID_COMPONENT_QUERY');
 await rejects(await request({query:{...query,familySourceId:second.id}}),400,'INVALID_COMPONENT_QUERY');
 await rejects(await request({query:{...query,familySourceId:foreign.id}}),409,'COMPONENT_FAMILIES_CONFLICT');
 await rejects(await request({query:{...query,familyTargetRevision:2}}),409,'COMPONENT_FAMILIES_CONFLICT');
 await rejects(await request({siteId:'site-a',user:'bob',query}),403,'SITE_ACCESS_DENIED');
 await rejects(await request({siteId:'site-b',user:'bob',query}),404,'COMPONENT_NOT_FOUND');
 // Change the exact family JSON after its authorized read, before final
 // componentRow SELECT. Even if the target bytes still match, no receipt.
 binding.afterRead=sql=>{if(sql.includes('siteType')&&sql.includes('editorComponentFamilies')){binding.afterRead=null;db.prepare("UPDATE site_scoped_settings SET value_json=json_set(value_json,'$.editorComponentFamilies.revision',2) WHERE site_id='site-a'").run();}};
 await rejects(await request({query}),409,'COMPONENT_FAMILIES_CONFLICT');
 const q2={...query,familyRevision:2};
 assert.equal((await request({query:q2})).status,200);
 // Revoke source availability after manifest preload, race at the final SELECT.
 binding.afterRead=sql=>{if(sql.includes('siteType')&&sql.includes('editorComponentFamilies')){binding.afterRead=null;db.prepare("UPDATE editor_components SET archived_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE id=?").run(first.id);}};
 await rejects(await request({query:q2}),409,'COMPONENT_FAMILIES_CONFLICT');
 // Non-family checkpoint retains the ordinary independent alternative route.
 const ordinary=await data(await request({query:{id:second.id,checkpoint:1}}));assert.equal(ordinary.familySelection,undefined);
});

test('named family text slot registry is separate, shared, revision-fenced and validates actual own master fields',async t=>{
 const {db,env,binding,request}=await fixture(t,{familyStage:true,historyStage:'marked'});
 const uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const first=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Small'})}})),second=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Large'})}})),foreign=await data(await request({siteId:'site-b',user:'bob',body:{action:'create',snapshot:snapshot('site-b',{name:'Foreign'})}}));
 const axis={id:uid(2),label:'Size',values:[{id:uid(3),label:'Small'},{id:uid(4),label:'Large'}]};
 const family={id:uid(1),name:'CTA',axes:[axis],members:[{componentId:first.id,coordinates:[{axisId:axis.id,valueId:uid(3)}]},{componentId:second.id,coordinates:[{axisId:axis.id,valueId:uid(4)}]}]};
 assert.equal((await request({body:{action:'family-registry-save',families:[family],expectedRevision:0}})).status,200);
 const read=async opts=>{const r=await request({...opts,query:{familySlots:1}});assert.equal(r.status,200,await r.clone().text());assert.equal(r.headers.get('Cache-Control'),'private, no-store');return (await r.json()).data;};
 const save=(families,rev=0,expectedFamilyRevision=1,who='alice')=>request({user:who,body:{action:'family-slots-save',families,expectedRevision:rev,expectedFamilyRevision}});
 const bind=e=>({componentId:e.id,masterRevision:e.revision,nodeId:e.snapshot.clipboard.rootIds[0],nodeType:'text',field:'text'});
 const named={familyId:family.id,slots:[{id:uid(5),name:'Fő szöveg',kind:'plain-text',bindings:[bind(first),bind(second)]}]};
 const before=JSON.stringify(db.prepare('SELECT id,revision,component_json FROM editor_components ORDER BY id').all()),historyBefore=db.prepare('SELECT count(*) n FROM editor_component_revisions').get().n;
 assert.deepEqual((await read()).registry,{version:1,revision:0,families:[]});
 assert.deepEqual((await read({siteId:'site-b',user:'bob'})).registry,{version:1,revision:0,families:[]});
 const wrong={...named,slots:[{...named.slots[0],bindings:[bind(foreign)]}]};
 await rejects(await save([wrong]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 await rejects(await save([{...named,slots:[{...named.slots[0],bindings:[{...bind(first),nodeId:'missing'}]}]}]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 assert.equal((await save([named])).status,200);
 assert.deepEqual((await read({user:'both'})).registry,{version:1,revision:1,families:[named]});
 assert.deepEqual((await read({siteId:'site-b',user:'both'})).registry,{version:1,revision:0,families:[]});
 const site=JSON.parse(db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-a'").get().value_json);
 assert.equal(site.siteName,'A');assert.equal(site.presentation.opaque,'keep');assert.deepEqual(site.editorComponentFamilies,{version:1,revision:1,families:[family]});
 assert.deepEqual(site.editorComponentFamilySlots,{version:1,revision:1,families:[named]});
 assert.equal(JSON.stringify(db.prepare('SELECT id,revision,component_json FROM editor_components ORDER BY id').all()),before);assert.equal(db.prepare('SELECT count(*) n FROM editor_component_revisions').get().n,historyBefore);
 await rejects(await save([],0),409,'COMPONENT_FAMILY_SLOTS_CONFLICT');
 await rejects(await save([],1,0),409,'COMPONENT_FAMILY_SLOTS_CONFLICT');
 const renamed={...named,slots:[{...named.slots[0],name:'Másik szöveg'}]};
 binding.beforeBatch=()=>db.prepare("UPDATE editor_components SET archived_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE id=?").run(second.id);
 await rejects(await save([renamed],1),409,'COMPONENT_FAMILY_SLOTS_CONFLICT');
 // Existing stale binding remains inert; remove it without trapping the user.
 assert.equal((await save([renamed],1)).status,200);
 const cleaned={...renamed,slots:[{...renamed.slots[0],bindings:[bind(first)]}]};
 assert.equal((await save([cleaned],2)).status,200);
 assert.equal(db.prepare("SELECT count(*) n FROM audit_log WHERE action='editor-component.family-slots.save'").get().n,3);
 const {publicSiteSettingsRoute}=await import('../src/routes/public/site-settings.ts');const pub=await publicSiteSettingsRoute(env,'site-a','A');assert.deepEqual(await pub.json(),{siteName:'A',tagline:'Original'});
});

test('slot-preserving family checkpoint returns exact current or retained pinned base and same-type slot pairs; final SQL fences both catalogs and sources',async t=>{
 const {db,binding,request}=await fixture(t,{familyStage:true,historyStage:'marked'});
 const uid=n=>'81000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const first=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Small'})}})),second=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Large'})}}));
 const axis={id:uid(2),label:'Size',values:[{id:uid(3),label:'Small'},{id:uid(4),label:'Large'}]},family={id:uid(1),name:'CTA',axes:[axis],members:[{componentId:first.id,coordinates:[{axisId:axis.id,valueId:uid(3)}]},{componentId:second.id,coordinates:[{axisId:axis.id,valueId:uid(4)}]}]};
 assert.equal((await request({body:{action:'family-registry-save',families:[family],expectedRevision:0}})).status,200);
 const bind=e=>({componentId:e.id,masterRevision:e.revision,nodeId:e.snapshot.clipboard.rootIds[0],nodeType:'text',field:'text'});
 const named={familyId:family.id,slots:[{id:uid(5),name:'Own title',kind:'plain-text',bindings:[bind(first),bind(second)]}]};
 assert.equal((await request({body:{action:'family-slots-save',families:[named],expectedRevision:0,expectedFamilyRevision:1}})).status,200);
 const query={id:second.id,checkpoint:1,familyId:family.id,familyRevision:1,familySourceId:first.id,familySourceRevision:1,familyTargetRevision:1,familySlotRevision:1,familyPinnedRevision:1};
 const counts=()=>db.prepare('SELECT (SELECT COUNT(*) FROM editor_components) AS masters,(SELECT COUNT(*) FROM editor_component_revisions) AS revisions,(SELECT COUNT(*) FROM audit_log) AS audit').get();
 const before=counts(),current=await data(await request({query}));
 assert.equal(current.familySlotSelection.sourceCheckpoint.componentId,first.id);assert.equal(current.familySlotSelection.sourceCheckpoint.sourceRevision,1);assert.deepEqual(current.familySlotSelection.sourceCheckpoint.snapshot,first.snapshot);
 assert.deepEqual(current.familySlotSelection.pairs,[{slotId:uid(5),name:'Own title',kind:'plain-text',source:bind(first),target:bind(second)}]);assert.deepEqual(counts(),before);
 await rejects(await request({query:{...query,familyPinnedRevision:null}}),400,'INVALID_COMPONENT_QUERY');
 await rejects(await request({query:{...query,familyPinnedRevision:2}}),400,'INVALID_COMPONENT_QUERY');
 await rejects(await request({query:{...query,familySlotRevision:2}}),409,'COMPONENT_FAMILY_SLOTS_CONFLICT');
 await rejects(await request({siteId:'site-a',user:'bob',query}),403,'SITE_ACCESS_DENIED');
 // The source is still active, but the explicit slot is bound to the pinned
 // immutable revision. The current master and retained snapshot differ.
 const newer=await data(await request({body:{action:'rename',id:first.id,expectedRevision:1,name:'Small current'}}));
 assert.equal(newer.revision,2);
 const historicalQuery={...query,familySourceRevision:2},historic=await data(await request({query:historicalQuery}));
 assert.deepEqual(historic.familySlotSelection.sourceCheckpoint.snapshot,first.snapshot);
 assert.equal(historic.familySlotSelection.sourceCheckpoint.sourceRevision,1);assert.deepEqual(historic.familySlotSelection.pairs,current.familySlotSelection.pairs);
 await rejects(await request({query:{...historicalQuery,familyPinnedRevision:2}}),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 // The slot read happens after historical source checkpoint validation;
 // mutate the raw child at this boundary, then final target SELECT rejects.
 binding.afterRead=sql=>{if(sql.includes('slotType')&&sql.includes('editorComponentFamilySlots')){binding.afterRead=null;db.prepare("UPDATE site_scoped_settings SET value_json=json_set(value_json,'$.editorComponentFamilySlots.revision',2) WHERE site_id='site-a'").run();}};
 await rejects(await request({query:historicalQuery}),409,'COMPONENT_FAMILY_SLOTS_CONFLICT');
 const q2={...historicalQuery,familySlotRevision:2};assert.equal((await request({query:q2})).status,200);
 binding.afterRead=sql=>{if(sql.includes('slotType')&&sql.includes('editorComponentFamilySlots')){binding.afterRead=null;db.prepare("UPDATE editor_components SET archived_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE id=?").run(first.id);}};
 await rejects(await request({query:q2}),409,'COMPONENT_FAMILY_SLOTS_CONFLICT');
 const generic=await data(await request({query:{id:second.id,checkpoint:1}}));assert.equal(generic.familySlotSelection,undefined);
});

test('rename and update acknowledge only exact persisted active revision when D1 counts history trigger writes',async t=>{
 const {db,binding,request}=await fixture(t,{historyStage:'marked'});
 const original=binding.batch.bind(binding);binding.batch=async statements=>{const result=await original(statements);if(result[0]?.meta?.changes===1)result[0].meta.changes=2;return result};
 const first=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Before'})}}));
 const renamed=await data(await request({body:{action:'rename',id:first.id,expectedRevision:1,name:'Renamed'}}));assert.equal(renamed.revision,2);
 const updated=await data(await request({body:{action:'update',id:first.id,expectedRevision:2,snapshot:snapshot('site-a',{name:'Updated'})}}));assert.equal(updated.revision,3);
 assert.equal(db.prepare('SELECT revision FROM editor_components WHERE id=?').get(first.id).revision,3);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM editor_component_revisions WHERE component_id=?').get(first.id).n,3);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM audit_log WHERE entity_id=? AND action IN ('editor-component.rename','editor-component.update')").get(first.id).n,2);
 await rejects(await request({body:{action:'rename',id:first.id,expectedRevision:1,name:'Stale'}}),409,'COMPONENT_REVISION_CONFLICT');
});

test('all archive and restore mutations acknowledge auxiliary history-trigger writes only after exact scoped readback',async t=>{
 const {db,binding,request}=await fixture(t,{historyStage:'marked'});
 const original=binding.batch.bind(binding);binding.batch=async statements=>{const result=await original(statements);if(result[0]?.meta?.changes===1)result[0].meta.changes=2;return result};
 const a=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Before'})}}));
 const updated=await data(await request({body:{action:'rename',id:a.id,expectedRevision:1,name:'After'}}));
 const archived=await data(await request({body:{action:'archive',id:a.id,expectedRevision:2}}));assert.equal(archived.revision,3);assert.ok(archived.archivedAt);
 const restored=await data(await request({body:{action:'restore',id:a.id,expectedRevision:3}}));assert.equal(restored.revision,4);assert.equal(restored.archivedAt,null);assert.deepEqual(restored.snapshot,updated.snapshot);
 const body={id:a.id,expectedRevision:4,sourceRevision:1};
 const preview=await data(await request({body:{...body,action:'history-preview'}}));
 const historical=await data(await request({body:{...body,action:'history-restore',previewToken:preview.previewToken}}));assert.equal(historical.revision,5);assert.deepEqual(historical.snapshot,a.snapshot);
 const filePoint=(await data(await request({query:{id:a.id,checkpoint:1,sourceRevision:2,expectedRevision:5}}))).checkpoint;
 const fileBody={id:a.id,expectedRevision:5,checkpoint:filePoint};
 const filePreview=await data(await request({body:{...fileBody,action:'checkpoint-preview'}}));
 const fileRestore=await data(await request({body:{...fileBody,action:'checkpoint-restore',previewToken:filePreview.previewToken}}));assert.equal(fileRestore.revision,6);assert.deepEqual(fileRestore.snapshot,updated.snapshot);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM editor_component_revisions WHERE component_id=?').get(a.id).n,6);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM audit_log WHERE entity_id=? AND action IN ('editor-component.archive','editor-component.restore','editor-component.history-restore','editor-component.checkpoint-restore')").get(a.id).n,4);
 await rejects(await request({body:{action:'archive',id:a.id,expectedRevision:4}}),409,'COMPONENT_REVISION_CONFLICT');
});

test('typed href slots are explicit own site field bindings with exact safe value, CAS and historical checkpoint receipt',async t=>{
 const {db,binding,request}=await fixture(t,{familyStage:true,historyStage:'marked'});
 const uid=n=>'82000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const create=async(name,href,siteId='site-a',user='alice')=>data(await request({siteId,user,body:{action:'create',snapshot:snapshot(siteId,{name,type:'link',props:{text:name,href,target:'_self'}})}}));
 const first=await create('Small','/p/first'),second=await create('Large','https://example.org/large'),unsafe=await create('HTTP','http://example.org/legacy'),foreign=await create('Foreign','/foreign','site-b','bob');
 const axis={id:uid(2),label:'Size',values:[{id:uid(3),label:'Small'},{id:uid(4),label:'Large'},{id:uid(7),label:'Anchor'}]};
 const family={id:uid(1),name:'CTA',axes:[axis],members:[[first,3],[second,4],[unsafe,7]].map(([e,i])=>({componentId:e.id,coordinates:[{axisId:axis.id,valueId:uid(i)}]}))};
 assert.equal((await request({body:{action:'family-registry-save',families:[family],expectedRevision:0}})).status,200);
 const bind=(e,field)=>({componentId:e.id,masterRevision:e.revision,nodeId:e.snapshot.clipboard.rootIds[0],nodeType:'link',field});
 const textSlot={id:uid(5),name:'Text',kind:'plain-text',bindings:[bind(first,'text'),bind(second,'text')]},hrefSlot={id:uid(6),name:'URL',kind:'link-url',bindings:[bind(first,'href'),bind(second,'href')]};
 const named={familyId:family.id,slots:[textSlot,hrefSlot]},save=(families,rev=0)=>request({body:{action:'family-slots-save',families,expectedRevision:rev,expectedFamilyRevision:1}});
 await rejects(await save([{...named,slots:[{...hrefSlot,bindings:[bind(unsafe,'href')]}]}]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 await rejects(await save([{...named,slots:[{...hrefSlot,bindings:[bind(foreign,'href')]}]}]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 await rejects(await save([{...named,slots:[{...hrefSlot,bindings:[bind(first,'text')]}]}]),400,'INVALID_COMPONENT_FAMILY_SLOTS');
 await rejects(await save([{...named,slots:[{...hrefSlot,bindings:[{...bind(first,'href'),nodeType:'heading'}]}]}]),400,'INVALID_COMPONENT_FAMILY_SLOTS');
 await rejects(await save([{...named,slots:[hrefSlot,{...hrefSlot,id:uid(8),name:'Duplicate'}]}]),400,'INVALID_COMPONENT_FAMILY_SLOTS');
 const before=db.prepare('SELECT count(*) n FROM editor_component_revisions').get().n;
 assert.equal((await save([named])).status,200);
 const read=await request({query:{familySlots:1}});assert.equal(read.status,200);assert.equal(read.headers.get('Cache-Control'),'private, no-store');let result=(await read.json()).data;assert.deepEqual(result.registry.families,[named]);assert.ok(!JSON.stringify(result.registry).includes('/p/first'));assert.equal(db.prepare('SELECT count(*) n FROM editor_component_revisions').get().n,before);
 await rejects(await save([{...named,slots:[textSlot,{...hrefSlot,kind:'plain-text',bindings:[]}]}],1),400,'INVALID_COMPONENT_FAMILY_SLOTS');
 let query={id:second.id,checkpoint:1,familyId:family.id,familyRevision:1,familySourceId:first.id,familySourceRevision:1,familyTargetRevision:1,familySlotRevision:1,familyPinnedRevision:1};
 result=await data(await request({query}));assert.deepEqual(result.familySlotSelection.pairs.map(p=>[p.kind,p.source.field,p.target.field]),[['plain-text','text','text'],['link-url','href','href']]);
 assert.equal((await data(await request({body:{action:'rename',id:first.id,expectedRevision:1,name:'Renamed'}}))).revision,2);
 result=await data(await request({query:{...query,familySourceRevision:2}}));assert.equal(result.familySlotSelection.sourceCheckpoint.sourceRevision,1);assert.equal(result.familySlotSelection.pairs[1].source.masterRevision,1);
 await rejects(await request({query:{...query,familySourceRevision:2,familyPinnedRevision:2}}),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 await rejects(await request({siteId:'site-a',user:'bob',query:{...query,familySourceRevision:2}}),403,'SITE_ACCESS_DENIED');
 // New active revision binding can coexist with the immutable prior pin.
 const currentFirst=await data(await request({query:{id:first.id}}));assert.equal(currentFirst.revision,2);
 const retain={...named,slots:[{...textSlot,bindings:[...textSlot.bindings,bind(currentFirst,'text')]},{...hrefSlot,bindings:[...hrefSlot.bindings,bind(currentFirst,'href')]}]};
 await rejects(await save([{...retain,slots:[retain.slots[0],{...retain.slots[1],bindings:[...retain.slots[1].bindings,{...bind(currentFirst,'href'),masterRevision:3}]}]}],1),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 await rejects(await save([{...retain,slots:[retain.slots[0],{...retain.slots[1],bindings:[...retain.slots[1].bindings,bind(currentFirst,'href')]}]}],1),400,'INVALID_COMPONENT_FAMILY_SLOTS');
 assert.equal((await save([retain],1)).status,200);
 for(const pinned of [1,2]){const checkpoint=await data(await request({query:{...query,familySourceRevision:2,familyPinnedRevision:pinned,familySlotRevision:2}}));assert.equal(checkpoint.familySlotSelection.sourceCheckpoint.sourceRevision,pinned);assert.deepEqual(checkpoint.familySlotSelection.pairs.map(p=>p.source.masterRevision),[pinned,pinned]);}
 const removed={...retain,slots:[retain.slots[0],{...retain.slots[1],bindings:retain.slots[1].bindings.filter(b=>b.componentId!==first.id||b.masterRevision!==1)}]};
 assert.equal((await save([removed],2)).status,200);
 const prior=await data(await request({query:{...query,familySourceRevision:2,familyPinnedRevision:1,familySlotRevision:3}}));assert.deepEqual(prior.familySlotSelection.pairs.map(p=>p.kind),['plain-text']);
 await rejects(await save([retain],3),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 binding.beforeBatch=()=>db.prepare("UPDATE editor_components SET archived_at=CURRENT_TIME,revision=revision+1 WHERE id=?").run(second.id);
 await rejects(await save([{...removed,slots:[removed.slots[0],{...removed.slots[1],name:'Updated'}]}],3),409,'COMPONENT_FAMILY_SLOTS_CONFLICT');
});

test('desktop text color slots verify exact own literal authored desktop fields and pinned checkpoint',async t=>{
 const {db,request}=await fixture(t,{familyStage:true,historyStage:'marked'});
 const uid=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const colorSnap=(site,name,color)=>{const s=snapshot(site,{name,type:'link',props:{text:name,href:'/p/test',target:'_self'}});rootNode(s).responsive.desktop={...rootNode(s).responsive.desktop,color};return s};
 const first=await data(await request({body:{action:'create',snapshot:colorSnap('site-a','Small','#112233')}}));
 const second=await data(await request({body:{action:'create',snapshot:colorSnap('site-a','Large','#445566')}}));
 const bad=await data(await request({body:{action:'create',snapshot:colorSnap('site-a','Short','#abc')}}));
 const axis={id:uid(2),label:'Size',values:[{id:uid(3),label:'S'},{id:uid(4),label:'L'},{id:uid(5),label:'XL'}]};
 const family={id:uid(1),name:'Colour CTA',axes:[axis],members:[first,second,bad].map((e,i)=>({componentId:e.id,coordinates:[{axisId:axis.id,valueId:axis.values[i].id}]}))};
 assert.equal((await request({body:{action:'family-registry-save',families:[family],expectedRevision:0}})).status,200);
 const bind=e=>({componentId:e.id,masterRevision:e.revision,nodeId:e.snapshot.clipboard.rootIds[0],nodeType:'link',field:'desktop-color'});
 const slot={id:uid(6),name:'Desktop text',kind:'desktop-text-color',bindings:[bind(first),bind(second)]};
 const save=(bindings,rev=0)=>request({body:{action:'family-slots-save',families:[{familyId:family.id,slots:[{...slot,bindings}]}],expectedRevision:rev,expectedFamilyRevision:1}});
 await rejects(await save([bind(bad)]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 await rejects(await save([{...bind(first),field:'href'}]),400,'INVALID_COMPONENT_FAMILY_SLOTS');
 assert.equal((await save(slot.bindings)).status,200);
 const q={id:second.id,checkpoint:1,familyId:family.id,familyRevision:1,familySourceId:first.id,familySourceRevision:1,familyTargetRevision:1,familySlotRevision:1,familyPinnedRevision:1};
 const point=await data(await request({query:q}));assert.deepEqual(point.familySlotSelection.pairs.map(p=>[p.kind,p.source.field,p.target.field]),[['desktop-text-color','desktop-color','desktop-color']]);
 assert.equal((await data(await request({body:{action:'rename',id:first.id,expectedRevision:1,name:'Renamed'}}))).revision,2);
 const current=await data(await request({query:{id:first.id}}));assert.equal((await save([...slot.bindings,bind(current)],1)).status,200);
 for(const pinned of [1,2]){const next=await data(await request({query:{...q,familySourceRevision:2,familySlotRevision:2,familyPinnedRevision:pinned}}));assert.equal(next.familySlotSelection.sourceCheckpoint.sourceRevision,pinned);assert.equal(next.familySlotSelection.pairs[0].source.masterRevision,pinned);}
 await rejects(await request({siteId:'site-a',user:'bob',query:{...q,familySourceRevision:2,familySlotRevision:2}}),403,'SITE_ACCESS_DENIED');
});


test('tablet and mobile slots verify exact own scope, rejecting inherited and wrong-scope bindings',async t=>{
 const {db,request}=await fixture(t,{familyStage:true,historyStage:'marked'});
 const uid=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const colorSnap=(site,name,color,scope='tablet')=>{const s=snapshot(site,{name,type:'link',props:{text:name,href:'/p/test',target:'_self'}});rootNode(s).responsive.desktop={...rootNode(s).responsive.desktop,color:'#112233'};rootNode(s).responsive[scope]={...rootNode(s).responsive[scope],color};return s};
 const bothSnap=(name,tablet,mobile)=>{const s=colorSnap('site-a',name,tablet);rootNode(s).responsive.mobile={...rootNode(s).responsive.mobile,color:mobile};return s};
 const first=await data(await request({body:{action:'create',snapshot:bothSnap('Small','#112233','#667788')}}));
 const second=await data(await request({body:{action:'create',snapshot:bothSnap('Large','#445566','#8899aa')}}));
 const bad=await data(await request({body:{action:'create',snapshot:colorSnap('site-a','Short','#abc')}}));
 const axis={id:uid(2),label:'Size',values:[{id:uid(3),label:'S'},{id:uid(4),label:'L'},{id:uid(5),label:'XL'}]};
 const family={id:uid(1),name:'Colour CTA',axes:[axis],members:[first,second,bad].map((e,i)=>({componentId:e.id,coordinates:[{axisId:axis.id,valueId:axis.values[i].id}]}))};
 assert.equal((await request({body:{action:'family-registry-save',families:[family],expectedRevision:0}})).status,200);
 const bind=e=>({componentId:e.id,masterRevision:e.revision,nodeId:e.snapshot.clipboard.rootIds[0],nodeType:'link',field:'tablet-color'});
 const slot={id:uid(6),name:'Tablet text',kind:'tablet-text-color',bindings:[bind(first),bind(second)]};
 const save=(bindings,rev=0)=>request({body:{action:'family-slots-save',families:[{familyId:family.id,slots:[{...slot,bindings}]}],expectedRevision:rev,expectedFamilyRevision:1}});
 await rejects(await save([bind(bad)]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 await rejects(await save([{...bind(first),field:'desktop-color'}]),400,'INVALID_COMPONENT_FAMILY_SLOTS');
 const phone={...slot,id:uid(7),kind:'mobile-text-color',name:'Phone color',bindings:slot.bindings.map(b=>({...b,field:'mobile-color'}))};
 await rejects(await request({body:{action:'family-slots-save',families:[{familyId:family.id,slots:[{...phone,bindings:[{...bind(bad),field:'mobile-color'}]}]}],expectedRevision:0,expectedFamilyRevision:1}}),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 assert.equal((await save(slot.bindings)).status,200);
 const q={id:second.id,checkpoint:1,familyId:family.id,familyRevision:1,familySourceId:first.id,familySourceRevision:1,familyTargetRevision:1,familySlotRevision:1,familyPinnedRevision:1};
 const point=await data(await request({query:q}));assert.deepEqual(point.familySlotSelection.pairs.map(p=>[p.kind,p.source.field,p.target.field]),[['tablet-text-color','tablet-color','tablet-color']]);
 assert.equal((await data(await request({body:{action:'rename',id:first.id,expectedRevision:1,name:'Renamed'}}))).revision,2);
 const current=await data(await request({query:{id:first.id}}));assert.equal((await save([...slot.bindings,bind(current)],1)).status,200);
 for(const pinned of [1,2]){const next=await data(await request({query:{...q,familySourceRevision:2,familySlotRevision:2,familyPinnedRevision:pinned}}));assert.equal(next.familySlotSelection.sourceCheckpoint.sourceRevision,pinned);assert.equal(next.familySlotSelection.pairs[0].source.masterRevision,pinned);}
 const tablet={...slot,bindings:[...slot.bindings,bind(current)]};const mobile={...phone,bindings:[phone.bindings.find(b=>b.componentId===second.id),{...bind(current),field:'mobile-color'}]};
 const staleNewPhone={...mobile,bindings:[...mobile.bindings,phone.bindings.find(b=>b.componentId===first.id)]};await rejects(await request({body:{action:'family-slots-save',families:[{familyId:family.id,slots:[tablet,staleNewPhone]}],expectedRevision:2,expectedFamilyRevision:1}}),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 const combined=()=>request({body:{action:'family-slots-save',families:[{familyId:family.id,slots:[tablet,mobile]}],expectedRevision:2,expectedFamilyRevision:1}});assert.equal((await combined()).status,200);
 const both=await data(await request({query:{...q,familySourceRevision:2,familySlotRevision:3,familyPinnedRevision:2}}));assert.deepEqual(both.familySlotSelection.pairs.map(p=>p.kind),['tablet-text-color','mobile-text-color']);
 await rejects(await request({siteId:'site-a',user:'bob',query:{...q,familySourceRevision:2,familySlotRevision:3}}),403,'SITE_ACCESS_DENIED');
});

test('font-size slots verify explicit canonical px values and fixed scope SQL paths',async t=>{
 const {db,request}=await fixture(t,{familyStage:true,historyStage:'marked'});
 const uid=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const fontSnap=(name,sizes)=>{const s=snapshot('site-a',{name,type:'link',props:{text:name,href:'/p/test',target:'_self'}});for(const [scope,fontSize] of Object.entries(sizes))rootNode(s).responsive[scope]={...rootNode(s).responsive[scope],fontSize};return s};
 const first=await data(await request({body:{action:'create',snapshot:fontSnap('Small',{desktop:'32px',tablet:'24px',mobile:'16px'})}}));
 const second=await data(await request({body:{action:'create',snapshot:fontSnap('Large',{desktop:'48px',tablet:'32px',mobile:'20px'})}}));
 const bad=await data(await request({body:{action:'create',snapshot:fontSnap('Relative',{desktop:'2rem'})}}));
 const axis={id:uid(2),label:'Size',values:[{id:uid(3),label:'S'},{id:uid(4),label:'L'},{id:uid(5),label:'XL'}]};
 const family={id:uid(1),name:'Font CTA',axes:[axis],members:[first,second,bad].map((e,i)=>({componentId:e.id,coordinates:[{axisId:axis.id,valueId:axis.values[i].id}]}))};
 assert.equal((await request({body:{action:'family-registry-save',families:[family],expectedRevision:0}})).status,200);
 const bind=(e,scope)=>({componentId:e.id,masterRevision:e.revision,nodeId:e.snapshot.clipboard.rootIds[0],nodeType:'link',field:scope+'-font-size'});
 const slots=['desktop','tablet','mobile'].map((scope,i)=>({id:uid(6+i),name:scope+' font',kind:scope+'-font-size',bindings:[bind(first,scope),bind(second,scope)]}));
 const save=(chosen,rev=0)=>request({body:{action:'family-slots-save',families:[{familyId:family.id,slots:chosen}],expectedRevision:rev,expectedFamilyRevision:1}});
 await rejects(await save([{...slots[0],bindings:[bind(bad,'desktop')]}]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 await rejects(await save([{...slots[1],bindings:[bind(bad,'tablet')]}]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 await rejects(await save([{...slots[0],bindings:[bind(first,'tablet')]}]),400,'INVALID_COMPONENT_FAMILY_SLOTS');
 assert.equal((await save(slots)).status,200);
 const q={id:second.id,checkpoint:1,familyId:family.id,familyRevision:1,familySourceId:first.id,familySourceRevision:1,familyTargetRevision:1,familySlotRevision:1,familyPinnedRevision:1};
 const point=await data(await request({query:q}));assert.deepEqual(point.familySlotSelection.pairs.map(p=>[p.kind,p.source.field,p.target.field]),['desktop','tablet','mobile'].map(scope=>Array(3).fill(scope+'-font-size')));
 await rejects(await request({siteId:'site-a',user:'bob',query:q}),403,'SITE_ACCESS_DENIED');
});

test('multi-master slot binding is atomic, scoped and one registry revision on real route',async t=>{
 const {db,request}=await fixture(t,{familyStage:true,historyStage:'marked'});
 const uid=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const first=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Small',type:'heading',props:{text:'A'}})}}));
 const second=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Large',type:'heading',props:{text:'B'}})}}));
 const third=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Photo',type:'image',props:{src:'/assets/test.png',alt:'Test'}})}}));
 const axis={id:uid(2),label:'Size',values:[{id:uid(3),label:'S'},{id:uid(4),label:'L'},{id:uid(5),label:'XL'}]};
 const family={id:uid(1),name:'Batch CTA',axes:[axis],members:[first,second,third].map((e,i)=>({componentId:e.id,coordinates:[{axisId:axis.id,valueId:axis.values[i].id}]}))};
 assert.equal((await request({body:{action:'family-registry-save',families:[family],expectedRevision:0}})).status,200);
 const slot={id:uid(6),name:'Title',kind:'plain-text',bindings:[]};
 const save=(bindings,rev)=>request({body:{action:'family-slots-save',families:[{familyId:family.id,slots:[{...slot,bindings}]}],expectedRevision:rev,expectedFamilyRevision:1}});
 assert.equal((await save([],0)).status,200);
 const row=()=>db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-a' AND key='site'").get().value_json;
 const before=row(),bind=e=>({componentId:e.id,masterRevision:e.revision,nodeId:e.snapshot.clipboard.rootIds[0],nodeType:'heading',field:'text'});
 await rejects(await save([bind(first),bind(third)],1),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');assert.equal(row(),before,'one incompatible choice commits neither selected master');
 const response=await save([bind(first),bind(second)],1);assert.equal(response.status,200);assert.equal(response.headers.get('Cache-Control'),'private, no-store');const valid=(await response.json()).data;assert.equal(valid.registry.revision,2);assert.equal(valid.registry.families[0].slots[0].bindings.length,2);
 const after=row();await rejects(await save([bind(first)],1),409,'COMPONENT_FAMILY_SLOTS_CONFLICT');assert.equal(row(),after);
 await rejects(await request({siteId:'site-a',user:'bob',body:{action:'family-slots-save',families:[],expectedRevision:2,expectedFamilyRevision:1}}),403,'SITE_ACCESS_DENIED');assert.equal(row(),after);
});

test('portable family blueprint own empty import is one CAS and cannot copy foreign masters or slot metadata',async t=>{
 const {request,db,binding}=await fixture(t,{familyStage:true,historyStage:'marked'});
 const {emptyComponentFamilyRegistry,editComponentFamilyRegistry,createComponentFamilyBlueprint,parseComponentFamilyBlueprint}=await import('../public/editor-v2/core/component-families.js');
 const master=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Own A'})}}));const make=()=>crypto.randomUUID();let source=editComponentFamilyRegistry(emptyComponentFamilyRegistry(),{type:'create',name:'A source',axisLabel:'Méret',values:['Kicsi','Nagy']},{makeId:make}).registry;
 const f=source.families[0];source=editComponentFamilyRegistry(source,{type:'set-member',familyId:f.id,componentId:master.id,coordinates:[{axisId:f.axes[0].id,valueId:f.axes[0].values[0].id}]},{makeId:make}).registry;
 const result=await request({body:{action:'family-registry-save',families:source.families,expectedRevision:0}});assert.equal(result.status,200,await result.clone().text());source=(await result.json()).data.registry;
 const bp=parseComponentFamilyBlueprint(JSON.stringify(createComponentFamilyBlueprint(source,f.id)));assert.ok(!JSON.stringify(bp).includes(master.id));const copy=editComponentFamilyRegistry(emptyComponentFamilyRegistry(),{type:'import-blueprint',name:'Own B',blueprint:bp},{makeId:make}).registry;
 const beforeComponents=db.prepare('SELECT id,component_json,revision FROM editor_components ORDER BY id').all(),beforeHistory=db.prepare('SELECT count(*) n FROM editor_component_revisions').get().n;
 const bsave=(families,rev=0)=>request({siteId:'site-b',user:'bob',body:{action:'family-registry-save',families,expectedRevision:rev}});
 const forbidden={...copy.families[0],members:[{componentId:master.id,coordinates:[{axisId:copy.families[0].axes[0].id,valueId:copy.families[0].axes[0].values[0].id}]}]};await rejects(await bsave([forbidden]),409,'COMPONENT_FAMILY_MEMBER_UNAVAILABLE');
 const own=await bsave(copy.families);assert.equal(own.status,200,await own.clone().text());assert.deepEqual((await own.json()).data.registry,copy);await rejects(await bsave(copy.families),409,'COMPONENT_FAMILIES_CONFLICT');
 const second=editComponentFamilyRegistry(copy,{type:'import-blueprint',name:'Second B',blueprint:bp},{makeId:make}).registry;binding.beforeBatch=()=>db.prepare("DELETE FROM site_memberships WHERE site_id='site-b' AND user_id='bob'").run();await rejects(await bsave(second.families,1),403,'SITE_ACCESS_DENIED');
 const a=JSON.parse(db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-a'").get().value_json),b=JSON.parse(db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-b'").get().value_json);assert.deepEqual(a.editorComponentFamilies,source);assert.deepEqual(b.editorComponentFamilies,copy);assert.equal(b.editorComponentFamilySlots,undefined);assert.deepEqual(db.prepare('SELECT id,component_json,revision FROM editor_components ORDER BY id').all(),beforeComponents);assert.equal(db.prepare('SELECT count(*) n FROM editor_component_revisions').get().n,beforeHistory);
});

test('background-color slots verify explicit canonical HEX values and fixed scope SQL paths',async t=>{
 const {db,request}=await fixture(t,{familyStage:true,historyStage:'marked'});
 const uid=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const bgSnap=(name,sizes)=>{const s=snapshot('site-a',{name,type:'link',props:{text:name,href:'/p/test',target:'_self'}});for(const [scope,backgroundColor] of Object.entries(sizes))rootNode(s).responsive[scope]={...rootNode(s).responsive[scope],backgroundColor};return s};
 const first=await data(await request({body:{action:'create',snapshot:bgSnap('Small',{desktop:'#112233',tablet:'#223344',mobile:'#334455'})}}));
 const second=await data(await request({body:{action:'create',snapshot:bgSnap('Large',{desktop:'#556677',tablet:'#112233',mobile:'#778899'})}}));
 const bad=await data(await request({body:{action:'create',snapshot:bgSnap('Transparent',{desktop:'transparent'})}}));
 const axis={id:uid(2),label:'Size',values:[{id:uid(3),label:'S'},{id:uid(4),label:'L'},{id:uid(5),label:'XL'}]};
 const family={id:uid(1),name:'Background CTA',axes:[axis],members:[first,second,bad].map((e,i)=>({componentId:e.id,coordinates:[{axisId:axis.id,valueId:axis.values[i].id}]}))};
 assert.equal((await request({body:{action:'family-registry-save',families:[family],expectedRevision:0}})).status,200);
 const bind=(e,scope)=>({componentId:e.id,masterRevision:e.revision,nodeId:e.snapshot.clipboard.rootIds[0],nodeType:'link',field:scope+'-background-color'});
 const slots=['desktop','tablet','mobile'].map((scope,i)=>({id:uid(6+i),name:scope+' background',kind:scope+'-background-color',bindings:[bind(first,scope),bind(second,scope)]}));
 const save=(chosen,rev=0)=>request({body:{action:'family-slots-save',families:[{familyId:family.id,slots:chosen}],expectedRevision:rev,expectedFamilyRevision:1}});
 await rejects(await save([{...slots[0],bindings:[bind(bad,'desktop')]}]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 await rejects(await save([{...slots[1],bindings:[bind(bad,'tablet')]}]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 await rejects(await save([{...slots[0],bindings:[bind(first,'tablet')]}]),400,'INVALID_COMPONENT_FAMILY_SLOTS');
 assert.equal((await save(slots)).status,200);
 const q={id:second.id,checkpoint:1,familyId:family.id,familyRevision:1,familySourceId:first.id,familySourceRevision:1,familyTargetRevision:1,familySlotRevision:1,familyPinnedRevision:1};
 const point=await data(await request({query:q}));assert.deepEqual(point.familySlotSelection.pairs.map(p=>[p.kind,p.source.field,p.target.field]),['desktop','tablet','mobile'].map(scope=>Array(3).fill(scope+'-background-color')));
 await rejects(await request({siteId:'site-a',user:'bob',query:q}),403,'SITE_ACCESS_DENIED');
});

test('border-radius slots verify explicit canonical zero or integer px and fixed scope SQL paths',async t=>{
 const {db,request}=await fixture(t,{familyStage:true,historyStage:'marked'});
 const uid=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const radiusSnap=(name,sizes)=>{const s=snapshot('site-a',{name,type:'link',props:{text:name,href:'/p/test',target:'_self'}});for(const [scope,borderRadius] of Object.entries(sizes))rootNode(s).responsive[scope]={...rootNode(s).responsive[scope],borderRadius};return s};
 const first=await data(await request({body:{action:'create',snapshot:radiusSnap('Small',{desktop:'0',tablet:'8px',mobile:'12px'})}}));
 const second=await data(await request({body:{action:'create',snapshot:radiusSnap('Large',{desktop:'16px',tablet:'0',mobile:'999px'})}}));
 const bad=await data(await request({body:{action:'create',snapshot:radiusSnap('Percentage',{desktop:'50%'})}}));
 const axis={id:uid(2),label:'Size',values:[{id:uid(3),label:'S'},{id:uid(4),label:'L'},{id:uid(5),label:'XL'}]};
 const family={id:uid(1),name:'Radius CTA',axes:[axis],members:[first,second,bad].map((e,i)=>({componentId:e.id,coordinates:[{axisId:axis.id,valueId:axis.values[i].id}]}))};
 assert.equal((await request({body:{action:'family-registry-save',families:[family],expectedRevision:0}})).status,200);
 const bind=(e,scope)=>({componentId:e.id,masterRevision:e.revision,nodeId:e.snapshot.clipboard.rootIds[0],nodeType:'link',field:scope+'-border-radius'});
 const slots=['desktop','tablet','mobile'].map((scope,i)=>({id:uid(6+i),name:scope+' radius',kind:scope+'-border-radius',bindings:[bind(first,scope),bind(second,scope)]}));
 const save=(chosen,rev=0)=>request({body:{action:'family-slots-save',families:[{familyId:family.id,slots:chosen}],expectedRevision:rev,expectedFamilyRevision:1}});
 await rejects(await save([{...slots[0],bindings:[bind(bad,'desktop')]}]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 await rejects(await save([{...slots[1],bindings:[bind(bad,'tablet')]}]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 await rejects(await save([{...slots[0],bindings:[bind(first,'tablet')]}]),400,'INVALID_COMPONENT_FAMILY_SLOTS');
 assert.equal((await save(slots)).status,200);
 const q={id:second.id,checkpoint:1,familyId:family.id,familyRevision:1,familySourceId:first.id,familySourceRevision:1,familyTargetRevision:1,familySlotRevision:1,familyPinnedRevision:1};
 const point=await data(await request({query:q}));assert.deepEqual(point.familySlotSelection.pairs.map(p=>[p.kind,p.source.field,p.target.field]),['desktop','tablet','mobile'].map(scope=>Array(3).fill(scope+'-border-radius')));
 await rejects(await request({siteId:'site-a',user:'bob',query:q}),403,'SITE_ACCESS_DENIED');
});

test('static SQL family style slot allowlist exactly covers shared finite descriptors and never takes a caller path',async()=>{
 const {FAMILY_SLOT_KINDS,componentFamilyStyleDescriptor}=await import('../public/editor-v2/core/component-family-slot-fields.js');
 const code=readFileSync(new URL('../src/core/component-family-slots.ts',import.meta.url),'utf8'),literal=code.match(/SELECT 1 FROM json_each\('([^']+)'\) sf/);
 assert.ok(literal,'missing fixed server-authored slot allowlist');const actual=JSON.parse(literal[1]);
 const expected=FAMILY_SLOT_KINDS.map(k=>componentFamilyStyleDescriptor(k)).filter(Boolean).map(d=>({kind:d.kind,field:d.field,path:'.responsive.'+d.scope+'.'+d.key}));
 assert.equal(actual.length,24);assert.deepEqual(actual,expected);
 assert.ok(code.includes("json_extract(sf.value,'$.path')"));assert.ok(!code.includes("json_extract(ref.value,'$.path')"));
});

test('font-weight slots verify explicit finite 300–900 values and fixed scope SQL paths',async t=>{
 const {db,request,binding}=await fixture(t,{familyStage:true,historyStage:'marked'});
 const uid=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const weightSnap=(name,sizes)=>{const s=snapshot('site-a',{name,type:'link',props:{text:name,href:'/p/test',target:'_self'}});for(const [scope,fontWeight] of Object.entries(sizes))rootNode(s).responsive[scope]={...rootNode(s).responsive[scope],fontWeight};return s};
 const first=await data(await request({body:{action:'create',snapshot:weightSnap('Small',{desktop:'300',tablet:'400',mobile:'500'})}}));
 const second=await data(await request({body:{action:'create',snapshot:weightSnap('Large',{desktop:'600',tablet:'700',mobile:'900'})}}));
 const bad=await data(await request({body:{action:'create',snapshot:weightSnap('Legacy bold',{desktop:'bold'})}}));
 const axis={id:uid(2),label:'Size',values:[{id:uid(3),label:'S'},{id:uid(4),label:'L'},{id:uid(5),label:'XL'}]};
 const family={id:uid(1),name:'Weight CTA',axes:[axis],members:[first,second,bad].map((e,i)=>({componentId:e.id,coordinates:[{axisId:axis.id,valueId:axis.values[i].id}]}))};
 assert.equal((await request({body:{action:'family-registry-save',families:[family],expectedRevision:0}})).status,200);
 const bind=(e,scope)=>({componentId:e.id,masterRevision:e.revision,nodeId:e.snapshot.clipboard.rootIds[0],nodeType:'link',field:scope+'-font-weight'});
 const slots=['desktop','tablet','mobile'].map((scope,i)=>({id:uid(6+i),name:scope+' weight',kind:scope+'-font-weight',bindings:[bind(first,scope),bind(second,scope)]}));
 const save=(chosen,rev=0)=>request({body:{action:'family-slots-save',families:[{familyId:family.id,slots:chosen}],expectedRevision:rev,expectedFamilyRevision:1}});
 await rejects(await save([{...slots[0],bindings:[bind(bad,'desktop')]}]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 await rejects(await save([{...slots[1],bindings:[bind(bad,'tablet')]}]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 await rejects(await save([{...slots[0],bindings:[bind(first,'tablet')]}]),400,'INVALID_COMPONENT_FAMILY_SLOTS');
 assert.equal((await save(slots)).status,200);
 const q={id:second.id,checkpoint:1,familyId:family.id,familyRevision:1,familySourceId:first.id,familySourceRevision:1,familyTargetRevision:1,familySlotRevision:1,familyPinnedRevision:1};
 const point=await data(await request({query:q}));assert.deepEqual(point.familySlotSelection.pairs.map(p=>[p.kind,p.source.field,p.target.field]),['desktop','tablet','mobile'].map(scope=>Array(3).fill(scope+'-font-weight')));
 await rejects(await request({siteId:'site-a',user:'bob',query:q}),403,'SITE_ACCESS_DENIED');
 const unchangedSlot=()=>db.prepare("SELECT json_extract(value_json,'$.editorComponentFamilySlots') AS value FROM site_scoped_settings WHERE site_id='site-a' AND key='site'").get().value;
 const beforeSlot=unchangedSlot();binding.beforeBatch=()=>db.prepare("UPDATE editor_components SET archived_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE id=?").run(second.id);
 await rejects(await save(slots,1),409,'COMPONENT_FAMILY_SLOTS_CONFLICT');assert.equal(unchangedSlot(),beforeSlot);
});

test('one-master multi-slot map persists one exact registry CAS and rejects every invalid partial binding',async t=>{
 const {db,request}=await fixture(t,{familyStage:true,historyStage:'marked'}),{editComponentFamilySlots}=await import('../public/editor-v2/core/component-family-slots.js');
 const uid=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0'),ownSnap=name=>{const s=snapshot('site-a',{name,type:'link',props:{text:name,href:'/p/test',target:'_self'}});rootNode(s).responsive.mobile={fontWeight:'700'};return s};
 const first=await data(await request({body:{action:'create',snapshot:ownSnap('First')}})),second=await data(await request({body:{action:'create',snapshot:ownSnap('Second')}}));
 const axis={id:uid(2),label:'Size',values:[{id:uid(3),label:'S'},{id:uid(4),label:'L'}]},family={id:uid(1),name:'Map',axes:[axis],members:[first,second].map((e,i)=>({componentId:e.id,coordinates:[{axisId:axis.id,valueId:axis.values[i].id}]}))};
 const priv=async r=>{assert.equal(r.status,200,await r.clone().text());assert.equal(r.headers.get('Cache-Control'),'private, no-store');const v=await r.json();assert.equal(v.ok,true);return v.data};
 const catalog=(await priv(await request({body:{action:'family-registry-save',families:[family],expectedRevision:0}}))).registry;
 const bind=(e,field)=>({componentId:e.id,masterRevision:e.revision,nodeId:e.snapshot.clipboard.rootIds[0],nodeType:'link',field});
 const declared=[['plain-text','text'],['link-url','href'],['mobile-font-weight','mobile-font-weight']].map(([kind,field],i)=>({id:uid(10+i),name:'Slot '+i,kind,bindings:[bind(second,field)]}));
 const post=(families,rev)=>request({body:{action:'family-slots-save',families,expectedRevision:rev,expectedFamilyRevision:catalog.revision}}),initial=(await priv(await post([{familyId:family.id,slots:declared}],0))).registry;
 const assignments=declared.map((slot,i)=>({slotId:slot.id,binding:bind(first,['text','href','mobile-font-weight'][i])})),candidate=editComponentFamilySlots(initial,catalog,{type:'bind-master-map',familyId:family.id,assignments});assert.equal(candidate.revision,2);
 const before=db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-a' AND key='site'").get().value_json,beforeAudit=db.prepare("SELECT count(*) n FROM audit_log").get().n;
 const bad=structuredClone(candidate.families);bad[0].slots[2].bindings[1].nodeId='wrong-node';await rejects(await post(bad,1),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');assert.equal(db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-a' AND key='site'").get().value_json,before);assert.equal(db.prepare("SELECT count(*) n FROM audit_log").get().n,beforeAudit);
 const result=(await priv(await post(candidate.families,1))).registry;assert.deepEqual(result,candidate);assert.equal(db.prepare("SELECT count(*) n FROM audit_log").get().n,beforeAudit+1);
 await rejects(await post(candidate.families,1),409,'COMPONENT_FAMILY_SLOTS_CONFLICT');assert.deepEqual((await priv(await request({query:{familySlots:1}}))).registry,candidate);
});

test('structural surface SQL node and field allowlist matches only six shared typed scope fields',async()=>{
 const {FAMILY_SLOT_KINDS,componentFamilySlotField}=await import('../public/editor-v2/core/component-family-slot-fields.js');
 const code=readFileSync(new URL('../src/core/component-family-slots.ts',import.meta.url),'utf8'),literal=code.match(/json_extract\(ref.value,'\$.nodeType'\) IN \(('section'[^)]+)\) AND json_extract\(sf.value,'\$.field'\) IN \(([^)]+)\)/);
 assert.ok(literal,'missing explicit structural SQL field/node allowlist');const parse=v=>[...v.matchAll(/'([^']+)'/g)].map(m=>m[1]),types=parse(literal[1]),fields=parse(literal[2]);
 assert.deepEqual(types,['section','container','row','columns','flex','grid','stack','group']);assert.equal(fields.length,15);
 for(const type of types)assert.deepEqual(FAMILY_SLOT_KINDS.map(k=>componentFamilySlotField(k,type)).filter(Boolean).sort(),[...fields].sort());
 for(const type of ['root','custom','slot','component','image','card'])assert.equal(FAMILY_SLOT_KINDS.some(k=>componentFamilySlotField(k,type)),false);
});

test('structural authored surface slots admit only fixed background and radius fields across own container masters',async t=>{
 const {db,request}=await fixture(t,{familyStage:true,historyStage:'marked'});const uid=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const surface=(name,bg,r)=>{const s=snapshot('site-a',{name,type:'container',props:{}});rootNode(s).responsive.desktop={backgroundColor:bg,fontWeight:'700'};rootNode(s).responsive.mobile={borderRadius:r};return s};
 const first=await data(await request({body:{action:'create',snapshot:surface('Small','#112233','8px')}})),second=await data(await request({body:{action:'create',snapshot:surface('Large','#445566','16px')}}));
 const axis={id:uid(2),label:'Size',values:[{id:uid(3),label:'S'},{id:uid(4),label:'L'}]},family={id:uid(1),name:'Surface CTA',axes:[axis],members:[first,second].map((e,i)=>({componentId:e.id,coordinates:[{axisId:axis.id,valueId:axis.values[i].id}]}))};
 assert.equal((await request({body:{action:'family-registry-save',families:[family],expectedRevision:0}})).status,200);
 const bind=(e,field)=>({componentId:e.id,masterRevision:e.revision,nodeId:e.snapshot.clipboard.rootIds[0],nodeType:'container',field});
 const slots=['desktop-background-color','mobile-border-radius'].map((kind,i)=>({id:uid(6+i),name:kind,kind,bindings:[bind(first,kind),bind(second,kind)]}));
 const post=(chosen,rev=0)=>request({body:{action:'family-slots-save',families:[{familyId:family.id,slots:chosen}],expectedRevision:rev,expectedFamilyRevision:1}});
 await rejects(await post([{...slots[0],bindings:[{...slots[0].bindings[0],nodeType:'heading'}]}]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 await rejects(await post([{id:uid(8),name:'Forbidden inherited type',kind:'desktop-font-weight',bindings:[bind(first,'desktop-font-weight')]}]),400,'INVALID_COMPONENT_FAMILY_SLOTS');
 await rejects(await post([{id:uid(8),name:'Forbidden implicit scope',kind:'tablet-background-color',bindings:[bind(first,'tablet-background-color')]}]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 const good=await post(slots);assert.equal(good.status,200,await good.clone().text());
 const q={id:second.id,checkpoint:1,familyId:family.id,familyRevision:1,familySourceId:first.id,familySourceRevision:1,familyTargetRevision:1,familySlotRevision:1,familyPinnedRevision:1};const point=await data(await request({query:q}));assert.deepEqual(point.familySlotSelection.pairs.map(p=>[p.kind,p.source.nodeType,p.target.nodeType]),[['desktop-background-color','container','container'],['mobile-border-radius','container','container']]);
 await rejects(await request({siteId:'site-a',user:'bob',query:q}),403,'SITE_ACCESS_DENIED');
});

test('sixteen-slot registry, exact pinned receipt and portable v2 cross-site metadata stay bounded with no seventeenth slot',async t=>{
 const {db,request}=await fixture(t,{familyStage:true,historyStage:'marked'}),{FAMILY_SLOT_KINDS,componentFamilySlotField}=await import('../public/editor-v2/core/component-family-slot-fields.js'),{createComponentFamilyBlueprintV2}=await import('../public/editor-v2/core/component-family-blueprint.js');
 const uid=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0'),priv=async r=>{assert.equal(r.status,200,await r.clone().text());assert.equal(r.headers.get('Cache-Control'),'private, no-store');return (await r.json()).data};
 const snap=(name,n)=>{const s=snapshot('site-a',{name,type:'link',props:{text:name,href:'/p/test',target:'_self'}});for(const [i,scope] of ['desktop','tablet','mobile'].entries())rootNode(s).responsive[scope]={color:'#112233',backgroundColor:'#445566',fontSize:(20+n+i)+'px',borderRadius:(4+n+i)+'px',fontWeight:String(300+i*100)};return s;};
 const first=await data(await request({body:{action:'create',snapshot:snap('A',1)}})),second=await data(await request({body:{action:'create',snapshot:snap('B',2)}}));
 const axis={id:uid(2),label:'Size',values:[{id:uid(3),label:'S'},{id:uid(4),label:'L'}]},family={id:uid(1),name:'Capacity',axes:[axis],members:[first,second].map((e,i)=>({componentId:e.id,coordinates:[{axisId:axis.id,valueId:axis.values[i].id}]}))};
 const catalog=(await priv(await request({body:{action:'family-registry-save',families:[family],expectedRevision:0}}))).registry;
 const kinds=FAMILY_SLOT_KINDS.filter(k=>k!=='link-url'&&!['-border-color','-border-width','-border-style'].some(t=>k.endsWith(t)));assert.equal(kinds.length,16);const bind=(e,kind)=>({componentId:e.id,masterRevision:e.revision,nodeId:e.snapshot.clipboard.rootIds[0],nodeType:'link',field:componentFamilySlotField(kind,'link')});
 const slots=kinds.map((kind,i)=>({id:uid(10+i),name:kind,kind,bindings:[bind(first,kind),bind(second,kind)]}));
 const post=(rows,rev)=>request({body:{action:'family-slots-save',families:[{familyId:family.id,slots:rows}],expectedRevision:rev,expectedFamilyRevision:catalog.revision}});
 const registry=(await priv(await post(slots,0))).registry;assert.equal(registry.families[0].slots.length,16);
 const before=db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-a' AND key='site'").get().value_json;
 await rejects(await post([...slots,{id:uid(30),name:'Extra URL',kind:'link-url',bindings:[bind(first,'link-url'),bind(second,'link-url')]}],1),400,'INVALID_COMPONENT_FAMILY_SLOTS');assert.equal(db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-a' AND key='site'").get().value_json,before);
 const q={id:second.id,checkpoint:1,familyId:family.id,familyRevision:1,familySourceId:first.id,familySourceRevision:1,familyTargetRevision:1,familySlotRevision:1,familyPinnedRevision:1};const point=await data(await request({query:q}));assert.equal(point.familySlotSelection.pairs.length,16);
 const blueprint=createComponentFamilyBlueprintV2(catalog,registry,family.id),foreign=await priv(await request({siteId:'site-b',user:'bob',body:{action:'family-blueprint-v2-import',blueprint,name:'Own 16-slot copy',expectedFamilyRevision:0,expectedSlotRevision:0}}));assert.equal(foreign.registry.families[0].slots.length,16);assert.ok(foreign.registry.families[0].slots.every(s=>s.bindings.length===0));assert.deepEqual(foreign.catalog.families[0].members,[]);assert.ok(foreign.registry.families[0].slots.every(s=>!slots.some(a=>a.id===s.id)));
});

test('v2 family blueprint imports empty slot declarations and family in one exact own CAS without foreign master or prior mutation',async t=>{
 const {request,db,binding}=await fixture(t,{familyStage:true,historyStage:'marked'});const {emptyComponentFamilyRegistry,editComponentFamilyRegistry}=await import('../public/editor-v2/core/component-families.js');const {createComponentFamilyBlueprintV2}=await import('../public/editor-v2/core/component-family-blueprint.js');
 const master=await data(await request({body:{action:'create',snapshot:snapshot('site-a',{name:'Own A',type:'heading',props:{text:'A title'}})}}));let src=editComponentFamilyRegistry(emptyComponentFamilyRegistry(),{type:'create',name:'A family',axisLabel:'Méret',values:['Kicsi','Nagy']}).registry;const f=src.families[0];src=editComponentFamilyRegistry(src,{type:'set-member',familyId:f.id,componentId:master.id,coordinates:[{axisId:f.axes[0].id,valueId:f.axes[0].values[0].id}]}).registry;
 const fsave=await request({body:{action:'family-registry-save',families:src.families,expectedRevision:0}});assert.equal(fsave.status,200);src=(await fsave.json()).data.registry;
 const oldSlot={id:crypto.randomUUID(),name:'Felirat',kind:'plain-text',bindings:[{componentId:master.id,masterRevision:1,nodeId:master.snapshot.clipboard.rootIds[0],nodeType:'heading',field:'text'}]};const slots=await request({body:{action:'family-slots-save',families:[{familyId:f.id,slots:[oldSlot,{id:crypto.randomUUID(),name:'Kerekítés',kind:'mobile-border-radius',bindings:[]}]}],expectedRevision:0,expectedFamilyRevision:1}});assert.equal(slots.status,200,await slots.clone().text());const srcSlots=(await slots.json()).data.registry,bp=createComponentFamilyBlueprintV2(src,srcSlots,f.id);assert.ok(!JSON.stringify(bp).includes(master.id));
 const beforeComponents=db.prepare('SELECT id,component_json,revision FROM editor_components ORDER BY id').all(),beforeHistory=db.prepare('SELECT count(*) n FROM editor_component_revisions').get().n;const post=(blueprint=bp,name='B copy',familyRev=0,slotRev=0,opts={})=>request({siteId:'site-b',user:'bob',...opts,body:{action:'family-blueprint-v2-import',blueprint,name,expectedFamilyRevision:familyRev,expectedSlotRevision:slotRev}});
 const read=async()=>{const r=await request({siteId:'site-b',user:'bob',query:{familySlots:1}});assert.equal(r.status,200);return (await r.json()).data};const before=await read();assert.equal(before.catalog.revision,0);assert.equal(before.registry.revision,0);
 const invalid={...bp,slots:[{...bp.slots[0],bindings:[oldSlot.bindings[0]]}]};await rejects(await post(invalid),400,'INVALID_COMPONENT_FAMILY_SLOTS');assert.deepEqual(await read(),before);
 const r=await post();assert.equal(r.status,200,await r.clone().text());const first=(await r.json()).data;assert.equal(first.catalog.revision,1);assert.equal(first.registry.revision,1);assert.equal(first.catalog.families[0].id,first.familyId);assert.notEqual(first.familyId,f.id);assert.deepEqual(first.catalog.families[0].members,[]);assert.ok(first.registry.families[0].slots.every(s=>s.bindings.length===0));assert.deepEqual(first.registry.families[0].slots.map(s=>({name:s.name,kind:s.kind})),bp.slots);assert.deepEqual(await read(),{siteId:'site-b',catalog:first.catalog,registry:first.registry});
 await rejects(await post(bp,'Duplicate stale',0,1),409,'COMPONENT_FAMILY_SLOTS_CONFLICT');await rejects(await post(bp,'Duplicate stale',1,0),409,'COMPONENT_FAMILY_SLOTS_CONFLICT');assert.deepEqual(await read(),{siteId:'site-b',catalog:first.catalog,registry:first.registry});
 const second=await post(bp,'B copy 2',1,1);assert.equal(second.status,200,await second.clone().text());const secondData=(await second.json()).data;assert.equal(secondData.catalog.revision,2);assert.equal(secondData.registry.revision,2);assert.deepEqual(secondData.catalog.families[0],first.catalog.families[0]);assert.deepEqual(secondData.registry.families[0],first.registry.families[0]);
 await rejects(await post(bp,'B copy 2',2,2),400,'INVALID_COMPONENT_FAMILY_SLOTS');binding.beforeBatch=()=>db.prepare("DELETE FROM site_memberships WHERE site_id='site-b' AND user_id='bob'").run();await rejects(await post(bp,'Revoked B',2,2),403,'SITE_ACCESS_DENIED');
 const a=JSON.parse(db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-a' AND key='site'").get().value_json),b=JSON.parse(db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-b' AND key='site'").get().value_json);assert.deepEqual(a.editorComponentFamilies,src);assert.deepEqual(a.editorComponentFamilySlots,srcSlots);assert.deepEqual(b.editorComponentFamilies,secondData.catalog);assert.deepEqual(b.editorComponentFamilySlots,secondData.registry);assert.deepEqual(db.prepare('SELECT id,component_json,revision FROM editor_components ORDER BY id').all(),beforeComponents);assert.equal(db.prepare('SELECT count(*) n FROM editor_component_revisions').get().n,beforeHistory);assert.equal(db.prepare("SELECT count(*) n FROM audit_log WHERE action='editor-component.family-blueprint.import'").get().n,2);
});

test('border-color slots use own explicit canonical HEX values and exact fixed paths on authored structural masters',async t=>{
 const {db,request,binding}=await fixture(t,{familyStage:true,historyStage:'marked'});
 const uid=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const surface=(name,colors)=>{const s=snapshot('site-a',{name,type:'container',props:{}});for(const [scope,borderColor] of Object.entries(colors))rootNode(s).responsive[scope]={borderColor,borderWidth:'1px',borderStyle:'solid'};return s;};
 const first=await data(await request({body:{action:'create',snapshot:surface('Small',{desktop:'#123456',tablet:'#234567',mobile:'#345678'})}}));
 const second=await data(await request({body:{action:'create',snapshot:surface('Large',{desktop:'#aabbcc',tablet:'#bbccdd',mobile:'#ccddee'})}}));
 const bad=await data(await request({body:{action:'create',snapshot:surface('Transparent',{desktop:'transparent'})}}));
 const axis={id:uid(2),label:'Size',values:[{id:uid(3),label:'S'},{id:uid(4),label:'L'},{id:uid(5),label:'XL'}]};
 const family={id:uid(1),name:'Border surface',axes:[axis],members:[first,second,bad].map((e,i)=>({componentId:e.id,coordinates:[{axisId:axis.id,valueId:axis.values[i].id}]}))};
 assert.equal((await request({body:{action:'family-registry-save',families:[family],expectedRevision:0}})).status,200);
 const bind=(e,scope)=>({componentId:e.id,masterRevision:e.revision,nodeId:e.snapshot.clipboard.rootIds[0],nodeType:'container',field:scope+'-border-color'});
 const scopes=['desktop','tablet','mobile'],slots=scopes.map((scope,i)=>({id:uid(6+i),name:scope+' border',kind:scope+'-border-color',bindings:[bind(first,scope),bind(second,scope)]}));
 const save=(chosen,rev=0)=>request({body:{action:'family-slots-save',families:[{familyId:family.id,slots:chosen}],expectedRevision:rev,expectedFamilyRevision:1}});
 await rejects(await save([{...slots[0],bindings:[bind(bad,'desktop')]}]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 await rejects(await save([{...slots[1],bindings:[bind(bad,'tablet')]}]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');
 await rejects(await save([{...slots[0],bindings:[bind(first,'tablet')]}]),400,'INVALID_COMPONENT_FAMILY_SLOTS');
 const good=await save(slots);assert.equal(good.status,200,await good.clone().text());
 const q={id:second.id,checkpoint:1,familyId:family.id,familyRevision:1,familySourceId:first.id,familySourceRevision:1,familyTargetRevision:1,familySlotRevision:1,familyPinnedRevision:1};
 const point=await data(await request({query:q}));assert.deepEqual(point.familySlotSelection.pairs.map(p=>[p.kind,p.source.nodeType,p.target.nodeType,p.source.field,p.target.field]),scopes.map(scope=>[scope+'-border-color','container','container',scope+'-border-color',scope+'-border-color']));
 await rejects(await request({siteId:'site-a',user:'bob',query:q}),403,'SITE_ACCESS_DENIED');
 const registry=()=>db.prepare("SELECT json_extract(value_json,'$.editorComponentFamilySlots') AS value FROM site_scoped_settings WHERE site_id='site-a' AND key='site'").get().value;
 const before=registry();binding.beforeBatch=()=>db.prepare("UPDATE editor_components SET archived_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE id=?").run(second.id);
 await rejects(await save(slots,1),409,'COMPONENT_FAMILY_SLOTS_CONFLICT');assert.equal(registry(),before);
});

test('component library uses the same-tenant site role matrix instead of legacy global user roles',async t=>{
 const {request,db}=await fixture(t);
 const rows=()=>db.prepare('SELECT * FROM editor_components ORDER BY id').all();
 const audits=()=>db.prepare('SELECT * FROM audit_log ORDER BY id').all();
 const beforeRows=rows(),beforeAudits=audits();

 // Alice is a legacy global admin, but a viewer membership on this tenant
 // cannot read or mutate its component library.
 db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id='site-a' AND user_id='alice'").run();
 await rejects(await request({user:'alice',siteId:'site-a'}),403,'SITE_ACCESS_DENIED');
 await rejects(await request({user:'alice',siteId:'site-a',body:{action:'create',snapshot:snapshot('site-a',{name:'Viewer must not create'})}}),403,'SITE_ACCESS_DENIED');
 assert.deepEqual(rows(),beforeRows,'viewer denial must leave both tenants unchanged');
 assert.deepEqual(audits(),beforeAudits,'viewer denial must not emit an audit record');

 // Bob has a legacy global viewer role but an editor membership on site-b.
 // The tenant grant permits the write, and the result remains in site-b.
 const b=await data(await request({user:'bob',siteId:'site-b',body:{action:'create',snapshot:snapshot('site-b',{name:'Site B editor'})}}));
 assert.equal(b.name,'Site B editor');
 const bList=await data(await request({user:'bob',siteId:'site-b'}));
 assert.ok(bList.items.some(item=>item.id===b.id));

 // A site admin is also allowed, even though the same actor's global role is
 // only editor. Reads and writes for each grant remain tenant-scoped.
 db.prepare("UPDATE site_memberships SET role='admin' WHERE site_id='site-a' AND user_id='both'").run();
 const a=await data(await request({user:'both',siteId:'site-a',body:{action:'create',snapshot:snapshot('site-a',{name:'Site A admin'})}}));
 assert.equal(a.name,'Site A admin');
 const aList=await data(await request({user:'both',siteId:'site-a'}));
 assert.ok(aList.items.some(item=>item.id===a.id));
 assert.ok(!aList.items.some(item=>item.id===b.id),'site-a must not expose site-b library rows');
 assert.ok(!bList.items.some(item=>item.id===a.id),'site-b must not expose site-a library rows');

 // A global admin with no active membership receives no implicit tenant grant.
 const isolatedRows=rows(),isolatedAudits=audits();
 await rejects(await request({user:'no-grant',siteId:'site-a'}),403,'SITE_ACCESS_DENIED');
 await rejects(await request({user:'no-grant',siteId:'site-a',body:{action:'create',snapshot:snapshot('site-a',{name:'No grant must not create'})}}),403,'SITE_ACCESS_DENIED');
 assert.deepEqual(rows(),isolatedRows,'missing membership must not mutate either tenant');
 assert.deepEqual(audits(),isolatedAudits,'missing membership must not emit an audit record');
});

test('border width and style slots admit only six explicit finite per-scope fields with exact pinned own master receipts',async t=>{
 const {db,request,binding}=await fixture(t,{familyStage:true,historyStage:'marked'});const uid=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const surface=(name,values)=>{const s=snapshot('site-a',{name,type:'container',props:{}});for(const [scope,value] of Object.entries(values))rootNode(s).responsive[scope]={...value,borderColor:'#123456'};return s;};
 const first=await data(await request({body:{action:'create',snapshot:surface('Small',{desktop:{borderWidth:'0',borderStyle:'none'},tablet:{borderWidth:'8px',borderStyle:'solid'},mobile:{borderWidth:'128px',borderStyle:'double'}})}}));
 const second=await data(await request({body:{action:'create',snapshot:surface('Large',{desktop:{borderWidth:'1px',borderStyle:'dotted'},tablet:{borderWidth:'16px',borderStyle:'dashed'},mobile:{borderWidth:'64px',borderStyle:'solid'}})}}));
 const bad=await data(await request({body:{action:'create',snapshot:surface('Out of slot bound',{desktop:{borderWidth:'129px'}})}}));
 const axis={id:uid(2),label:'Size',values:[{id:uid(3),label:'S'},{id:uid(4),label:'L'},{id:uid(5),label:'XL'}]};const family={id:uid(1),name:'Border control',axes:[axis],members:[first,second,bad].map((e,i)=>({componentId:e.id,coordinates:[{axisId:axis.id,valueId:axis.values[i].id}]}))};
 assert.equal((await request({body:{action:'family-registry-save',families:[family],expectedRevision:0}})).status,200);
 const bind=(e,kind)=>({componentId:e.id,masterRevision:e.revision,nodeId:e.snapshot.clipboard.rootIds[0],nodeType:'container',field:kind});const kinds=['desktop','tablet','mobile'].flatMap(scope=>['border-width','border-style'].map(suffix=>scope+'-'+suffix));const slots=kinds.map((kind,i)=>({id:uid(6+i),name:kind,kind,bindings:[bind(first,kind),bind(second,kind)]}));
 const save=(chosen,rev=0)=>request({body:{action:'family-slots-save',families:[{familyId:family.id,slots:chosen}],expectedRevision:rev,expectedFamilyRevision:1}});
 await rejects(await save([{...slots[0],bindings:[bind(bad,'desktop-border-width')]}]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');await rejects(await save([{...slots[1],bindings:[bind(bad,'desktop-border-style')]}]),409,'COMPONENT_FAMILY_SLOT_BINDING_UNAVAILABLE');await rejects(await save([{...slots[0],bindings:[bind(first,'desktop-border-style')]}]),400,'INVALID_COMPONENT_FAMILY_SLOTS');
 const good=await save(slots);assert.equal(good.status,200,await good.clone().text());const q={id:second.id,checkpoint:1,familyId:family.id,familyRevision:1,familySourceId:first.id,familySourceRevision:1,familyTargetRevision:1,familySlotRevision:1,familyPinnedRevision:1};const point=await data(await request({query:q}));assert.deepEqual(point.familySlotSelection.pairs.map(p=>[p.kind,p.source.nodeType,p.target.nodeType,p.source.field,p.target.field]),kinds.map(k=>[k,'container','container',k,k]));await rejects(await request({siteId:'site-a',user:'bob',query:q}),403,'SITE_ACCESS_DENIED');
 const registry=()=>db.prepare("SELECT json_extract(value_json,'$.editorComponentFamilySlots') AS value FROM site_scoped_settings WHERE site_id='site-a' AND key='site'").get().value;const before=registry();binding.beforeBatch=()=>db.prepare("UPDATE editor_components SET archived_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE id=?").run(second.id);await rejects(await save(slots,1),409,'COMPONENT_FAMILY_SLOTS_CONFLICT');assert.equal(registry(),before);
});
