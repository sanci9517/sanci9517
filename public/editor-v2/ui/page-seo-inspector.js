import {PAGE_VIEW_TRANSITIONS,normalizePageViewTransition} from '../core/page-view-transition.js?v=20261222-res013-font-registry-v2&yts=z';
import {normalizeOpenGraphMetadata,SEO_METADATA_LIMITS} from '../core/seo-metadata.js';

const el=(tag,text,className)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node};

export function renderPageSeoInspector(page,{onChange=()=>{},onTransition=()=>{},disabled=false}={}){
 const section=el('section',undefined,'inspector-group page-seo-inspector');
 const heading=el('div',undefined,'inspector-group-title');heading.append(el('strong','SEO és megosztás'),el('small','Oldalszintű beállítások'));section.append(heading);
 const help=el('p','Az oldal címe és leírása az alapérték. A megosztási mezők csak a közösségi kártyát írják felül; a cím, URL, canonical és publikálás külön kezelődik.','page-seo-help');section.append(help);
 let current;try{current=normalizeOpenGraphMetadata(page?.metadata?.openGraph||{})}catch{current={}}
 const field=(key,label,max,multiline)=>{
  const wrap=el('label',undefined,'field typed-inspector-field');wrap.dataset.propertyId='page.seo.'+key;
  const caption=el('span',label),input=el(multiline?'textarea':'input');input.value=current[key]||'';input.maxLength=max;input.disabled=disabled;input.setAttribute('aria-label',label);input.dataset.pageSeoKey=key;wrap.append(caption,input);
  const count=el('small',`${input.value.length}/${max}`,'page-seo-count');count.setAttribute('aria-live','polite');wrap.append(count);
  input.oninput=()=>{count.textContent=`${input.value.length}/${max}`};
  input.onchange=()=>{try{const next=normalizeOpenGraphMetadata({...current,[key]:input.value});if(JSON.stringify(next)===JSON.stringify(current))return;current=next;onChange(current)}catch(error){input.setCustomValidity(error.message);input.reportValidity();input.setCustomValidity('')}};
  return wrap;
 };
 section.append(field('title','Megosztási cím',SEO_METADATA_LIMITS.title,false),field('description','Megosztási leírás',SEO_METADATA_LIMITS.description,true));
 const row=el('label',undefined,'field typed-inspector-field');row.dataset.propertyId='page.view-transition';
 const caption=el('span','Oldalváltási effekt'),select=el('select');select.disabled=disabled;select.setAttribute('aria-label','Oldalváltási effekt');
 for(const [key,label] of Object.entries(PAGE_VIEW_TRANSITIONS)){const option=el('option',label);option.value=key;select.append(option)}
 try{select.value=normalizePageViewTransition(page?.metadata?.viewTransition)}catch{select.value='none'}
 select.onchange=()=>onTransition(normalizePageViewTransition(select.value));
 row.append(caption,select,el('small','A publikált, azonos Creator-webhely menüjében; mindkét oldalnak engedélyeznie kell.','page-seo-help'));section.append(row);
 return section;
}
