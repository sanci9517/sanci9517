import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';

const root=resolve(import.meta.dirname,'../../public');
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css'};
const future=new Date(Date.now()+43_200_000).toISOString();
const art='75afc3a8-25c7-4354-ba2d-c6bf353440b2';
const event={id:'fixture-next',title:'Szombati Fortnite-adás',startsAt:future,status:'scheduled',platform:'Twitch',imageAssetId:art};

function model(slug){
 const nodes={};
 function add(id,type,name,parentId=null,props={},style={}){
  nodes[id]={id,type,name,parentId,children:[],props,style,responsive:{desktop:{},tablet:{},mobile:{}},metadata:{}};
  if(parentId)nodes[parentId].children.push(id);
 }
 add('root','root','Oldal');
 add('main','section','SANCI DARK DEPTH · Főoldal','root');
 add('hero','section','Dark Depth · filmes nyitókép','main');
 add('copy','section','Nyitócím és gombok','hero');
 add('title','heading','Cím','copy',{text:'Egy kör még.',level:1});
 add('actions','section','Kiemelt belépők','copy',{}, {display:'flex',flexWrap:'wrap'});
 add('watch','button','Twitch-adások','actions',{text:'Twitch-adások',href:'/p/twitch'});
 add('next','button','Következő adás','actions',{text:'Következő adás',href:slug==='changed'?'/p/contact':'/p/schedule'});
 add('starter','section','Kezdd itt · válogatás','main');
 add('clip','section','Kezdd itt · valódi Twitch-klip','starter');
 add('clip-title','heading','A győztes pillanat','clip',{text:'A győztes pillanat',level:3});
 add('clip-link','button','Klip','clip',{text:'Klip a Twitchen',href:'https://www.twitch.tv/sanci9517/clip/PuzzledHappyBeanCeilingCat-HB0y02o5Tcs2fMWa'});
 return {ok:true,data:{id:slug,slug,title:'SANCI',content:{rootId:'root',nodes}}};
}

test('published SANCI home announces one real next event near the editable schedule link',async t=>{
 let variant='future',calls=0;
 const server=createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://127.0.0.1');
   if(url.pathname.startsWith('/api/')){
    const next=url.pathname==='/api/public/schedule';
    if(next){
     calls++;
     assert.equal(url.searchParams.get('mode'),'next');
     assert.equal(url.searchParams.get('limit'),'1');
     assert.equal(url.searchParams.get('statuses'),'scheduled');
    }
    const status=next&&variant==='fault'?503:200;
    const items=variant==='future'?[event]:variant==='past'?[{...event,startsAt:'2020-12-05T13:00'}]:[];
    const data=url.pathname==='/api/public/pages'?model(url.searchParams.get('slug')):next?{ok:true,data:items}:{ok:true,data:{items:[]}};
    return res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify(data));
   }
   if(url.pathname==='/media/'+art)return res.writeHead(200,{'Content-Type':'image/svg+xml'}).end('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"/>');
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
 const page=await browser.newPage({viewport:{width:320,height:780}});
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 const url='http://127.0.0.1:'+server.address().port+'/p/home';
 const caption=page.locator('a[data-dd-home-brief="1"]');
 const link=page.getByRole('link',{name:'Következő adás',exact:true});
 const jump=page.getByRole('link',{name:'Gyors klip ↓',exact:true});
 await page.goto(url);
 await caption.waitFor();
 assert.equal(calls,1);
 assert.equal(await caption.count(),1);
 assert.match(await caption.innerText(),/Szombati Fortnite-adás/);
 assert.equal(await caption.locator('time').getAttribute('datetime'),future);
 assert.match(await caption.getAttribute('aria-label'),/Szombati Fortnite-adás/);
 assert.equal(await caption.getAttribute('href'),'/p/schedule');
 assert.equal(await caption.locator('img').getAttribute('src'),'/media/'+art);
 assert.equal(await jump.getAttribute('href'),'#kiemelt-klip');
 assert.equal(await page.locator('#kiemelt-klip h3').textContent(),'A győztes pillanat');
 await jump.press('Enter');
 assert.equal(new URL(page.url()).hash,'#kiemelt-klip');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'no mobile overflow');
 await Promise.all([page.waitForResponse(r=>r.url().includes('/api/public/schedule?')),page.setViewportSize({width:1280,height:850})]);
 await caption.waitFor();
 assert.equal(await caption.count(),1);
 assert.ok((await caption.boundingBox()).x>(await page.locator('[data-dd-role="hero-copy"] h1').boundingBox()).x);
 for(const testCase of ['empty','past','fault']){
  variant=testCase;
  await Promise.all([page.waitForResponse(r=>r.url().includes('/api/public/schedule?')),page.reload()]);
  await link.waitFor();
  assert.equal(await caption.count(),0);
  assert.equal(await link.getAttribute('aria-describedby'),null);
 }
 const before=calls;
 await page.goto(url.replace('/p/home','/p/other'));
 await link.waitFor();
 assert.equal(await caption.count(),0);
 assert.equal(calls,before,'non-home pages do not fetch the added projection');
 assert.deepEqual(errors,[]);
});
