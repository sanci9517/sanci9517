/* A lazy, official Twitch player for SANCI's two curated public clips. */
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

export function enhanceSanciClipPlayer(root,entries){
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
 title.id='sanci-clip-dialog-title';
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
 footer.append(external);
 dialog.append(header,stage,footer);
 let opener=null;
 const dismiss=()=>{
  if(dialog.open)dialog.close();
  stage.replaceChildren();
  if(opener?.isConnected)opener.focus({preventScroll:true});
  opener=null;
 };
 close.addEventListener('click',dismiss);
 dialog.addEventListener('cancel',event=>{event.preventDefault();dismiss()});
 dialog.addEventListener('click',event=>{if(event.target===dialog)dismiss()});
 const hooks=[];
 for(const {link,title:name} of entries){
  const href=link.getAttribute('href');
  const embed=sanciClipEmbed(href,win.location.hostname);
  if(!embed||!name)continue;
  const label=create('span','dd-clip-player-label','Lejátszó megnyitása');
  label.hidden=true;
  const original=create('span','dd-clip-original-label');
  original.append(...link.childNodes);
  link.append(original,label);
  const priorAria=link.getAttribute('aria-label');
  const priorPopup=link.getAttribute('aria-haspopup');
  const restoreAttr=(key,value)=>value===null?link.removeAttribute(key):link.setAttribute(key,value);
  const refresh=()=>{
   const canEmbed=view.matches&&doc.documentElement.clientWidth>=400;
   original.hidden=canEmbed;label.hidden=!canEmbed;
   if(canEmbed){
    link.setAttribute('aria-haspopup','dialog');
    link.setAttribute('aria-label',name+' – lejátszó megnyitása');
   }else{
    restoreAttr('aria-haspopup',priorPopup);
    restoreAttr('aria-label',priorAria);
   }
  };
  const open=event=>{
   if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||
      event.shiftKey||event.altKey||!view.matches||doc.documentElement.clientWidth<400||
      link.getAttribute('href')!==href||dialog.open)return;
   title.textContent=name;external.href=href;
   if(!dialog.isConnected)root.append(dialog);
   try{dialog.showModal()}catch{dialog.remove();return}
   if(stage.getBoundingClientRect().width<400||stage.getBoundingClientRect().height<300){
    dialog.close();return;
   }
   event.preventDefault();
   opener=link;
   const player=create('iframe','dd-clip-frame');
   player.title=name+' – Twitch-lejátszó';
   player.referrerPolicy='strict-origin-when-cross-origin';
   player.setAttribute('sandbox','allow-scripts allow-same-origin allow-presentation');
   player.setAttribute('allow','encrypted-media; fullscreen');
   player.allowFullscreen=true;
   player.src=embed;
   stage.replaceChildren(player);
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
  if(!view.matches||doc.documentElement.clientWidth<400)dismiss();
 };
 win.addEventListener('resize',resize);
 return ()=>{
  win.removeEventListener('resize',resize);
  opener=null;dismiss();dialog.remove();
  hooks.forEach(item=>item.release());
 };
}
