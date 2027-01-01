import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { adminMediaRoute, publishedMediaRoute } from "../src/routes/admin/media.ts";
import { hasAbsoluteMediaLibraryUrl, validatePublicationAssets } from "../src/core/editor-publication.ts";
import { authoredNodeHtml } from "../public/editor-v2/core/authored-content.js";
import { hashSessionToken } from "../src/core/auth/session.ts";

const png = Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,1,0,0,0,1]);
const gif = new TextEncoder().encode("GIF89aTEST");
const wav = Uint8Array.from([82,73,70,70,0,0,0,0,87,65,86,69,102,109,116,32]);
const webm = Uint8Array.from([0x1a,0x45,0xdf,0xa3,0x93,0x42,0x82,0x84]);
const woff2 = new Uint8Array(readFileSync(new URL("../public/assets/sanci-v3/type/inter-latin.woff2",import.meta.url)));
const webvtt = new TextEncoder().encode("WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nTesztfelirat\n");
const mediaId = n => `00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;

async function fixture(t) {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON;");
  t.after(() => db.close());
  db.exec([
    "CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT NOT NULL);",
    "INSERT INTO sites VALUES('site-default','active'),('other','active');",
    "CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);",
    "CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);",
    "CREATE TABLE site_memberships(site_id TEXT,user_id TEXT,role TEXT,status TEXT);",
    "CREATE TABLE site_domains(hostname TEXT,site_id TEXT,status TEXT,verified_at TEXT,verification_method TEXT);",
    "INSERT INTO site_domains VALUES('trusted.example.test','site-default','verified','2026-01-01T00:00:00Z','test');",
    "CREATE TABLE media(id TEXT PRIMARY KEY, object_key TEXT UNIQUE NOT NULL,",
    "original_name TEXT NOT NULL, mime_type TEXT NOT NULL, size_bytes INTEGER NOT NULL,",
    "alt_text TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,",
    "site_id TEXT NOT NULL, archived_at TEXT DEFAULT NULL);",
    "CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT,archived_at TEXT,is_published INTEGER,published_content_json TEXT,content_json TEXT,title TEXT,slug TEXT);",
    "CREATE TABLE editor_revisions(id TEXT PRIMARY KEY,page_id TEXT,version INTEGER,document_json TEXT);",
    "CREATE TABLE editor_templates(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,owner_user_id TEXT NOT NULL,visibility_scope TEXT NOT NULL,name TEXT NOT NULL,revision INTEGER NOT NULL,archived_at TEXT,template_json TEXT NOT NULL);",
    "CREATE TABLE editor_components(id TEXT PRIMARY KEY,site_id TEXT,name TEXT NOT NULL,revision INTEGER NOT NULL,archived_at TEXT,component_json TEXT NOT NULL);",
    "CREATE TABLE editor_component_revisions(site_id TEXT NOT NULL,component_id TEXT NOT NULL,name TEXT NOT NULL,revision INTEGER NOT NULL,archived_at TEXT,snapshot_json TEXT NOT NULL);",
    "CREATE TABLE schedule_items(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,title TEXT NOT NULL);",
    "CREATE TABLE site_settings(key TEXT PRIMARY KEY,value_json TEXT NOT NULL);",
    "CREATE INDEX idx_media_site_id ON media(site_id);",
    "CREATE TRIGGER media_archive_pages_insert_guard BEFORE INSERT ON pages WHEN EXISTS (SELECT 1 FROM media m WHERE m.site_id=NEW.site_id AND m.archived_at IS NOT NULL AND (instr(COALESCE(NEW.content_json,''),m.id)>0 OR instr(COALESCE(NEW.published_content_json,''),m.id)>0)) BEGIN SELECT RAISE(ABORT,'ARCHIVED_MEDIA_REFERENCE'); END;",
    "CREATE TRIGGER media_archive_pages_update_guard BEFORE UPDATE OF content_json,published_content_json ON pages WHEN EXISTS (SELECT 1 FROM media m WHERE m.site_id=NEW.site_id AND m.archived_at IS NOT NULL AND (instr(COALESCE(NEW.content_json,''),m.id)>0 OR instr(COALESCE(NEW.published_content_json,''),m.id)>0)) BEGIN SELECT RAISE(ABORT,'ARCHIVED_MEDIA_REFERENCE'); END;",
    "CREATE TRIGGER media_archive_revisions_insert_guard BEFORE INSERT ON editor_revisions WHEN EXISTS (SELECT 1 FROM media m JOIN pages p ON p.site_id=m.site_id WHERE p.id=NEW.page_id AND m.archived_at IS NOT NULL AND instr(NEW.document_json,m.id)>0) BEGIN SELECT RAISE(ABORT,'ARCHIVED_MEDIA_REFERENCE'); END;"
  ].join("\n"));
  db.exec(readFileSync(new URL("../scripts/pending/0030_media_library_organization.sql",import.meta.url),"utf8"));
  db.exec(readFileSync(new URL("../scripts/pending/0076_media_rights_metadata.sql",import.meta.url),"utf8"));
  db.exec(readFileSync(new URL("../scripts/pending/0077_media_rights_lifecycle.sql",import.meta.url),"utf8"));
  db.exec(readFileSync(new URL("../scripts/pending/0078_media_asset_caption.sql",import.meta.url),"utf8"));
  db.exec(readFileSync(new URL("../scripts/pending/0079_media_font_face_descriptors.sql",import.meta.url),"utf8"));
  db.exec("CREATE TABLE media_retention_requests(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,asset_id TEXT NOT NULL,object_key TEXT NOT NULL,state TEXT NOT NULL,requested_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,not_before TEXT NOT NULL,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,attempt_count INTEGER NOT NULL DEFAULT 0,last_error TEXT,UNIQUE(site_id,asset_id)); CREATE INDEX idx_media_retention_status_page ON media_retention_requests(site_id,requested_at DESC,id DESC);");
  for (const role of ["editor","viewer"]) {
    db.prepare("INSERT INTO users VALUES (?,?,?,?,1)").run(role,role+"@test.local",role,role);
    db.prepare("INSERT INTO site_memberships VALUES (?,?,?,'active')").run("site-default",role,role);
    db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(await hashSessionToken(role),role,"2999-01-01");
  }
  const files = new Map();
  const mediaReads = { count: 0, headCount: 0 };
  let beforeRun = null, beforeRead = null;
  const bucket = {
    async put(key,bytes) { files.set(key,Uint8Array.from(bytes)); },
    async get(key) { mediaReads.count++; const bytes=files.get(key); return bytes ? {body:new Blob([bytes]).stream()} : null; },
    async delete(key) { files.delete(key); },
    async head(key) { mediaReads.headCount++; return files.has(key) ? {size:files.get(key).length} : null; },
    async list({prefix,limit,cursor}) {
      const keys=[...files.keys()].filter(key=>key.startsWith(prefix)).sort();
      const start=cursor?Number(cursor):0;
      const slice=keys.slice(start,start+limit);
      const next=start+slice.length;
      return {objects:slice.map(key=>({key})),truncated:next<keys.length,cursor:String(next)};
    }
  };
  const env = { SITE_MEMBERSHIP_ENFORCEMENT:"enabled", MEDIA:bucket, DB:{
    prepare(sql) {
      const stmt=db.prepare(sql);let args=[];
      return {
        bind(...values) { args=values;return this; },
        async first() { if(beforeRead)await beforeRead(sql,args);return stmt.get(...args)||null; },
        async all() { if(beforeRead)await beforeRead(sql,args);return { results:stmt.all(...args) }; },
        async run() {
          if (beforeRun) { const hook=beforeRun; beforeRun=null; await hook(sql,args); }
          return {meta:{changes:stmt.run(...args).changes}};
        }
      };
    },
    async batch(statements) {
      db.exec("SAVEPOINT test_d1_batch");
      try {
        const results=[];
        for(const statement of statements)results.push(await statement.run());
        db.exec("RELEASE test_d1_batch");
        return results;
      } catch(error) { db.exec("ROLLBACK TO test_d1_batch; RELEASE test_d1_batch"); throw error; }
    }
  }};
  const call = (method,role="editor",body=null,opts={}) => {
    const url=new URL("https://example.test/api/admin/media");
    if(opts.rawQuery) for(const [key,value] of new URLSearchParams(opts.rawQuery)) url.searchParams.append(key,value);
    if(opts.id)url.searchParams.set("id",opts.id);
    if(opts.name)url.searchParams.set("name",opts.name);
    if(opts.q)url.searchParams.set("q",opts.q);
    if(opts.before!==undefined)url.searchParams.set("before",opts.before);
    if(opts.limit!==undefined)url.searchParams.set("limit",String(opts.limit));
    if(opts.state)url.searchParams.set("state",opts.state);
    if(opts.usage)url.searchParams.set("usage",opts.usage);
    if(opts.mime)url.searchParams.set("mime",opts.mime);
    if(opts.orphanAudit)url.searchParams.set("orphanAudit","1");
    if(opts.missingAudit)url.searchParams.set("missingAudit","1");
    if(opts.deletePreflight)url.searchParams.set("deletePreflight","1");
    if(opts.retentionRequest)url.searchParams.set("retentionRequest","1");
    if(opts.retentionStatus)url.searchParams.set("retentionStatus","1");
    if(opts.organization)url.searchParams.set("organization","1");
    if(opts.fontDescriptor)url.searchParams.set("fontDescriptor","1");
    if(opts.collectionId)url.searchParams.set("collectionId",opts.collectionId);
    if(opts.folderId!==undefined)url.searchParams.set("folderId",opts.folderId);
    if(opts.tagId)url.searchParams.set("tagId",opts.tagId);
    if(opts.kind)url.searchParams.set("kind",opts.kind);
    if(opts.cursor!==undefined)url.searchParams.set("cursor",opts.cursor);
    const headers = new Headers();
    if(role)headers.set("Cookie","sanci9517_session="+role);
    if(method==="POST"||method==="PATCH"||method==="DELETE") { headers.set("Origin",opts.origin||url.origin);headers.set("Content-Type",opts.contentType||(method==="PATCH"||method==="DELETE"||opts.organization||opts.collectionId?"application/json":"image/png")); }
    return adminMediaRoute(new Request(url,{method,headers,...(body!==null?{body:typeof body==="string"?body:body instanceof Uint8Array?body:JSON.stringify(body)}: {})}),env,opts.site||"site-default");
  };
  return {db,env,files,mediaReads,call,setBeforeRun(hook){beforeRun=hook;},setBeforeRead(hook){beforeRead=hook;}};
}

test("authenticated image upload produces private asset and site-scoped listing",async t=>{
  const f=await fixture(t);
  const result=await f.call("POST","editor",png,{name:"avatar.png"});
  assert.equal(result.status,201);
  const asset=(await result.json()).data;
  assert.ok(/^[a-f0-9-]{36}$/.test(asset.id));
  assert.equal(f.files.size,1);
  assert.equal(f.db.prepare("SELECT site_id FROM media").get().site_id,"site-default");
  const list=await f.call("GET");
  assert.equal((await list.json()).data.assets.length,1);
  const blob=await f.call("GET","editor",null,{id:asset.id});
  assert.equal(blob.status,200);
  assert.equal(blob.headers.get("X-Content-Type-Options"),"nosniff");
  assert.equal(blob.headers.get("Cache-Control"),"private, no-store");
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()),png);
  assert.equal((await f.call("GET","editor",null,{id:asset.id,site:"other"})).status,403);
});

test("WOFF2 font uploads are signature-checked private site assets",async t=>{
  const f=await fixture(t);
  const uploaded=await f.call("POST","editor",woff2,{name:"inter-latin.woff2",contentType:"font/woff2"});
  assert.equal(uploaded.status,201);
  const asset=(await uploaded.json()).data;
  assert.equal(asset.mimeType,"font/woff2");
  assert.equal(asset.name,"inter-latin.woff2");
  assert.equal(asset.sizeBytes,woff2.byteLength);
  assert.equal(asset.fontWeight,"400");
  assert.equal(asset.fontStyle,"normal");
  const row=f.db.prepare("SELECT id,site_id,object_key,mime_type,size_bytes FROM media WHERE id=?").get(asset.id);
  assert.equal(row.site_id,"site-default");
  assert.equal(row.mime_type,"font/woff2");
  assert.deepEqual(f.files.get(row.object_key),woff2);
  const listed=await f.call("GET","editor",null,{mime:"font/woff2"});
  assert.deepEqual((await listed.json()).data.assets.map(item=>item.id),[asset.id]);
  const savedWeight=await f.call("PATCH","editor",{fontWeight:"300 700"},{id:asset.id});
  assert.equal((await savedWeight.json()).data.fontWeight,"300 700");
  const savedStyle=await f.call("PATCH","editor",{fontStyle:"italic"},{id:asset.id});
  assert.equal((await savedStyle.json()).data.fontStyle,"italic");
  assert.equal((await f.call("PATCH","editor",{fontWeight:"700 300"},{id:asset.id})).status,400);
  assert.equal((await f.call("PATCH","editor",{fontWeight:"101 1001"},{id:asset.id})).status,400);
  assert.equal((await f.call("PATCH","editor",{fontStyle:"oblique"},{id:asset.id})).status,400);
  const descriptor=await f.call("GET","editor",null,{id:asset.id,fontDescriptor:true});
  assert.deepEqual((await descriptor.json()).data,{id:asset.id,fontWeight:"300 700",fontStyle:"italic"});
  assert.equal((await f.call("GET","viewer",null,{id:asset.id,fontDescriptor:true})).status,403);
  const privateAsset=await f.call("GET","editor",null,{id:asset.id});
  assert.equal(privateAsset.status,200);
  assert.equal(privateAsset.headers.get("Content-Type"),"font/woff2");
  assert.equal(privateAsset.headers.get("X-Content-Type-Options"),"nosniff");
  assert.deepEqual(new Uint8Array(await privateAsset.arrayBuffer()),woff2);
  const publicFont=await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id);
  assert.equal(publicFont.status,404,"an unreferenced WOFF2 registry asset remains unavailable through public media delivery");
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",{type:"sanci-page-document",pages:{font:{rootId:"root",nodes:{root:{type:"root",style:{fontFamily:`media:${asset.id}`}}}}}}),null,
    "publication validates an owned WOFF2 token as a font role");
  assert.equal(await validatePublicationAssets(f.env.DB,"other",{style:{fontFamily:`media:${asset.id}`}}),"MEDIA_NOT_FOUND",
    "font tokens cannot be published from another tenant");
  const published={type:"sanci-page-document",schemaVersion:1,activePageId:"font-page",pages:{"font-page":{id:"font-page",rootId:"font-root",nodes:{"font-root":{id:"font-root",type:"root",metadata:{rootStyleVersion:1},style:{fontFamily:`media:${asset.id}`},children:[]}}}}};
  f.db.prepare("INSERT INTO pages(id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("font-page","site-default",null,1,JSON.stringify(published),"{}","Font page","font-page");
  assert.equal((await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id)).status,200,
    "the exact font token on a published visible site node authorizes public font delivery");
  const publicDescriptor=await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}?fontDescriptor=1`),f.env,"site-default",asset.id);
  assert.equal(publicDescriptor.status,200);
  assert.deepEqual((await publicDescriptor.json()).data,{id:asset.id,fontWeight:"300 700",fontStyle:"italic"});
  // Inspector-authored desktop overrides must be effective on every inheriting
  // breakpoint, but an unused base reference cannot grant public font access.
  const fontNode=published.pages["font-page"].nodes["font-root"];
  const setFontSnapshot=()=>f.db.prepare("UPDATE pages SET published_content_json=? WHERE id='font-page'").run(JSON.stringify(published));
  const assertFontPublic=async(expected,label)=>{
    for(const suffix of ["","?fontDescriptor=1"]){
      const response=await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}${suffix}`),f.env,"site-default",asset.id);
      assert.equal(response.status,expected,label+suffix);
    }
  };
  // An unstyled legacy root and non-rendered Rich Text metadata cannot
  // authorize otherwise private font bytes or descriptor metadata.
  delete fontNode.metadata;
  setFontSnapshot();await assertFontPublic(404,"legacy root style is not rendered");
  fontNode.metadata={rootStyleVersion:1};
  fontNode.style.fontFamily="Georgia";
  const rich={id:"rich",type:"richtext",style:{},children:[],props:{richText:{schemaVersion:1,type:"richtext-document",blocks:[]}}};
  published.pages["font-page"].nodes.rich=rich;
  fontNode.children=["rich"];
  const run={type:"text",text:"A visible custom font",marks:[],styles:{fontFamily:`media:${asset.id}`}};
  rich.props.decoy={styles:run.styles};
  setFontSnapshot();await assertFontPublic(404,"unrendered Rich Text props");
  delete rich.props.decoy;
  const blocks=rich.props.richText.blocks;
  blocks.push({type:"paragraph",children:[run]});
  setFontSnapshot();await assertFontPublic(200,"visible Rich Text run");
  rich.metadata={contentVersion:1};
  setFontSnapshot();await assertFontPublic(404,"authored widget branch does not render legacy Rich Text");
  delete rich.metadata;
  blocks[0]={type:"bulleted-list",items:[[run]]};
  setFontSnapshot();await assertFontPublic(200,"visible canonical list run");
  blocks[0]={type:"numbered-list",items:[{children:[run]}]};
  setFontSnapshot();await assertFontPublic(200,"visible historical list run");
  blocks[0]={type:"table",rows:[{cells:[{children:[run]}]}]};
  setFontSnapshot();await assertFontPublic(200,"visible table cell run");
  blocks[0]={type:"paragraph",items:[[run]],children:[]};
  setFontSnapshot();await assertFontPublic(404,"list path on a paragraph is not rendered");
  blocks[0]={type:"bulleted-list",children:[run],items:[]};
  setFontSnapshot();await assertFontPublic(404,"paragraph path on a list is not rendered");
  rich.props.richText.schemaVersion=99;blocks[0]={type:"paragraph",children:[run]};
  setFontSnapshot();await assertFontPublic(404,"unrenderable document version");
  delete published.pages["font-page"].nodes.rich;
  fontNode.children=[];
  fontNode.style.fontFamily="Georgia";
  fontNode.responsive={desktop:{fontFamily:`media:${asset.id}`},tablet:{},mobile:{}};
  for(const device of ["desktop","tablet","mobile"]){
    fontNode.visibility={desktop:device==="desktop",tablet:device==="tablet",mobile:device==="mobile"};
    setFontSnapshot();await assertFontPublic(200,"desktop font survives on visible "+device);
  }
  fontNode.responsive.mobile.fontFamily="Arial";
  setFontSnapshot();await assertFontPublic(404,"a mobile override removes the only visible reference");
  fontNode.visibility=true;
  fontNode.style.fontFamily=`media:${asset.id}`;
  fontNode.responsive={desktop:{fontFamily:"Georgia"},tablet:{},mobile:{}};
  setFontSnapshot();await assertFontPublic(404,"unused base font cannot authorize public media");
  fontNode.style.fontFamily=`media:${asset.id}`;
  delete fontNode.responsive;
  published.pages["font-page"].nodes["font-root"].visibility=false;
  f.db.prepare("UPDATE pages SET published_content_json=? WHERE id='font-page'").run(JSON.stringify(published));
  assert.equal((await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id)).status,404,
    "a hidden node's font token cannot authorize public font delivery");
  assert.equal((await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}?fontDescriptor=1`),f.env,"site-default",asset.id)).status,404,
    "font descriptor metadata cannot outlive the published visible reference");
  assert.equal((await f.call("GET","editor",null,{id:asset.id,site:"other"})).status,403);
  f.db.prepare("INSERT INTO users VALUES (?,?,?,?,1)").run("other-editor","other@test.local","Other editor","editor");
  f.db.prepare("INSERT INTO site_memberships VALUES (?,?,?,'active')").run("other","other-editor","editor");
  f.db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(await hashSessionToken("other-editor"),"other-editor","2999-01-01");
  const secondTenant=await f.call("POST","other-editor",woff2,{name:"inter-latin.woff2",contentType:"font/woff2",site:"other"});
  assert.equal(secondTenant.status,201);
  const secondAsset=(await secondTenant.json()).data;
  assert.notEqual(secondAsset.id,asset.id,"the same font bytes produce distinct tenant-scoped identities");
  assert.equal(f.db.prepare("SELECT site_id FROM media WHERE id=?").get(secondAsset.id).site_id,"other");
  assert.equal((await f.call("GET","other-editor",null,{id:asset.id,site:"other"})).status,404,
    "matching font content does not expose the first tenant's asset ID");
  const malformed=Uint8Array.from(woff2);
  new DataView(malformed.buffer).setUint32(8,malformed.byteLength+1,false);
  assert.equal((await f.call("POST","editor",malformed,{name:"forged.woff2",contentType:"font/woff2"})).status,415,
    "an inconsistent WOFF2 self-reported length is rejected before storage");
  const octetTransport=await f.call("POST","editor",woff2,{name:"same-bytes.woff2",contentType:"application/octet-stream"});
  assert.equal(octetTransport.status,200,"an octet-stream transport may be sniffed from the actual WOFF2 header");
  assert.equal((await octetTransport.json()).data.duplicate,true);
  assert.equal((await f.call("POST","editor",woff2,{name:"mismatch.woff2",contentType:"image/png"})).status,415,
    "a conflicting declared MIME cannot relabel a WOFF2 binary");
  assert.equal(f.files.size,2,"each tenant owns one object; deduplicated and rejected uploads create no extra object");
});

test("SVG uploads store only the restricted canonical image and keep browser execution disabled",async t=>{
  const f=await fixture(t);
  const source=new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><title>Nyíl &amp; fény</title><path fill="#2563eb" d="M2 12 L22 12"/></svg>');
  const uploaded=await f.call("POST","editor",source,{name:"logo.svg",contentType:"image/svg+xml"});
  assert.equal(uploaded.status,201);
  const asset=(await uploaded.json()).data;
  assert.equal(asset.mimeType,"image/svg+xml");
  const stored=new TextDecoder().decode(f.files.get(f.db.prepare("SELECT object_key FROM media WHERE id=?").get(asset.id).object_key));
  assert.equal(stored,'<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><title>Nyíl &amp; fény</title><path d="M2 12 L22 12" fill="#2563eb"/></svg>');
  assert.equal(asset.sizeBytes,new TextEncoder().encode(stored).length,"quota and fingerprints use the canonical sanitized bytes");
  const privateResponse=await f.call("GET","editor",null,{id:asset.id});
  assert.equal(privateResponse.headers.get("Content-Type"),"image/svg+xml");
  assert.match(privateResponse.headers.get("Content-Security-Policy"),/script-src 'none'/);
  assert.equal(new TextDecoder().decode(await privateResponse.arrayBuffer()),stored);
  const document={pages:{"svg-page":{rootId:"root",nodes:{root:{type:"root",children:["image"]},image:{type:"image",props:{assetId:asset.id}}}}}};
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("svg-page","site-default",null,1,JSON.stringify(document),JSON.stringify(document),"SVG page","svg-page");
  const publicResponse=await publishedMediaRoute(new Request("https://example.test/media/"+asset.id),f.env,"site-default",asset.id);
  assert.equal(publicResponse.status,200);
  assert.match(publicResponse.headers.get("Content-Security-Policy"),/default-src 'none'/);
  assert.equal(new TextDecoder().decode(await publicResponse.arrayBuffer()),stored);
  const unsafe=await f.call("POST","editor",new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><script>alert(1)</script></svg>'),{name:"unsafe.svg",contentType:"image/svg+xml"});
  assert.equal(unsafe.status,415,"active SVG content is rejected before D1 or R2 writes");
  const unsafePayloads=[
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><foreignObject><iframe src="https://attacker.invalid/"/></foreignObject></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1 1"><path xlink:href="https://attacker.invalid/x" d="M0 0"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path fill="url(#local-gradient)" d="M0 0"/></svg>'
  ];
  for(const [index,payload] of unsafePayloads.entries()){
    const rejected=await f.call("POST","editor",new TextEncoder().encode(payload),{name:`unsafe-${index}.svg`,contentType:"image/svg+xml"});
    assert.equal(rejected.status,415,"active or reference-bearing SVG is rejected before D1 or R2 writes");
    assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media").get().n,1);
    assert.equal(f.files.size,1);
  }
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media").get().n,1);
  assert.equal(f.files.size,1);
});

test("Media writes recheck the active editor membership at mutation time",async t=>{
  const downgrade=f=>f.db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id='site-default' AND user_id='editor'").run();
  {
    const f=await fixture(t);
    f.setBeforeRun(()=>downgrade(f));
    const response=await f.call("POST","editor",png,{name:"revoked-upload.png"});
    assert.equal(response.status,403,"upload authorization is fenced inside the media INSERT");
    assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media").get().n,0);
    assert.equal(f.files.size,0,"the request-owned R2 object is removed after a denied D1 insert");
  }
  {
    const f=await fixture(t);
    const asset=(await (await f.call("POST","editor",png,{name:"revoked-alt.png"})).json()).data;
    f.setBeforeRun(()=>downgrade(f));
    const response=await f.call("PATCH","editor",{altText:"should not persist"},{id:asset.id});
    assert.equal(response.status,403);
    assert.equal(f.db.prepare("SELECT alt_text FROM media WHERE id=?").get(asset.id).alt_text,"");
  }
  {
    const f=await fixture(t);
    const asset=(await (await f.call("POST","editor",png,{name:"revoked-folder.png"})).json()).data;
    const folder=(await (await f.call("POST","editor",{kind:"folder",name:"Assets"},{organization:true})).json()).data;
    f.setBeforeRun(()=>downgrade(f));
    const response=await f.call("PATCH","editor",{folderId:folder.id},{id:asset.id});
    assert.equal(response.status,403);
    assert.equal(f.db.prepare("SELECT folder_id FROM media WHERE id=?").get(asset.id).folder_id,null);
  }
  {
    const f=await fixture(t);
    const asset=(await (await f.call("POST","editor",png,{name:"revoked-archive.png"})).json()).data;
    f.setBeforeRun(()=>downgrade(f));
    const response=await f.call("PATCH","editor",{archived:true},{id:asset.id});
    assert.equal(response.status,403);
    assert.equal(f.db.prepare("SELECT archived_at FROM media WHERE id=?").get(asset.id).archived_at,null);
  }
  {
    const f=await fixture(t);
    const folder=(await (await f.call("POST","editor",{kind:"folder",name:"Before"},{organization:true})).json()).data;
    f.setBeforeRun(()=>downgrade(f));
    const response=await f.call("PATCH","editor",{kind:"folder",id:folder.id,name:"After"},{organization:true});
    assert.equal(response.status,403);
    assert.equal(f.db.prepare("SELECT name FROM media_folders WHERE id=?").get(folder.id).name,"Before");
  }
  {
    const f=await fixture(t);
    const folder=(await (await f.call("POST","editor",{kind:"folder",name:"Keep"},{organization:true})).json()).data;
    f.setBeforeRun(()=>downgrade(f));
    const response=await f.call("DELETE","editor",null,{organization:true,id:folder.id,kind:"folder"});
    assert.equal(response.status,403);
    assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media_folders WHERE id=?").get(folder.id).n,1);
  }
  {
    const f=await fixture(t);
    const asset=(await (await f.call("POST","editor",png,{name:"revoked-tag.png"})).json()).data;
    const tag=(await (await f.call("POST","editor",{kind:"tag",name:"Audience"},{organization:true})).json()).data;
    f.setBeforeRun(()=>downgrade(f));
    const response=await f.call("PATCH","editor",{tagIds:[tag.id]},{id:asset.id});
    assert.equal(response.status,403);
    assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media_asset_tags WHERE asset_id=?").get(asset.id).n,0);
  }
  {
    const f=await fixture(t);
    const asset=(await (await f.call("POST","editor",png,{name:"revoked-retention.png"})).json()).data;
    await f.call("PATCH","editor",{archived:true},{id:asset.id});
    f.setBeforeRun(()=>downgrade(f));
    const response=await f.call("POST","editor",null,{id:asset.id,retentionRequest:true});
    assert.equal(response.status,403);
    assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media_retention_requests WHERE asset_id=?").get(asset.id).n,0);
    assert.equal(f.files.size,1,"retention requests never delete the private binary");
  }
  {
    const f=await fixture(t);
    const asset=(await (await f.call("POST","editor",png,{name:"revoked-cancel.png"})).json()).data;
    await f.call("PATCH","editor",{archived:true},{id:asset.id});
    const request=(await (await f.call("POST","editor",null,{id:asset.id,retentionRequest:true})).json()).data;
    f.setBeforeRun(()=>downgrade(f));
    const response=await f.call("DELETE","editor",null,{retentionRequest:true,rawQuery:"requestId="+request.id});
    assert.equal(response.status,403);
    assert.equal(f.db.prepare("SELECT state FROM media_retention_requests WHERE id=?").get(request.id).state,"requested");
  }
  {
    const f=await fixture(t);
    const asset=(await (await f.call("POST","editor",png,{name:"revoked-restore.png"})).json()).data;
    await f.call("PATCH","editor",{archived:true},{id:asset.id});
    f.setBeforeRun(()=>downgrade(f));
    const response=await f.call("PATCH","editor",{archived:false},{id:asset.id});
    assert.equal(response.status,403);
    assert.notEqual(f.db.prepare("SELECT archived_at FROM media WHERE id=?").get(asset.id).archived_at,null);
  }
  {
    const f=await fixture(t);
    const asset=(await (await f.call("POST","editor",png,{name:"revoked-collection.png"})).json()).data;
    const collection=(await (await f.call("POST","editor",{kind:"collection",name:"Highlights"},{organization:true})).json()).data;
    f.setBeforeRun(()=>downgrade(f));
    const response=await f.call("POST","editor",{assetId:asset.id,included:true},{collectionId:collection.id});
    assert.equal(response.status,403);
    assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media_collection_assets WHERE collection_id=? AND asset_id=?").get(collection.id,asset.id).n,0);
  }
});

test("RES-006 organization APIs persist site-scoped folders, tags and collections with safe delete behavior",async t=>{
  const f=await fixture(t);
  const create=async(kind,name,site)=>{
    const response=await f.call("POST","editor",{kind,name},{organization:true,site});
    const payload=await response.json();
    return {response,payload};
  };
  const folder=(await create("folder","Stream borítók","site-default")).payload.data;
  const tag=(await create("tag","Esemény","site-default")).payload.data;
  const collection=(await create("collection","Közösségi válogatás","site-default")).payload.data;
  assert.equal((await f.call("POST","editor","{bad json}",{organization:true})).status,400,
    "malformed organization JSON is a client error, not a schema outage");
  assert.equal((await f.call("POST","editor",{kind:"tag",name:"JSON nélkül"},{organization:true,contentType:"text/plain"})).status,415);
  f.db.prepare("INSERT INTO site_memberships VALUES ('other','editor','editor','active')").run();
  assert.equal((await create("folder","stream borítók","site-default")).response.status,409,
    "organization names are unique within a site after Unicode normalization and lowercase mapping");
  const firstUpload=await f.call("POST","editor",png,{name:"cover.png"});
  const first=(await firstUpload.json()).data;
  const otherUpload=await f.call("POST","editor",gif,{name:"other.gif",site:"other",contentType:"image/gif"});
  assert.equal(otherUpload.status,201);
  const other=(await otherUpload.json()).data;
  assert.equal((await f.call("GET","editor",null,{organization:true,site:"other"})).status,200);
  assert.equal((await f.call("PATCH","editor",{folderId:folder.id},{id:other.id,site:"other"})).status,404,
    "known identifiers from another site do not permit cross-site folder assignment");
  assert.equal((await f.call("PATCH","editor",{folderId:folder.id},{id:other.id,site:"other",origin:"https://attacker.test"})).status,403,
    "cross-origin organization writes remain blocked");

  const folderAssign=await f.call("PATCH","editor",{folderId:folder.id},{id:first.id});
  assert.equal(folderAssign.status,200);
  const tagAssign=await f.call("PATCH","editor",{tagIds:[tag.id]},{id:first.id});
  assert.equal(tagAssign.status,200);
  const collectionAssign=await f.call("PATCH","editor",{collectionIds:[collection.id]},{id:first.id});
  assert.equal(collectionAssign.status,200);
  const organization=(await (await f.call("GET","editor",null,{organization:true})).json()).data;
  assert.deepEqual(organization.folders.map(item=>({id:item.id,count:item.asset_count})),[{id:folder.id,count:1}]);
  assert.deepEqual(organization.tags.map(item=>({id:item.id,count:item.asset_count})),[{id:tag.id,count:1}]);
  assert.deepEqual(organization.collections.map(item=>({id:item.id,count:item.asset_count})),[{id:collection.id,count:1}]);
  const filtered=(await (await f.call("GET","editor",null,{folderId:folder.id,tagId:tag.id,collectionId:collection.id})).json()).data.assets;
  assert.equal(filtered.length,1);
  assert.equal(filtered[0].folderId,folder.id);
  assert.deepEqual(filtered[0].tagIds,[tag.id]);
  assert.deepEqual(filtered[0].collectionIds,[collection.id]);
  const rootBeforeDelete=(await (await f.call("GET","editor",null,{folderId:"root"})).json()).data.assets;
  assert.equal(rootBeforeDelete.length,0);
  assert.equal((await f.call("GET","editor",null,{folderId:folder.id,site:"other"})).status,400,
    "a foreign site's organization identifier cannot be used as a filter");
  assert.equal((await f.call("GET","editor",null,{rawQuery:"organization=1&organization=1"})).status,400,
    "ambiguous organization flags fail closed");
  for(const key of ["folderId","tagId","collectionId"]){
    assert.equal((await f.call("GET","editor",null,{rawQuery:`${key}=${folder.id}&${key}=${folder.id}`})).status,400,
      `repeated ${key} filters fail closed rather than silently selecting an arbitrary value`);
  }

  const invalidTags=await f.call("PATCH","editor",{tagIds:[tag.id,"not-an-id"]},{id:first.id});
  assert.equal(invalidTags.status,400,"the full tag set is validated before any replacement");
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media_asset_tags WHERE asset_id=?").get(first.id).n,1,
    "invalid metadata leaves the previously saved tag set intact");
  const rename=await f.call("PATCH","editor",{kind:"tag",id:tag.id,name:"Promóció"},{organization:true});
  assert.equal(rename.status,200);
  const deleteTag=await f.call("DELETE","editor",null,{organization:true,kind:"tag",id:tag.id});
  assert.equal(deleteTag.status,200);
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media_asset_tags WHERE asset_id=?").get(first.id).n,0,
    "deleting a tag clears membership metadata without deleting asset files");
  const deleteFolder=await f.call("DELETE","editor",null,{organization:true,kind:"folder",id:folder.id});
  assert.equal(deleteFolder.status,200);
  assert.equal(f.db.prepare("SELECT folder_id FROM media WHERE id=?").get(first.id).folder_id,null,
    "deleting a folder returns its assets to the implicit root without deleting files");
  const deleteCollection=await f.call("DELETE","editor",null,{organization:true,kind:"collection",id:collection.id});
  assert.equal(deleteCollection.status,200);
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media_collection_assets WHERE asset_id=?").get(first.id).n,0,
    "deleting a collection clears membership metadata only");
  const rootAfterDelete=(await (await f.call("GET","editor",null,{folderId:"root"})).json()).data.assets;
  assert.equal(rootAfterDelete.length,1,"deleted-folder assets reappear at the root filter");
  assert.equal(f.files.size,2,"organization operations never delete or copy R2 objects");
});

test("private media HEAD verifies site-scoped R2 metadata without reading asset bodies",async t=>{
  const f=await fixture(t);
  const videoUpload=await f.call("POST","editor",webm,{name:"head-probe.webm",contentType:"video/webm"});
  assert.equal(videoUpload.status,201);
  const video=(await videoUpload.json()).data;
  const audioUpload=await f.call("POST","editor",wav,{name:"head-probe.wav",contentType:"audio/wav"});
  assert.equal(audioUpload.status,201);
  const audio=(await audioUpload.json()).data;
  const before={...f.mediaReads};
  for(const [asset,mime] of [[video,"video/webm"],[audio,"audio/wav"]]){
    const response=await f.call("HEAD","editor",null,{id:asset.id});
    assert.equal(response.status,200);
    assert.equal(response.body,null,"HEAD never streams private media bytes");
    assert.equal(response.headers.get("Content-Type"),mime);
    assert.equal(response.headers.get("Content-Length"),String(asset.sizeBytes));
    assert.equal(response.headers.get("Cache-Control"),"private, no-store");
    assert.equal(response.headers.get("Vary"),"Cookie");
    assert.equal(response.headers.get("X-Content-Type-Options"),"nosniff");
  }
  assert.equal((await f.call("HEAD","editor",null,{id:video.id,site:"other"})).status,403,
    "metadata probes retain the editor's site grant");
  assert.equal((await f.call("HEAD","editor",null,{id:"00000000-0000-4000-8000-000000000099"})).status,404,
    "unknown private media remains indistinguishable from inaccessible objects");
  const row=f.db.prepare("SELECT object_key FROM media WHERE id=?").get(video.id);
  f.files.delete(row.object_key);
  assert.equal((await f.call("HEAD","editor",null,{id:video.id})).status,404,
    "an extant D1 row with a missing R2 object is unavailable");
  assert.equal(f.mediaReads.count,before.count,"metadata checks never call R2 get");
  f.files.set(row.object_key,webm);
  f.db.prepare("UPDATE media SET archived_at='2026-11-19T12:00:00Z' WHERE id=?").run(video.id);
  const headsBeforeArchived=f.mediaReads.headCount;
  assert.equal((await f.call("HEAD","editor",null,{id:video.id})).status,404,
    "archived media is not considered recoverable while its object still exists");
  assert.equal(f.mediaReads.headCount,headsBeforeArchived,
    "archived rows are rejected before querying R2 metadata");
  f.env.MEDIA.head=async()=>{throw new Error("storage unavailable")};
  assert.equal((await f.call("HEAD","editor",null,{id:audio.id})).status,503,
    "storage outages are not misreported as a valid selection");
  assert.equal(f.mediaReads.headCount,before.headCount+3,
    "only active registered assets reach R2 head");
  assert.equal(f.mediaReads.count,before.count,"storage error paths still do not read R2 bodies");
});

test("MED-08 expired session or revoked membership cannot read private media and denial is no-store",async t=>{
  const f=await fixture(t);
  const upload=await f.call("POST","editor",png,{name:"med08-private.png"});
  assert.equal(upload.status,201);
  const asset=(await upload.json()).data,row=f.db.prepare("SELECT object_key,site_id,archived_at FROM media WHERE id=?").get(asset.id);
  const readable=await f.call("GET","editor",null,{id:asset.id});
  assert.equal(readable.status,200,"the current site editor can read its own active private asset");
  assert.deepEqual(new Uint8Array(await readable.arrayBuffer()),png);
  const beforeDeniedReads={...f.mediaReads};
  const beforeRow={...row};

  f.db.prepare("UPDATE sessions SET expires_at='2000-01-01' WHERE user_id='editor'").run();
  const expired=await f.call("GET","editor",null,{id:asset.id});
  assert.equal(expired.status,401,"an expired session cannot retrieve a private media object");
  assert.equal(expired.headers.get("Cache-Control"),"no-store","expired-auth responses must not be cached");
  assert.equal((await expired.json()).data,undefined,"expired auth returns no asset metadata or body");
  assert.deepEqual(f.mediaReads,beforeDeniedReads,"expired auth is rejected before R2 body access");
  assert.deepEqual({...f.db.prepare("SELECT object_key,site_id,archived_at FROM media WHERE id=?").get(asset.id)},beforeRow,
    "an expired read does not mutate the asset registration");

  f.db.prepare("UPDATE sessions SET expires_at='2999-01-01' WHERE user_id='editor'").run();
  f.db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default' AND user_id='editor'").run();
  const revoked=await f.call("GET","editor",null,{id:asset.id});
  assert.equal(revoked.status,403,"a revoked site membership cannot retrieve the private object");
  assert.equal(revoked.headers.get("Cache-Control"),"no-store","revoked-access responses must not be cached");
  assert.equal((await revoked.json()).data,undefined,"revoked access returns no asset metadata or body");
  assert.deepEqual(f.mediaReads,beforeDeniedReads,"revoked membership is rejected before R2 body access");
  assert.deepEqual({...f.db.prepare("SELECT object_key,site_id,archived_at FROM media WHERE id=?").get(asset.id)},beforeRow,
    "revoked access does not mutate the asset registration");
});

test("authenticated playable media remains site-scoped and becomes public only through its matching rendered node",async t=>{
  const f=await fixture(t);
  const pngUpload=await f.call("POST","editor",png,{name:"cover.png"});
  assert.equal(pngUpload.status,201);
  const pngAsset=(await pngUpload.json()).data;
  const gifUpload=await f.call("POST","editor",gif,{name:"cover.gif",contentType:"image/gif"});
  assert.equal(gifUpload.status,201);
  const gifAsset=(await gifUpload.json()).data;
  const uploaded=await f.call("POST","editor",webm,{name:"intro.webm",contentType:"video/webm"});
  assert.equal(uploaded.status,201);
  const video=(await uploaded.json()).data;
  const audioUpload=await f.call("POST","editor",wav,{name:"theme.wav",contentType:"audio/wav"});
  assert.equal(audioUpload.status,201);
  const audio=(await audioUpload.json()).data;
  assert.equal((await f.call("POST","editor",webm,{name:"wrong.mp3",contentType:"audio/mpeg"})).status,415,"declared type cannot override the binary signature");
  const videos=(await (await f.call("GET","editor",null,{mime:"video"})).json()).data.assets;
  const sounds=(await (await f.call("GET","editor",null,{mime:"audio"})).json()).data.assets;
  const images=(await (await f.call("GET","editor",null,{mime:"image"})).json()).data.assets;
  assert.deepEqual(videos.map(asset=>asset.id),[video.id]);
  assert.deepEqual(sounds.map(asset=>asset.id),[audio.id]);
  assert.deepEqual(new Set(images.map(asset=>asset.id)),new Set([pngAsset.id,gifAsset.id]),"image family filter includes supported raster images and excludes playable media");
  const publish=nodes=>f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)").run("playable-page","site-default",null,1,JSON.stringify({pages:{"playable-page":{rootId:"root",nodes:{root:{type:"root",children:Object.keys(nodes)},...nodes}}}}),"{}","Playable","playable");
  publish({movie:{type:"video",metadata:{editorContentVersion:1},props:{assetId:video.id}}});
  const videoDelivery=await publishedMediaRoute(new Request("https://example.test/media/"+video.id),f.env,"site-default",video.id);
  assert.equal(videoDelivery.status,200);
  assert.equal(videoDelivery.headers.get("Content-Type"),"video/webm");
  assert.deepEqual(new Uint8Array(await videoDelivery.arrayBuffer()),webm);
  assert.equal((await publishedMediaRoute(new Request("https://example.test/media/"+audio.id),f.env,"site-default",audio.id)).status,404,"unreferenced audio stays private");
  f.db.prepare("UPDATE pages SET published_content_json=? WHERE id='playable-page'").run(JSON.stringify({pages:{"playable-page":{rootId:"root",nodes:{root:{type:"root",children:["wrong"]},wrong:{type:"audio",metadata:{editorContentVersion:1},props:{assetId:video.id}}}}}}));
  assert.equal((await publishedMediaRoute(new Request("https://example.test/media/"+video.id),f.env,"site-default",video.id)).status,404,"a video asset cannot be exposed through an audio node");
});

test("internal public media URLs remain protected references across authored and structured content",async t=>{
  const f=await fixture(t);
  const upload=await f.call("POST","editor",png,{name:"referenced-by-url.png"});
  assert.equal(upload.status,201);
  const asset=(await upload.json()).data;
  const mediaUrl=`/media/${asset.id}`;
  const nodes={
    root:{id:"root",type:"root",metadata:{rootStyleVersion:1},children:["image","card","gallery","structured-gallery","video"]},
    image:{id:"image",type:"image",metadata:{contentVersion:1},props:{src:mediaUrl,alt:"Kép"},children:[]},
    card:{id:"card",type:"card",metadata:{cardContentVersion:1},props:{cardContent:{version:1,title:"Kártya",description:"",variant:"solid",imageSrc:mediaUrl,imageAssetId:"",imageAlt:"Kép",actionLabel:"",actionHref:"",newWindow:false}},children:[]},
    gallery:{id:"gallery",type:"gallery",metadata:{contentVersion:1},props:{items:[{src:mediaUrl,alt:"",caption:"Képaláírás"}]},children:[]},
    "structured-gallery":{id:"structured-gallery",type:"gallery",metadata:{structuredContentVersion:1},props:{contentModel:{version:1,items:[{assetId:"40000000-0000-4000-8000-000000000009",src:mediaUrl,alt:"Kép",caption:""}]}},children:[]},
    video:{id:"video",type:"video",metadata:{contentVersion:1},props:{src:"/fixture.webm",poster:mediaUrl},children:[]}
  };
  const document={type:"sanci-page-document",schemaVersion:1,activePageId:"url-media-page",pages:{"url-media-page":{id:"url-media-page",rootId:"root",nodes}}};
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("url-media-page","site-default",null,1,JSON.stringify(document),JSON.stringify(document),"URL media","url-media");

  const usage=(await (await f.call("GET","editor",null,{usage:asset.id})).json()).data;
  assert.equal(usage.complete,true);
  assert.deepEqual(new Set(usage.references.map(reference=>reference.path)),new Set([
    "props.src",
    "props.cardContent.imageSrc",
    "props.items[0].src",
    "props.contentModel.items[0].src",
    "props.poster"
  ]),"URL-backed assets must be found in each renderer-supported media source");
  assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id})).status,409,
    "a rendered internal URL prevents archiving the referenced asset");
  const response=await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id);
  assert.equal(response.status,200,"the asset URL embedded in the published Page Model must resolve");
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()),png);

  const overriddenId="40000000-0000-4000-8000-000000000009";
  const overriddenDocument={type:"sanci-page-document",schemaVersion:1,activePageId:"url-media-page",pages:{"url-media-page":{id:"url-media-page",rootId:"root",nodes:{
    root:{id:"root",type:"root",children:["image"]},
    image:{id:"image",type:"image",metadata:{contentVersion:1},props:{assetId:overriddenId,src:mediaUrl,alt:"A Médiatár azonosítója elsőbbséget élvez"},children:[]}
  }}}};
  f.db.prepare("UPDATE pages SET published_content_json=? WHERE id=?").run(JSON.stringify(overriddenDocument),"url-media-page");
  const overridden=await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id);
  assert.equal(overridden.status,404,"a legacy URL cannot authorize an asset when the renderer's Media Library ID overrides it");

  const legacyVideoUpload=await f.call("POST","editor",webm,{name:"legacy-url.webm",contentType:"video/webm"});
  assert.equal(legacyVideoUpload.status,201);
  const legacyVideoAsset=(await legacyVideoUpload.json()).data;
  const legacyAudioUpload=await f.call("POST","editor",wav,{name:"legacy-url.wav",contentType:"audio/wav"});
  assert.equal(legacyAudioUpload.status,201);
  const legacyAudioAsset=(await legacyAudioUpload.json()).data;
  const legacyDocument={type:"sanci-document",pages:[{id:"legacy-url-page",root:{id:"legacy-root",type:"root",children:[
    {id:"legacy-image",type:"image",props:{src:mediaUrl,alt:"Régi kép"},children:[]},
    {id:"legacy-video",type:"video",props:{src:`/media/${legacyVideoAsset.id}`,poster:mediaUrl},children:[]},
    {id:"legacy-audio",type:"audio",props:{src:`/media/${legacyAudioAsset.id}`},children:[]}
  ]}}]};
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("legacy-url-page","site-default",null,1,JSON.stringify(legacyDocument),JSON.stringify(legacyDocument),"Legacy URL media","legacy-url-media");
  const legacyUsage=(await (await f.call("GET","editor",null,{usage:asset.id})).json()).data;
  assert.equal(legacyUsage.complete,true);
  assert.ok(legacyUsage.references.some(reference=>reference.pageId==="legacy-url-page"&&reference.path==="props.src"),
    "legacy Image source URLs remain visible to the usage scanner");
  assert.ok(legacyUsage.references.some(reference=>reference.pageId==="legacy-url-page"&&reference.path==="props.poster"),
    "legacy Video poster URLs remain visible to the usage scanner");
  const legacyVideoUsage=(await (await f.call("GET","editor",null,{usage:legacyVideoAsset.id})).json()).data;
  assert.equal(legacyVideoUsage.complete,true);
  assert.ok(legacyVideoUsage.references.some(reference=>reference.pageId==="legacy-url-page"&&reference.path==="props.src"),
    "legacy Video source URLs remain visible to the usage scanner");
  const legacyAudioUsage=(await (await f.call("GET","editor",null,{usage:legacyAudioAsset.id})).json()).data;
  assert.equal(legacyAudioUsage.complete,true);
  assert.ok(legacyAudioUsage.references.some(reference=>reference.pageId==="legacy-url-page"&&reference.path==="props.src"),
    "legacy Audio source URLs remain visible to the usage scanner");
  assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:legacyVideoAsset.id})).status,409,
    "a legacy rendered video source blocks archival");
  assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:legacyAudioAsset.id})).status,409,
    "a legacy rendered audio source blocks archival");
  const legacyResponse=await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id);
  assert.equal(legacyResponse.status,200,"legacy media renderers may reference the same safe internal URL");
  assert.deepEqual(new Uint8Array(await legacyResponse.arrayBuffer()),png);
  for(const [legacyAsset,bytes] of [[legacyVideoAsset,webm],[legacyAudioAsset,wav]]){
    const delivery=await publishedMediaRoute(new Request(`https://example.test/media/${legacyAsset.id}`),f.env,"site-default",legacyAsset.id);
    assert.equal(delivery.status,200,"the legacy renderer's exact internal source URL authorizes matching media");
    assert.deepEqual(new Uint8Array(await delivery.arrayBuffer()),bytes);
  }

  // Keep these fixtures distinct from the legacy media above so content-addressed
  // upload deduplication cannot make this authored-source regression ambiguous.
  const authoredWebm=Uint8Array.from([...webm,0x01]);
  const authoredWav=Uint8Array.from([...wav,0x01]);
  const authoredVideoUpload=await f.call("POST","editor",authoredWebm,{name:"authored-url.webm",contentType:"video/webm"});
  assert.equal(authoredVideoUpload.status,201);
  const authoredVideo=(await authoredVideoUpload.json()).data;
  const authoredAudioUpload=await f.call("POST","editor",authoredWav,{name:"authored-url.wav",contentType:"audio/wav"});
  assert.equal(authoredAudioUpload.status,201);
  const authoredAudio=(await authoredAudioUpload.json()).data;
  const carouselPng=Uint8Array.from([...png,0x11]);
  const structuredCarouselPng=Uint8Array.from([...png,0x12]);
  const carouselUpload=await f.call("POST","editor",carouselPng,{name:"authored-carousel.png"});
  assert.equal(carouselUpload.status,201);
  const carouselAsset=(await carouselUpload.json()).data;
  const structuredCarouselUpload=await f.call("POST","editor",structuredCarouselPng,{name:"structured-carousel.png"});
  assert.equal(structuredCarouselUpload.status,201);
  const structuredCarouselAsset=(await structuredCarouselUpload.json()).data;
  const authoredDocument={type:"sanci-page-document",schemaVersion:1,activePageId:"authored-url-page",pages:{"authored-url-page":{id:"authored-url-page",rootId:"authored-root",nodes:{
    "authored-root":{id:"authored-root",type:"root",children:["authored-video","authored-audio","authored-carousel","structured-carousel"]},
    "authored-video":{id:"authored-video",type:"video",metadata:{contentVersion:1},props:{src:`/media/${authoredVideo.id}`,controls:true},children:[]},
    "authored-audio":{id:"authored-audio",type:"audio",metadata:{contentVersion:1},props:{src:`/media/${authoredAudio.id}`,controls:true},children:[]},
    "authored-carousel":{id:"authored-carousel",type:"carousel",metadata:{contentVersion:1},props:{items:[{src:`/media/${carouselAsset.id}`,alt:"Dia képe",label:"Dia",content:"Dia leírása"}]},children:[]},
    "structured-carousel":{id:"structured-carousel",type:"carousel",metadata:{structuredContentVersion:1},props:{contentModel:{version:1,items:[{src:`/media/${structuredCarouselAsset.id}`,alt:"Strukturált dia képe",label:"Strukturált dia",content:"Strukturált dia leírása"}]}},children:[]}
  }}}};
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("authored-url-page","site-default",null,1,JSON.stringify(authoredDocument),JSON.stringify(authoredDocument),"Authored URL media","authored-url-media");
  for(const [authoredAsset,bytes,type] of [[authoredVideo,authoredWebm,"video"],[authoredAudio,authoredWav,"audio"]]){
    const authoredUsage=(await (await f.call("GET","editor",null,{usage:authoredAsset.id})).json()).data;
    assert.equal(authoredUsage.complete,true);
    assert.ok(authoredUsage.references.some(reference=>reference.pageId==="authored-url-page"&&reference.path==="props.src"),
      `authored ${type} source URLs remain visible to the usage scanner`);
    assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:authoredAsset.id})).status,409,
      `an authored ${type} source URL blocks archival`);
    const delivery=await publishedMediaRoute(new Request(`https://example.test/media/${authoredAsset.id}`),f.env,"site-default",authoredAsset.id);
    assert.equal(delivery.status,200,`the authored ${type} source URL authorizes matching media`);
    assert.deepEqual(new Uint8Array(await delivery.arrayBuffer()),bytes);
  }
  for(const [carouselImage,bytes,nodeId,path,type] of [
    [carouselAsset,carouselPng,"authored-carousel","props.items[0].src","authored"],
    [structuredCarouselAsset,structuredCarouselPng,"structured-carousel","props.contentModel.items[0].src","structured"]
  ]){
    const carouselUsage=(await (await f.call("GET","editor",null,{usage:carouselImage.id})).json()).data;
    assert.equal(carouselUsage.complete,true);
    assert.ok(carouselUsage.references.some(reference=>reference.pageId==="authored-url-page"&&reference.nodeId===nodeId&&reference.path===path),
      `${type} Carousel image URLs remain visible to the usage scanner`);
    assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:carouselImage.id})).status,409,
      `a rendered ${type} Carousel image URL blocks archival`);
    const delivery=await publishedMediaRoute(new Request(`https://example.test/media/${carouselImage.id}`),f.env,"site-default",carouselImage.id);
    assert.equal(delivery.status,200,`the ${type} Carousel source URL authorizes matching media`);
    assert.deepEqual(new Uint8Array(await delivery.arrayBuffer()),bytes);
  }
});

test('published custom SVG icons protect their same-site sanitized asset from archival',async t=>{
  const f=await fixture(t),svg=new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>');
  f.db.prepare('INSERT INTO users VALUES (?,?,?,?,1)').run('other-editor','other@test.local','Other','editor');
  f.db.prepare("INSERT INTO site_memberships VALUES (?,?,?,'active')").run('other','other-editor','editor');
  f.db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(await hashSessionToken('other-editor'),'other-editor','2999-01-01');
  const uploaded=await f.call('POST','editor',svg,{name:'custom-icon.svg',contentType:'image/svg+xml'});
  assert.equal(uploaded.status,201);
  const asset=(await uploaded.json()).data;
  const nodes={root:{id:'root',type:'root',children:['icon']},icon:{id:'icon',type:'icon',metadata:{contentVersion:1},props:{icon:'star',iconAssetId:asset.id,label:'Saját ikon'},children:[]}};
  const document={type:'sanci-page-document',schemaVersion:1,activePageId:'icon-page',pages:{'icon-page':{id:'icon-page',rootId:'root',nodes}}};
  f.db.prepare('INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)')
    .run('icon-page','site-default',null,1,JSON.stringify(document),JSON.stringify(document),'Ikon','icon');
  const usage=(await (await f.call('GET','editor',null,{usage:asset.id})).json()).data;
  assert.equal(usage.complete,true);
  assert.deepEqual(usage.references.map(reference=>reference.path),['props.iconAssetId','props.iconAssetId'],'both draft and published copies are retained as protected references');
  assert.equal((await f.call('PATCH','editor',JSON.stringify({archived:true}),{id:asset.id})).status,409);
  const response=await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,'site-default',asset.id);
  assert.equal(response.status,200);
  assert.equal(response.headers.get('Content-Type'),'image/svg+xml');

  const otherUpload=await f.call('POST','other-editor',svg,{site:'other',name:'other-custom-icon.svg',contentType:'image/svg+xml'});
  assert.equal(otherUpload.status,201,'an independent Creator can upload the same supported SVG kind to their own site');
  const otherAsset=(await otherUpload.json()).data;
  assert.notEqual(otherAsset.id,asset.id,'distinct Creator uploads receive distinct opaque asset IDs');
  const otherNodes={root:{id:'root',type:'root',children:['icon']},icon:{id:'icon',type:'icon',metadata:{contentVersion:1},props:{icon:'star',iconAssetId:otherAsset.id,label:'Other saját ikon'},children:[]}};
  const otherDocument={type:'sanci-page-document',schemaVersion:1,activePageId:'other-icon-page',pages:{'other-icon-page':{id:'other-icon-page',rootId:'root',nodes:otherNodes}}};
  f.db.prepare('INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)')
    .run('other-icon-page','other',null,1,JSON.stringify(otherDocument),JSON.stringify(otherDocument),'Other ikon','other-icon');
  const otherUsage=(await (await f.call('GET','other-editor',null,{site:'other',usage:otherAsset.id})).json()).data;
  assert.equal(otherUsage.complete,true);
  assert.deepEqual(otherUsage.references.map(reference=>[reference.pageId,reference.path]),[['other-icon-page','props.iconAssetId'],['other-icon-page','props.iconAssetId']],
    'the other Creator usage report includes both of their draft/published custom-icon references');
  assert.equal((await f.call('PATCH','other-editor',JSON.stringify({archived:true}),{site:'other',id:otherAsset.id})).status,409,
    'the second Creator cannot archive their own published custom icon while their page references it');
  assert.equal((await f.call('GET','other-editor',null,{site:'other',id:asset.id})).status,404,
    'the other Creator cannot privately read the first tenant SVG by its valid asset ID');
  assert.equal((await f.call('PATCH','other-editor',JSON.stringify({archived:true}),{site:'other',id:asset.id})).status,404,
    'the other Creator cannot archive the first tenant SVG by its valid asset ID');
  assert.equal((await f.call('GET','editor',null,{id:otherAsset.id})).status,404,
    'the first Creator cannot privately read the second tenant SVG');
  assert.equal((await f.call('PATCH','editor',JSON.stringify({archived:true}),{id:otherAsset.id})).status,404,
    'the first Creator cannot archive the second tenant SVG');
  const otherPrivate=await f.call('GET','other-editor',null,{site:'other',id:otherAsset.id});
  assert.equal(otherPrivate.status,200,'the second Creator can read their own private SVG');
  assert.equal((await publishedMediaRoute(new Request(`https://example.test/media/${otherAsset.id}`),f.env,'other',otherAsset.id)).status,200,
    'the second Creator can serve their published SVG on their own site');
  assert.equal((await publishedMediaRoute(new Request(`https://example.test/media/${otherAsset.id}`),f.env,'site-default',otherAsset.id)).status,404,
    'the first site cannot serve the second Creator published SVG');
});

test("same-origin absolute media URLs remain protected references and publishable",async t=>{
  const f=await fixture(t);
  const upload=await f.call("POST","editor",png,{name:"absolute-origin-media.png"});
  assert.equal(upload.status,201);
  const asset=(await upload.json()).data;
  const mediaUrl=`https://example.test/media/${asset.id}`;
  const document={type:"sanci-page-document",schemaVersion:1,activePageId:"absolute-media-page",pages:{"absolute-media-page":{id:"absolute-media-page",rootId:"root",nodes:{
    root:{id:"root",type:"root",children:["image","alias-image"]},
    image:{id:"image",type:"image",metadata:{contentVersion:1},props:{src:mediaUrl,alt:"Abszolút médiacím"},children:[]},
    "alias-image":{id:"alias-image",type:"image",metadata:{contentVersion:1},props:{src:`https://trusted.example.test/media/${asset.id}`,alt:"Ellenőrzött alias"},children:[]}
  }}}};
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("absolute-media-page","site-default",null,1,JSON.stringify(document),JSON.stringify(document),"Absolute media","absolute-media");

  const usage=(await (await f.call("GET","editor",null,{usage:asset.id})).json()).data;
  assert.equal(usage.complete,true);
  assert.ok(usage.references.some(reference=>reference.pageId==="absolute-media-page"&&reference.path==="props.src"),
    "same-origin absolute source URLs accepted by safeMediaUrl remain visible to usage and archival checks");
  assert.equal(usage.references.filter(reference=>reference.pageId==="absolute-media-page"&&reference.path==="props.src").length,4,
    "both same-origin and verified-alias URLs are trusted in draft and published snapshots");
  assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id})).status,409,
    "a same-origin absolute media reference prevents archival");
  const response=await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id);
  assert.equal(response.status,200,"same-origin absolute media URLs rendered by the page authorize their asset");
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()),png);
  const aliasHead=await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`,{method:"HEAD"}),f.env,"site-default",asset.id);
  assert.equal(aliasHead.status,200,"verified absolute alias references authorize metadata-only HEAD delivery");
  assert.equal(aliasHead.body,null,"absolute alias HEAD delivery must not expose an object body");

  const foreignUpload=await f.call("POST","editor",Uint8Array.from([...png,0x0f]),{name:"foreign-origin.png"});
  assert.equal(foreignUpload.status,201);
  const foreignAsset=(await foreignUpload.json()).data;
  const foreignDocument={type:"sanci-page-document",schemaVersion:1,activePageId:"foreign-media-page",pages:{"foreign-media-page":{id:"foreign-media-page",rootId:"root",nodes:{
    root:{id:"root",type:"root",children:["image"]},
    image:{id:"image",type:"image",metadata:{contentVersion:1},props:{src:`https://attacker.test/media/${foreignAsset.id}`,alt:"Foreign host"},children:[]}
  }}}};
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("foreign-media-page","site-default",null,1,JSON.stringify(foreignDocument),JSON.stringify(foreignDocument),"Foreign media","foreign-media");
  const foreignDelivery=await publishedMediaRoute(new Request(`https://example.test/media/${foreignAsset.id}`),f.env,"site-default",foreignAsset.id);
  assert.equal(foreignDelivery.status,404,"a foreign absolute source must not authorize this tenant's stored media");
});

test("published responsive srcset assets are site-scoped, usage-visible and archive-protected",async t=>{
  const f=await fixture(t);
  const base=(await (await f.call("POST","editor",png,{name:"srcset-base.png"})).json()).data;
  const candidate=(await (await f.call("POST","editor",png,{name:"srcset-960.png"})).json()).data;
  const document={type:"sanci-page-document",schemaVersion:1,activePageId:"srcset-page",pages:{"srcset-page":{id:"srcset-page",rootId:"root",nodes:{
    root:{id:"root",type:"root",children:["image"]},
    image:{id:"image",type:"image",metadata:{contentVersion:1},props:{assetId:base.id,alt:"Változatok",sizes:"100vw",responsiveAssets:[{assetId:candidate.id,width:960}]},children:[]}
  }}}};
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("srcset-page","site-default",null,1,JSON.stringify(document),JSON.stringify(document),"Responsive srcset","responsive-srcset");
  const usage=(await (await f.call("GET","editor",null,{usage:candidate.id})).json()).data;
  assert.equal(usage.complete,true);
  assert.ok(usage.references.some(reference=>reference.pageId==="srcset-page"&&reference.path==="props.responsiveAssets[0].assetId"));
  assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:candidate.id})).status,409,
    "archiving a responsive candidate cannot break the published source set");
  const delivery=await publishedMediaRoute(new Request(`https://example.test/media/${candidate.id}`),f.env,"site-default",candidate.id);
  assert.equal(delivery.status,200,"only the published same-site candidate receives a public media path");
  assert.equal((await publishedMediaRoute(new Request(`https://example.test/media/${candidate.id}`),f.env,"site-other",candidate.id)).status,404,
    "another tenant cannot use the responsive candidate's public delivery path");
});

test("verified media origin lookup failure fails closed for archive and public delivery",async t=>{
  const f=await fixture(t);
  const upload=await f.call("POST","editor",png,{name:"origin-query-failure.png"});
  assert.equal(upload.status,201);
  const asset=(await upload.json()).data;
  const prepare=f.env.DB.prepare.bind(f.env.DB);
  f.env.DB.prepare=sql=>{
    if(sql.includes("FROM site_domains"))throw new Error("verified domain lookup unavailable");
    return prepare(sql);
  };

  const usage=await f.call("GET","editor",null,{usage:asset.id});
  assert.equal(usage.status,409,"an incomplete origin allowlist cannot be treated as an unused asset");
  assert.equal((await usage.json()).error.code,"MEDIA_USAGE_INCOMPLETE");
  const archive=await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id});
  assert.equal(archive.status,409,"origin lookup failure must not mutate the archive state");
  assert.equal(f.db.prepare("SELECT archived_at FROM media WHERE id=?").get(asset.id).archived_at,null);

  const publicResponse=await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id);
  assert.equal(publicResponse.status,404,"public access cannot be proven when the tenant origin query fails");
  assert.equal(f.mediaReads.count,0,"fail-closed public authorization must not read R2");
});

test("revoked or incomplete verified aliases lose absolute media authorization",async t=>{
  const f=await fixture(t);
  const upload=await f.call("POST","editor",png,{name:"alias-lifecycle.png"});
  assert.equal(upload.status,201);
  const asset=(await upload.json()).data;
  const document={type:"sanci-page-document",schemaVersion:1,activePageId:"alias-page",pages:{"alias-page":{id:"alias-page",rootId:"root",nodes:{
    root:{id:"root",type:"root",children:["image"]},
    image:{id:"image",type:"image",metadata:{contentVersion:1},props:{src:`https://trusted.example.test/media/${asset.id}`,alt:"Alias lifecycle"},children:[]}
  }}}};
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("alias-page","site-default",null,1,JSON.stringify(document),JSON.stringify(document),"Alias lifecycle","alias-lifecycle");
  assert.equal((await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id)).status,200);
  f.db.prepare("UPDATE site_domains SET status='revoked' WHERE hostname='trusted.example.test'").run();
  assert.equal((await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id)).status,404,
    "revoked tenant alias cannot authorize an absolute media source");
  f.db.prepare("UPDATE site_domains SET status='verified',verified_at=NULL WHERE hostname='trusted.example.test'").run();
  assert.equal((await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id)).status,404,
    "an incomplete verified alias cannot authorize an absolute media source");
});

test("another site's verified alias cannot authorize this site's media",async t=>{
  const f=await fixture(t);
  f.db.prepare("INSERT INTO site_domains VALUES(?,?,?,?,?)").run("other-site.example.test","other","verified","2026-01-01T00:00:00Z","test");
  const upload=await f.call("POST","editor",png,{name:"cross-site-alias.png"});
  assert.equal(upload.status,201);
  const asset=(await upload.json()).data;
  const source=`https://other-site.example.test/media/${asset.id}`;
  const document={pages:{"alias-isolation-page":{rootId:"root",nodes:{
    root:{type:"root",children:["image"]},
    image:{type:"image",metadata:{contentVersion:1},props:{src:source,alt:"Other tenant"}}
  }}}};
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("alias-isolation-page","site-default",null,1,JSON.stringify(document),JSON.stringify(document),"Alias isolation","alias-isolation");
  const usage=(await (await f.call("GET","editor",null,{usage:asset.id})).json()).data;
  assert.equal(usage.complete,true);
  assert.equal(usage.references.length,0,"another tenant's verified hostname cannot become an owned media reference");
  const delivery=await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id);
  assert.equal(delivery.status,404,"another tenant's alias cannot authorize public delivery");
  assert.equal(f.mediaReads.count,0,"cross-site alias denial must happen before R2 reads");
});

test("uppercase UUID media references remain protected and publicly deliverable",async t=>{
  const f=await fixture(t);
  const upload=await f.call("POST","editor",png,{name:"imported-uppercase-id.png"});
  assert.equal(upload.status,201);
  const asset=(await upload.json()).data;
  const upper=asset.id.toUpperCase();
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",{type:"image",props:{assetId:upper}}),null,
    "publication accepts the same UUID casing as the renderer");
  const document={pages:{"uppercase-media-page":{rootId:"root",nodes:{
    root:{type:"root",children:["image","image-id"]},
    image:{type:"image",metadata:{contentVersion:1},props:{src:`/media/${upper}`,alt:"Imported image"}},
    "image-id":{type:"image",props:{assetId:upper,alt:"Imported asset ID"}}
  }}}};
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("uppercase-media-page","site-default",null,1,JSON.stringify(document),JSON.stringify(document),"Uppercase media","uppercase-media");
  const usage=(await (await f.call("GET","editor",null,{usage:asset.id})).json()).data;
  assert.ok(usage.references.some(ref=>ref.pageId==="uppercase-media-page"&&ref.path==="props.src"));
  assert.ok(usage.references.some(ref=>ref.pageId==="uppercase-media-page"&&ref.path==="props.assetId"));
  assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id})).status,409);
  const delivered=await publishedMediaRoute(new Request(`https://example.test/media/${upper}`),f.env,"site-default",upper);
  assert.equal(delivered.status,200);
  assert.deepEqual(new Uint8Array(await delivered.arrayBuffer()),png);
});

test("media URL references match renderer normalization and reject invalid path variants",async t=>{
  const f=await fixture(t);
  const upload=await f.call("POST","editor",gif,{name:"whitespace-url.gif",contentType:"image/gif"});
  assert.equal(upload.status,201);
  const asset=(await upload.json()).data;
  const document={type:"sanci-page-document",schemaVersion:1,activePageId:"whitespace-url-page",pages:{"whitespace-url-page":{
    id:"whitespace-url-page",rootId:"root",nodes:{
      root:{id:"root",type:"root",children:["image"]},
      image:{id:"image",type:"image",metadata:{contentVersion:1},props:{src:` \t/media/${asset.id} \r\n`,alt:"Whitespace-t hagyó importált URL"},children:[]}
    }
  }}};
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("whitespace-url-page","site-default",null,1,JSON.stringify(document),JSON.stringify(document),"Whitespace media","whitespace-media");

  const usage=(await (await f.call("GET","editor",null,{usage:asset.id})).json()).data;
  assert.equal(usage.complete,true);
  assert.ok(usage.references.some(reference=>reference.pageId==="whitespace-url-page"&&reference.nodeId==="image"&&reference.path==="props.src"),
    "usage scanning must normalize the same leading/trailing whitespace as safeMediaUrl");
  const delivered=await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id);
  assert.equal(delivered.status,200,"the renderer normalizes this URL and therefore its asset must remain publicly resolvable");
  assert.deepEqual(new Uint8Array(await delivered.arrayBuffer()),gif);
  assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id})).status,409,
    "renderer-normalized internal media cannot be archived as unused");
  const trailingSlashUrl=`/media/${asset.id}/`;
  const trailingSlashDocument={type:"sanci-page-document",schemaVersion:1,activePageId:"trailing-slash-page",pages:{"trailing-slash-page":{
    id:"trailing-slash-page",rootId:"root",nodes:{
      root:{id:"root",type:"root",children:["image"]},
      image:{id:"image",type:"image",metadata:{contentVersion:1},props:{src:trailingSlashUrl,alt:"Záró perjeles belső média-URL"},children:[]}
    }
  }}};
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("trailing-slash-page","site-default",null,1,JSON.stringify(trailingSlashDocument),JSON.stringify(trailingSlashDocument),"Trailing slash media","trailing-slash-media");
  const trailingUsage=(await (await f.call("GET","editor",null,{usage:asset.id})).json()).data;
  assert.ok(trailingUsage.references.some(reference=>reference.pageId==="trailing-slash-page"&&reference.path==="props.src"),
    "the usage scanner treats a renderer-accepted trailing-slash path as an internal reference");
  const trailingSlashDelivery=await publishedMediaRoute(new Request(`https://example.test${trailingSlashUrl}`),f.env,"site-default",asset.id+"/");
  assert.equal(trailingSlashDelivery.status,200,"the public route must deliver the same renderer-accepted trailing-slash media URL");
  assert.deepEqual(new Uint8Array(await trailingSlashDelivery.arrayBuffer()),gif);

  const malformedUpload=await f.call("POST","editor",png,{name:"invalid-backslash-url.png"});
  assert.equal(malformedUpload.status,201);
  const malformedAsset=(await malformedUpload.json()).data;
  const malformedDocument={type:"sanci-page-document",schemaVersion:1,activePageId:"malformed-url-page",pages:{"malformed-url-page":{
    id:"malformed-url-page",rootId:"root",nodes:{
      root:{id:"root",type:"root",children:["image"]},
      image:{id:"image",type:"image",metadata:{contentVersion:1},props:{src:`/media/${malformedAsset.id}\\`,alt:"Hibás URL"},children:[]}
    }
  }}};
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("malformed-url-page","site-default",null,1,JSON.stringify(malformedDocument),JSON.stringify(malformedDocument),"Malformed media","malformed-media");
  const malformedUsage=(await (await f.call("GET","editor",null,{usage:malformedAsset.id})).json()).data;
  assert.equal(malformedUsage.complete,true);
  assert.deepEqual(malformedUsage.references,[],"URL parser backslash normalization must not invent a renderer-valid media reference");
  assert.equal((await publishedMediaRoute(new Request(`https://example.test/media/${malformedAsset.id}`),f.env,"site-default",malformedAsset.id)).status,404,
    "a backslash path rejected by safeMediaUrl must not grant public media access");
});

test("publication and public media delivery reject assets used in a different media role",async t=>{
 const f=await fixture(t);
 const assets=[
  {id:"10000000-0000-4000-8000-000000000001",mime:"image/png",key:"image.png",bytes:png},
  {id:"10000000-0000-4000-8000-000000000002",mime:"video/webm",key:"video.webm",bytes:webm},
  {id:"10000000-0000-4000-8000-000000000003",mime:"audio/wav",key:"audio.wav",bytes:wav}
 ];
 for(const asset of assets){
  f.db.prepare("INSERT INTO media(id,object_key,original_name,mime_type,size_bytes,alt_text,site_id) VALUES(?,?,?,?,?,?,?)").run(asset.id,asset.key,asset.key,asset.mime,asset.bytes.length,"","site-default");
  f.files.set(asset.key,asset.bytes);
 }
 const [image,video,audio]=assets;
 const page=document=>f.db.prepare("INSERT OR REPLACE INTO pages(id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)").run(
  "typed-media-page","site-default",null,1,JSON.stringify(document),"{}","Typed media","typed-media"
 );
 const documentFor=node=>({type:"sanci-page-document",schemaVersion:1,activePageId:"typed-media-page",pages:{"typed-media-page":{id:"typed-media-page",rootId:"root",nodes:{root:{id:"root",type:"root",metadata:{rootStyleVersion:1},children:[node.id]},[node.id]:node}}}});
 const valid=[
  {id:"image-node",type:"image",metadata:{contentVersion:1},props:{assetId:image.id,tabletAssetId:image.id,mobileAssetId:image.id}},
  {id:"video-node",type:"video",metadata:{editorContentVersion:1},props:{assetId:video.id}},
  {id:"audio-node",type:"audio",metadata:{editorContentVersion:1},props:{assetId:audio.id}},
  {id:"root",type:"root",metadata:{rootStyleVersion:1},style:{backgroundAssetId:image.id},children:[]},
  {id:"card",type:"card",metadata:{cardContentVersion:1},props:{cardContent:{version:1,title:"Card",description:"",variant:"solid",imageSrc:"",imageAssetId:image.id,imageAlt:"Cover",actionLabel:"",actionHref:"",newWindow:false}}},
  {id:"video-poster",type:"video",metadata:{contentVersion:1},props:{src:"https://example.test/clip.webm",posterAssetId:image.id}},
  {id:"gallery",type:"gallery",metadata:{contentVersion:1},props:{items:[{assetId:image.id,tabletAssetId:image.id,mobileAssetId:image.id,alt:"Cover",caption:""}]}},
  {id:"carousel",type:"carousel",metadata:{contentVersion:1},props:{items:[{assetId:image.id,tabletAssetId:image.id,mobileAssetId:image.id,alt:"Dia",caption:""}]}},
  {id:"disclosure",type:"dropdown",metadata:{contentVersion:1},props:{items:[{title:"Details",assetId:image.id,alt:"Cover"}]}}
 ];
 for(const node of valid)assert.equal(await validatePublicationAssets(f.env.DB,"site-default",documentFor(node)),null,`${node.type} accepts its matching media type`);
 const card={id:"card",type:"card",metadata:{cardContentVersion:1},props:{cardContent:{version:1,title:"Card",description:"",variant:"solid",imageSrc:"",imageAssetId:audio.id,imageAlt:"Cover",actionLabel:"",actionHref:"",newWindow:false}}};
 const wrongImage={id:"image-node",type:"image",metadata:{contentVersion:1},props:{assetId:image.id,mobileAssetId:video.id}};
 const wrongVideo={id:"video-node",type:"video",metadata:{editorContentVersion:1},props:{assetId:image.id}};
 const wrongAudio={id:"audio-node",type:"audio",metadata:{editorContentVersion:1},props:{assetId:video.id}};
 const background={id:"root",type:"root",metadata:{rootStyleVersion:1},style:{backgroundAssetId:video.id},children:[]};
 const poster={id:"video-node",type:"video",metadata:{contentVersion:1},props:{src:"https://example.test/clip.webm",posterAssetId:audio.id}};
 const gallery={id:"gallery",type:"gallery",metadata:{contentVersion:1},props:{items:[{assetId:image.id,mobileAssetId:video.id,alt:"Clip",caption:""}]}};
 const disclosure={id:"disclosure",type:"accordion",metadata:{contentVersion:1},props:{items:[{title:"Details",assetId:video.id,alt:"Clip"}]}};
 for(const [label,node] of [["image element",wrongImage],["video element",wrongVideo],["audio element",wrongAudio],["card image",card],["page background",background],["video poster",poster],["gallery item",gallery],["disclosure image",disclosure]]){
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",documentFor(node)),"MEDIA_NOT_FOUND",`${label} rejects MIME incompatible with its role`);
 }

 for(const [label,document,asset] of [
  ["image element",documentFor(wrongImage),video],
  ["page background",documentFor(background),video],
  ["Card image",documentFor(card),audio],
  ["video poster",documentFor(poster),audio],
  ["gallery image",documentFor(gallery),video],["disclosure image",documentFor(disclosure),video]
 ]){
  page(document);
  assert.equal((await publishedMediaRoute(new Request("https://example.test/media/"+asset.id),f.env,"site-default",asset.id)).status,404,`${label} cannot publish another media kind`);
 }
});

test("WebVTT captions and transcripts stay private until a same-site published media node references them",async t=>{
 const f=await fixture(t);
 const upload=async(bytes,name,contentType)=>f.call("POST","editor",bytes,{name,contentType});
 const valid=await upload(webvtt,"felirat.vtt","text/vtt");
 assert.equal(valid.status,201,"strict UTF-8 WebVTT is accepted as its own media type");
 const caption=(await valid.json()).data;
 assert.equal(caption.mimeType,"text/vtt");
 assert.equal((await upload(new TextEncoder().encode("WEBVTTX\n"),"invalid.vtt","text/vtt")).status,415,"a lookalike header is rejected");
 assert.equal((await upload(new Uint8Array([0xff,0xfe,0x00]),"binary.vtt","text/vtt")).status,415,"non-UTF-8 binary is rejected");
 assert.equal((await upload(png,"wrong.vtt","text/vtt")).status,415,"the declared type cannot relabel a binary image as WebVTT");
 const video="40000000-0000-4000-8000-000000000001";
 f.db.prepare("INSERT INTO media(id,object_key,original_name,mime_type,size_bytes,alt_text,site_id) VALUES(?,?,?,?,?,?,?)")
  .run(video,"video.webm","video.webm","video/webm",webm.length,"","site-default");
 f.files.set("video.webm",webm);
 const media=()=>publishedMediaRoute(new Request("https://example.test/media/"+caption.id),f.env,"site-default",caption.id);
 assert.equal((await media()).status,404,"a saved media file is private before the page is published");
 const page=document=>f.db.prepare("INSERT OR REPLACE INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
  .run("captions-page","site-default",null,1,JSON.stringify(document),"{}","Captions","captions");
 const videoNode={id:"video",type:"video",props:{assetId:video,captionsAssetId:caption.id,captionsLanguage:"hu"}};
 const documentFor=node=>({type:"sanci-page-document",schemaVersion:1,activePageId:"captions-page",pages:{"captions-page":{id:"captions-page",rootId:"root",nodes:{root:{id:"root",type:"root",children:["video"]},video:node}}}});
 assert.equal(await validatePublicationAssets(f.env.DB,"site-default",documentFor(videoNode)),null,"only the captions role accepts text/vtt");
 const authoredVideo={...videoNode,metadata:{contentVersion:1}};
 assert.equal(await validatePublicationAssets(f.env.DB,"site-default",documentFor(authoredVideo),new Set()),null,"the authored video renderer's explicit track is a published VTT use");
 f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
  .run("captions-page","site-default",null,0,null,JSON.stringify(documentFor(videoNode)),"Captions","captions");
 const draftUsage=(await (await f.call("GET","editor",null,{usage:caption.id})).json()).data;
 assert.ok(draftUsage.references.some(reference=>reference.source==="draft"&&reference.path==="props.captionsAssetId"),"usage and archive safety include a saved caption-track reference");
 assert.equal((await media()).status,404,"saving the video and caption track does not grant public delivery");
 page(documentFor(videoNode));
 const delivered=await media();
 assert.equal(delivered.status,200,"separate Publish enables VTT delivery for its same-site video");
 assert.equal(delivered.headers.get("Content-Type"),"text/vtt");
 assert.deepEqual(new Uint8Array(await delivered.arrayBuffer()),webvtt);
 assert.equal((await publishedMediaRoute(new Request("https://example.test/media/"+caption.id),f.env,"other",caption.id)).status,404,"another tenant cannot read the caption asset");
 page(documentFor(authoredVideo));
 const authoredDelivered=await media();
 assert.equal(authoredDelivered.status,200,"separate Publish enables the authored video's same-site VTT track");
 assert.equal(authoredDelivered.headers.get("Content-Type"),"text/vtt");
 assert.deepEqual(new Uint8Array(await authoredDelivered.arrayBuffer()),webvtt);
 const audio="40000000-0000-4000-8000-000000000002";
 f.db.prepare("INSERT INTO media(id,object_key,original_name,mime_type,size_bytes,alt_text,site_id) VALUES(?,?,?,?,?,?,?)")
  .run(audio,"audio.wav","audio.wav","audio/wav",16,"","site-default");
 f.files.set("audio.wav",new Uint8Array(16));
 const audioNode={id:"audio",type:"audio",props:{assetId:audio,captionsAssetId:caption.id,captionsLanguage:"en-US"},metadata:{contentVersion:1}};
 assert.equal(await validatePublicationAssets(f.env.DB,"site-default",documentFor(audioNode),new Set()),null,"audio transcript is compatible with a same-site text/vtt asset");
 page(documentFor(audioNode));
 const audioDelivered=await media();
 assert.equal(audioDelivered.status,200,"separate Publish exposes the authored Audio transcript");
 assert.equal(audioDelivered.headers.get("Content-Type"),"text/vtt");
 assert.deepEqual(new Uint8Array(await audioDelivered.arrayBuffer()),webvtt);
 assert.equal((await publishedMediaRoute(new Request("https://example.test/media/"+caption.id),f.env,"other",caption.id)).status,404,"another tenant cannot read an audio transcript");
 for(const node of [
  {...videoNode,props:{...videoNode.props,captionsLanguage:""}},
  {...videoNode,type:"image"},
  {...videoNode,props:{...videoNode.props,assetId:"",src:""}}
 ]){
  page(documentFor(node));
  assert.equal((await media()).status,404,"missing language, wrong node type, or missing video source cannot publish VTT");
 }
 page(documentFor(videoNode));
 f.db.prepare("UPDATE media SET archived_at='2026-12-18' WHERE id=?").run(caption.id);
 assert.equal((await media()).status,404,"archived captions are never publicly delivered");
});

test("publication validates local media URLs against site, archive state and media role",async t=>{
  const f=await fixture(t);
  const image="20000000-0000-4000-8000-000000000001";
  const archived="20000000-0000-4000-8000-000000000002";
  const video="20000000-0000-4000-8000-000000000003";
  const foreign="20000000-0000-4000-8000-000000000004";
  for(const [id,mime,site,archivedAt] of [
    [image,"image/png","site-default",null],
    [archived,"image/png","site-default","2026-11-01"],
    [video,"video/webm","site-default",null],
    [foreign,"image/png","other",null]
  ])f.db.prepare("INSERT INTO media(id,object_key,original_name,mime_type,size_bytes,alt_text,site_id,archived_at) VALUES(?,?,?,?,?,?,?,?)")
    .run(id,id,id,mime,20,"",site,archivedAt);
  const imageNode=props=>({type:"image",metadata:{contentVersion:1},props});
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",imageNode({src:`/media/${image}`})),null);
  for(const src of [`/%6dedia/${image}`,`/media%2f${image}`]){
    assert.equal(await validatePublicationAssets(f.env.DB,"site-default",imageNode({src})),"MEDIA_NOT_FOUND",
      `an encoded reserved media route cannot bypass Publish: ${src}`);
  }
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",imageNode({src:`/api/admin/media?id=${image}`})),"MEDIA_NOT_FOUND",
    "a private editor preview URL cannot become a public authored image source");
  for(const src of [`/api/%61dmin/media?id=${image}`,`/%61pi/admin/media?id=${image}`,`/api/admin%2fmedia?id=${image}`]){
    assert.equal(await validatePublicationAssets(f.env.DB,"site-default",imageNode({src})),"MEDIA_NOT_FOUND",
      `an encoded private preview cannot become public: ${src}`);
  }
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",imageNode({assetId:image,src:`/api/admin/media?id=${image}`})),null,
    "a selected library asset still overrides a stale private preview fallback");
  for(const id of [archived,video,foreign]){
    assert.equal(await validatePublicationAssets(f.env.DB,"site-default",imageNode({src:`/media/${id.toUpperCase()}`})),"MEDIA_NOT_FOUND",id);
  }
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",{type:"gallery",props:{items:[{src:`/media/${video}`,alt:"Wrong role"}]}}),"MEDIA_NOT_FOUND");
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",{type:"video",props:{src:"https://example.test/clip.webm",poster:`/media/${archived}`}}),"MEDIA_NOT_FOUND");
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",{type:"card",props:{cardContent:{imageSrc:`/media/${archived}`}}}),"MEDIA_NOT_FOUND");
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",imageNode({assetId:image,src:`/media/${archived}`})),null,
    "the renderer uses assetId before a stale src fallback");
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",imageNode({assetId:'00000000-0000-0000-0000-000000000000',src:`/media/${image}`})),null,
    "a malformed imported assetId cannot suppress the renderer's valid src fallback");
  assert.match(authoredNodeHtml(imageNode({assetId:'00000000-0000-0000-0000-000000000000',src:`/media/${image}`,alt:'Active image'})),new RegExp(`/media/${image}`),
    "the renderer must use the same valid src fallback that publication validates");
  assert.match(authoredNodeHtml({type:'video',props:{assetId:'00000000-0000-0000-0000-000000000000',src:'https://trusted.example.test/clip.webm',posterAssetId:'00000000-0000-0000-0000-000000000000',poster:`/media/${image}`}}),new RegExp(`src="https://trusted.example.test/clip.webm"[^>]*poster="/media/${image}"`),
    "video and poster fallbacks must use the same strict ID contract as publication");
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",{type:"carousel",props:{contentModel:{version:1,items:[{assetId:image,label:"Dia",content:"Leírás",src:`/media/${archived}`,alt:"Borítókép"}]}}}),"MEDIA_NOT_FOUND",
    "structured carousel renders src and must not treat an ignored imported assetId as its source");
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",{type:"gallery",props:{contentModel:{version:1,items:[{assetId:image,src:`/media/${archived}`,alt:"Borítókép"}]}}}),"MEDIA_NOT_FOUND",
    "structured gallery also renders src rather than an imported assetId");
  assert.equal(hasAbsoluteMediaLibraryUrl({type:"carousel",props:{contentModel:{version:1,items:[{assetId:image,src:`https://trusted.example.test/media/${archived}`,label:"Dia",content:"Leírás",alt:"Borítókép"}]}}}),true,
    "an ignored structured assetId must not suppress verified-alias preflight for the rendered src");
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",imageNode({src:"https://images.example.test/remote.png"})),null,
    "external HTTPS media remains outside this site's D1 library");
  for(const path of ['/media/not-a-uuid','/media/','/media/6b1c2e65-e46e-4764-b234-123456789abc/extra']){
    assert.equal(await validatePublicationAssets(f.env.DB,"site-default",imageNode({src:path})),"MEDIA_NOT_FOUND",
      `the reserved media route cannot publish a broken reference: ${path}`);
  }
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",imageNode({assetId:image,src:'/media/not-a-uuid'})),null,
    "the selected asset still takes precedence over a stale fallback URL");
  const alias=new Set(["https://trusted.example.test"]);
  assert.equal(hasAbsoluteMediaLibraryUrl(imageNode({src:`HTTPS://trusted.example.test/media/${archived}`})),true,
    "an uppercase HTTPS scheme still requires verified-origin preflight");
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",imageNode({src:`HTTPS://trusted.example.test/media/${archived}`}),alias),"MEDIA_NOT_FOUND",
    "an uppercase HTTPS alias cannot publish archived media");
  assert.equal(hasAbsoluteMediaLibraryUrl(imageNode({src:`HTTPS://trusted.example.test/api/admin/media?id=${image}`})),true,
    "an uppercase HTTPS private preview still requires verified-origin preflight");
  assert.equal(hasAbsoluteMediaLibraryUrl(imageNode({src:`https://trusted.example.test/api/admin/media?id=${image}`})),true);
  assert.equal(hasAbsoluteMediaLibraryUrl(imageNode({src:`https://trusted.example.test/api/%61dmin/media?id=${image}`})),true,
    "an encoded private alias still requires the verified-origin preflight");
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",imageNode({src:`https://trusted.example.test/api/%61dmin/media?id=${image}`}),alias),"MEDIA_NOT_FOUND",
    "an encoded private preview on a verified alias cannot publish");
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",imageNode({src:`https://trusted.example.test/api/admin/media?id=${image}`}),alias),"MEDIA_NOT_FOUND",
    "the site's verified HTTPS alias cannot publish its private media preview route");
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",imageNode({src:'https://trusted.example.test/media/not-a-uuid'}),alias),"MEDIA_NOT_FOUND",
    "a verified alias cannot publish a broken reserved media route");
  assert.equal(hasAbsoluteMediaLibraryUrl(imageNode({src:`https://trusted.example.test/media/${archived}`})),true);
  assert.equal(hasAbsoluteMediaLibraryUrl(imageNode({src:`https://trusted.example.test/%6dedia/${archived}`})),true,
    "an encoded reserved media route on a verified alias requires origin preflight");
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",imageNode({src:`https://trusted.example.test/%6dedia/${archived}`}),alias),"MEDIA_NOT_FOUND",
    "an encoded alias route cannot bypass archive validation");
  assert.equal(hasAbsoluteMediaLibraryUrl(imageNode({src:'https://trusted.example.test/media/'})),true);
  assert.equal(hasAbsoluteMediaLibraryUrl(imageNode({src:`https://trusted.example.test/media/${archived}/extra`})),true);
  assert.equal(hasAbsoluteMediaLibraryUrl(imageNode({assetId:image,src:`https://trusted.example.test/media/${archived}`})),false);
  assert.equal(hasAbsoluteMediaLibraryUrl(imageNode({assetId:'00000000-0000-0000-0000-000000000000',src:`https://trusted.example.test/media/${archived}`})),true);
  assert.equal(hasAbsoluteMediaLibraryUrl(imageNode({src:`/media/${archived}`})),false);
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",imageNode({src:`https://trusted.example.test/media/${archived}`}),alias),"MEDIA_NOT_FOUND",
    "the site's verified media alias cannot publish an archived asset");
  assert.equal(await validatePublicationAssets(f.env.DB,"site-default",imageNode({src:`https://other-site.example.test/media/${archived}`}),alias),null,
    "another site's origin is not treated as this site's media library");
});

test("URL media references cannot deliver an asset with an incompatible rendered role",async t=>{
  const f=await fixture(t);
  const videoResponse=await f.call("POST","editor",webm,{name:"wrong-image-role.webm",contentType:"video/webm"});
  assert.equal(videoResponse.status,201);
  const video=(await videoResponse.json()).data;
  const audioResponse=await f.call("POST","editor",wav,{name:"wrong-poster-role.wav",contentType:"audio/wav"});
  assert.equal(audioResponse.status,201);
  const audio=(await audioResponse.json()).data;
  const nodes={
    root:{type:"root",children:["image","gallery","carousel","poster"]},
    image:{type:"image",metadata:{contentVersion:1},props:{src:`/media/${video.id}`}},
    gallery:{type:"gallery",metadata:{contentVersion:1},props:{items:[{src:`/media/${video.id}`,alt:"Clip"}]}},
    carousel:{type:"carousel",metadata:{structuredContentVersion:1},props:{contentModel:{version:1,items:[{src:`/media/${video.id}`,alt:"Clip"}]}}},
    poster:{type:"video",metadata:{contentVersion:1},props:{src:"/clip.webm",poster:`/media/${audio.id}`}}
  };
  const document={pages:{"wrong-role-page":{rootId:"root",nodes}}};
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("wrong-role-page","site-default",null,1,JSON.stringify(document),JSON.stringify(document),"Wrong roles","wrong-roles");
  for(const asset of [video,audio]){
    const usage=(await (await f.call("GET","editor",null,{usage:asset.id})).json()).data;
    assert.equal(usage.complete,true);
    assert.ok(usage.references.length>0,"archive audit conservatively keeps the malformed reference");
    assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id})).status,409);
    assert.equal((await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id)).status,404,
      "a rendered image role cannot authorize video or audio bytes");
  }
  assert.equal(f.mediaReads.count,0,"incompatible media roles must be rejected before R2 reads");
});



test("published responsive root backgrounds resolve per viewport while usage and archive retain every draft reference",async t=>{
  const f=await fixture(t);
  const sources=[
    ["base.png",png,"image/png"],
    ["desktop.gif",gif,"image/gif"],
    ["mobile.png",Uint8Array.from([...png,0x21]),"image/png"]
  ];
  const assets=[];
  for(const [name,bytes,mime] of sources){
    const response=await f.call("POST","editor",bytes,{name,contentType:mime});
    assert.equal(response.status,201,"fixture upload "+name);
    assets.push((await response.json()).data);
  }
  const [base,desktop,mobile]=assets;
  const pageId="responsive-background-page";
  const node={
    id:"root",type:"root",metadata:{rootStyleVersion:1},children:[],
    style:{backgroundAssetId:base.id.toUpperCase()},
    responsive:{
      desktop:{backgroundAssetId:desktop.id.toUpperCase()},
      tablet:{backgroundAssetId:"none"},
      mobile:{backgroundAssetId:mobile.id.toUpperCase()}
    }
  };
  const document={type:"sanci-page-document",schemaVersion:1,activePageId:pageId,
    pages:{[pageId]:{id:pageId,rootId:"root",nodes:{root:node}}}};
  const sql="INSERT INTO pages(id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)";
  f.db.prepare(sql).run(pageId,"site-default",null,1,JSON.stringify(document),JSON.stringify(document),"Responsive background","responsive-background");
  const deliver=asset=>publishedMediaRoute(new Request("https://example.test/media/"+asset.id.toUpperCase()),f.env,"site-default",asset.id.toUpperCase());

  assert.equal((await deliver(base)).status,404,
    "a root base ID shadowed on all viewports must not authorize public media");
  assert.equal(f.mediaReads.count,0,"shadowed private background must not read its R2 body");
  for(const [asset,bytes] of [[desktop,gif],[mobile,Uint8Array.from([...png,0x21])]]){
    const response=await deliver(asset);
    assert.equal(response.status,200,"published "+asset.id+" is rendered on at least one viewport");
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes);
  }
  for(const [asset,path] of [[base,"style.backgroundAssetId"],[desktop,"responsive.desktop.backgroundAssetId"],[mobile,"responsive.mobile.backgroundAssetId"]]){
    const response=await f.call("GET","editor",null,{usage:asset.id});
    assert.equal(response.status,200);
    const usage=(await response.json()).data;
    assert.equal(usage.complete,true,"site-scoped usage scan completes");
    assert.ok(usage.references.some(ref=>ref.pageId===pageId&&ref.path===path&&ref.source==="published"),
      "published snapshot retains the "+path+" ID");
    assert.ok(usage.references.some(ref=>ref.pageId===pageId&&ref.path===path&&ref.source==="draft"),
      "private draft retains the "+path+" ID even when hidden by cascading");
    assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id})).status,409,
      "do not archive assets still referenced by a saved Page Model");
    assert.equal(f.db.prepare("SELECT archived_at FROM media WHERE id=?").get(asset.id).archived_at,null);
  }

  const inherited=structuredClone(document);
  inherited.pages[pageId].nodes.root.responsive={desktop:{backgroundAssetId:base.id.toUpperCase()}};
  f.db.prepare("UPDATE pages SET published_content_json=? WHERE id=?").run(JSON.stringify(inherited),pageId);
  assert.equal((await deliver(base)).status,200,
    "without tablet/mobile overrides the desktop UUID must be inherited and publicly deliverable");
  for(const unused of [desktop,mobile])assert.equal((await deliver(unused)).status,404,
    "obsolete published override must stop authorizing public delivery even if still present in the draft");

  const legacy=structuredClone(inherited);
  delete legacy.pages[pageId].nodes.root.metadata.rootStyleVersion;
  f.db.prepare("UPDATE pages SET published_content_json=? WHERE id=?").run(JSON.stringify(legacy),pageId);
  assert.equal((await deliver(base)).status,404,
    "unversioned legacy root does not render canonical background assets");
});

test("published media access follows background element visibility and never traverses leaf descendants",async t=>{
  const f=await fixture(t);
  const response=await f.call("POST","editor",png,{name:"visibility-background.png"});
  assert.equal(response.status,201);
  const asset=(await response.json()).data;
  const pageId="background-visibility-page";
  const section={id:"section",type:"section",parentId:"root",children:[],
    style:{backgroundAssetId:asset.id.toUpperCase()},
    visibility:{desktop:false,tablet:false,mobile:false}};
  const document={pages:{[pageId]:{rootId:"root",nodes:{
    root:{id:"root",type:"root",children:["section"]},
    section
  }}}};
  const sql="INSERT INTO pages(id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)";
  f.db.prepare(sql).run(pageId,"site-default",null,1,JSON.stringify(document),JSON.stringify(document),"Background visibility","background-visibility");
  const deliver=()=>publishedMediaRoute(new Request("https://example.test/media/"+asset.id),f.env,"site-default",asset.id);

  assert.equal((await deliver()).status,404,"a hidden background cannot make private media public");
  assert.equal(f.mediaReads.count,0,"denied background never reads R2");
  const report=await f.call("GET","editor",null,{usage:asset.id});
  assert.equal(report.status,200);
  const usage=(await report.json()).data;
  assert.equal(usage.complete,true);
  assert.ok(usage.references.some(ref=>ref.path==="style.backgroundAssetId"&&ref.source==="draft"),
    "the usage scanner protects hidden but saved draft media");
  assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id})).status,409,
    "hidden but referenced media still cannot be archived");

  const visible=structuredClone(document);
  visible.pages[pageId].nodes.section.visibility.mobile=true;
  f.db.prepare("UPDATE pages SET published_content_json=? WHERE id=?").run(JSON.stringify(visible),pageId);
  const delivered=await deliver();
  assert.equal(delivered.status,200,"a visible mobile background grants its actual public media route");
  assert.deepEqual(new Uint8Array(await delivered.arrayBuffer()),png);

  const leaf=structuredClone(visible);
  leaf.pages[pageId].nodes.root.children=["image"];
  leaf.pages[pageId].nodes.image={id:"image",type:"image",children:["section"],props:{alt:"Kép"}};
  f.db.prepare("UPDATE pages SET published_content_json=? WHERE id=?").run(JSON.stringify(leaf),pageId);
  assert.equal((await deliver()).status,404,
    "a background under a leaf node that drops its children cannot authorize public media");

  // 77.44.7.D: the authored Page Model must have the same child-edge
  // reachability rule as the live renderer (PR #327). An authored Heading
  // consumes no children even when imported data contains cycles, duplicate
  // IDs and references to a separate, otherwise healthy section.
  const authoredLeaf=structuredClone(visible);
  authoredLeaf.pages[pageId].nodes.heading={
    id:"heading",type:"heading",parentId:"root",
    metadata:{contentVersion:1},props:{text:"Read-only legacy repair"},
    children:["heading","section","root","section"]
  };
  authoredLeaf.pages[pageId].nodes.root.children=["heading"];
  f.db.prepare("UPDATE pages SET published_content_json=? WHERE id=?")
    .run(JSON.stringify(authoredLeaf),pageId);
  assert.equal((await deliver()).status,404,
    "a malformed authored content leaf must not grant public access to its hidden descendants");

  // A real root sibling must remain publicly reachable regardless of the
  // malformed pointers in an earlier authored leaf. Duplicate references,
  // back-edges and root-cycles must not hide or over-authorize this asset.
  const validSibling=structuredClone(authoredLeaf);
  validSibling.pages[pageId].nodes.root.children=["heading","section","root","section"];
  f.db.prepare("UPDATE pages SET published_content_json=? WHERE id=?")
    .run(JSON.stringify(validSibling),pageId);
  const siblingDelivery=await deliver();
  assert.equal(siblingDelivery.status,200,
    "a healthy published root sibling remains publicly reachable despite earlier cyclic leaf pointers");
  assert.deepEqual(new Uint8Array(await siblingDelivery.arrayBuffer()),png);
  const protectedUsage=await f.call("GET","editor",null,{usage:asset.id});
  assert.equal(protectedUsage.status,200);
  const usageData=(await protectedUsage.json()).data;
  assert.equal(usageData.complete,true,"cycles in published data must not make the usage audit falsely complete or crash");
  assert.ok(usageData.references.some(ref=>ref.source==="published" && ref.path==="style.backgroundAssetId"),
    "the usage audit still finds the genuine published background reference");
  assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id})).status,409,
    "the referenced asset remains protected from archive after cyclic authored source data");
});

test("site quota telemetry includes archived assets, excludes other sites and is filter-independent",async t=>{
  const f=await fixture(t);
  f.db.prepare("INSERT INTO site_memberships VALUES('other','editor','editor','active')").run();
  const initial=(await (await f.call("GET")).json()).data;
  assert.deepEqual(initial.quota,{usedBytes:0,archivedBytes:0,activeBytes:0,remainingBytes:5_000_000_000});
  const image=(await (await f.call("POST","editor",png,{name:"quota.png"})).json()).data;
  await f.call("POST","editor",gif,{name:"other.gif",contentType:"image/gif",site:"other"});
  const active=(await (await f.call("GET","editor",null,{q:"no-match"})).json()).data;
  assert.equal(active.assets.length,0);
  assert.deepEqual(active.quota,{usedBytes:png.length,archivedBytes:0,activeBytes:png.length,remainingBytes:5_000_000_000-png.length});
  assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:image.id})).status,200);
  const archived=(await (await f.call("GET","editor",null,{state:"archived"})).json()).data;
  assert.deepEqual(archived.quota,{usedBytes:png.length,archivedBytes:png.length,activeBytes:0,remainingBytes:5_000_000_000-png.length});
  const other=(await (await f.call("GET","editor",null,{site:"other"})).json()).data;
  assert.equal(other.quota.usedBytes,gif.length);
  assert.equal(other.quota.archivedBytes,0);
});

test("media list cursor can reach every image beyond 50 while remaining site- and state-scoped",async t=>{
  const f=await fixture(t);
  const assetId=index=>`00000000-0000-4000-8000-${String(index).padStart(12,'0')}`;
  const insert=(id,name,site="site-default",archived=null)=>{
    f.db.prepare("INSERT INTO media(id,object_key,original_name,mime_type,size_bytes,alt_text,created_at,site_id,archived_at) VALUES (?,?,?,?,?,?,?,?,?)")
      .run(id,"objects/"+id,name,"image/png",png.length,"", "2026-10-21 10:00:00",site,archived);
  };
  for(let index=0;index<117;index++)insert(assetId(index),`artwork-${index}.png`);
  const crossSite=assetId(999),archived=assetId(998);
  insert(crossSite,"cross-site.png","other");
  insert(archived,"archived.png","site-default","2026-10-21 10:01:00");
  const seen=[];
  let before=null,rounds=0;
  do{
    const response=await f.call("GET","editor",null,before?{before}:{});
    assert.equal(response.status,200);
    const {assets,nextCursor}= (await response.json()).data;
    assert.ok(assets.length>0 && assets.length<=50);
    seen.push(...assets.map(asset=>asset.id));
    before=nextCursor;rounds++;
    assert.ok(rounds<6,"cursor must terminate, not loop at timestamp ties");
  }while(before);
  assert.deepEqual(seen,Array.from({length:117},(_,i)=>assetId(116-i)),
    "identical created_at timestamps must paginate by the ID tiebreaker with no duplicates or omissions");
  assert.equal(rounds,3);
  assert.equal((await (await f.call("GET","editor",null,{q:"artwork-11",limit:10})).json()).data.assets.length,8,
    "a new filtered query starts from the beginning rather than an old cursor");
  const malformed=await f.call("GET","editor",null,{before:"../private"});
  assert.equal(malformed.status,400);
  assert.equal((await malformed.json()).error.code,"INVALID_MEDIA_CURSOR");
  for(const inaccessible of [crossSite,archived,assetId(997)]){
    const result=await f.call("GET","editor",null,{before:inaccessible});
    assert.equal(result.status,400,"cross-site, archived and missing anchors cannot be used as active cursors");
  }
  assert.equal((await f.call("GET","viewer",null,{before:assetId(100)})).status,403);
  const archivedPage=(await (await f.call("GET","editor",null,{state:"archived"})).json()).data;
  assert.equal(archivedPage.assets.length,1);
  assert.equal(archivedPage.assets[0].id,archived);
  assert.equal(archivedPage.nextCursor,null);
});

test("repeated image content reuses the same site asset without extra R2 storage or losing metadata",async t=>{
  const f=await fixture(t);
  const first=await f.call("POST","editor",png,{name:"first.png"});
  assert.equal(first.status,201);
  const original=(await first.json()).data;
  assert.equal(original.duplicate,false);
  await f.call("PATCH","editor",JSON.stringify({altText:"Egyedi képleírás"}),{id:original.id});
  const same=await f.call("POST","editor",png,{name:"renamed.png"});
  assert.equal(same.status,200);
  const reused=(await same.json()).data;
  assert.equal(reused.id,original.id);
  assert.equal(reused.name,"first.png","duplicate must retain the original name");
  assert.equal(reused.altText,"Egyedi képleírás","duplicate must retain metadata");
  assert.equal(reused.duplicate,true);
  assert.equal(f.files.size,1,"sequential duplicate must not create another R2 object");
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media").get().n,1,"one D1 asset reference");
  const changed=Uint8Array.from(png);changed[changed.length-1]^=1;
  const second=await f.call("POST","editor",changed,{name:"different.png"});
  assert.equal(second.status,201);
  assert.notEqual((await second.json()).data.id,original.id,"different binary content must create a distinct asset");
  assert.equal(f.files.size,2);
});

test("fingerprints are site-scoped and parallel uploads clean up only their losing R2 object",async t=>{
  const f=await fixture(t);
  f.db.prepare("INSERT INTO site_memberships VALUES('other','editor','editor','active')").run();
  const other=await f.call("POST","editor",png,{name:"other.png",site:"other"});
  assert.equal(other.status,201);
  const original=(await other.json()).data;
  const a=await f.call("POST","editor",png,{name:"first.png"});
  assert.equal(a.status,201);
  const secondSite=(await a.json()).data;
  assert.notEqual(original.id,secondSite.id,"cross-site identical content needs an unrelated asset ID");
  assert.equal(f.files.size,2);
  const concurrent=await Promise.all([
    f.call("POST","editor",gif,{name:"a.gif",contentType:"image/gif"}),
    f.call("POST","editor",gif,{name:"b.gif",contentType:"image/gif"})
  ]);
  assert.deepEqual(concurrent.map(x=>x.status).sort(),[200,201]);
  const assets=await Promise.all(concurrent.map(x=>x.json()));
  assert.equal(assets[0].data.id,assets[1].data.id);
  assert.equal(f.files.size,3,"parallel duplicate loser must remove only its random R2 object");
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media").get().n,3);
  const read=await f.call("GET","editor",null,{id:assets[0].data.id});
  assert.equal(read.status,200);
  assert.deepEqual(new Uint8Array(await read.arrayBuffer()),gif);
});

test("a stale object or inaccessible cross-site match must never become duplicate success",async t=>{
  const f=await fixture(t);
  const first=await f.call("POST","editor",png,{name:"original.png"});
  const id=(await first.json()).data.id;
  const key=f.db.prepare("SELECT object_key FROM media WHERE id=?").get(id).object_key;
  f.files.delete(key);
  const duplicate=await f.call("POST","editor",png,{name:"again.png"});
  assert.equal(duplicate.status,409,"do not return success when stored asset is missing");
  assert.equal((await duplicate.json()).error.code,"MEDIA_DUPLICATE_CONFLICT");
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media").get().n,1);
  assert.equal(f.files.size,0);
});


const repairCall = (f,id,bytes=png,opts={}) => f.call("POST",opts.actor || "editor",bytes,{...opts,rawQuery:"repair="+encodeURIComponent(id)});
const mediaRow = (f,id) => f.db.prepare("SELECT * FROM media WHERE id=?").get(id);
const repairAsset = async (f,site="site-default",actor="editor") => {
  const response=await f.call("POST",actor,png,{name:"original.png",site});
  assert.equal(response.status,201);
  return (await response.json()).data;
};

test("explicit exact-original recovery preserves the asset ID, metadata, references and draft/published boundary",async t=>{
  const f=await fixture(t),asset=await repairAsset(f);
  await f.call("PATCH","editor",{altText:"Original description"},{id:asset.id});
  const before=mediaRow(f,asset.id);
  const document=JSON.stringify({type:"sanci-page-document",schemaVersion:1,activePageId:"repair-page",pages:{"repair-page":{rootId:"root",nodes:{root:{id:"root",type:"root",children:["image"]},image:{id:"image",type:"image",metadata:{contentVersion:1},props:{assetId:asset.id,alt:"Description"},children:[]}}}}});
  f.db.prepare("INSERT INTO pages VALUES(?,?,NULL,0,NULL,?,?,?)").run("repair-page","site-default",document,"Repair page","repair-page");
  const draft=f.db.prepare("SELECT * FROM pages WHERE id='repair-page'").get();
  const publicRead=()=>publishedMediaRoute(new Request("https://example.test/media/"+asset.id),f.env,"site-default",asset.id);
  f.files.delete(before.object_key);
  assert.equal((await publicRead()).status,404);
  const missing=await (await f.call("GET","editor",null,{missingAudit:true})).json();
  assert.deepEqual(missing.data.missing,[{id:asset.id,name:"original.png",archived:false}]);
  assert.equal(missing.data.repairAuthorized,false,"a finding itself never authorizes a write");
  const recovered=await repairCall(f,asset.id);
  assert.equal(recovered.status,200);
  assert.deepEqual((await recovered.json()).data,{id:asset.id,repaired:true,alreadyPresent:false});
  const after=mediaRow(f,asset.id);
  assert.notEqual(after.object_key,before.object_key);
  assert.deepEqual({...after,object_key:before.object_key},{...before},"only the private binary pointer changes");
  assert.equal(f.files.size,1);
  assert.deepEqual(f.files.get(after.object_key),png);
  assert.deepEqual(f.db.prepare("SELECT * FROM pages WHERE id='repair-page'").get(),draft,"repair is not a page Save or Publish");
  assert.equal((await publicRead()).status,404,"draft remains private");
  f.db.prepare("UPDATE pages SET is_published=1,published_content_json=? WHERE id='repair-page'").run(document);
  assert.deepEqual(new Uint8Array(await (await publicRead()).arrayBuffer()),png,"existing published references resolve with the original ID");
  const published=f.db.prepare("SELECT * FROM pages WHERE id='repair-page'").get();
  f.files.delete(after.object_key);
  assert.equal((await publicRead()).status,404,"broken published reference fails safely");
  assert.equal((await repairCall(f,asset.id)).status,200);
  assert.deepEqual(new Uint8Array(await (await publicRead()).arrayBuffer()),png,"recovery repairs already-published content without republishing");
  assert.deepEqual(f.db.prepare("SELECT * FROM pages WHERE id='repair-page'").get(),published);
  const replay=await repairCall(f,asset.id);
  assert.deepEqual((await replay.json()).data,{id:asset.id,repaired:false,alreadyPresent:true});
  assert.equal(f.files.size,1,"explicit retry does not upload a second object");
  assert.equal((await (await f.call("GET","editor",null,{missingAudit:true})).json()).data.missing.length,0);
});

test("recovery denies unrelated users, tenant IDs, malformed requests, altered bytes and legacy/archived records",async t=>{
  const f=await fixture(t),asset=await repairAsset(f);
  const before=mediaRow(f,asset.id);
  f.files.delete(before.object_key);
  f.db.prepare("INSERT INTO site_memberships VALUES('other','viewer','editor','active')").run();
  const foreign=await repairAsset(f,"other","viewer"),foreignBefore=mediaRow(f,foreign.id);
  f.files.delete(foreignBefore.object_key);
  assert.equal((await repairCall(f,asset.id,png,{actor:"viewer"})).status,403);
  assert.equal((await repairCall(f,asset.id,png,{actor:"viewer",site:"other"})).status,404);
  assert.equal((await repairCall(f,foreign.id)).status,404);
  assert.equal((await repairCall(f,asset.id,png,{origin:"https://foreign.test"})).status,403);
  for(const rawQuery of ["repair=invalid","repair="+asset.id+"&repair="+asset.id,"repair="+asset.id+"&missingAudit=1"]){
    assert.equal((await f.call("POST","editor",png,{rawQuery})).status,400);
  }
  assert.equal((await f.call("GET","editor",null,{rawQuery:"repair="+asset.id})).status,405);
  const altered=Uint8Array.from(png);altered[altered.length-1]^=1;
  const mismatch=await repairCall(f,asset.id,altered);
  assert.equal(mismatch.status,409);assert.equal((await mismatch.json()).error.code,"MEDIA_REPAIR_CONTENT_MISMATCH");
  assert.equal((await repairCall(f,asset.id,png,{contentType:"image/gif"})).status,415);
  assert.equal((await repairCall(f,asset.id,new Uint8Array(0))).status,413);
  const legacy=mediaId(712);
  f.db.prepare("INSERT INTO media(id,site_id,object_key,original_name,mime_type,size_bytes) VALUES(?,?,?,?,?,?)").run(legacy,"site-default","sites/site-default/media/legacy","legacy.png","image/png",png.length);
  assert.equal((await repairCall(f,legacy)).status,409,"legacy IDs cannot attest exact original content");
  f.db.prepare("UPDATE media SET archived_at=CURRENT_TIMESTAMP WHERE id=?").run(asset.id);
  assert.equal((await repairCall(f,asset.id)).status,409,"recovery never unarchives");
  assert.equal(f.files.size,0,"denials never create or overwrite an object");
  assert.deepEqual(mediaRow(f,foreign.id),foreignBefore);
  assert.equal((await repairCall(f,foreign.id,png,{actor:"viewer",site:"other"})).status,200,"the other tenant independently recovers its own asset");
  assert.equal(f.files.size,1);
  assert.equal(mediaRow(f,asset.id).object_key,before.object_key);
});

test("MED-03 exact-original SVG recovery rejects active payloads before storage writes",async t=>{
  const f=await fixture(t);
  const originalSvg=new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path d="M0 0L1 1"/></svg>');
  const uploaded=await f.call("POST","editor",originalSvg,{name:"recoverable.svg",contentType:"image/svg+xml"});
  assert.equal(uploaded.status,201);
  const asset=(await uploaded.json()).data,before=mediaRow(f,asset.id);
  f.files.delete(before.object_key);
  let puts=0;
  const put=f.env.MEDIA.put.bind(f.env.MEDIA);
  f.env.MEDIA.put=async(...args)=>{puts++;return put(...args)};

  const attacks=[
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><script>alert(1)</script></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1" onload="alert(1)"/></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><image href="https://attacker.invalid/pixel"/></svg>'
  ];
  for(const payload of attacks){
    const response=await repairCall(f,asset.id,new TextEncoder().encode(payload),{contentType:"image/svg+xml"});
    assert.equal(response.status,415,"exact-original recovery runs the same SVG active-content admission gate");
    assert.equal((await response.json()).error.code,"MEDIA_TYPE_UNSUPPORTED");
    assert.deepEqual(mediaRow(f,asset.id),before,"rejected recovery cannot change the D1 object pointer or metadata");
    assert.equal(f.files.size,0,"rejected recovery cannot create an R2 object");
    assert.equal(puts,0,"sanitization rejects the bytes before R2 put");
  }
});

test("a present but inconsistent object is never overwritten by recovery",async t=>{
  const f=await fixture(t),asset=await repairAsset(f),before=mediaRow(f,asset.id);
  const altered=Uint8Array.from(png);altered[altered.length-1]^=1;
  f.files.set(before.object_key,altered);
  const response=await repairCall(f,asset.id);
  assert.equal(response.status,409);
  assert.equal((await response.json()).error.code,"MEDIA_REPAIR_CONFLICT");
  assert.deepEqual(mediaRow(f,asset.id),before);
  assert.deepEqual(f.files.get(before.object_key),altered);
  assert.equal(f.files.size,1);
});

test("an already-present recovery replay rechecks current active asset and actor before success",async t=>{
  for(const situation of ["revoke","archive"]){
    const f=await fixture(t),asset=await repairAsset(f),before=mediaRow(f,asset.id);
    const get=f.env.MEDIA.get;
    f.env.MEDIA.get=async key=>{
      const object=await get(key);
      if(situation==="archive")f.db.prepare("UPDATE media SET archived_at=CURRENT_TIMESTAMP WHERE id=?").run(asset.id);
      else f.db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default' AND user_id='editor'").run();
      return object;
    };
    const response=await repairCall(f,asset.id);
    assert.equal(response.status,situation==="archive"?409:403);
    assert.equal(mediaRow(f,asset.id).object_key,before.object_key);
    assert.deepEqual(f.files.get(before.object_key),png);
    assert.equal(f.files.size,1);
  }
});

test("parallel exact recovery attempts are idempotent and only the losing new key is cleaned",async t=>{
  const f=await fixture(t),asset=await repairAsset(f),before=mediaRow(f,asset.id);
  f.files.delete(before.object_key);
  const responses=await Promise.all([repairCall(f,asset.id),repairCall(f,asset.id)]);
  assert.deepEqual(responses.map(response=>response.status),[200,200]);
  const result=await Promise.all(responses.map(response=>response.json()));
  assert.deepEqual(result.map(response=>response.data.repaired).sort(),[false,true]);
  const after=mediaRow(f,asset.id);
  assert.equal(f.files.size,1);
  assert.deepEqual(f.files.get(after.object_key),png);
  assert.notEqual(after.object_key,before.object_key);
});

test("recovery handles write failure, membership revocation, and concurrent archive without changing the registered pointer",async t=>{
  for(const situation of ["put-failure","revoke","archive"]){
    const f=await fixture(t),asset=await repairAsset(f),before=mediaRow(f,asset.id);
    f.files.delete(before.object_key);
    if(situation==="put-failure")f.env.MEDIA.put=async()=>{throw new Error("object unavailable")};
    else f.setBeforeRun(()=>{
      if(situation==="archive")f.db.prepare("UPDATE media SET archived_at=CURRENT_TIMESTAMP WHERE id=?").run(asset.id);
      else f.db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default' AND user_id='editor'").run();
    });
    const response=await repairCall(f,asset.id);
    assert.equal(response.status,situation==="put-failure"?503:situation==="revoke"?403:409,situation);
    assert.equal(mediaRow(f,asset.id).object_key,before.object_key,situation);
    assert.equal(f.files.size,0,situation);
  }
});

test("recovery reconciles a committed pointer when D1 acknowledgement is lost and preserves uncertain ownership",async t=>{
  for(const loseRead of [false,true]){
    const f=await fixture(t),asset=await repairAsset(f),before=mediaRow(f,asset.id);
    f.files.delete(before.object_key);
    const prepare=f.env.DB.prepare;let wrote=false;
    f.env.DB.prepare=sql=>{
      if(loseRead&&wrote&&sql.startsWith("SELECT id,site_id,object_key,original_name"))throw new Error("ownership lookup temporarily unavailable");
      const stmt=prepare(sql);
      if(sql.startsWith("UPDATE media SET object_key=")){
        const run=stmt.run;stmt.run=async()=>{await run();wrote=true;throw new Error("lost commit ack")};
      }
      return stmt;
    };
    const response=await repairCall(f,asset.id);
    assert.equal(response.status,loseRead?503:200);
    const after=mediaRow(f,asset.id);
    assert.notEqual(after.object_key,before.object_key);
    assert.deepEqual(f.files.get(after.object_key),png,"a potentially committed key must never be deleted");
    assert.equal(f.files.size,1);
    f.env.DB.prepare=prepare;
    const retry=await repairCall(f,asset.id);
    assert.deepEqual((await retry.json()).data,{id:asset.id,repaired:false,alreadyPresent:true});
  }
});

test("a D1 acknowledgement lost after commit must not delete the successfully stored image",async t=>{
  const f=await fixture(t);
  const originalPrepare=f.env.DB.prepare;
  let injected=false;
  f.env.DB.prepare=sql=>{
    const statement=originalPrepare(sql);
    if(sql.startsWith("INSERT INTO media(")) {
      const oldRun=statement.run;
      statement.run=async()=>{
        const result=await oldRun();
        if(!injected){injected=true;throw new Error("lost acknowledgement after D1 commit");}
        return result;
      };
    }
    return statement;
  };
  const response=await f.call("POST","editor",png,{name:"committed.png"});
  assert.equal(response.status,201);
  const asset=(await response.json()).data;
  assert.equal(asset.duplicate,false);
  assert.equal(f.files.size,1,"the already committed R2 object must not be deleted");
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media").get().n,1);
  const read=await f.call("GET","editor",null,{id:asset.id});
  assert.equal(read.status,200);
  assert.deepEqual(new Uint8Array(await read.arrayBuffer()),png);
});

test("acknowledgement loss and tenant revocation cannot destroy an already committed asset",async t=>{
  const f=await fixture(t);
  f.db.prepare("INSERT INTO users VALUES (?,?,?,?,1)").run("other-editor","other@test.local","Other","editor");
  f.db.prepare("INSERT INTO site_memberships VALUES ('other','other-editor','editor','active')").run();
  f.db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(await hashSessionToken("other-editor"),"other-editor","2999-01-01");
  const foreign=await f.call("POST","other-editor",png,{name:"foreign.png",site:"other"});
  assert.equal(foreign.status,201);
  const foreignId=(await foreign.json()).data.id;
  const foreignKey=f.db.prepare("SELECT object_key FROM media WHERE id=?").get(foreignId).object_key;
  const originalPrepare=f.env.DB.prepare;
  f.env.DB.prepare=sql=>{
    const statement=originalPrepare(sql);
    if(sql.startsWith("INSERT INTO media(")) {
      const oldRun=statement.run;
      statement.run=async()=>{
        await oldRun();
        f.db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id='site-default' AND user_id='editor'").run();
        throw new Error("lost acknowledgement after authorized commit; role revoked immediately afterwards");
      };
    }
    return statement;
  };
  const response=await f.call("POST","editor",png,{name:"committed-then-revoked.png"});
  assert.equal(response.status,403,"revoked editor gets no asset metadata");
  const owned=f.db.prepare("SELECT id,object_key FROM media WHERE site_id='site-default'").get();
  assert.ok(owned,"the authorized INSERT really committed before revocation");
  assert.notEqual(owned.id,foreignId,"identical content must not merge across tenant scopes");
  assert.deepEqual(f.files.get(owned.object_key),png,"the committed asset retains its R2 object");
  assert.deepEqual(f.files.get(foreignKey),png,"the other tenant's object is untouched");
  assert.equal(f.files.size,2);
  assert.equal((await f.call("GET","editor",null,{id:owned.id})).status,403);
  assert.equal((await f.call("GET","other-editor",null,{site:"other",id:owned.id})).status,404);
  assert.equal((await f.call("GET","other-editor",null,{site:"other",id:foreignId})).status,200);
  // Saving a reference is not equivalent to publishing it: only the explicit
  // published snapshot should make the now-preserved binary publicly readable.
  const document=JSON.stringify({pages:{"recovered-page":{rootId:"root",nodes:{root:{type:"root",children:["picture"]},picture:{type:"image",metadata:{editorContentVersion:1},props:{assetId:owned.id}}}}}});
  f.db.prepare("INSERT INTO pages VALUES(?,?,?,?,?,?,?,?)").run("recovered-page","site-default",null,0,null,document,"Recovery","recovery");
  const publicMedia=(site="site-default")=>publishedMediaRoute(new Request("https://example.test/media/"+owned.id),f.env,site,owned.id);
  assert.equal((await publicMedia()).status,404);
  f.db.prepare("UPDATE pages SET is_published=1,published_content_json=? WHERE id='recovered-page'").run(document);
  const delivered=await publicMedia();
  assert.equal(delivered.status,200,"separately published references still work after an interrupted upload");
  assert.deepEqual(new Uint8Array(await delivered.arrayBuffer()),png);
  assert.equal((await publicMedia("other")).status,404);
});

test("uncertain upload ownership is non-destructive when D1 recovery reads fail or return no row",async t=>{
  for(const committed of [true,false]){
    const f=await fixture(t);
    const originalPrepare=f.env.DB.prepare;
    let acknowledgementLost=false;
    f.env.DB.prepare=sql=>{
      const statement=originalPrepare(sql);
      if(sql.startsWith("INSERT INTO media(")){
        const oldRun=statement.run;
        statement.run=async()=>{
          if(committed)await oldRun();
          acknowledgementLost=true;
          throw new Error("uncertain D1 upload result");
        };
      }else if(committed&&sql.startsWith("SELECT id,site_id,object_key")&&sql.includes("WHERE id=? AND site_id=?")){
        const oldFirst=statement.first;
        statement.first=async()=>{
          if(acknowledgementLost)throw new Error("D1 ownership lookup unavailable");
          return oldFirst();
        };
      }
      return statement;
    };
    const response=await f.call("POST","editor",png,{name:"uncertain.png"});
    assert.equal(response.status,503);
    assert.equal((await response.json()).error.code,"MEDIA_METADATA_FAILED");
    assert.equal(f.files.size,1,"unknown ownership is not sufficient evidence for deletion");
    assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media").get().n,Number(committed));
    f.env.DB.prepare=originalPrepare;
    if(committed){
      const retry=await f.call("POST","editor",png,{name:"retry.png"});
      assert.equal(retry.status,200,"retry reuses the already committed binary");
      assert.equal((await retry.json()).data.duplicate,true);
      assert.equal(f.files.size,1);
    }else{
      const report=await (await f.call("GET","editor",null,{orphanAudit:true})).json();
      assert.equal(report.data.mode,"read-only");
      assert.equal(report.data.unregisteredCandidates.length,1,"unowned object is discoverable in the existing read-only audit");
      assert.equal(report.data.deletionAuthorized,false);
    }
  }
});

test("deduplicated uploads recheck active membership before exposing existing metadata",async t=>{
  const f=await fixture(t);
  const upload=await f.call("POST","editor",png,{name:"private.png"});
  assert.equal(upload.status,201);
  const asset=(await upload.json()).data;
  const originalGet=f.env.MEDIA.get;
  f.env.MEDIA.get=async key=>{
    const result=await originalGet(key);
    f.db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default' AND user_id='editor'").run();
    return result;
  };
  const response=await f.call("POST","editor",png,{name:"retry.png"});
  assert.equal(response.status,403,"a role revoked during verification cannot return private asset details");
  assert.equal((await response.json()).data,undefined);
  assert.equal(f.files.size,1);
  assert.equal(f.db.prepare("SELECT id FROM media").get().id,asset.id);
});

test("an archived row still owns its object after an interrupted upload",async t=>{
  const f=await fixture(t);
  const originalPrepare=f.env.DB.prepare;
  f.env.DB.prepare=sql=>{
    const statement=originalPrepare(sql);
    if(sql.startsWith("INSERT INTO media(")){
      const oldRun=statement.run;
      statement.run=async()=>{
        await oldRun();
        f.db.prepare("UPDATE media SET archived_at=CURRENT_TIMESTAMP").run();
        throw new Error("lost acknowledgement after concurrent archive");
      };
    }
    return statement;
  };
  const response=await f.call("POST","editor",png,{name:"raced-archive.png"});
  assert.equal(response.status,409);
  assert.equal((await response.json()).error.code,"MEDIA_ARCHIVED_EXISTS");
  const row=f.db.prepare("SELECT id,object_key,archived_at FROM media").get();
  assert.ok(row.archived_at);
  assert.deepEqual(f.files.get(row.object_key),png,"a recovery error cannot remove a restorable archived object");
  const restore=await f.call("PATCH","editor",{archived:false},{id:row.id});
  assert.equal(restore.status,200);
  assert.equal(f.db.prepare("SELECT archived_at FROM media").get().archived_at,null);
});


test("archived media stays in R2 and quota, disappears from picker and returns with identity and metadata",async t=>{
 const f=await fixture(t);
 const created=await f.call("POST","editor",png,{name:"archive.png"});
 const asset=(await created.json()).data;
 const renamed=await f.call("PATCH","editor",JSON.stringify({altText:"Megőrzött képleírás"}),{id:asset.id});
 assert.equal(renamed.status,200);
 const archived=await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id});
 assert.equal(archived.status,200);
 assert.equal((await archived.json()).data.archived,true);
 assert.equal(f.files.size,1);
 assert.equal(f.db.prepare("SELECT SUM(size_bytes) AS total FROM media").get().total,png.length,"archived objects retain storage quota");
 assert.equal((await (await f.call("GET")).json()).data.assets.length,0,"default picker sees active only");
 const list=await f.call("GET","editor",null,{state:"archived"});
 assert.equal(list.status,200);
 const archivedAssets=(await list.json()).data.assets;
 assert.equal(archivedAssets.length,1);
 assert.equal(archivedAssets[0].id,asset.id);
 assert.ok(archivedAssets[0].archivedAt);
 assert.equal(archivedAssets[0].altText,"Megőrzött képleírás");
 assert.equal((await f.call("GET","editor",null,{id:asset.id})).status,200,"editor can preview an archived asset for restoration");
 assert.equal((await publishedMediaRoute(new Request("https://example.test/media/"+asset.id),f.env,"site-default",asset.id)).status,404);
 const repeated=await f.call("POST","editor",png,{name:"retry.png"});
 assert.equal(repeated.status,409,"same archived content must not silently restore or re-upload");
 assert.equal((await repeated.json()).error.code,"MEDIA_ARCHIVED_EXISTS");
 assert.equal(f.files.size,1);
 const restored=await f.call("PATCH","editor",JSON.stringify({archived:false}),{id:asset.id});
 assert.equal(restored.status,200);
 assert.equal((await restored.json()).data.changed,true);
 assert.equal((await (await f.call("GET")).json()).data.assets[0].id,asset.id);
 assert.equal((await (await f.call("GET","editor",null,{state:"archived"})).json()).data.assets.length,0);
 assert.equal(f.db.prepare("SELECT alt_text FROM media WHERE id=?").get(asset.id).alt_text,"Megőrzött képleírás");
 const restoreAgain=await f.call("PATCH","editor",JSON.stringify({archived:false}),{id:asset.id});
 assert.equal((await restoreAgain.json()).data.changed,false);
});

test("archive refuses any live, draft, old revision or unverified usage and remains site-scoped",async t=>{
 const f=await fixture(t);
 const created=await f.call("POST","editor",png,{name:"used.png"});
 const asset=(await created.json()).data;
 const json=nodes=>JSON.stringify({pages:{"page-1":{nodes}}});
 const refs=json({picture:{type:"image",props:{assetId:asset.id}}});
 f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES (?,?,?,?,?,?,?,?)").run("page-1","site-default",null,1,refs,"{}","Használt kép","used");
 assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id})).status,409,"published image cannot be archived");
 f.db.prepare("UPDATE pages SET is_published=0,published_content_json=NULL,content_json=?").run(refs);
 assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id})).status,409,"draft image cannot be archived");
 f.db.prepare("UPDATE pages SET content_json='{}'").run();
 f.db.prepare("INSERT INTO editor_revisions VALUES (?,?,?,?)").run("rev-1","page-1",1,refs);
 assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id})).status,409,"historical references cannot be broken");
 f.db.prepare("DELETE FROM editor_revisions").run();
 f.db.prepare("UPDATE pages SET content_json=?").run("{not-json "+asset.id);
 assert.equal((await (await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id})).json()).error.code,"MEDIA_USAGE_INCOMPLETE");
 assert.equal(f.db.prepare("SELECT archived_at FROM media").get().archived_at,null);
 f.db.prepare("UPDATE pages SET content_json='{}'").run();
 assert.equal((await f.call("PATCH","viewer",JSON.stringify({archived:true}),{id:asset.id})).status,403);
 assert.equal((await f.call("PATCH","",JSON.stringify({archived:true}),{id:asset.id})).status,401);
 assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id,site:"other"})).status,403);
 assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:"true"}),{id:asset.id})).status,400);
 assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true,altText:"bad"}),{id:asset.id})).status,400);
 assert.equal((await f.call("GET","editor",null,{state:"nonsense"})).status,400);
 assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id,origin:"https://evil.test"})).status,403);
});


test("database guards prevent creating new references to archived images after concurrent preflight",async t=>{
 const f=await fixture(t);
 const image=(await (await f.call("POST","editor",png,{name:"guard.png"})).json()).data;
 const archive=await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:image.id});
 assert.equal(archive.status,200);
 const doc=JSON.stringify({pages:{'page-1':{nodes:{photo:{props:{assetId:image.id}}}}}});
 assert.throws(()=>f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)").run("page-1","site-default",null,0,null,doc,"Test","test"),/ARCHIVED_MEDIA_REFERENCE/);
 f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)").run("page-1","site-default",null,0,null,"{}","Test","test");
 assert.throws(()=>f.db.prepare("UPDATE pages SET published_content_json=? WHERE id='page-1'").run(doc),/ARCHIVED_MEDIA_REFERENCE/);
 assert.throws(()=>f.db.prepare("INSERT INTO editor_revisions VALUES (?,?,?,?)").run("rev-block","page-1",1,doc),/ARCHIVED_MEDIA_REFERENCE/);
 assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM editor_revisions").get().n,0);
 assert.equal(f.db.prepare("SELECT content_json FROM pages WHERE id='page-1'").get().content_json,"{}");
});

test("restoring missing R2 binary fails closed, without exposing published archived media",async t=>{
 const f=await fixture(t);
 const asset=(await (await f.call("POST","editor",png,{name:"gone.png"})).json()).data;
 await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id});
 const key=f.db.prepare("SELECT object_key FROM media WHERE id=?").get(asset.id).object_key;
 f.files.delete(key);
 const restored=await f.call("PATCH","editor",JSON.stringify({archived:false}),{id:asset.id});
 assert.equal(restored.status,409);
 assert.equal((await restored.json()).error.code,"MEDIA_OBJECT_MISSING");
 assert.ok(f.db.prepare("SELECT archived_at FROM media").get().archived_at);
});

test("site-scoped search, safe alt metadata and published-only delivery",async t=>{
  const f=await fixture(t);
  const uploaded=await f.call("POST","editor",png,{name:"creator portrait.png"});
  const asset=(await uploaded.json()).data;
  const media=()=>publishedMediaRoute(new Request("https://example.test/media/"+asset.id),f.env,"site-default",asset.id);
  const tree=(nodes,root={})=>({rootId:"root",nodes:{root:{type:"root",children:Object.keys(nodes),...root},...nodes}});
  const publish=page=>f.db.prepare("UPDATE pages SET published_content_json=?").run(JSON.stringify({pages:{"page-1":page}}));
  const image={type:"image",metadata:{contentVersion:1},props:{assetId:asset.id,alt:"Portrait"}};
  const gallery={type:"gallery",metadata:{contentVersion:1},props:{items:[{assetId:asset.id,alt:"Portrait"}]}};
  const byName=await f.call("GET","editor",null,{q:"portrait"});
  assert.equal((await byName.json()).data.assets[0].id,asset.id);
  const byAlt=await f.call("PATCH","editor",JSON.stringify({altText:"Alkotó portré"}),{id:asset.id});
  assert.equal(byAlt.status,200);
  assert.equal((await f.call("PATCH","editor",JSON.stringify({sourceUrl:"https://source.example/portrait"}),{id:asset.id})).status,200);
  assert.equal((await f.call("PATCH","editor",JSON.stringify({license:"CC BY 4.0"}),{id:asset.id})).status,200);
  assert.equal((await f.call("PATCH","editor",JSON.stringify({rightsHolder:"SANCI9517"}),{id:asset.id})).status,200);
  assert.equal((await f.call("PATCH","editor",JSON.stringify({caption:"Közvetítési borítókép"}),{id:asset.id})).status,200);
  assert.equal((await f.call("PATCH","editor",JSON.stringify({rightsExpiresOn:"2028-02-29"}),{id:asset.id})).status,200);
  assert.equal((await f.call("PATCH","editor",JSON.stringify({rightsConsentStatus:"granted"}),{id:asset.id})).status,200);
  const byLicense=await f.call("GET","editor",null,{q:"CC BY 4.0"});
  assert.equal((await byLicense.json()).data.assets[0].id,asset.id,"license metadata is searchable");
  const byCaption=await f.call("GET","editor",null,{q:"Közvetítési borítókép"});
  assert.equal((await byCaption.json()).data.assets[0].id,asset.id,"caption metadata is searchable");
  const byRightsHolder=await f.call("GET","editor",null,{q:"SANCI9517"});
  assert.equal((await byRightsHolder.json()).data.assets[0].id,asset.id,"rights holder metadata is searchable");
  const byRightsExpiry=await f.call("GET","editor",null,{q:"2028-02-29"});
  assert.equal((await byRightsExpiry.json()).data.assets[0].id,asset.id,"rights expiry metadata is searchable");
  const byConsentStatus=await f.call("GET","editor",null,{q:"granted"});
  assert.equal((await byConsentStatus.json()).data.assets[0].id,asset.id,"consent lifecycle metadata is searchable");
  assert.equal((await f.call("PATCH","editor",JSON.stringify({rightsExpiresOn:"2027-02-29"}),{id:asset.id})).status,400);
  assert.equal((await f.call("PATCH","editor",JSON.stringify({rightsConsentStatus:"unverified"}),{id:asset.id})).status,400);
  assert.equal((await f.call("PATCH","editor",JSON.stringify({sourceUrl:"javascript:alert(1)"}),{id:asset.id})).status,400);
  assert.equal((await f.call("PATCH","editor",JSON.stringify({license:"L".repeat(121)}),{id:asset.id})).status,400);
  assert.equal((await f.call("PATCH","editor",JSON.stringify({caption:"C".repeat(501)}),{id:asset.id})).status,400);
  assert.equal((await f.call("PATCH","editor",JSON.stringify({caption:"hibás\u0001szöveg"}),{id:asset.id})).status,400);
  const rightsListed=await f.call("GET","editor",null,{q:"portrait"});
  const rightsAsset=(await rightsListed.json()).data.assets[0];
  assert.equal(rightsAsset.sourceUrl,"https://source.example/portrait");
  assert.equal(rightsAsset.license,"CC BY 4.0");
  assert.equal(rightsAsset.rightsHolder,"SANCI9517");
  assert.equal(rightsAsset.caption,"Közvetítési borítókép");
  assert.equal(rightsAsset.rightsExpiresOn,"2028-02-29");
  assert.equal(rightsAsset.rightsConsentStatus,"granted");
  assert.equal(f.db.prepare("SELECT alt_text FROM media WHERE id=?").get(asset.id).alt_text,"Alkotó portré");
  assert.equal((await f.call("PATCH","editor",JSON.stringify({altText:"x"}),{id:asset.id,site:"other"})).status,403);
  assert.equal((await f.call("PATCH","editor",JSON.stringify({rightsExpiresOn:"2029-01-01"}),{id:asset.id,site:"other"})).status,403);
  assert.equal((await f.call("PATCH","editor",JSON.stringify({caption:"Idegen adat"}),{id:asset.id,site:"other"})).status,403);
  assert.equal((await media()).status,404);
  assert.equal((await publishedMediaRoute(new Request("https://other.test/media/"+asset.id),f.env,"other",asset.id)).status,404,"an unrelated site cannot resolve this asset ID");
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES('page-1','site-default',NULL,1,?,?,?,?)").run(JSON.stringify({pages:{"page-1":tree({image})}}),"{}","Page 1","page-1");
  const delivered=await media();
  assert.equal(delivered.status,200);
  assert.equal(delivered.headers.get("Cache-Control"),"public, max-age=300, s-maxage=300");
  assert.deepEqual(new Uint8Array(await delivered.arrayBuffer()),png);
  publish(tree({}));
  assert.equal((await media()).status,404,"a draft page cannot expose the asset");
  publish(tree({section:{type:"section",responsive:{desktop:{backgroundAssetId:asset.id}}}}));
  assert.equal((await media()).status,200,"a visible published background can deliver the image");
  publish(tree({image:{type:"text",props:{unused:{assetId:asset.id}}}}));
  assert.equal((await media()).status,404,"unused properties cannot expose a private image");
  publish(tree({image:{...image,visibility:{desktop:false,tablet:false,mobile:false}}}));
  assert.equal((await media()).status,404,"an entirely hidden node cannot expose its image");
  publish({rootId:"root",nodes:{root:{type:"root",children:[]},image}});
  assert.equal((await media()).status,404,"a detached node outside the published tree cannot expose its image");
  publish({nodes:{image}});
  assert.equal((await media()).status,404,"a snapshot without a root cannot expose an asset");
  publish({rootId:"missing",nodes:{image}});
  assert.equal((await media()).status,404,"a missing root node cannot expose an asset");
  publish({rootId:"root",nodes:{root:{type:"root",children:["hidden"]},hidden:{type:"section",visibility:false,children:["image"]},image}});
  assert.equal((await media()).status,404,"a hidden ancestor keeps its descendant image private");
  publish({rootId:"root",nodes:{root:{type:"root",children:["leaf"]},leaf:{type:"text",children:["image"]},image}});
  assert.equal((await media()).status,404,"a child discarded beneath a leaf cannot expose media");
  publish({rootId:"root",nodes:{root:{type:"root",children:["leaf"]},leaf:{type:"tooltip",metadata:{contentVersion:1},children:["image"]},image}});
  assert.equal((await media()).status,404,"an authored content node that discards children cannot expose media");
  publish({rootId:"root",nodes:{root:{type:"root",children:["card"]},card:{type:"card",metadata:{cardContentVersion:1},props:{cardContent:{}},children:["image"]},image}});
  assert.equal((await media()).status,404,"a malformed Card fallback cannot expose its discarded child");
  const deep={root:{type:"root",children:["section-0"]}};
  for(let depth=0;depth<40;depth++)deep[`section-${depth}`]={type:"section",children:[depth===39?"image":`section-${depth+1}`]};
  deep.image=image;
  publish({rootId:"root",nodes:deep});
  assert.equal((await media()).status,200,"a visible image deeper than 32 levels remains available");
  publish({rootId:"root",nodes:{root:{type:"root",children:["parent"]},parent:{type:"section",visibility:{desktop:true,tablet:false,mobile:false},children:["image"]},image:{...image,visibility:{desktop:false,tablet:true,mobile:true}}}});
  assert.equal((await media()).status,404,"no common visible viewport keeps a descendant image private");
  publish({rootId:"root",nodes:{root:{type:"root",children:["parent"]},parent:{type:"section",visibility:{desktop:true,tablet:false,mobile:false},children:["image"]},image}});
  assert.equal((await media()).status,200,"a descendant visible on a common viewport remains available");
  publish(tree({section:{type:"section",visibility:{desktop:true,tablet:true,mobile:false},responsive:{mobile:{backgroundAssetId:asset.id}}}}));
  assert.equal((await media()).status,404,"a mobile-only background hidden on mobile must not expose the asset");
  publish(tree({section:{type:"section",visibility:{desktop:false,tablet:false,mobile:true},responsive:{desktop:{backgroundAssetId:asset.id}}}}));
  assert.equal((await media()).status,200,"an inherited desktop background visible on mobile remains available");
  publish(tree({section:{type:"section",style:{backgroundAssetId:asset.id},responsive:{desktop:{backgroundAssetId:"none"}}}}));
  assert.equal((await media()).status,404,"a background overridden on every viewport must not expose the old asset");
  publish(tree({}, {style:{backgroundAssetId:asset.id}}));
  assert.equal((await media()).status,404,"legacy root style without opt-in cannot expose media");
  publish(tree({}, {metadata:{rootStyleVersion:1},style:{backgroundAssetId:asset.id}}));
  assert.equal((await media()).status,200,"an authored root background remains available");
  publish(tree({}, {type:"image",metadata:{contentVersion:1},props:{assetId:asset.id}}));
  assert.equal((await media()).status,404,"root content properties are not rendered as an image");
  publish(tree({image:{type:"image",props:{assetId:asset.id}}}));
  assert.equal((await media()).status,200,"the published legacy image renderer resolves its selected media asset ID");
  publish(tree({gallery:{type:"gallery",props:gallery.props}}));
  assert.equal((await media()).status,404,"legacy gallery props are not rendered by the authored gallery path");
  publish(tree({gallery}));
  assert.equal((await media()).status,200,"an authored gallery image remains available");
  publish(tree({gallery:{...gallery,props:{items:[{assetId:asset.id,tabletAssetId:asset.id,mobileAssetId:asset.id,alt:"Portrait"}]}}}));
  assert.equal((await media()).status,200,"published gallery art-direction variants remain available through the same site-scoped image contract");
  publish(tree({gallery:{...gallery,props:{items:[...Array.from({length:40},()=>({alt:"Other"})),{assetId:asset.id}]}}}));
  assert.equal((await media()).status,404,"gallery items past the rendered 40-item limit stay private");
  for(const type of ["accordion","dropdown"]){
    const disclosure={type,metadata:{contentVersion:1},props:{items:[{title:"Details",assetId:asset.id,alt:"Portrait"}]}};
    publish(tree({disclosure}));assert.equal((await media()).status,200,type+" image is published");
    publish(tree({disclosure:{...disclosure,props:{items:[{title:"Details",src:"/media/"+asset.id,alt:"Portrait"}]}}}));assert.equal((await media()).status,200,type+" public URL image is published");
    publish(tree({disclosure:{...disclosure,metadata:{}}}));assert.equal((await media()).status,404,type+" legacy repeater cannot expose media");
    publish(tree({disclosure:{...disclosure,props:{items:[...Array.from({length:40},()=>({title:"Other"})),disclosure.props.items[0]]}}}));assert.equal((await media()).status,404,type+" out-of-range image stays private");
  }
  publish(tree({section:{responsive:{desktop:{backgroundAssetId:"wrong"}}}}));
  assert.equal((await media()).status,404,"a stale background reference cannot expose the image");
  const cardNode={type:"card",metadata:{cardContentVersion:1},props:{cardContent:{version:1,title:"Alkotó",description:"",variant:"solid",imageSrc:"",imageAssetId:asset.id,imageAlt:"Portrait",actionLabel:"",actionHref:"",newWindow:false}}};
  publish(tree({card:cardNode}));
  assert.equal((await media()).status,200,"published Card asset is reachable");
  publish(tree({card:{...cardNode,props:{cardContent:{imageAssetId:asset.id}}}}));
  assert.equal((await media()).status,404,"malformed Card content renders no image");
  publish(tree({card:{...cardNode,metadata:{}}}));
  assert.equal((await media()).status,404,"legacy Card cannot expose an unvalidated asset");
  publish(tree({card:{...cardNode,type:"text"}}));
  assert.equal((await media()).status,404,"other node types cannot pretend to be a Card");
  publish({rootId:"root",nodes:{root:{type:"root",children:[]},card:cardNode}});
  assert.equal((await media()).status,404,"detached Card cannot expose a private asset");
  const tiktokPoster={type:"iframe",metadata:{contentVersion:1},props:{embedProvider:"tiktok",source:"7718889650709957910",title:"TikTok-video",playerRatio:"portrait",posterAssetId:asset.id}};
  publish(tree({tiktok:tiktokPoster}));assert.equal((await media()).status,200,"a valid published individual TikTok poster is available");
  publish(tree({tiktok:{...tiktokPoster,props:{...tiktokPoster.props,embedProvider:"tiktok-profile",source:"https://www.tiktok.com/@sanci9517"}}}));assert.equal((await media()).status,404,"a profile embed cannot expose its unused poster");
  publish(tree({tiktok:{...tiktokPoster,props:{...tiktokPoster.props,source:"https://www.tiktok.com.evil.example/video/1"}}}));assert.equal((await media()).status,404,"an invalid TikTok source cannot expose an asset");
  publish(tree({tiktok:{...tiktokPoster,metadata:{}}}));assert.equal((await media()).status,404,"legacy arbitrary iframe cannot expose an authored private poster");
  publish(tree({tiktok:{...tiktokPoster,visibility:{desktop:false,tablet:false,mobile:false}}}));assert.equal((await media()).status,404,"hidden TikTok poster stays private");
  const posterNode={type:"video",metadata:{contentVersion:1},props:{src:"/videos/external.webm",posterAssetId:asset.id}};
  publish(tree({video:posterNode}));
  assert.equal((await media()).status,200,"published video poster is available");
  publish(tree({video:{...posterNode,props:{posterAssetId:asset.id}}}));
  assert.equal((await media()).status,404,"a video without a source renders no poster");
  publish(tree({video:{...posterNode,props:{src:"javascript:alert(1)",posterAssetId:asset.id}}}));
  assert.equal((await media()).status,404,"an unsafe video source renders no poster");
  publish(tree({video:{...posterNode,metadata:{}}}));
  assert.equal((await media()).status,200,"the legacy video renderer exposes its poster only while the safe video source is rendered");
  publish(tree({video:{...posterNode,type:"text"}}));
  assert.equal((await media()).status,404,"unrelated nodes cannot expose private poster");
  publish(tree({video:{...posterNode,visibility:{desktop:false,tablet:false,mobile:false}}}));
  assert.equal((await media()).status,404,"invisible video poster stays private");
  publish({rootId:"root",nodes:{root:{type:"root",children:[]},video:posterNode}});
  assert.equal((await media()).status,404,"unreachable video poster stays private");
  f.db.prepare("UPDATE pages SET is_published=0").run();
  assert.equal((await media()).status,404);
});

test("legacy published Page Model background assets remain visible to usage audit and public delivery",async t=>{
  const f=await fixture(t);
  const asset=(await (await f.call("POST","editor",png,{name:"legacy-background.png"})).json()).data;
  const legacy=JSON.stringify({type:"sanci-document",pages:[{
    id:"page-1",name:"Régi oldal",root:{name:"Régi gyökér",children:[{
      id:"hero",type:"section",name:"Régi hős",style:{backgroundAssetId:asset.id},children:[]
    }]}
  }]});
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("page-1","site-default",null,1,legacy,legacy,"Régi oldal","legacy");

  const usage=(await (await f.call("GET","editor",null,{usage:asset.id})).json()).data;
  assert.equal(usage.complete,true);
  assert.ok(usage.references.some(reference=>reference.source==="draft"&&reference.nodeId==="hero"&&reference.path==="style.backgroundAssetId"));
  assert.ok(usage.references.some(reference=>reference.source==="published"&&reference.nodeId==="hero"&&reference.path==="style.backgroundAssetId"));
  const delivered=await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id);
  assert.equal(delivered.status,200,"the published legacy renderer still resolves its Page Model background asset");
  assert.deepEqual(new Uint8Array(await delivered.arrayBuffer()),png);
});

test("legacy Page Model usage traversal fails closed beyond its shared depth budget",async t=>{
  const f=await fixture(t);
  const asset=(await (await f.call("POST","editor",png,{name:"deep-legacy-background.png"})).json()).data;
  let node={id:"hero",type:"section",style:{backgroundAssetId:asset.id},children:[]};
  for(let depth=0;depth<20;depth++)node={id:`nested-${depth}`,type:"section",children:[node]};
  const legacy=JSON.stringify({type:"sanci-document",pages:[{id:"page-1",root:{children:[node]}}]});
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("page-1","site-default",null,1,legacy,legacy,"Régi mély oldal","legacy-deep");

  const usage=(await (await f.call("GET","editor",null,{usage:asset.id})).json()).data;
  assert.equal(usage.complete,false,"unscanned legacy descendants must not be reported as unused");
  assert.deepEqual(usage.references,[]);
  assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id})).status,409);
  assert.equal((await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id)).status,404);
  assert.equal(f.db.prepare("SELECT archived_at FROM media WHERE id=?").get(asset.id).archived_at,null);
  assert.equal(f.files.size,1,"bounded legacy traversal must not remove the R2 fixture object");
});

test("legacy Page Model page selection respects the shared scan budget",async t=>{
  const f=await fixture(t);
  const asset=(await (await f.call("POST","editor",png,{name:"late-legacy-page-background.png"})).json()).data;
  const pages=Array.from({length:20_001},(_,index)=>({id:`legacy-${index}`,root:{children:[]}}));
  pages[pages.length-1]={id:"page-1",root:{children:[{id:"hero",type:"section",style:{backgroundAssetId:asset.id},children:[]}]}};
  const legacy=JSON.stringify({type:"sanci-document",pages});
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("page-1","site-default",null,1,legacy,legacy,"Kései régi oldal","late-legacy");

  const usage=(await (await f.call("GET","editor",null,{usage:asset.id})).json()).data;
  assert.equal(usage.complete,false,"an over-budget legacy page lookup cannot claim no media usage");
  assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id})).status,409);
  assert.equal((await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id)).status,404);
  assert.equal(f.db.prepare("SELECT archived_at FROM media WHERE id=?").get(asset.id).archived_at,null);
  assert.equal(f.files.size,1);
});

test("published media HEAD checks R2 metadata without reading the object body",async t=>{
  const f=await fixture(t);
  const uploaded=await f.call("POST","editor",png,{name:"head-cover.png"});
  assert.equal(uploaded.status,201);
  const asset=(await uploaded.json()).data;
  const document={pages:{"head-page":{rootId:"root",nodes:{
    root:{type:"root",children:["image"]},
    image:{type:"image",props:{assetId:asset.id}}
  }}}};
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("head-page","site-default",null,1,JSON.stringify(document),"{}","HEAD test","head-test");
  const before={...f.mediaReads};
  const response=await publishedMediaRoute(new Request("https://example.test/media/"+asset.id,{method:"HEAD"}),f.env,"site-default",asset.id);
  assert.equal(response.status,200);
  assert.equal(response.body,null,"HEAD must not expose a response stream");
  assert.equal(response.headers.get("Content-Type"),"image/png");
  assert.equal(response.headers.get("Content-Length"),String(png.length));
  assert.equal(f.mediaReads.headCount,before.headCount+1,"HEAD should verify object metadata");
  assert.equal(f.mediaReads.count,before.count,"HEAD should not open an R2 object body");
  const trailingSlash=await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}/`,{method:"HEAD"}),f.env,"site-default",asset.id);
  assert.equal(trailingSlash.status,200,"HEAD must preserve the same trailing-slash normalization as GET");
  assert.equal(trailingSlash.body,null,"trailing-slash HEAD must remain bodyless");

  const key=f.db.prepare("SELECT object_key FROM media WHERE id=?").get(asset.id).object_key;
  f.files.delete(key);
  const missing=await publishedMediaRoute(new Request("https://example.test/media/"+asset.id,{method:"HEAD"}),f.env,"site-default",asset.id);
  assert.equal(missing.status,404,"HEAD must not report a missing object as available");
  assert.equal(f.mediaReads.count,before.count,"missing HEAD remains metadata-only");
});

test("published legacy image, video, audio and video-poster asset IDs resolve through the shared media route",async t=>{
  const f=await fixture(t);
  const upload=async(bytes,name,contentType)=>{
    const response=await f.call("POST","editor",bytes,{name,contentType});
    assert.equal(response.status,201,`${name} fixture upload`);
    return (await response.json()).data;
  };
  const image=await upload(png,"legacy-image.png");
  const video=await upload(webm,"legacy-video.webm","video/webm");
  const audio=await upload(wav,"legacy-audio.wav","audio/wav");
  const poster=await upload(gif,"legacy-video-poster.gif","image/gif");
  const published={pages:{"page-1":{
    rootId:"root",
    nodes:{
      root:{type:"root",children:["image","responsive-image","video","audio","poster-video"]},
      image:{type:"image",props:{assetId:image.id,src:"/old-image.png"}},
      "responsive-image":{type:"image",metadata:{contentVersion:1},props:{mobileAssetId:image.id,alt:"Mobil kép"}},
      video:{type:"video",props:{assetId:video.id,src:"/old-video.webm"}},
      audio:{type:"audio",props:{assetId:audio.id,src:"/old-audio.wav"}},
      "poster-video":{type:"video",props:{assetId:video.id,posterAssetId:poster.id}}
    }
  }}};
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("page-1","site-default",null,1,JSON.stringify(published),"{}","Legacy media","legacy-media");

  for(const asset of [image,video,audio,poster]){
    const response=await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id);
    assert.equal(response.status,200,`${asset.name} is referenced by the legacy public renderer despite lacking authored-content metadata`);
    assert.equal(response.headers.get("Content-Type"),asset.mimeType);
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()),f.files.get(f.db.prepare("SELECT object_key FROM media WHERE id=?").get(asset.id).object_key));
  }
  const usage=(await (await f.call("GET","editor",null,{usage:image.id})).json()).data;
  assert.ok(usage.references.some(ref=>ref.nodeId==="responsive-image"&&ref.path==="props.mobileAssetId"),"responsive source is visible to Media Usage");
  assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:image.id})).status,409,"a published responsive source cannot be archived as unused");
  assert.equal(f.files.size,4,"read-only media delivery does not mutate the object store");
});

test("usage report includes exact site-scoped draft, published, archived and revision references",async t=>{
  const f=await fixture(t);
  const asset=(await (await f.call("POST","editor",png,{name:"used.png"})).json()).data;
  const doc=(pageId, nodes)=>JSON.stringify({pages:{[pageId]:{nodes}}});
  const draft=doc("page-1",{hero:{name:"Fő kép",props:{items:[{assetId:asset.id}]},responsive:{mobile:{backgroundAssetId:asset.id}}}});
  const live=doc("page-1",{hero:{name:"Fő kép",props:{assetId:asset.id}}});
  const older=doc("page-1",{hero:{name:"Fő kép",style:{backgroundAssetId:asset.id}}});
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)").run("page-1","site-default",null,1,live,draft,"Bemutatkozás","about");
  f.db.prepare("INSERT INTO editor_revisions VALUES(?,?,?,?)").run("rev-1","page-1",1,older);
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)").run("archived","site-default","2026-10-19",0,null,doc("archived",{image:{props:{assetId:asset.id}}}),"Régi oldal","old");
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)").run("other","other",null,1,doc("other",{image:{props:{assetId:asset.id}}}),doc("other",{image:{props:{assetId:asset.id}}}),"Másik oldal","other");
  const result=await f.call("GET","editor",null,{usage:asset.id});
  assert.equal(result.status,200);
  assert.equal(result.headers.get("Cache-Control"),"no-store");
  const usage=(await result.json()).data;
  assert.equal(usage.complete,true);
  assert.equal(usage.references.length,5);
  assert.deepEqual(new Set(usage.references.map(ref=>ref.source)),new Set(["draft","published","revision"]));
  assert.ok(usage.references.some(ref=>ref.path==="responsive.mobile.backgroundAssetId"&&ref.pageId==="page-1"));
  assert.ok(usage.references.some(ref=>ref.version===1&&ref.path==="style.backgroundAssetId"));
  assert.ok(usage.references.some(ref=>ref.archived&&ref.pageId==="archived"));
  assert.ok(usage.references.every(ref=>ref.pageId!=="other"));
  assert.equal((await f.call("GET","viewer",null,{usage:asset.id})).status,403);
  assert.equal((await f.call("GET","",null,{usage:asset.id})).status,401);
  assert.equal((await f.call("GET","editor",null,{usage:"not-an-id"})).status,404);
  f.db.prepare("UPDATE pages SET content_json=? WHERE id='page-1'").run(`{${asset.id}`);
  assert.equal((await (await f.call("GET","editor",null,{usage:asset.id})).json()).data.complete,false,"corrupt saved data must not produce an authoritative empty-usage report");
});

test("usage report fails closed when nested media references exceed the inspection depth",async t=>{
  const f=await fixture(t);
  const asset=(await (await f.call("POST","editor",png,{name:"deep-reference.png"})).json()).data;
  let props={assetId:asset.id};
  for(let depth=0;depth<20;depth++)props={nested:props};
  const draft=JSON.stringify({pages:{"page-1":{nodes:{image:{type:"image",props}}}}});
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("page-1","site-default",null,0,null,draft,"Bemutatkozás","about");

  const usage=(await (await f.call("GET","editor",null,{usage:asset.id})).json()).data;
  assert.equal(usage.complete,false,"a depth-limited scan must not claim the asset has no references");
  assert.deepEqual(usage.references,[],"the scanner must not invent an exact path it did not inspect");
  const request=await f.call("POST","editor",null,{id:asset.id,retentionRequest:true});
  assert.equal(request.status,409,"an incomplete reference scan must block retention");
  assert.equal((await request.json()).error.code,"USAGE_INCOMPLETE");
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media_retention_requests").get().n,0);
  assert.equal(f.files.size,1,"a reference-scan limit must not mutate the object store");
});

test("usage report fails closed when a wide saved Page Model exceeds the inspection budget",async t=>{
  const f=await fixture(t);
  const asset=(await (await f.call("POST","editor",png,{name:"wide-background.png"})).json()).data;
  const nodes=Object.fromEntries(Array.from({length:20_001},(_,index)=>[`legacy-${index}`,{type:"text"}]));
  nodes.background={type:"section",style:{backgroundAssetId:asset.id}};
  const draft=JSON.stringify({pages:{"page-1":{nodes}}});
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("page-1","site-default",null,0,null,draft,"Örökölt széles oldal","wide-page");

  const usage=(await (await f.call("GET","editor",null,{usage:asset.id})).json()).data;
  assert.equal(usage.complete,false,"a scan budget must not turn a truncated search into proof that a background is unused");
  assert.deepEqual(usage.references,[],"the scanner must not invent a path beyond the inspected portion of a Page Model");
  const request=await f.call("POST","editor",null,{id:asset.id,retentionRequest:true});
  assert.equal(request.status,409,"an incomplete wide-model scan must block the retention request");
  assert.equal((await request.json()).error.code,"USAGE_INCOMPLETE");
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media_retention_requests").get().n,0);
  assert.equal(f.db.prepare("SELECT archived_at FROM media WHERE id=?").get(asset.id).archived_at,null);
  assert.equal(f.files.size,1,"a wide-model scan limit must not mutate the object store");
});

test("published Media Library delivery stops at the bounded root-child scan budget",async t=>{
  const f=await fixture(t);
  const asset=(await (await f.call("POST","editor",png,{name:"wide-public-background.png"})).json()).data;
  const children=Array.from({length:20_001},(_,index)=>`legacy-${index}`);
  const nodes={root:{type:"root",children:[...children,"image"]},...Object.fromEntries(children.map(id=>[id,{type:"text"}]))};
  nodes.image={type:"image",props:{assetId:asset.id}};
  const published=JSON.stringify({pages:{"page-1":{rootId:"root",nodes}}});
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("page-1","site-default",null,1,published,"{}","Széles publikus fa","wide-tree");

  const response=await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id);
  assert.equal(response.status,404,"an incomplete visibility walk must not expose an uninspected late media node");
  assert.equal(f.files.size,1,"a bounded public reference walk is read-only");
});

test("published Media Library shares one scan budget across candidate pages",async t=>{
  const f=await fixture(t);
  const asset=(await (await f.call("POST","editor",png,{name:"cross-page-budget.png"})).json()).data;
  const insert=f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)");
  const makeTree=(prefix,count,includeImage=false)=>{
    const children=Array.from({length:count},(_,index)=>`${prefix}-${String(index).padStart(5,"0")}`);
    const nodes={root:{type:"root",metadata:{rootStyleVersion:1,legacyMarker:asset.id},children},...Object.fromEntries(children.map(id=>[id,{type:"text"}]))};
    if(includeImage){children.push("zz-image");nodes.root.children=children;nodes["zz-image"]={type:"image",props:{assetId:asset.id}};}
    return JSON.stringify({pages:{[prefix]:{rootId:"root",nodes}}});
  };
  // Each candidate is below the per-document cap, but their combined visibility
  // walks exceed it. The valid reference is deliberately last in the second tree.
  insert.run("a-heavy","site-default",null,1,makeTree("a-heavy",2_500),"{}","Heavy","a-heavy");
  insert.run("b-late","site-default",null,1,makeTree("b-late",1_000,true),"{}","Late image","b-late");

  const response=await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id);
  assert.equal(response.status,404,"a later page must not receive a fresh per-document budget after the request budget is exhausted");
  assert.equal(f.mediaReads.count,0,"incomplete proof must be rejected before reading the private R2 object");
});

test("published Media Library bounds candidate-page result materialization",async t=>{
  const f=await fixture(t);
  const asset=(await (await f.call("POST","editor",png,{name:"many-candidate-pages.png"})).json()).data;
  const insert=f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)");
  for(let index=0;index<100;index++){
    const id=`candidate-${String(index).padStart(3,"0")}`;
    const published=JSON.stringify({pages:{[id]:{rootId:"root",nodes:{root:{type:"root",metadata:{rootStyleVersion:1,legacyMarker:asset.id},children:[]}}}}});
    insert.run(id,"site-default",null,1,published,"{}","Candidate",id);
  }
  const valid=JSON.stringify({pages:{"zz-valid":{rootId:"root",nodes:{root:{type:"root",metadata:{rootStyleVersion:1},children:["image"]},image:{type:"image",props:{assetId:asset.id}}}}}});
  insert.run("zz-valid","site-default",null,1,valid,"{}","Valid reference beyond page cap","zz-valid");

  const response=await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id);
  assert.equal(response.status,404,"public authorization must fail closed when the bounded candidate window contains no exact rendered reference");
  assert.equal(f.mediaReads.count,0,"an asset outside the bounded candidate window must not cause an R2 read");
});

test("anonymous, viewer and cross-origin writers cannot read or create media",async t=>{
  const f=await fixture(t);
  assert.equal((await f.call("GET","")).status,401);
  assert.equal((await f.call("POST","",png,{name:"x.png"})).status,401);
  assert.equal((await f.call("GET","viewer")).status,403);
  assert.equal((await f.call("POST","viewer",png,{name:"x.png"})).status,403);
  assert.equal((await f.call("POST","editor",png,{name:"x.png",origin:"https://evil.test"})).status,403);
  assert.equal(f.files.size,0);
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media").get().n,0);
});

test("rejects invalid media names, script payloads, wrong declared types and excessive data",async t=>{
  const f=await fixture(t);
  const snapshot=()=>({
    media:f.db.prepare("SELECT * FROM media ORDER BY id").all(),
    r2Keys:[...f.files.keys()].sort()
  });
  const before=snapshot();
  const rejectWithoutOrphans=async(label,promise,status)=>{
    const response=await promise;
    assert.equal(response.status,status,`${label} returns its semantic rejection`);
    assert.deepEqual(snapshot(),before,`${label} creates neither a D1 media row nor an R2 object`);
  };
  await rejectWithoutOrphans("missing upload name",f.call("POST","editor",png),400);
  await rejectWithoutOrphans("active SVG payload",f.call("POST","editor",new TextEncoder().encode("<svg onload=alert(1)>"),{name:"evil.svg",contentType:"image/svg+xml"}),415);
  await rejectWithoutOrphans("declared MIME does not match the binary",f.call("POST","editor",gif,{name:"not-png.png"}),415);
  await rejectWithoutOrphans("upload exceeds the 4 MiB limit",f.call("POST","editor",new Uint8Array(4*1024*1024+1),{name:"big.png"}),413);
  assert.equal(f.files.size,0);
});

test("atomic D1 quota rejection deletes newly uploaded R2 object",async t=>{
  const f=await fixture(t);
  f.db.prepare("INSERT INTO media (id,object_key,original_name,mime_type,size_bytes,alt_text,site_id) VALUES (?,?,?,?,?,?,?)").run(
    "existing","sites/site-default/media/existing","large.jpg","image/jpeg",5_000_000_000,"","site-default");
  const result=await f.call("POST","editor",png,{name:"new.png"});
  assert.equal(result.status,409);
  assert.equal((await result.json()).error.code,"MEDIA_QUOTA_EXCEEDED");
  assert.equal(f.files.size,0);
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media").get().n,1);
});

test("R2 failure never registers a D1 asset; missing R2 object stays private",async t=>{
  const f=await fixture(t);
  f.env.MEDIA.put=async()=>{throw Error("storage outage")};
  assert.equal((await f.call("POST","editor",png,{name:"x.png"})).status,503);
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media").get().n,0);
  assert.equal((await f.call("GET","editor",null,{id:"00000000-0000-4000-8000-000000000000"})).status,404);
});

test("orphan audit is site-scoped, read-only and never authorizes deletion", async t => {
  const f=await fixture(t);
  const uploaded=await (await f.call("POST","editor",png,{name:"owned.png"})).json();
  assert.equal(uploaded.ok,true);
  f.files.set("sites/site-default/media/unregistered",png);
  f.files.set("sites/other/media/private",png);
  const result=await f.call("GET","editor",null,{orphanAudit:true});
  assert.equal(result.status,200);
  const report=(await result.json()).data;
  assert.equal(report.mode,"read-only");
  assert.equal(report.deletionAuthorized,false);
  assert.deepEqual(report.unregisteredCandidates,["sites/site-default/media/unregistered"]);
  assert.equal(report.checked,2);
  assert.equal(report.complete,true);
  assert.equal(f.files.size,3);
  assert.equal((await f.call("GET","viewer",null,{orphanAudit:true})).status,403);
  assert.equal((await f.call("GET","",null,{orphanAudit:true})).status,401);
  assert.equal((await f.call("GET","editor",null,{orphanAudit:true,site:"other"})).status,403);
  assert.equal((await f.call("GET","editor",null,{orphanAudit:true,cursor:"!bad"})).status,400);
});

test("orphan audit paginates large R2 listings without deleting candidates", async t => {
  const f=await fixture(t);
  for (let i=0;i<101;i++) f.files.set("sites/site-default/media/unregistered-"+String(i).padStart(3,"0"),png);
  const first=(await (await f.call("GET","editor",null,{orphanAudit:true})).json()).data;
  assert.equal(first.checked,100);
  assert.equal(first.complete,false);
  assert.equal(first.unregisteredCandidates.length,100);
  assert.ok(first.nextCursor);
  const second=(await (await f.call("GET","editor",null,{orphanAudit:true,cursor:first.nextCursor})).json()).data;
  assert.equal(second.checked,1);
  assert.equal(second.complete,true);
  assert.equal(second.unregisteredCandidates.length,1);
  assert.equal(new Set([...first.unregisteredCandidates,...second.unregisteredCandidates]).size,101);
  assert.equal(f.files.size,101);
});

test("D1-to-R2 missing audit is read-only and scoped to editor permissions",async t=>{
  const f=await fixture(t);
  const asset=(await (await f.call("POST","editor",png,{name:"media.png"})).json()).data;
  const key=f.db.prepare("SELECT object_key FROM media WHERE id=?").get(asset.id).object_key;
  const complete=await (await f.call("GET","editor",null,{missingAudit:true})).json();
  assert.equal(complete.data.checked,1);
  assert.deepEqual(complete.data.missing,[]);
  f.files.delete(key);
  const found=await (await f.call("GET","editor",null,{missingAudit:true})).json();
  assert.deepEqual(found.data.missing,[{id:asset.id,name:"media.png",archived:false}]);
  assert.equal(found.data.repairAuthorized,false);
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM media").get().n,1);
  assert.equal((await f.call("GET","viewer",null,{missingAudit:true})).status,403);
  assert.equal((await f.call("GET","",null,{missingAudit:true})).status,401);
  assert.equal((await f.call("GET","editor",null,{missingAudit:true,site:"other"})).status,403);
  assert.equal((await f.call("GET","editor",null,{missingAudit:true,before:"invalid"})).status,400);
});

test("media audits reject malformed and conflicting flags without changing data",async t=>{
  const f=await fixture(t);
  for (const query of [
    "?orphanAudit=0","?missingAudit=true","?orphanAudit=1&orphanAudit=1",
    "?missingAudit=1&missingAudit=1","?orphanAudit=1&missingAudit=1"
  ]) {
    const response=await adminMediaRoute(
      new Request("https://example.test/api/admin/media"+query,{headers:{"Cookie":"sanci9517_session=editor"}}),
      f.env,"site-default"
    );
    assert.equal(response.status,400,query);
    assert.equal((await response.json()).error.code,"INVALID_MEDIA_AUDIT");
  }
  assert.equal(f.files.size,0);
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM media").get().n,0);
});

test("D1-to-R2 missing audit paginates 101 assets without mutating records",async t=>{
  const f=await fixture(t);
  const insert=f.db.prepare("INSERT INTO media(id,object_key,original_name,mime_type,size_bytes,alt_text,site_id) VALUES(?,?,?,?,?,?,?)");
  for(let i=0;i<101;i++){
    const id="00000000-0000-4000-8000-"+String(i).padStart(12,"0");
    const key="sites/site-default/media/"+String(i);
    insert.run(id,key,"media-"+i+".png","image/png",png.length,"","site-default");
    if(i%2===0)f.files.set(key,png);
  }
  const first=(await (await f.call("GET","editor",null,{missingAudit:true})).json()).data;
  assert.equal(first.checked,100);
  assert.equal(first.complete,false);
  assert.ok(first.nextCursor);
  assert.equal(first.missing.length,50);
  const second=(await (await f.call("GET","editor",null,{missingAudit:true,before:first.nextCursor})).json()).data;
  assert.equal(second.checked,1);
  assert.equal(second.complete,true);
  assert.equal(second.missing.length,0);
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM media").get().n,101);
  assert.equal(f.files.size,51);
});
test("missing audit rejects foreign-site and unknown UUID cursors before scanning",async t=>{
  const f=await fixture(t);
  const foreignId="00000000-0000-4000-8000-000000000099";
  f.db.prepare("INSERT INTO media(id,object_key,original_name,mime_type,size_bytes,alt_text,site_id) VALUES(?,?,?,?,?,?,?)")
    .run(foreignId,"sites/other/media/foreign","foreign.png","image/png",png.length,"","other");
  const before=f.mediaReads.headCount;
  for(const cursor of [foreignId,"00000000-0000-4000-8000-000000000098"]){
    const response=await f.call("GET","editor",null,{missingAudit:true,before:cursor});
    assert.equal(response.status,400);
    assert.equal((await response.json()).error.code,"INVALID_MEDIA_CURSOR");
  }
  assert.equal(f.mediaReads.headCount,before,"invalid cursors must fail before touching object storage");
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM media").get().n,1,"audit remains read-only");
});
test("D1-to-R2 missing audit fails closed on storage outage",async t=>{
  const f=await fixture(t);
  await f.call("POST","editor",png,{name:"media.png"});
  f.env.MEDIA.head=async()=>{throw new Error("unavailable");};
  const response=await f.call("GET","editor",null,{missingAudit:true});
  assert.equal(response.status,503);
  assert.equal((await response.json()).error.code,"MEDIA_STORAGE_FAILED");
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM media").get().n,1);
});

test("deletion preflight is advisory only and protects referenced assets",async t=>{
  const f=await fixture(t);
  const asset=(await (await f.call("POST","editor",png,{name:"retain.png"})).json()).data;
  const run=async()=> (await (await f.call("GET","editor",null,{id:asset.id,deletePreflight:true})).json()).data;
  const unused=await run();
  assert.equal(unused.archived,false);
  assert.equal(unused.objectPresent,true);
  assert.equal(unused.usageComplete,true);
  assert.equal(unused.eligibleForRetention,false);
  assert.equal(unused.retentionPreview,null);
  assert.equal(unused.retentionPreviewReason,"ASSET_NOT_ARCHIVED");
  assert.equal(unused.permanentDeletionAuthorized,false);
  const doc=JSON.stringify({pages:{page:{nodes:{hero:{props:{assetId:asset.id}}}}}});
  f.db.prepare("INSERT INTO pages (id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)").run("page","site-default",null,0,null,doc,"Test","test");
  const used=await run();
  assert.equal(used.references,1);
  assert.equal(used.eligibleForRetention,false);
  assert.equal(used.retentionPreview,null);
  assert.equal(used.retentionPreviewReason,"ASSET_IN_USE");
  assert.equal(used.permanentDeletionAuthorized,false);
  assert.equal((await f.call("GET","viewer",null,{id:asset.id,deletePreflight:true})).status,403);
  assert.equal((await f.call("GET","editor",null,{id:asset.id,deletePreflight:true,site:"other"})).status,403);
  assert.equal(f.files.size,1);
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM media").get().n,1);
});

test("deletion preflight remains non-destructive for archived and missing objects",async t=>{
  const f=await fixture(t);
  const asset=(await (await f.call("POST","editor",png,{name:"old.png"})).json()).data;
  const key=f.db.prepare("SELECT object_key FROM media WHERE id=?").get(asset.id).object_key;
  const archived=await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id});
  assert.equal(archived.status,200);
  const inspect=async()=> (await (await f.call("GET","editor",null,{id:asset.id,deletePreflight:true})).json()).data;
  const existing=await inspect();
  assert.equal(existing.archived,true);
  assert.equal(existing.objectPresent,true);
  assert.equal(existing.usageComplete,true);
  assert.equal(existing.eligibleForRetention,true);
  assert.equal(existing.retentionRequestAvailable,true);
  assert.equal(existing.retentionMigrationActive,true);
  assert.equal(existing.existingRetentionRequest,null);
  assert.deepEqual(Object.keys(existing.retentionPreview).sort(),["assetId","finalDeletionAuthorized","notBefore","objectKey","siteId","state"]);
  assert.equal(existing.retentionPreview.assetId,asset.id);
  assert.equal(existing.retentionPreview.siteId,"site-default");
  assert.equal(existing.retentionPreview.objectKey,key);
  assert.equal(existing.retentionPreview.state,"requested");
  assert.equal(existing.retentionPreview.finalDeletionAuthorized,false);
  assert.ok(Date.parse(existing.retentionPreview.notBefore)>Date.now());
  assert.equal(existing.retentionPreviewReason,null);
  assert.equal(existing.permanentDeletionAuthorized,false);
  f.files.delete(key);
  const missing=await inspect();
  assert.equal(missing.objectPresent,false);
  assert.equal(missing.eligibleForRetention,false);
  assert.equal(missing.retentionRequestAvailable,false);
  assert.equal(missing.retentionPreview,null);
  assert.equal(missing.retentionPreviewReason,"OBJECT_UNAVAILABLE");
  assert.equal(missing.permanentDeletionAuthorized,false);
  assert.equal(f.db.prepare("SELECT archived_at FROM media WHERE id=?").get(asset.id).archived_at!==null,true);
  assert.equal((await f.call("GET","editor",null,{id:asset.id,deletePreflight:true})).status,200);
  f.env.MEDIA.head=async()=>{throw new Error("storage unavailable");};
  const failure=await f.call("GET","editor",null,{id:asset.id,deletePreflight:true});
  assert.equal(failure.status,503);
  assert.equal((await failure.json()).error.code,"MEDIA_STORAGE_FAILED");
});

test("retention request is site-scoped, idempotent and never authorizes deletion",async t=>{
 const f=await fixture(t);
 const asset=(await (await f.call("POST","editor",png,{name:"retention-api.png"})).json()).data;
 assert.equal((await f.call("POST","editor",null,{id:asset.id,retentionRequest:true})).status,409,"active assets cannot be retained");
 assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id})).status,200);
 const first=await f.call("POST","editor",null,{id:asset.id,retentionRequest:true});
 assert.equal(first.status,201); const data=(await first.json()).data;
 assert.equal(data.state,"requested"); assert.equal(data.created,true); assert.equal(data.permanentDeletionAuthorized,false);
 const repeat=await f.call("POST","editor",null,{id:asset.id,retentionRequest:true});
 assert.equal(repeat.status,200); assert.equal((await repeat.json()).data.id,data.id);
 assert.equal(f.db.prepare("SELECT COUNT(*) n FROM media_retention_requests").get().n,1);
 assert.equal(f.files.size,1);
 assert.equal((await f.call("POST","viewer",null,{id:asset.id,retentionRequest:true})).status,403);
 assert.equal((await f.call("POST","editor",null,{id:asset.id,retentionRequest:true,site:"other"})).status,403);
});

test("retention cancellation is site-scoped, idempotent and leaves the binary intact",async t=>{
 const f=await fixture(t);
 const asset=(await (await f.call("POST","editor",png,{name:"cancel-retention.png"})).json()).data;
 await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id});
 const request=(await (await f.call("POST","editor",null,{id:asset.id,retentionRequest:true})).json()).data;
 const cancel=async(role="editor",site=undefined)=>f.call("DELETE",role,null,{retentionRequest:true,rawQuery:"requestId="+request.id,...(site?{site}: {})});
 const first=await cancel(); assert.equal(first.status,200); assert.equal((await first.json()).data.changed,true);
 const repeat=await cancel(); assert.equal(repeat.status,200); assert.equal((await repeat.json()).data.changed,false);
 assert.equal(f.db.prepare("SELECT state FROM media_retention_requests WHERE id=?").get(request.id).state,"cancelled");
 assert.equal(f.files.size,1);
 assert.equal((await cancel("viewer")).status,403);
 assert.equal((await cancel("editor","other")).status,403);
 assert.equal((await f.call("DELETE","editor",null,{retentionRequest:true,rawQuery:"requestId=not-a-uuid"})).status,400);
});

test("retention status is read-only, site-scoped and signals an active schema",async t=>{
 const f=await fixture(t);
 const empty=await f.call("GET","editor",null,{retentionStatus:true});
 assert.equal(empty.status,200); assert.deepEqual((await empty.json()).data.requests,[]);
 const asset=(await (await f.call("POST","editor",png,{name:"retention-status.png"})).json()).data;
 await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id});
 await f.call("POST","editor",null,{id:asset.id,retentionRequest:true});
 const status=await f.call("GET","editor",null,{retentionStatus:true}); const data=(await status.json()).data;
 assert.equal(data.migrationActive,true); assert.equal(data.requests.length,1); assert.equal(data.requests[0].assetId,asset.id); assert.equal(data.requests[0].permanentDeletionAuthorized,false);
 assert.equal((await f.call("GET","viewer",null,{retentionStatus:true})).status,403);
 assert.equal((await f.call("GET","editor",null,{retentionStatus:true,site:"other"})).status,403);
 assert.equal((await f.call("GET","editor",null,{retentionStatus:true,cursor:"not-a-uuid"})).status,400);
 assert.equal((await f.call("GET","editor",null,{retentionStatus:true,rawQuery:`cursor=${mediaId(1)}&cursor=${mediaId(1)}`})).status,400);
 assert.equal((await f.call("GET","editor",null,{retentionStatus:true,cursor:mediaId(900)})).status,400,"foreign or missing cursors fail closed");
 assert.equal(f.files.size,1);
});

test("retention status pages all rows in stable order and rejects a foreign-site cursor",async t=>{
 const f=await fixture(t);
 const insert=f.db.prepare("INSERT INTO media_retention_requests(id,site_id,asset_id,object_key,state,not_before,requested_at) VALUES(?,?,?,?,'requested','2026-12-01 00:00:00',?)");
 for(let n=1;n<=201;n++)insert.run(mediaId(n),"site-default",mediaId(1000+n),`site-default/${n}`,"2026-10-23 10:00:00");
 insert.run(mediaId(900),"other",mediaId(1900),"other/foreign","2026-10-23 10:00:00");
 const page=async cursor=>{const response=await f.call("GET","editor",null,{retentionStatus:true,...(cursor?{cursor}:{})});assert.equal(response.status,200);return (await response.json()).data;};
 const first=await page();
 assert.equal(first.requests.length,100);assert.equal(first.complete,false);assert.equal(first.nextCursor,mediaId(102));
 const second=await page(first.nextCursor);
 assert.equal(second.requests.length,100);assert.equal(second.complete,false);assert.equal(second.nextCursor,mediaId(2));
 const third=await page(second.nextCursor);
 assert.equal(third.requests.length,1);assert.equal(third.requests[0].id,mediaId(1));assert.equal(third.complete,true);assert.equal(third.nextCursor,null);
 const ids=[...first.requests,...second.requests,...third.requests].map(row=>row.id);
 assert.equal(new Set(ids).size,201);assert.deepEqual(ids,Array.from({length:201},(_,i)=>mediaId(201-i)));
 assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media_retention_requests").get().n,202,"paging is read-only");
 assert.equal(f.files.size,0,"status paging never reads or deletes R2 objects");
});

test("retention status normalizes an uppercase UUID cursor before its site-scoped lookup",async t=>{
 const f=await fixture(t);
 const insert=f.db.prepare("INSERT INTO media_retention_requests(id,site_id,asset_id,object_key,state,not_before,requested_at) VALUES(?,?,?,?,'requested','2026-12-01 00:00:00',?)");
 const requestId=n=>`a0000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
 for(let n=1;n<=101;n++)insert.run(requestId(n),"site-default",mediaId(2000+n),`site-default/uppercase-cursor/${n}`,"2026-10-23 10:00:00");
 const page=async cursor=>{
  const response=await f.call("GET","editor",null,{retentionStatus:true,...(cursor?{cursor}:{})});
  return {response,data:(await response.json()).data};
 };
 const first=await page();
 assert.equal(first.data.requests.length,100);
 const expected=first.data.nextCursor;
 const {response,data:second}=await page(expected.toUpperCase());
 assert.equal(response.status,200,"the case-insensitive UUID validator must agree with the database cursor lookup");
 assert.equal(second.requests.length,1);
 assert.equal(second.requests[0].id,requestId(1));
 assert.equal(second.complete,true);
 assert.equal(second.nextCursor,null);
 assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media_retention_requests").get().n,101,"cursor reads remain read-only");
});
test("deletion preflight rejects incomplete usage and never grants deletion",async t=>{
  const f=await fixture(t);
  const asset=(await (await f.call("POST","editor",png,{name:"incomplete.png"})).json()).data;
  f.db.prepare("INSERT INTO pages(id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)").run("bad","site-default",null,0,null,"{"+asset.id,"Bad","bad");
  const report=await (await f.call("GET","editor",null,{id:asset.id,deletePreflight:true})).json();
  assert.equal(report.data.usageComplete,false);
  assert.equal(report.data.eligibleForRetention,false);
  assert.equal(report.data.permanentDeletionAuthorized,false);
  assert.equal(f.files.size,1);
});

test("media deletion preflight rejects malformed or conflicting mode flags",async t=>{
  const f=await fixture(t);
  const item=(await (await f.call("POST","editor",png,{name:"modes.png"})).json()).data;
  for(const query of [
    "deletePreflight=0", "deletePreflight=1&deletePreflight=1",
    "deletePreflight=1&usage="+item.id,
    "deletePreflight=1&missingAudit=1",
    "deletePreflight=1&orphanAudit=1"
  ]) {
    const response=await f.call("GET","editor",null,{rawQuery:"id="+item.id+"&"+query});
    assert.equal(response.status,400,query);
    assert.equal((await response.json()).error.code,"INVALID_MEDIA_PREFLIGHT");
  }
  assert.equal(f.files.size,1);
});


test("retention preflight capability is read-only and fails closed for unavailable schema or existing requests",async t=>{
 const f=await fixture(t);
 const asset=(await (await f.call("POST","editor",png,{name:"capability.png"})).json()).data;
 await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id});
 const inspect=async()=> (await (await f.call("GET","editor",null,{id:asset.id,deletePreflight:true})).json()).data;
 const before=f.db.prepare("SELECT * FROM media").all();
 const healthy=await inspect();assert.equal(healthy.retentionRequestAvailable,true);
 assert.equal(f.db.prepare("SELECT COUNT(*) n FROM media_retention_requests").get().n,0);
 const created=(await (await f.call("POST","editor",null,{id:asset.id,retentionRequest:true})).json()).data;
 for(const state of ["requested","quarantined","revalidated","blocked","cancelled","deleted"]){
  f.db.prepare("UPDATE media_retention_requests SET state=? WHERE id=?").run(state,created.id);
  const result=await inspect();assert.equal(result.retentionRequestAvailable,false);
  assert.equal(result.retentionMigrationActive,true);
  assert.deepEqual(result.existingRetentionRequest,{id:created.id,state,notBefore:created.notBefore});
 }
 f.db.exec("DROP TABLE media_retention_requests");
 const unavailable=await inspect();assert.equal(unavailable.retentionMigrationActive,false);
 assert.equal(unavailable.retentionRequestAvailable,false);assert.equal(unavailable.existingRetentionRequest,null);
 assert.equal(unavailable.permanentDeletionAuthorized,false);
 assert.equal(f.db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name='media_retention_requests'").get().n,0,"no implicit migration");
 f.db.exec("CREATE TABLE media_retention_requests(id TEXT PRIMARY KEY)");
 const incompatible=await inspect();assert.equal(incompatible.retentionMigrationActive,false);assert.equal(incompatible.retentionRequestAvailable,false);
 assert.deepEqual(f.db.prepare("SELECT * FROM media").all(),before);assert.equal(f.files.size,1);
});

test("retention creation rechecks changes after preflight and requires same-origin mutations",async t=>{
 const f=await fixture(t);
 const asset=(await (await f.call("POST","editor",png,{name:"race.png"})).json()).data;
 await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id});
 const preflight=await f.call("GET","editor",null,{id:asset.id,deletePreflight:true});
 assert.equal((await preflight.json()).data.retentionRequestAvailable,true);
 const forbidden=await f.call("POST","editor",null,{id:asset.id,retentionRequest:true,origin:"https://attacker.example"});
 assert.equal(forbidden.status,403);
 await f.call("PATCH","editor",JSON.stringify({archived:false}),{id:asset.id});
 const stale=await f.call("POST","editor",null,{id:asset.id,retentionRequest:true});
 assert.equal(stale.status,409);assert.equal((await stale.json()).error.code,"ASSET_NOT_ARCHIVED");
 assert.equal(f.db.prepare("SELECT COUNT(*) n FROM media_retention_requests").get().n,0);assert.equal(f.files.size,1);
});

test("full orphan pages respect D1's 100-parameter limit and fail closed if the second lookup fails",async t=>{
 const f=await fixture(t);
 const insert=f.db.prepare("INSERT INTO media(id,object_key,original_name,mime_type,size_bytes,alt_text,site_id) VALUES(?,?,?,?,?,?,?)");
 for(let i=0;i<100;i++){
  const key="sites/site-default/media/limit-"+String(i).padStart(3,"0");f.files.set(key,png);
  if(i===0||i===99)insert.run("00000000-0000-4000-8000-"+String(i).padStart(12,"0"),key,"registered.png","image/png",png.length,"","site-default");
 }
 const before=f.db.prepare("SELECT * FROM media ORDER BY id").all(),files=new Map(f.files),counts=[];
 const original=f.env.DB.prepare.bind(f.env.DB);let failSecond=false;
 f.env.DB.prepare=sql=>{
  const statement=original(sql);
  if(!sql.startsWith("SELECT object_key FROM media WHERE site_id=? AND object_key IN"))return statement;
  assert.ok(sql.startsWith("SELECT"));
  return {
   bind(...values){counts.push(values.length);if(values.length>100)throw new Error("D1 parameter limit exceeded");statement.bind(...values);return this;},
   async all(){if(failSecond&&counts.length===2)throw new Error("second lookup unavailable");return statement.all();}
  };
 };
 let storageWrites=0;
 f.env.MEDIA.put=f.env.MEDIA.delete=async()=>{storageWrites++;throw new Error("read-only audit attempted storage mutation");};
 const result=await f.call("GET","editor",null,{orphanAudit:true});assert.equal(result.status,200);
 const report=(await result.json()).data;assert.equal(report.checked,100);assert.equal(report.registeredCount,2);assert.equal(report.unregisteredCandidates.length,98);
 assert.deepEqual(counts,[100,2]);assert.equal(report.deletionAuthorized,false);
 counts.length=0;failSecond=true;
 const failed=await f.call("GET","editor",null,{orphanAudit:true});assert.equal(failed.status,503);
 const error=await failed.json();assert.equal(error.error.code,"MEDIA_METADATA_FAILED");assert.equal(error.data,undefined,"no partial diagnostic may be returned as success");
 assert.deepEqual(f.db.prepare("SELECT * FROM media ORDER BY id").all(),before);assert.deepEqual(f.files,files);assert.equal(storageWrites,0);
});


test("Unicode-escaped IDs across media usage, public delivery, atomic archive and revisions are protected",async t=>{
 const f=await fixture(t);
 const upload=await f.call("POST","editor",png,{name:"encoded-media.png"});
 assert.equal(upload.status,201);
 const asset=(await upload.json()).data;
 const encodedId=String.fromCharCode(92)+"u"+asset.id.charCodeAt(0).toString(16).padStart(4,"0")+asset.id.slice(1);
 const document={pages:{"page-1":{rootId:"root",nodes:{root:{type:"root",children:["photo"]},photo:{type:"image",metadata:{contentVersion:1},props:{assetId:asset.id,alt:"Photo"}}}}}};
 const raw=JSON.stringify(document).replace(asset.id,encodedId);
 assert.equal(JSON.parse(raw).pages["page-1"].nodes.photo.props.assetId,asset.id);
 f.db.prepare("INSERT INTO pages(id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
  .run("page-1","site-default",null,1,raw,"{}","Encoded media","encoded");
 const usage=await f.call("GET","editor",null,{usage:asset.id});
 assert.equal(usage.status,200);
 const data=(await usage.json()).data;
 assert.equal(data.complete,true);
 assert.ok(data.references?.some(ref=>ref.source==="published"),"escaped asset ID must reach structured usage analysis");
 const live=await publishedMediaRoute(new Request("https://example.test/media/"+asset.id),f.env,"site-default",asset.id);
 assert.equal(live.status,200,"visible published escaped asset reference grants delivery");
 assert.deepEqual(new Uint8Array(await live.arrayBuffer()),png);
 const archive=()=>f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id});
 assert.equal((await archive()).status,409,"escaped published reference cannot be archived");
 f.db.prepare("UPDATE pages SET is_published=0,published_content_json=NULL,content_json=? WHERE id='page-1'").run(raw);
 assert.equal((await archive()).status,409,"escaped draft reference cannot be archived");
 f.db.exec("UPDATE pages SET content_json='{}' WHERE id='page-1'");
 f.db.prepare("INSERT INTO editor_revisions(id,page_id,version,document_json) VALUES(?,?,?,?)").run("unicode-rev","page-1",1,raw);
 assert.equal((await archive()).status,409,"escaped revision reference cannot be archived");
 assert.equal(f.db.prepare("SELECT archived_at FROM media WHERE id=?").get(asset.id).archived_at,null);
 f.db.exec("DELETE FROM editor_revisions WHERE id='unicode-rev'");
 f.db.prepare("UPDATE pages SET content_json=? WHERE id='page-1'").run("{\"label\":\"\\u0062\"}");
 assert.equal((await archive()).status,200,"irrelevant Unicode escapes do not block safe archive");
});

test("malformed Unicode-escaped page and revision media references keep usage incomplete and block archival",async t=>{
 const f=await fixture(t);
 const hiddenMalformedReference=asset=>{
  // Escape two ASCII UUID characters and truncate the surrounding JSON. The
  // decoded target is unknowable, so every same-site asset must remain
  // protected until the malformed document is repaired.
  const hiddenPrefix=Array.from(asset.id.slice(0,2),character=>"\\u"+character.charCodeAt(0).toString(16).padStart(4,"0")).join("");
  const malformed='{"assetId":"'+hiddenPrefix+asset.id.slice(2)+',';
  assert.equal(malformed.includes(asset.id),false,"the malformed JSON does not expose the raw UUID to SQL substring matching");
  assert.throws(()=>JSON.parse(malformed),"the escaped reference fixture must be invalid JSON");
  return malformed;
 };
 const cases=[
  {source:"draft",pageId:"escaped-draft",page:{content_json:null,published_content_json:"{}",is_published:0}},
  {source:"published",pageId:"escaped-published",page:{content_json:"{}",published_content_json:null,is_published:1}},
  {source:"revision",pageId:"escaped-revision",page:{content_json:"{}",published_content_json:"{}",is_published:0}}
 ];
 for(const [index,entry] of cases.entries()){
  const upload=await f.call("POST","editor",Uint8Array.from([...png,index+1]),{name:`malformed-${entry.source}.png`});
  assert.equal(upload.status,201);
  const asset=(await upload.json()).data;
  const malformed=hiddenMalformedReference(asset);
  const content=entry.source==="draft"?malformed:entry.page.content_json;
  const published=entry.source==="published"?malformed:entry.page.published_content_json;
  f.db.prepare("INSERT INTO pages(id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
   .run(entry.pageId,"site-default",null,entry.page.is_published,published,content,entry.pageId,entry.pageId);
  if(entry.source==="revision"){
   f.db.prepare("INSERT INTO editor_revisions(id,page_id,version,document_json) VALUES(?,?,?,?)")
    .run("escaped-revision-1",entry.pageId,1,malformed);
  }
  const usage=await f.call("GET","editor",null,{usage:asset.id});
  assert.equal(usage.status,200,`${entry.source}: usage inspection remains available`);
  const report=(await usage.json()).data;
  assert.equal(report.complete,false,`${entry.source}: the unknown target of malformed escaped JSON keeps the usage index incomplete`);
  assert.deepEqual(report.references,[],`${entry.source}: malformed data is not misreported as a verified relationship`);
  if(entry.source==="published")assert.equal(
   (await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}`),f.env,"site-default",asset.id)).status,
   404,"an invalid published snapshot never grants public media delivery");
  const archive=await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id});
  assert.equal(archive.status,409,`${entry.source}: an unknown malformed reference must block archival`);
  assert.equal((await archive.json()).error.code,"MEDIA_USAGE_INCOMPLETE");
  assert.equal(f.db.prepare("SELECT archived_at FROM media WHERE id=?").get(asset.id).archived_at,null,
   `${entry.source}: the media metadata remains unchanged`);
 }
});

test("schedule cover image is reported as site-scoped media usage and protects it from archival",async t=>{
  const f=await fixture(t);
  const response=await f.call("POST","editor",png,{name:"calendar-cover.png"});
  assert.equal(response.status,201);
  const asset=(await response.json()).data;
  const eventId="3f7a0000-0000-4000-8000-000000000001";
  f.db.prepare("INSERT INTO schedule_items(id,site_id,title) VALUES (?,?,?)")
    .run(eventId,"site-default","Valós időpont borítóképe");
  f.db.prepare("INSERT INTO site_settings(key,value_json) VALUES (?,?)")
    .run("schedule-artwork:site-default:"+eventId,JSON.stringify({assetId:asset.id}));
  const report=await f.call("GET","editor",null,{usage:asset.id});
  assert.equal(report.status,200);
  const usage=(await report.json()).data;
  assert.equal(usage.complete,true);
  assert.deepEqual(usage.references.map(ref=>({pageId:ref.pageId,path:ref.path,source:ref.source})),
    [{pageId:"schedule:"+eventId,path:"schedule_items.artwork",source:"published"}]);
  const other=await f.call("GET","editor",null,{usage:asset.id,site:"other"});
  assert.equal(other.status,403,"other tenant cannot inspect this site's media");
});

test("gallery responsive variants stay in the site media usage index and block archival",async t=>{
  const f=await fixture(t);
  const upload=await f.call("POST","editor",png,{name:"responsive-gallery.png"});
  assert.equal(upload.status,201);
  const asset=(await upload.json()).data;
  const candidateUpload=await f.call("POST","editor",Uint8Array.from([...png,1]),{name:"responsive-gallery-candidate.png"});
  assert.equal(candidateUpload.status,201);
  const candidate=(await candidateUpload.json()).data;
  const document={pages:{"responsive-gallery-page":{id:"responsive-gallery-page",rootId:"root",nodes:{
    root:{id:"root",type:"root",children:["gallery","carousel"]},
    gallery:{id:"gallery",type:"gallery",metadata:{contentVersion:1},props:{items:[{assetId:asset.id,tabletAssetId:asset.id,mobileAssetId:asset.id,responsiveAssets:[{assetId:candidate.id,width:640}],sizes:"100vw",alt:"Reszponzív kép"}]}},
    carousel:{id:"carousel",type:"carousel",metadata:{contentVersion:1},props:{items:[{assetId:asset.id,tabletAssetId:asset.id,mobileAssetId:asset.id,responsiveAssets:[{assetId:candidate.id,width:640}],sizes:"100vw",alt:"Reszponzív dia"}]}}
  }}}};
  const snapshot=JSON.stringify(document);
  f.db.prepare("INSERT INTO pages(id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)")
    .run("responsive-gallery-page","site-default",null,1,snapshot,snapshot,"Reszponzív galéria","responsive-gallery");
  const response=await f.call("GET","editor",null,{usage:asset.id});
  assert.equal(response.status,200);
  const usage=(await response.json()).data;
  assert.equal(usage.complete,true);
  assert.ok(usage.references.some(ref=>ref.path==="props.items[0].tabletAssetId"),"tablet source is indexed at its exact item path");
  assert.ok(usage.references.some(ref=>ref.path==="props.items[0].mobileAssetId"),"mobile source is indexed at its exact item path");
  assert.ok(usage.references.some(ref=>ref.nodeId==="carousel"&&ref.path==="props.items[0].tabletAssetId"),"carousel tablet source is indexed at its exact item path");
  assert.ok(usage.references.some(ref=>ref.nodeId==="carousel"&&ref.path==="props.items[0].mobileAssetId"),"carousel mobile source is indexed at its exact item path");
  const candidateUsage=await f.call("GET","editor",null,{usage:candidate.id});
  assert.equal(candidateUsage.status,200);
  const candidateReferences=(await candidateUsage.json()).data.references;
  assert.ok(candidateReferences.some(ref=>ref.nodeId==="gallery"&&ref.path==="props.items[0].responsiveAssets[0].assetId"),"gallery candidate is indexed at its nested asset path");
  assert.ok(candidateReferences.some(ref=>ref.nodeId==="carousel"&&ref.path==="props.items[0].responsiveAssets[0].assetId"),"carousel candidate is indexed at its nested asset path");
  assert.equal((await publishedMediaRoute(new Request(`https://example.test/media/${candidate.id}`),f.env,"site-default",candidate.id)).status,200,"each rendered candidate is available after separate publication");
  assert.equal((await publishedMediaRoute(new Request(`https://example.test/media/${candidate.id}`),f.env,"other",candidate.id)).status,404,"a candidate cannot cross its owning site boundary");
  assert.equal((await f.call("PATCH","editor",{archived:true},{id:candidate.id})).status,409,"published nested candidates prevent archival");
  assert.equal((await f.call("PATCH","editor",{archived:true},{id:asset.id})).status,409,"responsive-only consumers prevent archiving their media");
});


test("schedule cover JSON representations stay identical in usage index, public media and archive checks",async t=>{
  const f=await fixture(t);
  const upload=await f.call("POST","editor",png,{name:"schedule-json-equivalent.png"});
  assert.equal(upload.status,201);
  const asset=(await upload.json()).data;
  const eventId="3f7a0000-0000-4000-8000-000000000014",key="schedule-artwork:site-default:"+eventId;
  f.db.prepare("INSERT INTO schedule_items(id,site_id,title) VALUES (?,?,?)").run(eventId,"site-default","Adásborító");
  const save=f.db.prepare("INSERT INTO site_settings(key,value_json) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json");
  const unicodeId=String.fromCharCode(92)+"u"+asset.id.charCodeAt(0).toString(16).padStart(4,"0")+asset.id.slice(1);
  const variants=[
    JSON.stringify({assetId:asset.id}),
    JSON.stringify({assetId:asset.id.toUpperCase()}),
    '{  "assetId" : "'+asset.id+'" }',
    '{"assetId":"'+unicodeId+'"}'
  ];
  for(const value of variants){
    save.run(key,value);
    const report=await f.call("GET","editor",null,{usage:asset.id});
    assert.equal(report.status,200);
    const usage=(await report.json()).data;
    assert.equal(usage.complete,true);
    assert.deepEqual(usage.references.map(ref=>ref.path),["schedule_items.artwork"],
      "all semantically identical sidecars must report the same live usage");
    const publicResponse=await publishedMediaRoute(new Request("https://example.test/media/"+asset.id),f.env,"site-default",asset.id);
    assert.equal(publicResponse.status,200,"equivalent valid schedule artwork must have public access");
    assert.deepEqual(new Uint8Array(await publicResponse.arrayBuffer()),png,"the permitted object remains byte-identical");
    assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id})).status,409,
      "a referenced image may never be archived regardless of JSON serialization");
  }
  save.run(key,'{"assetId":');
  assert.equal((await (await f.call("GET","editor",null,{usage:asset.id})).json()).data.references.length,0);
  assert.equal((await publishedMediaRoute(new Request("https://example.test/media/"+asset.id),f.env,"site-default",asset.id)).status,404,
    "a malformed schedule sidecar grants no public access");
});

test("malformed schedule sidecars with escaped or unknowable media IDs fail closed for usage and archive",async t=>{
  const f=await fixture(t);
  const upload=await f.call("POST","editor",png,{name:"malformed-schedule-reference.png"});
  assert.equal(upload.status,201);
  const asset=(await upload.json()).data;
  const eventId="3f7a0000-0000-4000-8000-000000000015";
  const key="schedule-artwork:site-default:"+eventId;
  f.db.prepare("INSERT INTO schedule_items(id,site_id,title) VALUES (?,?,?)")
    .run(eventId,"site-default","Sérült borítóhivatkozás");
  // Escape one UUID nibble and truncate the JSON. The raw asset ID no longer
  // appears in the invalid value, so a substring-only check falsely called the
  // usage report complete and allowed archival. Invalid JSON cannot be decoded
  // safely; the entire same-site media inventory must be retained until repair.
  const hiddenPrefix=Array.from(asset.id.slice(0,2),character=>"\\u"+character.charCodeAt(0).toString(16).padStart(4,"0")).join("");
  const malformedValue='{"assetId":"'+hiddenPrefix+asset.id.slice(2)+',';
  assert.equal(malformedValue.includes(asset.id),false,"the exact raw ID is hidden by JSON Unicode escapes");
  assert.equal(Number(f.db.prepare("SELECT instr(lower(?),lower(?))>0 AS matched").get(malformedValue,asset.id).matched),0,
    "the former raw-substring fail-closed guard cannot recognize this escaped UUID");
  f.db.prepare("INSERT INTO site_settings(key,value_json) VALUES (?,?)")
    .run(key,malformedValue);

  const report=await f.call("GET","editor",null,{usage:asset.id});
  assert.equal(report.status,200);
  const usage=(await report.json()).data;
  assert.equal(usage.complete,false,"invalid schedule JSON makes the same-site usage index incomplete even when the UUID is escaped");
  assert.deepEqual(usage.references,[],"malformed data must not be presented as a verified exact relationship");
  assert.equal((await publishedMediaRoute(new Request("https://example.test/media/"+asset.id),f.env,"site-default",asset.id)).status,404,
    "malformed sidecar data never grants public delivery");
  assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id})).status,409,
    "an escaped malformed reference blocks archival");
  assert.equal(f.db.prepare("SELECT archived_at FROM media WHERE id=?").get(asset.id).archived_at,null);
  assert.equal(f.files.size,1,"the safety guard is read-only and retains the R2 object");

  const unrelatedUpload=await f.call("POST","editor",Uint8Array.from([...png,1]),{name:"unrelated-to-corrupt-sidecar.png"});
  assert.equal(unrelatedUpload.status,201);
  const unrelated=(await unrelatedUpload.json()).data;
  const unrelatedUsage=(await (await f.call("GET","editor",null,{usage:unrelated.id})).json()).data;
  assert.equal(unrelatedUsage.complete,false,"the corrupted link's target cannot be established, so same-site usage stays incomplete");
  assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:unrelated.id})).status,409,
    "unknown corrupt artwork associations conservatively block same-site archival");
  assert.equal(f.db.prepare("SELECT archived_at FROM media WHERE id=?").get(unrelated.id).archived_at,null);

  // Also prove the atomic SQL predicate catches a malformed link introduced
  // after the usage scan, as can happen under concurrent editor requests.
  f.db.prepare("DELETE FROM site_settings WHERE key=?").run(key);
  const baseDb=f.env.DB;
  let injected=false;
  f.env.DB={...baseDb,prepare(sql){
    const statement=baseDb.prepare(sql);
    return {
      bind(...values){statement.bind(...values);return this;},
      async first(){return statement.first();},
      async all(){
        const result=await statement.all();
        if(!injected&&sql.includes("NOT json_valid(artwork.value_json)")){
          injected=true;
          f.db.prepare("INSERT INTO site_settings(key,value_json) VALUES (?,?)")
            .run(key,'{"assetId":"'+asset.id+'",');
        }
        return result;
      },
      async run(){return statement.run();}
    };
  }};
  const raced=await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id});
  assert.equal(injected,true,"the malformed sidecar was added after the advisory usage read");
  assert.equal(raced.status,409,"the atomic archive predicate rejects a raced malformed reference");
  assert.equal((await raced.json()).error.code,"MEDIA_ASSET_IN_USE");
  assert.equal(f.db.prepare("SELECT archived_at FROM media WHERE id=?").get(asset.id).archived_at,null);
  assert.equal(f.files.size,2,"the raced link keeps both binaries unchanged");
});

test("retention endpoint rejects malformed Schedule artwork inserted after preflight",async t=>{
  const f=await fixture(t);
  const upload=await f.call("POST","editor",png,{name:"retention-raced-schedule.png"});
  assert.equal(upload.status,201);
  const asset=(await upload.json()).data;
  const eventId="3f7a0000-0000-4000-8000-000000000016";
  const key="schedule-artwork:site-default:"+eventId;
  f.db.prepare("INSERT INTO schedule_items(id,site_id,title) VALUES (?,?,?)")
    .run(eventId,"site-default","Verseny borítója");
  assert.equal((await f.call("PATCH","editor",JSON.stringify({archived:true}),{id:asset.id})).status,200);

  const hiddenPrefix=Array.from(asset.id.slice(0,2),character=>"\\u"+character.charCodeAt(0).toString(16).padStart(4,"0")).join("");
  const malformedValue='{"assetId":"'+hiddenPrefix+asset.id.slice(2)+',';
  assert.equal(malformedValue.includes(asset.id),false,"the malformed Unicode-escaped ID bypasses a raw substring guard");
  const filesBefore=new Map([...f.files].map(([fileKey,bytes])=>[fileKey,Uint8Array.from(bytes)]));
  let injected=false,deleteCalls=0;
  const baseDb=f.env.DB;
  const originalDelete=f.env.MEDIA.delete.bind(f.env.MEDIA);
  f.env.MEDIA.delete=async objectKey=>{deleteCalls++;return originalDelete(objectKey);};
  f.env.DB={...baseDb,prepare(sql){
    const statement=baseDb.prepare(sql);
    return {
      bind(...values){statement.bind(...values);return this;},
      async first(){
        const result=await statement.first();
        if(!injected&&sql.includes("FROM media_retention_requests WHERE asset_id=?")){
          injected=true;
          f.db.prepare("INSERT INTO site_settings(key,value_json) VALUES (?,?)").run(key,malformedValue);
        }
        return result;
      },
      async all(){return statement.all();},
      async run(){return statement.run();}
    };
  }};

  const response=await f.call("POST","editor",null,{id:asset.id,retentionRequest:true});
  assert.equal(injected,true,"the invalid Schedule sidecar was introduced after usage preflight");
  assert.equal(response.status,409);
  assert.equal((await response.json()).error.code,"RETENTION_PRECONDITION_CHANGED");
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM media_retention_requests").get().n,0,
    "the API route must not persist a request after the atomic malformed-sidecar guard rejects it");
  assert.notEqual(f.db.prepare("SELECT archived_at FROM media WHERE id=?").get(asset.id).archived_at,null,
    "the rejected retention request leaves the existing archive metadata intact");
  assert.equal(deleteCalls,0,"the retention route never deletes the R2 object");
  assert.deepEqual([...f.files].map(([fileKey,bytes])=>[fileKey,[...bytes]]),
    [...filesBefore].map(([fileKey,bytes])=>[fileKey,[...bytes]]),"all stored R2 bytes remain unchanged");
});

test("creator widgets expose only rendered, reachable published site-owned image paths",async t=>{
  const f=await fixture(t);
  const image={id:mediaId(890001),key:"widget.png",mime:"image/png",bytes:png};
  const video={id:mediaId(890002),key:"widget.webm",mime:"video/webm",bytes:webm};
  const other={id:mediaId(890003),key:"other.png",mime:"image/png",bytes:png};
  for(const [asset,site] of [[image,"site-default"],[video,"site-default"],[other,"other"]]){
    f.db.prepare("INSERT INTO media(id,object_key,original_name,mime_type,size_bytes,alt_text,site_id) VALUES(?,?,?,?,?,?,?)").run(asset.id,asset.key,asset.key,asset.mime,asset.bytes.length,"",site);
    f.files.set(asset.key,asset.bytes);
  }
  const docFor=(node,{reachable=true}={})=>({type:"sanci-page-document",schemaVersion:1,activePageId:"widget-page",pages:{"widget-page":{rootId:"root",nodes:{root:{id:"root",type:"root",children:reachable?[node.id]:[]},[node.id]:node}}}});
  const persist=(document,published=true)=>f.db.prepare("INSERT OR REPLACE INTO pages(id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)").run("widget-page","site-default",null,+published,published?JSON.stringify(document):"{}",JSON.stringify(document),"Widget page","widget-page");
  const item=(id=image.id)=>({title:"Kép a kártyán",imageAssetId:id,alt:"Saját kép",description:"Leírás",href:"/p/test"});
  const widget=(type,id=image.id)=>({id:"widget",type,metadata:{contentVersion:1},props:["gamelist","sponsor"].includes(type)?{items:[item(id)]}:item(id),children:[]});
  const media=(asset,site="site-default")=>publishedMediaRoute(new Request("https://example.test/media/"+asset.id),f.env,site,asset.id);
  const deny=async(asset,label,site)=>{
    const before={...f.mediaReads};
    assert.equal((await media(asset,site)).status,404,label);
    assert.deepEqual(f.mediaReads,before,label+" is denied before any R2 reads");
  };
  for(const type of ["gamecard","about","gamelist","sponsor"]){
    const node=widget(type),document=docFor(node);
    assert.equal(await validatePublicationAssets(f.env.DB,"site-default",document),null,type+" publication accepts site-owned images");
    persist(document,false);await deny(image,type+" draft alone");
    persist(document);const response=await media(image);
    assert.equal(response.status,200,type+" authorized image");
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()),png);
    await deny(image,type+" cross-site request","other");
    persist(docFor({...node,visibility:false}));await deny(image,type+" hidden image");
    persist(docFor(node,{reachable:false}));await deny(image,type+" detached image");
    persist(docFor({...node,metadata:{}}));await deny(image,type+" unmarked legacy node");
    persist(docFor({...node,type:"text"}));await deny(image,type+" unsupported renderer");
    persist(docFor({...node,props:{unused:{imageAssetId:image.id}}}));await deny(image,type+" unrelated props path");
    const row=item();
    for(const field of ["title","alt"]){
      const bad={...row,[field]:" "};
      persist(docFor({...node,props:["gamelist","sponsor"].includes(type)?{items:[bad]}:bad}));await deny(image,type+" absent "+field);
    }
    if(["gamelist","sponsor"].includes(type)){
      persist(docFor({...node,props:{items:[...Array.from({length:39},()=>({title:"Másik"})),row]}}));assert.equal((await media(image)).status,200,type+" rendered item at index 39");
      persist(docFor({...node,props:{items:[...Array.from({length:40},()=>({title:"Másik"})),row]}}));await deny(image,type+" unrendered item at index 40");
      persist(docFor({...node,props:{imageAssetId:image.id,title:"Kép",alt:"Kép"}}));await deny(image,type+" top-level unused image");
      persist(docFor({...node,props:{items:{0:row}}}));await deny(image,type+" malformed repeater object");
    }
    const wrongMime=docFor(widget(type,video.id));
    assert.equal(await validatePublicationAssets(f.env.DB,"site-default",wrongMime),"MEDIA_NOT_FOUND",type+" image role rejects video");
    persist(wrongMime);await deny(video,type+" incompatible stored MIME");
    const crossSite=docFor(widget(type,other.id));
    assert.equal(await validatePublicationAssets(f.env.DB,"site-default",crossSite),"MEDIA_NOT_FOUND",type+" rejects foreign tenant image");
    persist(crossSite);await deny(other,type+" incompatible tenant");
  }
});

// The metadata-only library index is deliberately a conservative candidate
// report and matches the atomic archive/retention guards, not a public grant.
test("Media usage protects site-scoped templates/components/history without disclosing other users' private metadata",async t=>{
 const f=await fixture(t);
 const asset=(await (await f.call("POST","editor",png,{name:"library-use.png"})).json()).data;
 const direct=JSON.stringify({document:{props:{assetId:asset.id.toUpperCase()}}});
 const escaped='{"clipboard":{"props":{"source":"/media/\\u00'+asset.id.charCodeAt(0).toString(16).padStart(2,'0')+asset.id.slice(1)+'"}}}';
 // A separate local editor in the same site, and that actor's other tenant.
 f.db.exec("UPDATE site_memberships SET role='editor' WHERE user_id='viewer'; INSERT INTO site_memberships VALUES('other','viewer','editor','active')");
 const ins=f.db.prepare("INSERT INTO editor_templates VALUES(?,?,?,?,?,?,?,?)");
 ins.run("self","site-default","editor","user","Own image template",1,null,direct);
 ins.run("shared","site-default","viewer","site","Shared image template",2,"2026-12-01",direct);
 ins.run("hidden-a","site-default","viewer","user","Secret template ALPHA",3,null,direct);
 ins.run("hidden-b","site-default","viewer","user","Secret template BETA",4,"2026-12-01",direct);
 ins.run("foreign","other","viewer","site","Foreign template",1,null,direct);
 f.db.prepare("INSERT INTO editor_components VALUES(?,?,?,?,?,?)").run("component","site-default","Master image",4,null,direct);
 f.db.prepare("INSERT INTO editor_components VALUES(?,?,?,?,?,?)").run("foreign-component","other","Foreign master",1,null,direct);
 f.db.prepare("INSERT INTO editor_component_revisions VALUES(?,?,?,?,?,?)").run("site-default","component","Old image",2,"2026-11-01",escaped);
 f.db.prepare("INSERT INTO editor_component_revisions VALUES(?,?,?,?,?,?)").run("other","foreign-component","Foreign old image",1,null,direct);
 const report=await f.call("GET","editor",null,{usage:asset.id.toUpperCase()});
 assert.equal(report.status,200);assert.equal(report.headers.get("Cache-Control"),"no-store");
 const body=(await report.json()).data;
 assert.equal(body.complete,true);
 assert.deepEqual(body.references.map(x=>x.source),["protected-library","template","template","component","component-revision"]);
 assert.deepEqual(body.references[0],{source:"protected-library",candidate:true});
 assert.ok(body.references.some(x=>x.libraryName==="Shared image template"&&x.archived&&x.version===2));
 assert.ok(body.references.some(x=>x.libraryName==="Old image"&&x.version===2&&x.candidate));
 assert.doesNotMatch(JSON.stringify(body),/Secret|hidden-a|hidden-b|Foreign|owner_user_id|clipboard/);
 const own=(await (await f.call("GET","viewer",null,{usage:asset.id})).json()).data;
 assert.ok(own.references.some(x=>x.libraryName==="Secret template ALPHA"));
 assert.ok(!own.references.some(x=>x.libraryName==="Own image template"));
 assert.equal((await f.call("GET","viewer",null,{usage:asset.id,site:"other"})).status,404);
 assert.equal((await f.call("GET","editor",null,{rawQuery:'usage='+asset.id+'&usage='+asset.id})).status,404);
 // Only hidden rows (the opaque marker) still prohibit archive.
 f.db.exec("DELETE FROM editor_templates WHERE id IN ('self','shared'); DELETE FROM editor_components WHERE site_id='site-default'; DELETE FROM editor_component_revisions WHERE site_id='site-default';");
 const hidden=(await (await f.call("GET","editor",null,{usage:asset.id})).json()).data;
 assert.deepEqual(hidden.references,[{source:"protected-library",candidate:true}]);
 assert.equal((await f.call("PATCH","editor",{archived:true},{id:asset.id})).status,409);
 assert.equal(f.db.prepare("SELECT archived_at FROM media WHERE id=?").get(asset.id).archived_at,null);
 const preflight=(await (await f.call("GET","editor",null,{id:asset.id,deletePreflight:true})).json()).data;
 assert.equal(preflight.eligibleForRetention,false);assert.equal(preflight.permanentDeletionAuthorized,false);
 f.db.exec("DELETE FROM editor_templates WHERE site_id='site-default'");
 assert.equal((await f.call("PATCH","editor",{archived:true},{id:asset.id})).status,200,"other-site library matches do not block the site's own asset");
});

test("Media library index is bounded and fail-closed for malformed/unavailable stores and revoked sessions",async t=>{
 const f=await fixture(t);
 const asset=(await (await f.call("POST","editor",png,{name:"bounded-library.png"})).json()).data;
 const ins=f.db.prepare("INSERT INTO editor_templates VALUES(?,?,?,?,?,?,?,?)");
 for(let i=0;i<101;i++)ins.run('tpl'+i,'site-default','editor','user','Template '+i,1,null,JSON.stringify({assetId:asset.id}));
 let usage=(await (await f.call("GET","editor",null,{usage:asset.id})).json()).data;
 assert.equal(usage.complete,false);assert.equal(usage.references.length,100);
 f.db.exec("DELETE FROM editor_templates");
 f.db.prepare("INSERT INTO editor_components VALUES(?,?,?,?,?,?)").run('legacy','site-default','Unknown legacy',1,null,'{invalid');
 usage=(await (await f.call("GET","editor",null,{usage:asset.id})).json()).data;
 assert.equal(usage.complete,false);assert.equal((await f.call("PATCH","editor",{archived:true},{id:asset.id})).status,409);
 f.db.exec("DELETE FROM editor_components; DROP TABLE editor_component_revisions");
 usage=(await (await f.call("GET","editor",null,{usage:asset.id})).json()).data;
 assert.equal(usage.complete,false);assert.equal((await f.call("PATCH","editor",{archived:true},{id:asset.id})).status,409);
 // Revocation occurs after the initial grant, before the final metadata read.
 f.setBeforeRead(sql=>{if(sql.includes('FROM editor_templates t')){f.db.exec("DELETE FROM sessions WHERE user_id='editor'");f.setBeforeRead(null);}});
 const revoked=await f.call("GET","editor",null,{usage:asset.id});
 assert.equal(revoked.status,401);assert.equal((await revoked.json()).data,undefined);
});

test("Atomic archive and retention SQL block a late same-site library dependency and exact-session revocation",async t=>{
 const f=await fixture(t);
 const asset=(await (await f.call("POST","editor",png,{name:"library-race.png"})).json()).data;
 f.setBeforeRun(sql=>{assert.match(sql,/UPDATE media SET archived_at/);f.db.prepare("INSERT INTO editor_templates VALUES(?,?,?,?,?,?,?,?)").run('late','site-default','viewer','user','Late private',1,null,JSON.stringify({assetId:asset.id}));});
 const archive=await f.call("PATCH","editor",{archived:true},{id:asset.id});
 assert.equal(archive.status,409);assert.equal(f.db.prepare("SELECT archived_at FROM media WHERE id=?").get(asset.id).archived_at,null);
 f.db.exec("DELETE FROM editor_templates; UPDATE media SET archived_at=CURRENT_TIMESTAMP");
 f.setBeforeRun(sql=>{assert.match(sql,/INSERT INTO media_retention_requests/);f.db.prepare("INSERT INTO editor_component_revisions VALUES(?,?,?,?,?,?)").run('site-default','late','Late historical',1,null,JSON.stringify({assetId:asset.id}));});
 const retention=await f.call("POST","editor",null,{id:asset.id,retentionRequest:true});
 assert.equal(retention.status,409);assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media_retention_requests").get().n,0);
 f.db.exec("DELETE FROM editor_component_revisions; UPDATE media SET archived_at=NULL");
 f.setBeforeRun(()=>f.db.exec("DELETE FROM sessions WHERE user_id='editor'"));
 const revoked=await f.call("PATCH","editor",{archived:true},{id:asset.id});
 assert.equal(revoked.status,401);assert.equal(f.db.prepare("SELECT archived_at FROM media WHERE id=?").get(asset.id).archived_at,null);
});

test('private Lottie media registration canonicalizes only bounded vector data and denies unreferenced public delivery',async t=>{
 const {originalVectorFixture}=await import('./helpers/lottie-vector-fixture.mjs');
 const f=await fixture(t),value=originalVectorFixture(),bytes=new TextEncoder().encode(JSON.stringify(value,null,2));
 const created=await f.call("POST","editor",bytes,{name:"own-vector.json",contentType:"application/json"});assert.equal(created.status,201,await created.clone().text());
 const asset=(await created.json()).data;assert.equal(asset.mimeType,"application/json");
 const saved=await f.call("GET","editor",null,{id:asset.id});assert.equal(saved.status,200);assert.equal(saved.headers.get("Content-Type"),"application/json");assert.match(saved.headers.get("Content-Security-Policy"),/script-src 'none'/);assert.deepEqual(await saved.json(),value);
 const duplicate=await f.call("POST","editor",new TextEncoder().encode(JSON.stringify(value)),{name:"same-vector.json",contentType:"application/json"});assert.equal(duplicate.status,200);assert.equal((await duplicate.json()).data.id,asset.id);
 const notPublic=await publishedMediaRoute(new Request("https://example.test/media/"+asset.id),f.env,"site-default",asset.id);assert.equal(notPublic.status,404);
 for(const malicious of [{...value,assets:[{p:"https://evil.invalid"}]}, {...value,layers:[{...value.layers[0],ty:2}]}, {arbitrary:"JSON"}]){
  assert.equal((await f.call("POST","editor",new TextEncoder().encode(JSON.stringify(malicious)),{name:"unsafe.json",contentType:"application/json"})).status,415);
 }
 assert.equal(f.files.size,1);assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media").get().n,1);
});

test('dotLottie import stores only canonical bounded vector JSON, deduplicates, and denies malformed archives before writes',async t=>{
 const {originalVectorFixture}=await import('./helpers/lottie-vector-fixture.mjs');
 const {dotLottieFixture,manifestFixture,zipFixture}=await import('./helpers/dotlottie-vector-fixture.mjs');
 const f=await fixture(t),value=originalVectorFixture(),archive=dotLottieFixture();
 const created=await f.call("POST","editor",archive,{name:"own-vector.lottie",contentType:"application/zip+dotlottie"});assert.equal(created.status,201,await created.clone().text());
 const asset=(await created.json()).data;assert.equal(asset.mimeType,"application/json");
 const saved=await f.call("GET","editor",null,{id:asset.id});assert.equal(saved.status,200);assert.equal(saved.headers.get("Content-Type"),"application/json");assert.deepEqual(await saved.json(),value);
 for(const [data,name,contentType] of [[new TextEncoder().encode(JSON.stringify(value)),"same.json","application/json"],[archive,"same.lottie","application/zip"],[archive,"same.lottie","application/octet-stream"]]){
  const duplicate=await f.call("POST","editor",data,{name,contentType});assert.equal(duplicate.status,200,await duplicate.clone().text());assert.equal((await duplicate.json()).data.id,asset.id);
 }
 for(const [data,name,contentType] of [[archive,"not-lottie.zip","application/zip"],[archive,"bad.lottie","image/png"],[new TextEncoder().encode(JSON.stringify(value)),"fake.lottie","application/json"],[dotLottieFixture({...manifestFixture(),themes:[{id:"x"}]}),"bad.lottie","application/zip+dotlottie"],[dotLottieFixture(manifestFixture(),{...value,assets:[{p:"https://example.invalid/x"}]}),"bad.lottie","application/zip+dotlottie"],[zipFixture([["manifest.json",manifestFixture()],["a/../vector.json",value]]),"bad.lottie","application/zip+dotlottie"]]){
  assert.equal((await f.call("POST","editor",data,{name,contentType})).status,415,name);
 }
 assert.equal(f.files.size,1);assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM media").get().n,1);
 assert.equal((await publishedMediaRoute(new Request("https://example.test/media/"+asset.id),f.env,"site-default",asset.id)).status,404);
 assert.equal((await publishedMediaRoute(new Request("https://example.test/media/"+asset.id),f.env,"other",asset.id)).status,404);
 const before=mediaRow(f,asset.id);f.files.delete(before.object_key);
 const wrong=dotLottieFixture(manifestFixture(),{...value,nm:"Different"});assert.equal((await repairCall(f,asset.id,wrong,{contentType:"application/zip+dotlottie"})).status,409);assert.equal(f.files.size,0);
 const repaired=await repairCall(f,asset.id,archive,{contentType:"application/zip+dotlottie"});assert.equal(repaired.status,200,await repaired.clone().text());assert.equal((await repaired.json()).data.repaired,true);assert.equal(f.files.size,1);
 const after=mediaRow(f,asset.id);assert.deepEqual({...after,object_key:before.object_key},{...before});
});

test('Lottie delivery and publication require the exact owned reachable authored role',async t=>{
 const {originalVectorFixture}=await import('./helpers/lottie-vector-fixture.mjs');
 const f=await fixture(t),value=originalVectorFixture();
 const created=await f.call("POST","editor",new TextEncoder().encode(JSON.stringify(value)),{name:"own-vector.json",contentType:"application/json"});assert.equal(created.status,201);
 const asset=(await created.json()).data;
 const node={id:"vector",type:"lottie",metadata:{contentVersion:1},props:{assetId:asset.id,ariaLabel:"Saját animáció",playMode:"manual"},children:[]};
 const docFor=(n,{reachable=true}={})=>({type:"sanci-page-document",schemaVersion:1,activePageId:"vector-page",pages:{"vector-page":{rootId:"root",nodes:{root:{id:"root",type:"root",children:reachable?[n.id]:[]},[n.id]:n}}}});
 const persist=(doc,published=true)=>f.db.prepare("INSERT OR REPLACE INTO pages(id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)").run("vector-page","site-default",null,+published,published?JSON.stringify(doc):null,JSON.stringify(doc),"Vector page","vector-page");
 const media=(site="site-default")=>publishedMediaRoute(new Request("https://example.test/media/"+asset.id),f.env,site,asset.id);
 const deny=async(label,site)=>{const before={...f.mediaReads};assert.equal((await media(site)).status,404,label);assert.deepEqual(f.mediaReads,before)};
 const valid=docFor(node);
 assert.equal(await validatePublicationAssets(f.env.DB,"site-default",valid),null);
 assert.equal(await validatePublicationAssets(f.env.DB,"other",valid),"MEDIA_NOT_FOUND");
 persist(valid,false);await deny("draft");
 for(const bad of [{...node,type:"image"},{...node,type:"custom"},{...node,metadata:{}},{...node,props:{...node.props,playMode:"loop"}},{...node,props:{...node.props,assetId:"",nested:{assetId:asset.id}}}]){
  const doc=docFor(bad);assert.equal(await validatePublicationAssets(f.env.DB,"site-default",doc),"MEDIA_NOT_FOUND");persist(doc);await deny("wrong role");
 }
 persist(docFor(node,{reachable:false}));await deny("detached");
 persist(docFor({...node,visibility:{desktop:false,tablet:false,mobile:false}}));await deny("hidden on all devices");
 persist(valid);await deny("cross tenant","other");
 const ok=await media();assert.equal(ok.status,200);assert.equal(ok.headers.get("Content-Type"),"application/json");assert.match(ok.headers.get("Content-Security-Policy"),/script-src 'none'/);assert.deepEqual(await ok.json(),value);
 const blocked=await f.call("PATCH","editor",{archived:true},{id:asset.id});assert.equal(blocked.status,409);
});

test('Rive media admission, tenant ownership, publication role, and private draft scope are exact',async t=>{
 const f=await fixture(t),bytes=new Uint8Array(readFileSync(new URL('./fixtures/rive/runtime-nested-inputs.riv',import.meta.url)));
 const created=await f.call('POST','editor',bytes,{name:'state-machine.riv',contentType:'application/octet-stream'});
 assert.equal(created.status,201,await created.clone().text());const asset=(await created.json()).data;
 assert.equal(asset.mimeType,'application/octet-stream');assert.equal(asset.sizeBytes,bytes.byteLength);
 const privateRead=await f.call('GET','editor',null,{id:asset.id});assert.equal(privateRead.status,200);assert.equal(privateRead.headers.get('Content-Type'),'application/octet-stream');assert.match(privateRead.headers.get('Content-Security-Policy'),/default-src 'none'/);assert.deepEqual(new Uint8Array(await privateRead.arrayBuffer()),bytes);
 const duplicate=await f.call('POST','editor',bytes,{name:'copy.riv',contentType:'application/octet-stream'});assert.equal(duplicate.status,200);assert.equal((await duplicate.json()).data.id,asset.id);
 const id=asset.id,node={id:'rive-node',type:'rive',metadata:{contentVersion:1},props:{assetId:id,stateMachine:'MainStateMachine',ariaLabel:'Állapotgép próba',frameRatio:'square'},children:[]};
 const documentFor=(target=node,reachable=true)=>({type:'sanci-page-document',schemaVersion:1,activePageId:'rive-page',pages:{'rive-page':{rootId:'root',nodes:{root:{id:'root',type:'root',children:reachable?[target.id]:[]},[target.id]:target}}}});
 const document=documentFor(),persist=(doc,published=true)=>f.db.prepare('INSERT OR REPLACE INTO pages(id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,?,?,?,?,?,?)').run('rive-page','site-default',null,+published,published?JSON.stringify(doc):null,JSON.stringify(doc),'Rive page','rive-page');
 assert.equal(await validatePublicationAssets(f.env.DB,'site-default',document),null);assert.equal(await validatePublicationAssets(f.env.DB,'other',document),'MEDIA_NOT_FOUND');
 const notYetPublished=await publishedMediaRoute(new Request('https://example.test/media/'+id),f.env,'site-default',id);assert.equal(notYetPublished.status,404);
 persist(document,false);assert.equal((await publishedMediaRoute(new Request('https://example.test/media/'+id),f.env,'site-default',id)).status,404,'saving the draft does not publish media');
 persist(document,true);const publicRead=await publishedMediaRoute(new Request('https://example.test/media/'+id),f.env,'site-default',id);assert.equal(publicRead.status,200);assert.equal(publicRead.headers.get('Content-Type'),'application/octet-stream');assert.match(publicRead.headers.get('Content-Security-Policy'),/script-src 'none'/);assert.deepEqual(new Uint8Array(await publicRead.arrayBuffer()),bytes);
 for(const [target,reachable] of [[{...node,type:'image'},true],[{...node,metadata:{}},true],[{...node,props:{...node.props,stateMachine:''}},true],[node,false]]){
  const invalid=documentFor(target,reachable);assert.equal(await validatePublicationAssets(f.env.DB,'site-default',invalid),reachable?'MEDIA_NOT_FOUND':null,JSON.stringify({type:target.type,metadata:target.metadata,props:target.props,reachable}));persist(invalid,true);
  assert.equal((await publishedMediaRoute(new Request('https://example.test/media/'+id),f.env,'site-default',id)).status,404);
 }
 persist(document,true);assert.equal((await f.call('GET','viewer',null,{id})).status,403,'read-only member cannot read private draft media');assert.equal((await f.call('GET','editor',null,{id,site:'other'})).status,403,'another tenant cannot read this draft asset');
 for(const [body,name,contentType] of [[new Uint8Array([0x4e,0x4f,0x50,0x45,...Array(20).fill(0)]),'fake.riv','application/octet-stream'],[bytes,'wrong.png','application/octet-stream'],[bytes,'wrong.riv','image/png']]){
  assert.equal((await f.call('POST','editor',body,{name,contentType})).status,415,name);
 }
 assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM media').get().n,1);assert.equal(f.files.size,1);
});

test('local explicitly enabled authored scope public media requires effective visible scope and exact immutable publication',async t=>{
 const mode=process.env.YOUFREELY_LOCAL_AUTHORED_FIXTURE;if(!['1','freeze'].includes(mode))return t.skip('isolated fixture only, production remains OFF');const {AUTHORED_BREAKPOINTS_READY,AUTHORED_BREAKPOINTS_READ_READY}=await import('../src/core/authored-breakpoint-security.ts');assert.equal(AUTHORED_BREAKPOINTS_READY,mode==='1');assert.equal(AUTHORED_BREAKPOINTS_READ_READY,true);
 const {createPage,createDocument,createNode}=await import('../public/editor-v2/core/schema.js'),{authoredBreakpointId,DEFAULT_AUTHORED_BREAKPOINTS}=await import('../public/editor-v2/core/authored-breakpoint-registry.js');const f=await fixture(t);f.db.exec('ALTER TABLE pages ADD COLUMN published_revision_id TEXT');const image=(await (await f.call('POST','editor',png,{name:'authored-scope.png',contentType:'image/png'})).json()).data,font=(await (await f.call('POST','editor',woff2,{name:'authored-scope.woff2',contentType:'font/woff2'})).json()).data;
 const custom=authoredBreakpointId('81000000-0000-4000-8000-000000000001'),page=createPage({id:'scope-media-page',name:'Page'});page.revision=7;page.settings.authoredBreakpoints={version:1,scopes:[...DEFAULT_AUTHORED_BREAKPOINTS.scopes.map(item=>({...item})),{id:custom,label:'Small',maxWidth:480}]};const parent=createNode('container',{id:'parent',parentId:page.rootId}),node=createNode('heading',{id:'heading-one',parentId:parent.id,responsive:{desktop:{},tablet:{},mobile:{},[custom]:{backgroundAssetId:image.id,fontFamily:'media:'+font.id}},visibility:{desktop:false,tablet:false,mobile:false,[custom]:true}});page.nodes.parent=parent;page.nodes[node.id]=node;page.nodes[page.rootId].children=[parent.id];parent.children=[node.id];const document=createDocument(page);document.siteId='site-default';document.revision=7;const raw=()=>JSON.stringify(document);f.db.prepare('INSERT INTO pages(id,site_id,archived_at,is_published,published_content_json,content_json,title,slug,published_revision_id) VALUES(?,?,NULL,1,?,?,?,?,?)').run(page.id,document.siteId,raw(),raw(),'Page','scope-media','scope-media-r7');f.db.prepare('INSERT INTO editor_revisions VALUES(?,?,?,?)').run('scope-media-r7',page.id,7,raw());
 const delivery=(asset,site='site-default',suffix='')=>publishedMediaRoute(new Request(`https://example.test/media/${asset.id}${suffix}`),f.env,site,asset.id);assert.equal((await delivery(image)).status,200);assert.equal((await delivery(font)).status,200);assert.equal((await delivery(font,'site-default','?fontDescriptor=1')).status,200);assert.equal((await delivery(image,'other')).status,404);
 const persist=()=>{f.db.prepare('UPDATE pages SET published_content_json=?,content_json=? WHERE id=?').run(raw(),raw(),page.id);f.db.prepare('UPDATE editor_revisions SET document_json=? WHERE id=?').run(raw(),'scope-media-r7');};document.pages[page.id].nodes.parent.visibility[custom]=false;persist();assert.equal((await delivery(image)).status,404);assert.equal((await delivery(font)).status,404);document.pages[page.id].nodes.parent.visibility[custom]=true;document.pages[page.id].nodes.parent.responsive[custom]={display:'none'};persist();assert.equal((await delivery(image)).status,404);delete document.pages[page.id].nodes.parent.responsive[custom];persist();f.db.prepare('UPDATE editor_revisions SET version=8 WHERE id=?').run('scope-media-r7');assert.equal((await delivery(image)).status,404);assert.equal((await delivery(font)).status,404);
});

test('irrelevant media URL queries keep header, footer, draft, published and revision references in usage scans',async t=>{
  const f=await fixture(t);
  const upload=await f.call('POST','editor',png,{name:'query-bearing-shell-media.png'});
  assert.equal(upload.status,201);
  const asset=(await upload.json()).data;
  const queryDoc=(version)=>{
    const suffix=version==='draft'?'utm_source=header-draft&width=320':version==='published'?'cacheBust=published-7&campaign=summer':'preview=history-3&v=history';
    const url=`/media/${asset.id}?${suffix}`;
    const nodes={
      root:{id:'root',type:'root',children:['header-image','content-image','footer-image']},
      'header-image':{id:'header-image',name:'Globális fejléc képe',type:'image',metadata:{contentVersion:1,sanciShellRegion:'header'},props:{src:url,alt:'Fejléc'}},
      'content-image':{id:'content-image',name:'Oldalkép',type:'image',metadata:{contentVersion:1},props:{src:url,alt:'Tartalom'}},
      'footer-image':{id:'footer-image',name:'Globális lábléc képe',type:'image',metadata:{contentVersion:1,sanciShellRegion:'footer'},props:{src:url,alt:'Lábléc'}}
    };
    return JSON.stringify({type:'sanci-page-document',schemaVersion:1,siteId:'site-default',activePageId:'query-shell-page',pages:{'query-shell-page':{id:'query-shell-page',rootId:'root',nodes}}});
  };
  const draft=queryDoc('draft'),published=queryDoc('published'),history=queryDoc('history');
  f.db.prepare('INSERT INTO pages(id,site_id,archived_at,is_published,published_content_json,content_json,title,slug) VALUES(?,?,NULL,1,?,?,?,?)')
    .run('query-shell-page','site-default',published,draft,'Query shell','query-shell');
  f.db.prepare('INSERT INTO editor_revisions(id,page_id,version,document_json) VALUES(?,?,?,?)')
    .run('query-shell-r3','query-shell-page',3,history);

  const response=await f.call('GET','editor',null,{usage:asset.id});
  assert.equal(response.status,200);
  const usage=(await response.json()).data;
  assert.equal(usage.complete,true);
  assert.deepEqual(usage.references.map(({source,nodeName,path,version})=>[source,nodeName,path,version]),[
    ['draft','Globális fejléc képe','props.src',undefined],
    ['draft','Oldalkép','props.src',undefined],
    ['draft','Globális lábléc képe','props.src',undefined],
    ['published','Globális fejléc képe','props.src',undefined],
    ['published','Oldalkép','props.src',undefined],
    ['published','Globális lábléc képe','props.src',undefined],
    ['revision','Globális fejléc képe','props.src',3],
    ['revision','Oldalkép','props.src',3],
    ['revision','Globális lábléc képe','props.src',3]
  ],'the asset path, rather than irrelevant URL query values, identifies every rendered reference');
  assert.equal((await f.call('PATCH','editor',{archived:true},{id:asset.id})).status,409,
    'query-bearing draft, published and historical header/footer references still block archival');
  const delivery=await publishedMediaRoute(new Request(`https://example.test/media/${asset.id}?cdnHint=ignored`),f.env,'site-default',asset.id);
  assert.equal(delivery.status,200,'a query on the delivery URL cannot break a published same-site reference');
  assert.deepEqual(new Uint8Array(await delivery.arrayBuffer()),png);
});
