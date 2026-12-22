import { PAGE_ACTIONS, PAGE_ACTION_EVENTS, PAGE_ACTION_TIMER_DELAYS_MS, normalizePageInteractions, pageActionEventsForSource, pageActionAnchorForTarget, DISCLOSURE_GROUP_ACTIONS, canTargetDisclosureGroup, PAGE_ACTION_MAX_PER_NODE, PAGE_STEP_WAIT_MS, pageStepConditions, PAGE_VISIBILITY_ACTIONS, canTargetPageVisibility } from '../core/page-interactions.js?v=20261222-res013-font-registry-v2';

const ACTION_OPTIONS = Object.freeze(Object.entries(PAGE_ACTIONS).map(([id, definition]) => Object.freeze([id, definition.label])));
const EVENT_OPTIONS = Object.freeze([
  ['click', 'Kattintás'],
  ['focus', 'Fókuszba kerülés'],
  ['hover', 'Egér/toll fölé lépés (billentyűzettel is aktiválható)'],
  ['load', 'Oldal betöltése'],
  ['timer', 'Időzítve'],
  ['submit', 'Űrlap beküldése']
]);
const DELAY_OPTIONS = Object.freeze(PAGE_ACTION_TIMER_DELAYS_MS.map(value => [String(value), `${value / 1000} másodperc`]));
const plainLabel = value => typeof value === 'string' ? value.trim() : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
const labelFor = node => {
  const type = plainLabel(node?.type) || 'ismeretlen';
  return `${(plainLabel(node?.name) || type).slice(0, 80)} · ${type}`;
};
const itemLabel = (node, index) => {
  const item = node?.props?.items?.[index];
  if (node?.type === 'carousel') return (plainLabel(item?.caption) || plainLabel(item?.alt) || `Dia ${index + 1}`).slice(0, 100);
  return (plainLabel(item?.title) || `${node?.type === 'tabs' ? 'Fül' : 'Rész'} ${index + 1}`).slice(0, 100);
};

function select(label, options, value) {
  const wrap = document.createElement('label');
  wrap.className = 'content-schema-field page-interaction-field';
  wrap.dataset.pageInteractionField = label;
  const caption = document.createElement('span');
  caption.textContent = label;
  const input = document.createElement('select');
  input.setAttribute('aria-label', label);
  for (const [optionValue, optionLabel] of options) {
    const option = document.createElement('option');
    option.value = optionValue;
    option.textContent = optionLabel;
    input.append(option);
  }
  input.value = value;
  wrap.append(caption, input);
  return { wrap, input };
}

// Sequence mode is explicit; existing single-event fields remain unchanged.
// All edits pass the canonical normalizer before an atomic Page Model write.
function renderClickSequenceEditor(section,node,nodes,candidates,apply,disabled,initial){
 const box=document.createElement('div');box.className='page-action-sequence';box.dataset.pageActionSequenceEditor='1';section.append(box);
 const event=node.type==='form'?'submit':'click';
 let baseline=initial.map(record=>({...record})),draft=baseline.map(record=>({...record}));
 const render=()=>{
  box.replaceChildren();
  const heading=document.createElement('h4');heading.textContent=event==='submit'?'Sikeres űrlapbeküldés műveletsora':'Kattintási műveletsor';box.append(heading);
  const hint=document.createElement('p');hint.className='content-field-help';hint.textContent='Legfeljebb öt művelet, külön célokra, sorrendben. Az ugrás csak az utolsó lépés lehet. A lépések előtt összesen legfeljebb 10 másodperc várakozás állítható be. A feltétel nem teljesülésekor a lépés kimarad. Alkalmazás után a kiváltó esemény futtatja a lépéseket; futási hiba esetén megáll. Űrlapnál csak sikeresen fogadott beküldés után.';box.append(hint);
  const error=document.createElement('p');error.className='property-validation';error.setAttribute('role','alert');box.append(error);
  const pending=document.createElement('p');pending.className='property-validation';pending.dataset.sequencePending='1';pending.setAttribute('role','status');
  pending.textContent=JSON.stringify(draft)!==JSON.stringify(baseline)?'A műveletsor még nincs alkalmazva. Alkalmazd vagy vond vissza a módosítást.':'';
  box.append(pending);
  const button=(label,action,handler,locked=false)=>{const el=document.createElement('button');el.type='button';el.textContent=label;el.dataset.sequenceAction=action;el.disabled=disabled||locked;el.onclick=()=>{if(!el.disabled)handler()};return el};
  const options=ACTION_OPTIONS.filter(([action])=>pageActionEventsForSource(node,action).includes(event));
  const targetsFor=(action,index)=>{
   const def=PAGE_ACTIONS[action];if(!def)return [];
   return candidates.filter(target=>(target.metadata?.contentVersion===1||action==='jump-to-anchor')&&!draft.some((record,i)=>i!==index&&record.targetId===target.id)&&(!def.targetTypes||def.targetTypes.includes(target.type))&&
     (PAGE_VISIBILITY_ACTIONS.includes(action)?canTargetPageVisibility(action,target,node,nodes):DISCLOSURE_GROUP_ACTIONS.includes(action)?canTargetDisclosureGroup(action,target):action==='jump-to-anchor'?Boolean(pageActionAnchorForTarget(target,nodes)):!def.indexKey||Array.isArray(target.props?.items)&&target.props.items.length>0));
  };
  const makeRecord=(action,targetId,itemIndex=0)=>({schemaVersion:1,event,action,targetId,...(PAGE_ACTIONS[action]?.indexKey?{itemIndex}: {})});
  // Recipes only fill the draft. The user can adjust the targets and order
  // before explicitly applying; no recipe changes any published page data.
  const recipes=[
   ['Fül és lenyitható rész',['select-tab','open-disclosure']],
   ['Rész megnyitása és görgetés',['open-disclosure','scroll-to']],
   ['Dia kiválasztása és görgetés',['select-carousel-slide','scroll-to']],
   ['Megjelenítés és görgetés',['show-element','scroll-to']],
   ['Késleltetett fülváltás',['select-tab'],500],
   ['Nyitás csak zárt állapotban',['open-disclosure'],0,'if-closed']
  ];
  const recipeGroup=document.createElement('div');recipeGroup.className='page-action-recipes';recipeGroup.setAttribute('role','group');recipeGroup.setAttribute('aria-label','Műveletsor-minták');
  for(const [label,actions,waitMs,condition] of recipes){
   const chosen=[];
   for(const action of actions){
    if(!options.some(([id])=>id===action))break;
    // Search independently of the current draft. Never reuse target IDs.
    const def=PAGE_ACTIONS[action];
    const target=candidates.find(t=>(t.metadata?.contentVersion===1||action==='jump-to-anchor')&&!chosen.some(step=>step.targetId===t.id)&&(!def.targetTypes||def.targetTypes.includes(t.type))&&
     (PAGE_VISIBILITY_ACTIONS.includes(action)?canTargetPageVisibility(action,t,node,nodes):DISCLOSURE_GROUP_ACTIONS.includes(action)?canTargetDisclosureGroup(action,t):action==='jump-to-anchor'?Boolean(pageActionAnchorForTarget(t,nodes)):!def.indexKey||Array.isArray(t.props?.items)&&t.props.items.length>0));
    if(!target)break;
    chosen.push({...makeRecord(action,target.id),...(waitMs?{waitMs}:{}),...(condition?{condition}:{})});
   }
   if(chosen.length!==actions.length)continue;
   try{normalizePageInteractions(chosen,node,nodes)}catch{continue}
   const recipe=button(label,'recipe',()=>{draft=chosen.map(record=>({...record}));render()});
   recipe.dataset.sequenceRecipe=actions.join('+')+(waitMs?':wait':'')+(condition?':condition':'');recipe.title='A minta lecseréli a jelenlegi műveletsor piszkozatát. Az alkalmazás külön művelet.';recipeGroup.append(recipe);
  }
  if(recipeGroup.children.length)box.append(recipeGroup);
  draft.forEach((record,index)=>{
   const row=document.createElement('div');row.className='page-action-sequence-step';row.dataset.sequenceStep=String(index);
   const title=document.createElement('strong');title.textContent=(index+1)+'. művelet';row.append(title);
   const actionField=select('Művelet '+(index+1),options,record.action);actionField.input.disabled=disabled;row.append(actionField.wrap);
   actionField.input.onchange=()=>{
    const action=actionField.input.value,targets=targetsFor(action,index);if(!targets.length){error.textContent='Ehhez a művelethez nincs szabad megfelelő cél.';actionField.input.value=record.action;return}
    const target=targets.find(t=>t.id===record.targetId)||targets[0];draft[index]={...makeRecord(action,target.id),...(record.waitMs?{waitMs:record.waitMs}:{}),...(pageStepConditions(action).includes(record.condition)?{condition:record.condition}:{})};render();
   };
   const targets=targetsFor(record.action,index),targetField=select('Cél '+(index+1),targets.map(t=>[t.id,labelFor(t)]),record.targetId);
   targetField.input.disabled=disabled||!targets.length;row.append(targetField.wrap);
   targetField.input.onchange=()=>{if(targets.some(t=>t.id===targetField.input.value)){draft[index]={...makeRecord(record.action,targetField.input.value),...(record.waitMs?{waitMs:record.waitMs}:{}),...(record.condition?{condition:record.condition}:{})};render()}};
   const def=PAGE_ACTIONS[record.action],target=nodes[record.targetId];
   if(def?.indexKey){
    const count=Math.min(40,target?.props?.items?.length||0),itemField=select('Rész '+(index+1),Array.from({length:count},(_,i)=>[String(i),itemLabel(target,i)]),String(record.itemIndex??0));
    itemField.input.disabled=disabled||!count;row.append(itemField.wrap);
    itemField.input.onchange=()=>{draft[index]={...record,itemIndex:Number(itemField.input.value)};render()};
   }
   const wait=select('Várakozás '+(index+1),[['','Azonnal'],...PAGE_STEP_WAIT_MS.map(ms=>[String(ms),(ms/1000)+' mp'])],record.waitMs?String(record.waitMs):'');
   wait.input.disabled=disabled;row.append(wait.wrap);
   wait.input.onchange=()=>{const value=Number(wait.input.value);if(value&&!PAGE_STEP_WAIT_MS.includes(value))return;const next={...record};if(value)next.waitMs=value;else delete next.waitMs;draft[index]=next;render()};
   const conditions=pageStepConditions(record.action),labels={'if-open':'Ha nyitva van','if-closed':'Ha zárva van','if-selected':'Ha ez a fül aktív','if-not-selected':'Ha ez a fül nem aktív'};
   if(conditions.length){
    const condition=select('Feltétel '+(index+1),[['','Mindig'],...conditions.map(value=>[value,labels[value]])],record.condition||'');
    condition.input.disabled=disabled;row.append(condition.wrap);
    condition.input.onchange=()=>{const value=condition.input.value;if(value&&!conditions.includes(value))return;const next={...record};if(value)next.condition=value;else delete next.condition;draft[index]=next;render()};
   }
   const move=delta=>{const next=index+delta;[draft[index],draft[next]]=[draft[next],draft[index]];render()};
   row.append(button('Fel','up',()=>move(-1),index===0),button('Le','down',()=>move(1),index===draft.length-1),button('Törlés','remove',()=>{draft.splice(index,1);render()}));box.append(row);
  });
  const next=options.flatMap(([action])=>targetsFor(action,-1).slice(0,1).map(target=>makeRecord(action,target.id))).find(record=>!['scroll-to','jump-to-anchor'].includes(record.action))||options.flatMap(([action])=>targetsFor(action,-1).slice(0,1).map(target=>makeRecord(action,target.id)))[0];
  box.append(button('Művelet hozzáadása','add',()=>{const last=draft.at(-1);if(last&&['scroll-to','jump-to-anchor'].includes(last.action)&&!['scroll-to','jump-to-anchor'].includes(next.action))draft.splice(draft.length-1,0,next);else draft.push(next);render()},!next||draft.length>=PAGE_ACTION_MAX_PER_NODE));
  const save=button('Műveletsor alkalmazása','save',()=>{
   try{const normalized=normalizePageInteractions(draft,node,nodes);if(apply(normalized)===false)throw Error('A műveletsor nem menthető.');baseline=normalized.map(record=>({...record}));pending.textContent='';error.textContent='';}catch(err){error.textContent=err.message}
  });
  box.append(save,button('Mégse – mentett érték visszaállítása','cancel',()=>{draft=baseline.map(record=>({...record}));render()}));
 };
 render();return box;
}

export function renderPageInteractionControls(node, page, apply, disabled = false) {
  const section = document.createElement('section');
  section.className = 'page-interaction-inspector';
  section.setAttribute('aria-labelledby', 'pageInteractionHeading');
  const heading = document.createElement('h3');
  heading.id = 'pageInteractionHeading';
  heading.textContent = 'Oldalinterakció';
  const help = document.createElement('p');
  help.className = 'content-field-help';
  help.textContent = 'Biztonságos, beállított eseményre működő művelet. Űrlapnál csak sikeresen fogadott beküldés után futó, azonos oldalon maradó művelet választható: ugrás, fül vagy dia kiválasztása, illetve lenyitható rész megnyitása. A fül oldalbetöltéskor váltható; a megosztott URL-ben kért fül ezt felülírja. Az időzített fülváltás csak 3, 5 vagy 10 másodperc lehet, és a célfül használata megszakítja. Az azonosítós horgonyra ugrás megosztható címet ad és a célra helyezi a fókuszt. A cél elemhez egy egyedi, nem dekoratív oldalbeli azonosító kell az Akadálymentesség mezőben. A fülek egyedi gombbal az előző, következő, első vagy utolsó fülre válthatók; a sorrend módosítása után is működnek. A carousel egyedi gombbal előre, hátra, az első vagy az utolsó diára léptethető; a gomb a carousel körkörös lapozási beállítását követi. A lenyitható rész külön megnyitható, bezárható vagy váltható. Egy teljes csoport összes része egyszerre zárható, több nyitott részt engedő csoportnál nyitható vagy váltható is. A hover egér/toll fölé lépésre vált, és billentyűzettel vagy érintéssel is aktiválható. Az elem elrejtése és megjelenítése csak az aktuális látogatói nézetet módosítja, nem írja felül a szerző reszponzív láthatóságát. Újratöltéskor az eredeti állapot tér vissza. Nem futtat JavaScriptet, és nem navigál másik webhelyre.';
  section.append(heading, help);
  if (node.type === 'button' && typeof node.props?.href === 'string' && node.props.href.trim()) {
    const note = document.createElement('p');
    note.className = 'content-field-help';
    note.textContent = 'A gomb jelenleg hivatkozás. Töröld a Hivatkozás mezőt, ha helyette oldalinterakciót szeretnél.';
    section.append(note);
    return section;
  }

  const nodes = page?.nodes && typeof page.nodes === 'object' ? page.nodes : {};
  const candidates = Object.values(nodes).filter(target => target?.id !== node.id && target?.type !== 'root' && (target?.metadata?.contentVersion === 1 || Boolean(pageActionAnchorForTarget(target,nodes))));
  const persisted = node.interactions;
  if(['button','form'].includes(node.type)&&Array.isArray(persisted)&&(persisted.length>1||persisted[0]?.waitMs||persisted[0]?.condition)){
    try{const normalized=normalizePageInteractions(persisted,node,nodes);renderClickSequenceEditor(section,node,nodes,candidates,apply,disabled,normalized);return section}catch{/* Existing invalid-data recovery remains available. */}
  }
  const hasPersistedInteraction = persisted != null && (!Array.isArray(persisted) || persisted.length > 0);
  const current = Array.isArray(persisted) ? persisted[0] : null;
  let currentValid = null;
  let invalidPersistedInteraction = false;
  try { currentValid = normalizePageInteractions(persisted, node, nodes)[0] ?? null; }
  catch { invalidPersistedInteraction = true; /* Preserve old/invalid data until the user explicitly replaces or clears it. */ }
  const eventsForAction = action => pageActionEventsForSource(node, action);
  const actionOptions = ACTION_OPTIONS.filter(([action]) => eventsForAction(action).length > 0);
  const availableEvents = action => {
    if (action) return eventsForAction(action);
    const supported = new Set(actionOptions.flatMap(([id]) => eventsForAction(id)));
    return PAGE_ACTION_EVENTS.filter(event => supported.has(event));
  };
  const actionSelect = select('Művelet', [['', 'Nincs beállítva'], ...actionOptions], currentValid?.action || '');
  actionSelect.wrap.dataset.pageInteractionField = 'action';
  const initialEvents = availableEvents(currentValid?.action || '');
  const eventSelect = select('Kiváltó esemény', EVENT_OPTIONS.filter(([event]) => initialEvents.includes(event)), currentValid?.event || initialEvents[0] || '');
  eventSelect.wrap.dataset.pageInteractionField = 'event';
  const syncEventsForAction = action => {
    const allowed = availableEvents(action);
    const previous = eventSelect.input.value;
    eventSelect.input.replaceChildren(...allowed.map(value => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = EVENT_OPTIONS.find(([candidate]) => candidate === value)?.[1] || value;
      return option;
    }));
    eventSelect.input.value = allowed.includes(previous) ? previous : allowed[0] || '';
  };
  syncEventsForAction(currentValid?.action || '');
  section.append(eventSelect.wrap, actionSelect.wrap);

  const addNote = text => {
    const note = document.createElement('p');
    note.className = 'content-field-help';
    note.setAttribute('role', 'status');
    note.dataset.pageInteractionDynamic = '1';
    note.textContent = text;
    section.append(note);
  };

  if (invalidPersistedInteraction) {
    const warning = document.createElement('p');
    warning.className = 'property-validation';
    warning.dataset.pageInteractionRecovery = 'warning';
    warning.setAttribute('role', 'alert');
    warning.textContent = 'A mentett oldalinterakció hibás vagy nem támogatott, ezért a publikus oldalon nem fut le. Válassz új műveletet a javításhoz, vagy távolítsd el.';
    section.append(warning);
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'secondary-action';
    clear.dataset.pageInteractionRecovery = 'clear';
    clear.textContent = 'Hibás interakció eltávolítása';
    clear.disabled = disabled;
    clear.onclick = () => apply([]);
    section.append(clear);
  }

  const refresh = (preferredTargetId = currentValid?.targetId) => {
    section.querySelectorAll('[data-page-interaction-dynamic]').forEach(element => element.remove());
    const action = actionSelect.input.value;
    syncEventsForAction(action);
    if (!action) {
      if (hasPersistedInteraction && currentValid) {
        const clear = document.createElement('button');
        clear.type = 'button';
        clear.className = 'secondary-action';
        clear.dataset.pageInteractionDynamic = '1';
        clear.textContent = 'Interakció eltávolítása';
        clear.disabled = disabled;
        clear.onclick = () => apply([]);
        section.append(clear);
      }
      return;
    }
    const definition = PAGE_ACTIONS[action];
    if (!definition) return;
    const targets = candidates.filter(target => (target.metadata?.contentVersion===1||action==='jump-to-anchor') && (!definition.targetTypes || definition.targetTypes.includes(target.type)) &&
      (PAGE_VISIBILITY_ACTIONS.includes(action)?canTargetPageVisibility(action,target,node,nodes):DISCLOSURE_GROUP_ACTIONS.includes(action)?canTargetDisclosureGroup(action,target):action==='jump-to-anchor'?Boolean(pageActionAnchorForTarget(target,nodes)):
        !definition.indexKey||Array.isArray(target.props?.items)&&target.props.items.length>0));
    if (!targets.length) {
      addNote(action==='jump-to-anchor'?'Ehhez a művelethez adj egy megfelelő elemnek egyedi oldalbeli azonosítót az Akadálymentesség beállításoknál.':'Ehhez a művelethez még nincs megfelelő cél elem ezen az oldalon.');
      return;
    }
    const targetId = targets.some(target => target.id === preferredTargetId) ? preferredTargetId : targets[0].id;
    const targetField = select('Cél elem', targets.map(target => [target.id, labelFor(target)+(action==='jump-to-anchor'?' · #'+pageActionAnchorForTarget(target,nodes):'')]), targetId);
    targetField.wrap.dataset.pageInteractionDynamic = '1';
    targetField.input.disabled = disabled;
    section.append(targetField.wrap);
    const target = targets.find(item => item.id === targetId);
    let index = 0;
    let readSelectedIndex = () => 0;
    if (definition.indexKey) {
      const count = Math.min(Array.isArray(target?.props?.items) ? target.props.items.length : 0, 40);
      const max = Math.max(0, count - 1);
      index = Number.isInteger(currentValid?.[definition.indexKey]) && currentValid.targetId === targetId
        ? Math.min(currentValid[definition.indexKey], max) : 0;
      const itemField = select(action === 'select-tab' ? 'Kiválasztott fül' : action === 'select-carousel-slide' ? 'Kiválasztott dia' : 'Kiválasztott rész',
        Array.from({ length: count }, (_, itemIndex) => [String(itemIndex), itemLabel(target, itemIndex)]), String(index));
      readSelectedIndex = () => Number(itemField.input.value);
      itemField.wrap.dataset.pageInteractionDynamic = '1';
      itemField.input.disabled = disabled || count === 0;
      section.append(itemField.wrap);
      itemField.input.onchange = () => save(targetField.input.value, readSelectedIndex());
    }
    let readSelectedDelay = () => null;
    if (eventSelect.input.value === 'timer') {
      const delay = currentValid?.action === action && currentValid.targetId === targetId && currentValid.event === 'timer' && PAGE_ACTION_TIMER_DELAYS_MS.includes(currentValid.delayMs)
        ? currentValid.delayMs : 5000;
      const delayField = select('Várakozás', DELAY_OPTIONS, String(delay));
      delayField.wrap.dataset.pageInteractionDynamic = '1';
      delayField.input.disabled = disabled;
      readSelectedDelay = () => Number(delayField.input.value);
      delayField.input.onchange = () => save(targetField.input.value, readSelectedIndex(), readSelectedDelay());
      section.append(delayField.wrap);
    }
    const save = (nextTargetId = targetId, nextIndex = index, nextDelay = readSelectedDelay()) => {
      const record = { schemaVersion: 1, event: eventSelect.input.value, action, targetId: nextTargetId };
      if (definition.indexKey) record[definition.indexKey] = nextIndex;
      if (record.event === 'timer') record.delayMs = nextDelay;
      try { apply(normalizePageInteractions([record], node, nodes)); }
      catch (error) { addNote(error instanceof Error ? error.message : 'A művelet nem állítható be.'); }
    };
    eventSelect.input.onchange = () => refresh(targetField.input.value);
    targetField.input.onchange = () => refresh(targetField.input.value);
    if (!currentValid || currentValid.action !== action || currentValid.targetId !== targetId || currentValid.event !== eventSelect.input.value || (eventSelect.input.value === 'timer' && currentValid.delayMs !== readSelectedDelay())) save(targetId, index, readSelectedDelay());
  };
  actionSelect.input.disabled = disabled;
  eventSelect.input.disabled = disabled;
  actionSelect.input.onchange = () => {
    if (!actionSelect.input.value) { apply([]); return; }
    refresh();
  };
  refresh();
  if((node.type==='button'||node.type==='form'&&actionOptions.length>0)&&!invalidPersistedInteraction&&(!currentValid||currentValid.event===(node.type==='form'?'submit':'click'))){
    const sequence=document.createElement('button');sequence.type='button';sequence.textContent=node.type==='form'?'Többlépéses sikeres beküldés':'Többlépéses kattintási műveletsor';sequence.dataset.pageActionSequenceStart='1';sequence.disabled=disabled;
    sequence.onclick=()=>{if(disabled)return;section.replaceChildren(heading,help);renderClickSequenceEditor(section,node,nodes,candidates,apply,disabled,currentValid?[currentValid]:[])};
    section.append(sequence);
  }
  return section;
}
