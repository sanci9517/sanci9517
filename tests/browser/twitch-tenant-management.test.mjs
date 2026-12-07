import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {chromium} from 'playwright';
const base=new URL('../../public/',import.meta.url),file=p=>readFile(new URL(p,base),'utf8');
const scopes=['channel:manage:broadcast','moderator:read:followers','channel:read:subscriptions','channel:read:goals'];
const a={host:'https://tenant-a.test',name:'A Twitch',id:'101',title:'A broadcast <img src=x onerror=alert(1)>',draftTitle:'A schedule',video:'A private VOD',scopes:[...scopes]};
const b={host:'https://tenant-b.test',name:'B Twitch',id:'202',title:'B broadcast',draftTitle:'B schedule',video:'B private VOD',scopes:[]};
const now='2026-12-07T18:00:00.000Z';
const result=(data,status=200)=>({status,body:{ok:status===200,...(status===200?{data}:{error:{code:data}})}});
function fixture(state,action,connectionCount=1,mode='ready'){
 if(action==='connection'){
  if(mode==='revoked'&&connectionCount>1)return result('SITE_ACCESS_DENIED',403);
  if(mode==='disconnected')return result({provider:'twitch',configured:true,connection:null});
  const switched=mode==='switched'&&connectionCount>1;
  return result({provider:'twitch',configured:true,connection:{connected:true,status:'connected',account:{id:switched?'999':state.id,name:switched?'New connected account':state.name},scopes:state.scopes,lastValidatedAt:now,accessTokenExpiresAt:'2999-01-01'}});
 }
 if(action==='broadcast')return result({channel:{title:state.title,categoryId:'123',categoryName:'Own game',tags:['HU']}});
 if(action==='schedule')return result({schedule:{segments:[{id:'colliding-logical-id',title:state.draftTitle,startAt:now,endAt:'2026-12-07T20:00:00.000Z',categoryName:'Category',isRecurring:false,canceledUntil:null}],vacation:null,hasMore:false,cursor:null}});
 if(action==='insights')return result({freshness:mode==='stale'?'stale':'fresh',observedAt:now,diagnostics:{status:state.scopes.length?'ok':'partial'},live:{status:'live',viewerCount:11,title:state.title,category:'Own game',startedAt:now},followers:{status:'available',total:999111},subscriptions:{status:'available',total:555222},goals:{status:'available',items:[{id:'same-goal',type:'follower',description:'Private goal',currentAmount:1,targetAmount:10,createdAt:now}]},videos:{status:'available',viewsTotal:17,items:[{id:'same-video',title:state.video,views:17,createdAt:now,durationSeconds:120,url:'https://evil.test/token',thumbnailUrl:'https://evil.test/img'}]},clips:{status:'empty',items:[],viewsTotal:0}});
 throw Error('unexpected action '+action);
}
// Runs the actual browser JS in a deliberately minimal DOM harness so the
// security/fetch flow can be checked even when Chromium isn't provisioned.
// This does not claim layout or real-browser behavior; the separate test below
// supplies full Chromium/mobile acceptance when its executable is available.
class Element {
 constructor(tag='div',attributes={}){this.tagName=tag;this.attrs=new Map(Object.entries(attributes));this.children=[];this.dataset={};this.events=new Map();this.hidden=false;this.disabled=false;this.tabIndex=0;this.value='';this._text='';}
 set textContent(value){this._text=String(value);this.children=[];}get textContent(){return this._text+this.children.map(x=>typeof x==='string'?x:x.textContent).join('');}
 append(...items){this.children.push(...items);}replaceChildren(...items){this._text='';this.children=items;}setAttribute(k,v){this.attrs.set(k,String(v));}getAttribute(k){return this.attrs.get(k)??null;}removeAttribute(k){this.attrs.delete(k);}addEventListener(k,v){this.events.set(k,v);}focus(){}
}
async function harness(state){
 const ids=new Map(),calls=[],events=new Map(),document={getElementById(id){if(!ids.has(id))ids.set(id,new Element());return ids.get(id);},createElement(tag){return new Element(tag);},querySelectorAll(){return ['connection','broadcast','schedule','insights'].map(key=>{const el=this.getElementById(key+'-tab');el.setAttribute('aria-controls',key+'-panel');return el;});}},get=id=>document.getElementById(id);
 get('twitch-management').dataset.managedChatbot=state===a?'enabled':'disabled';let mode='ready',connections=0;
 const fetch=async(path,options)=>{const u=new URL(path,state.host);assert.equal(u.origin,state.host);assert.equal(options.method,'GET');assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');assert.equal(u.searchParams.has('siteId'),false);assert.equal(u.searchParams.has('broadcaster_id'),false);const action=u.pathname.split('/').at(-1);calls.push(action);if(action==='connection')connections++;if(action==='schedule')assert.equal(u.searchParams.get('first'),'10');const x=fixture(state,action,connections,mode);return new Response(JSON.stringify(x.body),{status:x.status,headers:{'Content-Type':'application/json'}});};
 runInNewContext(await file('assets/admin-tenant-twitch.js'),{document,window:{addEventListener:(k,fn)=>events.set(k,fn)},fetch,Intl,AbortSignal,URL,console});
 return {get,calls,events,async refresh(next='ready'){mode=next;connections=0;calls.length=0;await get('twitch-refresh').events.get('click')();}};
}
test('executed tenant Twitch UI flow uses bounded, explicit reads, scope gates and account/session fences (DOM harness)',async()=>{
 const html=await file('admin-tenant-twitch.html'),script=await file('assets/admin-tenant-twitch.js');assert.equal((html.match(/__TENANT_SITE_NAME__/g)||[]).length,1);assert.match(html,/data-managed-chatbot="disabled"/);assert.doesNotMatch(html,/SANCI9517|operator|\/api\/integrations\/twitch\/connect/);assert.doesNotMatch(script,/localStorage\.|sessionStorage\.|document\.cookie|innerHTML\s*=|setInterval\(/);
 const va=await harness(a),vb=await harness(b);assert.deepEqual(va.calls,[]);assert.deepEqual(vb.calls,[]);assert.equal(va.get('chatbot-link').hidden,false);assert.equal(vb.get('chatbot-link').hidden,true);
 await va.refresh();await vb.refresh();assert.deepEqual(va.calls,['connection','broadcast','schedule','insights','connection']);assert.deepEqual(vb.calls,['connection','schedule','insights','connection']);
 assert.match(va.get('broadcast-details').textContent,/A broadcast <img/);assert.doesNotMatch(va.get('schedule-items').textContent,/B schedule/);assert.match(vb.get('schedule-items').textContent,/B schedule/);assert.match(va.get('insight-metrics').textContent,/999/);assert.doesNotMatch(vb.get('insight-metrics').textContent,/999|555/);assert.match(vb.get('insight-metrics').textContent,/Hiányzó engedély/);assert.match(vb.get('broadcast-state').textContent,/Hiányzó Twitch-engedély/);assert.doesNotMatch(vb.get('insight-goals').textContent,/Private goal/);assert.match(va.get('insight-videos').textContent,/A private VOD/);assert.match(vb.get('insight-videos').textContent,/B private VOD/);
 await va.refresh('stale');assert.match(va.get('live-state').textContent,/Korábbi/);assert.match(va.get('insights-state').textContent,/nem aktuális/);
 await va.refresh('switched');assert.match(va.get('twitch-status').textContent,/előző kapcsolat adatai nem jeleníthetők/);assert.equal(va.get('broadcast-details').textContent,'');assert.equal(va.get('schedule-items').textContent,'');assert.equal(va.get('insight-videos').textContent,'');assert.doesNotMatch(va.get('connection-details').textContent,/A Twitch/);
 await va.refresh('revoked');assert.equal(va.get('connection-details').textContent,'');assert.equal(va.get('insight-metrics').textContent,'');assert.match(va.get('connection-state').textContent,/jogosultsága megváltozott/);
 await vb.refresh('disconnected');assert.deepEqual(vb.calls,['connection']);assert.equal(vb.get('schedule-items').textContent,'');
 await va.refresh();va.events.get('pageshow')({persisted:true});assert.equal(va.get('connection-details').textContent,'');assert.equal(va.get('insight-videos').textContent,'');assert.match(va.get('twitch-status').textContent,/új lekérést/);
});
test('real mobile Chromium tenant Twitch tabs: no auto-fetch or cross-origin assets, read-only and no provider markup execution',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 let errors=[];const paths=['admin-tenant-twitch.html','assets/admin-tenant-twitch.js','assets/admin-tenant-twitch.css','assets/admin-tenant-home.css'];
 async function open(state){const page=await browser.newPage({viewport:{width:375,height:900}});let calls=[],mode='ready',connections=0;page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{errors.push('unexpected provider dialog');void d.dismiss();});
  await page.route('**/*',async route=>{const u=new URL(route.request().url()),path=u.pathname;assert.equal(u.origin,state.host,'no third-party requests');assert.equal(route.request().method(),'GET');if(path.startsWith('/api/')){const action=path.split('/').at(-1);calls.push(action);if(action==='connection')connections++;assert.equal(u.searchParams.has('siteId'),false);const x=fixture(state,action,connections,mode);return route.fulfill({status:x.status,json:x.body});}const asset=path==='/admin/twitch'?'admin-tenant-twitch.html':path.slice(1);if(!paths.includes(asset))return route.fulfill({status:404});let body=await file(asset);if(asset.endsWith('.html'))body=body.replace('__TENANT_SITE_NAME__',state.name);return route.fulfill({status:200,body,contentType:asset.endsWith('.js')?'text/javascript':asset.endsWith('.css')?'text/css':'text/html'});});
  await page.goto(state.host+'/admin/twitch');await page.waitForLoadState('load');return{page,calls,setMode(next){mode=next;connections=0;calls.length=0;},async refresh(){await page.locator('#twitch-refresh').click();await page.waitForFunction(()=>!document.getElementById('twitch-refresh').disabled);}};
 }
 const A=await open(a),B=await open(b);assert.deepEqual(A.calls,[]);assert.deepEqual(B.calls,[]);await A.refresh();await B.refresh();assert.equal(A.calls[0],'connection');assert.equal(A.calls.at(-1),'connection');assert.deepEqual(A.calls.slice(1,-1).sort(),['broadcast','insights','schedule']);assert.equal(B.calls[0],'connection');assert.equal(B.calls.at(-1),'connection');assert.deepEqual(B.calls.slice(1,-1).sort(),['insights','schedule']);
 await A.page.locator('#broadcast-tab').click();assert.match(await A.page.locator('#broadcast-details').textContent(),/A broadcast <img/);assert.equal(await A.page.locator('#broadcast-details img').count(),0);assert.equal(await A.page.locator('#broadcast-tab').getAttribute('aria-selected'),'true');await A.page.locator('#broadcast-tab').press('ArrowRight');assert.equal(await A.page.locator('#schedule-tab').getAttribute('aria-selected'),'true');assert.match(await A.page.locator('#schedule-items').textContent(),/A schedule/);
 await B.page.locator('#insights-tab').click();assert.match(await B.page.locator('#insight-metrics').textContent(),/Hiányzó engedély/);assert.doesNotMatch(await B.page.locator('#insight-metrics').textContent(),/999|555/);assert.match(await B.page.locator('#insight-videos').textContent(),/B private VOD/);
 A.setMode('switched');await A.refresh();assert.equal(await A.page.locator('#schedule-items').textContent(),'');assert.equal(await A.page.locator('#insight-videos').textContent(),'');assert.match(await A.page.locator('#twitch-status').textContent(),/előző kapcsolat adatai nem jeleníthetők/);
 assert.equal(await A.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.equal(await B.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(errors,[]);
});
