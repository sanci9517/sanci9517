import {VIEWPORTS,resolveResponsiveValue,hasResponsiveOverride} from '../core/responsive.js?v=20261203-editor-components-responsive-v2';

/**
 * Present the origin of a responsive Inspector value without creating a
 * second style resolver. Only the canonical Page Model is authoritative.
 */
const NAMES=Object.freeze({desktop:'Asztali',tablet:'Tablet',mobile:'Mobil'});
export function describeResponsiveOrigin(responsive,key,device,{hasBaseStyle=false,registry}={}){
  if(!(registry?.ids??VIEWPORTS).includes(device))throw new Error('Ismeretlen szerkesztési nézet.');
  const names=id=>registry?registry.registry.scopes.find(scope=>scope.id===id)?.label:NAMES[id];
  const resolved=registry?registry.resolveResponsiveValue(responsive,key,device):resolveResponsiveValue(responsive,key,device);
  const stored=registry?Object.hasOwn(responsive?.[device]??{},key):hasResponsiveOverride(responsive,key,device);
  const own=stored&&resolved.source===device;
  if(own)return {kind:'own',source:device,label:'Saját érték · '+names(device)};
  if(stored)return {kind:'invalid',source:resolved.source,label:'Hibás saját érték · '+(resolved.source?'Örökölt: '+names(resolved.source):hasBaseStyle?'Alapstílus':'Alapértelmezett')+' · Visszaállítható'};
  if(resolved.source)return {kind:'inherited',source:resolved.source,label:'Örökölt · '+names(resolved.source)};
  return {kind:'base',source:null,label:hasBaseStyle?'Alapstílus':'Alapértelmezett'};
}
