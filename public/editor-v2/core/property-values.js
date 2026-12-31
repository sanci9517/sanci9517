import {parseInspectorGradient,formatInspectorGradient,MAX_GRADIENT_STOPS} from './background-gradient.js?v=20261203-editor-pro-authoring-v1';
import { validatedLinkHref } from './richtext-links.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&yts=L&anchor-fragment=v1';
import {parseTokenReference,compatibleTokens} from './design-tokens.js?v=20261222-res013-font-registry-v2&yts=L';
import {MEDIA_ASSET_ID} from './background-asset.js?v=20261222-res013-font-registry-v2&schedule=day-layout-v1&visitor-mode=v1&avid-layout=v1&native-states=v1&live-state=v1&media-error=v1&checked-choice=v1&yts=L&authored-breakpoints=v1';
import {FONT_FAMILIES,isFontFamily} from './font-registry.js?v=20261222-res013-font-registry-v3';
/*
 * Typed Inspector value validation. This module deliberately covers only the
 * controls the current Canvas/Renderer property map can actually consume.
 * Unsupported asset selection is NOT represented as a working text field.
 */
const lengthToken = /^(?:-?(?:\d+(?:\.\d+)?|\.\d+)(?:px|%|vh|vw|rem|em)|0|auto)$/i;
const boxLengthToken = /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:px|%|vh|vw|rem|em)$/i;
// CSS hex colors allow exactly 3/4/6/8 digits (with 4/8 including alpha).
const hexColor = /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i;
const unitToken = /^(?:auto|0|px|%|vw|vh|rem|em)$/i;
// CSS numbers may use decimal exponents; JS-only forms such as 0x2 and 0b10
// are not authored CSS numbers and must never be silently converted.
const decimalNumber = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i;
const shadowLength = /^-?(?:\d+(?:\.\d+)?|\.\d+)px$/;
export const INSPECTOR_SHADOW_BOUNDS = Object.freeze({x:Object.freeze([-512,512]), y:Object.freeze([-512,512]), blur:Object.freeze([0,256]), spread:Object.freeze([-256,256])});

/** A bounded single-layer shadow grammar; no raw CSS functions or URLs.
 * Existing presets keep their exact values (optional spread is zero). */
export function parseInspectorShadow(raw) {
  if(typeof raw!=='string'||raw.length>256)return null;
  const parts=raw.trim().split(/\s+/);
  const inset=parts[0]==='inset';if(inset)parts.shift();
  if(parts.length!==4&&parts.length!==5)return null;
  const color=parts.pop();if(!hexColor.test(color))return null;
  if(parts.length===3)parts.push('0');
  const values={};
  for(const [index,key] of ['x','y','blur','spread'].entries()){
    const part=parts[index];
    if(part!=='0'&&!shadowLength.test(part))return null;
    const value=parseFloat(part),[min,max]=INSPECTOR_SHADOW_BOUNDS[key];
    if(!Number.isFinite(value)||value<min||value>max)return null;
    values[key]=value;
  }
  return {...values,color,inset};
}

/** Structured input -> canonical CSS shadow. Reject an empty number, never coerce it to zero. */
export function formatInspectorShadow(shadow) {
  if(!shadow||typeof shadow!=='object'||typeof shadow.inset!=='boolean'||typeof shadow.color!=='string'||!hexColor.test(shadow.color))throw new Error('Érvénytelen árnyékszín (HEX) vagy árnyéktípus.');
  const lengths=[];
  for(const key of ['x','y','blur','spread']){
    const raw=shadow[key];
    if(!(typeof raw==='number'&&Number.isFinite(raw))&&!(typeof raw==='string'&&decimalNumber.test(raw)))throw new Error('Az árnyék minden méretéhez számot adj meg.');
    const value=Number(raw),[min,max]=INSPECTOR_SHADOW_BOUNDS[key];
    if(!Number.isFinite(value)||value<min||value>max)throw new Error(`Az árnyék ${key} értékének ${min}–${max} px között kell lennie.`);
    // CSS lengths in this Inspector use decimal notation. Round only to 3
    // decimal places (sub-pixel precision) to avoid scientific formatting.
    const rounded=Math.round(value*1000)/1000;
    lengths.push(rounded===0?'0':`${rounded}px`);
  }
  return `${shadow.inset?'inset ':''}${lengths.join(' ')} ${shadow.color}`;
}

// A stack remains one canonical style property and one undoable command.
// GrapesJS PropertyStack (BSD-3-Clause) informed the independent layer
// add/remove/reorder interface; this bounded parser stores only safe CSS.
export const MAX_INSPECTOR_SHADOW_LAYERS=4;
export function parseInspectorShadows(raw) {
  if(raw==='none')return [];
  if(typeof raw!=='string'||raw.length>1024)return null;
  const parts=raw.split(',').map(part=>part.trim());
  if(!parts.length||parts.length>MAX_INSPECTOR_SHADOW_LAYERS)return null;
  const layers=parts.map(parseInspectorShadow);
  return layers.every(Boolean)?layers:null;
}
export function formatInspectorShadows(layers) {
  if(!Array.isArray(layers)||layers.length>MAX_INSPECTOR_SHADOW_LAYERS)throw new Error('Legfeljebb 4 árnyékréteg használható.');
  return layers.length?layers.map(formatInspectorShadow).join(', '):'none';
}

/** Native color picker uses RGB; expose the original alpha independently. */
export function inspectorColorChannels(value) {
  if(typeof value!=='string')return null;
  if(value.toLowerCase()==='transparent')return {rgb:'#000000',alpha:0,transparent:true};
  if(!hexColor.test(value))return null;
  const digits=value.slice(1).toLowerCase();
  const rgba=digits.length<=4?[...digits].map(digit=>digit+digit).join(''):digits;
  return {rgb:'#'+rgba.slice(0,6),alpha:rgba.length===8?parseInt(rgba.slice(6),16):255,transparent:false};
}

export function inspectorColorWithAlpha(rgb,alpha) {
  if(typeof rgb!=='string'||!/^#[0-9a-f]{6}$/i.test(rgb)||!Number.isInteger(alpha)||alpha<0||alpha>255)throw new Error('Érvénytelen szín vagy átlátszóság.');
  return rgb.toLowerCase()+(alpha===255?'':alpha.toString(16).padStart(2,'0'));
}

export const INSPECTOR_FONTS = FONT_FAMILIES;
export const INSPECTOR_SHADOWS = Object.freeze(['none','0 2px 8px #0003','0 8px 24px #0005','0 16px 48px #0007']);

function numberBounds(property) {
  return property?.key === 'order' ? [-100,100] : property?.key === 'scale' ? [.1,4] : property?.key === 'opacity' ? [0, 1] :
    property?.key === 'lineHeight' ? [0.5, 5] :
    ['flexGrow','flexShrink'].includes(property?.key) ? [0, 100] : [-9999, 9999];
}

// Flat bounded CSS math. Each term is an ordinary non-negative length, or
// (only in clamp's preferred slot) a fixed base + viewport-width coefficient.
// This keeps responsive type/layout authored as native CSS without exposing a
// general CSS expression parser, resource URLs, custom properties or nesting.
export const FLUID_SIZE_FUNCTIONS=Object.freeze(['clamp','min','max']);
const fluidLength=/^(\d+(?:\.\d{1,4})?|\.\d{1,4})(px|rem|em|%|vw)$/;
export function fluidDimensionLimit(property,unit){
  if(property?.key==='fontSize')return unit==='px'?512:unit==='vw'?100:32;
  if(['gap','rowGap','columnGap'].includes(property?.key))return unit==='px'?1024:unit==='vw'||unit==='%'?100:64;
  return unit==='px'?10000:unit==='%'||unit==='vw'?1000:640;
}
function fluidTerm(property,raw){
  const match=typeof raw==='string'&&raw.match(fluidLength);
  if(!match||!property?.fluidUnits?.includes(match[2]))return null;
  const number=Number(match[1]),unit=match[2];
  if(!Number.isFinite(number)||number<0||number>fluidDimensionLimit(property,unit))return null;
  return {number,unit};
}
function preferredTerm(property,raw){
  const single=fluidTerm(property,raw);if(single)return single;
  const calc=typeof raw==='string'&&raw.match(/^calc\(\s*([^()+]+)\s+\+\s+([^()+]+)\s*\)$/);
  if(!calc)return null;
  const base=fluidTerm(property,calc[1].trim()),viewport=fluidTerm(property,calc[2].trim());
  if(!base||!viewport||!['px','rem','em'].includes(base.unit)||viewport.unit!=='vw')return null;
  return {number:base.number,unit:base.unit,viewport:viewport.number};
}
export function parseInspectorFluidDimension(property,raw){
  if(property?.type!=='dimension'||!property.fluidUnits?.length||typeof raw!=='string'||raw.length>160)return null;
  const match=raw.trim().match(/^(clamp|min|max)\(([^;{}]+)\)$/);
  if(!match)return null;
  const mode=match[1],parts=match[2].split(',').map(part=>part.trim());
  if(parts.length!==(mode==='clamp'?3:2))return null;
  const terms=parts.map((part,index)=>mode==='clamp'&&index===1?preferredTerm(property,part):fluidTerm(property,part));
  if(terms.some(term=>!term))return null;
  if(mode==='clamp'&&(terms[0].unit!==terms[2].unit||terms[0].number>terms[2].number))return null;
  return {mode,terms};
}
export function formatInspectorFluidDimension(property,formula){
  if(!formula||!FLUID_SIZE_FUNCTIONS.includes(formula.mode)||!Array.isArray(formula.terms)||formula.terms.length!==(formula.mode==='clamp'?3:2))throw Error('Érvénytelen folyékony méret.');
  const scalar=(number,unit)=>{
    const text=typeof number==='number'&&Number.isFinite(number)?String(number):typeof number==='string'?number.trim():'';
    if(!/^\d+(?:\.\d{1,4})?$|^\.\d{1,4}$/.test(text)||typeof unit!=='string')throw Error('Adj meg nem negatív méretet, legfeljebb 4 tizedesjeggyel.');
    const candidate=String(Number(text))+unit;
    if(!fluidTerm(property,candidate))throw Error('A méret vagy mértékegység a támogatott tartományon kívül van.');
    return candidate;
  };
  const value=formula.mode+'('+formula.terms.map((term,index)=>{
    if(!term||typeof term!=='object')throw Error('Hiányzó folyékony méret.');
    const base=scalar(term.number,term.unit);
    if(term.viewport===undefined)return base;
    if(formula.mode!=='clamp'||index!==1)throw Error('A képernyőszélesség összeadás csak a köztes méretnél használható.');
    return 'calc('+base+' + '+scalar(term.viewport,'vw')+')';
  }).join(', ')+')';
  if(!parseInspectorFluidDimension(property,value))throw Error('A minimum és maximum egysége egyezzen, a minimum ne legyen nagyobb a maximumnál.');
  return value;
}
/** Editor-only conversion: public CSS retains real vw terms. Call only with a
 * validated formula and the editor's unscaled simulated viewport width. */
export function previewFluidDimension(property,value,viewportWidth){
  const parsed=parseInspectorFluidDimension(property,value);
  if(!parsed||!Number.isFinite(viewportWidth)||viewportWidth<=0)return value;
  return formatInspectorFluidDimension(property,parsed).replace(/(\d+(?:\.\d+)?)vw/g,(_,number)=>String(Number((Number(number)*viewportWidth/100).toFixed(4)))+'px');
}

/** A declarative view of the same rules enforced by normalizeInspectorValue. */
export function getInspectorValueContract(property) {
  if (!property || typeof property !== 'object') return Object.freeze({kind:'unsupported'});
  const type=property.type;
  const tokens=Object.freeze(compatibleTokens(property));
  let contract;
  if(type==='select') contract=property.customGradient?{kind:'gradient',values:Object.freeze([...(property.options||[])]),maxStops:MAX_GRADIENT_STOPS,angleMin:0,angleMax:360}: {kind:'enum',values:Object.freeze([...(property.options||[])])};
  else if(type==='font') contract={kind:'enum',values:INSPECTOR_FONTS};
  else if(type==='shadow') contract=property.key==='boxShadow'?{kind:'shadow',values:INSPECTOR_SHADOWS,singleLayer:false,maxLayers:MAX_INSPECTOR_SHADOW_LAYERS,bounds:INSPECTOR_SHADOW_BOUNDS,formats:Object.freeze(['hex','px','inset'])}:{kind:'enum',values:INSPECTOR_SHADOWS};
  else if(type==='number') {
    const [min,max]=numberBounds(property);
    const integer=['zIndex','order'].includes(property.key);
    const step=integer?1:['opacity','lineHeight','scale'].includes(property.key)?0.1:'any';
    contract={kind:'number',min,max,step,...(integer?{integer:true}:{})};
  }
  else if(type==='dimension') contract=property.key==='rotate'
    ? {kind:'dimension',units:Object.freeze(['deg']),min:-360,max:360}
    : {kind:'dimension',units:Object.freeze([...(property.units||[])]),allowsZero:true,allowsAuto:Boolean(property.units?.includes('auto')),negative:['x','y','letterSpacing','wordSpacing','textIndent'].includes(property.key),...(property.key==='fontSize'?{maxByUnit:Object.freeze(Object.fromEntries((property.units||[]).map(unit=>[unit,fluidDimensionLimit(property,unit)])))}:{}),...(property.fluidUnits?.length?{fluidFunctions:FLUID_SIZE_FUNCTIONS,fluidUnits:Object.freeze([...property.fluidUnits])}:{}),...(property.intrinsicKeywords?.length?{intrinsicKeywords:Object.freeze([...property.intrinsicKeywords])}:{})};
  else if(type==='box') contract={kind:'box',maxParts:4,units:Object.freeze(['px','%','vh','vw','rem','em']),allowsAuto:property.key==='margin',negativeMargin:property.key==='margin',negativePadding:false};
  else if(type==='asset') contract={kind:'asset-id',format:'uuid',allowsNone:true};
  else if(type==='color') contract={kind:'color',formats:Object.freeze(['hex','transparent']),hexDigitCounts:Object.freeze([3,4,6,8])};
  else if(type==='url') contract={kind:'url',policy:'validatedLinkHref',maxLength:2048};
  else if(type==='text') contract={kind:'text',...(property.id==='content.text'?{multiline:true}:{trimmed:true})};
  else contract={kind:'unsupported'};
  const contentText=property.id==='content.text';
  return Object.freeze({
    ...contract,
    tokens,
    ...(contract.kind==='unsupported'?{}:{required:!contentText,trimmed:!contentText}),
  });
}

export function normalizeInspectorValue(property, input) {
  const type = property?.type;
  if(input!==undefined&&input!==null&&typeof input!=='string'&&!(typeof input==='number'&&Number.isFinite(input)))throw new Error('Csak szöveges vagy véges numerikus érték adható meg.');
  const value = property?.id==='content.text' ? String(input ?? '') : String(input ?? '').trim();
  const token=type==='text'?null:parseTokenReference(value);
  if(token){if(!compatibleTokens(property).includes(token))throw new Error('Ez a közös stílus nem használható ebben a mezőben.');return value}
  if(type==='asset'){
    if(value==='none')return value;
    if(!MEDIA_ASSET_ID.test(value))throw new Error('Érvénytelen Médiatár-azonosító.');
    return value;
  }
  if(property?.id==='content.text'&&!value)return value;
  if (!value) throw new Error('Az üres érték helyett használd az Öröklés visszaállítása gombot.');
  if (type === 'select') {
    if (property.options?.includes(value)) return value;
    if(property.customGradient){const gradient=parseInspectorGradient(value);if(gradient)return formatInspectorGradient(gradient);}
    throw new Error('Érvénytelen választási lehetőség.');
  }
  if (type === 'number') {
    const number = Number(value);
    const bounds = numberBounds(property);
    if (!decimalNumber.test(value)||!Number.isFinite(number) || number < bounds[0] || number > bounds[1] || (['zIndex','order'].includes(property.key)&&!Number.isInteger(number))) {
      throw new Error('A szám a megengedett tartományon kívül van.');
    }
    return String(number);
  }
  if (type === 'dimension') {
    if(property.key==='rotate'){if(!/^-?\d+(?:\.\d+)?deg$/.test(value)||Math.abs(parseFloat(value))>360)throw new Error('A forgatás -360 és 360 fok között lehet.');return value}
    if(property.intrinsicKeywords?.includes(value))return value;
    if(property.fluidUnits?.length&&/^(?:clamp|min|max)\(/.test(value)){
      const formula=parseInspectorFluidDimension(property,value);
      if(!formula)throw Error('Érvénytelen folyékony méret: clamp/min/max, támogatott egységek és korlátok szükségesek.');
      return formatInspectorFluidDimension(property,formula);
    }
    if (!lengthToken.test(value)||(value!=='auto'&&!Number.isFinite(parseFloat(value)))) throw new Error('Használj érvényes méretet: pl. 24px, 50%, 2rem vagy auto.');
    if (value.startsWith('-') && !['x','y','letterSpacing','wordSpacing','textIndent'].includes(property.key)) throw new Error('Itt nem használható negatív méret.');
    if (value === 'auto' && !property.units?.includes('auto')) throw new Error('Az auto itt nem használható.');
    if (value === '0') return '0';
    const unit = value.match(/[a-z%]+$/i)?.[0] || '';
    if (unit && !property.units?.includes(unit)) throw new Error('Ez a mértékegység nem támogatott.');
    if(property.key==='fontSize'&&unit&&parseFloat(value)>fluidDimensionLimit(property,unit))throw new Error('A betűméret a támogatott tartományon kívül van.');
    return value;
  }
  if (type === 'box') {
    const parts = value.split(/\s+/);
    if (!['margin','padding'].includes(property.key) || parts.length > 4 || parts.some(part =>
      part !== '0' && !(property.key === 'margin' && part === 'auto') && (!boxLengthToken.test(part)||!Number.isFinite(parseFloat(part))))) {
      throw new Error('A térköz 1–4 méretből állhat, pl. 8px 16px.');
    }
    if(property.key==='padding'&&parts.some(part=>part.startsWith('-')))throw new Error('A belső térköz nem lehet negatív.');
    return parts.join(' ');
  }
  if (type === 'color') {
    if (!hexColor.test(value) && !/^transparent$/i.test(value)) {
      throw new Error('Adj meg HEX színt (#112233) vagy transparent értéket.');
    }
    return value;
  }
  if (type === 'font') {
    if (!isFontFamily(value)) throw new Error('Csak a támogatott betűcsaládok választhatók.');
    return value;
  }
  if (type === 'shadow') {
    if(INSPECTOR_SHADOWS.includes(value))return value;
    if(property.key==='boxShadow'&&parseInspectorShadows(value))return value.split(',').map(part=>part.trim().split(/\s+/).join(' ')).join(', ');
    throw new Error('Érvénytelen árnyék: legfeljebb 4 rétegben px méreteket és HEX színt használj.');
  }
  if (type === 'url') return validatedLinkHref(value);
  if (type === 'text') return value;
  throw new Error('Ezt a vezérlőt még nem fejlesztettük le.');
}

export const INSPECTOR_LENGTH_UNITS = unitToken;
