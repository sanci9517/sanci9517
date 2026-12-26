import {scheduleStartEpoch} from './schedule-time.js';
import {scheduleUsesDayPicker,SCHEDULE_STATUS_LABELS,SCHEDULE_LIMIT_MAX} from './schedule-schema.js?v=20261205-runtime-parity-v1&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&rive=v1';
export const SCHEDULE_TIME_ZONE = 'Europe/Budapest';
const WEEKDAYS = ['Hétfő', 'Kedd', 'Szerda', 'Csütörtök', 'Péntek', 'Szombat', 'Vasárnap'];
const SHORT_WEEKDAYS = ['H', 'K', 'Sze', 'Cs', 'P', 'Szo', 'V'];
const huDate = new Intl.DateTimeFormat('hu-HU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const huMonth = new Intl.DateTimeFormat('hu-HU', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const localClock = new Intl.DateTimeFormat('hu-HU', { timeZone: SCHEDULE_TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const localDate = new Intl.DateTimeFormat('en-GB', { timeZone: SCHEDULE_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function validDateKey(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const date = new Date(`${key}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === key;
}
export function addCalendarDays(key, days) {
  if (!validDateKey(key) || !Number.isInteger(days) || Math.abs(days) > 3700) throw new Error('Invalid calendar date');
  const date = new Date(`${key}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export function mondayOf(key) {
  if (!validDateKey(key)) throw new Error('Invalid calendar date');
  const day = new Date(`${key}T12:00:00Z`).getUTCDay();
  return addCalendarDays(key, -(day === 0 ? 6 : day - 1));
}
export function currentBudapestDate(now = new Date()) {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new Error('Invalid timestamp');
  const parts = Object.fromEntries(localDate.formatToParts(now).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
export function currentBudapestMonday(now = new Date()) { return mondayOf(currentBudapestDate(now)); }
export function shiftScheduleWeek(weekMonday, offset) {
  if (!Number.isInteger(offset) || Math.abs(offset) > 52) throw new Error('Invalid week offset');
  return addCalendarDays(mondayOf(weekMonday), offset * 7);
}
// Manual timestamps without offset represent Budapest local wall time.
// Provider ISO timestamps with Z/offset are converted to Europe/Budapest.
export function budapestEventDateTime(value) {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  const epoch=scheduleStartEpoch(raw.replace(/^(\d{4}-\d{2}-\d{2}) /,'$1T'));
  if(epoch===null)return null;
  const date=new Date(epoch);
  return {day:currentBudapestDate(date),time:localClock.format(date)};
}
export function weekScheduleDays(items, weekMonday) {
  const start = mondayOf(weekMonday), days = Array.from({length:7},(_,i)=>({date:addCalendarDays(start,i),items:[]}));
  if (!Array.isArray(items)) return days;
  for (const item of items) {
    const dateTime = budapestEventDateTime(item?.startsAt);
    if (!dateTime || dateTime.day < days[0].date || dateTime.day > days[6].date) continue;
    const idx = days.findIndex(d=>d.date===dateTime.day);
    days[idx].items.push({...item, displayTime:dateTime.time});
  }
  for (const day of days) day.items.sort((a,b)=>a.displayTime.localeCompare(b.displayTime)||String(a.id||'').localeCompare(String(b.id||'')));
  return days;
}
function safeExternalURL(value) {
  if (typeof value!=='string' || /[\u0000-\u001F\\]/.test(value)) return '';
  try {const url = new URL(value); return ['https:','http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';} catch {return '';}
}
// Calendar export is local-only and derived from the exact bounded public
// schedule projection. No provider request, write, auth, or extra event data.
const CALENDAR_UID_MAX=500;
const normalizedEpoch=value=>typeof value==='string'?scheduleStartEpoch(value.trim().replace(/^(\d{4}-\d{2}-\d{2}) /,'$1T')):null;
export function isScheduleCalendarExportable(item,now=Date.now()){
  const start=normalizedEpoch(item?.startsAt);
  return typeof item?.id==='string'&&item.id.length>0&&item.id.length<=CALENDAR_UID_MAX&&!/[\u0000-\u001f\u007f]/u.test(item.id)&&
    typeof item.title==='string'&&item.title.trim().length>0&&item.title.length<=512&&
    ['scheduled','live'].includes(item.status)&&Number.isFinite(now)&&Number.isFinite(new Date(now).getTime())&&start!==null&&start>now;
}
const calendarText=value=>String(value??'').replace(/\r\n|\r|\n/g,'\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').replace(/\\/g,'\\\\').replace(/[,;]/g,'\\$&').replace(/\n/g,'\\n');
const calendarTimestamp=epoch=>new Date(epoch).toISOString().replace(/[-:]|\.\d{3}/g,'');
function calendarFold(line){
  const encoder=new TextEncoder(),chunks=[''];let bytes=0;
  for(const char of line){let length=encoder.encode(char).length;if(bytes+length>75){chunks.push(' ');bytes=1;}chunks[chunks.length-1]+=char;bytes+=length;}
  return chunks.join('\r\n');
}
export function scheduleCalendarFile(items,config={},now=Date.now()){
  if(!Array.isArray(items)||items.length>SCHEDULE_LIMIT_MAX||!Number.isFinite(now))return '';
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SANCI//Adasrend//HU','CALSCALE:GREGORIAN'];let count=0;const ids=new Set();
  for(const item of items){
    if(!isScheduleCalendarExportable(item,now)||ids.has(item.id))continue;
    // Encode the bounded public ID so newlines and parameter punctuation
    // cannot create ICS properties. Invalid surrogate strings are rejected.
    let uid;try{uid=encodeURIComponent(item.id)}catch{continue}
    ids.add(item.id);count++;
    const start=normalizedEpoch(item.startsAt),end=normalizedEpoch(item.endsAt);
    lines.push('BEGIN:VEVENT','UID:'+uid+'@sanci9517','DTSTAMP:'+calendarTimestamp(now),'DTSTART:'+calendarTimestamp(start));
    if(end!==null&&end>start)lines.push('DTEND:'+calendarTimestamp(end));
    lines.push('SUMMARY:'+calendarText(item.title));
    if(config.showNotes===true&&typeof item.notes==='string'&&item.notes.length<=500&&item.notes.trim())lines.push('DESCRIPTION:'+calendarText(item.notes));
    const url=config.showLink===true?safeExternalURL(item.url):'';
    if(url&&url.length<=500)lines.push('URL:'+url);
    lines.push('END:VEVENT');
  }
  if(!count)return '';
  lines.push('END:VCALENDAR');return lines.map(calendarFold).join('\r\n')+'\r\n';
}
function scheduleCard(item, config,{editor=false,now=Date.now()}={}) {
  const time = escapeHTML(item.displayTime);
  const end = budapestEventDateTime(item.endsAt);
  const endText = end && config.showEndTime ? ` – ${escapeHTML(end.day!==budapestEventDateTime(item.startsAt)?.day?end.day+' '+end.time:end.time)}` : '';
  const href = config.showLink ? safeExternalURL(item.url) : '';
  const imageId = typeof item.imageAssetId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(item.imageAssetId)
    ? item.imageAssetId.toLowerCase() : '';
  const image = imageId && config.showArtwork!==false
    ? `<img class="sanci-week-event-image" src="/media/${imageId}" alt="" loading="lazy" decoding="async">` : '';
  const calendarButton=config.showCalendarExport===true&&isScheduleCalendarExportable(item,now)?`<button type="button" class="sanci-week-export" data-schedule-event-export="${escapeHTML(item.id)}"${editor?' disabled':''}>Naptárba mentem</button>`:'';
  return `<article class="sanci-week-event${item.status==='live'?' is-live':''}${item.status==='cancelled'?' is-cancelled':''}">`+
    image+
    `${config.showTime?`<time class="sanci-week-event-time" datetime="${escapeHTML(item.startsAt)}">${time}${endText}</time>`:''}`+
    `${config.showTitle?`<strong class="sanci-week-event-title">${escapeHTML(item.title)}</strong>`:''}`+
    `${config.showPlatform?`<span class="sanci-week-event-platform">${escapeHTML(item.platform)}</span>`:''}`+
    `${config.showStatus?`<span class="sanci-week-event-status">${escapeHTML(SCHEDULE_STATUS_LABELS[item.status]||item.status)}</span>`:''}`+
    `${config.showNotes&&item.notes?`<p class="sanci-week-event-notes">${escapeHTML(item.notes)}</p>`:''}`+
    `${href?editor?'<span class="sanci-week-event-link">Csatorna megnyitása (publikált nézet)</span>':`<a class="sanci-week-event-link" href="${escapeHTML(href)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Csatorna megnyitása</a>`:''}`+calendarButton+
    `</article>`;
}
export function renderScheduleWeek(items, weekStart, config = {}, today = currentBudapestDate(), { unavailable = false, view, editor=false, now=Date.now(), dayPicker=false, selectedDay } = {}) {
  const start = mondayOf(weekStart), days = weekScheduleDays(items,start);
  const last = days[6].date;
  const month = huMonth.format(new Date(`${start}T12:00:00Z`));
  const heading = `${huDate.format(new Date(`${start}T12:00:00Z`))} – ${huDate.format(new Date(`${last}T12:00:00Z`))}`;
  const empty = String(config.emptyText || 'Erre a hétre nincs meghirdetett adás.');
  const isEmpty = !unavailable && days.every(day=>!day.items.length);
  const state = unavailable ? 'unavailable' : isEmpty ? 'empty' : 'populated';
  const selectedView=(config.allowWeekViewToggle===true&&['week','list'].includes(view)?view:config.weekView)==='list'?'list':'week';
  const list=selectedView==='list';
  const disabled=editor?' disabled':'';
  const toggle=config.allowWeekViewToggle===true?`<div class="sanci-week-views" role="group" aria-label="Menetrend nézete"><button type="button" data-schedule-week-view="week" aria-pressed="${!list}"${disabled}>Naptár</button><button type="button" data-schedule-week-view="list" aria-pressed="${list}"${disabled}>Lista</button></div>`:'';
  const exportWeek=!unavailable&&config.showCalendarExport===true&&days.some(day=>day.items.some(item=>isScheduleCalendarExportable(item,now)))?`<button type="button" class="sanci-week-export" data-schedule-week-export${disabled}>Heti adások mentése (.ics)</button>`:'';
  // Optional single-day detail is scoped to the rendered week, never the source.
  const picker = scheduleUsesDayPicker(config,dayPicker) && !list && !unavailable;
  const picked = picker && (days.find(day=>day.date===selectedDay) ||
    days.find(day=>day.items.some(item=>['scheduled','live'].includes(item.status)&&(normalizedEpoch(item.startsAt)??-Infinity)>now)) ||
    days.find(day=>day.date===today) || days[0]);
  const strip = list || unavailable ? '' : '<ol class="sanci-week-strip'+(picker?' is-picker':'')+'" aria-label="A hét napjai">'+days.map((day,i)=>{
    const label=WEEKDAYS[i]+', '+day.date+', '+(day.items.length?day.items.length+' adás':'nincs adás');
    const classes='sanci-week-strip-day'+(day.items.length?' has-events':'');
    const current=day.date===today?' aria-current="date"':'';
    const date=`<span aria-hidden="true">${SHORT_WEEKDAYS[i]}</span><time datetime="${day.date}" aria-hidden="true">${Number(day.date.slice(-2))}</time>`;
    return picker?`<li><button type="button" class="${classes}" data-schedule-pick-day="${day.date}" aria-pressed="${day===picked}" aria-label="${escapeHTML(label)}"${current}${disabled}>${date}<small aria-hidden="true">${escapeHTML(day.items[0]?.title||(config.compactEmptyDays===true?'':'Nincs adás'))}</small></button></li>`:
      `<li class="${classes}"${current}>${date}<span class="sanci-week-strip-sr">${escapeHTML(label)}</span></li>`;
  }).join('')+'</ol>';
  const visibleDays=list?days.filter(day=>day.items.length):picked?[picked]:days;
  if(list&&config.order==='desc')visibleDays.reverse();
  return `<div class="sanci-week-calendar" data-schedule-week-start="${start}" data-schedule-week-state="${state}" data-schedule-display-view="${selectedView}"${config.compactEmptyDays===true?' data-schedule-compact-days="1"':''} aria-label="Heti adásrend">`+
    `<div class="sanci-week-toolbar"><div class="sanci-week-heading"><strong>${escapeHTML(heading)}</strong><span>${escapeHTML(month)} · Europe/Budapest</span></div>`+
    `<div class="sanci-week-navigation" role="group" aria-label="Hétválasztás">`+
    `<button type="button" data-schedule-week-action="previous" aria-label="Előző hét"${disabled}>‹</button>`+
    `<button type="button" data-schedule-week-action="today"${disabled}>Aktuális hét</button>`+
    `<button type="button" data-schedule-week-action="next" aria-label="Következő hét"${disabled}>›</button>`+
    `</div>${toggle}${exportWeek}</div>`+strip+(unavailable ? '' : `<div class="${list?'sanci-week-list':picker?'sanci-week-picked':'sanci-week-grid'}">`+
    visibleDays.map(day=>`<section class="sanci-week-day${day.items.length?' has-events':''}${day.date===today?' is-today':''}" aria-label="${escapeHTML(WEEKDAYS[days.indexOf(day)])}, ${escapeHTML(day.date)}${config.compactEmptyDays===true&&!day.items.length?', nincs adás':''}"${day.date===today?' aria-current="date"':''}>`+
      `<header class="sanci-week-day-header"><span>${WEEKDAYS[days.indexOf(day)]}</span><strong>${(list||picker)?escapeHTML(huDate.format(new Date(`${day.date}T12:00:00Z`))):day.date.slice(-2)+'.'}</strong></header>`+
      `<div class="sanci-week-day-events">${day.items.length?(config.order==='desc'?[...day.items].reverse():day.items).map(item=>scheduleCard(item,config,{editor,now})).join(''):config.compactEmptyDays===true&&!picker&&isEmpty?'':'<span class="sanci-week-day-empty">'+(picker?'Erre a napra nincs meghirdetett adás.':'Nincs adás')+'</span>'}</div></section>`).join('')+
    `</div>`)+(isEmpty&&!picker?`<p class="sanci-week-global-empty" role="status">${escapeHTML(empty)}</p>`:'')+(config.showCalendarExport===true?'<p class="sanci-week-export-status" role="status" aria-live="polite"></p>':'')+'</div>';
}
