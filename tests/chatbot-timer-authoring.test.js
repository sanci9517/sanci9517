import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};runInNewContext(readFileSync(new URL('../public/admin-chatbot-timer-authoring.js',import.meta.url),'utf8'),{window});
const {canEdit,newDisabled}=window.ChatbotTimerAuthoring;
const now=Date.parse('2026-03-28T12:00:00Z');
const base=()=>structuredClone(newDisabled('local-timer','text-item',4,now));
test('shared timer authoring is a conservative exact projection, including valid DST-gap local time and mixed weighted command IDs',()=>{
 const t=base();assert.equal(t.enabled,false);assert.equal(t.revision,4);assert.equal(t.schedule.anchorAt,now);assert.equal(canEdit(t),true);
 t.schedule={kind:'once',localDate:'2026-03-29',minuteOfDay:150};t.rotation={mode:'weighted',items:[{id:'one',kind:'text',value:'Szia!',weight:4},{id:'two',kind:'command',value:'own-command',weight:2}]};t.titleEquals=' Exact title ';t.gameIds=['123','456'];assert.equal(canEdit(t),true);
 const source=JSON.stringify(t);assert.equal(canEdit(t),true);assert.equal(JSON.stringify(t),source);
});
test('shared timer authoring refuses unknown, malformed or unsupported record structures without replacing them',()=>{
 for(const edit of [t=>t.timezone='Not/Real',t=>t.schedule.anchorAt=Infinity,t=>t.gameIds=['0'],t=>t.gameIds=['123','123'],t=>t.schedule={kind:'weekly',weekdays:[0,0],minuteOfDay:150},t=>t.schedule={kind:'once',localDate:'2026-02-31',minuteOfDay:1439},t=>t.titleEquals='\u202e',t=>{t.titleEquals='Exact';t.livePolicy='offline-only'},t=>t.rotation.items.push({...t.rotation.items[0]}),t=>t.rotation.items[0].kind='action',t=>t.rotation.items[0].value='/ban user',t=>t.rotation.items[0].weight=2,t=>t.rotation.items[0].secret='unknown',t=>t.unrecognized=true,t=>t.quietHours={startMinute:60,endMinute:60},t=>t.activity={windowSeconds:0,minMessages:1,minContributors:1},t=>{t.startAt=now;t.endAt=now}]){
  const t=base();edit(t);const snapshot=structuredClone(t);assert.equal(canEdit(t),false,JSON.stringify(t));assert.deepEqual(t,snapshot);
 }
});
