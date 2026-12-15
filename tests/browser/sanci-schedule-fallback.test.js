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
function model(slug){
 const nodes={};
 function add(id,type,name,parentId=null,props={}){
  nodes[id]={id,type,name,parentId,children:[],props,style:{},responsive:{desktop:{},tablet:{},mobile:{}},metadata:{}};
  if(parentId)nodes[parentId].children.push(id);
 }
 add('root','root','Oldal');
 add('main','section',slug==='schedule'?'SANCI DARK DEPTH · Adásrend':'Másik oldal','root');
 add('board','section','Szerkeszthető heti adásnaptár','main');
 add('calendar','schedule','Heti adásnaptár','board',{schedule});
 return {ok:true,data:{id:slug,slug,title:'Adásrend',content:{rootId:'root',nodes}}};
}

test('published SANCI empty week shows one real clip; events and errors never show it',async t=>{
 const server=createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://127.0.0.1');
   if(url.pathname.startsWith('/api/')){
    const selected=url.searchParams.get('weekStart');
    const status=url.pathname==='/api/public/schedule'&&selected===previous?503:200;
    const data=url.pathname==='/api/public/pages'?model(url.searchParams.get('slug')):url.pathname==='/api/public/schedule'?(selected===next?resultWeek:{ok:true,data:[]}):{ok:true,data:{items:[]}};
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
