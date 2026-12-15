(() => {
"use strict";
const $=id=>document.getElementById(id);
const dialog=$("site-library-dialog"), body=$("site-library-body"), status=$("site-library-status"), close=$("site-library-close");
if(!dialog||!body||!status||!close)return;
const creatorScope=document.querySelector("main")?.dataset.creatorScope;
const scoped=typeof creatorScope==="string"&&/^\/creator\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u.test(creatorScope)&&[creatorScope+"/menu",creatorScope+"/templates"].includes(location.pathname);
if(location.pathname.startsWith("/creator/")&&!scoped)return;
const requested=scoped?(location.pathname.endsWith("/templates")?"templates":"navigation"):new URLSearchParams(location.search).get("workspace");
const sessionAPI=scoped?creatorScope+"/session":"/api/auth/session";
const navigationBase=scoped?creatorScope+"/navigation":"/api/admin/navigation";
let placement="header";
const navigationAPI=()=>navigationBase+(placement==="footer"?"?placement=footer":"");
const areaName=()=>placement==="footer"?"Lábléc":"Fejléc";
const templatesAPI=scoped?creatorScope+"/editor-templates":"/api/admin/editor-templates";
const creatorPublicRoot=scoped?creatorScope.slice("/creator".length):"";
const menuPagePath=(slug)=>/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(slug??"")
  ? scoped?creatorPublicRoot+(slug==="kezdolap"?"":"/"+slug):"/p/"+slug:null;
const workspaceHost=$("site-library-workspace");
const standalone=workspaceHost&&["navigation","templates"].includes(requested);
const listHost=standalone?$("site-library-inline"):null;
const dialogHost=body.parentElement;
const workspaceNames={navigation:"Menükezelő",templates:"Sablonkönyvtár",releases:"Előnézet és kiadások"};
if(workspaceHost&&Object.hasOwn(workspaceNames,requested)){
  $("pages-title").textContent=workspaceNames[requested];
  document.title=workspaceNames[requested]+" · Creator Platform";
  $("pages-help").textContent=requested==="navigation"?"A webhely menüjének felépítése, piszkozata és közzététele.":requested==="templates"?"A saját és webhelyi sablonok kezelése.":"A mentett piszkozatok és az éles változatok ellenőrzése. A kiadás az oldal szerkesztőjében történik.";
  $("site-library-bar").hidden=true;
  if($("pages-editor-link"))$("pages-editor-link").hidden=true;
  if(standalone){$("page-catalog-workspace").hidden=true;workspaceHost.hidden=false;}
  else{$("page-list-title").textContent="Kiadási állapotok";}
}
let liveTree=null;
let mode="",generation=0,busy=false,dirty=false,blocked=false,context=null,tree=null,pages=[],revision=0,publishedRevision=0,archived=false,templates=[],query="",navQuery="",trigger=null;
const el=(tag,value)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=String(value);return n};
function button(label,fn,disabled=false){const n=el("button",label);n.type="button";n.disabled=disabled||busy;n.onclick=fn;if(standalone&&label==="+ Új menüpont")n.className="v3-action-primary";return n}
function actions(...nodes){const n=el("div");n.className="site-library-actions";n.append(...nodes);return n}
function field(name,input){const n=el("label",name);n.append(input);return n}
function message(s){status.textContent=s}
function libraryTitle(){return mode==="navigation"?"Menükezelő":"Sablonkönyvtár"}
let suspendedList=null;
function setView(view,title=libraryTitle()){
  if(view==="form"&&dialog.dataset.libraryView!=="form"){
    const content=document.createDocumentFragment();
    const opener=document.activeElement;
    content.append(...body.childNodes);
    suspendedList={content,opener,notice:status.textContent};
  }
  dialog.dataset.libraryView=view;$("site-library-title").textContent=title;close.setAttribute("aria-label",view==="form"?"Vissza a listához":"Bezárás");
if(standalone){
  if(view==="form"){dialogHost.append(status,body);if(!dialog.open)dialog.showModal()}
  else{listHost.append(status,body);if(dialog.open)dialog.close()}
}}
function formNotice(copy){const n=el("p",copy);n.className="site-library-form-notice";return n}
function cancelForm(){
  if(!suspendedList){render();return}
  const {content,opener,notice}=suspendedList;
  suspendedList=null;
  setView("list");
  body.replaceChildren(content);
  message(notice);
  if(opener?.isConnected)opener.focus();
}
function formActions(submit){submit.className="admin-dialog-primary site-library-primary";const cancel=button("Mégse",cancelForm);cancel.className="site-library-cancel";return actions(submit,cancel)}
async function request(path,method="GET",data){const response=await fetch(path,{method,credentials:"same-origin",cache:"no-store",headers:{Accept:"application/json",...(data?{"Content-Type":"application/json"}:{})},...(data?{body:JSON.stringify(data)}:{})});const result=await response.json();if(!response.ok||result?.ok!==true||!result.data)throw Error(result?.error?.message||result?.error?.code||"Szerverhiba: "+response.status);return result.data}
async function actor(){const data=await request(sessionAPI);if(data.authenticated!==true||!["admin","editor"].includes(data.user?.role)||typeof data.user?.id!=="string")throw Error("Szerkesztői bejelentkezés szükséges.");return data.user.id}
async function getContext(){const owner=await actor();const n=await request(navigationAPI());if(n.ownerUserId!==owner||typeof n.siteId!=="string"||!n.siteId||await actor()!==owner)throw Error("A fiók vagy webhely nem ellenőrizhető.");return {owner,site:n.siteId,n}}
function same(a,b){return a&&b&&a.owner===b.owner&&a.site===b.site}
function expected(){return {expectedOwnerId:context.owner,expectedSiteId:context.site}}
function count(items){return items.reduce((n,x)=>n+1+count(x.children),0)}
function depth(item){return 1+Math.max(0,...item.children.map(depth))}
function treeValid(value){const ids=new Set();function walk(items,d){return Array.isArray(items)&&(!items.length||d<=4)&&items.every(x=>x&&typeof x.id==="string"&&!ids.has(x.id)&&(ids.add(x.id),ids.size<=100)&&["page","external"].includes(x.type)&&walk(x.children,d+1))}return value?.schemaVersion===1&&walk(value.items,1)}
function changed(){dirty=true;message("Nem mentett módosítások. Az éles menü változatlan.");render()}
function input(type,value="",max=80){const n=el("input");n.type=type;n.value=value;n.maxLength=max;return n}
function navForm(item){const form=el("form"),type=el("select"),select=el("select"),label=input("text",item?.label||""),url=input("url",item?.url||"",2048),submit=el("button",item?"Módosítás a piszkozatban":"Hozzáadás a piszkozathoz");
for(const [v,t] of [["page","Belső oldal"],["external","Külső HTTPS link"]]){const o=el("option",t);o.value=v;type.append(o)}
for(const p of pages){const o=el("option",p.title+(p.isPublished?"":" (piszkozat)"));o.value=p.id;select.append(o)}
type.value=item?.type||"page";if(item?.pageId)select.value=item.pageId;
const a=field("Céloldal",select),b=field("HTTPS cím",url);
function sync(){a.hidden=type.value!=="page";b.hidden=!a.hidden;url.disabled=!a.hidden;select.disabled=a.hidden;url.required=a.hidden;label.required=a.hidden;select.required=!a.hidden}
type.onchange=sync;sync();submit.type="submit";form.append(formNotice("A módosítás először a helyi piszkozatba kerül. Közzététel külön művelet."),field("Felirat (belső oldalnál opcionális)",label),field("Típus",type),a,b,formActions(submit));
form.onsubmit=e=>{e.preventDefault();if(busy||blocked)return;const name=label.value.trim();let next={id:item?.id||"nav-"+crypto.randomUUID(),type:type.value,children:item?.children||[]};if(name)next.label=name;
if(next.type==="page"){if(!pages.some(p=>p.id===select.value)){message("Válassz elérhető oldalt.");return}next.pageId=select.value}else{try{const u=new URL(url.value);if(u.protocol!=="https:"||!u.hostname||u.username||u.password||!name)throw Error();next.url=u.href}catch{message("Érvényes HTTPS cím és felirat szükséges.");return}}
if(item){delete item.url;delete item.pageId;delete item.label;Object.assign(item,next)}else if(count(tree.items)<100)tree.items.push(next);else{message("Legfeljebb 100 menüpont menthető.");return}changed()};
setView("form",item?"Menüpont szerkesztése":"Új menüpont");body.replaceChildren(form);label.focus()}
function navControls(item,items,i,parent,ancestors,level){return actions(button("Szerkesztés",()=>navForm(item),blocked),button("↑",()=>{[items[i-1],items[i]]=[items[i],items[i-1]];changed()},blocked||i===0),button("↓",()=>{[items[i],items[i+1]]=[items[i+1],items[i]];changed()},blocked||i===items.length-1),button("Almenübe",()=>{items[i-1].children.push(items.splice(i,1)[0]);changed()},blocked||i===0||level+depth(item)>4),button("Kiemelés",()=>{ancestors.splice(ancestors.indexOf(parent)+1,0,items.splice(i,1)[0]);changed()},blocked||!parent),button("Eltávolítás",()=>{items.splice(i,1);changed()},blocked||item.children.length>0))}
function menuName(item,page){return item.label||page?.title||item.url||"Hiányzó cél"}
function menuState(item,page){return item.type==="page"?(page?.isPublished?"Publikált oldal":"Nem publikált vagy hiányzó oldal"):"Külső hivatkozás"}
function catalogTable(label,columns){const table=el("table"),head=el("thead"),tr=el("tr"),rows=el("tbody");table.className="v3-catalog-table";table.setAttribute("aria-label",label);for(const column of columns){const th=el("th",column);th.scope="col";tr.append(th)}head.append(tr);table.append(head,rows);return {table,rows}}
function actionMenu(controls,label){const more=el("details"),summary=el("summary","Műveletek");summary.setAttribute("aria-label","Műveletek: "+label);more.append(summary,controls);return more}
function renderTree(items,parent=null,ancestors=null,level=1){const ul=el("ul");items.forEach((item,i)=>{const li=el("li"),page=pages.find(p=>p.id===item.pageId);
li.append(el("strong",menuName(item,page)),el("small",menuState(item,page)),navControls(item,items,i,parent,ancestors,level));if(item.children.length)li.append(renderTree(item.children,item,items,level+1));ul.append(li)});return ul}
function renderNavTable(){const {table,rows}=catalogTable("Menüpontok",["Felirat","Hely","Cél","Láthatóság","Műveletek"]);function walk(items,parent=null,ancestors=null,level=1){items.forEach((item,i)=>{const page=pages.find(p=>p.id===item.pageId),name=menuName(item,page),tr=el("tr"),first=el("td"),target=el("td"),state=el("td"),ops=el("td");first.append(el("strong",name),el("small",level===1?"Főmenü":level+". szint · "+menuName(parent,pages.find(p=>p.id===parent?.pageId))));target.append(el("span",item.type==="page"?(scoped?menuPagePath(page?.slug):page?.slug)||"Hiányzó oldal":"HTTPS hivatkozás"));if(item.type==="external")target.append(el("small",item.url));state.textContent=menuState(item,page);ops.append(actionMenu(navControls(item,items,i,parent,ancestors,level),name));tr.append(first,el("td",areaName()),target,state,ops);const haystack=[name,page?.title,page?.slug,item.url,parent?menuName(parent,pages.find(p=>p.id===parent.pageId)):""].join(" ").normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("hu");if(haystack.includes(navQuery.normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("hu")))rows.append(tr);if(item.children.length)walk(item.children,item,items,level+1)})}walk(tree.items);if(!rows.children.length){const empty=el("tr"),cell=el("td","Nincs találat.");cell.colSpan=5;empty.append(cell);rows.append(empty)}return table}
function previewTree(items,published=false){
  const list=el("ol");list.className="v3-nav-preview-list";
  for(const item of items){
    const page=pages.find(p=>p.id===item.pageId);
    if(published&&((item.type==="page"&&(!page?.isPublished||!page.publishedSlug))||(item.type==="external"&&(!item.label||!item.url?.startsWith("https://")))))continue;
    const li=el("li"),name=item.label||(published?page?.publishedTitle:page?.title)||item.url||"Hiányzó cél";
    const destination=item.type==="page"?(published?page?.publishedSlug:page?.slug):item.url;
    li.append(el("strong",name),el("small",(item.type==="page"?menuPagePath(destination):destination)||"Hiányzó cél"));
    if(!published&&item.type==="page"&&!page?.isPublished)li.append(el("small","A céloldal még nem nyilvános."));
    if(item.children.length){const nested=previewTree(item.children,published);if(nested.childElementCount)li.append(nested);}
    list.append(li);
  }
  return list;
}
function previewNavigation(){
  if(!tree||blocked||busy)return;
  if(!standalone)return;
  setView("form",areaName()+" előnézete");
  const area=el("div");area.className="v3-nav-preview";
  const add=(title,entries,published)=>{
    const panel=el("section");panel.append(el("h3",title));
    if(entries){const list=previewTree(entries.items,published);panel.append(list.childElementCount?list:el("p","Nincs megjeleníthető menüpont."));}
    else panel.append(el("p","A közzétett menü nem ellenőrizhető."));
    area.append(panel);
  };
  add(dirty?"Helyi piszkozat · nincs mentve":"Mentett piszkozat · v"+revision,tree,false);
  add("Közzétett menü · v"+publishedRevision,liveTree,true);
  const back=button("Vissza a listához",cancelForm);
  body.replaceChildren(formNotice("A menü sorrendjének és útvonalainak előnézete, nem a teljes weboldal. Nem ment és nem tesz közzé semmit."),area,actions(back));
  back.focus();
}
function renderNav(){if(standalone){const group=actions(button("Fejléc",()=>switchPlacement("header"),placement==="header"||dirty||blocked),button("Lábléc",()=>switchPlacement("footer"),placement==="footer"||dirty||blocked));group.setAttribute("role","group");group.setAttribute("aria-label","Navigáció helye");body.append(group);body.append(el("h3",areaName()));}body.append(el("p","Mentett menü: v"+revision+" · éles: v"+publishedRevision+(dirty?" · helyi módosítás":"")));body.append(actions(button("+ Új menüpont",()=>navForm(null),blocked||count(tree.items)>=100), ...(standalone?[button("Menü előnézete",previewNavigation,blocked)]:[]),button("Piszkozat mentése",()=>writeNav(false),blocked||!dirty),button("Menü közzététele…",()=>confirmPublish(),blocked||dirty||revision===publishedRevision)));
if(standalone&&tree.items.length){const search=input("search",navQuery,160),tableHost=el("div");search.id="nav-menu-search";search.setAttribute("aria-label","Keresés a menüpontok között");search.oninput=()=>{navQuery=search.value;tableHost.replaceChildren(renderNavTable())};body.append(field("Keresés a menüpontok között",search),tableHost);tableHost.append(renderNavTable())}
else body.append(tree.items.length?renderTree(tree.items):el("p","Üres menü."));body.append(el("small","A szülő menüpont csak az almenük kiemelése vagy eltávolítása után törölhető. A fejléc és a lábléc külön kezelendő."));if(standalone)body.append(el("p","A fejléc és a lábléc önálló verzió. Váltás előtt mentsd vagy vesd el a helyi változásokat."))}
function switchPlacement(next){if(busy||dirty||blocked||next===placement)return;placement=next;navQuery="";void load()}
function confirmPublish(){setView("form","A mentett menü közzététele");body.replaceChildren(el("p","A v"+revision+" mentett menü kerül élesbe. A mentetlen módosítás nem publikálható."),actions(button("Közzététel megerősítése",()=>writeNav(true)),button("Mégse",cancelForm)))}
async function writeNav(publish){if(busy||blocked||!context||!tree||publish&&dirty||!publish&&!dirty)return;const epoch=generation;busy=true;render();try{const now=await getContext();if(epoch!==generation)return;if(!same(context,now)||now.n.revision!==revision)throw Error("A fiók, webhely vagy verzió megváltozott.");const result=await request(navigationAPI(),publish?"POST":"PUT",{...expected(),expectedRevision:revision,...(publish?{action:"publish"}:{tree})});if(epoch!==generation)return;if(publish){if(result.published!==true||result.publishedRevision!==revision)throw Error("A közzététel nem igazolható.");publishedRevision=result.publishedRevision;liveTree=structuredClone(tree)}else{if(!treeValid(result.draft)||result.revision!==revision+1)throw Error("A mentés nem igazolható.");tree=result.draft;revision=result.revision;publishedRevision=result.publishedRevision;dirty=false}message(publish?"A szerver visszaigazolta a közzétételt.":"Piszkozat mentve. Az éles menü nem módosult.")}catch(e){if(epoch===generation){blocked=true;message(e.message+" Újraellenőrzés szükséges, ne ismételd meg automatikusan.")}}finally{if(epoch===generation){busy=false;render()}}}
function templateForm(row,action){const needsName=["rename","duplicate","share"].includes(action),name=input("text",action==="rename"?row.name:"",80),form=el("form"),submit=el("button","Megerősítés");submit.type="submit";name.required=needsName;form.append(el("p",row.name));if(needsName)form.append(field("Név",name));form.append(formActions(submit));setView("form",({rename:"Sablon átnevezése",duplicate:"Privát másolat",share:"Megosztott másolat",archive:"Sablon archiválása",restore:"Sablon visszaállítása"})[action]);body.replaceChildren(form);form.onsubmit=e=>{e.preventDefault();void writeTemplate(row,action,needsName?name.value.trim():undefined)};(needsName?name:submit).focus()}
async function writeTemplate(row,action,name){if(busy||blocked||!context)return;const epoch=generation;busy=true;message("Művelet folyamatban…");render();try{const current=await getContext();if(epoch!==generation)return;if(!same(context,current))throw Error("A fiók vagy webhely megváltozott.");const result=await request(templatesAPI,"POST",{...expected(),id:row.id,expectedRevision:row.revision,action,...(name!==undefined?{name}:{})});if(epoch!==generation)return;if(result.siteId!==context.site||!result.id)throw Error("A művelet nem igazolható.");await loadTemplates();if(epoch===generation)message("A szerver visszaigazolta a műveletet.");}catch(e){if(epoch===generation){blocked=true;message(e.message+" Frissíts a művelet megismétlése előtt.")}}finally{if(epoch===generation){busy=false;render()}}}
async function loadTemplates(){const epoch=generation,loadedContext=context;const params=new URLSearchParams(expected());if(archived)params.set("archived","1");const result=await request(templatesAPI+"?"+params);if(epoch!==generation)return;if(!Array.isArray(result.items)||result.items.some(t=>t.siteId!==loadedContext.site||!Number.isSafeInteger(t.revision))||await actor()!==loadedContext.owner)throw Error("A sablonlista nem ellenőrizhető.");if(epoch===generation)templates=result.items}
function templateControls(row){return archived?actions(button("Visszaállítás…",()=>templateForm(row,"restore"),blocked)):actions(button("Átnevezés…",()=>templateForm(row,"rename"),blocked),button("Privát másolat…",()=>templateForm(row,"duplicate"),blocked),button("Megosztott másolat…",()=>templateForm(row,"share"),blocked||row.visibilityScope!=="user"),button("Archiválás…",()=>templateForm(row,"archive"),blocked))}
function templateRows(host){host.replaceChildren();const visible=templates.filter(t=>[t.name,t.description,t.category].join(" ").toLocaleLowerCase("hu").includes(query.toLocaleLowerCase("hu")));if(!visible.length){host.append(el("p","Nincs találat."));return}if(standalone){const {table,rows}=catalogTable("Sablonkönyvtár",["Sablon neve","Kategória","Hozzáférés","Verzió","Műveletek"]);for(const row of visible){const tr=el("tr"),name=el("td"),ops=el("td");name.append(el("strong",row.name));if(row.description)name.append(el("small",row.description));ops.append(actionMenu(templateControls(row),row.name));tr.append(name,el("td",row.category||"—"),el("td",row.visibilityScope==="site"?"Webhelyi":"Privát"),el("td","v"+row.revision),ops);rows.append(tr)}host.append(table);return}for(const row of visible){const card=el("div");card.className="site-library-row";card.append(el("strong",row.name),el("small",(row.visibilityScope==="site"?"Webhelyi":"Privát")+" · "+row.category+" · v"+row.revision),el("p",row.description||""),templateControls(row));host.append(card)}}
function renderTemplates(){if(standalone)body.append(el("p","A sablonok létrehozása a Visual Editorban történik. Itt a meglévő sablonok kezelhetők."));const search=input("search",query,160),host=el("div");search.oninput=()=>{query=search.value;templateRows(host)};body.append(actions(button("Aktív sablonok",()=>{archived=false;void load()},!archived),button("Archívum",()=>{archived=true;void load()},archived)),field("Keresés a sablonok között",search),host);templateRows(host)}
function render(){suspendedList=null;setView("list");body.replaceChildren();close.disabled=busy;if(busy){body.append(el("p","Művelet folyamatban…"));return}body.append(actions(button("Frissítés",()=>{if(dirty){body.replaceChildren(el("p","A helyi, nem mentett változások elvesznek."),actions(button("Elvetés és frissítés",load),button("Mégse",render)))}else void load()})));if(context&&mode==="navigation"&&tree)renderNav();if(context&&mode==="templates")renderTemplates()}
async function load(){const epoch=++generation;busy=true;dirty=false;blocked=false;context=null;liveTree=null;tree=null;templates=[];message("Betöltés…");render();try{const c=await getContext();if(epoch!==generation)return;context=c;if(mode==="navigation"){if(!treeValid(c.n.draft)||!Array.isArray(c.n.pages)||!Number.isSafeInteger(c.n.revision))throw Error("A navigációs adat hibás.");tree=structuredClone(c.n.draft);pages=c.n.pages;revision=c.n.revision;publishedRevision=c.n.publishedRevision;liveTree=treeValid(c.n.published)?structuredClone(c.n.published):null}else await loadTemplates();if(epoch===generation)message("Betöltve.")}catch(e){if(epoch!==generation)return;context=null;liveTree=null;tree=null;templates=[];message(e.message)}finally{if(epoch===generation){busy=false;render()}}}
function open(next,e){mode=next;trigger=e.currentTarget;archived=false;query="";setView("list");dialog.showModal();void load()}
function closeRequest(){if(busy)return;if(dialog.dataset.libraryView==="form"){cancelForm();return}if(dirty){body.replaceChildren(el("p","Vannak nem mentett menümódosítások."),actions(button("Elvetés és bezárás",()=>dialog.close()),button("Folytatás",render)));return}dialog.close()}
$("site-nav-open").onclick=e=>open("navigation",e);$("site-templates-open").onclick=e=>open("templates",e);close.onclick=closeRequest;
dialog.addEventListener("cancel",e=>{e.preventDefault();closeRequest()});dialog.addEventListener("close",()=>{if(standalone)return;++generation;context=null;liveTree=null;tree=null;pages=[];templates=[];dirty=false;busy=false;body.replaceChildren();message("");trigger?.focus()});
if(standalone){mode=requested;setView("list");void load();
addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=""}});
addEventListener("pageshow",e=>{if(e.persisted)void load()});
}
addEventListener("pagehide",()=>{suspendedList=null;++generation;context=null;liveTree=null;tree=null;pages=[];templates=[];dirty=false;busy=false;body.replaceChildren();if(dialog.open)dialog.close()});
})();