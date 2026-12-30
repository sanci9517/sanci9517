// Lookup-only shortcuts for the authenticated person's three named libraries.
// IDs never dereference another account or site, and no preset value is stored.
export const MAX_NAMED_PRESET_FAVORITES=32,MAX_NAMED_PRESET_RECENTS=12;
const idPattern=/^(?:property|style|responsive-style|layout)-[a-z0-9][a-z0-9-]{0,47}$/;
export function isValidNamedPresetShortcutIds(value,max){
 return Array.isArray(value)&&value.length<=max&&Reflect.ownKeys(value).length===value.length+1&&value.every(id=>typeof id==='string'&&idPattern.test(id))&&Array.from({length:value.length},(_,i)=>Object.hasOwn(value,i)).every(Boolean)&&new Set(value).size===value.length;
}
export const normalizeNamedPresetShortcutIds=(value,max)=>isValidNamedPresetShortcutIds(value,max)?[...value]:[];
export function toggleNamedPresetFavorite(ids,id){if(!isValidNamedPresetShortcutIds(ids,MAX_NAMED_PRESET_FAVORITES)||typeof id!=='string'||!idPattern.test(id))throw Error('Érvénytelen mintakedvenc.');if(ids.includes(id))return ids.filter(x=>x!==id);if(ids.length>=MAX_NAMED_PRESET_FAVORITES)throw Error('A mintakedvencek listája megtelt.');return [...ids,id]}
export function recordNamedPresetRecent(ids,id){if(!isValidNamedPresetShortcutIds(ids,MAX_NAMED_PRESET_RECENTS)||typeof id!=='string'||!idPattern.test(id))throw Error('Érvénytelen mintaazonosító.');return [id,...ids.filter(x=>x!==id)].slice(0,MAX_NAMED_PRESET_RECENTS)}
const fold=value=>String(value??'').normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase('hu-HU').trim();
export function buildNamedPresetCatalog({properties=[],styles=[],responsive=[],layouts=[],groupLabel=()=>'',favorites=[],recents=[],query='',kind='all',sort='library',favoriteOnly=false}={}){
 const entries=[];
 for(const item of properties){if(!item||!idPattern.test(item.id)||typeof item.label!=='string')continue;entries.push({id:item.id,label:item.label,kind:'property',detail:groupLabel(item.group)||'Tulajdonságcsoport',count:item.entries?.length??0})}
 for(const item of styles){if(!item||!idPattern.test(item.id)||typeof item.label!=='string')continue;entries.push({id:item.id,label:item.label,kind:'style',detail:'Megjelenés',count:item.entries?.length??0})}
 for(const item of responsive){if(!item||!idPattern.test(item.id)||typeof item.label!=='string')continue;entries.push({id:item.id,label:item.label,kind:'responsive',detail:'Eltérő töréspontok',count:item.scopes?.length??0})}
 for(const item of layouts){if(!item||!idPattern.test(item.id)||typeof item.label!=='string')continue;entries.push({id:item.id,label:item.label,kind:'layout',detail:'Elrendezés',count:item.scopes?.length??0})}
 const seen=new Set(),words=fold(query).split(/\s+/).filter(Boolean);const rows=entries.filter(item=>!seen.has(item.id)&&seen.add(item.id)).map((item,index)=>({...item,index,favorite:favorites.includes(item.id),recent:recents.indexOf(item.id)}));
 const filtered=rows.filter(item=>(kind==='all'||item.kind===kind)&&(!favoriteOnly||item.favorite)&&words.every(word=>fold(item.label+' '+item.detail).includes(word)));
 if(sort==='name')filtered.sort((a,b)=>a.label.localeCompare(b.label,'hu')||a.index-b.index);
 else if(sort==='recent')filtered.sort((a,b)=>(a.recent<0?Infinity:a.recent)-(b.recent<0?Infinity:b.recent)||a.index-b.index);
 else if(sort==='favorites')filtered.sort((a,b)=>Number(b.favorite)-Number(a.favorite)||a.index-b.index);
 return {total:rows.length,rows:filtered.map(({index,...row})=>row)};
}
