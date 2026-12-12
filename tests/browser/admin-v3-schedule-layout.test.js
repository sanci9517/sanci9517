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
  const errors=[];const writes=[];let items=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin!==origin)return route.abort();
    const json=data=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,data})});
    if(u.pathname==='/api/auth/session')return json({authenticated:true,user:{id:'fixture',role:'editor'}});
    if(u.pathname==='/api/admin/ui-preferences') return json({ownerUserId:'fixture',theme:'light',experience:'advanced',focusModules:['live'],recentRoutes:[],revision:1});
    if(u.pathname==='/api/admin/media')return json({assets:[]});
    if(u.pathname==='/api/admin/schedule'){
      if(req.method()==='POST'){const body=req.postDataJSON();writes.push(body);const item={...body,id:'fixture-1',displayTime:'20:05'};items=[item];return json(item);}
      return json(items);
    }
    if(u.pathname==='/api/admin/schedule/media'){
      assert.equal(req.method(),'PUT');return json({});
    }
    const p=u.pathname==='/admin/schedule'?'admin-schedule.html':u.pathname.slice(1);
    try{return route.fulfill({status:200,contentType:p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':'text/javascript',body:await file(p)});}
    catch{return route.fulfill({status:404,body:''});}
  });
  await page.goto(origin+'/admin/schedule');
  await page.locator('#calendar .day').first().waitFor();
  assert.equal(await page.locator('#calendar .day').count(),7);
  assert.equal(await page.locator('#calendar').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),7);
  await page.getByRole('button',{name:'Lista',exact:true}).click();
  assert.equal(await page.locator('#calendar-list').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#calendar-week').getAttribute('aria-pressed'),'false');
  assert.equal(await page.locator('#calendar .day').count(),7,'list mode retains the same seven days');
  assert.equal(await page.locator('#calendar').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),1);
  for(const width of [320,390]){
    await page.setViewportSize({width,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'list mode fits '+width);
    assert.equal(await page.locator('#calendar .day').count(),7);
  }
  assert.deepEqual(writes,[],'changing view never saves an event');
  await page.setViewportSize({width:1366,height:900});
  await page.getByRole('button',{name:'Hét',exact:true}).click();
  assert.equal(await page.locator('#calendar-week').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#calendar').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),7);
  const label=await page.locator('#week-label').textContent();
  await page.getByRole('button',{name:'Következő hét'}).click();
  assert.notEqual(await page.locator('#week-label').textContent(),label);
  await page.getByRole('button',{name:'Ez a hét'}).click();
  assert.equal(await page.locator('#week-label').textContent(),label);
  assert.equal(await page.locator('#event-form').isVisible(),false);
  await page.locator('#new-event').click();
  assert.ok(await page.locator('#event-form').isVisible());
  for(const width of [320,390,850]){
    await page.setViewportSize({width,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no overflow at '+width);
    const box=await page.locator('#event-dialog').boundingBox();assert.ok(Math.abs(box.x+box.width/2-width/2)<2);
    if(width<681)assert.equal(await page.locator('#calendar').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),1);
  }
  await page.locator('[name=title]').fill('Ne mentse');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.activeElement?.id==='new-event');
  assert.deepEqual(writes,[]);
  await page.locator('#new-event').click();
  assert.equal(await page.locator('[name=title]').inputValue(),'');
  await page.locator('[name=title]').fill('Próbaadás');
  await page.locator('[name=startsAt]').fill('2026-12-11T20:05');
  await page.locator('#save-event').click();
  await page.locator('#event-dialog').waitFor({state:'hidden'});
  assert.equal(writes.length,1);assert.equal(writes[0].title,'Próbaadás');
  await page.goto(origin+'/admin/schedule#edit-title');
  await page.locator('#event-dialog').waitFor({state:'visible'});
  await page.locator('#cancel-event').click();
  assert.equal(writes.length,1);
  assert.deepEqual(errors,[]);
});
