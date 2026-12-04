'use strict';
const q=(s,p=document)=>p.querySelector(s), qa=(s,p=document)=>Array.from(p.querySelectorAll(s));
const menu=q('.navmore');
if(menu){
  menu.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.open){menu.open=false;q('summary',menu).focus();}});
  menu.addEventListener('focusout',e=>{
   if(menu.open&&e.relatedTarget&&!menu.contains(e.relatedTarget))menu.open=false;
  });
  document.addEventListener('pointerdown',e=>{if(menu.open&&!menu.contains(e.target))menu.open=false;});
}
qa('[data-pill]').forEach(tablist=>{
 const tabs=qa('[role="tab"]',tablist);
 const yt=tablist.getAttribute('aria-label')==='YouTube videóformátum';
 const key=yt?'tipus':(tablist.classList.contains('merch-switch')?'reszlet':tablist.classList.contains('clip-switch')?'klip':'nezni');
 let current=0,animations=new WeakMap();
 function adjust(){
  const button=tabs[current];
  tablist.style.setProperty('--pill-width',button.offsetWidth+'px');
  tablist.style.setProperty('--pill-x',button.offsetLeft+'px');
  tablist.classList.add('is-ready');
 }
 function select(index,focus=false,update=true,animate=true){
  if(index<0||index>=tabs.length)return;
  const direction=index<current?-1:1;
  const changed=index!==current;
  current=index;
  tabs.forEach((b,i)=>{
   const selected=index===i;
   b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1;
   let panel=document.getElementById(b.getAttribute('aria-controls'));
   panel.hidden=!selected;
   panel.style.setProperty('--enter-x',(direction*13)+'px');
   panel.classList.remove('is-new');
   const old=animations.get(panel);
   if(old)cancelAnimationFrame(old);
   if(!selected){for(const v of qa('video',panel))v.pause();panel.dispatchEvent(new CustomEvent('sanci:panelhide',{bubbles:true}));}
   if(selected&&animate){
    const id=requestAnimationFrame(()=>panel.classList.add('is-new'));
    animations.set(panel,id);
   }
  });
  const active=tabs[index];
  if(focus)active.focus();
  if(update&&changed){
   let u=new URL(location.href);u.searchParams.set(key,active.getAttribute('aria-controls'));history.pushState(null,'',u);
  }
  adjust();
 }
 function urlIndex(){
  const value=new URLSearchParams(location.search).get(key);
  return Math.max(0,tabs.findIndex(x=>x.getAttribute('aria-controls')===value));
 }
 tabs.forEach((b,i)=>{
  b.addEventListener('click',()=>select(i,false,true,i!==current));
  b.addEventListener('keydown',e=>{
   const codes={ArrowRight:(i+1)%tabs.length,ArrowLeft:(i+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1};
   if(Object.hasOwn(codes,e.key)){e.preventDefault();select(codes[e.key],true,true,codes[e.key]!==current);}
  });
 });
 addEventListener('resize',adjust);
 if(tablist.classList.contains('front-tabs')){
  const primary=q('[data-primary-action]');
  primary?.addEventListener('click',e=>{
   if(primary.getAttribute('href')!=='#kiemelt-klip'||current===0)return;
   e.preventDefault();
   const url=new URL(location.href);
   url.searchParams.delete(key);url.hash='kiemelt-klip';
   history.pushState(null,'',url);
   select(0,false,false,true);
   const target=q('#kiemelt-klip');
   target?.focus({preventScroll:true});target?.scrollIntoView();
  });
 }
 addEventListener('popstate',()=>select(urlIndex(),false,false));
 if(document.fonts?.ready)document.fonts.ready.then(adjust);
 select(urlIndex(),false,false,false);
});
const animate=qa('[data-reveal]');
if('IntersectionObserver' in window){
 const io=new IntersectionObserver(entries=>{for(let item of entries)if(item.isIntersecting){item.target.classList.add('revealed');io.unobserve(item.target);}},{threshold:.17});
 animate.forEach(x=>io.observe(x));
}
