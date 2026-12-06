const root=document.querySelector('[data-community-state]');
if(root){
 const kind=root.dataset.communityState;
 const state=root.querySelector('.participate-state');
 const fallback=state.nextElementSibling;
 const original=[state.textContent,fallback.textContent];
 const details=document.createElement('div');details.hidden=true;details.style.whiteSpace='pre-wrap';
 root.append(details);
 let managed=false, failures=0, stopped=false, busy=false;
 function text(el,value){if(el.textContent!==value)el.textContent=value}
 function reset(){
  text(state,original[0]);text(fallback,original[1]);details.hidden=true;text(details,'');
 }
 async function refresh(){
  if(stopped||busy||document.hidden)return;busy=true;
  try{
   const response=await fetch('/api/public/community-participation?kind='+encodeURIComponent(kind),{
    credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(6000)
   });
   if(response.status===404){reset();stopped=true;return}
   const value=await response.json();if(!response.ok||value?.ok!==true)throw Error('state');
   failures=0;
   const data=value.data;
   if(!data){reset();return}
   if(!['open','closed','paused'].includes(data.state)||typeof data.title!=='string'||
    !Number.isSafeInteger(data.count)||data.count<0||data.count>500)throw Error('state');
   managed=true;
   const game=kind==='game';
   const label=data.state==='open'?(game?'Nyitva a jelentkezés':'Nyitva a nevezés'):
    data.state==='paused'?(data.streamState==='offline'?'Az adás offline: a jelentkezés szünetel':'A chatjelentkezés szünetel'):game?'Lezárva a jelentkezés':'Lezárva a nevezés';
   text(state,label);
   text(fallback,data.state==='open'?
    (game?'A Twitch-chatben írd be: !kor. Visszalépés: !kilep.':'A Twitch-chatben írd be: !nyeremeny. Visszalépés: !visszavon.'):
    'Új jelentkezést most nem fogadunk.');
   const dt=Number.isSafeInteger(data.deadline)?new Intl.DateTimeFormat('hu-HU',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Budapest'}).format(data.deadline):null;
   const boundedQueue=game&&[data.capacity,data.seatedCount,data.waitlistCount,data.availableSlots].every(v=>Number.isSafeInteger(v)&&v>=0&&v<=500)&&data.capacity>0;
   const lines=[data.title,boundedQueue?data.seatedCount+' / '+data.capacity+' várakozási hely · '+data.waitlistCount+' várólistás · '+data.availableSlots+' szabad hely':
    game?data.count+' várakozó':data.count+' érvényes nevezés'];
   const roles={subscriber:'Feliratkozó',vip:'VIP',moderator:'Moderátor'};
   if(Object.hasOwn(roles,data.requiredRole))lines.push('Részvételi feltétel: '+roles[data.requiredRole]);
   if(game&&data.state==='open'&&data.streamState==='unknown')lines.push('A kör nyitva van; az adás állapota még nem igazolt.');
   if(dt)lines.push('Határidő: '+dt+' (magyar idő)');
   if(data.rules)lines.push(data.rules);
   if(!game&&typeof data.winner==='string'&&/^\w{1,25}$/.test(data.winner))lines.push('Nyertes: '+data.winner);
   text(details,lines.join('\n\n'));details.hidden=false;
  }catch{
   failures++;
   if(managed){text(state,'Az állapot most nem ellenőrizhető.');text(fallback,'Nézz vissza később.');details.hidden=true;text(details,'');}
  }finally{busy=false}
 }
 let timer;
 async function tick(){await refresh();if(!stopped)timer=setTimeout(tick,failures?45000:30000)}
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!stopped&&!busy){clearTimeout(timer);void tick()}});
 void tick();
}
