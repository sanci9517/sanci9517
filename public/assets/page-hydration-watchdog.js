// Independent classic script: a failed module graph cannot execute its own
// fallback. Never replace a started renderer or previously authored content.
(()=>{
 const canvas=document.getElementById('content-canvas');
 if(!canvas)return;
 const initial=canvas.innerHTML;
 function recover(){
  const body=document.body;
  const loadingMessage=document.getElementById('public-page-loading-message');
  if(body.dataset.sanciShell==='1'&&loadingMessage){
   if(body.dataset.pageHydration!=='pending')return;
   loadingMessage.textContent='Most nem sikerült betölteni az oldalt. Próbáld újra.';
   body.dataset.pageHydration='failed';
   return;
  }
  if(document.documentElement.dataset.pageRendererStarted==='1'||!canvas.isConnected||canvas.innerHTML!==initial)return;
  const panel=document.createElement('div');panel.className='content-error';panel.setAttribute('role','status');
  const message=document.createElement('p');message.textContent='Most nem sikerült betölteni az oldalt.';
  const retry=document.createElement('button');retry.type='button';retry.className='builder-button';retry.textContent='Újrapróbálás';retry.addEventListener('click',()=>location.reload(),{once:true});
  panel.append(message,retry);canvas.replaceChildren(panel);
  const title=document.getElementById('page-title');if(title&&!title.hidden)title.textContent='Az oldal most nem érhető el';
 }
 // Capture the top-level module's load failure, including dependency errors.
 window.addEventListener('error',event=>{const target=event.target;if(target instanceof HTMLScriptElement&&target.type==='module'&&new URL(target.src,location.href).pathname==='/assets/page-renderer.js')recover();},true);
 setTimeout(recover,15000);
})();
