import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeChatbotTimer, previewChatbotTimerSchedule, nextChatbotTimerOccurrence } from '../src/core/chatbot-timers.ts';
import { simulateDraft, compileDraft, syntheticIdentity } from '../src/core/chatbot-workspace.ts';
const utc=Date.parse, now=utc('2026-03-28T12:00:00Z');
const timer=(id,change={})=>{
  const t=normalizeChatbotTimer({id,revision:1,enabled:true,timezone:'Europe/Budapest',schedule:{kind:'interval',anchorAt:now,intervalSeconds:60},rotation:{mode:'sequential',items:[{id:'one',kind:'text',value:'Szia!'}]},...change});
  assert.ok(t);return t;
};
const interval=(id,delta=0,step=60,change={})=>timer(id,{schedule:{kind:'interval',anchorAt:now+delta,intervalSeconds:step},...change});
const preview=(timers,stamp=now,sample='unknown')=>{const p=previewChatbotTimerSchedule(timers,stamp,sample);assert.equal(p.ok,true);return p;};
const byId=(p,id)=>p.timers.find(t=>t.id===id);
const draft=timers=>({prefix:'!',commands:[],timers,flows:[],moderation:{mode:'dry-run',allowUserIds:[],rules:[]}});

test('P1.2 schedule preview bounds intervals, exact/near collision counts and does not backfill',()=>{
 const raw=[...Array.from({length:10},(_,i)=>interval('peer-'+i)),interval('disabled',0,60,{enabled:false}),interval('ends',0,60,{endAt:now+60_000}),interval('future',8*86400000)];
 const snapshot=structuredClone(raw),p=preview(raw);
 assert.equal(p.horizonUntil,now+7*86400000);assert.equal(p.spacingSeconds,50);assert.equal(p.perTimerLimit,4);assert.equal(p.simulationOnly,true);
 assert.deepEqual(p.timers[0].occurrences.map(x=>x.at),[1,2,3,4].map(x=>now+x*60_000));
 assert.ok(p.timers[0].hasMore);assert.deepEqual(p.timers[0].occurrences[0],{at:now+60_000,conditions:[],sameTime:9,nearby:0,peerIds:['peer-1','peer-2','peer-3']});
 assert.equal(byId(p,'disabled').occurrences[0].sameTime,0);assert.deepEqual(byId(p,'disabled').occurrences[0].conditions,['disabled']);
 assert.equal(byId(p,'ends').emptyReason,'no-future-occurrence');assert.equal(byId(p,'future').nextOutsideHorizon,now+8*86400000);
 assert.equal(byId(p,'future').emptyReason,'outside-horizon');assert.deepEqual(raw,snapshot);
});
test('collision includes unlisted interval repetitions against far calendar slots, with exactly 50 seconds included',()=>{
 const late=utc('2026-03-30T06:00:00Z'),once=timer('late',{schedule:{kind:'once',localDate:'2026-03-30',minuteOfDay:480}});
 const p=preview([once,interval('hidden-exact',0),interval('boundary',late-now+50_000,300),interval('clear',late-now+50_001,300)]);
 assert.deepEqual(byId(p,'late').occurrences[0],{at:late,conditions:[],sameTime:1,nearby:1,peerIds:['hidden-exact','boundary']});
 assert.ok(byId(p,'hidden-exact').occurrences.every(x=>x.at<late));
});
test('calendar preview obeys DST gaps and earliest fold, preserves start/end bounds, UTC intervals',()=>{
 const weekly=timer('weekly',{schedule:{kind:'weekly',weekdays:[0],minuteOfDay:150}}),once=timer('once',{schedule:{kind:'once',localDate:'2026-03-29',minuteOfDay:150}}),daily=timer('daily',{schedule:{kind:'weekly',weekdays:[0,1,2,3,4,5,6],minuteOfDay:150}}),i=interval('utc',0,86400);
 const p=preview([weekly,once,daily,i]);
 assert.equal(byId(p,'weekly').emptyReason,'outside-horizon');assert.equal(byId(p,'weekly').nextOutsideHorizon,utc('2026-04-05T00:30:00Z'));
 assert.equal(byId(p,'once').emptyReason,'dst-gap');assert.equal(byId(p,'daily').occurrences[0].at,utc('2026-03-30T00:30:00Z'));
 assert.equal(byId(p,'utc').occurrences[0].at,now+86400000);
 const fold=utc('2026-10-25T00:00:00Z'),f=preview([daily],fold);
 assert.deepEqual(f.timers[0].occurrences.map(x=>x.at),[utc('2026-10-25T00:30:00Z'),utc('2026-10-26T01:30:00Z'),utc('2026-10-27T01:30:00Z'),utc('2026-10-28T01:30:00Z')]);
 assert.equal(f.timers[0].occurrences[0].at,nextChatbotTimerOccurrence(daily,fold).scheduledAt);
});
test('sample includes dynamic unknown/live/offline, quiet hours, activity threshold and game condition warnings',()=>{
 const t=interval('condition',60_000,3600,{livePolicy:'live-only',quietHours:{startMinute:780,endMinute:900},activity:{windowSeconds:300,minMessages:5,minContributors:3},gameIds:['123'],cooldownSeconds:60,maxLatenessSeconds:120});
 const offline=interval('offline',0,60,{livePolicy:'offline-only',gameIds:['123']});
 const p=preview([t,offline]);assert.deepEqual(byId(p,'condition').occurrences[0].conditions,['quiet-hours','live-required','game-unavailable','activity-unavailable']);
 assert.deepEqual(byId(p,'condition').activity,{windowSeconds:300,minMessages:5,minContributors:3});assert.equal(byId(p,'condition').cooldownSeconds,60);assert.equal(byId(p,'condition').maxLatenessSeconds,120);
 assert.deepEqual(byId(p,'offline').occurrences[0].conditions,['offline-required','game-offline-conflict']);
 assert.deepEqual(preview([t],now,'live').timers[0].occurrences[0].conditions,['quiet-hours','game-unavailable','activity-unavailable']);
 assert.deepEqual(preview([offline],now,'offline').timers[0].occurrences[0].conditions,['game-offline-conflict']);
});
test('max 30 timers/120 output and invalid/duplicate inputs fail closed',()=>{
 const list=Array.from({length:30},(_,i)=>interval('x'+i));assert.equal(preview(list).timers.flatMap(t=>t.occurrences).length,120);
 assert.deepEqual(previewChatbotTimerSchedule([...list,interval('extra')],now,'unknown'),{ok:false,reason:'invalid-timers'});
 assert.deepEqual(previewChatbotTimerSchedule([list[0],list[0]],now,'unknown'),{ok:false,reason:'invalid-timers'});
 assert.deepEqual(previewChatbotTimerSchedule([{...list[0],timezone:'Unknown/Zone'}],now,'unknown'),{ok:false,reason:'invalid-timers'});
 assert.deepEqual(previewChatbotTimerSchedule(list,NaN,'unknown'),{ok:false,reason:'invalid-context'});
 assert.deepEqual(previewChatbotTimerSchedule(list,now,'bad'),{ok:false,reason:'invalid-context'});
});
test('normal simulation is unchanged; two compiled tenant drafts sharing ids never share preview peers or channel state',()=>{
 const a=[interval('shared'),interval('a-secret')],b=[interval('shared'),interval('b-secret',0,60,{enabled:false})];
 const first=simulateDraft(draft(a),'site-default',2,'!hello',[],'unknown',now),second=simulateDraft(draft(b),'site-preview-b',2,'!hello',[],'unknown',now);
 assert.equal(first.ok,true);assert.equal(second.ok,true);assert.equal('timerSchedulePreview' in first,false);assert.equal('timerSchedulePreview' in second,false);
 const ca=compileDraft(draft(a),syntheticIdentity('site-default'),2),cb=compileDraft(draft(b),syntheticIdentity('site-preview-b'),2);assert.ok(ca.ok&&cb.ok);
 const x=preview(ca.draft.timers),y=preview(cb.draft.timers);
 assert.deepEqual(x.timers[0].occurrences[0].peerIds,['a-secret']);assert.deepEqual(y.timers[0].occurrences[0].peerIds,[]);
 assert.doesNotMatch(JSON.stringify(y),/a-secret|site-default|channelId|Szia!/);
});
test('30 calendar timer workload is constrained to 10 per page with explicit incomplete collision counts',()=>{
 const raw=Array.from({length:30},(_,i)=>timer('calendar-'+i,{schedule:{kind:'weekly',weekdays:[0,1,2,3,4,5,6],minuteOfDay:150}}));
 for(let page=0;page<3;page++){
  const p=previewChatbotTimerSchedule(raw,now,'unknown',page);assert.ok(p.ok);assert.equal(p.calendarPageCount,3);assert.equal(p.calendarTotal,30);assert.equal(p.collisionComplete,false);assert.equal(p.calendarPage,page);
  assert.equal(p.timers.flatMap(t=>t.occurrences).length,40);assert.equal(p.timers.filter(t=>t.emptyReason==='calendar-page-excluded').length,20);
  const first=p.timers[page*10];assert.equal(first.occurrences[0].sameTime,9);assert.ok(first.occurrences[0].peerIds.every(id=>Number(id.slice(9))>=page*10&&Number(id.slice(9))<(page+1)*10));
 }
 assert.deepEqual(previewChatbotTimerSchedule(raw,now,'unknown',3),{ok:false,reason:'invalid-context'});
 assert.deepEqual(previewChatbotTimerSchedule(raw.slice(0,10),now,'unknown',1),{ok:false,reason:'invalid-context'});
 const mix=[...raw.slice(0,29),interval('interval')],mixed=previewChatbotTimerSchedule(mix,now,'unknown',2);
 assert.ok(mixed.ok);assert.equal(mixed.timers.at(-1).occurrences.length,4);assert.equal(mixed.timers.filter(x=>x.emptyReason==='calendar-page-excluded').length,20);
});

test('standalone panel DOM contract: explicit same-origin read-only paging, private draft labels only, stale/revoked/forged clear',async()=>{
 const {runInNewContext}=await import('node:vm');const {readFile}=await import('node:fs/promises');
 const source=await readFile(new URL('../public/assets/admin-chatbot-timer-preview.js',import.meta.url),'utf8');
 class Node {
  constructor(tag,id){this.tag=tag;this.id=id;this.value='';this.disabled=false;this.children=[];this.handlers=new Map();this.text='';}
  set textContent(x){this.text=String(x);this.children=[];}get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
  append(...children){this.children.push(...children);}replaceChildren(...children){this.children=children;this.text='';}
  addEventListener(type,fn){this.handlers.set(type,fn);}async fire(type,detail){return this.handlers.get(type)?.({type,detail,target:this});}setAttribute(){}
 }
 const fixture=(site,tenant)=>{
  const root=new Node('main'),editor=new Node('textarea','draft'),save=new Node('button','save'),anchor=new Node('div',tenant?'tenant-timer-list':'timer-agenda');root.append(editor,save,anchor);anchor.after=node=>root.append(node);
  const list=[interval('shared',0,60,{rotation:{mode:'sequential',items:[{id:'one',kind:'text',value:'Privát '+site+' <img>'}]}}),...Array.from({length:11},(_,i)=>timer('calendar-'+i,{schedule:{kind:'weekly',weekdays:[0,1,2,3,4,5,6],minuteOfDay:150}}))];editor.value=JSON.stringify(draft(list));
  const search=(n,id)=>n.id===id?n:n.children.map(c=>search(c,id)).find(Boolean),events=new Map(),lifecycle=new Map(),calls=[];let hold=null,denied=false,forged=false;
  const document={readyState:'complete',getElementById:id=>search(root,id),createElement:tag=>new Node(tag),addEventListener:(type,fn)=>events.set(type,fn),dispatchEvent:e=>events.get(e.type)?.(e)};
  const fetch=async(path,opts)=>{
   assert.equal(path,'/api/admin/chatbot/simulate');assert.equal(opts.credentials,'same-origin');assert.equal(opts.cache,'no-store');assert.equal(opts.method,'POST');const body=JSON.parse(opts.body);calls.push(body);
   assert.deepEqual(Object.keys(body),['revision','draft','text','badges','liveStatus','timerPreviewPage']);assert.equal(body.revision,1);assert.equal(body.text,'!timerschedulepreview');assert.deepEqual(body.badges,[]);
   const p=previewChatbotTimerSchedule(body.draft.timers,now,body.liveStatus,body.timerPreviewPage);assert.ok(p.ok);if(hold)await hold;if(denied)return {status:403,ok:false};
   if(forged){p.timers[0].occurrences[0].peerIds=['unowned'];p.timers[0].occurrences[0].nearby=1;}
   return {status:200,ok:true,json:async()=>({ok:true,data:{simulationOnly:true,timerSchedulePreview:p}})};
  };
  runInNewContext(source,{document,window:{addEventListener:(t,fn)=>lifecycle.set(t,fn)},fetch,Intl,Date,JSON,CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail;}},MutationObserver:class{constructor(fn){this.fn=fn;}observe(){}}});
  const get=id=>document.getElementById('chatbot-timer-schedule-'+id);events.get('chatbot-status')({detail:{draftRevision:1}});
  return {editor,calls,get,events,lifecycle,deny:()=>{denied=true;},forge:()=>{forged=true;},hold(){let release;hold=new Promise(r=>release=r);return ()=>{release();hold=null;};},root};
 };
 const a=fixture('tenant-a',false),b=fixture('tenant-b',true);assert.equal(a.calls.length,0);assert.equal(b.calls.length,0);
 await a.get('run').fire('click');await b.get('run').fire('click');assert.match(a.get('results').textContent,/Privát tenant-a/);assert.doesNotMatch(a.get('results').textContent,/Privát tenant-b/);assert.match(b.get('results').textContent,/Privát tenant-b/);assert.match(b.get('results').textContent,/Részleges ütközésvizsgálat: 1\/2/);
 assert.equal(b.get('page').children.length,2);b.get('page').value='1';await b.get('page').fire('change');assert.equal(b.get('results').textContent,'');b.get('live').value='live';await b.get('live').fire('change');await b.get('run').fire('click');assert.match(b.get('results').textContent,/Részleges ütközésvizsgálat: 2\/2/);assert.equal(b.calls.at(-1).timerPreviewPage,1);assert.equal(b.calls.at(-1).liveStatus,'live');
 const release=a.hold();const pending=a.get('run').fire('click');const changed=JSON.parse(a.editor.value);changed.timers[0].rotation.items[0].value='Új';a.editor.value=JSON.stringify(changed);await a.editor.fire('input');release();await pending;assert.equal(a.get('results').textContent,'');assert.match(a.get('status').textContent,/piszkozat változott/);
 await a.get('run').fire('click');assert.match(a.get('results').textContent,/Új/);a.forge();await a.get('run').fire('click');assert.equal(a.get('results').textContent,'');assert.match(a.get('status').textContent,/nem igazolható/);
 b.deny();await b.get('run').fire('click');assert.equal(b.get('results').textContent,'');assert.equal(b.get('run').disabled,true);a.lifecycle.get('pagehide')();assert.equal(a.get('run').disabled,true);
});

test('exact title guard is explicitly unverified in any simulation sample, never leaks or assumes actual title',()=>{
 const title='Exact private title',t=interval('title',0,60,{titleEquals:title}),off=interval('off',0,60,{titleEquals:title,livePolicy:'offline-only'});
 for(const sample of ['live','offline','unknown']){
  const p=preview([t,off],now,sample);assert.ok(byId(p,'title').occurrences.every(row=>row.conditions.includes('title-unavailable')));
  assert.ok(byId(p,'off').occurrences.every(row=>row.conditions.includes('title-offline-conflict')));assert.doesNotMatch(JSON.stringify(p),/Exact private title/);
 }
});
