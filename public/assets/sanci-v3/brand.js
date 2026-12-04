'use strict';
(()=>{
 const band=document.querySelector('[data-marquee]');
 if(!band)return;
 const track=band.querySelector('.sponsor-track'), original=band.querySelector('.sponsor-group'), toggle=band.querySelector('[data-marquee-toggle]');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const alt=original.cloneNode(true);
 alt.setAttribute('aria-hidden','true');alt.removeAttribute('aria-label');alt.setAttribute('inert','');
 function configure(){
  if(reduced.matches){
   alt.remove();delete band.dataset.rolling;toggle.hidden=true;
  }else{
   if(!alt.parentElement)track.append(alt);
   band.dataset.rolling='true';toggle.hidden=false;
  }
 }
 function update(){
  const paused=band.dataset.paused==='true';
  toggle.textContent=paused?'Mozgás folytatása':'Megállítás';
 }
 toggle.addEventListener('click',()=>{band.dataset.paused=String(band.dataset.paused!=='true');update();});
 if('IntersectionObserver' in window){
  band.dataset.visible='false';
  const observer=new IntersectionObserver(x=>{band.dataset.visible=String(x[0].isIntersecting);},{threshold:.03});
  observer.observe(band);
 }
 if(reduced.addEventListener)reduced.addEventListener('change',configure);else if(reduced.addListener)reduced.addListener(configure);
 configure();
})();

(()=>{
 const counts=Array.from(document.querySelectorAll('[data-channel-count]'));
 const sevenDays=7*24*60*60*1000;
 let hasCurrent=false;
 for(const el of counts){
  const age=Date.now()-Date.parse(el.dataset.asOf);
  const current=Number.isFinite(age)&&age>=0&&age<=sevenDays;
  el.hidden=!current;
  hasCurrent ||=current;
 }
 for(const note of document.querySelectorAll('[data-no-counts]'))note.hidden=hasCurrent;
})();
