// Only server-rendered Creator pages opt into workspace media routes.
export function mediaPath(id,editor){
 const key=encodeURIComponent(id);
 const scope=globalThis.location?.pathname?.match(/^(\/creator\/[a-z0-9-]+)\/editor$/)?.[1];
 if(scope)return scope+'/media?id='+key;
 const prefix=globalThis.document?.body?.dataset?.creatorMedia;
 if(prefix&&/^\/creator\/[a-z0-9-]+\/(?:media|published-media\/)$/.test(prefix))
  return prefix+(prefix.endsWith('/')?'':'?id=')+key;
 return (editor?'/api/admin/media?id=':'/media/')+key;
}
