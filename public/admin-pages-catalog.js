(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const rows = $("pages-rows"), status = $("pages-status"), table = rows.closest("table");
  const input = $("pages-query"), scope = $("pages-filter"), reload = $("pages-refresh");
  let pages = [], loadId = 0, loaded = false, currentRequest, archiveLoaded = false;
  const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  const pageIdPattern = /^[^\u0000-\u001f\u007f]{1,180}$/u;
  const fold = value => String(value ?? "").normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("hu");
  const date = new Intl.DateTimeFormat("hu-HU",{dateStyle:"medium",timeZone:"Europe/Budapest"});
  const node = (tag,text,cls) => {const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e};
  const link = (href,label,title) => {
    const a=node("a",label,"v3-row-action"); a.href=href;a.target="_blank";a.rel="noopener noreferrer";
    a.setAttribute("aria-label",label+" (új lap): "+title);return a;
  };
  const path = slug => typeof slug==="string"&&slug.length<=180&&slugPattern.test(slug)?"/p/"+encodeURIComponent(slug):null;
  const state = row => row.archivedAt?"archive":!row.isPublished?"draft":row.hasUnpublishedChanges?"changed":"published";
  const states = {
    archive:["Archivált","neutral"],draft:["Piszkozat","neutral"],
    changed:["Éles · módosított piszkozat","warning"],published:["Éles","good"]
  };
  const message=(text,error=false)=>{status.textContent=text;status.dataset.state=error?"error":""};
  function render(){
    if(!loaded)return;
    const words=fold(input.value).trim().split(/\s+/u).filter(Boolean);
    const mode=scope.value;
    const filtered=pages.filter(row=>(mode==="all"||mode===state(row))&&words.every(word=>fold([row.title,row.slug,row.publishedSlug].join(" ")).includes(word)));
    rows.replaceChildren();
    table.hidden=!filtered.length;
    for(const row of filtered) {
      const current=state(row), [name,tone]=states[current];
      const tr=node("tr"), nameCell=node("td"), routeCell=node("td"), statusCell=node("td"), updatedCell=node("td"), actionCell=node("td",null,"v3-row-actions");
      const draftPath=path(row.slug), route=row.publishedPublicRoute;
      const publicPath=typeof route==="string"&&/^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*)?$/u.test(route)?route:path(row.publishedSlug??row.slug);
      nameCell.append(node("strong",row.title));
      routeCell.append(node("span",row.isPublished&&publicPath?publicPath:(draftPath??"—"),"v3-route-path"));
      if(publicPath&&draftPath&&publicPath!==draftPath&&row.hasUnpublishedChanges&&!row.archivedAt)routeCell.append(node("small","Mentett piszkozat: "+draftPath,"v3-route-path"));
      statusCell.append(node("span",name,"v3-state v3-state--"+tone));
      const raw=typeof row.updatedAt==="string"?row.updatedAt:"";
      const when=Date.parse(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/u.test(raw)?raw.replace(" ","T")+"Z":raw);
      updatedCell.append(node("span",Number.isFinite(when)?date.format(when):"—"));
      if(!row.archivedAt&&draftPath&&pageIdPattern.test(row.id)){
        const query = new URLSearchParams({preview:"1",pageId:row.id});
        actionCell.append(link(draftPath+"?"+query,"Mentett előnézet",row.title));
      }
      if(!row.archivedAt&&publicPath&&row.isPublished)actionCell.append(link(publicPath,"Éles oldal",row.title));
      if(!actionCell.children.length)actionCell.textContent="—";
      tr.append(nameCell,routeCell,statusCell,updatedCell,actionCell);rows.append(tr);
    }
    message(filtered.length?filtered.length+" oldal":(pages.length?"Nincs találat a szűrőkkel.":mode==="archive"?"Nincsenek archivált oldalak.":"Még nincs oldal."));
  }
  async function load(){
    const epoch=++loadId, archived=scope.value==="archive";
    currentRequest?.abort();
    const controller=new AbortController();currentRequest=controller;
    loaded=false;pages=[];rows.replaceChildren();table.hidden=true;reload.disabled=true;
    message("Oldalak betöltése…");
    try{
      const response=await fetch("/api/admin/pages?meta=1"+(archived?"&archived=1":""),{credentials:"same-origin",cache:"no-store",signal:controller.signal});
      if(epoch!==loadId)return;
      if(response.status===401){message("A munkamenet lejárt. Jelentkezz be újra.",true);return;}
      if(response.status===403){message("Nincs hozzáférésed ehhez az oldallistához.",true);return;}
      const result=await response.json();
      if(epoch!==loadId)return;
      if(!response.ok||result?.ok!==true||!Array.isArray(result.data))throw Error("list");
      pages=result.data.filter(row=>row&&typeof row.id==="string"&&typeof row.title==="string"&&typeof row.isPublished==="boolean"&&Boolean(row.archivedAt)===archived);
      archiveLoaded=archived;loaded=true;render();
    }catch(error){if(epoch===loadId&&error.name!=="AbortError")message("Az oldallista most nem tölthető be. Próbáld újra.",true);}
    finally{if(epoch===loadId)reload.disabled=false;}
  }
  input.addEventListener("input",render);
  scope.addEventListener("change",()=>{if(!loaded||(scope.value==="archive")!==archiveLoaded)void load();else render()});
  reload.addEventListener("click",load);
  addEventListener("pagehide",()=>{++loadId;currentRequest?.abort();loaded=false;pages=[];rows.replaceChildren();table.hidden=true;message("Újraellenőrzés szükséges.")});
  addEventListener("pageshow",event=>{if(event.persisted)void load()});
  void load();
})();
