import {getChildren} from './schema.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&avid-layout=v1&yts=L&rive=v1&accordion-children=v1';
import {AUTHORED_ONLY_CONTENT_TYPES,isAuthoredContent} from './authored-content.js?v=20261224-d06-icon-media-v1&native-states=v1&live-state=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1&dropdown-escape=v1';
import {hasPublicNodeCapability} from './capability-matrix.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&youtube-feed=v2&visitor-mode=v1&creator-layout=v1&avid-layout=v1&av=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&bp=v3';

/** Find the first node the server will reject, following visible layer order. */
export function firstUnsupportedPublicationNode(page){
  if(!page||typeof page.rootId!=='string')return null;
  const visited=new Set([page.rootId]);
  const pending=[...getChildren(page,page.rootId)].reverse();
  while(pending.length){
    const node=pending.pop();
    if(!node||visited.has(node.id))continue;
    visited.add(node.id);
    if(!hasPublicNodeCapability(node)){
      const reason=['component','custom'].includes(node.type)?'detached-block':AUTHORED_ONLY_CONTENT_TYPES.includes(node.type)?(Array.isArray(node.children)&&node.children.length?'children':!isAuthoredContent(node)?'requires-authored':null):null;
      return {id:node.id,type:node.type,name:typeof node.name==='string'?node.name:'',...(reason?{reason}:{})};
    }
    const children=getChildren(page,node.id);
    for(let index=children.length-1;index>=0;index--)pending.push(children[index]);
  }
  return null;
}

function safeLabel(value){
  if(typeof value!=='string')return '';
  const normalized=value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();
  const characters=Array.from(normalized);
  return characters.length>120?`${characters.slice(0,119).join('')}…`:normalized;
}

export function unsupportedPublicationMessage(node){
  const label=safeLabel(node?.name)||safeLabel(node?.type)||'ismeretlen elem';
  if(node?.reason==='detached-block')return `A „${label}” régi vagy üres blokkhelyőrző. Őrizd meg a gyermekrétegeket egy szerkeszthető tárolóban, majd válassz valódi blokkot a Kész szekciók könyvtárából. Az élő oldal nem változott.`;
  if(node?.reason==='children')return `A „${label}” elemnek mentett gyermekrétegei vannak, de ez a tartalomelem nem fogad gyermekeket. A Rétegek panelen helyezd át a gyermekeket egy elrendezési tárolóba; utána külön ments és publikálj.`;
  if(node?.reason==='requires-authored')return `A „${label}” elem régi helyőrző. A Tartalom panelen add meg az új elem adatait, majd ments és külön publikálj. Az élő oldal nem változott.`;
  return `A „${label}” elem típusa még nem publikálható. A mentett piszkozat, az élő oldal és a verzió változatlan maradt. A Rétegek panelen jelöld ki, majd töröld vagy cseréld le az elemet; utána külön publikálj.`;
}
