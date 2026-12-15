(() => {
  const form=document.querySelector('#creator-brand-form');
  const scope=form?.closest('main')?.dataset.creatorScope;
  if (!scope || location.pathname !== scope+'/brand') return;
  const name=form.elements.namedItem('name');
  const logo=form.elements.namedItem('logoId');
  const status=form.querySelector('[role=status]');
  const button=form.querySelector('button');
  const preview=form.querySelector('[data-brand-preview]');
  const show=()=>{preview.hidden=!logo.value;if(logo.value)preview.src=scope+'/media?id='+encodeURIComponent(logo.value);else preview.removeAttribute('src');};
  logo.addEventListener('change',show);
  preview.addEventListener('error',()=>{preview.hidden=true;});
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(button.disabled)return;
    const value=name.value.trim();
    if(!value){status.textContent='Adj meg egy stúdiónevet.';name.focus();return;}
    button.disabled=true;
    status.textContent='Mentés…';
    try{
      const response=await fetch(scope+'/brand',{method:'PUT',cache:'no-store',credentials:'same-origin',headers:{'Content-Type':'application/json'},
       body:JSON.stringify({name:value,logoId:logo.value||null,revision:Number(form.dataset.brandRevision)})});
      const result=await response.json();
      if(!response.ok||result.ok!==true){status.textContent=response.status===409?'A beállítás vagy a kép időközben változott. Frissítsd az oldalt.':'Nem sikerült menteni az arculatot.';return;}
      form.dataset.brandRevision=String(result.data.revision);
      name.value=result.data.name;
      window.dispatchEvent(new CustomEvent('creator-admin-brand-saved',{detail:result.data}));
      status.textContent='Az admin arculata mentve.';
    }catch{status.textContent='Nem sikerült menteni az arculatot.';}
    finally{button.disabled=false;}
  });
})();
