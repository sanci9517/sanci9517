import {VIEWPORTS,resolveResponsiveValue,hasResponsiveOverride} from '../core/responsive.js?v=20261203-editor-components-responsive-v2';

/**
 * Present the origin of a responsive Inspector value without creating a
 * second style resolver. Only the canonical Page Model is authoritative.
 */
const NAMES=Object.freeze({desktop:'Asztali',tablet:'Tablet',mobile:'Mobil'});
export function describeResponsiveOrigin(responsive,key,device,{hasBaseStyle=false}={}){
  if(!VIEWPORTS.includes(device))throw new Error('Ismeretlen szerkesztési nézet.');
  const resolved=resolveResponsiveValue(responsive,key,device);
  const stored=hasResponsiveOverride(responsive,key,device);
  const own=stored&&resolved.source===device;
  if(own)return {kind:'own',source:device,label:'Saját érték · '+NAMES[device]};
  if(stored)return {kind:'invalid',source:resolved.source,label:'Hibás saját érték · '+(resolved.source?'Örökölt: '+NAMES[resolved.source]:hasBaseStyle?'Alapstílus':'Alapértelmezett')+' · Visszaállítható'};
  if(resolved.source)return {kind:'inherited',source:resolved.source,label:'Örökölt · '+NAMES[resolved.source]};
  return {kind:'base',source:null,label:hasBaseStyle?'Alapstílus':'Alapértelmezett'};
}
