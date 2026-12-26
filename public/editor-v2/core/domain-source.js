/* EDT-020 — explicit read boundaries for Editor domain-owned blocks.
 * Page Model config is never a cache or an authorization credential. These
 * routes are fixed same-origin public projections; no provider SDK or token.
 */
import {normalizeScheduleConfig,SCHEDULE_LIMIT_MAX,SCHEDULE_STATUSES,SCHEDULE_STATUS_LABELS} from './schedule-schema.js?v=20261205-runtime-parity-v1&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&rive=v1';
import {currentBudapestMonday,mondayOf,isScheduleCalendarExportable} from './schedule-week.js?v=20261205-runtime-parity-v1&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1';
import {scheduleStartEpoch} from './schedule-time.js';
import {safePublishedMediaUrl} from './element-content.js?v=20261222-res013-font-registry-v2';

export const DOMAIN_BLOCK_SOURCES=Object.freeze({
  schedule:Object.freeze({owner:'SCHEDULE',source:'schedule_items',version:1,endpoint:'/api/public/schedule',readPolicy:'visible-public-projection',canvas:'explicit-read'}),
  live:Object.freeze({owner:'LIVE',source:'twitch-connected-channel',version:1,endpoint:'/api/public/creator-live',readPolicy:'published-visible-binding-click',canvas:'structure-only'}),
  streamcount:Object.freeze({owner:'LIVE',source:'twitch-connected-channel',version:1,endpoint:'/api/public/creator-live',readPolicy:'published-visible-binding-click',canvas:'structure-only'}),
  followers:Object.freeze({owner:'LIVE',source:'twitch-approved-aggregate',version:1,endpoint:'/api/public/creator-live',readPolicy:'published-visible-binding-click',canvas:'structure-only'}),
  subs:Object.freeze({owner:'LIVE',source:'twitch-approved-aggregate',version:1,endpoint:'/api/public/creator-live',readPolicy:'published-visible-binding-click',canvas:'structure-only'})
});
export const domainBlockSource=type=>typeof type==='string'&&Object.hasOwn(DOMAIN_BLOCK_SOURCES,type)?DOMAIN_BLOCK_SOURCES[type]:null;

// A query is keyed on the actual owner read rather than display flags, so two
// blocks with the same source filters can reuse a response without conflating
// their own title, artwork or layout settings.
export function scheduleSourceQuery(config={},weekStart){
  const cfg=normalizeScheduleConfig(config);
  const query=new URLSearchParams({mode:cfg.mode,limit:String(cfg.limit),statuses:[...cfg.statuses].sort().join(','),order:cfg.order});
  if(cfg.platforms.length)query.set('platforms',[...cfg.platforms].sort().join(','));
  if(cfg.mode==='week'){
    const monday=weekStart??currentBudapestMonday();
    if(mondayOf(monday)!==monday)throw Error('INVALID_SCHEDULE_WEEK');
    query.set('weekStart',monday);
  }
  return query.toString();
}
export const scheduleSourceKey=scheduleSourceQuery;

const MEDIA_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const text=(value,max,{empty=false}={})=>typeof value==='string'&&value.length<=max&&(empty||value.trim())&&!/[\u0000\u007f]/u.test(value)?value:'';
const normalizedTimestamp=value=>typeof value==='string'?value.trim().replace(/^(\d{4}-\d{2}-\d{2}) /,'$1T'):'';
const validTimestamp=value=>scheduleStartEpoch(normalizedTimestamp(value))!==null;
const fullDate=new Intl.DateTimeFormat('hu-HU',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Europe/Budapest'});
export function formatScheduleSourceDate(value){
  const time=scheduleStartEpoch(normalizedTimestamp(value));
  return time===null?'':fullDate.format(new Date(time));
}
export function scheduleArtworkSource(value){return typeof value==='string'&&MEDIA_ID.test(value)?'/media/'+value.toLowerCase():'';}
export function schedulePublicLink(value){return typeof value==='string'&&value.length<=500?safePublishedMediaUrl(value):'';}

// Fail closed for a malformed *required* public projection rather than
// silently presenting bad data as a truthful empty schedule. Optional images,
// links and end-times degrade independently. Unknown keys never survive.
export function projectScheduleItems(data,config={}){
  const cfg=normalizeScheduleConfig(config),limit=Math.min(cfg.limit,SCHEDULE_LIMIT_MAX,cfg.mode==='next'?1:SCHEDULE_LIMIT_MAX);
  if(!Array.isArray(data)||data.length>limit)throw Error('INVALID_SCHEDULE_PROJECTION');
  const ids=new Set();
  return data.map(row=>{
    if(!row||typeof row!=='object'||Array.isArray(row))throw Error('INVALID_SCHEDULE_PROJECTION');
    const id=text(row.id,500),title=text(row.title,512),platform=text(row.platform,40),status=row.status;
    if(!id||ids.has(id)||!title||!platform||!SCHEDULE_STATUSES.includes(status)||!cfg.statuses.includes(status)||cfg.platforms.length&&!cfg.platforms.includes(platform)||!validTimestamp(row.startsAt))throw Error('INVALID_SCHEDULE_PROJECTION');
    ids.add(id);
    const start=normalizedTimestamp(row.startsAt),end=normalizedTimestamp(row.endsAt);
    const artwork=scheduleArtworkSource(row.imageAssetId);
    return {id,title,platform,startsAt:start,endsAt:validTimestamp(end)&&scheduleStartEpoch(end)>scheduleStartEpoch(start)?end:null,status,url:schedulePublicLink(row.url)||null,notes:text(row.notes,500,{empty:true}),imageAssetId:artwork?artwork.slice('/media/'.length):null};
  });
}

// Explicit, bounded, abortable, no-store read. Callers handle local errors and
// stale/disconnected view lifecycles; no autonomous polling/retry is added.
export async function fetchPublicSchedule(config={},weekStart,{fetchImpl=globalThis.fetch,signal}={}){
  const cfg=normalizeScheduleConfig(config),query=scheduleSourceQuery(cfg,weekStart);
  const timeout=AbortSignal.timeout(12_000),combined=signal?AbortSignal.any([signal,timeout]):timeout;
  const response=await fetchImpl(DOMAIN_BLOCK_SOURCES.schedule.endpoint+'?'+query,{cache:'no-store',credentials:'omit',signal:combined,headers:{Accept:'application/json'}});
  if(!response.ok)throw Error('UNAVAILABLE_SCHEDULE_SOURCE');
  const payload=await response.json();
  if(payload?.ok!==true)throw Error('UNAVAILABLE_SCHEDULE_SOURCE');
  return projectScheduleItems(payload.data,cfg);
}


const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
/** The Editor data preview and public list use identical status/time/artwork
 * rendering, with inert links in the Canvas. The public projection is always
 * text/known media paths; no server-controlled markup becomes HTML. */
export function renderScheduleList(items,config={}, {editor=false,now=Date.now()}={}){
  const cfg=normalizeScheduleConfig(config),prefix=editor?'schedule-preview':'visual-schedule';
  if(!items.length)return `<div class="${prefix}-empty" role="status">${esc(cfg.emptyText)}</div>`;
  const cards=items.map(item=>{
    let html='';
    const artwork=cfg.showArtwork?scheduleArtworkSource(item.imageAssetId):'';
    const horizontal=cfg.mode==='next'&&cfg.nextCardLayout==='horizontal';
    if(artwork&&!horizontal)html+=`<img class="${prefix}-artwork" src="${artwork}" alt="" loading="lazy" decoding="async" style="display:block;width:100%;max-height:180px;object-fit:cover;border-radius:8px;margin-bottom:8px">`;
    if(cfg.showTitle)html+=`<strong class="${prefix}-title">${esc(item.title)}</strong>`;
    const meta=[];
    if(cfg.showPlatform)meta.push(`<span>${esc(item.platform)}</span>`);
    if(cfg.showTime){const date=formatScheduleSourceDate(item.startsAt);if(date)meta.push(`<time datetime="${esc(item.startsAt)}">${esc(date)}</time>`);}
    if(cfg.showEndTime&&item.endsAt){const date=formatScheduleSourceDate(item.endsAt);if(date)meta.push(`<time datetime="${esc(item.endsAt)}">${esc(date)}</time>`);}
    if(meta.length)html+=`<div class="${prefix}-meta">${meta.join('')}</div>`;
    if(cfg.showStatus)html+=`<span class="${prefix}-status">${esc(SCHEDULE_STATUS_LABELS[item.status]??item.status)}</span>`;
    if(cfg.showNotes&&item.notes)html+=`<p class="${prefix}-notes">${esc(item.notes)}</p>`;
    const url=cfg.showLink?schedulePublicLink(item.url):'';
    if(url)html+=editor?`<span class="${prefix}-link">Megnyitás (publikált nézet)</span>`:`<a class="${prefix}-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Megnyitás</a>`;
    if(cfg.showCalendarExport&&isScheduleCalendarExportable(item,now))html+=`<button type="button" class="sanci-week-export" data-schedule-event-export="${esc(item.id)}"${editor?' disabled':''}>Naptárba mentem</button>`;
    if(horizontal){
      const cover=artwork?`<img class="${prefix}-artwork" src="${artwork}" alt="" loading="lazy" decoding="async" style="display:block;width:100%;aspect-ratio:2/3;object-fit:cover;border-radius:8px">`:'';
      const style=cover?'display:grid;grid-template-columns:minmax(0,min(34%,120px)) minmax(0,1fr);align-items:center;gap:12px;':'display:block;';
      return `<article class="${prefix}-card" data-schedule-next-layout="horizontal" style="${style}min-width:0">${cover}<div style="min-width:0;overflow-wrap:anywhere">${html}</div></article>`;
    }
    return `<article class="${prefix}-card">${html}</article>`;
  }).join('');
  return editor?`<div class="${prefix}-list">${cards}</div>`:cards;
}
