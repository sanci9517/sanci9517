import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { adminChatbotHistoryRoute } from "../src/routes/admin/chatbot-history.ts";
import { hashSessionToken } from "../src/core/auth/session.ts";
import { emptyDraft, compileDraft, syntheticIdentity } from "../src/core/chatbot-workspace.ts";
const origin="https://creator.test",site="site-default";
const cmd=(id,template="Szia!")=>({id,trigger:id,template,enabled:true});
const timer={id:"timer-one",revision:1,enabled:false,timezone:"Europe/Budapest",schedule:{kind:"interval",anchorAt:Date.now(),intervalSeconds:600},startAt:null,endAt:null,livePolicy:"live-only",channelId:null,gameIds:[],quietHours:null,activity:null,cooldownSeconds:60,maxLatenessSeconds:180,priority:0,rotation:{mode:"sequential",items:[{id:"timer-item",kind:"text",value:"Szia!",weight:1}]}};
const flow={id:"flow-one",schemaVersion:1,enabled:false,trigger:{kind:"chat.keyword",reference:"szia"},entry:"node-one",nodes:[{id:"node-one",kind:"stop"}],edges:[]};
function normalized(rev,commands,mode="dry-run"){
 const result=compileDraft({...structuredClone(emptyDraft),commands,timers:[timer],flows:[flow],moderation:{mode,rules:[],allowUserIds:[]}},syntheticIdentity(site),rev);
 assert.equal(result.ok,true,JSON.stringify(result));return result.draft;
}
async function fixture(t){
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;CREATE TABLE sites(id TEXT PRIMARY KEY);INSERT INTO sites VALUES('site-default'),('other');CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);INSERT INTO users VALUES('admin','admin@test','Admin','admin',1),('viewer','viewer@test','Viewer','viewer',1);CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);`);
 db.exec(readFileSync(new URL("../scripts/pending/0043_chatbot_foundation.sql",import.meta.url),"utf8"));
 for(const user of ["admin","viewer"])db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(await hashSessionToken(user),user,"2999-01-01T00:00:00Z");
 let race=null;
 const env={DB:{prepare(sql){const stmt=db.prepare(sql);let params=[];return {bind(...args){params=args;return this;},async first(){return stmt.get(...params)??null;},async run(){if(race&&sql.startsWith("UPDATE chatbot_configs")){const fn=race;race=null;fn();}return {success:true,meta:{changes:Number(stmt.run(...params).changes)}};}};}}};
 const call=(action,body,session="admin",opOrigin=origin,siteId=site)=>adminChatbotHistoryRoute(new Request(origin+"/api/admin/chatbot/"+action,{method:body===undefined?"GET":"POST",headers:{...(session?{Cookie:"sanci9517_session="+session}:{}),...(body===undefined?{}:{Origin:opOrigin,"Content-Type":"application/json"})},...(body===undefined?{}:{body:JSON.stringify(body)})}),env,siteId,action);
 const row=()=>db.prepare("SELECT * FROM chatbot_configs WHERE site_id=?").get(site);
 const insert=()=>{const active=normalized(1,[cmd("keep"),cmd("edit","Secret active text"),cmd("removed")]),draft=normalized(2,[cmd("edit","Secret draft text"),cmd("keep"),cmd("added")],"enforce");db.prepare("INSERT INTO chatbot_configs VALUES(?,2,?,1,?,0,123)").run(site,JSON.stringify(draft),JSON.stringify(active));return {active,draft};};
 return {db,call,row,insert,setRace(fn){race=fn;}};
}
test("diff addresses only site-owned active and saved snapshots, detects field/order changes, hides raw templates, ignores generated revisions",async t=>{
 const {call,db,insert,row}=await fixture(t);assert.equal((await call("config-diff",undefined,"")).status,401);assert.equal((await call("config-diff",undefined,"viewer")).status,403);assert.equal((await call("config-diff",undefined,"admin",origin,"other")).status,403);
 assert.deepEqual((await (await call("config-diff")).json()).data,{draftRevision:0,activeRevision:null,paused:true,available:false,sections:[],settings:[],identical:null});
 insert();const before=row();const res=await call("config-diff");assert.equal(res.status,200);assert.equal(res.headers.get("cache-control"),"no-store");const data=(await res.json()).data;assert.equal(data.available,true);assert.equal(data.identical,false);assert.equal(data.paused,false);
 const commands=data.sections.find(s=>s.key==="commands");assert.equal(commands.orderChanged,true);assert.deepEqual(commands.changes,[{id:"edit",label:"edit",kind:"changed",fields:["template"]},{id:"added",label:"added",kind:"added",fields:[]},{id:"removed",label:"removed",kind:"removed",fields:[]}]);
 assert.equal(data.sections.find(s=>s.key==="timers").changes.length,0);assert.equal(data.sections.find(s=>s.key==="flows").changes.length,0);assert.deepEqual(data.settings.find(s=>s.key==="moderation").fields,["mode"]);assert.ok(!JSON.stringify(data).includes("Secret"));assert.deepEqual(row(),before);
 db.prepare("UPDATE chatbot_configs SET active_json='{}' WHERE site_id=?").run(site);assert.equal((await call("config-diff")).status,409);
});
test("restore requires exact revisions, same-origin confirmation, validates active snapshot, and never mutates active or paused",async t=>{
 const {call,insert,row,db,setRace}=await fixture(t);const {active}=insert();const body={expectedDraftRevision:2,expectedActiveRevision:1,confirm:true};
 assert.equal((await call("restore-active",body,"")).status,401);assert.equal((await call("restore-active",body,"viewer")).status,403);assert.equal((await call("restore-active",body,"admin","https://evil.test")).status,400);assert.equal((await call("restore-active",{...body,confirm:false})).status,400);assert.equal((await call("restore-active",{...body,siteId:"other"})).status,400);assert.equal((await call("restore-active",{...body,expectedActiveRevision:2})).status,409);
 const before=row();const res=await call("restore-active",body);assert.equal(res.status,200);const data=(await res.json()).data;assert.equal(data.revision,3);assert.equal(data.activeRevision,1);const after=row();assert.equal(after.draft_revision,3);assert.equal(after.active_revision,1);assert.equal(after.active_json,before.active_json);assert.equal(after.paused,0);assert.deepEqual(JSON.parse(after.draft_json),data.draft);assert.equal(data.draft.timers[0].revision,3);assert.equal(data.draft.flows[0].revision,3);assert.equal(data.draft.commands[1].template,active.commands[1].template);
 assert.equal((await (await call("config-diff")).json()).data.identical,true);assert.equal((await call("restore-active",body)).status,409);
 const raceBody={expectedDraftRevision:3,expectedActiveRevision:1,confirm:true};
 setRace(()=>db.prepare("UPDATE chatbot_configs SET active_revision=3,active_json=draft_json WHERE site_id=?").run(site));assert.equal((await call("restore-active",raceBody)).status,409);assert.equal(row().draft_revision,3);assert.equal(row().active_revision,3);
 setRace(()=>db.prepare("UPDATE chatbot_configs SET draft_revision=4 WHERE site_id=?").run(site));assert.equal((await call("restore-active",{...raceBody,expectedActiveRevision:3})).status,409);assert.equal(row().draft_revision,4);
 db.prepare("UPDATE chatbot_configs SET active_json='{}' WHERE site_id=?").run(site);assert.equal((await call("restore-active",{expectedDraftRevision:4,expectedActiveRevision:3,confirm:true})).status,409);assert.equal(row().draft_revision,4);
});
