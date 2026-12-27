(()=>{"use strict";
const root=document.querySelector("[data-chat-dock]");if(!root)return;
const open=root.querySelector("[data-open]"),close=root.querySelector("[data-close]"),status=root.querySelector("[data-status]"),holder=root.querySelector("[data-frame]"),popout=root.querySelector("[data-popout]");
const API="/api/admin/chatbot/chat-dock",POLL=20000,MAX=25000;
let epoch=0,controller=null,timer=0,deadline=0,lease=null,busy=false;
function clear(message){epoch++;clearTimeout(timer);clearTimeout(deadline);controller?.abort();controller=null;lease=null;busy=false;holder.replaceChildren();popout.hidden=true;popout.removeAttribute("href");open.disabled=false;close.disabled=true;status.textContent=message;}
function valid(d){return d&&typeof d==="object"&&!Array.isArray(d)&&Object.keys(d).sort().join(",")==="context,login,platform,state"&&d.state==="connected"&&d.platform==="twitch"&&typeof d.login==="string"&&/^[a-z0-9_]{1,25}$/.test(d.login)&&typeof d.context==="string"&&/^[0-9a-f]{64}$/.test(d.context);}
function frameFor(d){
 const url=new URL("https://www.twitch.tv/embed/"+encodeURIComponent(d.login)+"/chat");
 url.searchParams.set("parent",location.hostname);
 const f=document.createElement("iframe");f.title="Twitch-chat – "+d.login;f.referrerPolicy="origin";f.src=url.href+"&darkpopout";
 const link=new URL("https://www.twitch.tv/popout/"+encodeURIComponent(d.login)+"/chat");link.searchParams.set("popout","");
 popout.href=link.href;popout.hidden=false;holder.replaceChildren(f);
}
function schedule(e){clearTimeout(timer);clearTimeout(deadline);timer=setTimeout(()=>check(true,e),POLL);deadline=setTimeout(()=>{if(epoch===e)clear("Az ellenőrzés lejárt. Nyisd meg újra a chatet.");},MAX);}
async function check(refresh,e){
 if(epoch!==e||document.hidden||!root.isConnected)return clear("A chat nézet inaktív.");
 if(busy)return;
 busy=true;open.disabled=true;close.disabled=false;const localController=new AbortController();controller=localController;const timeout=setTimeout(()=>localController.abort(),6000);
 try{
  const r=await fetch(API,{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",signal:localController.signal});
  if(!r.ok)throw Error();
  const d=await r.json();if(epoch!==e)return;
  if(!valid(d)){
   if(d?.state==="not_connected"&&Object.keys(d).length===1)return clear("Nincs jelenleg csatlakoztatott Twitch-csatorna. Ellenőrizd a kapcsolatot a Chatbot Studio felületén.");
   throw Error();
  }
  if(refresh&&(!lease||d.context!==lease.context||d.login!==lease.login))return clear("A saját csatornakapcsolat megváltozott. A chat bezárult.");
  if(document.hidden||!root.isConnected)return clear("A chat nézet inaktív.");
  if(!refresh){lease=d;frameFor(d);}
  busy=false;controller=null;status.textContent="A(z) "+d.login+" csatorna Twitch-chatje. A Twitch a saját fiókod jogosultságait használja.";schedule(e);
 }catch{if(epoch===e)clear("A saját csatornakapcsolat nem ellenőrizhető. A chat bezárult.");}
 finally{clearTimeout(timeout);}
}
open.addEventListener("click",()=>{if(busy||lease)return;clear("Saját csatorna ellenőrzése…");void check(false,epoch);});
close.addEventListener("click",()=>clear("Twitch-chat bezárva."));
document.addEventListener("chatbot-workspace-invalidated",()=>clear("A munkaterület megváltozott. Nyisd meg újra a chatet."));
document.addEventListener("visibilitychange",()=>{if(document.hidden)clear("A chat nézet inaktív. Nyisd meg újra.");});
window.addEventListener("pagehide",()=>clear("A chat bezárult."));
})();
