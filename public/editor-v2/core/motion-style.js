// EDT-040: a single, finite Inspector / Canvas / published CSS allowlist.
// The animation patterns are original, restrained adaptations of the entry
// direction and pulse concepts reviewed in Animate.css v4.1.1 (MIT).
// No third-party runtime, arbitrary keyframes, CSS, or looping motion.
const labels=Object.freeze({
  animationName:Object.freeze({
    none:'Nincs',
    'sanci-entry-fade':'Finom megjelenés',
    'sanci-entry-rise':'Enyhe felfelé emelkedés',
    'sanci-entry-scale':'Lágy nagyítás',
    'sanci-entry-drop':'Megjelenés · felülről',
    'sanci-entry-left':'Megjelenés · balról',
    'sanci-entry-right':'Megjelenés · jobbról',
    'sanci-entry-shrink':'Megjelenés · kicsinyedés',
    'sanci-entry-tilt':'Megjelenés · finom billenés',
    'sanci-entry-focus':'Megjelenés · élesedés',
    'sanci-entry-flip':'Megjelenés · térbeli fordulás',
    'sanci-entry-mask':'Megjelenés · maszkos feltárás',
    'sanci-entry-fold':'Megjelenés · finom felhajtás',
    'sanci-entry-pulse':'Figyelem · lágy pulzus',
    'sanci-entry-bounce':'Figyelem · finom felpattanás',
    'sanci-entry-wiggle':'Figyelem · apró billentés',
    'sanci-entry-nudge':'Figyelem · enyhe oldalmozgás',
    'sanci-entry-word-reveal':'Szöveg · szavankénti megjelenés',
    'sanci-entry-character-reveal':'Szöveg · betűnkénti megjelenés',
    'sanci-entry-line-reveal':'Szöveg · soronkénti megjelenés',
    'sanci-entry-svg-draw':'Kontúros ikon · kirajzolás',
    'sanci-entry-svg-morph':'Kontúros ikon · alakváltozás (kompatibilis alakok)',
    'sanci-entry-svg-arc':'Kontúros ikon · íves érkezés',
    'sanci-entry-svg-orbit':'Kontúros ikon · egyszeri körpálya'
  }),
  animationDelay:Object.freeze({'0ms':'Azonnali','80ms':'80 ms','120ms':'120 ms','240ms':'240 ms','400ms':'400 ms','600ms':'600 ms','800ms':'800 ms','1000ms':'1000 ms'}),
  animationDuration:Object.freeze({'120ms':'Villámgyors · 120 ms','180ms':'Gyors · 180 ms','280ms':'Kiegyensúlyozott · 280 ms','420ms':'Lassú · 420 ms','600ms':'Nyugodt · 600 ms','800ms':'Hosszabb · 800 ms'}),
  animationTimingFunction:Object.freeze({
    'ease-out':'Természetes lassulás','cubic-bezier(0.22,1,0.36,1)':'Lágy, határozott érkezés',
    'ease':'Lágy indulás és érkezés','ease-in-out':'Szimmetrikus ritmus',
    'linear':'Egyenletes sebesség','cubic-bezier(0.4,0,0.2,1)':'Határozott közép, lágy szélek'
  }),
  transition:Object.freeze({
    none:'Azonnali',
    'all 180ms ease':'Finom · 180 ms',
    'all 300ms ease':'Lassabb · 300 ms',
    'color 180ms ease-out, background-color 180ms ease-out, border-color 180ms ease-out':'Csak színek · 180 ms',
    'opacity 240ms ease-out':'Csak átlátszóság · 240 ms',
    'rotate 240ms ease-out, scale 240ms ease-out, translate 240ms ease-out, opacity 240ms ease-out':'Vizuális elmozdulás és átlátszóság · 240 ms',
    'box-shadow 180ms ease-out':'Csak árnyék · 180 ms'
  })
});
export const MOTION_STYLE_LABELS=labels;
export const MOTION_STYLE_OPTIONS=Object.freeze(Object.fromEntries(
  Object.entries(labels).map(([key,values])=>[key,Object.freeze(Object.keys(values))])
));
// Native dialog lifecycle presets share this allowlist; CSS never receives arbitrary values.
export const DIALOG_MOTION_LABELS=Object.freeze({none:'Nincs – azonnali',fade:'Finom megjelenés és eltűnés',rise:'Lágy emelkedés és visszahúzódás'});
export const isDialogMotionName=value=>typeof value==='string'&&Object.hasOwn(DIALOG_MOTION_LABELS,value);
export const PANEL_MOTION_LABELS=Object.freeze({none:'Nincs – azonnali',fade:'Finom megjelenés',rise:'Lágy emelkedés'});
export const isPanelMotionName=value=>typeof value==='string'&&Object.hasOwn(PANEL_MOTION_LABELS,value);
export const isSvgDrawName=value=>value==='sanci-entry-svg-draw';
export const isSvgMorphName=value=>value==='sanci-entry-svg-morph';
export const isSvgPathMotionName=value=>value==='sanci-entry-svg-arc'||value==='sanci-entry-svg-orbit';
export const isSvgVectorName=value=>isSvgDrawName(value)||isSvgMorphName(value)||isSvgPathMotionName(value);
export const isSvgVectorNodeType=type=>type==='icon';
export const TEXT_REVEAL_NAMES=Object.freeze(['sanci-entry-word-reveal','sanci-entry-character-reveal','sanci-entry-line-reveal']);
export const isTextRevealName=value=>TEXT_REVEAL_NAMES.includes(value);
export const isTextRevealNodeType=type=>['heading','text'].includes(type);
export const MOTION_TRIGGER_OPTIONS = Object.freeze(['on-load','in-view']);

export function isAllowlistedMotionStyle(property, value) {
  const options=Object.hasOwn(MOTION_STYLE_OPTIONS,property)?MOTION_STYLE_OPTIONS[property]:null;
  return !options || typeof value==='string'&&options.includes(value);
}

// A trigger is metadata, never arbitrary CSS. A known finite motion may opt
// into the view timeline; legacy/invalid values keep visible content.
export function motionTriggerForStyle(style = {}) {
  return style?.motionTrigger === 'in-view' &&
    style.animationName !== 'none' &&
    isAllowlistedMotionStyle('animationName', style.animationName)
    ? 'in-view'
    : '';
}
