import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const base=new URL('../../public/',import.meta.url);
test('tenant reward editor uses same-origin exact catalog and historical resolution actions; mobile and stale authorization',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const html=(await readFile(new URL('admin-tenant-chatbot.html',base),'utf8')).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gu,x=>(x.includes('admin-tenant-chatbot-rewards.js')||x.includes('admin-chatbot-reward-review.js'))?x:'');
 const state=(name,cost)=>({host:'https://'+name+'.test',name,cost,rev:1,requests:[],fail:false,revoked:false});
 const a=state('alpha',20),b=state('beta',40);
 const errors=[];
 async function open(s){
  const page=await browser.newPage({viewport:{width:375,height:900}});page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.route('**/*',async r=>{
   const u=new URL(r.request().url());assert.equal(u.origin,s.host);
   if(u.pathname==='/admin/chatbot')return r.fulfill({status:200,body:html,contentType:'text/html'});
   if(u.pathname.startsWith('/api/')){
    assert.equal(r.request().method(),'POST');assert.equal(u.search,'');const action=u.pathname.split('/').at(-1),body=r.request().postDataJSON();s.requests.push({action,body});
    if(s.revoked)return r.fulfill({status:403,json:{ok:false}});
    if(s.hold&&action==='reward-list')await s.hold;
    if(s.fail&&action==='reward-save')return r.fulfill({status:503,json:{ok:false}});
    assert.ok(!Object.hasOwn(body,'siteId')&&!Object.hasOwn(body,'actorId'));
    let data;
    if(action==='reward-list'){assert.deepEqual(body,{});data={pointsKind:'sanci_virtual',sampledAtMs:Date.now(),reservationAvailable:false,catalog:[{reward_id:'same',revision:s.rev,title:s.name+' private',description:'Desc',cost:s.cost,enabled:1,stock:5,cooldown_seconds:0,starts_at_ms:null,ends_at_ms:null,claimed_stock:1,actor_id:'owner',updated_at_ms:1796550000000}],redemptions:[{redemption_id:'same-claim',reward_title:s.name+' claim',user_id:'12345',cost:s.cost,status:s.claim??'reserved',created_at_ms:1796550000000,updated_at_ms:1796550000000,platform:'twitch',reward_id:'same',reward_revision:1,reward_description:'Desc',active_revision:1,status_revision:s.claim?2:1,actor_id:'owner',reason:s.claim?'Nem teljesült':null}]};}
    else if(action==='reward-save'){assert.equal(body.confirm,true);assert.equal(body.expectedRevision,s.rev);assert.equal(body.rewardId,'same');s.rev++;s.cost=body.cost;data={status:'applied'};}
    else if(action==='reward-history'){assert.deepEqual(body,{redemptionId:'same-claim'});data={sampledAtMs:Date.now(),history:[{status:'reserved',status_revision:1,actor_id:'owner',created_at_ms:1796550000000,reason:null},...(s.claim?[{status:s.claim,status_revision:2,actor_id:'owner',created_at_ms:1796550000000,reason:'Nem teljesült'}]:[])]};}
    else if(action==='reward-resolve'){assert.deepEqual(body,{redemptionId:'same-claim',expectedStatus:'reserved',decision:'confirmed_failed',reason:'Nem teljesült',confirm:true});s.claim='refunded';data={status:'applied'};}
    else assert.fail(action);
    return r.fulfill({status:200,json:{ok:true,data}});
   }
   const name=u.pathname.slice(1);if(!['assets/admin-chatbot-reward-review.js','assets/admin-tenant-chatbot-rewards.js','assets/admin-tenant-chatbot.css','admin-chatbot.css','assets/admin-tenant-home.css'].includes(name))return r.fulfill({status:404});
   return r.fulfill({status:200,body:await readFile(new URL(name,base),'utf8'),contentType:name.endsWith('.js')?'text/javascript':'text/css'});
  });
  await page.goto(s.host+'/admin/chatbot');await page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-status',{detail:{managedPointsReadAvailable:true}})));
  const panel=page.locator('#tenant-reward-management');await panel.getByRole('button',{name:'Jutalmak frissítése'}).click();await panel.getByText(s.name+' private',{exact:true}).waitFor();return {page,panel};
 }
 const A=await open(a),B=await open(b);assert.doesNotMatch(await A.panel.textContent(),/beta private/);assert.doesNotMatch(await B.panel.textContent(),/alpha private/);
 await A.panel.getByRole('button',{name:'Szerkesztés',exact:true}).click();
 await A.panel.locator('#tenant-reward-cost').fill('35');
 await A.panel.getByRole('button',{name:'Jutalom mentése',exact:true}).click();await A.panel.getByText('Módosítás igazolva, saját katalógus frissítve.').waitFor();
 assert.equal(a.cost,35);assert.equal(b.cost,40);
 await B.panel.getByRole('button',{name:'Részletek',exact:true}).click();await B.panel.getByText(/Foglalt/,{exact:false}).last().waitFor();
 await B.panel.locator('#tenant-reward-decision').selectOption('confirmed_failed');await B.panel.locator('#tenant-reward-reason').fill('Nem teljesült');await B.panel.getByRole('button',{name:'Döntés rögzítése',exact:true}).click();await B.panel.getByText('Módosítás igazolva, saját katalógus frissítve.').waitFor();
 assert.equal(b.claim,'refunded');assert.equal(a.claim,undefined);
 assert.ok(await A.page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'mobile no horizontal overflow');
 // Uncertain write: block all repeat mutation until fresh explicit list.
 a.fail=true;await A.panel.getByRole('button',{name:'Szerkesztés',exact:true}).click();await A.panel.locator('#tenant-reward-cost').fill('50');await A.panel.getByRole('button',{name:'Jutalom mentése',exact:true}).click();await A.panel.getByText(/Frissíts a mentés/).waitFor();const blockedSave=A.panel.locator('button').filter({hasText:'Jutalom mentése'});assert.equal(await blockedSave.isHidden(),true);assert.equal(await blockedSave.isDisabled(),true);assert.equal(await A.panel.getByRole('button',{name:'Jutalmak frissítése'}).isEnabled(),true);
 a.fail=false;await A.panel.getByRole('button',{name:'Jutalmak frissítése'}).click();await A.panel.getByText('alpha private',{exact:true}).waitFor();
 // In-flight result from previous authorization may not repopulate DOM.
 let release;a.hold=new Promise(r=>release=r);await A.panel.getByRole('button',{name:'Jutalmak frissítése'}).click();await A.page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-workspace-invalidated')));release();await A.page.waitForTimeout(100);
 assert.doesNotMatch(await A.panel.textContent(),/alpha private|alpha claim/);assert.equal(await A.panel.getByRole('button',{name:'Jutalmak frissítése'}).isDisabled(),true);assert.deepEqual(errors,[]);
});
