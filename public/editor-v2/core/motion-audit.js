// Advisory, local Page Model review. Counts possible work, not measured FPS,
// layout-shift scores, actual concurrency, or photosensitivity compliance.
import {resolveMotionKeyframes,MOTION_RUNTIME_BUDGET,MOTION_PAINT_BUDGET,motionCycleDuration} from './motion-keyframes.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
import {LOTTIE_RENDER_LIMIT} from './lottie-vector-runtime.js?v=20261222-res013-font-registry-v2&yts=L&authored-breakpoints=v1';
import {RIVE_RENDER_LIMIT} from './rive-runtime.js?v=20261226-rive-v1&yts=L&authored-breakpoints=v1';
import {MOTION_STYLE_OPTIONS} from './motion-style.js?v=20261222-res013-font-registry-v2&yts=L';
import {isMotionEntryAllowed} from './motion-capabilities.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&yts=L';
import {isAuthoredContent,contentProperties} from './authored-content.js?v=20261224-d06-icon-media-v1&native-states=v1&live-state=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1&dropdown-escape=v1';
import {lottieIssue} from './authored-lottie.js?v=20261222-res013-font-registry-v2&yts=L';
import {riveIssue} from './authored-rive.js?v=20261226-rive-v1&yts=L';
export const MOTION_AUDIT_BUDGET=Object.freeze({...MOTION_RUNTIME_BUDGET,lottie:LOTTIE_RENDER_LIMIT,rive:RIVE_RENDER_LIMIT,filters:MOTION_PAINT_BUDGET /* shared filter + gradient + color paint eligibility */});
const transformNames=new Set(['sanci-entry-rise','sanci-entry-scale','sanci-entry-drop','sanci-entry-left','sanci-entry-right','sanci-entry-shrink','sanci-entry-tilt','sanci-entry-flip','sanci-entry-fold','sanci-entry-pulse','sanci-entry-bounce','sanci-entry-wiggle','sanci-entry-nudge']);
function rapidOpacity(timeline){
 const frames=timeline.frames,duration=motionCycleDuration(timeline);let changes=0;
 for(let i=1;i<frames.length;i++)if(Math.abs(frames[i].opacity-frames[i-1].opacity)>=.65&&(frames[i].offset-frames[i-1].offset)*duration/100<=100)changes++;
 return changes*(timeline.playback?.iterations||1)>=3;
}
export function motionAuditFacts(node,device,style){
 const timeline=resolveMotionKeyframes(node,device).timeline;
 const named=typeof style.animationName==='string'&&style.animationName!=='none'&&MOTION_STYLE_OPTIONS.animationName.includes(style.animationName)&&isMotionEntryAllowed(node.type,style.animationName);
 const autoTimeline=Boolean(timeline&&!['on-click','on-hover'].includes(timeline.trigger));
 const outer=timeline?autoTimeline&&timeline.frames.some(f=>f.x!==0||f.y!==0||f.scale!==1||f.rotate!==0||Number(f.tilt||0)!==0):named&&transformNames.has(style.animationName);
 const p=isAuthoredContent(node)?contentProperties(node):null;
 const vectorKind=p&&node.type==='lottie'&&!lottieIssue('lottie',p)?'lottie':p&&node.type==='rive'&&!riveIssue('rive',p)?'rive':null,vector=Boolean(vectorKind);
 const video=Boolean(p&&node.type==='video'&&p.autoplay===true&&p.muted===true);
 const carousel=Boolean(p&&node.type==='carousel'&&p.autoRotate===true&&Array.isArray(p.items)&&p.items.length>1);
 const sponsor=Boolean(p&&node.type==='sponsor'&&['marquee','loop'].includes(p.sponsorLayout)&&Array.isArray(p.items)&&p.items.length>1);
 const automatic=(timeline?autoTimeline:named)||vector&&p.playMode==='inView'||video||carousel||sponsor;
 // A source-driven video with no authored frame reserve may reflow after
 // metadata; this flags a possibility, not a measured CLS score.
 const reserved=typeof style.height==='string'&&/^[1-9]\d*(?:\.\d+)?(?:px|rem|vh|dvh|svh)$/.test(style.height)||typeof style.aspectRatio==='string'&&/^\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?$/.test(style.aspectRatio);
 return {automatic:Boolean(automatic),outer:Boolean(outer),vector,vectorKind,filter:Boolean(autoTimeline&&timeline?.decoration&&timeline.frames.some(f=>f.strength>0)),rapid:Boolean(autoTimeline&&!['scroll-progress','horizontal-progress','sticky-release'].includes(timeline.trigger)&&rapidOpacity(timeline)),layoutRisk:video&&!reserved};
}
