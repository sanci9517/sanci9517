/* Same-site clip playback, with the original Twitch player or link as fallback. */
const CLIP_PATH=/^\/sanci9517\/clip\/([A-Za-z0-9_-]{1,120})$/;

export function sanciClipEmbed(href,hostname){
 let clip;
 try {
  const url=new URL(href);
  if(url.origin!=='https://www.twitch.tv'||url.username||url.password||url.search||url.hash)return null;
  clip=CLIP_PATH.exec(url.pathname)?.[1];
 }catch{return null}
 if(!clip||typeof hostname!=='string'||hostname.length>253||
    !hostname.split('.').every(part=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part))||
    !hostname.includes('.'))return null;
 const embed=new URL('https://clips.twitch.tv/embed');
 embed.search=new URLSearchParams({clip,parent:hostname,autoplay:'false'}).toString();
 return embed.href;
}

const MEDIA=/^\/media\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function enhanceSanciClipPlayer(root,entries,{dialogTitleId='sanci-clip-dialog-title'}={}){
 const doc=root.ownerDocument;
 const win=doc.defaultView;
 if(!entries.length||win?.location.protocol!=='https:'||!win.matchMedia||
    typeof doc.createElement('dialog').showModal!=='function')return;
 const view=win.matchMedia('(min-width: 400px)');
 const create=(tag,className,text)=>{
  const el=doc.createElement(tag);el.className=className;
  if(text)el.textContent=text;
  return el;
 };
 const dialog=create('dialog','dd-clip-dialog');
 const title=create('h2','dd-clip-dialog-title');
 title.id=dialogTitleId;
 dialog.setAttribute('aria-labelledby',title.id);
 const header=create('div','dd-clip-dialog-head');
 const heading=create('div','dd-clip-dialog-label');
 heading.append(create('span','dd-clip-dialog-kicker','SANCI / TWITCH-KLIP'),title);
 const close=create('button','dd-clip-dialog-close','Bezárás');
 close.type='button';
 header.append(heading,close);
 const stage=create('div','dd-clip-dialog-stage');
 const footer=create('div','dd-clip-dialog-foot');
 const external=create('a','dd-clip-dialog-link','Megnyitás a Twitchen ↗');
 external.target='_blank';external.rel='noopener noreferrer';
 const note=create('span','dd-clip-dialog-note');
 note.setAttribute('role','status');note.hidden=true;
 footer.append(note,external);
 dialog.append(header,stage,footer);
 let opener=null,playingLocal=false;
 const dismiss=()=>{
  if(dialog.open)dialog.close();
  stage.querySelector('video')?.pause();
  stage.replaceChildren();
  stage.classList.remove('dd-clip-native');playingLocal=false;
  if(opener?.isConnected)opener.focus({preventScroll:true});
  opener=null;
 };
 close.addEventListener('click',dismiss);
 dialog.addEventListener('cancel',event=>{event.preventDefault();dismiss()});
 dialog.addEventListener('click',event=>{if(event.target===dialog)dismiss()});
 const hooks=[];
 for(const {link,title:name,media} of entries){
  const href=link.getAttribute('href');
  const embed=sanciClipEmbed(href,win.location.hostname);
  if(!embed||!name)continue;
  const local=typeof media==='string'&&MEDIA.test(media)&&
   Boolean(doc.createElement('video').canPlayType('video/webm; codecs="vp9, opus"'));
  const canEmbed=()=>view.matches&&doc.documentElement.clientWidth>=400;
  const label=create('span','dd-clip-player-label',local?'Klip lejátszása':'Lejátszó megnyitása');
  label.hidden=true;
  const original=create('span','dd-clip-original-label');
  original.append(...link.childNodes);
  link.append(original,label);
  const priorAria=link.getAttribute('aria-label');
  const priorPopup=link.getAttribute('aria-haspopup');
  const restoreAttr=(key,value)=>value===null?link.removeAttribute(key):link.setAttribute(key,value);
  const refresh=()=>{
   const available=local||canEmbed();
   original.hidden=available;label.hidden=!available;
   if(available){
    link.setAttribute('aria-haspopup','dialog');
    link.setAttribute('aria-label',name+' – '+(local?'klip lejátszása':'lejátszó megnyitása'));
   }else{
    restoreAttr('aria-haspopup',priorPopup);
    restoreAttr('aria-label',priorAria);
   }
  };
  const open=event=>{
   if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||
      event.shiftKey||event.altKey||!(local||canEmbed())||
      link.getAttribute('href')!==href||dialog.open)return;
   title.textContent=name;external.href=href;
   note.hidden=true;note.textContent='';stage.classList.toggle('dd-clip-native',local);
   if(!dialog.isConnected)root.append(dialog);
   try{dialog.showModal()}catch{dialog.remove();return}
   if(!local&&(stage.getBoundingClientRect().width<400||stage.getBoundingClientRect().height<300)){
    dialog.close();return;
   }
   event.preventDefault();
   opener=link;playingLocal=local;
   const iframe=()=>{
    if(!canEmbed()||!dialog.open)return;
    stage.classList.remove('dd-clip-native');playingLocal=false;
    const player=create('iframe','dd-clip-frame');
    player.title=name+' – Twitch-lejátszó';
    player.referrerPolicy='strict-origin-when-cross-origin';
    player.setAttribute('sandbox','allow-scripts allow-same-origin allow-presentation');
    player.setAttribute('allow','encrypted-media; fullscreen');
    player.allowFullscreen=true;
    player.src=embed;
    stage.replaceChildren(player);
   };
   if(local){
    const player=create('video','dd-clip-frame dd-clip-video');
    player.setAttribute('aria-label',name);player.controls=true;player.playsInline=true;
    player.preload='none';
    player.addEventListener('error',()=>{
     if(!dialog.open||!player.isConnected)return;
     note.textContent=canEmbed()?'A saját videó nem tölthető be. A Twitch-lejátszó nyílt meg.':'A lejátszó nem tudta megnyitni ezt a videót. Az eredeti klip a Twitchen érhető el.';
     note.hidden=false;iframe();
    },{once:true});
    player.src=media;
    stage.replaceChildren(player);
    // This is the visitor's explicit Play action, not page-load autoplay.
    player.play()?.catch(()=>{}); // Native controls stay available if a second gesture is required.
   }else iframe();
   close.focus({preventScroll:true});
  };
  link.addEventListener('click',open);
  refresh();
  hooks.push({refresh,release(){
   link.removeEventListener('click',open);
   restoreAttr('aria-haspopup',priorPopup);
   restoreAttr('aria-label',priorAria);
   original.replaceWith(...original.childNodes);label.remove();
  }});
 }
 if(!hooks.length)return;
 const resize=()=>{
  hooks.forEach(item=>item.refresh());
  if(!playingLocal&&(!view.matches||doc.documentElement.clientWidth<400))dismiss();
 };
 win.addEventListener('resize',resize);
 return ()=>{
  win.removeEventListener('resize',resize);
  opener=null;dismiss();dialog.remove();
  hooks.forEach(item=>item.release());
 };
}
