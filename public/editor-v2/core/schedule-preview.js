import { normalizeScheduleConfig } from './schedule-schema.js?v=20261205-runtime-parity-v1&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&rive=v1';
import {renderScheduleWeek,currentBudapestMonday} from './schedule-week.js?v=20261205-runtime-parity-v1&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1';
import {fetchPublicSchedule,scheduleSourceQuery,renderScheduleList} from './domain-source.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1';

const PREVIEW_ITEMS = Object.freeze([
  {
    id: 'preview-1',
    title: 'Következő stream',
    platform: 'Twitch',
    startsAt: '2026-09-23T15:00:00',
    endsAt: '2026-09-23T17:00:00',
    status: 'scheduled',
    url: 'https://www.twitch.tv/sanci9517',
    notes: 'Editor preview mintaadat'
  },
  {
    id: 'preview-2',
    title: 'Közösségi stream',
    platform: 'YouTube',
    startsAt: '2026-09-25T18:00:00',
    endsAt: null,
    status: 'scheduled',
    url: 'https://www.youtube.com/@sanci9517',
    notes: ''
  }
]);

export function getSchedulePreviewItems(config = {}) {
  const normalized = normalizeScheduleConfig(config);
  let items = PREVIEW_ITEMS.filter((item) => normalized.statuses.includes(item.status));
  if (normalized.platforms.length) {
    items = items.filter((item) => normalized.platforms.includes(item.platform));
  }
  if (normalized.order === 'desc') items = [...items].reverse();
  if (normalized.mode === 'next') items = items.slice(0, 1);
  return items.slice(0, normalized.limit);
}

// Session-local display state only. The site/page/node caller key prevents a
// previous Canvas view from donating data to a different tenant or binding.
// A redraw reuses the already requested projection; only explicit clicks read.
const canvasSources=new Map();
const MAX_PREVIEW_SOURCES=32;
const previewStamp=new Intl.DateTimeFormat('hu-HU',{hour:'2-digit',minute:'2-digit',second:'2-digit',timeZone:'Europe/Budapest'});
function sourceState(scopeKey,query){
  const key=typeof scopeKey==='string'&&scopeKey?JSON.stringify([scopeKey,query]):null;
  if(key&&canvasSources.has(key)){
    const state=canvasSources.get(key);canvasSources.delete(key);canvasSources.set(key,state);return state;
  }
  const state={status:'sample',items:[],lastRead:null,pending:null};
  if(key){canvasSources.set(key,state);while(canvasSources.size>MAX_PREVIEW_SOURCES)canvasSources.delete(canvasSources.keys().next().value);}
  return state;
}

export function renderSchedulePreview(container, config = {}, {scopeKey=null,allowSource=true,fetchImpl=globalThis.fetch,creatorScope}={}) {
  container.replaceChildren();container.classList.add('schedule-preview');delete container.dataset.creatorScheduleState;
  let normalized,query,weekStart;
  try{
    normalized=normalizeScheduleConfig(config);
    weekStart=normalized.mode==='week'?currentBudapestMonday():null;
    query=scheduleSourceQuery(normalized,weekStart);
  }catch{
    const invalid=document.createElement('p');invalid.className='schedule-preview-empty';invalid.setAttribute('role','status');invalid.textContent='Érvénytelen adásrend-beállítás. Javítsd az Inspectorban.';container.append(invalid);return;
  }
  const state=allowSource?sourceState(scopeKey,query):sourceState(null,query);
  const header=document.createElement('div');header.className='schedule-preview-header';
  const title=document.createElement('strong');title.textContent='Adásrend';
  const badge=document.createElement('span');badge.textContent='ELŐNÉZET';if(!normalized.hideHeading||normalized.mode==='week')header.append(title);header.append(badge);container.append(header);
  const status=document.createElement('p');status.className='schedule-preview-notes';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const refresh=document.createElement('button');refresh.type='button';refresh.className='schedule-preview-source-refresh';refresh.style.minHeight='44px';refresh.style.cursor='pointer';refresh.style.marginBottom='8px';refresh.style.touchAction='manipulation';refresh.style.pointerEvents='auto';for(const type of ['pointerdown','pointermove','pointerup','pointercancel','dblclick'])refresh.addEventListener(type,event=>event.stopPropagation());refresh.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' ')event.stopPropagation()});
  const content=document.createElement('div');content.className='schedule-preview-source-content';
  container.append(status);if(allowSource)container.append(refresh);container.append(content);
  const sourceLabel=creatorScope?'Saját munkatér adásrendje':'Nyilvános adatforrás';
  const artworkPaths=html=>creatorScope
    ?html.replace(/src="\/media\/([0-9a-f-]{36})"/g,`src="${creatorScope}/media?id=$1"`)
    :html;
  const paint=()=>{
    const stale=state.lastRead instanceof Date&&Date.now()-state.lastRead.getTime()>=60_000;
    container.dataset.schedulePreviewState=stale?'stale':state.status;
    if(stale||state.status==='sample')delete container.dataset.creatorScheduleState;else container.dataset.creatorScheduleState=state.status==='error'?'unavailable':state.status;
    const sample=state.status==='sample';
    const loading=state.status==='loading';
    container.setAttribute('aria-busy',String(loading));
    refresh.disabled=loading;
    refresh.textContent=sample?'Valós adásrend betöltése':loading?'Betöltés…':state.status==='error'?'Újrapróbálás':'Valós adásrend frissítése';
    status.textContent=sample?'Szerkezeti minta — nem valós adások.':loading?'Az adásrend betöltése…':state.status==='error'?'Az adásrend forrása most nem érhető el. Nem jelenítünk meg helyette mintaadatot.':`${stale?'Korábban lekért adat':sourceLabel} · lekérve: ${previewStamp.format(state.lastRead)} (Budapest)`;
    if(!allowSource&&sample)status.textContent='Szerkezeti minta — ebben a nézetben rejtett elem, nem kérünk le adatot.';
    content.replaceChildren();
    if(loading||state.status==='error')return;
    const items=sample?getSchedulePreviewItems(normalized):state.items;
    if(normalized.mode==='week'){
      content.innerHTML=artworkPaths(renderScheduleWeek(sample?[]:items,weekStart,normalized,undefined,{editor:true}));
      content.querySelectorAll('[data-schedule-week-action]').forEach(button=>{button.disabled=true});
      // Canvas links are inert even after explicit real-source preview.
      content.querySelectorAll('a[href]').forEach(anchor=>{anchor.removeAttribute('href');anchor.removeAttribute('target');anchor.removeAttribute('rel')});
    }else content.innerHTML=artworkPaths(renderScheduleList(items,normalized,{editor:true}));
  };
  refresh.onclick=event=>{
    event.stopPropagation();if(state.pending)return;
    state.status='loading';state.items=[];state.lastRead=null;paint();
    const pending=fetchPublicSchedule(normalized,weekStart,{fetchImpl}).then(items=>{
      state.items=items;state.status=items.length?'ready':'empty';state.lastRead=new Date();
    }).catch(()=>{state.status='error';state.items=[];state.lastRead=null;}).finally(()=>{
      state.pending=null;if(container.isConnected){paint();refresh.focus({preventScroll:true})}
    });
    state.pending=pending;
  };
  if(state.pending)state.pending.then(()=>{if(container.isConnected)paint()});
  paint();
}
