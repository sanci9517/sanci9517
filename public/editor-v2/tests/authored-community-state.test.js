import test from 'node:test';
import assert from 'node:assert/strict';
import {communityStateFields,communityStateDefaults,communityStateIssue,communityStateHtml,normalizeCommunityStateResponse,activateCommunityStates} from '../core/authored-community-state.js';
const field=(key,label,type,extra)=>({key,label,type,...extra});
const defaults=patch=>({...communityStateDefaults('communitystate'),...patch});
const now=Date.parse('2026-12-05T07:00:00Z');
const state=(patch={})=>({ok:true,data:{state:'open',title:'Közös játék <script>',rules:'Játék szabály\nMindenki figyel',deadline:now+60_000,count:0,winner:null,...patch}});
test('read-only authored content advertises no fabricated participation state',()=>{
 assert.deepEqual(communityStateFields(field).communitystate.map(f=>f.key),Object.keys(communityStateDefaults('communitystate')));
 assert.equal(communityStateIssue('communitystate',defaults()),null);
 for(const [key,value] of [['programKind','https://evil.test'],['programKind','constructor'],['title',' '],['title','hello\nworld'],['showWinner','true']])
  assert.equal(communityStateIssue('communitystate',defaults({[key]:value})).field,key);
 const html=communityStateHtml({type:'communitystate'},defaults({title:'Közös játék <b>',count:123,winner:'FakeWinner'}));
 assert.match(html,/Közös játék &lt;b&gt;/);assert.match(html,/Az állapot még nincs ellenőrizve/);
 assert.doesNotMatch(html,/123|FakeWinner|Nyitva a jelentkezés|Lezárva a jelentkezés|action=|<form/);
 const canvas=communityStateHtml({type:'communitystate'},defaults(),{editor:true});
 assert.match(canvas,/data-community-editor="1"/);assert.match(canvas,/data-community-refresh disabled/);
});
test('read-only projection rejects invalid data, exposes real counts including zero, and published giveaway winner only',()=>{
 const parsed=normalizeCommunityStateResponse('game',state(),now);
 assert.equal(parsed.state,'open');assert.equal(parsed.round.count,0);assert.equal(parsed.round.title,'Közös játék <script>');
 assert.deepEqual(normalizeCommunityStateResponse('giveaway',{ok:true,data:null},now),{state:'empty',round:null});
 assert.equal(normalizeCommunityStateResponse('game',state({deadline:now-1}),now).state,'expired');
 assert.equal(normalizeCommunityStateResponse('game',state({state:'paused'}),now).state,'paused');
 assert.equal(normalizeCommunityStateResponse('giveaway',state({state:'closed',winner:'winner_123'}),now).round.winner,'winner_123');
 for(const patch of [
  {count:'0'},{count:-1},{count:501},{count:1.2},{state:'unknown'},{deadline:'2026-01-01'},{deadline:Infinity},
  {title:'x'.repeat(101)},{title:'bad\u0000'},{rules:'x'.repeat(2001)},{rules:'bad\u202e'},{winner:'entrant_name'}
 ])assert.equal(normalizeCommunityStateResponse('game',state(patch),now),null);
 assert.equal(normalizeCommunityStateResponse('giveaway',state({winner:'a_name'}),now),null);
 assert.equal(normalizeCommunityStateResponse('giveaway',state({state:'closed',winner:'<script>'}),now),null);
 for(const payload of [{ok:false},{ok:true,data:{}},{ok:true},null])assert.equal(normalizeCommunityStateResponse('game',payload,now),null);
});
class FixtureNode {
 constructor(doc){this.ownerDocument=doc;this.children=[];this.dataset={};this.attributes={};this.events={};this.isConnected=true;this.hidden=false;this.disabled=false;this.textContent='';}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 addEventListener(event,handler){this.events[event]=handler}
 setAttribute(key,value){this.attributes[key]=value}
 removeAttribute(key){delete this.attributes[key]}
 querySelector(selector){return this.selectors?.[selector]??null}
 click(){if(!this.disabled)this.events.click?.()}
}
function fixtureHost(doc,kind,{editor=false,showWinner=true}={}){
 const host=new FixtureNode(doc);
 host.dataset={creatorCommunityState:kind,communityShowCount:'true',communityShowRules:'true',communityShowDeadline:'true',communityShowWinner:String(showWinner),...(editor?{communityEditor:'1'}:{})};
 const status=new FixtureNode(doc),details=new FixtureNode(doc),button=new FixtureNode(doc);
 host.selectors={'[data-community-status]':status,'[data-community-details]':details,'[data-community-refresh]':button};
 return {host,status,details,button};
}
const root=(...fixtures)=>({querySelectorAll:()=>fixtures.map(fixture=>fixture.host)});
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const texts=node=>[node.textContent,...node.children.flatMap(texts)];
test('published visits and manual refresh use one bounded GET; other sites and preview do not query or expose commands',async()=>{
 const doc={createElement:()=>new FixtureNode(doc)},preview=fixtureHost(doc,'game'),editor=fixtureHost(doc,'giveaway',{editor:true}),tenant=fixtureHost(doc,'game');
 const a=fixtureHost(doc,'game'),b=fixtureHost(doc,'game'),c=fixtureHost(doc,'giveaway'),d=fixtureHost(doc,'giveaway',{showWinner:false});
 const calls=[];
 const fetchImpl=async(endpoint,options)=>{
  calls.push({endpoint,options});
  const kind=endpoint.split('=')[1];
  if(calls.length===3)return {ok:false};
  const data=kind==='giveaway'?state({state:'closed',winner:'real_winner',deadline:null}).data:state({deadline:null}).data;
  return {ok:true,json:async()=>({ok:true,data})};
 };
 activateCommunityStates(root(preview),{preview:true,fetchImpl});
 activateCommunityStates(root(editor),{fetchImpl});
 activateCommunityStates(root(tenant),{enabled:false,fetchImpl});
 await flush();assert.equal(calls.length,0);
 assert.equal(preview.host.dataset.communityState,'preview');assert.equal(editor.button.disabled,true);
 assert.equal(tenant.host.dataset.communityState,'unavailable');
 activateCommunityStates(root(a,b,c,d),{fetchImpl});await flush();
 assert.equal(calls.length,2);
 assert.equal(a.host.dataset.communityState,'open');assert.equal(b.host.dataset.communityState,'open');
 assert.ok(texts(a.details).some(text=>text.includes('!kor')));
 assert.ok(texts(a.details).includes('0'));
 assert.equal(c.host.dataset.communityState,'closed');assert.ok(texts(c.details).includes('real_winner'));assert.ok(!texts(c.details).some(text=>text.includes('!nyeremeny')));
 assert.ok(!texts(d.details).includes('real_winner'));
 assert.ok(calls.every(call=>call.options.method==='GET'&&call.options.credentials==='omit'&&call.options.redirect==='error'&&call.options.cache==='no-store'));
 a.button.click();await flush();
 assert.equal(calls.length,3);assert.equal(a.host.dataset.communityState,'unavailable');assert.equal(a.details.children.length,0);assert.doesNotMatch(a.status.textContent,/Lezárva/);
 a.button.click();await flush();assert.equal(calls.length,4);assert.equal(a.host.dataset.communityState,'open');
 activateCommunityStates(root(a,b,c,d),{fetchImpl});await flush();assert.equal(calls.length,4);
});
