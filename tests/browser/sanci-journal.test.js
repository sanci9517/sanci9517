import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {extname,resolve} from 'node:path';
import {chromium} from 'playwright';

const publicDir=resolve(import.meta.dirname,'../../public');
const scripts={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2'};
const source=[
 ['Fortnite duó · friss írás','naplo-fortnite-duo-kommunikacio'],
 ['Streamindítás · friss írás','naplo-stream-inditas-elott'],
 ['Három kör, egyetlen cél · kártya','naplo-harom-fortnite-kor'],
 ['Hearthstone: ne a paklit cseréld le először · kártya','naplo-hearthstone-elso-korok'],
 ['Mitől működik egy rövid klip? · kártya','naplo-egyetlen-jelenet']
];

function makeDocument(){
 const nodes={};
 function add(id,type,name,parentId=null,props={},style={}){
  nodes[id]={id,type,name,parentId,children:[],props,style,responsive:{desktop:{},tablet:{},mobile:{}},metadata:{}};
  if(parentId) nodes[parentId].children.push(id);
 }
 add('root','root','Oldal');
 add('journal','section','SANCI DARK DEPTH · Napló','root',{}, {display:'flex',flexDirection:'column',gap:'12px'});
 add('intro','section','Napló. · fejléc','journal');
 add('title','heading','Cím','intro',{text:'Napló.',level:1});
 add('fresh','section','Új a Naplóban','journal',{}, {display:'grid'});
 add('older','section','Három önálló bejegyzés','journal',{}, {display:'grid'});
 source.forEach(([name,slug],index)=>{
  add('card'+index,'section',name,index<2?'fresh':'older');
  add('head'+index,'heading','Cím','card'+index,{text:name,level:2});
  add('link'+index,'button','Elolvasom','card'+index,{text:'Elolvasom',href:'/p/'+slug});
 });
 return {ok:true,data:{id:'journal',slug:'hirek',title:'Napló',content:{rootId:'root',nodes}}};
}

test('published Napló filters retain original links and work with keyboard, mobile and editor changes',async t=>{
 const env=process.env.SANCI_JOURNAL_PUBLIC_FIXTURE;
 const normal=env?JSON.parse(await readFile(env,'utf8')):makeDocument();
 const edited=structuredClone(normal);
 const altered=Object.values(edited.data.content.nodes).find(n=>n.name===source[0][0]);
 altered.name+=' (módosított)';
 const server=createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://127.0.0.1');
   if(url.pathname.startsWith('/api/')){
    const result=url.pathname==='/api/public/pages'?(url.searchParams.get('slug')==='hirek'&&fixtureEdited?edited:normal):{ok:true,data:{items:[]}};
    return res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(result));
   }
   const name=url.pathname.startsWith('/p/')?'/visual-page.html':url.pathname;
   const file=resolve(publicDir,'.'+name);
   if(!file.startsWith(publicDir+'/'))return res.writeHead(403).end();
   let data=await readFile(file);
   if(name==='/visual-page.html')data=data.toString().replace('__SANCI_SHELL__','1');
   res.writeHead(200,{'Content-Type':scripts[extname(file)]||'application/octet-stream'}).end(data);
  }catch{res.writeHead(404).end()}
 });
 let fixtureEdited=false;
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 t.after(()=>new Promise(ok=>{server.close(ok);server.closeAllConnections()}));
 const browser=await chromium.launch({headless:true,
  executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
  args:['--no-sandbox']});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:320,height:780},reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 const url='http://127.0.0.1:'+server.address().port+'/p/hirek';
 const cards=page.locator('[data-dd-role="journal-card"]:visible');
 const filters=page.getByRole('group',{name:'A Napló szűrése témakör szerint'});
 const visiblePaths=()=>cards.locator('a').evaluateAll(links=>links.map(a=>a.getAttribute('href')));
 await page.goto(url);
 await filters.waitFor();
 assert.equal(await cards.count(),5);
 assert.equal(await filters.getByRole('button',{name:'Minden írás',pressed:true}).count(),1);
 const games=filters.getByRole('button',{name:'Játékok'});
 await games.focus();
 await page.keyboard.press('Space');
 assert.equal(await games.getAttribute('aria-pressed'),'true');
 assert.deepEqual(await visiblePaths(),[0,2,3].map(i=>'/p/'+source[i][1]));
 assert.equal(await page.locator('.dd-journal-count').textContent(),'3 írás');
 await page.keyboard.press('Tab');
 await page.keyboard.press('Enter');
 assert.deepEqual(await visiblePaths(),[1,4].map(i=>'/p/'+source[i][1]));
 assert.equal(await page.locator('.dd-journal-count').textContent(),'2 írás');
 assert.equal(await games.evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
 for(const width of [320,390,768,1024]){
  await page.setViewportSize({width,height:780});
  await filters.getByRole('button',{name:'Stream és vágás',pressed:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'no overflow at '+width);
 }
 await filters.getByRole('button',{name:'Minden írás'}).click();
 assert.deepEqual(await visiblePaths(),source.map(([,slug])=>'/p/'+slug));

 // With filtering disabled, the canonical renderer still shows the cards.
 await page.route('**/assets/sanci-journal.js?*',route=>route.fulfill({
  contentType:'text/javascript',body:'export function enhanceSanciJournal(){return null}'
 }));
 await page.reload();
 await cards.first().waitFor();
 assert.equal(await filters.count(),0);
 assert.equal(await cards.count(),5);
 await page.unroute('**/assets/sanci-journal.js?*');

 fixtureEdited=true;
 await page.reload();
 await cards.first().waitFor();
 assert.equal(await filters.count(),0);
 assert.equal(await page.locator('#content-canvas a[href^="/p/naplo-"]:visible').count(),5);
 assert.deepEqual(errors,[]);
});
