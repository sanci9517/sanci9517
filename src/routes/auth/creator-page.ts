type Summary={pages:{id:string;slug:string;title:string;isPublished:boolean;publishedSlug?:string|null;parentPageId?:string|null}[];slug:string;name:string;drafts:number;files:number;starter:{id:string;epoch:string;version:number;title:string;live:boolean}|null};
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function creatorPage(key:string,site?:Summary,admin=false,signup=true,workspaceOrigin?:string){
 const nonce=crypto.randomUUID();
 const content=site?`
 <h1>${escape(site.name)}</h1><p>Lefoglalt webcím · /${site.slug}</p>
 <section class="creator-summary"><strong>Oldalak</strong><p>Piszkozatok száma: ${site.drafts}</p>
 <strong>Médiatár</strong><p>Fájlok száma: ${site.files} · 100 MB tárhely</p></section>
 <p><a href="/creator/${site.slug}/editor">Visual Editor megnyitása</a> · <a href="/creator/${site.slug}/preview" target="_blank" rel="noopener">Mentett előnézet</a></p>
 <div id="pages">${pageManager(site,nonce)}${pageManagementPanel(site.slug,nonce)}</div>
 ${navigationPanel(site.slug,nonce)}
 ${mediaPanel(site.slug,nonce)}
 ${site.starter?starterForm(site.starter,site.slug,nonce):'<p>A kezdőlap gyorsszerkesztése nem érhető el.</p>'}
 <p id="creator-security-fallback"><a href="/creator/${site.slug}/security">Fiókbiztonság</a></p>
 <section class="creator-capabilities"><h2>Funkcióelérhetőség</h2><p>A saját oldalak és a Visual Editor elérhetők. A saját Médiatárban kereshetsz, megnyithatod a fájlokat és feltölthetsz újakat. A fájlok rendezhetők mappába, címkékbe, gyűjteményekbe, és a nem használt fájlok archiválhatók. Az oldalak metaadatai, sorrendje, másolása és archiválása kezelhető; a szülőoldal és a webcím piszkozatban módosítható; a régi éles webcím az új publikálásakor átirányít. Az URL-ek jelenleg egyszintűek a saját webhely alatt. A webhely menüje külön menthető és publikálható. A lábléc és a többi adminmodul ezen a munkatéren még nem elérhető; engedélyezésükhöz saját webhelyre ellenőrzött működés szükséges.</p></section>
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
 <div class="cf-turnstile" data-sitekey="${key}" data-action="creator" data-size="flexible" data-error-callback="onCreatorTurnstileError"></div>
 <button id="submit">Belépés</button></form>
 <p id="switch">${signup?'<a id="register" href="/creator">Új Creator-fiók regisztrációja</a>':''}
 <a id="login" hidden href="/admin/login">Már van fiókom · Belépés</a></p>
 <script nonce="${nonce}" src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
 <script nonce="${nonce}">
 const form=document.querySelector('form'),button=form.querySelector('button');
 window.onCreatorTurnstileError=errorCode=>{
  const code=typeof errorCode==='number'||typeof errorCode==='string'?String(errorCode).slice(0,16):'ismeretlen';
  document.querySelector('[role=status]').textContent='A Cloudflare robotellenőrzése hibát jelzett (kód: '+code+'). Frissítsd az oldalt; ha ismétlődik, próbálj másik böngészőt vagy hálózatot.';
  return true;
 };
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
  if(!challenge){status.textContent='A Cloudflare robotellenőrzése még nem készült el. Ellenőrizd, hogy a challenges.cloudflare.com nincs blokkolva, vagy próbáld másik böngészőben.';return}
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
   else if(result.error?.code==='TURNSTILE_REJECTED')status.textContent='A Cloudflare robotellenőrzés ezt a próbát elutasította. Frissítsd az oldalt, várd meg az ellenőrzés befejezését, majd próbáld újra. Ha a jelölő nem jelenik meg, engedélyezd a challenges.cloudflare.com oldalt, vagy próbáld másik böngészőben.';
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
  <link rel="stylesheet" href="/admin-shell.css?v=20261215-creator-recent-routes-v1">
  <style nonce="${nonce}">
  [hidden]{display:none!important}
  body{margin:0;background:var(--admin-bg,#f5f5f8);color:var(--admin-text,#20232b);font:15px/1.55 system-ui}
  main[data-creator-scope]{max-width:1100px;margin:auto;padding:24px;overflow-wrap:anywhere}
  body.admin-shell-ready main[data-creator-scope]{max-width:var(--admin-content-width);padding:26px clamp(16px,3vw,36px) 56px}
  main[data-creator-scope] section,main[data-creator-scope] details{background:var(--admin-surface,#fff);border:1px solid var(--admin-border,#d7d9e1);border-radius:12px;padding:16px;margin:12px 0}
  main[data-creator-scope] :is(input,button,select,textarea){font:inherit;padding:10px 12px;border:1px solid var(--admin-border-strong,#b7bbc7);border-radius:8px;min-height:44px}
  main[data-creator-scope] button{background:var(--admin-accent-fill,#a51e2b);color:white;cursor:pointer;margin:4px 4px 4px 0}
  main[data-creator-scope] button:disabled{opacity:.55;cursor:default}
  main[data-creator-scope] label{display:block;margin:10px 0}
  main[data-creator-scope] input{display:block;width:100%;margin-top:4px}
  main[data-creator-scope] summary{cursor:pointer;font-weight:600}
  main[data-creator-scope] a{color:var(--admin-accent,#a51e2b)}
  main[data-creator-scope] :is(#pages,#media,#navigation){scroll-margin-top:85px}
  #creator-media-items{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:10px}
  #creator-media-items li{border:1px solid var(--admin-border,#d7d9e1);padding:10px;border-radius:8px;overflow-wrap:anywhere}
  #creator-media-items img{display:block;width:100%;height:100px;object-fit:contain;background:var(--admin-bg,#f5f5f8)}
  main[data-creator-scope] .creator-sample{background:var(--admin-bg,#f5f5f8);border-radius:8px;padding:24px;text-align:center;font-size:1.55rem}
  </style></head>
  <body><main data-creator-scope="${scope}" data-site-role="admin">${content}<p id="creator-feedback" role="status"></p><p id="creator-navigation-status" role="status"></p></main>
  <script nonce="${nonce}" src="/admin-shell.js?v=20261215-creator-recent-routes-v1" defer></script></body></html>`,{headers:{
  'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer',
  'Content-Security-Policy':`default-src 'none'; script-src 'nonce-${nonce}' ${workspaceOrigin}/admin-shell.js ${workspaceOrigin}/assets/admin-dialog-viewport.js ${workspaceOrigin}/editor-v2/ui/navigation-editor.js; style-src 'nonce-${nonce}' ${workspaceOrigin}/admin-shell.css ${workspaceOrigin}/admin-design-system.css; img-src ${workspaceOrigin}/assets/sanci-v3/glyphs/ ${workspaceOrigin}${scope}/media; connect-src ${workspaceOrigin}${scope}/; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`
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
   location.hash='#starter';location.reload();
  }catch{field.disabled=false;feedback.textContent='A művelet nem igazolható. Másold ki a címet, majd nyisd újra az oldalt.'}
 });
 </script>`;
}

function pageManager(site:Summary,nonce:string){
 const scope='/creator/'+site.slug;
 const cards=site.pages.map(page=>{
  const query='?pageId='+encodeURIComponent(page.id);
  const pathFor=(value:string)=>'/'+site.slug+(value==='kezdolap'?'':'/'+encodeURIComponent(value));
  const path=pathFor(page.slug),live=page.isPublished&&page.publishedSlug?pathFor(page.publishedSlug):null;
  const parent=site.pages.find(p=>p.id===page.parentPageId);
  return `<section><strong>${escape(page.title)}</strong> · ${page.isPublished?'Közzétéve':'Piszkozat'}
   ${parent?'<p>Szülőoldal: '+escape(parent.title)+'</p>':''}
   <p>${live?'<a href="'+live+'" target="_blank" rel="noopener">'+live+' ↗</a>':path}${live&&live!==path?' · Piszkozat webcíme: '+path:''}</p>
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
 <form id="creator-media-search"><label>Keresés a saját médiatárban<input name="query" type="search" maxlength="80"></label><label>Állapot<select name="state"><option value="active">Aktív</option><option value="archived">Archivált</option></select></label><label>Típus<select name="mime"><option value="">Mind</option><option value="image">Kép</option><option value="video">Videó</option><option value="audio">Hang</option><option value="application/json">Lottie animáció</option></select></label><label>Mappa<select name="folderId"></select></label><label>Címke<select name="tagId"></select></label><label>Gyűjtemény<select name="collectionId"></select></label><button type="submit">Keresés</button></form>
 <details><summary>Mappák, címkék és gyűjtemények</summary><form id="creator-media-org"><label>Típus<select name="kind"><option value="folder">Mappa</option><option value="tag">Címke</option><option value="collection">Gyűjtemény</option></select></label><label>Meglévő elem<select name="id"></select></label><label>Név<input name="name" maxlength="80"></label><button type="submit">Létrehozás / átnevezés</button><button type="button" id="creator-media-org-delete">Csoport eltávolítása</button></form></details>
 <form id="creator-media-upload"><label>Fájl feltöltése a Médiatárba<input name="file" type="file" accept="image/*,video/*,audio/*,application/json,.json" required></label><button type="submit">Feltöltés</button></form>
 <p id="creator-media-feedback" role="status" aria-live="polite">A saját fájlok megnyitásához válaszd a keresést.</p>
 <ul id="creator-media-items"></ul><button id="creator-media-more" type="button" hidden>További fájlok</button>
 </section>
 <script nonce="${nonce}">(()=>{
 const scope=${JSON.stringify(scope)},search=document.getElementById('creator-media-search'),upload=document.getElementById('creator-media-upload'),list=document.getElementById('creator-media-items'),feedback=document.getElementById('creator-media-feedback'),quota=document.getElementById('creator-media-quota'),more=document.getElementById('creator-media-more'),org=document.getElementById('creator-media-org'),orgDelete=document.getElementById('creator-media-org-delete');
 let cursor=null,query='',busy=false,loaded=false,groups={folders:[],tags:[],collections:[]},filters={state:'active',mime:'',folderId:'',tagId:'',collectionId:''};
 function lock(value){busy=value;for(const form of [search,upload,org])for(const el of form.elements)el.disabled=value;for(const el of list.querySelectorAll('button,input,select'))el.disabled=value;more.disabled=value;}
 async function api(url,options={}){
  const res=await fetch(url,{credentials:'same-origin',cache:'no-store',...options});
  const result=await res.json().catch(()=>null);
  if(!res.ok||result?.ok!==true)throw Error(result?.error?.message||result?.error?.code||'A médiaművelet nem érhető el.');
  return result.data;
 }
 const collectionKey={folder:'folders',tag:'tags',collection:'collections'};
 function fill(select,items,blank,selected=[],root=false){
  select.replaceChildren();if(blank!==null){const o=new Option(blank,'');select.append(o);}if(root)select.append(new Option('Mappa nélkül','root'));
  for(const item of items){const o=new Option(item.name,item.id);o.selected=selected.includes(item.id);select.append(o);}
 }
 function syncOrg(){const select=org.elements.id,previous=select.value;fill(select,groups[collectionKey[org.elements.kind.value]]||[],'Új elem',[previous]);if(!select.value)org.elements.name.value='';}
 async function loadGroups(){
  const data=await api(scope+'/media?organization=1');
  for(const key of ['folders','tags','collections'])if(!Array.isArray(data?.[key]))throw Error('Érvénytelen rendezési adatok.');
  groups=data;
  for(const [field,key] of [['folderId','folders'],['tagId','tags'],['collectionId','collections']]){
   const select=search.elements[field],previous=select.value;
   fill(select,groups[key],'Mind',[previous],field==='folderId');
   if(field==='folderId'&&previous==='root')select.value='root';
   filters[field]=select.value;
  }
  syncOrg();
 }
 const json=(method,body)=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 function patch(asset,body){return api(scope+'/media?id='+encodeURIComponent(asset.id),json('PATCH',body));}
 function action(parent,label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>run(fn);parent.append(b);}
 function control(parent,label,element){const l=document.createElement('label');l.textContent=label;l.append(element);parent.append(l);}
 function append(asset){
  if(typeof asset?.id!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(asset.id))return;
  const li=document.createElement('li'),link=document.createElement('a'),info=document.createElement('p');
  const url=scope+'/media?id='+encodeURIComponent(asset.id);
  if(!asset.archivedAt&&typeof asset.mimeType==='string'&&asset.mimeType.startsWith('image/')){
   const img=document.createElement('img');img.src=url;img.alt=asset.altText||'';img.loading='lazy';li.append(img);
  }
  link.href=url;link.target='_blank';link.rel='noopener';link.textContent=String(asset.name||'Fájl');
  info.textContent=String(asset.mimeType||'')+' · '+Math.ceil(Number(asset.sizeBytes||0)/1024)+' KB';
  if(asset.archivedAt){const name=document.createElement('strong');name.textContent=String(asset.name||'Fájl');li.append(name);}else li.append(link);
  li.append(info);
  const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Fájl kezelése';details.append(summary);li.append(details);
  const alt=document.createElement('input');alt.maxLength=500;alt.value=asset.altText||'';control(details,'Helyettesítő szöveg',alt);
  action(details,'Szöveg mentése',async()=>{await patch(asset,{altText:alt.value});await load(true);feedback.textContent='Szöveg mentve.';});
  const folder=document.createElement('select');fill(folder,groups.folders,'Mappa nélkül',[asset.folderId]);control(details,'Mappa',folder);
  action(details,'Mappa mentése',async()=>{await patch(asset,{folderId:folder.value||null});await load(true);feedback.textContent='Mappa mentve.';});
  for(const [key,items,label] of [['tagIds',groups.tags,'Címkék'],['collectionIds',groups.collections,'Gyűjtemények']]){
   const select=document.createElement('select');select.multiple=true;fill(select,items,null,asset[key]||[]);control(details,label,select);
   action(details,label+' mentése',async()=>{await patch(asset,{[key]:[...select.selectedOptions].map(o=>o.value)});await load(true);feedback.textContent=label+' mentve.';});
  }
  action(details,asset.archivedAt?'Visszaállítás':'Archiválás',async()=>{
   if(!asset.archivedAt&&!confirm('Archiválod ezt a fájlt? A hivatkozott fájlokat a rendszer védi.'))return;
   await patch(asset,{archived:!asset.archivedAt});await load(true);feedback.textContent=asset.archivedAt?'Fájl visszaállítva.':'Fájl archiválva.';
  });
  list.append(li);
 }
 async function load(reset){
  const params=new URLSearchParams({limit:'30',q:query,state:filters.state});for(const key of ['mime','folderId','tagId','collectionId'])if(filters[key])params.set(key,filters[key]);if(!reset&&cursor)params.set('before',cursor);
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
 search.addEventListener('submit',e=>{e.preventDefault();run(async()=>{query=search.elements.query.value.trim();for(const key of Object.keys(filters))filters[key]=search.elements[key].value;await loadGroups();await load(true);});});
 org.elements.kind.onchange=()=>{org.elements.id.value='';syncOrg();};
 org.elements.id.onchange=()=>{org.elements.name.value=(groups[collectionKey[org.elements.kind.value]]||[]).find(x=>x.id===org.elements.id.value)?.name||'';};
 org.onsubmit=e=>{e.preventDefault();run(async()=>{
  const kind=org.elements.kind.value,id=org.elements.id.value,name=org.elements.name.value.trim();if(!name)throw Error('Adj meg nevet.');
  await api(scope+'/media?organization=1',json(id?'PATCH':'POST',id?{kind,id,name}:{kind,name}));await loadGroups();await load(true);feedback.textContent='Rendezési elem mentve.';
 });};
 orgDelete.onclick=()=>{const kind=org.elements.kind.value,id=org.elements.id.value;if(!id||!confirm('Eltávolítod a csoportot? A médiafájlok megmaradnak.'))return;run(async()=>{
  await api(scope+'/media?'+new URLSearchParams({organization:'1',kind,id}),{method:'DELETE'});await loadGroups();await load(true);feedback.textContent='Rendezési elem eltávolítva.';
 });};
 more.addEventListener('click',()=>run(()=>load(false)));
 upload.addEventListener('submit',e=>{e.preventDefault();const file=upload.elements.file.files[0];if(!file)return;run(async()=>{
  await api(scope+'/media?name='+encodeURIComponent(file.name),{method:'POST',headers:{'Content-Type':file.type||'application/octet-stream'},body:file});
  upload.reset();query='';search.elements.query.value='';for(const key of Object.keys(filters)){filters[key]=key==='state'?'active':'';search.elements[key].value=filters[key];}await loadGroups();await load(true);feedback.textContent='Feltöltés ellenőrizve. '+feedback.textContent;
 });});
 function onLocation(){if(location.hash==='#media'&&!loaded)run(async()=>{await loadGroups();await load(true);});}
 window.addEventListener('hashchange',onLocation);onLocation();
 })();</script>`;
}

function pageManagementPanel(slug:string,nonce:string){
 const scope='/creator/'+slug;
 return `<details id="creator-page-management"><summary>Oldalak rendezése, metaadatok és archívum</summary>
 <label>Nézet<select id="creator-page-state"><option value="active">Aktív oldalak</option><option value="archived">Archivált oldalak</option></select></label>
 <button type="button" id="creator-pages-load">Oldalak frissítése</button><div id="creator-page-actions"></div><p id="creator-pages-feedback" role="status"></p></details>
 <script nonce="${nonce}">(()=>{
 const scope=${JSON.stringify(scope)},panel=document.getElementById('creator-page-management'),state=document.getElementById('creator-page-state'),list=document.getElementById('creator-page-actions'),feedback=document.getElementById('creator-pages-feedback');
 let owner='',epoch='',busy=false;
 async function api(path,method='GET',body){
  const res=await fetch(scope+path,{method,credentials:'same-origin',cache:'no-store',...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const data=await res.json().catch(()=>null);if(!res.ok||data?.ok!==true)throw Error(data?.error?.message||data?.error?.code||'A művelet nem igazolható.');return data;
 }
 async function run(fn){if(busy)return;busy=true;try{await fn();}catch(e){feedback.textContent=e.message;}finally{busy=false;}}
 function control(parent,label,el){const l=document.createElement('label');l.textContent=label;l.append(el);parent.append(l);}
 function button(parent,label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>run(fn);parent.append(b);}
 async function load(){
  const s=await api('/session');owner=s.data.user.id;
  const data=await api('/page-management'+(state.value==='archived'?'?archived=1':''));
  if(!Array.isArray(data.data)||typeof data.listLifecycleToken!=='string')throw Error('Az oldallista nem igazolható.');
  epoch=data.listLifecycleToken;list.replaceChildren();
  for(const [index,p] of data.data.entries()){
   const card=document.createElement('section'),title=document.createElement('h3');title.textContent=p.title;card.dataset.pageId=p.id;card.append(title);list.append(card);
   const payload={expectedOwnerUserId:owner,expectedVersion:p.revision,expectedLifecycleToken:p.lifecycleToken,expectedListLifecycleToken:epoch};
   const patch=body=>api('/page-management','PATCH',{...payload,id:p.id,...body});
   const finish=async()=>{location.reload();};
   if(state.value==='archived'){button(card,'Visszaállítás piszkozatként',async()=>{await patch({action:'restore'});await finish();});continue;}
   const name=document.createElement('input');name.value=p.title;name.maxLength=80;control(card,'Oldal címe',name);
   const description=document.createElement('textarea');description.value=p.description||'';description.maxLength=500;control(card,'Oldal leírása',description);
   const slugInput=document.createElement('input');slugInput.value=p.slug;slugInput.maxLength=48;slugInput.disabled=p.slug==='kezdolap';control(card,'Webcím (slug)',slugInput);
   const live=document.createElement('p');live.textContent=p.isPublished?'Éles webcím: /'+scope.split('/').pop()+(p.publishedSlug==='kezdolap'?'':'/'+(p.publishedSlug||p.slug)):'Nem publikált oldal';card.append(live);
   button(card,'Metaadatok mentése',async()=>{await patch({title:name.value,description:description.value,...(slugInput.disabled?{}:{slug:slugInput.value.trim()})});await finish();});
   if(p.slug!=='kezdolap'){
    const parent=document.createElement('select');parent.append(new Option('Nincs szülőoldal',''));
    // Descendants are excluded in the picker; the server's trigger remains
    // authoritative for concurrent moves and forged requests.
    const byId=new Map(data.data.map(row=>[row.id,row]));
    const isDescendant=row=>{let current=row,seen=new Set();while(current?.parentPageId&&!seen.has(current.id)){seen.add(current.id);if(current.parentPageId===p.id)return true;current=byId.get(current.parentPageId);}return false;};
    for(const row of data.data)if(row.id!==p.id&&!isDescendant(row))parent.append(new Option(row.title,row.id));
    parent.value=p.parentPageId||'';control(card,'Szülőoldal',parent);
    button(card,'Hierarchia mentése',async()=>{await patch({action:'setParent',parentPageId:parent.value||null,expectedParentPageId:p.parentPageId??null});await finish();});
   }
   if(index>0)button(card,'Fel',async()=>{await patch({sortOrder:index-1});await finish();});
   if(index<data.data.length-1)button(card,'Le',async()=>{await patch({sortOrder:index+1});await finish();});
   const copyTitle=document.createElement('input');copyTitle.maxLength=80;copyTitle.value=(p.title+' másolata').slice(0,80);control(card,'Másolat címe',copyTitle);
   const copySlug=document.createElement('input');copySlug.maxLength=48;copySlug.value=p.slug.slice(0,38)+'-masolat';control(card,'Másolat webcíme',copySlug);
   button(card,'Másolás piszkozatként',async()=>{await api('/page-management','POST',{...payload,sourcePageId:p.id,title:copyTitle.value,slug:copySlug.value});await finish();});
   if(p.slug!=='kezdolap')button(card,'Oldal archiválása',async()=>{if(confirm('Archiválod az oldalt? A nyilvános változat is visszavonásra kerül.')){await patch({action:'archive'});await finish();}});
  }
  feedback.textContent=data.data.length?data.data.length+' oldal':'Nincs oldal ebben a nézetben.';
 }
 document.getElementById('creator-pages-load').onclick=()=>run(load);state.onchange=()=>run(load);
 panel.ontoggle=()=>{if(panel.open)run(load);};
 })();</script>`;
}

function navigationPanel(slug:string,nonce:string){
 const scope='/creator/'+slug;
 return `<section id="navigation" data-creator-navigation="${scope}" aria-labelledby="creator-nav-title">
 <h2 id="creator-nav-title">Menükezelő</h2><p>A menü piszkozatát külön mentheted és teheted közzé. Csak publikált saját oldalt lehet az élő menübe tenni.</p>
 <label>Menübe felvehető oldal<select id="navigationPageSelect"><option value="">Válassz oldalt…</option></select></label>
 <button type="button" id="navigationAddPage" disabled>Oldal hozzáadása a menühöz</button><button type="button" id="navigationAddExternal" disabled>Külső link hozzáadása</button>
 <div id="navigationItemList"></div><p id="navigationStatus" role="status" aria-live="polite">Betöltés…</p>
 <button type="button" id="navigationSave" disabled>Menüpiszkozat mentése</button><button type="button" id="navigationPublish" disabled>Menü publikálása</button><button type="button" id="navigationReload" hidden>Menü újratöltése</button>
 </section><script nonce="${nonce}" type="module" src="/editor-v2/ui/navigation-editor.js?v=20261214-creator-nav-v1"></script>`;
}
