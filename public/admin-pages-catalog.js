(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const ownScope=document.querySelector("main")?.dataset.creatorScope;
  const scoped=typeof ownScope==="string"&&/^\/creator\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u.test(ownScope)&&
    [ownScope+"/page-catalog",ownScope+"/releases"].includes(location.pathname);
  if(location.pathname.startsWith("/creator/")&&!scoped)return;
  const sessionAPI=scoped?ownScope+"/session":"/api/auth/session";
  const preferencesAPI=scoped?ownScope+"/ui-preferences":"/api/admin/ui-preferences";
  const pagesAPI=scoped?ownScope+"/page-management":"/api/admin/pages";
  const editorPath=scoped?ownScope+"/editor":"/admin/editor";
  const workspace=scoped?(location.pathname.endsWith("/releases")?"releases":null):new URLSearchParams(location.search).get("workspace");
  if(["navigation","templates"].includes(workspace))return;
  const releases=workspace==="releases";
  const rows = $("pages-rows"), status = $("pages-status"), table = rows.closest("table");
  const input = $("pages-query"), scope = $("pages-filter"), reload = $("pages-refresh");
  const panel=$("page-views"), order=$("page-view-sort"), showPath=$("page-view-path"), showUpdated=$("page-view-updated");
  const selector=$("page-view-select"), viewName=$("page-view-name"), viewStatus=$("page-view-status");
  const saveView=$("page-view-save"), applyView=$("page-view-apply"), deleteView=$("page-view-delete");
  let preferences=null, waiting=false, preferenceEpoch=0;
  // Release queue is a local view over existing server states, not a new saved-view state.
  if(releases){scope.add(new Option("Kiadásra váró oldalak","pending"),0);scope.value="pending";order.value="updated";}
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
      const session=await fetch(sessionAPI,{credentials:"same-origin",cache:"no-store"});
      const r=await session.json(),user=r?.ok===true&&r.data?.authenticated===true?r.data.user:null;
      if(!session.ok||typeof user?.id!=="string"||!["admin","editor"].includes(user.role))throw Error("identity");
      const response=await fetch(preferencesAPI,{credentials:"same-origin",cache:"no-store"});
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
      const response=await fetch(preferencesAPI,{method:"PUT",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({ownerUserId:owner,baseRevision:revision,pageViews:views})});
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
    if(releases&&scope.value==="pending"){viewStatus.textContent="A kiadási sor alapnézet. Mentett nézethez válassz egy konkrét állapotot.";return;}
    const view={name,query,state:scope.value,sort:order.value,showPath:showPath.checked,showUpdated:showUpdated.checked};
    if(!validView(view)||/[\u0000-\u001f\u007f]/u.test(name+query)){viewStatus.textContent="Adj meg egy nevet és legfeljebb 80 karakteres keresést.";return;}
    const views=preferences.views.slice(),index=views.findIndex(v=>key(v.name)===key(name));
    if(index>=0){if(!confirm("Frissíted a már ezen a néven mentett beállításokat?"))return;views[index]=view;}
    else if(views.length<5)views.push(view);
    else {viewStatus.textContent="Legfeljebb öt nézet menthető. Törölj egy régebbit.";return;}
    void writeViews(views,name);
  });

  let pages = [], loadId = 0, loaded = false, currentRequest, archiveLoaded = false, listOwner=null, listToken=null, action=null, mutating=false;
  const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  const pageIdPattern = /^[^\u0000-\u001f\u007f]{1,180}$/u;
  const fold = value => String(value ?? "").normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("hu");
  const date = new Intl.DateTimeFormat("hu-HU",{dateStyle:"medium",timeZone:"Europe/Budapest"});
  const node = (tag,text,cls) => {const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e};
  const link = (href,label,title) => {
    const a=node("a",label,"v3-row-action"); a.href=href;a.target="_blank";a.rel="noopener noreferrer";
    a.setAttribute("aria-label",label+" (új lap): "+title);return a;
  };
  const path = slug => typeof slug==="string"&&slug.length<=180&&slugPattern.test(slug)
    ? scoped?ownScope.slice("/creator".length)+(slug==="kezdolap"?"":"/"+encodeURIComponent(slug)):"/p/"+encodeURIComponent(slug):null;
  const previewHref=(draftPath,id)=>scoped?ownScope+"/preview?"+new URLSearchParams({pageId:id}):draftPath+"?"+new URLSearchParams({preview:"1",pageId:id});
  const protectedHome=(row)=>scoped&&row.slug==="kezdolap";
  const state = row => row.archivedAt?"archive":!row.isPublished?"draft":row.hasUnpublishedChanges?"changed":"published";
  const matchesScope=(row,mode)=>mode==="all"||mode===state(row)||(releases&&mode==="pending"&&["draft","changed"].includes(state(row)));
  const states = {
    archive:["Archivált","neutral"],draft:["Piszkozat","neutral"],
    changed:["Éles · módosított piszkozat","warning"],published:["Éles","good"]
  };
  const message=(text,error=false)=>{status.textContent=text;status.dataset.state=error?"error":""};
  const epochValid=value=>typeof value==="string"&&(value==="initial"||/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value));
  const actionable=row=>Boolean(listOwner&&epochValid(listToken)&&epochValid(row.lifecycleToken)&&row.listLifecycleToken===listToken&&Number.isSafeInteger(row.revision)&&row.revision>=0&&pageIdPattern.test(row.id));
  const actionDialog=$("page-action-dialog"),actionFields=$("page-action-fields"),actionStatus=$("page-action-status"),actionSubmit=$("page-action-submit");
  const review=$("release-review"),reviewContent=$("release-review-content");
  let reviewOpener=null;
  function clearReview(){if(review?.open)review.close();reviewContent?.replaceChildren();}
  if(releases&&review){
    table.setAttribute("aria-label","Kiadási sor");
    table.querySelector("th").textContent="Kiadás / oldal";
    table.querySelector("th[data-page-column=path]").textContent="Hatókör és útvonal";
    $("release-review-close").onclick=()=>review.close();
    $("release-review-back").onclick=()=>review.close();
    review.addEventListener("close",()=>{reviewContent.replaceChildren();if(reviewOpener?.isConnected)reviewOpener.focus();else reload.focus();reviewOpener=null;});
  }
  function reviewRelease(row,trigger,draftPath,publicPath){
    if(!review||review.open||!loaded||!pages.includes(row)||!actionable(row))return;
    reviewOpener=trigger;
    const details=node("dl",null,"v3-release-details");
    const detail=(label,value)=>details.append(node("dt",label),node("dd",value));
    detail("Hatókör","Csak ez az oldal");
    detail("Piszkozat","v"+row.revision+" · "+draftPath);
    detail("Éles kiadás",row.isPublished&&publicPath?(Number.isSafeInteger(row.publishedRevisionVersion)?"v"+row.publishedRevisionVersion+" · ":"")+publicPath:"Még nincs közzétéve");
    detail("Állapot",states[state(row)][0]);
    const changes=node("ul");
    if(!row.isPublished)changes.append(node("li","Új oldal. Jelenleg nem nyilvános."));
    else{
      if(row.hasUnpublishedChanges)changes.append(node("li","Mentett módosítás vár kiadásra."));
      else changes.append(node("li","A listában nincs jelzett kiadási eltérés."));
      if(row.publishedSlug&&row.slug!==row.publishedSlug)changes.append(node("li","Az útvonalazonosító változott: "+row.publishedSlug+" → "+row.slug+"."));
      if((row.parentPageId??null)!==(row.publishedParentPageId??null))changes.append(node("li","Az oldal helye változott a webhely szerkezetében."));
    }
    const links=node("div",null,"admin-dialog-actions");
    links.append(link(previewHref(draftPath,row.id),"Mentett előnézet",row.title));
    if(row.isPublished&&publicPath)links.append(link(publicPath,"Éles változat",row.title));
    const editor=node("button","Kiadás folytatása a Visual Editorban","v3-row-action");editor.type="button";editor.onclick=()=>{if(loaded&&pages.includes(row)&&actionable(row))location.assign(editorPath+"?"+new URLSearchParams({pageId:row.id}));};links.append(editor);
    reviewContent.replaceChildren(node("h3",row.title),details,node("h3","Jelzett változások"),changes,
      node("p","Ez az összesítés az oldal adatait hasonlítja össze. A teljes megjelenést a két előnézetben ellenőrizheted. Innen nem történik közzététel vagy visszaállítás.","v3-release-note"),links);
    review.showModal();$("release-review-close").focus();
  }
  function actionButton(label,row,mode){
    const button=node("button",label,"v3-row-action");button.type="button";button.setAttribute("aria-label",label+": "+row.title);button.setAttribute("aria-haspopup","dialog");
    button.addEventListener("click",()=>openAction(row,mode,button));return button;
  }
  function field(label,id,value,max,tag="input"){
    const wrapper=node("label",label),input=node(tag);input.id=id;wrapper.htmlFor=id;input.value=value??"";if(max)input.maxLength=max;wrapper.append(input);actionFields.append(wrapper);return input;
  }
  function openAction(row,mode,trigger){
    if(mutating||!loaded||!actionable(row)||actionDialog.open)return;
    action={row,mode,trigger,owner:listOwner,token:listToken,load:loadId};actionFields.replaceChildren();actionStatus.textContent="";actionStatus.removeAttribute("data-kind");delete actionSubmit.dataset.stale;actionSubmit.disabled=false;
    const names={metadata:"Oldal adatainak szerkesztése",duplicate:"Oldal másolása",parent:"Oldal áthelyezése",archive:"Oldal archiválása",restore:"Oldal visszaállítása"};
    $("page-action-title").textContent=names[mode];$("page-action-target").textContent=row.title+" · "+row.slug+" · "+row.revision+". mentett változat";
    $("page-action-scope").textContent=mode==="archive"?"Az oldal nyilvános elérhetősége megszűnik, a mentett tartalom megmarad. A szerver ellenőrzi a menü- és gyermekoldal-hivatkozásokat.":mode==="restore"?"Az oldal piszkozatként tér vissza. Nem kerül közzétételre.":mode==="duplicate"?"A mentett piszkozatból új, független, nem publikált oldal jön létre.":mode==="parent"?"A mentett oldalszerkezet változik, a publikált változat nem.":"A cím, útvonal és leírás mentett piszkozatát módosítod. Az éles oldal változatlan marad.";
    actionSubmit.textContent=mode==="archive"?"Archiválás":mode==="restore"?"Visszaállítás piszkozatként":mode==="duplicate"?"Másolat létrehozása":"Piszkozat mentése";
    if(mode==="metadata"||mode==="duplicate"){
      const title=field("Oldalcím","page-action-name",mode==="duplicate"?row.title.slice(0,scoped?70:150)+" másolat":row.title,scoped?80:160);title.required=true;
      const slug=field("Útvonalazonosító (slug)","page-action-slug",mode==="duplicate"?(String(row.slug).slice(0,scoped?40:72).replace(/-+$/,"")+"-masolat"):row.slug,scoped?48:80);slug.required=true;if(mode==="metadata"&&protectedHome(row))slug.readOnly=true;slug.pattern="[a-z0-9]+(?:-[a-z0-9]+)*";
      field("Leírás","page-action-description",row.description??"",500,"textarea");
    }
    if(mode==="parent"){
      const label=node("label","Új szülőoldal"),select=node("select");select.id="page-action-parent";label.htmlFor=select.id;select.append(new Option("Felső szint",""));
      const descendants=new Set([row.id]);let changed=true;while(changed){changed=false;for(const p of pages)if(descendants.has(p.parentPageId)&&!descendants.has(p.id)){descendants.add(p.id);changed=true}}
      for(const p of pages.filter(p=>!p.archivedAt&&!descendants.has(p.id)))select.append(new Option(p.title,p.id));
      select.value=row.parentPageId??"";label.append(select);actionFields.append(label);
    }
    actionDialog.showModal();(actionFields.querySelector("input,select,textarea")||$("page-action-cancel")).focus();
  }
  const closeAction=()=>{if(!mutating&&actionDialog.open)actionDialog.close()};
  $("page-action-close").onclick=closeAction;$("page-action-cancel").onclick=closeAction;
  actionDialog.addEventListener("cancel",e=>{e.preventDefault();closeAction()});
  actionDialog.addEventListener("close",()=>{const trigger=action?.trigger;action=null;actionFields.replaceChildren();actionStatus.textContent="";if(trigger?.isConnected)trigger.focus();else reload.focus()});
  async function getActor(signal){
    const response=await fetch(sessionAPI,{credentials:"same-origin",cache:"no-store",signal});const result=await response.json(),user=result?.data?.user;
    return response.ok&&result?.ok===true&&result.data?.authenticated===true&&typeof user?.id==="string"&&["admin","editor"].includes(user.role)?user.id:null;
  }
  $("page-action-form").addEventListener("submit",async e=>{
    e.preventDefault();if(!action||mutating||!actionDialog.open||action.load!==loadId)return;
    const {row,mode,owner,token}=action;
    const body={expectedOwnerUserId:owner,expectedVersion:row.revision,expectedLifecycleToken:row.lifecycleToken,expectedListLifecycleToken:token};
    let method="PATCH";
    if(mode==="metadata"||mode==="duplicate"){
      const title=$("page-action-name").value.trim(),slug=$("page-action-slug").value.trim(),description=$("page-action-description").value.trim();
      if(!title||!slugPattern.test(slug)){actionStatus.textContent="Adj meg érvényes címet és útvonalazonosítót.";return}
      Object.assign(body,{title,description,...(mode==="metadata"&&protectedHome(row)?{}:{slug})});if(mode==="duplicate"){method="POST";body.sourcePageId=row.id}else body.id=row.id;
    }else if(mode==="parent"){Object.assign(body,{id:row.id,action:"setParent",parentPageId:$("page-action-parent").value||null,expectedParentPageId:row.parentPageId??null})}
    else Object.assign(body,{id:row.id,action:mode});
    mutating=true;for(const control of actionDialog.querySelectorAll("button,input,textarea,select"))control.disabled=true;actionStatus.textContent="Művelet folyamatban…";let accepted=false;
    try{
      if(await getActor()!==owner)throw Error("A bejelentkezett fiók megváltozott. Nem küldtünk módosítást. Frissítsd az oldalt.");
      const response=await fetch(pagesAPI,{method,credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      const result=await response.json();if(!response.ok||result?.ok!==true){if(response.status===409){actionSubmit.dataset.stale="true";throw Error(result?.error?.message||"Az oldal megváltozott. Zárd be és frissítsd a listát.")}throw Error(result?.error?.message||"A művelet nem sikerült.")}
      accepted=true;actionDialog.close();await load();if(loaded)message(mode==="archive"?"Oldal archiválva.":mode==="restore"?"Oldal visszaállítva piszkozatként.":mode==="duplicate"?"Új piszkozatmásolat létrejött.":"Piszkozat mentve. Az élő oldal változatlan.");
    }catch(error){if(accepted)message("A szerver visszaigazolta a műveletet, de a lista nem frissült. Ne ismételd meg automatikusan.",true);else{actionStatus.textContent=error.message||"Nem igazolható a művelet.";actionStatus.dataset.kind="error";}}
    finally{mutating=false;for(const control of actionDialog.querySelectorAll("button,input,textarea,select"))control.disabled=false;if(actionSubmit.dataset.stale==="true")actionSubmit.disabled=true;}
  });
  function renderSummary(){
    const host=$("page-summary");host.replaceChildren();host.hidden=!loaded;
    if(!loaded)return;
    const choices=archiveLoaded?[["archive","Archivált"]]:[...(releases?[["pending","Kiadásra váró"]]:[]),["all","Aktív oldalak"],["published","Éles, naprakész"],["changed","Nem publikált változás"],["draft","Piszkozat"]];
    for(const [key,label] of choices){const button=node("button",null,"page-summary-item");button.type="button";button.setAttribute("aria-pressed",String(scope.value===key));button.append(node("strong",String(pages.filter(row=>matchesScope(row,key)).length)),node("span",label));button.onclick=()=>{scope.value=key;changeScope()};host.append(button);}
  }
  function render(){
    if(!loaded)return;
    renderSummary();
    const words=fold(input.value).trim().split(/\s+/u).filter(Boolean);
    const mode=scope.value;
    const filtered=pages.filter(row=>matchesScope(row,mode)&&words.every(word=>fold([row.title,row.slug,row.publishedSlug].join(" ")).includes(word)));
    if(order.value==="title")filtered.sort((a,b)=>a.title.localeCompare(b.title,"hu"));
    if(order.value==="updated")filtered.sort((a,b)=>newest(b.updatedAt)-newest(a.updatedAt));
    rows.replaceChildren();
    table.hidden=!filtered.length;
    for(const row of filtered) {
      const current=state(row), [name,tone]=states[current];
      const tr=node("tr"), nameCell=node("td"), routeCell=node("td"), statusCell=node("td"), updatedCell=node("td"), actionCell=node("td",null,"v3-row-actions");
      const draftPath=path(row.slug), route=row.publishedPublicRoute;
      const publicPath=!scoped&&typeof route==="string"&&/^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*)?$/u.test(route)?route:path(row.publishedSlug??row.slug);
      nameCell.append(node("strong",row.title));
      if(releases)routeCell.append(node("small","Egy oldal","v3-route-path"));
      routeCell.append(node("span",row.isPublished&&publicPath?publicPath:(draftPath??"—"),"v3-route-path"));
      if(publicPath&&draftPath&&publicPath!==draftPath&&row.hasUnpublishedChanges&&!row.archivedAt)routeCell.append(node("small","Mentett piszkozat: "+draftPath,"v3-route-path"));
      routeCell.dataset.pageColumn="path";updatedCell.dataset.pageColumn="updated";
      statusCell.append(node("span",name,"v3-state v3-state--"+tone));
      const raw=typeof row.updatedAt==="string"?row.updatedAt:"";
      const when=Date.parse(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/u.test(raw)?raw.replace(" ","T")+"Z":raw);
      updatedCell.append(node("span",Number.isFinite(when)?date.format(when):"—"));
      const reviewAvailable=releases&&draftPath&&!row.archivedAt&&actionable(row);
      if(!reviewAvailable&&!row.archivedAt&&draftPath&&pageIdPattern.test(row.id)){
        actionCell.append(link(previewHref(draftPath,row.id),"Mentett előnézet",row.title));
      }
      if(!reviewAvailable&&!row.archivedAt&&publicPath&&row.isPublished)actionCell.append(link(publicPath,"Éles oldal",row.title));
      if(actionable(row)){
        if(row.archivedAt)actionCell.append(actionButton("Visszaállítás",row,"restore"));
        else if(draftPath){
          const edit=node("button",releases?"Kiadás áttekintése":"Szerkesztő","v3-row-action");edit.type="button";
          edit.setAttribute("aria-label",(releases?"Kiadás áttekintése: ":"Visual Editor: ")+row.title);
          if(releases){edit.setAttribute("aria-haspopup","dialog");edit.onclick=()=>reviewRelease(row,edit,draftPath,publicPath);}
          else edit.onclick=()=>location.assign(editorPath+"?"+new URLSearchParams({pageId:row.id}));
          actionCell.append(edit);
          if(releases){tr.append(nameCell,routeCell,statusCell,updatedCell,actionCell);rows.append(tr);continue;}
          const operations=node("details",null,"page-row-operations");const summary=node("summary","További műveletek");operations.append(summary);
          operations.append(actionButton("Adatok szerkesztése",row,"metadata"),actionButton("Másolás",row,"duplicate"));if(!protectedHome(row))operations.append(actionButton("Áthelyezés",row,"parent"),actionButton("Archiválás",row,"archive"));actionCell.append(operations);
        }
      }
      if(!actionCell.children.length)actionCell.textContent="—";
      tr.append(nameCell,routeCell,statusCell,updatedCell,actionCell);rows.append(tr);
    }
    showColumns();
    message(filtered.length?filtered.length+" oldal":(pages.length?"Nincs találat a szűrőkkel.":mode==="archive"?"Nincsenek archivált oldalak.":"Még nincs oldal."));
  }
  async function load(){
    clearReview();
    const epoch=++loadId, archived=scope.value==="archive";
    currentRequest?.abort();
    const controller=new AbortController();currentRequest=controller;
    loaded=false;pages=[];listOwner=null;listToken=null;rows.replaceChildren();table.hidden=true;reload.disabled=true;$("page-summary").hidden=true;
    message("Oldalak betöltése…");
    try{
      const owner=await getActor(controller.signal).catch(()=>null);
      if(epoch!==loadId)return;
      if(scoped&&!owner){message("A munkamenet nem igazolható. Jelentkezz be újra.",true);return;}
      const response=await fetch(scoped?pagesAPI+(archived?"?archived=1":""):pagesAPI+"?meta=1"+(archived?"&archived=1":""),{credentials:"same-origin",cache:"no-store",signal:controller.signal});
      if(epoch!==loadId)return;
      if(response.status===401){message("A munkamenet lejárt. Jelentkezz be újra.",true);return;}
      if(response.status===403){message("Nincs hozzáférésed ehhez az oldallistához.",true);return;}
      const result=await response.json();
      if(epoch!==loadId)return;
      if(!response.ok||result?.ok!==true||!Array.isArray(result.data))throw Error("list");
      pages=result.data.filter(row=>row&&typeof row.id==="string"&&typeof row.title==="string"&&typeof row.isPublished==="boolean"&&Boolean(row.archivedAt)===archived);
      const after=await getActor(controller.signal).catch(()=>null);if(epoch!==loadId)return;
      if((scoped&&owner!==after)||(owner&&after&&owner!==after)){pages=[];message("A munkamenet megváltozott. Frissítsd az oldalt.",true);return;}
      listOwner=owner&&owner===after?owner:null;listToken=epochValid(result.listLifecycleToken)?result.listLifecycleToken:null;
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
  addEventListener("pagehide",()=>{clearReview();++loadId;++preferenceEpoch;waiting=false;preferences=null;viewOptions();currentRequest?.abort();loaded=false;pages=[];listOwner=null;listToken=null;$("page-summary").hidden=true;rows.replaceChildren();table.hidden=true;message("Újraellenőrzés szükséges.")});
  addEventListener("pageshow",event=>{if(event.persisted){void load();if(panel.open)void loadViews()}});
  void load();
})();
