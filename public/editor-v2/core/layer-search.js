const SEARCHABLE_CONTENT_KEYS=new Set(['alt','answer','ariaLabel','caption','cells','children','content','description','items','label','options','placeholder','question','richText','rows','text','title','blocks']);
const MAX_LAYER_SEARCH_TEXT=8192;

export function normalizeLayerSearch(value){
 return String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
}

// Index authored copy and accessible labels only. IDs, URLs, styles, asset
// references and provider metadata are deliberately excluded from content search.
export function layerSearchText(node){
 const name=String(node?.name??''),type=String(node?.type??''),parts=[name.slice(0,MAX_LAYER_SEARCH_TEXT),type.slice(0,Math.max(0,MAX_LAYER_SEARCH_TEXT-name.length))];let size=parts[0].length+parts[1].length;
 const visit=(value,depth=0,includeStrings=false)=>{
  if(size>=MAX_LAYER_SEARCH_TEXT||depth>8||value==null)return;
  if(typeof value==='string'){
   if(includeStrings){const text=value.slice(0,MAX_LAYER_SEARCH_TEXT-size);if(text){parts.push(text);size+=text.length}}
   return;
  }
  if(Array.isArray(value)){for(const child of value){visit(child,depth+1,includeStrings);if(size>=MAX_LAYER_SEARCH_TEXT)break}return}
  if(typeof value!=='object')return;
  for(const [key,child] of Object.entries(value)){
   const searchable=SEARCHABLE_CONTENT_KEYS.has(key);
   if(searchable||typeof child==='object')visit(child,depth+1,searchable);
   if(size>=MAX_LAYER_SEARCH_TEXT)break;
  }
 };
 visit(node?.props);
 return normalizeLayerSearch(parts.join(' ')).slice(0,MAX_LAYER_SEARCH_TEXT);
}

export function matchesLayerSearch(node,query){
 const terms=normalizeLayerSearch(query).split(/\s+/u).filter(Boolean);if(!terms.length)return true;
 const text=layerSearchText(node);return terms.every(term=>text.includes(term));
}
