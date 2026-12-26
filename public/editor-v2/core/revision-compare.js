function encode(value){
 if(value===null||typeof value!=='object')return JSON.stringify(value);
 if(Array.isArray(value))return `[${value.map(encode).join(',')}]`;
 return `{${Object.keys(value).sort().map(key=>`${JSON.stringify(key)}:${encode(value[key])}`).join(',')}}`;
}

function nodeLabel(node,id){
 const name=typeof node?.name==='string'?node.name:typeof node?.props?.name==='string'?node.props.name:typeof node?.props?.text==='string'?node.props.text:'';
 return `${node?.type||'elem'}${name?` · ${name.replace(/\s+/g,' ').trim().slice(0,64)}`:''} (${id.slice(0,8)})`;
}

function categoriesFor(before,after){
 const categories=new Set();
 for(const key of new Set([...Object.keys(before||{}),...Object.keys(after||{})])){
  if(encode(before?.[key])===encode(after?.[key]))continue;
  if(key==='parentId'||key==='children'||key==='rootId')categories.add('rétegszerkezet');
  else if(key==='geometry'||key==='layout'||key==='position'||key==='size'||key==='responsive')categories.add('elrendezés');
  else if(key==='style'||key==='styles'||key==='typography'||key==='appearance')categories.add('stílus');
  else if(key==='props'){
   const oldProps=before?.props||{},newProps=after?.props||{};
   for(const prop of new Set([...Object.keys(oldProps),...Object.keys(newProps)]))if(encode(oldProps[prop])!==encode(newProps[prop])){
    if(/^(text|richText|html|content|caption|label|title|value|items|description)/i.test(prop))categories.add('tartalom');
    else if(/(style|color|background|border|shadow|font|spacing|radius|opacity)/i.test(prop))categories.add('stílus');
    else if(/(layout|position|width|height|align|gap|margin|padding|responsive|geometry|size)/i.test(prop))categories.add('elrendezés');
    else if(/(motion|animation|interaction|action|link|href|target|trigger|state)/i.test(prop))categories.add('viselkedés');
    else categories.add('beállítás');
   }
  }else if(key==='type')categories.add('elemtípus');
  else categories.add('beállítás');
 }
 return [...categories];
}

/** Read-only summary of one saved revision against the current local draft. */
export function comparePageRevisionDocuments(currentDocument,historicalDocument){
 const pageId=currentDocument?.activePageId;
 if(typeof pageId!=='string'||historicalDocument?.activePageId!==pageId||currentDocument?.siteId!==historicalDocument?.siteId)throw new Error('Az összehasonlított mentések nem ugyanahhoz az oldalhoz és webhelyhez tartoznak.');
 const current=currentDocument?.pages?.[pageId]?.nodes,prior=historicalDocument?.pages?.[pageId]?.nodes;
 if(!current||typeof current!=='object'||!prior||typeof prior!=='object')throw new Error('A kiválasztott mentés oldalrétegei nem ellenőrizhetők.');
 const currentIds=Object.keys(current),priorIds=Object.keys(prior),currentSet=new Set(currentIds),priorSet=new Set(priorIds);
 const added=currentIds.filter(id=>!priorSet.has(id)).map(id=>nodeLabel(current[id],id));
 const removed=priorIds.filter(id=>!currentSet.has(id)).map(id=>nodeLabel(prior[id],id));
 const changed=[];
 for(const id of currentIds){if(!priorSet.has(id))continue;const categories=categoriesFor(prior[id],current[id]);if(categories.length)changed.push({label:nodeLabel(current[id],id),categories});}
 return {currentCount:currentIds.length,historicalCount:priorIds.length,added,removed,changed};
}
