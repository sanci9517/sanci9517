type Summary={pages:{id:string;slug:string;title:string;isPublished:boolean}[];slug:string;name:string;drafts:number;files:number;starter:{id:string;epoch:string;version:number;title:string;live:boolean}|null};
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function creatorPage(key:string,site?:Summary,admin=false,signup=true,workspaceOrigin?:string){
 const nonce=crypto.randomUUID();
 const content=site?`
 <h1>${escape(site.name)}</h1><p>Lefoglalt webcím · /${site.slug}</p>
 <section class="creator-summary"><strong>Oldalak</strong><p>Piszkozatok száma: ${site.drafts}</p>
 <strong>Médiatár</strong><p>Fájlok száma: ${site.files} · 100 MB tárhely</p></section>
 <p><a href="/creator/${site.slug}/editor">Visual Editor megnyitása</a> · <a href="/creator/${site.slug}/preview" target="_blank" rel="noopener">Mentett előnézet</a></p>
 <div id="pages">${pageManager(site,nonce)}</div>
 ${mediaPanel(site.slug,nonce)}
 ${site.starter?starterForm(site.starter,site.slug,nonce):'<p>A kezdőlap gyorsszerkesztése nem érhető el.</p>'}
 <p id="creator-security-fallback"><a href="/creator/${site.slug}/security">Fiókbiztonság</a></p>
 <section class="creator-capabilities"><h2>Funkcióelérhetőség</h2><p>A saját oldalak és a Visual Editor elérhetők. A saját Médiatárban kereshetsz, megnyithatod a fájlokat és feltölthetsz újakat. A teljes médiarendezés és archiválás még nem elérhető. A további adminmodulok ezen a munkatéren még nem elérhetők; engedélyezésükhöz saját webhelyre ellenőrzött működés szükséges.</p></section>
 <button id="leave">Kijelentkezés</button>
 <script nonce="${nonce}">document.querySelector('#leave').onclick=async()=>{
 try{const r=await fetch(location.pathname+'/logout',{method:'POST',redirect:'error'});
 if(r.ok){location.replace('/admin/login');return}}catch{}
 document.querySelector('#creator-feedback').textContent='Nem sikerült kijelentkezni.'
 };</script>`:`
 <h1 id="heading">Bejelentkezés</h1>
 <p id="intro">Lépj be a saját munkateredbe.</p>
 <form id="login-form" method="post" action="/creator">
 <label id="address" hidden>E-mail-cím<input name="email" type="email" autocomplete="email" maxlength="254" disabled required></label>
 <label><span id="identity">E-mail vagy felhasználónév</span><input id="email" name="slug" required autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="320"></label>
 <small id="hint" hidden>Ez lesz a nyilvános webcímed. Használj 3–32 karaktert, ékezet nélküli betűket, számokat és szimpla kötőjeleket. Kezdd betűvel.</small>
 <label id="brand" hidden>Webhely neve<input name="name" disabled required maxlength="80"></label>
 <label>Jelszó<input id="password" name="password" type="password" required autocomplete="current-password" maxlength="1024"></label>
 <small id="rules" hidden>Legalább 12 karaktert használj. A jelszó különbözzön az e-mail-címedtől és a felhasználónevedtől. E-mailes helyreállítás még nincs.</small>
 <label id="repeat" hidden>Jelszó megerősítése<input type="password" name="repeat" disabled required autocomplete="new-password" maxlength="200"></label>
 <div class="cf-turnstile" data-sitekey="${key}" data-action="creator" data-size="flexible"></div>
 <button id="submit">Belépés</button></form>
 <p id="switch">${signup?'<a id="register" href="/creator">Új Creator-fiók regisztrációja</a>':''}
 <a id="login" hidden href="/admin/login">Már van fiókom · Belépés</a></p>
 <script nonce="${nonce}" src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
 <script nonce="${nonce}">
 const form=document.querySelector('form'),button=form.querySelector('button');
 const pw=form.elements.password,field=form.elements.slug;
 let action;
 function selectMode(){
  const login=${admin||!signup}||location.hash==='#login';
  action=login?'login':'register';
  document.querySelector('#heading').textContent=login?'Bejelentkezés':'Regisztráció';
  document.querySelector('#intro').textContent=login?'Lépj be a saját munkateredbe.':'Egy e-mail-címhez egy fiók tartozhat. A regisztrációval saját webcímet, szerkesztőt és 100 MB tárhelyet kapsz.';
  if(login&&location.hash==='#password-changed')document.querySelector('#intro').textContent='A jelszavad megváltozott. Lépj be az új jelszóval.';
  document.querySelector('#identity').textContent=login?'E-mail vagy felhasználónév':'Felhasználónév';
  for(const id of ['address','brand','repeat','hint','rules']){
   const item=document.getElementById(id);
   item.hidden=login;
   const input=item.querySelector('input');
   if(input)input.disabled=login;
  }
  const register=document.querySelector('#register');
  if(register)register.hidden=!login;
  document.querySelector('#login').hidden=login;
  field.maxLength=login?320:32;
  if(login)field.removeAttribute('pattern');else field.pattern='[A-Za-z][A-Za-z0-9\\\\-]{2,31}';
  pw.autocomplete=login?'current-password':'new-password';
  pw.minLength=login?1:12;
  pw.maxLength=login?1024:200;
  button.textContent=login?'Belépés':'Fiók létrehozása';
 }
 selectMode();
 window.addEventListener('hashchange',()=>{form.reset();selectMode()});
 form.onsubmit=async e=>{
  e.preventDefault();
  const status=document.querySelector('[role=status]');
  if(button.disabled)return;
  const data=new FormData(form),challenge=data.get('cf-turnstile-response');
  if(action==='register'&&pw.value!==form.elements.repeat.value){status.textContent='A két jelszó nem egyezik.';return}
  if(!challenge){status.textContent='Várd meg a robotellenőrzés végét.';return}
  button.disabled=true;
  status.textContent='Ellenőrzés…';
  try{
   const r=await fetch('/creator/'+action,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({slug:data.get('slug'),...(action==='register'?{name:data.get('name'),email:data.get('email')}:{}),password:pw.value,challenge})});
   const result=await r.json();
   if(r.ok&&result.data?.admin===true){form.reset();location.replace('/admin');return}
   if(r.ok&&result.data?.slug){
    pw.value='';location.replace('/creator/'+result.data.slug);return
   }else if(result.alternative)status.textContent='Foglalt név. Próbáld ezt: '+result.alternative;
   else if(result.error?.code==='SIGNUP_FULL'||result.error?.code==='SIGNUP_CLOSED')status.textContent='Új regisztráció jelenleg nem érhető el.';
   else if(result.error?.code==='ALREADY_SIGNED_IN')status.textContent='Már be vagy jelentkezve. A saját munkateredet az Admin oldalon találod.';
   else if(result.error?.code==='ACCOUNT_CONFLICT')status.textContent='Ezzel az e-mail-címmel nem hozható létre új fiók. Ha már regisztráltál, jelentkezz be.';
   else if(result.error?.code==='WEAK_PASSWORD')status.textContent='A jelszavad különbözzön a belépési azonosítóidtól.';
   else if(r.status>=500)throw Error();
   else if(action==='login')status.textContent='Sikertelen belépés. Ellenőrizd az azonosítódat és a jelszavadat.';
   else status.textContent='Ellenőrizd az adatokat és a robotellenőrzést. A rendszercímek nem választhatók.';
  }catch{status.textContent='Az eredmény bizonytalan. Új regisztráció előtt próbálj bejelentkezni.'}
  finally{button.disabled=false;window.turnstile?.reset()}
 };
 </script>`;
 if(site&&workspaceOrigin){
  // workspaceOrigin is derived by the authenticated Worker route; never read
  // it from the request body or a query parameter.
  const scope='/creator/'+site.slug;
  return new Response(`<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Creator Studio · Munkatér</title>
  <link rel="stylesheet" href="/admin-shell.css?v=20261213-v3-nav-parity">
  <style nonce="${nonce}">
  [hidden]{display:none!important}
  body{margin:0;background:var(--admin-bg,#f5f5f8);color:var(--admin-text,#20232b);font:15px/1.55 system-ui}
  main[data-creator-scope]{max-width:1100px;margin:auto;padding:24px;overflow-wrap:anywhere}
  body.admin-shell-ready main[data-creator-scope]{max-width:var(--admin-content-width);padding:26px clamp(16px,3vw,36px) 56px}
  main[data-creator-scope] section,main[data-creator-scope] details{background:var(--admin-surface,#fff);border:1px solid var(--admin-border,#d7d9e1);border-radius:12px;padding:16px;margin:12px 0}
  main[data-creator-scope] :is(input,button){font:inherit;padding:10px 12px;border:1px solid var(--admin-border-strong,#b7bbc7);border-radius:8px;min-height:44px}
  main[data-creator-scope] button{background:var(--admin-accent-fill,#a51e2b);color:white;cursor:pointer;margin:4px 4px 4px 0}
  main[data-creator-scope] button:disabled{opacity:.55;cursor:default}
  main[data-creator-scope] label{display:block;margin:10px 0}
  main[data-creator-scope] input{display:block;width:100%;margin-top:4px}
  main[data-creator-scope] summary{cursor:pointer;font-weight:600}
  main[data-creator-scope] a{color:var(--admin-accent,#a51e2b)}
  main[data-creator-scope] :is(#pages,#media){scroll-margin-top:85px}
  #creator-media-items{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:10px}
  #creator-media-items li{border:1px solid var(--admin-border,#d7d9e1);padding:10px;border-radius:8px;overflow-wrap:anywhere}
  #creator-media-items img{display:block;width:100%;height:100px;object-fit:contain;background:var(--admin-bg,#f5f5f8)}
  main[data-creator-scope] .creator-sample{background:var(--admin-bg,#f5f5f8);border-radius:8px;padding:24px;text-align:center;font-size:1.55rem}
  </style></head>
  <body><main data-creator-scope="${scope}" data-site-role="admin">${content}<p id="creator-feedback" role="status"></p><p id="creator-navigation-status" role="status"></p></main>
  <script nonce="${nonce}" src="/admin-shell.js?v=20261214-creator-shell-v2" defer></script></body></html>`,{headers:{
  'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer',
  'Content-Security-Policy':`default-src 'none'; script-src 'nonce-${nonce}' ${workspaceOrigin}/admin-shell.js ${workspaceOrigin}/assets/admin-dialog-viewport.js; style-src 'nonce-${nonce}' ${workspaceOrigin}/admin-shell.css ${workspaceOrigin}/admin-design-system.css; img-src ${workspaceOrigin}/assets/sanci-v3/glyphs/ ${workspaceOrigin}${scope}/media; connect-src ${workspaceOrigin}${scope}/; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`
  }});
 }
 return new Response(`<!doctype html><html lang="hu"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Creator · ${site?"Munkatér":admin?"Belépés":"Fiók"}</title><style nonce="${nonce}">
 [hidden]{display:none!important} #switch{text-align:center} #switch a{display:inline-block;padding:.65rem} .cf-turnstile{min-height:65px} body{background:#101627;color:#eff4ff;font:1rem/1.45 system-ui;margin:0}
 main{max-width:27rem;margin:4vh auto;padding:1.25rem;overflow-wrap:anywhere}
 a{color:#87efcf}section+section{margin-top:1rem}summary{cursor:pointer} h1{font-size:1.9rem;margin:.5rem 0}strong,[role=status]{color:#87efcf}
 label:not([hidden]),input,button,select{display:block;width:100%;box-sizing:border-box}
 input,select,button,section{font:inherit;background:#192741;color:inherit;padding:.75rem;border:1px solid #61799b;border-radius:.6rem;margin:.35rem 0}
 label,.cf-turnstile,button{margin-top:1rem}small,p{color:#c3cee9}button{background:#87efcf;color:#10243b;font-weight:bold;cursor:pointer}
 </style><main><strong>CREATOR PLATFORM</strong>${content}<p id="creator-feedback" role="status"></p></main></html>`,{headers:{
 'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer',
 'Content-Security-Policy':`default-src 'none'; script-src 'nonce-${nonce}' https://challenges.cloudflare.com; style-src 'nonce-${nonce}'; frame-src https://challenges.cloudflare.com; connect-src 'self' https://challenges.cloudflare.com; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`
 }});
}

function starterForm(page:NonNullable<Summary['starter']>,slug:string,nonce:string){
 const safe=(s:string)=>escape(s).replaceAll('"','&quot;');
 return `<section id="starter" data-id="${safe(page.id)}" data-version="${page.version}" data-epoch="${safe(page.epoch)}">
 <strong>Kezdőlap · v${page.version}</strong>
 <p>${page.live?'<a href="/'+slug+'" target="_blank" rel="noopener">Nyilvános oldal megnyitása ↗</a>':'Még nincs közzétéve.'}</p>
 <label>Címsor<input id="headline" value="${safe(page.title)}" maxlength="120" required></label>
 <small>Előnézet</small>
 <div class="creator-sample"><b id="sample">${escape(page.title)}</b></div>
 <button data-command="save">Piszkozat mentése</button>
 <button data-command="publish">Publikálás</button>
 ${page.live?'<button data-command="unpublish">Publikálás visszavonása</button>':''}
 <p id="feedback" aria-live="polite"></p></section>
 <script nonce="${nonce}">
 const panel=document.querySelector('#starter'),field=document.querySelector('#headline'),feedback=document.querySelector('#feedback');
 const controls=panel.querySelectorAll('button');
 field.oninput=()=>{document.querySelector('#sample').textContent=field.value;feedback.textContent='Nem mentett módosítás'};
 controls.forEach(button=>button.onclick=async()=>{
  const action=button.dataset.command;
  if(action!=='unpublish'&&!field.value.trim()){feedback.textContent='Adj meg egy címsort.';return}
  if(action==='unpublish'&&field.value!==field.defaultValue){feedback.textContent='Előbb mentsd a címsor módosítását.';return}
  if(action!=='save'&&!confirm(action==='publish'?'A jelenlegi címsor nyilvánossá válik. Közzéteszed?':'Visszavonod a publikálást?'))return;
  field.disabled=true;controls.forEach(b=>b.disabled=true);
  try{
   const r=await fetch('/creator/${slug}/starter',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({id:panel.dataset.id,version:Number(panel.dataset.version),epoch:panel.dataset.epoch,action,title:field.value})});
   if(r.status===409){feedback.textContent='Az oldal megváltozott. Másold ki a címet és frissítsd az oldalt.';field.disabled=false;return}
   if(r.status===400){feedback.textContent='Érvénytelen címsor. A < és > jel nem használható.';field.disabled=false;controls.forEach(b=>b.disabled=false);return}
   if(!r.ok||!(await r.json()).data?.version)throw Error();
   location.reload();
  }catch{field.disabled=false;feedback.textContent='A művelet nem igazolható. Másold ki a címet, majd nyisd újra az oldalt.'}
 });
 </script>`;
}

function pageManager(site:Summary,nonce:string){
 const scope='/creator/'+site.slug;
 const cards=site.pages.map(page=>{
  const query='?pageId='+encodeURIComponent(page.id);
  const path='/'+site.slug+(page.slug==='kezdolap'?'':'/'+encodeURIComponent(page.slug));
  return `<section><strong>${escape(page.title)}</strong> · ${page.isPublished?'Közzétéve':'Piszkozat'}
   <p>${page.isPublished?'<a href="'+path+'" target="_blank" rel="noopener">'+path+' ↗</a>':path}</p>
   <a href="${scope}/editor${query}">Szerkesztés</a> · <a href="${scope}/preview${query}" target="_blank" rel="noopener">Előnézet</a></section>`;
 }).join('');
 return `<h2>Saját oldalak · ${site.pages.length}/10</h2>${cards}
 ${site.pages.length>=10?'<p>Elérted a tízoldalas keretet.</p>':`<details><summary>Új oldal létrehozása</summary>
 <form id="add-page" method="post">
 <label>Oldal címe<input name="title" maxlength="80" required></label>
 <label>Webcím · /${site.slug}/<input name="slug" maxlength="48" required pattern="[a-z][a-z0-9]*(?:-[a-z0-9]+)*" autocapitalize="none"></label>
 <small>Használj ékezet nélküli kisbetűket, számokat és szimpla kötőjeleket. A cím betűvel kezdődjön. Az új oldal privát marad a közzétételig.</small>
 <button>Piszkozat létrehozása</button><p aria-live="polite"></p></form></details>
 <script nonce="${nonce}">
 document.getElementById('add-page').onsubmit=async event=>{
  event.preventDefault();
  const form=event.currentTarget,button=form.querySelector('button'),message=form.querySelector('p');
  if(button.disabled)return;
  button.disabled=true;
  try{
   const r=await fetch('${scope}/pages',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
   if(r.ok){location.assign('${scope}/editor?pageId='+encodeURIComponent((await r.json()).data.id));return}
   message.textContent=r.status===409?'Foglalt webcím vagy betelt az oldalkeret.':r.status===400?'Ellenőrizd az oldal címét és webcímét.':'Frissítsd a munkateret és próbáld újra.';
  }catch{message.textContent='Ellenőrizd az oldallistát az újrapróbálkozás előtt.'}
  button.disabled=false;
 };
 </script>`}`;
}

function mediaPanel(slug:string,nonce:string){
 const scope='/creator/'+slug;
 return `<section id="media" aria-labelledby="creator-media-title">
 <h2 id="creator-media-title">Médiatár</h2><p id="creator-media-quota"></p>
 <form id="creator-media-search"><label>Keresés a saját médiatárban<input name="query" type="search" maxlength="80"></label><button type="submit">Keresés</button></form>
 <form id="creator-media-upload"><label>Fájl feltöltése a Médiatárba<input name="file" type="file" accept="image/*,video/*,audio/*" required></label><button type="submit">Feltöltés</button></form>
 <p id="creator-media-feedback" role="status" aria-live="polite">A saját fájlok megnyitásához válaszd a keresést.</p>
 <ul id="creator-media-items"></ul><button id="creator-media-more" type="button" hidden>További fájlok</button>
 </section>
 <script nonce="${nonce}">(()=>{
 const scope=${JSON.stringify(scope)},search=document.getElementById('creator-media-search'),upload=document.getElementById('creator-media-upload'),list=document.getElementById('creator-media-items'),feedback=document.getElementById('creator-media-feedback'),quota=document.getElementById('creator-media-quota'),more=document.getElementById('creator-media-more');
 let cursor=null,query='',busy=false,loaded=false;
 function lock(value){busy=value;for(const form of [search,upload])for(const el of form.elements)el.disabled=value;more.disabled=value;}
 async function api(url,options={}){
  const res=await fetch(url,{credentials:'same-origin',cache:'no-store',...options});
  const result=await res.json().catch(()=>null);
  if(!res.ok||result?.ok!==true)throw Error(result?.error?.message||'A médiaművelet nem érhető el.');
  return result.data;
 }
 function append(asset){
  if(typeof asset?.id!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(asset.id))return;
  const li=document.createElement('li'),link=document.createElement('a'),info=document.createElement('p');
  const url=scope+'/media?id='+encodeURIComponent(asset.id);
  if(typeof asset.mimeType==='string'&&asset.mimeType.startsWith('image/')){
   const img=document.createElement('img');img.src=url;img.alt=asset.altText||'';img.loading='lazy';li.append(img);
  }
  link.href=url;link.target='_blank';link.rel='noopener';link.textContent=String(asset.name||'Fájl');
  info.textContent=String(asset.mimeType||'')+' · '+Math.ceil(Number(asset.sizeBytes||0)/1024)+' KB';
  li.append(link,info);list.append(li);
 }
 async function load(reset){
  const params=new URLSearchParams({limit:'30',q:query});if(!reset&&cursor)params.set('before',cursor);
  const data=await api(scope+'/media?'+params);
  if(!Array.isArray(data?.assets))throw Error('Érvénytelen médiaválasz.');
  if(reset)list.replaceChildren();
  for(const asset of data.assets)append(asset);
  cursor=typeof data.nextCursor==='string'?data.nextCursor:null;more.hidden=!cursor;loaded=true;
  const used=Number(data.quota?.usedBytes),total=Number(data.siteQuotaBytes);
  if(Number.isFinite(used)&&Number.isFinite(total)&&total>0)quota.textContent=(used/1000000).toFixed(2)+' / '+(total/1000000).toFixed(0)+' MB tárhely';
  feedback.textContent=list.children.length?list.children.length+' megjelenített fájl':'Nincs találat a saját Médiatárban.';
 }
 async function run(fn){if(busy)return;lock(true);try{await fn();}catch(e){feedback.textContent=e.message;}finally{lock(false);}}
 search.addEventListener('submit',e=>{e.preventDefault();run(async()=>{query=search.elements.query.value.trim();await load(true);});});
 more.addEventListener('click',()=>run(()=>load(false)));
 upload.addEventListener('submit',e=>{e.preventDefault();const file=upload.elements.file.files[0];if(!file)return;run(async()=>{
  await api(scope+'/media?name='+encodeURIComponent(file.name),{method:'POST',headers:{'Content-Type':file.type||'application/octet-stream'},body:file});
  upload.reset();query='';search.elements.query.value='';await load(true);feedback.textContent='Feltöltés ellenőrizve. '+feedback.textContent;
 });});
 function onLocation(){if(location.hash==='#media'&&!loaded)run(()=>load(true));}
 window.addEventListener('hashchange',onLocation);onLocation();
 })();</script>`;
}
