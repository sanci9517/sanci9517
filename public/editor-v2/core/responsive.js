/* Sanci9517 Visual Editor v2 — Responsive value resolution */

export const VIEWPORTS = Object.freeze(['desktop', 'tablet', 'mobile']);
const RESERVED_PROPERTY_KEYS = new Set(Object.getOwnPropertyNames(Object.prototype));

export function isSafeResponsivePropertyKey(property) {
  // The Page Model owns camelCase style keys, never CSS declarations or paths.
  return typeof property === 'string' && /^[a-z][a-zA-Z0-9_]{0,127}$/.test(property) && !RESERVED_PROPERTY_KEYS.has(property);
}

const isRecord=value=>{
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const prototype=Object.getPrototypeOf(value);
  return prototype===null||prototype===Object.prototype;
};
function responsiveScope(responsive,device){
  if(!isRecord(responsive)||!Object.hasOwn(responsive,device))return null;
  const values=responsive[device];
  return isRecord(values)?values:null;
}
function copyScope(responsive,device){
  return Object.fromEntries(Object.entries(responsiveScope(responsive,device)??{}).filter(([key])=>isSafeResponsivePropertyKey(key)));
}

export function normalizeResponsive(value) {
  return Object.fromEntries(VIEWPORTS.map(device=>[device,copyScope(value,device)]));
}

/** Read only own, finite scalar style values. Malformed old overrides do not
 * mask a usable wider breakpoint, but can still be explicitly removed. */
export function resolveResponsiveValue(responsive, property, viewport = 'desktop') {
  if (!VIEWPORTS.includes(viewport) || !isSafeResponsivePropertyKey(property)) return { value: undefined, source: null, inherited: false };
  const order = viewport === 'mobile' ? ['mobile', 'tablet', 'desktop'] : viewport === 'tablet' ? ['tablet', 'desktop'] : ['desktop'];
  for (const device of order) {
    const values=responsiveScope(responsive,device);
    if (!values||!Object.hasOwn(values,property)) continue;
    const value = values[property];
    if ((typeof value==='string'&&value.trim()!=='')||(typeof value==='number'&&Number.isFinite(value))) {
      return { value, source: device, inherited: device !== viewport };
    }
  }
  return { value: undefined, source: null, inherited: false };
}

export function hasResponsiveOverride(responsive, property, viewport) {
  if (!VIEWPORTS.includes(viewport) || !isSafeResponsivePropertyKey(property)) return false;
  const values=responsiveScope(responsive,viewport);
  return Boolean(values&&Object.hasOwn(values,property));
}

export function setResponsiveValue(responsive, property, viewport, value) {
  if (!VIEWPORTS.includes(viewport)) throw new Error(`Ismeretlen viewport: ${viewport}`);
  if (!isSafeResponsivePropertyKey(property)) throw new Error('Érvénytelen responsive tulajdonság.');
  const next = normalizeResponsive(responsive);
  if (value === undefined || value === null || value === '') delete next[viewport][property];
  else {
    if(!(typeof value==='string'&&value.trim())&&!(typeof value==='number'&&Number.isFinite(value)))throw new Error('Érvénytelen responsive érték.');
    next[viewport][property] = value;
  }
  return next;
}

export function resetResponsiveValue(responsive, property, viewport) {
  return setResponsiveValue(responsive, property, viewport, undefined);
}
