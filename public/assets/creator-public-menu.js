(() => {
 const menu=document.getElementById('creator-published-menu');
 const directory=menu?.querySelector('.creator-nav-more');
 if(directory){
  const button=directory.querySelector('summary');
  const close=restore=>{if(!directory.open)return;directory.open=false;if(restore)button?.focus()};
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&directory.open){close(directory.contains(document.activeElement));event.preventDefault()}});
  document.addEventListener('pointerdown',event=>{if(!directory.contains(event.target))close(false)});
  return;
 }
 const toggle=menu?.querySelector(':scope > .creator-menu-toggle');
 const list=document.getElementById('creator-menu-links');
 if(!menu||!toggle||!list||list.parentElement!==menu||typeof matchMedia!=='function')return;
 const query=matchMedia('(max-width: 700px)');
 function closeGroups(){for(const item of list.querySelectorAll('details[open]'))item.open=false;}
 function update(open){menu.dataset.compact=open?'open':'closed';toggle.setAttribute('aria-expanded',String(open));}
 function layout(){
  const focused=document.activeElement;
  toggle.hidden=!query.matches;
  if(query.matches){const first=list.firstElementChild,wasInside=focused&&list.contains(focused)&&!first?.contains(focused);closeGroups();update(false);if(wasInside)toggle.focus();}
  else{delete menu.dataset.compact;if(focused===toggle)list.querySelector('a')?.focus();toggle.setAttribute('aria-expanded','false');}
 }
 toggle.addEventListener('click',()=>{if(query.matches){const opening=menu.dataset.compact!=='open';if(!opening)closeGroups();update(opening);}});
 menu.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return;
  const group=event.target?.closest?.('details[open]');
  if(group&&list.contains(group)){group.open=false;group.querySelector('summary')?.focus();event.preventDefault();return;}
  if(query.matches&&menu.dataset.compact==='open'){closeGroups();update(false);toggle.focus();event.preventDefault();}
 });
 menu.dataset.creatorMenuEnhanced='1';
 if(typeof query.addEventListener==='function')query.addEventListener('change',layout);else query.addListener?.(layout);
 layout();
})();
