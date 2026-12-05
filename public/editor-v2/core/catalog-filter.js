/* Native, bounded category filtering of authored section/grid children.
 * No generated product data, external requests or executable author markup.
 * The Canvas leaves all children visible so every layer is still editable. */
const containers=new Set(['section','grid']);
const label=value=>typeof value==='string'?value.trim().slice(0,80):'';
const stateByRoot=new WeakMap();
export function catalogFilterFields(field){
 return [
  field('filterEnabled','Kategóriaszűrő bekapcsolása','boolean',{help:'A közvetlen gyermek szekciók és rácsok kategóriája alapján szűr. A vásznon minden elem szerkeszthető marad.'}),
  field('filterCategory','Kategória a szülő szűrőjében','text',{max:80,help:'Azonos kategóriájú közvetlen gyermekek együtt jelennek meg. Üresen a gyermek mindig látható.'}),
  field('filterLabel','Szűrő akadálymentes neve','text',{max:80}),
  field('filterAllLabel','Összes elem gomb felirata','text',{max:80})
 ];
}
export function catalogFilterAttributes(node){
 if(!containers.has(node?.type)||node?.metadata?.contentVersion!==1)return {};
 const p=node.props||{},category=label(p.filterCategory);
 return {...(category?{'data-catalog-category':category}:{}),...(p.filterEnabled===true?{'data-catalog-filter':'1'}:{})};
}
export function catalogFilterMarkup(node,{editor,esc,childrenHtml=''}){
 if(!containers.has(node?.type)||node.props?.filterEnabled!==true)return childrenHtml;
 const name=label(node.props.filterLabel)||'Kategóriák',all=label(node.props.filterAllLabel)||'Mind';
 const controls=editor
  ? '<p class="creator-catalog-filter-note">Kategóriaszűrő · a szerkesztőben minden gyermek látható. A kategóriát a gyermek Tartalom paneljén állítsd be.</p>'
  : `<div class="creator-catalog-filter" data-catalog-controls role="group" aria-label="${esc(name)}" data-all-label="${esc(all)}" hidden><div data-catalog-buttons></div><p data-catalog-count role="status" aria-live="polite"></p></div>`;
 return controls+childrenHtml;
}
export function activateCatalogFilters(root){
 if(!root?.querySelectorAll)return;
 const previous=stateByRoot.get(root)||new Map(),current=new Map();
 for(const container of root.querySelectorAll('[data-catalog-filter="1"]')){
  const id=container.dataset.nodeId;
  const controls=[...container.children].find(el=>el.hasAttribute('data-catalog-controls'));
  if(!id||!controls)continue;
  const before=previous.get(id);
  if(before?.container===container){current.set(id,before);continue}
  const children=[...container.children].filter(el=>el.hasAttribute('data-catalog-category')&&el.hasAttribute('data-node-id'));
  const buttons=controls.querySelector('[data-catalog-buttons]'),count=controls.querySelector('[data-catalog-count]');
  const names=[...new Set(children.map(el=>el.dataset.catalogCategory).filter(Boolean))].slice(0,40);
  if(!buttons||!count||!names.length)continue;
  let active=names.includes(before?.active)?before.active:'';
  const options=['',...names],doc=root.ownerDocument;
  const record={container,get active(){return active}};
  const update=value=>{
   active=value;
   let shown=0;
   for(const child of children){
    const visible=!active||child.dataset.catalogCategory===active;
    child.toggleAttribute('data-catalog-filter-hidden',!visible);
    if(visible)shown++;
   }
   for(const [index,button] of [...buttons.children].entries())button.setAttribute('aria-pressed',String(options[index]===active));
   count.textContent=`${shown} / ${children.length} elem`;
  };
  buttons.replaceChildren(...options.map(value=>{
   const button=doc.createElement('button');button.type='button';
   button.textContent=value||controls.dataset.allLabel||'Mind';
   button.addEventListener('click',()=>update(value));
   return button;
  }));
  controls.hidden=false;update(active);current.set(id,record);
 }
 stateByRoot.set(root,current);
}
