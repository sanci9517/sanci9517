/** Closed set of authored component-family override fields. No caller-supplied
 * JSON path, coercion, arbitrary prop, anchor, legacy URL or style transfer. */
const FAMILY_SLOT_SCOPES=['desktop','tablet','mobile'];
const FAMILY_STYLE_SLOT_DEFINITIONS=Object.freeze(FAMILY_SLOT_SCOPES.flatMap(scope=>[
 Object.freeze({kind:scope+'-text-color',field:scope+'-color',scope,key:'color',propertyId:'typography.color'}),
 Object.freeze({kind:scope+'-font-size',field:scope+'-font-size',scope,key:'fontSize',propertyId:'typography.fontSize'}),
 Object.freeze({kind:scope+'-background-color',field:scope+'-background-color',scope,key:'backgroundColor',propertyId:'background.color'}),
 Object.freeze({kind:scope+'-border-radius',field:scope+'-border-radius',scope,key:'borderRadius',propertyId:'radius.all'}),
 Object.freeze({kind:scope+'-border-color',field:scope+'-border-color',scope,key:'borderColor',propertyId:'border.color'}),
 Object.freeze({kind:scope+'-border-width',field:scope+'-border-width',scope,key:'borderWidth',propertyId:'border.width'}),
 Object.freeze({kind:scope+'-border-style',field:scope+'-border-style',scope,key:'borderStyle',propertyId:'border.style'}),
 Object.freeze({kind:scope+'-font-weight',field:scope+'-font-weight',scope,key:'fontWeight',propertyId:'typography.fontWeight'})
]));
export const FAMILY_SLOT_KINDS=Object.freeze(['plain-text','link-url',...FAMILY_STYLE_SLOT_DEFINITIONS.map(entry=>entry.kind)]);
export function componentFamilyStyleDescriptor(kind){return FAMILY_STYLE_SLOT_DEFINITIONS.find(entry=>entry.kind===kind)||null}
export function componentFamilyStyleFieldDescriptor(field){return FAMILY_STYLE_SLOT_DEFINITIONS.find(entry=>entry.field===field)||null}
export function isKnownComponentFamilySlotField(field){return field==='text'||field==='href'||componentFamilyStyleFieldDescriptor(field)!==null}
export function componentFamilyColorScope(kind){const d=componentFamilyStyleDescriptor(kind);return d?.key==='color'?d.scope:null}
export function componentFamilyColorFieldScope(field){const d=componentFamilyStyleFieldDescriptor(field);return d?.key==='color'?d.scope:null}
export function componentFamilySlotField(kind,nodeType){
 if(kind==='plain-text'&&['heading','text','button','link'].includes(nodeType))return 'text';
 if(kind==='link-url'&&['button','link'].includes(nodeType))return 'href';
 const descriptor=componentFamilyStyleDescriptor(kind);if(descriptor&&['heading','text','button','link'].includes(nodeType))return descriptor.field;
 // Only explicitly authored structural surfaces, not text/link or arbitrary layout transfer.
 if(descriptor&&['backgroundColor','borderRadius','borderColor','borderWidth','borderStyle'].includes(descriptor.key)&&['section','container','row','columns','flex','grid','stack','group'].includes(nodeType))return descriptor.field;
 return null;
}
export function isSafeComponentFamilyHref(value){
 if(typeof value!=='string'||value.length<1||value.length>2048||/[\s#\u0000-\u001f\u007f\\]/u.test(value))return false;
 if(value.startsWith('/')&&!value.startsWith('//'))return true;
 if(!/^https:\/\/[^/?:#]/u.test(value))return false;
 try{const u=new URL(value);return u.protocol==='https:'&&Boolean(u.hostname)&&!u.username&&!u.password;}catch{return false;}
}
export const isSafeComponentFamilyDesktopColor=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/u.test(value);
export const isSafeComponentFamilyFontSize=value=>typeof value==='string'&&/^[1-9][0-9]{0,2}px$/u.test(value)&&Number.parseInt(value,10)<=512;
export const isSafeComponentFamilyBorderRadius=value=>typeof value==='string'&&(value==='0'||value==='0px'||/^[1-9][0-9]{0,2}px$/u.test(value)&&Number.parseInt(value,10)<=999);
export const isSafeComponentFamilyBorderWidth=value=>typeof value==='string'&&(value==='0'||value==='0px'||/^[1-9][0-9]{0,2}px$/u.test(value)&&Number.parseInt(value,10)<=128);
export const isSafeComponentFamilyBorderStyle=value=>typeof value==='string'&&['none','solid','dashed','dotted','double'].includes(value);
export const isSafeComponentFamilyFontWeight=value=>typeof value==='string'&&/^[3-9]00$/u.test(value);
export function isSafeComponentFamilyStyleValue(kind,value){const d=componentFamilyStyleDescriptor(kind);return (d?.key==='color'||d?.key==='backgroundColor'||d?.key==='borderColor')?isSafeComponentFamilyDesktopColor(value):d?.key==='fontSize'?isSafeComponentFamilyFontSize(value):d?.key==='borderRadius'?isSafeComponentFamilyBorderRadius(value):d?.key==='borderWidth'?isSafeComponentFamilyBorderWidth(value):d?.key==='borderStyle'?isSafeComponentFamilyBorderStyle(value):d?.key==='fontWeight'?isSafeComponentFamilyFontWeight(value):false}
export function isComponentFamilySlotNode(kind,node){
 const field=componentFamilySlotField(kind,node?.type),props=node?.props;
 if(!field||node?.metadata?.contentVersion!==1||node.locked)return false;
 const descriptor=componentFamilyStyleDescriptor(kind);if(descriptor)return Object.hasOwn(node.responsive?.[descriptor.scope]||{},descriptor.key)&&isSafeComponentFamilyStyleValue(kind,node.responsive[descriptor.scope][descriptor.key]);
 if(!Object.hasOwn(props||{},field)||typeof props[field]!=='string')return false;
 if(kind==='plain-text')return props.text.length<=20000;
 // A legacy or special-provider navigation contract cannot be inferred from href.
 if(!isSafeComponentFamilyHref(props.href)||Object.hasOwn(props,'url')||Object.hasOwn(props,'newWindow')||props.twitchSiteConsentChannel)return false;
 // Callers independently validate the complete stored master or normalize the
 // actual value with the canonical authored content contract.
 return true;
}
