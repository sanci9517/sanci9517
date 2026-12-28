import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {currentBudapestMonday,shiftScheduleWeek} from '../../public/editor-v2/core/schedule-week.js';

const root=resolve(import.meta.dirname,'../../public');
const today=currentBudapestMonday(),next=shiftScheduleWeek(today,1),previous=shiftScheduleWeek(today,-1);
const resultWeek={ok:true,data:[{id:'sample-stream',title:'Példa: pénteki Fortnite',platform:'twitch',startsAt:next+'T18:00',status:'scheduled'}]};
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2'};
const schedule={version:1,mode:'week',limit:50,statuses:['scheduled','live'],platforms:[],order:'asc',showTitle:true,showTime:true,showPlatform:true,showStatus:true,emptyText:'Erre a hétre nincs meghirdetett adás.'};
function model(slug,variant='default'){
 const nodes={};
 function add(id,type,name,parentId=null,props={},style={}){
  nodes[id]={id,type,name,parentId,children:[],props,style,responsive:{desktop:{},tablet:{},mobile:{}},metadata:{}};
  if(parentId)nodes[parentId].children.push(id);
 }
 add('root','root','Oldal');
 add('main','section',slug==='schedule'?'SANCI DARK DEPTH · Adásrend':'Másik oldal','root');
 add('board','section','Szerkeszthető heti adásnaptár','main',{},variant==='parent-authored-color'?{backgroundColor:'#111827',color:'#ffd700'}:{});
 add('calendar','schedule','Heti adásnaptár','board',{schedule},variant==='schedule-authored-color'?{color:'#ffd700',backgroundColor:'#172538'}:variant==='schedule-alt-color'?{color:'#fff3d1',backgroundColor:'#281528'}:{});
 return {ok:true,data:{id:slug,slug,title:'Adásrend',content:{rootId:'root',nodes}}};
}

test('published SANCI empty week shows one real clip; events and errors never show it',async t=>{
 let variant='default';
 const server=createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://127.0.0.1');
   if(url.pathname.startsWith('/api/')){
    const selected=url.searchParams.get('weekStart');
    const status=url.pathname==='/api/public/schedule'&&selected===previous?503:200;
    const data=url.pathname==='/api/public/pages'?model(url.searchParams.get('slug'),variant):url.pathname==='/api/public/schedule'?(selected===next?resultWeek:{ok:true,data:[]}):{ok:true,data:{items:[]}};
    return res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify(data));
   }
   const name=url.pathname.startsWith('/p/')?'/visual-page.html':url.pathname;
   const file=resolve(root,'.'+name);
   if(!file.startsWith(root+'/'))return res.writeHead(403).end();
   let data=await readFile(file);
   if(name==='/visual-page.html')data=data.toString().replace('__SANCI_SHELL__','1');
   res.writeHead(200,{'Content-Type':MIME[extname(file)]||'application/octet-stream'}).end(data);
  }catch{res.writeHead(404).end()}
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 t.after(()=>new Promise(ok=>{server.close(ok);server.closeAllConnections()}));
 const browser=await chromium.launch({headless:true,
  executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
  args:['--no-sandbox']});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:320,height:780},reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 const url='http://127.0.0.1:'+server.address().port;
 const pick=page.locator('.dd-schedule-pick');
 const weekdayGrid=page.locator('.sanci-week-grid');
 const week=state=>page.locator('[data-schedule-week-state="'+state+'"]');
 const press=label=>page.getByRole('button',{name:label,exact:true}).press('Enter');
 await page.goto(url+'/p/schedule');
 await pick.waitFor();
 variant='parent-authored-color';await page.reload();await pick.waitFor();
 const inheritedColor=async()=>page.locator('.visual-schedule').evaluate(el=>getComputedStyle(el).color);
 const contrast=(foreground,background)=>{
  const luminance=hex=>{const channels=hex.match(/[a-f\d]{2}/gi).map(value=>parseInt(value,16)/255).map(value=>value<=0.04045?value/12.92:((value+0.055)/1.055)**2.4);return channels[0]*0.2126+channels[1]*0.7152+channels[2]*0.0722};
  const a=luminance(foreground),b=luminance(background);return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
 };
 assert.ok(contrast('#ffd700','#221218')>=4.5&&contrast('#ffd700','#0a0a0e')>=4.5,'the preserved authored color has WCAG AA contrast across both ends of the dark schedule surface');
 assert.equal(await inheritedColor(),'rgb(255, 215, 0)','the legacy Schedule preserves its parent authored foreground over the dark panel');
 for(const width of [320,700,768,1280]){
  const changed=await page.evaluate(next=>window.innerWidth!==next,width),crossed=changed?await page.evaluate(next=>Math.abs(window.innerWidth-next)>0&&((window.innerWidth<=700&&next>700)||(window.innerWidth>700&&next<=700)||(window.innerWidth<=900&&next>900)||(window.innerWidth>900&&next<=900)),width):false;
  const rendered=crossed?page.waitForResponse(response=>response.url().includes('/api/public/pages')):null;
  await page.setViewportSize({width,height:780});if(rendered)await rendered;
  await page.waitForFunction(()=>{const node=document.querySelector('.visual-schedule');return node&&getComputedStyle(node).color!==''});
  assert.equal(await inheritedColor(),'rgb(255, 215, 0)','parent color survives responsive width '+width);
 }
 variant='schedule-authored-color';await page.reload();await pick.waitFor();
 assert.equal(await inheritedColor(),'rgb(255, 215, 0)','an explicit Schedule color remains authoritative');
 for(const [sample,color,background] of [['schedule-authored-color','rgb(255, 215, 0)','rgb(23, 37, 56)'],['schedule-alt-color','rgb(255, 243, 209)','rgb(40, 21, 40)']]){
  variant=sample;await page.reload();await pick.waitFor();
  const painted=await page.locator('.visual-schedule').evaluate(el=>({bg:getComputedStyle(el).backgroundColor,image:getComputedStyle(el).backgroundImage,label:getComputedStyle(el.querySelector('.sanci-week-heading strong')).color}));
  assert.deepEqual(painted,{bg:background,image:'none',label:color},'solid fill and explicit visible label must not be masked by fallback');
  assert.ok(contrast(sample==='schedule-authored-color'?'#ffd700':'#fff3d1',sample==='schedule-authored-color'?'#172538':'#281528')>=4.5);
 }
 variant='default';await page.reload();await pick.waitFor();
 assert.equal(await inheritedColor(),'rgb(247, 249, 255)','the default dark Schedule retains its legible light fallback');
 assert.match(await page.locator('.visual-schedule').evaluate(el=>getComputedStyle(el).backgroundImage),/linear-gradient/,'unconfigured calendar keeps its default gradient');
 const backToMobile=page.waitForResponse(response=>response.url().includes('/api/public/pages'));
 await page.setViewportSize({width:320,height:780});await backToMobile;await pick.waitFor();
 assert.equal(await pick.count(),1);
 assert.match(await pick.getAttribute('href'),/^https:\/\/www\.twitch\.tv\/sanci9517\/clip\//);
 assert.equal(await weekdayGrid.isVisible(),false,'compact empty state on mobile');
 assert.equal(await pick.evaluate(e=>getComputedStyle(e).transitionDuration),'0s');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'no mobile overflow');
 await press('Következő hét');
 await week('populated').waitFor();
 assert.equal(await pick.count(),0);
 assert.equal(await weekdayGrid.isVisible(),true);
 assert.equal(await page.getByText('Példa: pénteki Fortnite').count(),1);
 for(const width of [320,390,540]){
   await page.setViewportSize({width,height:780});
   const strip=page.locator('.sanci-week-strip');
   assert.equal(await strip.isVisible(),true,'mobile week '+width);
   assert.equal(await strip.locator('li').count(),7);
   assert.equal(await strip.locator('li.has-events').count(),1);
   assert.equal(await page.locator('.sanci-week-grid > .sanci-week-day:visible').count(),1,'empty weekdays do not take a row');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no sideways scroll '+width);
 }
 await page.setViewportSize({width:320,height:780});
 assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('aria-label')),'Következő hét');
 await press('Aktuális hét');await pick.waitFor();assert.equal(await pick.count(),1);
 await press('Előző hét');
 await week('unavailable').waitFor();
 assert.equal(await pick.count(),0);
 assert.equal(await page.locator('.visual-schedule-error').count(),1);
 assert.equal(await page.locator('.sanci-week-global-empty').count(),0);
 await press('Aktuális hét');await pick.waitFor();
 await page.setViewportSize({width:1280,height:850});
 await pick.waitFor();
 await weekdayGrid.waitFor();
 assert.equal(await page.locator('.sanci-week-day:visible').count(),7,'empty desktop keeps date context');
 assert.equal(await page.locator('.sanci-week-strip').isVisible(),false);
 await page.goto(url+'/p/other');
 await week('empty').waitFor();
 assert.equal(await pick.count(),0,'enhancement is limited to the public SANCI Adásrend');
 assert.deepEqual(errors,[]);
});

test('Creator calendar uses the SANCI day picker on narrow and wide public pages',async t=>{
 const start=currentBudapestMonday(), following=shiftScheduleWeek(start,1), requests=[];
 const day=(date,i)=>new Date(Date.parse(date+'T12:00:00Z')+i*86400000).toISOString().slice(0,10);
 const layout=model('adasrend').data;
 layout.content.nodes.calendar.props.schedule={...schedule,allowWeekViewToggle:true,weekView:'list'};
 const bare=`<!doctype html><html lang="hu"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/site.css"><link rel="stylesheet" href="/assets/schedule-compact.css"></head><body data-creator-snapshot="1" data-creator-media="/creator/tina/published-media/"><main><h1 hidden id="page-title"></h1><p hidden id="page-description"></p><div id="content-canvas"></div></main><script type="application/json" id="creator-snapshot">${JSON.stringify(layout)}</script><script type="module" src="/assets/page-renderer.js"></script></body></html>`;
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(()=>b.close());
 const p=await b.newPage({viewport:{width:320,height:780},hasTouch:true,isMobile:true});
 const errors=[];
 p.on('pageerror',err=>errors.push(err.message));
 await p.route('**/*',async r=>{
  const url=new URL(r.request().url()),path=url.pathname;
  if(path==='/tina/adasrend')return r.fulfill({contentType:'text/html',body:bare});
  if(path==='/creator/tina/published-schedule'){
   const k=url.searchParams.get('weekStart');requests.push(k);
   const payload=k===start?[{id:'one',title:'Szerdai Fortnite',platform:'Twitch',status:'scheduled',startsAt:day(start,2)+'T18:00'},{id:'two',title:'Pénteki Fortnite',platform:'Twitch',status:'scheduled',startsAt:day(start,4)+'T19:00'}]:[];
   return r.fulfill({json:{ok:true,data:payload}});
  }
  if(path.startsWith('/api/'))return r.fulfill({json:{ok:true,data:{}}});
  try {return r.fulfill({contentType:MIME[extname(path)]||'application/octet-stream',body:await readFile(resolve(root,'.'+path))})}catch{return r.fulfill({status:404})}
 });
 await p.goto('https://creator-calendar.test/tina/adasrend');
 const choice=i=>p.locator('[data-schedule-pick-day]').nth(i);
 const detail=p.locator('.sanci-week-picked');
 await p.getByRole('button',{name:'Naptár',exact:true}).tap();
 await choice(2).tap();
 assert.equal(await choice(2).getAttribute('aria-pressed'),'true');
 assert.match(await detail.innerText(),/Szerdai Fortnite/);
 assert.doesNotMatch(await detail.innerText(),/Pénteki Fortnite/);
 await choice(2).press('ArrowRight');
 assert.equal(await choice(3).getAttribute('aria-pressed'),'true');
 assert.equal(await choice(3).evaluate(el=>el===document.activeElement),true);
 assert.match(await detail.innerText(),/Erre a napra nincs meghirdetett adás/);
 await choice(4).press('Enter');
 assert.match(await detail.innerText(),/Pénteki Fortnite/);
 assert.deepEqual(requests,[start],'day selection reads the already loaded week');
 await p.getByRole('button',{name:'Lista',exact:true}).tap();
 assert.equal(await p.locator('[data-schedule-pick-day]').count(),0);
 assert.equal(await p.locator('.sanci-week-list article').count(),2);
 await p.getByRole('button',{name:'Naptár',exact:true}).tap();
 assert.equal(await choice(4).getAttribute('aria-pressed'),'true');
 await p.getByRole('button',{name:'Következő hét',exact:true}).tap();
 await p.locator('[data-schedule-week-start="'+following+'"]').waitFor();
 assert.equal(await choice(0).getAttribute('aria-pressed'),'true');
 assert.match(await detail.innerText(),/Erre a napra nincs meghirdetett adás/);
 assert.deepEqual(requests,[start,following]);
 for(const width of [320,390,540,1280]){
  await p.setViewportSize({width,height:780});
  assert.equal(await p.locator('[data-schedule-pick-day]').count(),7);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no sideways scroll '+width);
 }
 assert.deepEqual(errors,[]);
});
