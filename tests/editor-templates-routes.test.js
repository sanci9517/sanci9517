import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { adminEditorTemplatesRoute } from "../src/routes/admin/editor-templates.ts";
import { hashSessionToken, hashTenantSessionToken, generateTenantSessionToken } from "../src/core/auth/session.ts";
import { createDocument, createNode, createPage } from "../public/editor-v2/core/schema.js";

const migration = readFileSync(new URL("../scripts/pending/0066_editor_site_template_library.sql",import.meta.url),"utf8");
const memberships = readFileSync(new URL("../scripts/pending/0026_site_memberships.sql",import.meta.url),"utf8");
const base="https://creator.test/api/admin/editor-templates";
const uuidA="11111111-1111-4111-8111-111111111111",uuidB="22222222-2222-4222-8222-222222222222",uuidOther="33333333-3333-4333-8333-333333333333";

async function fixture(t,{withSchema=true,membershipEnforced=true}={}){
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT NOT NULL,name TEXT NOT NULL);
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
 CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
 CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE);
 CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,title TEXT NOT NULL,slug TEXT NOT NULL,description TEXT NOT NULL,content_json TEXT NOT NULL,archived_at TEXT);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 CREATE TABLE media(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,mime_type TEXT NOT NULL,archived_at TEXT);
 CREATE TABLE forms(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,status TEXT NOT NULL,published_version INTEGER);
 INSERT INTO sites VALUES('site-a','active','A'),('site-b','active','B'),('site-default','active','First');
 INSERT INTO site_domains VALUES('a.creator.test','site-a','verified','2026-01-01'),('b.creator.test','site-b','verified','2026-01-01');
 INSERT INTO users VALUES('alice','alice@example.test','Alice','admin',1),('bob','bob@example.test','Bob','editor',1),('charlie','charlie@example.test','Charlie','editor',1);
 `);
 db.exec(memberships);
 db.exec("INSERT INTO site_memberships(site_id,user_id,role) VALUES('site-a','alice','editor'),('site-a','charlie','editor'),('site-b','bob','editor')");
 for(const user of ["alice","bob","charlie"])db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(await hashSessionToken(user),user,"2999-01-01T00:00:00.000Z");
 if(withSchema){db.exec(migration);db.prepare("INSERT INTO d1_migrations(name) VALUES('0066_editor_site_template_library.sql')").run();}
 const page=createPage({id:uuidA,name:"Forrás",slug:"forras",description:"Leírás"});
 const child=createNode("text",{name:"Bemutatkozás",parentId:page.rootId,props:{text:"Saját tartalom"}});page.nodes[child.id]=child;page.nodes[page.rootId].children=[child.id];
 const document=createDocument(page,{modern:true});document.siteId="site-a";
 db.prepare("INSERT INTO pages VALUES(?,?,?,?,?,?,NULL)").run(uuidA,"site-a","Forrás","forras","Leírás",JSON.stringify(document));
 const firstPage=createPage({id:uuidB,name:"Első alkotó oldala",slug:"elso",description:"Első webhely"});
 const firstDocument=createDocument(firstPage,{modern:true});firstDocument.siteId="site-default";
 db.prepare("INSERT INTO pages VALUES(?,?,?,?,?,?,NULL)").run(uuidB,"site-default","Első alkotó oldala","elso","Első webhely",JSON.stringify(firstDocument));
 const otherPage=createPage({id:uuidOther,name:"Forrás",slug:"forras",description:"Másik alkotó"});
 const otherDocument=createDocument(otherPage,{modern:true});otherDocument.siteId="site-b";
 db.prepare("INSERT INTO pages VALUES(?,?,?,?,?,?,NULL)").run(uuidOther,"site-b","Forrás","forras","Másik alkotó",JSON.stringify(otherDocument));
 let beforeBatch=null,afterRead=null;
 const binding={prepare(sql){const statement=db.prepare(sql);let params=[];const result={bind(...values){params=values;return result;},async first(){const row=statement.get(...params)??null;if(afterRead)afterRead(sql);return row;},async all(){const results=statement.all(...params);if(afterRead)afterRead(sql);return {results};},_run(){return {meta:{changes:Number(statement.run(...params).changes)}};},async run(){return result._run();}};return result;},async batch(statements){const interleave=beforeBatch;beforeBatch=null;if(interleave)interleave();db.exec("BEGIN");try{const result=statements.map(item=>item._run());db.exec("COMMIT");return result;}catch(e){db.exec("ROLLBACK");throw e;}}};
 const env={DB:binding,SITE_MEMBERSHIP_ENFORCEMENT:membershipEnforced?"enabled":"disabled"};
 const request=async({siteId="site-a",user="alice",method="GET",query={},body,headers={},origin=new URL(base).origin,token=user}={})=>{
  const url=new URL("/api/admin/editor-templates",origin);if(method==="GET"||Object.keys(query).length){url.searchParams.set("expectedOwnerId",user);url.searchParams.set("expectedSiteId",siteId);for(const[k,v]of Object.entries(query))url.searchParams.set(k,String(v));}
  const reqHeaders={...(user?{Cookie:`sanci9517_session=${token}`}:{})};
  if(method!=="GET")Object.assign(reqHeaders,{Origin:origin,"Content-Type":"application/json"});Object.assign(reqHeaders,headers);
  return adminEditorTemplatesRoute(new Request(url,{method,headers:reqHeaders,...(method!=="GET"?{body:JSON.stringify({expectedOwnerId:user,expectedSiteId:siteId,...body})}:{})}),env,siteId);
 };
 return {db,env,request,document,interleaveAfterLibraryRead(mutation){afterRead=sql=>{if(/FROM editor_templates WHERE site_id=\?/.test(sql)){afterRead=null;mutation();}};},interleaveBeforeNextBatch(mutation){beforeBatch=mutation;},revokeBeforeNextBatch(){beforeBatch=()=>db.prepare("DELETE FROM site_memberships WHERE site_id='site-default' AND user_id='alice'").run();}};
}
async function data(response){assert.equal(response.headers.get("Cache-Control"),"no-store");const payload=await response.json();assert.equal(response.status,200,JSON.stringify(payload));assert.equal(payload.ok,true);return payload.data;}
async function reject(response,status,code){assert.equal(response.status,status);const payload=await response.json();assert.equal(payload.ok,false);assert.equal(payload.error.code,code);}

test("saved page-template library uses an authenticated editor grant, validates owner/site, and fails closed before migration",async t=>{
 const {request,db}=await fixture(t,{withSchema:false});
 await reject(await request({user:""}),401,"UNAUTHORIZED");
 await reject(await request({siteId:"site-b",user:"alice"}),403,"SITE_ACCESS_DENIED");
 await reject(await request({query:{expectedSiteId:"site-b"}}),409,"TEMPLATE_SITE_CHANGED");
 await reject(await request({method:"POST",body:{action:"create",sourcePageId:uuidA,name:"Sablon"}}),503,"TEMPLATE_LIBRARY_UNAVAILABLE");
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name='editor_templates'").get().n,0);
});

test("page templates are server-snapshotted, site-local, revisioned and always archived rather than deleted",async t=>{
 const {request,db}=await fixture(t);
 const created=await data(await request({method:"POST",body:{action:"create",sourcePageId:uuidA,name:"  Saját oldal  ",description:"Kezdőoldal",category:"creator"}}));
 assert.equal(created.name,"Saját oldal");assert.equal(created.templateVersion,1);assert.equal(created.revision,1);assert.equal(created.siteId,"site-a");
 const list=await data(await request());assert.equal(list.items.length,1);assert.equal(list.items[0].id,created.id);assert.equal("document" in list.items[0],false,"library list never returns large page snapshots");
 const detail=await data(await request({query:{id:created.id}}));assert.equal(detail.document.siteId,"site-a");assert.equal(detail.document.pages[uuidA].metadata.sanciPublicRoute,undefined);
 const charliePrivateList=await data(await request({user:"charlie"}));assert.deepEqual(charliePrivateList.items,[],"another member of the same site cannot see a user-private template");
 await reject(await request({user:"charlie",query:{id:created.id}}),404,"TEMPLATE_NOT_FOUND");
 await reject(await request({user:"charlie",method:"POST",body:{action:"rename",id:created.id,expectedRevision:1,name:"Más tulajdona"}}),404,"TEMPLATE_NOT_FOUND");
 const shared=await data(await request({method:"POST",body:{action:"create",sourcePageId:uuidA,name:"Közös sablon",visibilityScope:"site"}}));
 assert.equal(shared.visibilityScope,"site");
 const charlieSharedList=await data(await request({user:"charlie"}));assert.deepEqual(charlieSharedList.items.map(item=>item.id),[shared.id],"explicitly site-shared templates are available to authorized site members");
 const charlieShared=await data(await request({user:"charlie",query:{id:shared.id}}));assert.equal(charlieShared.visibilityScope,"site");assert.equal(charlieShared.document.siteId,"site-a");
 await reject(await request({siteId:"site-b",user:"bob",query:{id:shared.id}}),404,"TEMPLATE_NOT_FOUND");
 await reject(await request({siteId:"site-b",user:"bob",query:{id:created.id}}),404,"TEMPLATE_NOT_FOUND");
 await reject(await request({siteId:"site-b",user:"bob",method:"POST",body:{action:"create",sourcePageId:uuidA,name:"Duplicate"}}),404,"TEMPLATE_SOURCE_NOT_FOUND");
 await reject(await request({method:"POST",body:{action:"create",sourcePageId:uuidA,name:"Saját oldal"}}),409,"TEMPLATE_NAME_EXISTS");
 const renamed=await data(await request({method:"POST",body:{action:"rename",id:created.id,expectedRevision:1,name:"Átnevezett"}}));assert.equal(renamed.revision,2);assert.equal(renamed.name,"Átnevezett");assert.equal(renamed.archivedAt,null,"renaming must not report an archived template");
 await reject(await request({method:"POST",body:{action:"archive",id:created.id,expectedRevision:1}}),409,"TEMPLATE_REVISION_CONFLICT");
 const archived=await data(await request({method:"POST",body:{action:"archive",id:created.id,expectedRevision:2}}));assert.ok(archived.archivedAt);assert.equal(archived.revision,3);
 const activeAfterArchive=await data(await request()),archivedList=await data(await request({query:{archived:"1"}}));assert.deepEqual(activeAfterArchive.items.map(item=>item.id),[shared.id]);assert.deepEqual(archivedList.items.map(item=>item.id),[created.id]);
 const restored=await data(await request({method:"POST",body:{action:"restore",id:created.id,expectedRevision:3}}));assert.equal(restored.archivedAt,null);assert.equal(restored.revision,4);
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_templates").get().n,2);
 assert.deepEqual(db.prepare("SELECT action FROM audit_log ORDER BY rowid").all().map(row=>row.action),["editor-template.create","editor-template.create","editor-template.rename","editor-template.archive","editor-template.restore"]);
});

test("template refresh replaces only the saved snapshot with revision CAS and same-site membership fencing",async t=>{
 const {request,db}=await fixture(t);
 const own=await data(await request({method:"POST",body:{action:"create",sourcePageId:uuidA,name:"Saját pillanatkép"}}));
 const before=await data(await request({query:{id:own.id}}));
 const source=JSON.parse(db.prepare("SELECT content_json FROM pages WHERE id=?").get(uuidA).content_json);
 const textNode=Object.values(source.pages[uuidA].nodes).find(node=>node.type==="text");
 textNode.props.text="Új, mentett változat";
 db.prepare("UPDATE pages SET content_json=? WHERE id=? AND site_id=?").run(JSON.stringify(source),uuidA,"site-a");
 const refreshed=await data(await request({method:"POST",body:{action:"update",id:own.id,expectedRevision:1,sourcePageId:uuidA}}));
 assert.deepEqual({revision:refreshed.revision,templateVersion:refreshed.templateVersion,schemaVersion:refreshed.schemaVersion},{revision:2,templateVersion:2,schemaVersion:before.schemaVersion});
 const after=await data(await request({query:{id:own.id}}));
 assert.equal(Object.values(after.document.pages[uuidA].nodes).find(node=>node.type==="text").props.text,"Új, mentett változat");
 assert.equal(after.templateVersion,2);
 assert.equal(after.document.pages[uuidA].metadata.sanciPublicRoute,undefined);
 await reject(await request({method:"POST",body:{action:"update",id:own.id,expectedRevision:1,sourcePageId:uuidA}}),409,"TEMPLATE_REVISION_CONFLICT");
 await reject(await request({user:"charlie",method:"POST",body:{action:"update",id:own.id,expectedRevision:2,sourcePageId:uuidA}}),404,"TEMPLATE_NOT_FOUND");

 const shared=await data(await request({method:"POST",body:{action:"create",sourcePageId:uuidA,name:"Webhelyi pillanatkép",visibilityScope:"site"}}));
 const sharedRefresh=await data(await request({user:"charlie",method:"POST",body:{action:"update",id:shared.id,expectedRevision:1,sourcePageId:uuidA}}));
 assert.deepEqual({revision:sharedRefresh.revision,templateVersion:sharedRefresh.templateVersion},{revision:2,templateVersion:2});
 assert.deepEqual(db.prepare("SELECT action FROM audit_log ORDER BY rowid").all().map(row=>row.action),["editor-template.create","editor-template.update","editor-template.create","editor-template.update"]);
 assert.equal(db.prepare("SELECT content_json FROM pages WHERE id=?").get(uuidA).content_json,JSON.stringify(source),"refresh snapshots a saved source page but does not mutate that page");
});

test("site-shared templates duplicate into a private, version-one snapshot for the current member only",async t=>{
 const {request,db}=await fixture(t);
 const shared=await data(await request({method:"POST",body:{action:"create",sourcePageId:uuidA,name:"Csapatminta",description:"Első alkotó",category:"creator",visibilityScope:"site"}}));
 const sourceBefore=await data(await request({query:{id:shared.id}}));
 const copied=await data(await request({user:"charlie",method:"POST",body:{action:"duplicate",id:shared.id,expectedRevision:shared.revision,name:"Saját kezdőlap"}}));
 assert.deepEqual({siteId:copied.siteId,sourceId:copied.sourceId,visibilityScope:copied.visibilityScope,name:copied.name,templateVersion:copied.templateVersion,revision:copied.revision},{siteId:"site-a",sourceId:shared.id,visibilityScope:"user",name:"Saját kezdőlap",templateVersion:1,revision:1});
 assert.notEqual(copied.id,shared.id,"a duplicate has its own immutable resource identity");
 const memberList=await data(await request({user:"charlie"}));
 assert.deepEqual(new Set(memberList.items.map(item=>item.id)),new Set([shared.id,copied.id]),"the member sees the explicitly shared source and their private copy");
 const sourceAfter=await data(await request({query:{id:shared.id}}));
 const copyDetail=await data(await request({user:"charlie",query:{id:copied.id}}));
 assert.deepEqual(sourceAfter,sourceBefore,"copying never updates the original site-shared template");
 assert.deepEqual(copyDetail.document,sourceBefore.document,"the same-site copy retains its valid Page Model dependencies");
 await reject(await request({user:"alice",query:{id:copied.id}}),404,"TEMPLATE_NOT_FOUND");
 await reject(await request({siteId:"site-b",user:"bob",method:"POST",body:{action:"duplicate",id:shared.id,expectedRevision:shared.revision,name:"Másik webhely másolata"}}),404,"TEMPLATE_NOT_FOUND");
 await reject(await request({user:"charlie",method:"POST",body:{action:"duplicate",id:shared.id,expectedRevision:shared.revision,name:"Saját kezdőlap"}}),409,"TEMPLATE_NAME_EXISTS");
 await data(await request({method:"POST",body:{action:"update",id:shared.id,expectedRevision:shared.revision,sourcePageId:uuidA}}));
 await reject(await request({user:"charlie",method:"POST",body:{action:"duplicate",id:shared.id,expectedRevision:shared.revision,name:"Stale copy"}}),409,"TEMPLATE_REVISION_CONFLICT");
 assert.deepEqual(db.prepare("SELECT action,entity_id FROM audit_log ORDER BY rowid").all().map(row=>row.action),["editor-template.create","editor-template.duplicate","editor-template.update"]);
 assert.equal(db.prepare("SELECT visibility_scope FROM editor_templates WHERE id=?").get(copied.id).visibility_scope,"user");
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_templates WHERE site_id='site-b'").get().n,0,"cross-site IDs cannot copy or expose the source template");
});

test("sharing a private template creates an explicit detached site copy visible only to that site's members",async t=>{
 const {request,db}=await fixture(t);
 const own=await data(await request({method:"POST",body:{action:"create",sourcePageId:uuidA,name:"Eredeti privát",description:"Saját bemutatkozás",category:"creator"}}));
 await data(await request({method:"POST",body:{action:"update",id:own.id,expectedRevision:1,sourcePageId:uuidA}}));
 const before=await data(await request({query:{id:own.id}}));
 const pageBefore=db.prepare("SELECT content_json FROM pages WHERE id=?").get(uuidA).content_json;
 const rowBefore=db.prepare("SELECT * FROM editor_templates WHERE id=?").get(own.id);
 const share={action:"share",id:own.id,expectedRevision:2,name:" Eredeti privát "};
 await reject(await request({user:"charlie",method:"POST",body:share}),404,"TEMPLATE_NOT_FOUND");
 await reject(await request({user:"bob",siteId:"site-b",method:"POST",body:share}),404,"TEMPLATE_NOT_FOUND");
 await reject(await request({method:"POST",body:{...share,expectedRevision:1}}),409,"TEMPLATE_REVISION_CONFLICT");
 await reject(await request({method:"POST",body:{...share,expectedOwnerId:"charlie"}}),409,"TEMPLATE_OWNER_CHANGED");
 await reject(await request({method:"POST",body:{...share,expectedSiteId:"site-b"}}),409,"TEMPLATE_SITE_CHANGED");
 await reject(await request({method:"POST",body:share,headers:{Origin:"https://other.test"}}),403,"INVALID_ORIGIN");
 await reject(await request({method:"POST",body:{...share,visibilityScope:"public"}}),400,"INVALID_TEMPLATE_ACTION");
 await reject(await request({method:"POST",body:{...share,name:" "}}),400,"INVALID_TEMPLATE_NAME");
 await reject(await request({method:"POST",body:{...share,name:"X".repeat(161)}}),400,"INVALID_TEMPLATE_NAME");
 assert.deepEqual((await data(await request({user:"charlie"}))).items,[]);
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,2);

 // A template with the same logical name in a different site's shared
 // library must not block this site, or become visible here.
 const insert=db.prepare(`INSERT INTO editor_templates (id,site_id,owner_user_id,visibility_scope,name,description,category,template_version,revision,schema_version,template_json,created_by,updated_by,created_at,updated_at)
 SELECT ?,'site-b','bob','site',name,description,category,1,1,schema_version,json_set(template_json,'$.siteId','site-b','$.document.siteId','site-b','$.templateVersion',1),'bob','bob',created_at,updated_at FROM editor_templates WHERE id=?`);
 const foreignId=crypto.randomUUID();insert.run(foreignId,own.id);
 const shared=await data(await request({method:"POST",body:share}));
 assert.notEqual(shared.id,own.id);
 assert.deepEqual({sourceId:shared.sourceId,siteId:shared.siteId,visibilityScope:shared.visibilityScope,name:shared.name,description:shared.description,category:shared.category,templateVersion:shared.templateVersion,revision:shared.revision,archivedAt:shared.archivedAt},{sourceId:own.id,siteId:"site-a",visibilityScope:"site",name:"Eredeti privát",description:"Saját bemutatkozás",category:"creator",templateVersion:1,revision:1,archivedAt:null});
 assert.equal("ownerUserId" in shared,false);assert.equal("document" in shared,false);
 assert.deepEqual((await data(await request({user:"charlie"}))).items.map(item=>item.id),[shared.id]);
 assert.deepEqual((await data(await request({user:"bob",siteId:"site-b"}))).items.map(item=>item.id),[foreignId]);
 assert.deepEqual((await data(await request({user:"charlie",query:{id:shared.id}}))).document,before.document);
 await reject(await request({user:"charlie",query:{id:own.id}}),404,"TEMPLATE_NOT_FOUND");
 await reject(await request({user:"bob",siteId:"site-b",query:{id:shared.id}}),404,"TEMPLATE_NOT_FOUND");
 await reject(await request({method:"POST",body:share}),409,"TEMPLATE_NAME_EXISTS");
 await reject(await request({method:"POST",body:{...share,id:shared.id,expectedRevision:1,name:"Új megosztás"}}),409,"TEMPLATE_SOURCE_NOT_PRIVATE");
 await reject(await request({user:"charlie",method:"POST",body:{...share,id:shared.id,expectedRevision:1,name:"Új megosztás"}}),409,"TEMPLATE_SOURCE_NOT_PRIVATE");
 assert.deepEqual(await data(await request({query:{id:own.id}})),before);
 assert.deepEqual(db.prepare("SELECT * FROM editor_templates WHERE id=?").get(own.id),rowBefore,"sharing preserves every column of the private source");
 assert.equal(db.prepare("SELECT content_json FROM pages WHERE id=?").get(uuidA).content_json,pageBefore,"sharing does not save or publish pages");
 assert.deepEqual({...db.prepare("SELECT user_id,action,entity_id,metadata_json FROM audit_log ORDER BY rowid DESC LIMIT 1").get()},{user_id:"alice",action:"editor-template.share",entity_id:shared.id,metadata_json:JSON.stringify({siteId:"site-a",revision:1})});
});

test("private-to-site copy rechecks source revision and ownership, membership, and both site library limits",async t=>{
 const {request,db,interleaveBeforeNextBatch}=await fixture(t);
 const own=await data(await request({method:"POST",body:{action:"create",sourcePageId:uuidA,name:"Privát forrás"}}));
 const share={action:"share",id:own.id,expectedRevision:1,name:"Webhelymásolat"};
 interleaveBeforeNextBatch(()=>db.prepare("UPDATE editor_templates SET revision=2 WHERE id=?").run(own.id));
 await reject(await request({method:"POST",body:share}),409,"TEMPLATE_REVISION_CONFLICT");
 interleaveBeforeNextBatch(()=>db.prepare("UPDATE editor_templates SET owner_user_id='charlie' WHERE id=?").run(own.id));
 await reject(await request({method:"POST",body:{...share,expectedRevision:2}}),404,"TEMPLATE_NOT_FOUND");
 db.prepare("UPDATE editor_templates SET owner_user_id='alice' WHERE id=?").run(own.id);
 interleaveBeforeNextBatch(()=>db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id='site-a' AND user_id='alice'").run());
 await reject(await request({method:"POST",body:{...share,expectedRevision:2}}),403,"SITE_ACCESS_DENIED");
 db.prepare("UPDATE site_memberships SET role='editor' WHERE site_id='site-a' AND user_id='alice'").run();
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_templates").get().n,1);
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,1);
 const seed=db.prepare(`INSERT INTO editor_templates (id,site_id,owner_user_id,visibility_scope,name,description,category,template_version,revision,schema_version,template_json,created_by,updated_by,created_at,updated_at,archived_at)
 SELECT ?,site_id,'charlie','site',?,'','page',1,1,schema_version,template_json,'charlie','charlie',created_at,updated_at,? FROM editor_templates WHERE id=?`);
 for(let i=0;i<99;i++)seed.run(crypto.randomUUID(),`Közös ${i}`,null,own.id);
 const firstCopy=await data(await request({method:"POST",body:{...share,expectedRevision:2}}));
 await reject(await request({method:"POST",body:{...share,expectedRevision:2,name:"Túl sok aktív"}}),409,"TEMPLATE_LIBRARY_LIMIT");
 await data(await request({method:"POST",body:{action:"archive",id:firstCopy.id,expectedRevision:1}}));
 for(let i=0;i<100;i++)seed.run(crypto.randomUUID(),`Archivált ${i}`,"2026-01-01T00:00:00Z",own.id);
 await reject(await request({method:"POST",body:{...share,expectedRevision:2,name:"Túl sok összesen"}}),409,"TEMPLATE_LIBRARY_LIMIT");
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_templates WHERE site_id='site-a' AND visibility_scope='site'").get().n,200);
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_templates WHERE site_id='site-a' AND visibility_scope='site' AND archived_at IS NULL").get().n,99);
 assert.deepEqual(db.prepare("SELECT action FROM audit_log ORDER BY rowid").all().map(row=>row.action),["editor-template.create","editor-template.share","editor-template.archive"]);
});

test("sharing revalidates the saved template's media and visible form dependencies against the active site",async t=>{
 const {request,db,document}=await fixture(t);
 const mediaId=crypto.randomUUID(),formId=crypto.randomUUID();
 db.prepare("INSERT INTO media VALUES(?,'site-a','image/png',NULL)").run(mediaId);
 db.prepare("INSERT INTO forms VALUES(?,'site-a','published',1)").run(formId);
 const page=document.pages[uuidA];
 const image=createNode("image",{parentId:page.rootId,props:{assetId:mediaId}});
 const form=createNode("form",{parentId:page.rootId,props:{formId,formBindingVersion:1}});
 page.nodes[image.id]=image;page.nodes[form.id]=form;page.nodes[page.rootId].children.push(image.id,form.id);
 db.prepare("UPDATE pages SET content_json=? WHERE id=?").run(JSON.stringify(document),uuidA);
 const own=await data(await request({method:"POST",body:{action:"create",sourcePageId:uuidA,name:"Forrás függőségekkel"}}));
 const share={action:"share",id:own.id,expectedRevision:1,name:"Webhelymásolat"};
 db.prepare("UPDATE media SET archived_at=CURRENT_TIMESTAMP WHERE id=?").run(mediaId);
 await reject(await request({method:"POST",body:share}),409,"TEMPLATE_DEPENDENCY_UNAVAILABLE");
 db.prepare("UPDATE media SET archived_at=NULL,site_id='site-b' WHERE id=?").run(mediaId);
 await reject(await request({method:"POST",body:share}),409,"TEMPLATE_DEPENDENCY_UNAVAILABLE");
 db.prepare("UPDATE media SET site_id='site-a' WHERE id=?").run(mediaId);
 db.prepare("UPDATE forms SET status='archived' WHERE id=?").run(formId);
 await reject(await request({method:"POST",body:share}),409,"TEMPLATE_DEPENDENCY_UNAVAILABLE");
 db.prepare("UPDATE forms SET status='published',site_id='site-b' WHERE id=?").run(formId);
 await reject(await request({method:"POST",body:share}),409,"TEMPLATE_DEPENDENCY_UNAVAILABLE");
 db.prepare("UPDATE forms SET site_id='site-a' WHERE id=?").run(formId);
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_templates").get().n,1);
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,1);
 const shared=await data(await request({method:"POST",body:share}));
 const copied=await data(await request({user:"charlie",query:{id:shared.id}}));
 assert.equal(copied.document.pages[uuidA].nodes[image.id].props.assetId,mediaId);
 assert.equal(copied.document.pages[uuidA].nodes[form.id].props.formId,formId);
});

test("template metadata editing is revisioned, tenant scoped and never mutates the saved Page Model",async t=>{
 const {request,db}=await fixture(t);
 const own=await data(await request({method:"POST",body:{action:"create",sourcePageId:uuidA,name:"Saját sablon",description:"Első leírás",category:"page"}}));
 const other=await data(await request({method:"POST",body:{action:"create",sourcePageId:uuidA,name:"Foglalt név"}}));
 const old=await data(await request({query:{id:own.id}}));
 const beforePage=db.prepare("SELECT content_json FROM pages WHERE id=?").get(uuidA).content_json;
 const beforeSnapshot=db.prepare("SELECT template_json FROM editor_templates WHERE id=?").get(own.id).template_json;
 const edit={action:"metadata",id:own.id,expectedRevision:own.revision,name:" Új név ",description:"  Első sor\nMásodik sor  ",category:"landing"};
 await reject(await request({user:"charlie",method:"POST",body:edit}),404,"TEMPLATE_NOT_FOUND");
 await reject(await request({siteId:"site-b",user:"bob",method:"POST",body:edit}),404,"TEMPLATE_NOT_FOUND");
 await reject(await request({method:"POST",body:{...edit,expectedOwnerId:"charlie"}}),409,"TEMPLATE_OWNER_CHANGED");
 await reject(await request({method:"POST",body:{...edit,expectedSiteId:"site-b"}}),409,"TEMPLATE_SITE_CHANGED");
 await reject(await request({method:"POST",body:edit,headers:{Origin:"https://other.test"}}),403,"INVALID_ORIGIN");
 for(const [fields,code] of [
   [{name:"   "},"INVALID_TEMPLATE_NAME"], [{name:"<script>"},"INVALID_TEMPLATE_NAME"],
   [{description:42},"INVALID_TEMPLATE_DESCRIPTION"], [{description:"\u0000"},"INVALID_TEMPLATE_DESCRIPTION"],
   [{description:"x".repeat(501)},"INVALID_TEMPLATE_DESCRIPTION"], [{category:"invalid"},"INVALID_TEMPLATE_CATEGORY"],
   [{category:null},"INVALID_TEMPLATE_CATEGORY"], [{visibilityScope:"site"},"INVALID_TEMPLATE_ACTION"],
   [{sourcePageId:uuidA},"INVALID_TEMPLATE_ACTION"]
 ])await reject(await request({method:"POST",body:{...edit,...fields}}),400,code);
 await reject(await request({method:"POST",body:{...edit,name:other.name}}),409,"TEMPLATE_NAME_EXISTS");
 assert.deepEqual(await data(await request({query:{id:own.id}})),old,"rejected metadata requests leave the template unchanged");
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,2,"only successful mutations can write an audit row");
 const changed=await data(await request({method:"POST",body:edit}));
 assert.deepEqual({name:changed.name,description:changed.description,category:changed.category,revision:changed.revision,templateVersion:changed.templateVersion,archivedAt:changed.archivedAt,scope:changed.visibilityScope},{name:"Új név",description:"Első sor\nMásodik sor",category:"landing",revision:2,templateVersion:1,archivedAt:null,scope:"user"});
 assert.equal("document" in changed,false);
 assert.equal("ownerUserId" in changed,false);
 assert.deepEqual(await data(await request({query:{id:own.id}})),{...changed,document:old.document});
 assert.equal(db.prepare("SELECT template_json FROM editor_templates WHERE id=?").get(own.id).template_json,beforeSnapshot,"metadata edit is not a new template content version");
 assert.equal(db.prepare("SELECT content_json FROM pages WHERE id=?").get(uuidA).content_json,beforePage,"metadata edit cannot save or publish a page");
 await reject(await request({method:"POST",body:edit}),409,"TEMPLATE_REVISION_CONFLICT");
 await data(await request({method:"POST",body:{action:"archive",id:own.id,expectedRevision:2}}));
 await reject(await request({method:"POST",body:{...edit,expectedRevision:3}}),404,"TEMPLATE_NOT_FOUND");

 const shared=await data(await request({method:"POST",body:{action:"create",sourcePageId:uuidA,name:"Közös metaadat",visibilityScope:"site"}}));
 const sharedEdit={...edit,id:shared.id,expectedRevision:shared.revision,description:"",category:"other"};
 await reject(await request({siteId:"site-b",user:"bob",method:"POST",body:sharedEdit}),404,"TEMPLATE_NOT_FOUND");
 const byMember=await data(await request({method:"POST",user:"charlie",body:sharedEdit}));
 assert.equal(byMember.visibilityScope,"site","metadata edit does not change library visibility");
 assert.equal(byMember.description,"");
 assert.equal(byMember.category,"other");
 const sharedAudit=db.prepare("SELECT user_id,action,metadata_json FROM audit_log WHERE entity_id=? ORDER BY rowid DESC LIMIT 1").get(shared.id);
 assert.deepEqual({user:sharedAudit.user_id,action:sharedAudit.action,metadata:JSON.parse(sharedAudit.metadata_json)},{user:"charlie",action:"editor-template.metadata",metadata:{siteId:"site-a",revision:2}},"the authorized member and revision are audited without copying metadata text");
 db.prepare("UPDATE editor_templates SET revision=2147483647 WHERE id=?").run(shared.id);
 await reject(await request({method:"POST",body:{...sharedEdit,expectedRevision:2147483647}}),409,"TEMPLATE_REVISION_LIMIT");
});

test("shared template metadata edits fence concurrent revision and role changes",async t=>{
 const {request,db,interleaveBeforeNextBatch}=await fixture(t);
 const shared=await data(await request({method:"POST",body:{action:"create",sourcePageId:uuidA,name:"Közös",visibilityScope:"site"}}));
 const edit={action:"metadata",id:shared.id,expectedRevision:1,name:"Felülírás",description:"Nem alkalmazható",category:"landing"};
 interleaveBeforeNextBatch(()=>db.prepare("UPDATE editor_templates SET description='Egyidejű módosítás',revision=2 WHERE id=?").run(shared.id));
 await reject(await request({user:"charlie",method:"POST",body:edit}),409,"TEMPLATE_REVISION_CONFLICT");
 const newer=db.prepare("SELECT * FROM editor_templates WHERE id=?").get(shared.id);
 assert.equal(newer.description,"Egyidejű módosítás");assert.equal(newer.revision,2);assert.equal(newer.name,"Közös");
 interleaveBeforeNextBatch(()=>db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id='site-a' AND user_id='charlie'").run());
 await reject(await request({user:"charlie",method:"POST",body:{...edit,expectedRevision:2}}),403,"SITE_ACCESS_DENIED");
 assert.deepEqual(db.prepare("SELECT * FROM editor_templates WHERE id=?").get(shared.id),newer,"a role-revoked in-flight edit cannot modify any shared template field");
 await reject(await request({user:"charlie",method:"POST",body:{...edit,expectedRevision:2}}),403,"SITE_ACCESS_DENIED");
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,1,"concurrent-conflict and role-denied writes leave no audit entries");
});

test("the first creator's default-site template writes recheck membership inside the atomic D1 batch",async t=>{
 const {request,db,revokeBeforeNextBatch}=await fixture(t);
 revokeBeforeNextBatch();
 await reject(await request({siteId:"site-default",user:"alice",method:"POST",body:{action:"create",sourcePageId:uuidB,name:"Must fail after revoke"}}),403,"SITE_ACCESS_DENIED");
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_templates").get().n,0,"revocation before the INSERT means no template is created");
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,0,"a denied atomic write does not create an audit row");

 db.prepare("INSERT INTO site_memberships(site_id,user_id,role,status) VALUES('site-default','alice','admin','active') ON CONFLICT(site_id,user_id) DO UPDATE SET role=excluded.role,status=excluded.status").run();
 const created=await data(await request({siteId:"site-default",user:"alice",method:"POST",body:{action:"create",sourcePageId:uuidB,name:"Allowed while member"}}));
 assert.equal(created.siteId,"site-default");
 revokeBeforeNextBatch();
 await reject(await request({siteId:"site-default",user:"alice",method:"POST",body:{action:"archive",id:created.id,expectedRevision:1}}),403,"SITE_ACCESS_DENIED");
 assert.equal(db.prepare("SELECT archived_at FROM editor_templates WHERE id=?").get(created.id).archived_at,null,"revocation before the UPDATE preserves the active template");
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,1,"only the successful create is audited");
 db.prepare("INSERT INTO site_memberships(site_id,user_id,role,status) VALUES('site-default','alice','admin','active') ON CONFLICT(site_id,user_id) DO UPDATE SET role=excluded.role,status=excluded.status").run();
 revokeBeforeNextBatch();
 await reject(await request({siteId:"site-default",user:"alice",method:"POST",body:{action:"update",id:created.id,expectedRevision:1,sourcePageId:uuidB}}),403,"SITE_ACCESS_DENIED");
 assert.equal(db.prepare("SELECT template_version FROM editor_templates WHERE id=?").get(created.id).template_version,1,"revocation before the snapshot UPDATE preserves the prior version");
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,1,"a denied update does not append an audit row");
 db.prepare("INSERT INTO site_memberships(site_id,user_id,role,status) VALUES('site-default','alice','admin','active') ON CONFLICT(site_id,user_id) DO UPDATE SET role=excluded.role,status=excluded.status").run();
 const before=db.prepare("SELECT * FROM editor_templates WHERE id=?").get(created.id);
 revokeBeforeNextBatch();
 await reject(await request({siteId:"site-default",user:"alice",method:"POST",body:{action:"metadata",id:created.id,expectedRevision:1,name:"Denied",description:"Denied",category:"campaign"}}),403,"SITE_ACCESS_DENIED");
 assert.deepEqual(db.prepare("SELECT * FROM editor_templates WHERE id=?").get(created.id),before,"revocation before the metadata update preserves the entire template");
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,1,"the denied metadata edit does not append an audit row");
});

test("template routes never bypass the first creator membership fence in legacy mode",async t=>{
 const {request,db,revokeBeforeNextBatch}=await fixture(t,{membershipEnforced:false});
 const created=await data(await request({siteId:"site-default",method:"POST",body:{action:"create",sourcePageId:uuidB,name:"First member"}}));
 const before=db.prepare("SELECT * FROM editor_templates WHERE id=?").get(created.id);
 revokeBeforeNextBatch();
 await reject(await request({siteId:"site-default",method:"POST",body:{action:"metadata",id:created.id,expectedRevision:1,name:"Denied",description:"Denied",category:"campaign"}}),403,"SITE_ACCESS_DENIED");
 assert.deepEqual(db.prepare("SELECT * FROM editor_templates WHERE id=?").get(created.id),before);
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,1);
 db.prepare("INSERT INTO site_memberships(site_id,user_id,role,status) VALUES('site-default','alice','admin','active') ON CONFLICT(site_id,user_id) DO UPDATE SET role=excluded.role,status=excluded.status").run();
 revokeBeforeNextBatch();
 await reject(await request({siteId:"site-default",method:"POST",body:{action:"share",id:created.id,expectedRevision:1,name:"Denied shared copy"}}),403,"SITE_ACCESS_DENIED");
 assert.deepEqual(db.prepare("SELECT * FROM editor_templates WHERE id=?").get(created.id),before);
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_templates").get().n,1);
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,1);
});

test("every template mutation fences the exact initiating browser session and live site grant",async t=>{
 for(const [siteId,user,sourcePageId] of [["site-a","alice",uuidA],["site-b","bob",uuidOther],["site-default","alice",uuidB]])await t.test(siteId,async t=>{
  const {request,db,interleaveBeforeNextBatch}=await fixture(t,{membershipEnforced:false});
  const call=body=>request({siteId,user,method:"POST",body});
  const foreign=siteId==="site-b"?{siteId:"site-a",user:"alice",sourcePageId:uuidA}:{siteId:"site-b",user:"bob",sourcePageId:uuidOther};
  await data(await request({siteId:foreign.siteId,user:foreign.user,method:"POST",body:{action:"create",sourcePageId:foreign.sourcePageId,name:"Same logical template"}}));
  const own=await data(await call({action:"create",sourcePageId,name:"Same logical template"}));
  const archived=await data(await call({action:"create",sourcePageId,name:"Archived source"}));
  await data(await call({action:"archive",id:archived.id,expectedRevision:1}));
  const hash=await hashSessionToken(user),otherHash=await hashSessionToken(user+"-independent-session");
  db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(otherHash,user,"2999-01-01");
  const role=db.prepare("SELECT role FROM site_memberships WHERE site_id=? AND user_id=?").get(siteId,user).role;
  const reset=()=>{
   db.prepare("UPDATE site_memberships SET role=?,status='active' WHERE site_id=? AND user_id=?").run(role,siteId,user);
   db.prepare("UPDATE sites SET status='active' WHERE id=?").run(siteId);
   db.prepare("UPDATE users SET is_active=1 WHERE id=?").run(user);
   db.prepare("INSERT INTO sessions VALUES(?,?,?) ON CONFLICT(token_hash) DO UPDATE SET user_id=excluded.user_id,expires_at=excluded.expires_at").run(hash,user,"2999-01-01");
  };
  const races=[
   ["logout while another session remains valid",()=>db.prepare("DELETE FROM sessions WHERE token_hash=?").run(hash),401,"UNAUTHORIZED"],
   ["expiry",()=>db.prepare("UPDATE sessions SET expires_at='2000-01-01' WHERE token_hash=?").run(hash),401,"UNAUTHORIZED"],
   ["session assigned to another actor",()=>db.prepare("UPDATE sessions SET user_id=? WHERE token_hash=?").run(user==="alice"?"bob":"alice",hash),401,"UNAUTHORIZED"],
   ["role downgrade",()=>db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id=?").run(siteId,user),403,"SITE_ACCESS_DENIED"],
   ["membership revocation",()=>db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id=? AND user_id=?").run(siteId,user),403,"SITE_ACCESS_DENIED"],
   ["site archived",()=>db.prepare("UPDATE sites SET status='archived' WHERE id=?").run(siteId),403,"SITE_ACCESS_DENIED"],
   ["actor deactivated",()=>db.prepare("UPDATE users SET is_active=0 WHERE id=?").run(user),403,"SITE_ACCESS_DENIED"]
  ];
  const actions=[
   {action:"create",sourcePageId,name:"New template"},
   {action:"update",id:own.id,expectedRevision:1,sourcePageId},
   {action:"duplicate",id:own.id,expectedRevision:1,name:"New duplicate"},
   {action:"share",id:own.id,expectedRevision:1,name:"New site share"},
   {action:"rename",id:own.id,expectedRevision:1,name:"New name"},
   {action:"metadata",id:own.id,expectedRevision:1,name:"New metadata",description:"Never stored",category:"landing"},
   {action:"archive",id:own.id,expectedRevision:1},
   {action:"restore",id:archived.id,expectedRevision:2}
  ];
  const state=()=>({templates:db.prepare("SELECT * FROM editor_templates ORDER BY id").all(),pages:db.prepare("SELECT * FROM pages ORDER BY id").all(),audit:db.prepare("SELECT * FROM audit_log ORDER BY id").all()});
  const before=state();
  for(const body of actions)for(const [race,trigger,status,code] of races){
   reset();interleaveBeforeNextBatch(trigger);
   await reject(await call(body),status,code);
   assert.deepEqual(state(),before,`${body.action}: ${race} cannot modify any tenant's template, page or audit`);
  }
  reset();assert.equal((await data(await call({action:"rename",id:own.id,expectedRevision:1,name:"Authorized rename"}))).revision,2);
  assert.equal((await data(await call({action:"restore",id:archived.id,expectedRevision:2}))).revision,3);
 });
});

test("active and archived template list/detail reads deny an in-flight session or role loss",async t=>{
 const {db,request,interleaveAfterLibraryRead}=await fixture(t);
 const active=await data(await request({method:"POST",body:{action:"create",sourcePageId:uuidA,name:"Private readable"}}));
 const archive=await data(await request({method:"POST",body:{action:"create",sourcePageId:uuidA,name:"Private archive"}}));
 await data(await request({method:"POST",body:{action:"archive",id:archive.id,expectedRevision:1}}));
 const hash=await hashSessionToken("alice");
 for(const query of [{},{id:active.id},{archived:"1"},{archived:"1",id:archive.id}])for(const [trigger,status,code] of [
  [()=>db.prepare("DELETE FROM sessions WHERE token_hash=?").run(hash),401,"UNAUTHORIZED"],
  [()=>db.prepare("UPDATE sessions SET expires_at='2000-01-01' WHERE token_hash=?").run(hash),401,"UNAUTHORIZED"],
  [()=>db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id='site-a' AND user_id='alice'").run(),403,"SITE_ACCESS_DENIED"]
 ]){
  db.prepare("INSERT INTO sessions VALUES(?,?,?) ON CONFLICT(token_hash) DO UPDATE SET expires_at=excluded.expires_at").run(hash,"alice","2999-01-01");
  db.prepare("UPDATE site_memberships SET role='editor' WHERE site_id='site-a' AND user_id='alice'").run();
  interleaveAfterLibraryRead(trigger);
  await reject(await request({query}),status,code);
 }
});

test("tenant-bound template cookies reject copied/forged hosts and recheck verified domain at read and write",async t=>{
 const {db,env,request,interleaveAfterLibraryRead,interleaveBeforeNextBatch}=await fixture(t);
 Object.assign(env,{SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_HOST_BINDINGS:JSON.stringify({"a.creator.test":"site-a","b.creator.test":"site-b"})});
 db.prepare("INSERT INTO site_memberships(site_id,user_id,role) VALUES('site-b','alice','editor')").run();
 const token=generateTenantSessionToken(),origin="https://a.creator.test",bOrigin="https://b.creator.test";
 const hash=await hashTenantSessionToken(token,"site-a",new Request(origin));
 db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(hash,"alice","2999-01-01");
 const context={token,origin};
 const entry=await data(await request({...context,method:"POST",body:{action:"create",sourcePageId:uuidA,name:"Bound tenant"}}));
 await reject(await request({...context,siteId:"site-b",origin:bOrigin}),401,"UNAUTHORIZED");
 await reject(await request({...context,origin:bOrigin}),401,"UNAUTHORIZED");
 await reject(await request({...context,origin:"https://spoof.creator.test"}),401,"UNAUTHORIZED");
 const snapshot=()=>({rows:db.prepare("SELECT * FROM editor_templates ORDER BY id").all(),audit:db.prepare("SELECT * FROM audit_log ORDER BY id").all()});
 const before=snapshot();
 const reassign=()=>db.prepare("UPDATE site_domains SET site_id='site-b' WHERE hostname='a.creator.test'").run();
 const restore=()=>db.prepare("UPDATE site_domains SET site_id='site-a' WHERE hostname='a.creator.test'").run();
 interleaveBeforeNextBatch(reassign);
 await reject(await request({...context,method:"POST",body:{action:"rename",id:entry.id,expectedRevision:1,name:"Denied"}}),403,"SITE_ACCESS_DENIED");
 assert.deepEqual(snapshot(),before);
 restore();
 interleaveAfterLibraryRead(reassign);
 await reject(await request({...context,query:{id:entry.id}}),403,"SITE_ACCESS_DENIED");
 restore();
 assert.equal((await data(await request({...context,query:{id:entry.id}}))).id,entry.id);
});

// EDT-041 / DSN-015: transfer is same-site data-only, private on import.
test('page template JSON export/import is owner-scoped, remapped, and creates a new private snapshot only',async t=>{
 const {request,db}=await fixture(t);
 const source=await data(await request({method:'POST',body:{action:'create',sourcePageId:uuidA,name:'Mentett oldal',description:'Teszt',category:'creator'}}));
 const before=db.prepare('SELECT * FROM editor_templates WHERE id=?').get(source.id);
 const pagesBefore=db.prepare('SELECT * FROM pages ORDER BY id').all();
 await reject(await request({user:'charlie',query:{id:source.id,export:1}}),404,'TEMPLATE_NOT_FOUND');
 await reject(await request({siteId:'site-b',user:'bob',query:{id:source.id,export:1}}),404,'TEMPLATE_NOT_FOUND');
 await reject(await request({query:{export:1}}),400,'INVALID_TEMPLATE_QUERY');
 const exported=await data(await request({query:{id:source.id,export:1}}));
 assert.equal(exported.id,source.id);assert.equal(exported.revision,1);
 assert.deepEqual(Object.keys(exported.manifest).sort(),['category','description','document','format','name','schemaVersion','siteId','version']);
 const manifest=exported.manifest,doc=manifest.document,page=doc.pages[doc.activePageId];
 assert.notEqual(page.id,uuidA);assert.equal(page.status,'draft');assert.equal(page.settings.templateId,null);assert.equal(page.metadata.canonical,'');
 assert.ok(!JSON.stringify(manifest).includes(source.id));assert.ok(!JSON.stringify(manifest).includes('alice'));
 assert.equal(Object.values(page.nodes).find(node=>node.type==='text').props.text,'Saját tartalom');
 const importBody={action:'import',manifest,name:'Saját fájlmásolat'};
 await reject(await request({siteId:'site-b',user:'bob',method:'POST',body:importBody}),400,'TEMPLATE_TRANSFER_UNSUPPORTED');
 const imported=await data(await request({method:'POST',body:importBody}));
 assert.notEqual(imported.id,source.id);assert.deepEqual([imported.visibilityScope,imported.revision,imported.templateVersion,imported.name],['user',1,1,'Saját fájlmásolat']);
 const stored=await data(await request({query:{id:imported.id}}));
 assert.notEqual(stored.document.activePageId,doc.activePageId);assert.ok(Object.keys(stored.document.pages[stored.document.activePageId].nodes).every(id=>!Object.hasOwn(page.nodes,id)));
 await reject(await request({user:'charlie',query:{id:imported.id}}),404,'TEMPLATE_NOT_FOUND');
 await reject(await request({method:'POST',body:importBody}),409,'TEMPLATE_NAME_EXISTS');
 const shared=await data(await request({method:'POST',body:{action:'share',id:source.id,expectedRevision:1,name:'Megosztott oldal'}}));
 const siteManifest=(await data(await request({user:'charlie',query:{id:shared.id,export:1}}))).manifest;
 const memberImport=await data(await request({user:'charlie',method:'POST',body:{action:'import',name:'Saját fájlmásolat',manifest:siteManifest}}));
 assert.equal(memberImport.visibilityScope,'user');await reject(await request({query:{id:memberImport.id}}),404,'TEMPLATE_NOT_FOUND');
 await data(await request({method:'POST',body:{action:'archive',id:source.id,expectedRevision:1}}));
 await reject(await request({query:{id:source.id,export:1}}),404,'TEMPLATE_NOT_FOUND');
 assert.equal((await data(await request({query:{id:source.id,export:1,archived:1}}))).revision,2);
 const after=db.prepare('SELECT * FROM editor_templates WHERE id=?').get(source.id);
 assert.equal(after.template_json,before.template_json);assert.deepEqual(db.prepare('SELECT * FROM pages ORDER BY id').all(),pagesBefore);
 assert.deepEqual(db.prepare("SELECT action,user_id FROM audit_log ORDER BY rowid").all().map(row=>[row.action,row.user_id]),[['editor-template.create','alice'],['editor-template.import','alice'],['editor-template.share','alice'],['editor-template.import','charlie'],['editor-template.archive','alice']]);
});

test('cross-site portable template file can only create a detached private copy without site dependencies',async t=>{
 const {request,db}=await fixture(t);
 const source=await data(await request({method:"POST",body:{action:"create",sourcePageId:uuidA,name:"Megosztható kezdőlap",category:"creator"}}));
 const sourcePageCount=db.prepare("SELECT COUNT(*) AS n FROM pages").get().n;
 const exported=await data(await request({query:{id:source.id,export:1,portable:1}}));
 assert.equal(exported.transferScope,"portable");assert.equal(exported.manifest.transferScope,"portable");assert.equal(exported.manifest.siteId,"*");assert.equal(exported.manifest.document.siteId,"*");
 const imported=await data(await request({siteId:"site-b",user:"bob",method:"POST",body:{action:"import",manifest:exported.manifest,name:"Saját kezdőlap"}}));
 assert.equal(imported.siteId,"site-b");assert.equal(imported.visibilityScope,"user");
 const target=await data(await request({siteId:"site-b",user:"bob",query:{id:imported.id}}));assert.equal(target.document.siteId,"site-b");assert.notEqual(target.document.activePageId,exported.manifest.document.activePageId);
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_templates WHERE site_id='site-a'").get().n,1);assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_templates WHERE site_id='site-b'").get().n,1);
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM pages").get().n,sourcePageCount,"import does not mutate either site's pages");
 const unsafe=structuredClone(exported.manifest),page=unsafe.document.pages[unsafe.document.activePageId],node=createNode("button",{name:"Másik tenant médiatára",parentId:page.rootId,props:{text:"Megnyitás",href:"/media/12345678-1234-4234-8234-123456789012"}});page.nodes[node.id]=node;page.nodes[page.rootId].children.push(node.id);
 await reject(await request({siteId:"site-b",user:"bob",method:"POST",body:{action:"import",manifest:unsafe,name:"Nem vihető át"}}),400,"TEMPLATE_TRANSFER_UNSUPPORTED");
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_templates WHERE site_id='site-b'").get().n,1,"rejected import has no target-side write");
});

test('page-template imports reject foreign dependencies, raw code, credentials, malformed envelopes and authority races',async t=>{
 const {request,db,interleaveBeforeNextBatch,interleaveAfterLibraryRead}=await fixture(t);
 const source=await data(await request({method:'POST',body:{action:'create',sourcePageId:uuidA,name:'Mentett oldal'}}));
 const manifest=(await data(await request({query:{id:source.id,export:1}}))).manifest;
 const post=(m,name='Import')=>request({method:'POST',body:{action:'import',manifest:m,name}});
 const mutate=fn=>{const m=structuredClone(manifest);fn(m,m.document.pages[m.document.activePageId]);return m;};
 for(const m of [mutate(m=>m.siteId='site-b'),mutate(m=>m.schemaVersion=2),mutate(m=>m.ownerUserId='alice'),mutate((m,p)=>p.settings.customCode.head='alert(1)'),mutate((m,p)=>p.metadata.sessionToken='secret'),mutate((m,p)=>p.metadata.sanciPublicRoute='/p/other'),mutate((m,p)=>p.nodes[Object.keys(p.nodes).find(id=>id!==p.rootId)].props.token='private'),mutate((m,p)=>p.nodes[Object.keys(p.nodes).find(id=>id!==p.rootId)].props.text='<script>alert(1)</script>'),mutate((m,p)=>Object.defineProperty(p.nodes[p.rootId].props,'__proto__',{value:{polluted:true},enumerable:true}))])await reject(await post(m),400,'TEMPLATE_TRANSFER_UNSUPPORTED');
 const mediaId='44444444-4444-4444-8444-444444444444',formId='55555555-5555-4555-8555-555555555555';
 db.prepare('INSERT INTO media VALUES(?,?,?,NULL)').run(mediaId,'site-b','image/png');
 db.prepare('INSERT INTO forms VALUES(?,?,?,1)').run(formId,'site-b','published');
 const withMedia=mutate((m,p)=>{const node=createNode('image',{name:'Kép',parentId:p.rootId,metadata:{contentVersion:1},props:{assetId:mediaId}});p.nodes[node.id]=node;p.nodes[p.rootId].children.push(node.id)});
 const withForeignUrl=mutate((m,p)=>{const node=createNode('button',{name:'Külső média',parentId:p.rootId,metadata:{contentVersion:1},props:{text:'Kép',href:`https://b.creator.test/media/${mediaId}`}});p.nodes[node.id]=node;p.nodes[p.rootId].children.push(node.id)});
 const withForm=mutate((m,p)=>{const node=createNode('form',{name:'Űrlap',parentId:p.rootId,metadata:{contentVersion:1},props:{formId,formBindingVersion:1},visibility:{desktop:false,tablet:false,mobile:false}});p.nodes[node.id]=node;p.nodes[p.rootId].children.push(node.id)});
 await reject(await post(withMedia),409,'TEMPLATE_DEPENDENCY_UNAVAILABLE');await reject(await post(withForeignUrl),409,'TEMPLATE_DEPENDENCY_UNAVAILABLE');await reject(await post(withForm),409,'TEMPLATE_DEPENDENCY_UNAVAILABLE');
 db.prepare("UPDATE media SET site_id='site-a' WHERE id=?").run(mediaId);db.prepare("UPDATE forms SET site_id='site-a' WHERE id=?").run(formId);
 interleaveBeforeNextBatch(()=>db.prepare("UPDATE media SET archived_at='2026-12-08' WHERE id=?").run(mediaId));await reject(await post(withMedia),409,'TEMPLATE_DEPENDENCY_UNAVAILABLE');
 interleaveBeforeNextBatch(()=>db.prepare("UPDATE forms SET status='archived' WHERE id=?").run(formId));await reject(await post(withForm),409,'TEMPLATE_DEPENDENCY_UNAVAILABLE');
 interleaveBeforeNextBatch(()=>db.prepare("DELETE FROM site_memberships WHERE site_id='site-a' AND user_id='alice'").run());
 const revoked=await post(manifest);assert.equal(revoked.status,403);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM editor_templates').get().n,1);
 db.exec("INSERT INTO site_memberships(site_id,user_id,role) VALUES('site-a','alice','editor')");
 interleaveAfterLibraryRead(()=>db.prepare("UPDATE sessions SET expires_at='2000-01-01' WHERE user_id='alice'").run());
 const deniedExport=await request({query:{id:source.id,export:1}});assert.equal(deniedExport.status,401);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n,1,'refused imports and export have no audit side effect');
});

test('portable page templates retain active same-site media/forms, normalize aliases, and bound import requests',async t=>{
 const {request,db}=await fixture(t);
 const source=await data(await request({method:'POST',body:{action:'create',sourcePageId:uuidA,name:'Mentett oldal'}}));
 const manifest=(await data(await request({query:{id:source.id,export:1}}))).manifest;
 const page=manifest.document.pages[manifest.document.activePageId],root=page.nodes[page.rootId];
 const mediaId='44444444-4444-4444-8444-444444444444',formId='55555555-5555-4555-8555-555555555555';
 db.prepare('INSERT INTO media VALUES(?,?,?,NULL)').run(mediaId,'site-a','image/png');db.prepare('INSERT INTO forms VALUES(?,?,?,1)').run(formId,'site-a','published');
 for(const node of [createNode('image',{name:'Kép',parentId:root.id,metadata:{contentVersion:1},props:{src:`https://a.creator.test/media/${mediaId}`}}),createNode('form',{name:'Űrlap',parentId:root.id,metadata:{contentVersion:1},props:{formId,formBindingVersion:1}})]){page.nodes[node.id]=node;root.children.push(node.id)}
 const imported=await data(await request({method:'POST',body:{action:'import',manifest,name:'Média és űrlap'}}));
 const stored=(await data(await request({query:{id:imported.id}}))).document,nodes=Object.values(stored.pages[stored.activePageId].nodes);
 assert.equal(nodes.find(n=>n.type==='image').props.src,`/media/${mediaId}`);assert.equal(nodes.find(n=>n.type==='form').props.formId,formId);
 await reject(await request({method:'POST',body:{action:'import',name:'Too large',manifest:{...manifest,description:'x'.repeat(210000)}}}),413,'REQUEST_TOO_LARGE');
 await reject(await request({method:'POST',body:{action:'rename',name:'x'.repeat(9000),id:source.id,expectedRevision:1}}),413,'REQUEST_TOO_LARGE');
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM editor_templates').get().n,2);
});


test("create/update from a saved page refuse stale source bytes when media usage changes before commit",async t=>{
 const {request,db,document,interleaveBeforeNextBatch}=await fixture(t);
 const original=JSON.stringify(document);
 const own=await data(await request({method:'POST',body:{action:'create',sourcePageId:uuidA,name:'Preserved template'}}));
 const old=db.prepare('SELECT * FROM editor_templates WHERE id=?').get(own.id);
 const mediaId=crypto.randomUUID();
 db.prepare("INSERT INTO media VALUES(?,'site-a','image/png',NULL)").run(mediaId);
 const page=document.pages[uuidA],node=createNode('image',{parentId:page.rootId,props:{assetId:mediaId}});
 page.nodes[node.id]=node;page.nodes[page.rootId].children.push(node.id);
 const withMedia=JSON.stringify(document);
 const setPage=bytes=>db.prepare('UPDATE pages SET content_json=? WHERE id=?').run(bytes,uuidA);
 const archiveRace=()=>{setPage(original);db.prepare("UPDATE media SET archived_at='2026-12-08' WHERE id=?").run(mediaId);};
 setPage(withMedia);interleaveBeforeNextBatch(archiveRace);
 await reject(await request({method:'POST',body:{action:'create',sourcePageId:uuidA,name:'Stale create'}}),409,'TEMPLATE_SOURCE_CHANGED');
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM editor_templates').get().n,1);
 db.prepare('UPDATE media SET archived_at=NULL WHERE id=?').run(mediaId);
 setPage(withMedia);interleaveBeforeNextBatch(archiveRace);
 await reject(await request({method:'POST',body:{action:'update',id:own.id,expectedRevision:1,sourcePageId:uuidA}}),409,'TEMPLATE_SOURCE_CHANGED');
 assert.deepEqual(db.prepare('SELECT * FROM editor_templates WHERE id=?').get(own.id),old);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n,1,'CAS failures never audit rejected snapshots');
 // A metadata-only edit also invalidates the resolved source snapshot.
 interleaveBeforeNextBatch(()=>db.prepare("UPDATE pages SET title='New title' WHERE id=?").run(uuidA));
 await reject(await request({method:'POST',body:{action:'create',sourcePageId:uuidA,name:'Stale metadata'}}),409,'TEMPLATE_SOURCE_CHANGED');
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM editor_templates').get().n,1);
});

 test("generated Editor page IDs work for template create/update and still enforce tenant scope",async t=>{
 const {db,request}=await fixture(t);
 const id="page_"+uuidA;
 const page=createPage({id,name:"Generated source",slug:"generated-source"});
 const child=createNode("text",{name:"Generated text",parentId:page.rootId,props:{text:"QA"}});page.nodes[child.id]=child;page.nodes[page.rootId].children=[child.id];
 const document=createDocument(page,{modern:true});document.siteId="site-a";
 db.prepare("INSERT INTO pages VALUES(?,?,?,?,?,?,NULL)").run(id,"site-a","Generated source","generated-source","",JSON.stringify(document));
 const created=await data(await request({method:"POST",body:{action:"create",sourcePageId:id,name:"Generated page template"}}));assert.equal(created.revision,1);
 const updated=await data(await request({method:"POST",body:{action:"update",id:created.id,expectedRevision:1,sourcePageId:id}}));assert.equal(updated.revision,2);
 await reject(await request({siteId:"site-b",user:"bob",method:"POST",body:{action:"create",sourcePageId:id,name:"Wrong site"}}),404,"TEMPLATE_SOURCE_NOT_FOUND");
 await reject(await request({method:"POST",body:{action:"create",sourcePageId:"page_invalid",name:"Invalid"}}),400,"INVALID_TEMPLATE_SOURCE");
 });

 test("template save explains missing binding and unpublished forms without changing the saved page",async t=>{
 const {db,request,document}=await fixture(t);
 const page=document.pages[uuidA],formId=crypto.randomUUID();
 const form=createNode("form",{parentId:page.rootId,props:{}});page.nodes[form.id]=form;page.nodes[page.rootId].children.push(form.id);
 const saveSource=()=>db.prepare("UPDATE pages SET content_json=? WHERE id=?").run(JSON.stringify(document),uuidA);
 const body={action:"create",sourcePageId:uuidA,name:"QA form template"};
 const check=async pattern=>{const before=db.prepare("SELECT content_json FROM pages WHERE id=?").get(uuidA).content_json;const response=await request({method:"POST",body});assert.equal(response.status,409);const payload=await response.json();assert.equal(payload.error.code,"TEMPLATE_DEPENDENCY_UNAVAILABLE");assert.match(payload.error.message,pattern);assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_templates").get().n,0);assert.equal(db.prepare("SELECT content_json FROM pages WHERE id=?").get(uuidA).content_json,before);};
 saveSource();await check(/nincs érvényes űrlap hozzárendelve/);
 form.props.formId=formId;form.props.formBindingVersion=1;saveSource();
 db.prepare("INSERT INTO forms VALUES(?,'site-a','draft',NULL)").run(formId);await check(/nincs publikálva vagy nem érhető el/);
 db.prepare("UPDATE forms SET status='published',published_version=1 WHERE id=?").run(formId);
 const result=await data(await request({method:"POST",body}));assert.equal(result.visibilityScope,"user");
 });

test('local explicitly enabled authored scope V2 saved template own-site export import and fresh identities',async t=>{
 const mode=process.env.YOUFREELY_LOCAL_AUTHORED_FIXTURE;if(!['1','freeze'].includes(mode))return t.skip('isolated fixture only, production remains OFF');const {AUTHORED_BREAKPOINTS_READY,AUTHORED_BREAKPOINTS_READ_READY}=await import('../src/core/authored-breakpoint-security.ts');assert.equal(AUTHORED_BREAKPOINTS_READY,mode==='1');assert.equal(AUTHORED_BREAKPOINTS_READ_READY,true);const {authoredBreakpointId,DEFAULT_AUTHORED_BREAKPOINTS}=await import('../public/editor-v2/core/authored-breakpoint-registry.js'),{request,db,document}=await fixture(t),custom=authoredBreakpointId('81000000-0000-4000-8000-000000000001'),page=document.pages[uuidA];page.settings.authoredBreakpoints={version:1,scopes:[...DEFAULT_AUTHORED_BREAKPOINTS.scopes.map(item=>({...item})),{id:custom,label:'Small',maxWidth:480}]};const node=page.nodes[page.nodes[page.rootId].children[0]];node.responsive[custom]={color:'#abcdef'};db.prepare('UPDATE pages SET content_json=? WHERE id=?').run(JSON.stringify(document),uuidA);if(mode==='freeze'){const id='81100000-0000-4000-8000-000000000001',now='2026-12-29T12:00:00Z',raw=JSON.stringify({siteId:'site-a',templateVersion:1,schemaVersion:document.schemaVersion,document});db.prepare("INSERT INTO editor_templates(id,site_id,owner_user_id,visibility_scope,name,description,category,template_version,revision,schema_version,template_json,created_by,updated_by,created_at,updated_at) VALUES(?,'site-a','alice','user','Frozen V2','','page',1,1,?,?,'alice','alice',?,?)").run(id,document.schemaVersion,raw,now,now);const before=db.prepare("SELECT template_json,revision,archived_at FROM editor_templates WHERE id=?").get(id);const detail=await data(await request({query:{id}}));assert.deepEqual(detail.document.pages[uuidA].settings.authoredBreakpoints,page.settings.authoredBreakpoints);for(const action of ['archive','rename','update','duplicate','share'])await reject(await request({method:'POST',body:{action,id,expectedRevision:1,...(['rename','duplicate','share'].includes(action)?{name:'Changed'}:action==='update'?{sourcePageId:uuidA}:{})}}),409,'AUTHORED_BREAKPOINTS_FROZEN');await reject(await request({siteId:'site-b',user:'bob',query:{id}}),404,'TEMPLATE_NOT_FOUND');assert.deepEqual(db.prepare("SELECT template_json,revision,archived_at FROM editor_templates WHERE id=?").get(id),before);return;}const created=await data(await request({method:'POST',body:{action:'create',sourcePageId:uuidA,name:'Authored V2',category:'page'}}));const exported=await data(await request({query:{id:created.id,export:1}}));assert.equal(exported.manifest.version,2);await reject(await request({query:{id:created.id,export:1,portable:1}}),400,'TEMPLATE_TRANSFER_UNSUPPORTED');const imported=await data(await request({method:'POST',body:{action:'import',name:'Imported V2',manifest:exported.manifest}}));const detail=await data(await request({query:{id:imported.id}})),copy=detail.document.pages[detail.document.activePageId];assert.notEqual(detail.document.activePageId,exported.manifest.document.activePageId);assert.deepEqual(copy.settings.authoredBreakpoints,page.settings.authoredBreakpoints);assert.ok(Object.values(copy.nodes).some(n=>n.responsive?.[custom]?.color==='#abcdef'));await reject(await request({siteId:'site-b',user:'bob',query:{id:created.id}}),404,'TEMPLATE_NOT_FOUND');
});
