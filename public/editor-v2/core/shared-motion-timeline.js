// EDT-040: a finite editor-only multi-node timeline. No model or persistence
// writes; existing validated responsive keyframes and native WAAPI are reused.
import {MOTION_KEYFRAME_LIMITS,motionTimelineTracks,resolveMotionKeyframes,validateMotionTimeline,playMotionKeyframes,motionActiveDuration,motionTimelineMarkers,patchPageMotionChain,resolvePageMotionChain,MOTION_CHAIN_LIMITS} from './motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';

export const SHARED_MOTION_ZOOMS=Object.freeze([1,2,4,8]);
const MAX_TOTAL=MOTION_KEYFRAME_LIMITS.maxDelay+MOTION_KEYFRAME_LIMITS.maxDuration;
const ownNode=(page,id)=>typeof id==='string'&&Object.hasOwn(page?.nodes||{},id)&&page.nodes[id]?.id===id?page.nodes[id]:null;
function ancestry(page,node){
  const indices=[],seen=new Set();
  while(node.id!==page.rootId){
    if(seen.has(node.id)||seen.size>=128)return null;
    seen.add(node.id);
    const parent=ownNode(page,node.parentId),children=parent?.children;
    if(!Array.isArray(children))return null;
    const index=children.indexOf(node.id);
    if(index<0||children.lastIndexOf(node.id)!==index)return null;
    indices.unshift(index);node=parent;
  }
  return node.type==='root'?indices:null;
}
function comparePaths(a,b){
  for(let i=0;i<Math.min(a.length,b.length);i++)if(a[i]!==b[i])return a[i]-b[i];
  return a.length-b.length;
}
export function deriveSharedMotionTimeline({page,selection,device,isVisible=()=>true}={}){
  const fail=reason=>({pageId:page?.id??null,device,rows:[],duration:0,reason});
  const ids=selection?.ids;
  if(!page||!['desktop','tablet','mobile'].includes(device)||!Array.isArray(ids)||ids.length<2||ids.length>MOTION_KEYFRAME_LIMITS.maxNodes||new Set(ids).size!==ids.length)return fail('Válassz 2–64 érvényes elemet a közös idővonalhoz.');
  const rows=[];
  for(const id of ids){
    const node=ownNode(page,id),path=node&&id!==page.rootId?ancestry(page,node):null;
    if(!path)return fail('A kijelölés vagy a réteghierarchia már nem érvényes.');
    if(!isVisible(id))return fail('A közös előnézethez minden kijelölt elemnek láthatónak kell lennie az aktuális nézetben.');
    const {timeline,source,inherited}=resolveMotionKeyframes(node,device);
    if(!timeline)return fail('Minden kijelölt elemhez szükséges egy alkalmazott, érvényes egyéni idővonal.');
    const copied=structuredClone(timeline),activeTracks=motionTimelineTracks(copied).filter(track=>copied.frames.some(frame=>frame[track.key]!==track.neutral)).map(track=>track.label);
    rows.push({id,label:typeof node.name==='string'&&node.name.trim()?node.name:id,path,timeline:copied,source,inherited,activeTracks,
      start:copied.delay,end:copied.delay+motionActiveDuration(copied),
      markers:motionTimelineMarkers(copied)});
  }
  rows.sort((a,b)=>comparePaths(a.path,b.path));
  return {pageId:page.id,device,rows,duration:Math.max(...rows.map(row=>row.end)),reason:''};
}
// Produce a single atomic batch from local row retiming only. The applied
// timeline identity, source scope, topology, all track values, playback and
// segment curves must still match. No cross-row or stale snapshot mutation.
export function planSharedMotionRetiming(model,current,staged,{canEditNode=()=>false}={}){
  const fail=reason=>({actions:[],reason});
  if(!(staged instanceof Map)||!staged.size||staged.size>MOTION_KEYFRAME_LIMITS.maxNodes||!model||model.reason)return fail('Nincs alkalmazható módosítás.');
  const actual=deriveSharedMotionTimeline(current);
  if(actual.reason||actual.pageId!==model.pageId||actual.device!==model.device||actual.rows.length!==model.rows.length||
      actual.rows.some((row,index)=>row.id!==model.rows[index].id||row.source!==model.rows[index].source||JSON.stringify(row.timeline)!==JSON.stringify(model.rows[index].timeline)))return fail('A közös idővonal időközben megváltozott.');
  const actions=[];
  for(const [id,value] of staged){
    const row=actual.rows.find(row=>row.id===id);
    if(!row||!canEditNode(id))return fail('A kijelölt réteg már nem szerkeszthető.');
    try{
      validateMotionTimeline(value);
      if(value.frames.length!==row.timeline.frames.length)return fail('A kulcskockák száma megváltozott.');
      const allowed=structuredClone(row.timeline);
      for(let index=1;index<allowed.frames.length-1;index++)allowed.frames[index].offset=value.frames[index].offset;
      if(JSON.stringify(allowed)!==JSON.stringify(value))return fail('Csak a köztes kulcskockák pozíciója módosítható.');
      if(JSON.stringify(row.timeline)!==JSON.stringify(value))actions.push({type:'motion.keyframes.set',payload:{nodeId:id,device:actual.device,value:structuredClone(value)}});
    }catch{return fail('Érvénytelen idővonal-módosítás.');}
  }
  return actions.length?{actions,reason:''}:fail('Nincs alkalmazható módosítás.');
}
// Local sequence planning for a common one-shot load clock. No source-node
// links, arbitrary events, callbacks or timing inferred from other triggers.
// Apply keeps each authored timeline intact except its absolute delay.
export const SHARED_MOTION_SEQUENCE_LIMITS=Object.freeze({maxRows:8,maxGap:200});
export function planSharedMotionSequence(model,current,gap,{canEditNode=()=>false}={}){
 const fail=reason=>({actions:[],rows:[],reason});
 if(!model||model.reason||!Number.isInteger(gap)||gap<0||gap>SHARED_MOTION_SEQUENCE_LIMITS.maxGap)return fail('A szünet 0–200 ms közötti egész szám legyen.');
 const actual=deriveSharedMotionTimeline(current);
 if(actual.reason||actual.pageId!==model.pageId||actual.device!==model.device||actual.rows.length!==model.rows.length||
    actual.rows.some((row,index)=>row.id!==model.rows[index].id||row.source!==model.rows[index].source||JSON.stringify(row.timeline)!==JSON.stringify(model.rows[index].timeline)))return fail('A közös idővonal időközben megváltozott.');
 if(actual.rows.length>SHARED_MOTION_SEQUENCE_LIMITS.maxRows)return fail('Egyszerre 2–8 sávot lehet sorrendbe rendezni.');
 if(actual.rows.some(row=>row.timeline.trigger!=='on-load'))return fail('Sorrendbe rendezés csak közös, egyszeri betöltéskor induló idővonalakkal használható. Más triggerek időpontja nem kiszámítható.');
 if(actual.rows.some(row=>!canEditNode(row.id)))return fail('Minden kijelölt sávnak szerkeszthetőnek kell lennie.');
 let nextStart=actual.rows[0].timeline.delay;const actions=[],rows=[];
 for(const row of actual.rows){
  if(nextStart>MOTION_KEYFRAME_LIMITS.maxDelay)return fail('A sorrend túllépné az 1000 ms-os késleltetési korlátot. Rövidítsd az idővonalakat vagy a szünetet.');
  const value=structuredClone(row.timeline);value.delay=nextStart;
  try{validateMotionTimeline(value);}catch{return fail('A képi effekt nem késleltethető; használj külön idővonalat vagy eseményláncot.');}
  const end=nextStart+motionActiveDuration(value);
  rows.push({id:row.id,label:row.label,start:nextStart,end});
  if(row.timeline.delay!==nextStart)actions.push({type:'motion.keyframes.set',payload:{nodeId:row.id,device:actual.device,value}});
  nextStart=end+gap;
 }
 return {actions,rows,reason:''};
}
// Page-level causal proposal. It changes no timeline or delay and never
// embeds references in copied presets. The selected layer order is explicit.
export function planSharedMotionChain(model,current,{canEditNode=()=>false}={}){
 const fail=reason=>({ids:[],rows:[],reason});
 if(!model||model.reason)return fail('Válassz érvényes sávokat.');
 const actual=deriveSharedMotionTimeline(current);
 if(actual.reason||actual.pageId!==model.pageId||actual.device!==model.device||actual.rows.length!==model.rows.length||
 actual.rows.some((row,index)=>row.id!==model.rows[index].id||row.source!==model.rows[index].source||JSON.stringify(row.timeline)!==JSON.stringify(model.rows[index].timeline)))return fail('A közös idővonal időközben megváltozott.');
 if(actual.rows.length>MOTION_CHAIN_LIMITS.maxNodes||actual.rows.some(row=>!canEditNode(row.id)))return fail('Válassz 2–8 szerkeszthető sávot.');
 const ids=actual.rows.map(row=>row.id),previous=resolvePageMotionChain(current.page,actual.device);
 if(!previous.valid)return fail('Az oldal eseménylánca sérült.');
 if(previous.ids.length&&JSON.stringify(previous.ids)!==JSON.stringify(ids))return fail('Előbb töröld a nézet meglévő eseményláncát az oldal gyökerén, a Haladó fülön.');
 try{patchPageMotionChain(current.page,actual.device,ids);}catch(error){return fail(error.message);}
 return {ids,rows:actual.rows,already:JSON.stringify(previous.ids)===JSON.stringify(ids),reason:''};
}
export function createMotionChainPreview({canRun=()=>true,playTrack=playMotionKeyframes,onChange=()=>{}}={}){
 let session=null;
 function stop(message=''){const old=session;session=null;try{old?.animation?.cancel();}catch{}onChange(message);}
 function start(rows,getElement){
  stop();
  if(!Array.isArray(rows)||rows.length<2||rows.length>MOTION_CHAIN_LIMITS.maxNodes||!canRun())return false;
  const entries=rows.map(row=>({row,element:getElement(row.id)}));
  if(entries.some(entry=>!entry.element?.isConnected)||new Set(entries.map(entry=>entry.element)).size!==entries.length)return false;
  const current={entries,animation:null};session=current;
  function advance(index){
   if(session!==current)return;
   if(!canRun()||entries.some(entry=>!entry.element.isConnected)){stop('A lánc előnézete leállt.');return;}
   if(index===entries.length){stop('Az eseménylánc előnézete befejeződött.');return;}
   const {row,element}=entries[index];let animation;
   try{animation=playTrack(element,row.timeline);}catch{stop('Az effekt nem indítható.');return;}
   if(!animation){stop('Az effekt nem indítható.');return;}
   current.animation=animation;onChange((index+1)+'. sáv: '+row.label);
   animation.finished.then(()=>{if(session!==current||current.animation!==animation)return;current.animation=null;try{animation.cancel();}catch{}advance(index+1);},()=>{if(session===current&&current.animation===animation)stop('A lánc előnézete megszakadt.');});
  }
  advance(0);return session===current;
 }
 return {start,stop,get active(){return Boolean(session)}};
}
const clampTime=(value,duration)=>Number.isFinite(value)?Math.max(0,Math.min(duration,value)):0;
function validModel(model){
  try{
    if(!model||model.reason||!Array.isArray(model.rows)||model.rows.length<2||model.rows.length>MOTION_KEYFRAME_LIMITS.maxNodes||new Set(model.rows.map(row=>row.id)).size!==model.rows.length)return false;
    for(const row of model.rows)validateMotionTimeline(row.timeline);
    return Number.isInteger(model.duration)&&model.duration===Math.max(...model.rows.map(row=>row.timeline.delay+motionActiveDuration(row.timeline)))&&model.duration<=MAX_TOTAL;
  }catch{return false;}
}
const hasEffect=timeline=>motionTimelineTracks(timeline).some(track=>timeline.frames.some(frame=>frame[track.key]!==track.neutral));

/** One shared clock drives paused native animations, so every node observes
 * the exact same absolute currentTime. Each native effect keeps its own
 * delay, duration, easing and fill:none; outside its interval authored styles
 * stay visible. A clock frame never reads computed styles or writes a model.
 */
export function createSharedMotionPreview({requestFrame=cb=>requestAnimationFrame(cb),cancelFrame=id=>cancelAnimationFrame(id),now=()=>performance.now(),
    playTrack=playMotionKeyframes,canRun=()=>true,isCurrent=()=>true,onChange=()=>{}}={}){
  let active=null,frameId=null,state={mode:'idle',time:0,duration:0,message:''};
  const notify=(mode,time,duration,message='')=>{state={mode,time,duration,message};onChange({...state});};
  function clear(){
    if(frameId!==null){cancelFrame(frameId);frameId=null;}
    const session=active;active=null;
    if(session)for(const {animation} of session.entries)try{animation?.cancel();}catch{}
  }
  function stop(message=''){
    const duration=active?.model.duration??state.duration;clear();notify('idle',0,duration,message);
  }
  function fail(message){clear();notify('error',0,state.duration,message);return false;}
  const ready=session=>session&&canRun()&&isCurrent(session.model,session.entries)&&session.entries.every(entry=>entry.element?.isConnected);
  function seekEntries(session,time){
    if(!ready(session))return fail('A kijelölés, nézet vagy mozgásbeállítás megváltozott; az előnézet leállt.');
    try{
      session.time=clampTime(time,session.model.duration);
      for(const {animation,filter} of session.entries)if(animation){if(filter&&animation.playState==='idle')return fail('A képi effekt megszakadt. Az álló vászon megmarad.');animation.currentTime=session.time;}
      return true;
    }catch{return fail('Az idővonal pozíciója nem állítható be. A statikus tartalom megmarad.');}
  }
  function tick(session){
    frameId=null;if(active!==session||!session.playing)return;
    const time=clampTime(now()-session.startedAt,session.model.duration);
    if(!seekEntries(session,time))return;
    if(time>=session.model.duration){const duration=session.model.duration;clear();notify('ended',duration,duration);return;}
    notify('playing',time,session.model.duration);frameId=requestFrame(()=>tick(session));
  }
  function start(model,getElement,{time=0,play=true}={}){
    clear();state={mode:'idle',time:0,duration:model?.duration||0,message:''};
    if(!validModel(model)||!canRun())return fail('A közös előnézet most nem indítható.');
    const entries=[];
    // Validate all live targets before starting a single effect.
    for(const row of model.rows){
      const element=getElement(row.id);
      if(!element?.isConnected||entries.some(entry=>entry.element===element))return fail('A kijelölt vászonelemek már nem érhetők el.');
      entries.push({id:row.id,element,animation:null});
    }
    const session={model,entries,time:0,playing:false,startedAt:0};
    active=session;
    if(!ready(session))return fail('A kijelölés vagy a nézet megváltozott.');
    try{
      for(let index=0;index<entries.length;index++){
        const timeline=model.rows[index].timeline;
        if(!hasEffect(timeline))continue;
        const animation=playTrack(entries[index].element,timeline,model.device);
        if(!animation)return fail('Egy kijelölt elem előnézete nem játszható le. A statikus tartalom megmarad.');
        entries[index].animation=animation;entries[index].filter=Boolean(timeline.decoration);animation.finished?.catch(()=>{if(entries[index].filter&&active===session)fail('A képi effekt megszakadt. Az álló vászon megmarad.');});animation.pause();animation.currentTime=0;
      }
    }catch{return fail('A böngésző nem tudja lejátszani a közös idővonalat. A statikus tartalom megmarad.');}
    if(!seekEntries(session,time))return false;
    if(play&&session.time<model.duration){session.playing=true;session.startedAt=now()-session.time;notify('playing',session.time,model.duration);frameId=requestFrame(()=>tick(session));}
    else notify('paused',session.time,model.duration);
    return true;
  }
  function seek(time){
    const session=active;if(!session)return false;
    if(frameId!==null){cancelFrame(frameId);frameId=null;}
    session.playing=false;
    if(!seekEntries(session,time))return false;
    notify('paused',session.time,session.model.duration);return true;
  }
  function togglePause(){
    const session=active;if(!session)return false;
    if(session.playing)return seek(now()-session.startedAt);
    if(!ready(session))return fail('A kijelölés vagy a nézet megváltozott.');
    if(session.time>=session.model.duration&&!seekEntries(session,0))return false;
    session.playing=true;session.startedAt=now()-session.time;notify('playing',session.time,session.model.duration);frameId=requestFrame(()=>tick(session));return true;
  }
  return {start,seek,togglePause,stop,dispose:clear,snapshot:()=>({...state}),get active(){return Boolean(active)}};
}
