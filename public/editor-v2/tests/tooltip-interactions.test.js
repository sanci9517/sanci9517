import assert from 'node:assert/strict';
import test from 'node:test';
import {initContentInteractions,authoredNodeHtml} from '../core/authored-content.js';

// Exercise the real delegated handlers without a layout engine. The hosted
// Chromium fixture separately checks CSS visibility and actual pointer/focus.
function fixture({editor=false}={}){
 const events=new Map(),docEvents=new Map();
 const register=map=>(type,fn)=>{if(!map.has(type))map.set(type,[]);map.get(type).push(fn)};
 const dispatch=(map,type,event)=>{for(const fn of map.get(type)||[])fn(event)};
 const document={addEventListener:register(docEvents)};
 const root={ownerDocument:document,dataset:{},closest:()=>editor?{}:null,addEventListener:register(events),
  contains:x=>wrappers.includes(x),querySelectorAll:s=>s==='.creator-tooltip'?wrappers:s==='.creator-tooltip[data-tooltip-open]'?wrappers.filter(x=>x.hasAttribute('data-tooltip-open')):[]};
 const make=()=>{
  const attributes=new Map();
  const wrapper={matches:()=>wrapper.hover||wrapper.focus,hover:false,focus:false,contains:x=>x===button||x===tip,
   querySelector:s=>s==='button'?button:tip,hasAttribute:k=>attributes.has(k),setAttribute:(k,v)=>attributes.set(k,v),removeAttribute:k=>attributes.delete(k)};
  const child=kind=>({closest:s=>s==='.creator-tooltip'?wrapper:s==='button'&&kind==='button'?button:null});
  const button=child('button'),tip=child('tip');
  return Object.assign(wrapper,{button,tip,attributes});
 };
 const wrappers=[make(),make()];
 const outside={closest:()=>null};
 initContentInteractions(root);
 const fire=(type,target,extra={})=>{
  const event={target,relatedTarget:null,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...extra};
  dispatch(events,type,event);if(!editor)dispatch(docEvents,type,event);
  return event;
 };
 return {wrappers,outside,fire};
}

test('authored tooltip Escape retains focus but closes until genuine new engagement',()=>{
 const {wrappers:[tip],outside,fire}=fixture();
 tip.focus=true;fire('focusin',tip.button);
 assert.equal(tip.hasAttribute('data-tooltip-dismissed'),false);
 const focusedEscape=fire('keydown',tip.button,{key:'Escape'});
 assert.equal(focusedEscape.defaultPrevented,true,'a focused tooltip consumes Escape before disclosure dismissal');
 assert.equal(tip.hasAttribute('data-tooltip-dismissed'),true);
 assert.equal(tip.focus,true);
 fire('focusin',tip.button,{relatedTarget:tip.button});
 assert.equal(tip.hasAttribute('data-tooltip-dismissed'),true,'internal movement cannot reopen an escaped tip');
 fire('click',tip.button,{detail:0});
 assert.equal(tip.hasAttribute('data-tooltip-dismissed'),false,'keyboard activation deliberately reopens it');
 tip.focus=false;fire('focusout',tip.button,{relatedTarget:outside});tip.hover=true;
 fire('pointerover',tip.button,{pointerType:'mouse'});
 const hoveredEscape=fire('keydown',outside,{key:'Escape'});
 assert.equal(hoveredEscape.defaultPrevented,true,'a hover-only tooltip consumes Escape before disclosure dismissal');
 assert.equal(tip.hasAttribute('data-tooltip-dismissed'),true,'Escape also closes hover-only tips');
 fire('pointerover',tip.tip,{pointerType:'mouse',relatedTarget:tip.button});
 assert.equal(tip.hasAttribute('data-tooltip-dismissed'),true);
 fire('pointerover',tip.button,{pointerType:'mouse',relatedTarget:outside});
 assert.equal(tip.hasAttribute('data-tooltip-dismissed'),false);
});

test('touch explicitly opens, closes and scopes a tip; keyboard remains available',()=>{
 const {wrappers:[first,second],outside,fire}=fixture({editor:true});
 const tap=tip=>{fire('pointerdown',tip.button,{pointerType:'touch'});fire('click',tip.button,{detail:1})};
 first.focus=true;tap(first);
 assert.equal(first.hasAttribute('data-tooltip-touch'),true);
 assert.equal(first.hasAttribute('data-tooltip-open'),true);
 tap(first);
 assert.equal(first.hasAttribute('data-tooltip-open'),false);
 assert.equal(first.hasAttribute('data-tooltip-dismissed'),true);
 tap(first);tap(second);
 assert.equal(first.hasAttribute('data-tooltip-open'),false);
 assert.equal(second.hasAttribute('data-tooltip-open'),true);
 fire('pointerdown',outside,{pointerType:'touch'});
 assert.equal(second.hasAttribute('data-tooltip-open'),false);
 fire('focusout',first.button,{relatedTarget:outside});
 assert.equal(first.hasAttribute('data-tooltip-touch'),false);
 fire('focusin',first.button,{relatedTarget:outside});
 assert.equal(first.hasAttribute('data-tooltip-dismissed'),false);
});

test('tooltip source uses a stable description and escapes authored HTML',()=>{
 const html=authoredNodeHtml({id:'tip',type:'tooltip',props:{text:'Magyarázat',description:'<img onerror=alert(1)>'},metadata:{contentVersion:1},children:[]});
 const id=html.match(/aria-describedby="([^"]+)"/)?.[1];
 assert.ok(id);assert.ok(html.includes(`role="tooltip" id="${id}"`));
 assert.ok(html.includes('&lt;img onerror=alert(1)&gt;'));assert.ok(!html.includes('<img'));
});
