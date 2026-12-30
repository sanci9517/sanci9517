// A local visual-only document. No server save, no shareable draft identifier,
// no script execution, no provider embed, and no active form/navigation.
// This is an Editor canvas comparison, not the interactive published renderer.
const MEDIA_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ASSET_FILE=/\.(?:png|jpe?g|webp|gif|avif|svg|ico)$/i;
const RULES=`html,body{margin:0;padding:0;min-width:0;background:#fff;overflow:auto}body{display:block;color:#111827} .page-canvas{position:relative!important;left:auto!important;top:auto!important;margin:0!important;transform:none!important;max-width:none!important;box-shadow:none!important;border:0!important;overflow:visible!important} .page-canvas .node{outline:none!important} .page-canvas .node-head,.page-canvas .canvas-keyboard-move,.page-canvas .canvas-resize-handle,.page-canvas .canvas-edit-richtext,.page-canvas .canvas-edit-text,.page-canvas .canvas-format-richtext{display:none!important}.page-canvas .node.visibility-hidden-own,.page-canvas .node.visibility-hidden-parent{display:none!important}.page-canvas .node.selected{outline:none!important}.local-preview-paused{display:block;padding:12px;border:1px dashed #64748b;border-radius:8px;font:13px system-ui;color:inherit;overflow-wrap:anywhere} .page-canvas *{animation:none!important;scroll-behavior:auto!important}`;
function ownAssetUrl(value,origin,creatorScope=''){
 if(typeof value!=='string'||!value.trim()||value.length>2048)return null;
 let url;try{url=new URL(value,origin)}catch{return null}
 if(url.origin!==origin||url.username||url.password||url.hash)return null;
 const path=url.pathname;
 if((path.startsWith('/assets/')||path.startsWith('/editor-v2/'))&&ASSET_FILE.test(path)&&!path.includes('..'))return url.href;
 if(/^\/media\/[0-9a-f-]{36}$/i.test(path)&&MEDIA_ID.test(path.slice(7)))return url.href;
 if(path==='/api/admin/media'||creatorScope&&path===creatorScope+'/media'){
  const id=url.searchParams.get('id');if(MEDIA_ID.test(id||'')&&url.searchParams.size===1)return url.href;
 }
 return null;
}
function safeImageSrcset(value,origin,creatorScope){
 if(typeof value!=='string'||value.length>16000)return '';
 const candidates=[];
 for(const row of value.split(',')){
  const match=row.trim().match(/^(\S+)(?:\s+(\d{1,5}w|\d(?:\.\d+)?x))?$/);if(!match)return '';
  const url=ownAssetUrl(match[1],origin,creatorScope);if(!url)return '';
  candidates.push(url+(match[2]?' '+match[2]:''));
 }
 return candidates.join(', ');
}
export function sanitizeLocalDraftCanvas(root,{origin,creatorScope=''}){
 if(!root||typeof origin!=='string')throw Error('INVALID_LOCAL_PREVIEW');
 for(const node of root.querySelectorAll('script,iframe,object,embed,base,meta,link,style'))node.remove();
 for(const node of root.querySelectorAll('form')){const replacement=root.ownerDocument.createElement('div');replacement.className=node.className;replacement.append(...node.childNodes);node.replaceWith(replacement)}
 for(const node of [root,...root.querySelectorAll('*')]){
  for(const attr of [...node.attributes]){
   const name=attr.name.toLowerCase(),tag=node.localName;
   if(name.startsWith('on')||['srcdoc','action','formaction','target','autoplay','contenteditable','ping','download','tabindex'].includes(name)){node.removeAttribute(attr.name);continue}
   if(name==='href'||name==='xlink:href'){
    const fragment=tag==='use'&&/^#[a-zA-Z0-9_.:-]{1,160}$/.test(attr.value),image=tag==='image'&&ownAssetUrl(attr.value,origin,creatorScope);
    if(!fragment&&!image)node.removeAttribute(attr.name);else if(image)node.setAttribute(attr.name,image);continue;
   }
   if(['src','poster'].includes(name)){
    const allowed=(tag==='img'||tag==='image'||name==='poster'&&tag==='video')&&ownAssetUrl(attr.value,origin,creatorScope);
    if(allowed)node.setAttribute(attr.name,allowed);else node.removeAttribute(attr.name);continue;
   }
   if(name==='srcset'){const safe=(tag==='img'||tag==='source'&&node.parentElement?.localName==='picture')&&safeImageSrcset(attr.value,origin,creatorScope);if(safe)node.setAttribute(name,safe);else node.removeAttribute(name)}
  }
  if(node.style)for(const property of [...node.style]){
   const value=node.style.getPropertyValue(property);if(/(?:-webkit-)?image-set\(|cross-fade\(|paint\(/i.test(value)){node.style.removeProperty(property);continue}if(!/url\(/i.test(value))continue;
   const urls=[...value.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi)];
   if(!urls.length||urls.some(m=>{const source=(m[1]??m[2]??m[3]).trim();return !/^#[a-zA-Z0-9_.:-]{1,160}$/.test(source)&&!ownAssetUrl(source,origin,creatorScope)}))node.style.removeProperty(property);
  }
  if(['video','audio'].includes(node.localName)){node.removeAttribute('controls');node.setAttribute('preload','none');for(const source of node.querySelectorAll('source,track'))source.remove()}
  if(['input','select','textarea','button'].includes(node.localName))node.setAttribute('disabled','');
 }
 return root;
}
export function localDraftPreviewSrcdoc(root,{origin,creatorScope='',stylesheets=[],fontCss=''}={}){
 const doc=root?.ownerDocument;if(!doc||root.isConnected)throw Error('LOCAL_PREVIEW_REQUIRES_DETACHED_DOCUMENT');
 sanitizeLocalDraftCanvas(root,{origin,creatorScope});
 const escaped=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
 const css=stylesheets.map(href=>{try{const url=new URL(href,origin);return url.origin===origin&&/^\/(?:editor-v2|assets)\/[a-zA-Z0-9_.\/-]+\.css$/.test(url.pathname)?`<link rel="stylesheet" href="${escaped(url.href)}">`:''}catch{return ''}}).join('');
 const font=typeof fontCss==='string'&&fontCss.length<=120000&&!/<\/style/i.test(fontCss)?fontCss:'';
 const html='<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\'; font-src \'self\'; media-src \'none\'; connect-src \'none\'; frame-src \'none\'; form-action \'none\'; base-uri \'none\'"><title>Helyi piszkozat – vizuális összehasonlítás</title>'+css+'<style>'+font+RULES+'</style></head><body>'+root.outerHTML+'</body></html>';
 if(html.length>1500000)throw Error('LOCAL_PREVIEW_TOO_LARGE');
 return html;
}
