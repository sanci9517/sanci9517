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
 const changes=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 let state={revision:1,draft:{revision:1,siteId:'style-fixture',tokens:defaultTokens()},published:null,history:[]};
 await page.route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url());
  if(u.origin!==origin)return r.abort();
  const ok=data=>r.fulfill({status:200,json:{ok:true,data}});
  if(u.pathname==='/api/auth/session')return ok({authenticated:true,user:{id:'local',role:'admin'}});
  if(u.pathname==='/api/admin/ui-preferences')return ok({ownerUserId:'local',theme:'light',experience:'advanced',focusModules:['website'],recentRoutes:[],revision:1});
  if(u.pathname==='/api/admin/presentation'){
   if(req.method()==='PUT'){
    const body=req.postDataJSON();changes.push(body);
    const draft={...state.draft,tokens:body.tokens,revision:state.revision+1,updatedAt:'2026-12-11T10:00:00Z'};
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
 assert.equal(changes.length,0);
 await page.locator('#device').selectOption('mobile');
 assert.ok(await page.locator('#preview').evaluate(e=>e.classList.contains('mobile')));
 await page.locator('#save').click();
 await page.getByText('Piszkozat mentve. Az élő oldalak változatlanok.').waitFor();
 assert.equal(changes[0].publish,false);
 page.once('dialog',d=>d.dismiss());
 await page.locator('#publish').click();
 assert.equal(changes.length,1);
 page.once('dialog',d=>d.accept());
 await page.locator('#publish').click();
 await page.getByText('A közös webhelystílusok publikálva.').waitFor();
 assert.equal(changes[1].publish,true);
 for(const width of [320,390,850,1366]){
  await page.setViewportSize({width,height:900});
  if(width<=900)await page.locator('.admin-sidebar').waitFor({state:'hidden'});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'layout fits '+width);
  if(process.env.SANCI_V3_SCREENSHOTS&&width===390)await page.screenshot({path:'/tmp/sanci-v3-brand-mobile.png'});
 }
 assert.deepEqual(errors,[]);
});
