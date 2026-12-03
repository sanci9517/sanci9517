import test from 'node:test';
import assert from 'node:assert/strict';
import {sanciScheduleEvent,buildSanciCalendar} from '../public/assets/sanci-schedule-spotlight.js';
const at=Date.parse('2026-12-03T14:00:00Z');
const sample={title:'Szombati Fortnite-adás',id:'1b8b145a-e56b-4406-ba96-54646418574f',status:'scheduled',
 startsAt:'2026-12-05T13:00',endsAt:null,url:'https://www.twitch.tv/sanci9517',
 imageAssetId:'75afc3a8-25c7-4354-ba2d-c6bf353440b2'};
test('next-card normalizes one future public event in Budapest time and rejects unsafe media/destinations',()=>{
 const next=sanciScheduleEvent(sample,at);
 assert.equal(next.start,Date.parse('2026-12-05T12:00:00Z'));
 assert.equal(next.clock,'13:00');
 assert.match(next.date,/szombat/);
 assert.equal(next.image,'/media/'+sample.imageAssetId);
 for(const status of ['live','cancelled','finished',null])assert.equal(sanciScheduleEvent({...sample,status},at),null);
 assert.equal(sanciScheduleEvent(sample,next.start),null);
 assert.equal(sanciScheduleEvent({...sample,startsAt:'absurd'},at),null);
 const untrusted=sanciScheduleEvent({...sample,url:'https://evil.test/sanci',imageAssetId:'../media'},at);
 assert.equal(untrusted.url,null);assert.equal(untrusted.image,null);
});
test('calendar is a single safe event without inferred duration: UTC, escaped title and UTF-8 folding',()=>{
 const ics=buildSanciCalendar(sample,at);
 assert.match(ics,/DTSTART:20261205T120000Z\r\n/);
 assert.match(ics,/SUMMARY:Szombati Fortnite-adás\r\n/);
 assert.doesNotMatch(ics,/DTEND/);
 assert.match(ics,/URL:https:\/\/www.twitch.tv\/sanci9517\r\n/);
 const long=buildSanciCalendar({...sample,title:'Első; egy, kettő\r\nBEGIN:VALARM '+('ő'.repeat(65)),endsAt:'2026-12-05T14:00'},at);
 assert.ok(long.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
 assert.match(long,/DTEND:20261205T130000Z\r\n/);
 assert.match(long.replace(/\r\n /g,''),/SUMMARY:Első\\; egy\\, kettő\\nBEGIN:VALARM/);
 assert.equal(long.split('\r\n').filter(line=>line.startsWith('BEGIN:')).length,2);
 assert.equal(buildSanciCalendar({...sample,id:'bad\r\nUID:malicious'},at),null);
});
