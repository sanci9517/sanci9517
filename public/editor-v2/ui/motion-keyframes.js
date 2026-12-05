import { defaultMotionKeyframes, MOTION_KEYFRAME_EASINGS, MOTION_KEYFRAME_LIMITS, MOTION_KEYFRAME_TRACKS,
  neutralMotionFrame, resolveMotionKeyframes, validateMotionKeyframes, validateMotionTimeline } from '../core/motion-keyframes.js?v=20261205-public-parity-v1';

const DEVICE_LABELS = { desktop: 'Asztali', tablet: 'Tablet', mobile: 'Mobil' };
const EASING_LABELS = { linear: 'Egyenletes', ease: 'Lágy', 'ease-in': 'Lassan indul', 'ease-out': 'Lassan érkezik',
  'ease-in-out': 'Lágy indulás és érkezés', 'cubic-bezier(0.22,1,0.36,1)': 'Határozott érkezés' };
const deviceLabel = value => DEVICE_LABELS[value] || value;
const create = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
};
function action(label, key, handler, disabled) {
  const button = create('button', label, 'secondary-action');
  button.type = 'button'; button.dataset.motionKeyframesAction = key;
  button.disabled = Boolean(disabled); button.onclick = handler;
  return button;
}
function field(label, input, key) {
  const wrapper = create('label', '', 'motion-keyframes-field');
  wrapper.append(create('span', label), input);
  input.dataset.motionKeyframeField = key;
  return wrapper;
}
function numeric(value, min, max, step = 1, disabled = false) {
  const input = create('input');
  input.type = 'number'; input.min = String(min); input.max = String(max); input.step = String(step);
  input.value = String(value); input.disabled = Boolean(disabled); input.required = true;
  return input;
}
function select(options, current, disabled) {
  const input = create('select'); input.disabled = Boolean(disabled);
  for (const [value, label] of options) { const opt = create('option', label); opt.value = value; input.append(opt); }
  input.value = current;
  return input;
}
const SOURCE_LABEL = (resolved, device) => resolved.source ?
  `${deviceLabel(device)} · ${resolved.inherited ? `örökölt innen: ${deviceLabel(resolved.source)}` : 'saját beállítás'}${resolved.timeline ? '' : ' · kikapcsolva'}` :
  `${deviceLabel(device)} · nincs egyéni idővonal`;

// Draft values are local to this panel until the explicit Apply button runs a
// single undoable Page Model command (never direct model mutations). Timing
// preview is the existing selected-node Motion preview after applying.
export function renderMotionKeyframesInspector(node, device, { onSet, locked = false } = {}) {
  const panel = create('section', '', 'motion-keyframes-inspector');
  panel.dataset.motionKeyframesInspector = '1';
  const heading = create('h3', 'Egyéni kulcskockák');
  panel.setAttribute('aria-label', heading.textContent);
  const resolved = resolveMotionKeyframes(node, device);
  const source = create('p', SOURCE_LABEL(resolved, device), 'motion-keyframes-source');
  source.dataset.motionKeyframesSource = '1';
  panel.append(heading, source, create('p', 'Legfeljebb 8 kulcskocka, 5 egyidejű sáv. A 100%-os állapot mindig visszatér az elem eredeti stílusához. Az egyéni idővonal az előre beállított belépő animáció helyett fut.', 'content-field-help'));
  let invalid = false;
  try { validateMotionKeyframes(node); } catch { invalid = true; }
  if (invalid) panel.append(create('p', 'A tárolt idővonal hibás. Nem fut le; hozz létre újat vagy töröld a beállítást.', 'property-validation'));
  const status = create('p', '', 'motion-keyframes-status');
  status.dataset.motionKeyframesStatus = '1'; status.setAttribute('role', 'status');
  const report = (message, error = false) => { status.textContent = message; status.classList.toggle('property-validation', error); };
  const controls = create('div', '', 'motion-keyframes-actions');
  const body = create('div', '', 'motion-keyframes-body');
  panel.append(controls, body, status);
  let draft = resolved.timeline ? structuredClone(resolved.timeline) : null;
  const commit = value => {
    try { onSet?.(value); }
    catch (error) { report(error?.message || 'Nem menthető az idővonal.', true); }
  };
  const disabled = locked || typeof onSet !== 'function';
  controls.append(action('Új idővonal', 'new', () => {
    draft = defaultMotionKeyframes(); draw(); report('Új, még nem alkalmazott idővonal.');
  }, disabled), action('Kikapcsolás ezen az eszközön', 'off', () => commit(null), disabled),
  action('Öröklés visszaállítása', 'reset', () => commit(undefined), disabled));
  if (locked) panel.append(create('p', 'A zárolt elem mozgása nem szerkeszthető.', 'content-field-help'));

  function draw() {
    body.replaceChildren();
    if (!draft) return;
    const timing = create('div', '', 'motion-keyframes-timing');
    const trigger = select([['on-load', 'Egyszer, betöltéskor'], ['in-view', 'Egyszer, láthatóvá váláskor']], draft.trigger, disabled);
    const duration = numeric(draft.duration, MOTION_KEYFRAME_LIMITS.minDuration, MOTION_KEYFRAME_LIMITS.maxDuration, 1, disabled);
    const delay = numeric(draft.delay, 0, MOTION_KEYFRAME_LIMITS.maxDelay, 1, disabled);
    const easing = select(MOTION_KEYFRAME_EASINGS.map(value => [value, EASING_LABELS[value]]), draft.easing, disabled);
    timing.append(field('Indítás', trigger, 'trigger'), field('Időtartam · ms', duration, 'duration'),
      field('Késleltetés · ms', delay, 'delay'), field('Időzítési görbe', easing, 'easing'));
    body.append(timing);
    const timeline = create('div', '', 'motion-keyframes-timeline');
    timeline.setAttribute('aria-hidden', 'true');
    const strip = create('div', '', 'motion-keyframes-strip');
    const scale = create('div', '', 'motion-keyframes-scale'); scale.append(create('span', '0%'), create('span', '50%'), create('span', '100%'));
    timeline.append(strip, scale); body.append(timeline);
    const rows = [];
    const frames = create('ol', '', 'motion-keyframes-frames');
    const refreshMarkers = () => {
      strip.replaceChildren();
      for (const row of rows) {
        const offset = row.offset.valueAsNumber;
        if (!Number.isFinite(offset) || offset < 0 || offset > 100) continue;
        const marker = create('span', '', 'motion-keyframes-marker');
        marker.style.left = `${offset}%`; marker.title = `${offset}%`;
        strip.append(marker);
      }
    };
    const read = () => ({ trigger: trigger.value, duration: duration.valueAsNumber, delay: delay.valueAsNumber,
      easing: easing.value, frames: rows.map(row => ({ offset: row.offset.valueAsNumber,
        ...Object.fromEntries(MOTION_KEYFRAME_TRACKS.map(track => [track.key, row[track.key].valueAsNumber])) })) });
    const readValidated = () => {
      const next = read();
      validateMotionTimeline(next);
      return next;
    };
    const changed = () => { refreshMarkers(); report('Nem alkalmazott módosítások.'); };
    body.oninput = changed;
    for (const [index, frame] of draft.frames.entries()) {
      const first = index === 0, last = index === draft.frames.length - 1;
      const item = create('li', '', 'motion-keyframes-frame'); item.dataset.motionKeyframeIndex = String(index);
      const headline = create('div', '', 'motion-keyframes-frame-heading');
      headline.append(create('strong', first ? 'Kezdő állapot' : last ? 'Eredeti állapot' : `Kulcskocka ${index + 1}`));
      const offset = numeric(frame.offset, first ? 0 : last ? 100 : 1, first ? 0 : last ? 100 : 99, 1, disabled || first || last);
      const row = { offset }; rows.push(row);
      headline.append(field('Idővonal · %', offset, 'offset'));
      if (!first && !last) {
        const remove = action('Törlés', 'remove', () => {
          try { draft = readValidated(); draft.frames.splice(index, 1); draw(); report('Nem alkalmazott módosítások.'); }
          catch (error) { report(error.message, true); }
        }, disabled);
        remove.setAttribute('aria-label', `${index + 1}. kulcskocka törlése`); headline.append(remove);
      }
      item.append(headline);
      const tracks = create('div', '', 'motion-keyframes-tracks');
      for (const track of MOTION_KEYFRAME_TRACKS) {
        const input = numeric(frame[track.key], track.min, track.max, track.step, disabled || last);
        row[track.key] = input;
        tracks.append(field(track.label, input, track.key));
      }
      item.append(tracks); frames.append(item);
    }
    body.append(frames); refreshMarkers();
    const editActions = create('div', '', 'motion-keyframes-actions');
    editActions.append(action('+ Kulcskocka', 'add', () => {
      try {
        draft = readValidated();
        let gap = -1, index = 0;
        for (let cursor = 0; cursor < draft.frames.length - 1; cursor++) {
          const span = draft.frames[cursor + 1].offset - draft.frames[cursor].offset;
          if (span > gap) { gap = span; index = cursor; }
        }
        if (gap < 2) throw new Error('Nincs szabad százalékos hely.');
        const left = draft.frames[index], right = draft.frames[index + 1], offset = Math.floor((left.offset + right.offset) / 2);
        const frame = neutralMotionFrame(offset);
        for (const track of MOTION_KEYFRAME_TRACKS) {
          const interpolated = left[track.key] + (right[track.key] - left[track.key]) * ((offset - left.offset) / gap);
          frame[track.key] = Math.round(interpolated * 100) / 100;
        }
        draft.frames.splice(index + 1, 0, frame); draw(); report('Nem alkalmazott módosítások.');
      } catch (error) { report(error.message, true); }
    }, disabled || draft.frames.length >= MOTION_KEYFRAME_LIMITS.maxFrames), action('Idővonal alkalmazása', 'apply', () => {
      try { commit(readValidated()); }
      catch (error) { report(error.message, true); }
    }, disabled));
    body.append(editActions, create('p', 'Alkalmazás után az Animáció előnézete gombbal játszható le. Az alkalmazás a tervet módosítja, a Mentés külön művelet. A csökkentett mozgás beállításakor az eredeti állapot látható.', 'content-field-help'));
  }
  draw();
  return panel;
}
