const tablist = document.querySelector('.media-workspace-tabs[role="tablist"]');
if (tablist) {
  const tabs = [...tablist.querySelectorAll('[role="tab"][aria-controls]')];
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls'))).filter(Boolean);
  const workspaceGrid = document.getElementById('mediaWorkspacePanels');

  const activate = (tab, { updateHistory = false, focus = false } = {}) => {
    if (!tabs.includes(tab)) return;
    const targetId = tab.getAttribute('aria-controls');
    const currentPanel = panels.find(panel => !panel.hidden);
    for (const item of tabs) {
      const selected = item === tab;
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
    }
    for (const panel of panels) {
      const active = panel.id === targetId;
      panel.hidden = !active;
      panel.classList.toggle('media-workspace-content', active);
      if (active) panel.dataset.active = 'true';
      else delete panel.dataset.active;
    }
    if (workspaceGrid) workspaceGrid.dataset.workspaceSingle = String(panels.filter(panel => !panel.hidden).length === 1);
    if (updateHistory && location.hash !== `#${targetId}`) history.pushState({ mediaWorkspace: targetId }, '', `#${targetId}`);
    if (focus) tab.focus();
    if (currentPanel && currentPanel.contains(document.activeElement) && currentPanel !== panels.find(panel => panel.id === targetId)) tab.focus();
  };

  const resolveTab = () => tabs.find(tab => tab.getAttribute('aria-controls') === location.hash.slice(1))
    || tabs.find(tab => tab.id === 'media-library-tab')
    || tabs[0];

  for (const tab of tabs) {
    tab.addEventListener('click', event => {
      event.preventDefault();
      activate(tab, { updateHistory: true });
    });
    tab.addEventListener('keydown', event => {
      const index = tabs.indexOf(tab);
      let next = null;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = tabs[(index + 1) % tabs.length];
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = tabs[(index - 1 + tabs.length) % tabs.length];
      if (event.key === 'Home') next = tabs[0];
      if (event.key === 'End') next = tabs.at(-1);
      if (!next) return;
      event.preventDefault();
      activate(next, { updateHistory: true, focus: true });
    });
  }

  // Reveal tab semantics only after the behavior is ready; without JavaScript
  // the existing operation panels remain available as a normal long page.
  tablist.hidden = false;
  window.addEventListener('popstate', () => activate(resolveTab()));
  window.addEventListener('hashchange', () => activate(resolveTab()));
  activate(resolveTab());
}
