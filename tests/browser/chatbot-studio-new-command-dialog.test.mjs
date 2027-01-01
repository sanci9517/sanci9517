import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {compileDraft,simulateDraft,syntheticIdentity} from '../../src/core/chatbot-workspace.ts';
const origin='https://creator.test',files=new URL('../../public/',import.meta.url);
test('Új parancs: ellipszis nélkül, mobilon is, ütközés ellenőrzése és izolált próba után menthető',async t=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox']});
 t.after(()=>b.close());const page=await b.newPage({viewport:{width:390,height:840}});page.setDefaultTimeout(7500);
 let draft={prefix:'!',commands:[{id:'one',trigger:'meglevo',aliases:['regi'],template:'Meglévő',enabled:true}],timers:[],moderation:{mode:'dry-run',allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}},revision=3;
 const writes=[],errors=[],unexpected=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url());
  if(u.origin!==origin)return r.abort();
  const ok=data=>r.fulfill({status:200,json:{ok:true,data}});
  if(u.pathname==='/api/auth/session')return ok({authenticated:true,user:{id:'local',role:'admin'}});
  if(u.pathname==='/api/admin/ui-preferences')return ok({ownerUserId:'local',theme:'light',experience:'advanced',focusModules:['chatbot'],recentRoutes:['/admin/chatbot'],revision:1});
  if(u.pathname.startsWith('/api/admin/chatbot/')){
   const action=u.pathname.split('/').at(-1);
   if(action==='status')return ok({draftRevision:revision,draft,activeRevision:2,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[]});
   if(action==='simulate'||action==='save'){
    const body=req.postDataJSON();writes.push({action,body});
    assert.equal(body.revision,revision);
    const valid=compileDraft(body.draft,syntheticIdentity("site-default"),revision+1);
    assert.equal(valid.ok,true,JSON.stringify(valid));
    if(action==='simulate')return ok(simulateDraft(valid.draft,'site-default',revision+1,body.text,body.badges,body.liveStatus));
    draft=valid.draft;revision++;return ok({revision,draft});
   }
   if(req.method()==='GET'&&['managed-registration','managed-command-runtime'].includes(action))return ok({available:false,ready:false});
   unexpected.push(action);
   return r.fulfill({status:404,json:{ok:false,error:{code:'FIXTURE_NOT_FOUND'}}});
  }
  const p=u.pathname==='/admin/chatbot'?'admin-chatbot.html':u.pathname.slice(1);
  const mime={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'}[p.split('.').at(-1)];
  if(!mime)return r.fulfill({status:404});
  try {return r.fulfill({status:200,contentType:mime,body:await readFile(new URL(p,files))});} catch {return r.fulfill({status:404});}
 });
 await page.goto(origin+'/admin/chatbot#bot-commands');
 const add=page.getByRole('button',{name:'+ Új parancs',exact:true});
 await add.waitFor();await page.waitForFunction(()=>!document.getElementById('add').disabled);
 await add.click();
 const modal=page.getByRole('dialog',{name:'Új parancs',exact:true});
 await modal.waitFor();
 const name=modal.getByRole('textbox',{name:'Parancs neve',exact:true});
 const reply=modal.getByRole('textbox',{name:'Bot válasza',exact:true});
 await modal.getByText('További műveletek',{exact:true}).click();
 await modal.getByRole('button',{name:'Hozzáadás a piszkozathoz'}).click();
 await modal.getByText('Adj meg egy vagy legfeljebb három ékezet nélküli szót.',{exact:false}).waitFor();
 await name.fill('!regi');await reply.fill('Új válasz');
 await modal.getByRole('button',{name:'Hozzáadás a piszkozathoz'}).click();
 await modal.getByText('Ez a parancsnév vagy alias már szerepel a listában.',{exact:true}).waitFor();
 assert.equal(writes.length,0);
 await name.fill('!koszonto');await reply.fill('Szia, {{user.display_name}}!');
 await modal.getByText('Aliasok és elérhetőség',{exact:true}).click();
 await modal.getByLabel('Más néven is hívható (opcionális)').fill('szia');
 const savedBefore=await page.locator('#draft').inputValue();
 await modal.getByRole('button',{name:'Próba üzenetküldés nélkül'}).click();
 await modal.getByText('Próbaválasz: Szia, TesztNéző!',{exact:true}).waitFor();
 assert.equal(writes[0].body.text,'!koszonto');
 assert.equal(await page.locator('#draft').inputValue(),savedBefore);
 for(const width of [320,390,1366]){
  await page.setViewportSize({width,height:840});
  assert.ok(await modal.evaluate(e=>{const r=e.getBoundingClientRect();return Math.abs(r.left+r.width/2-document.documentElement.clientWidth/2)<=2&&r.width<=innerWidth&&e.scrollWidth<=e.clientWidth+1;}));
 }
 await modal.getByLabel('Kik használhatják?').selectOption('moderator');
 await modal.getByLabel('Állapot a piszkozatban').selectOption('disabled');
 const saveButton=modal.getByRole('button',{name:'Hozzáadás és mentés',exact:true});
 const saveWidth=(await saveButton.boundingBox()).width;
 assert.ok(Math.abs(saveWidth-(await name.boundingBox()).width)<3);
 await saveButton.click();
 await page.getByText('Piszkozat mentve: 4',{exact:true}).waitFor();
 await page.getByText('Mentve a piszkozatba. Az éles bot változatlan.',{exact:true}).waitFor();
 assert.deepEqual(writes.map(x=>x.action),['simulate','save']);
 const saved=draft.commands.find(c=>c.trigger==='koszonto');
 assert.equal(saved.aliases[0],'szia');
 assert.equal(saved.enabled,false);
 assert.deepEqual(saved.roles.anyOf,['moderator']);
 await add.click();await name.fill('!info set rules');await reply.fill('Helyi szabályok');await saveButton.click();
 await page.getByText('Piszkozat mentve: 5',{exact:true}).waitFor();
 const nested=draft.commands.find(c=>c.trigger==='info set rules');assert.ok(nested);assert.deepEqual(nested.aliases,[]);assert.equal(nested.template,'Helyi szabályok');
 await page.reload();
 await page.waitForFunction(()=>!document.getElementById('add').disabled);
 const card=page.locator('#commands [data-trigger=koszonto]');await card.waitFor();
 await add.click();
 await modal.waitFor();
 await name.press('Escape');
 await modal.waitFor({state:'hidden'});
 assert.equal(await add.evaluate(e=>e===document.activeElement),true);
 assert.deepEqual(unexpected,[]);
 assert.deepEqual(errors,[]);
});
