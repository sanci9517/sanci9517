import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mondayOf, currentBudapestDate, currentBudapestMonday, addCalendarDays,
  budapestEventDateTime, weekScheduleDays, shiftScheduleWeek, renderScheduleWeek,scheduleCalendarFile,isScheduleCalendarExportable
} from '../core/schedule-week.js';
import {normalizeScheduleConfig} from '../core/schedule-schema.js';
import {renderScheduleList,scheduleSourceQuery,projectScheduleItems} from '../core/domain-source.js';

test('calendar: Monday and Sunday belong to the same week, including year change', () => {
  assert.equal(mondayOf('2026-11-13'), '2026-11-09');
  assert.equal(mondayOf('2026-11-15'), '2026-11-09');
  assert.equal(shiftScheduleWeek('2026-12-28', 1), '2027-01-04');
  assert.equal(addCalendarDays('2026-12-31', 1), '2027-01-01');
  assert.throws(() => mondayOf('2026-02-31'));
});
test('calendar: Budapest DST spring and autumn are handled', () => {
  assert.deepEqual(budapestEventDateTime('2026-03-29T00:30:00Z'), { day:'2026-03-29', time:'01:30' });
  assert.deepEqual(budapestEventDateTime('2026-03-29T01:30:00Z'), { day:'2026-03-29', time:'03:30' });
  assert.deepEqual(budapestEventDateTime('2026-10-25T01:30:00Z'), { day:'2026-10-25', time:'02:30' });
  assert.deepEqual(budapestEventDateTime('2026-11-08T23:30:00Z'), { day:'2026-11-09', time:'00:30' });
});
test('calendar: local manual dates are not misinterpreted as UTC', () => {
  assert.deepEqual(budapestEventDateTime('2026-11-13T18:40'), {day:'2026-11-13',time:'18:40'});
  assert.equal(budapestEventDateTime('bad'), null);
  assert.equal(currentBudapestMonday(new Date('2026-11-13T19:00:00Z')), '2026-11-09');
});
test('calendar: seven-day grouping and in-day order', () => {
  const rows = [
    {id:'a',startsAt:'2026-11-09T20:00:00Z'},
    {id:'b',startsAt:'2026-11-09T16:00'},
    {id:'c',startsAt:'2026-11-08T23:30:00Z'},
    {id:'d',startsAt:'2026-11-16T10:00:00Z'}
  ];
  const days=weekScheduleDays(rows,'2026-11-09');
  assert.equal(days.length,7);
  assert.deepEqual(days[0].items.map(i=>i.id), ['c','b','a']);
  assert.equal(days[6].items.length,0);
});
test('calendar: escapes external records and rejects unsafe links', () => {
  const html=renderScheduleWeek([{
    id:'test',title:'<script>alert(1)</script>',platform:'Twitch',
    startsAt:'2026-11-13T19:30',url:'javascript:alert(1)',status:'scheduled'
  }],'2026-11-09',{showTitle:true,showTime:true,showPlatform:true,showStatus:true,showLink:true});
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>/);
  assert.doesNotMatch(html, /javascript:/);
  assert.match(html, /data-schedule-week-action="next"/);
  assert.equal((html.match(/<section class="sanci-week-day/g)||[]).length,7);
});
test('calendar: empty week displays seven real dates and no invented streams', () => {
  const html=renderScheduleWeek([], '2026-11-09', {emptyText:'Nincs meghirdetett adás'});
  assert.match(html, /Nincs meghirdetett adás/);
  assert.equal((html.match(/<section class="sanci-week-day/g)||[]).length,7);
  assert.doesNotMatch(html, /Fortnite/);
});

test('calendar: renders only valid media library IDs and supports hiding covers',()=>{
  const item={id:'photo',title:'Játékest',platform:'Twitch',startsAt:'2026-11-13T20:00',status:'scheduled',
    imageAssetId:'2c969288-284e-4491-aa3c-49767a75da8d'};
  const visible=renderScheduleWeek([item],'2026-11-09',{showTitle:true,showArtwork:true});
  assert.match(visible,/class="sanci-week-event-image"/);
  assert.match(visible,/src="\/media\/2c969288-284e-4491-aa3c-49767a75da8d"/);
  const hidden=renderScheduleWeek([item],'2026-11-09',{showArtwork:false});
  assert.doesNotMatch(hidden,/sanci-week-event-image/);
  const injection=renderScheduleWeek([{...item,imageAssetId:'javascript:alert(1)'}],'2026-11-09',{showArtwork:true});
  assert.doesNotMatch(injection,/javascript:|sanci-week-event-image/);
});

test('calendar: a failed read never claims the week is empty and keeps week controls',()=>{
  const html=renderScheduleWeek([], '2026-11-09', {emptyText:'Nincs meghirdetett adás'},undefined,{unavailable:true});
  assert.match(html,/data-schedule-week-state="unavailable"/);
  assert.match(html,/data-schedule-week-action="next"/);
  assert.doesNotMatch(html,/sanci-week-(day-empty|global-empty|grid)|Nincs meghirdetett adás/);
});


const now=Date.parse('2026-03-26T12:00:00Z'),week='2026-03-23';
const event={id:'event-one',title:'Közösségi adás',startsAt:'2026-03-29T03:30',endsAt:'2026-03-29T04:30',status:'scheduled',platform:'Twitch',notes:'Műsor',url:'https://www.twitch.tv/sanci9517'};
const cfg=normalizeScheduleConfig({mode:'week',limit:50,statuses:['scheduled','live','completed','cancelled'],weekView:'list',allowWeekViewToggle:true,showCalendarExport:true,showStatus:true,showNotes:true,showEndTime:true});

test('new schedule display preferences are optional, validated and never change owner queries',()=>{
 const old=normalizeScheduleConfig({mode:'week',limit:50,statuses:['scheduled','live','completed','cancelled']});
 assert.equal(old.weekView,'week');assert.equal(old.allowWeekViewToggle,false);assert.equal(old.showCalendarExport,false);
 assert.equal(normalizeScheduleConfig(cfg).weekView,'list');assert.equal(normalizeScheduleConfig(cfg).allowWeekViewToggle,true);
 assert.equal(scheduleSourceQuery(old,week),scheduleSourceQuery(cfg,week));
 for(const value of [{weekView:'calendar'}, {allowWeekViewToggle:'yes'}, {showCalendarExport:1}])assert.throws(()=>normalizeScheduleConfig(value));
 const oldHtml=renderScheduleWeek([event],week,old,undefined,{now});
 assert.match(oldHtml,/data-schedule-display-view="week"/);assert.doesNotMatch(oldHtml,/data-schedule-week-view=|data-schedule-event-export|data-schedule-week-export/);
});

test('authored initial list, accessible visitor controls, live-source preview parity and unavailable states',()=>{
 const events=[{...event,id:'earlier',title:'Korábbi műsor',startsAt:'2026-03-27T18:00',endsAt:null},event,{...event,id:'cancelled',title:'Elmarad',status:'cancelled'}];
 const list=renderScheduleWeek(events,week,cfg,undefined,{now});
 assert.match(list,/data-schedule-display-view="list"/);assert.match(list,/data-schedule-week-view="list" aria-pressed="true"/);assert.match(list,/data-schedule-week-view="week" aria-pressed="false"/);
 assert.match(list,/class="sanci-week-list"/);assert.doesNotMatch(list,/class="sanci-week-grid"/);assert.equal((list.match(/<section class="sanci-week-day/g)||[]).length,2);
 assert.match(list,/data-schedule-week-export/);assert.match(list,/data-schedule-event-export="event-one"/);assert.doesNotMatch(list,/data-schedule-event-export="cancelled"/);assert.match(list,/Lezajlott|Elmarad/);
 const grid=renderScheduleWeek(events,week,cfg,undefined,{now,view:'week'});assert.match(grid,/data-schedule-display-view="week"/);assert.equal((grid.match(/<section class="sanci-week-day/g)||[]).length,7);
 const fixed=renderScheduleWeek(events,week,{...cfg,allowWeekViewToggle:false},undefined,{view:'week',now});assert.match(fixed,/data-schedule-display-view="list"/);assert.doesNotMatch(fixed,/data-schedule-week-view=/);
 const preview=renderScheduleWeek(events,week,cfg,undefined,{editor:true,now});assert.match(preview,/data-schedule-event-export="event-one" disabled/);assert.match(preview,/data-schedule-week-view="list" aria-pressed="true" disabled/);assert.doesNotMatch(preview,/<a href=/);
 const unavailable=renderScheduleWeek(events,week,cfg,undefined,{unavailable:true,now});assert.match(unavailable,/data-schedule-week-state="unavailable"/);assert.doesNotMatch(unavailable,/data-schedule-(week-export|event-export)|sanci-week-list|sanci-week-global-empty/);
 const empty=renderScheduleWeek([],week,cfg,undefined,{now});assert.match(empty,/data-schedule-week-state="empty"/);assert.doesNotMatch(empty,/data-schedule-week-export/);
 const generic=renderScheduleList([event],{...cfg,mode:'next'},{now});assert.match(generic,/data-schedule-event-export="event-one"/);
 const genericPreview=renderScheduleList([event],{...cfg,mode:'next'},{now,editor:true});assert.match(genericPreview,/data-schedule-event-export="event-one" disabled/);
});

test('calendar file uses only future, unique events and exact Budapest instants, UTF-8 CRLF folding plus injection safety',()=>{
 const malicious={...event,id:'event-two',title:'Első; egy, kettő\r\nBEGIN:VALARM '+('ő'.repeat(65)),notes:'Leírás, pont; új sor\r\nX-ATTACK:BAD',url:'javascript:alert(1)'};
 const overlap={...event,id:'autumn',title:'Őszi átállás',startsAt:'2026-10-25T02:30',endsAt:null};
 const rows=[event,malicious,overlap,{...event,id:'past',startsAt:'2026-03-20T03:30'},{...event,id:'cancelled',status:'cancelled'},{...event,id:'completed',status:'completed'},{...event,id:'gap',startsAt:'2026-03-29T02:30'},{...event,id:'evil\r\nUID:evil'},event];
 const file=scheduleCalendarFile(rows,cfg,now);
 assert.ok(file.endsWith('END:VCALENDAR\r\n'));assert.equal(file.split('\r\n').filter(line=>line==='BEGIN:VEVENT').length,3);assert.ok(file.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
 const unfolded=file.replace(/\r\n /g,'');assert.match(unfolded,/DTSTART:20260329T013000Z\r\n/);assert.match(unfolded,/DTEND:20260329T023000Z\r\n/);assert.match(unfolded,/DTSTART:20261025T003000Z\r\n/);
 assert.ok(unfolded.includes('SUMMARY:Első\\; egy\\, kettő\\nBEGIN:VALARM'));assert.ok(unfolded.includes('DESCRIPTION:Leírás\\, pont\\; új sor\\nX-ATTACK:BAD'));
 assert.doesNotMatch(unfolded,/^BEGIN:VALARM|^X-ATTACK:|^UID:evil|javascript:/m);assert.match(unfolded,/URL:https:\/\/www.twitch.tv\/sanci9517/);
 assert.equal(scheduleCalendarFile([event],{showNotes:false,showLink:false},now).includes('DESCRIPTION:'),false);
 assert.equal(scheduleCalendarFile([event],{showNotes:false,showLink:false},now).includes('URL:'),false);
 assert.equal(scheduleCalendarFile([{...event,endsAt:'2026-03-28T01:00'}],cfg,now).includes('DTEND:'),false);
 assert.equal(scheduleCalendarFile(Array(51).fill(event),cfg,now),'');assert.equal(scheduleCalendarFile([{...event,status:'cancelled'}],cfg,now),'');assert.equal(isScheduleCalendarExportable({...event,startsAt:'2026-03-29T02:30'},now),false);
 assert.equal(budapestEventDateTime('2026-03-29T02:30'),null);
 const projected=projectScheduleItems([{...event,secret:'DRAFT_SECRET'}],cfg);assert.doesNotMatch(scheduleCalendarFile(projected,cfg,now),/DRAFT_SECRET/);
});

test('explicit day layout enables a selected week day or overrides snapshot picker without changing List',()=>{
 const day='2026-03-26';
 const config=normalizeScheduleConfig({...cfg,weekView:'week',weekDayLayout:'day'});
 assert.equal(normalizeScheduleConfig(config).weekDayLayout,'day');
 assert.equal(normalizeScheduleConfig({...config,weekDayLayout:'auto'}).weekDayLayout,undefined);
 assert.throws(()=>normalizeScheduleConfig({...config,weekDayLayout:'other'}),/day layout/);
 const picked=renderScheduleWeek([event],week,config,undefined,{selectedDay:day,now});
 assert.equal((picked.match(/data-schedule-pick-day=/g)||[]).length,7);
 assert.match(picked,/data-schedule-pick-day="2026-03-26" aria-pressed="true"/);
 assert.match(picked,/Erre a napra nincs meghirdetett adás/);
 const grid=renderScheduleWeek([event],week,{...config,weekDayLayout:'grid'},undefined,{dayPicker:true,now});
 assert.match(grid,/sanci-week-grid/);
 assert.doesNotMatch(grid,/data-schedule-pick-day/);
 const list=renderScheduleWeek([event],week,config,undefined,{view:'list',now});
 assert.match(list,/sanci-week-list/);
 assert.doesNotMatch(list,/data-schedule-pick-day/);
});

test('compact empty-day display is opt-in and keeps the seven dates and accessible empty state',()=>{
 const config=normalizeScheduleConfig({mode:'week',compactEmptyDays:true,emptyText:'Ezen a héten még nincs meghirdetett stream.'});
 const html=renderScheduleWeek([], '2026-11-09',config);
 assert.equal((html.match(/<section class="sanci-week-day/g)||[]).length,7);
 assert.doesNotMatch(html,/sanci-week-day-empty/);assert.match(html,/data-schedule-compact-days/);
 assert.equal((html.match(/sanci-week-global-empty/g)||[]).length,1);
 assert.match(html,/aria-label="Hétfő, 2026-11-09, nincs adás"/);
 assert.equal(scheduleSourceQuery(config,'2026-11-09'),scheduleSourceQuery(normalizeScheduleConfig({mode:'week'}),'2026-11-09'));
 const mixed=renderScheduleWeek([{id:'planned',title:'Fortnite',startsAt:'2026-11-11T18:00',platform:'twitch',status:'scheduled'}], '2026-11-09',config);assert.equal((mixed.match(/sanci-week-day-empty/g)||[]).length,6);assert.match(mixed,/Nincs adás/);
 assert.equal(normalizeScheduleConfig({compactEmptyDays:false}).compactEmptyDays,undefined);
 assert.equal(normalizeScheduleConfig({hideHeading:true}).hideHeading,true);
 assert.throws(()=>normalizeScheduleConfig({compactEmptyDays:'true'}));
});
