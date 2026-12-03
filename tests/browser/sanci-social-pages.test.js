import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const url='https://sanci.test';
const invite='https://discord.gg/RWBCYNMqy';
const fixture=(variant)=>`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/sanci-social-pages.css">
<style>body{margin:0;color:white;background:#18131b}main{width:calc(100% - 24px);max-width:1100px;margin:auto}[data-dd-role=lobby-grid]{display:grid}[data-dd-role=edition-intro]{display:grid;align-content:center;justify-items:start;gap:12px}[data-dd-role=lobby-faq]{padding:16px}</style>
<main data-dd-root="${variant==='partners'?'partnerek':'community'}">
${variant==='partners'?`<section data-dd-role="partner-brief"><div data-content-type="text">AZ ELSŐ ÜZENETHEZ</div><h2>Három dolog elég.</h2><div data-content-type="text">Mi az ötlet, kiknek szól, és mikorra tervezitek? Első üzenetnek ennyi elég.</div><a href="/p/contact">Kapcsolat</a></section>`:
`<section data-dd-role="lobby-grid"><section data-dd-role="edition-intro"><h1>Jössz a körre?</h1><a href="${variant==='wrong'?'https://discord.gg.evil.test/other':variant==='new-invite'?'https://discord.com/invite/replacement-2026':invite}" data-dd-button="primary">Csatlakozom a Discordhoz</a></section><div data-dd-role="lobby-image"></div></section>
<section data-dd-role="lobby-faq"><h2>Így indulj.</h2><details><summary>Kell játszanom, hogy csatlakozzak?</summary><p>Nem, beszélgetni is lehet.</p></details></section>`}
</main><script type="module">import {enhanceSanciCommunity,enhanceSanciPartnerBrief} from "/assets/sanci-community.js";
 const root=document.querySelector('main');
 const setup=root.dataset.ddRoot==='partnerek'?enhanceSanciPartnerBrief:enhanceSanciCommunity;
 setup(root);setup(root);
</script>`;

test('Community keeps the original join button, useful first steps, and accessible copy/jump actions',async t=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
 t.after(()=>b.close());
 for(const [width,variant] of [[320,'community'],[768,'community'],[1366,'community'],[390,'wrong'],[390,'new-invite'],[390,'partners']]){
  const page=await b.newPage({viewport:{width,height:820},reducedMotion:'reduce'});
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw new Error('test denied')}}}));
  await page.route(url+'/**',async route=>{
   const name=new URL(route.request().url()).pathname;
   if(name==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:fixture(variant)});
   if(!/^\/assets\/(?:sanci-depth\/)?[a-z-]+\.(?:css|js|svg)$/.test(name))return route.abort();
   const mime=name.endsWith('.css')?'text/css':name.endsWith('.js')?'text/javascript':'image/svg+xml';
   return route.fulfill({contentType:mime,body:await readFile(new URL('../../public'+name,import.meta.url))});
  });
  await page.goto(url);
  if(variant==='wrong'){
   assert.equal(await page.locator('.dd-lobby-start').count(),0);
   assert.equal(await page.getByRole('button',{name:'Meghívó másolása'}).count(),0);
  }else if(variant==='partners'){
   await page.getByText('Időzítés',{exact:true}).waitFor();
   assert.equal(await page.locator('.dd-partner-steps li').count(),3);
   await page.getByRole('button',{name:'Üzenetváz másolása'}).press('Enter');
   const field=page.getByRole('textbox',{name:'Együttműködési üzenetváz'});
   assert.match(await field.inputValue(),/Ötlet:[\s\S]+Közönség:[\s\S]+Időzítés:/);
   assert.equal(await page.getByRole('link',{name:'Kapcsolat'}).getAttribute('href'),'/p/contact');
  }else{
   await page.getByRole('heading',{name:'Az első köröd itt.'}).waitFor();
   const source=variant==='new-invite'?'https://discord.com/invite/replacement-2026':invite;
   assert.equal(await page.getByRole('link',{name:'Csatlakozom a Discordhoz'}).getAttribute('href'),source);
   assert.equal(await page.locator('.dd-lobby-steps li').count(),3);
   assert.equal(await page.locator('[data-dd-role="lobby-image"]').evaluate(el=>getComputedStyle(el).animationName),'none');
   await page.getByRole('link',{name:'Kezdő lépések ↓'}).press('Enter');
   assert.equal(new URL(page.url()).hash,'#elso-kor');
   await page.getByRole('button',{name:'Meghívó másolása'}).press('Enter');
   const field=page.getByRole('textbox',{name:'Discord-meghívó'});
   assert.equal(await field.inputValue(),source);
   assert.equal(await field.evaluate(e=>document.activeElement===e),true);
   await page.getByText('Kell játszanom, hogy csatlakozzak?',{exact:true}).press('Enter');
   assert.equal(await page.locator('details[open]').count(),1);
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.close();
 }
});
