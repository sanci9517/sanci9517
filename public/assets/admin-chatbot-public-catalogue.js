/* Shared no-code selection; all effects stay in local draft. The server
 * independently filters an explicitly activated release. No network access. */
(() => {
 "use strict";
 const name=/^[A-Za-z0-9_-]{1,32}(?: [A-Za-z0-9_-]{1,32})?$/u, id=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u;
 const rolesEmpty=r=>r==null||typeof r==="object"&&!Array.isArray(r)&&r.ownerBypass!==true&&["anyOf","allOf","noneOf"].every(k=>r[k]===undefined||Array.isArray(r[k])&&r[k].length===0);
 function eligible(c){return c&&typeof c.id==="string"&&id.test(c.id)&&typeof c.trigger==="string"&&name.test(c.trigger)&&c.enabled===true&&!c.counterBinding&&!c.counterMutation&&!c.followAgeDisclosure&&!c.replyPool&&(c.pointsCost??0)===0&&c.actionRef==null&&["chat","reply"].includes(c.replyMode??"chat")&&typeof c.template==="string"&&rolesEmpty(c.roles);}
 function mount(host,{context,readDraft,apply,notify}){
  if(!host)return null;
  const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
  const button=(text,action)=>{const b=make("button",text);b.type="button";b.onclick=action;return b;};
  const panel=make("details");panel.id="public-command-catalogue";
  const status=make("p","Előnézet még nincs.","note");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
  const list=make("fieldset");list.hidden=true;list.append(make("legend","Közzétehető nézői parancsok"));
  const body=make("div",undefined,"bot-fields");list.append(body);
  const review=make("p","","note");review.setAttribute("role","status");
  let pending=null;
  const selected=new Set();
  const same=(a,b)=>a&&b&&a.revision===b.revision&&a.snapshot===b.snapshot;
  const clear=message=>{pending=null;selected.clear();body.replaceChildren();list.hidden=true;review.textContent="";status.textContent=message;applyButton.disabled=all.disabled=none.disabled=true;};
  const update=()=>{if(!pending)return;review.textContent=selected.size+" / "+pending.items.length+" kijelölve a helyi előnézetben.";applyButton.disabled=!same(context(),pending.token);all.disabled=none.disabled=applyButton.disabled;};
  const selectAll=value=>{if(!pending||!same(context(),pending.token))return clear("A piszkozat megváltozott. Készíts új előnézetet.");selected.clear();for(const [key,control] of pending.controls){control.checked=value;if(value)selected.add(key);}update();};
  const all=button("Minden közzétehető kijelölése",()=>selectAll(true)),none=button("Kijelölések törlése",()=>selectAll(false));
  const refresh=button("Parancslista előnézete",()=>{
   const token=context();if(!token)return clear("Nincs igazolt szerkeszthető piszkozat.");
   try{
    const draft=readDraft();if(!draft||!Array.isArray(draft.commands)||draft.commands.length>200||typeof draft.prefix!=="string"||! /^[!?.#$%&*+:-]$/u.test(draft.prefix)||new Set(draft.commands.map(c=>c?.id)).size!==draft.commands.length)throw Error("INVALID_DRAFT");
    const items=draft.commands.filter(eligible);clear(items.length?"A kijelölések csak helyi előnézetben vannak.":"Nincs közzétehető ingyenes nézői parancs.");
    if(!items.length)return;
    pending={token,items,controls:new Map()};list.hidden=false;
    for(const c of items){const label=make("label",undefined,"bot-check"),check=make("input");check.type="checkbox";check.checked=c.publicListed===true;check.setAttribute("aria-label","Listázás: "+draft.prefix+c.trigger);if(check.checked)selected.add(c.id);pending.controls.set(c.id,check);
     check.onchange=()=>{if(!pending||!same(context(),pending.token))return clear("A piszkozat megváltozott. Készíts új előnézetet.");if(check.checked)selected.add(c.id);else selected.delete(c.id);update();};
     label.append(check,make("span",draft.prefix+c.trigger+(Array.isArray(c.aliases)&&c.aliases.length?" · alias: "+c.aliases.map(a=>draft.prefix+a).join(", "):"")));body.append(label);}
    update();
   }catch{clear("A parancslista nem ellenőrizhető.");}
  });
  const applyButton=button("Listázási kijelölések alkalmazása a piszkozatban",()=>{
   if(!pending||!same(context(),pending.token))return clear("A piszkozat megváltozott. Készíts új előnézetet.");
   try{const draft=readDraft(),itemIds=new Set(pending.items.map(c=>c.id)),n=selected.size;
    if(draft.commands.filter(eligible).map(c=>c.id).join("\n")!==[...itemIds].join("\n"))return clear("A parancsok megváltoztak. Készíts új előnézetet.");
    for(const c of draft.commands){if(!itemIds.has(c.id))continue;if(selected.has(c.id))c.publicListed=true;else delete c.publicListed;}
    apply(draft);clear(n+" parancs kijelölve a helyi piszkozatban. Mentsd, majd külön aktiváld, ha közzé szeretnéd tenni.");notify?.("A nyilvános lista piszkozata módosult. Az éles kiadás változatlan.");
   }catch{clear("A kijelölések nem alkalmazhatók.");}
  });
  const actions=make("div",undefined,"bot-actions");actions.append(refresh,all,none,applyButton);
  panel.append(make("summary","Nyilvános parancslista összeállítása"),make("p","Itt csak az ingyenes, engedélyezett és szerepkör nélküli szöveges parancsok neve/aliasai választhatók. Kijelölés és mentés még nem publikál: az éles lista külön botaktiválás után látható.","note"),actions,status,list,review);
  host.append(panel);clear("Készíts előnézetet a helyi piszkozatból.");
  return {sync(){const token=context();refresh.disabled=!token;if(pending&&!same(token,pending.token))clear("A piszkozat vagy a jogosultság megváltozott. Készíts új előnézetet.");else update();},invalidate(){clear("A munkaterület nem igazolható.");refresh.disabled=true;}};
 }
 window.ChatbotPublicCatalogue=Object.freeze({mount});
})();
