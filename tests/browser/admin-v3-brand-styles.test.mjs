import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { defaultTokens } from '../../public/editor-v2/core/design-tokens.js';
const origin='https://styles-v3.test';
test('Arculat v3 previews real colors and keeps draft saving distinct from confirmed publishing',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox']});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1366,height:900}});
 page.setDefaultTimeout(6000);
 const changes=[],errors=[];let actor='local',delayWrite=false,releaseWrite,usageMode='valid',releaseUsage,usageReads=0;
 page.on('pageerror',e=>errors.push(e.message));
 let state={revision:1,draft:{revision:1,siteId:'style-fixture',tokens:defaultTokens()},published:null,history:[]};
 await page.route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url());
  if(u.origin!==origin)return r.abort();
  const ok=data=>r.fulfill({status:200,json:{ok:true,data}});
  if(u.pathname==='/api/auth/session')return ok({authenticated:true,user:{id:actor,role:'admin'}});
  if(u.pathname==='/api/admin/ui-preferences')return ok({ownerUserId:'local',theme:'light',experience:'advanced',focusModules:['website'],recentRoutes:[],revision:1});
  if(u.pathname==='/api/admin/presentation'){
   if(u.searchParams.has('usage')){usageReads++;assert.equal(req.method(),'GET');assert.equal(u.searchParams.get('expectedOwnerId'),actor);assert.equal(u.searchParams.get('expectedSiteId'),'style-fixture');assert.equal(u.searchParams.get('expectedRevision'),String(state.revision));if(usageMode==='hold')await new Promise(resolve=>{releaseUsage=resolve});const ref={kind:'page-draft',state:'current',sourceId:'one',label:'Own sample',revision:2,nodeId:'one-heading',field:'responsive.mobile.color',linkedInstance:false};return ok({siteId:usageMode==='foreign'?'foreign':'style-fixture',token:'colors.primary',presentationRevision:state.revision,sampledAt:new Date(Date.now()-(usageMode==='expired'?61000:0)).toISOString(),complete:true,scope:'current-saved-visible-snapshots',snapshotCount:1,snapshotCounts:{'page-draft:current':1},references:[ref]})}
   if(req.method()==='PUT'){
    const body=req.postDataJSON();changes.push(body);if(delayWrite)await new Promise(resolve=>{releaseWrite=resolve});
    const draft={...state.draft,tokens:body.restoreRevision!==undefined?state.published.tokens:body.tokens,revision:state.revision+1,updatedAt:'2026-12-11T10:00:00Z'};
    state={revision:draft.revision,draft,published:body.publish?{...draft,status:'published'}:state.published,history:[]};
   }
   return ok(state);
  }
  const path=u.pathname==='/admin/design'?'admin-design.html':u.pathname.slice(1);
  const mime={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'}[path.split('.').at(-1)];
  if(!mime)return r.fulfill({status:404});
  try {return r.fulfill({status:200,contentType:mime,body:await readFile(new URL('../../public/'+path,import.meta.url))});}
  catch {return r.fulfill({status:404});}
 });
 await page.goto(origin+'/admin/design');
 await page.locator('body.admin-shell-ready').waitFor();
 await page.getByText('Mentett változat: 1 · Még nem tették közzé').waitFor();
 const color=page.locator('[id="colors.primary"]');
 await color.fill('#a22d36');
 assert.equal(await page.locator('#preview').evaluate(e=>e.style.getPropertyValue('--creator-colors-primary').trim()),'#a22d36');
 assert.equal(changes.length,0);assert.equal(usageReads,0,'typing never requests dependency data');
 const usageButton=page.getByRole('button',{name:'Márkaszín felhasználási helyei'}),usage=page.locator('#brand-usage-dialog');await usageButton.click();await page.waitForFunction(()=>document.querySelector('#brand-usage-status').textContent.includes('1 mentett hivatkozás'));assert.equal(await usage.locator('li').count(),1);assert.match(await usage.innerText(),/helyi, nem mentett/);assert.equal(changes.length,0);
 for(const mode of ['foreign','expired']){usageMode=mode;await usage.locator('#brand-usage-refresh').click();await page.waitForFunction(()=>document.querySelector('#brand-usage-status').textContent.includes('nem igazolható'));assert.equal(await usage.locator('li').count(),0);}
 usageMode='hold';const pending=page.waitForResponse(r=>new URL(r.url()).searchParams.has('usage'));await usage.locator('#brand-usage-refresh').click();for(let n=0;!releaseUsage&&n<500;n++)await new Promise(resolve=>setTimeout(resolve,10));assert.ok(releaseUsage);await page.keyboard.press('Escape');releaseUsage();await pending;await usage.waitFor({state:'hidden'});assert.equal(await usage.locator('li').count(),0);assert.equal(await usageButton.evaluate(el=>document.activeElement===el),true);assert.equal(changes.length,0);
 usageMode='valid';
 await page.locator('#device').selectOption('mobile');
 assert.ok(await page.locator('#preview').evaluate(e=>e.classList.contains('mobile')));
 await page.getByRole('button',{name:'Tipográfia',exact:true}).click();assert.equal(await color.isVisible(),false);assert.equal(await page.locator('[id="typography.font"]').isVisible(),true);await page.getByRole('button',{name:'Színek',exact:true}).click();assert.equal(await color.inputValue(),'#a22d36');
 delayWrite=true;await page.locator('#save').click();await page.waitForFunction(()=>document.querySelector('#save').disabled);for(let n=0;!releaseWrite&&n<500;n++)await new Promise(resolve=>setTimeout(resolve,10));assert.ok(releaseWrite,'write request arrived');assert.equal(await color.isDisabled(),true);assert.equal(await page.locator('#publish').isDisabled(),true);releaseWrite();delayWrite=false;
 await page.getByText('Piszkozat mentve. Az élő oldalak változatlanok.').waitFor();
 assert.equal(changes[0].publish,false);
 await page.locator('#publish').click();const dialog=page.getByRole('dialog',{name:'Közös stílusok közzététele'});await dialog.waitFor();
 assert.equal(await dialog.getByText(/Minden közös stílust használó élő oldal/).isVisible(),true);
 await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});assert.equal(changes.length,1);
 await page.locator('#publish').click();await dialog.getByRole('button',{name:'Stílusok közzététele',exact:true}).click();
 await dialog.waitFor({state:'hidden'});await page.locator('#status').getByText('A közös webhelystílusok publikálva.').waitFor();
 assert.equal(changes[1].publish,true);
 await page.locator('#history').evaluate(e=>e.closest('details').open=true);
 await page.locator('#restore').click();const restore=page.getByRole('dialog',{name:'Korábbi változat visszaállítása'});await restore.waitFor();
 await restore.getByRole('button',{name:'Mégse'}).click();await restore.waitFor({state:'hidden'});assert.equal(changes.length,2);
 await page.locator('#restore').click();await restore.getByRole('button',{name:'Visszaállítás piszkozatként'}).click();await restore.waitFor({state:'hidden'});await page.locator('#status').getByText('Korábbi változat visszaállítva piszkozatként.').waitFor();
 assert.deepEqual(changes[2],{expectedRevision:3,restoreRevision:3});
 await color.fill('#123456');assert.equal(await page.evaluate(()=>localStorage.getItem('creator-design-draft:v2:local:style-fixture')!==null),true);
 actor='other';await page.locator('#save').click();await page.getByText(/A munkamenet megváltozott/).waitFor();assert.equal(changes.length,3);
 await page.reload();await page.getByText('Betöltve · 4. változat').waitFor();assert.equal(await color.inputValue(),'#a22d36');assert.equal(await page.locator('#save').isDisabled(),true);
 for(const width of [320,390,850,1366]){
  await page.setViewportSize({width,height:900});
  if(width<=900)await page.locator('.admin-sidebar').waitFor({state:'hidden'});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'layout fits '+width);
  if(process.env.SANCI_V3_SCREENSHOTS&&width===390)await page.screenshot({path:'/tmp/sanci-v3-brand-mobile.png'});
 }
 assert.deepEqual(errors,[]);
});
