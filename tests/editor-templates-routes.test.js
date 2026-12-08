import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { adminEditorTemplatesRoute } from "../src/routes/admin/editor-templates.ts";
import { hashSessionToken } from "../src/core/auth/session.ts";
import { createDocument, createNode, createPage } from "../public/editor-v2/core/schema.js";

const migration = readFileSync(new URL("../scripts/pending/0066_editor_site_template_library.sql",import.meta.url),"utf8");
const memberships = readFileSync(new URL("../scripts/pending/0026_site_memberships.sql",import.meta.url),"utf8");
const base="https://creator.test/api/admin/editor-templates";
const uuidA="11111111-1111-4111-8111-111111111111",uuidB="22222222-2222-4222-8222-222222222222";

async function fixture(t,{withSchema=true,membershipEnforced=true}={}){
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT NOT NULL,name TEXT NOT NULL);
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
 CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
 CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE);
 CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,title TEXT NOT NULL,slug TEXT NOT NULL,description TEXT NOT NULL,content_json TEXT NOT NULL,archived_at TEXT);
 CREATE TABLE media(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,mime_type TEXT NOT NULL,archived_at TEXT);
 CREATE TABLE forms(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,status TEXT NOT NULL,published_version INTEGER);
 INSERT INTO sites VALUES('site-a','active','A'),('site-b','active','B'),('site-default','active','First');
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
 let beforeBatch=null;
 const binding={prepare(sql){const statement=db.prepare(sql);let params=[];const result={bind(...values){params=values;return result;},async first(){return statement.get(...params)??null;},async all(){return {results:statement.all(...params)};},_run(){return {meta:{changes:Number(statement.run(...params).changes)}};},async run(){return result._run();}};return result;},async batch(statements){const interleave=beforeBatch;beforeBatch=null;if(interleave)interleave();db.exec("BEGIN");try{const result=statements.map(item=>item._run());db.exec("COMMIT");return result;}catch(e){db.exec("ROLLBACK");throw e;}}};
 const env={DB:binding,SITE_MEMBERSHIP_ENFORCEMENT:membershipEnforced?"enabled":"disabled"};
 const request=async({siteId="site-a",user="alice",method="GET",query={},body,headers={}}={})=>{
  const url=new URL(base);if(method==="GET"||Object.keys(query).length){url.searchParams.set("expectedOwnerId",user);url.searchParams.set("expectedSiteId",siteId);for(const[k,v]of Object.entries(query))url.searchParams.set(k,String(v));}
  const reqHeaders={...(user?{Cookie:`sanci9517_session=${user}`}:{})};
  if(method!=="GET")Object.assign(reqHeaders,{Origin:new URL(base).origin,"Content-Type":"application/json"});Object.assign(reqHeaders,headers);
  return adminEditorTemplatesRoute(new Request(url,{method,headers:reqHeaders,...(method!=="GET"?{body:JSON.stringify({expectedOwnerId:user,expectedSiteId:siteId,...body})}:{})}),env,siteId);
 };
 return {db,request,document,interleaveBeforeNextBatch(mutation){beforeBatch=mutation;},revokeBeforeNextBatch(){beforeBatch=()=>db.prepare("DELETE FROM site_memberships WHERE site_id='site-default' AND user_id='alice'").run();}};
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
});
