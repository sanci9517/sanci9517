import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const origin = 'https://admin-experience.test';
const root = new URL('../../', import.meta.url);
const defaultSession = {ok:true,data:{authenticated:true,user:{id:'user-a',role:'admin'}}};
const defaultPreferences = {ok:true,data:{ownerUserId:'user-a',theme:'dark',experience:'advanced',focusModules:['live','media'],recentRoutes:[],revision:7}};

async function openExperiencePage(t, {session=defaultSession, preferences=defaultPreferences, holdPreferences=false, conflict=null}={}) {
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined, args:['--no-sandbox']});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:390,height:844}});
  const requests=[];
  const routeWrites=[];
  let releasePreferences;
  const preferenceGate = new Promise(resolve => { releasePreferences=resolve; });
  const state={session,preferences,requests,routeWrites,holdPreferences,releasePreferences,conflict};
  await page.route('**/*', async route => {
    const request=route.request(), url=new URL(request.url()), path=url.pathname;
    if(url.origin!==origin) return route.abort();
    if(path==='/admin-shell.js'||path==='/admin-shell.css'||path==='/admin-design-system.css'||path==='/admin-chatbot.css'||path==='/admin-chatbot-flow.css'){
      const files={'/admin-shell.js':'public/admin-shell.js','/admin-shell.css':'public/admin-shell.css','/admin-design-system.css':'public/admin-design-system.css','/admin-chatbot.css':'public/admin-chatbot.css','/admin-chatbot-flow.css':'public/admin-chatbot-flow.css'};
      const file=files[path];
      return route.fulfill({status:200,contentType:path.endsWith('.js')?'text/javascript':'text/css',body:await readFile(new URL(file,root),'utf8')});
    }
    if(path==='/api/auth/session') return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(state.session)});
    if(path==='/api/admin/ui-preferences'){
      if(request.method()==='GET'){
        if(state.holdPreferences) await preferenceGate;
        return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(state.preferences)});
      }
      const body=request.postDataJSON();
      if(request.method()==='POST'){
        state.routeWrites.push({method:'POST',body,headers:request.headers()});
        state.preferences={ok:true,data:{...state.preferences.data,recentRoutes:[body.path,...state.preferences.data.recentRoutes.filter(path=>path!==body.path)].slice(0,5),revision:state.preferences.data.revision+1}};
      } else {
        state.requests.push({method:request.method(),body,headers:request.headers()});
        if(state.conflict){
          return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify(state.conflict)});
        }
        state.preferences={ok:true,data:{...state.preferences.data,...body,revision:state.preferences.data.revision+1}};
      }
      return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(state.preferences)});
    }
    if(path==='/fixture') return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><html lang="hu" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Chatbot · Creator Platform</title><link rel="stylesheet" href="/admin-shell.css"><link rel="stylesheet" href="/admin-chatbot.css"><link rel="stylesheet" href="/admin-chatbot-flow.css"><script>history.replaceState(null,"","/admin/chatbot");</script></head><body><main><h1>Chatbot</h1><section class="bot-panel" id="fixture-bot-panel"><h2>Parancs</h2><button>Próba</button></section><section id="chatbot-flow-editor"><div class="cb-flow-stage"><button class="cb-flow-trigger">Indító</button><div class="cb-flow-node">Művelet</div></div></section></main><script src="/admin-shell.js" defer></script></body></html>'});
    return route.fulfill({status:404,body:'Not found'});
  });
  await page.goto(origin+'/fixture');
  await page.locator('#adminExperience').waitFor({state:'attached'});
  return {page,state};
}

test('shared Admin profile stays unavailable until server identity and tenant preference match, then persists without dropping focus modules', async t => {
  const {page,state}=await openExperiencePage(t,{holdPreferences:true});
  const select=page.locator('#adminExperience');
  assert.equal(await select.isDisabled(),true);
  assert.equal(await page.locator('body').getAttribute('data-admin-experience'),null);
  state.releasePreferences();
  await page.waitForFunction(()=>document.querySelector('#adminExperience')?.disabled===false);
  assert.deepEqual(await select.locator('option').evaluateAll(nodes=>nodes.map(node=>node.value)),['beginner','advanced','pro']);
  assert.equal(await select.inputValue(),'advanced');
  assert.equal(await page.locator('body').getAttribute('data-admin-experience'),'advanced');
  assert.equal(await select.locator('xpath=ancestor::details[contains(@class,"admin-preferences-disclosure")]').count(),1,
    'personal display density is available from the rail settings, not the global action row');
  assert.equal(await page.locator('.admin-shell-actions #adminExperience').count(),0);
  const toolbar = await page.evaluate(() => {
    const bar = document.querySelector('.admin-shell-bar');
    const nodes = [bar.querySelector('.admin-menu-toggle'), bar.querySelector('.admin-breadcrumb'), bar.querySelector('.admin-shell-actions')];
    const tops = nodes.map(node => node.getBoundingClientRect().top);
    return {height: bar.getBoundingClientRect().height, spread: Math.max(...tops) - Math.min(...tops)};
  });
  assert.ok(toolbar.height <= 70 && toolbar.spread <= 2, `v3 mobile toolbar stays on one row: ${JSON.stringify(toolbar)}`);
  await page.locator('.admin-menu-toggle').click();
  await page.locator('.admin-sidebar.is-open').waitFor();
  await page.locator('.admin-preferences-disclosure > summary').click();
  assert.equal(await select.isVisible(),true,'the retained density setting is available inside the opened navigation drawer');
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('main')).fontSize==='15px');
  await page.keyboard.press('Escape');
  await page.locator('.admin-sidebar.is-open').waitFor({state:'detached'});
  assert.deepEqual(await page.locator('main').evaluate(el=>({font:getComputedStyle(el).fontSize,width:getComputedStyle(el).maxWidth})),{font:'15px',width:'1440px'});
  const themeToggle=page.locator('#adminThemeToggle');
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  assert.equal(await themeToggle.getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'),'#101216');
  const darkPalette=await page.evaluate(()=>({
    panel:getComputedStyle(document.querySelector('#fixture-bot-panel')).backgroundColor,
    trigger:getComputedStyle(document.querySelector('.cb-flow-trigger')).backgroundColor,
    triggerBorder:getComputedStyle(document.querySelector('.cb-flow-trigger')).borderTopColor,
    node:getComputedStyle(document.querySelector('.cb-flow-node')).backgroundColor
  }));
  assert.deepEqual(darkPalette,{panel:'rgb(28, 31, 38)',trigger:'rgb(23, 25, 31)',triggerBorder:'rgb(255, 123, 131)',node:'rgb(23, 25, 31)'});
  await themeToggle.click();
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='light'&&document.querySelector('.admin-experience-status')?.textContent.includes('Téma mentve'));
  assert.equal(await themeToggle.getAttribute('aria-pressed'),'false');
  assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'),'#f5f5f8');
  assert.deepEqual(state.routeWrites.map(write=>write.body),[{ownerUserId:'user-a',path:'/admin/chatbot'}]);
  assert.deepEqual(state.requests[0].body,{ownerUserId:'user-a',baseRevision:8,theme:'light',experience:'advanced',focusModules:['live','media']});
  await page.locator('.admin-menu-toggle').click();
  await page.locator('.admin-sidebar.is-open').waitFor();
  await select.selectOption('beginner');
  await page.waitForFunction(()=>document.body.dataset.adminExperience==='beginner'&&document.querySelector('.admin-experience-status')?.textContent.includes('mentve'));
  assert.deepEqual(await page.locator('main').evaluate(el=>({font:getComputedStyle(el).fontSize,width:getComputedStyle(el).maxWidth})),{font:'16px',width:'1240px'});
  await select.selectOption('pro');
  await page.waitForFunction(()=>document.body.dataset.adminExperience==='pro'&&document.querySelector('.admin-experience-status')?.textContent.includes('mentve'));
  assert.deepEqual(await page.locator('main').evaluate(el=>({font:getComputedStyle(el).fontSize,width:getComputedStyle(el).maxWidth})),{font:'14px',width:'1600px'});
  assert.equal(state.requests.length,3);
  assert.deepEqual(state.requests.map(({body})=>body),[
    {ownerUserId:'user-a',baseRevision:8,theme:'light',experience:'advanced',focusModules:['live','media']},
    {ownerUserId:'user-a',baseRevision:9,theme:'light',experience:'beginner',focusModules:['live','media']},
    {ownerUserId:'user-a',baseRevision:10,theme:'light',experience:'pro',focusModules:['live','media']}
  ]);
  assert.ok(state.requests.every(request=>request.headers.origin===origin));
  await page.keyboard.press('Escape');
  await page.locator('.admin-sidebar.is-open').waitFor({state:'detached'});
  const [shell,shellStyle,design]=await Promise.all([
    readFile(new URL('public/admin-shell.js',root),'utf8'),
    readFile(new URL('public/admin-shell.css',root),'utf8'),
    readFile(new URL('public/admin-design-system.css',root),'utf8')
  ]);
  assert.doesNotMatch(shell,/localStorage|sessionStorage/u);
  assert.match(shellStyle,/data-admin-experience="beginner"/u);
  assert.match(shellStyle,/data-admin-experience="advanced"/u);
  assert.match(shellStyle,/data-admin-experience="pro"/u);
  assert.match(design,/prefers-reduced-motion: reduce/u);
  const lightPalette=await page.evaluate(()=>({
    panel:getComputedStyle(document.querySelector('#fixture-bot-panel')).backgroundColor,
    trigger:getComputedStyle(document.querySelector('.cb-flow-trigger')).backgroundColor,
    triggerBorder:getComputedStyle(document.querySelector('.cb-flow-trigger')).borderTopColor
  }));
  assert.deepEqual(lightPalette,{panel:'rgb(255, 255, 255)',trigger:'rgb(250, 250, 253)',triggerBorder:'rgb(165, 30, 43)'});
  for(const width of [320,390,768,1366,1920]){
    await page.setViewportSize({width,height:900});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`no horizontal overflow at ${width}px`);
    if(width===320||width===390){
      const mobileToolbar=await page.evaluate(()=>{
        const bar=document.querySelector('.admin-shell-bar');
        const nodes=[bar.querySelector('.admin-menu-toggle'),bar.querySelector('.admin-breadcrumb'),bar.querySelector('.admin-shell-actions')];
        const tops=nodes.map(node=>node.getBoundingClientRect().top);
        return {height:bar.getBoundingClientRect().height,spread:Math.max(...tops)-Math.min(...tops)};
      });
      assert.ok(mobileToolbar.height<=70&&mobileToolbar.spread<=2,`v3 toolbar stays on one row at ${width}px: ${JSON.stringify(mobileToolbar)}`);
    }
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.match(await page.locator('.admin-shell-bar').evaluate(node=>getComputedStyle(node).animationDuration),/^(?:1e-05|0\.00001)s$/u);
  assert.ok(await page.locator('#adminExperience').evaluate(node=>node.getBoundingClientRect().height>=44));
});

test('preference owner mismatch fails closed and revision conflicts adopt the latest server state without retry', async t => {
  const mismatch=await openExperiencePage(t,{preferences:{ok:true,data:{...defaultPreferences.data,ownerUserId:'user-b'}}});
  await mismatch.page.waitForFunction(()=>document.querySelector('.admin-experience-status')?.textContent.includes('nem igazolható'));
  assert.equal(await mismatch.page.locator('#adminExperience').isDisabled(),true);
  assert.equal(await mismatch.page.locator('body').getAttribute('data-admin-experience'),null);

  const conflict={ok:false,error:{code:'PREFERENCES_CONFLICT',message:'Frissítsd a nézetet.'},data:{ownerUserId:'user-a',theme:'light',experience:'beginner',focusModules:['website'],recentRoutes:['/admin/chatbot'],revision:9}};
  const stale=await openExperiencePage(t,{conflict});
  await stale.page.waitForFunction(()=>document.querySelector('#adminExperience')?.disabled===false);
  await stale.page.locator('.admin-menu-toggle').click();
  await stale.page.locator('.admin-preferences-disclosure > summary').click();
  await stale.page.locator('#adminExperience').selectOption('pro');
  await stale.page.waitForFunction(()=>document.querySelector('.admin-experience-status')?.textContent.includes('közben'));
  assert.equal(await stale.page.locator('#adminExperience').inputValue(),'beginner');
  assert.equal(await stale.page.locator('body').getAttribute('data-admin-experience'),'beginner');
  assert.equal(stale.state.requests.length,1,'stale updates are not retried automatically');

  const accountChanged=await openExperiencePage(t,{conflict:{ok:false,error:{code:'PREFERENCES_OWNER_CHANGED',message:'A fiók közben megváltozott.'}}});
  await accountChanged.page.waitForFunction(()=>document.querySelector('#adminExperience')?.disabled===false);
  await accountChanged.page.locator('.admin-menu-toggle').click();
  await accountChanged.page.locator('.admin-preferences-disclosure > summary').click();
  await accountChanged.page.locator('#adminExperience').selectOption('pro');
  await accountChanged.page.waitForFunction(()=>document.querySelector('#adminExperience')?.disabled===true&&document.querySelector('.admin-experience-status')?.textContent.includes('fiók vagy a munkaterület közben megváltozott'));
  assert.equal(await accountChanged.page.locator('body').getAttribute('data-admin-experience'),null);
  assert.equal(accountChanged.state.requests.length,1,'account changes fail closed without a retry');
});

test('the shared profile remains outside the Visual Editor route and does not change its stylesheets', async () => {
  const [shell,editor]=await Promise.all([
    readFile(new URL('public/admin-shell.js',root),'utf8'),
    readFile(new URL('public/editor-v2/index.html',root),'utf8')
  ]);
  assert.match(shell,/if \(route === "\/admin\/editor" \|\| route\.startsWith\("\/admin\/editor\/"\)\) return;/u);
  assert.doesNotMatch(editor,/admin-experience|admin-design-system\.css|admin-shell\.css|admin-shell\.js/u);
});

test('the v3 menu uses ordered bot subviews, keeps planned rows inert and fits the mobile drawer',async t=>{
 const {page,state}=await openExperiencePage(t);
 const sidebar=page.locator('#adminSidebar'),groups=sidebar.locator('.admin-nav-disclosure > summary');
 assert.deepEqual(await groups.allTextContents(),['Weboldal','Tartalom','Adás és csatornák','Chatbot','Közösség','Üzlet','Analitika','Működtetés','Beállítások']);
 const chat=sidebar.locator('.admin-nav-disclosure').filter({has:page.locator("summary").filter({hasText:/^Chatbot$/})});
 assert.deepEqual(await chat.locator('.admin-nav-links a').allTextContents(),['Bot állapota és próba','Parancsok','Időzítők','Moderáció és szűrők','FAQ és kulcsszavak','Botfiókok és csatornák','Teszt, kiadások és napló']);
 assert.equal(await chat.locator('a[aria-current=page]').getAttribute('href'),'/admin/chatbot');
 await page.evaluate(()=>location.hash='#bot-timers');
 await page.waitForFunction(()=>document.querySelector('#adminSidebar a[aria-current=page]')?.getAttribute('href')==='/admin/chatbot#bot-timers');
 const planned=sidebar.locator('.admin-nav-planned').filter({hasText:'Lábléc'});
 assert.equal(await planned.evaluate(el=>el.tagName==='SPAN'&&el.tabIndex===-1&&!el.hasAttribute('href')&&!(el.querySelector('button,a,[tabindex]'))),true);
 for(const width of [320,390,1366]){
   await page.setViewportSize({width,height:844});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'layout fits '+width);
 }
 assert.deepEqual(state.requests,[]);
});
