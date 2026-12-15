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
    if(width<681){
      assert.equal(await page.locator('#calendar').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),1);
      const touch=await page.locator('#calendar .day .action').first().boundingBox();
      assert.ok(touch&&touch.height>=44,'every date keeps a large Add button');
    }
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

test('Creator publication status is visible in both calendar views and actions wrap on mobile',async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox']});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1366,height:900}});
  const scope='/creator/fixture',writes=[],errors=[];
  const now=new Date();
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  let item={id:'1d084f6e-12f2-45f7-9154-007bdb0b1833',title:'Próbaadás',platform:'Twitch',startsAt:day+'T18:00',endsAt:null,status:'scheduled',notes:'Privát',url:null,imageAssetId:null,published:true,publicationState:'modified'};
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>d.accept());
  await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin!==origin)return route.abort();
    const json=data=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,data})});
    if(u.pathname===scope+'/schedule-data')return json([item]);
    if(u.pathname===scope+'/media')return json({assets:[]});
    if(u.pathname===scope+'/schedule-publication'){
      assert.equal(req.method(),'PUT');const data=req.postDataJSON();writes.push(data);
      item={...item,published:data.publish,publicationState:data.publish?'published':'private'};return json({id:item.id,published:data.publish});
    }
    if(u.pathname===scope+'/schedule'){
      const template=(await file('admin-schedule.html')).toString('utf8');
      // Keep the real schedule HTML and styles; omit unrelated Admin shell.
      const body=template.replace('<main class="wrap">','<main class="wrap" data-creator-scope="'+scope+'">').replace(/<script src="\/admin-shell\.js[^"]*" defer><\/script>/,'');
      return route.fulfill({status:200,contentType:'text/html',body});
    }
    try{return route.fulfill({status:200,contentType:u.pathname.endsWith('.css')?'text/css':'text/javascript',body:await file(u.pathname.slice(1))});}
    catch{return route.fulfill({status:404,body:''});}
  });
  await page.goto(origin+scope+'/schedule');
  const card=page.locator('#calendar .event');
  await card.waitFor();
  assert.match(await card.textContent(),/Nem közzétett módosítás/);
  await page.locator('#calendar-list').click();
  assert.match(await card.textContent(),/Nem közzétett módosítás/);
  await card.click();assert.match(await page.locator('#event-feedback').textContent(),/külön közzétételt igényel/);
  await page.locator('#cancel-event').click();
  await page.locator('.v3-schedule-history summary').click();
  const row=page.locator('#items .item');
  const publish=row.locator('[data-schedule-publish]');
  assert.equal(await publish.textContent(),'Módosítások közzététele');
  for(const width of [320,390,850]){
    await page.setViewportSize({width,height:844});
    const fits=await row.evaluate(el=>{const box=el.getBoundingClientRect();return [...el.querySelectorAll('.item-actions button')].every(b=>{const r=b.getBoundingClientRect();return r.left>=box.left-1&&r.right<=box.right+1;});});
    assert.ok(fits,'publication actions fit their card at '+width);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no document overflow at '+width);
  }
  await publish.focus();await page.keyboard.press('Enter');
  await page.waitForFunction(()=>document.querySelector('[data-schedule-publish]')?.textContent==='Újbóli közzététel');
  assert.match(await card.textContent(),/Közzétéve/);
  await page.waitForFunction(()=>document.activeElement?.dataset.schedulePublish==='true');
  await row.getByRole('button',{name:'Közzététel visszavonása',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('[data-schedule-publish]')?.textContent==='Közzététel');
  assert.match(await card.textContent(),/Privát/);
  assert.deepEqual(writes,[{id:item.id,publish:true},{id:item.id,publish:false}]);
  assert.deepEqual(errors,[]);
});
