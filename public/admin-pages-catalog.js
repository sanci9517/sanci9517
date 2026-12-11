(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const rows = $("pages-rows"), status = $("pages-status"), table = rows.closest("table");
  const input = $("pages-query"), scope = $("pages-filter"), reload = $("pages-refresh");
  const panel=$("page-views"), order=$("page-view-sort"), showPath=$("page-view-path"), showUpdated=$("page-view-updated");
  const selector=$("page-view-select"), viewName=$("page-view-name"), viewStatus=$("page-view-status");
  const saveView=$("page-view-save"), applyView=$("page-view-apply"), deleteView=$("page-view-delete");
  let preferences=null, waiting=false, preferenceEpoch=0;
  const statesAllowed=["all","published","changed","draft","archive"];
  const sortsAllowed=["default","title","updated"];
  const key=name=>name.normalize("NFC").trim().toLocaleLowerCase("hu-HU");
  const validView=v=>v&&typeof v.name==="string"&&v.name.trim()&&v.name.length<=36&&typeof v.query==="string"&&v.query.length<=80&&statesAllowed.includes(v.state)&&sortsAllowed.includes(v.sort)&&typeof v.showPath==="boolean"&&typeof v.showUpdated==="boolean";
  const newest=raw=>{
    if(typeof raw!=="string")return 0;
    const time=Date.parse(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/u.test(raw)?raw.replace(" ","T")+"Z":raw);
    return Number.isFinite(time)?time:0;
  };
  function showColumns(){
    for(const element of table.querySelectorAll("[data-page-column]"))
      element.hidden=!(element.dataset.pageColumn==="path"?showPath.checked:showUpdated.checked);
  }
  function viewOptions(keep=""){
    const views=preferences?.views??[];
    selector.replaceChildren(new Option("Válassz nézetet",""));
    views.forEach((v,i)=>selector.add(new Option(v.name,String(i))));
    selector.value=keep;
    if(selector.selectedIndex<0)selector.value="";
    viewButtons();
  }
  function viewButtons(){
    selector.disabled=waiting||!preferences;
    saveView.disabled=waiting||!preferences;
    applyView.disabled=deleteView.disabled=waiting||!preferences||selector.value==="";
  }
  function adopt(data,owner){
    if(data?.ownerUserId!==owner||!Number.isSafeInteger(data.revision)||data.revision<0)throw Error("identity");
    if(data.pageViews!==undefined&&(!Array.isArray(data.pageViews)||data.pageViews.length>5||!data.pageViews.every(validView)))throw Error("view");
    preferences={owner,revision:data.revision,views:data.pageViews??[]};
  }
  async function loadViews(){
    if(waiting)return;
    const epoch=++preferenceEpoch;waiting=true;viewButtons();
    try{
      const session=await fetch("/api/auth/session",{credentials:"same-origin",cache:"no-store"});
      const r=await session.json(),user=r?.ok===true&&r.data?.authenticated===true?r.data.user:null;
      if(!session.ok||typeof user?.id!=="string"||!["admin","editor"].includes(user.role))throw Error("identity");
      const response=await fetch("/api/admin/ui-preferences",{credentials:"same-origin",cache:"no-store"});
      const result=await response.json();
      if(epoch!==preferenceEpoch)return;
      if(!response.ok||result?.ok!==true)throw Error("read");
      adopt(result.data,user.id);viewOptions();
      viewStatus.textContent=preferences.views.length+" mentett nézet az öt lehetségesből.";
    }catch{if(epoch===preferenceEpoch){preferences=null;viewOptions();viewStatus.textContent="A személyes nézetek most nem érhetők el. A listát ettől még szűrheted."}}
    finally{if(epoch===preferenceEpoch){waiting=false;viewButtons()}}
  }
  async function writeViews(views,selectedName=""){
    if(!preferences||waiting)return;
    const epoch=++preferenceEpoch, {owner,revision}=preferences;
    waiting=true;viewButtons();
    try{
      const response=await fetch("/api/admin/ui-preferences",{method:"PUT",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({ownerUserId:owner,baseRevision:revision,pageViews:views})});
      const result=await response.json();
      if(epoch!==preferenceEpoch)return;
      if(response.status===409&&result?.error?.code==="PREFERENCES_CONFLICT"){
        adopt(result.data,owner);viewOptions();
        viewStatus.textContent="A nézet máshol megváltozott. A legfrissebb lista betöltve; a módosítást nem mentettük.";
        return;
      }
      if(!response.ok||result?.ok!==true)throw Error("write");
      adopt(result.data,owner);
      const found=preferences.views.findIndex(v=>key(v.name)===key(selectedName));
      viewOptions(found>=0?String(found):"");
      viewStatus.textContent=selectedName?"Saját nézet mentve.":"Saját nézet törölve.";
    }catch{if(epoch===preferenceEpoch){preferences=null;viewOptions();viewStatus.textContent="A mentés nem igazolható. Csukd be és nyisd meg a nézeteket az ellenőrzéshez."}}
    finally{if(epoch===preferenceEpoch){waiting=false;viewButtons()}}
  }
  const openPanel=$("page-views-open"),closePanel=$("page-views-close");
  openPanel.addEventListener("click",()=>{
    if(panel.open)return;
    panel.showModal();closePanel.focus();
    if(!preferences)void loadViews();
  });
  closePanel.addEventListener("click",()=>panel.close());
  panel.addEventListener("close",()=>openPanel.focus());
  selector.addEventListener("change",viewButtons);
  applyView.addEventListener("click",()=>{
    if(selector.value==="")return;
    const view=preferences?.views[Number(selector.value)];if(!validView(view))return;
    input.value=view.query;scope.value=view.state;order.value=view.sort;showPath.checked=view.showPath;showUpdated.checked=view.showUpdated;
    viewName.value=view.name;
    showColumns();changeScope();viewStatus.textContent="Nézet alkalmazva: "+view.name;
    panel.close();
  });
  deleteView.addEventListener("click",()=>{
    if(!preferences||selector.value==="")return;
    const index=Number(selector.value),view=preferences.views[index];
    if(!view||!confirm('Törlöd ezt a mentett nézetet: '+view.name+'? Az oldalak nem változnak.'))return;
    void writeViews(preferences.views.filter((_,i)=>i!==index));
  });
  $("page-view-form").addEventListener("submit",event=>{
    event.preventDefault();if(!preferences||waiting)return;
    const name=viewName.value.trim(),query=input.value.trim();
    const view={name,query,state:scope.value,sort:order.value,showPath:showPath.checked,showUpdated:showUpdated.checked};
    if(!validView(view)||/[\u0000-\u001f\u007f]/u.test(name+query)){viewStatus.textContent="Adj meg egy nevet és legfeljebb 80 karakteres keresést.";return;}
    const views=preferences.views.slice(),index=views.findIndex(v=>key(v.name)===key(name));
    if(index>=0){if(!confirm("Frissíted a már ezen a néven mentett beállításokat?"))return;views[index]=view;}
    else if(views.length<5)views.push(view);
    else {viewStatus.textContent="Legfeljebb öt nézet menthető. Törölj egy régebbit.";return;}
    void writeViews(views,name);
  });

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
    if(order.value==="title")filtered.sort((a,b)=>a.title.localeCompare(b.title,"hu"));
    if(order.value==="updated")filtered.sort((a,b)=>newest(b.updatedAt)-newest(a.updatedAt));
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
      routeCell.dataset.pageColumn="path";updatedCell.dataset.pageColumn="updated";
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
    showColumns();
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
  function changeScope(){if(!loaded||(scope.value==="archive")!==archiveLoaded)void load();else render()}
  scope.addEventListener("change",changeScope);
  order.addEventListener("change",render);
  showPath.addEventListener("change",showColumns);
  showUpdated.addEventListener("change",showColumns);
  reload.addEventListener("click",load);
  addEventListener("pagehide",()=>{++loadId;++preferenceEpoch;waiting=false;preferences=null;viewOptions();currentRequest?.abort();loaded=false;pages=[];rows.replaceChildren();table.hidden=true;message("Újraellenőrzés szükséges.")});
  addEventListener("pageshow",event=>{if(event.persisted){void load();if(panel.open)void loadViews()}});
  void load();
})();
