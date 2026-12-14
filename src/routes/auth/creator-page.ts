type Summary={slug:string;name:string;drafts:number;files:number;starter:{id:string;epoch:string;version:number;title:string;live:boolean}|null};
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function creatorPage(key:string,site?:Summary){
 const nonce=crypto.randomUUID();
 const content=site?`
 <h1>${escape(site.name)}</h1><p>Lefoglalt webcím · /${site.slug}</p>
 <section><strong>Oldalak</strong><p>Piszkozatok száma: ${site.drafts}</p>
 <strong>Médiatár</strong><p>Fájlok száma: ${site.files}</p></section>
 <p><a style="color:#87efcf" href="/creator/${site.slug}/editor">Visual Editor megnyitása</a> · <a style="color:#87efcf" href="/creator/${site.slug}/preview" target="_blank" rel="noopener">Mentett előnézet</a></p>
 ${site.starter?starterForm(site.starter,site.slug,nonce):'<p>A kezdőlap gyorsszerkesztése nem érhető el.</p>'}
 <button id="leave">Kijelentkezés</button>
 <script nonce="${nonce}">document.querySelector('#leave').onclick=async()=>{
 try{const r=await fetch(location.pathname+'/logout',{method:'POST',redirect:'error'});
 if(r.ok){location.replace('/creator');return}}catch{}
 document.querySelector('[role=status]').textContent='Nem sikerült kijelentkezni.'
 };</script>`:`
 <h1>Creator-fiók</h1>
 <form method="post" action="/creator">
 <label>Művelet<select id="mode"><option value="register">Új munkatér létrehozása</option><option value="login">Bejelentkezés</option></select></label>
 <label>Felhasználónév<input name="slug" required autocomplete="username" minlength="3" maxlength="32" pattern="[A-Za-z][A-Za-z0-9\\-]{2,31}"></label>
 <small>3–32 karakter. Kezdd betűvel, használj ékezet nélküli betűket, számokat és szimpla kötőjeleket.</small>
 <label id="brand">Webhely neve<input name="name" required maxlength="80"></label>
 <label>Jelszó<input name="password" type="password" required autocomplete="new-password" minlength="12" maxlength="200"></label>
 <small>Legalább 12 karakter. A jelszót őrizd meg, e-mailes helyreállítás még nincs.</small>
 <div class="cf-turnstile" data-sitekey="${key}" data-action="creator" data-size="flexible"></div>
 <button>Munkatér létrehozása</button></form>
 <script nonce="${nonce}" src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
 <script nonce="${nonce}">
 const form=document.querySelector('form'),mode=document.querySelector('#mode'),button=form.querySelector('button');
 const brand=document.querySelector('#brand'),pw=form.elements.password;
 function change(){
  const login=mode.value==='login';
  brand.hidden=login;form.elements.name.disabled=login;
  pw.autocomplete=login?'current-password':'new-password';
  button.textContent=login?'Bejelentkezés':'Munkatér létrehozása';
 }
 mode.onchange=change;
 form.onsubmit=async e=>{
  e.preventDefault();
  const status=document.querySelector('[role=status]'),action=mode.value;
  if(button.disabled)return;
  const data=new FormData(form),challenge=data.get('cf-turnstile-response');
  if(!challenge){status.textContent='Várd meg a robotellenőrzés végét.';return}
  button.disabled=mode.disabled=true;
  status.textContent='Ellenőrzés…';
  try{
   const r=await fetch('/creator/'+action,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({slug:data.get('slug'),name:data.get('name'),password:data.get('password'),challenge})});
   const result=await r.json();
   if(r.ok&&result.data?.slug){
    pw.value='';location.replace('/creator/'+result.data.slug);return
   }else if(result.alternative)status.textContent='Foglalt név. Próbáld ezt: '+result.alternative;
   else if(result.error?.code==='SIGNUP_FULL'||result.error?.code==='SIGNUP_CLOSED')status.textContent='Új regisztráció jelenleg nem érhető el.';
   else if(r.status>=500)throw Error();
   else status.textContent='Ellenőrizd az adatokat és a robotellenőrzést. A rendszercímek nem választhatók.';
  }catch{status.textContent='Az eredmény bizonytalan. Új regisztráció előtt próbálj bejelentkezni.'}
  finally{button.disabled=mode.disabled=false;window.turnstile?.reset()}
 };
 </script>`;
 return new Response(`<!doctype html><html lang="hu"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Creator · Munkatér</title><style nonce="${nonce}">
 body{background:#101627;color:#eff4ff;font:1rem/1.45 system-ui;margin:0}
 main{max-width:27rem;margin:4vh auto;padding:1.25rem;overflow-wrap:anywhere}
 h1{font-size:1.9rem;margin:.5rem 0}strong,[role=status]{color:#87efcf}
 label:not([hidden]),input,button,select{display:block;width:100%;box-sizing:border-box}
 input,select,button,section{font:inherit;background:#192741;color:inherit;padding:.75rem;border:1px solid #61799b;border-radius:.6rem;margin:.35rem 0}
 label,.cf-turnstile,button{margin-top:1rem}small,p{color:#c3cee9}button{background:#87efcf;color:#10243b;font-weight:bold;cursor:pointer}
 </style><main><strong>CREATOR PLATFORM</strong>${content}<p role="status"></p></main></html>`,{headers:{
 'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer',
 'Content-Security-Policy':`default-src 'none'; script-src 'nonce-${nonce}' https://challenges.cloudflare.com; style-src 'nonce-${nonce}'; frame-src https://challenges.cloudflare.com; connect-src 'self' https://challenges.cloudflare.com; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`
 }});
}

function starterForm(page:NonNullable<Summary['starter']>,slug:string,nonce:string){
 const safe=(s:string)=>escape(s).replaceAll('"','&quot;');
 return `<section id="starter" data-id="${safe(page.id)}" data-version="${page.version}" data-epoch="${safe(page.epoch)}">
 <strong>Kezdőlap · v${page.version}</strong>
 <p>${page.live?'<a style="color:#87efcf" href="/'+slug+'" target="_blank" rel="noopener">Nyilvános oldal megnyitása ↗</a>':'Még nincs közzétéve.'}</p>
 <label>Címsor<input id="headline" value="${safe(page.title)}" maxlength="120" required></label>
 <small>Előnézet</small>
 <div style="background:#101627;border-radius:.6rem;overflow-wrap:anywhere;padding:2rem .5rem;text-align:center"><b style="font-size:1.55rem" id="sample">${escape(page.title)}</b></div>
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
