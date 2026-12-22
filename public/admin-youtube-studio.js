(() => {
  "use strict";
  const endpoint="/api/integrations/youtube/studio";
  const $=id=>document.getElementById(id);
  const el=(tag,txt,cls)=>{const node=document.createElement(tag);if(txt!==undefined)node.textContent=String(txt);if(cls)node.className=cls;return node};
  const button=(txt,fn,cls)=>{const b=el("button",txt,cls);b.type="button";b.addEventListener("click",fn);return b};
  const workspace=$("workspace"),notice=$("notice"),tabs=$("tabs");
  const errors={YOUTUBE_STUDIO_UPLOAD_INVALID:"A feltöltési munkamenet vagy a fájlrész nem érvényes.",YOUTUBE_STUDIO_UPLOAD_EXPIRED:"A feltöltési munkamenet lejárt vagy a kapcsolat megváltozott. Ellenőrizd a YouTube-on a videót, mielőtt új feltöltést indítasz.",YOUTUBE_STUDIO_UPLOAD_INTERRUPTED:"A kapcsolat megszakadt. A Folytatás gomb a YouTube által visszaigazolt pozíciótól indul.",YOUTUBE_STUDIO_STREAM_NOT_OWNED:"Ez a bemenet nem a saját csatornádhoz tartozik.",YOUTUBE_STUDIO_STREAM_NOT_IDLE:"A bemenet nem nyugalmi állapotú. Állítsd le az OBS kimenetét, majd frissíts.",YOUTUBE_STUDIO_STREAM_NOT_ACTIVE:"A YouTube még nem érzékel megfelelő aktív jelet az OBS felől.",YOUTUBE_STUDIO_INVALID_TRANSITION:"Az adás jelenlegi állapota vagy automatikus indítása nem teszi lehetővé ezt a műveletet.",YOUTUBE_STUDIO_STREAM_SETUP_UNAVAILABLE:"A biztonságos RTMPS beállítás nem elérhető. Használd a YouTube Studio felületét.",YOUTUBE_STUDIO_ANALYTICS_SCOPE_REQUIRED:"Az analitikai olvasási engedély még hiányzik.",YOUTUBE_STUDIO_ANALYTICS_UNAVAILABLE:"A Google nem ad hozzáférést az analitikához. Ellenőrizd az Analytics API aktiválását és a jogosultságot.",YOUTUBE_STUDIO_BROADCAST_NOT_OWNED:"Ez az adás nem tartozik a saját csatornádhoz.",YOUTUBE_STUDIO_BROADCAST_NOT_EDITABLE:"Csak jövőbeli, még el nem indított ütemezett adás szerkeszthető.",YOUTUBE_STUDIO_PLAYLIST_IMAGE_DIMENSIONS:"Négyzetes listaborítót válassz.",YOUTUBE_STUDIO_PLAYLIST_IMAGE_NOT_OWNED:"A borítókép már nem tartozik ehhez a listához.",YOUTUBE_STUDIO_CAPTION_FILE_INVALID:"Legfeljebb 2 MiB-os, időzített UTF-8 SRT vagy VTT felirat szükséges.",YOUTUBE_STUDIO_CAPTION_NOT_OWNED:"A felirat nem érhető el ezen a saját videón.",YOUTUBE_STUDIO_CAPTION_NOT_EDITABLE:"Ez a felirattípus nem módosítható.",YOUTUBE_STUDIO_BULK_LIMIT:"Legalább egy videó új mezője túllépi a YouTube korlátait. Rövidítsd a módosítást.",YOUTUBE_STUDIO_COMMENT_NOT_OWNED:"Ez a hozzászólás nem érhető el a saját videóidon.",YOUTUBE_STUDIO_COMMENT_REPLY_DISABLED:"A YouTube ezen a hozzászóláson nem enged válaszolni.",YOUTUBE_STUDIO_DEFAULT_LANGUAGE_REQUIRED:"Előbb állítsd be és mentsd az eredeti tartalom nyelvét.",YOUTUBE_STUDIO_WATERMARK_DIMENSIONS:"Négyzetes, 150–1920 képpontos vízjel szükséges.",YOUTUBE_STUDIO_SECTION_NOT_OWNED:"A szekció már nem található a saját csatornádon.",YOUTUBE_STUDIO_SECTION_PLAYLIST_NOT_PUBLIC:"A kezdőlapra csak saját nyilvános lejátszási lista helyezhető.",YOUTUBE_STUDIO_PLAYLIST_ITEM_NOT_OWNED:"A videó nem található a kiválasztott saját lejátszási listában.",YOUTUBE_STUDIO_READ_UNAVAILABLE:"A YouTube adatlekérése átmenetileg nem sikerült. Próbáld meg a Frissítés gombbal.",YOUTUBE_STUDIO_IMAGE_INVALID:"A kép nem érvényes vagy nem támogatott.",YOUTUBE_STUDIO_IMAGE_TOO_LARGE:"A kép meghaladja a platform méretkorlátját.",YOUTUBE_STUDIO_BANNER_DIMENSIONS:"A borítókép legalább 2048 × 1152 képpontos, 16:9 arányú legyen.",YOUTUBE_STUDIO_DISABLED:"Ez a munkaterület még nem aktív.",YOUTUBE_STUDIO_WRITE_SCOPE_REQUIRED:"A szerkesztési Google-jogosultság hiányzik.",YOUTUBE_STUDIO_CONNECTION_NOT_FOUND:"Nincs elérhető YouTube-kapcsolat ehhez a webhelyhez.",YOUTUBE_STUDIO_REAUTHORIZATION_REQUIRED:"A YouTube-kapcsolatot újra kell engedélyezni.",YOUTUBE_STUDIO_STALE_RESOURCE:"Az adat időközben változott. Frissíts, majd ellenőrizd újra a módosítást.",YOUTUBE_STUDIO_ACCESS_CHANGED:"A munkamenet vagy a csatornakapcsolat megváltozott.",YOUTUBE_STUDIO_WRITE_UNCONFIRMED:"A YouTube nem igazolta a módosítás eredményét. Ne küldd újra automatikusan; először frissíts és ellenőrizd az adatot.",YOUTUBE_STUDIO_SCHEDULE_CONFLICT:"Az időzítéshez privát videó szükséges; egy meglévő időzítést előbb külön kezelj.",YOUTUBE_STUDIO_RATE_LIMITED:"A YouTube API átmenetileg korlátozza a kéréseket.",YOUTUBE_STUDIO_PROVIDER_FORBIDDEN:"A YouTube ezt a műveletet nem engedélyezte.",YOUTUBE_STUDIO_INVALID_CURRENT_RESOURCE:"A YouTube nem adta vissza az összes szükséges mezőt. Az adatok megőrzése érdekében nem mentettünk."};
  let channel=null,canEdit=false,canAnalytics=false,canUpgradeAnalytics=false,busy=false,tab="channel";
  const panel=(title)=>{const node=el("section",undefined,"panel");node.append(el("h2",title));workspace.append(node);return node};
  const message=(txt,error=false)=>{notice.textContent=txt;notice.dataset.error=String(error);const feedback=workspace.querySelector("dialog.youtube-authoring-dialog[open] .youtube-dialog-feedback");if(feedback){feedback.textContent=txt;feedback.dataset.kind=error?"error":"info";}};
  let dialogSequence=0;
  function authoringDialog(parent,title,build,{label="+ "+title}={}){
    const trigger=button(label,()=>{
      if(busy||!canEdit||!trigger.isConnected)return;
      if(workspace.querySelector("dialog.youtube-authoring-dialog[open]"))return;
      const dialog=el("dialog",undefined,"admin-action-dialog youtube-authoring-dialog");
      const heading=el("h2",title),header=el("div",undefined,"youtube-dialog-heading"),content=el("div",undefined,"youtube-dialog-content"),feedback=el("p",undefined,"youtube-dialog-feedback");
      heading.id="youtube-dialog-title-"+(++dialogSequence);dialog.setAttribute("aria-labelledby",heading.id);
      feedback.setAttribute("role","status");feedback.setAttribute("aria-live","polite");
      const close=()=>{if(!busy&&dialog.open)dialog.close();};
      header.append(heading,button("Bezárás",close));
      const actions=el("div",undefined,"admin-dialog-actions");actions.append(button("Mégse",close));
      dialog.append(header,content,feedback,actions);build(content);parent.append(dialog);
      dialog.addEventListener("cancel",event=>{event.preventDefault();close();});
      dialog.addEventListener("close",()=>{dialog.remove();if(trigger.isConnected&&!trigger.disabled)trigger.focus();});
      dialog.showModal();content.querySelector("input:not(:disabled),select:not(:disabled),textarea:not(:disabled)")?.focus();
    },"primary");
    trigger.disabled=!canEdit;trigger.setAttribute("aria-haspopup","dialog");trigger.dataset.adminDialogTrigger="";parent.append(trigger);
    return trigger;
  }
  const fail=cause=>message(errors[cause?.message]||"A művelet nem sikerült. Ellenőrizd a kapcsolatot és a megadott adatokat ("+String(cause?.message||"UNKNOWN").slice(0,100)+").",true);
  function lock(value){
    busy=value;
    $("refresh").disabled=value;tabs.querySelectorAll("button").forEach(b=>b.disabled=value);
    workspace.querySelectorAll("button").forEach(b=>{
      if(value){b.dataset.priorDisabled=String(b.disabled);b.disabled=true;}
      else if("priorDisabled" in b.dataset){b.disabled=b.dataset.priorDisabled==="true";delete b.dataset.priorDisabled;}
    });
  }
  async function run(fn){
    if(busy)return;lock(true);
    try{await fn()}catch(cause){fail(cause)}finally{lock(false)}
  }
  async function api(params,body){
    const query=params?new URLSearchParams(params):null;
    const response=await fetch(endpoint+(query?"?"+query:""),{method:body?"POST":"GET",credentials:"same-origin",cache:"no-store",...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
    let result;try{result=await response.json()}catch{throw Error("HTTP_"+response.status)}
    if(!response.ok||result?.ok!==true)throw Error(result?.error?.code||"HTTP_"+response.status);
    return result.data;
  }
  async function readChannel(){
    const data=await api({kind:"channel"});
    if(!data?.channel?.id)throw Error("YOUTUBE_STUDIO_CONNECTION_NOT_FOUND");
    channel=data.channel;canEdit=data.canEdit===true;canAnalytics=data.canAnalytics===true;canUpgradeAnalytics=data.canUpgradeAnalytics===true;
    $("channel-summary").textContent=channel.snippet?.title||"YouTube-csatorna";
    const stat=channel.statistics||{};
    $("channel-summary").textContent+=" · "+(stat.videoCount??"–")+" videó · "+(stat.viewCount??"–")+" megtekintés";
    const publicLink=$("public-channel");
    publicLink.hidden=!/^UC[A-Za-z0-9_-]{22}$/.test(channel.id);
    if(!publicLink.hidden)publicLink.href="https://www.youtube.com/channel/"+channel.id;
    else publicLink.removeAttribute("href");
    $("permission").textContent=canEdit?"Olvasás és szerkesztés engedélyezve":"Csak olvasás: a szerkesztés még nincs engedélyezve.";
  }
  const different=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);
  const field=(name,label,options={})=>({name,label,...options});
  const visibility=field("privacyStatus","Láthatóság",{choices:[["private","Privát"],["unlisted","Nem nyilvános"],["public","Nyilvános"]]});
  const metadataFields=[field("title","Videócím",{required:true,max:100}),field("description","Leírás",{multiline:true,max:5000}),field("tags","Címkék, soronként egy",{multiline:true,tags:true}),field("categoryId","Kategóriaazonosító"),field("defaultLanguage","Alapértelmezett nyelv"),field("defaultAudioLanguage","Hang nyelve")];
  const brandFields=[field("description","Csatornaleírás",{multiline:true,max:1000}),field("keywords","Csatorna kulcsszavai",{max:500}),field("country","Országkód (pl. HU)",{max:2}),field("defaultLanguage","Alapértelmezett nyelv"),field("unsubscribedTrailer","Csatornaelőzetes videóazonosítója",{max:11})];
  const statusFields=[visibility,field("embeddable","Beágyazás engedélyezése",{bool:true}),field("publicStatsViewable","Nyilvános részletes statisztika",{bool:true}),field("license","Licenc",{choices:[["youtube","YouTube"],["creativeCommon","Creative Commons"]]}),field("selfDeclaredMadeForKids","Gyermekeknek készült",{bool:true,onlyPresent:true}),field("containsSyntheticMedia","Mesterségesen módosított vagy generált tartalom",{bool:true,onlyPresent:true}),field("publishAt","Közzététel időzítése (UTC ISO, pl. 2027-01-10T18:00:00Z)",{schedule:true})];
  const playlistFields=[field("title","Lista címe",{required:true,max:150}),field("description","Leírás",{multiline:true,max:5000}),field("defaultLanguage","Nyelv"),visibility];
  function form(parent,title,fields,initial,submit,{create=false}={}){
    const node=el("form");const fs=el("fieldset");fs.append(el("legend",title));const controls=[];
    for(const f of fields){
      if(f.onlyPresent&&typeof initial[f.name]!=="boolean")continue;
      if(f.bool&&typeof initial[f.name]!=="boolean")continue;
      if(f.choices&&initial[f.name]!==undefined&&!f.choices.some(([key])=>key===initial[f.name]))continue;
      const label=el("label",f.label,f.bool?"check":undefined);
      let input;
      if(f.choices){input=el("select");for(const [key,value] of f.choices){const op=el("option",value);op.value=key;input.append(op)}}
      else{input=el(f.multiline?"textarea":"input");if(!f.multiline)input.type=f.bool?"checkbox":"text";}
      if(f.bool)input.checked=initial[f.name]===true;
      else input.value=f.tags?(Array.isArray(initial[f.name])?initial[f.name].join("\n"):""):String(initial[f.name]??(f.choices?f.choices[0][0]:""));
      if(f.max)input.maxLength=f.max;if(f.required)input.required=true;
      input.disabled=!canEdit;label.append(input);fs.append(label);
      const get=()=>f.bool?input.checked:f.tags?input.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean):f.schedule?(input.value.trim()||null):input.value;
      controls.push({f,get,original:get()});
    }
    const save=el("button",create?"Létrehozás":"Módosítások mentése","primary");save.type="submit";save.disabled=!canEdit;
    node.append(fs,save);parent.append(node);
    node.addEventListener("submit",event=>{
      event.preventDefault();if(!canEdit||busy)return;
      const patch={};
      for(const {f,get,original} of controls){const value=get();if(create?(f.required||f.name==="privacyStatus"||value!==""&&value!==null):different(value,original))patch[f.name]=value;}
      if(!Object.keys(patch).length){message("Nincs mentendő változás.");return}
      if(Object.hasOwn(patch,"publishAt")&&patch.publishAt!==null){
        if((patch.privacyStatus??initial.privacyStatus)!=="private"){message("Időzítéshez előbb válaszd a Privát láthatóságot.",true);return;}
        patch.privacyStatus="private";
      }
      if(!window.confirm("Megerősíted a(z) "+title+" módosítását a(z) "+(channel?.snippet?.title||"kapcsolt csatorna")+" fiókon?"))return;
      run(async()=>{await submit(patch);message("A YouTube visszaigazolta a műveletet. Frissített állapot betöltése…");workspace.replaceChildren();try{await readChannel();await openTab(tab);message("Mentés sikeres.")}catch{message("A YouTube visszaigazolta a mentést, de a frissített állapotot nem tudtuk betölteni. Frissítsd az oldalt.",true)}});
    });
  }
  function mutation(kind,resource,patch,extra={}){
    if(!channel?.id||!canEdit)throw Error("YOUTUBE_STUDIO_WRITE_SCOPE_REQUIRED");
    return api(null,{kind,confirmed:true,expectedChannelId:channel.id,...(resource?{expectedEtag:resource.etag}:{}),...(patch?{patch}:{}),...extra});
  }
  function row(parent,title,sub,action){
    const item=el("article",undefined,"row"),details=el("div");details.append(el("h3",title),el("p",sub));item.append(details);if(action)item.append(action);parent.append(item);return item;
  }
  function imageForm(parent,title,kind,resource,videoId){
    const form=el("form"),label=el("label",title),input=el("input"),note=el("p",kind==="watermark"?"Négyzetes PNG vagy JPEG, 150–1920 képpont, legfeljebb 1 MiB.":kind==="banner"?"JPEG vagy PNG, legalább 2048 × 1152, 16:9, legfeljebb 6 MiB.":"JPEG vagy PNG, legfeljebb 2 MiB. A csatorna és a videó YouTube-jogosultságait a szolgáltató ellenőrzi.","muted");
    const save=el("button",kind==="watermark"?"Vízjel feltöltése":kind==="banner"?"Borítókép feltöltése":"Bélyegkép feltöltése","primary");
    input.type="file";input.accept="image/png,image/jpeg";input.required=true;input.disabled=!canEdit;save.type="submit";save.disabled=!canEdit;label.append(input);form.append(label,note);
    const mode=el("select"),offset=el("input");
    if(kind==="watermark"){
      const ml=el("label","Megjelenési idő"),ol=el("label","Kezdés másodpercben");
      for(const [key,name] of [["full","Teljes videó"],["end","Utolsó 15 másodperc"],["start","Egyéni kezdés"]]){const op=el("option",name);op.value=key;mode.append(op)}
      mode.disabled=!canEdit;offset.type="number";offset.min="0";offset.max="86400";offset.step="1";offset.value="5";
      const sync=()=>{ol.hidden=mode.value!=="start";offset.disabled=!canEdit||ol.hidden;offset.required=!ol.hidden};mode.addEventListener("change",sync);ml.append(mode);ol.append(offset);form.append(ml,ol);sync();
    }
    form.append(save);parent.append(form);
    form.addEventListener("submit",event=>{
      event.preventDefault();if(!canEdit||busy||!channel?.id||!resource?.etag)return;
      const file=input.files?.[0],max=(kind==="banner"?6:kind==="watermark"?1:2)*1024*1024;
      if(!file||!["image/png","image/jpeg"].includes(file.type)||file.size>max){message("Nem támogatott képformátum vagy túl nagy fájl.",true);return}
      if(!window.confirm("Megerősíted a(z) "+title+" cseréjét a kiválasztott saját csatornán?"))return;
      run(async()=>{
        const response=await fetch(endpoint,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":file.type,"X-Youtube-Action":kind,"X-Youtube-Channel":channel.id,"X-Youtube-Etag":resource.etag,"X-Youtube-Confirmed":"true",...(videoId?{"X-Youtube-Video":videoId}:{}),...(kind==="watermark"?{"X-Youtube-Watermark-Mode":mode.value,...(mode.value==="start"?{"X-Youtube-Watermark-Offset":offset.value}:{})}:{})},body:file});
        let data;try{data=await response.json()}catch{throw Error("YOUTUBE_STUDIO_WRITE_UNCONFIRMED")}
        if(!response.ok||data?.ok!==true||data?.data?.accepted!==true)throw Error(data?.error?.code||"YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
        workspace.replaceChildren();
        try{await readChannel();if(videoId)await editVideo(videoId);else await openTab(tab);message("A YouTube visszaigazolta a képfeltöltést. A megjelenés frissülése késhet.")}
        catch{message("A képfeltöltés visszaigazolt, de a frissített állapot nem tölthető be. Ellenőrizd a YouTube Studio felületén.",true)}
      });
    });
  }
  function actionDelete(parent,label,confirmText,fn){
    const b=button(label,()=>{if(!canEdit||busy||!window.confirm(confirmText))return;run(fn)},"danger");b.disabled=!canEdit;parent.append(b);
  }

  function localizationPanel(kind,resource,extra,refresh){
    const p=panel("Nyelvi változatok");
    const defaultLang=kind==="channel"?resource.brandingSettings?.channel?.defaultLanguage??resource.snippet?.defaultLanguage:resource.snippet?.defaultLanguage;
    p.append(el("p","Alapnyelv: "+(defaultLang||"nincs beállítva")+". Az itt megadott fordítások nem írják át az eredeti címet és leírást.","muted"));
    const existing=resource.localizations||{},f=el("form"),lang=el("input"),title=el("input"),desc=el("textarea"),save=el("button","Nyelvi változat mentése","primary");
    const l=el("label","Nyelvkód (pl. en, de, uk)"),tl=el("label","Fordított cím"),dl=el("label","Fordított leírás");
    lang.required=true;lang.pattern="[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,3}";title.required=true;title.maxLength=kind==="playlist"?150:100;desc.maxLength=kind==="channel"?1000:5000;
    for(const node of [lang,title,desc,save])node.disabled=!canEdit||!defaultLang;
    l.append(lang);tl.append(title);dl.append(desc);save.type="submit";f.append(l,tl,dl,save);
    for(const [code,value] of Object.entries(existing)){
      const entry=el("section");p.append(entry);row(entry,code,value.title||"",button("Szerkesztés",()=>{lang.value=code;title.value=value.title||"";desc.value=value.description||""}));
      if(defaultLang)actionDelete(entry,"Fordítás törlése","Csak a(z) "+code+" fordítást törlöd?",async()=>{await mutation(kind+"-localization",resource,{language:code,translation:null},extra);await refresh();message("Fordítás eltávolítva.")});
    }
    p.append(f);
    f.addEventListener("submit",event=>{event.preventDefault();if(!canEdit||busy||!defaultLang||!window.confirm("Mented a kiválasztott nyelv címét és leírását?"))return;run(async()=>{await mutation(kind+"-localization",resource,{language:lang.value.trim(),translation:{title:title.value.trim(),description:desc.value}},extra);await refresh();message("Fordítás mentve.")})});
  }
  function renderChannel(){
    const p=panel("Csatorna alapadatai");
    p.append(el("p","A csatornanevet, profillogót és @azonosítót a hivatalos YouTube Studio felületén lehet módosítani.","muted"));
    const brand=channel.brandingSettings?.channel;
    if(brand){p.append(el("p",brand.description||"Nincs csatornaleírás.","muted"));authoringDialog(p,"Csatorna arculati adatai",content=>form(content,"Csatorna arculati adatai",brandFields,brand,patch=>mutation("channel",channel,patch)),{label:"Arculati adatok szerkesztése"});}
    else p.append(el("p","A csatorna arculati beállításai nem elérhetők."));
    const banner=panel("Csatornaborítókép");imageForm(banner,"Csatornaborítókép","banner",channel);
    const watermark=panel("Videós vízjel");watermark.append(el("p","A meglévő vízjel képe nem kérdezhető le ezen az API-n. Feltöltés előtt ellenőrizd a YouTube Studio felületén.","muted"));
    imageForm(watermark,"Videós vízjel","watermark",channel);
    actionDelete(watermark,"Vízjel eltávolítása","Eltávolítod a csatorna jelenlegi vízjelét minden érintett videóról?",async()=>{await mutation("watermark-unset",channel,null);await readChannel();await openTab("channel");message("Vízjel eltávolítva.")});
    localizationPanel("channel",channel,{},async()=>{await readChannel();await openTab("channel")});
  }

  async function mediaMutation(kind,resource,file,headers){
    if(!canEdit||!channel?.id||!resource?.etag)throw Error("YOUTUBE_STUDIO_WRITE_SCOPE_REQUIRED");
    const response=await fetch(endpoint,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":kind.startsWith("caption-")?"text/plain":file.type,"X-Youtube-Action":kind,"X-Youtube-Channel":channel.id,"X-Youtube-Etag":resource.etag,"X-Youtube-Confirmed":"true",...headers},body:file});
    let data;try{data=await response.json()}catch{throw Error("YOUTUBE_STUDIO_WRITE_UNCONFIRMED")}
    if(!response.ok||data?.ok!==true||data?.data?.accepted!==true)throw Error(data?.error?.code||"YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
    return data.data;
  }
  function playlistImagePanel(playlist){
    const p=panel("Lejátszási lista borítóképe"),content=el("section");p.append(el("p","Saját négyzetes PNG vagy JPEG, legfeljebb 2 MiB. A jelenlegi borító ellenőrzése után cserélhető.","muted"),content);
    p.append(button("Borító beállításainak betöltése",()=>run(async()=>{
      const data=await api({kind:"playlist-images",id:playlist.id});content.replaceChildren();
      if(data.items.length>1){content.append(el("p","Több borító érkezett. Az egyértelmű cél érdekében használd a YouTube Studio felületét."));return}
      const existing=data.items[0];
      if(existing)row(content,"Egyéni borító",(existing.snippet?.width??"–")+" × "+(existing.snippet?.height??"–"));else content.append(el("p","Nincs saját borító."));
      const f=el("form"),input=el("input"),label=el("label","Új borítókép"),save=el("button",existing?"Borító cseréje":"Borító hozzáadása","primary");
      input.type="file";input.accept="image/png,image/jpeg";input.required=true;input.disabled=!canEdit;save.type="submit";save.disabled=!canEdit;label.append(input);f.append(label,save);content.append(f);
      f.addEventListener("submit",event=>{event.preventDefault();const file=input.files?.[0];if(!canEdit||busy||!file)return;if(file.size>2*1024*1024||!["image/png","image/jpeg"].includes(file.type)){message("A kép mérete vagy formátuma nem megfelelő.",true);return}if(!window.confirm("Mented a kiválasztott lista új borítóképét?"))return;run(async()=>{await mediaMutation("playlist-image",playlist,file,{"X-Youtube-Playlist":playlist.id,...(existing?{"X-Youtube-Item":existing.id}:{})});await editPlaylist(playlist.id);message("Borítókép mentve.")})});
      if(existing)actionDelete(content,"Saját borító eltávolítása","Eltávolítod a lista saját borítóképét?",async()=>{await mutation("playlist-image-delete",playlist,null,{playlistId:playlist.id,itemId:existing.id});await editPlaylist(playlist.id);message("Borítókép eltávolítva.")});
    })));
  }
  function captionPanel(video){
    const p=panel("Feliratok"),content=el("section");p.append(el("p","Időzített UTF-8 SRT vagy VTT, legfeljebb 2 MiB. Új felirat alapértelmezésben piszkozat. Automatikus feliratok csak megtekinthetők, ha elérhetők.","muted"),content);
    const refresh=async()=>{const {items}=await api({kind:"captions",id:video.id});content.replaceChildren();
      for(const track of items){
        const s=track.snippet||{},entry=el("section");content.append(entry);row(entry,(s.language||"–")+" · "+(s.name||"Felirat"),(s.status||"–")+" · "+(s.isDraft?"Piszkozat":"Közzétett")+" · "+(s.trackKind||"–"));
        for(const format of ["srt","vtt"])entry.append(button(format.toUpperCase()+" letöltése",()=>run(async()=>{
          const data=await api({kind:"caption-download",id:track.id,videoId:video.id,format});
          if(typeof data.text!=="string"||data.format!==format)throw Error("YOUTUBE_STUDIO_READ_UNAVAILABLE");
          const url=URL.createObjectURL(new Blob([data.text],{type:"text/plain;charset=utf-8"})),a=el("a");a.href=url;a.download=video.id+"."+format;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
        })));
        if(track.etag&&s.trackKind==="standard"){
          const replaceForm=el("form"),input=el("input"),label=el("label","Feliratfájl cseréje"),save=el("button","Felirat cseréje","primary");input.type="file";input.accept=".srt,.vtt";input.required=true;input.disabled=!canEdit;save.type="submit";save.disabled=!canEdit;label.append(input);replaceForm.append(label,save);entry.append(replaceForm);
          replaceForm.addEventListener("submit",event=>{event.preventDefault();const file=input.files?.[0];if(!file||!canEdit||busy)return;if(file.size>2*1024*1024){message("A felirat túl nagy.",true);return}if(!window.confirm("Lecseréled ezt a feliratfájlt?"))return;run(async()=>{await mediaMutation("caption-replace",track,file,{"X-Youtube-Video":video.id,"X-Youtube-Item":track.id});await refresh();message("Feliratcsere visszaigazolva.")})});
          const draft=button(s.isDraft?"Felirat közzététele":"Visszavonás piszkozatba",()=>{if(!canEdit||busy||!window.confirm("Módosítod a felirat közzétételi állapotát?"))return;run(async()=>{await mutation("caption-status",track,{isDraft:!s.isDraft},{videoId:video.id,itemId:track.id});await refresh();message("Felirat állapota frissítve.")})});draft.disabled=!canEdit;entry.append(draft);
          actionDelete(entry,"Felirat törlése","Végleg törlöd ezt a feliratsávot?",async()=>{await mutation("caption-delete",track,null,{videoId:video.id,itemId:track.id});await refresh();message("Felirat törölve.")});
        }
      }
      if(!items.length)content.append(el("p","Nincs elérhető felirat."));
      const f=el("form"),language=el("input"),name=el("input"),file=el("input"),draft=el("input"),submit=el("button","Új felirat feltöltése","primary");
      language.required=true;language.pattern="[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,3}";language.value=video.snippet?.defaultLanguage||"hu";name.maxLength=150;file.type="file";file.accept=".srt,.vtt";file.required=true;draft.type="checkbox";draft.checked=true;
      for(const [label,node] of [["Nyelvkód",language],["Felirat neve",name],["Időzített feliratfájl",file],["Piszkozat",draft]]){const l=el("label",label,node===draft?"check":undefined);node.disabled=!canEdit;l.append(node);f.append(l)}submit.type="submit";submit.disabled=!canEdit;f.append(submit);content.append(f);
      f.addEventListener("submit",event=>{event.preventDefault();const selected=file.files?.[0];if(!canEdit||busy||!selected)return;if(selected.size>2*1024*1024){message("A felirat túl nagy.",true);return}if(!window.confirm("Feltöltöd ezt a feliratot a kiválasztott videóhoz?"))return;run(async()=>{await mediaMutation("caption-create",video,selected,{"X-Youtube-Video":video.id,"X-Youtube-Caption-Language":language.value.trim(),"X-Youtube-Caption-Name":encodeURIComponent(name.value),"X-Youtube-Caption-Draft":String(draft.checked)});await refresh();message("Felirat feltöltve; a feldolgozás késhet.")})});
    };
    p.append(button("Feliratok betöltése",()=>run(refresh)));
  }
  async function editVideo(id){
    const {video}=await api({kind:"video",id});workspace.replaceChildren();
    const p=panel(video.snippet?.title||"Videó");
    p.append(button("← Videók",()=>run(()=>openTab("videos"))));
    if(video.snippet){
      const edit=content=>form(content,"Videó adatai",metadataFields,video.snippet,patch=>mutation("video",video,patch,{videoId:id}));
      if(canEdit){p.append(el("p",video.snippet.description||"Nincs videóleírás.","muted"));authoringDialog(p,"Videó adatai",edit,{label:"Videó adatainak szerkesztése"});}
      else edit(p);
    }
    localizationPanel("video",video,{videoId:id},()=>editVideo(id));
    const thumb=panel("Videó bélyegképe");if(canEdit)authoringDialog(thumb,"Videó bélyegképe",content=>imageForm(content,"Videó bélyegképe","thumbnail",video,id),{label:"Bélyegkép cseréje"});else imageForm(thumb,"Videó bélyegképe","thumbnail",video,id);
    captionPanel(video);
    const status=panel("Közzététel és besorolás");
    if(video.status){
      const edit=content=>form(content,"Videó közzétételi beállításai",statusFields,video.status,patch=>mutation("video-status",video,patch,{videoId:id}));
      if(canEdit){status.append(el("p","Láthatóság: "+(video.status.privacyStatus||"–")+(video.status.publishAt?" · Időzítés: "+video.status.publishAt:""),"muted"));authoringDialog(status,"Videó közzétételi beállításai",edit,{label:"Közzététel szerkesztése"});}
      else edit(status);
    }
  }

  function buildBulkVideoPatch(v,changes){
    const patch={},s=v.snippet;
    if(changes.prefix||changes.suffix)patch.title=changes.prefix+s.title+changes.suffix;
    if(changes.append)patch.description=(s.description||"")+(s.description?"\n\n":"")+changes.append;
    if(changes.tags.length)patch.tags=[...new Set([...(s.tags||[]),...changes.tags])];
    if(patch.title&&(Array.from(patch.title).length>100||/[<>]/.test(patch.title))||patch.description&&(new TextEncoder().encode(patch.description).length>5000||/[<>]/.test(patch.description))||patch.tags&&(patch.tags.length>100||patch.tags.some(t=>/[<>]/.test(t))||patch.tags.map(t=>t.includes(" ")?'"'+t+'"':t).join(",").length>500))throw Error("YOUTUBE_STUDIO_BULK_LIMIT");
    for(const key of Object.keys(patch))if(JSON.stringify(patch[key])===JSON.stringify(s[key]))delete patch[key];
    return patch;
  }
  function bulkVideoPanel(videos){
    const p=panel("Tömeges videószerkesztés");
    p.append(el("p","Oldalanként legfeljebb 10 kijelölt saját videó. A változásokat előnézetben ellenőrizd. Egy hibánál a hátralévő mentések megállnak; nem történik automatikus ismétlés.","muted"));
    const form=el("form"),prefix=el("input"),suffix=el("input"),append=el("textarea"),tags=el("textarea"),selects=[],preview=el("section"),previewButton=button("Változások előnézete",()=>{if(!busy)run(prepare)}),save=el("button","Jóváhagyott változások mentése","primary");
    let prepared=null;
    for(const [name,node] of [["Cím elé illesztés",prefix],["Cím végére illesztés",suffix],["Leírás végére illesztés",append],["További címkék (soronként)",tags]]){const l=el("label",name);node.disabled=!canEdit;l.append(node);form.append(l)}
    prefix.maxLength=100;suffix.maxLength=100;append.maxLength=5000;tags.maxLength=500;
    for(const v of videos){if(!v.etag||!v.snippet?.title)continue;const l=el("label",v.snippet.title,"check"),cb=el("input");cb.type="checkbox";cb.disabled=!canEdit;l.append(cb);form.append(l);selects.push({v,cb})}
    save.type="submit";save.disabled=true;previewButton.disabled=!canEdit;
    function invalidate(){prepared=null;save.disabled=true;preview.replaceChildren();}
    form.addEventListener("input",invalidate);form.addEventListener("change",invalidate);
    async function prepare(){
      invalidate();if(!canEdit)return;
      const selected=selects.filter(x=>x.cb.checked).map(x=>x.v),addTags=tags.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),patches=[];
      if(!selected.length||selected.length>10){message("Jelölj ki 1–10 videót.",true);return}
      if(!prefix.value&&!suffix.value&&!append.value&&!addTags.length){message("Adj meg legalább egy módosítást.",true);return}
      const inputs=[prefix,suffix,append,tags,...selects.map(x=>x.cb)];
      for(const node of inputs)node.disabled=true;
      try{
        for(const candidate of selected){
          const {video:v}=await api({kind:"video",id:candidate.id});
          if(v.id!==candidate.id||!v.etag||!v.snippet?.title)throw Error("YOUTUBE_STUDIO_INVALID_CURRENT_RESOURCE");
          const patch=buildBulkVideoPatch(v,{prefix:prefix.value,suffix:suffix.value,append:append.value,tags:addTags});
          if(!Object.keys(patch).length)continue;
          patches.push({v,patch});
        }
        if(!patches.length){message("Nincs tényleges módosítás.");return}
        for(const {v,patch} of patches){const entry=el("section");entry.append(el("h3",v.snippet.title));for(const [key,value] of Object.entries(patch))entry.append(el("p",({title:"Új cím: ",description:"Új leírás: ",tags:"Új címkék: "})[key]+(Array.isArray(value)?value.join(", "):value)));preview.append(entry)}
        prepared=patches;save.disabled=false;if("priorDisabled" in save.dataset)save.dataset.priorDisabled="false";message("Előnézet kész: "+patches.length+" videó.");
      }finally{for(const node of inputs)node.disabled=!canEdit}
    }
    form.append(previewButton,preview,save);p.append(form);
    form.addEventListener("submit",event=>{
      event.preventDefault();if(!canEdit||busy||!prepared||!window.confirm("Mented az előnézetben szereplő "+prepared.length+" videó pontos módosításait?"))return;
      const jobs=prepared;prepared=null;run(async()=>{
        for(const node of [prefix,suffix,append,tags,...selects.map(x=>x.cb)])node.disabled=true;
        preview.replaceChildren();let succeeded=0,stopped=false;
        for(const {v,patch} of jobs){
          if(stopped){preview.append(el("p","Nem indított: "+v.snippet.title));continue}
          try{await mutation("video",v,patch,{videoId:v.id});succeeded++;preview.append(el("p","Mentve: "+v.snippet.title))}
          catch(cause){stopped=true;preview.append(el("p","Megállt: "+v.snippet.title+" ("+String(cause?.message||"UNKNOWN").slice(0,100)+")"))}
        }
        for(const x of selects)x.cb.disabled=true;
        for(const node of [prefix,suffix,append,tags,previewButton,save]){node.disabled=true;if("priorDisabled" in node.dataset)node.dataset.priorDisabled="true"}
        message(succeeded+"/"+jobs.length+" videó visszaigazolt. "+(stopped?"Hiba miatt leállt. Frissíts, és ellenőrizd a YouTube-on.":"Frissítsd a listát újabb módosítás előtt."),stopped);
      });
    });
  }
  async function renderVideos(cursor){
    const data=await api({kind:"videos",...(cursor?{cursor}:{})});
    const p=panel("Saját videók");if(!data.items.length)p.append(el("p","Nincs megjeleníthető videó."));
    if(data.items.length){
      const filters=el("div",undefined,"youtube-video-filters"),search=el("input"),searchLabel=el("label","Cím keresése ezen az oldalon"),privacy=el("select"),privacyLabel=el("label","Láthatóság"),result=el("p",undefined,"muted"),list=el("div",undefined,"youtube-video-list");
      search.type="search";search.placeholder="Videócím…";searchLabel.append(search);
      for(const [key,name] of [["","Összes"],["private","Privát"],["unlisted","Nem nyilvános"],["public","Nyilvános"]]){const op=el("option",name);op.value=key;privacy.append(op);}
      privacy.id="youtube-video-privacy-filter";privacyLabel.htmlFor=privacy.id;privacy.setAttribute("aria-label","Láthatóság");privacyLabel.append(privacy);result.setAttribute("role","status");result.setAttribute("aria-live","polite");filters.append(searchLabel,privacyLabel);p.append(filters,result,list);
      const normalize=value=>String(value??"").normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("hu-HU");
      const entries=data.items.map(v=>({v,node:row(list,v.snippet?.title||v.id,(v.status?.privacyStatus||"–")+" · "+(v.statistics?.viewCount??"–")+" megtekintés",button("Részletek",()=>run(()=>editVideo(v.id))))}));
      function filter(){const query=normalize(search.value.trim());let count=0;for(const {v,node} of entries){node.hidden=!(normalize(v.snippet?.title||v.id).includes(query)&&(!privacy.value||v.status?.privacyStatus===privacy.value));if(!node.hidden)count++;}result.textContent=count+" / "+entries.length+" videó ezen az oldalon"+(count?"":" · Nincs találat");}
      search.addEventListener("input",filter);privacy.addEventListener("change",filter);filter();
    }
    if(data.items.length)bulkVideoPanel(data.items);
    if(data.nextPageToken)p.append(button("Következő oldal",()=>run(async()=>{workspace.replaceChildren();await renderVideos(data.nextPageToken)})));
  }
  async function renderPlaylistItems(id,cursor){
    const data=await api({kind:"playlist-items",id,...(cursor?{cursor}:{})});
    const p=panel("Lista videói");
    for(const item of data.items){
      const entry=el("section");p.append(entry);row(entry,item.snippet?.title||item.contentDetails?.videoId||item.id,"Sorrend: "+(Number.isInteger(item.snippet?.position)?item.snippet.position+1:"–"));
      if(item.etag&&Number.isInteger(item.snippet?.position)){
        const f=el("form"),label=el("label","Új hely (1-től)"),input=el("input"),save=el("button","Áthelyezés","primary");
        input.type="number";input.min="1";input.max="5001";input.required=true;input.value=String(item.snippet.position+1);input.disabled=!canEdit;save.type="submit";save.disabled=!canEdit;label.append(input);f.append(label,save);entry.append(f);
        f.addEventListener("submit",event=>{event.preventDefault();if(!canEdit||busy||!window.confirm("Áthelyezed ezt a videót a listán belül?"))return;run(async()=>{await mutation("playlist-item-move",item,{position:Number(input.value)-1},{playlistId:id,itemId:item.id});await editPlaylist(id);message("Sorrend frissítve.")})});
        actionDelete(entry,"Eltávolítás a listából","Eltávolítod a videót ebből a listából? A YouTube-videó megmarad.",async()=>{await mutation("playlist-item-remove",item,null,{playlistId:id,itemId:item.id});await editPlaylist(id);message("A listaelem eltávolítva.")});
      }
    }
    if(data.nextPageToken)p.append(button("További videók",()=>run(()=>renderPlaylistItems(id,data.nextPageToken))));
  }
  async function editPlaylist(id){
    const {playlist}=await api({kind:"playlist",id});workspace.replaceChildren();
    const p=panel(playlist.snippet?.title||"Lejátszási lista");
    p.append(button("← Listák",()=>run(()=>openTab("playlists"))));
    form(p,"Lejátszási lista adatai",playlistFields,{...playlist.snippet,privacyStatus:playlist.status?.privacyStatus},patch=>mutation("playlist",playlist,patch,{playlistId:id}));
    localizationPanel("playlist",playlist,{playlistId:id},()=>editPlaylist(id));
    playlistImagePanel(playlist);
    const add=panel("Saját videó hozzáadása");const f=el("form"),label=el("label","Videóazonosító"),input=el("input"),submit=el("button","Hozzáadás","primary");
    input.required=true;input.pattern="[A-Za-z0-9_-]{11}";input.maxLength=11;input.disabled=!canEdit;submit.type="submit";submit.disabled=!canEdit;label.append(input);f.append(label,submit);add.append(f);
    f.addEventListener("submit",event=>{event.preventDefault();if(busy||!canEdit||!window.confirm("Hozzáadod ezt a saját videót a kiválasztott listához?"))return;run(async()=>{await mutation("playlist-add-video",playlist,null,{playlistId:id,videoId:input.value});await editPlaylist(id);message("Videó hozzáadva.")})});
    await renderPlaylistItems(id);
  }
  async function renderPlaylists(cursor){
    const data=await api({kind:"playlists",...(cursor?{cursor}:{})});
    const p=panel("Saját lejátszási listák");
    if(!data.items.length)p.append(el("p","Nincs lejátszási lista."));
    for(const list of data.items)row(p,list.snippet?.title||list.id,(list.status?.privacyStatus||"–")+" · "+(list.contentDetails?.itemCount??"–")+" videó",button("Részletek",()=>run(()=>editPlaylist(list.id))));
    if(data.nextPageToken)p.append(button("Következő oldal",()=>run(async()=>{workspace.replaceChildren();await renderPlaylists(data.nextPageToken)})));
    authoringDialog(p,"Új lejátszási lista",content=>form(content,"Új lista",playlistFields,{privacyStatus:"private"},patch=>mutation("playlist-create",null,patch),{create:true}));
  }
  const sectionTypes=[["recentUploads","Legújabb videók"],["popularUploads","Népszerű videók"],["singlePlaylist","Egy lejátszási lista"],["multiplePlaylists","Több lejátszási lista"]];
  function sectionForm(parent,section){
    const f=el("form"),typeLabel=el("label","Szekció típusa"),type=el("select"),titleLabel=el("label","Cím (több lista esetén)"),title=el("input"),positionLabel=el("label","Hely (1-től)"),position=el("input"),listLabel=el("label","Saját nyilvános listák azonosítói, soronként egy"),lists=el("textarea"),save=el("button",section?"Szekció mentése":"Szekció létrehozása","primary");
    for(const [key,name] of sectionTypes){const op=el("option",name);op.value=key;type.append(op)}
    type.value=section?.snippet?.type||"recentUploads";title.value=section?.snippet?.title||"";title.maxLength=100;position.type="number";position.min="1";position.max="13";position.required=true;position.value=String((section?.snippet?.position??0)+1);lists.value=(section?.contentDetails?.playlists||[]).join("\n");
    type.disabled=!canEdit||!!section;position.disabled=!canEdit;save.disabled=!canEdit;save.type="submit";
    const visibility=()=>{const multi=type.value==="multiplePlaylists",uses=multi||type.value==="singlePlaylist";titleLabel.hidden=!multi;listLabel.hidden=!uses;title.required=multi;lists.required=uses;title.disabled=!canEdit||!multi;lists.disabled=!canEdit||!uses;};type.addEventListener("change",visibility);
    const pickWrap=el("div"),pickLabel=el("label","Lejátszási lista kiválasztása"),pick=el("select"),add=button("Kiválasztott lista hozzáadása",()=>{
      const id=pick.value;if(!id||!canEdit)return;
      const selected=lists.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
      lists.value=(type.value==="singlePlaylist"?[id]:[...new Set([...selected,id])]).join("\n");
    }),load=button("Saját nyilvános listák betöltése",()=>run(async()=>{
      const result=await api({kind:"playlists",...(load.dataset.cursor?{cursor:load.dataset.cursor}:{})});
      for(const p of result.items){if(p.status?.privacyStatus!=="public"||[...pick.options].some(o=>o.value===p.id))continue;const op=el("option",p.snippet?.title||p.id);op.value=p.id;pick.append(op)}
      load.dataset.cursor=result.nextPageToken||"";load.textContent=result.nextPageToken?"További listák betöltése":"Listák újratöltése";
      pick.disabled=!canEdit||pick.options.length<2;add.disabled=pick.disabled;if("priorDisabled" in add.dataset)add.dataset.priorDisabled=String(add.disabled);
    }));
    const placeholder=el("option","Válassz listát");placeholder.value="";pick.append(placeholder);pick.disabled=true;add.disabled=true;load.disabled=!canEdit;
    pickLabel.append(pick);pickWrap.append(load,pickLabel,add);const syncPicker=()=>{pickWrap.hidden=!["singlePlaylist","multiplePlaylists"].includes(type.value)};type.addEventListener("change",syncPicker);
    typeLabel.append(type);titleLabel.append(title);positionLabel.append(position);listLabel.append(lists);f.append(typeLabel,titleLabel,positionLabel,pickWrap,listLabel,save);parent.append(f);visibility();syncPicker();
    f.addEventListener("submit",event=>{event.preventDefault();if(!canEdit||busy||!window.confirm("Mented a csatorna kezdőlapjának ezt a szekcióját?"))return;const patch={position:Number(position.value)-1,...(!section?{type:type.value}:{}),...(type.value==="multiplePlaylists"?{title:title.value.trim()}:{}),...(["singlePlaylist","multiplePlaylists"].includes(type.value)?{playlists:lists.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)}:{})};run(async()=>{await mutation(section?"section-update":"section-create",section,patch,section?{sectionId:section.id}:{});await openTab("sections");message("Szekció mentve.")})});
  }
  async function renderSections(){
    const data=await api({kind:"channel-sections"});const p=panel("Csatornaoldal szekciói");
    p.append(el("p","A csatorna kezdőlapjának sorrendje és videólistái. A profilkép, @azonosító és csatornanév a hivatalos YouTube Studio felületén kezelhető.","muted"));
    for(const s of [...data.items].sort((a,b)=>(a.snippet?.position??0)-(b.snippet?.position??0))){
      const entry=el("section");p.append(entry);row(entry,s.snippet?.title||sectionTypes.find(x=>x[0]===s.snippet?.type)?.[1]||s.snippet?.type||"Szekció","Sorrend: "+(Number.isInteger(s.snippet?.position)?s.snippet.position+1:"–"));
      if(!s.etag)continue;
      if(sectionTypes.some(x=>x[0]===s.snippet?.type))authoringDialog(entry,"Kezdőlapi szekció szerkesztése",content=>sectionForm(content,s),{label:"Szerkesztés"});
      else entry.append(el("p","Ez a szekciótípus a saját szerkesztőben nem módosítható.","muted"));
      actionDelete(entry,"Szekció eltávolítása","Eltávolítod ezt a kezdőlapi szekciót? A videók és lejátszási listák megmaradnak.",async()=>{await mutation("section-delete",s,null,{sectionId:s.id});await openTab("sections");message("Szekció eltávolítva.")});
    }
    authoringDialog(p,"Új kezdőlapi szekció",content=>sectionForm(content,null));
  }

  let commentStatus="published",commentVideo="";
  async function renderComments(cursor){
    const p=panel("Hozzászólások"),filter=el("form"),status=el("select"),video=el("input"),submit=el("button","Szűrés","primary"),sl=el("label","Állapot"),vl=el("label","Videóazonosító (opcionális)");
    for(const [key,name] of [["published","Közzétett"],["heldForReview","Ellenőrzésre vár"]]){const op=el("option",name);op.value=key;status.append(op)}
    status.value=commentStatus;video.value=commentVideo;video.pattern="[A-Za-z0-9_-]{11}";video.maxLength=11;submit.type="submit";sl.append(status);vl.append(video);filter.append(sl,vl,submit);p.append(filter);
    filter.addEventListener("submit",event=>{event.preventDefault();if(busy)return;commentStatus=status.value;commentVideo=video.value.trim();run(()=>openTab("comments"))});
    const data=await api({kind:"comments",status:commentStatus,...(commentVideo?{videoId:commentVideo}:{}),...(cursor?{cursor}:{})});
    if(!data.items.length)p.append(el("p","Nincs ilyen állapotú hozzászólás."));
    for(const thread of data.items){
      const comment=thread.snippet?.topLevelComment?.snippet||{},entry=el("section");p.append(entry);row(entry,comment.authorDisplayName||"Néző",(comment.publishedAt||"")+" · "+(comment.likeCount??0)+" kedvelés");
      entry.append(el("p",comment.textDisplay||comment.textOriginal||""),el("p","Videó: "+thread.snippet.videoId,"muted"));
      if(thread.snippet?.totalReplyCount){
        const replies=el("section");entry.append(replies);
        const load=button("Válaszok betöltése",()=>run(async()=>{
          const result=await api({kind:"comment-replies",id:thread.id,...(load.dataset.cursor?{cursor:load.dataset.cursor}:{})});
          for(const item of result.items)row(replies,item.snippet?.authorDisplayName||"Néző",item.snippet?.textDisplay||item.snippet?.textOriginal||"");
          load.dataset.cursor=result.nextPageToken||"";load.textContent=result.nextPageToken?"További válaszok":"Válaszok betöltve";
          if(!result.nextPageToken){load.disabled=true;if("priorDisabled" in load.dataset)load.dataset.priorDisabled="true"}
        }));entry.append(load);
      }
      if(!thread.etag)continue;
      if(thread.snippet?.canReply===true){
        const f=el("form"),label=el("label","Válasz a nézőnek"),input=el("textarea"),send=el("button","Válasz közzététele","primary");input.required=true;input.maxLength=10000;input.disabled=!canEdit;send.disabled=!canEdit;send.type="submit";label.append(input);f.append(label,send);entry.append(f);
        f.addEventListener("submit",event=>{event.preventDefault();if(!canEdit||busy||!window.confirm("Közzéteszed ezt a választ a csatornád nevében?"))return;run(async()=>{await mutation("comment-action",thread,{reply:input.value},{threadId:thread.id});await openTab("comments");message("Válasz közzétéve.")})});
      }
      for(const [next,label] of (commentStatus==="heldForReview"?[["published","Jóváhagyás"],["rejected","Elutasítás"]]:[["heldForReview","Visszatartás ellenőrzésre"],["rejected","Elrejtés"]])){
        const b=button(label,()=>{if(!canEdit||busy||!window.confirm("Végrehajtod ezt a hozzászólás-moderálási műveletet? ("+label+")"))return;run(async()=>{await mutation("comment-action",thread,{moderationStatus:next},{threadId:thread.id});await openTab("comments");message("Moderálási művelet visszaigazolva.")})});b.disabled=!canEdit;entry.append(b);
      }
    }
    if(data.nextPageToken)p.append(button("Következő oldal",()=>run(async()=>{workspace.replaceChildren();await renderComments(data.nextPageToken)})));
  }

  async function renderAnalytics(){
    const p=panel("Csatorna analitika");
    if(!canAnalytics){p.append(el("p","A részletes megtekintési, nézési idő és feliratkozási jelentésekhez külön YouTube Analytics olvasási jogosultság szükséges.","muted"));
      if(canUpgradeAnalytics){const a=el("a","Analitikai jogosultság megadása","primary");a.href="/api/integrations/youtube/connect?management=1&analytics=1";p.append(a)}else p.append(el("p","A jogosultság bővítése ennél a webhelynél még nem aktív."));
      return;
    }
    const content=el("section"),select=el("select"),label=el("label","Időtartam"),report=el("select"),reportLabel=el("label","Jelentés");
    for(const [days,name] of [[7,"7 nap"],[28,"28 nap"],[90,"90 nap"]]){const op=el("option",name);op.value=String(days);select.append(op)}select.value="28";label.append(select);
    for(const [key,name] of [["daily","Napi áttekintés"],["videos","Top 10 videó nézési idő alapján"],["countries","Országok"],["traffic","Forgalmi források"],["devices","Eszköztípusok"],["subscribed","Feliratkozott / nem feliratkozott"]]){const op=el("option",name);op.value=key;report.append(op)}reportLabel.append(report);p.append(label,reportLabel,content);
    const headings={day:"Dátum",video:"Videó",country:"Ország",insightTrafficSourceType:"Forgalmi forrás",deviceType:"Eszköz",subscribedStatus:"Feliratkozás",views:"Megtekintés",estimatedMinutesWatched:"Nézett perc",averageViewDuration:"Átlag mp",subscribersGained:"Új feliratkozó",subscribersLost:"Leiratkozó"};
    const dimensionLabels={SUBSCRIBED:"Feliratkozott",UNSUBSCRIBED:"Nem feliratkozott",MOBILE:"Mobil",DESKTOP:"Számítógép",TABLET:"Tablet",TV:"Televízió",GAME_CONSOLE:"Játékkonzol",YT_SEARCH:"YouTube-keresés",RELATED_VIDEO:"Kapcsolódó videók",EXT_URL:"Külső forrás",SHORTS:"Shorts",SUBSCRIBER:"Feliratkozási felület",NOTIFICATION:"Értesítések"};
    const load=async()=>{const days=select.value,type=report.value;select.disabled=true;report.disabled=true;try{
      const data=await api({kind:"analytics",days,report:type});content.replaceChildren();content.append(el("p",data.startDate+" – "+data.endDate+" · A Google adatfeldolgozása késhet; a bontások eltérő összesítéseket adhatnak.","muted"));
      if(!data.rows.length){content.append(el("p","Nincs elérhető adat ebben az időszakban."));return}
      if(type==="daily"){
        const totals=[0,0,0,0];for(const row of data.rows){totals[0]+=row[1];totals[1]+=row[2];totals[2]+=row[4];totals[3]+=row[5]}
        for(const [name,value] of [["Megtekintések",totals[0]],["Nézett órák",(totals[1]/60).toFixed(1)],["Új feliratkozók",totals[2]],["Leiratkozók",totals[3]]])row(content,name,String(value));
      }
      const display=(value,i)=>i===0?data.labels?.[value]||dimensionLabels[value]||value:value;
      const table=el("table"),head=el("thead"),tr=el("tr");for(const name of data.columns)tr.append(el("th",headings[name]||name));head.append(tr);table.append(head);const tbody=el("tbody");for(const values of data.rows){const tr=el("tr");for(const [i,v] of values.entries())tr.append(el("td",display(v,i)));tbody.append(tr)}table.append(tbody);const scroll=el("div");scroll.style.overflowX="auto";scroll.append(table);content.append(scroll);
      const csv=button("CSV exportálása",()=>{const cell=x=>'"'+String(x).replaceAll('"','""').replace(/^[=+@\-]/,"'$&")+'"';const lines=[data.columns.map(cell).join(";"),...data.rows.map(values=>values.map((v,i)=>cell(display(v,i))).join(";"))];const url=URL.createObjectURL(new Blob(["\uFEFF"+lines.join("\r\n")],{type:"text/csv;charset=utf-8"}));const a=el("a");a.href=url;a.download="youtube-"+type+"-"+data.endDate+".csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)});content.append(csv);
    }finally{select.disabled=false;report.disabled=false}};
    for(const control of [select,report])control.addEventListener("change",()=>{if(!busy)run(load)});p.append(button("Jelentés frissítése",()=>run(load)));await load();
  }

  function broadcastForm(parent,broadcast){
    const f=el("form"),title=el("input"),description=el("textarea"),start=el("input"),privacy=el("select"),kids=el("select"),save=el("button",broadcast?"Adás módosítása":"Ütemezett adás létrehozása","primary");
    title.required=true;title.maxLength=100;description.maxLength=5000;start.type="datetime-local";start.required=true;
    title.value=broadcast?.snippet?.title||"";description.value=broadcast?.snippet?.description||"";
    if(broadcast?.snippet?.scheduledStartTime){const d=new Date(broadcast.snippet.scheduledStartTime);if(Number.isFinite(d.getTime()))start.value=new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
    for(const [key,name] of [["private","Privát"],["unlisted","Nem nyilvános"],["public","Nyilvános"]]){const op=el("option",name);op.value=key;privacy.append(op)}
    for(const [key,name] of [["","Válassz besorolást"],["false","Nem gyermekeknek készült"],["true","Gyermekeknek készült"]]){const op=el("option",name);op.value=key;kids.append(op)}kids.required=true;
    for(const [name,input] of [["Adás címe",title],["Leírás",description],["Kezdés (helyi idő)",start],...(!broadcast?[["Láthatóság",privacy],["Közönségbesorolás",kids]]:[])]){const l=el("label",name);input.disabled=!canEdit;l.append(input);f.append(l)}save.type="submit";save.disabled=!canEdit;f.append(save);parent.append(f);
    f.addEventListener("submit",event=>{event.preventDefault();if(!canEdit||busy)return;const d=new Date(start.value);if(!Number.isFinite(d.getTime())||d.getTime()<=Date.now()+60000){message("Adj meg jövőbeli kezdési időpontot.",true);return}const patch={title:title.value.trim(),description:description.value,scheduledStartTime:d.toISOString(),...(!broadcast?{privacyStatus:privacy.value,selfDeclaredMadeForKids:kids.value==="true"}:{})};if(!broadcast&&!["true","false"].includes(kids.value))return;if(!window.confirm((broadcast?"Módosítod":"Létrehozod")+" az ütemezett adást? Ez nem indít élő közvetítést."))return;run(async()=>{await mutation(broadcast?"broadcast-update":"broadcast-create",broadcast,patch,broadcast?{videoId:broadcast.id}:{});await openTab("live");message("Adásmenetrend mentve.")})});
  }

  function liveControl(parent,item){
    const details=item.contentDetails||{},state=item.status?.lifeCycleStatus;
    parent.append(el("p","Bemenet: "+(details.boundStreamId||"nincs hozzárendelve")+" · Automatikus indítás: "+(details.enableAutoStart===true?"igen":details.enableAutoStart===false?"nem":"ismeretlen"),"muted"));
    if(!item.etag)return;
    const transition=(target,label,warning)=>{
      const b=button(label,()=>{if(!canEdit||busy||!window.confirm(warning))return;run(async()=>{await mutation("broadcast-transition",item,{target},{videoId:item.id});await openTab("live");message("Állapotváltás visszaigazolva; a YouTube feldolgozása időbe telhet.")})},target==="complete"?"danger":"primary");
      b.disabled=!canEdit;parent.append(b);
    };
    if(details.enableAutoStart===false&&details.boundStreamId){
      if(state==="ready"&&details.monitorStream?.enableMonitorStream===true)transition("testing","Tesztadás indítása","Elindítod az adás privát tesztjét?");
      if(state==="testing"||state==="ready"&&details.monitorStream?.enableMonitorStream===false)transition("live","Élő adás indítása","Ténylegesen elindítod a YouTube-adást? A nézők a láthatósági beállítás szerint hozzáférhetnek.");
    }
    if(state==="live")transition("complete","Élő adás befejezése","Végleg befejezed ezt az élő adást? Ugyanez az esemény nem indítható újra.");
    if(["created","ready"].includes(state)&&details.enableAutoStart===false){
      const area=el("section");parent.append(area);
      const load=button("OBS-bemenet kiválasztása",()=>run(async()=>{
        const data=await api({kind:"streams"});area.replaceChildren();
        const f=el("form"),select=el("select"),label=el("label","Saját bemenet"),save=el("button","Összekapcsolás","primary");
        const none=el("option","Válassz bemenetet");none.value="";select.append(none);
        for(const stream of data.items.filter(x=>["ready","inactive"].includes(x.status?.streamStatus))){const op=el("option",(stream.snippet?.title||stream.id)+" · "+stream.status.streamStatus);op.value=stream.id;select.append(op)}
        select.required=true;select.disabled=!canEdit;save.type="submit";save.disabled=!canEdit;label.append(select);f.append(label,save);area.append(f);
        f.addEventListener("submit",event=>{event.preventDefault();if(!canEdit||busy||!select.value||!window.confirm("Hozzárendeled ezt az OBS-bemenetet? Ez önmagában nem indít adást."))return;run(async()=>{await mutation("broadcast-bind",item,{streamId:select.value},{videoId:item.id});await openTab("live");message("Bemenet hozzárendelve.")})});
        if(data.nextPageToken)area.append(el("p","A választó az első 25 bemenetet jeleníti meg.","muted"));
      }));parent.append(load);
      if(details.boundStreamId){const unbind=button("Bemenet leválasztása",()=>{if(!canEdit||busy||!window.confirm("Leválasztod a bemenetet az ütemezett adásról?"))return;run(async()=>{await mutation("broadcast-bind",item,{streamId:null},{videoId:item.id});await openTab("live");message("Bemenet leválasztva.")})});unbind.disabled=!canEdit;parent.append(unbind)}
    }
  }
  function streamCreateForm(parent){
    const f=el("form"),title=el("input"),res=el("select"),fps=el("select"),save=el("button","Új OBS-bemenet létrehozása","primary");title.required=true;title.maxLength=100;
    for(const key of ["variable","720p","1080p","1440p","2160p"]){const op=el("option",key==="variable"?"Automatikus":key);op.value=key;res.append(op)}
    for(const key of ["variable","30fps","60fps"]){const op=el("option",key==="variable"?"Automatikus":key);op.value=key;fps.append(op)}
    for(const [name,node] of [["Bemenet neve",title],["Felbontás",res],["Képkockasebesség",fps]]){const l=el("label",name);node.disabled=!canEdit;l.append(node);f.append(l)}save.type="submit";save.disabled=!canEdit;f.append(save);parent.append(f);
    f.addEventListener("submit",event=>{event.preventDefault();if(!canEdit||busy)return;if((res.value==="variable")!==(fps.value==="variable")){message("Az automatikus felbontást és képsebességet együtt válaszd.",true);return}if(!window.confirm("Létrehozod az új, újrahasználható YouTube-bemenetet?"))return;run(async()=>{await mutation("stream-create",null,{title:title.value.trim(),resolution:res.value,frameRate:fps.value});await openTab("live");message("Bemenet létrehozva.")})});
  }
  async function renderStreamList(parent,cursor){
    const data=await api({kind:"streams",...(cursor?{cursor}:{})});parent.replaceChildren();
    if(!data.items.length)parent.append(el("p","Nincs saját bemenet."));
    for(const stream of data.items){
      const entry=el("section");parent.append(entry);row(entry,stream.snippet?.title||stream.id,[stream.status?.streamStatus,stream.status?.healthStatus,stream.cdn?.resolution,stream.cdn?.frameRate].filter(Boolean).join(" · "));
      if(!stream.etag)continue;
      const secret=el("section");entry.append(secret);
      const reveal=button("OBS-beállítás megjelenítése",()=>{if(!canEdit||busy||!window.confirm("Megjeleníted a titkos streamkulcsot? Ne tedd láthatóvá közvetítés vagy képernyőmegosztás alatt."))return;run(async()=>{
        const data=await mutation("stream-setup",stream,null,{itemId:stream.id}),setup=data.resource;
        if(typeof setup?.server!=="string"||typeof setup?.key!=="string")throw Error("YOUTUBE_STUDIO_STREAM_SETUP_UNAVAILABLE");
        secret.replaceChildren();const l=el("label","RTMPS-kiszolgáló"),server=el("input"),kl=el("label","Titkos streamkulcs"),key=el("input");
        server.readOnly=true;server.value=setup.server;key.readOnly=true;key.type="password";key.autocomplete="off";key.value=setup.key;l.append(server);kl.append(key);
        const show=button("Kulcs mutatása",()=>{key.type=key.type==="password"?"text":"password";show.textContent=key.type==="password"?"Kulcs mutatása":"Kulcs elrejtése"});
        const hide=button("Beállítások bezárása",()=>{key.value="";server.value="";secret.replaceChildren()});secret.append(l,kl,show,hide,el("p","OBS → Beállítások → Közvetítés → Egyéni kiszolgáló. Másold be az RTMPS-kiszolgálót és a kulcsot; a kulcsot ne oszd meg.","muted"));
      })});reveal.disabled=!canEdit;entry.append(reveal);
    }
    if(data.nextPageToken)parent.append(button("További bemenetek",()=>run(()=>renderStreamList(parent,data.nextPageToken))));
  }
  async function renderLive(cursor){
    const p=panel("YouTube élő adások");p.append(el("p","Ütemezés, OBS-bemenetek és kézi adásvezérlés. A kép és a hang küldését az OBS-ben indítsd; a YouTube csak aktív bemeneti jel esetén indítható.","muted"));
    const data=await api({kind:"broadcasts",...(cursor?{cursor}:{})});
    if(!data.items.length)p.append(el("p","Nincs elérhető adás."));
    for(const item of data.items){const entry=el("section");p.append(entry);row(entry,item.snippet?.title||item.id,(item.status?.lifeCycleStatus||"–")+" · "+(item.snippet?.scheduledStartTime||"nincs időzítés"));
      liveControl(entry,item);
      if(item.etag&&["created","ready"].includes(item.status?.lifeCycleStatus)&&Date.parse(item.snippet?.scheduledStartTime)>Date.now()+60000)entry.append(button("Adás szerkesztése",()=>run(async()=>{const {broadcast}=await api({kind:"broadcast",id:item.id});workspace.replaceChildren();const edit=panel("Ütemezett adás szerkesztése");edit.append(button("← Élő adások",()=>run(()=>openTab("live"))));broadcastForm(edit,broadcast)})));
    }
    if(data.nextPageToken)p.append(button("Következő oldal",()=>run(async()=>{workspace.replaceChildren();await renderLive(data.nextPageToken)})));
    authoringDialog(p,"Új ütemezett adás",content=>broadcastForm(content,null));
    const inputs=panel("OBS-bemenetek"),list=el("section");inputs.append(button("Bemenetek betöltése / frissítése",()=>run(()=>renderStreamList(list))),list);authoringDialog(inputs,"Új OBS-bemenet",content=>streamCreateForm(content));
  }

  let uploadTask=null;
  function renderUpload(){
    const p=panel("Videófeltöltés");
    p.append(el("p","Legfeljebb 16 GiB. A feltöltés privát videóként, értesítés nélkül indul; a láthatóság később módosítható. A fájl közvetlenül részletekben jut el a YouTube-hoz. Megszakításkor ezen a megnyitott oldalon folytatható; ne zárd be és ne töltsd újra az oldalt.","muted"));
    const status=el("p",""),progress=el("progress"),actions=el("div",undefined,"actions");progress.max=100;progress.value=0;progress.setAttribute("aria-label","Feltöltési előrehaladás");p.append(progress,status,actions);
    const update=(text)=>{status.textContent=text;progress.value=uploadTask?Math.min(100,100*uploadTask.offset/uploadTask.file.size):0};
    const continueButton=button("Folytatás / állapot ellenőrzése",()=>{if(!busy&&canEdit&&uploadTask)run(transfer)},"primary");
    const pause=button("Szünet a következő rész után",()=>{if(uploadTask){uploadTask.pause=true;pause.disabled=true;update("Szüneteltetés a folyamatban lévő rész után…")}});pause.disabled=true;
    const discard=button("Helyi munkamenet elfelejtése",()=>{if(busy||!uploadTask||!window.confirm("Elfelejted a helyi feltöltési munkamenetet? Ez nem töröl YouTube-videót; a feltöltés folytatása elveszik."))return;uploadTask=null;renderUploadFresh()});
    const renderUploadFresh=()=>{workspace.replaceChildren();renderUpload()};
    actions.append(continueButton,pause,discard);
    function enableControl(node,value){node.disabled=!value;if("priorDisabled" in node.dataset)node.dataset.priorDisabled=String(!value);}
    const settle=()=>{enableControl(continueButton,!!uploadTask&&canEdit);enableControl(discard,!!uploadTask);enableControl(pause,false)};
    const apply=(data)=>{
      if(!Number.isSafeInteger(data?.nextOffset)||data.nextOffset<0||data.nextOffset>uploadTask.file.size||data.complete!==true&&data.nextOffset===uploadTask.file.size)throw Error("YOUTUBE_STUDIO_UPLOAD_INTERRUPTED");
      uploadTask.offset=data.nextOffset;
      if(data.complete===true){
        if(!/^[A-Za-z0-9_-]{11}$/.test(data.videoId||"")||data.nextOffset!==uploadTask.file.size)throw Error("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
        progress.value=100;status.textContent="Feltöltés visszaigazolva. Privát videó: "+data.videoId+". A feldolgozás még tarthat.";
        const link=el("a","Videó megnyitása a YouTube-on");link.href="https://www.youtube.com/watch?v="+data.videoId;link.target="_blank";link.rel="noopener noreferrer";p.append(link);
        uploadTask=null;message("A YouTube visszaigazolta a feltöltést.");return true;
      }
      update((100*uploadTask.offset/uploadTask.file.size).toFixed(1)+"% · "+(uploadTask.offset/1048576).toFixed(1)+" / "+(uploadTask.file.size/1048576).toFixed(1)+" MiB");return false;
    };
    async function transfer(){
      if(!uploadTask||uploadTask.channelId!==channel.id)throw Error("YOUTUBE_STUDIO_ACCESS_CHANGED");
      const task=uploadTask;task.pause=false;enableControl(pause,true);
      // Pause remains available during the run, but all other navigation is locked.
      pause.disabled=false;enableControl(continueButton,false);enableControl(discard,false);
      try{
        const data=await api(null,{kind:"upload-status",confirmed:true,expectedChannelId:task.channelId,uploadHandle:task.handle});
        if(apply(data))return;
        while(!task.pause&&uploadTask===task){
          const offset=task.offset,end=Math.min(task.file.size,offset+8*1024*1024);
          const response=await fetch(endpoint,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/octet-stream","X-Youtube-Action":"upload-chunk","X-Youtube-Channel":task.channelId,"X-Youtube-Confirmed":"true","X-Youtube-Upload-Handle":task.handle,"X-Youtube-Upload-Offset":String(offset)},body:task.file.slice(offset,end)});
          let result;try{result=await response.json()}catch{throw Error("YOUTUBE_STUDIO_UPLOAD_INTERRUPTED")}
          if(!response.ok||result?.ok!==true)throw Error(result?.error?.code||"YOUTUBE_STUDIO_UPLOAD_INTERRUPTED");
          if(apply(result.data))return;
          if(task.offset<=offset)throw Error("YOUTUBE_STUDIO_UPLOAD_INTERRUPTED");
        }
        if(uploadTask===task)update("Szüneteltetve. "+(100*task.offset/task.file.size).toFixed(1)+"%");
      }catch(cause){if(uploadTask===task)update("Megszakadt. A folytatás előtt a szerver ellenőrzi a YouTube állapotát.");throw cause;}
      finally{settle();}
    }
    if(uploadTask){update("Meglévő feltöltés: "+uploadTask.file.name);settle();return;}
    settle();
    const f=el("form"),file=el("input"),title=el("input"),description=el("textarea"),category=el("select"),kids=el("select"),submit=el("button","Privát feltöltés indítása","primary");
    file.type="file";file.accept="video/*,.mkv,.mp4,.mov,.webm";file.required=true;title.required=true;title.maxLength=100;description.maxLength=5000;
    for(const [key,name] of [["20","Játékok"],["22","Emberek és blogok"],["24","Szórakozás"],["28","Tudomány és technológia"],["27","Oktatás"],["17","Sport"],["10","Zene"],["1","Film és animáció"]]){const op=el("option",name);op.value=key;category.append(op)}
    category.required=true;
    for(const [key,name] of [["","Válassz besorolást"],["false","Nem gyermekeknek készült"],["true","Gyermekeknek készült"]]){const op=el("option",name);op.value=key;kids.append(op)}kids.required=true;
    for(const [label,node] of [["Videófájl",file],["Cím",title],["Leírás",description],["Kategória",category],["Közönségbesorolás",kids]]){const l=el("label",label);node.disabled=!canEdit;l.append(node);f.append(l)}
    file.addEventListener("change",()=>{if(!title.value&&file.files?.[0])title.value=file.files[0].name.replace(/\.[^.]+$/,"").slice(0,100)});
    submit.type="submit";submit.disabled=!canEdit;f.append(submit);p.append(f);
    f.addEventListener("submit",event=>{event.preventDefault();if(!canEdit||busy||uploadTask)return;const selected=file.files?.[0],mime=selected?.type||"application/octet-stream";
      if(!selected||!selected.size||selected.size>16*1024*1024*1024||!(/^video\/[a-z0-9.+-]{1,60}$/.test(mime)||mime==="application/octet-stream")||!["true","false"].includes(kids.value)){message("Ellenőrizd a videófájlt és a közönségbesorolást.",true);return}
      if(!window.confirm("Privát videóként feltöltöd ezt a fájlt a saját YouTube-csatornádra?"))return;
      run(async()=>{
        const result=await api(null,{kind:"upload-begin",confirmed:true,expectedChannelId:channel.id,patch:{title:title.value.trim(),description:description.value,categoryId:category.value,selfDeclaredMadeForKids:kids.value==="true",total:selected.size,mime}});
        if(typeof result?.uploadHandle!=="string"||result.total!==selected.size)throw Error("YOUTUBE_STUDIO_WRITE_UNCONFIRMED");
        uploadTask={handle:result.uploadHandle,file:selected,channelId:channel.id,offset:0,pause:false};f.remove();await transfer();
      });
    });
  }
  async function openTab(name){
    if(!channel)await readChannel();tab=name;
    tabs.querySelectorAll("button").forEach(b=>{if(b.dataset.tab===name)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")});
    workspace.replaceChildren();workspace.dataset.view=name;
    if(name==="channel")renderChannel();else if(name==="videos")await renderVideos();else if(name==="playlists")await renderPlaylists();else if(name==="comments")await renderComments();else if(name==="analytics")await renderAnalytics();else if(name==="live")await renderLive();else if(name==="upload")renderUpload();else await renderSections();
  }
  tabs.addEventListener("click",event=>{const target=event.target.closest("button[data-tab]");if(target)run(()=>openTab(target.dataset.tab))});
  $("refresh").addEventListener("click",()=>run(async()=>{channel=null;canEdit=false;canAnalytics=false;canUpgradeAnalytics=false;$("public-channel").hidden=true;$("public-channel").removeAttribute("href");$("channel-summary").textContent="A kapcsolt csatorna ellenőrzése…";$("permission").textContent="";workspace.replaceChildren();await readChannel();await openTab(tab);message("Frissítve.")}));
  // Explicit local consent is separate from the provider connection and page publish.
  const counterPanel=$("youtube-public-counter"),counterState=$("youtube-public-counter-state"),counterEnable=$("youtube-public-counter-enable"),counterDisable=$("youtube-public-counter-disable");
  async function counterPermission(intent){
    if(!counterPanel||!counterState||!counterEnable||!counterDisable)return;
    counterEnable.disabled=counterDisable.disabled=true;
    try{const response=await fetch("/api/admin/youtube-public-counter",{method:intent===undefined?"GET":"PUT",credentials:"same-origin",cache:"no-store",...(intent===undefined?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify({enabled:intent,confirm:true})})});
      const payload=await response.json();if(!response.ok||payload?.ok!==true)throw Error("unavailable");const c=payload.data;counterPanel.hidden=!c.available&&!c.storedConsent;counterEnable.disabled=!c.canEnable||c.enabled;counterDisable.disabled=!c.storedConsent;
      counterState.textContent=!c.available?"A szolgáltatás szünetel. A korábbi engedély visszavonható.":c.enabled?(["fresh","stale"].includes(c.state)&&Number.isSafeInteger(c.subscriberCount)?"Engedélyezett · "+new Intl.NumberFormat("hu-HU").format(c.subscriberCount)+(c.subscriberCount>=1000?"+":"")+" nyilvános feliratkozó"+(c.state==="stale"?" (legutóbbi adat).":"."):"Engedélyezett. A következő ütemezett ellenőrzésre vár."):c.canEnable?"A nyilvános összesítés közzététele nincs engedélyezve.":"A csatlakoztatott YouTube-fiókot összekötő aktív webhely-admin engedélyezheti.";
    }catch{if(intent!==undefined){counterPanel.hidden=false;counterState.textContent="A módosítást nem sikerült igazolni. Frissítsd az oldalt az ellenőrzéshez."}else counterPanel.hidden=true;}
  }
  counterEnable?.addEventListener("click",()=>{if(confirm("Engedélyezed a csatlakoztatott YouTube-csatorna nyilvános feliratkozószámának automatikus mintavételét és közzétételét a publikált weboldalon?"))void counterPermission(true)});
  counterDisable?.addEventListener("click",()=>void counterPermission(false));
  void counterPermission();
  run(async()=>{await readChannel();await openTab("channel")});
})();