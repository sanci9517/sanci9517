/* Enhances the public, Editor-authored Napló. All links and copy stay in the model. */
const topics = new Map([
 ['all', 'Minden írás'],
 ['games', 'Játékok'],
 ['studio', 'Stream és vágás']
]);
const articleTopics = new Map([
 ['/p/naplo-fortnite-rotacio', 'games'],
 ['/p/naplo-adasbol-klip', 'studio'],
 ['/p/naplo-fortnite-duo-kommunikacio', 'games'],
 ['/p/naplo-harom-fortnite-kor', 'games'],
 ['/p/naplo-hearthstone-elso-korok', 'games'],
 ['/p/naplo-stream-inditas-elott', 'studio'],
 ['/p/naplo-egyetlen-jelenet', 'studio']
]);

export function journalTopicForPath(path) {
 return articleTopics.get(typeof path === 'string' ? path.replace(/\/$/, '') : '') || '';
}

export function enhanceSanciJournal(root, selection = {topic: 'all'}) {
 const groups = [...root.querySelectorAll('[data-dd-role="journal-fresh-grid"],[data-dd-role="journal-grid"]')];
 if (!groups.length || groups.some(group => group.parentElement !== root)) return null;
 const cards = groups.flatMap(group => [...group.children].map(element => {
  const links = element.querySelectorAll('a[href]');
  const path = links.length === 1 ? links[0].getAttribute('href') : '';
  return {element, group, topic: element.dataset.ddRole === 'journal-card' ? journalTopicForPath(path) : ''};
 }));
 // An Editor change never drops an unfamiliar section or card from the archive.
 if (!cards.some(card => card.topic === 'games') || !cards.some(card => card.topic === 'studio') ||
     cards.some(card => !card.topic || card.element.hidden || card.group.hidden)) return null;

 const doc = root.ownerDocument;
 const bar = doc.createElement('div');
 bar.className = 'dd-journal-filters';
 const controls = doc.createElement('div');
 controls.className = 'dd-journal-controls';
 controls.setAttribute('role','group');
 controls.setAttribute('aria-label','A Napló szűrése témakör szerint');
 const count = doc.createElement('span');
 count.className = 'dd-journal-count';
 count.setAttribute('role','status');
 const buttons = new Map();

 function show(topic) {
  selection.topic = topic;
  let total = 0;
  for (const card of cards) {
   card.element.hidden = topic !== 'all' && card.topic !== topic;
   if (!card.element.hidden) total++;
  }
  for (const group of groups) group.hidden = !cards.some(card => card.group === group && !card.element.hidden);
  for (const [value, button] of buttons) button.setAttribute('aria-pressed',String(value === topic));
  count.textContent = total + ' írás';
  root.toggleAttribute('data-dd-journal-filtered',topic !== 'all');
 }

 for (const [topic, label] of topics) {
  const button = doc.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click',() => show(topic));
  buttons.set(topic,button);
  controls.append(button);
 }
 bar.append(controls,count);
 groups[0].before(bar);
 show(topics.has(selection.topic) ? selection.topic : 'all');

 return () => {
  bar.remove();
  for (const card of cards) card.element.hidden = false;
  for (const group of groups) group.hidden = false;
  root.removeAttribute('data-dd-journal-filtered');
 };
}
