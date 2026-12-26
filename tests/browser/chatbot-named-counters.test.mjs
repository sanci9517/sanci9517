import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-chatbot-named-counters.js',import.meta.url),'utf8');
const css=await readFile(new URL('../../public/assets/admin-chatbot-named-counters.css',import.meta.url),'utf8');
const launch=async(t,tenant='a',disabled=false)=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:812}});
 const html='<html><head><style>'+css+'</style></head><body><main role="tabpanel"><div id="'+(tenant==='a'?'commands':'tenant-command-list')+'"></div><textarea id="draft">original</textarea></main></body></html>';
 const requests=[],rows=new Map([['wins',{counterId:'wins',revision:1,value:tenant==='a'?2:9,archived:false,updatedAtMs:1}]]);
 let denied=false,failNext=false;
 await page.route('https://'+tenant+'.test/**',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.pathname==='/admin/chatbot')return route.fulfill({status:200,contentType:'text/html',body:html});
  if(u.pathname!=='/api/admin/chatbot/named-counters')return route.fulfill({status:404});
  const body=req.method()==='POST'?req.postDataJSON():null;requests.push({method:req.method(),query:u.search,body});
  if(denied)return route.fulfill({status:403,body:''});
  const respond=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
  if(disabled)return respond({code:'disabled'},503);
  if(req.method()==='GET')return respond({code:'ok',counters:[...rows.values()],...(u.searchParams.has('counter')?{history:[{...rows.get(u.searchParams.get('counter')),operation:'create',previousValue:null,argument:rows.get(u.searchParams.get('counter')).value}]}:{})});
  const r=rows.get(body.counterId),old=r?.value??0;
  if((r?.revision??0)!==body.expectedRevision)return respond({code:'conflict'},409);
  const value=body.operation==='create'||body.operation==='set'?body.value:body.operation==='add'?old+body.value:body.operation==='sub'?old-body.value:body.operation==='reset'?0:old;
  const next={counterId:body.counterId,revision:body.expectedRevision+1,value,archived:body.operation==='archive',updatedAtMs:2};
  if(failNext){failNext=false;return route.abort('failed');}
  rows.set(body.counterId,next);return respond({code:'ok',counter:next});
 });
 await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});
 const panel=page.locator('#named-counter-panel');
 return {page,panel,requests,rows,deny:()=>{denied=true;},fail:()=>{failNext=true;}};
};
test('named counter no-code controls: exact pending preview, no draft/effect changes, stale refusal, mobile and two tenant scopes',async t=>{
 const a=await launch(t,'a'),b=await launch(t,'b');
 for(const f of [a,b]){await f.panel.locator('summary').click();assert.equal(f.requests.length,0);await f.panel.getByRole('button',{name:'Számlálók állapotának lekérése'}).click();await f.panel.getByText('Ellenőrzött számlálók: 1 / 50.').waitFor();}
 await a.panel.getByLabel('Számláló kiválasztása').selectOption('wins');await a.panel.getByLabel('Művelet').selectOption('add');await a.panel.getByLabel('Érték vagy mennyiség').fill('3');
 await a.panel.getByRole('button',{name:'Módosítás előnézete'}).click();assert.match(await a.panel.innerText(),/wins · Növelés · 2 → 5 · v1/u);assert.equal(a.requests.filter(x=>x.method==='POST').length,0);
 await a.panel.getByRole('button',{name:'Mégse'}).click();assert.equal(a.requests.length,1);
 await a.panel.getByRole('button',{name:'Módosítás előnézete'}).click();await a.panel.getByRole('button',{name:'Módosítás megerősítése'}).click();await a.panel.getByText(/Számláló mentve: wins · 5 · v2/u).waitFor();
 const sent=a.requests.find(x=>x.method==='POST').body;
 assert.deepEqual({...sent,requestId:'uuid'},{confirm:true,operation:'add',counterId:'wins',expectedRevision:1,requestId:'uuid',value:3});
 assert.equal(b.rows.get('wins').value,9);assert.equal(b.requests.length,1);
 await a.panel.getByRole('button',{name:'Kijelölt számláló előzményei'}).click();await a.panel.getByText('Előzmények: wins').waitFor();
 assert.equal(a.requests.filter(x=>x.method==='POST').length,1);assert.equal(a.requests.at(-1).query,'?counter=wins');
 await a.panel.getByLabel('Művelet').selectOption('set');await a.panel.getByLabel('Érték vagy mennyiség').fill('7');await a.panel.getByRole('button',{name:'Módosítás előnézete'}).click();
 await a.panel.locator('summary').click();await a.panel.locator('summary').click();assert.equal(await a.panel.getByRole('button',{name:'Módosítás megerősítése'}).isVisible(),false);assert.equal(a.requests.filter(x=>x.method==='POST').length,1);
 for(const f of [a,b]){assert.equal(await f.page.locator('#draft').inputValue(),'original');assert.equal(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
});
test('named counters gate off and uncertain result fail closed; explicit refresh only',async t=>{
 const d=await launch(t,'a',true);await d.panel.locator('summary').click();await d.panel.getByRole('button',{name:'Számlálók állapotának lekérése'}).click();await d.panel.getByText(/tárolási séma még nincs élesítve/u).waitFor();assert.equal(await d.panel.getByRole('button',{name:'Módosítás előnézete'}).isDisabled(),true);
 const f=await launch(t,'b');await f.panel.locator('summary').click();await f.panel.getByRole('button',{name:'Számlálók állapotának lekérése'}).click();await f.panel.getByText('Ellenőrzött számlálók: 1 / 50.').waitFor();
 await f.panel.getByLabel('Számláló kiválasztása').selectOption('wins');await f.panel.getByLabel('Művelet').selectOption('reset');await f.panel.getByRole('button',{name:'Módosítás előnézete'}).click();f.fail();await f.panel.getByRole('button',{name:'Módosítás megerősítése'}).click();await f.panel.getByText(/A válasz nem igazolható/u).waitFor();assert.equal(f.requests.filter(x=>x.method==='POST').length,1);assert.equal(await f.panel.getByRole('button',{name:'Módosítás előnézete'}).isDisabled(),true);
 await f.panel.getByRole('button',{name:'Számlálók állapotának lekérése'}).click();await f.panel.getByText('Ellenőrzött számlálók: 1 / 50.').waitFor();
 await f.panel.getByLabel('Számláló kiválasztása').selectOption('wins');await f.panel.getByLabel('Művelet').selectOption('reset');await f.panel.getByRole('button',{name:'Módosítás előnézete'}).click();f.deny();await f.panel.getByRole('button',{name:'Módosítás megerősítése'}).click();await f.panel.getByText(/munkamenet vagy a jogosultság megváltozott/u).waitFor();assert.equal(await f.panel.getByRole('button',{name:'Módosítás előnézete'}).isDisabled(),true);
});
