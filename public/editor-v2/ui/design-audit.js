import {pageRouteCatalogFeedback} from '../core/page-reference-usages.js?v=20261231-stable-route-catalog-v4';
import {auditPageDesign} from '../core/design-audit.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&rive=v1&authored-breakpoints=v1&slot-overrides=v27';

const LABELS=Object.freeze({error:'Hiba',warning:'Figyelmeztetés',info:'Tájékoztatás'});
const DEVICES=Object.freeze({desktop:'Asztali',tablet:'Tablet',mobile:'Mobil'});
const el=(tag,text,className)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node};

/** A standalone, manual-refresh analysis panel; callers own the editor jump
 * lifecycle, selection draft guards and the enclosing panel/modal mechanics. */
export function createDesignAuditPanel({getPage=()=>null,getPageCatalog=null,getViewportWidths=()=>undefined,getFormReadiness=null,onCompare=null,onJump=()=>false}={}){
  const element=el('section',undefined,'design-audit');element.id='designAudit';element.setAttribute('aria-label','Design Check – oldalellenőrzés');
  const heading=el('h3','Design Check – oldalellenőrzés');
  const help=el('p','Az aktuális piszkozat helyi, csak olvasó modellvizsgálata. Nem ellenőrzi a külső URL-eket, a valódi betöltést vagy minden akadálymentességi feltételt; nem ment és nem publikál.','design-audit-help');
  const controls=el('div',undefined,'design-audit-controls');
  const refreshButton=el('button','Újraellenőrzés','design-audit-refresh');refreshButton.type='button';
  const filterLabel=el('label','Súlyosság');
  const filter=el('select');filter.id='designAuditSeverity';filterLabel.htmlFor=filter.id;
  for(const [value,text] of [['all','Minden találat'],...Object.entries(LABELS)]){const option=el('option',text);option.value=value;filter.append(option)}
  controls.append(refreshButton,filterLabel,filter);
  if(typeof onCompare==='function'){const compare=el('button','Vászon és mentett előnézet összevetése','design-audit-refresh');compare.type='button';compare.onclick=onCompare;controls.append(compare)}
  const status=el('p','Ellenőrzés még nem futott.','design-audit-status');status.id='designAuditStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.setAttribute('aria-atomic','true');
  const list=el('ul',undefined,'design-audit-list');list.id='designAuditResults';list.setAttribute('aria-label','Oldalellenőrzési találatok');
  const note=el('p','','design-audit-note');
  let current=null,currentPageId=null,refreshSequence=0,catalogFeedback='';
  function renderRows(){
    list.replaceChildren();if(!current)return;
    const selected=filter.value;
    const visible=current.issues.filter(issue=>selected==='all'||issue.severity===selected);
    for(const issue of visible){
      const item=el('li',undefined,'design-audit-issue');item.dataset.severity=issue.severity;
      const level=el('strong',LABELS[issue.severity]||'','design-audit-severity');
      const name=el('span',issue.name,'design-audit-name');
      const title=el('div',undefined,'design-audit-issue-title');title.append(level,name);
      item.append(title,el('p',issue.message,'design-audit-message'));
      if(issue.devices.length)item.append(el('small',issue.devices.map(device=>DEVICES[device]||device).join(' · '),'design-audit-devices'));
      if(issue.nodeId){
        const issuePageId=currentPageId;
        const jump=el('button','Ugrás az elemhez','design-audit-jump');jump.type='button';
        jump.setAttribute('aria-label',`Ugrás az elemhez: ${issue.name}`);
        jump.addEventListener('click',()=>{
          const live=getPage();
          if(live?.id!==issuePageId||!Object.hasOwn(live?.nodes??{},issue.nodeId)){void refresh().then(()=>{status.textContent+=' A kijelölt találat már nem érhető el. Ellenőrizd a friss listát.'});return}
          try{
            const result=onJump(issue.nodeId,issue);
            if(result===false)status.textContent+=' Az elemhez most nem lehet ugrani.';
          }catch{status.textContent+=' Az elemhez nem sikerült ugrani.'}
        });
        item.append(jump);
      }
      list.append(item);
    }
    const count=current.counts;status.textContent=`${current.checkedNodeCount} réteg ellenőrizve. ${count.error} hiba, ${count.warning} figyelmeztetés, ${count.info} tájékoztatás. ${visible.length} találat megjelenítve.`;
    const messages=[];
    if(!current.complete){messages.push('Részleges vizsgálat.');if(catalogFeedback)messages.push(catalogFeedback);}
    if(current.truncated)messages.push('A találatlista méretkorlát miatt rövidített.');
    if(!visible.length)messages.push(current.complete&&!current.truncated?'Nincs találat a kiválasztott szűrőben.':'A megjelenített részjelentésben nincs ilyen találat.');
    note.textContent=messages.join(' ');note.hidden=!messages.length;
  }
  async function refresh(){
    const page=getPage(),pageId=page?.id??null,request=++refreshSequence;current=null;currentPageId=pageId;catalogFeedback='';list.replaceChildren();list.setAttribute('aria-busy','true');note.hidden=true;
    status.textContent=typeof getPageCatalog==='function'?'A tenant friss oldalmodelljei töltődnek az útvonal-ellenőrzéshez.':'Az oldalmodell ellenőrzése folyamatban.';
    let pageCatalog=null,freshFeedback='';
    if(typeof getPageCatalog==='function')try{pageCatalog=await getPageCatalog()}catch(error){pageCatalog=[];freshFeedback=pageRouteCatalogFeedback(error)}
    if(request!==refreshSequence)return null;catalogFeedback=freshFeedback;
    if(getPage()?.id!==pageId){list.removeAttribute('aria-busy');status.textContent='Az aktív oldal az ellenőrzés közben megváltozott. Indítsd újra az ellenőrzést.';return null}
    try{current=auditPageDesign(getPage(),{viewportWidths:getViewportWidths(),getFormReadiness,pageCatalog});renderRows();return current}
    catch{current=null;list.replaceChildren();note.hidden=true;status.textContent='Az oldalellenőrzés nem futtatható. A piszkozat változatlan.';return null}
    finally{if(request===refreshSequence)list.removeAttribute('aria-busy')}
  }
  refreshButton.addEventListener('click',refresh);filter.addEventListener('change',renderRows);
  element.append(heading,help,controls,status,note,list);
  return {element,refresh};
}
