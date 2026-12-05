import {EDITOR_ACTIONS} from './action-catalog.js?v=20261205-public-parity-v1';

const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/gu, '').toLocaleLowerCase('hu').trim();
const isHidden = element => Boolean(element.closest('[hidden],[aria-hidden="true"],.hidden,[inert]'));
const isVisible = element => {
  if (!element?.isConnected || isHidden(element) || element.disabled) return false;
  const view = element.ownerDocument.defaultView;
  const style = view?.getComputedStyle?.(element);
  return element.getClientRects().length > 0 && style?.display !== 'none' && style?.visibility !== 'hidden';
};

export function mountCommandPalette(doc = globalThis.document) {
  const dialog = doc?.getElementById('commandPaletteDialog');
  const trigger = doc?.getElementById('openCommandPalette');
  const input = doc?.getElementById('commandPaletteSearch');
  const resultsRoot = doc?.getElementById('commandPaletteResults');
  const status = doc?.getElementById('commandPaletteStatus');
  const closeButton = doc?.getElementById('closeCommandPalette');
  if (!dialog || !trigger || !input || !resultsRoot || !status || !closeButton) return null;

  const entries = Object.entries(EDITOR_ACTIONS).filter(([id]) => id !== 'commandPalette');
  let matches = [];
  let activeIndex = -1;
  let returnFocus = null;
  let openId = 0;

  const restoreFocus = ({id, target}) => {
    doc.defaultView?.setTimeout?.(() => {
      if (dialog.open || openId !== id) return;
      const ownerDetails = target?.closest?.('details:not([open])');
      const summary = ownerDetails?.querySelector(':scope > summary');
      const destination = isVisible(target) ? target : isVisible(summary) ? summary : isVisible(trigger) ? trigger : null;
      destination?.focus?.({preventScroll: true});
    }, 0);
  };

  const availableControl = actionId => {
    const controls = [...doc.querySelectorAll('[data-editor-action]')]
      .filter(element => element.dataset.editorAction === actionId && !element.disabled);
    const visible = controls.find(isVisible);
    if (visible) return visible;
    // The app's primary left-dock tabs remain real command targets when the
    // dock is closed (and therefore hidden by responsive CSS). Calling their
    // registered click handler is the same action as opening the dock first
    // and selecting the tab; other hidden controls must stay unavailable.
    if(actionId==='designAudit')return controls.find(element=>element.id==='openDesignAudit'&&!element.closest('[hidden]'));
    if (['pages', 'elements', 'layers', 'schedule', 'navigation'].includes(actionId)) {
      return controls.find(element => element.matches('.rail-btn[role="tab"][data-tab]'));
    }
    return undefined;
  };

  const setActive = index => {
    const enabled = matches.map((item, position) => item.control ? position : -1).filter(position => position >= 0);
    if (!enabled.length) {
      activeIndex = -1;
      input.removeAttribute('aria-activedescendant');
      for (const option of resultsRoot.children) option.setAttribute('aria-selected', 'false');
      return;
    }
    const requested = Math.max(0, Math.min(enabled.length - 1, index));
    activeIndex = enabled[requested];
    for (const [position, option] of [...resultsRoot.children].entries()) {
      option.setAttribute('aria-selected', String(position === activeIndex));
    }
    const option = resultsRoot.children[activeIndex];
    input.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView?.({block: 'nearest'});
  };

  const render = () => {
    const query = normalize(input.value);
    matches = entries
      .filter(([, action]) => !query || normalize(`${action.label} ${action.description}`).includes(query))
      .map(([id, action]) => ({id, action, control: availableControl(id)}));
    resultsRoot.replaceChildren();
    matches.forEach(({id, action, control}, index) => {
      const option = doc.createElement('div');
      option.id = `commandPaletteOption-${id}`;
      option.className = 'command-palette-option';
      option.dataset.actionId = id;
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', 'false');
      option.setAttribute('aria-disabled', String(!control));
      option.tabIndex = -1;
      const label = doc.createElement('span');
      label.className = 'command-palette-option-label';
      label.textContent = action.label;
      const description = doc.createElement('span');
      description.className = 'command-palette-option-description';
      description.textContent = action.description;
      option.append(label, description);
      if (id === 'saveDraft' || id === 'publishDraft') {
        const key = doc.createElement('kbd');
        key.className = 'command-palette-option-key';
        key.textContent = id === 'saveDraft' ? 'Piszkozat mentése' : 'Külön publikálás';
        option.append(key);
      }
      option.addEventListener('pointermove', () => {
        if (control) setActive(matches.slice(0, index + 1).filter(item => item.control).length - 1);
      });
      option.addEventListener('click', () => activate(id));
      resultsRoot.append(option);
    });
    input.setAttribute('aria-expanded', String(dialog.open));
    input.removeAttribute('aria-activedescendant');
    if (!matches.length) status.textContent = 'Nincs találat. Próbálj más keresőszót.';
    else {
      const enabledCount = matches.filter(item => item.control).length;
      status.textContent = enabledCount
        ? `${matches.length} találat. A fel/le nyilakkal választhatsz, Enterrel indíthatod a meglévő műveletet, Esc-kel bezárhatod.`
        : 'A találatok most nem érhetők el. Válassz másik oldalt vagy kijelölést.';
    }
    setActive(matches.some(item => item.control) ? 0 : -1);
  };

  const close = reason => {
    if (!dialog.open) return;
    const closing = {id: openId, target: returnFocus};
    returnFocus = null;
    dialog.close(reason || 'dismissed');
    restoreFocus(closing);
  };

  const open = () => {
    if (dialog.open || [...doc.querySelectorAll('dialog[open]')].some(other => other !== dialog)) return false;
    openId += 1;
    returnFocus = doc.activeElement;
    input.value = '';
    try { dialog.showModal(); }
    catch { return false; }
    render();
    input.focus({preventScroll: true});
    return true;
  };

  const activate = actionId => {
    const item = matches.find(candidate => candidate.id === actionId);
    if (!item) return false;
    const control = availableControl(actionId);
    if (!control) {
      status.textContent = 'Ez a művelet a jelenlegi állapotban nem érhető el.';
      render();
      return false;
    }
    close('command');
    control.click();
    return true;
  };

  trigger.addEventListener('click', open);
  closeButton.addEventListener('click', () => close('close-button'));
  dialog.addEventListener('cancel', event => { event.preventDefault(); close('escape'); });
  dialog.addEventListener('click', event => { if (event.target === dialog) close('backdrop'); });
  dialog.addEventListener('close', () => {
    input.value = '';
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    resultsRoot.replaceChildren();
    status.textContent = 'A műveletek a meglévő szerkesztőgombokon keresztül futnak. A Mentés és a Publikálás külön marad.';
  });
  input.addEventListener('input', render);
  input.addEventListener('keydown', event => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const enabledPositions = matches.map((item, index) => item.control ? index : -1).filter(index => index >= 0);
      if (!enabledPositions.length) return;
      const current = enabledPositions.indexOf(activeIndex);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = current < 0 ? (step > 0 ? 0 : enabledPositions.length - 1) : (current + step + enabledPositions.length) % enabledPositions.length;
      setActive(next);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (activeIndex >= 0) activate(matches[activeIndex]?.id);
    }
  });
  doc.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k' && !event.repeat) {
      const target = event.target;
      const editing = target?.isContentEditable || target?.closest?.('input,textarea,select,[contenteditable="true"]');
      if (editing || [...doc.querySelectorAll('dialog[open]')].some(other => other !== dialog)) return;
      event.preventDefault();
      open();
    }
  });

  return {dialog, input, resultsRoot, render, open, close, activate};
}
