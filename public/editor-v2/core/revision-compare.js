function encode(value){
 if(value===null||typeof value!=='object')return JSON.stringify(value);
 if(Array.isArray(value))return `[${value.map(encode).join(',')}]`;
 return `{${Object.keys(value).sort().map(key=>`${JSON.stringify(key)}:${encode(value[key])}`).join(',')}}`;
}

function nodeLabel(node,id){
 const name=typeof node?.name==='string'?node.name:typeof node?.props?.name==='string'?node.props.name:typeof node?.props?.text==='string'?node.props.text:'';
 return `${node?.type||'elem'}${name?` · ${name.replace(/\s+/g,' ').trim().slice(0,64)}`:''} (${id.slice(0,8)})`;
}

function categoryForKey(key){
 if(key==='parentId'||key==='children'||key==='rootId')return 'rétegszerkezet';
 if(/^(geometry|layout|position|size|container|grid|flex)/i.test(key))return 'elrendezés';
 if(/^(responsive|visibility|breakpoint|desktop|tablet|mobile)/i.test(key))return 'reszponzív';
 if(/^(motion|animation|transition|keyframes|duration|easing|delay|iterations|fillMode|direction|timing)/i.test(key))return 'mozgás';
 if(/^(interaction|action|link|href|target|trigger|state|event)/i.test(key))return 'viselkedés';
 if(/^(source|src|media|asset|upload|resource|poster|thumbnail|video|audio|url|fontAsset|fontSource)/i.test(key))return 'forrás';
 if(/^(style|styles|typography|appearance|theme|tokens|color|background|border|shadow|font|spacing|radius|opacity)/i.test(key))return 'stílus';
 if(/^(text|richText|html|content|caption|label|title|value|items|description|slug|metadata|seo)/i.test(key))return 'tartalom';
 return 'beállítás';
}

function categoriesFor(before,after,excluded=new Set()){
 const categories=new Set();
 for(const key of new Set([...Object.keys(before||{}),...Object.keys(after||{})])){
  if(excluded.has(key))continue;
  if(encode(before?.[key])===encode(after?.[key]))continue;
  if(key==='props'){
   const oldProps=before?.props||{},newProps=after?.props||{};
   for(const prop of new Set([...Object.keys(oldProps),...Object.keys(newProps)]))if(encode(oldProps[prop])!==encode(newProps[prop])){
    categories.add(categoryForKey(prop));
   }
  }else if(key==='type')categories.add('elemtípus');
  else categories.add(categoryForKey(key));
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
 const addedIds=currentIds.filter(id=>!priorSet.has(id)),removedIds=priorIds.filter(id=>!currentSet.has(id));
 const added=addedIds.map(id=>nodeLabel(current[id],id));
 const removed=removedIds.map(id=>nodeLabel(prior[id],id));
 const changed=[];
 for(const id of currentIds){if(!priorSet.has(id))continue;const categories=categoriesFor(prior[id],current[id]);if(categories.length)changed.push({id,label:nodeLabel(current[id],id),categories});}
 const pageChanges=categoriesFor(currentDocument.pages[pageId],historicalDocument.pages[pageId],new Set(['id','revision','nodes']));
 const documentChanges=categoriesFor(currentDocument,historicalDocument,new Set(['type','schemaVersion','siteId','activePageId','revision','pages']));
 return {currentCount:currentIds.length,historicalCount:priorIds.length,added,removed,changed,addedIds,removedIds,changedIds:changed.map(item=>item.id),pageChanges:pageChanges.length?[{label:'Oldal beállításai',categories:pageChanges}]:[],documentChanges:documentChanges.length?[{label:'Dokumentum beállításai',categories:documentChanges}]:[]};
}
