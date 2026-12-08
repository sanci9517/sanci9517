/* Resolve an already revalidated, typed navigation target against the rendered
 * Inspector. No CSS selector from persisted JSON or arbitrary URL is executed. */
const unique=(values)=>values.length===1?values[0]:null;
const directChildren=(root,predicate)=>[...root.children].filter(predicate);
const keyed=(root,fieldKind,key)=>{
  const attribute=fieldKind==='inspectorKey'?'data-inspector-key':fieldKind==='propertyId'?'data-property-id':null;
  if(!attribute||typeof key!=='string')return null;
  return unique([...root.querySelectorAll(`[${attribute}]`)].filter(field=>field.getAttribute(attribute)===key));
};
export function findMediaReferenceInspectorField(inspector,target){
  const route=target?.route;
  if(!inspector||!route||typeof target.nodeId!=='string')return null;
  let scope=inspector;
  if(route.rowKind){
    if(!Number.isSafeInteger(route.rowIndex)||route.rowIndex<0||route.rowIndex>=40)return null;
    if(route.rowKind==='authored'){
      const view=unique([...inspector.querySelectorAll('.element-content-controls')].filter(el=>el.dataset.nodeId===target.nodeId));
      if(!view)return null;
      const repeater=unique([...view.querySelectorAll('.content-repeater')].filter(el=>el.dataset.contentKey==='items'));
      if(!repeater)return null;
      scope=directChildren(repeater,el=>el.tagName==='FIELDSET')[route.rowIndex];
    }else if(route.rowKind==='structured'){
      const view=unique([...inspector.querySelectorAll('.structured-inspector')].filter(el=>el.dataset.nodeId===target.nodeId));
      if(!view)return null;
      scope=directChildren(view,el=>el.classList.contains('structured-item'))[route.rowIndex];
    }else return null;
  }
  return scope?keyed(scope,route.fieldKind,route.key):null;
}
function revealAncestors(inspector,field){
  for(let parent=field;parent&&parent!==inspector;parent=parent.parentElement){
    if(parent.tagName==='DETAILS')parent.open=true;
    if(parent.classList.contains('inspector-group')){
      parent.hidden=false;
      const heading=parent.querySelector(':scope > .inspector-group-title');
      if(!parent.classList.contains('is-open')){
        if(heading?.getAttribute('role')==='button')heading.click();
        if(!parent.classList.contains('is-open')){parent.classList.add('is-open');heading?.setAttribute('aria-expanded','true');}
      }
    }
  }
}
/** Reveal the exact typed media field. Focus the picker opener, never an
 * adjacent remove/reset button. Locked fields are scrolled/focused read-only.
 * Call after opening the panel, clearing Inspector filters and rendering the
 * matching node/device. A missing or ambiguous control fails closed. */
export function focusMediaReferenceInspectorField(inspector,target){
  const field=findMediaReferenceInspectorField(inspector,target);
  if(!field||!field.isConnected)return {found:false,focused:false,exact:false};
  revealAncestors(inspector,field);
  if(!field.getClientRects().length)return {found:false,focused:false,exact:false};
  const picker=field.matches('.editor-media-picker')?field:field.querySelector('.editor-media-picker');
  const inputSelector='input:not([type=hidden]):not(:disabled), textarea:not(:disabled), select:not(:disabled)';
  const preferred=picker?picker.querySelector('button[aria-controls]:not(:disabled)'):
    field.matches(inputSelector)?field:field.querySelector(inputSelector);
  const control=preferred?.getClientRects().length?preferred:field;
  // When the underlying value is read-only, focus a non-actionable field (or
  // its closest label) rather than the disabled native input itself.
  const focusTarget=control.matches(':disabled')?(field.closest('label,.field,.typed-inspector-field')||field.parentElement):control;
  if(focusTarget===field||focusTarget!==preferred)focusTarget.tabIndex=-1;
  focusTarget.focus({preventScroll:true});
  field.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  return {found:true,focused:field.ownerDocument.activeElement===focusTarget,exact:target.route.exact===true};
}
