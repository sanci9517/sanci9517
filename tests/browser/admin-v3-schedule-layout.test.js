import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import test from 'node:test';
import assert from 'node:assert/strict';
const origin='https://schedule-v3.test';
const file=(path)=>readFile(new URL('../../public/'+path,import.meta.url));
test('the v3 Adásrend keeps real calendar and edit workflow usable on desktop and phone',async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox']});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1366,height:900}});
  const errors=[];const writes=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin!==origin)return route.abort();
    const json=data=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,data})});
    if(u.pathname==='/api/auth/session')return json({authenticated:true,user:{id:'fixture',role:'editor'}});
    if(u.pathname==='/api/admin/ui-preferences') return json({ownerUserId:'fixture',theme:'light',experience:'advanced',focusModules:['live'],recentRoutes:[],revision:1});
    if(u.pathname==='/api/admin/media')return json({assets:[]});
    if(u.pathname==='/api/admin/schedule'){
      if(req.method()!=='GET')writes.push(req.method());
      return json([]);
    }
    const p=u.pathname==='/admin/schedule'?'admin-schedule.html':u.pathname.slice(1);
    try{return route.fulfill({status:200,contentType:p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':'text/javascript',body:await file(p)});}
    catch{return route.fulfill({status:404,body:''});}
  });
  await page.goto(origin+'/admin/schedule');
  await page.locator('#calendar .day').first().waitFor();
  assert.equal(await page.locator('#calendar .day').count(),7);
  assert.equal(await page.locator('#calendar').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),7);
  const label=await page.locator('#week-label').textContent();
  await page.getByRole('button',{name:'Következő hét'}).click();
  assert.notEqual(await page.locator('#week-label').textContent(),label);
  await page.getByRole('button',{name:'Ez a hét'}).click();
  assert.equal(await page.locator('#week-label').textContent(),label);
  await page.getByRole('link',{name:'Új adás felvétele',exact:true}).click();
  assert.ok(page.url().endsWith('#edit-title'));
  assert.ok(await page.locator('#event-form').isVisible());
  for(const width of [320,390,850]){
    await page.setViewportSize({width,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no overflow at '+width);
    if(width<681)assert.equal(await page.locator('#calendar').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),1);
  }
  assert.deepEqual(writes,[]);
  assert.deepEqual(errors,[]);
});
