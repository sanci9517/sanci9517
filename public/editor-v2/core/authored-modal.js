/* An authored informational modal. Reuse the Editor command palette's native
 * dialog mechanism and the accessible title/focus pattern reviewed in React
 * Aria useDialog (Apache-2.0). No React dependency or third-party code copied.
 * The browser handles the top layer, background inertness and modal focus scope.
 */
import {DIALOG_MOTION_LABELS,isDialogMotionName} from './motion-style.js?v=20261225-native-dialog-v1&yts=b';
const DEFAULTS=Object.freeze({
 triggerText:'Részletek megnyitása',
 title:'Információ',
 description:'Ide írd a felugró ablak tartalmát.',
 closeText:'Bezárás',
 linkText:'',
 href:'',
 dialogMotion:'none'
});
const LIMITS=Object.freeze({triggerText:160,title:160,description:4000,closeText:160,linkText:160});
const asText=value=>typeof value==='string'?value:typeof value==='number'&&Number.isFinite(value)?String(value):'';
const trimmed=value=>asText(value).trim();
const textValid=(value,key)=>Boolean(trimmed(value))&&asText(value).length<=LIMITS[key];

export function modalFields(field){
 return {modal:[
  field('triggerText','Nyitógomb felirata','text',{max:LIMITS.triggerText,help:'A felugró ablakot a látogató ezzel a gombbal nyitja meg.'}),
  field('title','Ablak címe','text',{max:LIMITS.title}),
  field('description','Ablak tartalma','textarea',{max:LIMITS.description,help:'Egyszerű szöveg, a sortörések megmaradnak. HTML vagy szkript nem futtatható.'}),
  field('closeText','Bezárógomb felirata','text',{max:LIMITS.closeText}),
  field('linkText','Opcionális hivatkozás felirata','text',{max:LIMITS.linkText}),
  field('href','Opcionális hivatkozás','url',{help:'Belső útvonal, #azonosító vagy ellenőrzött külső hivatkozás. A felirat és a cél együtt szükséges.'}),
  field('dialogMotion','Ablak animációja','select',{options:DIALOG_MOTION_LABELS,help:'A biztonságos előnézetben és a látogatói oldalon valódi nyitásra és bezárásra mozog. A bezárás, fókusz és billentyűzet azonnali; csökkentett mozgásnál nincs effekt.'})
 ]};
}
export function modalDefaults(type){return type==='modal'?{...DEFAULTS}:{};}

export function modalIssue(type,p,{safeHref,hasText}={}){
 if(type!=='modal')return null;
 const fields=[['triggerText','Adj meg feliratot a nyitógombhoz.'],['title','Adj meg egy érthető címet a felugró ablaknak.'],['description','Adj meg tartalmat a felugró ablakhoz.'],['closeText','Adj meg feliratot a bezárógombhoz.']];
 for(const [field,message] of fields)if(!hasText?.(p?.[field])||!textValid(p?.[field],field))return {field,message};
 const href=typeof p?.href==='string'?p.href.trim():'';
 const label=trimmed(p?.linkText);
 // Both fields are optional together, not individually. Never expose a
 // label-less or invalid destination as a focusable public action.
 if(href||label||(![undefined,null,''].includes(p?.href)&&typeof p.href!=='string')){
  if(!textValid(p?.linkText,'linkText'))return {field:'linkText',message:'Adj meg látható feliratot a hivatkozáshoz.'};
  if(!href||!safeHref?.(href))return {field:'href',message:'Adj meg érvényes hivatkozási célt.'};
 }
 return null;
}

export function modalHtml(node,p,{esc,safeHref,id,editor=false}){
 if(node?.type!=='modal')return null;
 const config=p??{};
 const issue=modalIssue('modal',config,{safeHref,hasText:value=>Boolean(trimmed(value))});
 const trigger=textValid(config.triggerText,'triggerText')?trimmed(config.triggerText):DEFAULTS.triggerText;
 // A design canvas is a selection/editing surface, not a browsing surface.
 // Do not put an active modal into the editor top layer. The separately opened
 // Safe Preview and visitor page use the actual native dialog instead.
 if(editor)return `<div class="creator-modal creator-modal-preview" data-creator-modal-preview="1"><span class="creator-modal-trigger" title="A felugró ablak a biztonságos előnézetben nyitható meg.">${esc(trigger)}</span>${issue?`<small class="creator-modal-preview-issue">${esc(issue.message)}</small>`:''}</div>`;
 if(issue)return '<span class="creator-modal-unavailable">Ez a felugró ablak nem érhető el.</span>';
 const dialogId=`${id}-modal`,titleId=`${dialogId}-title`,descriptionId=`${dialogId}-description`;
 const destination=safeHref(config.href),description=asText(config.description),actionLabel=trimmed(config.linkText);
 const longDescription=description.length>320||description.split('\n').length>5;
 const describedBy=longDescription?'':` aria-describedby="${esc(descriptionId)}"`;
 const titleFocus=longDescription?' tabindex="-1" autofocus':'';
 const closeFocus=longDescription?'':' autofocus';
 const motion=isDialogMotionName(config.dialogMotion)&&config.dialogMotion!=='none'?` data-creator-modal-motion="${config.dialogMotion}"`:'';
 const link=destination&&actionLabel?`<a class="creator-modal-link" href="${esc(destination)}" data-creator-modal-link>${esc(actionLabel)}</a>`:'';
 return `<div class="creator-modal" data-creator-modal><button type="button" class="creator-modal-trigger" data-creator-modal-open aria-haspopup="dialog" aria-controls="${esc(dialogId)}" aria-expanded="false">${esc(trigger)}</button><dialog class="creator-modal-dialog" id="${esc(dialogId)}" aria-labelledby="${esc(titleId)}"${describedBy}${motion}><div class="creator-modal-inner"><h2 id="${esc(titleId)}" class="creator-modal-title"${titleFocus}>${esc(trimmed(config.title))}</h2><p id="${esc(descriptionId)}" class="creator-modal-description">${esc(description)}</p><div class="creator-modal-actions">${link}<button type="button" class="creator-modal-close" data-creator-modal-close${closeFocus}>${esc(trimmed(config.closeText))}</button></div></div></dialog></div>`;
}

const activated=new WeakSet();
export function activateModalContent(root){
 if(!root?.querySelectorAll)return;
 const hosts=[...(root.matches?.('[data-creator-modal]')?[root]:[]),...root.querySelectorAll('[data-creator-modal]')];
 for(const host of hosts){
  if(activated.has(host))continue;
  const trigger=host.querySelector('[data-creator-modal-open]'),dialog=host.querySelector('dialog.creator-modal-dialog'),closeButton=dialog?.querySelector('[data-creator-modal-close]');
  if(!trigger||!dialog||!closeButton)continue;
  activated.add(host);
  const doc=host.ownerDocument;
  const initialFocus=dialog.querySelector('[autofocus]')||closeButton;
  const supported=typeof dialog.showModal==='function'&&typeof dialog.close==='function';
  if(!supported){
   // Accessible, non-modal inline fallback. No simulated focus trap or false
   // aria-modal on browsers that don't implement the native HTML dialog.
   dialog.dataset.creatorModalInline='1';dialog.setAttribute('role','region');
   trigger.removeAttribute('aria-haspopup');
  }
  // Only enhance actual native dialogs supporting inert. A closed exiting
  // dialog retains a cosmetic top-layer transition, never a focusable control.
  const animated=supported&&isDialogMotionName(dialog.dataset.creatorModalMotion)&&dialog.dataset.creatorModalMotion!=='none'&&'inert' in dialog;
  if(animated){dialog.dataset.creatorModalMotionReady='1';dialog.inert=true;dialog.setAttribute('aria-hidden','true');}
  const isOpen=()=>dialog.hasAttribute('open');
  const restoreFocus=()=>{
   if(isOpen())return;if(animated)dialog.inert=true;trigger.setAttribute('aria-expanded','false');
   const focused=doc.activeElement;
   // Native dialog already restores the invoking element. Handle browsers
   // that leave focus behind in a closed element, without overriding focus
   // independently moved to an anchor or another user control.
   if(trigger.isConnected&&(!focused||focused===doc.body||focused===doc.documentElement||dialog.contains(focused)))trigger.focus({preventScroll:true});
   if(animated)dialog.setAttribute('aria-hidden','true');
  };
  const close=()=>{
   if(!isOpen())return;
   if(supported){dialog.close();if(animated)restoreFocus();}
   else{dialog.removeAttribute('open');restoreFocus();}
   trigger.setAttribute('aria-expanded','false');
  };
  trigger.addEventListener('click',()=>{
   if(isOpen()||!host.isConnected)return;
   // Avoid accidental stacking or stealing focus from another native dialog.
   if(supported&&Array.from(doc.querySelectorAll('dialog[open]')).some(other=>other!==dialog))return;
   if(supported){if(animated){dialog.inert=false;dialog.removeAttribute('aria-hidden');}try{dialog.showModal();}catch{if(animated){dialog.inert=true;dialog.setAttribute('aria-hidden','true');}return;}}
   else dialog.setAttribute('open','');
   trigger.setAttribute('aria-expanded','true');
   // Native autofocus is the preferred initial focus, with explicit fallback
   // for browsers that leave it on the dialog/root. No custom Tab handling.
   if(doc.activeElement!==initialFocus)initialFocus.focus({preventScroll:true});
   if(initialFocus!==closeButton)dialog.scrollTop=0;
  });
  closeButton.addEventListener('click',close);
  dialog.addEventListener('close',restoreFocus);
  if(animated)dialog.addEventListener('cancel',event=>{if(isOpen()){event.preventDefault();close();}});
  if(!supported)dialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();}});
  // Clicking a same-page anchor (or another normal same-tab destination)
  // closes the modal before the actual safe navigation. Modifier clicks are
  // left untouched so the visitor can open a destination in another tab.
  dialog.querySelector('[data-creator-modal-link]')?.addEventListener('click',event=>{
   if(event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey&&!event.defaultPrevented)close();
  });
 }
}
