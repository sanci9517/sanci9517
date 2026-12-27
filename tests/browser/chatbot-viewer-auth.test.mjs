import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const script=await readFile(new URL('../../public/assets/admin-chatbot-viewer-auth.js',import.meta.url),'utf8');
test('viewer identity admin panel is manual, separately confirmed and does not change peer or activate bot',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']});t.after(()=>browser.close());
 const calls=[],state=new Map([['a.test',{grantVersion:0,state:'none',current:false}],['b.test',{grantVersion:0,state:'none',current:false}]]);
 async function open(host){
  const page=await browser.newPage({viewport:{width:390,height:844}});await page.route('**/*',async route=>{
   const u=new URL(route.request().url()),s=state.get(host),context=(host[0]).repeat(64),enable={activationVersion:4,activationDraftRevision:7};
   if(u.pathname==='/api/admin/community/viewer-auth'){calls.push([host,route.request().method(),route.request().method()==='POST'?route.request().postDataJSON():null]);if(route.request().method()==='POST'){const v=route.request().postDataJSON();assert.equal(v.confirm,true);assert.equal(v.context,context);assert.equal(v.expectedGrantVersion,s.grantVersion);if(v.operation==='enable'){assert.equal(v.expectedActivationVersion,4);assert.equal(v.expectedActivationDraftRevision,7);s.state='enabled';s.current=true;}else{s.state='revoked';s.current=false;}s.grantVersion++;}return route.fulfill({json:{code:'ok',context,enable,...s}});}
   if(u.pathname==='/script.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:script});
   return route.fulfill({contentType:'text/html; charset=utf-8',body:'<main id="loyalty-rewards"></main><script src="/script.js"></script>'});
  });
  await page.goto('https://'+host);return page;
 }
 const a=await open('a.test'),b=await open('b.test'),pa=a.locator('[data-viewer-auth]'),pb=b.locator('[data-viewer-auth]');assert.equal(calls.length,0);
 await a.bringToFront();await pa.locator('summary').click();assert.equal(await pa.locator('details').evaluate(e=>e.open),true);await pa.getByRole('button',{name:'Belépési engedély állapota'}).click();await pa.getByText('Nézői belépés nincs engedélyezve.',{exact:true}).waitFor();assert.equal(await pa.getByRole('button',{name:'Engedély előnézete'}).isDisabled(),true);
 await pa.getByLabel(/Engedélyezem, hogy a saját/u).check();await pa.getByRole('button',{name:'Engedély előnézete'}).click();assert.match(await pa.locator('[data-proof] pre').textContent(),/Aktív kiadás v4/);assert.equal(state.get('a.test').grantVersion,0);
 await pa.getByRole('button',{name:'Mégse'}).click();assert.equal(state.get('a.test').grantVersion,0);await pa.getByRole('button',{name:'Engedély előnézete'}).click();await pa.getByRole('button',{name:'Megerősítés'}).click();await pa.getByText('Az engedély rögzítve.',{exact:true}).waitFor();assert.equal(state.get('a.test').grantVersion,1);assert.equal(state.get('b.test').grantVersion,0);
 await b.bringToFront();await pb.locator('summary').click();assert.equal(await pb.locator('details').evaluate(e=>e.open),true);await pb.getByRole('button',{name:'Belépési engedély állapota'}).click();await pb.getByText('Nézői belépés nincs engedélyezve.',{exact:true}).waitFor();
 await a.bringToFront();await pa.getByRole('button',{name:'Engedély visszavonása'}).click();await pa.getByRole('button',{name:'Megerősítés'}).click();await pa.getByText('Az engedély visszavonva.',{exact:true}).waitFor();
 assert.deepEqual(calls.map(x=>[x[0],x[1]]),[['a.test','GET'],['a.test','POST'],['b.test','GET'],['a.test','POST']]);
});
