// Legacy anchorId wins in both Editor and public DOM. A new canonical ID
// must not collide with another node's effective legacy anchor (or a canonical
// ID that remains in its old snapshot). Reading never mutates old documents.
export function effectiveAnchorId(node){
  const a=node?.accessibility;
  if(typeof a?.anchorId==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(a.anchorId))return a.anchorId;
  return typeof a?.id==='string'&&/^[A-Za-z][\w-]{0,79}$/.test(a.id)?a.id:'';
}
export function normalizeAccessibility(node,patch,nodes={}){
  const result={...node.accessibility};
  for(const [key,value] of Object.entries(patch||{})){
    if(['label','id','lang'].includes(key)){
      if(typeof value!=='string'||value.length>(key==='label'?160:80))throw new Error('Érvénytelen akadálymentességi mező.');
      if(key==='id'&&value){
        if(node.type==='root')throw new Error('Az oldalgyökér technikai azonosítója védett.');
        if(!/^[A-Za-z][\w-]{0,79}$/.test(value))throw new Error('Az azonosító betűvel kezdődjön; betű, szám, - és _ használható.');
        if(Object.values(nodes).some(other=>other?.id!==node.id&&(other?.accessibility?.id===value||effectiveAnchorId(other)===value)))throw new Error('Ez az oldalbeli azonosító már foglalt.');
      }
      if(key==='lang'&&value&&!['en','hu','de','fr','es','it','pt','pl','ja','ko','zh'].includes(value))throw new Error('Nem támogatott nyelv.');
      result[key]=value;
      // An explicit canonical edit replaces only its own legacy alias. Reads,
      // validation and edits to other fields never mutate the saved snapshot.
      if(key==='label')delete result.ariaLabel;
      if(key==='id')delete result.anchorId;
    }else if(key==='decorative'&&typeof value==='boolean'&&['image','icon','divider','spacer'].includes(node.type))result[key]=value;
    else throw new Error('Nem támogatott akadálymentességi mező.');
  }
  return result;
}
export function validateAccessibility(page){
  for(const node of Object.values(page?.nodes||{}))if(node?.metadata?.a11yVersion===1){const patch=Object.fromEntries(['label','id','lang','decorative'].filter(key=>node.accessibility?.[key]!==undefined).map(key=>[key,node.accessibility[key]]));normalizeAccessibility(node,patch,page.nodes)}
}

export function remapDuplicateAnchors(copies,existingNodes){
  const existing=Object.values(existingNodes||{});
  const rendered=new Set(existing.map(effectiveAnchorId).filter(Boolean));
  const used=new Set(existing.flatMap(node=>[node?.accessibility?.id,effectiveAnchorId(node)]).filter(Boolean));
  const aliases=new Map(),secondary=[];
  for(const copy of copies){
    const old=effectiveAnchorId(copy);if(!old)continue;
    const a={...copy.accessibility};
    const oldCanonical=typeof a.id==='string'&&/^[A-Za-z][\w-]{0,79}$/.test(a.id)?a.id:'';
    const legacy=a.anchorId===old;
    let next;
    if(legacy){
      // Preserve the established readable legacy copy naming, but allocate
      // against BOTH identifier namespaces before any links are remapped.
      const base=old.slice(0,48);next=base+'-copy';let suffix=2;
      while(used.has(next))next=base+'-copy-'+suffix++;
      a.anchorId=next;
      if(Object.hasOwn(a,'id'))a.id=next;
    }else{
      do{next='copy-'+crypto.randomUUID().replaceAll('-','').slice(0,20)}while(used.has(next));
      a.id=next;delete a.anchorId;
    }
    used.add(next);copy.accessibility=a;
    // Legacy aliases describe a rendered anchor. A dormant canonical alias
    // must not steal an actual anchor elsewhere in the source/target page.
    if(!aliases.has(old))aliases.set(old,next);
    if(oldCanonical&&oldCanonical!==old)secondary.push([oldCanonical,next]);
  }
  for(const [old,next] of secondary)if(!aliases.has(old)&&!rendered.has(old))aliases.set(old,next);
  const link=value=>typeof value==='string'&&value.startsWith('#')&&aliases.has(value.slice(1))?'#'+aliases.get(value.slice(1)):value;
  const rich=value=>{if(!value||typeof value!=='object')return;if(value.link?.href)value.link.href=link(value.link.href);for(const child of Object.values(value))if(child&&typeof child==='object')rich(child)};
  for(const copy of copies){
    if(copy.props?.href)copy.props.href=link(copy.props.href);
    if(copy.props?.url)copy.props.url=link(copy.props.url);
    if(copy.props?.cardContent?.actionHref)copy.props.cardContent.actionHref=link(copy.props.cardContent.actionHref);
    if(Array.isArray(copy.props?.items))for(const item of copy.props.items){if(item?.href)item.href=link(item.href);if(item?.url)item.url=link(item.url)}
    if(copy.props?.richText)rich(copy.props.richText);
  }
}

export function opaqueContrast(foreground,background){
  const rgb=value=>{const match=String(value).match(/^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)$/);return match&&(!match[4]||Number(match[4])===1)?match.slice(1,4).map(Number):null};
  const first=rgb(foreground),second=rgb(background);if(!first||!second)return null;
  const luminance=channels=>channels.map(value=>{const srgb=value/255;return srgb<=.04045?srgb/12.92:((srgb+.055)/1.055)**2.4}).reduce((sum,value,index)=>sum+value*[.2126,.7152,.0722][index],0);
  const a=luminance(first),b=luminance(second);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}
